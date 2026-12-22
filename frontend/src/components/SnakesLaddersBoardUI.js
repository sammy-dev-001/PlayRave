import React, { useMemo, useEffect, useRef } from 'react';
import { View, StyleSheet, Animated, Easing, Platform } from 'react-native';
import Svg, { Circle, G, Line, Path, Polygon } from 'react-native-svg';
import NeonText from './NeonText';
import { NeonStarToken, LUDO_STACK_OFFSETS } from './LudoBoardUI';
import { useThemeVisuals } from '../context/ThemeContext';
import {
    LADDERS,
    SNAKES,
    gridToSquare,
    squareToPixelCenter,
} from '../utils/snakesLaddersRules';

const USE_NATIVE_DRIVER = Platform.OS !== 'web';
const LADDER_COLORS = ['#00F0FF', '#39FF14'];
const SNAKE_COLORS = ['#FF007F', '#B026FF', '#FF4D6D'];

/**
 * Builds SVG geometry for all 8 Laser Ladders and 8 Plasma Snakes
 * scaled cleanly to `boardSize` (10 * cellSize).
 */
const buildBoardVectors = (cellSize) => {
    const railHalf = Math.max(4.5, cellSize * 0.14);
    const rungSpacing = Math.max(9, cellSize * 0.28);

    const ladders = Object.entries(LADDERS).map(([fromStr, to], idx) => {
        const from = Number(fromStr);
        const p1 = squareToPixelCenter(from, cellSize);
        const p2 = squareToPixelCenter(to, cellSize);
        const dx = p2.x - p1.x;
        const dy = p2.y - p1.y;
        const len = Math.hypot(dx, dy) || 1;
        // Unit normal perpendicular to ladder axis
        const nx = -dy / len;
        const ny = dx / len;
        // Trim slightly inside tile centers so numbers stay readable
        const trim = Math.min(cellSize * 0.16, len * 0.12);
        const ux = dx / len;
        const uy = dy / len;
        const s1 = { x: p1.x + ux * trim, y: p1.y + uy * trim };
        const s2 = { x: p2.x - ux * trim, y: p2.y - uy * trim };
        const usableLen = Math.max(1, len - trim * 2);

        const railA = {
            x1: s1.x + nx * railHalf,
            y1: s1.y + ny * railHalf,
            x2: s2.x + nx * railHalf,
            y2: s2.y + ny * railHalf,
        };
        const railB = {
            x1: s1.x - nx * railHalf,
            y1: s1.y - ny * railHalf,
            x2: s2.x - nx * railHalf,
            y2: s2.y - ny * railHalf,
        };

        const numRungs = Math.max(3, Math.floor(usableLen / rungSpacing));
        const rungs = [];
        for (let r = 1; r < numRungs; r++) {
            const t = r / numRungs;
            const cx = s1.x + (s2.x - s1.x) * t;
            const cy = s1.y + (s2.y - s1.y) * t;
            rungs.push({
                x1: cx + nx * railHalf,
                y1: cy + ny * railHalf,
                x2: cx - nx * railHalf,
                y2: cy - ny * railHalf,
            });
        }

        return {
            key: `ladder-${from}-${to}`,
            color: LADDER_COLORS[idx % LADDER_COLORS.length],
            railA,
            railB,
            rungs,
        };
    });

    const snakes = Object.entries(SNAKES).map(([headStr, tail], idx) => {
        const head = Number(headStr);
        const pHead = squareToPixelCenter(head, cellSize);
        const pTail = squareToPixelCenter(tail, cellSize);
        const dx = pTail.x - pHead.x;
        const dy = pTail.y - pHead.y;
        const len = Math.hypot(dx, dy) || 1;
        const nx = -dy / len;
        const ny = dx / len;
        const wave = Math.min(cellSize * 0.65, len * 0.22) * (idx % 2 === 0 ? 1 : -1);

        // Two-segment S-curve via midpoint so long snakes look sinusoidal and lively
        const midX = pHead.x + dx * 0.5;
        const midY = pHead.y + dy * 0.5;

        const c1x = pHead.x + dx * 0.18 + nx * wave;
        const c1y = pHead.y + dy * 0.18 + ny * wave;
        const c2x = pHead.x + dx * 0.34 + nx * wave;
        const c2y = pHead.y + dy * 0.34 + ny * wave;

        const c3x = pHead.x + dx * 0.66 - nx * wave * 0.85;
        const c3y = pHead.y + dy * 0.66 - ny * wave * 0.85;
        const c4x = pHead.x + dx * 0.84 - nx * wave * 0.85;
        const c4y = pHead.y + dy * 0.84 - ny * wave * 0.85;

        const pathD = `M ${pHead.x.toFixed(1)} ${pHead.y.toFixed(1)} C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${midX.toFixed(1)} ${midY.toFixed(1)} C ${c3x.toFixed(1)} ${c3y.toFixed(1)}, ${c4x.toFixed(1)} ${c4y.toFixed(1)}, ${pTail.x.toFixed(1)} ${pTail.y.toFixed(1)}`;

        // Head orientation faces away from body tangent
        const angleDeg = (Math.atan2(pHead.y - c1y, pHead.x - c1x) * 180) / Math.PI;
        const headR = Math.max(5.5, cellSize * 0.17);

        return {
            key: `snake-${head}-${tail}`,
            color: SNAKE_COLORS[idx % SNAKE_COLORS.length],
            pathD,
            headPos: pHead,
            angleDeg,
            headR,
            strokeW: Math.max(4.5, cellSize * 0.14),
        };
    });

    return { ladders, snakes };
};

const AnimatedToken = ({ player, position, stackIndex, stackTotal, cellSize, isTurn, reduceMotion }) => {
    const tokenSize = Math.max(18, Math.floor(cellSize * 0.72));

    const computeCoords = (sq, sIdx, sTotal) => {
        if (!sq || sq <= 0) {
            // Parked neatly on bottom-left off-board start strip inside cell 1 corner
            const base = squareToPixelCenter(1, cellSize);
            const off = LUDO_STACK_OFFSETS[sIdx % 4];
            return {
                x: base.x + off.x * cellSize * 0.85 - tokenSize / 2,
                y: base.y + off.y * cellSize * 0.85 - tokenSize / 2,
            };
        }
        const center = squareToPixelCenter(sq, cellSize);
        let ox = 0;
        let oy = 0;
        if (sTotal > 1) {
            const off = LUDO_STACK_OFFSETS[sIdx % 4];
            ox = off.x * cellSize * 0.78;
            oy = off.y * cellSize * 0.78;
        }
        return {
            x: center.x + ox - tokenSize / 2,
            y: center.y + oy - tokenSize / 2,
        };
    };

    const initial = computeCoords(position, stackIndex, stackTotal);
    const animXY = useRef(new Animated.ValueXY(initial)).current;

    useEffect(() => {
        const target = computeCoords(position, stackIndex, stackTotal);
        if (reduceMotion) {
            animXY.setValue(target);
            return;
        }
        Animated.timing(animXY, {
            toValue: target,
            duration: 185,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: USE_NATIVE_DRIVER,
        }).start();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [position, stackIndex, stackTotal, cellSize, reduceMotion]);

    const scale = stackTotal > 1 ? 0.82 : 1;

    return (
        <Animated.View
            pointerEvents="none"
            style={{
                position: 'absolute',
                left: 0,
                top: 0,
                width: tokenSize,
                height: tokenSize,
                zIndex: isTurn ? 30 : 20 + stackIndex,
                opacity: position === 0 ? 0.68 : 1,
                transform: [
                    { translateX: animXY.x },
                    { translateY: animXY.y },
                    { scale },
                ],
            }}
        >
            <NeonStarToken color={player.color} size={tokenSize} isMovable={isTurn} />
        </Animated.View>
    );
};

/**
 * Shared 10x10 Responsive Neon Snakes & Ladders Board.
 */
const SnakesLaddersBoardUI = ({
    boardSize,
    players = [],
    displayPositions = {},
    activeTurnUserId = null,
    highlightedSquare = null,
}) => {
    const { COLORS, theme, reduceMotion } = useThemeVisuals();
    const isGlass = Boolean(theme?.isGlass);
    const cellSize = Math.floor(boardSize / 10);
    const exactSize = cellSize * 10;

    const vectors = useMemo(() => buildBoardVectors(cellSize), [cellSize]);

    // Group players by their displayed square so shared tiles stack cleanly
    const stackInfo = useMemo(() => {
        const bySq = {};
        players.forEach((p) => {
            if (p.forfeited) return;
            const sq = displayPositions[p.userId] ?? p.position ?? 0;
            if (!bySq[sq]) bySq[sq] = [];
            bySq[sq].push(p.userId);
        });
        return bySq;
    }, [displayPositions, players]);

    const numFontSize = Math.max(8, Math.min(12, Math.floor(cellSize * 0.24)));

    return (
        <View
            style={[
                styles.boardFrame,
                {
                    width: exactSize + 4,
                    height: exactSize + 4,
                    borderColor: isGlass ? 'rgba(56, 189, 248, 0.38)' : '#2B1E54',
                    backgroundColor: isGlass ? 'rgba(10, 14, 30, 0.72)' : '#09081B',
                },
            ]}
        >
            <View style={{ width: exactSize, height: exactSize, position: 'relative' }}>
                {/* 1. 10x10 Boustrophedon Tile Grid */}
                {Array.from({ length: 10 }, (_, row) => (
                    <View key={row} style={{ flexDirection: 'row', height: cellSize }}>
                        {Array.from({ length: 10 }, (_, col) => {
                            const sq = gridToSquare(row, col);
                            const isEvenTile = (row + col) % 2 === 0;
                            const isLadderBase = Boolean(LADDERS[sq]);
                            const isSnakeHead = Boolean(SNAKES[sq]);
                            const isGoal = sq === 100;
                            const isStart = sq === 1;
                            const isHighlighted = highlightedSquare === sq;

                            let bg = isEvenTile
                                ? isGlass
                                    ? 'rgba(17, 24, 46, 0.56)'
                                    : '#0D0B24'
                                : isGlass
                                    ? 'rgba(11, 15, 32, 0.72)'
                                    : '#131033';

                            let borderCol = 'rgba(255,255,255,0.06)';
                            if (isGoal) {
                                bg = 'rgba(255, 215, 0, 0.20)';
                                borderCol = 'rgba(255, 215, 0, 0.55)';
                            } else if (isStart) {
                                bg = 'rgba(0, 240, 255, 0.14)';
                                borderCol = 'rgba(0, 240, 255, 0.38)';
                            } else if (isLadderBase) {
                                bg = 'rgba(57, 255, 20, 0.10)';
                                borderCol = 'rgba(57, 255, 20, 0.26)';
                            } else if (isSnakeHead) {
                                bg = 'rgba(255, 0, 127, 0.11)';
                                borderCol = 'rgba(255, 0, 127, 0.28)';
                            }

                            if (isHighlighted) {
                                borderCol = '#FFD700';
                            }

                            return (
                                <View
                                    key={sq}
                                    style={[
                                        styles.tile,
                                        {
                                            width: cellSize,
                                            height: cellSize,
                                            backgroundColor: bg,
                                            borderColor: borderCol,
                                            borderWidth: isHighlighted ? 1.5 : 0.5,
                                        },
                                    ]}
                                >
                                    <NeonText
                                        size={numFontSize}
                                        weight={isGoal || isStart ? 'bold' : 'normal'}
                                        color={
                                            isGoal
                                                ? '#FFD700'
                                                : isLadderBase
                                                    ? '#7DFF6B'
                                                    : isSnakeHead
                                                        ? '#FF7EB6'
                                                        : 'rgba(255,255,255,0.42)'
                                        }
                                        style={styles.tileNum}
                                    >
                                        {isGoal ? '👑' : sq}
                                    </NeonText>
                                    {isStart && cellSize >= 32 && (
                                        <NeonText size={7} weight="bold" color={COLORS.neonCyan} style={styles.cornerTag}>
                                            GO
                                        </NeonText>
                                    )}
                                    {isGoal && cellSize >= 32 && (
                                        <NeonText size={7} weight="bold" color="#FFD700" style={styles.cornerTag}>
                                            100
                                        </NeonText>
                                    )}
                                </View>
                            );
                        })}
                    </View>
                ))}

                {/* 2. Laser Ladders & Plasma Snakes Vector Overlay */}
                <Svg
                    width={exactSize}
                    height={exactSize}
                    style={StyleSheet.absoluteFill}
                    pointerEvents="none"
                >
                    {/* Ladders */}
                    {vectors.ladders.map((lad) => (
                        <G key={lad.key}>
                            {/* Outer Neon Glow */}
                            <Line {...lad.railA} stroke={lad.color} strokeWidth={5.5} strokeOpacity={0.26} strokeLinecap="round" />
                            <Line {...lad.railB} stroke={lad.color} strokeWidth={5.5} strokeOpacity={0.26} strokeLinecap="round" />
                            {lad.rungs.map((rg, i) => (
                                <Line key={`g-${i}`} {...rg} stroke={lad.color} strokeWidth={4} strokeOpacity={0.24} strokeLinecap="round" />
                            ))}
                            {/* Crisp Laser Core */}
                            <Line {...lad.railA} stroke={lad.color} strokeWidth={2.2} strokeOpacity={0.92} strokeLinecap="round" />
                            <Line {...lad.railB} stroke={lad.color} strokeWidth={2.2} strokeOpacity={0.92} strokeLinecap="round" />
                            {lad.rungs.map((rg, i) => (
                                <Line key={`c-${i}`} {...rg} stroke="#E8FFFF" strokeWidth={1.6} strokeOpacity={0.88} strokeLinecap="round" />
                            ))}
                        </G>
                    ))}

                    {/* Snakes */}
                    {vectors.snakes.map((sn) => {
                        const r = sn.headR;
                        return (
                            <G key={sn.key}>
                                {/* Neon Aura */}
                                <Path
                                    d={sn.pathD}
                                    fill="none"
                                    stroke={sn.color}
                                    strokeWidth={sn.strokeW * 1.9}
                                    strokeOpacity={0.25}
                                    strokeLinecap="round"
                                />
                                {/* Main Serpent Body */}
                                <Path
                                    d={sn.pathD}
                                    fill="none"
                                    stroke={sn.color}
                                    strokeWidth={sn.strokeW}
                                    strokeOpacity={0.92}
                                    strokeLinecap="round"
                                />
                                {/* Bright Inner Spine */}
                                <Path
                                    d={sn.pathD}
                                    fill="none"
                                    stroke="#FFD6EE"
                                    strokeWidth={Math.max(1.4, sn.strokeW * 0.28)}
                                    strokeOpacity={0.82}
                                    strokeDasharray="4,5"
                                    strokeLinecap="round"
                                />
                                {/* Viper Head + Glowing Eyes + Tongue */}
                                <G transform={`translate(${sn.headPos.x.toFixed(1)}, ${sn.headPos.y.toFixed(1)}) rotate(${sn.angleDeg.toFixed(1)})`}>
                                    <Path
                                        d={`M ${r * 0.9} 0 L ${r * 1.65} ${-r * 0.35} M ${r * 0.9} 0 L ${r * 1.65} ${r * 0.35}`}
                                        stroke="#FFEA00"
                                        strokeWidth={1.3}
                                        strokeLinecap="round"
                                    />
                                    <Polygon
                                        points={`${r * 1.05},0 ${-r * 0.55},${-r * 0.85} ${-r * 0.95},0 ${-r * 0.55},${r * 0.85}`}
                                        fill={sn.color}
                                        stroke="#FFFFFF"
                                        strokeWidth={1.1}
                                    />
                                    <Circle cx={r * 0.05} cy={-r * 0.34} r={Math.max(1.3, r * 0.2)} fill="#FFF799" />
                                    <Circle cx={r * 0.05} cy={r * 0.34} r={Math.max(1.3, r * 0.2)} fill="#FFF799" />
                                </G>
                            </G>
                        );
                    })}
                </Svg>

                {/* 3. Animated Player Tokens */}
                {players.map((p) => {
                    if (p.forfeited) return null;
                    const pos = displayPositions[p.userId] ?? p.position ?? 0;
                    const sqGroup = stackInfo[pos] || [p.userId];
                    const sIdx = Math.max(0, sqGroup.indexOf(p.userId));
                    return (
                        <AnimatedToken
                            key={p.userId}
                            player={p}
                            position={pos}
                            stackIndex={sIdx}
                            stackTotal={sqGroup.length}
                            cellSize={cellSize}
                            isTurn={activeTurnUserId === p.userId}
                            reduceMotion={reduceMotion}
                        />
                    );
                })}
            </View>
        </View>
    );
};

const styles = StyleSheet.create({
    boardFrame: {
        borderWidth: 2,
        borderRadius: 14,
        overflow: 'hidden',
        shadowColor: '#8B5CF6',
        shadowOpacity: 0.32,
        shadowRadius: 18,
        elevation: 16,
    },
    tile: {
        position: 'relative',
        padding: 2,
    },
    tileNum: {
        position: 'absolute',
        top: 2,
        left: 3,
    },
    cornerTag: {
        position: 'absolute',
        bottom: 2,
        right: 3,
    },
});

export default SnakesLaddersBoardUI;
