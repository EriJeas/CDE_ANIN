/*
 * BATERIA v1.441 — EL USUARIO TAMBIEN MUEVE LAS INCIDENCIAS Y LOS FLUJOS DE REVISION. Ejecutar: node pruebas-v441.js
 *
 * El caso (Erick, 04/11/2026): en el reporte de Forma del portal eligio un usuario y "no se actualiza ninguno de los graficos":
 * las lineas de tiempo de incidencias ("ACUMULADAS en la carpeta seleccionada" y el "Grafico acumulado") y los flujos de revision
 * seguian con todo. La carpeta y las fechas si las movian; el usuario, la busqueda y el estado de revision, no. Se comprueba:
 *   - con un usuario, las incidencias son las de SUS documentos (por el documento al que estan vinculadas, como los KPI y
 *     "Flujos de trabajo e incidencias" del portal), y lo dicen; el cuadro de documentos lo nombra en su titulo;
 *   - los flujos de revision son los de sus archivos (el "#502" del archivo = el flujo 502);
 *   - usuario + carpeta sin documentos: cero, dicho (sin graficas de antes); el estado de revision tambien elige;
 *   - "Limpiar" vuelve a todo.
 */
const fs = require('fs'), vm = require('vm'), path = require('path'), os = require('os'), cp = require('child_process'), http = require('http');
let fallos = 0;
const ok = (c, m) => { if (c) console.log('  OK  ' + m); else { console.log('FALLO ' + m); fallos++; } };
const srv = fs.readFileSync('server.js', 'utf8'), app = fs.readFileSync('public/js/app.js', 'utf8'), html = fs.readFileSync('public/portal.html', 'utf8'), idx = fs.readFileSync('public/index.html', 'utf8');
const { declaracion } = require('./reporte-forma');
const SALIDA = process.env.SALIDA || (fs.existsSync('/mnt/user-data/outputs') ? '/mnt/user-data/outputs' : os.tmpdir());

console.log('--- 0. Donde esta cada cosa ---');
ok(app.includes('function dfSeleccionDocs(f) {') && app.includes("const otrosSel = typeof dfSeleccionDocs === 'function' ? dfSeleccionDocs(DF.f || {}) : [];\n  if (carpeta || otrosSel.length) {") &&
   app.includes("const fc = Object.assign({}, DF.f || {}, { desde: '', hasta: '' });") && app.includes('               dfSeleccionDocs,'),
   '"Documentos e incidencias de la carpeta seleccionada": el usuario (y la busqueda, el estado de revision y el flujo) eligen las incidencias por su documento; viaja con el reporte del portal');
ok(app.includes('const conSel = !!(carpSel || selDocs.length || fSel.desde || fSel.hasta);') && app.includes("todos = todos.filter(r => idN(r.s) && ids.has((conP ? r.p + '|' : '') + idN(r.s)));"),
   '   "Flujos de revision": con una seleccion de documentos, los flujos de sus archivos');
ok(/<script src="js\/app\.js\?v=548"><\/script>/.test(idx) && /\?v=548/.test(html) && !/\?v=50[0-7]\b/.test(idx + html), 'token de cache 508');

(async () => {
  console.log('--- 1. dfSeleccionDocs (el codigo real) ---');
  const C = { String }; vm.createContext(C);
  vm.runInContext(declaracion(app, 'dfSeleccionDocs'), C);
  ok(C.dfSeleccionDocs({}).length === 0 && C.dfSeleccionDocs({ nivel1: 'A', desde: '2026-01-01', campo: 'prim' }).length === 0 &&
     C.dfSeleccionDocs({ usuario: 'Beto', q: 'AR', estado: '(sin)', flujo: 'Revision 502' }).join(' | ') === 'usuario Beto | archivo con "AR" | estado de revision sin revision | flujo Revision 502',
     'lo que elige documentos fuera de la carpeta y las fechas, en palabras: usuario, busqueda, estado de revision y flujo');

  console.log('--- 2. En un navegador: el reporte de Forma del portal ---');
  // 286 incidencias de junio a octubre de 2026, vinculadas a tres archivos de tres usuarios (y una de cada cuatro sin archivo)
  const E = ['Abierto', 'Cerrado', 'Borrador', 'Cerrado', 'Abierto', 'Pendiente'];
  const incid = Array.from({ length: 300 }, (_, k) => {
    const f = new Date(Date.UTC(2026, 5, 1) + k * 12 * 3600000).toISOString().slice(0, 10), e = E[k % 6];
    const fc = e === 'Cerrado' ? new Date(Date.parse(f) + (10 + k % 21) * 86400000).toISOString().slice(0, 10) : '';
    return { p: 0, e, v: 'En plazo', c: 'Revisores - ANIN', t: 'Revisores', o: ['Ana', 'Beto', 'Ciro'][k % 3], a: 'Contratista - Diseño', f, n: 1000 + k, ti: 'ANIN-Arquitectura', d: 'Incidencia ' + k, cr: '', im: '', ri: '', di: '',
      fv: '', fc, fu: fc || new Date(Date.parse(f) + 3 * 86400000).toISOString().slice(0, 10), du: ['K1', 'K2', 'K3', ''][k % 4], doc: '' };
  }).filter(x => x.f <= '2026-10-21');
  const CORTE = '2026-10-21';
  const deDu = (l) => incid.filter(x => l.includes(x.du));
  const N = incid.length, NB = deDu(['K2']).length, NE = deDu(['K1', 'K2']).length;
  const datos = fs.mkdtempSync(path.join(os.tmpdir(), 'v441-')), inf = path.join(datos, 'informes'), puerto = 43100 + Math.floor(Math.random() * 400);
  fs.mkdirSync(inf, { recursive: true }); fs.mkdirSync(path.join(datos, 'portal-forma'), { recursive: true });
  const NOM = '100017-E.S. SECHURA';
  const archivo = (k, nombre, n1, flujoId, fPrim, quien) => ({ nombre, ruta: n1 + '/' + nombre, nivel1: n1, nivel2: '', nivel3: '', desc: '', estado: flujoId ? 'EN REVISION' : '', flujo: flujoId ? 'Revision ' + flujoId.slice(1) : '', flujoId,
    fPrim, fUlt: '2026-10-01T10:00:00Z', quien, quienUlt: quien, version: 1, peso: 1000, p: 0, k, tipUrn: 'urn:adsk.wipprod:fs.file:vf.' + k + '?version=1' });
  const filas = [archivo('K1', '100017-AR-0001.pdf', '01_CARPETA_A', '#501', '2026-07-01T10:00:00Z', 'Ana'), archivo('K2', '100017-AR-0002.pdf', '01_CARPETA_A', '#502', '2026-08-01T10:00:00Z', 'Beto'),
    archivo('K3', '100017-ES-0001.pdf', '02_CARPETA_B', '', '2026-09-01T10:00:00Z', 'Ciro')];
  const revs = [{ p: 0, s: 501, n: 'Revision 501', e: 'Aprobado', creado: '2026-07-02', fin: '2026-07-10', arch: 1, ap: 1, re: 0 }, { p: 0, s: 502, n: 'Revision 502', e: 'En curso', creado: '2026-08-02', fin: '', arch: 1, ap: 0, re: 0 },
    { p: 0, s: 503, n: 'Revision 503', e: 'Rechazado', creado: '2026-09-02', fin: '2026-09-09', arch: 1, ap: 0, re: 1 }];
  const cuentaPor = (l, f) => { const m = {}; for (const x of l) m[f(x)] = (m[f(x)] || 0) + 1; return m; };
  const res0 = { docs: { total: 3, aprobados: 0, porEstado: {}, porCarpeta: {} }, incid: { total: N, porEstado: cuentaPor(incid, x => x.e), porCriticidad: {}, vencidas: 0, criterio: 'criticidad', serieNeta: [], estados: 'forma' }, flujos: { total: 0, porEstado: {}, porPlantilla: {}, vencidos: 0 } };
  fs.writeFileSync(path.join(inf, 'inf-2026-10-21-1745.json'), JSON.stringify({ fecha: '2026-10-21', hora: '17:45', proyectos: [{ id: 'b.p17', nombre: NOM, hub: 'h', resumen: res0 }] }));
  fs.writeFileSync(path.join(datos, 'portal-forma', 'b.p17.json'), JSON.stringify({ DF: { filas, proys: [{ id: 'b.p17', nombre: NOM }], revs, conEstado: true }, incid, flujos: [], hoy: CORTE,
    fecha: '2026-10-21T22:40:00Z', quien: 'Erick', archivos: 3, incidencias: N, chinchetas: 1, estadosForma: 1 }));
  const aps = http.createServer((q, r2) => { r2.writeHead(200, { 'Content-Type': 'application/json' }); r2.end(JSON.stringify({ data: [], included: [], links: {}, results: [] })); });
  await new Promise(r => aps.listen(0, '127.0.0.1', r));
  const env = Object.assign({}, process.env, { PORT: String(puerto), DATOS_DIR: datos, HORA_CIERRE: '24', HORA_APERTURA: '0', ADMIN_USER: 'admin', ADMIN_PASS: 'clave-de-prueba', APS_API_BASE: 'http://127.0.0.1:' + aps.address().port, PRUEBA_SESION: '1' });
  delete env.GH_TOKEN; delete env.GH_REPO; delete env.VISOR_ACCESO;
  const envoltorio = path.join(process.cwd(), '_srv-prueba-v441.js');
  fs.writeFileSync(envoltorio, srv.replace("const API_BASE = 'https://developer.api.autodesk.com';", "const API_BASE = process.env.APS_API_BASE || 'https://developer.api.autodesk.com';"));
  const pr = cp.spawn(process.execPath, [envoltorio], { env, cwd: process.cwd() }); let log = ''; pr.stdout.on('data', t => { log += t; }); pr.stderr.on('data', t => { log += t; });
  const pide = (r) => new Promise((resv) => { const q = http.request({ host: '127.0.0.1', port: puerto, path: r, timeout: 4000 }, (x) => { x.resume(); x.on('end', () => resv(x.statusCode)); }); q.on('error', () => resv(0)); q.on('timeout', () => { q.destroy(); resv(0); }); q.end(); });
  let listo = false; for (let i = 0; i < 80 && !listo; i++) { await new Promise(r => setTimeout(r, 500)); listo = (await pide('/acceso')) === 200; }
  ok(listo, 'el servidor arranca con un analisis de ' + N + ' incidencias y 3 flujos de revision, en archivos de Ana, Beto y Ciro');
  fs.writeFileSync(path.join(datos, 'conf.json'), JSON.stringify({ B: 'http://127.0.0.1:' + puerto, SAL: SALIDA }));
  fs.writeFileSync(path.join(datos, 'v.py'), String.raw`from playwright.sync_api import sync_playwright
import json,sys
C=json.load(open(sys.argv[1])); B=C["B"]; SAL=C["SAL"]
R={"err":[]}
def W(pg, js, t=30000): pg.wait_for_function(js, timeout=t)
FOTO=r"""(()=>{const hs=[...document.querySelectorAll('#dfRechZona .hint')];
 const caja=(re)=>{const t=hs.find(h=>re.test(h.textContent)); return t?t.parentNode:null};
 const fin=(c)=>c?[...c.querySelectorAll('svg text')].map(t=>t.textContent).filter(x=>/^(Hasta|Reporte) /.test(x)):[];
 return {diag:(document.querySelector('#dfRechZona .hint[style*="margin:0 0 6px"]')||{}).textContent||'',
  acum:fin(caja(/^L.nea de tiempo de incidencias ACUMULADAS/)), neto:fin(caja(/^Gr.fico acumulado de incidencias/)),
  det:(hs.find(h=>/^Detalle de incidencias/.test(h.textContent))||{}).textContent||'', docs:(hs.find(h=>/^CARPETA SELECCIONADA/.test(h.textContent))||{}).textContent||'',
  chips:[...document.querySelectorAll('#dfRechZona button[data-incf^="e|"]')].map(b=>b.textContent),
  rev:((document.querySelector('#dfRevZona > .hint')||{}).textContent||''), revFilas:[...document.querySelectorAll('#dfRevZona tr[data-fl]')].map(t=>t.getAttribute('data-fl')),
  revDona:[...document.querySelectorAll('[data-rel="rev4"] .wfk')].map(e=>e.getAttribute('data-k')), kpis:((document.getElementById('dfBiKpis')||{}).innerText||'').replace(/\s+/g,' ')}})()"""
KPI=r"""(()=>{const s=[...document.querySelectorAll('.kpi span')].find(s=>/^incidencias \(de/.test(s.textContent)); return s?+s.parentNode.querySelector('b').textContent.replace(/\D/g,''):-1})()"""
def elige(pg, id, v):
  pg.evaluate("(()=>{const e=document.getElementById('"+id+"'); e.value='"+v+"'; e.dispatchEvent(new Event('change'));})()"); pg.wait_for_timeout(900)
with sync_playwright() as p:
  b=p.chromium.launch()
  ctx=b.new_context(viewport={"width":1500,"height":1000})
  ctx.add_init_script("try{localStorage.setItem('portal.tema','oscuro')}catch(e){}")
  ctx.request.post(B+"/api/acceso/admin", data={"usuario":"admin","clave":"clave-de-prueba"})
  ctx.request.post(B+"/api/__prueba/sesion-autodesk", data={"token":"tk-a","nombre":"Erick","portal":True})
  pg=ctx.new_page(); pg.on("pageerror", lambda x: R["err"].append(str(x)[:300]))
  pg.goto(B+"/portal.html")
  W(pg, "typeof PO!=='undefined' && PO.proyectos.length>0 && (typeof poPrePortada==='function' && PO.rolLeido===true && (poPrePortada(true), true)) && getComputedStyle(document.getElementById('pPre')).display==='flex'")
  dep=pg.evaluate("poDepto(PO.proyectos.find(p=>p.id==='b.p17'))")
  pg.click("#pPreCuerpo .proy[data-pdep='"+dep+"']"); pg.wait_for_timeout(300)
  pg.click("#pPre [data-pproy='b.p17']")
  W(pg, "!!document.querySelector('[data-pest=fi]') && typeof window.__repEstado==='function' && !!document.getElementById('dfBiUser')", 60000); pg.wait_for_timeout(800)
  R["usuarios"]=pg.evaluate("[...document.querySelectorAll('#dfBiUser option')].map(o=>o.textContent)")
  R["s0"]=pg.evaluate(FOTO)
  elige(pg, "dfBiUser", "Beto")
  R["s1"]=pg.evaluate(FOTO)
  try:
    pg.click("#pFormaVivo [data-caj='2']"); pg.wait_for_function("!!document.querySelector('#pPortRep #pAcumDosCaja')", timeout=30000); pg.wait_for_timeout(700)   # v1.447: la 2 es la portada del proyecto (el acumulado, en su ranura)
    r=pg.evaluate("(()=>{const f=document.getElementById('dfBiUser').getBoundingClientRect(), t=[...document.querySelectorAll('#pPortRep .hint')].find(h=>/^Gr.fico acumulado de incidencias/.test(h.textContent)); const u=t.parentNode.getBoundingClientRect(); return {x:0, y:Math.max(0,f.top+scrollY-10), width:innerWidth, height:Math.min(u.bottom-f.top+20, 2400)}})()")
    pg.screenshot(path=SAL+"/v1.441-incidencias-por-usuario.png", full_page=True, clip=r)
  except Exception as e:
    R["cap"]=str(e)
  pg.click("[data-pest='fi']"); W(pg, "!!document.querySelector(\"[data-caja='px-i:semana de creación']\")", 60000); pg.wait_for_timeout(600)
  R["fi"]=pg.evaluate(KPI)
  pg.click("[data-pest='docs']"); W(pg, "!!document.getElementById('dfBiNivel')", 30000); pg.wait_for_timeout(500)
  elige(pg, "dfBiNivel", "02_CARPETA_B")
  R["s2"]=pg.evaluate(FOTO)
  pg.click("#dfBiLimpiar"); pg.wait_for_timeout(900)
  R["s3"]=pg.evaluate(FOTO)
  elige(pg, "dfBiEstado", "EN REVISION")
  R["s4"]=pg.evaluate(FOTO)
  pg.click("#dfBiLimpiar"); pg.wait_for_timeout(900)
  R["s5"]=pg.evaluate(FOTO)
  b.close()
print(json.dumps(R))
`);
  const salida = await new Promise((resv) => { const pp = cp.spawn('python3', [path.join(datos, 'v.py'), path.join(datos, 'conf.json')]); let so = '', se = ''; pp.stdout.on('data', t => { so += t; }); pp.stderr.on('data', t => { se += t; }); pp.on('close', () => resv({ so, se })); });
  let V = null; try { V = JSON.parse(salida.so.trim().split('\n').pop()); } catch (e) { V = null; }
  pr.kill(); aps.close(); try { fs.unlinkSync(envoltorio); } catch (e) {}
  if (!V) { ok(false, 'el portal se abrio en el navegador'); console.log(salida.se.slice(-2500), log.slice(-1500)); }
  else {
    ok(!V.err.length, 'sin errores de JavaScript' + (V.err.length ? ': ' + V.err.join(' | ') : ''));
    const S0 = V.s0 || {}, S1 = V.s1 || {}, S2 = V.s2 || {}, S3 = V.s3 || {}, S4 = V.s4 || {}, S5 = V.s5 || {};
    ok((V.usuarios || []).join(',') === 'Todos los usuarios,Ana,Beto,Ciro' && (S0.acum || [])[0] === 'Reporte 21/10/26: ' + N + ' acumuladas' && /^Flujos de revision \(3\)/.test(S0.rev),
       'sin seleccion, como antes: ' + N + ' incidencias en la linea de tiempo y 3 flujos de revision');
    ok(new RegExp('en esta seleccion \\(usuario Beto\\): ' + NB + '$').test(S1.diag) && (S1.acum || [])[0] === 'Reporte 21/10/26: ' + NB + ' acumuladas' && (S1.neto || [])[0] === 'Reporte 21/10/26: ' + deDu(['K2']).filter(x => x.e !== 'Cerrado').length + ' sin resolver' &&
       new RegExp('^Detalle de incidencias: ' + NB + ' de ' + NB).test(S1.det) && /usuario Beto · 1 documento\(s\)$/.test(S1.docs) && /^1 archivos/.test(S1.kpis),
       'ELIGIENDO EL USUARIO "Beto": las ' + NB + ' incidencias de su documento, en las dos lineas de tiempo ("' + (S1.acum || [])[0] + '", "' + (S1.neto || [])[0] + '") y en el cuadro; lo dice: "' + S1.diag.split(' · ').pop() + '"');
    ok(JSON.stringify(S1.revFilas) === '["Revision 502"]' && /^Flujos de revision \(1\) - 1 de 3: los de los archivos de la seleccion \(usuario Beto\)$/.test(S1.rev) && JSON.stringify([...new Set(S1.revDona)]) === '["En curso"]',
       '   los flujos de revision, los de sus archivos (el 502), tambien en su dona: "' + S1.rev + '"');
    ok(V.fi === NB, '   "Flujos de trabajo e incidencias" dice lo mismo: ' + V.fi + ' incidencias');
    ok(/en esta seleccion \(carpeta 02_CARPETA_B, usuario Beto\): 0No hay incidencias vinculadas a los documentos de esta seleccion\./.test(S2.diag) && !(S2.acum || []).length && !(S2.neto || []).length &&
       /^Flujos de revision \(0\) - 0 de 3/.test(S2.rev) && !(S2.revDona || []).length && !(S2.revFilas || []).length,
       'usuario Beto + carpeta 02_CARPETA_B (sin documentos suyos): cero incidencias y cero flujos, dicho, sin las graficas de antes');
    ok((S3.acum || [])[0] === S0.acum[0] && S3.rev === S0.rev && S3.diag === S0.diag, '"Limpiar" vuelve a todo');
    ok(new RegExp('en esta seleccion \\(estado de revision EN REVISION\\): ' + NE + '$').test(S4.diag) && (S4.acum || [])[0] === 'Reporte 21/10/26: ' + NE + ' acumuladas' && JSON.stringify((S4.revFilas || []).slice().sort()) === '["Revision 501","Revision 502"]',
       'el estado de revision tambien elige: "EN REVISION" (los archivos con flujo) deja sus ' + NE + ' incidencias y sus 2 flujos');
    ok((S5.acum || [])[0] === S0.acum[0] && S5.rev === S0.rev, '   y "Limpiar" otra vez, todo');
    ok(!V.cap && fs.existsSync(path.join(SALIDA, 'v1.441-incidencias-por-usuario.png')), 'captura: v1.441-incidencias-por-usuario.png' + (V.cap ? ' (' + V.cap + ')' : ''));
  }
  fs.rmSync(datos, { recursive: true, force: true });
  if (fallos) { console.log('\n== ' + fallos + ' FALLOS =='); process.exit(1); }
  console.log('\n== v1.441 EN ORDEN ==');
})();
