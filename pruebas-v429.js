/*
 * PRUEBAS v1.429 — "Encuadrar" del Room data sheet con los ambientes raros de un NWC, y Flujos hospitalarios que no deja
 * su recorrido en el modelo.
 *
 * Lo pedido (28/10):
 *   1. "cuando le doy a encuadrar para Room data sheet, mira como aparece el room seleccionado" (A-403circ): la camara lejos,
 *      el edificio chiquito y una caja de seccion enorme que no corta nada. La caja del ambiente se arma juntando sus piezas
 *      de geometria; si el NWC le cuelga una pieza vacia (en el origen) o desmesurada, la caja crecia a cientos de metros.
 *   2. "cuando uso los flujos hospitalarios, los recorridos para los flujos se quedan aunque ya deje de usarlos y
 *      reestablezca las secciones del modelo".
 *
 * Se comprueba:
 *   0. Donde esta cada cosa (token 496).
 *   1. Lo puro (en Node): rdsCajaRobusta con un ambiente normal (la MISMA caja de siempre), con una pieza vacia, con una
 *      desmesurada, con dos piezas suyas y con una sola pieza absurda.
 *   2. El visor real con el Autodesk de mentira y un modelo armado como un NWC de Revit: el Auditor PMA, "Auditar TODOS",
 *      Room data sheet y "Encuadrar" en cuatro ambientes: uno normal (como siempre: fitToView y su caja), uno con una pieza
 *      vacia en el origen, uno con una pieza desmesurada y uno cuya unica pieza es absurda (se encuadra con lo que el modelo
 *      pone dentro: su pestana "Habitación" con el mismo Número). La caja de seccion y la camara, medidas.
 *   3. Flujos hospitalarios (el hospital de prueba de la v1.414): una ruta dibujada; al cerrar la ventana el recorrido se
 *      va; los ambientes pintados por distancia a la salida vuelven al cerrar; y "Restablecer" tambien quita el recorrido.
 *
 *   node pruebas-v429.js
 */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process'), http = require('http');
let fallos = 0;
const ok = (c, m) => { if (c) console.log('  OK  ' + m); else { console.log('FALLO ' + m); fallos++; } };
const leer = (f) => fs.readFileSync(f, 'utf8');
const html = leer('public/index.html'), app = leer('public/js/app.js'), rds = leer('public/js/rds.js'), flu = leer('public/js/flujos-hospitalarios.js');

console.log('--- 0. Donde esta cada cosa ---');
ok(/<script src="js\/rds\.js\?v=548"><\/script>/.test(html) && /<script src="js\/flujos-hospitalarios\.js\?v=548"><\/script>/.test(html) && /<script src="js\/app\.js\?v=548"><\/script>/.test(html),
   'index.html: app.js, rds.js y flujos-hospitalarios.js con el token 496');
ok(rds.includes('function rdsCajaRobusta(cajas, areaM2, u) {') && rds.includes('function rdsCajaAmbiente(fila) {') && rds.includes('function rdsPorContenido(fila, area, u) {') &&
   rds.includes('const cj = rdsCajaAmbiente(fila);') && rds.includes("ext.setSectionBox(caja);") && rds.includes('if (orig) { try { rdsVidrio(orig.mi, orig.id); } catch (e) {} }'),
   'rds.js: la caja del ambiente sin piezas absurdas (y si ninguna sirve, por lo que tiene dentro); primero se deja ver el ambiente y despues se encuadra y se corta');
ok(app.includes("if (cj && cj.info && cj.info.corregida) {") && app.includes("} else viewer.fitToView([fila.id], mm);") && app.includes("if (typeof rdsCaja === 'function') setTimeout(() => rdsCaja(fila), 260);") &&
   app.includes("try { if (typeof flSuelta === 'function') flSuelta(); } catch (e) {}   // v1.429: el recorrido de Flujos hospitalarios"),
   'app.js: "Zoom al ambiente" va a la caja corregida (un ambiente normal sigue con fitToView); "Restablecer" quita el recorrido de Flujos');
ok(flu.includes('function suelta(conVista) {') && flu.includes("else { const g = $('flGrande'); if (g) g.classList.add('hidden'); suelta(true); }") && flu.includes('W.flSuelta = () => suelta(false);'),
   'flujos-hospitalarios.js: al cerrar la ventana se quita el recorrido (y los colores, si los puso)');

console.log('--- 1. Lo puro: la caja de un ambiente ---');
const S = {}; new Function('S', rds + '\nS.f = rdsCajaRobusta;')(S);
const sala = [100, 200, 0, 125, 215, 13.7], u = 0.3048;   // (unos 7,6 x 4,6 m: 35 m2, en pies)
const igual = (a, b) => a && b && a.every((v, i) => Math.abs(v - b[i]) < 1e-9);
const n1 = S.f([sala], 35, u), n2 = S.f([sala, [0, 0, 0, 0, 0, 0]], 35, u), n3 = S.f([sala, [-1000, -1000, -50, 2000, 2000, 300]], 35, u);
const n4 = S.f([sala, [125, 200, 0, 140, 215, 13.7]], 70, u), n5 = S.f([[-1000, -1000, -50, 2000, 2000, 300]], 35, u);
ok(igual(n1.b, sala) && !n1.corregida, 'un ambiente normal (un RVT): la MISMA caja de siempre, sin tocar');
ok(igual(n2.b, sala) && n2.corregida && n2.vacias === 1 && igual(n2.crudo, [0, 0, 0, 125, 215, 13.7]), 'con una pieza VACIA en el origen: antes la caja iba del origen al ambiente (' + n2.crudo.join(', ') + '); ahora, solo el ambiente');
ok(igual(n3.b, sala) && n3.corregida && n3.usadas === 1, 'con una pieza DESMESURADA (3.000 x 3.000): se deja fuera; queda su volumen');
ok(igual(n4.b, [100, 200, 0, 140, 215, 13.7]) && !n4.corregida && n4.usadas === 2, 'dos piezas suyas, contiguas: se juntan como siempre');
ok(n5.increible === true, 'una sola pieza absurda: se marca (quien llama busca el ambiente por lo que tiene dentro)');
ok(S.f([], 35, u) === null && S.f([[NaN, 0, 0, 1, 1, 1]], 35, u) === null, 'sin piezas (o con numeros que no lo son): nada, sin reventar');

(async () => {
  console.log('--- 2 y 3. El visor real (Autodesk de mentira) ---');
  const { VISOR_FALSO, threeMin, b64 } = require('./pruebas-datos/autodesk-de-mentira');
  const tres = threeMin(); if (!tres) { console.log('FALTA three.js r71 para la biblioteca de mentira'); fallos++; return fin(); }
  const aps = http.createServer((req, res) => { res.writeHead(404, { 'Content-Type': 'application/json' }); res.end('{"errors":[{"detail":"no existe en el APS de mentira"}]}'); });
  await new Promise(r0 => aps.listen(0, '127.0.0.1', r0));
  const datos = fs.mkdtempSync(path.join(os.tmpdir(), 'v429-')), puerto = 44500 + Math.floor(Math.random() * 90), B = 'http://127.0.0.1:' + puerto;
  const env = Object.assign({}, process.env, { PORT: String(puerto), DATOS_DIR: datos, HORA_CIERRE: '24', HORA_APERTURA: '0', ADMIN_USER: 'admin', ADMIN_PASS: 'clave-de-prueba', PRUEBA_SESION: '1',
    APS_API_BASE: 'http://127.0.0.1:' + aps.address().port, LMV_VERSION: '7.99' });
  for (const k of ['GH_TOKEN', 'GH_REPO', 'DATOS_CLAVE', 'VISOR_ACCESO', 'GEMINI_API_KEY', 'GROQ_API_KEY', 'ANTHROPIC_API_KEY']) delete env[k];
  const envoltorio = path.join(process.cwd(), '_srv-prueba-v429.js');
  fs.writeFileSync(envoltorio, leer('server.js').replace("const API_BASE = 'https://developer.api.autodesk.com';", "const API_BASE = process.env.APS_API_BASE || 'https://developer.api.autodesk.com';"));
  const proc = cp.spawn(process.execPath, [envoltorio], { env, cwd: process.cwd() }); let log = ''; proc.stdout.on('data', t => { log += t; }); proc.stderr.on('data', t => { log += t; });
  const pide = (r) => new Promise((resv) => { const q = http.request({ host: '127.0.0.1', port: puerto, path: r, method: 'GET', timeout: 5000 }, (x) => { x.resume(); x.on('end', () => resv(x.statusCode)); }); q.on('error', () => resv(0)); q.on('timeout', () => { q.destroy(); resv(0); }); q.end(); });
  let listo = false; for (let i = 0; i < 80 && !listo; i++) { await new Promise(r0 => setTimeout(r0, 400)); listo = (await pide('/acceso')) === 200; }
  ok(listo, 'el servidor arranca'); if (!listo) { console.log(log.slice(-1500)); proc.kill(); aps.close(); return fin(); }
  try {
    const libRuta = path.join(datos, 'viewer3D.min.js'); fs.writeFileSync(libRuta, tres + '\n;\n' + VISOR_FALSO);
    // ===== el NWC: cuatro ambientes (Cuarto Nivel) y lo que el modelo pone dentro de uno =====
    const NWC = '100020-CNSG001-121-ZZ-MD-AR-101010.nwc', E = [];
    const hab = (ext, nombre, num, area, extra) => E.push(Object.assign({ ext, nombre: nombre + ' ' + num, cat: 'Habitaciones', fam: 'Habitaciones', tip: 'Habitaciones', nivel: 'Cuarto Nivel',
      props: [['Nombre', nombre, 'Datos de identidad'], ['Número', num, 'Datos de identidad'], ['Área', area, 'Cotas']] }, extra));
    const AMB = {
      normal: { num: 'A-400int', caja: [0, 0, 12, 7.5, 6, 15] },
      vacia: { num: 'A-403circ', caja: [500, 300, 12, 507, 306, 15] },
      enorme: { num: 'C-411resd', caja: [600, 300, 12, 606, 305, 15] },
      sola: { num: 'A-402circ', caja: [700, 300, 12, 710, 308, 13.5] },   // (la de lo que tiene dentro)
    };
    const ABSURDA = [-2000, -2000, -100, 3000, 3000, 500];
    hab('rm-1', 'Corredor Internamiento', 'A-400int', 45, { caja: AMB.normal.caja, solido: true });
    hab('rm-2', 'Corredor Técnico 01 (4P)', 'A-403circ', 42, { piezasCajas: [['Sólido', AMB.vacia.caja], ['Sólido', [0, 0, 0, 0, 0, 0]]] });
    hab('rm-3', 'Hall', 'C-411resd', 30, { piezasCajas: [['Sólido', AMB.enorme.caja], ['Sólido', ABSURDA]] });
    hab('rm-4', 'Corredor Público 01 (4P)', 'A-402circ', 80, { piezasCajas: [['Sólido', ABSURDA]] });
    // lo que el modelo pone DENTRO del A-402circ (su pestana "Habitación", como el atributo de habitacion de un NWC)
    const dentro = (ext, nombre, cat, caja) => E.push({ ext, nombre, cat, fam: nombre, tip: nombre, nivel: 'Cuarto Nivel', caja, solido: true,
      props: [['Número', 'A-402circ', 'Habitación'], ['Nombre', 'Corredor Público 01 (4P)', 'Habitación']] });
    dentro('su-1', 'Suelo : PIS_(PIS-06)//VINILICO', 'Suelos', [700, 300, 12, 710, 308, 12.05]);
    dentro('eq-1', 'EAE_PROTECTOR DE CAMILLA TIPO 1', 'Equipos especializados', [702, 301, 12.5, 703, 301.2, 13.5]);
    E.push({ ext: 'mu-1', nombre: 'Muro básico [500001]', cat: 'Muros', fam: 'Muro básico', tip: 'Tabique 15 cm', nivel: 'Cuarto Nivel', caja: [0, 0, 12, 7.5, 0.15, 15], solido: true });
    for (let i = 0; i < 40; i++) E.push({ ext: 'si-' + i, nombre: 'SILLA [' + (600000 + i) + ']', cat: 'Mobiliario', fam: 'SILLA', tip: 'Silla', nivel: 'Cuarto Nivel', caja: [300 + i, 100, 12, 300.5 + i, 100.5, 12.9], solido: true });
    const opc = { proyecta: true, dibujaTodos: true, seleccion: true, modelosPrueba: [{ clave: 'vf.SES121', nombre: NWC, capaCategoria: true, capaFamilia: true, solidoItem: true, elementos: E }] };
    const doc = { id: 'urn:adsk.wipprod:dm.lineage:SES121', name: NWC, urn: b64('urn:adsk.wipprod:fs.file:vf.SES121?version=1'), project: 'Revisión_Salud_SES', proj: 'b.p1' };
    const ses = JSON.stringify({ project: 'Revisión_Salud_SES', docs: [doc], nav: { hub: 'b.h1', project: 'b.p1', projectName: 'Revisión_Salud_SES' } });
    // ===== el hospital de prueba de Flujos (el de la v1.414) =====
    const UID = (n) => 'aaaaaaaa-bbbb-4ccc-8ddd-' + String(n).padStart(12, '0') + '-' + n.toString(16).padStart(8, '0');
    const LARGO = { type: 3, units: 'autodesk.unit.unit:meters-1.0.1', precision: 2 };
    const HOSP = []; let n = 5000;
    const amb = (nombre, upss, caja, nivel) => HOSP.push({ ext: UID(++n), nombre: nombre + ' [' + n + ']', cat: 'Habitaciones', fam: 'Habitación', tip: 'Habitación', nivel, caja, props: [['Nombre', nombre, 'Identidad'], ['CGM_Subdepartamento', upss, 'Datos']] });
    const pue = (ancho, caja, nivel) => HOSP.push({ ext: UID(++n), nombre: 'Puerta ' + ancho + ' [' + n + ']', cat: 'Puertas', fam: 'Puerta', tip: 'P ' + ancho, nivel, caja, props: [['Ancho', ancho, 'Cotas', LARGO]] });
    amb('Pasillo de circulacion', 'Circulacion', [0, 4, 0, 30, 6, 3], 'Nivel 1');
    amb('Sala de espera', 'Emergencia', [0, 6, 0, 10, 12, 3], 'Nivel 1');
    amb('Topico de urgencias', 'Emergencia', [10, 6, 0, 20, 12, 3], 'Nivel 1');
    amb('Cuarto de residuos', 'Servicios generales', [20, 6, 0, 30, 12, 3], 'Nivel 1');
    amb('Ascensor montacamillas', 'Circulacion', [28, 0, 0, 30, 4, 3], 'Nivel 1');
    amb('Almacen central de residuos', 'Servicios generales', [12, 0, 0, 18, 4, 3], 'Nivel 1');
    amb('Pasillo de circulacion N2', 'Circulacion', [0, 4, 4, 30, 6, 7], 'Nivel 2');
    amb('Sala de operaciones', 'Centro quirurgico', [0, 6, 4, 15, 12, 7], 'Nivel 2');
    amb('Ascensor montacamillas N2', 'Circulacion', [28, 0, 4, 30, 4, 7], 'Nivel 2');
    pue(0.9, [4, 5.9, 0, 5, 6.1, 2.1], 'Nivel 1'); pue(1.2, [14, 5.9, 0, 15.2, 6.1, 2.1], 'Nivel 1'); pue(0.9, [24, 5.9, 0, 25, 6.1, 2.1], 'Nivel 1');
    pue(1.2, [5, 5.9, 4, 6.2, 6.1, 6.1], 'Nivel 2'); pue(1.0, [15, 3.9, 0, 16, 4.1, 2.1], 'Nivel 1'); pue(1.8, [-0.1, 4.5, 0, 0.1, 5.5, 2.1], 'Nivel 1'); pue(0.9, [2, 6.1, 0, 3, 6.3, 2.1], 'Nivel 1');
    HOSP.push({ ext: UID(++n), nombre: 'Cubierta [' + n + ']', cat: 'Cubiertas', fam: 'Cubierta', tip: 'Losa', nivel: 'Nivel 2', caja: [0, 0, 8, 30, 12, 8.3], props: [] });
    HOSP.push({ ext: UID(++n), nombre: 'Losa N2 [' + n + ']', cat: 'Suelos', fam: 'Losa', tip: 'Losa', nivel: 'Nivel 2', caja: [0, 0, 3.6, 30, 12, 3.9], props: [] });
    const opcH = { modelosPrueba: [{ clave: 'vf.HOSP?version=1', nombre: 'HOSP-ARQ.rvt', elementos: HOSP }], seleccion: true, proyecta: true, edificio: true };
    const docH = { id: 'urn:adsk.wipprod:dm.lineage:HOSP', name: 'HOSP-ARQ.rvt', urn: b64('urn:adsk.wipprod:fs.file:vf.HOSP?version=1'), project: '100017-E.S. SECHURA', proj: 'b.p1' };
    const sesH = JSON.stringify({ project: '100017-E.S. SECHURA', docs: [docH], nav: { hub: 'b.h1', project: 'b.p1', projectName: '100017-E.S. SECHURA' } });
    fs.writeFileSync(path.join(datos, 'conf.json'), JSON.stringify({ B, LIB: libRuta, OPC: opc, SES: ses, OPC_H: opcH, SES_H: sesH, AMB }));
    fs.writeFileSync(path.join(datos, 'v.py'), String.raw`from playwright.sync_api import sync_playwright
import json, sys, os, time
C = json.load(open(sys.argv[1])); B = C["B"]; LIB = open(C["LIB"]).read()
R = {"err": [], "dialogos": []}
def espera(pg, js, ms):
    t0 = time.time()
    while time.time() - t0 < ms / 1000.0:
        try:
            if pg.evaluate(js): return round(time.time() - t0, 2)
        except Exception: pass
        pg.wait_for_timeout(150)
    return None
LISTO = "() => typeof props !== 'undefined' && props.byParam && props.byParam.get(CANON_PREFIX + 'Categoria') && !indiceEnMarcha && models.length > 0 && document.getElementById('busy').classList.contains('hidden') && typeof allRooms !== 'undefined' && allRooms.length > 0"
MALLAS = "() => { const e = viewer._overlays && viewer._overlays.get('vb-flujos'); return e ? e.children.filter(c => !(c instanceof THREE.Light)).length : 0; }"
with sync_playwright() as p:
    b = p.chromium.launch()
    def contexto(opc):
        ctx = b.new_context(viewport={"width": 1600, "height": 950})
        ctx.add_init_script("window.__visorFalsoOpciones = " + json.dumps(opc) + ";")
        ctx.add_init_script("try { if (!localStorage.getItem('visor.modulos.disponibles')) localStorage.setItem('visor.modulos.disponibles', JSON.stringify(['filtros', 'sectores', 'clash', 'planos', 'gis', 'cronograma', 'aconex', 'modelos', 'norma'])); } catch (e) {}")
        ctx.route("**/lmv/**", lambda rt: rt.fulfill(status=200, content_type=("text/css" if rt.request.url.endswith(".css") else "application/javascript"), body=("" if rt.request.url.endswith(".css") else LIB)))
        ctx.route("https://cdnjs.cloudflare.com/**", lambda rt: rt.fulfill(status=200, content_type="application/javascript", body="/* sin red */"))
        ctx.route("**/api/contenido/**", lambda rt: rt.fulfill(status=200, content_type="application/json", body='{"fichas":{}}'))
        ctx.route("**/api/indice/**", lambda rt: rt.fulfill(status=200, content_type="application/json", body='{"hay":false}'))
        ctx.route("**/api/habla", lambda rt: rt.fulfill(status=200, content_type="application/json", body='{"audio":"","mime":"audio/wav"}'))
        ctx.request.post(B + "/api/acceso/admin", data={"usuario": "admin", "clave": "clave-de-prueba"})
        ctx.request.post(B + "/api/__prueba/sesion-autodesk", data={"token": "tk-a", "nombre": "Erick"})
        return ctx
    def pagina(ctx, clave):
        pg = ctx.new_page(); pg.on("pageerror", lambda x: R["err"].append(clave + ": " + str(x)[:300]))
        def dialogo(d):
            R["dialogos"].append(d.message[:200]); d.accept()
        pg.on("dialog", dialogo)
        return pg
    # ===================== 2. ROOM DATA SHEET: ENCUADRAR =====================
    ctx = contexto(C["OPC"]); pg = pagina(ctx, "rds")
    try:
        pg.goto(B + "/acceso"); pg.evaluate("s => localStorage.setItem('visor_session', s)", C["SES"])
        pg.goto(B + "/?interfaz=nueva")
        R["t0"] = espera(pg, LISTO, 90000); pg.wait_for_timeout(600)
        pg.evaluate("() => activaModulo('norma')"); espera(pg, "() => !document.getElementById('nrPanel').classList.contains('hidden')", 10000)
        pg.evaluate("() => document.getElementById('nrTodos').click()"); pg.wait_for_timeout(700)
        pg.evaluate("() => rdsAbre()"); pg.wait_for_timeout(300)
        R["filas"] = pg.evaluate("() => NR.aud.filas.map(f => f.amb)")
        R["rds"] = {}
        for k, a in C["AMB"].items():
            i = pg.evaluate("(num) => NR.aud.filas.findIndex(f => f.amb.indexOf(num) >= 0)", a["num"])
            if i < 0: R["rds"][k] = {"falta": True}; continue
            # lo que daba antes: la caja de TODAS sus piezas (boxOf, la misma suma que hacia rdsCaja)
            crudo = pg.evaluate("(i) => { const o = NR.audOrig[i], b = boxOf(o.mi, o.id); return b ? [b.x1, b.y1, b.z1, b.x2, b.y2, b.z2] : null; }", i)
            pg.evaluate("() => { __visorFalso.seccion = []; __visorFalso.encuadre = null; __visorFalso.fitToView = []; __visorFalso.seleccion = []; }")
            pg.evaluate("(i) => document.querySelector('button[data-rds-enc=\"' + i + '\"]').click()", i); pg.wait_for_timeout(900)
            R["rds"][k] = pg.evaluate("""(x) => { const o = NR.audOrig[x.i]; return { crudo: x.crudo, id: o.id, cajas: (__visorFalso.seccion || []).filter(s => s.indexOf('caja:') === 0).map(s => s.slice(5).split(',').map(Number)),
                encuadre: __visorFalso.encuadre, fit: __visorFalso.fitToView, aviso: document.getElementById('rdsAviso').innerText, ultima: RDS.ultima, vidrio: RDS.vidrio,
                sel: __visorFalso.seleccion.some(s => s.indexOf(o.id) >= 0) }; }""", {"i": i, "crudo": crudo})
        pg.evaluate("() => rdsQuitaCaja()")
    except Exception as x:
        R["err"].append("rds: " + str(x)[:600])
    ctx.close()
    # ===================== 3. FLUJOS HOSPITALARIOS =====================
    ctx = contexto(C["OPC_H"])
    # (lo que la parte 2 dejo en los ajustes del servidor no se mezcla: el ultimo federado es el hospital)
    aj = ctx.request.get(B + "/api/ajustes").json().get("ajustes", {})
    ctx.request.put(B + "/api/ajustes", data={"cambios": {"visor_session": {"valor": C["SES_H"]}}, "borrados": [k for k in aj.keys() if k not in ("visor_session", "visor.modulos.disponibles")]})
    pg = pagina(ctx, "flujos")
    F = "__flujosHospitalarios.FL"
    try:
        pg.goto(B + "/acceso"); pg.evaluate("s => localStorage.setItem('visor_session', s)", C["SES_H"])
        pg.goto(B + "/?interfaz=nueva")
        R["h0"] = espera(pg, LISTO, 90000); pg.wait_for_timeout(800)
        pg.evaluate("() => flAlterna(true)")
        R["h1"] = espera(pg, "() => window.__flujosHospitalarios && " + F + ".red && " + F + ".estado === 'listo'", 30000)
        # A. una ruta dibujada y cerrar la ventana
        pg.select_option('#flVentana [data-fl="A"]', 'u:Emergencia'); pg.select_option('#flVentana [data-fl="B"]', 'u:Centro quirurgico'); pg.click('#flVentana [data-fl="ruta"]'); pg.wait_for_timeout(400)
        R["rutaAntes"] = pg.evaluate("() => ({ mallas: (" + MALLAS + ")(), ruta: !!" + F + ".ruta && !" + F + ".ruta.nada, marcas: " + F + ".marcas })")
        pg.click('#flVentana [data-fl="x"]'); pg.wait_for_timeout(300)
        R["rutaCerrar"] = pg.evaluate("() => ({ mallas: (" + MALLAS + ")(), oculta: document.getElementById('flVentana').classList.contains('hidden'), marcas: " + F + ".marcas, ais: (__visorFalso.aislados || []).slice(-1)[0] })")
        # B. los ambientes pintados por su distancia a la salida (aislados): al cerrar, la vista vuelve
        pg.evaluate("() => flAlterna(true)"); pg.wait_for_timeout(300)
        pg.click('#flVentana [data-fl-tab="sal"]'); pg.wait_for_timeout(500)
        pg.evaluate("() => { const r = document.querySelector('#flVentana svg rect[data-fl-b=\"0\"]'); r.dispatchEvent(new MouseEvent('click', { bubbles: true })); }"); pg.wait_for_timeout(300)
        R["salAntes"] = pg.evaluate("() => ({ ais: (__visorFalso.aislados || []).slice(-1)[0], marcas: " + F + ".marcas })")
        pg.click('#flVentana [data-fl="x"]'); pg.wait_for_timeout(300)
        R["salCerrar"] = pg.evaluate("() => ({ ais: (__visorFalso.aislados || []).slice(-1)[0], marcas: " + F + ".marcas, mallas: (" + MALLAS + ")() })")
        # C. con la ventana ABIERTA, "Restablecer" del visor tambien quita el recorrido
        pg.evaluate("() => flAlterna(true)"); pg.wait_for_timeout(300)
        pg.click('#flVentana [data-fl-tab="ruta"]'); pg.wait_for_timeout(300)
        pg.select_option('#flVentana [data-fl="A"]', 'u:Emergencia'); pg.select_option('#flVentana [data-fl="B"]', 'u:Centro quirurgico'); pg.click('#flVentana [data-fl="ruta"]'); pg.wait_for_timeout(400)
        m0 = pg.evaluate(MALLAS)
        pg.evaluate("() => resetView()"); pg.wait_for_timeout(300)
        R["reset"] = [m0, pg.evaluate(MALLAS)]
        # D. abrir y cerrar sin haber dibujado nada: no toca la vista de nadie
        pg.evaluate("() => flAlterna(false)"); pg.wait_for_timeout(200)
        pg.evaluate("() => { __visorFalso.aislados = []; flAlterna(true); }"); pg.wait_for_timeout(200)
        pg.evaluate("() => flAlterna(false)"); pg.wait_for_timeout(200)
        R["nada"] = pg.evaluate("() => (__visorFalso.aislados || []).length")
    except Exception as x:
        R["err"].append("flujos: " + str(x)[:600])
    b.close()
print(json.dumps(R))
`);
    const salida = await new Promise((resv) => { const pp2 = cp.spawn('python3', [path.join(datos, 'v.py'), path.join(datos, 'conf.json')]); let so = '', se = ''; pp2.stdout.on('data', t => { so += t; }); pp2.stderr.on('data', t => { se += t; }); pp2.on('close', () => resv({ so, se })); });
    let R = null; try { R = JSON.parse(salida.so.trim().split('\n').pop()); } catch (e) { console.log('NO SALIO JSON:', salida.so.slice(-1500), salida.se.slice(-3000)); fallos++; }
    if (R) revisa(R, AMB);
  } finally { proc.kill(); aps.close(); try { fs.unlinkSync(envoltorio); } catch (e) {} }
  fin();

  function revisa(R, AMB) {
    const conMargen = (c) => { const d = Math.hypot(c[3] - c[0], c[4] - c[1], c[5] - c[2]), m = Math.max(0.25, Math.min(1.2, d * 0.06)); return [c[0] - m, c[1] - m, c[2] - m, c[3] + m, c[4] + m, c[5] + m]; };
    const cerca = (a, b, t) => Array.isArray(a) && Array.isArray(b) && a.length === 6 && a.every((v, i) => Math.abs(v - b[i]) <= (t || 0.011));
    const txt = (a) => (a || []).map(v => Math.round(v * 100) / 100).join(', ');
    const X = R.rds || {};
    console.log('--- 2. Room data sheet: "Encuadrar" ---');
    ok(Array.isArray(R.filas) && R.filas.length === 4, 'Auditar TODOS y Room data sheet con los 4 ambientes del NWC: ' + (R.filas || []).join(' | '));
    const N = X.normal || {}, esperadoN = conMargen(AMB.normal.caja);
    ok(N.cajas && N.cajas.length >= 1 && N.cajas.every(c => cerca(c, esperadoN)) && N.encuadre == null && (N.fit || []).some(f => f.indexOf(N.id) >= 0) && !/Ojo:/.test(N.aviso || '') && /Caja del ambiente: 7,5 × 6,0 × 3,0 m\./.test(N.aviso || '') && N.ultima && !N.ultima.corregida && N.vidrio && N.sel,
       'un ambiente NORMAL (A-400int) queda como siempre: su caja de seccion (' + txt((N.cajas || [])[0]) + '), la camara con fitToView y sin "Ojo"; marcado y de vidrio; el aviso dice su medida ("Caja del ambiente: 7,5 × 6,0 × 3,0 m.")');
    const V = X.vacia || {}, esperadoV = conMargen(AMB.vacia.caja);
    ok(cerca(V.crudo, [0, 0, 0, 507, 306, 15], 1e-6), '   ANTES (A-403circ, con una pieza vacia en el origen): la caja iba de ' + txt((V.crudo || []).slice(0, 3)) + ' a ' + txt((V.crudo || []).slice(3)) + ' -lejos, el edificio entero dentro-');
    ok(V.cajas && V.cajas.length >= 1 && V.cajas.every(c => cerca(c, esperadoV)) && cerca(V.encuadre, esperadoV) && /Ojo: Su geometría en el modelo trae 1 pieza\(s\) que no son suyas \(1 vacía\(s\)\)/.test(V.aviso || '') && /Caja del ambiente: 7,0 × 6,0 × 3,0 m\./.test(V.aviso || '') && V.vidrio && V.sel,
       'AHORA: la caja de seccion y la camara van al ambiente (' + txt((V.cajas || [])[0]) + '), y el aviso lo dice: "' + ((V.aviso || '').split('Ojo: ')[1] || '').trim() + '"');
    const G = X.enorme || {}, esperadoG = conMargen(AMB.enorme.caja);
    ok(G.cajas && G.cajas.length >= 1 && G.cajas.every(c => cerca(c, esperadoG)) && cerca(G.encuadre, esperadoG) && /Ojo:/.test(G.aviso || '') && cerca(G.crudo, [-2000, -2000, -100, 3000, 3000, 500], 1e-6),
       'con una pieza DESMESURADA (C-411resd: antes 5.000 m de caja): la caja y la camara, solo su volumen (' + txt((G.cajas || [])[0]) + ')');
    const A = X.sola || {}, esperadoA = conMargen(AMB.sola.caja);
    ok(A.cajas && A.cajas.length >= 1 && A.cajas.every(c => cerca(c, esperadoA)) && cerca(A.encuadre, esperadoA) && A.ultima && A.ultima.via === 'contenido' && A.ultima.elementos === 2 && /se encuadró con los 2 elemento\(s\) que el modelo pone en este ambiente/.test(A.aviso || ''),
       'cuya UNICA pieza es absurda (A-402circ): se encuadra con lo que el modelo pone dentro (su pestana "Habitación", Número A-402circ: el suelo y el protector de camilla): ' + txt((A.cajas || [])[0]));
    console.log('--- 3. Flujos hospitalarios ---');
    const ra = R.rutaAntes || {}, rc = R.rutaCerrar || {};
    ok(R.h1 != null && ra.ruta && ra.mallas > 2 && ra.marcas === true, 'la ruta Emergencia -> Centro quirurgico, dibujada en el modelo (' + ra.mallas + ' piezas en la escena del recorrido)');
    ok(rc.oculta && rc.mallas === 0 && rc.marcas === false && Array.isArray(rc.ais) && rc.ais.length === 0, 'AL CERRAR la ventana el recorrido se va (' + ra.mallas + ' -> ' + rc.mallas + ' piezas) y la vista vuelve (nada aislado)');
    const sa = R.salAntes || {}, sc = R.salCerrar || {};
    ok(Array.isArray(sa.ais) && sa.ais.length > 0 && sa.marcas === true && Array.isArray(sc.ais) && sc.ais.length === 0 && sc.marcas === false && sc.mallas === 0,
       'los ambientes pintados por su distancia a la salida (' + (sa.ais || []).length + ' aislados): al cerrar, la vista vuelve como estaba');
    ok(R.reset && R.reset[0] > 2 && R.reset[1] === 0, '"Restablecer" del visor tambien quita el recorrido (' + (R.reset || []).join(' -> ') + ' piezas)');
    ok(R.nada === 0, 'abrir y cerrar Flujos sin dibujar nada no toca la vista (' + R.nada + ' cambios de aislamiento)');
    ok(R.err.length === 0, 'sin errores de JavaScript' + (R.err.length ? ': ' + R.err.join(' | ') : ''));
    ok(R.dialogos.length === 0, 'sin ventanas de alerta' + (R.dialogos.length ? ': ' + R.dialogos.join(' | ') : ''));
  }
  function fin() { console.log(fallos ? '\n' + fallos + ' FALLO(S)' : '\nTODO OK'); process.exit(fallos ? 1 : 0); }
})();
