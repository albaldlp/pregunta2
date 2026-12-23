import { QUESTIONS } from '../../config/questions.js';
import { cardInfo } from '../../config/cards.js';
import { shuffledForRound } from '../../game/logic.js';
import { card, esc, adminClose, unlockSound, $, $$ } from '../dom.js';

export default {
  mount(root, ctx) {
    const g = ctx.state.game;
    const duel = g.status === 'duel_voting';
    const reverse = !duel && g.current_card === 'reverse';
    const info = cardInfo(g.current_card);
    const question = g.current_question || QUESTIONS[g.q_index] || '';
    const orderedCandidates = duel
      ? ctx.family.filter((f) => (g.duel_finalists ?? []).includes(f.id))
      : ctx.family;
    // Fotos mezcladas en cada pregunta, con el mismo orden en todos los móviles.
    const candidates = shuffledForRound(
      orderedCandidates,
      `${g.id}:${g.q_index}:${duel ? 'duel' : 'vote'}`
    );
    this.pick = null;

    root.innerHTML = `<div class="top"><div class="d prog">${duel ? '⚔️ Duelo' : `Pregunta ${g.q_index + 1} de ${g.q_total}`}</div><span class="chip" id="cnt"></span></div>
      <div class="pbar"><i style="--w:${((g.q_index + 1) / g.q_total) * 100}%"></i></div>
      ${info && !duel ? `<div class="card-banner ${reverse ? 'reverse' : ''}"><b>${info.icon} ${esc(info.title)}</b><span>${esc(info.short)}</span></div>` : ''}
      <div class="note"><p class="d">${esc(question)}</p></div>
      <p class="hint">${duel
        ? 'Después de las defensas o pruebas vivientes, vota a la persona finalista que mejor encaja con la pregunta. Tu voto no se puede cambiar.'
        : reverse
          ? 'Ojo: esta vez toca votar a quien sea MENOS probable. Tu voto no se puede cambiar.'
          : 'Toca la foto de quien mejor encaja. Tu voto no se puede cambiar.'}</p>
      <div class="grid ${duel ? 'duel-grid' : ''}" id="grid">${candidates.map((f, i) => card(f, i)).join('')}</div>
      <div class="dock"><button class="btn pk" id="ok" disabled>Elige a alguien</button></div>`;

    adminClose(root, ctx);
    $('#grid', root).addEventListener('click', (e) => {
      const b = e.target.closest('.card'); if (!b) return;
      this.pick = +b.dataset.id;
      $$('.card', root).forEach((c) => c.classList.toggle('on', c === b));
      $('#grid', root).classList.add('has');
      const ok = $('#ok', root);
      ok.disabled = false;
      ok.textContent = 'Votar a ' + ctx.family.find((f) => f.id === this.pick).name;
    });
    $('#ok', root).onclick = () => {
      if (!this.pick) return;
      unlockSound();
      ctx.run(() => duel
        ? ctx.api.castDuelVote(ctx.token(), this.pick)
        : ctx.api.castVote(ctx.token(), this.pick));
    };
    this.root = root;
    this.update(ctx);
  },
  update(ctx) {
    const cnt = $('#cnt', this.root);
    if (cnt) cnt.textContent = `${ctx.state.voted_count} de ${ctx.state.players.length} han votado`;
  }
};
