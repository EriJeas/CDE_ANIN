/*
 * BATERIA v1.445 — EL REGISTRO CONTRACTUAL EN EL FORMATO DEL DOCUMENT CONTROL, CON FILTRO POR MESES.
 *
 * Erick (5/11/2026): «en cuanto al formato que hemos generado de Aconex, hay que adecuarlo al formato que tiene mi DC transversal... te estoy
 * dando el formato donde se ha llenado PSC pero para ECC el formato es el mismo, ya que solo se llena la columna ECC, así que adecua lo que
 * tenemos al formato adjunto y que podamos filtrar la información por meses». Su formato: la hoja DATA con 12 columnas y la hoja RESUMEN con
 * tres tablas (por organizacion, por tipo y por responsable) contra el estatus. Se prueba (con dos reportes inventados en ese formato, uno
 * PSC y otro ECC; personas y contratos de mentira):
 *   1. lo puro: las columnas «Destinatarios» y «Para organizacion» (en el reporte del DC y en el Excel de Aconex de varias lineas por
 *      correo: los que aun deben responder); la fecha como la escribe Aconex; el estatus; la fila de 12 columnas (tambien lo escrito a
 *      mano); las tablas del resumen; el Excel (DATA con fechas de verdad y filtro, RESUMEN en sus celdas, RELOJ NEC); el servidor guarda
 *      lo nuevo;
 *   2. en un navegador: importar los dos reportes (es un reporte de pendientes: entra entero, tambien la retroalimentacion); la tabla con
 *      las 12 columnas y el reloj NEC; el resumen con las cifras calculadas aparte; «Meses» (uno y luego dos, tambien desde el grafico);
 *      una celda del resumen filtra todo y se agranda; «Exportar a Excel» con lo filtrado (su nombre, sus hojas, sus filas, sus fechas);
 *      el formulario con «De» y «Destinatarios»; sin errores de JavaScript.
 */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process'), http = require('http');
let fallos = 0;
const ok = (c, m) => { if (c) console.log('  OK  ' + m); else { console.log('FALLO ' + m); fallos++; } };
const srv = fs.readFileSync('server.js', 'utf8'), gp = fs.readFileSync('public/js/gestion-portafolio.js', 'utf8'), gs = fs.readFileSync('gestion-servidor.js', 'utf8'), html = fs.readFileSync('public/portal.html', 'utf8');
const SALIDA = fs.existsSync('/mnt/user-data/outputs') ? '/mnt/user-data/outputs' : os.tmpdir();
global.poBarras = () => ''; global.poCab = () => '';
const M = require('./public/js/gestion-portafolio.js'), GS = require('./gestion-servidor.js'), X = require('./public/vendor/xlsx.full.min.js');
const hoyLocal = () => { const t = new Date(); return new Date(t.getTime() - t.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const HOY = hoyLocal(), d = (n) => M.gpSuma(HOY, n);

console.log('--- 0. Donde esta cada cosa ---');
ok(gp.includes("const GP_DC_COLS = ['(PSC) Contrato', '(ECC) Contrato', 'Tipo', 'No. de correo', 'Asunto', 'Fecha', 'Vencimiento', 'De', 'De organización', 'Destinatarios', 'Para organización', 'Estatus'];") &&
   gp.includes('function gpLibroDC(XL, filas, notas) {') && gp.includes('function gpRegVista(C) {') && gp.includes('async function gpExportaDC(C) {') && gp.includes("regExcel: () => gpExportaDC(C),") &&
   gp.includes('<details class="gpMes"') && gs.includes('deNombre: gsTxt(o.deNombre, 120), deOrg: gsTxt(o.deOrg, 160), para: gsTxt(o.para, 300), paraOrg: gsTxt(o.paraOrg, 300), ctoNombre: gsTxt(o.ctoNombre, 300),'),
   'la gestion: el formato del document control (columnas, Excel, filtros, «Meses») y el servidor guarda remitente, destinatarios, organizaciones y contrato');
ok(/js\/gestion-portafolio\.js\?v=547/.test(html), 'token de cache 511');

console.log('--- 1. Lo puro ---');
const ANIN = 'AUTORIDAD NACIONAL DE INFRAESTRUCTURA', CSN = 'CONSORCIO SUPERVISOR NORTE', CDS = 'CONSTRUCTORA DEL SUR S.A.';
const PSC = '40.101 Consultor de Servicios Profesionales Supervisión Hospital Modelo', ECC = '40.100 Contratista Principal Hospital Modelo';
const CAB_DC = M.GP_DC_COLS.slice();
// el reporte del DC: una fila por correo, solo lo pendiente o vencido, fechas como texto de Aconex (23-oct-2026)
const fDC = (iso) => M.gpFechaDC(iso);
const filaDC = (cto, esPsc, tipo, n, asunto, fe, ve, de, deOrg, para, paraOrg) => [esPsc ? cto : '', esPsc ? '' : cto, tipo, n, asunto, fDC(fe), fDC(ve), de, deOrg, para, paraOrg, ve < HOY ? 'Vencido' : 'Pendiente'];
const RPSC = [
  filaDC(PSC, 1, '(PSC) Comunicación del Agente del Empleador', 'ANIN1-PS-EACom-000101', 'HM - Observaciones al informe mensual de setiembre', d(-48), d(-38), 'Rosa Díaz', ANIN, 'Ana Ríos', CSN),
  filaDC(PSC, 1, '(PSC) Comunicación del Consultor', 'CSN-PS-CCom-000102', 'HM - Remisión del informe mensual de octubre', d(-20), d(-6), 'Ana Ríos', CSN, 'Rosa Díaz', ANIN),
  filaDC(PSC, 1, 'Retroalimentación', 'ANIN1-FB-000103', 'RE: HM - Remisión del informe mensual de octubre', d(-18), d(-14), 'Rosa Díaz', ANIN, 'Carlos Mena', ANIN),
  filaDC(PSC, 1, '(PSC) Respuesta a Notificación de Alerta Temprana', 'CSN-PS-REWN-000104', 'HM - Respuesta a la alerta temprana 03', d(-5), d(5), 'Ana Ríos', CSN, 'Rosa Díaz', ANIN),
  filaDC(PSC, 1, '(PSC) Comunicación del Agente del Empleador', 'ANIN1-PS-EACom-000105', 'HM - Solicitud de corrección del cronograma', d(-3), d(7), 'Rosa Díaz', ANIN, 'Ana Ríos', CSN),
  filaDC(PSC, 1, 'Retroalimentación', 'ANIN1-FB-000106', 'RE: HM - Respuesta a la alerta temprana 03', d(-2), d(2), 'Rosa Díaz', ANIN, 'Carlos Mena', ANIN),
];
const RECC = [
  filaDC(ECC, 0, '(ECC) Comunicación del Contratista', 'CDS-EC-CCom-000201', 'HM - Consulta sobre acabados de fachada', d(-50), d(-36), 'Juan Pérez', CDS, 'Rosa Díaz', ANIN),
  filaDC(ECC, 0, '(ECC) Notificación de Evento Compensable', 'CDS-EC-NCE-000202', 'HM - Evento compensable por interferencias', d(-15), d(-8), 'Juan Pérez', CDS, 'Rosa Díaz', ANIN),
  filaDC(ECC, 0, '(ECC) Instrucción del Gerente del Proyecto', 'ANIN-EC-INS-000203', 'HM - Instrucción de presentar cotización', d(-4), d(17), 'Rosa Díaz', ANIN, 'Juan Pérez', CDS),
  filaDC(ECC, 0, 'Retroalimentación', 'ANIN-FB-000204', 'RE: HM - Evento compensable por interferencias', d(-1), d(3), 'Rosa Díaz', ANIN, 'Carlos Mena', ANIN),
];
const libroDC = (filas) => { const wb = X.utils.book_new(); X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet([CAB_DC].concat(filas)), 'DATA'); X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet([[], ['', 'POR ORGANIZACIÓN']]), 'RESUMEN'); return X.write(wb, { type: 'buffer', bookType: 'xlsx' }); };
{
  const mp = M.gpDetectaColumnas(CAB_DC, RPSC);
  ok(mp.para === 9 && mp.paraOrg === 10 && mp.de === 7 && mp.org === 8 && mp.ctoPsc === 0 && mp.ctoEcc === 1 && mp.vence === 6 && mp.estado === 11, 'las columnas del reporte del DC: «Destinatarios» y «Para organización» (no se confunde con «De organización»)');
  const fl = M.gpFilasDeHoja([CAB_DC].concat(RPSC), mp);
  ok(fl.length === 6 && fl[0].para === 'Ana Ríos' && fl[0].paraOrg === CSN && fl[0].tipoCto === 'PSC' && fl[0].estadoAconex === 'Vencido' && M.gpFechaDe('23-oct-2026') === '2026-10-23' && M.gpFechaDe('05-sep-2026') === '2026-09-05',
     '   cada fila, un correo con su destinatario y su organizacion; las fechas «23-oct-2026» y «05-sep-2026»');
  // el Excel de Aconex de varias lineas por correo: los destinatarios que aun deben responder (los demas son copias, N/A)
  const CAB2 = ['(ECC) Contrato', '(PSC) Contrato', 'No. de correo', 'Asunto', 'Fecha', 'De', 'De organización', 'Para organización', 'Destinatarios', 'Estatus', 'Tipo'];
  const fl2 = M.gpFilasDeHoja([CAB2, [ECC, '', 'CDS-1', 'Consulta', '01-oct-2026', 'Juan Pérez', CDS, ANIN, 'Rosa Díaz', 'Pendiente', '(ECC) Comunicación del Contratista'], ['', '', '', '', '', '', '', ANIN, 'Carlos Mena', 'N/A', ''], ['', '', '', '', '', '', '', CDS, 'Luis Vega', 'N/A', '']], M.gpDetectaColumnas(CAB2, []));
  ok(fl2.length === 1 && fl2[0].para === 'Rosa Díaz' && fl2[0].paraOrg === ANIN && fl2[0].estadoAconex === 'Pendiente', '   en el Excel de Aconex de varias lineas por correo, «Destinatarios» son los que aun deben responder (no las copias)');
  const cands = M.gpCandidatos(fl, () => 'b.p1', { registro: [], proys: {} }, new Set(), 'excel');
  const c = (n) => cands.find(x => x.ref === n);
  ok(c('ANIN1-FB-000103').responde === 'ANIN' && c('ANIN1-FB-000103').de === 'ANIN' && c('CSN-PS-CCom-000102').responde === 'ANIN' && c('ANIN1-PS-EACom-000101').responde === 'Supervisión' && c('ANIN1-PS-EACom-000101').deNombre === 'Rosa Díaz' &&
     c('ANIN1-PS-EACom-000101').para === 'Ana Ríos' && c('ANIN1-PS-EACom-000101').ctoNombre === PSC && c('ANIN1-PS-EACom-000101').contrato === 'PSC',
     '   los candidatos guardan remitente, destinatarios, organizaciones y contrato; la retroalimentacion de ANIN a ANIN la responde ANIN (lo contractual, el otro lado, como siempre)');
  const r0 = GS.gsLimpia('r', Object.assign({}, c('ANIN1-PS-EACom-000101')));
  ok(r0.deNombre === 'Rosa Díaz' && r0.deOrg === ANIN && r0.para === 'Ana Ríos' && r0.paraOrg === CSN && r0.ctoNombre === PSC, '   y el servidor los guarda (limpios)');
  ok(M.gpFechaDC('2026-10-23') === '23-oct-2026' && M.gpMesTxt('2026-09') === 'sep-2026' && M.gpMesDeTxt('sep-2026') === '2026-09' && M.gpMesTxt('') === '(sin fecha)', 'las fechas como Aconex (23-oct-2026) y los meses (sep-2026)');
  const k0 = { vence: d(-1) };
  ok(M.gpEstatusDC({ vence: d(-1) }, k0, HOY) === 'Vencido' && M.gpEstatusDC({ vence: HOY }, {}, HOY) === 'Pendiente' && M.gpEstatusDC({ respondido: HOY, vence: d(-9) }, {}, HOY) === 'Respondido' && M.gpEstatusDC({ estadoAconex: 'N/A' }, {}, HOY) === 'N/A' &&
     M.gpEstatusDC({ cerrado: HOY }, {}, HOY) === 'Cerrado', 'el estatus: vencido si paso su vencimiento sin respuesta; pendiente; respondido, cerrado o N/A');
  // lo escrito a mano: el contrato y la organizacion de la contraparte, de lo que el registro ya sabe de ese proyecto
  const reg = [Object.assign({ id: 'a' }, r0), { id: 'b', pid: 'b.p1', tipo: 'com', ref: 'MAN-1', asunto: 'A mano', de: 'ANIN', responde: 'Supervisión', contrato: 'PSC', fecha: d(-1) }];
  const Xc = M.gpDcContexto(reg, {}), cfg = { umbrales: M.GP_UMBRALES, plazos: {}, plazosPsc: {} };
  const fm = M.gpFilaDC(reg[1], M.gpReloj(reg[1], cfg, null, HOY), Xc, '100022-HOSPITAL MODELO', HOY);
  ok(fm[0] === PSC && fm[1] === '' && fm[8] === ANIN && fm[10] === CSN && fm[11] === 'Pendiente' && /^\(PSC\) Comunicación con plazo/.test(fm[2]),
     '   lo escrito a mano: su contrato y la organizacion de la supervision salen de lo importado del mismo proyecto');
  const Pv = M.gpPivote([{ dc: Array(12).fill('').map((v, i) => (i === 10 ? 'A' : i === 11 ? 'Pendiente' : '')) }, { dc: Array(12).fill('').map((v, i) => (i === 10 ? 'A' : i === 11 ? 'Vencido' : '')) }, { dc: Array(12).fill('').map((v, i) => (i === 11 ? 'Pendiente' : '')) }], 10);
  ok(Pv.cols.join() === 'Pendiente,Vencido' && Pv.filas.map(f => f.k + ':' + f.total).join() === '(en blanco):1,A:2' && Pv.tot.Pendiente === 2 && Pv.total === 3, 'una tabla del resumen: filas contra el estatus, con «(en blanco)» y sus totales');
  const wb = M.gpLibroDC(X, [{ dc: fm, nec: M.GP_DC_COLS.map(() => 'x') }], ['nota 1']);
  const w = X.read(X.write(wb, { type: 'buffer', bookType: 'xlsx' }), { type: 'buffer', cellDates: false, cellNF: true });
  const D0 = w.Sheets.DATA, R0 = X.utils.sheet_to_json(w.Sheets.RESUMEN, { header: 1, defval: '', range: 'A1:J20' });
  ok(w.SheetNames.join() === 'DATA,RESUMEN,RELOJ NEC' && X.utils.sheet_to_json(D0, { header: 1 })[0].join('|') === CAB_DC.join('|') && D0.F2.t === 'n' && /dd-mmm-yyyy/.test(D0.F2.z || '') && D0['!autofilter'] && D0['!autofilter'].ref === 'A1:L2' &&
     R0[1][1] === 'POR ORGANIZACIÓN' && R0[1][2] === 'Etiquetas de columna' && R0[2][1] === 'Etiquetas de fila' && R0[2][3] === 'Total general' && R0[1][9] === 'nota 1',
     'el Excel: DATA con las 12 columnas, las fechas como fechas (dd-mmm-yyyy, para filtrar por mes) y el filtro; RESUMEN en sus celdas (B2: POR ORGANIZACIÓN); RELOJ NEC');
}

(async () => {
  console.log('--- 2. En un navegador ---');
  const datos = fs.mkdtempSync(path.join(os.tmpdir(), 'v445-')), puerto = 47300 + Math.floor(Math.random() * 500);
  fs.mkdirSync(path.join(datos, 'portal-forma'), { recursive: true });
  fs.writeFileSync(path.join(datos, 'portal-proyectos.json'), JSON.stringify({ proyectos: [{ id: 'b.p1', nombre: '100022-HOSPITAL MODELO', hub: 'b.h', nube: 'ANIN' }] }));
  { const filas = []; for (let i = 0; i < 4; i++) filas.push({ nombre: 'DOC-' + i + '.pdf', ruta: 'Proyecto/Doc', estado: 'Aprobado', flujoId: '', fPrim: d(-40 + i) + 'T10:00:00Z', fUlt: d(-5) + 'T10:00:00Z', quien: 'X', p: 0 });
    fs.writeFileSync(path.join(datos, 'portal-forma', 'b.p1.json'), JSON.stringify({ DF: { filas, revs: [], proys: [{ id: 'b.p1', nombre: '100022-HOSPITAL MODELO', hub: 'b.h' }], conEstado: true }, incid: [], flujos: [], hoy: HOY, fecha: HOY + 'T08:00:00Z', quien: 'Erick', hub: 'b.h', archivos: 4, incidencias: 0, completitud: { completo: true } })); }
  fs.writeFileSync(path.join(datos, 'REPORTE_COM_PSC_HM.xlsx'), libroDC(RPSC)); fs.writeFileSync(path.join(datos, 'REPORTE_COM_ECC_HM.xlsx'), libroDC(RECC));
  // lo esperado, calculado aparte desde los dos reportes
  const todas = RPSC.concat(RECC), mes = (f) => M.gpFechaDe(f).slice(0, 7), cuenta = (l, i) => { const o = {}; for (const f of l) { const k = f[i] + '|' + f[11]; o[k] = (o[k] || 0) + 1; } return o; };
  const meses = [...new Set(todas.map(f => mes(f[5])))].sort(), mUlt = meses[meses.length - 1], mPen = meses[meses.length - 2];
  // (v1.455: el proyecto tiene contratista, asi que su PSC es la supervision: las tres tablas son del contratista, como en el reporte del DC, y la
  // supervision va en su tabla «Supervisión»; lo elegido en las tres tablas es del lado del contratista)
  const enU = (f) => mes(f[5]) === mUlt, mixU = RECC.some(enU) && RPSC.some(enU);
  const E = { n: todas.length, nC: RECC.length, org: cuenta(RECC, 10), tipo: cuenta(RECC, 2), resp: cuenta(RECC, 9), nUltRes: mixU ? RECC.filter(enU).length : todas.filter(enU).length, mena: RECC.filter(f => f[9] === 'Carlos Mena').length,
    aninPendC: RECC.filter(f => f[10] === ANIN && f[11] === 'Pendiente').length, mUlt, mPen, nUlt: todas.filter(f => mes(f[5]) === mUlt).length, nDos: todas.filter(f => mes(f[5]) === mUlt || mes(f[5]) === mPen).length,
    aninPend: todas.filter(f => f[10] === ANIN && f[11] === 'Pendiente').length, ultPsc: todas.filter(f => mes(f[5]) === mUlt && f[0]).length };
  const env = Object.assign({}, process.env, { PORT: String(puerto), DATOS_DIR: datos, HORA_CIERRE: '24', HORA_APERTURA: '0', ADMIN_USER: 'admin', ADMIN_PASS: 'clave-de-prueba', APS_API_BASE: 'http://127.0.0.1:1', PRUEBA_SESION: '1' });
  delete env.GH_TOKEN; delete env.GH_REPO; delete env.VISOR_ACCESO;
  const envoltorio = path.join(process.cwd(), '_srv-prueba-v445.js');
  fs.writeFileSync(envoltorio, srv.replace("const API_BASE = 'https://developer.api.autodesk.com';", "const API_BASE = process.env.APS_API_BASE || 'https://developer.api.autodesk.com';"));
  const pr = cp.spawn(process.execPath, [envoltorio], { env, cwd: process.cwd() }); let log = ''; pr.stdout.on('data', t => { log += t; }); pr.stderr.on('data', t => { log += t; });
  const pide = (r) => new Promise((resv) => { const q = http.request({ host: '127.0.0.1', port: puerto, path: r, timeout: 4000 }, (x) => { x.resume(); x.on('end', () => resv(x.statusCode)); }); q.on('error', () => resv(0)); q.on('timeout', () => { q.destroy(); resv(0); }); q.end(); });
  let listo = false; for (let i = 0; i < 80 && !listo; i++) { await new Promise(r => setTimeout(r, 500)); listo = (await pide('/acceso')) === 200; }
  ok(listo, 'el servidor arranca');
  fs.writeFileSync(path.join(datos, 'conf.json'), JSON.stringify({ B: 'http://127.0.0.1:' + puerto, SAL: SALIDA, DIR: datos, E }));
  fs.writeFileSync(path.join(datos, 'v.py'), String.raw`from playwright.sync_api import sync_playwright
import json,sys,os
C=json.load(open(sys.argv[1])); B=C["B"]; SAL=C["SAL"]; DIR=C["DIR"]; E=C["E"]
R={"err":[]}
def esp(pg, js, t=20000): pg.wait_for_function(js, timeout=t)
TAB="(()=>{const t=[...document.querySelectorAll('#gpCuerpo table.gpT')].pop(); if(!t) return {cab:[],filas:[]}; const tr=[...t.querySelectorAll('tr')]; return {cab:[...tr[0].querySelectorAll('th')].map(x=>x.innerText.trim()), filas:tr.slice(1).map(r=>[...r.children].map(c=>c.innerText.replace(/\\s+/g,' ').trim()))}})()"
PIV="(()=>{const o={}; for (const id of ['gp-pvo','gp-pvt','gp-pvr']) { const c=document.querySelector('#gpCuerpo [data-caja=\"'+id+'\"]'); if(!c){o[id]=null; continue;} const tr=[...c.querySelectorAll('table.gpPv tr')]; const cols=[...tr[0].querySelectorAll('th')].map(x=>x.innerText.trim()); const m={}; tr.slice(1,-1).forEach(r=>{const td=[...r.children]; cols.slice(1,-1).forEach((e,j)=>{const v=td[j+1].innerText.trim(); if(v) m[td[0].innerText.trim()+'|'+e]=+v;});}); o[id]={cols, m, total:tr[tr.length-1].children[tr[tr.length-1].children.length-1].innerText.trim()}; } return o;})()"
with sync_playwright() as p:
  b=p.chromium.launch()
  ctx=b.new_context(viewport={"width":1600,"height":1000}, accept_downloads=True)
  ctx.request.post(B+"/api/acceso/admin", data={"usuario":"admin","clave":"clave-de-prueba"})
  ctx.request.post(B+"/api/__prueba/sesion-autodesk", data={"token":"tk-a","nombre":"Erick","portal":True})
  pg=ctx.new_page(); pg.on("pageerror", lambda x: R["err"].append(str(x)[:300]))
  pg.goto(B+"/portal.html")
  esp(pg, "typeof gpAbre==='function' && PO.rolLeido===true && PO.portCarga && PO.portCarga.hechos===1", 60000)
  pg.click("#pGestion"); pg.wait_for_selector("#gpVentana table.gpT", timeout=30000)
  pg.click("[data-gpt='registro']"); pg.wait_for_timeout(300); pg.evaluate("GP.reg.verRep='todo'; gpPinta()")   # (v1.452: todo el registro, como antes)
  R["imp"]=[]
  for nombre in ["REPORTE_COM_PSC_HM.xlsx", "REPORTE_COM_ECC_HM.xlsx"]:
    with pg.expect_file_chooser() as fc:
      pg.click("[data-gpa='regImporta']")
    fc.value.set_files(os.path.join(DIR, nombre)); pg.wait_for_selector(".gpModal #gpImpCnt", timeout=15000); pg.wait_for_timeout(300)
    R["imp"].append({"aviso":pg.evaluate("[...document.querySelectorAll('.gpModal .gpAviso')].map(a=>a.innerText).join(' / ')"), "cnt":pg.inner_text(".gpModal #gpImpCnt"), "sub":pg.inner_text(".gpModal .gpCab .gpSub")})
    pg.click(".gpModal .gpMp .gpPrim"); esp(pg, "!document.querySelector('.gpModal')", 30000); pg.wait_for_timeout(500)
  R["tab"]=pg.evaluate(TAB); R["piv"]=pg.evaluate(PIV)
  R["meses0"]=pg.evaluate("[...document.querySelectorAll('#gpCuerpo [data-graf=\"gp-rm\"]')].map(g=>g.getAttribute('data-k'))")
  try:
    pg.locator("#gpVentana").screenshot(path=SAL+"/v1.445-registro-formato-dc.png")
  except Exception as e:
    R["cap"]=str(e)
  # Meses: el ultimo, desde el selector
  pg.click("#gpCuerpo .gpMes summary"); pg.wait_for_timeout(200)
  pg.check("#gpCuerpo input[data-gpf='regMes'][value='"+E["mUlt"]+"']"); pg.wait_for_timeout(400)
  R["m1"]={"tab":pg.evaluate(TAB), "piv":pg.evaluate(PIV), "abierto":pg.evaluate("!!document.querySelector('#gpCuerpo .gpMes[open]')"), "sum":pg.inner_text("#gpCuerpo .gpMes summary"), "chip":(pg.evaluate("(document.querySelector('#gpCuerpo .gpChip')||{}).innerText||''"))}
  pg.click("#gpCuerpo .gpMes summary"); pg.wait_for_timeout(200)
  # y el anterior, desde el grafico «Por mes»
  pg.click("#gpCuerpo [data-graf='gp-rm'][data-k='"+R["meses0"][-2]+"']"); pg.wait_for_timeout(400)
  R["m2"]={"tab":pg.evaluate(TAB), "sel":pg.evaluate("GP.reg.meses.slice().sort()")}
  pg.click("#gpCuerpo [data-graf='gp-rm'][data-k='"+R["meses0"][-2]+"']"); pg.wait_for_timeout(300)
  # el contrato PSC y Exportar a Excel (lo que se ve)
  pg.click("#gpCuerpo [data-graf='gp-rc'][data-k='PSC']"); pg.wait_for_timeout(300)
  R["psc"]=pg.evaluate(TAB)
  with pg.expect_download() as dl:
    pg.click("[data-gpa='regExcel']")
  R["xls"]={"nombre":dl.value.suggested_filename}; ruta=os.path.join(DIR, "bajado.xlsx"); dl.value.save_as(ruta); R["xls"]["ruta"]=ruta
  pg.click("[data-gpa='regQuita']"); pg.wait_for_timeout(300)
  R["quita"]={"n":len(pg.evaluate(TAB)["filas"]), "sel":pg.evaluate("GP.reg.meses.length")}
  # una celda del resumen: Para organizacion = ANIN, Pendiente
  pg.click("#gpCuerpo [data-caja='gp-pvo'] td[data-k='AUTORIDAD NACIONAL DE INFRAESTRUCTURA'][data-i='Pendiente']"); pg.wait_for_timeout(300)
  R["celda"]={"tab":pg.evaluate(TAB), "piv":pg.evaluate(PIV), "chip":pg.evaluate("(document.querySelector('#gpCuerpo .gpChip')||{}).innerText||''")}
  pg.click("[data-gpa='regQuita']"); pg.wait_for_timeout(300)
  # se agranda, y alli tambien filtra
  pg.click("#gpCuerpo [data-caja='gp-pvr'] button.zoom"); pg.wait_for_selector("#gpZoom table.gpPv", timeout=5000)
  pg.click("#gpZoom td[data-k='Carlos Mena']"); pg.wait_for_timeout(400)
  R["zoom"]={"tit":pg.inner_text("#gpZoom .gpCab b"), "n":len(pg.evaluate(TAB)["filas"]), "resp":pg.evaluate("GP.reg.resp")}
  pg.click("#gpZoom [data-gpm='x']") if pg.query_selector("#gpZoom [data-gpm='x']") else None
  pg.evaluate("GP.reg.resp=null; gpPinta()"); pg.wait_for_timeout(300)
  # el formulario: «De» y «Destinatarios»
  pg.click("[data-gpa='regNuevo']"); pg.wait_for_selector(".gpModal #gpF_deNombre")
  pg.select_option(".gpModal #gpF_contrato", "PSC"); pg.fill(".gpModal #gpF_ref", "MAN-PSC-1"); pg.fill(".gpModal #gpF_asunto", "Escrito a mano"); pg.fill(".gpModal #gpF_deNombre", "Rosa Díaz"); pg.fill(".gpModal #gpF_para", "Ana Ríos")
  pg.click(".gpModal .gpMp .gpPrim"); esp(pg, "!document.querySelector('.gpModal')", 15000); pg.wait_for_timeout(500)
  R["man"]=[f for f in pg.evaluate(TAB)["filas"] if 'MAN-PSC-1' in f]
  R["srv"]=[{k:v.get(k,'') for k in ['ref','deNombre','deOrg','para','paraOrg','ctoNombre','estadoAconex']} for kk,v in ctx.request.get(B+"/api/gestion").json().get("doc", {}).items() if kk.startswith('r:')]
  b.close()
print(json.dumps(R))
`);
  const salida = await new Promise((resv) => { const pp = cp.spawn('python3', [path.join(datos, 'v.py'), path.join(datos, 'conf.json')]); let so = '', se = ''; pp.stdout.on('data', t => { so += t; }); pp.stderr.on('data', t => { so += ''; se += t; }); pp.on('close', () => resv({ so, se })); });
  let B = null; try { B = JSON.parse(salida.so.trim().split('\n').pop()); } catch (e) { B = null; }
  pr.kill(); try { fs.unlinkSync(envoltorio); } catch (e) {}
  if (B && process.env.V445_DEPURA) fs.writeFileSync(process.env.V445_DEPURA, JSON.stringify({ B, E }, null, 1));
  if (!B) { ok(false, 'el portal se abrio en el navegador'); console.log(salida.se.slice(-3000), log.slice(-1500)); }
  else {
    ok(!B.err.length, 'sin errores de JavaScript' + (B.err.length ? ': ' + B.err.join(' | ') : ''));
    ok(B.imp.length === 2 && B.imp.every(x => /reporte de pendientes/.test(x.aviso)) && /^6 comunicación\(es\) · 6 marcada\(s\)/.test(B.imp[0].cnt) && /^4 comunicación\(es\) · 4 marcada\(s\)/.test(B.imp[1].cnt),
       'importar los dos reportes del DC (PSC y ECC): son reportes de pendientes y entran enteros, tambien la retroalimentacion (' + B.imp.map(x => x.cnt).join(' / ') + ')');
    const cab = B.tab.cab;
    ok(cab.slice(0, 12).join('|') === M.GP_DC_COLS.join('|') && cab.slice(12).join('|') === 'Reloj NEC|Proyecto|' && B.tab.filas.length === E.n, 'la tabla: las 12 columnas del formato del DC, y al lado el reloj NEC y el proyecto (' + B.tab.filas.length + ' comunicaciones)');
    const f101 = B.tab.filas.find(f => f[3] === 'ANIN1-PS-EACom-000101') || [], f204 = B.tab.filas.find(f => f[3] === 'ANIN-FB-000204') || [];
    ok(f101[0] === PSC.slice(0, 36) + '…' && f101[1] === '' && f101[7] === 'Rosa Díaz' && f101[8] === ANIN && f101[9] === 'Ana Ríos' && f101[10] === CSN && f101[11] === 'Vencido' && f101[5] === M.gpFechaDC(d(-48)) &&
       f204[1] === ECC.slice(0, 36) + '…' && f204[0] === '' && f204[11] === 'Pendiente',
       '   cada correo como en el reporte: el contrato en su columna (PSC o ECC), remitente, destinatario, organizaciones, «23-oct-2026» y el estatus');
    const igual = (m, esperado) => Object.keys(esperado).every(k => m[k] === esperado[k]) && Object.keys(m).length === Object.keys(esperado).length;
    ok(B.piv['gp-pvo'] && igual(B.piv['gp-pvo'].m, E.org) && igual(B.piv['gp-pvt'].m, E.tipo) && igual(B.piv['gp-pvr'].m, E.resp) && B.piv['gp-pvo'].total === String(E.nC) && B.piv['gp-pvo'].cols.join('|') === 'Etiquetas de fila|Pendiente|Vencido|Total general',
       'el resumen como el del DC: por organizacion, por tipo y por responsable contra Pendiente / Vencido, con las cifras calculadas aparte (v1.455: las del contratista)');
    ok(B.m1.tab.filas.length === E.nUlt && B.m1.tab.filas.every(f => M.gpFechaDe(f[5]).slice(0, 7) === E.mUlt) && B.m1.piv['gp-pvo'].total === String(E.nUltRes) && B.m1.abierto && new RegExp(M.gpMesTxt(E.mUlt)).test(B.m1.sum) && /meses/.test(B.m1.chip),
       '«Meses»: ' + M.gpMesTxt(E.mUlt) + ' -> ' + E.nUlt + ' comunicaciones en la tabla y en el resumen (la lista sigue abierta para marcar otro)');
    ok(B.m2.tab.filas.length === E.nDos && B.m2.sel.join() === [E.mPen, E.mUlt].join(), '   y otro mes desde el grafico «Por mes»: los dos a la vez (' + E.nDos + ')');
    ok(B.psc.filas.length === E.ultPsc && B.psc.filas.every(f => f[0] && !f[1]), '   con el contrato PSC: ' + E.ultPsc + ' (solo la columna PSC llena)');
    let xls = null;
    const lee = path.join(datos, 'lee.py');
    fs.writeFileSync(lee, "import openpyxl,json,sys\nwb=openpyxl.load_workbook(sys.argv[1])\nd=wb['DATA']\nr=wb['RESUMEN']\nprint(json.dumps({'hojas':wb.sheetnames,'cab':[c.value for c in d[1]],'n':d.max_row-1,'f2':type(d['F2'].value).__name__,'z':d['F2'].number_format,'filtro':d.auto_filter.ref,'b2':r['B2'].value,'b3':r['B3'].value,'psc':all(d.cell(i,1).value and not d.cell(i,2).value for i in range(2,d.max_row+1)),'notas':[r.cell(i,10).value for i in range(2,9)]}, default=str))\n");
    try { xls = JSON.parse(cp.execFileSync('python3', ['-I', lee, B.xls.ruta]).toString()); } catch (e) { xls = null; console.log(String(e.stderr || e.message).slice(-500)); }
    ok(xls && /^REPORTE_COM_PSC_PORTAFOLIO_\d{8}_[a-z]{3}-\d{4}\.xlsx$/.test(B.xls.nombre) && /^Portada,DATA,RESUMEN,RELOJ NEC(,AVANCE POR REPORTE)?$/.test(xls.hojas.join()) && xls.cab.join('|') === M.GP_DC_COLS.join('|') && xls.n === E.ultPsc && xls.psc && xls.f2 === 'datetime' && /dd-mmm-yyyy/.test(xls.z) && xls.filtro === 'A1:L' + (E.ultPsc + 1) &&
       xls.b2 === 'POR ORGANIZACIÓN' && xls.b3 === 'Etiquetas de fila' && xls.notas.some(t => /Meses \(fecha del correo\): /.test(t || '')),
       '«Exportar a Excel» con lo que se ve: ' + B.xls.nombre + ' — (v1.462: la «Portada» institucional) DATA (las 12 columnas, ' + (xls ? xls.n : '?') + ' filas, fechas de verdad con su filtro), RESUMEN (B2: POR ORGANIZACIÓN) y RELOJ NEC (v1.452: y AVANCE POR REPORTE si hay reportes); al costado, los filtros');
    ok(B.quita.n === E.n && B.quita.sel === 0, '«Quitar» suelta los meses y lo demas');
    ok(B.celda.tab.filas.length === E.aninPendC && B.celda.tab.filas.every(f => f[10] === ANIN && f[11] === 'Pendiente') && /para AUTORIDAD NACIONAL DE INFRAESTRUCTURA/.test(B.celda.chip) && /estatus Pendiente/.test(B.celda.chip),
       'una celda del resumen (Para organizacion ANIN, Pendiente) filtra todo: ' + E.aninPendC + ' comunicaciones (v1.455: del contratista, como la tabla)');
    ok(B.zoom.resp === 'Carlos Mena' && B.zoom.n === E.mena && /responsable/i.test(B.zoom.tit), '«ver en grande» del resumen por responsable, y alli el clic tambien filtra (Carlos Mena: ' + E.mena + ', del contratista)');
    const man = (B.man || [])[0] || [];
    ok(man[7] === 'Rosa Díaz' && man[9] === 'Ana Ríos' && man[0] === PSC.slice(0, 36) + '…' && man[8] === CSN && man[10] === ANIN, 'el formulario con «De» y «Destinatarios»; lo demas sale de lo importado (el contrato PSC y la organizacion de la supervision, que lo envia; responde ANIN)');
    const s101 = (B.srv || []).find(x => x.ref === 'ANIN1-PS-EACom-000101') || {};
    ok(s101.deNombre === 'Rosa Díaz' && s101.para === 'Ana Ríos' && s101.paraOrg === CSN && s101.ctoNombre === PSC && s101.estadoAconex === 'Vencido', 'en el servidor quedan remitente, destinatario, organizaciones, contrato y el estado de Aconex');
    ok(!B.cap && fs.existsSync(path.join(SALIDA, 'v1.445-registro-formato-dc.png')), 'captura: v1.445-registro-formato-dc.png');
  }
  fs.rmSync(datos, { recursive: true, force: true });
  if (fallos) { console.log('\n== ' + fallos + ' FALLOS =='); process.exit(1); }
  console.log('\n== v1.445 EN ORDEN ==');
})().catch(e => { console.log('FALLO (excepcion): ' + (e && e.stack || e)); process.exit(1); });
