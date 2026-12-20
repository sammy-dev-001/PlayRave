const ayoEngine = require('./AyoEngine');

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

describe('AyoEngine (Oware / Abapa Rules)', () => {
    beforeEach(() => {
        ayoEngine.activeGames = new Map();
    });

    test('starts a 2-player match with 4 seeds in all 12 pits and sows counter-clockwise', () => {
        const room = makeRoom('AYO1', 2);
        const instructions = ayoEngine.startGame(room);

        expect(Array.isArray(instructions)).toBe(true);
        expect(instructions[0].event).toBe('game-started');
        expect(instructions[0].data.gameType).toBe('ayo');

        const state = ayoEngine.activeGames.get('AYO1');
        expect(state.matches).toHaveLength(1);
        const match = state.matches[0];
        expect(match.pits).toEqual([4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4]);
        expect(match.stores).toEqual({ p1: 0, p2: 0 });
        expect(match.turn).toBe('p1');

        // Out-of-turn move rejected
        const wrongTurn = ayoEngine.handleEvent('ayo-move', { matchId: match.matchId, pitIndex: 6 }, match.p2, 'AYO1');
        expect(wrongTurn).toBeNull();

        // Wrong-side pit rejected with error instruction
        const wrongSide = ayoEngine.handleEvent('ayo-move', { matchId: match.matchId, pitIndex: 7 }, match.p1, 'AYO1');
        expect(wrongSide).toMatchObject({ action: 'error' });

        // P1 sows pit 2 (4 seeds -> pits 3, 4, 5, 6)
        ayoEngine.handleEvent('ayo-move', { matchId: match.matchId, pitIndex: 2 }, match.p1, 'AYO1');
        expect(match.pits).toEqual([4, 4, 0, 5, 5, 5, 5, 4, 4, 4, 4, 4]);
        expect(match.turn).toBe('p2');
        expect(match.lastMove.sownPits).toEqual([3, 4, 5, 6]);
        expect(match.lastMove.capturedCount).toBe(0);
    });

    test('skips the originating pit when sowing 12 or more seeds (full lap rule)', () => {
        const state = {
            pits: [0, 0, 12, 0, 0, 0, 1, 1, 1, 1, 1, 1],
            stores: { p1: 0, p2: 0 },
            turn: 'p1',
        };

        const res = ayoEngine.applyAyoMove(state, 2, 'p1');
        expect(res.valid).toBe(true);
        // Pit 2 should stay 0 after full lap; pit 3 gets 2 seeds (1 on first pass + 1 after skipping pit 2)
        expect(res.pits[2]).toBe(0);
        expect(res.pits[3]).toBe(2);
        // Last seed landed on own pit 3, so no capture
        expect(res.lastMove.lastPit).toBe(3);
        expect(res.lastMove.capturedCount).toBe(0);
    });

    test('performs backwards chain capture when last seed lands on opponent pit making 2 or 3', () => {
        // P1 plays pit 5 (3 seeds) -> lands on 6, 7, 8
        // Opponent pits before: [6]=1 (->2), [7]=2 (->3), [8]=1 (->2), [9]=5 (stays 5 so no Grand Slam)
        const state = {
            pits: [1, 1, 1, 1, 1, 3, 1, 2, 1, 5, 1, 1],
            stores: { p1: 0, p2: 0 },
            turn: 'p1',
        };

        const res = ayoEngine.applyAyoMove(state, 5, 'p1');
        expect(res.valid).toBe(true);
        // Captures pits 8 (2), 7 (3), 6 (2) = 7 seeds!
        expect(res.lastMove.capturedPits).toEqual([8, 7, 6]);
        expect(res.lastMove.capturedCount).toBe(7);
        expect(res.stores.p1).toBe(7);
        expect(res.pits[6]).toBe(0);
        expect(res.pits[7]).toBe(0);
        expect(res.pits[8]).toBe(0);
        expect(res.pits[9]).toBe(5);
    });

    test('enforces Grand Slam protection (does not capture if it would wipe all opponent seeds)', () => {
        // Opponent only has seeds in pits 6 (1) and 7 (2). P1 plays pit 5 (2 seeds -> 6 becomes 2, 7 becomes 3).
        // Capturing both would leave opponent with 0 seeds -> Grand Slam protection prevents capture.
        const state = {
            pits: [4, 0, 0, 0, 0, 2, 1, 2, 0, 0, 0, 0],
            stores: { p1: 10, p2: 10 },
            turn: 'p1',
        };

        const res = ayoEngine.applyAyoMove(state, 5, 'p1');
        expect(res.valid).toBe(true);
        expect(res.lastMove.grandSlamProtected).toBe(true);
        expect(res.lastMove.capturedCount).toBe(0);
        expect(res.stores.p1).toBe(10);
        expect(res.pits[6]).toBe(2);
        expect(res.pits[7]).toBe(3);
    });

    test('enforces mandatory feeding rule when opponent side is empty', () => {
        // Opponent (p2) has 0 seeds. P1 has pit 0 (1 seed -> cannot reach p2) and pit 5 (2 seeds -> reaches p2).
        const pits = [1, 0, 0, 0, 0, 2, 0, 0, 0, 0, 0, 0];
        const legal = ayoEngine.getLegalMoves(pits, 'p1');
        expect(legal).toEqual([5]);

        const illegalAttempt = ayoEngine.applyAyoMove({ pits, stores: { p1: 10, p2: 10 }, turn: 'p1' }, 0, 'p1');
        expect(illegalAttempt.valid).toBe(false);

        const legalAttempt = ayoEngine.applyAyoMove({ pits, stores: { p1: 10, p2: 10 }, turn: 'p1' }, 5, 'p1');
        expect(legalAttempt.valid).toBe(true);
        expect(legalAttempt.pits[6]).toBe(1);
        expect(legalAttempt.pits[7]).toBe(1);
    });

    test('awards immediate win at 25 captured seeds and finishes tournament', () => {
        const room = makeRoom('AYO2', 2);
        ayoEngine.startGame(room);

        const state = ayoEngine.activeGames.get('AYO2');
        const match = state.matches[0];

        // Set up winning capture for P1 (23 -> 25)
        match.pits = [1, 0, 0, 0, 0, 1, 1, 5, 0, 0, 0, 0];
        match.stores = { p1: 23, p2: 17 };
        match.turn = 'p1';

        const instructions = ayoEngine.handleEvent('ayo-move', { matchId: match.matchId, pitIndex: 5 }, match.p1, 'AYO2');
        expect(match.stores.p1).toBe(25);
        expect(match.winner).toBe('p1');
        expect(state.phase).toBe('finished');
        expect(state.finished).toBe(true);
        expect(state.tournamentWinner).toBe(match.p1);
        expect(instructions.some((i) => i.event === 'game-state')).toBe(true);
    });

    test('detects 24-24 draw cleanly', () => {
        const state = {
            pits: [0, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 0],
            stores: { p1: 23, p2: 23 },
            turn: 'p1',
        };
        // Wait: pit 5 has 1 seed, pit 6 has 1 seed -> playing pit 5 makes pit 6 = 2 (grand slam protected!)
        // Use opponent pit 7 having 1 seed? No, total seeds = 48. Let's have 2 seeds on board: p1 pit 0 = 1, p2 pit 6 = 1 -> p1 plays pit 0 -> pit 1 = 1, p2 plays pit 6 -> pit 7 = 1.
        // Instead test direct capture to 24-24 where p2 already has 24:
        const drawState = {
            pits: [0, 0, 0, 0, 0, 1, 1, 2, 0, 0, 0, 0],
            stores: { p1: 22, p2: 24 },
            turn: 'p1',
        };
        const res = ayoEngine.applyAyoMove(drawState, 5, 'p1');
        expect(res.valid).toBe(true);
        expect(res.stores).toEqual({ p1: 24, p2: 24 });
        expect(res.isDraw).toBe(true);
        expect(res.winner).toBeNull();
    });

    test('pairs odd player with AI and handles scheduled AI turn intercept', () => {
        const room = makeRoom('AYO3', 1);
        ayoEngine.startGame(room);

        const state = ayoEngine.activeGames.get('AYO3');
        const match = state.matches[0];
        expect(match.p2).toBe('ai');

        const afterHuman = ayoEngine.handleEvent('ayo-move', { matchId: match.matchId, pitIndex: 2 }, match.p1, 'AYO3');
        const aiSchedule = afterHuman.find((i) => i.action === 'schedule' && i.eventToTrigger === 'ayo-ai-turn');
        expect(aiSchedule).toBeDefined();

        ayoEngine.handleIntercept('ayo-ai-turn', { matchId: match.matchId }, 'AYO3', 'ai');
        expect(match.turn).toBe('p1');
        expect(match.moveCount).toBe(2);
    });

    test('forfeits disconnected player cleanly via removePlayer', () => {
        const room = makeRoom('AYO4', 2);
        ayoEngine.startGame(room);
        const state = ayoEngine.activeGames.get('AYO4');
        const match = state.matches[0];

        ayoEngine.removePlayer('AYO4', match.p1);
        expect(match.winner).toBe('p2');
        expect(state.phase).toBe('finished');
        expect(state.tournamentWinner).toBe(match.p2);
    });
});
