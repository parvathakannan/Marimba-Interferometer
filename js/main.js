import { MARIMBA_BARS } from './config.js';
import { audio } from './audio.js';
import { MarimbaInterferometerGame } from './game.js';

const canvas = document.getElementById('game-canvas');

const ui = {
  hud: document.getElementById('hud'),
  score: document.getElementById('hud-score'),
  resonance: document.getElementById('hud-resonance'),
  pitch: document.getElementById('hud-pitch'),
  time: document.getElementById('hud-time'),
  finalScore: document.getElementById('final-score'),
  victoryScore: document.getElementById('victory-score'),
  menuOverlay: document.getElementById('overlay-menu'),
  pauseOverlay: document.getElementById('overlay-pause'),
  gameOverOverlay: document.getElementById('overlay-gameover'),
  victoryOverlay: document.getElementById('overlay-victory'),
  touchControls: document.getElementById('touch-controls'),
  onSyncLevels: (unlockedLevel) => {
    document.querySelectorAll('.level-card').forEach((card) => {
      const lvl = Number(card.dataset.level) || 1;
      const locked = lvl > unlockedLevel;
      card.disabled = locked;
      card.style.opacity = locked ? '0.45' : '1';
      card.style.cursor = locked ? 'not-allowed' : 'pointer';
    });
  },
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
document.getElementById('btn-next-level').addEventListener('click', () => {
  const next = Math.min(3, game.selectedLevel + 1);
  game.start(next);
});
document.getElementById('btn-restart-victory').addEventListener('click', () => game.start());
document.getElementById('btn-menu-victory').addEventListener('click', () => game.toMenu());

// Pointer input on canvas (strike bars, drag/rotate wave-splitters)
canvas.addEventListener('pointerdown', (e) => {
  game.handlePointerDown(e.clientX, e.clientY);
});
window.addEventListener('pointermove', (e) => {
  game.handlePointerMove(e.clientX, e.clientY);
});
window.addEventListener('pointerup', () => {
  game.handlePointerUp();
});
window.addEventListener('pointercancel', () => {
  game.handlePointerUp();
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

  if (e.code === 'KeyE') {
    game.interact();
    return;
  }

  if (e.code === 'Minus' || e.code === 'BracketLeft') {
    game.adjustPitch(-0.05);
    return;
  }

  if (e.code === 'Equal' || e.code === 'BracketRight') {
    game.adjustPitch(0.05);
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

// Visible Mobile / Touch Controls
function bindHoldKey(elementId, keyCode) {
  const el = document.getElementById(elementId);
  const press = (e) => {
    e.preventDefault();
    game.keys.add(keyCode);
    el.classList.add('active');
  };
  const release = () => {
    game.keys.delete(keyCode);
    el.classList.remove('active');
  };
  el.addEventListener('pointerdown', press);
  el.addEventListener('pointerup', release);
  el.addEventListener('pointerleave', release);
  el.addEventListener('pointercancel', release);
}

bindHoldKey('ctrl-up', 'ArrowUp');
bindHoldKey('ctrl-down', 'ArrowDown');
bindHoldKey('ctrl-left', 'ArrowLeft');
bindHoldKey('ctrl-right', 'ArrowRight');

document.getElementById('ctrl-interact').addEventListener('pointerdown', (e) => {
  e.preventDefault();
  game.interact();
});
document.getElementById('ctrl-pitch-down').addEventListener('pointerdown', (e) => {
  e.preventDefault();
  game.adjustPitch(-0.05);
});
document.getElementById('ctrl-pitch-up').addEventListener('pointerdown', (e) => {
  e.preventDefault();
  game.adjustPitch(0.05);
});
document.getElementById('ctrl-pause').addEventListener('pointerdown', (e) => {
  e.preventDefault();
  game.togglePause();
});

// Responsive resize
window.addEventListener('resize', () => game.resize());

// Start render loop
game.runLoop();
