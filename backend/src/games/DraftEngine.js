// ============================================================================
// DraftEngine.js — Server-Authoritative 10x10 Nigerian Draft (Int'l Draughts)
// ============================================================================
// Authentic 10x10 International / Nigerian Draft Rules:
//  - 10x10 board, 20 pieces per side on dark squares ((r + c) % 2 === 1).
//  - Men move 1 square diagonally forward, but CAPTURE 1 jump forward OR backward!
//  - Flying Kings slide any distance diagonally and capture from long range,
//    landing on any open square beyond the jumped opponent piece.
//  - Mandatory Maximum-Capture (Majority) Rule: when captures exist, players
//    must play a sequence that captures the maximum possible number of pieces.
//  - Mid-chain back-rank pass-through does NOT crown early; a man promotes to
//    Flying King only when its turn ENDS on the back row.
// ============================================================================

const { v4: uuidv4 } = require('uuid');

const SIZE = 10;
const P1 = 'p1'; // Bottom (rows 6..9, moves UP toward row 0)
const P2 = 'p2'; // Top    (rows 0..3, moves DOWN toward row 9)
const MAX_QUIET_KING_MOVES = 40; // Draw safeguard in king-only endgames

const DIAGONALS = [
    [-1, -1],
    [-1, 1],
    [1, -1],
    [1, 1],
];

const inBounds = (r, c) => r >= 0 && r < SIZE && c >= 0 && c < SIZE;
const posKey = (r, c) => `${r},${c}`;

const createInitialBoard = () => {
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

const cloneBoard = (board) =>
    board.map((row) => row.map((cell) => (cell ? { ...cell } : null)));

/**
 * Recursively enumerates all maximal capture sequences starting from (r, c)
 * for `piece` ({ owner, isKing }). `capturedSet` tracks already-jumped enemy
 * squares during this turn (Turkish-strike rule: cannot jump same piece twice,
 * and jumped pieces remain as obstacles until the sequence completes).
 */
const findCaptureSequences = (board, r, c, piece, capturedSet = new Set()) => {
    const sequences = [];

    if (!piece.isKing) {
        // Regular Man: can jump 1 opponent piece forward OR backward!
        for (const [dr, dc] of DIAGONALS) {
            const mr = r + dr;
            const mc = c + dc;
            const lr = r + dr * 2;
            const lc = c + dc * 2;
            if (!inBounds(lr, lc)) continue;

            const mid = board[mr][mc];
            const mKey = posKey(mr, mc);
            if (
                mid &&
                mid.owner !== piece.owner &&
                !capturedSet.has(mKey) &&
                !board[lr][lc]
            ) {
                const nextCaptured = new Set(capturedSet);
                nextCaptured.add(mKey);

                // Temporarily move piece on board for accurate self-square vacating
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
        // Flying King: slides across empty squares, jumps 1 opponent piece,
        // and can land on ANY empty square beyond it along that diagonal.
        for (const [dr, dc] of DIAGONALS) {
            let sr = r + dr;
            let sc = c + dc;

            // 1. Fly over empty squares until hitting first piece
            while (inBounds(sr, sc) && !board[sr][sc]) {
                sr += dr;
                sc += dc;
            }

            if (!inBounds(sr, sc)) continue;
            const target = board[sr][sc];
            const tKey = posKey(sr, sc);

            // Cannot jump own piece or an already-captured ghost piece
            if (!target || target.owner === piece.owner || capturedSet.has(tKey)) {
                continue;
            }

            // 2. Every empty square immediately beyond (sr, sc) is a candidate landing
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

/**
 * Returns all legal moves for `player`, enforcing the Majority (Max-Capture) Rule.
 */
const getLegalMoves = (board, player) => {
    const working = cloneBoard(board);
    const allCaptures = [];
    let maxCapLen = 0;

    for (let r = 0; r < SIZE; r++) {
        for (let c = 0; c < SIZE; c++) {
            const p = working[r][c];
            if (!p || p.owner !== player) continue;
            const seqs = findCaptureSequences(working, r, c, p);
            for (const seq of seqs) {
                if (seq.captures.length > maxCapLen) {
                    maxCapLen = seq.captures.length;
                }
                const to = seq.path[seq.path.length - 1];
                const m = {
                    from: { r, c },
                    to,
                    path: seq.path,
                    captures: seq.captures,
                };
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

const applyDraftMove = (board, move) => {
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

const countPieces = (board) => {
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

// ─── Alpha-Beta Minimax AI ───────────────────────────────────────────────────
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

    if (maximizing) {
        let best = -Infinity;
        for (const m of moves) {
            const { board: nextB } = applyDraftMove(board, m);
            const val = minimax(nextB, depth - 1, alpha, beta, nextPlayer, aiPlayer);
            if (val > best) best = val;
            if (best > alpha) alpha = best;
            if (alpha >= beta) break;
        }
        return best;
    }

    let best = Infinity;
    for (const m of moves) {
        const { board: nextB } = applyDraftMove(board, m);
        const val = minimax(nextB, depth - 1, alpha, beta, nextPlayer, aiPlayer);
        if (val < best) best = val;
        if (best < beta) beta = best;
        if (alpha >= beta) break;
    }
    return best;
};

const getAIMove = (board, aiPlayer = P2, depth = 3) => {
    const moves = getLegalMoves(board, aiPlayer);
    if (moves.length === 0) return null;
    if (moves.length === 1) return moves[0];

    const nextPlayer = aiPlayer === P1 ? P2 : P1;
    let bestMove = moves[0];
    let bestScore = -Infinity;

    for (const m of moves) {
        const { board: nextB } = applyDraftMove(board, m);
        const score = minimax(nextB, depth - 1, -Infinity, Infinity, nextPlayer, aiPlayer);
        if (score > bestScore) {
            bestScore = score;
            bestMove = m;
        }
    }
    return bestMove;
};

// ─── Server-Authoritative DraftEngine Class ──────────────────────────────────
class DraftEngine {
    constructor() {
        this.activeGames = new Map();
        this.intercepts = ['draft-ai-turn'];
    }

    createMatch(p1, p2) {
        return {
            matchId: uuidv4(),
            p1,
            p2,
            board: createInitialBoard(),
            turn: P1,
            winner: null,
            isDraw: false,
            quietKingMoves: 0,
            moveCount: 0,
            lastMove: null,
        };
    }

    createPairs(players) {
        const shuffled = [...players].sort(() => 0.5 - Math.random());
        const matches = [];
        while (shuffled.length >= 2) {
            matches.push(this.createMatch(shuffled.pop(), shuffled.pop()));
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
            type: 'draft',
            phase: 'playing',
            round: 1,
            matches: this.createPairs(players),
            tournamentWinner: null,
            finished: false,
        };

        this.activeGames.set(roomId, gameState);
        const progression = this.checkRoundProgression(roomId, gameState);

        return [
            {
                action: 'broadcast',
                event: 'game-started',
                data: {
                    gameType: 'draft',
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
            },
            ...progression,
        ];
    }

    _executeValidatedMove(match, chosenMove, moverRole) {
        const movingPiece = match.board[chosenMove.from.r][chosenMove.from.c];
        const { board: nextBoard, promoted } = applyDraftMove(match.board, chosenMove);
        match.board = nextBoard;
        match.moveCount += 1;

        if (movingPiece?.isKing && chosenMove.captures.length === 0) {
            match.quietKingMoves += 1;
        } else {
            match.quietKingMoves = 0;
        }

        const nextTurn = moverRole === P1 ? P2 : P1;
        match.turn = nextTurn;

        match.lastMove = {
            moveNumber: match.moveCount,
            player: moverRole,
            from: chosenMove.from,
            to: chosenMove.to,
            path: chosenMove.path,
            captures: chosenMove.captures,
            promoted,
        };

        const counts = countPieces(match.board);
        if (counts.p1 === 0) {
            match.winner = P2;
            return;
        }
        if (counts.p2 === 0) {
            match.winner = P1;
            return;
        }

        const nextLegal = getLegalMoves(match.board, nextTurn);
        if (nextLegal.length === 0) {
            match.winner = moverRole;
            return;
        }

        if (match.quietKingMoves >= MAX_QUIET_KING_MOVES) {
            match.isDraw = true;
        }
    }

    handleIntercept(eventName, payload, roomId) {
        if (eventName !== 'draft-ai-turn') return null;
        const gameState = this.activeGames.get(roomId);
        if (!gameState || gameState.phase !== 'playing') return null;

        const match = gameState.matches.find((m) => m.matchId === payload?.matchId);
        if (!match || match.winner || match.isDraw || match.turn !== P2 || match.p2 !== 'ai') {
            return null;
        }

        const aiMove = getAIMove(match.board, P2, 3);
        if (!aiMove) {
            match.winner = P1;
        } else {
            this._executeValidatedMove(match, aiMove, P2);
        }

        return this.checkRoundProgression(roomId, gameState);
    }

    handleEvent(eventName, payload = {}, userId, roomId) {
        const gameState = this.activeGames.get(roomId);
        if (!gameState || gameState.phase !== 'playing') return null;

        if (eventName === 'draft-get-state') {
            return {
                action: 'emit',
                targetId: userId,
                event: 'game-state',
                data: gameState,
            };
        }

        if (eventName === 'draft-move') {
            const { matchId, moveId, from, to } = payload;
            const match = matchId
                ? gameState.matches.find((m) => m.matchId === matchId)
                : gameState.matches.find((m) => m.p1 === userId || m.p2 === userId);
            if (!match || match.winner || match.isDraw) return null;

            const role = match.p1 === userId ? P1 : match.p2 === userId ? P2 : null;
            if (!role || match.turn !== role) return null;

            const legal = getLegalMoves(match.board, role);
            let chosen = null;
            if (moveId) {
                chosen = legal.find((m) => m.id === moveId);
            }
            if (!chosen && from && to) {
                chosen = legal.find(
                    (m) =>
                        m.from.r === from.r &&
                        m.from.c === from.c &&
                        m.to.r === to.r &&
                        m.to.c === to.c
                );
            }

            if (!chosen) {
                return {
                    action: 'error',
                    targetId: userId,
                    message: 'Illegal move — maximum capture is mandatory!',
                };
            }

            this._executeValidatedMove(match, chosen, role);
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
        return changed ? this.checkRoundProgression(roomId, gameState) : null;
    }

    checkRoundProgression(roomId, gameState) {
        const allFinished = gameState.matches.every((m) => m.winner !== null || m.isDraw);
        const instructions = [];

        if (!allFinished) {
            for (const m of gameState.matches) {
                if (m.p2 === 'ai' && m.turn === P2 && !m.winner && !m.isDraw) {
                    instructions.push({
                        action: 'schedule',
                        eventToTrigger: 'draft-ai-turn',
                        delay: 850,
                        data: { matchId: m.matchId },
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

        const winners = [];
        gameState.matches.forEach((m) => {
            if (m.winner === P1) winners.push(m.p1);
            else if (m.winner === P2 && m.p2 !== 'ai') winners.push(m.p2);
            else if (m.isDraw) {
                if (gameState.matches.length === 1) winners.push('draw');
                else winners.push(m.p2 === 'ai' ? m.p1 : Math.random() < 0.5 ? m.p1 : m.p2);
            }
        });

        if (winners.length === 0) {
            gameState.phase = 'finished';
            gameState.tournamentWinner = 'ai';
            gameState.finished = true;
        } else if (winners.length === 1) {
            gameState.phase = 'finished';
            gameState.tournamentWinner = winners[0];
            gameState.finished = true;
        } else {
            gameState.round += 1;
            gameState.matches = this.createPairs(winners);
            for (const m of gameState.matches) {
                if (m.p2 === 'ai' && m.turn === P2) {
                    instructions.push({
                        action: 'schedule',
                        eventToTrigger: 'draft-ai-turn',
                        delay: 850,
                        data: { matchId: m.matchId },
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

const draftEngine = new DraftEngine();
draftEngine.SIZE = SIZE;
draftEngine.P1 = P1;
draftEngine.P2 = P2;
draftEngine.createInitialBoard = createInitialBoard;
draftEngine.getLegalMoves = getLegalMoves;
draftEngine.applyDraftMove = applyDraftMove;
draftEngine.countPieces = countPieces;
draftEngine.getAIMove = getAIMove;

module.exports = draftEngine;
