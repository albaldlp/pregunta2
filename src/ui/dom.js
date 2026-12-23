export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const person = (family, id) => family.find((f) => f.id === id);

export const crown = '<svg viewBox="0 0 64 48" aria-hidden="true"><path d="M4 40 0 8l16 14L32 0l16 22L64 8l-4 32z" fill="#FFE27A" stroke="#2A2150" stroke-width="3" stroke-linejoin="round"/></svg>';

export const card = (f, i, extra = '') =>
  `<button class="card" data-id="${f.id}" style="--r:${[-2, 1.5, -1, 2][i % 4]}deg" ${extra}><img src="${f.photo}" alt="${esc(f.name)}" draggable="false"><b>${esc(f.name)}</b></button>`;

export const row = (f, votes, max, k, rank) =>
  `<li class="row"><img src="${f.photo}" alt=""><div><b>${esc(f.name)}${rank ? `<span class="rk">${rank}º</span>` : ''}</b><div class="bar"><i style="--w:${max ? (votes / max) * 100 : 0}%;animation-delay:${k * 70}ms"></i></div></div><span class="v">${votes}</span></li>`;

export function countUp(el, to) {
  const t0 = performance.now();
  (function f(t) {
    const p = Math.min(1, (t - t0) / 900);
    el.textContent = Math.round(to * p);
    if (p < 1) requestAnimationFrame(f);
  })(t0);
}

export function confetti(n = 200) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const c = $('#cf'), x = c.getContext('2d');
  const K = ['#FF4F87', '#FFE27A', '#A9E9CC', '#CDB9FF', '#FFB59E'];
  c.width = innerWidth; c.height = innerHeight;
  const p = Array.from({ length: n }, () => ({
    x: Math.random() * c.width, y: -20 - Math.random() * c.height * 0.5,
    w: 6 + Math.random() * 6, h: 8 + Math.random() * 8, vy: 2 + Math.random() * 3,
    vx: Math.random() * 2 - 1, a: Math.random() * 6, va: Math.random() * 0.3 - 0.15, c: K[(Math.random() * 5) | 0]
  }));
  let f = 0;
  (function t() {
    x.clearRect(0, 0, c.width, c.height);
    p.forEach((q) => { q.x += q.vx; q.y += q.vy; q.a += q.va; x.save(); x.translate(q.x, q.y); x.rotate(q.a); x.fillStyle = q.c; x.fillRect(-q.w / 2, -q.h / 2, q.w, q.h); x.restore(); });
    if (++f < 260) requestAnimationFrame(t); else x.clearRect(0, 0, c.width, c.height);
  })();
}

// Sonidos generados con WebAudio, sin archivos externos.
let audioCtx = null;
export const soundEnabled = () => localStorage.getItem('lds.sound') !== 'off';
export function setSoundEnabled(on) {
  localStorage.setItem('lds.sound', on ? 'on' : 'off');
  if (on) unlockSound();
}
export function unlockSound() {
  if (!soundEnabled()) return;
  try {
    audioCtx ??= new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
  } catch { /* el juego sigue sin sonido */ }
}

function tone(freq, at, dur, gainValue = 0.08, type = 'sine') {
  if (!audioCtx || !soundEnabled()) return;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(gainValue, at);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  osc.connect(gain).connect(audioCtx.destination);
  osc.start(at);
  osc.stop(at + dur + 0.02);
}

export function playDrumroll(seconds = 3) {
  unlockSound();
  if (!audioCtx || !soundEnabled()) return;
  const start = audioCtx.currentTime + 0.03;
  const beats = Math.max(8, Math.round(seconds * 9));
  for (let i = 0; i < beats; i++) {
    const p = i / beats;
    tone(105 + p * 55, start + p * seconds, 0.07, 0.035 + p * 0.035, 'triangle');
  }
}

export function playReveal() {
  unlockSound();
  if (!audioCtx || !soundEnabled()) return;
  const t = audioCtx.currentTime + 0.02;
  [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, t + i * 0.09, 0.28, 0.07, 'triangle'));
}

export function playBeep() {
  unlockSound();
  if (!audioCtx || !soundEnabled()) return;
  tone(880, audioCtx.currentTime + 0.02, 0.35, 0.09, 'sine');
}

export function soundButtonHTML() {
  return `<button class="btn sm ghost sound-btn" id="sound" type="button" aria-pressed="${soundEnabled()}">${soundEnabled() ? '🔊 Sonido' : '🔇 Sin sonido'}</button>`;
}

export function bindSoundButton(root) {
  const btn = $('#sound', root);
  if (!btn) return;
  btn.onclick = () => {
    setSoundEnabled(!soundEnabled());
    btn.setAttribute('aria-pressed', String(soundEnabled()));
    btn.textContent = soundEnabled() ? '🔊 Sonido' : '🔇 Sin sonido';
    if (soundEnabled()) playBeep();
  };
}

// Barra del administrador para cerrar la votación principal o la del duelo.
// Pide una segunda pulsación si aún faltan votos.
export function adminClose(root, ctx) {
  const s = ctx.state;
  if (!s.me.is_admin) return;
  const duel = s.game.status === 'duel_voting';
  const label = duel ? 'Cerrar duelo y revelar' : 'Cerrar votación y revelar';
  const box = document.createElement('div');
  box.className = 'abar';
  box.innerHTML = `<span>Administrador</span><button class="btn pk sm" id="close">${label}</button>`;
  root.prepend(box);
  const btn = $('#close', box);
  let armed = false;
  btn.addEventListener('click', async () => {
    unlockSound();
    let fresh = ctx.state;
    try { fresh = (await ctx.api.getState(ctx.token())) ?? fresh; } catch { /* usa el último estado conocido */ }
    const missing = fresh.players.length - fresh.voted_count;
    if (missing > 0 && !armed) {
      armed = true;
      btn.textContent = `Faltan ${missing}. Pulsa otra vez para cerrar`;
      setTimeout(() => { armed = false; btn.textContent = label; }, 4000);
      return;
    }
    ctx.run(() => duel ? ctx.api.closeDuel(ctx.token()) : ctx.api.closeVoting(ctx.token()));
  });
}
