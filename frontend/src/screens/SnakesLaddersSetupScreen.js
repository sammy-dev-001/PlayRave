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
import { PLAYER_COLORS, COLOR_NAMES } from '../utils/snakesLaddersRules';

const SnakesLaddersSetupScreen = ({ route, navigation }) => {
    const { COLORS } = useThemeVisuals();
    const { players = [], isSinglePlayer = true } = route.params || {};
    const [aiCount, setAiCount] = useState(1);
    const [fillBots, setFillBots] = useState(false);

    const humanPlayers = useMemo(() => {
        if (isSinglePlayer) {
            return [{ name: players[0]?.name || 'You', isAI: false }];
        }
        return players.slice(0, 4).map((p, idx) => ({
            name: p.name || `Player ${idx + 1}`,
            isAI: false,
        }));
    }, [isSinglePlayer, players]);

    const roster = useMemo(() => {
        const list = [...humanPlayers];
        if (isSinglePlayer) {
            for (let i = 0; i < aiCount && list.length < 4; i++) {
                list.push({ name: `Bot ${i + 1}`, isAI: true });
            }
        } else if (fillBots) {
            let botNum = 1;
            while (list.length < 4) {
                list.push({ name: `Bot ${botNum++}`, isAI: true });
            }
        }
        return list.map((entry, idx) => ({
            ...entry,
            userId: entry.isAI ? `bot_${idx}` : `human_${idx}`,
            seatIdx: idx,
            color: PLAYER_COLORS[idx],
            colorName: COLOR_NAMES[idx],
        }));
    }, [aiCount, fillBots, humanPlayers, isSinglePlayer]);

    const handleStart = () => {
        SoundService.playGameStart();
        navigation.navigate('SnakesLadders', {
            players,
            isSinglePlayer,
            roster,
        });
    };

    return (
        <NeonContainer showBackButton scrollable>
            <View style={styles.header}>
                <View style={styles.iconFrame}>
                    <GameIcon gameId="snakes-ladders" size={76} fallbackIcon="trending-up" />
                </View>
                <NeonText size={28} weight="bold" glow>
                    SNAKES & LADDERS
                </NeonText>
                <NeonText size={12} color={COLORS.neonCyan} style={styles.subtitle}>
                    {isSinglePlayer ? 'SOLO VS AI BOTS' : `${humanPlayers.length}-PLAYER LOCAL RACE`}
                </NeonText>
            </View>

            <GlassView material="content" radius={16} style={styles.rulesCard}>
                <NeonText size={12} weight="bold" color={COLORS.limeGlow} style={{ marginBottom: 4 }}>
                    NEON RACE RULES
                </NeonText>
                <NeonText size={12} color={COLORS.textMuted} style={{ lineHeight: 18 }}>
                    • Roll 1–6 to race from 1 to 100. Rolling a 6 gives a bonus roll!{'\n'}
                    • Land at the base of a laser ladder to rocket upward.{'\n'}
                    • Land on a plasma snake’s head and slither down — overshooting 100 bounces back!
                </NeonText>
            </GlassView>

            {isSinglePlayer ? (
                <View style={styles.section}>
                    <NeonText size={13} weight="bold" color={COLORS.white} style={styles.sectionTitle}>
                        NUMBER OF AI OPPONENTS
                    </NeonText>
                    <View style={styles.pillRow}>
                        {[1, 2, 3].map((n) => {
                            const active = aiCount === n;
                            return (
                                <TouchableOpacity
                                    key={n}
                                    style={[
                                        styles.countPill,
                                        {
                                            borderColor: active ? COLORS.neonCyan : 'rgba(255,255,255,0.16)',
                                            backgroundColor: active ? COLORS.neonCyan + '22' : 'rgba(255,255,255,0.04)',
                                        },
                                    ]}
                                    onPress={() => {
                                        SoundService.playButtonClick();
                                        setAiCount(n);
                                    }}
                                    activeOpacity={0.8}
                                >
                                    <NeonText size={18} weight="bold" color={active ? COLORS.neonCyan : COLORS.white}>
                                        {n} {n === 1 ? 'Bot' : 'Bots'}
                                    </NeonText>
                                    <NeonText size={11} color={COLORS.textMuted}>
                                        {n + 1}-Way Race
                                    </NeonText>
                                </TouchableOpacity>
                            );
                        })}
                    </View>
                </View>
            ) : (
                humanPlayers.length < 4 && (
                    <TouchableOpacity
                        style={[
                            styles.toggleCard,
                            {
                                borderColor: fillBots ? COLORS.neonCyan : 'rgba(255,255,255,0.16)',
                                backgroundColor: fillBots ? COLORS.neonCyan + '18' : 'rgba(255,255,255,0.04)',
                            },
                        ]}
                        onPress={() => {
                            SoundService.playButtonClick();
                            setFillBots((v) => !v);
                        }}
                        activeOpacity={0.8}
                    >
                        <View style={{ flex: 1 }}>
                            <NeonText size={14} weight="bold" color={COLORS.white}>
                                Fill Empty Seats with AI Bots
                            </NeonText>
                            <NeonText size={11} color={COLORS.textMuted}>
                                Adds {4 - humanPlayers.length} AI bot{4 - humanPlayers.length > 1 ? 's' : ''} for a full 4-player race
                            </NeonText>
                        </View>
                        <Ionicons
                            name={fillBots ? 'checkbox' : 'square-outline'}
                            size={24}
                            color={fillBots ? COLORS.neonCyan : COLORS.textMuted}
                        />
                    </TouchableOpacity>
                )
            )}

            <View style={styles.section}>
                <NeonText size={13} weight="bold" color={COLORS.white} style={styles.sectionTitle}>
                    STARTING LINEUP
                </NeonText>
                <View style={styles.rosterGrid}>
                    {roster.map((p) => (
                        <GlassView
                            key={p.userId}
                            material="control"
                            radius={14}
                            style={[styles.rosterChip, { borderColor: p.color + '88' }]}
                        >
                            <View style={[styles.dot, { backgroundColor: p.color }]} />
                            <View style={{ flex: 1 }}>
                                <NeonText size={13} weight="bold" color={COLORS.white} numberOfLines={1}>
                                    {p.name}
                                </NeonText>
                                <NeonText size={10} color={p.color}>
                                    {p.colorName} {p.isAI ? '• AI' : '• Human'}
                                </NeonText>
                            </View>
                        </GlassView>
                    ))}
                </View>
            </View>

            <View style={{ paddingBottom: 24, marginTop: 8 }}>
                <NeonButton title="START RACE" onPress={handleStart} style={{ width: '100%' }} />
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
    section: { marginBottom: 18 },
    sectionTitle: { marginBottom: 10, letterSpacing: 1 },
    pillRow: { flexDirection: 'row', gap: 10 },
    countPill: {
        flex: 1,
        paddingVertical: 14,
        borderRadius: 14,
        borderWidth: 1.8,
        alignItems: 'center',
    },
    toggleCard: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: 14,
        borderRadius: 14,
        borderWidth: 1.5,
        marginBottom: 18,
        gap: 12,
    },
    rosterGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 10,
    },
    rosterChip: {
        width: '48%',
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        paddingHorizontal: 12,
        paddingVertical: 10,
        borderWidth: 1.5,
    },
    dot: {
        width: 12,
        height: 12,
        borderRadius: 6,
    },
});

export default SnakesLaddersSetupScreen;
