import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
    View,
    StyleSheet,
    TouchableOpacity,
    Modal,
    ScrollView,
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
import DraftBoardUI from '../components/DraftBoardUI';
import { useThemeVisuals } from '../context/ThemeContext';
import SoundService from '../services/SoundService';
import HapticService from '../services/HapticService';
import {
    P1,
    P2,
    MAX_QUIET_KING_MOVES,
    createInitialBoard,
    cloneBoard,
    getLegalMoves,
    applyDraftMove,
    countPieces,
    getDraftAIMove,
} from '../utils/draftRules';

const DraftVsAIScreen = ({ route, navigation }) => {
    const { COLORS } = useThemeVisuals();
    const insets = useSafeAreaInsets();
    const { width: SW, height: SH } = useWindowDimensions();

    const { players = [], isSinglePlayer = true, difficulty = 'medium' } = route.params || {};
    const p1Name = players[0]?.name || 'You';
    const p2Name = isSinglePlayer
        ? `AI (${difficulty.toUpperCase()})`
        : players[1]?.name || 'Player 2';

    const [board, setBoard] = useState(() => createInitialBoard());
    const [turn, setTurn] = useState(P1);
    const [selectedSquare, setSelectedSquare] = useState(null);
    const [lastMove, setLastMove] = useState(null);
    const [quietKingMoves, setQuietKingMoves] = useState(0);
    const [winner, setWinner] = useState(null);
    const [isDraw, setIsDraw] = useState(false);
    const [isAnimating, setIsAnimating] = useState(false);
    const [showRules, setShowRules] = useState(false);

    const boardRef = useRef(board);
    boardRef.current = board;
    const quietRef = useRef(quietKingMoves);
    quietRef.current = quietKingMoves;
    const timersRef = useRef([]);

    // Viewport-locked responsive board sizing (fits mobile portrait, tablet, & desktop!)
    const BOARD_SIZE = useMemo(() => {
        const availW = SW - insets.left - insets.right - 20;
        const availH = SH - insets.top - insets.bottom - 220;
        const raw = Math.max(240, Math.min(availW, availH, 520));
        return Math.floor(raw / 10) * 10;
    }, [SW, SH, insets.top, insets.bottom, insets.left, insets.right]);

    const clearAllTimers = useCallback(() => {
        timersRef.current.forEach(clearTimeout);
        timersRef.current = [];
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

    const legalMoves = useMemo(() => {
        if (winner || isDraw || isAnimating) return [];
        return getLegalMoves(board, turn);
    }, [board, isAnimating, isDraw, turn, winner]);

    const counts = useMemo(() => countPieces(board), [board]);

    const executeMove = useCallback(
        (move, mover) => {
            setSelectedSquare(null);
            const currentBoard = boardRef.current;
            const movingPiece = currentBoard[move.from.r][move.from.c];

            const commitFinal = () => {
                const { board: finalBoard, promoted } = applyDraftMove(currentBoard, move);
                const nextQuiet =
                    movingPiece?.isKing && move.captures.length === 0
                        ? quietRef.current + 1
                        : 0;

                setBoard(finalBoard);
                setQuietKingMoves(nextQuiet);
                setLastMove({ ...move, promoted, player: mover });

                if (move.captures.length > 0) {
                    SoundService.playCorrect();
                    HapticService.correctAnswer();
                } else {
                    SoundService.playTick();
                    HapticService.buttonTap();
                }

                const nextTurn = mover === P1 ? P2 : P1;
                const nextCounts = countPieces(finalBoard);

                if (nextCounts.p1 === 0) {
                    setWinner(P2);
                    if (!isSinglePlayer) SoundService.playWinner();
                    else SoundService.playWrong();
                } else if (nextCounts.p2 === 0) {
                    setWinner(P1);
                    SoundService.playWinner();
                    HapticService.winner();
                } else {
                    const nextLegal = getLegalMoves(finalBoard, nextTurn);
                    if (nextLegal.length === 0) {
                        setWinner(mover);
                        if (mover === P1 || !isSinglePlayer) {
                            SoundService.playWinner();
                            HapticService.winner();
                        } else {
                            SoundService.playWrong();
                        }
                    } else if (nextQuiet >= MAX_QUIET_KING_MOVES) {
                        setIsDraw(true);
                    } else {
                        setTurn(nextTurn);
                    }
                }
                setIsAnimating(false);
            };

            // Animate multi-jump chains step-by-step!
            if (move.path.length > 1) {
                setIsAnimating(true);
                const temp = cloneBoard(currentBoard);
                const pCopy = { ...temp[move.from.r][move.from.c] };
                temp[move.from.r][move.from.c] = null;

                move.path.forEach((stepPt, idx) => {
                    schedule(() => {
                        const frame = cloneBoard(temp);
                        frame[stepPt.r][stepPt.c] = pCopy;
                        setBoard(frame);
                        SoundService.playTick();
                    }, (idx + 1) * 180);
                });

                schedule(commitFinal, move.path.length * 180 + 80);
            } else {
                commitFinal();
            }
        },
        [isSinglePlayer, schedule]
    );

    // AI Turn Effect
    useEffect(() => {
        if (!isSinglePlayer || winner || isDraw || isAnimating) return;
        if (turn !== P2) return;

        const id = schedule(() => {
            const chosen = getDraftAIMove(boardRef.current, P2, difficulty);
            if (!chosen) {
                setWinner(P1);
                SoundService.playWinner();
            } else {
                executeMove(chosen, P2);
            }
        }, 550);

        return () => clearTimeout(id);
    }, [difficulty, executeMove, isAnimating, isDraw, isSinglePlayer, schedule, turn, winner]);

    const handleSquarePress = useCallback(
        (r, c, destMove) => {
            if (winner || isDraw || isAnimating) return;
            if (isSinglePlayer && turn !== P1) return;

            if (destMove) {
                executeMove(destMove, turn);
                return;
            }

            const hasMoveFromHere = legalMoves.some((m) => m.from.r === r && m.from.c === c);
            if (hasMoveFromHere) {
                HapticService.selection?.();
                setSelectedSquare((prev) =>
                    prev && prev.r === r && prev.c === c ? null : { r, c }
                );
            } else {
                setSelectedSquare(null);
            }
        },
        [executeMove, isAnimating, isDraw, isSinglePlayer, legalMoves, turn, winner]
    );

    const handleRestart = () => {
        clearAllTimers();
        setBoard(createInitialBoard());
        setTurn(P1);
        setSelectedSquare(null);
        setLastMove(null);
        setQuietKingMoves(0);
        setWinner(null);
        setIsDraw(false);
        setIsAnimating(false);
        SoundService.playGameStart();
    };

    const isGameOver = Boolean(winner || isDraw);
    const activeAccent = turn === P1 ? COLORS.neonCyan : COLORS.hotPink;
    const winnerHeading = isDraw
        ? 'MATCH DRAWN!'
        : winner === P1
            ? `${p1Name.toUpperCase()} WINS!`
            : `${p2Name.toUpperCase()} WINS!`;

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
                        NIGERIAN DRAFT
                    </NeonText>
                    <NeonText size={9} color={COLORS.neonCyan} weight="bold" style={{ letterSpacing: 1 }}>
                        10×10 • {isSinglePlayer ? `VS AI (${difficulty.toUpperCase()})` : '2P PASS & PLAY'}
                    </NeonText>
                </View>

                <View style={{ flexDirection: 'row', gap: 6 }}>
                    <TouchableOpacity onPress={() => setShowRules(true)} style={styles.iconBtn}>
                        <Ionicons name="help-circle-outline" size={20} color={COLORS.neonCyan} />
                    </TouchableOpacity>
                    <TouchableOpacity onPress={handleRestart} style={styles.iconBtn}>
                        <Ionicons name="refresh-outline" size={19} color="#CBD5E1" />
                    </TouchableOpacity>
                </View>
            </View>

            {/* Turn Pill */}
            <View style={styles.turnRow}>
                <View
                    style={[
                        styles.turnPill,
                        { borderColor: activeAccent, backgroundColor: activeAccent + '1A' },
                    ]}
                >
                    <NeonText size={11} weight="bold" color={activeAccent}>
                        {isGameOver
                            ? winnerHeading
                            : isSinglePlayer && turn === P2
                                ? 'AI IS CALCULATING…'
                                : `${(turn === P1 ? p1Name : p2Name).toUpperCase()}’S TURN`}
                    </NeonText>
                </View>
            </View>

            {/* 10x10 Board */}
            <View style={styles.boardCenter}>
                <DraftBoardUI
                    boardSize={BOARD_SIZE}
                    board={board}
                    turn={turn}
                    perspective={P1}
                    p1Name={p1Name}
                    p2Name={p2Name}
                    counts={counts}
                    legalMoves={legalMoves}
                    selectedSquare={selectedSquare}
                    lastMove={lastMove}
                    canInteract={!isGameOver && !isAnimating && (!isSinglePlayer || turn === P1)}
                    onSquarePress={handleSquarePress}
                />
            </View>

            {/* Rules Modal */}
            <Modal visible={showRules} transparent animationType="fade" onRequestClose={() => setShowRules(false)}>
                <View style={styles.modalBackdrop}>
                    <GlassView material="sheet" radius={22} style={styles.modalCard}>
                        <NeonText size={19} weight="bold" color={COLORS.neonCyan} style={{ marginBottom: 10 }}>
                            10×10 NIGERIAN DRAFT RULES
                        </NeonText>
                        <ScrollView style={{ maxHeight: 280 }}>
                            <NeonText size={13} color={COLORS.white} style={styles.ruleItem}>
                                1. <NeonText weight="bold" color="#FFD166">Backward Captures:</NeonText> Regular pieces move 1 square diagonally forward, but can JUMP opponent pieces both forward AND backward!
                            </NeonText>
                            <NeonText size={13} color={COLORS.white} style={styles.ruleItem}>
                                2. <NeonText weight="bold" color={COLORS.neonCyan}>Flying Kings:</NeonText> Reach the opponent’s back row at the end of a move to crown a Flying King — it slides and captures from any distance along open diagonals!
                            </NeonText>
                            <NeonText size={13} color={COLORS.white} style={styles.ruleItem}>
                                3. <NeonText weight="bold" color={COLORS.limeGlow}>Maximum Capture Rule:</NeonText> Capturing is mandatory. When multiple capture paths exist, you must take the sequence that captures the most pieces.
                            </NeonText>
                        </ScrollView>
                        <NeonButton title="GOT IT" onPress={() => setShowRules(false)} style={{ width: '100%', marginTop: 14 }} />
                    </GlassView>
                </View>
            </Modal>

            {/* Victory Modal */}
            <Modal visible={isGameOver} transparent animationType="fade" onRequestClose={handleExit}>
                <View style={styles.modalBackdrop}>
                    <GlassView
                        material="sheet"
                        radius={24}
                        style={[
                            styles.modalCard,
                            { borderColor: isDraw ? '#FFD166' : winner === P1 ? COLORS.neonCyan : COLORS.hotPink },
                        ]}
                    >
                        <Ionicons
                            name={isDraw ? 'git-compare-outline' : 'trophy'}
                            size={54}
                            color={isDraw ? '#FFD166' : winner === P1 ? COLORS.neonCyan : COLORS.hotPink}
                            style={{ marginBottom: 8 }}
                        />
                        <NeonText
                            size={24}
                            weight="bold"
                            glow
                            color={isDraw ? '#FFD166' : winner === P1 ? COLORS.neonCyan : COLORS.hotPink}
                            style={{ textAlign: 'center' }}
                        >
                            {winnerHeading}
                        </NeonText>
                        <NeonText size={13} color="#94A3B8" style={{ marginTop: 6, marginBottom: 18 }}>
                            {p1Name}: {counts.p1} left • {p2Name}: {counts.p2} left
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
        width: 35,
        height: 35,
        borderRadius: 18,
        backgroundColor: 'rgba(255,255,255,0.06)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    turnRow: {
        alignItems: 'center',
        marginBottom: 4,
    },
    turnPill: {
        paddingHorizontal: 14,
        paddingVertical: 4,
        borderRadius: 14,
        borderWidth: 1.5,
    },
    boardCenter: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
    },
    modalBackdrop: {
        flex: 1,
        backgroundColor: 'rgba(4,6,16,0.85)',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 24,
    },
    modalCard: {
        width: '100%',
        maxWidth: 380,
        padding: 24,
        alignItems: 'center',
        borderWidth: 2,
        borderColor: 'rgba(0, 240, 255, 0.4)',
        backgroundColor: '#0E0E24',
    },
    ruleItem: {
        lineHeight: 20,
        marginBottom: 10,
    },
});

export default DraftVsAIScreen;
