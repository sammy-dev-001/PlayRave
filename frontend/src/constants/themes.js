// Theme presets for PlayRave customization
// Each theme defines a complete color palette

export const FONTS = {
    // Using Outfit for body, Righteous for all bold headers, Orbitron for arcade feel
    bold: 'Righteous',    // Global header font
    regular: 'Outfit',    // Global body font
    display: 'Righteous', // Retro-futuristic party font
    arcade: 'Orbitron',   // High-tech sci-fi gaming font
};

export const SHADOWS = {
    neonGlow: {
        shadowColor: '#00F8FF',
        shadowOffset: { width: 0, height: 0 },
        shadowOpacity: 0.8,
        shadowRadius: 10,
        elevation: 5,
    },
    purpleGlow: {
        shadowColor: '#B14EFF',
        shadowOffset: { width: 0, height: 0 },
        shadowOpacity: 0.8,
        shadowRadius: 10,
        elevation: 5,
    },
};

export const THEME_PRESETS = {
    neon: {
        id: 'neon',
        name: 'Neon',
        emoji: '🌃',
        backgroundImage: require('../../assets/images/neon_background.webp'),
        colors: {
            primary: '#C6FF4A',        // Lime glow
            secondary: '#00F8FF',       // Neon cyan
            accent: '#FF3FA4',          // Hot pink
            tertiary: '#B14EFF',        // Electric purple
            background: '#0A0A1A',      // Deep night black
            backgroundSecondary: '#12122A',
            surface: '#111827',
            surfaceLight: 'rgba(255, 255, 255, 0.1)',
            surfaceDark: 'rgba(0, 0, 0, 0.3)',
            overlayLight: 'rgba(255, 255, 255, 0.1)',
            overlayDark: 'rgba(0, 0, 0, 0.5)',
            overlayDarker: 'rgba(0, 0, 0, 0.7)',
            textPrimary: '#FFFFFF',
            textSecondary: '#F0F0F0',
            textMuted: '#888888',
            textDarkMuted: '#666666',
            borderDefault: 'rgba(255, 255, 255, 0.2)',
            borderLight: 'rgba(255, 255, 255, 0.1)',
            success: '#4CAF50',
            error: '#FF5252',
            warning: '#FFC107',
        }
    },
    cyber: {
        id: 'cyber',
        name: 'Cyber Light',
        emoji: '☀️',
        backgroundImage: null,
        colors: {
            primary: '#0284C7',
            secondary: '#7C3AED',
            accent: '#E11D48',
            tertiary: '#16A34A',
            background: '#F8FAFC',
            backgroundSecondary: '#F1F5F9',
            surface: '#FFFFFF',
            surfaceLight: 'rgba(0, 0, 0, 0.05)',
            surfaceDark: 'rgba(0, 0, 0, 0.1)',
            overlayLight: 'rgba(255, 255, 255, 0.8)',
            overlayDark: 'rgba(0, 0, 0, 0.2)',
            overlayDarker: 'rgba(0, 0, 0, 0.4)',
            textPrimary: '#0F172A',
            textSecondary: '#334155',
            textMuted: '#64748B',
            textDarkMuted: '#94A3B8',
            borderDefault: 'rgba(0, 0, 0, 0.1)',
            borderLight: 'rgba(0, 0, 0, 0.05)',
            success: '#16A34A',
            error: '#DC2626',
            warning: '#D97706',
        }
    },
    synthwave: {
        id: 'synthwave',
        name: 'Synthwave',
        emoji: '📼',
        backgroundImage: null,
        colors: {
            primary: '#FF6B6B',
            secondary: '#4D4DFF',
            accent: '#FFD700',
            tertiary: '#00FA9A',
            background: '#2A0845',
            backgroundSecondary: '#1A0033',
            surface: '#1A0033',
            surfaceLight: 'rgba(255, 107, 107, 0.15)',
            surfaceDark: 'rgba(0, 0, 0, 0.4)',
            overlayLight: 'rgba(255, 107, 107, 0.1)',
            overlayDark: 'rgba(26, 0, 51, 0.6)',
            overlayDarker: 'rgba(26, 0, 51, 0.8)',
            textPrimary: '#FFD700',
            textSecondary: '#FF6B6B',
            textMuted: '#A06CD5',
            textDarkMuted: '#7A4988',
            borderDefault: 'rgba(255, 107, 107, 0.3)',
            borderLight: 'rgba(255, 107, 107, 0.1)',
            success: '#00FA9A',
            error: '#FF0000',
        }
    },
    'liquid-glass': {
        id: 'liquid-glass',
        name: 'Liquid Glass',
        emoji: '🫧',
        backgroundImage: null,
        isGlass: true,
        canvasTransparent: true,
        glassTint: 'dark',
        materials: {
            navigation: {
                blurIntensity: { ios: 42, android: 24, web: 22 },
                fill: 'rgba(15, 22, 40, 0.58)',
                tintedFill: 'rgba(56, 189, 248, 0.16)',
                borderColor: 'rgba(255, 255, 255, 0.24)',
                topRimColor: 'rgba(255, 255, 255, 0.42)',
                bottomRimColor: 'rgba(255, 255, 255, 0.08)',
                sheenColors: ['rgba(255,255,255,0.16)', 'rgba(255,255,255,0.03)', 'rgba(255,255,255,0.00)'],
                liveBlurOnAndroid: true,
            },
            control: {
                blurIntensity: { ios: 36, android: 20, web: 18 },
                fill: 'rgba(20, 29, 52, 0.56)',
                tintedFill: 'rgba(56, 189, 248, 0.22)',
                borderColor: 'rgba(255, 255, 255, 0.26)',
                topRimColor: 'rgba(255, 255, 255, 0.46)',
                bottomRimColor: 'rgba(255, 255, 255, 0.10)',
                sheenColors: ['rgba(255,255,255,0.20)', 'rgba(255,255,255,0.04)', 'rgba(255,255,255,0.00)'],
                liveBlurOnAndroid: false,
            },
            content: {
                blurIntensity: { ios: 28, android: 0, web: 16 },
                fill: 'rgba(13, 19, 36, 0.72)',
                tintedFill: 'rgba(56, 189, 248, 0.12)',
                borderColor: 'rgba(255, 255, 255, 0.16)',
                topRimColor: 'rgba(255, 255, 255, 0.28)',
                bottomRimColor: 'rgba(255, 255, 255, 0.06)',
                sheenColors: ['rgba(255,255,255,0.10)', 'rgba(255,255,255,0.02)', 'rgba(255,255,255,0.00)'],
                liveBlurOnAndroid: false,
            },
            sheet: {
                blurIntensity: { ios: 50, android: 28, web: 28 },
                fill: 'rgba(12, 18, 34, 0.68)',
                tintedFill: 'rgba(56, 189, 248, 0.14)',
                borderColor: 'rgba(255, 255, 255, 0.24)',
                topRimColor: 'rgba(255, 255, 255, 0.40)',
                bottomRimColor: 'rgba(255, 255, 255, 0.08)',
                sheenColors: ['rgba(255,255,255,0.16)', 'rgba(255,255,255,0.03)', 'rgba(255,255,255,0.00)'],
                liveBlurOnAndroid: true,
            },
            reducedTransparency: {
                fill: '#12192B',
                elevatedFill: '#172038',
                controlFill: '#1B2642',
                borderColor: 'rgba(255, 255, 255, 0.34)',
                topRimColor: 'rgba(255, 255, 255, 0.45)',
            },
        },
        colors: {
            primary: '#38BDF8',         // Luminous glacial cyan
            secondary: '#A78BFA',       // Soft iris violet
            accent: '#FF4D79',          // Vivid rose
            tertiary: '#34D399',        // Mint emerald

            background: '#070B16',
            backgroundSecondary: '#0E1528',
            backdropGradient: ['#060914', '#0B1328', '#111630', '#070B16'],
            auroraColors: [
                'rgba(56, 189, 248, 0.28)',
                'rgba(167, 139, 250, 0.24)',
                'rgba(255, 77, 121, 0.16)',
            ],

            surface: 'rgba(13, 19, 36, 0.72)',
            surfaceLight: 'rgba(255, 255, 255, 0.09)',
            surfaceDark: 'rgba(7, 11, 22, 0.82)',

            overlayLight: 'rgba(255, 255, 255, 0.14)',
            overlayDark: 'rgba(10, 15, 28, 0.68)',
            overlayDarker: 'rgba(5, 8, 18, 0.84)',

            textPrimary: '#F8FAFC',
            textSecondary: 'rgba(241, 245, 249, 0.84)',
            textMuted: 'rgba(203, 213, 225, 0.72)',
            textDarkMuted: 'rgba(148, 163, 184, 0.62)',

            borderDefault: 'rgba(255, 255, 255, 0.20)',
            borderLight: 'rgba(255, 255, 255, 0.34)',
            onAccent: '#06101C',

            glassHighlight: 'rgba(255, 255, 255, 0.42)',
            glassSheen: 'rgba(255, 255, 255, 0.14)',

            success: '#34D399',
            error: '#FF4D79',
            warning: '#FBBF24',
        }
    }
};

// Default theme
export const DEFAULT_THEME = 'neon';

// Get theme by ID
export const getTheme = (themeId) => {
    return THEME_PRESETS[themeId] || THEME_PRESETS[DEFAULT_THEME];
};

// Get all theme IDs
export const getThemeIds = () => Object.keys(THEME_PRESETS);

// Convert legacy COLORS to theme-aware format (now returning all semantic tokens)
export const getLegacyColors = (theme) => ({
    electricPurple: theme.colors.tertiary,
    neonCyan: theme.colors.secondary,
    hotPink: theme.colors.accent,
    limeGlow: theme.colors.primary,
    deepNightBlack: theme.colors.background,
    darkOverlay: `${theme.colors.background}CC`,
    white: theme.colors.textPrimary,
    offWhite: theme.colors.textSecondary,
    cancelRed: theme.colors.error,
    // New Semantic Tokens
    background: theme.colors.background,
    onAccent: theme.colors.onAccent || '#05050A',
    surface: theme.colors.surface,
    surfaceLight: theme.colors.surfaceLight,
    surfaceDark: theme.colors.surfaceDark,
    overlayLight: theme.colors.overlayLight,
    overlayDark: theme.colors.overlayDark,
    overlayDarker: theme.colors.overlayDarker,
    textPrimary: theme.colors.textPrimary,
    textSecondary: theme.colors.textSecondary,
    textMuted: theme.colors.textMuted,
    textDarkMuted: theme.colors.textDarkMuted,
    borderDefault: theme.colors.borderDefault,
    borderLight: theme.colors.borderLight,
    primary: theme.colors.primary,
    secondary: theme.colors.secondary,
    accent: theme.colors.accent,
    success: theme.colors.success,
    danger: theme.colors.error,
});
