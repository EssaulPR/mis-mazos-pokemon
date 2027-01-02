// Descuidos fáciles al cambiar la página
import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { leer, scripts, abrir } from "./cargar.mjs";

test("todos los archivos llevan la misma ?v= y cada .js está en index.html", () => {
  const v = new Set([...leer("index.html").matchAll(/\?v=(\d+)/g)].map(m => m[1]));
  assert.equal(v.size, 1, [...v].join(", "));
  const hay = readdirSync(new URL("../js/", import.meta.url), { recursive: true }).map(f => "js/" + f.replaceAll("\\", "/")).filter(f => f.endsWith(".js"));
  assert.deepEqual(scripts().map(s => s.file).sort(), hay.sort());
});

test("español e inglés tienen los mismos textos y las mismas variables", () => {
  const { es, en } = abrir().plano("I18N");
  assert.deepEqual(Object.keys(es).sort(), Object.keys(en).sort());
  const vars = s => [...new Set([...String(s).matchAll(/\{(\w+)/g)].map(m => m[1]))].sort().join();
  for (const k of Object.keys(es)) assert.equal(vars(es[k]), vars(en[k]), k);
});

test("todo texto que usa el código existe", () => {
  const { es } = abrir().plano("I18N");
  const usados = scripts().flatMap(s => [...leer(s.file).matchAll(/\bt\("([\w.]+)"[,)]/g)].map(m => m[1])).concat([...leer("index.html").matchAll(/data-i18n(?:-\w+)?="([\w.]+)"/g)].map(m => m[1]));
  assert.ok(usados.length > 200);
  assert.deepEqual(usados.filter(k => !(k in es)), []);
});

test("js/datos no usa nada de js/pantalla", () => {
  const de = carpeta => scripts().map(s => s.file).filter(f => f.startsWith(carpeta)), limpio = f => leer(f).replace(/\/\*[\s\S]*?\*\/|(^|\s)\/\/.*$/gm, "");
  const nombres = de("js/pantalla/").flatMap(f => [...leer(f).matchAll(/^(?:async )?(?:function|const|let) (\w+)/gm)].map(m => m[1]));
  assert.ok(nombres.includes("render") && nombres.includes("search"));
  for (const f of de("js/datos/")) {
    const codigo = limpio(f).replace(/^const \$ = .*$/m, "");
    assert.deepEqual(nombres.filter(n => new RegExp(`(?<![\\w.$])${n}[(.]`).test(codigo)), [], f);
    assert.doesNotMatch(codigo, /\$\("|document\.(?!currentScript)/, f);
  }
});
