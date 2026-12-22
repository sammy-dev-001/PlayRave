const wavelengthEngine = require('./WavelengthEngine');

const makeRoom = (id, count = 3) => ({
    id,
    players: Array.from({ length: count }, (_, idx) => ({
        userId: `u${idx + 1}`,
        socketId: `s${idx + 1}`,
        name: `Player ${idx + 1}`,
        isHost: idx === 0,
        avatar: null,
    })),
});

describe('WavelengthEngine', () => {
    beforeEach(() => {
        wavelengthEngine.activeGames = new Map();
    });

    test('hides secret targetValue from guessers during clue and guessing phases', () => {
        const room = makeRoom('WL1', 3);
        const startInstructions = wavelengthEngine.startGame(room);

        // Psychic is u1; u2 and u3 are guessers
        const u1Start = startInstructions.find((i) => i.targetId === 'u1');
        const u2Start = startInstructions.find((i) => i.targetId === 'u2');
        expect(typeof u1Start.data.gameState.targetValue).toBe('number');
        expect(u2Start.data.gameState.targetValue).toBeNull();

        // Psychic submits clue
        const afterClue = wavelengthEngine.submitClue('WL1', 'u1', 'Cold pizza at 2am');
        const u2AfterClue = afterClue.find((i) => i.targetId === 'u2');
        expect(u2AfterClue.data.gameState.phase).toBe('guessing');
        expect(u2AfterClue.data.gameState.clue).toBe('Cold pizza at 2am');
        expect(u2AfterClue.data.gameState.targetValue).toBeNull();
    });

    test('scores bullseye, close, near, and miss bands accurately and reveals when all guessers lock in', () => {
        const room = makeRoom('WL2', 3);
        wavelengthEngine.startGame(room);
        const game = wavelengthEngine.activeGames.get('WL2');
        game.targetValue = 70;

        wavelengthEngine.submitClue('WL2', 'u1', 'Jollof Rice');

        // u2 hits bullseye (72 -> diff 2 -> 4 pts)
        const partial = wavelengthEngine.submitGuess('WL2', 'u2', 72);
        expect(Array.isArray(partial)).toBe(true);
        expect(game.phase).toBe('guessing');

        // u3 hits near (56 -> diff 14 -> 2 pts) -> triggers public reveal!
        const revealInst = wavelengthEngine.submitGuess('WL2', 'u3', 56);
        expect(revealInst.action).toBe('broadcast');
        expect(game.phase).toBe('reveal');
        expect(revealInst.data.gameState.targetValue).toBe(70);

        const u2 = game.players.find((p) => p.userId === 'u2');
        const u3 = game.players.find((p) => p.userId === 'u3');
        const u1 = game.players.find((p) => p.userId === 'u1');
        expect(u2.score).toBe(4);
        expect(u3.score).toBe(2);
        // Psychic gets avg(4, 2) = 3 + 1 bullseye bonus = 4 pts
        expect(u1.score).toBe(4);
    });

    test('rotates Psychic on nextRound and finishes after totalRounds', () => {
        const room = makeRoom('WL3', 2);
        wavelengthEngine.startGame(room);
        const game = wavelengthEngine.activeGames.get('WL3');
        game.totalRounds = 2;

        // Round 1 (Psychic u1)
        wavelengthEngine.submitClue('WL3', 'u1', 'Clue 1');
        wavelengthEngine.submitGuess('WL3', 'u2', game.targetValue);
        expect(game.phase).toBe('reveal');

        // Advance to Round 2 (Psychic u2)
        wavelengthEngine.nextRound('WL3', 'u1');
        expect(game.round).toBe(2);
        expect(game.players[game.psychicIndex].userId).toBe('u2');
        expect(game.phase).toBe('clue');

        // Round 2
        wavelengthEngine.submitClue('WL3', 'u2', 'Clue 2');
        wavelengthEngine.submitGuess('WL3', 'u1', game.targetValue);
        const endInst = wavelengthEngine.nextRound('WL3', 'u1');
        expect(game.phase).toBe('finished');
        expect(game.finished).toBe(true);
        expect(endInst.data.finished).toBe(true);
    });
});
