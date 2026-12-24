import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
    View, StyleSheet, ScrollView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import NeonText from './NeonText';
import GlassView from './GlassView';
import { TactilePressable } from './MotionPrimitives';
import SocketService from '../services/socket';
import SoundService from '../services/SoundService';
import HapticService from '../services/HapticService';
import { useThemeVisuals } from '../context/ThemeContext';

// Sound definitions mapped to bundled CC0 local audio assets in SoundService
const SOUNDS = {
    airhorn: { icon: 'megaphone', name: 'Airhorn', sfx: 'gameStart' },
    buzzer: { icon: 'close-circle', name: 'Buzzer', sfx: 'wrong' },
    applause: { icon: 'hand-left', name: 'Applause', sfx: 'winner' },
    drumroll: { icon: 'musical-notes', name: 'Drumroll', sfx: 'countdown' },
    tada: { icon: 'ribbon', name: 'Ta-da!', sfx: 'correct' },
    sad: { icon: 'sad', name: 'Sad Trombone', sfx: 'elimination' },
    laugh: { icon: 'happy', name: 'Laugh', sfx: 'buttonClick' },
    wow: { icon: 'eye', name: 'Wow', sfx: 'correct' },
};

// Soundboard button component
const SoundButton = ({ sound, onPress, disabled }) => {
    const { COLORS } = useThemeVisuals();
    const styles = useMemo(() => getStyles(COLORS), [COLORS]);
    return (
        <TactilePressable
            style={[styles.soundButton, disabled && styles.disabled]}
            contentStyle={styles.soundButtonInner}
            onPress={onPress}
            disabled={disabled}
            scaleTo={0.91}
            haptic="light"
            accessibilityLabel={`Play ${sound.name}`}
        >
            <Ionicons name={sound.icon} size={22} color={COLORS.neonCyan} />
            <NeonText size={10} color={COLORS.textMuted}>{sound.name}</NeonText>
        </TactilePressable>
    );
};

// Main Soundboard component
const Soundboard = ({ roomId, playerName, visible = true }) => {
    const { COLORS, theme } = useThemeVisuals();
    const isGlass = Boolean(theme?.isGlass);
    const styles = useMemo(() => getStyles(COLORS), [COLORS]);
    const [expanded, setExpanded] = useState(false);
    const [cooldown, setCooldown] = useState(false);
    const cooldownTimerRef = useRef(null);

    useEffect(() => {
        return () => {
            if (cooldownTimerRef.current) clearTimeout(cooldownTimerRef.current);
        };
    }, []);

    const playSound = (soundId) => {
        if (cooldown) return;

        SocketService.emit('play-sound', { roomId, soundId, playerName });
        setCooldown(true);

        // Play real bundled sound locally
        playSoundLocally(soundId);

        if (cooldownTimerRef.current) clearTimeout(cooldownTimerRef.current);
        cooldownTimerRef.current = setTimeout(() => setCooldown(false), 1600);
    };

    if (!visible) return null;

    return (
        <View style={styles.container}>
            {expanded ? (
                <GlassView material="sheet" radius={18} style={styles.soundboardPanel}>
                    <View style={styles.header}>
                        <View style={styles.headerTitle}>
                            <Ionicons name="volume-high" size={16} color={COLORS.neonCyan} />
                            <NeonText size={14} weight="bold" color={COLORS.neonCyan}>SOUNDBOARD</NeonText>
                        </View>
                        <TactilePressable
                            onPress={() => setExpanded(false)}
                            scaleTo={0.86}
                            haptic="selection"
                            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                            accessibilityLabel="Close soundboard"
                        >
                            <Ionicons name="close" size={22} color={COLORS.white} />
                        </TactilePressable>
                    </View>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                        <View style={styles.soundGrid}>
                            {Object.entries(SOUNDS).map(([id, sound]) => (
                                <SoundButton
                                    key={id}
                                    sound={sound}
                                    onPress={() => playSound(id)}
                                    disabled={cooldown}
                                />
                            ))}
                        </View>
                    </ScrollView>
                </GlassView>
            ) : (
                <TactilePressable
                    scaleTo={0.9}
                    haptic="light"
                    glassHighlight={isGlass}
                    highlightRadius={25}
                    onPress={() => setExpanded(true)}
                    accessibilityLabel="Open soundboard"
                >
                    <GlassView material="navigation" radius={25} style={styles.toggleButton}>
                        <Ionicons name="volume-high" size={22} color={isGlass ? COLORS.neonCyan : COLORS.electricPurple} />
                    </GlassView>
                </TactilePressable>
            )}
        </View>
    );
};

// Sound notification popup when someone plays a sound
const SoundNotification = ({ soundId, playerName, visible, onComplete }) => {
    const { COLORS } = useThemeVisuals();
    const styles = useMemo(() => getStyles(COLORS), [COLORS]);

    useEffect(() => {
        if (visible) {
            const timer = setTimeout(onComplete, 2000);
            return () => clearTimeout(timer);
        }
        return undefined;
    }, [visible, onComplete]);

    if (!visible || !soundId) return null;

    const sound = SOUNDS[soundId];
    if (!sound) return null;

    return (
        <GlassView material="navigation" radius={18} style={styles.notification}>
            <Ionicons name={sound.icon} size={24} color={COLORS.neonCyan} />
            <NeonText size={12} color={COLORS.white}>
                {playerName} played {sound.name}
            </NeonText>
        </GlassView>
    );
};

// Hook to listen for sound events
const useSoundboard = () => {
    const [notification, setNotification] = useState(null);

    useEffect(() => {
        const handleSound = ({ soundId, playerName, senderId }) => {
            // Don't double-play or show notification for own sounds
            const myUid = SocketService.userId;
            if (senderId && (senderId === myUid || senderId === SocketService.socket?.id)) return;

            setNotification({ soundId, playerName });
            playSoundLocally(soundId);
        };

        SocketService.on('sound-played', handleSound);
        return () => SocketService.off('sound-played', handleSound);
    }, []);

    return {
        notification,
        clearNotification: () => setNotification(null),
    };
};

// Play sound locally via bundled SoundService assets
const playSoundLocally = (soundId) => {
    const sound = SOUNDS[soundId];
    if (!sound?.sfx) return;
    HapticService.selection();
    SoundService.play(sound.sfx);
};

const getStyles = (COLORS) => StyleSheet.create({
    container: {
        position: 'absolute',
        bottom: 100,
        left: 15,
        zIndex: 998,
    },
    toggleButton: {
        width: 50,
        height: 50,
        borderRadius: 25,
        backgroundColor: 'rgba(0,0,0,0.6)',
        borderWidth: 2,
        borderColor: COLORS.electricPurple,
        justifyContent: 'center',
        alignItems: 'center',
    },
    soundboardPanel: {
        backgroundColor: 'rgba(0,0,0,0.9)',
        borderRadius: 18,
        borderWidth: 2,
        borderColor: COLORS.electricPurple,
        padding: 12,
        maxWidth: 300,
    },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 10,
    },
    headerTitle: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    soundGrid: {
        flexDirection: 'row',
        gap: 8,
    },
    soundButton: {
        width: 64,
        height: 60,
        backgroundColor: COLORS.surfaceLight,
        borderRadius: 12,
    },
    soundButtonInner: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        gap: 2,
    },
    disabled: {
        opacity: 0.4,
    },
    notification: {
        position: 'absolute',
        top: 80,
        alignSelf: 'center',
        backgroundColor: 'rgba(167, 139, 250, 0.9)',
        borderRadius: 18,
        paddingVertical: 12,
        paddingHorizontal: 16,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        zIndex: 1000,
    },
});

export { Soundboard, SoundNotification, useSoundboard, SOUNDS };
export default Soundboard;
