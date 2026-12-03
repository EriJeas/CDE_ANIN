/*
 * BATERIA v1.394 — LAS VISTAS GUARDAN LOS CONJUNTOS (Y LO DEMAS), EL ALMACEN DEL NAVEGADOR EN ORDEN, Y HOSPITAL LA
 * CALETA (III-1) EN EL AUDITOR PMA.
 *
 * Lo que dijo Erick: "creé unos conjuntos y con eso creé una vista para guardarlos, pero no ha guardado nada; este
 * problema lo tenemos hace mucho". Dos causas, las dos comprobadas aqui:
 *   a) desde la v1.211 la vista del servidor solo guardaba camara, modelos, filtros y origen GIS (sin conjuntos);
 *   b) el almacen del navegador (unos 5 MB por sitio) se llenaba con las interferencias guardadas con todas sus cajas y
 *      con las corridas del calculo integral; desde ahi los conjuntos y la sesion dejaban de guardarse SIN AVISAR.
 * Y lo de La Caleta: el PMA normativo de la NTS 119 (tercer nivel) y la propuesta enviada a DIRESA (aun sin aceptar).
 *   1. El codigo.   2. Unidad: vistas y almacen.   3. Unidad: La Caleta en el Auditor PMA.
 *   4. El servidor REAL y el visor en el navegador: conjuntos, interferencias, la vista y otro usuario que la abre;
 *      el almacen lleno de lo antiguo, que se compacta; el aviso si se llena; el calculo integral, que no se guarda.
 *   5. El Auditor PMA con un modelo de La Caleta (ambientes con su codigo SHYD1).
 */
const fs = require('fs'), cp = require('child_process'), os = require('os'), path = require('path'), http = require('http'), vm = require('vm');
const { VISOR_FALSO, threeMin, b64 } = require('./pruebas-datos/autodesk-de-mentira');
let fallos = 0;
const ok = (c, m) => { if (c) console.log('  OK  ' + m); else { console.log('FALLO ' + m); fallos++; } };
const leer = (f) => fs.readFileSync(f, 'utf8');
const fn = (src, n) => {
  let i = src.indexOf('\nfunction ' + n + '(');
  if (i < 0) throw new Error('no esta ' + n);
  let j = src.indexOf('{', i), prof = 0;
  for (; j < src.length; j++) { if (src[j] === '{') prof++; else if (src[j] === '}' && --prof === 0) break; }
  return src.slice(i + 1, j + 1) + '\n';
};
const cst = (src, inicio) => { const i = src.indexOf('\n' + inicio); if (i < 0) throw new Error('no esta ' + inicio); const j = src.indexOf('\n', i + 1); return src.slice(i + 1, j + 1); };
/** Un almacen como localStorage, en memoria, con tope (en letras). */
function almacen(tope) {
  const m = new Map();
  return { get length() { return m.size; }, key: (i) => [...m.keys()][i] || null, getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { const usado = [...m.entries()].reduce((n, [a, b]) => n + (a === k ? 0 : a.length + b.length), 0); if (tope && usado + k.length + String(v).length > tope) { const e = new Error('lleno'); e.name = 'QuotaExceededError'; throw e; } m.set(k, String(v)); },
    removeItem: (k) => m.delete(k), _m: m };
}

(async () => {
  console.log('--- 1. El codigo ---');
  const app = leer('public/js/app.js'), vis = leer('public/js/vistas.js'), aj = leer('public/js/ajustes.js'), ses = leer('public/js/sesion.js'), srv = leer('server.js'), html = leer('public/index.html');
  ok(vis.includes('function viConfiguracion() {') && vis.includes('conjuntoAGuardar(s, nombres)') && vis.includes('compactaClashes(s.clashes)') && vis.includes('const k = clavesDeRegla(props.byParam, g.regla);') &&
     vis.includes('if (!keys) keys = clavesDeGuardado(g, nombres);') && vis.includes('const lista = remapeaClashes(x.lista, x.modelos || [], nombres);') && vis.includes('conjuntoInterf(x.nombre, lista);') &&
     vis.includes("try { datos.cortes = viewer.getState({ cutplanes: true }); } catch (e) {}") && vis.includes('activaModulo(m); n++;') && vis.includes('const r = armaLineaTiempo(f, g.tl.modo || null, g.tl.mascara || null);'),
     'vistas.js: la vista guarda y repone conjuntos (regla o elementos por nombre de modelo), interferencias, su panel, modulos, lineas de tiempo y cortes, con las funciones de la casa');
  ok(vis.includes("viewer.getState({ seedURN: false, objectSet: true, viewport: true })") && vis.includes('viewer.restoreState(d.estado, null, true)') && vis.includes('addFilter(g.param);') &&
     vis.includes('loadModels(d.docs, true);') && srv.includes('if (crudo.length > 400000)') && vis.includes('const VI_TOPE = 380000;'),
     '   lo de siempre sigue (camara por getState/restoreState, filtros con addFilter, carga con loadModels) y el tope del servidor (400.000) tambien: la vista se ajusta a el');
  ok(app.includes('if (c.a && c.a.mi != null && idDeExtremo(c.a) != null) claves.add(encId(c.a.mi, idDeExtremo(c.a)));') && app.includes("federado: selloFederado(), clashes: compactaClashes(s.clashes) };") &&
     app.includes('if (esConjuntoIntegral(sa) || esConjuntoIntegral(sb)) return;') && app.includes('if (s.esInterf || !s.name || esConjuntoIntegral(s)) continue;') &&
     app.includes('if (!tieneGeometria(c.a) || !tieneGeometria(c.b)) { siguen++;') && app.includes('const r = compactaAlmacen(localStorage);'),
     'app.js: el "⚡" con sus elementos de verdad, las interferencias guardadas en compacto, sin las corridas del calculo integral, que no se descartan al reconfirmar y que lo antiguo se compacta al entrar');
  ok(aj.includes("window.dispatchEvent(new CustomEvent('almacen-lleno', { detail: window.__almacenLleno }));") && aj.includes('throw e;') && app.includes("window.addEventListener('almacen-lleno'") &&
     ses.includes("!(s.integral === true || /^\\[Integral\\] /.test(String(s.name || '')))"),
     'ajustes.js avisa si el almacen se llena (y quien guardaba se sigue enterando); la sesion tampoco guarda lo del calculo integral');
  ok(/js\/vistas\.js\?v=548/.test(html) && /js\/pma-proyectos\.js\?v=548/.test(html) && !/\?v=462/.test(html) && html.includes('id="viAlmacen"'), 'token de cache 465; el panel de vistas dice cuanto ocupa el almacen');
  ok(html.includes('<option value="caleta">Hospital La Caleta</option>') && html.includes('<option>III-1</option>') &&
     html.indexOf('js/pma-proyectos.js?v=548') < html.indexOf('js/pma-caleta.js?v=548') && fs.existsSync('public/js/pma-caleta.js') &&
     app.includes("if (typeof nrEs119 === 'function' && nrEs119(NR.proy)) return nr119ExigeDe(filaModelo);") && app.includes("cod:       /(^|[_\\s])C[OÓ]DIGO[\\s_]*(DE[\\s_]*)?AMBIENTE$/i,") &&
     app.includes("if (s.includes('caleta')) return 'caleta';") && app.includes("if (p.includes('caleta')) return 'III-1';") &&
     fs.existsSync('herramientas/pma-caleta/genera.py') && leer('public/js/modo-inmersivo.js').includes("'la norma técnica ' + (d.norma || 'NTS 113')"),
     'La Caleta en el Auditor PMA: proyecto "Hospital La Caleta", categoria III-1, sus datos (pma-caleta.js, generados por herramientas/pma-caleta/genera.py), el codigo de ambiente del modelo y la norma en el modo inmersivo');

  console.log('--- 2. Unidad: vistas y almacen ---');
  const ctx = { Math, JSON, String, Array, Object, Number, isFinite, Set, Map, MSTEP: 10000000 };
  vm.createContext(ctx);
  vm.runInContext(['const encId = (mi, id) => mi * MSTEP + id; const decMi = (k) => Math.floor(k / MSTEP); const decId = (k) => k % MSTEP;',
    cst(app, "const INTERF_CLAVE = 'visor.interferencias.';"), cst(app, "const CONJ_CLAVE = 'visor.conjuntos.';"),
    ...['idDeExtremo', 'compactaClash', 'compactaClashes', 'clashesCompactos', 'esConjuntoIntegral', 'esInterfIntegral', 'clavesDeClashes', 'compactaAlmacen', 'almacenUso', 'conjuntoAGuardar', 'remapeaClashes'].map(n => fn(app, n)),
    ...['viRecorta', 'viQueLleva', 'viTextoAplicada'].map(n => fn(vis, n)), cst(vis, 'const VI_TOPE = '),
    'this.F = { compactaClash, compactaClashes, clashesCompactos, clavesDeClashes, compactaAlmacen, almacenUso, conjuntoAGuardar, remapeaClashes, viRecorta, viQueLleva, viTextoAplicada, esConjuntoIntegral };'].join('\n'), ctx);
  const F = ctx.F;
  const f17 = () => 12.345678901234567 + Math.random();
  const caja = (id, nfr) => ({ k: id, mi: 0, id, x1: f17(), y1: f17(), z1: f17(), x2: f17(), y2: f17(), z2: f17(), frs: Array.from({ length: nfr }, (x, i) => ({ x1: f17(), y1: f17(), z1: f17(), x2: f17(), y2: f17(), z2: f17(), fid: 1000 + i })) });
  const choque = (a, b) => ({ a: caja(a, 4), b: caja(b, 4), depth: 0.0123456789, punto: { x: f17(), y: f17(), z: f17() }, aprox: true, motivo: 'sin-malla' });
  const viejo = choque(101, 202), nuevo = F.compactaClash(viejo);
  ok(JSON.stringify(nuevo) === JSON.stringify({ a: { mi: 0, id: 101 }, b: { mi: 0, id: 202 }, depth: 0.012346, aprox: true, punto: { x: Math.round(viejo.punto.x * 1e4) / 1e4, y: Math.round(viejo.punto.y * 1e4) / 1e4, z: Math.round(viejo.punto.z * 1e4) / 1e4 }, motivo: 'sin-malla' }) &&
     JSON.stringify(viejo).length > 10 * JSON.stringify(nuevo).length && !F.clashesCompactos([viejo]) && F.clashesCompactos([nuevo]) &&
     JSON.stringify(F.compactaClash({ a: { mi: 1, id: 5 }, b: { mi: 1, id: 6 }, depth: 1, aprox: false })) === '{"a":{"mi":1,"id":5},"b":{"mi":1,"id":6},"depth":1,"aprox":false}',
     'una interferencia guardada en compacto: modelo e id de cada elemento, profundidad, punto y si esta confirmada (aprox: false se guarda; mas de 10 veces menos que con sus cajas)');
  ok(JSON.stringify(F.clavesDeClashes([viejo])) === JSON.stringify([101, 202]) && JSON.stringify(F.clavesDeClashes([nuevo, { a: { mi: 1, dbId: 9 }, b: { mi: 1, dbId: 9 } }])) === JSON.stringify([101, 202, 10000009]),
     'el "⚡" lleva sus elementos de verdad (antes leia "dbId", que el motor no tiene: salia NaN y el conjunto no aislaba nada); lo guardado por la v1.292 con "dbId" tambien vale');
  // el almacen de Erick, como lo deja la v1.393: listas con cajas, corridas del calculo integral y sus conjuntos de paso
  const LS = almacen(5200000), interf = {}, conj = {};
  for (let i = 1; i <= 22; i++) interf['⚡ [Integral] reconfirma ' + i + '/22 (A) × [Integral] reconfirma ' + i + '/22 (B)'] = { cuando: 'x', a: 'a', b: 'b', federado: 'H.nwd', clashes: Array.from({ length: 120 }, (x, j) => choque(j, j + 1)) };
  interf['⚡ Muros × Tuberías'] = { cuando: 'x', a: 'Muros', b: 'Tuberías', federado: 'H.nwd', clashes: Array.from({ length: 40 }, (x, j) => choque(j, j + 500)) };
  conj['[Integral] reconfirma 1/22 (A)'] = { name: '[Integral] reconfirma 1/22 (A)', regla: null, porModelo: { 'H.nwd': Array.from({ length: 30000 }, (x, j) => j) } };
  conj['Muros'] = { name: 'Muros', regla: { param: '● Categoria', valores: ['Muros'] }, porModelo: { 'H.nwd': [1, 2, 3] } };
  LS.setItem('visor.interferencias.b.p1', JSON.stringify(interf));
  LS.setItem('visor.conjuntos.b.p1', JSON.stringify(conj));
  LS.setItem('visor.sesion.b.p1', JSON.stringify({ federado: 'H.nwd', sets: [{ name: '[Integral] reconfirma 1/22 (B)', keys: [1, 2] }, { name: 'Muros', keys: [1, 2, 3] }], filtros: [] }));
  const usoAntes = F.almacenUso(LS).total;
  let cabeAntes = true; try { LS.setItem('visor.conjuntos.b.p2', 'x'.repeat(400000)); LS.removeItem('visor.conjuntos.b.p2'); } catch (e) { cabeAntes = false; }
  const R = F.compactaAlmacen(LS), I2 = JSON.parse(LS.getItem('visor.interferencias.b.p1')), C2 = JSON.parse(LS.getItem('visor.conjuntos.b.p1')), S2 = JSON.parse(LS.getItem('visor.sesion.b.p1'));
  let cabeDespues = true; try { LS.setItem('visor.conjuntos.b.p2', 'x'.repeat(400000)); } catch (e) { cabeDespues = false; }
  ok(usoAntes > 4000000 && !cabeAntes && R.quitadas === 22 && R.listas === 1 && R.conjuntosQuitados === 2 && Object.keys(I2).join() === '⚡ Muros × Tuberías' && I2['⚡ Muros × Tuberías'].clashes.length === 40 &&
     F.clashesCompactos(I2['⚡ Muros × Tuberías'].clashes) && Object.keys(C2).join() === 'Muros' && S2.sets.map(x => x.name).join() === 'Muros' && R.despues < R.antes / 20 && cabeDespues && R.fallos === 0,
     'EL ALMACEN DE ANTES, LLENO (' + (usoAntes / 1e6).toFixed(1) + ' M letras: ya no cabian 400.000 mas): al entrar se compacta (' + (R.antes / 1e6).toFixed(1) + ' M -> ' + (R.despues / 1e3).toFixed(0) +
     ' mil): fuera las 22 corridas del calculo integral y sus conjuntos de paso; las 40 interferencias de "Muros x Tuberias" y el conjunto Muros se QUEDAN; y vuelve a haber sitio');
  ok(JSON.stringify(F.compactaAlmacen(LS)) === JSON.stringify({ antes: F.compactaAlmacen(LS).antes, despues: F.compactaAlmacen(LS).antes, listas: 0, quitadas: 0, conjuntosQuitados: 0, fallos: 0 }),
     '   y si ya esta compacto no toca nada (se puede correr en cada entrada)');
  const datos = { conjuntos: [{ name: 'Grande', regla: { param: 'p', valores: ['v'] }, porModelo: { 'H.nwd': Array.from({ length: 50000 }, (x, j) => 100000 + j) } }, { name: 'Chico', regla: null, porModelo: { 'H.nwd': [1, 2, 3] } }],
    interf: [{ nombre: '⚡ A × B', modelos: ['H.nwd'], lista: Array.from({ length: 1500 }, (x, j) => F.compactaClash(choque(j, j + 1))) }, { nombre: '⚡ C × D', modelos: ['H.nwd'], lista: Array.from({ length: 1500 }, (x, j) => F.compactaClash(choque(j, j + 9))) }],
    interfActiva: '⚡ A × B', filtros: [{ param: 'p', valores: ['v'] }] };
  const fuera = F.viRecorta(datos, 380000), tamV = JSON.stringify(datos).length;
  ok(tamV <= 380000 && datos.conjuntos[0].soloRegla === true && !datos.conjuntos[1].sinElementos && datos.interf[0].lista.length === 1500 && datos.interf[1].sinLista === true && fuera.length === 1 && /1 lista\(s\) de interferencias/.test(fuera[0]),
     'si la vista no cabe en el servidor: primero fuera los elementos de los conjuntos con regla (la regla los rehace), luego la lista de interferencias mas grande que no es la que se ve, y se dice (' + Math.round(tamV / 1000) + ' mil letras)');
  ok(F.viQueLleva({ conjuntos: [1, 2], interf: [1], filtros: [{ param: 'p' }, { param: '' }], modulos: [], cortes: {} }) === '2 conjunto(s), 1 interferencia(s), 1 filtro(s), camara y cortes' &&
     /^Vista aplicada: 2 conjunto\(s\) \(1 rehecho\(s\) con su regla sobre el modelo de hoy\), 1 interferencia\(s\) \(a la vista: ⚡ A × B\), 3 filtro\(s\), camara\. No se pudieron reponer \(sus modelos no estan cargados\): «X»\.$/.test(F.viTextoAplicada({ conjuntos: 2, rehechos: 1, faltan: ['X'], interf: 1, interfFaltan: [], sinLista: 0, filtros: 3, modulos: 0, activa: '⚡ A × B' })),
     'lo que lleva la vista y lo que repuso, dicho para una persona (y lo que no pudo, tambien)');

  console.log('--- 3. Unidad: Hospital La Caleta (III-1) en el Auditor PMA ---');
  const iM = leer('public/js/modo-inmersivo.js');
  const cx = { console, Math, JSON, String, Array, Object, Number, isFinite, parseFloat, Set, Map, RegExp };
  vm.createContext(cx);
  const iST = app.indexOf('const sinTildes = '), iNR = app.indexOf('const NR = {');
  vm.runInContext(leer('public/js/pma-proyectos.js') + '\n' + leer('public/js/pma-caleta.js') + '\n' + leer('public/js/norma-rm045.js') + '\n' +
    app.slice(iST, app.indexOf(';\n', iST) + 1) + '\n' + app.slice(iNR, app.indexOf('};', iNR) + 2) + '\n' +
    ['nrUpssNorm', 'nrMismaUpss', 'nrBonoUpss', 'nrNormaliza', 'nrMatch', 'nrAreaDe', 'nrEvalua', 'pmaProy', 'pmaCodigoDe', 'pmaBusca', 'pmaBuscaDiresa', 'nrExigeDe',
     'nrProyDeCat', 'nrNormaNombre', 'nrEs119', 'nrRotuloFuente', 'nr119Cuadro', 'nr119Notas', 'nr119Regla', 'nrAreaNum', 'nr119MapaModelo', 'nr119ExigeDe'].map(n => fn(app, n)).join('\n') +
    ['viDiresaFuente', 'viDiresaTexto', 'viDiresaCorto'].map(n => fn(iM, n)).join('\n') +
    '\nthis.PMA = PMA; this.NR = NR; this.NTS119 = NTS119; this.PMA_CALETA_BUILD = PMA_CALETA_BUILD;' +
    '\nthis.X = { nrExigeDe, nrEvalua, nrProyDeCat, nrRotuloFuente, nrNormaNombre, pmaCodigoDe, nr119Notas, viDiresaTexto, viDiresaCorto };', cx);
  const X = cx.X, PC = cx.PMA.caleta, NT = cx.NTS119, CF = (c) => PC.contratista.filas.find(r => r.cod === c), UN = (c) => PC.contratista.unidades[CF(c).unidad];
  const sumaN = Math.round(NT.filas.reduce((s, f) => s + (f.area || 0), 0) * 100) / 100;
  ok(NT.filas.length === 836 && sumaN === 14108.5 && NT.filas.filter(f => f.area == null).length === 6 && Object.values(NT.notas).reduce((n, o) => n + Object.keys(o).length, 0) === 152 &&
     NT.filas.filter(f => f.cod === 'MED2m').length === 2 && NT.filas.find(f => f.cod === 'MED2a').area === 13.5 && NT.filas.find(f => f.cod === 'MED2a').pagina === 109,
     'la NTS 119 entera, como el PMA normativo: 836 ambientes que suman 14 108,5 m2 (lo que dice su hoja RESUMEN), 6 sin area, 152 notas; MED2a 13,50 m2 pag. 109');
  const ce1 = CF('CE-001'), f001 = CF('F-001'), bl1 = CF('BL-001');
  ok(PC.categoria === 'III-1' && PC.norma === 'NTS 119' && PC.contratista.filas.length === 2540 && PC.contratista.rev === 'R01' && PC.contratista.fecha === '2026-05-04' &&
     PC.diresa.pendiente === true && PC.diresa.filas.length === 0 && /2540 ambientes/.test(cx.PMA_CALETA_BUILD) &&
     ce1.pmf === 'MED2a' && ce1.nivel === '2P' && ce1.area === 17.03 && ce1.norma === 13.5 && ce1.pip === 13.5 &&
     f001.area === 80.3 && f001.upss === 'UPSS CONSULTA EXTERNA' && f001.otraUpss === 'UPSS FARMACIA' && f001.pmf === 'FARM1a' &&
     bl1.normaRef === 'NTS 152-MINSA/2019/DGIESP' && /\(Consultorio de Consejería en lactancia materna\)$/.test(bl1.nombre) && bl1.area === 15.47,
     'la propuesta enviada a DIRESA (R01, 2026-05-04): 2540 ambientes por su codigo; CE-001 17,03 m2 (NTS 13,50, PIP 13,50, PMF MED2a); F-001 en C. Externa y de Farmacia; Banco de Leche con su NTS 152; sin oficio DIRESA');
  const n = (u) => u.nts != null ? NT.filas[u.nts].cod + ' ' + NT.filas[u.nts].area : '';
  ok(UN('CE-012').cods.join('+') === 'CE-012+CE-012a' && UN('CE-012').exige === 17 && n(UN('CE-012')) === 'MED2n 17' &&
     UN('CE-096').cods.join('+') === 'CE-095+CE-096' && UN('CE-096').pr === 'CE-096' && n(UN('CE-096')) === 'PRO9b 26' &&
     UN('MR-001').cods.length === 1 && UN('MR-002').cods.length === 1 && n(UN('MR-002')) === 'MRH2b 100' &&
     UN('CE-027').pmfOtro === 'MED2l' && n(UN('CE-027')) === 'MED2i 15' && UN('H-233').difiere && UN('H-233').exige === 24 && UN('H-233').declarado === 15 &&
     UN('CE-010').igualQue === 'CE-009' && UN('CE-010').exige === 13.5 && UN('CE-003a').anexoDe === 'CE-003' && UN('CE-003a').exige == null,
     'las UNIDADES de la norma: CE-012 + su medio bano (17 m2, MED2n), la antesala con su sala (PRO9b 26), dos gimnasios de 100 cada uno; el PMF MED2l de Traumatologia es Neumologia (se toma MED2i); H-233 declara 15 y la norma 24 (se exige 24, y se dice); CE-010 como CE-009');
  // el motor, con ambientes de un modelo de La Caleta (su SHYD1_CODIGO AMBIENTE)
  cx.rooms = [{ cod: 'CE-012', label: '101 · CONS. GASTROENTEROLOGIA 01', name: 'CONS. GASTROENTEROLOGIA 01', area: 17.27 }, { cod: 'CE-012a', label: '102 · 1/2 S.H.', name: '1/2 S.H.', area: 3.71 },
    { cod: 'CE-021', label: 'CONS. INFECTOLOGIA', name: 'CONS. INFECTOLOGIA', area: 14.99 }, { cod: 'CE-021a', label: '1/2 S.H.', name: '1/2 S.H.', area: 1.8 },
    { cod: 'CQ-005', label: 'SOP NEUROCIRUGIA', name: 'SOP NEUROCIRUGIA', area: 65.54 }, { cod: 'CE-027', label: 'CONS. TRAUMATOLOGIA', name: 'CONS. TRAUMATOLOGIA', area: 18.82 },
    { cod: 'CE-010', label: 'CONS. ONCOLOGIA 02', name: 'CONS. ONCOLOGIA 02', area: 18.13 }, { cod: 'CI-011', label: 'ESCALERA 01', name: 'ESCALERA 01', area: 38.33 },
    { cod: '', label: 'TOPICO DE PROCEDIMIENTOS', name: 'TOPICO DE PROCEDIMIENTOS', area: 15.2 }];
  const corre119 = (fuente) => { vm.runInContext("NR.proy = 'caleta'; NR.cat = 'III-1'; NR.fuente = '" + fuente + "';", cx); const o = {}; for (const r of cx.rooms) { const ex = X.nrExigeDe(r); o[r.cod || 'sin'] = { ex, v: ex.exige != null ? X.nrEvalua({ area: ex.exige }, ex.tiene != null ? ex.tiene : r.area, 'III-1') : null }; } return o; };
  const A = corre119('normativo');
  ok(X.nrProyDeCat('III-1') === 'caleta' && A['CE-012'].ex.exige === 17 && A['CE-012'].ex.tiene === 20.98 && A['CE-012'].v.cumple && A['CE-012'].ex.regla.clave === 'MED2n Consultorio de Gastroenterología' &&
     A['CE-012'].ex.regla.pagina === 109 && A['CE-012'].ex.unidad.map(u => u.cod + '=' + u.area).join() === 'CE-012=17.27,CE-012a=3.71' && A['CE-012'].ex.notas.some(t => /^\(2\) Incluye ½ SH/.test(t)) &&
     A['CE-012a'].ex.exige == null && A['CE-012a'].ex.anexoDe === 'CE-012' &&
     A['CE-021'].ex.tiene === 16.79 && A['CE-021'].v.cumple === false && A['CE-021'].v.delta === -0.21,
     'NORMATIVO (NTS 119): CE-012 se mide con su medio bano (17,27 + 3,71 = 20,98 >= 17: CUMPLE, con la nota "(2) Incluye ½ SH" de la pag. 109); CE-021 + el suyo (16,79 < 17: NO CUMPLE, faltan 0,21); el medio bano dice "anexo de"');
  ok(A['CQ-005'].ex.exige === 80 && A['CQ-005'].v.cumple === false && /^NTS 119 - Cuadro 4, pag\. 141 - CQX1k/.test(A['CQ-005'].ex.origen) &&
     A['CE-027'].ex.exige === 15 && A['CE-027'].ex.revisar === true && A['CE-027'].v.cumple &&
     A['CE-010'].ex.exige === 13.5 && /como CE-009/.test(A['CE-010'].ex.origen) && A['CI-011'].ex.exige == null && /^sin regla/.test(A['CI-011'].ex.origen) &&
     A.sin.ex.exige === 15 && /^nombre/.test(A.sin.ex.origen.split(' - ').pop()),
     '   la sala de Neurocirugia sin sus anexos (65,54 < 80: NO CUMPLE, Cuadro 4 pag. 141); Traumatologia con su aviso; el repetido como su hermano; la escalera "sin regla"; sin codigo, por su nombre');
  const B = corre119('contratista'), D = corre119('diresa');
  ok(B['CE-012'].ex.exige === 17.27 && /^PMA ANTEPROYECTO de la propuesta 100022-SHYD1-000-XXX-PRG-ARQ-E3-000001 R01 - codigo CE-012$/.test(B['CE-012'].ex.origen) && B['CE-012a'].ex.exige === 3.71 &&
     D['CE-012'].ex.exige === 17.27 && /^sin oficio DIRESA todavia \(la propuesta se envio y aun no se acepta\)/.test(D['CE-012'].ex.origen) &&
     X.nrRotuloFuente('normativo', 'caleta') === 'NTS 119' && /sin oficio/.test(X.nrRotuloFuente('diresa', 'caleta')) && X.nrRotuloFuente('contratista', 'caleta') === 'Propuesta (PMA enviado a DIRESA)' &&
     X.nrRotuloFuente('normativo', 'sechura') === 'NTS 113' && X.nrRotuloFuente('diresa', 'sechura') === 'DIRESA (resultante aprobado)',
     'CONTRATISTA: el PMA ANTEPROYECTO de la propuesta; DIRESA: la misma propuesta, diciendo que aun no hay oficio; los rotulos dicen NTS 119 o NTS 113 segun el proyecto');
  vm.runInContext("NR.proy = 'sechura'; NR.cat = 'I-4'; NR.fuente = 'normativo';", cx);
  const exS = X.nrExigeDe({ label: 'A-237cex PSICOPROFILAXIS', name: 'PSICOPROFILAXIS', area: 33 });
  const gas = NT.filas.find(f => /Central de Ox/.test(f.nombre));
  ok(exS.exige === 36 && /^NTS 113 - Cuadro 1/.test(exS.origen) && X.pmaCodigoDe('A-101alm ALMACEN') === 'A-101alm' && X.pmaCodigoDe('HALL PUBLICO') === '' &&
     X.pmaCodigoDe('CE-001 · CONSULTORIO') === 'CE-001' && X.pmaCodigoDe('X UCI.C-003 corredor') === 'UCI.C-003' && X.pmaCodigoDe('CC-P1-A2 Sala') === 'CC-P1-A2' &&
     /^\(1\) Incluye artería de balones/.test(X.nr119Notas(gas)[0] || ''),
     'Sechura sigue igual (NTS 113, 36 m2); el codigo de La Caleta tambien se reconoce en el rotulo; las notas de los cuadros que juntan varias UPS salen con la suya');
  ok(X.viDiresaCorto({ fuente: 'normativo', norma: 'NTS 119', estado: 'no', delta: -0.21 }) === 'NTS 119: NO cumple (faltan 0.21 m²)' &&
     X.viDiresaTexto('CE-012', { fuente: 'normativo', norma: 'NTS 119', estado: 'cumple', tiene: 20.98, exige: 17, delta: 3.98 }) === '«CE-012» CUMPLE con la norma técnica NTS 119: tiene 20.98 m² y pide 17.00 m².' &&
     X.viDiresaTexto('1/2 S.H.', { fuente: 'normativo', norma: 'NTS 119', estado: 'nd', exige: null, anexoDe: 'CE-012' }) === '«1/2 S.H.» es parte de CE-012: la norma lo mide junto con él.' &&
     X.viDiresaCorto({ fuente: 'normativo', norma: 'NTS 119', estado: 'nd', exige: null, anexoDe: 'CE-012' }) === 'NTS 119: se mide con CE-012' &&
     X.viDiresaCorto({ fuente: 'normativo', estado: 'no', delta: -1.3 }) === 'NTS 113: NO cumple (faltan 1.30 m²)',
     'el modo inmersivo dice la norma del proyecto (NTS 119) y, en un anexo, con quien se mide (sin norma propia, NTS 113 como siempre)');

  console.log('--- 4. El servidor REAL y el visor ---');
  const datosDir = fs.mkdtempSync(path.join(os.tmpdir(), 'v395-')), puerto = 42300 + Math.floor(Math.random() * 90);
  const VFED = 'urn:adsk.wipprod:fs.file:vf.ITEMFED?version=7', IFED = 'urn:adsk.wipprod:dm.lineage:ITEMFED';
  const aps = http.createServer((req, res) => { req.resume(); req.on('end', () => {
    const u = decodeURIComponent(req.url.split('?')[0]), j = (x, c) => { res.writeHead(c || 200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(x)); };
    if (u === '/project/v1/hubs') return j({ data: [{ type: 'hubs', id: 'b.h1', attributes: { name: 'ANIN' } }], links: {} });
    if (u === '/project/v1/hubs/b.h1/projects') return j({ data: [{ type: 'projects', id: 'b.p1', attributes: { name: '100017-HOSPITAL' } }, { type: 'projects', id: 'b.p2', attributes: { name: '100022-HOSPITAL LA CALETA' } }], links: {} });
    j({ errors: [{ detail: 'no existe en el APS de mentira' }] }, 404);
  }); });
  await new Promise(r0 => aps.listen(0, '127.0.0.1', r0));
  const env = Object.assign({}, process.env, { PORT: String(puerto), DATOS_DIR: datosDir, HORA_CIERRE: '24', HORA_APERTURA: '0', ADMIN_USER: 'admin', ADMIN_PASS: 'clave-de-prueba', APS_API_BASE: 'http://127.0.0.1:' + aps.address().port, PRUEBA_SESION: '1' });
  for (const k of ['GH_TOKEN', 'GH_REPO', 'GH_API', 'DATOS_CLAVE']) delete env[k];
  const envoltorio = path.join(process.cwd(), '_srv-prueba-v395.js');
  fs.writeFileSync(envoltorio, leer('server.js').replace("const API_BASE = 'https://developer.api.autodesk.com';", "const API_BASE = process.env.APS_API_BASE || 'https://developer.api.autodesk.com';"));
  const pr = cp.spawn(process.execPath, [envoltorio], { env, cwd: process.cwd() }); let log = ''; pr.stdout.on('data', t => { log += t; }); pr.stderr.on('data', t => { log += t; });
  const vivo = () => new Promise((res3) => { const q = http.get({ host: '127.0.0.1', port: puerto, path: '/acceso', timeout: 5000 }, (x) => { x.resume(); res3(x.statusCode === 200); }); q.on('error', () => res3(false)); });
  let listo = false; for (let i = 0; i < 60 && !listo; i++) { await new Promise(r0 => setTimeout(r0, 500)); listo = await vivo(); }
  ok(listo, 'el servidor arranca'); if (!listo) console.log(log.slice(-1500));
  const tres = threeMin();
  if (!tres) { console.log('FALTA three.js r71 para la biblioteca de mentira (sin red a npm)'); fallos++; }
  let RB = null;
  // el almacen VIEJO (como lo deja la v1.393) para el tercer usuario: se siembra antes de que cargue el visor
  const semilla = { interf: {}, conj: {} };
  const cajaS = (id) => ({ k: id, mi: 0, id, x1: 12.345678901234567, y1: 1.2345678901234567, z1: 0.12345678901234567, x2: 13.345678901234567, y2: 2.2345678901234567, z2: 3.2345678901234567,
    frs: Array.from({ length: 6 }, (x, i) => ({ x1: 12.345678901234567, y1: 1.2345678901234567, z1: 0.12345678901234567, x2: 13.345678901234567, y2: 2.2345678901234567, z2: 3.2345678901234567, fid: 4000 + i })) });
  for (let i = 1; i <= 24; i++) semilla.interf['⚡ [Integral] reconfirma ' + i + '/24 (A) × [Integral] reconfirma ' + i + '/24 (B)'] = { cuando: '2026-10-01T10:00:00.000Z', a: 'x', b: 'y', federado: 'MD-FED-100010.nwd', clashes: Array.from({ length: 90 }, (x, j) => ({ a: cajaS(j + 1), b: cajaS(j + 2), depth: 0.0123456789012, punto: { x: 1.123456789012, y: 2.123456789012, z: 3.123456789012 }, aprox: true, motivo: 'sin-malla' })) };
  semilla.conj['[Integral] reconfirma 1/24 (A)'] = { name: '[Integral] reconfirma 1/24 (A)', regla: null, porModelo: { 'MD-FED-100010.nwd': Array.from({ length: 20000 }, (x, j) => j + 1) }, cuando: 'x' };
  if (listo && tres) {
    const libRuta = path.join(datosDir, 'viewer3D.min.js'); fs.writeFileSync(libRuta, tres + '\n;\n' + VISOR_FALSO);
    const sesion = JSON.stringify({ project: '100017-HOSPITAL', docs: [{ id: IFED, name: 'MD-FED-100010.nwd', urn: b64(VFED), project: '100017-HOSPITAL', proj: 'b.p1' }], nav: { hub: 'b.h1', project: 'b.p1', projectName: '100017-HOSPITAL' } });
    fs.writeFileSync(path.join(datosDir, 'semilla.json'), JSON.stringify(semilla));
    const sesionC = JSON.stringify({ project: '100022-HOSPITAL LA CALETA', docs: [{ id: IFED, name: 'MD-FED-100022.nwd', urn: b64(VFED), project: '100022-HOSPITAL LA CALETA', proj: 'b.p2' }], nav: { hub: 'b.h1', project: 'b.p2', projectName: '100022-HOSPITAL LA CALETA' } });
    fs.writeFileSync(path.join(datosDir, 'conf.json'), JSON.stringify({ B: 'http://127.0.0.1:' + puerto, LIB: libRuta, SES: sesion, SESC: sesionC, SEMILLA: path.join(datosDir, 'semilla.json'), CAP: process.env.V395_CAPTURAS || '' }));
    fs.writeFileSync(path.join(datosDir, 'v.py'), String.raw`from playwright.sync_api import sync_playwright
import json,sys,time
C=json.load(open(sys.argv[1])); B=C["B"]; LIB=open(C["LIB"]).read(); CAP=C.get("CAP") or ""; SEM=open(C["SEMILLA"]).read()
R={"err":[],"consola":[]}
def espera(pg, js, ms, arg=None):
  t0=time.time()
  while time.time()-t0 < ms/1000.0:
    try:
      if pg.evaluate(js, arg): return round(time.time()-t0, 2)
    except Exception: pass
    pg.wait_for_timeout(150)
  return None
def foto(pg, nombre, sel=None):
  if CAP:
    try:
      if sel: pg.locator(sel).screenshot(path=CAP+"/"+nombre)
      else: pg.screenshot(path=CAP+"/"+nombre)
    except Exception as x: R["err"].append("foto: "+str(x)[:120])
LISTO="() => typeof props !== 'undefined' && props.byParam && props.byParam.get(CANON_PREFIX + 'Categoria') && !indiceEnMarcha && models.length > 0"
ESTADO=r"""() => ({ sets: sets.map(s => [s.name, s.keys.length, !!s.esInterf, !!s.regla, s.esInterf ? (s.clashes || []).length : null]),
  a: (sets.find(s => String(s.id) === document.getElementById('clashA').value) || {}).name || '', b: (sets.find(s => String(s.id) === document.getElementById('clashB').value) || {}).name || '',
  tol: document.getElementById('clashTol').value, clashes: clashes.length, aprox: clashes.filter(c => c.aprox).length,
  lsConj: JSON.parse(localStorage.getItem('visor.conjuntos.b.p1') || '{}'), lsInterf: (() => { const t = localStorage.getItem('visor.interferencias.b.p1') || '{}'; const d = JSON.parse(t); return { nombres: Object.keys(d), largo: t.length, cajas: /"frs"|"x1"/.test(t), n: Object.values(d).map(p => (p.clashes || []).length) }; })(),
  estado: (document.getElementById('viEstado') || {}).innerText || '' })"""
NOMBRES=[]
def dialogo(d):
  if d.type == "prompt": d.accept(NOMBRES.pop(0) if NOMBRES else "x")
  else: d.accept()
def prepara(ctx):
  ctx.add_init_script("window.__visorFalsoOpciones = { edificio: true, choques: true };")
  ctx.add_init_script("try { localStorage.setItem('visor-inmersivo-pregunta-planos', 'no'); } catch (e) {}")
  ctx.route("**/lmv/**", lambda rt: rt.fulfill(status=200, content_type=("text/css" if rt.request.url.endswith(".css") else "application/javascript"), body=("" if rt.request.url.endswith(".css") else LIB)))
  ctx.route("https://cdnjs.cloudflare.com/**", lambda rt: rt.fulfill(status=200, content_type="application/javascript", body="/* sin red */"))
def pagina(ctx, quien):
  pg=ctx.new_page()
  pg.on("pageerror", lambda x: R["err"].append(quien+": "+str(x)[:300]))
  pg.on("dialog", dialogo)
  return pg
def conjunto(pg, valor, nombre):
  # como a mano: un filtro de Categoria, marcar el valor y "+ Conjunto"
  pg.evaluate("() => { addFilter(CANON_PREFIX + 'Categoria'); renderFilters(); }")
  pg.evaluate("v => { const cards = document.querySelectorAll('#filters .fcard'); const c = cards[cards.length - 1]; const fila = [...c.querySelectorAll('.vrow')].find(r => r.innerText.trim().split('\\n')[0].trim() === v || r.innerText.indexOf(v) === 0); fila.querySelector('input[type=checkbox]').click(); }", valor)
  NOMBRES.append(nombre)
  pg.evaluate("() => { const cards = document.querySelectorAll('#filters .fcard'); cards[cards.length - 1].querySelector('.mkset').click(); }")
with sync_playwright() as p:
  b=p.chromium.launch()
  try:
    # ================= Erick (administrador): conjuntos, interferencias y la vista =================
    ce=b.new_context(viewport={"width":1400,"height":860}); prepara(ce)
    ce.request.post(B+"/api/acceso/admin", data={"usuario":"admin","clave":"clave-de-prueba"})
    ce.request.post(B+"/api/__prueba/sesion-autodesk", data={"token":"tk-erick","nombre":"Erick","portal":True})
    pg=pagina(ce, "erick")
    pg.goto(B+"/acceso"); pg.evaluate("s => localStorage.setItem('visor_session', s)", C["SES"])
    pg.goto(B+"/?entrar=1&interfaz=nueva")
    R["tIndice"]=espera(pg, LISTO, 90000)
    pg.wait_for_timeout(1200)
    conjunto(pg, "Muros", "Muros")
    conjunto(pg, "Tuberías", "Tuberías")
    pg.wait_for_timeout(600)
    pg.evaluate("() => { const S = sets.filter(s => !s.esInterf); document.getElementById('clashA').value = String(S.find(s => s.name === 'Muros').id); document.getElementById('clashB').value = String(S.find(s => s.name === 'Tuberías').id); document.getElementById('clashTol').value = '1.5'; document.getElementById('clashSoloConf').checked = false; }")
    pg.evaluate("() => document.getElementById('btnClash').click()")
    R["tClash"]=espera(pg, "() => clashes.length > 0 && document.getElementById('busy').classList.contains('hidden') && sets.some(s => s.esInterf)", 60000)
    pg.wait_for_timeout(2500)
    R["e1"]=pg.evaluate(ESTADO)
    # la vista: "Guardar vista actual", como con el raton
    pg.evaluate("() => { const p = document.getElementById('viPanel'); if (p) p.classList.remove('hidden'); }")
    NOMBRES.append("Muros y tuberías")
    pg.evaluate("() => document.getElementById('viGuardar').click()")
    R["tGuarda"]=espera(pg, "() => /^Guardada:/.test((document.getElementById('viEstado') || {}).innerText || '')", 15000)
    R["msgGuarda"]=pg.evaluate("() => document.getElementById('viEstado').innerText")
    espera(pg, "() => document.querySelectorAll('#viLista [data-viabrir]').length > 0", 10000)
    R["listaVistas"]=pg.evaluate("() => (document.getElementById('viLista') || {}).innerText || ''")
    R["almacenTxt"]=pg.evaluate("() => (document.getElementById('viAlmacen') || {}).innerText || ''")
    foto(pg, "v1.394-vista-guardada.png", "#viPanel")
    R["vistaId"]=pg.evaluate("() => (VI.lista.find(v => v.nombre === 'Muros y tuberías') || {}).id || ''")
    # ---- el calculo integral: sus corridas no se guardan (ni sus conjuntos de paso) ----
    pg.evaluate("() => { const A = sets.find(s => s.name === 'Muros'), Bt = sets.find(s => s.name === 'Tuberías'); window.__ii = iiCorreUna(A.keys.slice(), Bt.keys.slice(), 'reconfirma 1/1'); }")
    espera(pg, "() => sets.some(s => s.esInterf && /\\[Integral\\]/.test(s.name)) && document.getElementById('busy').classList.contains('hidden')", 60000)
    pg.wait_for_timeout(2500)
    R["integral"]=pg.evaluate("() => ({ enSesion: sets.filter(s => /\\[Integral\\]/.test(s.name)).length, lsInterf: Object.keys(JSON.parse(localStorage.getItem('visor.interferencias.b.p1') || '{}')), lsConj: Object.keys(JSON.parse(localStorage.getItem('visor.conjuntos.b.p1') || '{}')), sesion: ((JSON.parse(localStorage.getItem('visor.sesion.b.p1') || '{}').sets) || []).map(s => s.name) })")
    # ---- el almacen se llena: AVISA ----
    # (hasta la ultima letra: de 100.000 en 100.000, luego de 10.000, de 1.000... hasta que no cabe ni una)
    R["relleno"]=pg.evaluate("() => { let n = 0, tam = 100000, i = 0, err = 'sin tope'; while (tam >= 1 && i < 2000) { try { localStorage.setItem('relleno' + i, 'x'.repeat(tam)); i++; n += tam; } catch (e) { err = e.name; tam = Math.floor(tam / 10); } } window.__rellenos = i; return [Math.round(n / 100000), err]; }")
    NOMBRES.append("Conductos")
    pg.evaluate("() => { addFilter(CANON_PREFIX + 'Categoria'); const f = filters[filters.length - 1]; f.selected = new Set(['Conductos']); renderFilters(); const cards = document.querySelectorAll('#filters .fcard'); cards[cards.length - 1].querySelector('.mkset').click(); }")
    # (v1.395: lo que viaja al servidor ya no se pierde con el almacen lleno: "Conductos" va al servidor y se lee de la memoria de la sesion)
    R["tAviso"]=espera(pg, "() => Object.keys(JSON.parse(localStorage.getItem('visor.conjuntos.b.p1') || '{}')).indexOf('Conductos') >= 0", 8000)
    R["aviso"]=pg.evaluate("() => (document.getElementById('almacenAviso') || {}).innerText || ''")
    R["conjMem"]=pg.evaluate("() => (window.ajustesSync && ajustesSync.enMemoria) ? ajustesSync.enMemoria().map(x => x.k) : []")
    foto(pg, "v1.394-almacen-lleno.png")
    pg.evaluate("() => { for (let i = 0; i < window.__rellenos; i++) localStorage.removeItem('relleno' + i); }")
    # ================= Otro usuario (otro equipo, su propio almacen): abre la vista por su ENLACE =================
    R["invita"]=ce.request.post(B+"/api/acceso/invitar", data={"correo":"ana@anin.gob.pe","nombre":"Ana","clave":"Clave12345"}).status
    ca=b.new_context(viewport={"width":1400,"height":860}); prepara(ca)
    R["entraAna"]=ca.request.post(B+"/api/acceso/entrar", data={"codigo":"ana@anin.gob.pe","clave":"Clave12345"}).status
    ca.request.post(B+"/api/__prueba/sesion-autodesk", data={"token":"tk-ana","nombre":"Ana","portal":True})
    pa=pagina(ca, "ana")
    pa.goto(B+"/?vista="+R["vistaId"]+"&interfaz=nueva")
    R["tDialogo"]=espera(pa, "() => !!document.querySelector('button[data-si]')", 30000)
    R["dialogo"]=pa.evaluate("() => (document.querySelector('button[data-si]') || {}).parentElement ? document.querySelector('button[data-si]').parentElement.parentElement.innerText : ''")
    pa.click("button[data-si]")
    R["tAplicada"]=espera(pa, "() => /^Vista aplicada/.test((document.getElementById('viEstado') || {}).innerText || '')", 90000)
    pa.wait_for_timeout(1500)
    R["e2"]=pa.evaluate(ESTADO)
    R["chipAna"]=pa.evaluate("() => (document.getElementById('projName') || {}).textContent || ''")
    foto(pa, "v1.394-vista-abierta-por-otro.png")
    # vuelve sola en la siguiente carga de Ana (quedo en su almacen)
    pa.goto(B+"/?entrar=1&interfaz=nueva")
    espera(pa, LISTO, 90000)
    R["tVuelve"]=espera(pa, "() => sets.some(s => s.esInterf && s.name === '\\u26a1 Muros \\u00d7 Tuberías') && sets.some(s => s.name === 'Muros' && !s.esInterf)", 20000)
    # y al elegirlo se ve su lista; reconfirmar NO tira las que vienen sin cajas (las mide de nuevo)
    pa.evaluate("() => { const e = [...document.querySelectorAll('#setsList .sname')].find(x => x.textContent === '\\u26a1 Muros \\u00d7 Tuberías'); if (e) e.click(); }")
    pa.wait_for_timeout(2500)
    R["e3"]=pa.evaluate(ESTADO)
    # ================= Un tercer equipo con el almacen VIEJO (lleno de lo de la v1.393) =================
    # (otra persona, Luis: lo de Erick en el servidor no pisa el almacen sembrado; gana lo mas reciente, clave a clave)
    R["invitaLuis"]=ce.request.post(B+"/api/acceso/invitar", data={"correo":"luis@anin.gob.pe","nombre":"Luis","clave":"Clave12345"}).status
    cv=b.new_context(viewport={"width":1400,"height":860}); prepara(cv)
    cv.add_init_script("(() => { try { if (localStorage.getItem('semilla395')) return; const S = " + SEM + "; localStorage.setItem('visor.interferencias.b.p1', JSON.stringify(S.interf)); localStorage.setItem('visor.conjuntos.b.p1', JSON.stringify(S.conj)); localStorage.setItem('semilla395', '1'); } catch (e) { window.__semillaError = String(e); } })();")
    R["entraLuis"]=cv.request.post(B+"/api/acceso/entrar", data={"codigo":"luis@anin.gob.pe","clave":"Clave12345"}).status
    cv.request.post(B+"/api/__prueba/sesion-autodesk", data={"token":"tk-luis","nombre":"Luis","portal":True})
    pv=pagina(cv, "viejo")
    pv.goto(B+"/acceso")
    R["semilla"]=pv.evaluate("() => ({ err: window.__semillaError || '', largo: (localStorage.getItem('visor.interferencias.b.p1') || '').length })")
    pv.evaluate("s => localStorage.setItem('visor_session', s)", C["SES"])
    pv.goto(B+"/?entrar=1&interfaz=nueva")
    espera(pv, LISTO, 90000)
    R["tCompacta"]=espera(pv, "() => !!window.__almacenCompactado", 20000)
    R["compacta"]=pv.evaluate("() => Object.assign({}, window.__almacenCompactado, { ahora: (localStorage.getItem('visor.interferencias.b.p1') || '').length, conj: Object.keys(JSON.parse(localStorage.getItem('visor.conjuntos.b.p1') || '{}')) })")
    pv.wait_for_timeout(800)
    conjunto(pv, "Conductos", "Conductos")
    pv.wait_for_timeout(2500)
    R["despuesConj"]=pv.evaluate("() => Object.keys(JSON.parse(localStorage.getItem('visor.conjuntos.b.p1') || '{}'))")
    pv.evaluate("() => { const p = document.getElementById('viPanel'); if (p) p.classList.remove('hidden'); viLista(); }")
    pv.wait_for_timeout(800)
    R["almacenTxt2"]=pv.evaluate("() => (document.getElementById('viAlmacen') || {}).innerText || ''")
    # ================= 5. HOSPITAL LA CALETA (III-1) en el Auditor PMA: un modelo con su SHYD1_CODIGO AMBIENTE =================
    R["invitaCarla"]=ce.request.post(B+"/api/acceso/invitar", data={"correo":"carla@anin.gob.pe","nombre":"Carla","clave":"Clave12345"}).status
    cc=b.new_context(viewport={"width":1500,"height":900}, accept_downloads=True); prepara(cc)
    cc.add_init_script("window.__visorFalsoOpciones = { edificio: true, caleta: true };")
    # (el Auditor PMA se enciende como lo hace Erick: doble clic en su boton; aqui ya viene encendido en este navegador)
    cc.add_init_script("try { if (!localStorage.getItem('visor.modulos.disponibles')) localStorage.setItem('visor.modulos.disponibles', JSON.stringify(['filtros', 'sectores', 'clash', 'planos', 'gis', 'cronograma', 'aconex', 'modelos', 'norma'])); } catch (e) {}")
    R["entraCarla"]=cc.request.post(B+"/api/acceso/entrar", data={"codigo":"carla@anin.gob.pe","clave":"Clave12345"}).status
    cc.request.post(B+"/api/__prueba/sesion-autodesk", data={"token":"tk-carla","nombre":"Carla","portal":True})
    pc=pagina(cc, "caleta")
    pc.goto(B+"/acceso"); pc.evaluate("s => localStorage.setItem('visor_session', s)", C["SESC"])
    pc.goto(B+"/?entrar=1&interfaz=nueva")
    espera(pc, LISTO, 90000)
    R["tRooms"]=espera(pc, "() => typeof rooms !== 'undefined' && rooms.length >= 7", 30000)
    R["roomsC"]=pc.evaluate("() => rooms.map(r => [r.cod, r.label, r.area, r.level])")
    pc.evaluate("() => activaModulo('norma')")
    R["tAbre"]=espera(pc, "() => !document.getElementById('nrPanel').classList.contains('hidden') && /codigo de ambiente/.test(document.getElementById('nrInfo').innerText)", 10000)
    R["abre"]=pc.evaluate("() => ({ proy: $('nrProy').value, cat: $('nrCat').value, fuentes: [...$('nrFuente').options].map(o => o.value + '=' + o.textContent), info: $('nrInfo').innerText, doc: $('nrDocZona').innerText.slice(0, 600) })")
    pc.click("#nrTodos")
    pc.wait_for_timeout(700)
    R["aud"]=pc.evaluate(r"""() => ({ info: $('nrInfo').innerText, filas: NR.aud.filas.map(f => [f.amb, f.exige, f.tiene, f.ver, f.regla, f.cuadro, String(f.pagina), f.subdep]),
      avisos: document.querySelectorAll('#nrTablaZona span[title^="La propuesta y la norma"]').length, unos: (document.getElementById('nrTablaZona').innerHTML.match(/\u00b9/g) || []).length })""")
    foto(pc, "v1.394-auditor-caleta.png", "#nrPanel")
    # el detalle de uno que NO cumple con su medio bano, y una regla forzada a mano
    pc.evaluate("() => { const tr = [...document.querySelectorAll('#nrTablaZona tr[data-nr]')].find(t => t.innerText.indexOf('CE-021 ') === 0); tr.click(); }")
    pc.wait_for_timeout(500)
    R["uno"]=pc.evaluate("() => ({ txt: $('nrUno').innerText, opciones: $('nrRegla') ? $('nrRegla').options.length : 0, rotulo: (($('nrUno').innerText.match(/Regla a aplicar \\([^)]*\\)/) || [''])[0]) })")
    foto(pc, "v1.394-auditor-caleta-detalle.png", "#nrUno")
    pc.evaluate("() => { const s = $('nrRegla'); const o = [...s.options].find(x => /^MED2a Consultorio de Medicina Interna/.test(x.textContent)); s.value = o.value; s.dispatchEvent(new Event('change')); }")
    pc.wait_for_timeout(300)
    R["forzada"]=pc.evaluate("() => $('nrUno').innerText")
    # las otras dos fuentes
    pc.evaluate("() => { $('nrFuente').value = 'diresa'; $('nrFuente').dispatchEvent(new Event('change')); }")
    pc.wait_for_timeout(500)
    R["diresa"]=pc.evaluate("() => ({ info: $('nrInfo').innerText, doc: $('nrDocZona').innerText.slice(0, 500), ce012: (NR.aud.filas.find(f => /^CE-012 /.test(f.amb)) || {}).exige, origen: (NR.aud.filas.find(f => /^CE-012 /.test(f.amb)) || {}).origen })")
    pc.evaluate("() => { $('nrFuente').value = 'contratista'; $('nrFuente').dispatchEvent(new Event('change')); }")
    pc.wait_for_timeout(500)
    R["contratista"]=pc.evaluate("() => ({ info: $('nrInfo').innerText, doc: $('nrDocZona').innerText.slice(0, 400), ce012: (NR.aud.filas.find(f => /^CE-012 /.test(f.amb)) || {}).exige })")
    pc.evaluate("() => { $('nrFuente').value = 'normativo'; $('nrFuente').dispatchEvent(new Event('change')); }")
    pc.wait_for_timeout(400)
    with pc.expect_download() as dl:
      pc.click("#nrCsv")
    R["csvNombre"]=dl.value.suggested_filename
    R["csv"]=open(dl.value.path(), encoding="utf-8-sig").read()[:3000]
    # el modo inmersivo lee lo mismo (la norma del ambiente donde entras)
    R["inm"]=pc.evaluate("() => { const r = rooms.find(x => x.cod === 'CE-021'), a = rooms.find(x => x.cod === 'CE-021a'); const d = viDiresaDe(r), da = viDiresaDe(a); return { corto: viDiresaCorto(d), texto: viDiresaTexto(r.label, d), anexo: viDiresaTexto(a.label, da), tiene: d.tiene, norma: d.norma }; }")
    # y al volver a Sechura, la NTS 113 de siempre
    pc.evaluate("() => { $('nrProy').value = 'sechura'; $('nrProy').dispatchEvent(new Event('change')); }")
    pc.wait_for_timeout(300)
    R["sechura"]=pc.evaluate("() => ({ cat: $('nrCat').value, normativo: [...$('nrFuente').options].find(o => o.value === 'normativo').textContent, doc: $('nrDocZona').innerText.slice(0, 80) })")
  except Exception as x:
    R["excepcion"]=str(x)[:900]
  b.close()
print(json.dumps(R, default=str))
`);
    const corre = (args, ms) => new Promise((res4) => { const h = cp.spawn('python3', args); let o = '', e2 = ''; h.stdout.on('data', t => { o += t; }); h.stderr.on('data', t => { e2 += t; }); const t = setTimeout(() => { h.kill(); }, ms); h.on('close', () => { clearTimeout(t); res4({ o, e: e2 }); }); });
    const sal = await corre([path.join(datosDir, 'v.py'), path.join(datosDir, 'conf.json')], 900000);
    try { RB = JSON.parse(sal.o.trim().split('\n').pop()); } catch (e) { console.log(sal.o.slice(-1500) + sal.e.slice(-3000)); }
  }
  if (RB) {
    const R = RB;
    if (process.env.V395_DEBUG) fs.writeFileSync(process.env.V395_DEBUG, JSON.stringify(R, null, 1));
    if (R.excepcion) ok(false, 'la prueba en el navegador se corto: ' + R.excepcion.slice(0, 500));
    const E1 = R.e1 || {}, set = (E, n) => (E.sets || []).find(x => x[0] === n) || [];
    ok(R.tIndice != null && set(E1, 'Muros')[1] > 0 && set(E1, 'Muros')[3] === true && set(E1, 'Tuberías')[1] === 2 && R.tClash != null && E1.clashes === 2 && set(E1, '⚡ Muros × Tuberías')[1] === 4,
       'Erick crea sus conjuntos (filtro + "+ Conjunto": Muros y Tuberias) y calcula: 2 interferencias, y el "⚡ Muros × Tuberias" lleva sus 4 elementos (antes: 1, un NaN)');
    ok(Object.keys(E1.lsConj || {}).join() === 'Muros,Tuberías' && E1.lsInterf && E1.lsInterf.nombres.join() === '⚡ Muros × Tuberías' && E1.lsInterf.cajas === false && E1.lsInterf.n[0] === 2,
       '   se guardan solos en su navegador: los conjuntos, y la lista de interferencias en compacto (sin cajas: ' + (E1.lsInterf && E1.lsInterf.largo) + ' letras)');
    ok(R.tGuarda != null && /^Guardada: "Muros y tuberías" con 2 conjunto\(s\), 1 interferencia\(s\), 2 filtro\(s\), camara y cortes\.$/.test(R.msgGuarda || '') && /2 conjunto\(s\) · 1 interferencia\(s\)/.test(R.listaVistas || '') && /Almacen de este navegador: (\d+ KB|\d+,\d MB) de unos 5 MB/.test(R.almacenTxt || ''),
       '"Guardar vista actual" dice lo que guarda (' + (R.msgGuarda || '').slice(0, 120) + ') y la lista de vistas tambien ("2 conjunto(s) · 1 interferencia(s)")');
    const vistas = (() => { try { return JSON.parse(leer(path.join(datosDir, 'data-vistas.json'))).vistas; } catch (e) { return []; } })(), V = (vistas.find(v => v.nombre === 'Muros y tuberías') || {}).datos || {};
    ok(V.v === 2 && (V.conjuntos || []).map(c => c.name + ':' + !!c.regla).join() === 'Muros:true,Tuberías:true' && (V.interf || []).length === 1 && V.interf[0].lista.length === 2 && V.interf[0].modelos[0] === 'MD-FED-100010.nwd' &&
       V.clash && V.clash.a === 'Muros' && V.clash.b === 'Tuberías' && V.clash.tol === '1.5' && V.clash.soloConf === false && V.interfActiva === '⚡ Muros × Tuberías' && V.cortes && JSON.stringify(V).length < 400000,
       'la vista en el servidor lleva los conjuntos (con su regla), la interferencia con su lista y los nombres de sus modelos, el panel (A = Muros, B = Tuberias, 1,5 cm, todas) y los cortes');
    const IG = R.integral || {};
    ok(IG.enSesion >= 3 && !(IG.lsInterf || []).some(n => /Integral/.test(n)) && !(IG.lsConj || []).some(n => /Integral/.test(n)) && !(IG.sesion || []).some(n => /Integral/.test(n)) && (IG.lsInterf || []).length === 1,
       'el calculo integral corre como siempre (sus conjuntos de paso estan en la sesion) pero NO se guardan: ni sus corridas, ni sus conjuntos (eso era lo que llenaba el almacen)');
    ok(Array.isArray(R.relleno) && R.relleno[1] === 'QuotaExceededError' && R.tAviso != null && (R.conjMem || []).some(k => k === 'visor.conjuntos.b.p1' || k === 'visor.sesion.b.p1') && !/los conjuntos/.test(R.aviso || '') &&
       /El almacen de este navegador esta lleno: no se pudo guardar (un ajuste|algunos ajustes) del visor \(relleno\d+/.test(R.aviso || '') && /Vista/.test(R.aviso || ''),
       'si aun asi el almacen se llena (' + (R.relleno || [])[0] + ' x 100.000 letras): v1.395, los conjuntos NO se pierden (van al servidor y se leen de la memoria) y el aviso sale para lo que no viaja al servidor, con su nombre (antes, silencio)');
    const E2 = R.e2 || {};
    ok(R.invita === 200 && R.entraAna === 200 && R.tDialogo != null && /trae 1 modelo\(s\), y 1 no estan cargados/.test(R.dialogo || '') && R.tAplicada != null &&
       set(E2, 'Muros')[1] === set(E1, 'Muros')[1] && set(E2, 'Tuberías')[1] === 2 && set(E2, '⚡ Muros × Tuberías')[4] === 2 && E2.a === 'Muros' && E2.b === 'Tuberías' && E2.tol === '1.5' && E2.clashes === 2 &&
       /^Vista aplicada: 2 conjunto\(s\) \(2 rehecho\(s\) con su regla sobre el modelo de hoy\), 1 interferencia\(s\) \(a la vista: ⚡ Muros × Tuberías\), 2 filtro\(s\)/.test(E2.estado || '') && R.chipAna === '100017-HOSPITAL',
       'OTRO USUARIO, en otro equipo, abre la vista por su enlace: carga el federado (con el nombre del proyecto en la cabecera, antes su codigo) y quedan los conjuntos, la interferencia con su lista a la vista, A = Muros, B = Tuberias y 1,5 cm (' + (E2.estado || '').slice(0, 90) + '...)');
    const E3 = R.e3 || {};
    ok(R.tVuelve != null && E3.clashes === 2 && E3.aprox === 2 && (E3.lsInterf || {}).nombres.join() === '⚡ Muros × Tuberías',
       '   y en su siguiente entrada vuelven solos; al elegir el "⚡" se ven sus 2 interferencias y la reconfirmacion NO las descarta (vienen sin cajas: se miden de nuevo)');
    const K = R.compacta || {};
    ok(R.invitaLuis === 200 && R.entraLuis === 200 && R.semilla && !R.semilla.err && R.semilla.largo > 2500000 && R.tCompacta != null && K.quitadas === 24 && K.conjuntosQuitados === 1 && K.ahora < 5000 && (K.conj || []).length === 0 &&
       (R.despuesConj || []).join() === 'Conductos' && /Al entrar se liberaron \d+,\d MB \(interferencias guardadas en compacto y 24 corrida\(s\) del calculo integral\)/.test(R.almacenTxt2 || ''),
       'UN EQUIPO CON EL ALMACEN DE ANTES (' + ((R.semilla || {}).largo / 1e6).toFixed(1) + ' M letras de corridas del calculo integral): al entrar se compacta solo (' + K.antes + ' -> ' + K.despues + ' letras), los conjuntos nuevos vuelven a guardarse y el panel de vistas dice cuanto se libero');
    // ---- 5. La Caleta en el Auditor PMA ----
    const Ab = R.abre || {}, Au = R.aud || {}, fA = (c) => (Au.filas || []).find(f => f[0].indexOf(c + ' ') === 0) || [];
    ok(R.invitaCarla === 200 && R.entraCarla === 200 && R.tRooms != null && (R.roomsC || []).map(r => r[0]).join() === 'CE-012,CE-012a,CQ-005,CE-027,CE-021,CE-021a,CI-011' &&
       R.tAbre != null && Ab.proy === 'caleta' && Ab.cat === 'III-1' &&
       (Ab.fuentes || []).join('|') === 'normativo=Normativo (NTS 119)|diresa=Diresa (sin oficio aun: propuesta pendiente)|contratista=Contratista (propuesta enviada a DIRESA)' &&
       /^7 ambiente\(s\) en el modelo, 7 con su codigo de ambiente en la propuesta\./.test(Ab.info || '') && /NTS N° 119/.test(Ab.doc || ''),
       'EL VISOR, con un modelo de La Caleta: el Auditor PMA se abre solo en "Hospital La Caleta", III-1, con las fuentes rotuladas (NTS 119; DIRESA sin oficio aun) y lee el SHYD1_CODIGO AMBIENTE de los 7 ambientes');
    ok(/^Fuente: NTS 119 - Categoria III-1: 2 NO cumplen - 2 cumplen - 1 sin fuente - 2 anexo\(s\) que se miden con su ambiente \(¹ = la unidad entera/.test(Au.info || '') &&
       fA('CE-012').slice(1, 8).join('|') === '17.00|20.98|CUMPLE|MED2n Consultorio de Gastroenterología|1|109|UPSS CONSULTA EXTERNA' &&
       fA('CE-012a')[3] === 'anexo de CE-012' && fA('CQ-005').slice(1, 4).join('|') === '80.00|65.54|NO CUMPLE' && fA('CE-021').slice(1, 4).join('|') === '17.00|16.79|NO CUMPLE' &&
       fA('CE-027').slice(1, 5).join('|') === '15.00|18.82|CUMPLE|MED2i Consultorio de Traumatología y Ortopedia' && fA('CI-011')[3] === 'sin regla' && Au.avisos === 1 && Au.unos === 2,
       '"Auditar TODOS": ' + (Au.info || '').slice(0, 95) + '... (Gastroenterologia con su medio bano 20,98 >= 17; Neurocirugia 65,54 < 80; Infectologia 16,79 < 17; el aviso en Traumatologia)');
    const U1 = R.uno || {};
    ok(/NO CUMPLE/.test(U1.txt || '') && /17\.00 m2/.test(U1.txt || '') && /16\.79 m2/.test(U1.txt || '') && /tiene el modelo \(con sus anexos\)/.test(U1.txt || '') &&
       /Origen: NTS 119 - Cuadro 1, pag\. 110 - MED3e Consultorio de Infectología - por el codigo PMF MED3e/.test(U1.txt || '') && /\(2\) Incluye ½ SH/.test(U1.txt || '') &&
       /la NTS 119 da el area de la UNIDAD CE-021 \+ CE-021a: en el modelo CE-021 14\.99 \+ CE-021a 1\.80 = 16\.79 m2/.test(U1.txt || '') &&
       U1.opciones > 20 && U1.rotulo === 'Regla a aplicar (NTS 119, UPSS CONSULTA EXTERNA)' &&
       /CUMPLE/.test(R.forzada || '') && /13\.50 m2/.test(R.forzada || '') && /NTS 119 - Cuadro 1 \(regla forzada a mano\)/.test(R.forzada || ''),
       '   el detalle (clic en la fila): la unidad, el origen con su cuadro y pagina, la nota "(2) Incluye ½ SH", y la regla forzada a mano entre las filas de la NTS 119 de su UPSS');
    const Dr = R.diresa || {}, Co = R.contratista || {};
    ok(/^Fuente: DIRESA \(sin oficio aun: propuesta pendiente\) - Categoria III-1/.test(Dr.info || '') && /Hospital La Caleta: sin oficio DIRESA todavia\./.test(Dr.doc || '') && Dr.ce012 === '17.27' &&
       /^sin oficio DIRESA todavia/.test(Dr.origen || '') && /^Fuente: Propuesta \(PMA enviado a DIRESA\)/.test(Co.info || '') && Co.ce012 === '17.27' &&
       /propuesta de PMA 100022-SHYD1-000-XXX-PRG-ARQ-E3-000001 R01 \(2026-05-04\) - 2540 ambientes/.test(Co.doc || ''),
       '   Diresa: dice que aun no hay oficio y compara con la propuesta enviada; Contratista: el PMA ANTEPROYECTO, con la propuesta por UPSS a la derecha');
    ok(R.csvNombre === 'auditoria-nts119.csv' && /"CE-012 · 101 · CONS\. GASTROENTEROLOGIA 01";"Primer Nivel";[^\n]*;"17\.00";"20\.98";"3\.98";"CUMPLE";"III-1";"normativo"/.test(R.csv || '') &&
       (R.inm || {}).corto === 'NTS 119: NO cumple (faltan 0.21 m²)' && (R.inm || {}).texto === '«202 · CONS. INFECTOLOGIA» NO CUMPLE con la norma técnica NTS 119: tiene 16.79 m² y pide 17.00 m². Para cumplir le faltan 0.21 m².' &&
       (R.inm || {}).anexo === '«203 · 1/2 S.H.» es parte de CE-021: la norma lo mide junto con él.' &&
       (R.sechura || {}).cat === 'I-4' && (R.sechura || {}).normativo === 'Normativo (NTS 113)' && /^NTS 113 - Cuadros 1-3 verificados/.test((R.sechura || {}).doc || ''),
       '   el CSV (auditoria-nts119.csv), el modo inmersivo ("NTS 119: NO cumple (faltan 0.21 m²)"; el medio bano "es parte de CE-021") y, al volver a Sechura, la NTS 113 de siempre');
    const errs = (R.err || []).filter(e => !/favicon|net::ERR|Failed to load resource/.test(e));
    ok(errs.length === 0, 'sin errores de JavaScript' + (errs.length ? ': ' + JSON.stringify(errs).slice(0, 400) : ''));
  } else if (listo && tres) ok(false, 'la prueba en el navegador no devolvio resultados');
  pr.kill(); aps.close();
  try { fs.unlinkSync(envoltorio); } catch (e) {}
  try { fs.rmSync(datosDir, { recursive: true, force: true }); } catch (e) {}
  if (fallos) { console.log('\n== ' + fallos + ' FALLOS =='); process.exit(1); }
  console.log('\n== v1.394 EN ORDEN ==');
})();
