import React, { useMemo, memo } from 'react';
import { View, StyleSheet, Switch } from 'react-native';
import NeonText from '../NeonText';
import GlassView from '../GlassView';
import HapticService from '../../services/HapticService';
import { useThemeVisuals } from '../../context/ThemeContext';

const SettingsToggle = ({ value, onValueChange, label, subtitle }) => {
    const { COLORS, theme } = useThemeVisuals();
    const isGlass = Boolean(theme?.isGlass);
    const styles = useMemo(() => getStyles(COLORS, isGlass), [COLORS, isGlass]);

    const handleChange = (nextValue) => {
        HapticService.selection();
        onValueChange?.(nextValue);
    };

    return (
        <GlassView material="content" radius={isGlass ? 18 : 14} style={styles.container}>
            <View style={styles.textBlock}>
                <NeonText size={15} weight="bold" color={COLORS.white}>
                    {label}
                </NeonText>
                {subtitle && (
                    <NeonText size={11} color={isGlass ? COLORS.textMuted : '#6B7280'} style={styles.subtitle}>
                        {subtitle}
                    </NeonText>
                )}
            </View>
            <Switch
                value={value}
                onValueChange={handleChange}
                trackColor={{ false: '#3e3e3e', true: COLORS.neonCyan }}
                thumbColor={value ? COLORS.white : '#f4f3f4'}
                ios_backgroundColor="#3e3e3e"
            />
        </GlassView>
    );
};

const getStyles = (COLORS, isGlass) => StyleSheet.create({
    container: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        backgroundColor: 'rgba(17, 24, 39, 0.8)',
        borderRadius: isGlass ? 18 : 14,
        borderWidth: 1,
        borderColor: 'rgba(255, 255, 255, 0.08)',
        marginHorizontal: 20,
        paddingVertical: 18,
        paddingHorizontal: 18,
        marginBottom: 16,
    },
    textBlock: {
        flex: 1,
        marginRight: 16,
    },
    subtitle: {
        marginTop: 3,
    },
});

export default memo(SettingsToggle);
