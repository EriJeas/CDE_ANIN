/*
 * BATERIA v1.447 — EL TABLERO DEL PROYECTO, REORDENADO: «FLUJOS AUTODESK FORMA» Y «ACONEX».
 *
 * Erick (6/11/2026): el boton 1 se llama «Flujos Autodesk Forma»; dentro, A (Estimacion de avance) igual; B (Estado de incidencias y
 * documentos) con los graficos de la portada y un acumulado de incidencias abiertas y cerradas (un grafico, dos curvas); C (Estado de
 * flujos de revision) igual; D, los dos de antes juntos como «Graficos complementarios»; E «Detalle de incidencias» (lo que era
 * «Flujos de trabajo e incidencias»); G «Aconex y flujos de revision», SOLO en Oxapampa (el flujo de revision enlazado con su
 * comunicacion Aconex). El boton 2 se llama «Aconex» con «Registro ACONEX» y «Alertas propuestas» (lo de la gestion del portafolio).
 * Se prueba (proyectos, personas y correos inventados):
 *   1. lo puro: el acumulado de abiertas y cerradas (sus dos curvas restan lo mismo que el acumulado de siempre, dia a dia); la clave
 *      del correo de Aconex y la del nombre del flujo; el cruce (con comunicacion, sin ella, comunicacion sin flujo);
 *   2. en un navegador, con el servidor real: los dos botones y las subpestañas; B con las ranuras de la portada, el acumulado nuevo
 *      (cifras calculadas aparte), sus clics y «ver en grande»; C con sus donas y la tabla de archivos; D con la linea de tiempo y los
 *      complementarios; E; G con sus graficos que filtran la tabla; «Aconex» con la gestion del proyecto dentro (sus dos pestañas,
 *      solo sus comunicaciones) y de vuelta flotante al salir; otro proyecto sin G; un miembro igual; el enlace compartido sin
 *      «Aconex» ni G; sin errores de JavaScript.
 */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process'), http = require('http'), vm = require('vm'), crypto = require('crypto');
let fallos = 0;
const ok = (c, m) => { if (c) console.log('  OK  ' + m); else { console.log('FALLO ' + m); fallos++; } };
const srv = fs.readFileSync('server.js', 'utf8'), po = fs.readFileSync('public/js/portal.js', 'utf8'), gp = fs.readFileSync('public/js/gestion-portafolio.js', 'utf8'), app = fs.readFileSync('public/js/app.js', 'utf8'), html = fs.readFileSync('public/portal.html', 'utf8');
const { declaracion } = require('./reporte-forma');
const SALIDA = fs.existsSync('/mnt/user-data/outputs') ? '/mnt/user-data/outputs' : os.tmpdir();

console.log('--- 0. Donde esta cada cosa ---');
ok(po.includes("b('docs', 'Flujos Autodesk Forma', PO.pestana !== 'ax')") && po.includes("(poAconexVisible() ? b('ax', 'Aconex', PO.pestana === 'ax') : '')") && /function poCambiaPestana\(v[,)]/.test(po) &&
   po.includes("const PO_FAF = new Set(['docs', 'pb', 'fi', 'axf']);") && po.includes('function poSubPests(p) {') && po.includes('function poAxfHtml(p, det) {') && po.includes('function poAcumDosCaja(inc, Fi, det) {') &&
   po.includes("['acum2', true, '', '']") && po.includes('function poPortDevuelve() {') && po.includes('function poAxMonta(p) {'),
   'el portal: los dos botones, las subpestañas, el acumulado nuevo, la portada del proyecto, el cruce de Oxapampa y «Aconex»');
ok(gp.includes("const GP_DOCK_PESTS = [['registro', 'Dashboard Aconex'], ['alertas', 'Alertas propuestas']];") && gp.includes('function gpDock(host, pid) {') && gp.includes('function gpUndock() {') && gp.includes('function gpRegistroDe(pid, nombre, alListo) {'),
   'la gestion: se monta dentro del proyecto con sus dos pestañas y vuelve a su ventana');
ok(/<script src="js\/portal\.js\?v=545"><\/script>/.test(html) && /js\/gestion-portafolio\.js\?v=545/.test(html), 'token de cache 514');

console.log('--- 1. Lo puro ---');
const C = { console, Date, Math, JSON, Map, Set, Number, String, Object, Array, RegExp };
vm.createContext(C);
vm.runInContext([declaracion(po, 'poDiaDe'), declaracion(po, 'poAcumDosSerie'), declaracion(po, 'poAxClaves'), declaracion(po, 'poAxClaveCorreo'), declaracion(po, 'poAxfCruza'), declaracion(app, 'dfNetoSerie')].join('\n') +
  '\n;this.__M = { poAcumDosSerie, poAxClaves, poAxClaveCorreo, poAxfCruza, dfNetoSerie };', C);
const P = C.__M;
// incidencias inventadas: estados de Forma, cierres el mismo dia, despues, sin fecha de cierre (cuenta su ultima actualizacion) y uno «antes» de crearse
const EST = ['Abierto', 'Borrador', 'Pendiente', 'Cerrado', 'En revisión', 'Cerrado', 'Completada', 'Cerrado'];
const dia = (n) => new Date(Date.UTC(2026, 6, 1) + n * 86400000).toISOString().slice(0, 10);
const INC = [];
for (let n = 0; n < 64; n++) { const e = EST[n % EST.length], f = dia((n * 7) % 90), cerr = e === 'Cerrado'; INC.push({ e, f, fc: cerr ? (n % 5 === 0 ? '' : n % 11 === 0 ? dia((n * 7) % 90 - 3) : dia((n * 7) % 90 + (n % 13))) : '', fu: dia((n * 7) % 90 + 20) }); }
{
  const porDia = P.poAcumDosSerie(INC.map(x => ({ estado: x.e, f: x.f, fc: x.fc || (x.e === 'Cerrado' ? x.fu : '') })));
  const neto = P.dfNetoSerie(INC, dia(100)), mN = new Map(neto.map(r => [r.dia, r.total]));
  const igual = porDia.every(r => mN.get(r.dia) === r.abiertas - r.cerradas) && porDia.length === neto.length;
  const ult = porDia[porDia.length - 1], nCerr = INC.filter(x => x.e === 'Cerrado').length;
  ok(igual && ult.abiertas === INC.length && ult.cerradas === nCerr,
     'el acumulado de abiertas y cerradas: la roja suma todas por su fecha de creacion (' + ult.abiertas + '), la verde las cerradas por su fecha de cierre (' + ult.cerradas + '); dia a dia, la distancia es el acumulado de siempre (' + porDia.length + ' dias)');
  const mal = P.poAcumDosSerie([{ estado: 'Cerrado', f: '2026-07-10', fc: '2026-07-05' }, { estado: 'Abierto', f: '' }]);
  ok(mal.length === 1 && mal[0].dia === '2026-07-10' && mal[0].cierres === 1, '   un cierre con fecha anterior a su creacion cuenta el dia en que se creo; sin fecha de creacion no entra');
}
ok(P.poAxClaveCorreo('ABC-EC-CCom-000123') === 'CCOM-123' && P.poAxClaveCorreo('CSN-PS-REWN-000104') === 'REWN-104' && P.poAxClaveCorreo('') === '' &&
   JSON.stringify(P.poAxClaves('CCom-000123_Informe de personal')) === '["CCOM-123"]' && JSON.stringify(P.poAxClaves('EACom 105 y RFI_000300 rev2')) === '["EACOM-105","RFI-300"]',
   'la clave: la del correo es su ultimo «tipo-numero» (ABC-EC-CCom-000123 → CCOM-123); la del flujo, la que lleva en su nombre (con guion, subrayado o espacio y sin los ceros)');
{
  const z = (id, ref, est) => ({ r: { id, ref }, k: {}, dc: ['', '', 'Tipo ' + id, ref, 'Asunto ' + id, '', '', '', '', '', '', est], reloj: 'En plazo' });
  const reg = [z('a', 'CSN-PS-CCom-000102', 'Pendiente'), z('b', 'ANIN1-PS-EACom-000105', 'Respondido'), z('c', 'CSN-PS-REWN-000104', 'Vencido')];
  const fl = [{ s: 1, n: 'CCom-000102_Informe mensual', e: 'Aprobado' }, { s: 2, n: 'EACom-0105 cronograma', e: 'En revisión' }, { s: 3, n: 'Planos de arquitectura', e: 'Aprobado' }, { s: 4, n: 'CCom-102 levantamiento', e: 'Rechazado' }];
  const X = P.poAxfCruza(fl, reg), v = (k) => X.filter(x => x['vínculo'] === k).length;
  ok(X.length === 5 && v('Flujo con correo Aconex') === 3 && v('Flujo sin correo Aconex') === 1 && v('Correo Aconex sin flujo') === 1 &&
     X.find(x => x.fl && x.fl.s === 4).z.r.id === 'a' && X.find(x => !x.fl).z.r.id === 'c' && X.find(x => x.fl && x.fl.s === 2)['estatus Aconex'] === 'Respondido',
     'el cruce: cada flujo con su comunicacion (dos flujos pueden ser de la misma), el que no tiene, y la comunicacion sin flujo (5 filas)');
}

(async () => {
  console.log('--- 2. El servidor real y el tablero en un navegador ---');
  const datos = fs.mkdtempSync(path.join(os.tmpdir(), 'v447-')), puerto = 44100 + Math.floor(Math.random() * 400);
  fs.mkdirSync(path.join(datos, 'portal-forma'), { recursive: true }); fs.mkdirSync(path.join(datos, 'gestion'), { recursive: true });
  const proys = [{ id: 'b.p1', nombre: '100099-HOSPITAL DE OXAPAMPA', hub: 'b.h' }, { id: 'b.p2', nombre: '100022-HOSPITAL MODELO', hub: 'b.h' }];
  fs.writeFileSync(path.join(datos, 'portal-proyectos.json'), JSON.stringify({ proyectos: proys.map(p => ({ id: p.id, nombre: p.nombre, hub: p.hub, nube: 'ANIN' })), fecha: '2026-11-05' }));
  const HOY = '2026-11-05', T = {};
  const NOMBRES_FL = ['CCom-000102_Informe mensual', 'EACom-000105_Cronograma', 'RFI-000300 Detalle de muros', 'Planos de arquitectura', 'CCom-000102_Levantamiento'];
  for (let pi = 0; pi < 2; pi++) {
    const filas = [], incid = [], flujos = [], revs = [], N = pi ? 24 : 36;
    for (let n = 0; n < N; n++) {
      const nom = 'DOC-' + (n + pi * 100) + '.pdf', ruta = (n % 3 ? '01 ESTUDIO' : '02 PLANOS') + '/SUB' + (n % 4), fl = n < 5 ? n + 1 : 0;
      filas.push({ nombre: nom, ruta, nivel1: ruta.split('/')[0], nivel2: ruta.split('/')[1], nivel3: '', desc: '', estado: ['Aprobado', 'Rechazado', 'En revision', ''][n % 4], flujo: fl ? 'Flujo ' + fl : '', flujoId: fl ? '#' + fl : '',
        fPrim: '2026-0' + (1 + n % 8) + '-1' + (n % 9) + 'T10:00:00Z', fUlt: '2026-09-0' + (1 + n % 8) + 'T10:00:00Z', quien: n % 3 ? 'Ana' : 'Beto', quienUlt: 'Ana', version: 1, nVer: 1, peso: 1000, k: 'K' + pi + '_' + n, p: 0 });
      const e = EST[n % EST.length], cerr = e === 'Cerrado', f = '2026-' + String(6 + (n % 4)).padStart(2, '0') + '-' + String(3 + (n * 5) % 24).padStart(2, '0');
      incid.push({ p: 0, e, v: n % 5 ? 'En plazo' : 'Vencida', c: 'Plantilla ' + (n % 2 ? 'A' : 'B'), t: 'Revisores - ANIN', o: n % 3 ? 'Ana' : 'Beto', a: 'Consultor', f, n: n + 1, ti: 'Inc ' + (n + 1), d: 'desc ' + (n % 5),
        cr: ['Crítica', 'Moderada', 'Leve'][n % 3], im: '', ri: '', di: '', fv: '', fc: cerr ? '2026-10-' + String(1 + n % 20).padStart(2, '0') : '', fu: '2026-10-25', du: '', doc: nom });
    }
    for (let s = 1; s <= 5; s++) {
      const n = pi ? 'Flujo general ' + s : NOMBRES_FL[s - 1], e = ['Aprobado', 'En revisión', 'Aprobado', 'Rechazado', 'En revisión'][s - 1];
      flujos.push({ p: 0, e, w: 'WF_BIM', f: '2026-05-0' + s, v: 'En plazo', n, s });
      revs.push({ p: 0, s, e, n, creado: '2026-05-0' + s, fin: s % 2 ? '2026-06-0' + s : '', quien: s % 2 ? 'Ana' : '', arch: 1, ap: s % 2, re: s === 4 ? 1 : 0, ronda: s === 4 ? 2 : 1 });
    }
    T[proys[pi].id] = { incid, revs };
    fs.writeFileSync(path.join(datos, 'portal-forma', proys[pi].id + '.json'), JSON.stringify({ DF: { filas, proys: [proys[pi]], revs, conEstado: true }, incid, flujos, hoy: HOY, fecha: HOY + 'T15:00:00Z', quien: 'Erick', hub: 'b.h',
      archivos: filas.length, incidencias: incid.length, chinchetas: true, estadosForma: true, completitud: { completo: true } }));
  }
  // el registro Aconex (la gestion): tres comunicaciones de Oxapampa (dos con su flujo) y una del otro proyecto
  const T0 = Date.now() - 86400000, reg = {}, com = (k, pid, ref, asunto, tipoA, de, cto, resp, fecha, vence) => { reg['r:rv447' + k] = { pid, tipo: 'com', ref, asunto, aconexTipo: tipoA, de, contrato: cto, responde: resp, fecha, vence, origen: 'excel', por: 'Erick', cuando: T0, quien: 'Erick' }; };
  com(1, 'b.p1', 'CSN-PS-CCom-000102', 'OX - Remisión del informe mensual', '(PSC) Comunicación del Consultor', 'Consultor', 'PSC', 'ANIN', '2026-10-20', '2026-11-20');
  com(2, 'b.p1', 'ANIN1-PS-EACom-000105', 'OX - Solicitud de corrección del cronograma', '(PSC) Comunicación del Agente del Empleador', 'ANIN', 'PSC', 'Consultor', '2026-10-22', '2026-10-30');
  com(3, 'b.p1', 'CSN-PS-REWN-000104', 'OX - Respuesta a la alerta temprana 03', '(PSC) Respuesta a Notificación de Alerta Temprana', 'Consultor', 'PSC', 'ANIN', '2026-10-28', '2026-11-28');
  com(4, 'b.p2', 'CDS-EC-CCom-000201', 'HM - Consulta sobre acabados', '(ECC) Comunicación del Contratista', 'Contratista', 'ECC', 'ANIN', '2026-10-15', '2026-11-15');
  reg['r:rv4472'].respondido = '2026-10-27';   // (respondida: su estatus no depende del dia en que corre la prueba)
  fs.writeFileSync(path.join(datos, 'gestion', 'gestion-portafolio.json'), JSON.stringify(reg));
  const manana = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  fs.writeFileSync(path.join(datos, 'portal-enlaces.json'), JSON.stringify([{ id: 'e1', nombre: 'Prueba', vence: manana, huella: crypto.createHash('sha256').update('enlace|CODIGO-V447-ABCDEFG').digest('hex') }]));
  // lo esperado, aparte
  const X = {};
  { const inc = T['b.p1'].incid, cerr = inc.filter(x => x.e === 'Cerrado').length, crit = inc.filter(x => x.cr === 'Crítica'), cc = crit.filter(x => x.e === 'Cerrado').length;
    X.ab = inc.length; X.ce = cerr; X.crit = { ab: crit.length, ce: cc };
    const dias = [...new Set(inc.map(x => x.f))].sort(); X.dia0 = dias[0]; X.dia0n = inc.filter(x => x.f === X.dia0).length; X.inc = inc.length; }
  const env = Object.assign({}, process.env, { PORT: String(puerto), DATOS_DIR: datos, HORA_CIERRE: '24', HORA_APERTURA: '0', ADMIN_USER: 'admin', ADMIN_PASS: 'clave-de-prueba', APS_API_BASE: 'http://127.0.0.1:1', PRUEBA_SESION: '1',
    SESSION_SECRET: 'secreto-de-sesion-de-prueba-v447' });
  delete env.GH_TOKEN; delete env.GH_REPO; delete env.VISOR_ACCESO;
  const envoltorio = path.join(process.cwd(), '_srv-prueba-v447.js');
  fs.writeFileSync(envoltorio, srv.replace("const API_BASE = 'https://developer.api.autodesk.com';", "const API_BASE = process.env.APS_API_BASE || 'https://developer.api.autodesk.com';"));
  const pr = cp.spawn(process.execPath, [envoltorio], { env, cwd: process.cwd() }); let log = ''; pr.stdout.on('data', t => { log += t; }); pr.stderr.on('data', t => { log += t; });
  const pide = (r) => new Promise((resv) => { const q = http.request({ host: '127.0.0.1', port: puerto, path: r, timeout: 4000 }, (x) => { x.resume(); x.on('end', () => resv(x.statusCode)); }); q.on('error', () => resv(0)); q.on('timeout', () => { q.destroy(); resv(0); }); q.end(); });
  let listo = false; for (let i = 0; i < 80 && !listo; i++) { await new Promise(r => setTimeout(r, 500)); listo = (await pide('/acceso')) === 200; }
  ok(listo, 'el servidor arranca');
  fs.writeFileSync(path.join(datos, 'conf.json'), JSON.stringify({ B: 'http://127.0.0.1:' + puerto, SAL: SALIDA }));
  fs.writeFileSync(path.join(datos, 'v.py'), String.raw`from playwright.sync_api import sync_playwright
import json,sys
C=json.load(open(sys.argv[1])); B=C["B"]; SAL=C["SAL"]
R={"err":[]}
Q=r"""(()=>{const t=(e)=>((e||{}).textContent||'').replace(/\s+/g,' ').trim(); const vis=(e)=>!!e && !!(e.offsetWidth||e.offsetHeight||e.getClientRects().length);
 const hints=(sel)=>[...document.querySelectorAll(sel)].filter(vis).map(c=>t(c.querySelector(':scope > .hint, h2 span')).slice(0,44));
 const gv=document.getElementById('gpVentana'); const tAx=[...document.querySelectorAll('#pAconexCasa table.gpT')].find(x=>/No\. de correo/.test(t(x.querySelector('tr'))));
 const ac2=document.querySelector('#pAcumDosCaja svg'); const lab=ac2?[...ac2.querySelectorAll('text')].map(x=>x.textContent).find(x=>/sin resolver/.test(x))||'':'';
 return {pests:[...document.querySelectorAll('#pTabCont .pests button')].map(b=>t(b)+(b.classList.contains('on')?'*':'')),
  subs:[...document.querySelectorAll('#pFormaVivo .pCajBtns button[data-caj], #pFormaVivo .pCajBtns button[data-pest]')].filter(vis).map(b=>t(b)+(b.classList.contains('on')?'*':'')),
  pestana:PO.pestana, caj:PO.cajetin||'1', filtros:JSON.stringify(PO.filtros||{}),
  cajOn:[...document.querySelectorAll('#pCajetines > .pCaj.on')].filter(vis).map(c=>c.id),
  slots:[...document.querySelectorAll('#pPortRep > [data-slot]')].filter(vis).map(s=>s.getAttribute('data-slot')+':'+t(s.querySelector('.hint, h2 span')).slice(0,40)),
  acum2:lab, acum2En:(document.getElementById('pAcumDosCaja')||{parentElement:null}).parentElement?(document.getElementById('pAcumDosCaja').parentElement.getAttribute('data-slot')||document.getElementById('pAcumDosCaja').parentElement.id):'',
  puntos:ac2?ac2.querySelectorAll('circle[data-graf]').length:0,
  cajas:[...document.querySelectorAll('#pTabGraf .caja h2')].filter(vis).map(h=>t(h).replace('⤢','').trim().replace(/ \(\d[^)]*\)$/,'')),
  grafSlot:[...document.querySelectorAll("#pPortRep > [data-slot='graf'] .caja h2")].filter(vis).map(h=>t(h).replace('⤢','').trim().replace(/ \(\d[^)]*\)$/,'')),
  grafEn:(document.getElementById('pTabGraf')||{parentElement:null}).parentElement?document.getElementById('pTabGraf').parentElement.id||document.getElementById('pTabGraf').parentElement.className:'',
  kpis:[...document.querySelectorAll('#pTabCont .kpi')].map(k=>k.innerText.replace(/\s+/g,' ').trim()),
  c4:hints('#pCaj4 .pCajRejilla > div'), c4arch:!!document.querySelector('#pCaj4 #dfBiTabla'), c5:hints('#pCaj5 .pCajRejilla > div'), c5graf:!!document.querySelector('#pCaj5 #pTabGraf'),
  archFilas:document.querySelectorAll('#pPortRep #dfBiTabla tbody tr').length, busArch:[...document.querySelectorAll('#pRep .pBusca')].filter(b=>b.__tabla && b.__tabla.closest('#dfBiTabla')).map(b=>vis(b)),
  axf:document.querySelectorAll('#pTabGraf table.pAxf tr').length-1, axfCab:[...document.querySelectorAll('#pTabGraf table.pAxf tr:first-child th')].map(t),
  axfVin:[...document.querySelectorAll('#pTabGraf table.pAxf tr')].slice(1).map(r=>t(r.children[0])+'|'+t(r.children[7])),
  gpDock:!!document.querySelector('#pAconexCasa #gpVentana.gpDock'), gpVis:vis(gv), gpEnBody:!!gv && gv.parentElement===document.body, gpCab:vis(document.querySelector('#gpVentana .gpCab, #gpVentana [data-arrastre]')),
  gpTabs:[...document.querySelectorAll('#gpVentana #gpPests button')].filter(vis).map(b=>t(b).replace(/\s*\d+$/,'')+(b.classList.contains('on')?'*':'')),
  gpFilas:tAx?tAx.querySelectorAll('tr').length-1:-1, gpRefs:tAx?[...tAx.querySelectorAll('tr')].slice(1).map(r=>t(r.children[3])):[], gpSel:vis(document.querySelector('#gpVentana [data-gpf="regPid"]')),
  axCasa:vis(document.getElementById('pAconexCasa')), forma:vis(document.getElementById('pFormaDentro'))}})()"""
LISTO="typeof PO_FORMA!=='undefined' && PO_FORMA.pid==='__portafolio' && PO_FORMA.estado==='listo' && PO.portCarga && PO.portCarga.hechos===PO.portCarga.total"
def espera(pg, ms=1500):
  pg.wait_for_timeout(ms)
def entra(ctx, nombre, url="/portal.html", listo=LISTO):
  pg=ctx.new_page(); pg.on("pageerror", lambda x: R["err"].append(nombre+": "+str(x)[:300]))
  pg.goto(B+url); pg.wait_for_function(listo, timeout=90000); espera(pg, 1200)
  return pg
def proyecto(pg, pk):
  pg.click(".pCard[data-pk='"+pk+"']"); espera(pg, 1500); pg.click("#pPortVer")
  pg.wait_for_function("PO.sel==='"+pk+"' && PO_FORMA.pid==='"+pk+"' && PO_FORMA.estado==='listo' && !!document.querySelector('#pFormaVivo .pCajBtns')", timeout=60000); espera(pg, 1500)
def cap(pg, nombre):
  try: pg.screenshot(path=SAL+"/"+nombre, full_page=True)
  except Exception as e: R["cap"]=R.get("cap","")+nombre+": "+str(e)
with sync_playwright() as p:
  b=p.chromium.launch()
  ctx=b.new_context(viewport={"width":1600,"height":1100})
  ctx.request.post(B+"/api/acceso/admin", data={"usuario":"admin","clave":"clave-de-prueba"})
  ctx.request.post(B+"/api/__prueba/sesion-autodesk", data={"token":"tk-a","nombre":"Erick","portal":True})
  pg=entra(ctx, "admin")
  proyecto(pg, "b.p1"); R["ini"]=pg.evaluate(Q)
  # B: Estado de incidencias y documentos
  pg.click("#pFormaVivo .pCajBtns [data-caj='2']"); pg.wait_for_function("!!document.querySelector(\"#pPortRep > [data-slot='acum2'] #pAcumDosCaja\") && !!document.querySelector(\"[data-caja='px-i:cr']\")", timeout=30000); espera(pg)
  R["pb"]=pg.evaluate(Q)
  pg.evaluate("poIzq(true)"); espera(pg, 600); cap(pg, "v1.447-estado-incidencias-documentos.png")
  pg.click("[data-caja='px-i:cr'] svg g[data-k='Crítica']"); espera(pg); R["pbCrit"]=pg.evaluate(Q)
  pg.click("#pQuitarFiltros"); espera(pg)
  pg.click("#pAcumDosCaja circle[data-graf='px-i:día de creación'][data-k='"+C["D0"]+"']"); espera(pg); R["pbDia"]=pg.evaluate(Q)
  pg.click("#pQuitarFiltros"); espera(pg)
  pg.click("#pAcumDosCaja button.zoom"); espera(pg, 800)
  R["zoom"]=pg.evaluate("[document.getElementById('pZoom').style.display, document.getElementById('pZoomTit').textContent, document.querySelectorAll('#pZoomCuerpo circle[data-graf]').length]")
  pg.click("#pZoomCuerpo circle[data-graf='px-i:día de creación'][data-k='"+C["D0"]+"']"); espera(pg); R["zoomDia"]=pg.evaluate(Q)
  pg.evaluate("poZoomCierra(); const q=document.getElementById('pQuitarFiltros'); if (q) q.click();"); espera(pg)
  # C, D, A
  pg.click("#pFormaVivo .pCajBtns [data-caj='4']"); espera(pg, 2200); R["c"]=pg.evaluate(Q)
  pg.click("#pFormaVivo .pCajBtns [data-caj='2']"); pg.wait_for_function("!!document.querySelector(\"#pPortRep > [data-slot='acum2'] #pAcumDosCaja\")", timeout=30000); espera(pg); R["pb2"]=pg.evaluate(Q)
  pg.click("#pFormaVivo .pCajBtns [data-caj='4']"); espera(pg, 2200); R["c2"]=pg.evaluate(Q)
  pg.click("#pFormaVivo .pCajBtns [data-caj='5']"); espera(pg, 1800); R["d"]=pg.evaluate(Q)
  cap(pg, "v1.447-graficos-complementarios.png")
  pg.click("#pFormaVivo .pCajBtns [data-caj='1']"); espera(pg, 1800); R["a"]=pg.evaluate(Q)
  # E
  pg.click("#pFormaVivo .pCajBtns [data-pest='fi']"); pg.wait_for_function("!!document.querySelector(\"[data-caja='px-f:plantilla']\")", timeout=30000); espera(pg); R["e"]=pg.evaluate(Q)
  # G
  pg.click("#pFormaVivo .pCajBtns [data-pest='axf']"); pg.wait_for_function("!!document.querySelector('#pTabGraf table.pAxf')", timeout=30000); espera(pg); R["g"]=pg.evaluate(Q)
  cap(pg, "v1.447-aconex-y-flujos.png")
  pg.click("[data-caja='px-g:vínculo'] svg g[data-k='Flujo con correo Aconex']"); espera(pg); R["gVin"]=pg.evaluate(Q)
  pg.click("[data-caja='px-g:estatus Aconex'] svg g[data-k='Respondido']"); espera(pg); R["gEst"]=pg.evaluate(Q)
  pg.click("#pQuitarFiltros"); espera(pg)
  pg.click("[data-caja='pAxfTabla'] button.zoom"); espera(pg, 800)
  R["gZoom"]=pg.evaluate("[document.getElementById('pZoom').style.display, document.querySelectorAll('#pZoomCuerpo table.pAxf tr').length-1]")
  pg.evaluate("poZoomCierra()")
  # «Aconex»
  pg.click("#pTabCont .pests [data-pest='ax']"); pg.wait_for_function("!!document.querySelector('#pAconexCasa #gpVentana.gpDock table.gpT')", timeout=30000); espera(pg); R["ax"]=pg.evaluate(Q)
  cap(pg, "v1.447-aconex-registro.png")
  pg.click("#pAconexCasa #gpPests [data-gpt='alertas']"); espera(pg); R["axAl"]=pg.evaluate(Q)
  pg.click("#pAconexCasa #gpPests [data-gpt='registro']"); espera(pg)
  pg.click("#pTabCont .pests [data-pest='docs']"); pg.wait_for_function("!!document.querySelector('#pTabGraf table.pAxf')", timeout=30000); espera(pg); R["vuelta"]=pg.evaluate(Q)
  pg.click("#pGestion"); espera(pg, 1500); R["flota"]=pg.evaluate(Q)
  pg.evaluate("gpCierra()"); espera(pg, 800)
  # otra vez «Aconex» (la gestion vuelve adentro); con «Gestion del portafolio» abierta en su ventana, el proyecto lo dice y «Verla aqui» la trae
  pg.click("#pTabCont .pests [data-pest='ax']"); pg.wait_for_function("!!document.querySelector('#pAconexCasa #gpVentana.gpDock table.gpT')", timeout=30000); espera(pg)
  pg.click("#pGestion"); espera(pg, 1500)
  R["aqui"]=pg.evaluate("[!!document.querySelector('#pAconexCasa #pAxAqui'), (document.getElementById('pAxAquiCaja')||{}).textContent||'', document.getElementById('gpVentana').parentElement===document.body, getComputedStyle(document.getElementById('gpVentana')).display]")
  pg.evaluate("document.getElementById('pAxAqui').click()"); pg.wait_for_function("!!document.querySelector('#pAconexCasa #gpVentana.gpDock table.gpT')", timeout=30000); espera(pg)
  R["aqui2"]=pg.evaluate(Q)
  pg.click("#pPortVolver"); espera(pg, 2500); R["port"]=pg.evaluate(Q)
  # otro proyecto (sin G)
  proyecto(pg, "b.p2"); R["p2"]=pg.evaluate(Q)
  pg.click("#pTabCont .pests [data-pest='ax']"); pg.wait_for_function("!!document.querySelector('#pAconexCasa #gpVentana.gpDock table.gpT')", timeout=30000); espera(pg); R["p2ax"]=pg.evaluate(Q)
  # ---- un miembro ----
  ce=b.new_context(); ce.request.post(B+"/api/acceso/admin", data={"usuario":"admin","clave":"clave-de-prueba"})
  ce.request.post(B+"/api/acceso/invitar", data={"correo":"nora@ejemplo.pe","nombre":"Nora","clave":"Clave12345"})
  cm=b.new_context(viewport={"width":1600,"height":1100})
  cm.request.post(B+"/api/acceso/entrar", data={"codigo":"nora@ejemplo.pe","clave":"Clave12345"})
  cm.request.post(B+"/api/__prueba/sesion-autodesk", data={"token":"tk-m","nombre":"Nora","portal":True})
  pm=entra(cm, "miembro"); proyecto(pm, "b.p1"); R["M"]=pm.evaluate(Q)
  pm.click("#pFormaVivo .pCajBtns [data-pest='axf']"); pm.wait_for_function("!!document.querySelector('#pTabGraf table.pAxf')", timeout=30000); espera(pm); R["Mg"]=pm.evaluate(Q)
  # ---- el enlace compartido ----
  cv=b.new_context(viewport={"width":1600,"height":1100})
  pv=cv.new_page(); pv.on("pageerror", lambda x: R["err"].append("enlace: "+str(x)[:300]))
  pv.goto(B+"/portal/v/CODIGO-V447-ABCDEFG"); pv.wait_for_function("typeof PO!=='undefined' && PO.proyectos && PO.proyectos.length===2", timeout=60000); espera(pv, 1500)
  pv.evaluate("document.querySelector(\"#pLista .proy[data-k='b.p1']\").click()")
  pv.wait_for_function("PO.sel==='b.p1' && PO_FORMA.pid==='b.p1' && PO_FORMA.estado==='listo' && !!document.querySelector('#pFormaVivo .pCajBtns')", timeout=60000); espera(pv, 2000)
  R["V"]=pv.evaluate(Q)
  R["Vforz"]=pv.evaluate("(()=>{ poCambiaPestana('ax'); poCambiaPestana('axf'); return [PO.pestana, !!document.getElementById('gpVentana'), typeof window.__gpEnlace]; })()")
  b.close()
print(json.dumps(R))
`);
  const conf = JSON.parse(fs.readFileSync(path.join(datos, 'conf.json'), 'utf8')); conf.D0 = X.dia0; fs.writeFileSync(path.join(datos, 'conf.json'), JSON.stringify(conf));
  const salida = await new Promise((resv) => { const pp = cp.spawn('python3', [path.join(datos, 'v.py'), path.join(datos, 'conf.json')]); let so = '', se = ''; pp.stdout.on('data', t => { so += t; }); pp.stderr.on('data', t => { se += t; }); pp.on('close', () => resv({ so, se })); });
  let B = null; try { B = JSON.parse(salida.so.trim().split('\n').pop()); } catch (e) { B = null; }
  pr.kill(); try { fs.unlinkSync(envoltorio); } catch (e) {}
  if (B && process.env.V447_DEPURA) fs.writeFileSync(process.env.V447_DEPURA, JSON.stringify({ B, X }, null, 1));
  if (!B) { ok(false, 'el tablero se abrio en el navegador'); console.log(salida.se.slice(-3000), log.slice(-1500)); }
  else {
    ok(!B.err.length, 'sin errores de JavaScript' + (B.err.length ? ': ' + B.err.join(' | ') : ''));
    // (v1.448: B se llama «Estado de incidencias» y «Graficos complementarios» va al final de la barra, despues de las subpestañas)
    const SUBS = ['Estimacion de avance', 'Estado de incidencias', 'Estado de flujos de revision', 'Detalle de incidencias'], GC = ['Graficos complementarios'], AXF = ['Aconex y flujos de revisión'];
    const sinOn = (l) => l.map(x => x.replace(/\*$/, ''));
    const I = B.ini;
    ok(I.pests.join('|') === 'Flujos Autodesk Forma*|Aconex' && sinOn(I.subs).join('|') === SUBS.concat(AXF, GC).join('|') && I.subs[0] === 'Estimacion de avance*' && I.pestana === 'docs',
       'el proyecto: arriba «Flujos Autodesk Forma» y «Aconex»; dentro, las subpestañas ' + sinOn(I.subs).join(' · ') + ' (abre en la estimacion de avance)');
    const pb = B.pb;
    ok(pb.pestana === 'pb' && pb.subs[1] === 'Estado de incidencias*' && pb.slots.map(s => s.split(':')[0]).join('|') === 'graf|acum|acum2|estado|flujos|archivos' && pb.acum2En === 'acum2' && pb.puntos > 0,
       'B «Estado de incidencias»: como la portada (v1.448: los graficos arriba), el acumulado, el NUEVO acumulado de abiertas y cerradas debajo, las dos donas y la tabla de archivos (' + pb.slots.map(s => s.split(':')[0]).join(', ') + ')');
    ok([pb, B.c, B.pb2, B.c2].every(z => z.busArch.length === 1 && z.busArch[0]) && B.pb2.archFilas === pb.archFilas && B.pb2.slots.join('|') === pb.slots.join('|') && B.c2.c4.join('|') === B.c.c4.join('|'),
       '   la tabla de archivos va y viene entre B y C con UN solo buscador; B y C quedan iguales al volver');
    const siete = ['Estado de flujos de trabajo', 'Vencimientos de revisiones', 'Estado de incidencias', 'Vencimientos de incidencias', 'Criticidad de las incidencias', 'Plantilla de incidencia (subtipo)', 'Tipo (especialidad) de incidencia'];
    ok(pb.grafSlot.slice(0, 7).join('|') === siete.join('|') && /^Creado por · /.test(pb.grafSlot[7] || '') && pb.cajas.join('|') === 'Detalle de las incidencias|Descripcion de las incidencias',
       '   los graficos de la portada, del proyecto (v1.448: arriba, con «Creado por» en Oxapampa), y al final las dos tablas: ' + pb.grafSlot.join(' / ') + ' … ' + pb.cajas.join(' / '));
    const lab = (n) => n.ab + ' abiertas · ' + n.ce + ' cerradas · ' + (n.ab - n.ce) + ' sin resolver';
    ok(pb.acum2.endsWith(lab(X)) && /^Reporte 05\/11\/26: /.test(pb.acum2),
       '   el acumulado de abiertas y cerradas, con las cifras calculadas aparte: «' + pb.acum2 + '»');
    ok(B.pbCrit.acum2.endsWith(lab(X.crit)) && B.pbCrit.filtros === '{"i:cr":["Crítica"]}' && B.pbCrit.archFilas > 0 && B.pbCrit.archFilas < B.pb.archFilas,
       '   dinamico: Criticidad «Critica» → el acumulado nuevo con las criticas (' + lab(X.crit) + ') y la tabla de archivos con sus documentos (' + B.pbCrit.archFilas + ' de ' + B.pb.archFilas + ')');
    ok(B.pbDia.filtros === JSON.stringify({ 'i:día de creación': X.dia0 }) && B.pbDia.kpis.some(k => k === X.dia0n + ' incidencias (de ' + X.inc + ')') && B.pbDia.acum2.endsWith(lab(X)),
       '   clic en un punto de la curva roja: solo las creadas ese dia (' + X.dia0n + ' incidencias); el acumulado sigue entero y marca el punto');
    ok(B.zoom[0] === 'flex' && /Acumulado de incidencias abiertas y cerradas/.test(B.zoom[1]) && B.zoom[2] === pb.puntos && B.zoomDia.filtros === B.pbDia.filtros,
       '   «ver en grande» (ventana movible y de tamaño libre, la del portal) y su clic tambien filtra');
    const c = B.c;
    ok(c.pestana === 'docs' && c.cajOn.join() === 'pCaj4' && !c.slots.length && c.c4.some(h => /^Estado de revision \(/.test(h)) && c.c4.some(h => /^Estado de revision de los flujos/.test(h)) && c.c4arch,
       'C «Estado de flujos de revision» igual que antes: sus donas y la tabla de archivos vuelven a su sitio (' + c.c4.join(' / ') + ')');
    const d = B.d;
    ok(d.cajOn.join() === 'pCaj5' && d.c5.some(h => /^Linea de tiempo/i.test(h)) && d.c5graf && d.cajas.length > 3 && d.subs[d.subs.length - 1] === 'Graficos complementarios*',
       'D «Graficos complementarios»: la linea de tiempo (antes en su propio boton) y los complementarios, juntos (' + d.c5.join(' / ') + ' + ' + d.cajas.length + ' graficos)');
    ok(B.a.cajOn.join() === 'pCaj1' && B.a.subs[0] === 'Estimacion de avance*', 'A «Estimacion de avance» igual');
    const e = B.e;
    ok(e.pestana === 'fi' && e.subs[3] === 'Detalle de incidencias*' && e.cajas.some(t => /^Plantillas de flujos de trabajo/.test(t)) && e.cajas.some(t => /^Curva de avance de incidencias/.test(t)) && !e.cajOn.length,
       'E «Detalle de incidencias»: el tablero de flujos de trabajo e incidencias del proyecto, dentro de «Flujos Autodesk Forma»');
    const g = B.g;
    ok(g.pestana === 'axf' && g.subs[4] === 'Aconex y flujos de revisión*' && g.kpis.join('|') === '5 flujos de revisión|3 con su comunicación Aconex|2 sin comunicación Aconex|2 comunicaciones Aconex con flujo (de 3)' && g.axf === 6,
       'G «Aconex y flujos de revision» (Oxapampa): 5 flujos, 3 con su comunicacion (dos son del mismo correo), 2 sin ella y la comunicacion sin flujo (' + g.axf + ' filas)');
    ok(g.cajas.slice(0, 5).join('|') === 'Vínculo flujo ↔ Aconex|Estado del flujo de revisión|Estatus de la comunicación Aconex|Reloj NEC de la comunicación|Tipo de comunicación Aconex' &&
       g.axfCab.join('|') === 'ID|Nombre de la revisión|Ronda|Creado el|Finalizado el|Aprobado por|Estado del flujo|No. de correo|Tipo|Asunto|Fecha|Vencimiento|Estatus|Reloj NEC',
       '   los graficos de los dos lados (vinculo, estado del flujo, estatus, reloj NEC, tipo) y la tabla unida: el flujo de revision | su comunicacion Aconex');
    ok(g.axfVin.includes('1|CSN-PS-CCom-000102') && g.axfVin.includes('5|CSN-PS-CCom-000102') && g.axfVin.includes('2|ANIN1-PS-EACom-000105') && g.axfVin.includes('3|—') && g.axfVin.includes('—|CSN-PS-REWN-000104') && !g.axfVin.some(v => /000201/.test(v)),
       '   cada flujo con su correo por el numero que lleva en su nombre; nada del otro proyecto');
    ok(B.gVin.axf === 3 && B.gVin.filtros === '{"g:vínculo":"Flujo con correo Aconex"}' && B.gEst.axf === 1 && B.gEst.axfVin.join() === '2|ANIN1-PS-EACom-000105' && B.gZoom[0] === 'flex' && B.gZoom[1] === 6,
       '   dinamicos: «con comunicacion» → 3 filas; + estatus «Respondido» → 1; la tabla tambien se ve en grande');
    const ax = B.ax;
    ok(ax.pestana === 'ax' && ax.pests.join('|') === 'Flujos Autodesk Forma|Aconex*' && ax.gpDock && ax.gpVis && !ax.forma && ax.gpTabs.join('|') === 'Dashboard Aconex*|Alertas propuestas' && !ax.gpSel && !ax.gpCab,
       '«Aconex»: dentro del proyecto, la gestion con solo «Dashboard Aconex» (v1.459; antes «Registro ACONEX») y «Alertas propuestas» (sin su cabecera ni el selector de proyecto)');
    ok(ax.gpFilas === 3 && ax.gpRefs.slice().sort().join() === 'ANIN1-PS-EACom-000105,CSN-PS-CCom-000102,CSN-PS-REWN-000104' && B.axAl.gpTabs.join('|') === 'Dashboard Aconex|Alertas propuestas*' && B.axAl.gpDock,
       '   el registro solo con las comunicaciones del proyecto (3); «Alertas propuestas» tambien ahi');
    const v = B.vuelta, f = B.flota;
    ok(v.pestana === 'axf' && !v.gpVis && v.gpEnBody && !v.axCasa && f.gpVis && f.gpEnBody && !f.gpDock && f.gpCab && f.gpTabs.length > 2 && f.gpTabs.includes('Registro contractual NEC'),
       '   de vuelta en «Flujos Autodesk Forma» se vuelve a donde se estaba (G); «Gestion del portafolio» sigue siendo su ventana, con todas sus pestañas y todos los proyectos');
    ok(B.aqui[0] && /está abierta en su ventana/.test(B.aqui[1]) && B.aqui[2] && B.aqui[3] === 'flex' && B.aqui2.gpDock && B.aqui2.gpTabs.join('|') === 'Dashboard Aconex*|Alertas propuestas' && B.aqui2.gpFilas === 3,
       '   con «Gestion del portafolio» abierta en su ventana, «Aconex» lo dice y «Verla aquí» la vuelve a traer al proyecto');
    ok(B.port.gpEnBody && !B.port.gpVis && !B.port.pests.length, '   al volver al portafolio la gestion deja el proyecto');
    const p2 = B.p2;
    ok(p2.pests.join('|') === 'Flujos Autodesk Forma*|Aconex' && sinOn(p2.subs).join('|') === SUBS.concat(GC).join('|') && B.p2ax.gpFilas === 1 && B.p2ax.gpRefs.join() === 'CDS-EC-CCom-000201',
       'otro proyecto: sin «Aconex y flujos de revision» (solo Oxapampa); su «Aconex» con lo suyo (1 comunicacion)');
    ok(B.M.pests.join('|') === 'Flujos Autodesk Forma*|Aconex' && sinOn(B.M.subs).join('|') === SUBS.concat(AXF, GC).join('|') && B.Mg.axf === 6,
       'un MIEMBRO del equipo ve lo mismo');
    const V = B.V;
    ok(V.pests.join('|') === 'Flujos Autodesk Forma*' && sinOn(V.subs).join('|') === ['\u{1F512} Estimacion de avance'].concat(SUBS.slice(1), GC).join('|') && V.pestana === 'pb' && V.slots.map(s => s.split(':')[0]).join('|') === 'graf|acum|acum2|estado|flujos|archivos' &&
       B.Vforz[0] === 'pb' && !B.Vforz[1],
       'el ENLACE compartido: sin «Aconex» ni el cruce (datos contractuales de ANIN, ni forzandolo); abre en «Estado de incidencias y documentos» (la estimacion de avance con candado, como siempre)');
    ok(!B.cap && ['estado-incidencias-documentos', 'graficos-complementarios', 'aconex-y-flujos', 'aconex-registro'].every(n => fs.existsSync(path.join(SALIDA, 'v1.447-' + n + '.png'))), 'capturas: v1.447-*.png' + (B.cap ? ' (' + B.cap + ')' : ''));
  }
  fs.rmSync(datos, { recursive: true, force: true });
  if (fallos) { console.log('\n== ' + fallos + ' FALLOS =='); process.exit(1); }
  console.log('\n== v1.447 EN ORDEN ==');
})().catch(e => { console.log('FALLO (excepcion): ' + (e && e.stack || e)); process.exit(1); });
