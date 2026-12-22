const draftEngine = require('./DraftEngine');

const emptyBoard = () => Array.from({ length: 10 }, () => Array(10).fill(null));

const makeRoom = (id, count = 2) => ({
    id,
    players: Array.from({ length: count }, (_, idx) => ({
        userId: `u${idx + 1}`,
        socketId: `s${idx + 1}`,
        name: `Player ${idx + 1}`,
        isHost: idx === 0,
        avatar: null,
    })),
});

describe('DraftEngine (10x10 Nigerian / International Draughts)', () => {
    beforeEach(() => {
        draftEngine.activeGames = new Map();
    });

    test('initializes 10x10 board with 20 pieces per player', () => {
        const board = draftEngine.createInitialBoard();
        const counts = draftEngine.countPieces(board);
        expect(counts.p1).toBe(20);
        expect(counts.p2).toBe(20);

        const openingMoves = draftEngine.getLegalMoves(board, 'p1');
        // Row 6 has 5 dark squares -> 9 forward diagonal moves
        expect(openingMoves).toHaveLength(9);
    });

    test('allows backward captures by regular men and enforces maximum-capture rule', () => {
        const b = emptyBoard();
        // P1 man at (5, 4)
        b[5][4] = { owner: 'p1', isKing: false };
        // Option A: single forward capture over (4, 3) -> lands (3, 2)
        b[4][3] = { owner: 'p2', isKing: false };
        // Option B: 2-piece chain starting BACKWARD over (6, 5) -> lands (7, 6) -> jumps (6, 7) -> lands (5, 8)!
        b[6][5] = { owner: 'p2', isKing: false };
        b[6][7] = { owner: 'p2', isKing: false };

        const legal = draftEngine.getLegalMoves(b, 'p1');
        // Majority rule MUST force the 2-piece capture chain over the 1-piece capture!
        expect(legal).toHaveLength(1);
        expect(legal[0].captures).toHaveLength(2);
        expect(legal[0].to).toEqual({ r: 5, c: 8 });
    });

    test('supports Flying King long-range diagonal slides and long-range captures', () => {
        const b = emptyBoard();
        b[8][1] = { owner: 'p1', isKing: true };
        b[4][5] = { owner: 'p2', isKing: false };

        const legal = draftEngine.getLegalMoves(b, 'p1');
        // Mandatory long-range capture over (4, 5), landing on (3,6), (2,7), (1,8), or (0,9)
        expect(legal).toHaveLength(4);
        expect(legal.every((m) => m.captures.length === 1)).toBe(true);
        expect(legal.map((m) => m.to)).toEqual(
            expect.arrayContaining([
                { r: 3, c: 6 },
                { r: 2, c: 7 },
                { r: 1, c: 8 },
                { r: 0, c: 9 },
            ])
        );
    });

    test('does not crown a man mid-chain when passing through back row and ending off back row', () => {
        const b = emptyBoard();
        // P1 man at (2, 1) jumps (1, 2) -> lands (0, 3) [back row!] -> immediately jumps backward over (1, 4) -> ends at (2, 5)
        b[2][1] = { owner: 'p1', isKing: false };
        b[1][2] = { owner: 'p2', isKing: false };
        b[1][4] = { owner: 'p2', isKing: false };

        const legal = draftEngine.getLegalMoves(b, 'p1');
        expect(legal).toHaveLength(1);
        expect(legal[0].to).toEqual({ r: 2, c: 5 });

        const { board: after, promoted } = draftEngine.applyDraftMove(b, legal[0]);
        expect(promoted).toBe(false);
        expect(after[2][5].isKing).toBe(false);
    });

    test('runs online match start, move validation, and AI bye progression', () => {
        const room = makeRoom('DR1', 1);
        draftEngine.startGame(room);
        const state = draftEngine.activeGames.get('DR1');
        const match = state.matches[0];
        expect(match.p2).toBe('ai');

        const legal = draftEngine.getLegalMoves(match.board, 'p1');
        const inst = draftEngine.handleEvent(
            'draft-move',
            { matchId: match.matchId, moveId: legal[0].id },
            'u1',
            'DR1'
        );
        expect(inst.some((i) => i.action === 'schedule' && i.eventToTrigger === 'draft-ai-turn')).toBe(true);

        draftEngine.handleIntercept('draft-ai-turn', { matchId: match.matchId }, 'DR1');
        expect(match.turn).toBe('p1');
        expect(match.moveCount).toBe(2);
    });
});
