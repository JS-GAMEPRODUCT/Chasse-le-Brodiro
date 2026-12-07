/**
 * Reusable sprite animation clips driven by deltaTime.
 */

export const ANIM = {
  fly: {
    keys: ['fly/brodiro_fly_01', 'fly/brodiro_fly_02', 'fly/brodiro_fly_03', 'fly/brodiro_fly_04'],
    fps: 11,
    loop: true,
  },
  run: {
    keys: ['run/brodiro_run_01', 'run/brodiro_run_02', 'run/brodiro_run_03', 'run/brodiro_run_04'],
    fps: 10,
    loop: true,
  },
  hit: {
    keys: ['hit/brodiro_hit_01', 'hit/brodiro_hit_02', 'hit/brodiro_hit_03', 'hit/brodiro_hit_04'],
    fps: 9, // ~4 frames / 9fps ≈ 444ms
    loop: false,
  },
};

export const ANIM_KEYS = [
  ...ANIM.fly.keys,
  ...ANIM.run.keys,
  ...ANIM.hit.keys,
];

export class SpriteAnimator {
  constructor() {
    this.clip = null;
    this.time = 0;
    this.frame = 0;
    this.finished = false;
    this.playing = false;
  }

  play(name, { restart = true } = {}) {
    const clip = ANIM[name];
    if (!clip) return;
    if (!restart && this.clip === clip && this.playing && !this.finished) return;
    this.clip = clip;
    this.time = 0;
    this.frame = 0;
    this.finished = false;
    this.playing = true;
  }

  stop() {
    this.playing = false;
    this.clip = null;
    this.finished = false;
    this.frame = 0;
    this.time = 0;
  }

  update(dt) {
    if (!this.playing || !this.clip || this.finished) return;
    this.time += dt;
    const frameDur = 1 / this.clip.fps;
    while (this.time >= frameDur) {
      this.time -= frameDur;
      this.frame += 1;
      if (this.frame >= this.clip.keys.length) {
        if (this.clip.loop) {
          this.frame = 0;
        } else {
          this.frame = this.clip.keys.length - 1;
          this.finished = true;
          this.playing = false;
          break;
        }
      }
    }
  }

  currentKey() {
    if (!this.clip) return null;
    return this.clip.keys[Math.min(this.frame, this.clip.keys.length - 1)];
  }

  /** 0..1 progress for one-shot clips */
  progress() {
    if (!this.clip || this.clip.loop) return 0;
    return (this.frame + (this.finished ? 1 : this.time * this.clip.fps)) / this.clip.keys.length;
  }
}

/** Which clip a classic Brodiro should play for a motion */
export function clipForMotion(motion) {
  if (motion === 'fly' || motion === 'drop') return 'fly';
  if (motion === 'run' || motion === 'hop' || motion === 'side') return 'run';
  if (motion === 'pop') return 'run';
  return null; // swim/idle/etc. → static sprite
}
