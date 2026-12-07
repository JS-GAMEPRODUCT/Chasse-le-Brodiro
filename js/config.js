/** @typedef {'classic'|'turbo'|'ninja'|'gold'|'tank'|'fake'|'airlines'|'giant'} DuckType */

export const GAME_DURATION = 60;
export const TIME_MAX = 90;
export const MISS_TIME_PENALTY = 2;
export const FAKE_TIME_PENALTY = 4;
export const STORAGE_KEY = 'chasse_brodiro_5le_v1';
export const STORAGE_SOUND_KEY = 'chasse_brodiro_sound';

/** Hits needed to reach each next level */
export const HITS_PER_LEVEL = 6;

/** Separate shootable time-bonus pickups */
export const TIME_BONUS_SPAWN_EVERY = 7.5;
export const TIME_BONUS_VALUES = [3, 4, 5, 6, 8];
export const TIME_BONUS_LIFETIME = 5.5;
export const TIME_BONUS_MAX_ALIVE = 2;

/** Ready for future community leaderboard API */
export const LEADERBOARD_API = null;

export const TITLES = [
  { min: 0, title: 'Nourrisseur de canards' },
  { min: 1000, title: 'Chasseur du dimanche' },
  { min: 2500, title: 'Ennemi de Brodiro' },
  { min: 5000, title: 'Terreur de la mare' },
  { min: 7500, title: 'Cauchemar de Brodiro' },
  { min: 10000, title: 'Brodiro Slayer' },
  { min: 15000, title: 'Extinction des Brodiro' },
  { min: 25000, title: 'Dieu suprême de la mare' },
];

export const COMBO_TIERS = [
  { hits: 0, mult: 1 },
  { hits: 5, mult: 1.5 },
  { hits: 10, mult: 2 },
  { hits: 15, mult: 3 },
  { hits: 25, mult: 4 },
  { hits: 40, mult: 5 },
];

export const FUNNY_MESSAGES = [
  'COIN COIN !',
  'Même pas touché !',
  'Brodiro a activé son bouclier !',
  'Brodiro demande des renforts !',
  'Brodiro est parti au Capitole !',
  'Brodiro Airlines vous souhaite un agréable vol.',
  'Alerte générale sur le serveur 2204 !',
  'Brodiro a été envoyé à l\'hôpital !',
  'Brodiro a esquivé ton attaque !',
  'La 5LE contrôle désormais la mare !',
  'Brodiro envisage un transfert de serveur.',
];

/** @type {Record<DuckType, object>} */
export const VARIANTS = {
  classic: {
    points: 100,
    speed: 1,
    hp: 1,
    lifetime: 5.5,
    weight: 40,
    label: 'Brodiro',
  },
  turbo: {
    points: 250,
    speed: 2.35,
    hp: 1,
    lifetime: 3.8,
    weight: 14,
    label: 'Turbo',
    trail: true,
  },
  ninja: {
    points: 300,
    speed: 1.35,
    hp: 1,
    lifetime: 5.2,
    weight: 10,
    label: 'Ninja',
    canHide: true,
  },
  gold: {
    points: 1000,
    speed: 1.8,
    hp: 1,
    lifetime: 2.4,
    weight: 3,
    label: 'Gold',
    sparkle: true,
  },
  tank: {
    points: 500,
    speed: 0.72,
    hp: 3,
    lifetime: 7,
    weight: 8,
    label: 'Tank',
  },
  fake: {
    points: -300,
    speed: 1.05,
    hp: 1,
    lifetime: 5,
    weight: 10,
    label: 'FAUX !',
    isFake: true,
  },
  airlines: {
    points: 750,
    speed: 1.55,
    hp: 1,
    lifetime: 6,
    weight: 5,
    label: 'Airlines',
    isPlane: true,
  },
  giant: {
    points: 2000,
    speed: 0.55,
    hp: 8,
    lifetime: 8,
    weight: 0,
    label: 'GÉANT',
    isGiant: true,
  },
};

/** Difficulty phases: [startSec, endSec) */
export const PHASES = [
  { start: 0, end: 10, spawnEvery: 1.35, maxAlive: 3, speedScale: 0.9, chaos: 0, types: ['classic'] },
  { start: 10, end: 20, spawnEvery: 1.05, maxAlive: 4, speedScale: 1.1, chaos: 0.15, types: ['classic', 'turbo', 'fake'] },
  { start: 20, end: 30, spawnEvery: 0.9, maxAlive: 5, speedScale: 1.2, chaos: 0.25, types: ['classic', 'turbo', 'ninja', 'fake', 'tank'] },
  { start: 30, end: 40, spawnEvery: 0.72, maxAlive: 6, speedScale: 1.3, chaos: 0.35, types: ['classic', 'turbo', 'ninja', 'fake', 'tank', 'airlines', 'gold'] },
  { start: 40, end: 50, spawnEvery: 0.58, maxAlive: 7, speedScale: 1.45, chaos: 0.55, types: ['classic', 'turbo', 'ninja', 'fake', 'tank', 'airlines', 'gold'] },
  { start: 50, end: 60, spawnEvery: 0.45, maxAlive: 9, speedScale: 1.6, chaos: 0.75, types: ['classic', 'turbo', 'ninja', 'fake', 'tank', 'airlines', 'gold'] },
];

export const EVENT_TYPES = ['invasion', 'airlines', 'giant', 'shield'];

export function getTitle(score) {
  let title = TITLES[0].title;
  for (const t of TITLES) {
    if (score >= t.min) title = t.title;
  }
  return title;
}

export function getMultiplier(combo) {
  let mult = 1;
  for (const t of COMBO_TIERS) {
    if (combo >= t.hits) mult = t.mult;
  }
  return mult;
}

export function getPhase(elapsed) {
  for (const p of PHASES) {
    if (elapsed >= p.start && elapsed < p.end) return p;
  }
  return PHASES[PHASES.length - 1];
}

export function getLevel(hits) {
  return Math.max(1, 1 + Math.floor(Math.max(0, hits) / HITS_PER_LEVEL));
}

/** Merge time-based phase with level scaling (more spawns, faster, more chaos). */
export function getDifficulty(elapsed, level) {
  const phase = getPhase(Math.min(elapsed, 59.9));
  const lvl = Math.max(1, level || 1);
  const spawnMul = Math.max(0.28, 1 - (lvl - 1) * 0.07);
  const maxBonus = Math.min(10, Math.floor((lvl - 1) * 0.85));
  return {
    ...phase,
    level: lvl,
    spawnEvery: Math.max(0.22, phase.spawnEvery * spawnMul),
    maxAlive: phase.maxAlive + maxBonus,
    speedScale: phase.speedScale * (1 + (lvl - 1) * 0.04),
    chaos: Math.min(1, phase.chaos + (lvl - 1) * 0.04),
  };
}

export function pickWeightedType(allowed) {
  let total = 0;
  const pool = allowed.map((t) => {
    const w = VARIANTS[t].weight || 1;
    total += w;
    return { t, w };
  });
  let r = Math.random() * total;
  for (const item of pool) {
    r -= item.w;
    if (r <= 0) return item.t;
  }
  return pool[0].t;
}
