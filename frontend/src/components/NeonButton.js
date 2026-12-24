import React, { useRef, useState, useMemo, memo } from 'react';
import {
    ActivityIndicator,
    TouchableOpacity, StyleSheet, View, Animated,
    Platform
} from 'react-native';
import { useThemeVisuals } from '../context/ThemeContext';
import { SHADOWS } from '../constants/themes';

import NeonText from './NeonText';
import GlassView from './GlassView';
import HapticService from '../services/HapticService';
import SoundService from '../services/SoundService';
import { responsive, TOUCH_TARGET_SIZE } from '../utils/responsive';

const NeonButton = ({
    title,
    onPress,
    variant = 'primary',
    style,
    disabled = false,
    haptic = true,
    size = 'medium', // 'small', 'medium', 'large'
    icon = null,
    loading = false,
    sound = true, // New prop to control sound
}) => {
    const { theme, COLORS, reduceMotion } = useThemeVisuals();
    const styles = useMemo(() => getStyles(COLORS), [COLORS]);
    const isPrimary = variant === 'primary';
    const isSuccess = variant === 'success';
    const isDanger = variant === 'danger';
    const isGlass = Boolean(theme?.isGlass);

    // Determine colors and glow based on variant
    let borderColor;
    let glowStyle;
    let glassVariant = 'default';

    if (isGlass) {
        if (isPrimary) {
            glassVariant = 'primary';
        } else if (isSuccess) {
            glassVariant = 'success';
        } else if (isDanger) {
            glassVariant = 'danger';
        }
    } else {
        if (isPrimary) {
            borderColor = COLORS.neonCyan;
            glowStyle = SHADOWS.neonGlow;
        } else if (isSuccess) {
            borderColor = COLORS.success || '#4CAF50';
            glowStyle = {
                shadowColor: COLORS.success || '#4CAF50',
                shadowOffset: { width: 0, height: 0 },
                shadowOpacity: 0.8,
                shadowRadius: 10,
                elevation: 5,
            };
        } else if (isDanger) {
            borderColor = COLORS.error || '#FF5252';
            glowStyle = {
                shadowColor: COLORS.error || '#FF5252',
                shadowOffset: { width: 0, height: 0 },
                shadowOpacity: 0.8,
                shadowRadius: 10,
                elevation: 5,
            };
        } else {
            borderColor = COLORS.hotPink;
            glowStyle = SHADOWS.purpleGlow;
        }
    }

    // Animation refs
    const scaleAnim = useRef(new Animated.Value(1)).current;
    const [pressed, setPressed] = useState(false);
    const useNative = Platform.OS !== 'web';

    // Responsive size configurations with minimum touch targets
    const sizeConfig = {
        small: {
            paddingVertical: Math.max(responsive(6, 8, 10), (TOUCH_TARGET_SIZE - 14) / 2),
            paddingHorizontal: responsive(12, 16, 20),
            fontSize: responsive(12, 14, 16)
        },
        medium: {
            paddingVertical: Math.max(responsive(10, 12, 14), (TOUCH_TARGET_SIZE - 18) / 2),
            paddingHorizontal: responsive(20, 24, 28),
            fontSize: responsive(16, 18, 20)
        },
        large: {
            paddingVertical: Math.max(responsive(14, 16, 18), (TOUCH_TARGET_SIZE - 20) / 2),
            paddingHorizontal: responsive(28, 32, 40),
            fontSize: responsive(18, 20, 24)
        },
    };
    const currentSize = sizeConfig[size] || sizeConfig.medium;

    const handlePressIn = () => {
        if (disabled || loading) return;
        setPressed(true);
        if (reduceMotion) return;
        Animated.spring(scaleAnim, {
            toValue: 0.96,
            useNativeDriver: useNative,
            friction: 8,
        }).start();
    };

    const handlePressOut = () => {
        setPressed(false);
        if (reduceMotion) return;
        Animated.spring(scaleAnim, {
            toValue: 1,
            useNativeDriver: useNative,
            friction: 5,
            tension: 100,
        }).start();
    };

    const handlePress = () => {
        if (disabled || loading) return;
        // Play sound effect
        if (sound) {
            SoundService.playButtonClick();
        }

        // Trigger haptic feedback
        if (haptic) {
            HapticService.buttonTap();
        }
        if (onPress) {
            onPress();
        }
    };

    const labelColor = isGlass ? COLORS.textPrimary : borderColor;

    return (
        <TouchableOpacity
            onPress={handlePress}
            onPressIn={handlePressIn}
            onPressOut={handlePressOut}
            activeOpacity={reduceMotion ? 0.85 : 1}
            style={[styles.container, style]}
            disabled={disabled || loading}
        >
            <Animated.View style={!reduceMotion && { transform: [{ scale: scaleAnim }] }}>
                <GlassView
                    material="control"
                    variant={glassVariant}
                    radius={isGlass ? 999 : 12}
                    pressed={pressed && isGlass && !disabled && !loading}
                    style={[
                        isGlass ? styles.glassButton : styles.button,
                        !isGlass && { borderColor },
                        {
                            paddingVertical: currentSize.paddingVertical,
                            paddingHorizontal: currentSize.paddingHorizontal,
                        },
                        !isGlass && glowStyle,
                        disabled && styles.disabled
                    ]}
                >
                    {loading ? (
                        <View style={styles.loader}>
                            <ActivityIndicator size="small" color={labelColor} />
                        </View>
                    ) : (
                        <View style={styles.content}>
                            {icon && <NeonText size={currentSize.fontSize} style={styles.icon}>{icon}</NeonText>}
                            <NeonText
                                weight="bold"
                                variant="arcade"
                                size={currentSize.fontSize}
                                color={labelColor}
                                glow={!isGlass}
                            >
                                {title.toUpperCase()}
                            </NeonText>
                        </View>
                    )}
                </GlassView>
            </Animated.View>
        </TouchableOpacity>
    );
};

const getStyles = (COLORS) => StyleSheet.create({
    container: {
        marginVertical: 10,
    },
    button: {
        backgroundColor: COLORS.overlayDark,
        borderWidth: 2,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
        ...SHADOWS.neonGlow,
    },
    glassButton: {
        borderRadius: 999,
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
    },
    content: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
    },
    icon: {
        marginRight: 8,
    },
    loader: {
        width: 24,
        height: 24,
        alignItems: 'center',
        justifyContent: 'center',
    },
    disabled: {
        opacity: 0.35,
    }
});

export default memo(NeonButton);
