# Mis Mazos Pokémon

Página para armar mazos de Pokémon TCG, marcar las cartas que ya tienes y ver cuánto te falta, con fotos y precios en pesos mexicanos.

**Úsala aquí:** https://essaulpr.github.io/mis-mazos-pokemon/

## Qué hace

- **Varios mazos**: crea, duplica, renombra y borra mazos. Cada uno muestra cuántas cartas tienes, cuántas faltan, cuánto cuesta lo que falta y cuánto vale el mazo completo. Junto a su nombre sale la foto de una carta para reconocerlo rápido; cámbiala con “Cambiar imagen”, por una del mazo o buscando cualquier otra (no se agrega al mazo).
- **Buscador con fotos**: escribe el nombre (en inglés o español) y, mejor, el número completo: `Pikachu 029/128`. También funciona con solo el número completo, y hay botones para las Energías básicas. También puedes filtrar, por ejemplo, por expansión o por la letra de regulación (H, I, J…), que se elige de una lista, de la más nueva a la más vieja. El color dice si vale en torneos Estándar (🟢 vale, 🟡 es la siguiente en salir, 🔴 ya no vale) y el botón “i” lo explica.
- **Contador por carta**: con los botones − y + marcas cuántas ya tienes. Toca la foto para verla en grande.
- **Precios que se actualizan solos**: se revisan cada 24 horas, o cuando presionas “↻ Actualizar precios”. Se usa el precio de mercado de TCGplayer (en dólares) convertido a pesos con el tipo de cambio del día. Si una carta no tiene precio, puedes ponerlo a mano.
- **Avisos de reglas**: te avisa si el mazo no tiene 60 cartas o si pasas de 4 copias con el mismo nombre (las Energías básicas no cuentan).
- **Lista de compras**: lo que te falta separado por mazo (toca uno para ver el detalle), el total de todos y el valor aproximado de cada mazo. El mazo de ejemplo no se cuenta.
- **Español / English**: con los botones ES y EN de arriba cada quien elige el idioma, y se queda guardado. Los textos están en `js/i18n.js`; para agregar otro idioma, copia el bloque `en` y tradúcelo.
- **Guardar, exportar e importar**:
  - Todo se guarda solo en el navegador.
  - **Guardar copia** descarga un archivo con todos tus mazos. Para recuperarlos, usa **Importar**.
  - **Exportar lista** saca la lista como la escribe Pokémon TCG Live, para importarla en el juego o aquí mismo. Eliges qué cartas: **Todas**, **Me faltan** (solo las copias que faltan) o **Ya tengo**; empieza con el filtro que estás viendo.
  - **Importar** acepta una lista o una copia guardada, y antes de guardar te enseña qué tienes y qué te falta de cada mazo. Si lo agregas como mazo nuevo, ahí mismo puedes ponerle nombre y descripción. También marcas cuáles ya tienes: todas de una vez, o tocando cada carta para pasarla de “Lo que te falta” a “Lo que tienes” y al revés.
  - **Guardado automático** (solo aparece en Chrome y Edge de computadora) guarda cada cambio en un archivo de tu computadora.

## Formato de la lista

Una carta por línea: **cuántas + nombre en inglés + número completo**. La primera línea puede ser el nombre del mazo.

```
Mi mazo
2 Pecharunt ex 039/064
1/2 Mew ex 066/128
4 Nest Ball 181/198 Scarlet & Violet
8 Basic Lightning Energy
```

- `2` es cuántas necesitas; `1/2` es “tengo 1 de 2”.
- El número completo (`039/064`) casi siempre basta para saber qué carta es. La expansión es opcional, con su nombre o sus siglas (`SFA`; están en `js/siglas.js`).
- También entiende las listas de Pokémon TCG Live (`4 Nest Ball SVI 181`), tal como las copia el juego. Las líneas como `Pokémon: 21` se ignoran, igual que la marca `PH` del final.
- La cantidad también puede ir al final o con letra (`Pikachu x2`, `dos pikachu`), y `tengo 3 eevee` las marca como tuyas.
- Si un nombre trae un error de dedo (`charizrd`), se usa el más parecido y te avisa para que lo revises.
- Si no pones cantidad, cuenta como 1. Si la primera línea puede ser el nombre del mazo o una carta, Importar te deja cambiarlo.
- Si la lista no dice cuántas tienes, puedes marcar todas como “Ya las tengo” antes de importar.
- Las Energías básicas sin número usan la versión más barata.
- Si varias cartas pueden ser la de la lista, Importar enseña las fotos para elegir. Si el número o la expansión no cuadran, avisa.

## Formato JSON (avanzado)

La página ya no lo menciona, pero Importar lo sigue aceptando.

Solo necesitas el nombre del mazo y, por carta, el nombre en inglés y cuántas necesitas y tienes. La página busca sola el set, el tipo, la foto y el precio.

```json
{
  "mazo": "Mi mazo de ejemplo",
  "notas": "Pikachu ex llena la banca",
  "cartas": [
    { "nombre": "Pikachu ex", "numero": "053", "necesito": 3, "tengo": 1 },
    { "nombre": "Ultra Ball", "necesito": 4, "tengo": 0 },
    { "nombre": "Nest Ball", "set": "Scarlet & Violet", "necesito": 4, "tengo": 2, "nota": "Pone un Básico en la banca" },
    { "nombre": "Basic Lightning Energy", "necesito": 8, "tengo": 5 }
  ]
}
```

| Campo | ¿Obligatorio? | Para qué |
|---|---|---|
| `mazo` | Sí | Nombre del mazo |
| `notas` | No | Lo que quieras recordar del mazo |
| `cartas` | Sí | La lista de cartas |
| `nombre` | Sí | Nombre de la carta en inglés, como viene impreso |
| `numero` | No | El número de abajo (`053` o `053/128`). Ayuda a elegir la versión exacta |
| `set` | No | Nombre del set, si hay varias versiones con el mismo número |
| `necesito` | No (1) | Cuántas copias lleva el mazo |
| `tengo` | No (0) | Cuántas ya tienes |
| `nota` | No | Nota de la carta |
| `precio` | No | Precio fijo en MXN si no quieres el automático |

- También acepta los mismos campos en inglés: `deck`, `notes`, `cards`, `name`, `number`, `set`, `need`, `have`, `note`, `price`.
- Para varios mazos en un archivo: `{ "mazos": [ {...}, {...} ] }`.
- El archivo que descarga “Guardar copia” es JSON, trae más datos (fotos, precios guardados) y también se puede importar.

Ejemplos listos para importar:

- `data/ejemplo-importar.json`: el ejemplo sencillo de arriba.
- `data/desfile-de-pikachu.json`: el mazo de ejemplo (“Ejemplo: Desfile de Pikachu”) completo, de 60 cartas.

## Cómo usarla

No necesita instalar nada: son archivos estáticos.

- **En GitHub Pages**: en el repositorio entra a *Settings → Pages*, elige la rama `main` y la carpeta `/ (root)`. Quedará en `https://TU-USUARIO.github.io/NOMBRE-DEL-REPO/`.
- **En tu computadora**: abre `index.html` en el navegador, o mejor sirve la carpeta con `python -m http.server` y entra a `http://localhost:8000`.

## Pendientes

1. **Seguir explorando** ideas y mejoras nuevas.

### Hecho

- **Validar el JSON al importar.** Antes de agregar nada, Importar revisa el archivo y dice qué pasa:
  - Si el JSON está roto, dice en qué línea y columna, señala el lugar y da una pista (falta una coma, sobra una coma, falta cerrar con `}`, comillas simples…).
  - Arregla solo los errores comunes (comillas curvas “ ”, comas de más o de menos, campos sin comillas) y avisa qué cambió.
  - Avisa por carta: campos que no reconoce (con sugerencia, por ejemplo “¿quisiste decir *cantidad*?”), cartas sin nombre, números mal escritos, “tengo” mayor que “necesito”, cartas que no encontró, repetidas, más de 4 copias o un mazo de más de 60.
  - Acepta números escritos con letra (“dos”, “four”).
  - En “Agregar a un mazo que ya tengo”, los mazos donde no caben las cartas salen apagados, con la cuenta de por qué (por ejemplo, 60 + 13 = 73).

## Para seguir trabajando en el proyecto

- [CONTINUAR.md](CONTINUAR.md): por dónde empezar, cómo está ordenado el código y cómo publicar.
- [PLAN.md](PLAN.md): etapas del código. [PENDIENTES.md](PENDIENTES.md): pruebas que faltan.
- Pruebas automáticas: `node --test "pruebas/*.test.mjs"`.
- `js/cartas.json` y `js/nombres.json`: todas las cartas con su tipo (para los filtros) y sus nombres (para el “¿Quisiste decir?”). Se vuelven a crear con `python data/catalogo.py` cuando sale una expansión nueva; mientras tanto la página pide a TCGdex las que falten.

## De dónde salen los datos

- Cartas, fotos y precios: [TCGdex](https://tcgdex.dev), una API gratuita y abierta. Sus precios vienen de TCGplayer (USD) y Cardmarket (EUR).
- Tipo de cambio: [ExchangeRate-API](https://www.exchangerate-api.com) (`open.er-api.com`).

Los precios son de referencia: en tiendas de México pueden variar. Algunas promos todavía no tienen foto en TCGdex.

Pokémon y sus nombres son marcas de Nintendo, Creatures y Game Freak. Este proyecto no está afiliado a ellos.
