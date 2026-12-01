# UrbanFix MVP

## Actualizaciones

- 2026-11-26: servidor de mapas y registro de teléfonos publicado y verificado
  para Android 1.5.1 (2) e iPhone 1.5.1 (41), sin reconstruirlos. Migración
  20261126121411 aplicada; envíos explícitamente apagados y sin programador.
  Ver [pruebas en ambos teléfonos](docs/mobile-install-test-2026-11-26.md).
- 2026-11-26: entrega de prueba firmada: UrbanFix Prueba Android 1.5.1 (2),
  con APK verificado, e iPhone 1.5.1 (41), procesado y disponible en TestFlight
  interno. Conserva las fuentes de las 400 pruebas locales; sin publicación
  pública, cambios del servidor, activación de envíos ni cierres físicos nuevos.
  Ver [instalación y pruebas en ambos teléfonos](docs/mobile-install-test-2026-11-26.md).
- 2026-11-26: servicio de avisos preparado localmente para Android e iPhone:
  destinatarios de prueba delimitados por cuenta y teléfono, recibos separados,
  protección contra reenvíos y avisos locales duplicados en segundo plano.
  Control nativo iOS y asociación APNs comprobados. Sin publicar, aplicar
  migraciones, construir una entrega firmada ni enviar avisos. Ver
  [entrega agrupada](docs/mobile-grouped-delivery-2026-11-25.md).
- 2026-11-26: FCM V1 conectado y releído en Expo para los dos paquetes Android.
  Credencial dedicada con rol exclusivo de Firebase Cloud Messaging; bloqueo de
  creación de claves restablecido y etiqueta temporal retirada. Google validó la
  autenticación y el permiso de envío, sin enviar avisos ni publicar. Siguen
  pendientes el servicio de registro/envío y las pruebas físicas. Ver
  [entrega agrupada](docs/mobile-grouped-delivery-2026-11-25.md).
- 2026-11-26: clave de Maps Android guardada en Expo para prueba y producción,
  con lectura posterior e introspección real de ambos paquetes aprobadas.
  Sin compilación ni publicación; sigue pendiente el mapa en teléfono.
  Ver [configuración verificada](docs/android-maps-config-2026-11-26.md).
- 2026-11-25: preparación agrupada de mapas/avisos Android, con controles previos,
  Firebase de prueba y producción validados y guardados en Expo, reintentos por cuenta, apertura de
  avisos y servicio/cola privados probados localmente. Falta completar credenciales,
  publicar servicios y realizar pruebas físicas; no se construyó ni publicó una
  entrega nueva. Ver [guía de entrega agrupada](docs/mobile-grouped-delivery-2026-11-25.md).
- 2026-11-25: GPS, mapa, ficha de obra, restauración y copias editables preparados
  localmente; 342 pruebas de la app, 19 del servicio de ubicación y exportaciones
  Android/iOS aprobadas. Admin registra 23 revisiones nuevas y conserva los tres
  cierres físicos anteriores. La etapa completa sigue abierta: configuración
  Android, integración de módulos y nueva entrega con pruebas en teléfonos.
  Ver [estado del cierre Mobile](docs/mobile-closeout-2026-11-25.md) y
  [alcance y evidencia](docs/mobile-location-recovery-stage-2026-11-25.md).
- 2026-11-24: Admin Cierre Mobile actualizado con 58 revisiones técnicas de
  Acceso, Perfil, Cliente, Dashboard y Proyectos, separadas por plataforma.
  Se conservan los tres cierres físicos anteriores; ver
  [publicación y pendientes](docs/mobile-admin-progress-publication-2026-11-24.md).
- 2026-11-24: bloque local Mis proyectos y Nuevo proyecto: separación por cuenta
  y país, consultas completas, filtros, alta sin duplicados y respaldo confirmado.
  319 pruebas y exportaciones locales Android/iOS aprobadas; sin nueva entrega.
  Ver [alcance y pruebas de MPRY](docs/mobile-projects-stage-2026-11-24.md).
- 2026-11-24: bloque local de Dashboard, trabajos y agenda: separación entre
  estimaciones y cobros efectivos, oportunidades y trabajos paginados por cuenta,
  borradores de propuesta por pedido, estados coordinados e historial, y agenda
  con visitas, tareas y zona horaria del teléfono. Sin publicación ni cierres
  físicos; ver [alcance y pruebas de MOPE](docs/mobile-operations-stage-2026-11-24.md).
- 2026-11-24: bloque local de Cliente, solicitudes, propuestas y mensajes:
  servicios actuales por cuenta, publicación con fotos privadas y confirmación,
  comparación y elección de propuestas, conversaciones con reintentos y documentos
  autorizados. Sin publicación ni cierres físicos; ver
  [alcance y pruebas de MCLI](docs/mobile-client-stage-2026-11-24.md).
- 2026-11-24: bloque local de Perfil profesional: validación y conservación del
  formulario, especialidades y cobertura sin GPS, imágenes pendientes hasta guardar
  y vista previa privada separada del perfil publicado. Sin publicación ni cierres
  físicos; ver [alcance y pruebas de MPER](docs/mobile-professional-profile-stage-2026-11-24.md).
- 2026-11-24: bloque local de Acceso, registro y sesion: confirmaciones de acceso,
  Google PKCE tras reinicio, recuperacion nativa aislada, vencimiento y salida por
  dispositivo, respuestas tardias de Google/Apple y tareas del perfil limitadas
  a su cuenta. Sin publicacion ni cierre fisico; ver
  [alcance y pruebas de MACC](docs/mobile-access-stage-2026-11-24.md).
- 2026-11-24: ampliacion local de navegacion: regreso desde herramientas web,
  enlaces que conservan el pais y el formulario abierto, salida protegida del
  asistente/editor y borradores del perfil cliente. Sin publicacion ni cierres
  fisicos nuevos; ver [correcciones y pruebas pendientes](docs/mobile-navigation-pending-2026-11-24.md).
- 2026-11-24: MNAV-01 Android cerrado con las cuatro pruebas de arranque y
  recuperación informadas por el titular en UrbanFix Prueba 1.5.1, Galaxy A06.
  Las correcciones locales posteriores siguen pendientes de entrega y QA física.
  Sin nueva publicación; continúa la comprobación de MNAV-02 Android.
  Ver [hallazgos y comprobaciones](docs/mnav-01-android-2026-11-24.md).
- 2026-11-24: primer bloque de Cierre Mobile: recuperación del inicio, navegación
  por cuenta, enlaces internos y regreso. Conserva la interfaz actual y requiere
  comprobación en cada teléfono. Ver [alcance y pruebas](docs/mobile-navigation-stage-2026-11-24.md).
- 2026-11-23: preparación móvil 1.5.1 con editor actualizado, sesión,
  catálogo controlado, solicitud de baja y permisos revisados. Todavía no
  distribuida: faltan migraciones de servicios, Maps, revisión Apple y QA física.
  Ver [estado y comprobaciones](docs/mobile-readiness-2026-11-23.md).
- 2026-10-20: las tarjetas de Todos y Mano de obra tambien muestran vistas
  orientativas de trabajos reconocidos (pilares, contrapisos, muros y otros),
  manteniendo su tipo y tarifa. Los trabajos sin referencia conservan el icono.
- 2026-10-20: renders en las tarjetas y fichas del Catalogo Maestro, con
  ampliacion y acceso directo al material 3D. Conserva el diseno movil original;
  reutiliza las miniaturas de la web y prioriza imagenes publicadas compatibles.
- 2026-10-20: Plano libre integrado dentro de la app: dibujo en metros, piezas,
  aberturas, 3D, computos y borradores de presupuesto, sin abrir el navegador.
  Materiales y renders publicados consultan la misma cuenta que la web.
  El motor compartido se distribuye localmente, no descarga codigo remoto.
  Ver alcance, regeneracion y pruebas en
  [Integrated Design Workspace](docs/mobile-integrated-design.md).
  Todavia requiere QA fisica y una nueva compilacion para las tiendas.
- 2026-10-19: el perfil se actualiza por propietario sin reescribir `id`,
  publicacion ni aprobacion; compatible con los permisos por columna existentes.
- 2026-10-19: redes sociales opcionales; guardado compatible con los campos
  `instagram_url` y `facebook_url` del perfil alojado, sin exigir publicaciones.
- 2026-10-19: base operativa y punto en el mapa opcionales en el perfil movil;
  telefono y nombre comercial siguen siendo necesarios para completar el alta.
- 2026-10-19: espacio movil de proyectos, nuevo proyecto en cuatro pasos,
  historial compatible con la web y perfil interno de prueba separado.

## Fuente de verdad

La web actual vive en el repositorio `Urbanfix01/urbanfix_web`.
`apps/web` en este monorepo es la web anterior; no desplegarla como parte de esta actualizacion movil.
La app movil activa vive en `apps/mobile`.

El espacio nativo de proyectos, sus pruebas y el alcance de la version interna
estan documentados en [Mobile Project Workspace](docs/mobile-project-workspace.md).
Para esta funcion usar `main`, no la rama predeterminada antigua `master`.

No trabajar ni desplegar desde estas carpetas:

- `UrbanFix/`
- `UrbanFix_base_latest/`
- `urbanfix-main-clean/`
- `urbanfix-mvp/`
- `tmp_sync_client_map_v1/`
- `tmp/`

Esas carpetas son copias, snapshots o artefactos locales y no son la fuente de verdad.

## Documentacion

La documentacion operativa y los resúmenes tecnicos viven en `docs/`.

En particular, todo el material historico de la integracion de Location Picker quedó agrupado en `docs/location-picker/`.

## Flujo de trabajo movil

Antes de empezar una tarea en mobile:

```bash
git pull --ff-only origin main
```

Para correr la app movil desde la raiz:

```bash
npm run mobile:start
```

Atajos utiles:

```bash
npm run mobile:ios
npm run mobile:android
npm run mobile:typecheck
```

Para demo rapido:

```bash
npm run mobile:demo:android
npm run mobile:demo:ios
npm run mobile:demo:ios:submit
```

El flujo recomendado de demo es:

- Android: APK por link abierto.
- iPhone: TestFlight con enlace publico.

La guia operativa completa vive en `docs/mobile-demo-distribution.md`.

La configuracion de Expo/EAS para iOS y Android vive en `apps/mobile`.

## Flujo de trabajo web

Esta seccion describe la web historica del monorepo. No ejecutar su deploy
para actualizar la web actual; usar el repositorio `Urbanfix01/urbanfix_web`.

Antes de empezar una tarea:

```bash
git pull --ff-only origin main
```

Para correr la web desde la raiz:

```bash
npm run web:dev
```

Para validar el deploy localmente:

```bash
npm run web:build
```

Para ejecutar el flujo completo de deploy web desde la raiz:

```bash
npm run web:deploy
```

Para revisar el estado sin empujar ni promover nada:

```bash
npm run web:deploy:dry
```

## Deploy

- Proyecto web: `urbanfix-web`
- App a desplegar: `apps/web`
- Branch habilitada para deploy automatico: `main`

Si hay cambios locales sin subir, no lanzar deploy manual desde una copia vieja del repo.

El script `web:deploy` hace este recorrido:

- valida Git y autenticacion de Vercel,
- corre `npm run web:build`,
- empuja `main`,
- espera el preview nuevo,
- lo promueve a produccion,
- verifica que `www.urbanfix.com.ar` quede apuntando al deployment nuevo.
