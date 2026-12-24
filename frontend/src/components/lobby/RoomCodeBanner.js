import React, { useMemo, memo } from 'react';
import { View, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import NeonText from '../NeonText';
import GlassView from '../GlassView';
import { TactilePressable } from '../MotionPrimitives';
import { useThemeVisuals } from '../../context/ThemeContext';

const RoomCodeBanner = ({ onSharePress, onQRPress }) => {
    const { COLORS, theme } = useThemeVisuals();
    const isGlass = Boolean(theme?.isGlass);
    const isLight = theme?.id === 'cyber';
    const styles = useMemo(() => getStyles(COLORS, isGlass, isLight), [COLORS, isGlass, isLight]);
    const iconColor = isGlass ? COLORS.textSecondary : (isLight ? COLORS.neonCyan : '#8B8FA3');
    return (
        <View style={styles.container}>
            {/* Share / QR pills */}
            <View style={styles.pillRow}>
                <TactilePressable
                    onPress={onSharePress}
                    scaleTo={0.94}
                    haptic="light"
                    sound
                    glassHighlight={isGlass}
                    highlightRadius={999}
                    accessibilityLabel="Share lobby invite link"
                >
                    <GlassView material="control" radius={999} style={styles.pill}>
                        <Ionicons name="share-outline" size={15} color={iconColor} />
                        <NeonText size={13} color={COLORS.white} style={styles.pillText}>
                            Share Link
                        </NeonText>
                    </GlassView>
                </TactilePressable>

                <TactilePressable
                    onPress={onQRPress}
                    scaleTo={0.94}
                    haptic="light"
                    sound
                    glassHighlight={isGlass}
                    highlightRadius={999}
                    accessibilityLabel="Show lobby QR code"
                >
                    <GlassView material="control" radius={999} style={styles.pill}>
                        <Ionicons name="qr-code-outline" size={15} color={iconColor} />
                        <NeonText size={13} color={COLORS.white} style={styles.pillText}>
                            QR Code
                        </NeonText>
                    </GlassView>
                </TactilePressable>
            </View>
        </View>
    );
};

const getStyles = (COLORS, isGlass, isLight = false) => StyleSheet.create({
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
        backgroundColor: isLight ? '#FFFFFF' : 'rgba(255, 255, 255, 0.06)',
        borderRadius: isGlass ? 999 : 20,
        borderWidth: 1,
        borderColor: isLight ? 'rgba(15, 23, 42, 0.14)' : 'rgba(255, 255, 255, 0.15)',
        paddingHorizontal: 16,
        paddingVertical: 10,
        gap: 8,
    },
    pillText: {
        fontWeight: '500',
    },
});

export default memo(RoomCodeBanner);
