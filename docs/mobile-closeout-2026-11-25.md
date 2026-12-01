# Estado del cierre Mobile

La preparación posterior de mapas y notificaciones, sin nueva publicación, está
en [Entrega agrupada Android](mobile-grouped-delivery-2026-11-25.md). Los conteos
de Admin de este informe corresponden a la lectura indicada a continuación.

25/11/2026, Argentina. **La sección completa sigue abierta.** Se mantiene el alcance
de app integral; los accesos web existentes no se certifican como pantallas propias.
La decisión de alcance se consultó al titular y sigue pendiente de respuesta.

## Estado comprobado del catálogo

- 154 puntos en 27 bloques, con 293 revisiones por plataforma.
- 3 comprobadas, 87 en trabajo, 2 bloqueadas y 201 pendientes.
- 94 revisiones guardadas; 199 criterios por plataforma siguen sin registro.
- 0 revisiones con definición desactualizada.
- Lectura independiente de Supabase posterior a la segunda revisión: 2026-11-25T04:43:21.168495+00:00.

Se agregaron 23 revisiones: 21 avances de ubicación/recuperación y dos bloqueos
Android. No se marcaron puntos nuevos como comprobados por ejecutar pruebas locales.
Los cierres históricos MNAV-01 Android (revisión 5), MNAV-01 iOS (6) y MNAV-02 iOS
(6) se conservaron sin cambios.

| Bloque | Puntos | Comprobadas | En trabajo | Bloqueadas | Pendientes |
| --- | --- | --- | --- | --- | --- |
| MNAV · Inicio y navegación integral | 6 | 3 | 8 | 0 | 1 |
| MACC · Acceso, registro y sesión | 6 | 0 | 12 | 0 | 0 |
| MPER · Perfil profesional, marca y cobertura | 5 | 0 | 10 | 0 | 0 |
| MCLI · Cliente: solicitudes, propuestas y mensajes | 6 | 0 | 12 | 0 | 0 |
| MOPE · Dashboard, trabajos y agenda | 6 | 0 | 12 | 0 | 0 |
| MPRY · Mis proyectos y Nuevo proyecto | 6 | 0 | 12 | 0 | 0 |
| MLOC · Ubicación, GPS y mapas | 6 | 0 | 11 | 1 | 0 |
| MFIC · Ficha de obra, versiones y recuperación | 5 | 0 | 10 | 0 | 0 |
| MDAT · Datos del proyecto y cómputos | 5 | 0 | 0 | 0 | 10 |
| MPLA · Plano libre y edición táctil | 6 | 0 | 0 | 0 | 12 |
| MCAS · Casa modelo, ambientes e instalaciones | 5 | 0 | 0 | 0 | 10 |
| MSIS · Sistemas constructivos y calculadoras 3D | 6 | 0 | 0 | 0 | 12 |
| MRED · Redes de agua y colector | 5 | 0 | 0 | 0 | 10 |
| MCAT · Catálogo y precios de mano de obra | 5 | 0 | 0 | 0 | 10 |
| MMAT · Materiales, imágenes y renders | 5 | 0 | 0 | 0 | 10 |
| MCON · Clientes e historial comercial | 5 | 0 | 0 | 0 | 10 |
| MPRE · Presupuestos y documentos comerciales | 7 | 0 | 0 | 0 | 14 |
| MCAJ · Caja y cobros del profesional | 6 | 0 | 0 | 0 | 12 |
| MFIN · Finanzas, gastos, deudas y metas | 7 | 0 | 0 | 0 | 14 |
| MCOM · Comunidad y contenido | 4 | 0 | 0 | 0 | 8 |
| MEDU · Escuelita y normativas | 4 | 0 | 0 | 0 | 8 |
| MSOP · Soporte y seguimiento | 4 | 0 | 0 | 0 | 8 |
| MNOT · Notificaciones y enlaces de actividad | 5 | 0 | 0 | 1 | 9 |
| MCUE · Preferencias, facturación y legales | 6 | 0 | 0 | 0 | 12 |
| MSEG · Seguridad, accesibilidad y recuperación | 8 | 0 | 0 | 0 | 16 |
| MAND · Android: instalación y Google Play | 7 | 0 | 0 | 0 | 7 |
| MIOS · iOS: instalación y TestFlight | 8 | 0 | 0 | 0 | 8 |

Las columnas de estados cuentan revisiones por plataforma, no funcionalidades
duplicadas. Android tiene sus criterios de distribución e iOS los suyos. La
ausencia de una revisión significa pendiente, nunca comprobado. Este informe
no reemplaza las definiciones ni los recorridos de aceptación del catálogo.

## Trabajo local terminado en esta intervención

GPS con rechazo, servicio apagado, espera acotada y alternativa manual; mapa con
selección actual por cuenta y actualización; historial que conserva páginas;
restauración confirmada sin sobrescritura; exportación privada y reapertura de
copias con revisión e integridad. Se añadió el selector nativo de archivos de
Expo SDK 54. Ver [alcance y pruebas](mobile-location-recovery-stage-2026-11-25.md).

El editor también transmite el punto de obra al presupuesto. La corrección del
servicio que lo guarda está probada localmente en el repositorio web canónico;
requiere publicación coordinada con la entrega móvil. No se modificaron datos
reales ni se acredita todavía el recorrido del mapa en producción.

342 pruebas de la app y 19 del servicio aprobadas; tipos, compatibilidad de
dependencias y exportaciones locales finales Android/iOS aprobadas. Los servicios
y datos QA fueron simulados. La carpeta de
exportación contiene JavaScript/Hermes: no es un instalador firmado ni prueba en
un teléfono. No se generó una nueva entrega en Expo, Play o TestFlight.

## Bloqueos y trabajo para completar el cierre

1. **Mapa Android:** configurar una clave compatible con Maps SDK for Android
   y restricciones de paquete/firma para la variante correspondiente. No aparece
   en la configuración local ni entre los nombres de variables de Expo consultados.
   No se crearon credenciales, no se habilitaron APIs ni se cambió facturación.
2. **Avisos Android:** proveer el archivo de cliente Firebase del paquete correcto
   y revisar la credencial de envío FCM V1 por separado. Se preparó soporte de ruta
   por variable de entorno, sin archivo real. No se verificó la credencial de
   servidor, por lo que no se afirma que exista o falte.
3. **Integración de módulos:** Caja, Finanzas, Clientes, Comunidad, Escuelita y
   preferencias conservan entradas a la web. Su integración propia, y los editores
   distintos de Plano libre, siguen pendientes dentro del alcance integral. Los
   bloques sin revisión Mobile en la tabla deben trabajarse, no cerrarse en lote
   porque la misma funcionalidad haya pasado pruebas de la web.
4. **Entrega agrupada y pruebas reales:** publicar el servicio de ubicación de
   presupuestos junto con la entrega móvil, construir e instalar la versión exacta,
   verificar profesional y cliente, acceso, archivos, reconexión, ubicación,
   mapas, notificaciones, accesibilidad y datos entre dispositivos. El último
   resultado físico informado no incluye las correcciones de este lote.
5. **Tiendas:** comprobar procesamiento/distribución, permisos, fichas y políticas
   de la entrega nueva. Los pagos reales siguen pendientes de validación.

## Compilaciones existentes consultadas

- IOS: 1.5.1 (40), demo-ios, estado EAS FINISHED, creada 2026-11-24T12:22:51.072Z, identificador 45fa6567-0160-47e6-8b21-06726d25a990.
- IOS: 1.5.1 (39), demo-ios, estado EAS FINISHED, creada 2026-11-24T09:59:31.533Z, identificador 72c8499d-7df2-43d5-9a9a-e9ee14cc02e3.
- ANDROID: 1.5.1 (1), preview, estado EAS FINISHED, creada 2026-11-24T09:55:50.867Z, identificador 5f2158ac-ef21-47ee-ae6b-5fb56870beda.
- ANDROID: 1.5.0 (19), production, estado EAS FINISHED, creada 2026-10-20T22:22:13.071Z, identificador d25ade25-ad6e-4cc4-8b7d-87801127be5b.

EAS FINISHED solo acredita la compilación; no acredita disponibilidad o aprobación
en la tienda. El titular confirmó anteriormente iPhone con 1.5.1 (39) y Galaxy A06
con la prueba 1.5.1. Los registros de compilación posteriores no sustituyen ese QA.

La inspección de Google Cloud/Firebase por escritorio no pudo iniciarse porque
el entorno de control no pudo escribir sus archivos de arranque. No hubo acciones
en las consolas. Se consultó al titular si dispone de administración de ambas.

## Evidencia reproducible

Los datos completos, separados por punto y plataforma, están en
`apps/mobile/dist/mobile-closeout-report-2026-11-25.json`. La lectura posterior
de Admin se conserva en `mobile-closeout-verified-records-2026-11-25.json`; el lote
publicado está en `mobile-closeout-publication-2026-11-25.json`, en esa misma carpeta.

La publicación solo insertó esos 23 registros de seguimiento, sin reemplazar
revisiones anteriores. No se atribuyó la prueba al titular: `updated_by` quedó
nulo y las notas identifican al asistente. No se cambiaron proyectos de usuarios,
cuentas, permisos de base, precios, tarifas, suscripciones ni acuerdos legales.

MLOC-06 Android e iOS recibieron después una segunda revisión con la corrección
local Proyecto → presupuesto → mapa y sus pruebas finales. Siguen en trabajo;
las tres revisiones físicas completadas se conservaron sin cambios. El lote
adicional queda en `mobile-closeout-location-followup-2026-11-25.json`.
