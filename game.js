/*
 * Comet Dash — an original HTML5 game built for YouTube Playables.
 * Drag (or use arrow keys) to steer your comet, collect stars, dodge asteroids.
 *
 * Playables SDK integration points (search for "ytgame"):
 *   - firstFrameReady()  after the first frame is drawn
 *   - gameReady()        once saved data is loaded and the game is playable
 *   - loadData/saveData  to persist the best score in the cloud
 *   - sendScore()        to report the player's score to YouTube
 *   - onPause/onResume   to freeze the game and audio
 *   - isAudioEnabled / onAudioEnabledChange to respect YouTube's mute state
 */
(() => {
  'use strict';

  // ---------- Playables SDK wrapper (safe to run outside YouTube) ----------
  const YT = window.ytgame && window.ytgame.IN_PLAYABLES_ENV ? window.ytgame : null;
  const SAVE_KEY = 'comet-dash-save';

  const sdk = {
    firstFrameReady() { if (YT) YT.game.firstFrameReady(); },
    gameReady() { if (YT) YT.game.gameReady(); },
    async load() {
      try {
        if (YT) return await YT.game.loadData();
        return localStorage.getItem(SAVE_KEY) || '';
      } catch (e) { return ''; }
    },
    async save(str) {
      try {
        if (YT) await YT.game.saveData(str);
        else localStorage.setItem(SAVE_KEY, str);
      } catch (e) { /* ignore — saving is best effort */ }
    },
    sendScore(value) {
      if (!YT) return;
      try { YT.engagement.sendScore({ value }); } catch (e) { /* ignore */ }
    },
    audioEnabled() { return YT ? YT.system.isAudioEnabled() : true; },
  };

  // ---------- Canvas setup ----------
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  let W = 0, H = 0, U = 1; // U = size unit so the game scales with screen size

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = Math.floor(W * dpr);
    canvas.height = Math.floor(H * dpr);
    canvas.style.width = W + 'px';
    canvas.style.height = H + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    U = Math.min(W, H) / 400;
    if (state.mode !== 'play') { player.x = player.tx = W / 2; player.y = player.ty = H * 0.75; }
  }

  // ---------- Audio (tiny synthesized sound effects, no asset files) ----------
  let audioCtx = null;
  let audioAllowed = sdk.audioEnabled();

  function ensureAudio() {
    if (audioCtx) return;
    try { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { audioCtx = null; }
  }

  function beep(freq, dur, type = 'sine', vol = 0.15, slide = 0) {
    if (!audioCtx || !audioAllowed || state.paused) return;
    const t = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t + dur);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain).connect(audioCtx.destination);
    osc.start(t);
    osc.stop(t + dur);
  }

  // ---------- Game state ----------
  const state = {
    mode: 'loading', // loading | title | play | over
    paused: false,
    score: 0,
    best: 0,
    runTime: 0,
    speed: 1,
    overAt: 0,
    newBest: false,
    clock: 0,
  };
  const player = { x: 0, y: 0, tx: 0, ty: 0, trail: [] };
  let rocks = [], stars = [], particles = [];
  let rockTimer = 0, starTimer = 0, starPoints = 0, combo = 0, comboTimer = 0;
  const bgStars = Array.from({ length: 90 }, () => ({ x: Math.random(), y: Math.random(), z: Math.random() * 0.8 + 0.2 }));

  const rand = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  function startRun() {
    ensureAudio();
    state.mode = 'play';
    state.score = 0;
    state.runTime = 0;
    state.speed = 1;
    state.newBest = false;
    rocks = []; stars = []; particles = [];
    rockTimer = 0.6; starTimer = 0.3; starPoints = 0; combo = 0; comboTimer = 0;
    player.x = player.tx = W / 2;
    player.y = player.ty = H * 0.75;
    player.trail = [];
    beep(440, 0.12, 'triangle', 0.12, 440);
  }

  function endRun() {
    state.mode = 'over';
    state.overAt = state.clock;
    burst(player.x, player.y, '#ff7a59', 40);
    beep(220, 0.5, 'sawtooth', 0.12, -160);
    sdk.sendScore(state.score);
    if (state.score > state.best) {
      state.best = state.score;
      state.newBest = true;
      sdk.save(JSON.stringify({ best: state.best }));
    }
  }

  function burst(x, y, color, n) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = rand(40, 220) * U;
      particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: rand(0.4, 0.9), max: 0.9, color });
    }
  }

  function spawnRock() {
    const r = rand(14, 34) * U;
    const verts = Array.from({ length: 9 }, () => rand(0.75, 1.15));
    rocks.push({
      x: rand(r, W - r), y: -r * 2, r,
      vx: rand(-30, 30) * U,
      vy: rand(130, 210) * U * state.speed,
      rot: Math.random() * 6.28, vr: rand(-2, 2), verts,
    });
  }

  function spawnStar() {
    const r = 10 * U;
    stars.push({ x: rand(r * 2, W - r * 2), y: -r * 2, r, vy: rand(110, 150) * U * state.speed, phase: Math.random() * 6.28 });
  }

  // ---------- Update ----------
  function update(dt) {
    state.clock += dt;
    const drift = state.mode === 'play' ? state.speed : 0.35;
    for (const s of bgStars) {
      s.y += dt * 0.08 * s.z * drift;
      if (s.y > 1) { s.y -= 1; s.x = Math.random(); }
    }

    for (const p of particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.97; p.vy *= 0.97; p.life -= dt; }
    particles = particles.filter(p => p.life > 0);

    if (state.mode !== 'play') return;

    state.runTime += dt;
    state.speed = 1 + state.runTime / 25;

    // Player smoothly follows the target point.
    const k = 1 - Math.pow(0.00005, dt);
    player.x += (player.tx - player.x) * k;
    player.y += (player.ty - player.y) * k;
    const pr = 12 * U;
    player.x = clamp(player.x, pr, W - pr);
    player.y = clamp(player.y, pr, H - pr);
    player.trail.unshift({ x: player.x, y: player.y });
    if (player.trail.length > 18) player.trail.pop();

    // Spawning gets faster over time.
    rockTimer -= dt;
    if (rockTimer <= 0) { spawnRock(); rockTimer = Math.max(0.22, 0.85 - state.runTime * 0.012); }
    starTimer -= dt;
    if (starTimer <= 0) { spawnStar(); starTimer = rand(0.7, 1.3); }

    comboTimer -= dt;
    if (comboTimer <= 0) combo = 0;

    for (const r of rocks) {
      r.x += r.vx * dt; r.y += r.vy * dt; r.rot += r.vr * dt;
      if (r.x < r.r || r.x > W - r.r) r.vx *= -1;
      const dx = r.x - player.x, dy = r.y - player.y;
      if (dx * dx + dy * dy < Math.pow(r.r * 0.85 + pr * 0.7, 2)) { endRun(); return; }
    }
    rocks = rocks.filter(r => r.y < H + r.r * 2);

    for (const s of stars) {
      s.y += s.vy * dt;
      s.phase += dt * 4;
      const dx = s.x - player.x, dy = s.y - player.y;
      if (dx * dx + dy * dy < Math.pow(s.r + pr * 1.2, 2)) {
        s.dead = true;
        combo = Math.min(combo + 1, 5);
        comboTimer = 2;
        starPoints += 10 * combo;
        burst(s.x, s.y, '#ffe066', 14);
        beep(660 + combo * 110, 0.1, 'square', 0.07);
      }
    }
    stars = stars.filter(s => !s.dead && s.y < H + s.r * 2);

    state.score = starPoints + Math.floor(state.runTime * 2);
  }

  // ---------- Draw ----------
  function drawText(txt, x, y, size, color = '#fff', align = 'center', weight = 700) {
    ctx.font = `${weight} ${Math.round(size)}px system-ui, -apple-system, Segoe UI, Roboto, sans-serif`;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    ctx.fillText(txt, x, y);
  }

  function drawStar(x, y, r, rot) {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = rot + (i * Math.PI) / 5;
      const rr = i % 2 === 0 ? r : r * 0.45;
      ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    ctx.closePath();
    ctx.fill();
  }

  function drawComet(x, y) {
    const pr = 12 * U;
    // trail
    for (let i = player.trail.length - 1; i >= 0; i--) {
      const t = player.trail[i];
      const f = 1 - i / player.trail.length;
      ctx.fillStyle = `rgba(110, 200, 255, ${0.35 * f})`;
      ctx.beginPath(); ctx.arc(t.x, t.y + i * 2 * U, pr * f, 0, 6.283); ctx.fill();
    }
    const g = ctx.createRadialGradient(x, y, 0, x, y, pr * 2.2);
    g.addColorStop(0, 'rgba(180,230,255,0.9)');
    g.addColorStop(1, 'rgba(80,160,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, pr * 2.2, 0, 6.283); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(x, y, pr, 0, 6.283); ctx.fill();
  }

  function draw() {
    // background
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#070b1f');
    bg.addColorStop(1, '#1b1240');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);
    for (const s of bgStars) {
      ctx.fillStyle = `rgba(255,255,255,${0.25 + s.z * 0.6})`;
      ctx.fillRect(s.x * W, s.y * H, s.z * 2.2, s.z * 2.2);
    }

    // stars to collect
    ctx.fillStyle = '#ffe066';
    for (const s of stars) drawStar(s.x, s.y, s.r * (1 + Math.sin(s.phase) * 0.12), s.phase * 0.3);

    // asteroids
    for (const r of rocks) {
      ctx.save();
      ctx.translate(r.x, r.y);
      ctx.rotate(r.rot);
      ctx.fillStyle = '#6b5b7b';
      ctx.strokeStyle = '#a593b8';
      ctx.lineWidth = 2 * U;
      ctx.beginPath();
      r.verts.forEach((v, i) => {
        const a = (i / r.verts.length) * Math.PI * 2;
        ctx.lineTo(Math.cos(a) * r.r * v, Math.sin(a) * r.r * v);
      });
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.restore();
    }

    if (state.mode === 'play' || state.mode === 'title') drawComet(player.x, player.y);

    for (const p of particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.max);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - 2 * U, p.y - 2 * U, 4 * U, 4 * U);
    }
    ctx.globalAlpha = 1;

    const s = U;
    if (state.mode === 'play') {
      drawText(String(state.score), W / 2, 40 * s, 34 * s);
      if (combo > 1) drawText(`x${combo} combo`, W / 2, 72 * s, 16 * s, '#ffe066');
    } else if (state.mode === 'title') {
      drawText('COMET DASH', W / 2, H * 0.3, 44 * s, '#ffffff', 'center', 900);
      drawText('Drag to steer · Grab stars · Dodge rocks', W / 2, H * 0.3 + 44 * s, 15 * s, '#b9c6ff', 'center', 500);
      if (state.best > 0) drawText(`Best ${state.best}`, W / 2, H * 0.3 + 74 * s, 16 * s, '#ffe066');
      const pulse = 0.6 + Math.sin(state.clock * 4) * 0.4;
      drawText('Tap to start', W / 2, H * 0.55, 22 * s, `rgba(255,255,255,${pulse})`);
    } else if (state.mode === 'over') {
      drawText('GAME OVER', W / 2, H * 0.32, 40 * s, '#ff7a59', 'center', 900);
      drawText(String(state.score), W / 2, H * 0.32 + 52 * s, 44 * s);
      drawText(state.newBest ? 'New best!' : `Best ${state.best}`, W / 2, H * 0.32 + 92 * s, 18 * s, '#ffe066');
      if (state.clock - state.overAt > 0.7) {
        const pulse = 0.6 + Math.sin(state.clock * 4) * 0.4;
        drawText('Tap to play again', W / 2, H * 0.62, 20 * s, `rgba(255,255,255,${pulse})`);
      }
    } else if (state.mode === 'loading') {
      drawText('Loading…', W / 2, H / 2, 20 * s, '#b9c6ff');
    }

    if (state.paused) {
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(0, 0, W, H);
      drawText('Paused', W / 2, H / 2, 30 * s);
    }
  }

  // ---------- Input ----------
  function pointerPos(e) {
    const rect = canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }
  let dragging = false, dragOffset = { x: 0, y: 0 };

  function onPress(pos) {
    if (state.paused) return;
    ensureAudio();
    if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
    if (state.mode === 'title') startRun();
    else if (state.mode === 'over' && state.clock - state.overAt > 0.7) startRun();
    if (state.mode === 'play' && pos) {
      dragging = true;
      // Relative drag: the comet keeps its offset from your finger so it isn't hidden under it.
      dragOffset = { x: player.tx - pos.x, y: player.ty - pos.y };
    }
  }

  canvas.addEventListener('pointerdown', e => { e.preventDefault(); onPress(pointerPos(e)); });
  canvas.addEventListener('pointermove', e => {
    if (!dragging || state.mode !== 'play' || state.paused) return;
    const p = pointerPos(e);
    player.tx = p.x + dragOffset.x;
    player.ty = p.y + dragOffset.y;
  });
  window.addEventListener('pointerup', () => { dragging = false; });
  window.addEventListener('pointercancel', () => { dragging = false; });

  const keys = {};
  window.addEventListener('keydown', e => {
    keys[e.key] = true;
    if (e.key === ' ' || e.key === 'Enter') onPress(null);
  });
  window.addEventListener('keyup', e => { keys[e.key] = false; });

  function applyKeys(dt) {
    if (state.mode !== 'play') return;
    const v = 320 * U * dt;
    if (keys.ArrowLeft || keys.a) player.tx -= v;
    if (keys.ArrowRight || keys.d) player.tx += v;
    if (keys.ArrowUp || keys.w) player.ty -= v;
    if (keys.ArrowDown || keys.s) player.ty += v;
    player.tx = clamp(player.tx, 0, W);
    player.ty = clamp(player.ty, 0, H);
  }

  // ---------- Playables lifecycle ----------
  function setPaused(p) {
    state.paused = p;
    dragging = false;
    if (audioCtx) { p ? audioCtx.suspend() : audioCtx.resume(); }
  }

  if (YT) {
    YT.system.onPause(() => setPaused(true));
    YT.system.onResume(() => setPaused(false));
    YT.system.onAudioEnabledChange(enabled => { audioAllowed = enabled; });
  } else {
    document.addEventListener('visibilitychange', () => setPaused(document.hidden));
  }

  // ---------- Main loop ----------
  let last = performance.now();
  let firstFrameSent = false;

  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!state.paused) { applyKeys(dt); update(dt); }
    draw();
    if (!firstFrameSent) { firstFrameSent = true; sdk.firstFrameReady(); }
    requestAnimationFrame(frame);
  }

  window.addEventListener('resize', resize);
  resize();
  requestAnimationFrame(frame);

  // Load saved progress, then tell YouTube the game is ready to play.
  sdk.load().then(raw => {
    try { const data = raw ? JSON.parse(raw) : {}; state.best = Number(data.best) || 0; } catch (e) { state.best = 0; }
    state.mode = 'title';
    sdk.gameReady();
  });
})();
