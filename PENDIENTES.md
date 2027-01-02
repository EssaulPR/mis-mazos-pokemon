# Pendientes

## Pruebas por hacer

En orden de lo que más ayuda:

- [ ] **Celular real**: agregar cartas, filtros, teclado, botones al tacto y pasar los mazos a otro celular con “Guardar copia” e “Importar”.
- [ ] **El salto al tocar + o −**: confirmar en el aparato donde pasaba que la página ya no se va hacia arriba.
- [ ] **Romper la página**: listas enormes, sin internet, TCGdex caído. Ya se probaron datos dañados, copias raras, navegador lleno y dos pestañas.
- [ ] **Abril de 2027**: revisar si la letra H ya salió de Estándar y cambiar `OLDEST_LEGAL` (ver CONTINUAR.md).
- [ ] **Jugador experto**: armar un mazo real de 60 cartas, pegar listas de Pokémon TCG Live, exportar un mazo e importarlo en el juego (sobre todo con promos `PR-SV`), revisar versiones y precios.
- [ ] **Accesibilidad**: usarla solo con teclado, con lector de pantalla, y revisar contraste y tamaño de botones. Opcional: plugin Axe Accessibility.
- [ ] **Velocidad**: carga en un celular lento o con pocos datos.
- [ ] **Seguridad**: que una lista o copia de otra persona no pueda ejecutar código en la página.

Parte que nadie ha probado a fondo: “Guardado automático” escribiendo un archivo de verdad (solo Chrome y Edge de computadora).

## Pruebas hechas

- Usuario nuevo, dos veces. Lo que encontró ya está corregido.
- Automáticas: `node --test "pruebas/*.test.mjs"`. Revisan guardar y abrir mazos, dos pestañas, datos dañados, leer listas, exportar e importar, cuentas, textos en los dos idiomas y el orden del código. Correrlas antes de publicar.
- En el navegador, tamaño de celular y de computadora: “Actualizar precios”, “Duplicar”, “Borrar” mazo, “Quitar ejemplo”, importar un archivo, buscar, filtrar, agregar, editar y cambiar versión; tocar + y − en todas las cartas de un mazo; nombre y descripción al importar (lista, copia con varios mazos, sumar a otro mazo); elegir la imagen de un mazo, entre sus cartas o con el buscador.
