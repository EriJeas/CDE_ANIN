/*
 * BATERIA v1.410 — LAS INCIDENCIAS CON EL ESTADO DE FORMA, UNO A UNO. Ejecutar: node pruebas-v411.js
 *
 * El caso (Erick, 21/10/2026, Mancora): Forma da 3.691 incidencias "Abierta" y el visor reportaba 3.747 "Abierto". Eran
 * las 3.691 mas 56 en BORRADOR (Erick lo confirmo en Forma: "en borrador hay 56"). El visor juntaba "draft" con "open" en
 * "Abierto", "completed" con "closed" en "Cerrado" y el resto en "Pendiente"; ademas, varios lugares llamaban "abiertas" a
 * todo lo no cerrado. "Estas cantidades se reportan a la direccion".
 * Ahora:
 *   - cada incidencia lleva el estado de Forma: Borrador, Abierto (= "Abierta"), Pendiente, En curso, En revision,
 *     Completada, No aprobada, En disputa, Cerrado (= "Cerrada"): cada numero se comprueba con su filtro en Forma;
 *   - todo lo que dice "abiertas" es el "Abierta" de Forma (portafolio, informe PDF, informe institucional, tablero);
 *     lo que es "todo lo no cerrado" dice "sin cerrar";
 *   - las suprimidas no cuentan (deleted o deletedAt).
 * Aqui: el mapeo; la extraccion REAL (censaPortafolio) con un Autodesk de mentira con las cifras de Mancora (3.691
 * abiertas, 56 borradores, 12 en otros estados, 5.434 cerradas y 3 suprimidas); el resumen, el portafolio, el PDF, el
 * informe institucional y el tablero del visor; y el portal en un navegador.
 */
const fs = require('fs'), vm = require('vm'), path = require('path'), os = require('os'), cp = require('child_process'), http = require('http');
let fallos = 0;
const ok = (c, m) => { if (c) console.log('  OK  ' + m); else { console.log('FALLO ' + m); fallos++; } };
const srv = fs.readFileSync('server.js', 'utf8'), po = fs.readFileSync('public/js/portal.js', 'utf8'), app = fs.readFileSync('public/js/app.js', 'utf8');
const infJs = fs.readFileSync('public/js/informe.js', 'utf8'), html = fs.readFileSync('public/portal.html', 'utf8'), idx = fs.readFileSync('public/index.html', 'utf8');
const { declaracion } = require('./reporte-forma');
const SALIDA = fs.existsSync('/mnt/user-data/outputs') ? '/mnt/user-data/outputs' : os.tmpdir();

// las cifras de Mancora (21/10/2026): 9.193 incidencias en el visor = 3.691 abiertas + 56 borradores + 12 + 5.434 cerradas
const MANCORA = { open: 3691, draft: 56, pending: 4, in_review: 5, in_progress: 1, not_approved: 1, in_dispute: 1, closed: 5434 };
function issuesMancora() {
  const L = []; let n = 10184;
  for (const [st, k] of Object.entries(MANCORA)) for (let i = 0; i < k; i++) {
    n--; L.push({ id: 'iss-' + n, displayId: n, title: 'ANIN-' + (n % 3 ? 'IISS' : 'Seguridad del Edificio'), status: st, deleted: false, deletedAt: null,
      issueSubtypeId: 's1', createdBy: 'U1', assignedTo: 'U2', createdAt: '2026-0' + (1 + n % 9) + '-1' + (n % 9) + 'T10:00:00Z', dueDate: null,
      description: 'Incidencia ' + n, customAttributes: [], linkedDocuments: [] });
  }
  // las suprimidas: Forma no las cuenta (una con "deleted", otra solo con "deletedAt")
  L.push({ id: 'iss-x1', displayId: 1, title: 'X', status: 'open', deleted: true, issueSubtypeId: 's1', createdAt: '2026-01-01T00:00:00Z' });
  L.push({ id: 'iss-x2', displayId: 2, title: 'X', status: 'open', deletedAt: '2026-02-01T00:00:00Z', issueSubtypeId: 's1', createdAt: '2026-01-01T00:00:00Z' });
  L.push({ id: 'iss-x3', displayId: 3, title: 'X', status: 'draft', deleted: true, issueSubtypeId: 's1', createdAt: '2026-01-01T00:00:00Z' });
  return L;
}
const FORMA = (L, st) => L.filter(x => !x.deleted && !x.deletedAt && x.status === st).length;   // lo que da el filtro "Estado" de Forma

console.log('--- 0. Donde esta cada cosa ---');
ok(srv.includes("const ESTADOS_INCIDENCIA = { draft: 'Borrador', open: 'Abierto', pending: 'Pendiente', in_progress: 'En curso', in_review: 'En revisión',") &&
   srv.includes("completed: 'Completada', not_approved: 'No aprobada', in_dispute: 'En disputa', closed: 'Cerrado',") && !srv.includes("if (t === 'open' || t === 'draft') return 'Abierto';"),
   'el servidor: cada incidencia con el estado de Forma ("draft" ya no es "Abierto"; "completed" ya no es "Cerrado")');
ok(srv.includes('if (i.deleted || i.deletedAt) { quita(i.id); return; }   // (las suprimidas no cuentan, como en Forma)'), '   las suprimidas no cuentan');
ok(srv.includes("abiertas: Number((inc.porEstado || {}).Abierto) || 0, sinCerrar: portalAbiertas(inc.porEstado)") && srv.includes("'incidencias en otros estados sin cerrar'") &&
   srv.includes("'Inc. abiertas', 'Inc. otras', 'Inc. cerradas'") && srv.includes("n(sinCerrar(ie)), 'incidencias sin cerrar'") && srv.includes('incSinResolver: portalAbiertas((r.incid || {}).porEstado),'),
   'el portafolio y el informe PDF automatico: "abiertas" = Abierta de Forma; "otras sin cerrar" y "sin cerrar" aparte');
ok(po.includes("poDona(cI('estado'), 'Estado de incidencias', poColorIncidencia,") &&   /* v1.418: el reparto del portafolio por instantaneas ya no existe */
   po.includes("{ nombre: 'Sin cerrar', color: '#e8b04a', val: x => x.abiertas }"), 'el portal: colores por estado de Forma ("No aprobada" no es verde) y la curva dice "Sin cerrar" (creadas menos cerradas)');
ok(app.includes("if (e === 'Cerrado') r.nC++; else if (e === 'Abierto') r.nA++; else r.nP++;") && app.includes("' (sin cerrar: ' + fil.filter(x => x.e !== 'Cerrado').length + ')' + nota,") &&
   app.includes("(abiertas + otras sin cerrar \\u2212 cerradas, por fecha)"), 'el tablero del visor: "sin cerrar" donde es todo lo no cerrado');
ok(infJs.includes("else if (e === 'ABIERTO' || e === 'ABIERTA' || e === 'OPEN') abiertas.push(x);") && infJs.includes("['Otras sin cerrar (borrador, pendiente, en revision...)'"),
   'el informe institucional: "abiertas" = Abierta de Forma, y una fila "Otras sin cerrar" para que el TOTAL cuadre');
const asis = fs.readFileSync('public/js/asistente.js', 'utf8');
ok(srv.includes("criterio: conCr ? 'criticidad' : 'impacto', estados: 'forma',") && srv.includes("estados: 'forma',   // v1.410") && srv.includes('chinchetas: 1, estadosForma: 1, verificacion: job.verificacion, nombres: job.nombres }); }') &&
   srv.includes('estadosForma: !!g.estadosForma') && po.includes('PO_FORMA.estadosForma = !!(recien || j.estadosForma);') && po.includes("estados: PO_FORMA.estadosForma ? 'forma' : '', verificacion: PO_FORMA.verif || null, nombres: PO_FORMA.nombres || null }),"),
   'cada lectura nueva lleva la marca de los estados de Forma (la corrida, su detalle y el analisis guardado)');
ok(po.includes('id="pEstadosViejos"') && /* v1.418: el aviso del portafolio viejo ya no existe */ srv.includes("'* Incidencias leidas antes de la v1.410:") && srv.includes('criterioInc,   // v1.410'),
   '   y lo leido ANTES lo dice: aviso en "Flujos de trabajo e incidencias", en el portafolio y en el PDF (con * y el cambio de criterio)');
ok(srv.includes("&& !/cerrad|completad/i.test(String(x.e || ''))).length,") && po.includes("!/cerrad|completad/i.test(x.estado)).length) + '</b><span>incidencias vencidas</span>"),
   'las VENCIDAS como antes: una completada no vence');
ok(asis.includes("abiertas: inc.filter(x => x.e === 'Abierto').length, sin_cerrar:") && asis.includes("abiertas: li.filter(i => i.estado === 'open').length, sin_cerrar: abiertas.length,") &&
   app.includes("abiertas: incs.filter(x => x.e === 'Abierto').length,") && idx.includes('<option value="abiertas">Solo sin cerrar</option>'),
   'el ASISTENTE: "abiertas" = Abierta de Forma y "sin_cerrar" aparte; el filtro del panel de incidencias dice "Solo sin cerrar"');
ok(/<script src="js\/portal\.js\?v=548"><\/script>/.test(html) && /\?v=548/.test(idx) && !/\?v=477/.test(idx + html), 'token de cache 483');

console.log('--- 1. Lo puro (el codigo real) ---');
const S = { String, Object, Number, RegExp }; vm.createContext(S);
vm.runInContext(srv.slice(srv.indexOf('const ESTADOS_INCIDENCIA = {'), srv.indexOf('function estadoIncidencia(')) + declaracion(srv, 'estadoIncidencia'), S);
const ei = (s) => vm.runInContext('estadoIncidencia', S)(s);
const mapa = ['draft', 'open', 'pending', 'in_progress', 'in_review', 'completed', 'not_approved', 'in_dispute', 'closed', 'void', 'OPEN', '', 'algo_nuevo'].map(ei);
ok(JSON.stringify(mapa) === JSON.stringify(['Borrador', 'Abierto', 'Pendiente', 'En curso', 'En revisión', 'Completada', 'No aprobada', 'En disputa', 'Cerrado', 'Cerrado', 'Abierto', '(sin estado)', 'algo_nuevo']),
   'cada estado de Forma con su nombre: ' + mapa.join(' · '));

(async () => {
  // la extraccion REAL con un Autodesk de mentira
  const L = issuesMancora(), pedidas = [];
  const C = { String, Object, Number, Math, Date, Array, Map, Set, JSON, Promise, RegExp, Error, encodeURIComponent, console,
    API_BASE: 'https://aps', ISSUES: (pid) => 'https://aps/construction/issues/v1/projects/' + pid,
    proyectosDeTodasLasNubes: async () => ({ hubs: [{ id: 'b.h', nombre: 'GHEMET' }], proys: [{ id: 'b.p20', nombre: '100020-E.S. MANCORA', hub: 'b.h' }] }),
    pagNextUrl: async () => [], genteDelProyecto: async () => ({ usuarios: [{ id: 'U1', nombre: 'Revisor ANIN' }, { id: 'U2', nombre: 'GHEMET-Diseno' }] }),
    apsFetch: async (url) => /issue-types/.test(url) ? { results: [{ id: 't1', title: 'Revisores', subtypes: [{ id: 's1', title: 'Revisores - ANIN' }] }] } : { results: [] },
    paginaIssues: async (url) => { pedidas.push(url); const q = new URLSearchParams(url.split('?')[1] || ''), off = +q.get('offset') || 0, lim = +q.get('limit') || 100, st = q.get('filter[status]');
      const vivas = L.filter(x => !x.deleted && !x.deletedAt), LL = st ? vivas.filter(x => x.status === st) : L;   // (la lectura sin filtro trae tambien las suprimidas: el visor las descarta)
      return { pagination: { totalResults: st ? LL.length : vivas.length, offset: off, limit: lim }, results: LL.slice(off, off + lim) }; } };
  vm.createContext(C);
  vm.runInContext([srv.slice(srv.indexOf('const ESTADOS_INCIDENCIA = {'), srv.indexOf('function estadoIncidencia(')), srv.slice(srv.indexOf('const ESTADOS_ACC = ['), srv.indexOf('\n', srv.indexOf('const ESTADOS_ACC = ['))), 'const sinTokens = (s) => s;']
    .concat(['estadoIncidencia', 'estadoFlujo', 'estadoVencimiento', 'atributoDe', 'criticidadDe', 'descLimpia', 'chinchetaCorta', 'cuentaIncidenciasForma', 'verificaIncidencias', 'censaPortafolio'].map(n => declaracion(srv, n))).join('\n'), C);
  const R = await vm.runInContext('censaPortafolio("tk", "b.h", { errores: [] }, ["b.p20"])', C);
  const cuenta = (e) => R.incid.filter(x => x.e === e).length;
  console.log('       (Autodesk de mentira: ' + L.length + ' incidencias, ' + pedidas.length + ' paginas; el visor leyo ' + R.incid.length + ')');
  ok(cuenta('Abierto') === FORMA(L, 'open') && cuenta('Abierto') === 3691, 'MANCORA: "Abierto" en el visor = ' + cuenta('Abierto') + ' = el filtro "Abierta" de Forma (antes: 3.747)');
  ok(cuenta('Borrador') === FORMA(L, 'draft') && cuenta('Borrador') === 56 && cuenta('Cerrado') === FORMA(L, 'closed') && cuenta('Cerrado') === 5434,
     '   "Borrador" = ' + cuenta('Borrador') + ' y "Cerrado" = ' + cuenta('Cerrado') + ', iguales a sus filtros en Forma');
  ok(cuenta('Pendiente') === 4 && cuenta('En revisión') === 5 && cuenta('En curso') === 1 && cuenta('No aprobada') === 1 && cuenta('En disputa') === 1 && R.incid.length === 9193,
     '   los demas estados, cada uno con el suyo; 9.193 en total (las 3 suprimidas no cuentan)');

  // el resumen de cada corrida (informe automatico) y el portafolio
  const I = { require, Buffer, Math, Number, String, Object, Array, Map, Set, Date, JSON, Promise, RegExp }; vm.createContext(I);
  const fn = (n) => declaracion(srv, n);
  vm.runInContext(srv.slice(srv.indexOf('const INF_COL = {'), srv.indexOf('function infPorciones(')) + ['infColor', 'infPorciones', 'infPdf', 'infResumenProyecto', 'infSerieNeta', 'infDelta', 'portalAbiertas', 'portalDeCorridas'].map(fn).join('\n'), I);
  I.incid = R.incid;
  const res = vm.runInContext('infResumenProyecto([], [], incid)', I);
  ok(res.incid.porEstado.Abierto === 3691 && res.incid.porEstado.Borrador === 56 && res.incid.total === 9193, 'el resumen de la corrida: Abierto 3.691, Borrador 56, total 9.193');
  I.corr = [{ fecha: '2026-10-21', hora: '10:30', proyectos: [{ id: 'b.p20', nombre: '100020-E.S. MANCORA', resumen: res }] }];
  const port = vm.runInContext('portalDeCorridas(corr)', I)[0];
  ok(port.actual.abiertas === 3691 && port.actual.sinCerrar === 3759 && !port.actual.incViejo, 'el PORTAFOLIO: "incidencias abiertas" = 3.691 (antes 3.759: todo lo no cerrado); "sin cerrar" = 3.759');
  I.corr2 = [{ fecha: '2026-10-20', hora: '15:30', proyectos: [{ id: 'b.p21', nombre: 'VIEJO', resumen: { docs: {}, flujos: {}, incid: { total: 10, porEstado: { Abierto: 8, Cerrado: 2 } } } }] }];
  ok(vm.runInContext('portalDeCorridas(corr2)', I)[0].actual.incViejo === true, '   una corrida de antes de la v1.410 queda marcada (para decirlo)');
  I.vx = [{ e: 'Completada', v: 'Vencidos' }, { e: 'Abierto', v: 'Vencidos' }, { e: 'Cerrado', v: 'Vencidos' }];
  ok(vm.runInContext('infResumenProyecto([], [], vx)', I).incid.vencidas === 1, '   las vencidas como antes: una completada no vence');
  const buf = await vm.runInContext(`infPdf({ fecha: '2026-10-21', hora: '10:30', motivo: 'programado', via: 'cuenta', errores: [],
    proyectos: [{ nombre: '100020-E.S. MANCORA', veredicto: 'Estable', resumen: incR, delta: null, historial: [] }] })`, Object.assign(I, { incR: res }));
  ok(buf.slice(0, 5).toString() === '%PDF-' && buf.length > 5000, 'el informe PDF automatico se arma con los estados de Forma (' + buf.length + ' bytes)');

  // el informe institucional
  const F = { String, Number, Math, Map, Object, Array, RegExp, JSON }; vm.createContext(F);
  vm.runInContext(['infCuenta', 'infInc', 'infNarraInc', 'infMil', 'infPct', 'infMes'].map(n => declaracion(infJs, n)).join('\n') + '\nconst INF_MESES = ' + JSON.stringify(['', 'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'setiembre', 'octubre', 'noviembre', 'diciembre']) + ';', F);
  F.incid = R.incid;
  const d = vm.runInContext('infInc(incid)', F), narra = vm.runInContext('infNarraInc("Mancora", infInc(incid))', F);
  ok(d.abiertas === 3691 && d.otras === 68 && d.cerradas === 5434 && d.abiertas + d.otras + d.cerradas === d.total, 'el INFORME INSTITUCIONAL: abiertas 3.691, otras sin cerrar 68, cerradas 5.434 (suman el total)');
  ok(/Se tienen 3[.,]691 incidencias abiertas/.test(narra) && /68 incidencias siguen sin cerrar en otros estados \(borrador: 56, en revisión: 5, pendiente: 4/.test(narra),
     '   el parrafo: "' + (narra.match(/Se tienen 3[.,]691 incidencias abiertas/) || [''])[0] + '..." y "' + (narra.match(/Ademas[^)]*\)/) || [''])[0] + '"');

  // el tablero del visor (la curva neta)
  const T = { String, Map, Array, Object, Math, Date, RegExp, Number }; vm.createContext(T);
  vm.runInContext(declaracion(app, 'dfNetoSerie'), T);
  T.incs = [{ f: '2026-10-01', e: 'Abierto' }, { f: '2026-10-01', e: 'Borrador' }, { f: '2026-10-01', e: 'En revisión' }, { f: '2026-10-01', e: 'Cerrado', fc: '2026-10-02' }];
  const serie = vm.runInContext('dfNetoSerie(incs, "2026-10-03")', T);
  const d1 = (serie.dias || serie).find ? (serie.dias || serie).find(x => x.dia === '2026-10-01') : null;
  ok(d1 && d1.nA === 1 && d1.nP === 2 && d1.nC === 1, 'el tablero del visor: "abiertas" (1) son solo las Abiertas; borrador y en revision van en "otras sin cerrar" (2)');

  // colores del portal
  const Pc = {}; vm.createContext(Pc);
  vm.runInContext(po.slice(po.indexOf('const poColorEstado ='), po.indexOf('const poColorIncidencia =')) + po.slice(po.indexOf('const poColorIncidencia ='), po.indexOf('\n', po.indexOf('const poColorIncidencia ='))) + '\nthis.f = poColorIncidencia;', Pc);
  ok(Pc.f('No aprobada') !== '#2e9e4f' && Pc.f('Cerrado') === '#2e9e4f' && Pc.f('Borrador') !== Pc.f('Abierto') && Pc.f('En revisión') !== Pc.f('Pendiente'), 'cada estado con su color: "No aprobada" no es verde y "Borrador" no se confunde con "Abierto"');

  // ---------------- el portal en un navegador ----------------
  console.log('--- 2. El portal en un navegador ---');
  const datos = fs.mkdtempSync(path.join(os.tmpdir(), 'v411-')), inf = path.join(datos, 'informes'), puerto = 42000 + Math.floor(Math.random() * 90);
  fs.mkdirSync(inf, { recursive: true }); fs.mkdirSync(path.join(datos, 'portal-forma'), { recursive: true });
  const NOM = '100020-E.S. MANCORA';
  // b.p21: un proyecto leido ANTES de la v1.410 (su corrida y su analisis sin la marca; "Abierto" con borradores)
  const viejoInc = R.incid.slice(0, 300).map(x => Object.assign({}, x, { e: x.e === 'Borrador' ? 'Abierto' : x.e }));
  const resViejo = JSON.parse(JSON.stringify(res)); delete resViejo.incid.estados;
  resViejo.incid.porEstado.Abierto += resViejo.incid.porEstado.Borrador; delete resViejo.incid.porEstado.Borrador;   // (como se contaba antes: 3.747)
  fs.writeFileSync(path.join(inf, 'inf-2026-10-21-1030.json'), JSON.stringify({ fecha: '2026-10-21', hora: '10:30', proyectos: [{ id: 'b.p20', nombre: NOM, hub: 'h', resumen: res }, { id: 'b.p21', nombre: '100021-E.S. TALARA II', hub: 'h', resumen: resViejo }] }));
  const fila = { nombre: '100020-CNSG-AR-ZZ-DR-0001.pdf', ruta: '02_ESTUDIOS/02.04.02_AR', nivel1: '02_ESTUDIOS', nivel2: '02.04.02_AR', nivel3: '', desc: '', estado: 'EN REVISION', flujo: '', flujoId: 0,
    fPrim: '2026-09-01T10:00:00Z', fUlt: '2026-10-01T10:00:00Z', quien: 'Ana', quienUlt: 'Beto', version: 1, peso: 1000, p: 0, k: 'K1', tipUrn: 'urn:adsk.wipprod:fs.file:vf.K1?version=1' };
  fs.writeFileSync(path.join(datos, 'portal-forma', 'b.p20.json'), JSON.stringify({ DF: { filas: [fila], proys: [{ id: 'b.p20', nombre: NOM }], revs: [], conEstado: true }, incid: R.incid, flujos: [], hoy: '2026-10-21',
    fecha: '2026-10-21T15:30:00Z', quien: 'Erick', archivos: 1, incidencias: R.incid.length, chinchetas: 1, estadosForma: 1 }));
  fs.writeFileSync(path.join(datos, 'portal-forma', 'b.p21.json'), JSON.stringify({ DF: { filas: [fila], proys: [{ id: 'b.p21', nombre: '100021-E.S. TALARA II' }], revs: [], conEstado: true }, incid: viejoInc, flujos: [], hoy: '2026-10-20',
    fecha: '2026-10-20T15:30:00Z', quien: 'Erick', archivos: 1, incidencias: viejoInc.length, chinchetas: 1 }));
  const aps = http.createServer((q, r2) => { r2.writeHead(200, { 'Content-Type': 'application/json' }); r2.end(JSON.stringify({ data: [], included: [], links: {} })); });
  await new Promise(r => aps.listen(0, '127.0.0.1', r));
  const env = Object.assign({}, process.env, { PORT: String(puerto), DATOS_DIR: datos, HORA_CIERRE: '24', HORA_APERTURA: '0', ADMIN_USER: 'admin', ADMIN_PASS: 'clave-de-prueba', APS_API_BASE: 'http://127.0.0.1:' + aps.address().port, PRUEBA_SESION: '1' });
  delete env.GH_TOKEN; delete env.GH_REPO; delete env.VISOR_ACCESO;
  const envoltorio = path.join(process.cwd(), '_srv-prueba-v411.js');
  fs.writeFileSync(envoltorio, srv.replace("const API_BASE = 'https://developer.api.autodesk.com';", "const API_BASE = process.env.APS_API_BASE || 'https://developer.api.autodesk.com';"));
  const pr = cp.spawn(process.execPath, [envoltorio], { env, cwd: process.cwd() }); let log = ''; pr.stdout.on('data', t => { log += t; }); pr.stderr.on('data', t => { log += t; });
  const pide = (r) => new Promise((resv) => { const q = http.request({ host: '127.0.0.1', port: puerto, path: r, timeout: 4000 }, (x) => { x.resume(); x.on('end', () => resv(x.statusCode)); }); q.on('error', () => resv(0)); q.on('timeout', () => { q.destroy(); resv(0); }); q.end(); });
  let listo = false; for (let i = 0; i < 80 && !listo; i++) { await new Promise(r => setTimeout(r, 500)); listo = (await pide('/acceso')) === 200; }
  ok(listo, 'el servidor arranca con Mancora (la corrida de las 10:30 y su analisis guardado)');
  fs.writeFileSync(path.join(datos, 'conf.json'), JSON.stringify({ B: 'http://127.0.0.1:' + puerto, SAL: SALIDA }));
  fs.writeFileSync(path.join(datos, 'v.py'), String.raw`from playwright.sync_api import sync_playwright
import json,sys
C=json.load(open(sys.argv[1])); B=C["B"]; SAL=C["SAL"]
R={"err":[]}
def W(pg, js, t=30000): pg.wait_for_function(js, timeout=t)
with sync_playwright() as p:
  b=p.chromium.launch()
  ctx=b.new_context(viewport={"width":1500,"height":1000})
  ctx.add_init_script("try{localStorage.setItem('portal.tema','oscuro')}catch(e){}")
  ctx.request.post(B+"/api/acceso/admin", data={"usuario":"admin","clave":"clave-de-prueba"})
  ctx.request.post(B+"/api/__prueba/sesion-autodesk", data={"token":"tk-a","nombre":"Erick","portal":True})
  pg=ctx.new_page(); pg.on("pageerror", lambda x: R["err"].append(str(x)[:300]))
  pg.goto(B+"/portal.html")
  W(pg, "typeof PO!=='undefined' && PO.proyectos.length>0")
  pg.wait_for_timeout(800)
  R["port"]=pg.evaluate("(()=>{PO.sel=null; try{poTablero()}catch(e){} const k=[...document.querySelectorAll('#pTablero .kpi')].map(x=>x.innerText.replace(/\\s+/g,' ')); const ch=[...document.querySelectorAll('#pTablero .chip')].map(x=>x.innerText); return {kpis:k, lista:(document.getElementById('pLista')||{}).textContent||'', chips:ch}})()")   # v1.418: la lista esta oculta (textContent)
  dep=pg.evaluate("poDepto(PO.proyectos.find(p=>p.id==='b.p20'))")
  W(pg, "(typeof poPrePortada==='function' && typeof PO!=='undefined' && PO.rolLeido===true && PO.proyectos.length>0 && (poPrePortada(true), true)) && getComputedStyle(document.getElementById('pPre')).display==='flex'")
  pg.click("#pPreCuerpo .proy[data-pdep='"+dep+"']"); pg.wait_for_timeout(300)
  pg.click("#pPre [data-pproy='b.p20']")
  W(pg, "!!document.querySelector('[data-pest=fi]') && typeof window.__repEstado==='function'", 60000); pg.wait_for_timeout(500)
  pg.click("[data-pest='fi']")
  W(pg, "!!document.querySelector('#pTabGraf [data-caja=\"px-i:estado\"]') || [...document.querySelectorAll('#pTabGraf .caja')].some(c=>/Estado de incidencias/.test(c.textContent))", 60000)
  pg.wait_for_timeout(800)
  R["fi"]=pg.evaluate("(()=>{const c=[...document.querySelectorAll('#pTabGraf .caja')].find(c=>/Estado de incidencias/.test(c.textContent)); const kp=[...document.querySelectorAll('.kpi')].map(x=>x.innerText.replace(/\\s+/g,' ')); return {dona:c?c.innerText.replace(/\\s+/g,' '):'', kpis:kp, viejo:!!document.getElementById('pEstadosViejos')}})()")
  try:
    r=pg.evaluate("(()=>{const t=document.querySelector('.kpis').getBoundingClientRect(); const c=[...document.querySelectorAll('#pTabGraf .caja')].find(c=>/Estado de incidencias/.test(c.textContent)).getBoundingClientRect(); const a=document.getElementById('pTabCont').getBoundingClientRect(); return {x:Math.max(0,a.left+scrollX-6), y:t.top+scrollY-50, width:Math.min(a.width+12, innerWidth), height:c.bottom-t.top+62}})()")
    pg.mouse.move(5,995); pg.screenshot(path=SAL+"/v1.410-estados-como-forma.png", full_page=True, clip=r)
  except Exception as e:
    R["cap"]=str(e)
  # b.p21: leido antes de la v1.410 -> lo dice
  pg.goto(B+"/portal.html")
  W(pg, "typeof PO!=='undefined' && PO.proyectos.length>0 && (typeof poPrePortada==='function' && typeof PO!=='undefined' && PO.rolLeido===true && PO.proyectos.length>0 && (poPrePortada(true), true)) && getComputedStyle(document.getElementById('pPre')).display==='flex'")
  dep=pg.evaluate("poDepto(PO.proyectos.find(p=>p.id==='b.p21'))")
  pg.click("#pPreCuerpo .proy[data-pdep='"+dep+"']"); pg.wait_for_timeout(300)
  pg.click("#pPre [data-pproy='b.p21']")
  W(pg, "!!document.querySelector('[data-pest=fi]') && typeof window.__repEstado==='function'", 60000); pg.wait_for_timeout(500)
  pg.click("[data-pest='fi']")
  W(pg, "[...document.querySelectorAll('#pTabGraf .caja')].some(c=>/Estado de incidencias/.test(c.textContent))", 60000); pg.wait_for_timeout(500)
  R["viejo"]=pg.evaluate("(()=>{const c=document.getElementById('pEstadosViejos'); return c?c.innerText:''})()")
  b.close()
print(json.dumps(R))
`);
  const salida = await new Promise((resv) => { const pp = cp.spawn('python3', [path.join(datos, 'v.py'), path.join(datos, 'conf.json')]); let so = '', se = ''; pp.stdout.on('data', t => { so += t; }); pp.stderr.on('data', t => { se += t; }); pp.on('close', () => resv({ so, se })); });
  let B = null; try { B = JSON.parse(salida.so.trim().split('\n').pop()); } catch (e) { B = null; }
  pr.kill(); aps.close(); try { fs.unlinkSync(envoltorio); } catch (e) {}
  if (!B) { ok(false, 'el portal se abrio en el navegador'); console.log(salida.se.slice(-2500), log.slice(-1500)); }
  else {
    const num = (t) => +String(t || '').replace(/[^\d]/g, '');
    const kAb = (B.port.kpis || []).find(k => /incidencias abiertas de/.test(k)) || '';
    ok(!B.err.length, 'sin errores de JavaScript' + (B.err.length ? ': ' + B.err.join(' | ') : ''));
    ok(/3[.,]691 incidencias abiertas/.test(B.port.lista), 'PORTAFOLIO: en la lista de proyectos Mancora con "3,691 incidencias abiertas" (como Forma) (v1.418: los KPI de las instantaneas del portafolio ya no van)');
    const dona = B.fi.dona || '';
    const val = (et) => { const m = new RegExp(et + '\\s*·\\s*([\\d.,]+)').exec(dona); return m ? num(m[1]) : -1; };
    ok(val('Abierto') === 3691 && val('Borrador') === 56 && val('Cerrado') === 5434 && val('En revisión') === 5 && val('Pendiente') === 4,
       '"FLUJOS DE TRABAJO E INCIDENCIAS" -> "Estado de incidencias": Abierto 3,691 · Borrador 56 · Cerrado 5,434 · En revisión 5 · Pendiente 4 (cada uno como su filtro en Forma)');
    const ks = B.fi.kpis.join(' | ');
    ok(/9[.,]193 incidencias \(de 9[.,]193\)/.test(ks) && /3[.,]759 incidencias sin cerrar/.test(ks), '   los indicadores: 9,193 incidencias y 3,759 "sin cerrar" (abiertas + borradores + otros estados)');
    ok(!B.cap && fs.existsSync(path.join(SALIDA, 'v1.410-estados-como-forma.png')), 'captura: v1.410-estados-como-forma.png' + (B.cap ? ' (' + B.cap + ')' : ''));
    ok(!B.fi.viejo && /^Estas incidencias se leyeron antes de la v1\.410/.test(B.viejo || '') && /Actualizar analisis/.test(B.viejo || ''),
       'un analisis de ANTES de la v1.410 lo dice en "Flujos de trabajo e incidencias" ("Abierto" con borradores: pulsa «Actualizar analisis»); uno nuevo no');
    // v1.418: el aviso del portafolio viejo ("N proyecto(s) con incidencias leidas antes de la v1.410") ya no existe: la pantalla inicial trabaja con los analisis guardados
  }
  fs.rmSync(datos, { recursive: true, force: true });
  if (fallos) { console.log('\n== ' + fallos + ' FALLOS =='); process.exit(1); }
  console.log('\n== v1.410 EN ORDEN ==');
})();
