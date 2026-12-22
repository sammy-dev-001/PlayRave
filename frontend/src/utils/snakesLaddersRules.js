/**
 * Client-side Snakes & Ladders rules & geometry helpers.
 * Mirrors backend/src/games/SnakesLaddersEngine.js 1:1.
 */

export const PLAYER_COLORS = ['#FF007F', '#00FFFF', '#FFD700', '#39FF14'];
export const PLAYER_DARKS = ['#330018', '#003038', '#332b00', '#0e2200'];
export const COLOR_NAMES = ['Pink', 'Cyan', 'Yellow', 'Green'];

export const LADDERS = {
    4: 25,
    13: 46,
    33: 49,
    42: 63,
    50: 69,
    62: 81,
    74: 92,
    84: 97,
};

export const SNAKES = {
    27: 5,
    40: 3,
    43: 18,
    54: 31,
    66: 45,
    76: 58,
    89: 53,
    99: 41,
};

/**
 * Converts square 1..100 to 0-indexed [row, col] on the 10x10 zig-zag grid.
 * Square 1 = bottom-left [9, 0]; Square 10 = bottom-right [9, 9];
 * Square 11 = [8, 9]; ... Square 100 = top-left [0, 0].
 */
export const squareToGrid = (square) => {
    const clamped = Math.max(1, Math.min(100, square));
    const idx = clamped - 1;
    const rowFromBottom = Math.floor(idx / 10);
    const row = 9 - rowFromBottom;
    const colInRow = idx % 10;
    const col = rowFromBottom % 2 === 0 ? colInRow : 9 - colInRow;
    return [row, col];
};

/**
 * Converts [row, col] (0..9) on the 10x10 grid to square number 1..100.
 */
export const gridToSquare = (row, col) => {
    const rowFromBottom = 9 - row;
    const colOffset = rowFromBottom % 2 === 0 ? col : 9 - col;
    return rowFromBottom * 10 + colOffset + 1;
};

/**
 * Returns pixel center { x, y } of a square (1..100) for a given cellSize.
 */
export const squareToPixelCenter = (square, cellSize) => {
    const [row, col] = squareToGrid(square);
    return {
        x: (col + 0.5) * cellSize,
        y: (row + 0.5) * cellSize,
    };
};

export const resolveRollMovement = (startPos, diceValue) => {
    const steps = [];
    let cursor = startPos;
    let direction = 1;
    let bounced = false;

    for (let i = 0; i < diceValue; i++) {
        cursor += direction;
        steps.push(cursor);
        if (cursor === 100 && i < diceValue - 1) {
            direction = -1;
            bounced = true;
        }
    }

    const landedSquare = cursor;
    let finalSquare = landedSquare;
    let eventType = 'none';

    if (LADDERS[landedSquare]) {
        finalSquare = LADDERS[landedSquare];
        eventType = 'ladder';
    } else if (SNAKES[landedSquare]) {
        finalSquare = SNAKES[landedSquare];
        eventType = 'snake';
    }

    return {
        fromSquare: startPos,
        steps,
        landedSquare,
        finalSquare,
        eventType,
        bounced,
    };
};
