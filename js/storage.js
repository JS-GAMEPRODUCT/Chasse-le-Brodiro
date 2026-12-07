import { STORAGE_KEY, STORAGE_SOUND_KEY } from './config.js';

/** Local records — structure ready for future community leaderboard sync */
export function loadRecord() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { bestScore: 0, bestCombo: 0, gamesPlayed: 0 };
    const data = JSON.parse(raw);
    return {
      bestScore: Number(data.bestScore) || 0,
      bestCombo: Number(data.bestCombo) || 0,
      gamesPlayed: Number(data.gamesPlayed) || 0,
    };
  } catch {
    return { bestScore: 0, bestCombo: 0, gamesPlayed: 0 };
  }
}

export function saveRecord(partial) {
  const current = loadRecord();
  const next = {
    bestScore: Math.max(current.bestScore, partial.bestScore ?? 0),
    bestCombo: Math.max(current.bestCombo, partial.bestCombo ?? 0),
    gamesPlayed: (current.gamesPlayed || 0) + (partial.incGames ? 1 : 0),
    updatedAt: Date.now(),
  };
  if (partial.bestScore != null) next.bestScore = Math.max(current.bestScore, partial.bestScore);
  if (partial.bestCombo != null) next.bestCombo = Math.max(current.bestCombo, partial.bestCombo);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  return next;
}

export function loadSoundEnabled() {
  const v = localStorage.getItem(STORAGE_SOUND_KEY);
  if (v === null) return true;
  return v !== '0';
}

export function saveSoundEnabled(on) {
  localStorage.setItem(STORAGE_SOUND_KEY, on ? '1' : '0');
}

/** Payload shape for a future POST /leaderboard */
export function buildLeaderboardPayload(stats) {
  return {
    alliance: '5LE',
    server: '2204',
    game: 'chasse-le-brodiro',
    score: stats.score,
    hits: stats.hits,
    accuracy: stats.accuracy,
    bestCombo: stats.bestCombo,
    title: stats.title,
    ts: Date.now(),
  };
}
