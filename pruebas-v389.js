/*
 * BATERIA v1.388 — MODO INMERSIVO: LOS CHOQUES CON LO CERCANO (MODELOS PESADOS) Y EL DIAGNOSTICO DE FLUIDEZ QUE YA TERMINA.
 *
 * Lo que pidio Erick: en el federado de 6 millones de nodos (2,7 millones de piezas) el recorrido era casi injugable; aplicar la
 * propuesta 1: que el personaje solo compruebe lo que tiene cerca, como los juegos de mundo abierto. Y la prueba de fluidez no
 * terminaba (en ese modelo un cuadro de mas de 1,5 s la cancelaba).
 *   1. El codigo.
 *   2. Unidad: el tramo del rayo contra una caja, el tamano de la cuadricula, lo medido con cuadros lentos y el veredicto.
 *   3. El visor REAL en el navegador (app.js, modo-inmersivo.js tal cual) con el Autodesk de mentira (el edificio de dos niveles;
 *      su rayo, como el de Autodesk, admite la lista de elementos): la cuadricula, los MISMOS choques que con todo el modelo
 *      (400 rayos al azar y un recorrido entero paso a paso), caminar de verdad (la puerta, el mostrador, la escalera), lo oculto,
 *      volver a entrar, el respaldo y la autoprueba que apaga lo cercano si no coincide; y el diagnostico: un cuadro de 1,8 s ya
 *      no lo cancela, cambiar de pestana si, y mide los choques al caminar.
 */
const fs = require('fs'), cp = require('child_process'), os = require('os'), path = require('path'), http = require('http');
const { VISOR_FALSO, threeMin, b64 } = require('./pruebas-datos/autodesk-de-mentira');
let fallos = 0;
const ok = (c, m) => { if (c) console.log('  OK  ' + m); else { console.log('FALLO ' + m); fallos++; } };
const leer = (f) => fs.readFileSync(f, 'utf8');
const cerca = (a, b, t) => typeof a === 'number' && typeof b === 'number' && Math.abs(a - b) <= t;

(async () => {
  console.log('--- 1. El codigo ---');
  const vi = leer('public/js/modo-inmersivo.js'), html = leer('public/index.html');
  ok(vi.includes("const cand = modo === 'todo' ? undefined : viChoquesCand(o, d, desde, max, modo === 'cerca');") && vi.includes('const x = imp.rayIntersect(ray, false, ids, [viIdModelo(m)], todos);') &&
     vi.includes('h = imp.rayIntersect(ray, false, undefined, undefined, todos);'),
     'cada rayo de choque pregunta SOLO por los elementos cuyas piezas cruza (el mismo rayo del visor de Autodesk, con su lista); sin cuadricula, como siempre');
  ok(/const VI_CHOQUES = \{ desde: 250000,/.test(vi) && vi.includes('setTimeout(() => { try { if (INM.activo) viChoquesArma(); }') && vi.includes("if (p && p.n && p.iguales === p.n) G.estado = 'listo';") && vi.includes("G.estado = 'apagado'; G.motivo = 'la autoprueba no coincidió con el método de siempre'"),
     '   la cuadricula se arma al entrar (por tandas), solo en modelos pesados (desde 250 mil piezas), y se COMPRUEBA contra el metodo de siempre antes de usarla');
  ok(!vi.includes('if (bruto > 1500) return viDiagFin(true') && vi.includes("document.addEventListener('visibilitychange', D0.oyeVista)") && vi.includes('(f >= 1 && D.durs.length >= VI_DIAG.minCuadros) || f >= VI_DIAG.tope') && vi.includes('D.choques = viDiagChoques();'),
     'el diagnostico ya no se cancela por un cuadro lento (solo si la pestana deja de verse), cada vuelta junta sus cuadros y al final mide los choques al caminar');
  ok(/js\/modo-inmersivo\.js\?v=547/.test(html) && /js\/app\.js\?v=547/.test(html) && !/\?v=457/.test(html), 'token de cache 463');

  console.log('--- 2. Unidad ---');
  const V = require('./public/js/modo-inmersivo.js');
  const B = { min: { x: 0, y: 0, z: 0 }, max: { x: 1, y: 1, z: 1 } };
  ok(V.viRayoCaja({ x: -1, y: 0.5, z: 0.5 }, { x: 1, y: 0, z: 0 }, 0, 1.1, B, 0) && !V.viRayoCaja({ x: -1, y: 0.5, z: 0.5 }, { x: 1, y: 0, z: 0 }, 0, 0.9, B, 0) &&
     V.viRayoCaja({ x: -1, y: 0.5, z: 0.5 }, { x: 1, y: 0, z: 0 }, 0, 0.995, B, 0.01) && !V.viRayoCaja({ x: -1, y: 1.5, z: 0.5 }, { x: 1, y: 0, z: 0 }, 0, 9, B, 0) &&
     V.viRayoCaja({ x: 0.5, y: 0.5, z: 5 }, { x: 0, y: 0, z: -1 }, 0, 4.5, B, 0) && !V.viRayoCaja({ x: 0.5, y: 0.5, z: 5 }, { x: 0, y: 0, z: -1 }, 0, 3.9, B, 0) &&
     V.viRayoCaja({ x: 0.5, y: 0.5, z: 0.5 }, { x: 1, y: 0, z: 0 }, -0.1, 0.2, B, 0) && !V.viRayoCaja({ x: 2, y: 0.5, z: 0.5 }, { x: 1, y: 0, z: 0 }, -0.5, 3, B, 0) &&
     V.viRayoCaja({ x: -1, y: -1, z: 0.5 }, { x: Math.SQRT1_2, y: Math.SQRT1_2, z: 0 }, 0, 1.5, B, 0) && !V.viRayoCaja({ x: -1, y: -1, z: 0.5 }, { x: Math.SQRT1_2, y: Math.SQRT1_2, z: 0 }, 0, 1.3, B, 0),
     'el TRAMO del rayo contra la caja de una pieza: llega o no llega, por los lados, de arriba, en diagonal, empezando dentro o detras');
  const D1 = V.viChoquesDims({ min: { x: 0, y: 0, z: 0 }, max: { x: 120, y: 80, z: 30 } }, 1), D2 = V.viChoquesDims({ min: { x: 0, y: 0, z: 0 }, max: { x: 400, y: 400, z: 120 } }, 0.3048);
  const D3 = V.viChoquesDims({ min: { x: 0, y: 0, z: 0 }, max: { x: 5000, y: 5000, z: 100 } }, 1);
  ok(D1.cs === 2 && D1.ch === 2.5 && D1.nx === 60 && D1.ny === 40 && D1.nz === 12 && cerca(D2.cs * 0.3048, 2, 1e-9) && D3.nx * D3.ny * D3.nz <= V.VI_CHOQUES.maxCeldas && D3.cs > 2,
     '   la cuadricula: celdas de 2 x 2 x 2,5 m (en pies si el modelo esta en pies); en un emplazamiento enorme se agrandan para no pasar de ' + V.VI_CHOQUES.maxCeldas.toLocaleString('es-PE') + ' celdas');
  ok(JSON.stringify(V.viDiagMide([2500, 2600, 3100, 2400, 2700], [0.4, 0.5])) === '{"fps":0.4,"p95":3100,"js":0.5,"n":5}' && JSON.stringify(V.viDiagMide([16, 17, 16, 3000], [])) === '{"fps":58.8,"p95":3000,"js":0,"n":4}',
     'diagnostico: en un modelo pesado un cuadro de varios segundos es REAL y cuenta (antes se descartaba y la prueba se cancelaba)');
  const r = (id, t, fps) => ({ id, t, fps, p95: 1000 / fps, js: 0.3, n: 50 });
  const res = [r('bueno', 'Bueno', 9), r('regular', 'Regular', 14), r('bajo', 'Bajo', 30), r('ligero', 'Bueno sin los interiores de otros niveles', 12)];
  const ve1 = V.viDiagVeredicto(res, { clase: 'dedicada' }, 2712931, { activo: true, cerca: 0.8, todo: 41.6, n: 10, iguales: 10 });
  const ve2 = V.viDiagVeredicto(res, { clase: 'dedicada' }, 2712931, { activo: false, todo: 12.4, n: 10, motivo: 'la autoprueba no coincidió con el método de siempre (14 de 16 rayos)' });
  const ve3 = V.viDiagVeredicto(res, { clase: 'dedicada' }, 2712931, { activo: true, cerca: 0.07, todo: 0.1, n: 10, iguales: 10 });
  ok(ve1[ve1.length - 1] === 'Choques al caminar: 0.80 ms por paso solo con lo cercano; con todo el modelo serían 42 ms (52 veces más). Mismos resultados en 10 de 10 rayos.' &&
     ve2[ve2.length - 1] === 'Choques al caminar: 12 ms por paso con todo el modelo (la autoprueba no coincidió con el método de siempre (14 de 16 rayos)).' && V.viDiagVeredicto(res, null, 1).every(t => !/Choques/.test(t)) &&
     ve3[ve3.length - 1] === 'Choques al caminar: 0.07 ms por paso solo con lo cercano; con todo el modelo serían 0.10 ms. Mismos resultados en 10 de 10 rayos.',
     '   el veredicto suma los CHOQUES AL CAMINAR: "' + ve1[ve1.length - 1] + '"');

  console.log('--- 3. El visor REAL ---');
  const VFED = 'urn:adsk.wipprod:fs.file:vf.ITEMFED?version=7', IFED = 'urn:adsk.wipprod:dm.lineage:ITEMFED';
  const aps = http.createServer((req, res2) => {
    req.resume(); req.on('end', () => {
      const u = decodeURIComponent(req.url.split('?')[0]);
      const j = (x, c) => { res2.writeHead(c || 200, { 'Content-Type': 'application/json' }); res2.end(JSON.stringify(x)); };
      if (u === '/project/v1/hubs') return j({ data: [{ type: 'hubs', id: 'b.h1', attributes: { name: 'GHEMET' } }], links: {} });
      if (u === '/project/v1/hubs/b.h1/projects') return j({ data: [{ type: 'projects', id: 'b.p1', attributes: { name: '100017-E.S. SECHURA' } }], links: {} });
      j({ errors: [{ detail: 'no existe en el APS de mentira' }] }, 404);
    });
  });
  await new Promise(r0 => aps.listen(0, '127.0.0.1', r0));
  const datos = fs.mkdtempSync(path.join(os.tmpdir(), 'v389-')), puerto = 41100 + Math.floor(Math.random() * 90);
  const env = Object.assign({}, process.env, { PORT: String(puerto), DATOS_DIR: datos, HORA_CIERRE: '24', HORA_APERTURA: '0', ADMIN_USER: 'admin', ADMIN_PASS: 'clave-de-prueba', APS_API_BASE: 'http://127.0.0.1:' + aps.address().port, PRUEBA_SESION: '1' });
  delete env.GH_TOKEN; delete env.GH_REPO;
  const envoltorio = path.join(process.cwd(), '_srv-prueba-v389.js');
  fs.writeFileSync(envoltorio, leer('server.js').replace("const API_BASE = 'https://developer.api.autodesk.com';", "const API_BASE = process.env.APS_API_BASE || 'https://developer.api.autodesk.com';"));
  const pr = cp.spawn(process.execPath, [envoltorio], { env, cwd: process.cwd() }); let log = ''; pr.stdout.on('data', t => { log += t; }); pr.stderr.on('data', t => { log += t; });
  const vivo = () => new Promise((res3) => { const q = http.get({ host: '127.0.0.1', port: puerto, path: '/acceso', timeout: 5000 }, (x) => { x.resume(); res3(x.statusCode === 200); }); q.on('error', () => res3(false)); });
  let listo = false; for (let i = 0; i < 60 && !listo; i++) { await new Promise(r0 => setTimeout(r0, 500)); listo = await vivo(); }
  ok(listo, 'el servidor arranca'); if (!listo) console.log(log.slice(-1500));
  const tres = threeMin();
  if (!tres) { console.log('FALTA three.js r71 para la biblioteca de mentira (sin red a npm)'); fallos++; }
  let R = null;
  if (listo && tres) {
    const libRuta = path.join(datos, 'viewer3D.min.js'); fs.writeFileSync(libRuta, tres + '\n;\n' + VISOR_FALSO);
    const sesion = JSON.stringify({ project: '100017-E.S. SECHURA', docs: [{ id: IFED, name: '100017-CNSG001-131-ZZ-MD-BM-100001.nwd', urn: b64(VFED), project: '100017-E.S. SECHURA', proj: 'b.p1' }],
      nav: { hub: 'b.h1', project: 'b.p1', projectName: '100017-E.S. SECHURA' } });
    fs.writeFileSync(path.join(datos, 'conf.json'), JSON.stringify({ B: 'http://127.0.0.1:' + puerto, LIB: libRuta, SES: sesion, CAP: process.env.V389_CAPTURAS || '' }));
    fs.writeFileSync(path.join(datos, 'v.py'), String.raw`from playwright.sync_api import sync_playwright
import json,sys,time
C=json.load(open(sys.argv[1])); B=C["B"]; LIB=open(C["LIB"]).read(); CAP=C.get("CAP") or ""
R={"err":[],"consola":[]}
def espera(pg, js, ms):
  t0=time.time()
  while time.time()-t0 < ms/1000.0:
    try:
      if pg.evaluate(js): return round(time.time()-t0, 2)
    except Exception: pass
    pg.wait_for_timeout(100)
  return None
def foto(pg, nombre):
  if CAP:
    try: pg.screenshot(path=CAP+"/"+nombre)
    except Exception as x: R["err"].append("foto: "+str(x)[:120])
ESTADO=r"""() => { const G = __inmersivo.INM.choques; return G ? { estado: G.estado, n: G.n, celdas: G.celdas, nx: G.nx, ny: G.ny, nz: G.nz, cs: G.cs, entradas: G.entradas, enormes: (G.enormes || []).length, ms: G.ms, prueba: G.prueba || null,
  consultas: G.consultas, respaldos: G.respaldos, reusada: G.reusada || 0, motivo: G.motivo || '', lista: !!G.lista, texto: __inmersivo.viChoquesTexto() } : null; }"""
# 400 rayos al azar dentro del edificio (origen, direccion en 3D, largo de 0,3 a 40 m): con lo cercano y con todo el modelo
AZAR=r"""() => { let s = 12345; const rnd = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
  const V = __inmersivo, out = { n: 0, iguales: 0, choques: 0, distintos: [], mallasCerca: 0, mallasTodo: 0 };
  for (let i = 0; i < 400; i++) {
    const o = { x: 18 + rnd() * 34, y: 6 + rnd() * 26, z: -0.2 + rnd() * 7.6 };
    let dx = rnd() * 2 - 1, dy = rnd() * 2 - 1, dz = (rnd() * 2 - 1) * (i % 3 === 0 ? 1 : 0.3); const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l;
    const max = 0.3 + rnd() * 39.7, d = { x: dx, y: dy, z: dz }, ign = i % 2 ? V.INM.ignora : null;
    const m0 = __visorFalso.mallasProbadas || 0; const a = V.viRayo(o, d, max, ign, 'cerca'); const m1 = __visorFalso.mallasProbadas || 0;
    const b = V.viRayo(o, d, max, ign, 'todo'); const m2 = __visorFalso.mallasProbadas || 0;
    out.mallasCerca += m1 - m0; out.mallasTodo += m2 - m1; out.n++;
    if ((a == null && b == null) || (a && b && Math.abs(a.dist - b.dist) < 1e-6)) { out.iguales++; if (a) out.choques++; } else if (out.distintos.length < 5) out.distintos.push([o, d, max, a && a.dist, b && b.dist]);
  }
  return out; }"""
# un recorrido entero (500 pasos: adelante, girando, corriendo, saltando) desde la entrada, con lo cercano y con todo el modelo
RECORRIDO=r"""() => { const V = __inmersivo, I = V.INM, cfg = Object.assign({}, V.VI_CFG, { ojos: I.ojos });
  const corre = (modo) => { let e = Object.assign({}, I.e); const tray = []; const rayo = (o, d, max) => { const r = V.viRayo(o, d, max, d.z === 0 ? I.ignora : null, modo); return r ? r.dist : null; };
    for (let i = 0; i < 500; i++) { const k = { ad: i < 380, at: i >= 440, iz: i >= 380 && i < 410, de: i >= 410 && i < 440, gi: i % 97 < 6, gd: i % 131 < 4, correr: i > 200 && i < 260, saltar: i === 150 || i === 300, vel: 1, dyaw: 0, dpitch: 0 };
      e = V.viPaso(e, k, 1 / 30, rayo, 1, cfg); tray.push([e.x, e.y, e.z]); }
    return tray; };
  const a = corre('cerca'), b = corre('todo'); let dif = 0; for (let i = 0; i < a.length; i++) dif = Math.max(dif, Math.abs(a[i][0] - b[i][0]), Math.abs(a[i][1] - b[i][1]), Math.abs(a[i][2] - b[i][2]));
  const ex = a[a.length - 1], ys = a.map(p => p[1]); return { pasos: a.length, dif, fin: ex, yMax: Math.max.apply(null, ys), zMax: Math.max.apply(null, a.map(p => p[2])) }; }"""
DIAGW=r"""() => { const w = document.getElementById('viDiag'), T = (x) => (x && x.innerText || '').replace(/\s+/g, ' ').trim(), V = __inmersivo.INM;
  return { vis: !w.classList.contains('hidden'), filas: [...w.querySelectorAll('.vi-dg-tabla tr')].map(tr => [T(tr.children[0]), T(tr.children[1])]), res: [...w.querySelectorAll('.vi-dg-res tbody tr')].map(tr => [...tr.children].map(T)),
    ch: [...w.querySelectorAll('.vi-dg-ch tr')].map(tr => [...tr.children].map(T)), ver: [...w.querySelectorAll('.vi-dg-ver p')].map(T), prog: T(w.querySelector('.vi-dg-prog')), diag: !!V.diag, aviso: document.querySelector('#viHud .vi-aviso').innerText }; }"""
with sync_playwright() as p:
  b=p.chromium.launch(); ctx=b.new_context(viewport={"width":1280,"height":720})
  ctx.add_init_script("window.__visorFalsoOpciones = { edificio: true, mobiliario: true, progresivo: true };")
  ctx.route("**/lmv/**", lambda rt: rt.fulfill(status=200, content_type=("text/css" if rt.request.url.endswith(".css") else "application/javascript"), body=("" if rt.request.url.endswith(".css") else LIB)))
  ctx.route("https://cdnjs.cloudflare.com/**", lambda rt: rt.fulfill(status=200, content_type="application/javascript", body="/* sin red */"))
  ctx.route("**/api/contenido/**", lambda rt: rt.fulfill(status=200, content_type="application/json", body='{"fichas":{}}'))
  ctx.route("**/api/habla", lambda rt: rt.fulfill(status=200, content_type="application/json", body='{"audio":"","mime":"audio/wav"}'))
  ctx.request.post(B+"/api/acceso/admin", data={"usuario":"admin","clave":"clave-de-prueba"})
  ctx.request.post(B+"/api/__prueba/sesion-autodesk", data={"token":"tk-prueba","nombre":"Erick","portal":True})
  try: ctx.grant_permissions(["clipboard-read","clipboard-write"], origin=B)
  except Exception: pass
  pg=ctx.new_page()
  pg.on("pageerror", lambda x: R["err"].append(str(x)[:300]))
  pg.on("console", lambda m: R["consola"].append(m.text[:200]) if m.type in ("error","warning") else None)
  def entra():
    try: pg.click("#btnInmersivo", timeout=8000)
    except Exception:
      R["clicDiag"]=pg.evaluate("""() => { const b = document.getElementById('btnInmersivo').getBoundingClientRect(), h = document.getElementById('top').getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2, el = document.elementFromPoint(x, y);
        return { b: [b.left, b.top, b.width, b.height], h: [h.left, h.top, h.width, h.height], el: el && (el.tagName + '#' + el.id + '.' + el.className), padres: (() => { const a = []; let e = el; while (e && a.length < 6) { a.push(e.tagName + '#' + e.id + '.' + String(e.className).slice(0, 40)); e = e.parentElement; } return a; })(),
          vh: innerHeight, vw: innerWidth, sy: scrollY, fs: !!document.fullscreenElement, bloqueo: document.pointerLockElement && document.pointerLockElement.id, todos: document.elementsFromPoint(x, y).slice(0, 5).map(e => e.tagName + '#' + e.id), cls: document.documentElement.className, abiertos: [...document.querySelectorAll('#top .abierto, #top [aria-expanded=true], #top .open')].map(e => e.id || e.className) }; }""")
      foto(pg, "v1.388-clic-fallido.png")
      pg.evaluate("() => { window.__blancos = []; addEventListener('pointerdown', (e) => window.__blancos.push(e.target.tagName + '#' + e.target.id), true); }")
      bb=pg.evaluate("() => { const b = document.getElementById('btnInmersivo').getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; }")
      pg.mouse.click(bb[0], bb[1]); pg.wait_for_timeout(500)
      R["clicDiag"]["blancos"]=pg.evaluate("() => window.__blancos")
      R["clicDiag"]["faseTrasClic"]=pg.evaluate("() => __inmersivo.INM.fase")
      raise
    t=espera(pg, "() => __inmersivo.INM.fase === 'juego'", 30000)
    pg.keyboard.press("Space"); pg.wait_for_timeout(300)
    return t
  def sale():
    pg.evaluate("() => __inmersivo.viSale()")
    espera(pg, "() => !document.fullscreenElement", 5000); pg.wait_for_timeout(900)   # (como en las otras baterias: que termine de salir de pantalla completa)
  try:
    pg.goto(B+"/acceso"); pg.evaluate("s => { localStorage.setItem('visor_session', s); localStorage.setItem('visor-inmersivo-graficos', JSON.stringify({ modo: 'bueno', det: {} })); localStorage.setItem('visor-inmersivo-pregunta-planos', 'no'); }", C["SES"])
    pg.goto(B+"/?entrar=1&interfaz=nueva")
    R["tIndice"]=espera(pg, "() => typeof props !== 'undefined' && props.byParam && props.byParam.get(CANON_PREFIX + 'Nivel') && !indiceEnMarcha && models.length > 0 && typeof allRooms !== 'undefined' && allRooms.length >= 4", 90000)
    pg.wait_for_timeout(1500)
    # ---------------- a) un modelo liviano (como siempre): con todo el modelo ----------------
    R["tJuego"]=entra(); pg.wait_for_timeout(800)
    R["liviano"]=pg.evaluate(ESTADO); r0=pg.evaluate("() => __visorFalso.rayosConIds || 0")
    pg.keyboard.down("w"); pg.wait_for_timeout(700); pg.keyboard.up("w")
    R["livianoIds"]=pg.evaluate("() => __visorFalso.rayosConIds || 0")-r0
    pg.evaluate("() => __inmersivo.viMenu(true)"); pg.wait_for_timeout(200)
    R["livianoPausa"]=pg.evaluate("() => document.querySelector('#viMenu .vi-menu-info').innerText")
    pg.evaluate("() => __inmersivo.viMenu(false)")
    sale()
    # ---------------- b) como si fuera pesado (desde 0 piezas): la cuadricula y su autoprueba ----------------
    pg.evaluate("() => { __inmersivo.VI_CHOQUES.desde = 0; }")
    R["tJuego2"]=entra()
    R["tListo"]=espera(pg, "() => __inmersivo.INM.choques && __inmersivo.INM.choques.estado === 'listo'", 15000)
    R["grilla"]=pg.evaluate(ESTADO)
    R["piezas"]=pg.evaluate("() => models[0].getFragmentList().getCount()")
    # ---------------- c) los MISMOS choques ----------------
    R["azar"]=pg.evaluate(AZAR)
    R["recorrido"]=pg.evaluate(RECORRIDO)
    # ---------------- d) caminar de verdad: la puerta, el mostrador ----------------
    i0=pg.evaluate("() => __visorFalso.rayosConIds || 0")
    pg.keyboard.down("w")
    R["tPuerta"]=espera(pg, "() => __inmersivo.INM.abiertas.size > 0", 30000)
    R["tMostrador"]=espera(pg, "() => __inmersivo.INM.e.y > 12 && __inmersivo.INM.e.bloqueado", 40000)
    pg.keyboard.up("w"); pg.wait_for_timeout(300)
    R["mostrador"]=pg.evaluate("() => { const e = __inmersivo.INM.e; return { x: e.x, y: e.y, z: e.z, ids: __visorFalso.rayosConIds || 0, amb: __inmersivo.INM.amb && __inmersivo.INM.amb.num }; }")
    R["mostrador"]["usoIds"]=R["mostrador"]["ids"]-i0
    # lo oculto no choca: el mostrador oculto deja pasar
    R["oculto"]=pg.evaluate(r"""() => { const V = __inmersivo, e = V.INM.e, o = { x: e.x, y: e.y, z: e.z + 0.9 }, d = { x: 0, y: 1, z: 0 };
      const id = [...models[0].getInstanceTree().d.nodos].find(([k, x]) => /^Mostrador de recepci/.test(x.nombre))[0];
      const antes = V.viRayo(o, d, 3, null, 'cerca'); viewer.hide(id, models[0]); const ocultoC = V.viRayo(o, d, 3, null, 'cerca'), ocultoT = V.viRayo(o, d, 3, null, 'todo'); viewer.show(id, models[0]);
      const despues = V.viRayo(o, d, 3, null, 'cerca'); return { antes: antes && antes.dist, ocultoC: ocultoC && ocultoC.dist, ocultoT: ocultoT && ocultoT.dist, despues: despues && despues.dist }; }""")
    # la escalera al segundo nivel
    pg.evaluate("() => { const V = __inmersivo.INM; Object.assign(V.e, { x: 23, y: 18.4, z: 0.15, vz: 0, suelo: true, yaw: Math.PI / 2, pitch: 0 }); }")
    pg.keyboard.down("w"); R["tEscalera"]=espera(pg, "() => __inmersivo.INM.e.z > 3.6 && __inmersivo.INM.e.y > 25", 50000); pg.keyboard.up("w")
    R["escalera"]=pg.evaluate("() => { const e = __inmersivo.INM.e; return { y: e.y, z: e.z }; }")
    # un rayo largo con pocas celdas permitidas: el metodo de siempre (respaldo), mismo resultado
    R["largo"]=pg.evaluate(r"""() => { const V = __inmersivo, G = V.INM.choques, r0 = G.respaldos; V.VI_CHOQUES.maxCeldasRayo = 4;
      const o = { x: 21, y: 12, z: 1 }, d = { x: 1, y: 0, z: 0 }, a = V.viRayo(o, d, 30, null), b = V.viRayo(o, d, 30, null, 'todo'); V.VI_CHOQUES.maxCeldasRayo = 3000;
      return { respaldos: G.respaldos - r0, a: a && a.dist, b: b && b.dist }; }""")
    pg.evaluate("() => __inmersivo.viMenu(true)"); pg.wait_for_timeout(200)
    R["pesadoPausa"]=pg.evaluate("() => document.querySelector('#viMenu .vi-menu-info').innerText")
    pg.evaluate("() => __inmersivo.viMenu(false)")
    # ---------------- e) volver a entrar: la cuadricula se reusa ----------------
    g1=pg.evaluate("() => { window.__G1 = __inmersivo.INM.choques; return true; }")
    sale(); entra(); pg.wait_for_timeout(500)
    R["reusa"]=pg.evaluate("() => ({ misma: __inmersivo.INM.choques === window.__G1, estado: __inmersivo.INM.choques.estado, reusada: __inmersivo.INM.choques.reusada || 0 })")
    # ---------------- el raton no queda atrapado: salir justo cuando el navegador concede el raton ----------------
    R["raton"]=pg.evaluate("""async () => { const V = __inmersivo, v = document.getElementById('viewer'), espera = (ms) => new Promise(r => setTimeout(r, ms));
      if (document.pointerLockElement) { document.exitPointerLock(); await espera(300); }
      V.viBloquea(); V.viSale(); await espera(800);
      const tras = document.pointerLockElement ? document.pointerLockElement.id : null;
      let concede = false; try { const p = v.requestPointerLock(); if (p && p.then) await p.catch(() => {}); await espera(300); concede = document.pointerLockElement === v; document.exitPointerLock(); await espera(300); } catch (e) {}
      return { tras, concede, activo: V.INM.activo }; }""")
    espera(pg, "() => !document.fullscreenElement", 5000); pg.wait_for_timeout(900)
    # ---------------- f) la autoprueba: un visor que no respetara la lista de elementos -> se apaga lo cercano ----------------
    pg.evaluate("() => { __visorFalso.dbIdsMal = true; __inmersivo.INM.choques = null; }")
    entra()
    R["tApagado"]=espera(pg, "() => __inmersivo.INM.choques && __inmersivo.INM.choques.estado === 'apagado'", 15000)
    R["apagado"]=pg.evaluate(ESTADO)
    a0=pg.evaluate("() => __visorFalso.rayosConIds || 0")
    pg.keyboard.down("w"); pg.wait_for_timeout(600); pg.keyboard.up("w")
    R["apagadoIds"]=pg.evaluate("() => __visorFalso.rayosConIds || 0")-a0
    R["apagadoRayo"]=pg.evaluate("() => { const e = __inmersivo.INM.e, r = __inmersivo.viRayo({ x: e.x, y: e.y, z: e.z + 0.3 }, { x: 0, y: 0, z: -1 }, 2, null); return r && r.dist; }")
    sale()
    pg.evaluate("() => { __visorFalso.dbIdsMal = false; __inmersivo.INM.choques = null; }")
    # ---------------- g) el diagnostico: un cuadro de 1,8 s no lo cancela; mide los choques ----------------
    entra()
    espera(pg, "() => __inmersivo.INM.choques && __inmersivo.INM.choques.estado === 'listo'", 15000)
    pg.evaluate("() => { __inmersivo.VI_DIAG.seg = 1.2; __inmersivo.VI_DIAG.asienta = 300; __inmersivo.viDiagAbre(); }"); pg.wait_for_timeout(200)
    pg.click('#viDiag [data-vi="diag-prueba"]')
    espera(pg, "() => __inmersivo.INM.diag && __inmersivo.INM.diag.gira && __inmersivo.INM.diag.durs.length > 3", 10000)
    pg.evaluate("() => { requestAnimationFrame(() => { const t = performance.now(); while (performance.now() - t < 1800) {} }); }")   # un cuadro de 1,8 s (como en un modelo pesado)
    pg.wait_for_timeout(2500)
    R["sigue"]=pg.evaluate("() => ({ diag: !!__inmersivo.INM.diag, i: __inmersivo.INM.diag && __inmersivo.INM.diag.i })")
    R["tFin"]=espera(pg, "() => !__inmersivo.INM.diag", 40000)
    pg.wait_for_timeout(300)
    R["fin"]=pg.evaluate(DIAGW)
    R["diagRes"]=pg.evaluate("() => { const D = __inmersivo.INM.diagRes; return D ? { res: D.res, lineas: D.lineas, choques: D.choques } : null; }")
    foto(pg, "v1.388-diagnostico-choques.png")
    pg.click('#viDiag [data-vi="diag-copia"]'); pg.wait_for_timeout(300)
    R["copia"]=pg.evaluate("() => __inmersivo.INM.diagCopiado || ''")
    # cambiar de pestana (la pagina deja de verse): cancela
    pg.click('#viDiag [data-vi="diag-prueba"]')
    espera(pg, "() => __inmersivo.INM.diag && __inmersivo.INM.diag.gira", 8000)
    pg.evaluate("() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); }")
    pg.wait_for_timeout(300)
    R["oculta"]=pg.evaluate(DIAGW)
    pg.evaluate("() => { delete document.hidden; delete document.visibilityState; }")
    sale()
  except Exception as x:
    R["excepcion"]=str(x)[:4000]
    try: R["estado"]=pg.evaluate("() => ({ fase: __inmersivo.INM.fase, choques: __inmersivo.INM.choques && __inmersivo.INM.choques.estado, diag: !!__inmersivo.INM.diag })")
    except Exception: pass
  b.close()
print(json.dumps(R, default=str))
`);
    const corre = (args, ms) => new Promise((res4) => { const h = cp.spawn('python3', args); let o = '', e2 = ''; h.stdout.on('data', t => { o += t; }); h.stderr.on('data', t => { e2 += t; }); const t = setTimeout(() => { h.kill(); }, ms); h.on('close', () => { clearTimeout(t); res4({ o, e: e2 }); }); });
    const sal = await corre([path.join(datos, 'v.py'), path.join(datos, 'conf.json')], 900000);
    try { R = JSON.parse(sal.o.trim().split('\n').pop()); } catch (e) { console.log(sal.o.slice(-1500) + sal.e.slice(-3000)); }
  }
  if (R) {
    if (process.env.V389_DEBUG) console.log(JSON.stringify(R, null, 1).slice(0, 30000));
    ok(R.tIndice != null, 'el visor abre el federado (el edificio de dos niveles con su mobiliario) y arma su indice');
    if (R.excepcion) ok(false, 'la prueba en el navegador se corto: ' + R.excepcion.slice(0, process.env.V389_DEBUG ? 4000 : 300) + ' ' + JSON.stringify(R.estado || {}));
    console.log('   a) Un modelo liviano');
    const Li = R.liviano || {};
    ok(R.tJuego != null && Li.estado === 'no' && Li.n > 0 && R.livianoIds === 0 && /Choques: con todo el modelo \(es liviano: \d+ piezas\)\./.test(R.livianoPausa || ''),
       'en un modelo liviano (' + Li.n + ' piezas) todo sigue como siempre: los choques con todo el modelo (y la Pausa lo dice)');
    console.log('   b) La cuadricula (como si fuera pesado)');
    const Gr = R.grilla || {}, Pr = Gr.prueba || {};
    ok(R.tListo != null && Gr.estado === 'listo' && Gr.n === R.piezas && Gr.celdas === Gr.nx * Gr.ny * Gr.nz && Gr.entradas >= Gr.n * 0.5 && Gr.lista && cerca(Gr.cs, 2, 1e-9),
       'al entrar se arma la CUADRICULA del modelo: ' + Gr.n + ' piezas en ' + Gr.celdas + ' celdas de 2 x 2 x 2,5 m (' + Gr.entradas + ' entradas, ' + Gr.enormes + ' piezas enormes), en ' + Gr.ms + ' ms');
    ok(Pr.n === 16 && Pr.iguales === 16, '   y antes de usarla se COMPRUEBA: los rayos de prueba alrededor del personaje dan lo mismo que con todo el modelo (' + Pr.iguales + ' de ' + Pr.n + ')');
    console.log('   c) Los MISMOS choques');
    const Az = R.azar || {}, Rc = R.recorrido || {};
    ok(Az.n === 400 && Az.iguales === 400 && Az.choques > 80, '400 rayos al azar dentro del edificio (en 3D, de 0,3 a 40 m): el MISMO resultado con lo cercano y con todo el modelo (' + Az.iguales + ' de 400; ' + Az.choques + ' chocan)' + (Az.distintos && Az.distintos.length ? ' ' + JSON.stringify(Az.distintos).slice(0, 300) : ''));
    ok(Az.mallasCerca > 0 && Az.mallasTodo > Az.mallasCerca * 3, '   …mirando mucho menos: ' + Az.mallasCerca + ' piezas probadas con lo cercano contra ' + Az.mallasTodo + ' con todo el modelo (' + Math.round(Az.mallasTodo / Math.max(1, Az.mallasCerca)) + ' veces menos; en un modelo de millones de piezas la diferencia es mucho mayor)');
    ok(Rc.pasos === 500 && Rc.dif === 0 && Rc.yMax > 11, 'un RECORRIDO entero de 500 pasos (andar, girar, correr, saltar, chocar) da EXACTAMENTE la misma trayectoria con lo cercano y con todo el modelo (diferencia: ' + Rc.dif + ')');
    console.log('   d) Caminar de verdad');
    const Mo = R.mostrador || {}, Oc = R.oculto || {}, Es = R.escalera || {}, Lg = R.largo || {};
    ok(R.tPuerta != null && R.tMostrador != null && cerca(Mo.y, 13.7, 0.1) && cerca(Mo.z, 0.15, 0.01) && Mo.usoIds > 0 && Mo.amb === '101',
       'caminando con lo cercano: la puerta se abre, se sube el escalon de la losa (z=' + (Mo.z || 0).toFixed(2) + ') y el MOSTRADOR frena a 30 cm (y=' + (Mo.y || 0).toFixed(2) + '), como siempre');
    ok(cerca(Oc.antes, 0.3, 0.05) && Oc.ocultoC === Oc.ocultoT && (Oc.ocultoC == null || Oc.ocultoC > 1) && cerca(Oc.despues, Oc.antes, 1e-9), '   lo OCULTO no choca (el mostrador, a ' + Oc.antes + ' m, oculto deja pasar el rayo: ' + Oc.ocultoC + ', igual que con todo el modelo: ' + Oc.ocultoT + ') y al mostrarlo vuelve a frenar (' + Oc.despues + ' m)');
    ok(R.tEscalera != null && Es.z > 3.6 && Es.y > 25, '   la ESCALERA lleva al segundo nivel (z=' + (Es.z || 0).toFixed(2) + ')');
    ok(Lg.respaldos === 1 && Lg.a === Lg.b, '   un rayo que cruza demasiadas celdas usa el metodo de siempre (mismo resultado)');
    ok(/Choques: en este modelo pesado \(\d+ piezas\) el personaje solo comprueba lo que tiene cerca, como en los juegos de mundo abierto \(preparado en [\d.]+ s\)\./.test(R.pesadoPausa || ''),
       '   la Pausa lo dice: "' + ((R.pesadoPausa || '').match(/Choques: [^\n]*/) || [''])[0] + '"');
    const Ru = R.reusa || {};
    ok(Ru.misma && Ru.estado === 'listo' && Ru.reusada >= 1, 'al volver a entrar con los mismos modelos, la cuadricula se REUSA (no se arma otra vez)');
    const Ra = R.raton || {};
    ok(Ra.activo === false && Ra.tras === null && Ra.concede === true, '   y si se sale justo cuando el navegador concede el raton, el raton se SUELTA (antes quedaba atrapado en la vista 3D y no se podia hacer clic en nada hasta pulsar Esc)' + (Ra.concede ? '' : ' [el navegador no concedio el raton: la prueba no dice nada]'));
    console.log('   e) La autoprueba');
    const Ap = R.apagado || {};
    ok(R.tApagado != null && Ap.estado === 'apagado' && /^la autoprueba no coincidió con el método de siempre \(\d+ de 16 rayos\)$/.test(Ap.motivo) && !Ap.lista && R.apagadoIds === 0 && R.apagadoRayo != null,
       'si el visor de Autodesk no respetara la lista de elementos, la autoprueba lo detecta: lo cercano se APAGA y se sigue con todo el modelo (' + Ap.motivo + ')');
    console.log('   f) El diagnostico de fluidez');
    const Si = R.sigue || {}, Fi = R.fin || {}, Dr = R.diagRes || {}, Ch = Dr.choques || {}, Lv = Dr.lineas || [];
    ok(Si.diag === true && R.tFin != null && (Dr.res || []).length === 4 && (Dr.res || []).every(x => x.n >= 5) && (Dr.res || []).some(x => x.p95 >= 1700 || x.fps < 30),
       'un cuadro de 1,8 s ya NO cancela la prueba (antes, mas de 1,5 s la cortaba): termina sus 4 vueltas y lo cuenta');
    ok(Ch.activo === true && Ch.n === 10 && Ch.iguales === 10 && Ch.cerca > 0 && Ch.todo > 0 && JSON.stringify((Fi.ch || []).map(f => String(f[0]).toLowerCase())) === JSON.stringify(['choques al caminar (un paso: 10 rayos)', 'solo con lo cercano', 'con todo el modelo', 'mismos resultados']) && (Fi.ch[3] || [])[1] === '10 de 10 rayos',
       'al final mide los CHOQUES AL CAMINAR (los rayos de un paso): ' + (Fi.ch || []).slice(1).map(f => f.join(': ')).join(' · '));
    ok(Lv.some(t => /^Choques al caminar: [\d.]+ ms por paso solo con lo cercano; con todo el modelo serían [\d.]+ ms.*Mismos resultados en 10 de 10 rayos\.$/.test(t)) && JSON.stringify(Fi.ver) === JSON.stringify(Lv) && /\nChoques al caminar \(un paso: 10 rayos\)\nSolo con lo cercano\t[\d.]+ ms\nCon todo el modelo\t[\d.]+ ms\nMismos resultados\t10 de 10\n/.test(R.copia || ''),
       '   y lo dice en el veredicto y en "Copiar resultados"');
    const Ot = R.oculta || {};
    ok(Ot.diag === false && /^Prueba cancelada: cambiaste de ventana o de pestaña\. Todo volvió a como estaba\.$/.test(Ot.aviso || ''), 'cambiar de ventana o de pestaña SI la cancela (ahi no se puede medir): "' + Ot.aviso + '"');
    ok(!(R.err || []).length, 'sin errores de JavaScript' + ((R.err || []).length ? ': ' + R.err.join(' | ').slice(0, 300) : ''));
    const avisos = (R.consola || []).filter(t => /inmersivo/.test(t) && !/choques con lo cercano apagados: la autoprueba/.test(t));
    ok(!avisos.length, 'y sin avisos del modo inmersivo en la consola (salvo el de la autoprueba provocada)' + (avisos.length ? ': ' + avisos.join(' | ').slice(0, 300) : ''));
  } else if (listo && tres) ok(false, 'el visor corre en el navegador');
  pr.kill(); aps.close(); try { fs.unlinkSync(envoltorio); } catch (e) {}
  fs.rmSync(datos, { recursive: true, force: true });
  if (fallos) { console.log('\n== ' + fallos + ' FALLOS =='); process.exit(1); }
  console.log('\n== v1.388 EN ORDEN ==');
})();
