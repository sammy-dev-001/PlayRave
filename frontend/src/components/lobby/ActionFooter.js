import React, { useRef, useMemo, memo } from 'react';
import {
    View, StyleSheet, TouchableOpacity, Animated,
    Platform
} from 'react-native';
import NeonText from '../NeonText';
import GlassView from '../GlassView';
import { useThemeVisuals } from '../../context/ThemeContext';
import HapticService from '../../services/HapticService';
import SoundService from '../../services/SoundService';

const AnimatedButton = ({ title, icon, onPress, style, textColor, disabled, children }) => {
    const { COLORS, theme, reduceMotion } = useThemeVisuals();
    const isGlass = Boolean(theme?.isGlass);
    const styles = useMemo(() => getStyles(COLORS, isGlass), [COLORS, isGlass]);
    const scaleAnim = useRef(new Animated.Value(1)).current;
    const useNative = Platform.OS !== 'web';

    const handlePressIn = () => {
        if (disabled || reduceMotion) return;
        Animated.spring(scaleAnim, {
            toValue: 0.97,
            useNativeDriver: useNative,
            friction: 8,
        }).start();
    };

    const handlePressOut = () => {
        if (reduceMotion) return;
        Animated.spring(scaleAnim, {
            toValue: 1,
            useNativeDriver: useNative,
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
            <Animated.View style={[style, !reduceMotion && { transform: [{ scale: scaleAnim }] }]}>
                {children || (
                    <View style={styles.btnContent}>
                        {icon && <NeonText size={18} color={textColor}>{icon}</NeonText>}
                        <NeonText size={17} weight="bold" color={textColor}>
                            {title}
                        </NeonText>
                    </View>
                )}
            </Animated.View>
        </TouchableOpacity>
    );
};

const ActionFooter = ({
    isHost,
    onStartGame,
    onTournament,
    onLeave,
    onReadyUp,
    isReady,
    disabled,
}) => {
    const { COLORS, theme } = useThemeVisuals();
    const isGlass = Boolean(theme?.isGlass);
    const styles = useMemo(() => getStyles(COLORS, isGlass), [COLORS, isGlass]);

    if (isHost) {
        return (
            <GlassView material="navigation" radius={0} style={styles.footer}>
                {/* START GAME — primary cyan */}
                <AnimatedButton
                    title="START GAME"
                    icon="▷"
                    onPress={onStartGame}
                    style={styles.startBtn}
                    textColor={isGlass ? COLORS.onAccent : COLORS.white}
                    disabled={disabled}
                />

                {/* TOURNAMENT MODE — outline */}
                <AnimatedButton
                    title="TOURNAMENT MODE"
                    icon="🏆"
                    onPress={onTournament}
                    style={styles.tournamentBtn}
                    textColor={COLORS.neonCyan}
                />
            </GlassView>
        );
    }

    // Non-host
    return (
        <GlassView material="navigation" radius={0} style={styles.footer}>
            <AnimatedButton
                title={isReady ? '✓ READY' : 'READY UP'}
                onPress={onReadyUp}
                style={[
                    styles.readyBtn,
                    isReady && styles.readyBtnActive,
                ]}
                textColor={isReady ? COLORS.onAccent : COLORS.neonCyan}
            />
            <AnimatedButton
                title="LEAVE LOBBY"
                onPress={onLeave}
                style={styles.leaveBtn}
                textColor={isGlass ? COLORS.textMuted : '#6B7280'}
            />
        </GlassView>
    );
};

const getStyles = (COLORS, isGlass) => StyleSheet.create({
    footer: {
        paddingHorizontal: 20,
        paddingTop: 14,
        paddingBottom: 34,
        backgroundColor: '#05050A',
        borderRadius: 0,
    },
    startBtn: {
        backgroundColor: COLORS.neonCyan,
        borderRadius: isGlass ? 16 : 14,
        paddingVertical: 18,
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 12,
        shadowColor: COLORS.neonCyan,
        shadowOffset: { width: 0, height: 0 },
        shadowOpacity: isGlass ? 0 : 0.7,
        shadowRadius: 18,
        elevation: isGlass ? 0 : 10,
    },
    tournamentBtn: {
        borderRadius: isGlass ? 16 : 14,
        borderWidth: isGlass ? 1 : 1.5,
        borderColor: isGlass ? 'rgba(255, 255, 255, 0.22)' : 'rgba(0, 248, 255, 0.3)',
        backgroundColor: isGlass ? 'rgba(255, 255, 255, 0.08)' : 'rgba(17, 24, 39, 0.8)',
        paddingVertical: 16,
        alignItems: 'center',
        justifyContent: 'center',
    },
    readyBtn: {
        borderRadius: isGlass ? 16 : 14,
        borderWidth: 2,
        borderColor: COLORS.neonCyan,
        backgroundColor: 'transparent',
        paddingVertical: 18,
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 12,
    },
    readyBtnActive: {
        backgroundColor: COLORS.neonCyan,
    },
    leaveBtn: {
        borderRadius: isGlass ? 16 : 14,
        borderWidth: 1,
        borderColor: COLORS.surfaceLight,
        backgroundColor: isGlass ? 'rgba(255, 255, 255, 0.06)' : 'rgba(17, 24, 39, 0.5)',
        paddingVertical: 14,
        alignItems: 'center',
        justifyContent: 'center',
    },
    btnContent: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
    },
    btnDisabled: {
        opacity: 0.45,
    },
});

export default memo(ActionFooter);
