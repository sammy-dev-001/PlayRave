import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Platform } from 'react-native';
import SocketService, { ConnectionState } from '../services/socket';

export const CONNECTION_UI_COLORS = {
    lost: '#FF453A',
    reconnecting: '#FFB020',
    connected: '#34D399',
};

const INITIAL_BOOT_GRACE_MS = 4500;
const CONNECTED_AUTO_HIDE_MS = 2200;

const ConnectionUIContext = createContext(null);

const normalizeStatus = (socketState, isBrowserOnline) => {
    if (!isBrowserOnline) return 'lost';
    switch (socketState) {
        case ConnectionState.CONNECTED:
            return 'connected';
        case ConnectionState.CONNECTING:
        case ConnectionState.RECONNECTING:
            return 'reconnecting';
        case ConnectionState.DISCONNECTED:
        case ConnectionState.ERROR:
        case 'superseded':
            return 'lost';
        default:
            return 'reconnecting';
    }
};

/**
 * ConnectionUIProvider — Shared UI state for the dismissible connection banner
 * and top-bar status dot. NEVER pauses, disables, or interferes with SocketService
 * connection monitoring or automatic background reconnection.
 */
export const ConnectionUIProvider = ({ children }) => {
    const [rawState, setRawState] = useState(SocketService.getConnectionState());
    const [isBrowserOnline, setIsBrowserOnline] = useState(() => {
        if (Platform.OS === 'web' && typeof navigator !== 'undefined' && 'onLine' in navigator) {
            return Boolean(navigator.onLine);
        }
        return true;
    });
    const [latency, setLatency] = useState(SocketService.getLatency());
    const [isBannerVisible, setIsBannerVisible] = useState(false);

    const isDismissedForOutageRef = useRef(false);
    const manuallyExpandedRef = useRef(false);
    const hasSettledBootRef = useRef(false);
    const prevStatusRef = useRef(normalizeStatus(rawState, isBrowserOnline));
    const isBannerVisibleRef = useRef(false);
    const autoHideTimerRef = useRef(null);
    const bootGraceTimerRef = useRef(null);

    const clearAutoHide = useCallback(() => {
        if (autoHideTimerRef.current) {
            clearTimeout(autoHideTimerRef.current);
            autoHideTimerRef.current = null;
        }
    }, []);

    const clearBootGrace = useCallback(() => {
        if (bootGraceTimerRef.current) {
            clearTimeout(bootGraceTimerRef.current);
            bootGraceTimerRef.current = null;
        }
    }, []);

    useEffect(() => {
        isBannerVisibleRef.current = isBannerVisible;
    }, [isBannerVisible]);

    // Subscribe to SocketService connection state & latency
    useEffect(() => {
        const unsubState = SocketService.onConnectionStateChange((nextState) => {
            setRawState(nextState);
        });
        const unsubLatency = SocketService.onLatencyChange((ms) => {
            setLatency(ms);
        });
        return () => {
            unsubState?.();
            unsubLatency?.();
        };
    }, []);

    // Track browser online/offline state on web (replaces separate OfflineIndicator)
    useEffect(() => {
        if (Platform.OS !== 'web' || typeof window === 'undefined' || !window.addEventListener) {
            return undefined;
        }
        const handleOnline = () => setIsBrowserOnline(true);
        const handleOffline = () => setIsBrowserOnline(false);

        window.addEventListener('online', handleOnline);
        window.addEventListener('offline', handleOffline);
        return () => {
            window.removeEventListener('online', handleOnline);
            window.removeEventListener('offline', handleOffline);
        };
    }, []);

    const status = useMemo(
        () => normalizeStatus(rawState, isBrowserOnline),
        [rawState, isBrowserOnline]
    );

    // Coordinate banner visibility transitions gracefully
    useEffect(() => {
        const prevStatus = prevStatusRef.current;
        prevStatusRef.current = status;

        if (status === 'connected') {
            hasSettledBootRef.current = true;
            clearBootGrace();
            clearAutoHide();

            const wasOutage = prevStatus === 'lost' || prevStatus === 'reconnecting';
            isDismissedForOutageRef.current = false;

            if (wasOutage && isBannerVisibleRef.current) {
                // Gracefully show green "Connected" briefly before tucking away
                autoHideTimerRef.current = setTimeout(() => {
                    autoHideTimerRef.current = null;
                    setIsBannerVisible(false);
                }, CONNECTED_AUTO_HIDE_MS);
            }
            return;
        }

        // Outage or reconnecting state
        clearAutoHide();

        // Only hold back the initial cold-boot handshake briefly when the device itself is online
        if (!hasSettledBootRef.current && isBrowserOnline && status !== 'connected') {
            if (!bootGraceTimerRef.current) {
                bootGraceTimerRef.current = setTimeout(() => {
                    bootGraceTimerRef.current = null;
                    hasSettledBootRef.current = true;
                    if (!isDismissedForOutageRef.current && prevStatusRef.current !== 'connected') {
                        setIsBannerVisible(true);
                    }
                }, INITIAL_BOOT_GRACE_MS);
            }
            return;
        }

        hasSettledBootRef.current = true;
        clearBootGrace();

        if (!isDismissedForOutageRef.current) {
            manuallyExpandedRef.current = false;
            setIsBannerVisible(true);
        }
    }, [status, rawState, isBrowserOnline, clearAutoHide, clearBootGrace]);

    useEffect(() => {
        return () => {
            clearAutoHide();
            clearBootGrace();
        };
    }, [clearAutoHide, clearBootGrace]);

    const dismissBanner = useCallback(() => {
        clearAutoHide();
        clearBootGrace();
        isDismissedForOutageRef.current = true;
        manuallyExpandedRef.current = false;
        setIsBannerVisible(false);
    }, [clearAutoHide, clearBootGrace]);

    const expandBanner = useCallback(() => {
        clearAutoHide();
        isDismissedForOutageRef.current = false;
        manuallyExpandedRef.current = true;
        setIsBannerVisible(true);
    }, [clearAutoHide]);

    const retryConnection = useCallback(() => {
        SocketService.reconnect();
    }, []);

    const value = useMemo(() => ({
        status,
        rawState,
        isBrowserOnline,
        latency,
        isBannerVisible,
        statusColor: CONNECTION_UI_COLORS[status] || CONNECTION_UI_COLORS.reconnecting,
        dismissBanner,
        expandBanner,
        retryConnection,
    }), [
        status,
        rawState,
        isBrowserOnline,
        latency,
        isBannerVisible,
        dismissBanner,
        expandBanner,
        retryConnection,
    ]);

    return (
        <ConnectionUIContext.Provider value={value}>
            {children}
        </ConnectionUIContext.Provider>
    );
};

export const useConnectionUI = () => {
    const context = useContext(ConnectionUIContext);
    if (!context) {
        throw new Error('useConnectionUI must be used within a ConnectionUIProvider');
    }
    return context;
};

export default ConnectionUIContext;
