import React, { useState, useEffect, useMemo, memo } from 'react';
import { View, StyleSheet, TouchableOpacity, Platform, StatusBar } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import NeonText from '../NeonText';
import GlassView from '../GlassView';
import VoiceToggle from '../VoiceToggle';
import { useThemeVisuals } from '../../context/ThemeContext';
import SoundService from '../../services/SoundService';

const HeaderIcons = ({ onBackPress, roomId }) => {
    const { COLORS, theme } = useThemeVisuals();
    const isGlass = Boolean(theme?.isGlass);
    const styles = useMemo(() => getStyles(COLORS, isGlass), [COLORS, isGlass]);

    const [isSoundMuted, setIsSoundMuted] = useState(SoundService.getMuted());
    const [isMusicMuted, setIsMusicMuted] = useState(SoundService.getMusicMuted());

    useEffect(() => {
        setIsSoundMuted(SoundService.getMuted());
        setIsMusicMuted(SoundService.getMusicMuted());
    }, []);

    const handleToggleSound = async () => {
        const newMuted = await SoundService.toggleMute();
        setIsSoundMuted(newMuted);
    };

    const handleToggleMusic = async () => {
        const newMuted = await SoundService.toggleMusicMute();
        setIsMusicMuted(newMuted);
    };

    const mutedColor = isGlass ? COLORS.textDarkMuted : '#8B8FA3';

    return (
        <GlassView material="navigation" radius={0} style={styles.container}>
            <View style={styles.leftRow}>
                {/* Back arrow */}
                {isGlass ? (
                    <TouchableOpacity onPress={onBackPress} activeOpacity={0.75}>
                        <GlassView material="control" radius={19} style={styles.glassBackBtn}>
                            <Ionicons name="chevron-back" size={22} color={COLORS.white} />
                        </GlassView>
                    </TouchableOpacity>
                ) : (
                    <TouchableOpacity style={styles.backBtn} onPress={onBackPress}>
                        <Ionicons name="chevron-back" size={24} color={COLORS.white} />
                    </TouchableOpacity>
                )}

                {/* Room Code */}
                <View style={styles.codeBadge}>
                    <NeonText size={12} color={isGlass ? COLORS.textMuted : '#6B7280'} weight="bold" style={styles.codeLabel}>
                        CODE:
                    </NeonText>
                    <NeonText size={20} weight="bold" color={COLORS.neonCyan} style={styles.codeText}>
                        {roomId}
                    </NeonText>
                </View>
            </View>

            {/* Right icons */}
            <View style={styles.iconsRow}>
                {isGlass ? (
                    <GlassView material="control" radius={19} style={styles.glassIconPill}>
                        <TouchableOpacity style={styles.iconBtn} onPress={handleToggleSound}>
                            <Ionicons name={isSoundMuted ? "volume-mute" : "volume-high"} size={19} color={isSoundMuted ? mutedColor : COLORS.limeGlow} />
                        </TouchableOpacity>
                        <View style={styles.pillDivider} />
                        <TouchableOpacity style={styles.iconBtn} onPress={handleToggleMusic}>
                            <Ionicons name={isMusicMuted ? "musical-notes-outline" : "musical-notes"} size={19} color={isMusicMuted ? mutedColor : COLORS.neonCyan} />
                        </TouchableOpacity>
                    </GlassView>
                ) : (
                    <>
                        <TouchableOpacity style={styles.iconBtn} onPress={handleToggleSound}>
                            <Ionicons name={isSoundMuted ? "volume-mute" : "volume-high"} size={20} color={isSoundMuted ? "#8B8FA3" : COLORS.limeGlow} />
                        </TouchableOpacity>
                        <TouchableOpacity style={styles.iconBtn} onPress={handleToggleMusic}>
                            <Ionicons name={isMusicMuted ? "musical-notes-outline" : "musical-notes"} size={20} color={isMusicMuted ? "#8B8FA3" : COLORS.neonCyan} />
                        </TouchableOpacity>
                    </>
                )}
                <VoiceToggle roomId={roomId} />
            </View>
        </GlassView>
    );
};

const getStyles = (COLORS, isGlass) => StyleSheet.create({
    container: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingTop: Platform.OS === 'android' ? (StatusBar.currentHeight || 0) + 8 : 12,
        paddingBottom: 12,
        borderBottomWidth: 1,
        borderBottomColor: 'rgba(255,255,255,0.05)',
        backgroundColor: 'rgba(5, 5, 10, 0.9)',
        borderRadius: 0,
    },
    leftRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
    },
    backBtn: {
        width: 40,
        height: 40,
        borderRadius: 20,
        alignItems: 'center',
        justifyContent: 'center',
    },
    glassBackBtn: {
        width: 38,
        height: 38,
        borderRadius: 19,
        alignItems: 'center',
        justifyContent: 'center',
    },
    codeBadge: {
        flexDirection: 'row',
        alignItems: 'baseline',
        gap: 6,
    },
    codeLabel: {
        opacity: isGlass ? 1 : 0.7,
    },
    codeText: isGlass ? {} : {
        textShadowColor: COLORS.neonCyan,
        textShadowOffset: { width: 0, height: 0 },
        textShadowRadius: 10,
    },
    iconsRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    glassIconPill: {
        flexDirection: 'row',
        alignItems: 'center',
        borderRadius: 19,
        height: 38,
        paddingHorizontal: 4,
    },
    pillDivider: {
        width: StyleSheet.hairlineWidth,
        height: 16,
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

export default memo(HeaderIcons);
