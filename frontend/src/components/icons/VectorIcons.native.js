import React, { forwardRef, useEffect, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import * as Font from 'expo-font';
import ioniconsGlyphMap from '@expo/vector-icons/build/vendor/react-native-vector-icons/glyphmaps/Ionicons.json';
import featherGlyphMap from '@expo/vector-icons/build/vendor/react-native-vector-icons/glyphmaps/Feather.json';
import mciGlyphMap from '@expo/vector-icons/build/vendor/react-native-vector-icons/glyphmaps/MaterialCommunityIcons.json';
import { ICON_SVG_PATHS } from './iconSvgPaths';

const ioniconsFontAsset = require('../../../assets/fonts/PlayRaveIonicons.ttf');
const featherFontAsset = require('../../../assets/fonts/PlayRaveFeather.ttf');
const mciFontAsset = require('../../../assets/fonts/PlayRaveMaterialCommunityIcons.ttf');

export const DEFAULT_ICON_SIZE = 12;
export const DEFAULT_ICON_COLOR = 'black';

export const PLAYRAVE_ICON_FONTS = {
    PlayRaveIonicons: ioniconsFontAsset,
    PlayRaveFeather: featherFontAsset,
    PlayRaveMaterialCommunity: mciFontAsset,
    ionicons: ioniconsFontAsset,
    feather: featherFontAsset,
    'material-community': mciFontAsset,
};

const TEXT_ONLY_STYLE_KEYS = new Set([
    'color',
    'fontSize',
    'fontFamily',
    'fontStyle',
    'fontWeight',
    'fontVariant',
    'letterSpacing',
    'lineHeight',
    'textAlign',
    'textAlignVertical',
    'textDecorationLine',
    'textDecorationStyle',
    'textDecorationColor',
    'textShadowColor',
    'textShadowOffset',
    'textShadowRadius',
    'textTransform',
    'includeFontPadding',
    'writingDirection',
]);

function extractViewSafeStyle(style) {
    if (!style) return null;
    const flat = StyleSheet.flatten(style);
    if (!flat) return null;

    let hasViewProp = false;
    const cleaned = {};
    for (const key of Object.keys(flat)) {
        if (!TEXT_ONLY_STYLE_KEYS.has(key)) {
            cleaned[key] = flat[key];
            hasViewProp = true;
        }
    }
    return hasViewProp ? cleaned : null;
}

function buildHybridIconSet({
    displayName,
    svgFamilyKey,
    glyphMap,
    primaryFontFamily,
    legacyFontFamily,
    fontAsset,
}) {
    const fontMap = {
        [primaryFontFamily]: fontAsset,
        ...(legacyFontFamily ? { [legacyFontFamily]: fontAsset } : {}),
    };
    const svgTable = (svgFamilyKey && ICON_SVG_PATHS[svgFamilyKey]) || null;

    const IconComponent = forwardRef(
        (
            {
                name,
                size = DEFAULT_ICON_SIZE,
                color = DEFAULT_ICON_COLOR,
                style,
                children,
                allowFontScaling = false,
                selectable = false,
                ...restProps
            },
            ref
        ) => {
            const svgEntry = name && svgTable ? svgTable[name] : null;
            const needsFontFallback = Boolean(name && !svgEntry);
            const [fontReady, setFontReady] = useState(() =>
                needsFontFallback ? Font.isLoaded(primaryFontFamily) : true
            );

            useEffect(() => {
                if (!needsFontFallback || fontReady) return undefined;
                let active = true;
                Font.loadAsync(fontMap)
                    .then(() => {
                        if (active) setFontReady(true);
                    })
                    .catch(() => {});
                return () => {
                    active = false;
                };
            }, [needsFontFallback, fontReady]);

            if (svgEntry) {
                const [vbW, vbH, pathD] = svgEntry;
                const numericSize = typeof size === 'number' && size > 0 ? size : DEFAULT_ICON_SIZE;
                const viewSafeStyle = extractViewSafeStyle(style);

                return (
                    <View
                        ref={ref}
                        {...restProps}
                        style={[
                            {
                                width: numericSize,
                                height: numericSize,
                                alignItems: 'center',
                                justifyContent: 'center',
                            },
                            viewSafeStyle,
                        ]}
                    >
                        <Svg
                            width={numericSize}
                            height={numericSize}
                            viewBox={`0 0 ${vbW} ${vbH}`}
                        >
                            <Path d={pathD} fill={color || DEFAULT_ICON_COLOR} />
                        </Svg>
                        {children}
                    </View>
                );
            }

            if (!fontReady) {
                return <Text ref={ref} />;
            }

            let glyph = name ? glyphMap[name] || '?' : '';
            if (typeof glyph === 'number') {
                glyph = String.fromCodePoint(glyph);
            }

            return (
                <Text
                    ref={ref}
                    selectable={selectable}
                    allowFontScaling={allowFontScaling}
                    {...restProps}
                    style={[
                        { fontSize: size, color },
                        style,
                        {
                            fontFamily: primaryFontFamily,
                            fontWeight: 'normal',
                            fontStyle: 'normal',
                        },
                    ]}
                >
                    {glyph}
                    {children}
                </Text>
            );
        }
    );

    IconComponent.displayName = displayName;
    IconComponent.glyphMap = glyphMap;
    IconComponent.getRawGlyphMap = () => glyphMap;
    IconComponent.getFontFamily = () => primaryFontFamily;
    IconComponent.loadFont = () => Font.loadAsync(fontMap);
    IconComponent.font = fontMap;
    IconComponent.hasIcon = (iconName) =>
        Object.prototype.hasOwnProperty.call(glyphMap, iconName);

    return IconComponent;
}

export function createIconSet(glyphMap, fontName, expoAssetId) {
    return buildHybridIconSet({
        displayName: `Icon(${fontName})`,
        svgFamilyKey: null,
        glyphMap: glyphMap || {},
        primaryFontFamily: fontName,
        legacyFontFamily: null,
        fontAsset: expoAssetId,
    });
}

export const Ionicons = buildHybridIconSet({
    displayName: 'Ionicons',
    svgFamilyKey: 'Ionicons',
    glyphMap: ioniconsGlyphMap,
    primaryFontFamily: 'PlayRaveIonicons',
    legacyFontFamily: 'ionicons',
    fontAsset: ioniconsFontAsset,
});

export const Feather = buildHybridIconSet({
    displayName: 'Feather',
    svgFamilyKey: 'Feather',
    glyphMap: featherGlyphMap,
    primaryFontFamily: 'PlayRaveFeather',
    legacyFontFamily: 'feather',
    fontAsset: featherFontAsset,
});

export const MaterialCommunityIcons = buildHybridIconSet({
    displayName: 'MaterialCommunityIcons',
    svgFamilyKey: 'MaterialCommunityIcons',
    glyphMap: mciGlyphMap,
    primaryFontFamily: 'PlayRaveMaterialCommunity',
    legacyFontFamily: 'material-community',
    fontAsset: mciFontAsset,
});

export default {
    Ionicons,
    Feather,
    MaterialCommunityIcons,
    createIconSet,
    DEFAULT_ICON_SIZE,
    DEFAULT_ICON_COLOR,
};
