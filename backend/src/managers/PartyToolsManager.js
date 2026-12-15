// ============================================================================
// PartyToolsManager.js — Server-authoritative state for Live Poll & Spin Wheel
// ============================================================================
// Pure logic (no socket I/O) so it can be unit tested. socketGateway.js wires
// socket events to these methods and performs all emits.
//
//  • Polls and wheels live in their own namespace (`poll:CODE` / `wheel:CODE`
//    socket.io channels) so their codes can never collide with game rooms.
//  • The creator (hostUserId) is the only one who may edit / lock / reset a
//    poll or edit / spin a wheel.
//  • Vote counts are always derived from `userVotes` — clients cannot spoof
//    them. The wheel winner is picked here with crypto.randomInt.
//  • Idle state is swept so abandoned polls / wheels never leak memory.
// ============================================================================

const crypto = require('crypto');

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O/1/I
const CODE_LENGTH = 4;

const IDLE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours of inactivity

const QUESTION_MAX = 100;
const OPTION_TEXT_MAX = 40;
const OPTION_MIN = 2;
const OPTION_MAX = 6;
const VOTER_NAME_MAX = 20;

const WHEEL_NAME_MAX = 20;
const WHEEL_MIN_TO_SPIN = 2;
const WHEEL_MAX_NAMES = 40;
const SPIN_DURATION_MS = 4600;
const SPIN_COOLDOWN_BUFFER_MS = 350;

const OPTION_COLORS = ['#38BDF8', '#FF4D79', '#FBBF24', '#34D399', '#A78BFA', '#FB923C'];

const DEFAULT_POLL = {
    question: 'What should we do next?',
    options: ['Play a game', 'Take a break', 'Order food', 'Switch it up'],
};

const DEFAULT_WHEEL_NAMES = ['Alex', 'Sam', 'Jordan', 'Taylor'];

const cleanText = (value, max) =>
    String(value ?? '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, max);

const normalizeCode = (code) => String(code ?? '').trim().toUpperCase();

class PartyToolsManager {
    constructor() {
        this.polls = new Map();
        this.wheels = new Map();
    }

    // ── Shared helpers ─────────────────────────────────────────────────────

    pollChannel(code) {
        return `poll:${normalizeCode(code)}`;
    }

    wheelChannel(code) {
        return `wheel:${normalizeCode(code)}`;
    }

    _generateCode(map) {
        for (let attempt = 0; attempt < 50; attempt++) {
            let code = '';
            for (let i = 0; i < CODE_LENGTH; i++) {
                code += CODE_ALPHABET[crypto.randomInt(CODE_ALPHABET.length)];
            }
            if (!map.has(code)) return code;
        }
        // Extremely unlikely: fall back to a longer code
        return `${Date.now().toString(36).toUpperCase().slice(-5)}`;
    }

    // ── Polls ──────────────────────────────────────────────────────────────

    _sanitizeOptions(rawOptions) {
        if (!Array.isArray(rawOptions)) return null;
        const seen = new Set();
        const options = [];
        for (const raw of rawOptions.slice(0, OPTION_MAX)) {
            const text = cleanText(raw?.text ?? raw, OPTION_TEXT_MAX);
            if (!text) continue;
            let id = cleanText(raw?.id ?? options.length + 1, 24) || String(options.length + 1);
            while (seen.has(id)) id = `${id}_`;
            seen.add(id);
            options.push({
                id,
                text,
                color: OPTION_COLORS[options.length % OPTION_COLORS.length],
            });
        }
        return options.length >= OPTION_MIN ? options : null;
    }

    createPoll(hostUserId, input = {}, now = Date.now()) {
        const question = cleanText(input.question, QUESTION_MAX) || DEFAULT_POLL.question;
        const options =
            this._sanitizeOptions(input.options) ||
            this._sanitizeOptions(DEFAULT_POLL.options);
        const code = this._generateCode(this.polls);
        const poll = {
            code,
            hostUserId,
            question,
            options,
            isLocked: false,
            userVotes: new Map(),
            revision: 1,
            createdAt: now,
            lastActivity: now,
        };
        this.polls.set(code, poll);
        return { code, poll };
    }

    getPoll(code) {
        return this.polls.get(normalizeCode(code)) || null;
    }

    publicPoll(poll) {
        const counts = new Map();
        for (const optionId of poll.userVotes.values()) {
            counts.set(optionId, (counts.get(optionId) || 0) + 1);
        }
        const options = poll.options.map((opt) => ({
            id: opt.id,
            text: opt.text,
            color: opt.color,
            count: counts.get(opt.id) || 0,
        }));
        return {
            roomId: poll.code,
            question: poll.question,
            options,
            isLocked: poll.isLocked,
            totalVotes: options.reduce((sum, opt) => sum + opt.count, 0),
            revision: poll.revision,
        };
    }

    yourVote(poll, userId) {
        return poll.userVotes.get(userId) || null;
    }

    /**
     * Host-only edit. Returns { poll, votesCleared } or { error }.
     * Votes are cleared when the question text changes or `resetVotes` is set;
     * otherwise votes for removed options are dropped.
     */
    updatePoll(code, userId, patch = {}, now = Date.now()) {
        const poll = this.getPoll(code);
        if (!poll) return { error: 'POLL_NOT_FOUND' };
        if (poll.hostUserId !== userId) return { error: 'NOT_HOST' };

        let votesCleared = false;

        if (patch.question !== undefined) {
            const question = cleanText(patch.question, QUESTION_MAX);
            if (!question) return { error: 'INVALID_QUESTION' };
            if (question !== poll.question) {
                poll.question = question;
                votesCleared = true;
            }
        }

        if (patch.options !== undefined) {
            const options = this._sanitizeOptions(patch.options);
            if (!options) return { error: 'INVALID_OPTIONS' };
            poll.options = options;
        }

        if (patch.isLocked !== undefined) {
            poll.isLocked = Boolean(patch.isLocked);
        }

        if (patch.resetVotes) votesCleared = true;

        if (votesCleared) {
            poll.userVotes.clear();
        } else {
            const validIds = new Set(poll.options.map((o) => o.id));
            for (const [uid, optionId] of poll.userVotes.entries()) {
                if (!validIds.has(optionId)) poll.userVotes.delete(uid);
            }
        }

        poll.revision += 1;
        poll.lastActivity = now;
        return { poll, votesCleared };
    }

    vote(code, userId, optionId, now = Date.now()) {
        const poll = this.getPoll(code);
        if (!poll) return { error: 'POLL_NOT_FOUND' };
        if (poll.isLocked) return { error: 'POLL_LOCKED' };
        if (!userId) return { error: 'NOT_AUTHENTICATED' };
        if (!poll.options.some((o) => o.id === optionId)) return { error: 'INVALID_OPTION' };

        poll.userVotes.set(userId, optionId);
        poll.revision += 1;
        poll.lastActivity = now;
        return { poll };
    }

    resetPoll(code, userId, now = Date.now()) {
        return this.updatePoll(code, userId, { resetVotes: true }, now);
    }

    sanitizeVoterName(name) {
        return cleanText(name, VOTER_NAME_MAX) || 'Someone';
    }

    // ── Wheels ─────────────────────────────────────────────────────────────

    _sanitizeNames(rawNames) {
        if (!Array.isArray(rawNames)) return null;
        const names = [];
        for (const raw of rawNames.slice(0, WHEEL_MAX_NAMES)) {
            const name = cleanText(raw?.name ?? raw, WHEEL_NAME_MAX);
            if (name) names.push(name);
        }
        return names;
    }

    createWheel(hostUserId, input = {}, now = Date.now()) {
        const names = this._sanitizeNames(input.names);
        const code = this._generateCode(this.wheels);
        const wheel = {
            code,
            hostUserId,
            names: names && names.length >= WHEEL_MIN_TO_SPIN ? names : [...DEFAULT_WHEEL_NAMES],
            spinCount: 0,
            spinningUntil: 0,
            result: null,
            createdAt: now,
            lastActivity: now,
        };
        this.wheels.set(code, wheel);
        return { code, wheel };
    }

    getWheel(code) {
        return this.wheels.get(normalizeCode(code)) || null;
    }

    publicWheel(wheel, now = Date.now()) {
        const spinning = now < wheel.spinningUntil;
        return {
            roomId: wheel.code,
            names: [...wheel.names],
            spinning,
            spinCount: wheel.spinCount,
            // Hide the winner until the animation has finished for everyone.
            result: wheel.result && now >= wheel.result.revealAt ? { ...wheel.result } : null,
        };
    }

    updateWheel(code, userId, names, now = Date.now()) {
        const wheel = this.getWheel(code);
        if (!wheel) return { error: 'WHEEL_NOT_FOUND' };
        if (wheel.hostUserId !== userId) return { error: 'NOT_HOST' };
        if (now < wheel.spinningUntil) return { error: 'ALREADY_SPINNING' };

        const clean = this._sanitizeNames(names);
        if (!clean) return { error: 'INVALID_NAMES' };

        wheel.names = clean;
        wheel.result = null;
        wheel.lastActivity = now;
        return { wheel };
    }

    spinWheel(code, userId, now = Date.now()) {
        const wheel = this.getWheel(code);
        if (!wheel) return { error: 'WHEEL_NOT_FOUND' };
        if (wheel.hostUserId !== userId) return { error: 'NOT_HOST' };
        if (now < wheel.spinningUntil) return { error: 'ALREADY_SPINNING' };
        if (wheel.names.length < WHEEL_MIN_TO_SPIN) return { error: 'NOT_ENOUGH_NAMES' };

        const count = wheel.names.length;
        const winningIndex = crypto.randomInt(count);
        const extraRotations = 6 + crypto.randomInt(3); // 6–8 full turns
        // Land somewhere inside the winning slice (never on a divider line)
        const jitter = (crypto.randomInt(0, 1000) / 1000 - 0.5) * 0.7;

        wheel.spinCount += 1;
        wheel.spinningUntil = now + SPIN_DURATION_MS + SPIN_COOLDOWN_BUFFER_MS;
        wheel.lastActivity = now;
        wheel.result = {
            spinId: wheel.spinCount,
            winningIndex,
            winnerName: wheel.names[winningIndex],
            revealAt: now + SPIN_DURATION_MS,
        };

        return {
            wheel,
            spin: {
                roomId: wheel.code,
                spinId: wheel.spinCount,
                names: [...wheel.names],
                winningIndex,
                winnerName: wheel.names[winningIndex],
                extraRotations,
                jitter,
                durationMs: SPIN_DURATION_MS,
            },
            revealInMs: SPIN_DURATION_MS + SPIN_COOLDOWN_BUFFER_MS + 50,
        };
    }

    // ── Housekeeping ───────────────────────────────────────────────────────

    sweep(now = Date.now(), ttlMs = IDLE_TTL_MS) {
        let removedPolls = 0;
        let removedWheels = 0;
        for (const [code, poll] of this.polls.entries()) {
            if (now - poll.lastActivity > ttlMs) {
                this.polls.delete(code);
                removedPolls += 1;
            }
        }
        for (const [code, wheel] of this.wheels.entries()) {
            if (now - wheel.lastActivity > ttlMs) {
                this.wheels.delete(code);
                removedWheels += 1;
            }
        }
        return { removedPolls, removedWheels };
    }

    clear() {
        this.polls.clear();
        this.wheels.clear();
    }
}

module.exports = new PartyToolsManager();
module.exports.PartyToolsManager = PartyToolsManager;
module.exports.constants = {
    SPIN_DURATION_MS,
    IDLE_TTL_MS,
    WHEEL_MIN_TO_SPIN,
    OPTION_MIN,
    OPTION_MAX,
};
