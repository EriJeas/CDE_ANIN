/*
 * PRUEBAS v1.428 — Los filtros del Inventario ya no saltan al marcar y desmarcar.
 *
 * Lo pedido (28/10, imagen 4): "cuando selecciono un elemento va bien, pero cuando lo desmarco la ventana de la izquierda se
 * regresa hasta la parte superior y toca volver a bajar para seleccionar otro elemento".
 *
 * Por que pasaba: al marcar un valor, las OTRAS secciones se recalculan (como en Tandem) y se achican -Ambientes queda solo
 * con los que tienen ese valor dentro-; al desmarcarlo vuelven a crecer y empujan hacia abajo lo que estaba debajo. El valor
 * que tocaste se iba de la vista.
 *
 * El visor real con el Autodesk de mentira y el mismo modelo de la v1.427 (un NWC de Revit: 16 ambientes, muros, puertas,
 * inodoros en piezas y 1.200 sillas fuera de los ambientes). Con la seccion Ambientes desplegada ("mas") y la lista bajada
 * hasta las categorias, se marca y desmarca "Mobiliario" con el raton, como lo hace el usuario, y se mide donde queda.
 *
 *   node pruebas-v428.js
 */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process'), http = require('http');
let fallos = 0;
const ok = (c, m) => { if (c) console.log('  OK  ' + m); else { console.log('FALLO ' + m); fallos++; } };
const leer = (f) => fs.readFileSync(f, 'utf8');
const html = leer('public/index.html'), inv = leer('public/js/inventario.js');

console.log('--- 0. Donde esta cada cosa ---');
ok(/<script src="js\/app\.js\?v=547"><\/script>\s*<script src="js\/inventario\.js\?v=547"><\/script>/.test(html), 'index.html carga app.js e inventario.js con el token de cache vigente');
ok(inv.includes('function anclaDe(el) {') && inv.includes('function buscaAncla(host, a) {') && inv.includes("host.addEventListener('change', (e) => { INV.ancla = anclaDe(e.target); }, true);"),
   'inventario.js: al tocar un filtro se anota donde estaba en pantalla, y al redibujar se deja en el mismo sitio');

(async () => {
  console.log('--- 1. El visor real (Autodesk de mentira) ---');
  const { VISOR_FALSO, threeMin, b64 } = require('./pruebas-datos/autodesk-de-mentira');
  const tres = threeMin(); if (!tres) { console.log('FALTA three.js r71 para la biblioteca de mentira'); fallos++; return fin(); }
  const aps = http.createServer((req, res) => { res.writeHead(404, { 'Content-Type': 'application/json' }); res.end('{"errors":[{"detail":"no existe en el APS de mentira"}]}'); });
  await new Promise(r0 => aps.listen(0, '127.0.0.1', r0));
  const datos = fs.mkdtempSync(path.join(os.tmpdir(), 'v428-')), puerto = 44400 + Math.floor(Math.random() * 90), B = 'http://127.0.0.1:' + puerto;
  const env = Object.assign({}, process.env, { PORT: String(puerto), DATOS_DIR: datos, HORA_CIERRE: '24', HORA_APERTURA: '0', ADMIN_USER: 'admin', ADMIN_PASS: 'clave-de-prueba', PRUEBA_SESION: '1',
    APS_API_BASE: 'http://127.0.0.1:' + aps.address().port, LMV_VERSION: '7.99' });
  for (const k of ['GH_TOKEN', 'GH_REPO', 'DATOS_CLAVE', 'VISOR_ACCESO', 'GEMINI_API_KEY', 'GROQ_API_KEY', 'ANTHROPIC_API_KEY']) delete env[k];
  const envoltorio = path.join(process.cwd(), '_srv-prueba-v428.js');
  fs.writeFileSync(envoltorio, leer('server.js').replace("const API_BASE = 'https://developer.api.autodesk.com';", "const API_BASE = process.env.APS_API_BASE || 'https://developer.api.autodesk.com';"));
  const proc = cp.spawn(process.execPath, [envoltorio], { env, cwd: process.cwd() }); let log = ''; proc.stdout.on('data', t => { log += t; }); proc.stderr.on('data', t => { log += t; });
  const pide = (r) => new Promise((resv) => { const q = http.request({ host: '127.0.0.1', port: puerto, path: r, method: 'GET', timeout: 5000 }, (x) => { x.resume(); x.on('end', () => resv(x.statusCode)); }); q.on('error', () => resv(0)); q.on('timeout', () => { q.destroy(); resv(0); }); q.end(); });
  let listo = false; for (let i = 0; i < 80 && !listo; i++) { await new Promise(r0 => setTimeout(r0, 400)); listo = (await pide('/acceso')) === 200; }
  ok(listo, 'el servidor arranca'); if (!listo) { console.log(log.slice(-1500)); proc.kill(); aps.close(); return fin(); }
  try {
    const libRuta = path.join(datos, 'viewer3D.min.js'); fs.writeFileSync(libRuta, tres + '\n;\n' + VISOR_FALSO);
    const NWC = '100020-CNSG001-121-ZZ-MD-AR-101010.nwc', elementos = [];
    const NOMB = ['Sala de Espera', 'Consultorio de Odontología General', 'Sala de Partos', 'Terraza Jardín', 'Almacén General', 'Laboratorio de Hematología', 'Toma de Muestras', 'Jefatura'];
    let n = 0;
    for (const [nv, z] of [['Primer Nivel', 0], ['Segundo Nivel', 4]]) {
      NOMB.forEach((nom, i) => {
        const x = (i % 4) * 10, y = Math.floor(i / 4) * 10, num = 'A-' + (nv === 'Primer Nivel' ? 1 : 2) + String(i + 1).padStart(2, '0');
        n++; elementos.push({ ext: 'rm-' + n, nombre: nom + ' ' + num, cat: 'Habitaciones', fam: 'Habitaciones', tip: 'Habitaciones', nivel: nv, caja: [x, y, z, x + 7.5, y + 7.5, z + 3], solido: true,
          props: [['Nombre', nom, 'Datos de identidad'], ['Número', num, 'Datos de identidad']] });
        n++; elementos.push({ ext: 'mu-' + n, nombre: 'Muro básico [' + (500000 + n) + ']', cat: 'Muros', fam: 'Muro básico', tip: 'Tabique 15 cm', nivel: nv, caja: [x, y, z, x + 7.5, y + 0.15, z + 3], solido: true, props: [['CGM_Partida', 'A-07 TABIQUERIA', 'Datos de identidad']] });
        n++; elementos.push({ ext: 'pu-' + n, nombre: 'Puerta simple [' + (500000 + n) + ']', cat: 'Puertas', fam: 'Puerta simple', tip: '0.90 x 2.10', nivel: nv, caja: [x + 3, y, z, x + 3.9, y + 0.15, z + 2.1], solido: true, props: [['CGM_Partida', 'A-12 CARPINTERIA', 'Datos de identidad']] });
        n++; elementos.push({ ext: 'ap-' + n, nombre: 'APS_INODORO (C-1a)', cat: 'Aparatos sanitarios', fam: 'APS_INODORO', tip: 'C-1a', nivel: nv, caja: [x + 1, y + 1, z, x + 1.7, y + 1.5, z + 0.8],
          piezas: ['Ceramica Vitrificada', 'Plástico', 'Acero Galvanizado'] });
      });
    }
    for (let i = 0; i < 1200; i++) { n++; const x = 200 + (i % 40) * 1.2, y = Math.floor(i / 40) * 1.2; elementos.push({ ext: 'si-' + n, nombre: 'SILLA [' + (600000 + n) + ']', cat: 'Mobiliario', fam: 'SILLA', tip: 'Silla apilable', nivel: 'Primer Nivel', caja: [x, y, 0, x + 0.5, y + 0.5, 0.9], solido: true }); }
    const opc = { proyecta: true, dibujaTodos: true, seleccion: true, modelosPrueba: [{ clave: 'vf.SES121', nombre: NWC, capaCategoria: true, capaFamilia: true, solidoItem: true, elementos }] };
    const doc = { id: 'urn:adsk.wipprod:dm.lineage:SES121', name: NWC, urn: b64('urn:adsk.wipprod:fs.file:vf.SES121?version=1'), project: 'Revisión_Salud_SES', proj: 'b.p1' };
    const ses = JSON.stringify({ project: 'Revisión_Salud_SES', docs: [doc], nav: { hub: 'b.h1', project: 'b.p1', projectName: 'Revisión_Salud_SES' } });
    fs.writeFileSync(path.join(datos, 'conf.json'), JSON.stringify({ B, LIB: libRuta, OPC: opc, SES: ses }));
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
LISTO = "() => typeof props !== 'undefined' && props.byParam && props.byParam.get(CANON_PREFIX + 'Categoria') && !indiceEnMarcha && models.length > 0 && document.getElementById('busy').classList.contains('hidden') && typeof rooms !== 'undefined' && rooms.length > 0"
INVLISTO = "() => window.Inventario && Inventario.activo && Inventario.filas && Inventario.filas.length > 0 && Inventario.amb && Inventario.amb.estado === 'listo' && document.getElementById('busy').classList.contains('hidden')"
# donde esta un valor de una seccion, respecto de la parte de arriba del panel de filtros (y si se ve)
DONDE = """([f, v]) => { const host = document.getElementById('invFacetas'), sec = [...host.querySelectorAll('.ifs')].find(s => s.getAttribute('data-f') === f);
    const i = sec && [...sec.querySelectorAll('input[data-v]')].find(x => x.getAttribute('data-v') === v); if (!i) return null;
    const r = i.closest('.ifv').getBoundingClientRect(), h = host.getBoundingClientRect();
    return { y: Math.round(r.top - h.top), visible: r.top >= h.top - 1 && r.bottom <= h.bottom + 1, marcado: i.checked, st: Math.round(host.scrollTop), alto: host.scrollHeight }; }"""
SEL = 'input[data-v="Mobiliario"]'
with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={"width": 1600, "height": 950})
    ctx.add_init_script("window.__visorFalsoOpciones = " + json.dumps(C["OPC"]) + ";")
    ctx.route("**/lmv/**", lambda rt: rt.fulfill(status=200, content_type=("text/css" if rt.request.url.endswith(".css") else "application/javascript"), body=("" if rt.request.url.endswith(".css") else LIB)))
    ctx.route("https://cdnjs.cloudflare.com/**", lambda rt: rt.fulfill(status=200, content_type="application/javascript", body="/* sin red */"))
    ctx.route("**/api/contenido/**", lambda rt: rt.fulfill(status=200, content_type="application/json", body='{"fichas":{}}'))
    ctx.route("**/api/indice/**", lambda rt: rt.fulfill(status=200, content_type="application/json", body='{"hay":false}'))
    ctx.route("**/api/habla", lambda rt: rt.fulfill(status=200, content_type="application/json", body='{"audio":"","mime":"audio/wav"}'))
    ctx.request.post(B + "/api/acceso/admin", data={"usuario": "admin", "clave": "clave-de-prueba"})
    ctx.request.post(B + "/api/__prueba/sesion-autodesk", data={"token": "tk-a", "nombre": "Erick"})
    pg = ctx.new_page(); pg.on("pageerror", lambda x: R["err"].append(str(x)[:300]))
    def dialogo(d):
        R["dialogos"].append(d.message[:200]); d.accept()
    pg.on("dialog", dialogo)
    try:
        pg.goto(B + "/acceso"); pg.evaluate("s => localStorage.setItem('visor_session', s)", C["SES"])
        pg.goto(B + "/?interfaz=nueva")
        R["t0"] = espera(pg, LISTO, 90000)
        pg.wait_for_timeout(600)
        pg.evaluate("() => { if (document.getElementById('roomsDock').classList.contains('hidden')) toggleDock(); setDockMode('inv'); }")
        R["tAbre"] = espera(pg, INVLISTO, 60000)
        pg.wait_for_timeout(300)
        # Ambientes desplegada ("mas"): la seccion larga que queda ARRIBA de las categorias
        pg.click('#invFacetas [data-mas="amb"]'); pg.wait_for_timeout(300)
        # se baja la lista hasta que "Mobiliario" quede abajo, como en la captura (con la rueda del raton)
        pg.hover('#invFacetas');
        for _ in range(40):
            d = pg.evaluate(DONDE, ["cat", "Mobiliario"])
            if d and d["visible"] and d["y"] > 120: break
            pg.mouse.wheel(0, 60); pg.wait_for_timeout(60)
        R["antes"] = pg.evaluate(DONDE, ["cat", "Mobiliario"])
        # MARCAR con el raton
        pg.click('#invFacetas .ifs[data-f="cat"] ' + SEL); pg.wait_for_timeout(400)
        R["marcado"] = pg.evaluate(DONDE, ["cat", "Mobiliario"])
        R["filasMarcado"] = pg.evaluate("() => Inventario.filas.length")
        R["ambMarcado"] = pg.evaluate("() => document.querySelectorAll('#invFacetas .ifs[data-f=\"amb\"] .ifv').length")
        # DESMARCAR con el raton (aqui saltaba)
        pg.click('#invFacetas .ifs[data-f="cat"] ' + SEL); pg.wait_for_timeout(400)
        R["desmarcado"] = pg.evaluate(DONDE, ["cat", "Mobiliario"])
        R["filasDesmarcado"] = pg.evaluate("() => Inventario.filas.length")
        R["ambDesmarcado"] = pg.evaluate("() => document.querySelectorAll('#invFacetas .ifs[data-f=\"amb\"] .ifv').length")
        # otro valor enseguida, sin volver a bajar: el que sigue ("Aparatos sanitarios")
        d = pg.evaluate(DONDE, ["cat", "Aparatos sanitarios"])
        R["puertasAntes"] = d
        if d and d["visible"]:
            pg.click('#invFacetas .ifs[data-f="cat"] input[data-v="Aparatos sanitarios"]'); pg.wait_for_timeout(400)
            R["puertasMarcado"] = pg.evaluate(DONDE, ["cat", "Aparatos sanitarios"])
            R["filasPuertas"] = pg.evaluate("() => Inventario.filas.length")
            pg.click('#invFacetas .ifs[data-f="cat"] input[data-v="Aparatos sanitarios"]'); pg.wait_for_timeout(400)
            R["puertasDesmarcado"] = pg.evaluate(DONDE, ["cat", "Aparatos sanitarios"])
        # un redibujo que no viene de un clic (p. ej. el visor cambia la seleccion): el panel no se mueve
        st = pg.evaluate("() => document.getElementById('invFacetas').scrollTop")
        pg.evaluate("() => Inventario.repinta()"); pg.wait_for_timeout(200)
        R["redibujo"] = [st, pg.evaluate("() => document.getElementById('invFacetas').scrollTop")]
        # "menos" en Ambientes: la seccion se achica; su boton queda donde se toco
        R["menosAntes"] = pg.evaluate("() => { const host = document.getElementById('invFacetas'), m = host.querySelector('[data-mas=\"amb\"]'); m.scrollIntoView({ block: 'center' }); const r = m.getBoundingClientRect(), h = host.getBoundingClientRect(); return { y: Math.round(r.top - h.top), txt: m.textContent.trim() }; }")
        pg.click('#invFacetas [data-mas="amb"]'); pg.wait_for_timeout(300)
        R["menosDespues"] = pg.evaluate("() => { const host = document.getElementById('invFacetas'), m = host.querySelector('[data-mas=\"amb\"]'); const r = m.getBoundingClientRect(), h = host.getBoundingClientRect(); return { y: Math.round(r.top - h.top), visible: r.top >= h.top - 1 && r.bottom <= h.bottom + 1, txt: m.textContent.trim() }; }")
    except Exception as x:
        R["excepcion"] = str(x)[:800]
    b.close()
print(json.dumps(R))
`);
    const salida = await new Promise((resv) => { const pp2 = cp.spawn('python3', [path.join(datos, 'v.py'), path.join(datos, 'conf.json')]); let so = '', se = ''; pp2.stdout.on('data', t => { so += t; }); pp2.stderr.on('data', t => { se += t; }); pp2.on('close', () => resv({ so, se })); });
    let R = null; try { R = JSON.parse(salida.so.trim().split('\n').pop()); } catch (e) { console.log('NO SALIO JSON:', salida.so.slice(-1500), salida.se.slice(-3000)); fallos++; }
    if (R) revisa(R);
  } finally { proc.kill(); aps.close(); try { fs.unlinkSync(envoltorio); } catch (e) {} }
  fin();

  function revisa(R) {
    if (R.excepcion) console.log('  (excepcion en el navegador: ' + R.excepcion + ')');
    const A = R.antes || {}, M = R.marcado || {}, D = R.desmarcado || {};
    ok(R.tAbre != null && A.visible && A.st > 0 && A.y > 120, 'el panel de filtros bajado hasta las categorias (Ambientes desplegada arriba): "Mobiliario" a ' + A.y + ' px del borde, panel bajado ' + A.st + ' px');
    ok(M.marcado === true && R.filasMarcado === 1200 && R.ambMarcado < 5 && M.visible && Math.abs(M.y - A.y) <= 2,
       'MARCAR "Mobiliario": la tabla queda en ' + R.filasMarcado + ' filas, Ambientes se achica a ' + R.ambMarcado + ' valor(es) y "Mobiliario" sigue donde estaba (' + A.y + ' -> ' + M.y + ' px)');
    ok(D.marcado === false && R.filasDesmarcado === 1264 && R.ambDesmarcado >= 17 && D.visible && Math.abs(D.y - A.y) <= 2,
       'DESMARCARLO: Ambientes vuelve a crecer (' + R.ambDesmarcado + ' valores) y "Mobiliario" NO se va: sigue a ' + D.y + ' px (antes saltaba; panel bajado ' + A.st + ' -> ' + D.st + ' px)');
    const PA = R.puertasAntes || {}, PM = R.puertasMarcado || {}, PD = R.puertasDesmarcado || {};
    ok(PA.visible && R.filasPuertas === 16 && PM.visible && PD.visible && Math.abs(PM.y - PA.y) <= 2 && Math.abs(PD.y - PA.y) <= 2,
       '   enseguida se marca y desmarca otro ("Aparatos sanitarios", ' + R.filasPuertas + ' filas) sin volver a bajar: ' + PA.y + ' -> ' + PM.y + ' -> ' + PD.y + ' px');
    ok(R.redibujo && R.redibujo[0] > 0 && R.redibujo[0] === R.redibujo[1], '   un redibujo que no viene de un clic (el visor cambia la seleccion) deja el panel donde estaba (' + (R.redibujo || []).join(' -> ') + ' px)');
    const m0 = R.menosAntes || {}, m1 = R.menosDespues || {};
    ok(/menos/.test(m0.txt || '') && /mas/.test(m1.txt || '') && m1.visible && Math.abs(m1.y - m0.y) <= 2, '   "menos" en Ambientes: la seccion se pliega y su boton queda bajo el raton (' + m0.y + ' -> ' + m1.y + ' px)');
    ok(R.err.length === 0, 'sin errores de JavaScript' + (R.err.length ? ': ' + R.err.join(' | ') : ''));
    ok(R.dialogos.length === 0, 'sin ventanas de alerta' + (R.dialogos.length ? ': ' + R.dialogos.join(' | ') : ''));
  }
  function fin() { console.log(fallos ? '\n' + fallos + ' FALLO(S)' : '\nTODO OK'); process.exit(fallos ? 1 : 0); }
})();
