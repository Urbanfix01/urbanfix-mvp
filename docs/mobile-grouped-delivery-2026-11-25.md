# Entrega agrupada de Android y iPhone

**Entrega posterior del 26/11:** Android de prueba 1.5.1 (2) e iPhone 1.5.1 (41)
ya están compilados y firmados. El APK pasó la verificación de firma y Apple
confirmó la disponibilidad en TestFlight interno. No se publicaron en las tiendas,
no se activaron envíos ni se aplicaron cambios al servidor. Ver la
[guía actual de instalación y pruebas](mobile-install-test-2026-11-26.md).
Los apartados siguientes conservan la evidencia de la preparación previa.

**Actualización 26/11:** la clave Maps quedó cargada en Expo y la configuración real
de preview y production pasó las comprobaciones previas a compilar. Ver
[resultados y límites de la verificación](android-maps-config-2026-11-26.md).
FCM V1 también quedó asociado a ambos paquetes en Expo. La autenticación de la
credencial y su permiso de envío pasaron las comprobaciones sin enviar avisos.
El servicio de registro/envío quedó ampliado y probado localmente el 26/11 para
ambas plataformas, con pruebas delimitadas por cuenta y teléfono. Su publicación,
activación y pruebas físicas siguen pendientes. El detalle
fechado del 25/11 conserva su evidencia histórica donde se indica esa fecha.

25/11/2026, Argentina. Preparación del lote de Mobile; **sin compilación firmada,
publicación, OTA, envío de notificaciones ni cambios de esquema en producción**.
Los cambios anteriores de GPS, recuperación y ubicación del presupuesto integran
el mismo lote. Este informe amplía, sin reemplazar su evidencia histórica, el
[estado de Cierre Mobile](mobile-closeout-2026-11-25.md).

## Configuración comprobada

El titular confirmó el proyecto Firebase **urbanfix-crm-backend**. El primer
archivo descargado corresponde a **com.urbanfix.app.preview**. Se verificó el
proyecto y su cliente Android, se conservó el original en Descargas y se guardó
una copia local fuera de Git en `apps/mobile/.secrets/firebase/preview/`.
La ruta local se agregó a `.env.local`, sin reemplazar las variables existentes.
El mismo archivo se guardó en Expo, entorno preview, como `GOOGLE_SERVICES_JSON`,
tipo archivo y visibilidad secret. Esto configura futuras compilaciones; no
actualiza ninguna app instalada.

El archivo de producción descargado posteriormente también quedó validado: contiene
**com.urbanfix.app**, corresponde al mismo proyecto y su ID de app coincide con
el mostrado en Firebase. Se conservó el archivo original y se guardó una copia
en `apps/mobile/.secrets/firebase/production/`, con ruta propia en `.env.local`.
Se configuró `GOOGLE_SERVICES_JSON` como archivo secret del entorno production
de Expo. El archivo anterior de preview se conservó. Ambas variables se verificaron
en una lectura posterior sin consultar sus valores.

Los nombres admitidos por variante son `GOOGLE_SERVICES_JSON_PREVIEW` y
`GOOGLE_SERVICES_JSON_PRODUCTION` (también su alternativa `GOOGLE_SERVICES_FILE_…`).
En cada entorno de Expo puede usarse el nombre genérico `GOOGLE_SERVICES_JSON`.
Se conserva la compatibilidad con una ruta declarada en la configuración base.

La lectura inicial del 25/11 no encontró FCM V1 asociado a ninguno de los dos
paquetes Android. El 26/11, con autorización expresa del titular, se creó
`urbanfix-expo-fcm@urbanfix-crm-backend.iam.gserviceaccount.com`, con el único rol
`roles/firebasecloudmessaging.admin`. Se habilitaron las APIs de FCM y de políticas
necesarias para configurar y verificar el acceso.

La política heredada impedía crear claves privadas. Se aplicó una excepción
condicionada a una etiqueta nueva, vinculada exclusivamente a esa cuenta. Después
de generar una sola clave, se retiró la política temporal del proyecto, se verificó
el bloqueo heredado activo para todas las cuentas y se desvinculó la etiqueta.
Firebase Admin SDK y Analytics conservan cero claves de usuario. La cuenta lectora
de Analytics y la credencial separada de Google Play no se modificaron.

La clave de servidor se guardó como credencial FCM V1 de Expo para
`com.urbanfix.app.preview` y `com.urbanfix.app`. Una lectura independiente confirmó
ambas asociaciones. Google aceptó la autenticación con la clave y confirmó
`cloudmessaging.messages.create`; las comprobaciones de permisos ajenos a FCM no
otorgaron acceso. El archivo cliente Firebase sigue siendo una configuración
distinta: no sustituye esta credencial de servidor. La copia privada local está
en `.secrets/`, excluida de Git y del archivo de fuentes EAS.

Estas comprobaciones no invocaron el envío de mensajes de FCM ni de Expo, ni
registraron teléfonos. Evidencia sin secretos en `apps/mobile/dist/`:
`fcm-v1-connected-2026-11-26.json`, `fcm-v1-google-final-proof-2026-11-26.json` y
`fcm-v1-private-files-2026-11-26.json`.

La credencial APNs de `com.urbanfix.urbanfix` sí figura asociada en Expo; su
vigencia y recepción siguen necesitando una prueba física.

## Mapas: restricciones que deben comprobarse

Una captura posterior del titular muestra **Maps SDK for Android · API habilitada**.
Se registra como evidencia aportada por el titular: el recorte no muestra el
identificador del proyecto. La configuración de la clave debe realizarse dentro
de `urbanfix-crm-backend` y verificarse por separado.

No hay clave de Maps SDK for Android configurada en los entornos consultados.
Se debe usar una clave restringida a Android y al SDK requerido. No sustituirla
por una clave de mapas web con restricciones de navegador.

| Variante | Paquete | SHA-1 consultado en Expo |
| --- | --- | --- |
| Prueba | `com.urbanfix.app.preview` | `59:EB:82:56:28:DE:3F:11:71:57:2A:18:5B:4D:75:FA:06:C6:00:74` |
| Firma de compilación de producción | `com.urbanfix.app` | `82:38:F5:97:1E:F5:AA:A6:74:47:22:FB:25:5F:1D:03:D6:E8:51:FE` |

Estas huellas corresponden a las credenciales de compilación de Expo. La firma
de distribución de Google Play puede ser distinta: debe consultarse en Play
Console y agregarse cuando se prepare esa entrega. No se inspeccionó ni exportó
el almacén de claves o su contraseña. La habilitación del SDK, sus restricciones
y la cuenta de facturación no se comprobaron desde Google Cloud.

La clave puede suministrarse mediante `GOOGLE_MAPS_ANDROID_API_KEY` o
`EXPO_PUBLIC_GOOGLE_MAPS_ANDROID_API_KEY`, respetando la precedencia existente.
El GPS y la entrada manual siguen disponibles; no se inventan puntos para trabajos
sin coordenadas. Places es una configuración adicional opcional, no un requisito
para guardar manualmente el lugar de la obra.

## Control previo a compilar

`npm run check:android-delivery -- --variant preview` (o production) comprueba
la presencia de Maps y que el archivo cliente Firebase corresponda al proyecto
y al paquete. Rechaza archivos de cuentas de servicio privadas y archivos de
otra app. No imprime las claves. La comprobación se ejecuta también mediante
`eas-build-post-install` para Android; no bloquea iOS por configuraciones Android.
El perfil preview usará un número de compilación nuevo cuando se autorice compilar.
Los archivos reales quedan fuera de Git y del archivo de fuentes que sube EAS;
la compilación remota los recibe mediante su variable protegida de tipo archivo.

`npm run verify:android-config` realiza una introspección de Expo con archivos y
claves ficticios para ambas variantes. Comprobó el metadato de Maps en el manifiesto,
el canal default, la ubicación con la app en uso y la ausencia de permiso de GPS
en segundo plano. No construye un APK ni prueba la autorización de una clave real.

## Recorrido de los avisos preparado

La app crea el canal antes de solicitar el permiso. Respeta el rechazo permanente,
reintenta el registro al volver a primer plano sin volver a pedir permiso, y renueva
el registro cuando cambia el token. Las respuestas tardías no registran la cuenta
anterior. La renovación retira el token anterior antes de sustituir el registro
local; si falla conserva los datos necesarios para salir correctamente. Revocar
el permiso desvincula solo ese teléfono, sin cerrar la cuenta ni afectar otros.
Notificaciones conserva el diseño existente y agrega reintento,
acceso a los ajustes, actualización y páginas de 50 elementos por cuenta.

Al tocar un aviso, se comprueba su destinatario, se espera a que terminen el acceso
y la navegación, y se recupera la actividad de esa cuenta. Nunca se ejecuta una
URL arbitraria del mensaje. Los presupuestos del profesional admitidos abren
su ficha; el resto abre Notificaciones, disponible también para cliente. Los
destinos de Comunidad y otros módulos todavía web no se certifican como nativos.
Se evitan banners duplicados de un mismo aviso y los textos de la pantalla
bloqueada son genéricos; el detalle privado se consulta dentro de la cuenta.
Los avisos locales de la conexión en tiempo real solo se programan en primer
plano para evitar un segundo aviso cuando FCM/APNs entrega en segundo plano.
iPhone acepta la autorización provisional sin pedir otro permiso. Un token
malformado produce un error recuperable en vez de desactivar un registro válido.

La base publicada **no tiene `device_tokens`**, y no se encontraron disparadores
de envío ni funciones Edge desplegadas. Se preparó, sin aplicarla, la migración
`20261125124846_mobile_push_delivery.sql` del repositorio web canónico: registro
de teléfonos con acceso por propietario, cola privada, bajas por dispositivo,
captura de avisos futuros y reserva de lotes exclusiva del servidor.

El servicio preparado `/api/functions/mobile-push-dispatch` usa esa cola y Expo
Push, con autenticación privada. **Está desactivado por defecto**. Los resultados
se distinguen como pendiente, aceptado por Expo, confirmado por el proveedor,
fallido o incierto. Una confirmación del proveedor no acredita visualización o
lectura en el teléfono. Los resultados inciertos no se reenvían automáticamente;
los recibos se consultan aparte y los tokens inválidos se desvinculan sin afectar
otro teléfono o cuenta. No hay reenvío de actividad histórica. Se envían los
identificadores de cuenta y actividad necesarios para abrirla; se excluyen nombres,
direcciones y cuerpos de mensajes privados del contenido enviado al proveedor.
Las consultas, llamadas externas y el lote completo tienen esperas acotadas; el
trabajo todavía no enviado vuelve a pendiente si se agota el tiempo del lote.

## Configuración de iPhone

Se releyó en Expo la asociación APNs de `com.urbanfix.urbanfix`. La introspección
local de producción confirmó la capacidad APNs y la ausencia de ubicación y
avisos silenciosos en segundo plano. Su valor APNs sin firmar es `development`;
la firma de distribución se verificará en el futuro IPA/TestFlight. Una clave
asociada no confirma que Apple no la haya revocado ni acredita recepción física.

`npm run check:ios-delivery` ahora también se ejecuta durante la instalación de
dependencias de las futuras compilaciones iOS. `npm run verify:ios-config`
comprueba las propiedades nativas sin construir, firmar ni llamar a Apple.
iPhone usará `demo-ios`, que hereda producción y conserva el bundle de TestFlight.
Android de prueba usa `preview`; producción conserva su paquete separado.
No se reservaron números de compilación ni se construyeron APK/IPA.

## Prueba controlada de avisos

El modo predeterminado del servicio es `MOBILE_PUSH_MODE=test`. Exige tanto las
cuentas autorizadas como las huellas SHA-256 de los teléfonos elegidos. Una lista
vacía o inválida bloquea la ejecución; la limpieza tampoco altera otras cuentas.
`status` es la acción predeterminada y no escribe ni envía. `send`, `receipts` y
`both` requieren POST y la bandera de envío activa. Los recibos tienen su propia
acción y no reenvían avisos. No se configuraron esos destinatarios ni un programador
remoto. La apertura a todas las cuentas exige elegir explícitamente el modo `live`.

El operador local del repositorio web `scripts/mobile-push-operator.mjs` no usa
la red sin `--execute`. Una futura programación debe hacer POST autenticados;
un GET a este servicio solo consulta estado. No hay tareas de envío activas.

Después de autorizar publicación e instalar la entrega nueva, registrar Galaxy
A06 e iPhone 13 y delimitar sus cuentas y huellas. Probar un aviso y su apertura
en primer plano, segundo plano y con la app cerrada; después rechazo de permisos,
reconexión y cambio de cuenta. Consultar recibos aparte, sin volver a enviar.
Conservar abiertos los puntos físicos de Cierre Mobile hasta registrar resultados.

## Orden para una entrega posterior

1. **Comprobado:** los dos archivos cliente Firebase están validados y asociados
   a sus respectivos entornos Expo. Esto no confirma la entrega de notificaciones.
2. Configurar Maps con el paquete/firma correctos y confirmar el SDK habilitado.
3. **Comprobado el 26/11:** credencial FCM V1 del mismo proyecto asociada a ambos
   paquetes en Expo, con autenticación y permiso de envío verificados. Conservarla
   en el mecanismo de credenciales de Expo; nunca en el cliente, Git ni el chat.
   El bloqueo de creación de claves quedó restablecido; no conservar una excepción
   ni extenderla al proyecto completo.
4. Revisar y aplicar la migración de registro/cola y publicar el servicio web
   junto con la corrección de ubicación de presupuestos del lote anterior.
5. Configurar un disparador periódico autenticado para envío y recibos. Queda
   pendiente: no se añadió un cron, no se habilitaron extensiones ni se guardaron
   secretos de envío. Vercel Hobby no debe darse por apto para un cron por minuto.
6. Mantener `MOBILE_PUSH_ENABLED` apagado hasta la prueba controlada. El servicio
   exige `MOBILE_PUSH_DISPATCH_SECRET` de al menos 32 caracteres. Cuando Expo tenga
   protección adicional, usar además `EXPO_PUSH_ACCESS_TOKEN`, solo en el servidor.
7. Ejecutar controles de configuración, compilar el lote exacto e identificar sus
   números de Android/iOS. No usar la versión instalada anterior como evidencia
   de estos cambios. Activar después únicamente la prueba controlada de avisos.

La reversión operativa comienza apagando el envío y su programación; no exige
borrar el historial, las notificaciones o los teléfonos registrados.

## Pruebas que quedan en Galaxy A06 e iPhone 13

- Mapa con dos obras y una sin coordenadas; marcar, seleccionar y volver a encuadrar.
- GPS rechazado, permitido, servicio apagado, coordenadas manuales y reconexión.
- Proyecto con ubicación → presupuesto → reapertura → punto en el mapa.
- Avisos con permiso concedido/rechazado, app abierta, en segundo plano y cerrada.
- Tocar un aviso tras el arranque, después de reconectar y después de cambiar de
  cuenta; confirmar que no abre actividad de la cuenta anterior.
- Registrar ambos teléfonos, salir de uno y verificar que el otro conserva avisos.

## Verificación del lote del 26 de noviembre

- 361 pruebas de la app y 39 del servidor aprobadas, sin fallos ni omisiones.
- Tipos y revisión estática del servicio aprobados.
- Android de prueba mantiene Maps y Firebase configurados; iPhone pasa el control
  nativo y declara la capacidad APNs, sin ejecución silenciosa ni GPS de fondo.
- Las lecturas de Expo confirman FCM para los dos paquetes Android y APNs asociado
  al bundle de TestFlight. La consulta no comprueba revocación de Apple ni recepción.
- El operador, ejecutado sin `--execute`, permaneció apagado y realizó cero llamadas
  de red. Sus destinatarios y secretos de activación siguen sin configurar.

Evidencia actual en `apps/mobile/dist/`: `mobile-grouped-all-final-2026-11-26.log`,
`mobile-grouped-types-final-2026-11-26.log`, `ios-native-config-verification-2026-11-26.json`,
`grouped-push-credentials-2026-11-26.json` y `mobile-grouped-delivery-2026-11-26.json`.
Este último identifica las fuentes y exportaciones locales finales del lote.
Las exportaciones Hermes y el archivo de fuentes no son instaladores firmados;
no actualizan los teléfonos ni se publicaron. No se subieron fuentes a EAS Build.

## Evidencia histórica del 25 de noviembre

Las cifras y restricciones de este apartado corresponden al 25/11; el estado
actual de FCM, Maps y las pruebas está en los apartados anteriores.

- **356 pruebas de la app**, cero fallos u omisiones.
- **27 pruebas del servidor**, incluidas ocho de la cola y envío simulado con
  PostgreSQL local, permisos reales y cuentas ficticias; ninguna llamada real a Expo Push.
- Tipos y compatibilidad de dependencias aprobados.
- Introspección nativa Android de las dos variantes aprobada con datos ficticios.
- Exportaciones locales Hermes Android/iOS aprobadas, no instaladores firmados.
- Archivo local de fuentes de EAS inspeccionado: 1.073 archivos, con los nuevos
  módulos presentes y sin archivos `.env`, `.secrets`, clientes Firebase ni
  archivos de firma entre los patrones revisados. No se subió ese archivo ni se
  inició EAS Build. La validación de configuración real sigue bloqueada por Maps;
  ambos archivos cliente Firebase ya pasan la comprobación local. FCM V1 y los
  servicios de envío siguen pendientes de conexión y activación posterior.

En `apps/mobile/dist/`: `mobile-grouped-all-final-2026-11-25.log`,
`mobile-grouped-types-final-2026-11-25.log`, `android-native-config-verification-2026-11-25.json`,
`mobile-grouped-dependencies-2026-11-25.log`, `mobile-grouped-export-final-2026-11-25.log`,
`android-credentials-audit-2026-11-25.json`, `android-signature-audit-2026-11-25.json`,
`firebase-client-files-2026-11-25.json`, `firebase-expo-preview-2026-11-25.json`,
`firebase-expo-production-2026-11-25.json` y `firebase-expo-files-verification-2026-11-25.json`.
El detalle congelado del lote está en `mobile-grouped-delivery-2026-11-25.json`,
con huellas de fuentes y paquetes. La inspección del archivo está en
`eas-grouped-archive-verification-2026-11-25.json`.
La evidencia del servicio está en `review.local/mobile-grouped-server-final-2026-11-25.log`
del repositorio web. Los archivos de configuración reales no forman parte del informe.

| Plataforma | SHA-256 de Hermes del lote |
| --- | --- |
| Android | `aef5129f4646fe596c4d8870734d5e6bf73621655f301dac02c699acc68c711e` |
| iOS | `d6530b3900d54dfb226f9522edbff9184ab9a7760b2bd7659952728d8896537e` |

No se publicaron nuevos cierres de Admin en esta intervención. Los puntos físicos
siguen pendientes y los tres cierres anteriores se conservan.

Referencias primarias: [FCM V1 y archivo cliente](https://docs.expo.dev/push-notifications/fcm-credentials/),
[notificaciones Expo SDK 54](https://github.com/expo/expo/blob/sdk-54/docs/pages/versions/v54.0.0/sdk/notifications.mdx),
[restricciones Maps Android](https://developers.google.com/maps/documentation/android-sdk/get-api-key).
