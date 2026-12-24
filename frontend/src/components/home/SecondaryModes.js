import React, { useRef, useState, useMemo, memo } from 'react';
import {
    View, StyleSheet, TouchableOpacity, Animated,
    Platform
} from 'react-native';
import NeonText from '../NeonText';
import { useThemeVisuals } from '../../context/ThemeContext';
import HapticService from '../../services/HapticService';
import SoundService from '../../services/SoundService';
import GlassView from '../GlassView';

const ModeCard = ({ title, subtitle, onPress }) => {
    const { COLORS, theme, reduceMotion } = useThemeVisuals();
    const isGlass = Boolean(theme?.isGlass);
    const isLight = theme?.id === 'cyber';
    const styles = useMemo(() => getStyles(COLORS, isGlass, isLight), [COLORS, isGlass, isLight]);
    const scaleAnim = useRef(new Animated.Value(1)).current;
    const [pressed, setPressed] = useState(false);

    const handlePressIn = () => {
        setPressed(true);
        if (reduceMotion) return;
        Animated.spring(scaleAnim, {
            toValue: 0.95,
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
            style={styles.cardTouchable}
        >
            <Animated.View style={!reduceMotion && { transform: [{ scale: scaleAnim }] }}>
                <GlassView material="content" pressed={pressed && isGlass} radius={isGlass ? 18 : 14} style={styles.modeCard}>
                    <NeonText size={16} weight="bold" color={COLORS.white}>
                        {title}
                    </NeonText>
                    <NeonText size={10} color={(isGlass || isLight) ? COLORS.textMuted : '#6B7280'} style={styles.subtitle}>
                        {subtitle}
                    </NeonText>
                </GlassView>
            </Animated.View>
        </TouchableOpacity>
    );
};

const SecondaryModes = ({ onLocalPress, onLANPress }) => {
    const { COLORS, theme } = useThemeVisuals();
    const isGlass = Boolean(theme?.isGlass);
    const isLight = theme?.id === 'cyber';
    const styles = useMemo(() => getStyles(COLORS, isGlass, isLight), [COLORS, isGlass, isLight]);
    return (
        <View style={styles.container}>
            <NeonText
                size={12}
                weight="bold"
                color={(isGlass || isLight) ? COLORS.textMuted : '#6B7280'}
                style={styles.sectionTitle}
            >
                SECONDARY MODES
            </NeonText>

            <View style={styles.row}>
                <ModeCard
                    title="LOCAL"
                    subtitle="SPLIT SCREEN"
                    onPress={onLocalPress}
                />
                <ModeCard
                    title="LAN"
                    subtitle="LOCAL NETWORK"
                    onPress={onLANPress}
                />
            </View>
        </View>
    );
};

const getStyles = (COLORS, isGlass, isLight) => StyleSheet.create({
    container: {
        paddingHorizontal: 20,
        marginTop: 24,
        maxWidth: 720,
        width: '100%',
        alignSelf: 'center',
    },
    sectionTitle: {
        letterSpacing: 2,
        marginBottom: 14,
    },
    row: {
        flexDirection: 'row',
        gap: 12,
    },
    cardTouchable: {
        flex: 1,
    },
    modeCard: {
        backgroundColor: isLight ? '#FFFFFF' : 'rgba(17, 24, 39, 0.8)',
        borderRadius: isGlass ? 18 : 14,
        borderWidth: 1,
        borderColor: isLight ? 'rgba(15, 23, 42, 0.12)' : COLORS.surfaceLight,
        paddingVertical: 22,
        paddingHorizontal: 16,
        alignItems: 'center',
        justifyContent: 'center',
    },
    subtitle: {
        marginTop: 4,
        letterSpacing: 1,
    },
});

export default memo(SecondaryModes);
