import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import { View, StyleSheet, PanResponder, Animated, Platform } from 'react-native';
import NeonText from './NeonText';
import { useTheme } from '../context/ThemeContext';

const DraggableRack = ({
    hand,
    placedTiles,
    selectedTileIndex,
    exchangeMode,
    selectedTilesForExchange,
    rackTileSize,
    onTilePress,
    onTileDrop,
}) => {
    const { COLORS } = useTheme();
    const styles = useMemo(() => getStyles(COLORS), [COLORS]);

    // Fingerprint of hand contents so we re-sync whenever new tiles are drawn (even if hand.length stays 7)
    const handKey = useMemo(
        () => (hand || []).map((t, i) => `${i}:${t?.letter ?? ''}:${t?.value ?? ''}`).join('|'),
        [hand]
    );

    // Local visual order — values are indices into the `hand` array
    const [order, setOrder] = useState(() => (hand || []).map((_, i) => i));
    const [draggingIndex, setDraggingIndex] = useState(null);

    // Each slot gets its own Animated.ValueXY, applied ONLY while that slot is actively dragging
    const pans = useRef(Array.from({ length: 15 }, () => new Animated.ValueXY())).current;

    const resetAllPans = useCallback(() => {
        for (let i = 0; i < pans.length; i++) {
            pans[i].stopAnimation();
            pans[i].setOffset({ x: 0, y: 0 });
            pans[i].setValue({ x: 0, y: 0 });
        }
    }, [pans]);

    useEffect(() => {
        setOrder((hand || []).map((_, i) => i));
        setDraggingIndex(null);
        resetAllPans();
    }, [handKey, hand, resetAllPans]);

    // Defensive web recovery: if pointer is released outside the browser window or window blurs
    // mid-drag, PanResponder on RNW may not fire Release/Terminate — snap back immediately.
    useEffect(() => {
        if (Platform.OS !== 'web' || draggingIndex === null || typeof window === 'undefined') {
            return undefined;
        }
        const cancelStuckDrag = () => {
            setDraggingIndex(null);
            resetAllPans();
        };
        window.addEventListener('blur', cancelStuckDrag);
        window.addEventListener('pointercancel', cancelStuckDrag);
        return () => {
            window.removeEventListener('blur', cancelStuckDrag);
            window.removeEventListener('pointercancel', cancelStuckDrag);
        };
    }, [draggingIndex, resetAllPans]);

    const gap = 5;
    const tileSlotWidth = rackTileSize + gap;

    // Refs for mutable state accessed inside PanResponder closures
    const orderRef = useRef(order);
    orderRef.current = order;

    const onTilePressRef = useRef(onTilePress);
    onTilePressRef.current = onTilePress;

    const onTileDropRef = useRef(onTileDrop);
    onTileDropRef.current = onTileDrop;

    const tileSlotWidthRef = useRef(tileSlotWidth);
    tileSlotWidthRef.current = tileSlotWidth;

    const resetAllPansRef = useRef(resetAllPans);
    resetAllPansRef.current = resetAllPans;

    const tilePanResponders = useRef(
        Array.from({ length: 15 }, (_, visualIndex) =>
            PanResponder.create({
                onStartShouldSetPanResponder: () => true,
                onStartShouldSetPanResponderCapture: () => false,
                onMoveShouldSetPanResponder: (_, g) =>
                    Math.abs(g.dx) > 6 || Math.abs(g.dy) > 6,
                onMoveShouldSetPanResponderCapture: (_, g) =>
                    Math.abs(g.dx) > 6 || Math.abs(g.dy) > 6,

                onPanResponderGrant: () => {
                    pans[visualIndex].setOffset({ x: 0, y: 0 });
                    pans[visualIndex].setValue({ x: 0, y: 0 });
                    setDraggingIndex(visualIndex);
                },

                onPanResponderMove: Animated.event(
                    [null, { dx: pans[visualIndex].x, dy: pans[visualIndex].y }],
                    { useNativeDriver: false }
                ),

                onPanResponderRelease: (_, g) => {
                    const isTap = Math.abs(g.dx) < 6 && Math.abs(g.dy) < 6;
                    const originalIndex = orderRef.current[visualIndex];

                    setDraggingIndex(null);
                    resetAllPansRef.current();

                    if (isTap) {
                        if (originalIndex !== undefined && onTilePressRef.current) {
                            onTilePressRef.current(originalIndex);
                        }
                    } else if (g.dy < -40) {
                        if (originalIndex !== undefined && onTileDropRef.current) {
                            onTileDropRef.current(originalIndex, g.moveX, g.moveY);
                        }
                    } else {
                        const slotWidth = tileSlotWidthRef.current;
                        const offsetSlots = Math.round(g.dx / slotWidth);
                        let newVI = visualIndex + offsetSlots;
                        newVI = Math.max(0, Math.min(newVI, orderRef.current.length - 1));

                        if (newVI !== visualIndex) {
                            setOrder(prev => {
                                const next = [...prev];
                                const [moved] = next.splice(visualIndex, 1);
                                next.splice(newVI, 0, moved);
                                return next;
                            });
                        }
                    }
                },

                onPanResponderTerminate: () => {
                    setDraggingIndex(null);
                    resetAllPansRef.current();
                },
            })
        )
    ).current;

    const safeOrder = order.length === (hand || []).length
        ? order
        : (hand || []).map((_, i) => i);

    return (
        <View style={[styles.rack, { height: rackTileSize + 10 }]}>
            {safeOrder.map((originalIndex, visualIndex) => {
                const tile = hand[originalIndex];
                if (!tile) return null;

                const isUsed = placedTiles.some(t => t.handIndex === originalIndex);
                const isSelected = selectedTileIndex === originalIndex;
                const isSelectedForExchange = selectedTilesForExchange.includes(originalIndex);
                const isDragging = draggingIndex === visualIndex;

                if (isUsed) {
                    return (
                        <View
                            key={`slot-${visualIndex}-used-${originalIndex}`}
                            style={[
                                styles.rackTile,
                                styles.usedTile,
                                { width: rackTileSize, height: rackTileSize },
                            ]}
                        />
                    );
                }

                const tileTransform = isDragging
                    ? [
                        { translateX: pans[visualIndex].x },
                        { translateY: pans[visualIndex].y },
                        { scale: 0.92 },
                    ]
                    : isSelected && !exchangeMode
                        ? [{ translateY: -5 }]
                        : undefined;

                return (
                    <Animated.View
                        key={`slot-${visualIndex}-tile-${originalIndex}`}
                        style={[
                            styles.rackTile,
                            { width: rackTileSize, height: rackTileSize },
                            isSelected && !exchangeMode && styles.selectedRackTile,
                            isSelectedForExchange && styles.exchangeSelectedTile,
                            isDragging && styles.draggingTile,
                            {
                                ...(tileTransform ? { transform: tileTransform } : {}),
                                zIndex: isDragging ? 100 : 1,
                            },
                        ]}
                        {...tilePanResponders[visualIndex].panHandlers}
                    >
                        <NeonText size={rackTileSize * 0.45} color="#000" weight="bold">
                            {tile.letter === '_' ? '★' : tile.letter}
                        </NeonText>
                        <NeonText size={rackTileSize * 0.22} color="#000" style={styles.tileValue}>
                            {tile.value}
                        </NeonText>
                    </Animated.View>
                );
            })}
        </View>
    );
};

const getStyles = (COLORS) => StyleSheet.create({
    rack: {
        flexDirection: 'row',
        gap: 5,
        justifyContent: 'center',
        alignItems: 'center',
        overflow: 'visible',
    },
    rackTile: {
        backgroundColor: '#e1c699',
        borderRadius: 5,
        justifyContent: 'center',
        alignItems: 'center',
        borderWidth: 2,
        borderColor: '#c6a87c',
        ...(Platform.OS === 'web'
            ? { cursor: 'grab', userSelect: 'none', touchAction: 'none' }
            : {}),
    },
    draggingTile: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.6,
        shadowRadius: 8,
        elevation: 12,
        opacity: 0.92,
    },
    selectedRackTile: {
        borderColor: COLORS.limeGlow,
        borderWidth: 3,
    },
    exchangeSelectedTile: {
        borderColor: COLORS.neonCyan,
        borderWidth: 3,
        backgroundColor: '#a0e0ff',
    },
    usedTile: {
        backgroundColor: '#333',
        borderColor: '#222',
        opacity: 0.4,
    },
    tileValue: {
        position: 'absolute',
        bottom: 1,
        right: 2,
        fontSize: 8,
    },
});

export default DraggableRack;
