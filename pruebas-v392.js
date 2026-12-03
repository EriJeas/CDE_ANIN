/*
 * BATERIA v1.391 — "USO DE LICENCIAS": ¿QUIEN ES CADA "SIN IDENTIFICAR"?
 *
 * Lo que pidio Erick: en el uso recuperado salen varios "Sin identificar" (con el proyecto que abrieron); como saber quien
 * entro. Su archivo de ajustes solo guarda la HUELLA (sha1) del correo con que entraron a Autodesk. Se reconocen:
 *   - solos, cuando vuelven a entrar (el visor anota su correo) o se les registra una licencia;
 *   - por los MIEMBROS (Autodesk Forma) de los proyectos que abrieron: la lista que ya usa el panel de incidencias trae el
 *     correo de cada miembro; el que da la misma huella es esa persona (exacto);
 *   - por una lista de correos que se pruebe, o un nombre puesto a mano (marcado como tal).
 *   1. El codigo.  2. Unidad: los proyectos de unos ajustes y la union con las identidades.
 *   3. El servidor REAL (sin respaldo) con ajustes de 5 personas que no se conocen, Autodesk de mentira (miembros de 3
 *      proyectos: uno los da, otro niega el permiso, otro no tiene a nadie que coincida) y el visor en el navegador.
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
const PA = 'b.11111111-1111-1111-1111-111111111111', PB = 'b.22222222-2222-2222-2222-222222222222', PC = 'b.33333333-3333-3333-3333-333333333333';

(async () => {
  console.log('--- 1. El codigo ---');
  const srv = leer('server.js'), ul = leer('public/js/uso-licencias.js'), html = leer('public/index.html');
  ok(srv.includes('function usoAplicaIdentidades(hist, ident, live, lics) {') && srv.includes("app.post('/api/uso/identifica', requireAuth, requireAdmin, async (req, res) => {") && srv.includes("app.post('/api/uso/nombra', requireAuth, requireAdmin,") &&
     srv.includes("try { g = await genteDelProyecto(id, String(id).replace(/^b\\./, ''), req.session.token, { nombres: false }); }") && srv.includes("const RUTA_USO_IDENT = () => path.join(RAIZ_DATOS, 'uso-identidades.json');"),
     'el servidor identifica con la MISMA lista de miembros que usa el panel de incidencias (genteDelProyecto), por correos o por un nombre puesto a mano, y lo guarda en uso-identidades.json');
  ok(srv.includes("app.get('/api/uso', requireAuth, requireAdmin, (req, res) => { res.json(usoRespuesta()); });") && srv.includes("como: 'volvió a entrar y el visor anotó su correo'") && srv.includes("como: 'tiene licencia registrada'"),
     '   y al leer el uso pone nombre SOLO a quien volvio a entrar (su correo ya esta anotado) o tiene licencia');
  ok(ul.includes("else if (H.estado === 'listo' && H.sinIdentificar > 0 && !UL.autoId) { UL.autoId = true; identifica({ proyectos: true }); }") && ul.includes('Buscarlos entre los miembros de sus proyectos') && ul.includes('Probar correos') && ul.includes('Ponerle nombre'),
     'la ventana los busca sola la primera vez; botones "Buscarlos entre los miembros de sus proyectos", "Probar correos" y "Ponerle nombre"');
  ok(/js\/uso-licencias\.js\?v=548/.test(html) && !/\?v=459/.test(html), 'token de cache 463');

  console.log('--- 2. Unidad ---');
  const ctx = { Object, Math, String, JSON, Array, Date, Intl, Infinity, isFinite, Number, Set, Map, crypto, fs: { readFileSync: () => { throw new Error('no'); } }, path, AJUSTES_DIR: '/no' };
  vm.createContext(ctx);
  vm.runInContext(cst(srv, 'const RX_PROY_ID = ') + fn(srv, 'usoProyectosDeAjustes') + fn(srv, 'usoHuellaCorreo') + fn(srv, 'usoAplicaIdentidades') + 'this.F = { usoProyectosDeAjustes, usoAplicaIdentidades };', ctx);
  const F = ctx.F;
  const A = { visor_session: { valor: JSON.stringify({ project: '100020-E.S. MANCORA', nav: { project: PA, projectName: '100020-E.S. MANCORA', hub: 'b.h1' } }), cuando: '2026-10-01T10:00:00Z' },
              ['visor.sesion.' + PA]: { valor: '{}', cuando: 'x' }, ['visor.conjuntos.' + PB.toUpperCase()]: { valor: '[]', cuando: 'x' }, 'vbim.img': { valor: '1', cuando: 'x' } };
  ok(JSON.stringify(F.usoProyectosDeAjustes(A)) === JSON.stringify([{ id: PA, nombre: '100020-E.S. MANCORA' }, { id: PB, nombre: '' }]) && JSON.stringify(F.usoProyectosDeAjustes({ visor_session: { borrado: true, cuando: 'x' } })) === '[]',
     'los PROYECTOS que toco cada uno salen de sus ajustes: el ultimo abierto (con su nombre) y los de su sesion, conjuntos e interferencias');
  const hist = { personas: [{ clave: 'ajustes:' + huella('c@e.com'), nombre: 'Sin identificar (x)', tipo: 'desconocido', dias: [] }, { clave: 'ajustes:' + huella('v@e.com'), nombre: 'Sin identificar (y)', dias: [] },
                            { clave: 'ajustes:' + huella('l@e.com'), dias: [] }, { clave: 'ajustes:' + huella('m@e.com'), dias: [] }, { clave: 'ajustes:' + huella('n@e.com'), dias: [] }, { clave: 'deo_1@anin.gob.pe', email: 'deo_1@anin.gob.pe', dias: [] }] };
  const ident = { [huella('c@e.com')]: { email: 'c@e.com', nombre: 'Carlos', fuente: 'proyecto', detalle: '100020-E.S. MANCORA' }, [huella('m@e.com')]: { nombre: 'Pedro (GHEMET)', fuente: 'manual' } };
  const H2 = F.usoAplicaIdentidades(hist, ident, { 'v@e.com': { email: 'V@e.com', nombre: 'Vuelve', tipo: 'autodesk' } }, [{ licencia: 'l@e.com', nombre: 'Luego', tipo: 'visitante' }]).personas;
  ok(H2[0].email === 'c@e.com' && H2[0].nombre === 'Carlos' && H2[0].identificado === 'miembro de 100020-E.S. MANCORA en Autodesk Forma' && !H2[0].huella &&
     H2[1].email === 'v@e.com' && H2[1].identificado === 'volvió a entrar y el visor anotó su correo' && H2[2].email === 'l@e.com' && H2[2].tipo === 'visitante' && H2[2].identificado === 'tiene licencia registrada' &&
     H2[3].nombre === 'Pedro (GHEMET)' && H2[3].huella === huella('m@e.com') && H2[3].identificado === 'nombre puesto por el administrador' && !H2[3].email &&
     H2[4].huella === huella('n@e.com') && !H2[4].identificado && H2[5].email === 'deo_1@anin.gob.pe' && hist.personas[0].clave.startsWith('ajustes:'),
     'la union: por los miembros de su proyecto, porque volvio a entrar, porque tiene licencia, o un nombre a mano (sin correo); el resto sigue sin identificar; no toca lo guardado');

  console.log('--- 3. El servidor REAL y el visor ---');
  const hoy = diaLima(Date.now()), dHace = (n) => diaLima(Date.now() - n * 86400000), D9 = dHace(9), D8 = dHace(8), D7 = dHace(7), D6 = dHace(6), D5 = dHace(5);
  const aps = http.createServer((req, res2) => { req.resume(); req.on('end', () => {
    const u = decodeURIComponent(req.url.split('?')[0]), j = (x, c) => { res2.writeHead(c || 200, { 'Content-Type': 'application/json' }); res2.end(JSON.stringify(x)); };
    if (u === '/project/v1/hubs') return j({ data: [{ type: 'hubs', id: 'b.h1', attributes: { name: 'GHEMET' } }], links: {} });
    if (u === '/project/v1/hubs/b.h1/projects') return j({ data: [{ type: 'projects', id: PA, attributes: { name: '100020-E.S. MANCORA' } }], links: {} });
    if (u === '/construction/admin/v1/projects/' + PA.slice(2) + '/users') return j({ results: [{ id: 'u1', autodeskId: 'A1', email: 'Contratista@Empresa.com', firstName: 'Carlos', lastName: 'Contratista', companyName: 'GHEMET' },
                                                                                               { id: 'u2', autodeskId: 'A2', email: 'alguien@ghemet.com', firstName: 'Alguien', lastName: 'Mas', companyName: 'GHEMET' }], pagination: { totalResults: 2 } });
    if (u === '/construction/admin/v1/projects/' + PB.slice(2) + '/users') return j({ errors: [{ detail: 'not authorized' }] }, 403);
    if (u === '/construction/admin/v1/projects/' + PC.slice(2) + '/users') return j({ results: [{ id: 'u3', autodeskId: 'A3', email: 'tercero@x.com', firstName: 'Tercero', lastName: '' }], pagination: { totalResults: 1 } });
    j({ errors: [{ detail: 'no existe en el APS de mentira' }] }, 404);
  }); });
  await new Promise(r0 => aps.listen(0, '127.0.0.1', r0));
  const datos = fs.mkdtempSync(path.join(os.tmpdir(), 'v392-')), puerto = 41400 + Math.floor(Math.random() * 90);
  const ses = (pj, id) => JSON.stringify({ project: pj, docs: [], nav: { hub: 'b.h1', project: id, projectName: pj } });
  const iso = (d, t) => new Date(enLima(d, t)).toISOString();
  fs.writeFileSync(path.join(datos, 'data-acceso.json'), JSON.stringify({ licencias: [{ licencia: 'deo_15@anin.gob.pe', nombre: 'Ana Pérez', estado: 'aceptada', cuando: enLima(D9, '08:00'), ultimo: enLima(D9, '09:00'), sal: 's1', hash: 'x' }] }));
  fs.mkdirSync(path.join(datos, 'ajustes'), { recursive: true });
  const aj = (email, obj) => fs.writeFileSync(path.join(datos, 'ajustes', 'ajustes-' + huella(email) + '.json'), JSON.stringify(obj));
  aj('contratista@empresa.com', { visor_session: { valor: ses('100020-E.S. MANCORA', PA), cuando: iso(D9, '10:00') }, ['visor.sesion.' + PA]: { valor: '{}', cuando: iso(D9, '10:12') } });
  aj('otro@empresa.com', { ['visor.conjuntos.' + PB]: { valor: '[]', cuando: iso(D8, '15:00') } });
  aj('zeta@x.com', { 'vbim.rueda': { valor: '1', cuando: iso(D7, '11:00') } });
  aj('quinto@x.com', { ['visor.interferencias.' + PC]: { valor: '[]', cuando: iso(D6, '16:00') } });
  aj('luego@x.com', { 'vbim.img': { valor: '1', cuando: iso(D5, '12:00') } });
  const env = Object.assign({}, process.env, { PORT: String(puerto), DATOS_DIR: datos, HORA_CIERRE: '24', HORA_APERTURA: '0', ADMIN_USER: 'admin', ADMIN_PASS: 'clave-de-prueba', APS_API_BASE: 'http://127.0.0.1:' + aps.address().port, PRUEBA_SESION: '1' });
  for (const k of ['GH_TOKEN', 'GH_REPO', 'GH_API', 'DATOS_CLAVE']) delete env[k];
  const envoltorio = path.join(process.cwd(), '_srv-prueba-v392.js');
  fs.writeFileSync(envoltorio, leer('server.js').replace("const API_BASE = 'https://developer.api.autodesk.com';", "const API_BASE = process.env.APS_API_BASE || 'https://developer.api.autodesk.com';"));
  const pr = cp.spawn(process.execPath, [envoltorio], { env, cwd: process.cwd() }); let log = ''; pr.stdout.on('data', t => { log += t; }); pr.stderr.on('data', t => { log += t; });
  const vivo = () => new Promise((res3) => { const q = http.get({ host: '127.0.0.1', port: puerto, path: '/acceso', timeout: 5000 }, (x) => { x.resume(); res3(x.statusCode === 200); }); q.on('error', () => res3(false)); });
  let listo = false; for (let i = 0; i < 60 && !listo; i++) { await new Promise(r0 => setTimeout(r0, 500)); listo = await vivo(); }
  ok(listo, 'el servidor arranca'); if (!listo) console.log(log.slice(-1500));
  const tres = threeMin();
  let R = null;
  if (listo && tres) {
    const libRuta = path.join(datos, 'viewer3D.min.js'); fs.writeFileSync(libRuta, tres + '\n;\n' + VISOR_FALSO);
    fs.writeFileSync(path.join(datos, 'conf.json'), JSON.stringify({ B: 'http://127.0.0.1:' + puerto, LIB: libRuta, CAP: process.env.V392_CAPTURAS || '' }));
    fs.writeFileSync(path.join(datos, 'v.py'), String.raw`from playwright.sync_api import sync_playwright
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
  return { ident: T(w.querySelector('.ul-ident')), botones: [...w.querySelectorAll('.ul-ident button')].map(T), filas: [...w.querySelectorAll('.ul-cuerpo > table > tbody > tr:not(.ul-dias)')].map(tr => T(tr.children[1])),
    nombrar: w.querySelectorAll('[data-ul-nombra]').length, sin: (__vbimUso.UL.datos.historial || {}).sinIdentificar }; }"""
fila=lambda V, rx: next((f for f in (V or {}).get("filas", []) if rx in f), "")
with sync_playwright() as p:
  b=p.chromium.launch(); ctx=b.new_context(viewport={"width":1280,"height":800})
  ctx.route("**/lmv/**", lambda rt: rt.fulfill(status=200, content_type=("text/css" if rt.request.url.endswith(".css") else "application/javascript"), body=("" if rt.request.url.endswith(".css") else LIB)))
  ctx.route("https://cdnjs.cloudflare.com/**", lambda rt: rt.fulfill(status=200, content_type="application/javascript", body="/* sin red */"))
  ctx.request.post(B+"/api/acceso/admin", data={"usuario":"admin","clave":"clave-de-prueba"})
  ctx.request.post(B+"/api/__prueba/sesion-autodesk", data={"token":"tk-prueba","nombre":"Erick","portal":True})
  ctx2=b.new_context()
  ctx2.request.post(B+"/api/__prueba/sesion-autodesk", data={"token":"tk-2","nombre":"Otra persona","portal":True})
  R["ajenoId"]=ctx2.request.post(B+"/api/uso/identifica", data={"proyectos":True}).status
  R["ajenoNombra"]=ctx2.request.post(B+"/api/uso/nombra", data={"huella":"0"*20,"nombre":"x"}).status
  pg=ctx.new_page()
  pg.on("pageerror", lambda x: R["err"].append(str(x)[:300]))
  try:
    pg.goto(B+"/?entrar=0&interfaz=nueva")
    espera(pg, "() => !!document.getElementById('btnUsoLicencias')", 30000)
    pg.click("#btnUsoLicencias")
    R["tSolo"]=espera(pg, "() => /Identifiqué 1/.test((document.querySelector('#ulVentana .ul-ident') || {}).innerText || '') && /Carlos Contratista/.test(document.querySelector('#ulVentana .ul-cuerpo').innerText)", 60000)
    pg.wait_for_timeout(300)
    R["v1"]=pg.evaluate(VENT)
    foto(pg, "v1.391-identificados.png")
    # Probar correos
    pg.click('#ulVentana [data-ul="correos"]'); pg.wait_for_timeout(150)
    pg.fill('#ulVentana .ul-correos textarea', "nadie@x.com, Quinto@X.com\notro.mas@y.com")
    pg.click('#ulVentana [data-ul="prueba-correos"]')
    R["tCorreos"]=espera(pg, "() => /quinto@x\\.com/.test(document.querySelector('#ulVentana .ul-cuerpo').innerText) && /Identifiqué 1: quinto@x\\.com, por su correo/.test((document.querySelector('#ulVentana .ul-ident') || {}).innerText || '')", 15000)
    R["v2"]=pg.evaluate(VENT)
    # Ponerle nombre (a zeta)
    pg.evaluate("h => document.querySelector('#ulVentana [data-ul-nombra=\"' + h + '\"]').click()", C.get("Z") or "")
    pg.wait_for_timeout(150)
    pg.fill('#ulVentana .ul-nombra input', 'Pedro (GHEMET)')
    pg.click('#ulVentana .ul-nombra button')
    R["tNombre"]=espera(pg, "() => /Pedro \\(GHEMET\\)/.test(document.querySelector('#ulVentana .ul-cuerpo').innerText)", 15000)
    R["v3"]=pg.evaluate(VENT)
    foto(pg, "v1.391-nombre-a-mano.png")
    # luego@x.com: le registran una licencia y entra -> se reconoce solo
    R["invita"]=ctx.request.post(B+"/api/acceso/invitar", data={"correo":"luego@x.com","nombre":"Lucía Luego","clave":"Clave12345"}).status
    ctx3=b.new_context()
    R["entra"]=ctx3.request.post(B+"/api/acceso/entrar", data={"codigo":"luego@x.com","clave":"Clave12345"}).status
    ctx3.request.post(B+"/api/__prueba/sesion-autodesk", data={"token":"tk-3","nombre":"Lucía Luego","portal":True})
    R["miembroId"]=ctx3.request.post(B+"/api/uso/identifica", data={"proyectos":True}).status
    R["miembroNombra"]=ctx3.request.post(B+"/api/uso/nombra", data={"huella":"0"*20,"nombre":"x"}).status
    pg.click('#ulVentana [data-ul="actualiza"]')
    R["tSola"]=espera(pg, "() => /Lucía Luego/.test(document.querySelector('#ulVentana .ul-cuerpo').innerText)", 15000)
    pg.wait_for_timeout(300)
    R["v4"]=pg.evaluate(VENT)
    R["luego"]=pg.evaluate("() => (__vbimUso.UL.datos.usuarios || []).find(u => u.email === 'luego@x.com') || null")
    # quitar el nombre puesto a mano
    pg.evaluate("h => document.querySelector('#ulVentana [data-ul-quita=\"' + h + '\"]').click()", C.get("Z") or "")
    R["tQuita"]=espera(pg, "() => !/Pedro \\(GHEMET\\)/.test(document.querySelector('#ulVentana .ul-cuerpo').innerText)", 15000)
    R["v5"]=pg.evaluate(VENT)
    R["csv"]=pg.evaluate("() => __vbimUso.P.usoCsv(__vbimUso.UL.datos)")
  except Exception as x:
    R["excepcion"]=str(x)[:800]
  b.close()
print(json.dumps(R, default=str))
`);
    const conf = JSON.parse(leer(path.join(datos, 'conf.json'))); conf.Z = huella('zeta@x.com'); fs.writeFileSync(path.join(datos, 'conf.json'), JSON.stringify(conf));
    const corre = (args, ms) => new Promise((res4) => { const h = cp.spawn('python3', args); let o = '', e2 = ''; h.stdout.on('data', t => { o += t; }); h.stderr.on('data', t => { e2 += t; }); const t = setTimeout(() => { h.kill(); }, ms); h.on('close', () => { clearTimeout(t); res4({ o, e: e2 }); }); });
    const sal = await corre([path.join(datos, 'v.py'), path.join(datos, 'conf.json')], 600000);
    try { R = JSON.parse(sal.o.trim().split('\n').pop()); } catch (e) { console.log(sal.o.slice(-1500) + sal.e.slice(-3000)); }
  }
  if (R) {
    if (process.env.V392_DEBUG) console.log(JSON.stringify(R, null, 1).slice(0, 20000));
    if (R.excepcion) ok(false, 'la prueba en el navegador se corto: ' + R.excepcion.slice(0, 400));
    ok([401, 403].includes(R.ajenoId) && [401, 403].includes(R.ajenoNombra) && R.miembroId === 403 && R.miembroNombra === 403, 'identificar y poner nombres: solo el administrador (403 a un miembro con su licencia; sin acceso, ni eso)');
    const V1 = R.v1 || {}, fC = (V1.filas || []).find(f => /Carlos Contratista/.test(f)) || '';
    ok(R.tSolo != null && /contratista@empresa\.com/.test(fC) && /identificado: miembro de 100020-E\.S\. MANCORA en Autodesk Forma/.test(fC) && V1.sin === 4 &&
       /^4 sin identificar\. Se reconocen solos cuando vuelven a entrar/.test(V1.ident) && /Identifiqué 1: Carlos Contratista \(contratista@empresa\.com\), miembro de 100020-E\.S\. MANCORA\./.test(V1.ident) &&
       /No pude ver los miembros de: un proyecto sin nombre guardado \(b\.22222222…\)/.test(V1.ident) && JSON.stringify(V1.botones) === JSON.stringify(['Buscarlos entre los miembros de sus proyectos', 'Probar correos']),
       'al abrir la ventana, SOLO: el que abrio 100020-E.S. MANCORA es Carlos Contratista (contratista@empresa.com), miembro de ese proyecto en Autodesk Forma; dice de que proyecto no pudo ver los miembros; quedan 4');
    const V2 = R.v2 || {}, fQ = (V2.filas || []).find(f => /quinto@x\.com/.test(f)) || '';
    ok(R.tCorreos != null && /identificado: por el correo que escribiste/.test(fQ) && V2.sin === 3, '"Probar correos" (con mayusculas, comas y saltos de linea): quinto@x.com, por su correo; quedan 3');
    const V3 = R.v3 || {}, fP = (V3.filas || []).find(f => /Pedro \(GHEMET\)/.test(f)) || '';
    ok(R.tNombre != null && /identificado: nombre puesto por el administrador · quitar/.test(fP) && V3.sin === 2, '"Ponerle nombre": "Pedro (GHEMET)", marcado como puesto por el administrador; quedan 2');
    const V4 = R.v4 || {}, Lg = R.luego || {}, fL = (V4.filas || []).find(f => /Lucía Luego/.test(f)) || '';
    ok(R.invita === 200 && R.entra === 200 && R.tSola != null && /identificado: tiene licencia registrada/.test(fL) && Lg.tipo === 'licencia' && (Lg.dias || []).some(d => d.dia === D5 && d.origen === 'recuperado') && V4.sin === 1,
       'luego@x.com se reconoce SOLO al registrarle una licencia y entrar: "Lucía Luego", con su dia anterior recuperado; queda 1 (el del proyecto sin permiso)');
    const V5 = R.v5 || {};
    ok(R.tQuita != null && V5.sin === 2 && (V5.filas || []).some(f => /^Sin identificar \([0-9a-f]{6}\)/.test(f)) && V5.nombrar === 2, '"quitar" deshace el nombre puesto a mano (vuelve a "Sin identificar", con su "Ponerle nombre")');
    ok(typeof R.csv === 'string' && R.csv.includes('"Carlos Contratista";"contratista@empresa.com";"autodesk";') && R.csv.includes('";"quinto@x.com";"autodesk";'), 'el .csv ya trae a los identificados con su correo');
    const I = JSON.parse(fs.existsSync(path.join(datos, 'uso-identidades.json')) ? leer(path.join(datos, 'uso-identidades.json')) : '{}');
    ok(I[huella('contratista@empresa.com')] && I[huella('contratista@empresa.com')].fuente === 'proyecto' && I[huella('quinto@x.com')] && I[huella('quinto@x.com')].fuente === 'correo' && !I[huella('zeta@x.com')] && !Object.values(I).some(x => /nadie@|otro\.mas@|alguien@/.test(x.email || '')),
       'queda guardado en uso-identidades.json SOLO lo que coincidio (ni los correos probados que no eran, ni los demas miembros del proyecto)');
    const errs = (R.err || []).filter(e => !/favicon|net::ERR|Failed to load resource/.test(e));
    ok(errs.length === 0, 'sin errores de JavaScript' + (errs.length ? ': ' + JSON.stringify(errs).slice(0, 400) : ''));
  }
  pr.kill(); aps.close();
  try { fs.unlinkSync(envoltorio); } catch (e) {}
  try { fs.rmSync(datos, { recursive: true, force: true }); } catch (e) {}
  if (fallos) { console.log('\n== ' + fallos + ' FALLOS =='); process.exit(1); }
  console.log('\n== v1.391 EN ORDEN ==');
})();
