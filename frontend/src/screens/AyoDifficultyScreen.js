import React, { useState, useMemo } from 'react';
import { View, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import NeonContainer from '../components/NeonContainer';
import NeonText from '../components/NeonText';
import NeonButton from '../components/NeonButton';
import GlassView from '../components/GlassView';
import GameIcon from '../components/GameIcon';
import { useThemeVisuals } from '../context/ThemeContext';
import SoundService from '../services/SoundService';

const AyoDifficultyScreen = ({ route, navigation }) => {
    const { COLORS, isLiquidGlass } = useThemeVisuals();
    const styles = useMemo(() => getStyles(COLORS, isLiquidGlass), [COLORS, isLiquidGlass]);
    const { players = [], isSinglePlayer = true } = route.params || {};
    const [selectedDifficulty, setSelectedDifficulty] = useState('medium');

    const difficulties = [
        {
            id: 'easy',
            name: 'Easy',
            description: 'Casual play — great for learning Ayo & Oware sowing patterns',
            icon: 'happy-outline',
            color: COLORS.limeGlow,
        },
        {
            id: 'medium',
            name: 'Medium',
            description: 'Tactical AI — hunts 2s & 3s chains and defends weak pits',
            icon: 'fitness-outline',
            color: COLORS.neonCyan,
        },
        {
            id: 'hard',
            name: 'Hard',
            description: 'Grandmaster Minimax — 6-ply lookahead for true Ayo masters',
            icon: 'skull-outline',
            color: COLORS.hotPink,
        },
    ];

    const handleStart = () => {
        SoundService.playGameStart();
        navigation.navigate('AyoVsAI', {
            players,
            isSinglePlayer,
            difficulty: selectedDifficulty,
        });
    };

    return (
        <NeonContainer showBackButton scrollable>
            <View style={styles.header}>
                <View style={styles.artworkWrap}>
                    <GameIcon gameId="ayo" size={74} fallbackIcon="apps" color="#FFD166" />
                </View>
                <NeonText size={30} weight="bold" glow>
                    AYO / OWARE
                </NeonText>
                <NeonText size={13} color={COLORS.neonCyan} style={styles.subtitle}>
                    CLASSIC AFRICAN MANCALA — CHOOSE DIFFICULTY
                </NeonText>
            </View>

            <GlassView style={styles.rulesBox} intensity="subtle" borderRadius={14}>
                <NeonText size={12} color={COLORS.white} weight="bold" style={{ marginBottom: 4 }}>
                    ABAPA RULES AT A GLANCE
                </NeonText>
                <NeonText size={12} color={COLORS.textMuted} style={{ lineHeight: 18 }}>
                    • Tap any pit on your side to sow seeds counter-clockwise.{'\n'}
                    • Land your last seed on an opponent pit making 2 or 3 to capture backwards chains!{'\n'}
                    • First to capture 25 seeds wins (must feed opponent if empty).
                </NeonText>
            </GlassView>

            <View style={styles.cardsContainer}>
                {difficulties.map((diff) => {
                    const isSelected = selectedDifficulty === diff.id;
                    return (
                        <TouchableOpacity
                            key={diff.id}
                            style={[
                                styles.card,
                                { borderColor: isSelected ? diff.color : diff.color + '55' },
                                isSelected && [styles.selectedCard, { backgroundColor: diff.color + '20' }],
                            ]}
                            onPress={() => {
                                SoundService.playButtonClick();
                                setSelectedDifficulty(diff.id);
                            }}
                            activeOpacity={0.82}
                        >
                            <Ionicons name={diff.icon} size={42} color={diff.color} style={{ marginBottom: 8 }} />
                            <NeonText size={22} weight="bold" color={diff.color} glow={isSelected}>
                                {diff.name}
                            </NeonText>
                            <NeonText size={12} color={COLORS.textMuted} style={styles.desc}>
                                {diff.description}
                            </NeonText>
                            {isSelected && (
                                <View style={[styles.badge, { backgroundColor: diff.color }]}>
                                    <NeonText size={10} color="#000" weight="bold">
                                        SELECTED ✓
                                    </NeonText>
                                </View>
                            )}
                        </TouchableOpacity>
                    );
                })}
            </View>

            <View style={styles.footer}>
                <NeonButton title="START MATCH" onPress={handleStart} style={{ width: '100%' }} />
            </View>
        </NeonContainer>
    );
};

const getStyles = (COLORS, isLiquidGlass) =>
    StyleSheet.create({
        header: { alignItems: 'center', marginBottom: 16, marginTop: 8 },
        artworkWrap: {
            marginBottom: 10,
            borderRadius: 18,
            overflow: 'hidden',
            borderWidth: 1.5,
            borderColor: 'rgba(255, 209, 102, 0.45)',
        },
        subtitle: { marginTop: 6, textAlign: 'center', letterSpacing: 1 },
        rulesBox: {
            padding: 14,
            marginBottom: 18,
            borderWidth: 1,
            borderColor: 'rgba(255,255,255,0.1)',
        },
        cardsContainer: { gap: 14, marginBottom: 22 },
        card: {
            backgroundColor: isLiquidGlass ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.04)',
            borderRadius: 18,
            borderWidth: 1.8,
            paddingVertical: 18,
            paddingHorizontal: 20,
            alignItems: 'center',
            position: 'relative',
        },
        selectedCard: { borderWidth: 2.5 },
        desc: { textAlign: 'center', marginTop: 5, lineHeight: 17 },
        badge: {
            position: 'absolute',
            top: 12,
            right: 12,
            paddingHorizontal: 9,
            paddingVertical: 3,
            borderRadius: 10,
        },
        footer: { paddingBottom: 24 },
    });

export default AyoDifficultyScreen;
