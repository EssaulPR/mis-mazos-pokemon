// Mensajes, preguntas, copiar y descargar
"use strict";

let toastT;
function toast(msg, ms = 2600) {
  const el = $("#toast");
  el.textContent = msg;
  // como popover queda encima de cualquier ventana abierta; se vuelve a abrir para subir otra vez al frente
  if (el.showPopover) { if (el.matches(":popover-open")) el.hidePopover(); el.showPopover(); }
  el.classList.add("show");
  clearTimeout(toastT);
  if (ms) toastT = setTimeout(() => { el.classList.remove("show"); if (el.hidePopover) toastT = setTimeout(() => el.hidePopover(), 250); }, ms);
}

async function copy(text) {
  try { await navigator.clipboard.writeText(text); toast(t("copied")); }
  catch { ask({ title: t("copyTitle"), input: text, buttons: [{ label: t("close"), value: null, cls: "primary" }] }); }
}

/* ---------- ventanas propias (confirm/prompt del navegador pueden estar bloqueados) ---------- */
function ask({ title, text = "", input = null, buttons }) {
  return new Promise(resolve => {
    const dlg = $("#dlgAsk");
    $("#askTitle").textContent = title;
    $("#askText").textContent = text;
    $("#askText").hidden = !text;
    const inp = $("#askInput");
    inp.hidden = input == null;
    inp.value = input ?? "";
    $("#askButtons").innerHTML = buttons.map((b, i) =>
      `<button type="button" class="btn ${b.cls || ""}" data-i="${i}">${esc(b.label)}</button>`).join("");
    let done = false;
    const finish = v => { if (done) return; done = true; dlg.close(); resolve(v); };
    $("#askButtons").onclick = e => {
      const b = e.target.closest("[data-i]"); if (!b) return;
      const def = buttons[+b.dataset.i];
      finish(def.value === "input" ? inp.value.trim() || null : def.value);
    };
    inp.onkeydown = e => { if (e.key === "Enter") { e.preventDefault(); const ok = buttons.find(b => b.value === "input"); if (ok) finish(inp.value.trim() || null); } };
    dlg.onclose = () => finish(null);
    dlg.showModal();
    (input != null ? inp : $("#askButtons button:last-child")).focus();
    if (input != null) inp.select();
  });
}
const askConfirm = (title, text, okLabel, danger = false) =>
  ask({ title, text, buttons: [{ label: t("cancel"), value: false, cls: "ghost" }, { label: okLabel || t("yes"), value: true, cls: danger ? "danger-solid" : "primary" }] }).then(Boolean);
const askText = (title, text, def) =>
  ask({ title, text, input: def, buttons: [{ label: t("cancel"), value: null, cls: "ghost" }, { label: t("accept"), value: "input", cls: "primary" }] });
const notify = (title, text) => ask({ title, text, buttons: [{ label: t("ok"), value: true, cls: "primary" }] });

/* ---------- descargar ---------- */
function download(name, data) {   // un texto se guarda tal cual; lo demás, como JSON
  const blob = typeof data === "string" ? new Blob([data], { type: "text/plain;charset=utf-8" })
    : new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
const exportData = decks => ({ app: "mis-mazos-pokemon", version: 1, exportedAt: new Date().toISOString(), decks });
