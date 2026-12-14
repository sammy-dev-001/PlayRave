const connectFourEngine = require('./ConnectFourEngine');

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

describe('ConnectFourEngine', () => {
    beforeEach(() => {
        connectFourEngine.activeGames = new Map();
    });

    test('starts a 2-player bracket and drops pieces with gravity', () => {
        const room = makeRoom('CF1', 2);
        const instructions = connectFourEngine.startGame(room);
        expect(Array.isArray(instructions)).toBe(true);
        expect(instructions[0].event).toBe('game-started');

        const state = connectFourEngine.activeGames.get('CF1');
        expect(state.matches).toHaveLength(1);
        const match = state.matches[0];

        // Out-of-turn move returns null
        const wrongTurn = connectFourEngine.handleEvent(
            'connect-four-move',
            { matchId: match.matchId, col: 3 },
            match.p2,
            'CF1'
        );
        expect(wrongTurn).toBeNull();

        // Valid P1 move lands on bottom row (row 5)
        connectFourEngine.handleEvent(
            'connect-four-move',
            { matchId: match.matchId, col: 3 },
            match.p1,
            'CF1'
        );
        expect(match.board[5][3]).toBe('p1');
        expect(match.turn).toBe('p2');

        // P2 move in same column stacks on row 4
        connectFourEngine.handleEvent(
            'connect-four-move',
            { matchId: match.matchId, col: 3 },
            match.p2,
            'CF1'
        );
        expect(match.board[4][3]).toBe('p2');
    });

    test('detects horizontal 4-in-a-row win and finishes tournament', () => {
        const room = makeRoom('CF2', 2);
        connectFourEngine.startGame(room);

        const state = connectFourEngine.activeGames.get('CF2');
        const match = state.matches[0];
        const { p1, p2, matchId } = match;

        // P1 plays cols 0,1,2,3 on bottom row; P2 plays cols 0,1,2 above them
        connectFourEngine.handleEvent('connect-four-move', { matchId, col: 0 }, p1, 'CF2');
        connectFourEngine.handleEvent('connect-four-move', { matchId, col: 0 }, p2, 'CF2');
        connectFourEngine.handleEvent('connect-four-move', { matchId, col: 1 }, p1, 'CF2');
        connectFourEngine.handleEvent('connect-four-move', { matchId, col: 1 }, p2, 'CF2');
        connectFourEngine.handleEvent('connect-four-move', { matchId, col: 2 }, p1, 'CF2');
        connectFourEngine.handleEvent('connect-four-move', { matchId, col: 2 }, p2, 'CF2');
        const winInstructions = connectFourEngine.handleEvent('connect-four-move', { matchId, col: 3 }, p1, 'CF2');

        expect(match.winner).toBe('p1');
        expect(state.phase).toBe('finished');
        expect(state.tournamentWinner).toBe(p1);
        expect(winInstructions.some(i => i.event === 'game-state')).toBe(true);
    });

    test('pairs odd player with AI and handles scheduled AI turn intercept', () => {
        const room = makeRoom('CF3', 1);
        connectFourEngine.startGame(room);

        const state = connectFourEngine.activeGames.get('CF3');
        const match = state.matches[0];
        expect(match.p2).toBe('ai');

        const afterHuman = connectFourEngine.handleEvent(
            'connect-four-move',
            { matchId: match.matchId, col: 3 },
            match.p1,
            'CF3'
        );
        const aiSchedule = afterHuman.find(i => i.action === 'schedule' && i.eventToTrigger === 'connect-four-ai-turn');
        expect(aiSchedule).toBeDefined();

        connectFourEngine.handleIntercept('connect-four-ai-turn', { matchId: match.matchId }, 'CF3', 'ai');
        const aiPieces = match.board.flat().filter(c => c === 'p2');
        expect(aiPieces).toHaveLength(1);
        expect(match.turn).toBe('p1');
    });
});
