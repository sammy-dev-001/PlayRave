import React, { useEffect, useRef } from 'react';
import { Animated, Easing, View, StyleSheet, Platform } from 'react-native';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { useThemeVisuals } from '../context/ThemeContext';
import { THEME_PRESETS } from '../constants/themes';

const GLASS_FALLBACK_MATERIALS = THEME_PRESETS['liquid-glass'].materials;

const getVariantTint = (variant, customTintColor, spec) => {
    if (customTintColor) return customTintColor;
    switch (variant) {
        case 'primary':
            return spec.tintedFill || 'rgba(56, 189, 248, 0.18)';
        case 'tinted':
            return spec.tintedFill || 'rgba(56, 189, 248, 0.16)';
        case 'danger':
            return 'rgba(255, 77, 121, 0.16)';
        case 'success':
            return 'rgba(52, 211, 153, 0.16)';
        case 'clear':
            return 'rgba(13, 19, 36, 0.36)';
        default:
            return null;
    }
};

const getVariantBorderAccent = (variant, spec) => {
    switch (variant) {
        case 'primary':
            return 'rgba(56, 189, 248, 0.45)';
        case 'danger':
            return 'rgba(255, 77, 121, 0.45)';
        case 'success':
            return 'rgba(52, 211, 153, 0.45)';
        default:
            return spec.topRimColor;
    }
};

/**
 * GlassView — Apple WWDC25-inspired two-layer dark optical Liquid Glass surface.
 *
 * material:
 *   - 'navigation' : floating toolbars, header pills, back/mute/chat FAB (live blur)
 *   - 'control'    : interactive action pills & search/filter controls
 *   - 'content'    : scrolling cards & panels (zero-blur smoked glass on Android for 60fps)
 *   - 'sheet'      : modals, drawers, and elevated popovers (live blur)
 *
 * variant:
 *   - 'default' | 'primary' | 'danger' | 'success' | 'clear' | 'tinted'
 */
const GlassView = ({
    style,
    children,
    material = 'content',
    variant = 'default',
    intensity,
    tint,
    tintColor,
    radius: radiusProp,
    forceGlass = false,
    ambientLight = false,
    pressed = false,
    ...rest
}) => {
    const { theme, reduceTransparency, reduceMotion } = useThemeVisuals();
    const isGlass = Boolean(theme?.isGlass || forceGlass);
    const shouldAnimateAmbient = isGlass && ambientLight && !reduceTransparency && !reduceMotion;
    const ambientAnim = useRef(new Animated.Value(0)).current;

    useEffect(() => {
        if (!shouldAnimateAmbient) {
            ambientAnim.setValue(0);
            return undefined;
        }

        const loop = Animated.loop(
            Animated.sequence([
                Animated.timing(ambientAnim, {
                    toValue: 1,
                    duration: 3800,
                    easing: Easing.inOut(Easing.sin),
                    useNativeDriver: Platform.OS !== 'web',
                }),
                Animated.delay(3600),
                Animated.timing(ambientAnim, {
                    toValue: 0,
                    duration: 0,
                    useNativeDriver: Platform.OS !== 'web',
                }),
            ])
        );
        loop.start();
        return () => loop.stop();
    }, [shouldAnimateAmbient, ambientAnim]);

    if (!isGlass) {
        return (
            <View style={style} {...rest}>
                {children}
            </View>
        );
    }

    const materials = theme?.materials || GLASS_FALLBACK_MATERIALS;
    const spec = materials[material] || materials.content;
    const reducedSpec = materials.reducedTransparency || GLASS_FALLBACK_MATERIALS.reducedTransparency;

    const flatStyle = StyleSheet.flatten(style) || {};
    const radius = radiusProp !== undefined
        ? radiusProp
        : (flatStyle.borderRadius !== undefined ? flatStyle.borderRadius : 18);

    // Accessibility: Reduce Transparency swaps translucent layers for solid high-contrast surfaces
    if (reduceTransparency) {
        const opaqueBg = material === 'sheet'
            ? reducedSpec.elevatedFill
            : (material === 'control' || material === 'navigation')
                ? reducedSpec.controlFill
                : reducedSpec.fill;

        return (
            <View
                style={[
                    styles.wrapper,
                    { borderRadius: radius },
                    style,
                    {
                        backgroundColor: opaqueBg,
                        borderWidth: 1,
                        borderColor: getVariantBorderAccent(variant, reducedSpec) || reducedSpec.borderColor,
                        elevation: Platform.OS === 'android' ? 0 : flatStyle.elevation,
                    },
                ]}
                {...rest}
            >
                {children}
            </View>
        );
    }

    const glassTint = tint ?? theme?.glassTint ?? 'dark';
    const platformBlur = Platform.select({
        ios: spec.blurIntensity?.ios ?? 32,
        android: spec.blurIntensity?.android ?? 0,
        web: spec.blurIntensity?.web ?? 18,
        default: 24,
    });
    const blurAmount = intensity !== undefined ? intensity : platformBlur;
    const shouldRenderNativeBlur =
        blurAmount > 0 &&
        (Platform.OS === 'ios' || (Platform.OS === 'android' && spec.liveBlurOnAndroid));

    const baseFill = variant === 'clear' ? 'rgba(13, 19, 36, 0.36)' : spec.fill;
    const variantTint = getVariantTint(variant, tintColor, spec);
    const baseTopRimColor = getVariantBorderAccent(variant, spec);
    const topRimColor = pressed ? 'rgba(255, 255, 255, 0.44)' : baseTopRimColor;

    const platformShadow = Platform.select({
        ios: material === 'navigation' || material === 'sheet'
            ? {
                shadowColor: '#000',
                shadowOffset: { width: 0, height: 10 },
                shadowOpacity: 0.32,
                shadowRadius: 22,
            }
            : {
                shadowColor: '#000',
                shadowOffset: { width: 0, height: 4 },
                shadowOpacity: 0.18,
                shadowRadius: 12,
            },
        // Never use Android elevation on translucent glass — it leaks muddy gray shadows through the panel
        android: { elevation: 0, shadowOpacity: 0 },
        web: material === 'navigation' || material === 'sheet'
            ? { boxShadow: '0 12px 34px rgba(0, 0, 0, 0.38)' }
            : { boxShadow: '0 6px 20px rgba(0, 0, 0, 0.24)' },
    });

    const androidUniformBorderColor = pressed
        ? 'rgba(255, 255, 255, 0.34)'
        : (variant === 'primary' || variant === 'danger' || variant === 'success')
            ? baseTopRimColor
            : spec.borderColor;

    const ambientTranslateX = ambientAnim.interpolate({
        inputRange: [0, 1],
        outputRange: [-220, 480],
    });

    return (
        <View
            style={[
                styles.wrapper,
                { borderRadius: radius },
                style,
                platformShadow,
                styles.glassReset,
                // On Android Fabric, per-side RGBA border colors with borderRadius break rounded
                // outlines; use a single uniform perimeter border so curves render crisply.
                Platform.OS === 'android' && {
                    borderWidth: 1,
                    borderColor: androidUniformBorderColor,
                },
                Platform.OS === 'web' && blurAmount > 0 && {
                    backdropFilter: `blur(${blurAmount}px) saturate(175%)`,
                    WebkitBackdropFilter: `blur(${blurAmount}px) saturate(175%)`,
                },
            ]}
            {...rest}
        >
            {/* ① Hardware/Native Blur Layer (iOS everywhere; Android only on floating nav/sheets for 60fps scroll) */}
            {shouldRenderNativeBlur && (
                <BlurView
                    intensity={blurAmount}
                    tint={glassTint}
                    experimentalBlurMethod="dimezisBlurView"
                    style={[StyleSheet.absoluteFill, { borderRadius: radius }]}
                    pointerEvents="none"
                />
            )}

            {/* ② Smoked dark optical base fill */}
            <View
                style={[StyleSheet.absoluteFill, { backgroundColor: baseFill, borderRadius: radius }]}
                pointerEvents="none"
            />

            {/* ③ Semantic tint wash (only when primary/danger/success/tinted/tintColor is specified) */}
            {variantTint && variant !== 'clear' && (
                <View
                    style={[StyleSheet.absoluteFill, { backgroundColor: variantTint, borderRadius: radius }]}
                    pointerEvents="none"
                />
            )}

            {/* ④ Soft optical refraction sheen (curved light falloff, never a harsh white bar) */}
            <LinearGradient
                colors={spec.sheenColors}
                locations={[0, 0.42, 1]}
                start={{ x: 0, y: 0 }}
                end={{ x: 0.85, y: 1 }}
                style={[StyleSheet.absoluteFill, { borderRadius: radius }]}
                pointerEvents="none"
            />

            {/* ④b Subtle ambient diagonal reflection drift (opt-in on hero cards & sheets) */}
            {shouldAnimateAmbient && (
                <Animated.View
                    pointerEvents="none"
                    style={[
                        styles.ambientSweep,
                        {
                            borderRadius: radius,
                            transform: [{ translateX: ambientTranslateX }, { skewX: '-18deg' }],
                        },
                    ]}
                >
                    <LinearGradient
                        colors={[
                            'rgba(255, 255, 255, 0)',
                            'rgba(255, 255, 255, 0.08)',
                            'rgba(255, 255, 255, 0)',
                        ]}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 0 }}
                        style={StyleSheet.absoluteFill}
                    />
                </Animated.View>
            )}

            {/* ④c Interactive press specular wash */}
            {pressed && (
                <View
                    style={[
                        StyleSheet.absoluteFill,
                        {
                            borderRadius: radius,
                            backgroundColor: 'rgba(255, 255, 255, 0.07)',
                        },
                    ]}
                    pointerEvents="none"
                />
            )}

            {/* ⑤ Curved hairline specular rim tracing the rounded corner perimeter (iOS & Web) */}
            {Platform.OS !== 'android' && (
                <View
                    style={[
                        styles.specularRim,
                        {
                            borderRadius: radius,
                            borderTopColor: topRimColor,
                            borderLeftColor: spec.borderColor,
                            borderRightColor: spec.bottomRimColor,
                            borderBottomColor: spec.bottomRimColor,
                        },
                    ]}
                    pointerEvents="none"
                />
            )}

            {/* ⑥ Children sit directly in normal layout flow above all non-interactive glass layers */}
            {children}
        </View>
    );
};

const styles = StyleSheet.create({
    wrapper: {
        overflow: 'hidden',
        borderRadius: 18,
    },
    glassReset: {
        backgroundColor: 'transparent',
        borderWidth: 0,
    },
    specularRim: {
        ...StyleSheet.absoluteFillObject,
        borderWidth: 1,
    },
    ambientSweep: {
        position: 'absolute',
        top: -20,
        bottom: -20,
        left: 0,
        width: 140,
    },
});

export default GlassView;
