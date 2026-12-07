import { GAME_DURATION } from './config.js';
import { loadRecord } from './storage.js';

export class UI {
  constructor() {
    this.els = {
      menu: document.getElementById('screen-menu'),
      pause: document.getElementById('screen-pause'),
      end: document.getElementById('screen-end'),
      leaderboard: document.getElementById('screen-leaderboard'),
      howto: document.getElementById('screen-howto'),
      settings: document.getElementById('screen-settings'),
      hud: document.getElementById('hud'),
      score: document.getElementById('hud-score'),
      time: document.getElementById('hud-time'),
      timeBar: document.getElementById('hud-time-bar'),
      record: document.getElementById('hud-record'),
      level: document.getElementById('hud-level'),
      combo: document.getElementById('hud-combo'),
      mult: document.getElementById('hud-mult'),
      endLevel: document.getElementById('end-level'),
      countdown: document.getElementById('countdown-fx'),
      event: document.getElementById('event-banner'),
      toast: document.getElementById('toast-msg'),
      menuRecord: document.getElementById('menu-record'),
      endTitle: document.getElementById('end-title'),
      endScore: document.getElementById('end-score'),
      endHits: document.getElementById('end-hits'),
      endAccuracy: document.getElementById('end-accuracy'),
      endCombo: document.getElementById('end-combo'),
      endRecord: document.getElementById('end-record'),
      endNewRecord: document.getElementById('end-new-record'),
      shareFeedback: document.getElementById('share-feedback'),
      loader: document.getElementById('loader'),
      loaderFill: document.getElementById('loader-fill'),
      loaderText: document.getElementById('loader-text'),
      soundBtn: document.getElementById('btn-sound'),
      soundHud: document.getElementById('btn-sound-hud'),
      soundLabel: document.getElementById('sound-label'),
      lbBest: document.getElementById('lb-best'),
      lbCombo: document.getElementById('lb-combo'),
      lbGames: document.getElementById('lb-games'),
      menuFx: document.getElementById('menu-fx'),
    };
    this._toastTimer = 0;
    this._shareText = '';
    this.lastPayload = null;
  }

  setProgress(p, text) {
    this.els.loaderFill.style.width = `${Math.round(p * 100)}%`;
    if (text) this.els.loaderText.textContent = text;
  }

  hideLoader() {
    this.els.loader.classList.add('hidden');
  }

  showHud(on) {
    this.els.hud.classList.toggle('hidden', !on);
  }

  showScreen(name) {
    const map = {
      menu: this.els.menu,
      pause: this.els.pause,
      end: this.els.end,
      leaderboard: this.els.leaderboard,
      howto: this.els.howto,
      settings: this.els.settings,
    };
    for (const [key, el] of Object.entries(map)) {
      if (!el) continue;
      el.classList.toggle('hidden', name !== key);
    }
  }

  refreshMenuRecord(score) {
    if (this.els.menuRecord) this.els.menuRecord.textContent = String(score);
  }

  refreshLeaderboard() {
    const r = loadRecord();
    if (this.els.lbBest) this.els.lbBest.textContent = String(r.bestScore);
    if (this.els.lbCombo) this.els.lbCombo.textContent = String(r.bestCombo);
    if (this.els.lbGames) this.els.lbGames.textContent = String(r.gamesPlayed || 0);
  }

  setSoundLabel(on) {
    const label = on ? 'Son : ON' : 'Son : OFF';
    if (this.els.soundLabel) this.els.soundLabel.textContent = label;
    if (this.els.soundBtn) this.els.soundBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
    if (this.els.soundHud) {
      this.els.soundHud.textContent = on ? '🔊' : '🔇';
      this.els.soundHud.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
  }

  updateHud({ score, time, combo, mult, record, level, timeRatio }) {
    this.els.score.textContent = String(score);
    this.els.time.textContent = String(time);
    this.els.record.textContent = String(record);
    if (this.els.level) this.els.level.textContent = String(level ?? 1);
    this.els.combo.textContent = `Combo ${combo}`;
    this.els.mult.textContent = `x${mult}`;
    const row = this.els.combo?.parentElement;
    row?.classList.toggle('hot', mult >= 2);
    if (this.els.timeBar) {
      const r = timeRatio != null ? timeRatio : time / GAME_DURATION;
      this.els.timeBar.style.transform = `scaleX(${Math.max(0, Math.min(1, r))})`;
    }
    this.els.time.style.color = time <= 5 ? '#8a1010' : '';
  }

  showCountdown(n) {
    const el = this.els.countdown;
    el.textContent = String(n);
    el.classList.remove('hidden');
    clearTimeout(this._cdTimer);
    this._cdTimer = setTimeout(() => el.classList.add('hidden'), 700);
  }

  showEvent(text) {
    this.els.event.textContent = text;
    this.els.event.classList.remove('hidden');
  }

  hideEvent() {
    this.els.event.classList.add('hidden');
  }

  toast(text, ms = 2000) {
    const el = this.els.toast;
    el.textContent = text;
    el.classList.remove('hidden');
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => el.classList.add('hidden'), ms);
  }

  showEnd(data) {
    this.els.endTitle.textContent = data.title;
    this.els.endScore.textContent = String(data.score);
    this.els.endHits.textContent = String(data.hits);
    this.els.endAccuracy.textContent = `${data.accuracy}%`;
    this.els.endCombo.textContent = String(data.bestCombo);
    this.els.endRecord.textContent = String(data.record);
    if (this.els.endLevel) this.els.endLevel.textContent = String(data.level ?? 1);
    this.els.endNewRecord?.classList.toggle('hidden', !data.newRecord);
    this._shareText = data.shareText;
    this.lastPayload = data.payload;
    this.els.shareFeedback.classList.add('hidden');
    this.showScreen('end');
  }

  async shareScore() {
    const text = this._shareText || '';
    try {
      if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(text);
      else {
        const ta = document.createElement('textarea');
        ta.value = text;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
      }
      this.els.shareFeedback.classList.remove('hidden');
      setTimeout(() => this.els.shareFeedback.classList.add('hidden'), 2500);
    } catch {
      this.els.shareFeedback.textContent = text;
      this.els.shareFeedback.classList.remove('hidden');
    }
  }
}
