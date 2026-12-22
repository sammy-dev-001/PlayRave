export const SPECTRUM_PAIRS = [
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
    ['Casual', 'Chaotic'],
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

/**
 * Curated AI Psychic challenges for 1P Solo Mode!
 * Each item has a realistic targetValue (0..100) and a witty AI clue.
 */
export const SOLO_AI_CHALLENGES = [
    { left: 'Underrated', right: 'Overrated', targetValue: 22, clue: 'Drinking ice water at 3am' },
    { left: 'Harmless', right: 'Unhinged', targetValue: 84, clue: 'Biting straight into a KitKat sideways' },
    { left: 'Snack', right: 'Full Meal', targetValue: 62, clue: 'Loaded shawarma with double sausage' },
    { left: 'Broke Behavior', right: 'Billionaire Behavior', targetValue: 18, clue: 'Adding water to the last drop of shampoo' },
    { left: 'Old School', right: 'Futuristic', targetValue: 88, clue: 'Drone food delivery to your balcony' },
    { left: 'Mildly Annoying', right: 'Rage Inducing', targetValue: 78, clue: 'Earphone catching on a door handle' },
    { left: 'Weak Excuse', right: 'Ironclad Alibi', targetValue: 30, clue: 'My alarm didn’t ring' },
    { left: 'Sleepy Vibe', right: 'Rave Vibe', targetValue: 91, clue: 'Amapiano log drum drop at midnight' },
    { left: 'Tourist Trap', right: 'Hidden Gem', targetValue: 76, clue: 'Neighborhood suya spot with no signpost' },
    { left: 'Red Flag', right: 'Green Flag', targetValue: 14, clue: 'Being rude to the waiter' },
    { left: 'Useless Superpower', right: 'God-Tier Superpower', targetValue: 94, clue: 'Teleporting anywhere instantly' },
    { left: 'Chill Text', right: 'Desperate Text', targetValue: 74, clue: 'Triple texting "???" after 10 minutes' },
    { left: 'Low Effort', right: 'Try-Hard', targetValue: 48, clue: 'Sending a voice note instead of typing' },
    { left: 'Overpriced', right: 'Worth Every Penny', targetValue: 83, clue: 'Noise-canceling headphones on a long flight' },
    { left: 'Cold Take', right: 'Scorching Hot Take', targetValue: 68, clue: 'Plantain is better than fries in every form' },
    { left: 'Forgivable', right: 'Unforgivable', targetValue: 86, clue: 'Spoiling a season finale in the group chat' },
];

export const scoreDialGuess = (guess, targetValue) => {
    const diff = Math.abs(guess - targetValue);
    if (diff <= 4) return { points: 4, tier: 'bullseye', label: 'BULLSEYE! +4', color: '#00F0FF', diff };
    if (diff <= 10) return { points: 3, tier: 'close', label: 'SO CLOSE! +3', color: '#39FF14', diff };
    if (diff <= 17) return { points: 2, tier: 'near', label: 'ON THE VIBE! +2', color: '#FFD166', diff };
    return { points: 0, tier: 'miss', label: 'OFF FREQUENCY +0', color: '#FF4D6D', diff };
};
