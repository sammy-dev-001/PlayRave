import React from 'react';
import { View, StyleSheet, Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import GameIcon from './GameIcon';
import NeonText from './NeonText';

/**
 * Game selection grid card using normal-flow flexbox layout (artwork on top,
 * dedicated title/badge/description footer below) so game names never get
 * occluded or dropped by Android Fabric absolute/Animated.View stacking.
 */
const GameGridCard = ({ game, badgeText, cardWidth, onPress, disabled = false }) => (
    <Pressable
        style={({ pressed }) => [
            styles.gameCard,
            { width: cardWidth },
            (pressed || disabled) && styles.gameCardPressed,
        ]}
        onPress={onPress}
        disabled={disabled}
    >
        <View style={[styles.artworkBox, { width: cardWidth - 2, height: cardWidth - 2 }]}>
            <GameIcon
                gameId={game.imageId || game.id}
                fallbackIcon={game.icon}
                size={cardWidth - 2}
                resizeMode="cover"
                style={styles.artworkImage}
            />
        </View>

        <View style={styles.cardFooter}>
            <View style={styles.titleRow}>
                <NeonText
                    size={12}
                    weight="bold"
                    color="#FFFFFF"
                    variant="arcade"
                    numberOfLines={1}
                    style={styles.titleText}
                >
                    {game.name.toUpperCase()}
                </NeonText>
                {badgeText ? (
                    <View style={styles.playerBadge}>
                        <Ionicons name="people" size={10} color="#00F8FF" />
                        <NeonText size={9} color="#E2E8F0">{badgeText}</NeonText>
                    </View>
                ) : null}
            </View>
            {game.description ? (
                <NeonText
                    size={10}
                    color="rgba(226, 232, 240, 0.72)"
                    numberOfLines={1}
                    style={styles.descText}
                >
                    {game.description}
                </NeonText>
            ) : null}
        </View>
    </Pressable>
);

const styles = StyleSheet.create({
    gameCard: {
        marginBottom: 12,
        borderRadius: 14,
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: 'rgba(0, 248, 255, 0.18)',
        backgroundColor: '#0B0E1E',
    },
    gameCardPressed: {
        opacity: 0.8,
    },
    artworkBox: {
        backgroundColor: '#070814',
        overflow: 'hidden',
    },
    artworkImage: {
        width: '100%',
        height: '100%',
        borderRadius: 0,
    },
    cardFooter: {
        backgroundColor: '#0D1126',
        borderTopWidth: 1,
        borderTopColor: 'rgba(255, 255, 255, 0.1)',
        paddingHorizontal: 9,
        paddingVertical: 8,
        gap: 3,
    },
    titleRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 6,
    },
    titleText: {
        flex: 1,
        flexShrink: 1,
    },
    playerBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: 'rgba(0, 248, 255, 0.1)',
        paddingHorizontal: 5,
        paddingVertical: 2,
        borderRadius: 5,
        borderWidth: 0.5,
        borderColor: 'rgba(0, 248, 255, 0.3)',
        gap: 3,
        flexShrink: 0,
    },
    descText: {
        marginTop: 1,
    },
});

export default GameGridCard;
