# Continuar el proyecto en otro chat

Lee este archivo primero. Resume qué es la página, cómo está hecho el código, qué ya se hizo y cómo trabajar.

**Después lee, en este orden:**

1. [PLAN.md](PLAN.md): situación del proyecto y etapas del código. Siempre, antes de proponer cambios.
2. [PENDIENTES.md](PENDIENTES.md): pruebas que faltan. Cuando toque probar.
3. [README.md](README.md): qué hace la página y qué formatos acepta Importar. Si vas a tocar Importar o a explicar la página.

## Qué es

**Mis Mazos Pokémon**: armar mazos de Pokémon TCG, marcar las cartas que ya se tienen y ver cuánto cuestan las que faltan, en pesos mexicanos.

- Página: https://essaulpr.github.io/mis-mazos-pokemon/ (GitHub Pages publica la rama `main`).
- HTML, CSS y JavaScript sin instalación ni compilación. Español por defecto, y también inglés.
- Sin cuentas, servidor propio ni base de datos: los mazos viven en el navegador de cada persona.

## Reglas para trabajar

- Hablar en español sencillo: quien lleva el proyecto no es programador.
- **No cambiar la clave `mis-mazos-v1` ni su formato sin migración: se perderían los mazos de quienes ya usan la página.** Tampoco editar `pruebas/guardado-v1.json`: es el ejemplo de cómo se guarda hoy.
- Subir primero a la rama de trabajo `claude/clever-fermi-mrbhms` y **preguntar antes de publicar en `main`**.
- Probar cada cambio en tamaño de celular y de computadora, en los dos idiomas.
- No probar en la página publicada: ese navegador tiene mazos reales. Usar `python -m http.server` y otro puerto.
- Todo texto nuevo va en `es` y `en`, en `js/i18n.js`.
- Todo dato que venga de una lista, un archivo o internet pasa por `esc()` antes de ponerse en la página.
- En textos para otras personas se dice "lista", no "JSON".
- El logo y la cápsula de la animación son dibujos originales: no cambiarlos sin que lo pidan.

## Cómo está ordenado el código

`index.html` carga los archivos en orden; todos comparten sus funciones, sin `import`. Si creas un archivo, agrégalo ahí.
**`datos/` nunca usa nada de `pantalla/`** (una prueba lo revisa).

| Archivo | Qué hace |
|---|---|
| `js/i18n.js` | Todos los textos, en español e inglés |
| `js/ejemplo.js`, `js/siglas.js`, `js/captura.js` | Mazo de ejemplo, siglas de expansiones, animación de carga |
| `js/datos/base.js` | Constantes, guardado seguro (`store`) y utilidades |
| `js/datos/idioma.js` | `t("clave")`: el texto en el idioma elegido |
| `js/datos/estado.js` | Los mazos (`db`) y lo que se ve (`ui`): abrir, guardar, limpiar datos raros, juntar dos pestañas |
| `js/datos/tcgdex.js` | Lo que se pide a internet: tipo de cambio, precios, expansiones, búsqueda |
| `js/datos/catalogo.js` | Todas las cartas, tipos, etapas y clases para filtrar |
| `js/datos/cuentas.js` | Totales, avisos de las reglas, lista de compras y textos para copiar |
| `js/datos/importar-datos.js` | Revisa una copia o un JSON |
| `js/datos/listas.js` | Lee una lista escrita por una persona |
| `js/datos/buscar-cartas.js` | Encuentra cada carta de una lista importada, y lo que se escribe en un buscador (`findCards`) |
| `js/pantalla/mazo.js`, `compras.js` | El mazo abierto y la lista de compras |
| `js/pantalla/portada.js` | La imagen de cada mazo en la lista y la ventana para elegirla |
| `js/pantalla/buscador.js`, `carta.js` | Buscar carta, y editarla o cambiar su versión |
| `js/pantalla/importar.js`, `exportar.js`, `archivo.js` | Importar, exportar y Guardado automático |
| `js/pantalla/cabecera.js`, `avisos.js`, `ventanas.js`, `precios.js` | Textos fijos e idioma, avisos fijos, mensajes y preguntas, actualizar precios |
| `js/arranque.js` | Lo que pasa al abrir la página |
| `js/cartas.json`, `js/nombres.json` | Catálogo; se regenera con `python data/catalogo.py` |
| `css/styles.css` | Estilos |
| `pruebas/` | Pruebas automáticas |

### Qué se guarda en el navegador

| Clave | Qué es |
|---|---|
| `mis-mazos-v1` | Los mazos. La única que no se puede perder |
| `mis-mazos-v1-danado` | Copia de lo guardado cuando no se pudo leer |
| `mis-mazos-rates`, `mis-mazos-sets-2`, `mis-mazos-lang` | Tipo de cambio, expansiones e idioma |
| IndexedDB `mis-mazos` | El archivo ligado en Guardado automático |

## Cómo probar y publicar

1. `node --test "pruebas/*.test.mjs"` (necesita Node; no instala nada).
2. Si cambió un `.js`, `.css` o `.json`: subir el número de **todos** los `?v=` de `index.html`. Una prueba revisa que coincidan.
3. Probar en el navegador.
4. Subir a la rama de trabajo, preguntar, y publicar en `main`.
5. La página tarda alrededor de un minuto en actualizarse; comprobar que ya trae el `?v=` nuevo.

Cuando salga una expansión: correr `python data/catalogo.py` y, si trae siglas nuevas, agregarlas en `js/siglas.js`.

## Qué se ha hecho

- Importar y exportar con **listas de texto**; el JSON sigue funcionando por dentro. También en el formato de **Pokémon TCG Live**, que es el del ejemplo de Importar. Exportar solo usa ese formato; “Copiar mazo completo” sí dice cuántas se tienen (`1/2 Mew ex`).
- Al importar se marca qué cartas ya se tienen, todas de una vez o tocando cada una.
- Mejoras y correcciones de dos pruebas de usuario nuevo.
- **Buscador**: todas las cartas en páginas de 50, búsqueda por nombre o número, filtros por clase de carta, tipo, etapa (Básico, Fase 1, Fase 2), clase (ex, Mega, V, VMAX, VSTAR, GX…), expansión y letra de regulación (una lista con “Todas” y las letras que hay, de nueva a vieja y con color según valgan en Estándar, y un botón “i” que la explica en un globo flotante; al elegir una, el filtro de expansión vuelve a “Todas las expansiones con H” y muestra solo los años y expansiones donde sale); resultados y expansiones separados por año.
- La **expansión** se ve en cada carta.
- **Revisión del código** por un agente experto; de ahí salió PLAN.md.
- **Etapa 1, proteger los mazos**: dos pestañas abiertas, datos dañados, navegador lleno o bloqueado, notas a medio escribir y archivos raros.
- **Etapa 2, dividir el código**: `js/app.js` ya no existe; ahora son los archivos de la tabla.
- **Marcar cartas sin que la página salte**: tocar + o − ya no vuelve a crear todo el mazo; solo cambia lo distinto.
- **Nombre y descripción al importar**, cuando el mazo se crea como nuevo. La descripción se guarda en las notas del mazo.
- **Imagen de cada mazo** en la lista: sale sola y se puede cambiar. La ventana tiene dos pestañas: “Del mazo” y “Buscar otra”, para usar cualquier carta aunque no esté en el mazo.
- **Segunda revisión del código** por un agente experto, sobre todo lo anterior; lo que encontró ya está corregido.

## En qué quedó (1 de enero de 2027)

Todo lo anterior está en la rama de trabajo, con `?v=20270117`. En `main` está `?v=20270116`: falta publicar el orden y el color de las letras. Lo siguiente, si se pide:

1. Confirmar con quien lleva el proyecto que ya no salta al tocar + o −. Ya probó la página y le gustó, pero no mencionó el salto en particular; no se pudo reproducir en Chrome de computadora y se corrigió la causa probable.
2. La etapa 4 de PLAN.md (mejoras que no urgen) y el `?v=` automático de la etapa 3.
3. Las pruebas de PENDIENTES.md, empezando por celular real.

## Cosas que conviene saber

- **Cada año hay que cambiar una letra:** `OLDEST_LEGAL` en `js/datos/catalogo.js` es la letra más vieja que vale en Estándar (sale 🟡; las anteriores 🔴, las siguientes 🟢). Desde el 10 de abril de 2026 valen H, I y J. Cuando salga la H, se pone `"I"`. Al 1 de enero de 2027 no había fecha oficial; los últimos dos cambios fueron en abril.
- `liveDeck()` (en `cuentas.js`) escribe la lista como Pokémon TCG Live: en inglés, siglas de `siglas.js`, número sin ceros y, junto a cada título, cuántas cartas **distintas** hay. `pruebas/lista-live.txt` es una exportación real del juego: leerla y volver a exportarla debe dar el mismo texto.
- Las siglas de las promos salen como `PR-SV`; no se ha comprobado con el juego.
- En `mazo.js`, `renderDeck()` y `renderSide()` comparan lo nuevo con lo que ya se ve y cambian solo lo distinto (`patch`). Después de tocar una carta se usa `renderAt(uid)`, que la deja en el mismo lugar de la pantalla. No volver a `main.innerHTML = …` para el mismo mazo: regresaría el salto.
- La imagen elegida se guarda en `cover`, un dato **opcional** del mazo con la dirección de la foto en TCGdex (`isCover` la revisa). Sin él, `deckCover()` escoge una: primero un Pokémon especial. No hizo falta migración. Elegir una imagen nunca cambia las cartas.
- `findCards()` y `likeQueries()` los usan los dos buscadores, el de agregar cartas y el de la imagen. Un cambio ahí afecta a los dos.
- Al reemplazar un mazo con una lista se conservan sus notas y su imagen, porque una lista no las trae.
- En `importar.js`, lo que se escribe al importar vive en `d._new` y solo se aplica al crear un mazo nuevo (`nameNew`); al sumar a otro mazo o reemplazarlo no se usa. Todo lo que empieza con `_` se borra antes de guardar.
- TCGdex no da la etapa de unas 900 cartas (casi todas GX); `catalogo.py` la deduce de la misma especie. Acierta cerca del 98 %.
- La letra de regulación viene en `cartas.json`, quinto dato de cada expansión: un texto con una letra por carta, en el mismo orden (espacio = sin letra). Hay de la D a la J. TCGdex no la da en casi ninguna Energía básica ni en unas pocas cartas desde 2020. Cuando salga una letra después de la M, agregarla en `MARKS` de `data/catalogo.py` y `js/datos/catalogo.js`.
- Pokémon TCG Pocket se excluye: no son cartas de papel.
- Si dos pestañas cambian **el mismo dato** de la misma carta, gana la última que guarda. Lo demás se junta.
- Quien tenga abierta una pestaña con una versión anterior a la etapa 1 no tiene esa protección hasta recargar.

**Al terminar un trabajo**, actualizar este archivo, PLAN.md y PENDIENTES.md.
