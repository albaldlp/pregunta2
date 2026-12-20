import { TAGLINE } from '../../config/settings.js';
import { QUESTIONS } from '../../config/questions.js';
import { $ } from '../dom.js';

export default {
  mount(root, ctx) {
    const pre = new URLSearchParams(location.search).get('c') ?? '';
    root.innerHTML = `<section style="position:relative">
      <div class="stk"><div><b>${QUESTIONS.length}</b>preguntas</div></div>
      <div class="fan" aria-hidden="true">${[0, 1, 2, 3].map((k) => `<div class="f f${k}"><i>✦</i></div>`).join('')}</div>
      <h1 class="d big">Los de <span>siempre</span></h1>
      <p class="tag">${TAGLINE}</p>
      <button class="btn pk" id="create">Crear partida</button>
      <button class="btn ghost" id="show-join">Unirme con código</button>
      <form id="joinf" class="joinf" ${pre ? '' : 'hidden'}>
        <input id="code" maxlength="6" value="${pre.replace(/[^A-Za-z0-9]/g, '').toUpperCase()}" autocapitalize="characters" autocomplete="off" spellcheck="false" placeholder="CÓDIGO" aria-label="Código de la partida">
        <button class="btn pk" type="submit">Entrar</button>
      </form>
    </section>`;
    $('#create', root).onclick = () => ctx.actions.create();
    $('#show-join', root).onclick = () => { $('#joinf', root).hidden = false; $('#code', root).focus(); };
    $('#joinf', root).onsubmit = (e) => { e.preventDefault(); ctx.actions.join($('#code', root).value); };
  }
};
