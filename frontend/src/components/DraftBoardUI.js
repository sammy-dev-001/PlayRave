import React, { useMemo } from 'react';
import { Animated, View, StyleSheet, TouchableOpacity } from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import NeonText from './NeonText';
import GlassView from './GlassView';
import { useThemeVisuals } from '../context/ThemeContext';
import { SIZE, P1, P2 } from '../utils/draftRules';

const CrownGlyph = ({ size }) => (
    <Svg width={size} height={size} viewBox="0 0 24 24" pointerEvents="none">
        <Path
            d="M3 18h18v2H3v-2zm0-2l2-9 4.5 4L12 5l2.5 6L19 7l2 9H3z"
            fill="#FFD700"
            stroke="#0A091A"
            strokeWidth={1.1}
            strokeLinejoin="round"
        />
    </Svg>
);

const PlayerStrip = ({
    name,
    piecesLeft,
    kingsCount,
    capturedByMe,
    isActive,
    accent,
    isGlass,
    COLORS,
}) => (
    <GlassView
        material="control"
        radius={14}
        style={[
            styles.playerBar,
            {
                borderColor: isActive ? accent : 'rgba(255,255,255,0.12)',
                backgroundColor: isGlass
                    ? isActive
                        ? 'rgba(255,255,255,0.11)'
                        : 'rgba(255,255,255,0.04)'
                    : isActive
                        ? accent + '1A'
                        : 'rgba(255,255,255,0.04)',
            },
        ]}
    >
        <View style={styles.playerIdentity}>
            <View
                style={[
                    styles.turnDot,
                    {
                        backgroundColor: isActive ? accent : 'rgba(255,255,255,0.22)',
                        shadowColor: accent,
                        shadowOpacity: isActive ? 0.9 : 0,
                        shadowRadius: 6,
                    },
                ]}
            />
            <View style={{ flex: 1 }}>
                <NeonText size={13} weight="bold" color={isActive ? accent : COLORS.white} numberOfLines={1}>
                    {name}
                </NeonText>
                <NeonText size={10} color={COLORS.textMuted}>
                    {piecesLeft} left {kingsCount > 0 ? `• ${kingsCount} Flying King${kingsCount > 1 ? 's' : ''}` : ''}
                </NeonText>
            </View>
        </View>

        <View style={styles.captureCounter}>
            <NeonText size={10} color={COLORS.textMuted} style={{ marginRight: 5 }}>
                CAPTURED
            </NeonText>
            <NeonText size={18} weight="bold" color={accent} glow={isActive}>
                {capturedByMe}
            </NeonText>
        </View>
    </GlassView>
);

/**
 * Shared Responsive 10x10 Nigerian Draft Board UI.
 * Supports perspective flip ('p1' vs 'p2'), glowing movable pieces,
 * multi-jump trajectory lines, and target capture highlights.
 */
const DraftBoardUI = ({
    boardSize,
    board,
    turn,
    perspective = P1,
    p1Name = 'Player 1',
    p2Name = 'Player 2',
    counts = { p1: 20, p2: 20, p1Kings: 0, p2Kings: 0 },
    legalMoves = [],
    selectedSquare = null, // { r, c }
    lastMove = null,
    animatingSegment = null, // { from, to, piece, hideSquare, isJump }
    moveAnim = null, // Animated.Value (0 -> 1)
    canInteract = false,
    onSquarePress,
}) => {
    const { COLORS, theme } = useThemeVisuals();
    const isGlass = Boolean(theme?.isGlass);

    const cellSize = Math.floor(boardSize / SIZE);
    const exactSize = cellSize * SIZE;
    const discSize = Math.max(18, Math.floor(cellSize * 0.78));

    const p1Color = COLORS.neonCyan || '#00F0FF';
    const p2Color = COLORS.hotPink || '#FF007F';

    const bottomRole = perspective;
    const topRole = perspective === P1 ? P2 : P1;

    // Map display (vr, vc) -> real board (r, c)
    const toReal = (vr, vc) =>
        perspective === P1 ? { r: vr, c: vc } : { r: SIZE - 1 - vr, c: SIZE - 1 - vc };

    // Map real board (r, c) -> display (vr, vc)
    const toDisplay = (r, c) =>
        perspective === P1 ? { vr: r, vc: c } : { vr: SIZE - 1 - r, vc: SIZE - 1 - c };

    const hasMandatoryCapture = useMemo(
        () => legalMoves.some((m) => m.captures?.length > 0),
        [legalMoves]
    );

    const movableOriginSet = useMemo(() => {
        if (!canInteract) return new Set();
        return new Set(legalMoves.map((m) => `${m.from.r},${m.from.c}`));
    }, [canInteract, legalMoves]);

    const selectedMoves = useMemo(() => {
        if (!selectedSquare || !canInteract) return [];
        return legalMoves.filter(
            (m) => m.from.r === selectedSquare.r && m.from.c === selectedSquare.c
        );
    }, [canInteract, legalMoves, selectedSquare]);

    const destinationMap = useMemo(() => {
        const map = new Map();
        for (const m of selectedMoves) {
            map.set(`${m.to.r},${m.to.c}`, m);
            // Also allow tapping first hop if unambiguous!
            if (m.path?.length > 1) {
                const hopKey = `${m.path[0].r},${m.path[0].c}`;
                if (!map.has(hopKey)) {
                    const matchingHop = selectedMoves.filter(
                        (cand) => cand.path[0].r === m.path[0].r && cand.path[0].c === m.path[0].c
                    );
                    if (matchingHop.length === 1) {
                        map.set(hopKey, m);
                    }
                }
            }
        }
        return map;
    }, [selectedMoves]);

    const threatenedCaptureSet = useMemo(() => {
        const set = new Set();
        for (const m of selectedMoves) {
            for (const cap of m.captures || []) {
                set.add(`${cap.r},${cap.c}`);
            }
        }
        return set;
    }, [selectedMoves]);

    // SVG trajectory lines for selected piece's jump chains
    const jumpLines = useMemo(() => {
        const mapCoord = (r, c) =>
            perspective === P1 ? { vr: r, vc: c } : { vr: SIZE - 1 - r, vc: SIZE - 1 - c };
        const lines = [];
        selectedMoves.forEach((m, mIdx) => {
            if (!m.captures || m.captures.length === 0) return;
            let prev = mapCoord(m.from.r, m.from.c);
            m.path.forEach((pt, pIdx) => {
                const cur = mapCoord(pt.r, pt.c);
                lines.push({
                    key: `jmp-${mIdx}-${pIdx}`,
                    x1: (prev.vc + 0.5) * cellSize,
                    y1: (prev.vr + 0.5) * cellSize,
                    x2: (cur.vc + 0.5) * cellSize,
                    y2: (cur.vr + 0.5) * cellSize,
                });
                prev = cur;
            });
        });
        return lines;
    }, [cellSize, perspective, selectedMoves]);

    return (
        <View style={[styles.wrap, { width: exactSize + 4 }]}>
            {/* Top Player Strip */}
            <PlayerStrip
                name={topRole === P1 ? p1Name : p2Name}
                piecesLeft={topRole === P1 ? counts.p1 : counts.p2}
                kingsCount={topRole === P1 ? counts.p1Kings : counts.p2Kings}
                capturedByMe={20 - (bottomRole === P1 ? counts.p1 : counts.p2)}
                isActive={turn === topRole}
                accent={topRole === P1 ? p1Color : p2Color}
                isGlass={isGlass}
                COLORS={COLORS}
            />

            {/* Forced Capture Alert Pill */}
            <View style={styles.alertSlot}>
                {hasMandatoryCapture && canInteract && (
                    <View style={styles.forcedPill}>
                        <Ionicons name="flash" size={12} color="#FFD166" />
                        <NeonText size={10} weight="bold" color="#FFD166" style={{ marginLeft: 4, letterSpacing: 0.8 }}>
                            MANDATORY MAXIMUM CAPTURE ({legalMoves[0]?.captures?.length || 1} JUMP{(legalMoves[0]?.captures?.length || 1) > 1 ? 'S' : ''})
                        </NeonText>
                    </View>
                )}
            </View>

            {/* 10x10 Obsidian & Neon Draughts Board */}
            <View
                style={[
                    styles.boardFrame,
                    {
                        width: exactSize + 4,
                        height: exactSize + 4,
                        borderColor: turn === bottomRole ? (bottomRole === P1 ? p1Color : p2Color) + '88' : '#2D1F59',
                    },
                ]}
            >
                <View style={{ width: exactSize, height: exactSize, position: 'relative' }}>
                    {Array.from({ length: SIZE }, (_, vr) => (
                        <View key={vr} style={{ flexDirection: 'row', height: cellSize }}>
                            {Array.from({ length: SIZE }, (_, vc) => {
                                const { r, c } = toReal(vr, vc);
                                const isDark = (r + c) % 2 === 1;
                                const cell = board[r][c];
                                const key = `${r},${c}`;
                                const isSelected =
                                    selectedSquare && selectedSquare.r === r && selectedSquare.c === c;
                                const isMovableOrigin = movableOriginSet.has(key);
                                const destMove = destinationMap.get(key);
                                const isThreatened = threatenedCaptureSet.has(key);
                                const isLastFrom =
                                    lastMove?.from && lastMove.from.r === r && lastMove.from.c === c;
                                const isLastTo =
                                    lastMove?.to && lastMove.to.r === r && lastMove.to.c === c;

                                let sqBg = isDark
                                    ? isGlass
                                        ? 'rgba(22, 18, 52, 0.86)'
                                        : '#191339'
                                    : isGlass
                                        ? 'rgba(10, 12, 26, 0.48)'
                                        : '#0B091B';

                                if (isSelected) {
                                    sqBg = 'rgba(0, 240, 255, 0.28)';
                                } else if (destMove) {
                                    sqBg = destMove.captures?.length > 0
                                        ? 'rgba(57, 255, 20, 0.24)'
                                        : 'rgba(0, 240, 255, 0.18)';
                                } else if (isLastFrom || isLastTo) {
                                    sqBg = 'rgba(255, 209, 102, 0.14)';
                                }

                                const pieceAccent = cell?.owner === P1 ? p1Color : p2Color;
                                const pieceCore = cell?.owner === P1 ? '#062C38' : '#3B0620';
                                const isHiddenForAnim = Boolean(
                                    animatingSegment?.hideSquare &&
                                    animatingSegment.hideSquare.r === r &&
                                    animatingSegment.hideSquare.c === c
                                );

                                return (
                                    <TouchableOpacity
                                        key={key}
                                        activeOpacity={isDark && canInteract ? 0.75 : 1}
                                        disabled={!isDark || !canInteract}
                                        onPress={() => onSquarePress && onSquarePress(r, c, destMove || null)}
                                        style={[
                                            styles.square,
                                            {
                                                width: cellSize,
                                                height: cellSize,
                                                backgroundColor: sqBg,
                                            },
                                        ]}
                                    >
                                        {/* Destination Ring */}
                                        {Boolean(destMove) && !cell && (
                                            <View
                                                style={{
                                                    width: Math.max(10, cellSize * 0.36),
                                                    height: Math.max(10, cellSize * 0.36),
                                                    borderRadius: cellSize * 0.18,
                                                    backgroundColor:
                                                        destMove.captures?.length > 0 ? '#39FF14' : '#00F0FF',
                                                    borderWidth: 2,
                                                    borderColor: '#FFFFFF',
                                                }}
                                            />
                                        )}

                                        {/* Sculpted 3D Neon Disc Piece */}
                                        {Boolean(cell) && !isHiddenForAnim && (
                                            <View
                                                style={[
                                                    styles.discOuter,
                                                    {
                                                        width: discSize,
                                                        height: discSize,
                                                        borderRadius: discSize / 2,
                                                        backgroundColor: pieceCore,
                                                        borderColor: isThreatened
                                                            ? '#FFD166'
                                                            : isSelected
                                                                ? '#FFFFFF'
                                                                : pieceAccent,
                                                        borderWidth: isSelected || isMovableOrigin ? 2.4 : 1.8,
                                                        shadowColor: pieceAccent,
                                                        shadowOpacity: isMovableOrigin || isSelected ? 0.95 : 0.45,
                                                        shadowRadius: isMovableOrigin || isSelected ? 8 : 4,
                                                    },
                                                ]}
                                            >
                                                <View
                                                    style={{
                                                        width: discSize * 0.66,
                                                        height: discSize * 0.66,
                                                        borderRadius: (discSize * 0.66) / 2,
                                                        borderWidth: 1.2,
                                                        borderColor: pieceAccent + '88',
                                                        alignItems: 'center',
                                                        justifyContent: 'center',
                                                    }}
                                                >
                                                    {cell.isKing && (
                                                        <CrownGlyph size={Math.max(11, Math.floor(discSize * 0.44))} />
                                                    )}
                                                </View>
                                            </View>
                                        )}
                                    </TouchableOpacity>
                                );
                            })}
                        </View>
                    ))}

                    {/* Jump Chain Trajectory Overlay */}
                    {jumpLines.length > 0 && (
                        <Svg
                            width={exactSize}
                            height={exactSize}
                            style={StyleSheet.absoluteFill}
                            pointerEvents="none"
                        >
                            {jumpLines.map((ln) => (
                                <React.Fragment key={ln.key}>
                                    <Line
                                        x1={ln.x1}
                                        y1={ln.y1}
                                        x2={ln.x2}
                                        y2={ln.y2}
                                        stroke="#39FF14"
                                        strokeWidth={2.2}
                                        strokeDasharray="4,4"
                                        strokeOpacity={0.85}
                                    />
                                    <Circle cx={ln.x2} cy={ln.y2} r={3.5} fill="#39FF14" />
                                </React.Fragment>
                            ))}
                        </Svg>
                    )}

                    {/* Checkers-Style Gliding Puck & Neon Ghost Trail Overlay */}
                    {animatingSegment && moveAnim && (() => {
                        const fromD = toDisplay(animatingSegment.from.r, animatingSegment.from.c);
                        const toD = toDisplay(animatingSegment.to.r, animatingSegment.to.c);
                        const dx = (toD.vc - fromD.vc) * cellSize;
                        const dy = (toD.vr - fromD.vr) * cellSize;
                        const offset = (cellSize - discSize) / 2;
                        const startLeft = fromD.vc * cellSize + offset;
                        const startTop = fromD.vr * cellSize + offset;
                        const animPiece = animatingSegment.piece;
                        const animAccent = animPiece?.owner === P1 ? p1Color : p2Color;
                        const animCore = animPiece?.owner === P1 ? '#062C38' : '#3B0620';
                        const trail2Size = Math.max(14, Math.floor(discSize * 0.78));
                        const trail2Offset = (cellSize - trail2Size) / 2;

                        return (
                            <>
                                {/* Ghost Trail 2 (50% lag, luminous pulse) */}
                                <Animated.View
                                    pointerEvents="none"
                                    style={{
                                        position: 'absolute',
                                        width: trail2Size,
                                        height: trail2Size,
                                        borderRadius: trail2Size / 2,
                                        left: fromD.vc * cellSize + trail2Offset,
                                        top: fromD.vr * cellSize + trail2Offset,
                                        backgroundColor: '#FFFFFF',
                                        shadowColor: animAccent,
                                        shadowOpacity: 0.9,
                                        shadowRadius: 12,
                                        zIndex: 97,
                                        opacity: moveAnim.interpolate({
                                            inputRange: [0, 0.15, 0.5, 0.85, 1],
                                            outputRange: [0, 0.75, 0.25, 0.55, 0],
                                        }),
                                        transform: [
                                            {
                                                translateX: moveAnim.interpolate({
                                                    inputRange: [0, 1],
                                                    outputRange: [0, dx * 0.5],
                                                }),
                                            },
                                            {
                                                translateY: moveAnim.interpolate({
                                                    inputRange: [0, 1],
                                                    outputRange: [0, dy * 0.5],
                                                }),
                                            },
                                            {
                                                scale: moveAnim.interpolate({
                                                    inputRange: [0, 0.5, 1],
                                                    outputRange: [0.55, 1.05, 0.5],
                                                }),
                                            },
                                        ],
                                    }}
                                />

                                {/* Ghost Trail 1 (75% lag, piece-colored rim trail) */}
                                <Animated.View
                                    pointerEvents="none"
                                    style={{
                                        position: 'absolute',
                                        width: discSize,
                                        height: discSize,
                                        borderRadius: discSize / 2,
                                        left: startLeft,
                                        top: startTop,
                                        backgroundColor: animCore,
                                        borderColor: '#FFFFFF',
                                        borderWidth: 2.5,
                                        shadowColor: animAccent,
                                        shadowOpacity: 0.85,
                                        shadowRadius: 10,
                                        zIndex: 98,
                                        opacity: moveAnim.interpolate({
                                            inputRange: [0, 0.2, 0.55, 0.85, 1],
                                            outputRange: [0, 0.72, 0.32, 0.58, 0],
                                        }),
                                        transform: [
                                            {
                                                translateX: moveAnim.interpolate({
                                                    inputRange: [0, 1],
                                                    outputRange: [0, dx * 0.75],
                                                }),
                                            },
                                            {
                                                translateY: moveAnim.interpolate({
                                                    inputRange: [0, 1],
                                                    outputRange: [0, dy * 0.75],
                                                }),
                                            },
                                            { scale: 0.88 },
                                        ],
                                    }}
                                />

                                {/* Main Gliding Sculpted Puck */}
                                <Animated.View
                                    pointerEvents="none"
                                    style={[
                                        styles.discOuter,
                                        {
                                            position: 'absolute',
                                            width: discSize,
                                            height: discSize,
                                            borderRadius: discSize / 2,
                                            left: startLeft,
                                            top: startTop,
                                            backgroundColor: animCore,
                                            borderColor: '#FFFFFF',
                                            borderWidth: 2.4,
                                            shadowColor: animAccent,
                                            shadowOpacity: 1,
                                            shadowRadius: 10,
                                            zIndex: 100,
                                            transform: [
                                                {
                                                    translateX: moveAnim.interpolate({
                                                        inputRange: [0, 1],
                                                        outputRange: [0, dx],
                                                    }),
                                                },
                                                {
                                                    translateY: moveAnim.interpolate({
                                                        inputRange: [0, 1],
                                                        outputRange: [0, dy],
                                                    }),
                                                },
                                                {
                                                    scale: moveAnim.interpolate({
                                                        inputRange: [0, 0.5, 1],
                                                        outputRange: [1, animatingSegment.isJump ? 1.16 : 1.07, 1],
                                                    }),
                                                },
                                            ],
                                        },
                                    ]}
                                >
                                    <Animated.View
                                        pointerEvents="none"
                                        style={[
                                            StyleSheet.absoluteFill,
                                            {
                                                backgroundColor: animAccent,
                                                borderRadius: discSize,
                                                transform: [{ scale: 1.9 }],
                                                opacity: moveAnim.interpolate({
                                                    inputRange: [0, 0.5, 1],
                                                    outputRange: [0, 0.45, 0],
                                                }),
                                            },
                                        ]}
                                    />
                                    <View
                                        style={{
                                            width: discSize * 0.66,
                                            height: discSize * 0.66,
                                            borderRadius: (discSize * 0.66) / 2,
                                            borderWidth: 1.2,
                                            borderColor: animAccent + 'AA',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                        }}
                                    >
                                        {animPiece?.isKing && (
                                            <CrownGlyph size={Math.max(11, Math.floor(discSize * 0.44))} />
                                        )}
                                    </View>
                                </Animated.View>
                            </>
                        );
                    })()}
                </View>
            </View>

            {/* Bottom Player Strip */}
            <PlayerStrip
                name={bottomRole === P1 ? p1Name : p2Name}
                piecesLeft={bottomRole === P1 ? counts.p1 : counts.p2}
                kingsCount={bottomRole === P1 ? counts.p1Kings : counts.p2Kings}
                capturedByMe={20 - (topRole === P1 ? counts.p1 : counts.p2)}
                isActive={turn === bottomRole}
                accent={bottomRole === P1 ? p1Color : p2Color}
                isGlass={isGlass}
                COLORS={COLORS}
            />
        </View>
    );
};

const styles = StyleSheet.create({
    wrap: {
        alignSelf: 'center',
        alignItems: 'center',
        gap: 6,
    },
    playerBar: {
        width: '100%',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderWidth: 1.5,
    },
    playerIdentity: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        flex: 1,
        paddingRight: 8,
    },
    turnDot: {
        width: 9,
        height: 9,
        borderRadius: 4.5,
    },
    captureCounter: {
        flexDirection: 'row',
        alignItems: 'baseline',
    },
    alertSlot: {
        minHeight: 22,
        justifyContent: 'center',
        alignItems: 'center',
    },
    forcedPill: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 10,
        paddingVertical: 3,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: 'rgba(255, 209, 102, 0.5)',
        backgroundColor: 'rgba(255, 209, 102, 0.14)',
    },
    boardFrame: {
        borderWidth: 2,
        borderRadius: 12,
        overflow: 'hidden',
        backgroundColor: '#0A091A',
        shadowColor: '#00F0FF',
        shadowOpacity: 0.22,
        shadowRadius: 16,
        elevation: 14,
    },
    square: {
        alignItems: 'center',
        justifyContent: 'center',
    },
    discOuter: {
        alignItems: 'center',
        justifyContent: 'center',
        elevation: 4,
    },
});

export default DraftBoardUI;
