// Guardado automático en un archivo (Chrome y Edge de computadora)
"use strict";

/* ---------- guardado automático en un archivo (Chrome / Edge de computadora) ---------- */
const FS_OK = "showSaveFilePicker" in window;
$("#btnFile").hidden = !FS_OK;
let fileHandle = null, fileOk = false, fileTimer;
function saveFileSoon() { clearTimeout(fileTimer); fileTimer = setTimeout(writeLinkedFile, 700); }

function idb(mode, fn) {
  return new Promise((res, rej) => {
    const r = indexedDB.open("mis-mazos", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("kv");
    r.onerror = () => rej(r.error);
    r.onsuccess = () => {
      const tx = r.result.transaction("kv", mode), st = tx.objectStore("kv");
      const q = fn(st);
      tx.oncomplete = () => res(q?.result);
      tx.onerror = () => rej(tx.error);
    };
  });
}
async function restoreHandle() {
  if (!FS_OK) return;
  try {
    fileHandle = await idb("readonly", st => st.get("file")) || null;
    if (fileHandle) fileOk = (await fileHandle.queryPermission({ mode: "readwrite" })) === "granted";
  } catch { fileHandle = null; }
  showSaveState();
}
async function writeLinkedFile() {
  if (!fileHandle || !fileOk) return;
  try {
    const w = await fileHandle.createWritable();
    await w.write(JSON.stringify(exportData(db.decks), null, 2));
    await w.close();
    showSaveState(true);
  } catch (e) { fileOk = false; showSaveState(); console.warn(e); }
}
function showSaveState(justWrote) {
  const el = $("#saveState");
  if (fileHandle && fileOk) el.textContent = t("saving", { name: fileHandle.name }) + (justWrote ? t("savedAt", { time: new Date().toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" }) }) : "");
  else if (fileHandle) el.textContent = t("disconnected", { name: fileHandle.name });
  else el.textContent = t("savedLocal");
}
$("#btnFile").onclick = async () => {
  if (fileHandle && !fileOk) {
    fileOk = (await fileHandle.requestPermission({ mode: "readwrite" })) === "granted";
    if (fileOk) { await writeLinkedFile(); toast(t("fileReconnected")); }
    return showSaveState();
  }
  const choice = await ask({
    title: t("fileTitle"),
    text: (fileHandle ? t("fileNow", { name: fileHandle.name }) : "") + t("fileText"),
    buttons: [
      ...(fileHandle ? [{ label: t("fileStop"), value: "3", cls: "ghost" }] : []),
      { label: t("fileOpen"), value: "2" },
      { label: t("fileCreate"), value: "1", cls: "primary" },
    ],
  });
  try {
    if (choice === "1") {
      fileHandle = await showSaveFilePicker({ suggestedName: "mis-mazos.json", types: [{ description: "JSON", accept: { "application/json": [".json"] } }] });
      fileOk = true; await idb("readwrite", st => st.put(fileHandle, "file")); await writeLinkedFile();
      toast(t("fileLinked", { name: fileHandle.name }));
    } else if (choice === "2") {
      const [h] = await showOpenFilePicker({ types: [{ description: "JSON", accept: { "application/json": [".json"] } }] });
      const text = await (await h.getFile()).text();
      const data = JSON.parse(text);
      if (!Array.isArray(data.decks)) throw new Error(t("noDecksFile"));
      const decks = data.decks.map(d => normalizeDeck(d)).filter(Boolean);   // primero se lee todo; el archivo se liga solo si salió bien
      if (data.decks.length && !decks.length) throw new Error(t("noDecksFile"));
      if (!await askConfirm(t("loadQ", { name: h.name }), t("loadText", { n: decks.length }), t("load"))) return;
      db.decks = parseDb(JSON.stringify({ decks })).decks; ui.current = db.decks[0]?.id || null; ui.view = "deck";
      fileHandle = h;
      fileOk = (await h.requestPermission({ mode: "readwrite" })) === "granted";
      await idb("readwrite", st => st.put(h, "file"));
      save(); render(); refreshPrices(false);
      toast(t("loadedFrom", { name: h.name }));
    } else if (choice === "3" && fileHandle) {
      fileHandle = null; fileOk = false; await idb("readwrite", st => st.delete("file")); toast(t("fileUnlinked"));
    }
  } catch (e) { if (e.name !== "AbortError") notify(t("failed"), e.message); }
  showSaveState();
};
