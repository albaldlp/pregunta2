import { adminClose, esc, $ } from '../dom.js';

export default {
  mount(root, ctx) {
    const f = ctx.family.find((x) => x.id === ctx.state.my_vote);
    root.innerHTML = `<div class="center"><div class="stamp"><img src="${f.photo}" alt="${esc(f.name)}"><span class="rib">Voto guardado</span></div>
      <h2 class="d">Tu voto es para ${esc(f.name)}</h2><p class="mu" id="msg"></p><div class="dots"><i></i><i></i><i></i></div></div>`;
    adminClose(root, ctx);
    this.root = root; this.update(ctx);
  },
  update(ctx) {
    const left = ctx.state.players.length - ctx.state.voted_count;
    $('#msg', this.root).textContent = left > 0
      ? `Faltan ${left} ${left === 1 ? 'persona' : 'personas'} por votar`
      : 'Han votado todos. Solo falta que el administrador revele el resultado.';
  }
};
