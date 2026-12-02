/*
 * BATERIA v1.400 — UN MODELO ATASCADO YA NO FRENA LA PRUEBA DE CAPACIDAD.
 *
 * Lo que mando Erick con la v1.399 (La Caleta, 27 modelos): en la ronda A y en la B cargaron 7 modelos sin caerse (2,12
 * GB de archivos, 190 MB de geometria) y el 8.o («...CIV-E3-000001.rvt») "se atoro": en 15 min llegaron 79 KB de sus
 * 8.079 piezas, y la prueba lo espero entero; el 7.o («...ARQ-E3-010000.rvt», 798 MB) cargo con 0 piezas; y la ronda C
 * decia «de 0 a ∞ m». Aqui:
 *   1. El codigo.
 *   2. Unidad: la caja valida (la regla de cajaLista del visor) y de donde salia el ∞; el detalle de cada fila; el
 *      resumen con los atascados y los vacios; lo que dice «Probarlo solo».
 *   3. El servidor REAL, un Autodesk de mentira como el de verdad y el visor de prueba con un modelo que se ATASCA (le
 *      llega un poco de geometria y nada mas) y uno VACIO (0 piezas, su caja vacia invertida en +-1,8e308):
 *      V1 el atascado se anota a los pocos segundos sin avance, se quita y se sigue; el vacio se anota y se quita; la
 *         franja de la C ya no dice ∞; los avisos de la consola quedan en la ronda; «Copiar resultados» lo trae todo;
 *      V2 «Probarlo solo» con el atascado: solo, tambien se atasca -> "es ese modelo";
 *      V3 uno que solo se atasca con otros cargados: solo, carga -> "fue lo que se habia cargado antes";
 *      V4 dos atascados seguidos: la ronda para sola;
 *      V5 «Detener» con un modelo atascado: para en el acto (y mientras, la fila dice cuanto lleva sin avanzar);
 *      (lo que pidio la revision independiente:)
 *      V6 uno que tarda MAS que el tope sin avance pero no deja de llegarle geometria NO se da por atascado; uno que avanza y
 *         a mitad se para, si; el aviso de DIBUJO (mover la camara) no cuenta como avance; el registro del visor de Autodesk
 *         queda anotado una vez (con ×2 si lo dice dos veces);
 *      V7 uno cuya raiz nunca llega: se deja de esperar y se sigue;
 *      V8 «Detener» mientras llega la base de propiedades (ronda A);
 *      V9 «Detener» antes de que llegue la raiz.
 * (El tiempo sin avance que da un modelo por atascado es 2 min; aqui se acorta con window.__capParadoMs.)
 */
const fs = require('fs'), cp = require('child_process'), os = require('os'), path = require('path'), http = require('http'), vm = require('vm');
const { VISOR_FALSO, threeMin, b64 } = require('./pruebas-datos/autodesk-de-mentira');
let fallos = 0;
const ok = (c, m) => { if (c) console.log('  OK  ' + m); else { console.log('FALLO ' + m); fallos++; } };
const leer = (f) => fs.readFileSync(f, 'utf8');
const MB = 1048576;

(async () => {
  console.log('--- 1. El codigo ---');
  const cap = leer('public/js/capacidad.js'), pag = leer('public/capacidad.html'), idx = leer('public/index.html'), fal = leer('pruebas-datos/autodesk-de-mentira.js');
  const capCodigo = cap.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/[^\n]*/g, '$1');
  ok(capCodigo.includes('const PARADO_MS = 120000;') && capCodigo.includes('const SEGUIDOS_MAX = 2;') && capCodigo.includes("if (ahora - tUlt > paradoMs()) return ok('atascado');") &&
     capCodigo.includes("if (f !== firma || (D && D.hidden)) { firma = f; tUlt = ahora; }") && capCodigo.includes("if (detener) return ok('detenido');") &&
     capCodigo.includes("reloj = setInterval(() => { if (detener) listo('detenido'); }, 500);") && capCodigo.includes("if (++seguidos >= SEGUIDOS_MAX) fin = 'atascada';"),
     'capacidad.js: un modelo que en 2 min no avanza nada (ni el % de Autodesk, ni sus piezas, ni su geometria; en segundo plano no cuenta) se da por atascado; con 2 seguidos la ronda para; «Detener» corta la espera de la geometria y de la base de propiedades');
  ok(capCodigo.includes('try { viewer.impl.unloadModel(m); } catch (e) { try { viewer.unloadModel(m); } catch (e2) {} }') &&
     leer('public/js/app.js').includes('  try { viewer.impl.unloadModel(m); }\n  catch (e) { try { viewer.unloadModel(m); } catch (e2) {} }') &&
     capCodigo.includes("if (!fila.piezas && fila.estado !== 'detenido' && r.tipo !== 'C') {") &&
     capCodigo.includes("viewer.addEventListener(Autodesk.Viewing.PROGRESS_UPDATE_EVENT, (ev) => {"),
     'capacidad.js: el atascado y el que viene sin geometria se quitan por el MISMO camino que "Quitar modelo" del visor (descargaModeloVisor); el avance sale del aviso de progreso del visor de Autodesk (el mismo que ensena la cifra del visor)');
  ok(capCodigo.includes('function cajaValida(b) {') && capCodigo.includes('for (const m of W.models) { const b = cajaDe(m); if (b) ps.push(b.min, b.max); }') &&
     leer('public/js/app.js').includes('b.max.x >= b.min.x && b.max.y >= b.min.y && b.max.z >= b.min.z;'),
     'capacidad.js: la caja de cada modelo se usa solo si es valida (finita y no invertida: la regla de cajaLista del visor)');
  ok(pag.includes('Si un modelo se atasca (2 minutos sin que le llegue nada), se anota, se quita y se sigue con el siguiente') && pag.includes('title="Se detiene en el acto (el modelo que estaba cargando queda anotado)"') &&
     /js\/capacidad\.js\?v=545/.test(pag) && /js\/app\.js\?v=545/.test(idx) && !/\?v=473/.test(idx + pag),
     'capacidad.html: lo que hace con un modelo atascado, a la vista; «Detener» en el acto; token de cache 471');
  ok(fal.includes('tiene(OPC.atascado) && !(+OPC.atascaSiHay > 0 && this._modelos.length < +OPC.atascaSiHay)') && fal.includes('return { nodos, raiz, prueba: true, vacia: !!mp.vacia };'),
     'el visor de prueba sabe atascar un modelo (siempre, o solo con otros cargados) y traer uno vacio (con su caja vacia invertida)');

  console.log('--- 2. Unidad ---');
  const U = { console, atob: (s) => Buffer.from(s, 'base64').toString('latin1') };
  U.window = U;
  vm.createContext(U);
  vm.runInContext(leer('public/js/memoria.js'), U);
  vm.runInContext(cap, U);
  const rf = require('./reporte-forma');
  vm.runInContext(rf.fuentesComunes(['cajaDePuntos']) + '\nthis.cajaDePuntos = cajaDePuntos;', U);
  const K = U.capacidad;
  const MAX = 1.7976931348623157e308;
  const vacia = { min: { x: MAX, y: MAX, z: MAX }, max: { x: -MAX, y: -MAX, z: -MAX } }, buena = { min: { x: -40, y: -20, z: 0.1 }, max: { x: 41, y: 17, z: 11 } };
  const antes = U.cajaDePuntos([buena.min, buena.max, vacia.min, vacia.max]);   // lo que hacia la v1.399 (la vacia pasaba el filtro)
  const ahora = U.cajaDePuntos([buena].concat([vacia].filter(K.cajaValida)).reduce((a, b) => a.concat([b.min, b.max]), []));
  ok(!K.cajaValida(vacia) && K.cajaValida(buena) && !K.cajaValida(null) && !K.cajaValida({ min: { x: 0, y: 0, z: NaN }, max: { x: 1, y: 1, z: 1 } }) &&
     (antes.max.z - antes.min.z) === Infinity && cerca(ahora.max.z - ahora.min.z, 10.9),
     'DE DONDE SALIA EL ∞: una caja vacia llega invertida y con +-1,8e308; tomada como dos puntos (lo que hacia la v1.399), la altura da ∞; con la regla del visor (finita y no invertida) se deja fuera y la altura es la de verdad (10,9 m)');
  const f1 = { estado: 'atascado', vista: 'ARQ_VISTA PUBLICADA', formato: 'SVF2', compartidas: false, dist: 9405123, pct: 23 };
  const f2 = { estado: 'ok', vista: 'Vista 3D', formato: 'SVF', compartidas: true, dist: 35, pct: 100 };
  const f3 = { estado: 'vacio', vista: 'V', cajaMala: true };
  ok(K.detalleFila(f1) === 'ARQ_VISTA PUBLICADA · SVF2 · por su origen · a 9,405 km del primero · llegó al 23%' && K.detalleFila(f2) === 'Vista 3D · SVF · coord. compartidas' &&
     K.detalleFila(f3) === 'V · caja no válida' && K.avanceDe({ pct: 23.4, piezas: 8079, geo: 80896, quieto: 72000 }) === '23% · 8,079 piezas · 79 KB de geometría · sin avance hace 72 s' &&
     K.avanceDe({ pct: 40, piezas: 10, geo: 0, quieto: 4000 }) === '40% · 10 piezas · 0 MB de geometría',
     'el detalle de cada fila (vista, formato, como se coloco, a cuanto quedo del primero si es lejos, hasta donde llego) y el avance del que carga (sin avance: desde 10 s)');
  const L5 = [1, 2, 3, 4, 5].map(i => ({ urn: 'u' + i, nombre: 'M' + i + '.rvt', bytes: 100 * MB }));
  const rB = Object.assign(K.nuevaRonda('B', L5, 'lista', 1000), { estado: 'terminada', inicio: 1000,
    filas: [{ i: 1, estado: 'ok', bytes: 100 * MB, geo: 5 * MB }, { i: 2, estado: 'vacio', bytes: 100 * MB, geo: 0 }, { i: 3, estado: 'atascado', bytes: 100 * MB, geo: 80896 },
            { i: 4, estado: 'ok', bytes: 100 * MB, geo: 4 * MB }, { i: 5, estado: 'error', bytes: 100 * MB }] });
  const rAt = Object.assign({}, rB, { estado: 'atascada', filas: rB.filas.slice(0, 3).concat([{ i: 4, estado: 'atascado', bytes: 100 * MB, geo: 1000 }]) });
  const s = K.resumen(rB);
  ok(s.cargados === 2 && s.atascados === 1 && s.vacios === 1 && s.errores === 1 && s.bytes === 200 * MB &&
     K.textoEstado(rB) === 'Terminó sin caerse: cargó 2 de 5 modelo(s) (200 MB de archivos, 9 MB de geometría); 1 se atascó; 1 sin geometría; 1 no se pudo abrir.' &&
     /^Se detuvo sola: se atascaron 2 modelos seguidos \(parece que el visor de Autodesk dejó de traer geometría en esta pestaña\)\. Van 1 de 5 modelo\(s\).*Prueba «Probarlo solo» con el primero que se atascó\.$/.test(K.textoEstado(rAt)),
     'el resumen ya no cuenta como cargados a los atascados ni a los vacios (se quitaron), y lo dice; con 2 atascados seguidos: "se detuvo sola"');
  const solo = (estado) => K.textoEstado({ tipo: 'B', estado: 'terminada', soloDe: { ronda: 'r1', tipo: 'B' }, modelos: [{}], filas: [{ i: 1, estado, bytes: MB, geo: estado === 'ok' ? MB : 0 }] });
  ok(/Probado SOLO, también se atascó: apunta a ese modelo/.test(solo('atascado')) && /Probado SOLO, cargó bien: apunta a lo que se había cargado antes/.test(solo('ok')) &&
     /Probado SOLO, también tardó más de 15 min \(le seguía llegando geometría\)/.test(solo('lento')) && !/se atascó/.test(solo('lento')) &&
     K.conclusionSolo({ estado: 'terminada', filas: [{ estado: 'ok' }] }) === '' && K.veredictoCorte({ geo: 100 }, { estado: 'atascado', geo: 1 }).tipo === 'incompleto' &&
     K.veredictoCorte({ estado: 'detenido', geo: 80896 }, { estado: 'ok', geo: 2e6 }).tipo === 'incompleto' && K.veredictoCorte({ estado: 'lento', geo: 9 }, { estado: 'ok', geo: 3 }).tipo === 'incompleto',
     '«Probarlo solo» dice a que apunta (sin afirmar de mas): solo, tambien se atasca -> ese modelo; solo, carga -> lo cargado antes; uno lento no "se atasco"; en la C no se compara con uno que no llego entero (ni antes ni ahora)');

  console.log('--- 3. El servidor REAL, un Autodesk como el de verdad y el visor de prueba con atascos ---');
  const datosDir = fs.mkdtempSync(path.join(os.tmpdir(), 'v401-')), puerto = 43000 + Math.floor(Math.random() * 90);
  const ver = (lin, v) => 'urn:adsk.wipprod:fs.file:vf.' + lin + '?version=' + v;
  const MOD = { ARQ01: ['100022-SHYD1-000-ZZZ-MBM-ARQ-E3-000002.rvt', 280, 3], VAC01: ['100022-SHYD1-000-ZZZ-MBM-ARQ-E3-010000.rvt', 798, 2],
                CIV01: ['100022-SHYD1-000-ZZZ-MBM-CIV-E3-000001.rvt', 82, 1], CIV02: ['100022-SHYD1-000-ZZZ-MBM-CIV-E3-000002.rvt', 50, 1],
                MEC01: ['100022-SHYD1-000-ZZZ-MBM-MEC-E3-000201.rvt', 310, 4], EME01: ['100022-SHYD1-000-ZZZ-MBM-EME-E3-000100.rvt', 531, 5] };
  const carpeta = (id, nombre) => ({ type: 'folders', id: 'urn:adsk.wipprod:fs.folder:co.' + id, attributes: { name: nombre, displayName: nombre } });
  const aps = http.createServer((req, res) => { req.resume(); req.on('end', () => {
    const u = decodeURIComponent(req.url.split('?')[0]), j = (x, c) => { res.writeHead(c || 200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(x)); };
    if (u === '/project/v1/hubs') return j({ data: [{ type: 'hubs', id: 'b.h1', attributes: { name: 'ANIN' } }], links: {} });
    if (u === '/project/v1/hubs/b.h1/projects') return j({ data: [{ type: 'projects', id: 'b.p2', attributes: { name: '100022-HOSPITAL LA CALETA' } }], links: {} });
    if (u === '/project/v1/hubs/b.h1/projects/b.p2/topFolders') return j({ data: [carpeta('TOP', 'Project Files')], links: {} });
    if (u === '/data/v1/projects/b.p2/folders/urn:adsk.wipprod:fs.folder:co.TOP/contents') return j({ data: [], included: [], links: {} });
    j({ errors: [{ detail: 'no existe en el APS de mentira' }] }, 404);
  }); });
  await new Promise(r0 => aps.listen(0, '127.0.0.1', r0));
  const env = Object.assign({}, process.env, { PORT: String(puerto), DATOS_DIR: datosDir, HORA_CIERRE: '24', HORA_APERTURA: '0', ADMIN_USER: 'admin', ADMIN_PASS: 'clave-de-prueba', APS_API_BASE: 'http://127.0.0.1:' + aps.address().port, PRUEBA_SESION: '1' });
  for (const k of ['GH_TOKEN', 'GH_REPO', 'GH_API', 'DATOS_CLAVE']) delete env[k];
  const envoltorio = path.join(process.cwd(), '_srv-prueba-v401.js');
  fs.writeFileSync(envoltorio, leer('server.js').replace("const API_BASE = 'https://developer.api.autodesk.com';", "const API_BASE = process.env.APS_API_BASE || 'https://developer.api.autodesk.com';"));
  const pr = cp.spawn(process.execPath, [envoltorio], { env, cwd: process.cwd() }); let log = ''; pr.stdout.on('data', t => { log += t; }); pr.stderr.on('data', t => { log += t; });
  const vivo = () => new Promise((res3) => { const q = http.get({ host: '127.0.0.1', port: puerto, path: '/acceso', timeout: 5000 }, (x) => { x.resume(); res3(x.statusCode === 200); }); q.on('error', () => res3(false)); });
  let listo = false; for (let i = 0; i < 60 && !listo; i++) { await new Promise(r0 => setTimeout(r0, 500)); listo = await vivo(); }
  ok(listo, 'el servidor arranca'); if (!listo) console.log(log.slice(-1500));
  const tres = threeMin();
  if (!tres) { console.log('FALTA three.js r71 para la biblioteca de mentira (sin red a npm)'); fallos++; }
  let RB = null;
  const sel = (L) => JSON.stringify(L.map(l => ({ id: 'urn:adsk.wipprod:dm.lineage:' + l, proj: 'b.p2', urn: b64(ver(l, MOD[l][2])), nombre: MOD[l][0], bytes: Math.round(MOD[l][1] * MB) })));
  if (listo && tres) {
    const libRuta = path.join(datosDir, 'viewer3D.min.js'); fs.writeFileSync(libRuta, tres + '\n;\n' + VISOR_FALSO);
    const PRUEBA = [{ clave: 'ARQ01', piezas: 120, pisos: 3 }, { clave: 'VAC01', vacia: true, pisos: 3 }, { clave: 'CIV01', piezas: 80, pisos: 1 }, { clave: 'CIV02', piezas: 40, pisos: 1 },
                    { clave: 'MEC01', piezas: 45, pisos: 3 }, { clave: 'EME01', piezas: 90, pisos: 3 }];
    const base = { modelosPrueba: PRUEBA, bytesPorPieza: 40000, urnEstricto: true, progreso: true };
    fs.writeFileSync(path.join(datosDir, 'conf.json'), JSON.stringify({ B: 'http://127.0.0.1:' + puerto, LIB: libRuta, CAP: process.env.V401_CAPTURAS || '',
      O1: Object.assign({}, base, { atascado: ['CIV01'], avisoAtasco: true }), S1: sel(['ARQ01', 'VAC01', 'CIV01', 'MEC01', 'EME01']),
      O3: Object.assign({}, base, { atascado: ['CIV01'], atascaSiHay: 1 }), S3: sel(['ARQ01', 'CIV01', 'MEC01']),
      O4: Object.assign({}, base, { atascado: ['CIV01', 'CIV02'] }), S4: sel(['ARQ01', 'CIV01', 'CIV02', 'MEC01']),
      O5: Object.assign({}, base, { atascado: ['CIV01'] }), S5: sel(['ARQ01', 'CIV01', 'MEC01']),
      O6: Object.assign({}, base, { goteo: { clave: 'MEC01', ms: 7000, paso: 500 }, atascaTras: { clave: 'CIV01', ms: 2000 }, dibujo: true, logger: true, avisoAtasco: 'doble' }), S6: sel(['ARQ01', 'MEC01', 'CIV01', 'EME01']),
      O7: Object.assign({}, base, { raizNunca: ['CIV01'] }), S7: sel(['ARQ01', 'CIV01', 'MEC01']),
      O8: Object.assign({}, base, { propsNunca: ['CIV01'] }), S8: sel(['ARQ01', 'CIV01', 'MEC01']),
      O9: Object.assign({}, base, { raizNunca: ['CIV01'] }), S9: sel(['ARQ01', 'CIV01', 'MEC01']) }));
    fs.writeFileSync(path.join(datosDir, 'v.py'), String.raw`from playwright.sync_api import sync_playwright
import json,sys,time
C=json.load(open(sys.argv[1])); B=C["B"]; LIB=open(C["LIB"]).read(); CAP=C.get("CAP") or ""
R={"err":[], "dialogos":[]}
def espera(pg, js, ms, arg=None):
  t0=time.time()
  while time.time()-t0 < ms/1000.0:
    try:
      if pg.evaluate(js, arg): return round(time.time()-t0, 2)
    except Exception: pass
    pg.wait_for_timeout(100)
  return None
def dialogo(d):
  R["dialogos"].append(d.type + ": " + d.message[:600])
  try: d.accept()
  except Exception: pass
def contexto(b, opc, quien, parado):
  cc=b.new_context(viewport={"width":1500,"height":900})
  cc.add_init_script("window.__visorFalsoOpciones = " + json.dumps(opc) + "; window.__capParadoMs = " + str(parado) + ";")
  cc.route("**/lmv/**", lambda rt: rt.fulfill(status=200, content_type=("text/css" if rt.request.url.endswith(".css") else "application/javascript"), body=("" if rt.request.url.endswith(".css") else LIB)))
  cc.route("https://cdnjs.cloudflare.com/**", lambda rt: rt.fulfill(status=200, content_type="application/javascript", body="/* sin red */"))
  cc.request.post(B+"/api/acceso/admin", data={"usuario":"admin","clave":"clave-de-prueba"})
  cc.request.post(B+"/api/__prueba/sesion-autodesk", data={"token":"tk-"+quien,"nombre":quien,"portal":True})
  pg=cc.new_page()
  pg.on("pageerror", lambda x: R["err"].append((str(x) + " @ " + (pg.url or ""))[:420]))
  pg.on("dialog", dialogo)
  return cc, pg
def abre(pg, s):
  pg.goto(B+"/acceso")
  pg.evaluate("s => localStorage.setItem('pruebaCapacidad.seleccion', s)", s)
  pg.goto(B+"/capacidad.html")
  espera(pg, "() => !!window.capacidad && !document.getElementById('capEmpieza').disabled", 20000)
ULTIMA="() => { try { const r = (JSON.parse(localStorage.getItem('pruebaCapacidad') || '{}').rondas || []); return r[r.length - 1] || null; } catch (e) { return null; } }"
FIN="() => { try { const r = (JSON.parse(localStorage.getItem('pruebaCapacidad') || '{}').rondas || []); const u = r[r.length - 1]; return !!(u && u.estado !== 'corriendo' && u.estado !== 'preparada' && window.capacidad && window.capacidad._estado().corriendo === null); } catch (e) { return false; } }"
TABLA="() => [...document.querySelectorAll('#capResultado tbody tr')].map(t => t.innerText.replace(/\\s+/g, ' '))"
def foto(pg, nombre):
  # la parte de los resultados (el estado y la tabla), con la pagina alta para que quepa sin desplazar
  try:
    pg.set_viewport_size({"width": 1500, "height": 2600})
    pg.wait_for_timeout(300)
    bb=pg.evaluate("() => { const a = document.getElementById('capEstado').getBoundingClientRect(), b = document.getElementById('capResultado').getBoundingClientRect(); return { x: Math.max(0, a.left - 6), y: Math.max(0, a.top - 36), w: Math.max(a.width, b.width) + 12, h: b.bottom - a.top + 46 }; }")
    pg.screenshot(path=CAP+"/"+nombre, clip={"x": bb["x"], "y": bb["y"], "width": bb["w"], "height": bb["h"]})
    pg.set_viewport_size({"width": 1500, "height": 900})
  except Exception as x: R["err"].append("foto " + nombre + ": " + str(x)[:120])
def ronda(pg, t):
  pg.evaluate("t => { document.querySelector('input[name=capRonda][value=' + t + ']').checked = true; }", t)
  pg.click("#capEmpieza")
with sync_playwright() as p:
  b=p.chromium.launch()
  try:
    # ===== V1) el atascado se anota, se quita y se sigue; el vacio se anota y se quita; la C sin ∞; los avisos =====
    c1, p1 = contexto(b, C["O1"], "erick", 3000)
    abre(p1, C["S1"])
    ronda(p1, "B")
    R["V1_vivo"]=None
    t0=time.time()
    while time.time()-t0 < 30:
      try:
        x=p1.evaluate("() => { const r = (" + ULTIMA + ")(); return (r && r.cargando && r.cargando.i === 2) ? [...document.querySelectorAll('#capResultado tbody tr')].map(t => t.innerText.replace(/\\s+/g, ' ')).pop() : null; }")
        if x and "23%" in x: R["V1_vivo"]=x; break
      except Exception: pass
      p1.wait_for_timeout(150)
    R["V1_t"]=espera(p1, FIN, 60000)
    R["V1"]=p1.evaluate(ULTIMA)
    R["V1_tabla"]=p1.evaluate(TABLA)
    R["V1_estado"]=p1.evaluate("() => document.getElementById('capEstado').innerText")
    R["V1_solo"]=p1.evaluate("() => [...document.querySelectorAll('#capResultado [data-solo]')].map(a => a.closest('tr').innerText.replace(/\\s+/g, ' '))")
    R["V1_log"]=p1.evaluate("() => ({ descargas: window.__visorFalso.descargas || [], atascados: window.__visorFalso.atascados || [], visor: (window.capacidad._estado()), modelos: (window.models || []).length })")
    espera(p1, "() => !!document.getElementById('capEmpiezaC')", 10000)
    R["V1_C"]=p1.evaluate("() => document.getElementById('capC').innerText")
    R["V1_avisos"]=p1.evaluate("() => { const d = document.getElementById('capAvisos'); return d ? d.innerText : ''; }")
    R["V1_texto"]=p1.evaluate("() => window.capacidad.textoResultados(JSON.parse(localStorage.getItem('pruebaCapacidad') || '{}').rondas || [], null)")
    if CAP: foto(p1, "v1.400-atascado.png")
    # ===== V2) «Probarlo solo» con el atascado: solo, tambien se atasca =====
    nd=len(R["dialogos"])
    p1.click("#capResultado [data-solo]")
    espera(p1, "() => { const r = (" + ULTIMA + ")(); return !!(r && r.soloDe); }", 15000)
    R["V2_t"]=espera(p1, FIN, 60000)
    R["V2_dlg"]=R["dialogos"][nd:]
    R["V2"]=p1.evaluate(ULTIMA)
    R["V2_estado"]=p1.evaluate("() => document.getElementById('capEstado').innerText")
    R["V2_solo"]=p1.evaluate("() => document.querySelectorAll('#capResultado [data-solo]').length")
    if CAP: foto(p1, "v1.400-solo.png")
    c1.close()
    # ===== V3) uno que solo se atasca con otros cargados: probado solo, carga =====
    c3, p3 = contexto(b, C["O3"], "erick3", 3000)
    abre(p3, C["S3"])
    ronda(p3, "B")
    R["V3a_t"]=espera(p3, FIN, 60000)
    R["V3a"]=p3.evaluate(ULTIMA)
    p3.click("#capResultado [data-solo]")
    espera(p3, "() => { const r = (" + ULTIMA + ")(); return !!(r && r.soloDe); }", 15000)
    R["V3_t"]=espera(p3, FIN, 60000)
    R["V3"]=p3.evaluate(ULTIMA)
    R["V3_estado"]=p3.evaluate("() => document.getElementById('capEstado').innerText")
    c3.close()
    # ===== V4) dos atascados seguidos: la ronda para sola =====
    c4, p4 = contexto(b, C["O4"], "erick4", 3000)
    abre(p4, C["S4"])
    ronda(p4, "B")
    R["V4_t"]=espera(p4, FIN, 60000)
    R["V4"]=p4.evaluate(ULTIMA)
    R["V4_estado"]=p4.evaluate("() => document.getElementById('capEstado').innerText")
    R["V4_cargas"]=p4.evaluate("() => (window.__visorFalso.cargas || []).slice()")
    c4.close()
    # ===== V5) «Detener» con un modelo atascado (sin avance ya hace 10 s): para en el acto =====
    c5, p5 = contexto(b, C["O5"], "erick5", 60000)
    abre(p5, C["S5"])
    ronda(p5, "B")
    R["V5_vivo_t"]=espera(p5, "() => { const r = (" + ULTIMA + ")(); return !!(r && r.cargando && r.cargando.i === 1) && /sin avance hace 1\\d s/.test(document.getElementById('capResultado').innerText); }", 40000)
    R["V5_vivo"]=p5.evaluate("() => [...document.querySelectorAll('#capResultado tbody tr')].map(t => t.innerText.replace(/\\s+/g, ' ')).pop()")
    t1=time.time()
    p5.click("#capDetiene")
    R["V5_txt"]=p5.evaluate("() => document.getElementById('capDetiene').innerText")
    espera(p5, FIN, 20000)
    R["V5_seg"]=round(time.time()-t1, 2)
    R["V5"]=p5.evaluate(ULTIMA)
    R["V5_estado"]=p5.evaluate("() => document.getElementById('capEstado').innerText")
    c5.close()
    # ===== V6) el que tarda mas que el tope pero sigue llegando, NO; el que se para a mitad, si; el dibujo no cuenta; el registro =====
    c6, p6 = contexto(b, C["O6"], "erick6", 3000)
    abre(p6, C["S6"])
    ronda(p6, "B")
    R["V6_t"]=espera(p6, FIN, 90000)
    R["V6"]=p6.evaluate(ULTIMA)
    R["V6_log"]=p6.evaluate("() => ({ descargas: window.__visorFalso.descargas || [], atascados: window.__visorFalso.atascados || [] })")
    c6.close()
    # ===== V7) la raiz que nunca llega: se deja de esperar (al doble del tope) y se sigue =====
    c7, p7 = contexto(b, C["O7"], "erick7", 3000)
    abre(p7, C["S7"])
    ronda(p7, "B")
    R["V7_t"]=espera(p7, FIN, 60000)
    R["V7"]=p7.evaluate(ULTIMA)
    c7.close()
    # ===== V8) «Detener» mientras llega la base de propiedades (ronda A) =====
    c8, p8 = contexto(b, C["O8"], "erick8", 60000)
    abre(p8, C["S8"])
    ronda(p8, "A")
    espera(p8, "() => { const r = (" + ULTIMA + ")(); return !!(r && r.cargando && r.cargando.i === 1); }", 30000)
    p8.wait_for_timeout(1500)
    t1=time.time()
    p8.click("#capDetiene")
    espera(p8, FIN, 20000)
    R["V8_seg"]=round(time.time()-t1, 2)
    R["V8"]=p8.evaluate(ULTIMA)
    c8.close()
    # ===== V9) «Detener» antes de que llegue la raiz =====
    c9, p9 = contexto(b, C["O9"], "erick9", 60000)
    abre(p9, C["S9"])
    ronda(p9, "B")
    espera(p9, "() => { const r = (" + ULTIMA + ")(); return !!(r && r.cargando && r.cargando.i === 1); }", 30000)
    p9.wait_for_timeout(800)
    t1=time.time()
    p9.click("#capDetiene")
    espera(p9, FIN, 20000)
    R["V9_seg"]=round(time.time()-t1, 2)
    R["V9"]=p9.evaluate(ULTIMA)
    c9.close()
  except Exception as x:
    R["excepcion"]=str(x)[:900]
  b.close()
print(json.dumps(R, default=str))
`);
    const corre = (args, ms) => new Promise((res4) => { const h = cp.spawn('python3', args); let o = '', e2 = ''; h.stdout.on('data', t => { o += t; }); h.stderr.on('data', t => { e2 += t; }); const t = setTimeout(() => { h.kill(); }, ms); h.on('close', () => { clearTimeout(t); res4({ o, e: e2 }); }); });
    const sal = await corre([path.join(datosDir, 'v.py'), path.join(datosDir, 'conf.json')], 600000);
    try { RB = JSON.parse(sal.o.trim().split('\n').pop()); } catch (e) { console.log(sal.o.slice(-1500) + sal.e.slice(-3000)); }
  }
  if (RB) try {
    const Q = RB;
    const seccion = (nombre, f) => { try { f(); } catch (e) { ok(false, 'las comprobaciones del escenario ' + nombre + ' se cortaron (falta lo suyo): ' + ((e && e.message) || e)); } };
    if (process.env.V401_DEBUG) fs.writeFileSync(process.env.V401_DEBUG, JSON.stringify(Q, null, 1));
    if (Q.excepcion) ok(false, 'la prueba en el navegador se corto: ' + Q.excepcion.slice(0, 500));
    const urnDe = (l) => 'urn:' + b64(ver(l, MOD[l][2]));
    seccion('V1', () => {
      const r = Q.V1 || { filas: [] }, f = r.filas || [], lg = Q.V1_log || {};
      const est = f.map(x => x.estado).join();
      ok(Q.V1_t != null && r.estado === 'terminada' && est === 'ok,vacio,atascado,ok,ok' && /^llegaron 80 piezas y 79 KB de geometría, y en 3 s no llegó nada más; se quitó$/.test((f[2] || {}).nota || '') &&
         (f[2] || {}).ms < 12000 && (lg.descargas || []).includes(urnDe('CIV01')) && (lg.atascados || []).includes(urnDe('CIV01')) && lg.modelos === 3 && (lg.visor || {}).cargados === 3,
         'EL ATASCADO NO FRENA LA RONDA: a los ' + Math.round(((f[2] || {}).ms || 0) / 100) / 10 + ' s sin avance (aqui 3 s; de verdad 2 min) se anota con lo que llego (80 piezas, 79 KB), se QUITA y se sigue: cargan los 2 de despues');
      ok(/^su vista «Vista 3D» no trae nada que dibujar, quizá solo vínculos; se quitó$/.test((f[1] || {}).nota || '') && (f[1] || {}).cajaMala === true && (f[1] || {}).piezas === 0 &&
         !/llegó al/.test(K.detalleFila(f[1] || {})) &&
         (lg.descargas || []).includes(urnDe('VAC01')) && (f[1] || {}).acum === (f[0] || {}).acum,
         'EL QUE VIENE SIN GEOMETRIA (0 piezas, como «...ARQ-E3-010000.rvt»): se anota "sin geometría", se quita y no suma a lo cargado');
      ok(/^Terminó sin caerse: cargó 3 de 5 modelo\(s\) \(.* de archivos, .* de geometría\); 1 se atascó; 1 sin geometría\./.test(Q.V1_estado.split('\n').pop() || '') &&
         /Altura del federado: de 0 a 10\.90 m/.test(Q.V1_C || '') && !/∞/.test(Q.V1_C || ''),
         '   el resumen lo dice ("1 se atascó; 1 sin geometría") y la franja de la C ya no dice ∞ (de 0 a 10,90 m)');
      const tb = Q.V1_tabla || [];
      ok(/23% · 80 piezas · 79 KB de geometría/.test(Q.V1_vivo || '') && tb.length === 5 && /Vista 3D · SVF2 · por su origen/.test(tb[0] || '') && /llegó al 23%/.test(tb[2] || '') &&
         /se atascó: llegaron 80 piezas y 79 KB de geometría/.test(tb[2] || '') && (Q.V1_solo || []).length === 1 && /CIV-E3-000001/.test((Q.V1_solo || [])[0] || '') && /Probarlo solo/.test(tb[2] || ''),
         '   mientras carga, su fila dice como va (' + String(Q.V1_vivo || '').replace(/^.*cargando… /, '') + '); cada fila trae su detalle (vista · formato · como se coloco); el atascado, «Probarlo solo»');
      const av = (r.avisos || [])[0] || {}, tx = String(Q.V1_texto || '');
      ok((r.avisos || []).length === 1 && av.i === 2 && /la geometria dejo de llegar/.test(av.txt || '') && /Avisos del visor de Autodesk en la consola \(1\)/.test(Q.V1_avisos || '') &&
         /^Prueba de capacidad — Visor BIM ANIN \(v1\.40\d\)/.test(tx) && /\tEstado\tDetalle\n/.test(tx) && /\tse atascó \(llegaron 80 piezas.*\tVista 3D · SVF2 · por su origen · llegó al 23%/.test(tx) &&
         /Avisos del visor de Autodesk en la consola \(1\):\n  modelo 3 · .* · \[prueba\] OtgLoader: la geometria dejo de llegar/.test(tx),
         '   lo que el visor de Autodesk dijo en la consola mientras cargaba (con el modelo) queda en la ronda; «Copiar resultados» lo trae todo, con la columna Detalle');
    });
    seccion('V2', () => {
      const r = Q.V2 || { filas: [] }, f = r.filas || [];
      ok(Q.V2_t != null && (Q.V2_dlg || []).some(d => /confirm: Probar SOLO «100022-SHYD1-000-ZZZ-MBM-CIV-E3-000001\.rvt» \(ronda B/.test(d)) && r.soloDe && r.soloDe.ronda === (Q.V1 || {}).id &&
         r.modelos.length === 1 && f.length === 1 && f[0].estado === 'atascado' && r.estado === 'terminada' &&
         /Probado SOLO, también se atascó: apunta a ese modelo \(su vista o su traducción en Autodesk\), no a la memoria ni a los demás modelos\. Para confirmarlo, repítelo una vez\./.test(Q.V2_estado || '') && Q.V2_solo === 0,
         '«PROBARLO SOLO» (en la fila del atascado): pregunta, vuelve a cargar la pagina y lo carga SOLO; si tambien se atasca, lo dice: es ese modelo');
    });
    seccion('V3', () => {
      const a = Q.V3a || { filas: [] }, r = Q.V3 || { filas: [] }, f = r.filas || [];
      ok(Q.V3a_t != null && (a.filas || []).map(x => x.estado).join() === 'ok,atascado,ok' && Q.V3_t != null && f.length === 1 && f[0].estado === 'ok' && f[0].piezas === 80 &&
         /Probado SOLO, cargó bien: apunta a lo que se había cargado antes en la otra ronda\. Para confirmarlo, repítelo una vez\./.test(Q.V3_estado || ''),
         '   y si solo se atasca con otros cargados: probado solo carga bien (80 piezas), y lo dice: fue lo que se habia cargado antes');
    });
    seccion('V4', () => {
      const r = Q.V4 || { filas: [] }, f = r.filas || [];
      ok(Q.V4_t != null && r.estado === 'atascada' && f.map(x => x.estado).join() === 'ok,atascado,atascado' && !(Q.V4_cargas || []).includes(urnDe('MEC01').replace(/^urn:/, 'urn:')) &&
         !(Q.V4_cargas || []).some(u => u.indexOf(b64(ver('MEC01', 4))) >= 0) &&
         /^Se detuvo sola: se atascaron 2 modelos seguidos/.test((Q.V4_estado || '').split('\n').pop()),
         'DOS ATASCADOS SEGUIDOS: la ronda para sola ("parece que el visor de Autodesk dejó de traer geometría en esta pestaña") y no intenta los que quedaban');
    });
    seccion('V5', () => {
      const r = Q.V5 || { filas: [] }, f = r.filas || [];
      ok(Q.V5_vivo_t != null && /sin avance hace 1\d s/.test(Q.V5_vivo || '') && Q.V5_txt === 'Deteniendo…' && Q.V5_seg < 4 && r.estado === 'detenida' && f.length === 2 &&
         f[1].estado === 'detenido' && /^lo detuviste mientras cargaba: 80 piezas y 79 KB de geometría$/.test(f[1].nota || '') && /^La detuviste con 1 de 3 modelo\(s\)/.test((Q.V5_estado || '').split('\n').pop()),
         '«DETENER» PARA EN EL ACTO (en ' + Q.V5_seg + ' s), tambien con un modelo atascado; mientras, su fila decia cuanto llevaba sin avanzar ("' + String(Q.V5_vivo || '').replace(/^.*cargando… /, '') + '")');
    });
    seccion('V6', () => {
      const r = Q.V6 || { filas: [] }, f = r.filas || [], av = r.avisos || [];
      ok(Q.V6_t != null && r.estado === 'terminada' && f.map(x => x.estado).join() === 'ok,ok,atascado,ok' && (f[1] || {}).ms > 6000 && (f[1] || {}).ms < 9500,
         'UNO QUE TARDA MAS QUE EL TOPE PERO NO DEJA DE LLEGARLE GEOMETRIA NO SE DA POR ATASCADO (' + Math.round(((f[1] || {}).ms || 0) / 100) / 10 + ' s con un tope de 3 s sin avance): termina "bien"');
      ok((f[2] || {}).ms > 4500 && (f[2] || {}).ms < 9000 && (f[2] || {}).pct > 10 && (f[2] || {}).pct < 99 && /^llegaron \d+ piezas y \d+ KB de geometría, y en 3 s no llegó nada más; se quitó$/.test((f[2] || {}).nota || ''),
         '   el que avanza y a mitad se para, si (a los ' + Math.round(((f[2] || {}).ms || 0) / 100) / 10 + ' s: 2 llegando y 3 sin nada); el aviso de DIBUJO al 100% no cuenta como avance ni como su % (llego al ' + Math.round((f[2] || {}).pct || 0) + '%)');
      ok(av.length === 1 && av[0].n === 2 && av[0].i === 2 && /la geometria dejo de llegar/.test(av[0].txt || ''),
         '   lo que dice el registro del visor de Autodesk (Autodesk.Viewing.Private.logger) queda anotado una sola vez aunque tambien pase por la consola, y lo repetido se cuenta (×2)');
    });
    seccion('V7', () => {
      const r = Q.V7 || { filas: [] }, f = r.filas || [];
      ok(Q.V7_t != null && r.estado === 'terminada' && f.map(x => x.estado).join() === 'ok,atascado,ok' && /^no llegó ni el comienzo del modelo \(Autodesk no avisó de ningún avance en 6 s\); se dejó de esperar$/.test((f[1] || {}).nota || '') &&
         (f[1] || {}).ms > 5500 && (f[1] || {}).ms < 12000,
         'UNO CUYA RAIZ NUNCA LLEGA (sin ningun aviso de avance de Autodesk en el doble del tope): se deja de esperar, se anota y se sigue');
    });
    seccion('V8-V9', () => {
      const r8 = Q.V8 || { filas: [] }, f8 = r8.filas || [], r9 = Q.V9 || { filas: [] }, f9 = r9.filas || [];
      ok(r8.estado === 'detenida' && f8.length === 2 && (f8[1] || {}).estado === 'detenido' && /^lo detuviste mientras llegaba su base de propiedades$/.test((f8[1] || {}).nota || '') && Q.V8_seg < 4,
         '«DETENER» TAMBIEN MIENTRAS LLEGA LA BASE DE PROPIEDADES (ronda A): en ' + Q.V8_seg + ' s');
      ok(r9.estado === 'detenida' && f9.length === 2 && (f9[1] || {}).estado === 'detenido' && /^lo detuviste antes de que llegara el comienzo del modelo$/.test((f9[1] || {}).nota || '') && Q.V9_seg < 4,
         '   y antes de que llegue su raiz: en ' + Q.V9_seg + ' s');
    });
    const errs = (Q.err || []).filter(e => !/favicon|net::ERR|Failed to load resource/.test(e));
    ok(errs.length === 0, 'sin errores de JavaScript' + (errs.length ? ': ' + JSON.stringify(errs).slice(0, 600) : ''));
  } catch (e) { ok(false, 'las comprobaciones del navegador se cortaron: ' + ((e && e.message) || e)); }
  else if (listo && tres) ok(false, 'la prueba en el navegador no devolvio resultados');
  pr.kill(); aps.close();
  try { fs.unlinkSync(envoltorio); } catch (e) {}
  try { fs.rmSync(datosDir, { recursive: true, force: true }); } catch (e) {}
  if (fallos) { console.log('\n== ' + fallos + ' FALLOS =='); process.exit(1); }
  console.log('\n== v1.400 EN ORDEN ==');
})();
function cerca(a, b, t) { return Math.abs(a - b) <= (t || 1e-6); }
