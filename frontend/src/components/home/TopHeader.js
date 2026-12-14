import React, { useState, useEffect, useMemo, memo } from 'react';
import { View, StyleSheet, TouchableOpacity, Image } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import NeonText from '../NeonText';
import GlassView from '../GlassView';
import SoundService from '../../services/SoundService';
import { useThemeVisuals } from '../../context/ThemeContext';

const TopHeader = ({ onSettingsPress, onProfilePress, isAuthenticated }) => {
    const { COLORS, theme } = useThemeVisuals();
    const isGlass = Boolean(theme?.isGlass);
    const styles = useMemo(() => getStyles(COLORS), [COLORS]);
    const [isSoundMuted, setIsSoundMuted] = useState(SoundService.getMuted());
    const [isMusicMuted, setIsMusicMuted] = useState(SoundService.getMusicMuted());

    useEffect(() => {
        SoundService.init();
        setIsSoundMuted(SoundService.getMuted());
        setIsMusicMuted(SoundService.getMusicMuted());
    }, []);

    const handleToggleMusic = async () => {
        const newMuted = await SoundService.toggleMusicMute();
        setIsMusicMuted(newMuted);
    };

    const handleToggleSound = async () => {
        const newMuted = await SoundService.toggleMute();
        setIsSoundMuted(newMuted);
    };

    const mutedColor = isGlass ? COLORS.textDarkMuted : '#555';
    const settingsColor = isGlass ? COLORS.textSecondary : '#8B8FA3';

    const iconControls = (
        <>
            <TouchableOpacity style={styles.iconBtn} onPress={handleToggleMusic} accessibilityLabel="Toggle music">
                <Ionicons
                    name={isMusicMuted ? 'musical-note' : 'musical-notes'}
                    size={20}
                    color={isMusicMuted ? mutedColor : COLORS.neonCyan}
                />
            </TouchableOpacity>
            {isGlass && <View style={styles.pillDivider} />}
            <TouchableOpacity style={styles.iconBtn} onPress={handleToggleSound} accessibilityLabel="Toggle sound effects">
                <Ionicons
                    name={isSoundMuted ? 'volume-mute' : 'volume-high'}
                    size={20}
                    color={isSoundMuted ? mutedColor : COLORS.limeGlow}
                />
            </TouchableOpacity>
            {isGlass && <View style={styles.pillDivider} />}
            <TouchableOpacity style={styles.iconBtn} onPress={onSettingsPress} accessibilityLabel="Open settings">
                <Ionicons name="settings-sharp" size={20} color={settingsColor} />
            </TouchableOpacity>
        </>
    );

    return (
        <View style={styles.container}>
            {/* Left: Logo */}
            <View style={styles.logoRow}>
                <Image 
                    source={require('../../../assets/icon.png')} 
                    style={styles.logoImage} 
                    resizeMode="contain"
                />
                <NeonText size={20} weight="bold" color={COLORS.white} style={styles.logoText}>
                    PLAYRAVE
                </NeonText>
            </View>

            {/* Right: Grouped Liquid Glass capsule in glass theme, flat icons in others */}
            {isGlass ? (
                <GlassView material="navigation" radius={21} style={styles.glassPill}>
                    {iconControls}
                </GlassView>
            ) : (
                <View style={styles.iconsRow}>
                    {iconControls}
                </View>
            )}
        </View>
    );
};

const getStyles = (COLORS) => StyleSheet.create({
    container: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 20,
        paddingTop: 12,
        paddingBottom: 8,
    },
    logoRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    logoImage: {
        width: 36,
        height: 36,
        borderRadius: 8,
    },
    logoText: {
        letterSpacing: 2,
    },
    iconsRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    glassPill: {
        flexDirection: 'row',
        alignItems: 'center',
        borderRadius: 21,
        height: 42,
        paddingHorizontal: 6,
        gap: 2,
    },
    pillDivider: {
        width: StyleSheet.hairlineWidth,
        height: 18,
        backgroundColor: 'rgba(255, 255, 255, 0.16)',
    },
    iconBtn: {
        width: 36,
        height: 36,
        borderRadius: 18,
        alignItems: 'center',
        justifyContent: 'center',
    },
});

export default memo(TopHeader);
