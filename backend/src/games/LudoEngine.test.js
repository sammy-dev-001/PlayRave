const ludoEngine = require('./LudoEngine');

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

describe('LudoEngine (2-Dice Local-Parity Rules)', () => {
    beforeEach(() => {
        ludoEngine.activeGames = new Map();
    });

    test('assigns 2 houses (8 tokens) per player in 2P mode and 1 house (4 tokens) in 4P mode', () => {
        const room2 = makeRoom('LUDO2', 2);
        ludoEngine.startGame(room2);
        const state2 = ludoEngine.activeGames.get('LUDO2');
        expect(state2.isTwoHouseMode).toBe(true);
        expect(state2.players[0].seatIndices).toEqual([0, 3]);
        expect(state2.players[1].seatIndices).toEqual([1, 2]);
        expect(state2.players[0].tokens).toHaveLength(8);
        expect(state2.players[1].tokens).toHaveLength(8);

        const room4 = makeRoom('LUDO4', 4);
        ludoEngine.startGame(room4);
        const state4 = ludoEngine.activeGames.get('LUDO4');
        expect(state4.isTwoHouseMode).toBe(false);
        expect(state4.players[0].tokens).toHaveLength(4);
        expect(state4.players[3].seatIndices).toEqual([3]);
    });

    test('rolls 2 dice, spawns on 6, then advances with the second die', () => {
        const room = makeRoom('LUDO_ROLL', 2);
        ludoEngine.startGame(room);

        // Force roll [6, 4] for u1
        const rollInst = ludoEngine.rollDice('LUDO_ROLL', 'u1', [6, 4]);
        expect(rollInst.event).toBe('ludo-state-update');
        const state = ludoEngine.activeGames.get('LUDO_ROLL');
        expect(state.dice).toEqual([6, 4]);
        expect(state.phase).toBe('moving');
        expect(state.movableByDie[0]).toHaveLength(8); // All 8 yard tokens can spawn on 6
        expect(state.movableByDie[1]).toHaveLength(0); // None can move 4 from yard yet

        // Use die 0 (6) to spawn seat 0, token 0
        ludoEngine.moveToken('LUDO_ROLL', 'u1', { seat: 0, tokenId: 0, dieIndex: 0 });
        expect(state.usedDice).toEqual([true, false]);
        expect(state.phase).toBe('moving');
        expect(state.movableByDie[1]).toEqual(['0_0']); // Now spawned token can advance 4!

        // Use die 1 (4) to advance seat 0, token 0 to pos 4
        ludoEngine.moveToken('LUDO_ROLL', 'u1', { seat: 0, tokenId: 0, dieIndex: 1 });
        const movedToken = state.players[0].tokens.find((t) => t.seat === 0 && t.id === 0);
        expect(movedToken.pos).toBe(4);
        expect(state.currentTurnUserId).toBe('u2');
        expect(state.phase).toBe('rolling');
    });

    test('grants bonus turn on Double 6 ([6, 6])', () => {
        const room = makeRoom('LUDO_D6', 2);
        ludoEngine.startGame(room);

        ludoEngine.rollDice('LUDO_D6', 'u1', [6, 6]);
        ludoEngine.moveToken('LUDO_D6', 'u1', { seat: 0, tokenId: 0, dieIndex: 0 });
        const afterSecond = ludoEngine.moveToken('LUDO_D6', 'u1', { seat: 0, tokenId: 1, dieIndex: 1 });

        const state = ludoEngine.activeGames.get('LUDO_D6');
        expect(state.currentTurnUserId).toBe('u1'); // Same player rolls again!
        expect(state.phase).toBe('rolling');
        expect(afterSecond.data.lastMove.bonusRoll).toBe(true);
    });

    test('performs Kamikaze Capture (victim returns to yard AND attacker immediately crowns home)', () => {
        const room = makeRoom('LUDO_CAP', 2);
        ludoEngine.startGame(room);
        const state = ludoEngine.activeGames.get('LUDO_CAP');

        // Put u1 token (seat 0, id 0) at pos 1 (absIdx 1)
        // Put u2 lone token (seat 1, id 0) at pos 42 -> (13 + 42) % 52 = 3 (non-safe!)
        const p1Token = state.players[0].tokens.find((t) => t.seat === 0 && t.id === 0);
        const p2Token = state.players[1].tokens.find((t) => t.seat === 1 && t.id === 0);
        p1Token.pos = 1;
        p2Token.pos = 42;

        // u1 rolls [2, 3]; moving p1Token by 2 lands on absIdx 3 -> Kamikaze Capture!
        ludoEngine.rollDice('LUDO_CAP', 'u1', [2, 3]);
        const res = ludoEngine.moveToken('LUDO_CAP', 'u1', { seat: 0, tokenId: 0, dieIndex: 0 });

        expect(p2Token.pos).toBe(-1);
        expect(p1Token.finished).toBe(true);
        expect(p1Token.homePos).toBe(5);
        expect(state.players[0].finishedCount).toBe(1);
        expect(res.data.lastMove.kamikazeCrown).toBe(true);
        expect(res.data.lastMove.captured.victimUserId).toBe('u2');
    });

    test('enforces owner-aware blockades (teammates do not block; 2 enemy tokens block)', () => {
        const room = makeRoom('LUDO_BLK', 2);
        ludoEngine.startGame(room);
        const state = ludoEngine.activeGames.get('LUDO_BLK');

        // Put u1 token (seat 0, id 0) at pos 1 (absIdx 1)
        const p1Token = state.players[0].tokens.find((t) => t.seat === 0 && t.id === 0);
        p1Token.pos = 1;

        // Put TWO u2 tokens on absIdx 3 (seat 1 pos 42 -> (13+42)%52 = 3)
        state.players[1].tokens[0].pos = 42;
        state.players[1].tokens[1].pos = 42;

        // u1 rolling 3 cannot pass absIdx 3, and rolling 2 cannot land on absIdx 3
        const rollRes = ludoEngine.rollDice('LUDO_BLK', 'u1', [2, 3]);
        expect(rollRes.data.gameState.currentTurnUserId).toBe('u2'); // Auto-passed due to blockade!
    });

    test('triggers ludo-game-over when a player finishes all tokens', () => {
        const room = makeRoom('LUDO_WIN', 2);
        ludoEngine.startGame(room);
        const state = ludoEngine.activeGames.get('LUDO_WIN');

        // Mark 7 of u1's 8 tokens finished; put 8th token at homePos 3 (needs 2 to finish)
        state.players[0].tokens.forEach((t, idx) => {
            if (idx < 7) {
                t.pos = 51;
                t.homePos = 5;
                t.finished = true;
            } else {
                t.pos = 51;
                t.homePos = 3;
            }
        });
        state.players[0].finishedCount = 7;

        ludoEngine.rollDice('LUDO_WIN', 'u1', [2, 5]);
        const lastToken = state.players[0].tokens[7];
        const winRes = ludoEngine.moveToken('LUDO_WIN', 'u1', {
            seat: lastToken.seat,
            tokenId: lastToken.id,
            dieIndex: 0,
        });

        expect(winRes.event).toBe('ludo-game-over');
        expect(state.phase).toBe('finished');
        expect(state.winner).toBe('u1');
        expect(state.finished).toBe(true);
    });
});
