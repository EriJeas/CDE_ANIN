/*
 * BATERIA v1.460 — «ALERTAS PROPUESTAS» CON LAS CARPETAS DEL REPORTE, SIN LOS NUMEROS EN LAS PESTAÑAS DEL PROYECTO, Y «VER LA EVIDENCIA»
 * QUE LLEVA A «DETALLE DE INCIDENCIAS».
 *
 * Erick (10/11/2026): «quitar los números que aparecen en Dashboard Aconex y Alertas propuestas, … en el botón de alertas propuestas que
 * aparezca la barra de selección de carpetas que tenemos, y que las recomendaciones de alertas propuestas se actualicen al seleccionar
 * carpetas. … donde dice ver evidencia, … que esas evidencias me lleven a la tabla "Detalle de incidencias" del módulo "Estado de
 * incidencia" que está dentro de "Flujos Autodesk forma"». Se prueba con un proyecto, archivos, revisiones e incidencias inventados:
 *   1. lo puro: el analisis acotado a unas carpetas (como el reporte), las listas en cascada y las alertas recalculadas con su clave;
 *   2. en un navegador, con el servidor real: sin numeros en las pestañas del proyecto; la barra de carpetas en «Alertas propuestas» (la
 *      misma eleccion del reporte); las alertas cambian al elegir; «Ver la evidencia» abre «Detalle de incidencias» con esas incidencias;
 *      tambien desde la ventana de la gestion; sin errores.
 */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), vm = require('vm'), http = require('http'), cp = require('child_process');
let fallos = 0;
const ok = (c, m) => { if (c) console.log('  OK  ' + m); else { console.log('FALLO ' + m); fallos++; } };
const SALIDA = fs.existsSync('/mnt/user-data/outputs') ? '/mnt/user-data/outputs' : os.tmpdir();
const gp = fs.readFileSync('public/js/gestion-portafolio.js', 'utf8'), po = fs.readFileSync('public/js/portal.js', 'utf8'), html = fs.readFileSync('public/portal.html', 'utf8');
const C = { console, Date, Math, JSON, Intl, WeakMap, Map, Set }; vm.createContext(C);
vm.runInContext(require('./reporte-forma').fuentesComunes(['dfDias', 'dfCurvaCalc', 'dfFechaDe', 'dfPlanCurva', 'dfCurvaY', 'dfUbicaIncidencias', 'dfClaveFila', 'dfClaveArchivo', 'dfNormNombre', 'dfSinExt']), C);
vm.runInContext(fs.readFileSync('public/js/relacion-incidencias.js', 'utf8'), C);
vm.runInContext(gp + '\n;this.__M = { gpGCarpetas, gpCarpNiveles, gpAlertasCarpetas, gpPortafolio, gpAlertas, gpDocDe, gpSuma, gpAlIncs, gpIdFlujo, gpEsRechazo, gpImpactoPrepara, gpCfg, riPrepara, RI_REGLAS_BASE };', C);
const M = C.__M;
const HOY = (() => { const t = new Date(); return new Date(t.getTime() - t.getTimezoneOffset() * 60000).toISOString().slice(0, 10); })(), d = (n) => M.gpSuma(HOY, n);
const DATOS = d(-2), e = (n) => M.gpSuma(DATOS, -n);   // la fecha de los datos; creada hace n dias

/* ---- el proyecto de la prueba: dos carpetas, cuatro revisiones, diez incidencias del contratista abiertas ---- */
const NOMBRE = '100088-HOSPITAL MODELO';
const fila = (nombre, n1, n2, k, estado, flujoId) => ({ nombre, ruta: n1 + '/' + n2, nivel1: n1, nivel2: n2, nivel3: '', desc: '', estado, flujo: 'Revisión ' + flujoId, flujoId,
  fPrim: d(-30) + 'T10:00:00Z', fUlt: d(-1) + 'T10:00:00Z', quien: 'Ana Ríos', quienUlt: 'Ana Ríos', version: 1, peso: 1, k, p: 0 });
const FILAS = [fila('HM-AR-DR-101.pdf', 'Arquitectura', 'Planos', 'lin-a1', 'Aprobado', '#21'), fila('HM-AR-DR-102.pdf', 'Arquitectura', 'Planos', 'lin-a2', 'Rechazado', '#21'),
  fila('HM-AR-M3-001.rvt', 'Arquitectura', 'Modelos', 'lin-a3', 'Aprobado', '#22'), fila('HM-ES-DR-201.pdf', 'Estructuras', 'Planos', 'lin-e1', 'Rechazado', '#31'),
  fila('HM-ES-DR-202.pdf', 'Estructuras', 'Planos', 'lin-e2', 'Aprobado', '#32')];
const rev = (s, ronda, arch, re) => ({ s, n: 'Revisión ' + s, ronda, e: 'Cerrado', creado: d(-30), fin: d(-25), quien: 'Luis Mora', ini: 'Ana Ríos', arch, ap: arch - re, re, p: 0 });
const REVS = [rev(21, 1, 10, 2), rev(22, 1, 10, 0), rev(31, 1, 6, 5), rev(32, '2+', 4, 3)];   // todo: 10 de 30 (33 %); Arquitectura 2 de 20; Estructuras 8 de 10
const ALTO = 'Según el Anexo 02 – Requerimientos de Diseño, la UPSS Emergencia debe reubicarse junto al acceso vehicular; replantear la distribución del primer nivel.';
const inc = (n, e0, f, du, d0) => Object.assign({ p: 0, n, e: e0, o: 'Ing. Rosa Díaz', a: 'Consorcio Modelo', f, ti: 'Observación ' + n, d: d0 || 'Completar la leyenda de símbolos.', fv: '', fu: d(-3), v: '(sin fecha)', t: 'Arquitectura', c: 'Observación' }, du ? { du } : {});
const INCID = [inc(101, 'Abierto', e(45), 'lin-a1'), inc(102, 'Abierto', e(45), 'lin-a1'), inc(103, 'Pendiente', e(45), 'lin-a2'), inc(104, 'Abierto', e(45), 'lin-a3'), inc(105, 'Abierto', e(45), 'lin-a3'),
  inc(106, 'En curso', e(45), 'lin-a3'), inc(107, 'Abierto', e(5), 'lin-a3'), inc(201, 'Abierto', e(45), 'lin-e1', ALTO), inc(202, 'Abierto', e(5), 'lin-e2'), inc(203, 'Cerrado', e(60), 'lin-e2'),
  inc(301, 'Abierto', e(45), '')];
const G = () => ({ DF: { filas: FILAS.map(f => Object.assign({}, f)), revs: REVS.map(r => Object.assign({}, r)), proys: [{ id: 'b.p1', nombre: NOMBRE, hub: 'b.h' }], conEstado: true },
  incid: INCID.map(x => Object.assign({}, x)), flujos: [], hoy: DATOS, fecha: DATOS + 'T08:00:00Z' });

console.log('--- 0. Donde esta ---');
ok(gp.includes('function gpGCarpetas(g, pred) {') && gp.includes('function gpAlCarpBarra(pid, cs) {') && gp.includes("'<div class=\"gpBar\"><select data-gpf=\"alPid\">' + gpProyOpciones(C, S.pid, 'Todos los proyectos') + '</select>' + gpAlCarpBarra(S.pid, cs)"),
   '«Alertas propuestas»: la barra de carpetas junto al proyecto, con las mismas listas del reporte');
ok(gp.includes("(n[k] && !dk ? '<span class=\"n\">' + n[k] + '</span>' : '')") && gp.includes("poCambiaPestana('fi', { 'i:n': nums }, al.titulo);") &&
   po.includes('function poCambiaPestana(v, filtros, nombre) {') && po.includes("if (k === 'i:n') return escP(poChipIncN(v));"),
   'dentro del proyecto, sin los números en las pestañas; «Ver la evidencia» abre «Detalle de incidencias» con las incidencias de la alerta');
ok(/js\/gestion-portafolio\.js\?v=548/.test(html) && /js\/portal\.js\?v=548/.test(html), 'token de cache 548');

console.log('--- 1. Lo puro ---');
{
  const g = G(), est = M.gpGCarpetas(g, (x) => x.nivel1 === 'Estructuras');
  ok(est.DF.filas.length === 2 && est.DF.revs.map(r => r.s).join() === '31,32' && est.incid.map(x => x.n).join() === '201,202,203' && g.DF.filas.length === 5 && g.incid.length === 11,
     'el análisis acotado a «Estructuras», como lo acota el reporte: sus 2 archivos, las revisiones de sus flujos (#31 y #32, sin el «#») y las incidencias ubicadas en ellos (201, 202, 203); el original no cambia');
  ok(M.gpIdFlujo('#183') === '183' && M.gpIdFlujo(183) === '183' && M.gpEsRechazo('Rechazado') && M.gpEsRechazo('C') && M.gpEsRechazo('No aprobado') && !M.gpEsRechazo('Aprobado') && !M.gpEsRechazo('Aceptado con comentarios'),
     '   el número del flujo sin «#»; rechazado = la palabra o la letra C (como el reporte)');
  const n0 = M.gpCarpNiveles(g.DF.filas, {}), S1 = { nivel1: new Set(['Arquitectura']) }, n1 = M.gpCarpNiveles(g.DF.filas, S1);
  const nA = M.gpCarpNiveles(g.DF.filas, { nivel1: new Set(['Estructuras', 'Arquitectura']) }), nB = M.gpCarpNiveles(g.DF.filas, { nivel1: new Set(['Arquitectura', 'Estructuras']) });
  ok(n0.niveles.length === 1 && n0.niveles[0].vals.join() === 'Arquitectura,Estructuras' && !n0.pred && n1.niveles.length === 2 && n1.niveles[1].vals.join() === 'Modelos,Planos' &&
     n1.etiqueta === 'Arquitectura' && g.DF.filas.filter(n1.pred).length === 3 && n1.clave && nA.clave === nB.clave && nA.clave !== n1.clave,
     '   las listas en cascada (nivel 1; elegida «Arquitectura», su nivel 2: Modelos y Planos), su filtro y una clave por elección (el orden no importa)');
}
{
  const riP = M.riPrepara(M.RI_REGLAS_BASE), D = M.gpDocDe({}), imp = M.gpImpactoPrepara(D.cfg, riP), anin = new Set(), g = G();
  D.alertas['b.p1|rechazo'] = { estado: 'registrada', quien: 'Erick', cuando: 0 };
  const lista = M.gpPortafolio([{ id: 'b.p1', nombre: NOMBRE, g }], {}, D, HOY, anin, { riP, imp }), A = M.gpAlertas(lista, D, HOY);
  const de = (L, r) => L.find(a => a.regla === r) || {}, nums = (a) => M.gpAlIncs(a).slice().sort().join();
  ok(A.map(a => a.regla).sort().join() === 'incAlto,incAnt,rechazo' && /\(10 de 30\)/.test(de(A, 'rechazo').texto) && de(A, 'rechazo').estado === 'registrada',
     'todo el proyecto: «Calidad de los entregables» (10 de 30 rechazados, ya registrada), «sin levantar» y «alto impacto»');
  ok(!nums(de(A, 'rechazo')) && nums(de(A, 'incAnt')) === '101,102,103,104,105,106,201,301' && nums(de(A, 'incAlto')) === '201',
     '   las de incidencias, con sus incidencias: las de más de 30 días, la de alto impacto (v1.462: la de calidad lleva a sus archivos: pruebas-v462.js)');
  const Cx = { firma: 'x', D, hoy: HOY, anin, riP, imp, A: A.concat([{ key: 'b.p1|nec:r9', pid: 'b.p1', nombre: NOMBRE, regla: 'nec:r9', nivel: 'r', titulo: 'Plazo contractual de ANIN vencido (ECC)', texto: 'Venció.', estado: 'nueva' }]) };
  const pr = { id: 'b.p1', nombre: NOMBRE, g };
  const cE = M.gpCarpNiveles(g.DF.filas, { nivel1: new Set(['Estructuras']) }), AE = M.gpAlertasCarpetas(Cx, pr, cE, {});
  const cA = M.gpCarpNiveles(g.DF.filas, { nivel1: new Set(['Arquitectura']) }), AA = M.gpAlertasCarpetas(Cx, pr, cA, {});
  ok(AE.map(a => a.regla).sort().join() === 'incAlto,nec:r9,rechazo' && /80 % .*\(8 de 10\)/.test(de(AE, 'rechazo').texto) && /Carpetas: Estructuras\.$/.test(de(AE, 'rechazo').texto) &&
     nums(de(AE, 'incAlto')) === '201' && de(AE, 'rechazo').key === 'b.p1|rechazo@c' + cE.clave && de(AE, 'rechazo').estado === 'nueva' && de(AE, 'nec:r9').todo && !de(AE, 'rechazo').todo,
     'con «Estructuras»: rechazo 80 % (8 de 10) y su propia clave; alto impacto con su incidencia (201) (lo registrado en todo el proyecto no la toca); sin «sin levantar» (2 abiertas); el plazo contractual, de todo el proyecto');
  ok(AA.map(a => a.regla).sort().join() === 'incAnt,nec:r9' && nums(de(AA, 'incAnt')) === '101,102,103,104,105,106' && /6 incidencias .* \(86 % de las 7/.test(de(AA, 'incAnt').texto),
     'con «Arquitectura»: sin alerta de calidad (2 de 20) y «sin levantar» con sus 6 incidencias de más de 30 días (86 % de 7)');
}

(async () => {
  console.log('--- 2. En un navegador ---');
  const datos = fs.mkdtempSync(path.join(os.tmpdir(), 'v460-')), puerto = 48700 + Math.floor(Math.random() * 300);
  fs.mkdirSync(path.join(datos, 'portal-forma'), { recursive: true }); fs.mkdirSync(path.join(datos, 'gestion'), { recursive: true });
  fs.writeFileSync(path.join(datos, 'portal-proyectos.json'), JSON.stringify({ proyectos: [{ id: 'b.p1', nombre: NOMBRE, hub: 'b.h', nube: 'ANIN' }] }));
  fs.writeFileSync(path.join(datos, 'portal-forma', 'b.p1.json'), JSON.stringify(Object.assign(G(), { quien: 'Erick', hub: 'b.h', archivos: FILAS.length, incidencias: INCID.length, completitud: { completo: true } })));
  fs.writeFileSync(path.join(datos, 'gestion', 'gestion-portafolio.json'), JSON.stringify({}));
  const BASE = 'http://127.0.0.1:' + puerto;
  const env = Object.assign({}, process.env, { PORT: String(puerto), DATOS_DIR: datos, HORA_CIERRE: '24', HORA_APERTURA: '0', ADMIN_USER: 'admin', ADMIN_PASS: 'clave-de-prueba', APS_API_BASE: 'http://127.0.0.1:1', PRUEBA_SESION: '1',
    SESSION_SECRET: 'secreto-de-sesion-de-prueba-v460' });
  delete env.GH_TOKEN; delete env.GH_REPO; delete env.VISOR_ACCESO;
  const srv = fs.readFileSync('server.js', 'utf8'), envoltorio = path.join(process.cwd(), '_srv-prueba-v460.js');
  fs.writeFileSync(envoltorio, srv.replace("const API_BASE = 'https://developer.api.autodesk.com';", "const API_BASE = process.env.APS_API_BASE || 'https://developer.api.autodesk.com';"));
  const pr = cp.spawn(process.execPath, [envoltorio], { env, cwd: process.cwd() }); let log = ''; pr.stdout.on('data', t => { log += t; }); pr.stderr.on('data', t => { log += t; });
  const pide = (r) => new Promise((resv) => { const q = http.request({ host: '127.0.0.1', port: puerto, path: r, timeout: 4000 }, (x) => { x.resume(); x.on('end', () => resv(x.statusCode)); }); q.on('error', () => resv(0)); q.on('timeout', () => { q.destroy(); resv(0); }); q.end(); });
  let listo = false; for (let i = 0; i < 80 && !listo; i++) { await new Promise(r => setTimeout(r, 500)); listo = (await pide('/acceso')) === 200; }
  ok(listo, 'el servidor arranca');
  fs.writeFileSync(path.join(datos, 'conf.json'), JSON.stringify({ B: BASE, SAL: SALIDA }));
  fs.writeFileSync(path.join(datos, 'v.py'), String.raw`from playwright.sync_api import sync_playwright
import json,sys
C=json.load(open(sys.argv[1])); B=C["B"]; SAL=C["SAL"]
R={"err":[]}
def esp(pg, js, t=20000): pg.wait_for_function(js, timeout=t)
CARTAS="(raiz)=>[...document.querySelectorAll(raiz+' .gpAl')].map(c=>({t:(()=>{const q=c.querySelector('.t').cloneNode(true); q.querySelectorAll('.gpAlCarp,.gpAlTodo').forEach(z=>z.remove()); return q.innerText.replace(/\\s+/g,' ').trim()})(), x:c.children[1].innerText, tag:(c.querySelector('.gpAlCarp,.gpAlTodo')||{}).className||'', inc:(c.querySelector('[data-gpa^=\"alInc|\"]')||{getAttribute:()=>''}).getAttribute('data-gpa'), ev:!!c.querySelector('[data-gpev]')}))"
FI="(()=>{const f=[...document.querySelectorAll('#pDetLista tr[data-inc-n]')].map(r=>r.getAttribute('data-inc-n')).sort().join(); const ch=[...document.querySelectorAll('.chip')].map(c=>c.innerText).find(t=>/^Filtrando:/.test(t))||''; const t=document.getElementById('pDetLista'); const cj=t?t.closest('.caja'):null; return {pest:PO.pestana, filas:f, chip:ch, tit:cj?cj.querySelector('h2').innerText:'', top:cj?Math.round(cj.getBoundingClientRect().top):null, hdr:Math.round(document.querySelector('body > header').getBoundingClientRect().bottom), alto:innerHeight, dock:!!GP.dock, gpVis:(()=>{const w=document.getElementById('gpVentana'); return !!w && getComputedStyle(w).display!=='none'})()}})()"
with sync_playwright() as p:
  b=p.chromium.launch()
  ctx=b.new_context(viewport={"width":1600,"height":1000}, device_scale_factor=2)
  ctx.request.post(B+"/api/acceso/admin", data={"usuario":"admin","clave":"clave-de-prueba"})
  ctx.request.post(B+"/api/__prueba/sesion-autodesk", data={"token":"tk-a","nombre":"Erick","portal":True})
  pg=ctx.new_page(); pg.on("pageerror", lambda x: R["err"].append(str(x)[:300]))
  pg.goto(B+"/portal.html")
  esp(pg, "typeof gpAbre==='function' && PO.rolLeido===true && PO.portCarga && PO.portCarga.hechos===1", 60000)
  # la ventana de la gestion: su pestaña de alertas lleva el numero; sin proyecto elegido, el aviso de las carpetas
  pg.click("#pGestion"); pg.wait_for_selector("#gpPests [data-gpt='alertas']", timeout=30000); esp(pg, "!!GP.doc", 20000)
  pg.click("#gpPests [data-gpt='alertas']"); pg.wait_for_timeout(500)
  R["flot"]=pg.evaluate("({n:(document.querySelector(\"#gpPests [data-gpt='alertas'] .n\")||{}).innerText||'', hint:[...document.querySelectorAll('#gpCuerpo .gpBar .gpAlSinProy')].map(h=>h.innerText).join('|'), cuenta:(document.querySelector('#gpCuerpo .gpBar .hint')||{}).innerText||'', cm:document.querySelectorAll('#gpCuerpo .gpCM').length})")
  pg.evaluate("gpCierra()"); pg.wait_for_timeout(300)
  # el proyecto → «Aconex»
  pg.click(".pCard[data-pk='b.p1']"); pg.wait_for_timeout(1200); pg.click("#pPortVer")
  esp(pg, "PO.sel==='b.p1' && PO_FORMA.pid==='b.p1' && PO_FORMA.estado==='listo' && !!document.querySelector('#pTabCont .pExp')", 60000); pg.wait_for_timeout(600)
  pg.click("#pTabCont .pests [data-pest='ax']"); pg.wait_for_selector("#pAconexCasa #gpVentana.gpDock #gpPests button", timeout=30000); pg.wait_for_timeout(800)
  R["dk"]=pg.evaluate("({t:[...document.querySelectorAll('#pAconexCasa #gpPests button')].map(b=>b.innerText.trim()), n:document.querySelectorAll('#pAconexCasa #gpPests .n').length})")
  pg.click("#pAconexCasa #gpPests [data-gpt='alertas']"); pg.wait_for_timeout(600)
  R["dk2"]=pg.evaluate("document.querySelectorAll('#pAconexCasa #gpPests .n').length")
  R["a0"]=pg.evaluate("("+CARTAS+")('#pAconexCasa')")
  R["b0"]=pg.evaluate("[...document.querySelectorAll('#pAconexCasa .gpCM > summary')].map(s=>s.innerText.trim())")
  # «Estructuras»: la lista se abre, se marca y las alertas se recalculan (la misma eleccion del reporte)
  pg.click("#pAconexCasa details.gpCM[data-niv='nivel1'] > summary"); pg.wait_for_timeout(300)
  pg.click("#pAconexCasa input[data-gpf='alCarp'][data-niv='nivel1'][value='Estructuras']"); pg.wait_for_timeout(900)
  R["a1"]=pg.evaluate("("+CARTAS+")('#pAconexCasa')")
  R["b1"]=pg.evaluate("({s:[...document.querySelectorAll('#pAconexCasa .gpCM > summary')].map(s=>s.innerText.trim()), abierta:!!document.querySelector(\"#pAconexCasa details.gpCM[data-niv='nivel1'][open]\"), comun:(PO.carpMulti.nivel1?[...PO.carpMulti.nivel1].join():'')+'|'+(window.__poCarpetasEtiqueta||''), nota:(document.querySelector('#pAconexCasa .gpAlCarpNota')||{}).innerText||''})")
  try:
    pg.locator("#pAconexCasa #gpCuerpo").screenshot(path=SAL+"/v1.460-alertas-carpetas.png")
  except Exception as ex:
    R["cap"]=str(ex)
  # «Ver la evidencia» de «Calidad de los entregables» → «Detalle de incidencias» con sus incidencias
  pg.click("#pAconexCasa .gpAl [data-gpa^='alInc|b.p1|incAlto@c']")   # (v1.462: la de calidad lleva a sus archivos)
  esp(pg, "PO.pestana==='fi' && !!document.querySelector('#pDetLista tr[data-inc-n]')", 30000); pg.wait_for_timeout(2500)
  R["f1"]=pg.evaluate(FI)
  R["rep"]=pg.evaluate("[...document.querySelectorAll('#pCarpMulti details.pCM > summary')].map(s=>s.innerText.trim()).join('|')")
  try:
    pg.screenshot(path=SAL+"/v1.460-evidencia.png")
  except Exception as ex:
    R["cap"]=str(ex)
  # de vuelta a «Aconex»: la eleccion sigue; «Limpiar» la quita (tambien en el reporte) y vuelven las de todo el proyecto
  pg.click("#pTabCont .pests [data-pest='ax']"); pg.wait_for_selector("#pAconexCasa #gpVentana.gpDock #gpPests button", timeout=30000); pg.wait_for_timeout(600)
  if not pg.query_selector("#pAconexCasa #gpPests [data-gpt='alertas'].on"):
    pg.click("#pAconexCasa #gpPests [data-gpt='alertas']"); pg.wait_for_timeout(600)
  R["b2"]=pg.evaluate("[...document.querySelectorAll('#pAconexCasa .gpCM > summary')].map(s=>s.innerText.trim())")
  pg.click("#pAconexCasa [data-gpa='alCarpLimpia']"); pg.wait_for_timeout(900)
  R["a3"]=pg.evaluate("("+CARTAS+")('#pAconexCasa')")
  R["b3"]=pg.evaluate("({s:[...document.querySelectorAll('#pAconexCasa .gpCM > summary')].map(s=>s.innerText.trim()), comun:Object.keys(PO.carpMulti).filter(k=>PO.carpMulti[k].size).length+'|'+(window.__poCarpetas===null)})")
  pg.set_viewport_size({"width":1600,"height":600})
  pg.click("#pAconexCasa .gpAl [data-gpa='alInc|b.p1|incAnt']")
  esp(pg, "PO.pestana==='fi' && !!document.querySelector('#pDetLista tr[data-inc-n]')", 30000); pg.wait_for_timeout(2500)
  R["f2"]=pg.evaluate(FI)
  pg.set_viewport_size({"width":1600,"height":1000})
  # desde la ventana de la gestion, en la pantalla de todos los proyectos: elegido el proyecto, sus carpetas (las propias: el proyecto no
  # esta abierto); la evidencia cierra la ventana, abre el proyecto y su tabla
  pg.click("#pPortVolver"); esp(pg, "!PO.sel", 20000); pg.wait_for_timeout(1500)
  pg.click("#pGestion"); pg.wait_for_selector("#gpVentana:not(.gpDock) #gpPests [data-gpt='alertas']", timeout=30000)
  pg.click("#gpPests [data-gpt='alertas']"); pg.wait_for_timeout(400)
  pg.select_option("#gpCuerpo [data-gpf='alPid']", "b.p1"); pg.wait_for_timeout(600)
  R["f3cm"]=pg.evaluate("document.querySelectorAll('#gpCuerpo .gpCM').length")
  pg.click("#gpCuerpo details.gpCM[data-niv='nivel1'] > summary"); pg.wait_for_timeout(300)
  pg.click("#gpCuerpo input[data-gpf='alCarp'][data-niv='nivel1'][value='Arquitectura']"); pg.wait_for_timeout(900)
  R["f3a"]=pg.evaluate("("+CARTAS+")('#gpCuerpo')")
  R["f3p"]=pg.evaluate("Object.keys(PO.carpMulti||{}).filter(k=>PO.carpMulti[k].size).length+'|'+Object.keys(GP.alert.carp['b.p1']||{}).join()")
  pg.click("#gpCuerpo .gpAl [data-gpa^='alInc|b.p1|incAnt@c']")
  esp(pg, "PO.sel==='b.p1' && PO.pestana==='fi' && !!document.querySelector('#pDetLista tr[data-inc-n]')", 60000); pg.wait_for_timeout(1500)
  R["f3"]=pg.evaluate(FI)
  b.close()
print(json.dumps(R))
`);
  const salida = await new Promise((resv) => { const pp = cp.spawn('python3', [path.join(datos, 'v.py'), path.join(datos, 'conf.json')]); let so = '', se = ''; pp.stdout.on('data', t => { so += t; }); pp.stderr.on('data', t => { se += t; }); pp.on('close', () => resv({ so, se })); });
  let B = null; try { B = JSON.parse(salida.so.trim().split('\n').pop()); } catch (x) { B = null; }
  pr.kill(); try { fs.unlinkSync(envoltorio); } catch (x) {}
  if (B && process.env.V460_DEPURA) fs.writeFileSync(process.env.V460_DEPURA, JSON.stringify(B, null, 1));
  if (!B) { ok(false, 'el portal se abrio en el navegador'); console.log(salida.se.slice(-3000), log.slice(-1500)); }
  else {
    const tit = (L) => L.map(a => a.t.replace(/^.*? — /, '')).sort().join('|'), de = (L, re) => L.find(a => re.test(a.t)) || {};
    ok(!B.err.length, 'sin errores de JavaScript' + (B.err.length ? ': ' + B.err.join(' | ') : ''));
    ok(/^\d+$/.test(B.flot.n) && B.dk.n === 0 && B.dk2 === 0 && B.dk.t.join('|') === 'Dashboard Aconex|Alertas propuestas',
       'dentro del proyecto, «Dashboard Aconex» y «Alertas propuestas» sin números (la ventana de la gestión sigue con el suyo: ' + B.flot.n + ')');
    ok(B.flot.cm === 0 && /Elige un proyecto para ver sus alertas por carpetas/.test(B.flot.hint) && /por revisar · \d+ registradas · \d+ descartadas/.test(B.flot.cuenta), '   en la ventana, con «Todos los proyectos», el aviso: «Elige un proyecto para ver sus alertas por carpetas»');
    ok(B.b0.join('|') === 'Carpetas (nivel 1): todas ▾' && tit(B.a0) === 'Calidad de los entregables|Incidencias de alto impacto abiertas|Incidencias del contratista sin levantar' && de(B.a0, /sin levantar/).inc === 'alInc|b.p1|incAnt',
       '«Alertas propuestas»: la barra de carpetas (como la del reporte) y las alertas de todo el proyecto');
    ok(B.b1.s.join('|') === 'Carpetas (nivel 1): 1 elegida ▾|Subcarpetas (nivel 2): todas ▾' && B.b1.abierta && B.b1.comun === 'Estructuras|Estructuras' && /Con las carpetas elegidas \(Estructuras\)/.test(B.b1.nota),
       '   al marcar «Estructuras»: la lista queda abierta, aparece el nivel 2 y es la MISMA elección del reporte');
    ok(tit(B.a1) === 'Calidad de los entregables|Incidencias de alto impacto abiertas' && /80 % .*\(8 de 10\).*Carpetas: Estructuras\./.test(de(B.a1, /Calidad/).x) && /gpAlCarp/.test(de(B.a1, /Calidad/).tag),
       '   las alertas se recalculan con esas carpetas: calidad 80 % (8 de 10), sin «sin levantar»; marcadas «carpetas elegidas»');
    ok(B.f1.pest === 'fi' && B.f1.filas === '201' && /incidencias de la alerta «Incidencias de alto impacto abiertas» = 1 \(n\.º 201\)/.test(B.f1.chip) && /^DETALLE DE LAS INCIDENCIAS \(1\)/i.test(B.f1.tit) && !B.f1.dock && B.f1.top != null && B.f1.top >= B.f1.hdr && B.f1.top < B.f1.alto - 300,
       '«Ver la evidencia» → Flujos Autodesk Forma → «Detalle de incidencias», con la incidencia de la alerta y la tabla a la vista (' + B.f1.chip.slice(0, 90) + ')');
    ok(/1 elegida/.test(B.rep), '   el reporte tiene la misma elección de carpetas (' + B.rep + ')');
    ok(B.b2.join('|').startsWith('Carpetas (nivel 1): 1 elegida') && tit(B.a3) === 'Calidad de los entregables|Incidencias de alto impacto abiertas|Incidencias del contratista sin levantar' &&
       B.b3.s.join('|') === 'Carpetas (nivel 1): todas ▾' && B.b3.comun === '0|true', 'de vuelta a «Aconex» la elección sigue; «Limpiar» la quita (también del reporte) y vuelven las de todo el proyecto');
    ok(B.f2.filas === '101,102,103,104,105,106,201,301' && /= 8 \(n\.º/.test(B.f2.chip) && B.f2.top != null && Math.abs(B.f2.top - B.f2.hdr - 8) <= 3,
       '   «sin levantar» → sus 8 incidencias de más de 30 días; la tabla arriba, justo debajo de la cabecera del portal (en una pantalla baja)');
    ok(B.f3cm >= 1 && tit(B.f3a) === 'Incidencias del contratista sin levantar' && B.f3p === '0|nivel1' && B.f3.filas === '101,102,103,104,105,106' && !B.f3.gpVis && B.f3.pest === 'fi',
       'desde la ventana de la gestión (en la pantalla de todos los proyectos): elegido el proyecto y «Arquitectura», sus alertas; la evidencia cierra la ventana, abre el proyecto y la tabla con sus 6 incidencias');
    ok(!B.cap && ['alertas-carpetas', 'evidencia'].every(n => fs.existsSync(path.join(SALIDA, 'v1.460-' + n + '.png'))), 'capturas: v1.460-alertas-carpetas.png y v1.460-evidencia.png');
  }
  fs.rmSync(datos, { recursive: true, force: true });
  if (fallos) { console.log('\n== ' + fallos + ' FALLOS =='); process.exit(1); }
  console.log('\n== v1.460 EN ORDEN ==');
})().catch(x => { console.log('FALLO (excepcion): ' + (x && x.stack || x)); process.exit(1); });
