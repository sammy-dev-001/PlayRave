import React, { useState, useEffect, useMemo } from 'react';
import { TouchableOpacity, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import SoundService from '../services/SoundService';
import { useThemeVisuals } from '../context/ThemeContext';
import GlassView from './GlassView';

const MuteButton = ({ style }) => {
    const { COLORS, theme } = useThemeVisuals();
    const isGlass = Boolean(theme?.isGlass);
    const insets = useSafeAreaInsets();
    const styles = useMemo(() => getStyles(COLORS, insets), [COLORS, insets]);
    const [isSoundMuted, setIsSoundMuted] = useState(SoundService.getMuted());
    const [isMusicMuted, setIsMusicMuted] = useState(SoundService.getMusicMuted());

    useEffect(() => {
        let mounted = true;
        SoundService.init().then(() => {
            if (!mounted) return;
            setIsSoundMuted(SoundService.getMuted());
            setIsMusicMuted(SoundService.getMusicMuted());
        });
        return () => {
            mounted = false;
        };
    }, []);

    const handleToggleSound = async () => {
        const newMuted = await SoundService.toggleMute();
        setIsSoundMuted(newMuted);
    };

    const handleToggleMusic = async () => {
        const newMuted = await SoundService.toggleMusicMute();
        setIsMusicMuted(newMuted);
    };

    if (isGlass) {
        return (
            <View style={[styles.glassOuter, style]}>
                <GlassView material="navigation" radius={21} style={styles.glassPill}>
                    <TouchableOpacity
                        style={styles.glassIconBtn}
                        onPress={handleToggleSound}
                        activeOpacity={0.7}
                        accessibilityLabel={isSoundMuted ? 'Unmute sound effects' : 'Mute sound effects'}
                    >
                        <Ionicons
                            name={isSoundMuted ? 'volume-mute' : 'volume-high'}
                            size={19}
                            color={isSoundMuted ? COLORS.textDarkMuted : COLORS.limeGlow}
                        />
                    </TouchableOpacity>
                    <View style={styles.divider} />
                    <TouchableOpacity
                        style={styles.glassIconBtn}
                        onPress={handleToggleMusic}
                        activeOpacity={0.7}
                        accessibilityLabel={isMusicMuted ? 'Unmute music' : 'Mute music'}
                    >
                        <Ionicons
                            name={isMusicMuted ? 'musical-note' : 'musical-notes'}
                            size={19}
                            color={isMusicMuted ? COLORS.textDarkMuted : COLORS.secondary}
                        />
                    </TouchableOpacity>
                </GlassView>
            </View>
        );
    }

    return (
        <View style={[styles.container, style]}>
            {/* Sound Effects Toggle */}
            <TouchableOpacity
                style={styles.button}
                onPress={handleToggleSound}
                activeOpacity={0.7}
            >
                <Ionicons
                    name={isSoundMuted ? 'volume-mute' : 'volume-high'}
                    size={20}
                    color={isSoundMuted ? COLORS.textDarkMuted : COLORS.limeGlow}
                />
            </TouchableOpacity>

            {/* Music Toggle */}
            <TouchableOpacity
                style={styles.button}
                onPress={handleToggleMusic}
                activeOpacity={0.7}
            >
                <Ionicons
                    name={isMusicMuted ? 'musical-note' : 'musical-notes'}
                    size={20}
                    color={isMusicMuted ? COLORS.textDarkMuted : COLORS.neonCyan}
                />
            </TouchableOpacity>
        </View>
    );
};

const getStyles = (COLORS, insets) => StyleSheet.create({
    container: {
        position: 'absolute',
        top: Math.max(10, insets.top + 10),
        right: 20,
        flexDirection: 'row',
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
