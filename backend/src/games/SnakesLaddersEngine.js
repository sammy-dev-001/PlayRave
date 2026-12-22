// ============================================================================
// SnakesLaddersEngine.js — Authoritative 2-4 Player Online Snakes & Ladders
// ============================================================================
// Rules:
//  - 10x10 Boustrophedon board (squares 1..100; players start at 0 off-board).
//  - Immediate movement from turn 1 (no waiting for a 6 to enter).
//  - Exact-100 bounce-back: overshooting 100 bounces backward from 100
//    (and triggers any snake/ladder on the bounce-back square!).
//  - Bonus roll on rolling a 6 (3 consecutive 6s forfeits the 3rd roll).
//  - Includes full step-by-step path in `lastMove` so clients animate hops,
//    bounces, ladder climbs, and snake slides identically.
// ============================================================================

const PLAYER_COLORS = ['#FF007F', '#00FFFF', '#FFD700', '#39FF14']; // Pink, Cyan, Yellow, Green
const PLAYER_DARKS = ['#330018', '#003038', '#332b00', '#0e2200'];
const COLOR_NAMES = ['Pink', 'Cyan', 'Yellow', 'Green'];

// 8 Ladders (base -> top) — all unique endpoints
const LADDERS = {
    4: 25,
    13: 46,
    33: 49,
    42: 63,
    50: 69,
    62: 81,
    74: 92,
    84: 97,
};

// 8 Snakes (head -> tail) — all unique endpoints, disjoint from LADDERS
const SNAKES = {
    27: 5,
    40: 3,
    43: 18,
    54: 31,
    66: 45,
    76: 58,
    89: 53,
    99: 41,
};

/**
 * Pure step calculation from `startPos` (0..99) with `diceValue` (1..6).
 * Returns { steps, landedSquare, finalSquare, eventType ('none'|'ladder'|'snake'), bounced }.
 */
const resolveRollMovement = (startPos, diceValue) => {
    const steps = [];
    let cursor = startPos;
    let direction = 1;
    let bounced = false;

    for (let i = 0; i < diceValue; i++) {
        cursor += direction;
        steps.push(cursor);
        if (cursor === 100 && i < diceValue - 1) {
            direction = -1;
            bounced = true;
        }
    }

    const landedSquare = cursor;
    let finalSquare = landedSquare;
    let eventType = 'none';

    if (LADDERS[landedSquare]) {
        finalSquare = LADDERS[landedSquare];
        eventType = 'ladder';
    } else if (SNAKES[landedSquare]) {
        finalSquare = SNAKES[landedSquare];
        eventType = 'snake';
    }

    return {
        fromSquare: startPos,
        steps,
        landedSquare,
        finalSquare,
        eventType,
        bounced,
    };
};

class SnakesLaddersEngine {
    constructor() {
        this.activeGames = new Map();
    }

    handleEvent(eventName, payload = {}, userId, roomId) {
        switch (eventName) {
            case 'snakes-roll-dice':
            case 'roll-dice':
                return this.rollDice(roomId, userId);
            case 'snakes-get-state':
            case 'get-state':
                return this.getState(roomId, userId);
            case 'snakes-end-game':
            case 'end-game':
                return this.endGame(roomId);
            default:
                return { action: 'error', targetId: userId, message: `Unknown Snakes & Ladders event: ${eventName}` };
        }
    }

    startGame(room, options = {}) {
        const roomId = room.id;
        const hostParticipates = options.hostParticipates !== false;

        const participating = hostParticipates
            ? room.players
            : room.players.filter((p) => !p.isHost);

        const numPlayers = Math.min(4, Math.max(2, participating.length));
        const activeSlice = participating.slice(0, numPlayers);

        const players = activeSlice.map((p, idx) => ({
            userId: p.userId,
            name: p.name,
            avatar: p.avatar,
            seatIdx: idx,
            color: PLAYER_COLORS[idx],
            darkBg: PLAYER_DARKS[idx],
            colorName: COLOR_NAMES[idx],
            position: 0, // 0 = start pad; 1..100 = board square
            forfeited: false,
        }));

        const gameState = {
            type: 'snakes-ladders',
            stateVersion: 1,
            roomId,
            players,
            currentTurnIndex: 0,
            currentTurnUserId: players[0].userId,
            phase: 'rolling', // 'rolling' | 'finished'
            diceValue: 1,
            consecutiveSixes: 0,
            rollSequence: 0,
            lastMove: null,
            winner: null,
            turnNumber: 1,
            finished: false,
        };

        this.activeGames.set(roomId, gameState);

        return {
            action: 'broadcast',
            event: 'game-started',
            data: {
                gameType: 'snakes-ladders',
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

    rollDice(roomId, userId, forcedDie = null) {
        const game = this.activeGames.get(roomId);
        if (!game) return { action: 'error', targetId: userId, message: 'Game not found' };
        if (game.phase !== 'rolling') return { action: 'error', targetId: userId, message: 'Match already finished' };
        if (game.currentTurnUserId !== userId) return { action: 'error', targetId: userId, message: 'Not your turn' };

        game.stateVersion = (game.stateVersion || 0) + 1;
        const diceValue = Number.isInteger(forcedDie) ? forcedDie : Math.floor(Math.random() * 6) + 1;
        game.diceValue = diceValue;
        game.rollSequence = (game.rollSequence || 0) + 1;

        const player = game.players[game.currentTurnIndex];

        if (diceValue === 6) {
            game.consecutiveSixes += 1;
        } else {
            game.consecutiveSixes = 0;
        }

        // Triple-6 forfeits the 3rd roll and passes turn
        if (game.consecutiveSixes >= 3) {
            game.consecutiveSixes = 0;
            game.lastMove = {
                moveNumber: game.rollSequence,
                userId: player.userId,
                playerName: player.name,
                seatIdx: player.seatIdx,
                diceValue,
                fromSquare: player.position,
                steps: [],
                landedSquare: player.position,
                finalSquare: player.position,
                eventType: 'triple-six',
                bounced: false,
                bonusRoll: false,
            };
            this._advanceTurn(game);
            const nextPlayer = game.players[game.currentTurnIndex];
            return {
                action: 'broadcast',
                event: 'snakes-state-update',
                data: {
                    gameState: this._publicState(game),
                    lastMove: game.lastMove,
                    message: `${player.name} rolled three 6s! Turn forfeited — ${nextPlayer.name}'s turn.`,
                },
            };
        }

        const move = resolveRollMovement(player.position, diceValue);
        player.position = move.finalSquare;

        const won = player.position === 100;
        const bonusRoll = !won && diceValue === 6;

        game.lastMove = {
            moveNumber: game.rollSequence,
            userId: player.userId,
            playerName: player.name,
            seatIdx: player.seatIdx,
            diceValue,
            ...move,
            bonusRoll,
        };

        if (won) {
            game.winner = player.userId;
            game.phase = 'finished';
            game.finished = true;
            return {
                action: 'broadcast',
                event: 'snakes-game-over',
                data: {
                    gameState: this._publicState(game),
                    winner: player,
                    lastMove: game.lastMove,
                    finished: true,
                    message: `${player.name} reached 100 and won!`,
                },
            };
        }

        let message = '';
        if (move.eventType === 'ladder') {
            message = `${player.name} climbed a ladder ${move.landedSquare} → ${move.finalSquare}!`;
        } else if (move.eventType === 'snake') {
            message = `🐍 Oh no! ${player.name} slid down a snake ${move.landedSquare} → ${move.finalSquare}!`;
        } else if (move.bounced) {
            message = `${player.name} bounced back from 100 to ${move.finalSquare}!`;
        } else {
            message = `${player.name} moved to ${move.finalSquare}.`;
        }

        if (bonusRoll) {
            message += ` Rolled a 6 — roll again!`;
        } else {
            this._advanceTurn(game);
            const nextPlayer = game.players[game.currentTurnIndex];
            message += ` ${nextPlayer.name}'s turn.`;
        }

        return {
            action: 'broadcast',
            event: 'snakes-state-update',
            data: {
                gameState: this._publicState(game),
                lastMove: game.lastMove,
                message,
            },
        };
    }

    removePlayer(roomId, userId) {
        const game = this.activeGames.get(roomId);
        if (!game || game.phase === 'finished') return null;

        const idx = game.players.findIndex((p) => p.userId === userId);
        if (idx === -1) return null;

        game.players[idx].forfeited = true;
        const active = game.players.filter((p) => !p.forfeited);

        if (active.length <= 1) {
            const victor = active[0] || null;
            game.winner = victor ? victor.userId : null;
            game.phase = 'finished';
            game.finished = true;
            return {
                action: 'broadcast',
                event: 'snakes-game-over',
                data: {
                    gameState: this._publicState(game),
                    winner: victor,
                    finished: true,
                },
            };
        }

        if (game.currentTurnUserId === userId) {
            this._advanceTurn(game);
        }

        return {
            action: 'broadcast',
            event: 'snakes-state-update',
            data: {
                gameState: this._publicState(game),
                message: `${game.players[idx].name} left the game.`,
            },
        };
    }

    _advanceTurn(game) {
        let attempts = 0;
        let nextIndex = game.currentTurnIndex;
        do {
            nextIndex = (nextIndex + 1) % game.players.length;
            attempts += 1;
        } while (game.players[nextIndex].forfeited && attempts < game.players.length);

        game.currentTurnIndex = nextIndex;
        game.currentTurnUserId = game.players[nextIndex].userId;
        game.consecutiveSixes = 0;
        game.turnNumber += 1;
    }

    getState(roomId, userId) {
        const state = this.getGameState(roomId);
        if (!state) return { action: 'error', targetId: userId, message: 'Game not found' };
        return {
            action: 'emit',
            targetId: userId,
            event: 'game-state-sync',
            data: {
                gameState: state,
                gameType: 'snakes-ladders',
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
            type: 'snakes-ladders',
            stateVersion: game.stateVersion || 1,
            roomId: game.roomId,
            players: game.players,
            currentTurnIndex: game.currentTurnIndex,
            currentTurnUserId: game.currentTurnUserId,
            phase: game.phase,
            diceValue: game.diceValue,
            rollSequence: game.rollSequence || 0,
            lastMove: game.lastMove,
            winner: game.winner,
            turnNumber: game.turnNumber,
            finished: Boolean(game.finished),
        };
    }

    endGame(roomId) {
        this.activeGames.delete(roomId);
        return {
            action: 'broadcast',
            event: 'snakes-ended',
            data: { message: 'Snakes & Ladders match ended.' },
        };
    }
}

const engine = new SnakesLaddersEngine();
engine.LADDERS = LADDERS;
engine.SNAKES = SNAKES;
engine.resolveRollMovement = resolveRollMovement;

module.exports = engine;
