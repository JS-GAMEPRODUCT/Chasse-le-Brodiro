import { VARIANTS, TIME_BONUS_LIFETIME } from './config.js';
import { SpriteAnimator, clipForMotion } from './animation.js';

let _id = 1;
let _bonusId = 1;

const HIT_ANIM_DURATION = 0.48;

/** Only classic Brodiro has sheet animations; pack-2 specials stay procedural. */
function usesSheetAnim(type) {
  return type === 'classic';
}

export class Duck {
  constructor(type, w, h, phaseOpts = {}) {
    this.id = _id++;
    this.type = type;
    const conf = VARIANTS[type];
    this.points = conf.points;
    this.hp = conf.hp;
    this.maxHp = conf.hp;
    this.lifetime = conf.lifetime;
    this.age = 0;
    this.alive = true;
    this.dying = false;
    this.deathT = 0;
    this.scored = false;
    this.hitFlash = 0;
    this.shield = false;
    this.shieldT = 0;
    this.hidden = false;
    this.hideT = 0;
    this.wingPhase = Math.random() * Math.PI * 2;
    this.trail = [];
    this.scale = type === 'giant' ? 2.4 : type === 'airlines' ? 1.15 : 0.85 + Math.random() * 0.25;
    this.baseScale = this.scale;
    this.anim = new SpriteAnimator();
    this.drawRotation = 0;
    this.drawAlpha = 1;
    this._savedVx = 0;
    this._savedVy = 0;

    const speedScale = phaseOpts.speedScale || 1;
    const chaos = phaseOpts.chaos || 0;
    this.speedMul = (conf.speed || 1) * speedScale;
    this.chaos = chaos;

    this._spawn(w, h, conf);
    this._syncAnimClip(true);
  }

  _spawn(w, h, conf) {
    const modes = conf.isPlane || this.type === 'airlines'
      ? ['sky']
      : this.type === 'giant'
        ? ['center']
        : ['bush', 'pond', 'side', 'tree', 'sky'];
    const mode = modes[Math.floor(Math.random() * modes.length)];
    this.mode = mode;
    const ground = h * 0.62;

    if (mode === 'sky' || conf.isPlane) {
      const fromLeft = Math.random() < 0.5;
      this.x = fromLeft ? -80 : w + 80;
      this.y = h * (0.12 + Math.random() * 0.28);
      this.vx = (fromLeft ? 1 : -1) * (140 + Math.random() * 80) * this.speedMul;
      this.vy = (Math.random() - 0.5) * 40;
      this.facing = fromLeft ? 1 : -1;
      this.motion = 'fly';
    } else if (mode === 'pond') {
      this.x = w * (0.3 + Math.random() * 0.4);
      this.y = h * 0.78;
      this.vx = (Math.random() < 0.5 ? -1 : 1) * 50 * this.speedMul;
      this.vy = 0;
      this.facing = this.vx >= 0 ? 1 : -1;
      this.motion = 'swim';
      this.yBase = this.y;
    } else if (mode === 'side') {
      const fromLeft = Math.random() < 0.5;
      this.x = fromLeft ? -60 : w + 60;
      this.y = ground + Math.random() * h * 0.1;
      this.vx = (fromLeft ? 1 : -1) * (100 + Math.random() * 60) * this.speedMul;
      this.vy = 0;
      this.facing = fromLeft ? 1 : -1;
      this.motion = 'run';
    } else if (mode === 'tree') {
      this.x = Math.random() < 0.5 ? w * 0.1 : w * 0.9;
      this.y = h * 0.35;
      this.vx = (Math.random() - 0.5) * 40;
      this.vy = 80 * this.speedMul;
      this.facing = this.x < w / 2 ? 1 : -1;
      this.motion = 'drop';
    } else if (mode === 'center') {
      this.x = w * 0.5;
      this.y = h * 0.55;
      this.vx = (Math.random() < 0.5 ? -1 : 1) * 40 * this.speedMul;
      this.vy = 0;
      this.facing = this.vx >= 0 ? 1 : -1;
      this.motion = 'stomp';
    } else {
      this.x = w * (0.15 + Math.random() * 0.7);
      this.y = ground + 40;
      this.vx = (Math.random() - 0.5) * 30;
      this.vy = -180 * this.speedMul;
      this.facing = Math.random() < 0.5 ? 1 : -1;
      this.motion = 'pop';
      this.popPhase = 0;
    }
  }

  _syncAnimClip(force = false) {
    if (!usesSheetAnim(this.type)) {
      this.anim.stop();
      return;
    }
    if (this.dying) {
      if (!this._hitAnimStarted) {
        this.anim.play('hit', { restart: true });
        this._hitAnimStarted = true;
      }
      return;
    }
    const clip = clipForMotion(this.motion);
    if (clip) this.anim.play(clip, { restart: force });
    else this.anim.stop();
  }

  update(dt, w, h, covers) {
    if (this.dying) {
      this.deathT += dt;
      this.anim.update(dt);

      const t = Math.min(1, this.deathT / HIT_ANIM_DURATION);
      // Humorous tumble + fade
      this.drawRotation = this.facing * t * 0.85;
      this.y += 55 * dt;
      this.x += this.facing * 25 * dt;
      this.drawAlpha = Math.max(0, 1 - Math.pow(t, 1.35));
      this.scale = this.baseScale * (1 - t * 0.15);

      if (this.deathT >= HIT_ANIM_DURATION || this.drawAlpha <= 0.02) {
        this.alive = false;
      }
      if (this.hitFlash > 0) this.hitFlash = Math.max(0, this.hitFlash - dt * 4);
      return;
    }

    this.age += dt;
    this.wingPhase += dt * (this.motion === 'fly' || this.type === 'turbo' || this.type === 'airlines' ? 14 : 8);
    if (this.hitFlash > 0) this.hitFlash = Math.max(0, this.hitFlash - dt * 4);
    this.drawRotation = 0;
    this.drawAlpha = 1;

    if (this.shield) {
      this.shieldT -= dt;
      if (this.shieldT <= 0) this.shield = false;
    }

    if (VARIANTS[this.type].canHide && covers?.length) {
      this.hideT -= dt;
      if (this.hideT <= 0) {
        this.hidden = !this.hidden && Math.random() < 0.35;
        this.hideT = this.hidden ? 0.7 + Math.random() * 0.8 : 1.2 + Math.random();
        if (this.hidden) {
          const c = covers[Math.floor(Math.random() * covers.length)];
          this.x = c.x + (Math.random() - 0.5) * 20;
          this.y = c.y;
        }
      }
    }

    const prevMotion = this.motion;

    if (this.motion === 'pop') {
      this.popPhase += dt;
      this.vy += 420 * dt;
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      if (this.popPhase > 0.35 && this.vy > 0 && this.y > h * 0.62) {
        this.motion = Math.random() < 0.5 ? 'run' : 'fly';
        if (this.motion === 'fly') {
          this.vy = -60;
          this.vx = this.facing * 120 * this.speedMul;
        } else {
          this.vy = 0;
          this.y = h * 0.62 + Math.random() * 20;
          this.vx = this.facing * 110 * this.speedMul;
        }
      }
    } else if (this.motion === 'swim') {
      this.x += this.vx * dt;
      this.y = this.yBase + Math.sin(this.age * 3) * 6;
      if (Math.random() < this.chaos * dt * 2) this.vx *= -1;
      this.facing = this.vx >= 0 ? 1 : -1;
    } else if (this.motion === 'run') {
      this.x += this.vx * dt;
      this.y += Math.sin(this.age * 16) * 0.8;
      if (Math.random() < this.chaos * dt * 1.5) {
        this.vy = -160;
        this.motion = 'hop';
      }
      if (this.x < -100 || this.x > w + 100) {
        this.facing *= -1;
        this.vx *= -1;
      }
      this.facing = this.vx >= 0 ? 1 : -1;
    } else if (this.motion === 'hop') {
      this.vy += 500 * dt;
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      if (this.y >= h * 0.64) {
        this.y = h * 0.64;
        this.motion = 'run';
        this.vy = 0;
      }
    } else if (this.motion === 'fly' || this.motion === 'drop' || this.type === 'airlines') {
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      if (this.chaos > 0 && Math.random() < this.chaos * dt * 1.8) {
        this.vy = (Math.random() - 0.5) * 160 * this.speedMul;
        if (Math.random() < 0.3) this.vx *= -1;
      }
      this.facing = this.vx >= 0 ? 1 : -1;
      if (this.y < 40) this.vy = Math.abs(this.vy);
      if (this.y > h * 0.55 && this.motion === 'fly') this.vy = -Math.abs(this.vy) * 0.5;
    } else if (this.motion === 'stomp') {
      this.x += this.vx * dt;
      this.y += Math.sin(this.age * 2) * 0.5;
      if (this.x < w * 0.2 || this.x > w * 0.8) this.vx *= -1;
      this.facing = this.vx >= 0 ? 1 : -1;
    }

    if (prevMotion !== this.motion) this._syncAnimClip(true);
    else this._syncAnimClip(false);

    this.anim.update(dt);

    if (VARIANTS[this.type].trail) {
      this.trail.push({ x: this.x, y: this.y, a: 1 });
      if (this.trail.length > 10) this.trail.shift();
      for (const t of this.trail) t.a -= dt * 2;
    }

    if (this.age > this.lifetime) this.alive = false;
    if (this.type !== 'giant' && (this.x < -150 || this.x > w + 150) && this.age > 1) this.alive = false;
  }

  hit() {
    if (this.dying || !this.alive || this.scored) return null;
    if (this.shield) {
      this.hitFlash = 1;
      return { blocked: true, points: 0 };
    }
    this.hp -= 1;
    this.hitFlash = 1;
    if (this.hp <= 0) {
      this.dying = true;
      this.deathT = 0;
      this.scored = true;
      this._savedVx = this.vx;
      this._savedVy = this.vy;
      this.vx = 0;
      this.vy = 0;
      this._hitAnimStarted = false;
      this._syncAnimClip(true);
      return { killed: true, points: this.points, fake: !!VARIANTS[this.type].isFake };
    }
    // Multi-hit variants: feedback only, no death anim yet
    return { killed: false, points: 0, tankHit: true };
  }

  contains(px, py, sprites) {
    if (!this.alive || this.dying || this.hidden || this.scored) return false;
    const r = sprites.hitRadius(this.type, this.scale) * 1.12;
    const cx = this.type === 'airlines'
      ? this.x + 20 * this.scale * this.facing
      : this.x;
    const cy = this.type === 'airlines' ? this.y - 2 * this.scale : this.y;
    const dx = px - cx;
    const dy = py - cy;
    return dx * dx + dy * dy <= r * r;
  }

  draw(ctx, sprites) {
    if (!this.alive) return;

    if (this.trail.length) {
      for (const t of this.trail) {
        if (t.a <= 0) continue;
        ctx.save();
        ctx.globalAlpha = Math.max(0, t.a) * 0.35;
        ctx.fillStyle = '#ff8a3a';
        ctx.beginPath();
        ctx.arc(t.x, t.y, 12 * this.scale, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    const hideAlpha = (this.hidden ? 0.15 : 1) * this.drawAlpha;
    ctx.save();
    ctx.translate(this.x, this.y);

    // Procedural motion for specials (no sheet anim yet)
    let bob = 0;
    let proceduralScale = this.scale;
    let wobble = this.drawRotation;
    if (!usesSheetAnim(this.type) && !this.dying) {
      if (this.type === 'turbo') bob = Math.sin(this.wingPhase * 1.4) * 4;
      else if (this.type === 'ninja') bob = Math.sin(this.wingPhase) * 3;
      else if (this.type === 'gold') bob = Math.sin(this.age * 5) * 2;
      else if (this.type === 'tank') bob = Math.sin(this.age * 8) * 1.2;
      else if (this.type === 'airlines') bob = Math.sin(this.wingPhase) * 2;
      else if (this.type === 'giant') {
        bob = Math.sin(this.age * 2) * 3;
        proceduralScale = this.scale * (1 + Math.sin(this.age * 3) * 0.02);
      } else bob = Math.sin(this.wingPhase) * 2;
    } else if (!this.dying) {
      if (this.motion === 'fly' || this.motion === 'drop') bob = Math.sin(this.age * 6) * 3;
      else if (this.motion === 'swim') bob = Math.sin(this.age * 3) * 2;
      else if (this.motion === 'run' || this.motion === 'hop') bob = Math.abs(Math.sin(this.age * 14)) * 2;
    }

    const frameKey = usesSheetAnim(this.type) ? this.anim.currentKey() : null;

    if (this.type === 'airlines') {
      sprites.drawPlane(ctx, {
        scale: proceduralScale,
        facing: this.facing,
        wingPhase: this.wingPhase,
        hitFlash: this.hitFlash,
        shield: this.shield,
        hideAlpha,
        bob,
        rotation: wobble,
      });
    } else {
      sprites.drawDuck(ctx, {
        scale: proceduralScale,
        facing: this.facing,
        wingPhase: this.wingPhase,
        type: this.type,
        motion: this.motion,
        dying: this.dying,
        hitFlash: this.hitFlash,
        shield: this.shield,
        hideAlpha,
        bob,
        frameKey,
        rotation: wobble,
      });
    }

    if (this.maxHp > 1 && !this.dying) {
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      const bw = 10 * this.maxHp + 6;
      ctx.fillRect(-bw / 2, -70 * (this.type === 'giant' ? 1.2 : 1), bw, 10);
      for (let i = 0; i < this.maxHp; i++) {
        ctx.fillStyle = i < this.hp ? '#4dff8a' : '#444';
        ctx.fillRect(-bw / 2 + 4 + i * 10, -68 * (this.type === 'giant' ? 1.2 : 1), 8, 6);
      }
    }

    ctx.restore();
  }
}

/** Shootable clock pickup — only source of +time (separate from Brodiro). */
export class TimeBonus {
  constructor(w, h, seconds) {
    this.id = _bonusId++;
    this.kind = 'timeBonus';
    this.seconds = seconds;
    this.alive = true;
    this.age = 0;
    this.lifetime = TIME_BONUS_LIFETIME;
    this.x = w * (0.18 + Math.random() * 0.64);
    this.y = h * (0.18 + Math.random() * 0.42);
    this.vx = (Math.random() < 0.5 ? -1 : 1) * (40 + Math.random() * 50);
    this.vy = (Math.random() - 0.5) * 35;
    this.phase = Math.random() * Math.PI * 2;
    this.radius = 28;
  }

  update(dt, w, h) {
    this.age += dt;
    this.phase += dt * 4;
    this.x += this.vx * dt;
    this.y += this.vy * dt + Math.sin(this.phase) * 0.4;
    if (this.x < 40 || this.x > w - 40) this.vx *= -1;
    if (this.y < 50 || this.y > h * 0.62) this.vy *= -1;
    if (this.age >= this.lifetime) this.alive = false;
  }

  contains(px, py) {
    if (!this.alive) return false;
    const dx = px - this.x;
    const dy = py - this.y;
    const r = this.radius * 1.15;
    return dx * dx + dy * dy <= r * r;
  }

  collect() {
    if (!this.alive) return 0;
    this.alive = false;
    return this.seconds;
  }

  draw(ctx) {
    if (!this.alive) return;
    const pulse = 1 + Math.sin(this.phase * 1.5) * 0.08;
    const r = this.radius * pulse;
    const fade = this.age > this.lifetime - 1.2
      ? Math.max(0.25, (this.lifetime - this.age) / 1.2)
      : 1;

    ctx.save();
    ctx.globalAlpha = fade;
    ctx.translate(this.x, this.y);

    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(0, r * 0.85, r * 0.55, r * 0.18, 0, 0, Math.PI * 2);
    ctx.fill();

    // Gold clock body
    const g = ctx.createRadialGradient(-r * 0.25, -r * 0.25, 4, 0, 0, r);
    g.addColorStop(0, '#fff3a0');
    g.addColorStop(0.55, '#ffd24a');
    g.addColorStop(1, '#c98a10');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#8a5a08';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Face
    ctx.fillStyle = '#fff8e7';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.62, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#1a2a1f';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -r * 0.38);
    ctx.moveTo(0, 0);
    ctx.lineTo(r * 0.28, r * 0.08);
    ctx.stroke();

    ctx.fillStyle = '#1a2a1f';
    ctx.beginPath();
    ctx.arc(0, 0, 3, 0, Math.PI * 2);
    ctx.fill();

    // +Xs label
    ctx.font = `900 ${Math.round(r * 0.55)}px Nunito, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#1a2a1f';
    ctx.fillStyle = '#4dff8a';
    const label = `+${this.seconds}s`;
    ctx.strokeText(label, 0, r + 16);
    ctx.fillText(label, 0, r + 16);

    ctx.restore();
  }
}
