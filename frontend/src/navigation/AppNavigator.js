import React from 'react';
import { Platform, View } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { GameProvider } from '../context/GameContext';
import { AuthProvider } from '../context/AuthContext';
import { ConnectionUIProvider } from '../context/ConnectionUIContext';
import ErrorBoundary from '../components/ErrorBoundary';
import ConnectionStatusOverlay from '../components/ConnectionStatusOverlay';
import { useThemeVisuals } from '../context/ThemeContext';

// Import Navigation Groups
import { MainGroup } from './groups/MainGroup';
import { AuthGroup } from './groups/AuthGroup';
import { LocalPlayGroup } from './groups/LocalPlayGroup';
import { OnlinePlayGroup } from './groups/OnlinePlayGroup';
import { TournamentGroup } from './groups/TournamentGroup';

const Stack = createNativeStackNavigator();

const AppNavigator = () => {
    const { COLORS, reduceMotion } = useThemeVisuals();
    return (
        <ErrorBoundary
            errorMessage="The app encountered an unexpected error. Please try again."
            showHomeButton={false}
        >
            <AuthProvider>
                <GameProvider>
                    <ConnectionUIProvider>
                        <View style={{ flex: 1 }}>
                            <NavigationContainer>
                                <Stack.Navigator
                                    screenOptions={{
                                        headerShown: false,
                                        contentStyle: { backgroundColor: COLORS.background },
                                        animation: reduceMotion
                                            ? 'none'
                                            : (Platform.OS === 'ios' ? 'default' : 'fade_from_bottom'),
                                        animationDuration: reduceMotion ? 0 : 220,
                                        gestureEnabled: true,
                                        fullScreenGestureEnabled: true,
                                    }}
                                    initialRouteName="Home"
                                >
                                    {MainGroup(Stack)}
                                    {AuthGroup(Stack)}
                                    {LocalPlayGroup(Stack)}
                                    {OnlinePlayGroup(Stack)}
                                    {TournamentGroup(Stack)}
                                </Stack.Navigator>
                            </NavigationContainer>
                            <ConnectionStatusOverlay />
                        </View>
                    </ConnectionUIProvider>
                </GameProvider>
            </AuthProvider>
        </ErrorBoundary>
    );
};

export default AppNavigator;
