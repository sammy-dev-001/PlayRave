import { useState, useEffect, useCallback } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { STORAGE_KEYS } from '../constants/storage';

const MAX_RECENT_GAMES = 10;

async function readIdList(key) {
    try {
        const raw = await AsyncStorage.getItem(key);
        if (!raw) return [];
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed.filter(id => typeof id === 'string') : [];
    } catch (_) {
        return [];
    }
}

async function writeIdList(key, ids) {
    try {
        await AsyncStorage.setItem(key, JSON.stringify(ids));
    } catch (_) {
        // Non-fatal storage failure
    }
}

export function useGamePreferences() {
    const [favorites, setFavorites] = useState([]);
    const [recentGames, setRecentGames] = useState([]);

    useEffect(() => {
        let mounted = true;
        Promise.all([
            readIdList(STORAGE_KEYS.FAVORITE_GAMES),
            readIdList(STORAGE_KEYS.RECENT_GAMES),
        ]).then(([favs, recents]) => {
            if (!mounted) return;
            setFavorites(favs);
            setRecentGames(recents);
        });
        return () => {
            mounted = false;
        };
    }, []);

    const toggleFavorite = useCallback((gameId) => {
        if (!gameId) return;
        setFavorites((prev) => {
            const exists = prev.includes(gameId);
            const next = exists ? prev.filter((id) => id !== gameId) : [gameId, ...prev];
            writeIdList(STORAGE_KEYS.FAVORITE_GAMES, next);
            return next;
        });
    }, []);

    const recordPlayed = useCallback((gameId) => {
        if (!gameId) return;
        setRecentGames((prev) => {
            const next = [gameId, ...prev.filter((id) => id !== gameId)].slice(0, MAX_RECENT_GAMES);
            writeIdList(STORAGE_KEYS.RECENT_GAMES, next);
            return next;
        });
    }, []);

    return { favorites, recentGames, toggleFavorite, recordPlayed };
}
