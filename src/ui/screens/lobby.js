import { esc, $, $$ } from '../dom.js';

export default {
  mount(root, ctx) {
    this.root = root; this.sig = '';
    const link = location.origin + location.pathname + '?c=' + ctx.state.game.code;
    root.innerHTML = `<div class="center"><p class="mu">Código de la partida</p><div class="code d">${ctx.state.game.code}</div>
      <button class="btn sm ghost" id="copy">Copiar enlace para invitar</button></div>
      <div class="pl" id="pl"></div><div class="center"><p class="d" id="cnt" style="font-size:22px"></p></div><div id="cta"></div>`;
    $('#copy', root).onclick = async () => {
      try { await navigator.clipboard.writeText(link); ctx.toast('Enlace copiado'); }
      catch { ctx.toast(link); }
    };
    this.update(ctx);
  },
  update(ctx) {
    const s = ctx.state, r = this.root;
    const sig = JSON.stringify([s.players, s.me.is_admin]);
    if (sig === this.sig) return;
    this.sig = sig;
    const by = Object.fromEntries(s.players.map((p) => [p.family_id, p]));
    $('#pl', r).innerHTML = ctx.family.map((f, i) => by[f.id]
      ? `<div style="animation-delay:${i * 60}ms" class="${by[f.id].online ? '' : 'off'}"><img src="${f.photo}" alt="${esc(f.name)}">${esc(f.name)}${s.me.is_admin && !by[f.id].is_admin ? `<button class="kick" data-id="${f.id}" aria-label="Echar a ${esc(f.name)}">×</button>` : ''}</div>`
      : `<div><div class="wt">Libre</div>&nbsp;</div>`).join('');
    $$('.kick', r).forEach((b) => b.onclick = () => ctx.run(() => ctx.api.kickPlayer(ctx.token(), +b.dataset.id)));
    $('#cnt', r).textContent = `${s.players.length} de ${ctx.family.length} dentro`;
    $('#cta', r).innerHTML = s.me.is_admin
      ? `<button class="btn pk" id="start" ${s.players.length < 2 ? 'disabled' : ''}>Empezar partida</button>`
      : '<p class="center mu" style="margin-top:18px">Esperando a que el administrador empiece la partida…</p>';
    const st = $('#start', r); if (st) st.onclick = () => ctx.run(() => ctx.api.startGame(ctx.token()));
  }
};
