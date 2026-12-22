// ============================================================================
// LudoEngine.js — Pure Authoritative 2-4 Player Online Ludo Engine
// ============================================================================
// Matches Local Ludo (LudoVsAIScreen.js) 1:1:
//  - 2 Dice per turn with selectable die order
//  - Double-6 ([6, 6]) bonus roll
//  - Kamikaze Capture (capturing a lone opponent sends them to yard AND crowns
//    your capturing token home immediately)
//  - Owner-aware blockades (2+ opponent tokens on non-safe squares block passage;
//    teammate houses in 2-house 1v1 never block or capture each other)
//  - 2-Player Online = 2 Houses each (8 tokens: Pink & Green vs Cyan & Yellow)
//  - 3-4 Player Online = 1 House each (4 tokens per player)
// ============================================================================

const PLAYER_START = [0, 13, 26, 39];
const SAFE_INDICES = new Set([0, 8, 13, 21, 26, 34, 39, 47]);

const PLAYER_COLORS = ['#FF007F', '#00FFFF', '#FFD700', '#39FF14']; // 0:Pink, 1:Cyan, 2:Yellow, 3:Green
const PLAYER_DARKS = ['#330018', '#003038', '#332b00', '#0e2200'];
const COLOR_NAMES = ['Pink', 'Cyan', 'Yellow', 'Green'];

const tokenKey = (seat, id) => `${seat}_${id}`;

const getAbsIdx = (token) => {
    if (token.pos < 0 || token.pos > 50 || token.homePos >= 0 || token.finished) return -1;
    return (PLAYER_START[token.seat] + token.pos) % 52;
};

class LudoEngine {
    constructor() {
        this.activeGames = new Map(); // roomId -> gameState
    }

    handleEvent(eventName, payload = {}, userId, roomId) {
        switch (eventName) {
            case 'ludo-roll-dice':
            case 'roll-dice':
                return this.rollDice(roomId, userId);
            case 'ludo-move-token':
            case 'move-token':
                return this.moveToken(roomId, userId, payload);
            case 'ludo-get-state':
            case 'get-state':
                return this.getState(roomId, userId);
            case 'ludo-end-game':
            case 'end-game':
                return this.endGame(roomId);
            default:
                return { action: 'error', targetId: userId, message: `Unknown Ludo event: ${eventName}` };
        }
    }

    startGame(room, options = {}) {
        const roomId = room.id;
        const hostParticipates = options.hostParticipates !== false;

        const participatingRoomPlayers = hostParticipates
            ? room.players
            : room.players.filter((p) => !p.isHost);

        const numPlayers = Math.min(4, Math.max(2, participatingRoomPlayers.length));
        const activeSlice = participatingRoomPlayers.slice(0, numPlayers);
        const isTwoHouseMode = numPlayers === 2;

        // 2P: Side-by-side 2-house 1v1 matching Local Ludo default:
        //   P0 owns seats [0, 3] (Pink & Green, bottom-center dock)
        //   P1 owns seats [1, 2] (Cyan & Yellow, top-center dock)
        // 3P-4P: 1 house each with corner docks.
        const seatAssignments = isTwoHouseMode
            ? [[0, 3], [1, 2]]
            : numPlayers === 3
                ? [[0], [1], [2]]
                : [[0], [1], [2], [3]];

        const dockModes = isTwoHouseMode
            ? ['bottom-center', 'top-center']
            : ['corner', 'corner', 'corner', 'corner'];

        const players = activeSlice.map((p, idx) => {
            const seatIndices = seatAssignments[idx];
            const primarySeat = seatIndices[0];
            const tokens = seatIndices.flatMap((seat) =>
                [0, 1, 2, 3].map((id) => ({
                    seat,
                    id,
                    pos: -1,     // -1: in yard; 0-50: main track; 51: home column/finished
                    homePos: -1, // -1: not in home col; 0-4: home path; 5: finished
                    finished: false,
                }))
            );

            return {
                userId: p.userId,
                name: p.name,
                avatar: p.avatar,
                colorIdx: primarySeat,
                seatIndices,
                dockMode: dockModes[idx],
                color: PLAYER_COLORS[primarySeat],
                darkBg: PLAYER_DARKS[primarySeat],
                colorName: seatIndices.map((s) => COLOR_NAMES[s]).join(' & '),
                tokens,
                totalTokens: tokens.length,
                finishedCount: 0,
            };
        });

        const gameState = {
            type: 'ludo',
            stateVersion: 1,
            roomId,
            isTwoHouseMode,
            players,
            currentTurnIndex: 0,
            currentTurnUserId: players[0].userId,
            phase: 'rolling', // 'rolling' | 'moving' | 'finished'
            dice: [1, 1],
            diceValue: null, // kept for backward compatibility
            usedDice: [false, false],
            movableByDie: [[], []], // array of tokenKeys ("seat_id") per die index
            movableTokens: [],      // union of currently movable tokenKeys
            rollSequence: 0,
            lastRollerUserId: null,
            lastMove: null,
            winner: null,
            rankings: [],
            turnNumber: 1,
            finished: false,
        };

        this.activeGames.set(roomId, gameState);

        return {
            action: 'broadcast',
            event: 'game-started',
            data: {
                gameType: 'ludo',
                gameState: this._publicState(gameState),
                players: room.players.map((pl) => ({
                    uid: pl.userId,
                    userId: pl.userId,
                    id: pl.socketId,
                    name: pl.name,
                    avatar: pl.avatar,
                })),
                hostParticipates,
            },
        };
    }

    // ─── Roll 2 Dice ─────────────────────────────────────────────────────────
    rollDice(roomId, userId, forcedDice = null) {
        const game = this.activeGames.get(roomId);
        if (!game) return { action: 'error', targetId: userId, message: 'Game not found' };
        if (game.phase !== 'rolling') return { action: 'error', targetId: userId, message: 'Not in rolling phase' };
        if (game.currentTurnUserId !== userId) return { action: 'error', targetId: userId, message: 'Not your turn' };

        game.stateVersion = (game.stateVersion || 0) + 1;

        const d1 = Array.isArray(forcedDice) ? forcedDice[0] : Math.floor(Math.random() * 6) + 1;
        const d2 = Array.isArray(forcedDice) ? forcedDice[1] : Math.floor(Math.random() * 6) + 1;
        const dice = [d1, d2];

        game.dice = dice;
        game.diceValue = d1;
        game.usedDice = [false, false];
        game.rollSequence = (game.rollSequence || 0) + 1;
        game.lastRollerUserId = userId;

        const currentPlayer = game.players[game.currentTurnIndex];
        const mv0 = this._getMovableTokenKeys(currentPlayer, d1, game.players);
        const mv1 = this._getMovableTokenKeys(currentPlayer, d2, game.players);

        game.movableByDie = [mv0, mv1];
        game.movableTokens = Array.from(new Set([...mv0, ...mv1]));

        if (mv0.length === 0 && mv1.length === 0) {
            const rolledDouble6 = d1 === 6 && d2 === 6;
            const rollerName = currentPlayer.name;
            game.usedDice = [true, true];

            if (rolledDouble6) {
                game.phase = 'rolling';
                return {
                    action: 'broadcast',
                    event: 'ludo-state-update',
                    data: {
                        gameState: this._publicState(game),
                        dice,
                        message: `${rollerName} rolled Double 6 with no moves — roll again!`,
                    },
                };
            }

            this._advanceTurn(game, true);
            return {
                action: 'broadcast',
                event: 'ludo-state-update',
                data: {
                    gameState: this._publicState(game),
                    dice,
                    message: `${rollerName} rolled ${d1} & ${d2} — no legal moves! Passing turn.`,
                },
            };
        }

        game.phase = 'moving';

        return {
            action: 'broadcast',
            event: 'ludo-state-update',
            data: {
                gameState: this._publicState(game),
                dice,
                movableByDie: game.movableByDie,
                movableTokens: game.movableTokens,
                message: `${currentPlayer.name} rolled ${d1} & ${d2}! Select a die or tap a glowing token.`,
            },
        };
    }

    // ─── Move Token Using Selected Die ───────────────────────────────────────
    moveToken(roomId, userId, payload = {}) {
        const game = this.activeGames.get(roomId);
        if (!game) return { action: 'error', targetId: userId, message: 'Game not found' };
        if (game.phase !== 'moving') return { action: 'error', targetId: userId, message: 'Not in moving phase' };
        if (game.currentTurnUserId !== userId) return { action: 'error', targetId: userId, message: 'Not your turn' };

        const currentPlayer = game.players[game.currentTurnIndex];
        const seat = payload.seat !== undefined ? payload.seat : currentPlayer.colorIdx;
        const tokenId = payload.tokenId;
        const key = tokenKey(seat, tokenId);

        const token = currentPlayer.tokens.find((t) => t.seat === seat && t.id === tokenId);
        if (!token) return { action: 'error', targetId: userId, message: 'Token not found' };

        // Resolve which dieIndex to use (explicit dieIndex preferred; auto-resolve if only 1 unused die fits)
        let dieIndex = payload.dieIndex;
        if (dieIndex !== 0 && dieIndex !== 1) {
            const can0 = !game.usedDice[0] && game.movableByDie[0].includes(key);
            const can1 = !game.usedDice[1] && game.movableByDie[1].includes(key);
            if (can0 && !can1) dieIndex = 0;
            else if (can1 && !can0) dieIndex = 1;
            else if (can0 && can1 && game.dice[0] === game.dice[1]) dieIndex = 0;
            else return { action: 'error', targetId: userId, message: 'Select which die to use first' };
        }

        if (game.usedDice[dieIndex]) {
            return { action: 'error', targetId: userId, message: 'That die was already used' };
        }
        if (!game.movableByDie[dieIndex].includes(key)) {
            return { action: 'error', targetId: userId, message: 'Illegal token move for selected die' };
        }

        game.stateVersion = (game.stateVersion || 0) + 1;
        const dv = game.dice[dieIndex];
        let capturedToken = null;
        let tokenMadeItHome = false;
        let kamikazeCrown = false;

        // 1. Apply Move
        if (token.pos === -1) {
            token.pos = 0;
            token.homePos = -1;
        } else if (token.homePos >= 0) {
            token.homePos += dv;
            if (token.homePos >= 5) {
                token.homePos = 5;
                token.finished = true;
                tokenMadeItHome = true;
                currentPlayer.finishedCount += 1;
            }
        } else {
            const nextPos = token.pos + dv;
            if (nextPos > 50) {
                token.pos = 51;
                token.homePos = nextPos - 51;
                if (token.homePos >= 5) {
                    token.homePos = 5;
                    token.finished = true;
                    tokenMadeItHome = true;
                    currentPlayer.finishedCount += 1;
                }
            } else {
                token.pos = nextPos;
            }
        }

        // 2. Kamikaze Capture (matches Local Ludo 1:1):
        //    Only captures a lone vulnerable opponent token on a non-safe square,
        //    sending the victim back to yard AND immediately crowning the attacker home!
        const absIdx = getAbsIdx(token);
        if (absIdx >= 0 && !SAFE_INDICES.has(absIdx)) {
            const opponentsHere = [];
            for (const otherPlayer of game.players) {
                if (otherPlayer.userId === currentPlayer.userId) continue;
                for (const oppToken of otherPlayer.tokens) {
                    if (getAbsIdx(oppToken) === absIdx) {
                        opponentsHere.push({ player: otherPlayer, token: oppToken });
                    }
                }
            }

            if (opponentsHere.length === 1) {
                const { player: victimPlayer, token: victimToken } = opponentsHere[0];
                victimToken.pos = -1;
                victimToken.homePos = -1;
                victimToken.finished = false;

                // Kamikaze crown: attacker immediately finishes home!
                token.pos = 51;
                token.homePos = 5;
                token.finished = true;
                tokenMadeItHome = true;
                kamikazeCrown = true;
                currentPlayer.finishedCount += 1;

                capturedToken = {
                    victimUserId: victimPlayer.userId,
                    victimName: victimPlayer.name,
                    victimSeat: victimToken.seat,
                    victimTokenId: victimToken.id,
                };
            }
        }

        game.usedDice[dieIndex] = true;

        // 3. Check Win Condition
        if (currentPlayer.finishedCount >= currentPlayer.totalTokens) {
            if (!game.rankings.includes(currentPlayer.userId)) {
                game.rankings.push(currentPlayer.userId);
            }
            if (!game.winner) {
                game.winner = currentPlayer.userId;
            }

            const unfinished = game.players.filter((p) => p.finishedCount < p.totalTokens);
            if (unfinished.length <= 1) {
                if (unfinished.length === 1 && !game.rankings.includes(unfinished[0].userId)) {
                    game.rankings.push(unfinished[0].userId);
                }
                game.phase = 'finished';
                game.finished = true;
                game.movableByDie = [[], []];
                game.movableTokens = [];
                game.lastMove = {
                    userId: currentPlayer.userId,
                    seat,
                    tokenId,
                    dieIndex,
                    diceValue: dv,
                    captured: capturedToken,
                    reachedHome: tokenMadeItHome,
                    kamikazeCrown,
                    bonusRoll: false,
                };

                return {
                    action: 'broadcast',
                    event: 'ludo-game-over',
                    data: {
                        gameState: this._publicState(game),
                        winner: currentPlayer,
                        rankings: game.rankings,
                        finished: true,
                    },
                };
            }
        }

        // 4. Check if the other die is unused and has legal moves
        const otherIdx = dieIndex === 0 ? 1 : 0;
        if (!game.usedDice[otherIdx] && currentPlayer.finishedCount < currentPlayer.totalTokens) {
            const otherMovable = this._getMovableTokenKeys(currentPlayer, game.dice[otherIdx], game.players);
            if (otherMovable.length > 0) {
                game.movableByDie = otherIdx === 0 ? [otherMovable, []] : [[], otherMovable];
                game.movableTokens = otherMovable;
                game.lastMove = {
                    userId: currentPlayer.userId,
                    seat,
                    tokenId,
                    dieIndex,
                    diceValue: dv,
                    captured: capturedToken,
                    reachedHome: tokenMadeItHome,
                    kamikazeCrown,
                    bonusRoll: false,
                };

                return {
                    action: 'broadcast',
                    event: 'ludo-state-update',
                    data: {
                        gameState: this._publicState(game),
                        lastMove: game.lastMove,
                        message: capturedToken
                            ? `${currentPlayer.name} captured ${capturedToken.victimName} & crowned home! Play remaining die (${game.dice[otherIdx]}).`
                            : `${currentPlayer.name}: Play remaining die (${game.dice[otherIdx]}).`,
                    },
                };
            }
        }

        // 5. Turn Complete — Double-6 Bonus Turn (matches Local Ludo 1:1!)
        const rolledDouble6 = game.dice[0] === 6 && game.dice[1] === 6;
        const getsBonusRoll = rolledDouble6 && currentPlayer.finishedCount < currentPlayer.totalTokens;

        game.lastMove = {
            userId: currentPlayer.userId,
            seat,
            tokenId,
            dieIndex,
            diceValue: dv,
            captured: capturedToken,
            reachedHome: tokenMadeItHome,
            kamikazeCrown,
            bonusRoll: getsBonusRoll,
        };

        if (getsBonusRoll) {
            game.phase = 'rolling';
            game.usedDice = [false, false];
            game.movableByDie = [[], []];
            game.movableTokens = [];
            return {
                action: 'broadcast',
                event: 'ludo-state-update',
                data: {
                    gameState: this._publicState(game),
                    lastMove: game.lastMove,
                    message: `${currentPlayer.name} rolled Double 6! Roll again!`,
                },
            };
        }

        const actorName = currentPlayer.name;
        this._advanceTurn(game, false);
        const nextPlayer = game.players[game.currentTurnIndex];

        return {
            action: 'broadcast',
            event: 'ludo-state-update',
            data: {
                gameState: this._publicState(game),
                lastMove: game.lastMove,
                message: capturedToken
                    ? `${actorName} captured ${capturedToken.victimName} & crowned home! ${nextPlayer.name}'s turn.`
                    : `${nextPlayer.name}'s turn! Tap dice to roll.`,
            },
        };
    }

    // ─── Disconnect Cleanup ──────────────────────────────────────────────────
    removePlayer(roomId, userId) {
        const game = this.activeGames.get(roomId);
        if (!game || game.phase === 'finished') return null;

        const idx = game.players.findIndex((p) => p.userId === userId);
        if (idx === -1) return null;

        game.players[idx].forfeited = true;
        const activePlayers = game.players.filter((p) => !p.forfeited && p.finishedCount < p.totalTokens);

        if (activePlayers.length <= 1) {
            const victor = activePlayers[0] || game.players.find((p) => !p.forfeited);
            if (victor && !game.winner) {
                game.winner = victor.userId;
                if (!game.rankings.includes(victor.userId)) game.rankings.push(victor.userId);
            }
            game.phase = 'finished';
            game.finished = true;
            return {
                action: 'broadcast',
                event: 'ludo-game-over',
                data: {
                    gameState: this._publicState(game),
                    winner: victor || null,
                    rankings: game.rankings,
                    finished: true,
                },
            };
        }

        if (game.currentTurnUserId === userId) {
            this._advanceTurn(game, false);
        }

        return {
            action: 'broadcast',
            event: 'ludo-state-update',
            data: {
                gameState: this._publicState(game),
                message: `${game.players[idx].name} left the match.`,
            },
        };
    }

    // ─── Turn Management ─────────────────────────────────────────────────────
    _advanceTurn(game, keepLastDiceForAnimation = false) {
        let attempts = 0;
        let nextIndex = game.currentTurnIndex;

        do {
            nextIndex = (nextIndex + 1) % game.players.length;
            attempts += 1;
        } while (
            (game.players[nextIndex].finishedCount >= game.players[nextIndex].totalTokens ||
                game.players[nextIndex].forfeited) &&
            attempts < game.players.length
        );

        game.currentTurnIndex = nextIndex;
        game.currentTurnUserId = game.players[nextIndex].userId;
        game.phase = 'rolling';
        if (!keepLastDiceForAnimation) {
            game.usedDice = [false, false];
        }
        game.movableByDie = [[], []];
        game.movableTokens = [];
        game.turnNumber += 1;
    }

    // ─── Owner-Aware Blockades & Legal Moves ─────────────────────────────────
    _buildBlockadeMap(allPlayers) {
        const counts = {};
        for (const p of allPlayers) {
            for (const t of p.tokens) {
                const absIdx = getAbsIdx(t);
                if (absIdx < 0) continue;
                const key = `${absIdx}_${p.userId}`;
                counts[key] = (counts[key] || 0) + 1;
            }
        }
        return counts;
    }

    _isBlockadedByOpponents(absIdx, myUserId, bdMap) {
        for (const [key, count] of Object.entries(bdMap)) {
            if (count >= 2) {
                const splitIdx = key.indexOf('_');
                const idx = parseInt(key.slice(0, splitIdx), 10);
                const ownerId = key.slice(splitIdx + 1);
                if (idx === absIdx && ownerId !== myUserId) {
                    return true;
                }
            }
        }
        return false;
    }

    _isPathClear(token, steps, player, bdMap) {
        for (let s = 1; s <= steps; s++) {
            const stepPos = token.pos + s;
            if (stepPos > 50) break;
            const absIdx = (PLAYER_START[token.seat] + stepPos) % 52;
            if (this._isBlockadedByOpponents(absIdx, player.userId, bdMap)) {
                return false;
            }
        }
        return true;
    }

    _getMovableTokenKeys(player, dv, allPlayers) {
        const movable = [];
        const bdMap = this._buildBlockadeMap(allPlayers);

        for (const token of player.tokens) {
            if (token.finished) continue;

            if (token.pos === -1) {
                if (dv === 6) {
                    const startAbs = PLAYER_START[token.seat];
                    if (!this._isBlockadedByOpponents(startAbs, player.userId, bdMap)) {
                        movable.push(tokenKey(token.seat, token.id));
                    }
                }
                continue;
            }

            if (token.homePos >= 0) {
                if (token.homePos + dv <= 5) {
                    movable.push(tokenKey(token.seat, token.id));
                }
                continue;
            }

            const nextPos = token.pos + dv;
            if (nextPos > 55) continue;

            if (this._isPathClear(token, Math.min(dv, 51 - token.pos), player, bdMap)) {
                movable.push(tokenKey(token.seat, token.id));
            }
        }

        return movable;
    }

    // ─── State Helpers ───────────────────────────────────────────────────────
    getState(roomId, userId) {
        const state = this.getGameState(roomId, userId);
        if (!state) {
            return { action: 'error', targetId: userId, message: 'Game not found' };
        }
        return {
            action: 'emit',
            targetId: userId,
            event: 'game-state-sync',
            data: {
                gameState: state,
                gameType: 'ludo',
                stateVersion: state.stateVersion || 1,
                timestamp: Date.now(),
            },
        };
    }

    getGameState(roomId) {
        const game = this.activeGames.get(roomId);
        if (!game) return null;
        return this._publicState(game);
    }

    _publicState(game) {
        return {
            type: 'ludo',
            stateVersion: game.stateVersion || 1,
            roomId: game.roomId,
            isTwoHouseMode: game.isTwoHouseMode,
            players: game.players,
            currentTurnIndex: game.currentTurnIndex,
            currentTurnUserId: game.currentTurnUserId,
            phase: game.phase,
            dice: game.dice,
            diceValue: game.dice[0],
            usedDice: game.usedDice,
            movableByDie: game.movableByDie,
            movableTokens: game.movableTokens,
            rollSequence: game.rollSequence || 0,
            lastRollerUserId: game.lastRollerUserId || null,
            lastMove: game.lastMove,
            winner: game.winner,
            rankings: game.rankings,
            turnNumber: game.turnNumber,
            finished: Boolean(game.finished),
        };
    }

    endGame(roomId) {
        this.activeGames.delete(roomId);
        return {
            action: 'broadcast',
            event: 'ludo-ended',
            data: { message: 'Ludo match ended.' },
        };
    }
}

module.exports = new LudoEngine();
