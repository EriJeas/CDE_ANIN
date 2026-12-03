/*
 * BATERIA v1.419 — EL REPORTE SE ARMA EN EL NAVEGADOR; EL PORTAFOLIO SE TRAE PROYECTO POR PROYECTO (URGENTE).
 *
 * Erick (26/10/2026): la v1.418 unia en el servidor los analisis de todos los proyectos y Render reinicio la instancia por memoria
 * (502 en todo el portal); "que cargue solo lo que se ha corrido y que se vaya actualizando conforme se va extrayendo datos del
 * resto de proyectos". Se prueba:
 *   - el servidor: /forma-guardada manda la PLANTILLA (una fila de relleno, sin datos); /forma-datos manda el archivo tal cual en
 *     flujo (bytes identicos); el portafolio es la lista (sin leer archivos) + la plantilla; ?completo=1 conserva el contrato viejo;
 *     con un analisis GRANDE (80.000 documentos, 35.000 incidencias) servir plantilla y datos no sube la memoria del servidor;
 *     "Actualizar analisis" ya no arma el html (job.html) y el censo grande no se queda en la cache;
 *   - en el navegador: el proyecto se arma con plantilla + datos (sin la fila de relleno; "Abrir en otra pestana" lleva los datos
 *     dentro); el portafolio se arma con lo que ya llego, proyecto por proyecto, y los datos no se vuelven a bajar al volver;
 *     al terminar "Actualizar analisis" (el trabajo ya sin html) el tablero se rearma con lo guardado.
 */
const fs = require('fs'), vm = require('vm'), path = require('path'), os = require('os'), cp = require('child_process'), http = require('http');
let fallos = 0;
const ok = (c, m) => { if (c) console.log('  OK  ' + m); else { console.log('FALLO ' + m); fallos++; } };
const srv = fs.readFileSync('server.js', 'utf8'), po = fs.readFileSync('public/js/portal.js', 'utf8'), html = fs.readFileSync('public/portal.html', 'utf8'), idx = fs.readFileSync('public/index.html', 'utf8');
const { declaracion } = require('./reporte-forma');
const SALIDA = fs.existsSync('/mnt/user-data/outputs') ? '/mnt/user-data/outputs' : os.tmpdir();

console.log('--- 0. Donde esta cada cosa ---');
ok(srv.includes('function fgPlantilla(pid, op) {') && srv.includes('function formaDatosApi(req, res) {') && srv.includes("app.get('/api/portal/:pid/forma-datos', requirePortal, formaDatosApi);") && srv.includes("app.get('/api/enlace/forma-datos/:pid', requireEnlace, formaDatosApi);") &&
   srv.includes("if (String((req.query || {}).completo || '') !== '1') {") && srv.includes("res.set('Cache-Control', 'no-store').json({ estado: 'listo', plantilla: true, html: fgPlantilla(PORT_PID, { sinPlan: true }), puedeActualizar: false, portafolio: { proyectos, firma } });") &&
   !srv.includes('function fgPortafolioUne(') && !srv.includes('PORT_CACHE'),
   'el servidor: la plantilla (fgPlantilla), el archivo en flujo (/forma-datos, tambien por enlace), el portafolio como lista + plantilla; la union en el servidor de la v1.418 ya no existe');
ok(srv.includes("// v1.419: ya no se arma aqui el HTML con los datos") && !srv.includes("if (!job.automatico) job.html = require('./reporte-forma')") && srv.includes("if (!job.automatico && (r.filas || []).length <= 20000) censoCache.set(LLAVE_D,"),
   '   "Actualizar analisis" ya no arma el html con los datos; un censo de mas de 20.000 archivos no se queda en la cache');
ok(po.includes('function poFormaDatosDe(g) {') && po.includes('function poFormaHtmlCompleto() {') && po.includes('async function poPortCargaDatos(pinta) {') && po.includes('function poPortUne() {') && po.includes('function poPortMonta() {') && po.includes('async function poPortRefresca() {') &&
   po.includes("window.__repInyectaDF = (stub) => Object.assign(stub, { filas: D.DF.filas, proys: D.DF.proys, revs: D.DF.revs, conEstado: !!D.DF.conEstado });") && po.includes("if (!j.html) { PO_FORMA.recien = true; PO_FORMA.estado = ''; PO_FORMA.ultimoTrabajo = j; poFormaGuardada(p); return; }") &&
   po.includes(".replace(/^\\/api\\/portal\\/([^/?]+)\\/forma-datos/, '/api/enlace/forma-datos/$1')"),
   'el portal: plantilla + datos (poFormaMonta inyecta), el html completo para "Abrir en otra pestana", el portafolio proyecto por proyecto (poPortCargaDatos / poPortUne / poPortMonta), el refresco solo de lo nuevo');
ok(/<script src="js\/portal\.js\?v=548"><\/script>/.test(html) && /\?v=548/.test(idx) && !/\?v=48[56]/.test(idx + html), 'token de cache 487');
ok(html.includes('main { display:grid; grid-template-columns: minmax(300px, 420px) minmax(0, 1fr);') && html.includes('main.izq-oculta { grid-template-columns: minmax(0, 1fr);') && html.includes('#pTabGraf .caja, #pPortRep > div, .pPersonas > div, #pRep #pCajetines .pCajRejilla > div { overflow-x:auto; }') && html.includes('align-items:start;') && po.includes('minmax(min(460px,100%),1fr)'),
   'v1.420: la columna del tablero nunca se ensancha mas que la ventana (minmax(0,1fr)); lo ancho se desplaza dentro de su caja; cada caja con su alto');

(async () => {
  console.log('--- 1. El servidor real: plantilla, datos en flujo, memoria con un analisis grande ---');
  const datos = fs.mkdtempSync(path.join(os.tmpdir(), 'v419b-')), puerto = 42900 + Math.floor(Math.random() * 90);
  fs.mkdirSync(path.join(datos, 'portal-forma'), { recursive: true }); fs.mkdirSync(path.join(datos, 'informes'), { recursive: true });
  const proys = [{ id: 'b.p1', nombre: '100017-E.S. SECHURA', hub: 'b.h', hubNombre: 'GHEMET' }, { id: 'b.p2', nombre: '100021-IREN SUR', hub: 'b.h2', hubNombre: 'ANIN' }];
  // (v1.423: un valor que ninguna regla reconoce ya no es columna de la matriz: las 45 disciplinas largas van como especialidades en las reglas guardadas)
  { const R = JSON.parse(JSON.stringify(require('./public/js/relacion-incidencias.js').RI_REGLAS_BASE));
    for (let k = 0; k < 45; k++) R.especialidades.push({ esp: 'Disciplina muy larga numero ' + k, cod: [], pal: ['disciplina muy larga numero ' + k + ' fin'] });
    fs.writeFileSync(path.join(datos, 'relacion-reglas.json'), JSON.stringify({ reglas: R, quien: 'Erick', cuando: '2026-10-27T10:00:00Z' })); }
  fs.writeFileSync(path.join(datos, 'portal-proyectos.json'), JSON.stringify({ proyectos: proys.map(p => ({ id: p.id, nombre: p.nombre, hub: p.hub, nube: p.hubNombre })) }));
  const fila = (n, ruta, est, flujoId, k) => ({ nombre: 'DOC-' + n + '.pdf', ruta, nivel1: ruta.split('/')[0], nivel2: ruta.split('/')[1] || '', nivel3: '', desc: '', estado: est, flujo: flujoId ? 'WF_BIM' : '', flujoId: flujoId ? '#' + flujoId : '', fPrim: '2026-0' + (1 + n % 8) + '-1' + (n % 9) + 'T10:00:00Z', fUlt: '2026-09-0' + (1 + n % 8) + 'T10:00:00Z', quien: n % 2 ? 'Ana' : 'Beto', quienUlt: 'Ana', version: 1, peso: 100, p: 0, k, tipUrn: '' });
  const arma = (pi, N) => {
    const filas = [], incid = [], flujos = [], revs = [];
    for (let n = 0; n < N; n++) {
      const k = 'K' + pi + '_' + n, nom = 'DOC-' + (n + pi * 100000) + '.pdf';
      filas.push(fila(n + pi * 100000, (n % 3 ? '01 ESTUDIO' : '02 PLANOS') + '/SUB' + (n % 4), ['Aprobado', 'Rechazado', 'En revision', ''][n % 4], n % 2 ? n : 0, k));
      if (n % 2 === 0 || N < 1000) incid.push({ p: 0, e: ['Abierto', 'Cerrado', 'Borrador', 'Cerrado'][n % 4], v: n % 5 ? 'En plazo' : 'Vencida', c: 'x', t: 'Revisores - ANIN', o: n % 3 ? 'Ana' : 'Beto', a: 'GHEMET', f: '2026-0' + (1 + n % 8) + '-1' + (n % 9), n: n + pi * 100000, ti: 'Inc ' + n, d: (n === 7 ? 'X'.repeat(3000) : 'desc ' + (n % 5)), cr: '', im: n % 2 ? 'Nivel Alto' : 'Nivel Medio', ri: 'RIBA 0' + (2 + n % 3), di: pi ? (n % 2 ? 'Arquitectura' : 'Estructuras') : 'Disciplina muy larga numero ' + (n % 45) + ' fin', fv: '', fc: n % 4 === 1 || n % 4 === 3 ? '2026-09-01' : '', fu: '2026-09-02', du: '', doc: nom });
      if (n % 2 && n < 400) { flujos.push({ p: 0, e: n % 4 === 1 ? 'Cerrado' : 'Abierto', w: 'WF_BIM', f: '2026-05-01', v: 'En plazo', n: 'Flujo ' + n, s: n }); revs.push({ p: 0, s: n, estado: 'Cerrado', e: 'Cerrado', n: 'Flujo ' + n, w: 'WF_BIM' }); }
    }
    return { DF: { filas, proys: [proys[pi]], revs, conEstado: true }, incid, flujos, hoy: '2026-10-26', fecha: '2026-10-2' + (5 + pi) + 'T15:00:00Z', quien: 'Erick', hub: proys[pi].hub, archivos: filas.length, incidencias: incid.length, chinchetas: 1, estadosForma: 1, completitud: { completo: true } };
  };
  fs.writeFileSync(path.join(datos, 'portal-forma', 'b.p1.json'), JSON.stringify(arma(0, 40)));
  fs.writeFileSync(path.join(datos, 'portal-forma', 'b.p2.json'), JSON.stringify(arma(1, 80000)));   // "IREN Sur": 80.000 documentos, 40.000 incidencias
  const tamGrande = fs.statSync(path.join(datos, 'portal-forma', 'b.p2.json')).size;
  const env = Object.assign({}, process.env, { PORT: String(puerto), DATOS_DIR: datos, HORA_CIERRE: '24', HORA_APERTURA: '0', ADMIN_USER: 'admin', ADMIN_PASS: 'clave-de-prueba', APS_API_BASE: 'http://127.0.0.1:1', PRUEBA_SESION: '1' });
  delete env.GH_TOKEN; delete env.GH_REPO; delete env.VISOR_ACCESO;
  const envoltorio = path.join(process.cwd(), '_srv-prueba-v419.js');
  fs.writeFileSync(envoltorio, srv.replace("const API_BASE = 'https://developer.api.autodesk.com';", "const API_BASE = process.env.APS_API_BASE || 'https://developer.api.autodesk.com';"));
  const pr = cp.spawn(process.execPath, ['--max-old-space-size=400', envoltorio], { env, cwd: process.cwd() }); let log = ''; pr.stdout.on('data', t => { log += t; }); pr.stderr.on('data', t => { log += t; });
  const pide = (r, metodo, cuerpo, cookie, crudo) => new Promise((resv) => { const q = http.request({ host: '127.0.0.1', port: puerto, path: r, method: metodo || 'GET', timeout: 60000, headers: Object.assign({ 'Content-Type': 'application/json' }, cookie ? { Cookie: cookie } : {}) },
    (x) => { const partes = []; x.on('data', t => { partes.push(t); }); x.on('end', () => { const b = Buffer.concat(partes); let j = null; if (!crudo) { try { j = JSON.parse(b.toString('utf8')); } catch (e) {} } resv({ status: x.statusCode, j, cuerpo: crudo ? b : null, bytes: b.length, cookie: (x.headers['set-cookie'] || []).map(c => c.split(';')[0]).join('; '), enc: x.headers['content-encoding'] || '' }); }); });
    q.on('error', () => resv({ status: 0 })); q.on('timeout', () => { q.destroy(); resv({ status: 0 }); }); q.end(cuerpo ? JSON.stringify(cuerpo) : undefined); });
  let listo = false; for (let i = 0; i < 80 && !listo; i++) { await new Promise(r => setTimeout(r, 500)); listo = (await pide('/acceso')).status === 200; }
  ok(listo, 'el servidor arranca (con --max-old-space-size=400, como para forzar lo de Render)');
  let ck = (await pide('/api/acceso/admin', 'POST', { usuario: 'admin', clave: 'clave-de-prueba' })).cookie;
  const s = await pide('/api/__prueba/sesion-autodesk', 'POST', { token: 'tk-a', nombre: 'Erick', portal: true }, ck); if (s.cookie) ck = s.cookie;
  const mem = async () => { const m = await pide('/api/diag/memoria', 'GET', null, ck); return m.j && m.j.ahora ? m.j.ahora.total : -1; };
  const m0 = await mem();
  const t1 = await pide('/api/portal/b.p2/forma-guardada', 'GET', null, ck);
  ok(t1.status === 200 && t1.j && t1.j.estado === 'listo' && t1.j.plantilla === true && /__relleno__/.test(t1.j.html) && !/DOC-100001\.pdf/.test(t1.j.html) && t1.j.puedeActualizar === true && t1.j.html.length < 600000,
     '/forma-guardada de IREN Sur: la PLANTILLA (sin datos, ' + Math.round((t1.j && t1.j.html || '').length / 1024) + ' KB), con "Actualizar analisis" para el administrador');
  const d1 = await pide('/api/portal/b.p2/forma-datos', 'GET', null, ck, true);
  const igual = d1.status === 200 && d1.cuerpo && d1.cuerpo.equals(fs.readFileSync(path.join(datos, 'portal-forma', 'b.p2.json')));
  ok(igual, '/forma-datos: el archivo del analisis tal cual, byte a byte (' + Math.round(tamGrande / 1048576) + ' MB)');
  const m1 = await mem();
  const d2 = await pide('/api/portal/b.p2/forma-datos', 'GET', null, ck, true); const d3 = await pide('/api/portal/b.p2/forma-guardada', 'GET', null, ck);
  const m2 = await mem();
  ok(m0 > 0 && m2 - m0 < 120, '   memoria del servidor: ' + m0 + ' MB antes, ' + m1 + ' MB tras plantilla + datos, ' + m2 + ' MB tras repetirlo (sube menos de 120 MB con el archivo de ' + Math.round(tamGrande / 1048576) + ' MB; antes el servidor lo leia entero y armaba el html con todo)');
  const c1 = await pide('/api/portal/b.p1/forma-guardada?completo=1', 'GET', null, ck);
  ok(c1.status === 200 && c1.j && c1.j.estado === 'listo' && !c1.j.plantilla && /DOC-0\.pdf/.test(c1.j.html) && c1.j.archivos === 40 && c1.j.quien === 'Erick', '   ?completo=1: el contrato anterior (html con los datos dentro) sigue a pedido (40 archivos)');
  const pf = await pide('/api/portal/__portafolio/forma-guardada', 'GET', null, ck);
  ok(pf.status === 200 && pf.j && pf.j.estado === 'listo' && pf.j.plantilla === true && pf.j.portafolio.proyectos.length === 2 && pf.j.portafolio.proyectos[1].id === 'b.p2' && pf.j.portafolio.proyectos[1].tam === tamGrande && /__relleno__/.test(pf.j.html),
     '/__portafolio/forma-guardada: la lista de analisis (2, con tamano y firma, sin leerlos) y la plantilla');
  const m3 = await mem();
  ok(m3 - m0 < 120, '   y la memoria sigue igual (' + m3 + ' MB): el servidor ya no une los proyectos');
  const sinSes = await pide('/api/portal/b.p2/forma-datos', 'GET', null, null);
  ok(sinSes.status === 401 || sinSes.status === 403, '   /forma-datos sin sesion: ' + sinSes.status);
  const no = await pide('/api/portal/b.p9/forma-datos', 'GET', null, ck);
  ok(no.status === 404, '   /forma-datos de un proyecto sin analisis: 404');

  console.log('--- 2. El portal en un navegador ---');
  fs.writeFileSync(path.join(datos, 'conf.json'), JSON.stringify({ B: 'http://127.0.0.1:' + puerto, SAL: SALIDA }));
  fs.writeFileSync(path.join(datos, 'v.py'), String.raw`from playwright.sync_api import sync_playwright
import json,sys
C=json.load(open(sys.argv[1])); B=C["B"]; SAL=C["SAL"]
R={"err":[]}
Q="""(()=>({kpis:[...document.querySelectorAll('#pTabCont .kpi')].map(k=>k.innerText.replace(/\s+/g,' ')), cards:[...document.querySelectorAll('.pCard .d')].map(c=>c.textContent.slice(0,60)), port:document.querySelectorAll('#pPortRep > div').length, cajas:document.querySelectorAll('#pTabGraf .caja').length, f:[PO_FORMA.pid,PO_FORMA.estado], carga:PO.portCarga, rel:((document.getElementById('pRep')||{}).innerText||'').includes('__relleno__'), chip:(document.getElementById('pPortCarga')||{}).textContent||'', datos:performance.getEntriesByType('resource').filter(r=>/forma-datos/.test(r.name)).map(r=>r.name.replace(/.*portal\//,'')), sel:PO.portSel}))()"""
with sync_playwright() as p:
  b=p.chromium.launch()
  ctx=b.new_context(viewport={"width":1600,"height":1100})
  ctx.request.post(B+"/api/acceso/admin", data={"usuario":"admin","clave":"clave-de-prueba"})
  ctx.request.post(B+"/api/__prueba/sesion-autodesk", data={"token":"tk-a","nombre":"Erick","portal":True})
  pg=ctx.new_page(); pg.on("pageerror", lambda x: R["err"].append("admin: "+str(x)[:300]))
  pg.goto(B+"/portal.html")
  # el primero (Sechura, chico) llega antes que el grande: la pantalla ya muestra algo mientras se trae IREN Sur
  pg.wait_for_function("typeof PO_FORMA!=='undefined' && PO_FORMA.pid==='__portafolio' && PO_FORMA.estado==='listo' && PO.portCarga && PO.portCarga.hechos>=1", timeout=90000); pg.wait_for_timeout(300)
  R["medio"]=pg.evaluate(Q)
  pg.wait_for_function("PO.portCarga && PO.portCarga.hechos===PO.portCarga.total && document.querySelectorAll('#pTabGraf .caja').length>5", timeout=180000); pg.wait_for_timeout(1500)
  R["fin"]=pg.evaluate(Q)
  pg.evaluate("poIzq(true)"); pg.wait_for_timeout(500)
  R["ancho"]=pg.evaluate("[document.documentElement.scrollWidth, document.documentElement.clientWidth, document.querySelector('table.riMat') ? document.querySelector('table.riMat').getBoundingClientRect().width : 0, [...document.querySelectorAll('#pTabGraf .graf > .caja')].map(c=>Math.round(c.getBoundingClientRect().height))]")
  pg.evaluate("poIzq(false)"); pg.wait_for_timeout(300)
  try:
    pg.screenshot(path=SAL+"/v1.419-portafolio-progresivo.png", clip={"x":0,"y":0,"width":1600,"height":700})
  except Exception as e:
    R["cap"]=str(e)
  pg.click(".pCard[data-pk='b.p1']"); pg.wait_for_timeout(2500); R["card"]=pg.evaluate(Q)
  pg.click("#pPortVer"); pg.wait_for_function("PO.sel==='b.p1' && PO_FORMA.pid==='b.p1' && PO_FORMA.estado==='listo' && !!document.querySelector(\"[data-caja='px-d:mes']\")", timeout=90000); pg.wait_for_timeout(800)
  R["proy"]=pg.evaluate("(()=>({kpis:[...document.querySelectorAll('#pTabCont .kpi')].map(k=>k.innerText.replace(/\\s+/g,' ')), cajs:document.querySelectorAll('#pFormaVivo [data-caj]').length, rel:document.getElementById('pRep').innerText.includes('__relleno__'), otra:!!document.getElementById('pFormaOtra'), html:PO_FORMA.html.length, hc:poFormaHtmlCompleto().length, hcOk:/const DF = \\{\"filas\":\\[\\{\"nombre\":\"DOC-0\\.pdf\"/.test(poFormaHtmlCompleto()) && /var WF = \\{\"incid\":\\[\\{/.test(poFormaHtmlCompleto()) && !/__relleno__/.test(poFormaHtmlCompleto().replace(/__relleno__/g, ''))}))()")
  with ctx.expect_page() as nueva:
    pg.click("#pFormaAparte")
  ap=nueva.value; ap.on("pageerror", lambda x: R["err"].append("aparte: "+str(x)[:300])); ap.wait_for_load_state(); ap.wait_for_timeout(2500)
  R["aparte"]=ap.evaluate("(()=>({n:(document.getElementById('dfBiN')||{}).textContent, rel:document.body.innerText.includes('__relleno__'), docs:document.querySelectorAll('#dfBiTabla tr').length}))()")
  # "Actualizar analisis": el trabajo termina SIN html y el tablero se rearma con lo guardado (se simulan las dos rutas del trabajo)
  pg.route("**/api/portal/b.p1/forma", lambda route: route.fulfill(status=200, content_type="application/json", body=json.dumps({"trabajo":"pfx"})))
  pg.route("**/api/portal/forma/pfx", lambda route: route.fulfill(status=200, content_type="application/json", body=json.dumps({"estado":"listo","archivos":40,"incidencias":40,"avisos":[],"fecha":"2026-10-26T20:00:00Z","quien":"Erick"})))
  pg.click("#pFormaOtra"); pg.wait_for_function("PO_FORMA.pid==='b.p1' && PO_FORMA.estado==='listo' && /Actualizado ahora y guardado/.test(document.getElementById('pFormaVivo').innerText)", timeout=60000); pg.wait_for_timeout(800)
  R["tras"]=pg.evaluate("(()=>({kpis:[...document.querySelectorAll('#pTabCont .kpi')].map(k=>k.innerText.replace(/\\s+/g,' ')), txt:document.getElementById('pFormaVivo').innerText.slice(0,600), rel:document.getElementById('pRep').innerText.includes('__relleno__'), datos:performance.getEntriesByType('resource').filter(r=>/b\\.p1\\/forma-datos/.test(r.name)).length}))()")
  pg.click("#pPortVolver"); pg.wait_for_function("PO.sel===null && PO_FORMA.pid==='__portafolio' && PO_FORMA.estado==='listo' && PO.portCarga.hechos===PO.portCarga.total", timeout=90000); pg.wait_for_timeout(1000)
  R["vuelta"]=pg.evaluate(Q)
  b.close()
print(json.dumps(R))
`);
  const salida = await new Promise((resv) => { const pp = cp.spawn('python3', [path.join(datos, 'v.py'), path.join(datos, 'conf.json')]); let so = '', se = ''; pp.stdout.on('data', t => { so += t; }); pp.stderr.on('data', t => { se += t; }); pp.on('close', () => resv({ so, se })); });
  let B = null; try { B = JSON.parse(salida.so.trim().split('\n').pop()); } catch (e) { B = null; }
  const m4 = await mem();
  pr.kill(); try { fs.unlinkSync(envoltorio); } catch (e) {}
  if (!B) { ok(false, 'el portal se abrio en el navegador'); console.log(salida.se.slice(-3000), log.slice(-1500)); }
  else {
    ok(!B.err.length, 'sin errores de JavaScript' + (B.err.length ? ': ' + B.err.join(' | ') : ''));
    ok(B.medio.f[1] === 'listo' && B.medio.cajas > 5 && B.medio.datos.length >= 1 && B.medio.kpis.length === 4, 'el portafolio se arma con lo que YA llego (Sechura) mientras se trae IREN Sur (' + B.medio.kpis[1] + '; ' + (B.medio.chip || 'sin chip') + ')');
    ok(B.fin.carga.hechos === 2 && B.fin.carga.total === 2 && B.fin.kpis[1] === '40,040 incidencias (de 40,040)' && B.fin.kpis[0] === '220 flujos de trabajo (de 220)' && B.fin.port === 4 && !B.fin.rel && B.fin.datos.join() === 'b.p1/forma-datos,b.p2/forma-datos' && /80,000 archivos/.test(B.fin.cards[1]),
       '   y al llegar IREN Sur (80.000 documentos) se rearma con todo: 40,040 incidencias, 220 flujos, las 4 cajas del reporte; sin la fila de relleno; una bajada de datos por proyecto (' + B.fin.kpis.join(' | ') + ')');
    // v1.444: la matriz tipo x especialidad ya no va en la portada (sigue en cada proyecto): queda la descripcion de 3.000 letras sin espacios
    ok(B.ancho && B.ancho[0] === B.ancho[1] && B.ancho[2] === 0 && Math.max(...B.ancho[3]) > 2 * Math.min(...B.ancho[3]),
       'v1.420: la pagina NO se ensancha (' + B.ancho[0] + ' = ' + B.ancho[1] + ' px) aunque una descripcion traiga 3.000 letras sin espacios (v1.444: la matriz ya no va en la portada); cada caja con su alto (' + Math.min(...B.ancho[3]) + '-' + Math.max(...B.ancho[3]) + ' px)');
    ok(B.card.sel === 'b.p1' && B.card.kpis[1] === '40 incidencias (de 40)', 'clic en la tarjeta de Sechura: solo ese proyecto (40 incidencias)');
    ok(B.proy.kpis[0] === '40 archivos (de 40)' && B.proy.cajs === 4 && !B.proy.rel && B.proy.otra && B.proy.hcOk && B.proy.hc > B.proy.html, '"Ver graficos de proyecto": el tablero de Sechura armado con plantilla + datos (sin relleno); el html completo para abrirlo aparte lleva los datos dentro');
    ok(B.aparte.n === '40' && !B.aparte.rel && B.aparte.docs > 10, '"Abrir en otra pestana": el reporte aparte con sus 40 archivos');
    ok(/Actualizado ahora y guardado/.test(B.tras.txt) && B.tras.kpis[0] === '40 archivos (de 40)' && !B.tras.rel && B.tras.datos === 3, '"Actualizar analisis": el trabajo termina sin html y el tablero se rearma con lo guardado (plantilla + datos, de nuevo): ' + JSON.stringify([B.tras.kpis, B.tras.rel, B.tras.datos, B.tras.txt.slice(0, 80)]));
    ok(B.vuelta.carga.hechos === 2 && B.vuelta.sel === 'b.p1' && B.vuelta.kpis[1] === '40 incidencias (de 40)' && B.vuelta.datos.length === 4, '"<- Portafolio" (con Sechura aun elegido): lo ya traido se reutiliza (4 bajadas de datos en total: 2 del portafolio, 1 del proyecto y 1 tras "Actualizar analisis"; ' + JSON.stringify([B.vuelta.datos.length, B.vuelta.carga, B.vuelta.kpis]) + ')');
    ok(m4 - m0 < 150, 'memoria del servidor tras todo el recorrido: ' + m4 + ' MB (antes ' + m0 + ' MB)');
    ok(!B.cap && fs.existsSync(path.join(SALIDA, 'v1.419-portafolio-progresivo.png')), 'captura: v1.419-portafolio-progresivo.png');
  }
  fs.rmSync(datos, { recursive: true, force: true });
  if (fallos) { console.log('\n== ' + fallos + ' FALLOS =='); process.exit(1); }
  console.log('\n== v1.419 EN ORDEN ==');
})().catch(e => { console.log('FALLO (excepcion): ' + (e && e.stack || e)); process.exit(1); });
