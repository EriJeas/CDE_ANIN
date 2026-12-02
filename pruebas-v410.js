/*
 * BATERIA v1.409 — TIPO DE DOCUMENTO Y AGRUPACION DE INCIDENCIAS IGUALES O SIMILARES, DENTRO DE "FLUJOS DE TRABAJO E
 * INCIDENCIAS". (Base: v1.408)
 * Erick (20/10/2026), al ver la v1.408 con Sechura: la PARTE I (tipo de documento -> especialidades) le agrada; fuera las
 * barras por especialidad "a quien impacta" y "quien la levanta" ("es subjetivo que desde el portal se indica quien debe
 * levantarlo"); la matriz solo con las especialidades y su cantidad; fuera "Especialidades que levantan lo mismo" y "Por
 * que se relacionan"; la PARTE II es otra: "del universo de incidencias agrupemos aquellas que son iguales y/o similares"
 * (el especialista 1 usa una descripcion, el 2 otra, pero hablan del mismo problema): una tabla DESCRIPCION DE INCIDENCIA |
 * ESPECIALIDAD 1 ... N; y todo dentro de "Flujos de trabajo e incidencias" (sin la pestaña aparte), dinamico con TODOS sus
 * graficos y tablas.
 *   0. Donde esta cada cosa.
 *   1. Lo puro: la especialidad (una sola: la del titulo; si no, la Disciplina; si no, la del documento), las raices y los
 *      sinonimos, la agrupacion (problemas escritos de distintas maneras, iguales, plantillas con codigos, el mismo elemento
 *      y las chinchetas cercanas sin juntar temas distintos, sin encadenar), el Excel y el tamano de Sechura.
 *   2. El portal REAL en un navegador ("Flujos de trabajo e incidencias"): las cajas nuevas, los clics que filtran TODO
 *      (las nuevas filtran las de antes y al reves: KPI, donas, barras, el detalle y las descripciones), las celdas que
 *      filtran por dos cosas, "ver en grande", la busqueda, abrir un grupo, la seleccion de carpetas, las reglas (probar,
 *      descartar, guardar para todos), el Excel, el enlace compartido, un analisis sin chinchetas, un proyecto sin analisis
 *      guardado y uno del tamano de Sechura. Capturas en la entrega.
 */
const fs = require('fs'), vm = require('vm'), cp = require('child_process'), os = require('os'), path = require('path'), http = require('http');
const { declaracion } = require('./reporte-forma');
let fallos = 0;
const ok = (c, m) => { if (c) console.log('  OK  ' + m); else { console.log('FALLO ' + m); fallos++; } };
const leer = (f) => fs.readFileSync(f, 'utf8');
const srv = leer('server.js'), po = leer('public/js/portal.js'), html = leer('public/portal.html'), ri = leer('public/js/relacion-incidencias.js'), app = leer('public/js/app.js');
const SALIDA = fs.existsSync('/mnt/user-data/outputs') ? '/mnt/user-data/outputs' : os.tmpdir();
const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/* ------------------------------ los datos de prueba ------------------------------ */
function fila(k, nombre, ruta, desc) {
  const r = ruta.split('/');
  return { nombre, ruta, nivel1: r[0], nivel2: r[1] || '', nivel3: r[2] || '', desc: desc || '', estado: 'EN REVISION', flujo: '', flujoId: 0, fPrim: '2026-09-01T10:00:00Z', fUlt: '2026-10-01T10:00:00Z',
    quien: 'Ana', quienUlt: 'Beto', version: 1, peso: 1000, p: 0, k, tipUrn: 'urn:adsk.wipprod:fs.file:vf.' + k + '?version=1' };
}
// problemas escritos de distintas maneras (como los escribirian especialistas distintos) y algunas incidencias sueltas
const TEMAS = {
  acustica: ['Se visualiza que la lámina de aislamiento acústica de polietileno reticulado de celda cerrada se ubica parcialmente en el ambiente, por lo que se solicita al consultor aclarar',
    'La lámina de aislamiento acústico no cubre todo el ambiente de consultorios', 'Aislamiento acústico incompleto en muros de consultorio: la lámina de polietileno no llega al cielo raso',
    'Falta continuidad del aislamiento acústico en el tabique de drywall', 'Indicar el detalle de la lámina acústica de polietileno reticulado en el encuentro con la losa'],
  puertas: ['Puerta cortafuego faltante en la escalera E-1', 'Puerta cortafuego no modelada en escalera E-1', 'No se ha considerado la puerta corta fuego en la escalera de evacuación E-1',
    'La escalera E-1 debe tener puerta cortafuego con barra antipánico', 'Falta puerta RF-90 en la escalera presurizada E-1'],
  rotulo: ['El rótulo del plano no indica la escala', 'Falta la escala en el rótulo de la lámina', 'Rótulo sin escala ni fecha de emisión', 'Completar el membrete: falta escala gráfica', 'El cajetín no consigna la escala del plano'],
  cuadrocargas: ['Cuadro de cargas incompleto en la memoria', 'El cuadro de cargas no considera el chiller', 'Actualizar el cuadro de cargas del tablero TG con los equipos de climatización',
    'No coincide la máxima demanda del cuadro de cargas con el diagrama unifilar', 'Cuadro de cargas del tablero TD-01 sin potencia de equipos médicos'],
  interferencia: ['Interferencia entre montante de desagüe y viga V-101', 'La tubería de desagüe choca con la viga V-101 del eje 3', 'Colisión del montante sanitario con la viga V-101',
    'Montante de desagüe cruza la viga V-101, reubicar', 'Conflicto entre la bajada pluvial y la viga peraltada V-101'],
  rociadores: ['Falta rociador en el pasillo del segundo nivel', 'Los rociadores no cubren todo el pasillo del nivel 2', 'Agregar rociadores en el corredor del segundo piso', 'Cobertura de rociadores insuficiente en pasillo 2do nivel'],
  cotas: ['Falta cota del vano de la puerta P-12 en el ambiente de triaje', 'Falta cota del vano de la puerta P-12 del ambiente de triaje', 'No se acota el ancho de la puerta P-12 en triaje', 'Indicar dimensiones del vano P-12 (triaje)'],
  ductos: ['Ducto de aire acondicionado sin aislamiento térmico', 'Falta aislamiento térmico en ductos de inyección de aire', 'Los ductos de climatización no indican aislamiento', 'Aislar térmicamente el ducto de retorno de la UMA-1'],
};
const SUELTAS = ['Corregir la numeración de las láminas del índice', 'El nivel de piso terminado no coincide con arquitectura en el ascensor', 'Revisar la pendiente de la rampa de acceso principal',
  'La memoria descriptiva no menciona el sistema de gases medicinales', 'Falta especificar el tipo de vidrio templado en la fachada', 'El cronograma no incluye la etapa de comisionamiento',
  'Incluir detalle de junta sísmica en el encuentro de bloques', 'El modelo no tiene parámetros COBie completos', 'La sala de máquinas no tiene ventilación natural',
  'Ubicar tomacorrientes estabilizados en la central de enfermeras', 'El tanque cisterna no tiene acceso para mantenimiento', 'Verificar la capacidad portante del suelo en la zona del grupo electrógeno',
  'Los planos de estructuras no indican el f\'c del concreto', 'Señalética de evacuación incompleta en el sótano', 'El presupuesto no incluye partidas de equipamiento biomédico'];
const NAV_TEMAS = ['acustica', 'puertas', 'rotulo', 'cuadrocargas', 'interferencia', 'rociadores'];   // (los del proyecto del navegador)
function semilla() {
  const filas = [
    fila('ARQ1', '100017-GHE-AR-ZZ-M3-0001.rvt', '02_ESTUDIOS/02.04.02_AR/02.04.02.01_M3', 'Modelo BIM de arquitectura'),
    fila('EST1', '100017-GHE-ES-ZZ-M3-0001.rvt', '02_ESTUDIOS/02.04.03_ES/02.04.03.01_M3', 'Modelo BIM de estructuras'),
    fila('PLA1', '100017-GHE-AR-01-DR-0101.pdf', '02_ESTUDIOS/02.04.02_AR/02.04.02.02_DR', 'Planta primer nivel'),
    fila('PLE1', '100017-GHE-ES-00-DR-0201.pdf', '02_ESTUDIOS/02.04.03_ES/02.04.03.02_DR', 'Planta de cimentacion'),
    fila('MEM1', '100017-GHE-IE-ZZ-MD-0001.pdf', '02_ESTUDIOS/02.04.05_IE/02.04.05.03_MD', 'Memoria descriptiva de instalaciones electricas'),
    fila('INF1', 'Informe de compatibilizacion.docx', '02_ESTUDIOS/04_INFORMES', ''),
    fila('CRO1', 'Cronograma de obra.mpp', '02_ESTUDIOS/05_PLANIFICACION', ''),
    fila('ACT1', 'ACT-2026-001 Acta de reunion.xlsx', '02_ESTUDIOS/99_OTROS', ''),
  ];
  const incid = []; let n = 3000;
  const inc = (o) => { n++; incid.push(Object.assign({ p: 0, n, e: n % 5 === 0 ? 'Cerrado' : 'Abierto', v: 'A tiempo', c: 'Revisores', t: 'ANIN-BIM', f: '2026-09-1' + (n % 9), fu: '2026-10-06', fv: '2026-10-30', cr: n % 2 ? 'Alta' : 'Media', im: '', ri: '', di: '', a: 'GHEMET-Diseño' }, o)); };
  // el muro del eje 3: el MISMO elemento, dos especialidades con descripciones distintas
  inc({ ti: 'ANIN-Arquitectura', o: 'Ana Ruiz', d: 'El muro del eje 3 no tiene acabado en la sala de espera', du: 'ARQ1', doc: '{3D}', ex: 'uid-muro-3', ob: 101, ps: [10, 5, 1], vg: 'v3d' });
  inc({ ti: 'ANIN-Estructuras', o: 'Beto Paz', d: 'Definir el espesor estructural en el eje 3', du: 'ARQ1', doc: '{3D}', ex: 'uid-muro-3', ob: 101, ps: [10.4, 5.2, 1], vg: 'v3d' });
  inc({ ti: 'ANIN-Arquitectura', o: 'Ana Ruiz', d: 'Revisar acabado del cielo raso', du: 'ARQ1', doc: '{3D}', ps: [0, 0, 0], vg: 'v3d' });
  inc({ ti: 'ANIN-BIM', o: 'David Cruz', d: 'Revisar el modelo en la zona de la sala de espera', du: 'ARQ1', doc: '{3D}', ps: [60, 30, 2], vg: 'v3d' });
  inc({ ti: 'ANIN-Instalaciones Sanitarias', o: 'Elsa Mora', d: 'Ubicar el registro de limpieza del baño', du: 'ARQ1', doc: '{3D}', ps: [80, 40, 3], vg: 'v3d', di: 'Instalaciones sanitarias' });
  const ESP = ['ANIN-Arquitectura', 'ANIN-Estructuras', 'ANIN-Instalaciones Sanitarias', 'ANIN-Instalaciones Eléctricas', 'ANIN-IIMM', 'ANIN-Ingeniería Seguridad Ante Incendio', 'ANIN-BIM', 'Revision general'];
  const DOCS = ['ARQ1', 'EST1', 'PLA1', 'PLE1', 'MEM1', 'INF1', 'PLA1', 'ARQ1'], PERS = ['Ana Ruiz', 'Beto Paz', 'Elsa Mora', 'Gina Luz', 'Hugo Sol', 'Caro Diaz', 'David Cruz', 'Kike Lau'];
  let k = 0;
  for (const tema of NAV_TEMAS) for (const d of TEMAS[tema]) { const j = k++ % 8; inc({ tema, ti: ESP[j], o: PERS[j], d, du: DOCS[(k * 3) % 8], doc: 'x', di: j === 7 ? 'Ingeniería Digital' : '' }); }
  for (const d of SUELTAS.slice(0, 7)) { const j = k++ % 8; inc({ tema: '-', ti: ESP[j], o: PERS[j], d, du: DOCS[(k * 5) % 8], doc: 'x', di: j === 7 ? 'Partes Interesadas' : '' }); }
  inc({ ti: 'ANIN-Patología', o: 'Juan Ore', d: 'Acta sin firma del especialista', du: 'ACT1', doc: 'ACT' });
  inc({ ti: 'Revision general', o: 'Kike Lau', d: 'Observacion sin documento', du: '', doc: '' });
  return { filas, incid };
}
/** Del tamano de Sechura: 1.252 archivos y 10.097 incidencias (determinista). */
function grande() {
  let s = 7; const rnd = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;
  const voc0 = 'muro columna viga losa puerta ventana escalera ducto tuberia bandeja tablero luminaria rociador montante cielo piso acabado cota espesor refuerzo interferencia nivel eje ambiente sala triaje quirofano pasillo evacuacion cortafuego aislamiento drenaje desague agua electrica datos camilla equipo'.split(' ');
  const voc = []; for (const a of voc0) for (const x of ['', 'es', 'ado', 'ion', 'al', 'ico', 'ura', 'ante']) voc.push(a + x);
  const esp = ['ANIN-Arquitectura', 'ANIN-Estructuras', 'ANIN-Instalaciones Eléctricas', 'ANIN-Instalaciones Sanitarias', 'ANIN-Instalaciones Mecánicas', 'ANIN-BIM', 'ANIN-Seguridad', 'ANIN-Comunicaciones'];
  const ES = [['AR', '02'], ['ES', '03'], ['IE', '05'], ['IS', '04'], ['IM', '06'], ['IC', '07']];
  const filas = [], incid = [];
  for (let d = 0; d < 1252; d++) {
    const [c, nn] = ES[d % ES.length], mod = d < 30;
    filas.push(fila('G' + d, '100017-GHE-' + c + '-ZZ-' + (mod ? 'M3' : (d % 9 === 0 ? 'MD' : 'DR')) + '-' + String(d).padStart(4, '0') + (mod ? '.rvt' : '.pdf'), '02_ESTUDIOS/02.04.' + nn + '_' + c + '/02.04.' + nn + '.0' + (mod ? 1 : 2) + '_' + (mod ? 'M3' : 'DR'), ''));
  }
  let n = 0;
  const pon = (d) => { n++; const pal = []; for (let w = 0; w < 9; w++) pal.push(voc[Math.floor(rnd() * voc.length)]);
    incid.push({ p: 0, n, e: rnd() < 0.4 ? 'Cerrado' : 'Abierto', v: 'A tiempo', c: 'Revisores', t: 'ANIN-BIM', f: '2026-0' + (1 + Math.floor(rnd() * 9)) + '-1' + Math.floor(rnd() * 9), fu: '2026-10-01', fv: '', cr: '', im: '', ri: '', di: rnd() < 0.2 ? 'Estructuras' : '', a: 'X',
      ti: esp[Math.floor(rnd() * esp.length)], o: 'P' + Math.floor(rnd() * 25), d: 'Se observa ' + pal.join(' '), du: 'G' + d, doc: d < 30 ? '{3D}' : 'H-' + d,
      ps: [+(rnd() * 120).toFixed(3), +(rnd() * 80).toFixed(3), d < 30 ? +(rnd() * 20).toFixed(3) : 0], vg: 'v' + d, d2: d < 30 ? undefined : 1, ex: d < 30 && rnd() < 0.5 ? 'el' + Math.floor(rnd() * 900) + '-' + d : undefined }); };
  for (let d = 0; d < 30; d++) for (let k = 0; k < 250; k++) pon(d);
  while (n < 10097) pon(30 + Math.floor(rnd() * 1222));
  return { filas, incid };
}

console.log('--- 0. Donde esta cada cosa ---');
{
  const C = { PO: {} }; vm.createContext(C); vm.runInContext(declaracion(po, 'PO_CAJETINES'), C);
  ok(igual(vm.runInContext('PO_CAJETINES', C).map(x => x[1]), ['Estimacion de avance', 'Estado de incidencias', 'Estado de flujos de revision', 'Graficos complementarios']) &&
     !po.includes('riPinta(') && !po.includes('riCambio('), 'ya no hay pestaña "Relación de incidencias": las subpestañas del reporte (v1.447: la linea de tiempo va en "Graficos complementarios")');
  // v1.444: la conversion de cada incidencia pasa a poIncDeFila (la reusa el cruce de la portada) y la relacion no se calcula en la portada del portafolio
  const iInc = po.indexOf('const incTodas = det.fi.incid.map(poIncDeFila);'), iRi = po.indexOf('const riEst = !port && det.conSesion && typeof riFi === \'function\' ? riFi(det, incTodas) : null;'), iFi = po.indexOf("const Fi = typeof riFiltrosListos === 'function' ? riFiltrosListos(sub('i:'), riEst) : sub('i:'), Ff = sub('f:');");
  ok(iInc > 0 && iRi > iInc && iFi > iRi, 'portal -> un proyecto -> "Flujos de trabajo e incidencias": cada incidencia lleva su tipo de documento, especialidad y grupo ANTES de filtrar (los mismos filtros de todo el tablero)');
  ok(po.includes("if (riEst && typeof riFiHtml === 'function') { try { h += riFiHtml(riEst, inc, Fi); }") && po.indexOf('h += riFiHtml(') > po.indexOf("'Curva de avance de incidencias (por semana)'") && po.indexOf('h += riFiHtml(') < po.indexOf('const rico = fi.some(x => x.o || x.fv || x.desc)'),   // (v1.412: el detalle; antes de el, desde la v1.412, otro "if (det.conSesion) {" con las tablas de personas)
     '   y sus cajas van debajo de los graficos de la pestaña, antes del detalle y las descripciones');
  ok(po.includes("{ incObj: e.incid, flObj: conFl ? e.flujos : null, estados: PO_FORMA.estadosForma ? 'forma' : '', verificacion: PO_FORMA.verif || null, nombres: PO_FORMA.nombres || null }),") && po.includes("const g2 = el.getAttribute('data-graf2'), k2 = el.getAttribute('data-k2');"), '   con las incidencias completas del analisis (documento, chincheta); una celda filtra por sus dos dimensiones');
  ok(/<script src="js\/relacion-incidencias\.js\?v=545"><\/script>/.test(html) && /<script src="js\/portal\.js\?v=545"><\/script>/.test(html), 'token de cache 483');
  ok(!/a quién impacta|quién la levanta|Especialidades que levantan lo mismo|Por qué se relacionan/i.test(ri), 'sin "a quién impacta", "quién la levanta", "Especialidades que levantan lo mismo" ni "Por qué se relacionan"');
  ok(ri.includes('<button data-ri-accion="excel"') && ri.includes('<button data-ri-accion="reglas">Reglas de clasificación</button>') && ri.includes('<button data-ri-accion="probar">Probar sin guardar</button>'),
     '"Exportar a Excel" y "Reglas de clasificación" a la derecha del titulo de la seccion; en las reglas, "Probar sin guardar" (y "Guardar para todos" el administrador)');
}

console.log('--- 1. Lo puro ---');
const M = require('./public/js/relacion-incidencias.js');
const U = {}; vm.createContext(U); vm.runInContext(['dfClaveArchivo', 'dfNormNombre', 'dfSinExt', 'dfClaveFila', 'dfUbicaIncidencias'].map(n => declaracion(app, n)).join('\n'), U);
const ubicaDe = (incs, filas) => vm.runInContext('dfUbicaIncidencias', U)(incs, filas);
const P0 = M.riPrepara(null);
{
  // la especialidad: una sola
  const e = (x, f) => { const r = M.riEspecialidad(x, f || null, P0); return r.esp + '/' + r.por; };
  const casos = [e({ ti: 'ANIN-Arquitectura', di: 'Estructuras' }), e({ ti: 'ANIN-IIMM' }), e({ ti: 'Revision general', di: 'Ingeniería Digital' }), e({ ti: 'ANIN-Patología', di: 'Partes Interesadas' }),
    e({ ti: 'ANIN-Patología' }), e({ ti: 'Sin prefijo', di: '' }, { nombre: '100017-GHE-IE-01-DR-0001.pdf', ruta: 'X' }), e({ ti: '' })];
  // v1.423 (Erick: "EMS", "Planos", "% Pasa" no son especialidades): un valor que ninguna regla reconoce ya no se usa tal cual: se toma la del documento (o su portada)
  ok(igual(casos, ['Arquitectura/título', 'Instalaciones mecánicas/título', '(sin especialidad)/', '(sin especialidad)/', '(sin especialidad)/', 'Instalaciones eléctricas/documento', '(sin especialidad)/']),
     'la ESPECIALIDAD (una sola): la del titulo (quien la coloco); si no la dice, la Disciplina; si no, la del documento; un valor que ninguna regla reconoce ya no se usa (v1.423): ' + casos.join(' · '));
  // las raices y los sinonimos
  const r = (w) => M.riRaiz(w);
  ok(r('aislamiento') === r('aislado') && r('acustica') === r('acustico') && r('instalaciones') === r('instalacion') && r('termicamente') === r('termico') && r('puertas') === r('puerta') && r('electricas') === r('electrico'),
     'las raices: "aislamiento"="aislado", "acústica"="acústico", "instalaciones"="instalación", "térmicamente"="térmico"...');
  ok(igual(M.riRaices('Falta la cota del vano de la puerta P-12', P0.sinonimos), ['cota', 'vano', 'puert', 'p12']) && M.riRaices('Choque con la viga', P0.sinonimos)[0] === M.riRaices('Interferencia con la viga', P0.sinonimos)[0],
     '   sin palabras vacias ("falta", "la", "de"...), los codigos juntos ("P-12" -> "p12") y los sinonimos ("choque" = "interferencia")');
  // la agrupacion con todos los temas y las sueltas
  const incs = []; let n = 0;
  for (const [tema, l] of Object.entries(TEMAS)) for (const d of l) incs.push({ n: ++n, d, tema, ti: 'ANIN-Arquitectura', du: 'D' + (n % 7) });
  for (const d of SUELTAS) incs.push({ n: ++n, d, tema: '-', ti: 'ANIN-BIM', du: 'D' + (n % 7) });
  const A = M.riAnaliza(incs, new Map(), null), cls = A.cls;
  const cob = Object.keys(TEMAS).map(t => { const ids = incs.map((x, i) => x.tema === t ? i : -1).filter(i => i >= 0); const g = cls[ids[0]].grupo; return [t, g && ids.every(i => cls[i].grupo === g)]; });
  const mezcla = A.grupos.filter(g => new Set(g.miembros.map(i => incs[i].tema).filter(t => t !== '-')).size > 1).length, sueltas = incs.filter((x, i) => x.tema === '-' && cls[i].grupo).length;
  ok(cob.every(c => c[1]) && A.grupos.length === Object.keys(TEMAS).length && mezcla === 0 && sueltas <= 1,
     'AGRUPACION: los 8 problemas escritos de distintas maneras quedan cada uno en SU grupo (37 de 37), ningun grupo mezcla dos problemas y de 15 incidencias sueltas se suma ' + sueltas);
  const gP = A.grupos.find(g => g.miembros.some(i => incs[i].tema === 'puertas'));
  ok(gP && /puerta/i.test(gP.desc) && gP.razones.includes('descripcion') && gP.clave === 'G' + gP.id + ' · ' + gP.desc, '   cada grupo con la descripcion que lo representa (la de la que mas parecidas tiene): "' + (gP || {}).desc + '"');
  // iguales, plantillas con codigos, el lugar sin juntar temas, pocas chinchetas
  const tpl = []; for (let i = 0; i < 40; i++) tpl.push({ n: i, d: 'Falta cota del vano de la puerta P-' + (100 + i) + ' en el ambiente ' + (500 + i * 7), du: 'D' + (i % 3), ti: 'ANIN-Arquitectura' });
  for (let i = 0; i < 20; i++) tpl.push({ n: 100 + i, d: 'Falta etiqueta de ambiente en el plano', du: 'D' + (i % 3), ti: 'ANIN-BIM' });
  const At = M.riAnaliza(tpl, new Map(), null);
  ok(At.grupos.length === 2 && At.grupos[0].miembros.length === 40 && At.grupos[1].miembros.length === 20, 'las IGUALES van juntas (20) y una plantilla con distintos codigos ("P-100", "P-101"...) es UN problema en muchos sitios (40)');
  const lug = [
    { n: 1, ti: 'ANIN-Arquitectura', d: 'Muro sin acabado en sala de espera', du: 'M', ex: 'uid-1', ps: [10, 10, 0], vg: 'v' }, { n: 2, ti: 'ANIN-Estructuras', d: 'Definir espesor estructural del eje', du: 'M', ex: 'uid-1', ps: [10.1, 10, 0], vg: 'v' },
    { n: 3, ti: 'ANIN-BIM', d: 'Puerta cortafuego faltante en escalera', du: 'M', ps: [50, 50, 0], vg: 'v' }, { n: 4, ti: 'ANIN-Seguridad', d: 'Puerta cortafuego no modelada en escalera', du: 'M', ps: [50.1, 50, 0], vg: 'v' },
    { n: 5, ti: 'ANIN-Arquitectura', d: 'Puerta cortafuego sin barra antipanico en escalera', du: 'M', ps: [10.05, 10.02, 0], vg: 'v' }, { n: 6, ti: 'ANIN-IIEE', d: 'Tomacorriente sin circuito asignado', du: 'M', ps: [90, 90, 0], vg: 'v' },
  ];
  const Al = M.riAnaliza(lug, new Map(), null), gl = (n) => Al.cls[n - 1].grupo;
  ok(gl(1) && gl(1) === gl(2) && gl(3) && gl(3) === gl(4) && gl(5) === gl(3) && gl(1) !== gl(3) && !gl(6) && Al.grupos.find(g => g.id === gl(1)).razones.includes('elemento'),
     'el MISMO ELEMENTO junta dos descripciones distintas; una incidencia de otro problema con la chincheta encima de ese elemento NO junta los dos temas (se queda con el suyo)');
  const dos = [{ n: 1, ti: 'A', d: 'Ubicar tablero general', du: 'M', ps: [0, 0, 0], vg: 'v' }, { n: 2, ti: 'B', d: 'Sistema de rociadores', du: 'M', ps: [0.001, 0, 0], vg: 'v' }];
  ok(!M.riAnaliza(dos, new Map(), null).grupos.length, '   con menos de 4 chinchetas en una vista no se mide la cercania (la escala sale de ellas)');
  // sin encadenar: 50 temas con ruido son 50 grupos
  let sx = 3; const rx = () => (sx = (sx * 1103515245 + 12345) % 2147483648) / 2147483648;
  const voc = 'muro columna viga losa puerta ventana escalera ducto tuberia bandeja tablero luminaria rociador montante cielo piso acabado cota espesor refuerzo nivel eje ambiente sala'.split(' ');
  const ruido = []; for (let i = 0; i < 3000; i++) { const t = i % 50, p = ['tema' + t + 'alfa', 'tema' + t + 'beta', 'tema' + t + 'gama']; for (let w = 0; w < 5; w++) p.push(voc[Math.floor(rx() * voc.length)]); ruido.push({ n: i, ti: 'ANIN-BIM', d: p.join(' ') }); }
  const Ar = M.riAnaliza(ruido, new Map(), null), puros = Ar.grupos.every(g => new Set(g.miembros.map(i => i % 50)).size === 1);
  ok(Ar.grupos.length === 50 && puros, 'sin encadenar temas: 3.000 incidencias de 50 temas con palabras al azar en comun son 50 grupos, cada uno de un solo tema');
  // las reglas: similitud mas alta = grupos mas estrictos; sinonimos propios
  const Aa = M.riAnaliza(incs, new Map(), Object.assign({}, M.RI_REGLAS_BASE, { similitud: 90 })), Ab = M.riAnaliza([{ n: 1, d: 'Fuga en la valvula del lavadero', ti: 'A' }, { n: 2, d: 'Goteo en la valvula del lavadero', ti: 'B' }, { n: 3, d: 'Otra cosa distinta aqui', ti: 'C' }], new Map(), Object.assign({}, M.RI_REGLAS_BASE, { sinonimos: [['fuga', 'goteo']] }));
  ok(Aa.grupos.reduce((a, g) => a + g.miembros.length, 0) < A.grupos.reduce((a, g) => a + g.miembros.length, 0) && Ab.grupos.length === 1 && Ab.grupos[0].miembros.length === 2,
     'las reglas: con "descripciones parecidas desde 90 %" quedan menos agrupadas; con un sinonimo propio ("fuga, goteo") se juntan esas dos');
  // reglas como texto
  ok(igual(M.riTextoATipos(M.riTiposATexto(M.RI_REGLAS_BASE.tipos)), M.RI_REGLAS_BASE.tipos) && igual(M.riTextoAEsps(M.riEspsATexto(M.RI_REGLAS_BASE.especialidades)), M.RI_REGLAS_BASE.especialidades) &&
     igual(M.riTextoASin(M.riSinATexto(M.RI_REGLAS_BASE.sinonimos)), M.RI_REGLAS_BASE.sinonimos), 'las reglas pasan a texto (tipos, especialidades y sinonimos) y vuelven iguales');
  // el Excel
  const H = M.riHojas(A, null, [['Proyecto', 'X'], []]);
  ok(igual(Object.keys(H), ['Tipo x especialidad', 'Agrupación', 'Incidencias', 'Reglas']) && H['Agrupación'].length === 2 + 1 + A.grupos.length && H['Agrupación'][2].slice(0, 2).join('|') === 'Grupo|Descripción de incidencia (la que representa al grupo)' &&
     H['Agrupación'][2].includes('Arquitectura') && H.Incidencias.length === 2 + 1 + incs.length && H.Reglas.some(r => r[0] === 'Sinónimos (palabras que dicen lo mismo)'),
     'el Excel: tipo x especialidad, la AGRUPACION (una fila por grupo, una columna por especialidad), las incidencias con su grupo y las reglas');
  const proto = M.riAnaliza([{ n: 1, ti: 'ANIN-__proto__', d: 'muro sin acabado de sala' }, { n: 2, ti: 'ANIN-constructor', d: 'muro sin acabado de sala' }], new Map(), null);
  M.riHojas(proto, null, []); M.riMatriz(proto.cls, 'tipo', 'esp');
  ok(({}).Arquitectura === undefined && Object.getPrototypeOf({}) === Object.prototype && proto.grupos.length === 1, 'un titulo como "ANIN-__proto__" es un nombre mas (los conteos no tocan los objetos de la pagina)');
  // lo que encontro la revision independiente
  {
    const C = 'bcdfghjklmnpqrstvwxz'; let cn = 0; const uw = () => { let k = cn++, t = ''; for (let q = 0; q < 4; q++) { t += C[k % 20]; k = Math.floor(k / 20); } return 'zq' + t; };
    const dd = []; for (let i = 0; i < 1000; i++) dd.push((i < 400 ? 'plano lamina ' : '') + [uw(), uw(), uw()].join(' ') + ' ' + ['bcdzq', 'fghzq', 'jklzq', 'mnpzq', 'qrszq'][i % 5] + ' ' + ['tvwzq', 'xzbzq', 'cdfzq', 'ghjzq'][i % 4]);
    dd.push('Plano lamina rotulo incorrecto', 'Plano lamina rotulo desactualizado');
    const Ac = M.riAnaliza(dd.map((d, i) => ({ n: i + 1, ti: 'ANIN-Arquitectura', d })), null, null);
    ok(Ac.cls[1000].grupo && Ac.cls[1000].grupo === Ac.cls[1001].grupo, 'las palabras muy comunes ("plano lámina" en el 40 %) no sirven para BUSCAR pero si cuentan en el parecido: "Plano lamina rotulo incorrecto" y "... desactualizado" van juntas');
    const pin = []; for (let i = 0; i < 102; i++) pin.push({ n: i + 1, ti: 'ANIN-Arquitectura', d: uw() + ' ' + uw(), du: 'doc1', vg: 'v1', ps: i < 100 ? [5, 5, 0] : [900 + i, 900, 0] });
    const Ap = M.riAnaliza(pin, null, null);
    ok(Ap.grupos.length === 1 && Ap.grupos[0].miembros.length === 100 && !Ap.cls[100].grupo && !Ap.cls[101].grupo, '   100 chinchetas en el mismo punto: se juntan esas 100, no las 2 que estan lejos');
    const sm = M.riMapaSinonimos([['fuga', 'filtracion'], ['filtracion', 'goteo']]);
    ok(sm.get(M.riRaiz('goteo')) === sm.get(M.riRaiz('fuga')), '   sinonimos encadenados: "fuga, filtración" y "filtración, goteo" son un solo grupo');
    const f0 = [{ n: 1, ti: 'A', desc: 'uno', estado: 'Abierto' }, { n: 2, ti: 'B', desc: 'dos', estado: 'Abierto' }], f1 = [{ n: 1, ti: 'A', desc: 'dos', estado: 'Abierto' }, { n: 2, ti: 'B', desc: 'uno', estado: 'Abierto' }];
    const lis = M.riFiltrosListos({ estado: 'Abierto', 'grupo de incidencias': 'G1 · x', especialidad: 'BIM' }, { estado: 'calculando' });
    ok(M.riHuella(f0) !== M.riHuella(f1) && M.riHuella(f0) === M.riHuella(JSON.parse(JSON.stringify(f0))) && igual(Object.keys(lis), ['estado']),
       '   la relectura de cada 5 minutos con otras descripciones recalcula (huella); mientras calcula, el tablero no se vacia por un filtro de grupo, tipo o especialidad');
    const cu = M.riCuenta([{ t: 'constructor' }, { t: 'constructor' }, { t: '__proto__' }], 't');
    ok(cu.constructor === 2 && cu.__proto__ === 1, '   un tipo de documento llamado "constructor" o "__proto__" se cuenta como cualquier otro');
    const cm = [...Array(30)].map((_, k) => 'comun' + C[k % 20] + C[Math.floor(k / 20)] + 'zz'); let sr = 3; const rr = () => (sr = (sr * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
    const big = []; for (let i = 0; i < 20000; i++) { const w = [uw(), uw()]; for (const c of cm) if (rr() < 0.29) w.push(c); big.push({ n: i + 1, ti: 'A', d: w.join(' ') }); }
    const tb = Date.now(); M.riAnaliza(big, null, null); const msb = Date.now() - tb;
    ok(msb < 4000, '   20.000 incidencias con 30 palabras que estan en el 29 % de todas: ' + msb + ' ms (no se congela)');
  }
  // el tamano de Sechura
  const Gd = grande(), ubG = ubicaDe(Gd.incid, Gd.filas);
  let t = Date.now(); const AG = M.riAnaliza(Gd.incid, ubG, null); const ms = Date.now() - t;
  console.log('       (10.097 incidencias en 1.252 archivos: ' + ms + ' ms; ' + AG.grupos.length + ' grupos con ' + AG.grupos.reduce((a, g) => a + g.miembros.length, 0) + ' incidencias)');
  ok(Gd.incid.length === 10097 && ms < 8000, 'del tamano de Sechura (10.097 incidencias): se analiza en ' + ms + ' ms');
  const peores = [['plantilla identica', i => ({ d: 'Falta etiqueta de ambiente en el plano' })], ['plantilla con un numero', i => ({ d: 'Falta cota del vano de la puerta P-' + i + ' en el ambiente ' + (i * 7) })],
    ['todas en el mismo punto', i => ({ d: 'unica ' + i, ps: [5, 5, 5], vg: 'v' })], ['todas en el mismo elemento', i => ({ d: 'unica ' + i, ex: 'X' })]];
  const tiempos = peores.map(([nom, gen]) => { const L = []; for (let i = 0; i < 10000; i++) L.push(Object.assign({ n: i, ti: 'ANIN-Arquitectura', o: 'P' + (i % 40), du: 'D' }, gen(i))); const t1 = Date.now(), Ax = M.riAnaliza(L, new Map(), null); return { nom, ms: Date.now() - t1, g: Ax.grupos.length, m: Ax.grupos[0] ? Ax.grupos[0].miembros.length : 0 }; });
  console.log('       (' + tiempos.map(x => x.nom + ': ' + x.ms + ' ms, ' + x.m + ' en el grupo mayor').join(' · ') + ')');
  ok(tiempos.every(x => x.ms < 4000) && tiempos[0].m === 10000 && tiempos[1].m === 10000, '   y los peores casos (10.000 iguales, plantillas, el mismo punto, el mismo elemento): ninguno pasa de 4 s');
}

(async () => {
  console.log('--- 2. El portal en un navegador: "Flujos de trabajo e incidencias" ---');
  const datos = fs.mkdtempSync(path.join(os.tmpdir(), 'v410-')), inf = path.join(datos, 'informes'), puerto = 41900 + Math.floor(Math.random() * 90);
  fs.mkdirSync(inf, { recursive: true }); fs.mkdirSync(path.join(datos, 'portal-forma'), { recursive: true });
  const P1 = semilla(), P3 = grande();
  const P2 = { filas: P1.filas, incid: P1.incid.map(x => { const y = Object.assign({}, x); delete y.ps; delete y.ex; delete y.ob; delete y.vg; return y; }) };   // un analisis de antes de la v1.408
  const NOM = { 'b.p1': '100017-E.S. SECHURA', 'b.p2': '_DEO-100030-HOSPITAL_REGIONAL_LA_ESPERANZA_(HUANUCO)', 'b.p3': '100018-E.S. SECHURA COPIA (TAMANO REAL)', 'b.p4': '100019-E.S. MANCORA (SIN ANALISIS)' };
  const res = (d) => ({ docs: { total: d.filas.length, aprobados: 0, porEstado: {}, porCarpeta: {} }, incid: { total: d.incid.length, porEstado: {}, porCriticidad: {}, vencidas: 0, criterio: 'criticidad', serieNeta: [] }, flujos: { total: 0, porEstado: {}, porPlantilla: {}, vencidos: 0 } });
  fs.writeFileSync(path.join(inf, 'inf-2026-10-19-0900.json'), JSON.stringify({ fecha: '2026-10-19', hora: '09:00', proyectos: [['b.p1', P1], ['b.p2', P2], ['b.p3', P3], ['b.p4', P1]].map(([id, d]) => ({ id, nombre: NOM[id], hub: 'h', resumen: res(d) })) }));
  for (const [id, d] of [['b.p1', P1], ['b.p2', P2], ['b.p3', P3]])
    fs.writeFileSync(path.join(datos, 'portal-forma', id + '.json'), JSON.stringify(Object.assign({ DF: { filas: d.filas, proys: [{ id, nombre: NOM[id] }], revs: [], conEstado: true }, incid: d.incid, flujos: [], hoy: '2026-10-19', fecha: '2026-10-19T15:00:00Z', quien: 'Erick', archivos: d.filas.length, incidencias: d.incid.length }, id === 'b.p2' ? {} : { chinchetas: 1 })));
  // b.p4: solo la instantanea (sin analisis guardado)
  { const S = { String, RegExp, Array }; vm.createContext(S); vm.runInContext(['infEstadoDoc', 'infDetalleDocs', 'infDetalleFi'].map(n => declaracion(srv, n)).join('\n'), S);
    fs.writeFileSync(path.join(inf, 'det-b.p4-fi.json'), JSON.stringify(Object.assign({ fecha: '2026-10-19', hora: '09:00' }, vm.runInContext('infDetalleFi', S)([], P1.incid)))); }
  const aps = http.createServer((req, res2) => { res2.writeHead(200, { 'Content-Type': 'application/json' }); res2.end(JSON.stringify({ data: [], included: [], links: {} })); });
  await new Promise(r => aps.listen(0, '127.0.0.1', r));
  const env = Object.assign({}, process.env, { PORT: String(puerto), DATOS_DIR: datos, HORA_CIERRE: '24', HORA_APERTURA: '0', ADMIN_USER: 'admin', ADMIN_PASS: 'clave-de-prueba', APS_API_BASE: 'http://127.0.0.1:' + aps.address().port, PRUEBA_SESION: '1' });
  delete env.GH_TOKEN; delete env.GH_REPO; delete env.VISOR_ACCESO;
  const envoltorio = path.join(process.cwd(), '_srv-prueba-v410.js');
  fs.writeFileSync(envoltorio, srv.replace("const API_BASE = 'https://developer.api.autodesk.com';", "const API_BASE = process.env.APS_API_BASE || 'https://developer.api.autodesk.com';"));
  const pr = cp.spawn(process.execPath, [envoltorio], { env, cwd: process.cwd() }); let log = ''; pr.stdout.on('data', t => { log += t; }); pr.stderr.on('data', t => { log += t; });
  const pide = (r) => new Promise((resv) => { const q = http.request({ host: '127.0.0.1', port: puerto, path: r, timeout: 4000 }, (x) => { x.resume(); x.on('end', () => resv(x.statusCode)); }); q.on('error', () => resv(0)); q.on('timeout', () => { q.destroy(); resv(0); }); q.end(); });
  let listo = false; for (let i = 0; i < 80 && !listo; i++) { await new Promise(r => setTimeout(r, 500)); listo = (await pide('/acceso')) === 200; }
  ok(listo, 'el servidor arranca con los analisis guardados (Sechura de prueba, uno anterior sin chinchetas, uno del tamano real) y un proyecto con solo su instantanea');
  const vence = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
  const nCerradas = P1.incid.filter(x => x.e === 'Cerrado').length;
  fs.writeFileSync(path.join(datos, 'conf.json'), JSON.stringify({ B: 'http://127.0.0.1:' + puerto, SAL: SALIDA, TMP: datos, vence }));
  fs.writeFileSync(path.join(datos, 'v.py'), String.raw`from playwright.sync_api import sync_playwright
import json,sys
C=json.load(open(sys.argv[1])); B=C["B"]; SAL=C["SAL"]; TMP=C["TMP"]
R={"err":[]}
EST=r"""(()=>{const h=document.getElementById('riFi'); const T=(x)=>(x||{}).textContent||''; const kpi=(re)=>{const k=[...document.querySelectorAll('.kpi')].find(k=>re.test(T(k.querySelector('span')))); return k?+T(k.querySelector('b')).replace(/\D/g,''):-1;};
  if(!h) return {nada:true}; const G=h.querySelector('table.riGr'); return {
  kInc:kpi(/^incidencias \(de/), kIncDe:(/de ([\d.,\s]+)\)/.exec(T([...document.querySelectorAll('.kpi span')].find(s=>/^incidencias \(de/.test(T(s)))))||[0,'0'])[1].replace(/\D/g,''),
  det:document.querySelectorAll('#pDetLista tr[data-inc-n]').length, desc:document.querySelectorAll('#pDescLista [data-graf="px-i:desc"]').length,
  chips:T([...document.querySelectorAll('#pTabCont .chip')].find(c=>/Filtrando/.test(T(c)))).replace(/\s+/g,' '),
  grupos:G?[...G.querySelectorAll('tr')].filter(r=>r.querySelector('td.riDesc')).map(r=>({id:T(r.querySelector('td.riNum')).replace(/\D/g,''), desc:T(r.querySelector('td.riDesc')), on:r.classList.contains('on'), tot:+T(r.querySelector('td.riTot')).replace(/\D/g,''), celdas:[...r.querySelectorAll('td.riCel')].map(c=>T(c))})):[],
  cols:G?[...G.querySelectorAll('th.riVert')].map(x=>x.getAttribute('data-k')):[], resumen:T(h.querySelector('.riBusca .hint')),
  tipos:[...h.querySelectorAll('.riArbol .riNodo')].map(x=>x.getAttribute('data-k')), mat:h.querySelectorAll('table.riMat td[data-graf2]').length, matFilas:[...h.querySelectorAll('table.riMat th.riFilaT')].map(x=>x.getAttribute('data-k')), matCols:[...h.querySelectorAll('table.riMat th.riVert')].map(x=>x.getAttribute('data-k')), matOn:h.querySelectorAll('table.riMat td.on').length, matTot:T([...(([...h.querySelectorAll('table.riMat tr')].slice(-1)[0]||{querySelectorAll:()=>[]}).querySelectorAll('td'))].slice(-1)[0]).replace(/\D/g,''),
  chipsRi:[...h.querySelectorAll('.chip')].map(T), cab:T(h.querySelector('.riNota')), excel:!!h.querySelector('[data-ri-accion=excel]'), guardar:!!h.querySelector('[data-ri-accion=guardar]'), probar:!!h.querySelector('[data-ri-accion=probar]'),
  msg:T(h.querySelector('#riMsg')), calc:!!document.getElementById('riCalculando'), cajas:h.querySelectorAll('.caja').length, zooms:h.querySelectorAll('.caja > h2 button.zoom').length, txt:h.textContent }})()"""
def W(pg, js, t=20000): pg.wait_for_function(js, timeout=t)
LISTO="!!document.querySelector('#riFi table.riGr') && !document.getElementById('riCalculando')"
def est(pg): return pg.evaluate(EST)
def abre(pg, pid, enlace=False, espera=LISTO, t=60000):
  if enlace:
    W(pg, "typeof PO!=='undefined' && PO.proyectos.length>0 && !!document.querySelector('#pLista .proy')")
    pg.evaluate("document.querySelector(\"#pLista .proy[data-k='"+pid+"']\").click()")
  else:
    pg.goto(B+"/portal.html")
    W(pg, "typeof PO!=='undefined' && PO.proyectos.length>0 && (typeof poPrePortada==='function' && typeof PO!=='undefined' && PO.rolLeido===true && PO.proyectos.length>0 && (poPrePortada(true), true)) && getComputedStyle(document.getElementById('pPre')).display==='flex'")
    dep=pg.evaluate("poDepto(PO.proyectos.find(p=>p.id==='"+pid+"'))")
    pg.click("#pPreCuerpo .proy[data-pdep='"+dep+"']"); pg.wait_for_timeout(300)
    pg.click("#pPre [data-pproy='"+pid+"']")
  W(pg, "!!document.querySelector('[data-pest=fi]')", 30000)
  pg.click("[data-pest='fi']")
  W(pg, espera, t)
  pg.wait_for_timeout(300)
def clic(pg, sel, cond, t=10000):
  pg.click(sel); W(pg, cond, t); pg.wait_for_timeout(200)
def kInc(n): return "(()=>{const s=[...document.querySelectorAll('.kpi span')].find(s=>/^incidencias \\(de/.test(s.textContent)); return s && +s.parentNode.querySelector('b').textContent.replace(/\\D/g,'')==="+str(n)+" && !document.getElementById('riCalculando');})()"
with sync_playwright() as p:
  b=p.chromium.launch()
  ctx=b.new_context(viewport={"width":1500,"height":1000}, accept_downloads=True)
  ctx.request.post(B+"/api/acceso/admin", data={"usuario":"admin","clave":"clave-de-prueba"})
  ctx.request.post(B+"/api/__prueba/sesion-autodesk", data={"token":"tk-a","nombre":"Erick","portal":True})
  pg=ctx.new_page(); pg.on("pageerror", lambda x: R["err"].append("admin: "+str(x)[:300])); pg.on("dialog", lambda d: d.accept())
  q=lambda js: pg.evaluate(js)
  abre(pg, "b.p1")
  R["cajs"]=q("[...document.querySelectorAll('#pFormaVivo [data-caj]')].map(x=>x.textContent)")
  R["a1"]=est(pg)
  try:
    q("poIzq(true)"); pg.mouse.move(8, 900); pg.wait_for_timeout(400)
    r=q(r"""(()=>{const h=document.getElementById('riFi').getBoundingClientRect(), g=document.querySelector('#riFi [data-caja="ri-grupos"]').getBoundingClientRect(); return {x:Math.max(0,h.left+scrollX-6), y:h.top+scrollY-6, width:Math.min(h.width+12, innerWidth), height:g.bottom-h.top+12}})()""")
    pg.screenshot(path=SAL+"/v1.409-flujos-tipo-y-agrupacion.png", full_page=True, clip=r)
  except Exception as e:
    R["cap1"]=str(e)
  # ---- las cajas nuevas filtran TODO (KPI, donas, detalle, descripciones) ----
  gP=next(g for g in R["a1"]["grupos"] if "cortafuego" in g["desc"].lower())
  sel="#riFi td.riDesc[data-k^='G"+gP["id"]+" ']"
  clic(pg, sel, kInc(gP["tot"])); R["f1"]=est(pg)
  try:
    r=q(r"""(()=>{const a=document.querySelector('#pTabCont').getBoundingClientRect(); return {x:0, y:a.top+scrollY-4, width:innerWidth, height:Math.min(900, a.height+520)}})()""")
    pg.screenshot(path=SAL+"/v1.409-filtro-por-grupo.png", full_page=True, clip=r)
  except Exception as e:
    R["cap2"]=str(e)
  R["f1donas"]=q("(()=>{const t=[...document.querySelectorAll('#pTabGraf .caja')].find(c=>/Estado de incidencias/.test(c.textContent)); return t?t.querySelector('svg text[font-size=\"14\"]').textContent:''})()")
  clic(pg, sel, kInc(R["a1"]["kInc"])); R["f2"]=est(pg)
  # ---- las de antes filtran las nuevas: la dona "Estado de incidencias" -> Cerrado ----
  clic(pg, "#pTabGraf g[data-graf='px-i:estado'][data-k='Cerrado']", kInc(${nCerradas})); R["f3"]=est(pg)
  clic(pg, "#pTabGraf g[data-graf='px-i:estado'][data-k='Cerrado']", kInc(R["a1"]["kInc"]))
  # ---- una celda de la matriz (tipo x especialidad) y una de la agrupacion (grupo x especialidad) ----
  c=q("(()=>{const td=[...document.querySelectorAll('#riFi table.riMat td[data-graf2]')].sort((a,b)=>+b.textContent-+a.textContent)[0]; return [td.getAttribute('data-k'), td.getAttribute('data-k2'), +td.textContent]})()")
  clic(pg, "#riFi table.riMat td[data-k='"+c[0]+"'][data-k2='"+c[1]+"']", kInc(c[2])); R["f4"]=[c, est(pg)]
  clic(pg, "#pQuitarFiltros", kInc(R["a1"]["kInc"]))
  c2=q("(()=>{const td=document.querySelector('#riFi table.riGr td.riCel[data-graf2]'); return [td.getAttribute('data-k'), td.getAttribute('data-k2'), +td.textContent]})()")
  clic(pg, "#riFi table.riGr td.riCel[data-k='"+c2[0].replace("'", "\\'")+"'][data-k2='"+c2[1]+"']", kInc(c2[2])); R["f5"]=[c2, est(pg)]
  clic(pg, "#pQuitarFiltros", kInc(R["a1"]["kInc"]))
  # ---- la barra por tipo de documento (la del portal) y el arbol ----
  clic(pg, "#riFi g[data-graf='px-i:tipo de documento'][data-k='Memorias']", "!!document.querySelector('#riFi .riNodo.on[data-k=Memorias]') && !document.getElementById('riCalculando')"); R["f6"]=est(pg)
  clic(pg, "#pQuitarFiltros", kInc(R["a1"]["kInc"]))
  # ---- v1.412: un chip del arbol (tipo -> especialidad): la matriz y la agrupacion lo siguen ----
  ch=q("(()=>{const c=[...document.querySelectorAll('#riFi .riChip[data-graf2]')].sort((a,b)=>+b.querySelector('b').textContent.replace(/\\D/g,'')-+a.querySelector('b').textContent.replace(/\\D/g,''))[0]; return [c.getAttribute('data-k'), c.getAttribute('data-k2'), +c.querySelector('b').textContent.replace(/\\D/g,'')]})()")
  clic(pg, "#riFi .riChip[data-k='"+ch[0]+"'][data-k2='"+ch[1]+"']", kInc(ch[2])); R["f7"]=[ch, est(pg)]
  clic(pg, "#pQuitarFiltros", kInc(R["a1"]["kInc"]))
  # ---- abrir un grupo: sus incidencias; una de ellas se ve en el cuadro de descripciones ----
  clic(pg, "#riFi button[data-ri-abre='"+gP["id"]+"']", "!!document.querySelector('#riFi tr.riMiembros')")
  R["ab"]=q("[document.querySelectorAll('#riFi tr.riMiembros tr[data-inc-n]').length, [...document.querySelectorAll('#riFi tr.riMiembros tr[data-inc-n]')].map(x=>x.children[1].textContent)]")
  n0=q("document.querySelector('#riFi tr.riMiembros tr[data-inc-n]').getAttribute('data-inc-n')")
  clic(pg, "#riFi tr.riMiembros tr[data-inc-n='"+n0+"']", "!!document.getElementById('pIncSel')"); R["ab2"]=q("[document.getElementById('pIncSel').textContent.slice(0,140), String(PO.incSel)]")
  pg.click("#pIncQuitar"); pg.wait_for_timeout(300)
  clic(pg, "#riFi button[data-ri-abre='"+gP["id"]+"']", "!document.querySelector('#riFi tr.riMiembros')")
  # ---- la busqueda ----
  pg.fill("#riFi [data-ri-q]", "rociador"); W(pg, "document.querySelectorAll('#riFi table.riGr td.riDesc').length===1", 8000); R["bu"]=[est(pg)["grupos"], q("!!(document.activeElement && document.activeElement.hasAttribute('data-ri-q'))")]
  pg.fill("#riFi [data-ri-q]", ""); W(pg, "document.querySelectorAll('#riFi table.riGr td.riDesc').length==="+str(len(R["a1"]["grupos"])), 8000)
  # ---- "ver en grande": la agrupacion; sus clics filtran y su buscador tambien ----
  pg.click("#riFi [data-caja='ri-grupos'] button.zoom")
  W(pg, "!!document.getElementById('pZoom') && document.getElementById('pZoom').style.display==='flex' && !!document.querySelector('#pZoomCuerpo table.riGr')", 8000)
  R["z0"]=q("(()=>{const z=document.getElementById('pZoom'); return [document.getElementById('pZoomTit').textContent, getComputedStyle(z).resize, !!z.querySelector('[data-arrastre]')]})()")
  clic(pg, "#pZoomCuerpo td.riDesc[data-k^='G"+gP["id"]+" ']", kInc(gP["tot"]) + " && !!document.querySelector('#pZoomCuerpo table.riGr tr.on')"); R["z1"]=est(pg)
  clic(pg, "#pZoomCuerpo td.riDesc[data-k^='G"+gP["id"]+" ']", kInc(R["a1"]["kInc"]))
  pg.fill("#pZoomCuerpo [data-ri-q]", "rociador"); W(pg, "document.querySelectorAll('#pZoomCuerpo table.riGr td.riDesc').length===1", 8000)
  pg.fill("#pZoomCuerpo [data-ri-q]", ""); W(pg, "document.querySelectorAll('#pZoomCuerpo table.riGr td.riDesc').length>1", 8000)
  pg.click("#pZoomCerrar")
  # ---- la seleccion de carpetas del reporte ----
  q("PO.carpMulti={nivel2:new Set(['02.04.02_AR'])}; poCarpMultiEstado(); window.__repRepinta();")
  W(pg, "(()=>{const s=[...document.querySelectorAll('.kpi span')].find(s=>/^incidencias \\(de/.test(s.textContent)); return s && /de 2\d\)/.test(s.textContent) && !!document.querySelector('#riFi table.riGr') && !document.getElementById('riCalculando')})()", 15000)
  R["sel"]=est(pg)
  q("PO.carpMulti={}; poCarpMultiEstado(); window.__repRepinta();")
  W(pg, kInc(R["a1"]["kInc"]) + " && !!document.querySelector('#riFi table.riGr')", 15000)
  # ---- las reglas: probar (90 %), descartar, guardar (un sinonimo y un tipo) ----
  pg.click("#riFi [data-ri-accion='reglas']"); W(pg, "document.getElementById('riReglas').open", 5000)
  pg.fill("#riSim", "90"); pg.click("#riFi [data-ri-accion='probar']")
  W(pg, "/reglas de prueba/.test((document.querySelector('#riFi .riNota')||{}).textContent) && !!document.querySelector('#riFi table.riGr') && !document.getElementById('riCalculando')", 10000); R["r1"]=est(pg)
  pg.click("#riFi [data-ri-accion='descartar']"); W(pg, "/reglas de fábrica/.test((document.querySelector('#riFi .riNota')||{}).textContent) && !!document.querySelector('#riFi table.riGr') && !document.getElementById('riCalculando')", 10000); R["r2"]=est(pg)
  t=pg.input_value("#riTxtTipos"); pg.fill("#riTxtTipos", "Actas | | ACT | acta |\n"+t)
  clic(pg, "#riFi g[data-graf='px-i:tipo de documento'][data-k='Planos']", "!!document.querySelector('#riFi .riNodo.on[data-k=Planos]')")   # (un filtro en medio: lo escrito sigue)
  R["r2b"]=pg.input_value("#riTxtTipos").split("\n")[0]
  clic(pg, "#pQuitarFiltros", kInc(R["a1"]["kInc"]))
  pg.click("#riFi [data-ri-accion='guardar']"); W(pg, "/Guardadas para todos/.test((document.getElementById('riMsg')||{}).textContent||'') && !!document.querySelector('#riFi table.riGr') && !document.getElementById('riCalculando')", 10000); R["r3"]=est(pg)
  abre(pg, "b.p1"); R["r4"]=est(pg)
  # ---- el Excel ----
  with pg.expect_download() as dl:
    pg.click("#riFi [data-ri-accion='excel']")
  d=dl.value; d.save_as(TMP+"/ag.xlsx"); R["xls"]={"nombre":d.suggested_filename}
  try:
    import openpyxl
    wb=openpyxl.load_workbook(TMP+"/ag.xlsx"); R["xls"]["hojas"]=wb.sheetnames
    R["xls"]["ag"]=[[c for c in r] for r in wb["Agrupación"].iter_rows(values_only=True)][:7]; R["xls"]["nag"]=wb["Agrupación"].max_row; R["xls"]["ninc"]=wb["Incidencias"].max_row
  except Exception as e:
    R["xls"]["error"]=str(e)
  # ---- reglas de fabrica otra vez ----
  pg.click("#riFi [data-ri-accion='reglas']"); W(pg, "document.getElementById('riReglas').open", 5000)
  pg.click("#riFi [data-ri-accion='fabrica']"); W(pg, "/Volvieron las de fábrica/.test((document.getElementById('riMsg')||{}).textContent||'') && !document.getElementById('riCalculando')", 10000)
  # ---- el ENLACE compartido ----
  x=ctx.request.post(B+"/api/portal-enlaces", data={"nombre":"Prueba v1.409","vence":C["vence"],"proyectos":[]}); url=x.json().get("url","")
  ctx2=b.new_context(viewport={"width":1500,"height":1000})
  pv=ctx2.new_page(); pv.on("pageerror", lambda x: R["err"].append("enlace: "+str(x)[:300]))
  pv.goto(url); abre(pv, "b.p1", enlace=True); R["e1"]=est(pv)
  # ---- un analisis anterior (sin chinchetas) y un proyecto con solo su instantanea ----
  abre(pg, "b.p2"); R["v2"]=est(pg)
  abre(pg, "b.p4", espera="!!document.getElementById('riFi') && !document.getElementById('riCalculando')"); R["v4"]=est(pg)
  # ---- del tamano de Sechura ----
  pg.goto(B+"/portal.html")
  W(pg, "typeof PO!=='undefined' && PO.proyectos.length>0 && (typeof poPrePortada==='function' && typeof PO!=='undefined' && PO.rolLeido===true && PO.proyectos.length>0 && (poPrePortada(true), true)) && getComputedStyle(document.getElementById('pPre')).display==='flex'")
  dep=pg.evaluate("poDepto(PO.proyectos.find(p=>p.id==='b.p3'))")
  pg.click("#pPreCuerpo .proy[data-pdep='"+dep+"']"); pg.wait_for_timeout(300); pg.click("#pPre [data-pproy='b.p3']")
  W(pg, "!!document.querySelector('[data-pest=fi]') && typeof window.__repEstado==='function'", 120000); pg.wait_for_timeout(500)
  t0=q("performance.now()"); pg.click("[data-pest='fi']")
  W(pg, LISTO + " && "+kInc(10097), 120000); R["g1t"]=round(q("performance.now()")-t0); R["g1"]=est(pg)
  t0=q("performance.now()"); clic(pg, "#riFi table.riGr td.riDesc", "!!document.querySelector('#riFi table.riGr tr.on') && !document.getElementById('riCalculando')", 30000); R["g2t"]=round(q("performance.now()")-t0)
  # ---- mientras recalcula (otras reglas) con un grupo elegido y la agrupacion en grande: el tablero no se vacia ----
  R["g3a"]=est(pg)["kInc"]
  pg.click("#riFi [data-caja='ri-grupos'] button.zoom"); W(pg, "document.getElementById('pZoom').style.display==='flex' && !!document.querySelector('#pZoomCuerpo table.riGr')", 8000)
  R["g3"]=q(r"""(()=>{const alto0=document.getElementById('riFi').offsetHeight; document.getElementById('riSim').value='35'; document.querySelector('#riFi [data-ri-accion=probar]').click();
    const s=[...document.querySelectorAll('.kpi span')].find(s=>/^incidencias \(de/.test(s.textContent)), z=document.getElementById('pZoom');
    return {calc:!!document.getElementById('riCalculando'), kInc:s?+s.parentNode.querySelector('b').textContent.replace(/\D/g,''):-1, zoom:z.style.display, zoomTxt:document.getElementById('pZoomCuerpo').textContent.slice(0,120),
      alto0:alto0, alto:document.getElementById('riFi').offsetHeight}})()""")
  W(pg, LISTO, 60000); pg.wait_for_timeout(300)
  R["g4"]=q("(()=>({zoom:document.getElementById('pZoom').style.display, tabla:!!document.querySelector('#pZoomCuerpo table.riGr')}))()")
  b.close()
print(json.dumps(R, default=str))
`);
  let R = null;
  if (listo) {
    const salida = await new Promise((resv) => { const pp = cp.spawn('python3', [path.join(datos, 'v.py'), path.join(datos, 'conf.json')]); let so = '', se = '';
      pp.stdout.on('data', t => { so += t; }); pp.stderr.on('data', t => { se += t; });
      const tm = setTimeout(() => { try { pp.kill(); } catch (e) {} }, 900000); pp.on('close', () => { clearTimeout(tm); resv({ stdout: so, stderr: se }); }); });
    try { R = JSON.parse(String(salida.stdout || '').trim().split('\n').pop()); } catch (e) { console.log('(salida de python)\n' + String(salida.stdout || '').slice(-2000) + '\n' + String(salida.stderr || '').slice(-4000)); }
    if (process.env.DEPURA_V410) fs.writeFileSync(process.env.DEPURA_V410, JSON.stringify(R, null, 1));
  }
  pr.kill(); aps.close(); try { fs.unlinkSync(envoltorio); } catch (e) {}
  if (!R) { ok(false, 'el portal se abrio en el navegador'); console.log(log.slice(-1500)); }
  else {
    const a1 = R.a1, N = P1.incid.length;
    ok(!R.err.length, 'sin errores de JavaScript (administrador y enlace)' + (R.err.length ? ': ' + R.err.join(' | ').slice(0, 400) : ''));
    console.log('   el administrador, en "Flujos de trabajo e incidencias"');
    ok(R.cajs.length === 4 && !R.cajs.some(c => /Relaci/.test(c)), 'ya no esta la subpestaña "Relación de incidencias" (' + R.cajs.length + ' subpestañas)');
    ok(a1.kInc === N && a1.cajas === 5 && a1.zooms === 5 && a1.excel && a1.probar && a1.guardar && /Especialidad: la del título de la incidencia/.test(a1.cab),
       'sus cajas, debajo de los graficos de la pestaña: tipo de documento -> especialidades, por tipo de documento, la matriz, (v1.421) las incidencias sin resolver por categoria y la agrupacion (todas con "ver en grande"); "Exportar a Excel"; las reglas');
    ok(!/a quién impacta|quién la levanta|Especialidades que levantan lo mismo|Por qué se relacionan/i.test(a1.txt), '   sin "a quién impacta", "quién la levanta", "Especialidades que levantan lo mismo" ni "Por qué se relacionan"');
    ok(a1.tipos[0] === 'Modelos' && a1.tipos.includes('Memorias') && a1.mat > 10 && +a1.matTot === N, '   la matriz tipo de documento x especialidad (solo especialidades y cuantas): ' + a1.matTot + ' incidencias');
    const gP = a1.grupos.find(g => /cortafuego/i.test(g.desc));
    ok(a1.grupos.length === 7 && gP && gP.tot === 5 && gP.celdas.filter(Boolean).length >= 4 && a1.cols.includes('Arquitectura') && !a1.cols.some(c => /Ingeniería Digital|Partes Interesadas|Patología/.test(c)) && /7 grupo\(s\) con 32 de 43/.test(a1.resumen),
       'LA AGRUPACION: ' + a1.resumen + '; p. ej. "' + (gP || {}).desc + '": 5 incidencias de ' + (gP ? gP.celdas.filter(Boolean).length : '?') + ' especialidades, cada una en su columna (v1.423: "Ingeniería Digital", "Partes Interesadas" y "Patología", que no son especialidades de las reglas, ya no son columnas)');
    ok(NAV_TEMAS.every(t => a1.grupos.some(g => g.tot >= TEMAS[t].length)), '   los 6 problemas escritos de distintas maneras estan cada uno en su grupo');
    ok(R.f1.kInc === 5 && R.f1.det === 5 && R.f1.desc === 5 && R.f1donas === '5' && /grupo de incidencias = G\d+ · Puerta cortafuego/i.test(R.f1.chips) && R.f1.grupos.length === 7 && R.f1.grupos.filter(g => g.on).length === 1,
       'un clic en un GRUPO filtra TODO el tablero: KPI (5), la dona de estados, el detalle (5 filas) y las descripciones (5); la agrupacion sigue mostrando todos (el elegido resaltado)');
    ok(R.f2.kInc === N && !R.f2.chips, '   otro clic lo quita');
    ok(R.f3.kInc === nCerradas && +R.f3.matTot === nCerradas && R.f3.grupos.reduce((a, g) => a + g.tot, 0) < 32, 'un clic en la dona "Estado de incidencias" (Cerrado) filtra tambien las cajas nuevas (matriz: ' + R.f3.matTot + ')');
    ok(R.f4[1].kInc === R.f4[0][2] && R.f4[1].chips.includes('tipo de documento = ' + R.f4[0][0]) && R.f4[1].chips.includes('especialidad = ' + R.f4[0][1]), 'una celda de la matriz filtra por las dos (' + R.f4[0][0] + ' × ' + R.f4[0][1] + ': ' + R.f4[0][2] + ')');
    ok(R.f5[1].kInc === R.f5[0][2] && R.f5[1].det === R.f5[0][2] && R.f5[1].chips.includes('especialidad = ' + R.f5[0][1]), 'una celda de la agrupacion filtra por el grupo y la especialidad (' + R.f5[0][2] + ')');
    ok(R.f6.kInc === 5 && R.f6.tipos.length > 1 && R.f6.grupos.length >= 1, 'la barra "Memorias" (por tipo de documento) filtra todo (5); el arbol sigue mostrando los demas tipos');
    // v1.412 (a pedido: "el grafico de la matriz no se actualiza cuando actualizo algun otro grafico")
    ok(JSON.stringify(R.f6.matFilas) === JSON.stringify(['Memorias']) && +R.f6.matTot === 5 && !R.f6.matOn, 'v1.412: la MATRIZ sigue a la barra "Memorias": solo esa fila y 5 incidencias (antes se quedaba igual, solo con la fila marcada)');
    ok(R.f4[1].matFilas.length > 1 && R.f4[1].matOn === 1 && JSON.stringify(R.f4[1].cols) === JSON.stringify([R.f4[0][1]]), 'v1.412: lo elegido EN la matriz la deja completa (la celda marcada) y la agrupacion lo sigue (solo la columna ' + R.f4[0][1] + ')');
    ok(R.f7[1].kInc === R.f7[0][2] && JSON.stringify(R.f7[1].matFilas) === JSON.stringify([R.f7[0][0]]) && JSON.stringify(R.f7[1].matCols) === JSON.stringify([R.f7[0][1]]) && +R.f7[1].matTot === R.f7[0][2],
       'v1.412: un chip del arbol (' + R.f7[0][0] + ' -> ' + R.f7[0][1] + '): la matriz queda en esa fila y esa columna (' + R.f7[0][2] + ')');
    ok(R.ab[0] === 5 && new Set(R.ab[1]).size >= 4 && /^#\d+/.test(R.ab2[0]), 'abrir un grupo (▸): sus 5 incidencias con su especialidad; un clic en una la muestra en el cuadro de descripciones');
    ok(R.bu[0].length === 1 && /rociador/i.test(R.bu[0][0].desc) && R.bu[1], 'la busqueda en los grupos ("rociador" -> 1; el cursor sigue en la casilla)');
    ok(/^Agrupación de incidencias iguales o similares/.test(R.z0[0]) && R.z0[1] === 'both' && R.z0[2] && R.z1.kInc === 5, '"ver en grande": la agrupacion en la ventana movible y redimensionable; sus clics y su buscador tambien filtran');
    ok(R.sel.kInc >= 20 && R.sel.kInc < N && +R.sel.matTot === R.sel.kInc, 'sigue la SELECCION de carpetas del reporte (solo 02.04.02_AR: ' + R.sel.kInc + ')');
    const agr = (e) => e.grupos.reduce((a, g) => a + g.tot, 0);
    ok(/reglas de prueba/.test(R.r1.cab) && agr(R.r1) < agr(a1) && /reglas de fábrica/.test(R.r2.cab) && agr(R.r2) === agr(a1), '"Probar sin guardar" (parecido desde 90 %): menos agrupadas (' + agr(R.r1) + ' de ' + agr(a1) + '); "Descartar la prueba" vuelve');
    ok(R.r2b === 'Actas | | ACT | acta |' && /reglas guardadas por /.test(R.r3.cab) && R.r3.tipos.includes('Actas') && R.r4.tipos.includes('Actas') && /reglas guardadas/.test(R.r4.cab),
       '"Guardar para todos" (lo escrito no se pierde si mientras se filtra) y al volver a entrar siguen');
    const X = R.xls || {};
    ok(/^agrupacion-incidencias-100017-E\.S\._SECHURA-\d{4}-\d{2}-\d{2}\.xlsx$/.test(X.nombre || '') && igual(X.hojas, ['Tipo x especialidad', 'Agrupación', 'Incidencias', 'Reglas']) && !X.error && X.nag === 4 + 1 + 7 && X.ninc === 4 + 1 + N &&
       X.ag && X.ag[4][0] === 'Grupo' && X.ag[4].includes('Arquitectura'), '"Exportar a Excel": ' + X.nombre + ' (la agrupacion con una columna por especialidad, las incidencias, tipo x especialidad y las reglas)');
    ok(R.e1.kInc === N && R.e1.grupos.length === 7 && !R.e1.excel && !R.e1.guardar && R.e1.probar, 'el ENLACE compartido la ve (sin "Exportar a Excel" ni "Guardar"; puede probar reglas en su pantalla)');
    ok(R.v2.grupos.length >= 6 && R.v2.chipsRi.some(c => /no trae las chinchetas/.test(c)), 'un analisis de antes de la v1.408: agrupa por la descripcion y dice que el administrador pulse «Actualizar análisis» para sumar el lugar');
    ok(!R.v4.nada && R.v4.chipsRi.some(c => /Sin el análisis guardado/.test(c)), 'un proyecto con solo su instantanea (sin analisis guardado): lo dice, sin fallar');
    console.log('       (10.097 incidencias: ' + R.g1t + ' ms hasta verse, ' + R.g2t + ' ms un filtro por grupo; ' + (R.g1 && R.g1.resumen) + ')');
    ok(R.g1 && R.g1.kInc === 10097 && R.g1t < 20000 && R.g2t < 10000 && R.g1.grupos.length === 30, 'del tamaño de Sechura: se ve en ' + (R.g1t / 1000).toFixed(1) + ' s, un filtro en ' + (R.g2t / 1000).toFixed(1) + ' s, los grupos de 30 en 30');
    const g3 = R.g3 || {};
    ok(g3.calc && g3.kInc > 0 && g3.zoom === 'flex' && /Calculando/.test(g3.zoomTxt) && g3.alto >= g3.alto0 - 2 && R.g4 && R.g4.zoom === 'flex' && R.g4.tabla,
       'mientras recalcula (otras reglas, con un grupo elegido): el tablero no queda vacio (' + g3.kInc + ' incidencias), la seccion guarda su alto y "ver en grande" sigue abierta y se llena al terminar');
    ok(!R.cap1 && !R.cap2 && fs.existsSync(path.join(SALIDA, 'v1.409-flujos-tipo-y-agrupacion.png')) && fs.existsSync(path.join(SALIDA, 'v1.409-filtro-por-grupo.png')), 'capturas: v1.409-flujos-tipo-y-agrupacion.png y v1.409-filtro-por-grupo.png');
  }
  fs.rmSync(datos, { recursive: true, force: true });
  if (fallos) { console.log('\n== ' + fallos + ' FALLOS =='); process.exit(1); }
  console.log('\n== v1.409 EN ORDEN ==');
})();
