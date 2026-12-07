/** Parallax countryside + optional painted décor assets */

export class Background {
  constructor() {
    this.clouds = [];
    this.reeds = [];
    this.lilypads = [];
    this.birds = [];
    this.w = 1280;
    this.h = 720;
    this.imgPc = null;
    this.imgMobile = null;
    this._loadDecorArt();
    this._initDecor();
  }

  _loadDecorArt() {
    const load = (src) => {
      const img = new Image();
      img.decoding = 'async';
      img.src = src;
      return img;
    };
    this.imgPc = load('assets/sprites/decor_pc.png');
    this.imgMobile = load('assets/sprites/decor_mobile.png');
  }

  _activeDecor() {
    const portrait = this.h > this.w;
    const img = portrait ? this.imgMobile : this.imgPc;
    if (img && img.complete && img.naturalWidth > 0) return img;
    return null;
  }

  _drawCover(ctx, img, w, h) {
    const iw = img.naturalWidth;
    const ih = img.naturalHeight;
    const scale = Math.max(w / iw, h / ih);
    const dw = iw * scale;
    const dh = ih * scale;
    const dx = (w - dw) / 2;
    const dy = portraitBias(h, dh, h > w);
    ctx.drawImage(img, dx, dy, dw, dh);
  }

  resize(w, h) {
    this.w = w;
    this.h = h;
    this._initDecor();
  }

  _initDecor() {
    const w = this.w;
    const h = this.h;
    this.clouds = Array.from({ length: 6 }, (_, i) => ({
      x: (i / 6) * w + Math.random() * 80,
      y: 40 + Math.random() * h * 0.22,
      s: 0.6 + Math.random() * 0.8,
      speed: 8 + Math.random() * 18,
    }));
    this.reeds = Array.from({ length: 18 }, (_, i) => ({
      x: w * 0.18 + (i / 18) * w * 0.55,
      h: 40 + Math.random() * 50,
      phase: Math.random() * Math.PI * 2,
    }));
    this.lilypads = Array.from({ length: 7 }, () => ({
      x: w * 0.25 + Math.random() * w * 0.45,
      y: h * 0.68 + Math.random() * h * 0.08,
      r: 12 + Math.random() * 16,
      phase: Math.random() * Math.PI * 2,
    }));
  }

  update(dt) {
    for (const c of this.clouds) {
      c.x += c.speed * dt;
      if (c.x > this.w + 120) c.x = -120;
    }
  }

  draw(ctx, time) {
    const w = this.w;
    const h = this.h;
    const groundY = h * 0.58;
    const pondY = h * 0.66;

    const art = this._activeDecor();
    if (art) {
      this._drawCover(ctx, art, w, h);
      // Soft vignette only — keep duck readability
      const vig = ctx.createRadialGradient(w / 2, h / 2, h * 0.35, w / 2, h / 2, h * 0.9);
      vig.addColorStop(0, 'rgba(0,0,0,0)');
      vig.addColorStop(1, 'rgba(0,20,8,0.22)');
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, w, h);
      return;
    }

    // Sky (procedural fallback)
    const sky = ctx.createLinearGradient(0, 0, 0, groundY);
    sky.addColorStop(0, '#4eb4f0');
    sky.addColorStop(0.55, '#9ad4f8');
    sky.addColorStop(1, '#d2eefc');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Sun
    ctx.fillStyle = 'rgba(255, 230, 120, 0.9)';
    ctx.beginPath();
    ctx.arc(w * 0.85, h * 0.12, 36, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 240, 160, 0.25)';
    ctx.beginPath();
    ctx.arc(w * 0.85, h * 0.12, 70, 0, Math.PI * 2);
    ctx.fill();

    // Clouds (far)
    for (const c of this.clouds) this._cloud(ctx, c.x, c.y, c.s);

    // Far hills
    this._hills(ctx, groundY - h * 0.08, '#6bbb5a', 0.35, time * 0);
    this._hills(ctx, groundY - h * 0.02, '#4fa344', 0.55, 40);

    // Trees far
    this._tree(ctx, w * 0.08, groundY + 10, 1.1);
    this._tree(ctx, w * 0.18, groundY + 6, 0.85);
    this._tree(ctx, w * 0.88, groundY + 8, 1);
    this._tree(ctx, w * 0.96, groundY + 4, 0.7);

    // Grass field
    const grass = ctx.createLinearGradient(0, groundY, 0, h);
    grass.addColorStop(0, '#58b34a');
    grass.addColorStop(0.35, '#3d9a40');
    grass.addColorStop(1, '#2d7a32');
    ctx.fillStyle = grass;
    ctx.fillRect(0, groundY, w, h - groundY);

    // Pond
    ctx.fillStyle = '#2a86b8';
    ctx.beginPath();
    ctx.ellipse(w * 0.5, pondY + h * 0.12, w * 0.42, h * 0.16, 0, 0, Math.PI * 2);
    ctx.fill();
    const water = ctx.createLinearGradient(0, pondY, 0, h);
    water.addColorStop(0, 'rgba(120, 210, 240, 0.55)');
    water.addColorStop(1, 'rgba(30, 100, 150, 0.4)');
    ctx.fillStyle = water;
    ctx.beginPath();
    ctx.ellipse(w * 0.5, pondY + h * 0.12, w * 0.4, h * 0.145, 0, 0, Math.PI * 2);
    ctx.fill();

    // Water shimmer
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 5; i++) {
      const yy = pondY + 30 + i * 18;
      ctx.beginPath();
      ctx.moveTo(w * 0.22, yy);
      for (let x = w * 0.22; x < w * 0.78; x += 20) {
        ctx.lineTo(x, yy + Math.sin(time * 2 + x * 0.04 + i) * 3);
      }
      ctx.stroke();
    }

    // Lilypads
    for (const lp of this.lilypads) {
      const bob = Math.sin(time * 1.5 + lp.phase) * 2;
      ctx.fillStyle = '#2f8f3a';
      ctx.beginPath();
      ctx.arc(lp.x, lp.y + bob, lp.r, 0.2, Math.PI * 2 - 0.2);
      ctx.lineTo(lp.x, lp.y + bob);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(lp.x + lp.r * 0.2, lp.y + bob - 4, 3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Reeds
    for (const r of this.reeds) {
      const sway = Math.sin(time * 2 + r.phase) * 6;
      ctx.strokeStyle = '#2d6b28';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(r.x, pondY + 20);
      ctx.quadraticCurveTo(r.x + sway, pondY - r.h * 0.4, r.x + sway * 1.2, pondY - r.h);
      ctx.stroke();
      ctx.fillStyle = '#c4a020';
      ctx.beginPath();
      ctx.ellipse(r.x + sway * 1.2, pondY - r.h, 4, 10, sway * 0.05, 0, Math.PI * 2);
      ctx.fill();
    }

    // Bushes (mid-ground cover for ducks)
    this._bush(ctx, w * 0.12, groundY + h * 0.08, 1.2);
    this._bush(ctx, w * 0.3, groundY + h * 0.1, 1);
    this._bush(ctx, w * 0.72, groundY + h * 0.09, 1.15);
    this._bush(ctx, w * 0.9, groundY + h * 0.11, 0.95);

    // Sign
    this._sign(ctx, w * 0.78, groundY + h * 0.02);

    // Soft vignette
    const vig = ctx.createRadialGradient(w / 2, h / 2, h * 0.3, w / 2, h / 2, h * 0.85);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(0,30,10,0.18)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);
  }

  /** Foreground bushes drawn after ducks for depth / ninja hide */
  drawForeground(ctx, time) {
    if (this._activeDecor()) return; // painted décor already includes foreground
    const w = this.w;
    const h = this.h;
    const groundY = h * 0.58;
    ctx.save();
    ctx.globalAlpha = 0.92;
    this._bush(ctx, w * 0.05, h * 0.82, 1.4);
    this._bush(ctx, w * 0.95, h * 0.84, 1.35);
    // Animated grass tufts
    ctx.strokeStyle = '#2a7a30';
    ctx.lineWidth = 2;
    for (let i = 0; i < 20; i++) {
      const x = (i / 20) * w;
      const sway = Math.sin(time * 3 + i) * 4;
      ctx.beginPath();
      ctx.moveTo(x, h);
      ctx.quadraticCurveTo(x + sway, h - 20, x + sway * 1.5, h - 36);
      ctx.stroke();
    }
    ctx.restore();
  }

  getCoverZones() {
    const w = this.w;
    const h = this.h;
    const groundY = h * 0.58;
    return [
      { x: w * 0.12, y: groundY + h * 0.05, r: 50 },
      { x: w * 0.3, y: groundY + h * 0.07, r: 45 },
      { x: w * 0.72, y: groundY + h * 0.06, r: 48 },
      { x: w * 0.9, y: groundY + h * 0.08, r: 42 },
      { x: w * 0.5, y: h * 0.72, r: 60 },
    ];
  }

  _cloud(ctx, x, y, s) {
    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    ctx.beginPath();
    ctx.arc(x, y, 22 * s, 0, Math.PI * 2);
    ctx.arc(x + 24 * s, y - 8 * s, 28 * s, 0, Math.PI * 2);
    ctx.arc(x + 48 * s, y + 2 * s, 20 * s, 0, Math.PI * 2);
    ctx.arc(x + 20 * s, y + 10 * s, 18 * s, 0, Math.PI * 2);
    ctx.fill();
  }

  _hills(ctx, baseY, color, amp, seed) {
    const w = this.w;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, this.h);
    ctx.lineTo(0, baseY);
    for (let x = 0; x <= w; x += 40) {
      const y = baseY + Math.sin(x * 0.01 + seed) * 28 * amp + Math.sin(x * 0.023 + seed * 0.5) * 16 * amp;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(w, this.h);
    ctx.closePath();
    ctx.fill();
  }

  _tree(ctx, x, y, s) {
    ctx.fillStyle = '#5a3a22';
    ctx.fillRect(x - 6 * s, y - 40 * s, 12 * s, 45 * s);
    ctx.fillStyle = '#2f7a32';
    ctx.beginPath();
    ctx.arc(x, y - 55 * s, 28 * s, 0, Math.PI * 2);
    ctx.arc(x - 18 * s, y - 40 * s, 20 * s, 0, Math.PI * 2);
    ctx.arc(x + 18 * s, y - 40 * s, 20 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3a9a40';
    ctx.beginPath();
    ctx.arc(x - 4 * s, y - 60 * s, 14 * s, 0, Math.PI * 2);
    ctx.fill();
  }

  _bush(ctx, x, y, s) {
    ctx.fillStyle = '#2d7a36';
    ctx.beginPath();
    ctx.arc(x, y, 28 * s, 0, Math.PI * 2);
    ctx.arc(x - 24 * s, y + 6 * s, 22 * s, 0, Math.PI * 2);
    ctx.arc(x + 24 * s, y + 8 * s, 24 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3d9a48';
    ctx.beginPath();
    ctx.arc(x - 8 * s, y - 10 * s, 16 * s, 0, Math.PI * 2);
    ctx.fill();
  }

  _sign(ctx, x, y) {
    ctx.fillStyle = '#6b4423';
    ctx.fillRect(x - 4, y, 8, 70);
    ctx.fillStyle = '#c4a06a';
    ctx.strokeStyle = '#5a3a1a';
    ctx.lineWidth = 3;
    roundRect(ctx, x - 70, y - 10, 140, 48, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#3a2810';
    ctx.font = 'bold 13px Nunito, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Zone de chasse', x, y + 10);
    ctx.font = '900 16px Nunito, sans-serif';
    ctx.fillStyle = '#c41212';
    ctx.fillText('5LE', x, y + 28);
  }
}

function portraitBias(viewH, drawH, portrait) {
  if (drawH <= viewH) return (viewH - drawH) / 2;
  // Prefer keeping upper third (sky/logo) when cropping
  const overflow = drawH - viewH;
  return portrait ? -overflow * 0.15 : -overflow * 0.35;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
