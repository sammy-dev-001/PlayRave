import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
    View,
    StyleSheet,
    TouchableOpacity,
    Animated,
    Easing,
    Modal,
    StatusBar,
    Platform,
    useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import NeonText from '../components/NeonText';
import NeonButton from '../components/NeonButton';
import GlassView from '../components/GlassView';
import SnakesLaddersBoardUI from '../components/SnakesLaddersBoardUI';
import { useThemeVisuals } from '../context/ThemeContext';
import SoundService from '../services/SoundService';
import HapticService from '../services/HapticService';
import {
    PLAYER_COLORS,
    PLAYER_DARKS,
    COLOR_NAMES,
    resolveRollMovement,
} from '../utils/snakesLaddersRules';

const USE_NATIVE_DRIVER = Platform.OS !== 'web';

const DIE_DOTS = {
    1: [[50, 50]],
    2: [[25, 25], [75, 75]],
    3: [[25, 25], [50, 50], [75, 75]],
    4: [[25, 25], [25, 75], [75, 25], [75, 75]],
    5: [[25, 25], [25, 75], [50, 50], [75, 25], [75, 75]],
    6: [[25, 25], [25, 75], [50, 25], [50, 75], [75, 25], [75, 75]],
};

const NeonDie = ({ value, size, color }) => (
    <View
        style={{
            width: size,
            height: size,
            borderRadius: 12,
            backgroundColor: '#0A0A1A',
            borderWidth: 2.2,
            borderColor: color,
            shadowColor: color,
            shadowOpacity: 0.8,
            shadowRadius: 12,
            elevation: 10,
            position: 'relative',
        }}
    >
        {(DIE_DOTS[value] || DIE_DOTS[1]).map(([top, left], i) => (
            <View
                key={i}
                style={{
                    position: 'absolute',
                    width: size * 0.17,
                    height: size * 0.17,
                    borderRadius: 50,
                    backgroundColor: color,
                    top: `${top}%`,
                    left: `${left}%`,
                    transform: [{ translateX: -size * 0.085 }, { translateY: -size * 0.085 }],
                    shadowColor: color,
                    shadowOpacity: 1,
                    shadowRadius: 4,
                }}
            />
        ))}
    </View>
);

const buildDefaultRoster = (players = [], isSinglePlayer = true) => {
    if (isSinglePlayer) {
        return [
            { userId: 'human_0', name: players[0]?.name || 'You', isAI: false, seatIdx: 0, color: PLAYER_COLORS[0], darkBg: PLAYER_DARKS[0], colorName: COLOR_NAMES[0] },
            { userId: 'bot_1', name: 'Bot 1', isAI: true, seatIdx: 1, color: PLAYER_COLORS[1], darkBg: PLAYER_DARKS[1], colorName: COLOR_NAMES[1] },
        ];
    }
    return players.slice(0, 4).map((p, idx) => ({
        userId: `human_${idx}`,
        name: p.name || `Player ${idx + 1}`,
        isAI: false,
        seatIdx: idx,
        color: PLAYER_COLORS[idx],
        darkBg: PLAYER_DARKS[idx],
        colorName: COLOR_NAMES[idx],
    }));
};

const SnakesLaddersScreen = ({ route, navigation }) => {
    const { COLORS, reduceMotion } = useThemeVisuals();
    const insets = useSafeAreaInsets();
    const { width: SW, height: SH } = useWindowDimensions();

    const { players = [], isSinglePlayer = true, roster: initialRoster } = route.params || {};

    const initialPlayers = useMemo(() => {
        const base = initialRoster?.length >= 2 ? initialRoster : buildDefaultRoster(players, isSinglePlayer);
        return base.map((p, idx) => ({
            ...p,
            darkBg: p.darkBg || PLAYER_DARKS[idx % 4],
            position: 0,
        }));
    }, [initialRoster, isSinglePlayer, players]);

    const [racers, setRacers] = useState(initialPlayers);
    const [displayPositions, setDisplayPositions] = useState(() =>
        Object.fromEntries(initialPlayers.map((p) => [p.userId, 0]))
    );
    const [turnIdx, setTurnIdx] = useState(0);
    const [consecutiveSixes, setConsecutiveSixes] = useState(0);
    const [diceValue, setDiceValue] = useState(1);
    const [isBusy, setIsBusy] = useState(false);
    const [isRollingDie, setIsRollingDie] = useState(false);
    const [highlightedSquare, setHighlightedSquare] = useState(null);
    const [statusText, setStatusText] = useState(`${initialPlayers[0].name}'s turn! Tap to roll.`);
    const [winner, setWinner] = useState(null);

    const racersRef = useRef(racers);
    racersRef.current = racers;
    const sixesRef = useRef(consecutiveSixes);
    sixesRef.current = consecutiveSixes;

    const timersRef = useRef([]);
    const shuffleRef = useRef(null);
    const dieAnim = useRef({
        x: new Animated.Value(0),
        y: new Animated.Value(0),
        scale: new Animated.Value(1),
        rot: new Animated.Value(0),
    }).current;

    // Responsive viewport-locked sizing
    const BOARD_SIZE = useMemo(() => {
        const availW = SW - insets.left - insets.right - 20;
        const availH = SH - insets.top - insets.bottom - 235;
        const raw = Math.max(240, Math.min(availW, availH, 500));
        return Math.floor(raw / 10) * 10;
    }, [SW, SH, insets.top, insets.bottom, insets.left, insets.right]);

    const DIE_SIZE = 46;

    const clearAllTimers = useCallback(() => {
        timersRef.current.forEach(clearTimeout);
        timersRef.current = [];
        if (shuffleRef.current) {
            clearInterval(shuffleRef.current);
            shuffleRef.current = null;
        }
    }, []);

    const schedule = useCallback((fn, ms) => {
        const id = setTimeout(() => {
            timersRef.current = timersRef.current.filter((t) => t !== id);
            fn();
        }, ms);
        timersRef.current.push(id);
        return id;
    }, []);

    useEffect(() => () => clearAllTimers(), [clearAllTimers]);

    const handleExit = useCallback(() => {
        clearAllTimers();
        if (typeof navigation.popTo === 'function') {
            try {
                navigation.popTo('LocalGameSelection', { players, isSinglePlayer });
                return;
            } catch (_) {
                // fallback
            }
        }
        navigation.goBack();
    }, [clearAllTimers, isSinglePlayer, navigation, players]);

    const playTabletopRoll = useCallback(
        (finalVal, isAI, onLanded) => {
            setIsRollingDie(true);
            if (!isAI) HapticService.impact('medium');
            SoundService.playTick();

            if (reduceMotion) {
                setDiceValue(finalVal);
                schedule(() => {
                    setIsRollingDie(false);
                    onLanded();
                }, 160);
                return;
            }

            const startX = BOARD_SIZE / 2;
            const startY = BOARD_SIZE + 34;
            const endX = BOARD_SIZE / 2 + (Math.random() - 0.5) * 34;
            const endY = BOARD_SIZE / 2 + (Math.random() - 0.5) * 28;
            const spinDir = Math.random() > 0.5 ? 1 : -1;
            const fullTurns = spinDir * 720;

            dieAnim.x.setValue(startX);
            dieAnim.y.setValue(startY);
            dieAnim.scale.setValue(1);
            dieAnim.rot.setValue(0);

            shuffleRef.current = setInterval(() => {
                setDiceValue(Math.floor(Math.random() * 6) + 1);
            }, 55);

            schedule(() => {
                if (shuffleRef.current) {
                    clearInterval(shuffleRef.current);
                    shuffleRef.current = null;
                }
                setDiceValue(finalVal);
                if (!isAI) HapticService.impact('light');
            }, 340);

            Animated.sequence([
                Animated.parallel([
                    Animated.timing(dieAnim.x, { toValue: endX, duration: 300, easing: Easing.out(Easing.quad), useNativeDriver: USE_NATIVE_DRIVER }),
                    Animated.timing(dieAnim.y, { toValue: endY, duration: 300, easing: Easing.out(Easing.quad), useNativeDriver: USE_NATIVE_DRIVER }),
                    Animated.sequence([
                        Animated.timing(dieAnim.scale, { toValue: 1.38, duration: 150, useNativeDriver: USE_NATIVE_DRIVER }),
                        Animated.timing(dieAnim.scale, { toValue: 0.96, duration: 150, useNativeDriver: USE_NATIVE_DRIVER }),
                    ]),
                    Animated.timing(dieAnim.rot, { toValue: fullTurns * 0.85, duration: 300, useNativeDriver: USE_NATIVE_DRIVER }),
                ]),
                Animated.parallel([
                    Animated.timing(dieAnim.scale, { toValue: 1.08, duration: 120, useNativeDriver: USE_NATIVE_DRIVER }),
                    Animated.timing(dieAnim.rot, { toValue: fullTurns, duration: 120, useNativeDriver: USE_NATIVE_DRIVER }),
                ]),
                Animated.delay(260),
                Animated.parallel([
                    Animated.timing(dieAnim.x, { toValue: startX, duration: 220, easing: Easing.inOut(Easing.cubic), useNativeDriver: USE_NATIVE_DRIVER }),
                    Animated.timing(dieAnim.y, { toValue: startY, duration: 220, easing: Easing.inOut(Easing.cubic), useNativeDriver: USE_NATIVE_DRIVER }),
                    Animated.timing(dieAnim.scale, { toValue: 1, duration: 220, useNativeDriver: USE_NATIVE_DRIVER }),
                ]),
            ]).start(({ finished }) => {
                if (shuffleRef.current) {
                    clearInterval(shuffleRef.current);
                    shuffleRef.current = null;
                }
                if (!finished) return;
                setDiceValue(finalVal);
                setIsRollingDie(false);
                onLanded();
            });
        },
        [BOARD_SIZE, dieAnim, reduceMotion, schedule]
    );

    const executeTurn = useCallback(
        (activeIndex) => {
            const list = racersRef.current;
            const player = list[activeIndex];
            if (!player) return;

            setIsBusy(true);
            setHighlightedSquare(null);
            const rolled = Math.floor(Math.random() * 6) + 1;
            setStatusText(`${player.name} rolls…`);

            playTabletopRoll(rolled, player.isAI, () => {
                const nextSixes = rolled === 6 ? sixesRef.current + 1 : 0;

                if (nextSixes >= 3) {
                    setConsecutiveSixes(0);
                    const nextTurn = (activeIndex + 1) % list.length;
                    setStatusText(`${player.name} rolled three 6s! Turn forfeited.`);
                    SoundService.playWrong();
                    schedule(() => {
                        setTurnIdx(nextTurn);
                        setStatusText(`${list[nextTurn].name}'s turn!`);
                        setIsBusy(false);
                    }, 850);
                    return;
                }

                setConsecutiveSixes(nextSixes);
                const move = resolveRollMovement(player.position, rolled);
                const hopMs = 195;

                // Animate step-by-step hops
                move.steps.forEach((sq, idx) => {
                    schedule(() => {
                        setDisplayPositions((prev) => ({ ...prev, [player.userId]: sq }));
                        SoundService.playTick();
                    }, idx * hopMs);
                });

                const afterHopsMs = move.steps.length * hopMs + 80;
                schedule(() => {
                    const hasPortal = move.eventType === 'ladder' || move.eventType === 'snake';
                    if (hasPortal) {
                        setHighlightedSquare(move.landedSquare);
                        if (move.eventType === 'ladder') {
                            setStatusText(`⚡ LADDER! ${player.name} climbs ${move.landedSquare} → ${move.finalSquare}!`);
                            SoundService.playCorrect();
                            if (!player.isAI) HapticService.correctAnswer();
                        } else {
                            setStatusText(`🐍 SNAKE BITE! ${player.name} slides ${move.landedSquare} → ${move.finalSquare}!`);
                            SoundService.playWrong();
                            if (!player.isAI) HapticService.wrongAnswer();
                        }
                    }

                    schedule(
                        () => {
                            setDisplayPositions((prev) => ({ ...prev, [player.userId]: move.finalSquare }));
                            const updated = list.map((p, i) =>
                                i === activeIndex ? { ...p, position: move.finalSquare } : p
                            );
                            setRacers(updated);
                            setHighlightedSquare(move.finalSquare);

                            if (move.finalSquare === 100) {
                                setWinner(player);
                                setStatusText(`👑 ${player.name} reached 100!`);
                                SoundService.playWinner();
                                HapticService.winner();
                                setIsBusy(false);
                                return;
                            }

                            if (rolled === 6) {
                                setStatusText(`${player.name} rolled a 6 — roll again!`);
                                schedule(() => setIsBusy(false), 320);
                            } else {
                                const nextTurn = (activeIndex + 1) % updated.length;
                                setConsecutiveSixes(0);
                                setTurnIdx(nextTurn);
                                if (!hasPortal) {
                                    setStatusText(
                                        move.bounced
                                            ? `${player.name} bounced from 100 to ${move.finalSquare}! ${updated[nextTurn].name}'s turn.`
                                            : `${updated[nextTurn].name}'s turn! Tap to roll.`
                                    );
                                }
                                schedule(() => setIsBusy(false), 260);
                            }
                        },
                        hasPortal ? 320 : 40
                    );
                }, afterHopsMs);
            });
        },
        [playTabletopRoll, schedule]
    );

    // Trigger AI turn automatically
    useEffect(() => {
        if (winner || isBusy) return;
        const current = racers[turnIdx];
        if (!current?.isAI) return;

        const id = schedule(() => {
            executeTurn(turnIdx);
        }, 550);
        return () => clearTimeout(id);
    }, [executeTurn, isBusy, racers, schedule, turnIdx, winner]);

    const handleRestart = () => {
        clearAllTimers();
        const resetList = initialPlayers.map((p) => ({ ...p, position: 0 }));
        setRacers(resetList);
        setDisplayPositions(Object.fromEntries(resetList.map((p) => [p.userId, 0])));
        setTurnIdx(0);
        setConsecutiveSixes(0);
        setDiceValue(1);
        setIsBusy(false);
        setIsRollingDie(false);
        setHighlightedSquare(null);
        setWinner(null);
        setStatusText(`${resetList[0].name}'s turn! Tap to roll.`);
        SoundService.playGameStart();
    };

    const activePlayer = racers[turnIdx] || racers[0];
    const canHumanRoll = !winner && !isBusy && !activePlayer?.isAI;

    return (
        <View
            style={[
                styles.screen,
                {
                    paddingTop: insets.top,
                    paddingBottom: insets.bottom,
                    paddingLeft: insets.left,
                    paddingRight: insets.right,
                },
            ]}
        >
            <StatusBar barStyle="light-content" translucent backgroundColor="transparent" />
            <LinearGradient
                colors={['#070714', '#0D0B21', '#070714']}
                style={StyleSheet.absoluteFill}
                pointerEvents="none"
            />

            {/* Header */}
            <View style={styles.header}>
                <TouchableOpacity onPress={handleExit} style={styles.iconBtn}>
                    <Ionicons name="chevron-back" size={22} color="#CBD5E1" />
                </TouchableOpacity>
                <View style={{ alignItems: 'center' }}>
                    <NeonText size={18} weight="bold" glow>
                        SNAKES & LADDERS
                    </NeonText>
                    <NeonText size={9} color={COLORS.neonCyan} weight="bold" style={{ letterSpacing: 1 }}>
                        RACE TO 100
                    </NeonText>
                </View>
                <TouchableOpacity onPress={handleRestart} style={styles.iconBtn}>
                    <Ionicons name="refresh-outline" size={20} color="#CBD5E1" />
                </TouchableOpacity>
            </View>

            {/* Player Position Strip */}
            <View style={styles.scoreStrip}>
                {racers.map((p, idx) => {
                    const isTurn = !winner && idx === turnIdx;
                    const shownPos = displayPositions[p.userId] ?? p.position;
                    return (
                        <View
                            key={p.userId}
                            style={[
                                styles.playerChip,
                                {
                                    borderColor: isTurn ? p.color : p.color + '44',
                                    backgroundColor: isTurn ? p.darkBg : 'rgba(255,255,255,0.04)',
                                },
                            ]}
                        >
                            <View style={styles.chipTop}>
                                <View style={[styles.dot, { backgroundColor: p.color }]} />
                                <NeonText size={11} weight="bold" color={isTurn ? p.color : '#E2E8F0'} numberOfLines={1} style={{ flex: 1 }}>
                                    {p.name}
                                </NeonText>
                            </View>
                            <NeonText size={14} weight="bold" color={p.color}>
                                {shownPos === 0 ? 'START' : `#${shownPos}`}
                            </NeonText>
                        </View>
                    );
                })}
            </View>

            {/* Status Line */}
            <NeonText size={12} weight="bold" color={activePlayer?.color || COLORS.neonCyan} style={styles.statusLine} numberOfLines={1}>
                {statusText}
            </NeonText>

            {/* 10x10 Board + Tabletop Roll-Out Die */}
            <View style={styles.boardArea}>
                <View style={{ position: 'relative' }}>
                    <SnakesLaddersBoardUI
                        boardSize={BOARD_SIZE}
                        players={racers}
                        displayPositions={displayPositions}
                        activeTurnUserId={activePlayer?.userId}
                        highlightedSquare={highlightedSquare}
                    />

                    {isRollingDie && !reduceMotion && (
                        <View style={StyleSheet.absoluteFill} pointerEvents="none">
                            <Animated.View
                                style={{
                                    position: 'absolute',
                                    left: -DIE_SIZE / 2,
                                    top: -DIE_SIZE / 2,
                                    transform: [
                                        { translateX: dieAnim.x },
                                        { translateY: dieAnim.y },
                                        { scale: dieAnim.scale },
                                        {
                                            rotate: dieAnim.rot.interpolate({
                                                inputRange: [-1080, 1080],
                                                outputRange: ['-1080deg', '1080deg'],
                                            }),
                                        },
                                    ],
                                }}
                            >
                                <NeonDie value={diceValue} size={DIE_SIZE} color={activePlayer?.color || COLORS.neonCyan} />
                            </Animated.View>
                        </View>
                    )}
                </View>
            </View>

            {/* Bottom Docked Dice Roller */}
            <View style={styles.bottomBar}>
                <TouchableOpacity
                    activeOpacity={0.82}
                    disabled={!canHumanRoll}
                    onPress={() => executeTurn(turnIdx)}
                    style={[
                        styles.rollTray,
                        {
                            borderColor: activePlayer?.color || COLORS.neonCyan,
                            backgroundColor: activePlayer?.darkBg || '#111827',
                            opacity: canHumanRoll ? 1 : 0.72,
                        },
                    ]}
                >
                    <View style={[isRollingDie && !reduceMotion && { opacity: 0 }]}>
                        <NeonDie value={diceValue} size={DIE_SIZE} color={activePlayer?.color || COLORS.neonCyan} />
                    </View>
                    <View style={{ marginLeft: 12 }}>
                        <NeonText size={14} weight="bold" color={activePlayer?.color || COLORS.white}>
                            {isRollingDie
                                ? 'ROLLING…'
                                : activePlayer?.isAI
                                    ? `${activePlayer.name.toUpperCase()} ROLLING…`
                                    : canHumanRoll
                                        ? 'TAP TO ROLL DICE'
                                        : 'MOVING…'}
                        </NeonText>
                        <NeonText size={11} color="#94A3B8">
                            {activePlayer?.name} • Roll 6 for bonus turn
                        </NeonText>
                    </View>
                </TouchableOpacity>
            </View>

            {/* Victory Modal */}
            <Modal visible={Boolean(winner)} transparent animationType="fade" onRequestClose={handleExit}>
                <View style={styles.modalBackdrop}>
                    <GlassView
                        material="sheet"
                        radius={24}
                        style={[styles.modalCard, { borderColor: winner?.color || '#FFD700' }]}
                    >
                        <Ionicons name="trophy" size={56} color={winner?.color || '#FFD700'} style={{ marginBottom: 8 }} />
                        <NeonText size={24} weight="bold" glow color={winner?.color || '#FFD700'} style={{ textAlign: 'center' }}>
                            {`${(winner?.name || 'PLAYER').toUpperCase()} WINS!`}
                        </NeonText>
                        <NeonText size={13} color="#94A3B8" style={{ marginTop: 6, marginBottom: 20 }}>
                            First to conquer square 100!
                        </NeonText>
                        <View style={{ width: '100%', gap: 10 }}>
                            <NeonButton title="PLAY AGAIN" onPress={handleRestart} style={{ width: '100%' }} />
                            <NeonButton title="EXIT TO GAMES" variant="secondary" onPress={handleExit} style={{ width: '100%' }} />
                        </View>
                    </GlassView>
                </View>
            </Modal>
        </View>
    );
};

const styles = StyleSheet.create({
    screen: {
        flex: 1,
        backgroundColor: '#070714',
        ...Platform.select({
            web: { height: '100%', minHeight: 0, maxHeight: '100%' },
            default: {},
        }),
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 14,
        paddingVertical: 6,
    },
    iconBtn: {
        width: 36,
        height: 36,
        borderRadius: 18,
        backgroundColor: 'rgba(255,255,255,0.06)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    scoreStrip: {
        flexDirection: 'row',
        paddingHorizontal: 12,
        gap: 8,
        marginBottom: 4,
    },
    playerChip: {
        flex: 1,
        borderWidth: 1.5,
        borderRadius: 12,
        paddingHorizontal: 8,
        paddingVertical: 5,
        alignItems: 'center',
    },
    chipTop: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        width: '100%',
        justifyContent: 'center',
    },
    dot: {
        width: 7,
        height: 7,
        borderRadius: 3.5,
    },
    statusLine: {
        textAlign: 'center',
        paddingHorizontal: 16,
        marginVertical: 3,
    },
    boardArea: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
    },
    bottomBar: {
        paddingHorizontal: 16,
        paddingVertical: 8,
        alignItems: 'center',
    },
    rollTray: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 18,
        paddingVertical: 9,
        borderRadius: 18,
        borderWidth: 1.8,
        minWidth: 250,
        justifyContent: 'center',
    },
    modalBackdrop: {
        flex: 1,
        backgroundColor: 'rgba(4,6,16,0.84)',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 24,
    },
    modalCard: {
        width: '100%',
        maxWidth: 360,
        padding: 26,
        alignItems: 'center',
        borderWidth: 2,
        backgroundColor: '#0E0E22',
    },
});

export default SnakesLaddersScreen;
