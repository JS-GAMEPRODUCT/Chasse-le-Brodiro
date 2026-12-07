import {
  GAME_DURATION,
  TIME_MAX,
  MISS_TIME_PENALTY,
  FAKE_TIME_PENALTY,
  TIME_BONUS_SPAWN_EVERY,
  TIME_BONUS_VALUES,
  TIME_BONUS_MAX_ALIVE,
  VARIANTS,
  EVENT_TYPES,
  FUNNY_MESSAGES,
  getDifficulty,
  getLevel,
  getMultiplier,
  getTitle,
  pickWeightedType,
} from './config.js';
import { Duck, TimeBonus } from './entities.js';
import { Background } from './background.js';
import { ParticleSystem } from './particles.js';
import { saveRecord, loadRecord, buildLeaderboardPayload } from './storage.js';

export class Game {
  constructor({ canvas, sprites, audio, ui }) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.sprites = sprites;
    this.audio = audio;
    this.ui = ui;

    this.bg = new Background();
    this.fx = new ParticleSystem();
    this.ducks = [];
    this.bonuses = [];
    this.bonusAcc = 0;

    this.state = 'menu'; // menu | playing | paused | ended
    this.w = 1280;
    this.h = 720;
    this.dpr = 1;

    this.score = 0;
    this.timeLeft = GAME_DURATION;
    this.elapsed = 0;
    this.level = 1;
    this.combo = 0;
    this.bestCombo = 0;
    this.hits = 0;
    this.shots = 0;
    this.spawnAcc = 0;
    this.msgAcc = 0;
    this.eventAcc = 0;
    this.activeEvent = null;
    this.eventT = 0;
    this.lastCountdown = -1;
    this.lastLevel = 1;
    this.raf = 0;
    this.lastTs = 0;
    this.record = loadRecord();

    this._onResize = () => this.resize();
    this._onVis = () => {
      if (document.hidden && this.state === 'playing') this.pause();
    };
    this._onPointer = (e) => this.onPointer(e);

    window.addEventListener('resize', this._onResize);
    document.addEventListener('visibilitychange', this._onVis);
    canvas.addEventListener('pointerdown', this._onPointer, { passive: false });
  }

  resize() {
    const parent = this.canvas.parentElement || document.body;
    const w = parent.clientWidth || window.innerWidth;
    const h = parent.clientHeight || window.innerHeight;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.w = w;
    this.h = h;
    this.canvas.width = Math.floor(w * this.dpr);
    this.canvas.height = Math.floor(h * this.dpr);
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.bg.resize(w, h);
    // Adaptive target scale hint for mobile
    this.targetScale = Math.max(0.85, Math.min(1.35, Math.min(w, h) / 700));
  }

  start() {
    this.resize();
    this.score = 0;
    this.timeLeft = GAME_DURATION;
    this.elapsed = 0;
    this.level = 1;
    this.lastLevel = 1;
    this.combo = 0;
    this.bestCombo = 0;
    this.hits = 0;
    this.shots = 0;
    this.spawnAcc = 0;
    this.msgAcc = 2;
    this.eventAcc = 8 + Math.random() * 6;
    this.activeEvent = null;
    this.eventT = 0;
    this.lastCountdown = -1;
    this.ducks = [];
    this.bonuses = [];
    this.bonusAcc = 3;
    this.fx.clear();
    this.state = 'playing';
    this.record = loadRecord();
    this.ui.showHud(true);
    this.ui.showScreen('none');
    this.ui.updateHud(this._hudData());
    this.lastTs = performance.now();
    cancelAnimationFrame(this.raf);
    this.raf = requestAnimationFrame((t) => this.loop(t));
  }

  pause() {
    if (this.state !== 'playing') return;
    this.state = 'paused';
    this.ui.showScreen('pause');
    this.audio.ui();
  }

  resume() {
    if (this.state !== 'paused') return;
    this.state = 'playing';
    this.ui.showScreen('none');
    this.lastTs = performance.now();
    this.raf = requestAnimationFrame((t) => this.loop(t));
  }

  quitToMenu() {
    this.state = 'menu';
    cancelAnimationFrame(this.raf);
    this.ui.showHud(false);
    this.ui.showScreen('menu');
    this.ui.refreshMenuRecord(loadRecord().bestScore);
  }

  end() {
    this.state = 'ended';
    cancelAnimationFrame(this.raf);
    const accuracy = this.shots > 0 ? Math.round((this.hits / this.shots) * 100) : 0;
    const title = getTitle(this.score);
    const prevBest = this.record.bestScore || 0;
    const newRecord = this.score > prevBest;
    const saved = saveRecord({
      bestScore: this.score,
      bestCombo: this.bestCombo,
      incGames: true,
    });
    this.record = saved;
    this.audio.victory();
    this.ui.showHud(false);
    this.ui.showEnd({
      score: this.score,
      hits: this.hits,
      accuracy,
      bestCombo: this.bestCombo,
      level: this.level,
      record: saved.bestScore,
      title,
      newRecord,
      shareText: this._shareText(title, accuracy),
      payload: buildLeaderboardPayload({
        score: this.score,
        hits: this.hits,
        accuracy,
        bestCombo: this.bestCombo,
        title,
      }),
    });
  }

  _shareText(title, accuracy) {
    return [
      '🦆 CHASSE LE BRODIRO ! — 5LE / Serveur 2204',
      `Score : ${this.score} | Niveau : ${this.level}`,
      `Titre : ${title}`,
      `Touchés : ${this.hits} | Précision : ${accuracy}% | Combo : ${this.bestCombo}`,
      'Qui bat ça ? 🔥',
    ].join('\n');
  }

  _hudData() {
    return {
      score: this.score,
      time: Math.ceil(this.timeLeft),
      combo: this.combo,
      mult: getMultiplier(this.combo),
      record: this.record.bestScore,
      level: this.level,
      timeRatio: this.timeLeft / TIME_MAX,
    };
  }

  _addTime(amount, x, y, label) {
    if (!amount) return;
    const before = this.timeLeft;
    this.timeLeft = Math.max(0, Math.min(TIME_MAX, this.timeLeft + amount));
    const delta = this.timeLeft - before;
    if (Math.abs(delta) < 0.05) return;
    const txt = label || (delta > 0 ? `+${delta.toFixed(1)}s` : `${delta.toFixed(1)}s`);
    const color = delta > 0 ? '#4dff8a' : '#ff5a5a';
    if (x != null && y != null) this.fx.floatText(x, y, txt, color);
  }

  _syncLevel() {
    this.level = getLevel(this.hits);
    if (this.level > this.lastLevel) {
      this.lastLevel = this.level;
      this.ui.toast(`Niveau ${this.level} ! Plus de Brodiro !`, 1600);
      this.audio.combo(Math.min(5, 1 + this.level * 0.2));
    }
  }

  _spawnTimeBonus() {
    const alive = this.bonuses.filter((b) => b.alive).length;
    if (alive >= TIME_BONUS_MAX_ALIVE) return;
    const sec = TIME_BONUS_VALUES[Math.floor(Math.random() * TIME_BONUS_VALUES.length)];
    this.bonuses.push(new TimeBonus(this.w, this.h, sec));
  }

  loop(ts) {
    if (this.state !== 'playing') return;
    const dt = Math.min(0.05, (ts - this.lastTs) / 1000);
    this.lastTs = ts;
    this.update(dt);
    this.draw(ts / 1000);
    this.raf = requestAnimationFrame((t) => this.loop(t));
  }

  update(dt) {
    this.elapsed += dt;
    this.timeLeft = Math.max(0, this.timeLeft - dt);
    this._syncLevel();
    const phase = getDifficulty(this.elapsed, this.level);

    this.bg.update(dt);
    this.fx.update(dt);

    // Events
    this.eventAcc -= dt;
    if (this.activeEvent) {
      this.eventT -= dt;
      if (this.eventT <= 0) {
        this.activeEvent = null;
        this.ui.hideEvent();
      }
    } else if (this.eventAcc <= 0 && this.elapsed > 12 && this.timeLeft > 8) {
      this._triggerEvent();
      this.eventAcc = Math.max(6, 11 - this.level * 0.35) + Math.random() * 8;
    }

    // Spawn — denser as level rises
    this.spawnAcc += dt;
    const spawnEvery = this.activeEvent === 'invasion' ? 0.16 : phase.spawnEvery;
    const maxAlive = this.activeEvent === 'invasion' ? phase.maxAlive + 6 : phase.maxAlive;
    if (this.spawnAcc >= spawnEvery && this.ducks.filter((d) => d.alive && !d.dying).length < maxAlive) {
      this.spawnAcc = 0;
      this._spawnDuck(phase);
      // Extra spawn chance at higher levels
      if (this.level >= 4 && Math.random() < 0.22 + this.level * 0.02) {
        this._spawnDuck(phase);
      }
    }

    if (this.activeEvent === 'airlines' && Math.random() < dt * (2.2 + this.level * 0.15)) {
      this._spawnTyped('airlines', phase);
    }

    // Separate time-bonus pickups
    this.bonusAcc += dt;
    const bonusEvery = Math.max(4.5, TIME_BONUS_SPAWN_EVERY - this.level * 0.25);
    if (this.bonusAcc >= bonusEvery) {
      this.bonusAcc = 0;
      this._spawnTimeBonus();
    }
    for (const b of this.bonuses) b.update(dt, this.w, this.h);
    this.bonuses = this.bonuses.filter((b) => b.alive);

    // Update ducks
    const covers = this.bg.getCoverZones();
    for (const d of this.ducks) {
      d.scale = d.baseScale * this.targetScale;
      d.update(dt, this.w, this.h, covers);
    }
    this.ducks = this.ducks.filter((d) => d.alive);

    // Random humor toasts (non-blocking)
    this.msgAcc -= dt;
    if (this.msgAcc <= 0) {
      this.msgAcc = 7 + Math.random() * 8;
      if (Math.random() < 0.55) {
        const msg = FUNNY_MESSAGES[Math.floor(Math.random() * FUNNY_MESSAGES.length)];
        this.ui.toast(msg, 2200);
      }
    }

    // Final countdown
    const sec = Math.ceil(this.timeLeft);
    if (this.timeLeft <= 5 && this.timeLeft > 0 && sec !== this.lastCountdown) {
      this.lastCountdown = sec;
      this.ui.showCountdown(sec);
      this.audio.setCountdownUrgency(1 - this.timeLeft / 5);
      this.audio.countdown();
    }

    this.ui.updateHud(this._hudData());

    if (this.timeLeft <= 0) this.end();
  }

  _spawnDuck(phase) {
    let types = phase.types;
    if (this.activeEvent === 'shield') {
      // still normal spawn but with shield chance applied after
    }
    const type = pickWeightedType(types);
    this._spawnTyped(type, phase);
  }

  _spawnTyped(type, phase) {
    const duck = new Duck(type, this.w, this.h, {
      speedScale: phase.speedScale,
      chaos: phase.chaos,
    });
    duck.baseScale *= this.targetScale;
    duck.scale = duck.baseScale;
    if (this.activeEvent === 'shield' && !VARIANTS[type].isFake && Math.random() < 0.55) {
      duck.shield = true;
      duck.shieldT = 2.5 + Math.random() * 1.5;
    }
    this.ducks.push(duck);
  }

  _triggerEvent() {
    const type = EVENT_TYPES[Math.floor(Math.random() * EVENT_TYPES.length)];
    this.activeEvent = type;
    this.eventT = type === 'giant' ? 9 : type === 'invasion' ? 5 : type === 'airlines' ? 6 : 5;
    const labels = {
      invasion: '🚨 INVASION DE BRODIRO !',
      airlines: '✈️ BRODIRO AIRLINES !',
      giant: '🐥 BRODIRO GÉANT !',
      shield: '🛡️ BOUCLIER ACTIVÉ !',
    };
    this.ui.showEvent(labels[type]);
    this.audio.event();
    this.ui.toast(
      type === 'shield'
        ? 'Brodiro a activé son bouclier !'
        : type === 'giant'
          ? 'Brodiro demande des renforts !'
          : type === 'airlines'
            ? 'Brodiro Airlines vous souhaite un agréable vol.'
            : 'Alerte générale sur le serveur 2204 !',
      2500
    );

    const phase = getDifficulty(this.elapsed, this.level);
    if (type === 'giant') {
      this._spawnTyped('giant', phase);
    }
    if (type === 'invasion') {
      for (let i = 0; i < 8 + Math.min(6, this.level); i++) this._spawnTyped('classic', phase);
    }
    if (type === 'airlines') {
      for (let i = 0; i < 3; i++) this._spawnTyped('airlines', phase);
    }
  }

  onPointer(e) {
    if (this.state !== 'playing') return;
    e.preventDefault();
    const rect = this.canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * this.w;
    const y = ((e.clientY - rect.top) / rect.height) * this.h;
    this.shoot(x, y);
  }

  shoot(x, y) {
    this.shots += 1;

    // Time bonuses are separate targets (priority over ducks)
    for (let i = this.bonuses.length - 1; i >= 0; i--) {
      const b = this.bonuses[i];
      if (!b.contains(x, y)) continue;
      const gained = b.collect();
      this.audio.ui();
      this.fx.sparkles(b.x, b.y, 14);
      this.fx.ring(b.x, b.y, 'rgba(80,255,140,0.85)');
      this._addTime(gained, b.x, b.y - 36, `+${gained}s`);
      this.ui.toast(`Bonus temps +${gained}s !`, 1400);
      this.ui.updateHud(this._hudData());
      return;
    }

    // Front-most duck first
    let hitDuck = null;
    let bestZ = -Infinity;
    for (let i = this.ducks.length - 1; i >= 0; i--) {
      const d = this.ducks[i];
      if (d.contains(x, y, this.sprites)) {
        if (i > bestZ) {
          bestZ = i;
          hitDuck = d;
        }
      }
    }

    if (!hitDuck) {
      this.combo = 0;
      this.audio.miss();
      this._addTime(-MISS_TIME_PENALTY, x, y - 24, `−${MISS_TIME_PENALTY}s`);
      this.fx.floatText(x, y, 'Raté !', '#ffffff');
      this.ui.updateHud(this._hudData());
      return;
    }

    const result = hitDuck.hit();
    if (!result) return;

    if (result.blocked) {
      this.audio.miss();
      this.fx.floatText(hitDuck.x, hitDuck.y - 40, 'Bouclier !', '#7ad7ff');
      this.ui.toast('Brodiro a activé son bouclier !', 1500);
      return;
    }

    if (result.tankHit) {
      this.combo += 1;
      this.bestCombo = Math.max(this.bestCombo, this.combo);
      this.hits += 1;
      this._syncLevel();
      this.audio.hit();
      this.fx.feathers(hitDuck.x, hitDuck.y, '#8b4e2a', 6);
      this.fx.floatText(hitDuck.x, hitDuck.y - 30, 'Toc !', '#ffe566');
      this.ui.updateHud(this._hudData());
      return;
    }

    // Kill or fake
    if (result.fake) {
      this.combo = 0;
      this.score = Math.max(0, this.score + result.points);
      this.audio.fake();
      this._addTime(-FAKE_TIME_PENALTY, hitDuck.x, hitDuck.y - 58, `−${FAKE_TIME_PENALTY}s`);
      this.fx.feathers(hitDuck.x, hitDuck.y, '#5a4030', 10);
      this.fx.floatText(hitDuck.x, hitDuck.y - 40, `${result.points}`, '#ff5a5a');
      this.ui.toast(`FAUX BRODIRO ! −${FAKE_TIME_PENALTY}s`, 1800);
    } else {
      this.combo += 1;
      this.bestCombo = Math.max(this.bestCombo, this.combo);
      this.hits += 1;
      this._syncLevel();
      const mult = getMultiplier(this.combo);
      const gained = Math.round(result.points * mult);
      this.score += gained;
      this.audio.quack();
      this.audio.hit();
      const featherColor = hitDuck.type === 'gold' ? '#e6b422' : '#8b4e2a';
      this.fx.feathers(hitDuck.x, hitDuck.y, featherColor, hitDuck.type === 'gold' ? 20 : 12);
      this.fx.ring(hitDuck.x, hitDuck.y);
      if (hitDuck.type === 'gold') this.fx.sparkles(hitDuck.x, hitDuck.y);
      const label = mult > 1 ? `+${gained} (x${mult})` : `+${gained}`;
      this.fx.floatText(hitDuck.x, hitDuck.y - 40, label, hitDuck.type === 'gold' ? '#ffd700' : '#ffe566');

      if ([5, 10, 15, 25, 40].includes(this.combo)) {
        this.audio.combo(mult);
        this.ui.toast(`COMBO x${mult} !`, 1500);
      }

      if (Math.random() < 0.2) {
        this.ui.toast(
          hitDuck.type === 'airlines'
            ? 'Brodiro Airlines vous souhaite un agréable vol.'
            : 'COIN COIN !',
          1400
        );
      }
    }

    this.ui.updateHud(this._hudData());
  }

  draw(time) {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.w, this.h);
    this.bg.draw(ctx, time);

    // Sort ducks by y for depth
    const sorted = [...this.ducks].sort((a, b) => a.y - b.y);
    for (const d of sorted) {
      if (d.hidden) continue;
      d.draw(ctx, this.sprites);
    }
    for (const b of this.bonuses) b.draw(ctx);
    // Hidden ninjas faintly behind foreground? draw after fg partially — draw hidden under fg
    this.bg.drawForeground(ctx, time);
    for (const d of sorted) {
      if (!d.hidden) continue;
      d.draw(ctx, this.sprites);
    }

    this.fx.draw(ctx);

    // Crosshair hint on desktop only optional — skip for cleanliness
    if (this.timeLeft <= 5 && this.timeLeft > 0) {
      ctx.fillStyle = `rgba(180,0,0,${0.08 + (5 - this.timeLeft) * 0.03})`;
      ctx.fillRect(0, 0, this.w, this.h);
    }
  }

  /** Idle decorative render for menu backdrop */
  drawMenuBackdrop(time) {
    this.resize();
    this.bg.update(0.016);
    this.bg.draw(this.ctx, time);
    this.bg.drawForeground(this.ctx, time);
  }
}
