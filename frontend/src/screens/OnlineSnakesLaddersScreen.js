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
import InGameOverlay from '../components/InGameOverlay';
import SnakesLaddersBoardUI from '../components/SnakesLaddersBoardUI';
import { useThemeVisuals } from '../context/ThemeContext';
import SocketService from '../services/socket';
import SoundService from '../services/SoundService';
import HapticService from '../services/HapticService';
import { useGameDisconnectHandler } from '../hooks/useGameDisconnectHandler';
import { PLAYER_DARKS } from '../utils/snakesLaddersRules';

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

const OnlineSnakesLaddersScreen = ({ route, navigation }) => {
    const { COLORS, reduceMotion } = useThemeVisuals();
    const insets = useSafeAreaInsets();
    const { width: SW, height: SH } = useWindowDimensions();

    const { room, playerName, isHost, gameState: initialGameState } = route.params;
    const myUserId = SocketService.userId;

    const [gameState, setGameState] = useState(initialGameState || null);
    const [displayPositions, setDisplayPositions] = useState(() =>
        Object.fromEntries((initialGameState?.players || []).map((p) => [p.userId, p.position || 0]))
    );
    const [diceDisplay, setDiceDisplay] = useState(initialGameState?.diceValue || 1);
    const [rollingColor, setRollingColor] = useState('#00F0FF');
    const [isAnimating, setIsAnimating] = useState(false);
    const [isRollingDie, setIsRollingDie] = useState(false);
    const [isSending, setIsSending] = useState(false);
    const [highlightedSquare, setHighlightedSquare] = useState(null);
    const [statusText, setStatusText] = useState('Match ready! Roll the dice.');
    const [showWinner, setShowWinner] = useState(false);

    const lastSeqRef = useRef(initialGameState?.rollSequence || 0);
    const timersRef = useRef([]);
    const shuffleRef = useRef(null);
    const dieAnim = useRef({
        x: new Animated.Value(0),
        y: new Animated.Value(0),
        scale: new Animated.Value(1),
        rot: new Animated.Value(0),
    }).current;

    const BOARD_SIZE = useMemo(() => {
        const availW = SW - insets.left - insets.right - 20;
        const availH = SH - insets.top - insets.bottom - 242;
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

    const playRollAnimation = useCallback(
        (finalVal, color, isLocalRoller, onLanded) => {
            setRollingColor(color || '#00F0FF');
            setIsRollingDie(true);
            SoundService.playTick();

            if (reduceMotion) {
                setDiceDisplay(finalVal);
                schedule(() => {
                    setIsRollingDie(false);
                    onLanded();
                }, 150);
                return;
            }

            const startX = BOARD_SIZE / 2;
            const startY = isLocalRoller ? BOARD_SIZE + 30 : -20;
            const endX = BOARD_SIZE / 2 + (Math.random() - 0.5) * 32;
            const endY = BOARD_SIZE / 2 + (Math.random() - 0.5) * 26;
            const fullTurns = (Math.random() > 0.5 ? 1 : -1) * 720;

            dieAnim.x.setValue(startX);
            dieAnim.y.setValue(startY);
            dieAnim.scale.setValue(1);
            dieAnim.rot.setValue(0);

            shuffleRef.current = setInterval(() => {
                setDiceDisplay(Math.floor(Math.random() * 6) + 1);
            }, 55);

            schedule(() => {
                if (shuffleRef.current) {
                    clearInterval(shuffleRef.current);
                    shuffleRef.current = null;
                }
                setDiceDisplay(finalVal);
                if (isLocalRoller) HapticService.impact('light');
            }, 330);

            Animated.sequence([
                Animated.parallel([
                    Animated.timing(dieAnim.x, { toValue: endX, duration: 290, easing: Easing.out(Easing.quad), useNativeDriver: USE_NATIVE_DRIVER }),
                    Animated.timing(dieAnim.y, { toValue: endY, duration: 290, easing: Easing.out(Easing.quad), useNativeDriver: USE_NATIVE_DRIVER }),
                    Animated.sequence([
                        Animated.timing(dieAnim.scale, { toValue: 1.38, duration: 145, useNativeDriver: USE_NATIVE_DRIVER }),
                        Animated.timing(dieAnim.scale, { toValue: 0.96, duration: 145, useNativeDriver: USE_NATIVE_DRIVER }),
                    ]),
                    Animated.timing(dieAnim.rot, { toValue: fullTurns * 0.85, duration: 290, useNativeDriver: USE_NATIVE_DRIVER }),
                ]),
                Animated.parallel([
                    Animated.timing(dieAnim.scale, { toValue: 1.06, duration: 110, useNativeDriver: USE_NATIVE_DRIVER }),
                    Animated.timing(dieAnim.rot, { toValue: fullTurns, duration: 110, useNativeDriver: USE_NATIVE_DRIVER }),
                ]),
                Animated.delay(240),
                Animated.parallel([
                    Animated.timing(dieAnim.x, { toValue: BOARD_SIZE / 2, duration: 210, easing: Easing.inOut(Easing.cubic), useNativeDriver: USE_NATIVE_DRIVER }),
                    Animated.timing(dieAnim.y, { toValue: BOARD_SIZE + 30, duration: 210, easing: Easing.inOut(Easing.cubic), useNativeDriver: USE_NATIVE_DRIVER }),
                    Animated.timing(dieAnim.scale, { toValue: 1, duration: 210, useNativeDriver: USE_NATIVE_DRIVER }),
                ]),
            ]).start(({ finished }) => {
                if (shuffleRef.current) {
                    clearInterval(shuffleRef.current);
                    shuffleRef.current = null;
                }
                if (!finished) return;
                setDiceDisplay(finalVal);
                setIsRollingDie(false);
                onLanded();
            });
        },
        [BOARD_SIZE, dieAnim, reduceMotion, schedule]
    );

    const processServerUpdate = useCallback(
        (nextState, msg) => {
            if (!nextState) return;
            setIsSending(false);

            const seq = nextState.rollSequence || 0;
            const lm = nextState.lastMove;

            if (seq > lastSeqRef.current && lm) {
                lastSeqRef.current = seq;
                clearAllTimers();
                setIsAnimating(true);

                const roller = nextState.players?.find((p) => p.userId === lm.userId);
                const isMe = lm.userId === myUserId;
                setStatusText(`${lm.playerName || 'Player'} rolls…`);

                playRollAnimation(lm.diceValue, roller?.color, isMe, () => {
                    const steps = Array.isArray(lm.steps) ? lm.steps : [];
                    const hopMs = 185;

                    steps.forEach((sq, idx) => {
                        schedule(() => {
                            setDisplayPositions((prev) => ({ ...prev, [lm.userId]: sq }));
                            SoundService.playTick();
                        }, idx * hopMs);
                    });

                    const afterHops = steps.length * hopMs + 70;
                    schedule(() => {
                        const hasPortal = lm.eventType === 'ladder' || lm.eventType === 'snake';
                        if (hasPortal) {
                            setHighlightedSquare(lm.landedSquare);
                            if (lm.eventType === 'ladder') {
                                SoundService.playCorrect();
                                if (isMe) HapticService.correctAnswer();
                            } else {
                                SoundService.playWrong();
                                if (isMe) HapticService.wrongAnswer();
                            }
                        } else if (lm.eventType === 'triple-six') {
                            SoundService.playWrong();
                        }

                        schedule(
                            () => {
                                setGameState(nextState);
                                setDisplayPositions(
                                    Object.fromEntries(
                                        (nextState.players || []).map((p) => [p.userId, p.position || 0])
                                    )
                                );
                                setHighlightedSquare(lm.finalSquare || null);
                                if (msg) setStatusText(msg);

                                if (nextState.phase === 'finished' || nextState.winner) {
                                    if (nextState.winner === myUserId) {
                                        SoundService.playWinner();
                                        HapticService.winner();
                                    }
                                    setShowWinner(true);
                                }
                                setIsAnimating(false);
                            },
                            hasPortal ? 300 : 40
                        );
                    }, afterHops);
                });
                return;
            }

            // Direct snapshot / reconnect sync
            setGameState(nextState);
            setDisplayPositions(
                Object.fromEntries((nextState.players || []).map((p) => [p.userId, p.position || 0]))
            );
            if (nextState.diceValue) setDiceDisplay(nextState.diceValue);
            if (msg) setStatusText(msg);
            if (nextState.phase === 'finished' || nextState.winner) {
                setShowWinner(true);
            }
        },
        [clearAllTimers, myUserId, playRollAnimation, schedule]
    );

    const handleStateSync = useCallback(
        (data) => {
            if (data?.gameState) {
                lastSeqRef.current = data.gameState.rollSequence || lastSeqRef.current;
                processServerUpdate(data.gameState, null);
            }
        },
        [processServerUpdate]
    );

    useGameDisconnectHandler({
        navigation,
        room,
        playerName,
        exitScreen: 'Lobby',
        exitParams: { room, isHost },
        onStateSync: handleStateSync,
    });

    useEffect(() => {
        const onUpdate = (data) => processServerUpdate(data?.gameState, data?.message);
        const onOver = (data) => processServerUpdate(data?.gameState, data?.message);
        const onSync = (data) => {
            const gs = data?.gameState || data;
            if (gs && (data?.gameType === 'snakes-ladders' || gs.type === 'snakes-ladders')) {
                lastSeqRef.current = gs.rollSequence || lastSeqRef.current;
                processServerUpdate(gs, null);
            }
        };
        const onError = (err) => {
            setIsSending(false);
            if (err?.message) setStatusText(err.message);
        };

        SocketService.on('snakes-state-update', onUpdate);
        SocketService.on('snakes-game-over', onOver);
        SocketService.on('game-state-sync', onSync);
        SocketService.on('error', onError);

        if (!initialGameState) {
            SocketService.sendGameAction(room.id, 'snakes-get-state', {}).catch(() => {});
        }

        return () => {
            SocketService.off('snakes-state-update', onUpdate);
            SocketService.off('snakes-game-over', onOver);
            SocketService.off('game-state-sync', onSync);
            SocketService.off('error', onError);
        };
    }, [initialGameState, processServerUpdate, room.id]);

    const playersList = useMemo(() => gameState?.players || [], [gameState?.players]);
    const activePlayer = playersList[gameState?.currentTurnIndex ?? 0] || playersList[0];
    const isMyTurn = Boolean(gameState && gameState.currentTurnUserId === myUserId);
    const canRoll = isMyTurn && gameState?.phase === 'rolling' && !isAnimating && !isSending;

    const handleRoll = async () => {
        if (!canRoll) return;
        setIsSending(true);
        HapticService.impact('medium');
        try {
            await SocketService.sendGameAction(room.id, 'snakes-roll-dice', {});
        } catch (err) {
            setIsSending(false);
            setStatusText(err?.message || 'Roll failed — tap again');
        }
    };

    const winnerPlayer = playersList.find((p) => p.userId === gameState?.winner);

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

            <InGameOverlay
                room={room}
                playerName={playerName}
                navigation={navigation}
                gameName="Snakes & Ladders"
            />

            {/* Header */}
            <View style={styles.header}>
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.iconBtn}>
                    <Ionicons name="chevron-back" size={22} color="#CBD5E1" />
                </TouchableOpacity>
                <View style={{ alignItems: 'center' }}>
                    <NeonText size={18} weight="bold" glow>
                        SNAKES & LADDERS
                    </NeonText>
                    <NeonText size={9} color={COLORS.neonCyan} weight="bold" style={{ letterSpacing: 1 }}>
                        ONLINE • ROOM {room?.id || ''}
                    </NeonText>
                </View>
                <View style={{ width: 36 }} />
            </View>

            {/* Player Position Strip */}
            <View style={styles.scoreStrip}>
                {playersList.map((p) => {
                    const isTurn = !gameState?.winner && gameState?.currentTurnUserId === p.userId;
                    const shownPos = displayPositions[p.userId] ?? p.position ?? 0;
                    return (
                        <View
                            key={p.userId}
                            style={[
                                styles.playerChip,
                                {
                                    borderColor: isTurn ? p.color : p.color + '44',
                                    backgroundColor: isTurn
                                        ? p.darkBg || PLAYER_DARKS[p.seatIdx || 0]
                                        : 'rgba(255,255,255,0.04)',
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

            {/* Board */}
            <View style={styles.boardArea}>
                <View style={{ position: 'relative' }}>
                    <SnakesLaddersBoardUI
                        boardSize={BOARD_SIZE}
                        players={playersList}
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
                                <NeonDie value={diceDisplay} size={DIE_SIZE} color={rollingColor} />
                            </Animated.View>
                        </View>
                    )}
                </View>
            </View>

            {/* Bottom Docked Dice Roller */}
            <View style={styles.bottomBar}>
                <TouchableOpacity
                    activeOpacity={0.82}
                    disabled={!canRoll}
                    onPress={handleRoll}
                    style={[
                        styles.rollTray,
                        {
                            borderColor: activePlayer?.color || COLORS.neonCyan,
                            backgroundColor: activePlayer?.darkBg || '#111827',
                            opacity: canRoll ? 1 : 0.72,
                        },
                    ]}
                >
                    <View style={[isRollingDie && !reduceMotion && { opacity: 0 }]}>
                        <NeonDie value={diceDisplay} size={DIE_SIZE} color={activePlayer?.color || COLORS.neonCyan} />
                    </View>
                    <View style={{ marginLeft: 12 }}>
                        <NeonText size={14} weight="bold" color={activePlayer?.color || COLORS.white}>
                            {isRollingDie
                                ? 'ROLLING…'
                                : canRoll
                                    ? 'TAP TO ROLL DICE'
                                    : isMyTurn
                                        ? 'MOVING…'
                                        : `WAITING FOR ${(activePlayer?.name || 'PLAYER').toUpperCase()}…`}
                        </NeonText>
                        <NeonText size={11} color="#94A3B8">
                            {isMyTurn ? 'Your turn • Roll 6 for bonus turn' : `${activePlayer?.name || 'Opponent'}'s turn`}
                        </NeonText>
                    </View>
                </TouchableOpacity>
            </View>

            {/* Victory Modal */}
            <Modal visible={showWinner} transparent animationType="fade" onRequestClose={() => { clearAllTimers(); navigation.navigate('Lobby', { room, isHost }); }}>
                <View style={styles.modalBackdrop}>
                    <GlassView
                        material="sheet"
                        radius={24}
                        style={[styles.modalCard, { borderColor: winnerPlayer?.color || '#FFD700' }]}
                    >
                        <Ionicons name="trophy" size={56} color={winnerPlayer?.color || '#FFD700'} style={{ marginBottom: 8 }} />
                        <NeonText size={24} weight="bold" glow color={winnerPlayer?.color || '#FFD700'} style={{ textAlign: 'center' }}>
                            {`${(winnerPlayer?.name || 'PLAYER').toUpperCase()} WINS!`}
                        </NeonText>
                        <NeonText size={13} color="#94A3B8" style={{ marginTop: 6, marginBottom: 20 }}>
                            First to conquer square 100!
                        </NeonText>
                        <NeonButton
                            title="RETURN TO LOBBY"
                            onPress={() => {
                                clearAllTimers();
                                navigation.navigate('Lobby', { room, isHost });
                            }}
                            style={{ width: '100%' }}
                        />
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
        minWidth: 260,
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

export default OnlineSnakesLaddersScreen;
