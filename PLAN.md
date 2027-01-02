# Plan del código

Leer antes de cada revisión. Las pruebas pendientes están en [PENDIENTES.md](PENDIENTES.md).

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
| 1 | Proteger los mazos, con pruebas automáticas pequeñas | Le puede pasar al propio dueño | Pendiente |
| 2 | Dividir `js/app.js` en archivos por tema | Sin usuarios es cuando menos riesgo tiene | Pendiente |
| 3 | Guía del proyecto y cambio de versión automático al publicar | Evita olvidos | Pendiente |
| 4 | Ordenar estilos, quitar código repetido, no volver a pedir la búsqueda al filtrar, cambiar de mazo con teclado | Mejora, no urge | Pendiente |

### Etapa 1, en detalle

- [ ] Dos pestañas abiertas: la última que guarda borra lo de la otra.
- [ ] Guardado automático: si el archivo que se abre trae un mazo vacío, falla, pero queda ligado y luego se sobrescribe.
- [ ] Una carta importada con `id` numérico puede trabar la página en cada apertura.
- [ ] Si los datos guardados no se pueden leer, el ejemplo los reemplaza sin dejar copia.
- [ ] Si no se puede guardar, no se avisa.
- [ ] Una nota se puede perder si la página se actualiza mientras se escribe.
- [ ] Escapar el acabado (`price.variants`) en "Editar carta": es el único dato importado que entra sin limpiar.

### Etapa 2, regla

Mover código sin cambiar lo que hace, un tema por commit: utilidades y textos, cuentas, listas, TCGdex y guardado, y al final pantallas. Lo que calcula no debe depender de lo que dibuja.

## Cuando haya usuarios propios

Revisar este plan antes de sumar cualquiera de estos puntos:

- Cuentas y base de datos, para ver los mismos mazos en varios aparatos: cómo pasar los mazos ya guardados, respaldos, aviso de privacidad y costo.
- Más cuidado con archivos hechos por otras personas.
- Probar en celulares reales y avisar de los cambios grandes.

## Qué no conviene por ahora

Framework, herramientas de compilación, TypeScript, Playwright ni base de datos.
