// GameRegistry.ts
// Single source of truth for all games in PlayRave.
// When an OTA update brings a new game, simply add its configuration here.

export interface GameModule {
    id: string;
    name: string;
    description: string;
    category: 'party' | 'competitive' | 'trivia' | 'speed';
    minPlayers: number;
    maxPlayers: number;
    vibes: string[];
    color: string;
    icon?: string;
    imageId?: string; // e.g. 'neon-tap', maps to GAME_IMAGES in UI if needed
    routeComponent: string;
    isHub?: boolean; // For online games: true means it has a custom setup hub before lobby
    singlePlayerRouteComponent?: string; // For local games that have AI
    comingSoon?: boolean;
}

export const OnlineGamesRegistry: GameModule[] = [
    { id: 'trivia', name: 'Trivia Hub', description: 'Quick Trivia, Myth or Fact, and more.', color: '#00ffff', category: 'trivia', minPlayers: 1, maxPlayers: 10, vibes: ['brain'], imageId: 'trivia', routeComponent: 'TriviaHub', isHub: true },
    { id: 'whos-most-likely', name: "Who's Most Likely To", description: 'Vote for your friends', color: '#B026FF', category: 'party', minPlayers: 2, maxPlayers: 10, vibes: ['hype'], imageId: 'whos-most-likely', routeComponent: 'Lobby', isHub: false },
    { id: 'scrabble', name: 'Scrabble', description: 'Classic word game.', color: '#00ffff', category: 'competitive', minPlayers: 2, maxPlayers: 4, vibes: ['brain'], imageId: 'scrabble', routeComponent: 'Lobby', isHub: false },
    { id: 'neon-tap', name: 'Neon Tap', description: 'Fast reflexes only!', color: '#39FF14', category: 'speed', minPlayers: 2, maxPlayers: 8, vibes: ['hype'], imageId: 'neon-tap', routeComponent: 'Lobby', isHub: false },
    { id: 'word-rush', name: 'Word Rush', description: 'Type words fast.', color: '#FF007F', category: 'speed', minPlayers: 2, maxPlayers: 6, vibes: ['hype'], imageId: 'word-rush', routeComponent: 'Lobby', isHub: false },
    { id: 'whot', name: 'Naija Whot', description: 'Classic card game.', color: '#B026FF', category: 'competitive', minPlayers: 1, maxPlayers: 8, vibes: ['chill'], imageId: 'whot', routeComponent: 'Lobby', isHub: false },
    { id: 'truth-or-dare', name: 'Truth or Dare', description: 'Party classic.', color: '#FF007F', category: 'party', minPlayers: 2, maxPlayers: 10, vibes: ['hype'], imageId: 'truth-or-dare', routeComponent: 'Lobby', isHub: false },
    { id: 'real-talk', name: 'Real Talk', description: 'Deep questions.', color: '#00ffff', category: 'party', minPlayers: 2, maxPlayers: 10, vibes: ['chill'], imageId: 'real-talk', routeComponent: 'Lobby', isHub: false },
    { id: 'never-have-i-ever', name: 'Never Have I Ever', description: 'Confess your secrets.', color: '#39FF14', category: 'party', minPlayers: 3, maxPlayers: 10, vibes: ['hype'], imageId: 'never-have-i-ever', routeComponent: 'Lobby', isHub: false },
    { id: 'whispers', name: 'Spill The Tea', description: 'Anonymous secrets.', color: '#FF007F', category: 'party', minPlayers: 3, maxPlayers: 10, vibes: ['hype'], imageId: 'whispers', routeComponent: 'WhispersHub', isHub: true },
    { id: 'imposter', name: 'The Imposter', description: 'Find the faker.', color: '#B026FF', category: 'competitive', minPlayers: 3, maxPlayers: 10, vibes: ['brain'], imageId: 'imposter', routeComponent: 'Lobby', isHub: false },
    { id: 'unpopular-opinions', name: 'Hot Takes', description: 'Debate controversial topics.', color: '#00ffff', category: 'party', minPlayers: 3, maxPlayers: 10, vibes: ['hype'], imageId: 'unpopular-opinions', routeComponent: 'Lobby', isHub: false },
    { id: 'hot-seat', name: 'Hot Seat', description: 'Answer fast or face the music.', color: '#FF007F', category: 'speed', minPlayers: 2, maxPlayers: 8, vibes: ['hype'], imageId: 'hot-seat', routeComponent: 'Lobby', isHub: false },
    { id: 'button-mash', name: 'Button Mash', description: 'Mash buttons for survival!', color: '#39FF14', category: 'speed', minPlayers: 2, maxPlayers: 8, vibes: ['hype'], imageId: 'button-mash', routeComponent: 'Lobby', isHub: false },
    { id: 'type-race', name: 'Type Race', description: 'Type the lyrics!', color: '#B026FF', category: 'speed', minPlayers: 2, maxPlayers: 6, vibes: ['brain'], imageId: 'type-race', routeComponent: 'Lobby', isHub: false },
    { id: 'math-blitz', name: 'Math Blitz', description: 'Solve equations fast.', color: '#00ffff', category: 'speed', minPlayers: 2, maxPlayers: 8, vibes: ['brain'], imageId: 'math-blitz', routeComponent: 'Lobby', isHub: false },
    { id: 'color-rush', name: 'Color Rush', description: 'Tap the matching color.', color: '#FF007F', category: 'speed', minPlayers: 2, maxPlayers: 8, vibes: ['hype'], imageId: 'color-rush', routeComponent: 'Lobby', isHub: false },
    { id: 'tic-tac-toe', name: 'Tic-Tac-Toe', description: 'Classic strategy game.', color: '#39FF14', category: 'competitive', minPlayers: 2, maxPlayers: 2, vibes: ['brain'], imageId: 'tic-tac-toe', routeComponent: 'Lobby', isHub: false },
    { id: 'draw-battle', name: 'Draw Battle', description: 'Draw and guess!', color: '#B026FF', category: 'party', minPlayers: 2, maxPlayers: 8, vibes: ['chill'], imageId: 'draw-battle', routeComponent: 'Lobby', isHub: false },
    { id: 'caption-this', name: 'Caption This', description: 'Caption funny photos.', color: '#00ffff', category: 'party', minPlayers: 3, maxPlayers: 10, vibes: ['hype'], imageId: 'caption-this', routeComponent: 'Lobby', isHub: false },
    { id: 'auction-bluff', name: 'Auction Bluff', description: 'Bid and bluff your way to win.', color: '#FF007F', category: 'competitive', minPlayers: 3, maxPlayers: 8, vibes: ['brain'], imageId: 'auction-bluff', routeComponent: 'Lobby', isHub: false },
    { id: 'speed-categories', name: 'Speed Categories', description: 'Name 5 things in 10 seconds!', color: '#FF007F', category: 'speed', minPlayers: 2, maxPlayers: 8, vibes: ['hype'], imageId: 'speed-categories', routeComponent: 'Lobby', isHub: false },
    { id: 'guess-number', name: 'Guess the Number', description: 'Crack the secret number.', color: '#00ffff', category: 'competitive', minPlayers: 2, maxPlayers: 10, vibes: ['brain'], imageId: 'guess-number', routeComponent: 'Lobby', isHub: false },
    { id: 'checkers', name: 'Neon Checkers', description: 'Tournament checkers.', color: '#39FF14', category: 'competitive', minPlayers: 2, maxPlayers: 10, vibes: ['brain'], imageId: 'checkers', routeComponent: 'Lobby', isHub: false },
    { id: 'connect-four', name: 'Connect Four', description: 'Tournament connect four.', color: '#e74c3c', category: 'competitive', minPlayers: 2, maxPlayers: 10, vibes: ['brain'], imageId: 'connect-four', routeComponent: 'Lobby', isHub: false },
    { id: 'ludo', name: 'Neon Ludo', description: 'Classic 2-4 Player Board Game', color: '#FF007F', category: 'competitive', minPlayers: 2, maxPlayers: 4, vibes: ['chill'], imageId: 'ludo', routeComponent: 'Lobby', isHub: false },
    { id: 'ayo', name: 'Ayo / Oware', description: 'Classic West African Mancala strategy.', color: '#FFD166', category: 'competitive', minPlayers: 2, maxPlayers: 10, vibes: ['brain', 'chill'], imageId: 'ayo', routeComponent: 'Lobby', isHub: false },
    { id: 'snakes-ladders', name: 'Snakes & Ladders', description: 'Climb laser ladders, dodge plasma snakes!', color: '#39FF14', category: 'party', minPlayers: 2, maxPlayers: 4, vibes: ['hype', 'chill'], imageId: 'snakes-ladders', routeComponent: 'Lobby', isHub: false },
    { id: 'wavelength', name: 'Wavelength', description: 'Read your friends’ minds on the vibe dial!', color: '#00F0FF', category: 'party', minPlayers: 2, maxPlayers: 10, vibes: ['hype', 'chill'], imageId: 'wavelength', routeComponent: 'Lobby', isHub: false },
    { id: 'draft', name: 'Nigerian Draft', description: '10×10 Draughts with Flying Kings & chain jumps.', color: '#FFD166', category: 'competitive', minPlayers: 2, maxPlayers: 10, vibes: ['brain'], imageId: 'draft', routeComponent: 'Lobby', isHub: false },

];

export const LocalGamesRegistry: GameModule[] = [
    { id: 'trivia', name: 'Quick Trivia', description: 'Test your knowledge offline!', icon: '🧠', color: '#00ffff', category: 'trivia', minPlayers: 1, maxPlayers: 8, vibes: ['brain'], routeComponent: 'LocalTrivia' },
    { id: 'truth-or-dare', name: 'Truth or Dare', description: 'Classic party game - choose truth or dare!', icon: '🎭', color: '#FF007F', category: 'party', minPlayers: 2, maxPlayers: 10, vibes: ['hype'], routeComponent: 'TruthOrDareCategorySelection' },
    { id: 'real-talk', name: 'Real Talk', description: 'Deep questions and icebreakers', icon: '💬', color: '#00ffff', category: 'party', minPlayers: 2, maxPlayers: 10, vibes: ['chill'], routeComponent: 'RealTalkCategory' },
    { id: 'never-have-i-ever', name: 'Never Have I Ever', description: 'Put fingers down if you have done it', icon: '🤫', color: '#39FF14', category: 'party', minPlayers: 3, maxPlayers: 10, vibes: ['hype'], routeComponent: 'NeverHaveIEverCategory' },
    { id: 'would-you-rather', name: 'Would You Rather', description: 'Choose between two impossible choices', icon: '🤔', color: '#FF007F', category: 'party', minPlayers: 2, maxPlayers: 10, vibes: ['chill'], routeComponent: 'WouldYouRather' },
    { id: 'scrabble', name: 'Scrabble', description: 'Create words from letter tiles!', imageId: 'scrabble', color: '#00ffff', category: 'competitive', minPlayers: 2, maxPlayers: 4, vibes: ['brain'], routeComponent: 'Scrabble', singlePlayerRouteComponent: 'ScrabbleDifficulty' },
    { id: 'speed-categories', name: 'Speed Categories', description: 'Name 5 things in 10 seconds!', icon: '🏃', color: '#FF007F', category: 'speed', minPlayers: 2, maxPlayers: 8, vibes: ['hype'], routeComponent: 'SpeedCategories' },
    { id: 'memory-chain', name: 'Memory Chain', description: 'Remember the growing sequence!', icon: '🧠', color: '#39FF14', category: 'speed', minPlayers: 2, maxPlayers: 8, vibes: ['brain'], routeComponent: 'MemoryChain' },
    { id: 'memory-match', name: 'Memory Match', description: 'Find matching pairs - test your memory!', icon: '🧩', color: '#B026FF', category: 'speed', minPlayers: 1, maxPlayers: 8, vibes: ['brain'], routeComponent: 'MemoryMatch' },
    { id: 'charades', name: 'Charades', description: 'Act it out — no words allowed! Pass the phone.', icon: '🎭', color: '#FF007F', category: 'party', minPlayers: 2, maxPlayers: 10, vibes: ['hype'], routeComponent: 'LocalCharades' },
    { id: 'tic-tac-toe', name: 'Tic-Tac-Toe', description: '1P vs AI or 2P Local Pass & Play', imageId: 'tic-tac-toe', color: '#B026FF', category: 'competitive', minPlayers: 1, maxPlayers: 2, vibes: ['brain'], routeComponent: 'LocalTicTacToe', singlePlayerRouteComponent: 'TicTacToeDifficulty' },
    { id: 'whot-ai', name: 'Naija Whot', description: 'Classic Nigerian card game vs AI', imageId: 'whot', color: '#B026FF', category: 'competitive', minPlayers: 1, maxPlayers: 1, vibes: ['chill'], routeComponent: 'WhotAIDifficulty', singlePlayerRouteComponent: 'WhotAIDifficulty' },
    { id: 'connect-four', name: 'Connect Four', description: '1P vs AI or 2P Local Pass & Play', imageId: 'connect-four', color: '#e74c3c', category: 'competitive', minPlayers: 1, maxPlayers: 2, vibes: ['brain'], routeComponent: 'ConnectFour', singlePlayerRouteComponent: 'ConnectFourDifficulty' },
    { id: 'checkers', name: 'Neon Checkers', description: '1P vs AI or 2P Local Pass & Play', imageId: 'checkers', color: '#39FF14', category: 'competitive', minPlayers: 1, maxPlayers: 2, vibes: ['brain'], routeComponent: 'CheckersVsAI', singlePlayerRouteComponent: 'CheckersDifficulty' },
    { id: 'ludo', name: 'Neon Ludo', description: '1-4P Local Pass & Play (AI fills empty seats)', imageId: 'ludo', color: '#FF007F', category: 'competitive', minPlayers: 1, maxPlayers: 4, vibes: ['chill'], routeComponent: 'LudoDifficulty', singlePlayerRouteComponent: 'LudoDifficulty' },
    { id: 'math-blitz', name: 'Math Blitz', description: '60s Solo Blitz & 2-Player Split Duel!', imageId: 'math-blitz', color: '#00ffff', category: 'speed', minPlayers: 1, maxPlayers: 2, vibes: ['brain'], routeComponent: 'LocalMathBlitz', singlePlayerRouteComponent: 'LocalMathBlitz' },
    { id: 'imposter', name: 'The Imposter', description: 'Find the faker! Pass-the-phone deception', imageId: 'imposter', color: '#B026FF', category: 'party', minPlayers: 3, maxPlayers: 12, vibes: ['hype', 'brain'], routeComponent: 'LocalImposter' },
    { id: 'button-mash', name: 'Button Mash', description: '2-Player Split-Screen Duel & Solo CPS Drill!', imageId: 'button-mash', color: '#39FF14', category: 'speed', minPlayers: 1, maxPlayers: 2, vibes: ['hype'], routeComponent: 'LocalButtonMash', singlePlayerRouteComponent: 'LocalButtonMash' },
    { id: 'ayo', name: 'Ayo / Oware', description: 'Classic West African Mancala — 1P vs AI or 2P Pass & Play', imageId: 'ayo', color: '#FFD166', category: 'competitive', minPlayers: 1, maxPlayers: 2, vibes: ['brain', 'chill'], routeComponent: 'AyoVsAI', singlePlayerRouteComponent: 'AyoDifficulty' },
    { id: 'snakes-ladders', name: 'Snakes & Ladders', description: '1-4P Race to 100 — Laser Ladders & Plasma Snakes!', imageId: 'snakes-ladders', color: '#39FF14', category: 'party', minPlayers: 1, maxPlayers: 4, vibes: ['hype', 'chill'], routeComponent: 'SnakesLaddersSetup', singlePlayerRouteComponent: 'SnakesLaddersSetup' },
    { id: 'wavelength', name: 'Wavelength', description: 'Tune onto the secret vibe dial — Solo AI or Party!', imageId: 'wavelength', color: '#00F0FF', category: 'party', minPlayers: 1, maxPlayers: 10, vibes: ['hype', 'chill'], routeComponent: 'LocalWavelength', singlePlayerRouteComponent: 'LocalWavelength' },
    { id: 'draft', name: 'Nigerian Draft', description: '10×10 Draughts with Flying Kings — 1P vs AI or 2P', imageId: 'draft', color: '#FFD166', category: 'competitive', minPlayers: 1, maxPlayers: 2, vibes: ['brain'], routeComponent: 'DraftVsAI', singlePlayerRouteComponent: 'DraftDifficulty' },
];
