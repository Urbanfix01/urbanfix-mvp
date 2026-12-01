# Mobile: correcciones agrupadas, sin publicación

Fecha: 24/11/2026, Argentina.
Rama: `codex/mobile-navigation-2026-11-24`.
Base anterior al lote: `e1c31e8`. La última entrega histórica es 1.5.1 (40); el usuario confirmó haber probado 1.5.1 (39).

## Alcance y límite de entrega

El usuario pidió agrupar las correcciones antes de otra entrega para evitar compilaciones repetidas. Este lote contiene únicamente cambios locales. No se ejecutaron EAS Build, Submit, OTA, publicaciones en Vercel ni actualizaciones de datos o estados del checklist en producción. Los archivos de configuración de versiones, identificadores y dependencias permanecen iguales.

## Correcciones preparadas

El lote se amplio despues con compatibilidad de Expo Go y correcciones de
navegacion, salida de formularios y borradores del perfil cliente. El estado mas
reciente y sus comprobaciones estan en
[pendientes de navegacion](mobile-navigation-pending-2026-11-24.md).
Las cifras de la verificacion de abajo corresponden a la primera tanda de este
documento y no sustituyen el registro posterior.

- **Inicio con datos guardados:** un fallo de conexión al consultar el perfil permite recuperar la navegación previamente confirmada de esa misma cuenta. Solo se admite una sesión existente con vencimiento válido y un perfil guardado completo. Los rechazos de permisos, errores de estructura y sesiones vencidas no habilitan esa recuperación. El aviso de datos guardados respeta el área superior del teléfono; reintentar la conexión conserva la navegación y el formulario abierto.
- **Lecturas por cuenta:** Panel, Agenda y Mapa usan un mismo contrato de presupuestos, con paginación, propietario explícito y exclusión de papelera. Las compatibilidades de columnas opcionales no eliminan el filtro del propietario ni el de papelera. La consulta de detalle también exige propietario y excluye papelera.
- **Copias de lectura:** se conservan únicamente respuestas válidas y confirmadas, con su fecha original. Releer una copia no renueva su antigüedad; una lectura fallida no genera un supuesto resultado vacío ni sobrescribe una respuesta más reciente. Se comprueban propietario, recurso, versión, estructura y antigüedad. Las copias de lectura caducan a los siete días. La sesión vigente sigue siendo un requisito independiente.
- **Presupuestos consultados antes:** el detalle abierto con conexión queda disponible para consulta posterior. En esa vista guardada se ocultan las acciones de modificación. Un presupuesto cuyo detalle nunca se descargó requiere conexión para abrir sus partidas.
- **Proyectos locales:** la lista permite leer los proyectos del dispositivo sin esperar las consultas de nube. En el modo de cuenta guardada no intenta sincronizar automáticamente. Conserva la distinción entre copia local y respaldo confirmado; las versiones cloud que nunca se abrieron no se inventan como copias descargadas.
- **Agenda:** el cambio de fecha exige una fila confirmada por el servidor y queda limitado al propietario. Un fallo informa que no hay confirmación y conserva el selector en iOS para reintentar. Una lectura fallida no se presenta como “Día libre”. Los cambios de fecha se bloquean mientras se consulta una copia guardada.
- **Ubicaciones en Agenda:** coordenadas nulas, vacías, inválidas o `(0,0)` no generan puntos. La dirección del contacto no sustituye a la de obra. Se informa cuántas visitas carecen de ubicación sin quitarlas de la lista.
- **Envío desde el Panel:** si falla la operación de confirmación, no se comparte el borrador ni se intenta cambiar su estado directamente en la tabla. Las copias guardadas no pueden enviar, archivar o eliminar presupuestos.
- **Cambio de cuenta y cierre de sesión:** se cancela la lectura anterior y se limpian sus copias de consulta. La limpieza no borra proyectos locales. Las respuestas tardías del perfil anterior no reemplazan la cuenta activa.

Las rutas de las once herramientas web de “Más” se cotejaron contra la configuración de rutas del checkout web de referencia. Su inicio de sesión en navegador sigue siendo independiente de la app; no se transfieren credenciales nativas al enlace.

## Verificación local

- Suite completa: **94 pruebas aprobadas**, sin fallos, omisiones ni cancelaciones.
- TypeScript: `npm run typecheck`, sin errores.
- Exportación local de JavaScript/Hermes para **Android e iOS** completada. Esto no equivale a compilar los proyectos nativos con Gradle/Xcode ni a probarlos en teléfonos.
- Revisada la conservación del contexto de navegación, las dependencias de los hooks, los avisos accesibles, la separación por cuenta y la ausencia de secretos o permisos nuevos en el cliente.
- No se agregaron nuevas dependencias ni se modificaron esquemas de base de datos.

Regresiones nuevas: inicio offline y reconexión sin desmontar navegación; rechazo de sesiones vencidas/permisos; fechas y separación del caché; respuestas canceladas o de otra cuenta; paginación y compatibilidad de columnas; confirmación real de cambios de fecha; mapa de Agenda; listado local durante esperas de nube; envío fallido de borradores y bloqueo de envío desde copias guardadas. Se mantienen las pruebas existentes de enlaces, navegación, proyectos, catálogos y mapas.

Evidencias locales, excluidas de Git:

- `apps/mobile/dist/mobile-batch-tests-2026-11-24.log`
- `apps/mobile/dist/mobile-batch-export-final-2026-11-24.log`
- `apps/mobile/dist/mobile-local-batch-final-2026-11-24/metadata.json`

## Pendientes que no se cierran con este lote

| Punto | Estado que corresponde conservar |
| --- | --- |
| MNAV-01 y MNAV-02 iOS | Pruebas físicas históricas confirmadas en 39. Este lote requiere otra comprobación cuando se entregue. |
| MNAV-03 | Pendiente: el usuario todavía no dispone de una cuenta cliente para probar. |
| MNAV-04 | Corrección de código preparada; falta probar el mapa en la versión entregada y las once herramientas web en el teléfono. |
| MNAV-05 y MNAV-06 | Pruebas locales aprobadas; falta verificación física de enlaces, retorno, controles, texto y teclado. |
| MSEG-03 | Mejora local de consulta sin conexión preparada; siguen pendientes las pruebas físicas, conflictos y cambios entre dispositivos. |
| Android | MNAV-01 cerrado posteriormente sobre el APK interno existente 1.5.1, por las cuatro pruebas informadas por el titular en Galaxy A06. Este lote local nuevo sigue sin prueba física; los demás criterios requieren su resultado propio. Ver `mnav-01-android-2026-11-24.md`. |

### Límites de funcionamiento sin conexión

Se pueden consultar datos previamente guardados de la cuenta mientras su sesión siga vigente. Para una primera entrada, renovar una sesión vencida, descargar datos nuevos, obtener el mapa base, usar las herramientas web o confirmar modificaciones en el servidor hace falta conexión. Este lote no agrega un modo offline completo a todos los módulos ni una cola de modificaciones sobre presupuestos.

Los trabajos que no tienen coordenadas de obra seguirán sin marcador. Se conservan en sus listas y se informa el faltante; no se inventaron ubicaciones ni se modificaron domicilios reales. Permanece pendiente que el usuario cargue o confirme esas ubicaciones.

### Comprobación física para la próxima entrega agrupada

1. Con conexión, abrir proyectos, Panel, Agenda, mapa de trabajos y el detalle de un presupuesto.
2. Desactivar Wi-Fi y datos, cerrar/reabrir la app y comprobar el aviso, los datos descargados y su fecha original.
3. Abrir un detalle nunca descargado y comprobar que pida conexión; verificar que no anuncie un guardado o envío exitoso offline.
4. Revisar que las visitas sin coordenadas permanezcan en la lista y que ningún mapa coloque un trabajo en `(0,0)`.
5. Reconectar y reintentar sin perder la navegación. Actualizar y comprobar que se reciben los datos recientes.
6. Verificar fecha de Agenda, cambio de cuenta, texto ampliado, teclado y retorno en Android e iPhone. Registrar cada plataforma por separado.

La autorización de una futura entrega se resolverá aparte. Este registro no autoriza publicar ni cerrar pruebas pendientes.
