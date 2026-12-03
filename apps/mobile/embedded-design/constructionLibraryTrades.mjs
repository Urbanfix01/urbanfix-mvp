const reference = (id, group, label, items, notice) => ({
  id, group, label, type: 'reference', notice,
  details: items.map(([scene, name, description]) => ({ id: scene, scene, name, description })),
});

export const constructionLibraryTrades = [
  {
    id: 'colector-de-tanque', group: 'Plomería', label: 'Colector de tanque 3D', type: 'collector',
    description: 'Colector de tanque en PP-R, termofusión, ramales, caños y accesorios.',
    details: [{ id: 'colector-de-tanque', name: 'Colector con ramales editables' }],
  },
  reference('abastecimiento-de-agua', 'Plomería', 'Abastecimiento y distribución de agua', [
    ['tank', 'Tanque de reserva', 'Depósito de polietileno sobre una base, con entrada roscada y llave en la salida.'],
    ['tank-float', 'Tanque con flotante', 'Tanque abierto en corte, con nivel de agua, brazo y boya de llenado.'],
    ['tank-maintenance', 'Limpieza de tanque', 'Boca de inspección, tapa retirada, junta y cepillo.'],
    ['cistern', 'Cisterna de reserva', 'Depósito bajo en corte, con terreno, entrada pasamuros y apoyo.'],
    ['pump', 'Bomba elevadora conectada', 'Motor aleteado, aspiración, impulsión y manómetro conectados.'],
    ['water-valve', 'Llave de corte de agua', 'Válvula de palanca con uniones, caños y abrazaderas.'],
    ['pressure-test', 'Prueba hidráulica', 'Bomba manual con manómetro y manguera acoplada al tramo de prueba.'],
    ['water-network', 'Tendidos de agua fría y caliente', 'Dos líneas diferenciadas, con tees, codos, terminales y abrazaderas.'],
    ['water-buried', 'Cañería de agua enterrada', 'Caño de termofusión y unión sobre una cama de arena.'],
    ['concrete-tank', 'Depósito de hormigón', 'Depósito en corte con revestimiento, registro y conexiones pasamuros.'],
  ]),
  reference('artefactos-sanitarios', 'Plomería', 'Sanitarios', [
    ['basin', 'Lavatorio y conexiones', 'Lavatorio suspendido con sifón de botella y flexibles de agua fría y caliente.'],
    ['toilet', 'Inodoro', 'Taza de loza, asiento, depósito y flexible lateral de alimentación.'],
    ['bidet', 'Bidet con monocomando', 'Loza esmaltada, grifería orientada hacia la cuba y tomas laterales.'],
    ['sink', 'Pileta y grifería', 'Bacha de acero bajo mesada de piedra. La puerta abierta deja ver el sifón y los flexibles.'],
    ['bath', 'Bañera y ducha de mano', 'Cuba esmaltada, faldón revestido y grifería mural.'],
    ['faucet', 'Grifería de lavatorio', 'Monocomando con palanca y aireador sobre el lavatorio.'],
    ['bath-accessories', 'Accesorios de baño', 'Toallero, percha, jabonera y portavaso montados sobre el revestimiento.'],
    ['washer', 'Conexiones de lavarropas', 'Lavarropas con toma de agua y manguera corrugada de descarga.'],
  ]),
  reference('desagues-cloacales', 'Plomería', 'Agua y cloaca', [
    ['drain-network', 'Ramal cloacal en PVC', 'Ramal con empalmes a 45°, curvas y caños de subida sobre la base en corte.'],
    ['drain-chamber', 'Cámara de inspección', 'Tapa, empalmes y canaleta vistos en corte.'],
    ['septic', 'Cámara séptica', 'Depósito en corte con dos compartimentos y registros separados.'],
    ['soak-pit', 'Pozo absorbente', 'Anillos premoldeados perforados con su registro de inspección.'],
  ]),
  reference('reparaciones-sanitarias', 'Plomería', 'Reparaciones sanitarias', [
    ['pipe-repair', 'Reparación de cañería', 'Extremos del caño cortado y manguito desplazado para ver el interior.'],
    ['drain-maintenance', 'Desobstrucción con guía', 'Registro abierto con una guía flexible introducida en el ramal.'],
    ['faucet-repair', 'Cambio de cartucho', 'Cartucho y tuerca de retención separados sobre el alojamiento del monocomando.'],
  ]),
  reference('desagues-pluviales', 'Plomería', 'Desagües pluviales', [
    ['downpipe', 'Bajada pluvial y rejilla', 'Canaleta abierta con salida pasante, bajada con abrazaderas y descarga hacia la rejilla.'],
    ['infiltration', 'Drenaje de infiltración', 'Ramales perforados sobre grava con geotextil visible en el corte.'],
  ], 'La capacidad de desagüe y la aptitud del terreno se verifican en obra.'),
  reference('instalaciones-electricas', 'Electricidad', 'Instalaciones eléctricas', [
    ['electric-panel', 'Tablero eléctrico', 'Gabinete abierto con protecciones, riel DIN y borneras.'],
    ['conduit-wall', 'Canalización y cajas de embutir', 'Pared en corte con caño corrugado y cajas de embutir.'],
    ['earthing', 'Puesta a tierra', 'Corte del terreno con jabalina y registro de inspección abierto.'],
    ['breaker-mount', 'Protecciones sobre riel DIN', 'Protecciones montadas y un módulo separado para ver su encastre.'],
    ['electric-control', 'Contactor y protecciones', 'Contactor modular con bornes y ventana de estado.'],
    ['switch-outlet', 'Interruptor y tomacorriente', 'Caja de embutir, bastidor, tecla y toma en vista separada.'],
  ], 'La instalación y sus protecciones requieren verificación de un profesional matriculado.'),
  reference('canalizaciones-electricas', 'Electricidad', 'Canalizaciones eléctricas', [
    ['conduit-surface', 'Canalización a la vista', 'Caño galvanizado, abrazaderas y caja a la vista.'],
    ['electric-buried', 'Canalización eléctrica enterrada', 'Corte con conductos corrugados, aislamiento y lecho de arena.'],
    ['cable-tray', 'Bandeja portacables', 'Bandeja galvanizada ranurada con ménsulas y cables.'],
  ]),
  reference('luminarias', 'Electricidad', 'Iluminación y luminarias', [
    ['lighting', 'Aplique LED orientable', 'Base de pared, cabezal giratorio y óptica protegida por vidrio.'],
    ['pendant-light', 'Luminaria colgante', 'Florón, cable con cubierta tejida y pantalla con lámpara opalina.'],
    ['tube-light', 'Luminaria lineal de tubos', 'Carcasa, dos tubos y sus portalámparas. El difusor retirado deja ver el interior.'],
  ]),
  reference('instalaciones-de-gas', 'Gas', 'Instalaciones de gas', [
    ['gas-network', 'Tendido de gas', 'Cañería de acero revestido con derivación en tee, unión roscada y abrazaderas.'],
    ['gas-valve', 'Llave de corte de gas', 'Cuerpo de bronce, extremos roscados y manija amarilla de mariposa.'],
    ['stove', 'Cocina con horno', 'Quemadores y parrillas sobre el plano de cocción, con vista a la conexión posterior.'],
    ['gas-regulator', 'Regulador y gabinete', 'Gabinete abierto con puerta ventilada, regulador de fundición y uniones visibles.'],
    ['instant-heater', 'Calefón y conducto de evacuación', 'Carcasa ranurada, mandos y conducto de chapa con boca abierta.'],
    ['heater-maintenance', 'Mantenimiento de calefón', 'Cubierta retirada para ver el intercambiador aleteado, el cuerpo de mando y el quemador.'],
    ['water-heater', 'Termotanque de acumulación', 'Depósito de pie con carcasa esmaltada, conexiones de agua y salida superior.'],
    ['gas-heater', 'Calefactor de tiro balanceado', 'Equipo mural con rejillas abiertas, selector y manguito posterior concéntrico.'],
  ], 'El gasista matriculado debe verificar materiales, ventilación y condiciones de instalación.'),
  reference('equipos-de-climatizacion', 'Refrigeración y aire acondicionado', 'Instalación de aire acondicionado', [
    ['ac-preinstall', 'Preinstalación de split', 'Caja abierta, cañerías de cobre con aislación y salida de condensado.'],
    ['ac-install', 'Unidades interior y exterior', 'Split con rejilla, serpentín y conexiones visibles.'],
    ['rooftop-ac', 'Equipo sobre cubierta', 'Gabinete con ventiladores superiores, serpentín lateral y tapa de servicio.'],
    ['ac-maintenance', 'Mantenimiento de split', 'Tapa levantada, filtro extraíble, intercambiador y turbina tangencial.'],
    ['ac-removal', 'Desmontaje de split', 'Unidad separada de su chapa de montaje para ver los encastres.'],
  ]),
  reference('proteccion-de-muros', 'Aislaciones e impermeabilización', 'Protección de muros', [
    ['waterproof-wall', 'Protección hidrófuga de muro', 'Mampostería, capas hidrófugas y refuerzo en el rincón y alrededor del pasacaños.'],
    ['insulation', 'Capa aislante', 'Lana mineral entre montantes, con fibras expuestas y revestimiento parcial.'],
  ]),
  reference('otras-cubiertas', 'Cubiertas y techos', 'Otras cubiertas', [
    ['tile-roof', 'Cubierta de tejas', 'Tejas cerámicas solapadas, caballetes y un sector abierto para ver la membrana y los listones.'],
    ['flat-roof', 'Cubierta plana', 'Losa en corte, membrana remontada en el pretil y embudo con canastillo.'],
    ['green-roof', 'Cubierta vegetal', 'Corte con impermeabilización, drenaje, geotextil, sustrato y vegetación.'],
  ]),
  reference('cielorrasos-y-soportes', 'Cielorrasos', 'Cielorrasos y soportes', [
    ['ceiling', 'Cielorraso de placas de yeso', 'Placas con borde rebajado, perfiles galvanizados, velas rígidas y aislación.'],
    ['grid-ceiling', 'Cielorraso desmontable', 'Retícula de perfiles T suspendidos, con una placa separada para ver el encastre.'],
    ['wood-ceiling', 'Cielorraso de madera', 'Machimbre con veta, lengüeta, ranura y listones de apoyo visibles.'],
  ]),
  reference('terminaciones-de-pisos-y-muros', 'Revestimientos y zócalos', 'Revestimientos y zócalos', [
    ['tiled-wall', 'Revestimiento cerámico de pared', 'Piezas esmaltadas, juntas de pastina, adhesivo peinado y perfil de aluminio.'],
    ['baseboard', 'Encuentro de piso y zócalo', 'Perfil de madera con inglete en la esquina, sobre un piso de tablas.'],
    ['wood-floor', 'Piso de madera', 'Tablas con juntas alternadas, manta acústica y una pieza en corte para ver la lengüeta y la ranura.'],
    ['carpet', 'Alfombra enrollada', 'Paño continuo con tejido, respaldo flexible y base acolchada visibles.'],
  ]),
  reference('acabados-de-superficie', 'Revoques y pintura', 'Acabados de superficie', [
    ['plaster-wall', 'Revoque grueso', 'Muro con capa de revoque sobre la mampostería.'],
    ['joinery-paint', 'Pintura de carpintería', 'Madera a la vista, fondo, esmalte y cinta de enmascarar en un paño moldurado.'],
  ]),
  reference('puertas-y-ventanas', 'Vidriería y aberturas', 'Puertas, ventanas y vidrios', [
    ['window-install', 'Ventana y marco', 'Ventana colocada en un vano con marco.'],
    ['door-install', 'Puerta y marco', 'Hoja y marco en el encuentro con la mampostería.'],
    ['glazing', 'Paño de vidrio laminado', 'Paño en marco de aluminio y muestra del canto con dos vidrios y lámina de PVB.'],
  ]),
  reference('muebles-de-madera', 'Carpintería', 'Muebles y almacenamiento', [
    ['kitchen-cabinet', 'Mueble de cocina', 'Bajo mesada y alacenas, con bisagras de cazoleta y un cajón extendido sobre sus correderas.'],
    ['wardrobe', 'Interior de placard', 'Tableros canteados, estantes regulables con pernos y barral.'],
    ['countertop', 'Mesada con recorte', 'Piedra con recorte para bacha, canto pulido, zócalo y ménsulas.'],
  ]),
  reference('piezas-metalicas', 'Herrería y estructuras metálicas', 'Piezas metálicas', [
    ['railing', 'Baranda metálica', 'Postes sobre placas abulonadas, pasamanos y barrotes con encuentros soldados.'],
    ['steel-frame', 'Pórtico metálico', 'Perfiles doble T, placas de base y nudo de viga con cartela y pernos.'],
  ], 'Los perfiles, uniones y anclajes requieren verificación para cada obra.'),
  reference('muros-y-bastidores', 'Muros y tabiques', 'Muros y bastidores', [
    ['hcca-wall', 'Muro de hormigón celular', 'Bloques de hormigón celular curado en autoclave, juntas delgadas y dintel sobre una abertura.'],
    ['drywall-frame', 'Bastidor galvanizado', 'Montantes C con perforaciones, soleras U y fijaciones de una placa parcial.'],
    ['cement-wall', 'Muro de placa cementicia', 'Bastidor, membrana y acabado de junta en el borde de las placas exteriores.'],
    ['concrete-wall', 'Muro de hormigón en corte', 'Cara colada, marcas de encofrado y dos mallas de armadura con un separador visible.'],
  ]),
  reference('armaduras-y-escaleras', 'Estructuras', 'Armaduras y escaleras', [
    ['reinforcement', 'Armadura de columna', 'Barras nervuradas, estribos cerrados y ataduras visibles en un arranque en corte.'],
    ['stairs', 'Escalera revestida', 'Losa inclinada con huellas, contrahuellas y un perfil de canto en corte.'],
  ], 'Cortes ilustrativos. El armado, los anclajes y las dimensiones se verifican en cada proyecto.'),
  reference('espacios-exteriores', 'Jardinería y exteriores', 'Espacios exteriores', [
    ['landscape', 'Superficie parquizada', 'Cantero con plantas, borde de piezas y sendero junto al césped.'],
    ['deck', 'Deck de tablas', 'Tablas de WPC con cámaras abiertas, clips de fijación y viguetas de apoyo.'],
    ['pavers', 'Pavimento de adoquines', 'Piezas modulares de un pavimento exterior.'],
  ]),
  reference('ventilacion-de-ambientes', 'Ventilación', 'Ventilación de ambientes', [
    ['hood', 'Campana con conducto', 'Campana de chapa con filtros de grasa, difusores y conducto abierto.'],
    ['ceiling-fan', 'Ventilador de techo', 'Aspas de madera, motor ventilado, difusor opalino y florón de fijación.'],
  ]),
  reference('proteccion-contra-incendios', 'Agua e incendio', 'Protección contra incendios', [
    ['hydrant', 'Gabinete de incendio', 'Puerta abierta, manguera enrollada, válvula angular y lanza.'],
    ['extinguisher', 'Extintor portátil', 'Cilindro con soporte mural, manguera, manómetro, palanca y seguro.'],
  ], 'La cobertura y el equipamiento se definen según el uso de la obra y sus requisitos.'),
  reference('agua-caliente-solar', 'Energía solar', 'Agua caliente solar', [
    ['solar-heater', 'Termotanque solar', 'Tubos de vacío, juntas de entrada al depósito y bastidor sobre una muestra de cubierta.'],
  ]),
  reference('preparacion-de-obra', 'Preliminares y excavaciones', 'Preparación de obra', [
    ['site-layout', 'Replanteo de obra', 'Caballete de madera, clavos, cordeles tensados y marcas en el suelo.'],
    ['site-fence', 'Cerramiento provisorio', 'Chapas onduladas solapadas, travesaños, puntales y fijaciones.'],
    ['site-hut', 'Obrador provisorio', 'Módulo de chapa con puerta abierta, umbral, ventana y cubierta plegada.'],
    ['site-sign', 'Cartel de obra', 'Panel impreso con bastidor, parantes galvanizados, pernos y riostras.'],
    ['site-cleaning', 'Limpieza de obra', 'Bolsa de rafia abierta, escombros, escobillón y pala.'],
    ['skip', 'Volquete de obra', 'Contenedor abierto con testeros inclinados, nervios, orejas de izaje y escombros.'],
    ['excavation', 'Excavación en zanja', 'Zanja abierta en corte, con cambios de estrato y tierra retirada a un lado.'],
  ]),
  reference('retiro-y-demolicion', 'Demoliciones', 'Retiro y demolición', [
    ['wall-demolition', 'Demolición de mampostería', 'Hiladas de ladrillo hueco, celdas abiertas y restos cerámicos sobre el piso.'],
    ['concrete-demolition', 'Demolición de hormigón', 'Borde fracturado con áridos, recubrimiento y barras de acero a la vista.'],
    ['floor-removal', 'Retiro de piso cerámico', 'Piezas del solado, adhesivo peinado y carpeta de nivelación expuesta.'],
    ['plaster-removal', 'Picado de revoque', 'Encuentro entre mampostería, revoque grueso y terminación fina.'],
    ['wall-chase', 'Canaleta en mampostería', 'Canal abierto en el muro, con caño corrugado y caja de embutir.'],
  ]),
  reference('relevamiento-y-documentacion', 'Servicios profesionales', 'Relevamiento y documentación', [
    ['documentation', 'Plano y cotas de obra', 'Planta acotada, con giros de puertas, escuadra y portaplanos.'],
    ['service-time', 'Tiempo de trabajo en obra', 'Cronómetro con graduación, casco con suspensión y cinta métrica.'],
    ['inspection', 'Inspección con multímetro', 'Instrumento con pantalla, selector y puntas de prueba conectadas.'],
  ]),
];
