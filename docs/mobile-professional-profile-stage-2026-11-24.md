# Cierre Mobile de perfil profesional

24/11/2026, Argentina. Preparación local de **MPER-01 a MPER-05**, en
`apps/mobile`, conservando los colores, la navegación y los controles actuales.
Los cinco criterios siguen abiertos para las pruebas físicas y la comprobación
del servicio alojado. Este lote no publica ni modifica datos remotos.

## Datos propios y recuperación del formulario

El nombre real está disponible también al completar el perfil por primera vez.
Nombre, nombre comercial y teléfono se validan antes de guardar. Se conservan
los cambios cuando falla la conexión o la respuesta no confirma una fila guardada.
La recarga no reemplaza un formulario abierto; cancelar recupera los datos guardados.
Una carga fallida muestra una acción para reintentar.

Las lecturas y escrituras comprueban la cuenta esperada. Un cambio de propietario
reemplaza el formulario y limita las tareas pendientes a su cuenta original.
Las pruebas incluyen editar A, pasar a B, guardar y recargar B sin copiar el
borrador de A.

## Especialidades y cobertura

Se pueden editar hasta veinte especialidades, cobertura, localidad y provincia
sin elegir un punto en el mapa. El radio opcional admite de 1 a 500 km. La
ubicación exacta sigue siendo opcional: quitarla no borra la localidad escrita.
Las especialidades conservan el formato de la fila existente, texto o lista.
Los campos opcionales que no existan en el esquema recibido no se envían como
columnas nuevas. El servicio y sus permisos se comprobarán con la versión de prueba.

También se validan horarios, porcentajes y enlaces de redes: un dominio que solo
contiene el nombre de Instagram o Facebook no se acepta como esa red. Un valor
numérico vacío conserva su ausencia; no se transforma en un descuento de cero.

## Imágenes y autorización

Elegir una foto, logo, banner o imagen de trabajo modifica el borrador local.
Guardar requiere confirmar el permiso para compartir las imágenes nuevas.
Cambiar, quitar o cancelar conserva los demás campos. Una selección que vuelve
después de cancelar o cambiar de cuenta se descarta.

La subida nativa utiliza bytes mediante la API instalada de Expo FileSystem.
Admite JPG, PNG y WebP de hasta 8 MB; el tipo de archivo determina el formato y
el nombre de destino. Los archivos nuevos reciben rutas únicas y no sobrescriben
los existentes. Una cuenta distinta no puede continuar la subida.

Si una subida termina pero falla el guardado de la fila, la referencia se conserva
en memoria para reintentar sin subir dos veces esos mismos bytes. Quitar una imagen
elimina su referencia del perfil; no borra archivos del almacenamiento. La subida
y el guardado de la fila son operaciones separadas, por lo que un archivo nuevo
puede quedar sin referencia si se abandona un guardado fallido.

## Aprobación y vista pública

Guardar actualiza únicamente campos propios; no escribe aprobación, publicación,
roles ni permisos. La confirmación usa la fila devuelta por el servicio. La
interfaz explica que editar datos no equivale a aprobar o publicar el perfil.

La vista previa del titular consulta su propia cuenta. Un perfil sin aprobación
y publicación confirmadas muestra una **vista privada**, sin consultar el perfil
público, registrar Me gusta ni habilitar un enlace para compartir.

Esa vista usa una proyección explícita de datos comerciales. No incluye correo,
documentos, información bancaria, notas internas, dirección exacta ni coordenadas.
También descarta enlaces de imágenes privadas o firmadas.

Un perfil publicado consulta el servicio público sin mezclar datos privados como
respaldo cuando falla. Una identidad distinta en la respuesta se rechaza. Las
respuestas atrasadas de otra ficha no reemplazan la nueva ficha abierta.

## Verificación local

- **249 pruebas aprobadas**, sin fallos, cancelaciones u omisiones, en el conjunto móvil.
- Revisión de tipos aprobada.
- Pruebas del bloque: `npm.cmd run test:profile`.
- Los servicios, cuentas e imágenes de las pruebas son ficticios.
- Exportación local de Android e iOS aprobada: ambos paquetes JavaScript/Hermes
  y recursos se generaron en `apps/mobile/dist/profile-stage-2026-11-24`.
  El registro es `apps/mobile/dist/profile-export-2026-11-24.log`. Esta prueba no
  equivale a compilar o instalar un APK, AAB o IPA.

Los registros `profile-all-2026-11-24.log` y `profile-types-2026-11-24.log`, junto
con la exportación, permanecen en `apps/mobile/dist`, fuera de Git.

## Comprobaciones pendientes en teléfonos

| Criterio | Comprobación en Android e iPhone |
| --- | --- |
| MPER-01 | Editar datos QA, guardar, cerrar y reabrir; comprobar teclado, persistencia y reintento sin red. |
| MPER-02 | Guardar especialidades y cobertura con GPS aceptado y denegado, con y sin punto exacto. |
| MPER-03 | Elegir, reemplazar y quitar fotos, logo y banner; cancelar y denegar galería; comprobar formatos reales y confirmación de permiso. |
| MPER-04 | Verificar con los permisos alojados que guardar no aprueba ni publica la cuenta. |
| MPER-05 | Comparar titular, cliente y visitante con cuentas QA; comprobar la respuesta pública real y ausencia de datos internos. |

No se cerraron puntos en Admin. Este lote tampoco creó cuentas QA, envió correos,
cambió permisos ni ejecutó migraciones. No hay push, publicación, compilación de
tienda ni actualización remota.
