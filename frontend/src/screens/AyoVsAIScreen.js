import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { View, StyleSheet, TouchableOpacity, Modal, ScrollView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import NeonContainer from '../components/NeonContainer';
import NeonText from '../components/NeonText';
import NeonButton from '../components/NeonButton';
import GlassView from '../components/GlassView';
import AyoBoardUI from '../components/AyoBoardUI';
import { useThemeVisuals } from '../context/ThemeContext';
import SoundService from '../services/SoundService';
import HapticService from '../services/HapticService';
import {
    P1,
    P2,
    createInitialGameState,
    getLegalMoves,
    applyAyoMove,
    buildSowFrames,
    getAyoAIMove,
    sumSide,
    getOpponent,
} from '../utils/ayoRules';

const AyoVsAIScreen = ({ route, navigation }) => {
    const { COLORS, isLiquidGlass } = useThemeVisuals();
    const styles = useMemo(() => getStyles(COLORS, isLiquidGlass), [COLORS, isLiquidGlass]);
    const {
        players = [],
        isSinglePlayer = true,
        difficulty = 'medium',
    } = route.params || {};

    const p1Name = players[0]?.name || 'You';
    const p2Name = isSinglePlayer
        ? `AI (${difficulty.toUpperCase()})`
        : players[1]?.name || 'Player 2';

    const [gameState, setGameState] = useState(() => createInitialGameState());
    const [displayPits, setDisplayPits] = useState(() => createInitialGameState().pits);
    const [activeSowPit, setActiveSowPit] = useState(null);
    const [capturedPits, setCapturedPits] = useState([]);
    const [statusBanner, setStatusBanner] = useState(null);
    const [isAnimating, setIsAnimating] = useState(false);
    const [showRules, setShowRules] = useState(false);

    const timeoutsRef = useRef([]);
    const stateRef = useRef(gameState);
    stateRef.current = gameState;

    const clearAllTimeouts = useCallback(() => {
        timeoutsRef.current.forEach((id) => clearTimeout(id));
        timeoutsRef.current = [];
    }, []);

    const scheduleTimeout = useCallback((fn, ms) => {
        const id = setTimeout(() => {
            timeoutsRef.current = timeoutsRef.current.filter((t) => t !== id);
            fn();
        }, ms);
        timeoutsRef.current.push(id);
        return id;
    }, []);

    // Strict timer cleanup on unmount
    useEffect(() => {
        return () => clearAllTimeouts();
    }, [clearAllTimeouts]);

    const handleExit = useCallback(() => {
        clearAllTimeouts();
        if (typeof navigation.popTo === 'function') {
            try {
                navigation.popTo('LocalGameSelection', { players, isSinglePlayer });
                return;
            } catch (_) {
                // Fallback below
            }
        }
        navigation.goBack();
    }, [clearAllTimeouts, isSinglePlayer, navigation, players]);

    const executeMove = useCallback(
        (pitIndex, player) => {
            const current = stateRef.current;
            const result = applyAyoMove(current, pitIndex, player);
            if (!result.valid) return;

            setIsAnimating(true);
            setCapturedPits([]);
            setStatusBanner(null);

            const frames = buildSowFrames(current.pits, pitIndex);
            // Slightly faster pacing when sowing long laps (12+ seeds)
            const stepMs = frames.length > 10 ? 95 : 135;

            HapticService.buttonTap();

            frames.forEach((frame, idx) => {
                scheduleTimeout(() => {
                    setDisplayPits(frame.pits);
                    setActiveSowPit(frame.activePit);
                    if (frame.phase === 'sow' && (frames.length <= 10 || idx % 2 === 0)) {
                        SoundService.playTick();
                    }
                }, idx * stepMs);
            });

            const finishDelay = frames.length * stepMs + 80;
            scheduleTimeout(() => {
                setActiveSowPit(null);
                setGameState(result);
                setDisplayPits(result.pits);

                const lm = result.lastMove;
                if (lm?.capturedCount > 0) {
                    setCapturedPits(lm.capturedPits);
                    setStatusBanner({
                        text: `+${lm.capturedCount} SEED${lm.capturedCount > 1 ? 'S' : ''} CAPTURED!`,
                        color: COLORS.limeGlow || '#39FF14',
                        icon: 'sparkles',
                    });
                    SoundService.playCorrect();
                    HapticService.correctAnswer();

                    scheduleTimeout(() => {
                        setCapturedPits([]);
                    }, 900);
                } else if (lm?.grandSlamProtected) {
                    setStatusBanner({
                        text: 'GRAND SLAM PROTECTED — NO CAPTURE',
                        color: '#FFD166',
                        icon: 'shield-checkmark-outline',
                    });
                }

                if (result.winner || result.isDraw) {
                    if (result.winner === P1 || (!isSinglePlayer && result.winner)) {
                        SoundService.playWinner();
                        HapticService.winner();
                    } else if (result.winner === P2 && isSinglePlayer) {
                        SoundService.playWrong();
                    }
                }

                setIsAnimating(false);
            }, finishDelay);
        },
        [COLORS.limeGlow, isSinglePlayer, scheduleTimeout]
    );

    // Trigger AI turn in 1P mode
    useEffect(() => {
        if (!isSinglePlayer) return;
        if (isAnimating || gameState.winner || gameState.isDraw) return;
        if (gameState.turn !== P2) return;

        const id = scheduleTimeout(() => {
            const aiPit = getAyoAIMove(stateRef.current, P2, difficulty);
            if (aiPit !== null) {
                executeMove(aiPit, P2);
            }
        }, 650);

        return () => clearTimeout(id);
    }, [difficulty, executeMove, gameState.isDraw, gameState.turn, gameState.winner, isAnimating, isSinglePlayer, scheduleTimeout]);

    const handlePitPress = useCallback(
        (pitIndex) => {
            if (isAnimating || gameState.winner || gameState.isDraw) return;
            if (isSinglePlayer && gameState.turn !== P1) return;
            executeMove(pitIndex, gameState.turn);
        },
        [executeMove, gameState.isDraw, gameState.turn, gameState.winner, isAnimating, isSinglePlayer]
    );

    const handleRestart = useCallback(() => {
        clearAllTimeouts();
        const fresh = createInitialGameState();
        setGameState(fresh);
        setDisplayPits(fresh.pits);
        setActiveSowPit(null);
        setCapturedPits([]);
        setStatusBanner(null);
        setIsAnimating(false);
        SoundService.playGameStart();
    }, [clearAllTimeouts]);

    const legalMoves = useMemo(() => {
        if (isAnimating || gameState.winner || gameState.isDraw) return [];
        return getLegalMoves(gameState.pits, gameState.turn);
    }, [gameState.isDraw, gameState.pits, gameState.turn, gameState.winner, isAnimating]);

    const mustFeed = useMemo(() => {
        if (gameState.winner || gameState.isDraw) return false;
        return sumSide(gameState.pits, getOpponent(gameState.turn)) === 0;
    }, [gameState.isDraw, gameState.pits, gameState.turn, gameState.winner]);

    const isGameOver = Boolean(gameState.winner || gameState.isDraw);
    const winnerLabel = gameState.isDraw
        ? 'IT’S A 24–24 DRAW!'
        : gameState.winner === P1
            ? `${p1Name.toUpperCase()} WINS!`
            : `${p2Name.toUpperCase()} WINS!`;

    const winnerColor = gameState.isDraw
        ? '#FFD166'
        : gameState.winner === P1
            ? COLORS.neonCyan
            : COLORS.hotPink;

    return (
        <NeonContainer showBackButton onBackPress={handleExit} scrollable>
            {/* Header */}
            <View style={styles.header}>
                <View style={styles.titleBlock}>
                    <NeonText size={24} weight="bold" glow>
                        AYO / OWARE
                    </NeonText>
                    <NeonText size={11} color={COLORS.textMuted} style={{ letterSpacing: 1 }}>
                        {isSinglePlayer ? `VS AI • ${difficulty.toUpperCase()}` : '2P PASS & PLAY'}
                    </NeonText>
                </View>

                <View style={styles.headerActions}>
                    <TouchableOpacity
                        style={styles.iconBtn}
                        onPress={() => setShowRules(true)}
                        accessibilityLabel="Show Ayo rules"
                    >
                        <Ionicons name="help-circle-outline" size={22} color={COLORS.neonCyan} />
                    </TouchableOpacity>
                    <TouchableOpacity
                        style={styles.iconBtn}
                        onPress={handleRestart}
                        accessibilityLabel="Restart match"
                    >
                        <Ionicons name="refresh-outline" size={20} color={COLORS.white} />
                    </TouchableOpacity>
                </View>
            </View>

            {/* Turn Pill */}
            <View style={styles.turnIndicatorRow}>
                <View
                    style={[
                        styles.turnPill,
                        {
                            borderColor: gameState.turn === P1 ? COLORS.neonCyan : COLORS.hotPink,
                            backgroundColor:
                                (gameState.turn === P1 ? COLORS.neonCyan : COLORS.hotPink) + '1A',
                        },
                    ]}
                >
                    <NeonText
                        size={12}
                        weight="bold"
                        color={gameState.turn === P1 ? COLORS.neonCyan : COLORS.hotPink}
                    >
                        {isGameOver
                            ? winnerLabel
                            : isAnimating
                                ? 'SOWING SEEDS...'
                                : gameState.turn === P2 && isSinglePlayer
                                    ? 'AI IS THINKING...'
                                    : `${(gameState.turn === P1 ? p1Name : p2Name).toUpperCase()}'S TURN`}
                    </NeonText>
                </View>
            </View>

            {/* Carved Board */}
            <View style={styles.boardSection}>
                <AyoBoardUI
                    pits={displayPits}
                    stores={gameState.stores}
                    turn={gameState.turn}
                    perspective={P1}
                    p1Name={p1Name}
                    p2Name={p2Name}
                    legalMoves={legalMoves}
                    canInteractBottom={!isAnimating && !isGameOver && gameState.turn === P1}
                    canInteractTop={!isSinglePlayer && !isAnimating && !isGameOver && gameState.turn === P2}
                    activeSowPit={activeSowPit}
                    capturedPits={capturedPits}
                    statusBanner={statusBanner}
                    mustFeed={mustFeed}
                    onPitPress={handlePitPress}
                />
            </View>

            {/* Rules Modal */}
            <Modal visible={showRules} transparent animationType="fade" onRequestClose={() => setShowRules(false)}>
                <View style={styles.modalBackdrop}>
                    <GlassView style={styles.modalCard} intensity="high" borderRadius={22}>
                        <NeonText size={20} weight="bold" color={COLORS.neonCyan} style={{ marginBottom: 10 }}>
                            HOW TO PLAY AYO / OWARE
                        </NeonText>
                        <ScrollView style={{ maxHeight: 300 }}>
                            <NeonText size={13} color={COLORS.white} style={styles.ruleLine}>
                                1. <NeonText weight="bold" color="#FFD166">Sow Counter-Clockwise:</NeonText> Pick any non-empty pit on your side. Seeds drop 1-by-1 counter-clockwise. If a pit holds 12+ seeds, skip the starting pit.
                            </NeonText>
                            <NeonText size={13} color={COLORS.white} style={styles.ruleLine}>
                                2. <NeonText weight="bold" color={COLORS.limeGlow}>Chain Captures:</NeonText> If your last seed lands in an opponent’s pit bringing it to 2 or 3 seeds, you capture those seeds — plus any consecutive opponent pits right behind it that also have 2 or 3!
                            </NeonText>
                            <NeonText size={13} color={COLORS.white} style={styles.ruleLine}>
                                3. <NeonText weight="bold" color={COLORS.neonCyan}>No Starvation (Abapa):</NeonText> If your opponent’s side is empty, you must play a pit that feeds them if possible. Grand Slam captures that would empty all opponent pits are protected (seeds sow, no capture).
                            </NeonText>
                            <NeonText size={13} color={COLORS.white} style={styles.ruleLine}>
                                4. <NeonText weight="bold" color={COLORS.hotPink}>Victory:</NeonText> First player to capture 25 seeds wins immediately!
                            </NeonText>
                        </ScrollView>
                        <NeonButton
                            title="GOT IT"
                            onPress={() => setShowRules(false)}
                            style={{ marginTop: 16, width: '100%' }}
                        />
                    </GlassView>
                </View>
            </Modal>

            {/* Victory / Game Over Modal */}
            <Modal visible={isGameOver} transparent animationType="fade" onRequestClose={handleExit}>
                <View style={styles.modalBackdrop}>
                    <GlassView
                        style={[styles.modalCard, { borderColor: winnerColor, borderWidth: 2 }]}
                        intensity="high"
                        borderRadius={24}
                    >
                        <Ionicons
                            name={gameState.isDraw ? 'git-compare-outline' : 'trophy'}
                            size={54}
                            color={winnerColor}
                            style={{ marginBottom: 10 }}
                        />
                        <NeonText size={24} weight="bold" color={winnerColor} glow style={{ textAlign: 'center' }}>
                            {winnerLabel}
                        </NeonText>
                        <NeonText size={14} color={COLORS.textMuted} style={{ marginTop: 8, marginBottom: 18 }}>
                            {p1Name}: {gameState.stores.p1}  •  {p2Name}: {gameState.stores.p2}
                        </NeonText>

                        <View style={styles.modalActions}>
                            <NeonButton title="PLAY AGAIN" onPress={handleRestart} style={{ width: '100%' }} />
                            {isSinglePlayer && (
                                <NeonButton
                                    title="CHANGE DIFFICULTY"
                                    variant="secondary"
                                    onPress={() => {
                                        clearAllTimeouts();
                                        navigation.goBack();
                                    }}
                                    style={{ width: '100%' }}
                                />
                            )}
                            <NeonButton
                                title="EXIT TO GAMES"
                                variant="secondary"
                                onPress={handleExit}
                                style={{ width: '100%' }}
                            />
                        </View>
                    </GlassView>
                </View>
            </Modal>
        </NeonContainer>
    );
};

const getStyles = (COLORS, isLiquidGlass) =>
    StyleSheet.create({
        header: {
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginTop: 6,
            marginBottom: 10,
        },
        titleBlock: { flex: 1 },
        headerActions: {
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
        },
        iconBtn: {
            width: 38,
            height: 38,
            borderRadius: 19,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: isLiquidGlass ? 'rgba(255,255,255,0.09)' : 'rgba(255,255,255,0.06)',
            borderWidth: 1,
            borderColor: 'rgba(255,255,255,0.14)',
        },
        turnIndicatorRow: {
            alignItems: 'center',
            marginBottom: 10,
        },
        turnPill: {
            paddingHorizontal: 16,
            paddingVertical: 6,
            borderRadius: 18,
            borderWidth: 1.5,
        },
        boardSection: {
            flex: 1,
            justifyContent: 'center',
            alignItems: 'center',
            paddingBottom: 24,
        },
        modalBackdrop: {
            flex: 1,
            backgroundColor: 'rgba(4, 6, 16, 0.78)',
            justifyContent: 'center',
            alignItems: 'center',
            padding: 22,
        },
        modalCard: {
            width: '100%',
            maxWidth: 400,
            padding: 22,
            alignItems: 'center',
            borderWidth: 1.5,
            borderColor: 'rgba(255,255,255,0.18)',
        },
        ruleLine: {
            lineHeight: 20,
            marginBottom: 10,
        },
        modalActions: {
            width: '100%',
            gap: 10,
        },
    });

export default AyoVsAIScreen;
