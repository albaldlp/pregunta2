import { QUESTIONS } from '../../config/questions.js';
import { cardInfo } from '../../config/cards.js';
import { roundSummary, duelFinalists, pct, votesWord, joinNames } from '../../game/logic.js';
import {
  crown, esc, countUp, confetti, $, $$,
  bindSoundButton, playBeep, playReveal, soundButtonHTML, unlockSound
} from '../dom.js';

function voterChips(result, family) {
  const voters = result.voters ?? [];
  if (!voters.length) return '';
  return `<div class="voters" aria-label="Han votado a esta persona">${voters.map((id) => {
    const f = family.find((x) => x.id === id);
    return f ? `<span><img src="${f.photo}" alt="">${esc(f.name)}</span>` : '';
  }).join('')}</div>`;
}

function resultRow(result, total, max, family, k) {
  const f = family.find((x) => x.id === result.family_id);
  return `<li class="row result-row">
    <img src="${f.photo}" alt="">
    <div>
      <b>${esc(result.name)} <span class="pct">${pct(result.votes, total)}</span></b>
      <div class="bar"><i style="--w:${max ? (result.votes / max) * 100 : 0}%;animation-delay:${k * 70}ms"></i></div>
      ${voterChips(result, family)}
    </div>
    <span class="v">${result.votes}</span>
  </li>`;
}

export default {
  mount(root, ctx) {
    this.root = root;
    this.confSig = '';
    this.timer = null;
    const s = ctx.state, g = s.game;
    const duelRevealed = g.status === 'duel_revealed';
    const reverse = !duelRevealed && g.current_card === 'reverse';
    const info = cardInfo(g.current_card);
    const question = g.current_question || QUESTIONS[g.q_index] || '';
    const isLast = g.q_index >= g.q_total - 1;

    const source = duelRevealed
      ? (s.duel_results ?? []).filter((r) => (g.duel_finalists ?? []).includes(r.family_id))
      : (s.results ?? []);
    const summary = roundSummary(source, ctx.family, reverse);
    const { total, top, winners, rest, zero } = summary;
    this.winnerIds = winners.map((w) => w.family_id);
    const fam = (id) => ctx.family.find((f) => f.id === id);
    const max = Math.max(1, ...source.map((r) => r.votes));

    const finalists = !duelRevealed && g.current_card === 'duel'
      ? duelFinalists(s.results ?? [])
      : [];
    const duelEligible = finalists.length >= 2;
    const finalistNames = joinNames(finalists.map((id) => fam(id)?.name).filter(Boolean));

    const label = total === 0
      ? (duelRevealed ? 'Nadie ha votado en el duelo' : 'Nadie ha votado en esta ronda')
      : winners.length > 1
        ? '¡Empate!'
        : duelRevealed
          ? '⚔️ Gana el duelo'
          : reverse
            ? '↩️ La persona menos probable'
            : 'Más votado';

    const winnerNames = joinNames(winners.map((w) => w.name));
    const challenge = !duelRevealed && total > 0 && g.current_card === 'anecdote'
      ? `<section class="challenge">
           <h2 class="d">🎙️ Prueba viviente</h2>
           <p>Contad un momento real que demuestre por qué <b>${esc(winnerNames)}</b> ${winners.length === 1 ? 'encaja' : 'encajan'} con esta pregunta. Puede contarlo ${winners.length === 1 ? 'la persona ganadora' : 'una de las personas ganadoras'} o cualquier voluntario.</p>
           <button class="btn sm" id="challenge-timer">Temporizador de 20 segundos</button>
           <div class="challenge-count d" id="challenge-count" aria-live="polite"></div>
         </section>`
      : '';

    const controls = s.me.is_admin
      ? duelEligible
        ? `<section class="duel-box">
             <h2 class="d">⚔️ Ahora, el duelo</h2>
             <p>Finalistas: <b>${esc(finalistNames)}</b>. Que cada persona defienda por qué encaja con la pregunta o cuente una prueba viviente, y después abre la segunda votación.</p>
             <button class="btn pk" id="open-duel">Abrir votación del duelo</button>
             <button class="btn ghost" id="next">Saltar el duelo y seguir</button>
           </section>`
        : `<button class="btn pk" id="next">${isLast ? 'Ver resultados finales' : 'Siguiente pregunta'}</button>`
      : `<p class="center mu" style="margin-top:22px">${duelEligible
          ? `Preparad vuestra defensa o prueba viviente: el duelo será entre ${esc(finalistNames)}.`
          : 'Comentad el resultado. El administrador pasará a la siguiente pregunta.'}</p>`;

    root.innerHTML = `<div class="results-top">${soundButtonHTML()}</div>
      <div class="note sm"><p class="d">${esc(question)}</p></div>
      ${info ? `<div class="card-banner ${reverse ? 'reverse' : ''}"><b>${info.icon} ${esc(info.title)}</b><span>${esc(info.short)}</span></div>` : ''}
      <p class="lab">${label}</p>
      ${total > 0 ? `<div class="wrow ${winners.length > 1 ? 'tie' : ''}">${winners.map((w, k) => `
        <figure class="wc" style="animation-delay:${k * 200}ms">
          ${crown}<img src="${fam(w.family_id).photo}" alt="${esc(w.name)}">
          <figcaption>
            <b>${esc(w.name)}</b>
            <span class="n" data-to="${w.votes}">0</span> <span class="n">${votesWord(w.votes)} · ${pct(w.votes, total)}</span>
            ${voterChips(w, ctx.family)}
          </figcaption>
        </figure>`).join('')}</div>` : ''}

      <section class="confession" id="confession"></section>
      ${challenge}

      ${rest.length ? `<ol class="rows">${rest.map((r, k) => resultRow(r, total, max, ctx.family, k)).join('')}</ol>` : ''}
      ${zero.length && total ? `<div class="zero">Sin votos: ${zero.map((r) => `<span><img src="${fam(r.family_id).photo}" alt="">${esc(r.name)}</span>`).join('')}</div>` : ''}
      ${controls}`;

    bindSoundButton(root);
    $$('.n[data-to]', root).forEach((e) => countUp(e, +e.dataset.to));

    const seenKey = `lds.seen.${g.id}.${g.q_index}.${g.status}`;
    if (total > 0 && !sessionStorage.getItem(seenKey)) {
      sessionStorage.setItem(seenKey, '1');
      confetti(80);
      playReveal();
    }

    const next = $('#next', root);
    if (next) next.onclick = () => {
      unlockSound();
      ctx.run(() => ctx.api.nextQuestion(ctx.token()));
    };
    const openDuel = $('#open-duel', root);
    if (openDuel) openDuel.onclick = () => {
      unlockSound();
      ctx.run(() => ctx.api.openDuel(ctx.token()));
    };

    const timerBtn = $('#challenge-timer', root);
    if (timerBtn) timerBtn.onclick = () => {
      unlockSound();
      clearInterval(this.timer);
      let left = 20;
      const out = $('#challenge-count', root);
      timerBtn.disabled = true;
      out.textContent = left;
      this.timer = setInterval(() => {
        left -= 1;
        out.textContent = left > 0 ? left : '¡Tiempo!';
        if (left <= 0) {
          clearInterval(this.timer);
          timerBtn.disabled = false;
          timerBtn.textContent = 'Repetir temporizador de 20 segundos';
          playBeep();
        }
      }, 1000);
    };

    this.renderConfessions(ctx, true);
  },

  renderConfessions(ctx, force = false) {
    const box = $('#confession', this.root);
    if (!box) return;
    const s = ctx.state;
    const confessions = s.confessions ?? [];
    const sig = JSON.stringify([confessions, s.my_confession, this.winnerIds]);
    if (!force && sig === this.confSig) return;
    this.confSig = sig;

    const mine = Boolean(s.my_confession);
    const iWon = this.winnerIds.includes(s.me.family_id);
    const buttonText = mine
      ? '🙋 Te has confesado. Toca para retirar'
      : iWon
        ? '🙋 Confirmo: me ha pasado'
        : '🙋 Yo también lo he hecho';
    const people = confessions
      .map((id) => ctx.family.find((f) => f.id === id))
      .filter(Boolean);

    box.innerHTML = `<h2 class="d">¿Alguien más se confiesa?</h2>
      <button class="btn ${mine ? 'ghost' : 'pk'} confession-btn" id="confess" aria-pressed="${mine}">${buttonText}</button>
      <p class="confession-count">${people.length
        ? `${people.length} ${people.length === 1 ? 'persona se ha confesado' : 'personas se han confesado'}`
        : 'Todavía nadie más se ha confesado.'}</p>
      ${people.length ? `<div class="confession-people">${people.map((f) =>
        `<span><img src="${f.photo}" alt="">${esc(f.name)}</span>`).join('')}</div>` : ''}`;

    $('#confess', box).onclick = async (event) => {
      unlockSound();
      const btn = event.currentTarget;
      const was = Boolean(ctx.state.my_confession);
      const myId = ctx.state.me.family_id;
      const before = [...(ctx.state.confessions ?? [])];

      // Actualización optimista; si el servidor falla, se revierte.
      ctx.state.my_confession = !was;
      ctx.state.confessions = was
        ? before.filter((id) => id !== myId)
        : [...before, myId];
      this.renderConfessions(ctx, true);

      try {
        await ctx.api.toggleConfession(ctx.token());
        ctx.api.notify();
      } catch (e) {
        ctx.state.my_confession = was;
        ctx.state.confessions = before;
        this.renderConfessions(ctx, true);
        ctx.toast(e.message);
      } finally {
        btn.disabled = false;
        await ctx.refresh();
      }
    };
  },

  update(ctx) {
    this.renderConfessions(ctx);
  },

  unmount() {
    clearInterval(this.timer);
  }
};
