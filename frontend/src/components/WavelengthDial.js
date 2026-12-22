import React, { useMemo, useRef } from 'react';
import { View, StyleSheet, TouchableOpacity } from 'react-native';
import Svg, { Circle, G, Line, Path, Text as SvgText } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import NeonText from './NeonText';
import GlassView from './GlassView';
import { useThemeVisuals } from '../context/ThemeContext';
import HapticService from '../services/HapticService';

const VB_W = 360;
const VB_H = 212;
const CX = 180;
const CY = 184;
const OUTER_R = 152;
const INNER_R = 86;

const clamp = (v, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, v));

const valToAngleRad = (val) => Math.PI * (1 - clamp(val) / 100);

const polarPoint = (radius, val) => {
    const rad = valToAngleRad(val);
    return {
        x: CX + radius * Math.cos(rad),
        y: CY - radius * Math.sin(rad),
    };
};

/**
 * Builds an SVG annular sector path from `vStart` to `vEnd` (0..100).
 */
const buildWedgePath = (vStart, vEnd, rOuter = OUTER_R, rInner = INNER_R) => {
    const s = clamp(vStart);
    const e = clamp(vEnd);
    if (e <= s) return '';

    const p1 = polarPoint(rOuter, s);
    const p2 = polarPoint(rOuter, e);
    const p3 = polarPoint(rInner, e);
    const p4 = polarPoint(rInner, s);
    const largeArc = e - s > 50 ? 1 : 0;

    return [
        `M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`,
        `A ${rOuter} ${rOuter} 0 ${largeArc} 1 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`,
        `L ${p3.x.toFixed(2)} ${p3.y.toFixed(2)}`,
        `A ${rInner} ${rInner} 0 ${largeArc} 0 ${p4.x.toFixed(2)} ${p4.y.toFixed(2)}`,
        'Z',
    ].join(' ');
};

/**
 * Interactive Semicircular Neon Spectrum Dial for Wavelength.
 * Supports direct touch/mouse drag on the gauge + fine-tuning +/- controls.
 */
const WavelengthDial = ({
    width = 340,
    leftLabel = 'Left',
    rightLabel = 'Right',
    value = 50,
    onChange,
    interactive = false,
    showNeedle = true,
    showTarget = false,
    targetValue = null,
    revealPins = [], // [{ userId, name, color, guess, points }]
    needleColor = '#00F0FF',
}) => {
    const { COLORS, theme } = useThemeVisuals();
    const isGlass = Boolean(theme?.isGlass);
    const lastTickRef = useRef(value);

    const dialWidth = Math.max(260, Math.min(width, 470));
    const dialHeight = Math.round((dialWidth * VB_H) / VB_W);

    const updateFromTouch = (evt) => {
        if (!interactive || !onChange) return;
        const { locationX, locationY } = evt.nativeEvent;
        if (typeof locationX !== 'number' || typeof locationY !== 'number') return;

        const scaleX = VB_W / dialWidth;
        const scaleY = VB_H / dialHeight;
        const vx = locationX * scaleX;
        const vy = locationY * scaleY;

        const dx = vx - CX;
        const dy = CY - vy; // positive above pivot
        let rad = Math.atan2(Math.max(-20, dy), dx);
        if (rad < 0) rad = dx >= 0 ? 0 : Math.PI;
        rad = Math.max(0, Math.min(Math.PI, rad));

        const nextVal = clamp(Math.round((1 - rad / Math.PI) * 100));
        if (Math.abs(nextVal - lastTickRef.current) >= 3) {
            lastTickRef.current = nextVal;
            HapticService.selection?.();
        }
        onChange(nextVal);
    };

    const stepValue = (delta) => {
        if (!interactive || !onChange) return;
        const next = clamp(value + delta);
        HapticService.selection?.();
        onChange(next);
    };

    // Scoring wedges around targetValue
    const targetZones = useMemo(() => {
        if (!showTarget || typeof targetValue !== 'number') return [];
        const t = targetValue;
        return [
            { path: buildWedgePath(t - 17, t - 10), fill: '#FFD166', label: '2', mid: t - 13.5 },
            { path: buildWedgePath(t + 10, t + 17), fill: '#FFD166', label: '2', mid: t + 13.5 },
            { path: buildWedgePath(t - 10, t - 4), fill: '#39FF14', label: '3', mid: t - 7 },
            { path: buildWedgePath(t + 4, t + 10), fill: '#39FF14', label: '3', mid: t + 7 },
            { path: buildWedgePath(t - 4, t + 4), fill: '#00F0FF', label: '4', mid: t },
        ];
    }, [showTarget, targetValue]);

    const ticks = useMemo(() => {
        const list = [];
        for (let v = 0; v <= 100; v += 5) {
            const isMajor = v % 25 === 0;
            const pOuter = polarPoint(OUTER_R + 5, v);
            const pInner = polarPoint(OUTER_R - (isMajor ? 8 : 3), v);
            list.push({ v, isMajor, pOuter, pInner });
        }
        return list;
    }, []);

    const needleTip = polarPoint(OUTER_R - 4, value);
    const baseArcPath = useMemo(() => buildWedgePath(0, 100, OUTER_R, INNER_R), []);
    const shutterInnerArc = useMemo(() => buildWedgePath(0, 100, OUTER_R - 3, INNER_R + 3), []);

    return (
        <View style={[styles.wrap, { width: dialWidth }]}>
            {/* SVG Semicircle Gauge */}
            <View
                style={{ width: dialWidth, height: dialHeight }}
                onStartShouldSetResponder={() => interactive}
                onMoveShouldSetResponder={() => interactive}
                onResponderGrant={updateFromTouch}
                onResponderMove={updateFromTouch}
            >
                <Svg width={dialWidth} height={dialHeight} viewBox={`0 0 ${VB_W} ${VB_H}`}>
                    {/* Outer Halo Rim */}
                    <Path
                        d={baseArcPath}
                        fill={isGlass ? 'rgba(15, 23, 46, 0.72)' : '#0E1028'}
                        stroke="rgba(56, 189, 248, 0.32)"
                        strokeWidth={2}
                    />

                    {/* Shutter (when hidden) OR Vibrant Target Bullseye (when visible) */}
                    {!showTarget ? (
                        <Path
                            d={shutterInnerArc}
                            fill="rgba(26, 20, 56, 0.85)"
                            stroke="rgba(176, 38, 255, 0.38)"
                            strokeWidth={1.5}
                            strokeDasharray="6,4"
                        />
                    ) : (
                        targetZones.map((z, idx) => {
                            if (!z.path) return null;
                            const lblPos = polarPoint((OUTER_R + INNER_R) / 2, clamp(z.mid, 3, 97));
                            return (
                                <G key={idx}>
                                    <Path
                                        d={z.path}
                                        fill={z.fill}
                                        fillOpacity={0.86}
                                        stroke="#070714"
                                        strokeWidth={1.2}
                                    />
                                    <SvgText
                                        x={lblPos.x}
                                        y={lblPos.y + 4}
                                        fill="#060814"
                                        fontSize="11"
                                        fontWeight="bold"
                                        textAnchor="middle"
                                    >
                                        {z.label}
                                    </SvgText>
                                </G>
                            );
                        })
                    )}

                    {/* Outer Scale Ticks */}
                    {ticks.map((tk) => (
                        <Line
                            key={tk.v}
                            x1={tk.pInner.x}
                            y1={tk.pInner.y}
                            x2={tk.pOuter.x}
                            y2={tk.pOuter.y}
                            stroke={tk.isMajor ? 'rgba(255,255,255,0.65)' : 'rgba(255,255,255,0.24)'}
                            strokeWidth={tk.isMajor ? 2 : 1}
                            strokeLinecap="round"
                        />
                    ))}

                    {/* Reveal Pins for All Guessers */}
                    {revealPins.map((pin, idx) => {
                        const tip = polarPoint(OUTER_R - 2, pin.guess);
                        const badge = polarPoint(OUTER_R + 17, pin.guess);
                        return (
                            <G key={pin.userId || idx}>
                                <Line
                                    x1={CX}
                                    y1={CY}
                                    x2={tip.x}
                                    y2={tip.y}
                                    stroke={pin.color || '#FFFFFF'}
                                    strokeWidth={2.5}
                                    strokeOpacity={0.85}
                                />
                                <Circle
                                    cx={badge.x}
                                    cy={badge.y}
                                    r={10}
                                    fill={pin.color || '#00F0FF'}
                                    stroke="#070714"
                                    strokeWidth={1.8}
                                />
                                <SvgText
                                    x={badge.x}
                                    y={badge.y + 3.5}
                                    fill="#070714"
                                    fontSize="9.5"
                                    fontWeight="bold"
                                    textAnchor="middle"
                                >
                                    {(pin.name || 'P').slice(0, 2).toUpperCase()}
                                </SvgText>
                            </G>
                        );
                    })}

                    {/* Active Interactive Needle */}
                    {showNeedle && (
                        <G>
                            {/* Needle Glow */}
                            <Line
                                x1={CX}
                                y1={CY}
                                x2={needleTip.x}
                                y2={needleTip.y}
                                stroke={needleColor}
                                strokeWidth={8}
                                strokeOpacity={0.26}
                                strokeLinecap="round"
                            />
                            {/* Needle Core */}
                            <Line
                                x1={CX}
                                y1={CY}
                                x2={needleTip.x}
                                y2={needleTip.y}
                                stroke="#FFFFFF"
                                strokeWidth={3.2}
                                strokeLinecap="round"
                            />
                            <Circle
                                cx={needleTip.x}
                                cy={needleTip.y}
                                r={6.5}
                                fill={needleColor}
                                stroke="#FFFFFF"
                                strokeWidth={2}
                            />
                        </G>
                    )}

                    {/* Center Hub Pivot */}
                    <Circle cx={CX} cy={CY} r={20} fill="#0B0F24" stroke={needleColor} strokeWidth={2.5} />
                    <SvgText
                        x={CX}
                        y={CY + 4}
                        fill="#FFFFFF"
                        fontSize="11"
                        fontWeight="bold"
                        textAnchor="middle"
                    >
                        {showNeedle ? `${value}%` : 'DIAL'}
                    </SvgText>
                </Svg>
            </View>

            {/* Left <-> Right Spectrum Poles Card */}
            <View style={styles.polesRow}>
                <GlassView material="control" radius={14} style={[styles.poleCard, { borderColor: 'rgba(0, 240, 255, 0.45)' }]}>
                    <View style={styles.poleHeader}>
                        <Ionicons name="arrow-back-circle" size={14} color={COLORS.neonCyan} />
                        <NeonText size={9} weight="bold" color={COLORS.neonCyan}>
                            0% • LEFT
                        </NeonText>
                    </View>
                    <NeonText size={13} weight="bold" color={COLORS.white} numberOfLines={2}>
                        {leftLabel}
                    </NeonText>
                </GlassView>

                <GlassView material="control" radius={14} style={[styles.poleCard, { borderColor: 'rgba(255, 0, 127, 0.45)', alignItems: 'flex-end' }]}>
                    <View style={styles.poleHeader}>
                        <NeonText size={9} weight="bold" color={COLORS.hotPink}>
                            RIGHT • 100%
                        </NeonText>
                        <Ionicons name="arrow-forward-circle" size={14} color={COLORS.hotPink} />
                    </View>
                    <NeonText size={13} weight="bold" color={COLORS.white} numberOfLines={2} style={{ textAlign: 'right' }}>
                        {rightLabel}
                    </NeonText>
                </GlassView>
            </View>

            {/* Precision Fine-Tune Buttons (great for small phones, desktop, & accessibility) */}
            {interactive && (
                <View style={styles.fineTuneRow}>
                    {[
                        { label: '-10', delta: -10 },
                        { label: '-2', delta: -2 },
                        { label: '+2', delta: 2 },
                        { label: '+10', delta: 10 },
                    ].map((btn) => (
                        <TouchableOpacity
                            key={btn.label}
                            style={styles.tuneBtn}
                            onPress={() => stepValue(btn.delta)}
                            activeOpacity={0.75}
                        >
                            <NeonText size={12} weight="bold" color={COLORS.neonCyan}>
                                {btn.label}
                            </NeonText>
                        </TouchableOpacity>
                    ))}
                </View>
            )}
        </View>
    );
};

const styles = StyleSheet.create({
    wrap: {
        alignSelf: 'center',
        alignItems: 'center',
    },
    polesRow: {
        flexDirection: 'row',
        width: '100%',
        gap: 10,
        marginTop: 4,
    },
    poleCard: {
        flex: 1,
        paddingHorizontal: 12,
        paddingVertical: 9,
        borderWidth: 1.5,
        backgroundColor: 'rgba(13, 18, 38, 0.72)',
    },
    poleHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        marginBottom: 3,
    },
    fineTuneRow: {
        flexDirection: 'row',
        gap: 8,
        marginTop: 10,
    },
    tuneBtn: {
        paddingHorizontal: 14,
        paddingVertical: 7,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: 'rgba(0, 240, 255, 0.35)',
        backgroundColor: 'rgba(0, 240, 255, 0.1)',
    },
});

export default WavelengthDial;
