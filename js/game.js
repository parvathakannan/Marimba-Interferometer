import {
  GAME_STATES,
  LEVEL_OBJECTIVES,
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
    this.unlockedLevel = Number(localStorage.getItem('marimba_unlocked_level')) || 1;
    this.victoryTime = 0;
    this.pitchMultiplier = 1.0;
    this.malletType = 'medium';
    this.freqLabels = [];
    this.feedbackBanners = [];
    this.menuTime = 0;
    this.gameTime = 0;
    this.mallets = [];
    this.keys = new Set();
    this.player = {
      x: 0,
      y: 0,
      radius: 14,
      speed: 210,
      vx: 0,
      vy: 0,
      walkPhase: 0,
      facing: 0,
    };
    this.channels = [];
    this.splitters = [];
    this.platforms = [];
    this.machinery = [];
    this.unstableTiles = [];
    this.draggedSplitter = null;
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
    this.layoutEnvironment();
  }

  layoutEnvironment() {
    const cx = this.width / 2;
    const midY = this.height * 0.48;

    if (this.selectedLevel >= 2) {
      // Level 2+: Advanced staggered narrow channels
      const wallW = Math.max(70, this.width * 0.14);
      const wallH = 16;
      this.channels = [
        { x: cx - wallW - 55, y: midY - 70, w: wallW, h: wallH },
        { x: cx + 55, y: midY - 70, w: wallW, h: wallH },
        { x: cx - wallW * 0.5, y: midY + 10, w: wallW, h: wallH },
        { x: cx - wallW - 30, y: midY + 80, w: wallW * 0.8, h: wallH },
        { x: cx + 30, y: midY + 80, w: wallW * 0.8, h: wallH },
      ];

      this.platforms = [
        { x: cx - 150, y: midY - 120, w: 96, h: 42 },
        { x: cx + 54, y: midY - 120, w: 96, h: 42 },
        { x: cx - 48, y: midY - 35, w: 96, h: 36 },
      ];

      this.machinery = [
        { x: cx, y: midY - 110, radius: 18, angle: 0, active: true },
      ];

      if (this.selectedLevel >= 3) {
        this.splitters = [
          { x: cx - 145, y: midY - 25, radius: 16, angle: Math.PI / 4, cooldown: 0, pitchShift: 1.0 },
          { x: cx + 145, y: midY - 25, radius: 16, angle: -Math.PI / 4, cooldown: 0, pitchShift: 1.0 },
          { x: cx, y: midY - 135, radius: 16, angle: 0, cooldown: 0, pitchShift: 1.25 },
        ];
      } else {
        this.splitters = [
          { x: cx - 135, y: midY - 30, radius: 16, angle: Math.PI / 4, cooldown: 0, pitchShift: 1.0 },
          { x: cx + 135, y: midY - 30, radius: 16, angle: -Math.PI / 4, cooldown: 0, pitchShift: 1.0 },
        ];
      }
    } else {
      // Level 1: Beginner-friendly symmetrical narrow channels
      const wallW = Math.max(80, this.width * 0.16);
      const wallH = 16;
      this.channels = [
        { x: cx - wallW - 44, y: midY - 40, w: wallW, h: wallH },
        { x: cx + 44, y: midY - 40, w: wallW, h: wallH },
        { x: cx - wallW * 0.5, y: midY + 55, w: wallW, h: wallH },
      ];
      this.platforms = [];
      this.machinery = [];

      // Interactive wave-splitters
      this.splitters = [
        { x: cx - 120, y: midY - 95, radius: 16, angle: Math.PI / 4, cooldown: 0, pitchShift: 1.0 },
        { x: cx + 120, y: midY - 95, radius: 16, angle: -Math.PI / 4, cooldown: 0, pitchShift: 1.0 },
      ];
    }

    if (this.player.x === 0 && this.player.y === 0) {
      this.player.x = cx;
      this.player.y = midY + 12;
    }

    // Unstable crumbling floor tiles (2-step countdown: 2 -> 1 -> fallen)
    this.unstableTiles = [
      { x: cx - 110, y: midY + 20, w: 48, h: 48, stage: 2, timer: 0, triggered: false },
      { x: cx + 62, y: midY + 20, w: 48, h: 48, stage: 2, timer: 0, triggered: false },
      { x: cx - 24, y: midY - 125, w: 48, h: 48, stage: 2, timer: 0, triggered: false },
    ];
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
    this.player.x = this.width / 2;
    this.player.y = this.height * 0.52;
    this.layoutEnvironment();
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
    const sampleBar = MARIMBA_BARS[Math.floor(Math.random() * MARIMBA_BARS.length)];

    this.state.targets.push({
      x: padX + Math.random() * (this.width - padX * 2),
      y: minY + Math.random() * (maxY - minY),
      radius: 18,
      charge: 0,
      targetFreq: sampleBar.freq,
      pulse: Math.random() * Math.PI * 2,
      cancelCooldown: 0,
    });
  }

  adjustPitch(delta) {
    this.pitchMultiplier = Math.max(0.75, Math.min(1.5, Number((this.pitchMultiplier + delta).toFixed(2))));
  }

  interact() {
    if (this.state.mode !== GAME_STATES.PLAYING) return;

    // Rotate nearest splitter if within 70px
    for (const sp of this.splitters) {
      if (Math.hypot(this.player.x - sp.x, this.player.y - sp.y) <= 70) {
        sp.angle += Math.PI / 4;
        return;
      }
    }

    // Otherwise strike nearest marimba bar
    let nearest = null;
    let bestDist = Infinity;
    for (const bar of this.state.bars) {
      const d = Math.hypot(this.player.x - bar.cx, this.player.y - bar.cy);
      if (d < bestDist) {
        bestDist = d;
        nearest = bar;
      }
    }
    if (nearest) {
      this.strikeBar(nearest.index);
    }
  }
    if (this.state.mode !== GAME_STATES.PLAYING) return;
    const bar = this.state.bars[index];
    if (!bar) return;

    const actualFreq = bar.freq * this.pitchMultiplier;
    bar.hitFlash = 1;
    audio.playBar(actualFreq, this.malletType);

    // Floating frequency visual feedback
    this.freqLabels.push({
      x: bar.cx,
      y: bar.y - 12,
      text: `${Math.round(actualFreq)} Hz`,
      color: bar.color,
      age: 0,
      duration: 0.9,
    });

    // Spawn a colorful mallet strike animation
    this.mallets.push({
      x: bar.cx,
      y: bar.y + 18,
      color: bar.color,
      age: 0,
      duration: 0.28,
    });

    this.state.waves.push({
      x: bar.cx,
      y: bar.cy,
      radius: 6,
      age: 0,
      color: bar.color,
      freq: actualFreq,
    });
  }

  handlePointerMove(clientX, clientY) {
    if (!this.draggedSplitter || this.state.mode !== GAME_STATES.PLAYING) return;
    const rect = this.canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    const pad = this.draggedSplitter.radius + 12;
    this.draggedSplitter.x = Math.max(pad, Math.min(this.width - pad, x));
    this.draggedSplitter.y = Math.max(pad, Math.min(this.height - 195, y));
  }

  handlePointerUp() {
    this.draggedSplitter = null;
  }

  handlePointerDown(clientX, clientY) {
    if (this.state.mode !== GAME_STATES.PLAYING) return;
    const rect = this.canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;

    // Check interactive acoustic machinery
    for (const m of this.machinery) {
      if (Math.hypot(x - m.x, y - m.y) <= m.radius + 10) {
        m.active = !m.active;
        return;
      }
    }

    // Check interactive wave-splitters first (drag to move, tap to rotate)
    for (const sp of this.splitters) {
      if (Math.hypot(x - sp.x, y - sp.y) <= sp.radius + 10) {
        this.draggedSplitter = sp;
        sp.angle += Math.PI / 4;
        return;
      }
    }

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
      } else if (this.state.mode === GAME_STATES.VICTORY) {
        this.victoryTime += dt;
      }
      this.render();
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  update(dt) {
    this.gameTime += dt;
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

    // Update mallet strike animations
    for (const m of this.mallets) {
      m.age += dt;
    }
    this.mallets = this.mallets.filter((m) => m.age < m.duration);

    // Update floating frequency labels
    for (const lbl of this.freqLabels) {
      lbl.age += dt;
      lbl.y -= dt * 28;
    }
    this.freqLabels = this.freqLabels.filter((l) => l.age < l.duration);

    // Update feedback banners
    for (const fb of this.feedbackBanners) {
      fb.age += dt;
      fb.y -= dt * 22;
    }
    this.feedbackBanners = this.feedbackBanners.filter((f) => f.age < f.duration);

    for (const m of this.machinery) {
      if (m.active) m.angle += dt * 1.4;
    }

    this.updatePlayer(dt);
    this.updateUnstableTiles(dt);

    // Propagate waves
    for (const wave of this.state.waves) {
      wave.age += dt;
      wave.radius += WAVE_SPEED * dt;
    }
    this.state.waves = this.state.waves.filter(
      (w) => w.age < WAVE_LIFETIME && w.radius < WAVE_MAX_RADIUS
    );

    // Interactive wave-splitters: synchronized two-node wave emission
    for (const sp of this.splitters) {
      if (sp.cooldown > 0) sp.cooldown = Math.max(0, sp.cooldown - dt);
      if (sp.cooldown > 0) continue;

      for (const wave of this.state.waves) {
        if (wave.isSplit) continue;
        const dist = Math.hypot(wave.x - sp.x, wave.y - sp.y);
        if (Math.abs(dist - wave.radius) <= 10) {
          for (const node of this.splitters) {
            node.cooldown = 0.55;
            this.state.waves.push({
              x: node.x,
              y: node.y,
              radius: 8,
              age: 0,
              color: '#22d3ee',
              freq: wave.freq * (node.pitchShift || 1.0),
              isSplit: true,
            });
          }
          break;
        }
      }
    }

    // Check constructive vs. destructive interference at target nodes
    let totalCharge = 0;
    for (let i = this.state.targets.length - 1; i >= 0; i--) {
      const target = this.state.targets[i];
      target.pulse += dt * 3;
      if (target.cancelCooldown > 0) target.cancelCooldown = Math.max(0, target.cancelCooldown - dt);

      let matchedWaves = 0;
      let clashedWaves = 0;
      for (const wave of this.state.waves) {
        const dist = Math.hypot(wave.x - target.x, wave.y - target.y);
        if (Math.abs(dist - wave.radius) <= 22) {
          if (Math.abs((wave.freq || target.targetFreq) - target.targetFreq) <= 35) {
            matchedWaves++;
          } else {
            clashedWaves++;
          }
        }
      }

      if (matchedWaves >= 2) {
        target.charge = Math.min(1, target.charge + dt * 2.4 * matchedWaves);
      } else if (clashedWaves >= 2 && target.cancelCooldown <= 0) {
        target.charge = Math.max(0, target.charge - 0.25);
        target.cancelCooldown = 0.8;
        audio.playCancellationThud();
        this.feedbackBanners.push({
          x: target.x,
          y: target.y - 26,
          text: 'DESTRUCTIVE CANCELLATION!',
          color: '#fb7185',
          age: 0,
          duration: 1.0,
        });
      } else {
        target.charge = Math.max(0, target.charge - dt * 0.45);
      }

      totalCharge += target.charge;

      if (target.charge >= 1) {
        this.state.score += 100;
        audio.playResonanceChime();
        this.feedbackBanners.push({
          x: target.x,
          y: target.y - 26,
          text: 'RESONANCE! +100',
          color: '#34d399',
          age: 0,
          duration: 1.1,
        });
        this.state.targets.splice(i, 1);
        this.spawnTarget();

        const objective = LEVEL_OBJECTIVES[this.selectedLevel] || 300;
        if (this.state.score >= objective) {
          this.state.mode = GAME_STATES.VICTORY;
          this.victoryTime = 0;
          if (this.selectedLevel >= this.unlockedLevel && this.selectedLevel < 3) {
            this.unlockedLevel = this.selectedLevel + 1;
            localStorage.setItem('marimba_unlocked_level', String(this.unlockedLevel));
          }
          this.syncUI();
          return;
        }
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

    if (this.state.mode === GAME_STATES.VICTORY) {
      this.renderVictoryAnimation(ctx);
      return;
    }

    this.renderAmphitheaterBackdrop(ctx);
    this.renderFloorTiles(ctx);
    this.renderUnstableTiles(ctx);
    this.renderWavePaths(ctx);
    this.renderPlatforms(ctx);
    this.renderChannels(ctx);
    this.renderMachinery(ctx);
    this.renderSplitters(ctx);
    this.renderWaves(ctx);
    this.renderTargets(ctx);
    this.renderBars(ctx);
    this.renderFreqLabels(ctx);
    this.renderFeedbackBanners(ctx);
    this.renderPlayer(ctx);
    this.renderMallets(ctx);
    if (this.selectedLevel === 1) {
      this.renderLevel1Guide(ctx);
    }
  }

  renderLevel1Guide(ctx) {
    const target = this.state.targets[0];
    if (!target) return;
    const matchBar = this.state.bars.find(
      (b) => Math.abs(b.freq * this.pitchMultiplier - target.targetFreq) <= 35
    );
    const hint = matchBar
      ? `Level 1 Guide: Match ${Math.round(target.targetFreq)} Hz — Strike [${matchBar.key}] ${matchBar.note}`
      : `Level 1 Guide: Adjust Pitch to match ${Math.round(target.targetFreq)} Hz`;

    ctx.save();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
    ctx.strokeStyle = 'rgba(52, 211, 153, 0.45)';
    ctx.lineWidth = 1.5;
    const boxW = Math.min(420, this.width - 32);
    const boxX = (this.width - boxW) / 2;
    ctx.beginPath();
    ctx.roundRect(boxX, 12, boxW, 30, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#a7f3d0';
    ctx.font = '600 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(hint, this.width / 2, 31);
    ctx.restore();
  }

  renderFeedbackBanners(ctx) {
    ctx.save();
    ctx.font = '800 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    for (const fb of this.feedbackBanners) {
      ctx.globalAlpha = Math.max(0, 1 - fb.age / fb.duration);
      ctx.fillStyle = fb.color;
      ctx.shadowColor = fb.color;
      ctx.shadowBlur = 8;
      ctx.fillText(fb.text, fb.x, fb.y);
    }
    ctx.restore();
  }

  renderFreqLabels(ctx) {
    ctx.save();
    ctx.font = '700 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    for (const lbl of this.freqLabels) {
      ctx.globalAlpha = Math.max(0, 1 - lbl.age / lbl.duration);
      ctx.fillStyle = lbl.color;
      ctx.fillText(lbl.text, lbl.x, lbl.y);
    }
    ctx.restore();
  }

  updatePlayer(dt) {
    let dx = 0;
    let dy = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) dy -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) dy += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) dx -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) dx += 1;

    if (dx !== 0 || dy !== 0) {
      const len = Math.hypot(dx, dy);
      dx /= len;
      dy /= len;
      this.player.facing = Math.atan2(dy, dx);
      this.player.walkPhase += dt * 10;
    }

    this.player.x += dx * this.player.speed * dt;
    this.player.y += dy * this.player.speed * dt;

    // Stage bounds
    const r = this.player.radius;
    const maxY = this.height - 190;
    this.player.x = Math.max(r + 8, Math.min(this.width - r - 8, this.player.x));
    this.player.y = Math.max(r + 8, Math.min(maxY, this.player.y));

    // Accurate Circle-vs-AABB collision detection against narrow channel walls
    for (const wall of this.channels) {
      const closestX = Math.max(wall.x, Math.min(this.player.x, wall.x + wall.w));
      const closestY = Math.max(wall.y, Math.min(this.player.y, wall.y + wall.h));
      const distX = this.player.x - closestX;
      const distY = this.player.y - closestY;
      const distSq = distX * distX + distY * distY;

      if (distSq < r * r) {
        const dist = Math.sqrt(distSq) || 0.001;
        const overlap = r - dist;
        this.player.x += (distX / dist) * overlap;
        this.player.y += (distY / dist) * overlap;
      }
    }
  }

  updateUnstableTiles(dt) {
    const px = this.player.x;
    const py = this.player.y;

    for (const tile of this.unstableTiles) {
      const onTile =
        px >= tile.x && px <= tile.x + tile.w && py >= tile.y && py <= tile.y + tile.h;

      if (onTile && !tile.triggered && tile.stage > 0) {
        tile.triggered = true;
        tile.timer = 0.85; // 0.85s per countdown step (2 -> 1 -> 0)
      }

      if (tile.triggered && tile.stage > 0) {
        tile.timer -= dt;
        if (tile.timer <= 0) {
          tile.stage -= 1;
          if (tile.stage > 0) {
            tile.timer = 0.85;
          }
        }
      }

      // Falling detection
      if (tile.stage === 0 && onTile) {
        this.state.mode = GAME_STATES.GAME_OVER;
        this.syncUI();
        return;
      }
    }
  }

  renderUnstableTiles(ctx) {
    ctx.save();
    for (const tile of this.unstableTiles) {
      if (tile.stage === 0) {
        // Fallen pit
        ctx.fillStyle = 'rgba(2, 6, 23, 0.92)';
        ctx.strokeStyle = 'rgba(244, 63, 94, 0.45)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(tile.x, tile.y, tile.w, tile.h, 6);
        ctx.fill();
        ctx.stroke();
        continue;
      }

      const shake = tile.triggered ? Math.sin(this.gameTime * 45) * 2.5 : 0;
      const tx = tile.x + shake;
      const ty = tile.y;

      ctx.fillStyle =
        tile.stage === 1
          ? 'rgba(244, 63, 94, 0.28)'
          : tile.triggered
          ? 'rgba(245, 158, 11, 0.24)'
          : 'rgba(148, 163, 184, 0.12)';
      ctx.strokeStyle = tile.stage === 1 ? '#fb7185' : tile.triggered ? '#f59e0b' : '#64748b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(tx, ty, tile.w, tile.h, 6);
      ctx.fill();
      ctx.stroke();

      // Exactly two countdown indicators (2 -> 1)
      ctx.fillStyle = tile.stage === 1 ? '#fda4af' : '#fde68a';
      ctx.font = '800 14px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(String(tile.stage), tx + tile.w / 2, ty + tile.h / 2 + 5);
    }
    ctx.restore();
  }

  renderFloorTiles(ctx) {
    ctx.save();
    const tileSize = 48;
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.07)';
    ctx.lineWidth = 1;
    for (let x = 0; x < this.width; x += tileSize) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, this.height);
      ctx.stroke();
    }
    for (let y = 0; y < this.height; y += tileSize) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(this.width, y);
      ctx.stroke();
    }
    ctx.restore();
  }

  renderWavePaths(ctx) {
    if (this.selectedLevel < 2 || this.splitters.length < 2) return;
    const cx = this.width / 2;
    const stageY = this.height - 150;
    ctx.save();
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.22)';
    ctx.shadowColor = '#22d3ee';
    ctx.shadowBlur = 10;
    ctx.lineWidth = 2;
    for (const sp of this.splitters) {
      ctx.beginPath();
      ctx.moveTo(cx, stageY);
      ctx.quadraticCurveTo(sp.x, stageY - 60, sp.x, sp.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  renderPlatforms(ctx) {
    if (!this.platforms.length) return;
    ctx.save();
    for (const plat of this.platforms) {
      ctx.fillStyle = 'rgba(30, 41, 59, 0.72)';
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(plat.x, plat.y, plat.w, plat.h, 10);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  renderMachinery(ctx) {
    if (!this.machinery.length) return;
    ctx.save();
    for (const m of this.machinery) {
      ctx.save();
      ctx.translate(m.x, m.y);
      ctx.rotate(m.angle);
      ctx.strokeStyle = m.active ? '#f59e0b' : '#64748b';
      ctx.fillStyle = m.active ? 'rgba(245, 158, 11, 0.2)' : 'rgba(100, 116, 139, 0.15)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, m.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Gear spokes
      for (let i = 0; i < 4; i++) {
        ctx.rotate(Math.PI / 4);
        ctx.beginPath();
        ctx.moveTo(-m.radius - 4, 0);
        ctx.lineTo(m.radius + 4, 0);
        ctx.stroke();
      }
      ctx.restore();
    }
    ctx.restore();
  }

  renderChannels(ctx) {
    ctx.save();
    for (const wall of this.channels) {
      ctx.fillStyle = '#1e293b';
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.45)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(wall.x, wall.y, wall.w, wall.h, 6);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  renderSplitters(ctx) {
    ctx.save();

    // Multi-node interferometer network connections
    if (this.splitters.length >= 2) {
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.35)';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.lineDashOffset = -this.gameTime * 28;
      for (let i = 0; i < this.splitters.length; i++) {
        const a = this.splitters[i];
        const b = this.splitters[(i + 1) % this.splitters.length];
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
      ctx.setLineDash([]);
    }

    for (const sp of this.splitters) {
      ctx.translate(sp.x, sp.y);
      ctx.rotate(sp.angle);

      ctx.fillStyle = sp.cooldown > 0 ? 'rgba(34, 211, 238, 0.45)' : 'rgba(34, 211, 238, 0.18)';
      ctx.strokeStyle = '#22d3ee';
      ctx.shadowColor = '#22d3ee';
      ctx.shadowBlur = 12;
      ctx.lineWidth = 2;

      ctx.beginPath();
      ctx.moveTo(0, -sp.radius);
      ctx.lineTo(sp.radius, 0);
      ctx.lineTo(0, sp.radius);
      ctx.lineTo(-sp.radius, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    ctx.restore();
  }

  renderPlayer(ctx) {
    const p = this.player;
    const bob = Math.sin(p.walkPhase) * 2;

    ctx.save();
    ctx.translate(p.x, p.y + bob);

    // Shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.beginPath();
    ctx.ellipse(0, p.radius - 1 - bob, p.radius * 0.9, 5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Conductor cloak/body
    ctx.fillStyle = '#f59e0b';
    ctx.strokeStyle = '#fef3c7';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, p.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Direction indicator (baton)
    const bx = Math.cos(p.facing) * (p.radius + 7);
    const by = Math.sin(p.facing) * (p.radius + 7);
    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(bx, by);
    ctx.stroke();

    ctx.restore();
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

  renderAmphitheaterBackdrop(ctx) {
    const cx = this.width / 2;
    const stageY = this.height * 0.88;
    const maxR = Math.hypot(this.width, this.height) * 0.8;

    ctx.save();

    // Atmospheric stage spotlights
    const stageGlow = ctx.createRadialGradient(cx, stageY, 20, cx, stageY, maxR * 0.72);
    stageGlow.addColorStop(0, 'rgba(245, 158, 11, 0.18)');
    stageGlow.addColorStop(0.45, 'rgba(34, 211, 238, 0.06)');
    stageGlow.addColorStop(1, 'rgba(11, 15, 23, 0)');
    ctx.fillStyle = stageGlow;
    ctx.fillRect(0, 0, this.width, this.height);

    // Subtle diagonal spotlight beams
    ctx.fillStyle = 'rgba(254, 243, 199, 0.025)';
    ctx.beginPath();
    ctx.moveTo(this.width * 0.15, 0);
    ctx.lineTo(this.width * 0.35, 0);
    ctx.lineTo(cx + 80, stageY);
    ctx.lineTo(cx - 120, stageY);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(this.width * 0.65, 0);
    ctx.lineTo(this.width * 0.85, 0);
    ctx.lineTo(cx + 120, stageY);
    ctx.lineTo(cx - 80, stageY);
    ctx.closePath();
    ctx.fill();

    // Tiered amphitheater seating arcs
    const tiers = 6;
    for (let i = 1; i <= tiers; i++) {
      const r = (maxR / tiers) * i * 0.85;
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(245, 158, 11, 0.09)' : 'rgba(148, 163, 184, 0.07)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, stageY, r, Math.PI * 1.05, Math.PI * 1.95);
      ctx.stroke();
    }

    // Floating musical decorations (♪, ♫, 𝄞)
    const notes = ['♪', '♫', '♩', '♬'];
    ctx.font = '18px Georgia, serif';
    ctx.textAlign = 'center';
    for (let i = 0; i < 8; i++) {
      const x = ((i + 0.5) / 8) * this.width;
      const y = 48 + Math.sin(this.gameTime * 0.9 + i * 1.3) * 10 + (i % 2) * 28;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(245, 158, 11, 0.16)' : 'rgba(34, 211, 238, 0.14)';
      ctx.fillText(notes[i % notes.length], x, y);
    }

    ctx.restore();
  }

  renderWaves(ctx) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const wave of this.state.waves) {
      const alpha = Math.max(0, 1 - wave.age / WAVE_LIFETIME) * 0.72;
      ctx.strokeStyle = wave.color;
      ctx.shadowColor = wave.color;
      ctx.shadowBlur = 14;
      ctx.globalAlpha = alpha;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(wave.x, wave.y, wave.radius, 0, Math.PI * 2);
      ctx.stroke();

      // Inner harmonic shimmer ring (spacing reflects acoustic frequency)
      const ringGap = Math.max(5, Math.min(18, 4200 / (wave.freq || 330)));
      if (wave.radius > ringGap + 4) {
        ctx.globalAlpha = alpha * 0.4;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(wave.x, wave.y, wave.radius - ringGap, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Target frequency label
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '700 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`${Math.round(target.targetFreq)} Hz`, target.x, target.y + r + 20);
    }
    ctx.restore();
  }

  renderTargets(ctx) {
    ctx.save();
    for (const target of this.state.targets) {
      const glow = 1 + Math.sin(target.pulse) * 0.1;
      const r = target.radius * glow;
      const isCharging = target.charge > 0.15;

      // Resonating platform pedestal
      ctx.fillStyle = isCharging ? 'rgba(52, 211, 153, 0.14)' : 'rgba(34, 211, 238, 0.1)';
      ctx.strokeStyle = isCharging ? '#34d399' : '#22d3ee';
      ctx.shadowColor = isCharging ? '#34d399' : '#22d3ee';
      ctx.shadowBlur = isCharging ? 18 : 10;
      ctx.lineWidth = 2;

      ctx.beginPath();
      ctx.ellipse(target.x, target.y + 8, r * 1.35, r * 0.48, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Floating harmonic crystal/orb
      ctx.beginPath();
      ctx.arc(target.x, target.y, r * 0.65, 0, Math.PI * 2);
      ctx.fillStyle = isCharging ? 'rgba(245, 158, 11, 0.45)' : 'rgba(34, 211, 238, 0.28)';
      ctx.fill();
      ctx.stroke();

      // Charge arc
      if (target.charge > 0) {
        ctx.strokeStyle = '#f59e0b';
        ctx.shadowColor = '#f59e0b';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(
          target.x,
          target.y,
          r + 6,
          -Math.PI / 2,
          -Math.PI / 2 + Math.PI * 2 * target.charge
        );
        ctx.stroke();
      }

      // Target frequency label
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '700 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`${Math.round(target.targetFreq)} Hz`, target.x, target.y + r + 20);
    }
    ctx.restore();
  }

  renderBars(ctx) {
    ctx.save();
    // Highlight matching marimba bars in Level 1 (guided puzzle)
    const isLevel1 = this.selectedLevel === 1;
    const isGuidedMatch = (barFreq) =>
      isLevel1 &&
      this.state.targets.some(
        (t) => Math.abs(barFreq * this.pitchMultiplier - t.targetFreq) <= 35
      );

    for (const bar of this.state.bars) {
      const flash = bar.hitFlash;
      const guided = isGuidedMatch(bar.freq);

      // Brass/bronze resonator tube beneath each wooden bar
      const tubeW = Math.min(18, bar.w * 0.36);
      const tubeH = bar.h * 0.28;
      const tubeGrad = ctx.createLinearGradient(bar.cx - tubeW / 2, 0, bar.cx + tubeW / 2, 0);
      tubeGrad.addColorStop(0, '#78350f');
      tubeGrad.addColorStop(0.5, '#d97706');
      tubeGrad.addColorStop(1, '#78350f');
      ctx.fillStyle = tubeGrad;
      ctx.beginPath();
      ctx.roundRect(bar.cx - tubeW / 2, bar.y + bar.h - 4, tubeW, tubeH, 4);
      ctx.fill();

      // Rosewood bar gradient
      const woodGrad = ctx.createLinearGradient(bar.x, bar.y, bar.x, bar.y + bar.h);
      if (flash > 0.05) {
        woodGrad.addColorStop(0, bar.color);
        woodGrad.addColorStop(1, '#451a03');
      } else {
        woodGrad.addColorStop(0, '#5c2d16');
        woodGrad.addColorStop(0.5, '#3e1e0f');
        woodGrad.addColorStop(1, '#261108');
      }

      ctx.fillStyle = woodGrad;
      ctx.strokeStyle = guided ? '#34d399' : bar.color;
      ctx.shadowColor = flash > 0.05 ? bar.color : guided ? '#34d399' : 'transparent';
      ctx.shadowBlur = flash > 0.05 ? flash * 16 : guided ? 10 : 0;
      ctx.lineWidth = guided ? 3 : 2;

      ctx.beginPath();
      ctx.roundRect(bar.x, bar.y, bar.w, bar.h, 8);
      ctx.fill();
      ctx.stroke();

      // Note & key label
      ctx.shadowBlur = 0;
      ctx.fillStyle = flash > 0.2 ? '#0b0f17' : '#fef3c7';
      ctx.font = '700 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(bar.note, bar.cx, bar.y + bar.h - 24);

      ctx.fillStyle = flash > 0.2 ? '#0b0f17' : '#cbd5e1';
      ctx.font = '600 11px system-ui, sans-serif';
      ctx.fillText(`[${bar.key}]`, bar.cx, bar.y + bar.h - 9);
    }
    ctx.restore();
  }

  renderMallets(ctx) {
    ctx.save();
    for (const m of this.mallets) {
      const t = m.age / m.duration;
      const bounce = Math.sin(t * Math.PI);
      const headY = m.y - bounce * 28;
      const alpha = 1 - t;

      ctx.globalAlpha = alpha;
      // Rattan/birch shaft
      ctx.strokeStyle = '#fde68a';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(m.x + 18, headY + 34);
      ctx.lineTo(m.x, headY);
      ctx.stroke();

      // Colorful yarn-wound mallet head
      ctx.fillStyle = m.color;
      ctx.shadowColor = m.color;
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.arc(m.x, headY, 8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  renderVictoryAnimation(ctx) {
    this.renderAmphitheaterBackdrop(ctx);
    const cx = this.width / 2;
    const cy = this.height / 2;
    ctx.save();
    for (let i = 0; i < 6; i++) {
      const phase = (this.victoryTime * 0.5 + i / 6) % 1;
      const r = 20 + phase * Math.min(this.width, this.height) * 0.55;
      ctx.strokeStyle = i % 2 === 0 ? '#34d399' : '#f59e0b';
      ctx.globalAlpha = (1 - phase) * 0.65;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  updateHUD() {
    const objective = LEVEL_OBJECTIVES[this.selectedLevel] || 300;
    this.ui.score.textContent = `${this.state.score} / ${objective}`;
    this.ui.resonance.textContent = `${this.state.resonance}%`;
    if (this.ui.pitch) {
      this.ui.pitch.textContent = `${this.pitchMultiplier.toFixed(2)}×`;
    }
    this.ui.time.textContent = `${Math.ceil(this.state.timeLeft)}s`;
  }

  syncUI() {
    const mode = this.state.mode;
    this.ui.hud.classList.toggle('hidden', mode === GAME_STATES.MENU);
    this.ui.menuOverlay.classList.toggle('hidden', mode !== GAME_STATES.MENU);
    this.ui.pauseOverlay.classList.toggle('hidden', mode !== GAME_STATES.PAUSED);
    this.ui.gameOverOverlay.classList.toggle('hidden', mode !== GAME_STATES.GAME_OVER);
    if (this.ui.victoryOverlay) {
      this.ui.victoryOverlay.classList.toggle('hidden', mode !== GAME_STATES.VICTORY);
    }
    if (this.ui.touchControls) {
      this.ui.touchControls.classList.toggle('hidden', mode !== GAME_STATES.PLAYING);
    }

    if (mode === GAME_STATES.GAME_OVER) {
      this.ui.finalScore.textContent = String(this.state.score);
    }
    if (mode === GAME_STATES.VICTORY && this.ui.victoryScore) {
      this.ui.victoryScore.textContent = String(this.state.score);
    }
    if (this.ui.onSyncLevels) {
      this.ui.onSyncLevels(this.unlockedLevel);
    }
    this.updateHUD();
  }
}
