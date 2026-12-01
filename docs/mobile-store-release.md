# Publicacion mobile en tiendas

Este documento resume el estado y el flujo para publicar UrbanFix en tiendas.

## Preparación de la primera publicación pública (27/11/2026)

| Tienda | Estado verificado | Siguiente comprobación |
| --- | --- | --- |
| App Store | App Store Connect muestra la versión 1.4 rechazada y una revisión con observaciones abiertas. La 1.5.1 (41) es válida y está disponible en TestFlight interno. | Resolver las observaciones anteriores y comprobar con el candidato final el ingreso con Apple y el acceso a ambas cuentas de revisión, Profesional y Vecino. |
| Google Play | La ficha argentina abre sin iniciar sesión y muestra Instalar. Expo tiene un APK 1.5.1 (2) de pruebas, `com.urbanfix.app.preview`, y un AAB anterior 1.5.0 (19) de producción. El APK de pruebas apunta a Android 16 (API 36). | Confirmar en Play Console la versión y pista a la que corresponde la ficha. Compilar el AAB con los cambios actuales y `com.urbanfix.app`, verificar el certificado de firma de Google Play para Maps y probar la instalación desde la pista interna. |

Los dos formularios fiscales de Apple figuran activos. En la última captura del
titular, la cuenta USD está en proceso y el Acuerdo para apps de pago figura
como Información del usuario pendiente. Verificar que el acuerdo esté en vigor
antes de probar compras con el catálogo de App Store Connect.

Pasaron el chequeo de tipos, las 435 pruebas locales y la exportación de los
paquetes de código para Android e iOS. Se ejecutaron las dos pruebas de
compatibilidad con el repositorio web. La instalación del candidato firmado,
las compras y la validación en los teléfonos quedan pendientes.

### Alcance del candidato

- El titular eligió lanzar con Plan Base. La compra usa App Store en iPhone y
  Google Play en Android y muestra el precio devuelto por la tienda. La descarga
  de presupuestos anteriores sigue disponible en Gratuita. Estándar y PRO
  figuran como próximos planes.
- Probar el candidato en el Galaxy A06 y el iPhone 13. La app también declara
  compatibilidad con iPad, que Apple utilizó en la revisión anterior.
- Actualizar las capturas de cada tienda con el candidato final y datos ficticios.
  Confirmar privacidad, eliminación de cuenta, soporte y las declaraciones de
  datos según el funcionamiento de la versión enviada. Preparar el acceso a ambos
  roles en las secciones privadas de revisión de las tiendas.
- En App Store Connect, elegir lanzamiento manual de la versión aprobada. En
  Play Console, confirmar el estado de Producción y la opción de publicación
  disponible antes de enviar a revisión.

### Borrador de ficha pública

**Descripción breve**

Encontrá profesionales y organizá tus proyectos de obra.

**Descripción**

UrbanFix reúne a vecinos y profesionales de la construcción y el mantenimiento.

Como vecino, buscá profesionales por zona y especialidad, publicá una solicitud
y consultá las propuestas y los mensajes en un solo lugar.

Como profesional, completá tu perfil con tus oficios y zona de atención, organizá
tus proyectos y trabajos, y consultá tus presupuestos guardados.

Incluir la descripción del Plan Base y su precio únicamente en la ficha del
candidato que ofrezca la compra verificada en esa tienda.

### Referencias para la entrega

- [Revisión de apps en Apple](https://developer.apple.com/app-store/review/)
- [Primera suscripción en App Store](https://developer.apple.com/help/app-store-connect/manage-submissions-to-app-review/submit-an-in-app-purchase/)
- [Preparación de una versión en Play Console](https://support.google.com/googleplay/android-developer/answer/9859348)
- [Nivel de API requerido por Google Play](https://support.google.com/googleplay/android-developer/answer/11926878)

## Plan Base mensual (28/11/2026)

| Tienda | Producto y período | Precio Argentina | Estado |
| --- | --- | --- | --- |
| App Store | `urbanfix_base_mensual`, un mes, grupo Planes UrbanFix | USD 6 | Borrador con territorio, localización en español y precio comprobados |
| Google Play | `urbanfix_base_mensual`, plan básico `mensual`, renovación de un mes | ARS 8.990 | Borrador comprobado |

Candidatos firmados solicitados en Expo con los identificadores de las tiendas:
[Android 1.5.1 (20)](https://expo.dev/accounts/urbanfix/projects/UrbanFix/builds/a1d36960-f6a6-4fe4-b6df-526788dfba55)
y [iPhone 1.5.1 (42)](https://expo.dev/accounts/urbanfix/projects/UrbanFix/builds/32a49a98-6fc2-456b-acdf-e7b5f0cbbfaa).
Pasaron el chequeo de tipos, 435 pruebas móviles, las pruebas de proveedores
simulados y la migración sobre PostgreSQL local. Se exportó el código de ambas
plataformas con la integración de compras.

La 1.5.1 (42) de iPhone está válida y disponible en TestFlight interno. La
[carga privada](https://expo.dev/accounts/urbanfix/projects/UrbanFix/submissions/17e28dba-9c07-4e10-94e7-909a5abf6b99)
terminó correctamente. El verificador local usó la clave de compras contra
Apple Sandbox y comprobó que un identificador inexistente se rechaza sin
registrar una compra. La clave no forma parte de los instaladores ni del Git.
El servidor habitual tiene un piloto exclusivo de Apple Sandbox, limitado a
la cuenta profesional de Obras Castillo. La clave está guardada como secreto
del servidor. La ruta se desplegó con el commit `a047d9d` y el almacenamiento
aislado quedó registrado en Supabase con la migración `20261128032927`.
Los comprobantes son privados y la prueba no habilita el bloqueo general de
presupuestos. La compra y restauración físicas se validan en TestFlight.

Android 1.5.1 (21) se compiló y quedó en la pista interna de Google Play. Es
el reemplazo del código 20, que fallaba al compilar dos recursos JPEG con
extensión PNG. La pista pública conserva el código 18. El servidor separa los
comprobantes de Google y Apple mediante el cambio `3dd8ff0` y la migración
`20261128035206`. El Plan Base de Google sigue en borrador y la compra de
prueba queda pendiente de confirmar la licencia del correo de Play Store.

El servidor verifica las compras directamente con cada tienda, comprueba la
cuenta de UrbanFix vinculada y actualiza los permisos de Nuevo presupuesto. La
confirmación de Google Play ocurre después de guardar el resultado. Se mantiene
el acceso comercial preexistente de Mercado Pago. El servidor comprueba de nuevo
las compras al actualizar el acceso y en una conciliación periódica.

Para probar el flujo en el entorno de las tiendas, aplicar primero la migración
`20261128024649_mobile_store_subscriptions.sql` junto con su migración previa de
acceso a Presupuestos. Configurar la clave de **Compras dentro de la app** de
Apple (`MOBILE_STORE_APPLE_KEY_B64`, `MOBILE_STORE_APPLE_KEY_ID`,
`MOBILE_STORE_APPLE_ISSUER_ID`), la cuenta autorizada para verificar compras de
Google Play (`MOBILE_STORE_GOOGLE_ACCOUNT_B64`) y `CRON_SECRET` en el servidor.
Mantener `MOBILE_STORE_MODE=sandbox` con `MOBILE_STORE_TEST_ACCOUNTS` limitada a
las cuentas UrbanFix que se usarán en las pruebas. Las credenciales se guardan
como secretos y quedan fuera de la app y del repositorio.

Falta confirmar el estado del acuerdo de Apple, preparar la captura para la
revisión de la suscripción, activar el plan de Google Play para las cuentas de
prueba y verificar compra, restauración, cancelación y expiración con un
instalador de la tienda en ambos teléfonos. El primer producto Apple debe
enviarse a revisión junto con el binario de UrbanFix que lo ofrece.

## Preparacion 1.5.0 (20/10/2026)

La version movil 1.5.0 se preparo para pruebas fisicas, con builds firmados
Android (19) e iOS (38), ambos terminados. Android fue enviado correctamente a
la pista interna de Google Play. La publicacion publica Android sigue detenida por
decision del usuario hasta probarla. El envio iOS a TestFlight fue bloqueado
por un acuerdo de Apple pendiente; no equivale a una actualizacion disponible.
Android tiene pendiente configurar la clave nativa de Maps antes de probar el
mapa o publicar al publico. Ver IDs, resultados y pasos en
[Mobile Release 1.5.0](mobile-release-1.5.0.md).

## Registro anterior (no es estado vigente de tiendas)

- App: UrbanFix
- Android package: `com.urbanfix.app`
- iOS bundle id: `com.urbanfix.urbanfix`
- Version visible: `1.4.5`
- Android versionado: remoto por EAS
- Android versionCode remoto detectado: `17`
- Android build de produccion disponible: `47eec56c-2027-4186-9703-f7cd1fb2d886`
- Google Play prueba abierta: version Android `1.4.5` activa en 177 paises o regiones
- iOS versionado: remoto por EAS
- iOS buildNumber remoto detectado: `29`
- Google Play: produccion habilitada, produccion inactiva hasta subir una release
- App Store: configuracion iOS conectada con `ascAppId` y lista para build de TestFlight/App Store Connect
- IARC Google Play: calificacion en vivo emitida el 5 de julio de 2026
- IARC Global Rating ID: `6f4278bb-8a11-81d1-8130-3f5ad6f8e87b`

## Cambios de configuracion listos

- `apps/mobile/eas.json`
  - `submit.production.android.track` apunta a `production`.
  - `submit.playstore` hereda de `production`.
  - `build.production.android.buildType` genera `app-bundle`.
- `apps/mobile/app.json`
  - Android ya no declara `versionCode` local, porque EAS maneja el versionado remoto.
  - iOS ya no declara `buildNumber` local, porque EAS maneja el versionado remoto.
- `package.json`
  - `npm run mobile:android:production` genera el AAB de produccion.
  - `npm run mobile:android:submit` envia el build a Google Play usando el perfil de produccion.
  - `npm run mobile:ios:production` genera el build iOS de produccion para App Store Connect.
  - `npm run mobile:ios:submit` envia el build iOS a App Store Connect.

## Verificaciones locales

```bash
npm run mobile:typecheck
```

Resultado esperado: sin errores TypeScript.

## Flujo Android recomendado

1. Confirmar que Play Console tiene completa la ficha:
   - nombre de app;
   - descripcion corta;
   - descripcion completa;
   - categoria;
   - email de soporte;
   - politica de privacidad;
   - capturas;
   - grafico destacado.
2. Generar build Android de produccion:

```bash
npm run mobile:android:production
```

3. Revisar el resultado del build en EAS.
4. Cuando el AAB este correcto, recien ahi enviar a Google Play:

```bash
npm run mobile:android:submit
```

5. En Play Console, revisar la release y enviarla a revision.

No ejecutar el submit sin revisar antes el build y confirmar que se quiere mandar a revision.

## Flujo Android histórico de la versión 1.4.5

Como la version `1.4.5` con codigo `17` ya esta publicada en prueba abierta, el siguiente paso recomendado es promover esa misma version a produccion desde Google Play Console:

1. Ir a `Probar y publicar`.
2. Entrar en `Produccion`.
3. Crear una nueva version de produccion.
4. Elegir la opcion de agregar o promover desde una version existente.
5. Seleccionar `UrbanFix Android 1.4.5` / codigo `17`.
6. Revisar paises, notas de version y declaracion de privacidad.
7. Enviar los cambios a revision.

Solo generar un nuevo AAB si hubo cambios de app que deban entrar en la tienda.

## Flujo iOS recomendado

1. Confirmar que App Store Connect tiene completa la ficha:
   - nombre de app;
   - categoria;
   - politica de privacidad;
   - soporte;
   - capturas para iPhone;
   - datos de privacidad;
   - informacion de revision.
2. Generar build iOS de produccion:

```bash
npm run mobile:ios:production
```

3. Revisar el resultado del build en EAS.
4. Cuando el build este correcto, enviarlo a App Store Connect:

```bash
npm run mobile:ios:submit
```

5. En App Store Connect, esperar procesamiento del build.
6. Agregar el build a TestFlight para prueba interna.
7. Si TestFlight interno funciona, completar la version de App Store y enviarla a revision.

No ejecutar el submit sin revisar antes el build y confirmar que se quiere mandar a App Store Connect.

## Datos publicos ya disponibles

- Politica de privacidad: `https://www.urbanfix.com.ar/privacidad`
- Terminos: `https://www.urbanfix.com.ar/terminos`
- Eliminacion de cuenta: `https://www.urbanfix.com.ar/eliminar-cuenta`
- Soporte: `https://www.urbanfix.com.ar/soporte`

## Assets detectados

- Icono mobile: `apps/mobile/assets/icon.png` - 2048 x 2048
- Adaptive icon: `apps/mobile/assets/adaptive-icon.png` - 2048 x 2048
- Splash: `apps/mobile/assets/splash-icon.png` - 2048 x 2048
- Feature graphic Play Store: `apps/web/public/playstore/feature-graphic.png` - 1024 x 500

## Texto base para Play Store

Nombre:

```text
UrbanFix
```

Descripcion corta:

```text
Solicitudes, presupuestos y tecnicos disponibles en un solo lugar.
```

Descripcion completa:

```text
UrbanFix conecta clientes, tecnicos y empresas para ordenar solicitudes de trabajo, presupuestos y seguimiento operativo desde una sola plataforma.

Los clientes pueden publicar una necesidad, indicar zona y horario, y recibir respuestas de tecnicos disponibles.

Los tecnicos pueden administrar su perfil, revisar solicitudes, preparar presupuestos, compartirlos y ordenar sus trabajos.

UrbanFix tambien incluye vidriera publica de tecnicos, comunidad, soporte y herramientas para mejorar la gestion diaria del trabajo tecnico.
```

## Datos de seguridad y privacidad a declarar

La app usa cuentas de usuario y puede tratar:

- nombre o identificador de perfil;
- email;
- telefono o WhatsApp;
- ubicacion aproximada o zona de trabajo;
- imagen de perfil o imagenes cargadas por el usuario;
- contenido de solicitudes, presupuestos y mensajes de soporte.

Declarar solo lo que efectivamente se use en produccion. Mantener consistente con la politica de privacidad publicada.

## Fuente oficial Google Play

Google Play indica que las apps se gestionan con Android App Bundles, que el `versionCode` debe incrementarse en cada update y que la ficha requiere datos de app, contacto y assets publicos:

https://support.google.com/googleplay/android-developer/answer/9859152
