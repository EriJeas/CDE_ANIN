/*
 * BATERIA v1.482 — ANALISIS DE INTERFERENCIAS: «Quitar del resultado», en la pantalla y en el HTML exportado.
 *
 * Pedido del 03/12/2026: la opcion de «Que entra» que deja fuera del CALCULO lo que contiene un texto esta bien; ahora, lo mismo sobre el RESULTADO,
 * como un filtro de lo que no se quiere ver en lo ya calculado, y que la opcion aparezca tambien en el HTML exportado.
 *
 *  - Resultado: tarjeta «Quitar del resultado» (junto a los graficos). Un texto saca toda interferencia en la que el nombre, la familia o el tipo de
 *    cualquiera de sus dos elementos lo contenga (la misma mirada de las reglas de «Que entra»). Vale para cifras, matrices, graficos, lista, Excel,
 *    HTML y PDF; no vuelve a calcular; «quitar todos» (los filtros) no lo borra.
 *  - HTML exportado: sale ya sin lo quitado y lo dice en su cabecera; y trae la misma tarjeta para quitar mas desde el archivo (motor comun
 *    tablero-html.js, opcion `excluir`).
 */
'use strict';
const fs = require('fs'), cp = require('child_process'), os = require('os'), path = require('path'), http = require('http'), vm = require('vm');
const { VISOR_FALSO, threeMin, b64 } = require('./pruebas-datos/autodesk-de-mentira');
let fallos = 0;
const ok = (c, m) => { if (c) console.log('  OK  ' + m); else { console.log('FALLO ' + m); fallos++; } };
const leer = (f) => fs.readFileSync(f, 'utf8');
const SALIDA = process.env.V482_CAPTURAS || '';
const fin = () => { console.log(fallos ? '\n' + fallos + ' FALLO(S)' : '\nTODO OK'); process.exit(fallos ? 1 : 0); };


console.log('--- 0. El codigo ---');
const srv = leer('ser'+'ver.js');
{
  const ax = leer('public/js/analisis-interferencias.js'), inf = leer('public/js/analisis-interferencias-informe.js'), th = leer('public/js/tablero-html.js'), html = leer('public/index.html');
  ok(/if \(F\.no && F\.no\.length && excepto !== 'no'\)/.test(ax) && /function axQuitaCard\(\)/.test(ax) && /id="axG-no"/.test(ax) && /a === 'noMas'/.test(ax) && /a === 'noQuita'/.test(ax) && /AX\.F = AX\.F\.no && AX\.F\.no\.length \? \{ no: AX\.F\.no \} : \{\}/.test(ax),
     'el resultado tiene su regla «quitar» (nombre, familia o tipo de cualquiera de los dos elementos), su tarjeta y sus acciones; «quitar todos» conserva lo quitado');
  ok(/excluir: \{ t: 'Quitar del resultado', rot: 'nombre, familia o tipo', f: \[3, 16, 5, 17\]/.test(inf) && /'famTipA', 'famTipB'\]/.test(inf) && /Quitado del resultado \(nombre, familia o tipo contiene\)/.test(inf) && /function quitada\(r, i\)/.test(th) && /if \(D\.excluir && exc !== 'no' && quitada\(r, i\)\) return false;/.test(th) && /id="quita"/.test(th),
     'el HTML exportado dice lo quitado y trae la misma opción: el motor común de tableros la ofrece cuando el tablero la pide (los demás tableros no cambian)');
  ok(/js\/analisis-interferencias\.js\?v=548/.test(html) && /js\/tablero-html\.js\?v=548/.test(html), 'token 548');
  // la regla, pura
  const C = {}; vm.createContext(C); vm.runInContext(ax.slice(0, ax.indexOf('const AX = {')) + '\nthis.F = { axPasa, axFiltra, axResalta, axCeldaEl };', C);
  const E = [{ nom: 'Puerta P-01', fam: 'Abatible', tip: '0.90 x 2.10', cat: 'Puertas', esp: 'AR' }, { nom: 'Tubo', fam: 'Tubería', tip: 'PVC 110', cat: 'Tuberías', esp: 'PL' }, { nom: 'Muro', fam: 'Muro básico', tip: 'Tabique', cat: 'Muros', esp: 'AR' }, { nom: 'Losa', fam: 'Suelo', tip: 'Losa 20', cat: 'Puertas falsas', esp: 'ST' }];
  const filas = [{ a: 0, b: 1, c: 'grave', d: 0.1 }, { a: 2, b: 1, c: 'media', d: 0.02 }, { a: 2, b: 3, c: 'leve', d: 0.01 }];
  const n = (F) => C.F.axFiltra(filas, E, F).length;
  ok(n({}) === 3 && n({ no: ['PUERTA'] }) === 2 && n({ no: ['tuberia'] }) === 1 && n({ no: ['abat', 'losa'] }) === 1 && n({ no: ['puerta'], crit: 'media' }) === 1 && n({ no: [] }) === 3 && n({ no: ['  '] }) === 3 && C.F.axFiltra(filas, E, { no: ['puerta'] }, 'no').length === 3,
     'la regla: sin tildes ni mayúsculas, mira nombre, familia y tipo (no la categoría: «Puertas falsas» no cae por «puerta») de los dos elementos; varios textos se suman; se combina con los demás filtros');
  const M = (s, w) => C.F.axResalta(s, w), mk = (t) => '<mark class="axMk">' + t + '</mark>';
  ok(M('Ventanas fijas', ['ventana']) === mk('Ventana') + 's fijas' && M('Tubería <PVC>', ['tuberia']) === mk('Tubería') + ' &lt;PVC&gt;' && M('Muro', []) === 'Muro' && M('Muro', ['losa']) === 'Muro' && M('aXa', ['a']) === mk('a') + 'X' + mk('a'),
     'el resaltado: sin tildes ni mayúsculas, respeta el texto original y lo escapa');
  const el = { nom: 'Plastico', cat: 'Equipos', fam: 'EQ-14', tip: 'Mesa junto a ventana', niv: 'Nivel 2', mod: 'Modelo ventanas' };
  const c0 = C.F.axCeldaEl(el, [], 'Nivel 2'), c1 = C.F.axCeldaEl(el, ['ventana'], 'Nivel 1');
  ok(c0 === 'Plastico<div class="sub">Equipos · EQ-14 · Mesa junto a ventana</div>' && c1.indexOf('Mesa junto a ' + mk('ventana')) > 0 && c1.indexOf('<div class="sub">Modelo: Modelo ' + mk('ventana') + 's</div>') > 0 && c1.indexOf('Nivel:') < 0
     && C.F.axCeldaEl({ nom: 'A', cat: 'C', fam: 'F', tip: 'F', niv: 'Piso ventana', mod: 'M' }, ['ventana'], 'Otro') === 'A<div class="sub">C · F</div><div class="sub">Nivel: Piso ' + mk('ventana') + '</div>',
     'la fila dice el tipo del elemento (si no repite la familia ni el nombre); y al buscar, enseña el modelo o el nivel cuando la coincidencia está ahí');
}
(async () => {
  console.log('--- 2. De punta a punta: el visor real ---');
  const tres = threeMin();
  const datos = fs.mkdtempSync(path.join(os.tmpdir(), 'v482-')), puerto = 47520 + Math.floor(Math.random() * 150);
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
    PRUEBA_SESION: '1', SESSION_SECRET: 'secreto-de-sesion-de-prueba-v482' });
  for (const k of ['GH_TOKEN', 'GH_REPO', 'VISOR_ACCESO', 'GROQ_API_KEY', 'ANTHROPIC_API_KEY', 'GEMINI_API_KEY', 'IA_PROVEEDOR', 'DATOS_CLAVE']) delete envBase[k];
  const envoltorio = path.join(process.cwd(), '_srv-prueba-v482.js');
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
    bajadas=[]
    pg.on("download", lambda d: bajadas.append(d))
    def baja(nombre):
      pg.wait_for_timeout(900)
      d=bajadas[-1]; d.save_as(DIR+"/"+nombre); return d.suggested_filename
    pg.click('#modulos .mod[data-m="integral"]')
    espera(pg, "() => !!document.getElementById('axCats') && !document.getElementById('axVentana').classList.contains('hidden')", 20000)
    R["t1"]=analiza(pg)
    VE="""() => { const A = axAnalisis.AX, c = document.getElementById('axG-no'); return { total: document.querySelector('#axVentana .axKpi .v').textContent.trim(), F: JSON.parse(JSON.stringify(A.F)), tarjeta: c ? c.innerText.replace(/\\s+/g, ' ') : null, pos: c ? [...c.parentNode.children].indexOf(c) : -1, chipsNo: c ? [...c.querySelectorAll('.axChip')].map(x => x.textContent) : [], chipsF: [...document.querySelectorAll('#axVentana .axChips')][0].innerText.replace(/\\s+/g, ' '),
      lista: (A.vistaLista || []).length, mat: [...document.querySelectorAll('#axG-mat td[data-val]')].reduce((s, t) => s + (+String(t.textContent).replace(/\\D/g, '') || 0), 0) }; }"""
    R["v0"]=pg.evaluate(VE)
    # la palabra a quitar: sale del tipo de un elemento del resultado; lo esperado se cuenta aparte
    R["plan"]=pg.evaluate("""() => { const R = axAnalisis.AX.res, E = R.els, n = (s) => String(s == null ? '' : s).normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').toLowerCase(), txt = (e) => n([e.nom, e.fam, e.tip].join(' | '));
      const cuenta = (ws) => R.filas.filter(f => ws.some(w => txt(E[f.a]).indexOf(n(w)) >= 0 || txt(E[f.b]).indexOf(n(w)) >= 0)).length, pal = {};
      for (const f of R.filas) for (const e of [E[f.a], E[f.b]]) for (const w of String(e.tip + ' ' + e.nom).split(/[^A-Za-zÁÉÍÓÚáéíóúñÑ]+/)) if (w.length >= 5) pal[w] = 1;
      const L = Object.keys(pal).map(w => [w, cuenta([w])]).filter(x => x[1] > 0 && x[1] < R.filas.length).sort((a, b) => a[1] - b[1]); const p1 = L[0], p2 = L.find(x => n(x[0]) !== n(p1[0]) && cuenta([p1[0], x[0]]) > p1[1] && cuenta([p1[0], x[0]]) < R.filas.length) || null;
      return { total: R.filas.length, p1: p1[0], n1: p1[1], p2: p2 && p2[0], n12: p2 ? cuenta([p1[0], p2[0]]) : null, graves1: R.filas.filter(f => f.c === 'grave' && ![E[f.a], E[f.b]].some(e => txt(e).indexOf(n(p1[0])) >= 0)).length }; }""")
    pg.fill('#axNoTxt', R["plan"]["p1"].upper()); pg.click('#axVentana [data-ax="noMas"]'); pg.wait_for_timeout(400)
    R["v1"]=pg.evaluate(VE)
    foto(pg, "v1.482-quitar-del-resultado.png", "#axVentana")
    # se combina con los filtros; «quitar todos» no lo borra
    pg.evaluate("() => document.querySelector('#axVentana .axKpi[data-dim=crit][data-val=grave]').click()"); pg.wait_for_timeout(300)
    R["v2"]=pg.evaluate(VE)
    pg.evaluate("() => document.querySelector('#axVentana [data-ax=quitaTodo]').click()"); pg.wait_for_timeout(300)
    R["v3"]=pg.evaluate(VE)
    if R["plan"]["p2"]:
      pg.fill('#axNoTxt', R["plan"]["p2"]); pg.press('#axNoTxt', 'Enter'); pg.wait_for_timeout(400)
      R["v4"]=pg.evaluate(VE)
      pg.evaluate("() => document.querySelectorAll('#axG-no .axChip')[1].click()"); pg.wait_for_timeout(300)
    R["v5"]=pg.evaluate(VE)
    # el HTML exportado: sale ya sin lo quitado, lo dice, y trae la misma opcion
    pg.evaluate("() => document.querySelector('#axVentana [data-ax=exporta]').click()"); pg.wait_for_timeout(300)
    pg.evaluate("() => document.querySelector('#axExp [data-axe=html]').click()")
    R["tHtml"]=espera(pg, "() => !axInforme.AXE.corriendo && /listo/.test(axInforme.AXE.estado)", 180000)
    R["nom"]=baja("interferencias.html")
    pg.evaluate("() => document.querySelector('#axExp [data-axe=cerrar]').click()")
    p2=ctx.new_page(); p2.set_viewport_size({"width": 1500, "height": 1000})
    p2.on("pageerror", lambda x: R["err"].append("html: "+str(x)[:300]))
    p2.goto("file://"+DIR+"/interferencias.html"); p2.wait_for_timeout(600)
    LEE="""() => { const c = document.getElementById('quita'), g = document.querySelector('.grid'); return { total: document.querySelector('.kpi b').textContent.trim(), lineas: [...document.querySelectorAll('header p, .lineas p, .sub')].map(e => e.textContent).join(' | ') || document.body.innerText.slice(0, 900), tarjeta: c ? c.innerText.replace(/\\s+/g, ' ') : null, enGrid: !!(c && c.parentNode === g), pos: c ? [...g.children].indexOf(c) : -1, cartas: g.children.length, chips: [...document.querySelectorAll('#quita .chip')].map(x => x.textContent), filas: +(document.querySelector('h2 small') ? [...document.querySelectorAll('h2')].pop().querySelector('small').textContent.replace(/\\D/g, '') : -1), NO: window.TAB.NO().slice(), vis: window.TAB.vis().length }; }"""
    R["h0"]=p2.evaluate(LEE)
    # lo esperado al quitar otra palabra dentro del HTML, contado sobre la propia lista
    R["hp"]=p2.evaluate("""() => { const n = (s) => String(s).normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').toLowerCase(), pal = {}, tot = window.TAB.vis().length; document.querySelectorAll('table.lst tbody tr').forEach(tr => String(tr.cells[3].textContent).split(/[^A-Za-zÁÉÍÓÚáéíóúñÑ]+/).forEach(w => { if (w.length >= 5) pal[w] = 1; })); return { tot, palabras: Object.keys(pal).slice(0, 40) }; }""")
    R["hq"]=None
    for w in R["hp"]["palabras"]:
      p2.fill('#no', w); p2.click('#noMas'); p2.wait_for_timeout(150)
      x=p2.evaluate(LEE)
      if 0 < x["vis"] < R["hp"]["tot"]:
        R["hq"]={"w": w, "x": x, "quedan": p2.evaluate("(w) => { const n = (s) => String(s).normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').toLowerCase(); return [...document.querySelectorAll('table.lst tbody tr')].filter(tr => n(tr.cells[3].textContent.split('\\n')[0]).indexOf(n(w)) >= 0).length; }", w)}
        break
      p2.evaluate("() => { const c = document.querySelector('#quita .chip'); if (c) c.click(); }"); p2.wait_for_timeout(100)
    foto(p2, "v1.482-html-quitar-del-resultado.png")
    p2.evaluate("() => document.querySelector('#quita [data-no=\"*\"]').click()"); p2.wait_for_timeout(200)
    R["h2"]=p2.evaluate(LEE)
    p2.close()
    pg.evaluate("() => document.querySelector('#axG-no [data-ax=noTodo]').click()"); pg.wait_for_timeout(300)
    R["v6"]=pg.evaluate(VE)
    # el buscador de la lista: una palabra que solo esta en el TIPO de algun elemento (no en nombre, categoria ni familia)
    R["bq"]=pg.evaluate("""() => { const E = axAnalisis.AX.res.els, n = (s) => String(s == null ? '' : s).normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').toLowerCase();
      for (const e of E) { for (const w of n(e.tip).split(/[^a-z0-9]+/)) { if (w.length < 4) continue; if (n([e.nom, e.cat, e.fam, e.niv, e.esp, e.mod].join(' | ')).indexOf(w) < 0 && e.tip !== e.fam && e.tip !== e.nom) return w; } } return ''; }""")
    if R["bq"]:
      pg.fill("#axVentana [data-axi=qLista]", R["bq"].upper()); pg.wait_for_timeout(900)
      R["bres"]=pg.evaluate("""() => { const f = [...document.querySelectorAll('#axListaCard tr[data-ax=fila]')]; return { filas: f.length, conMarca: f.filter(tr => tr.querySelector('mark.axMk')).length, marcas: [...new Set([...document.querySelectorAll('#axListaCard mark.axMk')].map(m => m.textContent.toLowerCase()))] }; }""")
      pg.fill("#axVentana [data-axi=qLista]", ""); pg.wait_for_timeout(900)
    R["bsin"]=pg.evaluate("() => document.querySelectorAll('#axListaCard mark.axMk').length")
  except Exception as x:
    import traceback; R["err"].append("py: "+traceback.format_exc()[-900:])
  b.close()
`);
  const corre = (args, ms) => new Promise((res) => { const h = cp.spawn('python3', args); let o = '', e2 = ''; h.stdout.on('data', t => { o += t; }); h.stderr.on('data', t => { e2 += t; }); const t = setTimeout(() => { h.kill(); }, ms); h.on('close', () => { clearTimeout(t); res({ o, e: e2 }); }); });
  const sal = await corre([path.join(datos, 'v.py'), path.join(datos, 'conf.json')], 900000);
  let R = null; try { R = JSON.parse(sal.o.trim().split('\n').pop()); } catch (e) { console.log(sal.o.slice(-1500) + sal.e.slice(-3000)); }
  if (!R) ok(false, 'el recorrido en el navegador corre');
  else {
    if (process.env.V482_DEPURA) fs.writeFileSync(process.env.V482_DEPURA, JSON.stringify(R, null, 1));
    const P = R.plan || {}, v0 = R.v0 || {}, v1 = R.v1 || {}, v2 = R.v2 || {}, v3 = R.v3 || {}, v4 = R.v4 || {}, v5 = R.v5 || {}, v6 = R.v6 || {}, h0 = R.h0 || {}, hq = R.hq || {}, h2 = R.h2 || {};
    console.log('--- A. «Quitar del resultado» en la pantalla ---');
    ok(+v0.total === P.total && v0.pos === 6 && /^Quitar del resultado Quitar lo que contiene esto Para no ver en el resultado lo que no interesa/.test(v0.tarjeta) && !('no' in v0.F), 'A1. el resultado trae la tarjeta «Quitar del resultado», en el hueco junto a los gráficos, con su casilla y su botón');
    ok(+v1.total === P.total - P.n1 && v1.lista === P.total - P.n1 && v1.mat < v0.mat && v1.chipsNo.length === 1 && /contiene «/.test(v1.chipsNo[0]) && new RegExp('Quitar del resultado ' + P.n1 + ' quitada\\(s\\)').test(v1.tarjeta) && /^Pulsa una celda/.test(v1.chipsF),
       'A2. escribir un texto (en mayúsculas) y pulsar el botón saca sus interferencias de las cifras, la matriz, los gráficos y la lista (' + P.total + ' → ' + v1.total + '), sin volver a analizar; la tarjeta dice cuántas quitó');
    ok(/^\d+ de \d+$/.test(v2.total) && +v2.total.split(' ')[0] === P.graves1 && /Criticidad: Grave/.test(v2.chipsF) && v2.chipsNo.length === 1 && +v3.total === P.total - P.n1 && v3.F.no.length === 1 && !v3.F.crit,
       'A3. se combina con los filtros del tablero (graves sin lo quitado: ' + P.graves1 + '); «quitar todos» borra los filtros y conserva lo quitado');
    ok(!P.p2 || (+v4.total === P.total - P.n12 && v4.chipsNo.length === 2 && +v5.total === P.total - P.n1 && v5.chipsNo.length === 1), 'A4. un segundo texto (con Enter) se suma al primero; la × de cada uno lo devuelve');
    console.log('--- B. En el HTML exportado ---');
    ok(+h0.total === P.total - P.n1 && h0.filas === P.total - P.n1 && /Exportado con filtros: Quitado del resultado \(nombre, familia o tipo contiene\): «[^»]+» \(\d+ de \d+ interferencias\)/.test(h0.lineas),
       'B1. el HTML sale ya sin lo quitado y lo dice en su cabecera');
    ok(h0.enGrid === true && h0.pos === 5 && h0.cartas === 6 && /^Quitar del resultado Quitar lo que contiene esto/.test(h0.tarjeta) && h0.NO.length === 0, 'B2. y trae la misma tarjeta «Quitar del resultado», junto a sus gráficos');
    ok(hq.x && hq.x.vis > 0 && hq.x.vis < (R.hp || {}).tot && hq.quedan === 0 && hq.x.chips.length === 1 && new RegExp('^' + hq.x.vis + ' de ' + R.hp.tot + '$').test(hq.x.total) && new RegExp((R.hp.tot - hq.x.vis) + ' quitada\\(s\\)').test(hq.x.tarjeta) && h2.vis === R.hp.tot && h2.chips.length === 0,
       'B3. dentro del archivo, quitar un texto («' + (hq.w || '') + '») saca sus filas de las cifras, las matrices, los gráficos y la lista; «mostrar todo de nuevo» las devuelve');
    ok(+v6.total === P.total && !('no' in v6.F) && v6.chipsNo.length === 0, 'B4. de vuelta en el visor, «mostrar todo de nuevo» deja el resultado completo');
    console.log('--- C. El buscador de la lista dice dónde encontró lo buscado ---');
    ok(R.bq && R.bres && R.bres.filas > 0 && R.bres.conMarca === R.bres.filas && R.bres.marcas.length === 1 && R.bres.marcas[0] === R.bq && R.bsin === 0,
       'C1. al buscar una palabra que solo está en el tipo de un elemento («' + (R.bq || '') + '»), cada fila que sale la muestra resaltada (antes el tipo no se leía en la fila); al borrar la búsqueda no queda nada resaltado');
    ok(!(R.err || []).length, 'sin errores de JavaScript, tampoco en el archivo exportado' + ((R.err || []).length ? ': ' + R.err.join(' | ').slice(0, 600) : ''));
  }
  cierra();
  fin();
})();
