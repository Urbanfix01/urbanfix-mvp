# Cierre Mobile: ubicación, mapas y recuperación de proyectos

25/11/2026, Argentina. Avance local de MLOC-01 a MLOC-06 y MFIC-01 a MFIC-05.
Estos bloques conservan las pruebas físicas pendientes por plataforma. El estado
general de Mobile se documenta en `mobile-closeout-2026-11-25.md`.

## Ubicación, GPS y mapa operativo

El GPS comprueba si el servicio del teléfono está activo y consulta el permiso
existente antes de pedirlo. Un rechazo permanente no dispara solicitudes repetidas.
Cada operación tiene un límite de espera y una respuesta tardía no sustituye las
coordenadas manuales ni completa un formulario de otra cuenta. El permiso es solo
con la app en uso; no se agregó seguimiento en segundo plano.

Las coordenadas manuales admiten coma o punto decimal y signo; rechazan campos
vacíos, exponentes, hexadecimales, rangos inválidos y el origen `(0,0)`. Cuando el
GPS no informa precisión se indica su ausencia, sin inventar cero metros. Quitar
el punto también cancela la selección pendiente. La ubicación sigue siendo opcional
y no se interpreta como dato catastral ni habilitación para construir.

La selección del mapa se resuelve por identificador y cuenta sobre los datos
actuales. Desaparece si el trabajo se retira, si la cuenta cambia o si falla la
lectura. Incluye actualización explícita y desplazamiento del panel en teléfonos
pequeños. Conserva la dirección de obra, muestra los trabajos sin coordenadas y
no sustituye importes desconocidos por un precio visible de cero.

Se corrigió además el recorrido Proyecto → presupuesto → mapa: el editor envía
la dirección y el punto de la obra en los campos que consume el mapa. El servicio
de presupuestos valida y guarda esos campos sin modificar la dirección particular
del contacto. Las columnas ya existen; no se aplicaron migraciones. Si un servidor
anterior confirma el presupuesto sin confirmar su ubicación, la app conserva el
identificador y avisa que la ubicación sigue pendiente; no repite la creación.
La corrección del servicio está preparada en el repositorio web y debe publicarse
junto con la futura entrega móvil. El recorrido en producción aún no está probado.
Ver `docs/mobile-quote-location-2026-11-25.md` del repositorio web canónico.

MLOC-03 Android tiene un bloqueo de configuración comprobado: la configuración
local no tiene clave Maps Android, y las lecturas de nombres de variables de
Expo preview y production no listan ninguna de las claves compatibles. No se
leyeron sus valores ni se crearon credenciales. iOS usa el proveedor nativo
predeterminado de mapas; la ausencia de una clave Google para iOS no demuestra un
fallo de Apple Maps. Ambas plataformas requieren la prueba del build instalado.

## Ficha, versiones, restauración y copias editables

La ficha verifica cuenta y país antes de presentarse. Un cambio de proyecto
invalida el contenido anterior; las consultas tardías no reemplazan la ficha o
el historial actuales. Si falla una página posterior del historial se conservan
las versiones ya leídas. Las lecturas tienen un límite de espera recuperable.

Restaurar requiere confirmación. Crea una nueva versión de la misma cuenta,
país, proyecto y editor; revalida la sesión antes de escribir y conserva los
archivos anteriores. Cancelar no modifica nada. Los botones simultáneos no duplican
la operación. Un fallo de sincronización conserva el guardado local y anuncia
respaldo pendiente.

Exportar requiere consentimiento sobre los datos privados de cliente y ubicación.
Se revalida la cuenta antes de escribir y antes de compartir; una selección que
llega después de cambiar de cuenta no abre el diálogo. La copia temporal tiene
nombre independiente y se retira tras compartir, con espera limitada de limpieza.
Una entrega ya confiada al sistema para compartir no se puede revocar retroactivamente.

Mis proyectos agrega **Importar copia de proyecto**. El selector del sistema toma
solo el archivo elegido, muestra una revisión y guarda únicamente después de
confirmar. El importador verifica formato, versión, tamaño, cuenta, país, identidad
del proyecto, selecciones auxiliares y resumen del documento. Importar crea una
nueva versión sin sobrescribir la original. Un fallo de navegación permite abrir
el registro ya importado sin repetirlo. No se anuncia respaldo hasta comprobarlo.
Las copias temporales del selector se eliminan; no se borra el archivo original.

El formato actual de exportación incluye `exportVersion: 1` y `documentDigest`,
independiente del resumen histórico del servidor. Esto permite reabrir documentos
JSONB con claves reordenadas. Las copias antiguas sin esta verificación no se
importan como si fueran válidas; se conserva el archivo y se explica el límite.
El resumen detecta cambios del documento; no es una firma de autor ni concede
permisos sobre cuentas ajenas. Los proyectos existentes conservan su formato.

Se agregó `expo-document-picker` **14.0.8**, fijado y compatible con Expo SDK 54;
se actualizó su archivo de dependencias. Esta parte requiere una nueva compilación
nativa. No es una actualización apta para enviar solo como JavaScript a una
instalación que todavía no incluya ese módulo.

La restauración y las copias admiten los tipos de historial reconocidos. La edición
integrada sigue limitada a Plano libre; los otros editores continúan pendientes
de integración móvil. No se cambiaron precios, tarifas ni coeficientes.

## Configuración de notificaciones Android

La configuración admite `GOOGLE_SERVICES_JSON` o `GOOGLE_SERVICES_FILE` como ruta
privada al archivo de configuración del cliente Firebase. No se configuró ningún
archivo real. El perfil EAS preview declara explícitamente su entorno preview.
El archivo de cliente Firebase y la credencial privada de envío FCM V1 tienen
funciones distintas; esta preparación no crea ni concede acceso a ninguna de ellas.

Referencias: [Firebase y FCM en Expo](https://docs.expo.dev/push-notifications/fcm-credentials/),
[selector de documentos SDK 54](https://github.com/expo/expo/blob/sdk-54/docs/pages/versions/v54.0.0/sdk/document-picker.mdx),
[variables de Expo](https://docs.expo.dev/eas/environment-variables).

## Verificación

- **342 pruebas aprobadas**, sin fallos, omisiones ni cancelaciones: 23 nuevas
  sobre la base de 319.
- **19 pruebas del servicio web aprobadas**, sin fallos ni omisiones, para el
  guardado de ubicación, compatibilidad anterior y permisos comerciales.
- Tipos aprobados; dependencias compatibles según `expo install --check`.
- Exportaciones locales finales de JavaScript/Hermes Android e iOS aprobadas.
- Pruebas con almacenamiento, GPS, archivos y servicios ficticios; no se realizaron
  envíos, cobros, importaciones ni modificaciones de datos reales de usuarios.
- Sin EAS Build, Submit, OTA, push de código ni despliegue web.

Evidencias en `apps/mobile/dist/`:

- `mobile-closeout-all-2026-11-25.log`
- `mobile-closeout-types-2026-11-25.log`
- `mobile-closeout-export-quote-final-2026-11-25.log`
- `mobile-closeout-quote-final-2026-11-25/metadata.json`
- `mobile-closeout-env-metadata-2026-11-25.json`
- `mobile-closeout-config-2026-11-25.json`
- `mobile-closeout-builds-2026-11-25.json`

| Plataforma | Paquete local | SHA-256 |
| --- | --- | --- |
| Android | `android/index-8fc9c2ddcedfbed4f64d2b97a004b123.hbc` | `ce4d8d072711b9838fbd1e6ea94e2eabb684800e0e6b69472731d3a8b0440bdc` |
| iOS | `ios/index-bd64535f02ebd125d8aa074d8e858ce4.hbc` | `c0b1c69ad7381126f48ee439dc66581b47035afca4c315f28354ece296a8c1ec` |

La primera publicación de seguimiento conservó la evidencia anterior de 340
pruebas en 23 revisiones nuevas. Una actualización posterior de MLOC-06 registra
los dos casos y las exportaciones finales del recorrido al presupuesto; las otras
revisiones conservan su evidencia histórica, sin atribuirles pruebas físicas.

Estas exportaciones no acreditan firma, instalación, cartografía real, recepción
push, permisos del sistema, selector de archivos ni restauración entre dispositivos.
Esas comprobaciones siguen abiertas en el catálogo por cada plataforma.
