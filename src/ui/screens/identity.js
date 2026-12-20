import { card, $, $$ } from '../dom.js';

export default {
  mount(root, ctx) {
    this.root = root; this.pick = null; this.sig = '';
    root.innerHTML = `<div class="center"><h2 class="d" style="font-size:32px;line-height:1">¿Quién eres?</h2>
      <p class="mu" style="margin:6px 0 14px">Elige tu foto. Cada persona solo puede entrar una vez.</p></div>
      <div class="grid" id="grid"></div>
      <div class="dock"><button class="btn pk" id="ok" disabled>Elige tu foto</button></div>`;
    $('#grid', root).addEventListener('click', (e) => {
      const b = e.target.closest('.card'); if (!b || b.disabled) return;
      this.pick = +b.dataset.id;
      $$('.card', root).forEach((c) => c.classList.toggle('on', c === b));
      $('#grid', root).classList.add('has');
      const ok = $('#ok', root); ok.disabled = false; ok.textContent = 'Soy ' + ctx.family.find((f) => f.id === this.pick).name;
    });
    $('#ok', root).onclick = () => ctx.run(() => ctx.api.chooseIdentity(ctx.token(), this.pick));
    this.update(ctx);
  },
  update(ctx) {
    const sig = JSON.stringify(ctx.state.players);
    if (sig === this.sig) return;
    this.sig = sig;
    const grid = $('#grid', this.root);
    grid.innerHTML = ctx.family.map((f, i) => {
      const p = ctx.state.players.find((x) => x.family_id === f.id);
      const taken = p && p.online;
      return card(f, i, taken ? 'disabled' : '').replace('</button>', `${taken ? '<em class="tag-taken">Ocupado</em>' : p ? '<em class="tag-free">Recuperar</em>' : ''}</button>`);
    }).join('');
    $$('.card', grid).forEach((c) => c.classList.toggle('on', +c.dataset.id === this.pick));
    if (this.pick) grid.classList.add('has');
  }
};
