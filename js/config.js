export const GAME_STATES = Object.freeze({
  MENU: 'MENU',
  PLAYING: 'PLAYING',
  PAUSED: 'PAUSED',
  VICTORY: 'VICTORY',
  GAME_OVER: 'GAME_OVER',
});

export const LEVEL_OBJECTIVES = Object.freeze({
  1: 300,
  2: 500,
  3: 700,
});

export const ROUND_DURATION = 60; // seconds

export const WAVE_SPEED = 240; // px per second
export const WAVE_MAX_RADIUS = 900;
export const WAVE_LIFETIME = 3.2; // seconds

// 7-bar C Major / Lydian-inspired marimba scale
export const MARIMBA_BARS = [
  { note: 'C4', freq: 261.63, key: '1', color: '#f59e0b' },
  { note: 'D4', freq: 293.66, key: '2', color: '#fb923c' },
  { note: 'E4', freq: 329.63, key: '3', color: '#f43f5e' },
  { note: 'F#4', freq: 369.99, key: '4', color: '#e879f9' },
  { note: 'G4', freq: 392.00, key: '5', color: '#38bdf8' },
  { note: 'A4', freq: 440.00, key: '6', color: '#22d3ee' },
  { note: 'B4', freq: 493.88, key: '7', color: '#34d399' },
];
