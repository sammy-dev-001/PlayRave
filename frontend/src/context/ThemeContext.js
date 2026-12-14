import React, { createContext, useContext, useState, useEffect, useMemo, useCallback } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { THEME_PRESETS, DEFAULT_THEME, getTheme, getLegacyColors } from '../constants/themes';

const ThemeVisualContext = createContext(null);
const ThemeContext = createContext(null);

const THEME_STORAGE_KEY = '@playrave_theme';
const GAME_SETTINGS_KEY = '@playrave_game_settings';

// Default game settings
const DEFAULT_GAME_SETTINGS = {
    scrabble: {
        turnTimer: 0, // 0 = unlimited, otherwise seconds
        gameLength: 'standard', // 'short' | 'standard' | 'long'
    },
    truthOrDare: {
        turnTimer: 0,
    },
    trivia: {
        questionTimer: 15, // seconds per question
    },
    general: {
        soundEnabled: true,
        vibrationEnabled: true,
    }
};

export const ThemeProvider = ({ children }) => {
    const [currentThemeId, setCurrentThemeId] = useState(DEFAULT_THEME);
    const [isLoading, setIsLoading] = useState(true);
    const [gameSettings, setGameSettings] = useState(DEFAULT_GAME_SETTINGS);
    const [reduceTransparency, setReduceTransparency] = useState(false);
    const [reduceMotion, setReduceMotion] = useState(false);

    // Load saved theme on mount
    useEffect(() => {
        loadSavedPreferences();
    }, []);

    // Track OS accessibility preferences (Reduce Transparency & Reduce Motion)
    useEffect(() => {
        let mounted = true;
        const cleanups = [];

        if (Platform.OS === 'web') {
            if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
                const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
                const transparencyQuery = window.matchMedia('(prefers-reduced-transparency: reduce)');
                setReduceMotion(Boolean(motionQuery.matches));
                setReduceTransparency(Boolean(transparencyQuery.matches));

                const onMotionChange = (e) => mounted && setReduceMotion(Boolean(e.matches));
                const onTransparencyChange = (e) => mounted && setReduceTransparency(Boolean(e.matches));

                if (motionQuery.addEventListener) {
                    motionQuery.addEventListener('change', onMotionChange);
                    cleanups.push(() => motionQuery.removeEventListener('change', onMotionChange));
                }
                if (transparencyQuery.addEventListener) {
                    transparencyQuery.addEventListener('change', onTransparencyChange);
                    cleanups.push(() => transparencyQuery.removeEventListener('change', onTransparencyChange));
                }
            }
        } else {
            AccessibilityInfo.isReduceMotionEnabled?.()
                .then((val) => mounted && setReduceMotion(Boolean(val)))
                .catch(() => {});
            AccessibilityInfo.isReduceTransparencyEnabled?.()
                .then((val) => mounted && setReduceTransparency(Boolean(val)))
                .catch(() => {});

            const motionSub = AccessibilityInfo.addEventListener?.('reduceMotionChanged', (val) => {
                if (mounted) setReduceMotion(Boolean(val));
            });
            const transparencySub = AccessibilityInfo.addEventListener?.('reduceTransparencyChanged', (val) => {
                if (mounted) setReduceTransparency(Boolean(val));
            });
            if (motionSub?.remove) cleanups.push(() => motionSub.remove());
            if (transparencySub?.remove) cleanups.push(() => transparencySub.remove());
        }

        return () => {
            mounted = false;
            cleanups.forEach((fn) => fn());
        };
    }, []);

    const loadSavedPreferences = async () => {
        try {
            const [savedTheme, savedSettings] = await Promise.all([
                AsyncStorage.getItem(THEME_STORAGE_KEY),
                AsyncStorage.getItem(GAME_SETTINGS_KEY)
            ]);

            if (savedTheme && THEME_PRESETS[savedTheme]) {
                setCurrentThemeId(savedTheme);
            }

            if (savedSettings) {
                setGameSettings(prev => ({
                    ...prev,
                    ...JSON.parse(savedSettings)
                }));
            }
        } catch (error) {
            console.error('Failed to load theme preferences:', error);
        } finally {
            setIsLoading(false);
        }
    };

    // Change theme
    const setTheme = useCallback(async (themeId) => {
        if (!THEME_PRESETS[themeId]) {
            console.warn(`Theme "${themeId}" not found`);
            return;
        }

        setCurrentThemeId(themeId);
        try {
            await AsyncStorage.setItem(THEME_STORAGE_KEY, themeId);
        } catch (error) {
            console.error('Failed to save theme:', error);
        }
    }, []);

    // Update game settings
    const updateGameSettings = useCallback(async (gameType, settings) => {
        setGameSettings(prevSettings => {
            const newSettings = {
                ...prevSettings,
                [gameType]: {
                    ...prevSettings[gameType],
                    ...settings
                }
            };
            AsyncStorage.setItem(GAME_SETTINGS_KEY, JSON.stringify(newSettings)).catch(error => {
                console.error('Failed to save game settings:', error);
            });
            return newSettings;
        });
    }, []);

    // Get settings for a specific game
    const getGameSettings = useCallback((gameType) => {
        return gameSettings[gameType] || {};
    }, [gameSettings]);

    // Memoized current theme object
    const theme = useMemo(() => getTheme(currentThemeId), [currentThemeId]);

    // Legacy COLORS object for backward compatibility
    const COLORS = useMemo(() => getLegacyColors(theme), [theme]);

    // All available themes for UI
    const availableThemes = useMemo(() =>
        Object.values(THEME_PRESETS).map(t => ({
            id: t.id,
            name: t.name,
            emoji: t.emoji,
            preview: t.colors.primary,
            isGlass: Boolean(t.isGlass),
        })),
        []);

    const accessibility = useMemo(() => ({
        reduceTransparency,
        reduceMotion,
    }), [reduceTransparency, reduceMotion]);

    // Visual-only context prevents gameSettings updates (timers/audio) from re-rendering GlassView/ThemeBackground
    const visualValue = useMemo(() => ({
        theme,
        currentThemeId,
        COLORS,
        isLoading,
        reduceTransparency,
        reduceMotion,
        accessibility,
    }), [theme, currentThemeId, COLORS, isLoading, reduceTransparency, reduceMotion, accessibility]);

    const value = useMemo(() => ({
        // Theme
        theme,
        currentThemeId,
        setTheme,
        availableThemes,
        COLORS,
        isLoading,
        reduceTransparency,
        reduceMotion,
        accessibility,

        // Game Settings
        gameSettings,
        updateGameSettings,
        getGameSettings,
    }), [
        theme,
        currentThemeId,
        setTheme,
        availableThemes,
        COLORS,
        isLoading,
        reduceTransparency,
        reduceMotion,
        accessibility,
        gameSettings,
        updateGameSettings,
        getGameSettings,
    ]);

    return (
        <ThemeVisualContext.Provider value={visualValue}>
            <ThemeContext.Provider value={value}>
                {children}
            </ThemeContext.Provider>
        </ThemeVisualContext.Provider>
    );
};

// High-frequency hook for purely visual primitives (does not re-render on gameSettings changes)
export const useThemeVisuals = () => {
    const context = useContext(ThemeVisualContext);
    if (!context) {
        throw new Error('useThemeVisuals must be used within a ThemeProvider');
    }
    return context;
};

// Custom hook to use theme
export const useTheme = () => {
    const context = useContext(ThemeContext);
    if (!context) {
        throw new Error('useTheme must be used within a ThemeProvider');
    }
    return context;
};

// Hook for just colors (convenience)
export const useColors = () => {
    const { theme } = useThemeVisuals();
    return theme.colors;
};

// Hook for game settings
export const useGameSettings = (gameType) => {
    const { getGameSettings, updateGameSettings } = useTheme();
    return {
        settings: getGameSettings(gameType),
        updateSettings: (newSettings) => updateGameSettings(gameType, newSettings)
    };
};

export default ThemeContext;
