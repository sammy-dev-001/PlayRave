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

const GOOGLE_FONTS = {
  Outfit: Outfit_400Regular,
  OutfitBold: Outfit_700Bold,
  Righteous: Righteous_400Regular,
  Orbitron: Orbitron_400Regular,
  OrbitronBold: Orbitron_700Bold,
};

const ICON_FONT_ENTRIES = [
  Ionicons.font,
  Feather.font,
  MaterialCommunityIcons.font,
];

const AppContent = () => {
  const { isLoading } = useTheme();
  const [googleFontsLoaded, googleFontError] = useFonts(
    Platform.OS === 'web' ? {} : GOOGLE_FONTS
  );
  const [iconFontsDone, setIconFontsDone] = useState(Platform.OS === 'web');

  // Preload each icon font independently from Google Fonts so one font failure never
  // aborts the rest; on native, VectorIcons also renders extracted SVG glyph paths directly.
  useEffect(() => {
    if (Platform.OS === 'web') return undefined;

    let active = true;
    (async () => {
      await Promise.allSettled(
        ICON_FONT_ENTRIES.map((fontMap) => Font.loadAsync(fontMap))
      );
      if (active) setIconFontsDone(true);
    })();
    return () => {
      active = false;
    };
  }, []);

  const fontsReady =
    Platform.OS === 'web' ||
    ((googleFontsLoaded || Boolean(googleFontError)) && iconFontsDone);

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
