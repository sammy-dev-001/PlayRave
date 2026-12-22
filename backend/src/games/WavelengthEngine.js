// ============================================================================
// WavelengthEngine.js — Server-Authoritative 2-10P Wavelength (Vibe Dial)
// ============================================================================
// Anti-cheat guarantee:
//  - `targetValue` (12..88) is NEVER sent to guessers during 'clue' or 'guessing'
//    phases — per-player `emit` instructions strip `targetValue` for everyone
//    except the active Psychic until the 'reveal' phase begins!
// ============================================================================

const SPECTRUM_PAIRS = [
    ['Underrated', 'Overrated'],
    ['Harmless', 'Unhinged'],
    ['Broke Behavior', 'Billionaire Behavior'],
    ['Bad First Date', 'Dream First Date'],
    ['Weak Excuse', 'Ironclad Alibi'],
    ['Chill Text', 'Desperate Text'],
    ['Low Effort', 'Try-Hard'],
    ['Guilty Pleasure', 'Openly Proud'],
    ['Street Classic', 'Luxury Flex'],
    ['Boring Hobby', 'Elite Hobby'],
    ['Red Flag', 'Green Flag'],
    ['Overpriced', 'Worth Every Penny'],
    ['Villain Energy', 'Main Character Energy'],
    ['Quiet Confidence', 'Loud Delusion'],
    ['Forgivable', 'Unforgivable'],
    ['Snack', 'Full Meal'],
    ['Old School', 'Futuristic'],
    ['Awkward Silence', 'Oversharing'],
    ['Mildly Annoying', 'Rage Inducing'],
    ['Casual', 'chaotic'],
    ['Risky Text', 'Safe Text'],
    ['Tourist Trap', 'Hidden Gem'],
    ['Fake Deep', 'Actual Wisdom'],
    ['Easy Money', 'Hard Hustle'],
    ['Sleepy Vibe', 'Rave Vibe'],
    ['Soft Life', 'Trenches'],
    ['Naija Party Staple', 'Rare Delicacy'],
    ['Cold Take', 'Scorching Hot Take'],
    ['Useless Superpower', 'God-Tier Superpower'],
    ['Childish', 'Grown & Sexy'],
    ['Overhyped Movie', 'Masterpiece'],
    ['Instant Block', 'Marriage Material'],
];

const PLAYER_PALETTE = [
    '#00F0FF', '#FF007F', '#39FF14', '#FFD166', '#B026FF',
    '#FF6B35', '#38BDF8', '#F472B6', '#A3E635', '#FB923C',
];

/**
 * Scores a guess (0..100) against `targetValue` (0..100).
 * Bands:
 *  - |diff| <= 4  -> 4 pts (BULLSEYE)
 *  - |diff| <= 10 -> 3 pts (CLOSE)
 *  - |diff| <= 17 -> 2 pts (NEAR)
 *  - otherwise    -> 0 pts (MISS)
 */
const scoreDialGuess = (guess, targetValue) => {
    const diff = Math.abs(guess - targetValue);
    if (diff <= 4) return { points: 4, tier: 'bullseye', diff };
    if (diff <= 10) return { points: 3, tier: 'close', diff };
    if (diff <= 17) return { points: 2, tier: 'near', diff };
    return { points: 0, tier: 'miss', diff };
};

const clampDial = (val) => {
    const num = Number(val);
    if (!Number.isFinite(num)) return 50;
    return Math.max(0, Math.min(100, Math.round(num)));
};

class WavelengthEngine {
    constructor() {
        this.activeGames = new Map();
    }

    handleEvent(eventName, payload = {}, userId, roomId) {
        switch (eventName) {
            case 'wavelength-submit-clue':
                return this.submitClue(roomId, userId, payload.clue);
            case 'wavelength-submit-guess':
                return this.submitGuess(roomId, userId, payload.value);
            case 'wavelength-next-round':
                return this.nextRound(roomId, userId);
            case 'wavelength-get-state':
            case 'get-state':
                return this.getState(roomId, userId);
            case 'wavelength-end-game':
            case 'end-game':
                return this.endGame(roomId);
            default:
                return { action: 'error', targetId: userId, message: `Unknown Wavelength event: ${eventName}` };
        }
    }

    _pickRandomTarget() {
        // Keep target away from extreme edges (12..88) so all 5 scoring bands fit cleanly
        return Math.floor(Math.random() * 77) + 12;
    }

    _shuffleDeck() {
        const copy = SPECTRUM_PAIRS.map(([left, right]) => ({
            left,
            right: right.charAt(0).toUpperCase() + right.slice(1),
        }));
        for (let i = copy.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [copy[i], copy[j]] = [copy[j], copy[i]];
        }
        return copy;
    }

    startGame(room, options = {}) {
        const roomId = room.id;
        const hostParticipates = options.hostParticipates !== false;

        const participating = hostParticipates
            ? room.players
            : room.players.filter((p) => !p.isHost);

        const players = participating.map((p, idx) => ({
            userId: p.userId,
            name: p.name,
            avatar: p.avatar,
            color: PLAYER_PALETTE[idx % PLAYER_PALETTE.length],
            score: 0,
            active: true,
        }));

        const deck = this._shuffleDeck();
        const totalRounds = players.length <= 3
            ? Math.max(4, players.length * 2)
            : Math.min(10, players.length);

        const game = {
            type: 'wavelength',
            stateVersion: 1,
            roomId,
            hostParticipates,
            allRoomUserIds: room.players.map((p) => p.userId),
            players,
            deck,
            round: 1,
            totalRounds,
            psychicIndex: 0,
            spectrum: deck[0],
            targetValue: this._pickRandomTarget(),
            clue: '',
            phase: 'clue', // 'clue' | 'guessing' | 'reveal' | 'finished'
            guesses: {},   // userId -> number (0..100)
            roundResults: null,
            winner: null,
            finished: false,
        };

        this.activeGames.set(roomId, game);

        const roomPlayersMeta = room.players.map((pl) => ({
            uid: pl.userId,
            userId: pl.userId,
            id: pl.socketId,
            name: pl.name,
            avatar: pl.avatar,
        }));

        // Emit personalized game-started so ONLY the Psychic receives targetValue!
        return room.players.map((pl) => ({
            action: 'emit',
            targetId: pl.userId,
            event: 'game-started',
            data: {
                gameType: 'wavelength',
                gameState: this._publicState(game, pl.userId),
                players: roomPlayersMeta,
                hostParticipates,
            },
        }));
    }

    _broadcastPersonalizedState(game, extra = {}) {
        const recipients = Array.from(
            new Set([
                ...(game.allRoomUserIds || []),
                ...game.players.map((p) => p.userId),
            ])
        );
        return recipients.map((uid) => ({
            action: 'emit',
            targetId: uid,
            event: 'wavelength-state',
            data: {
                ...extra,
                gameState: this._publicState(game, uid),
            },
        }));
    }

    submitClue(roomId, userId, rawClue) {
        const game = this.activeGames.get(roomId);
        if (!game || game.phase !== 'clue') {
            return { action: 'error', targetId: userId, message: 'Not accepting clues right now' };
        }

        const psychic = game.players[game.psychicIndex];
        if (!psychic || psychic.userId !== userId) {
            return { action: 'error', targetId: userId, message: 'Only the Psychic can submit a clue' };
        }

        const clue = String(rawClue || '').trim().slice(0, 60);
        if (!clue) {
            return { action: 'error', targetId: userId, message: 'Please enter a clue first' };
        }

        game.stateVersion += 1;
        game.clue = clue;
        game.phase = 'guessing';
        game.guesses = {};

        return this._broadcastPersonalizedState(game);
    }

    submitGuess(roomId, userId, rawValue) {
        const game = this.activeGames.get(roomId);
        if (!game || game.phase !== 'guessing') {
            return { action: 'error', targetId: userId, message: 'Not in guessing phase' };
        }

        const psychic = game.players[game.psychicIndex];
        if (psychic && psychic.userId === userId) {
            return { action: 'error', targetId: userId, message: 'Psychic cannot guess their own clue' };
        }

        const player = game.players.find((p) => p.userId === userId && p.active);
        if (!player) {
            return { action: 'error', targetId: userId, message: 'Player not active in match' };
        }

        game.stateVersion += 1;
        game.guesses[userId] = clampDial(rawValue);

        const expectedGuessers = game.players.filter(
            (p) => p.active && p.userId !== psychic?.userId
        );
        const allLocked = expectedGuessers.every((p) => game.guesses[p.userId] !== undefined);

        if (allLocked) {
            this._scoreAndRevealRound(game);
            // During reveal, targetValue is public to everyone
            return {
                action: 'broadcast',
                event: 'wavelength-state',
                data: {
                    gameState: this._publicState(game, null),
                },
            };
        }

        return this._broadcastPersonalizedState(game);
    }

    _scoreAndRevealRound(game) {
        const psychic = game.players[game.psychicIndex];
        const guessBreakdown = [];
        let sumGuesserPoints = 0;
        let bullseyeHit = false;

        for (const p of game.players) {
            if (!p.active || p.userId === psychic?.userId) continue;
            const guessVal = game.guesses[p.userId];
            if (guessVal === undefined) continue;

            const scored = scoreDialGuess(guessVal, game.targetValue);
            p.score += scored.points;
            sumGuesserPoints += scored.points;
            if (scored.tier === 'bullseye') bullseyeHit = true;

            guessBreakdown.push({
                userId: p.userId,
                name: p.name,
                color: p.color,
                guess: guessVal,
                points: scored.points,
                tier: scored.tier,
                diff: scored.diff,
            });
        }

        let psychicPoints = 0;
        if (psychic && guessBreakdown.length > 0) {
            const avg = Math.round(sumGuesserPoints / guessBreakdown.length);
            psychicPoints = Math.min(4, avg + (bullseyeHit ? 1 : 0));
            psychic.score += psychicPoints;
        }

        game.phase = 'reveal';
        game.roundResults = {
            targetValue: game.targetValue,
            clue: game.clue,
            psychicId: psychic?.userId || null,
            psychicName: psychic?.name || 'Psychic',
            psychicPoints,
            guesses: guessBreakdown.sort((a, b) => b.points - a.points || a.diff - b.diff),
        };
    }

    nextRound(roomId, userId) {
        const game = this.activeGames.get(roomId);
        if (!game) return { action: 'error', targetId: userId, message: 'Game not found' };
        if (game.phase !== 'reveal') return null;

        game.stateVersion += 1;

        if (game.round >= game.totalRounds) {
            game.phase = 'finished';
            game.finished = true;
            const sorted = [...game.players].sort((a, b) => b.score - a.score);
            game.winner = sorted[0] || null;
            return {
                action: 'broadcast',
                event: 'wavelength-state',
                data: {
                    gameState: this._publicState(game, null),
                    finished: true,
                },
            };
        }

        game.round += 1;

        // Advance to next active Psychic
        let nextIdx = game.psychicIndex;
        for (let step = 0; step < game.players.length; step++) {
            nextIdx = (nextIdx + 1) % game.players.length;
            if (game.players[nextIdx].active) break;
        }

        game.psychicIndex = nextIdx;
        game.spectrum = game.deck[(game.round - 1) % game.deck.length];
        game.targetValue = this._pickRandomTarget();
        game.clue = '';
        game.guesses = {};
        game.roundResults = null;
        game.phase = 'clue';

        return this._broadcastPersonalizedState(game);
    }

    removePlayer(roomId, userId) {
        const game = this.activeGames.get(roomId);
        if (!game || game.phase === 'finished') return null;

        const player = game.players.find((p) => p.userId === userId);
        if (!player) return null;
        player.active = false;

        const activePlayers = game.players.filter((p) => p.active);
        if (activePlayers.length < 2) {
            game.phase = 'finished';
            game.finished = true;
            const sorted = [...game.players].sort((a, b) => b.score - a.score);
            game.winner = activePlayers[0] || sorted[0] || null;
            return {
                action: 'broadcast',
                event: 'wavelength-state',
                data: {
                    gameState: this._publicState(game, null),
                    finished: true,
                },
            };
        }

        const psychic = game.players[game.psychicIndex];
        if (psychic?.userId === userId && (game.phase === 'clue' || game.phase === 'guessing')) {
            // Psychic disconnected mid-round -> rotate to next active Psychic cleanly
            let nextIdx = game.psychicIndex;
            for (let step = 0; step < game.players.length; step++) {
                nextIdx = (nextIdx + 1) % game.players.length;
                if (game.players[nextIdx].active) break;
            }
            game.psychicIndex = nextIdx;
            game.targetValue = this._pickRandomTarget();
            game.clue = '';
            game.guesses = {};
            game.phase = 'clue';
            return this._broadcastPersonalizedState(game);
        }

        if (game.phase === 'guessing') {
            const expected = game.players.filter((p) => p.active && p.userId !== psychic?.userId);
            if (expected.length > 0 && expected.every((p) => game.guesses[p.userId] !== undefined)) {
                this._scoreAndRevealRound(game);
                return {
                    action: 'broadcast',
                    event: 'wavelength-state',
                    data: { gameState: this._publicState(game, null) },
                };
            }
        }

        return this._broadcastPersonalizedState(game);
    }

    getState(roomId, userId) {
        const game = this.activeGames.get(roomId);
        if (!game) return { action: 'error', targetId: userId, message: 'Game not found' };
        return {
            action: 'emit',
            targetId: userId,
            event: 'game-state-sync',
            data: {
                gameState: this._publicState(game, userId),
                gameType: 'wavelength',
                stateVersion: game.stateVersion || 1,
                timestamp: Date.now(),
            },
        };
    }

    getGameState(roomId, userId = null) {
        const game = this.activeGames.get(roomId);
        if (!game) return null;
        return this._publicState(game, userId);
    }

    _publicState(game, viewerUserId = null) {
        if (!game) return null;
        const psychic = game.players[game.psychicIndex] || null;
        const isViewerPsychic = Boolean(viewerUserId && psychic && psychic.userId === viewerUserId);
        const isPublicReveal = game.phase === 'reveal' || game.phase === 'finished';

        const lockedUserIds = Object.keys(game.guesses || {});
        const expectedGuessers = game.players.filter(
            (p) => p.active && p.userId !== psychic?.userId
        );

        return {
            type: 'wavelength',
            stateVersion: game.stateVersion || 1,
            roomId: game.roomId,
            round: game.round,
            totalRounds: game.totalRounds,
            phase: game.phase,
            psychicId: psychic?.userId || null,
            psychicName: psychic?.name || 'Psychic',
            spectrum: game.spectrum,
            clue: game.clue,
            // Secret protection: null for guessers until reveal!
            targetValue: isPublicReveal || isViewerPsychic ? game.targetValue : null,
            lockedUserIds,
            myLockedGuess: viewerUserId && game.guesses[viewerUserId] !== undefined
                ? game.guesses[viewerUserId]
                : null,
            totalGuessers: expectedGuessers.length,
            roundResults: isPublicReveal ? game.roundResults : null,
            players: game.players.map((p) => ({
                userId: p.userId,
                name: p.name,
                avatar: p.avatar,
                color: p.color,
                score: p.score,
                active: p.active,
            })),
            winner: game.winner,
            finished: Boolean(game.finished),
        };
    }

    endGame(roomId) {
        this.activeGames.delete(roomId);
        return {
            action: 'broadcast',
            event: 'wavelength-ended',
            data: { message: 'Wavelength match ended.' },
        };
    }
}

const engine = new WavelengthEngine();
engine.scoreDialGuess = scoreDialGuess;
engine.SPECTRUM_PAIRS = SPECTRUM_PAIRS;

module.exports = engine;
