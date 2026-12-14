import React from 'react';
import { View, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import GlassView from './GlassView';
import NeonText from './NeonText';
import { useThemeVisuals } from '../context/ThemeContext';

const GlassHeader = ({ title, onBack }) => {
    const { COLORS, theme } = useThemeVisuals();
    const insets = useSafeAreaInsets();
    const isGlass = Boolean(theme?.isGlass);

    return (
        <GlassView
            material="navigation"
            radius={0}
            style={[styles.header, { paddingTop: Math.max(12, insets.top + 8) }]}
        >
            {isGlass ? (
                <TouchableOpacity onPress={onBack} activeOpacity={0.75}>
                    <GlassView material="control" radius={20} style={styles.glassBackBtn}>
                        <Ionicons name="chevron-back" size={22} color={COLORS.textPrimary} />
                    </GlassView>
                </TouchableOpacity>
            ) : (
                <TouchableOpacity onPress={onBack} style={styles.backButton}>
                    <Ionicons name="chevron-back" size={26} color={COLORS.textPrimary} />
                </TouchableOpacity>
            )}
            <View style={styles.titleContainer} pointerEvents="none">
                <NeonText size={20} weight="bold" glow={!isGlass} color={COLORS.textPrimary}>
                    {title}
                </NeonText>
            </View>
            <View style={styles.spacer} />
        </GlassView>
    );
};

const styles = StyleSheet.create({
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingBottom: 14,
        borderBottomWidth: 1,
        borderBottomColor: 'rgba(255,255,255,0.1)',
        borderRadius: 0,
    },
    backButton: {
        padding: 8,
        zIndex: 10,
    },
    glassBackBtn: {
        width: 40,
        height: 40,
        borderRadius: 20,
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 10,
    },
    titleContainer: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
    },
    spacer: {
        width: 40,
    },
});

export default GlassHeader;
