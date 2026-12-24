import React, { useState, useMemo } from 'react';
import { View, StyleSheet, ScrollView, TouchableOpacity, Platform, TextInput, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import NeonContainer from '../components/NeonContainer';
import NeonText from '../components/NeonText';
import GameGridCard from '../components/GameGridCard';
import GlassView from '../components/GlassView';
import SocketService from '../services/socket';
import HapticService from '../services/HapticService';
import { TactilePressable } from '../components/MotionPrimitives';
import { useThemeVisuals } from '../context/ThemeContext';
import { OnlineGamesRegistry } from '../data/GameRegistry';
import SmartGameRecommendations from '../components/SmartRecommendations';
import { useGamePreferences } from '../utils/gamePreferences';

const getGameCategories = (COLORS) => ({
    party: { name: 'Party', icon: 'ribbon', color: COLORS.hotPink },
    competitive: { name: 'Versus', icon: 'trophy', color: COLORS.neonCyan },
    trivia: { name: 'Knowledge', icon: 'bulb', color: COLORS.limeGlow },
    speed: { name: 'Speed', icon: 'flash', color: COLORS.electricPurple },
});

const GameSelectionScreen = ({ route, navigation }) => {
    const { room, playerName } = route.params;
    const { COLORS, theme } = useThemeVisuals();
    const isGlass = Boolean(theme?.isGlass);
    const { width: SCREEN_WIDTH } = useWindowDimensions();
    const isDesktop = SCREEN_WIDTH > 768;
    const containerPadding = SCREEN_WIDTH < 375 ? 12 : SCREEN_WIDTH >= 768 ? 32 : 20;
    const columns = isDesktop ? 4 : 2;
    const cardGap = 12;
    const cardWidth = Math.floor((SCREEN_WIDTH - containerPadding * 2 - cardGap * (columns - 1)) / columns);
    const [selectedCategory, setSelectedCategory] = useState('all');
    const [searchQuery, setSearchQuery] = useState('');
    const [waitingForNavigation, setWaitingForNavigation] = useState(false);
    const { favorites, recentGames, toggleFavorite, recordPlayed } = useGamePreferences();

    const filteredGames = useMemo(() => {
        let available = OnlineGamesRegistry;

        if (selectedCategory === 'favorites') {
            available = available.filter(game => favorites.includes(game.id));
        } else if (selectedCategory === 'recent') {
            available = available
                .filter(game => recentGames.includes(game.id))
                .sort((a, b) => recentGames.indexOf(a.id) - recentGames.indexOf(b.id));
        } else if (selectedCategory !== 'all') {
            available = available.filter(game => game.category === selectedCategory);
        }

        return available.filter(game => {
            const matchesSearch = game.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                game.description.toLowerCase().includes(searchQuery.toLowerCase());
            return matchesSearch;
        });
    }, [selectedCategory, searchQuery, favorites, recentGames]);

    const handleGameSelect = (game) => {
        if (waitingForNavigation) return;
        recordPlayed(game.id);

        setWaitingForNavigation(true);
        setTimeout(() => setWaitingForNavigation(false), 2000);

        if (game.isHub) {
            navigation.navigate(game.routeComponent, { room, playerName, isHost: true });
        } else {
            SocketService.emit('game-selected', { roomId: room.id, gameType: game.id });
            navigation.navigate(game.routeComponent, { room: { ...room, gameType: game.id }, playerName });
        }
    };

    const renderGameCard = (game) => (
        <GameGridCard
            key={game.id}
            game={game}
            badgeText={`${game.minPlayers}-${game.maxPlayers}`}
            cardWidth={cardWidth}
            onPress={() => handleGameSelect(game)}
            disabled={waitingForNavigation}
            isFavorite={favorites.includes(game.id)}
            onToggleFavorite={toggleFavorite}
        />
    );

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
                        borderColor: isGlass ? color : color,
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

    return (
        <NeonContainer showBackButton scrollable>
            <View style={styles.header}>
                <NeonText size={32} weight="bold" glow variant="display">GAME ARCADE</NeonText>
                <NeonText size={14} color={isGlass ? COLORS.textMuted : '#777'}>Experience the rave</NeonText>
            </View>

            <GlassView material="control" radius={isGlass ? 16 : 12} style={[styles.searchContainer, isGlass && styles.glassSearchContainer]}>
                <Ionicons name="search" size={18} color={isGlass ? COLORS.textMuted : '#555'} style={{ marginRight: 10 }} />
                <TextInput
                    nativeID="online-game-search"
                    accessibilityLabel="Search online games"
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

            <SmartGameRecommendations
                playerCount={Math.max(2, room?.players ? Object.keys(room.players).length : 2)}
                onSelectGame={(gameId) => {
                    const gameObj = OnlineGamesRegistry.find(g => g.id === gameId);
                    if (gameObj) handleGameSelect(gameObj);
                }}
            />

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
        </NeonContainer>
    );
};

const styles = StyleSheet.create({
    header: { marginTop: 20, marginBottom: 20, paddingHorizontal: 20 },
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

export default GameSelectionScreen;
