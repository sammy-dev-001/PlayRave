const buttonMashEngine = require('./ButtonMashEngine');

const makeRoom = (id, playerCount = 3) => ({
    id,
    players: Array.from({ length: playerCount }, (_, idx) => ({
        userId: `u${idx + 1}`,
        socketId: `s${idx + 1}`,
        name: `Player ${idx + 1}`,
        isHost: idx === 0,
        avatar: null,
    })),
});

describe('ButtonMashEngine', () => {
    beforeEach(() => {
        buttonMashEngine.activeGames = new Map();
    });

    test('respects hostParticipates: false when starting a game', () => {
        const room = makeRoom('BM1', 3);
        const res = buttonMashEngine.startGame(room, { hostParticipates: false });

        expect(res.action).toBe('multiple');
        expect(res.instructions).toHaveLength(3); // All room players receive game-started
        const game = buttonMashEngine.activeGames.get('BM1');
        expect(game.players.map(p => p.userId)).toEqual(['u2', 'u3']);
        expect(game.phase).toBe('countdown');
    });

    test('starts round, tracks taps, broadcasts leaderboard on 5th tap, and ranks on time-up', () => {
        const room = makeRoom('BM2', 2);
        buttonMashEngine.startGame(room);

        const roundStart = buttonMashEngine.handleEvent('start-round', {}, 'u1', 'BM2');
        expect(roundStart.action).toBe('multiple');
        expect(roundStart.instructions.some(i => i.event === 'button-mash-go')).toBe(true);
        expect(roundStart.instructions.some(i => i.action === 'schedule' && i.eventToTrigger === 'time-up')).toBe(true);

        // Backdate startTime slightly so validateTapRate sees realistic elapsed time
        const game = buttonMashEngine.activeGames.get('BM2');
        game.startTime = Date.now() - 2000;

        let fifthTapRes;
        for (let i = 0; i < 5; i++) {
            fifthTapRes = buttonMashEngine.handleEvent('submit-tap', {}, 'u1', 'BM2');
        }
        expect(fifthTapRes.instructions.some(i => i.event === 'button-mash-tap-ack' && i.data.tapCount === 5)).toBe(true);
        expect(fifthTapRes.instructions.some(i => i.event === 'button-mash-leaderboard')).toBe(true);

        buttonMashEngine.handleEvent('submit-tap', {}, 'u2', 'BM2');

        const results = buttonMashEngine.handleEvent('time-up', {}, 'u1', 'BM2');
        expect(results.action).toBe('broadcast');
        expect(results.event).toBe('button-mash-results');
        expect(results.data.winner.userId).toBe('u1');
        expect(results.data.rankings.map(r => r.tapCount)).toEqual([5, 1]);

        // Subsequent taps after time-up are rejected
        const lateTap = buttonMashEngine.handleEvent('submit-tap', {}, 'u1', 'BM2');
        expect(lateTap.event).toBe('error');

        // Second time-up is a no-op
        expect(buttonMashEngine.handleEvent('time-up', {}, 'u1', 'BM2')).toBeNull();
    });

    test('deletes room state on end-game', () => {
        const room = makeRoom('BM3', 2);
        buttonMashEngine.startGame(room);
        const res = buttonMashEngine.handleEvent('end-game', {}, 'u1', 'BM3');
        expect(res.event).toBe('button-mash-game-ended');
        expect(buttonMashEngine.activeGames.has('BM3')).toBe(false);
    });
});
