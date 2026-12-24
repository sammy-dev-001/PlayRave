import React, { useState, useMemo, useCallback } from 'react';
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
import WavelengthDial from '../components/WavelengthDial';
import { useThemeVisuals } from '../context/ThemeContext';
import SoundService from '../services/SoundService';
import HapticService from '../services/HapticService';
import {
    SPECTRUM_PAIRS,
    SOLO_AI_CHALLENGES,
    scoreDialGuess,
} from '../data/wavelengthPrompts';

const PALETTE = [
    '#00F0FF', '#FF007F', '#39FF14', '#FFD166', '#B026FF',
    '#FF6B35', '#38BDF8', '#F472B6', '#A3E635', '#FB923C',
];

const shuffleArray = (arr) => {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
};

const pickTarget = () => Math.floor(Math.random() * 77) + 12;

const LocalWavelengthScreen = ({ route, navigation }) => {
    const { COLORS } = useThemeVisuals();
    const { width: SW } = useWindowDimensions();
    const { players = [], isSinglePlayer = false } = route.params || {};

    const dialWidth = Math.min(SW - 36, 440);

    const initialParty = useMemo(() => {
        if (isSinglePlayer || players.length < 2) {
            return [
                {
                    userId: 'solo_0',
                    name: players[0]?.name || 'You',
                    color: PALETTE[0],
                    score: 0,
                },
            ];
        }
        return players.map((p, idx) => ({
            userId: `local_${idx}`,
            name: p.name || `Player ${idx + 1}`,
            color: PALETTE[idx % PALETTE.length],
            score: 0,
        }));
    }, [isSinglePlayer, players]);

    const soloMode = initialParty.length === 1;
    const totalRounds = soloMode ? 8 : initialParty.length <= 3 ? initialParty.length * 2 : initialParty.length;

    const [soloDeck, setSoloDeck] = useState(() => shuffleArray(SOLO_AI_CHALLENGES));
    const [partyDeck, setPartyDeck] = useState(() =>
        shuffleArray(SPECTRUM_PAIRS.map(([left, right]) => ({ left, right })))
    );

    const [roster, setRoster] = useState(initialParty);
    const [round, setRound] = useState(1);
    const [psychicIdx, setPsychicIdx] = useState(0);
    const [targetValue, setTargetValue] = useState(() =>
        soloMode ? soloDeck[0].targetValue : pickTarget()
    );
    const [clue, setClue] = useState(() => (soloMode ? soloDeck[0].clue : ''));
    // Phases:
    //  - Pass & Play: 'pass-to-psychic' -> 'psychic-clue' -> 'guessing' -> 'reveal' -> 'finished'
    //  - Solo vs AI:  'guessing' -> 'reveal' -> 'finished'
    const [phase, setPhase] = useState(() => (soloMode ? 'guessing' : 'pass-to-psychic'));
    const [guesserTurnList, setGuesserTurnList] = useState(() =>
        soloMode ? [0] : initialParty.map((_, i) => i).filter((i) => i !== 0)
    );
    const [guesserCursor, setGuesserCursor] = useState(0);
    const [dialValue, setDialValue] = useState(50);
    const [lockedGuesses, setLockedGuesses] = useState([]);
    const [lastScoredSummary, setLastScoredSummary] = useState(null);

    const currentSpectrum = soloMode
        ? { left: soloDeck[(round - 1) % soloDeck.length].left, right: soloDeck[(round - 1) % soloDeck.length].right }
        : partyDeck[(round - 1) % partyDeck.length];

    const handleExit = useCallback(() => {
        if (typeof navigation.popTo === 'function') {
            try {
                navigation.popTo('LocalGameSelection', { players, isSinglePlayer });
                return;
            } catch (_) {
                // fallback
            }
        }
        navigation.goBack();
    }, [isSinglePlayer, navigation, players]);

    const psychicPlayer = roster[psychicIdx] || roster[0];
    const currentGuesserIdx = guesserTurnList[guesserCursor] ?? 0;
    const currentGuesser = roster[currentGuesserIdx] || roster[0];

    const handlePsychicLockClue = () => {
        const clean = clue.trim() || 'Spoken Clue';
        setClue(clean);
        const guessers = roster.map((_, i) => i).filter((i) => i !== psychicIdx);
        setGuesserTurnList(guessers);
        setGuesserCursor(0);
        setLockedGuesses([]);
        setDialValue(50);
        setPhase('guessing');
        SoundService.playButtonClick();
    };

    const handleLockCurrentGuess = () => {
        HapticService.impact('medium');
        const entry = {
            playerIdx: currentGuesserIdx,
            userId: currentGuesser.userId,
            name: currentGuesser.name,
            color: currentGuesser.color,
            guess: dialValue,
        };
        const nextLocked = [...lockedGuesses, entry];

        if (guesserCursor + 1 < guesserTurnList.length) {
            setLockedGuesses(nextLocked);
            setGuesserCursor(guesserCursor + 1);
            setDialValue(50);
            SoundService.playTick();
            return;
        }

        // All guessers locked in -> Score & Reveal!
        const scoredList = nextLocked.map((g) => ({
            ...g,
            ...scoreDialGuess(g.guess, targetValue),
        }));

        const hitBullseye = scoredList.some((s) => s.tier === 'bullseye');
        let sumPts = 0;
        scoredList.forEach((s) => {
            sumPts += s.points;
        });
        const psychicPts = soloMode
            ? 0
            : Math.min(4, Math.round(sumPts / Math.max(1, scoredList.length)) + (hitBullseye ? 1 : 0));

        setRoster((prev) =>
            prev.map((p, idx) => {
                if (!soloMode && idx === psychicIdx) {
                    return { ...p, score: p.score + psychicPts };
                }
                const found = scoredList.find((s) => s.playerIdx === idx);
                return found ? { ...p, score: p.score + found.points } : p;
            })
        );

        setLockedGuesses(scoredList);
        setLastScoredSummary({ psychicPts, scoredList });
        setPhase('reveal');

        if (hitBullseye) {
            SoundService.playWinner();
            HapticService.winner();
        } else if (sumPts > 0) {
            SoundService.playCorrect();
            HapticService.correctAnswer();
        } else {
            SoundService.playWrong();
        }
    };

    const handleNextRound = () => {
        if (round >= totalRounds) {
            setPhase('finished');
            SoundService.playWinner();
            return;
        }

        const nextRoundNum = round + 1;
        setRound(nextRoundNum);
        setLockedGuesses([]);
        setLastScoredSummary(null);
        setDialValue(50);

        if (soloMode) {
            const card = soloDeck[(nextRoundNum - 1) % soloDeck.length];
            setTargetValue(card.targetValue);
            setClue(card.clue);
            setGuesserTurnList([0]);
            setGuesserCursor(0);
            setPhase('guessing');
        } else {
            const nextPsychic = (psychicIdx + 1) % roster.length;
            setPsychicIdx(nextPsychic);
            setTargetValue(pickTarget());
            setClue('');
            setPhase('pass-to-psychic');
        }
        SoundService.playButtonClick();
    };

    const handlePlayAgain = () => {
        const freshSolo = shuffleArray(SOLO_AI_CHALLENGES);
        const freshParty = shuffleArray(SPECTRUM_PAIRS.map(([left, right]) => ({ left, right })));
        setSoloDeck(freshSolo);
        setPartyDeck(freshParty);
        setRoster(initialParty.map((p) => ({ ...p, score: 0 })));
        setRound(1);
        setPsychicIdx(0);
        setLockedGuesses([]);
        setLastScoredSummary(null);
        setDialValue(50);
        if (soloMode) {
            setTargetValue(freshSolo[0].targetValue);
            setClue(freshSolo[0].clue);
            setGuesserTurnList([0]);
            setGuesserCursor(0);
            setPhase('guessing');
        } else {
            setTargetValue(pickTarget());
            setClue('');
            setPhase('pass-to-psychic');
        }
        SoundService.playGameStart();
    };

    const sortedRoster = useMemo(() => [...roster].sort((a, b) => b.score - a.score), [roster]);

    return (
        <NeonContainer showBackButton onBackPress={handleExit} scrollable>
            <View style={styles.contentColumn}>
                {/* Header */}
                <View style={styles.header}>
                    <View>
                        <NeonText size={22} weight="bold" glow>
                            WAVELENGTH
                        </NeonText>
                        <NeonText size={11} color={COLORS.neonCyan} style={{ letterSpacing: 1 }}>
                            ROUND {round}/{totalRounds} • {soloMode ? 'AI PSYCHIC CHALLENGE' : `PSYCHIC: ${psychicPlayer.name.toUpperCase()}`}
                        </NeonText>
                    </View>
                    <GlassView material="control" radius={14} style={styles.scoreBadge}>
                        <NeonText size={10} color={COLORS.textMuted}>
                            {soloMode ? 'SCORE' : 'LEADER'}
                        </NeonText>
                        <NeonText size={16} weight="bold" color={COLORS.limeGlow}>
                            {soloMode ? `${roster[0].score} pts` : `${sortedRoster[0]?.score || 0} pts`}
                        </NeonText>
                    </GlassView>
                </View>

                {/* Pass-the-Phone Privacy Shield */}
                {phase === 'pass-to-psychic' && (
                    <GlassView material="content" radius={22} style={styles.privacyCard}>
                        <Ionicons name="eye-off-outline" size={48} color={COLORS.neonCyan} style={{ marginBottom: 10 }} />
                        <NeonText size={20} weight="bold" glow color={COLORS.white} style={{ textAlign: 'center' }}>
                            PASS PHONE TO {psychicPlayer.name.toUpperCase()}
                        </NeonText>
                        <NeonText size={13} color={COLORS.textMuted} style={{ textAlign: 'center', marginTop: 8, marginBottom: 20, lineHeight: 19 }}>
                            Everyone else look away! {psychicPlayer.name} is the Psychic for Round {round} and will peek the secret dial target.
                        </NeonText>
                        <NeonButton
                            title={`I AM ${psychicPlayer.name.toUpperCase()} — PEEK TARGET`}
                            onPress={() => {
                                SoundService.playButtonClick();
                                setPhase('psychic-clue');
                            }}
                            style={{ width: '100%' }}
                        />
                    </GlassView>
                )}

                {phase !== 'pass-to-psychic' && (
                    <>
                        {/* Clue Banner */}
                        {(phase === 'guessing' || phase === 'reveal') && (
                            <GlassView material="content" radius={16} style={styles.clueBanner}>
                                <NeonText size={10} weight="bold" color={COLORS.hotPink} style={{ letterSpacing: 1.5 }}>
                                    {soloMode ? 'AI PSYCHIC CLUE' : `${psychicPlayer.name.toUpperCase()}’S CLUE`}
                                </NeonText>
                                <NeonText size={21} weight="bold" glow color={COLORS.white} style={{ textAlign: 'center', marginTop: 4 }}>
                                    “{clue}”
                                </NeonText>
                            </GlassView>
                        )}

                        {/* Interactive Spectrum Dial */}
                        <WavelengthDial
                            width={dialWidth}
                            leftLabel={currentSpectrum.left}
                            rightLabel={currentSpectrum.right}
                            value={dialValue}
                            onChange={setDialValue}
                            interactive={phase === 'guessing'}
                            showNeedle={phase === 'guessing'}
                            showTarget={phase === 'psychic-clue' || phase === 'reveal' || phase === 'finished'}
                            targetValue={targetValue}
                            revealPins={phase === 'reveal' ? lockedGuesses : []}
                            needleColor={currentGuesser?.color || COLORS.neonCyan}
                        />

                        {/* Psychic Clue Entry */}
                        {phase === 'psychic-clue' && (
                            <GlassView material="content" radius={18} style={styles.phaseCard}>
                                <NeonText size={13} weight="bold" color={COLORS.limeGlow} style={{ marginBottom: 4 }}>
                                    SECRET TARGET: {targetValue}%
                                </NeonText>
                                <NeonText size={12} color={COLORS.textMuted} style={{ marginBottom: 10 }}>
                                    Type a short clue (or say it out loud) that hints at {targetValue}% without using numbers, then hide the target!
                                </NeonText>
                                <TextInput
                                    value={clue}
                                    onChangeText={setClue}
                                    placeholder="Type clue (optional if spoken aloud)…"
                                    placeholderTextColor="#64748B"
                                    maxLength={60}
                                    style={styles.clueInput}
                                />
                                <NeonButton
                                    title="HIDE TARGET & PASS TO GUESSERS"
                                    onPress={handlePsychicLockClue}
                                    style={{ width: '100%', marginTop: 12 }}
                                />
                            </GlassView>
                        )}

                        {/* Guessing Turn Card */}
                        {phase === 'guessing' && (
                            <GlassView material="content" radius={18} style={styles.phaseCard}>
                                <NeonText size={13} weight="bold" color={currentGuesser.color} style={{ textAlign: 'center', marginBottom: 4 }}>
                                    {soloMode ? 'TUNE YOUR DIAL' : `${currentGuesser.name.toUpperCase()}’S GUESS (${guesserCursor + 1}/${guesserTurnList.length})`}
                                </NeonText>
                                <NeonText size={12} color={COLORS.textMuted} style={{ textAlign: 'center', marginBottom: 12 }}>
                                    Drag the needle to match the clue’s exact vibe on the spectrum.
                                </NeonText>
                                <NeonButton
                                    title={
                                        guesserCursor + 1 < guesserTurnList.length
                                            ? `LOCK IN ${dialValue}% • NEXT GUESSER`
                                            : `LOCK IN ${dialValue}% & REVEAL TARGET!`
                                    }
                                    onPress={handleLockCurrentGuess}
                                    style={{ width: '100%' }}
                                />
                            </GlassView>
                        )}

                        {/* Reveal Breakdown */}
                        {phase === 'reveal' && lastScoredSummary && (
                            <GlassView material="content" radius={18} style={styles.phaseCard}>
                                <View style={styles.revealHeader}>
                                    <NeonText size={14} weight="bold" color={COLORS.neonCyan}>
                                        TARGET WAS {targetValue}%
                                    </NeonText>
                                    {!soloMode && (
                                        <NeonText size={12} weight="bold" color={COLORS.limeGlow}>
                                            {psychicPlayer.name} +{lastScoredSummary.psychicPts} pts
                                        </NeonText>
                                    )}
                                </View>

                                <View style={{ gap: 8, marginVertical: 10 }}>
                                    {lastScoredSummary.scoredList.map((s) => (
                                        <View key={s.userId} style={styles.resultRow}>
                                            <NeonText size={13} weight="bold" color={COLORS.white}>
                                                {s.name} ({s.guess}%)
                                            </NeonText>
                                            <View style={[styles.tierPill, { borderColor: s.color, backgroundColor: s.color + '22' }]}>
                                                <NeonText size={11} weight="bold" color={s.color}>
                                                    {s.label}
                                                </NeonText>
                                            </View>
                                        </View>
                                    ))}
                                </View>

                                <NeonButton
                                    title={round >= totalRounds ? 'FINISH & SEE RESULTS' : 'NEXT ROUND'}
                                    onPress={handleNextRound}
                                    style={{ width: '100%' }}
                                />
                            </GlassView>
                        )}
                    </>
                )}
            </View>

            {/* Game Over Modal */}
            <Modal visible={phase === 'finished'} transparent animationType="fade" onRequestClose={handleExit}>
                <View style={styles.modalBackdrop}>
                    <GlassView material="sheet" radius={24} style={styles.modalCard}>
                        <Ionicons name="trophy" size={54} color="#FFD700" style={{ marginBottom: 8 }} />
                        <NeonText size={24} weight="bold" glow color={COLORS.limeGlow} style={{ textAlign: 'center' }}>
                            {soloMode
                                ? `FINAL SCORE: ${roster[0].score} / ${totalRounds * 4}`
                                : `${sortedRoster[0]?.name.toUpperCase()} WINS!`}
                        </NeonText>
                        <NeonText size={12} color={COLORS.textMuted} style={{ marginTop: 6, marginBottom: 16 }}>
                            {soloMode
                                ? roster[0].score >= 22
                                    ? 'certified mind-reader!'
                                    : 'great frequency calibration!'
                                : 'WAVELENGTH FINAL STANDINGS'}
                        </NeonText>

                        {!soloMode && (
                            <View style={{ width: '100%', gap: 8, marginBottom: 18 }}>
                                {sortedRoster.map((p, idx) => (
                                    <View key={p.userId} style={styles.resultRow}>
                                        <NeonText size={14} weight="bold" color={idx === 0 ? '#FFD700' : COLORS.white}>
                                            #{idx + 1}  {p.name}
                                        </NeonText>
                                        <NeonText size={14} weight="bold" color={p.color}>
                                            {p.score} pts
                                        </NeonText>
                                    </View>
                                ))}
                            </View>
                        )}

                        <View style={{ width: '100%', gap: 10 }}>
                            <NeonButton title="PLAY AGAIN" onPress={handlePlayAgain} style={{ width: '100%' }} />
                            <NeonButton title="EXIT TO GAMES" variant="secondary" onPress={handleExit} style={{ width: '100%' }} />
                        </View>
                    </GlassView>
                </View>
            </Modal>
        </NeonContainer>
    );
};

const styles = StyleSheet.create({
    contentColumn: {
        width: '100%',
        maxWidth: 520,
        alignSelf: 'center',
        paddingBottom: 28,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginTop: 4,
        marginBottom: 12,
    },
    scoreBadge: {
        paddingHorizontal: 12,
        paddingVertical: 6,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: 'rgba(198,255,74,0.35)',
    },
    privacyCard: {
        marginTop: 18,
        padding: 24,
        alignItems: 'center',
        borderWidth: 1.5,
        borderColor: 'rgba(0, 240, 255, 0.4)',
    },
    clueBanner: {
        paddingVertical: 11,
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
    tierPill: {
        paddingHorizontal: 10,
        paddingVertical: 3,
        borderRadius: 10,
        borderWidth: 1,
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

export default LocalWavelengthScreen;
