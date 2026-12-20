import { QUESTIONS } from '../../config/questions.js';
import { card, esc, adminClose, $, $$ } from '../dom.js';

export default {
  mount(root, ctx) {
    const g = ctx.state.game; this.pick = null;
    root.innerHTML = `<div class="top"><div class="d prog">Pregunta ${g.q_index + 1} de ${g.q_total}</div><span class="chip" id="cnt"></span></div>
      <div class="pbar"><i style="--w:${((g.q_index + 1) / g.q_total) * 100}%"></i></div>
      <div class="note"><p class="d">${esc(QUESTIONS[g.q_index] ?? '')}</p></div>
      <p class="hint">Toca la foto de quien mejor encaja. Tu voto no se puede cambiar.</p>
      <div class="grid" id="grid">${ctx.family.map(card).join('')}</div>
      <div class="dock"><button class="btn pk" id="ok" disabled>Elige a alguien</button></div>`;
    adminClose(root, ctx);
    $('#grid', root).addEventListener('click', (e) => {
      const b = e.target.closest('.card'); if (!b) return;
      this.pick = +b.dataset.id;
      $$('.card', root).forEach((c) => c.classList.toggle('on', c === b));
      $('#grid', root).classList.add('has');
      const ok = $('#ok', root); ok.disabled = false; ok.textContent = 'Votar a ' + ctx.family.find((f) => f.id === this.pick).name;
    });
    $('#ok', root).onclick = () => { if (this.pick) ctx.run(() => ctx.api.castVote(ctx.token(), this.pick)); };
    this.root = root; this.update(ctx);
  },
  update(ctx) { $('#cnt', this.root).textContent = `${ctx.state.voted_count} de ${ctx.state.players.length} han votado`; }
};
