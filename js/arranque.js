// Lo que pasa al abrir la página. Va al final
"use strict";

/* ---------- arranque ---------- */
applyStatic();
Captura.splash($("#splash"), t("splash"));
load();
render();
showRate();
const setsReady = loadSets();
setsReady.then(renderAuto);   // ya con símbolo y siglas de cada expansión
showSaveState();
restoreHandle();
loadRates().then(() => { renderAuto(); refreshPrices(false); });
showAlerts();
window.addEventListener("storage", e => { if (e.key === KEY) syncTabs(); });
window.addEventListener("pageshow", syncTabs);
document.addEventListener("visibilitychange", () => { if (!document.hidden) syncTabs(); });   // en celular las pestañas se congelan y no se enteran antes
