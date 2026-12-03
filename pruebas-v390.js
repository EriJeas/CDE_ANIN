/*
 * BATERIA v1.389 — LA CARGA QUE YA NO "DEJA DE RESPONDER" Y EL "USO DE LICENCIAS".
 *
 * Lo que pidio Erick: (1) al terminar "Leyendo propiedades... 6,257,750 de 6,257,750" Edge decia "La pagina no responde"
 * (luego de Esperar, el modelo cargaba): el cierre del indice corria seguido decenas de segundos; (2) por seguridad, un boton
 * "Uso de licencias" en la portada: si las licencias con acceso se usan, que dias entraron y cuantas horas.
 *   1. El codigo.
 *   2. Unidad: las piezas puras del uso (servidor y pagina) y el recorrido del arbol por tandas, que da LO MISMO que de una vez.
 *   3. El visor REAL en el navegador con un modelo de mentira de UN MILLON de nodos: los bloqueos del hilo principal (long
 *      tasks) antes y despues del cierre del indice; el indice igual; y "Uso de licencias": el boton (solo el administrador), la
 *      ventana (se mueve y agranda), quien entro, el latido, el grafico que filtra con clic, las licencias sin uso y el .csv.
 */
const fs = require('fs'), cp = require('child_process'), os = require('os'), path = require('path'), http = require('http'), vm = require('vm');
const { VISOR_FALSO, threeMin, b64 } = require('./pruebas-datos/autodesk-de-mentira');
let fallos = 0;
const ok = (c, m) => { if (c) console.log('  OK  ' + m); else { console.log('FALLO ' + m); fallos++; } };
const leer = (f) => fs.readFileSync(f, 'utf8');
const fn = (src, n) => {
  let i = src.indexOf('\nfunction ' + n + '(');
  if (i < 0) i = src.indexOf('\nasync function ' + n + '(');
  if (i < 0) throw new Error('no esta ' + n);
  let j = src.indexOf('{', i), prof = 0;
  for (; j < src.length; j++) { if (src[j] === '{') prof++; else if (src[j] === '}' && --prof === 0) break; }
  return src.slice(i + 1, j + 1) + '\n';
};
const cst = (src, inicio) => { const i = src.indexOf('\n' + inicio); if (i < 0) throw new Error('no esta ' + inicio); const j = src.indexOf('\n', i + 1); return src.slice(i + 1, j + 1); };

(async () => {
  console.log('--- 1. El codigo ---');
  const app = leer('public/js/app.js'), srv = leer('server.js'), ul = leer('public/js/uso-licencias.js'), html = leer('public/index.html'), vi = leer('public/js/modo-inmersivo.js');
  ok(app.includes('function* categoriasDesdeArbolTandas() {') && app.includes('const g = categoriasDesdeArbolTandas(); let r; do { r = g.next(); } while (!r.done); return r.value;') && app.includes('function refuerzaCategoriasDesdeArbol(arbol) {') &&
     app.includes("const { catMap, oriMap, famMap, tipMap, hojas, modelosRvt, anclados, fuera } = arbol || categoriasDesdeArbol();"),
     'el recorrido del arbol (categoria, familia y tipo) es un generador por tandas; la version de una vez sigue existiendo y da lo mismo');
  ok(app.includes('function terminaIndice() {') && app.includes("busy(true, 'Armando el indice (' + (i + 1) + ' de ' + pasos.length + '): ' + titulo + avance + '...');") && app.includes('if (terminando) return;') &&
     app.includes("['completando desde el arbol', () => { refuerzaCategoriasDesdeArbol(arbol); }],") && app.includes("['ambientes', () => { buildRooms(); }],") && app.includes('const fin = performance.now() + 40;'),
     'el cierre del indice corre por pasos, cada uno en su turno (el arbol por tandas de 40 ms), con el texto "Armando el indice (k de 8)"');
  ok(app.includes('const tandaModelo = () => {') && app.includes("busy(true, 'Midiendo el tamano del modelo... ' + Math.min(99, Math.floor(100 * hechos / Math.max(1, nodos))) + ' %');") && app.includes('function sigueMidiendo() {'),
     '   y el campo Modelo de cada elemento (antes de leer) tambien va por tandas');
  ok(srv.includes("const RUTA_USO = () => path.join(RAIZ_DATOS, 'uso-licencias.json');") && srv.includes('function usoAnotaEn(d, clave, persona, ahora, corte) {') && srv.includes("try { usoAnota(req, Date.now()); } catch (e) {}") &&
     srv.includes("app.post('/api/uso/latido', requireAuth,") && srv.includes("app.get('/api/uso', requireAuth, requireAdmin,") && srv.indexOf("try { usoAnota(req, Date.now()); }") > srv.indexOf('async function requireAuth(req, res, next) {'),
     'el servidor anota cada peticion con sesion (requireAuth), recibe el latido y da el resumen SOLO al administrador');
  ok(html.includes('<script src="js/uso-licencias.js?v=547"></script>') && leer('public/portal.html').includes('<script src="js/uso-licencias.js?v=547"></script>') && leer('public/modelos.html').includes('<script src="/js/uso-licencias.js?v=547"></script>') &&
     ul.includes("b.id = 'btnUsoLicencias'; b.className = 'sm'; b.textContent = 'Uso de licencias';") && ul.includes("const tras = document.getElementById('btnGpuEquipo')") && ul.includes('setInterval(late, LATIDO_MS);') && ul.includes('hazFlotante(el)'),
     'uso-licencias.js en el visor y en el portal (el latido); el boton "Uso de licencias" junto a "Tarjetas graficas" en la portada; la ventana flotante');
  ok(/js\/app\.js\?v=547/.test(html) && !/\?v=459/.test(html) && leer('public/js/interfaz-nueva.js').includes('interfaz-nueva.css?v=547'), 'token de cache 463');

  console.log('--- 2. Unidad ---');
  const P = require('./public/js/uso-licencias.js');
  const T0 = Date.UTC(2026, 9, 10, 18, 24, 0);   // 2026-10-10 13:24 en Lima
  ok(P.usoDia(T0) === '2026-10-10' && P.usoDia(Date.UTC(2026, 9, 11, 3, 30, 0)) === '2026-10-10' && P.usoDia(Date.UTC(2026, 9, 11, 5, 30, 0)) === '2026-10-11' && JSON.stringify(P.usoUltimosDias(T0, 3)) === '["2026-10-08","2026-10-09","2026-10-10"]',
     'el dia es el de LIMA (a las 22:30 de Lima sigue siendo el mismo dia aunque en UTC ya sea el siguiente); los ultimos n dias');
  const U = [{ nombre: 'Ana', email: 'deo_15@anin.gob.pe', tipo: 'licencia', horas7: 2, horas30: 5, dias: [{ dia: '2026-10-10', seg: 7200, inicio: T0 - 7200000, fin: T0, entradas: 1 }, { dia: '2026-10-01', seg: 10800, inicio: T0 - 9 * 86400000 - 10800000, fin: T0 - 9 * 86400000, entradas: 2 }] },
             { nombre: 'Vis', email: 'v@x.com', tipo: 'visitante', horas7: 0, horas30: 0.5, dias: [{ dia: '2026-09-20', seg: 1800, inicio: T0 - 20 * 86400000 - 1800000, fin: T0 - 20 * 86400000, entradas: 1 }] }];
  const H = P.usoHorasPorDia(U, T0, 30);
  ok(H.length === 30 && H[29].dia === '2026-10-10' && H[29].horas === 2 && H[29].personas === 1 && H[9].dia === '2026-09-20' && H[9].horas === 0.5 && H[20].dia === '2026-10-01' && H[20].horas === 3 && H[0].horas === 0,
     'las horas por dia de los ultimos 30 dias (todas las personas juntas), listas para el grafico');
  ok(P.usoFiltra(U, '', T0).length === 2 && P.usoFiltra(U, '7', T0).length === 1 && P.usoFiltra(U, '30', T0).length === 2 && P.usoFiltra(U, '30', T0 + 15 * 86400000).length === 1 && P.usoFiltra(U, 'visitante', T0)[0].nombre === 'Vis' && P.usoFiltra(U, 'dia:2026-09-20', T0)[0].nombre === 'Vis' && P.usoFiltra(U, 'dia:2026-10-10', T0).length === 1,
     'los filtros: todos, ultimos 7 y 30 dias, visitantes y "quien entro tal dia" (el clic en el grafico)');
  const csv = P.usoCsv({ usuarios: U, sinUso: [{ nombre: 'Luis', licencia: 'deo_99@anin.gob.pe', tipo: 'miembro' }] }).split('\r\n');
  ok(csv[0] === 'persona;correo o licencia;tipo;dia;desde;hasta;horas;entradas;origen' && csv[1] === '"Ana";"deo_15@anin.gob.pe";"licencia";"2026-10-10";"11:24";"13:24";"2,0";"1";"medido"' && csv.length === 5 && csv[4] === '"Luis";"deo_99@anin.gob.pe";"miembro (sin uso)";"";"";"";"0";"0";""',   // (v1.390: con la columna origen)
     'el .csv: un renglon por persona y dia (horas con coma decimal, para Excel en espanol) y las licencias sin uso al final');
  // el servidor (puro): anotar y resumir
  const ctxS = { Object, Math, String, JSON, Array, Date, Intl, Infinity, isFinite, Number };
  vm.createContext(ctxS);
  vm.runInContext(cst(srv, 'const claveEmplaza = ') + cst(srv, 'const tienePropia = ') + cst(srv, 'const USO_CORTE_MS = ') + cst(srv, 'let USO_FMT = ') + fn(srv, 'usoDia') + fn(srv, 'usoTipo') + fn(srv, 'usoAnotaEn') + fn(srv, 'usoResumen') +
    'this.F = { usoDia, usoTipo, usoAnotaEn, usoResumen };', ctxS);
  const F = ctxS.F, D = {}, per = { nombre: 'Ana', email: 'deo_15@anin.gob.pe', tipo: 'licencia' }, M = 60000;
  F.usoAnotaEn(D, per.email, per, T0); F.usoAnotaEn(D, per.email, per, T0 + 5 * M); F.usoAnotaEn(D, per.email, per, T0 + 12 * M);
  const d1 = D[per.email].dias['2026-10-10'];
  ok(F.usoDia(T0) === '2026-10-10' && d1.entradas === 1 && d1.seg === 720 && d1.inicio === T0 && d1.fin === T0 + 12 * M && D[per.email].primero === T0 && D[per.email].ultimo === T0 + 12 * M,
     'anotar: tres peticiones seguidas (0, 5 y 12 min) son UNA entrada de 12 minutos');
  F.usoAnotaEn(D, per.email, per, T0 + 40 * M); F.usoAnotaEn(D, per.email, per, T0 + 41 * M);
  F.usoAnotaEn(D, per.email, per, T0 + 24 * 60 * M); F.usoAnotaEn(D, 'v@x.com', { nombre: 'Vis', email: 'v@x.com', tipo: 'visitante' }, T0 + 60 * M);
  ok(d1.entradas === 2 && d1.seg === 780 && D[per.email].dias['2026-10-11'].entradas === 1 && D[per.email].dias['2026-10-11'].seg === 0 && Object.keys(D[per.email].dias).length === 2 && D['v@x.com'].tipo === 'visitante',
     '   mas de 15 minutos despues es OTRA entrada (y el hueco no cuenta); al dia siguiente, otro dia; cada persona con lo suyo');
  const RS = F.usoResumen(D, [{ licencia: 'deo_15@anin.gob.pe', nombre: 'Ana', estado: 'aceptada' }, { licencia: 'deo_99@anin.gob.pe', nombre: 'Luis', estado: 'pendiente', cuando: 5 }], T0 + 24 * 60 * M + 1);
  const ra = RS.usuarios.find(u => u.email === per.email);
  ok(RS.usuarios.length === 2 && RS.usuarios[0].email === per.email && ra.nDias === 2 && ra.entradas === 3 && ra.horas === 0.2 && ra.horas30 === 0.2 && ra.dias[0].dia === '2026-10-10' && RS.sinUso.length === 1 && RS.sinUso[0].licencia === 'deo_99@anin.gob.pe' && RS.licencias === 2,
     'el resumen para el administrador: por persona sus dias ordenados, entradas y horas (total, 7 y 30 dias); y las licencias registradas SIN uso');
  ok(F.usoTipo({ admin: true }) === 'administrador' && F.usoTipo({ visitante: true, sid: 'x' }) === 'visitante' && F.usoTipo({ sid: 'x', email: 'a@b.c' }) === 'autodesk' && F.usoTipo({ email: 'codigo:abc' }) === 'codigo' && F.usoTipo({ email: 'deo_1@anin.gob.pe' }) === 'licencia',
     '   el tipo de cada persona: administrador, visitante, cuenta de Autodesk, codigo de un uso o licencia');
  // el veredicto del diagnostico: "N veces mas" en vez de "+4508 %"
  { const ctxV = { Object, Math, String, JSON, Array, Number, isFinite, console: { log() {}, warn() {} } }; vm.createContext(ctxV);
    vm.runInContext(cst(vi, 'const VI_FPS = ') + fn(vi, 'viMs') + fn(vi, 'viDiagVeredicto') + 'this.V = viDiagVeredicto;', ctxV);
    const r = (id, t, fps) => ({ id, t, fps, p95: 1000 / fps, js: 0.3, n: 50 });
    const L = ctxV.V([r('bueno', 'Bueno', 1), r('regular', 'Regular', 60), r('bajo', 'Bajo', 60), r('ligero', 'Bueno sin los interiores de otros niveles', 59)], { clase: 'dedicada' }, 2712931);
    ok(L.some(t => t === 'Bajar la resolución y los efectos ayuda mucho (Regular: 60 veces más): el límite es la tarjeta gráfica, por los píxeles que dibuja.') && L.some(t => /niveles ayuda \(59 veces más\)/.test(t)),
       'el veredicto con los numeros de Erick (Bueno 1, Regular 60) dice "60 veces mas" en vez de "+4508 %"'); }

  console.log('--- 3. El visor REAL ---');
  const VFED = 'urn:adsk.wipprod:fs.file:vf.ITEMFED?version=7', IFED = 'urn:adsk.wipprod:dm.lineage:ITEMFED';
  const aps = http.createServer((req, res2) => {
    req.resume(); req.on('end', () => {
      const u = decodeURIComponent(req.url.split('?')[0]);
      const j = (x, c) => { res2.writeHead(c || 200, { 'Content-Type': 'application/json' }); res2.end(JSON.stringify(x)); };
      if (u === '/project/v1/hubs') return j({ data: [{ type: 'hubs', id: 'b.h1', attributes: { name: 'GHEMET' } }], links: {} });
      if (u === '/project/v1/hubs/b.h1/projects') return j({ data: [{ type: 'projects', id: 'b.p1', attributes: { name: '100017-E.S. SECHURA' } }], links: {} });
      j({ errors: [{ detail: 'no existe en el APS de mentira' }] }, 404);
    });
  });
  await new Promise(r0 => aps.listen(0, '127.0.0.1', r0));
  const datos = fs.mkdtempSync(path.join(os.tmpdir(), 'v390-')), puerto = 41200 + Math.floor(Math.random() * 90);
  const env = Object.assign({}, process.env, { PORT: String(puerto), DATOS_DIR: datos, HORA_CIERRE: '24', HORA_APERTURA: '0', ADMIN_USER: 'admin', ADMIN_PASS: 'clave-de-prueba', APS_API_BASE: 'http://127.0.0.1:' + aps.address().port, PRUEBA_SESION: '1' });
  delete env.GH_TOKEN; delete env.GH_REPO;
  const envoltorio = path.join(process.cwd(), '_srv-prueba-v390.js');
  fs.writeFileSync(envoltorio, leer('server.js').replace("const API_BASE = 'https://developer.api.autodesk.com';", "const API_BASE = process.env.APS_API_BASE || 'https://developer.api.autodesk.com';"));
  const pr = cp.spawn(process.execPath, [envoltorio], { env, cwd: process.cwd() }); let log = ''; pr.stdout.on('data', t => { log += t; }); pr.stderr.on('data', t => { log += t; });
  const vivo = () => new Promise((res3) => { const q = http.get({ host: '127.0.0.1', port: puerto, path: '/acceso', timeout: 5000 }, (x) => { x.resume(); res3(x.statusCode === 200); }); q.on('error', () => res3(false)); });
  let listo = false; for (let i = 0; i < 60 && !listo; i++) { await new Promise(r0 => setTimeout(r0, 500)); listo = await vivo(); }
  ok(listo, 'el servidor arranca'); if (!listo) console.log(log.slice(-1500));
  const tres = threeMin();
  if (!tres) { console.log('FALTA three.js r71 para la biblioteca de mentira (sin red a npm)'); fallos++; }
  let R = null;
  if (listo && tres) {
    const libRuta = path.join(datos, 'viewer3D.min.js'); fs.writeFileSync(libRuta, tres + '\n;\n' + VISOR_FALSO);
    const sesion = JSON.stringify({ project: '100017-E.S. SECHURA', docs: [{ id: IFED, name: '100017-CNSG001-131-ZZ-MD-BM-100001.nwd', urn: b64(VFED), project: '100017-E.S. SECHURA', proj: 'b.p1' }],
      nav: { hub: 'b.h1', project: 'b.p1', projectName: '100017-E.S. SECHURA' } });
    fs.writeFileSync(path.join(datos, 'conf.json'), JSON.stringify({ B: 'http://127.0.0.1:' + puerto, LIB: libRuta, SES: sesion, CAP: process.env.V390_CAPTURAS || '', N: +(process.env.V390_NODOS || 400000) }));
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
    pg.wait_for_timeout(100)
  return None
def foto(pg, nombre):
  if CAP:
    try: pg.screenshot(path=CAP+"/"+nombre)
    except Exception as x: R["err"].append("foto: "+str(x)[:120])
VENT=r"""() => { const w = document.getElementById('ulVentana'), T = (x) => (x && x.innerText || '').replace(/\s+/g, ' ').trim(); if (!w) return null; const r = w.getBoundingClientRect();
  return { vis: !w.classList.contains('hidden'), rect: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)], flotante: w.dataset.flotante || '', resize: getComputedStyle(w).resize, grande: w.classList.contains('ul-grande'),
    chips: [...w.querySelectorAll('.ul-chip')].map(T), filas: [...w.querySelectorAll('.ul-cuerpo > table > tbody > tr:not(.ul-dias)')].map(tr => [...tr.children].map(T)), dias: [...w.querySelectorAll('tr.ul-dias tbody tr')].map(tr => [...tr.children].map(T)),
    barras: w.querySelectorAll('rect.ul-barra').length, barrasOn: w.querySelectorAll('rect.ul-barra.on').length, svgAlto: Math.round((w.querySelector('svg') || { getBoundingClientRect: () => ({ height: 0 }) }).getBoundingClientRect().height), pie: T(w.querySelector('.ul-pie')), texto: T(w.querySelector('.ul-cuerpo')).slice(0, 3000) }; }"""
with sync_playwright() as p:
  b=p.chromium.launch(args=["--js-flags=--max-old-space-size=5000"]); ctx=b.new_context(viewport={"width":1280,"height":720})
  ctx.add_init_script("window.__visorFalsoOpciones = { grande: %d }; window.__largas = []; window.__fases = []; try { new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__largas.push([Math.round(e.startTime), Math.round(e.duration)]); }).observe({ entryTypes: ['longtask'] }); } catch (e) {} document.addEventListener('DOMContentLoaded', () => { const b0 = window.busy; if (typeof b0 === 'function') window.busy = function (on, t) { if (t) window.__fases.push([Math.round(performance.now()), t.slice(0, 100)]); return b0.apply(this, arguments); }; });" % C["N"])
  ctx.route("**/lmv/**", lambda rt: rt.fulfill(status=200, content_type=("text/css" if rt.request.url.endswith(".css") else "application/javascript"), body=("" if rt.request.url.endswith(".css") else LIB)))
  ctx.route("https://cdnjs.cloudflare.com/**", lambda rt: rt.fulfill(status=200, content_type="application/javascript", body="/* sin red */"))
  ctx.route("**/api/contenido/**", lambda rt: rt.fulfill(status=200, content_type="application/json", body='{"fichas":{}}'))
  ctx.request.post(B+"/api/acceso/admin", data={"usuario":"admin","clave":"clave-de-prueba"})
  ctx.request.post(B+"/api/__prueba/sesion-autodesk", data={"token":"tk-prueba","nombre":"Erick","portal":True})
  # otra persona: una cuenta de Autodesk sin ser administrador (y una licencia registrada que nunca entra)
  R["invita"]=ctx.request.post(B+"/api/acceso/invitar", data={"correo":"deo_99@anin.gob.pe","nombre":"Luis Sin Uso","clave":"Clave12345"}).status
  ctx.request.post(B+"/api/acceso/invitar", data={"correo":"deo_77@anin.gob.pe","nombre":"Dagoberto","clave":"Clave77777"})
  ctx2=b.new_context()
  R["entra2"]=ctx2.request.post(B+"/api/acceso/entrar", data={"codigo":"deo_77@anin.gob.pe","clave":"Clave77777"}).status
  ctx2.request.post(B+"/api/__prueba/sesion-autodesk", data={"token":"tk-2","nombre":"Dagoberto","portal":True})
  r2=ctx2.request.get(B+"/api/uso"); R["usoAjeno"]=r2.status
  r3=ctx2.request.post(B+"/api/uso/latido"); R["latidoAjeno"]=r3.status
  pg=ctx.new_page()
  pg.on("pageerror", lambda x: R["err"].append(str(x)[:300]))
  pg.on("console", lambda m: R["consola"].append(m.text[:200]) if m.type in ("error","warning") else None)
  try:
    pg.goto(B+"/acceso"); pg.evaluate("s => { localStorage.setItem('visor_session', s); }", C["SES"])
    t0=time.time()
    pg.goto(B+"/?entrar=1&interfaz=nueva")
    R["tIndice"]=espera(pg, "() => typeof props !== 'undefined' && props.byParam && props.byParam.get(CANON_PREFIX + 'Nivel') && !indiceEnMarcha && models.length > 0 && typeof allRooms !== 'undefined'", 600000)
    pg.wait_for_timeout(1500)
    R["nodos"]=pg.evaluate("() => models[0].getInstanceTree().d.nodos.size")
    R["total"]=pg.evaluate("() => props.total")
    R["fases"]=pg.evaluate("() => window.__fases.map(f => f[1]).filter((t, i, a) => a.indexOf(t) === i)")
    R["largas"]=pg.evaluate("() => { const f = window.__fases, ini = (f.find(x => /Leyendo propiedades/.test(x[1])) || [0])[0], fin = (f.slice().reverse().find(x => /Armando el indice/.test(x[1])) || [1e12])[0]; return { lectura: Math.max(0, ...window.__largas.filter(x => x[0] >= ini && x[0] <= fin + 5000).map(x => x[1])), total: Math.max(0, ...window.__largas.map(x => x[1])), n: window.__largas.length }; }")
    # el recorrido del arbol por tandas da LO MISMO que de una vez
    R["arbol"]=pg.evaluate(r"""() => { const a = categoriasDesdeArbol(); const g = categoriasDesdeArbolTandas(); let r, veces = 0; do { r = g.next(); veces++; } while (!r.done); const b = r.value;
      const firma = (m) => [...m].map(([k, v]) => k + ':' + v.length + ':' + (v[0] || '') + ':' + (v[v.length - 1] || '')).sort().join('|');
      return { veces, hojas: a.hojas, igual: a.hojas === b.hojas && firma(a.catMap) === firma(b.catMap) && firma(a.famMap) === firma(b.famMap) && firma(a.tipMap) === firma(b.tipMap) && firma(a.oriMap) === firma(b.oriMap) && a.anclados.size === b.anclados.size && a.fuera.size === b.fuera.size, cats: a.catMap.size, fams: a.famMap.size }; }""")
    # ---------------- Uso de licencias ----------------
    R["boton"]=pg.evaluate("() => { const b = document.getElementById('btnUsoLicencias'); return b ? { texto: b.textContent, tras: b.previousElementSibling && b.previousElementSibling.id, visible: !!b.offsetParent || getComputedStyle(b).display !== 'none' } : null; }")
    pg.evaluate("() => __vbimUso.late()"); pg.wait_for_timeout(600)
    pg.evaluate("() => __vbimUso.abre()")
    espera(pg, "() => __vbimUso.UL.datos && document.querySelector('#ulVentana table')", 10000); pg.wait_for_timeout(300)
    R["v0"]=pg.evaluate(VENT)
    R["datos"]=pg.evaluate("() => { const D = __vbimUso.UL.datos; return { n: D.usuarios.length, gente: D.usuarios.map(u => [u.nombre, u.email, u.tipo, u.nDias, u.entradas, u.horas]), sinUso: D.sinUso.map(l => [l.licencia, l.nombre, l.estado]), licencias: D.licencias }; }")
    foto(pg, "v1.389-uso-de-licencias.png")
    # mover y agrandar la ventana
    pg.evaluate("() => { const w = document.getElementById('ulVentana'); w.style.left = '40px'; w.style.top = '30px'; w.style.transform = 'none'; w.style.width = '900px'; w.style.height = '500px'; }"); pg.wait_for_timeout(100)
    R["movida"]=pg.evaluate(VENT)["rect"]
    # clic en el dia de hoy (la barra de mas a la derecha): filtra; otra vez: quita el filtro
    pg.evaluate("() => { const rs = document.querySelectorAll('#ulVentana rect.ul-barra'); rs[rs.length - 1].dispatchEvent(new MouseEvent('click', { bubbles: true })); }"); pg.wait_for_timeout(200)
    R["vDia"]=pg.evaluate(VENT)
    pg.evaluate("() => { const rs = document.querySelectorAll('#ulVentana rect.ul-barra'); rs[rs.length - 1].dispatchEvent(new MouseEvent('click', { bubbles: true })); }"); pg.wait_for_timeout(200)
    pg.click('#ulVentana [data-ul="grande"]'); pg.wait_for_timeout(200)
    R["vGrande"]=pg.evaluate(VENT)
    pg.click('#ulVentana [data-ul="grande"]'); pg.wait_for_timeout(100)
    # los dias de la primera persona
    pg.click('#ulVentana button.ul-ver'); pg.wait_for_timeout(200)
    R["vDias"]=pg.evaluate(VENT)
    pg.click('#ulVentana [data-ul-filtro="sinuso"]'); pg.wait_for_timeout(200)
    R["vSinUso"]=pg.evaluate(VENT)
    pg.click('#ulVentana [data-ul-filtro="visitante"]'); pg.wait_for_timeout(200)
    R["vVis"]=pg.evaluate(VENT)
    R["csv"]=pg.evaluate("() => __vbimUso.P.usoCsv(__vbimUso.UL.datos)")
    pg.click('#ulVentana [data-ul="x"]'); pg.wait_for_timeout(100)
    R["cerrada"]=pg.evaluate(VENT)["vis"]
    # el administrador no manda: otra persona no ve el boton
    pg2=ctx2.new_page(); pg2.goto(B+"/?entrar=0&interfaz=nueva"); pg2.wait_for_timeout(9500)
    R["botonAjeno"]=pg2.evaluate("() => !!document.getElementById('btnUsoLicencias')")
    pg2.close()
  except Exception as x:
    R["excepcion"]=str(x)[:600]
  b.close()
print(json.dumps(R, default=str))
`);
    const corre = (args, ms) => new Promise((res4) => { const h = cp.spawn('python3', args); let o = '', e2 = ''; h.stdout.on('data', t => { o += t; }); h.stderr.on('data', t => { e2 += t; }); const t = setTimeout(() => { h.kill(); }, ms); h.on('close', () => { clearTimeout(t); res4({ o, e: e2 }); }); });
    const sal = await corre([path.join(datos, 'v.py'), path.join(datos, 'conf.json')], 900000);
    try { R = JSON.parse(sal.o.trim().split('\n').pop()); } catch (e) { console.log(sal.o.slice(-1500) + sal.e.slice(-3000)); }
  }
  if (R) {
    if (process.env.V390_DEBUG) console.log(JSON.stringify(R, null, 1).slice(0, 20000));
    ok(R.tIndice != null && R.nodos > 900000 && R.total > 900000, 'el visor abre un modelo de mentira de ' + (R.nodos || 0).toLocaleString('es-PE') + ' nodos y arma su indice en ' + R.tIndice + ' s');
    if (R.excepcion) ok(false, 'la prueba en el navegador se corto: ' + R.excepcion.slice(0, 300));
    const Lg = R.largas || {};
    ok(Lg.lectura > 0 && Lg.lectura <= 1500 && (R.fases || []).some(t => /^Armando el indice \(4 de 8\): categoria, familia y tipo desde el arbol \d+ %/.test(t)) && (R.fases || []).some(t => /^Midiendo el tamano del modelo\.\.\. \d+ %/.test(t)),
       'desde "Leyendo propiedades" hasta el final del indice, NINGUN bloqueo del hilo principal pasa de 1,5 s (el mas largo: ' + Lg.lectura + ' ms; antes, en este mismo modelo, era de mas de 4 s seguidos y en el de Erick, de decenas de segundos): la pantalla de espera va diciendo "Armando el indice (k de 8)"');
    const Ar = R.arbol || {};
    ok(Ar.igual === true && Ar.veces > 50 && Ar.hojas > 500000, '   el recorrido del arbol por tandas (' + Ar.veces + ' tandas) da EXACTAMENTE lo mismo que de una vez: ' + Ar.cats + ' categorias, ' + Ar.fams + ' familias, ' + (Ar.hojas || 0).toLocaleString('es-PE') + ' hojas');
    console.log('   Uso de licencias');
    const Bo = R.boton || {}, V0 = R.v0 || {}, Da = R.datos || {};
    ok(Bo.texto === 'Uso de licencias' && Bo.tras === 'btnGpuEquipo' && R.botonAjeno === false, 'el boton "Uso de licencias" en la portada, junto a "Tarjetas graficas" (solo lo ve el administrador: otra persona no lo tiene)');
    ok(R.usoAjeno === 403 && R.latidoAjeno === 200 && R.invita === 200 && R.entra2 === 200, '   /api/uso solo para el administrador (403 a Dagoberto, que entro con su licencia deo_77); el latido lo manda cualquiera con sesion');
    const yo = (Da.gente || []).find(g => g[1] === 'admin'), otro = (Da.gente || []).find(g => g[0] === 'Dagoberto');
    ok(V0.vis && V0.flotante === '1' && (V0.chips || []).length >= 5 && V0.resize === 'both' && yo && yo[2] === 'administrador' && yo[3] === 1 && yo[4] >= 1 && otro && otro[1] === 'deo_77@anin.gob.pe' && otro[2] === 'licencia' && otro[4] === 1 && Da.sinUso.some(l => l[0] === 'deo_99@anin.gob.pe' && l[1] === 'Luis Sin Uso') &&
       (V0.chips || []).length === 5 && /^Todos \d+/.test(V0.chips[0]) && /^Sin uso 1/.test(V0.chips[4]) && V0.barras === 30 && (V0.filas || []).some(f => f[1].includes('Administrador') || f[1].includes('admin')),
       '   la ventana (flotante: se mueve y se agranda) con quien entro hoy: el administrador y Dagoberto (licencia deo_77, 1 entrada), los chips, el grafico de 30 dias y "Sin uso: 1" (Luis, registrado y sin entrar)');
    ok(Array.isArray(R.movida) && R.movida[0] === 40 && R.movida[1] === 30 && R.movida[2] === 900 && R.movida[3] === 500, '   se mueve y cambia de tamano (' + (R.movida || []).join(', ') + ')');
    const VD = R.vDia || {}, VG = R.vGrande || {}, VS = R.vDias || {}, SU = R.vSinUso || {}, VV = R.vVis || {};
    ok(VD.barrasOn === 1 && (VD.chips || []).some(c => /^Día \d\d\/\d\d ✕$/.test(c)) && (VD.filas || []).length === (V0.filas || []).length && VG.grande && VG.svgAlto > V0.svgAlto * 1.8 && !R.vGrande.chips.some(c => /^Día/.test(c)),
       '   el grafico es dinamico: clic en el dia de hoy filtra a quien entro ese dia (la barra se marca, el chip "Dia dd/mm ✕"); otro clic lo quita; "Agrandar" lo agranda (' + V0.svgAlto + ' -> ' + VG.svgAlto + ' px)');
    ok((VS.dias || []).length >= 1 && /^\d{4}-\d{2}-\d{2}$/.test((VS.dias[0] || [])[0]) && /^\d{2}:\d{2}$/.test((VS.dias[0] || [])[1]) && (SU.filas || []).some(f => f[0] === 'deo_99@anin.gob.pe' && f[2].startsWith('aceptada')) && (VV.filas || []).length === 0 && /Nadie en este grupo/.test(VV.texto || ''),
       '   desplegar una persona muestra sus dias (fecha, desde, hasta, horas, entradas); "Sin uso" lista la licencia de Luis (aceptada); "Visitantes": nadie');
    ok(typeof R.csv === 'string' && R.csv.startsWith('persona;correo o licencia;tipo;dia;desde;hasta;horas;entradas;origen\r\n') && R.csv.includes('"Dagoberto";"deo_77@anin.gob.pe";"licencia";"') && R.csv.includes('"Luis Sin Uso";"deo_99@anin.gob.pe";"miembro (sin uso)"') && R.cerrada === false,
       '   "Descargar .csv" tiene un renglon por persona y dia (y las licencias sin uso); la ventana se cierra');
    const errs = (R.err || []).filter(e => !/favicon|net::ERR|Failed to load resource/.test(e));
    ok(errs.length === 0, 'sin errores de JavaScript' + (errs.length ? ': ' + JSON.stringify(errs).slice(0, 400) : ''));
  }
  pr.kill(); aps.close();
  try { fs.unlinkSync(envoltorio); } catch (e) {}
  try { fs.rmSync(datos, { recursive: true, force: true }); } catch (e) {}
  if (fallos) { console.log('\n== ' + fallos + ' FALLOS =='); process.exit(1); }
  console.log('\n== v1.389 EN ORDEN ==');
})();
