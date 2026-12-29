import {
  GAME_STATES,
  MARIMBA_BARS,
  WAVE_LIFETIME,
  WAVE_MAX_RADIUS,
  WAVE_SPEED,
} from './config.js';
import { audio } from './audio.js';
import { createInitialState, resetRunState } from './state.js';

export class MarimbaInterferometerGame {
  constructor(canvas, ui) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.ui = ui;
    this.state = createInitialState();
    this.selectedLevel = 1;
    this.menuTime = 0;
    this.width = 0;
    this.height = 0;
    this.rafId = null;

    this.resize();
    this.syncUI();
  }

  resize() {
    const rect = this.canvas.parentElement.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.width = Math.max(320, rect.width);
    this.height = Math.max(240, rect.height);

    this.canvas.width = Math.floor(this.width * dpr);
    this.canvas.height = Math.floor(this.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    this.layoutBars();
  }

  layoutBars() {
    const count = MARIMBA_BARS.length;
    const marginX = Math.max(20, this.width * 0.06);
    const usableW = this.width - marginX * 2;
    const gap = Math.max(8, usableW * 0.02);
    const barW = (usableW - gap * (count - 1)) / count;
    const baseY = this.height - 24;
    const maxBarH = Math.min(150, this.height * 0.24);
    const minBarH = maxBarH * 0.62;

    this.state.bars = MARIMBA_BARS.map((def, i) => {
      const t = i / (count - 1);
      const barH = maxBarH - t * (maxBarH - minBarH);
      const x = marginX + i * (barW + gap);
      const y = baseY - barH;
      return {
        ...def,
        index: i,
        x,
        y,
        w: barW,
        h: barH,
        cx: x + barW / 2,
        cy: y + 10,
        hitFlash: this.state.bars[i]?.hitFlash || 0,
      };
    });
  }

  start(level = this.selectedLevel) {
    this.selectedLevel = level;
    resetRunState(this.state);
    this.state.mode = GAME_STATES.PLAYING;
    const targetCount = Math.min(4, Math.max(2, level + 1));
    for (let i = 0; i < targetCount; i++) {
      this.spawnTarget();
    }
    this.syncUI();
  }

  pause() {
    if (this.state.mode === GAME_STATES.PLAYING) {
      this.state.mode = GAME_STATES.PAUSED;
      this.syncUI();
    }
  }

  resume() {
    if (this.state.mode === GAME_STATES.PAUSED) {
      this.state.mode = GAME_STATES.PLAYING;
      this.state.lastTime = performance.now();
      this.syncUI();
    }
  }

  toMenu() {
    this.state.mode = GAME_STATES.MENU;
    this.syncUI();
  }

  togglePause() {
    if (this.state.mode === GAME_STATES.PLAYING) {
      this.pause();
    } else if (this.state.mode === GAME_STATES.PAUSED) {
      this.resume();
    }
  }

  spawnTarget() {
    const padX = Math.max(50, this.width * 0.12);
    const minY = Math.max(50, this.height * 0.14);
    const maxY = Math.max(minY + 40, this.height * 0.54);

    this.state.targets.push({
      x: padX + Math.random() * (this.width - padX * 2),
      y: minY + Math.random() * (maxY - minY),
      radius: 18,
      charge: 0,
      pulse: Math.random() * Math.PI * 2,
    });
  }

  strikeBar(index) {
    if (this.state.mode !== GAME_STATES.PLAYING) return;
    const bar = this.state.bars[index];
    if (!bar) return;

    bar.hitFlash = 1;
    audio.playBar(bar.freq);

    this.state.waves.push({
      x: bar.cx,
      y: bar.cy,
      radius: 6,
      age: 0,
      color: bar.color,
      freq: bar.freq,
    });
  }

  handlePointerDown(clientX, clientY) {
    if (this.state.mode !== GAME_STATES.PLAYING) return;
    const rect = this.canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;

    for (const bar of this.state.bars) {
      if (x >= bar.x && x <= bar.x + bar.w && y >= bar.y && y <= bar.y + bar.h) {
        this.strikeBar(bar.index);
        return;
      }
    }
  }

  runLoop() {
    this.state.lastTime = performance.now();
    const tick = (now) => {
      const dt = Math.min(0.05, (now - this.state.lastTime) / 1000);
      this.state.lastTime = now;

      if (this.state.mode === GAME_STATES.PLAYING) {
        this.update(dt);
      } else if (this.state.mode === GAME_STATES.MENU) {
        this.menuTime += dt;
      }
      this.render();
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  update(dt) {
    // Timer
    this.state.timeLeft = Math.max(0, this.state.timeLeft - dt);
    if (this.state.timeLeft <= 0) {
      this.state.mode = GAME_STATES.GAME_OVER;
      this.syncUI();
      return;
    }

    // Decay bar hit flashes
    for (const bar of this.state.bars) {
      if (bar.hitFlash > 0) {
        bar.hitFlash = Math.max(0, bar.hitFlash - dt * 3.5);
      }
    }

    // Propagate waves
    for (const wave of this.state.waves) {
      wave.age += dt;
      wave.radius += WAVE_SPEED * dt;
    }
    this.state.waves = this.state.waves.filter(
      (w) => w.age < WAVE_LIFETIME && w.radius < WAVE_MAX_RADIUS
    );

    // Check constructive interference at target nodes
    let totalCharge = 0;
    for (let i = this.state.targets.length - 1; i >= 0; i--) {
      const target = this.state.targets[i];
      target.pulse += dt * 3;

      let overlappingWaves = 0;
      for (const wave of this.state.waves) {
        const dist = Math.hypot(wave.x - target.x, wave.y - target.y);
        if (Math.abs(dist - wave.radius) <= 22) {
          overlappingWaves++;
        }
      }

      if (overlappingWaves >= 2) {
        target.charge = Math.min(1, target.charge + dt * 2.4 * overlappingWaves);
      } else {
        target.charge = Math.max(0, target.charge - dt * 0.45);
      }

      totalCharge += target.charge;

      if (target.charge >= 1) {
        this.state.score += 100;
        audio.playResonanceChime();
        this.state.targets.splice(i, 1);
        this.spawnTarget();
      }
    }

    this.state.resonance =
      this.state.targets.length > 0
        ? Math.round((totalCharge / this.state.targets.length) * 100)
        : 0;

    this.updateHUD();
  }

  render() {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);

    if (this.state.mode === GAME_STATES.MENU) {
      this.renderAmphitheaterMenu(ctx);
      return;
    }

    this.renderGrid(ctx);
    this.renderWaves(ctx);
    this.renderTargets(ctx);
    this.renderBars(ctx);
  }

  renderAmphitheaterMenu(ctx) {
    const cx = this.width / 2;
    const stageY = this.height * 0.86;
    const maxR = Math.hypot(this.width, this.height) * 0.78;

    ctx.save();

    // Stage spotlight glow
    const grad = ctx.createRadialGradient(cx, stageY, 10, cx, stageY, maxR * 0.75);
    grad.addColorStop(0, 'rgba(245, 158, 11, 0.24)');
    grad.addColorStop(0.45, 'rgba(34, 211, 238, 0.08)');
    grad.addColorStop(1, 'rgba(11, 15, 23, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, this.width, this.height);

    // Tiered amphitheater stone/wood arcs
    const tiers = 7;
    for (let i = 1; i <= tiers; i++) {
      const r = (maxR / tiers) * i * 0.88;
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(245, 158, 11, 0.14)' : 'rgba(148, 163, 184, 0.12)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, stageY, r, Math.PI * 1.06, Math.PI * 1.94);
      ctx.stroke();
    }

    // Animated acoustic wave rings from the marimba stage
    for (let i = 0; i < 4; i++) {
      const phase = (this.menuTime * 0.35 + i * 0.25) % 1;
      const r = 30 + phase * maxR * 0.7;
      ctx.strokeStyle = i % 2 === 0 ? '#f59e0b' : '#22d3ee';
      ctx.globalAlpha = (1 - phase) * 0.35;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(cx, stageY, r, Math.PI * 1.05, Math.PI * 1.95);
      ctx.stroke();
    }

    ctx.restore();
  }

  renderGrid(ctx) {
    ctx.save();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.06)';
    ctx.lineWidth = 1;
    const step = 48;

    for (let x = 0; x < this.width; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, this.height);
      ctx.stroke();
    }
    for (let y = 0; y < this.height; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(this.width, y);
      ctx.stroke();
    }
    ctx.restore();
  }

  renderWaves(ctx) {
    ctx.save();
    for (const wave of this.state.waves) {
      const alpha = Math.max(0, 1 - wave.age / WAVE_LIFETIME) * 0.75;
      ctx.strokeStyle = wave.color;
      ctx.globalAlpha = alpha;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(wave.x, wave.y, wave.radius, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  renderTargets(ctx) {
    ctx.save();
    for (const target of this.state.targets) {
      const glow = 1 + Math.sin(target.pulse) * 0.12;
      const r = target.radius * glow;

      // Outer ring
      ctx.strokeStyle = target.charge > 0.2 ? '#34d399' : '#22d3ee';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(target.x, target.y, r, 0, Math.PI * 2);
      ctx.stroke();

      // Charge arc
      if (target.charge > 0) {
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(
          target.x,
          target.y,
          r + 5,
          -Math.PI / 2,
          -Math.PI / 2 + Math.PI * 2 * target.charge
        );
        ctx.stroke();
      }

      // Core dot
      ctx.fillStyle = 'rgba(34, 211, 238, 0.25)';
      ctx.beginPath();
      ctx.arc(target.x, target.y, r * 0.55, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  renderBars(ctx) {
    ctx.save();
    for (const bar of this.state.bars) {
      const flash = bar.hitFlash;

      // Rosewood bar body
      ctx.fillStyle = flash > 0.05 ? bar.color : '#2b1d16';
      ctx.strokeStyle = bar.color;
      ctx.lineWidth = 2;

      ctx.beginPath();
      ctx.roundRect(bar.x, bar.y, bar.w, bar.h, 8);
      ctx.fill();
      ctx.stroke();

      // Note & key label
      ctx.fillStyle = flash > 0.2 ? '#0b0f17' : '#f1f5f9';
      ctx.font = '700 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(bar.note, bar.cx, bar.y + bar.h - 24);

      ctx.fillStyle = flash > 0.2 ? '#0b0f17' : '#94a3b8';
      ctx.font = '600 11px system-ui, sans-serif';
      ctx.fillText(`[${bar.key}]`, bar.cx, bar.y + bar.h - 9);
    }
    ctx.restore();
  }

  updateHUD() {
    this.ui.score.textContent = String(this.state.score);
    this.ui.resonance.textContent = `${this.state.resonance}%`;
    this.ui.time.textContent = `${Math.ceil(this.state.timeLeft)}s`;
  }

  syncUI() {
    const mode = this.state.mode;
    this.ui.hud.classList.toggle('hidden', mode === GAME_STATES.MENU);
    this.ui.menuOverlay.classList.toggle('hidden', mode !== GAME_STATES.MENU);
    this.ui.pauseOverlay.classList.toggle('hidden', mode !== GAME_STATES.PAUSED);
    this.ui.gameOverOverlay.classList.toggle('hidden', mode !== GAME_STATES.GAME_OVER);

    if (mode === GAME_STATES.GAME_OVER) {
      this.ui.finalScore.textContent = String(this.state.score);
    }
    this.updateHUD();
  }
}
