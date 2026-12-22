import React, { useState } from 'react';
import { View, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import NeonContainer from '../components/NeonContainer';
import NeonText from '../components/NeonText';
import NeonButton from '../components/NeonButton';
import GlassView from '../components/GlassView';
import GameIcon from '../components/GameIcon';
import { useThemeVisuals } from '../context/ThemeContext';
import SoundService from '../services/SoundService';

const DraftDifficultyScreen = ({ route, navigation }) => {
    const { COLORS } = useThemeVisuals();
    const { players = [], isSinglePlayer = true } = route.params || {};
    const [selectedDifficulty, setSelectedDifficulty] = useState('medium');

    const difficulties = [
        {
            id: 'easy',
            name: 'Easy',
            description: 'Relaxed pace — learn 10x10 Flying King & backward capture tactics',
            icon: 'happy-outline',
            color: COLORS.limeGlow,
        },
        {
            id: 'medium',
            name: 'Medium',
            description: 'Street Player — sets double-jump traps and protects the back rank',
            icon: 'fitness-outline',
            color: COLORS.neonCyan,
        },
        {
            id: 'hard',
            name: 'Hard',
            description: 'Grandmaster Alpha-Beta — ruthless multi-jump combinations',
            icon: 'skull-outline',
            color: COLORS.hotPink,
        },
    ];

    const handleStart = () => {
        SoundService.playGameStart();
        navigation.navigate('DraftVsAI', {
            players,
            isSinglePlayer,
            difficulty: selectedDifficulty,
        });
    };

    return (
        <NeonContainer showBackButton scrollable>
            <View style={styles.header}>
                <View style={styles.iconFrame}>
                    <GameIcon gameId="draft" size={76} fallbackIcon="grid" />
                </View>
                <NeonText size={28} weight="bold" glow>
                    NIGERIAN DRAFT
                </NeonText>
                <NeonText size={12} color={COLORS.neonCyan} style={styles.subtitle}>
                    10×10 INTERNATIONAL DRAUGHTS • VS AI
                </NeonText>
            </View>

            <GlassView material="content" radius={14} style={styles.rulesCard}>
                <NeonText size={12} weight="bold" color="#FFD166" style={{ marginBottom: 4 }}>
                    AUTHENTIC 10×10 DRAFT RULES
                </NeonText>
                <NeonText size={12} color={COLORS.textMuted} style={{ lineHeight: 18 }}>
                    • 20 pieces each — men move forward, but can CAPTURE forward & backward!{'\n'}
                    • Flying Kings slide & capture across the entire diagonal.{'\n'}
                    • Captures are mandatory — when multiple jump paths exist, you must take the maximum capture!
                </NeonText>
            </GlassView>

            <View style={styles.cards}>
                {difficulties.map((diff) => {
                    const active = selectedDifficulty === diff.id;
                    return (
                        <TouchableOpacity
                            key={diff.id}
                            style={[
                                styles.card,
                                {
                                    borderColor: active ? diff.color : diff.color + '55',
                                    backgroundColor: active ? diff.color + '20' : 'rgba(255,255,255,0.04)',
                                },
                            ]}
                            onPress={() => {
                                SoundService.playButtonClick();
                                setSelectedDifficulty(diff.id);
                            }}
                            activeOpacity={0.82}
                        >
                            <Ionicons name={diff.icon} size={38} color={diff.color} style={{ marginBottom: 6 }} />
                            <NeonText size={21} weight="bold" color={diff.color} glow={active}>
                                {diff.name}
                            </NeonText>
                            <NeonText size={12} color={COLORS.textMuted} style={styles.desc}>
                                {diff.description}
                            </NeonText>
                            {active && (
                                <View style={[styles.badge, { backgroundColor: diff.color }]}>
                                    <NeonText size={10} weight="bold" color="#000">
                                        SELECTED ✓
                                    </NeonText>
                                </View>
                            )}
                        </TouchableOpacity>
                    );
                })}
            </View>

            <View style={{ paddingBottom: 24 }}>
                <NeonButton title="START MATCH" onPress={handleStart} style={{ width: '100%' }} />
            </View>
        </NeonContainer>
    );
};

const styles = StyleSheet.create({
    header: { alignItems: 'center', marginTop: 8, marginBottom: 16 },
    iconFrame: {
        marginBottom: 10,
        borderRadius: 18,
        overflow: 'hidden',
        borderWidth: 1.5,
        borderColor: 'rgba(0, 240, 255, 0.4)',
    },
    subtitle: { marginTop: 4, letterSpacing: 1 },
    rulesCard: {
        padding: 14,
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.12)',
        marginBottom: 18,
    },
    cards: { gap: 12, marginBottom: 20 },
    card: {
        borderRadius: 18,
        borderWidth: 2,
        paddingVertical: 16,
        paddingHorizontal: 18,
        alignItems: 'center',
        position: 'relative',
    },
    desc: { textAlign: 'center', marginTop: 4, lineHeight: 17 },
    badge: {
        position: 'absolute',
        top: 10,
        right: 10,
        paddingHorizontal: 9,
        paddingVertical: 3,
        borderRadius: 10,
    },
});

export default DraftDifficultyScreen;
