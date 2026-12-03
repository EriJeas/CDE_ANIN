/*
 * BATERIA v1.462 — LA EVIDENCIA DE LAS ALERTAS DE ARCHIVOS, LAS EXPORTACIONES EN EL ENLACE COMPARTIDO Y SU FORMATO INSTITUCIONAL.
 *
 * Erick (10/11/2026): «en "Alertas propuestas" cuando la propuesta haga referencia a incidencias me rediriga a las incidencias tal cual lo viene
 * haciendo, pero cuando la propuesta haga referencia a archivos que me lleve, al Estado de flujo de revisión y que se filtre los archivos a los
 * que hace referencia. Además, cuando copie el link a los usuarios les aparezca la opción de exportar html, excel y pdf que tengo como
 * administrador. A los 3 reportes incorporemos la imagen de ANIN que te dejo y darle formato a los 3 para que sea una exportación con formato
 * institucional». Se prueba con un proyecto, archivos, revisiones, incidencias y comunicaciones inventados:
 *   1. lo puro: la calidad de los entregables y las revisiones de ANIN traen sus archivos; las de incidencias, sus incidencias;
 *   2. en un navegador, con el servidor real: «Ver la evidencia» de la calidad de los entregables abre «Estado de flujos de revision» con
 *      solo esos archivos; las exportaciones (HTML, Excel y PDF) con el logo de ANIN y su formato, del administrador y del enlace
 *      compartido (sin la Estimacion de avance); sin errores.
 */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), vm = require('vm'), http = require('http'), cp = require('child_process'), crypto = require('crypto');
let fallos = 0;
const ok = (c, m) => { if (c) console.log('  OK  ' + m); else { console.log('FALLO ' + m); fallos++; } };
const SALIDA = fs.existsSync('/mnt/user-data/outputs') ? '/mnt/user-data/outputs' : os.tmpdir();
const gp = fs.readFileSync('public/js/gestion-portafolio.js', 'utf8'), po = fs.readFileSync('public/js/portal.js', 'utf8'), html = fs.readFileSync('public/portal.html', 'utf8');
const X = require('./public/vendor/xlsx.full.min.js');
const C = { console, Date, Math, JSON, Intl, WeakMap, Map, Set }; vm.createContext(C);
vm.runInContext(require('./reporte-forma').fuentesComunes(['dfDias', 'dfCurvaCalc', 'dfFechaDe', 'dfPlanCurva', 'dfCurvaY', 'dfUbicaIncidencias', 'dfClaveFila', 'dfClaveArchivo', 'dfNormNombre', 'dfSinExt']), C);
vm.runInContext(fs.readFileSync('public/js/relacion-incidencias.js', 'utf8'), C);
vm.runInContext(gp + '\n;this.__M = { gpPortafolio, gpAlertas, gpDocDe, gpSuma, gpAlIncs, gpAlArchs, gpClaveArch, gpImpactoPrepara, riPrepara, RI_REGLAS_BASE };', C);
const M = C.__M;
const HOY = (() => { const t = new Date(); return new Date(t.getTime() - t.getTimezoneOffset() * 60000).toISOString().slice(0, 10); })(), d = (n) => M.gpSuma(HOY, n);
const DATOS = d(-2), e = (n) => M.gpSuma(DATOS, -n);

/* ---- el proyecto de la prueba (el de la v1.460): dos carpetas, cuatro revisiones, incidencias del contratista ---- */
const NOMBRE = '100088-HOSPITAL MODELO';
const fila = (nombre, n1, n2, k, estado, flujoId) => ({ nombre, ruta: n1 + '/' + n2, nivel1: n1, nivel2: n2, nivel3: '', desc: '', estado, flujo: 'Revisión ' + flujoId, flujoId,
  fPrim: d(-30) + 'T10:00:00Z', fUlt: d(-1) + 'T10:00:00Z', quien: 'Ana Ríos', quienUlt: 'Ana Ríos', version: 1, peso: 1, k, p: 0 });
const FILAS = [fila('HM-AR-DR-101.pdf', 'Arquitectura', 'Planos', 'lin-a1', 'Aprobado', '#21'), fila('HM-AR-DR-102.pdf', 'Arquitectura', 'Planos', 'lin-a2', 'Rechazado', '#21'),
  fila('HM-AR-M3-001.rvt', 'Arquitectura', 'Modelos', 'lin-a3', 'Aprobado', '#22'), fila('HM-ES-DR-201.pdf', 'Estructuras', 'Planos', 'lin-e1', 'Rechazado', '#31'),
  fila('HM-ES-DR-202.pdf', 'Estructuras', 'Planos', 'lin-e2', 'Aprobado', '#32')];
const rev = (s, ronda, arch, re) => ({ s, n: 'Revisión ' + s, ronda, e: 'Cerrado', creado: d(-30), fin: d(-25), quien: 'Luis Mora', ini: 'Ana Ríos', arch, ap: arch - re, re, p: 0 });
const REVS = [rev(21, 1, 10, 2), rev(22, 1, 10, 0), rev(31, 1, 6, 5), rev(32, '2+', 4, 3)];
const inc = (n, e0, f, du) => Object.assign({ p: 0, n, e: e0, o: 'Ing. Rosa Díaz', a: 'Consorcio Modelo', f, ti: 'Observación ' + n, d: 'Completar la leyenda de símbolos.', fv: '', fu: d(-3), v: '(sin fecha)', t: 'Arquitectura', c: 'Observación' }, du ? { du } : {});
const INCID = [inc(101, 'Abierto', e(45), 'lin-a1'), inc(102, 'Abierto', e(45), 'lin-a1'), inc(103, 'Pendiente', e(45), 'lin-a2'), inc(104, 'Abierto', e(45), 'lin-a3'), inc(105, 'Abierto', e(45), 'lin-a3'),
  inc(106, 'En curso', e(45), 'lin-a3'), inc(107, 'Abierto', e(5), 'lin-a3'), inc(201, 'Abierto', e(45), 'lin-e1'), inc(202, 'Abierto', e(5), 'lin-e2')];
// las revisiones con ANIN como próxima acción, vencidas (6): las de los flujos 21 y 31
const flu = (s, a, v) => ({ p: 0, s, n: 'Revisión ' + s, e: 'Abierto', a, v, w: 'WF_BIM', f: d(-20) });
const FLUJOS = [21, 31, 41, 42, 43, 44].map(s => flu(s, 'Luis Mora', 'Vencidos'));
const G = () => ({ DF: { filas: FILAS.map(f => Object.assign({}, f)), revs: REVS.map(r => Object.assign({}, r)), proys: [{ id: 'b.p1', nombre: NOMBRE, hub: 'b.h' }], conEstado: true },
  incid: INCID.map(x => Object.assign({}, x)), flujos: FLUJOS.map(x => Object.assign({}, x)), hoy: DATOS, fecha: DATOS + 'T08:00:00Z' });
const K = (n) => FILAS.filter(f => n.includes(f.nombre)).map(M.gpClaveArch).sort().join();

console.log('--- 0. Donde esta ---');
ok(gp.includes("alArch: () => { const al = gpAlertaDe(C, arg); if (al) gpVeArchivos(al); },") && po.includes('function poVeArchivos(claves, nombre) {') && po.includes("PO.cajetin = '4'; PO.ultFaf = 'docs';"),
   '«Ver la evidencia» de las alertas de archivos → «Flujos Autodesk Forma» → «Estado de flujos de revisión», con esos archivos');
ok(po.includes("if (!(PO_ENLACE || PO.esAdmin || (PO.miembro && PO.pestana === 'ax'))) return '';") && po.includes('const base = PO_ENLACE ? poFormaSinEstimacion(poFormaHtmlCompleto()) : poFormaHtmlCompleto();'),
   'el enlace compartido exporta (HTML, Excel y PDF), sin la Estimación de avance');
ok(po.includes('function poInstHtml(h, m, logo, cssExtra) {') && po.includes('async function poExcelInst(X, wbX, m, logo) {') && fs.existsSync('public/img/anin-logo.png') && fs.existsSync('public/vendor/exceljs.min.js') &&
   gp.includes("if (typeof poGuardaExcel === 'function') await poGuardaExcel(XL, wb, nombre + '.xlsx',"), 'formato institucional: el logo de ANIN (public/img/anin-logo.png) y ExcelJS (public/vendor) para el Excel');
ok(/js\/portal\.js\?v=547/.test(html) && /js\/gestion-portafolio\.js\?v=547/.test(html), 'token de cache 547');

console.log('--- 1. Lo puro ---');
{
  const riP = M.riPrepara(M.RI_REGLAS_BASE), D = M.gpDocDe({}), imp = M.gpImpactoPrepara(D.cfg, riP);
  const lista = M.gpPortafolio([{ id: 'b.p1', nombre: NOMBRE, g: G() }], {}, D, HOY, new Set(['luis mora']), { riP, imp }), A = M.gpAlertas(lista, D, HOY), de = (r) => A.find(a => a.regla === r) || {};
  ok(M.gpAlArchs(de('rechazo')).sort().join() === K(['HM-AR-DR-101.pdf', 'HM-AR-DR-102.pdf', 'HM-ES-DR-201.pdf', 'HM-ES-DR-202.pdf']) && !M.gpAlIncs(de('rechazo')).length,
     '«Calidad de los entregables»: sus ARCHIVOS (los rechazados y los de flujos con rechazos: 4), ya no incidencias');
  ok(M.gpAlArchs(de('aninRev')).sort().join() === K(['HM-AR-DR-101.pdf', 'HM-AR-DR-102.pdf', 'HM-ES-DR-201.pdf']) && de('aninRev').accion === 'nada',
     '«ANIN tiene revisiones vencidas»: los archivos de esas revisiones (los flujos 21 y 31: 3)');
  ok(M.gpAlIncs(de('incAnt')).length === 7 && !M.gpAlArchs(de('incAnt')).length, '«sin levantar»: sus incidencias, como antes (7)');
}

(async () => {
  console.log('--- 2. En un navegador ---');
  const datos = fs.mkdtempSync(path.join(os.tmpdir(), 'v462-')), puerto = 49400 + Math.floor(Math.random() * 300);
  fs.mkdirSync(path.join(datos, 'portal-forma'), { recursive: true }); fs.mkdirSync(path.join(datos, 'gestion'), { recursive: true });
  fs.writeFileSync(path.join(datos, 'portal-proyectos.json'), JSON.stringify({ proyectos: [{ id: 'b.p1', nombre: NOMBRE, hub: 'b.h', nube: 'ANIN' }] }));
  fs.writeFileSync(path.join(datos, 'portal-forma', 'b.p1.json'), JSON.stringify(Object.assign(G(), { quien: 'Erick', hub: 'b.h', archivos: FILAS.length, incidencias: INCID.length, completitud: { completo: true } })));
  const ECC = '(ECC) Comunicación del Contratista', CDS = 'CONSTRUCTORA DEL SUR S.A.', ref = (i) => 'HM-EC-CCom-0006' + String(i).padStart(2, '0');
  const rec = (i, est) => ({ pid: 'b.p1', tipo: 'com', ref: ref(i), asunto: 'DEO - HOSPITAL MODELO - Consulta ' + i, de: 'Contratista', contrato: 'ECC', responde: 'ANIN', fecha: d(-20 + i), vence: d(-5 + i),
    estadoAconex: est, origen: 'excel', deNombre: 'Juan Pérez', deOrg: CDS, aconexTipo: ECC, ctoNombre: '40.100 Contratista Principal Hospital Modelo', paraOrg: 'AUTORIDAD NACIONAL DE INFRAESTRUCTURA', para: 'Luis Mora' });
  const doc = {}; [[1, 'Pendiente'], [2, 'Respondido'], [3, 'Vencido'], [4, 'Pendiente']].forEach(([i, s]) => { doc['r:r' + i] = rec(i, s); });
  fs.writeFileSync(path.join(datos, 'gestion', 'gestion-portafolio.json'), JSON.stringify(doc));
  const manana = new Date(Date.now() + 86400000).toISOString().slice(0, 10), H = (c) => crypto.createHash('sha256').update('enlace|' + c).digest('hex');
  fs.writeFileSync(path.join(datos, 'portal-enlaces.json'), JSON.stringify([{ id: 'eN', nombre: 'Enlace con Aconex', vence: manana, huella: H('CODIGO-V462-ENLACE-AAAAAA'), accesos: 0, proyectos: ['b.p1'], ve: { aconex: true } }]));
  const BASE = 'http://127.0.0.1:' + puerto;
  const env = Object.assign({}, process.env, { PORT: String(puerto), DATOS_DIR: datos, HORA_CIERRE: '24', HORA_APERTURA: '0', ADMIN_USER: 'admin', ADMIN_PASS: 'clave-de-prueba', APS_API_BASE: 'http://127.0.0.1:1', PRUEBA_SESION: '1',
    SESSION_SECRET: 'secreto-de-sesion-de-prueba-v462' });
  delete env.GH_TOKEN; delete env.GH_REPO; delete env.VISOR_ACCESO;
  const srv = fs.readFileSync('server.js', 'utf8'), envoltorio = path.join(process.cwd(), '_srv-prueba-v462.js');
  fs.writeFileSync(envoltorio, srv.replace("const API_BASE = 'https://developer.api.autodesk.com';", "const API_BASE = process.env.APS_API_BASE || 'https://developer.api.autodesk.com';"));
  const pr = cp.spawn(process.execPath, [envoltorio], { env, cwd: process.cwd() }); let log = ''; pr.stdout.on('data', t => { log += t; }); pr.stderr.on('data', t => { log += t; });
  const pide = (r) => new Promise((resv) => { const q = http.request({ host: '127.0.0.1', port: puerto, path: r, timeout: 4000 }, (x) => { x.resume(); x.on('end', () => resv(x.statusCode)); }); q.on('error', () => resv(0)); q.on('timeout', () => { q.destroy(); resv(0); }); q.end(); });
  let listo = false; for (let i = 0; i < 80 && !listo; i++) { await new Promise(r => setTimeout(r, 500)); listo = (await pide('/acceso')) === 200; }
  ok(listo, 'el servidor arranca');
  const DESC = path.join(datos, 'desc'); fs.mkdirSync(DESC);
  fs.writeFileSync(path.join(datos, 'conf.json'), JSON.stringify({ B: BASE, SAL: SALIDA, DESC }));
  fs.writeFileSync(path.join(datos, 'v.py'), String.raw`from playwright.sync_api import sync_playwright
import json,sys,os,zipfile,re
C=json.load(open(sys.argv[1])); B=C["B"]; SAL=C["SAL"]; DESC=C["DESC"]
R={"err":[]}
def esp(pg, js, t=20000): pg.wait_for_function(js, timeout=t)
TABLA="(()=>{const z=document.getElementById('dfBiTabla'); if(!z) return null; const filas=[...z.querySelectorAll('table tr')].slice(1).map(r=>(r.cells[0]||{}).innerText||'').filter(Boolean).sort(); const t=(z.innerText.match(/Archivos \\(([^)]*)\\)/)||[])[1]||''; const ch=[...document.querySelectorAll('.chip')].map(c=>c.innerText).find(x=>/^Filtrando:/.test(x))||''; return {filas, t, chip:ch, vis:z.offsetParent!==null, top:Math.round(z.getBoundingClientRect().top), caj:PO.cajetin, pest:PO.pestana, cajOn:(document.querySelector('#pFormaVivo [data-caj].on')||{}).innerText||''}})()"
def baja(pg, sel, nombre):
  with pg.expect_download() as d:
    pg.click(sel)
  ruta=os.path.join(DESC, nombre); d.value.save_as(ruta); return d.value.suggested_filename
def ventana(ctx, pg, sel, pdf=None):
  with ctx.expect_page() as w:
    pg.click(sel)
  p2=w.value; p2.wait_for_load_state(); p2.wait_for_timeout(800)
  out={"titulo":p2.title(), "imprime":"window.print()" in p2.content(), "cab":p2.evaluate("!!document.querySelector('header.aninCab img.aninLogo[src^=\"data:image/png;base64,\"]')")}
  if pdf:
    p2.emulate_media(media="print"); p2.pdf(path=pdf, format="A4", landscape=True, print_background=True, prefer_css_page_size=True)
  p2.close(); return out
def xls(ruta):
  try:
    z=zipfile.ZipFile(ruta); wbx=z.read("xl/workbook.xml").decode("utf8"); st=z.read("xl/styles.xml").decode("utf8")
    return {"hojas":re.findall(r'<sheet [^>]*name="([^"]+)"', wbx), "img":[n for n in z.namelist() if n.startswith("xl/media/")], "azul":"FF17304F" in st.upper(), "rojo":"FFDF0B19" in st.upper()}
  except Exception as ex:
    return {"error":str(ex)}
def captura(ctx, ruta, png, alto=900):
  p3=ctx.new_page(); p3.set_viewport_size({"width":1500,"height":alto}); p3.goto("file://"+ruta); p3.wait_for_timeout(1500); p3.screenshot(path=png); p3.close()
with sync_playwright() as p:
  b=p.chromium.launch()
  ctx=b.new_context(viewport={"width":1600,"height":1000}, device_scale_factor=2, accept_downloads=True)
  ctx.request.post(B+"/api/acceso/admin", data={"usuario":"admin","clave":"clave-de-prueba"})
  ctx.request.post(B+"/api/__prueba/sesion-autodesk", data={"token":"tk-a","nombre":"Erick","portal":True})
  pg=ctx.new_page(); pg.on("pageerror", lambda x: R["err"].append(str(x)[:300])); pg.on("dialog", lambda dl: (R["err"].append("aviso: "+dl.message[:200]), dl.dismiss()))
  pg.goto(B+"/portal.html")
  esp(pg, "typeof gpAbre==='function' && PO.rolLeido===true && PO.portCarga && PO.portCarga.hechos===1", 60000)
  pg.click(".pCard[data-pk='b.p1']"); pg.wait_for_timeout(1200); pg.click("#pPortVer")
  esp(pg, "PO.sel==='b.p1' && PO_FORMA.pid==='b.p1' && PO_FORMA.estado==='listo' && !!document.querySelector('#pTabCont .pExp')", 60000); pg.wait_for_timeout(600)
  R["t0"]=pg.evaluate("PO.cajetin='4'; poCambiaPestana('docs'); 0") or 0
  pg.wait_for_timeout(1200); R["t0"]=pg.evaluate(TABLA)
  # 1. «Alertas propuestas» → «Calidad de los entregables» → «Ver la evidencia»
  pg.evaluate("PO.cajetin='1'; poCambiaPestana('docs')"); pg.wait_for_timeout(500)
  pg.click("#pTabCont .pests [data-pest='ax']"); pg.wait_for_selector("#pAconexCasa #gpVentana.gpDock #gpPests button", timeout=30000); pg.wait_for_timeout(600)
  pg.click("#pAconexCasa #gpPests [data-gpt='alertas']"); pg.wait_for_timeout(700)
  R["al"]=pg.evaluate("[...document.querySelectorAll('#pAconexCasa .gpAl')].map(c=>({t:c.querySelector('.t').innerText, arch:!!c.querySelector('[data-gpa^=\"alArch|\"]'), inc:!!c.querySelector('[data-gpa^=\"alInc|\"]'), tit:((c.querySelector('[data-gpa^=\"alArch|\"],[data-gpa^=\"alInc|\"]')||{}).title||'')}))")
  pg.click("#pAconexCasa .gpAl [data-gpa='alArch|b.p1|rechazo']")
  esp(pg, "PO.pestana==='docs' && PO.cajetin==='4' && !!document.getElementById('dfBiTabla') && document.getElementById('dfBiTabla').offsetParent!==null", 30000); pg.wait_for_timeout(2500)
  R["t1"]=pg.evaluate(TABLA); R["hdr"]=pg.evaluate("Math.round(document.querySelector('body > header').getBoundingClientRect().bottom)")
  try:
    pg.screenshot(path=SAL+"/v1.462-evidencia-archivos.png")
  except Exception as ex:
    R["cap"]=str(ex)
  pg.click("#pQuitarFiltros"); pg.wait_for_timeout(1500); R["t2"]=pg.evaluate(TABLA)
  # 2. exportar «Flujos Autodesk Forma» (administrador): HTML, Excel y PDF con el formato institucional
  pg.evaluate("window.scrollTo(0,0)")
  R["fH"]=baja(pg, "#pTabCont [data-pexp='html']", "forma.html"); R["fX"]=baja(pg, "#pTabCont [data-pexp='xlsx']", "forma.xlsx")
  R["fP"]=ventana(ctx, pg, "#pTabCont [data-pexp='pdf']", os.path.join(DESC, "forma.pdf"))
  # 3. exportar «Aconex»
  pg.click("#pTabCont .pests [data-pest='ax']"); pg.wait_for_selector("#pAconexCasa #gpVentana.gpDock #gpPests button", timeout=30000); pg.wait_for_timeout(600)
  pg.click("#pAconexCasa #gpPests [data-gpt='registro']"); pg.wait_for_timeout(900)
  R["aH"]=baja(pg, "#pTabCont [data-pexp='html']", "aconex.html"); R["aX"]=baja(pg, "#pTabCont [data-pexp='xlsx']", "aconex.xlsx")
  R["aP"]=ventana(ctx, pg, "#pTabCont [data-pexp='pdf']", os.path.join(DESC, "aconex.pdf"))
  R["xf"]=xls(os.path.join(DESC, "forma.xlsx")); R["xa"]=xls(os.path.join(DESC, "aconex.xlsx"))
  try:
    captura(ctx, os.path.join(DESC, "forma.html"), SAL+"/v1.462-html-forma.png"); captura(ctx, os.path.join(DESC, "aconex.html"), SAL+"/v1.462-html-aconex.png")
  except Exception as ex:
    R["cap"]=str(ex)
  # 4. el enlace compartido: exporta lo que deja ver (sin la Estimación de avance)
  cv=b.new_context(viewport={"width":1600,"height":1000}, accept_downloads=True)
  pv=cv.new_page(); pv.on("pageerror", lambda x: R["err"].append("enlace: "+str(x)[:300])); pv.on("dialog", lambda dl: (R["err"].append("enlace, aviso: "+dl.message[:200]), dl.dismiss()))
  pv.goto(B+"/portal/v/CODIGO-V462-ENLACE-AAAAAA"); esp(pv, "typeof PO!=='undefined' && PO.proyectos && PO.proyectos.length>=1 && !!PO.enlace", 60000); pv.wait_for_timeout(1000)
  pv.evaluate("document.querySelector(\"#pLista .proy[data-k='b.p1']\").click()")
  esp(pv, "PO.sel==='b.p1' && PO_FORMA.pid==='b.p1' && PO_FORMA.estado==='listo' && !!document.querySelector('#pFormaVivo .pCajBtns')", 60000); pv.wait_for_timeout(1000)
  R["vF"]=pv.evaluate("[...document.querySelectorAll('#pTabCont .pExp button')].map(b=>b.innerText)")
  try:
    R["vH"]=baja(pv, "#pTabCont [data-pexp='html']", "enl-forma.html")
  except Exception as ex:
    R["err"].append("enlace: HTML de Forma no se descargo: "+str(ex)[:120]); print(json.dumps(R)); sys.exit(0)
  pv.on("console", lambda m: R["err"].append("enlace, consola: "+m.text[:200]) if m.type in ("error","warning") else None)
  try:
    R["vX"]=baja(pv, "#pTabCont [data-pexp='xlsx']", "enl-forma.xlsx")
  except Exception as ex:
    R["err"].append("enlace: Excel de Forma no se descargo: "+str(ex)[:120]); R["dbg"]=pv.evaluate("({x:typeof window.XLSX, e:typeof window.ExcelJS, l:typeof PO.logoP, ej:String(PO.exceljsP)})"); print(json.dumps(R)); sys.exit(0)
  pv.click("#pTabCont .pests [data-pest='ax']"); pv.wait_for_selector("#pAconexCasa #gpPests button", timeout=30000); pv.wait_for_timeout(900)
  R["vA"]=pv.evaluate("[...document.querySelectorAll('#pTabCont .pExp button')].map(b=>b.innerText)")
  R["vAX"]=baja(pv, "#pTabCont [data-pexp='xlsx']", "enl-aconex.xlsx"); R["vAH"]=baja(pv, "#pTabCont [data-pexp='html']", "enl-aconex.html")
  R["xvf"]=xls(os.path.join(DESC, "enl-forma.xlsx")); R["xva"]=xls(os.path.join(DESC, "enl-aconex.xlsx"))
  b.close()
print(json.dumps(R))
`);
  const salida = await new Promise((resv) => { const pp = cp.spawn('python3', [path.join(datos, 'v.py'), path.join(datos, 'conf.json')]); let so = '', se = ''; pp.stdout.on('data', t => { so += t; }); pp.stderr.on('data', t => { se += t; }); pp.on('close', () => resv({ so, se })); });
  let R = null; try { R = JSON.parse(salida.so.trim().split('\n').pop()); } catch (x) { R = null; }
  pr.kill(); try { fs.unlinkSync(envoltorio); } catch (x) {}
  if (R && process.env.V462_DEPURA) { fs.writeFileSync(process.env.V462_DEPURA, JSON.stringify(R, null, 1)); fs.cpSync(DESC, process.env.V462_DEPURA + '-desc', { recursive: true }); }
  if (!R) { ok(false, 'el portal se abrio en el navegador'); console.log(salida.se.slice(-3000), log.slice(-1500)); }
  else {
    const txt = (n) => { try { return fs.readFileSync(path.join(DESC, n), 'utf8'); } catch (x) { return ''; } }, libro = (n) => { try { return X.read(fs.readFileSync(path.join(DESC, n))); } catch (x) { return null; } };
    const al = (re) => R.al.find(a => re.test(a.t)) || {}, todos = FILAS.map(f => f.nombre).sort().join(), cuatro = ['HM-AR-DR-101.pdf', 'HM-AR-DR-102.pdf', 'HM-ES-DR-201.pdf', 'HM-ES-DR-202.pdf'].join();
    ok(!R.err.length, 'sin errores de JavaScript' + (R.err.length ? ': ' + R.err.join(' | ') : ''));
    ok(R.t0 && R.t0.filas.join() === todos, '«Estado de flujos de revisión» muestra sus 5 archivos (' + (R.t0 && R.t0.t) + ')');
    ok(al(/Calidad de los entregables/).arch && /los 4 archivos de esta alerta/.test(al(/Calidad de los entregables/).tit) && al(/sin levantar/).inc && !al(/sin levantar/).arch,
       '«Alertas propuestas»: «Calidad de los entregables» lleva a sus archivos; «sin levantar», a sus incidencias, como antes');
    ok(R.t1 && R.t1.pest === 'docs' && R.t1.caj === '4' && /Estado de flujos de revisi/i.test(R.t1.cajOn) && R.t1.filas.join() === cuatro && /archivos de la alerta «Calidad de los entregables» = 4/.test(R.t1.chip) && R.t1.top >= R.hdr - 2,
       '«Ver la evidencia» → «Estado de flujos de revisión» con SOLO sus 4 archivos (' + (R.t1 && R.t1.t) + '), el aviso «archivos de la alerta …» y la tabla a la vista');
    ok(R.t2 && R.t2.filas.join() === todos && !/archivos de la alerta/.test(R.t2.chip), '   «Quitar filtros» vuelve a los 5');
    const hf = txt('forma.html'), ha = txt('aconex.html'), xf = libro('forma.xlsx'), xa = libro('aconex.xlsx');
    const inst = (h) => /<header class="aninCab"><img class="aninLogo" src="data:image\/png;base64,/.test(h) && /class="aninPie"/.test(h) && /@page\{size:A4 landscape/.test(h) && /counter\(pages\)/.test(h);
    ok(inst(hf) && /Reporte de Flujos Autodesk Forma/.test(hf) && hf.includes(NOMBRE) && /const DF = /.test(hf) && hf.includes('HM-ES-DR-202.pdf') && /html,body\{background:#fff!important/.test(hf),
       'HTML de «Flujos Autodesk Forma»: el logo de ANIN, «Reporte de Flujos Autodesk Forma», el proyecto y la fecha; en claro; con el pie y «Página n de N» al imprimir; el reporte, interactivo');
    ok(inst(ha) && /Reporte de comunicaciones Aconex/.test(ha) && /«Dashboard Aconex»/.test(ha) && /<html lang="es">/.test(ha) && !/<button/.test(ha), 'HTML de «Aconex»: lo mismo (logo, título, proyecto y fecha), en claro y sin botones');
    ok(R.fP.imprime && R.fP.cab && R.aP.imprime && R.aP.cab && fs.existsSync(path.join(DESC, 'forma.pdf')) && fs.existsSync(path.join(DESC, 'aconex.pdf')), 'PDF de los dos: la ventana de imprimir con esa cabecera');
    ok(R.xf.hojas && R.xf.hojas.join() === 'Portada,Resumen,Documentos,Incidencias,Flujos de revisión' && R.xf.img.filter(n => /\.png$/.test(n)).length === 1 && R.xf.azul && R.xf.rojo && xf && X.utils.sheet_to_json(xf.Sheets.Documentos, { header: 1 })[0].slice(0, 3).join() === 'Archivo,Carpeta,Nivel 1' && X.utils.sheet_to_json(xf.Sheets.Documentos, { header: 1 }).length === 6,
       'Excel de «Flujos Autodesk Forma»: «Portada» con el logo, y las hojas de siempre con estilo (azul de ANIN), sus títulos en la primera fila y sus datos (5 archivos)');
    ok(R.xa.hojas && R.xa.hojas[0] === 'Portada' && R.xa.hojas.includes('DATA') && R.xa.img.filter(n => /\.png$/.test(n)).length === 1 && R.xa.azul && xa && X.utils.sheet_to_json(xa.Sheets.DATA, { header: 1 }).length === 5 && /^REPORTE_COM_ECC_100088-HOSPITAL-MODELO_\d{8}\.xlsx$/.test(R.aX),
       'Excel de «Aconex»: «Portada» con el logo y DATA (4 comunicaciones) en el formato del document control, con estilo');
    const hv = txt('enl-forma.html');
    ok(R.vF.join() === 'HTML,Excel,PDF' && R.vA.join() === 'HTML,Excel,PDF' && inst(hv) && /Enlace compartido \(sin la Estimación de avance\)/.test(hv) && /#dfCsZona, #dfMetZona, #dfBiRev, #dfBiKpis, #dfCs, #dfMet\{display:none!important\}/.test(hv),
       'el enlace compartido: «HTML · Excel · PDF» en «Flujos Autodesk Forma» y en «Aconex»; su HTML con el formato institucional y SIN la Estimación de avance');
    ok(R.xvf.hojas && R.xvf.hojas[0] === 'Portada' && R.xva.hojas && R.xva.hojas.includes('DATA') && /^ACONEX_/.test(R.vAH), '   y sus Excel (con su portada) y el HTML de «Aconex»');
    ok(!R.cap && ['evidencia-archivos', 'html-forma', 'html-aconex'].every(n => fs.existsSync(path.join(SALIDA, 'v1.462-' + n + '.png'))), 'capturas: v1.462-evidencia-archivos.png, v1.462-html-forma.png y v1.462-html-aconex.png');
  }
  fs.rmSync(datos, { recursive: true, force: true });
  if (fallos) { console.log('\n== ' + fallos + ' FALLOS =='); process.exit(1); }
  console.log('\n== v1.462 EN ORDEN ==');
})().catch(x => { console.log('FALLO (excepcion): ' + (x && x.stack || x)); process.exit(1); });
