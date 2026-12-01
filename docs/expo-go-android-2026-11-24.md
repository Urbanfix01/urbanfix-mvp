# Prueba local en Expo Go: Android

## Estado

Preparacion local del 24/11/2026. El titular informo que Expo Go muestra
`Something went wrong` en su Galaxy A06 SM-A065M/DS. Luego confirmo que
`/status` muestra `running` desde Chrome en el telefono: el servidor es
accesible por la red local. Luego informo Expo Go **58.0.5** instalado,
incompatible con el SDK 54 del proyecto. La descarga oficial para Android y
SDK 54 corresponde a Expo Go **54.0.8**. Se indico reemplazar Expo Go por esa
version y volver a abrir el proyecto; la ejecucion en el telefono sigue pendiente.
No registrar este intento como una prueba fisica aprobada.

No se genero ni publico una APK, compilacion EAS, actualizacion remota o web.
La validacion anterior de MNAV-01 corresponde a UrbanFix Prueba instalada,
no a esta sesion de Expo Go ni a las correcciones locales posteriores.

## Inicio y conexion

Desde `apps/mobile`, con el entorno publico local configurado:

```powershell
$env:APP_VARIANT = 'preview'
$env:CI = $null
npx.cmd --no-install expo start --go --lan --port 8084 --max-workers 2
```

- El proyecto usa Expo SDK 54. En Android instalar la version de Expo Go
  compatible desde <https://expo.dev/go?sdkVersion=54&platform=android&device=true>.
- Computadora y telefono deben estar en la misma red Wi-Fi, con acceso entre
  dispositivos. Mantener el servidor y la computadora activos durante la prueba.
- La direccion observada en esta sesion fue `exp://192.168.1.232:8084`.
  Puede cambiar: usar la direccion que muestre Metro al iniciar otra sesion.
- Diagnostico desde Chrome del telefono:
  `http://192.168.1.232:8084/status` debe mostrar `packager-status:running`.
  Si no abre, resolver el acceso de red antes de atribuirlo a la app.
- La red de Windows se informa como publica. Esto puede influir en el acceso
  entrante, pero no demuestra por si solo la causa. No se desactivo el firewall.
- Dos intentos de tunel Expo/ngrok terminaron por tiempo de espera; se dejo
  activo el modo LAN. No se publico un tunel alternativo.

## Compatibilidad preparada

- Deteccion comun de Expo Go mediante `expo-constants`.
- En Expo Go se entra con correo y contrasena. Google muestra una explicacion
  y permanece deshabilitado; probar OAuth en UrbanFix Prueba instalada.
- Apple tampoco se ofrece dentro de Expo Go.
- Los mapas aprovechan el soporte nativo incluido en Expo Go. Las aplicaciones
  Android compiladas siguen necesitando su configuracion propia de Maps.
- Expo Go no importa ni solicita notificaciones push nativas. No usar esta
  sesion para aprobar notificaciones de una entrega de Android o iOS.
- Se conserva el control de acceso del servidor. No se crearon sesiones de
  demostracion, credenciales privadas ni cambios de permisos.
- `.env.local` esta ignorado por Git y contiene solo la URL y la clave publica
  del proyecto existente, mas la direccion publica de la web.

## Comprobaciones realizadas

- Suite local: 110 pruebas aprobadas; revision TypeScript aprobada.
- Manifest servido por HTTP 200: UrbanFix Prueba 1.5.1, SDK 54.0.0,
  direccion LAN correcta y configuracion publica presente.
- Bundle Android servido por HTTP 200: 19.672.489 bytes, tipo JavaScript.
  Esto verifica la compilacion y entrega local; no la ejecucion en el telefono.
- Comprobacion posterior al aviso del titular: manifest, bundle Android,
  icono y splash responden HTTP 200. El titular confirma `/status` accesible
  desde el Galaxy. No se requirio modificar la proteccion de red de Windows.
- `index.js` e `index.ts` registran el mismo componente `App.tsx`; no se
  encontro un punto de entrada alternativo con otra interfaz.

Artefactos locales ignorados en `apps/mobile/dist`:

- `expo-go-qr-2026-11-24.png` (QR de esta direccion LAN).
- `expo-go-manifest-check-2026-11-24.json` (resumen sin claves).
- `expo-go-android-served-2026-11-24.hbc` (contenido JavaScript, pese al sufijo).
- `expo-go-all-tests-2026-11-24.log` y `expo-go-tests-2026-11-24.log`.

## Pendiente

1. Reemplazar Expo Go 58.0.5 por el compatible con SDK 54 (54.0.8), descargado
   desde la pagina oficial indicada. No actualizar el SDK del proyecto para esta
   prueba ni eliminar UrbanFix Prueba.
2. Reabrir el proyecto con el QR LAN. Si persiste el error, revisar su detalle;
   la conexion LAN esta confirmada por el titular.
3. Abrir la app y entrar con correo y contrasena directamente en el telefono.
4. Verificar Proyectos y Mas, y continuar las pruebas de navegacion con evidencia
   separada de las compilaciones distribuidas. No cerrar otros puntos del admin
   por haber compilado o servido el bundle.
