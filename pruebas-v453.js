/*
 * BATERIA v1.453 — LA ESTIMACION DE AVANCE SIEMPRE BLOQUEADA EN EL ENLACE COMPARTIDO.
 *
 * Erick (9/11/2026): «la estimación de avance se debe mantener bloqueada al compartir enlace». La v1.452 habia puesto una casilla
 * «Estimacion de avance» en cada enlace; se quita: en el enlace solo se elige «Aconex» y la estimacion vuelve a lo de la v1.381
 * (deshabilitada, sin la Curva S ni las metricas, y el servidor no le manda el plan ni las fechas clave), aunque el enlace se haya
 * guardado con «estimacion» en la v1.452. Se prueba (proyecto, plan, comunicaciones y personas inventados):
 *   1. el codigo: el portal y el servidor como en la v1.381 para la estimacion; lo que guarda cada enlace (solo «Aconex»);
 *   2. en un navegador, con el servidor real: la ventana de enlaces (solo «Aconex»); el servidor no guarda «estimacion» aunque se la
 *      manden; el enlace guardado con «estimacion» y «Aconex»: «Aconex» si, la estimacion deshabilitada, con candado, sin la Curva S, sin
 *      el plan en lo que manda el servidor y sin poder abrirla a la fuerza; sin errores de JavaScript.
 */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process'), http = require('http'), crypto = require('crypto'), vm = require('vm');
let fallos = 0;
const ok = (c, m) => { if (c) console.log('  OK  ' + m); else { console.log('FALLO ' + m); fallos++; } };
const srv = fs.readFileSync('server.js', 'utf8'), po = fs.readFileSync('public/js/portal.js', 'utf8'), html = fs.readFileSync('public/portal.html', 'utf8');
const { declaracion } = require('./reporte-forma');
const SALIDA = fs.existsSync('/mnt/user-data/outputs') ? '/mnt/user-data/outputs' : os.tmpdir();

console.log('--- 1. El codigo ---');
ok(srv.includes("html: fgReporte(pid, g, { sinPlan: !!req.enlaceOk })") && srv.includes("html: fgPlantilla(pid, { sinPlan: !!req.enlaceOk })") && !srv.includes('enSinPlan'),
   'el servidor: a todo enlace, el analisis sin el plan, las fechas clave ni la meta (como en la v1.381)');
ok(po.includes("(PO_ENLACE ? PO_SIN_ESTIMACION : '');") && po.includes("const act = PO_ENLACE && (PO.cajetin || '1') === '1' ? '2' : (PO.cajetin || '1');") && po.includes("if (b.disabled || (PO_ENLACE && n === '1')) return;") &&
   po.includes("PO_FORMA.el.classList.toggle('modo-enlace', !!PO_ENLACE);") && !po.includes('poSinEst'),
   'el portal: en el enlace, la Curva S y las metricas no se dibujan, el cajetin activo nunca es el 1 y su boton no lo abre (como en la v1.381)');
ok(!po.includes('pEnVeEst') && po.includes('id="pEnVeAx" checked') && po.includes("[['aconex', 'Aconex']].map(") && po.includes('<b>La "Estimacion de avance" no va en el enlace</b>'),
   'la ventana de enlaces: «Ve también: Aconex» (al crear y en cada enlace) y el aviso de que la estimación no va');
ok(/js\/portal\.js\?v=548/.test(html), 'token de cache 548');
{
  const S = {}; vm.createContext(S); vm.runInContext(['enVeDe', 'enVeLimpio'].map(n => declaracion(srv, n)).join('\n'), S);
  const de = vm.runInContext('enVeDe', S), limpio = vm.runInContext('enVeLimpio', S);
  ok(JSON.stringify(de({ ve: { estimacion: true, aconex: true } })) === '{"aconex":true}' && JSON.stringify(de({})) === '{"aconex":false}' &&
     JSON.stringify(limpio({ estimacion: true, aconex: false })) === '{"aconex":false}' && JSON.stringify(limpio({ aconex: true })) === '{"aconex":true}',
     'lo que ve un enlace: solo «Aconex»; «estimacion» (guardada en la v1.452 o mandada) no se toma en cuenta');
}

(async () => {
  console.log('--- 2. En un navegador ---');
  const datos = fs.mkdtempSync(path.join(os.tmpdir(), 'v453-')), puerto = 48600 + Math.floor(Math.random() * 300);
  fs.mkdirSync(path.join(datos, 'portal-forma'), { recursive: true }); fs.mkdirSync(path.join(datos, 'gestion'), { recursive: true });
  const PRO = { id: 'b.p1', nombre: '100022-HOSPITAL MODELO', hub: 'b.h' };
  fs.writeFileSync(path.join(datos, 'portal-proyectos.json'), JSON.stringify({ proyectos: [{ id: PRO.id, nombre: PRO.nombre, hub: 'b.h', nube: 'ANIN' }] }));
  const HOY = new Date().toISOString().slice(0, 10), filas = [], incid = [], flujos = [];
  for (let n = 0; n < 12; n++) filas.push({ nombre: 'DOC-' + n + '.pdf', ruta: '01 ESTUDIO/SUB' + (n % 2), nivel1: '01 ESTUDIO', nivel2: 'SUB' + (n % 2), nivel3: '', desc: '', estado: ['Aprobado', 'En revision', 'Rechazado'][n % 3], flujo: n < 4 ? 'Flujo ' + (n + 1) : '', flujoId: n < 4 ? '#' + (n + 1) : '',
    fPrim: '2026-0' + (1 + (n % 8)) + '-10T10:00:00Z', fUlt: '2026-09-0' + (1 + (n % 8)) + 'T10:00:00Z', quien: 'Ana', quienUlt: 'Beto', version: 1, peso: 1000, k: 'K' + n, p: 0 });
  for (let n = 0; n < 6; n++) incid.push({ p: 0, e: n % 2 ? 'Cerrado' : 'Abierto', v: 'En plazo', c: 'Plantilla A', t: 'Revisores - ANIN', o: 'Ana', a: 'Consultor', f: '2026-07-0' + (1 + n), n: n + 1, ti: 'Incidencia ' + (n + 1), d: 'descripción ' + n,
    cr: ['Crítica', 'Moderada'][n % 2], im: '', ri: '', di: 'ARQ', fv: '', fc: n % 2 ? '2026-08-01' : '', fu: '2026-10-25', du: '', doc: 'DOC-' + n + '.pdf' });
  for (let s = 1; s <= 2; s++) flujos.push({ p: 0, e: s % 2 ? 'Aprobado' : 'En revisión', w: 'WF_BIM', f: '2026-05-0' + s, v: 'En plazo', n: 'Flujo ' + s, s });
  fs.writeFileSync(path.join(datos, 'portal-forma', PRO.id + '.json'), JSON.stringify({ DF: { filas, proys: [PRO], revs: [], conEstado: true }, incid, flujos, hoy: HOY, fecha: HOY + 'T08:00:00Z', quien: 'Erick', hub: 'b.h', archivos: filas.length, incidencias: incid.length, completitud: { completo: true } }));
  // el plan contractual de la Curva S (lo que el enlace NO debe recibir)
  fs.writeFileSync(path.join(datos, 'cs-planes.json'), JSON.stringify({ 'b.p1': { plan: { total: '188', fin: '2026-12-13' }, hitos: [{ c: 'KD 1', f: '2026-12-13' }], tot2: '' } }));
  const doc = {};
  [[1, 'Pendiente'], [2, 'Respondido'], [3, 'Vencido']].forEach(([i, e]) => {
    doc['r:r' + i] = { pid: 'b.p1', tipo: 'com', ref: 'HM-EC-CCom-00000' + i, asunto: 'DEO - HOSPITAL MODELO - Consulta ' + i, de: 'Contratista', contrato: 'ECC', responde: 'ANIN', fecha: '2026-09-1' + i, vence: '2026-10-1' + i,
      estadoAconex: e, origen: 'excel', deNombre: 'Juan Pérez', deOrg: 'CONSTRUCTORA DEL SUR S.A.', aconexTipo: '(ECC) Comunicación del Contratista', para: 'Rosa Díaz', por: 'Erick', cuando: 1000 + i };
  });
  fs.writeFileSync(path.join(datos, 'gestion', 'gestion-portafolio.json'), JSON.stringify(doc));
  // el enlace que se guardo en la v1.452 con las dos casillas marcadas
  const manana = new Date(Date.now() + 86400000).toISOString().slice(0, 10), H = (c) => crypto.createHash('sha256').update('enlace|' + c).digest('hex');
  fs.writeFileSync(path.join(datos, 'portal-enlaces.json'), JSON.stringify([{ id: 'eN', nombre: 'Especialistas - prueba v1.453', vence: manana, huella: H('CODIGO-V453-ENLACE-AAAAAA'), accesos: 0, proyectos: ['b.p1'], ve: { estimacion: true, aconex: true } }]));
  const BASE = 'http://127.0.0.1:' + puerto;
  const env = Object.assign({}, process.env, { PORT: String(puerto), DATOS_DIR: datos, HORA_CIERRE: '24', HORA_APERTURA: '0', ADMIN_USER: 'admin', ADMIN_PASS: 'clave-de-prueba', APS_API_BASE: 'http://127.0.0.1:1', PRUEBA_SESION: '1',
    SESSION_SECRET: 'secreto-de-sesion-de-prueba-v453' });
  delete env.GH_TOKEN; delete env.GH_REPO; delete env.VISOR_ACCESO;
  const envoltorio = path.join(process.cwd(), '_srv-prueba-v453.js');
  fs.writeFileSync(envoltorio, srv.replace("const API_BASE = 'https://developer.api.autodesk.com';", "const API_BASE = process.env.APS_API_BASE || 'https://developer.api.autodesk.com';"));
  const pr = cp.spawn(process.execPath, [envoltorio], { env, cwd: process.cwd() }); let log = ''; pr.stdout.on('data', t => { log += t; }); pr.stderr.on('data', t => { log += t; });
  const pide = (r) => new Promise((resv) => { const q = http.request({ host: '127.0.0.1', port: puerto, path: r, timeout: 4000 }, (x) => { x.resume(); x.on('end', () => resv(x.statusCode)); }); q.on('error', () => resv(0)); q.on('timeout', () => { q.destroy(); resv(0); }); q.end(); });
  let listo = false; for (let i = 0; i < 80 && !listo; i++) { await new Promise(r => setTimeout(r, 500)); listo = (await pide('/acceso')) === 200; }
  ok(listo, 'el servidor arranca con el analisis guardado, el plan y el enlace de la v1.452 sembrados');
  fs.writeFileSync(path.join(datos, 'conf.json'), JSON.stringify({ B: BASE, SAL: SALIDA, vence: manana }));
  fs.writeFileSync(path.join(datos, 'v.py'), String.raw`from playwright.sync_api import sync_playwright
import json,sys
C=json.load(open(sys.argv[1])); B=C["B"]; SAL=C["SAL"]
R={"err":[]}
VIS="[1,2,4,5].filter(n=>getComputedStyle(document.getElementById('pCaj'+n)).display!=='none')"
def esp(pg, js, t=20000): pg.wait_for_function(js, timeout=t)
with sync_playwright() as p:
  b=p.chromium.launch()
  # ---- el administrador: la ventana de enlaces ----
  ctx=b.new_context(viewport={"width":1600,"height":1000})
  ctx.request.post(B+"/api/acceso/admin", data={"usuario":"admin","clave":"clave-de-prueba"})
  ctx.request.post(B+"/api/__prueba/sesion-autodesk", data={"token":"tk-a","nombre":"Erick","portal":True})
  pg=ctx.new_page(); pg.on("pageerror", lambda x: R["err"].append("admin: "+str(x)[:300]))
  pg.goto(B+"/portal.html")
  esp(pg, "typeof poEnlacesAbre==='function' && PO.rolLeido===true && PO.esAdmin===true", 60000); pg.wait_for_timeout(800)
  R["aPlan"]=pg.evaluate("fetch('/api/portal/b.p1/forma-guardada?completo=1',{credentials:'include'}).then(x=>x.json()).then(j=>[j.estado, /\"total\":\"188\"/.test(j.html), /KD 1/.test(j.html)])")
  # el servidor no guarda «estimacion» aunque se la manden
  R["crea"]=pg.evaluate("(async()=>{const r=await fetch('/api/portal-enlaces',{method:'POST',credentials:'include',headers:{'Content-Type':'application/json'},body:JSON.stringify({nombre:'Mandado con estimacion',vence:'"+C["vence"]+"',ve:{estimacion:true,aconex:true}})}); return r.status})()")
  pg.evaluate("poEnlacesAbre()"); pg.wait_for_selector("#pEnlacesV table.tabla", timeout=10000); pg.wait_for_timeout(400)
  R["ven"]=pg.evaluate("""(()=>{const c=document.getElementById('pEnlacesV'); return {est:!!document.getElementById('pEnVeEst'), ax:!!(document.getElementById('pEnVeAx')||{}).checked, aviso:document.getElementById('pEnlacesCuerpo').innerText.slice(0,700),
     filas:[...c.querySelectorAll('table.tabla tr')].slice(1).map(r=>r.children[0].innerText+'='+[...r.querySelectorAll('[data-en-ve]')].map(i=>i.getAttribute('data-en-vek')+':'+i.checked).join('/')),
     cab:[...c.querySelectorAll('table.tabla tr:first-child th')].map(t=>t.innerText)}})()""")
  R["lista"]=pg.evaluate("fetch('/api/portal-enlaces',{credentials:'include'}).then(x=>x.json()).then(j=>j.enlaces.map(e=>e.nombre+':'+JSON.stringify(e.ve)))")
  try:
    pg.locator("#pEnlacesV").screenshot(path=SAL+"/v1.453-enlaces-solo-aconex.png")
  except Exception as e:
    R["cap1"]=str(e)
  # ---- quien abre el enlace guardado con «estimacion» y «Aconex» ----
  cv=b.new_context(viewport={"width":1600,"height":1000})
  pv=cv.new_page(); pv.on("pageerror", lambda x: R["err"].append("enlace: "+str(x)[:300]))
  pv.goto(B+"/portal/v/CODIGO-V453-ENLACE-AAAAAA"); esp(pv, "typeof PO!=='undefined' && PO.proyectos && PO.proyectos.length>=1 && !!PO.enlace", 60000); pv.wait_for_timeout(1200)
  R["ve"]=pv.evaluate("PO.enlace.ve")
  pv.evaluate("document.querySelector(\"#pLista .proy[data-k='b.p1']\").click()")
  esp(pv, "PO.sel==='b.p1' && PO_FORMA.pid==='b.p1' && PO_FORMA.estado==='listo' && document.querySelectorAll('#pFormaVivo [data-caj]').length===4", 60000); pv.wait_for_timeout(1500)
  R["v"]=pv.evaluate("""(()=>{const b1=document.querySelector('#pFormaVivo [data-caj="1"]'), z=document.getElementById('dfCsZona'); return {
     tabs:[...document.querySelectorAll('#pTabCont .pests button')].map(x=>x.innerText), cajs:[...document.querySelectorAll('#pFormaVivo [data-caj]')].map(x=>x.textContent),
     b1:[b1.disabled, b1.className, b1.title, getComputedStyle(b1).cursor], on:[...document.querySelectorAll('#pFormaVivo [data-caj].on')].map(x=>x.getAttribute('data-caj')), vis:""" + VIS + """,
     csVacia:!z || z.innerHTML.trim()==='', met:getComputedStyle(document.getElementById('dfMet')).display, modo:document.getElementById('pFormaVivo').classList.contains('modo-enlace'), exp:!!document.querySelector('#pTabCont .pExp') }})()""")
  pv.click("#pFormaVivo [data-caj='1']", force=True); pv.wait_for_timeout(300)
  R["vClic"]=pv.evaluate(VIS)
  R["vForzado"]=pv.evaluate("(()=>{const b=document.querySelector('#pFormaVivo [data-caj=\"1\"]'); if (b.onclick) b.onclick(); PO.cajetin='1'; poRepDistribuye(); return ["+VIS+", (document.querySelector('#pFormaVivo [data-caj].on')||{}).getAttribute('data-caj')]; })()")
  R["vServ"]=pv.evaluate("fetch('/api/enlace/forma-guardada/b.p1?completo=1',{credentials:'include'}).then(x=>x.json()).then(j=>[j.estado, /\"total\":\"188\"/.test(j.html), /KD 1/.test(j.html), j.html.indexOf('var CS_PLANES = {};')>=0, j.html.indexOf('DOC-11.pdf')>=0])")
  R["vPlanApi"]=pv.evaluate("fetch('/api/cs-plan',{credentials:'include'}).then(x=>x.status)")
  try:
    pv.evaluate("window.scrollTo(0,0); poIzq(true)"); pv.mouse.move(8, 900); pv.wait_for_timeout(600)
    pv.screenshot(path=SAL+"/v1.453-enlace-estimacion-bloqueada.png", clip={"x":0,"y":0,"width":1600,"height":560})
    pv.evaluate("poIzq(false)")
  except Exception as e:
    R["cap2"]=str(e)
  # «Aconex» si lo ve (en solo lectura)
  pv.click("#pTabCont .pests [data-pest='ax']"); pv.wait_for_selector("#pAconexCasa #gpVentana.gpDock table.gpT", timeout=30000); pv.wait_for_timeout(600)
  R["vAx"]=pv.evaluate("({solo:GP.soloLectura, n:Object.keys(GP.doc).filter(k=>/^r:/.test(k)).length})")
  b.close()
print(json.dumps(R))
`);
  const salida = await new Promise((resv) => { const pp = cp.spawn('python3', [path.join(datos, 'v.py'), path.join(datos, 'conf.json')]); let so = '', se = ''; pp.stdout.on('data', t => { so += t; }); pp.stderr.on('data', t => { se += t; }); pp.on('close', () => resv({ so, se })); });
  let B = null; try { B = JSON.parse(salida.so.trim().split('\n').pop()); } catch (e) { B = null; }
  pr.kill(); try { fs.unlinkSync(envoltorio); } catch (e) {}
  if (B && process.env.V453_DEPURA) fs.writeFileSync(process.env.V453_DEPURA, JSON.stringify(B, null, 1));
  if (!B) { ok(false, 'el portal se abrio en el navegador'); console.log(salida.se.slice(-3000), log.slice(-1500)); }
  else {
    ok(!B.err.length, 'sin errores de JavaScript' + (B.err.length ? ': ' + B.err.join(' | ') : ''));
    console.log('   el administrador');
    ok(B.aPlan[0] === 'listo' && B.aPlan[1] && B.aPlan[2], 'su analisis guardado trae el plan y la fecha clave (lo que el enlace no debe recibir)');
    ok(!B.ven.est && B.ven.ax && B.ven.cab.includes('Ve tambien') && JSON.stringify(B.ven.filas.slice().sort()) === JSON.stringify(['Especialistas - prueba v1.453=aconex:true', 'Mandado con estimacion=aconex:true']) &&
       /La "Estimacion de avance" no va en el enlace/.test(B.ven.aviso) && /«Aconex»/.test(B.ven.aviso),
       'la ventana de enlaces: «Ve también: Aconex» al crear y en cada enlace, sin casilla de la estimación; el aviso dice que la estimación no va en el enlace');
    const guardado = JSON.parse(fs.readFileSync(path.join(datos, 'portal-enlaces.json'), 'utf8')).find(e => e.nombre === 'Mandado con estimacion');
    ok(B.crea === 200 && guardado && JSON.stringify(guardado.ve) === '{"aconex":true}' && B.lista.length === 2 && B.lista.every(t => !/"estimacion"/.test(t)),
       'el servidor no guarda «estimacion» aunque se la manden, ni la muestra en los enlaces guardados en la v1.452');
    console.log('   el enlace guardado con «estimacion» y «Aconex» (v1.452)');
    const v = B.v;
    ok(JSON.stringify(B.ve) === '{"aconex":true}' && v.tabs.join() === 'Flujos Autodesk Forma,Aconex' && B.vAx.solo && B.vAx.n === 3 && v.exp, 've «Flujos Autodesk Forma» y «Aconex» (en solo lectura, con sus 3 comunicaciones); v1.462: exporta (sin la Estimación de avance)');
    ok(v.b1[0] === true && /pCajNo/.test(v.b1[1]) && /No disponible en el enlace compartido/.test(v.b1[2]) && v.b1[3] === 'not-allowed' && v.cajs[0] === '🔒 Estimacion de avance' && v.on.join() === '2' && v.vis.join() === '2',
       '«Estimación de avance» DESHABILITADA: gris, con candado, «No disponible en el enlace compartido»; abre en «Estado de incidencias»');
    ok(B.vClic.join() === '2' && B.vForzado[0].join() !== '1' && B.vForzado[1] !== '1', '   ni el clic, ni su manejador, ni forzar el estado del portal la abren');
    ok(v.csVacia && v.met === 'none' && v.modo, '   la Curva S no se dibuja, sin «Métricas de documentación»');
    ok(B.vServ[0] === 'listo' && !B.vServ[1] && !B.vServ[2] && B.vServ[3] && B.vServ[4] && [401, 403].includes(B.vPlanApi), '   el servidor no le manda el plan ni las fechas clave (el resto del analisis, si), ni los planes guardados (' + B.vPlanApi + ')');
    ok(!B.cap1 && !B.cap2 && ['v1.453-enlaces-solo-aconex.png', 'v1.453-enlace-estimacion-bloqueada.png'].every(f => fs.existsSync(path.join(SALIDA, f))), 'capturas: v1.453-enlaces-solo-aconex.png y v1.453-enlace-estimacion-bloqueada.png');
  }
  fs.rmSync(datos, { recursive: true, force: true });
  if (fallos) { console.log('\n== ' + fallos + ' FALLOS =='); process.exit(1); }
  console.log('\n== v1.453 EN ORDEN ==');
})().catch(e => { console.log('FALLO (excepcion): ' + (e && e.stack || e)); process.exit(1); });
