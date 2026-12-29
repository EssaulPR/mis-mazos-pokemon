# Avisos de Keepa en Discord: plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Publicar en Discord, en unos 5 minutos, cada alerta de precio que Keepa mande a Gmail.

**Architecture:** La lógica pura (leer el correo, armar el mensaje) vive en un archivo que corre igual en Node y en Apps Script, y ahí van las pruebas. Otro archivo conecta Gmail, Discord y el reloj, y recibe esos servicios como parámetros para probarse con dobles. La lista de cajas va aparte.

**Tech Stack:** Google Apps Script (V8), servicio avanzado Gmail v1, webhook de Discord, `node --test` (Node 22, sin dependencias).

**Spec:** `docs/superpowers/specs/2026-12-29-avisos-keepa-discord-design.md`

## Global Constraints

- Sin dependencias ni `package.json`. Textos, nombres y comentarios en español, como el resto del repo.
- El webhook solo existe en la propiedad del script `DISCORD_WEBHOOK`. Ningún archivo, prueba o registro lo contiene.
- Permisos exactos: `gmail.readonly`, `script.external_request`, `script.scriptapp`. No usar `GmailApp` ni `MailApp`.
- Revisión cada 5 minutos; búsqueda `from:keepa.com newer_than:2d`; máximo 10 envíos por revisión.
- Enlace siempre armado como `https://www.amazon.com.mx/dp/<ASIN>`.
- Mensajes de máximo 2000 caracteres, con `allowed_mentions: { parse: [] }`.

## Review Focus

- Dos alertas en la misma conversación de Gmail: se publican las dos (Tarea 2, por id de mensaje y no por etiqueta).
- Discord falla a media lista: lo enviado no se repite y lo pendiente se reintenta (Tarea 2).
- Remitente que imita a Keepa (`keepa.com.ejemplo.net`): se ignora (Tarea 1).
- Correo sin producto reconocible: se publica con asunto y resumen (Tarea 1).
- Primera ejecución con alertas viejas en Gmail: no inunda el canal (Tarea 2).

## Archivos

| Archivo | Responsabilidad |
|---|---|
| `avisos/Cajas.js` | Lista de cajas: ASIN, nombre y precio máximo |
| `avisos/Logica.js` | Funciones puras: remitente, ASIN, precio, mensaje |
| `avisos/Principal.js` | Gmail, Discord, memoria de enviados e instalación |
| `avisos/appsscript.json` | Permisos, zona horaria y servicio de Gmail |
| `avisos/pruebas/*.test.js` | Pruebas con Node |
| `avisos/README.md` | Guía de instalación paso a paso |

`Cajas.js`, `Logica.js` y `Principal.js` terminan con `if (typeof module !== "undefined") module.exports = { ... };` para poder probarse en Node.

---

### Task 1: Leer el correo y armar el mensaje

**Files:**
- Create: `avisos/Cajas.js`, `avisos/Logica.js`
- Test: `avisos/pruebas/logica.test.js`

**Interfaces:**
- Produces:
  - `CAJAS: { [asin]: { nombre: string, maximo: number } }`, vacío al inicio, con un ejemplo comentado
  - `esDeKeepa(from: string): boolean`
  - `sacarAsin(texto: string): string | null`
  - `armarMensaje(correo, cajas, ahora: number): { content: string, allowed_mentions: { parse: [] } }`
  - `correo = { id: string, from: string, asunto: string, resumen: string, texto: string, fecha: number }`, con `fecha` y `ahora` en milisegundos

- [ ] **Step 1: Escribir las pruebas**

```js
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { esDeKeepa, sacarAsin, armarMensaje } = require("../Logica.js");

const correo = { id: "1", from: "Keepa <x@keepa.com>", asunto: "Alerta de precio", resumen: "Bajó a $ 1,099.00",
  texto: "https://keepa.com/#!product/11-B0H78BB9TY", fecha: 0 };
const cajas = { B0H78BB9TY: { nombre: "ETB 30th Celebration", maximo: 1300 } };

test("solo acepta remitentes de keepa.com", () => {
  assert.equal(esDeKeepa("Keepa <x@keepa.com>"), true);
  assert.equal(esDeKeepa("x@mail.keepa.com"), true);
  assert.equal(esDeKeepa("x@keepa.com.ejemplo.net"), false);
  assert.equal(esDeKeepa("x@notkeepa.com"), false);
  assert.equal(esDeKeepa('"x@keepa.com" <malo@ejemplo.net>'), false);
});
test("saca el ASIN de enlaces de Amazon México y Keepa", () => {
  assert.equal(sacarAsin("https://www.amazon.com.mx/Pokemon/dp/B0H78BB9TY?tag=x"), "B0H78BB9TY");
  assert.equal(sacarAsin("https://www.amazon.com.mx/gp/product/B0H78BB9TY"), "B0H78BB9TY");
  assert.equal(sacarAsin("https://keepa.com/#!product/11-B0H78BB9TY"), "B0H78BB9TY");
  assert.equal(sacarAsin("https://keepa.com/#!product/1-B0H78BB9TY"), null); // 1 = Estados Unidos
  assert.equal(sacarAsin("sin enlaces"), null);
});
test("mensaje de una caja conocida", () => {
  const { content, allowed_mentions } = armarMensaje(correo, cajas, 0);
  assert.match(content, /ETB 30th Celebration/);
  assert.match(content, /Tu máximo: \$1,300/);
  assert.match(content, /Bajó a \$ 1,099\.00/);
  assert.match(content, /Vendido por Amazon México/);
  assert.match(content, /https:\/\/www\.amazon\.com\.mx\/dp\/B0H78BB9TY/);
  assert.deepEqual(allowed_mentions, { parse: [] });
});
test("sin producto reconocible usa asunto y resumen", () => {
  const { content } = armarMensaje({ ...correo, texto: "" }, cajas, 0);
  assert.match(content, /Alerta de precio/);
  assert.match(content, /Bajó a \$ 1,099\.00/);
  assert.doesNotMatch(content, /amazon\.com\.mx\/dp/);
});
test("avisa si la alerta tiene más de 60 minutos", () => {
  assert.doesNotMatch(armarMensaje(correo, cajas, 60 * 60000).content, /quizá ya se agotó/);
  assert.match(armarMensaje(correo, cajas, 61 * 60000).content, /quizá ya se agotó/);
});
test("nunca pasa de 2000 caracteres y conserva el enlace", () => {
  const { content } = armarMensaje({ ...correo, resumen: "a".repeat(5000) }, cajas, 0);
  assert.ok(content.length <= 2000);
  assert.match(content, /dp\/B0H78BB9TY/);
});
```

- [ ] **Step 2: Comprobar que fallan**

Run: `node --test avisos/pruebas/logica.test.js`
Expected: FAIL, `Cannot find module '../Logica.js'`

- [ ] **Step 3: Implementar `Cajas.js` y `Logica.js`**

Si `from` trae `<...>`, `esDeKeepa` valida solo lo que va dentro de los últimos. El resumen se recorta a 500 caracteres. Texto del mensaje:

```
🔔 **{nombre de la caja, o el asunto}**
{resumen}
Tu máximo: ${maximo}                                    ← solo si la caja está en la lista
⏱️ Llegó hace {n} min: quizá ya se agotó                ← solo con más de 60 minutos
Antes de pagar, revisa que diga "Vendido por Amazon México".
{enlace}                                                ← solo si hay ASIN
```

- [ ] **Step 4: Comprobar que pasan**

Run: `node --test avisos/pruebas/logica.test.js`
Expected: 6 pruebas, 0 fallas

- [ ] **Step 5: Commit** `git add avisos && git commit -m "Avisos: lee la alerta de Keepa y arma el mensaje"`

### Task 2: Revisar Gmail y publicar sin repetir ni perder

**Files:**
- Create: `avisos/Principal.js`, `avisos/appsscript.json`
- Test: `avisos/pruebas/principal.test.js`

**Interfaces:**
- Consumes: `CAJAS`, `esDeKeepa`, `armarMensaje` (Tarea 1). En Node se cargan con `require`; en Apps Script ya son globales.
- Produces:
  - `procesar({ correos, enviados, publicar, guardar, cajas, ahora }): { publicados: number, fallas: number }`
    - `correos: correo[]`; `enviados: { [id]: fecha }`; `publicar(mensaje): number` devuelve el código HTTP; `guardar(enviados): void`
  - Funciones que se ejecutan en Apps Script: `instalar()`, `probar()`, `revisar()`, `desinstalar()`

- [ ] **Step 1: Escribir las pruebas de `procesar`**

```js
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { procesar } = require("../Principal.js");

const DIA = 86400000;
const nuevo = (id, extra) => ({ id, from: "x@keepa.com", asunto: "Alerta " + id, resumen: "", texto: "", fecha: 10 * DIA, ...extra });
function correr(correos, codigos = [], enviados = {}) {
  const mensajes = [], guardados = [];
  const r = procesar({ correos, enviados, cajas: {}, ahora: 10 * DIA,
    publicar: m => { mensajes.push(m); return codigos[mensajes.length - 1] ?? 204; },
    guardar: e => guardados.push(Object.keys(e)) });
  return { r, mensajes, enviados, guardados };
}

test("publica cada mensaje una sola vez y guarda después de cada envío", () => {
  const a = correr([nuevo("a"), nuevo("b")]);
  assert.deepEqual(a.r, { publicados: 2, fallas: 0 });
  assert.deepEqual(a.guardados.slice(0, 2), [["a"], ["a", "b"]]);
  assert.equal(correr([nuevo("a"), nuevo("b")], [], a.enviados).mensajes.length, 0);
});
test("con 429 se detiene y deja lo pendiente para después", () => {
  const { r, mensajes, enviados } = correr([nuevo("a"), nuevo("b"), nuevo("c")], [204, 429]);
  assert.deepEqual(r, { publicados: 1, fallas: 1 });
  assert.equal(mensajes.length, 2);
  assert.deepEqual(Object.keys(enviados), ["a"]);
});
test("un 400 no bloquea a los demás", () => {
  const { r, enviados } = correr([nuevo("a"), nuevo("b")], [400, 204]);
  assert.deepEqual(r, { publicados: 1, fallas: 1 });
  assert.deepEqual(Object.keys(enviados), ["b"]);
});
test("ignora remitentes que no son Keepa", () => {
  assert.equal(correr([nuevo("a", { from: "x@keepa.com.ejemplo.net" })]).mensajes.length, 0);
});
test("máximo 10 envíos por revisión, primero los más recientes", () => {
  const { mensajes } = correr(Array.from({ length: 15 }, (_, i) => nuevo("m" + i, { fecha: 10 * DIA - i })));
  assert.equal(mensajes.length, 10);
  assert.match(mensajes[0].content, /Alerta m0/);
});
test("olvida los enviados de hace más de 3 días", () => {
  const { enviados } = correr([], [], { viejo: 6 * DIA, reciente: 8 * DIA });
  assert.deepEqual(Object.keys(enviados), ["reciente"]);
});
```

- [ ] **Step 2: Comprobar que fallan**

Run: `node --test avisos/pruebas/principal.test.js`
Expected: FAIL, `Cannot find module '../Principal.js'`

- [ ] **Step 3: Implementar `procesar`**

2xx cuenta como publicado. 400 cuenta como falla y sigue. Cualquier otro código cuenta como falla y termina la revisión. Modifica `enviados` directamente y llama a `guardar` después de cada éxito y al limpiar.

- [ ] **Step 4: Comprobar que pasan**

Run: `node --test avisos/pruebas/*.test.js`
Expected: 12 pruebas, 0 fallas

- [ ] **Step 5: Implementar la conexión con Google**

- `revisar()`: toma `LockService.getScriptLock()` con `tryLock(0)` y sale si está ocupado. Lista con `Gmail.Users.Messages.list("me", { q, maxResults: 50 })` y pide con `get` solo los que no están en `enviados`. Si hubo fallas, al final lanza un error sin incluir la dirección del webhook, para que Google lo reporte.
- Cuerpo del correo: recorre `payload.parts` y junta `text/plain` y `text/html`. `body.data` puede llegar como arreglo de bytes o como texto base64url; acepta ambos.
- `enviados` se guarda como JSON en la propiedad `ENVIADOS`.
- `publicar`: `UrlFetchApp.fetch` con `muteHttpExceptions: true`. Una excepción de red cuenta como código 0.
- `instalar()`: exige que `DISCORD_WEBHOOK` empiece con `https://discord.com/api/webhooks/`, marca como enviados los correos actuales, borra los activadores previos de `revisar` y crea uno con `everyMinutes(5)`.
- `probar()`: publica "✅ Los avisos de cajas ya funcionan" y lanza un error si no recibe 2xx.
- `desinstalar()`: borra los activadores de `revisar`.
- `appsscript.json`: `runtimeVersion: "V8"`, `timeZone: "America/Mexico_City"`, los 3 permisos con su URL completa `https://www.googleapis.com/auth/...` y el servicio avanzado `{ "userSymbol": "Gmail", "serviceId": "gmail", "version": "v1" }`.

- [ ] **Step 6: Verificar**

Run: `node --test avisos/pruebas/*.test.js && node -e 'JSON.parse(require("fs").readFileSync("avisos/appsscript.json"))' && ! grep -rnE "GmailApp|MailApp|webhooks/[0-9]" avisos`
Expected: 12 pruebas, 0 fallas y nada impreso por `grep`

- [ ] **Step 7: Commit** `git add avisos && git commit -m "Avisos: revisa Gmail cada 5 minutos y publica en Discord"`

### Task 3: Guía e instalación real

**Files:**
- Create: `avisos/README.md`
- Modify: `README.md` (una línea en "Qué hace" con enlace a la guía)

**Interfaces:**
- Consumes: `instalar()`, `probar()`, `desinstalar()` (Tarea 2)

- [ ] **Step 1: Escribir la guía**, para alguien que no programa, en este orden:
  1. Keepa: elegir Amazon México, crear la alerta sobre el precio **Amazon** (no "Nuevo") y activar correo y app o Telegram.
  2. Discord: crear el webhook del canal. Advertir que es secreto y cómo borrarlo si se filtra.
  3. Google: crear el proyecto en script.google.com, mostrar `appsscript.json` y pegar los 4 archivos.
  4. Guardar `DISCORD_WEBHOOK` en Propiedades del script.
  5. Ejecutar `probar` y luego `instalar`. Explicar la pantalla de "app no verificada" y qué permisos deben aparecer.
  6. Agregar o quitar cajas en `Cajas.js`, y dónde está el ASIN en el enlace de Amazon.
  7. Si deja de avisar: Ejecuciones, errores 429, webhook borrado y `desinstalar`.
- [ ] **Step 2: Prueba real (la hace el dueño de la cuenta).** `probar()` publica en Discord. Después de `instalar()`, una alerta de Keepa con un máximo mayor al precio actual llega a Discord en menos de 10 minutos y una sola vez.
- [ ] **Step 3: Confirmar el remitente.** Si la alerta real no viene de `keepa.com`, corregir `esDeKeepa`, la búsqueda y sus pruebas.
- [ ] **Step 4: Commit** `git add README.md avisos && git commit -m "Avisos: guía de instalación"`

### Task 4: Precio y comparación con el máximo

Empieza cuando haya un correo real de Keepa. Hasta entonces, el precio se ve en el resumen.

**Files:**
- Create: `avisos/pruebas/correo-keepa.txt` (el correo real, sin nombre, dirección ni enlaces personales)
- Modify: `avisos/Logica.js`, `avisos/pruebas/logica.test.js`

**Interfaces:**
- Produces: `sacarPrecio(texto: string): number | null`, que `armarMensaje` usa con `correo.texto`

- [ ] **Step 1: Escribir las pruebas.** `sacarPrecio` sobre la muestra devuelve el precio **actual** que se ve en el correo, no el deseado ni el anterior; con `"sin precio"` devuelve `null`. En `armarMensaje`: con precio menor o igual al máximo aparece `✅ Dentro de tu máximo`; con uno mayor, `⚠️ Arriba de tu máximo`; sin precio, ninguno de los dos.
- [ ] **Step 2: Comprobar que fallan.** Run: `node --test avisos/pruebas/logica.test.js`. Expected: FAIL, `sacarPrecio is not a function`
- [ ] **Step 3: Implementar `sacarPrecio`** a partir del texto que rodea al precio actual en la muestra. Si hay duda entre dos precios, devuelve `null`.
- [ ] **Step 4: Comprobar que pasan.** Run: `node --test avisos/pruebas/*.test.js`. Expected: 0 fallas
- [ ] **Step 5: Commit** `git add avisos && git commit -m "Avisos: compara el precio con tu máximo"`
