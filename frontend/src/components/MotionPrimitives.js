import React, { useEffect, useRef, useState } from 'react';
import {
    Animated,
    Easing,
    Modal,
    Platform,
    Pressable,
    StyleSheet,
    TouchableWithoutFeedback,
    View,
} from 'react-native';
import { useThemeVisuals } from '../context/ThemeContext';
import GlassView from './GlassView';
import NeonText from './NeonText';
import HapticService from '../services/HapticService';
import SoundService from '../services/SoundService';

const USE_NATIVE_DRIVER = Platform.OS !== 'web';

const triggerHaptic = (haptic) => {
    if (!haptic) return;
    if (haptic === 'selection') {
        HapticService.selection();
    } else if (haptic === 'medium') {
        HapticService.impact('medium');
    } else {
        HapticService.buttonTap();
    }
};

/**
 * TactilePressable — Smooth spring-scaled interactive surface with optional
 * Liquid Glass specular highlight wash, haptics, sound, and accessible disabled state.
 */
export const TactilePressable = ({
    onPress,
    disabled = false,
    scaleTo = 0.968,
    haptic = 'light',
    sound = false,
    glassHighlight = false,
    highlightRadius = 16,
    style,
    contentStyle,
    hitSlop,
    accessibilityRole = 'button',
    accessibilityLabel,
    children,
    ...rest
}) => {
    const { theme, reduceMotion, reduceTransparency } = useThemeVisuals();
    const isGlass = Boolean(theme?.isGlass);
    const scaleAnim = useRef(new Animated.Value(1)).current;
    const highlightAnim = useRef(new Animated.Value(0)).current;

    const handlePressIn = () => {
        if (disabled) return;
        if (!reduceMotion) {
            Animated.spring(scaleAnim, {
                toValue: scaleTo,
                speed: 36,
                bounciness: 4,
                useNativeDriver: USE_NATIVE_DRIVER,
            }).start();
        }
        if (glassHighlight && isGlass && !reduceTransparency) {
            Animated.timing(highlightAnim, {
                toValue: 1,
                duration: 90,
                useNativeDriver: USE_NATIVE_DRIVER,
            }).start();
        }
    };

    const handlePressOut = () => {
        if (!reduceMotion) {
            Animated.spring(scaleAnim, {
                toValue: 1,
                speed: 28,
                bounciness: 6,
                useNativeDriver: USE_NATIVE_DRIVER,
            }).start();
        }
        if (glassHighlight && isGlass && !reduceTransparency) {
            Animated.timing(highlightAnim, {
                toValue: 0,
                duration: 180,
                easing: Easing.out(Easing.quad),
                useNativeDriver: USE_NATIVE_DRIVER,
            }).start();
        }
    };

    const handlePress = (e) => {
        if (disabled) return;
        if (sound) SoundService.playButtonClick();
        if (haptic) triggerHaptic(haptic);
        if (onPress) onPress(e);
    };

    return (
        <Pressable
            onPress={handlePress}
            onPressIn={handlePressIn}
            onPressOut={handlePressOut}
            disabled={disabled}
            hitSlop={hitSlop}
            accessibilityRole={accessibilityRole}
            accessibilityLabel={accessibilityLabel}
            accessibilityState={{ disabled: Boolean(disabled) }}
            style={({ pressed }) => [
                style,
                disabled && styles.disabled,
                reduceMotion && pressed && !disabled && styles.reducedMotionPressed,
            ]}
            {...rest}
        >
            <Animated.View
                style={[
                    contentStyle,
                    !reduceMotion && { transform: [{ scale: scaleAnim }] },
                ]}
            >
                {children}
                {glassHighlight && isGlass && !reduceTransparency ? (
                    <Animated.View
                        pointerEvents="none"
                        style={[
                            StyleSheet.absoluteFill,
                            {
                                borderRadius: highlightRadius,
                                backgroundColor: 'rgba(255, 255, 255, 0.14)',
                                opacity: highlightAnim,
                            },
                        ]}
                    />
                ) : null}
            </Animated.View>
        </Pressable>
    );
};

/**
 * AnimatedEntrance — Progressive fade + subtle lift entrance that respects reduceMotion.
 */
export const AnimatedEntrance = ({
    children,
    delay = 0,
    duration = 240,
    distance = 10,
    style,
}) => {
    const { reduceMotion } = useThemeVisuals();
    const opacity = useRef(new Animated.Value(reduceMotion ? 1 : 0)).current;
    const translateY = useRef(new Animated.Value(reduceMotion ? 0 : distance)).current;

    useEffect(() => {
        if (reduceMotion) {
            opacity.setValue(1);
            translateY.setValue(0);
            return undefined;
        }

        const anim = Animated.parallel([
            Animated.timing(opacity, {
                toValue: 1,
                duration,
                delay,
                easing: Easing.out(Easing.cubic),
                useNativeDriver: USE_NATIVE_DRIVER,
            }),
            Animated.timing(translateY, {
                toValue: 0,
                duration,
                delay,
                easing: Easing.out(Easing.cubic),
                useNativeDriver: USE_NATIVE_DRIVER,
            }),
        ]);
        anim.start();

        return () => anim.stop();
    }, [reduceMotion, delay, duration, opacity, translateY]);

    if (reduceMotion) {
        return <View style={style}>{children}</View>;
    }

    return (
        <Animated.View
            style={[
                style,
                {
                    opacity,
                    transform: [{ translateY }],
                },
            ]}
        >
            {children}
        </Animated.View>
    );
};

/**
 * AnimatedNumber — NeonText wrapper with a subtle spring scale pulse when its numeric value changes.
 */
export const AnimatedNumber = ({ value, children, style, ...textProps }) => {
    const { reduceMotion } = useThemeVisuals();
    const scaleAnim = useRef(new Animated.Value(1)).current;
    const prevValueRef = useRef(value);

    useEffect(() => {
        if (prevValueRef.current === value) return;
        prevValueRef.current = value;

        if (reduceMotion) return;

        scaleAnim.setValue(1);
        Animated.sequence([
            Animated.spring(scaleAnim, {
                toValue: 1.12,
                speed: 45,
                bounciness: 6,
                useNativeDriver: USE_NATIVE_DRIVER,
            }),
            Animated.spring(scaleAnim, {
                toValue: 1,
                speed: 30,
                bounciness: 5,
                useNativeDriver: USE_NATIVE_DRIVER,
            }),
        ]).start();
    }, [value, reduceMotion, scaleAnim]);

    return (
        <Animated.View style={!reduceMotion && { transform: [{ scale: scaleAnim }] }}>
            <NeonText style={style} {...textProps}>
                {children !== undefined ? children : value}
            </NeonText>
        </Animated.View>
    );
};

/**
 * GlassSheetModal — Smooth frosted-backdrop modal/sheet with spring entrance and exit.
 */
export const GlassSheetModal = ({
    visible,
    onClose,
    radius = 24,
    variant = 'default',
    ambientLight = true,
    backdropColor,
    cardStyle,
    children,
}) => {
    const { theme, reduceMotion } = useThemeVisuals();
    const isGlass = Boolean(theme?.isGlass);
    const [rendered, setRendered] = useState(Boolean(visible));

    const backdropOpacity = useRef(new Animated.Value(0)).current;
    const translateY = useRef(new Animated.Value(28)).current;
    const scale = useRef(new Animated.Value(0.96)).current;

    useEffect(() => {
        if (visible) {
            setRendered(true);
            if (reduceMotion) {
                backdropOpacity.setValue(1);
                translateY.setValue(0);
                scale.setValue(1);
                return undefined;
            }
            backdropOpacity.setValue(0);
            translateY.setValue(28);
            scale.setValue(0.96);

            const enter = Animated.parallel([
                Animated.timing(backdropOpacity, {
                    toValue: 1,
                    duration: 210,
                    easing: Easing.out(Easing.cubic),
                    useNativeDriver: USE_NATIVE_DRIVER,
                }),
                Animated.spring(translateY, {
                    toValue: 0,
                    friction: 8,
                    tension: 70,
                    useNativeDriver: USE_NATIVE_DRIVER,
                }),
                Animated.spring(scale, {
                    toValue: 1,
                    friction: 8,
                    tension: 70,
                    useNativeDriver: USE_NATIVE_DRIVER,
                }),
            ]);
            enter.start();
            return () => enter.stop();
        }

        if (!rendered) return undefined;

        if (reduceMotion) {
            setRendered(false);
            return undefined;
        }

        const exit = Animated.parallel([
            Animated.timing(backdropOpacity, {
                toValue: 0,
                duration: 160,
                easing: Easing.in(Easing.cubic),
                useNativeDriver: USE_NATIVE_DRIVER,
            }),
            Animated.timing(translateY, {
                toValue: 18,
                duration: 160,
                easing: Easing.in(Easing.cubic),
                useNativeDriver: USE_NATIVE_DRIVER,
            }),
            Animated.timing(scale, {
                toValue: 0.96,
                duration: 160,
                easing: Easing.in(Easing.cubic),
                useNativeDriver: USE_NATIVE_DRIVER,
            }),
        ]);
        exit.start(({ finished }) => {
            if (finished) setRendered(false);
        });
        return () => exit.stop();
    }, [visible, rendered, reduceMotion, backdropOpacity, translateY, scale]);

    if (!rendered) return null;

    const resolvedBackdrop = backdropColor || (isGlass ? 'rgba(4, 8, 18, 0.62)' : 'rgba(0, 0, 0, 0.84)');

    return (
        <Modal
            visible={rendered}
            transparent
            animationType="none"
            onRequestClose={onClose}
            statusBarTranslucent
        >
            <TouchableWithoutFeedback onPress={onClose}>
                <Animated.View
                    style={[
                        styles.backdrop,
                        { backgroundColor: resolvedBackdrop, opacity: backdropOpacity },
                    ]}
                >
                    <TouchableWithoutFeedback>
                        <Animated.View
                            style={[
                                styles.sheetWrap,
                                {
                                    transform: [{ translateY }, { scale }],
                                },
                            ]}
                        >
                            <GlassView
                                material="sheet"
                                variant={variant}
                                ambientLight={ambientLight}
                                radius={radius}
                                style={cardStyle}
                            >
                                {children}
                            </GlassView>
                        </Animated.View>
                    </TouchableWithoutFeedback>
                </Animated.View>
            </TouchableWithoutFeedback>
        </Modal>
    );
};

const styles = StyleSheet.create({
    disabled: {
        opacity: 0.42,
    },
    reducedMotionPressed: {
        opacity: 0.82,
    },
    backdrop: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        padding: 20,
    },
    sheetWrap: {
        width: '100%',
        alignItems: 'center',
    },
});
