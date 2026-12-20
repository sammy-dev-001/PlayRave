/**
 * Client-side Ayo / Oware (Abapa Rules) engine & AI for Local play
 * and smooth step-by-step sowing animations.
 * Mirrors backend/src/games/AyoEngine.js rules 1:1.
 */

export const P1 = 'p1';
export const P2 = 'p2';
export const TOTAL_PITS = 12;
export const INITIAL_SEEDS = 4;
export const WIN_THRESHOLD = 25;
export const MAX_STALE_MOVES = 60;

export const createInitialPits = () => Array(TOTAL_PITS).fill(INITIAL_SEEDS);

export const createInitialGameState = () => ({
    pits: createInitialPits(),
    stores: { p1: 0, p2: 0 },
    turn: P1,
    winner: null,
    isDraw: false,
    movesWithoutCapture: 0,
    moveCount: 0,
    lastMove: null,
});

export const getSideRange = (player) => (player === P1 ? [0, 5] : [6, 11]);
export const getOpponent = (player) => (player === P1 ? P2 : P1);

export const isOwnPit = (pitIndex, player) => {
    const [start, end] = getSideRange(player);
    return pitIndex >= start && pitIndex <= end;
};

export const sumSide = (pits, player) => {
    const [start, end] = getSideRange(player);
    let total = 0;
    for (let i = start; i <= end; i++) total += pits[i];
    return total;
};

export const simulateSowAndCapture = (pits, pitIndex, player) => {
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

export const getLegalMoves = (pits, player) => {
    const [start, end] = getSideRange(player);
    const opponent = getOpponent(player);
    const nonEmpty = [];

    for (let i = start; i <= end; i++) {
        if (pits[i] > 0) nonEmpty.push(i);
    }

    if (nonEmpty.length === 0) return [];

    if (sumSide(pits, opponent) === 0) {
        return nonEmpty.filter((pitIndex) => {
            const sim = simulateSowAndCapture(pits, pitIndex, player);
            return sumSide(sim.pits, opponent) > 0;
        });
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

export const applyAyoMove = (state, pitIndex, player) => {
    const { pits, stores, turn, movesWithoutCapture = 0, moveCount = 0 } = state;

    if (state.winner || state.isDraw) return { valid: false, error: 'Match finished' };
    if (player !== turn) return { valid: false, error: 'Not your turn' };
    if (!Number.isInteger(pitIndex) || !isOwnPit(pitIndex, player)) {
        return { valid: false, error: 'Invalid pit' };
    }

    const legalMoves = getLegalMoves(pits, player);
    if (!legalMoves.includes(pitIndex)) {
        return { valid: false, error: 'Must feed opponent when their side is empty' };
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

    if (nextStores.p1 >= WIN_THRESHOLD) {
        winner = P1;
    } else if (nextStores.p2 >= WIN_THRESHOLD) {
        winner = P2;
    } else if (nextStores.p1 === 24 && nextStores.p2 === 24) {
        isDraw = true;
    } else {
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

/**
 * Generates step-by-step sowing snapshots so the board can visually drop
 * seeds one pit at a time before applying captures.
 */
export const buildSowFrames = (initialPits, pitIndex) => {
    const working = [...initialPits];
    const seedsPicked = working[pitIndex];
    if (seedsPicked <= 0) return [];

    working[pitIndex] = 0;
    const frames = [{ pits: [...working], activePit: pitIndex, phase: 'pickup' }];

    let cursor = pitIndex;
    let remaining = seedsPicked;
    while (remaining > 0) {
        cursor = (cursor + 1) % TOTAL_PITS;
        if (cursor === pitIndex) continue;
        working[cursor] += 1;
        remaining -= 1;
        frames.push({ pits: [...working], activePit: cursor, phase: 'sow' });
    }

    return frames;
};

// ── Difficulty-Scaled AI (Easy / Medium / Hard) ──────────────────────────

const evaluatePosition = (pits, stores, aiPlayer) => {
    const opp = getOpponent(aiPlayer);
    const scoreDiff = (stores[aiPlayer] - stores[opp]) * 14;
    const sideDiff = (sumSide(pits, aiPlayer) - sumSide(pits, opp)) * 1.6;

    const [aiStart, aiEnd] = getSideRange(aiPlayer);
    const [oppStart, oppEnd] = getSideRange(opp);

    let tactical = 0;
    for (let i = aiStart; i <= aiEnd; i++) {
        if (pits[i] === 1 || pits[i] === 2) tactical -= 2.2;
        else if (pits[i] >= 6) tactical += 2.5;
    }
    for (let i = oppStart; i <= oppEnd; i++) {
        if (pits[i] === 1 || pits[i] === 2) tactical += 2.0;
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

export const getAyoAIMove = (state, aiPlayer = P2, difficulty = 'medium') => {
    const legalMoves = getLegalMoves(state.pits, aiPlayer);
    if (legalMoves.length === 0) return null;
    if (legalMoves.length === 1) return legalMoves[0];

    if (difficulty === 'easy') {
        // 40% chance to pick an immediate capture if available, otherwise random
        if (Math.random() < 0.4) {
            let bestCap = 0;
            let bestPit = null;
            for (const pit of legalMoves) {
                const sim = simulateSowAndCapture(state.pits, pit, aiPlayer);
                if (sim.capturedCount > bestCap) {
                    bestCap = sim.capturedCount;
                    bestPit = pit;
                }
            }
            if (bestPit !== null) return bestPit;
        }
        return legalMoves[Math.floor(Math.random() * legalMoves.length)];
    }

    const depth = difficulty === 'hard' ? 6 : 3;

    // Order moves by immediate capture count so alpha-beta prunes faster
    const ordered = legalMoves
        .map((pit) => ({
            pit,
            immediate: simulateSowAndCapture(state.pits, pit, aiPlayer).capturedCount,
        }))
        .sort((a, b) => b.immediate - a.immediate);

    let bestMove = ordered[0].pit;
    let bestScore = -Infinity;

    for (const { pit } of ordered) {
        const next = applyAyoMove(state, pit, aiPlayer);
        if (!next.valid) continue;
        const score = minimax(next, depth - 1, -Infinity, Infinity, false, aiPlayer);
        if (score > bestScore) {
            bestScore = score;
            bestMove = pit;
        }
    }

    return bestMove;
};
