import React, { useMemo } from 'react';
import { View, StyleSheet, ActivityIndicator, Modal } from 'react-native';
import NeonText from './NeonText';
import GlassView from './GlassView';
import { useThemeVisuals } from '../context/ThemeContext';

const LoadingOverlay = ({ visible = false, message = 'Loading...' }) => {
    const { COLORS, theme } = useThemeVisuals();
    const isGlass = Boolean(theme?.isGlass);
    const styles = useMemo(() => getStyles(COLORS, isGlass), [COLORS, isGlass]);
    if (!visible) return null;

    return (
        <Modal
            transparent
            visible={visible}
            animationType="fade"
        >
            <View style={styles.overlay}>
                <GlassView material="sheet" radius={isGlass ? 20 : 15} style={styles.container}>
                    <ActivityIndicator size="large" color={COLORS.neonCyan} />
                    {message && (
                        <NeonText size={16} style={styles.message}>
                            {message}
                        </NeonText>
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
        padding: 30,
        borderRadius: isGlass ? 20 : 15,
        borderWidth: 2,
        borderColor: COLORS.neonCyan,
        alignItems: 'center',
        minWidth: 200,
    },
    message: {
        marginTop: 15,
        textAlign: 'center',
    },
});

export default LoadingOverlay;
