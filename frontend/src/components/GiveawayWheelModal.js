import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
    View,
    StyleSheet,
    Modal,
    TouchableOpacity,
    Animated,
    Easing,
    TextInput,
    ScrollView,
    Platform,
    Share,
    KeyboardAvoidingView,
    useWindowDimensions,
} from 'react-native';
import Svg, { G, Path, Circle, Text as SvgText } from 'react-native-svg';
import * as Clipboard from 'expo-clipboard';
import { Ionicons } from '@expo/vector-icons';
import NeonText from './NeonText';
import GlassView from './GlassView';
import QRCodeModal from './QRCodeModal';
import GameIcon from './GameIcon';
import { useThemeVisuals } from '../context/ThemeContext';
import SocketService from '../services/socket';
import SoundService from '../services/SoundService';
import HapticService from '../services/HapticService';

// Balanced, vibrant palette that keeps white slice labels legible across all 4 themes
const WHEEL_COLORS = [
    '#E11D48', // Rose
    '#0284C7', // Sky
    '#7C3AED', // Violet
    '#059669', // Emerald
    '#D97706', // Amber
    '#DB2777', // Pink
    '#2563EB', // Cobalt
    '#0D9488', // Teal
    '#EA580C', // Orange
    '#4F46E5', // Indigo
    '#16A34A', // Green
    '#9333EA', // Purple
];

const DEFAULT_WEB_ORIGIN = 'https://play-rave.vercel.app';
const MAX_NAMES = 40;

const polarToCartesian = (cx, cy, r, angleDeg) => {
    const rad = ((angleDeg - 90) * Math.PI) / 180;
    return {
        x: cx + r * Math.cos(rad),
        y: cy + r * Math.sin(rad),
    };
};

const describeSlice = (cx, cy, r, startDeg, endDeg) => {
    const start = polarToCartesian(cx, cy, r, startDeg);
    const end = polarToCartesian(cx, cy, r, endDeg);
    const largeArc = endDeg - startDeg > 180 ? 1 : 0;
    return `M ${cx} ${cy} L ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${r} ${r} 0 ${largeArc} 1 ${end.x.toFixed(2)} ${end.y.toFixed(2)} Z`;
};

const truncateLabel = (name, count) => {
    const maxLen = count > 10 ? 7 : count > 6 ? 10 : 13;
    if (name.length <= maxLen) return name;
    return `${name.slice(0, maxLen - 1)}…`;
};

const WheelSvg = React.memo(({ names, size }) => {
    const cx = 100;
    const cy = 100;
    const outerR = 96;
    const count = names.length;

    if (count === 0) {
        return (
            <Svg width={size} height={size} viewBox="0 0 200 200">
                <Circle cx={cx} cy={cy} r={outerR} fill="rgba(15, 23, 42, 0.72)" />
                {[0, 60, 120, 180, 240, 300].map((deg) => {
                    const edge = polarToCartesian(cx, cy, outerR, deg);
                    return (
                        <Path
                            key={deg}
                            d={`M ${cx} ${cy} L ${edge.x.toFixed(2)} ${edge.y.toFixed(2)}`}
                            stroke="rgba(255,255,255,0.14)"
                            strokeWidth={1.1}
                            strokeDasharray="4,4"
                        />
                    );
                })}
                <Circle
                    cx={cx}
                    cy={cy}
                    r={outerR - 0.5}
                    fill="none"
                    stroke="rgba(255,255,255,0.32)"
                    strokeWidth={1.5}
                />
            </Svg>
        );
    }

    const sliceDeg = 360 / count;
    const fontSize = count > 12 ? 7 : count > 8 ? 8.5 : count > 5 ? 10 : 11.5;

    return (
        <Svg width={size} height={size} viewBox="0 0 200 200">
            {count === 1 ? (
                <G>
                    <Circle cx={cx} cy={cy} r={outerR} fill={WHEEL_COLORS[0]} />
                    <SvgText
                        x={cx}
                        y={56}
                        fill="#FFFFFF"
                        fontFamily={Platform.OS === 'web' ? 'Outfit, system-ui, -apple-system, sans-serif' : 'Outfit'}
                        fontSize={13}
                        fontWeight="700"
                        textAnchor="middle"
                        alignmentBaseline="central"
                    >
                        {truncateLabel(names[0], 1)}
                    </SvgText>
                </G>
            ) : (
                names.map((name, i) => {
                    const startDeg = i * sliceDeg;
                    const endDeg = (i + 1) * sliceDeg;
                    const midDeg = startDeg + sliceDeg / 2;
                    const fill = WHEEL_COLORS[i % WHEEL_COLORS.length];
                    const peg = polarToCartesian(cx, cy, outerR - 4.5, startDeg);

                    // Radial label pointing outward from center (midDeg - 90 maps top=0deg to SVG +X axis)
                    const labelRot = midDeg - 90;
                    const flip = labelRot > 90 && labelRot < 270;
                    const textAngle = flip ? labelRot + 180 : labelRot;
                    const labelPos = polarToCartesian(cx, cy, 62, midDeg);

                    return (
                        <G key={`${i}-${name}`}>
                            <Path
                                d={describeSlice(cx, cy, outerR, startDeg, endDeg)}
                                fill={fill}
                                stroke="rgba(255,255,255,0.28)"
                                strokeWidth={1.1}
                            />
                            {/* Rim peg at every slice divider */}
                            <Circle cx={peg.x} cy={peg.y} r={2.3} fill="#FFFFFF" opacity={0.85} />
                            <SvgText
                                x={labelPos.x}
                                y={labelPos.y}
                                fill="#FFFFFF"
                                fontFamily={Platform.OS === 'web' ? 'Outfit, system-ui, -apple-system, sans-serif' : 'Outfit'}
                                fontSize={fontSize}
                                fontWeight="700"
                                textAnchor="middle"
                                alignmentBaseline="central"
                                transform={`rotate(${textAngle}, ${labelPos.x.toFixed(2)}, ${labelPos.y.toFixed(2)})`}
                            >
                                {truncateLabel(name, count)}
                            </SvgText>
                        </G>
                    );
                })
            )}
            {/* Subtle glossy rim stroke */}
            <Circle
                cx={cx}
                cy={cy}
                r={outerR - 0.5}
                fill="none"
                stroke="rgba(255,255,255,0.45)"
                strokeWidth={1.5}
            />
        </Svg>
    );
});

const GiveawayWheelModal = ({ visible, onClose, initialRoomId = null }) => {
    const { COLORS, theme, reduceMotion } = useThemeVisuals();
    const isGlass = Boolean(theme?.isGlass);
    const isLight = theme?.id === 'cyber';
    const styles = useMemo(() => getStyles(COLORS, isGlass, isLight), [COLORS, isGlass, isLight]);
    const { width: screenW, height: screenH } = useWindowDimensions();

    const wheelSize = Math.min(248, Math.max(196, Math.floor(Math.min(screenW - 96, screenH * 0.3))));

    const [activeTab, setActiveTab] = useState(initialRoomId ? 'join' : 'host');
    const [hostCode, setHostCode] = useState('');
    const [joinedCode, setJoinedCode] = useState(initialRoomId ? String(initialRoomId).trim().toUpperCase() : '');
    const [joinInput, setJoinInput] = useState(initialRoomId ? String(initialRoomId).trim().toUpperCase() : '');
    const [joinError, setJoinError] = useState('');
    const [isJoining, setIsJoining] = useState(false);

    const [socketOnline, setSocketOnline] = useState(SocketService.isConnected());
    const [names, setNames] = useState([]);
    const [newName, setNewName] = useState('');
    const [isSpinning, setIsSpinning] = useState(false);
    const [winner, setWinner] = useState(null); // { name, index, color }
    const [history, setHistory] = useState([]);
    const [showQR, setShowQR] = useState(false);
    const [copied, setCopied] = useState(false);
    const [statusNotice, setStatusNotice] = useState('');

    const spinAnim = useRef(new Animated.Value(0)).current;
    const tickerAnim = useRef(new Animated.Value(0)).current;
    const currentAngleRef = useRef(0);
    const tickTimeoutsRef = useRef([]);
    const lastSpinIdRef = useRef(0);
    const namesRef = useRef(names);
    namesRef.current = names;
    const hostCodeRef = useRef(hostCode);
    hostCodeRef.current = hostCode;
    const joinedCodeRef = useRef(joinedCode);
    joinedCodeRef.current = joinedCode;
    const activeTabRef = useRef(activeTab);
    activeTabRef.current = activeTab;

    const isHosting = activeTab === 'host';
    const activeCode = isHosting ? hostCode : joinedCode;

    const clearTickTimers = useCallback(() => {
        tickTimeoutsRef.current.forEach((t) => clearTimeout(t));
        tickTimeoutsRef.current = [];
    }, []);

    // Track deep-link open
    useEffect(() => {
        if (initialRoomId) {
            const clean = String(initialRoomId).trim().toUpperCase();
            setActiveTab('join');
            setJoinInput(clean);
            setJoinedCode(clean);
            setJoinError('');
        }
    }, [initialRoomId]);

    // Clean up pending tick timers on hide / unmount
    useEffect(() => {
        if (!visible) clearTickTimers();
        return clearTickTimers;
    }, [visible, clearTickTimers]);

    // Track live socket state and kick connect() if needed
    useEffect(() => {
        if (!visible) return undefined;
        if (!SocketService.isConnected()) SocketService.connect();
        return SocketService.onConnectionStateChange((state) => {
            setSocketOnline(state === 'connected');
        });
    }, [visible]);

    const runSpinAnimation = useCallback(
        ({ names: spinNames, winningIndex, winnerName, extraRotations = 7, jitter = 0, durationMs = 4600 }) => {
            const list = Array.isArray(spinNames) && spinNames.length ? spinNames : namesRef.current;
            const count = Math.max(1, list.length);
            const sliceDeg = 360 / count;
            const resolvedIndex = Math.min(count - 1, Math.max(0, winningIndex));
            const resolvedName = winnerName || list[resolvedIndex];
            const resolvedColor = WHEEL_COLORS[resolvedIndex % WHEEL_COLORS.length];

            clearTickTimers();
            setNames(list);
            setIsSpinning(true);
            setWinner(null);
            setStatusNotice('');

            // Center of slice `i` starts at `(i + 0.5) * sliceDeg` clockwise from top (0deg).
            // Rotating the wheel clockwise by `R` places slice `i`'s center under the top pointer
            // when `(R + (i + 0.5) * sliceDeg) ≡ 0 (mod 360)`.
            const targetMod = (360 - ((resolvedIndex + 0.5 + jitter) * sliceDeg) % 360 + 360) % 360;
            const currentMod = ((currentAngleRef.current % 360) + 360) % 360;
            const deltaMod = (targetMod - currentMod + 360) % 360;

            if (reduceMotion) {
                const finalAngle = currentAngleRef.current + deltaMod;
                currentAngleRef.current = finalAngle;
                spinAnim.setValue(finalAngle);
                setIsSpinning(false);
                setWinner({ name: resolvedName, index: resolvedIndex, color: resolvedColor });
                setHistory((prev) => [resolvedName, ...prev].slice(0, 6));
                HapticService.celebration();
                SoundService.playWinner();
                return;
            }

            const totalDelta = extraRotations * 360 + deltaMod;
            const targetRotation = currentAngleRef.current + totalDelta;
            const startAngle = currentAngleRef.current;

            // Schedule decelerating ticks matched to the cubic ease-out curve so pegs click naturally
            const tickCount = Math.min(34, Math.max(16, Math.round(totalDelta / Math.max(sliceDeg, 45))));
            for (let i = 1; i <= tickCount; i++) {
                // Invert ease-out cubic: p = 1 - (1 - t)^3  =>  t = 1 - (1 - p)^(1/3)
                const progress = i / (tickCount + 1);
                const delay = Math.round((1 - Math.pow(1 - progress, 1 / 3)) * (durationMs - 140));
                const timer = setTimeout(() => {
                    SoundService.playTick();
                    HapticService.selection();
                    Animated.sequence([
                        Animated.timing(tickerAnim, {
                            toValue: -18,
                            duration: 38,
                            useNativeDriver: Platform.OS !== 'web',
                        }),
                        Animated.timing(tickerAnim, {
                            toValue: 0,
                            duration: 55,
                            useNativeDriver: Platform.OS !== 'web',
                        }),
                    ]).start();
                }, delay);
                tickTimeoutsRef.current.push(timer);
            }

            spinAnim.setValue(startAngle);
            Animated.timing(spinAnim, {
                toValue: targetRotation,
                duration: durationMs,
                easing: Easing.out(Easing.cubic),
                useNativeDriver: Platform.OS !== 'web',
            }).start(({ finished }) => {
                clearTickTimers();
                currentAngleRef.current = targetRotation;
                setIsSpinning(false);
                if (finished) {
                    setWinner({ name: resolvedName, index: resolvedIndex, color: resolvedColor });
                    setHistory((prev) => [resolvedName, ...prev].slice(0, 6));
                    HapticService.celebration();
                    SoundService.playWinner();
                }
            });
        },
        [clearTickTimers, reduceMotion, spinAnim, tickerAnim]
    );

    const hasEnoughToCreate = names.length >= 2;

    // Server sync lifecycle
    useEffect(() => {
        if (!visible) return undefined;

        const onCreated = (data) => {
            if (!data?.roomId) return;
            setHostCode(data.roomId);
            if (Array.isArray(data.names)) setNames(data.names);
            setStatusNotice('');
        };

        const onJoined = (data) => {
            if (!data?.roomId) return;
            setIsJoining(false);
            setJoinError('');
            setJoinedCode(data.roomId);
        };

        const onState = (data) => {
            if (!data?.roomId) return;
            const watching = activeTabRef.current === 'host' ? hostCodeRef.current : joinedCodeRef.current;
            if (watching && data.roomId !== watching) return;

            if (Array.isArray(data.names)) setNames(data.names);
            if (data.spinning && !isSpinning) {
                setStatusNotice('Wheel is spinning live...');
            } else if (!data.spinning) {
                setStatusNotice('');
            }
            if (data.result && data.result.spinId !== lastSpinIdRef.current) {
                lastSpinIdRef.current = data.result.spinId;
                const idx = data.result.winningIndex ?? 0;
                setWinner({
                    name: data.result.winnerName,
                    index: idx,
                    color: WHEEL_COLORS[idx % WHEEL_COLORS.length],
                });
            }
        };

        const onSpun = (spin) => {
            if (!spin?.roomId) return;
            const watching = activeTabRef.current === 'host' ? hostCodeRef.current : joinedCodeRef.current;
            if (watching && spin.roomId !== watching) return;
            if (spin.spinId && spin.spinId === lastSpinIdRef.current) return;
            lastSpinIdRef.current = spin.spinId || Date.now();
            runSpinAnimation(spin);
        };

        const onError = (err) => {
            setIsJoining(false);
            const msg = err?.message || 'Could not sync wheel.';
            if (activeTabRef.current === 'join' && !joinedCodeRef.current) {
                setJoinError(msg);
            } else if (err?.code === 'WHEEL_NOT_FOUND' && activeTabRef.current === 'join') {
                setJoinedCode('');
                setJoinError(msg);
            } else {
                setStatusNotice(msg);
            }
            HapticService.error();
        };

        SocketService.on('wheel:created', onCreated);
        SocketService.on('wheel:joined', onJoined);
        SocketService.on('wheel:state', onState);
        SocketService.on('wheel:spun', onSpun);
        SocketService.on('wheel:error', onError);

        if (socketOnline) {
            if (activeTab === 'host') {
                if (!hostCodeRef.current) {
                    if (namesRef.current.length >= 2) {
                        SocketService.emit('wheel:create', { names: namesRef.current });
                    }
                } else {
                    SocketService.emit('wheel:join', { roomId: hostCodeRef.current });
                }
            } else if (activeTab === 'join' && joinedCodeRef.current) {
                SocketService.emit('wheel:join', { roomId: joinedCodeRef.current });
            }
        }

        return () => {
            SocketService.off('wheel:created', onCreated);
            SocketService.off('wheel:joined', onJoined);
            SocketService.off('wheel:state', onState);
            SocketService.off('wheel:spun', onSpun);
            SocketService.off('wheel:error', onError);
        };
    }, [visible, socketOnline, activeTab, hasEnoughToCreate, runSpinAnimation, isSpinning]);

    const pushNames = useCallback(
        (next) => {
            setNames(next);
            setWinner(null);
            if (socketOnline && hostCodeRef.current) {
                SocketService.emit('wheel:update', { roomId: hostCodeRef.current, names: next });
            }
        },
        [socketOnline]
    );

    const handleAddName = () => {
        if (!isHosting || isSpinning || names.length >= MAX_NAMES) return;
        const cleaned = newName.trim().replace(/\s+/g, ' ');
        if (!cleaned) return;
        // Support comma-separated quick bulk entry ("Alex, Sam, Pat")
        const incoming = cleaned
            .split(',')
            .map((s) => s.trim().slice(0, 20))
            .filter(Boolean);
        if (!incoming.length) return;
        const next = [...names, ...incoming].slice(0, MAX_NAMES);
        pushNames(next);
        setNewName('');
        SoundService.playButtonClick();
        HapticService.selection();
    };

    const handleRemoveAt = (idx) => {
        if (!isHosting || isSpinning) return;
        const next = names.filter((_, i) => i !== idx);
        pushNames(next);
        SoundService.playButtonClick();
        HapticService.buttonTap();
    };

    const handleClearAll = () => {
        if (!isHosting || isSpinning || names.length === 0) return;
        pushNames([]);
        SoundService.playButtonClick();
        HapticService.buttonTap();
    };

    const handleShuffle = () => {
        if (!isHosting || isSpinning || names.length < 2) return;
        const next = [...names];
        for (let i = next.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [next[i], next[j]] = [next[j], next[i]];
        }
        pushNames(next);
        SoundService.playButtonClick();
        HapticService.selection();
    };

    const handleRemoveWinner = () => {
        if (!isHosting || !winner || names.length <= 1) return;
        const next = names.filter((_, i) => i !== winner.index);
        pushNames(next);
        SoundService.playButtonClick();
    };

    const handleSpin = () => {
        if (!isHosting || isSpinning || names.length < 2) return;
        SoundService.playButtonClick();
        HapticService.buttonTap();

        // Live mode: server picks the winner and broadcasts `wheel:spun` to host + all viewers
        if (socketOnline && hostCodeRef.current) {
            SocketService.emit('wheel:spin', { roomId: hostCodeRef.current });
            return;
        }

        // Offline fallback: spin locally so the tool still works without internet
        const winningIndex = Math.floor(Math.random() * names.length);
        runSpinAnimation({
            names,
            winningIndex,
            winnerName: names[winningIndex],
            extraRotations: 6 + Math.floor(Math.random() * 3),
            jitter: (Math.random() - 0.5) * 0.65,
            durationMs: 4400,
        });
    };

    const handleJoinSubmit = () => {
        const clean = joinInput.trim().toUpperCase();
        if (clean.length < 4) {
            setJoinError('Enter the 4-character wheel code.');
            return;
        }
        if (!socketOnline) {
            setJoinError('Offline — connect to the internet to watch a live wheel.');
            return;
        }
        SoundService.playButtonClick();
        HapticService.selection();
        setJoinError('');
        setIsJoining(true);
        SocketService.emit('wheel:join', { roomId: clean });
    };

    const handleLeaveJoined = () => {
        SoundService.playButtonClick();
        setJoinedCode('');
        setJoinInput('');
        setJoinError('');
        setWinner(null);
        setStatusNotice('');
    };

    const handleShare = async () => {
        if (!activeCode) return;
        SoundService.playButtonClick();
        const origin =
            Platform.OS === 'web' && typeof window !== 'undefined' && window.location?.origin
                ? window.location.origin
                : DEFAULT_WEB_ORIGIN;
        const url = `${origin}?join=${encodeURIComponent(activeCode)}&mode=wheel`;
        try {
            if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard) {
                await navigator.clipboard.writeText(url);
                setCopied(true);
                setTimeout(() => setCopied(false), 2200);
            } else if (Platform.OS !== 'web') {
                await Share.share({
                    title: 'PlayRave Spin & Win',
                    message: `Watch my PlayRave Spin & Win wheel live!\n\nCode: ${activeCode}\n${url}`,
                });
            } else {
                await Clipboard.setStringAsync(url);
                setCopied(true);
                setTimeout(() => setCopied(false), 2200);
            }
        } catch {
            setShowQR(true);
        }
    };

    const spinInterpolate = spinAnim.interpolate({
        inputRange: [0, 360],
        outputRange: ['0deg', '360deg'],
    });

    const tickerInterpolate = tickerAnim.interpolate({
        inputRange: [-25, 25],
        outputRange: ['-25deg', '25deg'],
    });

    const showWheelBody = isHosting || Boolean(joinedCode);

    return (
        <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
            <KeyboardAvoidingView
                behavior={Platform.OS === 'ios' ? 'padding' : undefined}
                style={styles.overlay}
            >
                <GlassView material="sheet" radius={24} style={styles.card}>
                    {/* Header */}
                    <View style={styles.header}>
                        <View style={styles.headerLeft}>
                            <GameIcon gameId="spin-wheel" size={38} style={styles.headerIcon} />
                            <View style={{ flex: 1 }}>
                                <NeonText size={17} weight="bold" color={COLORS.hotPink || '#FF4D79'}>
                                    SPIN & WIN
                                </NeonText>
                                <NeonText size={10} color={COLORS.textMuted} style={styles.headerSub}>
                                    LIVE WHEEL OF NAMES
                                </NeonText>
                            </View>
                        </View>
                        <TouchableOpacity
                            style={styles.closeBtn}
                            onPress={onClose}
                            activeOpacity={0.7}
                            accessibilityRole="button"
                            accessibilityLabel="Close Spin and Win"
                        >
                            <Ionicons name="close" size={19} color={COLORS.textSecondary} />
                        </TouchableOpacity>
                    </View>

                    {/* Host / Join Mode Switcher */}
                    <View style={styles.segmented}>
                        <TouchableOpacity
                            style={[styles.segmentBtn, isHosting && styles.segmentActiveHost]}
                            onPress={() => {
                                SoundService.playButtonClick();
                                setActiveTab('host');
                                setJoinError('');
                            }}
                            activeOpacity={0.8}
                        >
                            <Ionicons
                                name="sparkles-outline"
                                size={14}
                                color={isHosting ? COLORS.onAccent : COLORS.textMuted}
                            />
                            <NeonText size={12} weight="bold" color={isHosting ? COLORS.onAccent : COLORS.textMuted}>
                                HOST WHEEL
                            </NeonText>
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={[styles.segmentBtn, !isHosting && styles.segmentActiveJoin]}
                            onPress={() => {
                                SoundService.playButtonClick();
                                setActiveTab('join');
                            }}
                            activeOpacity={0.8}
                        >
                            <Ionicons
                                name="eye-outline"
                                size={14}
                                color={!isHosting ? COLORS.onAccent : COLORS.textMuted}
                            />
                            <NeonText size={12} weight="bold" color={!isHosting ? COLORS.onAccent : COLORS.textMuted}>
                                WATCH LIVE
                            </NeonText>
                        </TouchableOpacity>
                    </View>

                    {/* Join Code Prompt (Viewer mode before joining) */}
                    {!isHosting && !joinedCode && (
                        <View style={styles.joinCard}>
                            <NeonText size={13} color={COLORS.textSecondary} style={styles.joinHint}>
                                Enter the 4-character code from the host to watch every spin live.
                            </NeonText>
                            <TextInput
                                nativeID="wheel-join-code"
                                accessibilityLabel="Wheel room code"
                                style={styles.joinInput}
                                placeholder="CODE"
                                placeholderTextColor={COLORS.textMuted}
                                value={joinInput}
                                onChangeText={(v) => {
                                    setJoinInput(v.toUpperCase().replace(/[^A-Z0-9]/g, ''));
                                    if (joinError) setJoinError('');
                                }}
                                maxLength={5}
                                autoCapitalize="characters"
                                onSubmitEditing={handleJoinSubmit}
                            />
                            {!!joinError && (
                                <NeonText size={12} color={COLORS.error || '#FF4D79'} style={styles.errorText}>
                                    {joinError}
                                </NeonText>
                            )}
                            <TouchableOpacity
                                style={[styles.primaryCta, (!joinInput.trim() || isJoining) && styles.btnDisabled]}
                                onPress={handleJoinSubmit}
                                disabled={!joinInput.trim() || isJoining}
                                activeOpacity={0.85}
                            >
                                <NeonText size={14} weight="bold" color={COLORS.onAccent}>
                                    {isJoining ? 'JOINING...' : 'JOIN WHEEL'}
                                </NeonText>
                                <Ionicons name="arrow-forward" size={16} color={COLORS.onAccent} />
                            </TouchableOpacity>
                        </View>
                    )}

                    {/* Main Scrollable Wheel + Controls */}
                    {showWheelBody && (
                        <ScrollView
                            style={styles.bodyScroll}
                            contentContainerStyle={styles.bodyContent}
                            showsVerticalScrollIndicator={false}
                            keyboardShouldPersistTaps="handled"
                        >
                            {/* Room & Share Strip */}
                            <View style={styles.roomBanner}>
                                <View style={styles.roomMeta}>
                                    <View style={styles.codeRow}>
                                        <View
                                            style={[
                                                styles.statusDot,
                                                { backgroundColor: socketOnline && activeCode ? '#34D399' : '#FBBF24' },
                                            ]}
                                        />
                                        <NeonText size={10} weight="bold" color={COLORS.textMuted}>
                                            {socketOnline && activeCode
                                                ? isHosting
                                                    ? 'LIVE ROOM'
                                                    : 'WATCHING'
                                                : isHosting && names.length < 2
                                                    ? 'ADD 2+ TO GO LIVE'
                                                    : 'LOCAL MODE'}
                                        </NeonText>
                                    </View>
                                    <NeonText size={18} weight="bold" color={COLORS.neonCyan} style={styles.codeText}>
                                        {activeCode || (isHosting && names.length < 2 ? 'DRAFT' : socketOnline ? '····' : 'OFFLINE')}
                                    </NeonText>
                                </View>

                                <View style={styles.roomActions}>
                                    {isHosting ? (
                                        <>
                                            <TouchableOpacity
                                                style={[styles.iconPill, !activeCode && styles.btnDisabled]}
                                                onPress={handleShare}
                                                disabled={!activeCode}
                                                activeOpacity={0.8}
                                            >
                                                <Ionicons
                                                    name={copied ? 'checkmark' : 'share-outline'}
                                                    size={14}
                                                    color={copied ? '#34D399' : COLORS.white}
                                                />
                                                <NeonText size={11} weight="bold" color={copied ? '#34D399' : COLORS.white}>
                                                    {copied ? 'COPIED' : 'SHARE'}
                                                </NeonText>
                                            </TouchableOpacity>
                                            <TouchableOpacity
                                                style={[styles.iconPill, !activeCode && styles.btnDisabled]}
                                                onPress={() => setShowQR(true)}
                                                disabled={!activeCode}
                                                activeOpacity={0.8}
                                            >
                                                <Ionicons name="qr-code-outline" size={14} color={COLORS.white} />
                                                <NeonText size={11} weight="bold" color={COLORS.white}>
                                                    QR
                                                </NeonText>
                                            </TouchableOpacity>
                                        </>
                                    ) : (
                                        <TouchableOpacity style={styles.leavePill} onPress={handleLeaveJoined} activeOpacity={0.8}>
                                            <Ionicons name="swap-horizontal-outline" size={14} color={COLORS.error || '#FF4D79'} />
                                            <NeonText size={11} weight="bold" color={COLORS.error || '#FF4D79'}>
                                                SWITCH
                                            </NeonText>
                                        </TouchableOpacity>
                                    )}
                                </View>
                            </View>

                            {/* Wheel Stage */}
                            <View style={[styles.wheelStage, { width: wheelSize + 24, height: wheelSize + 24 }]}>
                                {/* Top Pointer Flapper */}
                                <Animated.View
                                    pointerEvents="none"
                                    style={[styles.tickerWrap, { transform: [{ rotate: tickerInterpolate }] }]}
                                >
                                    <View style={styles.tickerCap} />
                                    <View style={styles.tickerNeedle} />
                                </Animated.View>

                                {/* Outer Bezel */}
                                <View
                                    style={[
                                        styles.outerRing,
                                        {
                                            width: wheelSize + 14,
                                            height: wheelSize + 14,
                                            borderRadius: (wheelSize + 14) / 2,
                                        },
                                    ]}
                                >
                                    <Animated.View
                                        style={[
                                            styles.wheelDisc,
                                            {
                                                width: wheelSize,
                                                height: wheelSize,
                                                borderRadius: wheelSize / 2,
                                                transform: [{ rotate: spinInterpolate }],
                                            },
                                        ]}
                                    >
                                        <WheelSvg names={names} size={wheelSize} />
                                    </Animated.View>

                                    {/* Stationary Center Hub (never rotates with the disc) */}
                                    <TouchableOpacity
                                        style={styles.centerHub}
                                        onPress={handleSpin}
                                        disabled={!isHosting || isSpinning || names.length < 2}
                                        activeOpacity={0.85}
                                        accessibilityRole="button"
                                        accessibilityLabel="Spin the wheel"
                                    >
                                        <View style={styles.innerHub}>
                                            <NeonText size={11} weight="bold" color={COLORS.onAccent}>
                                                {isSpinning ? '···' : !isHosting ? 'LIVE' : names.length < 2 ? '2+' : 'SPIN'}
                                            </NeonText>
                                        </View>
                                    </TouchableOpacity>
                                </View>
                            </View>

                            {!!statusNotice && (
                                <NeonText size={11} color={COLORS.textMuted} style={styles.noticeText}>
                                    {statusNotice}
                                </NeonText>
                            )}

                            {/* Winner Banner */}
                            {winner && (
                                <View style={[styles.winnerCard, { borderColor: `${winner.color}80` }]}>
                                    <View style={styles.winnerLeft}>
                                        <View style={styles.winnerBadgeRow}>
                                            <Ionicons name="trophy" size={14} color="#FBBF24" />
                                            <NeonText size={10} weight="bold" color="#FBBF24">
                                                WINNER
                                            </NeonText>
                                        </View>
                                        <NeonText size={19} weight="bold" color={COLORS.white} numberOfLines={1}>
                                            {winner.name}
                                        </NeonText>
                                    </View>
                                    {isHosting && names.length > 1 && (
                                        <TouchableOpacity
                                            style={styles.removeWinnerBtn}
                                            onPress={handleRemoveWinner}
                                            activeOpacity={0.8}
                                        >
                                            <Ionicons name="trash-outline" size={13} color={COLORS.textSecondary} />
                                            <NeonText size={10} weight="bold" color={COLORS.textSecondary}>
                                                ELIMINATE
                                            </NeonText>
                                        </TouchableOpacity>
                                    )}
                                </View>
                            )}

                            {/* Host Controls: Add Names */}
                            {isHosting && (
                                <View style={styles.addRow}>
                                    <TextInput
                                        nativeID="wheel-add-name"
                                        accessibilityLabel="Add participant name"
                                        style={styles.nameInput}
                                        placeholder="Add name (or comma-separated)..."
                                        placeholderTextColor={COLORS.textMuted}
                                        value={newName}
                                        onChangeText={setNewName}
                                        maxLength={60}
                                        editable={!isSpinning}
                                        onSubmitEditing={handleAddName}
                                    />
                                    <TouchableOpacity
                                        style={[
                                            styles.addBtn,
                                            (!newName.trim() || isSpinning || names.length >= MAX_NAMES) && styles.btnDisabled,
                                        ]}
                                        onPress={handleAddName}
                                        disabled={!newName.trim() || isSpinning || names.length >= MAX_NAMES}
                                        activeOpacity={0.85}
                                    >
                                        <Ionicons name="add" size={20} color={COLORS.onAccent} />
                                    </TouchableOpacity>
                                </View>
                            )}

                            {/* Roster */}
                            <View style={styles.rosterHeader}>
                                <NeonText size={11} weight="bold" color={COLORS.textMuted}>
                                    ON THE WHEEL ({names.length})
                                </NeonText>
                                {isHosting && (
                                    <View style={styles.rosterActions}>
                                        {names.length >= 2 && (
                                            <TouchableOpacity
                                                style={styles.shuffleBtn}
                                                onPress={handleShuffle}
                                                disabled={isSpinning}
                                                activeOpacity={0.75}
                                            >
                                                <Ionicons name="shuffle-outline" size={13} color={COLORS.neonCyan} />
                                                <NeonText size={10} weight="bold" color={COLORS.neonCyan}>
                                                    SHUFFLE
                                                </NeonText>
                                            </TouchableOpacity>
                                        )}
                                        {names.length > 0 && (
                                            <TouchableOpacity
                                                style={styles.shuffleBtn}
                                                onPress={handleClearAll}
                                                disabled={isSpinning}
                                                activeOpacity={0.75}
                                            >
                                                <Ionicons name="trash-outline" size={13} color={COLORS.textMuted} />
                                                <NeonText size={10} weight="bold" color={COLORS.textMuted}>
                                                    CLEAR
                                                </NeonText>
                                            </TouchableOpacity>
                                        )}
                                    </View>
                                )}
                            </View>

                            {names.length === 0 ? (
                                <View style={styles.emptyRosterBox}>
                                    <NeonText size={12} color={COLORS.textMuted} style={{ textAlign: 'center' }}>
                                        No entries yet. Add names above (or comma-separated: Maya, Tobi, Sam) to build your wheel.
                                    </NeonText>
                                </View>
                            ) : (
                                <View style={styles.rosterWrap}>
                                    {names.map((name, idx) => {
                                        const chipColor = WHEEL_COLORS[idx % WHEEL_COLORS.length];
                                        return (
                                            <View
                                                key={`${idx}-${name}`}
                                                style={[styles.playerTag, { borderColor: `${chipColor}66` }]}
                                            >
                                                <View style={[styles.colorDot, { backgroundColor: chipColor }]} />
                                                <NeonText size={12} color={COLORS.white} numberOfLines={1} style={styles.tagText}>
                                                    {name}
                                                </NeonText>
                                                {isHosting && !isSpinning && (
                                                    <TouchableOpacity
                                                        onPress={() => handleRemoveAt(idx)}
                                                        style={styles.removeTagBtn}
                                                        hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                                                    >
                                                        <Ionicons name="close" size={12} color={COLORS.textMuted} />
                                                    </TouchableOpacity>
                                                )}
                                            </View>
                                        );
                                    })}
                                </View>
                            )}

                            {/* Recent Winners strip */}
                            {history.length > 0 && (
                                <View style={styles.historyRow}>
                                    <NeonText size={10} weight="bold" color={COLORS.textMuted}>
                                        RECENT:
                                    </NeonText>
                                    <NeonText size={11} color={COLORS.textSecondary} numberOfLines={1} style={{ flex: 1 }}>
                                        {history.join(' · ')}
                                    </NeonText>
                                </View>
                            )}
                        </ScrollView>
                    )}

                    {/* Primary Footer CTA */}
                    {showWheelBody && isHosting && (
                        <TouchableOpacity
                            style={[styles.mainSpinBtn, (isSpinning || names.length < 2) && styles.btnDisabled]}
                            onPress={handleSpin}
                            disabled={isSpinning || names.length < 2}
                            activeOpacity={0.85}
                        >
                            <Ionicons
                                name={isSpinning ? 'sync-outline' : 'play-circle-outline'}
                                size={19}
                                color="#FFFFFF"
                            />
                            <NeonText size={15} weight="bold" color="#FFFFFF">
                                {isSpinning
                                    ? 'SPINNING...'
                                    : names.length < 2
                                        ? 'ADD AT LEAST 2 ENTRIES'
                                        : 'SPIN THE WHEEL'}
                            </NeonText>
                        </TouchableOpacity>
                    )}
                </GlassView>
            </KeyboardAvoidingView>

            <QRCodeModal
                visible={showQR}
                onClose={() => setShowQR(false)}
                roomId={activeCode}
                mode="wheel"
            />
        </Modal>
    );
};

const getStyles = (COLORS, isGlass, isLight) =>
    StyleSheet.create({
        overlay: {
            flex: 1,
            backgroundColor: isGlass ? 'rgba(4, 8, 18, 0.6)' : 'rgba(0, 0, 0, 0.84)',
            justifyContent: 'center',
            alignItems: 'center',
            padding: 16,
        },
        card: {
            width: '100%',
            maxWidth: 440,
            maxHeight: '92%',
            backgroundColor: isLight ? '#FFFFFF' : '#111827',
            borderRadius: 24,
            borderWidth: 1,
            borderColor: isLight ? 'rgba(15, 23, 42, 0.12)' : 'rgba(255, 255, 255, 0.16)',
            padding: 18,
            alignItems: 'center',
        },
        header: {
            width: '100%',
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 12,
        },
        headerLeft: {
            flexDirection: 'row',
            alignItems: 'center',
            flex: 1,
        },
        headerIcon: {
            marginRight: 10,
            borderRadius: 10,
        },
        headerSub: {
            letterSpacing: 1.2,
            marginTop: 1,
        },
        closeBtn: {
            width: 34,
            height: 34,
            borderRadius: 17,
            backgroundColor: isLight ? 'rgba(15, 23, 42, 0.06)' : 'rgba(255, 255, 255, 0.08)',
            justifyContent: 'center',
            alignItems: 'center',
        },
        segmented: {
            width: '100%',
            flexDirection: 'row',
            backgroundColor: isLight ? 'rgba(15, 23, 42, 0.06)' : 'rgba(255, 255, 255, 0.06)',
            borderRadius: 12,
            padding: 4,
            gap: 4,
            marginBottom: 12,
        },
        segmentBtn: {
            flex: 1,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 6,
            paddingVertical: 9,
            borderRadius: 9,
        },
        segmentActiveHost: {
            backgroundColor: COLORS.hotPink || '#FF4D79',
        },
        segmentActiveJoin: {
            backgroundColor: COLORS.limeGlow || COLORS.neonCyan,
        },
        joinCard: {
            width: '100%',
            paddingVertical: 14,
            alignItems: 'center',
            gap: 12,
        },
        joinHint: {
            textAlign: 'center',
            lineHeight: 19,
        },
        joinInput: {
            width: '100%',
            backgroundColor: isLight ? 'rgba(15, 23, 42, 0.05)' : 'rgba(255, 255, 255, 0.07)',
            borderWidth: 1,
            borderColor: isLight ? 'rgba(15, 23, 42, 0.16)' : 'rgba(255, 255, 255, 0.18)',
            borderRadius: 14,
            paddingVertical: 14,
            paddingHorizontal: 16,
            color: COLORS.white,
            fontSize: 22,
            fontWeight: 'bold',
            letterSpacing: 6,
            textAlign: 'center',
            ...(Platform.OS === 'web' && { outlineStyle: 'none' }),
        },
        errorText: {
            textAlign: 'center',
        },
        primaryCta: {
            width: '100%',
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            backgroundColor: COLORS.limeGlow || COLORS.neonCyan,
            paddingVertical: 13,
            borderRadius: 13,
        },
        bodyScroll: {
            width: '100%',
        },
        bodyContent: {
            alignItems: 'center',
            paddingBottom: 6,
        },
        roomBanner: {
            width: '100%',
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            backgroundColor: isLight ? 'rgba(15, 23, 42, 0.04)' : 'rgba(255, 255, 255, 0.05)',
            borderWidth: 1,
            borderColor: isLight ? 'rgba(15, 23, 42, 0.08)' : 'rgba(255, 255, 255, 0.09)',
            borderRadius: 14,
            paddingHorizontal: 12,
            paddingVertical: 9,
            marginBottom: 12,
        },
        roomMeta: {
            gap: 2,
        },
        codeRow: {
            flexDirection: 'row',
            alignItems: 'center',
            gap: 5,
        },
        statusDot: {
            width: 7,
            height: 7,
            borderRadius: 3.5,
        },
        codeText: {
            letterSpacing: 3,
        },
        roomActions: {
            flexDirection: 'row',
            gap: 8,
        },
        iconPill: {
            flexDirection: 'row',
            alignItems: 'center',
            gap: 5,
            backgroundColor: isLight ? 'rgba(15, 23, 42, 0.08)' : 'rgba(255, 255, 255, 0.1)',
            paddingHorizontal: 10,
            paddingVertical: 7,
            borderRadius: 9,
        },
        leavePill: {
            flexDirection: 'row',
            alignItems: 'center',
            gap: 5,
            backgroundColor: 'rgba(255, 77, 121, 0.14)',
            borderWidth: 1,
            borderColor: 'rgba(255, 77, 121, 0.3)',
            paddingHorizontal: 10,
            paddingVertical: 7,
            borderRadius: 9,
        },
        wheelStage: {
            justifyContent: 'center',
            alignItems: 'center',
            marginVertical: 4,
            position: 'relative',
        },
        tickerWrap: {
            position: 'absolute',
            top: -4,
            zIndex: 20,
            alignItems: 'center',
        },
        tickerCap: {
            width: 12,
            height: 12,
            borderRadius: 6,
            backgroundColor: '#FFFFFF',
            marginBottom: -4,
            borderWidth: 2,
            borderColor: '#0B1020',
        },
        tickerNeedle: {
            width: 0,
            height: 0,
            borderLeftWidth: 10,
            borderRightWidth: 10,
            borderTopWidth: 20,
            borderStyle: 'solid',
            borderLeftColor: 'transparent',
            borderRightColor: 'transparent',
            borderTopColor: '#FFFFFF',
        },
        outerRing: {
            justifyContent: 'center',
            alignItems: 'center',
            backgroundColor: isLight ? '#E2E8F0' : '#0A0F1E',
            borderWidth: 3,
            borderColor: isLight ? 'rgba(15, 23, 42, 0.18)' : 'rgba(255, 255, 255, 0.22)',
            position: 'relative',
        },
        wheelDisc: {
            justifyContent: 'center',
            alignItems: 'center',
            overflow: 'hidden',
        },
        centerHub: {
            position: 'absolute',
            width: 58,
            height: 58,
            borderRadius: 29,
            backgroundColor: '#0B1020',
            borderWidth: 2.5,
            borderColor: 'rgba(255, 255, 255, 0.85)',
            justifyContent: 'center',
            alignItems: 'center',
            zIndex: 15,
        },
        innerHub: {
            width: 44,
            height: 44,
            borderRadius: 22,
            backgroundColor: COLORS.limeGlow || COLORS.neonCyan,
            justifyContent: 'center',
            alignItems: 'center',
        },
        noticeText: {
            marginTop: 4,
            marginBottom: 4,
            textAlign: 'center',
        },
        winnerCard: {
            width: '100%',
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            backgroundColor: isLight ? 'rgba(251, 191, 36, 0.14)' : 'rgba(251, 191, 36, 0.12)',
            borderWidth: 1.5,
            borderRadius: 14,
            paddingVertical: 10,
            paddingHorizontal: 14,
            marginTop: 8,
            marginBottom: 4,
            gap: 10,
        },
        winnerLeft: {
            flex: 1,
            gap: 2,
        },
        winnerBadgeRow: {
            flexDirection: 'row',
            alignItems: 'center',
            gap: 5,
        },
        removeWinnerBtn: {
            flexDirection: 'row',
            alignItems: 'center',
            gap: 5,
            paddingVertical: 7,
            paddingHorizontal: 10,
            borderRadius: 9,
            backgroundColor: isLight ? 'rgba(15, 23, 42, 0.08)' : 'rgba(255, 255, 255, 0.1)',
        },
        addRow: {
            width: '100%',
            flexDirection: 'row',
            gap: 8,
            marginTop: 10,
        },
        nameInput: {
            flex: 1,
            backgroundColor: isLight ? 'rgba(15, 23, 42, 0.05)' : 'rgba(255, 255, 255, 0.07)',
            borderRadius: 11,
            paddingHorizontal: 12,
            paddingVertical: 10,
            color: COLORS.white,
            fontSize: 13,
            borderWidth: 1,
            borderColor: isLight ? 'rgba(15, 23, 42, 0.14)' : 'rgba(255, 255, 255, 0.12)',
            ...(Platform.OS === 'web' && { outlineStyle: 'none' }),
        },
        addBtn: {
            width: 44,
            backgroundColor: COLORS.limeGlow || COLORS.neonCyan,
            borderRadius: 11,
            justifyContent: 'center',
            alignItems: 'center',
        },
        rosterHeader: {
            width: '100%',
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginTop: 12,
            marginBottom: 8,
        },
        rosterActions: {
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
        },
        emptyRosterBox: {
            width: '100%',
            borderRadius: 12,
            borderWidth: 1,
            borderStyle: 'dashed',
            borderColor: isLight ? 'rgba(15, 23, 42, 0.16)' : 'rgba(255, 255, 255, 0.16)',
            paddingVertical: 14,
            paddingHorizontal: 12,
            marginBottom: 8,
            alignItems: 'center',
            justifyContent: 'center',
        },
        shuffleBtn: {
            flexDirection: 'row',
            alignItems: 'center',
            gap: 4,
            paddingVertical: 3,
            paddingHorizontal: 6,
        },
        rosterWrap: {
            width: '100%',
            flexDirection: 'row',
            flexWrap: 'wrap',
            gap: 7,
            marginBottom: 8,
        },
        playerTag: {
            flexDirection: 'row',
            alignItems: 'center',
            backgroundColor: isLight ? 'rgba(15, 23, 42, 0.05)' : 'rgba(255, 255, 255, 0.06)',
            borderRadius: 999,
            paddingLeft: 9,
            paddingRight: 8,
            paddingVertical: 5,
            borderWidth: 1,
            maxWidth: '48%',
        },
        colorDot: {
            width: 8,
            height: 8,
            borderRadius: 4,
            marginRight: 6,
        },
        tagText: {
            flexShrink: 1,
            marginRight: 4,
        },
        removeTagBtn: {
            paddingLeft: 2,
        },
        historyRow: {
            width: '100%',
            flexDirection: 'row',
            alignItems: 'center',
            gap: 6,
            marginTop: 4,
            marginBottom: 6,
        },
        mainSpinBtn: {
            width: '100%',
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            backgroundColor: COLORS.hotPink || '#E11D48',
            paddingVertical: 14,
            borderRadius: 14,
            marginTop: 10,
        },
        btnDisabled: {
            opacity: 0.45,
        },
    });

export default GiveawayWheelModal;
