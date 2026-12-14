/**
 * OTAUpdateManager.js
 *
 * Silent background update strategy:
 *   1. On app launch, check for an available OTA update.
 *   2. If found, download it silently in the background — user sees nothing.
 *   3. Expo marks the new bundle as "pending".
 *   4. The next time the user cold-starts the app, Expo automatically boots
 *      the new bundle. No prompt, no interruption, no required reload.
 *
 * This mirrors how WhatsApp, Slack, Discord, etc. handle JS-level updates.
 *
 * Edge cases handled:
 *   - Re-checks every time the app comes back to the foreground (AppState).
 *   - Skipped entirely on web and in Expo Go / dev builds where Updates are
 *     no-ops, so it never throws in those environments.
 */

import React, { useEffect, useRef, useState } from 'react';
import { Platform, AppState, View, TouchableOpacity, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Updates from 'expo-updates';
import NeonText from './NeonText';
import GlassView from './GlassView';
import { useThemeVisuals } from '../context/ThemeContext';

export const OTAUpdateManager = ({ children }) => {
    const { theme, COLORS } = useThemeVisuals();
    const isGlass = Boolean(theme?.isGlass);
    const [updateReady, setUpdateReady] = useState(false);
    const [reloading, setReloading] = useState(false);
    const inFlightRef = useRef(false);
    const insets = useSafeAreaInsets();

    useEffect(() => {
        // Updates API is a no-op on web and in Expo Go / dev builds.
        if (Platform.OS === 'web' || __DEV__ || !Updates.isEnabled) return;

        const silentlyFetchUpdate = async () => {
            if (inFlightRef.current || updateReady) return;
            inFlightRef.current = true;
            try {
                const { isAvailable } = await Updates.checkForUpdateAsync();
                if (!isAvailable) return;

                const result = await Updates.fetchUpdateAsync();
                if (result?.isNew) {
                    setUpdateReady(true);
                }
            } catch {
                // Ignore transient network errors; next foreground event retries.
            } finally {
                inFlightRef.current = false;
            }
        };

        silentlyFetchUpdate();

        const subscription = AppState.addEventListener('change', (nextState) => {
            if (nextState === 'active') silentlyFetchUpdate();
        });

        return () => subscription.remove();
    }, [updateReady]);

    const handleReload = async () => {
        if (reloading) return;
        setReloading(true);
        try {
            await Updates.reloadAsync();
        } catch {
            setReloading(false);
            setUpdateReady(false);
        }
    };

    return (
        <>
            {children}
            {updateReady && (
                <View
                    pointerEvents="box-none"
                    style={[styles.bannerWrapper, { top: Math.max(insets.top, 12) + 8 }]}
                >
                    <GlassView
                        material="navigation"
                        variant="primary"
                        radius={999}
                        style={styles.banner}
                    >
                        <TouchableOpacity
                            style={styles.bannerTapArea}
                            activeOpacity={0.85}
                            onPress={handleReload}
                        >
                            <NeonText size={13} weight="bold" color={isGlass ? COLORS.primary : '#00F0FF'}>
                                {reloading ? '⚡ Restarting...' : '⚡ Update ready — Restart'}
                            </NeonText>
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={styles.dismissBtn}
                            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                            onPress={() => setUpdateReady(false)}
                        >
                            <NeonText size={13} color={isGlass ? COLORS.textMuted : '#94A3B8'}>✕</NeonText>
                        </TouchableOpacity>
                    </GlassView>
                </View>
            )}
        </>
    );
};

const styles = StyleSheet.create({
    bannerWrapper: {
        position: 'absolute',
        left: 16,
        right: 16,
        alignItems: 'center',
        zIndex: 9999,
        elevation: 12,
    },
    banner: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: 'rgba(10, 14, 30, 0.96)',
        borderWidth: 1,
        borderColor: 'rgba(0, 240, 255, 0.55)',
        borderRadius: 999,
        paddingVertical: 10,
        paddingLeft: 16,
        paddingRight: 12,
        gap: 10,
    },
    bannerTapArea: {
        flexShrink: 1,
    },
    dismissBtn: {
        paddingHorizontal: 4,
    },
});
