import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
    View, StyleSheet, TextInput, ScrollView,
    Platform, StatusBar, Modal, TouchableOpacity, useWindowDimensions
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import ThemeBackground from '../components/ThemeBackground';
import AvatarPicker from '../components/AvatarPicker';
import InstallAppModal from '../components/InstallAppModal';
import LoadingOverlay from '../components/LoadingOverlay';
import TopHeader from '../components/home/TopHeader';
import ProfileSection from '../components/home/ProfileSection';
import OnlineLobbyCard from '../components/home/OnlineLobbyCard';
import SecondaryModes from '../components/home/SecondaryModes';
import PartyToolsSection from '../components/home/PartyToolsSection';
import ProfileStatsBar from '../components/home/ProfileStatsBar';
import CoinFlipModal from '../components/CoinFlipModal';
import GiveawayWheelModal from '../components/GiveawayWheelModal';
import LivePollModal from '../components/LivePollModal';
import NeonText from '../components/NeonText';
import GlassView from '../components/GlassView';
import SocketService from '../services/socket';
import SoundService from '../services/SoundService';
import HapticService from '../services/HapticService';
import { useThemeVisuals } from '../context/ThemeContext';
import { getRandomAvatar, getRandomColor } from '../data/avatars';
import { useAuth } from '../context/AuthContext';
import { STORAGE_KEYS } from '../constants/storage';

// 30 minutes: covers long-running games (Whot, Scrabble, Trivia tournament).
// The backend keeps the player slot alive during this window via grace timer.
const SESSION_MAX_AGE_MS = 30 * 60 * 1000;

/**
 * Ping the server to check if a room still exists.
 * Module-level (not inside the component) because it only uses SocketService,
 * a module singleton — no props, state, or hooks required.
 * Keeping it outside avoids a new function reference per render and prevents
 * accidental stale-closure bugs if state access were ever added.
 *
 * @param {string} roomId
 * @returns {Promise<boolean>}
 */
function checkRoomExists(roomId, { userId = null, playerName = null } = {}) {
    const cleanRoomId = String(roomId || '').trim().toUpperCase();
    return new Promise((resolve) => {
        if (!cleanRoomId) {
            resolve(false);
            return;
        }
        if (!SocketService.isConnected()) {
            // No socket yet — show modal optimistically.
            // JoinScreen will handle "Room not found" gracefully if needed.
            resolve(true);
            return;
        }

        let settled = false;

        const onResult = ({ roomId: returnedId, exists, canRejoin }) => {
            // Only accept the response meant for this specific room query.
            if (String(returnedId || '').trim().toUpperCase() !== cleanRoomId) return;
            if (settled) return;
            settled = true;
            clearTimeout(timeoutId);
            // Remove listener on success path — matches timeout branch cleanup.
            SocketService.off('check-room-result', onResult);
            resolve(canRejoin !== undefined ? Boolean(exists && canRejoin) : Boolean(exists));
        };

        // Timeout: if server doesn't respond in 3s, fail-safe to true to avoid wiping valid session during reconnect.
        const timeoutId = setTimeout(() => {
            if (settled) return;
            settled = true;
            SocketService.off('check-room-result', onResult);
            resolve(true);
        }, 3000);

        SocketService.on('check-room-result', onResult);
        SocketService.emit('check-room', {
            roomId: cleanRoomId,
            userId,
            playerName,
        });
    });
}

const HomeScreen = ({ navigation }) => {
    const { COLORS, theme } = useThemeVisuals();
    const { width: windowWidth } = useWindowDimensions();
    const isDesktopWeb = Platform.OS === 'web' && windowWidth >= 768;
    const isGlass = Boolean(theme?.isGlass);
    const isLight = theme?.id === 'cyber';
    const styles = useMemo(() => getStyles(COLORS, isGlass, isLight), [COLORS, isGlass, isLight]);
    const { user, isAuthenticated, isGuest, updateUsername } = useAuth();
    const [name, setName] = useState('');
    const [musicStarted, setMusicStarted] = useState(false);
    const [showAvatarPicker, setShowAvatarPicker] = useState(false);
    const [selectedAvatar, setSelectedAvatar] = useState(getRandomAvatar());
    const [selectedColor, setSelectedColor] = useState(getRandomColor());
    const [loading, setLoading] = useState(false);
    const [loadingStage, setLoadingStage] = useState('creating'); // 'creating' | 'slow' | 'timeout'
    const slowTimerRef = useRef(null);
    const timeoutTimerRef = useRef(null);
    const deepLinkCheckedRef = useRef(false);

    // CoD-style rejoin modal state
    const [rejoinSession, setRejoinSession] = useState(null);
    const [showRejoinModal, setShowRejoinModal] = useState(false);
    
    // Name error modal state
    const [showNameError, setShowNameError] = useState(false);
    const [nameErrorAction, setNameErrorAction] = useState('host'); // 'host' | 'join'

    // Party Micro-Games modal states
    const [showCoinFlip, setShowCoinFlip] = useState(false);
    const [showSpinWheel, setShowSpinWheel] = useState(false);
    const [showLivePoll, setShowLivePoll] = useState(false);
    const [pollRoomId, setPollRoomId] = useState(null);
    const [wheelRoomId, setWheelRoomId] = useState(null);

    // Reactive Sync for name input (autofill on hydration)
    useEffect(() => {
        if (user && user.username && user.username !== 'Guest') {
            console.log('[HOME] Autofilling name input with:', user.username);
            setName(user.username);
        }
    }, [user]);

    useEffect(() => {
        if (isAuthenticated && user?.avatar) {
            setSelectedAvatar(user.avatar);
        }
        if (isAuthenticated && user?.avatarColor) {
            setSelectedColor(user.avatarColor);
        }
    }, [isAuthenticated, user]);

    // Start music on user interaction (required for web audio policy)
    const startMusicOnInteraction = async () => {
        // If SoundService already has music playing, don't restart it
        if (SoundService.currentMusic && !SoundService.currentMusic.paused) return;
        if (musicStarted && SoundService.currentMusicName) return;
        try {
            await SoundService.init();
            await SoundService.playLobbyMusic();
            setMusicStarted(true);
        } catch (error) {
            console.error('Error starting music:', error);
        }
    };

    const handleAvatarSelect = ({ avatar, color }) => {
        setSelectedAvatar(avatar);
        setSelectedColor(color);
    };

    const clearCreateTimers = useCallback(() => {
        if (slowTimerRef.current) {
            clearTimeout(slowTimerRef.current);
            slowTimerRef.current = null;
        }
        if (timeoutTimerRef.current) {
            clearTimeout(timeoutTimerRef.current);
            timeoutTimerRef.current = null;
        }
    }, []);

    useEffect(() => clearCreateTimers, [clearCreateTimers]);

    const handleCancelCreate = useCallback(() => {
        clearCreateTimers();
        setLoading(false);
        setLoadingStage('creating');
    }, [clearCreateTimers]);

    const handleCreate = async () => {
        const trimmedName = name.trim();
        if (!trimmedName) {
            HapticService.error();
            setNameErrorAction('host');
            setShowNameError(true);
            return;
        }
        await startMusicOnInteraction();
        clearCreateTimers();
        setLoading(true);
        setLoadingStage('creating');
        if (updateUsername) updateUsername(trimmedName);

        if (!SocketService.isConnected()) {
            SocketService.connect();
        }

        SocketService.emit('create-room', {
            playerName: trimmedName,
            avatar: selectedAvatar,
            avatarColor: selectedColor,
            userId: user?.id
        });

        slowTimerRef.current = setTimeout(() => {
            setLoadingStage('slow');
        }, 3500);

        timeoutTimerRef.current = setTimeout(() => {
            setLoadingStage('timeout');
        }, 12000);
    };

    const handleJoin = async () => {
        const trimmedName = name.trim();
        if (!trimmedName) {
            HapticService.error();
            setNameErrorAction('join');
            setShowNameError(true);
            return;
        }
        await startMusicOnInteraction();
        console.log('[HOME] Updating stored profile name to:', trimmedName);
        if (updateUsername) updateUsername(trimmedName);

        navigation.navigate('Join', {
            playerName: trimmedName,
            avatar: selectedAvatar,
            avatarColor: selectedColor,
        });
    };

    const handleLocalParty = async () => {
        await startMusicOnInteraction();
        navigation.navigate('LocalPartySetup');
    };

    // Initialize SoundService
    useEffect(() => {
        SoundService.init();
    }, []);

    // ─── CoD-Style Rejoin Session Check on Screen Focus ───────────────────────
    // Whenever HomeScreen gains focus (e.g. after navigating back from a disconnect),
    // check AsyncStorage for a recent active session and show banner.
    useFocusEffect(
        useCallback(() => {
            let isActive = true;
            const checkSession = async () => {
                try {
                    const raw = await AsyncStorage.getItem(STORAGE_KEYS.LAST_SESSION);
                    if (!raw || !isActive) return;

                    const session = JSON.parse(raw);
                    const age = Date.now() - (session.savedAt || 0);

                    if (age >= SESSION_MAX_AGE_MS || !session.roomId) {
                        await AsyncStorage.removeItem(STORAGE_KEYS.LAST_SESSION);
                        if (isActive) setRejoinSession(null);
                        return;
                    }

                    const roomStillExists = await checkRoomExists(session.roomId, {
                        userId: session.userId || SocketService.userId,
                        playerName: session.playerName,
                    });
                    if (!roomStillExists) {
                        await AsyncStorage.removeItem(STORAGE_KEYS.LAST_SESSION);
                        if (isActive) setRejoinSession(null);
                        return;
                    }

                    if (isActive) {
                        setRejoinSession(session);
                    }
                } catch (_) {
                    // Storage or network error — non-fatal
                }
            };
            checkSession();
            return () => {
                isActive = false;
            };
        }, [])
    );
    // ──────────────────────────────────────────────────────────────────────────────

    const handleRejoin = () => {
        setShowRejoinModal(false);
        if (!rejoinSession) return;
        navigation.navigate('Join', {
            playerName: rejoinSession.playerName || name,
            roomCode: rejoinSession.roomId,
            previousUserId: rejoinSession.userId || null,
            avatar: rejoinSession.avatar || selectedAvatar,
            avatarColor: rejoinSession.avatarColor || selectedColor,
            isRejoining: true,
        });
    };

    const handleDismissRejoin = async () => {
        setShowRejoinModal(false);
        setRejoinSession(null);
        try {
            await AsyncStorage.removeItem(STORAGE_KEYS.LAST_SESSION);
        } catch (_) {
            // Non-fatal storage error
        }
    };

    // Check for deep link / join parameter (web)
    useEffect(() => {
        if (deepLinkCheckedRef.current) return;
        deepLinkCheckedRef.current = true;
        const checkDeepLink = () => {
            if (typeof window !== 'undefined' && window.location) {
                const params = new URLSearchParams(window.location.search);
                const joinCode = params.get('join') || params.get('room');
                const mode = params.get('mode');
                if (joinCode) {
                    window.history.replaceState({}, document.title, window.location.pathname);
                    const cleanCode = joinCode.toUpperCase();
                    if (mode === 'poll') {
                        setPollRoomId(cleanCode);
                        setShowLivePoll(true);
                    } else if (mode === 'wheel') {
                        setWheelRoomId(cleanCode);
                        setShowSpinWheel(true);
                    } else {
                        navigation.navigate('Join', {
                            playerName: name,
                            roomCode: cleanCode,
                            avatar: selectedAvatar,
                            avatarColor: selectedColor,
                        });
                    }
                }
            }
        };
        checkDeepLink();
    }, [name, navigation, selectedAvatar, selectedColor]);

    // Listen for room-created event
    useEffect(() => {
        const onRoomCreated = (room) => {
            clearCreateTimers();
            setLoading(false);
            setLoadingStage('creating');
            navigation.navigate('GameSelection', { room, playerName: name });
        };

        SocketService.on('room-created', onRoomCreated);
        return () => {
            SocketService.off('room-created', onRoomCreated);
        };
    }, [navigation, name, clearCreateTimers]);

    // Derive display values
    const displayName = name || user?.username || 'GUEST';
    const userLevel = user?.level || 1;
    const userRank = ProfileSection.getRankTitle
        ? ProfileSection.getRankTitle(userLevel)
        : 'ROOKIE';

    return (
        <View style={styles.rootContainer}>
            <StatusBar barStyle="light-content" backgroundColor={COLORS.deepNightBlack} />
            <ThemeBackground />
            <LoadingOverlay
                visible={loading}
                message={
                    loadingStage === 'timeout'
                        ? "Couldn't reach game server"
                        : loadingStage === 'slow'
                            ? 'Connecting to game server...'
                            : 'Creating Party...'
                }
                subtitle={
                    loadingStage === 'timeout'
                        ? 'Check your internet connection and try again.'
                        : loadingStage === 'slow'
                            ? 'Taking longer than usual — hang tight or cancel.'
                            : null
                }
                onRetry={loadingStage === 'timeout' ? handleCreate : null}
                onCancel={loadingStage !== 'creating' ? handleCancelCreate : null}
            />

            {isDesktopWeb && (
                <View style={styles.desktopStickyHeader}>
                    <TopHeader
                        onSettingsPress={() => navigation.navigate('Settings')}
                        onProfilePress={() =>
                            navigation.navigate(user ? 'Profile' : 'Auth')
                        }
                        isAuthenticated={isAuthenticated}
                    />
                </View>
            )}

            <ScrollView
                style={styles.scrollView}
                contentContainerStyle={[
                    styles.scrollContent,
                    isDesktopWeb && styles.desktopScrollContent,
                ]}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
            >
                {/* Top Header (scrolls with content on mobile; sticky above ScrollView on desktop web) */}
                {!isDesktopWeb && (
                    <TopHeader
                        onSettingsPress={() => navigation.navigate('Settings')}
                        onProfilePress={() =>
                            navigation.navigate(user ? 'Profile' : 'Auth')
                        }
                        isAuthenticated={isAuthenticated}
                    />
                )}

                {/* Profile Section */}
                <ProfileSection
                    avatar={selectedAvatar}
                    avatarColor={selectedColor}
                    userName={displayName}
                    level={userLevel}
                    rank={userRank}
                    onAvatarPress={() => setShowAvatarPicker(true)}
                    onEditPress={() =>
                        navigation.navigate(user ? 'Profile' : 'Auth')
                    }
                />

                {/* Name input for non-authenticated users */}
                {(!isAuthenticated || isGuest) && (
                    <View style={styles.nameInputWrapper}>
                        <TextInput
                            nativeID="home-player-name"
                            accessibilityLabel="Player name"
                            style={styles.nameInput}
                            placeholder="Enter your name..."
                            placeholderTextColor={COLORS.textMuted}
                            value={name}
                            onChangeText={setName}
                            maxLength={20}
                        />
                    </View>
                )}

                {/* ── Active Match In-App Rejoin Banner ── */}
                {rejoinSession && (
                    <GlassView material="content" variant="primary" radius={18} style={styles.rejoinBanner}>
                        <View style={styles.rejoinBannerPulseDot} />
                        <View style={styles.rejoinBannerInfo}>
                            <NeonText style={styles.rejoinBannerEyebrow}>ACTIVE MATCH IN PROGRESS</NeonText>
                            <NeonText style={styles.rejoinBannerTitle} numberOfLines={1}>
                                Room {rejoinSession.roomId} {rejoinSession.playerName ? `(${rejoinSession.playerName})` : ''}
                            </NeonText>
                        </View>
                        <TouchableOpacity
                            style={styles.rejoinBannerResumeBtn}
                            onPress={handleRejoin}
                            activeOpacity={0.8}
                        >
                            <NeonText style={styles.rejoinBannerResumeText}>RESUME ▶</NeonText>
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={styles.rejoinBannerDismissBtn}
                            onPress={handleDismissRejoin}
                            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                        >
                            <Ionicons name="close" size={18} color={COLORS.textMuted} />
                        </TouchableOpacity>
                    </GlassView>
                )}

                {/* Online Lobby Card */}
                <OnlineLobbyCard
                    onHostPress={handleCreate}
                    onJoinPress={handleJoin}
                    disabled={loading}
                />

                {/* Secondary Modes */}
                <SecondaryModes
                    onLocalPress={handleLocalParty}
                    onLANPress={() => navigation.navigate('LANMode')}
                />

                {/* Party Utilities & Micro-Games */}
                <PartyToolsSection
                    onCoinFlipPress={() => {
                        startMusicOnInteraction();
                        setShowCoinFlip(true);
                    }}
                    onSpinWheelPress={() => {
                        startMusicOnInteraction();
                        setShowSpinWheel(true);
                    }}
                    onLivePollPress={() => {
                        startMusicOnInteraction();
                        setShowLivePoll(true);
                    }}
                />

                {/* Profile & Stats Bar */}
                <ProfileStatsBar
                    onPress={() => navigation.navigate('Profile')}
                />

                {/* Bottom spacing */}
                <View style={styles.bottomSpacer} />
            </ScrollView>

            {/* ─── CoD-Style Rejoin Modal ──────────────────────────────── */}
            <Modal
                visible={showRejoinModal}
                transparent
                animationType="fade"
                onRequestClose={handleDismissRejoin}
            >
                <View style={styles.rejoinOverlay}>
                    <GlassView material="sheet" radius={24} style={styles.rejoinCard}>
                        {/* Lightning bolt accent */}
                        <View style={styles.rejoinBadge}>
                            <Ionicons name="flash" size={28} color={COLORS.neonCyan} />
                        </View>

                        <NeonText
                            size={11}
                            color={COLORS.neonCyan}
                            weight="bold"
                            style={styles.rejoinEyebrow}
                        >
                            PREVIOUS SESSION FOUND
                        </NeonText>

                        <NeonText
                            size={24}
                            weight="bold"
                            glow
                            style={styles.rejoinTitle}
                        >
                            REJOIN GAME?
                        </NeonText>

                        <NeonText size={14} color={COLORS.textMuted} style={styles.rejoinRoom}>
                            Room: {rejoinSession?.roomId}
                        </NeonText>

                        {rejoinSession?.playerName ? (
                            <NeonText size={13} color={COLORS.textMuted} style={{ marginBottom: 28 }}>
                                Playing as: {rejoinSession.playerName}
                            </NeonText>
                        ) : null}

                        {/* Primary action */}
                        <TouchableOpacity
                            style={[styles.rejoinBtn, { backgroundColor: COLORS.neonCyan }]}
                            onPress={handleRejoin}
                            activeOpacity={0.85}
                        >
                            <NeonText size={15} weight="bold" color={COLORS.onAccent}>
                                ▶  REJOIN
                            </NeonText>
                        </TouchableOpacity>

                        {/* Secondary action */}
                        <TouchableOpacity
                            style={styles.dismissBtn}
                            onPress={handleDismissRejoin}
                            activeOpacity={0.7}
                        >
                            <NeonText size={13} color={COLORS.textMuted}>
                                DISMISS
                            </NeonText>
                        </TouchableOpacity>
                    </GlassView>
                </View>
            </Modal>
            
            {/* Name Error Modal */}
            <Modal
                visible={showNameError}
                transparent
                animationType="fade"
                onRequestClose={() => setShowNameError(false)}
            >
                <View style={styles.modalOverlay}>
                    <GlassView material="sheet" variant="danger" radius={20} style={styles.modalContent}>
                        <NeonText size={20} weight="bold" color={COLORS.hotPink} glow>
                            ENTER NAME
                        </NeonText>
                        <NeonText size={14} color={COLORS.textSecondary} style={styles.modalBody}>
                            {nameErrorAction === 'join'
                                ? 'Please enter your name to join a party.'
                                : 'Please enter a name to host a session.'}
                        </NeonText>
                        <TouchableOpacity
                            style={styles.modalBtn}
                            onPress={() => setShowNameError(false)}
                            activeOpacity={0.7}
                        >
                            <NeonText size={16} color={COLORS.neonCyan} glow>
                                OK
                            </NeonText>
                        </TouchableOpacity>
                    </GlassView>
                </View>
            </Modal>
            
            {/* ──────────────────────────────────────────────────────────── */}

            {/* Avatar Picker Modal */}
            <AvatarPicker
                visible={showAvatarPicker}
                onClose={() => setShowAvatarPicker(false)}
                onSelect={handleAvatarSelect}
                currentAvatar={selectedAvatar}
            />

            {/* Party Micro-Game Modals */}
            <CoinFlipModal
                visible={showCoinFlip}
                onClose={() => setShowCoinFlip(false)}
            />
            <GiveawayWheelModal
                visible={showSpinWheel}
                onClose={() => { setShowSpinWheel(false); setWheelRoomId(null); }}
                initialRoomId={wheelRoomId}
            />
            <LivePollModal
                visible={showLivePoll}
                onClose={() => { setShowLivePoll(false); setPollRoomId(null); }}
                initialRoomId={pollRoomId}
            />

            {/* iOS Install App Prompt */}
            <InstallAppModal />
        </View>
    );
};

const getStyles = (COLORS, isGlass, isLight) => StyleSheet.create({
    rootContainer: {
        flex: 1,
        ...Platform.select({
            web: { height: '100%', minHeight: 0, maxHeight: '100%' },
            default: { flex: 1 },
        }),
        backgroundColor: isGlass ? 'transparent' : COLORS.deepNightBlack,
        paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight : 0,
    },
    scrollView: {
        flex: 1,
    },
    desktopStickyHeader: {
        width: '100%',
        zIndex: 20,
        paddingTop: 4,
        paddingBottom: 4,
        backgroundColor: isLight
            ? 'rgba(248, 250, 252, 0.86)'
            : isGlass
                ? 'rgba(6, 10, 22, 0.56)'
                : 'rgba(10, 10, 22, 0.82)',
        borderBottomWidth: 1,
        borderBottomColor: isLight
            ? 'rgba(15, 23, 42, 0.08)'
            : 'rgba(255, 255, 255, 0.08)',
        ...(Platform.OS === 'web' && {
            backdropFilter: 'blur(18px)',
            WebkitBackdropFilter: 'blur(18px)',
        }),
    },
    scrollContent: {
        flexGrow: 1,
        paddingTop: Platform.OS === 'ios' ? 50 : 10,
        paddingBottom: 40,
    },
    desktopScrollContent: {
        paddingTop: 14,
    },
    nameInputWrapper: {
        paddingHorizontal: 40,
        marginBottom: 20,
        maxWidth: 720,
        width: '100%',
        alignSelf: 'center',
    },
    nameInput: {
        backgroundColor: isLight ? '#FFFFFF' : (isGlass ? COLORS.surface : 'rgba(255, 255, 255, 0.06)'),
        borderRadius: isGlass ? 14 : 10,
        borderWidth: 1,
        borderColor: isLight ? 'rgba(15, 23, 42, 0.2)' : (isGlass ? COLORS.borderDefault : 'rgba(255, 255, 255, 0.12)'),
        paddingVertical: 12,
        paddingHorizontal: 16,
        color: COLORS.white,
        fontSize: 15,
        textAlign: 'center',
        ...(Platform.OS === 'web' && { outlineStyle: 'none' })
    },
    bottomSpacer: {
        height: 30,
    },

    // ── Rejoin Banner ─────────────────────────────────────────────────────────
    rejoinBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: 'rgba(0, 255, 255, 0.08)',
        borderRadius: isGlass ? 18 : 16,
        borderWidth: 1.5,
        borderColor: COLORS.neonCyan,
        paddingVertical: 12,
        paddingHorizontal: 14,
        marginHorizontal: isGlass ? 20 : 0,
        marginBottom: 16,
        maxWidth: 680,
        width: isGlass ? undefined : '100%',
        alignSelf: 'center',
    },
    rejoinBannerPulseDot: {
        width: 10,
        height: 10,
        borderRadius: 5,
        backgroundColor: COLORS.limeGlow,
        marginRight: 10,
    },
    rejoinBannerInfo: {
        flex: 1,
        marginRight: 8,
    },
    rejoinBannerEyebrow: {
        fontSize: 10,
        fontWeight: 'bold',
        color: COLORS.neonCyan,
        letterSpacing: 1,
    },
    rejoinBannerTitle: {
        fontSize: 13,
        fontWeight: 'bold',
        color: COLORS.textPrimary,
        marginTop: 2,
    },
    rejoinBannerResumeBtn: {
        backgroundColor: COLORS.neonCyan,
        borderRadius: isGlass ? 999 : 10,
        paddingVertical: 8,
        paddingHorizontal: 14,
        marginRight: 6,
    },
    rejoinBannerResumeText: {
        fontSize: 12,
        fontWeight: 'bold',
        color: COLORS.onAccent,
    },
    rejoinBannerDismissBtn: {
        padding: 4,
    },

    // ── Rejoin Modal ──────────────────────────────────────────────────────────
    rejoinOverlay: {
        flex: 1,
        backgroundColor: isGlass ? 'rgba(4, 8, 18, 0.56)' : 'rgba(0, 0, 0, 0.92)',
        justifyContent: 'center',
        alignItems: 'center',
        paddingHorizontal: 24,
    },
    rejoinCard: {
        backgroundColor: '#0d0d1a',
        borderRadius: isGlass ? 24 : 20,
        borderWidth: 1.5,
        borderColor: COLORS.neonCyan,
        paddingVertical: 36,
        paddingHorizontal: 28,
        alignItems: 'center',
        width: '100%',
        maxWidth: 360,
        shadowColor: COLORS.neonCyan,
        shadowOffset: { width: 0, height: 0 },
        shadowOpacity: isGlass ? 0 : 0.35,
        shadowRadius: 20,
        elevation: isGlass ? 0 : 12,
    },
    rejoinBadge: {
        width: 60,
        height: 60,
        borderRadius: 30,
        backgroundColor: isGlass ? 'rgba(56, 189, 248, 0.16)' : 'rgba(0, 240, 255, 0.12)',
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 16,
    },
    rejoinEyebrow: {
        letterSpacing: 2,
        marginBottom: 8,
    },
    rejoinTitle: {
        marginBottom: 10,
    },
    rejoinRoom: {
        marginBottom: 6,
        letterSpacing: 1,
    },
    rejoinBtn: {
        width: '100%',
        paddingVertical: 14,
        borderRadius: isGlass ? 16 : 10,
        alignItems: 'center',
        marginBottom: 12,
    },
    dismissBtn: {
        paddingVertical: 8,
        paddingHorizontal: 20,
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

export default HomeScreen;
