/**
 * LudoVsAIScreen.js
 * 1–4 Player Local Ludo with automatic AI Bot fill & 1-House / 2-House VS AI modes:
 *  - 2-House VS AI (1v1): You control 2 opposite houses (Pink & Yellow) vs 1 AI controlling 2 houses (Cyan & Green). First to bring all 8 tokens home wins.
 *  - 1-House VS AI (4-Way): You control 1 house (Pink) vs 3 separate AI opponents (Cyan, Yellow, Green). First to bring all 4 tokens home wins.
 *  - Local 2–4 Humans: Each human controls their color corner; empty seats fill with AI bots.
 *  - 2 dice per turn, owner-aware blockades & capture protection, safe star squares, kamikaze capture,
 *    and bonus turn on rolling double 6.
 */

import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  View, TouchableOpacity, StyleSheet, Animated, Easing,
  Modal, StatusBar, Text, Platform, useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useThemeVisuals } from '../context/ThemeContext';
import NeonText from '../components/NeonText';
import NeonButton from '../components/NeonButton';
import HapticService from '../services/HapticService';
import { buildLudoSeats } from './LudoDifficultyScreen';
import {
  LUDO_RAVE_THEME,
  LUDO_STACK_OFFSETS,
  LUDO_MID_SAFE_STAR_COLORS,
  LudoHomeBase,
  LudoCenterGoal,
  LudoTrackTile,
  NeonStarToken,
} from '../components/LudoBoardUI';

// ─── Geometry Constants ───────────────────────────────────────────────────────
const GRID = 15;
const USE_NATIVE_DRIVER = Platform.OS !== 'web';

const PLAYER_COLOR = ['#FF007F', '#00FFFF', '#FFD700', '#39FF14']; // P0(Pink), P1(Cyan), P2(Yellow), P3(Green)
const PLAYER_DARK = ['#330018', '#003038', '#332b00', '#0e2200'];

// 52-cell outer track, clockwise
const MAIN_TRACK = [
  // 0-5: bottom col 6, rows 14→9 (P0 entry)
  [14, 6], [13, 6], [12, 6], [11, 6], [10, 6], [9, 6],
  // 6-12: row 8 going left + corner
  [8, 5], [8, 4], [8, 3], [8, 2], [8, 1], [8, 0], [7, 0],
  // 13-18: row 6 going right (P1 entry)
  [6, 0], [6, 1], [6, 2], [6, 3], [6, 4], [6, 5],
  // 19-24: col 6, rows 5→0
  [5, 6], [4, 6], [3, 6], [2, 6], [1, 6], [0, 6],
  // 25-26: top turn
  [0, 7], [0, 8],
  // 27-31: col 8, rows 1→5 (P2 entry at [0,8])
  [1, 8], [2, 8], [3, 8], [4, 8], [5, 8],
  // 32-38: row 6 going right + corner
  [6, 9], [6, 10], [6, 11], [6, 12], [6, 13], [6, 14], [7, 14],
  // 39-44: row 8 going left (P3 entry at [8,14]=39)
  [8, 14], [8, 13], [8, 12], [8, 11], [8, 10], [8, 9],
  // 45-51: col 8, rows 9→14 + turn
  [9, 8], [10, 8], [11, 8], [12, 8], [13, 8], [14, 8], [14, 7],
];

const PLAYER_START = [0, 13, 26, 39];
const SAFE_INDICES = new Set([0, 8, 13, 21, 26, 34, 39, 47]);

// Home columns: 5 cells from outer track toward center [7,7]
const HOME_COLS = [
  [[13, 7], [12, 7], [11, 7], [10, 7], [9, 7]], // P0 Pink   – col 7 going UP
  [[7, 1], [7, 2], [7, 3], [7, 4], [7, 5]],     // P1 Cyan   – row 7 going RIGHT
  [[1, 7], [2, 7], [3, 7], [4, 7], [5, 7]],     // P2 Yellow – col 7 going DOWN
  [[7, 13], [7, 12], [7, 11], [7, 10], [7, 9]], // P3 Green  – row 7 going LEFT
];

const CENTER = [7, 7];

const HOME_CORNERS = [
  { r: 9, c: 0 }, // P0 Pink   bottom-left
  { r: 0, c: 0 }, // P1 Cyan   top-left
  { r: 0, c: 9 }, // P2 Yellow top-right
  { r: 9, c: 9 }, // P3 Green  bottom-right
];
const TOKEN_OFFSETS = [
  { r: 1, c: 1 }, { r: 1, c: 4 },
  { r: 4, c: 1 }, { r: 4, c: 4 },
];

// ─── Token Factory ────────────────────────────────────────────────────────────
const makeTokens = () =>
  [0, 1, 2, 3].flatMap(p =>
    [0, 1, 2, 3].map(id => ({
      player: p,
      id,
      pos: -1,     // -1 = in yard; 0-50 = on main track; 51 = off track (in home col)
      homePos: -1, // -1 = not in home col; 0-4 = home col position; 5 = finished
      finished: false,
    }))
  );

// ─── Board Geometry Helpers ───────────────────────────────────────────────────
const tokenCell = (token) => {
  if (token.finished) return CENTER;
  if (token.pos === -1) {
    const c = HOME_CORNERS[token.player];
    const o = TOKEN_OFFSETS[token.id];
    return [c.r + o.r, c.c + o.c];
  }
  if (token.homePos >= 0) {
    if (token.homePos >= 5) return CENTER;
    return HOME_COLS[token.player][token.homePos];
  }
  return MAIN_TRACK[(PLAYER_START[token.player] + token.pos) % 52];
};

const getAbsIdx = (token) => {
  if (token.pos < 0 || token.pos > 50 || token.homePos >= 0 || token.finished) return -1;
  return (PLAYER_START[token.player] + token.pos) % 52;
};

// ─── Owner-Aware Blockade & Move Validation ───────────────────────────────────
// In 1-house mode, ownerOf(seat) is `seat-0`..`seat-3` (all distinct).
// In 2-house mode, ownerOf(0)=ownerOf(2)='human' and ownerOf(1)=ownerOf(3)='ai'
// so teammate houses never block or capture each other.
const blockadeSet = (tokens, ownerOf) => {
  const counts = {};
  for (const t of tokens) {
    const ai = getAbsIdx(t);
    if (ai < 0) continue;
    const owner = ownerOf(t.player);
    const key = `${ai}_${owner}`;
    counts[key] = (counts[key] || 0) + 1;
  }
  return counts;
};

const isBlockadedFor = (absIdx, movingSeat, bdSet, ownerOf) => {
  const myOwner = ownerOf(movingSeat);
  for (let p = 0; p < 4; p++) {
    const otherOwner = ownerOf(p);
    if (otherOwner !== myOwner && (bdSet[`${absIdx}_${otherOwner}`] || 0) >= 2) {
      return true;
    }
  }
  return false;
};

const isPathClear = (token, steps, bdSet, ownerOf) => {
  for (let s = 1; s <= steps; s++) {
    const newPos = token.pos + s;
    if (newPos > 50) break;
    const ai = (PLAYER_START[token.player] + newPos) % 52;
    if (isBlockadedFor(ai, token.player, bdSet, ownerOf)) return false;
  }
  return true;
};

const canMove = (token, dv, _allTokens, bdSet, ownerOf) => {
  if (token.finished) return false;
  if (token.pos === -1) {
    if (dv !== 6) return false;
    const startAbs = PLAYER_START[token.player];
    return !isBlockadedFor(startAbs, token.player, bdSet, ownerOf);
  }
  if (token.homePos >= 0) {
    return token.homePos + dv <= 5;
  }
  const newPos = token.pos + dv;
  if (newPos > 55) return false;
  return isPathClear(token, Math.min(dv, 51 - token.pos), bdSet, ownerOf);
};

// ─── Move Application & Capture ───────────────────────────────────────────────
const applyMove = (token, dv) => {
  const t = { ...token };
  if (t.pos === -1 && dv === 6) {
    t.pos = 0;
    return t;
  }
  if (t.homePos >= 0) {
    const nh = t.homePos + dv;
    if (nh >= 5) { t.finished = true; t.homePos = 5; }
    else { t.homePos = nh; }
    return t;
  }
  const np = t.pos + dv;
  if (np > 50) {
    const into = np - 51;
    if (into >= 5) { t.finished = true; t.homePos = 5; }
    else { t.homePos = into; }
    t.pos = 51;
  } else {
    t.pos = np;
  }
  return t;
};

const resolveCapture = (movedToken, allTokens, ownerOf) => {
  const absIdx = getAbsIdx(movedToken);
  if (absIdx < 0 || SAFE_INDICES.has(absIdx)) return allTokens;

  const myOwner = ownerOf(movedToken.player);
  const opponentsHere = allTokens.filter(t =>
    ownerOf(t.player) !== myOwner && getAbsIdx(t) === absIdx
  );

  // Only capture a lone vulnerable opponent token (kamikaze crown)
  if (opponentsHere.length === 1) {
    return allTokens.map(t => {
      if (t.player === opponentsHere[0].player && t.id === opponentsHere[0].id) {
        return { ...t, pos: -1, homePos: -1, finished: false };
      }
      if (t.player === movedToken.player && t.id === movedToken.id) {
        return { ...t, pos: 51, homePos: 5, finished: true };
      }
      return t;
    });
  }
  return allTokens;
};

// ─── Owner-Aware AI Heuristics ────────────────────────────────────────────────
const isSquareInDanger = (absIdx, seatIdx, allTokens, bdSet, ownerOf) => {
  if (absIdx < 0 || SAFE_INDICES.has(absIdx)) return false;
  const myOwner = ownerOf(seatIdx);
  if ((bdSet[`${absIdx}_${myOwner}`] || 0) >= 2) return false;
  for (let s = 1; s <= 6; s++) {
    const checkIdx = (absIdx - s + 52) % 52;
    const oppHere = allTokens.filter(t => ownerOf(t.player) !== myOwner && getAbsIdx(t) === checkIdx);
    if (oppHere.length > 0) {
      let pathClear = true;
      for (let step = 1; step <= s; step++) {
        const pathIdx = (checkIdx + step) % 52;
        if (isBlockadedFor(pathIdx, oppHere[0].player, bdSet, ownerOf)) {
          pathClear = false;
          break;
        }
      }
      if (pathClear) return true;
    }
  }
  return false;
};

const scoreAIMove = (token, dv, allTokens, difficulty, ownerOf) => {
  const moved = applyMove(token, dv);
  const bdSet = blockadeSet(allTokens, ownerOf);
  const myOwner = ownerOf(token.player);
  let score = 0;

  if (moved.finished) return 1200 + Math.random() * 10;
  if (moved.homePos >= 0) score += 300 + moved.homePos * 40;
  if (token.pos === -1 && dv === 6) score += 180;

  if (difficulty !== 'easy') {
    const ai = getAbsIdx(moved);
    if (ai >= 0 && !SAFE_INDICES.has(ai)) {
      const oppHere = allTokens.filter(t => ownerOf(t.player) !== myOwner && getAbsIdx(t) === ai);
      if (oppHere.length === 1) score += 400;
    }
  }

  if (difficulty === 'hard') {
    const ai = getAbsIdx(moved);
    const startIdx = getAbsIdx(token);

    if (ai >= 0) {
      const friendsHere = allTokens.filter(
        t => ownerOf(t.player) === myOwner && !(t.player === moved.player && t.id === moved.id) && getAbsIdx(t) === ai
      ).length;
      if (friendsHere >= 1) score += 150;
    }
    if (startIdx >= 0 && isSquareInDanger(startIdx, token.player, allTokens, bdSet, ownerOf)) {
      score += 200;
    }
    if (ai >= 0 && isSquareInDanger(ai, token.player, allTokens, bdSet, ownerOf)) {
      score -= 250;
    }
    if (startIdx >= 0) {
      const friendsAtStart = allTokens.filter(t => ownerOf(t.player) === myOwner && getAbsIdx(t) === startIdx).length;
      if (friendsAtStart >= 2) score -= 100;
    }
  }

  const mi = getAbsIdx(moved);
  if (mi >= 0 && SAFE_INDICES.has(mi)) score += 30;
  if (moved.pos >= 0) score += moved.pos * 2;

  return score + Math.random() * 5;
};

const aiPickToken = (tokens, dv, difficulty, seatIndices, ownerOf) => {
  const bdSet = blockadeSet(tokens, ownerOf);
  const movable = tokens.filter(t =>
    seatIndices.includes(t.player) && canMove(t, dv, tokens, bdSet, ownerOf)
  );
  if (!movable.length) return null;
  if (difficulty === 'easy') return movable[Math.floor(Math.random() * movable.length)];
  let best = null;
  let bestScore = -Infinity;
  for (const t of movable) {
    const s = scoreAIMove(t, dv, tokens, difficulty, ownerOf);
    if (s > bestScore) { bestScore = s; best = t; }
  }
  return best;
};

// ─── Subcomponents ────────────────────────────────────────────────────────────
const DOTS = {
  1: [[50, 50]],
  2: [[25, 25], [75, 75]],
  3: [[25, 25], [50, 50], [75, 75]],
  4: [[25, 25], [25, 75], [75, 25], [75, 75]],
  5: [[25, 25], [25, 75], [50, 50], [75, 25], [75, 75]],
  6: [[25, 25], [25, 75], [50, 25], [50, 75], [75, 25], [75, 75]],
};

const Die = ({ value, size, color, selected, used, style }) => (
  <View style={[{
    width: size, height: size, borderRadius: 12,
    backgroundColor: '#0a0a1a',
    borderWidth: selected ? 3 : 2,
    borderColor: selected ? '#FFD700' : (used ? '#333' : color),
    opacity: used ? 0.3 : 1,
    shadowColor: selected ? '#FFD700' : color,
    shadowOpacity: selected ? 1 : 0.7,
    shadowRadius: selected ? 18 : 10,
    elevation: selected ? 18 : 8,
    position: 'relative',
  }, style]}>
    {!used && (DOTS[value] || []).map(([top, left], i) => (
      <View key={i} style={{
        position: 'absolute',
        width: size * 0.17, height: size * 0.17, borderRadius: 50,
        backgroundColor: selected ? '#FFD700' : color,
        top: `${top}%`, left: `${left}%`,
        transform: [{ translateX: -size * 0.085 }, { translateY: -size * 0.085 }],
        shadowColor: color, shadowOpacity: 1, shadowRadius: 5, elevation: 6,
      }} />
    ))}
  </View>
);

// ─── Component ────────────────────────────────────────────────────────────────
const DOCK_H = 66;

const LudoVsAIScreen = ({ route, navigation }) => {
  const { reduceMotion } = useThemeVisuals();
  const insets = useSafeAreaInsets();
  const { width: SW, height: SH } = useWindowDimensions();
  const {
    players = [],
    isSinglePlayer = true,
    housesPerPlayer = 1,
    p1Houses = [0, 3],
    difficulty = 'medium',
  } = route?.params || {};

  const isTwoHouseMode = housesPerPlayer === 2 && (isSinglePlayer || (players || []).length <= 2);

  const BOARD_PX = useMemo(() => {
    const availW = SW - 14 - insets.left - insets.right;
    // Reserve space for header, scoreBar, status line, plus Top & Bottom corner dice docks
    const availH = SH - insets.top - insets.bottom - (124 + DOCK_H * 2);
    return Math.max(225, Math.floor(Math.min(availW, availH, 460)));
  }, [SW, SH, insets.top, insets.bottom, insets.left, insets.right]);
  const CELL = useMemo(() => Math.max(15, Math.floor(BOARD_PX / GRID)), [BOARD_PX]);
  const BOARD_SIZE = CELL * GRID;
  const DIE_SIZE = useMemo(
    () => Math.min(44, Math.max(36, Math.floor(BOARD_SIZE * 0.115))),
    [BOARD_SIZE]
  );

  const seats = useMemo(
    () => buildLudoSeats(players, isSinglePlayer, isTwoHouseMode ? 2 : 1, p1Houses),
    [players, isSinglePlayer, isTwoHouseMode, p1Houses]
  );

  // Build turn controllers: 2 controllers in 2-house 1v1 mode (1v1 vs AI or 2-human face-to-face), 4 in 1-house mode
  const controllers = useMemo(() => {
    if (isTwoHouseMode) {
      const p1Seats = seats.filter((s) => s.ownerId === 'p1');
      const p2Seats = seats.filter((s) => s.ownerId === 'p2');
      const makeCtrl = (id, list) => {
        const indices = list.map((s) => s.idx);
        const primary = list[0];
        const secondary = list[1];
        const allTop = indices.length === 2 && indices.every((i) => i === 1 || i === 2);
        const allBottom = indices.length === 2 && indices.every((i) => i === 0 || i === 3);
        return {
          id,
          name: primary.name,
          isAI: primary.isAI,
          seatIndices: indices,
          color: primary.color,
          secondaryColor: secondary?.color || null,
          darkBg: PLAYER_DARK[primary.idx],
          colorName: secondary ? `${primary.colorName} & ${secondary.colorName}` : primary.colorName,
          dockMode: allTop ? 'top-center' : allBottom ? 'bottom-center' : 'corner',
        };
      };
      return [makeCtrl('p1', p1Seats), makeCtrl('p2', p2Seats)];
    }
    return seats.map((s) => ({
      id: s.ownerId,
      name: s.name,
      isAI: s.isAI,
      seatIndices: [s.idx],
      color: s.color,
      secondaryColor: null,
      darkBg: PLAYER_DARK[s.idx],
      colorName: s.colorName,
      dockMode: 'corner',
    }));
  }, [seats, isTwoHouseMode]);

  const ownerOfSeat = useCallback(
    (seatIdx) => seats[seatIdx]?.ownerId || `seat-${seatIdx}`,
    [seats]
  );

  const controllersRef = useRef(controllers);
  useEffect(() => { controllersRef.current = controllers; }, [controllers]);
  const ownerOfRef = useRef(ownerOfSeat);
  useEffect(() => { ownerOfRef.current = ownerOfSeat; }, [ownerOfSeat]);

  // Game state
  const [tokens, setTokens] = useState(makeTokens);
  const [turnIdx, setTurnIdx] = useState(0); // 0..controllers.length-1
  const [dice, setDice] = useState([1, 1]);
  const [usedDice, setUsedDice] = useState([false, false]);
  const [selectedDie, setSelectedDie] = useState(null);
  const [rolled, setRolled] = useState(false);
  const [movable, setMovable] = useState([]);
  const [winner, setWinner] = useState(null); // controller object
  const [isRolling, setIsRolling] = useState(false);
  const [showWinner, setShowWinner] = useState(false);
  const [message, setMessage] = useState(() => `${controllers[0].name}'s turn (${controllers[0].colorName})! Roll dice.`);
  const [winScale] = useState(() => new Animated.Value(0));

  // Refs
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const dockPopAnim = useRef(new Animated.Value(1)).current;
  const rollingDiceAnim = useRef([
    {
      x: new Animated.Value(0),
      y: new Animated.Value(0),
      scale: new Animated.Value(1),
      rot: new Animated.Value(0),
    },
    {
      x: new Animated.Value(0),
      y: new Animated.Value(0),
      scale: new Animated.Value(1),
      rot: new Animated.Value(0),
    },
  ]).current;
  const activeRollAnimRef = useRef(null);
  const shuffleIntervalRef = useRef(null);
  const tokenRef = useRef(tokens);
  const timersRef = useRef([]);

  useEffect(() => { tokenRef.current = tokens; }, [tokens]);

  const addTimeout = useCallback((fn, ms) => {
    const id = setTimeout(fn, ms);
    timersRef.current.push(id);
    return id;
  }, []);

  const clearAllTimers = useCallback(() => {
    timersRef.current.forEach(clearTimeout);
    timersRef.current = [];
    if (shuffleIntervalRef.current) {
      clearInterval(shuffleIntervalRef.current);
      shuffleIntervalRef.current = null;
    }
    if (activeRollAnimRef.current) {
      activeRollAnimRef.current.stop();
      activeRollAnimRef.current = null;
    }
  }, []);

  useEffect(() => () => clearAllTimers(), [clearAllTimers]);

  // Subtle spring pop when the dice tray moves to the next player's house
  useEffect(() => {
    if (reduceMotion) {
      dockPopAnim.setValue(1);
      return;
    }
    dockPopAnim.setValue(0.86);
    Animated.spring(dockPopAnim, {
      toValue: 1,
      friction: 6,
      tension: 120,
      useNativeDriver: USE_NATIVE_DRIVER,
    }).start();
  }, [turnIdx, reduceMotion, dockPopAnim]);

  useEffect(() => {
    if (movable.length > 0) {
      pulseAnim.setValue(1);
      const loop = Animated.loop(Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 1.18, duration: 420, useNativeDriver: USE_NATIVE_DRIVER }),
        Animated.timing(pulseAnim, { toValue: 1, duration: 420, useNativeDriver: USE_NATIVE_DRIVER }),
      ]));
      loop.start();
      return () => loop.stop();
    }
    pulseAnim.setValue(1);
    return undefined;
  }, [movable, pulseAnim]);

  // Compute exact dock origin (center of each die inside playStage) for a controller
  const getDockDieCenters = useCallback((ctrl) => {
    const dockMode = ctrl?.dockMode || 'corner';
    const seatIdx = ctrl?.seatIndices?.[0] ?? 0;
    const dieGap = 8;

    if (dockMode === 'top-center' || dockMode === 'bottom-center') {
      const dockY = dockMode === 'top-center' ? DOCK_H / 2 : DOCK_H + BOARD_SIZE + DOCK_H / 2;
      const midX = BOARD_SIZE / 2;
      return [
        { x: midX - (DIE_SIZE + dieGap) / 2, y: dockY },
        { x: midX + (DIE_SIZE + dieGap) / 2, y: dockY },
      ];
    }

    // Seat 0 (Pink): bottom-left | Seat 1 (Cyan): top-left
    // Seat 2 (Yellow): top-right | Seat 3 (Green): bottom-right
    const isTop = seatIdx === 1 || seatIdx === 2;
    const isLeft = seatIdx === 0 || seatIdx === 1;
    const dockY = isTop ? DOCK_H / 2 : DOCK_H + BOARD_SIZE + DOCK_H / 2;
    const trayPad = 10;
    const leftEdgeX = isLeft
      ? trayPad + DIE_SIZE / 2
      : BOARD_SIZE - trayPad - DIE_SIZE * 1.5 - dieGap;
    return [
      { x: leftEdgeX, y: dockY },
      { x: leftEdgeX + DIE_SIZE + dieGap, y: dockY },
    ];
  }, [BOARD_SIZE, DIE_SIZE]);

  /**
   * 4-stage realistic tabletop dice throw:
   *  1) Toss out from the active player's house corner/edge onto the board center (arc lift + spin)
   *  2) Damped double bounce + short skid into organic resting tilt & final faces [d1, d2]
   *  3) Brief hold on the board so everyone sees the fallen dice
   *  4) Smooth glide back into the player's dock (straightening to nearest upright 360°)
   */
  const playDiceRollOut = useCallback((ctrl, finalDice, { isAI = false, onFinished }) => {
    if (shuffleIntervalRef.current) {
      clearInterval(shuffleIntervalRef.current);
      shuffleIntervalRef.current = null;
    }
    if (activeRollAnimRef.current) {
      activeRollAnimRef.current.stop();
      activeRollAnimRef.current = null;
    }

    setIsRolling(true);

    if (reduceMotion) {
      setDice(finalDice);
      addTimeout(() => {
        setIsRolling(false);
        onFinished?.();
      }, 180);
      return;
    }

    const origins = getDockDieCenters(ctrl);
    const centerX = BOARD_SIZE / 2;
    const centerY = DOCK_H + BOARD_SIZE / 2;

    // Slight natural scatter around the center arena so dice never overlap
    const jitter = () => (Math.random() - 0.5) * 16;
    const spread = Math.max(DIE_SIZE * 0.72, 28);
    const targets = [
      {
        x: centerX - spread + jitter(),
        y: centerY - 6 + jitter(),
        spinDir: 1,
        restTilt: (Math.random() - 0.5) * 28,
      },
      {
        x: centerX + spread + jitter(),
        y: centerY + 10 + jitter(),
        spinDir: -1,
        restTilt: (Math.random() - 0.5) * 28,
      },
    ];

    const tossMs = isAI ? 270 : 330;
    const bounce1Ms = isAI ? 130 : 160;
    const bounce2Ms = isAI ? 115 : 140;
    const holdMs = isAI ? 260 : 380;
    const returnMs = isAI ? 250 : 310;

    // Initialize at exact dock origins
    [0, 1].forEach((i) => {
      rollingDiceAnim[i].x.setValue(origins[i].x);
      rollingDiceAnim[i].y.setValue(origins[i].y);
      rollingDiceAnim[i].scale.setValue(1);
      rollingDiceAnim[i].rot.setValue(0);
    });

    if (!isAI) HapticService.impact('medium');

    // Rapid face tumble during flight, snapping to real [d1, d2] on first bounce
    shuffleIntervalRef.current = setInterval(() => {
      setDice([Math.ceil(Math.random() * 6), Math.ceil(Math.random() * 6)]);
    }, 55);

    addTimeout(() => {
      if (!isAI) HapticService.impact('medium');
    }, tossMs);

    addTimeout(() => {
      if (shuffleIntervalRef.current) {
        clearInterval(shuffleIntervalRef.current);
        shuffleIntervalRef.current = null;
      }
      setDice(finalDice);
      if (!isAI) HapticService.impact('light');
    }, tossMs + bounce1Ms * 0.65);

    addTimeout(() => {
      if (!isAI) HapticService.notification('success');
    }, tossMs + bounce1Ms + bounce2Ms);

    const buildDieSequence = (i) => {
      const a = rollingDiceAnim[i];
      const orig = origins[i];
      const tgt = targets[i];
      const dx = tgt.x - orig.x;
      const dy = tgt.y - orig.y;

      // Impact 1 lands at ~84% along the throw vector, then skids to 96% and 100%
      const hit1X = orig.x + dx * 0.84;
      const hit1Y = orig.y + dy * 0.84;
      const hit2X = orig.x + dx * 0.96;
      const hit2Y = orig.y + dy * 0.96;

      const fullTurns = tgt.spinDir * 720; // 2 crisp full rotations
      const settleRot = fullTurns + tgt.restTilt;

      return Animated.sequence([
        // 1) Launch arc from player's house onto the board
        Animated.parallel([
          Animated.timing(a.x, {
            toValue: hit1X,
            duration: tossMs,
            easing: Easing.out(Easing.quad),
            useNativeDriver: USE_NATIVE_DRIVER,
          }),
          Animated.timing(a.y, {
            toValue: hit1Y,
            duration: tossMs,
            easing: Easing.out(Easing.quad),
            useNativeDriver: USE_NATIVE_DRIVER,
          }),
          Animated.sequence([
            Animated.timing(a.scale, {
              toValue: 1.38,
              duration: Math.round(tossMs * 0.5),
              easing: Easing.out(Easing.quad),
              useNativeDriver: USE_NATIVE_DRIVER,
            }),
            Animated.timing(a.scale, {
              toValue: 0.93,
              duration: Math.round(tossMs * 0.5),
              easing: Easing.in(Easing.quad),
              useNativeDriver: USE_NATIVE_DRIVER,
            }),
          ]),
          Animated.timing(a.rot, {
            toValue: fullTurns * 0.78,
            duration: tossMs,
            easing: Easing.out(Easing.quad),
            useNativeDriver: USE_NATIVE_DRIVER,
          }),
        ]),
        // 2) First tabletop bounce + skid
        Animated.parallel([
          Animated.timing(a.x, {
            toValue: hit2X,
            duration: bounce1Ms,
            easing: Easing.out(Easing.quad),
            useNativeDriver: USE_NATIVE_DRIVER,
          }),
          Animated.timing(a.y, {
            toValue: hit2Y,
            duration: bounce1Ms,
            easing: Easing.out(Easing.quad),
            useNativeDriver: USE_NATIVE_DRIVER,
          }),
          Animated.sequence([
            Animated.timing(a.scale, {
              toValue: 1.16,
              duration: Math.round(bounce1Ms * 0.45),
              easing: Easing.out(Easing.quad),
              useNativeDriver: USE_NATIVE_DRIVER,
            }),
            Animated.timing(a.scale, {
              toValue: 0.97,
              duration: Math.round(bounce1Ms * 0.55),
              easing: Easing.in(Easing.quad),
              useNativeDriver: USE_NATIVE_DRIVER,
            }),
          ]),
          Animated.timing(a.rot, {
            toValue: fullTurns * 0.95 + tgt.restTilt * 0.5,
            duration: bounce1Ms,
            easing: Easing.out(Easing.quad),
            useNativeDriver: USE_NATIVE_DRIVER,
          }),
        ]),
        // 3) Second tiny bounce + settle into resting tilt
        Animated.parallel([
          Animated.timing(a.x, {
            toValue: tgt.x,
            duration: bounce2Ms,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: USE_NATIVE_DRIVER,
          }),
          Animated.timing(a.y, {
            toValue: tgt.y,
            duration: bounce2Ms,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: USE_NATIVE_DRIVER,
          }),
          Animated.sequence([
            Animated.timing(a.scale, {
              toValue: 1.07,
              duration: Math.round(bounce2Ms * 0.45),
              easing: Easing.out(Easing.quad),
              useNativeDriver: USE_NATIVE_DRIVER,
            }),
            Animated.timing(a.scale, {
              toValue: 1.04,
              duration: Math.round(bounce2Ms * 0.55),
              easing: Easing.inOut(Easing.quad),
              useNativeDriver: USE_NATIVE_DRIVER,
            }),
          ]),
          Animated.timing(a.rot, {
            toValue: settleRot,
            duration: bounce2Ms,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: USE_NATIVE_DRIVER,
          }),
        ]),
        // 4) Hold on the board so everyone clearly sees the result
        Animated.delay(holdMs),
        // 5) Smooth glide back into the player's corner dock (straighten to nearest 360° multiple)
        Animated.parallel([
          Animated.timing(a.x, {
            toValue: orig.x,
            duration: returnMs,
            easing: Easing.inOut(Easing.cubic),
            useNativeDriver: USE_NATIVE_DRIVER,
          }),
          Animated.timing(a.y, {
            toValue: orig.y,
            duration: returnMs,
            easing: Easing.inOut(Easing.cubic),
            useNativeDriver: USE_NATIVE_DRIVER,
          }),
          Animated.timing(a.scale, {
            toValue: 1,
            duration: returnMs,
            easing: Easing.inOut(Easing.cubic),
            useNativeDriver: USE_NATIVE_DRIVER,
          }),
          Animated.timing(a.rot, {
            toValue: fullTurns,
            duration: returnMs,
            easing: Easing.inOut(Easing.cubic),
            useNativeDriver: USE_NATIVE_DRIVER,
          }),
        ]),
      ]);
    };

    const composite = Animated.parallel([buildDieSequence(0), buildDieSequence(1)]);
    activeRollAnimRef.current = composite;
    composite.start(({ finished }) => {
      if (shuffleIntervalRef.current) {
        clearInterval(shuffleIntervalRef.current);
        shuffleIntervalRef.current = null;
      }
      activeRollAnimRef.current = null;
      if (!finished) return;
      setDice(finalDice);
      setIsRolling(false);
      onFinished?.();
    });
  }, [BOARD_SIZE, DIE_SIZE, getDockDieCenters, rollingDiceAnim, reduceMotion, addTimeout]);

  const computeMovable = useCallback((dv, currentTokens, seatIndices) => {
    const ownerFn = ownerOfRef.current;
    const bdSet = blockadeSet(currentTokens, ownerFn);
    return currentTokens.filter(t =>
      seatIndices.includes(t.player) && canMove(t, dv, currentTokens, bdSet, ownerFn)
    );
  }, []);

  const isControllerDone = (tks, seatIndices) =>
    tks.filter(t => seatIndices.includes(t.player)).every(t => t.finished);

  const advanceTurn = useCallback((fromTurnIdx, diceVals) => {
    const rolledDouble6 = diceVals[0] === 6 && diceVals[1] === 6;
    setRolled(false);
    setMovable([]);
    setSelectedDie(null);
    setUsedDice([false, false]);

    const list = controllersRef.current;
    if (rolledDouble6) {
      const ctrl = list[fromTurnIdx];
      setMessage(`${ctrl.name} rolled double 6! Roll again!`);
      return;
    }

    const nextIdx = (fromTurnIdx + 1) % list.length;
    const nextCtrl = list[nextIdx];
    setTurnIdx(nextIdx);
    setMessage(
      nextCtrl.isAI
        ? `${nextCtrl.name} (${nextCtrl.colorName}) is thinking…`
        : `${nextCtrl.name}'s turn (${nextCtrl.colorName})! Tap to roll.`
    );
  }, []);

  const executeHumanMove = useCallback((token, dieIdx, currentDice, currentUsedDice, currentTokens, currentTurnIdx) => {
    const ctrl = controllersRef.current[currentTurnIdx];
    const ownerFn = ownerOfRef.current;
    const dv = currentDice[dieIdx];
    const bdSet = blockadeSet(currentTokens, ownerFn);
    if (!canMove(token, dv, currentTokens, bdSet, ownerFn)) return;

    HapticService.impact('light');
    const moved = applyMove(token, dv);
    let nextTokens = currentTokens.map(t =>
      t.player === token.player && t.id === token.id ? moved : t
    );
    nextTokens = resolveCapture(moved, nextTokens, ownerFn);

    setTokens(nextTokens);
    setMovable([]);

    const newUsed = [...currentUsedDice];
    newUsed[dieIdx] = true;
    setSelectedDie(null);

    if (isControllerDone(nextTokens, ctrl.seatIndices)) {
      setWinner(ctrl);
      Animated.spring(winScale, { toValue: 1, friction: 5, tension: 80, useNativeDriver: USE_NATIVE_DRIVER }).start();
      addTimeout(() => setShowWinner(true), 500);
      return;
    }

    const otherIdx = dieIdx === 0 ? 1 : 0;
    if (!newUsed[otherIdx]) {
      const mv2 = computeMovable(currentDice[otherIdx], nextTokens, ctrl.seatIndices);
      if (mv2.length > 0) {
        if (mv2.length === 1) {
          setUsedDice(newUsed);
          addTimeout(() => executeHumanMove(mv2[0], otherIdx, currentDice, newUsed, nextTokens, currentTurnIdx), 380);
        } else {
          setUsedDice(newUsed);
          setMovable(mv2);
          setSelectedDie(otherIdx);
          setMessage('Use your second die — tap a glowing token.');
        }
        return;
      }
    }

    setUsedDice([true, true]);
    advanceTurn(currentTurnIdx, currentDice);
  }, [advanceTurn, addTimeout, winScale, computeMovable]);

  const activeCtrl = controllers[turnIdx] || controllers[0];
  const activeDockSeat = activeCtrl.seatIndices[0] ?? 0;

  const rollDice = useCallback(() => {
    if (rolled || winner || activeCtrl.isAI || isRolling) return;
    const d1 = Math.ceil(Math.random() * 6);
    const d2 = Math.ceil(Math.random() * 6);
    const currentDice = [d1, d2];

    setMessage(`${activeCtrl.name} rolls…`);
    playDiceRollOut(activeCtrl, currentDice, {
      isAI: false,
      onFinished: () => {
        setRolled(true);
        setUsedDice([false, false]);
        setSelectedDie(null);
        setMovable([]);

        const mv1 = computeMovable(d1, tokenRef.current, activeCtrl.seatIndices);
        const mv2 = computeMovable(d2, tokenRef.current, activeCtrl.seatIndices);
        if (mv1.length === 0 && mv2.length === 0) {
          setMessage(`${activeCtrl.name}: Rolled ${d1} & ${d2} — no moves! Passing…`);
          addTimeout(() => advanceTurn(turnIdx, currentDice), 1000);
        } else {
          const allMovable = [...mv1, ...mv2].filter(
            (v, i, a) => a.findIndex(t => t.player === v.player && t.id === v.id) === i
          );
          setMovable(allMovable);
          setMessage(`${activeCtrl.name}: Select a die or tap a glowing token.`);
        }
      },
    });
  }, [rolled, winner, activeCtrl, isRolling, playDiceRollOut, turnIdx, advanceTurn, addTimeout, computeMovable]);

  const selectDie = (idx) => {
    if (!rolled || usedDice[idx] || activeCtrl.isAI || winner) return;
    HapticService.impact('light');
    const mv = computeMovable(dice[idx], tokenRef.current, activeCtrl.seatIndices);

    if (mv.length === 1) {
      executeHumanMove(mv[0], idx, dice, usedDice, tokenRef.current, turnIdx);
    } else {
      setSelectedDie(idx);
      setMovable(mv);
      setMessage(
        mv.length === 0
          ? `No moves for ${dice[idx]}. Try the other die.`
          : `${activeCtrl.name}: Now tap a glowing token.`
      );
    }
  };

  const moveHumanToken = useCallback((token) => {
    if (!rolled || activeCtrl.isAI || !activeCtrl.seatIndices.includes(token.player)) return;

    if (selectedDie !== null) {
      executeHumanMove(token, selectedDie, dice, usedDice, tokenRef.current, turnIdx);
    } else {
      const can1 = !usedDice[0] && computeMovable(dice[0], tokenRef.current, activeCtrl.seatIndices)
        .some(t => t.player === token.player && t.id === token.id);
      const can2 = !usedDice[1] && computeMovable(dice[1], tokenRef.current, activeCtrl.seatIndices)
        .some(t => t.player === token.player && t.id === token.id);

      const options = [];
      if (can1) options.push(() => executeHumanMove(token, 0, dice, usedDice, tokenRef.current, turnIdx));
      if (can2) options.push(() => executeHumanMove(token, 1, dice, usedDice, tokenRef.current, turnIdx));

      if (options.length === 1) {
        options[0]();
      } else if (options.length > 1) {
        setMessage('Tap one of your dice first!');
        HapticService.notification('warning');
      }
    }
  }, [selectedDie, rolled, activeCtrl, turnIdx, dice, usedDice, executeHumanMove, computeMovable]);

  // ── AI Bot Turn Effect ─────────────────────────────────────────────────────
  useEffect(() => {
    const ctrl = controllersRef.current[turnIdx];
    if (winner || !ctrl?.isAI || rolled) return;

    const delayRoll = { easy: 450, medium: 650, hard: 800 }[difficulty] ?? 650;

    const t1 = addTimeout(() => {
      const d1 = Math.ceil(Math.random() * 6);
      const d2 = Math.ceil(Math.random() * 6);
      const diceVals = [d1, d2];

      playDiceRollOut(ctrl, diceVals, {
        isAI: true,
        onFinished: () => {
          setRolled(true);
          setUsedDice([false, false]);

          addTimeout(() => {
            const ownerFn = ownerOfRef.current;
            let current = tokenRef.current;
            const used = [false, false];

            // 2 passes so if die 1 is a 6 that spawns a token, die 0 can advance it
            for (let pass = 0; pass < 2; pass++) {
              for (let i = 0; i < 2; i++) {
                if (used[i]) continue;
                const chosen = aiPickToken(current, diceVals[i], difficulty, ctrl.seatIndices, ownerFn);
                if (!chosen) continue;

                const moved = applyMove(chosen, diceVals[i]);
                let next = current.map(t =>
                  t.player === chosen.player && t.id === chosen.id ? moved : t
                );
                next = resolveCapture(moved, next, ownerFn);
                current = next;
                used[i] = true;
              }
            }

            setTokens(current);
            setUsedDice([true, true]);

            if (isControllerDone(current, ctrl.seatIndices)) {
              setWinner(ctrl);
              Animated.spring(winScale, { toValue: 1, friction: 5, tension: 80, useNativeDriver: USE_NATIVE_DRIVER }).start();
              addTimeout(() => setShowWinner(true), 500);
              return;
            }

            addTimeout(() => {
              advanceTurn(turnIdx, diceVals);
            }, 420);
          }, 260);
        },
      });
    }, delayRoll);

    return () => clearTimeout(t1);
  }, [turnIdx, rolled, winner, difficulty, addTimeout, playDiceRollOut, advanceTurn, winScale]);

  const reset = () => {
    clearAllTimers();
    setIsRolling(false);
    setTokens(makeTokens());
    setTurnIdx(0);
    setDice([1, 1]);
    setUsedDice([false, false]);
    setSelectedDie(null);
    setRolled(false);
    setMovable([]);
    setWinner(null);
    setShowWinner(false);
    setMessage(`${controllers[0].name}'s turn (${controllers[0].colorName})! Roll dice.`);
    winScale.setValue(0);
  };

  // ── Render Board Cell ─────────────────────────────────────────────────────
  const renderCell = (row, col) => {
    const inBase = [
      row >= 9 && row <= 14 && col >= 0 && col <= 5,
      row >= 0 && row <= 5 && col >= 0 && col <= 5,
      row >= 0 && row <= 5 && col >= 9 && col <= 14,
      row >= 9 && row <= 14 && col >= 9 && col <= 14,
    ];
    const isBaseCell = inBase.some(Boolean);
    const isCenterArea = row >= 6 && row <= 8 && col >= 6 && col <= 8;

    let homeColColor = null;
    let startColor = null;

    if (!isBaseCell && !isCenterArea) {
      if (col === 7 && row >= 9 && row <= 13) homeColColor = PLAYER_COLOR[0];
      if (row === 7 && col >= 1 && col <= 5) homeColColor = PLAYER_COLOR[1];
      if (col === 7 && row >= 1 && row <= 5) homeColColor = PLAYER_COLOR[2];
      if (row === 7 && col >= 9 && col <= 13) homeColColor = PLAYER_COLOR[3];

      const startCells = PLAYER_START.map(i => MAIN_TRACK[i]);
      const startIdx = startCells.findIndex(([r, c]) => r === row && c === col);
      if (startIdx >= 0) startColor = PLAYER_COLOR[startIdx];
    }

    const tIdx = MAIN_TRACK.findIndex(([r, c]) => r === row && c === col);
    const isSafe = tIdx >= 0 && SAFE_INDICES.has(tIdx);

    const here = tokens.filter(t => {
      const [r, c] = tokenCell(t);
      return r === row && c === col;
    }).sort((a, b) => {
      const aMovable = movable.some(m => m.player === a.player && m.id === a.id);
      const bMovable = movable.some(m => m.player === b.player && m.id === b.id);
      return (aMovable === bMovable) ? 0 : aMovable ? 1 : -1;
    });

    let directionArrow = null;
    if (row === 14 && col === 7) directionArrow = { direction: 'up', color: PLAYER_COLOR[0] };
    else if (row === 7 && col === 0) directionArrow = { direction: 'right', color: PLAYER_COLOR[1] };
    else if (row === 0 && col === 7) directionArrow = { direction: 'down', color: PLAYER_COLOR[2] };
    else if (row === 7 && col === 14) directionArrow = { direction: 'left', color: PLAYER_COLOR[3] };

    const safeStarColor = startColor || LUDO_MID_SAFE_STAR_COLORS[`${row}_${col}`] || '#FFD700';

    const tokenElements = here.length > 0 && (
      <View style={styles.stack} pointerEvents="box-none">
        {here.slice(0, 4).map((t, idx) => {
          const k = `${t.player}_${t.id}`;
          const isMovable = movable.some(m => m.player === t.player && m.id === t.id);
          const isStacked = here.length > 1;

          let tx = 0;
          let ty = 0;
          if (isStacked) {
            const off = LUDO_STACK_OFFSETS[idx % 4];
            tx = off.x * CELL;
            ty = off.y * CELL;
          }

          const canTapToken = isMovable && !activeCtrl.isAI && activeCtrl.seatIndices.includes(t.player);
          const baseScale = isStacked ? (isMovable ? 0.88 : 0.68) : (isMovable ? 1.06 : 0.94);

          return (
            <TouchableOpacity
              key={k}
              onPress={() => canTapToken ? moveHumanToken(t) : null}
              disabled={!canTapToken}
              activeOpacity={0.75}
              style={[styles.tokenWrap, {
                zIndex: 10 + idx,
                transform: [{ translateX: tx }, { translateY: ty }],
              }]}
            >
              <Animated.View style={isMovable ? { transform: [{ scale: pulseAnim }] } : undefined}>
                <View style={{ transform: [{ scale: baseScale }] }}>
                  <NeonStarToken
                    color={PLAYER_COLOR[t.player]}
                    size={Math.floor(CELL * 0.86)}
                    isMovable={isMovable}
                  />
                </View>
              </Animated.View>
              {isStacked && idx === Math.min(here.length - 1, 3) && here.length > 4 && (
                <View style={styles.badge}>
                  <Text style={{ fontSize: 7, color: '#000', fontWeight: 'bold' }}>{here.length}</Text>
                </View>
              )}
            </TouchableOpacity>
          );
        })}
      </View>
    );

    if (isBaseCell || isCenterArea) {
      return (
        <View
          key={`${row}_${col}`}
          style={[styles.cell, { width: CELL, height: CELL, backgroundColor: 'transparent' }]}
          pointerEvents="box-none"
        >
          {tokenElements}
        </View>
      );
    }

    return (
      <LudoTrackTile
        key={`${row}_${col}`}
        size={CELL}
        startColor={startColor}
        homeColColor={homeColColor}
        isSafeStar={isSafe && here.length === 0}
        safeStarColor={safeStarColor}
        directionArrow={directionArrow}
      >
        {tokenElements}
      </LudoTrackTile>
    );
  };

  // ── Active Dice Tray Builder (supports corner docking AND centered face-to-face docking) ──
  const buildActiveTray = ({ isRightSide = false, rotate180 = false, keyProp }) => {
    const canRoll = !rolled && !activeCtrl.isAI && !isRolling;
    const statusLabel = isRolling
      ? 'ROLLING…'
      : activeCtrl.isAI
        ? 'AI TURN'
        : !rolled
          ? 'ROLL'
          : usedDice[0] && usedDice[1]
            ? 'DONE'
            : 'PICK DIE';

    const labelBlock = (
      <View style={[styles.trayInfo, isRightSide && { alignItems: 'flex-end' }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          {canRoll && <Ionicons name="dice-outline" size={14} color={activeCtrl.color} />}
          {activeCtrl.isAI && <Ionicons name="hardware-chip-outline" size={12} color={activeCtrl.color} />}
          <NeonText size={11} weight="bold" color={activeCtrl.color}>
            {statusLabel}
          </NeonText>
        </View>
        <NeonText size={9} color="#9CA3AF" numberOfLines={1} style={{ maxWidth: 88 }}>
          {activeCtrl.name}
        </NeonText>
      </View>
    );

    const dicePair = (
      <View style={[styles.trayDicePair, isRolling && { opacity: 0 }]}>
        {[0, 1].map((idx) => {
          const canSelect = rolled && !usedDice[idx] && !activeCtrl.isAI && !winner && !isRolling;
          return (
            <TouchableOpacity
              key={idx}
              onPress={() => (canSelect ? selectDie(idx) : canRoll ? rollDice() : null)}
              activeOpacity={0.8}
              disabled={isRolling || activeCtrl.isAI}
            >
              <Die
                value={dice[idx]}
                size={DIE_SIZE}
                color={activeCtrl.color}
                selected={selectedDie === idx}
                used={usedDice[idx]}
              />
            </TouchableOpacity>
          );
        })}
      </View>
    );

    return (
      <Animated.View
        key={keyProp}
        style={{
          transform: [
            { scale: dockPopAnim },
            ...(rotate180 ? [{ rotate: '180deg' }] : []),
          ],
        }}
      >
        <TouchableOpacity
          activeOpacity={canRoll ? 0.8 : 1}
          onPress={() => { if (canRoll) rollDice(); }}
          style={[
            styles.activeDiceTray,
            {
              borderColor: activeCtrl.color,
              backgroundColor: activeCtrl.darkBg,
              shadowColor: activeCtrl.color,
            },
          ]}
        >
          {isRightSide ? (
            <>
              {labelBlock}
              {dicePair}
            </>
          ) : (
            <>
              {dicePair}
              {labelBlock}
            </>
          )}
        </TouchableOpacity>
      </Animated.View>
    );
  };

  const renderCornerDiceTray = (seatIdx) => {
    const isActiveDock = !winner && activeCtrl.dockMode === 'corner' && activeDockSeat === seatIdx;
    const seat = seats[seatIdx];
    const isRightSide = seatIdx === 2 || seatIdx === 3;
    const isTopHumanPassPlay = !isSinglePlayer && !activeCtrl.isAI && (seatIdx === 1 || seatIdx === 2);

    if (!isActiveDock) {
      return (
        <View
          key={`dock-${seatIdx}`}
          style={[
            styles.inactiveCornerTag,
            {
              borderColor: `${seat.color}33`,
            },
          ]}
        >
          <View style={[styles.cornerDot, { backgroundColor: seat.color }]} />
          <NeonText size={10} color={`${seat.color}AA`} numberOfLines={1}>
            {seat.name}
          </NeonText>
        </View>
      );
    }

    return buildActiveTray({
      isRightSide,
      rotate180: isTopHumanPassPlay,
      keyProp: `dock-${seatIdx}`,
    });
  };

  const renderEdgeDockRow = (edge) => {
    const isCenteredHere = !winner && activeCtrl.dockMode === `${edge}-center`;
    if (isCenteredHere) {
      const rotate180 = edge === 'top' && !isSinglePlayer && !activeCtrl.isAI;
      return (
        <View style={[styles.dockRow, styles.dockRowCentered, { height: DOCK_H }]}>
          {buildActiveTray({
            isRightSide: false,
            rotate180,
            keyProp: `dock-${edge}-center`,
          })}
        </View>
      );
    }

    const leftSeat = edge === 'top' ? 1 : 0;
    const rightSeat = edge === 'top' ? 2 : 3;
    return (
      <View style={[styles.dockRow, { height: DOCK_H }]}>
        {renderCornerDiceTray(leftSeat)}
        {renderCornerDiceTray(rightSeat)}
      </View>
    );
  };

  return (
    <View
      style={[
        styles.screen,
        {
          paddingTop: insets.top,
          paddingBottom: insets.bottom,
          paddingLeft: insets.left,
          paddingRight: insets.right,
        },
      ]}
    >
      <StatusBar barStyle="light-content" translucent backgroundColor="transparent" />
      <LinearGradient
        colors={['#070714', '#0D0B21', '#070714']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      />
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Ionicons name="chevron-back" size={24} color="#aaa" />
        </TouchableOpacity>
        <View style={styles.headerCenter}>
          <NeonText size={19} weight="bold" glow>NEON LUDO</NeonText>
          {isTwoHouseMode && (
            <NeonText size={9} color="#00FFFF" weight="bold">2 HOUSES · 1v1</NeonText>
          )}
        </View>
        <View style={{ width: 36 }} />
      </View>

      {/* Score Bar (2 team cards in 2-house mode; 4 seat cards in 1-house mode) */}
      <View style={styles.scoreBar}>
        {controllers.map((ctrl, cIdx) => {
          const isActive = !winner && turnIdx === cIdx;
          return (
            <View key={ctrl.id} style={[styles.scoreBadge, {
              borderColor: ctrl.color,
              backgroundColor: ctrl.darkBg,
              shadowColor: ctrl.color,
              shadowOpacity: isActive ? 1 : 0.15,
              shadowRadius: isActive ? 12 : 3,
              elevation: isActive ? 12 : 2,
              opacity: isActive ? 1 : 0.72,
            }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, maxWidth: '100%' }}>
                {ctrl.isAI && <Ionicons name="hardware-chip-outline" size={10} color={ctrl.color} />}
                <NeonText size={10} color={ctrl.color} weight="bold" numberOfLines={1}>
                  {ctrl.name}
                </NeonText>
                {ctrl.secondaryColor && (
                  <View style={{ flexDirection: 'row', gap: 3, marginLeft: 2 }}>
                    <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: ctrl.color }} />
                    <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: ctrl.secondaryColor }} />
                  </View>
                )}
              </View>
              <View style={styles.pipRow}>
                {ctrl.seatIndices.map((sIdx) => {
                  const finishedCount = tokens.filter(t => t.player === sIdx && t.finished).length;
                  const sColor = PLAYER_COLOR[sIdx];
                  return (
                    <View key={sIdx} style={{ flexDirection: 'row', gap: 2.5, marginHorizontal: ctrl.seatIndices.length > 1 ? 3 : 0 }}>
                      {[0, 1, 2, 3].map(i => (
                        <View key={i} style={[styles.pip, i < finishedCount ? {
                          backgroundColor: sColor,
                          shadowColor: sColor,
                          shadowOpacity: 1,
                          shadowRadius: 4,
                          elevation: 4,
                        } : {
                          backgroundColor: '#222',
                        }]} />
                      ))}
                    </View>
                  );
                })}
              </View>
            </View>
          );
        })}
      </View>

      {/* Turn Status Message */}
      <NeonText
        size={12}
        color={activeCtrl.color}
        style={{ textAlign: 'center', marginHorizontal: 16, marginBottom: 2 }}
      >
        {message}
      </NeonText>

      {/* Play Stage: Top Corner Dock (Cyan/Yellow) + Board + Bottom Corner Dock (Pink/Green) + Rolling Dice Overlay */}
      <View style={styles.boardWrap}>
        <View style={[styles.playStage, { width: BOARD_SIZE, height: BOARD_SIZE + DOCK_H * 2 }]}>
          {/* Top Dice Dock Row (Cyan Left / Yellow Right, or centered when Top pair owned together) */}
          {renderEdgeDockRow('top')}

          {/* Board */}
          <View style={[styles.board, { width: BOARD_SIZE, height: BOARD_SIZE }]}>
            <LudoHomeBase color={PLAYER_COLOR[0]} top={9 * CELL} left={0} size={6 * CELL} label={seats[0].name} isActive={activeCtrl.seatIndices.includes(0) && !winner} />
            <LudoHomeBase color={PLAYER_COLOR[1]} top={0} left={0} size={6 * CELL} label={seats[1].name} isActive={activeCtrl.seatIndices.includes(1) && !winner} />
            <LudoHomeBase color={PLAYER_COLOR[2]} top={0} left={9 * CELL} size={6 * CELL} label={seats[2].name} isActive={activeCtrl.seatIndices.includes(2) && !winner} />
            <LudoHomeBase color={PLAYER_COLOR[3]} top={9 * CELL} left={9 * CELL} size={6 * CELL} label={seats[3].name} isActive={activeCtrl.seatIndices.includes(3) && !winner} />
            <LudoCenterGoal size={3 * CELL} top={6 * CELL} left={6 * CELL} />

            <View style={{ flex: 1, zIndex: 10 }} pointerEvents="box-none">
              {Array.from({ length: GRID }, (_, row) => (
                <View key={row} style={{ flexDirection: 'row', height: CELL }} pointerEvents="box-none">
                  {Array.from({ length: GRID }, (_, col) => renderCell(row, col))}
                </View>
              ))}
            </View>
          </View>

          {/* Bottom Dice Dock Row (Pink Left / Green Right, or centered when Bottom pair owned together) */}
          {renderEdgeDockRow('bottom')}

          {/* Clip-proof Tabletop Roll-Out Overlay (dice launch from active corner onto board & glide back) */}
          {isRolling && !reduceMotion && (
            <View style={styles.rollingOverlay} pointerEvents="none">
              {[0, 1].map((idx) => {
                const anim = rollingDiceAnim[idx];
                const rotateDeg = anim.rot.interpolate({
                  inputRange: [-1080, 1080],
                  outputRange: ['-1080deg', '1080deg'],
                });
                return (
                  <Animated.View
                    key={idx}
                    style={[
                      styles.flyingDieWrap,
                      {
                        width: DIE_SIZE,
                        height: DIE_SIZE,
                        left: -DIE_SIZE / 2,
                        top: -DIE_SIZE / 2,
                        transform: [
                          { translateX: anim.x },
                          { translateY: anim.y },
                          { scale: anim.scale },
                          { rotate: rotateDeg },
                        ],
                      },
                    ]}
                  >
                    <Die
                      value={dice[idx]}
                      size={DIE_SIZE}
                      color={activeCtrl.color}
                      selected={false}
                      used={false}
                    />
                  </Animated.View>
                );
              })}
            </View>
          )}
        </View>
      </View>

      {/* Winner Modal */}
      <Modal visible={showWinner} transparent animationType="fade">
        <View style={styles.overlay}>
          <Animated.View style={[styles.modalCard, {
            borderColor: winner?.color || '#FFD700',
            transform: [{ scale: winScale }],
            shadowColor: winner?.color || '#FFD700',
            shadowOpacity: 0.9, shadowRadius: 30, elevation: 30,
          }]}>
            <Ionicons
              name={winner?.isAI ? 'hardware-chip-outline' : 'trophy'}
              size={58}
              color={winner?.color || '#FFD700'}
            />
            <NeonText size={28} weight="bold" glow
              color={winner?.color || '#FFD700'}
              style={{ marginTop: 8, textAlign: 'center' }}
            >
              {`${(winner?.name || 'PLAYER').toUpperCase()} WINS!`}
            </NeonText>
            <NeonText size={13} color="#777" style={{ marginTop: 8, marginBottom: 24, textAlign: 'center' }}>
              All {isTwoHouseMode ? 8 : 4} tokens of {winner?.colorName} reached home!
            </NeonText>
            <NeonButton title="PLAY AGAIN" onPress={reset} variant="primary" />
            <View style={{ height: 10 }} />
            <NeonButton title="MENU" onPress={() => {
              const routes = navigation.getState?.()?.routes || [];
              if (typeof navigation.popTo === 'function' && routes.some(r => r.name === 'LocalGameSelection')) {
                navigation.popTo('LocalGameSelection', { players, isSinglePlayer });
              } else {
                navigation.reset({
                  index: 1,
                  routes: [
                    { name: 'Home' },
                    { name: 'LocalGameSelection', params: { players, isSinglePlayer } },
                  ],
                });
              }
            }} variant="secondary" />
          </Animated.View>
        </View>
      </Modal>
    </View>
  );
};

// ─── Styles ───────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: LUDO_RAVE_THEME.screenBg,
    ...Platform.select({
      web: { height: '100%', minHeight: 0, maxHeight: '100%' },
      default: {},
    }),
  },
  header: {
    flexDirection: 'row', alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12, paddingTop: 6, paddingBottom: 2,
  },
  headerCenter: {
    alignItems: 'center',
  },
  backBtn: { width: 36, height: 36, justifyContent: 'center', alignItems: 'center' },
  scoreBar: {
    flexDirection: 'row', justifyContent: 'space-between',
    paddingHorizontal: 10, marginBottom: 4, gap: 6,
  },
  scoreBadge: {
    flex: 1,
    borderWidth: 1.5, borderRadius: 10,
    paddingHorizontal: 6, paddingVertical: 5,
    alignItems: 'center',
    shadowOffset: { width: 0, height: 0 },
  },
  pipRow: { flexDirection: 'row', gap: 3, marginTop: 4 },
  pip: {
    width: 7, height: 7, borderRadius: 3.5,
    shadowOffset: { width: 0, height: 0 },
  },
  boardWrap: {
    flex: 1, justifyContent: 'center', alignItems: 'center',
  },
  playStage: {
    position: 'relative',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  dockRow: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 4,
  },
  dockRowCentered: {
    justifyContent: 'center',
  },
  activeDiceTray: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 16,
    borderWidth: 1.75,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.75,
    shadowRadius: 12,
    elevation: 10,
  },
  trayDicePair: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  trayInfo: {
    justifyContent: 'center',
    gap: 1,
  },
  inactiveCornerTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    backgroundColor: 'rgba(12, 14, 28, 0.55)',
    maxWidth: 120,
  },
  cornerDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  rollingOverlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 100,
    elevation: 30,
  },
  flyingDieWrap: {
    position: 'absolute',
    justifyContent: 'center',
    alignItems: 'center',
  },
  board: {
    borderWidth: 2, borderColor: LUDO_RAVE_THEME.tileBorder,
    borderRadius: 12,
    backgroundColor: LUDO_RAVE_THEME.boardBg,
    shadowColor: '#8B5CF6', shadowOpacity: 0.28,
    shadowRadius: 18, elevation: 18,
    overflow: 'hidden',
  },
  cell: {
    justifyContent: 'center', alignItems: 'center',
    overflow: 'visible',
  },
  stack: {
    position: 'absolute', width: '100%', height: '100%',
    justifyContent: 'center', alignItems: 'center',
  },
  tokenWrap: {
    position: 'absolute', justifyContent: 'center', alignItems: 'center',
  },
  badge: {
    position: 'absolute', top: -3, right: -3,
    backgroundColor: '#fff', borderRadius: 5,
    width: 12, height: 12,
    justifyContent: 'center', alignItems: 'center',
  },
  overlay: {
    flex: 1, backgroundColor: 'rgba(0,0,0,0.88)',
    justifyContent: 'center', alignItems: 'center', padding: 28,
  },
  modalCard: {
    backgroundColor: '#0e0e1e', borderRadius: 24, borderWidth: 2,
    padding: 32, alignItems: 'center', width: '100%', maxWidth: 340,
    shadowOffset: { width: 0, height: 0 },
  },
});

export default LudoVsAIScreen;
