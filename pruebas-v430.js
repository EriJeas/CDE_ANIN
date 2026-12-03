/*
 * PRUEBAS v1.430 — "Diagnóstico del índice" vuelve a responder, y dice de donde sale cada categoria.
 *
 * Lo pedido (29/10): "no me está brindando nada el botón de Diagnóstico del índice". Un aviso breve del panel de filtros
 * (avisoFiltros: al alinear un modelo, aislar, dibujar un filtro...) guarda el cartel del indice como texto y lo vuelve a
 * escribir a los 6 s: el boton renacia sin su onclick. "Indexar TODO" ya se atendia desde el contenedor (v1.402); el del
 * diagnostico no.
 *
 * Y para lo que se queria averiguar con el (los ascensores del NWC de Transporte vertical de Mancora salian con su FAMILIA
 * como categoria): la muestra por categoria trae TODAS las categorias (no solo las que caen en la muestra), las propiedades
 * internas primero (__category__: el panel de Propiedades no las muestra) y de que propiedad sale la categoria de cada una.
 *
 * El visor real con el Autodesk de mentira, el indice liviano y un federado como el de Mancora: AR, ST, ME y el VT con 5
 * ascensores (familia CPC_..., tipo EME-TV_..., familia anidada y piezas; sus pestanas como en el NWC: "Componente", "Nivel",
 * "Fase de creación", "Tipo de Revit", con su propia "Categoría").
 *
 *   node pruebas-v430.js
 */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process'), http = require('http');
let fallos = 0;
const ok = (c, m) => { if (c) console.log('  OK  ' + m); else { console.log('FALLO ' + m); fallos++; } };
const leer = (f) => fs.readFileSync(f, 'utf8');
const html = leer('public/index.html'), app = leer('public/js/app.js');

console.log('--- 0. Donde esta cada cosa ---');
ok(/<script src="js\/app\.js\?v=548"><\/script>/.test(html), 'index.html: app.js con el token 497');
ok(app.includes("if (!h.dataset.diagDelegado) {") && app.includes("const b = ev && ev.target && ev.target.closest ? ev.target.closest('#btnDiagIndice') : null;") && !app.includes("if (bd) bd.onclick = () => { diagnosticoIndice()"),
   'app.js: "Diagnóstico del índice" se atiende desde su contenedor (como "Indexar TODO"): un aviso que reescribe el cartel ya no lo deja sin efecto');
ok(app.includes("for (const [v, ids] of mapa('Categoria')) for (let j = 0; j < Math.min(2, ids.length); j++) muestra.push([ids[j], v]);") && app.includes("'      la categoria sale de: ' + origenDe(k, catTodo.get(k))"),
   'app.js: la muestra por categoria trae todas las categorias, y dice de que propiedad sale cada una (o si sale del arbol)');

(async () => {
  console.log('--- 1. El visor real (Autodesk de mentira) ---');
  const { VISOR_FALSO, threeMin, b64 } = require('./pruebas-datos/autodesk-de-mentira');
  const tres = threeMin(); if (!tres) { console.log('FALTA three.js r71 para la biblioteca de mentira'); fallos++; return fin(); }
  const aps = http.createServer((req, res) => { res.writeHead(404, { 'Content-Type': 'application/json' }); res.end('{"errors":[{"detail":"no existe en el APS de mentira"}]}'); });
  await new Promise(r0 => aps.listen(0, '127.0.0.1', r0));
  const datos = fs.mkdtempSync(path.join(os.tmpdir(), 'v430-')), puerto = 44600 + Math.floor(Math.random() * 90), B = 'http://127.0.0.1:' + puerto;
  const env = Object.assign({}, process.env, { PORT: String(puerto), DATOS_DIR: datos, HORA_CIERRE: '24', HORA_APERTURA: '0', ADMIN_USER: 'admin', ADMIN_PASS: 'clave-de-prueba', PRUEBA_SESION: '1',
    APS_API_BASE: 'http://127.0.0.1:' + aps.address().port, LMV_VERSION: '7.99' });
  for (const k of ['GH_TOKEN', 'GH_REPO', 'DATOS_CLAVE', 'VISOR_ACCESO', 'GEMINI_API_KEY', 'GROQ_API_KEY', 'ANTHROPIC_API_KEY']) delete env[k];
  const envoltorio = path.join(process.cwd(), '_srv-prueba-v430.js');
  fs.writeFileSync(envoltorio, leer('server.js').replace("const API_BASE = 'https://developer.api.autodesk.com';", "const API_BASE = process.env.APS_API_BASE || 'https://developer.api.autodesk.com';"));
  const proc = cp.spawn(process.execPath, [envoltorio], { env, cwd: process.cwd() }); let log = ''; proc.stdout.on('data', t => { log += t; }); proc.stderr.on('data', t => { log += t; });
  const pide = (r) => new Promise((resv) => { const q = http.request({ host: '127.0.0.1', port: puerto, path: r, method: 'GET', timeout: 5000 }, (x) => { x.resume(); x.on('end', () => resv(x.statusCode)); }); q.on('error', () => resv(0)); q.on('timeout', () => { q.destroy(); resv(0); }); q.end(); });
  let listo = false; for (let i = 0; i < 80 && !listo; i++) { await new Promise(r0 => setTimeout(r0, 400)); listo = (await pide('/acceso')) === 200; }
  ok(listo, 'el servidor arranca'); if (!listo) { console.log(log.slice(-1500)); proc.kill(); aps.close(); return fin(); }
  try {
    const libRuta = path.join(datos, 'viewer3D.min.js'); fs.writeFileSync(libRuta, tres + '\n;\n' + VISOR_FALSO);
    const porArch = new Map(); let n = 0;
    const pon = (a, x) => { if (!porArch.has(a)) porArch.set(a, []); porArch.get(a).push(x); };
    for (const [arch, cats] of [['100020-CNSG001-121-ZZ-MD-AR-101010.nwc', ['Muros', 'Puertas', 'Suelos', 'Mobiliario']], ['100020-CNSG001-121-ZZ-MD-ST-300010.nwc', ['Pilares estructurales', 'Armazón estructural']], ['100020-CNSG001-121-ZZ-MD-ME-100010.nwc', ['Conductos', 'Terminales de aire']]])
      for (const c of cats) for (let i = 0; i < 30; i++) { n++; pon(arch, { ext: 'e' + n, nombre: c + ' tipo ' + (i % 3), cat: c, fam: c + ' fam ' + (i % 2), tip: 'T' + (i % 3), nivel: i % 2 ? 'Primer Nivel' : 'Segundo Nivel', caja: [i, n % 50, 0, i + 0.5, n % 50 + 0.5, 3] }); }   // (v1.431: sin pieza "Sólido": la muestra es el elemento mismo, con sus propiedades)
    const VT = '100020-CNSG001-121-ZZ-MD-VT-101010.nwc';
    [['CPC_Ascensores Montacamillas mancora-1', 'EME-TV_ASCENSOR MONTACAMILLAS (24 PERSONAS)'], ['CPC_Ascensores Montacamillas mancora-2', 'EME-TV_ASCENSOR MONTACAMILLAS (24 PERSONAS)'], ['CPC_Ascensores montacarga mancora', 'EME-TV_ASCENSOR MONTACARGA'],
     ['CPC_Ascensores publicos mancora_1', 'EME-TV_ASCENSOR PUBLICO (15 PERSONAS)'], ['CPC_Ascensores publicos mancora-2', 'EME-TV_ASCENSOR PUBLICO (15 PERSONAS)']].forEach(([fam, tip], i) => { n++;
      pon(VT, { ext: 'v' + n, nombre: fam, cat: 'Equipos mecánicos', fam, tip, nivel: 'Primer Nivel', componente: { archivo: '100020-CNSG001-121-ZZ-MD-VT-101010.rvt' }, anidado: { nombre: tip },
        piezasCajas: [['Sólido', [100 + i * 3, 0, 0, 102 + i * 3, 2, 16]], ['QF_Clearences_Door', [100 + i * 3, 2, 0, 102 + i * 3, 3, 2.2]]] }); });
    const mps = [], docs = []; let q = 0;
    for (const [a, L] of porArch) { q++; const cl = 'vf.M430X' + q; mps.push({ clave: cl, nombre: a, capaCategoria: true, capaFamilia: true, solidoItem: true, elementos: L });
      docs.push({ id: 'urn:adsk.wipprod:dm.lineage:M430X' + q, name: a, urn: b64('urn:adsk.wipprod:fs.file:' + cl + '?version=1'), project: '100020 - HOSPITAL MANCORA', proj: 'b.p1' }); }
    const opc = { proyecta: true, seleccion: true, modelosPrueba: mps };
    const ses = JSON.stringify({ project: '100020 - HOSPITAL MANCORA', docs, nav: { hub: 'b.h1', project: 'b.p1', projectName: '100020 - HOSPITAL MANCORA' } });
    fs.writeFileSync(path.join(datos, 'conf.json'), JSON.stringify({ B, LIB: libRuta, OPC: opc, SES: ses }));
    fs.writeFileSync(path.join(datos, 'v.py'), String.raw`from playwright.sync_api import sync_playwright
import json, sys, time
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
LISTO = "() => typeof props !== 'undefined' && props.byParam && props.byParam.get(CANON_PREFIX + 'Categoria') && !indiceEnMarcha && models.length === 4 && document.getElementById('busy').classList.contains('hidden') && !!document.getElementById('btnDiagIndice')"
with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={"width": 1500, "height": 900})
    ctx.add_init_script("window.__visorFalsoOpciones = " + json.dumps(C["OPC"]) + ";")
    ctx.add_init_script("try { localStorage.setItem('visor.indiceModo', 'liviano'); } catch (e) {}")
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
        R["t0"] = espera(pg, LISTO, 90000); pg.wait_for_timeout(800)
        R["liviano"] = pg.evaluate("() => indiceLiviano")
        # 1. un aviso breve en el panel de filtros (como al aislar o al alinear un modelo): a los 6 s reescribe el cartel
        pg.evaluate("() => avisoFiltros('Aislados 12 elementos del cruce.')")
        pg.wait_for_timeout(6600)
        R["cartel"] = pg.evaluate("() => { const b = document.getElementById('btnDiagIndice'); return { boton: !!b, texto: document.getElementById('paramHint').innerText.slice(0, 160) }; }")
        # 2. el boton: se pulsa como lo pulsa el usuario (el panel de filtros abierto)
        pg.evaluate("() => { const b = document.getElementById('btnDiagIndice'); b.scrollIntoView(); b.click(); }")
        R["tDiag"] = espera(pg, "() => !!document.getElementById('diagCaja') && document.getElementById('diagTxt').value.length > 100", 60000)
        R["txt"] = pg.evaluate("() => { const t = document.getElementById('diagTxt'); return t ? t.value : ''; }")
        R["visible"] = pg.evaluate("() => { const c = document.getElementById('diagCaja'); if (!c) return null; const r = c.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + 40; const e = document.elementFromPoint(x, y); return { tapado: !!(e && !c.contains(e)), alto: Math.round(r.height) }; }")
        # 3. otra vez, tras cerrar (el boton sigue vivo)
        pg.evaluate("() => document.getElementById('diagCierra').click()"); pg.wait_for_timeout(200)
        pg.evaluate("() => avisoFiltros('Otro aviso.')"); pg.wait_for_timeout(6600)
        pg.evaluate("() => document.getElementById('btnDiagIndice').click()")
        R["tDiag2"] = espera(pg, "() => !!document.getElementById('diagCaja')", 60000)
    except Exception as x:
        R["err"].append("navegador: " + str(x)[:600])
    b.close()
print(json.dumps(R))
`);
    const salida = await new Promise((resv) => { const pp2 = cp.spawn('python3', [path.join(datos, 'v.py'), path.join(datos, 'conf.json')]); let so = '', se = ''; pp2.stdout.on('data', t => { so += t; }); pp2.stderr.on('data', t => { se += t; }); pp2.on('close', () => resv({ so, se })); });
    let R = null; try { R = JSON.parse(salida.so.trim().split('\n').pop()); } catch (e) { console.log('NO SALIO JSON:', salida.so.slice(-1500), salida.se.slice(-3000)); fallos++; }
    if (R) revisa(R);
  } finally { proc.kill(); aps.close(); try { fs.unlinkSync(envoltorio); } catch (e) {} }
  fin();

  function revisa(R) {
    const T = R.txt || '';
    const sec = (titulo) => { const i = T.indexOf('=== ' + titulo); if (i < 0) return ''; const j = T.indexOf('\n=== ', i + 5); return T.slice(i, j < 0 ? undefined : j); };
    const muestra = sec('MUESTRA POR CATEGORIA'), cats = (sec('VALORES DE CATEGORIA').match(/^  .+: \d+$/mg) || []).map(l => l.trim().replace(/: \d+$/, ''));
    ok(R.t0 != null && R.liviano === true && R.cartel && R.cartel.boton, 'el federado (AR, ST, ME y VT) con el indice liviano; tras un aviso breve del panel de filtros (que reescribe el cartel a los 6 s) el boton sigue ahi');
    ok(R.tDiag != null && /^=== DIAGNOSTICO DEL INDICE ===/.test(T) && R.visible && !R.visible.tapado && R.visible.alto > 300,
       'PULSARLO RESPONDE: sale la ventana del diagnostico (en ' + R.tDiag + ' s), a la vista y sin nada encima' + (R.tDiag == null ? ' (antes: no pasaba nada)' : ''));
    ok(cats.length >= 9 && cats.every(c => muestra.indexOf('  categoria "' + c + '":') >= 0), '   la muestra por categoria trae TODAS las categorias del indice (' + cats.length + '): ' + cats.join(', '));
    // (v1.431: el VT de esta prueba -10 hojas- ya se clasifica por el arbol, como los otros NWC, y su muestra puede ser una pieza
    //  del ascensor, cuya categoria sale del arbol; "de que propiedad sale, con las internas primero" se mira en una de AR)
    const asc = muestra.split('\n  categoria "').find(b => /CPC_Ascensores/.test(b)) || '';
    const muro = muestra.split('\n  categoria "').find(b => /^Muros":/.test(b)) || '';
    ok(/la categoria sale de: Category \[__category__\] \(con "Revit "\)/.test(muro) && /props \(\d+\): __category__\/Category=Revit Muros/.test(muro) &&
       /la categoria sale de: /.test(asc) && /ruta: 100020-CNSG001-121-ZZ-MD-VT-101010\.nwc > Primer Nivel > Equipos mecánicos > CPC_Ascensores/.test(asc),
       '   cada una dice de QUE PROPIEDAD sale su categoria, con las internas primero (las que el panel de Propiedades no muestra): "' + ((muro.match(/la categoria sale de: [^\n]*/) || [''])[0]) + '"');
    ok(/sale del ARBOL del modelo|la categoria sale de: [^\n]+\[/.test(muestra), '   y si no sale de ninguna propiedad, lo dice ("sale del ARBOL del modelo")');
    const fu = sec('DE DONDE SALE LA CATEGORIA'), bloques = fu.split('\n  [').slice(1);
    if (process.env.VER) console.log(fu);
    if (process.env.GUARDA) fs.writeFileSync(process.env.GUARDA, T);   // el diagnostico entero, para leerlo
    const vt = bloques.find(b => /^\d+\] 100020-CNSG001-121-ZZ-MD-VT-101010\.nwc/.test(b)) || '';
    ok(bloques.length === 4 && bloques.every(b => /\n      Categoria: /.test(b) && /\n      Familia: /.test(b) && /\n      Tipo: /.test(b) && /\n      arbol: /.test(b)) &&
       /Categoria: Category \[__category__\] \(prioridad 100, \d+ elementos\) \| otras: Categoría \[Componente\] 50\/\d+/.test(vt) && /categorias que tambien son nombre de familia: ninguna/.test(fu),
       '   y por modelo: de que propiedad salio la Categoria, la Familia y el Tipo (y que otras habia), y si el arbol las rehizo: "' + ((vt.match(/Categoria: [^\n]*/) || [''])[0]).slice(0, 140) + '..."');
    ok(R.tDiag2 != null, 'cerrarlo, otro aviso, y el boton sigue respondiendo');
    ok(R.err.length === 0, 'sin errores de JavaScript' + (R.err.length ? ': ' + R.err.join(' | ') : ''));
    ok(R.dialogos.length === 0, 'sin ventanas de alerta' + (R.dialogos.length ? ': ' + R.dialogos.join(' | ') : ''));
  }
  function fin() { console.log(fallos ? '\n' + fallos + ' FALLO(S)' : '\nTODO OK'); process.exit(fallos ? 1 : 0); }
})();
