# Cierre Mobile de Dashboard, trabajos y agenda

24/11/2026, Argentina. Preparación local de **MOPE-01 a MOPE-06**, siguiente bloque
después de Cliente, solicitudes, propuestas y mensajes. Conserva la navegación
principal, los colores compartidos, el Dashboard con sus secciones desplegables
y el calendario nativo. Agrega una entrada a Oportunidades y trabajos desde
Dashboard y Operativo.

Los seis criterios siguen abiertos en Android e iOS hasta probar los recorridos
con cuentas QA y los servicios alojados. No se modificaron los estados de Admin
ni se atribuyeron pruebas nuevas a los teléfonos.

## MOPE-01: resumen profesional e importes

El Dashboard deja de mezclar presupuestos propios con las entradas del antiguo
servicio de facturación del mercado. Las estimaciones usan los presupuestos de
la cuenta; los aprobados siguen incluidos al pasar a agendados o en curso.
Los indicadores de trabajos activos, por coordinar y visitas próximas
consultan la operación actual de inicio profesional.

Los cobros del mes y la curva de cobros acumulados usan los recibos de Caja y su
fecha efectiva. Un estado aprobado no se considera un cobro. Una fecha de creación
del presupuesto no reemplaza una fecha de cobro desconocida. Los importes recibidos
históricos sin fecha se informan por separado y no se asignan a un mes inventado.
Los cobros parciales no vuelven a sumar el presupuesto entero.

Si falla la consulta de Caja, se informa que los cobros están sin confirmar. Los
importes desconocidos no se convierten en tarifas de cero. Un saldo recibido
incompatible con sus recibos impide presentar el resumen financiero como válido.
Los totales estimados y aprobados siguen identificados como valores presupuestados;
este bloque no cambia tarifas ni registra ingresos, pagos o cobros.

## MOPE-02: oportunidades y postulación sin precio

Oportunidades consulta `supabase-technician-data` con páginas de veinte registros,
filtros de disponibles/respondidas y directas/mercado, y búsqueda por texto. El
detalle se vuelve a consultar por identificador; no confía en los datos ni las
URLs de fotos que haya recibido desde otra pantalla.

La postulación sin precio envía presentación y demora opcional de visita mediante
`request-workflow/submit_offer`. No crea una cotización ni adjudica el pedido.
Antes de enviar se muestran los datos y se requiere confirmar. Una respuesta
incoherente o de otra cuenta no se anuncia como éxito. Las fotos privadas se
consultan y autorizan otra vez antes de abrirlas; las URLs de otros servidores
quedan deshabilitadas.

## MOPE-03: preparación de la propuesta

La propuesta comercial permite preparar alcance, importe y estimaciones de horas
sin modificar la solicitud del cliente. Cada borrador se guarda explícitamente
en el teléfono con una clave de cuenta y pedido. Abrir otro pedido no reutiliza
ni reemplaza ese borrador. Cerrar cambios sin guardar requiere una elección.

Guardar el borrador no lo envía al cliente ni confirma un respaldo en la nube.
La propuesta se entrega solo después de revisarla y confirmar su envío. Los
importes y las horas se validan sin redondear silenciosamente una entrada inválida.

Un envío incierto conserva el contenido original para reintentar sin crear una
segunda operación por pulsaciones simultáneas. Ese recibo de envío vive en memoria
mientras sigue abierto el proceso de la app; el borrador guardado explícitamente
sí persiste después de cerrarla. Tras reiniciar hay que consultar Respondidas
antes de repetir un envío ambiguo. No hay envíos automáticos.

Esta preparación usa el contrato de propuesta simple del servicio actual. El
editor general de partidas y calculadoras conserva su entrada desde Dashboard;
su cierre completo pertenece al bloque de Presupuestos y no se certifica aquí.

## MOPE-04: trabajo, presupuesto e historial

Mis trabajos consulta exclusivamente pedidos asignados al profesional. Tiene
búsqueda, filtros por estado y páginas de veinte. El detalle incluye cliente,
dirección de la obra, estado, visita asociada, presupuesto vinculado y eventos
paginados. Los identificadores del pedido y del presupuesto se mantienen distintos
al navegar entre ambos.

Iniciar o finalizar requiere confirmación y la versión leída del trabajo. El
servicio coordina el cambio con el pedido del cliente. Un conflicto exige
actualizar antes de reintentar. Estas acciones no registran cobros ni pagos.

El detalle de presupuesto conserva el total acordado guardado, incluso cuando una
recomposición de partidas produzca otro valor. Muestra ausencia de importe en las
partidas incompletas y rechaza partidas de otro presupuesto. La dirección enviada
en parámetros de navegación no reemplaza los datos guardados. Revisiones e
historial se consultan por cuenta y presupuesto, con error visible si no se pudieron
leer. El historial de estados del presupuesto pagina de veinte en veinte.

Presentar y mover un presupuesto a la papelera usan las operaciones controladas
del servicio. Un fallo no habilita una escritura directa como alternativa. El
trabajo vinculado se actualiza desde Mis trabajos, sin cerrar unilateralmente el
pedido del cliente mediante el estado manual del presupuesto.

## MOPE-05: agenda y zona horaria

Agenda consulta la operación actual por mes, día y zona horaria del teléfono.
Muestra visitas de pedidos asignados, fechas de presupuestos propios y tareas,
con páginas independientes para eventos, pendientes de coordinación y tareas.
Abrir una visita lleva al pedido; abrir un presupuesto lleva a su documento.

Los selectores nativos de fecha y hora preparan el formulario. Guardar requiere
confirmar un inicio futuro y una finalización posterior cuando se informa.
También se conserva la versión y la fecha de actualización leídas del objetivo,
para que una reprogramación vieja no reemplace una nueva sin detectar el conflicto.
La fecha visible se interpreta con la zona del teléfono; una hora inexistente o
un día inválido se rechazan. Volver del segundo plano actualiza el período y la
zona pertinentes; el botón Hoy recupera el día actual.

Las fechas antiguas de `scheduled_date` siguen accesibles como fechas de versiones
anteriores sin horario de visita confirmado. No se presentan como turnos nuevos.
El mapa solo usa coordenadas reales guardadas de la obra, sin sustituirlas por la
dirección del contacto ni inventar un punto para los trabajos que no lo tengan.
Los pedidos sin coordenadas no reciben un marcador artificial.

## MOPE-06: historial, recuperación y listas vacías

Las consultas validan cuenta, pertenencia, estado, paginación y relación entre
pedido, presupuesto, visita e historial. El lector de presupuestos pide el total
exacto y continúa hasta completarlo. Si el servidor limita una página a menos de
doscientas filas, el siguiente tramo comienza después de las filas realmente
recibidas. Los conteos cambiantes, páginas repetidas y respuestas incompletas se
rechazan en lugar de anunciar un total completo.

El historial usa la misma lectura por cuenta, incluye archivados y finalizados,
y permite cargar más registros. No considera finalizado un trabajo solo porque
su presupuesto figure cobrado. Una fecha de cierre desconocida permanece sin
confirmar; un error no se muestra como historial vacío.

Las lecturas nuevas pueden recuperar copias confirmadas de la misma cuenta cuando
lo permite el mecanismo local existente. Se identifican como copias guardadas y
las modificaciones quedan bloqueadas hasta actualizar con conexión. Un cambio de
cuenta descarta las respuestas tardías de la anterior. Confirmaciones de una
pantalla anterior tampoco pueden operar sobre la nueva cuenta.

## Verificación local

- **302 pruebas móviles aprobadas**, sin fallos, cancelaciones ni omisiones.
- Revisión de tipos aprobada: `npm.cmd run typecheck`.
- Pruebas del bloque: `npm.cmd run test:operations`.
- Se usaron cuentas, archivos y respuestas ficticias; no se enviaron solicitudes
  ni propuestas reales ni se alteraron permisos o registros alojados.
- La exportación final local de Android e iOS se guarda en
  `apps/mobile/dist/operations-verified-2026-11-24`. El registro es
  `apps/mobile/dist/operations-export-final-2026-11-24.log`.
- Son paquetes JavaScript/Hermes y recursos locales. No equivale a compilar,
  firmar, instalar o distribuir un APK, AAB o IPA.

Los registros `operations-all-2026-11-24.log` y
`operations-types-2026-11-24.log` permanecen en `apps/mobile/dist`, fuera de Git.
Las tres comprobaciones anteriores de agenda se adaptaron a la pantalla actual;
se mantienen sus controles de selector iOS, error sin éxito falso, copia guardada
y dirección/coordenadas de la obra.

## Recorridos pendientes en ambos teléfonos

| Criterio | Comprobación física pendiente |
| --- | --- |
| MOPE-01 | Comparar Dashboard con presupuestos y recibos QA; revisar aprobados, cobros parciales, fechas efectivas y saldos históricos sin fecha. |
| MOPE-02 | Abrir una oportunidad QA, consultar fotos privadas, postularse sin precio y comprobar la respuesta desde la cuenta cliente. |
| MOPE-03 | Guardar y reabrir borradores de dos pedidos, cambiar de cuenta, volver sin reemplazarlos y enviar una propuesta QA confirmada; probar pérdida de conexión y reinicio. |
| MOPE-04 | Abrir el pedido y su presupuesto, revisar partidas, revisiones e historial; confirmar estados en ambas cuentas y probar una versión vieja. |
| MOPE-05 | Recorrer meses y días, programar y reprogramar una visita QA con ambos selectores, volver del segundo plano y revisar la zona horaria del teléfono. |
| MOPE-06 | Probar listas vacías y páginas adicionales, fallos y recuperación, historial y copias locales; comprobar la separación entre cuentas. |

No hubo publicación, push, actualización remota ni entrega a las tiendas. No se
cambiaron versiones nativas, dependencias, credenciales ni el esquema de la base.
