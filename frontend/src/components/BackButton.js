import React, { useMemo } from 'react';
import { StyleSheet } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useThemeVisuals } from '../context/ThemeContext';
import GlassView from './GlassView';
import { TactilePressable } from './MotionPrimitives';

const BackButton = ({ onPress }) => {
    const { COLORS, theme } = useThemeVisuals();
    const isGlass = Boolean(theme?.isGlass);
    const insets = useSafeAreaInsets();
    const styles = useMemo(() => getStyles(COLORS, insets), [COLORS, insets]);
    const navigation = useNavigation();

    // Only show if we can go back
    if (!navigation.canGoBack()) {
        return null;
    }

    const handlePress = () => {
        if (onPress) {
            onPress();
        } else {
            navigation.goBack();
        }
    };

    if (isGlass) {
        return (
            <TactilePressable
                style={styles.glassWrapper}
                onPress={handlePress}
                scaleTo={0.93}
                haptic="light"
                glassHighlight
                highlightRadius={21}
                accessibilityLabel="Go back"
            >
                <GlassView material="navigation" radius={21} style={styles.glassBackButton}>
                    <Ionicons name="chevron-back" size={22} color={COLORS.textPrimary} />
                </GlassView>
            </TactilePressable>
        );
    }

    return (
        <TactilePressable
            style={styles.backButton}
            onPress={handlePress}
            scaleTo={0.92}
            haptic="light"
            accessibilityLabel="Go back"
        >
            <Ionicons name="chevron-back" size={24} color={COLORS.neonCyan} />
        </TactilePressable>
    );
};

const getStyles = (COLORS, insets) => StyleSheet.create({
    backButton: {
        position: 'absolute',
        top: Math.max(10, insets.top + 10),
        left: 10,
        zIndex: 100,
        padding: 8,
        borderRadius: 8,
        backgroundColor: 'rgba(0, 0, 0, 0.3)',
    },
    glassWrapper: {
        position: 'absolute',
        top: Math.max(10, insets.top + 10),
        left: 14,
        zIndex: 100,
    },
    glassBackButton: {
        width: 42,
        height: 42,
        borderRadius: 21,
        alignItems: 'center',
        justifyContent: 'center',
    },
});

export default BackButton;
