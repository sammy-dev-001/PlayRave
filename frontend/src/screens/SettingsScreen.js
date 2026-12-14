import React, { useState } from 'react';
import { View, StyleSheet, TouchableOpacity, Switch, TextInput, Alert, Platform } from 'react-native';
import Constants from 'expo-constants';
import * as Updates from 'expo-updates';
import NeonContainer from '../components/NeonContainer';
import NeonText from '../components/NeonText';
import GlassView from '../components/GlassView';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';

const SettingsScreen = ({ navigation }) => {
    const { user, isGuest, updateUsername, logout } = useAuth();
    const [tempName, setTempName] = useState('');
    const [checkingUpdate, setCheckingUpdate] = useState(false);

    const handleCheckForUpdate = async () => {
        if (Platform.OS === 'web' || __DEV__ || !Updates.isEnabled) {
            Alert.alert('Updates Unavailable', 'OTA updates only run in installed preview or production builds.');
            return;
        }
        setCheckingUpdate(true);
        try {
            const { isAvailable } = await Updates.checkForUpdateAsync();
            if (!isAvailable) {
                Alert.alert('Up to Date', 'You are running the latest PlayRave update.');
                return;
            }
            const result = await Updates.fetchUpdateAsync();
            if (result?.isNew) {
                await Updates.reloadAsync();
            } else {
                Alert.alert('Up to Date', 'No new bundle was downloaded.');
            }
        } catch (err) {
            Alert.alert('Update Check Failed', err?.message || 'Could not reach the update server.');
        } finally {
            setCheckingUpdate(false);
        }
    };

    const {
        theme,
        currentThemeId,
        setTheme,
        availableThemes,
        gameSettings,
        updateGameSettings,
        COLORS
    } = useTheme();
    const isGlass = Boolean(theme?.isGlass);
    const isLight = theme?.id === 'cyber';
    const mutedLabelColor = (isGlass || isLight) ? COLORS.textMuted : '#888';

    const timerOptions = [
        { label: 'Unlimited', value: 0 },
        { label: '30 sec', value: 30 },
        { label: '60 sec', value: 60 },
        { label: '90 sec', value: 90 },
        { label: '2 min', value: 120 },
    ];

    const handleTimerChange = (gameType, value) => {
        updateGameSettings(gameType, { turnTimer: value });
    };

    const renderThemeOption = (themeOption) => {
        const isSelected = currentThemeId === themeOption.id;

        return (
            <TouchableOpacity
                key={themeOption.id}
                style={[
                    styles.themeOption,
                    {
                        borderColor: isSelected
                            ? theme.colors.primary
                            : (isLight ? 'rgba(15, 23, 42, 0.16)' : isGlass ? COLORS.borderDefault : '#333'),
                        backgroundColor: isSelected ? `${theme.colors.primary}20` : 'transparent'
                    }
                ]}
                onPress={() => setTheme(themeOption.id)}
            >
                <View
                    style={[
                        styles.themePreview,
                        { backgroundColor: themeOption.preview },
                        themeOption.isGlass && {
                            backgroundColor: 'rgba(56, 189, 248, 0.28)',
                            borderWidth: 1.5,
                            borderColor: 'rgba(255, 255, 255, 0.65)',
                        },
                    ]}
                />
                <NeonText size={16}>{themeOption.emoji} {themeOption.name}</NeonText>
                {isSelected && (
                    <NeonText size={12} color={theme.colors.primary}></NeonText>
                )}
            </TouchableOpacity>
        );
    };

    const renderTimerSelector = (gameType, label) => {
        const currentValue = gameSettings[gameType]?.turnTimer || 0;

        return (
            <View style={styles.settingSection}>
                <NeonText size={14} color={mutedLabelColor} style={styles.settingLabel}>{label}</NeonText>
                <View style={styles.timerOptions}>
                    {timerOptions.map(option => (
                        <TouchableOpacity
                            key={option.value}
                            style={[
                                styles.timerOption,
                                isGlass && { borderColor: COLORS.borderDefault, backgroundColor: 'rgba(255,255,255,0.06)' },
                                isLight && { borderColor: 'rgba(15, 23, 42, 0.2)', backgroundColor: 'rgba(15, 23, 42, 0.04)' },
                                currentValue === option.value && {
                                    backgroundColor: theme.colors.primary,
                                    borderColor: theme.colors.primary
                                }
                            ]}
                            onPress={() => handleTimerChange(gameType, option.value)}
                        >
                            <NeonText
                                size={12}
                                color={currentValue === option.value ? COLORS.onAccent : theme.colors.textPrimary}
                            >
                                {option.label}
                            </NeonText>
                        </TouchableOpacity>
                    ))}
                </View>
            </View>
        );
    };

    return (
        <NeonContainer showBackButton scrollable>
            <View style={styles.container}>
                <NeonText size={28} weight="bold" glow style={styles.title}>
                    Settings
                </NeonText>

                {/* Profile Section */}
                <GlassView
                    material="content"
                    radius={isGlass ? 20 : 16}
                    style={[styles.section, isLight && styles.lightSection]}
                >
                    <NeonText size={18} weight="bold" style={styles.sectionTitle}>👤 Profile</NeonText>
                    <View style={styles.settingSection}>
                        <NeonText size={14} color={mutedLabelColor} style={styles.settingLabel}>Username</NeonText>
                        <TextInput
                            style={[
                                styles.input,
                                { color: theme.colors.textPrimary },
                                isGlass && {
                                    backgroundColor: 'rgba(255,255,255,0.08)',
                                    borderColor: COLORS.borderDefault,
                                    borderRadius: 12,
                                },
                                isLight && {
                                    backgroundColor: '#FFFFFF',
                                    borderColor: 'rgba(15, 23, 42, 0.22)',
                                    borderRadius: 12,
                                },
                            ]}
                            value={tempName || user?.username}
                            onChangeText={setTempName}
                            onEndEditing={() => {
                                if (tempName && tempName.trim() !== user?.username) {
                                    updateUsername(tempName.trim());
                                    setTempName('');
                                }
                            }}
                            placeholder="Enter Name"
                            placeholderTextColor={(isGlass || isLight) ? COLORS.textMuted : '#555'}
                        />
                    </View>
                    {isGuest && (
                        <TouchableOpacity
                            style={styles.resetButton}
                            onPress={() => {
                                Alert.alert("Reset Data?", "This will clear all stats and progress.", [
                                    { text: "Cancel" },
                                    {
                                        text: "Reset", style: 'destructive', onPress: async () => {
                                            await logout();
                                            navigation.navigate('Auth');
                                        }
                                    }
                                ]);
                            }}
                        >
                            <NeonText size={14} color={COLORS.hotPink}>⚠️ Reset Data</NeonText>
                        </TouchableOpacity>
                    )}
                </GlassView>

                {/* Theme Section */}
                <GlassView material="content" radius={isGlass ? 20 : 16} style={styles.section}>
                    <NeonText size={18} weight="bold" style={styles.sectionTitle}>
                        Theme
                    </NeonText>
                    <View style={styles.themeGrid}>
                        {availableThemes.map(renderThemeOption)}
                    </View>
                </GlassView>

                {/* Game Timers Section */}
                <GlassView material="content" radius={isGlass ? 20 : 16} style={styles.section}>
                    <NeonText size={18} weight="bold" style={styles.sectionTitle}>
                        ⏱️ Turn Timers
                    </NeonText>

                    {renderTimerSelector('scrabble', 'Scrabble Turn Timer')}
                    {renderTimerSelector('truthOrDare', 'Truth or Dare Timer')}

                    <View style={styles.settingSection}>
                        <NeonText size={14} color={mutedLabelColor} style={styles.settingLabel}>
                            Trivia Question Timer
                        </NeonText>
                        <View style={styles.timerOptions}>
                            {[10, 15, 20, 30].map(seconds => (
                                <TouchableOpacity
                                    key={seconds}
                                    style={[
                                        styles.timerOption,
                                        isGlass && { borderColor: COLORS.borderDefault, backgroundColor: 'rgba(255,255,255,0.06)' },
                                        isLight && { borderColor: 'rgba(15, 23, 42, 0.2)', backgroundColor: 'rgba(15, 23, 42, 0.04)' },
                                        gameSettings.trivia?.questionTimer === seconds && {
                                            backgroundColor: theme.colors.primary,
                                            borderColor: theme.colors.primary
                                        }
                                    ]}
                                    onPress={() => updateGameSettings('trivia', { questionTimer: seconds })}
                                >
                                    <NeonText
                                        size={12}
                                        color={gameSettings.trivia?.questionTimer === seconds ? COLORS.onAccent : theme.colors.textPrimary}
                                    >
                                        {seconds}s
                                    </NeonText>
                                </TouchableOpacity>
                            ))}
                        </View>
                    </View>
                </GlassView>

                {/* General Settings */}
                <GlassView material="content" radius={isGlass ? 20 : 16} style={styles.section}>
                    <NeonText size={18} weight="bold" style={styles.sectionTitle}>
                        ⚙️ General
                    </NeonText>

                    <View style={styles.toggleRow}>
                        <NeonText size={14}>Sound Effects</NeonText>
                        <Switch
                            value={gameSettings.general?.soundEnabled ?? true}
                            onValueChange={(value) => updateGameSettings('general', { soundEnabled: value })}
                            trackColor={{ false: '#333', true: theme.colors.primary }}
                            thumbColor="#fff"
                        />
                    </View>

                    <View style={styles.toggleRow}>
                        <NeonText size={14}>Vibration</NeonText>
                        <Switch
                            value={gameSettings.general?.vibrationEnabled ?? true}
                            onValueChange={(value) => updateGameSettings('general', { vibrationEnabled: value })}
                            trackColor={{ false: '#333', true: theme.colors.primary }}
                            thumbColor="#fff"
                        />
                    </View>
                </GlassView>

                {/* App & Updates */}
                <GlassView material="content" radius={isGlass ? 20 : 16} style={styles.section}>
                    <NeonText size={18} weight="bold" style={styles.sectionTitle}>
                        📱 App & Updates
                    </NeonText>
                    <View style={styles.metaRow}>
                        <NeonText size={13} color={mutedLabelColor}>Version / Runtime</NeonText>
                        <NeonText size={13}>
                            {Constants.expoConfig?.version || '1.0.1'} (runtime {Updates.runtimeVersion || 'dev'})
                        </NeonText>
                    </View>
                    <View style={styles.metaRow}>
                        <NeonText size={13} color={mutedLabelColor}>Channel</NeonText>
                        <NeonText size={13}>
                            {Updates.channel || 'local'} ({Updates.isEmbeddedLaunch ? 'Embedded APK' : 'OTA Live'})
                        </NeonText>
                    </View>
                    <View style={styles.metaColumn}>
                        <NeonText size={13} color={mutedLabelColor}>Active Update ID</NeonText>
                        <NeonText size={12} color={theme.colors.primary} selectable style={styles.updateIdText}>
                            {Updates.updateId || 'Embedded build (no OTA applied yet)'}
                        </NeonText>
                    </View>
                    {Platform.OS !== 'web' && (
                        <TouchableOpacity
                            style={[
                                styles.updateButton,
                                { borderColor: theme.colors.primary }
                            ]}
                            disabled={checkingUpdate}
                            onPress={handleCheckForUpdate}
                        >
                            <NeonText size={14} weight="bold" color={theme.colors.primary}>
                                {checkingUpdate ? 'Checking & Downloading...' : '⚡ Check for Updates'}
                            </NeonText>
                        </TouchableOpacity>
                    )}
                </GlassView>

                {/* Info */}
                <View style={styles.infoSection}>
                    <NeonText size={12} color={isGlass ? COLORS.textDarkMuted : '#666'} style={styles.infoText}>
                        Theme and settings are saved automatically.
                    </NeonText>
                </View>
            </View>
        </NeonContainer>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
        paddingHorizontal: 10,
    },
    title: {
        textAlign: 'center',
        marginBottom: 30,
    },
    section: {
        marginBottom: 30,
        backgroundColor: 'rgba(255,255,255,0.03)',
        borderRadius: 16,
        padding: 20,
    },
    lightSection: {
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: 'rgba(15, 23, 42, 0.08)',
    },
    sectionTitle: {
        marginBottom: 15,
    },
    themeGrid: {
        gap: 10,
    },
    themeOption: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: 15,
        borderRadius: 12,
        borderWidth: 2,
        gap: 15,
    },
    themePreview: {
        width: 32,
        height: 32,
        borderRadius: 16,
    },
    settingSection: {
        marginBottom: 15,
    },
    settingLabel: {
        marginBottom: 10,
    },
    timerOptions: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
    },
    timerOption: {
        paddingVertical: 8,
        paddingHorizontal: 14,
        borderRadius: 20,
        borderWidth: 1,
        borderColor: '#444',
        backgroundColor: 'rgba(255,255,255,0.05)',
    },
    toggleRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: 12,
        borderBottomWidth: 1,
        borderBottomColor: 'rgba(255,255,255,0.1)',
    },
    infoSection: {
        alignItems: 'center',
        marginTop: 20,
    },
    infoText: {
        textAlign: 'center',
    },
    input: {
        backgroundColor: 'rgba(255,255,255,0.1)',
        borderRadius: 8,
        borderWidth: 1,
        borderColor: '#444',
        padding: 12,
        color: '#fff',
        fontSize: 16,
    },
    resetButton: {
        padding: 12,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: 'rgba(255, 63, 164, 0.3)',
        borderRadius: 8,
        backgroundColor: 'rgba(255, 63, 164, 0.1)',
        marginTop: 10,
    },
    metaRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: 8,
        borderBottomWidth: 1,
        borderBottomColor: 'rgba(255,255,255,0.06)',
    },
    metaColumn: {
        paddingVertical: 10,
        borderBottomWidth: 1,
        borderBottomColor: 'rgba(255,255,255,0.06)',
        gap: 4,
    },
    updateIdText: {
        fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    },
    updateButton: {
        marginTop: 14,
        paddingVertical: 12,
        borderRadius: 10,
        borderWidth: 1,
        alignItems: 'center',
        backgroundColor: 'rgba(0, 240, 255, 0.08)',
    },
});

export default SettingsScreen;
