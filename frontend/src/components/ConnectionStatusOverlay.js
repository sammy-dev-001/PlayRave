import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    Animated,
    Easing,
    PanResponder,
    Platform,
    StyleSheet,
    View,
    useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import NeonText from './NeonText';
import GlassView from './GlassView';
import { TactilePressable } from './MotionPrimitives';
import HapticService from '../services/HapticService';
import { useConnectionUI } from '../context/ConnectionUIContext';
import { useThemeVisuals } from '../context/ThemeContext';

const USE_NATIVE_DRIVER = Platform.OS !== 'web';

const ConnectionStatusOverlay = () => {
    const {
        status,
        statusColor,
        latency,
        isBannerVisible,
        dismissBanner,
        retryConnection,
    } = useConnectionUI();
    const { COLORS, theme, reduceMotion } = useThemeVisuals();
    const isGlass = Boolean(theme?.isGlass);
    const insets = useSafeAreaInsets();
    const { width: screenWidth } = useWindowDimensions();
    const styles = useMemo(() => getStyles(COLORS, isGlass, insets), [COLORS, isGlass, insets]);

    const [rendered, setRendered] = useState(isBannerVisible);

    const dragX = useRef(new Animated.Value(0)).current;
    const dragY = useRef(new Animated.Value(0)).current;
    const enterY = useRef(new Animated.Value(-80)).current;
    const opacityAnim = useRef(new Animated.Value(0)).current;
    const scaleAnim = useRef(new Animated.Value(0.95)).current;

    const isDismissingRef = useRef(false);
    const dismissBannerRef = useRef(dismissBanner);
    const screenWidthRef = useRef(screenWidth);
    const reduceMotionRef = useRef(reduceMotion);

    dismissBannerRef.current = dismissBanner;
    screenWidthRef.current = screenWidth;
    reduceMotionRef.current = reduceMotion;

    const runDismissAnimation = useCallback((mode = 'up', velocity = 0) => {
        if (isDismissingRef.current) return;
        isDismissingRef.current = true;
        HapticService.selection();

        const finish = () => {
            setRendered(false);
            isDismissingRef.current = false;
            dragX.setValue(0);
            dragY.setValue(0);
            dismissBannerRef.current();
        };

        if (reduceMotionRef.current) {
            Animated.timing(opacityAnim, {
                toValue: 0,
                duration: 130,
                useNativeDriver: USE_NATIVE_DRIVER,
            }).start(finish);
            return;
        }

        if (mode === 'left' || mode === 'right') {
            const dir = mode === 'right' ? 1 : -1;
            const targetX = dir * (screenWidthRef.current + 100);
            Animated.parallel([
                Animated.spring(dragX, {
                    toValue: targetX,
                    velocity: Math.max(Math.abs(velocity) * 2.4, 4),
                    tension: 48,
                    friction: 6,
                    useNativeDriver: USE_NATIVE_DRIVER,
                }),
                Animated.timing(opacityAnim, {
                    toValue: 0,
                    duration: 240,
                    easing: Easing.out(Easing.quad),
                    useNativeDriver: USE_NATIVE_DRIVER,
                }),
                Animated.timing(scaleAnim, {
                    toValue: 0.92,
                    duration: 240,
                    useNativeDriver: USE_NATIVE_DRIVER,
                }),
            ]).start(finish);
            return;
        }

        // Upward spring/bounce away
        Animated.parallel([
            Animated.spring(dragY, {
                toValue: -140,
                velocity: Math.max(Math.abs(velocity) * 2, 3),
                tension: 58,
                friction: 7,
                useNativeDriver: USE_NATIVE_DRIVER,
            }),
            Animated.timing(opacityAnim, {
                toValue: 0,
                duration: 210,
                easing: Easing.out(Easing.quad),
                useNativeDriver: USE_NATIVE_DRIVER,
            }),
            Animated.timing(scaleAnim, {
                toValue: 0.94,
                duration: 210,
                useNativeDriver: USE_NATIVE_DRIVER,
            }),
        ]).start(finish);
    }, [dragX, dragY, opacityAnim, scaleAnim]);

    // Sync entrance / exit animations with context visibility
    useEffect(() => {
        if (isBannerVisible) {
            isDismissingRef.current = false;
            setRendered(true);
            dragX.setValue(0);
            dragY.setValue(0);

            if (reduceMotion) {
                enterY.setValue(0);
                opacityAnim.setValue(1);
                scaleAnim.setValue(1);
                return undefined;
            }

            enterY.setValue(-72);
            opacityAnim.setValue(0);
            scaleAnim.setValue(0.95);

            const anim = Animated.parallel([
                Animated.spring(enterY, {
                    toValue: 0,
                    friction: 7,
                    tension: 68,
                    useNativeDriver: USE_NATIVE_DRIVER,
                }),
                Animated.timing(opacityAnim, {
                    toValue: 1,
                    duration: 210,
                    easing: Easing.out(Easing.cubic),
                    useNativeDriver: USE_NATIVE_DRIVER,
                }),
                Animated.spring(scaleAnim, {
                    toValue: 1,
                    friction: 7,
                    tension: 70,
                    useNativeDriver: USE_NATIVE_DRIVER,
                }),
            ]);
            anim.start();
            return () => anim.stop();
        }

        // Hidden via auto-hide or external toggle
        if (!rendered || isDismissingRef.current) return undefined;

        if (reduceMotion) {
            setRendered(false);
            return undefined;
        }

        const exit = Animated.parallel([
            Animated.timing(enterY, {
                toValue: -64,
                duration: 220,
                easing: Easing.in(Easing.cubic),
                useNativeDriver: USE_NATIVE_DRIVER,
            }),
            Animated.timing(opacityAnim, {
                toValue: 0,
                duration: 200,
                easing: Easing.in(Easing.cubic),
                useNativeDriver: USE_NATIVE_DRIVER,
            }),
            Animated.timing(scaleAnim, {
                toValue: 0.95,
                duration: 200,
                useNativeDriver: USE_NATIVE_DRIVER,
            }),
        ]);
        exit.start(({ finished }) => {
            if (finished) setRendered(false);
        });
        return () => exit.stop();
    }, [isBannerVisible, rendered, reduceMotion, dragX, dragY, enterY, opacityAnim, scaleAnim]);

    const panResponder = useRef(
        PanResponder.create({
            onStartShouldSetPanResponder: () => false,
            onMoveShouldSetPanResponder: (_, g) =>
                !isDismissingRef.current && (Math.abs(g.dx) > 6 || g.dy < -6),
            onPanResponderMove: (_, g) => {
                if (isDismissingRef.current) return;
                dragX.setValue(g.dx);
                // Natural upward drag, rubber-band resistance downward
                dragY.setValue(g.dy < 0 ? g.dy : g.dy * 0.2);
            },
            onPanResponderRelease: (_, g) => {
                if (isDismissingRef.current) return;

                if (Math.abs(g.dx) > 72 || Math.abs(g.vx) > 0.45) {
                    const dir = g.dx !== 0 ? (g.dx > 0 ? 'right' : 'left') : (g.vx > 0 ? 'right' : 'left');
                    runDismissAnimation(dir, g.vx);
                    return;
                }

                if (g.dy < -36 || g.vy < -0.45) {
                    runDismissAnimation('up', g.vy);
                    return;
                }

                // Spring smoothly back to resting position
                Animated.parallel([
                    Animated.spring(dragX, {
                        toValue: 0,
                        tension: 120,
                        friction: 9,
                        useNativeDriver: USE_NATIVE_DRIVER,
                    }),
                    Animated.spring(dragY, {
                        toValue: 0,
                        tension: 120,
                        friction: 9,
                        useNativeDriver: USE_NATIVE_DRIVER,
                    }),
                ]).start();
            },
            onPanResponderTerminate: () => {
                if (isDismissingRef.current) return;
                Animated.parallel([
                    Animated.spring(dragX, {
                        toValue: 0,
                        tension: 120,
                        friction: 9,
                        useNativeDriver: USE_NATIVE_DRIVER,
                    }),
                    Animated.spring(dragY, {
                        toValue: 0,
                        tension: 120,
                        friction: 9,
                        useNativeDriver: USE_NATIVE_DRIVER,
                    }),
                ]).start();
            },
        })
    ).current;

    if (!rendered) return null;

    const statusConfig = (() => {
        if (status === 'lost') {
            return {
                title: 'Connection Lost',
                subtitle: 'Offline · Retrying automatically',
                variant: 'danger',
            };
        }
        if (status === 'connected') {
            return {
                title: 'Connected',
                subtitle: latency !== null ? `Online · ${latency}ms ping` : 'Connected and ready to play',
                variant: 'success',
            };
        }
        return {
            title: 'Reconnecting…',
            subtitle: 'Restoring your session automatically',
            variant: 'default',
        };
    })();

    const rotation = dragX.interpolate({
        inputRange: [-180, 0, 180],
        outputRange: ['-5deg', '0deg', '5deg'],
        extrapolate: 'clamp',
    });

    const combinedTranslateY = Animated.add(enterY, dragY);

    return (
        <View style={styles.overlay} pointerEvents="box-none">
            <Animated.View
                {...panResponder.panHandlers}
                style={[
                    styles.cardWrap,
                    {
                        opacity: opacityAnim,
                        transform: [
                            { translateX: dragX },
                            { translateY: combinedTranslateY },
                            { scale: scaleAnim },
                            { rotate: reduceMotion ? '0deg' : rotation },
                        ],
                    },
                ]}
            >
                <GlassView
                    material="navigation"
                    variant={statusConfig.variant}
                    ambientLight
                    radius={22}
                    style={[
                        styles.banner,
                        !isGlass && { borderColor: `${statusColor}88` },
                    ]}
                >
                    <View style={styles.row}>
                        <View style={styles.dotOuter}>
                            <View style={[styles.dotHalo, { backgroundColor: `${statusColor}33` }]} />
                            <View style={[styles.dotCore, { backgroundColor: statusColor }]} />
                        </View>

                        <View style={styles.textBlock}>
                            <NeonText size={13} weight="bold" color={statusColor} numberOfLines={1}>
                                {statusConfig.title}
                            </NeonText>
                            <NeonText size={11} color={isGlass ? COLORS.textSecondary : '#B8C0D4'} numberOfLines={1} style={styles.subtitle}>
                                {statusConfig.subtitle}
                            </NeonText>
                        </View>

                        <View style={styles.actions}>
                            {status === 'lost' && (
                                <TactilePressable
                                    onPress={retryConnection}
                                    scaleTo={0.93}
                                    haptic="light"
                                    style={[styles.retryBtn, { borderColor: `${statusColor}77`, backgroundColor: `${statusColor}22` }]}
                                    accessibilityLabel="Retry connection"
                                >
                                    <NeonText size={11} weight="bold" color={COLORS.white}>
                                        Retry
                                    </NeonText>
                                </TactilePressable>
                            )}
                            <TactilePressable
                                onPress={() => runDismissAnimation('up', 0)}
                                scaleTo={0.88}
                                haptic="selection"
                                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                                style={styles.closeBtn}
                                accessibilityLabel="Dismiss connection banner"
                            >
                                <Ionicons
                                    name="chevron-up"
                                    size={18}
                                    color={isGlass ? COLORS.textSecondary : '#CBD5E1'}
                                />
                            </TactilePressable>
                        </View>
                    </View>

                    <View style={styles.grabHandle} pointerEvents="none" />
                </GlassView>
            </Animated.View>
        </View>
    );
};

const getStyles = (COLORS, isGlass, insets) => StyleSheet.create({
    overlay: {
        position: Platform.OS === 'web' ? 'fixed' : 'absolute',
        top: Math.max(12, insets.top + 8),
        left: 0,
        right: 0,
        zIndex: 9999,
        alignItems: 'center',
        paddingHorizontal: 16,
    },
    cardWrap: {
        width: '100%',
        maxWidth: 420,
        ...(Platform.OS === 'web' && {
            touchAction: 'none',
            userSelect: 'none',
            cursor: 'grab',
        }),
    },
    banner: {
        backgroundColor: isGlass ? 'rgba(13, 19, 36, 0.72)' : 'rgba(18, 20, 38, 0.96)',
        borderRadius: 22,
        borderWidth: isGlass ? 0 : 1.5,
        paddingTop: 12,
        paddingBottom: 7,
        paddingHorizontal: 14,
        ...(isGlass
            ? {}
            : {
                shadowColor: '#000',
                shadowOffset: { width: 0, height: 8 },
                shadowOpacity: 0.45,
                shadowRadius: 16,
                elevation: 10,
            }),
    },
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
    },
    dotOuter: {
        width: 20,
        height: 20,
        alignItems: 'center',
        justifyContent: 'center',
    },
    dotHalo: {
        position: 'absolute',
        width: 18,
        height: 18,
        borderRadius: 9,
    },
    dotCore: {
        width: 9,
        height: 9,
        borderRadius: 4.5,
    },
    textBlock: {
        flex: 1,
        minWidth: 0,
    },
    subtitle: {
        marginTop: 1,
    },
    actions: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    retryBtn: {
        paddingHorizontal: 11,
        paddingVertical: 6,
        borderRadius: 999,
        borderWidth: 1,
    },
    closeBtn: {
        width: 28,
        height: 28,
        borderRadius: 14,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: 'rgba(255, 255, 255, 0.08)',
    },
    grabHandle: {
        alignSelf: 'center',
        width: 34,
        height: 3.5,
        borderRadius: 2,
        backgroundColor: 'rgba(255, 255, 255, 0.24)',
        marginTop: 8,
    },
});

export default ConnectionStatusOverlay;
