/*
 * BATERIA v1.414 (supervision; nacio como v1.413 en el chat "Visor BIM con IA") — SUPERVISION: "VERIFICAR LEVANTAMIENTO", "SALA DE COORDINACION EN VIVO" Y "FLUJOS HOSPITALARIOS".
 * Ejecutar: node pruebas-v415.js
 *
 * Las tres ideas que Erick eligio (21/10/2026: "Empecemos con la 1, 2 y 4"):
 *   1. Verificar levantamiento: ¿el elemento de cada incidencia cambio de verdad entre la version en que se creo y la abierta?
 *   2. Sala de coordinacion en vivo: quien presenta mueve el modelo y todos lo siguen; puntero, dictado, acuerdos con su
 *      vista y acta.
 *   4. Flujos hospitalarios: rutas, relaciones entre UPSS, flujos limpio/sucio y distancia a la salida.
 * Se comprueba:
 *   0. Donde esta cada cosa (y que no se toco lo que funciona: el servidor solo monta el modulo nuevo).
 *   1. Lo puro (en Node): los veredictos, la busqueda del elemento en la comparacion, la zona alrededor de la chincheta, los
 *      cambios no solicitados, el Excel; la red de ambientes y puertas, las rutas (con camilla), la matriz, las relaciones, los
 *      cruces y las bandas; el acta; y las piezas puras del servidor.
 *   2. El SERVIDOR real con un Autodesk de mentira: las incidencias de un archivo con su version (filtro de Autodesk y, si no
 *      lo acepta, todas), sin las de otro archivo ni las suprimidas; 403 al visitante; el resultado guardado. La sala: abrir,
 *      entrar (eventos), seguir a quien presenta, 409 a quien no presenta, el visitante (solo si se admite, y sin lo dictado
 *      ni los acuerdos), dar la palabra, cerrar (410 al volver), el acta guardada en el disco y leida tras reiniciar. Flujos:
 *      la configuracion (la guarda el administrador; el visitante, 403).
 *   3. El VISOR REAL en un navegador (con la biblioteca de Autodesk de mentira):
 *      A. Verificar levantamiento: el componente en la barra izquierda; las incidencias de ARQ con su version; "Verificar
 *         todas" (carga cada version con "Comparar versiones" y compara); los veredictos; los graficos filtran y se ven en
 *         grande; "Cambios no solicitados"; el Excel; guardar en el servidor.
 *      B. Flujos hospitalarios: la red de un hospital de prueba (dos niveles, ascensor), la ruta Emergencia -> Centro
 *         quirurgico (y en camilla), la matriz, las relaciones propuestas, los flujos (residuos que cruzan la sala de espera)
 *         y la distancia a la salida (la puerta exterior, por el cielo abierto).
 *      C. La sala: Erick abre, Nora entra por el codigo; la camara de Erick llega a Nora; Nora se mueve y deja de seguir;
 *         puntero; un acuerdo con su captura llega a Nora; el acta (.doc); el visitante sin permiso no entra; cerrar.
 */
const fs = require('fs'), cp = require('child_process'), os = require('os'), path = require('path'), http = require('http');
const { VISOR_FALSO, threeMin, b64 } = require('./pruebas-datos/autodesk-de-mentira');
let fallos = 0;
const ok = (c, m) => { if (c) console.log('  OK  ' + m); else { console.log('FALLO ' + m); fallos++; } };
const leer = (f) => fs.readFileSync(f, 'utf8');
const espera = (ms) => new Promise(r => setTimeout(r, ms));
const srv = leer('server.js'), html = leer('public/index.html'), inn = leer('public/js/interfaz-nueva.js');
const vlS = leer('public/js/verifica-levantamiento.js'), flS = leer('public/js/flujos-hospitalarios.js'), saS = leer('public/js/sala-coordinacion.js'), supS = leer('supervision-servidor.js');
const VL = require('./public/js/verifica-levantamiento.js'), FLp = require('./public/js/flujos-hospitalarios.js'), SAp = require('./public/js/sala-coordinacion.js'), SUP = require('./supervision-servidor.js');

/* ------------------------------ los modelos de prueba ------------------------------ */
const UID = (n) => 'aaaaaaaa-bbbb-4ccc-8ddd-' + String(n).padStart(12, '0') + '-' + n.toString(16).padStart(8, '0');
const LARGO = { type: 3, units: 'autodesk.unit.unit:meters-1.0.1', precision: 2 };
const el = (n, nombre, cat, caja, props, extra) => Object.assign({ ext: UID(n), nombre: nombre + ' [' + n + ']', cat, fam: nombre.replace(/ \w+$/, ''), tip: nombre, nivel: 'Nivel 1', caja, props }, extra || {});
const ARQ = {};
ARQ.v1 = [
  el(1001, 'Muro A', 'Muros', [0, 0, 0, 5, 0.2, 3], [['Marca', 'M-01'], ['Editado por', 'Ana']]),
  el(1002, 'Muro B', 'Muros', [0, 5, 0, 5, 5.2, 3], [['Marca', 'M-02']]),
  el(1003, 'Puerta P1', 'Puertas', [1, 0, 0, 2, 0.2, 2.1], [['Marca', 'P-01'], ['Ancho', 0.9, 'Cotas', LARGO]]),
  el(1004, 'Ventana V1', 'Ventanas', [3, 0, 1, 4, 0.2, 2], [['Marca', 'V-01'], ['Editado por', 'Ana']]),
  el(1005, 'Columna C1', 'Pilares estructurales', [0, 0, 0, 0.3, 0.3, 3], [['Marca', 'C-01']]),
  el(1006, 'Columna C2', 'Pilares estructurales', [5, 0, 0, 5.3, 0.3, 3], [['Marca', 'C-02'], ['Interno', 'a', 'Datos', { hidden: true }]]),
  el(1007, 'Losa L1', 'Suelos', [0, 0, -0.2, 5, 5, 0], [['Marca', 'L-01']]),
  el(1008, 'Mueble M1', 'Mobiliario', [2, 2, 0, 3, 3, 1], [['Marca', 'MB-01']]),
  el(1009, 'Mueble M2', 'Mobiliario', [4, 4, 0, 4.5, 4.5, 1], [['Marca', 'MB-02']]),
];
const cambia = (L, n, f) => L.map(x => (x.ext === UID(n) ? f(JSON.parse(JSON.stringify(x))) : x));
ARQ.v2 = cambia(ARQ.v1, 1001, (x) => { x.props = x.props.map(p => (p[0] === 'Marca' ? ['Marca', 'M-01A'] : p)); return x; }).filter(x => x.ext !== UID(1009));
ARQ.v3 = [el(1010, 'Muro C', 'Muros', [0, 10, 0, 5, 10.2, 3], [['Marca', 'M-03']]), el(1011, 'Equipo E1', 'Equipo médico', [8, 8, 0, 8.5, 8.5, 1], [['Marca', 'E-01']])]
  .concat(ARQ.v2.filter(x => x.ext !== UID(1008)).map(x => {
    const y = JSON.parse(JSON.stringify(x)), n = parseInt(y.ext.split('-').pop(), 16);
    if (n === 1002) y.caja = [0.5, 5, 0, 5.5, 5.2, 3];
    if (n === 1003) { y.caja = [1, 0, 0, 2.1, 0.2, 2.1]; y.props = y.props.map(p => (p[0] === 'Ancho' ? ['Ancho', 1, 'Cotas', LARGO] : p)); }
    if (n === 1004) y.props = y.props.map(p => (p[0] === 'Editado por' ? ['Editado por', 'Luis'] : p));
    if (n === 1006) y.props = y.props.map(p => (p[0] === 'Interno' ? ['Interno', 'b', 'Datos', { hidden: true }] : p));
    return y;
  }));
const VID = (lin, v) => 'urn:adsk.wipprod:fs.file:vf.' + lin + '?version=' + v, LIN = (lin) => 'urn:adsk.wipprod:dm.lineage:' + lin;
const DBID_V1 = (n) => 3 + (n - 1001);   // (raiz 1, "Nivel 1" 2, y los elementos de la v1 en orden)
// las incidencias de ARQ (y una de otro archivo, una suprimida)
const PIN = (v, n, p, extra) => [{ type: 'TwoDVectorPushpin', urn: LIN('ARQV'), createdAtVersion: v, details: Object.assign({ viewable: { guid: 'g-3d', is3D: true, name: '{3D}' }, position: p || { x: 1, y: 1, z: 1 } }, n ? { objectId: DBID_V1(n), externalId: UID(n) } : {}, extra || {}) }];
const ISS = [
  { id: 'i1', displayId: 1, title: 'Ventana sin marco', status: 'pending', assignedTo: 'GH1', assignedToType: 'user', linkedDocuments: PIN(1, 1004) },
  { id: 'i2', displayId: 2, title: 'Puerta angosta', status: 'in_review', assignedTo: 'GH1', assignedToType: 'user', linkedDocuments: PIN(1, null, null, { externalId: UID(1003) }) },
  { id: 'i3', displayId: 3, title: 'Marca del muro A', status: 'open', assignedTo: 'GH2', assignedToType: 'user', linkedDocuments: PIN(1, null, null, { objectId: DBID_V1(1001) }) },
  { id: 'i4', displayId: 4, title: 'Columna C2', status: 'open', assignedTo: 'GH2', assignedToType: 'user', linkedDocuments: PIN(1, 1006) },
  { id: 'i5', displayId: 5, title: 'Quitar el mueble M1', status: 'completed', assignedTo: 'GH1', assignedToType: 'user', linkedDocuments: PIN(1, 1008) },
  { id: 'i6', displayId: 6, title: 'Columna C1', status: 'closed', assignedTo: 'GH2', assignedToType: 'user', linkedDocuments: PIN(1, 1005) },
  { id: 'i7', displayId: 7, title: 'Creada en la v3', status: 'pending', assignedTo: 'GH1', assignedToType: 'user', linkedDocuments: PIN(3, 1002) },
  { id: 'i8', displayId: 8, title: 'Junto al muro B (sin elemento)', status: 'pending', assignedTo: 'GH1', assignedToType: 'user', linkedDocuments: PIN(2, null, { x: 2.5, y: 5.1, z: 1.5 }) },
  { id: 'i9', displayId: 9, title: 'Borrador', status: 'draft', assignedTo: 'GH1', assignedToType: 'user', linkedDocuments: PIN(1, 1002) },
  { id: 'i10', displayId: 10, title: 'De otro archivo', status: 'pending', linkedDocuments: [{ type: 'TwoDVectorPushpin', urn: LIN('OTRO'), createdAtVersion: 1, details: { position: { x: 0, y: 0, z: 0 }, objectId: 3 } }] },
  { id: 'i11', displayId: 11, title: 'Suprimida', status: 'open', deleted: true, linkedDocuments: PIN(1, 1001) },
];
// el hospital de prueba (Flujos): un pasillo por nivel, ambientes con su UPSS (CGM_Subdepartamento), puertas, un ascensor y una cubierta
const HOSP = (() => {
  const L = []; let n = 5000;
  const amb = (nombre, upss, caja, nivel) => L.push({ ext: UID(++n), nombre: nombre + ' [' + n + ']', cat: 'Habitaciones', fam: 'Habitación', tip: 'Habitación', nivel, caja, props: [['Nombre', nombre, 'Identidad'], ['CGM_Subdepartamento', upss, 'Datos']] });
  const pue = (ancho, caja, nivel) => L.push({ ext: UID(++n), nombre: 'Puerta ' + ancho + ' [' + n + ']', cat: 'Puertas', fam: 'Puerta', tip: 'P ' + ancho, nivel, caja, props: [['Ancho', ancho, 'Cotas', LARGO]] });
  amb('Pasillo de circulacion', 'Circulacion', [0, 4, 0, 30, 6, 3], 'Nivel 1');
  amb('Sala de espera', 'Emergencia', [0, 6, 0, 10, 12, 3], 'Nivel 1');
  amb('Topico de urgencias', 'Emergencia', [10, 6, 0, 20, 12, 3], 'Nivel 1');
  amb('Cuarto de residuos', 'Servicios generales', [20, 6, 0, 30, 12, 3], 'Nivel 1');
  amb('Ascensor montacamillas', 'Circulacion', [28, 0, 0, 30, 4, 3], 'Nivel 1');
  amb('Almacen central de residuos', 'Servicios generales', [12, 0, 0, 18, 4, 3], 'Nivel 1');
  amb('Pasillo de circulacion N2', 'Circulacion', [0, 4, 4, 30, 6, 7], 'Nivel 2');
  amb('Sala de operaciones', 'Centro quirurgico', [0, 6, 4, 15, 12, 7], 'Nivel 2');
  amb('Ascensor montacamillas N2', 'Circulacion', [28, 0, 4, 30, 4, 7], 'Nivel 2');
  pue(0.9, [4, 5.9, 0, 5, 6.1, 2.1], 'Nivel 1');      // espera <-> pasillo
  pue(1.2, [14, 5.9, 0, 15.2, 6.1, 2.1], 'Nivel 1');  // topico <-> pasillo
  pue(0.9, [24, 5.9, 0, 25, 6.1, 2.1], 'Nivel 1');    // residuos <-> pasillo
  pue(1.2, [5, 5.9, 4, 6.2, 6.1, 6.1], 'Nivel 2');    // SOP <-> pasillo N2
  pue(1.0, [15, 3.9, 0, 16, 4.1, 2.1], 'Nivel 1');    // almacen central <-> pasillo
  pue(1.8, [-0.1, 4.5, 0, 0.1, 5.5, 2.1], 'Nivel 1');  // salida al exterior (oeste)
  pue(0.9, [2, 6.1, 0, 3, 6.3, 2.1], 'Nivel 1');      // (otra puerta de la espera, a la misma) -> no une nada nuevo
  L.push({ ext: UID(++n), nombre: 'Cubierta [' + n + ']', cat: 'Cubiertas', fam: 'Cubierta', tip: 'Losa', nivel: 'Nivel 2', caja: [0, 0, 8, 30, 12, 8.3], props: [] });
  L.push({ ext: UID(++n), nombre: 'Losa N2 [' + n + ']', cat: 'Suelos', fam: 'Losa', tip: 'Losa', nivel: 'Nivel 2', caja: [0, 0, 3.6, 30, 12, 3.9], props: [] });
  return L;
})();

(async () => {
  console.log('--- 0. Donde esta cada cosa ---');
  ok(/<script src="js\/verifica-levantamiento\.js\?v=548"><\/script>/.test(html) && /<script src="js\/flujos-hospitalarios\.js\?v=548"><\/script>/.test(html) && /<script src="js\/sala-coordinacion\.js\?v=548"><\/script>/.test(html) &&
     /<script src="js\/interfaz-nueva\.js\?v=548"><\/script>/.test(html) && html.indexOf('js/verifica-levantamiento.js') > html.indexOf('js/comparar-versiones.js'),
     'el visor carga los tres componentes nuevos (despues de "Comparar versiones") y la interfaz nueva con su token nuevo (481)');
  const pags = fs.readdirSync('public').filter(f => f.endsWith('.html')), viejos = pags.filter(f => /\?v=480\b/.test(fs.readFileSync(path.join('public', f), 'utf8')));
  ok(!viejos.length && /interfaz-nueva\.css\?v=548/.test(fs.readFileSync('public/js/interfaz-nueva.js', 'utf8')), 'token de cache 483 en todas las paginas, como en cada version (ninguna se queda en 480' + (viejos.length ? ': ' + viejos.join(', ') : '') + ')');
  ok(inn.includes("['Analisis desde modelos', 'Verificar levantamiento', 'in-levanta', 'izq'],") && inn.includes("['Analisis desde modelos', 'Flujos hospitalarios', 'in-flujos', 'izq'],") &&
     inn.includes("if (m === 'in-levanta') { if (typeof vlAlterna === 'function') vlAlterna(); return; }") && inn.includes("if (m === 'in-flujos') { if (typeof flAlterna === 'function') flAlterna(); return; }") &&
     /for \(const \[m, k\] of \[\['in-levanta', 'levanta'\], \['in-flujos', 'flujos'\](, \['in-gis', 'gis'\])?(, \['in-tierras', 'tierras'\])?\]\) \{/.test(inn) && !/in-levanta|in-flujos/.test(inn.slice(inn.indexOf('PERMITIDOS_VISITANTE = '), inn.indexOf('PERMITIDOS_VISITANTE = ') + 200)),
     'interfaz nueva: "Verificar levantamiento" y "Flujos hospitalarios" en "Analisis desde modelos" (aparecen una vez y encendidos); no para visitantes');
  ok(srv.includes("const SUPERVISION = require('./supervision-servidor').monta(app, { requireAuth, guardarJson, leerJson, DATA_DIR, ISSUES, idIssues, traeTodo, normaliza,") &&
     (srv.match(/supervision-servidor/g) || []).length === 2, 'server.js: SOLO monta supervision-servidor.js con sus piezas de siempre (nada mas cambia)');
  ok(vlS.includes('await X.compara();') && vlS.includes('X.cvCargaVersiones(false)') && vlS.includes("cargaVendorApp('vendor/xlsx.full.min.js'") && vlS.includes('hazFlotante(el)') && vlS.includes('puntoNativo(a)') && vlS.includes('marcoDocumento(modeloDeUrn(') &&
     !/\bmethod:\s*'(POST|PATCH|DELETE)'/.test(vlS.replace("method: 'PUT', headers: { 'Content-Type': 'application/json' },\n        body: JSON.stringify({ linaje: linajeDe(b)", '')),
     'Verificar levantamiento reutiliza "Comparar versiones" (compara, versiones), la conversion de chinchetas del panel de incidencias, SheetJS y hazFlotante; no crea ni cambia incidencias (solo guarda SU resultado)');
  ok(flS.includes('boxOf(mi, id)') && flS.includes("trisDeFragmento(mi, fid)") && flS.includes("viRayo({ x: p.x, y: p.y, z: p.z }, { x: 0, y: 0, z: 1 }, 40 * m, null, 'todo')") && flS.includes("props.byParam.get(CANON_PREFIX + 'Categoria')") && flS.includes('hazFlotante(el)'),
     'Flujos reutiliza los ambientes del visor, el indice (● Categoria), boxOf, la malla de los ambientes (trisDeFragmento) y el rayo del modo inmersivo');
  ok(saS.includes("typeof viCaptura === 'function'") && saS.includes("viAplica({ nombre: 'Sala '") && saS.includes("viAplicaEstado({ filtros: datos })") && saS.includes("fetch('/api/voz'") && saS.includes("abrirInc(true)") && saS.includes("bajaTexto(nombre, html, 'application/msword;charset=utf-8')") &&
     saS.includes("new EventSource('/api/sala/' + cod + '/eventos')"),
     'La sala reutiliza las Vistas guardadas (viCaptura / viAplica / viAplicaEstado), el dictado del visor (/api/voz), el panel de incidencias y bajaTexto; eventos con EventSource');

  console.log('--- 1. Lo puro ---');
  ok(VL.vlGrupo('pending') === 'respondida' && VL.vlGrupo('in_review') === 'respondida' && VL.vlGrupo('completed') === 'respondida' && VL.vlGrupo('open') === 'abierta' && VL.vlGrupo('not_approved') === 'abierta' &&
     VL.vlGrupo('closed') === 'cerrada' && VL.vlGrupo('draft') === 'borrador' && VL.vlGrupo('raro') === 'otro', 'el grupo de cada estado de Forma (quien tiene la pelota)');
  ok(VL.vlVeredicto('respondida', false) === 'resp-sin' && VL.vlVeredicto('respondida', true) === 'resp-con' && VL.vlVeredicto('abierta', true) === 'abierta-con' && VL.vlVeredicto('abierta', false) === 'abierta-sin' &&
     VL.vlVeredicto('cerrada', false) === 'cerrada-sin' && VL.vlVeredicto('cerrada', true) === 'cerrada-con' && VL.vlVeredicto('respondida', null) === 'no-verif' && VL.vlVeredicto('respondida', null, true) === 'resp-sinver' &&
     VL.vlVeredicto('borrador', true) === 'borrador', 'los veredictos (respondida sin cambio = alerta; respondida sin version nueva = alerta)');
  const resV = { porV: new Map([[10, { e: 'igual', nom: 'Muro [10]' }], [20, { e: 'modificado', nom: 'Puerta [20]', c: [{ p: 'Ancho', antes: '0,9', ahora: '1' }] }]]), elemDeV: new Map([[11, 10]]) };
  ok(VL.vlEnComparacion({ dbId: 11 }, resV, null, null).x.nom === 'Muro [10]' && VL.vlEnComparacion({ dbId: 12 }, resV, null, (id) => (id === 12 ? 20 : 0)).x.nom === 'Puerta [20]' &&
     VL.vlEnComparacion({ dbId: 99, ext: 'u1' }, resV, new Map([['u1', { e: 'eliminado', nom: 'X' }]]), null).via === 'su identificador' && VL.vlEnComparacion({ dbId: 99 }, resV, new Map(), null) === null,
     'el elemento en la comparacion: por su objectId (el dueno de la pieza o subiendo por sus padres) o por su identificador');
  const z = VL.vlZona({ x: 0, y: 0, z: 0 }, [{ e: 'igual', caja: [-1, -1, -1, 1, 1, 1] }, { e: 'nuevo', caja: [0.5, 0.5, 0, 2, 2, 1] }, { e: 'modificado', caja: [5, 5, 5, 6, 6, 6] }], 1);
  ok(z.n === 2 && z.cambiados.length === 1, 'la zona alrededor de una chincheta: lo que hay dentro y lo que cambio');
  const c1 = VL.vlClasifica({ estado: 'pending', verCreada: 1 }, VL.vlEnComparacion({ dbId: 11 }, resV), null, 1), c2 = VL.vlClasifica({ estado: 'in_review', verCreada: 1 }, VL.vlEnComparacion({ dbId: 20 }, resV), null, 1);
  const c3 = VL.vlClasifica({ estado: 'pending', verCreada: 2 }, null, z, 1), c4 = VL.vlClasifica({ estado: 'pending', verCreada: 2 }, null, { n: 0, cambiados: [] }, 1);
  ok(c1.veredicto === 'resp-sin' && c1.cambio === false && c2.veredicto === 'resp-con' && /Ancho/.test(c2.detalle) && c3.veredicto === 'resp-con' && c3.zona && /alrededor de su chincheta/.test(c3.detalle) && c4.veredicto === 'no-verif',
     'la clasificacion: por su elemento, por lo que cambio alrededor de la chincheta, o "no se pudo verificar"');
  const ns = VL.vlNoSolicitados([{ e: 'modificado', ext: 'a', caja: [0, 0, 0, 1, 1, 1] }, { e: 'nuevo', caja: [10, 10, 10, 11, 11, 11] }, { e: 'eliminado', caja: [50, 50, 50, 51, 51, 51] }, { e: 'igual' }],
    { exts: new Set(['a']), puntos: [{ x: 10.5, y: 10.5, z: 10.5 }] }, 0.5);
  ok(ns.length === 3 && ns[0].sol && ns[1].sol && !ns[2].sol && /chincheta/.test(ns[1].motivo), 'los cambios no solicitados: ni el elemento de una incidencia ni junto a su chincheta');
  const PV = VL.vlPorVersion([{ verCreada: 3, estado: 'open' }, { verCreada: 1, estado: 'pending' }, { verCreada: 1, estado: 'closed' }, { verCreada: 0, estado: 'open' }, { verCreada: 4, estado: 'open' }], 3);
  ok(PV.map(o => o.v + ':' + o.estado).join(',') === '4:posterior,3:abierta,1:comparable,0:sin-version' && PV.find(o => o.v === 1).porGrupo.respondida === 1, 'las versiones de creacion: comparables, la abierta, posteriores y sin version');
  const PVf = VL.vlPorVersion([{ verCreada: 1, estado: 'closed', estadoForma: 'Cerrado' }, { verCreada: 1, estado: 'in_review', estadoForma: 'En revisión' }, { verCreada: 1, estado: 'pending', estadoForma: 'Pendiente' }, { verCreada: 2, estado: 'open', estadoForma: 'Abierto' }, { verCreada: 2, estado: 'rara', estadoForma: 'Rara' }], 3);
  ok(PVf.estados.join('|') === 'Abierto|Pendiente|En revisión|Cerrado|Rara' && PVf.find(o => o.v === 1).porForma['En revisión'] === 1 && PVf.find(o => o.v === 2).porForma.Abierto === 1,
     'la tabla de versiones cuenta por el estado CON SU NOMBRE DE FORMA, en el orden de Forma (los desconocidos al final)');
  const FIL = [{ num: 1, titulo: 'a', estadoForma: 'Pendiente', asignado: 'GH1', verCreada: 1, verAbierta: 3, veredicto: 'resp-sin' }, { num: 2, titulo: 'b', estadoForma: 'Abierto', asignado: 'GH2', verCreada: 1, verAbierta: 3, veredicto: 'abierta-con' }];
  const R = VL.vlResumen(FIL), H = VL.vlHojas(FIL, { modelo: 'ARQ.rvt', vAbierta: 3 }, ns.map(y => Object.assign(y, { x: Object.assign({ nom: 'X', cat: 'Muros' }, y.x) })));
  ok(R.alertas === 1 && R.porAsig[0].a === 'GH1' && VL.vlFiltra(FIL, { v: 'resp-sin' }).length === 1 && VL.vlFiltra(FIL, { a: 'GH2' }).length === 1 && VL.vlFiltra(FIL, { q: 'pendiente' }).length === 1 &&
     H.incidencias.length === 3 && H.incidencias[1][6] === 'Respondida sin cambio en el modelo' && H.nosol.length === 4 && H.resumen.some(f => f[0] === 'Versión abierta' && f[1] === 'v3'),
     'el resumen (alertas, por asignado), los filtros y el Excel (Resumen, Incidencias, Cambios no solicitados)');
  // Flujos
  const reg = {}; for (const k in FLp.CLASES_DEF) reg[k] = FLp.flRegla(FLp.CLASES_DEF[k]);
  const A = (nombre, x1, y1, x2, y2, z1) => ({ nombre, caja: { x1, y1, z1, x2, y2, z2: z1 + 3 }, clases: FLp.flClases(nombre, reg) });
  const amb = [A('Pasillo de circulacion', 0, 4, 30, 6, 0), A('Sala de espera', 0, 6, 10, 12, 0), A('Topico emergencia', 10, 6, 20, 12, 0), A('Cuarto de residuos', 20, 6, 30, 12, 0), A('Ascensor montacamillas', 28, 0, 30, 4, 0),
    A('Pasillo de circulacion N2', 0, 4, 30, 6, 4), A('Sala de operaciones', 0, 6, 15, 12, 4), A('Ascensor montacamillas N2', 28, 0, 30, 4, 4), A('Almacen central de residuos', 20, 0, 26, 4, 0)];
  const D = (x1, y1, x2, y2, z1, ancho) => ({ caja: { x1, y1, z1, x2, y2, z2: z1 + 2.1 }, ancho });
  const pue = [D(4, 5.9, 5, 6.1, 0, 0.9), D(14, 5.9, 15.2, 6.1, 0, 1.2), D(24, 5.9, 25, 6.1, 0, 0.9), D(5, 5.9, 6.2, 6.1, 4, 1.2), D(22, 3.9, 23, 4.1, 0, 1.0), D(-0.1, 4.5, 0.1, 5.5, 0, 1.8)];
  const enAmb = (p) => { let m = -1, v = Infinity; amb.forEach((a, i) => { const c = a.caja; if (p.x >= c.x1 && p.x <= c.x2 && p.y >= c.y1 && p.y <= c.y2 && p.z >= c.z1 && p.z <= c.z2) { const vv = (c.x2 - c.x1) * (c.y2 - c.y1); if (vv < v) { v = vv; m = i; } } }); return m; };
  ok(amb[1].clases.indexOf('publico') >= 0 && amb[3].clases.indexOf('sucio') >= 0 && amb[8].clases.indexOf('residuosCentral') >= 0 && amb[4].clases.indexOf('ascensor') >= 0 && amb[0].clases.indexOf('circulacion') >= 0 &&
     FLp.flUpssPorNombre('Tópico de Emergencia') === 'Emergencia' && FLp.flUpssPorNombre('Sala de operaciones 2') === 'Centro quirúrgico' && FLp.flUpssPorNombre('Depósito') === '',
     'las clases de ambiente por su nombre (editables) y la UPSS por el nombre cuando no hay CGM_Subdepartamento');
  const red = FLp.flRed(amb, pue, enAmb, 1, {});
  red.centros = amb.map(a => ({ x: (a.caja.x1 + a.caja.x2) / 2, y: (a.caja.y1 + a.caja.y2) / 2, z: a.caja.z1 + 1 }));
  ok(red.vert === 1 && JSON.stringify(red.lados.slice(0, 6)) === '[[0,1],[0,2],[0,3],[5,6],[8,0],[-1,0]]' && red.nodos.filter(n => n.tipo === 'vano').length === 2,
     'la red: cada puerta con el ambiente de cada lado (la exterior, con uno solo), el ascensor sin puerta unido al pasillo que toca y los ascensores de dos niveles unidos');
  const r1 = FLp.flRuta(red, [2], [6], red.centros);
  ok(r1 && r1.ambientes.join(',') === '2,0,5,6' && r1.vertical.ascensor === 1 && r1.d > 40 && r1.d < 70, 'la ruta Topico -> Sala de operaciones: por el pasillo, en ascensor, por el pasillo del nivel 2 (' + (r1 && r1.d.toFixed(1)) + ' m)');
  const bq = (i) => { const n = red.nodos[i]; return n.tipo === 'puerta' && n.ancho > 0 && n.ancho < 1.1; };
  ok(FLp.flRuta(red, [1], [6], red.centros, bq) === null && FLp.flRuta(red, [2], [6], red.centros, bq, (e) => e.tipo === 'escalera') !== null, 'en camilla: la sala de espera (puerta de 0,90 m) no tiene camino; el topico (1,20 m) si');
  const M = FLp.flMatriz(red, [['A', [1]], ['B', [2]], ['C', [6]]], red.centros);
  ok(M.length === 3 && M[0][1] > 0 && Math.abs(M[0][1] - M[1][0]) < 1e-9 && M[1][2] < M[0][2], 'la matriz de distancias entre grupos (simetrica)');
  const ev1 = FLp.flEvaluaRelacion({ a: 'X', b: 'Y', tipo: 'directa', maxM: 10 }, r1, r1.d, (i) => ['', '', 'X', '', '', '', 'Y', '', ''][i], (i) => amb[i].clases.indexOf('circulacion') >= 0);
  const r3 = FLp.flRuta(red, [3], [8], red.centros);
  ok(!ev1.cumple && /más que el máximo/.test(ev1.motivo) && r3 && r3.ambientes.join(',') === '3,0,8' && FLp.flCruces(r3, (i) => amb[i].clases, ['publico']).length === 0 &&
     FLp.flCruces({ ambientes: [3, 1, 0, 8] }, (i) => amb[i].clases, ['publico']).length === 1, 'una relacion que se pasa del maximo; los residuos al almacen central por el pasillo (sin cruces); un camino por la sala de espera, si');
  ok(FLp.flBanda(20, 45) === 0 && FLp.flBanda(40, 45) === 1 && FLp.flBanda(50, 45) === 2 && FLp.flBanda(Infinity, 45) === 3 && FLp.flBanda(70, 0) === 2 && JSON.stringify(FLp.flSondas({ x1: 4, x2: 5, y1: 5.9, y2: 6.1, z1: 0 }, 1, 0.6).map(p => Math.round(p.y * 10) / 10)) === '[5.3,6.7]',
     'las bandas de distancia a la salida y los puntos a cada lado de una puerta');
  // la sala (lo puro)
  const sala = { codigo: 'ABC234', proyecto: 'b.p1', proyectoNombre: 'Hospital de prueba', creada: Date.parse('2026-10-21T14:00:00Z'), cerrada: Date.parse('2026-10-21T15:00:00Z'), anfitrion: { id: 'erick', nombre: 'Erick' },
    asistencia: [{ id: 'erick', nombre: 'Erick', rol: 'administrador', entradas: [[Date.parse('2026-10-21T14:00:00Z'), Date.parse('2026-10-21T15:00:00Z')]] }, { id: 'nora', nombre: 'Nora <b>', rol: 'miembro', entradas: [[Date.parse('2026-10-21T14:05:00Z'), 0]] }],
    acuerdos: [{ id: 'a1', t: Date.parse('2026-10-21T14:20:00Z'), por: 'Erick', texto: 'Subir la bandeja 20 cm', responsable: 'GHEMET', plazo: '2026-10-30', captura: 'data:image/jpeg;base64,AAAA', elemento: { nombre: 'Bandeja [9]', modelo: 'IIEE.rvt' }, incidencia: '#77' }],
    texto: [{ t: Date.parse('2026-10-21T14:10:00Z'), quien: 'Nora', txt: 'la bandeja choca con la viga' }], resumen: { texto: 'TEMAS: bandeja', t: Date.parse('2026-10-21T14:58:00Z') } };
  const acta = SAp.saActaHtml(sala, Date.parse('2026-10-21T15:00:00Z'));
  ok(/Acta de reunión de coordinación BIM/.test(acta) && /Hospital de prueba/.test(acta) && /Subir la bandeja 20 cm/.test(acta) && /30\/10\/2026/.test(acta) && /<img src="data:image\/jpeg;base64,AAAA"/.test(acta) && /Incidencia en Forma: #77/.test(acta) &&
     /Nora &lt;b&gt;/.test(acta) && /la bandeja choca con la viga/.test(acta) && /TEMAS: bandeja/.test(acta) && /revísalo antes de firmar/.test(acta), 'el acta: datos, asistentes (escapados), acuerdos con su captura, responsable, plazo e incidencia, el resumen y lo dictado');
  ok(SAp.saMinutos([[0, 30 * 60000], [100 * 60000, 0]], 130 * 60000) === 60 && SAp.saFirmaFiltros([{ param: 'A', valores: ['2', '1'] }]) === SAp.saFirmaFiltros([{ param: 'A', valores: ['1', '2'] }]), 'los minutos de cada asistente y la firma de los filtros');
  // el servidor (lo puro)
  ok(SUP.levGuid(LIN('ARQVXXXXXXXXXXXXXXXXXXXXX')) === SUP.levGuid(b64(VID('ARQVXXXXXXXXXXXXXXXXXXXXX', 3))) && SUP.levVersionDe({ linkedDocuments: [{ createdAtVersion: 4 }] }, null) === 4 && SUP.levVersionDe({}, { version: 2 }) === 2 &&
     SUP.levEsDelArchivo({ linkedDocuments: [{ urn: LIN('ARQVXXXXXXXXXXXXXXXXXXXXX') }] }, null, SUP.levGuid(LIN('ARQVXXXXXXXXXXXXXXXXXXXXX'))) && !SUP.levEsDelArchivo({ linkedDocuments: [{ urn: LIN('OTROXXXXXXXXXXXXXXXXXXXXX') }] }, null, SUP.levGuid(LIN('ARQVXXXXXXXXXXXXXXXXXXXXX'))),
     'el servidor: el archivo de cada incidencia (por cualquiera de sus urn) y su version');
  ok(SUP.SALA_RX.test(SUP.salaCodigo()) && !SUP.SALA_RX.test('ABC10O') && SUP.salaPublica({ codigo: 'X', asistencia: {}, texto: [1], acuerdos: [2] }, true).texto === undefined && SUP.salaPublica({ codigo: 'X', asistencia: {}, texto: [1], acuerdos: [2] }, false).acuerdos.length === 1 &&
     SUP.salaAcuerdo({ texto: ' a ', plazo: '30/10', captura: 'javascript:1', elemento: { nombre: 'x', malo: 1 } }, { id: 'e', nombre: 'E' }, 5).plazo === '' && SUP.salaAcuerdo({ captura: 'javascript:1' }, { id: 'e', nombre: 'E' }, 5).captura === '' &&
     SUP.flujosLimpia({ relaciones: [{ a: 'A', b: 'B', tipo: 'rara', maxM: -3 }, { a: '', b: 'C' }], maxSalidaM: 45 }).relaciones.length === 1 && SUP.flujosLimpia({ relaciones: [{ a: 'A', b: 'B', tipo: 'rara' }] }).relaciones[0].tipo === 'cercana',
     'el servidor: el codigo de sala (sin O/0/I/1), lo que ve el visitante, un acuerdo limpio (plazo y captura validos) y la configuracion de flujos limpia');
  const sPub = { codigo: 'X', sal: 'abc', anfitrion: { id: 'erick@anin.gob.pe', nombre: 'Erick' }, presentador: 'erick@anin.gob.pe', asistencia: { 'erick@anin.gob.pe': { nombre: 'Erick', entradas: [] } }, manos: [{ id: 'erick@anin.gob.pe', nombre: 'Erick' }] };
  const pv = SUP.salaPublica(sPub, true), pm = SUP.salaPublica(sPub, false);
  ok(!/@/.test(JSON.stringify(pv)) && pv.presentador === pv.asistencia[0].id && pv.presentador === SUP.salaOculta('erick@anin.gob.pe', 'abc') && pm.presentador === 'erick@anin.gob.pe' && SUP.salaOculta('erick@anin.gob.pe', 'otra') !== pv.presentador &&
     SUP.salaPunto({ x: 1, y: '2', z: 3 }).y === 2 && SUP.salaPunto({ x: 'a', y: 0, z: 0 }) === null && SUP.flujosLimpia({ salidasExtra: ['p1', 'p1', ''], salidasExcluidas: ['p2'] }).salidasExtra.join() === 'p1',
     'el visitante no ve ningun correo (cada persona, con una huella de la sala); el puntero solo con x, y, z numericos; las salidas marcadas a mano se limpian');

  console.log('--- 2. El servidor real ---');
  const pedidosAps = [];
  const VERS = (lin, nombre, n) => { const out = []; for (let v = n; v >= 1; v--) out.push({ type: 'versions', id: VID(lin, v), attributes: { versionNumber: v, displayName: nombre, createTime: '2026-' + String(6 + v).padStart(2, '0') + '-1' + v + 'T15:00:00.000Z', createUserName: 'Ana Ruiz', storageSize: 1048576 * (10 + v) }, relationships: { derivatives: { data: { type: 'derivatives', id: b64(VID(lin, v)) } } } }); return out; };
  let filtroMalo = false;
  const aps = http.createServer((req, res2) => {
    req.resume(); req.on('end', () => {
      const [ruta, q] = req.url.split('?'), u = decodeURIComponent(ruta), qs = new URLSearchParams(q || '');
      pedidosAps.push({ u, q: q || '', aut: req.headers.authorization || '' });
      const j = (x, c) => { res2.writeHead(c || 200, { 'Content-Type': 'application/json' }); res2.end(JSON.stringify(x)); };
      if (u === '/project/v1/hubs') return j({ data: [{ type: 'hubs', id: 'b.h1', attributes: { name: 'GHEMET' } }], links: {} });
      if (u === '/project/v1/hubs/b.h1/projects') return j({ data: [{ type: 'projects', id: 'b.p1', attributes: { name: '100017-E.S. SECHURA' } }], links: {} });
      if (u === '/data/v1/projects/b.p1/items/' + LIN('ARQV') + '/versions') return j({ data: VERS('ARQV', 'ARQ-100010.rvt', 3), links: {} });
      if (u === '/construction/issues/v1/projects/p1/issues') {
        const f = qs.get('filter[linkedDocumentUrn]');
        if (f && filtroMalo) return j({ errors: [{ detail: 'filtro no soportado' }] }, 400);
        let L = ISS.slice(); if (f) L = L.filter(i => (i.linkedDocuments || []).some(d => d.urn === f));
        const off = +qs.get('offset') || 0, lim = +qs.get('limit') || 100;
        return j({ results: L.slice(off, off + lim), pagination: { totalResults: L.length, offset: off, limit: lim } });
      }
      j({ errors: [{ detail: 'no existe en el APS de mentira' }] }, 404);
    });
  });
  await new Promise(r0 => aps.listen(0, '127.0.0.1', r0));
  const datos = fs.mkdtempSync(path.join(os.tmpdir(), 'v414-')), puerto = 43300 + Math.floor(Math.random() * 90), B = 'http://127.0.0.1:' + puerto;
  const env = Object.assign({}, process.env, { PORT: String(puerto), DATOS_DIR: datos, HORA_CIERRE: '24', HORA_APERTURA: '0', ADMIN_USER: 'admin', ADMIN_PASS: 'clave-de-prueba', PRUEBA_SESION: '1',
    APS_API_BASE: 'http://127.0.0.1:' + aps.address().port, VISITANTE_USUARIO: 'visita.prueba', VISITANTE_CLAVE: 'ClaveVisita123', LMV_VERSION: '7.99' });
  delete env.GH_TOKEN; delete env.GH_REPO; delete env.DATOS_CLAVE; delete env.VISOR_ACCESO; delete env.GEMINI_API_KEY; delete env.GROQ_API_KEY; delete env.ANTHROPIC_API_KEY;
  const envoltorio = path.join(process.cwd(), '_srv-prueba-v414.js');
  fs.writeFileSync(envoltorio, srv.replace("const API_BASE = 'https://developer.api.autodesk.com';", "const API_BASE = process.env.APS_API_BASE || 'https://developer.api.autodesk.com';"));
  let pr2 = null, log = '';
  const arranca = async () => {
    pr2 = cp.spawn(process.execPath, [envoltorio], { env, cwd: process.cwd() }); pr2.stdout.on('data', t => { log += t; }); pr2.stderr.on('data', t => { log += t; });
    let listo = false; for (let i = 0; i < 80 && !listo; i++) { await espera(400); listo = (await pide('x', 'GET', '/acceso')).s === 200; }
    return listo;
  };
  const jar = {};
  const galleta = (quien) => Object.entries(jar[quien] || {}).map(([k, v]) => k + '=' + v).join('; ');
  const guardaGalletas = (quien, x) => { for (const v of x.headers['set-cookie'] || []) { const par = v.split(';')[0], i = par.indexOf('='); const o = jar[quien] = jar[quien] || {}; if (/expires=Thu, 01 Jan 1970/i.test(v) || par.slice(i + 1) === '') delete o[par.slice(0, i)]; else o[par.slice(0, i)] = par.slice(i + 1); } };
  function pide(quien, m, rt, cuerpo) {
    return new Promise((resv) => {
      const q = http.request({ host: '127.0.0.1', port: puerto, path: rt, method: m, timeout: 15000, headers: Object.assign({ Accept: 'application/json' }, jar[quien] ? { Cookie: galleta(quien) } : {}, cuerpo != null ? { 'Content-Type': 'application/json' } : {}) }, (x) => {
        let b = ''; x.on('data', t => { b += t; }); x.on('end', () => { guardaGalletas(quien, x); let j = null; try { j = JSON.parse(b); } catch (e) {} resv({ s: x.statusCode, h: x.headers, b, j }); });
      });
      q.on('error', () => resv({ s: 0, h: {}, b: '' })); q.on('timeout', () => { q.destroy(); resv({ s: 0, h: {}, b: '' }); });
      if (cuerpo != null) q.write(JSON.stringify(cuerpo)); q.end();
    });
  }
  /** Escucha los eventos de una sala (EventSource a mano): { eventos: [[tipo, datos]], cierra(), estado } */
  function escucha(quien, cod) {
    const o = { eventos: [], estado: 0, fin: false };
    const q = http.request({ host: '127.0.0.1', port: puerto, path: '/api/sala/' + cod + '/eventos', method: 'GET', headers: { Accept: 'text/event-stream', Cookie: galleta(quien) } }, (x) => {
      o.estado = x.statusCode; o.cab = x.headers; let buf = '';
      x.setEncoding('utf8');
      x.on('data', (t) => { buf += t; let i; while ((i = buf.indexOf('\n\n')) >= 0) { const bloque = buf.slice(0, i); buf = buf.slice(i + 2); let tipo = 'message', dato = ''; for (const l of bloque.split('\n')) { if (l.startsWith('event: ')) tipo = l.slice(7); else if (l.startsWith('data: ')) dato += l.slice(6); } if (dato) { let d = null; try { d = JSON.parse(dato); } catch (e) {} o.eventos.push([tipo, d]); } } });
      x.on('end', () => { o.fin = true; });
    });
    q.on('error', () => { o.fin = true; }); q.end();
    o.cierra = () => { try { q.destroy(); } catch (e) {} };
    o.de = (t) => o.eventos.filter(e => e[0] === t);
    return o;
  }
  const hasta = async (fn, ms) => { const t0 = Date.now(); while (Date.now() - t0 < (ms || 5000)) { if (fn()) return true; await espera(60); } return false; };
  let listo = await arranca();
  ok(listo, 'el servidor arranca (con supervision-servidor.js montado)'); if (!listo) console.log(log.slice(-1500));
  if (listo) {
    await pide('adm', 'POST', '/api/acceso/admin', { usuario: 'admin', clave: 'clave-de-prueba' });
    await pide('adm', 'POST', '/api/__prueba/sesion-autodesk', { token: 'tk-a', nombre: 'Erick' });
    await pide('vis', 'POST', '/api/acceso/entrar', { codigo: 'visita.prueba', clave: 'ClaveVisita123', tipo: 'visitante' });
    await pide('vis', 'POST', '/api/__prueba/sesion-autodesk', { token: 'tk-v', nombre: 'Visitante' });
    await pide('adm', 'POST', '/api/acceso/invitar', { correo: 'nora@anin.gob.pe', nombre: 'Nora', clave: 'Clave-Nora-1' });
    await pide('mie', 'POST', '/api/acceso/entrar', { codigo: 'nora@anin.gob.pe', clave: 'Clave-Nora-1' });
    await pide('mie', 'POST', '/api/__prueba/sesion-autodesk', { token: 'tk-m', nombre: 'Nora' });
    await pide('adm', 'POST', '/api/acceso/invitar', { correo: 'dora@anin.gob.pe', nombre: 'Dora', clave: 'Clave-Dora-1' });   // (3.B: su ultimo federado es el suyo)
    // --- Verificar levantamiento ---
    const qi = (lin, extra) => '/api/levantamiento/b.p1/incidencias?linaje=' + encodeURIComponent(LIN(lin)) + (extra || '');
    const a = await pide('adm', 'GET', qi('ARQV')), L = (a.j && a.j.lista) || [];
    ok(a.s === 200 && a.j.via === 'filtro' && L.map(i => i.num).sort((x, y) => x - y).join(',') === '1,2,3,4,5,6,7,8,9' && pedidosAps.some(p => p.u === '/construction/issues/v1/projects/p1/issues' && /filter%5BlinkedDocumentUrn%5D=|filter\[linkedDocumentUrn\]=/.test(p.q) && p.aut === 'Bearer tk-a'),
       'las incidencias de ARQ (con el filtro de Autodesk y la sesion de quien pregunta): sin la de otro archivo ni la suprimida');
    const i1 = L.find(i => i.num === 1), i7 = L.find(i => i.num === 7), i8 = L.find(i => i.num === 8);
    ok(i1 && i1.verCreada === 1 && i1.estadoForma === 'Pendiente' && i1.ancla && i1.ancla.dbId === DBID_V1(1004) && i1.ancla.ext === UID(1004) && i7.verCreada === 3 && i8.verCreada === 2 && !i8.ancla.ext && L.find(i => i.num === 9).estadoForma === 'Borrador',
       'cada una con la version en que se creo, su estado como lo nombra Forma y su chincheta (elemento y punto)');
    filtroMalo = true;
    const a2 = await pide('adm', 'GET', qi('ARQV'));
    filtroMalo = false;
    const a3 = await pide('adm', 'GET', qi('ARQV', '&todas=1'));
    ok(a2.s === 200 && a2.j.via === 'todas' && a2.j.lista.length === 9 && a3.j.via === 'todas' && a3.j.lista.length === 9, 'si Autodesk no acepta el filtro (o se piden todas), se leen todas y se filtran en el servidor: las mismas 9');
    const vq = await pide('vis', 'GET', qi('ARQV')), mq = await pide('mie', 'GET', qi('ARQV')), malq = await pide('adm', 'GET', '/api/levantamiento/b.p1/incidencias?linaje=nada');
    ok(vq.s === 403 && /visitantes/.test(vq.j.mensaje) && mq.s === 200 && malq.s === 400, 'el visitante: 403; un miembro: si; sin archivo de Forma: 400');
    const g = await pide('mie', 'PUT', '/api/levantamiento/b.p1/resultado', { linaje: LIN('ARQV'), modelo: 'ARQ-100010.rvt', version: 3, filas: [{ id: 'i1', num: 1, veredicto: 'resp-sin', detalle: 'x'.repeat(900), malo: 1 }] });
    const gl = await pide('adm', 'GET', '/api/levantamiento/b.p1/resultado?linaje=' + encodeURIComponent(LIN('ARQV'))), gv = await pide('vis', 'GET', '/api/levantamiento/b.p1/resultado?linaje=' + encodeURIComponent(LIN('ARQV')));
    ok(g.s === 200 && gl.j.resultado && gl.j.resultado.filas[0].veredicto === 'resp-sin' && gl.j.resultado.filas[0].detalle.length === 600 && gl.j.resultado.filas[0].malo === undefined && gl.j.resultado.por === 'Nora' && gv.s === 403 &&
       fs.existsSync(path.join(datos, 'data', 'levantamiento', 'p1.json')), 'el resultado se guarda (recortado, sin campos de mas) y lo lee otro miembro; el visitante no');
    // --- La sala ---
    const sv = await pide('vis', 'POST', '/api/sala', { proyecto: 'b.p1' }), sn = await pide('adm', 'POST', '/api/sala', {});
    const s1 = await pide('adm', 'POST', '/api/sala', { proyecto: 'b.p1', proyectoNombre: 'Sechura', visitantes: false }), cod = s1.j && s1.j.codigo;
    ok(sv.s === 403 && sn.s === 400 && s1.s === 200 && SUP.SALA_RX.test(cod || ''), 'abrir una sala: el visitante no; sin proyecto no; Erick si (codigo ' + cod + ')');
    const eA = escucha('adm', cod); await hasta(() => eA.de('hola').length);
    const eM = escucha('mie', cod); await hasta(() => eM.de('hola').length && eA.de('asistencia').length >= 2);
    const eV = escucha('vis', cod); await hasta(() => eV.estado);
    const holaA = eA.de('hola')[0] && eA.de('hola')[0][1], holaM = eM.de('hola')[0] && eM.de('hola')[0][1];
    ok(eA.estado === 200 && /text\/event-stream/.test(eA.cab['content-type'] || '') && /no-transform/.test(eA.cab['cache-control'] || '') && holaA && holaA.sala.presentador === holaA.yo.id && holaM && holaM.sala.codigo === cod && eV.estado === 403,
       'entrar: eventos sin compresion (no-transform); quien abre presenta; Nora entra; el visitante, 403 (la sala no admite visitantes)');
    const asis = (eA.de('asistencia').slice(-1)[0] || [])[1] || [];
    ok(asis.length === 2 && asis.every(x => x.dentro) && asis.some(x => x.nombre === 'Nora' && x.rol === 'miembro') && asis.some(x => x.rol === 'administrador'), 'la asistencia: los dos dentro, con su rol');
    const cam = { viewport: { eye: [1, 2, 3], target: [0, 0, 0] } };
    const e1 = await pide('adm', 'POST', '/api/sala/' + cod + '/emite', { tipo: 'camara', datos: cam, cliente: holaA.cliente });
    await hasta(() => eM.de('camara').length);
    const e2 = await pide('mie', 'POST', '/api/sala/' + cod + '/emite', { tipo: 'camara', datos: { viewport: { eye: [9, 9, 9] } }, cliente: holaM.cliente });
    await espera(200);
    ok(e1.s === 200 && eM.de('camara').length === 1 && JSON.stringify(eM.de('camara')[0][1].datos) === JSON.stringify(cam) && eA.de('camara').length === 0 && e2.s === 409 && /Presenta/.test(e2.j.mensaje),
       'la camara de quien presenta le llega a Nora (y no vuelve a su propia pestana); Nora no presenta: 409');
    await pide('mie', 'POST', '/api/sala/' + cod + '/emite', { tipo: 'puntero', datos: { punto: { x: 1, y: 2, z: 3 } } });
    await pide('mie', 'POST', '/api/sala/' + cod + '/emite', { tipo: 'mano', datos: { arriba: true } });
    const pMal = await pide('mie', 'POST', '/api/sala/' + cod + '/emite', { tipo: 'puntero', datos: { punto: { x: 'hola', y: 0, z: 0 }, extra: 'x'.repeat(50) } });
    await hasta(() => eA.de('puntero').length && eA.de('manos').length);
    ok(eA.de('puntero')[0][1].nombre === 'Nora' && eA.de('puntero')[0][1].punto.y === 2 && eA.de('manos').slice(-1)[0][1].some(m => m.nombre === 'Nora') && pMal.s === 400 && eA.de('puntero').length === 1,
       'cualquiera senala (con su nombre) y pide la palabra; un puntero sin x, y, z numericos: 400 (no se reenvia)');
    const t1 = await pide('mie', 'POST', '/api/sala/' + cod + '/texto', { txt: '  la bandeja   choca con la viga ' });
    const ac = await pide('adm', 'POST', '/api/sala/' + cod + '/acuerdo', { texto: 'Subir la bandeja 20 cm', responsable: 'GHEMET', plazo: '2026-10-30', captura: 'data:image/jpeg;base64,AAAA', vista: { estado: cam } });
    const acMal = await pide('adm', 'POST', '/api/sala/' + cod + '/acuerdo', { texto: '  ' });
    await hasta(() => eM.de('texto').length && eM.de('acuerdo').length);
    ok(t1.s === 200 && eM.de('texto')[0][1].txt === 'la bandeja choca con la viga' && eM.de('texto')[0][1].quien === 'Nora' && ac.s === 200 && ac.j.acuerdo.plazo === '2026-10-30' && eM.de('acuerdo')[0][1].texto === 'Subir la bandeja 20 cm' && acMal.s === 400,
       'lo dictado (limpio, con quien lo dijo) y el acuerdo (con su vista y su captura) llegan a todos; un acuerdo vacio no');
    const idAc = ac.j && ac.j.acuerdo && ac.j.acuerdo.id;
    const acN = await pide('mie', 'PUT', '/api/sala/' + cod + '/acuerdo/' + idAc, { texto: 'otra cosa' }), acNb = await pide('mie', 'DELETE', '/api/sala/' + cod + '/acuerdo/' + idAc);
    const acE = await pide('adm', 'PUT', '/api/sala/' + cod + '/acuerdo/' + idAc, { responsable: 'GHEMET (BIM)' }), acI = await pide('mie', 'PUT', '/api/sala/' + cod + '/acuerdo/' + idAc, { incidencia: '#55' });
    const acP = await pide('mie', 'POST', '/api/sala/' + cod + '/acuerdo', { texto: 'acuerdo de Nora' }), acPb = await pide('mie', 'DELETE', '/api/sala/' + cod + '/acuerdo/' + (acP.j && acP.j.acuerdo.id));
    ok(acN.s === 403 && acNb.s === 403 && acE.s === 200 && acE.j.acuerdo.responsable === 'GHEMET (BIM)' && acE.j.acuerdo.texto === 'Subir la bandeja 20 cm' && acI.s === 200 && acI.j.acuerdo.incidencia === '#55' && acP.s === 200 && acPb.s === 200,
       'los acuerdos: el de Erick no lo cambia ni lo borra Nora (403); Erick si; el numero de la incidencia lo anota cualquiera; Nora borra el suyo');
    const pz = await pide('mie', 'POST', '/api/sala/' + cod + '/presentador', { id: 'nora@anin.gob.pe' }), pz2 = await pide('adm', 'POST', '/api/sala/' + cod + '/presentador', { id: 'nora@anin.gob.pe' });
    await hasta(() => eA.de('presentador').length);
    const e3 = await pide('mie', 'POST', '/api/sala/' + cod + '/emite', { tipo: 'filtros', datos: [{ param: '● Nivel', valores: ['Nivel 1'] }], cliente: holaM.cliente });
    await hasta(() => eA.de('filtros').length);
    ok(pz.s === 403 && pz2.s === 200 && eA.de('presentador')[0][1].nombre === 'Nora' && e3.s === 200 && eA.de('filtros')[0][1].datos[0].param === '● Nivel' && eA.de('manos').slice(-1)[0][1].length === 0,
       'dar la palabra: solo quien abrio (o presenta); Nora presenta y sus filtros le llegan a Erick; su mano baja');
    const act = await pide('mie', 'GET', '/api/sala/activas?proyecto=b.p1'), actV = await pide('vis', 'GET', '/api/sala/activas?proyecto=b.p1');
    ok(act.j.salas.length === 1 && act.j.salas[0].codigo === cod && act.j.salas[0].n === 2 && actV.j.salas.length === 0, 'las salas abiertas del proyecto (el visitante no las lista: entra por el enlace de su sala)');
    // una sala que admite visitantes: el visitante sigue la vista pero no recibe lo dictado ni los acuerdos
    const s2 = await pide('mie', 'POST', '/api/sala', { proyecto: 'b.p1', visitantes: true }), cod2 = s2.j.codigo;
    const eM2 = escucha('mie', cod2); await hasta(() => eM2.de('hola').length);
    const eV2 = escucha('vis', cod2); await hasta(() => eV2.de('hola').length);
    const holaM2 = eM2.de('hola')[0][1];
    await pide('mie', 'POST', '/api/sala/' + cod2 + '/emite', { tipo: 'camara', datos: cam, cliente: holaM2.cliente });
    await pide('mie', 'POST', '/api/sala/' + cod2 + '/texto', { txt: 'interno de ANIN' });
    await pide('mie', 'POST', '/api/sala/' + cod2 + '/acuerdo', { texto: 'acuerdo interno' });
    await hasta(() => (eM2.de('asistencia').slice(-1)[0] || [])[1] && eM2.de('asistencia').slice(-1)[0][1].some(x => x.rol === 'visitante'));
    const idVisReal = ((eM2.de('asistencia').slice(-1)[0][1].find(x => x.rol === 'visitante')) || {}).id;
    const vt = await pide('vis', 'POST', '/api/sala/' + cod2 + '/texto', { txt: 'x' }), vpz = await pide('mie', 'POST', '/api/sala/' + cod2 + '/presentador', { id: idVisReal });
    const vp = await pide('vis', 'POST', '/api/sala/' + cod2 + '/emite', { tipo: 'puntero', datos: { punto: { x: 0, y: 0, z: 0 } } });
    await hasta(() => eV2.de('camara').length && eM2.de('puntero').length);
    await espera(300);
    const hv = eV2.de('hola')[0][1];
    ok(eV2.estado === 200 && hv.sala.texto === undefined && hv.sala.acuerdos === undefined && eV2.de('camara').length === 1 && eV2.de('texto').length === 0 && eV2.de('acuerdo').length === 0 && vt.s === 403 && vpz.s === 400 && vp.s === 200 && eM2.de('puntero').length === 1,
       'con visitantes admitidos: el visitante sigue la camara y senala, pero no recibe lo dictado ni los acuerdos, no dicta y no puede presentar');
    const todoVis = JSON.stringify(eV2.eventos);
    ok(idVisReal && !/@/.test(todoVis) && todoVis.indexOf(JSON.stringify(idVisReal)) < 0 && hv.yo.id !== idVisReal && hv.sala.presentador === hv.sala.asistencia.find(x => x.nombre === 'Nora').id && eV2.de('camara')[0][1].de === hv.sala.presentador && eM2.de('puntero')[0][1].de === idVisReal,
       'el visitante no recibe ningun correo (ni el suyo): cada persona le llega con una huella de la sala, y con ella sabe quien presenta');
    // cerrar: el acta queda; volver a entrar, 410
    const cz = await pide('mie', 'POST', '/api/sala/' + cod + '/cerrar'), cz2 = await pide('adm', 'POST', '/api/sala/' + cod + '/cerrar');
    await hasta(() => eM.fin && eA.de('cerrada').length);
    const eA3 = escucha('adm', cod); await hasta(() => eA3.estado);
    const acC = await pide('adm', 'PUT', '/api/sala/' + cod + '/acuerdo/' + idAc, { texto: 'cambiado despues' }), acCb = await pide('adm', 'DELETE', '/api/sala/' + cod + '/acuerdo/' + idAc), acCi = await pide('mie', 'PUT', '/api/sala/' + cod + '/acuerdo/' + idAc, { incidencia: '#56' });
    ok(acC.s === 409 && acCb.s === 409 && acCi.s === 200 && acCi.j.acuerdo.incidencia === '#56' && acCi.j.acuerdo.texto === 'Subir la bandeja 20 cm', 'con la sala cerrada el acta no se cambia (409), salvo anotar el numero de la incidencia creada desde un acuerdo');
    const acta2 = await pide('mie', 'GET', '/api/acta/' + cod), actas = await pide('mie', 'GET', '/api/actas?proyecto=b.p1'), actaV = await pide('vis', 'GET', '/api/acta/' + cod);
    ok(cz.s === 403 && cz2.s === 200 && eA.de('cerrada').length === 1 && eM.fin && eA3.estado === 410 && acta2.s === 200 && acta2.j.cerrada && acta2.j.acuerdos.length === 1 && acta2.j.texto.length === 1 &&
       acta2.j.asistencia.find(x => x.nombre === 'Nora').entradas[0][1] > 0 && actas.j.actas.some(x => x.codigo === cod && x.acuerdos === 1 && x.cerrada) && actaV.s === 403 && fs.existsSync(path.join(datos, 'data', 'salas', cod + '.json')),
       'cerrar: solo quien abrio (o el administrador); todos reciben "cerrada"; volver a entrar, 410; el acta (asistencia con su salida, acuerdos y lo dictado) queda en el disco; el visitante no la lee');
    const ind = (() => { try { return JSON.parse(fs.readFileSync(path.join(datos, 'data', 'salas', 'indice.json'), 'utf8')); } catch (e) { return null; } })();
    ok(ind && ind[cod] && ind[cod].cerrada && ind[cod].acuerdos === 1 && ind[cod2] && !ind[cod2].cerrada && ind[cod].texto === undefined, 'el listado de actas sale de un indice (sin abrir cada sala ni leer capturas o lo dictado)');
    const rz = await pide('adm', 'POST', '/api/sala/' + cod2 + '/resumen');
    ok(rz.s === 501 && /cerebro/.test(rz.j.mensaje), 'el resumen con IA: sin ningun cerebro configurado, lo dice (501)');
    // --- Flujos: la configuracion ---
    const fg = await pide('mie', 'GET', '/api/flujos/b.p1/config'), fp = await pide('mie', 'PUT', '/api/flujos/b.p1/config', { maxSalidaM: 45 }), fv = await pide('vis', 'GET', '/api/flujos/b.p1/config');
    const fa = await pide('adm', 'PUT', '/api/flujos/b.p1/config', { relaciones: [{ a: 'Emergencia', b: 'Centro quirurgico', tipo: 'directa', maxM: 30, nota: 'NTS' }], maxSalidaM: 45, salidasExtra: ['uid-puerta-9'], salidasExcluidas: ['uid-puerta-8'] });
    const fg2 = await pide('mie', 'GET', '/api/flujos/b.p1/config');
    ok(fg.s === 200 && fg.j.config === null && fg.j.puedeGuardar === false && fp.s === 403 && fv.s === 403 && fa.s === 200 && fg2.j.config.relaciones[0].maxM === 30 && fg2.j.config.maxSalidaM === 45 && fg2.j.config.por && fg2.j.config.salidasExtra.join() === 'uid-puerta-9' && fg2.j.config.salidasExcluidas.join() === 'uid-puerta-8',
       'flujos: la configuracion (con las salidas marcadas o quitadas a mano) la lee un miembro y la guarda el administrador para todos; el visitante, 403');
    // lo dictado DESPUES del ultimo guardado inmediato: espera su guardado (45 s), pero un despliegue (SIGTERM) lo guarda antes de apagar
    await pide('mie', 'POST', '/api/sala/' + cod2 + '/texto', { txt: 'dicho justo antes del despliegue' });
    // --- reiniciar el servidor: la sala abierta sigue (desde el disco) ---
    eA.cierra(); eM.cierra(); eM2.cierra(); eV2.cierra(); eA3.cierra(); eV.cierra();
    pr2.kill(); await espera(800);
    listo = await arranca();
    await pide('mie', 'POST', '/api/__prueba/sesion-autodesk', { token: 'tk-m', nombre: 'Nora' });   // (la sesion de Autodesk vive en la memoria del servidor: se renueva, como al volver a entrar)
    const eM3 = escucha('mie', cod2); await hasta(() => eM3.de('hola').length, 8000);
    const h3 = eM3.de('hola')[0] && eM3.de('hola')[0][1];
    ok(listo && h3 && h3.sala.acuerdos.length === 1 && h3.sala.texto.length === 2 && h3.sala.texto[1].txt === 'dicho justo antes del despliegue' && h3.sala.estado && h3.sala.estado.camara,
       'tras reiniciar el servidor (un despliegue), la sala abierta sigue: sus acuerdos, lo dictado (hasta lo ultimo: se guarda al recibir el aviso de apagado) y la ultima camara vuelven del disco');
    const actas3 = await pide('mie', 'GET', '/api/actas?proyecto=b.p1');
    ok(actas3.s === 200 && actas3.j.actas.some(x => x.codigo === cod && x.cerrada) && actas3.j.actas.some(x => x.codigo === cod2 && !x.cerrada), 'tras reiniciar, las actas siguen en su listado (el indice se lee del disco)');
    eM3.cierra();
  }

  console.log('--- 3. El visor real en un navegador ---');
  const tres = threeMin();
  if (!tres) { console.log('FALTA three.js r71 para la biblioteca de mentira (sin red a npm)'); fallos++; }
  if (listo && tres) {
    const libRuta = path.join(datos, 'viewer3D.min.js'); fs.writeFileSync(libRuta, tres + '\n;\n' + VISOR_FALSO);
    const opc = { modelosPrueba: [], seleccion: true, proyecta: true };
    for (const v of ['v1', 'v2', 'v3']) opc.modelosPrueba.push({ clave: 'vf.ARQV?version=' + v.slice(1), nombre: 'ARQ-100010.rvt', elementos: ARQ[v] });
    opc.modelosPrueba.push({ clave: 'vf.HOSP?version=1', nombre: 'HOSP-ARQ.rvt', elementos: HOSP });
    const ses = (lin, nombre, v) => JSON.stringify({ project: '100017-E.S. SECHURA', docs: [{ id: LIN(lin), name: nombre, urn: b64(VID(lin, v)), project: '100017-E.S. SECHURA', proj: 'b.p1' }], nav: { hub: 'b.h1', project: 'b.p1', projectName: '100017-E.S. SECHURA' } });
    const CAP = process.env.CAPTURAS_V414 || '';
    const xlsx = path.join(datos, 'levantamiento.xlsx'), acta = path.join(datos, 'acta.doc');
    fs.writeFileSync(path.join(datos, 'conf.json'), JSON.stringify({ B, LIB: libRuta, OPC: opc, OPC_H: Object.assign({}, opc, { edificio: true }), SES_ARQ: ses('ARQV', 'ARQ-100010.rvt', 3), SES_H: ses('HOSP', 'HOSP-ARQ.rvt', 1), CAP, XLSX: xlsx, ACTA: acta, VU: 'visita.prueba', VC: 'ClaveVisita123', SOLO: process.env.SOLO_V414 || 'ABC' }));
    fs.writeFileSync(path.join(datos, 'v.py'), String.raw`from playwright.sync_api import sync_playwright
import json,sys,time,re
C=json.load(open(sys.argv[1])); B=C["B"]; LIB=open(C["LIB"]).read(); CAP=C.get("CAP") or ""
R={"err":[],"dialogos":[]}
def espera(pg, js, ms):
  t0=time.time()
  while time.time()-t0 < ms/1000.0:
    try:
      if pg.evaluate(js): return round(time.time()-t0, 2)
    except Exception: pass
    pg.wait_for_timeout(150)
  return None
def foto(pg, nombre):
  if CAP:
    try:
      pg.evaluate("() => document.documentElement.classList.remove('ac-velo')")
      pg.screenshot(path=CAP+"/"+nombre)
    except Exception as x: R["err"].append("foto: "+str(x)[:120])
def prepara(ctx, opc):
  ctx.add_init_script("window.__visorFalsoOpciones = " + json.dumps(opc) + ";")
  ctx.route("**/lmv/**", lambda rt: rt.fulfill(status=200, content_type=("text/css" if rt.request.url.endswith(".css") else "application/javascript"), body=("" if rt.request.url.endswith(".css") else LIB)))
  ctx.route("https://cdnjs.cloudflare.com/**", lambda rt: rt.fulfill(status=200, content_type="application/javascript", body="/* sin red */"))
  ctx.route("**/api/contenido/**", lambda rt: rt.fulfill(status=200, content_type="application/json", body='{"fichas":{}}'))
  ctx.route("**/api/habla", lambda rt: rt.fulfill(status=200, content_type="application/json", body='{"audio":"","mime":"audio/wav"}'))
def pagina(ctx, clave):
  pg=ctx.new_page()
  pg.on("pageerror", lambda x: R["err"].append(clave+": "+str(x)[:300]))
  def dialogo(d):
    R["dialogos"].append([clave, d.message[:200]])
    d.accept()
  pg.on("dialog", dialogo)
  return pg
def entra(b, opc, quien, ses):
  ctx=b.new_context(viewport={"width":1440,"height":900}, accept_downloads=True); prepara(ctx, opc)
  if quien == "adm":
    ctx.request.post(B+"/api/acceso/admin", data={"usuario":"admin","clave":"clave-de-prueba"})
    ctx.request.post(B+"/api/__prueba/sesion-autodesk", data={"token":"tk-a","nombre":"Erick"})
  elif quien == "dor":
    ctx.request.post(B+"/api/acceso/entrar", data={"codigo":"dora@anin.gob.pe","clave":"Clave-Dora-1"})
    ctx.request.post(B+"/api/__prueba/sesion-autodesk", data={"token":"tk-d","nombre":"Dora"})
  elif quien == "mie":
    ctx.request.post(B+"/api/acceso/entrar", data={"codigo":"nora@anin.gob.pe","clave":"Clave-Nora-1"})
    ctx.request.post(B+"/api/__prueba/sesion-autodesk", data={"token":"tk-m","nombre":"Nora"})
  else:
    ctx.request.post(B+"/api/acceso/entrar", data={"codigo":C["VU"],"clave":C["VC"],"tipo":"visitante"})
    ctx.request.post(B+"/api/__prueba/sesion-autodesk", data={"token":"tk-v","nombre":"Visitante"})
  pg=pagina(ctx, quien)
  pg.goto(B+"/acceso"); pg.evaluate("s => localStorage.setItem('visor_session', s)", ses)
  return ctx, pg
LISTO="() => typeof models !== 'undefined' && models.length > 0 && typeof indiceEnMarcha !== 'undefined' && !indiceEnMarcha && document.getElementById('busy').classList.contains('hidden')"
with sync_playwright() as p:
  b=p.chromium.launch()
  # ================= A. Verificar levantamiento =================
  ctx, pg = entra(b, C["OPC"], "adm", C["SES_ARQ"])
  try:
    if "A" not in C["SOLO"]: raise StopIteration()
    pg.goto(B+"/?interfaz=nueva")
    R["A0t"]=espera(pg, LISTO, 60000); pg.wait_for_timeout(800)
    R["A0"]=pg.evaluate("""() => { const b = document.querySelector('#modulos .mod[data-m="in-levanta"]'), f = document.querySelector('#modulos .mod[data-m="in-flujos"]');
      return { lev: !!b && !b.classList.contains('in-fuera') && getComputedStyle(b).display !== 'none', flu: !!f && !f.classList.contains('in-fuera'), gris: !!b && b.classList.contains('modoff'), texto: b ? b.innerText : '', sala: !!document.getElementById('btnSala') && document.getElementById('btnSala').innerText,
      inm: (document.getElementById('btnInmersivo').nextElementSibling || {}).id, salaSig: (document.getElementById('btnSala').nextElementSibling || {}).id }; }""")
    pg.click('#modulos .mod[data-m="in-levanta"]')
    R["A1t"]=espera(pg, "() => window.__verificaLevantamiento && __verificaLevantamiento.VL.filas.length === 9 && !__verificaLevantamiento.VL.leyendo", 20000)
    R["A1"]=pg.evaluate("""() => { const w = document.getElementById('vlVentana'), V = __verificaLevantamiento.VL; return { flot: w.dataset.flotante, resize: w.style.resize, arrastre: !!w.querySelector('[data-arrastre]'),
      filas: V.filas.map(f => [f.num, f.veredicto, f.verCreada]).sort((a, b) => a[0] - b[0]), botones: [...w.querySelectorAll('[data-vl-verifica]')].map(x => x.getAttribute('data-vl-verifica')), todas: !!w.querySelector('[data-vl="todasv"]'), via: V.via,
      cab: [...w.querySelectorAll('.vl-tabla thead th')].map(t => t.innerText.trim()).filter(Boolean) }; }""")
    foto(pg, "v1.413-levantamiento-versiones.png")
    # si Forma no devuelve las versiones (sin acceso): se dice por que y no se marca ninguna incidencia
    pg.route(re.compile(r"/api/versiones\?"), lambda rt: rt.fulfill(status=403, content_type="application/json", body='{"error":"sin-permiso"}'))
    pg.evaluate("() => __compararVersiones.CV.versiones.clear()")
    pg.click('#vlVentana [data-vl-verifica="2"]')
    R["A1bt"]=espera(pg, "() => !__verificaLevantamiento.VL.corriendo && !!__verificaLevantamiento.VL.error", 15000)
    R["A1b"]=pg.evaluate("() => { const V = __verificaLevantamiento.VL; return { error: V.error, ver2: V.filas.filter(f => f.verCreada === 2).map(f => f.veredicto), ui: (document.querySelector('#vlVentana .vl-aviso.vl-error') || {}).innerText || '' }; }")
    pg.unroute(re.compile(r"/api/versiones\?"))
    pg.evaluate("() => __compararVersiones.CV.versiones.clear()")
    pg.click('#vlVentana [data-vl="todasv"]')
    R["A2t"]=espera(pg, "() => { const V = __verificaLevantamiento.VL; return !V.corriendo && V.filas.every(f => f.veredicto !== 'pendiente'); }", 120000)
    R["A2"]=pg.evaluate("""() => { const V = __verificaLevantamiento.VL; return { filas: V.filas.map(f => [f.num, f.veredicto, f.via || '', f.verAbierta || 0, f.elemento || '']).sort((a, b) => a[0] - b[0]), comp: V.comp ? [V.comp.vV, V.comp.vN] : null, error: V.error,
      detalle: Object.fromEntries(V.filas.map(f => [f.num, f.detalle])), tejas: [...document.querySelectorAll('#vlVentana .vl-teja')].map(t => t.innerText.replace(/\\s+/g, ' ').trim()), alerta: (document.querySelector('#vlVentana .vl-aviso.vl-error') || {}).innerText || '' }; }""")
    foto(pg, "v1.413-levantamiento-resultado.png")
    # los graficos filtran: "Respondida sin cambio"
    pg.click('#vlVentana .vl-teja[data-vl-v="resp-sin"]'); pg.wait_for_timeout(250)
    R["A3"]=pg.evaluate("() => ({ f: Object.assign({}, __verificaLevantamiento.VL.f), filas: [...document.querySelectorAll('#vlVentana .vl-el')].map(x => x.innerText.split(' ')[0]), apagadas: document.querySelectorAll('#vlVentana svg .apagado').length, tema: window.__visorFalso.tema.length })")
    pg.click('#vlVentana [data-vl="limpia"]'); pg.wait_for_timeout(200)
    pg.evaluate("() => { const r = document.querySelector('#vlVentana svg text[data-vl-a=\"GH2\"]'); r.dispatchEvent(new MouseEvent('click', { bubbles: true })); }"); pg.wait_for_timeout(250)
    R["A4"]=pg.evaluate("() => ({ f: Object.assign({}, __verificaLevantamiento.VL.f), n: document.querySelectorAll('#vlVentana .vl-el').length })")
    # ver en grande (y filtra igual)
    pg.click('#vlVentana [data-vl="limpia"]'); pg.click('#vlVentana [data-vl-grande="ver"]'); pg.wait_for_timeout(250)
    pg.evaluate("() => { const r = document.querySelector('#vlGrande svg rect[data-vl-v=\"abierta-con\"]'); r.dispatchEvent(new MouseEvent('click', { bubbles: true })); }"); pg.wait_for_timeout(250)
    R["A5"]=pg.evaluate("() => { const g = document.getElementById('vlGrande'); return { vis: !g.classList.contains('hidden'), flot: g.dataset.flotante, f: __verificaLevantamiento.VL.f.v, alto: g.querySelector('svg').getBoundingClientRect().height, apagadas: g.querySelectorAll('svg .apagado').length }; }")
    pg.click('#vlGrande [data-vlg="x"]'); pg.click('#vlVentana [data-vl="limpia"]')
    # el detalle de una incidencia
    pg.evaluate("() => { const V = __verificaLevantamiento.VL; const i = V.vista.findIndex(f => f.num === 2); document.querySelectorAll('#vlVentana .vl-el')[i].click(); }"); pg.wait_for_timeout(300)
    R["A6"]=pg.evaluate("() => (document.querySelector('#vlVentana .vl-det') || {}).innerText || ''")
    # cambios no solicitados
    pg.click('#vlVentana [data-vl-tab="nosol"]'); pg.wait_for_timeout(300)
    R["A7"]=pg.evaluate("() => { const V = __verificaLevantamiento.VL; return { n: (V.nosol || []).length, no: (V.nosol || []).filter(y => !y.sol).map(y => y.x.nom).sort(), si: (V.nosol || []).filter(y => y.sol).map(y => y.x.nom).sort(), tejas: [...document.querySelectorAll('#vlVentana .vl-teja')].map(t => t.innerText.replace(/\\s+/g, ' ').trim()) }; }")
    foto(pg, "v1.413-levantamiento-nosolicitados.png")
    pg.click('#vlVentana [data-vl-tab="inc"]')
    with pg.expect_download(timeout=30000) as d:
      pg.click('#vlVentana [data-vl="excel"]')
    d.value.save_as(C["XLSX"]); R["A8"]=d.value.suggested_filename
    pg.click('#vlVentana [data-vl="guardar"]'); pg.wait_for_timeout(800)
    R["A9"]=pg.evaluate("() => ({ aviso: __verificaLevantamiento.VL.aviso, err: __verificaLevantamiento.VL.error })")
    R["A9s"]=ctx.request.get(B+"/api/levantamiento/b.p1/resultado?linaje="+ "urn%3Aadsk.wipprod%3Adm.lineage%3AARQV").json()
    pg.click('#vlVentana [data-vl="termina"]'); pg.wait_for_timeout(600)
    R["A10"]=pg.evaluate("() => ({ modelos: models.length, comp: !!__verificaLevantamiento.VL.comp })")
  except StopIteration: pass
  except Exception as x: R["err"].append("A: "+str(x)[:400])
  ctx.close()
  # ================= B. Flujos hospitalarios =================
  ctx, pg = entra(b, C["OPC_H"], "dor", C["SES_H"])
  try:
    if "B" not in C["SOLO"]: raise StopIteration()
    pg.goto(B+"/?interfaz=nueva")
    R["B0t"]=espera(pg, LISTO + " && typeof allRooms !== 'undefined' && allRooms.length > 0", 60000); pg.wait_for_timeout(800)
    R["B0"]=pg.evaluate("() => ({ modelos: typeof models !== 'undefined' ? models.length : -1, idx: typeof indiceEnMarcha !== 'undefined' ? indiceEnMarcha : null, busy: document.getElementById('busy').className, rooms: typeof allRooms !== 'undefined' ? allRooms.length : -1, cat: (typeof props !== 'undefined' && props.byParam.get(CANON_PREFIX + 'Categoria')) ? [...props.byParam.get(CANON_PREFIX + 'Categoria').keys()] : null, docs: (session.docs || []).map(d => d.name) })")
    pg.click('#modulos .mod[data-m="in-flujos"]')
    R["B1t"]=espera(pg, "() => window.__flujosHospitalarios && __flujosHospitalarios.FL.red && __flujosHospitalarios.FL.estado === 'listo'", 30000)
    R["B1"]=pg.evaluate("""() => { const F = __flujosHospitalarios.FL, R = F.red; return { amb: F.amb.length, pue: F.pue.length, vert: R && R.vert, salidas: R ? R.nodos.filter(n => n.salida).map(n => F.pue[n.k].nombre) : [], anchos: F.pue.map(p => [p.ancho, p.anchoDe]).slice(0, 3),
      upss: [...new Set(F.amb.map(a => a.upss))].sort(), err: F.error, flot: document.getElementById('flVentana').dataset.flotante, sub: (document.querySelector('#flVentana .fl-sub') || {}).innerText || '' }; }""")
    # la ruta: UPSS Emergencia -> Centro quirurgico
    pg.select_option('#flVentana [data-fl="A"]', 'u:Emergencia'); pg.select_option('#flVentana [data-fl="B"]', 'u:Centro quirurgico'); pg.click('#flVentana [data-fl="ruta"]'); pg.wait_for_timeout(400)
    R["B2"]=pg.evaluate("() => { const r = __flujosHospitalarios.FL.ruta; return r && !r.nada ? { dM: Math.round(r.dM * 10) / 10, amb: r.ambientes.map(i => __flujosHospitalarios.FL.amb[i].nombre), asc: r.vertical.ascensor, txt: document.querySelector('#flVentana .fl-res').innerText, overlays: (window.__visorFalso.overlays || []).length } : r; }")
    foto(pg, "v1.413-flujos-ruta.png")
    # en camilla (ancho 1,10 m): la sala de espera queda fuera; la ruta sale del topico
    pg.select_option('#flVentana [data-fl="modo"]', 'camilla'); pg.wait_for_timeout(200)
    pg.select_option('#flVentana [data-fl="A"]', 'u:Emergencia'); pg.select_option('#flVentana [data-fl="B"]', 'u:Centro quirurgico'); pg.click('#flVentana [data-fl="ruta"]'); pg.wait_for_timeout(300)
    R["B3"]=pg.evaluate("() => { const F = __flujosHospitalarios.FL, r = F.ruta; return r && !r.nada ? F.amb[r.desde].nombre : 'nada'; }")
    pg.select_option('#flVentana [data-fl="A"]', 'a:' + str(pg.evaluate("() => __flujosHospitalarios.FL.amb.findIndex(a => /espera/i.test(a.nombre))"))); pg.click('#flVentana [data-fl="ruta"]'); pg.wait_for_timeout(300)
    R["B3b"]=pg.evaluate("() => { const r = __flujosHospitalarios.FL.ruta; return r && r.nada ? (document.querySelector('#flVentana .fl-aviso.fl-error') || {}).innerText || 'nada' : 'hay ruta'; }")
    pg.select_option('#flVentana [data-fl="modo"]', 'peaton'); pg.wait_for_timeout(200)
    # relaciones: la matriz y las propuestas
    pg.click('#flVentana [data-fl-tab="rel"]'); pg.wait_for_timeout(400)
    R["B4"]=pg.evaluate("() => ({ celdas: document.querySelectorAll('#flVentana td[data-fl-m]').length, filas: [...document.querySelectorAll('#flVentana tr[data-fl-rel]')].map(t => t.innerText.replace(/\\s+/g, ' ')), propuesta: /PROPUESTA/.test(document.getElementById('flVentana').innerText) })")
    pg.click('#flVentana td[data-fl-m]'); pg.wait_for_timeout(300)
    R["B4b"]=pg.evaluate("() => !!__flujosHospitalarios.FL.rutaM && !__flujosHospitalarios.FL.rutaM.nada")
    pg.click('#flVentana [data-fl-grande="mat"]'); pg.wait_for_timeout(250)
    R["B4c"]=pg.evaluate("() => { const g = document.getElementById('flGrande'); return { vis: !g.classList.contains('hidden'), celdas: g.querySelectorAll('td[data-fl-m]').length, flot: g.dataset.flotante }; }")
    pg.click('#flGrande [data-flg="x"]')
    # flujos: los residuos (cuarto de residuos -> almacen central) y el material esteril
    pg.click('#flVentana [data-fl-tab="flu"]'); pg.wait_for_timeout(400)
    R["B5"]=pg.evaluate("() => __flujosHospitalarios.FL.flujos.map(f => [f.nombre.split(':')[0], f.ruta ? Math.round(f.dM) : f.falta, f.cruces ? f.cruces.length : null])")
    # distancia a la salida
    pg.click('#flVentana [data-fl-tab="sal"]'); pg.wait_for_timeout(500)
    R["B6"]=pg.evaluate("""() => { const F = __flujosHospitalarios.FL, S = F.salida; return { n: S.n, dist: F.amb.map((a, i) => [a.nombre, isFinite(S.dM[i]) ? Math.round(S.dM[i]) : null, S.banda[i]]), barras: document.querySelectorAll('#flVentana svg rect[data-fl-b]').length }; }""")
    pg.evaluate("() => { const r = document.querySelector('#flVentana svg rect[data-fl-b=\"0\"]'); r.dispatchEvent(new MouseEvent('click', { bubbles: true })); }"); pg.wait_for_timeout(300)
    R["B7"]=pg.evaluate("() => ({ f: __flujosHospitalarios.FL.fSal, filas: document.querySelectorAll('#flVentana tr[data-fl-amb]').length, tema: window.__visorFalso.tema.length })")
    foto(pg, "v1.413-flujos-salida.png")
    with pg.expect_download(timeout=30000) as d:
      pg.click('#flVentana [data-fl="excel"]')
    R["B8"]=d.value.suggested_filename
  except StopIteration: pass
  except Exception as x: R["err"].append("B: "+str(x)[:400])
  ctx.close()
  # ================= C. La sala =================
  cA, pA = entra(b, C["OPC_H"], "adm", C["SES_ARQ"])
  cM, pM = entra(b, C["OPC_H"], "mie", C["SES_ARQ"])
  cV, pV = entra(b, C["OPC_H"], "vis", C["SES_ARQ"])
  try:
    if "C" not in C["SOLO"]: raise StopIteration()
    pA.goto(B+"/?interfaz=nueva"); pM.goto(B+"/?interfaz=nueva")
    R["C0t"]=[espera(pA, LISTO, 60000), espera(pM, LISTO, 60000)]
    pA.click('#btnSala'); pA.wait_for_timeout(300)
    pA.click('#saVentana [data-sa="abre"]')
    R["C1t"]=espera(pA, "() => window.__salaCoordinacion && !!__salaCoordinacion.SA.sala", 10000)
    cod=pA.evaluate("() => __salaCoordinacion.SA.sala.codigo")
    R["C1"]={"cod": cod, "boton": pA.evaluate("() => document.getElementById('btnSala').innerText"), "flot": pA.evaluate("() => document.getElementById('saVentana').dataset.flotante")}
    # Nora entra por el codigo
    pM.click('#btnSala'); pM.wait_for_timeout(300)
    pM.fill('#saVentana [data-sa="cod"]', cod); pM.click('#saVentana [data-sa="unir"]')
    R["C2t"]=espera(pM, "() => window.__salaCoordinacion && !!__salaCoordinacion.SA.sala && __salaCoordinacion.SA.siguiendo", 10000)
    espera(pA, "() => (__salaCoordinacion.SA.sala.asistencia || []).filter(a => a.dentro).length === 2", 5000)
    R["C2"]=pA.evaluate("() => ({ asis: __salaCoordinacion.SA.sala.asistencia.map(a => [a.nombre, a.dentro]), boton: document.getElementById('btnSala').innerText })")
    # la camara de Erick le llega a Nora
    pM.evaluate("() => { window.__rest = []; viewer.restoreState = (s) => { window.__rest.push(JSON.parse(JSON.stringify(s))); return true; }; }")
    pA.evaluate("() => { viewer.getState = (f) => (f && f.viewport ? { viewport: { eye: [7, 8, 9], target: [0, 0, 0] } } : {}); viewer.fireEvent({ type: Autodesk.Viewing.CAMERA_CHANGE_EVENT }); }")
    R["C3t"]=espera(pM, "() => (window.__rest || []).some(s => s.viewport && s.viewport.eye && s.viewport.eye[0] === 7)", 8000)
    # Nora se mueve por su cuenta: deja de seguir; "Seguir de nuevo" vuelve
    pM.evaluate("() => { const c = viewer.container; c.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 })); }"); pM.wait_for_timeout(200)
    R["C4"]=pM.evaluate("() => ({ sigue: __salaCoordinacion.SA.siguiendo, aviso: __salaCoordinacion.SA.aviso, boton: document.getElementById('btnSala').innerText })")
    foto(pM, "v1.413-sala-sin-seguir.png")
    try:
      pM.click('#saVentana [data-sa="sigue"]', timeout=8000)
    except Exception as x:
      R["C4x"]=str(x)[:1500]; R["C4h"]=pM.evaluate("() => { const b = document.querySelector('#saVentana [data-sa=\"sigue\"]'); const r = b.getBoundingClientRect(); const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return [r.left, r.top, r.width, r.height, e ? (e.id || e.className || e.tagName) : null, e ? e.outerHTML.slice(0, 200) : '']; }")
      pM.evaluate("() => document.querySelector('#saVentana [data-sa=\"sigue\"]').click()")
    pM.wait_for_timeout(300)
    R["C4b"]=pM.evaluate("() => __salaCoordinacion.SA.siguiendo")
    # quien presenta quita TODOS sus filtros: a Nora tambien se le quitan
    pM.evaluate("() => { filters.push({ id: 'f-prueba', param: 'Prueba', values: [], selected: new Set(), colorBy: false }); }")
    pA.evaluate("() => __salaCoordinacion.emite('filtros', [])")
    R["C4f"]=espera(pM, "() => filters.length > 0 && filters.every(f => !f.param)", 6000)   # (el panel deja una tarjeta vacia, como al quitar todos a mano)
    # (y como lo manda el panel de quien presenta al quitarlos a mano: una tarjeta vacia)
    pM.evaluate("() => { filters.push({ id: 'f-prueba2', param: 'Prueba', values: [], selected: new Set(), colorBy: false }); }")
    pA.evaluate("() => __salaCoordinacion.emite('filtros', [{ param: '', colorBy: true, valores: [], tl: null }])")
    R["C4f2"]=espera(pM, "() => filters.length > 0 && filters.every(f => !f.param)", 6000)
    # la vista que se comparte: la camara, los modelos, los filtros y los cortes; no los modulos ni los conjuntos de quien presenta
    pA.evaluate("() => __salaCoordinacion.mandaVista()"); pA.wait_for_timeout(600)
    R["C4v"]=sorted(((cA.request.get(B+"/api/sala/"+cod).json().get("estado") or {}).get("vista") or {}).keys())
    # puntero de Nora: Erick lo ve con su nombre
    pM.evaluate("() => __salaCoordinacion.emite('puntero', { punto: { x: 1, y: 1, z: 1 } })")
    R["C5t"]=espera(pA, "() => [...document.querySelectorAll('.sa-puntero span')].some(s => s.textContent === 'Nora')", 6000)
    # un acuerdo de Erick (con captura) le llega a Nora
    pA.fill('#saVentana [data-sa="acTexto"]', 'Revisar la ventana V1 con el contratista'); pA.fill('#saVentana [data-sa="acResp"]', 'GHEMET'); pA.fill('#saVentana [data-sa="acPlazo"]', '2026-10-30')
    pA.click('#saVentana [data-sa="acuerdo"]')
    R["C6t"]=espera(pM, "() => (__salaCoordinacion.SA.sala.acuerdos || []).length === 1", 10000)
    R["C6"]=pM.evaluate("() => { const a = __salaCoordinacion.SA.sala.acuerdos[0]; return { texto: a.texto, resp: a.responsable, plazo: a.plazo, cap: (a.captura || '').slice(0, 23), vista: !!a.vista, ui: document.querySelectorAll('#saVentana .sa-ac').length, ed: document.querySelectorAll('#saVentana [data-sa-ed],#saVentana [data-sa-bo]').length }; }")
    R["C6e"]=pA.evaluate("() => document.querySelectorAll('#saVentana [data-sa-ed],#saVentana [data-sa-bo]').length")
    foto(pA, "v1.413-sala.png")
    # "Ir a la vista" en Nora: aplica la camara del acuerdo
    pM.evaluate("() => { window.__rest = []; }"); pM.click('#saVentana [data-sa-ir]'); pM.wait_for_timeout(400)
    R["C7"]=pM.evaluate("() => ({ n: (window.__rest || []).length, sigue: __salaCoordinacion.SA.siguiendo })")
    # el acta (.doc)
    pA.click('#saVentana [data-sa-tab="acta"]'); pA.wait_for_timeout(200)
    with pA.expect_download(timeout=30000) as d:
      pA.click('#saVentana [data-sa-acta]')
    d.value.save_as(C["ACTA"]); R["C8"]=d.value.suggested_filename
    # el visitante: la sala no lo admite
    pV.goto(B+"/?interfaz=nueva&sala="+cod)
    R["C9t"]=espera(pV, LISTO, 60000)
    R["C9t2"]=espera(pV, "() => window.__salaCoordinacion && !!__salaCoordinacion.SA.error", 15000)
    R["C9"]=pV.evaluate("() => ({ err: __salaCoordinacion.SA.error, sala: !!__salaCoordinacion.SA.sala, boton: !!document.getElementById('btnSala') && !document.getElementById('btnSala').classList.contains('hidden') })")
    # cerrar la sala: a Nora le llega
    pA.evaluate("() => { window.confirmaSiNo = () => Promise.resolve(true); }")
    pA.click('#saVentana [data-sa-tab="sala"]'); pA.click('#saVentana [data-sa="cierra"]')
    R["C10t"]=espera(pM, "() => !__salaCoordinacion.SA.sala && /se cerró/.test(__salaCoordinacion.SA.aviso)", 10000)
  except StopIteration: pass
  except Exception as x: R["err"].append("C: "+str(x)[:400])
  b.close()
print(json.dumps(R))
`);
    const salida = await new Promise((resv) => cp.execFile('python3', [path.join(datos, 'v.py'), path.join(datos, 'conf.json')], { timeout: 900000, maxBuffer: 64 * 1024 * 1024 }, (e, so, se) => resv({ e, so: String(so || ''), se: String(se || '') })));
    let R3 = null; try { R3 = JSON.parse(salida.so.trim().split('\n').pop()); } catch (e) { console.log(salida.so.slice(-2000), salida.se.slice(-2000)); }
    if (R3) {
      const Rx = R3;
      console.log('    (A) ' + JSON.stringify({ A0: Rx.A0, A1: Rx.A1 && Rx.A1.filas, A2: Rx.A2 && Rx.A2.filas }).slice(0, 1500));
      ok(Rx.A0 && Rx.A0.lev && Rx.A0.flu && !Rx.A0.gris && /Verificar levantamiento/.test(Rx.A0.texto) && /Sala en vivo/.test(Rx.A0.sala || '') && Rx.A0.inm === 'btnInc' && Rx.A0.salaSig === 'btnMemoria',
         'A. "Verificar levantamiento" y "Flujos hospitalarios" en la barra izquierda (encendidos); "Sala en vivo" en la barra de arriba, antes de "Memoria" ("Modo inmersivo" sigue junto a Incidencias)');
      console.log('    (A1) ' + JSON.stringify({ cab: Rx.A1 && Rx.A1.cab, A1b: Rx.A1b }));
      ok(Rx.A1 && Array.isArray(Rx.A1.cab) && ['Pendiente', 'En revisión', 'Borrador'].every(e => Rx.A1.cab.indexOf(e) >= 0) && !Rx.A1.cab.some(e => /^(Respondidas|Abiertas|Cerradas)$/.test(e)),
         '   la tabla de versiones cuenta por el estado con su nombre de Forma (Pendiente, En revisión, Borrador...)');
      ok(Rx.A1b && /no tiene acceso a las versiones/.test(Rx.A1b.error) && /no tiene acceso a las versiones/.test(Rx.A1b.ui) && Rx.A1b.ver2.length > 0 && Rx.A1b.ver2.every(v => v === 'pendiente'),
         '   si Forma no devuelve las versiones del archivo: se dice por que y NO se marca ninguna incidencia como "no se pudo verificar"');
      ok(Rx.A1 && Rx.A1.flot === '1' && Rx.A1.resize === 'both' && Rx.A1.arrastre && Rx.A1.filas.length === 9 && JSON.stringify(Rx.A1.botones) === '["2","1"]' && Rx.A1.todas &&
         Rx.A1.filas.find(f => f[0] === 7)[1] === 'resp-sinver' && Rx.A1.filas.find(f => f[0] === 9)[1] === 'borrador', '   la ventana (se mueve y se agranda); las 9 incidencias de ARQ; "Verificar" en la v2 y la v1; la creada sobre la v3 (la abierta) y respondida: "sin version nueva"; el borrador aparte');
      const V = Object.fromEntries((Rx.A2 && Rx.A2.filas || []).map(f => [f[0], f[1]]));
      ok(V[1] === 'resp-sin' && V[2] === 'resp-con' && V[3] === 'abierta-con' && V[4] === 'abierta-sin' && V[5] === 'resp-con' && V[6] === 'cerrada-sin' && V[7] === 'resp-sinver' && V[8] === 'resp-con' && V[9] === 'borrador',
         '   "Verificar todas": #1 respondida y su ventana sin cambio (solo "Editado por") = ALERTA; #2 la puerta cambio; #3 el muro cambio aunque siga abierta; #4 sin cambio (solo un oculto); #5 el mueble se elimino; #6 cerrada sin cambio; #8 sin elemento: cambio junto a su chincheta');
      ok(Rx.A2 && Rx.A2.filas.find(f => f[0] === 3)[2] === 'su elemento (objectId)' && Rx.A2.filas.find(f => f[0] === 2)[2] === 'su identificador' && Rx.A2.filas.find(f => f[0] === 8)[2] === 'alrededor de su chincheta' &&
         Rx.A2.filas.every(f => f[1] === 'borrador' || f[3] === 3) && JSON.stringify(Rx.A2.comp) === '[1,3]' && /2<\/?b?>? ?incidencia|2 incidencia/.test(Rx.A2.alerta.replace(/\s+/g, ' ')),
         '   cada una ubicada por su objectId, su identificador o su chincheta; todas comparadas con la v3; la alerta dice cuantas respondidas no tienen cambio (2)');
      console.log('    (A3-A4) ' + JSON.stringify([Rx.A3, Rx.A4]));
      ok(Rx.A3 && Rx.A3.f.v === 'resp-sin' && Rx.A3.filas.length === 1 && Rx.A3.apagadas > 0 && Rx.A4 && Rx.A4.f.a === 'GH2' && Rx.A4.n === 3, '   los graficos filtran: la cifra "Respondida sin cambio" deja 1; la barra de GH2 deja sus 3');
      ok(Rx.A5 && Rx.A5.vis && Rx.A5.flot === '1' && Rx.A5.f === 'abierta-con' && Rx.A5.alto > 60 && Rx.A5.apagadas > 0, '   "ver en grande": su propia ventana (se mueve y se agranda) y tambien filtra');
      ok(/#2 · Puerta angosta/.test(Rx.A6 || '') && /Ancho/.test(Rx.A6 || '') && /En revisión/.test(Rx.A6 || ''), '   el detalle: el estado de Forma, la version, lo que cambio (el antes y el ahora)');
      ok(Rx.A7 && Rx.A7.n > 0 && Rx.A7.no.some(n => /Muro C|Equipo E1/.test(n)) && Rx.A7.si.some(n => /Puerta P1|Mueble M1|Muro A/.test(n)), '   "Cambios no solicitados" (v1 -> v3): el muro C y el equipo E1 nuevos, que ninguna incidencia pidio; la puerta, el mueble y el muro A, si');
      let hojas = null;
      try { const XLSX = require(path.join(process.cwd(), 'public/vendor/xlsx.full.min.js')); const wb = XLSX.read(fs.readFileSync(xlsx)); hojas = wb.SheetNames.map(n => [n, XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1 }).length]); } catch (e) { hojas = String(e); }
      console.log('    (hojas) ' + JSON.stringify(hojas) + ' ' + Rx.A8);
      ok(/^verificacion-levantamiento-ARQ-100010-\d{4}-\d{2}-\d{2}\.xlsx$/.test(Rx.A8 || '') && Array.isArray(hojas) && hojas.map(h => h[0]).join('|') === 'Resumen|Incidencias|Cambios no solicitados' && hojas[1][1] === 10, '   el Excel: Resumen, Incidencias (9) y Cambios no solicitados');
      ok(Rx.A9 && /guardada en el servidor/.test(Rx.A9.aviso) && Rx.A9s && Rx.A9s.resultado && Rx.A9s.resultado.filas.length === 9 && Rx.A9s.resultado.filas.find(f => f.num === 1).veredicto === 'resp-sin', '   "Guardar": la verificacion queda en el servidor (la ultima de este archivo)');
      ok(Rx.A10 && Rx.A10.modelos === 1 && !Rx.A10.comp, '   "Terminar": se quita la version que se cargo para comparar');
      console.log('    (B) ' + JSON.stringify({ B0t: Rx.B0t, B0: Rx.B0, B1t: Rx.B1t, B1: Rx.B1, B2: Rx.B2 && Rx.B2.amb, B5: Rx.B5, B6: Rx.B6 && Rx.B6.dist }).slice(0, 1800));
      ok(Rx.B1 && Rx.B1.amb === 9 && Rx.B1.pue === 7 && Rx.B1.vert === 1 && Rx.B1.salidas.length === 1 && /1\.8/.test(Rx.B1.salidas[0]) && Rx.B1.anchos[0][1] === 'parámetro «Ancho»' && Rx.B1.flot === '1' && !Rx.B1.err &&
         Rx.B1.upss.join('|') === 'Centro quirurgico|Circulacion|Emergencia|Servicios generales', 'B. la red del hospital: 9 ambientes (con su UPSS), 7 puertas (su ancho del parametro), los ascensores de los dos niveles unidos y UNA salida (la puerta exterior: cielo abierto de un lado)');
      ok(Rx.B2 && Rx.B2.amb && Rx.B2.amb[0] === 'Topico de urgencias' && Rx.B2.amb.slice(-1)[0] === 'Sala de operaciones' && Rx.B2.asc === 1 && Rx.B2.dM > 30 && /m/.test(Rx.B2.txt) && Rx.B2.overlays > 0,
         '   la ruta Emergencia -> Centro quirurgico: del topico, por el pasillo y el ascensor (' + (Rx.B2 && Rx.B2.dM) + ' m), dibujada en el modelo');
      ok(Rx.B3 === 'Topico de urgencias' && /camilla/.test(Rx.B3b || ''), '   en camilla: sale del topico (la sala de espera tiene una puerta de 0,90 m) y desde la sala de espera no hay camino');
      console.log('    (B4) ' + JSON.stringify([Rx.B4, Rx.B4b, Rx.B4c]));
      ok(Rx.B4 && Rx.B4.celdas === 12 && !Rx.B4.propuesta && Rx.B4.filas.length === 1 && /^Emergencia Centro quirurgico directa 30 5\d m no \d+ m más que el máximo \(30 m\)$/.test(Rx.B4.filas[0]) && Rx.B4b && Rx.B4c && Rx.B4c.vis && Rx.B4c.celdas === 12 && Rx.B4c.flot === '1',
         '   las relaciones: la matriz de distancias entre las 4 UPSS (clic: su ruta; en grande) y la relacion EXIGIDA que guardo el administrador (Emergencia - Centro quirurgico, directa, 30 m): no cumple, y cuantos metros de mas');
      ok(Rx.B5 && Rx.B5[0][0] === 'Residuos' && typeof Rx.B5[0][1] === 'number' && Rx.B5[0][2] === 0, '   los flujos: los residuos van del cuarto de residuos al almacen central por el pasillo, sin cruzar la sala de espera');
      const dist = Object.fromEntries((Rx.B6 && Rx.B6.dist || []).map(d => [d[0], d[1]]));
      ok(Rx.B6 && Rx.B6.n === 1 && dist['Pasillo de circulacion'] != null && dist['Sala de operaciones'] > dist['Topico de urgencias'] && Rx.B6.barras === 4 && Rx.B7 && Rx.B7.f === 0 && Rx.B7.filas > 0 && Rx.B7.tema > 0,
         '   la distancia a la salida: cada ambiente por el camino mas corto (la sala de operaciones, del nivel 2, mas lejos); el grafico filtra la lista y colorea los ambientes');
      ok(/^flujos-hospitalarios-.*\.xlsx$/.test(Rx.B8 || ''), '   el Excel de flujos');
      console.log('    (C) ' + JSON.stringify({ C6t: Rx.C6t, C5t: Rx.C5t, C1: Rx.C1, C2: Rx.C2, C4: Rx.C4, C6: Rx.C6, C9: Rx.C9 }).slice(0, 1500));
      ok(Rx.C1 && /^[A-HJ-NP-Z2-9]{6}$/.test(Rx.C1.cod) && /En vivo/.test(Rx.C1.boton) && /presentas/.test(Rx.C1.boton) && Rx.C1.flot === '1', 'C. Erick abre una sala: el boton dice "En vivo · presentas"; la ventana se mueve y se agranda');
      ok(Rx.C2t != null && Rx.C2 && Rx.C2.asis.length === 2 && Rx.C2.asis.every(a => a[1]), '   Nora entra con el codigo; los dos dentro');
      ok(Rx.C3t != null, '   la camara de Erick le llega a Nora (restoreState con su vista)');
      if (Rx.C4x) console.log('    (C4x) ' + Rx.C4x + ' ' + JSON.stringify(Rx.C4h));
      ok(Rx.C4 && Rx.C4.sigue === false && /Dejaste de seguir/.test(Rx.C4.aviso) && /sin seguir/.test(Rx.C4.boton) && Rx.C4b === true, '   Nora mueve el modelo: deja de seguir (y lo dice); "Seguir de nuevo" la devuelve');
      console.log('    (C4f-C4v) ' + JSON.stringify([Rx.C4f, Rx.C4v]));
      ok(Rx.C4f != null && Rx.C4f2 != null, '   Erick quita todos sus filtros: a Nora tambien se le quitan (llegue la lista vacia o la tarjeta vacia del panel)');
      ok(Array.isArray(Rx.C4v) && Rx.C4v.indexOf('estado') >= 0 && Rx.C4v.indexOf('docs') >= 0 && !Rx.C4v.some(k => /^(modulos|conjuntos|interf|interfActiva|clash|ts|tablero)$/.test(k)),
         '   la vista que se comparte lleva la camara, los modelos y los filtros, pero no los modulos ni los conjuntos de quien presenta');
      ok(Rx.C5t != null, '   el puntero de Nora aparece en el visor de Erick con su nombre');
      ok(Rx.C6 && Rx.C6.texto === 'Revisar la ventana V1 con el contratista' && Rx.C6.resp === 'GHEMET' && Rx.C6.plazo === '2026-10-30' && /^data:image\/jpeg;base64/.test(Rx.C6.cap) && Rx.C6.vista && Rx.C6.ui === 1, '   el acuerdo de Erick (con su captura y su vista) le llega a Nora');
      ok(Rx.C6 && Rx.C6.ed === 0 && Rx.C6e === 2, '   "Editar" y "borrar" solo los ve quien puede: Erick (lo registro y abrio la sala) si; Nora no');
      ok(Rx.C7 && Rx.C7.n >= 1 && Rx.C7.sigue === false, '   "Ir a la vista" monta la vista del acuerdo (y deja de seguir)');
      const docActa = fs.existsSync(acta) ? fs.readFileSync(acta, 'utf8') : '';
      ok(/^Acta-coordinacion-[A-HJ-NP-Z2-9]{6}-\d{4}-\d{2}-\d{2}\.doc$/.test(Rx.C8 || '') && /Revisar la ventana V1 con el contratista/.test(docActa) && /Nora/.test(docActa) && /<img src="data:image\/jpeg;base64,/.test(docActa), '   el acta (.doc): asistentes, el acuerdo con su captura');
      ok(Rx.C9 && /no admite visitantes|No pude entrar/.test(Rx.C9.err) && !Rx.C9.sala, '   el visitante con el enlace de una sala que no admite visitantes: no entra (y se le dice)');
      ok(Rx.C10t != null, '   Erick cierra la sala: a Nora le llega "se cerró"');
      const errs = (Rx.err || []).filter(e => !/ResizeObserver/.test(e));
      ok(!errs.length, 'sin errores en las paginas' + (errs.length ? ': ' + JSON.stringify(errs).slice(0, 1200) : ''));
    } else { ok(false, 'el navegador devolvio sus resultados'); }
  }
  try { if (pr2) pr2.kill(); } catch (e) {}
  try { aps.close(); } catch (e) {}
  try { fs.unlinkSync(envoltorio); } catch (e) {}
  console.log(fallos ? '\n== ' + fallos + ' FALLOS ==' : '\n== v1.413 EN ORDEN ==');
  process.exit(fallos ? 1 : 0);
})().catch((e) => { console.log('FALLO excepcion: ' + (e && e.stack || e)); process.exit(1); });
