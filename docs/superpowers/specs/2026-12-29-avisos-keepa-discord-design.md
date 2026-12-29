# Avisos de cajas Pokémon: Keepa → Gmail → Discord

## Para qué
Enterarse a tiempo cuando una caja de Pokémon TCG esté en Amazon México a precio normal, no de reventa. La compra siempre la hace una persona.

## Cómo funciona
1. Keepa vigila cada caja en amazon.com.mx y manda un correo a Gmail. La alerta se pone sobre el precio **de Amazon**, no el de "Nuevo", que incluye a terceros.
2. Un script de Google Apps Script revisa Gmail cada 5 minutos.
3. Cada alerta nueva se publica una vez en un canal de Discord, por webhook.
4. La notificación directa de Keepa (app o Telegram) queda activa como respaldo.

El script nunca entra a Amazon ni a Keepa: solo lee el correo.

## Reglas
- **Nunca perder un aviso por no entenderlo.** Si no se reconoce el producto o el precio, se publica el asunto y el resumen del correo.
- **Un aviso se marca como enviado solo si Discord lo acepta.** Si falla, se reintenta en la siguiente revisión, hasta por 2 días.
- **Un precio arriba del máximo se publica con advertencia**, no se esconde: el precio pudo leerse mal.
- **Aviso viejo:** con más de 60 minutos, el mensaje lo dice.
- **Al instalar**, los correos que ya existían no se publican.
- Todo aviso recuerda revisar "Vendido por Amazon México".

## Seguridad
- El webhook se guarda en las propiedades del script. Nunca en el repo, que es público.
- Permiso de Gmail de **solo lectura** (`gmail.readonly`), con el servicio avanzado de Gmail. `GmailApp` pide control total del correo, por eso no se usa.
- Solo se aceptan correos cuyo remitente sea de `keepa.com`.
- El enlace a Amazon se arma con el código del producto; nunca se copian enlaces del correo.
- Las menciones de Discord (`@everyone`) van desactivadas.

## Límites conocidos
- El formato y el remitente exacto del correo de Keepa están **sin confirmar**. Por eso la lectura del precio se agrega al final, con un correo real como muestra.
- Discord a veces rechaza envíos desde Google (error 429), porque comparte direcciones entre usuarios.
- Google permite 90 minutos diarios de ejecución en cuentas personales. Son 288 revisiones al día, o sea 18 segundos por revisión como máximo.

## Fuera de alcance
Compra automática, leer páginas de tiendas, otras tiendas, Claude Duet y la sección "Cajas" de la página.
