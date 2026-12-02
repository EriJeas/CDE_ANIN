/*
 * BATERIA v1.413 — LAS LINEAS DE TIEMPO DE INCIDENCIAS SIGUEN EL RANGO DE FECHAS DEL TABLERO. Ejecutar: node pruebas-v414.js
 *
 * El caso (Erick, 21/10/2026): en "Estimacion de avance y estado de documentos" puso fechas (14/10/2026 - 21/10/2026) y las
 * graficas "Linea de tiempo de incidencias ACUMULADAS en la carpeta seleccionada" y "Grafico acumulado de incidencias" seguian
 * igual: el rango (dd/mm/aaaa, con "Primera carga" o "Ultima actualizacion") filtraba solo los documentos. Ademas "la grafica
 * (Curva de avance de incidencias) tampoco se actualiza conforme voy actualizando otros graficos". Se comprueba:
 *   - dfRangoInc: con "Primera carga", la fecha de CREACION de cada incidencia; con "Ultima actualizacion", la de su ESTADO;
 *   - en el reporte, las dos lineas de tiempo van de "desde" a "hasta" (la acumulada, con las creadas en el rango; la de
 *     "sin resolver", con el saldo a cada fecha) y lo dicen; el cuadro de incidencias y sus chips tambien siguen el rango;
 *   - "Flujos de trabajo e incidencias" (y su curva) siguen el mismo rango, por la fecha de cada incidencia;
 *   - la "Curva S de diseno" ya no se cae con un rango sin archivos aprobados; "Limpiar" vuelve a como estaba.
 */
const fs = require('fs'), vm = require('vm'), path = require('path'), os = require('os'), cp = require('child_process'), http = require('http');
let fallos = 0;
const ok = (c, m) => { if (c) console.log('  OK  ' + m); else { console.log('FALLO ' + m); fallos++; } };
const srv = fs.readFileSync('server.js', 'utf8'), app = fs.readFileSync('public/js/app.js', 'utf8'), rep = fs.readFileSync('reporte-forma.js', 'utf8'), html = fs.readFileSync('public/portal.html', 'utf8'), idx = fs.readFileSync('public/index.html', 'utf8');
const { declaracion } = require('./reporte-forma');
const SALIDA = fs.existsSync('/mnt/user-data/outputs') ? '/mnt/user-data/outputs' : os.tmpdir();
const cuentaPor = (filas, f) => { const m = {}; for (const x of filas) m[f(x)] = (m[f(x)] || 0) + 1; return m; };

console.log('--- 0. Donde esta cada cosa ---');
ok(app.includes('function dfRangoInc(f) {') && app.includes('const rgo = dfRangoInc(DF.f || {});\n  let incsTodas = incs;') && app.includes("const fin = rgo && rgo.hasta && rgo.hasta < hoy ? rgo.hasta : hoy;") &&
   app.includes('dfClaveArchivo, dfCarpetaElegida, dfFlujoDe, dfFechaEstadoInc, dfRangoInc, dfDosColumnas, dfDocsCarpetaHtml,'),
   'el reporte ("Documentos e incidencias de la carpeta seleccionada"): el rango de fechas del tablero tambien para las incidencias (y viaja con el reporte del portal)');
ok(rep.includes('var rgo = (typeof dfRangoInc === "function") ? dfRangoInc(f) : null, fDoc = rgo ? Object.assign({}, f, { desde: "", hasta: "" }) : f;'),
   '   la seleccion del reporte que sigue "Flujos de trabajo e incidencias": el rango, por la fecha de cada incidencia');
ok(app.includes("(corte.rot || 'Reporte') + ' ' + corte.etq") && app.includes("if (!cal) {\n    DF.csFit = null;"),
   '   el final del eje dice "Hasta dd/mm/aa" y la Curva S ya no se cae sin archivos aprobados en el rango');
const po = fs.readFileSync('public/js/portal.js', 'utf8');
ok(po.includes('function poLazoFlujos(det, inc, fl, Fi, Ff) {') && po.includes('const LZ = poLazoFlujos(det, incTodas, flTodos, Fi, Ff), inc = LZ.inc, fl = LZ.fl, fi = poFiltra(inc, Fi), ff = poFiltra(fl, Ff);') &&
   po.includes("flObj: conFl ? e.flujos : null") && rep.includes('var idN = function (v) { return v == null ? "" : String(v).replace(/^#/, "").trim(); };') && app.includes("m.flOk.has(String(x.s || '').replace(/^#/, ''))"),
   '"Flujos de trabajo e incidencias": los graficos de flujos filtran las incidencias y al reves (por el documento); la seleccion de carpetas ya no deja los flujos en cero ("#501" = 501)');
ok(/<script src="js\/portal\.js\?v=545"><\/script>/.test(html) && /\?v=545/.test(idx) && !/\?v=482/.test(idx + html), 'token de cache 483');

(async () => {
  console.log('--- 1. dfRangoInc (el codigo real) ---');
  const C = { String, RegExp, Object }; vm.createContext(C);
  vm.runInContext(['dfFechaEstadoInc', 'dfRangoInc'].map(n => declaracion(app, n)).join('\n'), C);
  const r1 = C.dfRangoInc({ campo: 'prim', desde: '2026-10-14', hasta: '2026-10-21' }), r2 = C.dfRangoInc({ campo: 'ult', desde: '2026-10-14', hasta: '' });
  const ab = { e: 'Abierto', f: '2026-09-01', fu: '2026-10-15' }, ce = { e: 'Cerrado', f: '2026-09-01', fc: '2026-10-16', fu: '2026-10-17' };
  ok(C.dfRangoInc({ campo: 'prim' }) === null && C.dfRangoInc({ desde: '14/10/2026' }) === null && r1.desde === '2026-10-14' && r1.hasta === '2026-10-21' && !r1.porEstado && r1.fecha(ab) === '2026-09-01' && r1.etq('2026-10-21') === '21/10/26',
     'sin fechas, nada; con "Primera carga", la fecha de creacion de la incidencia');
  ok(r2.porEstado && r2.fecha(ab) === '2026-10-15' && r2.fecha(ce) === '2026-10-16' && r2.hasta === '', 'con "Ultima actualizacion", la de su estado (la ultima actualizacion; si esta cerrada, el cierre)');

  console.log('--- 2. En un navegador: el reporte y "Flujos de trabajo e incidencias" ---');
  // 300 incidencias de junio a octubre de 2026 (creadas cada medio dia), un tercio cerradas de 10 a 30 dias despues
  const E = ['Abierto', 'Cerrado', 'Borrador', 'Cerrado', 'Abierto', 'Pendiente'];
  const incid = Array.from({ length: 300 }, (_, k) => {
    const f = new Date(Date.UTC(2026, 5, 1) + k * 12 * 3600000).toISOString().slice(0, 10), e = E[k % 6];
    const fc = e === 'Cerrado' ? new Date(Date.parse(f) + (10 + k % 21) * 86400000).toISOString().slice(0, 10) : '';
    return { p: 0, e, v: 'En plazo', c: 'Revisores - ANIN', t: 'Revisores', o: ['Ana', 'Beto', 'Ciro'][k % 3], a: 'GHEMET-Diseño', f, n: 1000 + k, ti: 'ANIN-Arquitectura', d: 'Incidencia ' + k, cr: '', im: '', ri: '', di: '',
      fv: '', fc, fu: fc || new Date(Date.parse(f) + 3 * 86400000).toISOString().slice(0, 10), du: ['K1', 'K2', 'K3', ''][k % 4], doc: '' };
  }).filter(x => x.f <= '2026-10-21');
  const DES = '2026-08-03', HAS = '2026-09-14';
  const enR = incid.filter(x => x.f >= DES && x.f <= HAS).length;
  const cerr = (x) => x.e === 'Cerrado' ? ((x.fc || x.fu || x.f) < x.f ? x.f : (x.fc || x.fu || x.f)) : '';
  const saldo = incid.filter(x => x.f <= HAS).length - incid.filter(x => cerr(x) && cerr(x) <= HAS).length;
  const enRu = incid.filter(x => { const d = x.e === 'Cerrado' ? (x.fc || x.fu) : (x.fu || x.f); return d >= DES && d <= HAS; }).length;
  const datos = fs.mkdtempSync(path.join(os.tmpdir(), 'v414-')), inf = path.join(datos, 'informes'), puerto = 42300 + Math.floor(Math.random() * 90);
  fs.mkdirSync(inf, { recursive: true }); fs.mkdirSync(path.join(datos, 'portal-forma'), { recursive: true });
  const NOM = '100017-E.S. SECHURA';
  const archivo = (k, nombre, n1, flujoId, fPrim) => ({ nombre, ruta: n1 + '/' + nombre, nivel1: n1, nivel2: '', nivel3: '', desc: '', estado: flujoId ? 'EN REVISION' : '', flujo: flujoId ? 'Flujo ' + flujoId : '', flujoId,
    fPrim, fUlt: '2026-10-01T10:00:00Z', quien: 'Ana', quienUlt: 'Beto', version: 1, peso: 1000, p: 0, k, tipUrn: 'urn:adsk.wipprod:fs.file:vf.' + k + '?version=1' });
  // (el archivo guarda su flujo como "#501", como el censo real; el flujo, su numero 501)
  const filas = [archivo('K1', '100017-AR-0001.pdf', '01_CARPETA_A', '#501', '2026-07-01T10:00:00Z'), archivo('K2', '100017-AR-0002.pdf', '01_CARPETA_A', '#502', '2026-08-01T10:00:00Z'), archivo('K3', '100017-ES-0001.pdf', '02_CARPETA_B', '', '2026-09-01T10:00:00Z')];
  const flujos = [{ p: 0, e: 'Cerrado', v: 'A tiempo', w: 'Revision ANIN', o: 'Ana', a: '', f: '2026-07-02', n: 'Revision 501', s: 501 }, { p: 0, e: 'Abierto', v: 'A tiempo', w: 'Revision GHEMET', o: 'Ana', a: '', f: '2026-08-02', n: 'Revision 502', s: 502 },
    { p: 0, e: 'Abierto', v: 'Vencido', w: 'Revision GHEMET', o: 'Beto', a: '', f: '2026-09-02', n: 'Revision 503', s: 503 }, { p: 0, e: 'Anulado', v: '(sin fecha)', w: 'Revision ANIN', o: 'Beto', a: '', f: '2026-09-05', n: 'Revision 504', s: 504 }];
  const nDu = cuentaPor(incid, x => x.du), cerrDu = cuentaPor(incid.filter(x => x.e === 'Cerrado'), x => x.du);
  const res0 = { docs: { total: 3, aprobados: 0, porEstado: {}, porCarpeta: {} }, incid: { total: incid.length, porEstado: cuentaPor(incid, x => x.e), porCriticidad: {}, vencidas: 0, criterio: 'criticidad', serieNeta: [], estados: 'forma' }, flujos: { total: 0, porEstado: {}, porPlantilla: {}, vencidos: 0 } };
  fs.writeFileSync(path.join(inf, 'inf-2026-10-21-1745.json'), JSON.stringify({ fecha: '2026-10-21', hora: '17:45', proyectos: [{ id: 'b.p17', nombre: NOM, hub: 'h', resumen: res0 }] }));
  fs.writeFileSync(path.join(datos, 'portal-forma', 'b.p17.json'), JSON.stringify({ DF: { filas, proys: [{ id: 'b.p17', nombre: NOM }], revs: [], conEstado: true }, incid, flujos, hoy: '2026-10-21',
    fecha: '2026-10-21T22:40:00Z', quien: 'Erick', archivos: 3, incidencias: incid.length, chinchetas: 1, estadosForma: 1 }));
  const aps = http.createServer((q, r2) => { r2.writeHead(200, { 'Content-Type': 'application/json' }); r2.end(JSON.stringify({ data: [], included: [], links: {}, results: [] })); });
  await new Promise(r => aps.listen(0, '127.0.0.1', r));
  const env = Object.assign({}, process.env, { PORT: String(puerto), DATOS_DIR: datos, HORA_CIERRE: '24', HORA_APERTURA: '0', ADMIN_USER: 'admin', ADMIN_PASS: 'clave-de-prueba', APS_API_BASE: 'http://127.0.0.1:' + aps.address().port, PRUEBA_SESION: '1' });
  delete env.GH_TOKEN; delete env.GH_REPO; delete env.VISOR_ACCESO;
  const envoltorio = path.join(process.cwd(), '_srv-prueba-v414.js');
  fs.writeFileSync(envoltorio, srv.replace("const API_BASE = 'https://developer.api.autodesk.com';", "const API_BASE = process.env.APS_API_BASE || 'https://developer.api.autodesk.com';"));
  const pr = cp.spawn(process.execPath, [envoltorio], { env, cwd: process.cwd() }); let log = ''; pr.stdout.on('data', t => { log += t; }); pr.stderr.on('data', t => { log += t; });
  const pide = (r) => new Promise((resv) => { const q = http.request({ host: '127.0.0.1', port: puerto, path: r, timeout: 4000 }, (x) => { x.resume(); x.on('end', () => resv(x.statusCode)); }); q.on('error', () => resv(0)); q.on('timeout', () => { q.destroy(); resv(0); }); q.end(); });
  let listo = false; for (let i = 0; i < 80 && !listo; i++) { await new Promise(r => setTimeout(r, 500)); listo = (await pide('/acceso')) === 200; }
  ok(listo, 'el servidor arranca con un analisis de ' + incid.length + ' incidencias (junio a octubre de 2026)');
  fs.writeFileSync(path.join(datos, 'conf.json'), JSON.stringify({ B: 'http://127.0.0.1:' + puerto, SAL: SALIDA, DES, HAS }));
  fs.writeFileSync(path.join(datos, 'v.py'), String.raw`from playwright.sync_api import sync_playwright
import json,sys
C=json.load(open(sys.argv[1])); B=C["B"]; SAL=C["SAL"]
R={"err":[]}
def W(pg, js, t=30000): pg.wait_for_function(js, timeout=t)
KPI="(()=>{const s=[...document.querySelectorAll('.kpi span')].find(s=>/^incidencias \\(de/.test(s.textContent)); return s?+s.parentNode.querySelector('b').textContent.replace(/\\D/g,''):-1})()"
CMAX="(()=>{const c=document.querySelector(\"#pTablero [data-caja='px-i:semana de creación']\"); if(!c) return -1; return Math.max(...[...c.querySelectorAll('svg.linea text.gs[x=\"2\"]')].map(t=>+t.textContent.replace(/\\D/g,'')||0))})()"
LT=r"""(()=>{const caja=(re)=>{const t=[...document.querySelectorAll('#dfRechZona .hint')].find(h=>re.test(h.textContent)); return t?t.parentNode:null};
  const fechas=(c)=>c?[...c.querySelectorAll('svg text')].map(t=>t.textContent.trim()).filter(x=>/^\d\d\/\d\d\/\d\d$/.test(x)).map(x=>'20'+x.slice(6,8)+'-'+x.slice(3,5)+'-'+x.slice(0,2)).sort():[];
  const fin=(c)=>{if(!c) return ''; const t=[...c.querySelectorAll('svg text')].map(t=>t.textContent).find(x=>/^(Hasta|Reporte) /.test(x)); return t||''};
  const a=caja(/^L.nea de tiempo de incidencias ACUMULADAS/), n=caja(/^Gr.fico acumulado de incidencias/);
  const det=[...document.querySelectorAll('#dfRechZona .hint')].find(h=>/^Detalle de incidencias: /.test(h.textContent));
  return {a:fechas(a), aFin:fin(a), n:fechas(n), nFin:fin(n), diag:(document.querySelector('#dfRechZona .hint[style*="margin:0 0 6px"]')||{}).textContent||'',
    nota:([...document.querySelectorAll('#dfRechZona span.hint')].find(x=>/manda el rango/.test(x.textContent))||{}).textContent||'',
    ven:[...document.querySelectorAll('#dfRechZona button[data-incven]')].map(b=>b.style.opacity), det:det?det.textContent:'',
    chips:[...document.querySelectorAll('#dfRechZona button[data-incf^="e|"]')].map(b=>b.textContent), cs:(document.getElementById('dfCsZona')||{}).textContent||''}})()"""
def fechas(pg, d, h, campo="prim"):
  pg.evaluate("(()=>{const c=document.getElementById('dfBiCampo'); c.value='"+campo+"'; c.dispatchEvent(new Event('change')); const d=document.getElementById('dfBiDesde'), h=document.getElementById('dfBiHasta'); d.value='"+d+"'; d.dispatchEvent(new Event('change')); h.value='"+h+"'; h.dispatchEvent(new Event('change'));})()")
  pg.wait_for_timeout(800)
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
  W(pg, "!!document.querySelector('[data-pest=fi]') && typeof window.__repEstado==='function' && !!document.getElementById('dfBiDesde')", 60000); pg.wait_for_timeout(800)
  R["lt0"]=pg.evaluate(LT)
  pg.click("[data-pest='fi']"); W(pg, "!!document.querySelector(\"[data-caja='px-i:semana de creación']\")", 60000); pg.wait_for_timeout(600)
  R["fi0"]=[pg.evaluate(KPI), pg.evaluate(CMAX)]
  pg.click("[data-pest='docs']"); W(pg, "!!document.getElementById('dfBiDesde')", 30000); pg.wait_for_timeout(500)
  # el rango con "Primera carga" (la fecha de creacion de cada incidencia)
  fechas(pg, C["DES"], C["HAS"])
  R["lt1"]=pg.evaluate(LT)
  try:
    pg.click("#pFormaVivo [data-caj='2']"); pg.wait_for_timeout(700)
    pg.wait_for_function("!!document.querySelector('#pPortRep #pAcumDosCaja')", timeout=30000); pg.wait_for_timeout(500)   # v1.447: la 2 es la portada del proyecto: el acumulado y, debajo, el de abiertas y cerradas
    r=pg.evaluate("(()=>{const u=[...document.querySelectorAll('#pPortRep .hint')].find(h=>/^Gr.fico acumulado de incidencias/.test(h.textContent)), t=document.getElementById('pAcumDosCaja'); const a=u.parentNode.getBoundingClientRect(), b=t.getBoundingClientRect(); return {x:Math.max(0,a.left+scrollX-6), y:a.top+scrollY-6, width:Math.min(Math.max(a.width,b.width)+12, innerWidth), height:b.bottom-a.top+12}})()")
    pg.screenshot(path=SAL+"/v1.413-incidencias-con-rango-de-fechas.png", full_page=True, clip=r)
  except Exception as e:
    R["cap"]=str(e)
  # "Flujos de trabajo e incidencias" con el mismo rango
  pg.click("[data-pest='fi']"); W(pg, "!!document.querySelector(\"[data-caja='px-i:semana de creación']\")", 60000); pg.wait_for_timeout(800)
  R["fi1"]=[pg.evaluate(KPI), pg.evaluate(CMAX)]
  pg.click("[data-pest='docs']"); W(pg, "!!document.getElementById('dfBiDesde')", 30000); pg.wait_for_timeout(500)
  # con "Ultima actualizacion" (la de su estado)
  fechas(pg, C["DES"], C["HAS"], "ult")
  R["lt3"]=pg.evaluate(LT)
  # un rango al reves (desde posterior a hasta): se dice, sin graficas rotas
  fechas(pg, C["HAS"], C["DES"])
  R["lt4"]=pg.evaluate(LT); R["lt4m"]=pg.evaluate("[...document.querySelectorAll('#dfRechZona .hint')].filter(h=>/El rango de fechas no tiene dias/.test(h.textContent)).length")
  pg.click("#dfBiLimpiar"); pg.wait_for_timeout(700)
  R["lt2"]=pg.evaluate(LT)
  # FLUJOS <-> INCIDENCIAS, por el documento
  FLK="(()=>{const s=[...document.querySelectorAll('.kpi span')].find(s=>/^flujos de trabajo \\(de/.test(s.textContent)); return s?+s.parentNode.querySelector('b').textContent.replace(/\\D/g,''):-1})()"
  pg.click("[data-pest='fi']"); W(pg, "!!document.querySelector(\"[data-caja='px-i:semana de creación']\")", 60000); pg.wait_for_timeout(600)
  R["l0"]=[pg.evaluate(FLK), pg.evaluate(KPI)]
  pg.click("#pTabGraf g[data-graf='px-f:estado'][data-k='Abierto']"); pg.wait_for_timeout(700)
  R["l1"]=[pg.evaluate(FLK), pg.evaluate(KPI), pg.evaluate(CMAX), pg.evaluate("(document.getElementById('pLazo')||{}).textContent||''"), pg.evaluate("(()=>{const c=[...document.querySelectorAll('#pTabCont .chip')].find(c=>/Filtrando/.test(c.textContent)); return c?c.textContent:''})()")]
  try:
    pg.evaluate("poIzq(true)"); pg.mouse.move(5,995); pg.wait_for_timeout(300)
    r=pg.evaluate("(()=>{const a=document.querySelector('.kpis').getBoundingClientRect(), g=document.querySelector('#pTabGraf .graf') || document.querySelector('.graf'); const gb=g.getBoundingClientRect(); return {x:Math.max(0,gb.left+scrollX-8), y:a.top+scrollY-70, width:Math.min(gb.width+16, innerWidth), height:Math.min(gb.top-a.top+330, 900)}})()")
    pg.screenshot(path=SAL+"/v1.413-flujos-filtran-incidencias.png", full_page=True, clip=r)
  except Exception as e:
    R["cap2"]=str(e)
  pg.click("#pQuitarFiltros"); pg.wait_for_timeout(500)
  pg.click("#pTabGraf g[data-graf='px-i:estado'][data-k='Cerrado']"); pg.wait_for_timeout(700)
  R["l2"]=[pg.evaluate(FLK), pg.evaluate(KPI), pg.evaluate("(document.getElementById('pLazo')||{}).textContent||''")]
  pg.click("#pQuitarFiltros"); pg.wait_for_timeout(500)
  # la seleccion de una carpeta en el reporte: los flujos de sus archivos (antes, el "#" del archivo no coincidia y quedaban en cero)
  pg.click("[data-pest='docs']"); W(pg, "!!document.getElementById('dfBiNivel')", 30000); pg.wait_for_timeout(400)
  pg.evaluate("(()=>{const n=document.getElementById('dfBiNivel'); n.value='01_CARPETA_A'; n.dispatchEvent(new Event('change'));})()"); pg.wait_for_timeout(800)
  pg.click("[data-pest='fi']"); W(pg, "!!document.querySelector(\"[data-caja='px-i:semana de creación']\")", 60000); pg.wait_for_timeout(600)
  R["l3"]=[pg.evaluate(FLK), pg.evaluate(KPI)]
  b.close()
print(json.dumps(R))
`);
  const salida = await new Promise((resv) => { const pp = cp.spawn('python3', [path.join(datos, 'v.py'), path.join(datos, 'conf.json')]); let so = '', se = ''; pp.stdout.on('data', t => { so += t; }); pp.stderr.on('data', t => { se += t; }); pp.on('close', () => resv({ so, se })); });
  let B = null; try { B = JSON.parse(salida.so.trim().split('\n').pop()); } catch (e) { B = null; }
  pr.kill(); aps.close(); try { fs.unlinkSync(envoltorio); } catch (e) {}
  // (los flujos de la carpeta A: 501 y 502; la incidencia sin documento o en un archivo sin flujo no entra al elegir flujos)
  if (!B) { ok(false, 'el portal se abrio en el navegador'); console.log(salida.se.slice(-2500), log.slice(-1500)); }
  else {
    ok(!B.err.length, 'sin errores de JavaScript (la Curva S ya no se cae con un rango sin archivos aprobados)' + (B.err.length ? ': ' + B.err.join(' | ') : ''));
    const L0 = B.lt0 || {}, L1 = B.lt1 || {}, L2 = B.lt2 || {}, L3 = B.lt3 || {}, N = incid.length;
    ok(L0.a.length && L0.a[0] < DES && L0.aFin === 'Reporte 21/10/26: ' + N + ' acumuladas' && /^Reporte 21\/10\/26/.test(L0.nFin) && B.fi0[0] === N && B.fi0[1] === N,
       'sin fechas, como antes: la linea de tiempo de ' + L0.a[0] + ' al corte ("' + L0.aFin + '"); "Flujos de trabajo e incidencias" con las ' + B.fi0[0]);
    ok(L1.a.length && L1.a[0] >= DES && L1.a[L1.a.length - 1] <= HAS && L1.aFin === 'Hasta 14/09/26: ' + enR + ' acumuladas' && /creadas entre 03\/08\/26 y 14\/09\/26: \d+/.test(L1.diag) &&
       /manda el rango de fechas del tablero: 03\/08\/26 . 14\/09\/26 \(por la fecha de creacion\)/.test(L1.nota) && L1.ven.length === 5 && L1.ven.every(o => o === '0.45'),
       'CON FECHAS (03/08/26 - 14/09/26, "Primera carga"): "Linea de tiempo de incidencias ACUMULADAS" de ' + L1.a[0] + ' a ' + L1.a[L1.a.length - 1] + ', termina en "' + L1.aFin + '" (las creadas en el rango); la ventana de tiempo dice que manda el rango');
    ok(L1.n.length && L1.n[0] >= DES && L1.n[L1.n.length - 1] <= HAS && L1.nFin === 'Hasta 14/09/26: ' + saldo + ' sin resolver',
       '   "Grafico acumulado de incidencias" de ' + L1.n[0] + ' a ' + L1.n[L1.n.length - 1] + ', con el saldo a esa fecha ("' + L1.nFin + '", contando las creadas antes)');
    const chE = Object.fromEntries((L1.chips || []).map(t => { const m = /^(.*) \((\d+)\)$/.exec(t); return m ? [m[1], +m[2]] : [t, -1]; }));
    const porE = cuentaPor(incid.filter(x => x.f >= DES && x.f <= HAS), x => x.e);
    ok(new RegExp('^Detalle de incidencias: ' + enR + ' de ' + enR).test(L1.det) && Object.entries(porE).every(([k, n]) => chE[k] === n),
       '   el cuadro de incidencias (' + enR + ') y los chips de estado (' + Object.entries(chE).map(([k, n]) => k + ' ' + n).join(', ') + ') tambien siguen el rango');
    ok(B.fi1[0] === enR && B.fi1[1] === enR, '"FLUJOS DE TRABAJO E INCIDENCIAS" con el mismo rango: ' + B.fi1[0] + ' incidencias y la "Curva de avance de incidencias" llega a ' + B.fi1[1] + ' (las creadas en el rango)');
    ok(/con su estado actualizado entre 03\/08\/26 y 14\/09\/26: (\d+)/.test(L3.diag) && +/con su estado actualizado entre 03\/08\/26 y 14\/09\/26: (\d+)/.exec(L3.diag)[1] === enRu && /\(por la actualizacion de estado\)/.test(L3.nota),
       'con "Ultima actualizacion": las incidencias con su estado actualizado en el rango (' + enRu + ')');
    const L4 = B.lt4 || {};
    ok(/el rango esta al reves/.test(L4.diag) && B.lt4m === 2 && !L4.a.length && !L4.n.length, 'un rango al reves (14/09 - 03/08): lo dice y las dos graficas explican que no tiene dias (sin graficas rotas)');
    ok(JSON.stringify(L2.a) === JSON.stringify(L0.a) && L2.aFin === L0.aFin && L2.nFin === L0.nFin && !L2.nota && L2.ven.every(o => !o), '"Limpiar" vuelve a como estaba');
    ok(!B.cap && fs.existsSync(path.join(SALIDA, 'v1.413-incidencias-con-rango-de-fechas.png')), 'captura: v1.413-incidencias-con-rango-de-fechas.png' + (B.cap ? ' (' + B.cap + ')' : ''));
    console.log('--- 3. Flujos <-> incidencias, por el documento ---');
    ok(B.l0[0] === 4 && B.l0[1] === N, 'sin filtros: 4 flujos y ' + N + ' incidencias');
    ok(B.l1[0] === 2 && B.l1[1] === nDu.K2 && B.l1[2] === nDu.K2 && /quedan las incidencias de los documentos de esos flujos/.test(B.l1[3]) && /Filtrando: flujos · estado = Abierto/.test(B.l1[4]),
       '"ESTADO DE FLUJOS DE TRABAJO" -> Abierto (2 flujos): quedan las ' + B.l1[1] + ' incidencias del documento que esta en un flujo abierto, y la "Curva de avance de incidencias" llega a ' + B.l1[2]);
    ok(B.l2[1] === cuentaPor(incid, x => x.e).Cerrado && B.l2[0] === ['K1', 'K2'].filter(k => cerrDu[k]).length && /quedan los flujos de sus documentos/.test(B.l2[2]),
       '"ESTADO DE INCIDENCIAS" -> Cerrado (' + B.l2[1] + '): quedan ' + B.l2[0] + ' flujo(s), los de los documentos de esas incidencias');
    ok(B.l3[0] === 2 && B.l3[1] === nDu.K1 + nDu.K2, 'la carpeta 01_CARPETA_A elegida en el reporte: sus ' + B.l3[0] + ' flujos (antes, cero: el archivo guarda "#501" y el flujo 501) y sus ' + B.l3[1] + ' incidencias');
    ok(!B.cap2 && fs.existsSync(path.join(SALIDA, 'v1.413-flujos-filtran-incidencias.png')), 'captura: v1.413-flujos-filtran-incidencias.png' + (B.cap2 ? ' (' + B.cap2 + ')' : ''));
  }
  fs.rmSync(datos, { recursive: true, force: true });
  if (fallos) { console.log('\n== ' + fallos + ' FALLOS =='); process.exit(1); }
  console.log('\n== v1.413 EN ORDEN ==');
})();
