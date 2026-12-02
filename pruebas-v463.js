/*
 * BATERIA v1.463 — LA ACTUALIZACION AUTOMATICA DEL PORTAL DE PROYECTOS TAMBIEN DEJA AL DIA EL CONTEO DE «MODELOS DEO - ESTUDIOS».
 *
 * Erick (11/11/2026): «en el portal de proyectos ya podemos seleccionar que proyectos queremos que se actualicen automáticamente y la
 * frecuencia, hagamos que ese horario que tenemos de actualización se replique en el portal de modelos, para que se haga el conteo y
 * actualicen los datos, recuerda que solo aplicará a los proyectos que se seleccionen en el portal de proyectos». Se prueba con el
 * servidor real y un Autodesk de mentira (dos proyectos; solo uno marcado en la actualizacion automatica):
 *   - antes de correr, ninguno tiene conteo; «Actualizar ahora» (la misma corrida de las horas programadas) lee el proyecto marcado y,
 *     con ESA lectura, guarda su conteo (sus modelos y el conteo por carpetas), por «actualizacion automatica»; el otro no se toca;
 *   - la ventana de la actualizacion automatica lo dice («conteo de Modelos DEO - Estudios: al dia»);
 *   - en «Modelos DEO - Estudios», el proyecto abre con ese conteo («Conteo guardado el ... por actualizacion automatica»); sin errores.
 */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process'), http = require('http');
let fallos = 0;
const ok = (c, m) => { if (c) console.log('  OK  ' + m); else { console.log('FALLO ' + m); fallos++; } };
const SALIDA = fs.existsSync('/mnt/user-data/outputs') ? '/mnt/user-data/outputs' : os.tmpdir();
const srv = fs.readFileSync('server.js', 'utf8'), po = fs.readFileSync('public/js/portal.js', 'utf8'), html = fs.readFileSync('public/portal.html', 'utf8');

console.log('--- 0. Donde esta ---');
ok(srv.includes('function moConteoGuarda(pid, j, lista, desglose, por) {') && srv.includes('return moConteoGuarda(pid, j, lista, desglose, quienEs(req));') &&
   srv.includes("job.conteo = moConteoGuarda(pid, { filas: d.filas || [], proys: d.proys || [], incompleto: !!d.incompleto, noLeidas: d.noLeidas || [] }, modelosDeFilas(d.filas), des, quienLee);") && srv.includes('if (job.automatico) {'),
   'el servidor: la actualizacion automatica (fgAnaliza, automatico) guarda tambien el conteo de «Modelos DEO - Estudios», con la misma lectura y la misma regla («Actualizar conteo»)');
ok(po.includes("(p.conteo ? ' · conteo de «Modelos DEO - Estudios»: ' + (p.conteo === 'guardado' ? 'al día' : escP(p.conteo)) : '')") && po.includes('deja al d\\u00eda su conteo en \\u00abModelos DEO - Estudios\\u00bb'),
   'el portal: la ventana «Actualización automática» lo dice (lo que hace y, por proyecto, el conteo)');
ok(/js\/portal\.js\?v=545/.test(html), 'token de cache 545');

(async () => {
  console.log('--- 1. El servidor real con un Autodesk de mentira ---');
  const datos = fs.mkdtempSync(path.join(os.tmpdir(), 'v463-')), puerto = 49800 + Math.floor(Math.random() * 150);
  fs.mkdirSync(path.join(datos, 'portal-forma'), { recursive: true });
  const PRO = [{ id: 'b.p1', nombre: '100088-HOSPITAL MODELO' }, { id: 'b.p2', nombre: '100099-HOSPITAL PRUEBA' }];
  fs.writeFileSync(path.join(datos, 'portal-proyectos.json'), JSON.stringify({ proyectos: PRO.map(p => ({ id: p.id, nombre: p.nombre, hub: 'b.h', nube: 'ANIN' })) }));
  // Project Files → 01_WIP (2 RVT y un PDF) y 02_SHARED (un NWD y un IFC)
  const carpetas = { f1: [['f2', '01_WIP'], ['f3', '02_SHARED']], f2: [], f3: [] };
  const archivos = { f1: [], f2: ['HM-AR-M3-001.rvt', 'HM-ES-M3-002.rvt', 'HM-AR-DR-101.pdf'], f3: ['HM-AR-M3-001.nwd', 'HM-AR-M3-001.ifc'] };
  let n = 0; const A = { llamadas: 0, porProyecto: {} };
  const aps = http.createServer((q, r2) => {
    if (q.url.startsWith('/auth/token')) { let b = ''; q.on('data', t => { b += t; }); q.on('end', () => { r2.writeHead(200, { 'Content-Type': 'application/json' }); r2.end(JSON.stringify({ access_token: 'tk-nuevo', refresh_token: 'rt-nuevo', expires_in: 3600 })); }); return; }
    A.llamadas++; const mp = q.url.match(/projects\/(b\.p\d)/); if (mp) A.porProyecto[mp[1]] = (A.porProyecto[mp[1]] || 0) + 1;
    let out = { data: [], included: [], links: {}, results: [] };
    const mTop = /\/topFolders/.test(q.url), mCont = q.url.match(/\/folders\/([^/]+)\/contents/);
    if (mTop) out = { data: [{ type: 'folders', id: 'f1', attributes: { displayName: 'Project Files' } }] };
    else if (/\/project\/v1\/hubs$|\/project\/v1\/hubs\?/.test(q.url)) out = { data: [{ type: 'hubs', id: 'b.h', attributes: { name: 'ANIN' } }] };
    else if (/\/hubs\/[^/]+\/projects/.test(q.url) && !/\/projects\/b\.p/.test(q.url)) out = { data: PRO.map(p => ({ type: 'projects', id: p.id, attributes: { name: p.nombre } })) };
    else if (mCont) {
      const f = decodeURIComponent(mCont[1]);
      const items = (archivos[f] || []).map(nombre => { const k = ++n; return { it: { type: 'items', id: 'urn:i' + k, attributes: { displayName: nombre, createTime: '2026-09-0' + (k % 9 + 1) + 'T10:00:00Z', createUserName: 'Ana Ríos' }, relationships: { tip: { data: { id: 'urn:v' + k } } } },
        v: { type: 'versions', id: 'urn:v' + k, attributes: { versionNumber: 2, storageSize: 1000 + k, lastModifiedTime: '2026-10-1' + (k % 9) + 'T10:00:00Z' }, relationships: { derivatives: { data: { id: 'urn:der' + k } } } } }; });
      out = { data: (carpetas[f] || []).map(([id, nom]) => ({ type: 'folders', id, attributes: { displayName: nom } })).concat(items.map(x => x.it)), included: items.map(x => x.v), links: {} };
    }
    r2.writeHead(200, { 'Content-Type': 'application/json' }); r2.end(JSON.stringify(out));
  });
  await new Promise(r => aps.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + aps.address().port;
  const env = Object.assign({}, process.env, { PORT: String(puerto), DATOS_DIR: datos, HORA_CIERRE: '24', HORA_APERTURA: '0', ADMIN_USER: 'admin', ADMIN_PASS: 'clave-de-prueba', APS_API_BASE: base, APS_AUTH_BASE: base + '/auth', PRUEBA_SESION: '1',
    SESSION_SECRET: 'secreto-de-sesion-de-prueba-v463' });
  delete env.GH_TOKEN; delete env.GH_REPO; delete env.VISOR_ACCESO;
  const envoltorio = path.join(process.cwd(), '_srv-prueba-v463.js');
  fs.writeFileSync(envoltorio, srv.replace("const API_BASE = 'https://developer.api.autodesk.com';", "const API_BASE = process.env.APS_API_BASE || 'https://developer.api.autodesk.com';")
    .replace("const AUTH_BASE = 'https://developer.api.autodesk.com/authentication/v2';", "const AUTH_BASE = process.env.APS_AUTH_BASE || 'https://developer.api.autodesk.com/authentication/v2';"));
  const pr = cp.spawn(process.execPath, [envoltorio], { env, cwd: process.cwd() }); let log = ''; pr.stdout.on('data', t => { log += t; }); pr.stderr.on('data', t => { log += t; });
  const pide = (r, metodo, cuerpo, cookie) => new Promise((resv) => { const q = http.request({ host: '127.0.0.1', port: puerto, path: r, method: metodo || 'GET', timeout: 8000, headers: Object.assign({ 'Content-Type': 'application/json' }, cookie ? { Cookie: cookie } : {}) },
    (x) => { let b = ''; x.on('data', t => { b += t; }); x.on('end', () => { let j = null; try { j = JSON.parse(b); } catch (e) {} resv({ status: x.statusCode, j, cookie: (x.headers['set-cookie'] || []).map(c => c.split(';')[0]).join('; ') }); }); });
    q.on('error', () => resv({ status: 0 })); q.on('timeout', () => { q.destroy(); resv({ status: 0 }); }); q.end(cuerpo ? JSON.stringify(cuerpo) : undefined); });
  let listo = false; for (let i = 0; i < 80 && !listo; i++) { await new Promise(r => setTimeout(r, 500)); listo = (await pide('/acceso')).status === 200; }
  ok(listo, 'el servidor arranca');
  let ck = (await pide('/api/acceso/admin', 'POST', { usuario: 'admin', clave: 'clave-de-prueba' })).cookie;
  const s = await pide('/api/__prueba/sesion-autodesk', 'POST', { token: 'tk-a', nombre: 'Erick', portal: true, rt: 'rt-1' }, ck); if (s.cookie) ck = s.cookie;
  const c1a = await pide('/api/modelos/b.p1/conteo', 'GET', null, ck), c2a = await pide('/api/modelos/b.p2/conteo', 'GET', null, ck);
  ok(c1a.status === 404 && c2a.status === 404, 'antes: ningún proyecto tiene conteo en «Modelos DEO - Estudios»');
  // la actualizacion automatica: solo el Hospital Modelo marcado
  const pu = await pide('/api/portal/actualizacion', 'PUT', { activo: true, horas: ['07:00', '13:00'], proyectos: ['b.p1'] }, ck);
  const ah = await pide('/api/portal/actualizacion/ahora', 'POST', null, ck);
  let e2 = null; for (let i = 0; i < 160; i++) { await new Promise(r => setTimeout(r, 500)); e2 = (await pide('/api/portal/actualizacion', 'GET', null, ck)).j; if (e2 && !e2.corriendo && e2.ultima) break; }
  ok(pu.status === 200 && ah.status === 200 && e2 && e2.hechos === 1 && !e2.errores.length, '«Actualización automática» con el Hospital Modelo marcado: «Actualizar ahora» (la misma corrida de las horas) lo actualiza, sin errores');
  const c1 = await pide('/api/modelos/b.p1/conteo', 'GET', null, ck), c2 = await pide('/api/modelos/b.p2/conteo', 'GET', null, ck), j1 = c1.j || {};
  const des = j1.desglose || {}, wip = (des.principales || []).find(x => x.nombre === '01_WIP') || {};
  if (process.env.V463_DEPURA) fs.writeFileSync(process.env.V463_DEPURA, JSON.stringify({ c1: j1, e2 }, null, 1));
  ok(c1.status === 200 && j1.guardadoEl && /^actualizacion automatica \(/.test(j1.por || '') && j1.archivos === 5 && !j1.incompleto && (j1.modelos || []).map(m => m.nombre).sort().join() === 'HM-AR-M3-001.ifc,HM-AR-M3-001.nwd,HM-AR-M3-001.rvt,HM-ES-M3-002.rvt',
     'su conteo queda GUARDADO por «' + (j1.por || '') + '»: los 5 archivos y sus 4 modelos (2 RVT, el NWD y el IFC)');
  ok(wip.tipos && wip.tipos.RVT === 2 && wip.tipos.PDF === 1 && wip.archivos === 3, '   con el conteo por carpetas: 01_WIP con 2 RVT y 1 PDF (' + JSON.stringify(wip.tipos ? { RVT: wip.tipos.RVT, PDF: wip.tipos.PDF, archivos: wip.archivos } : wip) + ')');
  ok(c2.status === 404 && !A.porProyecto['b.p2'], 'el Hospital Prueba (no marcado) no se lee ni se toca: sigue sin conteo');
  const fila = ((e2 || {}).proyectosCorrida || []).find(p => p.pid === 'b.p1') || {};
  ok(fila.ok && fila.conteo === 'guardado' && fs.existsSync(path.join(datos, 'portal-forma', 'b.p1.json')), '   la corrida lo anota (conteo: guardado) y el análisis del portal de proyectos también queda guardado, como siempre');
  // en el navegador: la ventana de la actualizacion automatica y «Modelos DEO - Estudios»
  fs.writeFileSync(path.join(datos, 'conf.json'), JSON.stringify({ B: 'http://127.0.0.1:' + puerto, SAL: SALIDA }));
  fs.writeFileSync(path.join(datos, 'v.py'), String.raw`from playwright.sync_api import sync_playwright
import json,sys
C=json.load(open(sys.argv[1])); B=C["B"]; SAL=C["SAL"]
R={"err":[]}
def esp(pg, js, t=20000): pg.wait_for_function(js, timeout=t)
with sync_playwright() as p:
  b=p.chromium.launch()
  ctx=b.new_context(viewport={"width":1700,"height":1000}, device_scale_factor=2)
  ctx.request.post(B+"/api/acceso/admin", data={"usuario":"admin","clave":"clave-de-prueba"})
  ctx.request.post(B+"/api/__prueba/sesion-autodesk", data={"token":"tk-a","nombre":"Erick","portal":True,"rt":"rt-1"})
  pg=ctx.new_page(); pg.on("pageerror", lambda x: R["err"].append(str(x)[:300]))
  pg.goto(B+"/portal.html"); esp(pg, "typeof poAutoEstadoHtml==='function' && PO.rolLeido===true", 60000); pg.wait_for_timeout(1200)
  pg.click("#pAuto"); esp(pg, "!!document.getElementById('pAutoEstado')", 20000); pg.wait_for_timeout(500)
  R["auto"]=pg.evaluate("document.getElementById('pAutoCuerpo').innerText.replace(/\\s+/g,' ').slice(0,3000)")
  pg.goto(B+"/modelos"); esp(pg, "typeof MO!=='undefined' && MO.proyectos && MO.proyectos.length>=2 && !!document.querySelector(\"[data-p='b.p1']\")", 60000)
  pg.click("[data-p='b.p1']"); esp(pg, "!!document.getElementById('mConteoInfo')", 30000); pg.wait_for_timeout(800)
  R["linea"]=pg.evaluate("document.getElementById('mConteoInfo').innerText")
  try:
    pg.screenshot(path=SAL+"/v1.463-modelos-conteo.png")
  except Exception as ex:
    R["cap"]=str(ex)
  b.close()
print(json.dumps(R))
`);
  const salida = await new Promise((resv) => { const pp = cp.spawn('python3', [path.join(datos, 'v.py'), path.join(datos, 'conf.json')]); let so = '', se = ''; pp.stdout.on('data', t => { so += t; }); pp.stderr.on('data', t => { se += t; }); pp.on('close', () => resv({ so, se })); });
  let R = null; try { R = JSON.parse(salida.so.trim().split('\n').pop()); } catch (x) { R = null; }
  if (!R) { ok(false, 'el portal se abrio en el navegador'); console.log(salida.se.slice(-2500)); }
  else {
    ok(!R.err.length, 'sin errores de JavaScript' + (R.err.length ? ': ' + R.err.join(' | ') : ''));
    ok(/deja al día su conteo en «Modelos DEO - Estudios»/.test(R.auto) && /100088-HOSPITAL MODELO.*conteo de «Modelos DEO - Estudios»: al día/.test(R.auto),
       'la ventana «Actualización automática» dice que deja al día el conteo de «Modelos DEO - Estudios», y del Hospital Modelo: «al día»');
    ok(/^Conteo guardado el \d{2}\/\d{2}\/\d{4}.* por actualizacion automatica \(/.test(R.linea), '«Modelos DEO - Estudios» abre el Hospital Modelo con ese conteo: «' + String(R.linea).split('\n')[0].slice(0, 90) + '»');
    ok(!R.cap && fs.existsSync(path.join(SALIDA, 'v1.463-modelos-conteo.png')), 'captura: v1.463-modelos-conteo.png');
  }
  pr.kill(); aps.close(); try { fs.unlinkSync(envoltorio); } catch (e) {}
  if (fallos) console.log(log.slice(-1500));
  fs.rmSync(datos, { recursive: true, force: true });
  if (fallos) { console.log('\n== ' + fallos + ' FALLOS =='); process.exit(1); }
  console.log('\n== v1.463 EN ORDEN ==');
})().catch(x => { console.log('FALLO (excepcion): ' + (x && x.stack || x)); process.exit(1); });
