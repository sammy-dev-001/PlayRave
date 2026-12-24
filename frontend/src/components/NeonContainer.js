import React, { useEffect, useMemo, useRef } from 'react';
import {
    Animated,
    Easing,
    View,
    StyleSheet,
    Platform,
    StatusBar,
    ScrollView,
    useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useThemeVisuals } from '../context/ThemeContext';
import ThemeBackground from './ThemeBackground';
import MuteButton from './MuteButton';
import BackButton from './BackButton';

const NeonContainer = ({
    children,
    style,
    rootStyle,
    showMuteButton = true,
    showBackButton = false,
    onBackPress = null,
    scrollable = false,
    hideBackground = false,
    disableEntrance = false,
}) => {
    const { theme, COLORS, reduceMotion } = useThemeVisuals();
    const insets = useSafeAreaInsets();
    const { width: screenWidth } = useWindowDimensions();
    const styles = useMemo(() => getStyles(COLORS, theme, insets), [COLORS, theme, insets]);
    const shouldAnimate = !reduceMotion && !disableEntrance;
    const entranceOpacity = useRef(new Animated.Value(shouldAnimate ? 0 : 1)).current;
    const entranceY = useRef(new Animated.Value(shouldAnimate ? 8 : 0)).current;

    useEffect(() => {
        if (!shouldAnimate) {
            entranceOpacity.setValue(1);
            entranceY.setValue(0);
            return undefined;
        }
        const anim = Animated.parallel([
            Animated.timing(entranceOpacity, {
                toValue: 1,
                duration: 190,
                easing: Easing.out(Easing.cubic),
                useNativeDriver: Platform.OS !== 'web',
            }),
            Animated.timing(entranceY, {
                toValue: 0,
                duration: 190,
                easing: Easing.out(Easing.cubic),
                useNativeDriver: Platform.OS !== 'web',
            }),
        ]);
        anim.start();
        return () => anim.stop();
    }, [shouldAnimate, entranceOpacity, entranceY]);

    // Responsive padding
    const getPadding = () => {
        if (screenWidth < 375) return 12;
        if (screenWidth >= 768) return 32;
        return 20;
    };

    const padding = getPadding();

    // Separate overlays (like InGameOverlay) from scrollable/normal content
    // so they are always pinned to the full-viewport root and never trapped or scrolled inside a ScrollView.
    const contentChildren = [];
    const overlayChildren = [];

    const extractOverlays = (nodes) => {
        React.Children.forEach(nodes, (child) => {
            if (!React.isValidElement(child)) {
                contentChildren.push(child);
                return;
            }
            if (child.type === React.Fragment) {
                extractOverlays(child.props.children);
            } else if (
                child.type?.isOverlay ||
                child.props?.isOverlay ||
                child.type?.displayName === 'InGameOverlay' ||
                child.type?.name === 'InGameOverlay'
            ) {
                overlayChildren.push(child);
            } else {
                contentChildren.push(child);
            }
        });
    };

    extractOverlays(children);

    const content = scrollable ? (
        <ScrollView
            style={styles.scrollView}
            contentContainerStyle={[styles.scrollContent, { paddingHorizontal: padding }, style]}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
        >
            {contentChildren}
        </ScrollView>
    ) : (
        <View style={[styles.container, { padding }, style]}>
            {contentChildren}
        </View>
    );

    return (
        <View style={[styles.rootContainer, rootStyle]}>
            <StatusBar barStyle="light-content" backgroundColor={COLORS.deepNightBlack} />
            {!hideBackground && <ThemeBackground />}
            {showBackButton && <BackButton onPress={onBackPress} />}
            {showMuteButton && <MuteButton />}
            <View style={styles.safeArea}>
                {shouldAnimate ? (
                    <Animated.View
                        style={[
                            styles.entranceWrap,
                            {
                                opacity: entranceOpacity,
                                transform: [{ translateY: entranceY }],
                            },
                        ]}
                    >
                        {content}
                    </Animated.View>
                ) : (
                    content
                )}
            </View>
            {overlayChildren}
        </View>
    );
};

const getStyles = (COLORS, theme, insets) => StyleSheet.create({
    rootContainer: {
        flex: 1,
        ...Platform.select({
            web: { height: '100%', minHeight: 0, maxHeight: '100%', overflow: 'hidden' },
            default: { flex: 1 },
        }),
        // Glass themes: ThemeBackground renders the atmospheric canvas, so keep root transparent.
        // All other themes: fill with the deep background colour.
        backgroundColor: (theme?.canvasTransparent || theme?.isGlass) ? 'transparent' : COLORS.deepNightBlack,
    },
    safeArea: {
        flex: 1,
        minHeight: 0,
        paddingTop: insets.top,
        paddingBottom: insets.bottom,
        paddingLeft: insets.left,
        paddingRight: insets.right,
    },
    entranceWrap: {
        flex: 1,
        minHeight: 0,
    },
    scrollView: {
        flex: 1,
        minHeight: 0,
        ...Platform.select({ web: { height: '100%' }, default: {} }),
    },
    scrollContent: {
        flexGrow: 1,
        paddingTop: 60,    // Account for back button
        paddingBottom: 100, // Extra space for nav bar clearance
    },
    container: {
        flex: 1,
        paddingTop: 60,   // Account for back button
        paddingBottom: Platform.OS === 'ios' ? 100 : 80,
    },
});

export default NeonContainer;
