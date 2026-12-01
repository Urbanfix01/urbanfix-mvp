# Maps Android: clave cargada y configuración verificada

26/11/2026, Argentina. El titular autorizó cargar la clave guardada en el archivo
privado para los entornos preview y production de Expo, sin publicar.

Se creó `GOOGLE_MAPS_ANDROID_API_KEY` en el proyecto Expo
`834bb60b-4d87-4372-9495-7d3b48b30b4b`, con alcance PROJECT y visibilidad SENSITIVE,
asociada a ambos entornos. Una lectura independiente posterior confirmó que los
dos reciben exactamente la clave entregada. La clave no se imprimió ni se incluyó
en este informe. Se agregó también a `.env.local` para la configuración local,
conservando las variables existentes.

La introspección de Expo se ejecutó con esa clave real y los archivos cliente
Firebase de cada variante; su respuesta completa se procesó en memoria y solo se
guardaron resultados sin valores de claves.

| Comprobación | Preview | Production |
| --- | --- | --- |
| Paquete | `com.urbanfix.app.preview` | `com.urbanfix.app` |
| Clave de Expo idéntica al archivo privado | Aprobada | Aprobada |
| Clave incorporada al metadato Maps del manifiesto Android | Aprobada | Aprobada |
| Indicador de mapas de la app activado | Aprobada | Aprobada |
| Firebase coincide con paquete y `urbanfix-crm-backend` | Aprobada | Aprobada |
| Canal de avisos default | Aprobada | Aprobada |
| Ausencia de permiso de ubicación en segundo plano | Aprobada | Aprobada |
| Control local de configuración Android | Aprobado | Aprobado |

Se comprobó que `.env.local`, el archivo privado de Maps y ambos archivos cliente
Firebase están ignorados por Git. `.easignore` excluye `.env.*` y `.secrets/` del
paquete de fuentes; las futuras compilaciones remotas recibirán las variables
mediante Expo. No se cambiaron archivos de lógica de la app en esta intervención.

El control aprobado confirma la configuración previa a compilar. No acredita
autorización de Google Maps en el teléfono, cartografía visible, facturación
habilitada ni las restricciones efectivas de la clave en Google Cloud. Estas
últimas fueron configuradas por el titular y no se consultaron mediante la API de
Google. Para una entrega por Google Play hay que revisar además su certificado
de firma de distribución, que puede diferir del certificado de compilación Expo.

Una intervención posterior del 26/11 completó **FCM V1 para ambos paquetes en
Expo**, con una cuenta dedicada, autenticación y permiso de envío verificados.
La excepción temporal de creación de claves se retiró y el bloqueo quedó activo.
Ver el detalle en la [guía de entrega agrupada](mobile-grouped-delivery-2026-11-25.md).
El servicio de envío, su programación y las migraciones permanecen preparados
localmente y pendientes de activación futura.

No se ejecutaron EAS Build, Submit, OTA, despliegue web, migraciones remotas,
envíos de notificaciones ni nuevos cierres de Admin. Las pruebas físicas siguen
pendientes. La suite histórica de 356 pruebas no se repitió por este cambio de
configuración; se ejecutaron las comprobaciones reales descritas arriba.

Evidencias en `apps/mobile/dist/`:

- `android-maps-env-before-2026-11-26.json`
- `android-maps-env-saved-2026-11-26.json`
- `android-maps-config-verified-2026-11-26.json`
- `android-delivery-preview-2026-11-26.json`
- `android-delivery-production-2026-11-26.json`
- `android-maps-private-files-2026-11-26.json`
- `android-push-readiness-2026-11-26.json`

Este avance actualiza la [guía de entrega agrupada](mobile-grouped-delivery-2026-11-25.md)
sin convertir los criterios físicos de Cierre Mobile en comprobados.
