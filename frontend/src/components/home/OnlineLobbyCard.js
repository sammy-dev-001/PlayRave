import React, { useRef, useState, useMemo, memo } from 'react';
import {
    View, StyleSheet, TouchableOpacity, Animated,
    Platform
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import NeonText from '../NeonText';
import { useThemeVisuals } from '../../context/ThemeContext';
import HapticService from '../../services/HapticService';
import SoundService from '../../services/SoundService';
import GlassView from '../GlassView';
import ConnectionStatusDot from '../ConnectionStatusDot';

const GradientButton = ({ title, subtitle, onPress, disabled }) => {
    const { COLORS, theme, reduceMotion } = useThemeVisuals();
    const isGlass = Boolean(theme?.isGlass);
    const styles = useMemo(() => getStyles(COLORS, isGlass), [COLORS, isGlass]);
    const scaleAnim = useRef(new Animated.Value(1)).current;

    const handlePressIn = () => {
        if (disabled || reduceMotion) return;
        Animated.spring(scaleAnim, {
            toValue: 0.97,
            useNativeDriver: Platform.OS !== 'web',
            friction: 8,
        }).start();
    };

    const handlePressOut = () => {
        if (reduceMotion) return;
        Animated.spring(scaleAnim, {
            toValue: 1,
            useNativeDriver: Platform.OS !== 'web',
            friction: 5,
            tension: 100,
        }).start();
    };

    const handlePress = () => {
        if (disabled) return;
        SoundService.playButtonClick();
        HapticService.buttonTap();
        if (onPress) onPress();
    };

    return (
        <TouchableOpacity
            onPress={handlePress}
            onPressIn={handlePressIn}
            onPressOut={handlePressOut}
            activeOpacity={reduceMotion ? 0.85 : 1}
            disabled={disabled}
            accessibilityRole="button"
            accessibilityState={{ disabled: Boolean(disabled) }}
            style={disabled && styles.btnDisabled}
        >
            <Animated.View style={[styles.gradientBtnOuter, !reduceMotion && { transform: [{ scale: scaleAnim }] }, isGlass && { elevation: 0, shadowOpacity: 0 }]}>
                <LinearGradient
                    colors={
                        isGlass
                            ? ['rgba(56, 189, 248, 0.92)', 'rgba(14, 165, 233, 0.88)', 'rgba(99, 102, 241, 0.86)']
                            : ['#00D4AA', '#00B4D8', '#0096C7']
                    }
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={styles.gradientBtn}
                >
                    <NeonText size={18} weight="bold" color={isGlass ? '#FFFFFF' : COLORS.white}>
                        {title}
                    </NeonText>
                    <NeonText size={11} color={isGlass ? 'rgba(248, 250, 252, 0.88)' : 'rgba(255,255,255,0.7)'} style={styles.btnSubtitle}>
                        {subtitle}
                    </NeonText>
                </LinearGradient>
            </Animated.View>
        </TouchableOpacity>
    );
};

const OutlineButton = ({ title, subtitle, onPress, disabled }) => {
    const { COLORS, theme, reduceMotion } = useThemeVisuals();
    const isGlass = Boolean(theme?.isGlass);
    const isLight = theme?.id === 'cyber';
    const styles = useMemo(() => getStyles(COLORS, isGlass, isLight), [COLORS, isGlass, isLight]);
    const scaleAnim = useRef(new Animated.Value(1)).current;
    const [pressed, setPressed] = useState(false);

    const handlePressIn = () => {
        if (disabled) return;
        setPressed(true);
        if (reduceMotion) return;
        Animated.spring(scaleAnim, {
            toValue: 0.97,
            useNativeDriver: Platform.OS !== 'web',
            friction: 8,
        }).start();
    };

    const handlePressOut = () => {
        setPressed(false);
        if (reduceMotion) return;
        Animated.spring(scaleAnim, {
            toValue: 1,
            useNativeDriver: Platform.OS !== 'web',
            friction: 5,
            tension: 100,
        }).start();
    };

    const handlePress = () => {
        if (disabled) return;
        SoundService.playButtonClick();
        HapticService.buttonTap();
        if (onPress) onPress();
    };

    return (
        <TouchableOpacity
            onPress={handlePress}
            onPressIn={handlePressIn}
            onPressOut={handlePressOut}
            activeOpacity={reduceMotion ? 0.85 : 1}
            disabled={disabled}
            accessibilityRole="button"
            accessibilityState={{ disabled: Boolean(disabled) }}
            style={disabled && styles.btnDisabled}
        >
            <Animated.View style={[!reduceMotion && { transform: [{ scale: scaleAnim }] }]}>
                <GlassView
                    material="control"
                    radius={isGlass ? 16 : 12}
                    pressed={pressed && isGlass && !disabled}
                    style={styles.outlineBtn}
                >
                    <NeonText size={18} weight="bold" color={COLORS.white}>
                        {title}
                    </NeonText>
                    <NeonText size={11} color={(isGlass || isLight) ? COLORS.textMuted : '#6B7280'} style={styles.btnSubtitle}>
                        {subtitle}
                    </NeonText>
                </GlassView>
            </Animated.View>
        </TouchableOpacity>
    );
};

const OnlineLobbyCard = ({ onHostPress, onJoinPress, disabled }) => {
    const { COLORS, theme } = useThemeVisuals();
    const isGlass = Boolean(theme?.isGlass);
    const isLight = theme?.id === 'cyber';
    const styles = useMemo(() => getStyles(COLORS, isGlass, isLight), [COLORS, isGlass, isLight]);
    return (
        <View style={styles.outerWrap}>
            <GlassView material="content" ambientLight radius={isGlass ? 24 : 16} style={styles.card}>
                {/* Header */}
                <View style={styles.headerRow}>
                    <NeonText
                        size={13}
                        weight="bold"
                        color={COLORS.neonCyan}
                        style={styles.headerLabel}
                    >
                        ONLINE LOBBY
                    </NeonText>
                    <View style={styles.headerRight}>
                        <ConnectionStatusDot compact />
                        <Ionicons name="flash" size={16} color={COLORS.neonCyan} />
                    </View>
                </View>

                {/* HOST PARTY Button */}
                <GradientButton
                    title="HOST PARTY"
                    subtitle="CREATE NEW SESSION"
                    onPress={onHostPress}
                    disabled={disabled}
                />

                {/* JOIN PARTY Button */}
                <OutlineButton
                    title="JOIN PARTY"
                    subtitle="ENTER ACCESS CODE"
                    onPress={onJoinPress}
                    disabled={disabled}
                />
            </GlassView>
        </View>
    );
};

const getStyles = (COLORS, isGlass, isLight) => StyleSheet.create({
    outerWrap: {
        paddingHorizontal: 20,
        maxWidth: 720,
        width: '100%',
        alignSelf: 'center',
    },
    card: {
        backgroundColor: isLight ? '#FFFFFF' : 'rgba(17, 24, 39, 0.8)',
        borderRadius: isGlass ? 24 : 16,
        borderWidth: 1,
        borderColor: isLight ? 'rgba(15, 23, 42, 0.12)' : 'rgba(0, 248, 255, 0.2)',
        padding: 20,
        shadowColor: COLORS.neonCyan,
        shadowOffset: { width: 0, height: 0 },
        shadowOpacity: isLight ? 0.08 : 0.15,
        shadowRadius: 16,
        elevation: isLight ? 2 : 4,
    },
    headerRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        minHeight: 20,
        marginBottom: 18,
    },
    headerRight: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        minHeight: 20,
    },
    headerLabel: {
        letterSpacing: 2,
    },
    gradientBtnOuter: {
        borderRadius: isGlass ? 16 : 12,
        marginBottom: 12,
        shadowColor: '#00D4AA',
        shadowOffset: { width: 0, height: 0 },
        shadowOpacity: 0.4,
        shadowRadius: 10,
        elevation: 6,
    },
    gradientBtn: {
        borderRadius: isGlass ? 16 : 12,
        paddingVertical: 16,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: isGlass ? 1 : 0,
        borderColor: isGlass ? 'rgba(255, 255, 255, 0.28)' : 'transparent',
    },
    outlineBtn: {
        borderRadius: isGlass ? 16 : 12,
        borderWidth: isGlass ? 1 : 1.5,
        borderColor: isGlass ? 'rgba(255, 255, 255, 0.22)' : (isLight ? 'rgba(2, 132, 199, 0.35)' : 'rgba(0, 248, 255, 0.3)'),
        backgroundColor: isGlass ? 'rgba(255, 255, 255, 0.08)' : (isLight ? 'rgba(15, 23, 42, 0.05)' : 'rgba(255, 255, 255, 0.03)'),
        paddingVertical: 16,
        alignItems: 'center',
        justifyContent: 'center',
    },
    btnSubtitle: {
        marginTop: 3,
        letterSpacing: 1,
    },
    btnDisabled: {
        opacity: 0.45,
    },
});

export default memo(OnlineLobbyCard);
