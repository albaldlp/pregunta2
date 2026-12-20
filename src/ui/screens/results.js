import { QUESTIONS } from '../../config/questions.js';
import { roundSummary, votesWord } from '../../game/logic.js';
import { crown, row, esc, countUp, confetti, $, $$ } from '../dom.js';

export default {
  mount(root, ctx) {
    const s = ctx.state, g = s.game;
    const { total, top, winners, rest, zero } = roundSummary(s.results, ctx.family);
    const fam = (id) => ctx.family.find((f) => f.id === id);
    const isLast = g.q_index >= g.q_total - 1;
    root.innerHTML = `<div class="drum">Y la persona más votada es<div class="dots"><i></i><i></i><i></i></div></div>`;
    this.t = setTimeout(() => {
      root.innerHTML = `<div class="note sm"><p class="d">${esc(QUESTIONS[g.q_index] ?? '')}</p></div>
        ${total === 0 ? '<p class="lab">Nadie ha votado en esta ronda</p>' : `<p class="lab">${winners.length > 1 ? '¡Empate!' : 'Más votado'}</p>
        <div class="wrow ${winners.length > 1 ? 'tie' : ''}">${winners.map((w, k) => `<figure class="wc" style="animation-delay:${k * 200}ms">${crown}<img src="${fam(w.family_id).photo}" alt="${esc(w.name)}"><figcaption><b>${esc(w.name)}</b><span class="n" data-to="${top}">0</span> <span class="n">${votesWord(top)}</span></figcaption></figure>`).join('')}</div>`}
        <ol class="rows">${rest.map((r, k) => `<li class="row"><img src="${fam(r.family_id).photo}" alt=""><div><b>${esc(r.name)}</b><div class="bar"><i style="--w:${(r.votes / top) * 100}%;animation-delay:${k * 70}ms"></i></div></div><span class="v">${r.votes}</span></li>`).join('')}</ol>
        ${zero.length && total ? `<div class="zero">Sin votos: ${zero.map((r) => `<img src="${fam(r.family_id).photo}" alt="${esc(r.name)}" title="${esc(r.name)}">`).join('')}</div>` : ''}
        ${s.me.is_admin ? `<button class="btn pk" id="next">${isLast ? 'Ver resultados finales' : 'Siguiente pregunta'}</button>` : '<p class="center mu" style="margin-top:22px">Comentad el resultado. El administrador pasará a la siguiente pregunta.</p>'}`;
      $$('.n[data-to]', root).forEach((e) => countUp(e, +e.dataset.to));
      if (total) confetti(70);
      const n = $('#next', root); if (n) n.onclick = () => ctx.run(() => ctx.api.nextQuestion(ctx.token()));
    }, 1500);
  },
  unmount() { clearTimeout(this.t); }
};
