import { GAME_STATES, ROUND_DURATION } from './config.js';

export function createInitialState() {
  return {
    mode: GAME_STATES.MENU,
    score: 0,
    resonance: 0,
    timeLeft: ROUND_DURATION,
    bars: [],
    waves: [],
    targets: [],
    lastTime: 0,
  };
}

export function resetRunState(state) {
  state.score = 0;
  state.resonance = 0;
  state.timeLeft = ROUND_DURATION;
  state.waves = [];
  state.targets = [];
  for (const bar of state.bars) {
    bar.hitFlash = 0;
  }
}
