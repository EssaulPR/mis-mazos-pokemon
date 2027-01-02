# Plan del código

Leer antes de cada revisión. Resumen general del proyecto: [CONTINUAR.md](CONTINUAR.md). Pruebas pendientes: [PENDIENTES.md](PENDIENTES.md).

## Situación actual (1 de enero de 2027)

- El proyecto es **local**: no hay cuentas de usuario, servidor propio ni base de datos.
- Todavía **no hay usuarios propios**. La página está publicada en GitHub Pages y se ha pensado en compartirla con conocidos para probarla.
- Los mazos viven solo en el navegador de cada persona (`localStorage`, clave `mis-mazos-v1`). Si se borran ahí, no hay otra copia, salvo la de "Guardar copia".
- Las cartas y los precios vienen de TCGdex; el tipo de cambio, de open.er-api.com.

**Qué significa al decidir**

- Es el momento más barato para reordenar el código: un error afecta a muy poca gente.
- No hacen falta todavía cuentas, base de datos, servidor ni medidas para muchos visitantes.
- Sigue vigente: no cambiar la clave `mis-mazos-v1` ni su formato sin migración. Ya hay mazos reales guardados así.

## Etapas

| # | Etapa | Por qué ahora | Estado |
|---|---|---|---|
| 1 | Proteger los mazos, con pruebas automáticas pequeñas | Le puede pasar al propio dueño | **Hecha** |
| 2 | Dividir `js/app.js` en archivos por tema | Sin usuarios es cuando menos riesgo tiene | **Hecha** |
| 3 | Cambio de `?v=` automático al publicar | Evita olvidos | A medias: la guía ya está en CONTINUAR.md y una prueba revisa que todos los `?v=` coincidan |
| 4 | Ordenar estilos, quitar código repetido, no volver a pedir la búsqueda al filtrar, cambiar de mazo con teclado | Mejora, no urge | Pendiente |

### Etapa 1, qué quedó

- [x] Dos pestañas abiertas: los cambios de las dos se juntan.
- [x] Guardado automático: el archivo se liga solo después de leerlo bien.
- [x] Una carta o un precio con datos raros ya no traba la página, ni al importar ni al abrir.
- [x] Si lo guardado no se puede leer, se aparta una copia y se puede descargar.
- [x] Si no se puede guardar, sale un aviso fijo con “Guardar copia” e “Intentar otra vez”.
- [x] Las notas se guardan mientras se escriben.
- [x] El acabado de la carta se limpia antes de mostrarse.

### Etapa 2, qué quedó

`js/app.js` se dividió en `js/datos/` (calcula y guarda), `js/pantalla/` (dibuja) y `js/arranque.js`. Primero se movió el código sin cambiar ninguna línea y después se separaron los pocos cruces entre datos y pantalla.

Se usaron archivos normales y no módulos (`import`): así basta un `?v=` por archivo, sin riesgo de cargar dos veces el mismo. Se puede cambiar después si hace falta.

### Etapa 4, en detalle

- [ ] No volver a pedir la búsqueda a TCGdex cada vez que se cambia un filtro.
- [ ] Si al abrir falla una parte de las expansiones, no guardar el resultado incompleto 7 días.
- [ ] Con internet lento, tocar dos cartas seguidas puede abrir la equivocada.
- [ ] Cambiar de mazo con teclado o lector de pantalla.
- [ ] Juntar código repetido: la regla de 4 copias, sumar cartas repetidas y los renglones de texto.
- [ ] Ordenar `css/styles.css` por secciones; hay reglas repetidas.
- [ ] Avisar si cambiar el acabado falla sin conexión.
- [ ] La fecha del archivo de “Guardar copia” puede salir con un día de más por la noche.

## Cuando haya usuarios propios

Revisar este plan antes de sumar cualquiera de estos puntos:

- Cuentas y base de datos, para ver los mismos mazos en varios aparatos: cómo pasar los mazos ya guardados, respaldos, aviso de privacidad y costo.
- Más cuidado con archivos hechos por otras personas.
- Probar en celulares reales y avisar de los cambios grandes.

## Qué no conviene por ahora

Framework, herramientas de compilación, TypeScript, Playwright ni base de datos.
