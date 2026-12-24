import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
    Animated,
    Easing,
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
import InGameOverlay from '../components/InGameOverlay';
import DraftBoardUI from '../components/DraftBoardUI';
import { useThemeVisuals } from '../context/ThemeContext';
import SocketService from '../services/socket';
import SoundService from '../services/SoundService';
import HapticService from '../services/HapticService';
import { useGameDisconnectHandler } from '../hooks/useGameDisconnectHandler';
import { P1, P2, getLegalMoves, countPieces } from '../utils/draftRules';

const USE_NATIVE_DRIVER = Platform.OS !== 'web';

const OnlineDraftScreen = ({ route, navigation }) => {
    const { COLORS, reduceMotion } = useThemeVisuals();
    const insets = useSafeAreaInsets();
    const { width: SW, height: SH } = useWindowDimensions();

    const { room, playerName, gameState: initialGameState } = route.params;
    const isHost = Boolean(room?.players?.find((p) => p.name === playerName)?.isHost);
    const myUserId = SocketService.userId;

    useGameDisconnectHandler({
        navigation,
        room,
        playerName,
        exitScreen: 'Lobby',
        exitParams: { room, isHost },
    });

    const [gameState, setGameState] = useState(initialGameState || null);
    const [selectedSquare, setSelectedSquare] = useState(null);
    const [isSending, setIsSending] = useState(false);
    const [animatingSegment, setAnimatingSegment] = useState(null);
    const [showRules, setShowRules] = useState(false);
    const [errorBanner, setErrorBanner] = useState('');

    const moveAnim = useRef(new Animated.Value(0)).current;
    const activeAnimRef = useRef(null);
    const lastAnimatedKeyRef = useRef(
        initialGameState?.matches?.[0]
            ? `${initialGameState.matches[0].matchId}:${initialGameState.matches[0].moveCount || 0}`
            : ''
    );

    const BOARD_SIZE = useMemo(() => {
        const availW = SW - insets.left - insets.right - 20;
        const availH = SH - insets.top - insets.bottom - 230;
        const raw = Math.max(240, Math.min(availW, availH, 520));
        return Math.floor(raw / 10) * 10;
    }, [SW, SH, insets.top, insets.bottom, insets.left, insets.right]);

    useEffect(() => {
        const handleState = (data) => {
            if (!data) return;
            setIsSending(false);
            setSelectedSquare(null);
            setErrorBanner('');
            setGameState((prev) => {
                const prevMove = prev?.matches?.[0]?.moveCount || 0;
                const nextMove = data?.matches?.[0]?.moveCount || 0;
                if (nextMove > prevMove) {
                    const caps = data?.matches?.[0]?.lastMove?.captures?.length || 0;
                    if (caps > 0) {
                        SoundService.playCorrect();
                        HapticService.correctAnswer();
                    } else {
                        SoundService.playTick();
                    }
                }
                return data;
            });
        };
        const handleSync = (data) => {
            const gs = data?.gameState || data;
            if (gs && (data?.gameType === 'draft' || gs.type === 'draft')) {
                setIsSending(false);
                setSelectedSquare(null);
                setGameState(gs);
            }
        };
        const handleError = (err) => {
            setIsSending(false);
            if (err?.message) setErrorBanner(err.message);
        };

        SocketService.on('game-state', handleState);
        SocketService.on('game-state-sync', handleSync);
        SocketService.on('error', handleError);

        if (!initialGameState) {
            SocketService.sendGameAction(room.id, 'draft-get-state', {}).catch(() => {});
        }

        return () => {
            SocketService.off('game-state', handleState);
            SocketService.off('game-state-sync', handleSync);
            SocketService.off('error', handleError);
        };
    }, [initialGameState, room.id]);

    const myMatch = useMemo(() => {
        if (!gameState?.matches) return null;
        return (
            gameState.matches.find((m) => m.p1 === myUserId || m.p2 === myUserId) ||
            gameState.matches[0]
        );
    }, [gameState, myUserId]);

    const myRole = myMatch?.p1 === myUserId ? P1 : myMatch?.p2 === myUserId ? P2 : P1;
    const isSpectator = Boolean(myMatch && myMatch.p1 !== myUserId && myMatch.p2 !== myUserId);

    const resolveName = useCallback(
        (uid) => {
            if (!uid) return 'Player';
            if (uid === 'ai') return 'AI Bot';
            if (uid === myUserId) return playerName || 'You';
            const p = room?.players?.find(
                (pl) => pl.userId === uid || pl.uid === uid || pl.id === uid
            );
            return p?.name || 'Opponent';
        },
        [myUserId, playerName, room?.players]
    );

    const p1Name = resolveName(myMatch?.p1);
    const p2Name = resolveName(myMatch?.p2);

    const isMyTurn = Boolean(
        myMatch &&
            !isSpectator &&
            !myMatch.winner &&
            !myMatch.isDraw &&
            myMatch.turn === myRole
    );

    const legalMoves = useMemo(() => {
        if (!myMatch || !isMyTurn || isSending) return [];
        return getLegalMoves(myMatch.board, myRole);
    }, [isMyTurn, isSending, myMatch, myRole]);

    const counts = useMemo(
        () => (myMatch?.board ? countPieces(myMatch.board) : { p1: 20, p2: 20, p1Kings: 0, p2Kings: 0 }),
        [myMatch?.board]
    );

    // Smooth Checkers-style puck glide whenever a server-confirmed move arrives (own or opponent)
    useEffect(() => {
        if (!myMatch?.lastMove || !myMatch.moveCount) return undefined;
        const moveKey = `${myMatch.matchId}:${myMatch.moveCount}`;
        if (lastAnimatedKeyRef.current === moveKey) return undefined;
        lastAnimatedKeyRef.current = moveKey;

        if (reduceMotion) return undefined;

        const { lastMove } = myMatch;
        if (!lastMove.from || !lastMove.to) return undefined;

        const waypoints = [
            lastMove.from,
            ...(lastMove.path?.length ? lastMove.path : [lastMove.to]),
        ];
        if (waypoints.length < 2) return undefined;

        const landedPiece = myMatch.board?.[lastMove.to.r]?.[lastMove.to.c];
        const pieceCopy = landedPiece
            ? { ...landedPiece, isKing: lastMove.promoted ? false : landedPiece.isKing }
            : { owner: lastMove.player || P1, isKing: false };
        const isMultiJump = waypoints.length > 2;
        const segDuration = isMultiJump ? 280 : 420;
        const isJump = (lastMove.captures?.length || 0) > 0;

        if (activeAnimRef.current) {
            activeAnimRef.current.stop();
            activeAnimRef.current = null;
        }

        let cancelled = false;
        const runSegment = (idx) => {
            if (cancelled) return;
            if (idx >= waypoints.length - 1) {
                activeAnimRef.current = null;
                setAnimatingSegment(null);
                return;
            }
            setAnimatingSegment({
                from: waypoints[idx],
                to: waypoints[idx + 1],
                piece: pieceCopy,
                hideSquare: lastMove.to,
                isJump,
            });
            moveAnim.setValue(0);

            const anim = Animated.timing(moveAnim, {
                toValue: 1,
                duration: segDuration,
                easing: Easing.out(Easing.quad),
                useNativeDriver: USE_NATIVE_DRIVER,
            });
            activeAnimRef.current = anim;
            anim.start(({ finished }) => {
                if (!finished || cancelled) return;
                if (idx < waypoints.length - 2) {
                    SoundService.playTick();
                }
                runSegment(idx + 1);
            });
        };

        runSegment(0);

        return () => {
            cancelled = true;
            if (activeAnimRef.current) {
                activeAnimRef.current.stop();
                activeAnimRef.current = null;
            }
            setAnimatingSegment(null);
        };
    }, [myMatch, moveAnim, reduceMotion]);

    useEffect(() => {
        if (!gameState?.tournamentWinner) return;
        if (gameState.tournamentWinner === myUserId) {
            SoundService.playWinner();
            HapticService.winner();
        } else if (gameState.tournamentWinner !== 'draw') {
            SoundService.playWrong();
        }
    }, [gameState?.tournamentWinner, myUserId]);

    const handleSquarePress = useCallback(
        async (r, c, destMove) => {
            if (!isMyTurn || isSending || !myMatch) return;

            if (destMove) {
                setIsSending(true);
                setSelectedSquare(null);
                HapticService.buttonTap();
                try {
                    await SocketService.sendGameAction(room.id, 'draft-move', {
                        matchId: myMatch.matchId,
                        moveId: destMove.id,
                        from: destMove.from,
                        to: destMove.to,
                    });
                } catch (err) {
                    setIsSending(false);
                    setErrorBanner(err?.message || 'Move failed — try again');
                }
                return;
            }

            const hasMove = legalMoves.some((m) => m.from.r === r && m.from.c === c);
            if (hasMove) {
                HapticService.selection?.();
                setSelectedSquare((prev) =>
                    prev && prev.r === r && prev.c === c ? null : { r, c }
                );
            } else {
                setSelectedSquare(null);
            }
        },
        [isMyTurn, isSending, legalMoves, myMatch, room.id]
    );

    if (!gameState || !myMatch) {
        return (
            <View style={[styles.screen, { justifyContent: 'center', alignItems: 'center' }]}>
                <NeonText size={20} weight="bold" glow>
                    LOADING NIGERIAN DRAFT…
                </NeonText>
            </View>
        );
    }

    const tournamentOver = Boolean(gameState.phase === 'finished' || gameState.tournamentWinner);
    const matchWaiting = Boolean((myMatch.winner || myMatch.isDraw) && !tournamentOver);
    const activeAccent = isMyTurn ? COLORS.neonCyan : COLORS.hotPink;

    const tournamentTitle =
        gameState.tournamentWinner === 'draw'
            ? 'MATCH DRAWN!'
            : gameState.tournamentWinner === myUserId
                ? 'VICTORY!'
                : `${resolveName(gameState.tournamentWinner).toUpperCase()} WINS!`;

    const tournamentColor =
        gameState.tournamentWinner === 'draw'
            ? '#FFD166'
            : gameState.tournamentWinner === myUserId
                ? COLORS.limeGlow || COLORS.neonCyan
                : COLORS.hotPink;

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
                gameName="Nigerian Draft"
            />

            {/* Header */}
            <View style={styles.header}>
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.iconBtn}>
                    <Ionicons name="chevron-back" size={22} color="#CBD5E1" />
                </TouchableOpacity>
                <View style={{ alignItems: 'center' }}>
                    <NeonText size={18} weight="bold" glow>
                        NIGERIAN DRAFT
                    </NeonText>
                    <NeonText size={9} color={COLORS.neonCyan} weight="bold" style={{ letterSpacing: 1 }}>
                        ROUND {gameState.round || 1} • ROOM {room?.id || ''}
                    </NeonText>
                </View>
                <TouchableOpacity onPress={() => setShowRules(true)} style={styles.iconBtn}>
                    <Ionicons name="help-circle-outline" size={20} color={COLORS.neonCyan} />
                </TouchableOpacity>
            </View>

            {/* Turn Pill */}
            <View style={styles.turnRow}>
                <View style={[styles.turnPill, { borderColor: activeAccent, backgroundColor: activeAccent + '1A' }]}>
                    <NeonText size={11} weight="bold" color={activeAccent}>
                        {matchWaiting
                            ? 'MATCH COMPLETE — WAITING FOR OTHER TABLES…'
                            : isMyTurn
                                ? isSending
                                    ? 'SENDING MOVE…'
                                    : 'YOUR TURN — SELECT A PIECE'
                                : `${(myMatch.turn === P1 ? p1Name : p2Name).toUpperCase()}’S TURN`}
                    </NeonText>
                </View>
                {Boolean(errorBanner) && (
                    <NeonText size={11} color={COLORS.hotPink} style={{ marginTop: 3 }}>
                        {errorBanner}
                    </NeonText>
                )}
            </View>

            {/* Perspective-Flipped 10x10 Board */}
            <View style={styles.boardCenter}>
                <DraftBoardUI
                    boardSize={BOARD_SIZE}
                    board={myMatch.board}
                    turn={myMatch.turn}
                    perspective={myRole}
                    p1Name={p1Name}
                    p2Name={p2Name}
                    counts={counts}
                    legalMoves={legalMoves}
                    selectedSquare={selectedSquare}
                    lastMove={myMatch.lastMove}
                    animatingSegment={animatingSegment}
                    moveAnim={moveAnim}
                    canInteract={isMyTurn && !isSending && !animatingSegment}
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
                                1. <NeonText weight="bold" color="#FFD166">Backward Captures:</NeonText> Men move 1 square diagonally forward, but capture 1 jump forward OR backward!
                            </NeonText>
                            <NeonText size={13} color={COLORS.white} style={styles.ruleItem}>
                                2. <NeonText weight="bold" color={COLORS.neonCyan}>Flying Kings:</NeonText> End a move on the opponent’s back row to crown a Flying King — slides & captures across any open diagonal distance!
                            </NeonText>
                            <NeonText size={13} color={COLORS.white} style={styles.ruleItem}>
                                3. <NeonText weight="bold" color={COLORS.limeGlow}>Maximum Capture Rule:</NeonText> Capturing is mandatory, and you must take the path that captures the greatest number of pieces.
                            </NeonText>
                        </ScrollView>
                        <NeonButton title="GOT IT" onPress={() => setShowRules(false)} style={{ width: '100%', marginTop: 14 }} />
                    </GlassView>
                </View>
            </Modal>

            {/* Victory Modal */}
            <Modal visible={tournamentOver} transparent animationType="fade" onRequestClose={() => navigation.navigate('Lobby', { room, isHost })}>
                <View style={styles.modalBackdrop}>
                    <GlassView
                        material="sheet"
                        radius={24}
                        style={[styles.modalCard, { borderColor: tournamentColor }]}
                    >
                        <Ionicons
                            name={gameState.tournamentWinner === 'draw' ? 'git-compare-outline' : 'trophy'}
                            size={54}
                            color={tournamentColor}
                            style={{ marginBottom: 8 }}
                        />
                        <NeonText size={24} weight="bold" glow color={tournamentColor} style={{ textAlign: 'center' }}>
                            {tournamentTitle}
                        </NeonText>
                        <NeonText size={13} color="#94A3B8" style={{ marginTop: 6, marginBottom: 18 }}>
                            {p1Name}: {counts.p1} left • {p2Name}: {counts.p2} left
                        </NeonText>
                        <NeonButton
                            title="BACK TO LOBBY"
                            onPress={() => navigation.navigate('Lobby', { room, isHost })}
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

export default OnlineDraftScreen;
