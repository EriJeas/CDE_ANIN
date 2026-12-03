/*
 * BATERIA v1.452 — EL ENLACE COMPARTIDO CON «FLUJOS AUTODESK FORMA» Y «ACONEX» (v1.453: LA ESTIMACION, SIEMPRE BLOQUEADA); EL REPORTE QUE SE VE EN EL REGISTRO;
 * EXPORTAR LOS REPORTES DEL PROYECTO EN HTML, EXCEL Y PDF.
 *
 * Erick (9/11/2026): «todo lo vinculado a ambas opciones sea visible cuando comparto el link»; «necesito que el reporte de la imagen 2 sólo
 * se cargue info del excel que corresponda a la última fecha, sin embargo para las gráficas de la imagen 3 si necesito que se carguen todas
 * ... dame una opción en el visor que me permita elegir que excel es el que quiero que se vea su reporte»; «dame la opción de exportar los
 * reportes ... en formatos html, excel y pdf». Se prueba (proyectos, comunicaciones, personas y numeros inventados):
 *   1. lo puro: el reporte que se ve (el ultimo de cada proyecto, una fecha, todo el registro; sin las excluidas); el enlace del servidor
 *      (lo de la gestion que ve: solo sus proyectos);
 *   2. en un navegador, con el servidor real: el selector «Reporte» (la tabla, los graficos y el resumen con ese reporte y su estado; el
 *      avance igual); «Cargar todos (para las graficas)»; exportar «Aconex» (Excel con AVANCE POR REPORTE, HTML y PDF) y «Flujos Autodesk
 *      Forma» (Excel con sus hojas, HTML y PDF); los enlaces: lo que ve cada uno (la casilla «Aconex»), el enlace con «Aconex» (en solo
 *      lectura, solo sus proyectos, sin escribir ni exportar; la estimacion, bloqueada: v1.453) y el de antes (como estaba, hasta marcar
 *      su casilla); sin errores. (v1.453: la estimacion siempre bloqueada en el enlace, mas en pruebas-v453.js)
 */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process'), http = require('http'), crypto = require('crypto');
let fallos = 0;
const ok = (c, m) => { if (c) console.log('  OK  ' + m); else { console.log('FALLO ' + m); fallos++; } };
const srv = fs.readFileSync('server.js', 'utf8'), gp = fs.readFileSync('public/js/gestion-portafolio.js', 'utf8'), po = fs.readFileSync('public/js/portal.js', 'utf8'), html = fs.readFileSync('public/portal.html', 'utf8');
const SALIDA = fs.existsSync('/mnt/user-data/outputs') ? '/mnt/user-data/outputs' : os.tmpdir();
global.poBarras = () => ''; global.poCab = () => '';
const M = require('./public/js/gestion-portafolio.js'), GS = require('./gestion-servidor.js'), X = require('./public/vendor/xlsx.full.min.js');

console.log('--- 0. Donde esta cada cosa ---');
ok(gp.includes("'<select data-gpf=\"regPid\">' + gpProyOpciones(C, S.pid, 'Todos los proyectos') + '</select>' + gpRepSelector(C, S) +") && gp.includes('data-gpcp="todos"'),
   'el selector «Reporte», junto al de proyecto en la barra del registro; «Cargar todos (para las gráficas)» en la ventana de la carpeta');
ok(po.includes("Portafolio</button>' + poExportaBotones() + '</div>'") && po.includes('function poExporta(tipo, p) {'), '«Exportar: HTML · Excel · PDF», junto a las pestañas del proyecto');
ok(!po.includes('pEnVeEst') && po.includes('id="pEnVeAx" checked') && srv.includes("app.post('/api/portal-enlaces/:id/ve'") && fs.readFileSync('gestion-servidor.js', 'utf8').includes("app.get('/api/enlace/gestion'"),
   'en la ventana de enlaces: «Ve también: Aconex» (al crear y en cada enlace; v1.453: la estimación no va en el enlace); el servidor da «Aconex» al enlace que lo incluye');
ok(/js\/gestion-portafolio\.js\?v=548/.test(html) && !/portal\\\/v\\\/\/\.test\(location\.pathname\)\) return; \['js\/gestion-comun/.test(html), 'token de cache 548; la gestión también se carga en el enlace compartido');

console.log('--- 1. Lo puro ---');
{
  const car = (archivo, fecha, g) => ({ t: 10, archivo, archivoId: 'loc.' + archivo, reporte: { fecha, g } });
  const D = { excluidas: new Map([['b.p1|hm-8', { estado: 'excluida' }]]), cargas: {
    a: car('a', '2026-10-02', [['b.p1', 'Pendiente', 'T', ['HM-1', 'HM-2'], 'ECC'], ['b.p1', 'Respondido', 'T', ['HM-5'], 'ECC']]),
    b: car('b', '2026-10-09', [['b.p1', 'Vencido', 'T', ['HM-2', 'HM-8'], 'ECC'], ['b.p1', 'Pendiente', 'T', ['HM-4'], 'ECC']]),
    c: car('c', '2026-10-05', [['b.p2', 'Pendiente', 'T', ['OT-1'], 'ECC']]) } };
  const k = (rv) => rv ? [...rv.items.keys()].sort().join() + ' ' + JSON.stringify(rv.fechas) : 'null';
  ok(k(M.gpRepVista(D, 'b.p1', 'ultimo')) === 'b.p1|hm-2,b.p1|hm-4 {"b.p1":"2026-10-09"}' && M.gpRepVista(D, 'b.p1', 'ultimo').items.get('b.p1|hm-2').e === 'Vencido',
     'el reporte que se ve: el último del proyecto, con el estado que decía (sin las excluidas por ser de otro proyecto)');
  ok(k(M.gpRepVista(D, 'b.p1', 'f:2026-10-02')) === 'b.p1|hm-1,b.p1|hm-2,b.p1|hm-5 {"b.p1":"2026-10-02"}' && M.gpRepVista(D, 'b.p1', 'todo') === null && k(M.gpRepVista(D, 'b.p1', 'f:2026-01-01')) === k(M.gpRepVista(D, 'b.p1', '')),
     '   el de una fecha; todo el registro (null); una fecha que no tiene, su último');
  ok(k(M.gpRepVista(D, '', 'ultimo')) === 'b.p1|hm-2,b.p1|hm-4,b.p2|ot-1 {"b.p1":"2026-10-09","b.p2":"2026-10-05"}' && M.gpRepVista({ cargas: {} }, '', 'ultimo') === null &&
     M.gpRepFechas(D, 'b.p1').join() === '2026-10-09,2026-10-02' && M.gpRepFechas(D, '').length === 3,
     '   en el portafolio, el último de cada proyecto; sin reportes guardados, todo el registro; las fechas para elegir, de la más reciente a la más antigua');
  const doc = { 'r:r1': { pid: 'b.p1', ref: 'A' }, 'r:r2': { pid: 'b.p2', ref: 'B' }, 'a:x1': { pid: 'b.p2', texto: 'acuerdo' }, 'al:b.p1|regla': { motivo: 'x' }, 'al:b.p2|regla': { motivo: 'y' },
    'ca:c1': { t: 1, pids: ['b.p1', 'b.p2'], agregados: ['r1', 'r2'], reporte: { fecha: '2026-10-02', g: [['b.p1', 'Pendiente', 'T', ['A'], 'ECC'], ['b.p2', 'Pendiente', 'T', ['B'], 'ECC']] } },
    'ca:c2': { t: 1, pids: ['b.p2'], agregados: ['r2'] }, 'ex:x1': { pid: 'b.p2', ref: 'B', estado: 'excluida' }, 'p:b.p2': { nota: 'z' }, 'cfg': { a: 1 } };
  const E = GS.gsPublicoEnlace(doc, ['b.p1']);
  ok(Object.keys(E).sort().join() === 'al:b.p1|regla,ca:c1,cfg,r:r1' && E['ca:c1'].pids.join() === 'b.p1' && E['ca:c1'].reporte.g.length === 1 && E['ca:c1'].nAgr === 2 && !E['ca:c1'].agregados && Object.keys(GS.gsPublicoEnlace(doc, null)).length === 10,
     'el servidor, para el enlace que incluye «Aconex»: solo lo de sus proyectos (registros, alertas, decisiones, la parte de las cargas que los toca y su reporte); con todos los proyectos, todo');
}

(async () => {
  console.log('--- 2. En un navegador ---');
  const datos = fs.mkdtempSync(path.join(os.tmpdir(), 'v452-')), puerto = 49500 + Math.floor(Math.random() * 400);
  fs.mkdirSync(path.join(datos, 'portal-forma'), { recursive: true }); fs.mkdirSync(path.join(datos, 'gestion'), { recursive: true });
  const PRO = [{ id: 'b.p1', nombre: '100022-HOSPITAL MODELO', hub: 'b.h' }, { id: 'b.p2', nombre: '100099-OBRA DEL SUR', hub: 'b.h' }];
  fs.writeFileSync(path.join(datos, 'portal-proyectos.json'), JSON.stringify({ proyectos: PRO.map(p => ({ id: p.id, nombre: p.nombre, hub: 'b.h', nube: 'ANIN' })) }));
  const HOY = new Date().toISOString().slice(0, 10);
  for (const p of PRO) {
    const filas = [], incid = [], flujos = [];
    for (let n = 0; n < 6; n++) filas.push({ nombre: 'DOC-' + n + '.pdf', ruta: '01 ESTUDIO/SUB' + (n % 2), nivel1: '01 ESTUDIO', nivel2: 'SUB' + (n % 2), nivel3: '', desc: '', estado: ['Aprobado', 'En revision', 'Rechazado'][n % 3], flujo: n < 2 ? 'Flujo ' + (n + 1) : '', flujoId: n < 2 ? '#' + (n + 1) : '',
      fPrim: '2026-0' + (1 + n) + '-10T10:00:00Z', fUlt: '2026-09-0' + (1 + n) + 'T10:00:00Z', quien: 'Ana', quienUlt: 'Beto', version: 1, peso: 1000, k: 'K' + n, p: 0 });
    for (let n = 0; n < 4; n++) incid.push({ p: 0, e: n % 2 ? 'Cerrado' : 'Abierto', v: 'En plazo', c: 'Plantilla A', t: 'Revisores - ANIN', o: 'Ana', a: 'Consultor', f: '2026-07-0' + (1 + n), n: n + 1, ti: 'Incidencia ' + (n + 1), d: 'descripción ' + n,
      cr: ['Crítica', 'Moderada'][n % 2], im: '', ri: '', di: 'ARQ', fv: '', fc: n % 2 ? '2026-08-01' : '', fu: '2026-10-25', du: '', doc: 'DOC-' + n + '.pdf' });
    for (let s = 1; s <= 2; s++) flujos.push({ p: 0, e: s % 2 ? 'Aprobado' : 'En revisión', w: 'WF_BIM', f: '2026-05-0' + s, v: 'En plazo', n: 'Flujo ' + s, s });
    fs.writeFileSync(path.join(datos, 'portal-forma', p.id + '.json'), JSON.stringify({ DF: { filas, proys: [p], revs: [], conEstado: true }, incid, flujos, hoy: HOY, fecha: HOY + 'T08:00:00Z', quien: 'Erick', hub: 'b.h', archivos: filas.length, incidencias: incid.length, completitud: { completo: true } }));
  }
  const ECC = '(ECC) Comunicación del Contratista', CDS = 'CONSTRUCTORA DEL SUR S.A.';
  const ref = (i) => 'HM-EC-CCom-0000' + String(i).padStart(2, '0');
  const rec = (i, est, o) => Object.assign({ pid: 'b.p1', tipo: 'com', ref: ref(i), asunto: 'DEO - HOSPITAL MODELO - Consulta ' + i, de: 'Contratista', contrato: 'ECC', responde: 'ANIN', fecha: '2026-09-' + String(10 + i).padStart(2, '0'),
    vence: '2026-10-' + String(10 + i).padStart(2, '0'), estadoAconex: est, origen: 'excel', deNombre: 'Juan Pérez', deOrg: CDS, aconexTipo: ECC, ctoNombre: '40.100 Contratista Principal Hospital Modelo', paraOrg: 'AUTORIDAD NACIONAL DE INFRAESTRUCTURA', para: 'Rosa Díaz', por: 'Erick', cuando: 1000 + i }, o || {});
  const doc = {};
  [[1, 'Pendiente'], [2, 'Respondido'], [3, 'Vencido'], [4, 'Pendiente'], [5, 'Respondido'], [6, 'Pendiente'], [7, 'Vencido'], [8, 'Pendiente']].forEach(([i, e]) => { doc['r:r' + i] = rec(i, e); });
  doc['r:r20'] = rec(20, 'Pendiente', { pid: 'b.p2', ref: 'OS-EC-CCom-000020', asunto: 'DEO - OBRA DEL SUR - Consulta' });
  const carga = (id, archivo, fecha, g) => { doc['ca:' + id] = { t: 2000, origen: 'excel', archivo, archivoId: 'loc.' + id, agregados: [], actualizados: [], ctos: [], pids: ['b.p1'], por: 'Erick', cuando: 2000, reporte: { fecha, filas: 9, g } }; };
  carga('caR1', 'REPORTE_COM_HM-02102026.xlsx', '2026-10-02', [['b.p1', 'Pendiente', ECC, [ref(1), ref(2), ref(7)], 'ECC'], ['b.p1', 'Vencido', ECC, [ref(3)], 'ECC'], ['b.p1', 'Respondido', ECC, [ref(5)], 'ECC']]);
  carga('caR2', 'REPORTE_COM_HM-09102026.xlsx', '2026-10-09', [['b.p1', 'Pendiente', ECC, [ref(2), ref(4), ref(8)], 'ECC'], ['b.p1', 'Vencido', ECC, [ref(3), ref(7)], 'ECC']]);
  fs.writeFileSync(path.join(datos, 'gestion', 'gestion-portafolio.json'), JSON.stringify(doc));
  const manana = new Date(Date.now() + 86400000).toISOString().slice(0, 10), H = (c) => crypto.createHash('sha256').update('enlace|' + c).digest('hex');
  fs.writeFileSync(path.join(datos, 'portal-enlaces.json'), JSON.stringify([{ id: 'eV', nombre: 'Enlace de antes', vence: manana, huella: H('CODIGO-V452-VIEJO-BBBBBB'), accesos: 0 },
    { id: 'eN', nombre: 'Enlace nuevo', vence: manana, huella: H('CODIGO-V452-NUEVO-AAAAAA'), accesos: 0, proyectos: ['b.p1'], ve: { estimacion: true, aconex: true } }]));
  const BASE = 'http://127.0.0.1:' + puerto;
  const env = Object.assign({}, process.env, { PORT: String(puerto), DATOS_DIR: datos, HORA_CIERRE: '24', HORA_APERTURA: '0', ADMIN_USER: 'admin', ADMIN_PASS: 'clave-de-prueba', APS_API_BASE: 'http://127.0.0.1:1', PRUEBA_SESION: '1',
    SESSION_SECRET: 'secreto-de-sesion-de-prueba-v452' });
  delete env.GH_TOKEN; delete env.GH_REPO; delete env.VISOR_ACCESO;
  const envoltorio = path.join(process.cwd(), '_srv-prueba-v452.js');
  fs.writeFileSync(envoltorio, srv.replace("const API_BASE = 'https://developer.api.autodesk.com';", "const API_BASE = process.env.APS_API_BASE || 'https://developer.api.autodesk.com';"));
  const pr = cp.spawn(process.execPath, [envoltorio], { env, cwd: process.cwd() }); let log = ''; pr.stdout.on('data', t => { log += t; }); pr.stderr.on('data', t => { log += t; });
  const pide = (r) => new Promise((resv) => { const q = http.request({ host: '127.0.0.1', port: puerto, path: r, timeout: 4000 }, (x) => { x.resume(); x.on('end', () => resv(x.statusCode)); }); q.on('error', () => resv(0)); q.on('timeout', () => { q.destroy(); resv(0); }); q.end(); });
  let listo = false; for (let i = 0; i < 80 && !listo; i++) { await new Promise(r => setTimeout(r, 500)); listo = (await pide('/acceso')) === 200; }
  ok(listo, 'el servidor arranca');
  const DESC = path.join(datos, 'desc'); fs.mkdirSync(DESC);
  fs.writeFileSync(path.join(datos, 'conf.json'), JSON.stringify({ B: BASE, SAL: SALIDA, DESC }));
  fs.writeFileSync(path.join(datos, 'v.py'), String.raw`from playwright.sync_api import sync_playwright
import json,sys,os
C=json.load(open(sys.argv[1])); B=C["B"]; SAL=C["SAL"]; DESC=C["DESC"]
R={"err":[]}
def esp(pg, js, t=20000): pg.wait_for_function(js, timeout=t)
def clic(pg, sel):
  pg.click(sel); pg.wait_for_timeout(400)
TABLA=r"""(()=>{const ts=[...document.querySelectorAll('#pAconexCasa table.gpT')]; const t=ts.find(x=>/No\. de correo/.test(x.querySelector('tr').innerText)); if(!t) return null; const cab=[...t.querySelector('tr').children].map(c=>c.innerText.trim());
 const iR=cab.findIndex(c=>/No\. de correo/.test(c)), iE=cab.findIndex(c=>/^Estatus/.test(c)); const filas=[...t.querySelectorAll('tr')].slice(1).map(r=>[...r.children].map(c=>c.innerText.trim()));
 const piv=document.querySelector('#pAconexCasa .caja[data-caja="gp-pvo"]'); const tot=piv?[...piv.querySelectorAll('tr')].pop().innerText.trim().split(/\s+/).pop():'';
 return {refs:filas.map(f=>f[iR]), est:Object.fromEntries(filas.map(f=>[f[iR],f[iE]])), tot, ve:(document.querySelector('#pAconexCasa .gpRepVe')||{}).innerText||'', sel:(document.querySelector('#pAconexCasa [data-gpf="regVerRep"]')||{}).value||'',
  ops:[...document.querySelectorAll('#pAconexCasa [data-gpf="regVerRep"] option')].map(o=>o.textContent), kpi:[...document.querySelectorAll('#pAconexCasa .gpAvance .gpKpi b')].map(b=>+b.innerText)}})()"""
def baja(pg, sel, nombre):
  with pg.expect_download() as d:
    pg.click(sel)
  ruta=os.path.join(DESC, nombre); d.value.save_as(ruta); return d.value.suggested_filename
def ventana(ctx, pg, sel):
  with ctx.expect_page() as w:
    pg.click(sel)
  p2=w.value; p2.wait_for_load_state(); p2.wait_for_timeout(500)
  out={"titulo":p2.title(), "imprime":"window.print()" in p2.content(), "svg":p2.evaluate("document.querySelectorAll('svg').length")}
  p2.close(); return out
with sync_playwright() as p:
  b=p.chromium.launch()
  ctx=b.new_context(viewport={"width":1600,"height":1000}, accept_downloads=True)
  ctx.request.post(B+"/api/acceso/admin", data={"usuario":"admin","clave":"clave-de-prueba"})
  ctx.request.post(B+"/api/__prueba/sesion-autodesk", data={"token":"tk-a","nombre":"Erick","portal":True})
  pg=ctx.new_page(); pg.on("pageerror", lambda x: R["err"].append("admin: "+str(x)[:300]))
  pg.goto(B+"/portal.html")
  esp(pg, "typeof gpAbre==='function' && PO.rolLeido===true && PO.portCarga && PO.portCarga.hechos===2", 60000)
  pg.click(".pCard[data-pk='b.p1']"); pg.wait_for_timeout(1200); pg.click("#pPortVer")
  esp(pg, "PO.sel==='b.p1' && PO_FORMA.pid==='b.p1' && PO_FORMA.estado==='listo' && !!PO_FORMA.datos && !!document.querySelector('#pTabCont .pExp')", 60000); pg.wait_for_timeout(800)
  R["expF"]=pg.evaluate("[...document.querySelectorAll('#pTabCont .pExp button')].map(b=>b.innerText)"); R["expFt"]=pg.inner_text("#pTabCont .pExp .sub")
  # exportar «Flujos Autodesk Forma»
  R["fX"]=baja(pg, "#pTabCont [data-pexp='xlsx']", "forma.xlsx"); R["fH"]=baja(pg, "#pTabCont [data-pexp='html']", "forma.html"); R["fP"]=ventana(ctx, pg, "#pTabCont [data-pexp='pdf']")
  # «Aconex»: el registro con el reporte que se ve
  pg.click("#pTabCont .pests [data-pest='ax']"); pg.wait_for_selector("#pAconexCasa #gpVentana.gpDock table.gpT", timeout=30000); pg.wait_for_timeout(700)
  R["expA"]=pg.inner_text("#pTabCont .pExp .sub")
  R["t0"]=pg.evaluate(TABLA)
  pg.select_option("#pAconexCasa [data-gpf='regVerRep']", "f:2026-10-02"); pg.wait_for_timeout(500); R["t1"]=pg.evaluate(TABLA)
  pg.select_option("#pAconexCasa [data-gpf='regVerRep']", "todo"); pg.wait_for_timeout(500); R["t2"]=pg.evaluate(TABLA)
  pg.select_option("#pAconexCasa [data-gpf='regVerRep']", "ultimo"); pg.wait_for_timeout(500)
  try:
    pg.locator("#pAconexCasa #gpVentana").screenshot(path=SAL+"/v1.452-reporte-que-se-ve.png")
  except Exception as e:
    R["cap1"]=str(e)
  # exportar «Aconex»
  R["aX"]=baja(pg, "#pTabCont [data-pexp='xlsx']", "aconex.xlsx"); R["aH"]=baja(pg, "#pTabCont [data-pexp='html']", "aconex.html"); R["aP"]=ventana(ctx, pg, "#pTabCont [data-pexp='pdf']")
  try:
    pg.locator("#pTabCont .pTabFila").screenshot(path=SAL+"/v1.452-exportar.png")
  except Exception as e:
    R["cap2"]=str(e)
  # la ventana de enlaces: lo que ve cada uno
  pg.evaluate("poEnlacesAbre()"); pg.wait_for_selector("#pEnlacesV table.tabla", timeout=10000); pg.wait_for_timeout(300)
  R["enl"]=pg.evaluate("({nuevo:[!!document.getElementById('pEnVeEst'), !!document.getElementById('pEnVeAx').checked], filas:[...document.querySelectorAll('#pEnlacesV table.tabla tr')].slice(1).map(r=>({n:r.children[0].innerText, ve:[...r.querySelectorAll('[data-en-ve]')].map(i=>i.getAttribute('data-en-vek')+':'+i.checked)}))})")
  try:
    pg.locator("#pEnlacesV").screenshot(path=SAL+"/v1.452-enlaces-que-ve.png")
  except Exception as e:
    R["cap3"]=str(e)
  # ---- el enlace nuevo: todo, en solo lectura y solo su proyecto ----
  cv=b.new_context(viewport={"width":1600,"height":1000})
  pv=cv.new_page(); pv.on("pageerror", lambda x: R["err"].append("enlace: "+str(x)[:300]))
  pv.goto(B+"/portal/v/CODIGO-V452-NUEVO-AAAAAA"); esp(pv, "typeof PO!=='undefined' && PO.proyectos && PO.proyectos.length>=1 && !!PO.enlace", 60000); pv.wait_for_timeout(1200)
  R["vProys"]=pv.evaluate("PO.proyectos.map(p=>p.id)"); R["vVe"]=pv.evaluate("PO.enlace.ve")
  pv.evaluate("document.querySelector(\"#pLista .proy[data-k='b.p1']\").click()")
  esp(pv, "PO.sel==='b.p1' && PO_FORMA.pid==='b.p1' && PO_FORMA.estado==='listo' && !!document.querySelector('#pFormaVivo .pCajBtns')", 60000); pv.wait_for_timeout(1500)
  R["vTabs"]=pv.evaluate("[...document.querySelectorAll('#pTabCont .pests button')].map(b=>b.innerText)")
  R["vEst"]=pv.evaluate("(()=>{const b=document.querySelector('#pFormaVivo [data-caj=\"1\"]'); return {dis:!!(b&&b.disabled), modo:document.getElementById('pFormaVivo').classList.contains('modo-enlace'), exp:!!document.querySelector('#pTabCont .pExp')}})()")
  pv.click("#pTabCont .pests [data-pest='ax']"); pv.wait_for_selector("#pAconexCasa #gpVentana.gpDock table.gpT", timeout=30000); pv.wait_for_timeout(800)
  R["vT"]=pv.evaluate(TABLA)
  R["vRO"]=pv.evaluate("(()=>{const vis=(s)=>{const e=document.querySelector('#pAconexCasa '+s); return !!e && getComputedStyle(e).display!=='none';}; return {solo:GP.soloLectura, nuevo:vis('[data-gpa=\"regNuevo\"]'), imp:vis('[data-gpa=\"regImporta\"]'), carp:vis('[data-gpa=\"regCarpeta\"]'), xls:vis('[data-gpa=\"regExcel\"]'), cargas:vis('[data-gpa=\"regCargas\"]'), otros:Object.values(GP.doc).some(v=>v&&v.pid==='b.p2')}})()")
  pv.evaluate("(()=>{const b=document.querySelector('#pAconexCasa [data-gpa^=\"regEdita|\"]'); if(b) b.click();})()"); pv.wait_for_timeout(500)
  R["vForm"]=pv.evaluate("(()=>{const m=[...document.querySelectorAll('.gpModal')].pop(); if(!m) return null; return {t:m.querySelector('.gpCab b').innerText, dis:[...m.querySelectorAll('.gpFrm input, .gpFrm select, .gpFrm textarea')].every(x=>x.disabled), bot:[...m.querySelectorAll('.gpMp button')].map(b=>b.innerText)}})()")
  pv.evaluate("document.querySelectorAll('.gpModal').forEach(m=>m.remove())")
  R["vAPI"]=pv.evaluate("(async()=>{const g=await fetch('/api/gestion/guardar',{method:'POST',credentials:'include',headers:{'Content-Type':'application/json'},body:JSON.stringify({clase:'r',id:'rX',item:{asunto:'x'}})}); const l=await fetch('/api/enlace/gestion',{credentials:'include'}); const j=await l.json(); return {guardar:g.status, leer:l.status, solo:j.soloLectura, n:Object.keys(j.doc).filter(k=>/^r:/.test(k)).length}})()")
  try:
    pv.locator("#pTabCaja").screenshot(path=SAL+"/v1.452-enlace-con-aconex.png")
  except Exception as e:
    R["cap4"]=str(e)
  # ---- el enlace de antes: como estaba ----
  co=b.new_context(viewport={"width":1600,"height":1000})
  pc=co.new_page(); pc.on("pageerror", lambda x: R["err"].append("enlace viejo: "+str(x)[:300]))
  pc.goto(B+"/portal/v/CODIGO-V452-VIEJO-BBBBBB"); esp(pc, "typeof PO!=='undefined' && PO.proyectos && PO.proyectos.length===2 && !!PO.enlace", 60000); pc.wait_for_timeout(1200)
  pc.evaluate("document.querySelector(\"#pLista .proy[data-k='b.p1']\").click()")
  esp(pc, "PO.sel==='b.p1' && PO_FORMA.pid==='b.p1' && PO_FORMA.estado==='listo' && !!document.querySelector('#pFormaVivo .pCajBtns')", 60000); pc.wait_for_timeout(1500)
  R["oTabs"]=pc.evaluate("[...document.querySelectorAll('#pTabCont .pests button')].map(b=>b.innerText)")
  R["oEst"]=pc.evaluate("(()=>{const b=document.querySelector('#pFormaVivo [data-caj=\"1\"]'); return {dis:!!(b&&b.disabled), modo:document.getElementById('pFormaVivo').classList.contains('modo-enlace')}})()")
  R["oAPI"]=pc.evaluate("(async()=>{const l=await fetch('/api/enlace/gestion',{credentials:'include'}); return l.status})()")
  # el administrador marca «Aconex» en el enlace de antes
  pg.click("#pEnlacesV tr:has-text('Enlace de antes') [data-en-vek='aconex']"); pg.wait_for_timeout(800)
  R["enl2"]=pg.evaluate("(async()=>{const r=await fetch('/api/portal-enlaces',{credentials:'include'}); const j=await r.json(); return j.enlaces.map(e=>e.nombre+':'+e.ve.aconex+':'+('estimacion' in e.ve))})()")
  pc.reload(); esp(pc, "typeof PO!=='undefined' && PO.proyectos && PO.proyectos.length===2 && !!PO.enlace", 60000); pc.wait_for_timeout(1200)
  pc.evaluate("document.querySelector(\"#pLista .proy[data-k='b.p1']\").click()")
  esp(pc, "PO.sel==='b.p1' && PO_FORMA.pid==='b.p1' && PO_FORMA.estado==='listo' && !!document.querySelector('#pFormaVivo .pCajBtns')", 60000); pc.wait_for_timeout(1500)
  R["oTabs2"]=pc.evaluate("[...document.querySelectorAll('#pTabCont .pests button')].map(b=>b.innerText)")
  b.close()
print(json.dumps(R))
`);
  const salida = await new Promise((resv) => { const pp = cp.spawn('python3', [path.join(datos, 'v.py'), path.join(datos, 'conf.json')]); let so = '', se = ''; pp.stdout.on('data', t => { so += t; }); pp.stderr.on('data', t => { se += t; }); pp.on('close', () => resv({ so, se })); });
  let B = null; try { B = JSON.parse(salida.so.trim().split('\n').pop()); } catch (e) { B = null; }
  pr.kill(); try { fs.unlinkSync(envoltorio); } catch (e) {}
  if (B && process.env.V452_DEPURA) fs.writeFileSync(process.env.V452_DEPURA, JSON.stringify(B, null, 1));
  if (!B) { ok(false, 'el portal se abrio en el navegador'); console.log(salida.se.slice(-3000), log.slice(-1500)); }
  else {
    const libro = (n) => { try { const wb = X.read(fs.readFileSync(path.join(DESC, n))); const o = {}; for (const s of wb.SheetNames) o[s] = X.utils.sheet_to_json(wb.Sheets[s], { header: 1 }); return o; } catch (e) { return null; } };
    const texto = (n) => { try { return fs.readFileSync(path.join(DESC, n), 'utf8'); } catch (e) { return ''; } };
    ok(!B.err.length, 'sin errores de JavaScript' + (B.err.length ? ': ' + B.err.join(' | ') : ''));
    // el reporte que se ve
    const R2 = ref => 'HM-EC-CCom-0000' + String(ref).padStart(2, '0');
    const t0 = B.t0, t1 = B.t1, t2 = B.t2;
    ok(t0 && t0.sel === 'ultimo' && t0.ops.join('|') === 'Reporte: el último (09-oct-2026)|Reporte del 02-oct-2026|Todo el registro (todos los reportes)' && t0.refs.slice().sort().join() === [2, 3, 4, 7, 8].map(R2).join() &&
       t0.est[R2(2)] === 'Pendiente' && t0.tot === '5' && /Reporte del document control que se ve abajo: el del 09-oct-2026 · 5 comunicación\(es\)/.test(t0.ve),
       'el registro, por defecto, con el último reporte (09-oct): la tabla y el resumen con sus 5 comunicaciones y el estado que decía (la 2 «Pendiente», aunque ya está «Respondido»)');
    ok(t1.refs.slice().sort().join() === [1, 2, 3, 5, 7].map(R2).join() && t1.est[R2(5)] === 'Respondido' && t1.tot === '5' && /el del 02-oct-2026/.test(t1.ve) &&
       t2.refs.length === 8 && t2.est[R2(2)] === 'Respondido' && !t2.ve,
       '   se elige otro reporte (02-oct: sus 5) o «Todo el registro» (las 8, con su estado de ahora)');
    ok(t0.kpi.join() === '5,2,2,1' && t1.kpi.join() === '5,2,2,1' && t2.kpi.join() === '5,2,2,1', '   el avance (y la evolución) siguen con todos los reportes, sea cual sea el que se ve');
    // exportar «Aconex»
    const xa = libro('aconex.xlsx');
    ok(xa && Object.keys(xa).join() === 'Portada,DATA,RESUMEN,RELOJ NEC,AVANCE POR REPORTE' && xa.DATA.length === 6 && xa['AVANCE POR REPORTE'].length === 3 && xa['AVANCE POR REPORTE'][2].slice(1, 7).join() === '2026-10-09,5,3,2,2,1' &&
       xa.RESUMEN.some(f => f.some(c => /Reporte del document control: el del 09-oct-2026/.test(String(c)))) && /^REPORTE_COM_ECC_100022-HOSPITAL-MODELO_\d{8}\.xlsx$/.test(B.aX),
       'exportar «Aconex» en Excel: DATA (las 5 del reporte que se ve), RESUMEN (dice qué reporte), RELOJ NEC y AVANCE POR REPORTE (abiertas, pendientes, vencidas, llegaron y se atendieron)');
    const ha = texto('aconex.html');
    ok(/^ACONEX_100022-HOSPITAL-MODELO_\d{8}\.html$/.test(B.aH) && /<!doctype html>/i.test(ha) && /Reporte de comunicaciones Aconex/.test(ha) && /<svg/.test(ha) && /gpAvance/.test(ha) && !/<button/.test(ha) && ha.includes(R2(4)),
       '   en HTML: lo que se ve (el avance, la evolución, los gráficos y la tabla), sin botones, que se abre solo');
    ok(B.aP && B.aP.imprime && B.aP.svg > 3 && /Aconex/.test(B.aP.titulo), '   en PDF: se abre la ventana de imprimir del navegador (para «Guardar como PDF») con eso mismo');
    // exportar «Flujos Autodesk Forma»
    const xf = libro('forma.xlsx');
    ok(B.expF.join() === 'HTML,Excel,PDF' && /Flujos Autodesk Forma/.test(B.expFt) && /Aconex/.test(B.expA) && xf && Object.keys(xf).join() === 'Portada,Resumen,Documentos,Incidencias,Flujos de revisión' &&
       xf.Documentos.length === 7 && xf.Documentos[0].slice(0, 3).join() === 'Archivo,Carpeta,Nivel 1' && xf.Incidencias.length === 5 && xf.Incidencias[0].includes('Título') && xf.Incidencias[0].includes('Criticidad') &&
       xf['Flujos de revisión'].length === 3 && xf.Resumen.some(f => f[0] === 'Proyecto' && f[1] === '100022-HOSPITAL MODELO') && /^FLUJOS_FORMA_100022-HOSPITAL-MODELO_\d{8}\.xlsx$/.test(B.fX),
       'exportar «Flujos Autodesk Forma» en Excel: Resumen, Documentos (6), Incidencias (4) y Flujos de revisión (2), con sus columnas en español');
    const hf = texto('forma.html');
    ok(/^FLUJOS_FORMA_100022-HOSPITAL-MODELO_\d{8}\.html$/.test(B.fH) && /const DF = /.test(hf) && hf.includes('DOC-3.pdf') && B.fP && B.fP.imprime, '   en HTML (el reporte completo e interactivo, con sus datos) y en PDF (la ventana de imprimir)');
    // los enlaces
    ok(B.enl.nuevo.join() === 'false,true' && JSON.stringify(B.enl.filas.map(f => f.n + '=' + f.ve.join('/'))) === JSON.stringify(['Enlace nuevo=aconex:true', 'Enlace de antes=aconex:false']),
       'la ventana de enlaces: «Ve también: Aconex» al crear (marcado) y en cada enlace (el de antes, sin marcar); sin casilla de la estimación (v1.453)');
    ok(B.vProys.join() === 'b.p1' && !('estimacion' in B.vVe) && B.vVe.aconex && B.vTabs.join() === 'Flujos Autodesk Forma,Aconex' && B.vEst.dis && B.vEst.modo && B.vEst.exp,
       'el enlace nuevo (guardado con «estimacion»): su proyecto, con «Flujos Autodesk Forma» (la Estimación de avance, bloqueada: v1.453) y «Aconex»; v1.462: exporta (sin la Estimación de avance)');
    ok(B.vT && B.vT.refs.length === 5 && B.vRO.solo && !B.vRO.nuevo && !B.vRO.imp && !B.vRO.carp && !B.vRO.xls && B.vRO.cargas && !B.vRO.otros,
       '   «Aconex» en solo lectura: el registro de su proyecto (el último reporte), sin «Nuevo registro», «Importar…» ni «Exportar»; nada de otros proyectos');
    ok(B.vForm && /solo lectura/.test(B.vForm.t) && B.vForm.dis && B.vForm.bot.join() === 'Cerrar' && B.vAPI.guardar === 401 && B.vAPI.leer === 200 && B.vAPI.solo && B.vAPI.n === 8,
       '   el formulario se ve sin poder cambiarlo; el servidor no le deja guardar y le da solo su proyecto (8 registros)');
    ok(B.oTabs.join() === 'Flujos Autodesk Forma' && B.oEst.dis && B.oEst.modo && B.oAPI === 403, 'el enlace de antes, como estaba: sin «Aconex» (hasta marcarlo) y con la Estimación de avance bloqueada');
    ok(B.enl2.includes('Enlace de antes:true:false') && B.oTabs2.join() === 'Flujos Autodesk Forma,Aconex', '   el administrador marca «Aconex» en ese enlace y quien lo tiene ya lo ve');
    ok(!B.cap1 && !B.cap2 && !B.cap3 && !B.cap4 && ['v1.452-reporte-que-se-ve.png', 'v1.452-exportar.png', 'v1.452-enlaces-que-ve.png', 'v1.452-enlace-con-aconex.png'].every(f => fs.existsSync(path.join(SALIDA, f))), 'capturas');
  }
  fs.rmSync(datos, { recursive: true, force: true });
  if (fallos) { console.log('\n== ' + fallos + ' FALLOS =='); process.exit(1); }
  console.log('\n== v1.452 EN ORDEN ==');
})().catch(e => { console.log('FALLO (excepcion): ' + (e && e.stack || e)); process.exit(1); });
