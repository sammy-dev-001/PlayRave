const snakesEngine = require('./SnakesLaddersEngine');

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

describe('SnakesLaddersEngine', () => {
    beforeEach(() => {
        snakesEngine.activeGames = new Map();
    });

    test('validates disjoint ladders and snakes endpoints with no cycles', () => {
        const ladderKeys = Object.keys(snakesEngine.LADDERS).map(Number);
        const snakeKeys = Object.keys(snakesEngine.SNAKES).map(Number);
        const overlap = ladderKeys.filter((k) => snakeKeys.includes(k));
        expect(overlap).toEqual([]);
        expect(snakeKeys).not.toContain(100);
        expect(ladderKeys).not.toContain(100);
    });

    test('climbs ladders and slides down snakes accurately', () => {
        const room = makeRoom('SL1', 2);
        snakesEngine.startGame(room);
        const state = snakesEngine.activeGames.get('SL1');

        // Roll 4 from 0 -> lands on 4 -> ladder to 25!
        snakesEngine.rollDice('SL1', 'u1', 4);
        expect(state.players[0].position).toBe(25);
        expect(state.lastMove.eventType).toBe('ladder');
        expect(state.currentTurnUserId).toBe('u2');

        // Put u2 at 24 and roll 3 -> lands on 27 -> snake to 5!
        state.players[1].position = 24;
        snakesEngine.rollDice('SL1', 'u2', 3);
        expect(state.players[1].position).toBe(5);
        expect(state.lastMove.eventType).toBe('snake');
    });

    test('grants bonus roll on 6 and forfeits on triple 6', () => {
        const room = makeRoom('SL2', 2);
        snakesEngine.startGame(room);
        const state = snakesEngine.activeGames.get('SL2');

        snakesEngine.rollDice('SL2', 'u1', 6);
        expect(state.currentTurnUserId).toBe('u1'); // Bonus roll!
        snakesEngine.rollDice('SL2', 'u1', 6);
        expect(state.currentTurnUserId).toBe('u1'); // 2nd bonus roll!

        const posBeforeThird = state.players[0].position;
        const third = snakesEngine.rollDice('SL2', 'u1', 6);
        expect(third.data.lastMove.eventType).toBe('triple-six');
        expect(state.players[0].position).toBe(posBeforeThird);
        expect(state.currentTurnUserId).toBe('u2');
    });

    test('bounces back on overshooting 100 (and triggers snake at 99 -> 41!)', () => {
        const room = makeRoom('SL3', 2);
        snakesEngine.startGame(room);
        const state = snakesEngine.activeGames.get('SL3');

        // At 98, rolling 3 -> steps 99, 100, 99 -> lands on 99 -> snake 99 -> 41!
        state.players[0].position = 98;
        snakesEngine.rollDice('SL3', 'u1', 3);
        expect(state.lastMove.bounced).toBe(true);
        expect(state.lastMove.landedSquare).toBe(99);
        expect(state.lastMove.eventType).toBe('snake');
        expect(state.players[0].position).toBe(41);
    });

    test('finishes match immediately on exact 100', () => {
        const room = makeRoom('SL4', 2);
        snakesEngine.startGame(room);
        const state = snakesEngine.activeGames.get('SL4');

        state.players[0].position = 96;
        const winRes = snakesEngine.rollDice('SL4', 'u1', 4);
        expect(winRes.event).toBe('snakes-game-over');
        expect(state.phase).toBe('finished');
        expect(state.finished).toBe(true);
        expect(state.winner).toBe('u1');
    });
});
