import React, { useEffect, useRef } from 'react';
import { View, StyleSheet, ImageBackground, Animated, Platform, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Defs, RadialGradient, Stop, Rect } from 'react-native-svg';
import { useThemeVisuals } from '../context/ThemeContext';

const parseRgba = (color) => {
    const match = typeof color === 'string' && color.match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)/i);
    if (!match) return { rgb: color || '#38BDF8', alpha: 0.25 };
    return {
        rgb: `rgb(${match[1]}, ${match[2]}, ${match[3]})`,
        alpha: match[4] !== undefined ? parseFloat(match[4]) : 1,
    };
};

const LiquidGlassBackdrop = ({ theme, reduceMotion, reduceTransparency }) => {
    const { width: screenWidth, height: screenHeight } = useWindowDimensions();
    const anim1 = useRef(new Animated.Value(0)).current;
    const anim2 = useRef(new Animated.Value(0)).current;
    const anim3 = useRef(new Animated.Value(0)).current;

    useEffect(() => {
        if (reduceMotion) {
            anim1.setValue(0.35);
            anim2.setValue(0.35);
            anim3.setValue(0.35);
            return undefined;
        }

        const createAnimation = (animValue, duration) =>
            Animated.loop(
                Animated.sequence([
                    Animated.timing(animValue, {
                        toValue: 1,
                        duration,
                        useNativeDriver: Platform.OS !== 'web',
                    }),
                    Animated.timing(animValue, {
                        toValue: 0,
                        duration,
                        useNativeDriver: Platform.OS !== 'web',
                    }),
                ])
            );

        const a1 = createAnimation(anim1, 16000);
        const a2 = createAnimation(anim2, 20000);
        const a3 = createAnimation(anim3, 24000);

        a1.start();
        a2.start();
        a3.start();

        return () => {
            a1.stop();
            a2.stop();
            a3.stop();
        };
    }, [reduceMotion, anim1, anim2, anim3]);

    const getTransform = (anim, outputX, outputY, scaleRange = [1, 1.08]) => ({
        transform: [
            { translateX: anim.interpolate({ inputRange: [0, 1], outputRange: outputX }) },
            { translateY: anim.interpolate({ inputRange: [0, 1], outputRange: outputY }) },
            { scale: anim.interpolate({ inputRange: [0, 1], outputRange: scaleRange }) },
        ],
    });

    const backdropStops = theme.colors.backdropGradient || ['#060914', '#0B1328', '#111630', '#070B16'];
    const [poolA, poolB, poolC] = theme.colors.auroraColors || [
        'rgba(56, 189, 248, 0.28)',
        'rgba(167, 139, 250, 0.24)',
        'rgba(255, 77, 121, 0.16)',
    ];
    const poolMultiplier = reduceTransparency ? 0.55 : 1;
    const maxDim = Math.max(screenWidth, 360);

    const renderGlowPool = (id, color, anim, tx, ty, scaleRange, boxStyle) => {
        if (Platform.OS === 'web') {
            return (
                <Animated.View
                    style={[
                        styles.blob,
                        !reduceMotion && getTransform(anim, tx, ty, scaleRange),
                        boxStyle,
                        {
                            backgroundImage: `radial-gradient(circle at 50% 50%, ${color} 0%, transparent 70%)`,
                        },
                    ]}
                />
            );
        }
        const { rgb, alpha } = parseRgba(color);
        return (
            <Animated.View
                style={[
                    styles.blob,
                    !reduceMotion && getTransform(anim, tx, ty, scaleRange),
                    boxStyle,
                ]}
                pointerEvents="none"
            >
                <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
                    <Defs>
                        <RadialGradient id={id} cx="50%" cy="50%" rx="50%" ry="50%" fx="50%" fy="50%">
                            <Stop offset="0%" stopColor={rgb} stopOpacity={alpha} />
                            <Stop offset="42%" stopColor={rgb} stopOpacity={alpha * 0.4} />
                            <Stop offset="70%" stopColor={rgb} stopOpacity={0} />
                        </RadialGradient>
                    </Defs>
                    <Rect x="0" y="0" width="100" height="100" fill={`url(#${id})`} />
                </Svg>
            </Animated.View>
        );
    };

    return (
        <View style={styles.container} pointerEvents="none">
            <LinearGradient
                colors={backdropStops}
                locations={[0, 0.35, 0.72, 1]}
                start={{ x: 0.1, y: 0 }}
                end={{ x: 0.9, y: 1 }}
                style={StyleSheet.absoluteFill}
            />

            {/* Soft luminous cyan pool (top-right) for natural optical refraction */}
            {renderGlowPool('lgPoolA', poolA, anim1, [-18, 18], [-14, 14], [1, 1.1], {
                top: -screenHeight * 0.2,
                right: -maxDim * 0.22,
                width: maxDim * 1.15,
                height: maxDim * 1.15,
                opacity: 0.9 * poolMultiplier,
            })}

            {/* Soft iris-violet depth pool (bottom-left) */}
            {renderGlowPool('lgPoolB', poolB, anim2, [16, -16], [16, -16], [1.06, 0.96], {
                bottom: -screenHeight * 0.24,
                left: -maxDim * 0.28,
                width: maxDim * 1.25,
                height: maxDim * 1.25,
                opacity: 0.85 * poolMultiplier,
            })}

            {/* Subtle warm rose horizon glow (center-right) */}
            {renderGlowPool('lgPoolC', poolC, anim3, [-14, 14], [18, -18], [0.98, 1.08], {
                top: screenHeight * 0.24,
                left: screenWidth * 0.12,
                width: maxDim * 0.9,
                height: maxDim * 0.9,
                opacity: 0.75 * poolMultiplier,
            })}
        </View>
    );
};

const ThemeBackground = () => {
    const { theme, reduceMotion, reduceTransparency } = useThemeVisuals();

    // Liquid-glass: calm, luminous dark atmospheric backdrop designed for clean glass refraction
    if (theme.isGlass) {
        return (
            <LiquidGlassBackdrop
                theme={theme}
                reduceMotion={reduceMotion}
                reduceTransparency={reduceTransparency}
            />
        );
    }

    return (
        <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
            {theme.backgroundImage ? (
                <ImageBackground
                    source={theme.backgroundImage}
                    style={styles.image}
                    resizeMode="repeat"
                    imageStyle={{ opacity: 0.3 }}
                />
            ) : null}
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        zIndex: -1,
        overflow: 'hidden',
    },
    image: {
        flex: 1,
        width: '100%',
        height: '100%',
    },
    blob: {
        position: 'absolute',
        borderRadius: 9999,
        overflow: 'hidden',
    },
});

export default ThemeBackground;
