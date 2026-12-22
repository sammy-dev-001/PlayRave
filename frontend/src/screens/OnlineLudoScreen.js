import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
    View,
    StyleSheet,
    TouchableOpacity,
    Animated,
    Easing,
    Modal,
    StatusBar,
    Text,
    Platform,
    useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import NeonText from '../components/NeonText';
import NeonButton from '../components/NeonButton';
import InGameOverlay from '../components/InGameOverlay';
import { useThemeVisuals } from '../context/ThemeContext';
import HapticService from '../services/HapticService';
import SoundService from '../services/SoundService';
import SocketService from '../services/socket';
import { useGameDisconnectHandler } from '../hooks/useGameDisconnectHandler';
import {
    LUDO_RAVE_THEME,
    LUDO_STACK_OFFSETS,
    LUDO_MID_SAFE_STAR_COLORS,
    LudoHomeBase,
    LudoCenterGoal,
    LudoTrackTile,
    NeonStarToken,
} from '../components/LudoBoardUI';

const USE_NATIVE_DRIVER = Platform.OS !== 'web';
const GRID = 15;
const DOCK_H = 66;

const PLAYER_COLOR = ['#FF007F', '#00FFFF', '#FFD700', '#39FF14']; // 0:Pink, 1:Cyan, 2:Yellow, 3:Green
const PLAYER_DARK = ['#330018', '#003038', '#332b00', '#0e2200'];
const COLOR_NAMES = ['Pink', 'Cyan', 'Yellow', 'Green'];

// 52-cell outer track coordinates [row, col] (clockwise)
const MAIN_TRACK = [
    // 0-5: col 6, rows 14 -> 9 (P0 entry)
    [14, 6], [13, 6], [12, 6], [11, 6], [10, 6], [9, 6],
    // 6-12: row 8 going left
    [8, 5], [8, 4], [8, 3], [8, 2], [8, 1], [8, 0], [7, 0],
    // 13-18: row 6 going right (P1 entry)
    [6, 0], [6, 1], [6, 2], [6, 3], [6, 4], [6, 5],
    // 19-24: col 6, rows 5 -> 0
    [5, 6], [4, 6], [3, 6], [2, 6], [1, 6], [0, 6],
    // 25-26: top turn
    [0, 7], [0, 8],
    // 27-31: col 8, rows 1 -> 5 (P2 entry at [0,8])
    [1, 8], [2, 8], [3, 8], [4, 8], [5, 8],
    // 32-38: row 6 going right
    [6, 9], [6, 10], [6, 11], [6, 12], [6, 13], [6, 14], [7, 14],
    // 39-44: row 8 going left (P3 entry)
    [8, 14], [8, 13], [8, 12], [8, 11], [8, 10], [8, 9],
    // 45-51: col 8, rows 9 -> 14 + turn
    [9, 8], [10, 8], [11, 8], [12, 8], [13, 8], [14, 8], [14, 7],
];

const PLAYER_START = [0, 13, 26, 39];
const SAFE_INDICES = new Set([0, 8, 13, 21, 26, 34, 39, 47]);

const HOME_COLS = [
    [[13, 7], [12, 7], [11, 7], [10, 7], [9, 7]], // 0: Pink
    [[7, 1], [7, 2], [7, 3], [7, 4], [7, 5]],     // 1: Cyan
    [[1, 7], [2, 7], [3, 7], [4, 7], [5, 7]],     // 2: Yellow
    [[7, 13], [7, 12], [7, 11], [7, 10], [7, 9]], // 3: Green
];

const CENTER = [7, 7];

const HOME_CORNERS = [
    { r: 9, c: 0 }, // 0: Pink bottom-left
    { r: 0, c: 0 }, // 1: Cyan top-left
    { r: 0, c: 9 }, // 2: Yellow top-right
    { r: 9, c: 9 }, // 3: Green bottom-right
];

const TOKEN_OFFSETS = [
    { r: 1, c: 1 }, { r: 1, c: 4 },
    { r: 4, c: 1 }, { r: 4, c: 4 },
];

const DOTS = {
    1: [[50, 50]],
    2: [[25, 25], [75, 75]],
    3: [[25, 25], [50, 50], [75, 75]],
    4: [[25, 25], [25, 75], [75, 25], [75, 75]],
    5: [[25, 25], [25, 75], [50, 50], [75, 25], [75, 75]],
    6: [[25, 25], [25, 75], [50, 25], [50, 75], [75, 25], [75, 75]],
};

const tokenKey = (seat, id) => `${seat}_${id}`;

const getTokenCell = (token) => {
    if (token.finished) return CENTER;
    const seat = token.seat;
    if (token.pos === -1) {
        const c = HOME_CORNERS[seat];
        const o = TOKEN_OFFSETS[token.id];
        return [c.r + o.r, c.c + o.c];
    }
    if (token.homePos >= 0) {
        if (token.homePos >= 5) return CENTER;
        return HOME_COLS[seat][token.homePos];
    }
    return MAIN_TRACK[(PLAYER_START[seat] + token.pos) % 52];
};

const Die = ({ value, size, color, selected, used, style }) => (
    <View
        style={[
            {
                width: size,
                height: size,
                borderRadius: 12,
                backgroundColor: '#0a0a1a',
                borderWidth: selected ? 3 : 2,
                borderColor: selected ? '#FFD700' : used ? '#333' : color,
                opacity: used ? 0.3 : 1,
                shadowColor: selected ? '#FFD700' : color,
                shadowOpacity: selected ? 1 : 0.7,
                shadowRadius: selected ? 18 : 10,
                elevation: selected ? 18 : 8,
                position: 'relative',
            },
            style,
        ]}
    >
        {!used &&
            (DOTS[value] || DOTS[1]).map(([top, left], i) => (
                <View
                    key={i}
                    style={{
                        position: 'absolute',
                        width: size * 0.17,
                        height: size * 0.17,
                        borderRadius: 50,
                        backgroundColor: selected ? '#FFD700' : color,
                        top: `${top}%`,
                        left: `${left}%`,
                        transform: [{ translateX: -size * 0.085 }, { translateY: -size * 0.085 }],
                        shadowColor: color,
                        shadowOpacity: 1,
                        shadowRadius: 5,
                        elevation: 6,
                    }}
                />
            ))}
    </View>
);

const OnlineLudoScreen = ({ route, navigation }) => {
    const { reduceMotion } = useThemeVisuals();
    const insets = useSafeAreaInsets();
    const { width: SW, height: SH } = useWindowDimensions();

    const BOARD_PX = useMemo(() => {
        const maxW = SW - 16 - insets.left - insets.right;
        const maxH = SH - insets.top - insets.bottom - (DOCK_H * 2 + 132);
        return Math.max(240, Math.floor(Math.min(maxW, maxH, 460)));
    }, [SW, SH, insets.top, insets.bottom, insets.left, insets.right]);

    const CELL = useMemo(() => Math.floor(BOARD_PX / GRID), [BOARD_PX]);
    const BOARD_SIZE = CELL * GRID;
    const DIE_SIZE = Math.max(36, Math.min(46, Math.round(BOARD_SIZE * 0.125)));

    const { room, playerName, isHost, gameState: initialGameState } = route.params;
    const myUserId = SocketService.userId;

    const [gameState, setGameState] = useState(initialGameState || null);
    const [isLoadingState, setIsLoadingState] = useState(!initialGameState);
    const [displayDice, setDisplayDice] = useState(initialGameState?.dice || [1, 1]);
    const [selectedDie, setSelectedDie] = useState(null);
    const [isRolling, setIsRolling] = useState(false);
    const [isSending, setIsSending] = useState(false);
    const [rollingColor, setRollingColor] = useState(PLAYER_COLOR[0]);
    const [statusMessage, setStatusMessage] = useState('Game started! Tap dice to roll.');
    const [showWinner, setShowWinner] = useState(false);

    const lastRollSeqRef = useRef(initialGameState?.rollSequence || 0);
    const pendingStateRef = useRef(null);
    const timersRef = useRef([]);
    const shuffleIntervalRef = useRef(null);
    const activeRollAnimRef = useRef(null);

    const pulseAnim = useRef(new Animated.Value(1)).current;
    const dockPopAnim = useRef(new Animated.Value(1)).current;
    const winScale = useRef(new Animated.Value(0)).current;
    const rollingDiceAnim = useRef([
        {
            x: new Animated.Value(0),
            y: new Animated.Value(0),
            scale: new Animated.Value(1),
            rot: new Animated.Value(0),
        },
        {
            x: new Animated.Value(0),
            y: new Animated.Value(0),
            scale: new Animated.Value(1),
            rot: new Animated.Value(0),
        },
    ]).current;

    const addTimeout = useCallback((fn, ms) => {
        const id = setTimeout(() => {
            timersRef.current = timersRef.current.filter((t) => t !== id);
            fn();
        }, ms);
        timersRef.current.push(id);
        return id;
    }, []);

    const clearAllTimers = useCallback(() => {
        timersRef.current.forEach(clearTimeout);
        timersRef.current = [];
        if (shuffleIntervalRef.current) {
            clearInterval(shuffleIntervalRef.current);
            shuffleIntervalRef.current = null;
        }
        if (activeRollAnimRef.current) {
            activeRollAnimRef.current.stop();
            activeRollAnimRef.current = null;
        }
    }, []);

    useEffect(() => () => clearAllTimers(), [clearAllTimers]);

    // Compute exact dock origin (center of each die inside playStage) for a player
    const getDockDieCenters = useCallback(
        (player) => {
            const dockMode = player?.dockMode || 'corner';
            const seatIdx = player?.seatIndices?.[0] ?? player?.colorIdx ?? 0;
            const dieGap = 8;

            if (dockMode === 'top-center' || dockMode === 'bottom-center') {
                const dockY = dockMode === 'top-center' ? DOCK_H / 2 : DOCK_H + BOARD_SIZE + DOCK_H / 2;
                const midX = BOARD_SIZE / 2;
                return [
                    { x: midX - (DIE_SIZE + dieGap) / 2, y: dockY },
                    { x: midX + (DIE_SIZE + dieGap) / 2, y: dockY },
                ];
            }

            const isTop = seatIdx === 1 || seatIdx === 2;
            const isLeft = seatIdx === 0 || seatIdx === 1;
            const dockY = isTop ? DOCK_H / 2 : DOCK_H + BOARD_SIZE + DOCK_H / 2;
            const trayPad = 10;
            const leftEdgeX = isLeft
                ? trayPad + DIE_SIZE / 2
                : BOARD_SIZE - trayPad - DIE_SIZE * 1.5 - dieGap;
            return [
                { x: leftEdgeX, y: dockY },
                { x: leftEdgeX + DIE_SIZE + dieGap, y: dockY },
            ];
        },
        [BOARD_SIZE, DIE_SIZE]
    );

    // 4-stage dual-dice tabletop roll-out physics (1:1 parity with Local Ludo)
    const playDiceRollOut = useCallback(
        (rollerPlayer, finalDice, isLocalRoller, onFinished) => {
            clearAllTimers();
            const color = rollerPlayer?.color || PLAYER_COLOR[0];
            setRollingColor(color);
            setIsRolling(true);

            if (reduceMotion) {
                setDisplayDice(finalDice);
                addTimeout(() => {
                    setIsRolling(false);
                    onFinished?.();
                }, 180);
                return;
            }

            const origins = getDockDieCenters(rollerPlayer);
            const centerX = BOARD_SIZE / 2;
            const centerY = DOCK_H + BOARD_SIZE / 2;

            const jitter = () => (Math.random() - 0.5) * 16;
            const spread = Math.max(DIE_SIZE * 0.72, 28);
            const targets = [
                {
                    x: centerX - spread + jitter(),
                    y: centerY - 6 + jitter(),
                    spinDir: 1,
                    restTilt: (Math.random() - 0.5) * 28,
                },
                {
                    x: centerX + spread + jitter(),
                    y: centerY + 10 + jitter(),
                    spinDir: -1,
                    restTilt: (Math.random() - 0.5) * 28,
                },
            ];

            const tossMs = 310;
            const bounce1Ms = 150;
            const bounce2Ms = 130;
            const holdMs = 340;
            const returnMs = 280;

            [0, 1].forEach((i) => {
                rollingDiceAnim[i].x.setValue(origins[i].x);
                rollingDiceAnim[i].y.setValue(origins[i].y);
                rollingDiceAnim[i].scale.setValue(1);
                rollingDiceAnim[i].rot.setValue(0);
            });

            if (isLocalRoller) HapticService.impact('medium');
            SoundService.playTick();

            shuffleIntervalRef.current = setInterval(() => {
                setDisplayDice([Math.ceil(Math.random() * 6), Math.ceil(Math.random() * 6)]);
            }, 55);

            addTimeout(() => {
                if (isLocalRoller) HapticService.impact('medium');
            }, tossMs);

            addTimeout(() => {
                if (shuffleIntervalRef.current) {
                    clearInterval(shuffleIntervalRef.current);
                    shuffleIntervalRef.current = null;
                }
                setDisplayDice(finalDice);
                if (isLocalRoller) HapticService.impact('light');
            }, tossMs + bounce1Ms * 0.65);

            addTimeout(() => {
                if (isLocalRoller) HapticService.notification('success');
            }, tossMs + bounce1Ms + bounce2Ms);

            const buildDieSeq = (i) => {
                const a = rollingDiceAnim[i];
                const orig = origins[i];
                const tgt = targets[i];
                const dx = tgt.x - orig.x;
                const dy = tgt.y - orig.y;
                const hit1X = orig.x + dx * 0.84;
                const hit1Y = orig.y + dy * 0.84;
                const hit2X = orig.x + dx * 0.96;
                const hit2Y = orig.y + dy * 0.96;
                const fullTurns = tgt.spinDir * 720;
                const settleRot = fullTurns + tgt.restTilt;

                return Animated.sequence([
                    Animated.parallel([
                        Animated.timing(a.x, { toValue: hit1X, duration: tossMs, easing: Easing.out(Easing.quad), useNativeDriver: USE_NATIVE_DRIVER }),
                        Animated.timing(a.y, { toValue: hit1Y, duration: tossMs, easing: Easing.out(Easing.quad), useNativeDriver: USE_NATIVE_DRIVER }),
                        Animated.sequence([
                            Animated.timing(a.scale, { toValue: 1.38, duration: Math.round(tossMs * 0.5), easing: Easing.out(Easing.quad), useNativeDriver: USE_NATIVE_DRIVER }),
                            Animated.timing(a.scale, { toValue: 0.93, duration: Math.round(tossMs * 0.5), easing: Easing.in(Easing.quad), useNativeDriver: USE_NATIVE_DRIVER }),
                        ]),
                        Animated.timing(a.rot, { toValue: fullTurns * 0.78, duration: tossMs, easing: Easing.out(Easing.quad), useNativeDriver: USE_NATIVE_DRIVER }),
                    ]),
                    Animated.parallel([
                        Animated.timing(a.x, { toValue: hit2X, duration: bounce1Ms, easing: Easing.out(Easing.quad), useNativeDriver: USE_NATIVE_DRIVER }),
                        Animated.timing(a.y, { toValue: hit2Y, duration: bounce1Ms, easing: Easing.out(Easing.quad), useNativeDriver: USE_NATIVE_DRIVER }),
                        Animated.sequence([
                            Animated.timing(a.scale, { toValue: 1.16, duration: Math.round(bounce1Ms * 0.45), easing: Easing.out(Easing.quad), useNativeDriver: USE_NATIVE_DRIVER }),
                            Animated.timing(a.scale, { toValue: 0.97, duration: Math.round(bounce1Ms * 0.55), easing: Easing.in(Easing.quad), useNativeDriver: USE_NATIVE_DRIVER }),
                        ]),
                        Animated.timing(a.rot, { toValue: fullTurns * 0.95 + tgt.restTilt * 0.5, duration: bounce1Ms, easing: Easing.out(Easing.quad), useNativeDriver: USE_NATIVE_DRIVER }),
                    ]),
                    Animated.parallel([
                        Animated.timing(a.x, { toValue: tgt.x, duration: bounce2Ms, easing: Easing.out(Easing.cubic), useNativeDriver: USE_NATIVE_DRIVER }),
                        Animated.timing(a.y, { toValue: tgt.y, duration: bounce2Ms, easing: Easing.out(Easing.cubic), useNativeDriver: USE_NATIVE_DRIVER }),
                        Animated.sequence([
                            Animated.timing(a.scale, { toValue: 1.07, duration: Math.round(bounce2Ms * 0.45), easing: Easing.out(Easing.quad), useNativeDriver: USE_NATIVE_DRIVER }),
                            Animated.timing(a.scale, { toValue: 1.04, duration: Math.round(bounce2Ms * 0.55), easing: Easing.inOut(Easing.quad), useNativeDriver: USE_NATIVE_DRIVER }),
                        ]),
                        Animated.timing(a.rot, { toValue: settleRot, duration: bounce2Ms, easing: Easing.out(Easing.cubic), useNativeDriver: USE_NATIVE_DRIVER }),
                    ]),
                    Animated.delay(holdMs),
                    Animated.parallel([
                        Animated.timing(a.x, { toValue: orig.x, duration: returnMs, easing: Easing.inOut(Easing.cubic), useNativeDriver: USE_NATIVE_DRIVER }),
                        Animated.timing(a.y, { toValue: orig.y, duration: returnMs, easing: Easing.inOut(Easing.cubic), useNativeDriver: USE_NATIVE_DRIVER }),
                        Animated.timing(a.scale, { toValue: 1, duration: returnMs, easing: Easing.inOut(Easing.cubic), useNativeDriver: USE_NATIVE_DRIVER }),
                        Animated.timing(a.rot, { toValue: fullTurns, duration: returnMs, easing: Easing.inOut(Easing.cubic), useNativeDriver: USE_NATIVE_DRIVER }),
                    ]),
                ]);
            };

            const composite = Animated.parallel([buildDieSeq(0), buildDieSeq(1)]);
            activeRollAnimRef.current = composite;
            composite.start(({ finished }) => {
                if (shuffleIntervalRef.current) {
                    clearInterval(shuffleIntervalRef.current);
                    shuffleIntervalRef.current = null;
                }
                activeRollAnimRef.current = null;
                if (!finished) return;
                setDisplayDice(finalDice);
                setIsRolling(false);
                onFinished?.();
            });
        },
        [BOARD_SIZE, DIE_SIZE, addTimeout, clearAllTimers, getDockDieCenters, reduceMotion, rollingDiceAnim]
    );

    const applyIncomingState = useCallback(
        (nextState, message) => {
            if (!nextState) return;
            setIsLoadingState(false);
            setIsSending(false);

            const incomingSeq = nextState.rollSequence || 0;
            const isNewRoll = incomingSeq > lastRollSeqRef.current && Array.isArray(nextState.dice);

            if (isNewRoll) {
                lastRollSeqRef.current = incomingSeq;
                pendingStateRef.current = { state: nextState, message };
                const roller =
                    nextState.players?.find((p) => p.userId === nextState.lastRollerUserId) ||
                    nextState.players?.[nextState.currentTurnIndex];

                setStatusMessage(`${roller?.name || 'Player'} rolls…`);
                playDiceRollOut(
                    roller,
                    nextState.dice,
                    nextState.lastRollerUserId === myUserId,
                    () => {
                        const latest = pendingStateRef.current;
                        if (latest) {
                            setGameState(latest.state);
                            setDisplayDice(latest.state.dice || [1, 1]);
                            setSelectedDie(null);
                            if (latest.message) setStatusMessage(latest.message);
                            pendingStateRef.current = null;
                        }
                    }
                );
                return;
            }

            // Non-roll state update (move, capture, win, reconnect sync)
            if (isRolling) {
                pendingStateRef.current = { state: nextState, message };
                return;
            }

            setGameState(nextState);
            if (Array.isArray(nextState.dice)) {
                setDisplayDice(nextState.dice);
            }
            if (message) setStatusMessage(message);

            // Auto-select remaining unused die when only 1 die is left on your turn
            if (nextState.phase === 'moving' && nextState.currentTurnUserId === myUserId) {
                const used = nextState.usedDice || [false, false];
                if (used[0] && !used[1]) setSelectedDie(1);
                else if (used[1] && !used[0]) setSelectedDie(0);
                else setSelectedDie(null);
            } else {
                setSelectedDie(null);
            }

            if (nextState.lastMove?.captured) {
                SoundService.playCorrect();
                HapticService.correctAnswer();
            } else if (nextState.lastMove?.reachedHome) {
                SoundService.playCorrect();
            }

            if (nextState.phase === 'finished' || nextState.winner) {
                if (nextState.winner === myUserId) {
                    SoundService.playWinner();
                    HapticService.winner();
                }
                winScale.setValue(0);
                Animated.spring(winScale, {
                    toValue: 1,
                    friction: 5,
                    tension: 80,
                    useNativeDriver: USE_NATIVE_DRIVER,
                }).start();
                setShowWinner(true);
            }
        },
        [isRolling, myUserId, playDiceRollOut, winScale]
    );

    const handleStateSync = useCallback(
        (syncData) => {
            if (syncData?.gameState) {
                lastRollSeqRef.current = syncData.gameState.rollSequence || lastRollSeqRef.current;
                applyIncomingState(syncData.gameState, null);
            }
        },
        [applyIncomingState]
    );

    useGameDisconnectHandler({
        navigation,
        room,
        playerName,
        exitScreen: 'Lobby',
        exitParams: { room, isHost },
        onStateSync: handleStateSync,
    });

    // Socket subscriptions with strict cleanup
    useEffect(() => {
        const onStateUpdate = (data) => {
            if (data?.gameState) {
                applyIncomingState(data.gameState, data.message);
            }
        };
        const onGameOver = (data) => {
            if (data?.gameState) {
                applyIncomingState(data.gameState, `${data.winner?.name || 'Player'} wins the match!`);
            }
        };
        const onGameStateSync = (data) => {
            const gs = data?.gameState || data;
            if (gs && (data?.gameType === 'ludo' || gs.type === 'ludo')) {
                lastRollSeqRef.current = gs.rollSequence || lastRollSeqRef.current;
                applyIncomingState(gs, null);
            }
        };
        const onError = (err) => {
            setIsSending(false);
            if (err?.message) setStatusMessage(err.message);
        };

        SocketService.on('ludo-state-update', onStateUpdate);
        SocketService.on('ludo-game-over', onGameOver);
        SocketService.on('game-state-sync', onGameStateSync);
        SocketService.on('error', onError);

        if (!initialGameState) {
            SocketService.sendGameAction(room.id, 'ludo-get-state', {}).catch(() => {});
        }

        return () => {
            SocketService.off('ludo-state-update', onStateUpdate);
            SocketService.off('ludo-game-over', onGameOver);
            SocketService.off('game-state-sync', onGameStateSync);
            SocketService.off('error', onError);
        };
    }, [applyIncomingState, initialGameState, room.id]);

    // Derived state
    const playersList = useMemo(() => gameState?.players || [], [gameState?.players]);
    const activePlayer = playersList[gameState?.currentTurnIndex ?? 0] || playersList[0];
    const isMyTurn = Boolean(gameState && gameState.currentTurnUserId === myUserId);
    const isTwoHouseMode = Boolean(gameState?.isTwoHouseMode);
    const phase = gameState?.phase || 'rolling';
    const usedDice = useMemo(() => gameState?.usedDice || [false, false], [gameState?.usedDice]);
    const movableByDie = useMemo(() => gameState?.movableByDie || [[], []], [gameState?.movableByDie]);
    const dice = gameState?.dice || displayDice;

    // Currently highlighted movable token keys based on selected die (or union of unused dice)
    const activeMovableSet = useMemo(() => {
        if (!isMyTurn || phase !== 'moving' || isRolling) return new Set();
        if (selectedDie === 0 || selectedDie === 1) {
            return new Set(movableByDie[selectedDie] || []);
        }
        return new Set([
            ...(usedDice[0] ? [] : movableByDie[0] || []),
            ...(usedDice[1] ? [] : movableByDie[1] || []),
        ]);
    }, [isMyTurn, isRolling, movableByDie, phase, selectedDie, usedDice]);

    // Pulse animation for movable tokens
    useEffect(() => {
        if (activeMovableSet.size > 0) {
            pulseAnim.setValue(1);
            const loop = Animated.loop(
                Animated.sequence([
                    Animated.timing(pulseAnim, { toValue: 1.18, duration: 420, useNativeDriver: USE_NATIVE_DRIVER }),
                    Animated.timing(pulseAnim, { toValue: 1, duration: 420, useNativeDriver: USE_NATIVE_DRIVER }),
                ])
            );
            loop.start();
            return () => loop.stop();
        }
        pulseAnim.setValue(1);
        return undefined;
    }, [activeMovableSet.size, pulseAnim]);

    // Subtle spring pop when dice tray moves to next player
    useEffect(() => {
        if (reduceMotion) {
            dockPopAnim.setValue(1);
            return;
        }
        dockPopAnim.setValue(0.86);
        Animated.spring(dockPopAnim, {
            toValue: 1,
            friction: 6,
            tension: 120,
            useNativeDriver: USE_NATIVE_DRIVER,
        }).start();
    }, [dockPopAnim, gameState?.currentTurnIndex, reduceMotion]);

    // Flatten all tokens with owner metadata for board rendering
    const allTokens = useMemo(() => {
        const list = [];
        for (const p of playersList) {
            for (const t of p.tokens || []) {
                const seat = t.seat !== undefined ? t.seat : p.colorIdx;
                list.push({
                    ...t,
                    seat,
                    userId: p.userId,
                    color: PLAYER_COLOR[seat],
                    key: tokenKey(seat, t.id),
                });
            }
        }
        return list;
    }, [playersList]);

    // Map each of the 4 corner seats (0..3) to its owning player (or placeholder label)
    const seatMeta = useMemo(() => {
        return [0, 1, 2, 3].map((seatIdx) => {
            const owner = playersList.find((p) =>
                Array.isArray(p.seatIndices) ? p.seatIndices.includes(seatIdx) : p.colorIdx === seatIdx
            );
            return {
                seatIdx,
                color: PLAYER_COLOR[seatIdx],
                name: owner ? owner.name : COLOR_NAMES[seatIdx],
                owner,
            };
        });
    }, [playersList]);

    // ─── Actions ──────────────────────────────────────────────────────────────
    const handleRollDice = useCallback(async () => {
        if (!isMyTurn || phase !== 'rolling' || isRolling || isSending) return;
        setIsSending(true);
        HapticService.impact('medium');
        try {
            await SocketService.sendGameAction(room.id, 'ludo-roll-dice', {});
        } catch (err) {
            setIsSending(false);
            setStatusMessage(err?.message || 'Roll failed — tap again');
        }
    }, [isMyTurn, isRolling, isSending, phase, room.id]);

    const dispatchMove = useCallback(
        async (seat, tokenId, dieIndex) => {
            if (!isMyTurn || phase !== 'moving' || isRolling || isSending) return;
            setIsSending(true);
            HapticService.impact('light');
            try {
                await SocketService.sendGameAction(room.id, 'ludo-move-token', {
                    seat,
                    tokenId,
                    dieIndex,
                });
            } catch (err) {
                setIsSending(false);
                setStatusMessage(err?.message || 'Move failed — try again');
            }
        },
        [isMyTurn, isRolling, isSending, phase, room.id]
    );

    const handleSelectDie = useCallback(
        (idx) => {
            if (!isMyTurn || phase !== 'moving' || usedDice[idx] || isRolling || isSending) return;
            HapticService.impact('light');
            const mv = movableByDie[idx] || [];
            if (mv.length === 1) {
                const [seatStr, idStr] = mv[0].split('_');
                dispatchMove(parseInt(seatStr, 10), parseInt(idStr, 10), idx);
            } else {
                setSelectedDie(idx);
                setStatusMessage(
                    mv.length === 0
                        ? `No moves for ${dice[idx]}. Try the other die.`
                        : `Die ${dice[idx]} selected — tap a glowing token.`
                );
            }
        },
        [dice, dispatchMove, isMyTurn, isRolling, isSending, movableByDie, phase, usedDice]
    );

    const handleTokenPress = useCallback(
        (token) => {
            if (!isMyTurn || phase !== 'moving' || isRolling || isSending) return;
            if (token.userId !== myUserId) return;

            if (selectedDie === 0 || selectedDie === 1) {
                if ((movableByDie[selectedDie] || []).includes(token.key)) {
                    dispatchMove(token.seat, token.id, selectedDie);
                }
                return;
            }

            const can0 = !usedDice[0] && (movableByDie[0] || []).includes(token.key);
            const can1 = !usedDice[1] && (movableByDie[1] || []).includes(token.key);

            if (can0 && !can1) {
                dispatchMove(token.seat, token.id, 0);
            } else if (can1 && !can0) {
                dispatchMove(token.seat, token.id, 1);
            } else if (can0 && can1) {
                if (dice[0] === dice[1]) {
                    dispatchMove(token.seat, token.id, 0);
                } else {
                    setStatusMessage('Tap one of your dice first!');
                    HapticService.notification('warning');
                }
            }
        },
        [dice, dispatchMove, isMyTurn, isRolling, isSending, movableByDie, myUserId, phase, selectedDie, usedDice]
    );

    // ─── Board Cell Renderer (1:1 with Local Ludo) ────────────────────────────
    const renderCell = (row, col) => {
        const inBase = [
            row >= 9 && row <= 14 && col >= 0 && col <= 5,
            row >= 0 && row <= 5 && col >= 0 && col <= 5,
            row >= 0 && row <= 5 && col >= 9 && col <= 14,
            row >= 9 && row <= 14 && col >= 9 && col <= 14,
        ];
        const isBaseCell = inBase.some(Boolean);
        const isCenterArea = row >= 6 && row <= 8 && col >= 6 && col <= 8;

        let homeColColor = null;
        let startColor = null;

        if (!isBaseCell && !isCenterArea) {
            if (col === 7 && row >= 9 && row <= 13) homeColColor = PLAYER_COLOR[0];
            if (row === 7 && col >= 1 && col <= 5) homeColColor = PLAYER_COLOR[1];
            if (col === 7 && row >= 1 && row <= 5) homeColColor = PLAYER_COLOR[2];
            if (row === 7 && col >= 9 && col <= 13) homeColColor = PLAYER_COLOR[3];

            const startCells = PLAYER_START.map((i) => MAIN_TRACK[i]);
            const startIdx = startCells.findIndex(([r, c]) => r === row && c === col);
            if (startIdx >= 0) startColor = PLAYER_COLOR[startIdx];
        }

        const tIdx = MAIN_TRACK.findIndex(([r, c]) => r === row && c === col);
        const isSafe = tIdx >= 0 && SAFE_INDICES.has(tIdx);

        const here = allTokens
            .filter((t) => {
                const [r, c] = getTokenCell(t);
                return r === row && c === col;
            })
            .sort((a, b) => {
                const aMov = activeMovableSet.has(a.key);
                const bMov = activeMovableSet.has(b.key);
                return aMov === bMov ? 0 : aMov ? 1 : -1;
            });

        let directionArrow = null;
        if (row === 14 && col === 7) directionArrow = { direction: 'up', color: PLAYER_COLOR[0] };
        else if (row === 7 && col === 0) directionArrow = { direction: 'right', color: PLAYER_COLOR[1] };
        else if (row === 0 && col === 7) directionArrow = { direction: 'down', color: PLAYER_COLOR[2] };
        else if (row === 7 && col === 14) directionArrow = { direction: 'left', color: PLAYER_COLOR[3] };

        const safeStarColor = startColor || LUDO_MID_SAFE_STAR_COLORS[`${row}_${col}`] || '#FFD700';

        const tokenElements = here.length > 0 && (
            <View style={styles.stack} pointerEvents="box-none">
                {here.slice(0, 4).map((t, idx) => {
                    const isMovable = activeMovableSet.has(t.key);
                    const isStacked = here.length > 1;

                    let tx = 0;
                    let ty = 0;
                    if (isStacked) {
                        const off = LUDO_STACK_OFFSETS[idx % 4];
                        tx = off.x * CELL;
                        ty = off.y * CELL;
                    }

                    const baseScale = isStacked ? (isMovable ? 0.88 : 0.68) : isMovable ? 1.06 : 0.94;

                    return (
                        <TouchableOpacity
                            key={t.key}
                            onPress={() => (isMovable ? handleTokenPress(t) : null)}
                            disabled={!isMovable}
                            activeOpacity={0.75}
                            style={[
                                styles.tokenWrap,
                                {
                                    zIndex: 10 + idx,
                                    transform: [{ translateX: tx }, { translateY: ty }],
                                },
                            ]}
                        >
                            <Animated.View style={isMovable ? { transform: [{ scale: pulseAnim }] } : undefined}>
                                <View style={{ transform: [{ scale: baseScale }] }}>
                                    <NeonStarToken
                                        color={t.color}
                                        size={Math.floor(CELL * 0.86)}
                                        isMovable={isMovable}
                                    />
                                </View>
                            </Animated.View>
                            {isStacked && idx === Math.min(here.length - 1, 3) && here.length > 4 && (
                                <View style={styles.badge}>
                                    <Text style={{ fontSize: 7, color: '#000', fontWeight: 'bold' }}>
                                        {here.length}
                                    </Text>
                                </View>
                            )}
                        </TouchableOpacity>
                    );
                })}
            </View>
        );

        if (isBaseCell || isCenterArea) {
            return (
                <View
                    key={`${row}_${col}`}
                    style={[styles.cell, { width: CELL, height: CELL, backgroundColor: 'transparent' }]}
                    pointerEvents="box-none"
                >
                    {tokenElements}
                </View>
            );
        }

        return (
            <LudoTrackTile
                key={`${row}_${col}`}
                size={CELL}
                startColor={startColor}
                homeColColor={homeColColor}
                isSafeStar={isSafe && here.length === 0}
                safeStarColor={safeStarColor}
                directionArrow={directionArrow}
            >
                {tokenElements}
            </LudoTrackTile>
        );
    };

    // ─── Edge-Docked 2-Dice Tray (1:1 with Local Ludo) ────────────────────────
    const buildActiveTray = ({ isRightSide = false, keyProp }) => {
        if (!activePlayer) return null;
        const canRoll = isMyTurn && phase === 'rolling' && !isRolling && !isSending;
        const statusLabel = isRolling
            ? 'ROLLING…'
            : !isMyTurn
                ? 'THEIR TURN'
                : phase === 'rolling'
                    ? 'TAP TO ROLL'
                    : usedDice[0] && usedDice[1]
                        ? 'DONE'
                        : 'PICK DIE';

        const labelBlock = (
            <View style={[styles.trayInfo, isRightSide && { alignItems: 'flex-end' }]}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                    {canRoll && <Ionicons name="dice-outline" size={14} color={activePlayer.color} />}
                    <NeonText size={11} weight="bold" color={activePlayer.color}>
                        {statusLabel}
                    </NeonText>
                </View>
                <NeonText size={9} color="#9CA3AF" numberOfLines={1} style={{ maxWidth: 96 }}>
                    {activePlayer.name}
                </NeonText>
            </View>
        );

        const dicePair = (
            <View style={[styles.trayDicePair, isRolling && !reduceMotion && { opacity: 0 }]}>
                {[0, 1].map((idx) => {
                    const canSelect = isMyTurn && phase === 'moving' && !usedDice[idx] && !isRolling && !isSending;
                    return (
                        <TouchableOpacity
                            key={idx}
                            onPress={() => (canSelect ? handleSelectDie(idx) : canRoll ? handleRollDice() : null)}
                            activeOpacity={0.8}
                            disabled={isRolling || !isMyTurn}
                        >
                            <Die
                                value={displayDice[idx] || 1}
                                size={DIE_SIZE}
                                color={activePlayer.color}
                                selected={selectedDie === idx}
                                used={phase === 'moving' ? usedDice[idx] : false}
                            />
                        </TouchableOpacity>
                    );
                })}
            </View>
        );

        return (
            <Animated.View key={keyProp} style={{ transform: [{ scale: dockPopAnim }] }}>
                <TouchableOpacity
                    activeOpacity={canRoll ? 0.8 : 1}
                    onPress={() => {
                        if (canRoll) handleRollDice();
                    }}
                    style={[
                        styles.activeDiceTray,
                        {
                            borderColor: activePlayer.color,
                            backgroundColor: activePlayer.darkBg || PLAYER_DARK[activePlayer.colorIdx || 0],
                            shadowColor: activePlayer.color,
                        },
                    ]}
                >
                    {isRightSide ? (
                        <>
                            {labelBlock}
                            {dicePair}
                        </>
                    ) : (
                        <>
                            {dicePair}
                            {labelBlock}
                        </>
                    )}
                </TouchableOpacity>
            </Animated.View>
        );
    };

    const renderCornerTagOrTray = (seatIdx) => {
        const isActiveDock =
            !gameState?.winner &&
            activePlayer?.dockMode === 'corner' &&
            (activePlayer?.seatIndices?.[0] ?? activePlayer?.colorIdx) === seatIdx;
        const meta = seatMeta[seatIdx];
        const isRightSide = seatIdx === 2 || seatIdx === 3;

        if (!isActiveDock) {
            return (
                <View key={`dock-${seatIdx}`} style={[styles.inactiveCornerTag, { borderColor: `${meta.color}33` }]}>
                    <View style={[styles.cornerDot, { backgroundColor: meta.color }]} />
                    <NeonText size={10} color={`${meta.color}AA`} numberOfLines={1}>
                        {meta.name}
                    </NeonText>
                </View>
            );
        }

        return buildActiveTray({ isRightSide, keyProp: `dock-${seatIdx}` });
    };

    const renderEdgeDockRow = (edge) => {
        const isCenteredHere = !gameState?.winner && activePlayer?.dockMode === `${edge}-center`;
        if (isCenteredHere) {
            return (
                <View style={[styles.dockRow, styles.dockRowCentered, { height: DOCK_H }]}>
                    {buildActiveTray({ isRightSide: false, keyProp: `dock-${edge}-center` })}
                </View>
            );
        }

        const leftSeat = edge === 'top' ? 1 : 0;
        const rightSeat = edge === 'top' ? 2 : 3;
        return (
            <View style={[styles.dockRow, { height: DOCK_H }]}>
                {renderCornerTagOrTray(leftSeat)}
                {renderCornerTagOrTray(rightSeat)}
            </View>
        );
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
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={StyleSheet.absoluteFill}
                pointerEvents="none"
            />

            <InGameOverlay
                room={room}
                playerName={playerName}
                navigation={navigation}
                gameName="Neon Ludo"
            />

            {isLoadingState ? (
                <View style={styles.loadingOverlay}>
                    <NeonText glowColor="#00FFFF" size={30} weight="bold" style={{ letterSpacing: 3, marginBottom: 20 }}>
                        NEON LUDO
                    </NeonText>
                    <NeonText size={14} color="#8B8FA8">
                        Syncing online match…
                    </NeonText>
                    <TouchableOpacity onPress={() => navigation.goBack()} style={{ marginTop: 28, padding: 10 }}>
                        <NeonText size={13} color="#8B8FA8">
                            ← Back to Lobby
                        </NeonText>
                    </TouchableOpacity>
                </View>
            ) : (
                <>
                    {/* Header */}
                    <View style={styles.header}>
                        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
                            <Ionicons name="chevron-back" size={24} color="#aaa" />
                        </TouchableOpacity>
                        <View style={styles.headerCenter}>
                            <NeonText size={18} weight="bold" glow>
                                NEON LUDO
                            </NeonText>
                            <NeonText size={9} color="#00FFFF" weight="bold">
                                {isTwoHouseMode ? `2 HOUSES · 1v1 · ROOM ${room?.id || ''}` : `ONLINE · ROOM ${room?.id || ''}`}
                            </NeonText>
                        </View>
                        <View style={{ width: 36 }} />
                    </View>

                    {/* Score Bar (exact Local Ludo style) */}
                    <View style={styles.scoreBar}>
                        {playersList.map((p) => {
                            const isActive = !gameState?.winner && gameState?.currentTurnUserId === p.userId;
                            const seats = Array.isArray(p.seatIndices) ? p.seatIndices : [p.colorIdx];
                            return (
                                <View
                                    key={p.userId}
                                    style={[
                                        styles.scoreBadge,
                                        {
                                            borderColor: p.color,
                                            backgroundColor: p.darkBg || PLAYER_DARK[p.colorIdx || 0],
                                            shadowColor: p.color,
                                            shadowOpacity: isActive ? 1 : 0.15,
                                            shadowRadius: isActive ? 12 : 3,
                                            elevation: isActive ? 12 : 2,
                                            opacity: isActive ? 1 : 0.72,
                                        },
                                    ]}
                                >
                                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, maxWidth: '100%' }}>
                                        <NeonText size={10} color={p.color} weight="bold" numberOfLines={1}>
                                            {p.name}
                                        </NeonText>
                                        {seats.length > 1 && (
                                            <View style={{ flexDirection: 'row', gap: 3, marginLeft: 2 }}>
                                                {seats.map((s) => (
                                                    <View
                                                        key={s}
                                                        style={{
                                                            width: 6,
                                                            height: 6,
                                                            borderRadius: 3,
                                                            backgroundColor: PLAYER_COLOR[s],
                                                        }}
                                                    />
                                                ))}
                                            </View>
                                        )}
                                    </View>
                                    <View style={styles.pipRow}>
                                        {seats.map((sIdx) => {
                                            const fin = (p.tokens || []).filter(
                                                (t) => (t.seat !== undefined ? t.seat : p.colorIdx) === sIdx && t.finished
                                            ).length;
                                            const sColor = PLAYER_COLOR[sIdx];
                                            return (
                                                <View
                                                    key={sIdx}
                                                    style={{
                                                        flexDirection: 'row',
                                                        gap: 2.5,
                                                        marginHorizontal: seats.length > 1 ? 3 : 0,
                                                    }}
                                                >
                                                    {[0, 1, 2, 3].map((i) => (
                                                        <View
                                                            key={i}
                                                            style={[
                                                                styles.pip,
                                                                i < fin
                                                                    ? {
                                                                          backgroundColor: sColor,
                                                                          shadowColor: sColor,
                                                                          shadowOpacity: 1,
                                                                          shadowRadius: 4,
                                                                          elevation: 4,
                                                                      }
                                                                    : { backgroundColor: '#222' },
                                                            ]}
                                                        />
                                                    ))}
                                                </View>
                                            );
                                        })}
                                    </View>
                                </View>
                            );
                        })}
                    </View>

                    {/* Turn Status Message */}
                    <NeonText
                        size={12}
                        color={activePlayer?.color || '#00FFFF'}
                        style={{ textAlign: 'center', marginHorizontal: 16, marginBottom: 2 }}
                        numberOfLines={1}
                    >
                        {statusMessage}
                    </NeonText>

                    {/* Play Stage: Top Dock + 15x15 Board + Bottom Dock + 2-Dice Tabletop Roll-Out */}
                    <View style={styles.boardWrap}>
                        <View style={[styles.playStage, { width: BOARD_SIZE, height: BOARD_SIZE + DOCK_H * 2 }]}>
                            {renderEdgeDockRow('top')}

                            <View style={[styles.board, { width: BOARD_SIZE, height: BOARD_SIZE }]}>
                                <LudoHomeBase
                                    color={PLAYER_COLOR[0]}
                                    top={9 * CELL}
                                    left={0}
                                    size={6 * CELL}
                                    label={seatMeta[0].name}
                                    isActive={!gameState?.winner && (activePlayer?.seatIndices || [activePlayer?.colorIdx]).includes(0)}
                                />
                                <LudoHomeBase
                                    color={PLAYER_COLOR[1]}
                                    top={0}
                                    left={0}
                                    size={6 * CELL}
                                    label={seatMeta[1].name}
                                    isActive={!gameState?.winner && (activePlayer?.seatIndices || [activePlayer?.colorIdx]).includes(1)}
                                />
                                <LudoHomeBase
                                    color={PLAYER_COLOR[2]}
                                    top={0}
                                    left={9 * CELL}
                                    size={6 * CELL}
                                    label={seatMeta[2].name}
                                    isActive={!gameState?.winner && (activePlayer?.seatIndices || [activePlayer?.colorIdx]).includes(2)}
                                />
                                <LudoHomeBase
                                    color={PLAYER_COLOR[3]}
                                    top={9 * CELL}
                                    left={9 * CELL}
                                    size={6 * CELL}
                                    label={seatMeta[3].name}
                                    isActive={!gameState?.winner && (activePlayer?.seatIndices || [activePlayer?.colorIdx]).includes(3)}
                                />
                                <LudoCenterGoal size={3 * CELL} top={6 * CELL} left={6 * CELL} />

                                <View style={{ flex: 1, zIndex: 10 }} pointerEvents="box-none">
                                    {Array.from({ length: GRID }, (_, row) => (
                                        <View key={row} style={{ flexDirection: 'row', height: CELL }} pointerEvents="box-none">
                                            {Array.from({ length: GRID }, (_, col) => renderCell(row, col))}
                                        </View>
                                    ))}
                                </View>
                            </View>

                            {renderEdgeDockRow('bottom')}

                            {/* Dual-Dice Tabletop Roll-Out Overlay */}
                            {isRolling && !reduceMotion && (
                                <View style={styles.rollingOverlay} pointerEvents="none">
                                    {[0, 1].map((idx) => {
                                        const anim = rollingDiceAnim[idx];
                                        const rotateDeg = anim.rot.interpolate({
                                            inputRange: [-1080, 1080],
                                            outputRange: ['-1080deg', '1080deg'],
                                        });
                                        return (
                                            <Animated.View
                                                key={idx}
                                                style={[
                                                    styles.flyingDieWrap,
                                                    {
                                                        width: DIE_SIZE,
                                                        height: DIE_SIZE,
                                                        left: -DIE_SIZE / 2,
                                                        top: -DIE_SIZE / 2,
                                                        transform: [
                                                            { translateX: anim.x },
                                                            { translateY: anim.y },
                                                            { scale: anim.scale },
                                                            { rotate: rotateDeg },
                                                        ],
                                                    },
                                                ]}
                                            >
                                                <Die
                                                    value={displayDice[idx] || 1}
                                                    size={DIE_SIZE}
                                                    color={rollingColor}
                                                    selected={false}
                                                    used={false}
                                                />
                                            </Animated.View>
                                        );
                                    })}
                                </View>
                            )}
                        </View>
                    </View>

                    {/* Winner Modal */}
                    <Modal visible={showWinner} transparent animationType="fade">
                        <View style={styles.overlay}>
                            <Animated.View
                                style={[
                                    styles.modalCard,
                                    {
                                        borderColor: winnerPlayer?.color || '#FFD700',
                                        transform: [{ scale: winScale }],
                                        shadowColor: winnerPlayer?.color || '#FFD700',
                                        shadowOpacity: 0.9,
                                        shadowRadius: 30,
                                        elevation: 30,
                                    },
                                ]}
                            >
                                <Ionicons name="trophy" size={58} color={winnerPlayer?.color || '#FFD700'} />
                                <NeonText
                                    size={26}
                                    weight="bold"
                                    glow
                                    color={winnerPlayer?.color || '#FFD700'}
                                    style={{ marginTop: 8, textAlign: 'center' }}
                                >
                                    {`${(winnerPlayer?.name || 'PLAYER').toUpperCase()} WINS!`}
                                </NeonText>
                                <NeonText size={13} color="#8B8FA8" style={{ marginTop: 8, marginBottom: 22, textAlign: 'center' }}>
                                    All {winnerPlayer?.totalTokens || (isTwoHouseMode ? 8 : 4)} tokens reached home!
                                </NeonText>
                                <NeonButton
                                    title="RETURN TO LOBBY"
                                    onPress={() => {
                                        clearAllTimers();
                                        navigation.navigate('Lobby', { room, isHost });
                                    }}
                                    style={{ width: '100%' }}
                                />
                            </Animated.View>
                        </View>
                    </Modal>
                </>
            )}
        </View>
    );
};

const styles = StyleSheet.create({
    screen: {
        flex: 1,
        backgroundColor: LUDO_RAVE_THEME.screenBg,
        ...Platform.select({
            web: { height: '100%', minHeight: 0, maxHeight: '100%' },
            default: {},
        }),
    },
    loadingOverlay: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 32,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 12,
        paddingTop: 6,
        paddingBottom: 2,
    },
    headerCenter: {
        alignItems: 'center',
    },
    backBtn: {
        width: 36,
        height: 36,
        justifyContent: 'center',
        alignItems: 'center',
    },
    scoreBar: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        paddingHorizontal: 10,
        marginBottom: 4,
        gap: 6,
    },
    scoreBadge: {
        flex: 1,
        borderWidth: 1.5,
        borderRadius: 10,
        paddingHorizontal: 6,
        paddingVertical: 5,
        alignItems: 'center',
        shadowOffset: { width: 0, height: 0 },
    },
    pipRow: {
        flexDirection: 'row',
        gap: 3,
        marginTop: 4,
    },
    pip: {
        width: 7,
        height: 7,
        borderRadius: 3.5,
        shadowOffset: { width: 0, height: 0 },
    },
    boardWrap: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },
    playStage: {
        position: 'relative',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    dockRow: {
        width: '100%',
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: 4,
    },
    dockRowCentered: {
        justifyContent: 'center',
    },
    activeDiceTray: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        paddingHorizontal: 10,
        paddingVertical: 7,
        borderRadius: 16,
        borderWidth: 1.75,
        shadowOffset: { width: 0, height: 0 },
        shadowOpacity: 0.75,
        shadowRadius: 12,
        elevation: 10,
    },
    trayDicePair: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    trayInfo: {
        justifyContent: 'center',
        gap: 1,
    },
    inactiveCornerTag: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 999,
        borderWidth: 1,
        backgroundColor: 'rgba(12, 14, 28, 0.55)',
        maxWidth: 120,
    },
    cornerDot: {
        width: 6,
        height: 6,
        borderRadius: 3,
    },
    rollingOverlay: {
        ...StyleSheet.absoluteFillObject,
        zIndex: 100,
        elevation: 30,
    },
    flyingDieWrap: {
        position: 'absolute',
        justifyContent: 'center',
        alignItems: 'center',
    },
    board: {
        borderWidth: 2,
        borderColor: LUDO_RAVE_THEME.tileBorder,
        borderRadius: 12,
        backgroundColor: LUDO_RAVE_THEME.boardBg,
        shadowColor: '#8B5CF6',
        shadowOpacity: 0.28,
        shadowRadius: 18,
        elevation: 18,
        overflow: 'hidden',
    },
    cell: {
        justifyContent: 'center',
        alignItems: 'center',
        overflow: 'visible',
    },
    stack: {
        position: 'absolute',
        width: '100%',
        height: '100%',
        justifyContent: 'center',
        alignItems: 'center',
    },
    tokenWrap: {
        position: 'absolute',
        justifyContent: 'center',
        alignItems: 'center',
    },
    badge: {
        position: 'absolute',
        top: -3,
        right: -3,
        backgroundColor: '#fff',
        borderRadius: 5,
        width: 12,
        height: 12,
        justifyContent: 'center',
        alignItems: 'center',
    },
    overlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.88)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 28,
    },
    modalCard: {
        backgroundColor: '#0e0e1e',
        borderRadius: 24,
        borderWidth: 2,
        padding: 32,
        alignItems: 'center',
        width: '100%',
        maxWidth: 340,
        shadowOffset: { width: 0, height: 0 },
    },
});

export default OnlineLudoScreen;
