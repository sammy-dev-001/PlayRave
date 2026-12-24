import React, { useState, useEffect, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import SoundService from '../services/SoundService';
import { useThemeVisuals } from '../context/ThemeContext';
import GlassView from './GlassView';
import ConnectionStatusDot from './ConnectionStatusDot';
import { TactilePressable } from './MotionPrimitives';

const MuteButton = ({ style }) => {
    const { COLORS, theme } = useThemeVisuals();
    const isGlass = Boolean(theme?.isGlass);
    const insets = useSafeAreaInsets();
    const styles = useMemo(() => getStyles(COLORS, insets), [COLORS, insets]);
    const [isSoundMuted, setIsSoundMuted] = useState(SoundService.getMuted());
    const [isMusicMuted, setIsMusicMuted] = useState(SoundService.getMusicMuted());

    useEffect(() => {
        SoundService.init();
        const unsubscribe = SoundService.subscribe(({ isMuted, isMusicMuted: musicMuted }) => {
            setIsSoundMuted(isMuted);
            setIsMusicMuted(musicMuted);
        });
        return unsubscribe;
    }, []);

    const handleToggleSound = async () => {
        await SoundService.toggleMute();
    };

    const handleToggleMusic = async () => {
        await SoundService.toggleMusicMute();
    };

    if (isGlass) {
        return (
            <View style={[styles.glassOuter, style]}>
                <ConnectionStatusDot />
                <GlassView material="navigation" radius={21} style={styles.glassPill}>
                    <TactilePressable
                        style={styles.glassIconBtn}
                        onPress={handleToggleSound}
                        scaleTo={0.88}
                        haptic="selection"
                        glassHighlight
                        highlightRadius={18}
                        accessibilityLabel={isSoundMuted ? 'Unmute sound effects' : 'Mute sound effects'}
                    >
                        <Ionicons
                            name={isSoundMuted ? 'volume-mute' : 'volume-high'}
                            size={19}
                            color={isSoundMuted ? COLORS.textDarkMuted : COLORS.limeGlow}
                        />
                    </TactilePressable>
                    <View style={styles.divider} />
                    <TactilePressable
                        style={styles.glassIconBtn}
                        onPress={handleToggleMusic}
                        scaleTo={0.88}
                        haptic="selection"
                        glassHighlight
                        highlightRadius={18}
                        accessibilityLabel={isMusicMuted ? 'Unmute music' : 'Mute music'}
                    >
                        <Ionicons
                            name={isMusicMuted ? 'musical-note' : 'musical-notes'}
                            size={19}
                            color={isMusicMuted ? COLORS.textDarkMuted : COLORS.secondary}
                        />
                    </TactilePressable>
                </GlassView>
            </View>
        );
    }

    return (
        <View style={[styles.container, style]}>
            <ConnectionStatusDot />

            {/* Sound Effects Toggle */}
            <TactilePressable
                style={styles.button}
                onPress={handleToggleSound}
                scaleTo={0.88}
                haptic="selection"
                accessibilityLabel={isSoundMuted ? 'Unmute sound effects' : 'Mute sound effects'}
            >
                <Ionicons
                    name={isSoundMuted ? 'volume-mute' : 'volume-high'}
                    size={20}
                    color={isSoundMuted ? COLORS.textDarkMuted : COLORS.limeGlow}
                />
            </TactilePressable>

            {/* Music Toggle */}
            <TactilePressable
                style={styles.button}
                onPress={handleToggleMusic}
                scaleTo={0.88}
                haptic="selection"
                accessibilityLabel={isMusicMuted ? 'Unmute music' : 'Mute music'}
            >
                <Ionicons
                    name={isMusicMuted ? 'musical-note' : 'musical-notes'}
                    size={20}
                    color={isMusicMuted ? COLORS.textDarkMuted : COLORS.neonCyan}
                />
            </TactilePressable>
        </View>
    );
};

const getStyles = (COLORS, insets) => StyleSheet.create({
    container: {
        position: 'absolute',
        top: Math.max(10, insets.top + 10),
        right: 20,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        zIndex: 100,
    },
    button: {
        padding: 8,
        backgroundColor: COLORS.overlayDark,
        borderRadius: 20,
        borderWidth: 1,
        borderColor: COLORS.electricPurple,
    },
    glassOuter: {
        position: 'absolute',
        top: Math.max(10, insets.top + 10),
        right: 16,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        zIndex: 100,
    },
    glassPill: {
        flexDirection: 'row',
        alignItems: 'center',
        borderRadius: 21,
        height: 42,
        paddingHorizontal: 4,
    },
    glassIconBtn: {
        width: 36,
        height: 36,
        borderRadius: 18,
        alignItems: 'center',
        justifyContent: 'center',
    },
    divider: {
        width: StyleSheet.hairlineWidth,
        height: 18,
        backgroundColor: 'rgba(255, 255, 255, 0.16)',
        marginHorizontal: 2,
    },
});

export default MuteButton;
