# Cierre Mobile: Acceso, registro y sesion

24/11/2026, Argentina. Rama `codex/mobile-navigation-2026-11-24`.
Preparacion local de **MACC-01 a MACC-06**. Conserva las correcciones anteriores
de navegacion y lectura guardada. No se publicaron cambios, builds, OTA o envios
a tiendas, ni se modificaron cuentas, permisos, proveedores o datos remotos.

## Registro y acceso por correo

- El formulario distingue profesional y cliente, valida correo, campos requeridos
  y una contrasena nueva de al menos ocho caracteres con mayuscula, minuscula y
  numero. El acceso a una cuenta existente conserva exactamente su contrasena,
  sin recortarla ni exigirle una politica nueva de registro.
- Solo una sesion identificada, vigente y del correo solicitado confirma el
  acceso. Una respuesta sin usuario/sesion no se presenta como exito.
- El registro pendiente de confirmar correo usa un mensaje neutro: no afirma
  que la entrega haya ocurrido ni revela si ya existe esa cuenta. No se desactiva
  la confirmacion de correo. Empresa informa **En preparacion** y no crea cuentas.
- La seleccion del espacio se vincula al propietario confirmado y, para acceso
  por correo, al email del intento. Es una preferencia de interfaz; no concede
  permisos. Un registro sin sesion no deja una seleccion pendiente para otra cuenta.
- Los errores de credenciales, red y limites de intentos usan textos controlados.
  No se imprimen correos, contrasenas ni respuestas de sesion completas en logs.

## Google y retorno a la app

- El retorno nativo admite solo el callback exacto del intento, con codigo PKCE.
  No acepta tokens de sesion en fragmentos, destinos de otra app, campos arbitrarios
  ni claves duplicadas. El SDK mantiene su verificador PKCE existente.
- El intento pendiente conserva solo identificador, espacio, destino y fecha;
  vence a los diez minutos. No guarda el codigo, contrasena o tokens adicionales.
- El procesador atiende apertura inicial y eventos con la app abierta. Un proceso
  nuevo puede continuar el intento pendiente. Las recepciones duplicadas del
  navegador y el observador comparten el canje y no repiten un acceso ya consumido.
- Cancelar antes del retorno o recibir una negativa libera el formulario. Si el
  observador ya esta verificando un callback aceptado, el cierre del navegador no
  cancela ese canje en curso. Se espera su resultado; no hay boton de cancelacion
  en esa etapa. El SDK no proporciona un rollback seguro de una autenticacion
  que ya fue aceptada por el servidor.
- Los cambios opcionales del perfil se limitan al propietario de la respuesta.
  Un fallo de esos datos no se comunica como un rechazo del acceso ya confirmado.
- Antes del canje se consulta la sesion dentro de la barrera compartida. Si otra
  cuenta ya esta abierta, se descarta ese intento sin reemplazarla ni cambiar su
  espacio. Un error al leer la sesion tampoco autoriza el canje. La limpieza de
  un canje fallido termina antes del siguiente intento de credenciales.
- Una preparacion tardia no abre el navegador si su pantalla ya se cerro.
  El procesador global conserva el tratamiento de callbacks iniciales y duplicados.
- En esta version Expo Go conserva el acceso por correo y contrasena; los botones
  de Google y Apple se verifican con una compilacion propia de UrbanFix Prueba.

## Apple y operaciones de acceso atrasadas

- La continuacion del 24/11 agrega pruebas del formulario real con plataforma
  iOS simulada: primera autorizacion, respuestas posteriores sin nombre o correo,
  indisponibilidad, credencial incompleta, rechazo del servicio y sesion vencida.
  Cancelar es silencioso, libera el formulario y permite ingresar por contrasena.
  Un doble toque no abre dos solicitudes nativas.
- Se reprodujeron cuatro fallos antes de corregirlos: una disponibilidad tardia
  podia abrir el dialogo tras cerrar la pantalla, una credencial tardia podia
  iniciar otra sesion, una cancelacion anterior podia borrar la seleccion del
  nuevo intento y un ingreso en cola podia ejecutarse desde una pantalla cerrada.
  Las operaciones comprueban la vigencia de su pantalla antes de iniciarse.
- La limpieza de la seleccion ocurre dentro de la transicion que la creo;
  una respuesta vieja no cancela la seleccion de otro intento. Los cambios
  opcionales de perfil siguen comprobando la cuenta confirmada por el servidor.
- Estas pruebas usan respuestas ficticias, sin iniciar sesion con Apple real,
  modificar proveedores, solicitar permisos ni cambiar la configuracion nativa.

## Recuperacion de contrasena

- Se abre un formulario nativo con correo, codigo, nueva contrasena y confirmacion.
  Montarlo no envia un correo: la solicitud requiere pulsar su boton.
- El cliente de recuperacion esta separado, en memoria, sin sesion persistente,
  renovacion automatica ni deteccion de sesiones en URL. Verificar un codigo no
  reemplaza la cuenta habitual de la app. Solo se permite actualizar la contrasena
  despues de una verificacion de tipo `recovery`, identidad coincidente y sesion vigente.
- Admite el codigo numerico de 6 a 10 digitos que entregue el servidor; no cambia
  la longitud o plantilla remota. Hay espera de 60 segundos entre solicitudes,
  proteccion de doble envio, contrasenas ocultas y validacion de coincidencia.
- Una respuesta sin el usuario esperado no confirma el cambio. Una interrupcion
  ambigua al guardar obliga a comprobar el acceso o iniciar otra recuperacion;
  no reintenta automaticamente la modificacion. No se permite cerrar mientras se
  espera esa confirmacion.
- Cancelar elimina la autorizacion y los datos temporales; desmontar cancela las
  consultas pendientes del cliente aislado. Las respuestas anteriores no reabren
  una recuperacion cancelada o reemplazada.
- Si la plantilla solo incluye un enlace, se ofrece continuar en la recuperacion
  web existente. La solicitud aislada utiliza el retorno `/reset-password` con
  flujo implicit para que ese enlace no dependa del verificador PKCE del telefono.
  No se transfieren credenciales por el enlace del boton a la web.

La entrega real del correo, su plantilla, la autorizacion remota de retornos y
el enlace vencido deben comprobarse mas adelante. No se enviaron mensajes ni se
crearon cuentas QA durante estas pruebas locales.

## Sesion, dispositivos y cambio de cuenta

- Las consultas del cliente Supabase tienen limite de espera y cancelan el
  transporte. El limite incluye la lectura del cuerpo JSON de Auth; una respuesta
  que no termina no mantiene el formulario bloqueado indefinidamente.
- El observador rechaza sesiones vencidas o incompletas y acepta una renovacion
  posterior confirmada por el SDK. Al llegar el vencimiento se reconsulta el SDK;
  sin sesion valida no queda disponible la navegacion privada ni una copia guardada.
  La renovacion ordinaria del SDK conserva la persistencia y el ciclo de primer plano.
- La salida desvincula primero el token exacto del dispositivo y luego cierra
  solo esta sesion. Registro de token y salida se serializan para que una respuesta
  tardia no vuelva a asociar la cuenta anterior despues de salir. Se comprueban
  los errores: no se anuncia salida cuando falla su confirmacion.
- Las mutaciones de ingreso, canje y salida comparten una barrera. La seleccion
  del espacio se arma dentro de esa misma transicion. Las lecturas de sesion
  para desvincular dispositivos tambien la utilizan porque pueden renovar y
  persistir credenciales. Si vence la espera de la pantalla, la barrera conserva
  la operacion real hasta que termine: una renovacion tardia de A no reemplaza B.
  El caso se reprodujo con el SDK instalado y transporte/almacenamiento ficticios.
- Los pasos de almacenamiento y desvinculacion tienen espera acotada, comprueban
  cancelacion y revalidan propietario despues de cada espera relevante. Cambiar
  a B durante una desvinculacion de A no cierra B. Un guardado local atrasado no
  inicia una nueva asociacion despues de la salida.
- Si hay que desvincular avisos y no hay conexion, se informa el problema y se
  permite reintentar; no se inventa una desvinculacion remota. Un token que el
  servidor rechace como perteneciente a otra cuenta no se reasigna saltando sus
  permisos. Este lote no modifica politicas de notificaciones ni borra avisos
  historicos ya mostrados por el sistema operativo.
- Las tareas de galeria, subida, perfil y solicitud de baja comprueban propietario
  y vigencia de la pantalla. Una seleccion iniciada en A no puede escribir en B.
- Las imagenes opcionales del registro se conservan por propietario y correo,
  con caducidad, y se aplican solo a esa identidad. Los campos vacios del selector
  no borran las referencias pendientes. Se exige confirmacion de la fila del perfil;
  los registros antiguos sin propietario comprobable no se importan automaticamente.
- Las suscripciones y avisos locales pendientes de una cuenta se descartan al
  cambiar su contexto. El cierre conserva los proyectos locales bajo su propietario;
  no los expone al siguiente usuario ni borra su respaldo.

## Comprobacion local

Se probaron componentes reales y operaciones SDK con servicios ficticios,
incluidos errores, respuestas incompletas, interrupciones, duplicados y cambios
de cuenta. No se usaron credenciales reales ni se modificaron datos de produccion.

- Suite completa: **225 pruebas aprobadas**, sin fallos, cancelaciones u omisiones.
- TypeScript aprobado.
- Comando del bloque: `npm.cmd run test:access`.
- Exportacion local de Android e iOS aprobada con `APP_VARIANT=preview`: Metro
  y Hermes generaron ambos paquetes y sus recursos. Es una comprobacion local
  de JavaScript y recursos, no una compilacion nativa Gradle/Xcode ni una entrega
  de APK, AAB o IPA. No requiere ni sustituye las pruebas de los telefonos.

Los resultados se conservan localmente en `apps/mobile/dist`, fuera de Git:

- `mobile-access-all-2026-11-24.log`
- `mobile-access-types-2026-11-24.log`
- `mobile-access-export-2026-11-24.log`
- `mobile-access-2026-11-24/` (ambos paquetes Hermes y `metadata.json`)
- `access-continuation-all-2026-11-24.log` (suite actualizada con 12 casos nuevos)
- `access-continuation-types-2026-11-24.log`
- `access-continuation-export-2026-11-24.log` (Android e iOS actualizados)
- `access-continuation-2026-11-24/` (exportacion local de esta continuacion)

## Pruebas de telefono aplazadas

| Criterio | Comprobacion que sigue pendiente |
| --- | --- |
| MACC-01 | Alta y confirmacion reales de cuentas QA profesional/cliente, teclado, campos y posterior ingreso en ambos equipos. Empresa solo debe informar su indisponibilidad actual. |
| MACC-02 | Google completo, cancelado y rechazado; retorno con app abierta y despues de que Android termine el proceso. Confirmar la configuracion remota exacta del retorno. Apple requiere comprobacion propia en iPhone. |
| MACC-03 | Entrega del correo real, codigo o enlace de la plantilla, vencimiento, cambio confirmado y posterior ingreso sin modificar otra cuenta. |
| MACC-04 | Cerrar/reabrir, primer plano, renovacion, sesion vencida y acceso revocado por servidor con la version concreta instalada. Los JWT ya emitidos dependen de su vencimiento y de los controles del servidor; no se presume revocacion instantanea. |
| MACC-05 | A -> salir -> B; comprobar proyectos, archivos, formularios y avisos, incluidos tokens historicos del dispositivo y tareas de galeria pendientes. |
| MACC-06 | Falta de red, reconexion, credenciales incorrectas, respuestas de servicio y recuperacion del formulario sin mensajes falsos de exito. |

Ninguno de estos puntos se cerro en Admin por haber pasado pruebas del codigo.
Las pruebas fisicas anteriores conservan su build y alcance originales.
