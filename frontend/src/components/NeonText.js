import React, { useMemo, memo } from 'react';
import {
    Text, StyleSheet,
    Platform
} from 'react-native';
import { FONTS } from '../constants/themes';
import { scaleFontSize } from '../utils/responsive';

import { useThemeVisuals } from '../context/ThemeContext';

/**
 * NeonText Component
 * @param {string} variant - 'regular' (Outfit), 'display' (Righteous), 'arcade' (Orbitron)
 */
const NeonText = ({ 
    children, 
    style, 
    glow = false, 
    color, 
    size = 16, 
    weight = 'regular',
    variant = 'regular', // default, display, arcade
    ...props
}) => {
    const { theme, COLORS } = useThemeVisuals();
    const styles = useMemo(() => getStyles(COLORS), [COLORS]);
    const isGlass = Boolean(theme?.isGlass);
    
    // Default color to theme white if not provided
    const finalColor = color || COLORS.white;

    // Apply responsive font scaling
    const scaledSize = scaleFontSize(size);

    // Check if content contains emojis
    const hasEmoji = typeof children === 'string' && /[\u{1F300}-\u{1F9FF}]|[\u{2600}-\u{26FF}]|[\u{2700}-\u{27BF}]/u.test(children);

    // Map variant to actual font family
    const isWeb = Platform.OS === 'web';
    const isBold = weight === 'bold';
    let fontFamily = FONTS.regular;
    if (variant === 'display') {
        fontFamily = FONTS.display;
    } else if (variant === 'arcade') {
        fontFamily = !isWeb && isBold ? 'OrbitronBold' : FONTS.arcade;
    } else if (isBold) {
        fontFamily = FONTS.bold;
    }

    const applyGlassHeadingGlow = isGlass && glow && size >= 20;
    const applyNeonGlow = !isGlass && glow;

    const textStyles = [
        styles.text,
        {
            color: finalColor,
            fontSize: scaledSize,
            fontFamily,
            // Native uses dedicated bold font faces; passing numeric fontWeight on single-weight
            // custom TTFs (like Righteous) causes Android to drop the custom typeface.
            ...(isWeb && { fontWeight: isBold ? '700' : '400' }),
            // On Android, use undefined fontFamily for emoji content to ensure proper rendering
            ...(hasEmoji && Platform.OS === 'android' && { fontFamily: undefined })
        },
        applyNeonGlow && styles.glow,
        applyGlassHeadingGlow && styles.glassHeadingGlow,
        style,
    ];

    return <Text style={textStyles} {...props}>{children}</Text>;
};

const getStyles = (COLORS) => StyleSheet.create({
    text: {
        // Fallback handled in component logic
    },
    glow: {
        textShadowColor: COLORS.neonCyan,
        textShadowOffset: { width: 0, height: 0 },
        textShadowRadius: 10,
    },
    glassHeadingGlow: {
        textShadowColor: 'rgba(56, 189, 248, 0.35)',
        textShadowOffset: { width: 0, height: 1 },
        textShadowRadius: 4,
    },
});

export default memo(NeonText);
