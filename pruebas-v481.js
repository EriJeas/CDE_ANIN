/*
 * BATERIA v1.481 — TABLAS DE PLANIFICACION: resumen grafico en el HTML y porcentaje en cada barra de los tableros.
 *
 * Pedido del 02/12/2026:
 *  1. En el reporte HTML de la tabla, antes de la tabla, algunos graficos del Dashboard: las cifras, «Por Modelo», «Por Categoria» y el del primer
 *     parametro de la tabla (en la tabla de metrados, «Por Codigo de partida»).
 *  2. En todos los graficos, el porcentaje de cada valor respecto al total del grafico.
 *
 *  1. El HTML lleva un «Resumen grafico» hecho con el mismo motor del Dashboard (cifras y graficos que se filtran entre si, agrandar, «Medir por»).
 *     Sale de la misma funcion que arma el Dashboard (specTablero), asi los dos dicen lo mismo. Graficos y tabla estan enlazados (pedido del
 *     mismo dia: «todos los graficos y tablas sean dinamicas entre si»): un clic en una barra filtra la tabla y recalcula sus cifras; un clic en una
 *     fila de la tabla filtra las cifras y los graficos.
 *  2. Cada barra dice su valor y su % del total del grafico (con un decimal); el subtitulo dice cual es ese total. En los graficos con avance
 *     (tablero de partidas del Lookahead) va ademas «avance N %». Los rotulos largos (nombres de modelo) pasan a dos lineas en vez de cortarse.
 */
'use strict';
const fs = require('fs'), cp = require('child_process'), os = require('os'), path = require('path'), http = require('http'), vm = require('vm');
const { VISOR_FALSO, threeMin, b64 } = require('./pruebas-datos/autodesk-de-mentira');
let fallos = 0;
const ok = (c, m) => { if (c) console.log('  OK  ' + m); else { console.log('FALLO ' + m); fallos++; } };
const leer = (f) => fs.readFileSync(f, 'utf8');
const SALIDA = process.env.V481_CAPTURAS || '';
const fin = () => { console.log(fallos ? '\n' + fallos + ' FALLO(S)' : '\nTODO OK'); process.exit(fallos ? 1 : 0); };


console.log('--- 0. El codigo ---');
const srv = leer('server.js');
{
  const tp = leer('public/js/tablas-plan.js'), ex = leer('public/js/exporta-anin.js'), html = leer('public/index.html');
  ok(/var pc = function \(v, t\)/.test(ex) && /<span class="pct">/.test(ex) && /'<span class="av">'/.test(ex) && /\.br \.eti\{overflow:hidden;display:-webkit-box;-webkit-line-clamp:2/.test(ex) && /total del gráfico: /.test(ex),
     'el motor de los tableros pone en cada barra su % del total del gráfico (y el avance donde lo hay); el subtítulo dice el total; los rótulos largos van en dos líneas');
  ok(/function resumenHtml\(T\)/.test(ex) && /datosTablero\(T, \{ incrustado: true, sinTabla: true \}\)/.test(ex) && /conTabla = !D\.sinTabla/.test(ex) && /const datosTablero = /.test(ex) && /const datos = datosTablero\(s\);/.test(ex),
     'el HTML de un documento puede llevar un tablero sin tabla propia («Resumen gráfico») antes de sus secciones; el tablero suelto y el incrustado usan los mismos datos');
  ok(/const specTablero = \(\) =>/.test(tp) && /const resumenTablero = \(filaDe\) =>/.test(tp) && /sp = specTablero\(\);/.test(tp) && (tp.match(/const principales = dims\.slice\(propias\)/g) || []).length === 1 && /tablero: RES,/.test(tp) && /titulo: RES \? 'Tabla de planificación' : ''/.test(tp),
     'el Dashboard y el resumen del HTML salen de una sola función; el resumen elige Modelo, Categoría y el primer parámetro de la tabla');
  ok(/window\.__aninEnlace = window\.__aninEnlace \|\| \{\}/.test(ex) && /E\.alCambiar = function/.test(ex) && /ENLACE\.filtraFila = function \(ids, rot\)/.test(ex) && /ENLACE\.alCambiar\(\)/.test(ex) && /data-m="/.test(ex) && /data-rot="/.test(ex) && /\{ r: t\.detR \}/.test(ex) && /recDeHoja/.test(tp) && /const medCol = \(\) =>/.test(tp),
     'el resumen y la tabla del HTML están enlazados: cada registro sabe su fila, cada elemento su registro y cada columna su medida; un clic en un gráfico filtra y recalcula la tabla y un clic en una fila filtra los gráficos');
  ok(/js\/tablas-plan\.js\?v=548/.test(html) && /js\/exporta-anin\.js\?v=548/.test(html), 'token 548');
}
(async () => {
  console.log('--- 2. De punta a punta: el visor real ---');
  const tres = threeMin();
  const datos = fs.mkdtempSync(path.join(os.tmpdir(), 'v481-')), puerto = 47520 + Math.floor(Math.random() * 150);
  const VFED = 'urn:adsk.wipprod:fs.file:vf.ITEMFED?version=7', IFED = 'urn:adsk.wipprod:dm.lineage:ITEMFED';
  const aps = http.createServer((req, res) => { req.resume(); req.on('end', () => {
    const u = decodeURIComponent(req.url.split('?')[0]), j = (x, c) => { res.writeHead(c || 200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(x)); };
    if (u === '/project/v1/hubs') return j({ data: [{ type: 'hubs', id: 'b.h1', attributes: { name: 'ANIN' } }], links: {} });
    if (u === '/project/v1/hubs/b.h1/projects') return j({ data: [{ type: 'projects', id: 'b.p1', attributes: { name: '900417-CENTRO DE SALUD PRUEBA' } }], links: {} });
    j({ errors: [{ detail: 'no existe en el APS de mentira' }] }, 404);
  }); });
  await new Promise(r => aps.listen(0, '127.0.0.1', r));
  // la IA de mentira: contesta en lugar de Gemini; con el archivo "falla" presente, falla
  const IA = path.join(datos, 'ia-de-prueba.js'), IA_LOG = path.join(datos, 'ia-pedidos.json'), IA_FALLA = path.join(datos, 'falla');
  fs.writeFileSync(IA, String.raw`const orig = globalThis.fetch; const fs = require('fs');
globalThis.fetch = async (url, op) => {
  if (!String(url).startsWith('https://generativelanguage.googleapis.com/')) return orig(url, op);
  const b = JSON.parse(op.body); let log = []; try { log = JSON.parse(fs.readFileSync(${JSON.stringify(IA_LOG)}, 'utf8')); } catch (e) {}
  log.push(b); fs.writeFileSync(${JSON.stringify(IA_LOG)}, JSON.stringify(log));
  if (fs.existsSync(${JSON.stringify(IA_FALLA)})) return new Response(JSON.stringify({ error: { message: 'cuota agotada de prueba' } }), { status: 400, headers: { 'Content-Type': 'application/json' } });
  const t = b.contents.map(c => c.parts.map(p => p.text).join('')).join('\n'), m = /"total":(\d+)/.exec(t);
  const texto = '## Resumen\nHay **' + (m ? m[1] : '?') + ' interferencias** confirmadas. <script>alert(1)</script>\n- Muros contra tuberías: revisar pases.\n\n## Prioridades\n1. Las sanitarias contra arquitectura.\n2. El ducto del fondo.';
  return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: texto }] } }] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
};`);
  const envBase = Object.assign({}, process.env, { DATOS_DIR: datos, HORA_CIERRE: '24', HORA_APERTURA: '0', ADMIN_USER: 'admin', ADMIN_PASS: 'clave-de-prueba', APS_API_BASE: 'http://127.0.0.1:' + aps.address().port,
    PRUEBA_SESION: '1', SESSION_SECRET: 'secreto-de-sesion-de-prueba-v481' });
  for (const k of ['GH_TOKEN', 'GH_REPO', 'VISOR_ACCESO', 'GROQ_API_KEY', 'ANTHROPIC_API_KEY', 'GEMINI_API_KEY', 'IA_PROVEEDOR', 'DATOS_CLAVE']) delete envBase[k];
  const envoltorio = path.join(process.cwd(), '_srv-prueba-v481.js');
  fs.writeFileSync(envoltorio, srv.replace("const API_BASE = 'https://developer.api.autodesk.com';", "const API_BASE = process.env.APS_API_BASE || 'https://developer.api.autodesk.com';"));
  const arranca = (port, extra, conIA) => { const pr = cp.spawn(process.execPath, (conIA ? ['--require', IA] : []).concat([envoltorio]), { env: Object.assign({}, envBase, { PORT: String(port) }, extra), cwd: process.cwd() });
    pr.log = ''; pr.stdout.on('data', t => { pr.log += t; }); pr.stderr.on('data', t => { pr.log += t; }); return pr; };
  const pr = arranca(puerto, { GEMINI_API_KEY: 'clave-de-prueba', IA_PROVEEDOR: 'gemini' }, true), pr2 = arranca(puerto + 1, {}, false);
  const cliente = (port) => { let jar = ''; return (m, rt, cuerpo, sinSesion) => new Promise((resv) => {
    const q = http.request({ host: '127.0.0.1', port, path: rt, method: m, timeout: 30000, agent: false, headers: Object.assign({ Accept: 'application/json' }, jar && !sinSesion ? { Cookie: jar } : {}, cuerpo ? { 'Content-Type': 'application/json' } : {}) }, (x) => {
      let b = ''; x.on('data', t => { b += t; }); x.on('end', () => { const c = (x.headers['set-cookie'] || []).map(v => v.split(';')[0]); if (c.length && !sinSesion) jar = c.join('; '); let jj = null; try { jj = JSON.parse(b); } catch (e) {} resv({ s: x.statusCode, j: jj }); }); });
    q.on('error', (e) => resv({ s: 0, b: String(e && e.message) })); q.on('timeout', () => { q.destroy(); resv({ s: 0 }); }); if (cuerpo) q.write(JSON.stringify(cuerpo)); q.end(); }); };
  const pide = cliente(puerto), pide2 = cliente(puerto + 1);
  process.on('exit', () => { for (const p of [pr, pr2]) try { p.kill(); } catch (e) {} });   // (si algo revienta a mitad, que no queden servidores sueltos)
  const cierra = () => { for (const p of [pr, pr2]) try { p.kill(); } catch (e) {} try { aps.close(); } catch (e) {} try { fs.unlinkSync(envoltorio); } catch (e) {} fs.rmSync(datos, { recursive: true, force: true }); };
  let listo = false;
  for (let i = 0; i < 80 && !listo; i++) { await new Promise(r => setTimeout(r, 500)); listo = (await pide('GET', '/acceso')).s === 200 && (await pide2('GET', '/acceso')).s === 200; }
  if (!listo) { ok(false, 'el servidor arranca'); console.log(pr.log.slice(-1500)); cierra(); return fin(); }
  await pide('POST', '/api/acceso/admin', { usuario: 'admin', clave: 'clave-de-prueba' });
  await pide2('POST', '/api/acceso/admin', { usuario: 'admin', clave: 'clave-de-prueba' });
  await pide('POST', '/api/__prueba/sesion-autodesk', { token: 'tk-prueba', nombre: 'Erick', portal: true });
  await pide2('POST', '/api/__prueba/sesion-autodesk', { token: 'tk-prueba', nombre: 'Erick', portal: true });
  if (!tres) { ok(false, 'falta three.js r71 para el Autodesk de mentira'); cierra(); return fin(); }
  const libRuta = path.join(datos, 'viewer3D.min.js'); fs.writeFileSync(libRuta, tres + '\n;\n' + VISOR_FALSO);
  const sesion = JSON.stringify({ project: '900417-CENTRO DE SALUD PRUEBA', docs: [{ id: IFED, name: 'MD-FED-900010.nwd', urn: b64(VFED), project: '900417-CENTRO DE SALUD PRUEBA', proj: 'b.p1' }],
    nav: { hub: 'b.h1', project: 'b.p1', projectName: '900417-CENTRO DE SALUD PRUEBA' } });
  fs.writeFileSync(path.join(datos, 'conf.json'), JSON.stringify({ B: 'http://127.0.0.1:' + puerto, LIB: libRuta, SES: sesion, CAP: SALIDA, DIR: datos }));
  fs.writeFileSync(path.join(datos, 'v.py'), String.raw`from playwright.sync_api import sync_playwright
import json,sys,time,atexit,os
C=json.load(open(sys.argv[1])); B=C["B"]; LIB=open(C["LIB"]).read(); CAP=C.get("CAP") or ""; DIR=C["DIR"]
R={"err":[]}
DIALOGOS=[]; RESP=[]
atexit.register(lambda: print(json.dumps(R)))
LISTO="() => typeof props !== 'undefined' && props.byParam && props.byParam.get(CANON_PREFIX + 'Categoria') && !indiceEnMarcha && models.length > 0"
FIN="() => typeof AX !== 'undefined' && !AX.corriendo && AX.vista === 'resultado' && !!document.getElementById('axListaCard')"
MODO="() => GHOST_MODES[clashGhost].mode"
FILAS="() => AX.res.filas.map(f => { const A = AX.res.els[f.a], B = AX.res.els[f.b]; return [A.cat, B.cat, A.esp, B.esp, f.c, Math.round(f.d * 1000) / 10]; }).sort()"
def espera(pg, js, ms):
  t0=time.time()
  while time.time()-t0 < ms/1000.0:
    try:
      if pg.evaluate(js): return round(time.time()-t0, 2)
    except Exception: pass
    pg.wait_for_timeout(120)
  return None
def foto(pg, nombre, sel=None):
  if not CAP: return
  try:
    if sel: pg.locator(sel).screenshot(path=CAP+"/"+nombre)
    else: pg.screenshot(path=CAP+"/"+nombre)
  except Exception as x: R["err"].append("foto: "+str(x)[:160])
def arrastra(pg, sel, dx, dy):
  r=pg.evaluate("s => { const b = document.querySelector(s).getBoundingClientRect(); return [b.left, b.top]; }", sel)
  pg.mouse.move(r[0]+60, r[1]+12); pg.mouse.down(); pg.mouse.move(r[0]+60+dx, r[1]+12+dy, steps=6); pg.mouse.up()
def caja(pg, sel):
  return pg.evaluate("s => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(), st = getComputedStyle(e); return [Math.round(b.left), Math.round(b.top), Math.round(b.width), Math.round(b.height), st.position, st.resize, st.display]; }", sel)
def analiza(pg):
  pg.evaluate("() => document.querySelector('#axVentana [data-ax=analizar]').click()")
  pg.wait_for_timeout(300)
  return espera(pg, FIN, 120000)
with sync_playwright() as p:
  b=p.chromium.launch()
  ctx=b.new_context(viewport={"width":1600,"height":1000}, device_scale_factor=2 if CAP else 1, accept_downloads=True)
  ctx.add_init_script("window.__visorFalsoOpciones = { edificio: true, choques: true, especialidades: true, mallasCaja: true, codigos900: true, cronograma: true };")
  ctx.add_init_script("try { localStorage.setItem('visor-inmersivo-pregunta-planos', 'no'); if (!localStorage.getItem('visor.modulos.disponibles')) localStorage.setItem('visor.modulos.disponibles', JSON.stringify(['filtros','sectores','clash','planos','gis','cronograma','aconex','modelos','integral','tablas','lookahead'])); if (!localStorage.getItem('vbim.interfaz.componentes')) localStorage.setItem('vbim.interfaz.componentes', JSON.stringify(['filtros','integral','tablas','lookahead'])); } catch (e) {}")
  ctx.route("**/lmv/**", lambda rt: rt.fulfill(status=200, content_type=("text/css" if rt.request.url.endswith(".css") else "application/javascript"), body=("" if rt.request.url.endswith(".css") else LIB)))
  ctx.route("https://cdnjs.cloudflare.com/**", lambda rt: rt.fulfill(status=200, content_type="application/javascript", body="/* sin red */"))
  ctx.request.post(B+"/api/acceso/admin", data={"usuario":"admin","clave":"clave-de-prueba"})
  ctx.request.post(B+"/api/__prueba/sesion-autodesk", data={"token":"tk-erick","nombre":"Erick","portal":True})
  try:
    pg=ctx.new_page()
    pg.on("pageerror", lambda x: R["err"].append(str(x)[:300]))
    pg.on("dialog", lambda d: (DIALOGOS.append(d.type+": "+d.message[:200]), d.accept(RESP.pop(0)) if (d.type == "prompt" and RESP) else d.accept()))
    pg.goto(B+"/acceso"); pg.evaluate("s => localStorage.setItem('visor_session', s)", C["SES"])
    pg.goto(B+"/?entrar=1&interfaz=nueva")
    R["tIndice"]=espera(pg, LISTO, 90000)
    pg.wait_for_timeout(1500)
    pg.click('#modulos .mod[data-m="tablas"]')
    espera(pg, "() => !!document.getElementById('tpLista') && !document.getElementById('tpVentana').classList.contains('hidden') && !/Cargando/.test(document.getElementById('tpLista').textContent)", 20000)
    pg.click('#tpAuto')
    espera(pg, "() => !!document.querySelector('#tvTabla tr[data-total]')", 30000)
    R["pant"]=pg.evaluate("() => { const T = document.getElementById('tvTabla'), cab = [...T.rows[0].cells].map(c => c.textContent.trim().replace(/\\s*✕$/, '')), tot = [...T.querySelector('tr[data-total]').cells].map(c => c.textContent.trim()); return { cab, total: tot[cab.indexOf('Elementos')], area: tot[cab.indexOf('Área (m²)')] }; }")
    def abreArchivo(ruta, ancho=1500, alto=1000):
        q = ctx.new_page(); q.set_viewport_size({"width": ancho, "height": alto}); q.on("pageerror", lambda e: R["err"].append("exportado: "+str(e))); q.goto('file://' + ruta); q.wait_for_timeout(800); return q
    LEEH = """() => { const num = (t) => Number(String(t).replace(/[^\\d.-]/g, '')), fp = (p) => (p > 0 && p < 0.05) ? '<0.1 %' : p.toLocaleString('es-PE', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' %';
      const graf = [...document.querySelectorAll('#rej .tj')].map(t => { const br = [...t.querySelectorAll('.br')], vals = br.map(b => num(b.querySelector('.val').textContent)), tot = vals.reduce((a, b) => a + b, 0), pcts = br.map(b => b.querySelector('.pct') ? b.querySelector('.pct').textContent : null);
        return { id: t.id, tit: t.querySelector('h3 span').textContent, ancho2: t.classList.contains('w2'), n: br.length, total: tot, sumaPct: Math.round(pcts.reduce((a, p) => a + (p ? num(p) : 0), 0) * 10) / 10, pctOk: br.every((b, i) => pcts[i] === fp(vals[i] / tot * 100)), primeras: br.slice(0, 3).map((b, i) => b.querySelector('.eti').textContent + '|' + vals[i] + '|' + pcts[i]), sub: t.querySelector('.sub').textContent, si: t.querySelectorAll('.br.si').length, no: t.querySelectorAll('.br.no').length, clamp: br[0] ? getComputedStyle(br[0].querySelector('.eti')).webkitLineClamp : null }; });
      const h2 = [...document.querySelectorAll('h2')].map(x => x.textContent), tabla = document.querySelector('.tabla'), rej = document.getElementById('rej');
      return { h2, antes: !!(rej && tabla && (rej.compareDocumentPosition(tabla) & 4)), kpis: [...document.querySelectorAll('#kpis .kpi')].map(k => k.querySelector('span').textContent + '=' + k.querySelector('b').textContent), filtros: (document.getElementById('filtros') || {}).textContent || '', graf, medir: [...document.querySelectorAll('#med option')].map(o => o.textContent),
        filasT: document.querySelectorAll('table.dato tbody tr').length, visT: [...document.querySelectorAll('table.dato tbody tr')].filter(r => !r.hidden).length, cta: (document.querySelector('.tabla .cta') || {}).textContent, scripts: document.querySelectorAll('script').length, externos: document.querySelectorAll('link[rel=stylesheet], script[src], img:not([src^="data:"])').length }; }"""
    # 1. el HTML de la tabla automatica: resumen grafico (Modelo y Categoria) antes de la tabla
    with pg.expect_download(timeout=90000) as dl:
        pg.click('#tvHtml')
    f1 = os.path.join(CAP or DIR, 'v481-tabla-automatica.html'); dl.value.save_as(f1); R["b1"] = os.path.getsize(f1)
    q = abreArchivo(f1)
    TAB = """() => { const T = document.querySelector('table.dato'), cab = [...T.tHead.rows[0].cells].map(c => c.textContent), iE = cab.indexOf('Elementos'), iM = cab.indexOf('Modelo'), iA = cab.indexOf('Área (m²)'), fijas = [...T.tBodies[0].rows].filter(r => !r.classList.contains('tot') && !r.classList.contains('el')), vis = fijas.filter(r => !r.hidden);
      return { total: T.querySelector('tr.tot').cells[iE].textContent, totalA: T.querySelector('tr.tot').cells[iA].textContent, n0: vis.filter(r => r.getAttribute('data-nv') === '0').map(r => r.getAttribute('data-rot') + '=' + r.cells[iE].textContent.replace(/^[▾▸]/, '')), visF: vis.length, els: [...T.querySelectorAll('tr.el:not(.mas)')].filter(r => !r.hidden).map(r => r.cells[iM].textContent),
        cta: document.querySelector('.tabla .cta').textContent, sel: [...T.querySelectorAll('tr.selF')].map(r => r.getAttribute('data-rot')), dm: [...T.tHead.rows[0].cells].map(c => c.getAttribute('data-m') || '').join(','), enl: T.classList.contains('enl'), rots: fijas.filter(r => r.hasAttribute('data-rot')).length, fijas: fijas.length }; }"""
    R["h0"]=q.evaluate(LEEH); R["t0"]=q.evaluate(TAB)
    q.screenshot(path=os.path.join(CAP or DIR, 'v1.481-html-resumen.png'))
    q.click('#g0 .br >> nth=1'); q.wait_for_timeout(300)
    R["h1"]=q.evaluate(LEEH); R["t1"]=q.evaluate(TAB)
    q.click('.tabla .exp'); q.wait_for_timeout(300); R["t1x"]=q.evaluate(TAB)
    q.click('#g1 .br >> nth=0'); q.wait_for_timeout(300)
    R["h2"]=q.evaluate(LEEH); R["t2"]=q.evaluate(TAB)
    q.screenshot(path=os.path.join(CAP or DIR, 'v1.481-html-resumen-filtrado.png'))
    q.click('#limpia'); q.wait_for_timeout(300)
    R["h3"]=q.evaluate(LEEH); R["t3"]=q.evaluate(TAB)
    q.click('.tabla .con'); q.wait_for_timeout(200)
    # una fila de la tabla filtra los graficos y las cifras
    q.click('table.dato tbody tr[data-rot="Muros"] td:nth-child(5)'); q.wait_for_timeout(300)
    R["hF"]=q.evaluate(LEEH); R["tF"]=q.evaluate(TAB)
    q.screenshot(path=os.path.join(CAP or DIR, 'v1.481-html-fila-filtra-graficos.png'))
    q.click('#g0 .br >> nth=0'); q.wait_for_timeout(300)
    R["hFC"]=q.evaluate(LEEH); R["tFC"]=q.evaluate(TAB)
    q.click('#limpia'); q.wait_for_timeout(300)
    q.click('table.dato tbody tr[data-rot="Muros"] td:nth-child(5)'); q.wait_for_timeout(200); q.click('table.dato tbody tr[data-rot="Muros"] td:nth-child(5)'); q.wait_for_timeout(300)
    R["hF2"]=q.evaluate(LEEH); R["tF2"]=q.evaluate(TAB)
    q.select_option('#med', index=1); q.wait_for_timeout(300)
    R["hMed"]=q.evaluate(LEEH)
    q.click('#g1 .agr'); q.wait_for_timeout(300)
    R["hGr"]=q.evaluate("() => { const t = document.getElementById('g1'), b = t.getBoundingClientRect(); return { gr: t.classList.contains('gr'), w: Math.round(b.width), vw: innerWidth, velo: !!document.querySelector('.velo') }; }")
    q.keyboard.press('Escape'); q.wait_for_timeout(200); R["hGr2"]=q.evaluate("() => document.getElementById('g1').classList.contains('gr')")
    # la tabla de abajo sigue viva (abrir, buscar)
    R["hTab"]=q.evaluate("""async () => { const B = document.querySelector('.tabla'), vis = () => [...B.querySelectorAll('tbody tr')].filter(r => !r.hidden).length, v0 = vis(); B.querySelector('.exp').click(); await new Promise(r => setTimeout(r, 200)); return { v0, v1: vis(), cta: B.querySelector('.cta').textContent }; }""")
    q.close()
    # 2. con un nivel que es un parametro («Partida»): el resumen suma «Por Partida», a todo lo ancho
    R["nivel"]=pg.evaluate("""async () => { const z = (ms) => new Promise(r => setTimeout(r, ms)); document.getElementById('tvMasCol').click(); await z(250); document.querySelector('.selparam [data-como=nivel]').click(); await z(500);
      const o = [...document.querySelectorAll('.selparam .o')].find(x => x.textContent.trim() === 'Partida'); if (o) o.click();
      for (let i = 0; i < 120; i++) { await z(100); const T = document.getElementById('tvTabla'); if (T && T.rows[0] && /Partida/.test(T.rows[0].textContent) && T.querySelector('tr[data-total]')) break; }
      return { elegido: !!o, cab: [...document.getElementById('tvTabla').rows[0].cells].map(c => c.textContent.trim()).slice(0, 4) }; }""")
    with pg.expect_download(timeout=90000) as dl:
        pg.click('#tvHtml')
    f2 = os.path.join(CAP or DIR, 'v481-tabla-con-partida.html'); dl.value.save_as(f2)
    q = abreArchivo(f2)
    R["p0"]=q.evaluate(LEEH)
    q.screenshot(path=os.path.join(CAP or DIR, 'v1.481-html-resumen-partida.png'), full_page=False)
    q.click('#g2 .br >> nth=0'); q.wait_for_timeout(300)
    R["p1"]=q.evaluate(LEEH)
    q.close()
    # 3. el Dashboard de la tabla: tambien con el % de cada valor
    with ctx.expect_page(timeout=20000) as nueva:
        pg.click('#tvDash')
    td = nueva.value; td.on("pageerror", lambda e: R["err"].append("tablero: "+str(e))); td.wait_for_load_state(); td.set_viewport_size({"width": 1500, "height": 1000}); td.wait_for_timeout(800)
    R["d0"]=td.evaluate(LEEH)
    td.screenshot(path=os.path.join(CAP or DIR, 'v1.481-dashboard-con-porcentajes.png'))
    td.close()
    # 4. un grafico con parte (como los del tablero de partidas del Lookahead): valor, % del total y avance
    R["av"]=pg.evaluate("""async () => { const X = window.exportaAnin, html = X.htmlTablero({ titulo: 'Prueba de avance', modulo: 'Lookahead 4D', cuenta: 'Actividades',
        registros: [{ s: 'SECTOR A', n: 60, eje: 30 }, { s: 'SECTOR B', n: 30, eje: 30 }, { s: 'SECTOR C', n: 10, eje: 0 }], dims: [{ k: 's', t: 'Sector' }], medidas: [{ k: 'n', t: 'Elementos', dec: 0 }, { k: 'eje', t: 'Ejecutados', dec: 0 }],
        kpis: [{ t: 'Elementos', tipo: 'suma', m: 'n' }], graficos: [{ tipo: 'barras', dim: 's', m: 'n', parte: 'eje', titulo: 'Avance por sector' }], tabla: { dim: 's', cols: ['n', 'eje'] } });
      return html; }""")
    fa = os.path.join(CAP or DIR, 'v481-avance.html'); open(fa, 'w', encoding='utf-8').write(R["av"]); R["av"] = None
    q = abreArchivo(fa, 1200, 700)
    R["av"]=q.evaluate("() => ({ filas: [...document.querySelectorAll('#g0 .br')].map(b => [...b.children].map(x => x.textContent.trim()).join('|')), cp: document.querySelectorAll('#g0 .br.cp').length, sub: document.querySelector('#g0 .sub').textContent, tit: document.querySelector('#g0 .br').title, tabla: !!document.getElementById('tabla') })")
    q.close()
    # 5. al cerrar el modulo, lo que aislo en el modelo no se queda puesto
    R["cierra"]=pg.evaluate("""async () => { const z = (ms) => new Promise(r => setTimeout(r, ms)), L = () => (window.__visorFalso.aislados || []); const tr = [...document.querySelectorAll('#tvTabla tr[data-r]')].find(t => /Muros/.test(t.textContent)); const a0 = L().length; tr.click(); await z(300);
      const aislo = L().slice(a0).reduce((t, x) => t + x.length, 0), a1 = L().length; document.getElementById('tpCerrar').click(); await z(400); const tras = L().slice(a1);
      return { aislo, llamadas: tras.length, ultimo: tras.length ? tras[tras.length - 1].length : -1, oculta: document.getElementById('tpVentana').classList.contains('hidden') }; }""")
  except Exception as x:
    import traceback; R["err"].append("py: "+traceback.format_exc()[-900:])
  b.close()
`);
  const corre = (args, ms) => new Promise((res) => { const h = cp.spawn('python3', args); let o = '', e2 = ''; h.stdout.on('data', t => { o += t; }); h.stderr.on('data', t => { e2 += t; }); const t = setTimeout(() => { h.kill(); }, ms); h.on('close', () => { clearTimeout(t); res({ o, e: e2 }); }); });
  const sal = await corre([path.join(datos, 'v.py'), path.join(datos, 'conf.json')], 900000);
  let R = null; try { R = JSON.parse(sal.o.trim().split('\n').pop()); } catch (e) { console.log(sal.o.slice(-1500) + sal.e.slice(-3000)); }
  if (!R) ok(false, 'el recorrido en el navegador corre');
  else {
    if (process.env.V481_DEPURA) fs.writeFileSync(process.env.V481_DEPURA, JSON.stringify(R, null, 1));
    const P = R.pant || {}, h0 = R.h0 || {}, h1 = R.h1 || {}, h2 = R.h2 || {}, h3 = R.h3 || {}, hM = R.hMed || {}, p0 = R.p0 || {}, p1 = R.p1 || {}, d0 = R.d0 || {}, av = R.av || {};
    const G = (x, id) => (x.graf || []).find(g => g.id === id) || {}, n = (t) => Number(String(t).replace(/[^\d.-]/g, '')), cien = (g) => g.sumaPct >= 99.5 && g.sumaPct <= 100.5, K = (x, t) => ((x.kpis || []).find(k => k.indexOf(t + '=') === 0) || '').split('=')[1];
    console.log('--- A. El resumen gráfico en el HTML de la tabla ---');
    ok((h0.h2 || []).join('|') === 'Resumen gráfico|Tabla de planificación' && h0.antes === true && h0.graf.map(g => g.tit).join('|') === 'Por Modelo|Por Categoría' && n(K(h0, 'Elementos')) === n(P.total) && n(K(h0, 'Área total')) === n(P.area) && K(h0, 'Categoría (valores distintos)') === '16' && h0.externos === 0,
       'A1. el HTML abre con el «Resumen gráfico» (cifras, «Por Modelo» y «Por Categoría») y después la tabla; las cifras cuadran con el total de la tabla (' + K(h0, 'Elementos') + ' elementos, ' + K(h0, 'Área total') + ')');
    ok(h0.graf.every(g => g.pctOk && cien(g) && g.total === n(P.total) && /total del gráfico: 892; el % es la parte de cada valor en ese total/.test(g.sub) && g.clamp === '2') && G(h0, 'g0').primeras[0] === 'MD-ARQ-900010.nwc|468|52.5 %' && G(h0, 'g1').primeras[0] === '(sin valor)|706|79.1 %',
       'A2. cada barra dice su valor y su % del total del gráfico, con un decimal (468 de 892 = 52.5 %); los % suman 100 (salvo redondeo); el subtítulo dice el total; los rótulos largos van en dos líneas');
    const t0 = R.t0 || {}, t1 = R.t1 || {}, t1x = R.t1x || {}, t2 = R.t2 || {}, t3 = R.t3 || {}, tF = R.tF || {}, tFC = R.tFC || {}, tF2 = R.tF2 || {}, hF = R.hF || {}, hFC = R.hFC || {}, hF2 = R.hF2 || {};
    ok(K(h1, 'Elementos') === '412' && /Modelo: MD-EST-900020\.nwc/.test(h1.filtros) && G(h1, 'g0').si === 1 && G(h1, 'g0').no === 3 && G(h1, 'g1').total === 412 && G(h1, 'g1').primeras[0] === '(sin valor)|412|100.0 %' && /Categoría: \(sin valor\)/.test(h2.filtros) && G(h2, 'g0').total === 706 && G(h2, 'g0').pctOk &&
       K(h3, 'Elementos') === K(h0, 'Elementos') && /^Sin filtros: pulsa una barra, o una fila de la tabla de más abajo, para filtrar las cifras, los gráficos y la tabla\./.test(h3.filtros),
       'A3. pulsar una barra filtra las cifras y los otros gráficos (los % se recalculan sobre lo filtrado); se suman filtros; «Quitar filtros» lo devuelve');
    ok(t0.enl === true && t0.rots === t0.fijas && t0.dm === ',,,,,,n,a0,,,,' && t0.total === '892' && t0.n0.length === 16 && t1.total === '412' && t1.totalA === '1,976.5' && t1.n0.join() === '(sin valor)=412' && t1.n0.length === G(h1, 'g1').n && /· filtrada por los gráficos$/.test(t1.cta) &&
       t1x.els.length > 50 && t1x.els.every(m => m === 'MD-EST-900020.nwc') && t2.total === '412' && t3.total === '892' && t3.totalA === '3,932.5' && t3.n0.join() === t0.n0.join() && !/filtrada/.test(t3.cta),
       'A4. la tabla se mueve con los gráficos: pulsar «MD-EST-900020.nwc» deja solo sus filas (las mismas categorías que el gráfico), recalcula Elementos, Área y el total (412 · 1,976.5) y al abrir solo salen elementos de ese modelo; sin filtros vuelve todo');
    ok(K(hF, 'Elementos') === '52' && /Fila de la tabla: Muros/.test(hF.filtros) && G(hF, 'g1').primeras.join() === 'Muros|52|100.0 %' && G(hF, 'g0').total === 52 && tF.sel.join() === 'Muros' && tF.total === '892' && tF.n0.length === 16 &&
       /Fila de la tabla: Muros/.test(hFC.filtros) && /Modelo: MD-ARQ-900010\.nwc/.test(hFC.filtros) && tFC.total === '468' && tFC.sel.join() === 'Muros' && K(hF2, 'Elementos') === '892' && tF2.sel.length === 0 && /^Sin filtros/.test(hF2.filtros),
       'A5. y los gráficos con la tabla: pulsar la fila «Muros» filtra las cifras y los gráficos por ella (52 elementos; la fila queda marcada); se combina con los filtros de los gráficos; pulsarla otra vez lo quita');
    ok(/^Área \(m²\) por modelo · 4 valor\(es\) · total del gráfico: 3,932\.5 m²/.test(G(hM, 'g0').sub) && G(hM, 'g0').pctOk && cien(G(hM, 'g0')) && (R.hGr || {}).gr === true && R.hGr.w > R.hGr.vw * 0.85 && R.hGr.velo === true && R.hGr2 === false && (R.hTab || {}).v1 > R.hTab.v0,
       'A6. «Medir por» pasa los gráficos a área (con sus %); cada gráfico se agranda y se reduce (Esc); la tabla sigue abriéndose y filtrándose como antes');
    ok((R.nivel || {}).elegido === true && /› Partida$/.test(R.nivel.cab[2]) && p0.graf.map(g => g.tit).join('|') === 'Por Modelo|Por Categoría|Por Partida' && G(p0, 'g2').ancho2 === true && G(p0, 'g2').n === 4 && G(p0, 'g2').total === 892 && G(p0, 'g2').pctOk && G(p0, 'g2').primeras[0] === '(sin valor)|579|64.9 %' && K(p1, 'Elementos') === '579' && G(p1, 'g0').total === 579,
       'A7. si la tabla tiene un parámetro como nivel o pestaña (aquí «Partida»), el resumen suma su gráfico («Por Partida», a todo lo ancho), también con sus % y filtrable');
    console.log('--- B. El Dashboard y los gráficos con avance ---');
    const dg = (d0.graf || []).filter(g => g.id !== 'tabla');
    ok(d0.graf.map(g => g.tit).join('|') === 'Por Categoría|Por Familia|Por Tipo|Por Partida|Por Modelo|Tabla' && dg.every(g => g.pctOk && cien(g) && g.clamp === '2' && /total del gráfico: 892/.test(g.sub)) && d0.kpis.join() === h0.kpis.join(),
       'B1. el Dashboard de la tabla tiene los mismos gráficos que antes, ahora con el % de cada valor; sus cifras son las mismas del resumen del HTML');
    ok((av.filas || []).join(';') === 'SECTOR A||60|60.0 %|avance 50 %;SECTOR B||30|30.0 %|avance 100 %;SECTOR C||10|10.0 %|avance 0 %' && av.cp === 3 && /60\.0 % del total del gráfico · Ejecutados: 30 \(avance 50 %\)/.test(av.tit) && /«avance» son ejecutados sobre el total de la barra/.test(av.sub) && av.tabla === true,
       'B2. en un gráfico con avance (como los del tablero de partidas del Lookahead) cada barra dice su valor, su % del total y su avance; el tablero suelto conserva su tabla');
    ok((R.cierra || {}).aislo > 0 && R.cierra.oculta === true && R.cierra.llamadas >= 1 && R.cierra.ultimo === 0, 'B3. al cerrar Tablas (o Lookahead) después de aislar una fila, el modelo vuelve entero y mandan otra vez los filtros del visor: no queda nada aislado ni oculto por el módulo');
    ok(!(R.err || []).length, 'sin errores de JavaScript, tampoco en los archivos exportados' + ((R.err || []).length ? ': ' + R.err.join(' | ').slice(0, 600) : ''));
  }
  cierra();
  fin();
})();
