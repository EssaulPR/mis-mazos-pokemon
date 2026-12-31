/* Animación de carga: una cápsula (dibujo original) tiembla mientras se pinta de abajo hacia arriba,
 * y al terminar se cierra con estrellas (o se abre, si la carga falló por completo).
 * Todo es SVG + CSS (css/styles.css, sección "captura"): no descarga nada.
 *
 *   Captura.html(texto)               HTML para ponerlo dentro de otra parte (buscador, importar)
 *   Captura.progress(el, 0..1, texto) avanza el color; sin llamarla, el color sube y baja solo
 *   Captura.finish(el, ok, texto)     termina la animación; devuelve una promesa
 *   Captura.start(grande, texto)      la muestra encima de la página (grande) o en la esquina
 *   Captura.splash(el, texto)         la de entrada, al abrir o refrescar la página: dura SPLASH_MS
 */
window.Captura = (() => {
  const ball = cls => `<svg class="${cls}" viewBox="-24 -24 48 48">
      <path class="cap-low" d="M-21 0 L-12 19 H12 L21 0Z" fill="#20335c" stroke="#101a30" stroke-width="3" stroke-linejoin="round"/>
      <g class="cap-top"><path d="M-21 0 L-12 -19 H12 L21 0Z" fill="#ff9f2e" stroke="#101a30" stroke-width="3" stroke-linejoin="round"/></g>
      <path class="cap-btn" d="M0 -8 L8 0 L0 8 L-8 0Z" fill="#c9f5ec" stroke="#101a30" stroke-width="3" stroke-linejoin="round"/>
    </svg>`;
  const escHtml = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const wait = ms => new Promise(r => setTimeout(r, ms));

  const html = text => `<div class="cap wait">
    <div class="cap-stage" aria-hidden="true">
      <div class="cap-ball">${ball("cap-gray")}${ball("cap-color")}</div>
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
    await wait(ok ? 1700 : 1100);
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

  /* ---------- al abrir o refrescar la página ---------- */
  const SPLASH_MS = 1500;   // lo que tarda en pintarse (no espera a nada: los mazos ya están en el navegador)
  async function splash(el, text) {
    if (!el) return;
    el.innerHTML = html(text);
    el.addEventListener("click", () => el.remove());   // un clic se la salta
    const cap = el.firstElementChild, steps = 6;
    progress(cap, 0);
    for (let i = 1; i <= steps; i++) { await wait(SPLASH_MS / steps); progress(cap, i / steps); }
    await wait(400);                                    // deja ver la cápsula completa
    el.classList.add("out");
    await wait(300);
    el.remove();
  }

  return { splash, html, progress, finish, start, step: (p, text) => progress(current(), p, text), end, close };
})();
