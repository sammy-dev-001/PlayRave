import React, { useState, useMemo } from 'react';
import { View, StyleSheet, ScrollView, TouchableOpacity, TextInput, Platform, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import NeonContainer from '../components/NeonContainer';
import NeonText from '../components/NeonText';
import { useThemeVisuals } from '../context/ThemeContext';
import GameGridCard from '../components/GameGridCard';
import GlassView from '../components/GlassView';
import HapticService from '../services/HapticService';
import { TactilePressable } from '../components/MotionPrimitives';
import { LocalGamesRegistry } from '../data/GameRegistry';
import { useGamePreferences } from '../utils/gamePreferences';

const getGameCategories = (COLORS) => ({
    party: { name: 'Party Games', icon: 'ribbon', color: COLORS.hotPink },
    competitive: { name: 'Competitive', icon: 'trophy', color: COLORS.neonCyan },
    trivia: { name: 'Trivia & Knowledge', icon: 'bulb', color: COLORS.limeGlow },
    speed: { name: 'Speed Games', icon: 'flash', color: COLORS.electricPurple },
});

// AI-compatible games (only these show in single-player mode)
const AI_COMPATIBLE_GAMES = ['trivia', 'scrabble', 'tic-tac-toe', 'memory-match', 'speed-categories', 'whot-ai', 'connect-four', 'checkers', 'ludo', 'math-blitz', 'button-mash', 'ayo', 'snakes-ladders', 'wavelength', 'draft'];
// Strictly 1-player vs AI games (hidden when 2+ players are in local party)
const SINGLE_PLAYER_ONLY_GAMES = ['scrabble', 'whot-ai'];
// Strictly 1P-vs-AI or 2-player head-to-head games (hidden when 3+ players are in local party)
const TWO_PLAYER_HEAD_TO_HEAD_GAMES = ['tic-tac-toe', 'connect-four', 'checkers', 'ayo', 'draft'];

const LocalGameSelectionScreen = ({ route, navigation }) => {
    const { COLORS, theme } = useThemeVisuals();
    const isGlass = Boolean(theme?.isGlass);
    const { width: SCREEN_WIDTH } = useWindowDimensions();
    const isDesktop = SCREEN_WIDTH > 768;
    const containerPadding = SCREEN_WIDTH < 375 ? 12 : SCREEN_WIDTH >= 768 ? 32 : 20;
    const columns = isDesktop ? 4 : 2;
    const cardGap = 12;
    const cardWidth = Math.floor((SCREEN_WIDTH - containerPadding * 2 - cardGap * (columns - 1)) / columns);
    const styles = useMemo(() => getStyles(), []);
    const { players = [], isSinglePlayer = false } = route.params || {};
    const [searchQuery, setSearchQuery] = useState('');
    const [selectedCategory, setSelectedCategory] = useState('all');
    const { favorites, recentGames, toggleFavorite, recordPlayed } = useGamePreferences();

    const filteredGames = useMemo(() => {
        const playerCount = players?.length || 1;
        let available = isSinglePlayer
            ? LocalGamesRegistry.filter(game => AI_COMPATIBLE_GAMES.includes(game.id))
            : LocalGamesRegistry.filter(game => {
                if (SINGLE_PLAYER_ONLY_GAMES.includes(game.id)) return false;
                if (TWO_PLAYER_HEAD_TO_HEAD_GAMES.includes(game.id)) {
                    return playerCount === 2;
                }
                const minP = game.minPlayers || 1;
                const maxP = game.maxPlayers || 12;
                return playerCount >= minP && playerCount <= maxP;
            });

        if (selectedCategory === 'favorites') {
            available = available.filter(game => favorites.includes(game.id));
        } else if (selectedCategory === 'recent') {
            available = available
                .filter(game => recentGames.includes(game.id))
                .sort((a, b) => recentGames.indexOf(a.id) - recentGames.indexOf(b.id));
        } else if (selectedCategory !== 'all') {
            available = available.filter(game => game.category === selectedCategory);
        }

        if (searchQuery.trim()) {
            const query = searchQuery.toLowerCase();
            available = available.filter(game => 
                game.name.toLowerCase().includes(query) || 
                game.description.toLowerCase().includes(query)
            );
        }
        
        return available;
    }, [isSinglePlayer, players.length, searchQuery, selectedCategory, favorites, recentGames]);

    const handleSelectGame = (game) => {
        recordPlayed(game.id);
        if (isSinglePlayer && game.singlePlayerRouteComponent) {
            navigation.navigate(game.singlePlayerRouteComponent, { players, isSinglePlayer, sessionKey: Date.now() });
        } else {
            navigation.navigate(game.routeComponent, { players, isSinglePlayer, sessionKey: Date.now() });
        }
    };

    const renderCategoryTab = (id, name, icon, color) => {
        const active = selectedCategory === id;
        const inactiveColor = isGlass ? COLORS.textMuted : '#777';
        return (
            <TouchableOpacity
                key={id}
                style={[
                    styles.categoryTab,
                    isGlass && styles.glassCategoryTab,
                    active && {
                        backgroundColor: isGlass ? 'rgba(56, 189, 248, 0.16)' : color + '33',
                        borderColor: color,
                    },
                ]}
                onPress={() => {
                    HapticService.selection();
                    setSelectedCategory(id);
                }}
            >
                <Ionicons name={icon} size={18} color={active ? color : inactiveColor} />
                <NeonText size={12} color={active ? color : inactiveColor} weight={active ? 'bold' : 'normal'}>
                    {name}
                </NeonText>
            </TouchableOpacity>
        );
    };

    const renderGameCard = (game) => {
        const badgeText = game.maxPlayers === 1 || (isSinglePlayer && game.singlePlayerRouteComponent)
            ? '1P vs AI'
            : `${game.minPlayers || 2}-${game.maxPlayers || 10}`;
        return (
            <GameGridCard
                key={game.id}
                game={game}
                badgeText={badgeText}
                cardWidth={cardWidth}
                onPress={() => handleSelectGame(game)}
                disabled={game.comingSoon}
                isFavorite={favorites.includes(game.id)}
                onToggleFavorite={toggleFavorite}
            />
        );
    };

    const handleBack = () => {
        const routes = navigation.getState?.()?.routes || [];
        if (typeof navigation.popTo === 'function' && routes.some((r) => r.name === 'LocalPartySetup')) {
            navigation.popTo('LocalPartySetup');
            return;
        }
        navigation.reset({ index: 0, routes: [{ name: 'Home' }] });
    };

    return (
        <NeonContainer showBackButton onBackPress={handleBack} scrollable>
            <View style={styles.header}>
                <NeonText size={SCREEN_WIDTH < 375 ? 26 : 32} weight="bold" glow>
                    {isSinglePlayer ? 'VS AI MODE' : 'CHOOSE GAME'}
                </NeonText>
                {isSinglePlayer
                    ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><NeonText size={14} color={COLORS.neonCyan}>1 player vs AI</NeonText><Ionicons name="hardware-chip-outline" size={16} color={COLORS.neonCyan} /></View>
                    : <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><NeonText size={14} color={COLORS.neonCyan}>{players.length} players ready</NeonText><Ionicons name="game-controller" size={16} color={COLORS.neonCyan} /></View>
                }
            </View>

            <GlassView material="control" radius={isGlass ? 16 : 12} style={[styles.searchContainer, isGlass && styles.glassSearchContainer]}>
                <Ionicons name="search" size={18} color={isGlass ? COLORS.textMuted : '#555'} style={{ marginRight: 10 }} />
                <TextInput
                    nativeID="local-game-search"
                    accessibilityLabel="Search local games"
                    style={styles.searchInput}
                    placeholder="Find a game..."
                    placeholderTextColor={isGlass ? COLORS.textMuted : '#555'}
                    value={searchQuery}
                    onChangeText={setSearchQuery}
                />
                {searchQuery.length > 0 && (
                    <TactilePressable
                        onPress={() => setSearchQuery('')}
                        scaleTo={0.85}
                        haptic="selection"
                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                        accessibilityLabel="Clear search"
                    >
                        <Ionicons name="close-circle" size={18} color={isGlass ? COLORS.textMuted : '#777'} />
                    </TactilePressable>
                )}
            </GlassView>

            <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={styles.categoryScroll}
                contentContainerStyle={{ paddingHorizontal: 20, gap: 10 }}
            >
                {renderCategoryTab('all', 'All', 'grid', COLORS.neonCyan)}
                {renderCategoryTab('favorites', 'Favorites', 'heart', COLORS.hotPink)}
                {renderCategoryTab('recent', 'Recent', 'time-outline', COLORS.limeGlow)}
                {Object.entries(getGameCategories(COLORS)).map(([id, cat]) =>
                    renderCategoryTab(id, cat.name, cat.icon, cat.color)
                )}
            </ScrollView>

            {filteredGames.length === 0 ? (
                <View style={styles.emptyState}>
                    <Ionicons
                        name={selectedCategory === 'favorites' ? 'heart-outline' : selectedCategory === 'recent' ? 'time-outline' : 'search-outline'}
                        size={32}
                        color={isGlass ? COLORS.textMuted : '#666'}
                    />
                    <NeonText size={14} color={isGlass ? COLORS.textMuted : '#888'} style={styles.emptyText}>
                        {selectedCategory === 'favorites'
                            ? 'Tap the heart on any game to save it here.'
                            : selectedCategory === 'recent'
                                ? 'Games you play will show up here.'
                                : 'No matching games found.'}
                    </NeonText>
                    {searchQuery.length > 0 && (
                        <TactilePressable
                            onPress={() => setSearchQuery('')}
                            scaleTo={0.94}
                            haptic="selection"
                            style={[styles.clearSearchBtn, { borderColor: COLORS.neonCyan }]}
                            accessibilityLabel="Clear search"
                        >
                            <NeonText size={12} weight="bold" color={COLORS.neonCyan}>
                                Clear Search
                            </NeonText>
                        </TactilePressable>
                    )}
                </View>
            ) : (
                <View style={styles.gameGrid}>
                    {filteredGames.map(renderGameCard)}
                </View>
            )}
            
            <View style={{ height: 120 }} />
        </NeonContainer >
    );
};

const getStyles = () => StyleSheet.create({
    searchContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: 'rgba(255,255,255,0.05)',
        borderRadius: 12,
        marginHorizontal: 20,
        paddingHorizontal: 15,
        height: 45,
        marginBottom: 20,
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.1)',
    },
    glassSearchContainer: {
        borderRadius: 16,
        marginHorizontal: 0,
    },
    searchInput: { flex: 1, color: '#fff', fontSize: 14, ...(Platform.OS === 'web' && { outlineStyle: 'none', position: 'relative', zIndex: 2 }) },
    header: {
        alignItems: 'center',
        marginBottom: 20,
        marginTop: 20,
    },
    categoryScroll: { maxHeight: 45, marginBottom: 20 },
    categoryTab: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 14,
        paddingVertical: 6,
        borderRadius: 20,
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.1)',
        gap: 6,
    },
    glassCategoryTab: {
        backgroundColor: 'rgba(20, 29, 52, 0.56)',
        borderColor: 'rgba(255,255,255,0.18)',
    },
    gameGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 12,
    },
    emptyState: {
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 48,
        paddingHorizontal: 24,
        gap: 10,
    },
    emptyText: {
        textAlign: 'center',
    },
    clearSearchBtn: {
        marginTop: 6,
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: 999,
        borderWidth: 1,
        backgroundColor: 'rgba(56, 189, 248, 0.1)',
    },
});

export default LocalGameSelectionScreen;
