# MNAV-01 Android: arranque y recuperación

Fecha: 24/11/2026, Argentina. Rama: `codex/mobile-navigation-2026-11-24`.

## Estado actual

**MNAV-01 Android completado en Admin, versión 5 del registro.** El titular confirmó acceso a UrbanFix Prueba 1.5.1 con Proyectos y Más en su Samsung Galaxy A06 SM-A065M/DS y luego que las cuatro pruebas de arranque y recuperación funcionaron bien. El cierre corresponde al APK interno ya suministrado, no a las correcciones locales posteriores. La versión de Android y la lectura del código de compilación en el teléfono no fueron informadas.

La confirmación acredita cerrar/reabrir, volver desde segundo plano, recuperar el acceso después del modo avión y abrir tras reiniciar el teléfono, sin quedar en blanco. La consulta y edición sin conexión, los conflictos, los métodos de autenticación no probados y la tanda local aún sin publicar conservan sus comprobaciones pendientes.

## Criterio e historial inicial

MNAV-01 pertenece a **Inicio y navegación integral** y pide abrir desde cero, volver desde segundo plano y reiniciar sin quedar en una pantalla vacía. Definición: `b473988a00085c1b11480a261f36b866cbf7368209ee492c5b938cfd42be9b31`.

Se consultó el registro real en `admin_mobile_closure`. Android estaba en progreso, versión 2, sin build ni evidencia física. El titular informó un **Galaxy A06 SM-A065M/DS** y luego explicó que puede descargar la app, pero no consigue entrar con Google ni introducir la contraseña. No confirmó versiones de Android/app ni resultados positivos de apertura con cuenta, segundo plano, modo avión o reinicio.

El registro Android quedó **bloqueado, versión 3**, con el dispositivo informado y el fallo de acceso documentados. No se rellenó el build ni la fecha de finalización. La fila iOS conserva su cierre histórico, versión 6, 1.5.1 (39). La actualización de seguimiento afectó solo a MNAV-01 Android.

## Correcciones locales

### Arranque y recuperación

Se reprodujeron cuatro fallos en pruebas del componente real antes de corregirlos: 9 pruebas aprobadas y 4 fallidas. Después de los cambios, las 13 pruebas de ese archivo aprobaron.

1. La pantalla de recuperación también retira el splash nativo cuando es el primer contenido renderizado. Un fallo anterior al primer layout de las fuentes no deja sus controles cubiertos.
2. Al regresar a primer plano se reintenta una sesión o perfil cuyo inicio falló. Si la cuenta está usando una copia guardada, se intenta volver a consultar el perfil. Una navegación sana conserva sus formularios y no se reinicia.
3. La consulta de la copia local del perfil tiene su propio límite de espera. Un almacenamiento que nunca responde termina en recuperación con reintento.
4. El observador de regreso ignora el primer estado activo, eventos activos repetidos y eventos recibidos después de retirar la suscripción.

### Acceso informado en el Galaxy A06

- El campo de contraseña ocupa un área de toque de al menos 46 puntos, se estira dentro de su contenedor y no aplica mayúsculas ni correcciones automáticas. Conserva exactamente los caracteres al mostrar u ocultar la contraseña. El control de visibilidad tiene etiqueta accesible y 44 puntos.
- Google, Apple y contraseña comparten un bloqueo de intento para impedir accesos simultáneos. Cancelar Google o recibir un rechazo libera el formulario.
- La actualización del perfil después del acceso social usa `update` con filtro por propietario. No envía `id` en los campos modificados. El registro tampoco intenta modificar publicación o aprobación.
- El retorno del navegador debe coincidir con protocolo, host, puerto y ruta de la app que inició el acceso. Un prefijo parecido o un esquema distinto no permite intercambiar el código.
- Un resultado de navegador no confirmado informa el problema y libera el formulario; no abre otro navegador sin un mecanismo de confirmación.

Estas mejoras de código están verificadas con cuentas y respuestas ficticias. No demuestran que el fallo concreto del teléfono haya desaparecido: todavía falta el texto del error y la comprobación de la próxima entrega.

## Verificación

- **105 pruebas aprobadas**, sin fallos, omisiones ni cancelaciones. Incluyen las 94 de la tanda anterior, cinco nuevas de arranque/ciclo de vida y seis del formulario de acceso Android.
- `npm run typecheck`: aprobado.
- Exportación local Hermes de Android e iOS: aprobada, en `apps/mobile/dist/mnav-01-login-final-2026-11-24`. No es una compilación nativa con Gradle/Xcode ni una instalación física.
- `git diff --check`: aprobado.
- La consulta pública de configuración de Auth respondió HTTP 200: Google y correo están habilitados. No se autenticó una cuenta real ni se envió un correo de recuperación durante estas pruebas.
- No se pudo verificar la lista remota de retornos OAuth con las herramientas disponibles. La documentación existente exige autorizar el retorno exacto `urbanfix-preview://auth/callback` para UrbanFix Prueba. Su presencia actual no se da por comprobada.
- El SDK Android no detectó un teléfono conectado para observación directa. El modelo y el fallo se registraron como información del titular.

Los logs locales están excluidos de Git:

- `apps/mobile/dist/mnav-01-android-before-2026-11-24.log`
- `apps/mobile/dist/mnav-01-android-after-2026-11-24.log`
- `apps/mobile/dist/mnav-01-android-tests-2026-11-24.log`
- `apps/mobile/dist/mnav-01-android-login-tests-2026-11-24.log`
- `apps/mobile/dist/mnav-01-login-export-final-2026-11-24.log`

## Entrega y cierre pendientes

Se respetó la indicación de agrupar cambios sin despliegues: no se hicieron builds EAS, envíos a TestFlight/Play, OTA ni publicaciones web. No se cambiaron proveedores, claves o permisos de autenticación. La APK que descargó el titular todavía no contiene estas correcciones locales.

Para cerrar Android faltan el mensaje exacto de Google, precisar si la contraseña no admite escritura, queda tapada o es rechazada al enviar, confirmar las versiones de Android/app y comprobar una entrega identificada en el Galaxy A06. Después se deben registrar por separado apertura desde cero, regreso de segundo plano, recuperación tras reconectar y reinicio del teléfono. No se debe convertir la exportación local en prueba física ni cerrar el criterio por la descarga.

## Actualización posterior: acceso confirmado en 1.4.5

El titular aportó una captura del Dashboard en el Galaxy A06 y confirmó expresamente que entró **con Google**, en **UrbanFix 1.4.5**. La imagen confirma acceso a esa versión y visualización del panel; no se registraron nombres de clientes ni importes en la evidencia de Admin. No se infiere funcionamiento de contraseña, apertura desde cero, segundo plano, reconexión o reinicio.

La navegación visible es compatible con la anterior (Dashboard, Agenda, mapa, notificaciones y perfil) y difiere de la nueva de Proyectos, Dashboard, Orden del día, Mapa operativo y Más. Se cotejaron las rutas de la fuente histórica y del commit `2fe298d4b96fd31200807cf93ab9fd72219947f4`; la imagen no identifica por sí sola un código de compilación.

MNAV-01 Android vuelve a **En progreso, versión 4**, con `1.4.5` identificada expresamente como versión informada por el titular y código de compilación pendiente. Se conserva el historial del bloqueo previo. No se acredita prueba de 1.5.1 ni de las correcciones locales, y el punto sigue sin fecha de finalización.

Se comprobó por HEAD, sin descargar ni ejecutar software, que el [APK interno existente de UrbanFix Prueba 1.5.1 (1)](https://expo.dev/artifacts/eas/1qpVYEEb8awFL2RjCNZJ2UVdUTQlKiijqjfzjfhdFp0.apk) sigue disponible: HTTP 200, 94.366.124 bytes. Su build `5f2158ac-ef21-47ee-ae6b-5fb56870beda` y su identificador separado `com.urbanfix.app.preview` ya estaban verificados en el registro de entrega. No se generó ni publicó otra compilación. Esta APK permite probar la primera navegación integral, pero todavía no contiene los cambios locales posteriores de acceso, recuperación y lectura guardada.

El siguiente paso es identificar o instalar esa app de prueba y comprobar su acceso antes de pedir las pruebas de arranque. La versión habitual 1.4.5 puede seguir instalada. La versión de Android, el build físico y los resultados de recuperación continúan pendientes.

## Cierre físico informado de UrbanFix Prueba 1.5.1

El titular respondió expresamente **“Sí, entré y aparecen Proyectos y Más”** a la comprobación de acceso a UrbanFix Prueba 1.5.1. Después respondió **“Las cuatro funcionaron bien”** a esta secuencia en el mismo Galaxy A06:

1. Cerrar completamente la app y volver a abrirla.
2. Mandarla a segundo plano y regresar.
3. Abrir en modo avión, restablecer Internet y usar “Volver a intentar” si corresponde.
4. Reiniciar el teléfono y abrir la app sin quedar en una pantalla vacía.

Se registró únicamente MNAV-01 Android como **completed**, pasando de versión 4 a 5, con evidencia de la confirmación del titular y fecha de finalización **24/11/2026, 11:59:51 de Argentina**. La lectura posterior verificó el estado guardado. La versión identificada es **1.5.1, APK interno suministrado**. El APK está documentado como 1.5.1 (1), build `5f2158ac-ef21-47ee-ae6b-5fb56870beda`; esta correspondencia proviene de la entrega, no de haber leído el código en los ajustes del teléfono. No se inventa una versión de Android.

La comprobación fue realizada e informada por el titular; el agente no observó el teléfono de forma remota. No se ejecutaron nuevas compilaciones, publicaciones o envíos. Las mejoras locales de acceso, recuperación y lectura guardada todavía no integran ese APK y no quedan físicamente verificadas por este cierre.

Se inició la comprobación de MNAV-02 Android: recorrido de las cinco entradas, selección activa y regreso con Atrás. Permanece en progreso hasta obtener su resultado propio; la confirmación de MNAV-01 no se usa para cerrar ese otro criterio.
