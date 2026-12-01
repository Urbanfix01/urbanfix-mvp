# Entrega privada y pruebas en teléfonos

26/11/2026, Argentina. Lote de Android e iPhone preparado desde las fuentes
verificadas de `mobile-grouped-delivery-2026-11-26.json`. Esta entrega no incluye
publicación pública en Google Play o App Store, actualización OTA, activación del
servicio de envío ni avisos de prueba.

## Versiones e instalación

Ambas compilaciones terminaron correctamente. No usar una versión anterior
para validar este lote.

| Teléfono | Aplicación y versión | Distribución |
| --- | --- | --- |
| Galaxy A06 | UrbanFix Prueba 1.5.1, versión interna 2 | APK de prueba por enlace, paquete `com.urbanfix.app.preview` |
| iPhone 13 | UrbanFix 1.5.1 (41) | TestFlight privado, bundle `com.urbanfix.urbanfix` |

Compilaciones de este lote: [Android](https://expo.dev/accounts/urbanfix/projects/UrbanFix/builds/2098ee7c-db2d-48f9-9a0d-02b5778a9d68)
e [iPhone](https://expo.dev/accounts/urbanfix/projects/UrbanFix/builds/91c140c2-6ca2-40e7-98f9-b755e0ca8da0).
La [carga privada de iPhone](https://expo.dev/accounts/urbanfix/projects/UrbanFix/submissions/671676ad-ccb6-4dbe-b115-60e3c170a834)
terminó correctamente. Apple confirmó el número **41** como `VALID` y
`IN_BETA_TESTING`: ya está disponible para el probador interno. La versión pública
y su estado de revisión permanecen sin cambios. No se enviaron invitaciones
nuevas y se conservó el grupo interno existente de un probador.

### Android

1. Abrir en el Galaxy A06 el [APK de esta entrega](https://expo.dev/artifacts/eas/hbPz2f8jwlMYrDTjA-9qzkLIS0vOYH9xJoTSA7OqFSU.apk).
2. Descargar el APK de **UrbanFix Prueba** y abrirlo. Si Android lo solicita,
   permitir la instalación desde ese navegador para este archivo.
3. Elegir **Actualizar** si ya está instalada UrbanFix Prueba. No hace falta
   desinstalarla ni reemplazar UrbanFix de producción; conservá los borradores.
4. Comprobar en Ajustes → Aplicaciones → UrbanFix Prueba la versión 1.5.1.
   La evidencia de Expo y del APK distingue el número interno 2 del lote anterior.
5. Abrir directamente la aplicación instalada; esta entrega no usa Expo Go ni
   necesita que la computadora mantenga abierto un servidor de desarrollo.

### iPhone

1. Abrir **TestFlight** con la cuenta que ya tiene acceso a UrbanFix.
2. Elegir UrbanFix → versiones anteriores/detalles y comprobar **1.5.1 (41)**.
3. Elegir **Actualizar** o **Instalar**. Conservá la instalación y los datos
   existentes; esta actualización sustituye la versión anterior de TestFlight.
4. Si todavía no aparece, revisar el procesamiento y la disponibilidad de ese
   número en App Store Connect. Un IPA de distribución App Store no se instala
   directamente desde Safari: debe estar procesado y disponible en TestFlight.

## Qué comprobar ahora

Usar una cuenta propia de prueba. Los datos nuevos se guardan en la misma
plataforma alojada: identificarlos como **PRUEBA MOBILE 26-11** y no enviar
propuestas, mensajes, cobros, publicaciones ni notificaciones a otras personas.

| Paso | Comprobación en cada teléfono | Resultado esperado |
| --- | --- | --- |
| 1 | Cerrar completamente y abrir; volver desde segundo plano; reiniciar el teléfono | Inicio recuperable, sin pantalla blanca y con la cuenta correcta |
| 2 | Acceder con Google; comprobar el formulario de correo y contraseña sin compartirlos | Regreso a la app y navegación disponible; teclado y campos utilizables |
| 3 | Abrir Inicio, Proyectos, Mapa, Notificaciones y Más; entrar y volver | Se conserva la navegación y no se cambia de cuenta |
| 4 | Abrir trabajos con ubicación y uno sin coordenadas | Mapa encuadrado en una zona válida; solo aparecen puntos con coordenadas válidas, sin inventar una ubicación |
| 5 | Rechazar GPS y usar el mapa; luego permitir ubicación al usar la app | El rechazo permite continuar; al autorizar, se puede centrar y elegir una ubicación |
| 6 | Abrir un proyecto existente; consultar detalle y volver; probar un borrador ficticio | Datos de la cuenta correctos y borrador conservado, sin sustituir otro trabajo |
| 7 | Abrir información con Internet; activar modo avión; reconectar y reintentar | Aviso claro sin conexión y recuperación posterior. La caché no garantiza todos los módulos ni permite enviar cambios sin Internet |
| 8 | Revisar permiso de notificaciones en Ajustes y la pantalla Notificaciones | La app no se bloquea. La recepción remota queda pendiente: no se enviará ningún aviso en esta ronda |

Registrar por separado Android e iOS: versión, paso, resultado y captura del
problema si aparece. No compartir contraseñas, códigos ni tokens del teléfono.
Un caso que funciona en un sistema no cierra automáticamente el otro.

## Límites del lote

**Actualización del servidor, 26/11:** la corrección de ubicación y el servicio de
notificaciones ya están publicados en `urbanfix.com.ar`, commit `6d67bae`, con la
migración `20261126121411` aplicada. Pasaron 39 pruebas locales, ocho comprobaciones
de permisos en la base alojada y ocho comprobaciones HTTP de producción. No hace
falta reconstruir ni reinstalar las versiones indicadas arriba. Cerrar y abrir la
app permite volver a intentar el registro del teléfono.

El envío sigue explícitamente apagado. Se puede probar el registro con permiso
concedido y el recorrido proyecto → presupuesto guardado → reapertura → mapa.
Los presupuestos antiguos sin coordenadas necesitan una ubicación de obra explícita;
el servidor no deduce un punto desde la dirección particular del contacto.

No habilitar el envío para solucionar un error de registro del teléfono. La recepción y apertura
de avisos se probarán en una ronda posterior, autorizada y limitada a estos dos
teléfonos. Los criterios físicos de Cierre Mobile permanecen abiertos hasta
registrar sus resultados.

## Evidencia técnica

- Fuente y 400 pruebas locales: `mobile-grouped-delivery-2026-11-26.json` en
  `apps/mobile/dist/`, con desglose de 361 pruebas nativas y 39 del servidor.
- Archivo de fuentes y exportaciones locales revisados; secretos excluidos.
- Android: perfil `preview`, APK firmado con la credencial existente.
- iPhone: perfil `demo-ios`, firma de distribución existente; TestFlight no
  equivale a aprobación ni publicación pública de App Store.
- Los enlaces, estados finales, huellas de instaladores y cualquier limitación
  de procesamiento se conservan en el registro de entrega de esta fecha.
- Registro final: `apps/mobile/dist/mobile-installable-delivery-2026-11-26.json`.
  Ambos instaladores se descargaron y revisaron; la firma del APK coincide con
  la instalación de prueba anterior y el perfil del IPA declara APNs de producción.
  No se encontraron archivos privados de configuración entre las rutas del
  instalador ni la clave privada FCM en ninguno de los dos paquetes JavaScript.
- El primer intento de carga con notas automáticas fue rechazado antes de
  programarse porque esa opción requiere otro plan de Expo. La carga correcta
  usa el mismo instalador sin esa opción; la guía de pruebas queda aquí.

Referencias: [distribución interna de Expo](https://docs.expo.dev/build/internal-distribution/)
y [carga de iOS para TestFlight](https://docs.expo.dev/submit/ios/).
