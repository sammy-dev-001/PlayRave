import React, { useState, useEffect, useMemo, useRef, memo } from 'react';
import { View, StyleSheet, Platform, StatusBar } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { Ionicons } from '@expo/vector-icons';
import NeonText from '../NeonText';
import GlassView from '../GlassView';
import VoiceToggle from '../VoiceToggle';
import ConnectionStatusDot from '../ConnectionStatusDot';
import { TactilePressable } from '../MotionPrimitives';
import { useThemeVisuals } from '../../context/ThemeContext';
import SoundService from '../../services/SoundService';

const HeaderIcons = ({ onBackPress, roomId }) => {
    const { COLORS, theme } = useThemeVisuals();
    const isGlass = Boolean(theme?.isGlass);
    const styles = useMemo(() => getStyles(COLORS, isGlass), [COLORS, isGlass]);

    const [isSoundMuted, setIsSoundMuted] = useState(SoundService.getMuted());
    const [isMusicMuted, setIsMusicMuted] = useState(SoundService.getMusicMuted());
    const [copied, setCopied] = useState(false);
    const copyTimerRef = useRef(null);

    useEffect(() => {
        SoundService.init();
        const unsubscribe = SoundService.subscribe(({ isMuted, isMusicMuted: musicMuted }) => {
            setIsSoundMuted(isMuted);
            setIsMusicMuted(musicMuted);
        });
        return () => {
            unsubscribe();
            if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
        };
    }, []);

    const handleToggleSound = async () => {
        await SoundService.toggleMute();
    };

    const handleToggleMusic = async () => {
        await SoundService.toggleMusicMute();
    };

    const handleCopyCode = async () => {
        if (!roomId) return;
        try {
            if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard) {
                await navigator.clipboard.writeText(String(roomId));
            } else {
                await Clipboard.setStringAsync(String(roomId));
            }
            setCopied(true);
            if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
            copyTimerRef.current = setTimeout(() => setCopied(false), 1800);
        } catch (err) {
            console.warn('[HeaderIcons] Failed to copy room code:', err);
        }
    };

    const mutedColor = isGlass ? COLORS.textDarkMuted : '#8B8FA3';

    return (
        <GlassView material="navigation" radius={0} style={styles.container}>
            <View style={styles.leftRow}>
                {/* Back arrow */}
                {isGlass ? (
                    <TactilePressable
                        onPress={onBackPress}
                        scaleTo={0.9}
                        haptic="light"
                        glassHighlight
                        highlightRadius={19}
                        accessibilityLabel="Leave lobby"
                    >
                        <GlassView material="control" radius={19} style={styles.glassBackBtn}>
                            <Ionicons name="chevron-back" size={22} color={COLORS.white} />
                        </GlassView>
                    </TactilePressable>
                ) : (
                    <TactilePressable
                        style={styles.backBtn}
                        onPress={onBackPress}
                        scaleTo={0.9}
                        haptic="light"
                        accessibilityLabel="Leave lobby"
                    >
                        <Ionicons name="chevron-back" size={24} color={COLORS.white} />
                    </TactilePressable>
                )}

                {/* Tap-to-copy Room Code */}
                <TactilePressable
                    onPress={handleCopyCode}
                    scaleTo={0.95}
                    haptic="selection"
                    accessibilityLabel={`Copy room code ${roomId}`}
                    style={styles.codeBadge}
                >
                    <NeonText size={12} color={copied ? (COLORS.success || '#34D399') : (isGlass ? COLORS.textMuted : '#6B7280')} weight="bold" style={styles.codeLabel}>
                        {copied ? 'COPIED ✓' : 'CODE:'}
                    </NeonText>
                    {!copied && (
                        <NeonText size={20} weight="bold" color={COLORS.neonCyan} style={styles.codeText}>
                            {roomId}
                        </NeonText>
                    )}
                </TactilePressable>
            </View>

            {/* Right icons */}
            <View style={styles.iconsRow}>
                <ConnectionStatusDot />
                {isGlass ? (
                    <GlassView material="control" radius={19} style={styles.glassIconPill}>
                        <TactilePressable
                            style={styles.iconBtn}
                            onPress={handleToggleSound}
                            scaleTo={0.88}
                            haptic="selection"
                            glassHighlight
                            highlightRadius={18}
                            accessibilityLabel={isSoundMuted ? 'Unmute sound effects' : 'Mute sound effects'}
                        >
                            <Ionicons name={isSoundMuted ? "volume-mute" : "volume-high"} size={19} color={isSoundMuted ? mutedColor : COLORS.limeGlow} />
                        </TactilePressable>
                        <View style={styles.pillDivider} />
                        <TactilePressable
                            style={styles.iconBtn}
                            onPress={handleToggleMusic}
                            scaleTo={0.88}
                            haptic="selection"
                            glassHighlight
                            highlightRadius={18}
                            accessibilityLabel={isMusicMuted ? 'Unmute music' : 'Mute music'}
                        >
                            <Ionicons name={isMusicMuted ? "musical-notes-outline" : "musical-notes"} size={19} color={isMusicMuted ? mutedColor : COLORS.neonCyan} />
                        </TactilePressable>
                    </GlassView>
                ) : (
                    <>
                        <TactilePressable
                            style={styles.iconBtn}
                            onPress={handleToggleSound}
                            scaleTo={0.88}
                            haptic="selection"
                            accessibilityLabel={isSoundMuted ? 'Unmute sound effects' : 'Mute sound effects'}
                        >
                            <Ionicons name={isSoundMuted ? "volume-mute" : "volume-high"} size={20} color={isSoundMuted ? "#8B8FA3" : COLORS.limeGlow} />
                        </TactilePressable>
                        <TactilePressable
                            style={styles.iconBtn}
                            onPress={handleToggleMusic}
                            scaleTo={0.88}
                            haptic="selection"
                            accessibilityLabel={isMusicMuted ? 'Unmute music' : 'Mute music'}
                        >
                            <Ionicons name={isMusicMuted ? "musical-notes-outline" : "musical-notes"} size={20} color={isMusicMuted ? "#8B8FA3" : COLORS.neonCyan} />
                        </TactilePressable>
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
