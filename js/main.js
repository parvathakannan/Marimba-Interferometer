import { MARIMBA_BARS } from './config.js';
import { audio } from './audio.js';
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

const levelsOverlay = document.getElementById('overlay-levels');
const instructionsOverlay = document.getElementById('overlay-instructions');
const exitOverlay = document.getElementById('overlay-exit');
const soundBtn = document.getElementById('btn-sound');
const soundLabel = document.getElementById('sound-label');

// UI Buttons
document.getElementById('btn-start').addEventListener('click', () => game.start());
document.getElementById('btn-levels').addEventListener('click', () => {
  levelsOverlay.classList.remove('hidden');
});
document.getElementById('btn-levels-back').addEventListener('click', () => {
  levelsOverlay.classList.add('hidden');
});
document.querySelectorAll('.level-card').forEach((card) => {
  card.addEventListener('click', () => {
    const level = Number(card.dataset.level) || 1;
    levelsOverlay.classList.add('hidden');
    game.start(level);
  });
});

document.getElementById('btn-instructions').addEventListener('click', () => {
  instructionsOverlay.classList.remove('hidden');
});
document.getElementById('btn-instructions-back').addEventListener('click', () => {
  instructionsOverlay.classList.add('hidden');
});

soundBtn.addEventListener('click', () => {
  const muted = audio.toggleMute();
  soundBtn.setAttribute('aria-pressed', String(muted));
  soundLabel.textContent = muted ? 'SOUND: OFF' : 'SOUND: ON';
});

document.getElementById('btn-exit').addEventListener('click', () => {
  exitOverlay.classList.remove('hidden');
});
document.getElementById('btn-exit-return').addEventListener('click', () => {
  exitOverlay.classList.add('hidden');
});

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

// Keyboard input (1-7 for bars, WASD/Arrows for player, Space/Escape for pause)
window.addEventListener('keydown', (e) => {
  game.keys.add(e.code);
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

window.addEventListener('keyup', (e) => {
  game.keys.delete(e.code);
});

// Responsive resize
window.addEventListener('resize', () => game.resize());

// Start render loop
game.runLoop();
