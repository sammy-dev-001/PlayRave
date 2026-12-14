const ticTacToeEngine = require('./TicTacToeEngine');

const makeRoom = (id, playerCount = 2) => ({
    id,
    players: Array.from({ length: playerCount }, (_, idx) => ({
        userId: `u${idx + 1}`,
        socketId: `s${idx + 1}`,
        name: `Player ${idx + 1}`,
        isHost: idx === 0,
        avatar: null,
    })),
});

describe('TicTacToeEngine', () => {
    beforeEach(() => {
        ticTacToeEngine.activeGames = new Map();
    });

    test('starts a 2-player head-to-head game and initializes a match', () => {
        const room = makeRoom('ROOM1', 2);
        const startResult = ticTacToeEngine.startGame(room);

        expect(startResult.action).toBe('broadcast');
        expect(startResult.event).toBe('game-started');
        expect(startResult.data.gameState.isHeadToHead).toBe(true);
        expect(startResult.data.gameState.matches).toHaveLength(1);
        expect(ticTacToeEngine.activeGames.has('ROOM1')).toBe(true);

        const matchStart = ticTacToeEngine.handleEvent('start-match', {}, 'u1', 'ROOM1');
        expect(matchStart.action).toBe('broadcast');
        expect(matchStart.event).toBe('ttt-match-started');
        expect(matchStart.data.match.board).toEqual(Array(9).fill(null));
    });

    test('rejects out-of-turn moves and occupied cells', () => {
        const room = makeRoom('ROOM2', 2);
        ticTacToeEngine.startGame(room);
        ticTacToeEngine.handleEvent('start-match', {}, 'u1', 'ROOM2');

        const game = ticTacToeEngine.activeGames.get('ROOM2');
        const p1 = game.matches[0].player1.userId;
        const p2 = game.matches[0].player2.userId;

        const wrongTurn = ticTacToeEngine.handleEvent('make-move', { position: 0 }, p2, 'ROOM2');
        expect(wrongTurn).toEqual({ action: 'error', message: 'Not your turn' });

        ticTacToeEngine.handleEvent('make-move', { position: 0 }, p1, 'ROOM2');
        const taken = ticTacToeEngine.handleEvent('make-move', { position: 0 }, p2, 'ROOM2');
        expect(taken).toEqual({ action: 'error', message: 'Position taken' });
    });

    test('detects a winning row, updates wins, and ends the match', () => {
        const room = makeRoom('ROOM3', 2);
        ticTacToeEngine.startGame(room);
        ticTacToeEngine.handleEvent('start-match', {}, 'u1', 'ROOM3');

        const game = ticTacToeEngine.activeGames.get('ROOM3');
        const p1 = game.matches[0].player1.userId;
        const p2 = game.matches[0].player2.userId;

        ticTacToeEngine.handleEvent('make-move', { position: 0 }, p1, 'ROOM3');
        ticTacToeEngine.handleEvent('make-move', { position: 3 }, p2, 'ROOM3');
        ticTacToeEngine.handleEvent('make-move', { position: 1 }, p1, 'ROOM3');
        ticTacToeEngine.handleEvent('make-move', { position: 4 }, p2, 'ROOM3');
        const winRes = ticTacToeEngine.handleEvent('make-move', { position: 2 }, p1, 'ROOM3');

        expect(winRes.action).toBe('multiple');
        const endEvent = winRes.instructions.find(i => i.event === 'ttt-match-ended');
        expect(endEvent).toBeDefined();
        expect(endEvent.data.winner.userId).toBe(p1);
        expect(game.phase).toBe('matchResult');
        expect(game.matches[0].completed).toBe(true);
    });

    test('schedules a replay on a draw board', () => {
        const room = makeRoom('ROOM4', 2);
        ticTacToeEngine.startGame(room);
        ticTacToeEngine.handleEvent('start-match', {}, 'u1', 'ROOM4');

        const game = ticTacToeEngine.activeGames.get('ROOM4');
        const p1 = game.matches[0].player1.userId;
        const p2 = game.matches[0].player2.userId;

        // X O X / X O O / O X X -> draw
        const sequence = [
            [p1, 0], [p2, 1], [p1, 2],
            [p2, 4], [p1, 3], [p2, 5],
            [p1, 7], [p2, 6], [p1, 8],
        ];
        let lastRes;
        for (const [uid, pos] of sequence) {
            lastRes = ticTacToeEngine.handleEvent('make-move', { position: pos }, uid, 'ROOM4');
        }

        expect(lastRes.action).toBe('multiple');
        expect(lastRes.instructions.some(i => i.event === 'ttt-move-made' && i.data.isDraw)).toBe(true);
        expect(lastRes.instructions.some(i => i.action === 'schedule' && i.eventToTrigger === 'start-match')).toBe(true);
    });

    test('cleans up room state on end-game', () => {
        const room = makeRoom('ROOM5', 2);
        ticTacToeEngine.startGame(room);
        ticTacToeEngine.handleEvent('end-game', {}, 'u1', 'ROOM5');
        expect(ticTacToeEngine.activeGames.has('ROOM5')).toBe(false);
    });
});
