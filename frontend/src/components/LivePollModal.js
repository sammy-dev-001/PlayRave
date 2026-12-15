import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
    View,
    StyleSheet,
    Modal,
    TouchableOpacity,
    TextInput,
    ScrollView,
    Animated,
    Platform,
    Share,
    KeyboardAvoidingView,
} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { Ionicons } from '@expo/vector-icons';
import NeonText from './NeonText';
import GlassView from './GlassView';
import QRCodeModal from './QRCodeModal';
import GameIcon from './GameIcon';
import { useThemeVisuals } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import SocketService from '../services/socket';
import SoundService from '../services/SoundService';
import HapticService from '../services/HapticService';

const OPTION_COLORS = ['#38BDF8', '#FF4D79', '#FBBF24', '#34D399', '#A78BFA', '#FB923C'];
const DEFAULT_WEB_ORIGIN = 'https://play-rave.vercel.app';
const MIN_OPTIONS = 2;
const MAX_OPTIONS = 6;

const PRESET_POLLS = [
    {
        label: 'Next game',
        question: 'What game should we play next?',
        options: ['Whot!', 'Scrabble', 'Trivia', 'Ludo'],
    },
    {
        label: 'Penalty',
        question: 'Who takes the penalty?',
        options: ['Host', 'Last place', 'Left of host', 'Everyone'],
    },
    {
        label: 'Snacks',
        question: 'Late-night food order?',
        options: ['Pizza', 'Shawarma', 'Suya', 'Ice Cream'],
    },
    {
        label: 'MVP',
        question: 'Who was the MVP tonight?',
        options: ['Top scorer', 'The underdog', 'Best comeback', 'Host'],
    },
];

const PollBar = React.memo(
    ({
        label,
        count,
        total,
        color,
        onVote,
        onRemove,
        canRemove,
        isSelected,
        isLeader,
        isLocked,
        reduceMotion,
        styles,
        COLORS,
    }) => {
        const percentage = total > 0 ? Math.round((count / total) * 100) : 0;
        const widthAnim = useRef(new Animated.Value(percentage)).current;

        useEffect(() => {
            if (reduceMotion) {
                widthAnim.setValue(percentage);
                return;
            }
            Animated.timing(widthAnim, {
                toValue: percentage,
                duration: 420,
                useNativeDriver: false,
            }).start();
        }, [percentage, widthAnim, reduceMotion]);

        const barWidth = widthAnim.interpolate({
            inputRange: [0, 100],
            outputRange: ['0%', '100%'],
        });

        return (
            <View style={styles.optionItemRow}>
                <TouchableOpacity
                    style={[
                        styles.pollOptionBtn,
                        isSelected && { borderColor: color, borderWidth: 1.5 },
                        isLocked && styles.pollOptionLocked,
                    ]}
                    onPress={onVote}
                    disabled={isLocked}
                    activeOpacity={0.8}
                    accessibilityRole="button"
                    accessibilityLabel={`Vote for ${label}, ${percentage} percent, ${count} votes`}
                >
                    <Animated.View
                        pointerEvents="none"
                        style={[
                            styles.barFill,
                            { width: barWidth, backgroundColor: `${color}33` },
                        ]}
                    />

                    <View style={styles.optionRow}>
                        <View style={styles.optionLeft}>
                            <View style={[styles.optionDot, { backgroundColor: color }]} />
                            <NeonText size={14} weight="bold" color={COLORS.white} numberOfLines={1} style={styles.optionLabel}>
                                {label}
                            </NeonText>
                            {isSelected && (
                                <View style={[styles.youPill, { backgroundColor: `${color}28`, borderColor: `${color}70` }]}>
                                    <Ionicons name="checkmark" size={11} color={color} />
                                    <NeonText size={9} weight="bold" color={color}>
                                        YOU
                                    </NeonText>
                                </View>
                            )}
                            {isLeader && total > 0 && !isSelected && (
                                <Ionicons name="trophy" size={12} color="#FBBF24" />
                            )}
                        </View>

                        <View style={styles.optionRight}>
                            <NeonText size={14} weight="bold" color={color}>
                                {percentage}%
                            </NeonText>
                            <NeonText size={11} color={COLORS.textMuted} style={styles.countText}>
                                {count}
                            </NeonText>
                        </View>
                    </View>
                </TouchableOpacity>

                {canRemove && (
                    <TouchableOpacity
                        style={styles.removeOptionBtn}
                        onPress={onRemove}
                        activeOpacity={0.75}
                        accessibilityRole="button"
                        accessibilityLabel={`Remove option ${label}`}
                    >
                        <Ionicons name="close" size={15} color={COLORS.textMuted} />
                    </TouchableOpacity>
                )}
            </View>
        );
    }
);

const LivePollModal = ({ visible, onClose, initialRoomId = null }) => {
    const { COLORS, theme, reduceMotion } = useThemeVisuals();
    const isGlass = Boolean(theme?.isGlass);
    const isLight = theme?.id === 'cyber';
    const styles = useMemo(() => getStyles(COLORS, isGlass, isLight), [COLORS, isGlass, isLight]);
    const { user } = useAuth();

    const [activeTab, setActiveTab] = useState(initialRoomId ? 'join' : 'host');
    const [hostRoomId, setHostRoomId] = useState('');
    const [joinInputCode, setJoinInputCode] = useState(initialRoomId ? String(initialRoomId).trim().toUpperCase() : '');
    const [joinedRoomId, setJoinedRoomId] = useState(initialRoomId ? String(initialRoomId).trim().toUpperCase() : '');
    const [joinError, setJoinError] = useState('');
    const [isJoining, setIsJoining] = useState(false);

    const [socketOnline, setSocketOnline] = useState(SocketService.isConnected());
    const [question, setQuestion] = useState('');
    const [options, setOptions] = useState([]);
    const [hasLaunched, setHasLaunched] = useState(false);
    const [votedOptionId, setVotedOptionId] = useState(null);
    const [isLocked, setIsLocked] = useState(false);
    const [showQR, setShowQR] = useState(false);
    const [newOptionText, setNewOptionText] = useState('');
    const [isEditingQuestion, setIsEditingQuestion] = useState(false);
    const [editedQuestion, setEditedQuestion] = useState('');
    const [voteToast, setVoteToast] = useState('');
    const [statusNotice, setStatusNotice] = useState('');
    const [shareCopied, setShareCopied] = useState(false);

    const toastTimerRef = useRef(null);
    const hostRoomIdRef = useRef(hostRoomId);
    hostRoomIdRef.current = hostRoomId;
    const joinedRoomIdRef = useRef(joinedRoomId);
    joinedRoomIdRef.current = joinedRoomId;
    const activeTabRef = useRef(activeTab);
    activeTabRef.current = activeTab;
    const draftRef = useRef({ question, options });
    draftRef.current = { question, options };

    const isHosting = activeTab === 'host';
    const activeRoomId = isHosting ? hostRoomId : joinedRoomId;

    const showToast = useCallback((text) => {
        if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
        setVoteToast(text);
        toastTimerRef.current = setTimeout(() => setVoteToast(''), 2200);
    }, []);

    useEffect(
        () => () => {
            if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
        },
        []
    );

    // Auto-switch to Join tab on deep link
    useEffect(() => {
        if (initialRoomId) {
            const clean = String(initialRoomId).trim().toUpperCase();
            setActiveTab('join');
            setJoinInputCode(clean);
            setJoinedRoomId(clean);
            setJoinError('');
        }
    }, [initialRoomId]);

    // Observe socket state and connect if needed
    useEffect(() => {
        if (!visible) return undefined;
        if (!SocketService.isConnected()) SocketService.connect();
        return SocketService.onConnectionStateChange((state) => {
            setSocketOnline(state === 'connected');
        });
    }, [visible]);

    // Socket sync lifecycle
    useEffect(() => {
        if (!visible) return undefined;

        const onCreated = (data) => {
            if (!data?.roomId) return;
            setHostRoomId(data.roomId);
            if (data.question) setQuestion(data.question);
            if (Array.isArray(data.options)) setOptions(data.options);
            setIsLocked(Boolean(data.isLocked));
            setStatusNotice('');
        };

        const onJoined = (data) => {
            if (!data?.roomId) return;
            setIsJoining(false);
            setJoinError('');
            setJoinedRoomId(data.roomId);
        };

        const onUpdate = (data) => {
            if (!data?.roomId) return;
            const watching = activeTabRef.current === 'host' ? hostRoomIdRef.current : joinedRoomIdRef.current;
            if (watching && data.roomId !== watching) return;

            if (data.question) setQuestion(data.question);
            if (Array.isArray(data.options)) setOptions(data.options);
            if (data.isLocked !== undefined) setIsLocked(Boolean(data.isLocked));
            if (data.votesReset) setVotedOptionId(null);

            if (data.lastVote) {
                SoundService.playTick();
                const voter = data.lastVote.voterName || 'Someone';
                showToast(`${voter} voted`);
            }
        };

        const onYourVote = (data) => {
            if (!data?.roomId) return;
            const watching = activeTabRef.current === 'host' ? hostRoomIdRef.current : joinedRoomIdRef.current;
            if (watching && data.roomId !== watching) return;
            setVotedOptionId(data.optionId || null);
        };

        const onError = (err) => {
            setIsJoining(false);
            const msg = err?.message || 'Something went wrong.';
            if (activeTabRef.current === 'join' && !joinedRoomIdRef.current) {
                setJoinError(msg);
            } else if (err?.code === 'POLL_NOT_FOUND' && activeTabRef.current === 'join') {
                setJoinedRoomId('');
                setJoinError(msg);
            } else {
                setStatusNotice(msg);
            }
            HapticService.error();
        };

        SocketService.on('poll:created', onCreated);
        SocketService.on('poll:joined', onJoined);
        SocketService.on('poll:update', onUpdate);
        SocketService.on('poll:your-vote', onYourVote);
        SocketService.on('poll:error', onError);

        if (socketOnline) {
            if (activeTab === 'host') {
                if (hasLaunched && !hostRoomIdRef.current && draftRef.current.question.trim() && draftRef.current.options.length >= MIN_OPTIONS) {
                    SocketService.emit('poll:create', {
                        question: draftRef.current.question.trim(),
                        options: draftRef.current.options.map((o) => ({ id: o.id, text: o.text })),
                    });
                } else if (hostRoomIdRef.current) {
                    SocketService.emit('poll:join', { roomId: hostRoomIdRef.current });
                }
            } else if (activeTab === 'join' && joinedRoomIdRef.current) {
                SocketService.emit('poll:join', { roomId: joinedRoomIdRef.current });
            }
        }

        return () => {
            SocketService.off('poll:created', onCreated);
            SocketService.off('poll:joined', onJoined);
            SocketService.off('poll:update', onUpdate);
            SocketService.off('poll:your-vote', onYourVote);
            SocketService.off('poll:error', onError);
        };
    }, [visible, socketOnline, activeTab, hasLaunched, showToast]);

    const totalVotes = useMemo(() => options.reduce((sum, opt) => sum + (opt.count || 0), 0), [options]);
    const maxCount = useMemo(() => options.reduce((m, opt) => Math.max(m, opt.count || 0), 0), [options]);

    const handleVote = (optionId) => {
        if (isLocked) return;
        SoundService.playButtonClick();
        HapticService.selection();
        setStatusNotice('');

        if (socketOnline && activeRoomId) {
            setVotedOptionId(optionId);
            SocketService.emit('poll:vote', {
                roomId: activeRoomId,
                optionId,
                voterName: user?.username || 'Voter',
            });
            return;
        }

        // Offline local vote
        const prevId = votedOptionId;
        setVotedOptionId(optionId);
        setOptions((prev) =>
            prev.map((opt) => {
                let count = opt.count || 0;
                if (prevId === opt.id) count = Math.max(0, count - 1);
                if (opt.id === optionId) count += 1;
                return { ...opt, count };
            })
        );
    };

    const handleJoinWithCode = () => {
        const clean = joinInputCode.trim().toUpperCase();
        if (clean.length < 4) {
            setJoinError('Enter the 4-character poll code.');
            return;
        }
        if (!socketOnline) {
            setJoinError('Offline — connect to the internet to join a live poll.');
            return;
        }
        SoundService.playButtonClick();
        HapticService.selection();
        setJoinError('');
        setIsJoining(true);
        setVotedOptionId(null);
        SocketService.emit('poll:join', { roomId: clean });
    };

    const handleLeaveJoinedPoll = () => {
        SoundService.playButtonClick();
        setJoinedRoomId('');
        setJoinInputCode('');
        setJoinError('');
        setVotedOptionId(null);
        setStatusNotice('');
    };

    const pushHostUpdate = (patch) => {
        setStatusNotice('');
        if (socketOnline && hostRoomIdRef.current) {
            SocketService.emit('poll:update', { roomId: hostRoomIdRef.current, ...patch });
        }
    };

    const handleLaunchPoll = () => {
        const cleanQ = question.trim();
        if (!cleanQ || options.length < MIN_OPTIONS) return;
        SoundService.playButtonClick();
        HapticService.selection();
        setQuestion(cleanQ);
        setHasLaunched(true);
        setStatusNotice('');
        if (socketOnline && !hostRoomIdRef.current) {
            SocketService.emit('poll:create', {
                question: cleanQ,
                options: options.map((o) => ({ id: o.id, text: o.text })),
            });
        }
    };

    const handleNewPoll = () => {
        SoundService.playButtonClick();
        HapticService.buttonTap();
        setHasLaunched(false);
        setHostRoomId('');
        setQuestion('');
        setOptions([]);
        setNewOptionText('');
        setVotedOptionId(null);
        setIsLocked(false);
        setIsEditingQuestion(false);
        setStatusNotice('');
    };

    const handleApplyPreset = (preset) => {
        const nextOptions = preset.options.map((text, idx) => ({
            id: String(idx + 1),
            text,
            count: 0,
            color: OPTION_COLORS[idx % OPTION_COLORS.length],
        }));
        setQuestion(preset.question);
        setOptions(nextOptions);
        setIsLocked(false);
        setVotedOptionId(null);
        setIsEditingQuestion(false);
        SoundService.playButtonClick();
        HapticService.selection();
        if (hasLaunched) {
            pushHostUpdate({
                question: preset.question,
                options: nextOptions.map((o) => ({ id: o.id, text: o.text })),
                isLocked: false,
                resetVotes: true,
            });
        }
    };

    const handleAddOption = () => {
        const trimmed = newOptionText.trim();
        if (!trimmed || options.length >= MAX_OPTIONS) return;
        const newOpt = {
            id: String(Date.now()),
            text: trimmed.slice(0, 40),
            count: 0,
            color: OPTION_COLORS[options.length % OPTION_COLORS.length],
        };
        const nextOptions = [...options, newOpt];
        setOptions(nextOptions);
        setNewOptionText('');
        SoundService.playButtonClick();
        HapticService.selection();
        if (hasLaunched) {
            pushHostUpdate({ options: nextOptions.map((o) => ({ id: o.id, text: o.text })) });
        }
    };

    const handleRemoveOption = (optionId) => {
        if (hasLaunched && options.length <= MIN_OPTIONS) return;
        const nextOptions = options.filter((o) => o.id !== optionId);
        setOptions(nextOptions);
        if (votedOptionId === optionId) setVotedOptionId(null);
        SoundService.playButtonClick();
        HapticService.buttonTap();
        if (hasLaunched) {
            pushHostUpdate({ options: nextOptions.map((o) => ({ id: o.id, text: o.text })) });
        }
    };

    const handleSaveQuestion = () => {
        const trimmed = editedQuestion.trim();
        setIsEditingQuestion(false);
        if (!trimmed || trimmed === question) return;
        setQuestion(trimmed);
        setOptions((prev) => prev.map((o) => ({ ...o, count: 0 })));
        setVotedOptionId(null);
        SoundService.playButtonClick();
        pushHostUpdate({ question: trimmed });
    };

    const handleToggleLock = () => {
        const nextLock = !isLocked;
        setIsLocked(nextLock);
        SoundService.playButtonClick();
        HapticService.buttonTap();
        pushHostUpdate({ isLocked: nextLock });
    };

    const handleResetVotes = () => {
        setOptions((prev) => prev.map((opt) => ({ ...opt, count: 0 })));
        setVotedOptionId(null);
        SoundService.playButtonClick();
        HapticService.buttonTap();
        if (socketOnline && hostRoomIdRef.current) {
            SocketService.emit('poll:reset', { roomId: hostRoomIdRef.current });
        }
    };

    const handleShare = async () => {
        if (!activeRoomId) return;
        SoundService.playButtonClick();
        const origin =
            Platform.OS === 'web' && typeof window !== 'undefined' && window.location?.origin
                ? window.location.origin
                : DEFAULT_WEB_ORIGIN;
        const url = `${origin}?join=${encodeURIComponent(activeRoomId)}&mode=poll`;
        const message = `Vote in my PlayRave Live Poll!\n\n"${question}"\nCode: ${activeRoomId}\n${url}`;

        try {
            if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard) {
                await navigator.clipboard.writeText(url);
                setShareCopied(true);
                setTimeout(() => setShareCopied(false), 2200);
            } else if (Platform.OS !== 'web') {
                await Share.share({ message, title: 'PlayRave Live Poll' });
            } else {
                await Clipboard.setStringAsync(url);
                setShareCopied(true);
                setTimeout(() => setShareCopied(false), 2200);
            }
        } catch {
            setShowQR(true);
        }
    };

    const showDraftBuilder = isHosting && !hasLaunched;
    const showPollBody = (isHosting && hasLaunched) || (!isHosting && Boolean(joinedRoomId));
    const canLaunch = question.trim().length > 0 && options.length >= MIN_OPTIONS;

    return (
        <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
            <KeyboardAvoidingView
                behavior={Platform.OS === 'ios' ? 'padding' : undefined}
                style={styles.overlay}
            >
                <GlassView material="sheet" radius={24} style={styles.card}>
                    {/* Header */}
                    <View style={styles.header}>
                        <View style={styles.headerLeft}>
                            <GameIcon gameId="live-poll" size={38} style={styles.headerIcon} />
                            <View style={{ flex: 1 }}>
                                <NeonText size={17} weight="bold" color={COLORS.neonCyan}>
                                    LIVE POLL
                                </NeonText>
                                <NeonText size={10} color={COLORS.textMuted} style={styles.headerSub}>
                                    REAL-TIME GROUP VOTING
                                </NeonText>
                            </View>
                        </View>
                        <TouchableOpacity
                            style={styles.closeBtn}
                            onPress={onClose}
                            activeOpacity={0.7}
                            accessibilityRole="button"
                            accessibilityLabel="Close Live Poll"
                        >
                            <Ionicons name="close" size={19} color={COLORS.textSecondary} />
                        </TouchableOpacity>
                    </View>

                    {/* Host / Join Mode Switcher */}
                    <View style={styles.segmented}>
                        <TouchableOpacity
                            style={[styles.segmentBtn, isHosting && styles.segmentActiveHost]}
                            onPress={() => {
                                SoundService.playButtonClick();
                                setActiveTab('host');
                                setJoinError('');
                            }}
                            activeOpacity={0.8}
                        >
                            <Ionicons
                                name="megaphone-outline"
                                size={14}
                                color={isHosting ? COLORS.onAccent : COLORS.textMuted}
                            />
                            <NeonText size={12} weight="bold" color={isHosting ? COLORS.onAccent : COLORS.textMuted}>
                                HOST POLL
                            </NeonText>
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={[styles.segmentBtn, !isHosting && styles.segmentActiveJoin]}
                            onPress={() => {
                                SoundService.playButtonClick();
                                setActiveTab('join');
                            }}
                            activeOpacity={0.8}
                        >
                            <Ionicons
                                name="checkbox-outline"
                                size={14}
                                color={!isHosting ? COLORS.onAccent : COLORS.textMuted}
                            />
                            <NeonText size={12} weight="bold" color={!isHosting ? COLORS.onAccent : COLORS.textMuted}>
                                JOIN POLL
                            </NeonText>
                        </TouchableOpacity>
                    </View>

                    {/* Join Mode Code Entry */}
                    {!isHosting && !joinedRoomId && (
                        <View style={styles.joinCard}>
                            <NeonText size={13} color={COLORS.textSecondary} style={styles.joinHint}>
                                Enter the 4-character poll code from the host to vote live.
                            </NeonText>
                            <TextInput
                                nativeID="poll-join-code"
                                accessibilityLabel="Poll room code"
                                style={styles.joinInput}
                                placeholder="CODE"
                                placeholderTextColor={COLORS.textMuted}
                                value={joinInputCode}
                                onChangeText={(v) => {
                                    setJoinInputCode(v.toUpperCase().replace(/[^A-Z0-9]/g, ''));
                                    if (joinError) setJoinError('');
                                }}
                                maxLength={5}
                                autoCapitalize="characters"
                                onSubmitEditing={handleJoinWithCode}
                            />
                            {!!joinError && (
                                <NeonText size={12} color={COLORS.error || '#FF4D79'} style={styles.errorText}>
                                    {joinError}
                                </NeonText>
                            )}
                            <TouchableOpacity
                                style={[styles.primaryCta, (!joinInputCode.trim() || isJoining) && styles.btnDisabled]}
                                onPress={handleJoinWithCode}
                                disabled={!joinInputCode.trim() || isJoining}
                                activeOpacity={0.85}
                            >
                                <NeonText size={14} weight="bold" color={COLORS.onAccent}>
                                    {isJoining ? 'JOINING...' : 'JOIN POLL'}
                                </NeonText>
                                <Ionicons name="arrow-forward" size={16} color={COLORS.onAccent} />
                            </TouchableOpacity>
                        </View>
                    )}

                    {/* Host Draft Builder (starts blank) */}
                    {showDraftBuilder && (
                        <>
                            <ScrollView
                                style={styles.pollScroll}
                                showsVerticalScrollIndicator={false}
                                keyboardShouldPersistTaps="handled"
                            >
                                <View style={styles.draftSection}>
                                    <NeonText size={10} weight="bold" color={COLORS.textMuted} style={styles.draftLabel}>
                                        POLL QUESTION
                                    </NeonText>
                                    <TextInput
                                        nativeID="poll-draft-question"
                                        accessibilityLabel="Poll question"
                                        style={styles.draftQuestionInput}
                                        placeholder="Ask your group a question..."
                                        placeholderTextColor={COLORS.textMuted}
                                        value={question}
                                        onChangeText={setQuestion}
                                        maxLength={100}
                                    />
                                </View>

                                <View style={styles.draftSection}>
                                    <View style={styles.draftHeaderRow}>
                                        <NeonText size={10} weight="bold" color={COLORS.textMuted} style={styles.draftLabel}>
                                            OPTIONS ({options.length}/{MAX_OPTIONS})
                                        </NeonText>
                                        {options.length > 0 && (
                                            <TouchableOpacity onPress={() => setOptions([])} activeOpacity={0.75}>
                                                <NeonText size={10} weight="bold" color={COLORS.textMuted}>
                                                    CLEAR
                                                </NeonText>
                                            </TouchableOpacity>
                                        )}
                                    </View>

                                    {options.length === 0 ? (
                                        <View style={styles.emptyDraftBox}>
                                            <NeonText size={12} color={COLORS.textMuted} style={{ textAlign: 'center' }}>
                                                Add at least 2 options below, or pick an optional template.
                                            </NeonText>
                                        </View>
                                    ) : (
                                        <View style={styles.optionsWrap}>
                                            {options.map((opt) => (
                                                <View key={opt.id} style={styles.draftOptionRow}>
                                                    <View
                                                        style={[
                                                            styles.optionDot,
                                                            { backgroundColor: opt.color || OPTION_COLORS[0] },
                                                        ]}
                                                    />
                                                    <NeonText size={14} color={COLORS.white} style={{ flex: 1 }} numberOfLines={1}>
                                                        {opt.text}
                                                    </NeonText>
                                                    <TouchableOpacity
                                                        style={styles.removeOptionBtn}
                                                        onPress={() => handleRemoveOption(opt.id)}
                                                        activeOpacity={0.75}
                                                        accessibilityRole="button"
                                                        accessibilityLabel={`Remove option ${opt.text}`}
                                                    >
                                                        <Ionicons name="close" size={15} color={COLORS.textMuted} />
                                                    </TouchableOpacity>
                                                </View>
                                            ))}
                                        </View>
                                    )}

                                    {options.length < MAX_OPTIONS && (
                                        <View style={styles.addOptionRow}>
                                            <TextInput
                                                nativeID="poll-add-option"
                                                accessibilityLabel="Add poll option"
                                                style={styles.optionInput}
                                                placeholder="Type an option and press +..."
                                                placeholderTextColor={COLORS.textMuted}
                                                value={newOptionText}
                                                onChangeText={setNewOptionText}
                                                maxLength={40}
                                                onSubmitEditing={handleAddOption}
                                            />
                                            <TouchableOpacity
                                                style={[styles.addOptionBtn, !newOptionText.trim() && styles.btnDisabled]}
                                                onPress={handleAddOption}
                                                disabled={!newOptionText.trim()}
                                                activeOpacity={0.85}
                                            >
                                                <Ionicons name="add" size={20} color={COLORS.onAccent} />
                                            </TouchableOpacity>
                                        </View>
                                    )}
                                </View>

                                <View style={styles.presetsSection}>
                                    <NeonText size={10} weight="bold" color={COLORS.textMuted} style={styles.presetsLabel}>
                                        OPTIONAL TEMPLATES
                                    </NeonText>
                                    <View style={styles.presetButtonsRow}>
                                        {PRESET_POLLS.map((p) => (
                                            <TouchableOpacity
                                                key={p.label}
                                                style={[
                                                    styles.presetBtn,
                                                    question === p.question && styles.presetBtnActive,
                                                ]}
                                                onPress={() => handleApplyPreset(p)}
                                                activeOpacity={0.8}
                                            >
                                                <NeonText
                                                    size={11}
                                                    weight={question === p.question ? 'bold' : 'normal'}
                                                    color={question === p.question ? COLORS.neonCyan : COLORS.textSecondary}
                                                >
                                                    {p.label}
                                                </NeonText>
                                            </TouchableOpacity>
                                        ))}
                                    </View>
                                </View>
                            </ScrollView>

                            <TouchableOpacity
                                style={[styles.launchBtn, !canLaunch && styles.btnDisabled]}
                                onPress={handleLaunchPoll}
                                disabled={!canLaunch}
                                activeOpacity={0.85}
                            >
                                <Ionicons name="rocket-outline" size={17} color={COLORS.onAccent} />
                                <NeonText size={14} weight="bold" color={COLORS.onAccent}>
                                    {canLaunch
                                        ? socketOnline
                                            ? 'LAUNCH LIVE POLL'
                                            : 'START LOCAL POLL'
                                        : 'ADD QUESTION & 2+ OPTIONS'}
                                </NeonText>
                            </TouchableOpacity>
                        </>
                    )}

                    {/* Room Banner */}
                    {showPollBody && (
                        <View style={styles.roomBanner}>
                            <View style={styles.roomMeta}>
                                <View style={styles.codeRow}>
                                    <View
                                        style={[
                                            styles.statusDot,
                                            { backgroundColor: socketOnline && activeRoomId ? '#34D399' : '#FBBF24' },
                                        ]}
                                    />
                                    <NeonText size={10} weight="bold" color={COLORS.textMuted}>
                                        {socketOnline && activeRoomId
                                            ? isHosting
                                                ? 'LIVE POLL'
                                                : 'JOINED'
                                            : 'LOCAL MODE'}
                                    </NeonText>
                                </View>
                                <NeonText size={18} weight="bold" color={COLORS.neonCyan} style={styles.codeText}>
                                    {activeRoomId || (socketOnline ? '····' : 'OFFLINE')}
                                </NeonText>
                            </View>

                            <View style={styles.roomActions}>
                                {isHosting ? (
                                    <>
                                        <TouchableOpacity
                                            style={[styles.iconPill, !activeRoomId && styles.btnDisabled]}
                                            onPress={handleShare}
                                            disabled={!activeRoomId}
                                            activeOpacity={0.8}
                                        >
                                            <Ionicons
                                                name={shareCopied ? 'checkmark' : 'share-outline'}
                                                size={14}
                                                color={shareCopied ? '#34D399' : COLORS.white}
                                            />
                                            <NeonText size={11} weight="bold" color={shareCopied ? '#34D399' : COLORS.white}>
                                                {shareCopied ? 'COPIED' : 'SHARE'}
                                            </NeonText>
                                        </TouchableOpacity>
                                        <TouchableOpacity
                                            style={[styles.iconPill, !activeRoomId && styles.btnDisabled]}
                                            onPress={() => setShowQR(true)}
                                            disabled={!activeRoomId}
                                            activeOpacity={0.8}
                                        >
                                            <Ionicons name="qr-code-outline" size={14} color={COLORS.white} />
                                            <NeonText size={11} weight="bold" color={COLORS.white}>
                                                QR
                                            </NeonText>
                                        </TouchableOpacity>
                                    </>
                                ) : (
                                    <TouchableOpacity style={styles.leavePill} onPress={handleLeaveJoinedPoll} activeOpacity={0.8}>
                                        <Ionicons name="swap-horizontal-outline" size={14} color={COLORS.error || '#FF4D79'} />
                                        <NeonText size={11} weight="bold" color={COLORS.error || '#FF4D79'}>
                                            SWITCH
                                        </NeonText>
                                    </TouchableOpacity>
                                )}
                            </View>
                        </View>
                    )}

                    {/* Live Vote Toast / Error Notice */}
                    {!!voteToast && (
                        <View style={styles.liveToast}>
                            <Ionicons name="pulse-outline" size={13} color="#34D399" />
                            <NeonText size={11} weight="bold" color="#34D399">
                                {voteToast}
                            </NeonText>
                        </View>
                    )}
                    {!!statusNotice && (
                        <NeonText size={11} color={COLORS.error || '#FF4D79'} style={styles.noticeText}>
                            {statusNotice}
                        </NeonText>
                    )}

                    {/* Scrollable Poll Content */}
                    {showPollBody && (
                        <ScrollView
                            style={styles.pollScroll}
                            showsVerticalScrollIndicator={false}
                            keyboardShouldPersistTaps="handled"
                        >
                            {/* Question Card */}
                            <View style={styles.questionCard}>
                                {isHosting && isEditingQuestion ? (
                                    <View style={styles.editQuestionRow}>
                                        <TextInput
                                            nativeID="poll-edit-question"
                                            accessibilityLabel="Poll question"
                                            style={styles.editQuestionInput}
                                            value={editedQuestion}
                                            onChangeText={setEditedQuestion}
                                            placeholder="Ask your group..."
                                            placeholderTextColor={COLORS.textMuted}
                                            maxLength={100}
                                            autoFocus
                                            onSubmitEditing={handleSaveQuestion}
                                        />
                                        <TouchableOpacity style={styles.saveBtn} onPress={handleSaveQuestion} activeOpacity={0.85}>
                                            <Ionicons name="checkmark" size={18} color={COLORS.onAccent} />
                                        </TouchableOpacity>
                                    </View>
                                ) : (
                                    <TouchableOpacity
                                        style={styles.questionHeaderBtn}
                                        disabled={!isHosting}
                                        onPress={() => {
                                            setEditedQuestion(question);
                                            setIsEditingQuestion(true);
                                        }}
                                        activeOpacity={isHosting ? 0.75 : 1}
                                    >
                                        <NeonText size={16} weight="bold" color={COLORS.white} style={styles.questionText}>
                                            {question}
                                        </NeonText>
                                        {isHosting && (
                                            <Ionicons name="pencil-outline" size={15} color={COLORS.textMuted} />
                                        )}
                                    </TouchableOpacity>
                                )}

                                <View style={styles.questionMetaRow}>
                                    <View style={styles.totalBadge}>
                                        <Ionicons name="people-outline" size={12} color="#FBBF24" />
                                        <NeonText size={11} weight="bold" color="#FBBF24">
                                            {totalVotes} {totalVotes === 1 ? 'VOTE' : 'VOTES'}
                                        </NeonText>
                                    </View>

                                    {isLocked && (
                                        <View style={styles.lockedBadge}>
                                            <Ionicons name="lock-closed" size={11} color="#FF4D79" />
                                            <NeonText size={10} weight="bold" color="#FF4D79">
                                                LOCKED
                                            </NeonText>
                                        </View>
                                    )}
                                </View>
                            </View>

                            {/* Options Bar Chart */}
                            <View style={styles.optionsWrap}>
                                {options.map((opt) => (
                                    <PollBar
                                        key={opt.id}
                                        label={opt.text}
                                        count={opt.count || 0}
                                        total={totalVotes}
                                        color={opt.color || OPTION_COLORS[0]}
                                        onVote={() => handleVote(opt.id)}
                                        onRemove={() => handleRemoveOption(opt.id)}
                                        canRemove={isHosting && options.length > MIN_OPTIONS}
                                        isSelected={votedOptionId === opt.id}
                                        isLeader={maxCount > 0 && (opt.count || 0) === maxCount}
                                        isLocked={isLocked}
                                        reduceMotion={reduceMotion}
                                        styles={styles}
                                        COLORS={COLORS}
                                    />
                                ))}
                            </View>

                            {/* Host: Add Custom Option */}
                            {isHosting && options.length < MAX_OPTIONS && (
                                <View style={styles.addOptionRow}>
                                    <TextInput
                                        nativeID="poll-add-option"
                                        accessibilityLabel="Add poll option"
                                        style={styles.optionInput}
                                        placeholder="Add another option..."
                                        placeholderTextColor={COLORS.textMuted}
                                        value={newOptionText}
                                        onChangeText={setNewOptionText}
                                        maxLength={40}
                                        onSubmitEditing={handleAddOption}
                                    />
                                    <TouchableOpacity
                                        style={[styles.addOptionBtn, !newOptionText.trim() && styles.btnDisabled]}
                                        onPress={handleAddOption}
                                        disabled={!newOptionText.trim()}
                                        activeOpacity={0.85}
                                    >
                                        <Ionicons name="add" size={20} color={COLORS.onAccent} />
                                    </TouchableOpacity>
                                </View>
                            )}

                            {/* Host: Quick Presets */}
                            {isHosting && (
                                <View style={styles.presetsSection}>
                                    <NeonText size={10} weight="bold" color={COLORS.textMuted} style={styles.presetsLabel}>
                                        QUICK TEMPLATES
                                    </NeonText>
                                    <View style={styles.presetButtonsRow}>
                                        {PRESET_POLLS.map((p) => (
                                            <TouchableOpacity
                                                key={p.label}
                                                style={[
                                                    styles.presetBtn,
                                                    question === p.question && styles.presetBtnActive,
                                                ]}
                                                onPress={() => handleApplyPreset(p)}
                                                activeOpacity={0.8}
                                            >
                                                <NeonText
                                                    size={11}
                                                    weight={question === p.question ? 'bold' : 'normal'}
                                                    color={question === p.question ? COLORS.neonCyan : COLORS.textSecondary}
                                                >
                                                    {p.label}
                                                </NeonText>
                                            </TouchableOpacity>
                                        ))}
                                    </View>
                                </View>
                            )}
                        </ScrollView>
                    )}

                    {/* Host Footer Controls */}
                    {isHosting && hasLaunched && (
                        <View style={styles.footerRow}>
                            <TouchableOpacity
                                style={[styles.footerBtn, isLocked && styles.footerBtnLocked]}
                                onPress={handleToggleLock}
                                activeOpacity={0.8}
                            >
                                <Ionicons
                                    name={isLocked ? 'lock-closed-outline' : 'lock-open-outline'}
                                    size={15}
                                    color={isLocked ? '#FF4D79' : COLORS.textSecondary}
                                />
                                <NeonText size={11} weight="bold" color={isLocked ? '#FF4D79' : COLORS.textSecondary}>
                                    {isLocked ? 'UNLOCK' : 'LOCK'}
                                </NeonText>
                            </TouchableOpacity>

                            <TouchableOpacity style={styles.footerBtn} onPress={handleResetVotes} activeOpacity={0.8}>
                                <Ionicons name="refresh-outline" size={15} color={COLORS.textSecondary} />
                                <NeonText size={11} weight="bold" color={COLORS.textSecondary}>
                                    RESET
                                </NeonText>
                            </TouchableOpacity>

                            <TouchableOpacity style={styles.footerBtn} onPress={handleNewPoll} activeOpacity={0.8}>
                                <Ionicons name="add-circle-outline" size={15} color={COLORS.neonCyan} />
                                <NeonText size={11} weight="bold" color={COLORS.neonCyan}>
                                    NEW
                                </NeonText>
                            </TouchableOpacity>
                        </View>
                    )}
                </GlassView>
            </KeyboardAvoidingView>

            <QRCodeModal
                visible={showQR}
                onClose={() => setShowQR(false)}
                roomId={activeRoomId}
                mode="poll"
            />
        </Modal>
    );
};

const getStyles = (COLORS, isGlass, isLight) =>
    StyleSheet.create({
        overlay: {
            flex: 1,
            backgroundColor: isGlass ? 'rgba(4, 8, 18, 0.6)' : 'rgba(0, 0, 0, 0.84)',
            justifyContent: 'center',
            alignItems: 'center',
            padding: 16,
        },
        card: {
            width: '100%',
            maxWidth: 450,
            maxHeight: '92%',
            backgroundColor: isLight ? '#FFFFFF' : '#111827',
            borderRadius: 24,
            borderWidth: 1,
            borderColor: isLight ? 'rgba(15, 23, 42, 0.12)' : 'rgba(255, 255, 255, 0.16)',
            padding: 18,
            alignItems: 'center',
        },
        header: {
            width: '100%',
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 12,
        },
        headerLeft: {
            flexDirection: 'row',
            alignItems: 'center',
            flex: 1,
        },
        headerIcon: {
            marginRight: 10,
            borderRadius: 10,
        },
        headerSub: {
            letterSpacing: 1.2,
            marginTop: 1,
        },
        closeBtn: {
            width: 34,
            height: 34,
            borderRadius: 17,
            backgroundColor: isLight ? 'rgba(15, 23, 42, 0.06)' : 'rgba(255, 255, 255, 0.08)',
            justifyContent: 'center',
            alignItems: 'center',
        },
        segmented: {
            width: '100%',
            flexDirection: 'row',
            backgroundColor: isLight ? 'rgba(15, 23, 42, 0.06)' : 'rgba(255, 255, 255, 0.06)',
            borderRadius: 12,
            padding: 4,
            gap: 4,
            marginBottom: 12,
        },
        segmentBtn: {
            flex: 1,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 6,
            paddingVertical: 9,
            borderRadius: 9,
        },
        segmentActiveHost: {
            backgroundColor: COLORS.limeGlow || COLORS.neonCyan,
        },
        segmentActiveJoin: {
            backgroundColor: COLORS.neonCyan,
        },
        joinCard: {
            width: '100%',
            paddingVertical: 14,
            alignItems: 'center',
            gap: 12,
        },
        joinHint: {
            textAlign: 'center',
            lineHeight: 19,
        },
        joinInput: {
            width: '100%',
            backgroundColor: isLight ? 'rgba(15, 23, 42, 0.05)' : 'rgba(255, 255, 255, 0.07)',
            borderWidth: 1,
            borderColor: isLight ? 'rgba(15, 23, 42, 0.16)' : 'rgba(255, 255, 255, 0.18)',
            borderRadius: 14,
            paddingVertical: 14,
            paddingHorizontal: 16,
            color: COLORS.white,
            fontSize: 22,
            fontWeight: 'bold',
            letterSpacing: 6,
            textAlign: 'center',
            ...(Platform.OS === 'web' && { outlineStyle: 'none' }),
        },
        errorText: {
            textAlign: 'center',
        },
        primaryCta: {
            width: '100%',
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            backgroundColor: COLORS.limeGlow || COLORS.neonCyan,
            paddingVertical: 13,
            borderRadius: 13,
        },
        roomBanner: {
            width: '100%',
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            backgroundColor: isLight ? 'rgba(15, 23, 42, 0.04)' : 'rgba(255, 255, 255, 0.05)',
            borderWidth: 1,
            borderColor: isLight ? 'rgba(15, 23, 42, 0.08)' : 'rgba(255, 255, 255, 0.09)',
            borderRadius: 14,
            paddingHorizontal: 12,
            paddingVertical: 9,
            marginBottom: 10,
        },
        roomMeta: {
            gap: 2,
        },
        codeRow: {
            flexDirection: 'row',
            alignItems: 'center',
            gap: 5,
        },
        statusDot: {
            width: 7,
            height: 7,
            borderRadius: 3.5,
        },
        codeText: {
            letterSpacing: 3,
        },
        roomActions: {
            flexDirection: 'row',
            gap: 8,
        },
        iconPill: {
            flexDirection: 'row',
            alignItems: 'center',
            gap: 5,
            backgroundColor: isLight ? 'rgba(15, 23, 42, 0.08)' : 'rgba(255, 255, 255, 0.1)',
            paddingHorizontal: 10,
            paddingVertical: 7,
            borderRadius: 9,
        },
        leavePill: {
            flexDirection: 'row',
            alignItems: 'center',
            gap: 5,
            backgroundColor: 'rgba(255, 77, 121, 0.14)',
            borderWidth: 1,
            borderColor: 'rgba(255, 77, 121, 0.3)',
            paddingHorizontal: 10,
            paddingVertical: 7,
            borderRadius: 9,
        },
        liveToast: {
            width: '100%',
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 6,
            backgroundColor: 'rgba(52, 211, 153, 0.12)',
            borderWidth: 1,
            borderColor: 'rgba(52, 211, 153, 0.32)',
            borderRadius: 10,
            paddingVertical: 6,
            paddingHorizontal: 10,
            marginBottom: 8,
        },
        noticeText: {
            marginBottom: 8,
            textAlign: 'center',
        },
        pollScroll: {
            width: '100%',
        },
        questionCard: {
            backgroundColor: isLight ? 'rgba(15, 23, 42, 0.04)' : 'rgba(255, 255, 255, 0.05)',
            borderRadius: 16,
            padding: 14,
            marginBottom: 12,
            borderWidth: 1,
            borderColor: isLight ? 'rgba(15, 23, 42, 0.08)' : 'rgba(255, 255, 255, 0.09)',
        },
        questionHeaderBtn: {
            flexDirection: 'row',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            gap: 10,
            marginBottom: 10,
        },
        questionText: {
            flex: 1,
            lineHeight: 22,
        },
        editQuestionRow: {
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
            marginBottom: 10,
        },
        editQuestionInput: {
            flex: 1,
            backgroundColor: isLight ? '#FFFFFF' : 'rgba(255, 255, 255, 0.08)',
            borderRadius: 10,
            paddingHorizontal: 11,
            paddingVertical: 8,
            color: COLORS.white,
            fontSize: 14,
            borderWidth: 1,
            borderColor: COLORS.neonCyan,
            ...(Platform.OS === 'web' && { outlineStyle: 'none' }),
        },
        saveBtn: {
            width: 38,
            height: 38,
            borderRadius: 10,
            backgroundColor: COLORS.limeGlow || COLORS.neonCyan,
            alignItems: 'center',
            justifyContent: 'center',
        },
        questionMetaRow: {
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
        },
        totalBadge: {
            flexDirection: 'row',
            alignItems: 'center',
            gap: 5,
            backgroundColor: 'rgba(251, 191, 36, 0.14)',
            paddingHorizontal: 9,
            paddingVertical: 4,
            borderRadius: 8,
        },
        lockedBadge: {
            flexDirection: 'row',
            alignItems: 'center',
            gap: 4,
            backgroundColor: 'rgba(255, 77, 121, 0.16)',
            paddingHorizontal: 9,
            paddingVertical: 4,
            borderRadius: 8,
        },
        optionsWrap: {
            gap: 8,
            marginBottom: 12,
        },
        optionItemRow: {
            flexDirection: 'row',
            alignItems: 'center',
            gap: 6,
        },
        pollOptionBtn: {
            flex: 1,
            backgroundColor: isLight ? 'rgba(15, 23, 42, 0.04)' : 'rgba(255, 255, 255, 0.05)',
            borderRadius: 13,
            borderWidth: 1,
            borderColor: isLight ? 'rgba(15, 23, 42, 0.1)' : 'rgba(255, 255, 255, 0.1)',
            overflow: 'hidden',
            position: 'relative',
            minHeight: 50,
            justifyContent: 'center',
        },
        pollOptionLocked: {
            opacity: 0.78,
        },
        barFill: {
            position: 'absolute',
            top: 0,
            bottom: 0,
            left: 0,
            borderRadius: 12,
        },
        optionRow: {
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingHorizontal: 13,
            paddingVertical: 12,
            gap: 8,
        },
        optionLeft: {
            flexDirection: 'row',
            alignItems: 'center',
            flex: 1,
            gap: 8,
        },
        optionDot: {
            width: 9,
            height: 9,
            borderRadius: 4.5,
        },
        optionLabel: {
            flexShrink: 1,
        },
        youPill: {
            flexDirection: 'row',
            alignItems: 'center',
            gap: 2,
            paddingHorizontal: 6,
            paddingVertical: 2,
            borderRadius: 999,
            borderWidth: 1,
        },
        optionRight: {
            flexDirection: 'row',
            alignItems: 'baseline',
            gap: 5,
        },
        countText: {
            minWidth: 18,
            textAlign: 'right',
        },
        removeOptionBtn: {
            width: 30,
            height: 30,
            borderRadius: 15,
            backgroundColor: isLight ? 'rgba(15, 23, 42, 0.06)' : 'rgba(255, 255, 255, 0.07)',
            alignItems: 'center',
            justifyContent: 'center',
        },
        addOptionRow: {
            flexDirection: 'row',
            gap: 8,
            marginBottom: 14,
        },
        optionInput: {
            flex: 1,
            backgroundColor: isLight ? 'rgba(15, 23, 42, 0.05)' : 'rgba(255, 255, 255, 0.07)',
            borderRadius: 11,
            paddingHorizontal: 12,
            paddingVertical: 10,
            color: COLORS.white,
            fontSize: 13,
            borderWidth: 1,
            borderColor: isLight ? 'rgba(15, 23, 42, 0.14)' : 'rgba(255, 255, 255, 0.12)',
            ...(Platform.OS === 'web' && { outlineStyle: 'none' }),
        },
        addOptionBtn: {
            width: 44,
            backgroundColor: COLORS.limeGlow || COLORS.neonCyan,
            borderRadius: 11,
            justifyContent: 'center',
            alignItems: 'center',
        },
        presetsSection: {
            marginBottom: 8,
        },
        presetsLabel: {
            letterSpacing: 1.2,
            marginBottom: 7,
        },
        presetButtonsRow: {
            flexDirection: 'row',
            flexWrap: 'wrap',
            gap: 7,
        },
        presetBtn: {
            backgroundColor: isLight ? 'rgba(15, 23, 42, 0.05)' : 'rgba(255, 255, 255, 0.06)',
            paddingHorizontal: 11,
            paddingVertical: 6,
            borderRadius: 999,
            borderWidth: 1,
            borderColor: isLight ? 'rgba(15, 23, 42, 0.1)' : 'rgba(255, 255, 255, 0.1)',
        },
        presetBtnActive: {
            borderColor: COLORS.neonCyan,
            backgroundColor: 'rgba(56, 189, 248, 0.14)',
        },
        footerRow: {
            width: '100%',
            flexDirection: 'row',
            gap: 10,
            marginTop: 10,
            paddingTop: 10,
            borderTopWidth: 1,
            borderTopColor: isLight ? 'rgba(15, 23, 42, 0.08)' : 'rgba(255, 255, 255, 0.08)',
        },
        footerBtn: {
            flex: 1,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 6,
            backgroundColor: isLight ? 'rgba(15, 23, 42, 0.06)' : 'rgba(255, 255, 255, 0.07)',
            paddingVertical: 11,
            borderRadius: 11,
            borderWidth: 1,
            borderColor: isLight ? 'rgba(15, 23, 42, 0.1)' : 'rgba(255, 255, 255, 0.1)',
        },
        footerBtnLocked: {
            borderColor: 'rgba(255, 77, 121, 0.45)',
            backgroundColor: 'rgba(255, 77, 121, 0.12)',
        },
        btnDisabled: {
            opacity: 0.45,
        },
        draftSection: {
            width: '100%',
            marginBottom: 14,
        },
        draftHeaderRow: {
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 6,
        },
        draftLabel: {
            letterSpacing: 1.2,
            marginBottom: 6,
        },
        draftQuestionInput: {
            width: '100%',
            backgroundColor: isLight ? 'rgba(15, 23, 42, 0.05)' : 'rgba(255, 255, 255, 0.07)',
            borderRadius: 12,
            paddingHorizontal: 14,
            paddingVertical: 12,
            color: COLORS.white,
            fontSize: 15,
            borderWidth: 1,
            borderColor: isLight ? 'rgba(15, 23, 42, 0.14)' : 'rgba(255, 255, 255, 0.14)',
            ...(Platform.OS === 'web' && { outlineStyle: 'none' }),
        },
        emptyDraftBox: {
            borderRadius: 12,
            borderWidth: 1,
            borderStyle: 'dashed',
            borderColor: isLight ? 'rgba(15, 23, 42, 0.16)' : 'rgba(255, 255, 255, 0.16)',
            paddingVertical: 16,
            paddingHorizontal: 12,
            marginBottom: 12,
            alignItems: 'center',
            justifyContent: 'center',
        },
        draftOptionRow: {
            flexDirection: 'row',
            alignItems: 'center',
            backgroundColor: isLight ? 'rgba(15, 23, 42, 0.04)' : 'rgba(255, 255, 255, 0.06)',
            borderRadius: 11,
            borderWidth: 1,
            borderColor: isLight ? 'rgba(15, 23, 42, 0.1)' : 'rgba(255, 255, 255, 0.1)',
            paddingLeft: 12,
            paddingRight: 6,
            paddingVertical: 7,
            gap: 8,
        },
        launchBtn: {
            width: '100%',
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            backgroundColor: COLORS.neonCyan,
            paddingVertical: 13,
            borderRadius: 13,
            marginTop: 10,
        },
    });

export default LivePollModal;
