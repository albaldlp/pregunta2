import { esc, $, $$, unlockSound } from '../dom.js';

const statusText = {
  pending: '⏳ Tu pregunta está esperando revisión.',
  approved: '✅ Tu pregunta está aprobada y puede salir en una carta especial.',
  rejected: '🙈 Tu pregunta no ha sido aprobada. Puedes cambiarla y volver a enviarla.'
};

export default {
  mount(root, ctx) {
    this.root = root;
    this.sig = '';
    this.fqSig = '';
    this.modSig = '';
    this.ctaSig = '';
    this.dirty = false;
    const link = location.origin + location.pathname + '?c=' + ctx.state.game.code;
    root.innerHTML = `<div class="center"><p class="mu">Código de la partida</p><div class="code d">${ctx.state.game.code}</div>
      <button class="btn sm ghost" id="copy">Copiar enlace para invitar</button></div>
      <div class="pl" id="pl"></div>
      <div class="center"><p class="d" id="cnt" style="font-size:22px"></p></div>

      <section class="fq">
        <h2 class="d">💌 Pregunta de la familia</h2>
        <p>Si quieres, propón una pregunta graciosa. Es anónima: el administrador la revisará sin saber quién la ha escrito y podrá salir en una carta especial.</p>
        <textarea id="fq-text" maxlength="140" rows="3" placeholder="¿Quién es más probable que…?"></textarea>
        <div class="fq-meta"><span id="fq-status"></span><span id="fq-count">0/140</span></div>
        <div class="fq-actions">
          <button class="btn pk sm" id="fq-save">Guardar pregunta</button>
          <button class="btn ghost sm" id="fq-delete" hidden>Borrar</button>
        </div>
        <p class="fq-approved" id="fq-approved"></p>
        <div id="fq-admin"></div>
      </section>

      <div id="cta"></div>`;

    $('#copy', root).onclick = async () => {
      try { await navigator.clipboard.writeText(link); ctx.toast('Enlace copiado'); }
      catch { ctx.toast(link); }
    };

    const text = $('#fq-text', root);
    text.addEventListener('input', () => {
      this.dirty = true;
      $('#fq-count', root).textContent = `${text.value.length}/140`;
    });

    $('#fq-save', root).onclick = async () => {
      unlockSound();
      const value = text.value.trim();
      if (value.length < 5) return ctx.toast('Escribe una pregunta un poco más larga');
      const btn = $('#fq-save', root);
      btn.disabled = true;
      try {
        await ctx.api.submitFamilyQuestion(ctx.token(), value);
        ctx.api.notify();
        this.dirty = false;
        ctx.toast('Pregunta guardada');
      } catch (e) {
        ctx.toast(e.message);
      } finally {
        btn.disabled = false;
        await ctx.refresh();
      }
    };

    $('#fq-delete', root).onclick = async () => {
      unlockSound();
      try {
        await ctx.api.deleteFamilyQuestion(ctx.token());
        ctx.api.notify();
        this.dirty = false;
        text.value = '';
        ctx.toast('Pregunta borrada');
      } catch (e) {
        ctx.toast(e.message);
      } finally {
        await ctx.refresh();
      }
    };

    this.update(ctx);
  },

  update(ctx) {
    const s = ctx.state, r = this.root;

    const sig = JSON.stringify([s.players, s.me.is_admin]);
    if (sig !== this.sig) {
      this.sig = sig;
      const by = Object.fromEntries(s.players.map((p) => [p.family_id, p]));
      $('#pl', r).innerHTML = ctx.family.map((f, i) => by[f.id]
        ? `<div style="animation-delay:${i * 60}ms" class="${by[f.id].online ? '' : 'off'}"><img src="${f.photo}" alt="${esc(f.name)}">${esc(f.name)}${s.me.is_admin && !by[f.id].is_admin ? `<button class="kick" data-id="${f.id}" aria-label="Echar a ${esc(f.name)}">×</button>` : ''}</div>`
        : `<div><div class="wt">Libre</div>&nbsp;</div>`).join('');
      $$('.kick', r).forEach((b) => b.onclick = () => ctx.run(() => ctx.api.kickPlayer(ctx.token(), +b.dataset.id)));
      $('#cnt', r).textContent = `${s.players.length} de ${ctx.family.length} dentro`;
    }

    const mine = s.my_family_question;
    const fqSig = JSON.stringify([mine, s.approved_family_questions]);
    if (fqSig !== this.fqSig) {
      this.fqSig = fqSig;
      const text = $('#fq-text', r);
      if (!this.dirty && document.activeElement !== text) {
        text.value = mine?.text ?? '';
        $('#fq-count', r).textContent = `${text.value.length}/140`;
      }
      $('#fq-status', r).textContent = mine ? statusText[mine.status] ?? '' : 'Opcional. Solo una por persona.';
      $('#fq-delete', r).hidden = !mine;
      $('#fq-save', r).textContent = mine ? 'Actualizar pregunta' : 'Guardar pregunta';
      const approved = s.approved_family_questions ?? 0;
      $('#fq-approved', r).textContent = approved
        ? `${approved} ${approved === 1 ? 'pregunta familiar aprobada' : 'preguntas familiares aprobadas'} para las cartas especiales.`
        : 'Todavía no hay preguntas familiares aprobadas.';
    }

    const questions = s.family_questions_admin ?? [];
    const modSig = JSON.stringify([s.me.is_admin, questions]);
    if (modSig !== this.modSig) {
      this.modSig = modSig;
      const box = $('#fq-admin', r);
      if (!s.me.is_admin) {
        box.innerHTML = '';
      } else if (!questions.length) {
        box.innerHTML = '<div class="fq-mod"><h3 class="d">Revisión del administrador</h3><p>Todavía nadie ha propuesto una pregunta.</p></div>';
      } else {
        box.innerHTML = `<div class="fq-mod"><h3 class="d">Revisión del administrador</h3>
          <p>Aprueba solo preguntas divertidas y sin maldad. No se muestra quién las escribió.</p>
          ${questions.map((q) => `<div class="fq-item">
            <p>${esc(q.text)}</p>
            <span class="fq-chip ${esc(q.status)}">${q.status === 'approved' ? 'Aprobada' : q.status === 'rejected' ? 'Rechazada' : 'Pendiente'}</span>
            <div class="fq-actions">
              <button class="btn sm" data-approve="${q.id}" ${q.status === 'approved' ? 'disabled' : ''}>Aprobar</button>
              <button class="btn sm ghost" data-reject="${q.id}" ${q.status === 'rejected' ? 'disabled' : ''}>Rechazar</button>
            </div>
          </div>`).join('')}</div>`;
        $$('[data-approve]', box).forEach((b) => b.onclick = () =>
          ctx.run(() => ctx.api.moderateFamilyQuestion(ctx.token(), b.dataset.approve, true)));
        $$('[data-reject]', box).forEach((b) => b.onclick = () =>
          ctx.run(() => ctx.api.moderateFamilyQuestion(ctx.token(), b.dataset.reject, false)));
      }
    }

    const pending = questions.filter((q) => q.status === 'pending').length;
    const ctaSig = JSON.stringify([s.players.length, s.me.is_admin, pending]);
    if (ctaSig !== this.ctaSig) {
      this.ctaSig = ctaSig;
      $('#cta', r).innerHTML = s.me.is_admin
        ? `<button class="btn pk" id="start" ${s.players.length < 2 ? 'disabled' : ''}>Empezar partida</button>
           ${pending ? `<p class="center mu" style="margin-top:10px">Hay ${pending} ${pending === 1 ? 'pregunta' : 'preguntas'} sin revisar. Si empiezas ahora, no entrará en el mazo.</p>` : ''}`
        : '<p class="center mu" style="margin-top:18px">Esperando a que el administrador empiece la partida…</p>';
      const st = $('#start', r);
      if (st) st.onclick = () => { unlockSound(); ctx.run(() => ctx.api.startGame(ctx.token())); };
    }
  }
};
