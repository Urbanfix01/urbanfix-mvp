# Publicación de avances en Admin Cierre Mobile

24/11/2026, Argentina. Solicitud del titular: publicar los cierres de puntos y
continuar con los pendientes. Se publicaron los avances comprobados, conservando
la distinción entre trabajo técnico local y ejecución física en cada plataforma.

## Resultado publicado y releído

Destino: [Admin Cierre Mobile](https://urbanfix.com.ar/admin?tab=mobile-cierre).
Proyecto de datos: Urbanfix_AR (`jfqutuptbrgtwbofpawp`). Tabla:
`public.admin_mobile_closure`, etapa `mobile-1`.

Se agregaron **58 revisiones técnicas**, correspondientes a 29 puntos con revisión
separada de Android e iOS:

| Bloque | Puntos | Revisiones por plataforma | Total |
| --- | --- | --- | --- |
| Acceso, registro y sesión | MACC-01 a 06 | 6 Android + 6 iOS | 12 |
| Perfil profesional | MPER-01 a 05 | 5 Android + 5 iOS | 10 |
| Cliente, solicitudes, propuestas y mensajes | MCLI-01 a 06 | 6 Android + 6 iOS | 12 |
| Dashboard, trabajos y agenda | MOPE-01 a 06 | 6 Android + 6 iOS | 12 |
| Mis proyectos y Nuevo proyecto | MPRY-01 a 06 | 6 Android + 6 iOS | 12 |

Cada registro lleva definición vigente del criterio, evidencia, versión local,
plataforma y próximo recorrido pendiente. Los primeros 46 registran la suite
acumulada de 302 pruebas del bloque MOPE; los 12 de proyectos registran las 319
pruebas posteriores. Las evidencias incluyen el resumen SHA-256 de su exportación.

Las 58 revisiones quedaron **En curso** (`in_progress`), sin fecha de finalización.
Identifican expresamente que son pruebas técnicas locales con servicios ficticios,
no certificaciones de instalación ni de los servicios alojados. No se atribuyeron
al titular acciones de QA que no informó.

La publicación se hizo mediante la conexión administrativa de datos, en dos
transacciones que solo insertaron los 46 y 12 registros nuevos. No reemplazó
revisiones existentes. El autor de app (`updated_by`) quedó nulo: las notas
identifican al asistente y el pedido del titular, sin suplantar una cuenta.

Una lectura independiente confirmó 58 registros nuevos en curso, versión 1,
sin autor humano atribuido y sin fecha de cierre. Los tres cierres físicos
anteriores conservan sus versiones:

| Punto | Plataforma | Versión de revisión | Evidencia anterior conservada |
| --- | --- | --- | --- |
| MNAV-01 | Android | 5 | Galaxy A06 SM-A065M/DS, UrbanFix Prueba 1.5.1, cuatro recorridos de arranque y recuperación informados por el titular. |
| MNAV-01 | iOS | 6 | iPhone 13, 1.5.1 (39), arranque y recuperación informados por el titular. |
| MNAV-02 | iOS | 6 | Misma instalación, cinco entradas profesionales informadas por el titular. |

Inventario total de revisiones almacenadas después de publicar, incluyendo las
anteriores: Android, 1 completada y 34 en curso; iOS, 2 completadas, 32 en curso
y 2 pendientes. Son **71 revisiones guardadas**, no el total de criterios del
catálogo: los criterios sin registro continúan pendientes por definición.

## Evidencia y límites

Archivos locales en `apps/mobile/dist/`:

- `admin-mobile-review-publication-2026-11-24.json`: primer lote de 46.
- `admin-mobile-projects-publication-2026-11-24.json`: segundo lote de 12.
- `admin-mobile-publication-verification-2026-11-24.json`: lectura posterior.

Los informes de cada bloque conservan su contexto histórico. Sus frases
anteriores sobre no publicar estados describen el momento de esas pruebas;
esta nota documenta la publicación posterior autorizada.

No hubo una nueva entrega Android/iOS, compilación EAS, envío a tiendas, OTA,
push de código ni despliegue web en esta operación. Se actualizaron los registros
que consume el Admin ya existente. No se cambiaron esquemas, permisos, tarifas,
contactos ni proyectos de usuarios. La comprobación posterior fue de datos; no
incluyó una nueva inspección visual autenticada del panel.

Los siguientes cierres requieren ejecutar los recorridos pendientes en la nueva
entrega de prueba, con cuentas QA y los servicios alojados. No se cerrarán por
el solo hecho de haber aprobado pruebas automatizadas.
