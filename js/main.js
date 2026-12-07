import { SpriteBank } from './sprites.js';
import { AudioBus } from './audio.js';
import { UI } from './ui.js';
import { Game } from './game.js';
import { loadRecord, loadSoundEnabled, saveSoundEnabled } from './storage.js';

async function boot() {
  const ui = new UI();
  const audio = new AudioBus();
  const sprites = new SpriteBank();
  const canvas = document.getElementById('game-canvas');

  ui.setProgress(0.05, 'Préparation…');
  await sprites.load((p, text) => ui.setProgress(p, text));

  audio.setEnabled(loadSoundEnabled());
  ui.setSoundLabel(audio.enabled);
  ui.refreshMenuRecord(loadRecord().bestScore);

  const game = new Game({ canvas, sprites, audio, ui });
  game.resize();

  // Ambient Brodiro fly-by on the menu FX layer (not the game canvas)
  const menuFx = document.getElementById('menu-fx');
  const menuCanvas = document.createElement('canvas');
  menuCanvas.className = 'menu-ambient-canvas';
  menuCanvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;';
  menuFx?.appendChild(menuCanvas);
  const mctx = menuCanvas.getContext('2d');
  let menuDuck = null;
  let menuDuckCd = 2;

  function resizeMenuCanvas() {
    const w = menuFx?.clientWidth || window.innerWidth;
    const h = menuFx?.clientHeight || window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    menuCanvas.width = Math.floor(w * dpr);
    menuCanvas.height = Math.floor(h * dpr);
    mctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    menuCanvas._w = w;
    menuCanvas._h = h;
  }
  resizeMenuCanvas();
  window.addEventListener('resize', resizeMenuCanvas);

  function spawnMenuDuck() {
    const w = menuCanvas._w || 800;
    const h = menuCanvas._h || 600;
    const fromLeft = Math.random() < 0.5;
    menuDuck = {
      x: fromLeft ? -80 : w + 80,
      y: h * (0.18 + Math.random() * 0.22),
      vx: (fromLeft ? 1 : -1) * (70 + Math.random() * 50),
      phase: Math.random() * 10,
      age: 0,
    };
  }

  function setCanvasVisible(on) {
    canvas.style.opacity = on ? '1' : '0';
    canvas.style.pointerEvents = on ? 'auto' : 'none';
  }

  function menuLoop(ts) {
    if (game.state === 'menu') {
      setCanvasVisible(false);
      const w = menuCanvas._w || 800;
      const h = menuCanvas._h || 600;
      mctx.clearRect(0, 0, w, h);
      menuDuckCd -= 0.016;
      if (!menuDuck && menuDuckCd <= 0) {
        spawnMenuDuck();
        menuDuckCd = 6 + Math.random() * 8;
      }
      if (menuDuck) {
        menuDuck.x += menuDuck.vx * 0.016;
        menuDuck.phase += 0.18;
        menuDuck.age += 0.016;
        const frameKeys = [
          'fly/brodiro_fly_01',
          'fly/brodiro_fly_02',
          'fly/brodiro_fly_03',
          'fly/brodiro_fly_04',
        ];
        const fi = Math.floor(menuDuck.age * 11) % 4;
        const img = sprites.get(frameKeys[fi]) || sprites.get('brodiro_fly');
        if (img) {
          mctx.save();
          mctx.translate(menuDuck.x, menuDuck.y + Math.sin(menuDuck.phase) * 4);
          mctx.scale(menuDuck.vx >= 0 ? 1 : -1, 1);
          const mh = 70;
          const aspect = img.naturalWidth / Math.max(1, img.naturalHeight);
          const mw = mh * aspect;
          mctx.globalAlpha = 0.92;
          mctx.drawImage(img, -mw / 2, -mh / 2, mw, mh);
          mctx.restore();
        }
        if (menuDuck.x < -120 || menuDuck.x > w + 120) menuDuck = null;
      }
    } else if (game.state === 'playing' || game.state === 'paused') {
      setCanvasVisible(true);
      mctx.clearRect(0, 0, menuCanvas._w || 1, menuCanvas._h || 1);
    } else {
      setCanvasVisible(false);
      mctx.clearRect(0, 0, menuCanvas._w || 1, menuCanvas._h || 1);
    }
    requestAnimationFrame(menuLoop);
  }

  game.state = 'menu';
  setCanvasVisible(false);
  requestAnimationFrame(menuLoop);
  ui.showScreen('menu');
  ui.hideLoader();

  document.addEventListener(
    'touchmove',
    (e) => {
      if (game.state === 'playing') e.preventDefault();
    },
    { passive: false }
  );
  document.addEventListener('gesturestart', (e) => e.preventDefault());

  const clickSound = async () => {
    await audio.unlock();
    audio.ui();
  };

  document.getElementById('btn-play').addEventListener('click', async () => {
    await clickSound();
    setCanvasVisible(true);
    game.start();
  });

  document.getElementById('btn-leaderboard').addEventListener('click', async () => {
    await clickSound();
    ui.refreshLeaderboard();
    ui.showScreen('leaderboard');
  });
  document.getElementById('btn-howto').addEventListener('click', async () => {
    await clickSound();
    ui.showScreen('howto');
  });
  document.getElementById('btn-settings').addEventListener('click', async () => {
    await clickSound();
    ui.showScreen('settings');
  });
  document.getElementById('btn-lb-back').addEventListener('click', async () => {
    await clickSound();
    ui.showScreen('menu');
  });
  document.getElementById('btn-howto-back').addEventListener('click', async () => {
    await clickSound();
    ui.showScreen('menu');
  });
  document.getElementById('btn-settings-back').addEventListener('click', async () => {
    await clickSound();
    ui.showScreen('menu');
  });

  document.getElementById('btn-pause').addEventListener('click', () => game.pause());
  document.getElementById('btn-resume').addEventListener('click', async () => {
    await clickSound();
    game.resume();
  });
  document.getElementById('btn-quit').addEventListener('click', async () => {
    await clickSound();
    game.quitToMenu();
  });
  document.getElementById('btn-replay').addEventListener('click', async () => {
    await clickSound();
    setCanvasVisible(true);
    game.start();
  });
  document.getElementById('btn-menu').addEventListener('click', async () => {
    await clickSound();
    game.quitToMenu();
  });
  document.getElementById('btn-share').addEventListener('click', async () => {
    await clickSound();
    ui.shareScore();
  });

  async function toggleSound() {
    await audio.unlock();
    audio.setEnabled(!audio.enabled);
    saveSoundEnabled(audio.enabled);
    ui.setSoundLabel(audio.enabled);
    audio.ui();
  }
  document.getElementById('btn-sound').addEventListener('click', toggleSound);
  document.getElementById('btn-sound-hud').addEventListener('click', toggleSound);

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
      if (game.state === 'playing') game.pause();
      else if (game.state === 'paused') game.resume();
    }
  });

  window.ChasseBrodiro = {
    game,
    getLeaderboardPayload: () => ui.lastPayload,
    version: '1.1.0-5LE',
  };
}

boot().catch((err) => {
  console.error(err);
  const t = document.getElementById('loader-text');
  if (t) t.textContent = 'Erreur de chargement — recharge la page.';
});
