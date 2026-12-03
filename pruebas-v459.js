/*
 * BATERIA v1.459 — «DASHBOARD ACONEX»: EL REGISTRO CON LOS GRAFICOS ACOMODADOS COMO LOS PIDIO ERICK, Y SIN LA PESTAÑA «DASHBOARD DEO».
 *
 * Erick (9/11/2026): «desplaza los cuadros y gráficos según te indico …, desaparecer dashboard DEO, a la pestaña registro aconex llamarla
 * Dashboard Aconex». Se prueba (proyecto, comunicaciones, personas y numeros inventados), en un navegador con el servidor real, con tres
 * reportes del document control importados:
 *   1. sin la pestaña «Dashboard DEO» (ni en la gestion ni en el proyecto); dentro del proyecto, «Dashboard Aconex»;
 *   2. al costado del avance, «Estado general» y «por contrato»; al costado de la evolucion, el 10; «prioridad alta» despues de «Por mes del
 *      correo»; en el resumen, «Supervisión» debajo de «Por organización», «En los dos contratos» donde estaba «Supervisión» y a la derecha
 *      «por prioridad y contrato» y «por organización», uno debajo del otro;
 *   3. siguen filtrando todo el registro; «Tipo de proyecto y prioridad» del administrador, en la barra del registro; sin errores.
 */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process'), http = require('http');
let fallos = 0;
const ok = (c, m) => { if (c) console.log('  OK  ' + m); else { console.log('FALLO ' + m); fallos++; } };
const gp = fs.readFileSync('public/js/gestion-portafolio.js', 'utf8'), html = fs.readFileSync('public/portal.html', 'utf8');
const SALIDA = fs.existsSync('/mnt/user-data/outputs') ? '/mnt/user-data/outputs' : os.tmpdir();
const X = require('./public/vendor/xlsx.full.min.js');
global.poBarras = () => ''; global.poCab = (t) => t; global.poDona = () => '';
const M = require('./public/js/gestion-portafolio.js');

// tres reportes del document control de mentira (la hoja del contratista y la de la supervision)
const CAB = M.GP_DC_COLS.slice(), ECCn = '40.100 Contratista Principal Salud Hospital Modelo', PSCn = '50.300 Consultor de Servicios Profesionales Supervisión Salud Hospital Modelo';
const ANIN = 'AUTORIDAD NACIONAL DE INFRAESTRUCTURA', CDS = 'CONSTRUCTORA DEL SUR S.A.', SUP = 'SUPERVISORA DEL NORTE S.A.';
const T = { com: '(ECC) Comunicación del Contratista', ec: '(ECC) Notificación de Evento Compensable', re: 'Retroalimentación', ps: '(PSC) Comunicación del Agente del Empleador' };
const fila = (psc, ecc, tipo, ref, para, est) => [psc ? PSCn : '', ecc ? ECCn : '', tipo, ref, 'DEO - HOSPITAL MODELO - Consulta ' + ref.slice(-3), '07-nov-2026', '08-nov-2026', 'Ana Ríos', ANIN, 'Luis Mora', para, est];
const C = (ref, tipo, para, est) => fila(false, true, tipo, ref, para, est), A = (ref, est) => fila(true, true, T.re, ref, ANIN, est), S = (ref, para, est) => fila(true, false, T.ps, ref, para, est);
const REP = {
  'REPORTE_COM_HOSPITAL_MODELO-12112026.xlsx': { cont: [C('HM-EC-CCom-000401', T.com, ANIN, 'Pendiente'), A('ANIN-FB-000402', 'Vencido'), C('HM-EC-CCom-000403', T.com, CDS, 'Pendiente')], sup: [A('ANIN-FB-000402', 'Vencido'), S('ANIN-PS-SMC-000411', SUP, 'Pendiente')] },
  'REPORTE_COM_HOSPITAL_MODELO-19112026.xlsx': { cont: [C('HM-EC-CCom-000401', T.com, ANIN, 'Vencido'), C('HM-EC-CCom-000403', T.com, CDS, 'Pendiente'), C('HM-EC-NEC-000404', T.ec, ANIN, 'Pendiente'), A('ANIN-FB-000405', 'Vencido')],
    sup: [A('ANIN-FB-000405', 'Vencido'), S('ANIN-PS-SMC-000411', SUP, 'Vencido'), S('ANIN-PS-SMC-000412', ANIN, 'Pendiente')] },
  'REPORTE_COM_HOSPITAL_MODELO-26112026.xlsx': { cont: [C('HM-EC-CCom-000403', T.com, CDS, 'Vencido'), C('HM-EC-NEC-000404', T.ec, ANIN, 'Pendiente'), C('HM-EC-CCom-000406', T.com, ANIN, 'Pendiente')],
    sup: [S('ANIN-PS-SMC-000412', ANIN, 'Vencido'), S('ANIN-PS-SMC-000413', SUP, 'Pendiente')] }
};
const libro = (r) => { const wb = X.utils.book_new(); X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet([CAB].concat(r.cont)), 'DATA CONT'); X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet([CAB].concat(r.sup)), 'Super'); return X.write(wb, { type: 'buffer', bookType: 'xlsx' }); };

console.log('--- 0. Donde esta ---');
ok(gp.includes("const GP_DOCK_PESTS = [['registro', 'Dashboard Aconex'], ['alertas', 'Alertas propuestas']];") && !/\['dash', 'Dashboard DEO'\]/.test(gp) &&
   gp.includes("const GP_PESTS = [['ficha', 'Estado del portafolio'], ['bandeja', 'Le toca a ANIN'], ['registro', 'Registro contractual NEC'], ['alertas', 'Alertas propuestas'],"),
   'sin la pestaña «Dashboard DEO»; dentro del proyecto, «Aconex» → «Dashboard Aconex» (antes «Registro ACONEX»)');
ok(gp.includes('const GP_AV_DASH = [1, 2];') && gp.includes("res: graf(g(4)) + graf(g(5)), fila: graf(g(7))") && gp.includes("'<div class=\"gpPvCol\">' + pv[0] +") &&
   gp.includes('<button data-gpa="dashCfg" title="El nivel de prioridad de cada tipo de comunicación'),
   'los gráficos donde los pidió: 1 y 2 al costado del avance, 4 y 5 en el resumen, 7 con los gráficos chicos, 10 al costado de la evolución; «Tipo de proyecto y prioridad» en la barra del registro');
ok(/js\/gestion-portafolio\.js\?v=547/.test(html), 'token de cache 547');

(async () => {
  console.log('--- 1. En un navegador ---');
  const datos = fs.mkdtempSync(path.join(os.tmpdir(), 'v459-')), puerto = 48400 + Math.floor(Math.random() * 300);
  fs.mkdirSync(path.join(datos, 'portal-forma'), { recursive: true }); fs.mkdirSync(path.join(datos, 'gestion'), { recursive: true });
  const PRO = [{ id: 'b.p1', nombre: '100088-HOSPITAL MODELO' }], HOY = new Date().toISOString().slice(0, 10);
  fs.writeFileSync(path.join(datos, 'portal-proyectos.json'), JSON.stringify({ proyectos: PRO.map(p => ({ id: p.id, nombre: p.nombre, hub: 'b.h', nube: 'ANIN' })) }));
  for (const p of PRO) fs.writeFileSync(path.join(datos, 'portal-forma', p.id + '.json'), JSON.stringify({ DF: { filas: [{ nombre: 'D.pdf', ruta: 'A', nivel1: 'A', nivel2: '', nivel3: '', desc: '', estado: 'Aprobado', flujo: '', flujoId: '', fPrim: HOY + 'T10:00:00Z', fUlt: HOY + 'T10:00:00Z', quien: 'Ana', quienUlt: 'Ana', version: 1, peso: 1, k: 'K', p: 0 }], proys: [{ id: p.id, nombre: p.nombre }], revs: [], conEstado: true }, incid: [], flujos: [], hoy: HOY, fecha: HOY + 'T08:00:00Z', quien: 'Erick', hub: 'b.h', archivos: 1, incidencias: 0, completitud: { completo: true } }));
  fs.writeFileSync(path.join(datos, 'gestion', 'gestion-portafolio.json'), JSON.stringify({}));
  const DIR = path.join(datos, 'arch'); fs.mkdirSync(DIR);
  for (const [n, r] of Object.entries(REP)) fs.writeFileSync(path.join(DIR, n), libro(r));
  const BASE = 'http://127.0.0.1:' + puerto;
  const env = Object.assign({}, process.env, { PORT: String(puerto), DATOS_DIR: datos, HORA_CIERRE: '24', HORA_APERTURA: '0', ADMIN_USER: 'admin', ADMIN_PASS: 'clave-de-prueba', APS_API_BASE: 'http://127.0.0.1:1', PRUEBA_SESION: '1',
    SESSION_SECRET: 'secreto-de-sesion-de-prueba-v459' });
  delete env.GH_TOKEN; delete env.GH_REPO; delete env.VISOR_ACCESO;
  const srv = fs.readFileSync('server.js', 'utf8'), envoltorio = path.join(process.cwd(), '_srv-prueba-v459.js');
  fs.writeFileSync(envoltorio, srv.replace("const API_BASE = 'https://developer.api.autodesk.com';", "const API_BASE = process.env.APS_API_BASE || 'https://developer.api.autodesk.com';"));
  const pr = cp.spawn(process.execPath, [envoltorio], { env, cwd: process.cwd() }); let log = ''; pr.stdout.on('data', t => { log += t; }); pr.stderr.on('data', t => { log += t; });
  const pide = (r) => new Promise((resv) => { const q = http.request({ host: '127.0.0.1', port: puerto, path: r, timeout: 4000 }, (x) => { x.resume(); x.on('end', () => resv(x.statusCode)); }); q.on('error', () => resv(0)); q.on('timeout', () => { q.destroy(); resv(0); }); q.end(); });
  let listo = false; for (let i = 0; i < 80 && !listo; i++) { await new Promise(r => setTimeout(r, 500)); listo = (await pide('/acceso')) === 200; }
  ok(listo, 'el servidor arranca');
  fs.writeFileSync(path.join(datos, 'conf.json'), JSON.stringify({ B: BASE, SAL: SALIDA, DIR, ARCH: Object.keys(REP) }));
  fs.writeFileSync(path.join(datos, 'v.py'), String.raw`from playwright.sync_api import sync_playwright
import json,sys,os
C=json.load(open(sys.argv[1])); B=C["B"]; SAL=C["SAL"]; DIR=C["DIR"]
R={"err":[]}
def esp(pg, js, t=20000): pg.wait_for_function(js, timeout=t)
def ev(pg, js): pg.evaluate(js); pg.wait_for_timeout(500)
LAY=r"""((raiz)=>{const r=document.querySelector(raiz); const caja=(id)=>r.querySelector('[data-caja="'+id+'"]'); const bb=(id)=>{const c=caja(id); if(!c) return null; const b=c.getBoundingClientRect(); return {l:Math.round(b.left), t:Math.round(b.top), r:Math.round(b.right), b:Math.round(b.bottom)}};
  const av=caja('gp-av'), ev=caja('gp-ev'), avs=av&&av.querySelector('.gpAvIzq svg').getBoundingClientRect(), evs=ev&&ev.querySelector('.gpAvIzq svg').getBoundingClientRect();
  const der=(c)=>c?[...c.querySelectorAll('.gpAvDer [data-caja^="gpa-c"]')].map(x=>x.getAttribute('data-caja')):[];
  const pvs=r.querySelector('.gpPvs'), hijos=pvs?[...pvs.children].map(x=>x.classList.contains('gpPvCol')?'['+[...x.children].map(y=>y.getAttribute('data-caja')).join('+')+']':x.getAttribute('data-caja')):[];
  const fila=ev?ev.nextElementSibling:null; let cajas=[]; let n=av?av.parentElement:null; if(n) cajas=[...n.children].map(x=>x.getAttribute('data-caja')||'').filter(Boolean);
  return {derAv:der(av), derEv:der(ev), alLado: !!avs && bb('gpa-c1').l >= avs.right - 2 && bb('gpa-c1').t < avs.bottom, alLado10: !!evs && bb('gpa-c10').l >= evs.right - 2,
    graf:cajas, pvs:hijos, o:bb('gp-pvo'), s:bb('gp-pvs'), t:bb('gp-pvt'), rr:bb('gp-pvr'), a:bb('gp-pva'), c4:bb('gpa-c4'), c5:bb('gpa-c5'),
    tit7:(caja('gpa-c7')||{querySelector:()=>({textContent:''})}).querySelector('h2 span').textContent}})"""
TABLA="[...[...document.querySelectorAll('#gpCuerpo table.gpT')].pop().querySelectorAll('tr')].slice(1).map(r=>r.children[3].innerText.trim()).sort().join()"
REPJ="JSON.stringify(GP.reg.rep||null)"
CLIC=lambda sel: "(()=>{const e=document.querySelector(\"%s\"); if(!e){(window.__falta=window.__falta||[]).push(\"%s\"); return} e.dispatchEvent(new MouseEvent('click',{bubbles:true}))})()" % (sel, sel.replace('"', "'"))
with sync_playwright() as p:
  b=p.chromium.launch()
  ctx=b.new_context(viewport={"width":1920,"height":1080}, accept_downloads=True, device_scale_factor=2)
  ctx.request.post(B+"/api/acceso/admin", data={"usuario":"admin","clave":"clave-de-prueba"})
  ctx.request.post(B+"/api/__prueba/sesion-autodesk", data={"token":"tk-a","nombre":"Erick","portal":True})
  pg=ctx.new_page(); pg.on("pageerror", lambda x: R["err"].append("admin: "+str(x)[:300]))
  pg.goto(B+"/portal.html")
  esp(pg, "typeof gpAbre==='function' && PO.rolLeido===true && PO.portCarga && PO.portCarga.hechos===1", 60000)
  pg.click("#pGestion"); pg.wait_for_selector("#gpPests [data-gpt='registro']", timeout=30000)
  R["pests"]=pg.evaluate("[...document.querySelectorAll('#gpPests button')].map(b=>b.innerText.replace(/\\s*\\d+$/,''))")
  pg.click("#gpPests [data-gpt='registro']"); pg.wait_for_timeout(500)
  for a in C["ARCH"]:
    with pg.expect_file_chooser() as fc:
      pg.click("[data-gpa='regImporta']")
    fc.value.set_files(os.path.join(DIR, a)); pg.wait_for_selector(".gpModal #gpImpCnt", timeout=15000); pg.wait_for_timeout(300)
    pg.click(".gpModal .gpMp .gpPrim"); esp(pg, "!document.querySelector('.gpModal')", 30000); pg.wait_for_timeout(600)
  pg.evaluate("GP.reg.verRep='ultimo'; GP.reg.pid=''; GP.reg.rep=null; gpPinta()"); pg.wait_for_timeout(700)
  R["l0"]=pg.evaluate(LAY+"('#gpCuerpo')"); R["t0"]=pg.evaluate(TABLA)
  R["barra"]=pg.evaluate("[...document.querySelectorAll('#gpCuerpo .gpBar button')].map(b=>b.innerText.trim())")
  try:
    pg.locator("#gpCuerpo [data-caja='gp-av']").screenshot(path=SAL+"/v1.459-avance.png")
    pg.locator("#gpCuerpo [data-caja='gp-ev']").screenshot(path=SAL+"/v1.459-evolucion.png")
    pg.evaluate("(()=>{const f=document.querySelector(\"#gpCuerpo [data-caja='gp-ev']\").parentElement; const c=f.querySelector(\"[data-caja='gpa-c7']\"); c.scrollIntoView({block:'center'})})()"); pg.wait_for_timeout(200)
    pg.locator("#gpCuerpo [data-caja='gpa-c7']").screenshot(path=SAL+"/v1.459-prioridad-alta.png")
    pg.locator("#gpCuerpo .gpPvs").screenshot(path=SAL+"/v1.459-resumen.png")
  except Exception as e:
    R["cap"]=str(e)
  # siguen filtrando todo el registro: un tramo de «por prioridad y contrato» (en el resumen) y «prioridad alta»
  ev(pg, CLIC("#gpCuerpo [data-caja='gpa-c4'] [data-graf='gpa-or'][data-k='ANIN'][data-i='pi:Alta']")); R["r1"]=pg.evaluate(REPJ); R["t1"]=pg.evaluate(TABLA)
  ev(pg, CLIC("#gpCuerpo [data-gpa='regQuita']"))
  ev(pg, CLIC("#gpCuerpo [data-caja='gpa-c7'] [data-graf='gpa-ti']")); R["r2"]=pg.evaluate(REPJ); R["t2"]=pg.evaluate(TABLA)
  ev(pg, CLIC("#gpCuerpo [data-gpa='regQuita']"))
  ev(pg, CLIC("#gpCuerpo [data-caja='gpa-c5'] [data-graf='gpa-or'][data-k='SUPERVISOR NEC']")); R["r3"]=pg.evaluate(REPJ); R["t3"]=pg.evaluate(TABLA)
  ev(pg, CLIC("#gpCuerpo [data-gpa='regQuita']")); R["r4"]=pg.evaluate(REPJ)
  # el administrador: «Tipo de proyecto y prioridad», desde la barra del registro
  pg.click("#gpCuerpo .gpBar [data-gpa='dashCfg']"); pg.wait_for_selector(".gpModal [data-gpdcp]", timeout=8000)
  R["cfg"]=pg.evaluate("(()=>{const m=[...document.querySelectorAll('.gpModal')].pop(); return {t:m.querySelector('.gpCab b').innerText, pr:m.querySelectorAll('[data-gpdcp]').length, rs:getComputedStyle(m).resize}})()")
  pg.evaluate("document.querySelectorAll('.gpModal').forEach(m=>m.remove())")
  # dentro del proyecto: «Aconex» → «Dashboard Aconex»
  pg.evaluate("gpCierra()"); pg.wait_for_timeout(300)
  pg.click(".pCard[data-pk='b.p1']"); pg.wait_for_timeout(1200); pg.click("#pPortVer")
  esp(pg, "PO.sel==='b.p1' && PO_FORMA.pid==='b.p1' && PO_FORMA.estado==='listo' && !!document.querySelector('#pTabCont .pExp')", 60000); pg.wait_for_timeout(600)
  pg.click("#pTabCont .pests [data-pest='ax']"); pg.wait_for_selector("#pAconexCasa #gpVentana.gpDock #gpPests button", timeout=30000); pg.wait_for_timeout(800)
  R["dk"]=pg.evaluate("[...document.querySelectorAll('#pAconexCasa #gpPests button')].map(b=>b.innerText.replace(/\\s*\\d+$/,'')+(b.classList.contains('on')?'*':''))")
  R["dkl"]=pg.evaluate(LAY+"('#pAconexCasa #gpCuerpo')")
  R["falta"]=pg.evaluate("window.__falta||[]")
  b.close()
print(json.dumps(R))
`);
  const salida = await new Promise((resv) => { const pp = cp.spawn('python3', [path.join(datos, 'v.py'), path.join(datos, 'conf.json')]); let so = '', se = ''; pp.stdout.on('data', t => { so += t; }); pp.stderr.on('data', t => { se += t; }); pp.on('close', () => resv({ so, se })); });
  let B = null; try { B = JSON.parse(salida.so.trim().split('\n').pop()); } catch (e) { B = null; }
  pr.kill(); try { fs.unlinkSync(envoltorio); } catch (e) {}
  if (B && process.env.V459_DEPURA) fs.writeFileSync(process.env.V459_DEPURA, JSON.stringify(B, null, 1));
  if (!B) { ok(false, 'el portal se abrio en el navegador'); console.log(salida.se.slice(-3000), log.slice(-1500)); }
  else {
    const TODAS = 'ANIN-PS-SMC-000412,ANIN-PS-SMC-000413,HM-EC-CCom-000403,HM-EC-CCom-000406,HM-EC-NEC-000404';
    ok(!B.err.length, 'sin errores de JavaScript' + (B.err.length ? ': ' + B.err.join(' | ') : ''));
    ok(!B.falta.length, 'cada gráfico y botón probado está' + (B.falta.length ? ' (faltan: ' + B.falta.join(' | ') + ')' : ''));
    ok(!B.pests.includes('Dashboard DEO') && B.pests.join('|').includes('Registro contractual NEC|Alertas propuestas') && B.dk.join('|') === 'Dashboard Aconex*|Alertas propuestas',
       'sin la pestaña «Dashboard DEO» en la gestión; dentro del proyecto, «Dashboard Aconex» y «Alertas propuestas»');
    const l = B.l0 || {};
    ok(l.derAv.join() === 'gpa-c1,gpa-c2' && l.alLado && l.derEv.join() === 'gpa-c10' && l.alLado10, 'al costado del avance, «Estado general» y «por contrato»; al costado de la evolución, el 10');
    const iM = l.graf.indexOf('gp-rm');
    ok(iM > 0 && l.graf[iM + 1] === 'gpa-c7' && l.tit7 === 'TIPOS CON COMUNICACIONES DE PRIORIDAD ALTA', '«Tipos con comunicaciones de prioridad alta», después de «Por mes del correo»');
    ok(l.pvs.join('|') === '[gp-pvo+gp-pvs]|gp-pvt|gp-pvr|gp-pva|[gpa-c4+gpa-c5]' && l.s.t >= l.o.b && Math.abs(l.s.l - l.o.l) <= 2 && l.a.l >= l.rr.r && l.c4.l >= l.a.r && l.c5.t >= l.c4.b && Math.abs(l.c5.l - l.c4.l) <= 2 && l.a.t === l.t.t,
       'el resumen: «Supervisión» debajo de «Por organización»; «En los dos contratos» donde estaba «Supervisión»; a la derecha, «por prioridad y contrato» y debajo «por organización»');
    ok(B.r1 === '{"key":"f:2026-11-26","ab":true,"f":{"or":["ANIN"],"pi":["Alta"]}}' && B.t1 === 'HM-EC-NEC-000404' && /"ti":\["\(ECC\) Notificación de Evento Compensable"\]/.test(B.r2) && B.t2 === 'HM-EC-NEC-000404' &&
       B.t3 === 'ANIN-PS-SMC-000413' && B.r4 === 'null' && B.t0 === TODAS, '   siguen filtrando todo el registro (un tramo «ANIN · Alta», «prioridad alta», «Supervisor NEC»); «Quitar filtros» lo suelta');
    ok(B.barra.includes('Tipo de proyecto y prioridad') && /^Tipo de proyecto y prioridad$/.test(B.cfg.t) && B.cfg.pr > 0 && B.cfg.rs === 'both',
       '«Tipo de proyecto y prioridad» (administrador) ahora está en la barra del registro; su ventana se mueve y se agranda');
    ok(B.dkl && B.dkl.derAv.join() === 'gpa-c1,gpa-c2' && B.dkl.pvs.length >= 4, '   dentro del proyecto («Dashboard Aconex»), lo mismo');
    ok(!B.cap && ['avance', 'evolucion', 'prioridad-alta', 'resumen'].every(n => fs.existsSync(path.join(SALIDA, 'v1.459-' + n + '.png'))), 'capturas: v1.459-avance.png, v1.459-evolucion.png, v1.459-prioridad-alta.png y v1.459-resumen.png');
  }
  fs.rmSync(datos, { recursive: true, force: true });
  if (fallos) { console.log('\n== ' + fallos + ' FALLOS =='); process.exit(1); }
  console.log('\n== v1.459 EN ORDEN ==');
})().catch(e => { console.log('FALLO (excepcion): ' + (e && e.stack || e)); process.exit(1); });
