import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { View, StyleSheet, Modal, TouchableOpacity, ScrollView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import NeonContainer from '../components/NeonContainer';
import NeonText from '../components/NeonText';
import NeonButton from '../components/NeonButton';
import GlassView from '../components/GlassView';
import InGameOverlay from '../components/InGameOverlay';
import AyoBoardUI from '../components/AyoBoardUI';
import { useThemeVisuals } from '../context/ThemeContext';
import SocketService from '../services/socket';
import SoundService from '../services/SoundService';
import HapticService from '../services/HapticService';
import { useGameDisconnectHandler } from '../hooks/useGameDisconnectHandler';
import { P1, P2, getLegalMoves, sumSide, getOpponent } from '../utils/ayoRules';

const OnlineAyoScreen = ({ route, navigation }) => {
    const { COLORS, isLiquidGlass } = useThemeVisuals();
    const styles = useMemo(() => getStyles(COLORS, isLiquidGlass), [COLORS, isLiquidGlass]);
    const { room, playerName, gameState: initialGameState } = route.params;

    const isHost = Boolean(room?.players?.find((p) => p.name === playerName)?.isHost);

    useGameDisconnectHandler({
        navigation,
        room,
        playerName,
        exitScreen: 'Lobby',
        exitParams: { room, isHost },
    });

    const [gameState, setGameState] = useState(initialGameState);
    const [activeSowPit, setActiveSowPit] = useState(null);
    const [capturedPits, setCapturedPits] = useState([]);
    const [statusBanner, setStatusBanner] = useState(null);
    const [isSending, setIsSending] = useState(false);
    const [showRules, setShowRules] = useState(false);

    const myUserId = SocketService.userId;
    const lastAnimatedMoveRef = useRef(0);
    const timeoutsRef = useRef([]);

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

    useEffect(() => {
        return () => clearAllTimeouts();
    }, [clearAllTimeouts]);

    // Subscribe to server-authoritative state updates with cleanup
    useEffect(() => {
        const handleGameState = (data) => {
            if (data) {
                setGameState(data);
                setIsSending(false);
            }
        };
        const handleGameStateSync = (data) => {
            const gs = data?.gameState || data;
            if (gs && (data?.gameType === 'ayo' || !data?.gameType)) {
                setGameState(gs);
                setIsSending(false);
            }
        };
        const handleError = (err) => {
            setIsSending(false);
            if (err?.message) {
                setStatusBanner({
                    text: err.message.toUpperCase(),
                    color: COLORS.hotPink,
                    icon: 'alert-circle-outline',
                });
            }
        };

        SocketService.on('game-state', handleGameState);
        SocketService.on('game-state-sync', handleGameStateSync);
        SocketService.on('error', handleError);

        return () => {
            SocketService.off('game-state', handleGameState);
            SocketService.off('game-state-sync', handleGameStateSync);
            SocketService.off('error', handleError);
        };
    }, [COLORS.hotPink]);

    const myMatch = useMemo(() => {
        if (!gameState?.matches) return null;
        return gameState.matches.find((m) => m.p1 === myUserId || m.p2 === myUserId) || gameState.matches[0];
    }, [gameState, myUserId]);

    const myRole = myMatch?.p1 === myUserId ? P1 : myMatch?.p2 === myUserId ? P2 : P1;
    const isSpectator = myMatch && myMatch.p1 !== myUserId && myMatch.p2 !== myUserId;

    const resolvePlayerName = useCallback(
        (uid) => {
            if (!uid) return 'Player';
            if (uid === 'ai') return 'AI Bot';
            if (uid === myUserId) return playerName || 'You';
            const found = room?.players?.find(
                (p) => p.userId === uid || p.uid === uid || p.id === uid
            );
            return found?.name || 'Opponent';
        },
        [myUserId, playerName, room?.players]
    );

    const p1Name = resolvePlayerName(myMatch?.p1);
    const p2Name = resolvePlayerName(myMatch?.p2);

    const isMyTurn = Boolean(
        myMatch &&
            !isSpectator &&
            !myMatch.winner &&
            !myMatch.isDraw &&
            myMatch.turn === myRole
    );

    // Visual replay of the latest server-authoritative move trail & capture flash
    useEffect(() => {
        const lm = myMatch?.lastMove;
        if (!lm || !lm.moveNumber || lm.moveNumber === lastAnimatedMoveRef.current) return;
        lastAnimatedMoveRef.current = lm.moveNumber;

        clearAllTimeouts();
        setCapturedPits([]);
        setStatusBanner(null);

        const trail = Array.isArray(lm.sownPits) ? lm.sownPits : [];
        const stepMs = trail.length > 10 ? 75 : 105;

        trail.forEach((pitIdx, idx) => {
            scheduleTimeout(() => {
                setActiveSowPit(pitIdx);
                if (trail.length <= 10 || idx % 2 === 0) {
                    SoundService.playTick();
                }
            }, idx * stepMs);
        });

        scheduleTimeout(() => {
            setActiveSowPit(null);
            if (lm.capturedCount > 0) {
                setCapturedPits(lm.capturedPits || []);
                setStatusBanner({
                    text: `+${lm.capturedCount} SEED${lm.capturedCount > 1 ? 'S' : ''} CAPTURED!`,
                    color: COLORS.limeGlow || '#39FF14',
                    icon: 'sparkles',
                });
                SoundService.playCorrect();
                HapticService.correctAnswer();
                scheduleTimeout(() => setCapturedPits([]), 950);
            } else if (lm.grandSlamProtected) {
                setStatusBanner({
                    text: 'GRAND SLAM PROTECTED — NO CAPTURE',
                    color: '#FFD166',
                    icon: 'shield-checkmark-outline',
                });
            }
        }, trail.length * stepMs + 60);
    }, [COLORS.limeGlow, clearAllTimeouts, myMatch?.lastMove, scheduleTimeout]);

    // Victory audio feedback
    useEffect(() => {
        if (!gameState?.tournamentWinner) return;
        if (gameState.tournamentWinner === myUserId) {
            SoundService.playWinner();
            HapticService.winner();
        } else if (gameState.tournamentWinner !== 'draw') {
            SoundService.playWrong();
        }
    }, [gameState?.tournamentWinner, myUserId]);

    const handlePitPress = useCallback(
        async (pitIndex) => {
            if (!isMyTurn || isSending || !myMatch) return;
            setIsSending(true);
            HapticService.buttonTap();
            try {
                await SocketService.sendGameAction(room.id, 'ayo-move', {
                    matchId: myMatch.matchId,
                    pitIndex,
                });
            } catch (err) {
                setIsSending(false);
                setStatusBanner({
                    text: (err?.message || 'MOVE FAILED — RETRY').toUpperCase(),
                    color: COLORS.hotPink,
                    icon: 'alert-circle-outline',
                });
            }
        },
        [COLORS.hotPink, isMyTurn, isSending, myMatch, room.id]
    );

    const legalMoves = useMemo(() => {
        if (!myMatch || !isMyTurn || isSending) return [];
        return getLegalMoves(myMatch.pits, myRole);
    }, [isMyTurn, isSending, myMatch, myRole]);

    const mustFeed = useMemo(() => {
        if (!myMatch || myMatch.winner || myMatch.isDraw) return false;
        return sumSide(myMatch.pits, getOpponent(myMatch.turn)) === 0;
    }, [myMatch]);

    const handleReturnToLobby = useCallback(() => {
        clearAllTimeouts();
        navigation.navigate('Lobby', { room, isHost });
    }, [clearAllTimeouts, isHost, navigation, room]);

    if (!gameState || !myMatch) {
        return (
            <NeonContainer>
                <View style={styles.loadingWrap}>
                    <NeonText size={20} weight="bold" glow>
                        LOADING AYO MATCH...
                    </NeonText>
                </View>
            </NeonContainer>
        );
    }

    const tournamentOver = Boolean(gameState.phase === 'finished' || gameState.tournamentWinner);
    const matchOverWaiting = Boolean((myMatch.winner || myMatch.isDraw) && !tournamentOver);

    const tournamentHeading =
        gameState.tournamentWinner === 'draw'
            ? 'IT’S A 24–24 DRAW!'
            : gameState.tournamentWinner === myUserId
                ? 'VICTORY!'
                : `${resolvePlayerName(gameState.tournamentWinner).toUpperCase()} WINS!`;

    const tournamentColor =
        gameState.tournamentWinner === 'draw'
            ? '#FFD166'
            : gameState.tournamentWinner === myUserId
                ? COLORS.limeGlow || COLORS.neonCyan
                : COLORS.hotPink;

    return (
        <NeonContainer scrollable>
            <InGameOverlay
                room={room}
                playerName={playerName}
                navigation={navigation}
                gameName="Ayo / Oware"
            />

            <View style={styles.header}>
                <View>
                    <NeonText size={22} weight="bold" glow>
                        AYO / OWARE
                    </NeonText>
                    <NeonText size={11} color={COLORS.textMuted} style={{ letterSpacing: 1 }}>
                        ROUND {gameState.round || 1} • ONLINE {isSpectator ? '(SPECTATING)' : ''}
                    </NeonText>
                </View>

                <TouchableOpacity
                    style={styles.iconBtn}
                    onPress={() => setShowRules(true)}
                    accessibilityLabel="Show Ayo rules"
                >
                    <Ionicons name="help-circle-outline" size={22} color={COLORS.neonCyan} />
                </TouchableOpacity>
            </View>

            <View style={styles.turnIndicatorRow}>
                <View
                    style={[
                        styles.turnPill,
                        {
                            borderColor: isMyTurn ? COLORS.neonCyan : COLORS.hotPink,
                            backgroundColor: (isMyTurn ? COLORS.neonCyan : COLORS.hotPink) + '1A',
                        },
                    ]}
                >
                    <NeonText
                        size={12}
                        weight="bold"
                        color={isMyTurn ? COLORS.neonCyan : COLORS.hotPink}
                    >
                        {matchOverWaiting
                            ? 'MATCH COMPLETE — WAITING FOR OTHER TABLES...'
                            : isMyTurn
                                ? isSending
                                    ? 'SENDING MOVE...'
                                    : 'YOUR TURN — TAP A PIT TO SOW'
                                : `${(myMatch.turn === P1 ? p1Name : p2Name).toUpperCase()}'S TURN`}
                    </NeonText>
                </View>
            </View>

            <View style={styles.boardSection}>
                <AyoBoardUI
                    pits={myMatch.pits}
                    stores={myMatch.stores}
                    turn={myMatch.turn}
                    perspective={myRole}
                    p1Name={p1Name}
                    p2Name={p2Name}
                    legalMoves={legalMoves}
                    canInteractBottom={isMyTurn && !isSending}
                    canInteractTop={false}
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
                                1. <NeonText weight="bold" color="#FFD166">Sow Counter-Clockwise:</NeonText> Tap any non-empty pit on your side. Seeds drop 1-by-1 around the board (skipping the starting pit if 12+ seeds).
                            </NeonText>
                            <NeonText size={13} color={COLORS.white} style={styles.ruleLine}>
                                2. <NeonText weight="bold" color={COLORS.limeGlow}>Chain Captures:</NeonText> Land your last seed on an opponent pit bringing it to 2 or 3 seeds to capture it and contiguous 2s/3s behind it!
                            </NeonText>
                            <NeonText size={13} color={COLORS.white} style={styles.ruleLine}>
                                3. <NeonText weight="bold" color={COLORS.neonCyan}>No Starvation:</NeonText> Must feed an empty opponent side if possible. Grand Slam captures that wipe all opponent seeds are protected.
                            </NeonText>
                            <NeonText size={13} color={COLORS.white} style={styles.ruleLine}>
                                4. <NeonText weight="bold" color={COLORS.hotPink}>Victory:</NeonText> First to capture 25 seeds wins!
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

            {/* Tournament / Match Victory Modal */}
            <Modal visible={tournamentOver} transparent animationType="fade" onRequestClose={handleReturnToLobby}>
                <View style={styles.modalBackdrop}>
                    <GlassView
                        style={[styles.modalCard, { borderColor: tournamentColor, borderWidth: 2 }]}
                        intensity="high"
                        borderRadius={24}
                    >
                        <Ionicons
                            name={gameState.tournamentWinner === 'draw' ? 'git-compare-outline' : 'trophy'}
                            size={54}
                            color={tournamentColor}
                            style={{ marginBottom: 10 }}
                        />
                        <NeonText size={24} weight="bold" color={tournamentColor} glow style={{ textAlign: 'center' }}>
                            {tournamentHeading}
                        </NeonText>
                        <NeonText size={14} color={COLORS.textMuted} style={{ marginTop: 8, marginBottom: 18 }}>
                            {p1Name}: {myMatch.stores.p1}  •  {p2Name}: {myMatch.stores.p2}
                        </NeonText>
                        <NeonButton
                            title="BACK TO LOBBY"
                            onPress={handleReturnToLobby}
                            style={{ width: '100%' }}
                        />
                    </GlassView>
                </View>
            </Modal>
        </NeonContainer>
    );
};

const getStyles = (COLORS, isLiquidGlass) =>
    StyleSheet.create({
        loadingWrap: { flex: 1, justifyContent: 'center', alignItems: 'center' },
        header: {
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginTop: 48,
            marginBottom: 10,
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
    });

export default OnlineAyoScreen;
