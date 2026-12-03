/*
 * BATERIA v1.444 — LA PORTADA DEL PORTAFOLIO, SOLO LO PEDIDO Y DINAMICA ENTRE SI.
 *
 * Erick (5/11/2026): "en la portada del portafolio vamos a limpiar un poco con los graficos principales, recuerda mantener la parte
 * de seleccion de carpetas, dejaremos los graficos de la imagen 2 [acumulado de incidencias], graficas de la imagen 3 [Estado de
 * revision y Estado de revision de los flujos], tabla imagen 4 [Archivos], graficos de la imagen 5 (no considerar los tachados)
 * [Estado de flujos de trabajo, Vencimientos de revisiones, Estado de incidencias, Vencimientos de incidencias, Criticidad,
 * Plantilla de incidencia (subtipo), Tipo (especialidad)], tablas de la imagen 6 [Detalle y Descripcion de las incidencias]...
 * solo lo senalado... todos los graficos deben ser dinamicos entre si". Se prueba, con el servidor real y el portal en un navegador
 * (dos proyectos cuyos numeros de flujo se repiten, como en la realidad):
 *   - la portada: la barra con las carpetas; el acumulado, las dos donas y la tabla de archivos (en ese orden); los 7 graficos y las
 *     dos tablas; sin chips, RIBA, disciplina, impacto, plantillas de flujos, evoluciones, curva por semana, personas ni relacion;
 *   - lo dinamico, con las cifras calculadas aparte: Criticidad -> acumulado, archivos, donas y flujos; + Estado (el acumulado no
 *     lo sigue, como siempre); la dona de flujos del reporte filtra todo (por proyecto y numero de flujo); "ver en grande" tambien
 *     filtra (las dos donas); carpeta + estado (el acumulado cuenta la carpeta entera); la tarjeta suelta todo;
 *   - el proyecto conserva su tablero completo; un miembro ve la misma portada; sin errores de JavaScript.
 */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process'), http = require('http');
let fallos = 0;
const ok = (c, m) => { if (c) console.log('  OK  ' + m); else { console.log('FALLO ' + m); fallos++; } };
const srv = fs.readFileSync('server.js', 'utf8'), po = fs.readFileSync('public/js/portal.js', 'utf8'), rf = fs.readFileSync('reporte-forma.js', 'utf8'), html = fs.readFileSync('public/portal.html', 'utf8');
const SALIDA = fs.existsSync('/mnt/user-data/outputs') ? '/mnt/user-data/outputs' : os.tmpdir();

console.log('--- 0. Donde esta cada cosa ---');
ok(rf.includes('d = window.__poDocPred;') && rf.includes('if (typeof d === "function" && !__sinDocPred) r = r.filter(d);') && rf.includes('ip = window.__poIncPred') && rf.includes('rp = window.__poRevPred') && rf.includes('window.__repIncFila = function (x)') &&
   rf.includes('var conP = (DF.proys || []).length > 1, kF = function (p, v)'),
   'el reporte: lo elegido en el portal acota documentos, flujos de revision e incidencias del acumulado; una incidencia con el mismo conversor; flujos por proyecto y numero');
ok(po.includes('function poCruce(det, incTodas, flTodos, fi, ff, Fi, Ff, LZ) {') && po.includes('function poCruceSuelta() {') && po.includes('function poPortClicFlujos(e) {') && po.includes('function poRepZoomClic(e) {') &&
   po.includes("['acum', true, 'Gráfico acumulado de incidencias', 'Sin incidencias con lo elegido.']") && po.includes("const port = !!det.portafolio || PO.pestana === 'pb';") && po.includes("document.addEventListener('click', poPortClicFlujos, true);") && po.includes('function poIncDeFila(r) {'),
   'el portal: el cruce, las ranuras de la portada, la dona de flujos y "ver en grande" que filtran');
ok(/<script src="js\/portal\.js\?v=547"><\/script>/.test(html), 'token de cache 510');

(async () => {
  console.log('--- 1. El servidor real y la portada en un navegador ---');
  const datos = fs.mkdtempSync(path.join(os.tmpdir(), 'v444-')), puerto = 43100 + Math.floor(Math.random() * 90);
  fs.mkdirSync(path.join(datos, 'portal-forma'), { recursive: true }); fs.mkdirSync(path.join(datos, 'informes'), { recursive: true });
  const proys = [{ id: 'b.p1', nombre: '100017-E.S. SECHURA', hub: 'b.h', hubNombre: 'GHEMET' }, { id: 'b.p2', nombre: '100021-IREN SUR', hub: 'b.h2', hubNombre: 'ANIN' }];
  fs.writeFileSync(path.join(datos, 'portal-proyectos.json'), JSON.stringify({ proyectos: proys.map(p => ({ id: p.id, nombre: p.nombre, hub: p.hub, nube: p.hubNombre })), fecha: '2026-11-05' }));
  const E1 = (n) => ['Abierto', 'Cerrado', 'Borrador', 'Cerrado'][n % 4], CR = (n) => ['Crítica', 'Moderada', 'Leve'][n % 3];
  const FE = (pi, n) => ((n % 4 === 1) !== !!pi ? 'Cerrado' : 'Abierto');   // el mismo numero de flujo, con otro estado en el otro proyecto
  const T = { docs: [], inc: [], fl: [] };   // lo mismo que se guarda, con su proyecto, para calcular lo esperado aparte
  for (let pi = 0; pi < 2; pi++) {
    const filas = [], incid = [], flujos = [], revs = [], N = pi ? 60 : 40;
    for (let n = 0; n < N; n++) {
      const num = n + pi * 100, nom = 'DOC-' + num + '.pdf', ruta = (n % 3 ? '01 ESTUDIO' : '02 PLANOS') + '/SUB' + (n % 4);
      const f = { nombre: nom, ruta, nivel1: ruta.split('/')[0], nivel2: ruta.split('/')[1], nivel3: '', desc: '', estado: ['Aprobado', 'Rechazado', 'En revision', ''][n % 4], flujo: n % 2 ? 'Flujo ' + n : '', flujoId: n % 2 ? '#' + n : '',
        fPrim: '2026-0' + (1 + n % 8) + '-1' + (n % 9) + 'T10:00:00Z', fUlt: '2026-09-0' + (1 + n % 8) + 'T10:00:00Z', quien: n % 3 ? 'Ana' : 'Beto', quienUlt: 'Ana', version: 1, nVer: 1, peso: 1000, k: 'K' + pi + '_' + n, p: 0 };
      filas.push(f); T.docs.push(Object.assign({ pi }, f));
      const cerrada = E1(n) === 'Cerrado';
      const i1 = { p: 0, e: E1(n), v: n % 5 ? 'En plazo' : 'Vencida', c: 'Plantilla ' + (n % 2 ? 'A' : 'B'), t: pi ? 'Revisores - UKDT' : 'Revisores - ANIN', o: n % 3 ? 'Ana' : 'Beto', a: 'GHEMET', f: '2026-0' + (1 + n % 8) + '-1' + (n % 9), n: num, ti: 'Inc ' + num, d: 'desc ' + (n % 5), cr: CR(n), im: '', ri: '', di: '', fv: '', fc: cerrada ? '2026-09-01' : '', fu: '2026-09-02', du: '', doc: nom };
      incid.push(i1); T.inc.push(Object.assign({ pi }, i1));
      if (n % 5 === 0) { const i2 = Object.assign({}, i1, { e: 'Cerrado', cr: 'Leve', n: num + 1000, ti: 'Inc ' + (num + 1000), f: '2026-02-1' + (n % 9), fc: '2026-09-05', d: 'otra ' + (n % 3) }); incid.push(i2); T.inc.push(Object.assign({ pi }, i2)); }
      if (n % 2) {
        const fl = { p: 0, e: FE(pi, n), w: 'WF_BIM', f: '2026-05-01', v: n % 3 ? 'En plazo' : 'Vencida', n: 'Flujo ' + n, s: n };
        flujos.push(fl); T.fl.push(Object.assign({ pi }, fl));
        revs.push({ p: 0, s: n, e: FE(pi, n), n: 'Flujo ' + n, creado: '2026-05-01', fin: '', quien: '', arch: 1, ap: 0, re: 0, ronda: 1 });
      }
    }
    fs.writeFileSync(path.join(datos, 'portal-forma', proys[pi].id + '.json'), JSON.stringify({ DF: { filas, proys: [proys[pi]], revs, conEstado: true }, incid, flujos, hoy: '2026-11-04', fecha: '2026-11-0' + (3 + pi) + 'T15:00:00Z', quien: 'Erick', hub: proys[pi].hub,
      archivos: filas.length, incidencias: incid.length, chinchetas: true, estadosForma: true, completitud: { completo: true } }));
  }
  // ---- lo esperado, calculado aparte (cada incidencia a su archivo por el nombre; cada archivo a su flujo por proyecto y numero) ----
  const porNombre = new Map(T.docs.map(d => [d.nombre, d])), loc = (x) => porNombre.get(x.doc) || null;
  const kD = (d) => d && d.flujoId ? d.pi + '|' + d.flujoId.replace('#', '') : '', kF = (f) => f.pi + '|' + f.s;
  const docsDe = (incs) => new Set(incs.map(loc).filter(Boolean));
  const flujosDeDocs = (docs) => { const ks = new Set([...docs].map(kD).filter(Boolean)); return T.fl.filter(f => ks.has(kF(f))); };
  const X = {};
  X.inc = T.inc.length; X.fl = T.fl.length; X.docs = T.docs.length;
  { const incC = T.inc.filter(x => x.cr === 'Crítica'), dC = docsDe(incC), fC = flujosDeDocs(dC);
    X.crit = { inc: incC.length, docs: dC.size, fl: fC.length, flAb: fC.filter(f => f.e === 'Abierto').length };
    const incCA = incC.filter(x => x.e === 'Abierto'), dCA = docsDe(incCA);
    X.critAb = { inc: incCA.length, docs: dCA.size, acum: incC.length, fl: flujosDeDocs(dCA).length }; }
  { const flA = T.fl.filter(f => f.e === 'Abierto'), ks = new Set(flA.map(kF)), dF = T.docs.filter(d => ks.has(kD(d))), dFs = new Set(dF), incF = T.inc.filter(x => dFs.has(loc(x)));
    const sinP = new Set(flA.map(f => String(f.s))), dSinP = T.docs.filter(d => d.flujoId && sinP.has(d.flujoId.replace('#', '')));
    X.flAb = { fl: flA.length, docs: dF.length, inc: incF.length, docsSinP: dSinP.length }; }
  X.conFlujo = T.docs.filter(d => d.flujoId).length;
  { const dR = T.docs.filter(d => d.estado === 'Rechazado'), s = new Set(dR); X.rech = { docs: dR.length, inc: T.inc.filter(x => s.has(loc(x))).length }; }
  { const dE = new Set(T.docs.filter(d => d.nivel1 === '01 ESTUDIO')), incE = T.inc.filter(x => dE.has(loc(x))), abE = docsDe(incE.filter(x => x.e === 'Abierto'));
    X.carp = { incCarpeta: incE.length, docsAb: abE.size, docs: dE.size }; }
  ok(X.flAb.docs !== X.flAb.docsSinP, '(los datos de prueba repiten los numeros de flujo entre proyectos: por proyecto y numero, ' + X.flAb.docs + ' archivos; solo por numero serian ' + X.flAb.docsSinP + ')');

  const env = Object.assign({}, process.env, { PORT: String(puerto), DATOS_DIR: datos, HORA_CIERRE: '24', HORA_APERTURA: '0', ADMIN_USER: 'admin', ADMIN_PASS: 'clave-de-prueba', APS_API_BASE: 'http://127.0.0.1:1', PRUEBA_SESION: '1' });
  delete env.GH_TOKEN; delete env.GH_REPO; delete env.VISOR_ACCESO;
  const envoltorio = path.join(process.cwd(), '_srv-prueba-v444.js');
  fs.writeFileSync(envoltorio, srv.replace("const API_BASE = 'https://developer.api.autodesk.com';", "const API_BASE = process.env.APS_API_BASE || 'https://developer.api.autodesk.com';"));
  const pr = cp.spawn(process.execPath, [envoltorio], { env, cwd: process.cwd() }); let log = ''; pr.stdout.on('data', t => { log += t; }); pr.stderr.on('data', t => { log += t; });
  const pide = (r) => new Promise((resv) => { const q = http.request({ host: '127.0.0.1', port: puerto, path: r, method: 'GET', timeout: 20000 }, (x) => { x.resume(); x.on('end', () => resv({ status: x.statusCode })); });
    q.on('error', () => resv({ status: 0 })); q.on('timeout', () => { q.destroy(); resv({ status: 0 }); }); q.end(); });
  let listo = false; for (let i = 0; i < 80 && !listo; i++) { await new Promise(r => setTimeout(r, 500)); listo = (await pide('/acceso')).status === 200; }
  ok(listo, 'el servidor arranca');
  fs.writeFileSync(path.join(datos, 'conf.json'), JSON.stringify({ B: 'http://127.0.0.1:' + puerto, SAL: SALIDA }));
  fs.writeFileSync(path.join(datos, 'v.py'), String.raw`from playwright.sync_api import sync_playwright
import json,sys
C=json.load(open(sys.argv[1])); B=C["B"]; SAL=C["SAL"]
R={"err":[]}
Q="""(()=>{const t=(e)=>((e||{}).textContent||'').replace(/\s+/g,' ').trim(); const num=(s)=>{const m=String(s||'').match(/\d[\d,.]*/); return m?+m[0].replace(/[,.]/g,''):null;};
 const ranura=(k)=>document.querySelector("#pPortRep > [data-slot='"+k+"']");
 const centro=(k)=>{const s=ranura(k); const tx=s?[...s.querySelectorAll('svg text')].map(x=>x.textContent):[]; return tx.length?num(tx.find(v=>/^\d[\d,.]*$/.test(v.trim()))):null;};
 const ley=(k)=>{const s=ranura(k); return s?[...s.querySelectorAll('div.wfk, div.dfest')].map(d=>t(d)):[];};
 const diag=t(document.querySelector('#dfRechZona .hint[style*="margin:0 0 6px"]'));
 return {kpis:[...document.querySelectorAll('#pTabCont .kpi')].map(k=>k.innerText.replace(/\s+/g,' ').trim()), filtros:JSON.stringify(PO.filtros||{}),
  ranuras:[...document.querySelectorAll('#pPortRep > *')].map(s=>(s.getAttribute('data-slot')||s.className)+':'+t(s.querySelector('.hint')).slice(0,46)),
  zoom:['acum','estado','flujos'].map(k=>!!(ranura(k)&&ranura(k).querySelector('button.pRepZoom'))),
  cajas:[...document.querySelectorAll('#pTabGraf .caja h2')].map(h=>t(h).replace('⤢','').trim().replace(/ \(\d[^)]*\)$/,'')),
  arch:t(document.getElementById('dfBiN')), archFilas:document.querySelectorAll('#pPortRep #dfBiTabla tbody tr').length, busca:!!document.querySelector("#pPortRep [data-slot='archivos'] .pBusca input"),
  estado:centro('estado'), flujos:centro('flujos'), leyFl:ley('flujos'), leyEst:ley('estado'),
  totalProy:num((diag.match(/Incidencias de estos proyectos: (\d+)/)||[])[1]), enCarpeta:num((diag.match(/en esta carpeta: (\d+)/)||[])[1]),
  pers:!!document.querySelector('#pTabGraf .pPersonas'), ri:!!document.getElementById('riFi'), chips:!!document.querySelector('#pPortRep .pPortChips, #pPortRep button[data-incf]'),
  barra:['dfBiHub','dfBiProy','dfBiUser','dfBiRuta','dfBiQ','dfBiDesde','dfBiEstado','dfBiLimpiar','pCarpMulti'].map(id=>{const e=document.getElementById(id); return !!e && getComputedStyle(e).display!=='none'}),
  pred:[typeof window.__poDocPred, typeof window.__poRevPred, typeof window.__poIncPred].join(','), acumSvg:((ranura('acum')||{}).innerHTML||'').length}})()"""
LISTO="typeof PO_FORMA!=='undefined' && PO_FORMA.pid==='__portafolio' && PO_FORMA.estado==='listo' && PO.portCarga && PO.portCarga.hechos===PO.portCarga.total && document.querySelectorAll('#pTabGraf .caja').length>5 && !!document.querySelector(\"#pPortRep > [data-slot='archivos'] #dfBiTabla\")"
def espera(pg, ms=1600):
  pg.wait_for_timeout(ms)
def entra(ctx, nombre):
  pg=ctx.new_page(); pg.on("pageerror", lambda x: R["err"].append(nombre+": "+str(x)[:300]))
  pg.goto(B+"/portal.html"); pg.wait_for_function(LISTO, timeout=90000); espera(pg, 1500)
  return pg
with sync_playwright() as p:
  b=p.chromium.launch()
  ctx=b.new_context(viewport={"width":1600,"height":1100})
  ctx.request.post(B+"/api/acceso/admin", data={"usuario":"admin","clave":"clave-de-prueba"})
  ctx.request.post(B+"/api/__prueba/sesion-autodesk", data={"token":"tk-a","nombre":"Erick","portal":True})
  pg=entra(ctx, "admin")
  R["A"]=pg.evaluate(Q)
  try:
    pg.evaluate("poIzq(true)"); pg.click("#pTema"); espera(pg, 900)
    pg.screenshot(path=SAL+"/v1.444-portada-portafolio.png", full_page=True)
    pg.click("#pTema"); pg.evaluate("poIzq(false)"); espera(pg, 500)
  except Exception as e:
    R["cap"]=str(e)
  # Criticidad (portal) -> todo
  pg.click("[data-caja='px-i:cr'] svg path[data-k='Crítica']"); espera(pg); R["crit"]=pg.evaluate(Q)
  # + Estado: Abierto (el acumulado no sigue el estado)
  pg.click("[data-caja='px-i:estado'] svg path[data-k='Abierto']"); espera(pg); R["critAb"]=pg.evaluate(Q)
  pg.click("#pQuitarFiltros"); espera(pg); R["quita"]=pg.evaluate(Q)
  # la dona de flujos DEL REPORTE: su leyenda "Abierto"
  pg.click("#pPortRep [data-slot='flujos'] div.wfk[data-k='Abierto']"); espera(pg); R["flAb"]=pg.evaluate(Q)
  # "ver en grande" de esa dona (como las del reporte, muestra solo lo elegido): alli, otro clic en "Abierto" lo suelta
  pg.click("#pPortRep [data-slot='flujos'] button.pRepZoom"); espera(pg, 700)
  R["zoomLey"]=pg.evaluate("[...document.querySelectorAll('#pZoomCuerpo div.wfk')].map(d=>d.getAttribute('data-k'))")
  pg.click("#pZoomCuerpo div.wfk[data-k='Abierto']"); espera(pg); R["zoomFl"]=pg.evaluate(Q)
  R["zoomFl"]["zoomVis"]=pg.evaluate("document.getElementById('pZoom').style.display")
  pg.evaluate("poZoomCierra(); const q=document.getElementById('pQuitarFiltros'); if (q) q.click();"); espera(pg)
  # "ver en grande" de la dona de documentos: "Rechazado"
  pg.click("#pPortRep [data-slot='estado'] button.pRepZoom"); espera(pg, 700)
  pg.click("#pZoomCuerpo div.dfest[data-est='Rechazado']"); espera(pg); R["zoomEst"]=pg.evaluate(Q)
  R["zoomEst"]["estadoSel"]=pg.evaluate("document.getElementById('dfBiEstado').value")
  pg.evaluate("poZoomCierra()"); pg.click("#dfBiLimpiar"); espera(pg)
  # carpeta "01 ESTUDIO" + Estado: Abierto
  pg.evaluate("(()=>{const i=document.querySelector(\"input[data-cm='nivel1'][value='01 ESTUDIO']\"); i.checked=true; i.onchange();})()"); espera(pg)
  pg.click("[data-caja='px-i:estado'] svg path[data-k='Abierto']"); espera(pg); R["carp"]=pg.evaluate(Q)
  pg.click("#pQuitarFiltros"); espera(pg); pg.click("#dfBiLimpiar"); espera(pg)
  # con algo elegido, la tarjeta de un proyecto lo suelta todo
  pg.click("[data-caja='px-i:cr'] svg path[data-k='Crítica']"); espera(pg)
  pg.click(".pCard[data-pk='b.p1']"); espera(pg, 2200); R["card"]=pg.evaluate(Q)
  # el proyecto conserva su tablero completo (y el cruce no pasa a su reporte)
  pg.click("#pPortVer"); pg.wait_for_function("PO.sel==='b.p1' && PO_FORMA.pid==='b.p1' && PO_FORMA.estado==='listo' && !!document.querySelector(\"[data-caja='px-d:mes']\")", timeout=60000); espera(pg, 800)
  pg.click("[data-pest='fi']"); pg.wait_for_function("!!document.querySelector(\"[data-caja='px-f:plantilla']\")", timeout=60000); espera(pg, 1200)
  R["proy"]=pg.evaluate("(()=>({cajas:[...document.querySelectorAll('#pTabGraf .caja h2')].map(h=>h.textContent.replace('⤢','').trim().slice(0,40)), pers:!!document.querySelector('#pTabGraf .pPersonas'), pred:[typeof window.__poDocPred, typeof window.__poRevPred, typeof window.__poIncPred].join(','), port:!!document.getElementById('pPortRep')}))()")
  # ---- un miembro ----
  ce=b.new_context(); ce.request.post(B+"/api/acceso/admin", data={"usuario":"admin","clave":"clave-de-prueba"})
  ce.request.post(B+"/api/acceso/invitar", data={"correo":"nora@anin.gob.pe","nombre":"Nora","clave":"Clave12345"})
  cm=b.new_context(viewport={"width":1600,"height":1100})
  cm.request.post(B+"/api/acceso/entrar", data={"codigo":"nora@anin.gob.pe","clave":"Clave12345"})
  cm.request.post(B+"/api/__prueba/sesion-autodesk", data={"token":"tk-m","nombre":"Nora","portal":True})
  pm=entra(cm, "miembro"); R["M"]=pm.evaluate(Q)
  b.close()
print(json.dumps(R))
`);
  const salida = await new Promise((resv) => { const pp = cp.spawn('python3', [path.join(datos, 'v.py'), path.join(datos, 'conf.json')]); let so = '', se = ''; pp.stdout.on('data', t => { so += t; }); pp.stderr.on('data', t => { se += t; }); pp.on('close', () => resv({ so, se })); });
  let B = null; try { B = JSON.parse(salida.so.trim().split('\n').pop()); } catch (e) { B = null; }
  pr.kill(); try { fs.unlinkSync(envoltorio); } catch (e) {}
  if (B && process.env.V444_DEPURA) fs.writeFileSync(process.env.V444_DEPURA, JSON.stringify({ B, X }, null, 1));
  if (!B) { ok(false, 'la portada se abrio en el navegador'); console.log(salida.se.slice(-3000), log.slice(-1500)); }
  else {
    const f = (n) => Number(n).toLocaleString('en-US');
    ok(!B.err.length, 'sin errores de JavaScript' + (B.err.length ? ': ' + B.err.join(' | ') : ''));
    const A = B.A;
    ok(A.barra.every(Boolean), 'la barra de seleccion se mantiene: nube, proyecto, usuario, carpetas por nivel, ruta, buscar, fechas, estado y Limpiar');
    ok(A.ranuras.length === 4 && /^acum:Gr.fico acumulado de incidencias/.test(A.ranuras[0]) && /^estado:Estado de revision \(/.test(A.ranuras[1]) && /^flujos:Estado de revision de los flujos/.test(A.ranuras[2]) && /^archivos:Archivos \(/.test(A.ranuras[3]) && !A.chips,
       'del reporte, solo y en este orden: el acumulado de incidencias, las donas "Estado de revision" y "Estado de revision de los flujos" y la tabla de archivos; sin los chips (' + A.ranuras.join(' / ') + ')');
    ok(A.zoom.every(Boolean) && A.archFilas === X.docs && A.arch === String(X.docs) && A.busca, '   cada grafico con "ver en grande"; la tabla de archivos con todos (' + A.archFilas + ') y su buscador');
    const siete = ['Estado de flujos de trabajo', 'Vencimientos de revisiones', 'Estado de incidencias', 'Vencimientos de incidencias', 'Criticidad de las incidencias', 'Plantilla de incidencia (subtipo)', 'Tipo (especialidad) de incidencia'];
    ok(A.cajas.slice(0, 7).join('|') === siete.join('|') && A.cajas.slice(7).join('|') === 'Detalle de las incidencias|Descripcion de las incidencias' && !A.pers && !A.ri,
       'de los graficos del portal, los 7 pedidos y las dos tablas; sin RIBA, disciplina, impacto, plantillas de flujos, evoluciones, curva por semana, "Creado por"/"Asignado a" ni la relacion (' + A.cajas.join(' / ') + ')');
    ok(A.kpis[0] === f(X.fl) + ' flujos de trabajo (de ' + f(X.fl) + ')' && A.kpis[1] === f(X.inc) + ' incidencias (de ' + f(X.inc) + ')' && A.totalProy === X.inc && A.estado === X.docs && A.flujos === X.fl && A.pred === 'object,object,object',
       '   sin nada elegido: ' + X.fl + ' flujos, ' + X.inc + ' incidencias (tambien en el acumulado), ' + X.docs + ' archivos; el reporte, como siempre');
    const c = B.crit;
    ok(c.kpis[1] === f(X.crit.inc) + ' incidencias (de ' + f(X.inc) + ')' && c.totalProy === X.crit.inc && c.archFilas === X.crit.docs && c.estado === X.crit.docs && c.flujos === X.crit.fl && c.kpis[0] === f(X.crit.fl) + ' flujos de trabajo (de ' + f(X.fl) + ')',
       'clic en Criticidad "Critica": el ACUMULADO (' + c.totalProy + ' incidencias), la tabla de ARCHIVOS y la dona de documentos (' + c.archFilas + ' archivos con una incidencia critica) y la dona de FLUJOS (' + c.flujos + ', los de esos archivos) lo siguen');
    const ca = B.critAb;
    ok(ca.kpis[1] === f(X.critAb.inc) + ' incidencias (de ' + f(X.inc) + ')' && ca.totalProy === X.critAb.acum && ca.archFilas === X.critAb.docs && ca.acumSvg === c.acumSvg,
       '   + Estado "Abierto": ' + X.critAb.inc + ' incidencias y ' + ca.archFilas + ' archivos; el acumulado sigue con las ' + ca.totalProy + ' criticas (el estado no aplica alli: necesita las cerradas para restarlas)');
    ok(X.critAb.fl === 0 && ca.flujos === null && /^flujos:Estado de revision de los flujos/.test(ca.ranuras[2]) && ca.kpis[0] === '0 flujos de trabajo (de ' + f(X.fl) + ')',
       '   y como esos archivos no tienen flujo de revision, la dona de flujos lo DICE ("Sin flujos de revision con lo elegido"), en vez de quedarse con la de antes');
    ok(B.quita.totalProy === X.inc && B.quita.archFilas === X.docs && B.quita.pred === 'object,object,object', '   "Quitar filtros": todo como al principio');
    const fa = B.flAb;
    ok(fa.filtros === '{"f:estado":["Abierto"]}' && fa.kpis[0] === f(X.flAb.fl) + ' flujos de trabajo (de ' + f(X.fl) + ')' && fa.flujos === X.flAb.fl && fa.leyFl.length === 1 && /^Abierto/.test(fa.leyFl[0]) && fa.archFilas === X.flAb.docs && fa.totalProy === X.flAb.inc && fa.kpis[1] === f(X.flAb.inc) + ' incidencias (de ' + f(X.inc) + ')',
       'la dona "Estado de revision de los flujos" DEL REPORTE filtra todo: "Abierto" -> ' + X.flAb.fl + ' flujos, ' + fa.archFilas + ' archivos (por proyecto y numero de flujo; solo por numero serian ' + X.flAb.docsSinP + ') y ' + fa.totalProy + ' incidencias en el acumulado y en el portal');
    ok(B.zoomLey.join() === 'Abierto' && B.zoomFl.filtros === '{}' && B.zoomFl.archFilas === X.docs && B.zoomFl.flujos === X.fl && B.zoomFl.zoomVis === 'flex', '   "ver en grande" de esa dona tambien filtra: alli, otro clic en "Abierto" lo suelta (de nuevo ' + B.zoomFl.archFilas + ' archivos y ' + B.zoomFl.flujos + ' flujos; la ventana sigue abierta)');
    ok(B.zoomEst.estadoSel === 'Rechazado' && B.zoomEst.archFilas === X.rech.docs && B.zoomEst.totalProy === X.inc && B.zoomEst.kpis[1] === f(X.rech.inc) + ' incidencias (de ' + f(X.rech.inc) + ')',
       '   y la de documentos, en grande: "Rechazado" -> ' + X.rech.docs + ' archivos y ' + X.rech.inc + ' incidencias (las de esos archivos)');
    const cp2 = B.carp;
    ok(cp2.enCarpeta === X.carp.incCarpeta && cp2.archFilas === X.carp.docsAb,
       'carpeta "01 ESTUDIO" + Estado "Abierto": ' + cp2.archFilas + ' archivos (los de la carpeta con una incidencia abierta) y el acumulado con las ' + cp2.enCarpeta + ' de la carpeta entera');
    ok(B.card.filtros === '{}' && B.card.pred === 'object,object,object' && B.card.archFilas === 40, 'la tarjeta de un proyecto suelta lo elegido (Sechura: 40 archivos)');
    ok(B.proy.port === false && B.proy.pers && B.proy.cajas.some(t => /^Plantillas de flujos de trabajo/.test(t)) && B.proy.cajas.some(t => /^Evolucion de incidencias por mes/.test(t)) && B.proy.cajas.some(t => /^Curva de avance de incidencias/.test(t)) && B.proy.pred === 'object,object,object',
       'el PROYECTO conserva su tablero completo (plantillas de flujos, evoluciones, curva por semana, "Creado por"/"Asignado a") y nada de la portada acota su reporte');
    ok(B.M.ranuras.join('|') === A.ranuras.join('|') && B.M.cajas.join('|') === A.cajas.join('|') && B.M.kpis.join('|') === A.kpis.join('|'), 'un MIEMBRO ve la misma portada');
    ok(!B.cap && fs.existsSync(path.join(SALIDA, 'v1.444-portada-portafolio.png')), 'captura: v1.444-portada-portafolio.png' + (B.cap ? ' (' + B.cap + ')' : ''));
  }
  fs.rmSync(datos, { recursive: true, force: true });
  if (fallos) { console.log('\n== ' + fallos + ' FALLOS =='); process.exit(1); }
  console.log('\n== v1.444 EN ORDEN ==');
})().catch(e => { console.log('FALLO (excepcion): ' + (e && e.stack || e)); process.exit(1); });
