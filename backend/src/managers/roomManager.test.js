const roomManager = require('./roomManager');
const gameRouter = require('./GameRouter');
const scrabbleEngine = require('../games/ScrabbleEngine');
const ludoEngine = require('../games/LudoEngine');

jest.mock('../db', () => ({
    getCollection: jest.fn().mockResolvedValue(null),
}));

describe('RoomManager active-match rejoin & GameRouter rebind', () => {
    beforeEach(() => {
        roomManager.rooms.clear();
        scrabbleEngine.activeGames.clear();
        ludoEngine.activeGames.clear();
    });

    test('non-host can rejoin an active match by same userId even while isAway is false', async () => {
        const room = roomManager.createRoom('host_1', 'sock_host', 'Host');
        await roomManager.joinRoom(room.id, 'guest_p2', 'sock_p2', 'Sam');
        roomManager.setGameState(room.id, 'PLAYING');

        const res = await roomManager.joinRoom(room.id, 'guest_p2', 'sock_p2_new', 'Sam', null, null, {
            isRejoin: true,
        });

        expect(res.error).toBeUndefined();
        expect(res.isRejoin).toBe(true);
        expect(res.oldSocketId).toBe('sock_p2');
        expect(res.room.players.find(p => p.name === 'Sam').socketId).toBe('sock_p2_new');
    });

    test('non-host can rejoin an active match via previousUserId or name before isAway flips', async () => {
        const room = roomManager.createRoom('host_1', 'sock_host', 'Host');
        await roomManager.joinRoom(room.id, 'guest_old', 'sock_p2_old', 'Sam');
        roomManager.setGameState(room.id, 'PLAYING');

        // Rejoin via previousUserId while old socket has not timed out (isAway === false)
        const byPrev = await roomManager.joinRoom(room.id, 'guest_new', 'sock_p2_new', 'Sam', null, null, {
            previousUserId: 'guest_old',
            isRejoin: true,
        });
        expect(byPrev.error).toBeUndefined();
        expect(byPrev.isRejoin).toBe(true);
        expect(byPrev.oldUserId).toBe('guest_old');
        expect(room.players.find(p => p.name === 'Sam').userId).toBe('guest_new');

        // Rejoin via exact name with isRejoin flag while isAway is still false
        const byName = await roomManager.joinRoom(room.id, 'guest_third', 'sock_p2_3', '  sam  ', null, null, {
            isRejoin: true,
        });
        expect(byName.error).toBeUndefined();
        expect(byName.isRejoin).toBe(true);
        expect(byName.oldUserId).toBe('guest_new');
        expect(room.players.find(p => p.name.trim().toLowerCase() === 'sam').userId).toBe('guest_third');
    });

    test('stranger is still rejected with Game already in progress and canPlayerRejoin returns false', async () => {
        const room = roomManager.createRoom('host_1', 'sock_host', 'Host');
        await roomManager.joinRoom(room.id, 'guest_p2', 'sock_p2', 'Sam');
        roomManager.setGameState(room.id, 'PLAYING');

        const check = await roomManager.canPlayerRejoin(room.id, {
            userId: 'guest_stranger',
            playerName: 'Intruder',
        });
        expect(check.exists).toBe(true);
        expect(check.canRejoin).toBe(false);

        const res = await roomManager.joinRoom(room.id, 'guest_stranger', 'sock_3', 'Intruder', null, null, {
            isRejoin: true,
        });
        expect(res.error).toBe('Game already in progress');
    });

    test('GameRouter.rebindPlayerUserId updates active Ludo state so rejoined non-host keeps turn ownership', async () => {
        const room = roomManager.createRoom('host_1', 'sock_host', 'Host');
        await roomManager.joinRoom(room.id, 'guest_old', 'sock_p2_old', 'Sam');
        room.gameType = 'ludo';
        roomManager.setGameState(room.id, 'PLAYING');

        ludoEngine.startGame(room, { hostParticipates: true });
        const game = ludoEngine.activeGames.get(room.id);
        expect(game.players[1].userId).toBe('guest_old');

        const changed = await gameRouter.rebindPlayerUserId(room.id, 'guest_old', 'guest_new');
        expect(changed).toBe(true);
        expect(game.players[1].userId).toBe('guest_new');
    });
});
