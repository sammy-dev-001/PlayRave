import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
    Animated,
    Easing,
    PanResponder,
    Platform,
    StyleSheet,
    View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import NeonText from './NeonText';
import GlassView from './GlassView';
import { TactilePressable } from './MotionPrimitives';
import { useThemeVisuals } from '../context/ThemeContext';
import ErrorService from '../services/ErrorService';
import HapticService from '../services/HapticService';

const USE_NATIVE_DRIVER = Platform.OS !== 'web';

/**
 * Toast notification component for non-blocking error messages with
 * spring slide-down entrance, swipe-to-dismiss, and safe timer cleanup.
 */
const ErrorToast = () => {
    const { COLORS, theme, reduceMotion } = useThemeVisuals();
    const isGlass = Boolean(theme?.isGlass);
    const insets = useSafeAreaInsets();
    const styles = useMemo(() => getStyles(COLORS, insets), [COLORS, insets]);
    const [visible, setVisible] = useState(false);
    const [message, setMessage] = useState('');
    const [canRetry, setCanRetry] = useState(false);
    const [retryFn, setRetryFn] = useState(null);

    const fadeAnim = useRef(new Animated.Value(0)).current;
    const enterY = useRef(new Animated.Value(-28)).current;
    const dragX = useRef(new Animated.Value(0)).current;
    const dragY = useRef(new Animated.Value(0)).current;
    const hideTimerRef = useRef(null);
    const isDismissingRef = useRef(false);
    const reduceMotionRef = useRef(reduceMotion);
    reduceMotionRef.current = reduceMotion;

    const clearHideTimer = useCallback(() => {
        if (hideTimerRef.current) {
            clearTimeout(hideTimerRef.current);
            hideTimerRef.current = null;
        }
    }, []);

    const hideToast = useCallback((direction = 'up') => {
        clearHideTimer();
        if (isDismissingRef.current) return;
        isDismissingRef.current = true;

        const done = () => {
            isDismissingRef.current = false;
            dragX.setValue(0);
            dragY.setValue(0);
            setVisible(false);
            setMessage('');
            setRetryFn(null);
        };

        if (reduceMotionRef.current) {
            Animated.timing(fadeAnim, {
                toValue: 0,
                duration: 140,
                useNativeDriver: USE_NATIVE_DRIVER,
            }).start(done);
            return;
        }

        if (direction === 'left' || direction === 'right') {
            const targetX = direction === 'right' ? 320 : -320;
            Animated.parallel([
                Animated.timing(dragX, {
                    toValue: targetX,
                    duration: 190,
                    easing: Easing.out(Easing.quad),
                    useNativeDriver: USE_NATIVE_DRIVER,
                }),
                Animated.timing(fadeAnim, {
                    toValue: 0,
                    duration: 190,
                    useNativeDriver: USE_NATIVE_DRIVER,
                }),
            ]).start(done);
            return;
        }

        Animated.parallel([
            Animated.timing(fadeAnim, {
                toValue: 0,
                duration: 190,
                easing: Easing.in(Easing.cubic),
                useNativeDriver: USE_NATIVE_DRIVER,
            }),
            Animated.timing(enterY, {
                toValue: -28,
                duration: 190,
                easing: Easing.in(Easing.cubic),
                useNativeDriver: USE_NATIVE_DRIVER,
            }),
        ]).start(done);
    }, [clearHideTimer, dragX, dragY, enterY, fadeAnim]);

    const showToast = useCallback((msg, retry = null) => {
        clearHideTimer();
        isDismissingRef.current = false;
        setMessage(msg);
        setCanRetry(Boolean(retry));
        setRetryFn(() => retry);
        setVisible(true);
        HapticService.error();

        dragX.setValue(0);
        dragY.setValue(0);

        if (reduceMotionRef.current) {
            enterY.setValue(0);
            fadeAnim.setValue(1);
        } else {
            enterY.setValue(-28);
            fadeAnim.setValue(0);
            Animated.parallel([
                Animated.timing(fadeAnim, {
                    toValue: 1,
                    duration: 210,
                    easing: Easing.out(Easing.cubic),
                    useNativeDriver: USE_NATIVE_DRIVER,
                }),
                Animated.spring(enterY, {
                    toValue: 0,
                    friction: 7,
                    tension: 70,
                    useNativeDriver: USE_NATIVE_DRIVER,
                }),
            ]).start();
        }

        hideTimerRef.current = setTimeout(() => {
            hideToast('up');
        }, 4200);
    }, [clearHideTimer, dragX, dragY, enterY, fadeAnim, hideToast]);

    useEffect(() => {
        const unsubscribe = ErrorService.addListener((logEntry) => {
            if (logEntry.severity !== 'low') {
                showToast(ErrorService.getUserMessage(logEntry), logEntry.context?.onRetry);
            }
        });

        return () => {
            unsubscribe();
            clearHideTimer();
        };
    }, [showToast, clearHideTimer]);

    const panResponder = useRef(
        PanResponder.create({
            onStartShouldSetPanResponder: () => false,
            onMoveShouldSetPanResponder: (_, g) =>
                !isDismissingRef.current && (Math.abs(g.dx) > 6 || g.dy < -6),
            onPanResponderMove: (_, g) => {
                if (isDismissingRef.current) return;
                dragX.setValue(g.dx);
                dragY.setValue(g.dy < 0 ? g.dy : 0);
            },
            onPanResponderRelease: (_, g) => {
                if (isDismissingRef.current) return;
                if (Math.abs(g.dx) > 65 || Math.abs(g.vx) > 0.45) {
                    hideToast(g.dx >= 0 ? 'right' : 'left');
                    return;
                }
                if (g.dy < -28 || g.vy < -0.45) {
                    hideToast('up');
                    return;
                }
                Animated.parallel([
                    Animated.spring(dragX, { toValue: 0, tension: 120, friction: 9, useNativeDriver: USE_NATIVE_DRIVER }),
                    Animated.spring(dragY, { toValue: 0, tension: 120, friction: 9, useNativeDriver: USE_NATIVE_DRIVER }),
                ]).start();
            },
        })
    ).current;

    const handleRetry = () => {
        if (retryFn) {
            retryFn();
        }
        hideToast('up');
    };

    if (!visible) return null;

    const combinedY = Animated.add(enterY, dragY);

    return (
        <Animated.View
            {...panResponder.panHandlers}
            style={[
                styles.container,
                {
                    opacity: fadeAnim,
                    transform: [{ translateX: dragX }, { translateY: combinedY }],
                },
            ]}
        >
            <GlassView
                material="navigation"
                variant="danger"
                radius={isGlass ? 22 : 12}
                style={[styles.toast, isGlass && styles.glassToast]}
            >
                <NeonText size={14} color={COLORS.white} style={styles.message}>
                    {message}
                </NeonText>
                <View style={styles.actions}>
                    {canRetry && (
                        <TactilePressable
                            onPress={handleRetry}
                            style={styles.retryButton}
                            scaleTo={0.92}
                            haptic="light"
                            accessibilityLabel="Retry action"
                        >
                            <NeonText size={12} color={COLORS.limeGlow} weight="bold">
                                RETRY
                            </NeonText>
                        </TactilePressable>
                    )}
                    <TactilePressable
                        onPress={() => hideToast('up')}
                        style={styles.dismissButton}
                        scaleTo={0.86}
                        haptic="selection"
                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                        accessibilityLabel="Dismiss notification"
                    >
                        <NeonText size={14} color={isGlass ? COLORS.textPrimary : COLORS.hotPink}>✕</NeonText>
                    </TactilePressable>
                </View>
            </GlassView>
        </Animated.View>
    );
};

const getStyles = (COLORS, insets) => StyleSheet.create({
    container: {
        position: 'absolute',
        top: Math.max(16, insets.top + 12),
        left: 16,
        right: 16,
        zIndex: 9999,
        alignItems: 'center',
    },
    toast: {
        width: '100%',
        maxWidth: 440,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: 'rgba(255, 87, 170, 0.92)',
        borderRadius: 12,
        padding: 16,
        borderWidth: 1,
        borderColor: COLORS.hotPink,
    },
    glassToast: {
        borderRadius: 22,
        paddingHorizontal: 18,
        paddingVertical: 14,
    },
    message: {
        flex: 1,
        marginRight: 10,
    },
    actions: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
    },
    retryButton: {
        paddingHorizontal: 12,
        paddingVertical: 6,
        backgroundColor: 'rgba(0,0,0,0.32)',
        borderRadius: 999,
    },
    dismissButton: {
        padding: 4,
    },
});

export default ErrorToast;
