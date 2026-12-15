import React, { useState, useMemo } from 'react';
import { View, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import NeonContainer from '../components/NeonContainer';
import NeonText from '../components/NeonText';
import NeonButton from '../components/NeonButton';
import { useTheme } from '../context/ThemeContext';

const SEAT_COLORS = ['#FF007F', '#00FFFF', '#FFD700', '#39FF14'];
const SEAT_COLOR_NAMES = ['Pink', 'Cyan', 'Yellow', 'Green'];
const DEFAULT_P1_HOUSES = [0, 3]; // Pink (bottom-left) + Green (bottom-right) — side-by-side for face-to-face play

const normalizeP1Houses = (raw) => {
    if (Array.isArray(raw) && raw.length === 2) {
        const unique = [...new Set(raw.map(Number).filter(n => n >= 0 && n <= 3))];
        if (unique.length === 2) return unique;
    }
    return DEFAULT_P1_HOUSES;
};

/**
 * Builds the 4 corner seats for local / vs-AI Ludo.
 *
 * When 1 or 2 players choose `housesPerPlayer === 2` (1v1, 8 tokens to win):
 *   - Player 1 owns the 2 chosen houses in `p1Houses` (default [0, 3] Pink & Green, bottom side-by-side)
 *   - Player 2 (human in 2P local, or AI in solo) owns the remaining 2 houses (default [1, 2] Cyan & Yellow, top side-by-side)
 *
 * Otherwise (`housesPerPlayer === 1` or 3–4 local humans):
 *   - Each seat has its own independent owner (`seat-0` .. `seat-3`), filling any
 *     unoccupied corners with separate AI bots.
 */
export const buildLudoSeats = (
    incomingPlayers = [],
    isSinglePlayer = true,
    housesPerPlayer = 1,
    p1Houses = DEFAULT_P1_HOUSES
) => {
    const cleanPlayers = (incomingPlayers || []).slice(0, 4);
    const count = isSinglePlayer || cleanPlayers.length <= 1 ? 1 : cleanPlayers.length;

    if (count <= 2 && housesPerPlayer === 2) {
        const p1Set = new Set(normalizeP1Houses(p1Houses));
        const p1Name = cleanPlayers[0]?.name || (count === 1 ? 'You' : 'Player 1');
        const p2IsAI = count === 1;
        const p2Name = p2IsAI ? 'AI' : (cleanPlayers[1]?.name || 'Player 2');

        return [0, 1, 2, 3].map((idx) => {
            const isP1 = p1Set.has(idx);
            return {
                idx,
                name: isP1 ? p1Name : p2Name,
                color: SEAT_COLORS[idx],
                colorName: SEAT_COLOR_NAMES[idx],
                isAI: isP1 ? false : p2IsAI,
                ownerId: isP1 ? 'p1' : 'p2',
            };
        });
    }

    // 2 players (1 house each) get diagonally opposite seats (Pink & Yellow); 1/3/4 fill from Pink clockwise
    const humanSeatOrder = count === 2 ? [0, 2] : [0, 1, 2, 3].slice(0, count);
    const seatByIdx = new Array(4).fill(null);

    humanSeatOrder.forEach((seatIdx, pIdx) => {
        const name = cleanPlayers[pIdx]?.name || (count === 1 ? 'You' : `Player ${pIdx + 1}`);
        seatByIdx[seatIdx] = {
            idx: seatIdx,
            name,
            color: SEAT_COLORS[seatIdx],
            colorName: SEAT_COLOR_NAMES[seatIdx],
            isAI: false,
            ownerId: `seat-${seatIdx}`,
        };
    });

    let botNum = 1;
    for (let i = 0; i < 4; i++) {
        if (!seatByIdx[i]) {
            seatByIdx[i] = {
                idx: i,
                name: `AI ${SEAT_COLOR_NAMES[i]}`,
                shortName: `Bot ${botNum}`,
                color: SEAT_COLORS[i],
                colorName: SEAT_COLOR_NAMES[i],
                isAI: true,
                ownerId: `seat-${i}`,
            };
            botNum += 1;
        }
    }
    return seatByIdx;
};

const LudoDifficultyScreen = ({ route, navigation }) => {
    const { COLORS } = useTheme();
    const styles = useMemo(() => getStyles(COLORS), [COLORS]);
    const { players = [], isSinglePlayer = true } = route?.params || {};
    const [selectedDifficulty, setSelectedDifficulty] = useState('medium');
    const [housesPerPlayer, setHousesPerPlayer] = useState(2); // 2 = 1v1 (2 houses each), 1 = 4-way (1 house each)
    const [p1Houses, setP1Houses] = useState(DEFAULT_P1_HOUSES); // Default [0, 3]: Pink & Green side-by-side at bottom

    const isSoloVsAI = isSinglePlayer || (players || []).length <= 1;
    const isTwoHumans = !isSoloVsAI && (players || []).length === 2;
    const supportsTwoHouses = isSoloVsAI || isTwoHumans;
    const effectiveHouses = supportsTwoHouses ? housesPerPlayer : 1;

    const p1Name = players[0]?.name || (isSoloVsAI ? 'You' : 'Player 1');
    const p2Name = isSoloVsAI ? 'AI' : (players[1]?.name || 'Player 2');

    const seats = useMemo(
        () => buildLudoSeats(players, isSinglePlayer, effectiveHouses, p1Houses),
        [players, isSinglePlayer, effectiveHouses, p1Houses]
    );
    const aiCount = seats.filter(s => s.isAI).length;
    const humanCount = isSoloVsAI ? 1 : (isTwoHumans ? 2 : 4 - aiCount);

    const toggleP1House = (seatIdx) => {
        setP1Houses((prev) => {
            if (prev.includes(seatIdx)) return prev; // Keep exactly 2 houses selected for P1
            return [prev[1], seatIdx];
        });
    };

    const isSideBySide = p1Houses.includes(0) && p1Houses.includes(3);
    const isDiagonal = p1Houses.includes(0) && p1Houses.includes(2);

    const difficulties = [
        {
            id: 'easy',
            name: 'Easy',
            description: 'AI moves casually — great for beginners',
            icon: 'happy-outline',
            color: COLORS.limeGlow,
            depth: 1
        },
        {
            id: 'medium',
            name: 'Medium',
            description: 'Smart AI — prioritizes capturing tokens',
            icon: 'fitness-outline',
            color: COLORS.neonCyan,
            depth: 2
        },
        {
            id: 'hard',
            name: 'Hard',
            description: 'Expert AI — strategic blocks & aggressive plays',
            icon: 'skull-outline',
            color: COLORS.hotPink,
            depth: 3
        },
    ];

    const handleStart = () => {
        const diff = difficulties.find(d => d.id === selectedDifficulty);
        navigation.navigate('LudoVsAI', {
            players,
            isSinglePlayer: isSoloVsAI,
            housesPerPlayer: effectiveHouses,
            p1Houses,
            difficulty: diff.id,
            searchDepth: diff.depth,
        });
    };

    const subtitleText = aiCount === 0
        ? (effectiveHouses === 2
            ? `1v1 FACE-TO-FACE — ${p1Name} (2) vs ${p2Name} (2) · 8 Tokens to Win`
            : '4 PLAYERS PASS & PLAY — All 4 colors filled!')
        : isSoloVsAI
            ? (effectiveHouses === 2
                ? '1v1 CLASSIC — 2 Houses Each (8 Tokens to Win)'
                : '4-WAY BATTLE — 1 House vs 3 AI Opponents')
            : `${humanCount} PLAYER${humanCount > 1 ? 'S' : ''} + ${aiCount} AI BOT${aiCount > 1 ? 'S' : ''} — Pick bot skill`;

    // 2x2 visual layout matching actual board corners: top [Cyan=1, Yellow=2], bottom [Pink=0, Green=3]
    const CORNER_GRID_ROWS = [
        [1, 2],
        [0, 3],
    ];

    return (
        <NeonContainer showBackButton scrollable>
            <View style={styles.header}>
                <View style={styles.iconRow}>
                    <Ionicons name="dice-outline" size={44} color={COLORS.neonCyan} />
                </View>
                <NeonText size={32} weight="bold" glow>NEON LUDO</NeonText>
                <NeonText size={13} color={COLORS.neonCyan} style={styles.subtitle}>
                    {subtitleText}
                </NeonText>

                {/* Color Seat Assignment Preview */}
                <View style={styles.seatsPreviewRow}>
                    {seats.map(seat => (
                        <View
                            key={seat.idx}
                            style={[
                                styles.seatPill,
                                { borderColor: seat.color, backgroundColor: `${seat.color}18` }
                            ]}
                        >
                            <View style={[styles.seatDot, { backgroundColor: seat.color }]} />
                            <NeonText size={11} weight="bold" color={seat.color} numberOfLines={1}>
                                {seat.name} ({seat.colorName})
                            </NeonText>
                        </View>
                    ))}
                </View>
            </View>

            {/* 1 House vs 2 Houses selector (Solo VS AI and 2-Player Local Pass-and-Play) */}
            {supportsTwoHouses && (
                <View style={styles.modeSection}>
                    <NeonText size={12} weight="bold" color={COLORS.textMuted} style={styles.sectionLabel}>
                        HOUSES PER PLAYER
                    </NeonText>
                    <View style={styles.modeRow}>
                        <TouchableOpacity
                            style={[
                                styles.modeCard,
                                effectiveHouses === 2 && [styles.modeCardSelected, { borderColor: COLORS.neonCyan, backgroundColor: `${COLORS.neonCyan}18` }],
                            ]}
                            onPress={() => setHousesPerPlayer(2)}
                            activeOpacity={0.8}
                        >
                            <View style={styles.modeDots}>
                                <View style={[styles.modeDot, { backgroundColor: SEAT_COLORS[p1Houses[0]] }]} />
                                <View style={[styles.modeDot, { backgroundColor: SEAT_COLORS[p1Houses[1]] }]} />
                            </View>
                            <NeonText size={16} weight="bold" color={effectiveHouses === 2 ? COLORS.neonCyan : COLORS.white}>
                                2 Houses (1v1)
                            </NeonText>
                            <NeonText size={11} color={COLORS.textMuted} style={styles.modeDesc}>
                                {isSoloVsAI ? 'You (2) vs 1 AI (2)' : `${p1Name} (2) vs ${p2Name} (2)`}
                            </NeonText>
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={[
                                styles.modeCard,
                                effectiveHouses === 1 && [styles.modeCardSelected, { borderColor: COLORS.limeGlow, backgroundColor: `${COLORS.limeGlow}18` }],
                            ]}
                            onPress={() => setHousesPerPlayer(1)}
                            activeOpacity={0.8}
                        >
                            <View style={styles.modeDots}>
                                <View style={[styles.modeDot, { backgroundColor: SEAT_COLORS[0] }]} />
                            </View>
                            <NeonText size={16} weight="bold" color={effectiveHouses === 1 ? COLORS.limeGlow : COLORS.white}>
                                1 House (4-Way)
                            </NeonText>
                            <NeonText size={11} color={COLORS.textMuted} style={styles.modeDesc}>
                                {isSoloVsAI ? 'You (1) vs 3 AIs' : `${p1Name} + ${p2Name} + 2 AIs`}
                            </NeonText>
                        </TouchableOpacity>
                    </View>

                    {/* Interactive 2-House Corner Picker */}
                    {effectiveHouses === 2 && (
                        <View style={styles.housePickerCard}>
                            <NeonText size={11} weight="bold" color={COLORS.textMuted} style={styles.sectionLabel}>
                                {`TAP 2 HOUSES FOR ${p1Name.toUpperCase()} (OTHER 2 GO TO ${p2Name.toUpperCase()})`}
                            </NeonText>

                            <View style={styles.presetRow}>
                                <TouchableOpacity
                                    style={[
                                        styles.presetPill,
                                        isSideBySide && { borderColor: COLORS.neonCyan, backgroundColor: `${COLORS.neonCyan}20` },
                                    ]}
                                    onPress={() => setP1Houses([0, 3])}
                                    activeOpacity={0.8}
                                >
                                    <NeonText size={11} weight="bold" color={isSideBySide ? COLORS.neonCyan : COLORS.textMuted}>
                                        Side-by-Side (Face-to-Face)
                                    </NeonText>
                                </TouchableOpacity>
                                <TouchableOpacity
                                    style={[
                                        styles.presetPill,
                                        isDiagonal && { borderColor: COLORS.neonCyan, backgroundColor: `${COLORS.neonCyan}20` },
                                    ]}
                                    onPress={() => setP1Houses([0, 2])}
                                    activeOpacity={0.8}
                                >
                                    <NeonText size={11} weight="bold" color={isDiagonal ? COLORS.neonCyan : COLORS.textMuted}>
                                        Diagonal (Classic)
                                    </NeonText>
                                </TouchableOpacity>
                            </View>

                            <View style={styles.miniBoard}>
                                {CORNER_GRID_ROWS.map((rowSeats, rIdx) => (
                                    <View key={rIdx} style={styles.miniBoardRow}>
                                        {rowSeats.map((sIdx) => {
                                            const ownedByP1 = p1Houses.includes(sIdx);
                                            const c = SEAT_COLORS[sIdx];
                                            return (
                                                <TouchableOpacity
                                                    key={sIdx}
                                                    style={[
                                                        styles.miniCornerBtn,
                                                        {
                                                            borderColor: ownedByP1 ? c : `${c}44`,
                                                            backgroundColor: ownedByP1 ? `${c}26` : 'rgba(255,255,255,0.03)',
                                                        },
                                                    ]}
                                                    onPress={() => toggleP1House(sIdx)}
                                                    activeOpacity={0.8}
                                                >
                                                    <View style={styles.miniCornerTop}>
                                                        <View style={[styles.seatDot, { backgroundColor: c }]} />
                                                        <NeonText size={12} weight="bold" color={c}>
                                                            {SEAT_COLOR_NAMES[sIdx]}
                                                        </NeonText>
                                                        {ownedByP1 && (
                                                            <Ionicons name="checkmark-circle" size={14} color={c} style={{ marginLeft: 'auto' }} />
                                                        )}
                                                    </View>
                                                    <NeonText
                                                        size={11}
                                                        weight={ownedByP1 ? 'bold' : 'normal'}
                                                        color={ownedByP1 ? COLORS.white : COLORS.textMuted}
                                                        numberOfLines={1}
                                                    >
                                                        {ownedByP1 ? p1Name : p2Name}
                                                    </NeonText>
                                                </TouchableOpacity>
                                            );
                                        })}
                                    </View>
                                ))}
                            </View>
                        </View>
                    )}
                </View>
            )}

            {aiCount > 0 ? (
                <View style={styles.cardsContainer}>
                    {difficulties.map(diff => (
                        <TouchableOpacity
                            key={diff.id}
                            style={[
                                styles.card,
                                { borderColor: diff.color },
                                selectedDifficulty === diff.id && [styles.selectedCard, { backgroundColor: diff.color + '22' }],
                            ]}
                            onPress={() => setSelectedDifficulty(diff.id)}
                            activeOpacity={0.8}
                        >
                            <Ionicons
                                name={diff.icon}
                                size={44}
                                color={diff.color}
                                style={{ marginBottom: 8 }}
                            />
                            <NeonText size={22} weight="bold" color={diff.color} glow={selectedDifficulty === diff.id}>
                                {diff.name}
                            </NeonText>
                            <NeonText size={13} color={COLORS.textMuted} style={styles.desc}>
                                {diff.description}
                            </NeonText>
                            {selectedDifficulty === diff.id && (
                                <View style={[styles.badge, { backgroundColor: diff.color }]}>
                                    <NeonText size={11} color="#000" weight="bold">SELECTED</NeonText>
                                </View>
                            )}
                        </TouchableOpacity>
                    ))}
                </View>
            ) : (
                <View style={styles.allHumansBanner}>
                    <Ionicons name="people" size={40} color={COLORS.limeGlow} style={{ marginBottom: 8 }} />
                    <NeonText size={17} weight="bold" color={COLORS.limeGlow} glow>
                        {effectiveHouses === 2 ? '1v1 FACE-TO-FACE LOCAL MATCH' : 'FULL 4-PLAYER LOCAL MATCH'}
                    </NeonText>
                    <NeonText size={12} color={COLORS.textMuted} style={styles.desc}>
                        {effectiveHouses === 2
                            ? 'Place the phone flat between both players — each player rolls from their own edge!'
                            : 'Each player controls their assigned color corner. Pass the device clockwise each turn!'}
                    </NeonText>
                </View>
            )}

            <View style={styles.footer}>
                <NeonButton title="START GAME" onPress={handleStart} style={{ width: '100%' }} />
            </View>
        </NeonContainer>
    );
};

const getStyles = (COLORS) => StyleSheet.create({
    header: {
        alignItems: 'center',
        marginBottom: 18,
        marginTop: 6,
    },
    iconRow: {
        marginBottom: 6,
    },
    subtitle: {
        marginTop: 8,
        textAlign: 'center',
    },
    seatsPreviewRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'center',
        gap: 8,
        marginTop: 12,
    },
    seatPill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 12,
        borderWidth: 1,
        maxWidth: 165,
    },
    seatDot: {
        width: 8,
        height: 8,
        borderRadius: 4,
    },
    modeSection: {
        marginBottom: 18,
    },
    sectionLabel: {
        letterSpacing: 1.5,
        marginBottom: 8,
        textAlign: 'center',
    },
    modeRow: {
        flexDirection: 'row',
        gap: 12,
    },
    modeCard: {
        flex: 1,
        backgroundColor: 'rgba(255,255,255,0.04)',
        borderRadius: 16,
        borderWidth: 1.5,
        borderColor: 'rgba(255,255,255,0.16)',
        paddingVertical: 14,
        paddingHorizontal: 10,
        alignItems: 'center',
    },
    modeCardSelected: {
        borderWidth: 2.5,
    },
    modeDots: {
        flexDirection: 'row',
        gap: 6,
        marginBottom: 8,
    },
    modeDot: {
        width: 12,
        height: 12,
        borderRadius: 6,
    },
    modeDesc: {
        marginTop: 4,
        textAlign: 'center',
    },
    housePickerCard: {
        marginTop: 12,
        backgroundColor: 'rgba(255,255,255,0.03)',
        borderRadius: 16,
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.12)',
        padding: 12,
    },
    presetRow: {
        flexDirection: 'row',
        justifyContent: 'center',
        gap: 8,
        marginBottom: 10,
    },
    presetPill: {
        paddingHorizontal: 11,
        paddingVertical: 6,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.16)',
        backgroundColor: 'rgba(255,255,255,0.04)',
    },
    miniBoard: {
        gap: 8,
    },
    miniBoardRow: {
        flexDirection: 'row',
        gap: 8,
    },
    miniCornerBtn: {
        flex: 1,
        borderRadius: 12,
        borderWidth: 1.5,
        paddingVertical: 10,
        paddingHorizontal: 10,
        gap: 4,
    },
    miniCornerTop: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    cardsContainer: {
        gap: 12,
        marginBottom: 20,
    },
    allHumansBanner: {
        backgroundColor: 'rgba(57, 255, 20, 0.06)',
        borderRadius: 18,
        borderWidth: 2,
        borderColor: COLORS.limeGlow,
        padding: 24,
        alignItems: 'center',
        marginBottom: 24,
    },
    card: {
        backgroundColor: 'rgba(255,255,255,0.04)',
        borderRadius: 18,
        borderWidth: 2,
        padding: 18,
        alignItems: 'center',
        position: 'relative',
    },
    selectedCard: {
        borderWidth: 3,
    },
    desc: {
        textAlign: 'center',
        marginTop: 4,
        lineHeight: 18,
    },
    badge: {
        position: 'absolute',
        top: 10,
        right: 10,
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 12,
    },
    footer: {
        paddingBottom: 24,
    },
});

export default LudoDifficultyScreen;
