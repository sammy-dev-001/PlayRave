import React from 'react';
import { Image, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import NeonText from './NeonText';
import { useTheme } from '../context/ThemeContext';

const gameIcons = {
    'scrabble': require('../../assets/images/game_scrabble.webp'),
    'neon-tap': require('../../assets/images/game_neon_tap.webp'),
    'word-rush': require('../../assets/images/game_word_rush.webp'),
    'color-rush': require('../../assets/images/game_color_rush.webp'),
    'draw-battle': require('../../assets/images/game_art.webp'),
    'myth-or-fact': require('../../assets/images/game_myth_or_fact.webp'),
    'kings-cup': require('../../assets/images/game_kings_cup.webp'),
    'hot-seat': require('../../assets/images/game_hot_seat.webp'),
    'guess-number': require('../../assets/images/game_guess_number.webp'),
    'tic-tac-toe': require('../../assets/images/game_tic_tac_toe.webp'),
    'connect-four': require('../../assets/images/game_connect_four.webp'),
    'memory-match': require('../../assets/images/game_memory_match.webp'),
    'memory-chain': require('../../assets/images/game_memory_chain.webp'),
    'truth-or-dare': require('../../assets/images/game_truth_dare.webp'),
    'never-have-i-ever': require('../../assets/images/game_never_have_i_ever.webp'),
    'whos-most-likely': require('../../assets/images/game_whos_most_likely.webp'),
    'whot': require('../../assets/images/game_whot.webp'),
    'imposter': require('../../assets/images/game_imposter.webp'),
    'lie-detector': require('../../assets/images/game_lie_detector.webp'),
    'real-talk': require('../../assets/images/game_real_talk.webp'),
    'unpopular-opinions': require('../../assets/images/game_unpopular_opinions.webp'),
    'confession-roulette': require('../../assets/images/game_confession_roulette.webp'),
    'spill-the-tea': require('../../assets/images/game_spill_the_tea.webp'),
    'math-blitz': require('../../assets/images/game_math_blitz.webp'),
    'charades': require('../../assets/images/game_charades.webp'),
    'trivia': require('../../assets/images/game_trivia.webp'),
    'rapid-fire': require('../../assets/images/game_rapid_fire.webp'),
    'ludo': require('../../assets/images/game_ludo.webp'),
    'checkers': require('../../assets/images/game_checkers.webp'),
    'ayo': require('../../assets/images/game_ayo.webp'),
    'snakes-ladders': require('../../assets/images/game_snakes_ladders.webp'),
    'wavelength': require('../../assets/images/game_wavelength.webp'),
    'draft': require('../../assets/images/game_draft.webp'),
    'coin-flip': require('../../assets/images/game_coin_flip.webp'),
    'spin-wheel': require('../../assets/images/game_spin_wheel.webp'),
    'live-poll': require('../../assets/images/game_live_poll.webp'),
};

const ALIASES = {
    'button-mash': 'neon-tap',
    'type-race': 'word-rush',
    'caption-this': 'draw-battle',
    'would-you-rather': 'myth-or-fact', 
    'auction-bluff': 'kings-cup', 
    'speed-categories': 'word-rush',
    'hot-seat-mc': 'hot-seat',
    'whot-ai': 'whot',
};

const GameIcon = ({ gameId, size = 60, style, fallbackIcon, resizeMode = 'contain' }) => {
    const { COLORS } = useTheme();

    const useId = ALIASES[gameId] || gameId;
    const source = gameIcons[useId];

    if (source) {
        return (
            <Image
                source={source}
                style={[{ ...(size !== null && size !== undefined ? { width: size, height: size } : {}), borderRadius: 12 }, style]}
                resizeMode={resizeMode}
            />
        );
    }

    if (fallbackIcon) {
        const isIconName = /^[a-z0-9-]+$/.test(fallbackIcon);
        const iconSize = (size || 50) * 0.6;
        
        return (
            <View style={[{ width: size || '100%', height: size || '100%', borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.05)', alignItems: 'center', justifyContent: 'center' }, style]}>
                {isIconName ? (
                    <Ionicons
                        name={fallbackIcon}
                        size={iconSize}
                        color={COLORS.neonCyan}
                    />
                ) : (
                    <NeonText size={iconSize}>{fallbackIcon}</NeonText>
                )}
            </View>
        );
    }

    return null;
};

export default GameIcon;
