/**
 * Brodiro rendering — static cutouts + animation frames.
 */
import { SpriteLoader } from './spriteLoader.js';

export class SpriteBank {
  constructor() {
    this.loader = new SpriteLoader();
    this.ready = false;
    this.usingProcedural = false;
    this.head = null;
  }

  async load(onProgress) {
    await this.loader.loadAll((p, text) => {
      onProgress?.(p * 0.95, text);
    });
    this.ready = true;
    this.usingProcedural = false;
    onProgress?.(1, 'Prêt !');
    return this;
  }

  get(key) {
    return this.loader.get(key);
  }

  /**
   * Draw a full Brodiro sprite centered at origin.
   * Anchor is image center (animation frames are centroid-aligned).
   */
  drawSprite(ctx, img, opts = {}) {
    if (!img) return;
    const {
      scale = 1,
      facing = 1,
      hitFlash = 0,
      shield = false,
      hideAlpha = 1,
      bob = 0,
      maxHeight = 90,
      rotation = 0,
    } = opts;

    const aspect = img.naturalWidth / Math.max(1, img.naturalHeight);
    const h = maxHeight * scale;
    const w = h * aspect;

    ctx.save();
    ctx.globalAlpha *= hideAlpha;
    ctx.translate(0, bob);
    ctx.rotate(rotation);
    ctx.scale(facing, 1);

    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.beginPath();
    ctx.ellipse(0, h * 0.42, w * 0.28, h * 0.06, 0, 0, Math.PI * 2);
    ctx.fill();

    if (hitFlash > 0) {
      ctx.filter = `brightness(${1 + hitFlash * 1.4})`;
    }

    ctx.drawImage(img, -w / 2, -h / 2, w, h);
    ctx.filter = 'none';

    if (shield) {
      ctx.strokeStyle = 'rgba(80, 200, 255, 0.9)';
      ctx.fillStyle = 'rgba(80, 200, 255, 0.16)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(0, 0, w * 0.52, h * 0.52, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();
  }

  drawDuck(ctx, opts = {}) {
    const {
      scale = 1,
      facing = 1,
      type = 'classic',
      motion = 'run',
      dying = false,
      hitFlash = 0,
      shield = false,
      hideAlpha = 1,
      bob = 0,
      wingPhase = 0,
      frameKey = null,
      rotation = 0,
    } = opts;

    let img = frameKey ? this.loader.get(frameKey) : null;
    if (!img) img = this.loader.pickForDuck(type, motion, dying);

    if (img) {
      const maxHeight = type === 'giant' ? 140 : type === 'airlines' ? 100 : 88;
      this.drawSprite(ctx, img, {
        scale,
        facing,
        hitFlash,
        shield,
        hideAlpha,
        bob,
        maxHeight,
        rotation,
      });
      return;
    }

    ctx.save();
    ctx.scale(facing * scale, scale);
    ctx.fillStyle = '#8b4e2a';
    ctx.beginPath();
    ctx.ellipse(0, 0, 30, 22, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    void wingPhase;
  }

  drawPlane(ctx, opts = {}) {
    const img = this.loader.get('brodiro_airlines');
    if (img) {
      this.drawSprite(ctx, img, {
        scale: opts.scale || 1,
        facing: opts.facing || 1,
        hitFlash: opts.hitFlash || 0,
        shield: opts.shield || false,
        hideAlpha: opts.hideAlpha || 1,
        bob: opts.bob || 0,
        maxHeight: 100,
        rotation: opts.rotation || 0,
      });
      return;
    }
    this.drawDuck(ctx, { ...opts, type: 'airlines' });
  }

  hitRadius(type, scale) {
    if (type === 'airlines') return 58 * scale;
    if (type === 'giant') return 72 * scale;
    return 42 * scale;
  }
}
