const crypto = require('crypto');
const { PartyToolsManager, constants } = require('./PartyToolsManager');

describe('PartyToolsManager — polls', () => {
    let tools;
    beforeEach(() => {
        tools = new PartyToolsManager();
    });

    const makePoll = (host = 'host1', input = {}) => tools.createPoll(host, input);

    test('creates a poll with a 4-char code and sensible defaults', () => {
        const { code, poll } = makePoll();
        expect(code).toMatch(/^[A-Z2-9]{4}$/);
        expect(poll.options.length).toBeGreaterThanOrEqual(2);
        expect(tools.publicPoll(poll).totalVotes).toBe(0);
        expect(tools.pollChannel(code.toLowerCase())).toBe(`poll:${code}`);
    });

    test('sanitizes custom question/options and enforces 2..6 options', () => {
        const { poll } = makePoll('h', {
            question: '  Best   snack?  ',
            options: ['Pizza', '  ', 'Suya', { id: 'x', text: 'Rice' }],
        });
        expect(poll.question).toBe('Best snack?');
        expect(poll.options.map((o) => o.text)).toEqual(['Pizza', 'Suya', 'Rice']);

        const tooFew = tools.createPoll('h', { options: ['Only one'] });
        expect(tooFew.poll.options.length).toBeGreaterThanOrEqual(2); // falls back to defaults
    });

    test('only the host can edit, lock or reset', () => {
        const { code } = makePoll('host1');
        expect(tools.updatePoll(code, 'intruder', { isLocked: true })).toEqual({ error: 'NOT_HOST' });
        expect(tools.resetPoll(code, 'intruder')).toEqual({ error: 'NOT_HOST' });
        expect(tools.updatePoll('ZZZZ', 'host1', { isLocked: true })).toEqual({ error: 'POLL_NOT_FOUND' });
        expect(tools.updatePoll(code, 'host1', { isLocked: true }).poll.isLocked).toBe(true);
    });

    test('derives counts from votes, allows changing a vote, one vote per user', () => {
        const { code, poll } = makePoll('host1');
        const [a, b] = poll.options;

        tools.vote(code, 'u1', a.id);
        tools.vote(code, 'u2', a.id);
        tools.vote(code, 'u3', b.id);
        let pub = tools.publicPoll(tools.getPoll(code));
        expect(pub.options.find((o) => o.id === a.id).count).toBe(2);
        expect(pub.totalVotes).toBe(3);

        // u1 switches sides — total stays 3
        tools.vote(code, 'u1', b.id);
        pub = tools.publicPoll(tools.getPoll(code));
        expect(pub.options.find((o) => o.id === a.id).count).toBe(1);
        expect(pub.options.find((o) => o.id === b.id).count).toBe(2);
        expect(pub.totalVotes).toBe(3);
        expect(tools.yourVote(tools.getPoll(code), 'u1')).toBe(b.id);
    });

    test('rejects invalid options, locked polls and unknown polls', () => {
        const { code, poll } = makePoll('host1');
        expect(tools.vote(code, 'u1', 'nope')).toEqual({ error: 'INVALID_OPTION' });
        tools.updatePoll(code, 'host1', { isLocked: true });
        expect(tools.vote(code, 'u1', poll.options[0].id)).toEqual({ error: 'POLL_LOCKED' });
        expect(tools.vote('QQQQ', 'u1', 'x')).toEqual({ error: 'POLL_NOT_FOUND' });
    });

    test('changing the question or resetting clears votes; removing an option drops only its votes', () => {
        const { code, poll } = makePoll('host1');
        const [a, b, c] = poll.options;
        tools.vote(code, 'u1', a.id);
        tools.vote(code, 'u2', b.id);
        tools.vote(code, 'u3', c.id);

        // Remove option c — only u3's vote disappears
        const keep = poll.options.filter((o) => o.id !== c.id);
        const afterRemove = tools.updatePoll(code, 'host1', { options: keep });
        expect(afterRemove.votesCleared).toBe(false);
        expect(tools.publicPoll(afterRemove.poll).totalVotes).toBe(2);

        // New question wipes everything
        const afterQuestion = tools.updatePoll(code, 'host1', { question: 'A brand new question?' });
        expect(afterQuestion.votesCleared).toBe(true);
        expect(tools.publicPoll(afterQuestion.poll).totalVotes).toBe(0);

        tools.vote(code, 'u1', a.id);
        const reset = tools.resetPoll(code, 'host1');
        expect(reset.votesCleared).toBe(true);
        expect(tools.publicPoll(reset.poll).totalVotes).toBe(0);
        expect(tools.yourVote(reset.poll, 'u1')).toBeNull();
    });

    test('rejects invalid host edits', () => {
        const { code } = makePoll('host1');
        expect(tools.updatePoll(code, 'host1', { question: '   ' })).toEqual({ error: 'INVALID_QUESTION' });
        expect(tools.updatePoll(code, 'host1', { options: ['solo'] })).toEqual({ error: 'INVALID_OPTIONS' });
    });

    test('sweep removes only idle polls', () => {
        const t0 = 1_000_000;
        const { code: oldCode } = tools.createPoll('h', {}, t0);
        const { code: freshCode } = tools.createPoll('h', {}, t0 + constants.IDLE_TTL_MS);
        const result = tools.sweep(t0 + constants.IDLE_TTL_MS + 1);
        expect(result.removedPolls).toBe(1);
        expect(tools.getPoll(oldCode)).toBeNull();
        expect(tools.getPoll(freshCode)).not.toBeNull();
    });
});

describe('PartyToolsManager — wheels', () => {
    let tools;
    beforeEach(() => {
        tools = new PartyToolsManager();
        jest.restoreAllMocks();
    });

    test('creates a wheel with default names when too few are supplied', () => {
        const { wheel } = tools.createWheel('host1', { names: ['Solo'] });
        expect(wheel.names.length).toBeGreaterThanOrEqual(2);
        const custom = tools.createWheel('host1', { names: ['Ann', ' Bo ', ''] });
        expect(custom.wheel.names).toEqual(['Ann', 'Bo']);
    });

    test('only the host can update or spin', () => {
        const { code } = tools.createWheel('host1', { names: ['A', 'B', 'C'] });
        expect(tools.updateWheel(code, 'x', ['A', 'B'])).toEqual({ error: 'NOT_HOST' });
        expect(tools.spinWheel(code, 'x')).toEqual({ error: 'NOT_HOST' });
        expect(tools.spinWheel('NOPE', 'host1')).toEqual({ error: 'WHEEL_NOT_FOUND' });
    });

    test('picks the winner on the server, hides it until the reveal time', () => {
        const { code } = tools.createWheel('host1', { names: ['A', 'B', 'C', 'D'] });
        jest.spyOn(crypto, 'randomInt').mockImplementation((a, b) => (b === undefined ? Math.min(2, a - 1) : 500));

        const t0 = 5_000_000;
        const { spin, wheel, revealInMs } = tools.spinWheel(code, 'host1', t0);
        expect(spin.winningIndex).toBe(2);
        expect(spin.winnerName).toBe('C');
        expect(spin.extraRotations).toBeGreaterThanOrEqual(6);
        expect(Math.abs(spin.jitter)).toBeLessThanOrEqual(0.35);
        expect(spin.names).toEqual(['A', 'B', 'C', 'D']);
        expect(revealInMs).toBeGreaterThan(0);

        // Mid-spin: spinning flag set, winner not leaked to late joiners
        const mid = tools.publicWheel(wheel, t0 + 1000);
        expect(mid.spinning).toBe(true);
        expect(mid.result).toBeNull();

        const done = tools.publicWheel(wheel, t0 + constants.SPIN_DURATION_MS + 1000);
        expect(done.spinning).toBe(false);
        expect(done.result.winnerName).toBe('C');
    });

    test('blocks overlapping spins and edits while spinning', () => {
        const { code } = tools.createWheel('host1', { names: ['A', 'B', 'C'] });
        const t0 = 9_000_000;
        expect(tools.spinWheel(code, 'host1', t0).spin).toBeDefined();
        expect(tools.spinWheel(code, 'host1', t0 + 500)).toEqual({ error: 'ALREADY_SPINNING' });
        expect(tools.updateWheel(code, 'host1', ['A', 'B'], t0 + 500)).toEqual({ error: 'ALREADY_SPINNING' });
        // After the cooldown another spin is allowed
        expect(tools.spinWheel(code, 'host1', t0 + constants.SPIN_DURATION_MS + 1000).spin).toBeDefined();
    });

    test('needs at least two names to spin and clears the old result on edit', () => {
        const { code } = tools.createWheel('host1', { names: ['A', 'B', 'C'] });
        const first = tools.spinWheel(code, 'host1', 1_000);
        expect(first.spin).toBeDefined();

        const edited = tools.updateWheel(code, 'host1', ['Only'], 1_000 + constants.SPIN_DURATION_MS + 1000);
        expect(edited.wheel.result).toBeNull();
        expect(tools.spinWheel(code, 'host1', 1_000 + constants.SPIN_DURATION_MS + 2000)).toEqual({
            error: 'NOT_ENOUGH_NAMES',
        });
        expect(tools.updateWheel(code, 'host1', 'not-an-array')).toEqual({ error: 'INVALID_NAMES' });
    });

    test('winner distribution covers every slice (no off-by-one)', () => {
        const { code } = tools.createWheel('host1', { names: ['A', 'B', 'C', 'D', 'E'] });
        const seen = new Set();
        let now = 1_000_000;
        for (let i = 0; i < 300; i++) {
            now += constants.SPIN_DURATION_MS + 1000;
            seen.add(tools.spinWheel(code, 'host1', now).spin.winningIndex);
        }
        expect([...seen].sort()).toEqual([0, 1, 2, 3, 4]);
    });
});
