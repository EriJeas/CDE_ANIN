/*
 * BATERIA v1.411 — QUE CUADRE CON FORMA: LA VERIFICACION AL TERMINAR DE LEER, "COMPARAR CON FORMA AHORA" Y LAS TABLAS
 * "CREADO POR" Y "ASIGNADO A". Ejecutar: node pruebas-v412.js
 *
 * El caso (Erick, 21/10/2026, Sechura, actualizado a las 11:43): el visor 4.121 abiertas, 59 borradores, 17 pendientes,
 * 3 en revision y 5.898 cerradas (10.098); Forma 4.114, 59, 17, 3 y 5.917 (10.110). Borrador, Pendiente y En revision
 * cuadraban; Abierta y Cerrada no. La lectura de incidencias es de 100 en 100 (de la mas nueva a la mas antigua) durante
 * minutos: si mientras tanto se crean incidencias, la lista se corre (una pagina repite lo ultimo de la anterior y las
 * nuevas no se leen) y lo que se cierra despues de leido queda abierto. Aqui se REPRODUCE: 12 creadas y 19 cerradas
 * durante la lectura dan exactamente 4.121 / 5.898 contra 4.114 / 5.917. Y se comprueba que ahora:
 *   - cada incidencia cuenta UNA vez (por su id);
 *   - al terminar, el visor pregunta a Forma cuantas hay en cada estado; lo que no cuadra se vuelve a leer y se corrige;
 *   - el portal lo dice ("Verificado con Forma"), y "Comparar con Forma ahora" cuenta cada estado en ese momento;
 *   - "Flujos de trabajo e incidencias" tiene las tablas "Creado por" y "Asignado a" (persona x estado), que filtran todo.
 */
const fs = require('fs'), vm = require('vm'), path = require('path'), os = require('os'), cp = require('child_process'), http = require('http');
let fallos = 0;
const ok = (c, m) => { if (c) console.log('  OK  ' + m); else { console.log('FALLO ' + m); fallos++; } };
const srv = fs.readFileSync('server.js', 'utf8'), po = fs.readFileSync('public/js/portal.js', 'utf8'), html = fs.readFileSync('public/portal.html', 'utf8'), idx = fs.readFileSync('public/index.html', 'utf8');
const { declaracion } = require('./reporte-forma');
const SALIDA = fs.existsSync('/mnt/user-data/outputs') ? '/mnt/user-data/outputs' : os.tmpdir();

/* ------------- Sechura de mentira: 10.098 incidencias; durante la lectura se crean 12 y se cierran 19 ------------- */
const INICIAL = { open: 4121, draft: 59, pending: 17, in_review: 3, closed: 5898 };
const GENTE = { U1: 'Revisor ANIN Arquitectura', U2: 'Revisor ANIN IISS', U3: 'Revisor ANIN Seguridad', U4: 'Revisor UKDT', E1: 'GHEMET-Diseño', R1: 'ANIN-BIM' };
function sechura() {
  let s = 11; const rnd = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;
  const bolsa = []; for (const [st, k] of Object.entries(INICIAL)) for (let i = 0; i < k; i++) bolsa.push(st);
  for (let i = bolsa.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [bolsa[i], bolsa[j]] = [bolsa[j], bolsa[i]]; }
  const L = bolsa.map((st, k) => ({ id: 'i' + k, displayId: 200 + k, status: st, title: 'ANIN-' + ['Arquitectura', 'IISS', 'Seguridad'][k % 3], description: 'Incidencia ' + (200 + k),
    createdBy: ['U1', 'U2', 'U3', 'U4'][k % 4], assignedTo: k % 5 === 0 ? 'R1' : 'E1', issueSubtypeId: 's1', createdAt: new Date(Date.UTC(2025, 5, 1) + k * 3600000).toISOString(), deleted: false, customAttributes: [], linkedDocuments: [] }));
  return L;   // (en orden de creacion)
}
function autodeskQueSeMueve(L, alPaso) {
  const A = { pags: 0, movido: false, pedidas: [] };
  const vivas = () => L.filter(x => !x.deleted && !x.deletedAt);
  A.mueve = () => {   // 12 creadas (las mas nuevas) y 19 cerradas de las ya leidas (entre las mas nuevas)
    A.movido = true;
    const ya = L.slice().reverse().slice(0, 2900).filter(x => x.status === 'open').slice(0, 19);
    for (const x of ya) x.status = 'closed';
    for (let k = 0; k < 12; k++) L.push({ id: 'n' + k, displayId: 11286 + k, status: 'open', title: 'ANIN-Ingenieria Seguridad', description: 'Nueva ' + k, createdBy: 'U3', assignedTo: 'E1', issueSubtypeId: 's1',
      createdAt: new Date(Date.UTC(2026, 9, 21, 16, 45) + k * 1000).toISOString(), deleted: false, customAttributes: [], linkedDocuments: [] });
  };
  A.pagina = (url) => {
    A.pedidas.push(url);
    const una = /\/issues\/([^/?]+)$/.exec(url.split('?')[0]);
    if (una) { A.unas = (A.unas || 0) + 1; const x = L.find(y => y.id === decodeURIComponent(una[1])); if (!x) { const e = new Error('404'); e.status = 404; throw e; } return Object.assign({}, x); }
    if (A.falla && A.falla(url)) { const e = new Error('Bad Request'); e.status = 400; throw e; }
    const q = new URLSearchParams(url.split('?')[1] || ''), off = +q.get('offset') || 0, lim = +q.get('limit') || 100, st = q.get('filter[status]'), orden = q.get('sortBy') || '';
    if (!st && lim === 100 && !A.movido && ++A.pags === (alPaso || 30)) A.mueve();
    let LL = st ? vivas().filter(x => x.status === st) : vivas();
    LL = LL.slice().sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1));
    if (orden === '-createdAt') LL.reverse();
    return { pagination: { totalResults: LL.length, offset: off, limit: lim }, results: LL.slice(off, off + lim).map(x => Object.assign({}, x)) };
  };
  return A;
}
const cuentaPor = (filas, f) => { const m = {}; for (const x of filas) m[f(x)] = (m[f(x)] || 0) + 1; return m; };

console.log('--- 0. Donde esta cada cosa ---');
ok(srv.includes("app.get('/api/portal/:pid/forma-conteo', requirePortal, async (req, res) => {") && srv.includes("if (!(req.session && req.session.admin)) return res.status(403).json({ error: 'solo-administrador'") &&
   srv.includes("'&filter[status]=' + st"), 'el servidor: "cuantas hay en cada estado AHORA" en Forma (filter[status] y el total que declara; solo el administrador)');
ok(fs.readFileSync('reporte-forma.js', 'utf8').includes('window.__repIncTodas = function ()') && po.includes("typeof window.__repIncTodas === 'function'") && srv.includes('const f = await cuentaIncidenciasForma(pid, token, req.session.sid), porEstado = {};'),
   '   "Comparar con Forma ahora" con todas las incidencias del analisis y la misma cuenta de la verificacion');
ok(srv.includes('async function verificaIncidencias(o) {') && srv.includes("try { if (!incHuecos) p.verif = await verificaIncidencias({ pid, token, sid: job.sid, estDe, porId, incid, pone, quita, repetidas }); }") &&
   srv.includes("&filter[status]=${st}&sortBy=createdAt") && srv.includes('if (porId.has(i.id)) incid[porId.get(i.id)] = f; else { porId.set(i.id, incid.length); incid.push(f); }'),
   '   la lectura: cada incidencia una vez (por su id) y, al terminar, la verificacion con Forma (lo que no cuadra se relee y se corrige)');
ok(srv.includes('verificacion: job.verificacion, nombres: job.nombres }); }') && srv.includes('verificacion: g.verificacion || null') && srv.includes('verificacion: p.verif || null, nombres: p.nombres || null }, infDetalleFiConCreador(flP, inP))'),
   '   la verificacion queda con el analisis guardado y con la instantanea de las corridas');
ok(po.includes("h += '<div class=\"pPersonas\">' + poPersonasHtml(inc, Fi, 'creado por', 'Creado por', nom) + poPersonasHtml(inc, Fi, 'asignado a', 'Asignado a', nom) + '</div>'") &&
   po.includes("(port ? '' : poVerifHtml(det) + poCmpHtml(p, det, incTodas)) + '<div class=\"graf\">'") && po.includes("if (e.target.closest && e.target.closest('#pCmpForma')) { poCmpForma(); return; }"),
   'el portal -> un proyecto -> "Flujos de trabajo e incidencias" (v1.447: «Detalle de incidencias»): debajo de los indicadores, la verificacion y "Comparar con Forma ahora"; debajo de los graficos, "Creado por" y "Asignado a"');
ok(html.includes('.pPersonas { display:grid;') && /<script src="js\/portal\.js\?v=548"><\/script>/.test(html) && /\?v=548/.test(idx) && !/\?v=478/.test(idx + html), 'estilos de las tablas y token de cache 483');

console.log('--- 1. Lo puro (el codigo real) ---');
(async () => {
  const L = sechura(), A = autodeskQueSeMueve(L, 30);
  const C = { String, Object, Number, Math, Date, Array, Map, Set, JSON, Promise, RegExp, Error, encodeURIComponent, console,
    API_BASE: 'https://aps', ISSUES: (pid) => 'https://aps/construction/issues/v1/projects/' + pid,
    proyectosDeTodasLasNubes: async () => ({ hubs: [{ id: 'b.h', nombre: 'GHEMET' }], proys: [{ id: 'b.p17', nombre: '100017-E.S. SECHURA', hub: 'b.h' }] }),
    pagNextUrl: async () => [], genteDelProyecto: async () => ({ usuarios: ['U1', 'U2', 'U3', 'U4'].map(id => ({ id, nombre: GENTE[id] })), empresas: [{ id: 'E1', nombre: GENTE.E1 }], roles: [{ id: 'R1', nombre: GENTE.R1 }] }),
    apsFetch: async (url) => { if (/issue-types/.test(url)) return { results: [{ id: 't1', title: 'Revisores', subtypes: [{ id: 's1', title: 'Revisores - ANIN' }] }] };
      const m = /\/issues\/([^/?]+)$/.exec(url); if (m) { const x = L.find(y => y.id === decodeURIComponent(m[1])); if (!x) { const e = new Error('404'); e.status = 404; throw e; } return Object.assign({}, x); } return { results: [] }; },
    paginaIssues: async (url) => A.pagina(url) };
  vm.createContext(C);
  vm.runInContext([srv.slice(srv.indexOf('const ESTADOS_INCIDENCIA = {'), srv.indexOf('function estadoIncidencia(')), srv.slice(srv.indexOf('const ESTADOS_ACC = ['), srv.indexOf('\n', srv.indexOf('const ESTADOS_ACC = ['))), 'const sinTokens = (s) => s;']
    .concat(['estadoIncidencia', 'estadoFlujo', 'estadoVencimiento', 'atributoDe', 'criticidadDe', 'descLimpia', 'chinchetaCorta', 'cuentaIncidenciasForma', 'verificaIncidencias', 'censaPortafolio'].map(n => declaracion(srv, n))).join('\n'), C);
  const R = await vm.runInContext('censaPortafolio("tk", "b.h", { errores: [] }, ["b.p17"])', C);
  const v = R.proys[0].verif || {}, forma = cuentaPor(L.filter(x => !x.deleted), x => x.status);
  console.log('       (Forma al final: ' + JSON.stringify(forma) + '; ' + A.pedidas.length + ' consultas)');
  ok(v.leido && v.leido.Abierto === 4121 && v.leido.Cerrado === 5898 && v.leido.Borrador === 59 && v.leido.Pendiente === 17 && v.leido['En revisión'] === 3,
     'TU CASO REPRODUCIDO: 12 creadas y 19 cerradas MIENTRAS se lee -> la lectura de 100 en 100 da Abierto 4.121 y Cerrado 5.898 (lo que vio el visor a las 11:43)');
  ok(v.forma && v.forma.Abierto === 4114 && v.forma.Cerrado === 5917 && v.total === 10110 && v.repetidas === 12,
     '   y Forma, al terminar: Abierta 4.114, Cerrada 5.917, total 10.110 (tus capturas); la lectura repitio 12 (las nuevas corrieron la lista)');
  const fin = cuentaPor(R.incid, x => x.e);
  ok(v.cuadra === true && fin.Abierto === 4114 && fin.Cerrado === 5917 && fin.Borrador === 59 && fin.Pendiente === 17 && fin['En revisión'] === 3 && R.incid.length === 10110 && new Set(R.incid.map(x => x.n)).size === 10110,
     'AHORA: la verificacion relee lo que no cuadra y el analisis queda IGUAL a Forma: Abierto 4.114 · Borrador 59 · Pendiente 17 · En revision 3 · Cerrado 5.917 · 10.110 (sin repetidas)');
  ok(v.corregidas.length === 19 && v.corregidas.every(c => c.antes === 'Abierto' && c.ahora === 'Cerrado') && v.agregadas === 12 && JSON.stringify(v.releidos) === JSON.stringify(['Abierto', 'Cerrado']) && v.porPedir === 0 && !A.unas,
     '   y dice que corrigio: 19 que se cerraron (Abierto -> Cerrado), 12 que se crearon; releyo solo Abierto y Cerrado (sin pedir ninguna una por una)');
  // un cierre masivo (450) y una suprimida mientras se lee
  { const L3 = sechura(), A3 = autodeskQueSeMueve(L3, 99999); let pg = 0; const p0 = A3.pagina;
    A3.pagina = (url) => { if (!/filter\[status\]/.test(url) && /limit=100/.test(url) && ++pg === 40) { const ya = L3.slice().reverse().slice(0, 3900); ya.filter(x => x.status === 'open').slice(0, 450).forEach(x => { x.status = 'closed'; }); ya.find(x => x.status === 'closed').deleted = true; } return p0(url); };
    C.paginaIssues = async (url) => A3.pagina(url);
    const R3 = await vm.runInContext('censaPortafolio("tk", "b.p17", { errores: [] }, ["b.p17"])', C), v3 = R3.proys[0].verif, f3 = cuentaPor(L3.filter(x => !x.deleted), x => x.status), e3 = cuentaPor(R3.incid, x => x.e);
    ok(v3.cuadra && e3.Abierto === f3.open && e3.Cerrado === f3.closed && R3.incid.length === L3.filter(x => !x.deleted).length && v3.quitadas === 1 && v3.porPedir === 1 && R3.proys[0].incCompleto,
       'un cierre masivo (450) y una suprimida mientras se lee: cuadra (' + e3.Abierto + ' / ' + e3.Cerrado + '), la suprimida se quita (1 sola consulta una por una) y el analisis queda completo'); }
  // un estado que Forma no acepta y una relectura que falla: no se pierde nada y se dice
  { const L4 = sechura(), A4 = autodeskQueSeMueve(L4, 30); A4.falla = (url) => /filter\[status\]=in_dispute/.test(url); C.paginaIssues = async (url) => A4.pagina(url);
    const R4 = await vm.runInContext('censaPortafolio("tk", "b.p17", { errores: [] }, ["b.p17"])', C), v4 = R4.proys[0].verif;
    const L5 = sechura(), A5 = autodeskQueSeMueve(L5, 30); A5.falla = (url) => /filter\[status\]=closed&sortBy=createdAt/.test(url) && /offset=300/.test(url); C.paginaIssues = async (url) => A5.pagina(url);
    const R5 = await vm.runInContext('censaPortafolio("tk", "b.p17", { errores: [] }, ["b.p17"])', C), v5 = R5.proys[0].verif;
    ok(v4 && !v4.error && v4.desglose === false && R4.incid.length > 10000 && v5 && !v5.error && v5.errores.some(e => /^Cerrado: /.test(e)) && v5.leido.Abierto === 4121 && v5.corregidas.length > 0,
       'un estado que Forma no acepta (400): sin desglose, sin fallar; una relectura que falla a mitad: se sigue con lo demas y se dice (' + v5.errores[0] + ')'); }
  C.paginaIssues = async (url) => A.pagina(url);
  // sin cambios mientras se lee: una sola pasada y 10 conteos
  const L2 = sechura(), A2 = autodeskQueSeMueve(L2, 99999); C.paginaIssues = async (url) => A2.pagina(url);
  const R2 = await vm.runInContext('censaPortafolio("tk", "b.h", { errores: [] }, ["b.p17"])', C);
  ok(R2.proys[0].verif.cuadra && R2.incid.length === 10098 && A2.pedidas.length === 101 + 10 && !R2.proys[0].verif.corregidas.length, 'sin cambios durante la lectura: cuadra a la primera (101 paginas + 10 conteos; nada que corregir)');

  // las tablas "Creado por" y "Asignado a" (codigo real del portal)
  const P = { String, Object, Number, Math, Map, Set, Array, RegExp, JSON, PO_ENLACE: false, PO: { esAdmin: true, cmp: null } }; vm.createContext(P);
  vm.runInContext(['escP', 'poCab', 'poFiltra'].map(n => declaracion(po, n)).join('\n') + '\n' + po.slice(po.indexOf('const poColorEstado ='), po.indexOf('\n', po.indexOf('const poColorIncidencia ='))) + '\n' +
    po.slice(po.indexOf('const PO_ORDEN_EST = ['), po.indexOf('async function poCmpForma(')) + '\nconst fmt = (n) => Number(n || 0).toLocaleString("es-PE");\nthis.T = poPersonasHtml; this.V = poVerifHtml; this.K = poCmpHtml;', P);
  const inc = R.incid.map(x => ({ estado: x.e, 'creado por': x.o || '(sin dato)', 'asignado a': x.a || '(sin asignar)' }));
  const t1 = P.T(inc, {}, 'creado por', 'Creado por'), t2 = P.T(inc, {}, 'asignado a', 'Asignado a');
  const num = (s) => +String(s).replace(/[^\d]/g, '');
  const totFila = (t, k) => { const m = new RegExp('data-k="' + k + '">([\\d.,]+)</td></tr>').exec(t); return m ? num(m[1]) : -1; };
  const porCreador = cuentaPor(inc, x => x['creado por']), porAsig = cuentaPor(inc, x => x['asignado a']);
  ok(Object.entries(porCreador).every(([k, n]) => totFila(t1, k) === n) && Object.entries(porAsig).every(([k, n]) => totFila(t2, k) === n) && /<b>10,110<\/b>/.test(t1) && /<b>10,110<\/b>/.test(t2),
     '"Creado por" (' + Object.keys(porCreador).length + ' personas) y "Asignado a" (' + Object.entries(porAsig).map(([k, n]) => k + ' ' + n).join(', ') + '): cada fila con su total y el total 10,110');
  const cols = [...t1.matchAll(/<th class="pPerN[^"]*" data-graf="px-i:estado" data-k="([^"]+)"/g)].map(m => m[1]);
  ok(JSON.stringify(cols) === JSON.stringify(['Borrador', 'Abierto', 'Pendiente', 'En revisión', 'Cerrado']) && t1.includes('data-graf2="px-i:estado"') && t1.includes('data-caja="px-i:creado por"') && t1.includes('data-zoom="px-i:creado por"'),
     '   una columna por estado en el orden de Forma; cada celda filtra por la persona y el estado; "ver en grande"');
  const t3 = P.T(inc, { 'creado por': GENTE.U3, estado: 'Abierto' }, 'creado por', 'Creado por');
  ok((t3.match(/<tr/g) || []).length - 2 === Object.keys(porCreador).length && /<tr class="on"><td class="pPerNom" data-graf="px-i:creado por" data-k="Revisor ANIN Seguridad"/.test(t3),
     '   con una persona y un estado elegidos, la tabla sigue mostrando a todos (la elegida resaltada)');
  const V1 = P.V({ conSesion: true, fi: { verificacion: v } }), V0 = P.V({ conSesion: true, fi: { verificacion: Object.assign({}, v, { cuadra: false, final: v.leido }) } });
  ok(/Verificado con Forma/.test(V1) && /Abierto 4,114/.test(V1) && /se corrigieron 19 estado\(s\), se agregaron 12/.test(V1) && /Comparar con Forma ahora/.test(V0) && /Abierto 4,121/.test(V0),
     'el aviso: "Verificado con Forma ... cada estado cuadra" (y lo que corrigio); si no cuadra, lo dice con las cifras de cada lado');

  // ---------------- el portal en un navegador ----------------
  console.log('--- 2. El portal en un navegador ---');
  const datos = fs.mkdtempSync(path.join(os.tmpdir(), 'v412-')), inf = path.join(datos, 'informes'), puerto = 42100 + Math.floor(Math.random() * 90);
  fs.mkdirSync(inf, { recursive: true }); fs.mkdirSync(path.join(datos, 'portal-forma'), { recursive: true });
  const NOM = '100017-E.S. SECHURA';
  const fila = { nombre: '100017-CNSG-AR-ZZ-DR-0001.pdf', ruta: '02_ESTUDIOS/02.04.02_AR', nivel1: '02_ESTUDIOS', nivel2: '02.04.02_AR', nivel3: '', desc: '', estado: 'EN REVISION', flujo: '', flujoId: 0,
    fPrim: '2026-09-01T10:00:00Z', fUlt: '2026-10-01T10:00:00Z', quien: 'Ana', quienUlt: 'Beto', version: 1, peso: 1000, p: 0, k: 'K1', tipUrn: 'urn:adsk.wipprod:fs.file:vf.K1?version=1' };
  const res0 = { docs: { total: 1, aprobados: 0, porEstado: {}, porCarpeta: {} }, incid: { total: R.incid.length, porEstado: cuentaPor(R.incid, x => x.e), porCriticidad: {}, vencidas: 0, criterio: 'criticidad', serieNeta: [], estados: 'forma' }, flujos: { total: 0, porEstado: {}, porPlantilla: {}, vencidos: 0 } };
  fs.writeFileSync(path.join(inf, 'inf-2026-10-21-1145.json'), JSON.stringify({ fecha: '2026-10-21', hora: '11:45', proyectos: [{ id: 'b.p17', nombre: NOM, hub: 'h', resumen: res0 }] }));
  fs.writeFileSync(path.join(datos, 'portal-forma', 'b.p17.json'), JSON.stringify({ DF: { filas: [fila], proys: [{ id: 'b.p17', nombre: NOM }], revs: [], conEstado: true }, incid: R.incid, flujos: [], hoy: '2026-10-21',
    fecha: '2026-10-21T16:43:00Z', quien: 'Erick', archivos: 1, incidencias: R.incid.length, chinchetas: 1, estadosForma: 1, verificacion: v }));
  // el Autodesk "ahora": 2 abiertas mas que al terminar el analisis
  const AHORA = Object.assign({}, forma, { open: forma.open + 2 }), totAhora = Object.values(AHORA).reduce((a, b) => a + b, 0);
  const aps = http.createServer((q, r2) => {
    const [ruta, qs] = q.url.split('?'), u = new URLSearchParams(qs || '');
    if (/\/construction\/issues\/v1\/projects\/p17\/issues$/.test(ruta)) { const st = u.get('filter[status]'); r2.writeHead(200, { 'Content-Type': 'application/json' });
      return r2.end(JSON.stringify({ pagination: { totalResults: st ? (AHORA[st] || 0) : totAhora, offset: 0, limit: 1 }, results: [] })); }
    r2.writeHead(200, { 'Content-Type': 'application/json' }); r2.end(JSON.stringify({ data: [], included: [], links: {} }));
  });
  await new Promise(r => aps.listen(0, '127.0.0.1', r));
  const env = Object.assign({}, process.env, { PORT: String(puerto), DATOS_DIR: datos, HORA_CIERRE: '24', HORA_APERTURA: '0', ADMIN_USER: 'admin', ADMIN_PASS: 'clave-de-prueba', APS_API_BASE: 'http://127.0.0.1:' + aps.address().port, PRUEBA_SESION: '1' });
  delete env.GH_TOKEN; delete env.GH_REPO; delete env.VISOR_ACCESO;
  const envoltorio = path.join(process.cwd(), '_srv-prueba-v412.js');
  fs.writeFileSync(envoltorio, srv.replace("const API_BASE = 'https://developer.api.autodesk.com';", "const API_BASE = process.env.APS_API_BASE || 'https://developer.api.autodesk.com';"));
  const pr = cp.spawn(process.execPath, [envoltorio], { env, cwd: process.cwd() }); let log = ''; pr.stdout.on('data', t => { log += t; }); pr.stderr.on('data', t => { log += t; });
  const pide = (r) => new Promise((resv) => { const q = http.request({ host: '127.0.0.1', port: puerto, path: r, timeout: 4000 }, (x) => { x.resume(); x.on('end', () => resv(x.statusCode)); }); q.on('error', () => resv(0)); q.on('timeout', () => { q.destroy(); resv(0); }); q.end(); });
  let listo = false; for (let i = 0; i < 80 && !listo; i++) { await new Promise(r => setTimeout(r, 500)); listo = (await pide('/acceso')) === 200; }
  ok(listo, 'el servidor arranca con Sechura (el analisis verificado) y un Autodesk "ahora"');
  ok((await pide('/api/portal/b.p17/forma-conteo')) === 401 || (await pide('/api/portal/b.p17/forma-conteo')) === 403, '   "Comparar con Forma ahora" sin sesion de administrador: no');
  fs.writeFileSync(path.join(datos, 'conf.json'), JSON.stringify({ B: 'http://127.0.0.1:' + puerto, SAL: SALIDA }));
  fs.writeFileSync(path.join(datos, 'v.py'), String.raw`from playwright.sync_api import sync_playwright
import json,sys
C=json.load(open(sys.argv[1])); B=C["B"]; SAL=C["SAL"]
R={"err":[]}
def W(pg, js, t=30000): pg.wait_for_function(js, timeout=t)
KPI="(()=>{const s=[...document.querySelectorAll('.kpi span')].find(s=>/^incidencias \\(de/.test(s.textContent)); return s?+s.parentNode.querySelector('b').textContent.replace(/\\D/g,''):-1})()"
with sync_playwright() as p:
  b=p.chromium.launch()
  ctx=b.new_context(viewport={"width":1500,"height":1000})
  ctx.add_init_script("try{localStorage.setItem('portal.tema','oscuro')}catch(e){}")
  ctx.request.post(B+"/api/acceso/admin", data={"usuario":"admin","clave":"clave-de-prueba"})
  ctx.request.post(B+"/api/__prueba/sesion-autodesk", data={"token":"tk-a","nombre":"Erick","portal":True})
  pg=ctx.new_page(); pg.on("pageerror", lambda x: R["err"].append(str(x)[:300]))
  pg.goto(B+"/portal.html")
  W(pg, "typeof PO!=='undefined' && PO.proyectos.length>0 && (typeof poPrePortada==='function' && typeof PO!=='undefined' && PO.rolLeido===true && PO.proyectos.length>0 && (poPrePortada(true), true)) && getComputedStyle(document.getElementById('pPre')).display==='flex'")
  dep=pg.evaluate("poDepto(PO.proyectos.find(p=>p.id==='b.p17'))")
  pg.click("#pPreCuerpo .proy[data-pdep='"+dep+"']"); pg.wait_for_timeout(300)
  pg.click("#pPre [data-pproy='b.p17']")
  W(pg, "!!document.querySelector('[data-pest=fi]') && typeof window.__repEstado==='function'", 60000); pg.wait_for_timeout(500)
  pg.click("[data-pest='fi']")
  W(pg, "!!document.querySelector('[data-caja=\"px-i:creado por\"]')", 60000); pg.wait_for_timeout(500)
  R["a"]=pg.evaluate("(()=>{const T=(x)=>(x||{}).innerText||''; const tb=(id)=>{const c=document.querySelector('[data-caja=\"'+id+'\"]'); if(!c) return null; return {tit:T(c.querySelector('h2')), filas:[...c.querySelectorAll('tbody tr')].map(r=>[r.querySelector('td').getAttribute('data-k'), T(r.lastElementChild)]), pie:T(c.querySelector('tfoot'))}}; return {verif:T(document.getElementById('pVerif')), btn:!!document.getElementById('pCmpForma'), cre:tb('px-i:creado por'), asi:tb('px-i:asignado a')}})()")
  R["k0"]=pg.evaluate(KPI); R["todas"]=pg.evaluate("typeof window.__repIncTodas==='function' ? window.__repIncTodas().length : -1")
  # un clic en una persona filtra todo; en una celda, persona y estado
  pg.click("[data-caja='px-i:creado por'] td.pPerNom[data-k='Revisor ANIN Seguridad']"); pg.wait_for_timeout(600)
  R["k1"]=pg.evaluate(KPI); R["chip1"]=pg.evaluate("(()=>{const c=[...document.querySelectorAll('#pTabCont .chip')].find(c=>/Filtrando/.test(c.textContent)); return c?c.innerText:''})()")
  pg.click("#pQuitarFiltros"); pg.wait_for_timeout(500)
  pg.click("[data-caja='px-i:asignado a'] td[data-k='GHEMET-Diseño'][data-k2='Abierto']"); pg.wait_for_timeout(600)
  R["k2"]=pg.evaluate(KPI); R["chip2"]=pg.evaluate("(()=>{const c=[...document.querySelectorAll('#pTabCont .chip')].find(c=>/Filtrando/.test(c.textContent)); return c?c.innerText:''})()")
  pg.click("#pQuitarFiltros"); pg.wait_for_timeout(500)
  # ver en grande
  pg.click("[data-caja='px-i:creado por'] button.zoom"); W(pg, "document.getElementById('pZoom').style.display==='flex' && !!document.querySelector('#pZoomCuerpo table.pPer')", 8000)
  R["z"]=pg.evaluate("[document.getElementById('pZoomTit').textContent, getComputedStyle(document.getElementById('pZoom')).resize]")
  pg.click("#pZoomCerrar"); pg.wait_for_timeout(300)
  # comparar con Forma ahora
  pg.click("#pCmpForma"); W(pg, "!!document.querySelector('[data-caja=pCmp] table')", 20000); pg.wait_for_timeout(300)
  R["cmp"]=pg.evaluate("(()=>{const c=document.querySelector('[data-caja=pCmp]'); return {filas:[...c.querySelectorAll('tbody tr')].map(r=>[...r.children].map(x=>x.innerText.trim())), pie:[...c.querySelectorAll('tfoot td')].map(x=>x.innerText.trim()), nota:c.querySelector('.hint').innerText}})()")
  try:
    pg.evaluate("poIzq(true)"); pg.mouse.move(5,995); pg.wait_for_timeout(300)
    r=pg.evaluate("(()=>{const a=document.querySelector('.kpis').getBoundingClientRect(), z=document.querySelector('[data-caja=pCmp]').getBoundingClientRect(), t=document.getElementById('pTabCont').getBoundingClientRect(); return {x:Math.max(0,t.left+scrollX-6), y:a.top+scrollY-10, width:Math.min(t.width+12, innerWidth), height:z.bottom-a.top+20}})()")
    pg.screenshot(path=SAL+"/v1.411-verificacion-y-comparacion.png", full_page=True, clip=r)
    r=pg.evaluate("(()=>{const a=document.querySelector('.pPersonas').getBoundingClientRect(); return {x:Math.max(0,a.left+scrollX-6), y:a.top+scrollY-6, width:Math.min(a.width+12, innerWidth), height:Math.min(a.height+12, 700)}})()")
    pg.screenshot(path=SAL+"/v1.411-creado-por-y-asignado-a.png", full_page=True, clip=r)
  except Exception as e:
    R["cap"]=str(e)
  b.close()
print(json.dumps(R))
`);
  const salida = await new Promise((resv) => { const pp = cp.spawn('python3', [path.join(datos, 'v.py'), path.join(datos, 'conf.json')]); let so = '', se = ''; pp.stdout.on('data', t => { so += t; }); pp.stderr.on('data', t => { se += t; }); pp.on('close', () => resv({ so, se })); });
  let B = null; try { B = JSON.parse(salida.so.trim().split('\n').pop()); } catch (e) { B = null; }
  pr.kill(); aps.close(); try { fs.unlinkSync(envoltorio); } catch (e) {}
  if (!B) { ok(false, 'el portal se abrio en el navegador'); console.log(salida.se.slice(-2500), log.slice(-1500)); }
  else {
    const n = (t) => +String(t || '').replace(/[^\d]/g, '');
    ok(!B.err.length, 'sin errores de JavaScript' + (B.err.length ? ': ' + B.err.join(' | ') : ''));
    ok(/Verificado con Forma/.test(B.a.verif) && /Abierto 4,114/.test(B.a.verif) && /Cerrado 5,917/.test(B.a.verif) && /total 10,110/.test(B.a.verif) && B.a.btn,
       '"FLUJOS DE TRABAJO E INCIDENCIAS": "' + B.a.verif.slice(0, 120) + '..." y el boton "Comparar con Forma ahora"');
    const cre = B.a.cre || { filas: [] }, asi = B.a.asi || { filas: [] }, porC = cuentaPor(R.incid, x => x.o), porA = cuentaPor(R.incid, x => x.a);
    ok(cre.filas.length === Object.keys(porC).length && cre.filas.every(([k, t]) => n(t) === porC[k]) && asi.filas.every(([k, t]) => n(t) === porA[k]) && /10,110/.test(cre.pie) && /10,110/.test(asi.pie),
       '   las tablas "Creado por" (' + cre.filas.map(f => f[0] + ' ' + f[1]).join(', ') + ') y "Asignado a" (' + asi.filas.map(f => f[0] + ' ' + f[1]).join(', ') + '): total 10,110');
    ok(B.todas === 10110, '   la comparacion usa TODAS las incidencias del analisis (aunque haya una seleccion de carpetas): ' + B.todas);
    ok(B.k0 === 10110 && B.k1 === porC[GENTE.U3] && /creado por = Revisor ANIN Seguridad/.test(B.chip1), '   un clic en una persona filtra TODO el tablero (' + B.k1 + ' de ' + B.k0 + ')');
    const abiertasE1 = R.incid.filter(x => x.a === GENTE.E1 && x.e === 'Abierto').length;
    ok(B.k2 === abiertasE1 && /asignado a = GHEMET-Diseño/.test(B.chip2) && /estado = Abierto/.test(B.chip2), '   una celda (GHEMET-Diseño × Abierto) filtra por las dos: ' + B.k2 + ' (= ' + abiertasE1 + ')');
    ok(/Creado por/.test(B.z[0]) && B.z[1] === 'both', '   "ver en grande": la ventana movible y redimensionable');
    const fa = (B.cmp.filas || []).find(f => f[0] === 'Abierto') || [], fc = (B.cmp.filas || []).find(f => f[0] === 'Cerrado') || [];
    ok(n(fa[1]) === 4114 && n(fa[2]) === 4116 && fa[3] === '+2' && n(fc[1]) === 5917 && fc[3] === '0' && n(B.cmp.pie[0]) === 10110 && n(B.cmp.pie[1]) === 10112 && /Actualizar analisis/.test(B.cmp.nota),
       '"COMPARAR CON FORMA AHORA": Abierto 4,114 en el analisis y 4,116 en Forma (+2); Cerrado igual; total 10,110 / 10,112; y que hacer');
    ok(!B.cap && fs.existsSync(path.join(SALIDA, 'v1.411-verificacion-y-comparacion.png')) && fs.existsSync(path.join(SALIDA, 'v1.411-creado-por-y-asignado-a.png')),
       'capturas: v1.411-verificacion-y-comparacion.png y v1.411-creado-por-y-asignado-a.png' + (B.cap ? ' (' + B.cap + ')' : ''));
  }
  fs.rmSync(datos, { recursive: true, force: true });
  if (fallos) { console.log('\n== ' + fallos + ' FALLOS =='); process.exit(1); }
  console.log('\n== v1.411 EN ORDEN ==');
})();
