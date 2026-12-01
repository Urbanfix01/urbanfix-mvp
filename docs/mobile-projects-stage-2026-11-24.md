# Cierre Mobile: Mis proyectos y Nuevo proyecto

24/11/2026, Argentina. Preparación local de MPRY-01 a MPRY-06, después de
Dashboard, trabajos y agenda. Mantiene colores, navegación, controles y los
cuatro pasos actuales: Proyecto, Ubicación, Terreno y Revisión.

Los seis puntos tienen comprobación técnica local. Su cierre funcional en Android
e iOS requiere probar la nueva entrega en los teléfonos y el respaldo con los
servicios alojados. La exportación local no es un APK, IPA ni publicación OTA.

## Cambios y evidencia

| Punto | Resultado local |
| --- | --- |
| MPRY-01 | Proyectos por cuenta y país; ocultamiento inmediato de filas anteriores al cambiar cuenta o país, cancelación de respuestas viejas y paginación completa. |
| MPRY-02 | Búsqueda por nombre o editor sin distinguir acentos, filtros combinados, botón Limpiar filtros y mensajes distintos para cuenta vacía, sin coincidencias y consulta incompleta. |
| MPRY-03 | Regreso entre pasos que conserva datos, confirmación al descartar, bloqueo durante guardado y reutilización del registro ya guardado si falla la navegación. |
| MPRY-04 | Nombre obligatorio, frente/fondo de 1 a 100 m y altura de 0,5 a 6 m. Un mismo parser decimal valida y guarda; rechaza exponentes, hexadecimales e importes no finitos. |
| MPRY-05 | Cliente opcional, consulta completa de contactos por titular y verificación de cuenta al finalizar. Reintento conserva el formulario y la elección reutiliza el vínculo sin copiar la dirección particular como dirección de obra. |
| MPRY-06 | Guardado local durable y respaldo confirmado por identidad completa de la versión. Un fallo de nube conserva el documento y comunica respaldo pendiente. |

Las consultas paginan según las filas efectivamente recibidas, incluso cuando el
servidor limita una página por debajo de lo pedido. Solicitan total exacto y
rechazan conteos cambiantes, respuestas repetidas o incompletas. El selector de
clientes deja de truncarse en 500 contactos. Mantiene el campo actual
`technician_user_id`; no migra ni modifica contactos.

El adaptador de nube verifica cuenta antes y después de leer o guardar. Cada
consulta y lectura de sesión tiene un límite de 12 segundos. El intento de
respaldo tras crear tiene un límite de 15 segundos; el trabajo ya iniciado puede
terminar luego y solo confirmar su cuenta. Un error de comunicación no borra el
proyecto guardado ni se presenta como historial vacío.

Un acuse de inserción debe coincidir en cuenta, país, identificador de versión,
editor, proyecto y resumen del documento. Un reintento por versión duplicada
consulta y comprueba esa misma identidad. La aplicación no anuncia respaldo
solo porque una operación terminó sin mensaje de error.

Se conserva el mecanismo existente de copias por cuenta y país, verificación del
documento y recuperación de índices interrumpidos. Los documentos con un país o
un titular de contacto explícitamente distinto se rechazan sin modificarlos.
Una creación comprueba la sesión otra vez antes de escribir su copia local.

Los proyectos nuevos siguen siendo planos libres sin muros ni precios asignados.
No se modificaron tarifas, coeficientes, presupuestos ni datos de clientes.

## Verificación local

- Suite móvil completa: **319 pruebas aprobadas**, sin fallos ni omisiones.
- Comprobación de tipos: aprobada (`tsc --noEmit`).
- Exportación JavaScript/Hermes Android e iOS: aprobada con variante preview.
- Pruebas con cuentas, almacenamiento y servicios simulados; sin crear proyectos
  ni contactos QA en producción.
- Revisión de diferencias: sin errores de espacios.

Las 17 pruebas nuevas cubren límites reducidos del servidor, 540 contactos,
respuestas tardías por cambio de cuenta, acuses y duplicados, números inválidos,
país y contacto inconsistentes, alta durante cambio de sesión, navegación después
de guardar, reintento del selector, dirección de obra independiente, errores de
respaldo, cambio de país y cuenta, búsqueda, filtros y mensajes de lista vacía.
Se conservaron las pruebas anteriores de copias, restauración y pasos del asistente.

Registros locales en `apps/mobile/dist/`:

- `projects-all-2026-11-24.log`
- `projects-types-2026-11-24.log`
- `projects-export-2026-11-24.log`
- `projects-stage-2026-11-24/metadata.json`

Paquetes exportados:

| Plataforma | Archivo | SHA-256 |
| --- | --- | --- |
| Android | `_expo/static/js/android/index-5a1ce9ed005ff8dca018dcc16c2c3f9a.hbc` | `e17f11a13352e74786119d9f81a2ad38428ee1ad7225d444c9ad699b56dedfa2` |
| iOS | `_expo/static/js/ios/index-8e981e469f793d15dc7e8723f2e09174.hbc` | `44eb0f73fff5b80f45675537f38bc37411c9ce779f9b2762066d065f5dafc36a` |

## Pendiente para cerrar por plataforma

En la futura entrega de prueba, con cuentas QA:

1. Crear un proyecto AR y otro UY, cambiar país y cuenta y comprobar separación.
2. Buscar por nombre y editor, limpiar filtros, probar sin coincidencias e historial vacío.
3. Completar los cuatro pasos, volver y cancelar una salida; crear una sola vez.
4. Probar nombre vacío y medidas fuera de rango, corregir y revisar antes de guardar.
5. Crear con y sin cliente y reutilizar un contacto sin cambiar su dirección.
6. Crear sin conexión, reabrir la copia, reconectar y confirmar el respaldo; recuperarlo
   desde otra instalación de la misma cuenta y país. La disponibilidad de la sesión
   guardada conserva los límites documentados por el bloque de Acceso.

El siguiente bloque del catálogo es Ubicación, GPS y mapas. Este informe no
certifica GPS, permisos, mapas, recuperación desde otro dispositivo ni ejecución
física de las nuevas correcciones.
