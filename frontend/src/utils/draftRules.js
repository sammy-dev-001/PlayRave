/**
 * Client-side 10x10 Nigerian Draft (International Draughts) rules & AI.
 * Mirrors backend/src/games/DraftEngine.js 1:1.
 */

export const SIZE = 10;
export const P1 = 'p1';
export const P2 = 'p2';
export const MAX_QUIET_KING_MOVES = 40;

const DIAGONALS = [
    [-1, -1],
    [-1, 1],
    [1, -1],
    [1, 1],
];

const inBounds = (r, c) => r >= 0 && r < SIZE && c >= 0 && c < SIZE;
const posKey = (r, c) => `${r},${c}`;

export const createInitialBoard = () => {
    const board = Array.from({ length: SIZE }, () => Array(SIZE).fill(null));
    for (let r = 0; r < SIZE; r++) {
        for (let c = 0; c < SIZE; c++) {
            if ((r + c) % 2 === 1) {
                if (r <= 3) board[r][c] = { owner: P2, isKing: false };
                else if (r >= 6) board[r][c] = { owner: P1, isKing: false };
            }
        }
    }
    return board;
};

export const cloneBoard = (board) =>
    board.map((row) => row.map((cell) => (cell ? { ...cell } : null)));

const findCaptureSequences = (board, r, c, piece, capturedSet = new Set()) => {
    const sequences = [];

    if (!piece.isKing) {
        for (const [dr, dc] of DIAGONALS) {
            const mr = r + dr;
            const mc = c + dc;
            const lr = r + dr * 2;
            const lc = c + dc * 2;
            if (!inBounds(lr, lc)) continue;

            const mid = board[mr][mc];
            const mKey = posKey(mr, mc);
            if (mid && mid.owner !== piece.owner && !capturedSet.has(mKey) && !board[lr][lc]) {
                const nextCaptured = new Set(capturedSet);
                nextCaptured.add(mKey);

                const prevOrigin = board[r][c];
                board[r][c] = null;
                board[lr][lc] = piece;

                const sub = findCaptureSequences(board, lr, lc, piece, nextCaptured);

                board[lr][lc] = null;
                board[r][c] = prevOrigin;

                if (sub.length === 0) {
                    sequences.push({
                        path: [{ r: lr, c: lc }],
                        captures: [{ r: mr, c: mc }],
                    });
                } else {
                    for (const s of sub) {
                        sequences.push({
                            path: [{ r: lr, c: lc }, ...s.path],
                            captures: [{ r: mr, c: mc }, ...s.captures],
                        });
                    }
                }
            }
        }
    } else {
        for (const [dr, dc] of DIAGONALS) {
            let sr = r + dr;
            let sc = c + dc;

            while (inBounds(sr, sc) && !board[sr][sc]) {
                sr += dr;
                sc += dc;
            }

            if (!inBounds(sr, sc)) continue;
            const target = board[sr][sc];
            const tKey = posKey(sr, sc);
            if (!target || target.owner === piece.owner || capturedSet.has(tKey)) continue;

            let lr = sr + dr;
            let lc = sc + dc;
            const prevOrigin = board[r][c];
            board[r][c] = null;

            while (inBounds(lr, lc) && !board[lr][lc]) {
                const nextCaptured = new Set(capturedSet);
                nextCaptured.add(tKey);

                board[lr][lc] = piece;
                const sub = findCaptureSequences(board, lr, lc, piece, nextCaptured);
                board[lr][lc] = null;

                if (sub.length === 0) {
                    sequences.push({
                        path: [{ r: lr, c: lc }],
                        captures: [{ r: sr, c: sc }],
                    });
                } else {
                    for (const s of sub) {
                        sequences.push({
                            path: [{ r: lr, c: lc }, ...s.path],
                            captures: [{ r: sr, c: sc }, ...s.captures],
                        });
                    }
                }

                lr += dr;
                lc += dc;
            }

            board[r][c] = prevOrigin;
        }
    }

    return sequences;
};

const findQuietMovesForPiece = (board, r, c, piece) => {
    const moves = [];
    if (!piece.isKing) {
        const forwardDr = piece.owner === P1 ? -1 : 1;
        for (const dc of [-1, 1]) {
            const nr = r + forwardDr;
            const nc = c + dc;
            if (inBounds(nr, nc) && !board[nr][nc]) {
                moves.push({
                    from: { r, c },
                    to: { r: nr, c: nc },
                    path: [{ r: nr, c: nc }],
                    captures: [],
                });
            }
        }
    } else {
        for (const [dr, dc] of DIAGONALS) {
            let nr = r + dr;
            let nc = c + dc;
            while (inBounds(nr, nc) && !board[nr][nc]) {
                moves.push({
                    from: { r, c },
                    to: { r: nr, c: nc },
                    path: [{ r: nr, c: nc }],
                    captures: [],
                });
                nr += dr;
                nc += dc;
            }
        }
    }
    return moves;
};

const buildMoveSignature = (move) =>
    `${move.from.r},${move.from.c}>` + move.path.map((p) => `${p.r},${p.c}`).join('>');

export const getLegalMoves = (board, player) => {
    const working = cloneBoard(board);
    const allCaptures = [];
    let maxCapLen = 0;

    for (let r = 0; r < SIZE; r++) {
        for (let c = 0; c < SIZE; c++) {
            const p = working[r][c];
            if (!p || p.owner !== player) continue;
            const seqs = findCaptureSequences(working, r, c, p);
            for (const seq of seqs) {
                if (seq.captures.length > maxCapLen) maxCapLen = seq.captures.length;
                const to = seq.path[seq.path.length - 1];
                const m = { from: { r, c }, to, path: seq.path, captures: seq.captures };
                m.id = buildMoveSignature(m);
                allCaptures.push(m);
            }
        }
    }

    if (maxCapLen > 0) {
        return allCaptures.filter((m) => m.captures.length === maxCapLen);
    }

    const quiet = [];
    for (let r = 0; r < SIZE; r++) {
        for (let c = 0; c < SIZE; c++) {
            const p = working[r][c];
            if (!p || p.owner !== player) continue;
            for (const m of findQuietMovesForPiece(working, r, c, p)) {
                m.id = buildMoveSignature(m);
                quiet.push(m);
            }
        }
    }
    return quiet;
};

export const applyDraftMove = (board, move) => {
    const next = cloneBoard(board);
    const piece = { ...next[move.from.r][move.from.c] };
    next[move.from.r][move.from.c] = null;

    for (const cap of move.captures || []) {
        next[cap.r][cap.c] = null;
    }

    let promoted = false;
    if (!piece.isKing) {
        if (
            (piece.owner === P1 && move.to.r === 0) ||
            (piece.owner === P2 && move.to.r === SIZE - 1)
        ) {
            piece.isKing = true;
            promoted = true;
        }
    }

    next[move.to.r][move.to.c] = piece;
    return { board: next, promoted };
};

export const countPieces = (board) => {
    let p1 = 0;
    let p2 = 0;
    let p1Kings = 0;
    let p2Kings = 0;
    for (let r = 0; r < SIZE; r++) {
        for (let c = 0; c < SIZE; c++) {
            const cell = board[r][c];
            if (!cell) continue;
            if (cell.owner === P1) {
                p1 += 1;
                if (cell.isKing) p1Kings += 1;
            } else {
                p2 += 1;
                if (cell.isKing) p2Kings += 1;
            }
        }
    }
    return { p1, p2, p1Kings, p2Kings };
};

const evaluateBoard = (board, aiPlayer = P2) => {
    let score = 0;
    for (let r = 0; r < SIZE; r++) {
        for (let c = 0; c < SIZE; c++) {
            const cell = board[r][c];
            if (!cell) continue;
            const base = cell.isKing ? 28 : 10;
            const advance = cell.isKing
                ? 0
                : cell.owner === P2
                    ? r * 0.45
                    : (SIZE - 1 - r) * 0.45;
            const centerBonus = r >= 3 && r <= 6 && c >= 2 && c <= 7 ? 0.8 : 0;
            const edgeSafety = c === 0 || c === SIZE - 1 ? 0.4 : 0;
            const val = base + advance + centerBonus + edgeSafety;
            score += cell.owner === aiPlayer ? val : -val;
        }
    }
    return score;
};

const minimax = (board, depth, alpha, beta, turnPlayer, aiPlayer) => {
    const moves = getLegalMoves(board, turnPlayer);
    if (moves.length === 0) {
        return turnPlayer === aiPlayer ? -50000 - depth : 50000 + depth;
    }
    if (depth === 0) return evaluateBoard(board, aiPlayer);

    const maximizing = turnPlayer === aiPlayer;
    const nextPlayer = turnPlayer === P1 ? P2 : P1;

    // Limit branching width at deep plies so Hard AI responds smoothly on mobile
    const candidates = moves.length > 16 ? moves.slice(0, 16) : moves;

    if (maximizing) {
        let best = -Infinity;
        for (const m of candidates) {
            const { board: nextB } = applyDraftMove(board, m);
            const val = minimax(nextB, depth - 1, alpha, beta, nextPlayer, aiPlayer);
            if (val > best) best = val;
            if (best > alpha) alpha = best;
            if (alpha >= beta) break;
        }
        return best;
    }

    let best = Infinity;
    for (const m of candidates) {
        const { board: nextB } = applyDraftMove(board, m);
        const val = minimax(nextB, depth - 1, alpha, beta, nextPlayer, aiPlayer);
        if (val < best) best = val;
        if (best < beta) beta = best;
        if (alpha >= beta) break;
    }
    return best;
};

export const getDraftAIMove = (board, aiPlayer = P2, difficulty = 'medium') => {
    const moves = getLegalMoves(board, aiPlayer);
    if (moves.length === 0) return null;
    if (moves.length === 1) return moves[0];

    if (difficulty === 'easy') {
        return moves[Math.floor(Math.random() * moves.length)];
    }

    const depth = difficulty === 'hard' ? 4 : 2;
    const nextPlayer = aiPlayer === P1 ? P2 : P1;
    let bestMove = moves[0];
    let bestScore = -Infinity;

    for (const m of moves) {
        const { board: nextB } = applyDraftMove(board, m);
        const score = minimax(nextB, depth, -Infinity, Infinity, nextPlayer, aiPlayer);
        if (score > bestScore) {
            bestScore = score;
            bestMove = m;
        }
    }
    return bestMove;
};
