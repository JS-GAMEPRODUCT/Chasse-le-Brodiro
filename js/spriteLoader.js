/**
 * Preloads static Brodiro sprites + animation frames before gameplay.
 */
import { ANIM_KEYS } from './animation.js';

export const SPRITE_KEYS = [
  'brodiro_idle',
  'brodiro_hit',
  'brodiro_fly',
  'brodiro_swim',
  'brodiro_run',
  'brodiro_taunt',
  'brodiro_turbo',
  'brodiro_ninja',
  'brodiro_gold',
  'brodiro_tank',
  'brodiro_airlines',
  'brodiro_fake',
  'brodiro_boss',
];

const STATIC_BASE = 'assets/sprites/play/';
const ANIM_BASE = 'assets/sprites/animations/';
/** Bump when sprites are re-exported so browsers drop stale PNG cache */
export const SPRITE_CACHE_VER = '20251207m';

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load ${src}`));
    img.src = src;
  });
}

async function warmDecode(img) {
  try {
    if (typeof img.decode === 'function') await img.decode();
  } catch {
    /* ignore */
  }
  return img;
}

export class SpriteLoader {
  constructor() {
    /** @type {Record<string, HTMLImageElement>} */
    this.images = Object.create(null);
    this.ready = false;
    this.progress = 0;
  }

  /**
   * @param {(p:number, label:string)=>void} [onProgress]
   */
  async loadAll(onProgress) {
    const staticTasks = SPRITE_KEYS.map((key) => ({
      key,
      src: `${STATIC_BASE}${key}.png?v=${SPRITE_CACHE_VER}`,
    }));
    const animTasks = ANIM_KEYS.map((key) => ({
      key,
      src: `${ANIM_BASE}${key}.png?v=${SPRITE_CACHE_VER}`,
    }));
    const all = [...staticTasks, ...animTasks];
    const total = all.length;
    let done = 0;
    onProgress?.(0, 'Préchargement des sprites…');

    await Promise.all(
      all.map(async ({ key, src }) => {
        const img = await loadImage(src);
        await warmDecode(img);
        this.images[key] = img;
        done += 1;
        this.progress = done / total;
        onProgress?.(this.progress, `Sprite ${done}/${total}`);
      })
    );

    this.ready = true;
    onProgress?.(1, 'Sprites prêts');
    return this.images;
  }

  get(key) {
    return this.images[key] || null;
  }

  /** Static fallback sprite for a duck entity (specials keep their look when dying). */
  pickForDuck(type, motion, dying = false) {
    switch (type) {
      case 'turbo':
        return this.get('brodiro_turbo');
      case 'ninja':
        return this.get('brodiro_ninja');
      case 'gold':
        return this.get('brodiro_gold');
      case 'tank':
        return this.get('brodiro_tank');
      case 'airlines':
        return this.get('brodiro_airlines');
      case 'fake':
        return this.get('brodiro_fake');
      case 'giant':
        return this.get('brodiro_boss');
      default:
        break;
    }
    if (dying) return this.get('brodiro_hit');
    if (motion === 'fly' || motion === 'drop') return this.get('brodiro_fly');
    if (motion === 'swim') return this.get('brodiro_swim');
    if (motion === 'run' || motion === 'hop') return this.get('brodiro_run');
    if (motion === 'pop') return this.get('brodiro_taunt');
    return this.get('brodiro_idle');
  }
}
