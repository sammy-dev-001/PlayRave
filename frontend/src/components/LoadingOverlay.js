import React, { useMemo } from 'react';
import { View, StyleSheet, ActivityIndicator, Modal, TouchableOpacity } from 'react-native';
import NeonText from './NeonText';
import GlassView from './GlassView';
import { useThemeVisuals } from '../context/ThemeContext';

const LoadingOverlay = ({
    visible = false,
    message = 'Loading...',
    subtitle = null,
    onRetry = null,
    onCancel = null,
}) => {
    const { COLORS, theme } = useThemeVisuals();
    const isGlass = Boolean(theme?.isGlass);
    const styles = useMemo(() => getStyles(COLORS, isGlass), [COLORS, isGlass]);
    if (!visible) return null;

    return (
        <Modal
            transparent
            visible={visible}
            animationType="fade"
            onRequestClose={onCancel || undefined}
        >
            <View style={styles.overlay}>
                <GlassView material="sheet" radius={isGlass ? 20 : 15} style={styles.container}>
                    {!onRetry && <ActivityIndicator size="large" color={COLORS.neonCyan} />}
                    {message && (
                        <NeonText size={16} weight="bold" style={styles.message}>
                            {message}
                        </NeonText>
                    )}
                    {subtitle && (
                        <NeonText size={12} color={COLORS.textMuted} style={styles.subtitle}>
                            {subtitle}
                        </NeonText>
                    )}
                    {(onRetry || onCancel) && (
                        <View style={styles.actionsRow}>
                            {onRetry && (
                                <TouchableOpacity
                                    style={styles.retryBtn}
                                    onPress={onRetry}
                                    activeOpacity={0.8}
                                    accessibilityRole="button"
                                    accessibilityLabel="Retry connection"
                                >
                                    <NeonText size={13} weight="bold" color={COLORS.onAccent}>
                                        Retry
                                    </NeonText>
                                </TouchableOpacity>
                            )}
                            {onCancel && (
                                <TouchableOpacity
                                    style={styles.cancelBtn}
                                    onPress={onCancel}
                                    activeOpacity={0.8}
                                    accessibilityRole="button"
                                    accessibilityLabel="Cancel"
                                >
                                    <NeonText size={13} color={COLORS.textSecondary}>
                                        Cancel
                                    </NeonText>
                                </TouchableOpacity>
                            )}
                        </View>
                    )}
                </GlassView>
            </View>
        </Modal>
    );
};

const getStyles = (COLORS, isGlass) => StyleSheet.create({
    overlay: {
        flex: 1,
        backgroundColor: isGlass ? 'rgba(4, 8, 18, 0.72)' : COLORS.overlayDarker,
        justifyContent: 'center',
        alignItems: 'center',
    },
    container: {
        backgroundColor: 'rgba(20, 30, 40, 0.95)',
        padding: 28,
        borderRadius: isGlass ? 20 : 15,
        borderWidth: 2,
        borderColor: COLORS.neonCyan,
        alignItems: 'center',
        minWidth: 230,
        maxWidth: 320,
    },
    message: {
        marginTop: 14,
        textAlign: 'center',
    },
    subtitle: {
        marginTop: 6,
        textAlign: 'center',
        lineHeight: 18,
    },
    actionsRow: {
        flexDirection: 'row',
        gap: 10,
        marginTop: 18,
    },
    retryBtn: {
        backgroundColor: COLORS.neonCyan,
        paddingHorizontal: 18,
        paddingVertical: 9,
        borderRadius: 10,
    },
    cancelBtn: {
        paddingHorizontal: 16,
        paddingVertical: 9,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: COLORS.borderDefault || 'rgba(255,255,255,0.2)',
    },
});

export default LoadingOverlay;
