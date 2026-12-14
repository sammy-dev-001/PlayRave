import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
    View, StyleSheet, TouchableOpacity, Animated,
    Platform
} from 'react-native';
import NeonText from './NeonText';
import GlassView from './GlassView';
import { useThemeVisuals } from '../context/ThemeContext';
import ErrorService from '../services/ErrorService';

/**
 * Toast notification component for non-blocking error messages
 */
const ErrorToast = () => {
    const { COLORS, theme } = useThemeVisuals();
    const isGlass = Boolean(theme?.isGlass);
    const styles = useMemo(() => getStyles(COLORS), [COLORS]);
    const [visible, setVisible] = useState(false);
    const [message, setMessage] = useState('');
    const [canRetry, setCanRetry] = useState(false);
    const [retryFn, setRetryFn] = useState(null);
    const fadeAnim = useState(new Animated.Value(0))[0];

    useEffect(() => {
        // Listen for errors
        const unsubscribe = ErrorService.addListener((logEntry) => {
            if (logEntry.severity !== 'low') {
                showToast(ErrorService.getUserMessage(logEntry), logEntry.context?.onRetry);
            }
        });

        return unsubscribe;
    }, []);

    const showToast = useCallback((msg, retry = null) => {
        setMessage(msg);
        setCanRetry(!!retry);
        setRetryFn(() => retry);
        setVisible(true);

        Animated.timing(fadeAnim, {
            toValue: 1,
            duration: 300,
            useNativeDriver: Platform.OS !== 'web',
        }).start();

        // Auto hide after 4 seconds
        setTimeout(() => {
            hideToast();
        }, 4000);
    }, [fadeAnim]);

    const hideToast = useCallback(() => {
        Animated.timing(fadeAnim, {
            toValue: 0,
            duration: 300,
            useNativeDriver: Platform.OS !== 'web',
        }).start(() => {
            setVisible(false);
            setMessage('');
            setRetryFn(null);
        });
    }, [fadeAnim]);

    const handleRetry = () => {
        if (retryFn) {
            retryFn();
        }
        hideToast();
    };

    if (!visible) return null;

    return (
        <Animated.View style={[styles.container, { opacity: fadeAnim }]}>
            <GlassView
                material="navigation"
                variant="danger"
                radius={isGlass ? 999 : 12}
                style={[styles.toast, isGlass && styles.glassToast]}
            >
                <NeonText size={14} color={COLORS.white} style={styles.message}>
                    {message}
                </NeonText>
                <View style={styles.actions}>
                    {canRetry && (
                        <TouchableOpacity onPress={handleRetry} style={styles.retryButton}>
                            <NeonText size={12} color={COLORS.limeGlow} weight="bold">
                                RETRY
                            </NeonText>
                        </TouchableOpacity>
                    )}
                    <TouchableOpacity onPress={hideToast} style={styles.dismissButton}>
                        <NeonText size={14} color={isGlass ? COLORS.textPrimary : COLORS.hotPink}>✕</NeonText>
                    </TouchableOpacity>
                </View>
            </GlassView>
        </Animated.View>
    );
};

const getStyles = (COLORS) => StyleSheet.create({
    container: {
        position: 'absolute',
        top: 60,
        left: 20,
        right: 20,
        zIndex: 9999,
    },
    toast: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: 'rgba(255, 87, 170, 0.9)',
        borderRadius: 12,
        padding: 16,
        borderWidth: 1,
        borderColor: COLORS.hotPink,
    },
    glassToast: {
        borderRadius: 999,
        paddingHorizontal: 20,
        paddingVertical: 14,
    },
    message: {
        flex: 1,
        marginRight: 10,
    },
    actions: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
    },
    retryButton: {
        paddingHorizontal: 12,
        paddingVertical: 6,
        backgroundColor: 'rgba(0,0,0,0.3)',
        borderRadius: 6,
    },
    dismissButton: {
        padding: 4,
    },
});

export default ErrorToast;
