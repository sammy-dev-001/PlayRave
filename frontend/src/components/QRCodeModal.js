import React, { useState, useMemo } from 'react';
import {
    View,
    Modal,
    StyleSheet,
    TouchableOpacity,
    TouchableWithoutFeedback,
    Platform,
    Share,
} from 'react-native';
import Svg, { Rect, Path } from 'react-native-svg';
import qrcode from 'qrcode-generator';
import * as Clipboard from 'expo-clipboard';
import { Ionicons } from '@expo/vector-icons';
import NeonText from './NeonText';
import GlassView from './GlassView';
import { useThemeVisuals } from '../context/ThemeContext';
import SoundService from '../services/SoundService';
import HapticService from '../services/HapticService';

const DEFAULT_WEB_ORIGIN = 'https://play-rave.vercel.app';

/**
 * Pure-JS SVG QR matrix — works identically on iOS, Android and Web with zero
 * native dependencies (100% OTA compatible).
 */
const QRMatrix = ({ value, size = 188 }) => {
    const pathData = useMemo(() => {
        if (!value) return null;
        try {
            const qr = qrcode(0, 'M');
            qr.addData(value);
            qr.make();
            const count = qr.getModuleCount();
            const quiet = 4;
            const total = count + quiet * 2;
            const parts = [];
            for (let r = 0; r < count; r++) {
                for (let c = 0; c < count; c++) {
                    if (qr.isDark(r, c)) {
                        parts.push(`M${c + quiet},${r + quiet}h1v1h-1z`);
                    }
                }
            }
            return { total, d: parts.join('') };
        } catch (err) {
            console.warn('[QRCodeModal] Failed to encode QR value:', err);
            return null;
        }
    }, [value]);

    if (!pathData) return null;

    return (
        <View style={[stylesStatic.qrFrame, { width: size + 20, height: size + 20 }]}>
            <Svg width={size} height={size} viewBox={`0 0 ${pathData.total} ${pathData.total}`}>
                <Rect x={0} y={0} width={pathData.total} height={pathData.total} fill="#FFFFFF" />
                <Path d={pathData.d} fill="#0B1020" />
            </Svg>
        </View>
    );
};

const MODE_COPY = {
    poll: {
        title: 'SHARE LIVE POLL',
        hint: 'Scan with a camera or enter the code in Live Poll → Join',
        sharePrefix: 'Vote now in my PlayRave Live Poll!',
    },
    wheel: {
        title: 'SHARE SPIN WHEEL',
        hint: 'Scan with a camera or enter the code in Spin & Win → Join',
        sharePrefix: 'Watch the PlayRave Spin & Win wheel live!',
    },
    default: {
        title: 'INVITE FRIENDS',
        hint: 'Scan with a camera or enter the room code on the Join screen',
        sharePrefix: 'Join my PlayRave party!',
    },
};

const QRCodeModal = ({ visible, onClose, roomId, baseUrl = '', mode = '' }) => {
    const { COLORS, theme } = useThemeVisuals();
    const isGlass = Boolean(theme?.isGlass);
    const isLight = theme?.id === 'cyber';
    const styles = useMemo(() => getStyles(COLORS, isGlass, isLight), [COLORS, isGlass, isLight]);
    const [copied, setCopied] = useState(false);

    const copy = MODE_COPY[mode] || MODE_COPY.default;

    const joinUrl = useMemo(() => {
        if (!roomId) return '';
        const origin =
            baseUrl ||
            (Platform.OS === 'web' && typeof window !== 'undefined' && window.location?.origin
                ? window.location.origin
                : DEFAULT_WEB_ORIGIN);
        const modeQuery = mode ? `&mode=${encodeURIComponent(mode)}` : '';
        return `${origin}?join=${encodeURIComponent(roomId)}${modeQuery}`;
    }, [roomId, baseUrl, mode]);

    const handleCopyLink = async () => {
        if (!joinUrl) return;
        SoundService.playButtonClick();
        HapticService.selection();
        try {
            if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard) {
                await navigator.clipboard.writeText(joinUrl);
            } else {
                await Clipboard.setStringAsync(joinUrl);
            }
            setCopied(true);
            setTimeout(() => setCopied(false), 2200);
        } catch (err) {
            console.warn('[QRCodeModal] Clipboard copy failed:', err);
        }
    };

    const handleShare = async () => {
        if (!joinUrl) return;
        SoundService.playButtonClick();
        HapticService.buttonTap();
        const message = `${copy.sharePrefix}\n\nCode: ${roomId}\n${joinUrl}`;
        try {
            if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.share) {
                await navigator.share({ title: copy.title, text: `${copy.sharePrefix} Code: ${roomId}`, url: joinUrl });
            } else if (Platform.OS === 'web') {
                await handleCopyLink();
            } else {
                await Share.share({ message, title: copy.title });
            }
        } catch {
            // User cancelled share sheet — ignore
        }
    };

    return (
        <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
            <TouchableWithoutFeedback onPress={onClose}>
                <View style={styles.overlay}>
                    <TouchableWithoutFeedback>
                        <GlassView material="sheet" radius={24} style={styles.modalContent}>
                            <View style={styles.header}>
                                <NeonText size={18} weight="bold" color={COLORS.neonCyan}>
                                    {copy.title}
                                </NeonText>
                                <TouchableOpacity
                                    onPress={onClose}
                                    style={styles.closeButton}
                                    activeOpacity={0.7}
                                    accessibilityRole="button"
                                    accessibilityLabel="Close share modal"
                                >
                                    <Ionicons name="close" size={20} color={COLORS.textSecondary} />
                                </TouchableOpacity>
                            </View>

                            {/* Scannable QR Code */}
                            <View style={styles.qrSection}>
                                {joinUrl ? (
                                    <QRMatrix value={joinUrl} size={188} />
                                ) : (
                                    <View style={styles.qrPlaceholder}>
                                        <NeonText size={12} color={COLORS.textMuted}>
                                            Generating code...
                                        </NeonText>
                                    </View>
                                )}
                            </View>

                            {/* Room Code Pill */}
                            <View style={styles.codeStrip}>
                                <NeonText size={10} weight="bold" color={COLORS.textMuted} style={styles.codeLabel}>
                                    CODE
                                </NeonText>
                                <NeonText size={28} weight="bold" color={COLORS.limeGlow || COLORS.neonCyan} style={styles.codeValue}>
                                    {roomId || '----'}
                                </NeonText>
                            </View>

                            {/* URL preview */}
                            <View style={styles.linkBox}>
                                <NeonText size={11} color={COLORS.textSecondary} numberOfLines={1} ellipsizeMode="middle">
                                    {joinUrl || '—'}
                                </NeonText>
                            </View>

                            {/* Copy & Share buttons */}
                            <View style={styles.buttonRow}>
                                <TouchableOpacity
                                    style={[styles.primaryBtn, copied && styles.copiedBtn]}
                                    onPress={handleCopyLink}
                                    activeOpacity={0.85}
                                >
                                    <Ionicons
                                        name={copied ? 'checkmark-circle' : 'copy-outline'}
                                        size={16}
                                        color={COLORS.onAccent}
                                    />
                                    <NeonText size={13} weight="bold" color={COLORS.onAccent}>
                                        {copied ? 'COPIED' : 'COPY LINK'}
                                    </NeonText>
                                </TouchableOpacity>

                                <TouchableOpacity
                                    style={styles.secondaryBtn}
                                    onPress={handleShare}
                                    activeOpacity={0.85}
                                >
                                    <Ionicons name="share-outline" size={16} color={COLORS.white} />
                                    <NeonText size={13} weight="bold" color={COLORS.white}>
                                        SHARE
                                    </NeonText>
                                </TouchableOpacity>
                            </View>

                            <NeonText size={11} color={COLORS.textMuted} style={styles.hint}>
                                {copy.hint}
                            </NeonText>
                        </GlassView>
                    </TouchableWithoutFeedback>
                </View>
            </TouchableWithoutFeedback>
        </Modal>
    );
};

const stylesStatic = StyleSheet.create({
    qrFrame: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 10,
        alignItems: 'center',
        justifyContent: 'center',
    },
});

const getStyles = (COLORS, isGlass, isLight) =>
    StyleSheet.create({
        overlay: {
            flex: 1,
            backgroundColor: isGlass ? 'rgba(4, 8, 18, 0.62)' : 'rgba(0, 0, 0, 0.82)',
            justifyContent: 'center',
            alignItems: 'center',
            padding: 20,
        },
        modalContent: {
            backgroundColor: isLight ? '#FFFFFF' : '#111827',
            borderRadius: 24,
            padding: 22,
            width: '100%',
            maxWidth: 360,
            borderWidth: 1,
            borderColor: isLight ? 'rgba(15, 23, 42, 0.12)' : 'rgba(255, 255, 255, 0.16)',
            alignItems: 'center',
        },
        header: {
            width: '100%',
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 16,
        },
        closeButton: {
            width: 34,
            height: 34,
            borderRadius: 17,
            backgroundColor: isLight ? 'rgba(15, 23, 42, 0.06)' : 'rgba(255, 255, 255, 0.08)',
            alignItems: 'center',
            justifyContent: 'center',
        },
        qrSection: {
            marginBottom: 14,
            alignItems: 'center',
            justifyContent: 'center',
        },
        qrPlaceholder: {
            width: 188,
            height: 188,
            borderRadius: 16,
            backgroundColor: isLight ? 'rgba(15, 23, 42, 0.05)' : 'rgba(255, 255, 255, 0.05)',
            alignItems: 'center',
            justifyContent: 'center',
        },
        codeStrip: {
            flexDirection: 'row',
            alignItems: 'baseline',
            gap: 10,
            marginBottom: 10,
        },
        codeLabel: {
            letterSpacing: 2,
        },
        codeValue: {
            letterSpacing: 6,
        },
        linkBox: {
            width: '100%',
            backgroundColor: isLight ? 'rgba(15, 23, 42, 0.05)' : 'rgba(255, 255, 255, 0.06)',
            borderRadius: 10,
            paddingHorizontal: 12,
            paddingVertical: 9,
            borderWidth: 1,
            borderColor: isLight ? 'rgba(15, 23, 42, 0.1)' : 'rgba(255, 255, 255, 0.1)',
            marginBottom: 14,
        },
        buttonRow: {
            width: '100%',
            flexDirection: 'row',
            gap: 10,
            marginBottom: 12,
        },
        primaryBtn: {
            flex: 1,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 6,
            backgroundColor: COLORS.limeGlow || COLORS.neonCyan,
            paddingVertical: 12,
            borderRadius: 12,
        },
        copiedBtn: {
            backgroundColor: COLORS.success || '#34D399',
        },
        secondaryBtn: {
            flex: 1,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 6,
            backgroundColor: isLight ? 'rgba(15, 23, 42, 0.08)' : 'rgba(255, 255, 255, 0.1)',
            borderWidth: 1,
            borderColor: isLight ? 'rgba(15, 23, 42, 0.15)' : 'rgba(255, 255, 255, 0.18)',
            paddingVertical: 12,
            borderRadius: 12,
        },
        hint: {
            textAlign: 'center',
            lineHeight: 16,
        },
    });

export default QRCodeModal;
