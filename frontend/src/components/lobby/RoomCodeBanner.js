import React, { useMemo, memo } from 'react';
import { View, StyleSheet, TouchableOpacity } from 'react-native';
import NeonText from '../NeonText';
import GlassView from '../GlassView';
import { useThemeVisuals } from '../../context/ThemeContext';

const RoomCodeBanner = ({ roomCode, onSharePress, onQRPress }) => {
    const { COLORS, theme } = useThemeVisuals();
    const isGlass = Boolean(theme?.isGlass);
    const styles = useMemo(() => getStyles(COLORS, isGlass), [COLORS, isGlass]);
    return (
        <View style={styles.container}>
            {/* Share / QR pills */}
            <View style={styles.pillRow}>
                <TouchableOpacity onPress={onSharePress} activeOpacity={0.75}>
                    <GlassView material="control" radius={999} style={styles.pill}>
                        <NeonText size={14} color={isGlass ? COLORS.textSecondary : '#8B8FA3'}>📤</NeonText>
                        <NeonText size={13} color={COLORS.white} style={styles.pillText}>
                            Share Link
                        </NeonText>
                    </GlassView>
                </TouchableOpacity>

                <TouchableOpacity onPress={onQRPress} activeOpacity={0.75}>
                    <GlassView material="control" radius={999} style={styles.pill}>
                        <NeonText size={14} color={isGlass ? COLORS.textSecondary : '#8B8FA3'}>⊞</NeonText>
                        <NeonText size={13} color={COLORS.white} style={styles.pillText}>
                            QR Code
                        </NeonText>
                    </GlassView>
                </TouchableOpacity>
            </View>
        </View>
    );
};

const getStyles = (COLORS, isGlass) => StyleSheet.create({
    container: {
        alignItems: 'center',
        paddingVertical: 16,
        paddingHorizontal: 20,
    },
    label: {
        letterSpacing: 3,
        marginBottom: 4,
    },
    roomCode: {
        letterSpacing: 8,
        textShadowColor: COLORS.neonCyan,
        textShadowOffset: { width: 0, height: 0 },
        textShadowRadius: 20,
    },
    pillRow: {
        flexDirection: 'row',
        gap: 12,
        marginTop: 14,
    },
    pill: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: 'rgba(255, 255, 255, 0.06)',
        borderRadius: isGlass ? 999 : 20,
        borderWidth: 1,
        borderColor: 'rgba(255, 255, 255, 0.15)',
        paddingHorizontal: 16,
        paddingVertical: 10,
        gap: 8,
    },
    pillText: {
        fontWeight: '500',
    },
});

export default memo(RoomCodeBanner);
