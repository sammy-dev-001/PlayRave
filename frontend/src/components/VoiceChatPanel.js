import React, { useState, useEffect, useRef, useMemo } from 'react';
import { TouchableOpacity, StyleSheet, Animated, Platform, AppState } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useThemeVisuals } from '../context/ThemeContext';
import GlassView from './GlassView';
import VoiceService from '../services/VoiceService';

const VoiceChatPanel = ({ roomId, playerName, visible = true, compact = false }) => {
    const { COLORS, theme, reduceMotion } = useThemeVisuals();
    const isGlass = Boolean(theme?.isGlass);
    const styles = useMemo(() => getStyles(COLORS, compact), [COLORS, compact]);

    // ── Sync with VoiceService singleton on mount & live changes ─────────
    const [isAvailable, setIsAvailable] = useState(() => VoiceService.isInitialized);
    const [isConnected, setIsConnected] = useState(() => VoiceService.isJoined);
    const [isMuted, setIsMuted] = useState(() => VoiceService.isMuted);
    const [isRecovering, setIsRecovering] = useState(false);
    const [isJoining, setIsJoining] = useState(false);
    const pulseAnim = useRef(new Animated.Value(1)).current;
    const isConnectedRef = useRef(VoiceService.isJoined);

    useEffect(() => {
        isConnectedRef.current = isConnected;
    }, [isConnected]);

    useEffect(() => {
        if (typeof VoiceService.subscribe !== 'function') return undefined;
        return VoiceService.subscribe((snap) => {
            setIsAvailable(snap.isInitialized);
            setIsConnected(snap.isJoined);
            setIsMuted(Boolean(snap.isMuted));
        });
    }, []);

    useEffect(() => {
        initVoice();
        // NOTE: Do NOT call leaveChannel on unmount here.
        // VoiceService is a singleton — leaving on unmount would kill the
        // mic when navigating between screens. The lobby manages the lifecycle.
    }, []);

    // ── Audio interruption recovery ────────────────────────────────────────
    // When the user returns to the app/tab after a phone call, the OS will have
    // seized the microphone. We detect this and restart the mic track automatically.
    useEffect(() => {
        if (Platform.OS === 'web') {
            // Browser tab visibility change (covers phone call interruption on mobile browsers)
            const handleVisibilityChange = async () => {
                if (document.visibilityState === 'visible' && isConnectedRef.current && typeof VoiceService.restartMicTrack === 'function') {
                    setIsRecovering(true);
                    try {
                        await VoiceService.restartMicTrack();
                    } finally {
                        setIsRecovering(false);
                    }
                }
            };
            document.addEventListener('visibilitychange', handleVisibilityChange);
            return () => {
                document.removeEventListener('visibilitychange', handleVisibilityChange);
            };
        } else {
            // Native: AppState active/background transitions
            const subscription = AppState.addEventListener('change', async (nextState) => {
                if (nextState === 'active' && isConnectedRef.current && typeof VoiceService.restartMicTrack === 'function') {
                    setIsRecovering(true);
                    try {
                        await VoiceService.restartMicTrack();
                    } finally {
                        setIsRecovering(false);
                    }
                }
            });
            return () => subscription.remove();
        }
    }, []);

    useEffect(() => {
        if (isConnected && !isMuted && !isRecovering && !reduceMotion) {
            const loop = Animated.loop(
                Animated.sequence([
                    Animated.timing(pulseAnim, { toValue: 1.15, duration: 1000, useNativeDriver: Platform.OS !== 'web' }),
                    Animated.timing(pulseAnim, { toValue: 1, duration: 1000, useNativeDriver: Platform.OS !== 'web' })
                ])
            );
            loop.start();
            return () => loop.stop();
        }
        pulseAnim.setValue(1);
        return undefined;
    }, [isConnected, isMuted, isRecovering, reduceMotion, pulseAnim]);

    const initVoice = async () => {
        // If already initialised (e.g. from lobby), just sync state — don't re-init
        if (VoiceService.isInitialized) {
            setIsAvailable(true);
            setIsConnected(VoiceService.isJoined);
            setIsMuted(Boolean(VoiceService.isMuted));

            if (VoiceService.isJoined && typeof VoiceService.rejoinChannel === 'function') {
                setIsRecovering(true);
                try {
                    const recovered = await VoiceService.rejoinChannel();
                    setIsConnected(Boolean(recovered));
                    setIsMuted(Boolean(VoiceService.isMuted));
                } catch (err) {
                    console.warn('VoiceChatPanel: rejoinChannel failed:', err?.message);
                } finally {
                    setIsRecovering(false);
                }
            }
            return;
        }
        const available = await VoiceService.init();
        setIsAvailable(available);
    };

    const handlePress = async () => {
        if (isRecovering || isJoining) return;
        if (!isConnected) {
            if (!roomId) return;
            setIsJoining(true);
            try {
                const success = await VoiceService.joinChannel(`playrave-${roomId}`);
                setIsConnected(Boolean(success));
                if (success) setIsMuted(Boolean(VoiceService.isMuted));
            } finally {
                setIsJoining(false);
            }
        } else {
            const muted = await Promise.resolve(VoiceService.toggleMute());
            setIsMuted(Boolean(muted));
        }
    };

    const handleLongPress = async () => {
        if (isConnected) {
            await VoiceService.leaveChannel();
            setIsConnected(false);
        }
    };

    if (!visible || !isAvailable) return null;

    const isBusy = isRecovering || isJoining;

    // Choose the icon: recovering/joining shows a spinner-like 'sync' icon
    const iconName = isBusy
        ? 'sync-outline'
        : !isConnected
            ? 'mic-outline'
            : isMuted
                ? 'mic-off'
                : 'mic';

    const iconColor = isBusy
        ? COLORS.electricPurple
        : !isConnected
            ? COLORS.textDarkMuted
            : isMuted
                ? '#ff4444'
                : COLORS.neonCyan;

    const glassVariant = isBusy
        ? 'tinted'
        : !isConnected
            ? 'default'
            : isMuted
                ? 'danger'
                : 'primary';

    const iconSize = compact ? 18 : 20;

    if (isGlass) {
        return (
            <Animated.View style={!reduceMotion && { transform: [{ scale: pulseAnim }] }}>
                <TouchableOpacity
                    onPress={handlePress}
                    onLongPress={handleLongPress}
                    disabled={isBusy}
                    activeOpacity={0.75}
                    accessibilityRole="button"
                    accessibilityLabel={!isConnected ? 'Join voice chat' : isMuted ? 'Unmute microphone' : 'Mute microphone'}
                >
                    <GlassView
                        material="navigation"
                        variant={glassVariant}
                        radius={compact ? 18 : 21}
                        style={styles.glassButton}
                    >
                        <Ionicons name={iconName} size={iconSize} color={iconColor} />
                    </GlassView>
                </TouchableOpacity>
            </Animated.View>
        );
    }

    return (
        <Animated.View style={!reduceMotion && { transform: [{ scale: pulseAnim }] }}>
            <TouchableOpacity
                style={[styles.button, isBusy && { borderColor: COLORS.electricPurple }]}
                onPress={handlePress}
                onLongPress={handleLongPress}
                disabled={isBusy}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel={!isConnected ? 'Join voice chat' : isMuted ? 'Unmute microphone' : 'Mute microphone'}
            >
                <Ionicons name={iconName} size={iconSize} color={iconColor} />
            </TouchableOpacity>
        </Animated.View>
    );
};

const getStyles = (COLORS, compact = false) => StyleSheet.create({
    button: {
        width: compact ? 36 : 38,
        height: compact ? 36 : 38,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: COLORS.overlayDark,
        borderRadius: compact ? 18 : 19,
        borderWidth: 1,
        borderColor: COLORS.electricPurple,
    },
    glassButton: {
        width: compact ? 36 : 42,
        height: compact ? 36 : 42,
        borderRadius: compact ? 18 : 21,
        alignItems: 'center',
        justifyContent: 'center',
    },
});

export default VoiceChatPanel;
