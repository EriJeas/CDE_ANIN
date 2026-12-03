/*
 * PRUEBAS v1.427 — El INVENTARIO al estilo de Autodesk Tandem.
 *
 * Lo pedido (28/10): "el inventario no reconoce la categoria de habitaciones... siento muy tieso ese inventario, deberia ser
 * similar o mejor que lo que ofrece Autodesk Tandem; de momento me centraria en lo senalado en la imagen 2": los filtros de
 * la izquierda (Spaces con su cuenta, Classifications, categorias), los botones de la tabla (filtro, columnas, agrupar) con la
 * ventana de columnas, y la tabla con sus columnas y el pie (cuenta, promedio).
 *
 * El visor real con el Autodesk de mentira y un modelo armado como un NWC de Revit (Archivo > Nivel > Categoria > elemento >
 * piezas): 16 ambientes en 2 niveles, cada uno con un muro, una puerta y un inodoro (en piezas con el nombre de su material:
 * "Ceramica Vitrificada", "Plástico", "Acero Galvanizado"), y 1.200 sillas fuera de los ambientes.
 *
 *   node pruebas-v427.js
 */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process'), http = require('http');
let fallos = 0;
const ok = (c, m) => { if (c) console.log('  OK  ' + m); else { console.log('FALLO ' + m); fallos++; } };
const leer = (f) => fs.readFileSync(f, 'utf8');
const SALIDA = fs.existsSync('/mnt/user-data/outputs') ? '/mnt/user-data/outputs' : os.tmpdir();
const html = leer('public/index.html'), app = leer('public/js/app.js'), inv = leer('public/js/inventario.js');

console.log('--- 0. Donde esta cada cosa ---');
ok(/<script src="js\/app\.js\?v=547"><\/script>\s*<script src="js\/inventario\.js\?v=547"><\/script>/.test(html), 'index.html carga inventario.js (despues de app.js) con el token de cache vigente');
ok(app.includes("if (window.Inventario && typeof Inventario.pinta === 'function') return Inventario.pinta();") && app.includes("if (window.Inventario && typeof Inventario.modo === 'function') Inventario.modo(m);") &&
   app.includes("try { for (const c of invCols) enUso.add(c); if (window.Inventario && Inventario.clasif) enUso.add(Inventario.clasif); } catch (e) {}") &&
   /let boxCola = null, boxSilencio = false, boxIdxAvance = 0;/.test(app) && /function ensureBoxIndex\(done, silencioso\)/.test(app),
   'app.js: la pestana Inventario la dibuja inventario.js (el de antes queda de respaldo); las columnas y la clasificacion leidas bajo demanda no se sueltan; el indice de cajas se arma una vez para todos los que lo piden (en silencio si lo pide el inventario)');
ok(inv.includes("'Filtros</button>'") && inv.includes("'Columnas</button>'") && inv.includes("<select id=\"invGrupo\"></select>") && inv.includes("{ id: 'amb', titulo: 'Ambientes' }") && inv.includes("{ id: 'clasif', titulo: 'Clasificación', param: clasifParam() }"),
   'inventario.js: botones Filtros, Columnas y Agrupar; secciones Niveles, Ambientes, Clasificacion, Categorias (y Modelos)');

(async () => {
  console.log('--- 1. El visor real (Autodesk de mentira) ---');
  const { VISOR_FALSO, threeMin, b64 } = require('./pruebas-datos/autodesk-de-mentira');
  const tres = threeMin(); if (!tres) { console.log('FALTA three.js r71 para la biblioteca de mentira'); fallos++; return fin(); }
  const aps = http.createServer((req, res) => { res.writeHead(404, { 'Content-Type': 'application/json' }); res.end('{"errors":[{"detail":"no existe en el APS de mentira"}]}'); });
  await new Promise(r0 => aps.listen(0, '127.0.0.1', r0));
  const datos = fs.mkdtempSync(path.join(os.tmpdir(), 'v427-')), puerto = 44300 + Math.floor(Math.random() * 90), B = 'http://127.0.0.1:' + puerto;
  const env = Object.assign({}, process.env, { PORT: String(puerto), DATOS_DIR: datos, HORA_CIERRE: '24', HORA_APERTURA: '0', ADMIN_USER: 'admin', ADMIN_PASS: 'clave-de-prueba', PRUEBA_SESION: '1',
    APS_API_BASE: 'http://127.0.0.1:' + aps.address().port, LMV_VERSION: '7.99' });
  for (const k of ['GH_TOKEN', 'GH_REPO', 'DATOS_CLAVE', 'VISOR_ACCESO', 'GEMINI_API_KEY', 'GROQ_API_KEY', 'ANTHROPIC_API_KEY']) delete env[k];
  const envoltorio = path.join(process.cwd(), '_srv-prueba-v427.js');
  fs.writeFileSync(envoltorio, leer('server.js').replace("const API_BASE = 'https://developer.api.autodesk.com';", "const API_BASE = process.env.APS_API_BASE || 'https://developer.api.autodesk.com';"));
  const proc = cp.spawn(process.execPath, [envoltorio], { env, cwd: process.cwd() }); let log = ''; proc.stdout.on('data', t => { log += t; }); proc.stderr.on('data', t => { log += t; });
  const pide = (r) => new Promise((resv) => { const q = http.request({ host: '127.0.0.1', port: puerto, path: r, method: 'GET', timeout: 5000 }, (x) => { x.resume(); x.on('end', () => resv(x.statusCode)); }); q.on('error', () => resv(0)); q.on('timeout', () => { q.destroy(); resv(0); }); q.end(); });
  let listo = false; for (let i = 0; i < 80 && !listo; i++) { await new Promise(r0 => setTimeout(r0, 400)); listo = (await pide('/acceso')) === 200; }
  ok(listo, 'el servidor arranca'); if (!listo) { console.log(log.slice(-1500)); proc.kill(); aps.close(); return fin(); }
  try {
    const libRuta = path.join(datos, 'viewer3D.min.js'); fs.writeFileSync(libRuta, tres + '\n;\n' + VISOR_FALSO);
    const NWC = '100020-CNSG001-121-ZZ-MD-AR-101010.nwc', elementos = [];
    const NOMB = ['Sala de Espera', 'Consultorio de Odontología General', 'Sala de Partos', 'Terraza Jardín', 'Almacén General', 'Laboratorio de Hematología', 'Toma de Muestras', 'Jefatura'];
    const AREA = [12.35, 26.67, 31.5, 18.26, 20.4, 18.0, 9.6, 12.0];
    let n = 0;
    for (const [nv, z] of [['Primer Nivel', 0], ['Segundo Nivel', 4]]) {
      NOMB.forEach((nom, i) => {
        const x = (i % 4) * 10, y = Math.floor(i / 4) * 10, num = 'A-' + (nv === 'Primer Nivel' ? 1 : 2) + String(i + 1).padStart(2, '0');
        n++; elementos.push({ ext: 'rm-' + n, nombre: nom + ' ' + num, cat: 'Habitaciones', fam: 'Habitaciones', tip: 'Habitaciones', nivel: nv, caja: [x, y, z, x + 7.5, y + 7.5, z + 3], solido: true,
          props: [['Nombre', nom, 'Datos de identidad'], ['Número', num, 'Datos de identidad'], ['Área', AREA[i], 'Cotas']] });
        n++; elementos.push({ ext: 'mu-' + n, nombre: 'Muro básico [' + (500000 + n) + ']', cat: 'Muros', fam: 'Muro básico', tip: 'Tabique 15 cm', nivel: nv, caja: [x, y, z, x + 7.5, y + 0.15, z + 3], solido: true, props: [['CGM_Partida', 'A-07 TABIQUERIA', 'Datos de identidad']] });
        n++; elementos.push({ ext: 'pu-' + n, nombre: 'Puerta simple [' + (500000 + n) + ']', cat: 'Puertas', fam: 'Puerta simple', tip: '0.90 x 2.10', nivel: nv, caja: [x + 3, y, z, x + 3.9, y + 0.15, z + 2.1], solido: true, props: [['CGM_Partida', 'A-12 CARPINTERIA', 'Datos de identidad']] });
        n++; elementos.push({ ext: 'ap-' + n, nombre: 'APS_INODORO (C-1a)', cat: 'Aparatos sanitarios', fam: 'APS_INODORO', tip: 'C-1a', nivel: nv, caja: [x + 1, y + 1, z, x + 1.7, y + 1.5, z + 0.8],
          piezas: ['Ceramica Vitrificada', 'Plástico', 'Acero Galvanizado'] });
      });
    }
    for (let i = 0; i < 1200; i++) { n++; const x = 200 + (i % 40) * 1.2, y = Math.floor(i / 40) * 1.2; elementos.push({ ext: 'si-' + n, nombre: 'SILLA [' + (600000 + n) + ']', cat: 'Mobiliario', fam: 'SILLA', tip: 'Silla apilable', nivel: 'Primer Nivel', caja: [x, y, 0, x + 0.5, y + 0.5, 0.9], solido: true }); }
    const esperado = { total: 16 * 4 + 1200, hab: 16, muros: 16, aps: 16, sillas: 1200, areaProm: AREA.reduce((s, a) => s + a, 0) / AREA.length };
    const opc = { proyecta: true, dibujaTodos: true, seleccion: true, modelosPrueba: [{ clave: 'vf.SES121', nombre: NWC, capaCategoria: true, capaFamilia: true, solidoItem: true, elementos }] };
    const doc = { id: 'urn:adsk.wipprod:dm.lineage:SES121', name: NWC, urn: b64('urn:adsk.wipprod:fs.file:vf.SES121?version=1'), project: 'Revisión_Salud_SES', proj: 'b.p1' };
    const ses = JSON.stringify({ project: 'Revisión_Salud_SES', docs: [doc], nav: { hub: 'b.h1', project: 'b.p1', projectName: 'Revisión_Salud_SES' } });
    // ===== 2. un modelo GRANDE (60.000 sillas mas), con el indice liviano: lo que pidio la revision =====
    const SILLAS = Number(process.env.V427_SILLAS) || 60000, grande = elementos.filter(e => e.cat !== 'Mobiliario').map(e => Object.assign({}, e, { ext: 'g' + e.ext }));
    const OBS = { 7: '=1+2', 8: '-Ver nota', 9: '-3,5', 10: '@SUMA(A1)' };
    for (let i = 0; i < SILLAS; i++) {
      const x = 200 + (i % 250) * 1.2, y = Math.floor(i / 250) * 1.2, pr = [['Fabricante', 'Fab ' + (i % 5), 'Datos de identidad']];
      pr.push(['Observación', OBS[i] || 'Conforme', 'Datos de identidad']);
      grande.push({ ext: 'gs-' + i, nombre: 'SILLA [' + (700000 + i) + ']', cat: 'Mobiliario', fam: 'SILLA', tip: 'Silla apilable', nivel: 'Primer Nivel', caja: [x, y, 0, x + 0.5, y + 0.5, 0.9], solido: true, props: pr });
    }
    const NWC2 = '100020-CNSG001-121-ZZ-MD-AR-GRANDE.nwc';
    const opc2 = { proyecta: true, dibujaTodos: true, seleccion: true, modelosPrueba: [{ clave: 'vf.GRA427', nombre: NWC2, capaCategoria: true, capaFamilia: true, solidoItem: true, elementos: grande }] };
    // (otro proyecto: lo que la parte 1 dejo guardado en el servidor -el auditor, los modulos abiertos- no se mezcla)
    const doc2 = { id: 'urn:adsk.wipprod:dm.lineage:GRA427', name: NWC2, urn: b64('urn:adsk.wipprod:fs.file:vf.GRA427?version=1'), project: 'Revisión_Grande', proj: 'b.p2' };
    const ses2 = JSON.stringify({ project: 'Revisión_Grande', docs: [doc2], nav: { hub: 'b.h1', project: 'b.p2', projectName: 'Revisión_Grande' } });
    esperado.grande = SILLAS + 64;
    fs.writeFileSync(path.join(datos, 'conf.json'), JSON.stringify({ B, LIB: libRuta, OPC: opc, SES: ses, OPC2: opc2, SES2: ses2, SAL: SALIDA, CSV: path.join(datos, 'inv.csv'), CSV2: path.join(datos, 'inv2.csv'), soloGrande: !!process.env.V427_SOLO_GRANDE }));
    fs.writeFileSync(path.join(datos, 'v.py'), String.raw`from playwright.sync_api import sync_playwright
import json, sys, os, time
C = json.load(open(sys.argv[1])); B = C["B"]; LIB = open(C["LIB"]).read(); SAL = C["SAL"]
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
CU = "(f) => Inventario.prueba.cuentas(f)"
def abre(pg):
    pg.evaluate("() => { if (document.getElementById('roomsDock').classList.contains('hidden')) toggleDock(); setDockMode('inv'); }")
    return espera(pg, INVLISTO, 60000)
def marca(pg, f, valor):
    pg.evaluate("([f, v]) => { const i = [...document.querySelectorAll('#invFacetas .ifs[data-f=\"' + f + '\"] input[data-v]')].find(x => x.getAttribute('data-v') === v); if (!i) throw new Error('no esta ' + v); i.click(); }", [f, valor])
    pg.wait_for_timeout(250)
with sync_playwright() as p:
    b = p.chromium.launch()
    def contexto(opc, extra):
        ctx = b.new_context(viewport={"width": 1600, "height": 950}, accept_downloads=True)
        ctx.add_init_script("window.__visorFalsoOpciones = " + json.dumps(opc) + ";")
        ctx.add_init_script("try { if (!localStorage.getItem('visor.modulos.disponibles')) localStorage.setItem('visor.modulos.disponibles', JSON.stringify(['filtros', 'sectores', 'clash', 'planos', 'gis', 'cronograma', 'aconex', 'modelos', 'norma'])); } catch (e) {}" + extra)
        ctx.route("**/lmv/**", lambda rt: rt.fulfill(status=200, content_type=("text/css" if rt.request.url.endswith(".css") else "application/javascript"), body=("" if rt.request.url.endswith(".css") else LIB)))
        ctx.route("https://cdnjs.cloudflare.com/**", lambda rt: rt.fulfill(status=200, content_type="application/javascript", body="/* sin red */"))
        ctx.route("**/api/contenido/**", lambda rt: rt.fulfill(status=200, content_type="application/json", body='{"fichas":{}}'))
        ctx.route("**/api/indice/**", lambda rt: rt.fulfill(status=200, content_type="application/json", body='{"hay":false}'))
        ctx.route("**/api/habla", lambda rt: rt.fulfill(status=200, content_type="application/json", body='{"audio":"","mime":"audio/wav"}'))
        ctx.request.post(B + "/api/acceso/admin", data={"usuario": "admin", "clave": "clave-de-prueba"})
        ctx.request.post(B + "/api/__prueba/sesion-autodesk", data={"token": "tk-a", "nombre": "Erick"})
        return ctx
    ctx = contexto(C["OPC"], "")
    pg = ctx.new_page(); pg.on("pageerror", lambda x: R["err"].append(str(x)[:300]))
    def dialogo(d):
        R["dialogos"].append(d.message[:200]); d.accept()
    pg.on("dialog", dialogo)
    try:
        if C.get("soloGrande"): raise Exception("(fase 1 saltada)")
        pg.goto(B + "/acceso"); pg.evaluate("s => localStorage.setItem('visor_session', s)", C["SES"])
        pg.goto(B + "/?interfaz=nueva")
        R["t0"] = espera(pg, LISTO, 90000)
        pg.wait_for_timeout(600)
        R["tAbre"] = abre(pg)
        pg.wait_for_timeout(400)
        # ===== lo que se ve al abrir =====
        R["ui"] = pg.evaluate("""() => ({ zona: !document.getElementById('invZona').classList.contains('hidden'), body: getComputedStyle(document.getElementById('dockBody')).display,
            botones: ['invBtnFiltros', 'invBtnCols', 'invGrupo'].map(id => { const e = document.getElementById(id); return !!e && e.offsetParent !== null; }),
            viejos: ['invCatBtn', 'invAddCol'].map(id => getComputedStyle(document.getElementById(id)).display),
            facetas: [...document.querySelectorAll('#invFacetas .ifs b')].map(b => b.textContent), cab: [...document.querySelectorAll('#invHead > div')].map(d => d.innerText.replace(/\s+/g, ' ').trim()),
            domFilas: document.querySelectorAll('#invVentana .iRow').length, titulo: document.getElementById('dockTitle').textContent, alto: document.getElementById('roomsDock').offsetHeight,
            filas: Inventario.filas.length, total: Inventario.total, nombres: [...new Set(Inventario.prueba.filas().map(e => labelOf(decMi(e), decId(e))))].filter(x => /S.lido|Ceramica|Pl.stico|Acero Galv/.test(x)) })""")
        R["cat"] = pg.evaluate("() => (" + CU + ")('cat')")
        R["fam"] = pg.evaluate("() => { const P = Inventario.prueba, e = P.filas().find(x => P.cat(x) === 'Muros'); return [P.valor(CANON_PREFIX + 'Familia', e), P.valor(CANON_PREFIX + 'Tipo', e)]; }")
        R["clasif"] = pg.evaluate("() => ({ param: Inventario.F.find(f => f.id === 'clasif').param, c: (" + CU + ")('clasif') })")
        # cada ambiente: su cuenta contra la regla de siempre del visor (focusRoom + elementsInRoom, sin rejilla), con las piezas juntas
        R["amb"] = pg.evaluate("""() => { const A = Inventario.amb, C = Inventario.C, cu = Inventario.prueba.cuentas('amb'), u = uScale(); const out = [];
            A.lista.forEach((r, i) => { const rb = boxOf(r.mi, r.id); const w = rb.x2 - rb.x1, d = rb.y2 - rb.y1, h = rb.z2 - rb.z1; const sh = (dim) => Math.min(0.05 / u, dim * 0.2);
              const core = { x1: rb.x1 + sh(w), y1: rb.y1 + sh(d), z1: rb.z1 + sh(h), x2: rb.x2 - sh(w), y2: rb.y2 - sh(d), z2: rb.z2 - sh(h) };
              const mxy = Math.min(Math.max(Math.min(w, d) * 0.10, 0.05 / u), 0.60 / u), mz = Math.min(Math.max(h * 0.15, 0.05 / u), 0.80 / u);
              const outer = { x1: rb.x1 - mxy, y1: rb.y1 - mxy, z1: rb.z1 - mz, x2: rb.x2 + mxy, y2: rb.y2 + mxy, z2: rb.z2 + mz };
              const ref = new Set(elementsInRoom(core, outer, roomKeys).map(k => Inventario.pliega(C, k)).filter(e => Inventario.prueba.esElem(e))); ref.add(Inventario.pliega(C, r.key));
              out.push([r.label, cu['k' + r.key] || 0, ref.size]); }); return { n: A.lista.length, fuera: cu['(Fuera de ambientes)'] || 0, l: out }; }""")
        pg.screenshot(path=os.path.join(SAL, "v1.427-inventario.png"))
        # ===== Categorias: Habitaciones =====
        marca(pg, 'cat', 'Habitaciones')
        R["soloHab"] = pg.evaluate("() => ({ n: Inventario.filas.length, cats: [...new Set(Inventario.prueba.filas().map(e => Inventario.prueba.cat(e)))], titulo: document.getElementById('dockTitle').textContent })")
        marca(pg, 'cat', 'Habitaciones')
        # ===== un ambiente: lo que tiene dentro =====
        R["unAmb"] = pg.evaluate("() => { const i = Inventario.amb.lista.findIndex(r => /Consultorio de Odontolog/.test(r.label) && r.level === 'Primer Nivel'); return { i, v: 'k' + Inventario.amb.lista[i].key }; }")
        marca(pg, 'amb', R["unAmb"]["v"])
        R["enAmb"] = pg.evaluate("() => Inventario.prueba.filas().map(e => Inventario.prueba.cat(e)).sort()")
        marca(pg, 'amb', R["unAmb"]["v"])
        # ===== aislar en el 3D (el boton de cada valor) =====
        pg.evaluate("() => { __visorFalso.aislados = []; const b = [...document.querySelectorAll('#invFacetas .ifs[data-f=\"cat\"] [data-aisla]')].find(x => x.getAttribute('data-aisla') === 'Habitaciones'); b.click(); }")
        pg.wait_for_timeout(200)
        R["aislado"] = pg.evaluate("() => (__visorFalso.aislados || []).map(a => a.length)")
        # ===== la ventana de columnas =====
        pg.click("#invBtnCols"); pg.wait_for_timeout(300)
        R["dlg"] = pg.evaluate("""() => { const w = document.getElementById('invColsWin'); return { vis: !w.classList.contains('hidden'), mueve: !!w.querySelector('[data-arrastre]'), redim: getComputedStyle(w).resize,
            grupos: [...w.querySelectorAll('.icGr')].map(g => g.firstChild.nextSibling.textContent), elegidas: [...w.querySelectorAll('#invColsL2 [data-el]')].map(e => e.getAttribute('data-el')) }; }""")
        pg.fill("#invColsQ1", "Área"); pg.wait_for_timeout(200)
        pg.evaluate("() => { const i = [...document.querySelectorAll('#invColsL1 input[data-p]')].find(x => x.getAttribute('data-p') === 'Área'); i.click(); }")
        pg.evaluate("() => { const b = document.querySelector('#invColsL2 [data-quita=\"' + CANON_PREFIX + 'Familia\"]'); b.click(); }")
        pg.wait_for_timeout(150)
        # (ordenar arrastrando: Área encima de Nivel)
        pg.drag_and_drop('#invColsL2 [data-el="Área"]', '#invColsL2 [data-el="' + pg.evaluate("() => CANON_PREFIX") + 'Nivel"]')
        pg.wait_for_timeout(150)
        R["dlg2"] = pg.evaluate("() => [...document.querySelectorAll('#invColsL2 [data-el]')].map(e => e.getAttribute('data-el'))")
        pg.screenshot(path=os.path.join(SAL, "v1.427-columnas.png"))
        pg.click("#invColsSi"); pg.wait_for_timeout(500)
        R["cols"] = pg.evaluate("() => ({ inv: invCols.slice(), cab: [...document.querySelectorAll('#invHead > div')].map(d => d.innerText.replace(/\\s*[\u25b2\u25bc]\\s*/, '').trim()), oculta: document.getElementById('invColsWin').classList.contains('hidden') })")
        # ===== el pie: promedio y suma del area (solo los ambientes) =====
        marca(pg, 'cat', 'Habitaciones')
        R["pie"] = pg.evaluate("() => { const p = Inventario.pie.get('Área'); return { p: p ? [p.n, p.suma, p.prom] : null, txt: document.getElementById('invPie').innerText }; }")
        marca(pg, 'cat', 'Habitaciones')
        # ===== ordenar con clic en el titulo =====
        pg.evaluate("() => { [...document.querySelectorAll('#invHead > div')].find(d => d.getAttribute('data-col') === CANON_PREFIX + 'Categoria').click(); }")
        pg.wait_for_timeout(300)
        R["ordAsc"] = pg.evaluate("() => { const P = Inventario.prueba, f = P.filas(); return [P.cat(f[0]), P.cat(f[f.length - 1]), Inventario.orden]; }")
        pg.evaluate("() => { [...document.querySelectorAll('#invHead > div')].find(d => d.getAttribute('data-col') === CANON_PREFIX + 'Categoria').click(); }")
        pg.wait_for_timeout(300)
        R["ordDesc"] = pg.evaluate("() => { const P = Inventario.prueba, f = P.filas(); return [P.cat(f[0]), P.cat(f[f.length - 1])]; }")
        # ===== mover una columna arrastrando su titulo y ensancharla =====
        pg.drag_and_drop('#invHead [data-col="' + pg.evaluate("() => CANON_PREFIX") + 'Tipo"]', '#invHead [data-col="Área"]')
        pg.wait_for_timeout(300)
        R["movida"] = pg.evaluate("() => invCols.slice()")
        bx = pg.evaluate("() => { const r = document.querySelector('#invHead [data-rz=\"\\u2063Nombre\"]').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }")
        pg.mouse.move(bx[0], bx[1]); pg.mouse.down(); pg.mouse.move(bx[0] + 80, bx[1], steps=6); pg.mouse.up(); pg.wait_for_timeout(200)
        R["ancho"] = pg.evaluate("() => Inventario.anchos['\\u2063Nombre']")
        # ===== agrupar por nivel, plegar un grupo =====
        pg.select_option("#invGrupo", pg.evaluate("() => CANON_PREFIX") + "Nivel"); pg.wait_for_timeout(400)
        R["grupos"] = pg.evaluate("() => ({ g: Inventario.prueba.grupos(), vista: Inventario.vista.length, dom: [...document.querySelectorAll('#invVentana .iGr')].map(x => x.innerText.trim()) })")
        pg.click('#invVentana .iGr[data-g="Primer Nivel"]'); pg.wait_for_timeout(300)
        R["plegado"] = pg.evaluate("() => Inventario.vista.length")
        pg.screenshot(path=os.path.join(SAL, "v1.427-agrupado.png"))
        pg.select_option("#invGrupo", ""); pg.wait_for_timeout(300)
        # ===== todas las filas: se baja hasta la ultima =====
        pg.evaluate("() => { const s = document.getElementById('invScroll'); s.scrollTop = s.scrollHeight; }"); pg.wait_for_timeout(400)
        R["final"] = pg.evaluate("() => ({ ult: Math.max(...[...document.querySelectorAll('#invVentana .iRow[data-k] .iN')].map(d => +d.textContent)), dom: document.querySelectorAll('#invVentana .iRow').length, n: Inventario.filas.length })")
        # ===== clic en una fila: se selecciona en el 3D =====
        pg.evaluate("() => { const s = document.getElementById('invScroll'); s.scrollTop = 0; }"); pg.wait_for_timeout(300)
        pg.evaluate("() => { __visorFalso.seleccion = []; document.querySelector('#invVentana .iRow[data-k]').click(); }"); pg.wait_for_timeout(200)
        R["clic"] = pg.evaluate("() => ({ sel: __visorFalso.seleccion.slice(-1)[0], k: Inventario.selKey, filas: Inventario.filas.length })")
        # ===== el buscador =====
        pg.fill("#dockSearch", "inodoro"); pg.wait_for_timeout(400)
        R["busca"] = pg.evaluate("() => Inventario.filas.length")
        pg.fill("#dockSearch", ""); pg.wait_for_timeout(300)
        # ===== CSV =====
        with pg.expect_download() as dl: pg.click("#dockCsv")
        dl.value.save_as(C["CSV"]); t = open(C["CSV"], encoding="utf-8-sig", newline="").read(); R["csvFin"] = t.endswith("\r\n"); t = t[:-2] if t.endswith("\r\n") else t; R["csv"] = t.split("\r\n")[:3]; R["csvN"] = len(t.split("\r\n"))
        # ===== el asistente (invCats + setDockMode) sigue valiendo =====
        R["asis"] = pg.evaluate("() => { invCats.clear(); invCats.add('Muros'); setDockMode('inv'); const n = Inventario.filas.length; invCats.clear(); setDockMode('inv'); return [n, invRows.length]; }")
        # ===== la pestana "Ambientes por nivel" sigue igual =====
        pg.click("#tabRooms"); pg.wait_for_timeout(400)
        R["tabAmb"] = pg.evaluate("() => ({ zona: document.getElementById('invZona').classList.contains('hidden'), body: getComputedStyle(document.getElementById('dockBody')).display, filas: document.querySelectorAll('#dockTable tr').length, botones: getComputedStyle(document.getElementById('invBotones')).display })")
        pg.click("#tabInv"); pg.wait_for_timeout(400)
        # ===== Room data sheet: "Encuadrar" un ambiente de NWC lo deja visible, de vidrio, pintado y seleccionado =====
        pg.evaluate("() => activaModulo('norma')"); espera(pg, "() => !document.getElementById('nrPanel').classList.contains('hidden')", 10000)
        R["nrVis"] = pg.evaluate("() => { const b = document.getElementById('nrTodos'); const r = b.getBoundingClientRect(); return [r.width, r.height, getComputedStyle(b).display, b.offsetParent ? b.offsetParent.id : null]; }")
        pg.evaluate("() => document.getElementById('nrTodos').click()"); pg.wait_for_timeout(700)
        pg.evaluate("() => rdsAbre()"); pg.wait_for_timeout(300)
        R["rdsAntes"] = pg.evaluate("() => { const i = NR.aud.filas.findIndex(f => /Sala de Espera/.test(f.amb)); const o = NR.audOrig[i]; const t = models[o.mi].getInstanceTree(); const h = []; t.enumNodeChildren(o.id, c => { h.push(c); }); return { i, id: o.id, hijos: h, visible: h.map(c => viewer.isNodeVisible(c, models[o.mi])) }; }")
        pg.evaluate("() => { __visorFalso.tema = []; __visorFalso.seleccion = []; }")
        pg.evaluate("(i) => document.querySelector('button[data-rds-enc=\"' + i + '\"]').click()", R["rdsAntes"]["i"]); pg.wait_for_timeout(900)
        R["rdsEnc"] = pg.evaluate("(x) => ({ visible: x.hijos.map(c => viewer.isNodeVisible(c, models[0])), vidrio: RDS.vidrio, tema: __visorFalso.tema.some(t => t[0] === x.id && t[1] && Math.abs(t[1][2] - 0.93) < 1e-6), sel: __visorFalso.seleccion.some(s => s.indexOf(x.id) >= 0), aviso: document.getElementById('rdsAviso').innerText.slice(0, 80) })", R["rdsAntes"])
        pg.evaluate("() => rdsQuitaCaja()"); pg.wait_for_timeout(300)
        R["rdsSuelta"] = pg.evaluate("(x) => ({ visible: x.hijos.map(c => viewer.isNodeVisible(c, models[0])), vidrio: RDS.vidrio })", R["rdsAntes"])
        # (un ambiente que es una hoja -un RVT- no se toca: como siempre)
        R["rdsHoja"] = pg.evaluate("(x) => { rdsVidrio(0, x.hijos[0]); const v = RDS.vidrio; rdsSueltaVidrio(); return v; }", R["rdsAntes"])
        # ===== al volver a entrar: columnas, orden y agrupacion de este navegador =====
        pg.select_option("#invGrupo", pg.evaluate("() => CANON_PREFIX") + "Categoria"); pg.wait_for_timeout(300)
        antes = pg.evaluate("() => invCols.slice()")
        pg.reload()
        espera(pg, LISTO, 90000); pg.wait_for_timeout(600)
        abre(pg); pg.wait_for_timeout(400)
        R["vuelve"] = pg.evaluate("(a) => ({ cols: JSON.stringify(invCols) === JSON.stringify(a), grupo: Inventario.grupo, ancho: Inventario.anchos['\\u2063Nombre'] })", antes)
    except Exception as x:
        R["excepcion"] = str(x)[:800]
    # ===================== 2. EL MODELO GRANDE, CON EL INDICE LIVIANO =====================
    G = R["g"] = {"err": []}
    try:
        ctx.close()
        ctx2 = contexto(C["OPC2"], " try { localStorage.setItem('visor.indiceModo', 'liviano'); } catch (e) {}")
        # (los ajustes de la parte 1 -el ultimo federado, las columnas- viajan por el servidor: se borran para empezar de cero)
        aj = ctx2.request.get(B + "/api/ajustes").json().get("ajustes", {})
        borra = [k for k in aj.keys() if k not in ("visor_session", "visor.modulos.disponibles")]
        ctx2.request.put(B + "/api/ajustes", data={"cambios": {"visor_session": {"valor": C["SES2"]}}, "borrados": borra})
        G["ajustes"] = sorted(borra)
        pg = ctx2.new_page(); pg.on("pageerror", lambda x: G["err"].append(str(x)[:300])); pg.on("dialog", dialogo)
        pg.goto(B + "/acceso"); pg.evaluate("s => localStorage.setItem('visor_session', s)", C["SES2"])
        pg.goto(B + "/?interfaz=nueva")
        G["t0"] = espera(pg, LISTO, 300000)
        pg.wait_for_timeout(800)
        G["diag"] = pg.evaluate("() => { let n = 0; try { const t = models[0].getInstanceTree(); n = t.nodeAccess.dbIdToIndex.length; } catch (e) {} const m = props.byParam.get(CANON_PREFIX + 'Categoria'); return { cats: m ? [...m].map(([v, ids]) => [v, ids.length]) : null, liv: indiceLiviano, pend: props.pendientes ? [...props.pendientes.keys()].slice(0, 30) : null, params: props.params.filter(x => /Fabric|Observ|CGM/.test(x)) }; }")
        G["liviano"] = pg.evaluate("() => [indiceLiviano, esPendiente('Fabricante'), esPendiente('Observación'), esPendiente('CGM_Partida')]")
        G["tAbre"] = abre(pg)
        pg.wait_for_timeout(300)
        G["base"] = pg.evaluate("() => ({ n: Inventario.filas.length, total: Inventario.total, mem: Inventario.prueba.memoria(), fuera: (Inventario.prueba.cuentas('amb') || {})['(Fuera de ambientes)'], dom: document.querySelectorAll('#invVentana .iRow').length })")
        # cuanto tarda: marcar y desmarcar una categoria, ordenar por una columna
        G["tFiltro"] = pg.evaluate("""() => { const i = [...document.querySelectorAll('#invFacetas .ifs[data-f="cat"] input[data-v]')].find(x => x.getAttribute('data-v') === 'Muros');
            const t0 = performance.now(); i.click(); const t1 = performance.now(), n = Inventario.filas.length; const j = [...document.querySelectorAll('#invFacetas .ifs[data-f="cat"] input[data-v]')].find(x => x.getAttribute('data-v') === 'Muros'); j.click(); const t2 = performance.now(); return [Math.round(t1 - t0), Math.round(t2 - t1), n, Inventario.filas.length]; }""")
        G["tOrden"] = pg.evaluate("""() => { const h = () => [...document.querySelectorAll('#invHead > div')].find(d => d.getAttribute('data-col') === CANON_PREFIX + 'Categoria');
            const t0 = performance.now(); h().click(); const t1 = performance.now(); h().click(); const t2 = performance.now(); return [Math.round(t1 - t0), Math.round(t2 - t1)]; }""")
        # el buscador espera a que se deje de escribir (con un modelo grande)
        pg.fill("#dockSearch", "SILLA [70000"); pg.wait_for_timeout(120)
        G["buscaYa"] = pg.evaluate("() => Inventario.filas.length")
        pg.wait_for_timeout(900)
        G["busca"] = pg.evaluate("() => Inventario.filas.length")
        pg.fill("#dockSearch", ""); pg.wait_for_timeout(900)
        # una columna que el indice liviano NO trae (Fabricante): se lee al aplicar
        pg.evaluate("() => document.getElementById('invBtnCols').click()"); pg.wait_for_timeout(300)
        pg.fill("#invColsQ1", "Fabricante"); pg.wait_for_timeout(200)
        G["seLee"] = pg.evaluate("() => { const i = [...document.querySelectorAll('#invColsL1 input[data-p]')].find(x => x.getAttribute('data-p') === 'Fabricante'); return i ? i.parentNode.innerText : null; }")
        pg.evaluate("() => { const i = [...document.querySelectorAll('#invColsL1 input[data-p]')].find(x => x.getAttribute('data-p') === 'Fabricante'); i.click(); }")
        pg.fill("#invColsQ1", "Observación"); pg.wait_for_timeout(200)
        pg.evaluate("() => { const i = [...document.querySelectorAll('#invColsL1 input[data-p]')].find(x => x.getAttribute('data-p') === 'Observación'); i.click(); }")
        pg.evaluate("() => document.getElementById('invColsSi').click()")
        G["tLee"] = espera(pg, "() => !esPendiente('Fabricante') && !esPendiente('Observación') && Inventario.cargando.size === 0 && Inventario.prueba.valor('Fabricante', Inventario.prueba.filas().find(k => Inventario.prueba.cat(k) === 'Mobiliario')) !== ''", 120000)
        pg.wait_for_timeout(400)
        G["fab"] = pg.evaluate("""() => { const P = Inventario.prueba, f = P.filas(), c = {}; for (const k of f) { const v = P.valor('Fabricante', k); if (v) c[v] = (c[v] || 0) + 1; }
            const s = document.getElementById('invScroll'); s.scrollTop = 30000 * 24; Inventario.repinta(true);   // (al medio: sillas, con cualquier orden)
            const celda = [...document.querySelectorAll('#invVentana .iRow[data-k]')].map(r => r.innerText).join(' ').indexOf('Fab ') >= 0, cab = document.getElementById('invHead').innerText.indexOf('Fabricante') >= 0;
            s.scrollTop = 0; Inventario.repinta(true); return { c, cols: invCols.slice(), celda: celda && cab }; }""")
        # CSV: las celdas que empiezan con = + - @ (y no son numeros) salen con ' delante
        with pg.expect_download(timeout=120000) as dl: pg.evaluate("() => document.getElementById('dockCsv').click()")
        dl.value.save_as(C["CSV2"]); t = open(C["CSV2"], encoding="utf-8-sig", newline="").read()
        G["csvN"] = len(t.rstrip("\r\n").split("\r\n")); G["csvObs"] = sorted(set(l.split(";")[-1] for l in t.split("\r\n") if ("1+2" in l or "Ver nota" in l or "3,5" in l or "SUMA" in l)))
        # la barra escalada (mas de 6 millones de px): se prueba con un tope chico, el mismo codigo
        G["escala"] = pg.evaluate("""async () => { Inventario.altoMax = 24000; Inventario.repinta(true); const s = document.getElementById('invScroll'), out = {}; const espera = () => new Promise(r => setTimeout(r, 250));
            const nums = () => [...document.querySelectorAll('#invVentana .iRow[data-k] .iN')].map(d => +d.textContent);
            const vistos = () => { const h = document.getElementById('invHead').getBoundingClientRect(), p = document.getElementById('invPie').getBoundingClientRect();
              return [...document.querySelectorAll('#invVentana .iRow[data-k]')].filter(x => { const b = x.getBoundingClientRect(); return b.top >= h.bottom - 1 && b.bottom <= p.top + 1; }).map(x => +x.querySelector('.iN').textContent); };
            out.alto = document.getElementById('invCuerpo').offsetHeight;
            s.scrollTop = s.scrollHeight; s.dispatchEvent(new Event('scroll')); await espera(); out.fin = Math.max(...nums()); out.finVistos = Math.max(...vistos());
            s.scrollTop = (s.scrollHeight - s.clientHeight) / 2; s.dispatchEvent(new Event('scroll')); await espera(); out.medio = vistos();
            s.scrollTop = 0; s.dispatchEvent(new Event('scroll')); await espera(); out.ini = Math.min(...vistos());
            Inventario.altoMax = 0; Inventario.repinta(true); out.altoNormal = document.getElementById('invCuerpo').offsetHeight; return out; }""")
        # rehacer el indice (como al agregar un modelo): deja las columnas en [Categoria, Nivel]; el inventario vuelve a las tuyas
        antes = pg.evaluate("() => invCols.slice()")
        pg.evaluate("() => { window.__bpViejo = props.byParam; indexProperties(0); }"); pg.wait_for_timeout(500)
        espera(pg, LISTO, 300000); pg.wait_for_timeout(500)
        G["tras"] = pg.evaluate("() => ({ nuevo: props.byParam !== window.__bpViejo, pend: esPendiente('Fabricante') })")
        pg.evaluate("() => setDockMode('inv')")
        espera(pg, "() => !esPendiente('Fabricante') && Inventario.cargando.size === 0", 120000); pg.wait_for_timeout(500)
        G["vuelve"] = pg.evaluate("(a) => ({ igual: JSON.stringify(invCols) === JSON.stringify(a), cols: invCols.slice(), fab: Inventario.prueba.valor('Fabricante', Inventario.prueba.filas().find(k => Inventario.prueba.cat(k) === 'Mobiliario')) })", antes)
    except Exception as x:
        G["excepcion"] = str(x)[:800]
    b.close()
print(json.dumps(R))
`);
    const salida = await new Promise((resv) => { const pp2 = cp.spawn('python3', [path.join(datos, 'v.py'), path.join(datos, 'conf.json')]); let so = '', se = ''; pp2.stdout.on('data', t => { so += t; }); pp2.stderr.on('data', t => { se += t; }); pp2.on('close', () => resv({ so, se })); });
    let R = null; try { R = JSON.parse(salida.so.trim().split('\n').pop()); } catch (e) { console.log('NO SALIO JSON:', salida.so.slice(-1500), salida.se.slice(-3000)); fallos++; }
    if (R) { try { fs.writeFileSync(path.join(os.tmpdir(), 'v427-resultado.json'), JSON.stringify(R)); } catch (e) {} revisa(R, esperado); }
  } finally { proc.kill(); aps.close(); try { fs.unlinkSync(envoltorio); } catch (e) {} }
  fin();

  function revisa(R, E) {
    if (process.env.V427_SOLO_GRANDE) return revisaGrande(R, E);   // (solo la parte 2, para medir)
    if (R.excepcion) console.log('  (excepcion en el navegador: ' + R.excepcion + ')');
    const U = R.ui || {};
    ok(R.tAbre != null && U.zona && U.body === 'none' && (U.botones || []).every(Boolean) && (U.viejos || []).every(d => d === 'none') && U.alto >= 320,
       'la pestana Inventario: los botones Filtros, Columnas y Agrupar arriba (el "Categorias" y "+ Anadir columna" de antes ya no), y el panel crece a ' + U.alto + ' px');
    ok((U.facetas || []).join() === 'Niveles,Ambientes,Clasificación,Categorías', '   los filtros de la izquierda: ' + (U.facetas || []).join(', '));
    ok(U.filas === E.total && U.total === E.total && (U.nombres || []).length === 0 && U.domFilas < 90 && /^1[.,]264 de 1[.,]264 elementos/.test(U.titulo || ''),
       '   TODAS las filas (' + U.filas + ' elementos; antes se cortaba en 800), una por ELEMENTO: ni "Sólido" ni las piezas del inodoro ("Ceramica Vitrificada"...); en pantalla solo se dibujan ' + U.domFilas);
    ok((U.cab || []).join('|') === '#|Nombre ▲|Nivel|Ambiente|Categoria|Familia|Tipo|CGM_Partida|Modelo' && (R.fam || []).join() === 'Muro básico,Tabique 15 cm', '   las columnas de partida (como en Tandem): ' + (U.cab || []).join(' | '));
    const ca = R.cat || {};
    ok(ca.Habitaciones === E.hab && ca.Muros === E.muros && ca['Aparatos sanitarios'] === E.aps && ca.Mobiliario === E.sillas, 'Categorias RECONOCE Habitaciones (' + ca.Habitaciones + '), y cuenta elementos, no piezas: ' + JSON.stringify(ca));
    ok(R.soloHab && R.soloHab.n === E.hab && R.soloHab.cats.join() === 'Habitaciones' && /^16 de 1[.,]264/.test(R.soloHab.titulo), '   marcar Habitaciones deja los ' + (R.soloHab || {}).n + ' ambientes en la tabla');
    const A = R.amb || { l: [] };
    ok(A.n === 16 && A.l.every(x => x[1] === x[2] && x[1] >= 4) && A.fuera === E.sillas, 'AMBIENTES: los ' + A.n + ' con cuantos elementos tienen dentro, igual que al abrir un ambiente (la regla de siempre, sin rejilla): ' + A.l.slice(0, 3).map(x => x[0] + ' ' + x[1] + '/' + x[2]).join(', ') + '...; fuera de ambientes: ' + A.fuera);
    ok(JSON.stringify(R.enAmb) === JSON.stringify(['Aparatos sanitarios', 'Habitaciones', 'Muros', 'Puertas']), '   marcar un ambiente deja lo que tiene dentro: ' + JSON.stringify(R.enAmb));
    const cl = R.clasif || {};
    ok(cl.param === 'CGM_Partida' && cl.c && cl.c['A-07 TABIQUERIA'] === 16 && cl.c['A-12 CARPINTERIA'] === 16 && cl.c['(Sin clasificar)'] === E.total - 32, 'CLASIFICACION: toma sola el parametro (CGM_Partida) y cuenta: ' + JSON.stringify(cl.c));
    ok(JSON.stringify(R.aislado) === '[16]', '   el boton de un valor AISLA en el 3D sus elementos (Habitaciones: ' + JSON.stringify(R.aislado) + ')');
    const D = R.dlg || {};
    ok(D.vis && D.mueve && D.redim === 'both' && D.grupos[0] === 'Comunes' && ['Cotas', 'Datos de identidad', 'Item'].every(g => D.grupos.includes(g)),
       'COLUMNAS: la ventana se mueve y se agranda; las disponibles por grupo: ' + (D.grupos || []).join(', '));
    const c = R.cols || {};
    ok(JSON.stringify(R.dlg2) === JSON.stringify(c.inv) && c.inv[0] === 'Área' && c.inv.indexOf('\u25cf Familia') < 0 && c.cab.indexOf('Área') === 2 && c.oculta,
       '   se agrega "Área", se quita Familia, se ordena arrastrando (Área primero) y "Aplicar" la pone en la tabla: ' + (c.cab || []).join(' | '));
    const P = R.pie || {};
    ok(P.p && P.p[0] === 16 && Math.abs(P.p[2] - E.areaProm) < 1e-9 && /Prom: 18[.,]60/.test(P.txt || ''), 'EL PIE: con los ambientes, el promedio del area ' + (P.p ? P.p[2].toFixed(2) : '-') + ' (esperado ' + E.areaProm.toFixed(2) + ') y la suma: "' + String(P.txt || '').replace(/\s+/g, ' ').slice(0, 80) + '"');
    ok(R.ordAsc && R.ordAsc[0] === 'Aparatos sanitarios' && R.ordAsc[1] === 'Puertas' && R.ordDesc[0] === 'Puertas' && R.ordDesc[1] === 'Aparatos sanitarios', 'ORDENAR con clic en el titulo (A-Z y Z-A): ' + JSON.stringify(R.ordAsc && R.ordAsc.slice(0, 2)) + ' / ' + JSON.stringify(R.ordDesc));
    ok(R.movida && R.movida.indexOf('\u25cf Tipo') < R.movida.indexOf('Área') && R.ancho === 340, '   mover una columna arrastrando su titulo (Tipo antes de Área) y ensancharla por su borde (Nombre a ' + R.ancho + ' px)');
    const G = R.grupos || { g: [] };
    ok(G.g.length === 2 && G.g.some(x => x[0] === 'Primer Nivel' && x[1] === 8 * 4 + 1200) && G.g.some(x => x[0] === 'Segundo Nivel' && x[1] === 32) && R.plegado === G.vista - (8 * 4 + 1200),
       'AGRUPAR por Nivel: ' + JSON.stringify(G.g) + '; el grupo se pliega con un clic');
    ok(R.final && R.final.ult === E.total && R.final.dom < 90, '   bajando hasta el final se llega a la fila ' + (R.final || {}).ult + ' (de ' + E.total + '), con ' + (R.final || {}).dom + ' filas en pantalla');
    ok(R.clic && R.clic.sel && R.clic.sel.length === 1 && R.clic.filas === E.total, '   clic en una fila: se selecciona en el 3D y la tabla no se vacia');
    ok(R.busca === 16, '   el buscador ("inodoro"): ' + R.busca + ' filas');
    ok(R.csvN === E.total + 1 && R.csvFin && /^"Elemento";"Tipo";"Área";"Nivel";"Ambiente";"Categoria";/.test(R.csv[0] || '') && /^"APS_INODORO \(C-1a\)";"/.test(R.csv[1] || '') === false, 'EXPORTAR CSV: todas las filas (' + (R.csvN - 1) + ') con las columnas elegidas: ' + (R.csv || [])[0]);
    ok(JSON.stringify(R.asis) === JSON.stringify([16, E.total]), 'el asistente (invCats / invCols / setDockMode) sigue mandando en la tabla: ' + JSON.stringify(R.asis));
    ok(R.tabAmb && R.tabAmb.zona && R.tabAmb.body !== 'none' && R.tabAmb.filas > 10 && R.tabAmb.botones === 'none', '"Ambientes por nivel" sigue como estaba (' + (R.tabAmb || {}).filas + ' filas)');
    const RA = R.rdsAntes || {}, RE = R.rdsEnc || {}, RS = R.rdsSuelta || {};
    ok(RA.hijos && RA.hijos.length === 1 && RA.visible.every(v => !v) && RE.visible && RE.visible.every(Boolean) && RE.vidrio && RE.vidrio.id === RA.id && RE.tema && RE.sel && RS.visible.every(v => !v) && RS.vidrio === null && R.rdsHoja === null,
       'ROOM DATA SHEET: "Encuadrar" un ambiente de NWC (oculto, con su pieza "Sólido") lo MUESTRA de vidrio, pintado de azul y seleccionado; al quitar la caja vuelve a ocultarse; un ambiente de RVT (hoja) sigue como siempre');
    ok(R.vuelve && R.vuelve.cols && R.vuelve.grupo === '\u25cf Categoria' && R.vuelve.ancho === 340, 'al volver a entrar: las columnas, el agrupado y los anchos quedan (en este navegador)');
    ok(R.err.length === 0, 'sin errores de JavaScript' + (R.err.length ? ': ' + R.err.join(' | ') : ''));
    ok(R.dialogos.length === 0, 'sin ventanas de alerta' + (R.dialogos.length ? ': ' + R.dialogos.join(' | ') : ''));
    revisaGrande(R, E);
  }
  function revisaGrande(R, E) {
    const SILLAS_E = E.grande - 64;
    console.log('--- 2. Un modelo grande (' + E.grande.toLocaleString('es-PE') + ' elementos) con el indice liviano ---');
    const g = R.g || {};
    if (g.excepcion) console.log('  (excepcion en el navegador: ' + g.excepcion + ')');
    const gb = g.base || {};
    ok(g.liviano && g.liviano[0] === true && g.liviano[1] === true && g.liviano[2] === true && g.liviano[3] === false && gb.n === E.grande && gb.total === E.grande && gb.fuera === E.grande - 64 && gb.dom < 90,
       'abre con el indice liviano (Fabricante y Observación quedan para leerse al pedirlas): ' + (gb.n || 0).toLocaleString('es-PE') + ' filas, ' + gb.dom + ' en pantalla, en ' + g.tAbre + ' s (con la ubicacion en ambientes)');
    ok(gb.mem > 0 && gb.mem < 64 * 1048576, '   lo que ocupa el inventario por dentro: ' + ((gb.mem || 0) / 1048576).toFixed(1) + ' MB (arreglos tipados)');
    const tf = g.tFiltro || [], to = g.tOrden || [];
    ok(tf[2] === 16 && tf[3] === E.grande && tf[0] < 1500 && tf[1] < 1500 && to[0] < 3000 && to[1] < 3000,
       '   marcar y desmarcar una categoria: ' + tf[0] + ' / ' + tf[1] + ' ms; ordenar por Categoria A-Z y Z-A: ' + to[0] + ' / ' + to[1] + ' ms');
    ok(g.buscaYa === E.grande && g.busca === 10, '   el buscador espera a que dejes de escribir (al instante sigue en ' + g.buscaYa + ', despues: ' + g.busca + ' filas)');
    ok(/\(se lee\)/.test(g.seLee || '') && g.fab && g.fab.c['Fab 0'] === SILLAS_E / 5 && g.fab.c['Fab 4'] === SILLAS_E / 5 && g.fab.celda && g.tLee != null,
       'una columna que el indice liviano no trae (Fabricante: "' + String(g.seLee || '').replace(/\s+/g, ' ').trim() + '" en la ventana) se lee de Autodesk al aplicarla y se llena (en ' + g.tLee + ' s): ' + JSON.stringify(g.fab && g.fab.c));
    ok(g.csvN === E.grande + 1 && JSON.stringify(g.csvObs) === JSON.stringify(['"\'-Ver nota"', '"\'=1+2"', '"\'@SUMA(A1)"', '"-3,5"']),
       'el CSV (' + ((g.csvN || 1) - 1).toLocaleString('es-PE') + ' filas) no deja formulas sueltas: ' + JSON.stringify(g.csvObs));
    const es = g.escala || {};
    ok(es.alto === 24000 && es.fin === E.grande && es.finVistos === E.grande && es.ini === 1 && es.medio && es.medio.length > 5 && Math.abs(es.medio[0] - E.grande / 2) < E.grande * 0.02 && es.altoNormal === Math.min(E.grande * 24, 6000000),
       '   con muchisimas filas la barra se escala y sigue llegando: arriba la 1, al medio la ' + (es.medio || [])[0] + ', al final la ' + es.finVistos + ' (visible)');
    ok(/invCols = \[CANON_PREFIX \+ 'Categoria', CANON_PREFIX \+ 'Nivel'\]/.test(app) && g.tras && g.tras.nuevo && g.vuelve && g.vuelve.igual && /^Fab /.test(g.vuelve.fab || ''),
       'al rehacer el indice (como al agregar un modelo: el indice nuevo deja las columnas en Categoria y Nivel) las del inventario no se pierden: ' + JSON.stringify(g.vuelve && g.vuelve.cols.map(c => c.replace('\u25cf ', '').replace('\u2063', ''))) + ', y Fabricante se vuelve a leer');
    if (!g.base || g.base.n !== E.grande) console.log("  (diag: " + (g.ajustes || []).length + " ajustes de la parte 1 borrados; " + JSON.stringify(g.diag) + " liviano: " + JSON.stringify(g.liviano) + ")");
    ok((g.err || []).length === 0, '   sin errores de JavaScript' + ((g.err || []).length ? ': ' + g.err.join(' | ') : ''));
  }
  function fin() { console.log(fallos ? '\n' + fallos + ' FALLO(S)' : '\nTODO OK'); process.exit(fallos ? 1 : 0); }
})();
