import { QUESTIONS } from '../../config/questions.js';
import {
  esc, $, $$, bindSoundButton, playDrumroll, soundButtonHTML, unlockSound
} from '../dom.js';

export default {
  mount(root, ctx) {
    this.root = root;
    this.ctx = ctx;
    this.timers = [];
    const s = ctx.state, g = s.game;
    const duel = g.status === 'duel_revealing';
    const reverse = !duel && g.current_card === 'reverse';
    const question = g.current_question || QUESTIONS[g.q_index] || '';
    const title = duel
      ? 'Y quien gana el duelo es…'
      : reverse
        ? 'Y la persona menos probable es…'
        : 'Y la persona más votada es…';

    root.innerHTML = `<div class="reveal">
      <div class="note sm"><p class="d">${esc(question)}</p></div>
      <h1 class="d reveal-title">${title}</h1>
      <div class="reveal-faces" aria-hidden="true">
        ${ctx.family.map((f) => `<img src="${f.photo}" alt="">`).join('')}
      </div>
      <div class="countdown d" id="countdown" aria-live="polite">Preparados…</div>
      <div class="reveal-actions">
        ${soundButtonHTML()}
        ${s.me.is_admin ? '<button class="btn sm ghost" id="skip">Saltar suspense</button>' : ''}
      </div>
    </div>`;

    bindSoundButton(root);
    const skip = $('#skip', root);
    if (skip) skip.onclick = () => {
      unlockSound();
      ctx.run(() => ctx.api.skipReveal(ctx.token()));
    };

    this.offset = Date.parse(s.server_now) - Date.now();
    this.revealAt = Date.parse(g.reveal_at);
    const remaining = this.remaining();
    if (remaining > 450) playDrumroll(Math.min(3, remaining / 1000));

    const faces = $$('.reveal-faces img', root);
    let spot = Math.floor(Math.random() * faces.length);
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const tick = () => {
      const left = this.remaining();
      const el = $('#countdown', root);
      if (el) {
        el.textContent = left > 3000 ? 'Preparados…'
          : left > 2000 ? '3'
          : left > 1000 ? '2'
          : left > 0 ? '1'
          : '¡Ya!';
      }
      if (!reduced && faces.length) {
        faces.forEach((img, i) => img.classList.toggle('spot', i === spot));
        spot = (spot + 1 + Math.floor(Math.random() * 3)) % faces.length;
      }
    };
    tick();
    this.timers.push(setInterval(tick, 180));

    const refreshAt = Math.max(80, remaining + 140);
    this.timers.push(setTimeout(() => {
      ctx.refresh();
      this.timers.push(setInterval(() => ctx.refresh(), 800));
    }, refreshAt));
  },

  remaining() {
    return this.revealAt - (Date.now() + this.offset);
  },

  update(ctx) {
    const revealAt = Date.parse(ctx.state.game.reveal_at);
    if (revealAt !== this.revealAt) {
      this.revealAt = revealAt;
      this.offset = Date.parse(ctx.state.server_now) - Date.now();
      if (this.remaining() <= 0) ctx.refresh();
    }
  },

  unmount() {
    this.timers?.forEach((t) => { clearInterval(t); clearTimeout(t); });
    this.timers = [];
  }
};
