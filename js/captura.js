/* Animación de carga: una criatura (dibujo original, "Lumbo") se va pintando
 * de abajo hacia arriba mientras le lanzan una cápsula,
 * y al terminar queda capturada (o se escapa, si la carga falló por completo).
 * Todo es SVG + CSS (css/styles.css, sección "captura"): no descarga nada.
 *
 *   Captura.html(texto)               HTML para ponerlo dentro de otra parte (buscador, importar)
 *   Captura.progress(el, 0..1, texto) avanza el color; sin llamarla, el color sube y baja solo
 *   Captura.finish(el, ok, texto)     termina la animación; devuelve una promesa
 *   Captura.start(grande, texto)      la muestra encima de la página (grande) o en la esquina
 */
window.Captura = (() => {
  const MON = `
    <g stroke="#2b1d4a" stroke-width="4" stroke-linejoin="round" stroke-linecap="round">
      <path d="M138 160 C176 164 188 136 170 112" fill="none" stroke-width="16"/>
      <path d="M138 160 C176 164 188 136 170 112" fill="none" stroke="#8a63d8" stroke-width="9"/>
      <path d="M168 76 L175 92 L192 94 L179 106 L183 123 L168 114 L153 123 L157 106 L144 94 L161 92Z" fill="#5fe0c8"/>
      <path d="M58 62 C26 58 10 88 18 124 C22 138 38 138 42 124 C46 106 52 96 66 88Z M134 62 C152 56 160 60 164 70 C150 72 142 80 128 88Z" fill="#6a45b8"/>
      <ellipse cx="74" cy="186" rx="20" ry="10" fill="#6a45b8"/><ellipse cx="120" cy="186" rx="20" ry="10" fill="#6a45b8"/>
      <path d="M97 40 C146 40 158 84 152 122 C148 166 130 184 97 184 C64 184 46 166 42 122 C36 84 48 40 97 40Z" fill="#8a63d8"/>
      <path d="M97 122 C124 122 130 142 124 160 C118 176 76 176 70 160 C64 142 70 122 97 122Z" fill="#e4d8ff" stroke="none"/>
      <path d="M97 42 C92 28 98 16 112 12 C110 22 114 32 104 42Z" fill="#5fe0c8"/>
      <path d="M88 110 Q97 119 106 110" fill="none"/>
    </g>
    <path d="M106 54 A11 11 0 1 0 106 72 A14 14 0 0 1 106 54Z" fill="#5fe0c8"/>
    <ellipse cx="73" cy="92" rx="10" ry="12" fill="#2b1d4a"/><circle cx="77" cy="87" r="4" fill="#fff"/>
    <ellipse cx="121" cy="92" rx="10" ry="12" fill="#2b1d4a"/><circle cx="125" cy="87" r="4" fill="#fff"/>`;
  const svg = cls => `<svg class="${cls}" viewBox="0 0 200 200">${MON}</svg>`;
  const BALL = `<svg viewBox="-24 -24 48 48">
      <path class="cap-low" d="M-21 0 L-12 19 H12 L21 0Z" fill="#20335c" stroke="#101a30" stroke-width="3" stroke-linejoin="round"/>
      <g class="cap-top"><path d="M-21 0 L-12 -19 H12 L21 0Z" fill="#ff9f2e" stroke="#101a30" stroke-width="3" stroke-linejoin="round"/></g>
      <path class="cap-btn" d="M0 -8 L8 0 L0 8 L-8 0Z" fill="#c9f5ec" stroke="#101a30" stroke-width="3" stroke-linejoin="round"/>
    </svg>`;
  const escHtml = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const wait = ms => new Promise(r => setTimeout(r, ms));

  const html = text => `<div class="cap wait">
    <div class="cap-stage" aria-hidden="true">
      <div class="cap-mon">${svg("cap-gray")}${svg("cap-color")}</div>
      <div class="cap-ball">${BALL}</div>
      <div class="cap-stars"><i>★</i><i>★</i><i>★</i></div>
    </div>
    <p class="cap-text">${escHtml(text)}</p>
  </div>`;

  function progress(el, p, text) {
    if (!el) return;
    el.classList.remove("wait");
    el.style.setProperty("--p", Math.round(Math.max(0, Math.min(1, p)) * 100) + "%");
    if (text != null) el.querySelector(".cap-text").textContent = text;
  }

  async function finish(el, ok, text) {
    if (!el) return;
    if (ok) { progress(el, 1); await wait(450); }     // deja que el color llegue hasta arriba
    el.classList.remove("wait");
    el.classList.add(ok ? "caught" : "fled");
    if (text != null) el.querySelector(".cap-text").textContent = text;
    await wait(ok ? 2100 : 1100);
  }

  /* ---------- encima de la página ---------- */
  let box = null, run = 0;
  const current = () => box?.querySelector(".cap");

  function close() { box?.remove(); box = null; }
  function shrink() { box?.classList.replace("big", "mini"); }
  document.addEventListener("keydown", e => { if (e.key === "Escape" && box?.classList.contains("big")) shrink(); });

  function start(big, text, hideLabel) {
    if (box && !box.dataset.ending) { if (big) box.classList.replace("mini", "big"); return; }
    close();
    run++;
    box = document.createElement("div");
    box.className = "cap-box " + (big ? "big" : "mini");
    box.innerHTML = `<div class="cap-card">${html(text)}<button type="button" class="btn sm ghost cap-hide">${escHtml(hideLabel)}</button></div>`;
    box.addEventListener("click", e => { if (e.target === box || e.target.closest(".cap-hide")) shrink(); });
    document.body.append(box);
  }
  async function end(ok, text) {
    if (!box) return;
    const mine = run;
    box.dataset.ending = "1";
    await finish(current(), ok, text);
    if (mine === run) close();
  }

  return { html, progress, finish, start, step: (p, text) => progress(current(), p, text), end, close };
})();
