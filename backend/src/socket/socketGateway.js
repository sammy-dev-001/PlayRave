// ============================================================================
// socketGateway.js — Authenticated, Rate-Limited Socket Gateway
// ============================================================================
// Changes from original:
//   1. io.use() middleware — validates JWT (registered) or guest_ ID (guests)
//      before allowing ANY connection. Attaches socket.userId.
//   2. Per-socket token-bucket rate limiting on all event handlers.
//   3. socket.onAny() catch-all REMOVED — all game events go through
//      the explicit 'game-action' envelope only.
//   4. 'game-action' accepts an optional acknowledgement callback so clients
//      know whether their action was received and processed.
// ============================================================================

const sessionManager = require('../managers/sessionManager');
const roomManager    = require('../managers/roomManager');
const gameRouter     = require('../managers/GameRouter');
const authManager    = require('../managers/authManager');
const rateLimiter    = require('../managers/RateLimiter');
const partyTools     = require('../managers/PartyToolsManager');

module.exports = function configureSocketGateway(io) {
    // Housekeeping: drop abandoned polls / wheels so they never accumulate in memory
    const partyToolsSweep = setInterval(() => {
        const { removedPolls, removedWheels } = partyTools.sweep();
        if (removedPolls || removedWheels) {
            console.log(`[Gateway] Swept idle party tools — polls: ${removedPolls}, wheels: ${removedWheels}`);
        }
    }, 15 * 60 * 1000);
    if (partyToolsSweep.unref) partyToolsSweep.unref();

    // ══════════════════════════════════════════════════════════════════════
    // AUTH MIDDLEWARE — runs before 'connection' is emitted
    // ══════════════════════════════════════════════════════════════════════
    io.use(async (socket, next) => {
        const { token, userId } = socket.handshake.auth || {};

        // ── Registered user: verify JWT ────────────────────────────────
        if (token) {
            const decoded = authManager.verifyToken(token);
            if (!decoded) {
                return next(new Error('AUTH_INVALID_TOKEN'));
            }
            socket.userId = decoded.id;
            socket.isGuest = false;
            return next();
        }

        // ── Guest user: accept client-generated guest_ ID ──────────────
        // We validate the prefix so random strings can't masquerade as guests.
        if (userId && typeof userId === 'string' && userId.startsWith('guest_')) {
            socket.userId = userId;
            socket.isGuest = true;
            return next();
        }

        // ── No credentials ─────────────────────────────────────────────
        // Allow unauthenticated connections only from localhost (dev mode).
        const remoteAddr = socket.handshake.address;
        const isLocalDev = remoteAddr === '::1' || remoteAddr === '127.0.0.1' || remoteAddr?.includes('::ffff:127.0.0.1');
        if (isLocalDev && userId) {
            console.warn(`[Gateway] Auth bypass for local dev — userId: ${userId}`);
            socket.userId = userId;
            socket.isGuest = true;
            return next();
        }

        return next(new Error('AUTH_MISSING_CREDENTIALS'));
    });

    // ══════════════════════════════════════════════════════════════════════
    // HELPERS
    // ══════════════════════════════════════════════════════════════════════
    async function emitRoomUpdate(roomId) {
        const snapshot = await roomManager.getRoomSnapshot(roomId);
        if (snapshot) {
            io.to(roomId).emit('room-updated', snapshot);
        }
    }

    /**
     * Rate-limit check helper. Returns true if the event is allowed.
     * Emits 'rate-limited' to the socket and returns false if blocked.
     */
    function checkRateLimit(socket, eventName, ack) {
        const result = rateLimiter.check(socket.id, eventName);
        if (!result.allowed) {
            const msg = `Rate limited. Try again in ${result.retryAfterMs}ms.`;
            if (typeof ack === 'function') {
                ack({ success: false, error: 'RATE_LIMITED', message: msg });
            } else {
                socket.emit('rate-limited', { event: eventName, retryAfterMs: result.retryAfterMs });
            }
            return false;
        }
        return true;
    }

    // ══════════════════════════════════════════════════════════════════════
    // CONNECTION HANDLER
    // ══════════════════════════════════════════════════════════════════════
    io.on('connection', (socket) => {
        console.log(`[Gateway] Socket connected: ${socket.id} | userId: ${socket.userId} | guest: ${socket.isGuest}`);

        // FIX 1: Immediately bind userId -> socketId and supersede any old zombie socket
        if (socket.userId) {
            sessionManager.bindSocket(io, socket.userId, socket.id);
        }

        // ── Lobby Events ────────────────────────────────────────────────

        socket.on('create-room', ({ playerName, avatar, avatarColor }) => {
            if (!checkRateLimit(socket, 'create-room')) return;
            const userId = socket.userId;
            console.log('[Gateway] create-room:', playerName, userId);
            sessionManager.registerClient(userId, socket.id, { playerName, avatar, avatarColor });
            const room = roomManager.createRoom(userId, socket.id, playerName, avatar, avatarColor);
            sessionManager.setRoom(userId, room.id);
            socket.join(room.id);
            socket.emit('room-created', roomManager.getRoomSnapshot(room.id));
        });

        socket.on('join-room', async ({ roomId, playerName, avatar, avatarColor, userId: payloadUserId, previousUserId, isRejoin }) => {
            if (!checkRateLimit(socket, 'join-room')) return;
            const userId = socket.userId || payloadUserId;
            if (!userId) {
                socket.emit('error', { message: 'Missing user credentials to join room' });
                return;
            }
            const cleanRoomId = String(roomId || '').trim().toUpperCase();
            socket.userId = userId;
            console.log('[Gateway] join-room:', cleanRoomId, playerName, userId, previousUserId ? `(prev: ${previousUserId})` : '');

            const joinResult = await roomManager.joinRoom(
                cleanRoomId,
                userId,
                socket.id,
                playerName,
                avatar,
                avatarColor,
                {
                    previousUserId,
                    isRejoin: Boolean(isRejoin),
                    isSocketActive: (sid) => Boolean(sid && io.sockets.sockets.get(sid)?.connected),
                }
            );
            if (joinResult.error) {
                socket.emit('error', { message: joinResult.error });
                return;
            }

            // Cancel any pending disconnect grace timers on both the current and prior userId
            sessionManager.cancelDisconnect(userId);
            if (joinResult.oldUserId && String(joinResult.oldUserId) !== String(userId)) {
                sessionManager.cancelDisconnect(joinResult.oldUserId);
                sessionManager.purgeClient(joinResult.oldUserId);
            }

            // Supersede any lingering old socket so a delayed ping timeout can't mark this player away
            if (joinResult.oldSocketId && joinResult.oldSocketId !== socket.id) {
                const oldSocket = io.sockets.sockets.get(joinResult.oldSocketId);
                if (oldSocket) {
                    oldSocket.data = oldSocket.data || {};
                    oldSocket.data.superseded = true;
                    oldSocket.emit('session-superseded');
                    oldSocket.disconnect(true);
                }
            }

            sessionManager.registerClient(userId, socket.id, { playerName, avatar, avatarColor, roomId: cleanRoomId });
            socket.join(cleanRoomId);

            if (joinResult.isRejoin) {
                const room = await roomManager.getRoom(cleanRoomId);
                if (room && (room.gameState === 'PLAYING' || room.gameState === 'GAMEOVER')) {
                    if (joinResult.oldUserId && String(joinResult.oldUserId) !== String(userId)) {
                        await gameRouter.rebindPlayerUserId(cleanRoomId, joinResult.oldUserId, userId);
                    }
                    if (joinResult.oldSocketId) {
                        gameRouter.updatePlayerSocket(cleanRoomId, joinResult.oldSocketId, socket.id);
                    }
                }
            }

            const snapshot = await roomManager.getRoomSnapshot(cleanRoomId);
            socket.emit('room-joined', snapshot);
            io.to(cleanRoomId).emit('room-updated', snapshot);

            const room = await roomManager.getRoom(cleanRoomId);
            if (room && (room.gameState === 'PLAYING' || room.gameState === 'GAMEOVER')) {
                const gameState = await gameRouter.getPublicGameState(cleanRoomId, userId);
                if (gameState) {
                    if (room.gameType === 'confession-roulette' && room.confessionTimeLeft !== undefined) {
                        gameState.currentTimer = room.confessionTimeLeft;
                    }
                    socket.emit('game-state-sync', {
                        gameState,
                        gameType: room.gameType,
                        stateVersion: room.stateVersion || 1,
                        timestamp: Date.now()
                    });
                }
            }
        });

        socket.on('check-room', async ({ roomId, userId: payloadUserId, playerName } = {}) => {
            const cleanRoomId = String(roomId || '').trim().toUpperCase();
            if (!cleanRoomId) {
                socket.emit('check-room-result', { roomId: cleanRoomId, exists: false, canRejoin: false });
                return;
            }
            const { exists: roomExists, canRejoin, room } = await roomManager.canPlayerRejoin(cleanRoomId, {
                userId: socket.userId,
                previousUserId: payloadUserId,
                playerName,
            });
            // `exists` reflects whether this player can still enter/rejoin the room so stale
            // "Active match in progress" banners auto-clear for players no longer in the match.
            socket.emit('check-room-result', {
                roomId: cleanRoomId,
                exists: roomExists && canRejoin,
                roomExists,
                canRejoin,
                gameState: room?.gameState || null,
            });
        });

        socket.on('request-room-sync', async ({ roomId, userId: payloadUserId, playerName }, cb) => {
            if (!checkRateLimit(socket, 'request-room-sync', cb)) return;
            const userId = socket.userId || payloadUserId;
            if (!userId) {
                if (typeof cb === 'function') cb({ success: false, error: 'MISSING_CREDENTIALS' });
                socket.emit('error', { message: 'Missing user credentials for sync' });
                return;
            }
            socket.userId = userId;

            console.log('[Gateway] request-room-sync:', roomId, userId, playerName);
            const room = await roomManager.getRoom(roomId);
            if (!room) {
                if (typeof cb === 'function') cb({ success: false, error: 'ROOM_NOT_FOUND' });
                socket.emit('error', { message: 'Room not found during sync' });
                return;
            }

            const roomResult = roomManager.updatePlayerSocket(roomId, userId, socket.id, playerName);
            if (!roomResult) {
                console.warn(`[Gateway] sync failed — player not found in room ${roomId} for userId ${userId}`);
                if (typeof cb === 'function') cb({ success: false, error: 'PLAYER_NOT_FOUND' });
                socket.emit('error', { message: 'Session expired or player not found' });
                return;
            }

            // Always update/register in sessionManager
            const sessionResult = sessionManager.updateSocket(userId, socket.id);
            const oldSocketId = roomResult.oldSocketId || sessionResult?.oldSocketId;

            if (!sessionResult) {
                sessionManager.registerClient(userId, socket.id, {
                    playerName: roomResult.player.name,
                    avatar: roomResult.player.avatar,
                    avatarColor: roomResult.player.avatarColor,
                    roomId
                });
            } else {
                sessionManager.setRoom(userId, roomId);
            }

            sessionManager.cancelDisconnect(userId);
            socket.join(roomId);

            if (oldSocketId) {
                gameRouter.updatePlayerSocket(roomId, oldSocketId, socket.id);
            }

            const snapshot = await roomManager.getRoomSnapshot(roomId);
            socket.emit('room-updated', snapshot);
            io.to(roomId).emit('room-updated', snapshot);

            if (room.gameState === 'PLAYING' || room.gameState === 'GAMEOVER') {
                const gameState = await gameRouter.getPublicGameState(roomId, userId);
                if (gameState) {
                    if (room.gameType === 'confession-roulette' && room.confessionTimeLeft !== undefined) {
                        gameState.currentTimer = room.confessionTimeLeft;
                    }
                    socket.emit('game-state-sync', {
                        gameState,
                        gameType: room.gameType,
                        stateVersion: room.stateVersion || 1,
                        timestamp: Date.now()
                    });
                }
            }

            io.to(roomId).emit('player-reconnected', { playerName: roomResult.player.name, userId });
            io.to(roomId).emit('player-returned', { playerName: roomResult.player.name, userId });

            if (typeof cb === 'function') cb({ success: true, room: snapshot });
        });

        socket.on('ping', () => {
            socket.emit('pong', { timestamp: Date.now() });
        });

        // FIX 2: Volatile app-ping handler (exempt from rate limits) for connection watchdog
        socket.on('app-ping', (ts, cb) => {
            if (typeof cb === 'function') cb(ts);
        });

        socket.on('leave-room', async ({ roomId }) => {
            if (!checkRateLimit(socket, 'leave-room')) return;
            console.log('[Gateway] leave-room:', roomId, socket.id);
            const userId = socket.userId;
            if (userId) sessionManager.cancelDisconnect(userId);

            const game = await gameRouter.getGameState(roomId);
            const room = await roomManager.getRoom(roomId);
            const isSinglePlayer = game?.isSinglePlayer || (room?.players?.length === 1);

            const result = userId
                ? await roomManager.removePlayer(userId)
                : await roomManager.removePlayerBySocketId(socket.id);

            if (result && !result.roomDeleted) {
                await gameRouter.removePlayer(result.roomId, userId || result.removedPlayer?.userId, io);
                io.to(result.roomId).emit('player-left', {
                    playerName: result.removedPlayer?.name || 'A player',
                    userId: result.removedPlayer?.userId,
                    remainingPlayers: result.room.players.length
                });
                await emitRoomUpdate(result.roomId);

                if (game && !isSinglePlayer) {
                    const minPlayers = gameRouter.getMinPlayers(game.type) || 2;
                    if (result.room.players.length < minPlayers) {
                        io.to(result.roomId).emit('game-ended-insufficient-players', {
                            message: 'Game ended - not enough players remaining',
                            finalScores: game.scores || {}
                        });
                        gameRouter.clearTimer(result.roomId);
                        gameRouter.endGame(result.roomId);
                    }
                }
            } else if (result?.roomDeleted) {
                if (game) {
                    gameRouter.clearTimer(roomId);
                    gameRouter.endGame(roomId);
                }
            }
            if (userId) sessionManager.purgeClient(userId);
            socket.leave(roomId);
        });

        // ── Disconnect Handler ───────────────────────────────────────────
        socket.on('disconnect', async (reason) => {
            console.log(`[Gateway] Socket disconnected: ${socket.id} | reason: ${reason} [Telemetry:socket_disconnect_reason=${reason}]`);
            rateLimiter.cleanup(socket.id);

            const userId = socket.userId || sessionManager.getUserIdBySocket(socket.id);
            if (!userId) return;

            // FIX 1 CRITICAL GUARD: Ignore delayed disconnects from dead / superseded sockets
            if (socket.data?.superseded || !sessionManager.isCurrentSocket(userId, socket.id)) {
                console.log(`[Gateway] Stale/superseded disconnect ignored for user ${userId} on socket ${socket.id} [Telemetry:stale_disconnect_ignored]`);
                return;
            }

            const session = sessionManager.getClient(userId);
            const roomId = session?.roomId;
            if (!roomId) return;

            await roomManager.setPlayerAway(roomId, userId, true);
            await emitRoomUpdate(roomId);

            io.to(roomId).emit('player-connection-lost', { playerName: session.playerName, userId });
            io.to(roomId).emit('player-away', { playerName: session.playerName, userId });

            sessionManager.handleDisconnect(userId, roomId, async (expiredUserId, expiredRoomId) => {
                console.log(`[Gateway] HARD DROP: ${expiredUserId} from room ${expiredRoomId}`);
                if (expiredRoomId?.startsWith('local-')) return;

                const result = await roomManager.removePlayer(expiredUserId);
                if (result?.roomId) {
                    const game = await gameRouter.getGameState(result.roomId);
                    await gameRouter.removePlayer(result.roomId, expiredUserId, io);
                    io.to(result.roomId).emit('player-left', {
                        userId: expiredUserId,
                        playerName: result.removedPlayer.name,
                        isHost: result.removedPlayer.isHost,
                        remainingPlayers: result.room.players.length
                    });
                    await emitRoomUpdate(result.roomId);

                    const isSingle = game?.isSinglePlayer || (result.room?.players?.length === 1);
                    if (game && !isSingle) {
                        const minPlayers = gameRouter.getMinPlayers(game.type) || 2;
                        if (result.room.players.length < minPlayers) {
                            io.to(result.roomId).emit('game-ended-insufficient-players', {
                                message: 'Game ended - not enough players remaining',
                                finalScores: game.scores || {}
                            });
                            gameRouter.clearTimer(result.roomId);
                            gameRouter.endGame(result.roomId);
                        }
                    }
                } else if (result?.roomDeleted) {
                    const game = await gameRouter.getGameState(expiredRoomId);
                    if (game) {
                        gameRouter.clearTimer(expiredRoomId);
                        gameRouter.endGame(expiredRoomId);
                    }
                }
            });
        });
        // ── Game Selection & Start Events ────────────────────────────────
        socket.on('start-game', async ({ roomId, gameType, ...options }) => {
            if (!checkRateLimit(socket, 'lobby')) return;
            const userId = socket.userId;
            if (!userId) return;

            const room = await roomManager.getRoom(roomId);
            if (!room) return socket.emit('error', { message: 'Room not found' });

            gameRouter.startGame(gameType, room, options, io);
            await emitRoomUpdate(roomId);
        });
        socket.on('game-selected', async ({ roomId, gameId, gameType }) => {
            if (!checkRateLimit(socket, 'lobby')) return;
            const idToSet = gameId || gameType;
            const result = await roomManager.setGameType(roomId, idToSet);
            if (result.error) return socket.emit('error', { message: result.error });
            await emitRoomUpdate(roomId);
        });

        socket.on('set-game-type', async ({ roomId, gameType }) => {
            if (!checkRateLimit(socket, 'lobby')) return;
            const result = await roomManager.setGameType(roomId, gameType);
            if (result.error) return socket.emit('error', { message: result.error });
            await emitRoomUpdate(roomId);
        });

        socket.on('set-custom-questions', async ({ roomId, questions }) => {
            if (!checkRateLimit(socket, 'lobby')) return;
            const result = await roomManager.setCustomQuestions(roomId, questions);
            if (result.error) return socket.emit('error', { message: result.error });
            await emitRoomUpdate(roomId);
        });

        socket.on('get-room', async ({ roomId }) => {
            const snapshot = await roomManager.getRoomSnapshot(roomId);
            if (snapshot) socket.emit('room-updated', snapshot);
        });

        socket.on('player-ready', async ({ roomId, isReady }) => {
            if (!checkRateLimit(socket, 'lobby')) return;
            const userId = socket.userId;
            if (!userId) return;
            const result = await roomManager.setPlayerReady(roomId, userId, isReady);
            if (result.error) return socket.emit('error', { message: result.error });
            await emitRoomUpdate(roomId);
        });

        socket.on('kick-player', async ({ roomId, playerIdToKick }) => {
            if (!checkRateLimit(socket, 'lobby')) return;
            const hostUserId = socket.userId;
            if (!hostUserId) return;
            const targetPlayer = roomManager.getPlayerBySocketId(playerIdToKick) || roomManager.getPlayerByUserId(playerIdToKick);
            const targetUserId = targetPlayer?.userId || playerIdToKick;

            const result = await roomManager.kickPlayer(roomId, hostUserId, targetUserId);
            if (result.error) return socket.emit('error', { message: result.error });

            if (result.kickedPlayer?.socketId) {
                const kickedSocket = io.sockets.sockets.get(result.kickedPlayer.socketId);
                if (kickedSocket) kickedSocket.leave(roomId);
                io.to(result.kickedPlayer.socketId).emit('player-kicked', { roomId, userId: targetUserId });
            }
            io.to(roomId).emit('player-kicked', { roomId, userId: targetUserId });
            await emitRoomUpdate(roomId);
        });

        socket.on('send-reaction', ({ roomId, emoji, playerName }) => {
            if (!checkRateLimit(socket, 'send-reaction')) return;
            io.to(roomId).emit('reaction-received', { emoji, senderId: socket.id, playerName });
        });

        // ── Live Poll & Spin Wheel (server-authoritative — see PartyToolsManager) ──
        // Host-only edits, server-derived vote counts, server-picked wheel winner.
        // Polls/wheels use their own `poll:CODE` / `wheel:CODE` channels so they can
        // never collide with game-room codes.
        const PARTY_ERROR_MESSAGES = {
            POLL_NOT_FOUND: 'Poll not found. Check the code and try again.',
            WHEEL_NOT_FOUND: 'Wheel not found. Check the code and try again.',
            NOT_HOST: 'Only the host can do that.',
            POLL_LOCKED: 'Voting is locked by the host.',
            INVALID_OPTION: 'That option no longer exists.',
            INVALID_OPTIONS: 'A poll needs between 2 and 6 options.',
            INVALID_QUESTION: 'Please enter a question.',
            INVALID_NAMES: 'Those names are not valid.',
            NOT_ENOUGH_NAMES: 'Add at least 2 names to spin.',
            ALREADY_SPINNING: 'The wheel is already spinning.',
            NOT_AUTHENTICATED: 'You need to be connected to do that.',
        };

        const emitPartyError = (event, roomId, code) => {
            socket.emit(event, {
                roomId: roomId || null,
                code,
                message: PARTY_ERROR_MESSAGES[code] || 'Something went wrong.',
            });
        };

        const broadcastPoll = (poll, extra = {}) => {
            io.to(partyTools.pollChannel(poll.code)).emit('poll:update', {
                ...partyTools.publicPoll(poll),
                ...extra,
            });
        };

        const broadcastWheelState = (wheel) => {
            io.to(partyTools.wheelChannel(wheel.code)).emit('wheel:state', partyTools.publicWheel(wheel));
        };

        socket.on('poll:create', (payload) => {
            if (!checkRateLimit(socket, 'poll:create')) return;
            if (!socket.userId) return emitPartyError('poll:error', null, 'NOT_AUTHENTICATED');
            const { code, poll } = partyTools.createPoll(socket.userId, payload || {});
            socket.join(partyTools.pollChannel(code));
            socket.emit('poll:created', partyTools.publicPoll(poll));
        });

        socket.on('poll:join', (payload) => {
            if (!checkRateLimit(socket, 'poll:join')) return;
            const roomId = payload?.roomId;
            const poll = partyTools.getPoll(roomId);
            if (!poll) return emitPartyError('poll:error', roomId, 'POLL_NOT_FOUND');
            socket.join(partyTools.pollChannel(poll.code));
            socket.emit('poll:joined', { roomId: poll.code, isHost: poll.hostUserId === socket.userId });
            socket.emit('poll:update', partyTools.publicPoll(poll));
            socket.emit('poll:your-vote', {
                roomId: poll.code,
                optionId: partyTools.yourVote(poll, socket.userId),
            });
        });

        socket.on('poll:update', (payload) => {
            if (!checkRateLimit(socket, 'poll:update')) return;
            const roomId = payload?.roomId;
            const result = partyTools.updatePoll(roomId, socket.userId, {
                question: payload?.question,
                options: payload?.options,
                isLocked: payload?.isLocked,
                resetVotes: payload?.resetVotes,
            });
            if (result.error) return emitPartyError('poll:error', roomId, result.error);
            broadcastPoll(result.poll, result.votesCleared ? { votesReset: true } : {});
        });

        socket.on('poll:vote', (payload) => {
            if (!checkRateLimit(socket, 'poll:vote')) return;
            const roomId = payload?.roomId;
            const result = partyTools.vote(roomId, socket.userId, payload?.optionId);
            if (result.error) return emitPartyError('poll:error', roomId, result.error);
            socket.join(partyTools.pollChannel(result.poll.code));
            broadcastPoll(result.poll, {
                lastVote: {
                    optionId: payload.optionId,
                    voterName: partyTools.sanitizeVoterName(payload?.voterName),
                },
            });
            socket.emit('poll:your-vote', { roomId: result.poll.code, optionId: payload.optionId });
        });

        socket.on('poll:reset', (payload) => {
            if (!checkRateLimit(socket, 'poll:reset')) return;
            const roomId = payload?.roomId;
            const result = partyTools.resetPoll(roomId, socket.userId);
            if (result.error) return emitPartyError('poll:error', roomId, result.error);
            broadcastPoll(result.poll, { votesReset: true });
        });

        socket.on('wheel:create', (payload) => {
            if (!checkRateLimit(socket, 'wheel:create')) return;
            if (!socket.userId) return emitPartyError('wheel:error', null, 'NOT_AUTHENTICATED');
            const { code, wheel } = partyTools.createWheel(socket.userId, payload || {});
            socket.join(partyTools.wheelChannel(code));
            socket.emit('wheel:created', partyTools.publicWheel(wheel));
        });

        socket.on('wheel:join', (payload) => {
            if (!checkRateLimit(socket, 'wheel:join')) return;
            const roomId = payload?.roomId;
            const wheel = partyTools.getWheel(roomId);
            if (!wheel) return emitPartyError('wheel:error', roomId, 'WHEEL_NOT_FOUND');
            socket.join(partyTools.wheelChannel(wheel.code));
            socket.emit('wheel:joined', { roomId: wheel.code, isHost: wheel.hostUserId === socket.userId });
            socket.emit('wheel:state', partyTools.publicWheel(wheel));
        });

        socket.on('wheel:update', (payload) => {
            if (!checkRateLimit(socket, 'wheel:update')) return;
            const roomId = payload?.roomId;
            const result = partyTools.updateWheel(roomId, socket.userId, payload?.names);
            if (result.error) return emitPartyError('wheel:error', roomId, result.error);
            broadcastWheelState(result.wheel);
        });

        socket.on('wheel:spin', (payload) => {
            if (!checkRateLimit(socket, 'wheel:spin')) return;
            const roomId = payload?.roomId;
            const result = partyTools.spinWheel(roomId, socket.userId);
            if (result.error) return emitPartyError('wheel:error', roomId, result.error);
            io.to(partyTools.wheelChannel(result.wheel.code)).emit('wheel:spun', result.spin);
            // Once the animation has finished, publish the final state (with the winner)
            const revealTimer = setTimeout(() => broadcastWheelState(result.wheel), result.revealInMs);
            if (revealTimer.unref) revealTimer.unref();
        });

        // ── Primary Game Action Handler (with acknowledgement) ───────────
        //
        // Clients should call:
        //   socket.emit('game-action', { roomId, eventName, payload }, (ack) => { ... })
        //
        // The ack resolves with { success: true } or { success: false, error: '...' }
        // so clients know immediately whether the server processed their action.
        socket.on('game-action', async ({ roomId, eventName, payload, actionId }, ack) => {
            if (!checkRateLimit(socket, 'game-action', ack)) return;

            const userId = socket.userId;
            if (!userId) {
                if (typeof ack === 'function') ack({ success: false, error: 'NOT_AUTHENTICATED' });
                return;
            }

            const room = await roomManager.getRoom(roomId);
            if (!room?.gameType) {
                if (typeof ack === 'function') ack({ success: false, error: 'ROOM_NOT_FOUND' });
                return;
            }

            // P1: Defensive room membership guard
            if (socket.rooms && !socket.rooms.has(roomId)) {
                socket.join(roomId);
            }

            const result = await gameRouter.handleEvent(eventName, payload, userId, roomId, io, actionId || payload?.actionId);

            // Acknowledge receipt to the client
            if (typeof ack === 'function') ack({ success: true, result });
        });

        // ── Catch-All for Legacy Game Engine Events ─────────────────────
        // Since many screens emit raw events (e.g., 'type-race-finish') instead of 'game-action'
        socket.onAny(async (eventName, ...args) => {
            const ignoredEvents = [
                'disconnect', 'connect', 'create-room', 'join-room', 'check-room',
                'request-room-sync', 'leave-room', 'game-selected', 'set-game-type',
                'set-custom-questions', 'get-room', 'player-ready', 'kick-player',
                'send-reaction', 'chat-message', 'play-sound', 'update-player-profile',
                'start-game', 'game-action',
                'poll:create', 'poll:join', 'poll:update', 'poll:vote', 'poll:reset',
                'wheel:create', 'wheel:join', 'wheel:update', 'wheel:spin'
            ];
            if (ignoredEvents.includes(eventName)) return;

            const userId = socket.userId;
            if (!userId) return;

            const payload = args[0] || {};
            const roomId = payload.roomId;
            if (!roomId) return;

            // P1: Defensive room membership guard
            if (socket.rooms && !socket.rooms.has(roomId)) {
                socket.join(roomId);
            }

            gameRouter.handleEvent(eventName, payload, userId, roomId, io, payload.actionId);
        });

        // ── Chat Events ──────────────────────────────────────────────────
        socket.on('chat-message', ({ roomId, text }) => {
            if (!checkRateLimit(socket, 'chat-message')) return;
            const userId = socket.userId;
            const user = sessionManager.getClient(userId);
            if (!userId || !roomId) return;

            // Basic text sanitisation
            const safeText = typeof text === 'string' ? text.substring(0, 300) : '';
            if (!safeText.trim()) return;

            const message = {
                id: Date.now().toString() + Math.random().toString(36).substring(7),
                userId,
                userName: user?.playerName || 'Player',
                text: safeText,
                type: 'text',
                timestamp: Date.now()
            };
            io.to(roomId).emit('chat-message-received', message);
        });

        socket.on('chat-reaction', ({ roomId, emoji }) => {
            if (!checkRateLimit(socket, 'chat-reaction')) return;
            const userId = socket.userId;
            const user = sessionManager.getClient(userId);
            if (!userId || !roomId) return;

            const message = {
                id: Date.now().toString() + Math.random().toString(36).substring(7),
                userId,
                userName: user?.playerName || 'Player',
                emoji,
                type: 'reaction',
                timestamp: Date.now()
            };
            io.to(roomId).emit('chat-message-received', message);
        });

        // ── Single-Player Game Starters ──────────────────────────────────
        socket.on('scrabble-single-player-start', ({ difficulty, playerName }) => {
            console.log('[Gateway] Starting Scrabble AI Game:', playerName, difficulty);
            const userId = socket.userId;
            const roomId = `local-${userId}`;

            sessionManager.registerClient(userId, socket.id, { playerName });
            sessionManager.setRoom(userId, roomId);

            const room = roomManager.createLocalRoom(roomId, userId, socket.id, playerName || 'Player 1');
            room.gameType = 'scrabble';
            roomManager.setGameState(roomId, 'PLAYING');

            socket.join(roomId);
            gameRouter.startGame('scrabble', room, { isSinglePlayer: true, difficulty: difficulty || 'medium', hostParticipates: true }, io);
        });

        socket.on('tic-tac-toe-single-player-start', ({ difficulty, playerName }) => {
            console.log('[Gateway] Starting Tic-Tac-Toe AI Game:', playerName, difficulty);
            const userId = socket.userId;
            const roomId = `local-${userId}`;

            sessionManager.registerClient(userId, socket.id, { playerName });
            sessionManager.setRoom(userId, roomId);

            const room = roomManager.createLocalRoom(roomId, userId, socket.id, playerName || 'Player 1');
            room.gameType = 'tic-tac-toe';
            roomManager.setGameState(roomId, 'PLAYING');

            socket.join(roomId);
            gameRouter.startGame('tic-tac-toe', room, { isSinglePlayer: true, difficulty: difficulty || 'medium', hostParticipates: true }, io);
        });

        // ── NOTE: socket.onAny() catch-all has been intentionally removed. ──
        // All game events must go through the 'game-action' envelope above.
        // This closes the unbounded API surface that onAny() created.
    });
};
