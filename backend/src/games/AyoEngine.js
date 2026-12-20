const { v4: uuidv4 } = require('uuid');

const P1 = 'p1';
const P2 = 'p2';
const PITS_PER_SIDE = 6;
const TOTAL_PITS = 12;
const INITIAL_SEEDS = 4;
const WIN_THRESHOLD = 25;
const MAX_STALE_MOVES = 60; // Safeguard against endless 2-seed chase loops

const createInitialPits = () => Array(TOTAL_PITS).fill(INITIAL_SEEDS);

const getSideRange = (player) => (player === P1 ? [0, 5] : [6, 11]);
const getOpponent = (player) => (player === P1 ? P2 : P1);

const isOwnPit = (pitIndex, player) => {
    const [start, end] = getSideRange(player);
    return pitIndex >= start && pitIndex <= end;
};

const sumSide = (pits, player) => {
    const [start, end] = getSideRange(player);
    let total = 0;
    for (let i = start; i <= end; i++) total += pits[i];
    return total;
};

/**
 * Simulates sowing from pitIndex without mutating input pits.
 * Implements authentic Oware / Ayo Abapa rules:
 * - Counter-clockwise sowing, skipping the originating pit on full laps (12+ seeds).
 * - Backwards chain capture on opponent's pits landing on 2 or 3 seeds.
 * - Grand Slam protection: if a capture would wipe out all opponent seeds,
 *   the seeds are sown normally but no capture is taken.
 */
const simulateSowAndCapture = (pits, pitIndex, player) => {
    const nextPits = [...pits];
    const seedsPicked = nextPits[pitIndex];
    nextPits[pitIndex] = 0;

    const sownPits = [];
    let cursor = pitIndex;
    let remaining = seedsPicked;

    while (remaining > 0) {
        cursor = (cursor + 1) % TOTAL_PITS;
        if (cursor === pitIndex) continue; // Skip starting pit on full lap
        nextPits[cursor] += 1;
        sownPits.push(cursor);
        remaining -= 1;
    }

    const lastPit = cursor;
    const opponent = getOpponent(player);
    const [oppStart, oppEnd] = getSideRange(opponent);

    // Check backwards chain capture if last seed landed on opponent's side
    const candidateCaptures = [];
    if (lastPit >= oppStart && lastPit <= oppEnd) {
        let idx = lastPit;
        while (idx >= oppStart && (nextPits[idx] === 2 || nextPits[idx] === 3)) {
            candidateCaptures.push(idx);
            idx -= 1;
        }
    }

    let capturedPits = [];
    let capturedCount = 0;
    let grandSlamProtected = false;

    if (candidateCaptures.length > 0) {
        const oppTotalBeforeCapture = sumSide(nextPits, opponent);
        const potentialCapture = candidateCaptures.reduce((acc, i) => acc + nextPits[i], 0);

        // Abapa Grand Slam rule: cannot leave opponent with 0 seeds via capture
        if (potentialCapture === oppTotalBeforeCapture) {
            grandSlamProtected = true;
        } else {
            capturedPits = candidateCaptures;
            capturedCount = potentialCapture;
            for (const i of capturedPits) {
                nextPits[i] = 0;
            }
        }
    }

    return {
        pits: nextPits,
        seedsPicked,
        sownPits,
        lastPit,
        capturedPits,
        capturedCount,
        grandSlamProtected,
    };
};

/**
 * Returns legal pit indices for `player` under Abapa feeding rules:
 * If the opponent has 0 seeds, the player MUST choose a pit that feeds
 * at least one seed onto the opponent's side (if any such move exists).
 */
const getLegalMoves = (pits, player) => {
    const [start, end] = getSideRange(player);
    const opponent = getOpponent(player);
    const nonEmpty = [];

    for (let i = start; i <= end; i++) {
        if (pits[i] > 0) nonEmpty.push(i);
    }

    if (nonEmpty.length === 0) return [];

    if (sumSide(pits, opponent) === 0) {
        const feedingMoves = nonEmpty.filter((pitIndex) => {
            const sim = simulateSowAndCapture(pits, pitIndex, player);
            return sumSide(sim.pits, opponent) > 0;
        });
        // If at least one feeding move exists, player MUST play one of them.
        // If none can feed, return empty so the match concludes and awards remaining seeds.
        return feedingMoves;
    }

    return nonEmpty;
};

const settleRemainingSeeds = (pits, stores) => {
    const finalStores = {
        p1: stores.p1 + sumSide(pits, P1),
        p2: stores.p2 + sumSide(pits, P2),
    };
    const clearedPits = Array(TOTAL_PITS).fill(0);
    let winner = null;
    let isDraw = false;

    if (finalStores.p1 > finalStores.p2) winner = P1;
    else if (finalStores.p2 > finalStores.p1) winner = P2;
    else isDraw = true;

    return { pits: clearedPits, stores: finalStores, winner, isDraw };
};

/**
 * Pure state transition for a single Ayo/Oware move.
 * Returns { valid, error?, pits, stores, turn, winner, isDraw, movesWithoutCapture, lastMove }.
 */
const applyAyoMove = (state, pitIndex, player) => {
    const { pits, stores, turn, movesWithoutCapture = 0, moveCount = 0 } = state;

    if (state.winner || state.isDraw) {
        return { valid: false, error: 'Match already finished' };
    }
    if (player !== turn) {
        return { valid: false, error: 'Not your turn' };
    }
    if (!Number.isInteger(pitIndex) || !isOwnPit(pitIndex, player)) {
        return { valid: false, error: 'Invalid pit selection' };
    }

    const legalMoves = getLegalMoves(pits, player);
    if (!legalMoves.includes(pitIndex)) {
        return { valid: false, error: 'Illegal move (must feed opponent if empty)' };
    }

    const sim = simulateSowAndCapture(pits, pitIndex, player);
    let nextPits = sim.pits;
    let nextStores = {
        p1: stores.p1 + (player === P1 ? sim.capturedCount : 0),
        p2: stores.p2 + (player === P2 ? sim.capturedCount : 0),
    };
    const nextTurn = getOpponent(player);
    const nextStale = sim.capturedCount > 0 ? 0 : movesWithoutCapture + 1;
    const nextMoveCount = moveCount + 1;

    let winner = null;
    let isDraw = false;
    let endedByNoFeed = false;

    // 1. Immediate majority victory (25+ seeds) or 24-24 draw
    if (nextStores.p1 >= WIN_THRESHOLD) {
        winner = P1;
    } else if (nextStores.p2 >= WIN_THRESHOLD) {
        winner = P2;
    } else if (nextStores.p1 === 24 && nextStores.p2 === 24) {
        isDraw = true;
    } else {
        // 2. Check if next player has any legal move (or stale loop limit reached)
        const nextLegal = getLegalMoves(nextPits, nextTurn);
        if (nextLegal.length === 0 || nextStale >= MAX_STALE_MOVES) {
            endedByNoFeed = nextLegal.length === 0;
            const settled = settleRemainingSeeds(nextPits, nextStores);
            nextPits = settled.pits;
            nextStores = settled.stores;
            winner = settled.winner;
            isDraw = settled.isDraw;
        }
    }

    return {
        valid: true,
        pits: nextPits,
        stores: nextStores,
        turn: nextTurn,
        winner,
        isDraw,
        movesWithoutCapture: nextStale,
        moveCount: nextMoveCount,
        lastMove: {
            moveNumber: nextMoveCount,
            player,
            pitIndex,
            seedsPicked: sim.seedsPicked,
            sownPits: sim.sownPits,
            lastPit: sim.lastPit,
            capturedPits: sim.capturedPits,
            capturedCount: sim.capturedCount,
            grandSlamProtected: sim.grandSlamProtected,
            endedByNoFeed,
        },
    };
};

// ── AI Evaluation & Minimax (Alpha-Beta) ─────────────────────────────────

const evaluatePosition = (pits, stores, aiPlayer) => {
    const opp = getOpponent(aiPlayer);
    const scoreDiff = (stores[aiPlayer] - stores[opp]) * 14;
    const sideDiff = (sumSide(pits, aiPlayer) - sumSide(pits, opp)) * 1.6;

    const [aiStart, aiEnd] = getSideRange(aiPlayer);
    const [oppStart, oppEnd] = getSideRange(opp);

    let tactical = 0;
    for (let i = aiStart; i <= aiEnd; i++) {
        if (pits[i] === 1 || pits[i] === 2) tactical -= 2.2; // Vulnerable
        else if (pits[i] >= 6) tactical += 2.5; // Strong sowing ammunition
    }
    for (let i = oppStart; i <= oppEnd; i++) {
        if (pits[i] === 1 || pits[i] === 2) tactical += 2.0; // Capturable target
    }

    return scoreDiff + sideDiff + tactical;
};

const minimax = (state, depth, alpha, beta, maximizing, aiPlayer) => {
    if (state.winner === aiPlayer) return 100000 + depth * 10;
    if (state.winner === getOpponent(aiPlayer)) return -100000 - depth * 10;
    if (state.isDraw) return 0;
    if (depth === 0) return evaluatePosition(state.pits, state.stores, aiPlayer);

    const moves = getLegalMoves(state.pits, state.turn);
    if (moves.length === 0) return evaluatePosition(state.pits, state.stores, aiPlayer);

    if (maximizing) {
        let best = -Infinity;
        for (const pit of moves) {
            const next = applyAyoMove(state, pit, state.turn);
            if (!next.valid) continue;
            const val = minimax(next, depth - 1, alpha, beta, false, aiPlayer);
            if (val > best) best = val;
            if (best > alpha) alpha = best;
            if (alpha >= beta) break;
        }
        return best;
    }

    let best = Infinity;
    for (const pit of moves) {
        const next = applyAyoMove(state, pit, state.turn);
        if (!next.valid) continue;
        const val = minimax(next, depth - 1, alpha, beta, true, aiPlayer);
        if (val < best) best = val;
        if (best < beta) beta = best;
        if (alpha >= beta) break;
    }
    return best;
};

const getAIMove = (matchState, aiPlayer = P2, depth = 4) => {
    const legalMoves = getLegalMoves(matchState.pits, aiPlayer);
    if (legalMoves.length === 0) return null;
    if (legalMoves.length === 1) return legalMoves[0];

    let bestMove = legalMoves[0];
    let bestScore = -Infinity;

    for (const pit of legalMoves) {
        const next = applyAyoMove(matchState, pit, aiPlayer);
        if (!next.valid) continue;
        const val = minimax(next, depth - 1, -Infinity, Infinity, false, aiPlayer);
        if (val > bestScore) {
            bestScore = val;
            bestMove = pit;
        }
    }

    return bestMove;
};

// ── AyoEngine Class (Server-Authoritative) ──────────────────────────────

class AyoEngine {
    constructor() {
        this.activeGames = new Map();
        this.intercepts = ['ayo-ai-turn'];
    }

    createMatch(p1, p2) {
        return {
            matchId: uuidv4(),
            p1,
            p2,
            pits: createInitialPits(),
            stores: { p1: 0, p2: 0 },
            turn: P1,
            winner: null,
            isDraw: false,
            movesWithoutCapture: 0,
            moveCount: 0,
            lastMove: null,
        };
    }

    createPairs(players) {
        const shuffled = [...players].sort(() => 0.5 - Math.random());
        const matches = [];

        while (shuffled.length >= 2) {
            const p1 = shuffled.pop();
            const p2 = shuffled.pop();
            matches.push(this.createMatch(p1, p2));
        }

        if (shuffled.length === 1) {
            matches.push(this.createMatch(shuffled.pop(), 'ai'));
        }

        return matches;
    }

    startGame(room, options = {}) {
        const roomId = room.id;
        const hostParticipates = options.hostParticipates !== false;

        const players = (hostParticipates ? room.players : room.players.filter((p) => !p.isHost))
            .map((p) => p.userId);

        const gameState = {
            phase: 'playing', // playing | finished
            round: 1,
            matches: this.createPairs(players),
            tournamentWinner: null,
            finished: false,
        };

        this.activeGames.set(roomId, gameState);

        const progression = this.checkRoundProgression(roomId, gameState);

        const gameStartedInstruction = {
            action: 'broadcast',
            event: 'game-started',
            data: {
                gameType: 'ayo',
                gameState,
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

        return [gameStartedInstruction, ...progression];
    }

    handleIntercept(eventName, payload, roomId) {
        if (eventName !== 'ayo-ai-turn') return null;

        const gameState = this.activeGames.get(roomId);
        if (!gameState || gameState.phase !== 'playing') return null;

        const { matchId } = payload || {};
        const match = gameState.matches.find((m) => m.matchId === matchId);
        if (!match || match.winner || match.isDraw || match.turn !== P2 || match.p2 !== 'ai') {
            return null;
        }

        const chosenPit = getAIMove(match, P2, 4);
        if (chosenPit === null) {
            const settled = settleRemainingSeeds(match.pits, match.stores);
            match.pits = settled.pits;
            match.stores = settled.stores;
            match.winner = settled.winner;
            match.isDraw = settled.isDraw;
        } else {
            const result = applyAyoMove(match, chosenPit, P2);
            if (result.valid) {
                match.pits = result.pits;
                match.stores = result.stores;
                match.turn = result.turn;
                match.winner = result.winner;
                match.isDraw = result.isDraw;
                match.movesWithoutCapture = result.movesWithoutCapture;
                match.moveCount = result.moveCount;
                match.lastMove = result.lastMove;
            }
        }

        return this.checkRoundProgression(roomId, gameState);
    }

    handleEvent(eventName, payload, userId, roomId) {
        const gameState = this.activeGames.get(roomId);
        if (!gameState || gameState.phase !== 'playing') return null;

        if (eventName === 'ayo-get-state') {
            return {
                action: 'emit',
                targetId: userId,
                event: 'game-state',
                data: gameState,
            };
        }

        if (eventName === 'ayo-move') {
            const { matchId, pitIndex } = payload || {};
            const match = matchId
                ? gameState.matches.find((m) => m.matchId === matchId)
                : gameState.matches.find((m) => m.p1 === userId || m.p2 === userId);
            if (!match || match.winner || match.isDraw) return null;

            const expectedOwner = match.p1 === userId ? P1 : match.p2 === userId ? P2 : null;
            if (!expectedOwner || match.turn !== expectedOwner) return null;

            const result = applyAyoMove(match, pitIndex, expectedOwner);
            if (!result.valid) {
                return {
                    action: 'error',
                    targetId: userId,
                    message: result.error || 'Illegal move',
                };
            }

            match.pits = result.pits;
            match.stores = result.stores;
            match.turn = result.turn;
            match.winner = result.winner;
            match.isDraw = result.isDraw;
            match.movesWithoutCapture = result.movesWithoutCapture;
            match.moveCount = result.moveCount;
            match.lastMove = result.lastMove;

            return this.checkRoundProgression(roomId, gameState);
        }

        return null;
    }

    removePlayer(roomId, userId) {
        const gameState = this.activeGames.get(roomId);
        if (!gameState || gameState.phase !== 'playing') return null;

        let changed = false;
        for (const match of gameState.matches) {
            if (match.winner || match.isDraw) continue;
            if (match.p1 === userId) {
                match.winner = P2;
                changed = true;
            } else if (match.p2 === userId) {
                match.winner = P1;
                changed = true;
            }
        }

        if (!changed) return null;
        return this.checkRoundProgression(roomId, gameState);
    }

    checkRoundProgression(roomId, gameState) {
        const allFinished = gameState.matches.every((m) => m.winner !== null || m.isDraw);
        const instructions = [];

        if (!allFinished) {
            for (const match of gameState.matches) {
                if (match.p2 === 'ai' && match.turn === P2 && !match.winner && !match.isDraw) {
                    instructions.push({
                        action: 'schedule',
                        eventToTrigger: 'ayo-ai-turn',
                        delay: 950,
                        data: { matchId: match.matchId },
                    });
                }
            }

            instructions.unshift({
                action: 'broadcast',
                event: 'game-state',
                data: gameState,
            });
            return instructions;
        }

        // All matches in the current round finished
        const winners = [];
        gameState.matches.forEach((m) => {
            if (m.winner === P1) winners.push(m.p1);
            else if (m.winner === P2 && m.p2 !== 'ai') winners.push(m.p2);
            else if (m.isDraw) {
                // In a single 2-player match, preserve the draw cleanly if it's the final match
                if (gameState.matches.length === 1) {
                    winners.push('draw');
                } else {
                    winners.push(m.p2 === 'ai' ? m.p1 : (Math.random() < 0.5 ? m.p1 : m.p2));
                }
            }
        });

        if (winners.length === 0) {
            gameState.phase = 'finished';
            gameState.tournamentWinner = 'ai';
            gameState.finished = true;
        } else if (winners.length === 1) {
            gameState.phase = 'finished';
            gameState.tournamentWinner = winners[0]; // userId or 'draw'
            gameState.finished = true;
        } else {
            gameState.round += 1;
            gameState.matches = this.createPairs(winners);
            for (const match of gameState.matches) {
                if (match.p2 === 'ai' && match.turn === P2) {
                    instructions.push({
                        action: 'schedule',
                        eventToTrigger: 'ayo-ai-turn',
                        delay: 950,
                        data: { matchId: match.matchId },
                    });
                }
            }
        }

        instructions.unshift({
            action: 'broadcast',
            event: 'game-state',
            data: gameState,
        });

        return instructions;
    }
}

const ayoEngine = new AyoEngine();
ayoEngine.createInitialPits = createInitialPits;
ayoEngine.getLegalMoves = getLegalMoves;
ayoEngine.applyAyoMove = applyAyoMove;
ayoEngine.simulateSowAndCapture = simulateSowAndCapture;
ayoEngine.getAIMove = getAIMove;
ayoEngine.P1 = P1;
ayoEngine.P2 = P2;
ayoEngine.WIN_THRESHOLD = WIN_THRESHOLD;

module.exports = ayoEngine;
