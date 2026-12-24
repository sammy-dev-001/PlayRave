import React, { useEffect, useRef, useMemo, useState } from 'react';
import {
    View,
    Modal,
    StyleSheet,
    TouchableWithoutFeedback,
    Animated,
    Easing,
    Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import NeonText from './NeonText';
import GlassView from './GlassView';
import { TactilePressable } from './MotionPrimitives';
import { useThemeVisuals } from '../context/ThemeContext';

const USE_NATIVE_DRIVER = Platform.OS !== 'web';

const ConfirmModal = ({
    visible,
    title = 'CONFIRM',
    message,
    onCancel,
    onConfirm,
    confirmText = 'CONFIRM',
    cancelText = 'CANCEL',
    confirmVariant = 'primary',
    variant = 'default',
    icon = null,
}) => {
    const { theme, COLORS, reduceMotion } = useThemeVisuals();
    const isGlass = Boolean(theme?.isGlass);
    const styles = useMemo(() => getStyles(COLORS, isGlass), [COLORS, isGlass]);

    const isDanger = variant === 'danger' || confirmVariant === 'danger';
    const [rendered, setRendered] = useState(Boolean(visible));

    const slideAnim = useRef(new Animated.Value(32)).current;
    const fadeAnim = useRef(new Animated.Value(0)).current;
    const scaleAnim = useRef(new Animated.Value(0.95)).current;
    const pulseAnim = useRef(new Animated.Value(1)).current;

    useEffect(() => {
        if (visible) {
            setRendered(true);
            if (reduceMotion) {
                fadeAnim.setValue(1);
                slideAnim.setValue(0);
                scaleAnim.setValue(1);
                pulseAnim.setValue(1);
                return undefined;
            }

            slideAnim.setValue(32);
            fadeAnim.setValue(0);
            scaleAnim.setValue(0.95);

            const enter = Animated.parallel([
                Animated.timing(fadeAnim, {
                    toValue: 1,
                    duration: 210,
                    easing: Easing.out(Easing.cubic),
                    useNativeDriver: USE_NATIVE_DRIVER,
                }),
                Animated.spring(slideAnim, {
                    toValue: 0,
                    friction: 8,
                    tension: 70,
                    useNativeDriver: USE_NATIVE_DRIVER,
                }),
                Animated.spring(scaleAnim, {
                    toValue: 1,
                    friction: 8,
                    tension: 70,
                    useNativeDriver: USE_NATIVE_DRIVER,
                }),
            ]);
            enter.start();

            const loop = Animated.loop(
                Animated.sequence([
                    Animated.timing(pulseAnim, {
                        toValue: 1.07,
                        duration: 950,
                        easing: Easing.inOut(Easing.sin),
                        useNativeDriver: USE_NATIVE_DRIVER,
                    }),
                    Animated.timing(pulseAnim, {
                        toValue: 1,
                        duration: 950,
                        easing: Easing.inOut(Easing.sin),
                        useNativeDriver: USE_NATIVE_DRIVER,
                    }),
                ])
            );
            loop.start();

            return () => {
                enter.stop();
                loop.stop();
            };
        }

        if (!rendered) return undefined;

        if (reduceMotion) {
            setRendered(false);
            return undefined;
        }

        const exit = Animated.parallel([
            Animated.timing(fadeAnim, {
                toValue: 0,
                duration: 160,
                easing: Easing.in(Easing.cubic),
                useNativeDriver: USE_NATIVE_DRIVER,
            }),
            Animated.timing(slideAnim, {
                toValue: 20,
                duration: 160,
                easing: Easing.in(Easing.cubic),
                useNativeDriver: USE_NATIVE_DRIVER,
            }),
            Animated.timing(scaleAnim, {
                toValue: 0.96,
                duration: 160,
                easing: Easing.in(Easing.cubic),
                useNativeDriver: USE_NATIVE_DRIVER,
            }),
        ]);
        exit.start(({ finished }) => {
            if (finished) setRendered(false);
        });
        return () => exit.stop();
    }, [visible, rendered, reduceMotion, slideAnim, fadeAnim, scaleAnim, pulseAnim]);

    if (!rendered) return null;

    const iconName = icon || (isDanger ? 'warning-outline' : 'help-circle-outline');
    const iconColor = isDanger ? '#FF453A' : COLORS.neonCyan;
    const confirmColor = isDanger ? '#FF453A' : COLORS.neonCyan;

    return (
        <Modal
            visible={rendered}
            transparent
            animationType="none"
            onRequestClose={onCancel}
            statusBarTranslucent
        >
            <TouchableWithoutFeedback onPress={onCancel}>
                <Animated.View style={[styles.overlay, { opacity: fadeAnim }]}>
                    <TouchableWithoutFeedback>
                        <Animated.View
                            style={[
                                styles.modalWrap,
                                {
                                    transform: [
                                        { translateY: slideAnim },
                                        { scale: scaleAnim },
                                    ],
                                },
                            ]}
                        >
                            <GlassView
                                material="sheet"
                                variant={isDanger ? 'danger' : 'default'}
                                ambientLight
                                radius={24}
                                style={[
                                    styles.modalContent,
                                    !isGlass && isDanger && styles.dangerBorder,
                                ]}
                            >
                                {/* Icon */}
                                <Animated.View style={[styles.iconContainer, !reduceMotion && { transform: [{ scale: pulseAnim }] }]}>
                                    <View style={[styles.iconCircle, { borderColor: iconColor, backgroundColor: `${iconColor}18` }]}>
                                        <Ionicons name={iconName} size={34} color={iconColor} />
                                    </View>
                                </Animated.View>

                                {/* Title */}
                                <NeonText
                                    size={22}
                                    weight="bold"
                                    glow={!isGlass}
                                    color={isDanger ? '#FF453A' : COLORS.neonCyan}
                                    style={styles.title}
                                >
                                    {title}
                                </NeonText>

                                {/* Divider */}
                                <View style={[styles.divider, { backgroundColor: isDanger ? '#FF453A44' : `${COLORS.neonCyan}44` }]} />

                                {/* Message */}
                                <NeonText size={15} color={isGlass ? COLORS.textSecondary : COLORS.textMuted} style={styles.messageText}>
                                    {message}
                                </NeonText>

                                {/* Buttons */}
                                <View style={styles.buttonRow}>
                                    <TactilePressable
                                        style={[styles.btn, styles.cancelBtn]}
                                        onPress={onCancel}
                                        scaleTo={0.95}
                                        haptic="light"
                                        glassHighlight={isGlass}
                                        highlightRadius={14}
                                        accessibilityLabel={cancelText}
                                    >
                                        <NeonText size={14} weight="bold" color={COLORS.textMuted}>
                                            {cancelText}
                                        </NeonText>
                                    </TactilePressable>

                                    <TactilePressable
                                        style={[styles.btn, styles.confirmBtn, { borderColor: confirmColor, backgroundColor: `${confirmColor}22` }]}
                                        onPress={onConfirm}
                                        scaleTo={0.95}
                                        haptic="medium"
                                        glassHighlight={isGlass}
                                        highlightRadius={14}
                                        accessibilityLabel={confirmText}
                                    >
                                        <NeonText size={14} weight="bold" color={confirmColor} glow={!isGlass}>
                                            {confirmText}
                                        </NeonText>
                                    </TactilePressable>
                                </View>
                            </GlassView>
                        </Animated.View>
                    </TouchableWithoutFeedback>
                </Animated.View>
            </TouchableWithoutFeedback>
        </Modal>
    );
};

const getStyles = (COLORS, isGlass) => StyleSheet.create({
    overlay: {
        flex: 1,
        backgroundColor: isGlass ? 'rgba(4, 8, 18, 0.62)' : 'rgba(0, 0, 0, 0.88)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 24,
    },
    modalWrap: {
        width: '100%',
        maxWidth: 360,
    },
    modalContent: {
        backgroundColor: '#13131F',
        borderRadius: 24,
        paddingHorizontal: 28,
        paddingTop: 32,
        paddingBottom: 28,
        width: '100%',
        alignItems: 'center',
        borderWidth: isGlass ? 0 : 1.5,
        borderColor: COLORS.electricPurple || '#B14EFF',
        ...(isGlass
            ? {}
            : {
                shadowColor: COLORS.electricPurple || '#B14EFF',
                shadowOffset: { width: 0, height: 0 },
                shadowOpacity: 0.45,
                shadowRadius: 20,
                elevation: 20,
            }),
    },
    dangerBorder: {
        borderColor: '#FF453A',
        shadowColor: '#FF453A',
    },
    iconContainer: {
        marginBottom: 18,
    },
    iconCircle: {
        width: 72,
        height: 72,
        borderRadius: 36,
        borderWidth: 2,
        alignItems: 'center',
        justifyContent: 'center',
    },
    title: {
        textAlign: 'center',
        letterSpacing: 2,
        marginBottom: 14,
    },
    divider: {
        width: '60%',
        height: 1.5,
        borderRadius: 1,
        marginBottom: 16,
    },
    messageText: {
        textAlign: 'center',
        lineHeight: 22,
        marginBottom: 28,
    },
    buttonRow: {
        flexDirection: 'row',
        gap: 12,
        width: '100%',
    },
    btn: {
        flex: 1,
        paddingVertical: 14,
        borderRadius: 14,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1.5,
    },
    cancelBtn: {
        backgroundColor: 'rgba(255,255,255,0.06)',
        borderColor: 'rgba(255,255,255,0.16)',
    },
    confirmBtn: {
        // background and border set inline per variant
    },
});

export default ConfirmModal;
