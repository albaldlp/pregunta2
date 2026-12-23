import { QUESTIONS } from '../../config/questions.js';
import { cardInfo } from '../../config/cards.js';
import { esc, $, unlockSound } from '../dom.js';

export default {
  mount(root, ctx) {
    const s = ctx.state, g = s.game;
    const info = cardInfo(g.current_card) ?? {
      icon: '✨', title: 'Carta especial', description: 'Esta ronda tiene una sorpresa.'
    };
    const question = g.current_question || QUESTIONS[g.q_index] || '';
    root.innerHTML = `<div class="top"><div class="d prog">Pregunta ${g.q_index + 1} de ${g.q_total}</div><span class="chip">Carta especial</span></div>
      <div class="pbar"><i style="--w:${((g.q_index + 1) / g.q_total) * 100}%"></i></div>
      <section class="special-card" aria-live="polite">
        <div class="special-icon" aria-hidden="true">${info.icon}</div>
        <p class="special-kicker">Carta especial</p>
        <h1 class="d">${esc(info.title)}</h1>
        <p>${esc(info.description)}</p>
      </section>
      <div class="note"><p class="d">${esc(question)}</p></div>
      ${s.me.is_admin
        ? '<button class="btn pk" id="begin">Empezar esta ronda</button>'
        : '<p class="center mu" style="margin-top:18px">Comentad la carta. El administrador abrirá la votación.</p>'}`;
    const begin = $('#begin', root);
    if (begin) begin.onclick = () => {
      unlockSound();
      ctx.run(() => ctx.api.beginRound(ctx.token()));
    };
  }
};
