import React from 'react';
import LocalPartySetupScreen from '../../screens/LocalPartySetupScreen';
import LocalGameSelectionScreen from '../../screens/LocalGameSelectionScreen';

import LocalCharadesScreen from '../../screens/LocalCharadesScreen';
import LocalTriviaScreen from '../../screens/LocalTriviaScreen';
import LocalTicTacToeScreen from '../../screens/LocalTicTacToeScreen';
import LANModeScreen from '../../screens/LANModeScreen';
import WhotAIDifficultyScreen from '../../screens/WhotAIDifficultyScreen';
import WhotVsAIScreen from '../../screens/WhotVsAIScreen';
import ConnectFourDifficultyScreen from '../../screens/ConnectFourDifficultyScreen';
import ConnectFourScreen from '../../screens/ConnectFourScreen';
import CheckersDifficultyScreen from '../../screens/CheckersDifficultyScreen';
import CheckersVsAIScreen from '../../screens/CheckersVsAIScreen';
import LudoDifficultyScreen from '../../screens/LudoDifficultyScreen';
import LudoVsAIScreen from '../../screens/LudoVsAIScreen';
import LocalMathBlitzScreen from '../../screens/LocalMathBlitzScreen';
import LocalImposterScreen from '../../screens/LocalImposterScreen';
import LocalButtonMashScreen from '../../screens/LocalButtonMashScreen';
import AyoDifficultyScreen from '../../screens/AyoDifficultyScreen';
import AyoVsAIScreen from '../../screens/AyoVsAIScreen';
import SnakesLaddersSetupScreen from '../../screens/SnakesLaddersSetupScreen';
import SnakesLaddersScreen from '../../screens/SnakesLaddersScreen';
import LocalWavelengthScreen from '../../screens/LocalWavelengthScreen';
import DraftDifficultyScreen from '../../screens/DraftDifficultyScreen';
import DraftVsAIScreen from '../../screens/DraftVsAIScreen';

export const LocalPlayGroup = (Stack) => (
    <Stack.Group>
        <Stack.Screen name="LocalPartySetup" component={LocalPartySetupScreen} />
        <Stack.Screen name="LocalGameSelection" component={LocalGameSelectionScreen} />
        <Stack.Screen name="LocalCharades" component={LocalCharadesScreen} />
        <Stack.Screen name="LocalTrivia" component={LocalTriviaScreen} />
        <Stack.Screen name="LocalTicTacToe" component={LocalTicTacToeScreen} />
        <Stack.Screen name="LANMode" component={LANModeScreen} />
        <Stack.Screen name="WhotAIDifficulty" component={WhotAIDifficultyScreen} />
        <Stack.Screen name="WhotVsAI" component={WhotVsAIScreen} />
        <Stack.Screen name="ConnectFourDifficulty" component={ConnectFourDifficultyScreen} />
        <Stack.Screen name="ConnectFour" component={ConnectFourScreen} />
        <Stack.Screen name="CheckersDifficulty" component={CheckersDifficultyScreen} />
        <Stack.Screen name="CheckersVsAI" component={CheckersVsAIScreen} />
        <Stack.Screen name="LudoDifficulty" component={LudoDifficultyScreen} />
        <Stack.Screen name="LudoVsAI" component={LudoVsAIScreen} />
        <Stack.Screen name="LocalMathBlitz" component={LocalMathBlitzScreen} />
        <Stack.Screen name="LocalImposter" component={LocalImposterScreen} />
        <Stack.Screen name="LocalButtonMash" component={LocalButtonMashScreen} />
        <Stack.Screen name="AyoDifficulty" component={AyoDifficultyScreen} />
        <Stack.Screen name="AyoVsAI" component={AyoVsAIScreen} />
        <Stack.Screen name="SnakesLaddersSetup" component={SnakesLaddersSetupScreen} />
        <Stack.Screen name="SnakesLadders" component={SnakesLaddersScreen} />
        <Stack.Screen name="LocalWavelength" component={LocalWavelengthScreen} />
        <Stack.Screen name="DraftDifficulty" component={DraftDifficultyScreen} />
        <Stack.Screen name="DraftVsAI" component={DraftVsAIScreen} />
    </Stack.Group>
);
