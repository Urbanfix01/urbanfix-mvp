# Mobile: pendientes de navegacion preparados localmente

24/11/2026, Argentina. Rama `codex/mobile-navigation-2026-11-24`.
Continua el lote local del primer bloque de Cierre Mobile. El titular pidio
avanzar mientras aplaza el ingreso por Expo Go. No se hicieron publicaciones,
compilaciones EAS, envios a tiendas ni cambios de estados en Admin.

## Correcciones

- **Mas y herramientas web:** Android confirma la apertura del navegador antes
  del regreso. Se espera una transicion real de regreso a la app para liberar
  los accesos. Un evento activo repetido no libera un intento; un regreso muy
  rapido tampoco deja los accesos bloqueados. iOS conserva la espera al cierre
  de Safari. Un intento anterior no libera uno nuevo y los observadores se
  retiran al salir de la pantalla. Los enlaces conservan la sesion web separada.
- **Enlaces a Nuevo proyecto:** se abre otra instancia en lugar de modificar
  los parametros del formulario actual. El pais de cada alta queda fijo desde
  su apertura, aun si otro emisor intenta cambiar sus parametros. Volver recupera
  el formulario anterior con su contexto.
- **Enlaces al catalogo:** cada recepcion abre el filtro solicitado en una nueva
  instancia, aunque el usuario haya cambiado manualmente el filtro de la vista
  anterior. Volver recupera esa vista anterior.
- **Atras en el asistente:** el regreso del sistema recorre los pasos, como la
  flecha visible. En el primer paso se confirma el descarte si hay datos nuevos.
  Cancelar conserva los datos; una confirmacion reenvia la accion original.
  No se abandona la pantalla durante la creacion. La ficha solo se abre despues
  de guardar el proyecto local; un fallo de respaldo cloud no borra esa copia.
- **Editor integrado:** la prevencion de salida usa el mecanismo compatible con
  la pila nativa. El estado de cambios del editor se comunica a esa prevencion,
  y una confirmacion conserva la accion de regreso original. La prueba del gesto
  real de iOS continua pendiente.
- **Perfil cliente:** al volver de otra pestana o actualizar, se conservan los
  campos editados sin guardar y se refrescan los demas. Un cambio hecho durante
  un guardado tampoco se descarta por su confirmacion. Las respuestas anteriores
  al guardado y las recibidas despues de abandonar la pantalla se ignoran.
- **Confirmacion del perfil:** se actualizan solo nombre, telefono y ciudad,
  filtrando el propietario de la pantalla y verificando su identidad antes del
  envio. No se reescriben `id`, email, permisos, publicacion ni aprobacion. La fila
  confirmada por el servidor es obligatoria; cero filas o una negativa conservan
  los datos para reintentar y no anuncian exito. No se alteraron permisos de base.
- **Controles y areas seguras:** el aviso de un enlace del otro espacio respeta
  el margen superior. El mapa cliente identifica abrir y cerrar para lectores de
  pantalla; cerrar dispone de un area de 44 puntos. Los campos del perfil cliente
  tienen nombres accesibles.

## Verificacion y evidencia

Se usan los componentes reales con adaptadores nativos y servicios ficticios.
Los routers instalados verifican la conservacion de la pantalla y el pais al
recibir enlaces, y el regreso a la instancia anterior. No se inicia sesion con
cuentas reales ni se modifica informacion real durante estas pruebas.

- `tests/navigationShell.test.mjs`: regreso desde navegador por plataforma,
  enlaces, avisos, aislamiento de cuenta y recuperacion del inicio.
- `tests/navigationForms.test.mjs`: pasos del asistente, descarte, guardado en
  curso, pais fijo y cancelacion/confirmacion de salida del editor.
- `tests/clientProfileDraft.test.mjs`: ediciones conservadas, cambios durante un
  guardado, lectura atrasada, propietario distinto y confirmacion de la fila.

Los fallos de navegador, enlaces, salida del asistente/editor y perfil se
reprodujeron antes de sus correcciones. Los logs de antes/despues se conservan
localmente, ignorados por Git, en `apps/mobile/dist`.

Resultado final del lote:

- **124/124 pruebas aprobadas**, sin fallos, omisiones ni cancelaciones.
- TypeScript aprobado, sin errores.
- Exportacion local JavaScript/Hermes de Android e iOS aprobada. No es una
  compilacion nativa con Gradle/Xcode ni acredita ejecucion fisica o distribucion.
- Revision final de los cambios sin hallazgos accionables nuevos; conservadas
  las dependencias, versiones de la app y los cambios locales anteriores.
- `npm run test:navigation` incluye ahora las regresiones de formularios y perfil
  cliente, ademas de arranque y navegacion.

Evidencia local final:

- `apps/mobile/dist/navigation-pending-all-tests-final-2026-11-24.log`
- `apps/mobile/dist/navigation-pending-typecheck-final-2026-11-24.log`
- `apps/mobile/dist/navigation-pending-export-final-2026-11-24.log`
- `apps/mobile/dist/navigation-pending-final-2026-11-24/metadata.json`

Para repetir la suite completa desde PowerShell, en `apps/mobile`:

```powershell
$env:URBANFIX_WEB_ROOT = '<checkout de Urbanfix01/urbanfix_web>'
$files = @(rg --files tests -g '*.test.mjs')
node --test @files
npm.cmd run typecheck
```

## Pendientes fisicos que se conservan

| Criterio | Lo que falta comprobar en telefono |
| --- | --- |
| MNAV-02 Android | Las cinco entradas, pestaña activa y Atras en la version identificada. MNAV-01 del APK ya probado no acredita este recorrido. |
| MNAV-03 | Cuenta cliente disponible, recorrido de las cuatro entradas y conservacion del perfil al alternar pestanas. |
| MNAV-04 | Abrir cada herramienta web, regresar y verificar la cuenta del navegador; mapa de trabajos en la nueva entrega. |
| MNAV-05 | Enlaces con app abierta/cerrada; asistente y editor con boton Android y gesto iOS; cancelar descarte y regreso rapido. |
| MNAV-06 | Teclado, texto ampliado, lector de pantalla, recorte superior y zonas de gestos en ambos equipos. |

La sesion de Expo Go sigue esperando instalar la version compatible con SDK 54
y confirmar su apertura. El titular informo Expo Go 58.0.5 y acceso LAN correcto;
ver [preparacion y limites](expo-go-android-2026-11-24.md).
Expo Go no acredita Google, push ni una compilacion de tienda. Las pruebas
fisicas y cierres anteriores se conservan con el alcance de sus builds originales.
