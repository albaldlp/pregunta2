import './styles/main.css';
import { configured } from './lib/supabase.js';
import * as api from './lib/api.js';
import { POLL_MS } from './config/settings.js';
import { QUESTIONS } from './config/questions.js';
import { $, unlockSound } from './ui/dom.js';
import home from './ui/screens/home.js';
import identity from './ui/screens/identity.js';
import lobby from './ui/screens/lobby.js';
import card from './ui/screens/card.js';
import vote from './ui/screens/vote.js';
import wait from './ui/screens/wait.js';
import reveal from './ui/screens/reveal.js';
import results from './ui/screens/results.js';
import final from './ui/screens/final.js';

const app = $('#app');
let state = null, family = null, view = null, viewKey = '', busy = false, refreshing = false, again = false;

function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 3500);
}

const ctx = {
  get state() { return state; },
  get family() { return family; },
  api, toast, token: api.getToken,
  refresh: () => refresh(),
  // Ejecuta una acción: evita dobles pulsaciones, avisa al resto y refresca.
  async run(fn) {
    if (busy) return; busy = true;
    try { await fn(); api.notify(); } catch (e) { toast(e.message); }
    finally { busy = false; }
    await refresh();
  },
  actions: {
    async create() { await ctx.run(async () => { const r = await api.createGame(QUESTIONS.length); api.setToken(r.token); }); },
    async join(code) {
      const c = String(code).trim();
      if (c.length < 4) return toast('Escribe el código de la partida');
      await ctx.run(async () => { const r = await api.joinGame(c); api.setToken(r.token); });
    },
    leave() { api.clearToken(); api.stopListening(); state = null; family = null; history.replaceState(null, '', location.pathname); refresh(); }
  }
};

function show(name, key, screen) {
  if (key !== viewKey) {
    view?.unmount?.();
    viewKey = key; view = screen; app.innerHTML = ''; app.style.animation = 'none'; app.offsetWidth; app.style.animation = '';
    window.scrollTo(0, 0); view.mount(app, ctx);
  } else view.update?.(ctx);
}

function route() {
  if (!state) return show('home', 'home', home);
  const g = state.game;
  if (!state.me.family_id) return show('identity', 'identity', identity);
  if (g.status === 'lobby') return show('lobby', 'lobby', lobby);
  if (g.status === 'card') return show('card', 'card' + g.q_index, card);
  if (g.status === 'voting' || g.status === 'duel_voting') {
    const duel = g.status === 'duel_voting';
    return state.my_vote
      ? show('wait', `wait${duel ? '-duel' : ''}${g.q_index}`, wait)
      : show('vote', `vote${duel ? '-duel' : ''}${g.q_index}`, vote);
  }
  if (g.status === 'revealing' || g.status === 'duel_revealing') {
    return show('reveal', `reveal-${g.status}${g.q_index}`, reveal);
  }
  if (g.status === 'revealed' || g.status === 'duel_revealed') {
    return show('results', `res-${g.status}${g.q_index}`, results);
  }
  return show('final', 'final', final);
}

async function refresh() {
  if (refreshing) { again = true; return; }
  refreshing = true;
  try {
    const token = api.getToken();
    state = token ? await api.getState(token) : null;
    if (token && !state) { api.clearToken(); toast('Tu sesión ya no es válida. Entra de nuevo.'); }
    if (state) {
      api.listen(state.game.id, () => setTimeout(refresh, 120));
      if (!family) family = await api.getFamily(token);
    }
    $('#banner').textContent = state && !state.admin_online && !state.me.is_admin && state.game.status !== 'finished'
      ? 'El administrador está desconectado. La partida seguirá cuando vuelva.' : '';
    route();
  } catch (e) { toast(e.message); }
  finally { refreshing = false; if (again) { again = false; refresh(); } }
}

if (!configured) {
  app.innerHTML = '<div class="center" style="padding-top:60px"><h1 class="d" style="font-size:34px">Falta configurar la base de datos</h1><p class="mu">Define VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY (mira el README).</p></div>';
} else {
  // Desbloquea el audio tras la primera interacción, como exigen los móviles.
  addEventListener('pointerdown', unlockSound, { once: true });
  refresh();
  setInterval(() => { if (!document.hidden && api.getToken()) refresh(); }, POLL_MS);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
  addEventListener('online', refresh);
}
