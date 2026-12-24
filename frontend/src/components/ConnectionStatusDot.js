import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Platform, StyleSheet, View } from 'react-native';
import { useConnectionUI } from '../context/ConnectionUIContext';
import { useThemeVisuals } from '../context/ThemeContext';
import GlassView from './GlassView';
import { TactilePressable } from './MotionPrimitives';

const USE_NATIVE_DRIVER = Platform.OS !== 'web';

const STATUS_LABELS = {
    lost: 'Connection lost. Tap to view status and retry.',
    reconnecting: 'Reconnecting. Tap to view connection status.',
};

/**
 * ConnectionStatusDot — Subtle live warning indicator shown ONLY during connection issues.
 * - Connected: hidden completely (returns null)
 * - Connection Lost: crisp Red dot (#FF453A)
 * - Reconnecting: Amber dot (#FFB020) with calm subtle ring pulse (disabled under reduceMotion)
 *
 * Pass `compact` to render inline beside the Online Lobby flash icon without a bulky pill box.
 * Tapping toggles the expanded Liquid Glass connection status banner.
 */
const ConnectionStatusDot = ({ style, compact = false }) => {
    const {
        status,
        statusColor,
        isBannerVisible,
        expandBanner,
        dismissBanner,
    } = useConnectionUI();
    const { theme, reduceMotion } = useThemeVisuals();
    const isGlass = Boolean(theme?.isGlass);

    const pulseScale = useRef(new Animated.Value(1)).current;
    const pulseOpacity = useRef(new Animated.Value(0)).current;

    // Calm expanding ring pulse while reconnecting (disabled for reduceMotion)
    useEffect(() => {
        if (status !== 'reconnecting' || reduceMotion) {
            pulseScale.setValue(1);
            pulseOpacity.setValue(0);
            return undefined;
        }

        const loop = Animated.loop(
            Animated.sequence([
                Animated.parallel([
                    Animated.timing(pulseScale, {
                        toValue: 1.85,
                        duration: 1200,
                        easing: Easing.out(Easing.cubic),
                        useNativeDriver: USE_NATIVE_DRIVER,
                    }),
                    Animated.sequence([
                        Animated.timing(pulseOpacity, {
                            toValue: 0.6,
                            duration: 240,
                            useNativeDriver: USE_NATIVE_DRIVER,
                        }),
                        Animated.timing(pulseOpacity, {
                            toValue: 0,
                            duration: 960,
                            easing: Easing.out(Easing.quad),
                            useNativeDriver: USE_NATIVE_DRIVER,
                        }),
                    ]),
                ]),
                Animated.delay(400),
                Animated.parallel([
                    Animated.timing(pulseScale, {
                        toValue: 1,
                        duration: 0,
                        useNativeDriver: USE_NATIVE_DRIVER,
                    }),
                    Animated.timing(pulseOpacity, {
                        toValue: 0,
                        duration: 0,
                        useNativeDriver: USE_NATIVE_DRIVER,
                    }),
                ]),
            ])
        );
        loop.start();
        return () => loop.stop();
    }, [status, reduceMotion, pulseScale, pulseOpacity]);

    // Normal connectivity should be invisible.
    if (status === 'connected') {
        return null;
    }

    const handlePress = () => {
        if (isBannerVisible) {
            dismissBanner();
        } else {
            expandBanner();
        }
    };

    const dotContent = (
        <View style={compact ? styles.compactDotWrap : styles.dotWrap}>
            <Animated.View
                pointerEvents="none"
                style={[
                    styles.pulseRing,
                    compact && styles.compactPulseRing,
                    {
                        borderColor: statusColor,
                        opacity: pulseOpacity,
                        transform: [{ scale: pulseScale }],
                    },
                ]}
            />
            <View
                style={[
                    styles.coreDot,
                    compact && styles.compactCoreDot,
                    {
                        backgroundColor: statusColor,
                        shadowColor: statusColor,
                    },
                ]}
            />
        </View>
    );

    const a11yLabel = isBannerVisible
        ? 'Hide connection status banner'
        : (STATUS_LABELS[status] || STATUS_LABELS.reconnecting);

    if (compact) {
        return (
            <TactilePressable
                onPress={handlePress}
                scaleTo={0.86}
                haptic="selection"
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                accessibilityLabel={a11yLabel}
                style={[styles.compactTouchable, style]}
            >
                {dotContent}
            </TactilePressable>
        );
    }

    return (
        <TactilePressable
            onPress={handlePress}
            scaleTo={0.88}
            haptic="selection"
            glassHighlight={isGlass}
            highlightRadius={16}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            accessibilityLabel={a11yLabel}
            style={style}
        >
            {isGlass ? (
                <GlassView material="navigation" radius={16} style={styles.glassCircle}>
                    {dotContent}
                </GlassView>
            ) : (
                <View style={[styles.flatCircle, { borderColor: `${statusColor}66` }]}>
                    {dotContent}
                </View>
            )}
        </TactilePressable>
    );
};

const styles = StyleSheet.create({
    glassCircle: {
        width: 32,
        height: 32,
        borderRadius: 16,
        alignItems: 'center',
        justifyContent: 'center',
    },
    flatCircle: {
        width: 30,
        height: 30,
        borderRadius: 15,
        backgroundColor: 'rgba(10, 14, 28, 0.72)',
        borderWidth: 1,
        alignItems: 'center',
        justifyContent: 'center',
    },
    dotWrap: {
        width: 18,
        height: 18,
        alignItems: 'center',
        justifyContent: 'center',
    },
    compactTouchable: {
        width: 20,
        height: 20,
        alignItems: 'center',
        justifyContent: 'center',
    },
    compactDotWrap: {
        width: 20,
        height: 20,
        alignItems: 'center',
        justifyContent: 'center',
    },
    pulseRing: {
        position: 'absolute',
        width: 10,
        height: 10,
        borderRadius: 5,
        borderWidth: 1.5,
    },
    compactPulseRing: {
        width: 9,
        height: 9,
        borderRadius: 4.5,
    },
    coreDot: {
        width: 10,
        height: 10,
        borderRadius: 5,
        shadowOffset: { width: 0, height: 0 },
        shadowOpacity: 0.8,
        shadowRadius: 5,
    },
    compactCoreDot: {
        width: 9,
        height: 9,
        borderRadius: 4.5,
    },
});

export default ConnectionStatusDot;
