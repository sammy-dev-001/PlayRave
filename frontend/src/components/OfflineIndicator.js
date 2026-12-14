import React, { useState, useEffect, useMemo } from 'react';
import { StyleSheet, Platform } from 'react-native';
import NeonText from './NeonText';
import GlassView from './GlassView';
import { useThemeVisuals } from '../context/ThemeContext';

const OfflineIndicator = () => {
    const { COLORS, theme } = useThemeVisuals();
    const isGlass = Boolean(theme?.isGlass);
    const styles = useMemo(() => getStyles(COLORS), [COLORS]);
    const [isOnline, setIsOnline] = useState(true);
    const [showIndicator, setShowIndicator] = useState(false);


    useEffect(() => {
        if (Platform.OS !== 'web') return;

        const handleOnline = () => {
            setIsOnline(true);
            setShowIndicator(true);
            // Hide after 3 seconds
            setTimeout(() => setShowIndicator(false), 3000);
        };

        const handleOffline = () => {
            setIsOnline(false);
            setShowIndicator(true);
        };

        // Check initial status
        if (typeof navigator !== 'undefined' && 'onLine' in navigator) {
            setIsOnline(navigator.onLine);
            if (!navigator.onLine) {
                setShowIndicator(true);
            }
        }

        if (typeof window !== 'undefined' && window.addEventListener) {
            window.addEventListener('online', handleOnline);
            window.addEventListener('offline', handleOffline);

            return () => {
                window.removeEventListener('online', handleOnline);
                window.removeEventListener('offline', handleOffline);
            };
        }
    }, []);

    if (!showIndicator) return null;

    return (
        <GlassView
            material="navigation"
            variant={isOnline ? 'success' : 'danger'}
            radius={isGlass ? 999 : 8}
            style={[
                styles.container,
                !isGlass && (isOnline ? styles.online : styles.offline),
                isGlass && styles.glassContainer,
            ]}
        >
            <NeonText size={12} color={COLORS.white} weight="bold">
                {isOnline ? '✓ Back Online' : '⚠ Offline Mode'}
            </NeonText>
            {!isOnline && (
                <NeonText size={10} color={COLORS.textSecondary} style={{ marginTop: 2 }}>
                    Some features may be limited
                </NeonText>
            )}
        </GlassView>
    );
};

const getStyles = (COLORS) => StyleSheet.create({
    container: {
        position: 'absolute',
        top: 100,
        left: '50%',
        transform: [{ translateX: -100 }],
        width: 200,
        padding: 12,
        borderRadius: 8,
        alignItems: 'center',
        zIndex: 9999,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.5,
        shadowRadius: 4,
        elevation: 5,
    },
    glassContainer: {
        borderRadius: 999,
        paddingVertical: 10,
        paddingHorizontal: 16,
    },
    online: {
        backgroundColor: COLORS.limeGlow,
    },
    offline: {
        backgroundColor: COLORS.hotPink,
    },
});

export default OfflineIndicator;
