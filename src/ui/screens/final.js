import { rank, pct, votesWord, joinNames } from '../../game/logic.js';
import { WINNER_MESSAGES, TIE_MESSAGE } from '../../config/settings.js';
import { row, esc, confetti } from '../dom.js';

export default {
  mount(root, ctx) {
    const ranked = rank(ctx.state.totals, ctx.family);
    const all = ranked.reduce((s, r) => s + r.votes, 0);
    const fam = (id) => ctx.family.find((f) => f.id === id);
    const winners = ranked.filter((r) => r.rank === 1);
    const names = joinNames(winners.map((w) => w.name));
    const msg = winners.length > 1 ? TIE_MESSAGE
      : WINNER_MESSAGES[winners[0].family_id % WINNER_MESSAGES.length].replaceAll('{name}', winners[0].name);
    root.innerHTML = `<div class="center"><h1 class="d" style="font-size:40px;line-height:.95">La familia ha hablado</h1>
      <p class="mu" style="margin-top:6px">${all} votos han contado para la clasificación en ${ctx.state.game.q_total} preguntas</p></div>
      <div class="pod">${ranked.slice(0, 3).map((r, p) => `<div class="c${p}" style="order:${[2, 1, 3][p]}"><img src="${fam(r.family_id).photo}" alt="${esc(r.name)}" style="animation-delay:${(2 - p) * 350}ms"><b>${esc(r.name)}</b><small>${r.votes} ${votesWord(r.votes)} · ${pct(r.votes, all)}</small><div class="st">${r.rank}º</div></div>`).join('')}</div>
      <div class="fun"><h2 class="d">${winners.length > 1 ? `Empate en lo más alto: ${esc(names)}` : `¡${esc(names)}, enhorabuena!`}</h2><p>${esc(msg)}</p></div>
      <h3 class="d">Clasificación completa</h3>
      <ol class="rows">${ranked.map((r, k) => row(fam(r.family_id), r.votes, ranked[0].votes, k, r.rank)).join('')}</ol>
      <button class="btn ghost" id="again">Salir y volver al inicio</button>`;
    root.querySelector('#again').onclick = () => ctx.actions.leave();
    this.t = setTimeout(() => confetti(220), 600);
  },
  unmount() { clearTimeout(this.t); }
};
