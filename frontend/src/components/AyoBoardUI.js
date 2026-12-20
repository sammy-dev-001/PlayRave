import React, { useMemo } from 'react';
import { View, StyleSheet, TouchableOpacity, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import NeonText from './NeonText';
import GlassView from './GlassView';
import { useThemeVisuals } from '../context/ThemeContext';
import { P1, P2, WIN_THRESHOLD } from '../utils/ayoRules';

// Deterministic normalized (x, y) seed positions inside a circular pit (0..1 space)
const SEED_SLOTS = [
    { x: 0.50, y: 0.50 },
    { x: 0.32, y: 0.36 },
    { x: 0.68, y: 0.36 },
    { x: 0.32, y: 0.65 },
    { x: 0.68, y: 0.65 },
    { x: 0.50, y: 0.25 },
    { x: 0.50, y: 0.76 },
    { x: 0.22, y: 0.50 },
    { x: 0.78, y: 0.50 },
    { x: 0.38, y: 0.48 },
    { x: 0.62, y: 0.48 },
    { x: 0.50, y: 0.38 },
];

const PitSeeds = ({ count, pitSize, seedColor, highlightColor }) => {
    const visibleCount = Math.min(count, SEED_SLOTS.length);
    const seedDiameter = Math.max(7, Math.floor(pitSize * 0.19));

    if (visibleCount === 0) return null;

    return (
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
            {Array.from({ length: visibleCount }, (_, idx) => {
                const slot = SEED_SLOTS[idx];
                const left = slot.x * pitSize - seedDiameter / 2;
                const top = slot.y * pitSize - seedDiameter / 2;
                return (
                    <View
                        key={idx}
                        style={{
                            position: 'absolute',
                            left,
                            top,
                            width: seedDiameter,
                            height: seedDiameter,
                            borderRadius: seedDiameter / 2,
                            backgroundColor: seedColor,
                            borderWidth: 1,
                            borderColor: highlightColor,
                            shadowColor: highlightColor,
                            shadowOffset: { width: 0, height: 1 },
                            shadowOpacity: 0.55,
                            shadowRadius: 2,
                            elevation: 2,
                        }}
                    />
                );
            })}
        </View>
    );
};

const TreasuryCard = ({
    name,
    captured,
    sideSeeds,
    isActive,
    accentColor,
    isLiquidGlass,
    COLORS,
    label,
}) => {
    const progress = Math.min(100, Math.round((captured / WIN_THRESHOLD) * 100));

    return (
        <GlassView
            style={[
                styles.treasuryCard,
                {
                    borderColor: isActive ? accentColor : 'rgba(255,255,255,0.12)',
                    backgroundColor: isLiquidGlass
                        ? isActive
                            ? 'rgba(255,255,255,0.12)'
                            : 'rgba(255,255,255,0.05)'
                        : isActive
                            ? accentColor + '16'
                            : 'rgba(255,255,255,0.04)',
                },
            ]}
            intensity={isActive ? 'medium' : 'subtle'}
            borderRadius={16}
        >
            <View style={styles.treasuryTopRow}>
                <View style={styles.treasuryIdentity}>
                    <View
                        style={[
                            styles.turnDot,
                            {
                                backgroundColor: isActive ? accentColor : 'rgba(255,255,255,0.22)',
                                shadowColor: accentColor,
                                shadowOpacity: isActive ? 0.9 : 0,
                                shadowRadius: 6,
                            },
                        ]}
                    />
                    <View style={{ flexShrink: 1 }}>
                        <NeonText
                            size={14}
                            weight="bold"
                            color={isActive ? accentColor : COLORS.white}
                            numberOfLines={1}
                        >
                            {name}
                        </NeonText>
                        <NeonText size={10} color={COLORS.textMuted}>
                            {label} • {sideSeeds} on board
                        </NeonText>
                    </View>
                </View>

                <View style={styles.scoreBadgeWrap}>
                    <NeonText size={22} weight="bold" color={accentColor} glow={isActive}>
                        {captured}
                    </NeonText>
                    <NeonText size={11} color={COLORS.textMuted} style={{ marginLeft: 3 }}>
                        /{WIN_THRESHOLD}
                    </NeonText>
                </View>
            </View>

            <View style={styles.progressTrack}>
                <View
                    style={[
                        styles.progressFill,
                        { width: `${progress}%`, backgroundColor: accentColor },
                    ]}
                />
            </View>
        </GlassView>
    );
};

/**
 * Shared Ayo / Oware Carved Board Component.
 * Works across Local 1P vs AI, Local 2P Pass-and-Play, and Online 1v1 / Tournament.
 */
const AyoBoardUI = ({
    pits,
    stores,
    turn,
    perspective = P1, // 'p1' puts pits 0..5 on bottom; 'p2' flips board so 6..11 are on bottom
    p1Name = 'Player 1',
    p2Name = 'Player 2',
    legalMoves = [],
    canInteractBottom = false,
    canInteractTop = false,
    activeSowPit = null,
    capturedPits = [],
    statusBanner = null,
    mustFeed = false,
    onPitPress,
}) => {
    const { COLORS, isLiquidGlass } = useThemeVisuals();
    const { width: screenWidth } = useWindowDimensions();

    const boardMaxWidth = Math.min(screenWidth - 28, 560);
    const pitSize = Math.max(40, Math.min(72, Math.floor((boardMaxWidth - 36 - 5 * 8) / 6)));

    const bottomPlayer = perspective;
    const topPlayer = perspective === P1 ? P2 : P1;

    // Counter-clockwise layout:
    // Bottom row sows left -> right; Top row sows right -> left.
    const bottomIndices = useMemo(
        () => (bottomPlayer === P1 ? [0, 1, 2, 3, 4, 5] : [6, 7, 8, 9, 10, 11]),
        [bottomPlayer]
    );
    const topIndices = useMemo(
        () => (bottomPlayer === P1 ? [11, 10, 9, 8, 7, 6] : [5, 4, 3, 2, 1, 0]),
        [bottomPlayer]
    );

    const p1Color = COLORS.neonCyan || '#00F0FF';
    const p2Color = COLORS.hotPink || '#FF2E93';
    const bottomColor = bottomPlayer === P1 ? p1Color : p2Color;
    const topColor = topPlayer === P1 ? p1Color : p2Color;
    const bottomName = bottomPlayer === P1 ? p1Name : p2Name;
    const topName = topPlayer === P1 ? p1Name : p2Name;

    const bottomSideSeeds = bottomIndices.reduce((acc, i) => acc + (pits[i] || 0), 0);
    const topSideSeeds = topIndices.reduce((acc, i) => acc + (pits[i] || 0), 0);

    const legalSet = useMemo(() => new Set(legalMoves), [legalMoves]);
    const capturedSet = useMemo(() => new Set(capturedPits), [capturedPits]);

    const renderPit = (pitIndex, isBottomRow) => {
        const count = pits[pitIndex] || 0;
        const ownerAccent = isBottomRow ? bottomColor : topColor;
        const isPlayable =
            (isBottomRow ? canInteractBottom : canInteractTop) && legalSet.has(pitIndex);
        const isActiveSow = activeSowPit === pitIndex;
        const isCaptured = capturedSet.has(pitIndex);

        const pitBorder = isCaptured
            ? COLORS.limeGlow || '#39FF14'
            : isActiveSow
                ? '#FFD166'
                : isPlayable
                    ? ownerAccent
                    : 'rgba(255,255,255,0.14)';

        const pitBg = isCaptured
            ? 'rgba(57, 255, 20, 0.22)'
            : isActiveSow
                ? 'rgba(255, 209, 102, 0.24)'
                : isPlayable
                    ? ownerAccent + '1F'
                    : 'rgba(8, 10, 22, 0.65)';

        return (
            <View key={pitIndex} style={styles.pitColumn}>
                {!isBottomRow && (
                    <View
                        style={[
                            styles.countPill,
                            {
                                backgroundColor: isCaptured
                                    ? 'rgba(57,255,20,0.22)'
                                    : isActiveSow
                                        ? 'rgba(255,209,102,0.25)'
                                        : 'rgba(255,255,255,0.08)',
                                borderColor: isPlayable ? ownerAccent + '66' : 'transparent',
                            },
                        ]}
                    >
                        <NeonText
                            size={12}
                            weight="bold"
                            color={count === 0 ? COLORS.textMuted : COLORS.white}
                        >
                            {count}
                        </NeonText>
                    </View>
                )}

                <TouchableOpacity
                    activeOpacity={isPlayable ? 0.72 : 1}
                    disabled={!isPlayable}
                    onPress={() => onPitPress && onPitPress(pitIndex)}
                    accessibilityRole="button"
                    accessibilityLabel={`Pit ${pitIndex + 1}, ${count} seeds`}
                    style={[
                        styles.pitBowl,
                        {
                            width: pitSize,
                            height: pitSize,
                            borderRadius: pitSize / 2,
                            borderColor: pitBorder,
                            borderWidth: isActiveSow || isCaptured ? 2.5 : isPlayable ? 2 : 1.25,
                            backgroundColor: pitBg,
                            shadowColor: isCaptured
                                ? COLORS.limeGlow || '#39FF14'
                                : isActiveSow
                                    ? '#FFD166'
                                    : ownerAccent,
                            shadowOpacity: isActiveSow || isCaptured ? 0.75 : isPlayable ? 0.35 : 0,
                            shadowRadius: isActiveSow || isCaptured ? 10 : 6,
                        },
                    ]}
                >
                    <PitSeeds
                        count={count}
                        pitSize={pitSize}
                        seedColor={isActiveSow ? '#FFE082' : '#D9A05B'}
                        highlightColor={isActiveSow ? '#FFFFFF' : '#F8D49D'}
                    />
                    {count > SEED_SLOTS.length && (
                        <View style={styles.overflowBadge}>
                            <NeonText size={10} weight="bold" color="#0B0E1A">
                                +{count - SEED_SLOTS.length}
                            </NeonText>
                        </View>
                    )}
                </TouchableOpacity>

                {isBottomRow && (
                    <View
                        style={[
                            styles.countPill,
                            {
                                backgroundColor: isCaptured
                                    ? 'rgba(57,255,20,0.22)'
                                    : isActiveSow
                                        ? 'rgba(255,209,102,0.25)'
                                        : isPlayable
                                            ? ownerAccent + '22'
                                            : 'rgba(255,255,255,0.08)',
                                borderColor: isPlayable ? ownerAccent + '66' : 'transparent',
                            },
                        ]}
                    >
                        <NeonText
                            size={12}
                            weight="bold"
                            color={
                                count === 0
                                    ? COLORS.textMuted
                                    : isPlayable
                                        ? ownerAccent
                                        : COLORS.white
                            }
                        >
                            {count}
                        </NeonText>
                    </View>
                )}
            </View>
        );
    };

    return (
        <View style={[styles.container, { width: boardMaxWidth }]}>
            {/* Top Player Treasury */}
            <TreasuryCard
                name={topName}
                captured={stores[topPlayer] || 0}
                sideSeeds={topSideSeeds}
                isActive={turn === topPlayer}
                accentColor={topColor}
                isLiquidGlass={isLiquidGlass}
                COLORS={COLORS}
                label={turn === topPlayer ? 'ACTIVE TURN' : 'TOP SIDE'}
            />

            {/* Status / Capture / Feeding Banner */}
            <View style={styles.bannerSlot}>
                {statusBanner ? (
                    <View
                        style={[
                            styles.bannerPill,
                            {
                                borderColor: statusBanner.color || COLORS.limeGlow,
                                backgroundColor: (statusBanner.color || COLORS.limeGlow) + '20',
                            },
                        ]}
                    >
                        <Ionicons
                            name={statusBanner.icon || 'sparkles'}
                            size={14}
                            color={statusBanner.color || COLORS.limeGlow}
                        />
                        <NeonText
                            size={12}
                            weight="bold"
                            color={statusBanner.color || COLORS.limeGlow}
                            style={{ marginLeft: 6 }}
                        >
                            {statusBanner.text}
                        </NeonText>
                    </View>
                ) : mustFeed ? (
                    <View
                        style={[
                            styles.bannerPill,
                            {
                                borderColor: '#FFD166',
                                backgroundColor: 'rgba(255, 209, 102, 0.16)',
                            },
                        ]}
                    >
                        <Ionicons name="alert-circle-outline" size={14} color="#FFD166" />
                        <NeonText size={11} weight="bold" color="#FFD166" style={{ marginLeft: 6 }}>
                            OPPONENT EMPTY — PLAY A FEEDING PIT
                        </NeonText>
                    </View>
                ) : null}
            </View>

            {/* Carved Ayo / Oware Board */}
            <GlassView
                style={[
                    styles.boardFrame,
                    {
                        borderColor:
                            turn === bottomPlayer ? bottomColor + '66' : topColor + '66',
                        backgroundColor: isLiquidGlass
                            ? 'rgba(24, 18, 38, 0.52)'
                            : 'rgba(28, 19, 32, 0.88)',
                    },
                ]}
                intensity="medium"
                borderRadius={24}
            >
                {/* Top Row (sows right -> left) */}
                <View style={styles.pitRow}>
                    {topIndices.map((idx) => renderPit(idx, false))}
                </View>

                {/* Center Engraved Divider + Counter-Clockwise Flow Hints */}
                <View style={styles.centerDivider}>
                    <View style={styles.flowHint}>
                        <Ionicons name="arrow-back" size={12} color={topColor} />
                        <NeonText size={9} color={COLORS.textMuted} style={{ marginLeft: 4 }}>
                            SOW TOP
                        </NeonText>
                    </View>
                    <View style={styles.centerCrest}>
                        <NeonText size={10} weight="bold" color="#FFD166" style={{ letterSpacing: 2 }}>
                            AYO • OWARE
                        </NeonText>
                    </View>
                    <View style={styles.flowHint}>
                        <NeonText size={9} color={COLORS.textMuted} style={{ marginRight: 4 }}>
                            SOW BOTTOM
                        </NeonText>
                        <Ionicons name="arrow-forward" size={12} color={bottomColor} />
                    </View>
                </View>

                {/* Bottom Row (sows left -> right) */}
                <View style={styles.pitRow}>
                    {bottomIndices.map((idx) => renderPit(idx, true))}
                </View>
            </GlassView>

            {/* Bottom Player Treasury */}
            <TreasuryCard
                name={bottomName}
                captured={stores[bottomPlayer] || 0}
                sideSeeds={bottomSideSeeds}
                isActive={turn === bottomPlayer}
                accentColor={bottomColor}
                isLiquidGlass={isLiquidGlass}
                COLORS={COLORS}
                label={turn === bottomPlayer ? 'YOUR TURN — TAP A PIT' : 'BOTTOM SIDE'}
            />
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        alignSelf: 'center',
        alignItems: 'center',
        gap: 10,
    },
    treasuryCard: {
        width: '100%',
        paddingHorizontal: 14,
        paddingVertical: 10,
        borderWidth: 1.5,
    },
    treasuryTopRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 7,
    },
    treasuryIdentity: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        flex: 1,
        paddingRight: 8,
    },
    turnDot: {
        width: 10,
        height: 10,
        borderRadius: 5,
    },
    scoreBadgeWrap: {
        flexDirection: 'row',
        alignItems: 'baseline',
    },
    progressTrack: {
        height: 5,
        width: '100%',
        borderRadius: 3,
        backgroundColor: 'rgba(255,255,255,0.08)',
        overflow: 'hidden',
    },
    progressFill: {
        height: '100%',
        borderRadius: 3,
    },
    bannerSlot: {
        minHeight: 28,
        justifyContent: 'center',
        alignItems: 'center',
    },
    bannerPill: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 12,
        paddingVertical: 5,
        borderRadius: 16,
        borderWidth: 1,
    },
    boardFrame: {
        width: '100%',
        paddingVertical: 14,
        paddingHorizontal: 12,
        borderWidth: 2,
    },
    pitRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    pitColumn: {
        alignItems: 'center',
        gap: 6,
    },
    pitBowl: {
        justifyContent: 'center',
        alignItems: 'center',
        overflow: 'hidden',
    },
    overflowBadge: {
        position: 'absolute',
        bottom: 3,
        backgroundColor: '#FFD166',
        borderRadius: 8,
        paddingHorizontal: 4,
        paddingVertical: 1,
    },
    countPill: {
        minWidth: 28,
        paddingHorizontal: 7,
        paddingVertical: 2,
        borderRadius: 10,
        borderWidth: 1,
        alignItems: 'center',
    },
    centerDivider: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingVertical: 10,
        marginVertical: 6,
        borderTopWidth: 1,
        borderBottomWidth: 1,
        borderColor: 'rgba(255, 209, 102, 0.16)',
    },
    flowHint: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    centerCrest: {
        paddingHorizontal: 10,
        paddingVertical: 3,
        borderRadius: 10,
        backgroundColor: 'rgba(255, 209, 102, 0.1)',
    },
});

export default AyoBoardUI;
