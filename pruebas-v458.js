/*
 * BATERIA v1.458 — EL REGISTRO CON EL DASHBOARD DEO AL COSTADO, Y LOS CUATRO NUMEROS DEL AVANCE DEL REPORTE ELEGIDO.
 *
 * Erick (9/11/2026): «los cuadros (abiertas, vencidas, etc.) todos deben actualizarse si es que selecciono alguna fecha … ya que no se están
 * actualizando»; «los gráficos 1, 2, 3, 4 y 5 [1, 2, 4, 5 y 7 del Dashboard DEO] vayan en la zona [libre, a la derecha del avance] … el
 * gráfico 6 [el 10] al costado de [la evolución por reporte]». Se prueba (proyecto, comunicaciones, personas y numeros inventados), en un
 * navegador con el servidor real, con tres reportes del document control importados:
 *   1. los cuatro numeros y el ritmo del avance: del ultimo reporte; con una fecha elegida, de ese reporte (y su anterior);
 *   2. a la derecha del avance, los graficos 1, 2, 4, 5 y 7 del Dashboard DEO (sin numero), y a la derecha de la evolucion el 10: de las
 *      abiertas del reporte que se ve, con los filtros del registro; los mismos numeros que el Dashboard DEO;
 *   3. un clic en ellos filtra todo el registro (la tabla), se combinan, un punto del 10 elige el reporte, «Quitar filtros» lo suelta;
 *      en grande tambien filtra; sin errores.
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
ok(gp.includes('function gpAvDash(C, V, S) {') && gp.includes('function gpAvDashClic(dim, k, i) {') && gp.includes('const GP_AV_DASH = [1, 2];') && gp.includes('V.avDash = gpAvDash(C, V, S);') && gp.includes("const EV = V.EV, id = 'gp-av', panel = V.avDash && V.avDash.arriba;") && gp.includes('const panel = V.avDash && V.avDash.abajo;') &&
   gp.includes("const iE = R && R.key ? Dd.findIndex(d => d.c.key === R.key) : -1, iU = iE >= 0 ? iE : nC - 1, ult = Dd[iU], ant = Dd[iU - 1] || null;"),
   'en «Registro contractual NEC» (y en el proyecto, «Registro ACONEX»): los cuatro números del avance son del reporte elegido; a la derecha del avance, los gráficos 1, 2, 4, 5 y 7 del Dashboard DEO; a la derecha de la evolución, el 10');
ok(/js\/gestion-portafolio\.js\?v=545/.test(html), 'token de cache 545');
ok(JSON.stringify(M.gpAvDashF({ key: 'k', e: 'Vencido' })) === '{"es":["Vencido"]}' && JSON.stringify(M.gpAvDashF({ key: 'k', ab: true, f: { ct: ['Supervisor NEC'] } })) === '{"ct":["Supervisor NEC"]}' && JSON.stringify(M.gpAvDashF(null)) === '{}' &&
   M.gpEvTxt({ key: 'f:2026-11-19', ab: true, f: { es: ['Vencido'], ct: ['Supervisor NEC'] } }) === 'abiertas · reporte del 19-nov-2026 · estado Vencido · contrato Supervisor NEC',
   'lo elegido en esos gráficos queda con el reporte (y se dice: «abiertas · reporte del 19-nov-2026 · estado Vencido · contrato Supervisor NEC»)');

(async () => {
  console.log('--- 1. En un navegador ---');
  const datos = fs.mkdtempSync(path.join(os.tmpdir(), 'v458-')), puerto = 48100 + Math.floor(Math.random() * 300);
  fs.mkdirSync(path.join(datos, 'portal-forma'), { recursive: true }); fs.mkdirSync(path.join(datos, 'gestion'), { recursive: true });
  const PRO = [{ id: 'b.p1', nombre: '100088-HOSPITAL MODELO' }], HOY = new Date().toISOString().slice(0, 10);
  fs.writeFileSync(path.join(datos, 'portal-proyectos.json'), JSON.stringify({ proyectos: PRO.map(p => ({ id: p.id, nombre: p.nombre, hub: 'b.h', nube: 'ANIN' })) }));
  for (const p of PRO) fs.writeFileSync(path.join(datos, 'portal-forma', p.id + '.json'), JSON.stringify({ DF: { filas: [{ nombre: 'D.pdf', ruta: 'A', nivel1: 'A', nivel2: '', nivel3: '', desc: '', estado: 'Aprobado', flujo: '', flujoId: '', fPrim: HOY + 'T10:00:00Z', fUlt: HOY + 'T10:00:00Z', quien: 'Ana', quienUlt: 'Ana', version: 1, peso: 1, k: 'K', p: 0 }], proys: [{ id: p.id, nombre: p.nombre }], revs: [], conEstado: true }, incid: [], flujos: [], hoy: HOY, fecha: HOY + 'T08:00:00Z', quien: 'Erick', hub: 'b.h', archivos: 1, incidencias: 0, completitud: { completo: true } }));
  fs.writeFileSync(path.join(datos, 'gestion', 'gestion-portafolio.json'), JSON.stringify({}));
  const DIR = path.join(datos, 'arch'); fs.mkdirSync(DIR);
  for (const [n, r] of Object.entries(REP)) fs.writeFileSync(path.join(DIR, n), libro(r));
  const BASE = 'http://127.0.0.1:' + puerto;
  const env = Object.assign({}, process.env, { PORT: String(puerto), DATOS_DIR: datos, HORA_CIERRE: '24', HORA_APERTURA: '0', ADMIN_USER: 'admin', ADMIN_PASS: 'clave-de-prueba', APS_API_BASE: 'http://127.0.0.1:1', PRUEBA_SESION: '1',
    SESSION_SECRET: 'secreto-de-sesion-de-prueba-v458' });
  delete env.GH_TOKEN; delete env.GH_REPO; delete env.VISOR_ACCESO;
  const srv = fs.readFileSync('server.js', 'utf8'), envoltorio = path.join(process.cwd(), '_srv-prueba-v458.js');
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
AV=r"""(()=>{const c=document.querySelector("#gpCuerpo [data-caja='gp-av']"); if(!c) return null; const k=[...c.querySelectorAll('.gpAvKpis .gpKpi')].map(x=>x.querySelector('span').innerText+'='+x.querySelector('b').innerText+(x.classList.contains('on')?'*':''));
  const der=c.querySelector('.gpAvDer'), svg=c.querySelector('.gpAvIzq svg'), ev=document.querySelector("#gpCuerpo [data-caja='gp-ev']"), d10=ev&&ev.querySelector('.gpAvDer');
  const cj=(r)=>[...r.querySelectorAll('[data-caja^="gpa-c"]')].map(x=>x.getAttribute('data-caja')+':'+x.querySelector('h2 span').textContent);
  return {k, hint:c.querySelector('.gpHint').innerText, ritmo:(c.querySelector('.gpAvRitmo')||{}).innerText||'', cajas:der?cj(der):[], cajas10:d10?cj(d10):[],
    alLado: !!(der&&svg) && der.getBoundingClientRect().left >= svg.getBoundingClientRect().right - 2 && der.getBoundingClientRect().top < svg.getBoundingClientRect().bottom,
    alLado10: !!(d10&&ev) && d10.getBoundingClientRect().left >= ev.querySelector('.gpAvIzq svg').getBoundingClientRect().right - 2,
    cab:(der&&der.querySelector('.gpAvDerCab')||{}).innerText||''}})()"""
PIE=r"""[...document.querySelectorAll("#gpCuerpo [data-caja='gpa-c1'] path.s")].map(p=>p.getAttribute('data-k')+'='+p.querySelector('title').textContent.split(': ')[1].split(' ')[0]+(p.getAttribute('opacity')?'~':''))"""
BAR=lambda n: r"""[...document.querySelectorAll("#gpCuerpo [data-caja='gpa-c%s'] [data-graf] title")].map(t=>t.textContent).filter((v,i,a)=>a.indexOf(v)===i)""" % n
TABLA="[...[...document.querySelectorAll('#gpCuerpo table.gpT')].pop().querySelectorAll('tr')].slice(1).map(r=>r.children[3].innerText.trim()).sort().join()"
REPJ="JSON.stringify(GP.reg.rep||null)"
CLIC=lambda sel: "document.querySelector(\"%s\").dispatchEvent(new MouseEvent('click',{bubbles:true}))" % sel
with sync_playwright() as p:
  b=p.chromium.launch()
  ctx=b.new_context(viewport={"width":1700,"height":1000}, accept_downloads=True, device_scale_factor=2)
  ctx.request.post(B+"/api/acceso/admin", data={"usuario":"admin","clave":"clave-de-prueba"})
  ctx.request.post(B+"/api/__prueba/sesion-autodesk", data={"token":"tk-a","nombre":"Erick","portal":True})
  pg=ctx.new_page(); pg.on("pageerror", lambda x: R["err"].append("admin: "+str(x)[:300]))
  pg.goto(B+"/portal.html")
  esp(pg, "typeof gpAbre==='function' && PO.rolLeido===true && PO.portCarga && PO.portCarga.hechos===1", 60000)
  pg.click("#pGestion"); pg.wait_for_selector("#gpPests [data-gpt='registro']", timeout=30000); pg.click("#gpPests [data-gpt='registro']"); pg.wait_for_timeout(500)
  for a in C["ARCH"]:
    with pg.expect_file_chooser() as fc:
      pg.click("[data-gpa='regImporta']")
    fc.value.set_files(os.path.join(DIR, a)); pg.wait_for_selector(".gpModal #gpImpCnt", timeout=15000); pg.wait_for_timeout(300)
    pg.click(".gpModal .gpMp .gpPrim"); esp(pg, "!document.querySelector('.gpModal')", 30000); pg.wait_for_timeout(600)
  pg.evaluate("GP.reg.verRep='ultimo'; GP.reg.pid=''; GP.reg.rep=null; gpPinta()"); pg.wait_for_timeout(600)
  R["a0"]=pg.evaluate(AV); R["p0"]=pg.evaluate(PIE); R["b2"]=pg.evaluate(BAR(2)); R["t0"]=pg.evaluate(TABLA)
  try:
    pg.locator("#gpCuerpo [data-caja='gp-av']").screenshot(path=SAL+"/v1.458-avance-con-dashboard.png")
    pg.locator("#gpCuerpo [data-caja='gp-ev']").screenshot(path=SAL+"/v1.458-evolucion-con-grafico-10.png")
  except Exception as e:
    R["cap"]=str(e)
  # 1. una fecha (la franja del 19-nov): los cuatro numeros, el ritmo y los graficos del costado, de ese reporte
  ev(pg, CLIC("#gpCuerpo [data-caja='gp-av'] rect[data-graf='gp-ava'][data-k='f:2026-11-19']")); R["a1"]=pg.evaluate(AV); R["p1"]=pg.evaluate(PIE); R["b2_1"]=pg.evaluate(BAR(2)); R["t1"]=pg.evaluate(TABLA); R["r1"]=pg.evaluate(REPJ)
  # 2. un clic en la torta (Vencido) y en «por contrato» (Supervisor NEC): todo el registro se filtra
  ev(pg, CLIC("#gpCuerpo [data-caja='gpa-c1'] path[data-k='Vencido']")); R["t2"]=pg.evaluate(TABLA); R["r2"]=pg.evaluate(REPJ); R["a2"]=pg.evaluate(AV)
  ev(pg, CLIC("#gpCuerpo [data-caja='gpa-c2'] [data-graf='gpa-ct'][data-k='Supervisor NEC']")); R["t3"]=pg.evaluate(TABLA); R["r3"]=pg.evaluate(REPJ); R["p3"]=pg.evaluate(PIE)
  R["aviso"]=pg.evaluate("document.querySelector('#gpCuerpo').innerText.indexOf('contrato Supervisor NEC')>=0")
  # 3. un punto del 10 (el 26-nov): ese reporte, con lo elegido
  ev(pg, CLIC("#gpCuerpo [data-caja='gpa-c10'] g[data-graf='gpa-rep'][data-k='f:2026-11-26']")); R["t4"]=pg.evaluate(TABLA); R["r4"]=pg.evaluate(REPJ); R["a4"]=pg.evaluate(AV)
  # 4. en grande tambien filtra; «Quitar filtros» lo suelta
  ev(pg, CLIC("#gpCuerpo [data-gpa='regQuita']")); R["r5"]=pg.evaluate(REPJ); R["t5"]=pg.evaluate(TABLA)
  pg.click("#gpCuerpo [data-zoom='gpa-c5']"); pg.wait_for_selector("#gpZoom svg", timeout=8000); pg.wait_for_timeout(300)
  ev(pg, CLIC("#gpZoom [data-graf='gpa-or'][data-k='SUPERVISOR NEC']")); R["z1"]={"t":pg.evaluate(TABLA), "r":pg.evaluate(REPJ)}
  pg.evaluate("document.querySelectorAll('#gpZoom').forEach(m=>m.remove()); GP.zoom=null"); ev(pg, CLIC("#gpCuerpo [data-gpa='regQuita']"))
  # 5. el Dashboard DEO del mismo reporte: los mismos numeros
  pg.evaluate("GP.pest='dash'; gpPinta()"); pg.wait_for_selector("#gpCuerpo .gpDash", timeout=20000); pg.wait_for_timeout(400)
  ev(pg, CLIC("#gpCuerpo [data-gpa='dashQuita']")); ev(pg, CLIC("#gpCuerpo [data-caja='gpd-c1'] g[data-graf='gpd-es'][data-k='Vencido']"))
  R["dash"]={"p":pg.evaluate(PIE.replace('gpa-c1','gpd-c1')), "b2":pg.evaluate(BAR(2).replace('gpa-c','gpd-c'))}
  b.close()
print(json.dumps(R))
`);
  const salida = await new Promise((resv) => { const pp = cp.spawn('python3', [path.join(datos, 'v.py'), path.join(datos, 'conf.json')]); let so = '', se = ''; pp.stdout.on('data', t => { so += t; }); pp.stderr.on('data', t => { se += t; }); pp.on('close', () => resv({ so, se })); });
  let B = null; try { B = JSON.parse(salida.so.trim().split('\n').pop()); } catch (e) { B = null; }
  pr.kill(); try { fs.unlinkSync(envoltorio); } catch (e) {}
  if (B && process.env.V458_DEPURA) fs.writeFileSync(process.env.V458_DEPURA, JSON.stringify(B, null, 1));
  if (!B) { ok(false, 'el portal se abrio en el navegador'); console.log(salida.se.slice(-3000), log.slice(-1500)); }
  else {
    const TODAS = 'ANIN-PS-SMC-000412,ANIN-PS-SMC-000413,HM-EC-CCom-000403,HM-EC-CCom-000406,HM-EC-NEC-000404';   // (la tabla, del ultimo reporte)
    ok(!B.err.length, 'sin errores de JavaScript' + (B.err.length ? ': ' + B.err.join(' | ') : ''));
    const a0 = B.a0 || {};
    ok(a0.k && a0.k.join() === 'Abiertas (pendientes y vencidas)=5,Vencidas=2,Llegaron (abiertas nuevas)=2,Se atendieron=3' && /En los últimos 2 reportes llegaron 5 y se atendieron 4/.test(a0.ritmo) && /26-nov-2026/.test(a0.hint),
       'sin elegir fecha, los cuatro números son del último reporte (26-nov: abiertas 5, vencidas 2, llegaron 2, se atendieron 3)');
    ok(a0.cajas.join('|') === 'gpa-c1:ESTADO GENERAL DE COMUNICACIONES|gpa-c2:COMUNICACIONES POR CONTRATO' &&
       a0.cajas10.join() === 'gpa-c10:EVOLUCIÓN POR REPORTE DE COMUNICACIONES' && a0.alLado && a0.alLado10 && /abiertas del reporte del 26-nov-2026/i.test(a0.cab) && B.t0 === TODAS,
       'a la derecha del avance, los gráficos 1 y 2 del Dashboard DEO (sin número; v1.459: el 4 y el 5 van en el resumen y el 7 con los gráficos chicos); a la derecha de la evolución, el 10; del reporte que se ve');
    ok(B.p0.join() === 'Vencido=2,Pendiente=3' && B.b2.join() === 'Contratista Principal: 3,Supervisor NEC: 2', '   con sus números (26-nov): torta Vencido 2 · Pendiente 3; por contrato: Contratista Principal 3 · Supervisor NEC 2');
    const a1 = B.a1 || {};
    ok(a1.k && a1.k.join() === 'Abiertas (pendientes y vencidas)=6*,Vencidas=3,Llegaron (abiertas nuevas)=3,Se atendieron=1' && /En el último reporte llegaron 3 y se atendieron 1/.test(a1.ritmo) && /19-nov-2026 \(el elegido/.test(a1.hint) &&
       B.p1.join() === 'Vencido=3,Pendiente=3' && B.b2_1.join() === 'Contratista Principal: 4,Supervisor NEC: 2' && /19-nov-2026/.test(a1.cab) &&
       B.t1 === 'ANIN-FB-000405,ANIN-PS-SMC-000411,ANIN-PS-SMC-000412,HM-EC-CCom-000401,HM-EC-CCom-000403,HM-EC-NEC-000404',
       'con una fecha elegida (19-nov), todo se actualiza: los cuatro números (abiertas 6, vencidas 3, llegaron 3, se atendieron 1), el ritmo, los gráficos del costado y la tabla');
    ok(B.r2 === '{"key":"f:2026-11-19","e":"Vencido"}' && B.t2 === 'ANIN-FB-000405,ANIN-PS-SMC-000411,HM-EC-CCom-000401' && B.a2.k[1] === 'Vencidas=3*' &&
       B.t3 === 'ANIN-PS-SMC-000411' && B.r3 === '{"key":"f:2026-11-19","ab":true,"f":{"es":["Vencido"],"ct":["Supervisor NEC"]}}' && B.aviso,
       'un clic en la torta (Vencido) filtra todo el registro (3) y marca «Vencidas»; otro en «por contrato» (Supervisor NEC) se suma (1) y se dice en el aviso');
    ok(B.r4 === '{"key":"f:2026-11-26","ab":true,"f":{"es":["Vencido"],"ct":["Supervisor NEC"]}}' && B.t4 === 'ANIN-PS-SMC-000412' && B.a4.k[0] === 'Abiertas (pendientes y vencidas)=5',
       'un punto del gráfico 10 (26-nov) elige ese reporte, con lo elegido (1), y los cuatro números vuelven a ese reporte');
    ok(B.r5 === 'null' && B.t5 === TODAS && B.z1.t === 'ANIN-PS-SMC-000413' && /"or":\["SUPERVISOR NEC"\]/.test(B.z1.r), '«Quitar filtros» lo suelta; en grande (⤢) también filtra (organización Supervisor NEC: 1)');
    ok(B.dash.p.join() === 'Vencido=2,Pendiente=3' && B.dash.b2.join() === 'Contratista Principal: 3,Supervisor NEC: 2', '   los mismos números que el «Dashboard DEO» del mismo reporte');
    ok(!B.cap && fs.existsSync(path.join(SALIDA, 'v1.458-avance-con-dashboard.png')) && fs.existsSync(path.join(SALIDA, 'v1.458-evolucion-con-grafico-10.png')), 'capturas: v1.458-avance-con-dashboard.png y v1.458-evolucion-con-grafico-10.png');
  }
  fs.rmSync(datos, { recursive: true, force: true });
  if (fallos) { console.log('\n== ' + fallos + ' FALLOS =='); process.exit(1); }
  console.log('\n== v1.458 EN ORDEN ==');
})().catch(e => { console.log('FALLO (excepcion): ' + (e && e.stack || e)); process.exit(1); });
