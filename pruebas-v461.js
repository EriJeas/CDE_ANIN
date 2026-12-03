/*
 * BATERIA v1.461 — LA CARPETA DE LOS EXCEL DE ACONEX ES DE CADA PROYECTO, Y «ACTUALIZAR» TRAE LOS EXCEL NUEVOS.
 *
 * Erick (10/11/2026): «cuando coloco la carpeta para un proyecto esta se replica para todos y si la elimino en un proyecto, se elimina para
 * todos, esto es grave ya que cada proyecto debe tener su propia carpeta, … necesito que me permitas mediante un botón actualizar y que al
 * hacerlo reconozca los archivos excel nuevos para que agregue cada excel nuevo conforme mi DC los vaya agregando». Se prueba en un
 * navegador, con el servidor real, dos proyectos y dos carpetas de mentira (en el almacenamiento privado del navegador, que da el mismo
 * acceso a una carpeta que el selector de carpetas):
 *   - cada proyecto con su carpeta; la de uno no aparece en el otro; quitarla en uno no la quita en el otro;
 *   - si la carpeta parece de otro proyecto, se avisa antes de importar;
 *   - «Actualizar» vuelve a leer la carpeta y lleva a «Revisar e importar» solo los Excel nuevos; si no hay, dice «Al día»;
 *   - al volver a abrir la pagina, cada proyecto recuerda el nombre de su carpeta; «Actualizar» la pide una vez y trae solo los nuevos; sin errores.
 */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), http = require('http'), cp = require('child_process');
let fallos = 0;
const ok = (c, m) => { if (c) console.log('  OK  ' + m); else { console.log('FALLO ' + m); fallos++; } };
const SALIDA = fs.existsSync('/mnt/user-data/outputs') ? '/mnt/user-data/outputs' : os.tmpdir();
const gp = fs.readFileSync('public/js/gestion-portafolio.js', 'utf8'), html = fs.readFileSync('public/portal.html', 'utf8');
const X = require('./public/vendor/xlsx.full.min.js');
global.poBarras = () => ''; global.poCab = (t) => t; global.poDona = () => '';
const M = require('./public/js/gestion-portafolio.js');

// los reportes del document control de mentira: tres del Hospital Modelo (uno llega despues) y uno del Hospital Prueba
const CAB = M.GP_DC_COLS.slice(), ANIN = 'AUTORIDAD NACIONAL DE INFRAESTRUCTURA';
const T = { com: '(ECC) Comunicación del Contratista', re: 'Retroalimentación' };
const fila = (ecc, hosp, tipo, ref, para, est) => ['', ecc, tipo, ref, 'DEO - ' + hosp + ' - Consulta ' + ref.slice(-3), '07-nov-2026', '08-nov-2026', 'Ana Ríos', ANIN, 'Luis Mora', para, est];
const EM = '40.100 Contratista Principal Salud Hospital Modelo', EP = '40.200 Contratista Principal Salud Hospital Prueba', CDS = 'CONSTRUCTORA DEL SUR S.A.', CNO = 'CONSTRUCTORA DEL NORTE S.A.';
const m = (ref, est) => fila(EM, 'HOSPITAL MODELO', T.com, ref, ANIN, est), q = (ref, est) => fila(EP, 'HOSPITAL PRUEBA', T.com, ref, ANIN, est);
const REP = {
  A: { dir: '30.900-HOSPITAL MODELO', sub: 'NOVIEMBRE', arch: { 'REPORTE_COM_HOSPITAL MODELO_12112026.xlsx': [m('HM-EC-CCom-000401', 'Pendiente'), m('HM-EC-CCom-000402', 'Pendiente')],
    'REPORTE_COM_HOSPITAL MODELO_19112026.xlsx': [m('HM-EC-CCom-000401', 'Vencido'), m('HM-EC-CCom-000403', 'Pendiente')] },
    luego: { 'REPORTE_COM_HOSPITAL MODELO_26112026.xlsx': [m('HM-EC-CCom-000403', 'Vencido'), m('HM-EC-CCom-000404', 'Pendiente')] },
    despues: { 'REPORTE_COM_HOSPITAL MODELO_03122026.xlsx': [m('HM-EC-CCom-000404', 'Vencido'), m('HM-EC-CCom-000405', 'Pendiente')] } },
  B: { dir: '30.901-HOSPITAL PRUEBA', sub: 'NOVIEMBRE', arch: { 'REPORTE_COM_HOSPITAL PRUEBA_12112026.xlsx': [q('HP-EC-CCom-000501', 'Pendiente'), q('HP-EC-CCom-000502', 'Vencido')] } }
};
void CDS; void CNO;
const libro = (filas) => { const wb = X.utils.book_new(); X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet([CAB].concat(filas)), 'DATA CONT'); return Buffer.from(X.write(wb, { type: 'buffer', bookType: 'xlsx' })).toString('base64'); };
const B64 = {}; for (const r of Object.values(REP)) for (const g of [r.arch, r.luego || {}, r.despues || {}]) for (const [n, f] of Object.entries(g)) B64[n] = libro(f);

console.log('--- 0. Donde esta ---');
ok(gp.includes('function gpLocK() { return (GP.reg && GP.reg.pid) || \'*\'; }') && gp.includes('(GP.locs || (GP.locs = {}))[k] = E;') && gp.includes('function gpLocRecuerda(k, raiz) {') && gp.includes('async function gpLocNuevos') === false && gp.includes('function gpLocNuevos(E) {') && !/GP\.loc\b(?!s)/.test(gp),
   'la carpeta es de cada proyecto (dentro de un proyecto, la suya; con «Todos los proyectos», otra aparte); su nombre se recuerda en este navegador');
ok(gp.includes("regCarpAct: () => gpLocAbre(C, true),") && gp.includes('<button data-gpa="regCarpAct"') && gp.includes('<button data-gpcp="act"') && gp.includes('<button data-gpcp="olvida"'),
   '«↻ Actualizar» en la barra del registro y en la ventana de la carpeta; «Quitar la carpeta de este proyecto» en la ventana');
ok(/js\/gestion-portafolio\.js\?v=547/.test(html), 'token de cache 547');

(async () => {
  console.log('--- 1. En un navegador ---');
  const datos = fs.mkdtempSync(path.join(os.tmpdir(), 'v461-')), puerto = 49000 + Math.floor(Math.random() * 300);
  fs.mkdirSync(path.join(datos, 'portal-forma'), { recursive: true }); fs.mkdirSync(path.join(datos, 'gestion'), { recursive: true });
  const PRO = [{ id: 'b.p1', nombre: '100088-HOSPITAL MODELO' }, { id: 'b.p2', nombre: '100099-HOSPITAL PRUEBA' }], HOY = new Date().toISOString().slice(0, 10);
  fs.writeFileSync(path.join(datos, 'portal-proyectos.json'), JSON.stringify({ proyectos: PRO.map(p => ({ id: p.id, nombre: p.nombre, hub: 'b.h', nube: 'ANIN' })) }));
  for (const p of PRO) fs.writeFileSync(path.join(datos, 'portal-forma', p.id + '.json'), JSON.stringify({ DF: { filas: [{ nombre: 'D.pdf', ruta: 'A', nivel1: 'A', nivel2: '', nivel3: '', desc: '', estado: 'Aprobado', flujo: '', flujoId: '', fPrim: HOY + 'T10:00:00Z', fUlt: HOY + 'T10:00:00Z', quien: 'Ana Ríos', quienUlt: 'Ana Ríos', version: 1, peso: 1, k: 'k1', p: 0 }],
    revs: [], proys: [{ id: p.id, nombre: p.nombre, hub: 'b.h' }], conEstado: true }, incid: [], flujos: [], hoy: HOY, fecha: HOY + 'T08:00:00Z', quien: 'Erick', hub: 'b.h', archivos: 1, incidencias: 0, completitud: { completo: true } }));
  fs.writeFileSync(path.join(datos, 'gestion', 'gestion-portafolio.json'), JSON.stringify({}));
  const BASE = 'http://127.0.0.1:' + puerto;
  const env = Object.assign({}, process.env, { PORT: String(puerto), DATOS_DIR: datos, HORA_CIERRE: '24', HORA_APERTURA: '0', ADMIN_USER: 'admin', ADMIN_PASS: 'clave-de-prueba', APS_API_BASE: 'http://127.0.0.1:1', PRUEBA_SESION: '1',
    SESSION_SECRET: 'secreto-de-sesion-de-prueba-v461' });
  delete env.GH_TOKEN; delete env.GH_REPO; delete env.VISOR_ACCESO;
  const srv = fs.readFileSync('server.js', 'utf8'), envoltorio = path.join(process.cwd(), '_srv-prueba-v461.js');
  fs.writeFileSync(envoltorio, srv.replace("const API_BASE = 'https://developer.api.autodesk.com';", "const API_BASE = process.env.APS_API_BASE || 'https://developer.api.autodesk.com';"));
  const pr = cp.spawn(process.execPath, [envoltorio], { env, cwd: process.cwd() }); let log = ''; pr.stdout.on('data', t => { log += t; }); pr.stderr.on('data', t => { log += t; });
  const pide = (r) => new Promise((resv) => { const qq = http.request({ host: '127.0.0.1', port: puerto, path: r, timeout: 4000 }, (x) => { x.resume(); x.on('end', () => resv(x.statusCode)); }); qq.on('error', () => resv(0)); qq.on('timeout', () => { qq.destroy(); resv(0); }); qq.end(); });
  let listo = false; for (let i = 0; i < 80 && !listo; i++) { await new Promise(r => setTimeout(r, 500)); listo = (await pide('/acceso')) === 200; }
  ok(listo, 'el servidor arranca');
  fs.writeFileSync(path.join(datos, 'conf.json'), JSON.stringify({ B: BASE, SAL: SALIDA, REP, B64 }));
  fs.writeFileSync(path.join(datos, 'v.py'), String.raw`from playwright.sync_api import sync_playwright
import json,sys
C=json.load(open(sys.argv[1])); B=C["B"]; SAL=C["SAL"]; REP=C["REP"]; B64=C["B64"]
R={"err":[]}
def esp(pg, js, t=20000): pg.wait_for_function(js, timeout=t)
BTN="(()=>{const b=document.querySelector(\"#pAconexCasa [data-gpa='regCarpeta']\"); const a=document.querySelector(\"#pAconexCasa [data-gpa='regCarpAct']\"); return (b?b.innerText.trim():'-')+'|'+(a?a.innerText.trim():'')})()"
VENT="(()=>{const v=document.getElementById('gpCarpVent'); if(!v) return null; return {cab:(v.querySelector('.gpBar .hint')||{}).innerText||'', ojo:[...v.querySelectorAll('.gpAviso.gpMal')].map(x=>x.innerText).join('|'), aviso:[...v.querySelectorAll('.gpAviso:not(.gpMal)')].map(x=>x.innerText).join('|'), arch:[...v.querySelectorAll('[data-gpcpx]')].filter(x=>x.getAttribute('data-gpcpx')!=='*').length, act:!!v.querySelector('[data-gpcp=\"act\"]'), olv:!!v.querySelector('[data-gpcp=\"olvida\"]')}})()"
LOC="gpCargasLista(gpCalcula()).filter(g=>/^loc\\./.test(g.archivoId||'')&&!g.quitada&&(g.ids||[]).length).map(g=>g.archivo).sort().join('|')"
ESCRIBE="async ([d0, s0, n0, b64]) => { const r = await navigator.storage.getDirectory(); const d = await r.getDirectoryHandle(d0, {create:true}); const s = await d.getDirectoryHandle(s0, {create:true}); const fh = await s.getFileHandle(n0, {create:true}); const w = await fh.createWritable(); const bin = Uint8Array.from(atob(b64), c=>c.charCodeAt(0)); await w.write(bin); await w.close(); return bin.length; }"
def escribe(pg, k, grupo):
  for n in REP[k][grupo]:
    pg.evaluate(ESCRIBE, [REP[k]["dir"], REP[k]["sub"], n, B64[n]])
def leida(pg, pid):
  esp(pg, "(()=>{const E=(GP.locs||{})['%s']; return !!E && E.leidos===E.total && !!document.getElementById('gpCarpVent')})()" % pid, 30000); pg.wait_for_timeout(400)
def ir(pg, pid):
  if pg.evaluate("!!PO.sel"):
    pg.click("#pPortVolver"); esp(pg, "!PO.sel", 20000); pg.wait_for_timeout(800)
  pg.click(".pCard[data-pk='%s']" % pid); pg.wait_for_timeout(1200); pg.click("#pPortVer")
  esp(pg, "PO.sel==='%s' && PO_FORMA.pid==='%s' && PO_FORMA.estado==='listo'" % (pid, pid), 60000); pg.wait_for_timeout(500)
  pg.click("#pTabCont .pests [data-pest='ax']"); pg.wait_for_selector("#pAconexCasa #gpVentana.gpDock #gpPests button", timeout=30000); pg.wait_for_timeout(500)
  pg.click("#pAconexCasa #gpPests [data-gpt='registro']"); pg.wait_for_selector("#pAconexCasa [data-gpa='regCarpeta']", timeout=20000); pg.wait_for_timeout(400)
def importa(pg):
  pg.wait_for_selector(".gpModal #gpImpCnt", timeout=30000); pg.wait_for_timeout(300)
  pg.click(".gpModal .gpMp .gpPrim"); esp(pg, "!document.querySelector('.gpModal')", 30000); pg.wait_for_timeout(700)
def cierra(pg):
  pg.click("#gpCarpVent .gpMp button:not(.gpPrim)"); esp(pg, "!document.getElementById('gpCarpVent')", 10000); pg.wait_for_timeout(300)
with sync_playwright() as p:
  b=p.chromium.launch()
  ctx=b.new_context(viewport={"width":1700,"height":1000}, device_scale_factor=2)
  # (el selector de carpetas del navegador: da la carpeta pedida del almacenamiento privado, el mismo tipo de acceso)
  ctx.add_init_script("window.showDirectoryPicker = async () => { window.__picks = (window.__picks || 0) + 1; return (await navigator.storage.getDirectory()).getDirectoryHandle(window.__dirElegir); };")
  ctx.request.post(B+"/api/acceso/admin", data={"usuario":"admin","clave":"clave-de-prueba"})
  ctx.request.post(B+"/api/__prueba/sesion-autodesk", data={"token":"tk-a","nombre":"Erick","portal":True})
  pg=ctx.new_page(); pg.on("pageerror", lambda x: R["err"].append(str(x)[:300]))
  pg.goto(B+"/portal.html")
  esp(pg, "typeof gpAbre==='function' && PO.rolLeido===true && PO.portCarga && PO.portCarga.hechos===2", 60000)
  escribe(pg, "A", "arch"); escribe(pg, "B", "arch")
  # 1. Hospital Modelo: sin carpeta; se elige la suya y se cargan sus dos Excel
  ir(pg, "b.p1"); R["s0"]=pg.evaluate(BTN)
  pg.evaluate("window.__dirElegir=%s" % json.dumps(REP["A"]["dir"]))
  pg.click("#pAconexCasa [data-gpa='regCarpeta']"); leida(pg, "b.p1")
  R["v1"]=pg.evaluate(VENT)
  try:
    pg.locator("#gpCarpVent").screenshot(path=SAL+"/v1.461-carpeta-del-proyecto.png")
  except Exception as ex:
    R["cap"]=str(ex)
  pg.click("#gpCarpVent [data-gpcp='todos']"); importa(pg)
  R["l1"]=pg.evaluate(LOC); R["s1"]=pg.evaluate(BTN)
  # 2. Hospital Prueba: NO tiene la carpeta del otro; si se elige la del otro, el aviso; luego la suya
  ir(pg, "b.p2"); R["s2"]=pg.evaluate(BTN)
  pg.click("#pAconexCasa [data-gpa='regCarpeta']"); leida(pg, "b.p2")
  R["v2"]=pg.evaluate(VENT)
  pg.evaluate("window.__dirElegir=%s" % json.dumps(REP["B"]["dir"]))
  pg.click("#gpCarpVent [data-gpcp='otra']"); pg.wait_for_timeout(500); leida(pg, "b.p2")
  R["v3"]=pg.evaluate(VENT); cierra(pg); R["s3"]=pg.evaluate(BTN)
  # 3. de vuelta en el Hospital Modelo: su carpeta; quitar la del Hospital Prueba no toca la del Modelo
  ir(pg, "b.p1"); R["s4"]=pg.evaluate(BTN)
  ir(pg, "b.p2"); pg.click("#pAconexCasa [data-gpa='regCarpeta']"); pg.wait_for_selector("#gpCarpVent [data-gpcp='olvida']", timeout=20000)
  pg.click("#gpCarpVent [data-gpcp='olvida']"); esp(pg, "!document.getElementById('gpCarpVent')", 10000); pg.wait_for_timeout(600)
  R["s5"]=pg.evaluate(BTN); R["mapa"]=pg.evaluate("Object.keys(JSON.parse(localStorage.getItem('gpCarpetaProy')||'{}')).sort().join()")
  ir(pg, "b.p1"); R["s6"]=pg.evaluate(BTN)
  # 4. «Actualizar»: el document control agrega un Excel; se lee de nuevo y solo ese va a «Revisar e importar»
  escribe(pg, "A", "luego")
  pg.click("#pAconexCasa [data-gpa='regCarpAct']")
  pg.wait_for_selector(".gpModal #gpImpCnt", timeout=30000)
  R["u1"]=pg.evaluate("(document.querySelector('.gpModal .gpCab')||{}).innerText||''")
  importa(pg); R["l2"]=pg.evaluate(LOC)
  pg.click("#pAconexCasa [data-gpa='regCarpAct']"); leida(pg, "b.p1"); esp(pg, "!!document.querySelector('#gpCarpVent .gpAviso:not(.gpMal)')", 15000)
  R["u2"]=pg.evaluate(VENT); cierra(pg)
  R["p4"]=pg.evaluate("window.__picks||0")
  # 5. al volver a abrir la pagina: cada proyecto recuerda el nombre de su carpeta; «Actualizar» la pide una vez y trae solo los nuevos
  pg.reload(); esp(pg, "typeof gpAbre==='function' && PO.rolLeido===true && PO.portCarga && PO.portCarga.hechos===2", 60000)
  pg.evaluate("window.__picks=0; window.__dirElegir=%s" % json.dumps(REP["A"]["dir"]))
  ir(pg, "b.p2"); R["s7"]=pg.evaluate(BTN)
  ir(pg, "b.p1"); R["s8"]=pg.evaluate(BTN)
  try:
    pg.locator("#pAconexCasa #gpCuerpo .gpBar").first.screenshot(path=SAL+"/v1.461-barra-del-registro.png")
  except Exception as ex:
    R["cap"]=str(ex)
  escribe(pg, "A", "despues")
  pg.click("#pAconexCasa [data-gpa='regCarpAct']")
  pg.wait_for_selector(".gpModal #gpImpCnt", timeout=30000)
  R["u3"]={"picks":pg.evaluate("window.__picks||0"), "cab":pg.evaluate("(document.querySelector('.gpModal .gpCab')||{}).innerText||''")}
  importa(pg); R["l3"]=pg.evaluate(LOC)
  b.close()
print(json.dumps(R))
`);
  const salida = await new Promise((resv) => { const pp = cp.spawn('python3', [path.join(datos, 'v.py'), path.join(datos, 'conf.json')]); let so = '', se = ''; pp.stdout.on('data', t => { so += t; }); pp.stderr.on('data', t => { se += t; }); pp.on('close', () => resv({ so, se })); });
  let R = null; try { R = JSON.parse(salida.so.trim().split('\n').pop()); } catch (x) { R = null; }
  pr.kill(); try { fs.unlinkSync(envoltorio); } catch (x) {}
  if (R && process.env.V461_DEPURA) fs.writeFileSync(process.env.V461_DEPURA, JSON.stringify(R, null, 1));
  if (!R) { ok(false, 'el portal se abrio en el navegador'); console.log(salida.se.slice(-3000), log.slice(-1500)); }
  else {
    const A = REP.A, Bp = REP.B, n12 = 'REPORTE_COM_HOSPITAL MODELO_12112026.xlsx', n19 = 'REPORTE_COM_HOSPITAL MODELO_19112026.xlsx', n26 = 'REPORTE_COM_HOSPITAL MODELO_26112026.xlsx', n03 = 'REPORTE_COM_HOSPITAL MODELO_03122026.xlsx';
    const conNombre = (s, d) => s === 'Importar carpeta «' + d + '»|↻ Actualizar', sin = (s) => s === 'Importar carpeta|';
    ok(!R.err.length, 'sin errores de JavaScript' + (R.err.length ? ': ' + R.err.join(' | ') : ''));
    ok(sin(R.s0) && R.v1 && /^Carpeta de 100088-HOSPITAL MODELO: 30\.900-HOSPITAL MODELO · un proyecto/.test(R.v1.cab) && R.v1.arch === 2 && !R.v1.ojo && R.v1.act && R.v1.olv && R.l1 === [n12, n19].join('|') && conNombre(R.s1, A.dir),
       'Hospital Modelo: elige SU carpeta (la ventana dice de qué proyecto es, con «↻ Actualizar» y «Quitar la carpeta de este proyecto»), carga sus 2 Excel y la barra queda «Importar carpeta «' + A.dir + '»» · «↻ Actualizar»');
    ok(sin(R.s2), 'Hospital Prueba NO tiene la carpeta del Hospital Modelo (antes se repetía en todos los proyectos): «' + R.s2 + '»');
    ok(R.v2 && /«30\.900-HOSPITAL MODELO» parece de 100088-HOSPITAL MODELO, no de este proyecto \(100099-HOSPITAL PRUEBA\)/.test(R.v2.ojo),
       '   si en el Hospital Prueba se elige la carpeta del Modelo, se avisa antes de importar («parece de 100088-HOSPITAL MODELO, no de este proyecto»)');
    ok(R.v3 && /^Carpeta de 100099-HOSPITAL PRUEBA: 30\.901-HOSPITAL PRUEBA/.test(R.v3.cab) && R.v3.arch === 1 && !R.v3.ojo && conNombre(R.s3, Bp.dir), '   con la suya, sin aviso: «Importar carpeta «' + Bp.dir + '»»');
    ok(conNombre(R.s4, A.dir), 'de vuelta en el Hospital Modelo, su carpeta sigue: «' + R.s4.split('|')[0] + '»');
    ok(sin(R.s5) && R.mapa === 'b.p1' && conNombre(R.s6, A.dir), '«Quitar la carpeta de este proyecto» en el Hospital Prueba no quita la del Hospital Modelo');
    ok(/1 Excel de Aconex/.test(R.u1) && R.l2 === [n12, n19, n26].join('|') && R.p4 === 3, '«↻ Actualizar»: con un Excel nuevo en la carpeta, solo ese va a «Revisar e importar» (' + R.u1.split('\n')[0].slice(0, 80) + ') y queda en el registro, sin volver a pedir la carpeta');
    ok(R.u2 && /^Al día: la carpeta no tiene Excel de Aconex nuevos \(3 ya están en el registro\)/.test(R.u2.aviso), '   sin Excel nuevos: «' + (R.u2 && R.u2.aviso || '').slice(0, 80) + '…»');
    ok(sin(R.s7) && conNombre(R.s8, A.dir), 'al volver a abrir la página, cada proyecto recuerda el nombre de la suya (el Prueba, ninguna)');
    ok(R.u3.picks === 1 && /1 Excel de Aconex/.test(R.u3.cab) && R.l3 === [n03, n12, n19, n26].join('|'), '   y «↻ Actualizar» la pide una vez y trae solo el Excel nuevo');
    ok(!R.cap && ['carpeta-del-proyecto', 'barra-del-registro'].every(n => fs.existsSync(path.join(SALIDA, 'v1.461-' + n + '.png'))), 'capturas: v1.461-carpeta-del-proyecto.png y v1.461-barra-del-registro.png');
  }
  fs.rmSync(datos, { recursive: true, force: true });
  if (fallos) { console.log('\n== ' + fallos + ' FALLOS =='); process.exit(1); }
  console.log('\n== v1.461 EN ORDEN ==');
})().catch(x => { console.log('FALLO (excepcion): ' + (x && x.stack || x)); process.exit(1); });
