# Cierre Mobile de cliente, solicitudes, propuestas y mensajes

24/11/2026, Argentina. Preparación local de **MCLI-01 a MCLI-06** en
`apps/mobile`. Mantiene las cuatro entradas de navegación del cliente y los
componentes visuales compartidos. Dentro de Solicitudes se reúnen Mis pedidos,
Mensajes y Documentos.

Los seis criterios continúan abiertos para comprobar los recorridos completos en
Android e iPhone con cuentas QA y los permisos del servicio alojado. No se cambió
el checklist ni se registró un cierre físico en Admin.

## Servicios y separación entre cuentas

Las pantallas de solicitudes dejan de depender de las rutas antiguas de
`api/client`. Usan los contratos actuales de `supabase-client-data`,
`request-workflow`, `message-workflow`, `quote-workflow` y
`quote-collection-workflow`, revisados en la fuente web de referencia.

Las consultas comprueban identidad, pertenencia del pedido o conversación,
identificadores, estados y paginación. Una respuesta incoherente genera un error;
no se mezcla con datos de otra cuenta. Las respuestas tardías de una pantalla
anterior se descartan. Las operaciones sobre un pedido envían su versión leída;
una respuesta incierta exige actualizar antes de volver a modificarlo.

La revisión del contrato en código no demuestra que los permisos y servicios
alojados funcionen desde la versión instalada. Esa comprobación queda pendiente.

## MCLI-01: publicación revisada y fotos privadas

El formulario conserva su presentación y valida oficio, título, alcance,
dirección, localidad, provincia, horarios y entre tres y ocho fotos. Los oficios
coinciden con los que admite el servicio de solicitudes. No es necesario consultar
un catálogo de precios para completar un pedido.

Antes de subir archivos o enviar se requiere revisar y confirmar la solicitud y
dar permiso para compartir las fotos con los profesionales habilitados. Las
imágenes se leen como bytes JPG, PNG o WebP, con un máximo de 15 MB por archivo,
y se suben a rutas únicas del titular en `urbanfix-private`, sin URL pública ni
sobrescritura. La lectura reutilizada conserva el límite de 8 MB del perfil
profesional. Una cuenta que cambió durante la lectura no continúa la subida.

Las referencias de fotos ya subidas se conservan al reintentar. Una respuesta de
creación incierta conserva el mismo identificador y los mismos datos. Pulsaciones
simultáneas comparten una sola operación. No se anuncia éxito sin una respuesta
que confirme el pedido esperado.

Una dirección aproximada se identifica como tal; sus coordenadas no se envían
como un punto exacto. Un envío directo valida antes el identificador del
profesional o su enlace de perfil en los dominios de UrbanFix.

La subida y la creación son operaciones separadas. Abandonar un formulario tras
una subida exitosa puede dejar archivos privados sin referencia; este lote no
los borra automáticamente.

## MCLI-02 y MCLI-03: consultas e historial

El listado pagina de veinte en veinte con filtros de activas, con propuestas,
finalizadas, canceladas y todas. Muestra carga, error, vacío, actualización y el
total informado por el servicio. El detalle incluye datos del pedido, fotos
privadas autorizadas, historial reciente y propuestas paginadas. Cuando el
historial supera el tramo recibido, se informa la cantidad mostrada.

Se pueden realizar las modificaciones que permite el estado actual: elegir
profesional, agendar una visita futura, iniciar o finalizar el trabajo, cancelar,
abrir una solicitud directa al mercado y dejar una opinión. Cancelar y finalizar
requieren confirmación. Las opiniones públicas siguen el circuito de moderación.

**Límite del servicio actual:** no existe una operación para editar el título o
la descripción después de publicar. La pantalla lo explica y conserva esos datos;
no simula su guardado ni envía una acción inexistente. MCLI-03 debe comprobarse
contra las operaciones permitidas. Si se requiere corregir ese contenido
publicado, hará falta ampliar y probar el servicio antes de habilitarlo.

## MCLI-04: propuestas y elección

Cada propuesta presenta profesional, especialidad, mensaje, importe y demora de
visita cuando están informados. La ausencia de importe se muestra como ausencia,
sin convertirla en cero. La elección requiere confirmación y envía la versión
vigente del pedido. También se puede abrir la conversación vinculada o consultar
el presupuesto recibido asociado.

Elegir un profesional, aceptar un presupuesto y finalizar el trabajo no registran
pagos ni cobros. La actualización de ambas cuentas se comprobará con una cuenta
QA de cliente y otra de profesional en los teléfonos.

## MCLI-05: conversación del pedido

Mensajes muestra conversaciones propias paginadas y tramos de cincuenta mensajes,
con acceso a los anteriores y regreso a los recientes. Se puede actualizar,
leer y enviar mensajes desde un hilo existente o desde una propuesta del pedido.
Se rechazan conversaciones o mensajes ajenos y recibos que no confirmen autor,
contenido e identificador esperado.

Un envío incierto conserva texto e identificador para reintentar el mismo mensaje
sin duplicarlo. Cerrar y reabrir la vista conserva ese recibo, separado por cuenta
y pedido/profesional. No hay reenvío automático.

**Duración del recibo:** queda en memoria mientras sigue vivo el proceso de la
app. No es una bandeja de salida persistente después de cerrar completamente o
reiniciar la aplicación. Antes de repetir un envío tras reiniciar hay que
consultar el historial; esa recuperación requiere QA física. La recepción se
consulta al actualizar; este lote no incorpora entrega instantánea ni acuses de
lectura.

## MCLI-06: documentos autorizados

Documentos reúne presupuestos propios recibidos y carpetas compartidas. Muestra
partidas paginadas, total, términos y vencimiento, sin renderizar datos internos
del profesional. Los adjuntos deben estar habilitados para el cliente y usar
URLs firmadas del almacenamiento privado configurado y del propietario esperado.
Abrir un archivo vuelve a consultar la autorización y obtiene un enlace actual.

Las carpetas vencidas no muestran contenido. La pantalla vuelve a comprobar el
vencimiento mientras está abierta y antes de abrir un documento de la carpeta.
Aceptar o rechazar un presupuesto requiere confirmación y un estado compatible;
el servicio confirma la respuesta. No se registra un pago.

## Verificación local

- **273 pruebas aprobadas**, sin fallos, cancelaciones ni omisiones, en el conjunto
  móvil. Incluye **24 pruebas nuevas** de servicios, fotos privadas, recibos y
  pantallas con servicios y cuentas ficticios.
- Revisión de tipos aprobada (`npm.cmd run typecheck`).
- Pruebas del bloque: `npm.cmd run test:client`.
- Las pruebas de pantallas ejercitan confirmación de publicación, permiso de
  galería, ubicación aproximada, reintento sin duplicar fotos o pedido, cambio de
  cuenta con una lectura pendiente, elección confirmada de propuesta, reapertura
  del mensaje pendiente y reautorización de adjuntos.
- Registros en `apps/mobile/dist/client-all-2026-11-24.log` y
  `apps/mobile/dist/client-types-2026-11-24.log`, fuera de Git.
- La exportación local de Android e iOS se registra en
  `apps/mobile/dist/client-export-2026-11-24.log` y sus recursos en
  `apps/mobile/dist/client-stage-2026-11-24`. Es una comprobación de paquetes
  JavaScript/Hermes y recursos; no equivale a compilar o instalar un APK, AAB o IPA.

## Pruebas posteriores en Android e iPhone

| Criterio | Recorrido pendiente en ambos teléfonos |
| --- | --- |
| MCLI-01 | Publicar un pedido QA, probar galería y red interrumpida, revisar fotos privadas y reabrir sin duplicar. |
| MCLI-02 | Comparar filtros, estados, páginas, totales y pertenencia con los datos QA guardados. |
| MCLI-03 | Coordinar fecha, cambiar estados permitidos y reabrir conservando historial; comprobar rechazo de una versión vieja. |
| MCLI-04 | Comparar propuestas QA, confirmar elección y revisar el resultado en cliente y profesional sin crear pagos. |
| MCLI-05 | Enviar y recibir entre dos cuentas QA, cargar historial, interrumpir conexión y reabrir el hilo; comprobar reinicio completo y acceso ajeno. |
| MCLI-06 | Consultar presupuesto y carpeta QA con permiso, vencimiento y respuesta; comprobar ausencia de campos internos y enlaces caducados. |

No se crearon cuentas QA reales ni se enviaron mensajes, correos o solicitudes
al servicio remoto. No hay migraciones, cambios de permisos, push, publicación,
entrega a tiendas ni actualización remota en este lote.
