import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useCallback, useState } from 'react';
import { View, Platform } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import * as SplashScreen from 'expo-splash-screen';
import * as Font from 'expo-font';
import { useFonts } from 'expo-font';
import { Ionicons, Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { Outfit_400Regular, Outfit_700Bold } from '@expo-google-fonts/outfit';
import { Righteous_400Regular } from '@expo-google-fonts/righteous';
import { Orbitron_400Regular, Orbitron_700Bold } from '@expo-google-fonts/orbitron';
import SocketService from './src/services/socket';
import AppNavigator from './src/navigation/AppNavigator';
import OfflineIndicator from './src/components/OfflineIndicator';
import ErrorToast from './src/components/ErrorToast';
import { ThemeProvider, useTheme } from './src/context/ThemeContext';
import HapticService from './src/services/HapticService';
import SoundService from './src/services/SoundService';
import { register as registerServiceWorker } from './src/utils/serviceWorkerRegistration';
import { OTAUpdateManager } from './src/components/OTAUpdateManager';

// Keep the splash screen visible while we fetch resources
SplashScreen.preventAutoHideAsync().catch(() => {
  // Ignored in web
});

const NATIVE_FONTS = {
  Outfit: Outfit_400Regular,
  OutfitBold: Outfit_700Bold,
  Righteous: Righteous_400Regular,
  Orbitron: Orbitron_400Regular,
  OrbitronBold: Orbitron_700Bold,
  ...Ionicons.font,
  ...Feather.font,
  ...MaterialCommunityIcons.font,
};

const ICON_FONT_ENTRIES = [
  Ionicons.font,
  Feather.font,
  MaterialCommunityIcons.font,
];

const AppContent = () => {
  const { isLoading } = useTheme();
  const [fontsLoaded, fontError] = useFonts(
    Platform.OS === 'web' ? {} : NATIVE_FONTS
  );
  const [retryDone, setRetryDone] = useState(Platform.OS === 'web');

  // If the batched useFonts call hits a transient error (e.g. right after an OTA reload),
  // retry loading each vector icon font independently so icons never stay blank.
  useEffect(() => {
    if (Platform.OS === 'web') return;
    if (fontsLoaded) {
      setRetryDone(true);
      return;
    }
    if (!fontError) return;

    let active = true;
    (async () => {
      await Promise.allSettled(
        ICON_FONT_ENTRIES.map((fontMap) => Font.loadAsync(fontMap))
      );
      if (active) setRetryDone(true);
    })();
    return () => { active = false; };
  }, [fontsLoaded, fontError]);

  const fontsReady = Platform.OS === 'web' || fontsLoaded || (Boolean(fontError) && retryDone);

  const onLayoutRootView = useCallback(async () => {
    if (!isLoading && fontsReady) {
      await SplashScreen.hideAsync().catch(() => {});
    }
  }, [isLoading, fontsReady]);

  if (isLoading || !fontsReady) {
    return null;
  }

  return (
    <View style={{ flex: 1 }} onLayout={onLayoutRootView}>
      <OTAUpdateManager>
        <AppNavigator />
        <ErrorToast />
        <OfflineIndicator />
        <StatusBar style="light" />
      </OTAUpdateManager>
    </View>
  );
};

export default function App() {

  useEffect(() => {
    // Pre-warm the backend (wake up Render from sleep)
    const backendUrl = 'https://playrave-59ud.onrender.com/api/health';
    fetch(backendUrl).catch(() => {/* ignore errors, we just want to wake it up */});

    // Register service worker for offline support and auto-updates (web only)
    if (typeof window !== 'undefined' && !window.__EXPO_LOCAL_DEV__) {
      registerServiceWorker();
    }
    
    // Initialize services
    HapticService.init();
    SoundService.init();

    return () => SocketService.disconnect();
  }, []);

  return (
    <SafeAreaProvider>
      <GestureHandlerRootView style={{ flex: 1 }}>
        <ThemeProvider>
          <AppContent />
        </ThemeProvider>
      </GestureHandlerRootView>
    </SafeAreaProvider>
  );
}
