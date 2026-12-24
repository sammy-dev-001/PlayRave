import React, { useMemo, useState, memo } from 'react';
import { View, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import NeonText from '../NeonText';
import { useThemeVisuals } from '../../context/ThemeContext';
import GlassView from '../GlassView';
import { TactilePressable } from '../MotionPrimitives';

const ProfileStatsBar = ({ onPress }) => {
    const { COLORS, theme } = useThemeVisuals();
    const isGlass = Boolean(theme?.isGlass);
    const isLight = theme?.id === 'cyber';
    const styles = useMemo(() => getStyles(COLORS, isGlass, isLight), [COLORS, isGlass, isLight]);
    const [pressed, setPressed] = useState(false);

    return (
        <TactilePressable
            style={styles.touchableWrapper}
            onPress={onPress}
            onPressIn={() => setPressed(true)}
            onPressOut={() => setPressed(false)}
            scaleTo={0.97}
            haptic="light"
            sound
            accessibilityLabel="Open profile and stats"
        >
            <GlassView material="content" pressed={pressed && isGlass} radius={isGlass ? 18 : 14} style={styles.container}>
                {/* Left icon */}
                <View style={styles.iconCircle}>
                    {isGlass ? (
                        <Ionicons name="person" size={20} color={COLORS.primary} />
                    ) : (
                        <NeonText size={20} color={COLORS.neonCyan}>👤</NeonText>
                    )}
                </View>

                {/* Text */}
                <View style={styles.textBlock}>
                    <NeonText size={14} weight="bold" color={COLORS.white}>
                        MY PROFILE & STATS
                    </NeonText>
                    <NeonText size={10} color={(isGlass || isLight) ? COLORS.textMuted : '#6B7280'} style={styles.subtitle}>
                        TROPHIES, HISTORY & CUSTOMIZATION
                    </NeonText>
                </View>

                {/* Right arrow */}
                <NeonText size={18} color={(isGlass || isLight) ? COLORS.textMuted : '#6B7280'}>›</NeonText>
            </GlassView>
        </TactilePressable>
    );
};

const getStyles = (COLORS, isGlass, isLight) => StyleSheet.create({
    touchableWrapper: {
        paddingHorizontal: 20,
        marginTop: 24,
        maxWidth: 720,
        width: '100%',
        alignSelf: 'center',
    },
    container: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: isLight ? '#FFFFFF' : 'rgba(17, 24, 39, 0.8)',
        borderRadius: isGlass ? 18 : 14,
        borderWidth: 1,
        borderColor: isLight ? 'rgba(15, 23, 42, 0.12)' : 'rgba(255, 255, 255, 0.08)',
        paddingVertical: 16,
        paddingHorizontal: 16,
    },
    iconCircle: {
        width: 42,
        height: 42,
        borderRadius: isGlass ? 14 : 21,
        backgroundColor: isGlass ? 'rgba(56, 189, 248, 0.14)' : 'rgba(0, 248, 255, 0.1)',
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 14,
    },
    textBlock: {
        flex: 1,
    },
    subtitle: {
        marginTop: 2,
        letterSpacing: 0.5,
    },
});

export default memo(ProfileStatsBar);
