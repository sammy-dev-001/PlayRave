import React, { useRef } from 'react';
import { Animated, View, StyleSheet, Pressable, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import GameIcon from './GameIcon';
import NeonText from './NeonText';
import HapticService from '../services/HapticService';
import SoundService from '../services/SoundService';
import { useThemeVisuals } from '../context/ThemeContext';

const USE_NATIVE_DRIVER = Platform.OS !== 'web';

/**
 * Game selection grid card using normal-flow flexbox layout (artwork on top,
 * dedicated title/badge/description footer below) so game names never get
 * occluded or dropped by Android Fabric absolute/Animated.View stacking.
 *
 * When the Liquid Glass theme is active, applies calm smoked glass surfaces
 * with a crisp optical rim and zero Android blur for 60fps grid scrolling.
 */
const GameGridCard = ({
    game,
    badgeText,
    cardWidth,
    onPress,
    disabled = false,
    isFavorite = false,
    onToggleFavorite,
}) => {
    const { theme, COLORS, reduceMotion } = useThemeVisuals();
    const isGlass = Boolean(theme?.isGlass);
    const contentMat = theme?.materials?.content;
    const cardScale = useRef(new Animated.Value(1)).current;
    const heartScale = useRef(new Animated.Value(1)).current;

    const handleCardPressIn = () => {
        if (disabled || reduceMotion) return;
        Animated.spring(cardScale, {
            toValue: 0.972,
            speed: 38,
            bounciness: 4,
            useNativeDriver: USE_NATIVE_DRIVER,
        }).start();
    };

    const handleCardPressOut = () => {
        if (reduceMotion) return;
        Animated.spring(cardScale, {
            toValue: 1,
            speed: 28,
            bounciness: 6,
            useNativeDriver: USE_NATIVE_DRIVER,
        }).start();
    };

    const handleCardPress = () => {
        if (disabled) return;
        SoundService.playButtonClick();
        HapticService.selection();
        if (onPress) onPress();
    };

    const handleFavoritePress = (e) => {
        e?.stopPropagation?.();
        HapticService.selection();
        if (!reduceMotion) {
            heartScale.setValue(0.85);
            Animated.sequence([
                Animated.spring(heartScale, {
                    toValue: 1.32,
                    speed: 45,
                    bounciness: 8,
                    useNativeDriver: USE_NATIVE_DRIVER,
                }),
                Animated.spring(heartScale, {
                    toValue: 1,
                    speed: 28,
                    bounciness: 5,
                    useNativeDriver: USE_NATIVE_DRIVER,
                }),
            ]).start();
        }
        onToggleFavorite?.(game.id);
    };

    return (
        <Animated.View
            style={[
                { width: cardWidth, marginBottom: 12 },
                !reduceMotion && { transform: [{ scale: cardScale }] },
                disabled && styles.gameCardDisabled,
            ]}
        >
            <Pressable
                style={({ pressed }) => [
                    styles.gameCard,
                    { width: cardWidth },
                    isGlass && {
                        borderRadius: 16,
                        backgroundColor: contentMat?.fill || 'rgba(13, 19, 36, 0.72)',
                        borderColor: contentMat?.borderColor || 'rgba(255, 255, 255, 0.16)',
                        ...(Platform.OS !== 'android' && {
                            borderTopColor: contentMat?.topRimColor || 'rgba(255, 255, 255, 0.28)',
                        }),
                    },
                    pressed && !disabled && (reduceMotion ? styles.gameCardPressed : styles.gameCardHighlight),
                ]}
                onPress={handleCardPress}
                onPressIn={handleCardPressIn}
                onPressOut={handleCardPressOut}
                disabled={disabled}
                accessibilityRole="button"
                accessibilityLabel={game.name}
                accessibilityState={{ disabled: Boolean(disabled) }}
            >
                <View style={[styles.artworkBox, { width: cardWidth - 2, height: cardWidth - 2 }]}>
                    <GameIcon
                        gameId={game.imageId || game.id}
                        fallbackIcon={game.icon}
                        size={cardWidth - 2}
                        resizeMode="cover"
                        style={styles.artworkImage}
                    />
                    {onToggleFavorite ? (
                        <Pressable
                            style={[styles.favoriteBtn, isGlass && styles.glassCornerBadge]}
                            onPress={handleFavoritePress}
                            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                            accessibilityRole="button"
                            accessibilityLabel={isFavorite ? `Remove ${game.name} from favorites` : `Add ${game.name} to favorites`}
                        >
                            <Animated.View style={!reduceMotion && { transform: [{ scale: heartScale }] }}>
                                <Ionicons
                                    name={isFavorite ? 'heart' : 'heart-outline'}
                                    size={13}
                                    color={isFavorite ? (COLORS.hotPink || '#FF4D79') : (isGlass ? COLORS.textSecondary : '#E2E8F0')}
                                />
                            </Animated.View>
                        </Pressable>
                    ) : null}
                    {badgeText ? (
                        <View style={[styles.cornerBadge, isGlass && styles.glassCornerBadge]} pointerEvents="none">
                            <Ionicons name="people" size={10} color={isGlass ? COLORS.neonCyan : '#00F8FF'} />
                            <NeonText size={9} weight="bold" color={isGlass ? COLORS.textPrimary : '#E2E8F0'}>
                                {badgeText}
                            </NeonText>
                        </View>
                    ) : null}
                </View>

                <View style={[styles.cardFooter, isGlass && styles.glassCardFooter]}>
                    <NeonText
                        size={Platform.OS === 'web' ? 11 : 12}
                        weight="bold"
                        color={isGlass ? COLORS.textPrimary : '#FFFFFF'}
                        variant="arcade"
                        numberOfLines={Platform.OS === 'web' ? 2 : 1}
                        adjustsFontSizeToFit
                        minimumFontScale={0.74}
                        style={styles.titleText}
                    >
                        {game.name.toUpperCase()}
                    </NeonText>
                    {game.description ? (
                        <NeonText
                            size={10}
                            color={isGlass ? COLORS.textMuted : 'rgba(226, 232, 240, 0.72)'}
                            numberOfLines={1}
                            style={styles.descText}
                        >
                            {game.description}
                        </NeonText>
                    ) : null}
                </View>
            </Pressable>
        </Animated.View>
    );
};

const styles = StyleSheet.create({
    gameCard: {
        borderRadius: 14,
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: 'rgba(0, 248, 255, 0.18)',
        backgroundColor: '#0B0E1E',
    },
    gameCardPressed: {
        opacity: 0.8,
    },
    gameCardHighlight: {
        opacity: 0.94,
    },
    gameCardDisabled: {
        opacity: 0.45,
    },
    artworkBox: {
        backgroundColor: '#070814',
        overflow: 'hidden',
        position: 'relative',
    },
    artworkImage: {
        width: '100%',
        height: '100%',
        borderRadius: 0,
    },
    favoriteBtn: {
        position: 'absolute',
        top: 7,
        left: 7,
        width: 24,
        height: 24,
        borderRadius: 12,
        backgroundColor: 'rgba(5, 8, 20, 0.82)',
        borderWidth: 0.75,
        borderColor: 'rgba(255, 255, 255, 0.22)',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 2,
    },
    cornerBadge: {
        position: 'absolute',
        top: 7,
        right: 7,
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: 'rgba(5, 8, 20, 0.84)',
        paddingHorizontal: 6,
        paddingVertical: 3,
        borderRadius: 999,
        borderWidth: 0.75,
        borderColor: 'rgba(0, 248, 255, 0.35)',
        gap: 3,
    },
    glassCornerBadge: {
        backgroundColor: 'rgba(9, 14, 28, 0.78)',
        borderColor: 'rgba(255, 255, 255, 0.24)',
    },
    cardFooter: {
        backgroundColor: '#0D1126',
        borderTopWidth: 1,
        borderTopColor: 'rgba(255, 255, 255, 0.1)',
        paddingHorizontal: 8,
        paddingVertical: 7,
        gap: 2,
    },
    glassCardFooter: {
        backgroundColor: 'rgba(13, 19, 36, 0.84)',
        borderTopColor: 'rgba(255, 255, 255, 0.14)',
    },
    titleText: {
        width: '100%',
        letterSpacing: 0.2,
        ...(Platform.OS === 'web' ? { lineHeight: 14, minHeight: 28 } : {}),
    },
    descText: {
        marginTop: 1,
    },
});

export default GameGridCard;
