/*
 * BATERIA v1.421 — LAS CATEGORIAS DE LOS GRUPOS DE INCIDENCIAS Y "INCIDENCIAS SIN RESOLVER POR CATEGORIA".
 *
 * Erick (26/10/2026): los grupos de "Agrupacion de incidencias iguales o similares" se dividen en Contractuales (clausulas
 * contractuales), Planimetricas (tipo de letra, membrete y similares), Diseno (cambios de diseno) y Otros; "un grafico similar"
 * al "Grafico acumulado de incidencias" (abiertas + pendientes, en revision, borrador - cerradas) por categoria, en "Flujos de
 * trabajo e incidencias", antes de la agrupacion. Opcion elegida: automatica por palabras (editables en "Reglas de clasificacion")
 * y fijada a mano por grupo (manda). Se prueba:
 *   - lo puro: la categoria automatica de las descripciones reales de Sechura (G1..G13 de la captura de Erick), la mayoria de un
 *     grupo, el texto de las reglas (ida y vuelta), catAplica del servidor;
 *   - el servidor real: GET/POST /api/portal/<proyecto>/categorias (miembro y administrador si; sin sesion no; el portafolio lee
 *     las de todos y no escribe), las reglas guardadas conservan las categorias;
 *   - en el navegador: el grafico (las MISMAS funciones del visor: dfNetoSerie/dfNetoSvg) va antes de la agrupacion, con un panel
 *     por categoria; clic en una categoria filtra todo el tablero (varias a la vez); fijar a mano la categoria de un grupo la guarda
 *     para todos y mueve las cuentas; "Auto" la devuelve; en el portafolio se ven las fijadas en cada proyecto (sin poder cambiarlas).
 */
const fs = require('fs'), vm = require('vm'), path = require('path'), os = require('os'), cp = require('child_process'), http = require('http');
let fallos = 0;
const ok = (c, m) => { if (c) console.log('  OK  ' + m); else { console.log('FALLO ' + m); fallos++; } };
const srv = fs.readFileSync('server.js', 'utf8'), po = fs.readFileSync('public/js/portal.js', 'utf8'), ri = fs.readFileSync('public/js/relacion-incidencias.js', 'utf8'), rf = fs.readFileSync('reporte-forma.js', 'utf8');
const html = fs.readFileSync('public/portal.html', 'utf8'), idx = fs.readFileSync('public/index.html', 'utf8');
const { declaracion } = require('./reporte-forma');
const RI = require('./public/js/relacion-incidencias.js');
const SALIDA = fs.existsSync('/mnt/user-data/outputs') ? '/mnt/user-data/outputs' : os.tmpdir();

console.log('--- 0. Donde esta cada cosa ---');
ok(ri.includes("const RI_CATS = ['Contractuales', 'Planimétricas', 'Diseño', 'Criterio constructivo', 'Otros'];")   /* v1.423: + Criterio constructivo */ && ri.includes('function riCatDeTexto(t, P) {') && ri.includes('function riCatHtml(A, inc, F) {') && ri.includes('function riCatCelda(g, puede) {') &&
   ri.includes("try { h += riCajaHtml('ri-cat', 'Incidencias sin resolver por categoría (abiertas + otras sin cerrar − cerradas, por fecha)', riCatHtml(A, inc, F), true); }") && ri.indexOf("riCajaHtml('ri-cat'") < ri.indexOf("h += notaPin + riCajaHtml('ri-grupos',") &&
   ri.includes("document.addEventListener('change', riCambio);") && ri.includes('<textarea id="riTxtCat"'),
   'relacion-incidencias.js: las categorias (automaticas por reglas, fijadas a mano), el grafico ANTES de la agrupacion, la columna Categoria, el editor de reglas');
ok(rf.includes('window.__repNeto = { serie: dfNetoSerie, svg: dfNetoSvg,'), 'el reporte expone el grafico acumulado del visor (dfNetoSerie / dfNetoSvg) para reutilizarlo tal cual');
ok(srv.includes("app.get('/api/portal/:pid/categorias', requirePortal, catLeeApi);") && srv.includes("app.post('/api/portal/:pid/categorias', requirePortal,") && srv.includes("app.get('/api/enlace/categorias/:pid', requireEnlace, catLeeApi);") &&
   srv.includes('function catAplica(doc, cambios, quien, cuando) {') && srv.includes("const o = { version: 2, tipos, especialidades };") && srv.includes("Object.assign(o, { sinonimos, categorias });")   /* v1.423 */,
   'el servidor: la categoria fijada a mano (clasif-categorias/cat-<proyecto>.json, por descripcion) y las reglas con sus categorias');
ok(po.includes("const PO_MULTI = new Set(['i:categoría', 'i:estado',"), 'el portal: la categoria es un filtro de seleccion multiple');
ok(/<script src="js\/portal\.js\?v=548"><\/script>/.test(html) && /\?v=548/.test(idx) && !/\?v=487/.test(idx + html), 'token de cache 488');

(async () => {
  console.log('--- 1. Lo puro (el codigo real) ---');
  const P = RI.riPrepara(RI.RI_REGLAS_BASE);
  // las descripciones de la captura de Erick (Sechura, 26/10/2026)
  const G = [
    ['G1', 'SE HA VERIFICADO QUE LOS PLANOS REMITIDOS NO PRESENTAN EVIDENCIA DE HABER SIDO EXTRAÍDOS DIRECTAMENTE DEL MODELO BIM, TAL COMO EXIGE EL CONTRATO. La sección S360 Modelado de información (BIM) establece expresamente', 'Contractuales'],
    ['G2', 'Dado que los planos son documentos vinculantes con las memorias descriptivas y memorias de cálculo de la especialidad, y constituyen un conjunto integral, el Consultor debe corregir y completar la información presentada', 'Contractuales'],
    ['G3', 'Las incidencias que se identifiquen en los entregables de memorias descriptivas y memorias de cálculos conllevan a la actualización de los planos por tratarse de documentos vinculantes entre sí. En cumplimiento al Contrato', 'Contractuales'],
    ['G4', 'Se debe diferencias al área o sector que ese esta considerando en el plano', 'Planimétricas'],
    ['G6', 'El Consultor deberá corregir y volver a presentar. El Contratante no es responsable de los retrasos derivados de presentaciones incompletas (Vol. 2B, S310) y no procederá ningún ajuste de programa o costo por el reenvío', 'Contractuales'],
    ['G7', 'No se presenta en la red de agua caliente y en la de retorno de agua caliente las juntas de dilatación (Anexo 3, Requerimiento de diseño, 3.7.5. Sistema de Flujo y Retorno de Agua Caliente, Pág. 178).', 'Diseño'],
    ['G8', 'Según código de partida No presenta especificación técnica aprobada, para poder realizar la revisión del análisis del costo unitario.', 'Otros'],
    ['G9', 'Falta expresión grafica.', 'Planimétricas'],
    ['G10', 'Se observa que el ambiente no cuenta con la señalización correspondiente. Se solicita incorporar la señalética respectiva, conforme a la función y denominación del ambiente', 'Diseño'],
    ['G11', 'Observaciones a los modelos BIM: LOIN: El modelado BIM no cumple con lo indicado en la matriz LOIN – ANEXO 01-Volumen 2\\Volumen 2B Anexos\\Vol 2B Anexo 04 BIM - Requisitos de Intercambio de Informacion (EIR).', 'Contractuales'],
    ['G12', 'Se solicita identificar los elementos representados, así como mejorar la expresión gráfica del plano, garantizando una lectura clara, ordenada y una correcta interpretación de la información presentada', 'Planimétricas'],
    ['G13', 'ADICIONAR 01 CUBO PARA DESPERDICIOS (M-114) POR SUGERENCIA DE SALUD AMBIENTAL (02 EN TOTAL) EN BASE A LA NTS 144', 'Diseño'],
    ['memb', 'Corregir el membrete y el tipo de letra del rótulo', 'Planimétricas'],
  ];
  const r = G.map(([g, t, esp]) => [g, RI.riCatDeTexto(t, P), esp]);
  const malos = r.filter(x => x[1] !== x[2]);
  ok(!malos.length, 'la categoria AUTOMATICA de las descripciones reales de Sechura (G1..G13): ' + r.map(x => x[0] + '=' + x[1]).join(', ') + (malos.length ? ' · distintas de lo esperado: ' + malos.map(x => x[0] + ' (' + x[2] + ')').join(', ') : ''));
  ok(RI.riCatDeTexto('', P) === 'Otros' && RI.riCatDeTexto('Revisar', P) === 'Otros', '   sin ninguna palabra de las reglas: Otros');
  ok(RI.riCatMayoria(['Diseño', 'Otros', 'Otros', 'Otros']) === 'Diseño' && RI.riCatMayoria(['Otros', 'Otros']) === 'Otros' && RI.riCatMayoria(['Diseño', 'Contractuales']) === 'Contractuales' && RI.riCatMayoria([]) === 'Otros',
     'la categoria automatica de un GRUPO: la mas frecuente sin contar "Otros" (a igualdad, la primera de la lista)');
  const txt = RI.riCatsATexto(RI.RI_REGLAS_BASE.categorias), vuelta = RI.riTextoACats(txt);
  ok(JSON.stringify(vuelta) === JSON.stringify(RI.RI_REGLAS_BASE.categorias) && RI.riTextoACats('Diseño | junta, red de\nInventada | x\notros | y').length === 2, 'las reglas como texto (Categoria | palabras), ida y vuelta; una categoria desconocida no entra (v1.423: "Otros" si, con sus frases)');
  ok(RI.riCatDeTexto('Corregir el membrete', RI.riPrepara(Object.assign({}, RI.RI_REGLAS_BASE, { catVersion: 2, categorias: [{ cat: 'Diseño', pal: ['membrete'] }] }))   /* v1.423: guardadas despues (catVersion 2): tal cual */) === 'Diseño', '   con otras reglas (las guardadas), otra categoria');
  const S = { Object, Array, String, CLASIF_MALAS: new Set(['__proto__', 'constructor', 'prototype']), CLASIF_MAX_CAMBIOS: 5000, CAT_COD: new Set(['C', 'P', 'D', 'O']), clasifClave: (t) => String(t == null ? '' : t).replace(/\s+/g, ' ').trim() };
  vm.createContext(S); vm.runInContext(declaracion(srv, 'catAplica'), S);
  const a1 = S.catAplica({ 'x': { c: 'P', quien: 'A', cuando: '1' } }, [{ k: ' y  z ', c: 'd' }, { k: 'x', c: '' }, { k: '__proto__', c: 'C' }, { k: 'w', c: 'Q' }], 'Erick', '2');
  ok(a1.n === 2 && a1.doc['y z'].c === 'D' && a1.doc['y z'].quien === 'Erick' && !a1.doc.x && !Object.prototype.hasOwnProperty.call(a1.doc, '__proto__') && !a1.doc.w, 'catAplica (servidor): fija por descripcion (sin espacios de mas), "" la devuelve a la automatica, ignora claves peligrosas y codigos raros');

  console.log('--- 2. El servidor real y el portal en un navegador ---');
  const datos = fs.mkdtempSync(path.join(os.tmpdir(), 'v421b-')), puerto = 43100 + Math.floor(Math.random() * 90);
  fs.mkdirSync(path.join(datos, 'portal-forma'), { recursive: true }); fs.mkdirSync(path.join(datos, 'informes'), { recursive: true });
  const proys = [{ id: 'b.p1', nombre: '100017-E.S. SECHURA', hub: 'b.h', hubNombre: 'GHEMET' }, { id: 'b.p2', nombre: '100021-IREN SUR', hub: 'b.h2', hubNombre: 'ANIN' }];
  fs.writeFileSync(path.join(datos, 'portal-proyectos.json'), JSON.stringify({ proyectos: proys.map(p => ({ id: p.id, nombre: p.nombre, hub: p.hub, nube: p.hubNombre })) }));
  const DESC = ['No cumple lo que exige el contrato, sección S360 del Vol. 2B', 'Corregir el membrete y el tipo de letra del plano', 'Redimensionar la red de agua caliente: juntas de dilatación', 'Falta expresión gráfica', 'Revisar el costo unitario de la partida'];
  for (let pi = 0; pi < 2; pi++) {
    const filas = [], incid = [], N = 40;
    for (let n = 0; n < N; n++) {
      const nom = 'DOC-' + (n + pi * 100) + '.pdf';
      filas.push({ nombre: nom, ruta: '01 ESTUDIO/SUB' + (n % 4), nivel1: '01 ESTUDIO', nivel2: 'SUB' + (n % 4), nivel3: '', desc: '', estado: 'Aprobado', flujo: '', flujoId: '', fPrim: '2026-0' + (1 + n % 8) + '-1' + (n % 9) + 'T10:00:00Z', fUlt: '2026-09-01T10:00:00Z', quien: 'Ana', quienUlt: 'Ana', version: 1, peso: 1, p: 0, k: 'K' + pi + '_' + n, tipUrn: '' });
      incid.push({ p: 0, e: ['Abierto', 'Cerrado', 'Borrador', 'Cerrado'][n % 4], v: 'En plazo', c: 'x', t: 'Revisores - ANIN', o: 'Ana', a: 'GHEMET', f: '2026-0' + (1 + n % 8) + '-1' + (n % 9), n: n + pi * 100, ti: 'Inc ' + n, d: DESC[n % 5], cr: '', im: 'Nivel Alto', ri: 'RIBA 03', di: 'Arquitectura', fv: '', fc: n % 4 === 1 || n % 4 === 3 ? '2026-09-0' + (1 + n % 8) : '', fu: '2026-09-02', du: '', doc: nom });
    }
    fs.writeFileSync(path.join(datos, 'portal-forma', proys[pi].id + '.json'), JSON.stringify({ DF: { filas, proys: [proys[pi]], revs: [], conEstado: true }, incid, flujos: [], hoy: '2026-10-26', fecha: '2026-10-2' + (5 + pi) + 'T15:00:00Z', quien: 'Erick', hub: proys[pi].hub, archivos: N, incidencias: N, chinchetas: 1, estadosForma: 1, completitud: { completo: true } }));
  }
  const env = Object.assign({}, process.env, { PORT: String(puerto), DATOS_DIR: datos, HORA_CIERRE: '24', HORA_APERTURA: '0', ADMIN_USER: 'admin', ADMIN_PASS: 'clave-de-prueba', APS_API_BASE: 'http://127.0.0.1:1', PRUEBA_SESION: '1' });
  delete env.GH_TOKEN; delete env.GH_REPO; delete env.VISOR_ACCESO;
  const envoltorio = path.join(process.cwd(), '_srv-prueba-v421.js');
  fs.writeFileSync(envoltorio, srv.replace("const API_BASE = 'https://developer.api.autodesk.com';", "const API_BASE = process.env.APS_API_BASE || 'https://developer.api.autodesk.com';"));
  const pr = cp.spawn(process.execPath, [envoltorio], { env, cwd: process.cwd() }); let log = ''; pr.stdout.on('data', t => { log += t; }); pr.stderr.on('data', t => { log += t; });
  const pide = (r, metodo, cuerpo, cookie) => new Promise((resv) => { const q = http.request({ host: '127.0.0.1', port: puerto, path: r, method: metodo || 'GET', timeout: 20000, headers: Object.assign({ 'Content-Type': 'application/json' }, cookie ? { Cookie: cookie } : {}) },
    (x) => { let b = ''; x.on('data', t => { b += t; }); x.on('end', () => { let j = null; try { j = JSON.parse(b); } catch (e) {} resv({ status: x.statusCode, j, cookie: (x.headers['set-cookie'] || []).map(c => c.split(';')[0]).join('; ') }); }); });
    q.on('error', () => resv({ status: 0 })); q.on('timeout', () => { q.destroy(); resv({ status: 0 }); }); q.end(cuerpo ? JSON.stringify(cuerpo) : undefined); });
  let listo = false; for (let i = 0; i < 80 && !listo; i++) { await new Promise(r => setTimeout(r, 500)); listo = (await pide('/acceso')).status === 200; }
  ok(listo, 'el servidor arranca');
  let ck = (await pide('/api/acceso/admin', 'POST', { usuario: 'admin', clave: 'clave-de-prueba' })).cookie;
  const s = await pide('/api/__prueba/sesion-autodesk', 'POST', { token: 'tk-a', nombre: 'Erick', portal: true }, ck); if (s.cookie) ck = s.cookie;
  const sinSes = [(await pide('/api/portal/b.p1/categorias')).status, (await pide('/api/portal/b.p1/categorias', 'POST', { cambios: [{ k: 'x', c: 'D' }] })).status];
  ok(sinSes.every(x => x === 401 || x === 403), 'sin sesion: ni se leen ni se fijan (' + sinSes.join(', ') + ')');
  const p1 = await pide('/api/portal/b.p2/categorias', 'POST', { cambios: [{ k: DESC[4], c: 'D' }] }, ck);
  const g1 = await pide('/api/portal/b.p2/categorias', 'GET', null, ck), gp = await pide('/api/portal/__portafolio/categorias', 'GET', null, ck), pp = await pide('/api/portal/__portafolio/categorias', 'POST', { cambios: [{ k: 'x', c: 'D' }] }, ck);
  ok(p1.status === 200 && p1.j.ok && p1.j.doc[DESC[4]].c === 'D' && g1.j.docs['b.p2'][DESC[4]].c === 'D' && g1.j.puedeEditar === true && gp.j.docs['b.p2'] && gp.j.puedeEditar === false && pp.status === 400,
     'el administrador fija "Revisar el costo unitario" de IREN Sur en Diseno; se lee; el portafolio lee las de todos los proyectos y no escribe (' + pp.status + ')');
  const rg = await pide('/api/portal/relacion-reglas', 'POST', { reglas: Object.assign({}, RI.RI_REGLAS_BASE, { categorias: [{ cat: 'Contractuales', pal: ['contrato'] }, { cat: 'Planimétricas', pal: ['membrete', 'grafic'] }, { cat: 'Diseño', pal: ['junta', 'red de'] }] }) }, ck);
  const rl = await pide('/api/portal/relacion-reglas', 'GET', null, ck);
  ok(rg.status === 200 && rl.j.reglas && rl.j.reglas.categorias && rl.j.reglas.categorias.length === 3 && rl.j.reglas.categorias[1].pal.join() === 'membrete,grafic', 'las reglas guardadas conservan las categorias (y sus palabras)');
  await pide('/api/portal/relacion-reglas', 'POST', { fabrica: true }, ck);
  fs.writeFileSync(path.join(datos, 'conf.json'), JSON.stringify({ B: 'http://127.0.0.1:' + puerto, SAL: SALIDA }));
  fs.writeFileSync(path.join(datos, 'v.py'), String.raw`from playwright.sync_api import sync_playwright
import json,sys
C=json.load(open(sys.argv[1])); B=C["B"]; SAL=C["SAL"]
R={"err":[]}
Q="""(()=>({chips:[...document.querySelectorAll("[data-caja='ri-cat'] .riCatChip")].map(c=>c.innerText.replace(/\s+/g,' ')), paneles:document.querySelectorAll("[data-caja='ri-cat'] .riCatPanel svg").length, sel:[...document.querySelectorAll('select[data-ri-cat]')].map(x=>x.value+'|'+x.options[x.selectedIndex].text+'|'+(x.disabled?'bloq':'ed')), kpis:[...document.querySelectorAll('#pTabCont .kpi')].map(k=>k.innerText.replace(/\s+/g,' ')), filtros:JSON.stringify(PO.filtros), orden:[...document.querySelectorAll('#riFi [data-caja]')].map(c=>c.getAttribute('data-caja')), chipF:(document.querySelector('#pTabCont .chip')||{}).textContent||'', neto:typeof window.__repNeto, rotulo:(document.querySelector("[data-caja='ri-cat'] .riCatPanel svg text")||{}).textContent||''}))()"""
with sync_playwright() as p:
  b=p.chromium.launch()
  ctx=b.new_context(viewport={"width":1600,"height":1100})
  ctx.request.post(B+"/api/acceso/admin", data={"usuario":"admin","clave":"clave-de-prueba"})
  ctx.request.post(B+"/api/__prueba/sesion-autodesk", data={"token":"tk-a","nombre":"Erick","portal":True})
  pg=ctx.new_page(); pg.on("pageerror", lambda x: R["err"].append("admin: "+str(x)[:300]))
  pg.goto(B+"/portal.html")
  # v1.444: las categorias (la relacion de incidencias) ya no van en la portada del portafolio: siguen en cada proyecto
  pg.wait_for_function("typeof PO_FORMA!=='undefined' && PO_FORMA.pid==='__portafolio' && PO_FORMA.estado==='listo' && PO.portCarga && PO.portCarga.hechos===PO.portCarga.total && document.querySelectorAll('#pTabGraf .caja').length>5", timeout=90000); pg.wait_for_timeout(2000)
  R["port"]=pg.evaluate("!document.querySelector(\"[data-caja='ri-cat']\") && !document.getElementById('riFi')")
  pg.evaluate("poEligeProyecto({id:'b.p1'})"); pg.wait_for_function("PO_FORMA.pid==='b.p1' && PO_FORMA.estado==='listo'", timeout=60000); pg.wait_for_timeout(600)
  pg.click("[data-pest='fi']"); pg.wait_for_function("!!document.querySelector(\"[data-caja='ri-cat'] .riCatPanel\") && document.querySelectorAll('select[data-ri-cat]').length===5 && !document.querySelector('select[data-ri-cat][disabled]')", timeout=60000); pg.wait_for_timeout(1500)
  R["p0"]=pg.evaluate(Q)
  try:
    c=pg.evaluate("(()=>{const r=document.querySelector(\"[data-caja='ri-cat']\").getBoundingClientRect(); return {x:r.left, y:r.top+scrollY, width:r.width, height:Math.min(r.height,1400)}})()")
    pg.screenshot(path=SAL+"/v1.421-incidencias-por-categoria.png", clip=c, full_page=True)
  except Exception as e:
    R["cap"]=str(e)
  pg.click("[data-caja='ri-cat'] .riCatChip[data-k='Diseño']"); pg.wait_for_timeout(1200)
  pg.click("[data-caja='ri-cat'] .riCatChip[data-k='Planimétricas']"); pg.wait_for_timeout(1200)
  R["multi"]=pg.evaluate(Q)
  pg.click("#pQuitarFiltros"); pg.wait_for_timeout(1200)
  # fijar a mano: el grupo de "Revisar el costo unitario" (Otros) pasa a Diseno
  i=pg.evaluate("[...document.querySelectorAll('select[data-ri-cat]')].findIndex(x=>x.options[0].text==='Auto · Otros')")
  pg.select_option("select[data-ri-cat] >> nth="+str(i), "Diseño"); pg.wait_for_function("!/Guardando/.test((document.getElementById('riFi')||{}).innerText||'') && [...document.querySelectorAll('select[data-ri-cat]')].some(x=>x.value==='Diseño')", timeout=30000); pg.wait_for_timeout(1200)
  R["fija"]=pg.evaluate(Q); R["fijaSrv"]=ctx.request.get(B+"/api/portal/b.p1/categorias").json()
  i=pg.evaluate("[...document.querySelectorAll('select[data-ri-cat]')].findIndex(x=>x.value==='Diseño')")
  pg.select_option("select[data-ri-cat] >> nth="+str(i), ""); pg.wait_for_function("![...document.querySelectorAll('select[data-ri-cat]')].some(x=>x.value==='Diseño')", timeout=30000); pg.wait_for_timeout(1200)
  R["auto"]=pg.evaluate(Q)
  # de nuevo a Diseno y al portafolio: alli se ve la fijada (sin poder cambiarla)
  i=pg.evaluate("[...document.querySelectorAll('select[data-ri-cat]')].findIndex(x=>x.options[0].text==='Auto · Otros')")
  pg.select_option("select[data-ri-cat] >> nth="+str(i), "Diseño"); pg.wait_for_function("[...document.querySelectorAll('select[data-ri-cat]')].some(x=>x.value==='Diseño')", timeout=30000); pg.wait_for_timeout(800)
  pg.click("#pPortVolver"); pg.wait_for_function("PO.sel===null && PO_FORMA.pid==='__portafolio' && PO_FORMA.estado==='listo' && document.querySelectorAll('#pTabGraf .caja').length>5", timeout=60000); pg.wait_for_timeout(2500)
  R["port2"]=pg.evaluate("!document.querySelector(\"[data-caja='ri-cat']\") && !document.getElementById('riFi')")
  b.close()
print(json.dumps(R))
`);
  const salida = await new Promise((resv) => { const pp2 = cp.spawn('python3', [path.join(datos, 'v.py'), path.join(datos, 'conf.json')]); let so = '', se = ''; pp2.stdout.on('data', t => { so += t; }); pp2.stderr.on('data', t => { se += t; }); pp2.on('close', () => resv({ so, se })); });
  let B = null; try { B = JSON.parse(salida.so.trim().split('\n').pop()); } catch (e) { B = null; }
  pr.kill(); try { fs.unlinkSync(envoltorio); } catch (e) {}
  if (!B) { ok(false, 'el portal se abrio en el navegador'); console.log(salida.se.slice(-3000), log.slice(-1500)); }
  else {
    const n = (chips, k) => { const c = chips.find(x => x.indexOf(k) === 0); const m = c && /([\d,]+) incidencia\(s\) · ([\d,]+) sin resolver/.exec(c); return m ? [+m[1].replace(/,/g, ''), +m[2].replace(/,/g, '')] : null; };
    ok(!B.err.length, 'sin errores de JavaScript' + (B.err.length ? ': ' + B.err.join(' | ') : ''));
    const P0 = B.p0;
    const ordenP = P0.orden.filter(x => !/^ri-cat-/.test(x));   // v1.423: (cada grafico por categoria es su propia caja, para agrandarlo)
    ok(ordenP.indexOf('ri-cat') >= 0 && ordenP.indexOf('ri-cat') === ordenP.indexOf('ri-grupos') - 1 && P0.paneles === 4 && P0.neto === 'object',
       '"Flujos de trabajo e incidencias" de Sechura: "Incidencias sin resolver por categoria" va justo ANTES de la agrupacion, con 4 graficos (los del visor: dfNetoSvg)');
    ok(JSON.stringify(n(P0.chips, 'Contractuales')) === '[8,4]' && JSON.stringify(n(P0.chips, 'Planimétricas')) === '[16,8]' && JSON.stringify(n(P0.chips, 'Diseño')) === '[8,4]' && JSON.stringify(n(P0.chips, 'Otros')) === '[8,4]',
       '   las cuentas por categoria (automaticas): Contractuales 8 (4 sin resolver), Planimetricas 16 (8), Diseno 8 (4), Otros 8 (4) · ' + P0.chips.join(' / '));
    ok(P0.sel.length === 5 && P0.sel.every(x => /^\|Auto · /.test(x) && /\|ed$/.test(x)) && P0.sel.map(x => x.split('|')[1]).sort().join() === ['Auto · Contractuales', 'Auto · Diseño', 'Auto · Otros', 'Auto · Planimétricas', 'Auto · Planimétricas'].sort().join(),
       '   la agrupacion con su columna Categoria: cada grupo con su categoria automatica, editable por el administrador');
    ok(B.multi.filtros === '{"i:categoría":["Diseño","Planimétricas"]}' && B.multi.kpis[1] === '24 incidencias (de 40)' && /categoría = Diseño \| Planimétricas/.test(B.multi.chipF),
       'clic en Diseno y en Planimetricas: las dos a la vez filtran TODO el tablero (24 de 40 incidencias)');
    ok(JSON.stringify(n(B.fija.chips, 'Diseño')) === '[16,8]' && JSON.stringify(n(B.fija.chips, 'Otros')) === '[0,0]' && B.fija.sel.some(x => /^Diseño\|Diseño\|ed$/.test(x)) && B.fijaSrv.docs['b.p1']['Revisar el costo unitario de la partida'].c === 'D',
       'fijar a mano el grupo "Revisar el costo unitario" (Otros) en Diseno: se guarda para todos (en el servidor) y las cuentas se mueven (Diseno 16, Otros 0)');
    ok(JSON.stringify(n(B.auto.chips, 'Otros')) === '[8,4]' && B.auto.sel.every(x => /^\|Auto/.test(x)), '   "Auto" lo devuelve a la categoria automatica (Otros 8)');
    // v1.444 (a pedido): la portada del portafolio lleva solo lo pedido; las categorias siguen en el tablero de cada proyecto (lo de arriba)
    ok(B.port === true && B.port2 === true, 'v1.444: las categorias ya no van en la portada del portafolio (al entrar ni al volver del proyecto); siguen en cada proyecto');
    ok(!B.cap && fs.existsSync(path.join(SALIDA, 'v1.421-incidencias-por-categoria.png')), 'captura: v1.421-incidencias-por-categoria.png');
  }
  fs.rmSync(datos, { recursive: true, force: true });
  if (fallos) { console.log('\n== ' + fallos + ' FALLOS =='); process.exit(1); }
  console.log('\n== v1.421 EN ORDEN ==');
})().catch(e => { console.log('FALLO (excepcion): ' + (e && e.stack || e)); process.exit(1); });
