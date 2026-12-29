import { MARIMBA_BARS } from './config.js';
import { MarimbaInterferometerGame } from './game.js';

const canvas = document.getElementById('game-canvas');

const ui = {
  hud: document.getElementById('hud'),
  score: document.getElementById('hud-score'),
  resonance: document.getElementById('hud-resonance'),
  time: document.getElementById('hud-time'),
  finalScore: document.getElementById('final-score'),
  menuOverlay: document.getElementById('overlay-menu'),
  pauseOverlay: document.getElementById('overlay-pause'),
  gameOverOverlay: document.getElementById('overlay-gameover'),
};

const game = new MarimbaInterferometerGame(canvas, ui);

// UI Buttons
document.getElementById('btn-start').addEventListener('click', () => game.start());
document.getElementById('btn-pause').addEventListener('click', () => game.pause());
document.getElementById('btn-resume').addEventListener('click', () => game.resume());
document.getElementById('btn-restart-pause').addEventListener('click', () => game.start());
document.getElementById('btn-menu-pause').addEventListener('click', () => game.toMenu());
document.getElementById('btn-restart-over').addEventListener('click', () => game.start());
document.getElementById('btn-menu-over').addEventListener('click', () => game.toMenu());

// Pointer input on canvas
canvas.addEventListener('pointerdown', (e) => {
  game.handlePointerDown(e.clientX, e.clientY);
});

// Keyboard input (1-7 for bars, Space/Escape for pause)
window.addEventListener('keydown', (e) => {
  if (e.repeat) return;

  if (e.code === 'Space' || e.code === 'Escape') {
    e.preventDefault();
    game.togglePause();
    return;
  }

  const barIndex = MARIMBA_BARS.findIndex((b) => b.key === e.key);
  if (barIndex !== -1) {
    game.strikeBar(barIndex);
  }
});

// Responsive resize
window.addEventListener('resize', () => game.resize());

// Start render loop
game.runLoop();
