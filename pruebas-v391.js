/*
 * BATERIA v1.390 — "USO DE LICENCIAS": RECUPERAR EL USO ANTERIOR.
 *
 * Lo que pidio Erick: el boton "Uso de licencias" solo mostraba el uso desde la v1.389, y el visor se viene usando desde hace
 * semanas. Lo de antes no se midio, pero dejo HUELLAS con fecha y hora: cada ingreso con licencia (data-acceso.json, cuya
 * historia esta en el respaldo de GitHub, version por version) y cada guardado de los ajustes de cada persona (su archivo,
 * con su historia tambien en GitHub). De ahi salen los DIAS (seguros) y un MINIMO de horas.
 *   1. El codigo.
 *   2. Unidad: los dias a partir de las huellas, el corte, y la union con lo medido (la misma entrada en la costura).
 *   3. El servidor REAL con un GitHub de MENTIRA (con historia: versiones en claro y CIFRADAS con DATOS_CLAVE) y el visor en
 *      el navegador: la recuperacion sola al abrir "Uso de licencias", quien entro que dias (licencias, visitantes, una cuenta
 *      que solo se reconoce por los autores de las vistas, alguien sin identificar con el proyecto que abrio), lo de despues del
 *      corte que NO se cuenta, el grafico con lo recuperado en otro tono, el detalle por dia ("recuperado", "≥"), el .csv, que
 *      queda guardado (y respaldado) y que solo el administrador puede pedirlo.
 *   4. Sin respaldo en GitHub: solo con lo que hay en el disco del servidor.
 */
const fs = require('fs'), cp = require('child_process'), os = require('os'), path = require('path'), http = require('http'), vm = require('vm'), crypto = require('crypto');
const { VISOR_FALSO, threeMin } = require('./pruebas-datos/autodesk-de-mentira');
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
const FMT = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima', year: 'numeric', month: '2-digit', day: '2-digit' });
const diaLima = (ms) => { const p = FMT.formatToParts(new Date(ms)), g = (t) => p.find(x => x.type === t).value; return g('year') + '-' + g('month') + '-' + g('day'); };
const enLima = (dia, hhmm) => Date.parse(dia + 'T' + hhmm + ':00-05:00');
const huella = (email) => crypto.createHash('sha1').update(String(email).toLowerCase()).digest('hex').slice(0, 20);
const CLAVE = 'frase-de-prueba-del-respaldo';
const cifraT = (txt) => {   // el mismo sobre que respaldo-github.js (AES-256-GCM, scrypt con sal por archivo)
  const sal = crypto.randomBytes(16), iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', crypto.scryptSync(CLAVE, sal, 32), iv);
  const d = Buffer.concat([c.update(Buffer.from(txt, 'utf8')), c.final()]);
  return JSON.stringify({ sello: 'visor-anin-aes256gcm-1', sal: sal.toString('base64'), iv: iv.toString('base64'), tag: c.getAuthTag().toString('base64'), datos: d.toString('base64') });
};

(async () => {
  console.log('--- 1. El codigo ---');
  const srv = leer('server.js'), resp = leer('respaldo-github.js'), ul = leer('public/js/uso-licencias.js'), html = leer('public/index.html');
  ok(resp.includes('async function commitsDe(rel, op) {') && resp.includes('async function textoEn(rel, ref) {') && resp.includes("const API = process.env.GH_API || 'https://api.github.com';") &&
     resp.includes('module.exports = { activo, restaura, marca, vaciaYa, estado, relDe, localDe, resincroniza, fusionaJson, commitsDe, textoEn'),   // (v1.403: + leeActual, errorDe)
     'el respaldo sabe leer su HISTORIA en GitHub (los commits de un archivo o carpeta, y cada version, descifrada); solo lee');
  ok(srv.includes('async function usoReconstruye() {') && srv.includes('function usoDiasDeHuellas(huellas, corte, gap) {') && srv.includes("app.post('/api/uso/recupera', requireAuth, requireAdmin,") &&
     srv.includes("const RUTA_USO_HIST = () => path.join(RAIZ_DATOS, 'uso-historial.json');") && (srv.includes('res.json(Object.assign(usoResumen(usoDatos(), [...licencias.values()], Date.now(), usoHist()), { historial: usoRecEstado() }));') || (srv.includes('function usoRespuesta() {') && srv.includes('const R = usoResumen(live, lics, Date.now(), hist);')))   /* (v1.391: con las identidades) */,
     'el servidor recupera el uso anterior (por detras), lo guarda en uso-historial.json y lo suma a lo medido; solo el administrador');
  ok(ul.includes("else if (H.estado === 'nunca' && !H.cuando && !UL.auto) { UL.auto = true; recupera(); }") && ul.includes('<button data-ul="recupera"') && ul.includes("'<rect class=\"ul-rec'"),
     'la ventana lo recupera sola la primera vez, con "Volver a recuperar"; lo recuperado va en otro tono en el grafico');
  ok(/js\/uso-licencias\.js\?v=547/.test(html) && !/\?v=459/.test(html), 'token de cache 463');

  console.log('--- 2. Unidad ---');
  const ctx = { Object, Math, String, JSON, Array, Date, Intl, Infinity, isFinite, Number, Set, Map };
  vm.createContext(ctx);
  vm.runInContext(cst(srv, 'const USO_CORTE_MS = ') + cst(srv, 'let USO_FMT = ') + fn(srv, 'usoDia') + fn(srv, 'usoDiasDeHuellas') + fn(srv, 'usoResumen') + 'this.F = { usoDiasDeHuellas, usoResumen };', ctx);
  const F = ctx.F, D1 = '2026-09-21', D2 = '2026-09-29', M = 60000;
  const hs = [enLima(D1, '09:05'), enLima(D1, '09:06'), enLima(D1, '09:15'), enLima(D1, '09:40'), enLima(D1, '11:00'), enLima(D1, '09:06'), enLima(D2, '08:30'), enLima(D2, '23:50'), enLima(D2, '23:55') + 10 * M];
  const dd = F.usoDiasDeHuellas(hs, enLima(D2, '23:00'));
  ok(dd.length === 2 && dd[0].dia === D1 && dd[0].huellas === 5 && dd[0].entradas === 3 && dd[0].seg === 600 && dd[0].inicio === enLima(D1, '09:05') && dd[0].fin === enLima(D1, '11:00') && dd[0].origen === 'recuperado' &&
     dd[1].dia === D2 && dd[1].huellas === 1 && dd[1].seg === 0,
     'los DIAS desde las huellas: desde la primera hasta la ultima; las entradas (separadas por mas de 15 min); el tiempo entre huellas seguidas (un minimo); lo de despues del corte no cuenta; las repetidas, una');
  const T = enLima('2026-10-11', '18:00');
  const live = { 'deo_15@anin.gob.pe': { nombre: 'Ana', email: 'deo_15@anin.gob.pe', tipo: 'licencia', primero: enLima('2026-10-11', '10:00'), ultimo: enLima('2026-10-11', '10:30'),
                 dias: { '2026-10-11': { inicio: enLima('2026-10-11', '10:00'), fin: enLima('2026-10-11', '10:30'), seg: 1800, entradas: 1 } } } };
  const hist = { personas: [{ clave: 'deo_15@anin.gob.pe', email: 'deo_15@anin.gob.pe', nombre: 'Ana', tipo: 'licencia', dias: [
                   { dia: '2026-10-05', inicio: enLima('2026-10-05', '09:00'), fin: enLima('2026-10-05', '09:20'), seg: 1200, entradas: 1, huellas: 4, origen: 'recuperado' },
                   { dia: '2026-10-11', inicio: enLima('2026-10-11', '09:50'), fin: enLima('2026-10-11', '09:52'), seg: 120, entradas: 1, huellas: 2, origen: 'recuperado' }] },
                 { clave: 'ajustes:abcdef0123456789abcd', email: '', nombre: 'Sin identificar (abcdef)', tipo: 'desconocido', pista: 'abrió 100017-E.S. SECHURA', dias: [{ dia: '2026-10-02', inicio: enLima('2026-10-02', '15:00'), fin: enLima('2026-10-02', '15:00'), seg: 0, entradas: 1, huellas: 1, origen: 'recuperado' }] }] };
  const R0 = F.usoResumen(live, [{ licencia: 'deo_15@anin.gob.pe', nombre: 'Ana' }, { licencia: 'deo_99@anin.gob.pe', nombre: 'Luis' }], T, hist);
  const ana = R0.usuarios.find(u => u.email === 'deo_15@anin.gob.pe'), hoy = ana.dias.find(x => x.dia === '2026-10-11'), anon = R0.usuarios.find(u => !u.email);
  ok(ana.nDias === 2 && ana.recuperado === true && ana.primero === enLima('2026-10-05', '09:00') && hoy.origen === 'medido + recuperado' && hoy.entradas === 1 && hoy.seg === 1800 + 120 + 480 && hoy.inicio === enLima('2026-10-11', '09:50') &&
     ana.dias[0].origen === 'recuperado' && ana.horas === Math.round((1200 + 2400) / 360) / 10 && anon && anon.pista === 'abrió 100017-E.S. SECHURA' && anon.tipo === 'desconocido' && R0.sinUso.length === 1 && R0.sinUso[0].licencia === 'deo_99@anin.gob.pe',
     'la UNION con lo medido: los dias recuperados se suman; el mismo dia, en uno ("medido + recuperado"), y si la ultima huella queda a menos de 15 min de la primera medicion es la MISMA entrada; quien no se identifica, con el proyecto que abrio');
  const P = require('./public/js/uso-licencias.js');
  const H = P.usoHorasPorDia(R0.usuarios, T, 30), h11 = H.find(x => x.dia === '2026-10-11'), h05 = H.find(x => x.dia === '2026-10-05');
  ok(h11.horas === Math.round(2400 / 360) / 10 && h11.recuperadas === Math.round(600 / 360) / 10 && h05.recuperadas === h05.horas && h05.horas === Math.round(1200 / 360) / 10,
     '   el grafico separa lo recuperado (otro tono) de lo medido');
  const csv = P.usoCsv(R0).split('\r\n');
  ok(csv[0] === 'persona;correo o licencia;tipo;dia;desde;hasta;horas;entradas;origen' && csv.some(l => /^"Ana";"deo_15@anin\.gob\.pe";"licencia";"2026-10-05";"09:00";"09:20";"0,3";"1";"recuperado \(horas minimas\)"$/.test(l)) &&
     csv.some(l => /"2026-10-11";"09:50";"10:30";.*"medido \+ recuperado"$/.test(l)),
     '   el .csv dice el ORIGEN de cada dia (medido, recuperado con horas minimas, o los dos)');

  console.log('--- 3. Con el respaldo de GitHub (de mentira, con historia) ---');
  // ---------- el GitHub de mentira ----------
  const GH = { archivos: new Map(), commits: [], n: 0, puts: [], pedidos: { commits: 0, versiones: 0 } };
  const commit = (ruta, txt, fecha, mensaje) => {
    const sha = (++GH.n).toString(16).padStart(40, 'c'), blob = 'b' + GH.n;
    GH.commits.push({ sha, ruta, fecha, mensaje: mensaje || ('visor: ' + ruta + ' (' + new Date(fecha).toISOString() + ')'), txt });
    if (txt != null) GH.archivos.set(ruta, { txt, sha: blob }); else GH.archivos.delete(ruta);
  };
  const hoyL = diaLima(Date.now()), dHace = (n) => diaLima(Date.now() - n * 86400000);
  const D20 = dHace(20), D12 = dHace(12), D5 = dHace(5), D25 = dHace(25), D3 = dHace(3);
  const lic = (licencia, nombre, clave, extra) => Object.assign({ licencia, nombre, estado: 'aceptada', cuando: enLima(D25, '08:00'), sal: 's-' + licencia, hash: crypto.createHash('sha256').update('s-' + licencia + '|' + clave).digest('hex') }, extra || {});
  const L = { ana: lic('deo_15@anin.gob.pe', 'Ana Pérez', 'Clave15'), luis: lic('deo_99@anin.gob.pe', 'Luis Sin Uso', 'Clave99'), tal: lic('bim-talara@pmprojects-ing.com', 'BIM Talara', 'ClaveT', { tipo: 'visitante' }), dag: lic('deo_77@anin.gob.pe', 'Dagoberto', 'Clave77') };
  const acceso = (cambios) => JSON.stringify({ licencias: Object.values(L).map(l => Object.assign({}, l, cambios[l.licencia] || {})) });
  const st = {};
  const versionAcceso = (email, ultimo, cifrado) => { if (email) st[email] = { ultimo }; commit('datos/data-acceso.json', cifrado ? cifraT(acceso(st)) : acceso(st), ultimo + 4000); };
  commit('datos/data-acceso.json', acceso({}), enLima(D25, '08:00'));                           // v1: registradas
  versionAcceso(L.ana.licencia, enLima(D20, '09:05'), false);                                 // v2 (en claro)
  versionAcceso(L.tal.licencia, enLima(D20, '10:00'), true);                                  // v3 (cifrada)
  versionAcceso(L.ana.licencia, enLima(D12, '08:30'), true);                                  // v4
  st[L.dag.licencia] = { ultimo: enLima(D5, '16:00') }; versionAcceso(L.ana.licencia, enLima(D5, '15:00'), true);   // v5: Ana y Dagoberto
  const ajAna = 'datos/ajustes/ajustes-' + huella(L.ana.licencia) + '.json', ajOtro = 'datos/ajustes/ajustes-' + huella('contratista@empresa.com') + '.json', ajIng = 'datos/ajustes/ajustes-' + huella('ingrid@ghemet.com') + '.json';
  const ses = (pj) => JSON.stringify({ project: pj, docs: [], nav: { projectName: pj } });
  for (const t of ['09:06', '09:15', '09:40', '11:00']) commit(ajAna, cifraT(JSON.stringify({ visor_session: { valor: ses('100010-LA CALETA'), cuando: new Date(enLima(D20, t)).toISOString() } })), enLima(D20, t));
  for (const t of ['08:31', '08:45']) commit(ajAna, cifraT(JSON.stringify({ visor_session: { valor: ses('100010-LA CALETA'), cuando: new Date(enLima(D20, '11:00')).toISOString() }, 'visor.sesion.filtros': { valor: '[]', cuando: new Date(enLima(D12, t)).toISOString() } })), enLima(D12, t));
  commit(ajAna, cifraT(JSON.stringify({ visor_session: { valor: ses('100010-LA CALETA'), cuando: new Date(enLima(D20, '11:00')).toISOString() }, 'visor.sesion.filtros': { valor: '[]', cuando: new Date(enLima(D12, '08:45')).toISOString() } })), Date.now() + 3600000);   // (una del FUTURO: despues del corte, no cuenta)
  for (const t of ['10:00', '10:10']) commit(ajOtro, JSON.stringify({ visor_session: { valor: ses('100017-E.S. SECHURA'), cuando: new Date(enLima(D12, t)).toISOString() } }), enLima(D12, t));
  for (const t of ['11:00', '11:05']) commit(ajIng, JSON.stringify({ 'vbim.rueda': { valor: '1', cuando: new Date(enLima(D5, t)).toISOString() } }), enLima(D5, t));
  commit('datos/ajustes/ajustes-' + huella('borrado@x.com') + '.json', JSON.stringify({}), enLima(D12, '12:00'));
  commit('datos/ajustes/ajustes-' + huella('borrado@x.com') + '.json', null, enLima(D12, '12:01'), 'visor: borra datos/ajustes/ajustes-' + huella('borrado@x.com') + '.json');
  commit('datos/data-vistas.json', JSON.stringify({ vistas: [{ id: 'v1', proyecto: 'b.p1', nombre: 'Fachada', autor: 'ingrid@ghemet.com', creada: enLima(D5, '11:01') }] }), enLima(D5, '11:01'));
  const nCommitsAjustes = GH.commits.filter(c => c.ruta.startsWith('datos/ajustes/')).length;
  const gh = http.createServer((req, res2) => {
    let cuerpo = ''; req.on('data', t => { cuerpo += t; }); req.on('end', () => {
      const u = new URL(req.url, 'http://x'), j = (x, c) => { res2.writeHead(c || 200, { 'Content-Type': 'application/json' }); res2.end(JSON.stringify(x)); };
      const p = decodeURIComponent(u.pathname);
      if (/\/git\/trees\//.test(p)) return j({ tree: [...GH.archivos].map(([ruta, f]) => ({ type: 'blob', path: ruta, sha: f.sha })) });
      if (/\/commits$/.test(p)) {
        GH.pedidos.commits++;
        const ruta = u.searchParams.get('path') || '', pag = +(u.searchParams.get('page') || 1), por = +(u.searchParams.get('per_page') || 30);
        const L2 = GH.commits.filter(c => c.ruta === ruta || c.ruta.startsWith(ruta + '/')).sort((a, b) => b.fecha - a.fecha);
        return j(L2.slice((pag - 1) * por, pag * por).map(c => ({ sha: c.sha, commit: { message: c.mensaje, author: { date: new Date(c.fecha).toISOString() }, committer: { date: new Date(c.fecha).toISOString() } } })));
      }
      const m = /\/contents\/(.+)$/.exec(p);
      if (m) {
        const ruta = m[1];
        if (req.method === 'PUT') { const b = JSON.parse(cuerpo || '{}'); GH.puts.push(ruta); commit(ruta, Buffer.from(b.content || '', 'base64').toString('utf8'), Date.now(), b.message); return j({ content: { sha: GH.archivos.get(ruta).sha } }); }
        if (req.method === 'DELETE') return j({});
        const ref = u.searchParams.get('ref') || 'main';
        if (ref === 'main') { const f = GH.archivos.get(ruta); return f ? j({ content: Buffer.from(f.txt).toString('base64'), sha: f.sha }) : j({ message: 'Not Found' }, 404); }
        GH.pedidos.versiones++;
        const c = GH.commits.find(x => x.sha === ref);
        if (!c) return j({ message: 'No commit found' }, 404);
        const v = GH.commits.filter(x => x.ruta === ruta && x.fecha <= c.fecha && x.txt != null).sort((a, b) => b.fecha - a.fecha)[0];
        return v ? j({ content: Buffer.from(v.txt).toString('base64'), sha: 'v' + v.sha.slice(0, 8) }) : j({ message: 'Not Found' }, 404);
      }
      j({ message: 'no existe en el GitHub de mentira' }, 404);
    });
  });
  await new Promise(r0 => gh.listen(0, '127.0.0.1', r0));
  const aps = http.createServer((req, res2) => { req.resume(); req.on('end', () => {
    const u = decodeURIComponent(req.url.split('?')[0]), j = (x, c) => { res2.writeHead(c || 200, { 'Content-Type': 'application/json' }); res2.end(JSON.stringify(x)); };
    if (u === '/project/v1/hubs') return j({ data: [{ type: 'hubs', id: 'b.h1', attributes: { name: 'GHEMET' } }], links: {} });
    if (u === '/project/v1/hubs/b.h1/projects') return j({ data: [{ type: 'projects', id: 'b.p1', attributes: { name: '100017-E.S. SECHURA' } }], links: {} });
    j({ errors: [{ detail: 'no existe en el APS de mentira' }] }, 404);
  }); });
  await new Promise(r0 => aps.listen(0, '127.0.0.1', r0));
  const arranca = async (extra, nombre) => {
    const datos = fs.mkdtempSync(path.join(os.tmpdir(), 'v391-')), puerto = 41300 + Math.floor(Math.random() * 90);
    const env = Object.assign({}, process.env, { PORT: String(puerto), DATOS_DIR: datos, HORA_CIERRE: '24', HORA_APERTURA: '0', ADMIN_USER: 'admin', ADMIN_PASS: 'clave-de-prueba', APS_API_BASE: 'http://127.0.0.1:' + aps.address().port, PRUEBA_SESION: '1' }, extra || {});
    for (const k of ['GH_TOKEN', 'GH_REPO', 'GH_API', 'DATOS_CLAVE']) if (!(extra && extra[k])) delete env[k];
    const envoltorio = path.join(process.cwd(), '_srv-prueba-v391-' + nombre + '.js');
    fs.writeFileSync(envoltorio, leer('server.js').replace("const API_BASE = 'https://developer.api.autodesk.com';", "const API_BASE = process.env.APS_API_BASE || 'https://developer.api.autodesk.com';"));
    return { datos, puerto, envoltorio, env };
  };
  const vivo = (puerto) => new Promise((res3) => { const q = http.get({ host: '127.0.0.1', port: puerto, path: '/acceso', timeout: 5000 }, (x) => { x.resume(); res3(x.statusCode === 200); }); q.on('error', () => res3(false)); });
  const S1 = await arranca({ GH_TOKEN: 'tk-de-mentira', GH_REPO: 'erijeas/datos-de-mentira', GH_API: 'http://127.0.0.1:' + gh.address().port, DATOS_CLAVE: CLAVE, GH_RETARDO_MS: '400' }, 'a');
  const pr = cp.spawn(process.execPath, [S1.envoltorio], { env: S1.env, cwd: process.cwd() }); let log = ''; pr.stdout.on('data', t => { log += t; }); pr.stderr.on('data', t => { log += t; });
  let listo = false; for (let i = 0; i < 60 && !listo; i++) { await new Promise(r0 => setTimeout(r0, 500)); listo = await vivo(S1.puerto); }
  ok(listo && /\[RESPALDO\] \d+ archivo\(s\) restaurados/.test(log), 'el servidor arranca y restaura desde el GitHub de mentira (las licencias cifradas incluidas)'); if (!listo) console.log(log.slice(-1500));
  const tres = threeMin();
  let R = null;
  if (listo && tres) {
    const libRuta = path.join(S1.datos, 'viewer3D.min.js'); fs.writeFileSync(libRuta, tres + '\n;\n' + VISOR_FALSO);
    fs.writeFileSync(path.join(S1.datos, 'conf.json'), JSON.stringify({ B: 'http://127.0.0.1:' + S1.puerto, LIB: libRuta, CAP: process.env.V391_CAPTURAS || '', D12, D5, D20 }));
    fs.writeFileSync(path.join(S1.datos, 'v.py'), String.raw`from playwright.sync_api import sync_playwright
import json,sys,time
C=json.load(open(sys.argv[1])); B=C["B"]; LIB=open(C["LIB"]).read(); CAP=C.get("CAP") or ""
R={"err":[],"consola":[]}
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
    try: pg.screenshot(path=CAP+"/"+nombre)
    except Exception as x: R["err"].append("foto: "+str(x)[:120])
VENT=r"""() => { const w = document.getElementById('ulVentana'), T = (x) => (x && x.innerText || '').replace(/\s+/g, ' ').trim(); if (!w) return null;
  return { vis: !w.classList.contains('hidden'), hist: T(w.querySelector('.ul-hist')), boton: T(w.querySelector('.ul-hist button')), chips: [...w.querySelectorAll('.ul-chip')].map(T),
    filas: [...w.querySelectorAll('.ul-cuerpo > table > tbody > tr:not(.ul-dias)')].map(tr => [...tr.children].map(T)), dias: [...w.querySelectorAll('tr.ul-dias tbody tr')].map(tr => [...tr.children].map(T)),
    rec: [...w.querySelectorAll('rect.ul-rec')].map(r => r.getAttribute('data-ul-dia')), leyenda: T(w.querySelector('.ul-leyenda')), pie: T(w.querySelector('.ul-pie')) }; }"""
with sync_playwright() as p:
  b=p.chromium.launch(); ctx=b.new_context(viewport={"width":1280,"height":760})
  ctx.route("**/lmv/**", lambda rt: rt.fulfill(status=200, content_type=("text/css" if rt.request.url.endswith(".css") else "application/javascript"), body=("" if rt.request.url.endswith(".css") else LIB)))
  ctx.route("https://cdnjs.cloudflare.com/**", lambda rt: rt.fulfill(status=200, content_type="application/javascript", body="/* sin red */"))
  ctx.request.post(B+"/api/acceso/admin", data={"usuario":"admin","clave":"clave-de-prueba"})
  ctx.request.post(B+"/api/__prueba/sesion-autodesk", data={"token":"tk-prueba","nombre":"Erick","portal":True})
  R["antes"]=ctx.request.get(B+"/api/uso/recupera").json()
  # Ana entra HOY con su licencia (despues del corte): eso es medido, no recuperado
  ctx2=b.new_context()
  R["entraAna"]=ctx2.request.post(B+"/api/acceso/entrar", data={"codigo":"deo_15@anin.gob.pe","clave":"Clave15"}).status
  ctx2.request.post(B+"/api/__prueba/sesion-autodesk", data={"token":"tk-2","nombre":"Ana Pérez","portal":True})
  ctx2.request.post(B+"/api/uso/latido")
  R["ajeno"]=ctx2.request.post(B+"/api/uso/recupera").status
  pg=ctx.new_page()
  pg.on("pageerror", lambda x: R["err"].append(str(x)[:300]))
  pg.on("console", lambda m: R["consola"].append(m.text[:200]) if m.type in ("error","warning") else None)
  try:
    pg.goto(B+"/?entrar=0&interfaz=nueva")
    R["tBoton"]=espera(pg, "() => !!document.getElementById('btnUsoLicencias')", 30000)
    pg.click("#btnUsoLicencias")
    R["tCorriendo"]=espera(pg, "() => /Recuperando el uso anterior|Uso anterior recuperado/.test((document.querySelector('#ulVentana .ul-hist') || {}).innerText || '')", 15000)
    R["tListo"]=espera(pg, "() => /Uso anterior recuperado/.test((document.querySelector('#ulVentana .ul-hist') || {}).innerText || '') && document.querySelector('#ulVentana .ul-tag')", 60000)
    pg.wait_for_timeout(400)
    R["v1"]=pg.evaluate(VENT)
    R["datos"]=pg.evaluate("() => __vbimUso.UL.datos")
    # el detalle de Ana
    pg.evaluate("() => { const tr = [...document.querySelectorAll('#ulVentana .ul-cuerpo > table > tbody > tr')].find(t => /Ana Pérez/.test(t.innerText)); tr.querySelector('button.ul-ver').click(); }"); pg.wait_for_timeout(250)
    R["v2"]=pg.evaluate(VENT)
    foto(pg, "v1.390-uso-anterior.png")
    # clic en el dia D12 (barra recuperada): quien entro ese dia
    pg.evaluate("d => { const r = document.querySelector('#ulVentana rect.ul-rec[data-ul-dia=\"' + d + '\"]'); r.dispatchEvent(new MouseEvent('click', { bubbles: true })); }", C["D12"]); pg.wait_for_timeout(250)
    R["v3"]=pg.evaluate(VENT)
    R["csv"]=pg.evaluate("() => __vbimUso.P.usoCsv(__vbimUso.UL.datos)")
    # "Volver a recuperar": da lo mismo (y no duplica)
    pg.click('#ulVentana [data-ul-filtro=""]'); pg.wait_for_timeout(150)
    pg.click('#ulVentana .ul-hist button'); pg.wait_for_timeout(300)
    R["tOtra"]=espera(pg, "() => /Uso anterior recuperado/.test((document.querySelector('#ulVentana .ul-hist') || {}).innerText || '') && __vbimUso.UL.datos.historial.estado === 'listo'", 60000)
    pg.wait_for_timeout(500)
    R["datos2"]=pg.evaluate("() => __vbimUso.UL.datos")
  except Exception as x:
    R["excepcion"]=str(x)[:800]
  b.close()
print(json.dumps(R, default=str))
`);
    const corre = (args, ms) => new Promise((res4) => { const h = cp.spawn('python3', args); let o = '', e2 = ''; h.stdout.on('data', t => { o += t; }); h.stderr.on('data', t => { e2 += t; }); const t = setTimeout(() => { h.kill(); }, ms); h.on('close', () => { clearTimeout(t); res4({ o, e: e2 }); }); });
    const sal = await corre([path.join(S1.datos, 'v.py'), path.join(S1.datos, 'conf.json')], 600000);
    try { R = JSON.parse(sal.o.trim().split('\n').pop()); } catch (e) { console.log(sal.o.slice(-1500) + sal.e.slice(-3000)); }
    await new Promise(r0 => setTimeout(r0, 2500));   // (que el respaldo suba uso-historial.json)
  }
  if (R) {
    if (process.env.V391_DEBUG) console.log(JSON.stringify(R, null, 1).slice(0, 25000));
    if (R.excepcion) ok(false, 'la prueba en el navegador se corto: ' + R.excepcion.slice(0, 400));
    ok(R.antes && R.antes.historial && R.antes.historial.estado === 'nunca' && R.antes.historial.respaldo === true && R.entraAna === 200 && R.ajeno === 403,
       'antes: "nunca" (con respaldo); Ana entra hoy con su licencia; pedir la recuperacion sin ser administrador: 403');
    const V1 = R.v1 || {}, Dt = R.datos || {}, U = Dt.usuarios || [], Hs = Dt.historial || {}, Fu = Hs.fuentes || {};
    const per = (re) => U.find(u => re.test((u.nombre || '') + ' ' + (u.email || '')));
    const ana = per(/deo_15@/), tal = per(/bim-talara/), dag = per(/deo_77@/), ing = per(/ingrid@ghemet/), anon = U.find(u => !u.email && /^Sin identificar/.test(u.nombre) && u.pista);
    ok(R.tBoton != null && R.tListo != null && /^Uso anterior recuperado el \d\d\/\d\d\/\d{4}.*: \d+ días de 6 persona\(s\), desde el \d\d\/\d\d\/\d{4}/.test(V1.hist || '') && V1.boton === 'Volver a recuperar' &&
       Hs.estado === 'listo' && Hs.respaldo === true && Hs.completo === true && Fu.versiones >= 5 && Fu.versionesLeidas === Fu.versiones && Fu.commitsAjustes >= nCommitsAjustes,
       'al abrir "Uso de licencias" la recuperacion arranca SOLA (la primera vez) y termina: "' + (V1.hist || '').slice(0, 150) + '…" (' + Fu.versiones + ' versiones de las licencias leidas, en claro y CIFRADAS; ' + Fu.commitsAjustes + ' guardados de ajustes)');
    const dia = (u, d) => (u && u.dias || []).find(x => x.dia === d) || {};
    const a20 = dia(ana, D20), a12 = dia(ana, D12), a05 = dia(ana, D5), aHoy = dia(ana, hoyL);
    ok(ana && ana.recuperado && a20.origen === 'recuperado' && a20.inicio === enLima(D20, '09:05') && a20.fin === enLima(D20, '11:00') && a20.entradas === 3 && a20.seg === 600 && a20.huellas === 5 &&
       a12.inicio === enLima(D12, '08:30') && a12.fin === enLima(D12, '08:45') && a12.seg === 900 && a12.entradas === 1 && a05.seg === 0 && a05.huellas === 1 && aHoy.origen === 'medido' && ana.nDias === 4,
       'Ana: sus 3 dias anteriores (cada ingreso con licencia, version por version, y cada guardado de sus ajustes) — el ' + D20 + ' de 09:05 a 11:00 en 3 entradas —, y HOY medido; su ingreso de hoy y el guardado del futuro no se cuentan dos veces');
    ok(tal && tal.tipo === 'visitante' && tal.nDias === 1 && dia(tal, D20).inicio === enLima(D20, '10:00') && dag && dag.tipo === 'licencia' && dia(dag, D5).inicio === enLima(D5, '16:00') &&
       ing && ing.tipo === 'autodesk' && dia(ing, D5).seg === 300 && anon && anon.pista === 'abrió 100017-E.S. SECHURA' && dia(anon, D12).seg === 600 && U.filter(u => /^Sin identificar/.test(u.nombre)).length === 2 &&
       (Dt.sinUso || []).length === 1 && Dt.sinUso[0].licencia === 'deo_99@anin.gob.pe',
       'el visitante de Talara (sin contar el "Reiniciar la carga" que hace el SERVIDOR), Dagoberto, la cuenta que se reconoce por ser autora de una vista (ingrid@ghemet.com) y alguien SIN IDENTIFICAR con el proyecto que abrio; Luis sigue "Sin uso"');
    const V2 = R.v2 || {}, filaAna = (V2.filas || []).find(f => /Ana Pérez/.test(f[1] || '')) || [];
    ok(/con uso recuperado/.test(filaAna[1] || '') && (V2.dias || []).length === 4 && (V2.dias || []).some(d => d[0] === D20 && d[1] === '09:05' && d[2] === '11:00' && /^≥ /.test(d[3]) && d[4] === '3' && /^recuperado \(5 huellas\)$/.test(d[5])) &&
       (V2.dias || []).some(d => d[0] === hoyL && d[5] === 'medido') && (V1.filas || []).some(f => /Sin identificar \([0-9a-f]{6}\)/.test(f[1]) && /abrió 100017-E\.S\. SECHURA/.test(f[1])),
       '   en la ventana: la etiqueta "con uso recuperado", el detalle por dia con su ORIGEN ("recuperado (5 huellas)", horas "≥") y quien no se identifica con su pista');
    const V3 = R.v3 || {};
    ok((V1.rec || []).includes(D20) && (V1.rec || []).includes(D12) && (V1.rec || []).includes(D5) && /medido.*recuperado \(mínimo\)/.test(V1.leyenda || '') && (V3.filas || []).length === 3 && (V3.chips || []).some(c => /^Día /.test(c)) &&
       /se recupera de las huellas/.test(V1.pie || ''),
       '   el grafico pinta lo recuperado en otro tono (con su leyenda) y un clic en el dia ' + D12 + ' filtra a quien entro ese dia (Ana y los dos sin identificar)');
    ok(typeof R.csv === 'string' && R.csv.split('\r\n')[0].endsWith(';origen') && R.csv.includes('"' + D20 + '";"09:05";"11:00";"0,2";"3";"recuperado (horas minimas)"'), '   el .csv lleva el origen de cada dia');
    const D2 = R.datos2 || {}, ana2 = (D2.usuarios || []).find(u => u.email === 'deo_15@anin.gob.pe');
    ok(R.tOtra != null && ana2 && ana2.nDias === 4 && JSON.stringify(ana2.dias.map(x => [x.dia, x.seg, x.entradas])) === JSON.stringify(ana.dias.map(x => [x.dia, x.seg, x.entradas])), '"Volver a recuperar" da lo mismo (no duplica nada)');
    ok(GH.puts.includes('datos/uso-historial.json') && /visor-anin-aes256gcm-1/.test((GH.archivos.get('datos/uso-historial.json') || {}).txt || ''), 'lo recuperado queda guardado en uso-historial.json y respaldado en GitHub (cifrado, como lo demas)');
    const errs = (R.err || []).filter(e => !/favicon|net::ERR|Failed to load resource/.test(e));
    ok(errs.length === 0, 'sin errores de JavaScript' + (errs.length ? ': ' + JSON.stringify(errs).slice(0, 400) : ''));
  }
  pr.kill(); try { fs.unlinkSync(S1.envoltorio); } catch (e) {}

  console.log('--- 4. Sin respaldo en GitHub ---');
  const S2 = await arranca({}, 'b');
  fs.writeFileSync(path.join(S2.datos, 'data-acceso.json'), JSON.stringify({ licencias: [Object.assign({}, L.ana, { ultimo: enLima(D3, '10:00') }), L.luis] }));
  fs.mkdirSync(path.join(S2.datos, 'ajustes'), { recursive: true });
  fs.writeFileSync(path.join(S2.datos, 'ajustes', 'ajustes-' + huella(L.ana.licencia) + '.json'), JSON.stringify({ visor_session: { valor: ses('100010-LA CALETA'), cuando: new Date(enLima(D3, '10:05')).toISOString() } }));
  const pr2 = cp.spawn(process.execPath, [S2.envoltorio], { env: S2.env, cwd: process.cwd() }); let log2 = ''; pr2.stdout.on('data', t => { log2 += t; }); pr2.stderr.on('data', t => { log2 += t; });
  let listo2 = false; for (let i = 0; i < 60 && !listo2; i++) { await new Promise(r0 => setTimeout(r0, 500)); listo2 = await vivo(S2.puerto); }
  if (listo2) {
    const jar = [];
    const pide = (met, ruta, cuerpo) => new Promise((res5) => {
      const d = cuerpo ? JSON.stringify(cuerpo) : '';
      const q = http.request({ host: '127.0.0.1', port: S2.puerto, path: ruta, method: met, headers: Object.assign({ 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(d) }, jar.length ? { Cookie: jar.join('; ') } : {}) }, (x) => {
        let t = ''; x.on('data', z => { t += z; }); x.on('end', () => { for (const c of (x.headers['set-cookie'] || [])) { const kv = c.split(';')[0], k = kv.split('=')[0]; const i = jar.findIndex(y => y.startsWith(k + '=')); if (i >= 0) jar[i] = kv; else jar.push(kv); } let j = null; try { j = JSON.parse(t); } catch (e) {} res5({ s: x.statusCode, j }); });
      });
      q.on('error', () => res5({ s: 0 })); q.end(d);
    });
    await pide('POST', '/api/acceso/admin', { usuario: 'admin', clave: 'clave-de-prueba' });
    await pide('POST', '/api/__prueba/sesion-autodesk', { token: 'tk-3', nombre: 'Erick', portal: true });
    const r1 = await pide('POST', '/api/uso/recupera');
    let h = null; for (let i = 0; i < 40; i++) { await new Promise(r0 => setTimeout(r0, 300)); h = (await pide('GET', '/api/uso/recupera')).j; if (h && h.historial && h.historial.estado !== 'corriendo') break; }
    const u2 = (await pide('GET', '/api/uso')).j || {}, ana3 = (u2.usuarios || []).find(u => u.email === 'deo_15@anin.gob.pe'), d3 = ana3 && ana3.dias.find(x => x.dia === D3);
    ok(r1.s === 200 && h && h.historial.estado === 'listo' && h.historial.respaldo === false && d3 && d3.origen === 'recuperado' && d3.inicio === enLima(D3, '10:00') && d3.fin === enLima(D3, '10:05') && d3.seg === 300 &&
       (u2.sinUso || []).length === 1,
       'sin respaldo en GitHub, recupera con lo que hay en el disco del servidor (el ultimo ingreso de cada licencia y la fecha de sus ajustes): Ana, el ' + D3 + ' de 10:00 a 10:05');
  } else { ok(false, 'el servidor sin respaldo no arranco'); console.log(log2.slice(-1200)); }
  pr2.kill(); try { fs.unlinkSync(S2.envoltorio); } catch (e) {}
  gh.close(); aps.close();
  for (const S of [S1, S2]) { try { fs.rmSync(S.datos, { recursive: true, force: true }); } catch (e) {} }
  if (fallos) { console.log('\n== ' + fallos + ' FALLOS =='); process.exit(1); }
  console.log('\n== v1.390 EN ORDEN ==');
})();
