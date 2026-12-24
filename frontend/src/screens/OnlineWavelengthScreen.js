import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
    View,
    StyleSheet,
    TextInput,
    Modal,
    useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import NeonContainer from '../components/NeonContainer';
import NeonText from '../components/NeonText';
import NeonButton from '../components/NeonButton';
import GlassView from '../components/GlassView';
import InGameOverlay from '../components/InGameOverlay';
import WavelengthDial from '../components/WavelengthDial';
import { useThemeVisuals } from '../context/ThemeContext';
import SocketService from '../services/socket';
import SoundService from '../services/SoundService';
import HapticService from '../services/HapticService';
import { useGameDisconnectHandler } from '../hooks/useGameDisconnectHandler';

const TIER_META = {
    bullseye: { label: 'BULLSEYE +4', color: '#00F0FF' },
    close: { label: 'SO CLOSE +3', color: '#39FF14' },
    near: { label: 'NEAR +2', color: '#FFD166' },
    miss: { label: 'MISS +0', color: '#FF4D6D' },
};

const OnlineWavelengthScreen = ({ route, navigation }) => {
    const { COLORS } = useThemeVisuals();
    const { width: SW } = useWindowDimensions();
    const { room, playerName, isHost, gameState: initialGameState } = route.params;
    const myUserId = SocketService.userId;

    const [gameState, setGameState] = useState(initialGameState || null);
    const [clueDraft, setClueDraft] = useState('');
    const [dialGuess, setDialGuess] = useState(50);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [errorText, setErrorText] = useState('');

    const dialWidth = Math.min(SW - 36, 440);

    const applyServerState = useCallback(
        (gs) => {
            if (!gs) return;
            setIsSubmitting(false);
            setErrorText('');
            setGameState((prev) => {
                // Reset local draft inputs when advancing to a fresh round
                if (!prev || prev.round !== gs.round) {
                    setClueDraft('');
                    setDialGuess(50);
                }
                if (prev?.phase !== 'reveal' && gs.phase === 'reveal') {
                    const hitBullseye = gs.roundResults?.guesses?.some((g) => g.tier === 'bullseye');
                    if (hitBullseye) {
                        SoundService.playWinner();
                        HapticService.winner();
                    } else {
                        SoundService.playCorrect();
                        HapticService.correctAnswer();
                    }
                }
                return gs;
            });
            if (typeof gs.myLockedGuess === 'number') {
                setDialGuess(gs.myLockedGuess);
            }
        },
        []
    );

    const handleStateSync = useCallback(
        (data) => {
            if (data?.gameState) applyServerState(data.gameState);
        },
        [applyServerState]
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
        const onState = (data) => applyServerState(data?.gameState || data);
        const onSync = (data) => {
            const gs = data?.gameState || data;
            if (gs && (data?.gameType === 'wavelength' || gs.type === 'wavelength')) {
                applyServerState(gs);
            }
        };
        const onError = (err) => {
            setIsSubmitting(false);
            if (err?.message) setErrorText(err.message);
        };

        SocketService.on('wavelength-state', onState);
        SocketService.on('game-state-sync', onSync);
        SocketService.on('error', onError);

        if (!initialGameState) {
            SocketService.sendGameAction(room.id, 'wavelength-get-state', {}).catch(() => {});
        }

        return () => {
            SocketService.off('wavelength-state', onState);
            SocketService.off('game-state-sync', onSync);
            SocketService.off('error', onError);
        };
    }, [applyServerState, initialGameState, room.id]);

    const playersList = useMemo(() => gameState?.players || [], [gameState?.players]);
    const isPsychic = Boolean(gameState && gameState.psychicId === myUserId);
    const hasLockedGuess = useMemo(
        () => Boolean(gameState?.lockedUserIds?.includes(myUserId)),
        [gameState?.lockedUserIds, myUserId]
    );

    const handleSendClue = async () => {
        const trimmed = clueDraft.trim();
        if (!trimmed || isSubmitting) return;
        setIsSubmitting(true);
        setErrorText('');
        try {
            await SocketService.sendGameAction(room.id, 'wavelength-submit-clue', { clue: trimmed });
        } catch (err) {
            setIsSubmitting(false);
            setErrorText(err?.message || 'Could not send clue');
        }
    };

    const handleLockGuess = async () => {
        if (isSubmitting || hasLockedGuess || isPsychic) return;
        setIsSubmitting(true);
        setErrorText('');
        HapticService.impact('medium');
        try {
            await SocketService.sendGameAction(room.id, 'wavelength-submit-guess', { value: dialGuess });
        } catch (err) {
            setIsSubmitting(false);
            setErrorText(err?.message || 'Could not lock guess');
        }
    };

    const handleNextRound = async () => {
        if (isSubmitting) return;
        setIsSubmitting(true);
        try {
            await SocketService.sendGameAction(room.id, 'wavelength-next-round', {});
        } catch (err) {
            setIsSubmitting(false);
            setErrorText(err?.message || 'Could not advance round');
        }
    };

    const sortedStandings = useMemo(
        () => [...playersList].sort((a, b) => b.score - a.score),
        [playersList]
    );

    if (!gameState) {
        return (
            <NeonContainer>
                <View style={styles.loadingWrap}>
                    <NeonText size={22} weight="bold" glow>
                        TUNING WAVELENGTH…
                    </NeonText>
                </View>
            </NeonContainer>
        );
    }

    const phase = gameState.phase;
    const spectrum = gameState.spectrum || { left: 'Left', right: 'Right' };
    const canAdvance = isHost || isPsychic;

    return (
        <NeonContainer scrollable>
            <InGameOverlay
                room={room}
                playerName={playerName}
                navigation={navigation}
                gameName="Wavelength"
            />

            <View style={styles.contentColumn}>
                {/* Header */}
                <View style={styles.header}>
                    <View>
                        <NeonText size={22} weight="bold" glow>
                            WAVELENGTH
                        </NeonText>
                        <NeonText size={11} color={COLORS.neonCyan} style={{ letterSpacing: 1 }}>
                            ROUND {gameState.round}/{gameState.totalRounds} • PSYCHIC: {(gameState.psychicName || '').toUpperCase()}
                        </NeonText>
                    </View>
                    <GlassView material="control" radius={14} style={styles.myScoreBadge}>
                        <NeonText size={10} color={COLORS.textMuted}>
                            SCORE
                        </NeonText>
                        <NeonText size={18} weight="bold" color={COLORS.limeGlow}>
                            {playersList.find((p) => p.userId === myUserId)?.score ?? 0}
                        </NeonText>
                    </GlassView>
                </View>

                {/* Active Clue Banner (shown during guessing & reveal) */}
                {Boolean(gameState.clue) && (
                    <GlassView material="content" radius={16} style={styles.clueBanner}>
                        <NeonText size={10} weight="bold" color={COLORS.hotPink} style={{ letterSpacing: 1.5 }}>
                            {gameState.psychicName?.toUpperCase()}’S CLUE
                        </NeonText>
                        <NeonText size={22} weight="bold" glow color={COLORS.white} style={{ textAlign: 'center', marginTop: 4 }}>
                            “{gameState.clue}”
                        </NeonText>
                    </GlassView>
                )}

                {/* Semicircle Spectrum Dial */}
                <WavelengthDial
                    width={dialWidth}
                    leftLabel={spectrum.left}
                    rightLabel={spectrum.right}
                    value={dialGuess}
                    onChange={setDialGuess}
                    interactive={phase === 'guessing' && !isPsychic && !hasLockedGuess}
                    showNeedle={phase === 'guessing' && !isPsychic}
                    showTarget={
                        (phase === 'clue' && isPsychic) ||
                        (phase === 'guessing' && isPsychic) ||
                        phase === 'reveal' ||
                        phase === 'finished'
                    }
                    targetValue={gameState.targetValue}
                    revealPins={phase === 'reveal' ? gameState.roundResults?.guesses || [] : []}
                    needleColor={COLORS.neonCyan}
                />

                {Boolean(errorText) && (
                    <NeonText size={12} color={COLORS.hotPink} style={{ textAlign: 'center', marginTop: 8 }}>
                        {errorText}
                    </NeonText>
                )}

                {/* Phase Controls */}
                {phase === 'clue' && (
                    <GlassView material="content" radius={18} style={styles.phaseCard}>
                        {isPsychic ? (
                            <>
                                <NeonText size={13} weight="bold" color={COLORS.limeGlow} style={{ marginBottom: 4 }}>
                                    YOU ARE THE PSYCHIC!
                                </NeonText>
                                <NeonText size={12} color={COLORS.textMuted} style={{ marginBottom: 10 }}>
                                    Give a short clue that sits at {gameState.targetValue}% between “{spectrum.left}” and “{spectrum.right}” (don’t say numbers!).
                                </NeonText>
                                <TextInput
                                    value={clueDraft}
                                    onChangeText={setClueDraft}
                                    placeholder="Type your clue (e.g. Cold pizza at 2am)…"
                                    placeholderTextColor="#64748B"
                                    maxLength={60}
                                    style={styles.clueInput}
                                    returnKeyType="send"
                                    onSubmitEditing={handleSendClue}
                                />
                                <NeonButton
                                    title={isSubmitting ? 'SENDING…' : 'TRANSMIT CLUE'}
                                    onPress={handleSendClue}
                                    disabled={!clueDraft.trim() || isSubmitting}
                                    style={{ width: '100%', marginTop: 12 }}
                                />
                            </>
                        ) : (
                            <View style={{ alignItems: 'center', paddingVertical: 8 }}>
                                <Ionicons name="radio-outline" size={30} color={COLORS.neonCyan} style={{ marginBottom: 6 }} />
                                <NeonText size={14} weight="bold" color={COLORS.white} style={{ textAlign: 'center' }}>
                                    {gameState.psychicName} is crafting a clue…
                                </NeonText>
                                <NeonText size={12} color={COLORS.textMuted} style={{ marginTop: 4, textAlign: 'center' }}>
                                    Get ready to tune your needle onto their exact wavelength!
                                </NeonText>
                            </View>
                        )}
                    </GlassView>
                )}

                {phase === 'guessing' && (
                    <GlassView material="content" radius={18} style={styles.phaseCard}>
                        {!isPsychic ? (
                            hasLockedGuess ? (
                                <View style={{ alignItems: 'center', paddingVertical: 6 }}>
                                    <Ionicons name="checkmark-circle" size={28} color={COLORS.limeGlow} />
                                    <NeonText size={14} weight="bold" color={COLORS.limeGlow} style={{ marginTop: 4 }}>
                                        LOCKED IN AT {dialGuess}%!
                                    </NeonText>
                                    <NeonText size={12} color={COLORS.textMuted} style={{ marginTop: 4 }}>
                                        Waiting for remaining players ({gameState.lockedUserIds?.length || 0}/{gameState.totalGuessers || 1})…
                                    </NeonText>
                                </View>
                            ) : (
                                <>
                                    <NeonText size={12} color={COLORS.textMuted} style={{ textAlign: 'center', marginBottom: 10 }}>
                                        Drag the neon needle (or tap +/-) to where “{gameState.clue}” sits on the spectrum.
                                    </NeonText>
                                    <NeonButton
                                        title={isSubmitting ? 'LOCKING IN…' : `LOCK IN ${dialGuess}%`}
                                        onPress={handleLockGuess}
                                        disabled={isSubmitting}
                                        style={{ width: '100%' }}
                                    />
                                </>
                            )
                        ) : (
                            <View style={{ alignItems: 'center', paddingVertical: 6 }}>
                                <NeonText size={14} weight="bold" color={COLORS.neonCyan}>
                                    FRIENDS ARE TUNING IN ({gameState.lockedUserIds?.length || 0}/{gameState.totalGuessers || 1})
                                </NeonText>
                                <NeonText size={12} color={COLORS.textMuted} style={{ marginTop: 4 }}>
                                    Secret target: {gameState.targetValue}% — shutter opens once everyone locks in!
                                </NeonText>
                            </View>
                        )}
                    </GlassView>
                )}

                {phase === 'reveal' && gameState.roundResults && (
                    <GlassView material="content" radius={18} style={styles.phaseCard}>
                        <View style={styles.revealHeader}>
                            <NeonText size={14} weight="bold" color={COLORS.neonCyan}>
                                TARGET WAS {gameState.roundResults.targetValue}%
                            </NeonText>
                            <NeonText size={12} weight="bold" color={COLORS.limeGlow}>
                                Psychic +{gameState.roundResults.psychicPoints} pts
                            </NeonText>
                        </View>

                        <View style={{ gap: 8, marginVertical: 10 }}>
                            {gameState.roundResults.guesses.map((g) => {
                                const meta = TIER_META[g.tier] || TIER_META.miss;
                                return (
                                    <View key={g.userId} style={styles.resultRow}>
                                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                                            <View style={[styles.dot, { backgroundColor: g.color }]} />
                                            <NeonText size={13} weight="bold" color={COLORS.white} numberOfLines={1}>
                                                {g.name}
                                            </NeonText>
                                            <NeonText size={11} color={COLORS.textMuted}>
                                                ({g.guess}%)
                                            </NeonText>
                                        </View>
                                        <View style={[styles.tierPill, { borderColor: meta.color, backgroundColor: meta.color + '20' }]}>
                                            <NeonText size={11} weight="bold" color={meta.color}>
                                                {meta.label}
                                            </NeonText>
                                        </View>
                                    </View>
                                );
                            })}
                        </View>

                        {canAdvance ? (
                            <NeonButton
                                title={
                                    gameState.round >= gameState.totalRounds
                                        ? 'VIEW FINAL STANDINGS'
                                        : 'NEXT ROUND'
                                }
                                onPress={handleNextRound}
                                disabled={isSubmitting}
                                style={{ width: '100%', marginTop: 4 }}
                            />
                        ) : (
                            <NeonText size={12} color={COLORS.textMuted} style={{ textAlign: 'center', marginTop: 6 }}>
                                Waiting for Host or Psychic to start next round…
                            </NeonText>
                        )}
                    </GlassView>
                )}

                {/* Compact Live Standings Strip */}
                <View style={styles.standingsStrip}>
                    {sortedStandings.map((p, idx) => (
                        <View key={p.userId} style={[styles.miniScoreChip, { borderColor: p.color + '55' }]}>
                            <NeonText size={11} color={COLORS.textMuted}>
                                #{idx + 1}
                            </NeonText>
                            <NeonText size={12} weight="bold" color={COLORS.white} numberOfLines={1} style={{ maxWidth: 85 }}>
                                {p.name}
                            </NeonText>
                            <NeonText size={12} weight="bold" color={p.color}>
                                {p.score}
                            </NeonText>
                        </View>
                    ))}
                </View>
            </View>

            {/* Final Standings Modal */}
            <Modal visible={phase === 'finished'} transparent animationType="fade" onRequestClose={() => navigation.navigate('Lobby', { room, isHost })}>
                <View style={styles.modalBackdrop}>
                    <GlassView material="sheet" radius={24} style={styles.modalCard}>
                        <Ionicons name="trophy" size={54} color="#FFD700" style={{ marginBottom: 8 }} />
                        <NeonText size={24} weight="bold" glow color={COLORS.limeGlow} style={{ textAlign: 'center' }}>
                            {(sortedStandings[0]?.name || 'WINNER').toUpperCase()} WINS!
                        </NeonText>
                        <NeonText size={12} color={COLORS.textMuted} style={{ marginTop: 4, marginBottom: 16 }}>
                            FINAL WAVELENGTH LEADERBOARD
                        </NeonText>

                        <View style={{ width: '100%', gap: 8, marginBottom: 20 }}>
                            {sortedStandings.slice(0, 6).map((p, idx) => (
                                <View key={p.userId} style={styles.resultRow}>
                                    <NeonText size={14} weight="bold" color={idx === 0 ? '#FFD700' : COLORS.white}>
                                        #{idx + 1}  {p.name}
                                    </NeonText>
                                    <NeonText size={15} weight="bold" color={p.color}>
                                        {p.score} pts
                                    </NeonText>
                                </View>
                            ))}
                        </View>

                        <NeonButton
                            title="RETURN TO LOBBY"
                            onPress={() => navigation.navigate('Lobby', { room, isHost })}
                            style={{ width: '100%' }}
                        />
                    </GlassView>
                </View>
            </Modal>
        </NeonContainer>
    );
};

const styles = StyleSheet.create({
    loadingWrap: { flex: 1, alignItems: 'center', justifyContent: 'center' },
    contentColumn: {
        width: '100%',
        maxWidth: 520,
        alignSelf: 'center',
        paddingTop: 44,
        paddingBottom: 28,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 12,
    },
    myScoreBadge: {
        paddingHorizontal: 14,
        paddingVertical: 6,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: 'rgba(198, 255, 74, 0.35)',
    },
    clueBanner: {
        paddingVertical: 12,
        paddingHorizontal: 16,
        alignItems: 'center',
        marginBottom: 10,
        borderWidth: 1.5,
        borderColor: 'rgba(255, 0, 127, 0.4)',
    },
    phaseCard: {
        marginTop: 14,
        padding: 16,
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.14)',
    },
    clueInput: {
        backgroundColor: 'rgba(7, 10, 24, 0.85)',
        borderWidth: 1.5,
        borderColor: 'rgba(0, 240, 255, 0.4)',
        borderRadius: 14,
        paddingHorizontal: 14,
        paddingVertical: 12,
        color: '#FFFFFF',
        fontSize: 15,
    },
    revealHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    resultRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingVertical: 6,
        paddingHorizontal: 10,
        borderRadius: 12,
        backgroundColor: 'rgba(255,255,255,0.04)',
    },
    dot: {
        width: 9,
        height: 9,
        borderRadius: 4.5,
    },
    tierPill: {
        paddingHorizontal: 10,
        paddingVertical: 3,
        borderRadius: 10,
        borderWidth: 1,
    },
    standingsStrip: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
        marginTop: 14,
        justifyContent: 'center',
    },
    miniScoreChip: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 12,
        borderWidth: 1,
        backgroundColor: 'rgba(255,255,255,0.04)',
    },
    modalBackdrop: {
        flex: 1,
        backgroundColor: 'rgba(4,6,16,0.86)',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 24,
    },
    modalCard: {
        width: '100%',
        maxWidth: 400,
        padding: 24,
        alignItems: 'center',
        borderWidth: 2,
        borderColor: 'rgba(0, 240, 255, 0.45)',
        backgroundColor: '#0D1026',
    },
});

export default OnlineWavelengthScreen;
