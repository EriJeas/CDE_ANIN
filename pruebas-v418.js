/*
 * BATERIA v1.418 — LA PANTALLA INICIAL DEL PORTAL: TODOS LOS PROYECTOS EN LOS GRAFICOS DEL TABLERO; TARJETAS POR TIPOLOGIA;
 * "VER GRAFICOS DE PROYECTO"; SELECCION MULTIPLE DE ESTADOS.
 *
 * Erick (26/10/2026): "reestructurar los dashboards iniciales... reemplazarlos por los graficos [del tablero]... la barra de
 * seleccion de carpetas... seleccionar mas de un estado... los proyectos ya no aparezcan al lateral izquierdo sino que segun su
 * tipologia aparezcan en la primera pantalla... esa informacion general se actualice en cuanto seleccione un proyecto... un boton
 * 'Ver graficos de proyecto'". Se prueba:
 *   - el servidor: la union de los analisis guardados (cada proyecto con su indice p; la lista de proyectos con su fecha y cifras),
 *     la ruta /api/portal/__portafolio/forma-guardada (con "igual" si nada cambio) y la lista de proyectos de respaldo si Autodesk no responde;
 *   - lo puro: poFiltra con listas de valores, poSelTiene;
 *   - en el navegador: la pantalla inicial con las tarjetas por tipologia, la barra del reporte (con proyecto y nube), las donas de
 *     estado de revision, el acumulado de incidencias con sus chips y los graficos de flujos e incidencias de TODOS los proyectos;
 *     clic en una tarjeta = solo ese proyecto en todo (KPI, graficos, filtro "proyecto" del reporte); dos estados a la vez en
 *     "Estado de incidencias"; la dona "Estado de revision" del reporte filtra tambien las incidencias; "Limpiar" suelta el
 *     proyecto; "Ver graficos de proyecto" abre el tablero del proyecto y "<- Portafolio" vuelve (sin volver a bajar el reporte);
 *     la lista de la izquierda ya no se ve; un miembro ve lo mismo (sin Actualizar analisis).
 * v1.444: la portada lleva solo lo pedido (acumulado, las dos donas y la tabla de archivos; 7 graficos y las dos tablas): pruebas-v444.js.
 */
const fs = require('fs'), vm = require('vm'), path = require('path'), os = require('os'), cp = require('child_process'), http = require('http');
let fallos = 0;
const ok = (c, m) => { if (c) console.log('  OK  ' + m); else { console.log('FALLO ' + m); fallos++; } };
const srv = fs.readFileSync('server.js', 'utf8'), po = fs.readFileSync('public/js/portal.js', 'utf8'), html = fs.readFileSync('public/portal.html', 'utf8'), idx = fs.readFileSync('public/index.html', 'utf8'), rf = fs.readFileSync('reporte-forma.js', 'utf8');
const { declaracion } = require('./reporte-forma');
const SALIDA = fs.existsSync('/mnt/user-data/outputs') ? '/mnt/user-data/outputs' : os.tmpdir();

console.log('--- 0. Donde esta cada cosa ---');
ok(srv.includes("const PORT_PID = '__portafolio';") && srv.includes('function fgPortafolioArchivos(permitido) {') && srv.includes('function fgPortafolioApi(req, res) {') && srv.includes("if (pid === PORT_PID) return fgPortafolioApi(req, res);   // v1.418: todos los proyectos a la vez; v1.419: la lista y la plantilla") &&
   srv.includes("if (g && Array.isArray(g.proyectos) && g.proyectos.length) return res.json({ proyectos: g.proyectos, programados: (infLeeConf().proyectos || []), deCache: true,") && srv.includes("res.json(Object.assign({}, datos, { puedeGenerar, verTodo, esAdmin:"),
   'el servidor: el analisis unido del portafolio (/api/portal/__portafolio/forma-guardada), la lista de proyectos de respaldo y verTodo');
ok(rf.includes("var pSel = null; if (f.proy || f.hub) { pSel = []; (DF.proys || []).forEach(function (q, i) { if ((!f.proy || q.nombre === f.proy) && (!f.hub || q.hubNombre === f.hub)) pSel.push(i); }); }") && rf.includes("var revsP = (DF.revs || []).filter(enP)"),
   'el reporte: el proyecto o la nube elegidos acotan tambien incidencias, flujos y revisiones');
ok(po.includes("const PO_PORT = { id: '__portafolio', nombre: 'Portafolio DEO - Estudios', hub: '' };") && po.includes('function poTableroPortafolio(host) {') && po.includes('function poPortCards() {') && po.includes('function poPortDistribuye() {') &&
   po.includes("  if (!p) { PO.enPortafolio = true; poAxSuelta(); poTableroPortafolio(host); return; }") && po.includes("if (PO.enPortafolio) { PO.enPortafolio = false; PO.pestana = 'docs'; }") && po.includes("PO.repFirma = PO_FORMA.pid + '|' + e.firma;") && po.includes('<button id="pPortVolver"') && po.includes("const PO_MULTI = new Set(['i:categoría', 'i:estado', 'f:estado',") && po.includes('function poSelTiene(sel, k) {') &&
   html.includes('<div class="caja" id="pListaCaja"') && html.includes('#pListaCaja { display:none; }'),
   'el portal: la pantalla inicial (poTableroPortafolio: tarjetas, reporte unido, cajas del reporte), "<- Portafolio", seleccion multiple; la lista de la izquierda oculta');
ok(/<script src="js\/portal\.js\?v=548"><\/script>/.test(html) && /\?v=548/.test(idx) && !/\?v=484/.test(idx + html), 'token de cache 485');

(async () => {
  console.log('--- 1. Lo puro (el codigo real) ---');
  const C = { String, Object, Array, Number, Date, JSON, Math, RegExp, console, Set, Map };
  vm.createContext(C);
  vm.runInContext(['poFiltra', 'poSelTiene'].map(n => declaracion(po, n)).join('\n'), C);
  const filas = [{ estado: 'Abierto', venc: 'Vencida' }, { estado: 'Cerrado', venc: 'En plazo' }, { estado: 'Borrador', venc: 'En plazo' }, { estado: 'Abierto ', venc: 'En plazo' }];
  ok(C.poFiltra(filas, { estado: ['Abierto', 'Borrador'] }).length === 3 && C.poFiltra(filas, { estado: 'Abierto' }).length === 2 && C.poFiltra(filas, { estado: ['Abierto', 'Borrador'], venc: 'En plazo' }).length === 2 && C.poFiltra(filas, { estado: ['Cerrado'] }, 'estado').length === 4,
     'poFiltra: un filtro puede ser una LISTA (varios estados a la vez); con un texto, como siempre; `salvo` sigue valiendo');
  { const R = { String, Object, Array, Number, console }; vm.createContext(R); vm.runInContext(declaracion(fs.readFileSync('public/js/relacion-incidencias.js', 'utf8'), 'riSinFiltros'), R);
    ok(R.riSinFiltros(filas, { estado: ['Abierto', 'Borrador'] }).length === 3 && R.riSinFiltros(filas, { estado: ['Abierto'] }, ['estado']).length === 4, '   (revision) riSinFiltros (tipo de documento, matriz, agrupacion) tambien entiende las listas: no quedan "Sin datos" con dos estados'); }
  ok(C.poSelTiene(['Abierto', 'Borrador'], 'Borrador') && !C.poSelTiene(['Abierto'], 'Cerrado') && C.poSelTiene('Abierto', 'Abierto') && !C.poSelTiene(null, 'x'), 'poSelTiene: con lista o con un valor');
  // la union de los analisis guardados (v1.419: la hace el NAVEGADOR, poPortUne; el servidor solo lista los archivos)
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'v418u-'));
  const g = (nombre, id, n) => ({ DF: { filas: Array.from({ length: n }, (_, i) => ({ nombre: nombre + '-' + i, p: 0, k: id + i })), proys: [{ id, nombre, hub: 'b.h', hubNombre: 'ANIN' }], revs: [{ p: 0, s: 1 }], conEstado: true }, incid: [{ p: 0, e: 'Abierto' }, { p: 0, e: 'Cerrado' }], flujos: [{ p: 0, e: 'Abierto' }], hoy: '2026-10-2' + n, fecha: '2026-10-2' + n + 'T10:00:00Z', quien: 'Erick', archivos: n, incidencias: 2, completitud: { completo: n !== 3 } });
  fs.writeFileSync(path.join(dir, 'b.p1.json'), JSON.stringify(g('SECHURA', 'b.p1', 2))); fs.writeFileSync(path.join(dir, 'b.p2.json'), JSON.stringify(g('IREN', 'b.p2', 3))); fs.writeFileSync(path.join(dir, 'raro.json'), '{no es json');
  const U = { String, Object, Array, Number, Date, JSON, Math, console, path, fs, FORMA_GUARDADA_DIR: dir, fgMetaDe: () => null };
  vm.createContext(U); vm.runInContext(declaracion(srv, 'fgPortafolioArchivos'), U);
  const arch = U.fgPortafolioArchivos(null);
  ok(arch.length === 3 && arch.map(x => x.pid).join() === 'b.p1,b.p2,raro' && arch.every(x => x.mt > 0 && x.tam > 0), 'fgPortafolioArchivos: los archivos guardados con su fecha y tamano, SIN leerlos (v1.419)');
  ok(U.fgPortafolioArchivos((pid) => pid === 'b.p2').length === 1, '   con un enlace limitado, solo sus proyectos');
  const W = { String, Object, Array, Number, Date, JSON, Math, console, PO: { port: { proyectos: [{ id: 'b.p1', nombre: 'SECHURA', firma: 'a' }, { id: 'b.p2', nombre: 'IREN', firma: 'b' }, { id: 'b.p3', nombre: 'SIN DATOS', firma: 'c' }] }, portDatos: { 'b.p1': { firma: 'a', g: g('SECHURA', 'b.p1', 2) }, 'b.p2': { firma: 'b', g: g('IREN', 'b.p2', 3) } } } };
  vm.createContext(W); vm.runInContext(declaracion(po, 'poPortUne'), W);
  const u = W.poPortUne(), d = u.datos;
  ok(d.DF.proys.length === 2 && d.DF.filas.length === 5 && d.DF.filas.filter(f => f.p === 1).length === 3 && d.incid.filter(x => x.p === 1).length === 2 && d.flujos.length === 2 && d.DF.revs.map(r => r.p).join() === '0,1' && u.fecha === '2026-10-23T10:00:00Z' && d.hoy === '2026-10-23' && u.completo === false,
     'poPortUne (navegador): dos analisis en un DF (cada proyecto con su indice p en filas, revisiones, incidencias y flujos), la fecha del ultimo; el que aun no llego no entra');
  fs.rmSync(dir, { recursive: true, force: true });

  console.log('--- 2. El servidor real y el portal en un navegador ---');
  const datos = fs.mkdtempSync(path.join(os.tmpdir(), 'v418b-')), puerto = 42800 + Math.floor(Math.random() * 90);
  fs.mkdirSync(path.join(datos, 'portal-forma'), { recursive: true }); fs.mkdirSync(path.join(datos, 'informes'), { recursive: true });
  const proys = [{ id: 'b.p1', nombre: '100017-E.S. SECHURA', hub: 'b.h', hubNombre: 'GHEMET' }, { id: 'b.p2', nombre: '100021-IREN SUR', hub: 'b.h2', hubNombre: 'ANIN' }];
  fs.writeFileSync(path.join(datos, 'portal-proyectos.json'), JSON.stringify({ proyectos: proys.map(p => ({ id: p.id, nombre: p.nombre, hub: p.hub, nube: p.hubNombre })).concat([{ id: 'b.p3', nombre: '100022-HOSPITAL LA CALETA', hub: 'b.h2', nube: 'ANIN' }, { id: 'b.p9', nombre: '000000-DESCARGA AL MAR RIO PIURA', hub: 'b.h2', nube: 'ANIN' }]) }));
  const fila = (n, ruta, est, flujoId, k) => ({ nombre: 'DOC-' + n + '.pdf', ruta, nivel1: ruta.split('/')[0], nivel2: ruta.split('/')[1] || '', nivel3: '', desc: '', estado: est, flujo: flujoId ? 'WF_BIM' : '', flujoId: flujoId ? '#' + flujoId : '', fPrim: '2026-0' + (1 + n % 8) + '-1' + (n % 9) + 'T10:00:00Z', fUlt: '2026-09-0' + (1 + n % 8) + 'T10:00:00Z', quien: n % 2 ? 'Ana' : 'Beto', quienUlt: 'Ana', version: 1, peso: 100, p: 0, k, tipUrn: '' });
  for (let pi = 0; pi < 2; pi++) {
    const filas = [], incid = [], flujos = [], revs = [], N = pi ? 60 : 40;
    for (let n = 0; n < N; n++) {
      const k = 'K' + pi + '_' + n, nom = 'DOC-' + (n + pi * 100) + '.pdf';
      filas.push(fila(n + pi * 100, (n % 3 ? '01 ESTUDIO' : '02 PLANOS') + '/SUB' + (n % 4), ['Aprobado', 'Rechazado', 'En revision', ''][n % 4], n % 2 ? n : 0, k));
      incid.push({ p: 0, e: ['Abierto', 'Cerrado', 'Borrador', 'Cerrado'][n % 4], v: n % 5 ? 'En plazo' : 'Vencida', c: 'x', t: pi ? 'Revisores - UKDT' : 'Revisores - ANIN', o: n % 3 ? 'Ana' : 'Beto', a: 'GHEMET', f: '2026-0' + (1 + n % 8) + '-1' + (n % 9), n: n + pi * 100, ti: 'Inc ' + n, d: 'desc ' + (n % 5), cr: '', im: n % 2 ? 'Nivel Alto' : 'Nivel Medio', ri: 'RIBA 0' + (2 + n % 3), di: n % 2 ? 'Arquitectura' : 'Estructuras', fv: '', fc: n % 4 === 1 || n % 4 === 3 ? '2026-09-01' : '', fu: '2026-09-02', du: '', doc: nom });
      if (n % 2) { flujos.push({ p: 0, e: n % 4 === 1 ? 'Cerrado' : 'Abierto', w: 'WF_BIM', f: '2026-05-01', v: 'En plazo', n: 'Flujo ' + n, s: n }); revs.push({ p: 0, s: n, estado: 'Cerrado', e: 'Cerrado', n: 'Flujo ' + n, w: 'WF_BIM' }); }
    }
    fs.writeFileSync(path.join(datos, 'portal-forma', proys[pi].id + '.json'), JSON.stringify({ DF: { filas, proys: [proys[pi]], revs, conEstado: true }, incid, flujos, hoy: '2026-10-26', fecha: '2026-10-2' + (5 + pi) + 'T15:00:00Z', quien: 'Erick', hub: proys[pi].hub, archivos: filas.length, incidencias: incid.length, chinchetas: 1, estadosForma: 1, completitud: { completo: true } }));
  }
  const env = Object.assign({}, process.env, { PORT: String(puerto), DATOS_DIR: datos, HORA_CIERRE: '24', HORA_APERTURA: '0', ADMIN_USER: 'admin', ADMIN_PASS: 'clave-de-prueba', APS_API_BASE: 'http://127.0.0.1:1', PRUEBA_SESION: '1' });
  delete env.GH_TOKEN; delete env.GH_REPO; delete env.VISOR_ACCESO;
  const envoltorio = path.join(process.cwd(), '_srv-prueba-v418.js');
  fs.writeFileSync(envoltorio, srv.replace("const API_BASE = 'https://developer.api.autodesk.com';", "const API_BASE = process.env.APS_API_BASE || 'https://developer.api.autodesk.com';"));
  const pr = cp.spawn(process.execPath, [envoltorio], { env, cwd: process.cwd() }); let log = ''; pr.stdout.on('data', t => { log += t; }); pr.stderr.on('data', t => { log += t; });
  const pide = (r, metodo, cuerpo, cookie) => new Promise((resv) => { const q = http.request({ host: '127.0.0.1', port: puerto, path: r, method: metodo || 'GET', timeout: 20000, headers: Object.assign({ 'Content-Type': 'application/json' }, cookie ? { Cookie: cookie } : {}) },
    (x) => { let b = ''; x.on('data', t => { b += t; }); x.on('end', () => { let j = null; try { j = JSON.parse(b); } catch (e) {} resv({ status: x.statusCode, j, cookie: (x.headers['set-cookie'] || []).map(c => c.split(';')[0]).join('; ') }); }); });
    q.on('error', () => resv({ status: 0 })); q.on('timeout', () => { q.destroy(); resv({ status: 0 }); }); q.end(cuerpo ? JSON.stringify(cuerpo) : undefined); });
  let listo = false; for (let i = 0; i < 80 && !listo; i++) { await new Promise(r => setTimeout(r, 500)); listo = (await pide('/acceso')).status === 200; }
  ok(listo, 'el servidor arranca');
  let ck = (await pide('/api/acceso/admin', 'POST', { usuario: 'admin', clave: 'clave-de-prueba' })).cookie;
  const s = await pide('/api/__prueba/sesion-autodesk', 'POST', { token: 'tk-a', nombre: 'Erick', portal: true }, ck); if (s.cookie) ck = s.cookie;
  const f1 = await pide('/api/portal/__portafolio/forma-guardada', 'GET', null, ck);
  ok(f1.status === 200 && f1.j && f1.j.estado === 'listo' && f1.j.plantilla === true && f1.j.portafolio && f1.j.portafolio.proyectos.length === 2 && f1.j.portafolio.firma && f1.j.portafolio.proyectos.every(x => x.firma && x.fecha && x.tam > 0) && /__relleno__/.test(f1.j.html) && !/DOC-100\.pdf/.test(f1.j.html) && f1.j.puedeActualizar === false,
     '/api/portal/__portafolio/forma-guardada (v1.419): la LISTA de analisis guardados (2, con firma, fecha y tamano) y la PLANTILLA del reporte (sin datos), sin "Actualizar analisis"');
  ok(/^[0-9a-f]{40}$/.test(f1.j.portafolio.firma), '   (revision) la firma es corta (sha1), no crece con los proyectos');
  const lp = await pide('/api/portal/proyectos', 'GET', null, ck);
  ok(lp.status === 200 && lp.j && lp.j.deCache === true && lp.j.proyectos.length === 4, '/api/portal/proyectos con Autodesk caido: la ultima lista vista (4 proyectos), en vez de un error 500');
  fs.writeFileSync(path.join(datos, 'conf.json'), JSON.stringify({ B: 'http://127.0.0.1:' + puerto, SAL: SALIDA }));
  fs.writeFileSync(path.join(datos, 'v.py'), String.raw`from playwright.sync_api import sync_playwright
import json,sys
C=json.load(open(sys.argv[1])); B=C["B"]; SAL=C["SAL"]
R={"err":[]}
Q="""(()=>({kpis:[...document.querySelectorAll('#pTabCont .kpi')].map(k=>k.innerText.replace(/\s+/g,' ')), proy:(document.getElementById('dfBiProy')||{}).value, sel:PO.portSel, on:[...document.querySelectorAll('.pCard.on')].map(c=>c.getAttribute('data-pk')), ver:(document.getElementById('pPortVer')||{}).disabled, h2:(document.querySelector('#pTabCont h2')||{}).textContent, estI:[...document.querySelectorAll("[data-caja='px-i:estado'] svg path")].map(p=>p.getAttribute('data-k')+':'+(p.getAttribute('opacity')||'1')), filtros:JSON.stringify(PO.filtros), chip:(document.querySelector('#pTabCont .chip')||{}).textContent||'', port:[...document.querySelectorAll('#pPortRep > div')].map(d=>((d.querySelector('.hint')||{}).textContent||'').slice(0,40)), cajas:[...document.querySelectorAll('#pTabGraf .caja h2')].map(h=>h.textContent.replace('⤢','').trim().slice(0,40)), cards:[...document.querySelectorAll('.pCard')].map(c=>c.getAttribute('data-pk')+(c.classList.contains('sin')?'(sin)':'')), grupos:[...document.querySelectorAll('.pPortGrupo .gcab b')].map(x=>x.textContent), lista:getComputedStyle(document.getElementById('pListaCaja')).display, barra:['dfBiHub','dfBiProy','dfBiUser','dfBiRuta','dfBiQ','dfBiDesde','dfBiEstado','dfBiLimpiar','pCarpMulti'].map(id=>{const e=document.getElementById(id); return e && getComputedStyle(e).display!=='none'}), tabla:document.querySelectorAll('#pDetLista tr').length, otra:!!document.getElementById('pFormaOtra'), sub:document.getElementById('pSub').textContent}))()"""
LISTO="typeof PO_FORMA!=='undefined' && PO_FORMA.pid==='__portafolio' && PO_FORMA.estado==='listo' && PO.portCarga && PO.portCarga.hechos===PO.portCarga.total && document.querySelectorAll('#pTabGraf .caja').length>5 && document.querySelectorAll('#pPortRep > div').length>=4"
def entra(ctx, nombre):
  pg=ctx.new_page(); pg.on("pageerror", lambda x: R["err"].append(nombre+": "+str(x)[:300]))
  pg.goto(B+"/portal.html"); pg.wait_for_function(LISTO, timeout=90000); pg.wait_for_timeout(1200)
  return pg
with sync_playwright() as p:
  b=p.chromium.launch()
  ctx=b.new_context(viewport={"width":1600,"height":1100})
  ctx.request.post(B+"/api/acceso/admin", data={"usuario":"admin","clave":"clave-de-prueba"})
  ctx.request.post(B+"/api/__prueba/sesion-autodesk", data={"token":"tk-a","nombre":"Erick","portal":True})
  pg=entra(ctx, "admin")
  R["A"]=pg.evaluate(Q)
  try:
    pg.screenshot(path=SAL+"/v1.418-portafolio.png", full_page=True)
  except Exception as e:
    R["cap"]=str(e)
  pg.click(".pCard[data-pk='b.p2']"); pg.wait_for_timeout(1500); R["card"]=pg.evaluate(Q)
  pg.click("[data-caja='px-i:estado'] svg path[data-k='Abierto']"); pg.wait_for_timeout(600)
  pg.click("[data-caja='px-i:estado'] svg path[data-k='Borrador']"); pg.wait_for_timeout(600); R["multi"]=pg.evaluate(Q)
  pg.click("[data-caja='px-i:estado'] svg path[data-k='Abierto']"); pg.wait_for_timeout(600); R["multi2"]=pg.evaluate(Q)
  pg.click("#pQuitarFiltros"); pg.wait_for_timeout(500)
  pg.evaluate("document.querySelector(\"#pPortRep .dfest[data-est='Aprobado']\").onclick()"); pg.wait_for_timeout(1500); R["dona"]=pg.evaluate(Q)
  pg.click("#dfBiLimpiar"); pg.wait_for_timeout(1500); R["limpiar"]=pg.evaluate(Q)
  # el filtro "proyecto" de la barra, a mano, tambien elige la tarjeta
  pg.select_option("#dfBiProy", "100017-E.S. SECHURA"); pg.wait_for_timeout(1500); R["barra"]=pg.evaluate(Q)
  pg.select_option("#dfBiHub", "ANIN"); pg.wait_for_timeout(1500); R["nube"]=pg.evaluate(Q)
  pg.click(".pCard[data-pk='b.p1']"); pg.wait_for_timeout(1500); R["nube2"]=pg.evaluate(Q)
  R["nube2"]["hub"]=pg.evaluate("document.getElementById('dfBiHub').value")
  pg.click("#pPortVer"); pg.wait_for_function("!!document.getElementById('pPortVolver') && PO.sel==='b.p1' && !!document.querySelector('#pFormaVivo [data-caj]') && PO_FORMA.pid==='b.p1' && PO_FORMA.estado==='listo' && !!document.querySelector(\"[data-caja='px-d:mes']\")", timeout=60000); pg.wait_for_timeout(800)
  R["proy"]=pg.evaluate("(()=>({sel:PO.sel, h2:document.querySelector('#pTabCont h2').textContent, pests:[...document.querySelectorAll('.pests .pest')].map(x=>x.textContent), cajs:document.querySelectorAll('#pFormaVivo [data-caj]').length, otra:!!document.getElementById('pFormaOtra')}))()")
  n0=pg.evaluate("performance.getEntriesByType('resource').filter(r=>/forma-datos/.test(r.name)).length")
  pg.click("#pPortVolver"); pg.wait_for_function("PO.sel===null && "+LISTO, timeout=60000); pg.wait_for_timeout(1000)
  R["vuelta"]=pg.evaluate(Q)
  R["bajadas"]=[n0, pg.evaluate("performance.getEntriesByType('resource').filter(r=>/forma-datos/.test(r.name)).length")]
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
  if (!B) { ok(false, 'el portal se abrio en el navegador'); console.log(salida.se.slice(-3000), log.slice(-1500)); }
  else {
    ok(!B.err.length, 'sin errores de JavaScript' + (B.err.length ? ': ' + B.err.join(' | ') : ''));
    const A = B.A;
    ok(A.h2 === 'Portafolio · todos los proyectos' && A.grupos.join() === 'Salud,H\u00eddrico' && A.cards.join() === 'b.p1,b.p2,b.p3(sin),b.p9(sin)' && A.lista === 'none',
       'la PANTALLA INICIAL: tarjetas por tipologia (Salud: Sechura, IREN Sur, La Caleta sin analisis; Hidrico: Rio Piura sin analisis); la lista de la izquierda ya no se ve (' + A.h2 + ' / ' + A.grupos.join() + ' / ' + A.cards.join() + ' / ' + A.lista + ')');
    ok(A.kpis.join('|') === '50 flujos de trabajo (de 50)|100 incidencias (de 100)|50 incidencias sin cerrar|10 incidencias vencidas' && A.proy === '' && A.ver === true && A.sel == null,
       '   los KPI de TODOS los proyectos (50 flujos, 100 incidencias); "Ver graficos de proyecto" apagado hasta elegir uno');
    ok(A.barra.every(Boolean), '   la barra de seleccion del reporte: nube, proyecto, usuario, ruta, buscar, fechas, estado, Limpiar y las carpetas por nivel');
    // v1.444 (a pedido, 5/11/2026): la portada lleva solo el acumulado, las dos donas y la tabla de archivos del reporte (sin los chips), y de
    // "Flujos de trabajo e incidencias" solo los 7 graficos pedidos y las dos tablas (lo demas sigue en el tablero de cada proyecto)
    ok(A.port.length === 4 && /^Gr.fico acumulado de incidencias/.test(A.port[0]) && /^Estado de revision \(/.test(A.port[1]) && /^Estado de revision de los flujos/.test(A.port[2]) && /^Archivos \(/.test(A.port[3]),
       '   las cajas del reporte pedidas (v1.444): el Grafico acumulado de incidencias, Estado de revision, Estado de revision de los flujos y la tabla de archivos (' + A.port.join(' / ') + ')');
    ok(['Estado de flujos de trabajo', 'Vencimientos de revisiones', 'Estado de incidencias', 'Vencimientos de incidencias', 'Plantilla de incidencia (subtipo)', 'Tipo (especialidad) de incidencia'].every(t => A.cajas.includes(t)) &&
       !['Impacto de las incidencias', 'RIBA', 'Disciplina', 'Plantillas de flujos de trabajo', 'Incidencias por tipo de documento', 'Matriz: tipo de documento × especialidad'].some(t => A.cajas.includes(t)),
       '   y de "Flujos de trabajo e incidencias", los graficos pedidos (v1.444: sin impacto, RIBA, disciplina, plantillas de flujos, tipo de documento ni la matriz)');
    ok(!A.otra && /2 con analisis guardado/.test(A.sub) && /4 proyecto\(s\)/.test(A.sub), '   sin "Actualizar analisis" (es de cada proyecto); la cabecera: 4 proyectos, 2 con analisis guardado');
    const c = B.card;
    ok(c.sel === 'b.p2' && c.on.join() === 'b.p2' && c.proy === '100021-IREN SUR' && c.kpis[0] === '30 flujos de trabajo (de 30)' && c.kpis[1] === '60 incidencias (de 60)' && c.ver === false && /IREN SUR/.test(c.h2) && c.tabla === 61,
       'clic en la tarjeta de IREN Sur: el filtro "proyecto" del reporte, los KPI (30 flujos, 60 incidencias), la tabla y el titulo son de ese proyecto; "Ver graficos de proyecto" se enciende');
    ok(B.multi.filtros === '{"i:estado":["Abierto","Borrador"]}' && B.multi.estI.join() === 'Cerrado:0.25,Abierto:1,Borrador:1' && B.multi.kpis[1] === '30 incidencias (de 60)' && /estado = Abierto \| Borrador/.test(B.multi.chip) && B.multi.tabla === 31 &&
       B.multi2.filtros === '{"i:estado":["Borrador"]}' && B.multi2.kpis[1] === '15 incidencias (de 60)',
       'SELECCION MULTIPLE en "Estado de incidencias": Abierto + Borrador (30 de 60; las dos porciones encendidas); otro clic en Abierto lo quita (15)');
    ok(B.dona.chip.indexOf('Seleccion de carpetas activa') === 0 && /15 de 100 archivos y 15 de 60 incidencias/.test(B.dona.chip) && B.dona.kpis[1] === '15 incidencias (de 15)' && B.dona.sel === 'b.p2',
       'la dona "Estado de revision" del reporte (Aprobado) acota tambien las incidencias del proyecto elegido (15 de 60, las de archivos aprobados; los KPI, como en el tablero del proyecto, cuentan la seleccion) (' + B.dona.chip + ' / ' + B.dona.kpis[1] + ' / ' + B.dona.sel + ')');
    ok(B.limpiar.sel == null && B.limpiar.proy === '' && B.limpiar.kpis[1] === '100 incidencias (de 100)' && B.limpiar.on.length === 0 && B.limpiar.ver === true, '"Limpiar" de la barra suelta el proyecto: de nuevo todos (100 incidencias)');
    ok(B.barra.sel === 'b.p1' && B.barra.on.join() === 'b.p1' && B.barra.kpis[1] === '40 incidencias (de 40)', 'el filtro "proyecto" de la barra, a mano, elige la tarjeta (Sechura: 40 incidencias)');
    ok(B.nube.sel == null && B.nube.on.length === 0 && B.nube.kpis[1] === '60 incidencias (de 60)', '(revision) elegir una NUBE en la barra (ANIN) suelta la tarjeta y deja los proyectos de esa nube (IREN Sur: 60 incidencias)');
    ok(B.nube2.sel === 'b.p1' && B.nube2.hub === '' && B.nube2.proy === '100017-E.S. SECHURA' && B.nube2.kpis[1] === '40 incidencias (de 40)', '   y la tarjeta de un proyecto de OTRA nube (Sechura, GHEMET) suelta la nube y se aplica (40 incidencias)');
    ok(B.proy.sel === 'b.p1' && B.proy.h2 === '100017-E.S. SECHURA' && B.proy.pests.length === 2 && B.proy.cajs === 4 && B.proy.otra,
       '"Ver graficos de proyecto": el tablero de Sechura (v1.447: «Flujos Autodesk Forma» y «Aconex», 4 cajetines, "Actualizar analisis")');
    ok(B.vuelta.sel === 'b.p1' && B.vuelta.proy === '100017-E.S. SECHURA' && B.vuelta.kpis[1] === '40 incidencias (de 40)' && B.bajadas[1] === B.bajadas[0],
       '"<- Portafolio" vuelve con Sechura aun elegido; los datos de los proyectos no se vuelven a bajar (v1.419: ' + B.bajadas[0] + ' bajadas de datos antes y despues)');
    ok(!B.cap && fs.existsSync(path.join(SALIDA, 'v1.418-portafolio.png')), 'captura: v1.418-portafolio.png' + (B.cap ? ' (' + B.cap + ')' : ''));
    ok(B.M.kpis.join('|') === A.kpis.join('|') && B.M.cards.join() === A.cards.join() && !B.M.otra && B.M.port.length === 4, 'un MIEMBRO ve la misma pantalla inicial (mismos KPI, tarjetas y cajas), sin "Actualizar analisis"');
  }
  fs.rmSync(datos, { recursive: true, force: true });
  if (fallos) { console.log('\n== ' + fallos + ' FALLOS =='); process.exit(1); }
  console.log('\n== v1.418 EN ORDEN ==');
})().catch(e => { console.log('FALLO (excepcion): ' + (e && e.stack || e)); process.exit(1); });
