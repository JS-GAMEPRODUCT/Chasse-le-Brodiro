export class ParticleSystem {
  constructor() {
    this.particles = [];
    this.floatTexts = [];
  }

  clear() {
    this.particles.length = 0;
    this.floatTexts.length = 0;
  }

  feathers(x, y, color = '#8b4e2a', count = 12) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 60 + Math.random() * 180;
      this.particles.push({
        kind: 'feather',
        x, y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 80,
        life: 0.6 + Math.random() * 0.5,
        max: 1,
        rot: Math.random() * Math.PI,
        vr: (Math.random() - 0.5) * 8,
        color,
        size: 4 + Math.random() * 6,
      });
    }
  }

  sparkles(x, y, count = 16) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 40 + Math.random() * 140;
      this.particles.push({
        kind: 'spark',
        x, y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        life: 0.4 + Math.random() * 0.4,
        max: 1,
        color: '#ffe566',
        size: 2 + Math.random() * 3,
      });
    }
  }

  ring(x, y, color = 'rgba(255,210,74,0.8)') {
    this.particles.push({
      kind: 'ring',
      x, y,
      vx: 0, vy: 0,
      life: 0.45,
      max: 0.45,
      color,
      size: 10,
    });
  }

  floatText(x, y, text, color = '#ffe566') {
    this.floatTexts.push({
      x, y,
      text,
      color,
      life: 1,
      vy: -60,
    });
  }

  update(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.kind === 'feather') {
        p.vy += 220 * dt;
        p.vx *= 0.98;
        p.rot += p.vr * dt;
      } else if (p.kind === 'spark') {
        p.vy += 40 * dt;
      } else if (p.kind === 'ring') {
        p.size += 120 * dt;
      }
    }
    for (let i = this.floatTexts.length - 1; i >= 0; i--) {
      const t = this.floatTexts[i];
      t.life -= dt;
      t.y += t.vy * dt;
      if (t.life <= 0) this.floatTexts.splice(i, 1);
    }
  }

  draw(ctx) {
    for (const p of this.particles) {
      const a = Math.max(0, p.life / (p.max || 1));
      ctx.save();
      ctx.globalAlpha = a;
      if (p.kind === 'feather') {
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size, p.size * 0.4, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'spark') {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'ring') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }
    for (const t of this.floatTexts) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, t.life * 1.5);
      ctx.font = '900 22px Bangers, cursive';
      ctx.textAlign = 'center';
      ctx.strokeStyle = '#1a2a1f';
      ctx.lineWidth = 4;
      ctx.strokeText(t.text, t.x, t.y);
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, t.x, t.y);
      ctx.restore();
    }
  }
}
