/*
 * BATERIA v1.449 — «IMPORTAR CARPETA»: UNA CARPETA DE TU EQUIPO CON LOS EXCEL DE ACONEX.
 *
 * Erick (7/11/2026): «dame la opción de seleccionar una carpeta y que se reconozcan las subcarpetas y archivos de aconex que hay en ella».
 * En «Registro contractual NEC» (y en «Aconex» → «Registro ACONEX» de cada proyecto), «Importar carpeta» pide una carpeta del equipo; cada
 * subcarpeta es un proyecto y cada Excel se lee con el lector de «Importar Excel de Aconex» para reconocer los reportes de Aconex; se ve si
 * cada uno es nuevo, si cambio desde que se importo o si ya esta en el registro, y se importa con la misma ventana (una carga por Excel).
 * Se prueba (reportes inventados en el formato del document control y en el de Aconex; personas y contratos de mentira):
 *   1. lo puro: la huella de cada archivo; que es un Excel; la estructura (subcarpetas de primer nivel, lo de mas adentro con su ruta, los
 *      sueltos, lo que no es Excel, una carpeta sin subcarpetas); el estado frente a lo cargado; como se cargo;
 *   2. en un navegador, con el servidor real: el boton; elegir la carpeta (nada se sube mientras se lee); la ventana (movible y de tamaño
 *      libre) con las subcarpetas y su proyecto (por el nombre), los Excel reconocidos y sus comunicaciones, lo que no es de Aconex; sin
 *      proyecto no importa; elegir el proyecto (se recuerda) y desmarcar uno; importar: cada comunicacion a su proyecto, una carga por Excel
 *      con su subcarpeta; la ventana otra vez: «Ya está en el registro»; un Excel cambiado en el disco y la carpeta elegida otra vez:
 *      «Cambió desde que se importó»; «Excel cargados» dice «Carpeta de tu equipo»; quitar del registro desde la ventana; el formulario de
 *      un registro dice su subcarpeta; dentro de un proyecto («Aconex» → «Registro ACONEX») el boton tambien esta; sin errores de JavaScript.
 */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process'), http = require('http');
let fallos = 0;
const ok = (c, m) => { if (c) console.log('  OK  ' + m); else { console.log('FALLO ' + m); fallos++; } };
const srv = fs.readFileSync('server.js', 'utf8'), gp = fs.readFileSync('public/js/gestion-portafolio.js', 'utf8'), html = fs.readFileSync('public/portal.html', 'utf8');
const SALIDA = fs.existsSync('/mnt/user-data/outputs') ? '/mnt/user-data/outputs' : os.tmpdir();
global.poBarras = () => ''; global.poCab = () => '';
const M = require('./public/js/gestion-portafolio.js'), X = require('./public/vendor/xlsx.full.min.js');
const hoyLocal = () => { const t = new Date(); return new Date(t.getTime() - t.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const HOY = hoyLocal(), d = (n) => M.gpSuma(HOY, n);

console.log('--- 0. Donde esta cada cosa ---');
ok(gp.includes('<button data-gpa="regCarpeta"') && gp.includes("regCarpeta: () => (gpLocDe() ? gpLocVentana(C) : gpLocAbre(C)),") && gp.includes('function gpLocVentana(C, aviso, E0) {') && gp.includes('function gpLocRevisa(C, ids, m) {') &&
   gp.includes("inp.setAttribute('webkitdirectory', '')"),
   'el boton «Importar carpeta» (junto a «Importar Excel de Aconex»), su ventana y su importacion');
ok(/js\/gestion-portafolio\.js\?v=547/.test(html), 'token de cache 547');

console.log('--- 1. Lo puro ---');
{
  const h1 = M.gpLocHuella('ACONEX DC/Hospital Modelo/a.xlsx'), h2 = M.gpLocHuella('ACONEX DC/Hospital Modelo/b.xlsx');
  ok(/^[0-9a-f]{16}$/.test(h1) && h1 === M.gpLocHuella('ACONEX DC/Hospital Modelo/a.xlsx') && h1 !== h2 && /^[A-Za-z0-9!._-]{1,200}$/.test('loc.' + h1),
     'la huella de cada archivo: 16 hexadecimales, la misma para la misma ruta, otra para otra ruta (el servidor la acepta como id)');
  ok(M.gpLocEsExcel('R.xlsx') && M.gpLocEsExcel('r.XLS') && M.gpLocEsExcel('x.csv') && M.gpLocEsExcel('m.xlsm') && !M.gpLocEsExcel('~$R.xlsx') && !M.gpLocEsExcel('.oculto.xlsx') && !M.gpLocEsExcel('nota.pdf'),
     'que es un Excel: xlsx, xls, xlsm o csv; no los temporales de Office («~$…») ni los ocultos');
  const E = M.gpLocEstructura([{ rel: 'DC/Hospital Modelo/R1.xlsx', size: 10, mod: 5 }, { rel: 'DC/Hospital Modelo/2026-10/R2.xlsx', size: 11, mod: 6 }, { rel: 'DC/Otra obra/R3.xlsx', size: 12, mod: 7 },
    { rel: 'DC/suelto.xlsx', size: 1, mod: 1 }, { rel: 'DC/Hospital Modelo/nota.pdf', size: 1, mod: 1 }, { rel: 'DC/Otra obra/~$R3.xlsx', size: 1, mod: 1 }]);
  const hm = E.subs.find(s => s.nombre === 'Hospital Modelo');
  ok(E.raiz === 'DC' && E.subs.map(s => s.nombre).join('|') === 'Hospital Modelo|Otra obra' && hm.archivos.map(a => a.nombre + '@' + a.ruta).join('|') === 'R1.xlsx@|R2.xlsx@2026-10' &&
     E.sueltos.map(a => a.nombre).join() === 'suelto.xlsx' && E.otros === 2 && hm.archivos[1].eTag === '11.6' && hm.archivos[1].id === 'loc.' + M.gpLocHuella('DC/Hospital Modelo/2026-10/R2.xlsx'),
     'la estructura: cada subcarpeta de primer nivel (lo de mas adentro va con ella, con su ruta), los sueltos, lo que no es Excel aparte; cada Excel con su huella y su tamaño.fecha');
  const E2 = M.gpLocEstructura([{ rel: 'Oxapampa/R1.xlsx', size: 1, mod: 1 }, { rel: 'Oxapampa/R2.xlsx', size: 1, mod: 1 }]);
  ok(E2.subs.length === 1 && E2.subs[0].nombre === 'Oxapampa' && E2.subs[0].esRaiz && E2.subs[0].archivos.length === 2 && !E2.sueltos.length,
     '   una carpeta sin subcarpetas (la de un solo proyecto): ella misma es la del proyecto');
  const a = { id: 'loc.x', eTag: '10.5' }, cg = (o) => Object.assign({ archivoId: 'loc.x', eTag: '10.5', ids: ['r1'], quitada: 0, reporte: { fecha: '2026-10-01', g: [] }, lector: 2 }, o);   // (v1.450: con su reporte; v1.455: leido con todas las hojas)
  ok(M.gpLocEstado(a, []) === 'nuevo' && M.gpLocEstado(a, [cg()]) === 'importado' && M.gpLocEstado(a, [cg({ eTag: '10.4' })]) === 'actualizado' && M.gpLocEstado(a, [cg({ quitada: 5 })]) === 'quitado' &&
     M.gpLocEstado(a, [cg({ archivoId: 'loc.y' })]) === 'nuevo' && M.gpLocEstado(a, [cg({ quitada: 5 }), cg({ eTag: '10.5', ids: ['r2'] })]) === 'importado',
     'el estado frente a lo cargado: nuevo, ya importado (misma huella y mismo tamaño.fecha), cambió desde que se importó, importado y quitado');
  ok(M.gpOrigCarga({ origen: 'excel', archivoId: 'loc.abc' }) === 'Carpeta de tu equipo' && M.gpOrigCarga({ origen: 'excel', archivoId: '' }) === 'Excel suelto' && M.gpOrigCarga({ origen: 'onedrive', archivoId: 'X' }) === 'Carpeta de OneDrive',
     'como se cargo: «Carpeta de tu equipo» (se guarda como Excel, sin cambiar el servidor)');
}

(async () => {
  console.log('--- 2. En un navegador ---');
  const ANIN = 'AUTORIDAD NACIONAL DE INFRAESTRUCTURA', CSN = 'CONSORCIO SUPERVISOR NORTE', CDS = 'CONSTRUCTORA DEL SUR S.A.';
  const PSC = '40.101 Consultor de Servicios Profesionales Supervisión Hospital Modelo', ECC = '40.100 Contratista Principal Hospital Modelo';
  const filaDC = (cto, esPsc, tipo, n, asunto, fe, ve, de, deOrg, para, paraOrg, est) => [esPsc ? cto : '', esPsc ? '' : cto, tipo, n, asunto, M.gpFechaDC(fe), M.gpFechaDC(ve), de, deOrg, para, paraOrg, est || (ve < HOY ? 'Vencido' : 'Pendiente')];
  const R1 = [
    filaDC(PSC, 1, '(PSC) Comunicación del Agente del Empleador', 'ANIN1-PS-EACom-000101', 'HM - Observaciones al informe mensual', d(-48), d(-38), 'Rosa Díaz', ANIN, 'Ana Ríos', CSN),
    filaDC(PSC, 1, '(PSC) Comunicación del Consultor', 'CSN-PS-CCom-000102', 'HM - Remisión del informe mensual', d(-20), d(-6), 'Ana Ríos', CSN, 'Rosa Díaz', ANIN),
    filaDC(PSC, 1, '(PSC) Respuesta a Notificación de Alerta Temprana', 'CSN-PS-REWN-000104', 'HM - Respuesta a la alerta temprana 03', d(-5), d(5), 'Ana Ríos', CSN, 'Rosa Díaz', ANIN),
  ];
  const R2 = [filaDC(ECC, 0, '(ECC) Comunicación del Contratista', 'CDS-EC-CCom-000201', 'HM - Consulta sobre acabados de fachada', d(-12), d(2), 'Juan Pérez', CDS, 'Rosa Díaz', ANIN),
    filaDC(ECC, 0, '(ECC) Notificación de Evento Compensable', 'CDS-EC-NCE-000202', 'HM - Evento compensable por interferencias', d(-9), d(-1), 'Juan Pérez', CDS, 'Rosa Díaz', ANIN)];
  const R1b = R1.concat([filaDC(PSC, 1, '(PSC) Comunicación del Agente del Empleador', 'ANIN1-PS-EACom-000107', 'HM - Pedido de planos de detalle', d(-1), d(9), 'Rosa Díaz', ANIN, 'Ana Ríos', CSN)]);
  const libroDC = (filas) => { const wb = X.utils.book_new(); X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet([M.GP_DC_COLS.slice()].concat(filas)), 'DATA'); return X.write(wb, { type: 'buffer', bookType: 'xlsx' }); };
  // un export de Aconex (otro formato de columnas) y un Excel que no es de Aconex
  const libroAx = () => { const wb = X.utils.book_new(); X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet([['Mail No.', 'Subject', 'Type', 'From', 'Sent', 'Response Due', 'Status'],
    ['OBR-EC-CCom-000301', 'OB - Programa de obra actualizado', 'Comunicación del Contratista', 'Luis Mora', M.gpFechaDC(d(-4)), M.gpFechaDC(d(3)), 'Pendiente']]), 'Mail'); return X.write(wb, { type: 'buffer', bookType: 'xlsx' }); };
  const libroOtro = () => { const wb = X.utils.book_new(); X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet([['Partida', 'Unidad', 'Metrado', 'Precio'], ['Concreto', 'm3', 10, 300]]), 'Presupuesto'); return X.write(wb, { type: 'buffer', bookType: 'xlsx' }); };
  const datos = fs.mkdtempSync(path.join(os.tmpdir(), 'v449-')), puerto = 48200 + Math.floor(Math.random() * 400);
  const CARP = path.join(datos, 'ACONEX DC');
  for (const sub of ['Hospital Modelo/2026-10', 'Otra obra']) fs.mkdirSync(path.join(CARP, sub), { recursive: true });
  fs.writeFileSync(path.join(CARP, 'Hospital Modelo', 'REPORTE_COM_PSC_HM.xlsx'), libroDC(R1));
  fs.writeFileSync(path.join(CARP, 'Hospital Modelo', '2026-10', 'REPORTE_COM_ECC_HM.xlsx'), libroDC(R2));
  fs.writeFileSync(path.join(CARP, 'Hospital Modelo', 'presupuesto.xlsx'), libroOtro());
  fs.writeFileSync(path.join(CARP, 'Hospital Modelo', 'nota.pdf'), '%PDF-1.4 de mentira');
  fs.writeFileSync(path.join(CARP, 'Otra obra', 'ExportMail-obra.xlsx'), libroAx());
  fs.writeFileSync(path.join(CARP, 'REPORTE_SUELTO.xlsx'), libroDC([R2[0]]));
  fs.mkdirSync(path.join(datos, 'portal-forma'), { recursive: true }); fs.mkdirSync(path.join(datos, 'gestion'), { recursive: true });
  const PRO = [{ id: 'b.p1', nombre: '100022-HOSPITAL MODELO' }, { id: 'b.p2', nombre: '100099-HOSPITAL DE OXAPAMPA' }];
  fs.writeFileSync(path.join(datos, 'portal-proyectos.json'), JSON.stringify({ proyectos: PRO.map(p => ({ id: p.id, nombre: p.nombre, hub: 'b.h', nube: 'ANIN' })) }));
  for (const p of PRO) { const filas = []; for (let i = 0; i < 4; i++) filas.push({ nombre: 'DOC-' + i + '.pdf', ruta: 'Proyecto/Doc', estado: 'Aprobado', flujoId: '', fPrim: d(-40 + i) + 'T10:00:00Z', fUlt: d(-5) + 'T10:00:00Z', quien: 'X', p: 0 });
    fs.writeFileSync(path.join(datos, 'portal-forma', p.id + '.json'), JSON.stringify({ DF: { filas, revs: [], proys: [{ id: p.id, nombre: p.nombre, hub: 'b.h' }], conEstado: true }, incid: [], flujos: [], hoy: HOY, fecha: HOY + 'T08:00:00Z', quien: 'Erick', hub: 'b.h', archivos: 4, incidencias: 0, completitud: { completo: true } })); }
  fs.writeFileSync(path.join(datos, 'gestion', 'gestion-portafolio.json'), JSON.stringify({}));
  const BASE = 'http://127.0.0.1:' + puerto;
  const env = Object.assign({}, process.env, { PORT: String(puerto), DATOS_DIR: datos, HORA_CIERRE: '24', HORA_APERTURA: '0', ADMIN_USER: 'admin', ADMIN_PASS: 'clave-de-prueba', APS_API_BASE: 'http://127.0.0.1:1', PRUEBA_SESION: '1',
    SESSION_SECRET: 'secreto-de-sesion-de-prueba-v449' });
  delete env.GH_TOKEN; delete env.GH_REPO; delete env.VISOR_ACCESO;
  const envoltorio = path.join(process.cwd(), '_srv-prueba-v449.js');
  fs.writeFileSync(envoltorio, srv.replace("const API_BASE = 'https://developer.api.autodesk.com';", "const API_BASE = process.env.APS_API_BASE || 'https://developer.api.autodesk.com';"));
  const pr = cp.spawn(process.execPath, [envoltorio], { env, cwd: process.cwd() }); let log = ''; pr.stdout.on('data', t => { log += t; }); pr.stderr.on('data', t => { log += t; });
  const pide = (r) => new Promise((resv) => { const q = http.request({ host: '127.0.0.1', port: puerto, path: r, timeout: 4000 }, (x) => { x.resume(); x.on('end', () => resv(x.statusCode)); }); q.on('error', () => resv(0)); q.on('timeout', () => { q.destroy(); resv(0); }); q.end(); });
  let listo = false; for (let i = 0; i < 80 && !listo; i++) { await new Promise(r => setTimeout(r, 500)); listo = (await pide('/acceso')) === 200; }
  ok(listo, 'el servidor arranca');
  // (el Excel que cambia en el disco entre la primera y la segunda vez que se elige la carpeta)
  fs.writeFileSync(path.join(datos, 'R1b.xlsx'), libroDC(R1b));
  fs.writeFileSync(path.join(datos, 'conf.json'), JSON.stringify({ B: BASE, SAL: SALIDA, CARP, R1B: path.join(datos, 'R1b.xlsx'), HM: path.join(CARP, 'Hospital Modelo', 'REPORTE_COM_PSC_HM.xlsx') }));
  fs.writeFileSync(path.join(datos, 'v.py'), String.raw`from playwright.sync_api import sync_playwright
import json,sys,os,shutil,time
C=json.load(open(sys.argv[1])); B=C["B"]; SAL=C["SAL"]; CARP=C["CARP"]
R={"err":[]}
def esp(pg, js, t=20000): pg.wait_for_function(js, timeout=t)
VENT=r"""(()=>{const w=document.getElementById('gpCarpVent'); if(!w) return null; const ts=[...w.querySelectorAll('table.gpT')]; const filas=(t)=>t?[...t.querySelectorAll('tr')].slice(1).map(r=>[...r.children].map(c=>c.innerText.replace(/\s+/g,' ').trim())):[];
 const sel=[...w.querySelectorAll('select[data-gpcps]')].map(s=>s.getAttribute('data-gpcps')+'='+s.value); const marc=[...w.querySelectorAll('input[data-gpcpx]:not([data-gpcpx="*"])')].map(i=>i.checked);
 return {bar:(w.querySelector('.gpBar .hint')||{}).innerText||'', subs:filas(ts[0]), xls:filas(ts[1]), sel, marc, boton:(w.querySelector('.gpMp .gpPrim')||{}).innerText||'', dis:!!(w.querySelector('.gpMp .gpPrim')||{}).disabled,
  aviso:(w.querySelector('.gpMc > .gpAviso, .gpAvisoM')||{}).innerText||'', resize:getComputedStyle(w).resize}})()"""
REG="Object.fromEntries(Object.entries(GP.doc).filter(([k])=>/^r:/.test(k)).map(([k,v])=>[v.ref,{pid:v.pid,carga:v.carga||'',origen:v.origen}]))"
CAR="Object.fromEntries(Object.entries(GP.doc).filter(([k])=>/^ca:/.test(k)).map(([k,v])=>[v.archivo,{origen:v.origen,archivoId:v.archivoId,carpeta:v.carpeta,eTag:v.eTag,n:v.nAgr!=null?v.nAgr:(v.agregados||[]).length,pids:v.pids,quitada:!!v.quitada}]))"
def fila(rows, texto): return next((r for r in rows if any(texto in c for c in r)), None)
def elige(pg, sel):
  with pg.expect_file_chooser() as fc:
    pg.click(sel)
  fc.value.set_files(CARP)
  esp(pg, "!!document.getElementById('gpCarpVent') && gpLocDe() && gpLocDe().leidos===gpLocDe().total", 30000); pg.wait_for_timeout(400)
with sync_playwright() as p:
  b=p.chromium.launch()
  ctx=b.new_context(viewport={"width":1600,"height":1000})
  ctx.add_init_script("window.showDirectoryPicker = undefined;")   # (v1.461: el selector de carpetas de siempre, como en un navegador sin el que deja volver a leerla)
  ctx.request.post(B+"/api/acceso/admin", data={"usuario":"admin","clave":"clave-de-prueba"})
  ctx.request.post(B+"/api/__prueba/sesion-autodesk", data={"token":"tk-a","nombre":"Erick","portal":True})
  pg=ctx.new_page(); pg.on("pageerror", lambda x: R["err"].append(str(x)[:300]))
  posts=[]; pg.on("request", lambda q: posts.append(q.url) if q.method=="POST" else None)
  pg.goto(B+"/portal.html")
  esp(pg, "typeof gpAbre==='function' && PO.rolLeido===true && PO.portCarga && PO.portCarga.hechos===2", 60000)
  pg.click("#pGestion"); pg.wait_for_selector("#gpVentana table.gpT", timeout=30000)
  pg.click("[data-gpt='registro']"); pg.wait_for_timeout(300)
  R["boton"]=pg.evaluate("(()=>{const b=document.querySelector('#gpCuerpo .gpBar [data-gpa=\"regCarpeta\"]'); const i=document.querySelector('#gpCuerpo .gpBar [data-gpa=\"regImporta\"]'); return b?{t:b.innerText, junto: i && i.nextElementSibling===b}:null})()")
  n0=len(posts)
  elige(pg, "[data-gpa='regCarpeta']")
  R["postsLeyendo"]=len(posts)-n0
  R["v0"]=pg.evaluate(VENT)
  w=pg.evaluate("(()=>{const r=document.getElementById('gpCarpVent').getBoundingClientRect(); return {x:r.left, y:r.top}})()")
  cab=pg.locator("#gpCarpVent .gpCab b").bounding_box()
  pg.mouse.move(cab["x"]+20, cab["y"]+8); pg.mouse.down(); pg.mouse.move(cab["x"]-120, cab["y"]+50, steps=6); pg.mouse.up(); pg.wait_for_timeout(200)
  w2=pg.evaluate("(()=>{const r=document.getElementById('gpCarpVent').getBoundingClientRect(); return {x:r.left, y:r.top}})()")
  R["mueve"]={"dx":w2["x"]-w["x"], "dy":w2["y"]-w["y"]}
  try:
    pg.locator("#gpCarpVent").screenshot(path=SAL+"/v1.449-importar-carpeta.png")
  except Exception as e:
    R["cap"]=str(e)
  # sin proyecto para «Otra obra» no importa
  pg.click("#gpCarpVent .gpMp .gpPrim"); pg.wait_for_timeout(300)
  R["sinP"]=pg.evaluate("(document.querySelector('#gpCarpVent .gpAvisoM, #gpCarpVent .gpMal')||{}).innerText||''")
  R["sigue"]=pg.evaluate("!!document.getElementById('gpCarpVent') && !document.getElementById('gpImpCnt')")
  pg.select_option("#gpCarpVent select[data-gpcps='Otra obra']", "b.p2"); pg.wait_for_timeout(200)
  idS=pg.evaluate("gpLocDe().sueltos[0].id")
  pg.click("#gpCarpVent input[data-gpcpx='"+idS+"']"); pg.wait_for_timeout(200)
  R["v1"]=pg.evaluate(VENT)
  R["mapa"]=pg.evaluate("(()=>{try{return JSON.parse(localStorage.getItem('gpCarpetaMapa')||'{}')}catch(e){return {}}})()")
  pg.click("#gpCarpVent .gpMp .gpPrim"); pg.wait_for_selector(".gpModal #gpImpCnt", timeout=15000); pg.wait_for_timeout(400)
  R["imp"]={"sub":pg.inner_text(".gpModal .gpCab .gpSub"), "tit":pg.inner_text(".gpModal .gpCab b"), "info":pg.evaluate("[...document.querySelectorAll('.gpModal .gpHint')].map(x=>x.innerText).join(' / ')")}
  pg.click(".gpModal .gpMp .gpPrim"); esp(pg, "!document.querySelector('.gpModal')", 30000); pg.wait_for_timeout(600)
  R["reg"]=pg.evaluate(REG); R["car"]=pg.evaluate(CAR)
  R["botonTras"]=pg.inner_text("#gpCuerpo .gpBar [data-gpa='regCarpeta']")
  # la ventana otra vez (sin volver a elegir la carpeta)
  pg.click("[data-gpa='regCarpeta']"); pg.wait_for_selector("#gpCarpVent table.gpT", timeout=5000); pg.wait_for_timeout(300)
  R["v2"]=pg.evaluate(VENT)
  # un Excel cambia en el disco; se elige la carpeta otra vez
  shutil.copyfile(C["R1B"], C["HM"]); t=time.time()+60; os.utime(C["HM"], (t, t))
  elige(pg, "#gpCarpVent [data-gpcp='otra']")
  R["v3"]=pg.evaluate(VENT)
  # «Excel cargados» dice «Carpeta de tu equipo»
  pg.click("#gpCarpVent [data-gpm='x']"); pg.wait_for_timeout(200)
  pg.click("[data-gpa='regCargas']"); pg.wait_for_selector("#gpCargasVent table.gpT", timeout=5000); pg.wait_for_timeout(300)
  R["cargas"]=pg.evaluate("[...document.querySelectorAll('#gpCargasVent table.gpT tr')].slice(1).map(r=>r.innerText.replace(/\s+/g,' ').trim())")
  pg.click("#gpCargasVent [data-gpm='x']"); pg.wait_for_timeout(200)
  # quitar del registro desde la ventana de la carpeta (el de «Otra obra»)
  pg.click("[data-gpa='regCarpeta']"); pg.wait_for_selector("#gpCarpVent table.gpT", timeout=5000); pg.wait_for_timeout(300)
  idO=pg.evaluate("gpLocDe().subs.find(s=>s.nombre==='Otra obra').archivos[0].id")
  pg.click("#gpCarpVent tr:has([data-gpcpi='"+idO+"']) [data-gpcpq]")
  pg.wait_for_selector("#gpCargaQuita", timeout=5000); pg.wait_for_timeout(200)
  pg.click("#gpCargaQuita .gpMp .gpPrim"); esp(pg, "!document.getElementById('gpCargaQuita')", 20000); pg.wait_for_timeout(600)
  R["v4"]=pg.evaluate(VENT); R["reg4"]=pg.evaluate(REG)
  pg.click("#gpCarpVent [data-gpm='x']"); pg.wait_for_timeout(200)
  # el formulario de un registro dice su subcarpeta
  rid=[k for k,v in pg.evaluate("Object.fromEntries(Object.entries(GP.doc).filter(([k])=>/^r:/.test(k)).map(([k,v])=>[k.slice(2),v.ref]))").items() if v=='CDS-EC-CCom-000201'][0]
  pg.click("[data-gpa='regEdita|"+rid+"']"); pg.wait_for_selector(".gpModal #gpF_ref", timeout=5000)
  R["form"]=pg.evaluate("[...document.querySelectorAll('.gpModal .gpHint')].map(x=>x.innerText).join(' / ')")
  pg.click(".gpModal [data-gpm='x']"); pg.wait_for_timeout(200)
  pg.evaluate("gpCierra()"); pg.wait_for_timeout(300)
  # dentro de un proyecto: «Aconex» → «Registro ACONEX»
  pg.click(".pCard[data-pk='b.p1']"); pg.wait_for_timeout(1200); pg.click("#pPortVer")
  esp(pg, "PO.sel==='b.p1' && !!document.querySelector('#pTabCont .pests [data-pest=\"ax\"]')", 60000); pg.wait_for_timeout(800)
  pg.click("#pTabCont .pests [data-pest='ax']"); pg.wait_for_selector("#pAconexCasa #gpVentana.gpDock table.gpT", timeout=30000); pg.wait_for_timeout(500)
  R["dock"]=pg.evaluate("(()=>{const b=document.querySelector('#pAconexCasa [data-gpa=\"regCarpeta\"]'); return b?b.innerText:null})()")
  b.close()
print(json.dumps(R))
`);
  const salida = await new Promise((resv) => { const pp = cp.spawn('python3', [path.join(datos, 'v.py'), path.join(datos, 'conf.json')]); let so = '', se = ''; pp.stdout.on('data', t => { so += t; }); pp.stderr.on('data', t => { se += t; }); pp.on('close', () => resv({ so, se })); });
  let B = null; try { B = JSON.parse(salida.so.trim().split('\n').pop()); } catch (e) { B = null; }
  pr.kill(); try { fs.unlinkSync(envoltorio); } catch (e) {}
  if (B && process.env.V449_DEPURA) fs.writeFileSync(process.env.V449_DEPURA, JSON.stringify(B, null, 1));
  if (!B) { ok(false, 'el registro se abrio en el navegador'); console.log(salida.se.slice(-3000), log.slice(-1500)); }
  else {
    const fila = (rows, texto) => (rows || []).find(r => r.some(c => String(c).includes(texto)));
    ok(!B.err.length, 'sin errores de JavaScript' + (B.err.length ? ': ' + B.err.join(' | ') : ''));
    ok(B.boton && B.boton.t === 'Importar carpeta' && B.boton.junto, '«Importar carpeta» en la barra del registro, junto a «Importar Excel de Aconex»');
    const v0 = B.v0, x = (n) => fila(v0.xls, n) || [];
    ok(B.postsLeyendo === 0, 'elegir la carpeta y leer sus Excel no envía nada al servidor (los archivos no se suben)');
    ok(/Carpeta ACONEX DC · 2 subcarpeta\(s\) · 4 Excel de Aconex reconocido\(s\) \(4 por importar\) · 1 Excel que no son reportes de Aconex · 1 archivo\(s\) que no son Excel/.test(v0.bar) &&
       v0.sel.join() === 'Hospital Modelo=b.p1,Otra obra=' && /por el nombre/.test(fila(v0.subs, 'Hospital Modelo')[1]) && fila(v0.subs, 'Hospital Modelo')[2].startsWith('2 · 2 por importar (de 3 Excel)'),
       'la ventana: la carpeta, sus 2 subcarpetas («Hospital Modelo» → su proyecto por el nombre; «Otra obra» sin proyecto), 4 reportes de Aconex, el Excel que no es de Aconex y el PDF');
    ok(x('REPORTE_COM_PSC_HM.xlsx')[4] === '3' && x('REPORTE_COM_PSC_HM.xlsx')[5] === 'Nuevo' && x('REPORTE_COM_ECC_HM.xlsx')[2] === 'REPORTE_COM_ECC_HM.xlsx 2026-10' && x('REPORTE_COM_ECC_HM.xlsx')[4] === '2' &&
       x('ExportMail-obra.xlsx')[4] === '1' && x('presupuesto.xlsx')[5] === 'No es un reporte de Aconex' && x('presupuesto.xlsx')[0] === '' && /suelto/.test(x('REPORTE_SUELTO.xlsx')[1]) && v0.marc.every(Boolean) && v0.marc.length === 4 &&
       v0.boton === 'Revisar e importar los marcados (4)' && v0.resize !== 'none' && B.mueve.dx < -50 && B.mueve.dy > 20,
       '   cada Excel: sus comunicaciones (3, 2 —en «2026-10»—, 1 del export de Aconex), «Nuevo» y marcado; el presupuesto «No es un reporte de Aconex»; la ventana se mueve y se agranda');
    ok(/Elige el proyecto de Otra obra antes de importar/.test(B.sinP) && B.sigue, 'sin proyecto para una subcarpeta no importa: lo pide');
    ok(B.v1.sel.join() === 'Hospital Modelo=b.p1,Otra obra=b.p2' && B.v1.boton === 'Revisar e importar los marcados (3)' && B.mapa['otra obra'] === 'b.p2',
       '   se elige el proyecto (se recuerda en este navegador) y se desmarca el suelto: 3 marcados');
    const r = B.reg, c = B.car, idOk = (o) => /^loc\.[0-9a-f]{16}$/.test(o.archivoId);
    ok(/3 Excel de Aconex/.test(B.imp.tit) && /De la carpeta «ACONEX DC» de tu equipo/.test(B.imp.info), 'importar abre la misma ventana de «Importar Excel de Aconex», con de dónde viene cada Excel');
    ok(['ANIN1-PS-EACom-000101', 'CSN-PS-CCom-000102', 'CSN-PS-REWN-000104', 'CDS-EC-CCom-000201', 'CDS-EC-NCE-000202'].every(k => r[k] && r[k].pid === 'b.p1' && r[k].carga) && r['OBR-EC-CCom-000301'] && r['OBR-EC-CCom-000301'].pid === 'b.p2' && Object.keys(r).length === 6,
       '   cada comunicación a su proyecto: las de «Hospital Modelo» (también la de «2026-10») a Hospital Modelo y la de «Otra obra» a Oxapampa; el suelto no');
    ok(Object.keys(c).length === 3 && c['REPORTE_COM_PSC_HM.xlsx'].n === 3 && c['REPORTE_COM_PSC_HM.xlsx'].carpeta === 'Hospital Modelo' && c['REPORTE_COM_ECC_HM.xlsx'].n === 2 && c['ExportMail-obra.xlsx'].carpeta === 'Otra obra' &&
       Object.values(c).every(o => o.origen === 'excel' && idOk(o) && /^\d+\.\d+$/.test(o.eTag)) && B.botonTras === 'Importar carpeta «ACONEX DC»',
       '   una carga por Excel, con su subcarpeta, su huella y su tamaño.fecha (para «Excel cargados»); el botón recuerda la carpeta');
    const v2 = B.v2, y = (n) => fila(v2.xls, n) || [];
    ok(y('REPORTE_COM_PSC_HM.xlsx')[5].startsWith('Ya está en el registro') && y('ExportMail-obra.xlsx')[5].startsWith('Ya está en el registro') && y('REPORTE_SUELTO.xlsx')[5] === 'Nuevo' && /\(1 por importar\)/.test(v2.bar),
       'la ventana otra vez: lo importado «Ya está en el registro» (con cuándo y quién), el suelto sigue «Nuevo»');
    const v3 = B.v3, z = (n) => fila(v3.xls, n) || [];
    ok(z('REPORTE_COM_PSC_HM.xlsx')[5].startsWith('Cambió desde que se importó') && z('REPORTE_COM_PSC_HM.xlsx')[4] === '4' && z('REPORTE_COM_ECC_HM.xlsx')[5].startsWith('Ya está en el registro') && v3.sel.join() === 'Hospital Modelo=b.p1,Otra obra=b.p2',
       'el Excel cambia en el disco y se elige la carpeta otra vez: «Cambió desde que se importó» (ahora 4 comunicaciones); «Otra obra» recuerda su proyecto');
    ok(B.cargas.filter(t => /Carpeta de tu equipo/.test(t)).length === 3, '«Excel cargados»: las 3 cargas dicen «Carpeta de tu equipo»');
    const v4 = B.v4;
    ok((fila(v4.xls, 'ExportMail-obra.xlsx') || [])[5] === 'Importado y quitado del registro' && !B.reg4['OBR-EC-CCom-000301'] && B.reg4['CSN-PS-CCom-000102'],
       'quitar del registro desde la ventana: sale lo que agregó ese Excel y queda «Importado y quitado del registro»');
    ok(/Origen: Carpeta de tu equipo/.test(B.form) && /Excel: «Hospital Modelo \/ REPORTE_COM_ECC_HM\.xlsx», cargado el/.test(B.form), 'el formulario de un registro dice que vino de la carpeta de tu equipo, con su subcarpeta');
    ok(/^Importar carpeta/.test(B.dock || ''), 'dentro de un proyecto («Aconex» → «Registro ACONEX») el botón también está');
    ok(!B.cap && fs.existsSync(path.join(SALIDA, 'v1.449-importar-carpeta.png')), 'captura: v1.449-importar-carpeta.png' + (B.cap ? ' (' + B.cap + ')' : ''));
  }
  fs.rmSync(datos, { recursive: true, force: true });
  if (fallos) { console.log('\n== ' + fallos + ' FALLOS =='); process.exit(1); }
  console.log('\n== v1.449 EN ORDEN ==');
})().catch(e => { console.log('FALLO (excepcion): ' + (e && e.stack || e)); process.exit(1); });
