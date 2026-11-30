import React from 'react';
import { View, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import GameIcon from './GameIcon';
import NeonText from './NeonText';

/**
 * Game selection grid card with Fabric-safe overlay layering so badge,
 * title, and description always paint cleanly above background artwork.
 */
const GameGridCard = ({ game, badgeText, cardWidth, onPress, disabled = false }) => (
    <TouchableOpacity
        style={[styles.gameCard, { width: cardWidth, height: cardWidth }]}
        onPress={onPress}
        disabled={disabled}
        activeOpacity={0.82}
    >
        <View style={styles.artworkLayer} pointerEvents="none">
            <GameIcon
                gameId={game.imageId || game.id}
                fallbackIcon={game.icon}
                size={null}
                resizeMode="cover"
                style={styles.artworkImage}
            />
        </View>

        <View collapsable={false} style={styles.cardOverlay}>
            <View style={styles.cardHeader}>
                <View style={styles.playerBadge}>
                    <Ionicons name="people" size={10} color="#fff" />
                    <NeonText size={10} color="#fff">{badgeText}</NeonText>
                </View>
            </View>

            <View style={styles.cardFooter}>
                <NeonText
                    size={13}
                    weight="bold"
                    color="#fff"
                    glow
                    variant="arcade"
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.72}
                >
                    {game.name.toUpperCase()}
                </NeonText>
                <NeonText size={10} color="rgba(255,255,255,0.78)" numberOfLines={1}>
                    {game.description}
                </NeonText>
            </View>
        </View>
    </TouchableOpacity>
);

const styles = StyleSheet.create({
    gameCard: {
        marginBottom: 12,
        borderRadius: 12,
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.14)',
        backgroundColor: '#0a0a1a',
    },
    artworkLayer: {
        ...StyleSheet.absoluteFillObject,
        zIndex: 0,
    },
    artworkImage: {
        width: '100%',
        height: '100%',
        borderRadius: 12,
    },
    cardOverlay: {
        flex: 1,
        zIndex: 2,
        elevation: 2,
        backgroundColor: 'rgba(0,0,0,0.18)',
        padding: 6,
        justifyContent: 'space-between',
    },
    cardHeader: {
        flexDirection: 'row',
        justifyContent: 'flex-end',
    },
    playerBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: 'rgba(5, 5, 16, 0.86)',
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderRadius: 6,
        borderWidth: 0.5,
        borderColor: 'rgba(255,255,255,0.18)',
        gap: 3,
    },
    cardFooter: {
        backgroundColor: 'rgba(5, 5, 18, 0.88)',
        paddingHorizontal: 7,
        paddingVertical: 5,
        borderRadius: 8,
        borderWidth: 0.5,
        borderColor: 'rgba(255,255,255,0.16)',
    },
});

export default GameGridCard;
