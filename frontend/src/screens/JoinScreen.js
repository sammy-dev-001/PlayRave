import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
    View,
    StyleSheet,
    TextInput,
    Modal,
    KeyboardAvoidingView,
    Platform,
    TouchableOpacity,
    StatusBar,
    Animated
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Feather, Ionicons } from '@expo/vector-icons';
import ThemeBackground from '../components/ThemeBackground';
import LoadingOverlay from '../components/LoadingOverlay';
import MuteButton from '../components/MuteButton';
import NeonText from '../components/NeonText';
import SocketService from '../services/socket';
import ErrorService from '../services/ErrorService';
import HapticService from '../services/HapticService';
import { useAuth } from '../context/AuthContext';
import { useThemeVisuals } from '../context/ThemeContext';
import { navigateToGame } from '../utils/gameNavigation';
import { STORAGE_KEYS } from '../constants/storage';
import GlassView from '../components/GlassView';

const JoinScreen = ({ navigation, route }) => {
    const { COLORS, theme, reduceMotion } = useThemeVisuals();
    const isGlass = Boolean(theme?.isGlass);
    const styles = useMemo(() => getStyles(COLORS, isGlass), [COLORS, isGlass]);
    const { user } = useAuth();
    const [name, setName] = useState(route.params?.playerName || '');
    const [code, setCode] = useState(route.params?.roomCode || '');
    const [joining, setJoining] = useState(false);
    const [joinStage, setJoinStage] = useState('joining'); // 'joining' | 'slow' | 'timeout'
    const [validationError, setValidationError] = useState(null); // { field, title, message }
    const nameInputRef = useRef(null);
    const codeInputRef = useRef(null);
    const slowTimerRef = useRef(null);
    const timeoutTimerRef = useRef(null);
    const avatar = route.params?.avatar;
    const avatarColor = route.params?.avatarColor;

    const clearJoinTimers = useCallback(() => {
        if (slowTimerRef.current) {
            clearTimeout(slowTimerRef.current);
            slowTimerRef.current = null;
        }
        if (timeoutTimerRef.current) {
            clearTimeout(timeoutTimerRef.current);
            timeoutTimerRef.current = null;
        }
    }, []);

    useEffect(() => clearJoinTimers, [clearJoinTimers]);

    const handleCancelJoin = useCallback(() => {
        clearJoinTimers();
        setJoining(false);
        setJoinStage('joining');
    }, [clearJoinTimers]);

    // Pulse animation stored in a ref so it can be stopped on unmount.
    // The previous pattern (.start(() => pulse())) was recursive with no escape,
    // causing warnings when the component unmounted mid-animation.
    const pulseAnim = useRef(new Animated.Value(1)).current;
    const pulseLoopRef = useRef(null);

    useEffect(() => {
        if (reduceMotion) {
            pulseAnim.setValue(1);
            return undefined;
        }
        pulseLoopRef.current = Animated.loop(
            Animated.sequence([
                Animated.timing(pulseAnim, {
                    toValue: 1.05,
                    duration: 1500,
                    useNativeDriver: Platform.OS !== 'web',
                }),
                Animated.timing(pulseAnim, {
                    toValue: 1,
                    duration: 1500,
                    useNativeDriver: Platform.OS !== 'web',
                }),
            ])
        );
        pulseLoopRef.current.start();

        return () => {
            if (pulseLoopRef.current) {
                pulseLoopRef.current.stop();
                pulseLoopRef.current = null;
            }
        };
    }, [reduceMotion, pulseAnim]);

    const handleJoin = useCallback(() => {
        const trimmedName = name.trim();
        const trimmedCode = code.trim();

        if (!trimmedName) {
            HapticService.error();
            setValidationError({
                field: 'name',
                title: 'ENTER NAME',
                message: 'Please enter your name to join the party.',
            });
            return;
        }

        if (!trimmedCode) {
            HapticService.error();
            setValidationError({
                field: 'code',
                title: 'ENTER ROOM CODE',
                message: 'Please enter the room code to join.',
            });
            return;
        }

        clearJoinTimers();
        setJoining(true);
        setJoinStage('joining');

        if (!SocketService.isConnected()) {
            SocketService.connect();
        }

        SocketService.emit('join-room', {
            roomId: trimmedCode.toUpperCase(),
            playerName: trimmedName,
            avatar,
            avatarColor,
            userId: user?.id || SocketService.userId,
            previousUserId: route.params?.previousUserId || undefined,
            isRejoin: Boolean(route.params?.isRejoining),
        });

        slowTimerRef.current = setTimeout(() => {
            setJoinStage('slow');
        }, 3500);

        timeoutTimerRef.current = setTimeout(() => {
            setJoinStage('timeout');
        }, 12000);
    }, [name, code, avatar, avatarColor, user?.id, route.params?.previousUserId, route.params?.isRejoining, clearJoinTimers]);

    useEffect(() => {
        if (route.params?.isRejoining && name && code) {
            const timer = setTimeout(() => {
                handleJoin();
            }, 300);
            return () => clearTimeout(timer);
        }
    }, [route.params?.isRejoining, name, code, handleJoin]);

    useEffect(() => {
        // roomRef stores the room snapshot from room-joined so the
        // game-state-sync handler (which may fire ~50ms later) can use it.
        const roomRef = { current: null };
        const syncTimeoutRef = { current: null };

        /**
         * Navigate directly to the active game screen.
         * One-shot: clears roomRef after navigating so that a late game-state-sync
         * rebroadcast cannot trigger a second navigation.
         */
        const goToGame = (room, gameState = null) => {
            if (syncTimeoutRef.current) {
                clearTimeout(syncTimeoutRef.current);
                syncTimeoutRef.current = null;
            }
            // Clear before navigating — onGameStateSync checks this ref as its guard.
            // Setting it to null here makes every subsequent call a no-op.
            roomRef.current = null;
            const myUid = user?.id || SocketService.userId;
            const isHost = room?.players?.find(p => (p.uid || p.userId) === myUid)?.isHost || false;
            navigateToGame(navigation, room, gameState, name, isHost);
        };

        const onJoined = async (room) => {
            clearJoinTimers();
            setJoining(false);
            setJoinStage('joining');
            // Save session checkpoint so HomeScreen can show rejoin modal on next open
            try {
                await AsyncStorage.setItem(STORAGE_KEYS.LAST_SESSION, JSON.stringify({
                    roomId: room.id,
                    playerName: name,
                    avatar,
                    avatarColor,
                    userId: user?.id || SocketService.userId,
                    gameType: room.gameType,
                    savedAt: Date.now(),
                }));
            } catch (_) { /* storage errors are non-fatal */ }

            if (room.gameState === 'PLAYING' || room.gameState === 'GAMEOVER') {
                // Game is in progress — store room and wait briefly for game-state-sync
                console.log('[JoinScreen] Rejoining mid-game:', room.gameType);
                roomRef.current = room;

                // Fallback: if game-state-sync doesn't arrive within 2s, navigate anyway
                syncTimeoutRef.current = setTimeout(() => {
                    console.log('[JoinScreen] game-state-sync timeout — navigating with room data only');
                    goToGame(roomRef.current, null);
                }, 2000);
            } else {
                // Room is in LOBBY — standard flow.
                // Derive isHost from the player list, not hardcoded false.
                // A host who re-enters via JoinScreen should still see the host UI.
                const myUid = user?.id || SocketService.userId;
                const resolvedIsHost = room?.players?.find(
                    p => (p.uid || p.userId) === myUid
                )?.isHost || false;

                navigation.navigate('Lobby', {
                    room,
                    isHost: resolvedIsHost,
                    playerName: name,
                    selectedGame: room.gameType,
                });
            }
        };

        const onGameStateSync = ({ gameState }) => {
            // Only navigate if we are actually waiting for a mid-game rejoin.
            // Previously checked syncTimeoutRef.current too, but that is null
            // once the fallback timeout fires — causing late game-state-sync
            // packets to be silently dropped. roomRef.current is the correct guard.
            if (roomRef.current) {
                console.log('[JoinScreen] game-state-sync received — navigating to game');
                goToGame(roomRef.current, gameState);
            }
        };

        const onError = ({ message }) => {
            clearJoinTimers();
            setJoining(false);
            setJoinStage('joining');
            HapticService.error();

            if (route.params?.isRejoining && (message === 'Room not found' || message === 'Game already in progress')) {
                SocketService.clearRoomData();
            }
            
            let displayMessage = message;
            if (message === 'Room not found') {
                displayMessage = "code doesn't match any room";
            }
            
            ErrorService.handleError(new Error(displayMessage), { 
                context: 'JoinRoom',
                severity: 'high',
                userMessage: displayMessage 
            });
        };

        SocketService.on('room-joined', onJoined);
        SocketService.on('game-state-sync', onGameStateSync);
        SocketService.on('error', onError);

        return () => {
            if (syncTimeoutRef.current) clearTimeout(syncTimeoutRef.current);
            SocketService.off('room-joined', onJoined);
            SocketService.off('game-state-sync', onGameStateSync);
            SocketService.off('error', onError);
        };
    }, [navigation, name, user?.id, avatar, avatarColor, route.params?.isRejoining, clearJoinTimers]);


    return (
        <View style={styles.screen}>
            <StatusBar barStyle="light-content" backgroundColor="#05050A" />
            <ThemeBackground />
            <LoadingOverlay
                visible={joining}
                message={
                    joinStage === 'timeout'
                        ? "Couldn't reach game server"
                        : joinStage === 'slow'
                            ? 'Connecting to game server...'
                            : 'Joining Room...'
                }
                subtitle={
                    joinStage === 'timeout'
                        ? 'Check your connection or room code and try again.'
                        : joinStage === 'slow'
                            ? 'Taking longer than usual — hang tight or cancel.'
                            : null
                }
                onRetry={joinStage === 'timeout' ? handleJoin : null}
                onCancel={joinStage !== 'joining' ? handleCancelJoin : null}
            />

            <SafeAreaView style={styles.safeArea}>
                {/* Header — same pattern as LobbyScreen */}
                <View style={styles.header}>
                    {isGlass ? (
                        <TouchableOpacity onPress={() => navigation.goBack()} activeOpacity={0.75}>
                            <GlassView material="navigation" radius={20} style={styles.backBtn}>
                                <Ionicons name="chevron-back" size={22} color={COLORS.white} />
                            </GlassView>
                        </TouchableOpacity>
                    ) : (
                        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
                            <Ionicons name="chevron-back" size={24} color={COLORS.white} />
                        </TouchableOpacity>
                    )}
                    <MuteButton style={styles.muteOverride} />
                </View>

                <KeyboardAvoidingView
                    behavior={Platform.OS === "ios" ? "padding" : "height"}
                    style={styles.keyboardView}
                >
                    <View style={styles.content}>
                        {/* Title Section */}
                        <View style={styles.titleSection}>
                            <NeonText size={42} weight="bold" style={styles.title}>
                                JOIN PARTY
                            </NeonText>
                            <View style={styles.titleUnderline} />
                        </View>

                        {/* Main Card */}
                        <GlassView material="content" radius={24} style={styles.card}>
                            {/* Input: Your Name */}
                            <View style={styles.inputGroup}>
                                <NeonText size={12} weight="bold" color={COLORS.neonCyan} style={styles.label}>
                                    YOUR NAME
                                </NeonText>
                                <View style={styles.inputWrapper}>
                                    <View style={styles.iconBox}>
                                        <Feather name="user" size={18} color="#00E5FF" style={styles.inputIcon} />
                                    </View>
                                    <TextInput
                                        ref={nameInputRef}
                                        nativeID="join-player-name"
                                        accessibilityLabel="Your name"
                                        style={styles.input}
                                        placeholder="Enter your name..."
                                        placeholderTextColor={COLORS.textMuted}
                                        value={name}
                                        onChangeText={setName}
                                        autoCorrect={false}
                                    />
                                </View>
                            </View>

                            {/* Input: Room Code */}
                            <View style={styles.inputGroup}>
                                <NeonText size={12} weight="bold" color={COLORS.neonCyan} style={styles.label}>
                                    ROOM CODE
                                </NeonText>
                                <View style={styles.inputWrapper}>
                                    <View style={styles.iconBox}>
                                        <Feather name="hash" size={18} color="#00E5FF" style={styles.inputIcon} />
                                    </View>
                                    <TextInput
                                        ref={codeInputRef}
                                        nativeID="join-room-code"
                                        accessibilityLabel="Room code"
                                        style={styles.input}
                                        placeholder="ABCD"
                                        placeholderTextColor={COLORS.textMuted}
                                        value={code}
                                        onChangeText={text => setCode(text.toUpperCase())}
                                        autoCapitalize="characters"
                                        maxLength={5}
                                        autoCorrect={false}
                                    />
                                </View>
                            </View>

                            {/* Neon "Enter Room" Button */}
                            <Animated.View style={{ transform: [{ scale: pulseAnim }], width: '100%' }}>
                                <TouchableOpacity
                                    style={styles.enterButton}
                                    onPress={handleJoin}
                                    activeOpacity={0.8}
                                >
                                    <NeonText size={20} weight="bold" color="#05050A">
                                        Enter Room
                                    </NeonText>
                                </TouchableOpacity>
                            </Animated.View>
                        </GlassView>

                        {/* Footer Text */}
                        <View style={styles.footerSection}>
                            <NeonText size={12} color="rgba(0, 229, 255, 0.35)" style={styles.footerText}>
                                NIGHTCLUB PROTOCOL V4.2 // ACTIVE
                            </NeonText>
                        </View>
                    </View>
                </KeyboardAvoidingView>
            </SafeAreaView>

            {/* Missing Name / Code Validation Modal (works on Mobile & Web) */}
            <Modal
                visible={Boolean(validationError)}
                transparent
                animationType="fade"
                onRequestClose={() => setValidationError(null)}
            >
                <View style={styles.modalOverlay}>
                    <GlassView material="sheet" variant="danger" radius={20} style={styles.modalContent}>
                        <NeonText size={20} weight="bold" color={COLORS.hotPink} glow>
                            {validationError?.title || 'ENTER NAME'}
                        </NeonText>
                        <NeonText size={14} color={COLORS.textSecondary} style={styles.modalBody}>
                            {validationError?.message || 'Please enter your name to join the party.'}
                        </NeonText>
                        <TouchableOpacity
                            style={styles.modalBtn}
                            onPress={() => {
                                const targetField = validationError?.field;
                                setValidationError(null);
                                if (targetField === 'name') {
                                    setTimeout(() => nameInputRef.current?.focus(), 100);
                                } else if (targetField === 'code') {
                                    setTimeout(() => codeInputRef.current?.focus(), 100);
                                }
                            }}
                            activeOpacity={0.75}
                        >
                            <NeonText size={16} color={COLORS.neonCyan} glow>
                                OK
                            </NeonText>
                        </TouchableOpacity>
                    </GlassView>
                </View>
            </Modal>
        </View>
    );
};

const getStyles = (COLORS, isGlass) => StyleSheet.create({
    screen: {
        flex: 1,
        ...Platform.select({
            web: { height: '100%', minHeight: 0, maxHeight: '100%' },
            default: { flex: 1 },
        }),
        backgroundColor: isGlass ? 'transparent' : '#05050A',
    },
    safeArea: {
        flex: 1,
        minHeight: 0,
    },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingTop: 12,
        paddingBottom: 8,
    },
    backBtn: {
        width: 40,
        height: 40,
        borderRadius: 20,
        alignItems: 'center',
        justifyContent: 'center',
    },
    muteOverride: {
        position: 'relative',
        top: 0,
        right: 0,
    },
    keyboardView: {
        flex: 1,
    },
    content: {
        flex: 1,
        width: '100%',
        maxWidth: 400,
        alignItems: 'center',
        alignSelf: 'center',
        justifyContent: 'center',
        paddingHorizontal: 30,
    },
    titleSection: {
        alignItems: 'center',
        marginBottom: 40,
    },
    title: {
        color: COLORS.white,
        letterSpacing: 4,
    },
    titleUnderline: {
        width: 60,
        height: 4,
        backgroundColor: isGlass ? COLORS.neonCyan : '#00E5FF',
        marginTop: 12,
        borderRadius: 2,
        shadowColor: isGlass ? COLORS.neonCyan : '#00E5FF',
        shadowOffset: { width: 0, height: 0 },
        shadowOpacity: isGlass ? 0 : 0.8,
        shadowRadius: 6,
        elevation: isGlass ? 0 : 4,
    },
    card: {
        width: '100%',
        backgroundColor: 'rgba(15, 15, 26, 0.85)',
        borderRadius: 24,
        padding: 25,
        paddingVertical: 35,
        borderWidth: 1,
        borderColor: 'rgba(255, 255, 255, 0.08)',
    },
    inputGroup: {
        marginBottom: 25,
    },
    label: {
        marginBottom: 10,
        letterSpacing: 1.5,
        marginLeft: 4,
    },
    inputWrapper: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: isGlass ? 'rgba(255, 255, 255, 0.08)' : 'rgba(255, 255, 255, 0.06)',
        borderRadius: isGlass ? 16 : 14,
        height: 58,
        paddingHorizontal: 15,
        borderWidth: 1,
        borderColor: isGlass ? COLORS.borderDefault : COLORS.surfaceLight,
    },
    iconBox: {
        width: 30,
        alignItems: 'center',
    },
    inputIcon: {
        marginRight: 10,
    },
    input: {
        flex: 1,
        color: COLORS.white,
        fontSize: 18,
        height: '100%',
        paddingLeft: 5,
        ...(Platform.OS === 'web' && { outlineStyle: 'none' }),
    },
    enterButton: {
        marginTop: 15,
        height: 60,
        width: '100%',
        borderRadius: isGlass ? 16 : 14,
        backgroundColor: isGlass ? COLORS.neonCyan : '#00E5FF',
        alignItems: 'center',
        justifyContent: 'center',
        shadowColor: '#00E5FF',
        shadowOffset: { width: 0, height: 0 },
        shadowOpacity: isGlass ? 0 : 0.9,
        shadowRadius: 15,
        elevation: isGlass ? 0 : 10,
    },
    footerSection: {
        marginTop: 50,
    },
    footerText: {
        letterSpacing: 3,
        textAlign: 'center',
    },
    modalOverlay: {
        flex: 1,
        backgroundColor: isGlass ? 'rgba(4, 8, 18, 0.56)' : 'rgba(0, 0, 0, 0.85)',
        justifyContent: 'center',
        alignItems: 'center',
        paddingHorizontal: 24,
    },
    modalContent: {
        backgroundColor: '#0d0d1a',
        borderRadius: isGlass ? 20 : 18,
        borderWidth: 1.5,
        borderColor: COLORS.hotPink,
        paddingVertical: 28,
        paddingHorizontal: 24,
        alignItems: 'center',
        width: '100%',
        maxWidth: 340,
    },
    modalBody: {
        marginTop: 10,
        marginBottom: 22,
        textAlign: 'center',
    },
    modalBtn: {
        paddingVertical: 10,
        paddingHorizontal: 28,
        borderRadius: isGlass ? 999 : 10,
        borderWidth: 1,
        borderColor: COLORS.neonCyan,
        backgroundColor: isGlass ? 'rgba(56, 189, 248, 0.16)' : 'rgba(0, 248, 255, 0.1)',
    },
});

export default JoinScreen;
