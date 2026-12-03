/*
 * BATERIA v1.405 — COMPARAR VERSIONES DE UN MODELO: la version abierta contra cualquier otra de Forma. (Base: v1.404)
 *   0. Donde esta cada cosa.
 *   1. Lo puro (en Node): el urn, el nombre de la version comparada, los identificadores (Revit, IFC, Navisworks), las
 *      propiedades que cuentan y las que no, los numeros, la geometria (y el desplazamiento comun), como se reconoce cada
 *      elemento entre versiones (externalId, Id de Revit + archivo, o geometria), el resumen, los filtros y el Excel; y la
 *      lista de versiones que arma el servidor.
 *   2. El servidor REAL con un Autodesk de mentira: las versiones de un archivo (/api/versiones) para el administrador y un
 *      miembro; el visitante, 403; sin sesion de Autodesk, 401; datos malos, 400; un archivo que Autodesk no encuentra, 404.
 *   3. El visor REAL en un navegador (app.js, interfaz-nueva.js, comparar-versiones.js... tal cual, con la biblioteca de
 *      Autodesk de mentira):
 *      A. Erick abre ARQ (v3): "Comparar versiones" esta en la barra izquierda; la ventana (se mueve y se agranda) lista las
 *         versiones de Forma; compara con la v1: lo nuevo, lo eliminado, lo modificado (geometria y parametros) y lo que no
 *         cambio, reconocido por el identificador de Revit (el dbId cambia entre versiones); los colores en el modelo; la
 *         sesion, las vistas y "Llevar a calidad" SIN la version comparada; las cifras, el grafico y los parametros filtran;
 *         el detalle (antes -> ahora); la seleccion en el 3D; el Excel.
 *      B. Recargar con la comparacion abierta: vuelve solo la v3.
 *      C. Comparar con la v2 y despues con la v1: la v2 se quita sola; "Terminar" quita la v1.
 *      D. "Comparar con una version anterior" de "Comparar modelos" abre la misma ventana.
 *      E. Un NWD federado (identificadores de Navisworks que no se conservan): se reconoce por el Id de Revit y su archivo;
 *         su geometria cuelga de un "Sólido".
 *      F. El visitante: no tiene el componente, la ventana no le abre y el servidor le dice 403.
 *      G-K. Lo que encontro la revision (Terminar a mitad de carga, visor ocupado, parametros que no llegan, la sesion de
 *         trabajo, una version que no abre).
 *      L. Se desplazo una PARTE del modelo (el 60 %): es un cambio; se propone descontarlo y la persona decide, solo para esa
 *         pareja de versiones.
 */
const fs = require('fs'), vm = require('vm'), cp = require('child_process'), os = require('os'), path = require('path'), http = require('http');
const { VISOR_FALSO, threeMin, b64 } = require('./pruebas-datos/autodesk-de-mentira');
const { declaracion } = require('./reporte-forma');
let fallos = 0;
const ok = (c, m) => { if (c) console.log('  OK  ' + m); else { console.log('FALLO ' + m); fallos++; } };
const leer = (f) => fs.readFileSync(f, 'utf8');
const espera = (ms) => new Promise(r => setTimeout(r, ms));
const srv = leer('server.js'), html = leer('public/index.html'), app = leer('public/js/app.js'), mod = leer('public/js/modulos.js'), cvs = leer('public/js/comparar-versiones.js');
const inn = leer('public/js/interfaz-nueva.js'), vis = leer('public/js/vistas.js'), mem = leer('public/js/memoria.js'), ses = leer('public/js/sesion.js');
const P = require('./public/js/comparar-versiones.js');

/* ------------------------------ los modelos de prueba (sus versiones) ------------------------------ */
const UID = (n) => 'aaaaaaaa-bbbb-4ccc-8ddd-' + String(n).padStart(12, '0') + '-' + n.toString(16).padStart(8, '0');   // un UniqueId de Revit
const AREA = (v) => ({ type: 3, units: 'autodesk.unit.unit:squareMeters-1.0.1', precision: 2 });
const LARGO = { type: 3, units: 'autodesk.unit.unit:meters-1.0.1', precision: 2 };
const el = (n, nombre, cat, caja, props, extra) => Object.assign({ ext: UID(n), nombre: nombre + ' [' + n + ']', cat, fam: nombre.replace(/ \w+$/, ''), tip: nombre, nivel: 'Nivel 1', caja, props }, extra || {});
const ARQ = {};
ARQ.v1 = [
  el(1001, 'Muro A', 'Muros', [0, 0, 0, 5, 0.2, 3], [['Marca', 'M-01'], ['Comentarios', 'muro de fachada'], ['Área', 15, 'Cotas', AREA()], ['Editado por', 'Ana']]),
  el(1002, 'Muro B', 'Muros', [0, 5, 0, 5, 5.2, 3], [['Marca', 'M-02']]),
  el(1003, 'Puerta P1', 'Puertas', [1, 0, 0, 2, 0.2, 2.1], [['Marca', 'P-01'], ['Ancho', 0.9, 'Cotas', LARGO]]),
  el(1004, 'Ventana V1', 'Ventanas', [3, 0, 1, 4, 0.2, 2], [['Marca', 'V-01'], ['Editado por', 'Ana']]),
  el(1005, 'Columna C1', 'Pilares estructurales', [0, 0, 0, 0.3, 0.3, 3], [['Marca', 'C-01'], ['Anfitrión', 7, 'Otros', { type: 11 }]]),
  el(1006, 'Columna C2', 'Pilares estructurales', [5, 0, 0, 5.3, 0.3, 3], [['Marca', 'C-02'], ['Interno', 'a', 'Datos', { hidden: true }]]),
  el(1007, 'Losa L1', 'Suelos', [0, 0, -0.2, 5, 5, 0], [['Marca', 'L-01'], ['Área', 25.0000000001, 'Cotas', AREA()]]),
  el(1008, 'Mueble M1', 'Mobiliario', [2, 2, 0, 3, 3, 1], [['Marca', 'MB-01']]),
  el(1009, 'Mueble M2', 'Mobiliario', [4, 4, 0, 4.5, 4.5, 1], [['Marca', 'MB-02']]),
];
const cambia = (L, n, f) => L.map(x => (x.ext === UID(n) ? f(JSON.parse(JSON.stringify(x))) : x));
const marca = (v) => (x) => { x.props = x.props.map(p => (p[0] === 'Marca' ? ['Marca', v] : p)); return x; };
ARQ.v2 = cambia(ARQ.v1, 1001, marca('M-01A')).filter(x => x.ext !== UID(1009));
ARQ.v3 = [
  el(1010, 'Muro C', 'Muros', [0, 10, 0, 5, 10.2, 3], [['Marca', 'M-03']]),
  el(1011, 'Puerta P2', 'Puertas', [3, 5, 0, 4, 5.2, 2.1], [['Marca', 'P-02']]),
  el(1012, 'Equipo E1', 'Equipo médico', [1, 1, 0, 1.5, 1.5, 1], [['Marca', 'E-01']]),
].concat(ARQ.v1.filter(x => ![UID(1008), UID(1009)].includes(x.ext)).map(x => {
  const y = JSON.parse(JSON.stringify(x)), n = parseInt(y.ext.split('-').pop(), 16);
  if (n === 1001) { y.props = y.props.map(p => (p[0] === 'Marca' ? ['Marca', 'M-01A'] : p[0] === 'Editado por' ? ['Editado por', 'Luis'] : p)); }
  if (n === 1002) y.caja = [0.5, 5, 0, 5.5, 5.2, 3];
  if (n === 1003) { y.caja = [1, 0, 0, 2.1, 0.2, 2.1]; y.props = y.props.map(p => (p[0] === 'Ancho' ? ['Ancho', 1, 'Cotas', LARGO] : p)); }
  if (n === 1004) y.props = y.props.map(p => (p[0] === 'Editado por' ? ['Editado por', 'Luis'] : p));
  if (n === 1005) y.props = y.props.map(p => (p[0] === 'Anfitrión' ? ['Anfitrión', 9, 'Otros', { type: 11 }] : p));
  if (n === 1006) y.props = y.props.map(p => (p[0] === 'Interno' ? ['Interno', 'b', 'Datos', { hidden: true }] : p));
  if (n === 1007) y.props = y.props.map(p => (p[0] === 'Área' ? ['Área', 25, 'Cotas', AREA()] : p));
  return y;
}));
// el NWD federado: identificadores de Navisworks (rutas, por ORDEN: no se conservan), geometria en un "Sólido", dos NWC
const nw = (n, nombre, cat, archivo, caja, mk) => ({ nombre: nombre + ' [' + n + ']', cat, fam: nombre, tip: nombre, nivel: 'Nivel 1', archivo, caja, solido: true, props: [['Marca', mk]] });
const conRuta = (L) => L.map((x, i) => Object.assign({}, x, { ext: '0/' + i }));
const nwC = (...a) => Object.assign(nw(...a), { solidoConCategoria: true });   // su pieza "Sólido" tambien clasificada (como un NWD que el indice clasifica por piezas)
const FED = {
  v1: conRuta([nwC(2001, 'Muro básico', 'Muros', 'ARQ-100020.nwc', [10, 0, 0, 15, 0.2, 3], 'A-1'), nw(2002, 'Muro básico', 'Muros', 'ARQ-100020.nwc', [10, 5, 0, 15, 5.2, 3], 'A-2'),
    nw(2003, 'Puerta', 'Puertas', 'ARQ-100020.nwc', [11, 0, 0, 12, 0.2, 2.1], 'A-3'), nw(3001, 'Pilar', 'Pilares estructurales', 'EST-100020.nwc', [10, 0, 0, 10.4, 0.4, 3], 'E-1'),
    nw(3002, 'Viga', 'Armazón estructural', 'EST-100020.nwc', [10, 0, 3, 15, 0.3, 3.5], 'E-2')]),
  v2: conRuta([nw(2004, 'Ventana', 'Ventanas', 'ARQ-100020.nwc', [13, 0, 1, 14, 0.2, 2], 'A-4'), nwC(2001, 'Muro básico', 'Muros', 'ARQ-100020.nwc', [10, 0, 0, 15, 0.2, 3], 'A-1b'),
    nw(2003, 'Puerta', 'Puertas', 'ARQ-100020.nwc', [11, 0, 0, 12, 0.2, 2.1], 'A-3'), nw(3001, 'Pilar', 'Pilares estructurales', 'EST-100020.nwc', [10, 0, 0, 10.4, 0.4, 3], 'E-1'),
    nw(3002, 'Viga', 'Armazón estructural', 'EST-100020.nwc', [10, 0, 3.2, 15, 0.3, 3.7], 'E-2')]),
};
// un modelo en que se desplaza una PARTE (el 60 %, 3 m): de la v1 a la v3 se mueven los muros 0-14; de la v2 a la v3, los 10-24
const DSP = { v1: [], v2: [], v3: [] };
for (let i = 0; i < 25; i++) {
  const mur = (dx) => el(4001 + i, 'Muro D', 'Muros', [i * 2 + dx, 0, 0, i * 2 + 1 + dx, 0.2, 3], [['Marca', 'D-' + i]]);
  DSP.v3.push(mur(0)); DSP.v1.push(mur(i < 15 ? -3 : 0)); DSP.v2.push(mur(i >= 10 ? -3 : 0));
}
const VID = (lin, v) => 'urn:adsk.wipprod:fs.file:vf.' + lin + '?version=' + v, LIN = (lin) => 'urn:adsk.wipprod:dm.lineage:' + lin;

(async () => {
  console.log('--- 0. Donde esta ---');
  ok(/<script src="js\/comparar-versiones\.js\?v=548"><\/script>/.test(html) && html.indexOf('js/comparar-versiones.js') > html.indexOf('js/documentos-elemento.js') &&
     html.includes('<button id="cmpVersiones" class="sm wide"') && html.includes('Comparar con una versión anterior…</button>'),
     'el visor carga comparar-versiones.js; "Comparar modelos" trae el boton "Comparar con una versión anterior…"');
  ok(inn.includes("['Analisis desde modelos', 'Comparar versiones', 'in-versiones', 'izq'],") && inn.includes("if (m === 'in-versiones') { if (typeof cvAlterna === 'function') cvAlterna(); return; }") &&
     inn.includes("if (!lee('vbim.interfaz.versiones-ofrecido', false)) {") && inn.includes("m === 'in-versiones' ? '&#8644;'") && !/'in-versiones'\]/.test(inn.slice(inn.indexOf('PERMITIDOS_VISITANTE = '), inn.indexOf('PERMITIDOS_VISITANTE = ') + 200)),
     'interfaz nueva: "Comparar versiones" en "Analisis desde modelos" (barra izquierda), aparece sola una vez; no esta entre lo permitido a los visitantes');
  ok(app.includes('function quitaModelos(lista, sinPreguntar) {') && app.includes("if (!sinPreguntar && !confirm('Quitar ' + (nombres.length === 1") &&
     app.includes("? Object.assign({}, session, { docs: session.docs.filter(d => !(d && d.cvComparacion)) }) : session;") &&
     app.includes('while (e.docs.length && session.docs[e.docs.length - 1] && session.docs[e.docs.length - 1].cvComparacion) { e.docs.pop(); e.modelos.pop(); }') &&
     app.includes("e.docs = session.docs.map(d => ({ urn: d.urn, name: d.name,") && app.includes('e.modelos = session.docs.map(d => d.name);'),
     'app.js: la version comparada no entra en la sesion guardada ni en "Llevar a calidad" (si es la ultima: los indices de conjuntos e interferencias no se corren); "Terminar" la quita con el quitar de siempre (sin preguntar)');
  ok(vis.includes('datos.docs = (session.docs || []).filter(d => !(d && d.cvComparacion)).map(d => Object.assign({ id: d.id, name: d.name, urn: d.urn,') && !vis.includes('datos.docs.pop()') && mem.includes('!it.cvComparacion && esModelo3d(it.name)') &&
     mem.includes("|| (doc && doc.cvComparacion)) continue;") && (ses.match(/if \(\(\(\(typeof session !== 'undefined' && session\) \|\| \{\}\)\.docs \|\| \[\]\)\.some\(d => d && d\.cvComparacion\)\) return;/g) || []).length === 2,
     'tampoco en las vistas guardadas (este donde este en la lista); al cargarla no pregunta por los niveles ni se le arma su mapa; y la sesion de trabajo del proyecto no se guarda con ella (ni al programarse ni al guardarse)');
  ok(cvs.includes('data-cv="descuenta">Descontarlo y comparar otra vez</button>') && cvs.includes('data-cv="sindescuento">No descontarlo</button>') &&
     cvs.includes("CV.forzarOff = q === 'descuenta' ? p.base + '>' + p.sel : '';") && cvs.includes("const p = CV.res && CV.res.par, b = p && cvBases().find(x => x.urn === p.base);") &&
     cvs.includes("!!CV.forzarOff && CV.forzarOff === b.urn + '>' + v.urn") && cvs.includes("r.par = { base: b.urn, sel: v.urn, tol: CV.tol };"),
     'comparar-versiones.js: si se desplazo una parte del modelo, propone "Descontarlo y comparar otra vez" (y "No descontarlo"), solo para esa pareja de versiones');
  ok(mod.includes('function emparejaCajas(A, B, tol, pares) {') && mod.includes('if (mejor) { usadoB.add(mejor.k); if (pares) pares.push([a, mejor]); }'),
     'modulos.js: emparejaCajas (Comparar modelos) puede anotar las parejas; sin ese argumento, igual que siempre');
  ok(srv.includes("app.get('/api/versiones', requireAuth, async (req, res) => {") && srv.includes("return res.status(403).json({ error: 'solo-miembros', mensaje: MSG_VERSIONES_VISITANTE });") &&
     srv.includes('function versionesDeItem(lista) {'), 'servidor: /api/versiones (con la sesion de Autodesk de quien pregunta), 403 al visitante');
  ok(cvs.includes("loadModels([item], true);") && cvs.includes("emparejaCajas(cA, cB, tolU, pares);") && cvs.includes("mapaDeParametro([CANON_PREFIX + n], claves)") && cvs.includes("archivoDeOrigen(tree, '')") &&
     cvs.includes("quitaModelos([i], true)") && cvs.includes("cargaVendorApp('vendor/xlsx.full.min.js'") && cvs.includes("hazFlotante(el)") && cvs.includes("labelOf(mi, id)"),
     'comparar-versiones.js reutiliza lo del visor: loadModels, el indice (mapaDeParametro), archivoDeOrigen, emparejaCajas, labelOf, quitaModelos, SheetJS y hazFlotante');
  ok(/js\/comparar-versiones\.js\?v=548/.test(html) && /js\/app\.js\?v=548/.test(html) && !/\?v=473/.test(html) && /interfaz-nueva\.css\?v=548/.test(inn), 'token de cache 474');

  console.log('--- 1. Lo puro ---');
  const u3 = P.cvInfoUrn(b64(VID('ARQV', 3)));
  ok(u3.version === 3 && u3.linaje === LIN('ARQV') && P.cvInfoUrn('').version === 0 && P.cvInfoUrn('urn:' + b64(VID('X', 12))).version === 12, 'el urn: version y archivo (linaje) de Forma');
  ok(P.cvNombreVersion('ARQ-100010.rvt', 1) === 'ARQ-100010 · v1 (comparación).rvt' && P.cvNombreVersion('AR-102110.ifc', 7) === 'AR-102110 · v7 (comparación).ifc' &&
     P.cvNombreVersion('FED.nwd', 2) === 'FED · v2 (comparación).nwd' && P.cvNombreVersion('Modelo', 2) === 'Modelo · v2 (comparación)',
     'la version comparada conserva la EXTENSION al final (el visor reconoce por ella un IFC o un NWD al emplazarlo)');
  ok(P.cvIdRevit('Muro básico [123456]') === '123456' && P.cvIdRevit('Sólido') === '' && P.cvTipoId(UID(5)) === 'revit' && P.cvTipoId('2O2Fr$t4X7Zf8NOew3FLOH') === 'ifc' && P.cvTipoId('0/1/2') === 'ruta' && P.cvTipoId('') === '',
     'el Id de Revit del nombre; los identificadores de Revit (UniqueId), IFC (GlobalId) y Navisworks (rutas)');
  ok(P.cvTipoId(UID(5) + '/' + UID(6)) === 'revit' && P.cvTipoId(UID(5) + '/x') === 'otro' && P.cvTipoId('12345') === 'otro' && P.cvTipoId('0/12') === 'ruta' && P.cvTipoId('a/b') === 'otro' && P.cvTipoId('/0/1') === 'otro',
     '   el de un elemento de un vinculo de Revit (UniqueId del vinculo / del elemento) tambien es de Revit; un numero suelto no es una ruta');
  const pr = (n, v, t, x) => Object.assign({ displayName: n, displayValue: v, displayCategory: t || 'Datos', type: 20, hidden: false }, x || {});
  ok(P.cvIgnora(pr('parent', 5, '__parent__')) && P.cvIgnora(pr('Ref', 3, 'Otros', { type: 11 })) && P.cvIgnora(pr('x', 'y', 'Datos', { hidden: true })) && P.cvIgnora(pr('Editado por', 'Ana')) && P.cvIgnora(pr('Edited by', 'Ana')) &&
     !P.cvIgnora(pr('Marca', 'M-1')) && !P.cvIgnora(pr('Área', 3, 'Cotas', { type: 3 })),
     'no cuentan: las pestanas internas, las ocultas, las referencias a otro elemento (DbKey) y "Editado por"; si cuentan las demas');
  ok(P.cvValor(pr('Área', 12.345678, 'Cotas', { type: 3, units: 'autodesk.unit.unit:squareMeters-1.0.1', precision: 2 })).s === '12,35 m²' && P.cvValor(pr('Ancho', 0.9, 'Cotas', LARGO)).s === '0,90 m' && P.cvValor(pr('Marca', 3)).s === '3' && P.cvFijo(-0.001, 2) === '0,00' &&
     P.cvValor(pr('Marca', '  M-1 ')).r === 'M-1' && P.cvValor(pr('x', '')).r === '' && P.cvValor(pr('n', 3, 'D', { type: 2 }), () => '3 piezas').s === '3 piezas' && P.cvUnidad('ft') === 'ft' && P.cvUnidad('autodesk.unit.unit:cubicMeters-1.0.1') === 'm³',
     'los valores para mostrar: con coma decimal y su unidad (o con el formateador del visor de Autodesk, si lo hay)');
  const mA = P.cvMapaProps([pr('Marca', 'M-1'), pr('Área', 12.5000000001, 'Cotas', { type: 3 }), pr('parent', 5, '__parent__', { type: 11 }), pr('Editado por', 'Ana'), pr('Ref', 33, 'Otros', { type: 11 }), pr('Comentarios', '')]);
  const mB = P.cvMapaProps([pr('Marca', 'M-2'), pr('Área', 12.5, 'Cotas', { type: 3 }), pr('parent', 9, '__parent__', { type: 11 }), pr('Editado por', 'Luis'), pr('Ref', 44, 'Otros', { type: 11 }), pr('Nuevo', 'abc')]);
  const cAB = P.cvCambiosProps(mB, mA);
  ok(cAB.length === 2 && cAB[0].p === 'Marca' && cAB[0].antes === 'M-1' && cAB[0].ahora === 'M-2' && cAB[1].p === 'Nuevo' && cAB[1].antes === '' && cAB[1].ahora === 'abc',
     'los parametros que cambiaron (antes -> ahora): no cuenta lo interno, ni "Editado por", ni el ruido de la coma flotante (12,5000000001), ni vacio contra ausente');
  const rep3 = (vals) => P.cvMapaProps(vals.map(v => pr('Material', v)));
  const rN = (vals) => P.cvMapaProps(vals.map(v => pr('Área', v, 'Cotas', { type: 3 })));
  ok(P.cvCambiosProps(rep3(['A', 'C', 'B']), rep3(['B', 'A', 'C'])).length === 0 && P.cvCambiosProps(rN([12.5000000001, 3]), rN([3, 12.5])).length === 0 &&
     P.cvCambiosProps(rep3(['A', 'B']), rep3(['A', 'C'])).length === 1 && P.cvCambiosProps(rep3(['A', 'B']), rep3(['A', 'C']))[0].antes === 'A | C',
     'una propiedad que viene varias veces: el orden no inventa un cambio y sus numeros conservan la tolerancia');
  ok(P.cvCambioGeo([0, 0, 0, 1, 1, 1], [0, 0, 0, 1, 1, 1], 0.01, null) === null && P.cvCambioGeo([0, 0, 0, 1.005, 1, 1], [0, 0, 0, 1, 1, 1], 0.01, null) === null &&
     (() => { const g = P.cvCambioGeo([0.5, 0, 0, 1.5, 1, 1], [0, 0, 0, 1, 1, 1], 0.01, null); return g && g.mov && !g.tam && g.dist === 0.5; })() &&
     (() => { const g = P.cvCambioGeo([0, 0, 0, 2, 1, 1], [0, 0, 0, 1, 1, 1], 0.01, null); return g && g.tam && g.mov && g.sn[0] === 2 && g.sv[0] === 1; })(),
     'la geometria: igual dentro de la tolerancia; se movio; cambio de tamano');
  const desp = []; for (let i = 0; i < 40; i++) desp.push([[i + 10, 0, 0, i + 11, 1, 1], [i, 0, 0, i + 1, 1, 1]]);
  desp.push([[100, 0, 0, 101, 1, 1], [50, 0, 0, 51, 1, 1]]);
  const off = P.cvDesplazamientoComun(desp, 0.01);
  const ala = []; for (let i = 0; i < 50; i++) ala.push(i < 30 ? [[i + 2, 0, 0, i + 3, 1, 1], [i, 0, 0, i + 1, 1, 1]] : [[i, 0, 0, i + 1, 1, 1], [i, 0, 0, i + 1, 1, 1]]);
  const offAla = P.cvDesplazamientoComun(ala, 0.01);
  const pocos = []; for (let i = 0; i < 50; i++) pocos.push(i < 20 ? [[i + 2, 0, 0, i + 3, 1, 1], [i, 0, 0, i + 1, 1, 1]] : [[i, 0, 0, i + 1, 1, 1], [i, 0, 0, i + 1, 1, 1]]);
  ok(off && off.x === 10 && off.y === 0 && off.parte > 0.97 && P.cvUsaDesplazamiento(off) && P.cvCambioGeo(desp[3][0], desp[3][1], 0.01, off) === null && P.cvCambioGeo(desp[40][0], desp[40][1], 0.01, off) !== null && P.cvDesplazamientoComun(desp.slice(0, 5), 0.01) === null,
     'si la version vieja quedo desplazada en conjunto (otro punto base: el 98 %), se descuenta: solo cambia lo que de verdad se movio');
  ok(offAla && offAla.x === 2 && Math.abs(offAla.parte - 0.6) < 1e-9 && !P.cvUsaDesplazamiento(offAla) && P.cvUsaDesplazamiento(offAla, true) && P.cvDesplazamientoComun(pocos, 0.01) === null && !P.cvUsaDesplazamiento(null, true),
     '   si se movio media obra (30 de 50 elementos, 2 m), eso es un cambio: no se descuenta solo; se propone (y lo decide la persona). Si se movio menos de la mitad, ni se propone');
  const ladoDe = (L, cats) => L.map((x, i) => ({ id: i + 1, k1: x.ext, k2: (x.archivo || '') + '#' + P.cvIdRevit(x.nombre), cat: x.cat }));
  const iR = P.cvEligeIdentidad(ladoDe(ARQ.v3), ladoDe(ARQ.v1));
  ok(iR.modo === 'ext' && iR.estables === true && iR.pares.length === 7 && iR.soloA.length === 3 && iR.soloB.length === 2, 'un RVT: por el identificador de Revit (externalId), aunque el dbId cambie (' + iR.modo + ', ' + iR.pares.length + ' parejas)');
  const iN = P.cvEligeIdentidad(ladoDe(FED.v2), ladoDe(FED.v1));
  ok(iN.modo === 'rid' && iN.pares.length === 4 && iN.soloA.length === 1 && iN.soloB.length === 1 && iN.pares.every(([a, b]) => a.k2 === b.k2),
     'un NWD con rutas de Navisworks que no se conservan: por el Id de Revit del nombre y su archivo de origen (' + iN.modo + ')');
  // una ruta de Navisworks es POSICIONAL: un muro insertado al principio corre a todos los de despues (de la misma categoria)
  const muros = (ids) => ids.map((n, i) => ({ id: i + 1, k1: '0/0/' + i, k2: 'ARQ.nwc#' + n, cat: 'Muros' }));
  const v1m = [], v2m = [9999]; for (let n = 2101; n <= 2112; n++) { v1m.push(n); v2m.push(n); }
  const iP = P.cvEligeIdentidad(muros(v2m), muros(v1m));
  ok(iP.modo === 'rid' && iP.soloA.length === 1 && iP.soloA[0].k2 === 'ARQ.nwc#9999' && iP.soloB.length === 0 && iP.pares.every(([a, b]) => a.k2 === b.k2),
     '   un muro insertado delante de otros 12 (misma categoria): por el Id de Revit, 1 nuevo y nada corrido (la ruta de Navisworks emparejaria cada muro con su vecino)');
  ok(P.cvEligeIdentidad(muros(v1m), muros(v1m)).modo === 'rid', '   aunque las rutas de Navisworks no se hayan corrido, manda el Id de Revit (nunca la ruta)');
  // identificadores estables que no son de Revit ni IFC (otro traductor) y un Id de Revit que se repite (vinculos sin archivo de origen): el externalId
  const otros = (L, rep, cambiaK1) => L.map((x, i) => { const n = P.cvIdRevit(x.nombre); return { id: i + 1, k1: (cambiaK1 && i % 2 ? 'F-' : 'E-') + n, k2: '#' + (rep.includes(n) ? 1 : n), cat: x.cat }; });
  const iO = P.cvEligeIdentidad(otros(ARQ.v3, ['1001', '1002', '1003']), otros(ARQ.v1, ['1001', '1002', '1003']));
  ok(iO.modo === 'ext' && iO.estables === false && iO.pares.length === 7 && iO.pares.every(([a, b]) => a.k1 === b.k1),
     '   identificadores de otro traductor (estables) y un Id de Revit que se repite: por el externalId, que empareja mas (' + iO.modo + ', ' + iO.pares.length + ' parejas)');
  const iO2 = P.cvEligeIdentidad(otros(ARQ.v3, []), otros(ARQ.v1, [], true));
  ok(iO2.modo === 'rid' && iO2.pares.length === 7, '   y si el externalId empareja menos que el Id de Revit (se regenero en la mitad), por el Id de Revit (' + iO2.modo + ', ' + iO2.pares.length + ')');
  // un identificador POSICIONAL (un numero por orden) y un muro insertado delante: emparejaria cada muro con su vecino; lo delata el Id de Revit
  const posic = (ids) => ids.map((n, i) => ({ id: i + 1, k1: String(i), k2: 'ARQ#' + n, cat: 'Muros' }));
  const iQ = P.cvEligeIdentidad(posic(v2m), posic(v1m));
  ok(iQ.modo === 'rid' && iQ.soloA.length === 1 && iQ.soloA[0].k2 === 'ARQ#9999' && iQ.pares.every(([a, b]) => a.k2 === b.k2),
     '   un externalId posicional (que empata con el Id de Revit) pero lo contradice en cada pareja: manda el Id de Revit (' + iQ.modo + ')');
  // un IFC exportado con los GlobalId REGENERADOS: identificadores estables que no emparejan nada -> por la geometria
  const guid = (i, s) => { const c = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_$'; let o = '', x = i * 7919 + s * 104729; for (let j = 0; j < 22; j++) { o += c[x % 64]; x = Math.floor(x / 3) + j * 31 + s; } return o; };
  const ifcR = (s) => { const L = []; for (let i = 0; i < 30; i++) L.push({ id: i + 1, k1: guid(i, s), k2: '', cat: 'Muros' }); return L; };
  const iI = P.cvEligeIdentidad(ifcR(1), ifcR(2));
  ok(P.cvTipoId(guid(3, 1)) === 'ifc' && iI.modo === 'geo', '   un IFC con los GlobalId regenerados (no empareja ninguno): por la geometria, no "todo nuevo y todo eliminado" (' + iI.modo + ')');
  ok(/identificador de Autodesk/.test(P.cvTextoIdentidad('ext', 0.8, false)) && /identificador de Revit\/IFC/.test(P.cvTextoIdentidad('ext', 0.8, true)),
     '   la ventana dice que identificador uso (de Revit/IFC, o de Autodesk si no es de esos)');
  const vinc = (L) => L.map((x, i) => ({ id: i + 1, k1: UID(77) + '/' + x.ext, k2: '#' + P.cvIdRevit(x.nombre), cat: x.cat }));
  const iV = P.cvEligeIdentidad(vinc(ARQ.v3), vinc(ARQ.v1));
  ok(iV.modo === 'ext' && iV.estables === true && iV.pares.length === 7, '   los elementos de un vinculo de Revit (UniqueId compuesto): por el identificador de Revit');
  const sinIds = (L, d) => L.map((x, i) => ({ id: i + 1, k1: 'p' + i, k2: '', cat: 'X' + ((i + d) % 3) }));   // rutas que, en la otra version, son de OTRO elemento
  const iG = P.cvEligeIdentidad(sinIds(ARQ.v3, 0), sinIds(ARQ.v1, 1));
  ok(iG.modo === 'geo' && P.cvTextoIdentidad('geo').indexOf('geometría') >= 0 && P.cvTextoIdentidad('ext', 0.9).indexOf('90 %') >= 0, 'sin identificadores que valgan: por la geometria (como "Comparar modelos")');
  const rep = P.cvEmparejaClave([{ k1: 'a' }, { k1: 'a' }, { k1: 'b' }], [{ k1: 'a' }, { k1: 'b' }], 'k1');
  ok(rep.pares.length === 1 && rep.soloA.length === 2 && rep.repetidas === 2, 'una clave repetida en una version no empareja (no se sabe cual es cual)');
  const E = [{ e: 'nuevo', cat: 'Muros', nom: 'Muro C [1010]' }, { e: 'eliminado', cat: 'Mobiliario', nom: 'Mueble M1 [1008]' }, { e: 'modificado', cat: 'Muros', nom: 'Muro A [1001]', c: [{ t: 'Datos de identidad', p: 'Marca', antes: 'M-01', ahora: 'M-01A' }] },
    { e: 'modificado', cat: 'Puertas', nom: 'Puerta P1 [1003]', g: { mov: true, tam: true, dist: 0.05, d: [0.05, 0, 0], sn: [1.1, 0.2, 2.1], sv: [1, 0.2, 2.1] }, c: [{ t: 'Cotas', p: 'Ancho', antes: '0,9 m', ahora: '1 m' }] },
    { e: 'igual', cat: 'Ventanas', nom: 'Ventana V1 [1004]' }];
  const R = P.cvResumen(E);
  ok(R.tot.nuevo === 1 && R.tot.eliminado === 1 && R.tot.modificado === 2 && R.tot.igual === 1 && R.tot.geo === 1 && R.tot.par === 2 && R.porCat[0].cat === 'Muros' && R.porPar.length === 2 && R.porPar.some(p => p.p === 'Marca (Datos de identidad)'),
     'el resumen: por estado, por categoria (lo que mas cambio primero) y por parametro');
  ok(P.cvFiltra(E, {}).length === 4 && P.cvFiltra(E, { e: 'igual' }).length === 1 && P.cvFiltra(E, { cat: 'Muros' }).length === 2 && P.cvFiltra(E, { par: 'Ancho (Cotas)' }).length === 1 && P.cvFiltra(E, { q: 'mueble' }).length === 1,
     'los filtros: estado, categoria, parametro y busqueda (sin estado: todo lo que cambio)');
  const R2 = P.cvResumen(E.concat([{ e: 'sinver', cat: 'Muros', nom: 'Muro X [1]', sinLeer: true }]));
  const H2 = P.cvHojas(E.concat([{ e: 'sinver', cat: 'Muros', nom: 'Muro X [1]', sinLeer: true }]), {});
  ok(R2.tot.sinver === 1 && R2.tot.igual === 1 && P.cvFiltra(E.concat([{ e: 'sinver', cat: 'Muros', nom: 'Muro X [1]' }]), {}).length === 5 && H2.cambios.some(f => f[0] === 'Sin verificar' && /no se pudieron leer/.test(f[11])) &&
     H2.resumen.some(f => /^Sin verificar/.test(f[0]) && f[1] === 1),
     'lo que esta en las dos pero cuyos parametros Autodesk no entrego: "Sin verificar" (no "Sin cambios"), tambien en el Excel');
  const H = P.cvHojas(E, { modelo: 'ARQ.rvt', vNueva: 'v3', vVieja: 'v1', tol: 1, esc: 1 });
  ok(H.resumen.some(f => f[0] === 'Nuevos' && f[1] === 1) && H.cambios.length === 5 && H.cambios[0][0] === 'Estado' && H.parametros.length === 3 && H.parametros[0][6] === 'Antes (v1)' && H.parametros.some(f => f[5] === 'Ancho' && f[6] === '0,9 m' && f[7] === '1 m'),
     'el Excel: Resumen, Cambios (uno por elemento que cambio) y Parametros (uno por cada cambio, antes y ahora)');
  ok(H.resumen.some(f => /^Desplazamiento descontado/.test(f[0]) && f[1] === 'ninguno') && !H.resumen.some(f => /detectado/.test(f[0] || '')) &&
     P.cvHojas(E, { desplazamiento: '3,00 m (x 3,00 · y 0,00 · z 0,00 m)' }).resumen.some(f => /^Desplazamiento descontado/.test(f[0]) && /^3,00 m/.test(f[1])) &&
     P.cvHojas(E, { detectado: '2,00 m (x 2,00 · y 0,00 · z 0,00 m); lo comparte el 60 %' }).resumen.some(f => /detectado y NO descontado/.test(f[0]) && /60 %/.test(f[1])),
     '   el Resumen dice si se desconto un desplazamiento de la version antigua (y cual), o si se detecto uno y no se desconto');
  // la lista del servidor
  const S = { Buffer, String }; vm.createContext(S);
  vm.runInContext(declaracion(srv, 'versionesDeItem'), S);
  const VI = vm.runInContext('versionesDeItem', S);
  const lista = VI([{ id: VID('X', 1), attributes: { versionNumber: 1, displayName: 'X.rvt', createTime: '2026-09-01T10:00:00Z', createUserName: 'Ana', storageSize: 1000 }, relationships: { derivatives: { data: { id: 'd1' } } } },
    { id: VID('X', 3), attributes: { versionNumber: 3, createTime: '2026-10-01T10:00:00Z' }, relationships: {} }, { id: '', attributes: { versionNumber: 2 } }, { id: VID('X', 2), attributes: {} }]);
  ok(lista.length === 2 && lista[0].version === 3 && lista[0].conVista === false && lista[1].version === 1 && lista[1].conVista === true && lista[1].urn === b64(VID('X', 1)) && lista[1].autor === 'Ana' && lista[1].tamano === 1000,
     'el servidor: las versiones de la mas nueva a la mas antigua, con el urn que abre el visor (el id de la version en base64) y si tienen vista en Autodesk');

  console.log('--- 2. El servidor real ---');
  const VERS = (lin, nombre, n, sinVista) => { const out = []; for (let v = n; v >= 1; v--) out.push({ type: 'versions', id: VID(lin, v), attributes: { versionNumber: v, displayName: nombre, createTime: '2026-' + String(6 + v).padStart(2, '0') + '-1' + v + 'T15:00:00.000Z', createUserName: v % 2 ? 'Ana Ruiz' : 'Luis Paz', storageSize: 1048576 * (10 + v) },
    relationships: (sinVista || []).includes(v) ? {} : { derivatives: { data: { type: 'derivatives', id: b64(VID(lin, v)) } } } }); return out; };
  const APSV = { ['/data/v1/projects/b.p1/items/' + LIN('ARQV') + '/versions']: VERS('ARQV', 'ARQ-100010.rvt', 4, [4]), ['/data/v1/projects/b.p1/items/' + LIN('FEDV') + '/versions']: VERS('FEDV', 'FED-100020.nwd', 2),
    ['/data/v1/projects/b.p1/items/' + LIN('DSPV') + '/versions']: VERS('DSPV', 'DSP-100030.rvt', 3) };
  const pedidosAps = [];
  const aps = http.createServer((req, res2) => {
    req.resume(); req.on('end', () => {
      const u = decodeURIComponent(req.url.split('?')[0]);
      pedidosAps.push({ u, aut: req.headers.authorization || '' });
      const j = (x, c) => { res2.writeHead(c || 200, { 'Content-Type': 'application/json' }); res2.end(JSON.stringify(x)); };
      if (u === '/project/v1/hubs') return j({ data: [{ type: 'hubs', id: 'b.h1', attributes: { name: 'GHEMET' } }], links: {} });
      if (u === '/project/v1/hubs/b.h1/projects') return j({ data: [{ type: 'projects', id: 'b.p1', attributes: { name: '100017-E.S. SECHURA' } }], links: {} });
      if (APSV[u]) return j({ data: APSV[u], links: {} });
      j({ errors: [{ detail: 'no existe en el APS de mentira' }] }, 404);
    });
  });
  await new Promise(r0 => aps.listen(0, '127.0.0.1', r0));
  const datos = fs.mkdtempSync(path.join(os.tmpdir(), 'v406-')), puerto = 43200 + Math.floor(Math.random() * 90), B = 'http://127.0.0.1:' + puerto;
  const env = Object.assign({}, process.env, { PORT: String(puerto), DATOS_DIR: datos, HORA_CIERRE: '24', HORA_APERTURA: '0', ADMIN_USER: 'admin', ADMIN_PASS: 'clave-de-prueba', PRUEBA_SESION: '1',
    APS_API_BASE: 'http://127.0.0.1:' + aps.address().port, VISITANTE_USUARIO: 'visita.prueba', VISITANTE_CLAVE: 'ClaveVisita123', LMV_VERSION: '7.99' });
  delete env.GH_TOKEN; delete env.GH_REPO; delete env.DATOS_CLAVE; delete env.VISOR_ACCESO;
  const envoltorio = path.join(process.cwd(), '_srv-prueba-v406.js');
  fs.writeFileSync(envoltorio, srv.replace("const API_BASE = 'https://developer.api.autodesk.com';", "const API_BASE = process.env.APS_API_BASE || 'https://developer.api.autodesk.com';"));
  const pr2 = cp.spawn(process.execPath, [envoltorio], { env, cwd: process.cwd() }); let log = ''; pr2.stdout.on('data', t => { log += t; }); pr2.stderr.on('data', t => { log += t; });
  const jar = {};
  const galleta = (quien) => Object.entries(jar[quien] || {}).map(([k, v]) => k + '=' + v).join('; ');
  const pide = (quien, m, rt, cuerpo, extra) => new Promise((resv) => { const q = http.request({ host: '127.0.0.1', port: puerto, path: rt, method: m, timeout: 15000, headers: Object.assign({ Accept: 'application/json' }, jar[quien] ? { Cookie: galleta(quien) } : {}, cuerpo != null ? { 'Content-Type': 'application/json' } : {}, extra || {}) }, (x) => {
    let b = ''; x.on('data', t => { b += t; }); x.on('end', () => { for (const v of x.headers['set-cookie'] || []) { const par = v.split(';')[0], i = par.indexOf('='); const o = jar[quien] = jar[quien] || {}; if (/expires=Thu, 01 Jan 1970/i.test(v) || par.slice(i + 1) === '') delete o[par.slice(0, i)]; else o[par.slice(0, i)] = par.slice(i + 1); } let j = null; try { j = JSON.parse(b); } catch (e) {} resv({ s: x.statusCode, j, b, h: x.headers }); }); });
    q.on('error', () => resv({ s: 0, h: {}, b: '' })); q.on('timeout', () => { q.destroy(); resv({ s: 0, h: {}, b: '' }); }); if (cuerpo != null) q.write(JSON.stringify(cuerpo)); q.end(); });
  let listo = false; for (let i = 0; i < 80 && !listo; i++) { await espera(400); listo = (await pide('x', 'GET', '/acceso')).s === 200; }
  ok(listo, 'el servidor arranca'); if (!listo) console.log(log.slice(-1500));
  const qv = (lin) => '/api/versiones?proyecto=b.p1&item=' + encodeURIComponent(LIN(lin));
  if (listo) {
    await pide('adm', 'POST', '/api/acceso/admin', { usuario: 'admin', clave: 'clave-de-prueba' });
    await pide('adm', 'POST', '/api/__prueba/sesion-autodesk', { token: 'tk-a', nombre: 'Erick' });
    await pide('vis', 'POST', '/api/acceso/entrar', { codigo: 'visita.prueba', clave: 'ClaveVisita123', tipo: 'visitante' });
    await pide('vis', 'POST', '/api/__prueba/sesion-autodesk', { token: 'tk-v', nombre: 'Visitante' });
    await pide('adm', 'POST', '/api/acceso/invitar', { correo: 'nora@anin.gob.pe', nombre: 'Nora', clave: 'Clave-Nora-1' });
    await pide('mie', 'POST', '/api/acceso/entrar', { codigo: 'nora@anin.gob.pe', clave: 'Clave-Nora-1' });
    await pide('mie', 'POST', '/api/__prueba/sesion-autodesk', { token: 'tk-m', nombre: 'Nora' });
    await pide('adm', 'POST', '/api/acceso/invitar', { correo: 'dora@anin.gob.pe', nombre: 'Dora', clave: 'Clave-Dora-1' });   // (L: su ultimo federado es el suyo)
    await pide('pas', 'POST', '/api/acceso/admin', { usuario: 'admin', clave: 'clave-de-prueba' });   // con su pase, SIN sesion de Autodesk
    const a = await pide('adm', 'GET', qv('ARQV')), m = await pide('mie', 'GET', qv('ARQV'));
    const av = (a.j && a.j.versiones) || [];
    ok(a.s === 200 && av.map(v => v.version).join(',') === '4,3,2,1' && av[0].conVista === false && av[1].conVista === true && av[1].urn === b64(VID('ARQV', 3)) && av[1].autor === 'Ana Ruiz' && av[1].tamano === 13 * 1048576 && /^2026-09-13/.test(av[1].fecha),
       'el administrador: las 4 versiones de ARQ, de la mas nueva a la mas antigua (la v4 aun sin vista en Autodesk), con su urn, fecha, autor y peso');
    ok(pedidosAps.some(p => p.u === '/data/v1/projects/b.p1/items/' + LIN('ARQV') + '/versions' && p.aut === 'Bearer tk-a'), '   se las pide a Autodesk con la sesion de Autodesk de quien pregunta');
    ok(m.s === 200 && ((m.j && m.j.versiones) || []).length === 4, 'un miembro, tambien');
    const v = await pide('vis', 'GET', qv('ARQV')), sin = await pide('pas', 'GET', qv('ARQV')), mal1 = await pide('adm', 'GET', '/api/versiones?proyecto=b.p1&item=nada'), mal2 = await pide('adm', 'GET', '/api/versiones?item=' + encodeURIComponent(LIN('ARQV')));
    const nf = await pide('adm', 'GET', qv('NOEXISTE'));
    ok(v.s === 403 && v.j && v.j.error === 'solo-miembros' && /no esta disponible para visitantes/.test(v.j.mensaje), 'el visitante: 403 (no tiene ese componente)');
    ok(sin.s === 401 && mal1.s === 400 && mal2.s === 400 && nf.s === 404 && nf.j && nf.j.error === 'no-encontrado', 'sin sesion de Autodesk, 401; sin proyecto o con un archivo que no es de Forma, 400; un archivo que Autodesk no encuentra, 404 (' + [sin.s, mal1.s, mal2.s, nf.s].join(', ') + ')');
  }

  console.log('--- 3. El visor real en un navegador ---');
  const tres = threeMin();
  if (!tres) { console.log('FALTA three.js r71 para la biblioteca de mentira (sin red a npm)'); fallos++; }
  let R3 = null;
  const xlsx = path.join(datos, 'comparacion.xlsx');
  if (listo && tres) {
    const libRuta = path.join(datos, 'viewer3D.min.js'); fs.writeFileSync(libRuta, tres + '\n;\n' + VISOR_FALSO);
    const opc = { modelosPrueba: [], goteo: { clave: 'vf.ARQV?version=2', ms: 2500, paso: 250 }, docFalla: ['vf.ARQV?version=9'] };   // la v2 llega despacio; la "v9" no abre
    for (const v of ['v1', 'v2', 'v3']) opc.modelosPrueba.push({ clave: 'vf.ARQV?version=' + v.slice(1), nombre: 'ARQ-100010.rvt', elementos: ARQ[v] });
    for (const v of ['v1', 'v2']) opc.modelosPrueba.push({ clave: 'vf.FEDV?version=' + v.slice(1), nombre: 'FED-100020.nwd', elementos: FED[v] });
    for (const v of ['v1', 'v2', 'v3']) opc.modelosPrueba.push({ clave: 'vf.DSPV?version=' + v.slice(1), nombre: 'DSP-100030.rvt', elementos: DSP[v] });
    const ses = (lin, nombre, v) => JSON.stringify({ project: '100017-E.S. SECHURA', docs: [{ id: LIN(lin), name: nombre, urn: b64(VID(lin, v)), project: '100017-E.S. SECHURA', proj: 'b.p1' }],
      nav: { hub: 'b.h1', project: 'b.p1', projectName: '100017-E.S. SECHURA' } });
    const CAP = process.env.CAPTURAS_V406 || '';
    fs.writeFileSync(path.join(datos, 'conf.json'), JSON.stringify({ B, LIB: libRuta, OPC: opc, SES_ARQ: ses('ARQV', 'ARQ-100010.rvt', 3), SES_FED: ses('FEDV', 'FED-100020.nwd', 2), SES_DSP: ses('DSPV', 'DSP-100030.rvt', 3), CAP, XLSX: xlsx,
      U: { v1: b64(VID('ARQV', 1)), v2: b64(VID('ARQV', 2)), v3: b64(VID('ARQV', 3)), v4: b64(VID('ARQV', 4)), v9: b64(VID('ARQV', 9)), f1: b64(VID('FEDV', 1)), f2: b64(VID('FEDV', 2)), d1: b64(VID('DSPV', 1)), d2: b64(VID('DSPV', 2)) }, U3D: b64(VID('DSPV', 3)), LIN_D: LIN('DSPV'), VU: 'visita.prueba', VC: 'ClaveVisita123' }));
    fs.writeFileSync(path.join(datos, 'v.py'), String.raw`from playwright.sync_api import sync_playwright
import json,sys,time
C=json.load(open(sys.argv[1])); B=C["B"]; LIB=open(C["LIB"]).read(); CAP=C.get("CAP") or ""; U=C["U"]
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
def prepara(ctx):
  ctx.add_init_script("window.__visorFalsoOpciones = " + json.dumps(C["OPC"]) + ";")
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
LISTO="() => typeof models !== 'undefined' && models.length > 0 && typeof indiceEnMarcha !== 'undefined' && !indiceEnMarcha && document.getElementById('busy').classList.contains('hidden')"
HECHO="() => window.__compararVersiones && __compararVersiones.CV.estado === 'hecho' && !!__compararVersiones.CV.res"
ESTADO=r"""() => { const X = __compararVersiones, CV = X.CV, r = CV.res;
  const nom = (m) => { const i = models.indexOf(m); return i >= 0 ? modelInfo[i].name : null; };
  const ss = JSON.parse(localStorage.getItem('visor_session') || 'null');
  return { estado: CV.estado, error: CV.error, modelos: models.length, vistaPedida: session.docs.map(d => d.vistaNombre || ''), vistasM: modelInfo.map(x => x.vista || ''), nombres: modelInfo.map(x => x.name), docs: session.docs.map(d => d.name), comparada: session.docs.filter(d => d.cvComparacion).map(d => d.urn),
    guardada: ss ? ss.docs.map(d => d.urn) : null, vistas: viCaptura().docs.map(d => d.urn), calidad: estadoActual().docs.map(d => d.urn),
    tot: r ? r.resumen.tot : null, ident: r ? r.ident.modo : null, porCat: r ? r.resumen.porCat : null, porPar: r ? r.resumen.porPar : null, nuevo: nom(CV.mN), viejo: nom(CV.mV), vN: CV.vN && CV.vN.version, vV: CV.vV && CV.vV.version,
    off: r && r.off ? [Math.round(r.off.x * 1000) / 1000, r.off.parte] : null, offCand: r && r.offCand ? [Math.round(r.offCand.x * 1000) / 1000, r.offCand.parte] : null, offForzado: r ? !!r.offForzado : null,
    elems: r ? r.elems.map(x => [x.e, x.nom, x.cat, x.n, x.v, x.g ? (x.g.mov ? 'mov' : '') + (x.g.tam ? 'tam' : '') : '', (x.c || []).map(c => c.p + ':' + c.antes + '>' + c.ahora).join('|'), x.ext, x.rid]) : [] }; }"""
TXT="() => document.getElementById('cvVentana').innerText.replace(/\\s+/g, ' ')"
LISTA_V="() => { const CV = window.__compararVersiones && __compararVersiones.CV; return !!CV && CV.estado === 'hecho' && !!CV.res && !!CV.vV && CV.vV.version === %d && !CV.enCurso && %s; }"
with sync_playwright() as p:
  b=p.chromium.launch()
  # ================= A. Erick abre ARQ (v3) y lo compara con la v1 =================
  ctx=b.new_context(viewport={"width":1440,"height":900}, accept_downloads=True); prepara(ctx)
  ctx.request.post(B+"/api/acceso/admin", data={"usuario":"admin","clave":"clave-de-prueba"})
  ctx.request.post(B+"/api/__prueba/sesion-autodesk", data={"token":"tk-a","nombre":"Erick"})
  pg=pagina(ctx, "A")
  try:
    pg.goto(B+"/acceso"); pg.evaluate("s => localStorage.setItem('visor_session', s)", C["SES_ARQ"])
    pg.goto(B+"/?interfaz=nueva")   # (como "Volver al visor": reabre el modelo guardado)
    R["A0t"]=espera(pg, LISTO, 60000); pg.wait_for_timeout(800)
    R["A0"]=pg.evaluate("""() => { const b = document.querySelector('#modulos .mod[data-m="in-versiones"]'); return { boton: !!b, visible: !!b && !b.classList.contains('in-fuera') && getComputedStyle(b).display !== 'none', texto: b ? b.innerText : '', modelos: models.length,
      nombre: modelInfo[0] && modelInfo[0].name, ofrecido: localStorage.getItem('vbim.interfaz.versiones-ofrecido'), cat: (props.byParam.get(CANON_PREFIX + 'Categoria') || new Map()).size,
      gris: !!b && b.classList.contains('modoff'), lista: localStorage.getItem('visor.modulos.disponibles') }; }""")
    pg.click('#modulos .mod[data-m="in-versiones"]')
    R["A1t"]=espera(pg, "() => { const s = document.querySelector('#cvVentana [data-cv=\"version\"]'); return s && !s.disabled && s.options.length === 4; }", 20000)
    R["A1"]=pg.evaluate("""() => { const w = document.getElementById('cvVentana'), s = w.querySelector('[data-cv="version"]');
      return { visible: !w.classList.contains('hidden'), flot: w.dataset.flotante, resize: w.style.resize, arrastre: !!w.querySelector('[data-arrastre]'), sel: s.value,
        ops: [...s.options].map(o => [o.value, o.disabled, o.textContent]), base: w.querySelector('[data-cv="base"]').value, excel: w.querySelector('[data-cv="excel"]').disabled, ayuda: /qué vas a ver/i.test(w.innerText) && /UniqueId/.test(w.innerText) }; }""")
    foto(pg, "v1.405-ventana.png")
    # v1.415: si el archivo del componente NO cargo (cache vieja, script caido), el clic lo DICE en vez de no hacer nada
    pg.evaluate("() => { window.__cvGuardado = window.cvAlterna; delete window.cvAlterna; }")
    pg.click('#modulos .mod[data-m="in-versiones"]'); pg.wait_for_timeout(300)
    R["A1silencio"]=[d[1] for d in R["dialogos"] if d[0]=="A"][-1:]
    pg.evaluate("() => { window.cvAlterna = window.__cvGuardado; window.__cvG2 = window.cvAlterna; window.cvAlterna = () => { throw new Error('se rompio adrede'); }; }")
    pg.click('#modulos .mod[data-m="in-versiones"]'); pg.wait_for_timeout(300)
    R["A1rota"]=[d[1] for d in R["dialogos"] if d[0]=="A"][-1:]
    pg.evaluate("() => { window.cvAlterna = window.__cvG2; }")
    pg.select_option('#cvVentana [data-cv="version"]', U["v1"])
    pg.click('#cvVentana [data-cv="compara"]')
    R["A2t"]=espera(pg, HECHO, 90000)
    R["A2"]=pg.evaluate(ESTADO)
    R["A2mitad"]=pg.evaluate("() => { const d = session.docs; session.docs = [d[1], d[0]]; let r = null; try { r = viCaptura().docs.map(x => x.urn); } finally { session.docs = d; } return r; }")
    R["A2tema"]=pg.evaluate("() => { const L = window.__visorFalso.tema, mN = __compararVersiones.CV.mN.id, mV = __compararVersiones.CV.mV.id; return { n: L.length, porModelo: L.map(x => [x[0], x[1] ? x[1].map(v => Math.round(v * 100) / 100).join(',') : '', x[2] === mN ? 'N' : x[2] === mV ? 'V' : String(x[2])]) }; }")
    R["A2ui"]=pg.evaluate("""() => { const w = document.getElementById('cvVentana'); return { tejas: [...w.querySelectorAll('.cv-teja')].map(t => t.innerText.replace(/\\s+/g, ' ').trim()), filas: w.querySelectorAll('.cv-el').length,
      barras: w.querySelectorAll('svg rect[data-cv-cat][data-cv-e]').length, pars: w.querySelectorAll('svg rect[data-cv-par]').length, excel: w.querySelector('[data-cv="excel"]').disabled, ident: w.innerText.indexOf('identificador de Revit') >= 0 }; }""")
    foto(pg, "v1.405-comparacion.png")
    # las cifras filtran: "Eliminados"
    pg.evaluate("() => { window.__visorFalso.tema.length = 0; }")
    pg.click('#cvVentana .cv-teja[data-cv-e="eliminado"]')
    pg.wait_for_timeout(300)
    R["A3"]=pg.evaluate("() => { const w = document.getElementById('cvVentana'); return { f: Object.assign({}, __compararVersiones.CV.f), filas: [...w.querySelectorAll('.cv-el .cv-nom')].map(x => x.innerText.split(' ').slice(0, 3).join(' ')), tema: window.__visorFalso.tema.map(x => x[0] + '@' + (x[2] === __compararVersiones.CV.mV.id ? 'V' : 'N')) }; }")
    # el grafico por categoria: clic en la barra de "Muros" (todo lo que cambio en muros)
    pg.click('#cvVentana .cv-teja[data-cv-e="eliminado"]')
    pg.evaluate("() => { const r = document.querySelector('#cvVentana svg text[data-cv-cat=\"Muros\"]'); r.dispatchEvent(new MouseEvent('click', { bubbles: true })); }")
    pg.wait_for_timeout(300)
    R["A4"]=pg.evaluate("() => { const w = document.getElementById('cvVentana'); return { f: Object.assign({}, __compararVersiones.CV.f), filas: w.querySelectorAll('.cv-el').length, apagadas: w.querySelectorAll('svg text.apagado[data-cv-cat]').length }; }")
    # los parametros: clic en "Marca": solo el Muro A, y su detalle (antes -> ahora)
    pg.evaluate("() => { const r = document.querySelector('#cvVentana svg rect[data-cv-par^=\"Marca\"]'); r.dispatchEvent(new MouseEvent('click', { bubbles: true })); }")
    pg.wait_for_timeout(300)
    R["A5"]=pg.evaluate("() => { const w = document.getElementById('cvVentana'); return { f: Object.assign({}, __compararVersiones.CV.f), filas: [...w.querySelectorAll('.cv-el')].map(x => x.innerText.replace(/\\s+/g, ' ')) }; }")
    pg.evaluate("() => { window.__visorFalso.seleccion.length = 0; }")
    pg.click('#cvVentana .cv-el')
    pg.wait_for_timeout(400)
    R["A6"]=pg.evaluate("""() => { const w = document.getElementById('cvVentana'), d = w.querySelector('.cv-det'), CV = __compararVersiones.CV;
      return { det: d ? d.innerText.replace(/\\s+/g, ' ') : '', sel: window.__visorFalso.seleccion.slice(-1)[0] || null, foco: CV.foco && CV.foco.nom, n: CV.foco && CV.foco.n }; }""")
    # el detalle de la Puerta P1 (geometria y parametros) desde la busqueda
    pg.click('#cvVentana [data-cv="limpia"]')
    pg.fill('#cvVentana [data-cv="q"]', 'Puerta P1')
    pg.wait_for_timeout(700)
    R["A7a"]=pg.evaluate("() => ({ foco: document.activeElement && document.activeElement.getAttribute('data-cv'), filas: document.querySelectorAll('#cvVentana .cv-el').length })")
    pg.click('#cvVentana .cv-el')
    pg.wait_for_timeout(300)
    R["A7"]=pg.evaluate("() => { const d = document.querySelector('#cvVentana .cv-det'); return d ? d.innerText.replace(/\\s+/g, ' ') : ''; }")
    # elegir en el 3D: el visor avisa la seleccion (como el de Autodesk) y la ventana muestra ese elemento
    R["A8"]=pg.evaluate("""() => { const CV = __compararVersiones.CV, x = CV.res.elems.find(e => e.e === 'eliminado');
      viewer.getAggregateSelection = () => [{ model: CV.mV, selection: [x.v] }];
      viewer.fireEvent({ type: Autodesk.Viewing.AGGREGATE_SELECTION_CHANGED_EVENT }); return { quiero: x.nom, foco: CV.foco && CV.foco.nom }; }""")
    # agrandar los graficos
    pg.click('#cvVentana [data-cv="limpia"]')
    h0=pg.evaluate("() => document.querySelector('#cvVentana .cv-graf svg').getBoundingClientRect().height")
    pg.click('#cvVentana [data-cv="grande"]')
    pg.wait_for_timeout(200)
    R["A9"]={"antes": h0, "despues": pg.evaluate("() => document.querySelector('#cvVentana .cv-graf svg').getBoundingClientRect().height"), "clase": pg.evaluate("() => document.getElementById('cvVentana').classList.contains('cv-grande')")}
    # el Excel
    with pg.expect_download(timeout=30000) as d:
      pg.click('#cvVentana [data-cv="excel"]')
    d.value.save_as(C["XLSX"]); R["A10"]=d.value.suggested_filename
    # cerrar la ventana: queda la pastilla (la comparacion sigue)
    pg.click('#cvVentana [data-cv="x"]')
    pg.wait_for_timeout(200)
    R["A11"]=pg.evaluate("() => { const p = document.getElementById('cvPildora'); return { ventana: document.getElementById('cvVentana').classList.contains('hidden'), pildora: !!p && !p.classList.contains('hidden'), texto: p ? p.innerText.replace(/\\s+/g, ' ') : '' }; }")
    # ================= B. Recargar con la comparacion abierta =================
    pg.reload()
    R["B0t"]=espera(pg, LISTO, 60000); pg.wait_for_timeout(800)
    R["B"]=pg.evaluate("() => ({ modelos: models.length, docs: session.docs.map(d => d.urn), nombres: modelInfo.map(x => x.name) })")
    # ================= C. Con la v2 y despues con la v1; Terminar =================
    pg.evaluate("() => cvAlterna(true)")
    espera(pg, "() => { const s = document.querySelector('#cvVentana [data-cv=\"version\"]'); return s && !s.disabled && s.options.length === 4; }", 20000)
    R["C0"]=pg.evaluate("() => document.querySelector('#cvVentana [data-cv=\"version\"]').value")
    pg.click('#cvVentana [data-cv="compara"]')
    R["C1t"]=espera(pg, HECHO, 90000)
    R["C1"]=pg.evaluate(ESTADO)
    pg.evaluate("() => { window.__visorFalso.descargas = []; }")
    pg.select_option('#cvVentana [data-cv="version"]', U["v1"])
    pg.click('#cvVentana [data-cv="compara"]')
    pg.wait_for_timeout(300)
    R["C2t"]=espera(pg, HECHO, 90000)
    R["C2"]=pg.evaluate(ESTADO); R["C2"]["descargas"]=pg.evaluate("() => window.__visorFalso.descargas || []")
    pg.click('#cvVentana [data-cv="termina"]')
    pg.wait_for_timeout(800)
    R["C3"]=pg.evaluate("() => ({ modelos: models.length, docs: session.docs.map(d => d.urn), descargas: window.__visorFalso.descargas || [], estado: __compararVersiones.CV.estado, res: !!__compararVersiones.CV.res, pildora: !!document.getElementById('cvPildora') && !document.getElementById('cvPildora').classList.contains('hidden'), excel: document.querySelector('#cvVentana [data-cv=\"excel\"]').disabled })")
    # alguien quita la version comparada con la X de "Modelos en proyecto": la comparacion ya no vale (y lo dice)
    pg.select_option('#cvVentana [data-cv="version"]', U["v1"])
    pg.click('#cvVentana [data-cv="compara"]')
    espera(pg, HECHO, 90000)
    R["C4"]=pg.evaluate("""() => { quitaModelos([1], true); __compararVersiones.pinta(); const CV = __compararVersiones.CV, w = document.getElementById('cvVentana');
      return { modelos: models.length, res: !!CV.res, error: CV.error, tejas: w.querySelectorAll('.cv-teja').length }; }""")
    # "Cancelar" mientras carga la version: al terminar de cargar, se quita sola
    pg.select_option('#cvVentana [data-cv="version"]', U["v2"])
    pg.click('#cvVentana [data-cv="compara"]')
    pg.click('#cvVentana [data-cv="cancela"]', timeout=5000)
    R["C5t"]=espera(pg, "() => __compararVersiones.CV.estado === 'listo' && models.length === 1 && typeof indiceEnMarcha !== 'undefined' && !indiceEnMarcha", 60000)
    R["C5"]=pg.evaluate("() => ({ modelos: models.length, docs: session.docs.length, error: __compararVersiones.CV.error, res: !!__compararVersiones.CV.res })")
    # ================= D. Desde "Comparar modelos" =================
    pg.evaluate("() => cvAlterna(false)")
    pg.evaluate("() => document.getElementById('cmpVersiones').click()")
    pg.wait_for_timeout(300)
    R["D"]=pg.evaluate("() => !document.getElementById('cvVentana').classList.contains('hidden')")
    # ================= G. "Terminar" mientras carga la v2 (que llega despacio) y enseguida "Comparar" otra vez =================
    pg.evaluate("() => { window.__visorFalso.descargas = []; }")
    pg.select_option('#cvVentana [data-cv="version"]', U["v2"])
    pg.click('#cvVentana [data-cv="compara"]')
    espera(pg, "() => __compararVersiones.CV.estado === 'cargando'", 10000)
    pg.wait_for_timeout(400)
    R["G0"]=pg.evaluate("""async () => { const X = __compararVersiones; X.termina(); const txt = X.CV.progreso;
      document.querySelector('#cvVentana [data-cv="version"]').value = '""" + U["v1"] + """'; X.CV.sel = '""" + U["v1"] + """';
      const p2 = X.compara(); const misma = p2 === X.CV.enCurso; await p2;
      const ss = JSON.parse(localStorage.getItem('visor_session') || 'null');
      return { txt, misma, modelos: models.length, docs: session.docs.map(d => d.urn), guardada: ss.docs.map(d => d.urn), estado: X.CV.estado, res: !!X.CV.res, error: X.CV.error, descargas: window.__visorFalso.descargas.slice(), enCurso: !!X.CV.enCurso }; }""")
    # ================= H. Con el visor ocupado (cargando o indexando) no empieza =================
    R["H"]=pg.evaluate("async () => { indiceEnMarcha = true; const X = __compararVersiones; X.CV.sel = '" + U["v1"] + "'; await X.compara(); const r = { error: X.CV.error, modelos: models.length }; indiceEnMarcha = false; return r; }")
    R["H2"]=pg.evaluate("async () => { const b = document.getElementById('busy'); b.classList.remove('hidden'); const X = __compararVersiones; X.CV.error = ''; X.CV.sel = '" + U["v1"] + "'; await X.compara(); const r = { error: X.CV.error, modelos: models.length }; b.classList.add('hidden'); return r; }")
    # ================= I. Autodesk no entrega los parametros de la v3 (ni al volver a pedirlos): "Sin verificar" =================
    pg.evaluate("() => { const m = models[0]; window.__fallaProps = (mm, ids) => mm === m && ids.length > 0 && ids.length < 400; }")
    pg.select_option('#cvVentana [data-cv="version"]', U["v1"])
    pg.click('#cvVentana [data-cv="compara"]')
    espera(pg, HECHO, 90000)
    R["I"]=pg.evaluate(ESTADO); R["I"]["tejas"]=pg.evaluate("() => [...document.querySelectorAll('#cvVentana .cv-teja')].map(t => t.innerText.replace(/\\s+/g, ' ').trim())"); R["I"]["fallidos"]=pg.evaluate("() => window.__visorFalso.lotesFallidos || 0")
    pg.evaluate("() => { window.__fallaProps = null; window.__visorFalso.lotesFallidos = 0; }")
    # ================= J. Un lote que falla una vez: se vuelve a pedir y sale bien; la sesion de trabajo no se guarda con la comparada =================
    pg.evaluate("() => { const m = models[0]; let n = 0; window.__fallaProps = (mm, ids) => mm === m && ids.length > 0 && ids.length < 400 && n++ === 0; }")
    pg.click('#cvVentana [data-cv="compara"]')
    espera(pg, HECHO, 90000)
    R["J"]=pg.evaluate(ESTADO); R["J"]["fallidos"]=pg.evaluate("() => window.__visorFalso.lotesFallidos || 0")
    pg.evaluate("() => { window.__fallaProps = null; }")
    R["J2"]=pg.evaluate("""async () => { const k = 'visor.sesion.' + nav.project, antes = localStorage.getItem(k); guardaSesion(); await new Promise(r => setTimeout(r, 1300));
      const X = __compararVersiones; X.CV.vistas = ['Vista 3D', 'Vista 3D B']; X.pinta(); const aviso = /abierta con la vista «Vista 3D» y la v1 \\(11\\/07\\/2026\\) con «Vista 3D B»/.test(document.getElementById('cvVentana').innerText);
      return { igual: localStorage.getItem(k) === antes, aviso }; }""")
    pg.click('#cvVentana [data-cv="termina"]')
    pg.wait_for_timeout(600)
    R["J3"]=pg.evaluate("""async () => { guardaSesion(); await new Promise(r => setTimeout(r, 1300)); const d = JSON.parse(localStorage.getItem('visor.sesion.' + nav.project) || 'null'); return { federado: d && d.federado, modelos: models.length }; }""")
    R["J4"]=pg.evaluate("""async () => { const k = 'visor.sesion.' + nav.project; let n = 0; const orig = Storage.prototype.setItem;
      Storage.prototype.setItem = function (a, b) { if (a === k) n++; return orig.apply(this, arguments); };
      try {
        guardaSesion(); await new Promise(r => setTimeout(r, 1300)); const sin = n;                 // (sin version comparada: se guarda)
        n = 0; guardaSesion(); session.docs[0].cvComparacion = { de: '', version: 0 };              // programado ANTES de que llegue una version para comparar
        await new Promise(r => setTimeout(r, 1300)); delete session.docs[0].cvComparacion;
        return { sin, con: n };
      } finally { Storage.prototype.setItem = orig; } }""")
    # ================= K. Una version que Autodesk no abre: lo dice y el visor vuelve a lo de antes (los filtros) =================
    R["K"]=pg.evaluate("""async () => { const X = __compararVersiones, CV = X.CV; const k = [...CV.versiones.keys()][0];
      CV.versiones.get(k).push({ id: 'x9', version: 9, nombre: 'ARQ', fecha: '2026-10-14T10:00:00Z', autor: '', tamano: 0, urn: '""" + U["v9"] + """', conVista: true });
      let n = 0; const orig = applyView; window.applyView = applyView = function () { n++; return orig.apply(this, arguments); };
      CV.sel = '""" + U["v9"] + """'; await X.compara(); applyView = orig;
      return { error: CV.error, n, modelos: models.length, estado: CV.estado }; }""")
  except Exception as x:
    R["err"].append("A-D: "+str(x)[:400])
  ctx.close()
  # ================= E. Un NWD federado =================
  ctx=b.new_context(viewport={"width":1440,"height":900}); prepara(ctx)
  # (con un MIEMBRO, Nora: los ajustes del administrador traen del servidor su ultimo federado, el de A)
  ctx.request.post(B+"/api/acceso/entrar", data={"codigo":"nora@anin.gob.pe","clave":"Clave-Nora-1"})
  ctx.request.post(B+"/api/__prueba/sesion-autodesk", data={"token":"tk-m","nombre":"Nora"})
  pe=pagina(ctx, "E")
  try:
    pe.goto(B+"/acceso"); pe.evaluate("s => localStorage.setItem('visor_session', s)", C["SES_FED"])
    pe.goto(B+"/?interfaz=nueva")
    R["E0t"]=espera(pe, LISTO, 60000); pe.wait_for_timeout(600)
    pe.evaluate("() => cvAlterna(true)")
    espera(pe, "() => { const s = document.querySelector('#cvVentana [data-cv=\"version\"]'); return s && !s.disabled && s.options.length === 2; }", 20000)
    R["E1"]=pe.evaluate("() => document.querySelector('#cvVentana [data-cv=\"version\"]').value")
    pe.click('#cvVentana [data-cv="compara"]')
    R["E2t"]=espera(pe, HECHO, 90000)
    R["E2"]=pe.evaluate(ESTADO)
    R["E3"]=pe.evaluate("""() => { const t = models[0].getInstanceTree(); let muro = 0, pieza = 0;
      t.enumNodeChildren(t.getRootId(), (id) => { if (t.getNodeName(id) === 'Muro básico [2001]') muro = id; }, true);
      t.enumNodeChildren(muro, (id) => { pieza = id; }, false);
      const cat = mapaDeParametro([CANON_PREFIX + 'Categoria'], new Set([encId(0, pieza), encId(0, muro)]));
      return { pieza: t.getNodeName(pieza), catPieza: cat.get(encId(0, pieza)) || '', catMuro: cat.get(encId(0, muro)) || '' }; }""")
  except Exception as x:
    R["err"].append("E: "+str(x)[:400])
  ctx.close()
  # ================= L. Se desplazo una PARTE del modelo (60 %): se propone descontarlo; la persona decide (para esa pareja) =================
  ctx=b.new_context(viewport={"width":1440,"height":900}); prepara(ctx)
  ctx.request.post(B+"/api/acceso/entrar", data={"codigo":"dora@anin.gob.pe","clave":"Clave-Dora-1"})
  ctx.request.post(B+"/api/__prueba/sesion-autodesk", data={"token":"tk-d","nombre":"Dora"})
  pl=pagina(ctx, "L")
  try:
    pl.goto(B+"/acceso"); pl.evaluate("s => localStorage.setItem('visor_session', s)", C["SES_DSP"])
    pl.goto(B+"/?interfaz=nueva")
    R["L0t"]=espera(pl, LISTO, 60000); pl.wait_for_timeout(600)
    pl.evaluate("() => cvAlterna(true)")
    espera(pl, "() => { const s = document.querySelector('#cvVentana [data-cv=\"version\"]'); return s && !s.disabled && s.options.length === 3; }", 20000)
    pl.select_option('#cvVentana [data-cv="version"]', U["d1"])
    pl.click('#cvVentana [data-cv="compara"]')
    R["L1t"]=espera(pl, LISTA_V % (1, "!CV.res.off"), 90000)
    R["L1"]=pl.evaluate(ESTADO); R["L1"]["txt"]=pl.evaluate(TXT); R["L1"]["meta"]=pl.evaluate("() => __compararVersiones.metaExcel ? __compararVersiones.metaExcel() : null")
    foto(pl, "v1.405-desplazamiento.png")
    # el desplegable ya muestra OTRA version (la v2), pero el boton es de la comparacion que se ve (la v1)
    pl.select_option('#cvVentana [data-cv="version"]', U["d2"])
    pl.click('#cvVentana [data-cv="descuenta"]')
    R["L2t"]=espera(pl, LISTA_V % (1, "!!CV.res.off"), 90000)
    R["L2"]=pl.evaluate(ESTADO); R["L2"]["txt"]=pl.evaluate(TXT); R["L2"]["meta"]=pl.evaluate("() => __compararVersiones.metaExcel ? __compararVersiones.metaExcel() : null")
    R["L2"]["sel"]=pl.evaluate("() => document.querySelector('#cvVentana [data-cv=\"version\"]').value")
    pl.select_option('#cvVentana [data-cv="version"]', U["d2"])
    pl.click('#cvVentana [data-cv="compara"]')
    R["L3t"]=espera(pl, LISTA_V % (2, "true"), 90000)
    R["L3"]=pl.evaluate(ESTADO); R["L3"]["txt"]=pl.evaluate(TXT)
    pl.select_option('#cvVentana [data-cv="version"]', U["d1"])
    pl.click('#cvVentana [data-cv="compara"]')
    R["L4t"]=espera(pl, LISTA_V % (1, "true"), 90000)
    R["L4"]=pl.evaluate(ESTADO)
    pl.click('#cvVentana [data-cv="sindescuento"]')
    R["L5t"]=espera(pl, LISTA_V % (1, "!CV.res.off"), 90000)
    R["L5"]=pl.evaluate(ESTADO); R["L5"]["txt"]=pl.evaluate(TXT)
    # lo pedido no sobrevive a "Terminar"
    pl.click('#cvVentana [data-cv="descuenta"]')
    espera(pl, LISTA_V % (1, "!!CV.res.off"), 90000)
    pl.click('#cvVentana [data-cv="termina"]')
    espera(pl, "() => __compararVersiones.CV.estado === 'listo' && models.length === 1 && !__compararVersiones.CV.enCurso", 30000)
    pl.select_option('#cvVentana [data-cv="version"]', U["d1"])
    pl.click('#cvVentana [data-cv="compara"]')
    R["L6t"]=espera(pl, LISTA_V % (1, "true"), 90000)
    R["L6"]=pl.evaluate(ESTADO)
    pl.click('#cvVentana [data-cv="termina"]')
    espera(pl, "() => __compararVersiones.CV.estado === 'listo' && models.length === 1 && !__compararVersiones.CV.enCurso", 30000)
    # ================= M. La version antigua YA estaba abierta (como un modelo mas): se usa, y Terminar no la quita ni borra tus filtros =================
    pl.evaluate("it => loadModels([it], true)", {"id": C["LIN_D"], "name": "DSP-100030-v1.rvt", "urn": U["d1"], "project": "100017-E.S. SECHURA", "proj": "b.p1"})
    R["M0t"]=espera(pl, "() => models.length === 2 && typeof indiceEnMarcha !== 'undefined' && !indiceEnMarcha && document.getElementById('busy').classList.contains('hidden')", 60000); pl.wait_for_timeout(600)
    R["M1"]=pl.evaluate("""async () => { const X = __compararVersiones, CV = X.CV;
      CV.base = session.docs.findIndex(d => d.urn === '""" + C["U3D"] + """'); CV.sel = '""" + U["d1"] + """'; CV.error = '';
      const p = X.compara(); CV.cancelar = true; await p;   // ("Cancelar" enseguida: se cumple en el siguiente paso)
      const err = CV.error, boton = document.querySelector('#cvVentana [data-cv="termina"]').disabled;
      let n = 0, vacio = 0; const oa = applyView, oi = viewer.isolate;
      window.applyView = applyView = function () { n++; return oa.apply(this, arguments); };
      viewer.isolate = function (ids, m) { if (!ids || !ids.length) vacio++; return oi.apply(this, arguments); };
      try { await X.termina(); } finally { window.applyView = applyView = oa; viewer.isolate = oi; }
      return { err, boton, n, vacio, modelos: models.length }; }""")
    R["M2"]=pl.evaluate("""async () => { const X = __compararVersiones, CV = X.CV; CV.sel = '""" + U["d1"] + """'; CV.error = ''; await X.compara();
      const hecho = CV.estado === 'hecho' && CV.cargadaPorMi === false && models.length === 2;
      let n = 0; const oa = applyView; window.applyView = applyView = function () { n++; return oa.apply(this, arguments); };
      try { await X.termina(); } finally { window.applyView = applyView = oa; }
      return { hecho, n, modelos: models.length, boton: document.querySelector('#cvVentana [data-cv="termina"]').disabled, res: !!CV.res }; }""")
  except Exception as x:
    R["err"].append("L: "+str(x)[:400])
  ctx.close()
  # ================= F. El visitante =================
  ctx=b.new_context(viewport={"width":1440,"height":900}); prepara(ctx)
  ctx.add_init_script("try { sessionStorage.setItem('vbim.legal.visitante', '1'); } catch (e) {}")
  ctx.request.post(B+"/api/acceso/entrar", data={"codigo":C["VU"],"clave":C["VC"],"tipo":"visitante"})
  ctx.request.post(B+"/api/__prueba/sesion-autodesk", data={"token":"tk-v","nombre":"Visitante"})
  pv=pagina(ctx, "V")
  try:
    pv.goto(B+"/acceso"); pv.evaluate("s => localStorage.setItem('visor_session', s)", C["SES_ARQ"])
    pv.goto(B+"/?interfaz=nueva")
    espera(pv, "() => typeof QUIEN_SOY_LISTO !== 'undefined' && QUIEN_SOY_LISTO === true && SOY_VISITANTE === true && typeof models !== 'undefined' && models.length > 0", 60000); pv.wait_for_timeout(1500)
    R["F"]=pv.evaluate("""async () => { const b = document.querySelector('#modulos .mod[data-m="in-versiones"]');
      const vis = !!b && !b.classList.contains('in-fuera') && getComputedStyle(b).display !== 'none';
      cvAlterna(true); const w = document.getElementById('cvVentana');
      const st = (await fetch('/api/versiones?proyecto=b.p1&item=' + encodeURIComponent('urn:adsk.wipprod:dm.lineage:ARQV'), { headers: { Accept: 'application/json' } })).status;
      return { vis, abierta: !!w && !w.classList.contains('hidden'), st, visitante: SOY_VISITANTE }; }""")
  except Exception as x:
    R["err"].append("F: "+str(x)[:400])
  ctx.close()
  b.close()
print(json.dumps(R))
`);
    const salida = await new Promise((resv) => cp.execFile('python3', [path.join(datos, 'v.py'), path.join(datos, 'conf.json')], { timeout: 900000, maxBuffer: 64 * 1024 * 1024 },
      (err, so, se) => { if (err) console.log(String(se || err.message || '').slice(-3000)); resv(String(so || '')); }));
    try { R3 = JSON.parse(salida.trim().split('\n').pop()); } catch (e) { R3 = null; console.log(salida.slice(-2000)); }
  }
  if (!R3) ok(false, 'el visor abre en el navegador');
  else {
    const R = R3;
    if (process.env.VER_V406) console.log(JSON.stringify(R, null, 1).slice(0, 20000));
    const sinEsperados = R.err.filter(e => !/^foto: /.test(e));
    ok(!sinEsperados.length, 'sin errores de JavaScript' + (sinEsperados.length ? ': ' + sinEsperados.join(' | ').slice(0, 800) : ''));
    const dl = (c) => R.dialogos.filter(d => d[0] === c).map(d => d[1]);
    const esperado = (m) => /^No se pudieron cargar:\s+ARQ-100010 · v9 \(comparación\)\.rvt/.test(m) || /^"Comparar versiones" no cargo en esta pagina|^No se pudo abrir "Comparar versiones": se rompio adrede/.test(m);   // (K: el aviso de siempre de la carga, con la version que no abre; v1.415: los dos avisos provocados adrede)
    ok(!dl('A').filter(m => !esperado(m)).length && dl('A').filter(esperado).length === 3 && !dl('E').length && !dl('L').length,   // (v1.415: 1 de la carga + 2 provocados)
       'sin avisos que pidan confirmar (ni el de los niveles, ni el de quitar el modelo); solo el de siempre de una carga que falla (K)' + (dl('A').filter(m => !esperado(m)).length ? ': ' + dl('A').join(' | ') : ''));
    console.log('   A. Erick compara ARQ (v3) con la v1');
    const A0 = R.A0 || {}, A1 = R.A1 || {}, A2 = R.A2 || {}, Aui = R.A2ui || {};
    ok(A0.boton && A0.visible && /Comparar versiones/.test(A0.texto) && A0.ofrecido === 'true' && A0.modelos === 1 && A0.nombre === 'ARQ-100010.rvt' && A0.gris === false && A0.lista === null,
       '"Comparar versiones" aparece solo en la barra izquierda (Analisis desde modelos), ENCENDIDO (no en gris) y sin fijar la lista de modulos de quien nunca la eligio (' + R.A0t + ' s)');
    const ops = A1.ops || [];
    ok(A1.visible && A1.flot === '1' && A1.resize === 'both' && A1.arrastre && A1.excel === true && A1.ayuda, 'la ventana se abre (con "Qué vas a ver"), se mueve por su cabecera y se agranda por la esquina');
    ok((R.A1silencio || []).some(t => /"Comparar versiones" no cargo en esta pagina \(falta cvAlterna\): recarga con Ctrl\+F5/.test(t)) && (R.A1rota || []).some(t => /No se pudo abrir "Comparar versiones": se rompio adrede/.test(t)),
       'v1.415: si el archivo del componente no cargo (cache vieja) o su ventana falla, el clic lo DICE (Ctrl+F5 / consola) en vez de no hacer nada: ' + JSON.stringify((R.A1silencio || []).concat(R.A1rota || []).map(t => t.slice(0, 70))));
    ok(ops.length === 4 && ops[0][1] === true && /v4 .*sin vista en Autodesk/.test(ops[0][2]) && ops[1][1] === true && /v3 .*\(la abierta\)/.test(ops[1][2]) && ops[2][1] === false && ops[3][1] === false && A1.sel === ops[2][0] && /v2 · 12\/08\/2026 · Luis Paz · 12 MB/.test(ops[2][2]),
       '   lista las versiones de Forma: la abierta y la que aun no tiene vista no se eligen; por defecto, la anterior a la abierta (' + ops.map(o => o[2]).join(' | ') + ')');
    const T = A2.tot || {};
    ok(A2.estado === 'hecho' && A2.ident === 'ext' && T.nuevo === 3 && T.eliminado === 2 && T.modificado === 3 && T.igual === 4 && T.geo === 2 && T.par === 2 && T.sinLeer === 0,
       'compara con la v1 (' + R.A2t + ' s): 3 nuevos, 2 eliminados, 3 modificados (2 por geometria, 2 por parametros) y 4 sin cambios, reconocidos por el identificador de Revit: ' + JSON.stringify(T));
    const ELS = A2.elems || [], porNom = (n) => ELS.find(x => x[1].indexOf(n) === 0) || [];
    ok(porNom('Muro A')[0] === 'modificado' && porNom('Muro A')[6] === 'Marca:M-01>M-01A' && porNom('Muro A')[5] === '' && porNom('Muro B')[5] === 'mov' && porNom('Muro B')[6] === '' &&
       porNom('Puerta P1')[5] === 'movtam' && porNom('Puerta P1')[6] === 'Ancho:0,90 m>1,00 m' && porNom('Muro C')[0] === 'nuevo' && porNom('Mueble M1')[0] === 'eliminado' && porNom('Mueble M2')[0] === 'eliminado' && porNom('Equipo E1')[0] === 'nuevo',
       '   que cambio en cada uno: la Marca del Muro A (antes -> ahora), el Muro B se movio, la Puerta P1 cambio de tamano y de ancho; el Muro C y el Equipo E1 son nuevos; los muebles, eliminados');
    ok(['Ventana V1', 'Columna C1', 'Columna C2', 'Losa L1'].every(n => porNom(n)[0] === 'igual'),
       '   y no inventa cambios: "Editado por" (Ventana V1), una referencia interna (Columna C1), una propiedad oculta (Columna C2) y el ruido de la coma flotante (Losa L1) no cuentan');
    ok(ELS.filter(x => x[0] !== 'eliminado').every(x => x[3] != null) && porNom('Muro A')[3] !== porNom('Muro A')[4] && porNom('Muro A')[7] === UID(1001) && porNom('Muro A')[8] === '1001',
       '   el mismo elemento tiene OTRO dbId en cada version (' + porNom('Muro A')[4] + ' -> ' + porNom('Muro A')[3] + '): se reconoce por su UniqueId de Revit');
    ok(A2.modelos === 2 && A2.nuevo === 'ARQ-100010.rvt' && A2.viejo === 'ARQ-100010 · v1 (comparación).rvt' && A2.vN === 3 && A2.vV === 1 && A2.comparada.length === 1 && A2.comparada[0] === b64(VID('ARQV', 1)),
       '   la v1 se cargo con la carga de siempre, junto a la v3, como "ARQ-100010 · v1 (comparación).rvt"');
    ok(JSON.stringify(A2.vistaPedida) === JSON.stringify(['', 'Vista 3D']) && (A2.vistasM || [])[0] === (A2.vistasM || [])[1] && (A2.vistasM || [])[0] === 'Vista 3D',
       '   con la MISMA vista 3D que la abierta (' + JSON.stringify(A2.vistasM) + ')');
    ok(Array.isArray(A2.guardada) && A2.guardada.length === 1 && A2.vistas.length === 1 && A2.calidad.length === 1 && A2.guardada[0] === A2.vistas[0] && A2.comparada.indexOf(A2.guardada[0]) < 0,
       '   y NO entra en la sesion guardada, ni en las vistas guardadas, ni en lo que se lleva a calidad (al volver no se reabre)');
    ok(JSON.stringify(R.A2mitad) === JSON.stringify([b64(VID('ARQV', 3))]), '   en las vistas guardadas tampoco, aunque no sea la ultima de la lista (' + JSON.stringify(R.A2mitad) + ')');
    const tema = (R.A2tema || {}).porModelo || [];
    const color = (k) => ({ nuevo: '0.12,0.72,0.28', eliminado: '0.92,0.16,0.13', modificado: '0.96,0.66,0.04' })[k];   // (el visor de mentira anota x, y, z del color)
    const pintado = (n, k, lado) => { const x = porNom(n); const id = lado === 'V' ? x[4] : x[3]; return tema.some(t => t[0] === id && t[1] === color(k) && t[2] === lado); };
    ok(pintado('Muro C', 'nuevo', 'N') && pintado('Equipo E1', 'nuevo', 'N') && pintado('Muro A', 'modificado', 'N') && pintado('Puerta P1', 'modificado', 'N') && pintado('Mueble M1', 'eliminado', 'V') && pintado('Mueble M2', 'eliminado', 'V') &&
       !tema.some(t => t[0] === porNom('Ventana V1')[3] && t[2] === 'N'),
       'en el modelo: lo nuevo en verde y lo modificado en ambar (en la v3), lo eliminado en rojo (de la v1); lo que no cambio, sin color (' + tema.length + ' pintados)');
    ok((Aui.tejas || []).length === 4 && /Nuevos 3/.test(Aui.tejas[0]) && /Eliminados 2/.test(Aui.tejas[1]) && /Modificados 3 geometría 2 · parámetros 2/.test(Aui.tejas[2]) && /Sin cambios 4/.test(Aui.tejas[3]) && Aui.filas === 8 && Aui.barras >= 5 && Aui.pars === 4 && Aui.excel === false && Aui.ident,
       'la ventana: las cifras, el grafico por categoria, el de parametros y la lista (' + JSON.stringify(Aui.tejas) + ')');
    const pc = (A2.porCat || []).map(c => c.cat + ':' + c.nuevo + '/' + c.eliminado + '/' + c.modificado + '/' + c.igual).join(' ');
    ok(/Muros:1\/0\/2\/0/.test(pc) && /Puertas:1\/0\/1\/0/.test(pc) && /Mobiliario:0\/2\/0\/0/.test(pc) && /Equipo médico:1\/0\/0\/0/.test(pc) && /Pilares estructurales:0\/0\/0\/2/.test(pc) && (A2.porCat || [])[0].cat === 'Muros',
       '   por categoria (del indice del visor: ● Categoria): ' + pc);
    const A3 = R.A3 || {}, A4 = R.A4 || {}, A5 = R.A5 || {}, A6 = R.A6 || {};
    ok(A3.f && A3.f.e === 'eliminado' && (A3.filas || []).length === 2 && A3.filas.every(f => /^Mueble/.test(f)) && (A3.tema || []).length === 2 && A3.tema.every(t => /@V$/.test(t)),
       'clic en "Eliminados": la lista y el modelo, solo los 2 eliminados (' + JSON.stringify(A3.tema) + ')');
    ok(A4.f && A4.f.cat === 'Muros' && A4.f.e === '' && A4.filas === 3 && A4.apagadas >= 3, 'clic en "Muros" del grafico: lo que cambio en los muros (3); las demas categorias se apagan');
    ok(A5.f && /^Marca/.test(A5.f.par) && A5.f.e === 'modificado' && (A5.filas || []).length === 1 && /Muro A/.test(A5.filas[0]) && /1 parámetro: Marca/.test(A5.filas[0]),
       'clic en "Marca" del grafico de parametros: solo el elemento en que cambio (' + (A5.filas || [])[0] + ')');
    ok(/Muro A \[1001\]/.test(A6.det) && /Modificado/.test(A6.det) && /Antes · v1/.test(A6.det) && /Ahora · v3/.test(A6.det) && /Marca Datos de identidad M-01 M-01A/.test(A6.det) && Array.isArray(A6.sel) && A6.sel[0] === A6.n,
       'clic en el elemento: su detalle (antes -> ahora) y se selecciona en el modelo');
    ok(R.A7a && R.A7a.foco === 'q' && R.A7a.filas === 1 && /Se movió 0,05 m \(x 0,05 · y 0,00 · z 0,00 m\)/.test(R.A7 || '') && /Cambió de tamaño: antes 1,00 × 0,20 × 2,10 m · ahora 1,10 × 0,20 × 2,10 m/.test(R.A7 || '') && /Ancho Cotas 0,90 m 1,00 m/.test(R.A7 || ''),
       'buscar "Puerta P1" (el buscador no pierde el cursor): se movio, cambio de tamano y de ancho (' + String(R.A7 || '').slice(String(R.A7 || '').indexOf('Se movió')) + ')');
    ok(R.A8 && R.A8.foco === R.A8.quiero && /^Mueble/.test(R.A8.quiero), 'elegir en el 3D un elemento de la comparacion muestra su detalle en la ventana (' + (R.A8 || {}).foco + ')');
    ok(R.A9 && R.A9.clase === true && R.A9.despues > R.A9.antes * 1.1, 'los graficos se agrandan (' + Math.round((R.A9 || {}).antes) + ' -> ' + Math.round((R.A9 || {}).despues) + ' px)');
    let X = null; try { X = require('./public/vendor/xlsx.full.min.js').read(fs.readFileSync(xlsx)); } catch (e) { console.log('   (no se pudo leer el Excel: ' + e.message + ')'); }
    const hoja = (n) => (X && X.Sheets[n]) ? require('./public/vendor/xlsx.full.min.js').utils.sheet_to_json(X.Sheets[n], { header: 1 }) : [];
    const hc = hoja('Cambios'), hp = hoja('Parámetros'), hr = hoja('Resumen');
    ok(X && X.SheetNames.join(',') === 'Resumen,Cambios,Parámetros' && /^comparacion-versiones-ARQ-100010-v1-v3-\d{4}-\d{2}-\d{2}\.xlsx$/.test(R.A10 || '') && hc.length === 9 && hp.length === 3 &&
       hr.some(f => f[0] === 'Nuevos' && f[1] === 3) && hr.some(f => f[0] === 'Versión más antigua' && /^v1 \(/.test(f[1])) && hp.some(f => f[5] === 'Marca' && f[6] === 'M-01' && f[7] === 'M-01A') && hc.some(f => f[0] === 'Eliminado' && /Mueble M2/.test(f[5])),
       'el Excel (' + R.A10 + '): Resumen, Cambios (' + (hc.length - 1) + ') y Parametros (' + (hp.length - 1) + '), con antes y ahora');
    ok(R.A11 && R.A11.ventana && R.A11.pildora && /Comparando versiones: v1 \(.*\) → v3/.test(R.A11.texto), 'al cerrar la ventana, una pastilla recuerda que la comparacion sigue (Abrir · Terminar)');
    console.log('   B. Recargar con la comparacion abierta');
    const Bv = R.B || {};
    ok(typeof R.B0t === 'number' && Bv.modelos === 1 && Bv.docs.length === 1 && Bv.nombres[0] === 'ARQ-100010.rvt', 'al recargar vuelve SOLO la v3 (la v1 era para comparar)');
    console.log('   C. Con la v2, luego con la v1, y Terminar');
    const C1 = R.C1 || {}, C2 = R.C2 || {}, C3 = R.C3 || {}, T1 = C1.tot || {};
    ok(R.C0 === (ops[2] || [])[0] && C1.estado === 'hecho' && T1.nuevo === 3 && T1.eliminado === 1 && T1.modificado === 2 && T1.igual === 5 && C1.vV === 2,
       'con la v2: 3 nuevos, 1 eliminado, 2 modificados, 5 sin cambios (' + JSON.stringify(T1) + ')');
    ok(C2.estado === 'hecho' && C2.vV === 1 && C2.modelos === 2 && JSON.stringify(C2.descargas) === JSON.stringify(['urn:' + b64(VID('ARQV', 2))]) && C2.nombres[1] === 'ARQ-100010 · v1 (comparación).rvt' && (C2.tot || {}).eliminado === 2,
       'y despues con la v1: la v2 se quita sola y entra la v1 (' + (C2.descargas || []).length + ' descarga)');
    ok(C3.modelos === 1 && JSON.stringify(C3.docs) === JSON.stringify([b64(VID('ARQV', 3))]) && JSON.stringify(C3.descargas) === JSON.stringify(['urn:' + b64(VID('ARQV', 2)), 'urn:' + b64(VID('ARQV', 1))]) && C3.estado === 'listo' && !C3.res && !C3.pildora && C3.excel === true,
       '"Terminar" quita la v1 (sin preguntar) y deja el visor como estaba');
    const C4 = R.C4 || {}, C5 = R.C5 || {};
    ok(C4.modelos === 1 && C4.res === false && /ya no está en el visor/.test(C4.error || '') && C4.tejas === 0,
       'si alguien quita la version comparada (la X de "Modelos en proyecto"), la ventana lo dice y no muestra una comparacion que ya no vale');
    ok(typeof R.C5t === 'number' && C5.modelos === 1 && C5.docs === 1 && C5.res === false, '"Cancelar" mientras carga la version: al terminar de cargar se quita sola (' + R.C5t + ' s)');
    console.log('   D. Desde "Comparar modelos"');
    ok(R.D === true, '"Comparar con una versión anterior…" (en Comparar modelos) abre la misma ventana');
    console.log('   G-K. Lo que encontro la revision');
    const G0 = R.G0 || {};
    ok(/Terminando: la versión se quita en cuanto termine de llegar/.test(G0.txt || '') && G0.misma === true && G0.enCurso === false && G0.modelos === 1 && JSON.stringify(G0.docs) === JSON.stringify([b64(VID('ARQV', 3))]) &&
       JSON.stringify(G0.guardada) === JSON.stringify([b64(VID('ARQV', 3))]) && G0.estado === 'listo' && !G0.res && JSON.stringify(G0.descargas) === JSON.stringify(['urn:' + b64(VID('ARQV', 2))]),
       '"Terminar" mientras la v2 llega (despacio): lo dice, otro "Comparar" no arranca una segunda carga, y la v2 se quita al llegar (ni se cuela en la sesion): ' + JSON.stringify({ m: G0.modelos, d: G0.descargas.length, e: G0.estado }));
    ok(R.H && /todavía está cargando o indexando/.test(R.H.error || '') && R.H.modelos === 1 && R.H2 && /todavía está cargando o indexando/.test(R.H2.error || '') && R.H2.modelos === 1,
       'con el visor indexando un modelo, o cargando (su pantalla de espera), "Comparar" no empieza (lo dice): dos cargas a la vez se pisan');
    const I = R.I || {}, TI = I.tot || {};
    ok(I.estado === 'hecho' && TI.nuevo === 3 && TI.eliminado === 2 && TI.modificado === 2 && TI.sinver === 5 && TI.igual === 0 && TI.sinLeer === 7 && I.fallidos >= 2 && (I.tejas || []).some(t => /^Sin verificar 5/.test(t)),
       'si Autodesk no entrega los parametros (ni al volver a pedirlos): "Sin verificar" (5), no "Sin cambios"; lo que se movio sigue "Modificado" (' + JSON.stringify(TI) + ')');
    const J = R.J || {}, TJ = J.tot || {};
    ok(J.estado === 'hecho' && J.fallidos === 1 && TJ.modificado === 3 && TJ.igual === 4 && TJ.sinver === 0 && TJ.sinLeer === 0, 'un lote que falla una vez se vuelve a pedir y sale bien (' + JSON.stringify(TJ) + ')');
    ok(R.J2 && R.J2.igual === true && R.J2.aviso === true && R.J3 && R.J3.federado === 'ARQ-100010.rvt' && R.J3.modelos === 1,
       'la sesion de trabajo del proyecto no se guarda con la version comparada (al terminar, si: "' + ((R.J3 || {}).federado) + '"); si las dos versiones no tienen la misma vista, lo avisa');
    ok(R.J4 && R.J4.sin >= 1 && R.J4.con === 0, '   ni el guardado que ya estaba programado cuando llega la version para comparar (' + JSON.stringify(R.J4) + ')');
    ok(R.K && /La versión 9 no se pudo cargar/.test(R.K.error || '') && R.K.n >= 1 && R.K.modelos === 1 && R.K.estado === 'listo', 'una version que Autodesk no abre: lo dice y el visor vuelve a mostrar lo de antes (sus filtros)');
    console.log('   E. Un NWD federado');
    const E2 = R.E2 || {}, TE = E2.tot || {}, EE = E2.elems || [], enom = (n) => EE.find(x => x[1].indexOf(n) >= 0) || [];
    ok(R.E1 && E2.estado === 'hecho' && E2.ident === 'rid' && TE.nuevo === 1 && TE.eliminado === 1 && TE.modificado === 2 && TE.igual === 2,
       'se reconoce por el Id de Revit y su archivo de origen (las rutas de Navisworks no se conservan): 1 nuevo, 1 eliminado, 2 modificados, 2 sin cambios (' + JSON.stringify(TE) + ')');
    ok(R.E3 && R.E3.pieza === 'Sólido' && R.E3.catPieza === 'Muros' && R.E3.catMuro === 'Muros', '   (el indice clasifico tambien la pieza "Sólido" del muro 2001: ' + JSON.stringify(R.E3) + ')');
    ok(enom('[2001]')[6] === 'Marca:A-1>A-1b' && enom('[3002]')[5] === 'mov' && enom('[2004]')[0] === 'nuevo' && enom('[2002]')[0] === 'eliminado' && enom('[2003]')[0] === 'igual' && /Muro básico/.test(enom('[2001]')[1]),
       '   el elemento es el que lleva las propiedades (su geometria cuelga de un "Sólido", aunque el indice clasifique esa pieza): cambio la Marca del muro 2001; la viga 3002 se movio');
    console.log('   L. Se desplazo una parte del modelo (el 60 %)');
    const L1 = R.L1 || {}, L2 = R.L2 || {}, L3 = R.L3 || {}, L4 = R.L4 || {}, L5 = R.L5 || {}, tl = (x) => x.tot || {};
    ok(typeof R.L1t === 'number' && L1.ident === 'ext' && L1.off === null && L1.offCand && L1.offCand[0] === 3 && Math.abs(L1.offCand[1] - 0.6) < 1e-9 && tl(L1).modificado === 15 && tl(L1).geo === 15 && tl(L1).igual === 10 &&
       /El 60 % de los elementos se desplazó lo mismo \(3,00 m\)/.test(L1.txt || '') && /Descontarlo y comparar otra vez/.test(L1.txt || '') &&
       !(L1.meta || {}).desplazamiento && /^3,00 m \(x 3,00 · y 0,00 · z 0,00 m\); lo comparte el 60 % de los elementos: si fue un cambio de punto base/.test((L1.meta || {}).detectado || ''),
       'se movieron 15 de 25 muros (3 m): eso es un cambio (15 modificados) y se propone descontarlo, por si fue un cambio de punto base (' + JSON.stringify(tl(L1)) + ')');
    ok(typeof R.L2t === 'number' && L2.off && L2.off[0] === 3 && L2.offForzado === true && L2.offCand === null && tl(L2).modificado === 10 && tl(L2).igual === 15 &&
       /quedó desplazada en conjunto 3,00 m/.test(L2.txt || '') && /Lo comparte el 60 % de los elementos y lo pediste tú/.test(L2.txt || '') && /No descontarlo/.test(L2.txt || '') &&
       /^3,00 m \(x 3,00 · y 0,00 · z 0,00 m\); lo comparte el 60 % de los elementos; lo pidió quien comparó$/.test((L2.meta || {}).desplazamiento || '') && !(L2.meta || {}).detectado,
       '"Descontarlo y comparar otra vez": se descuenta, y entonces cambian los otros 10 (los que no se movieron); lo dice (tambien el Excel) y se puede deshacer (' + JSON.stringify(tl(L2)) + ')');
    ok(L2.vV === 1 && L2.sel === b64(VID('DSPV', 1)) && L2.modelos === 2 && /v1 \(comparación\)/.test((L2.nombres || [])[1] || ''),
       '   el boton es de la comparacion que se ve (la v1), aunque el desplegable ya mostrara otra version (la v2): no carga otra ni descuenta en otra');
    ok(typeof R.L3t === 'number' && L3.vV === 2 && L3.off === null && L3.offCand && tl(L3).modificado === 15 && /Descontarlo y comparar otra vez/.test(L3.txt || ''),
       '   con otra version (la v2) no se descuenta solo: lo que se pidio vale para esa pareja de versiones');
    ok(typeof R.L4t === 'number' && L4.off && L4.offForzado === true && tl(L4).modificado === 10, '   al volver a la v1, sigue descontado (se pidio para esa pareja)');
    ok(typeof R.L5t === 'number' && L5.off === null && L5.offCand && tl(L5).modificado === 15 && /Descontarlo y comparar otra vez/.test(L5.txt || ''), '   y "No descontarlo" lo deshace');
    const L6 = R.L6 || {};
    ok(typeof R.L6t === 'number' && L6.off === null && L6.offCand && tl(L6).modificado === 15, '   lo pedido no sobrevive a "Terminar": al volver a comparar, otra vez se propone');
    console.log('   M. La version antigua ya estaba abierta (como un modelo mas)');
    const M1 = R.M1 || {}, M2 = R.M2 || {};
    ok(typeof R.M0t === 'number' && M1.err === 'Comparación cancelada.' && M1.boton === true && M1.vacio === 0 && M1.modelos === 2,
       '"Cancelar" con una version que ya estaba abierta: no queda "Terminar" encendido, y Terminar no borra lo que muestran tus filtros ni quita ese modelo (' + JSON.stringify(M1) + ')');
    ok(M2.hecho === true && M2.n >= 1 && M2.modelos === 2 && M2.boton === true && M2.res === false,
       '   compara con ella sin volver a cargarla; "Terminar" no la quita (es tuya) y el visor vuelve a mostrar tus filtros (' + JSON.stringify(M2) + ')');
    console.log('   F. El visitante');
    const F = R.F || {};
    ok(F.visitante === true && F.vis === false && F.abierta === false && F.st === 403 && R.dialogos.some(d => d[0] === 'V' && /Comparar versiones no está disponible para visitantes/.test(d[1])),
       'el visitante no tiene el componente, la ventana no le abre (lo dice) y el servidor le dice 403');
    if (process.env.CAPTURAS_V406) console.log('   (capturas en ' + process.env.CAPTURAS_V406 + ')');
  }
  pr2.kill('SIGTERM'); aps.close();
  await espera(600);
  try { fs.unlinkSync(envoltorio); } catch (e) {}
  try { fs.rmSync(datos, { recursive: true, force: true }); } catch (e) {}
  if (fallos) { console.log('\n== ' + fallos + ' FALLOS =='); process.exit(1); }
  console.log('\n== v1.405 EN ORDEN ==');
})();
