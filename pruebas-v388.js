/*
 * BATERIA v1.387 — EL AVISO DE LA TARJETA GRAFICA ABRE LA CONFIGURACION DE GRAFICOS DE WINDOWS.
 *
 * Lo que paso: Erick descargo el .reg de "Configurar con un clic" y Windows 11 lo bloqueo ("Control Inteligente de
 * Aplicaciones ha bloqueado un archivo que podria no ser seguro"), sin opcion de abrirlo igual. Microsoft lo documenta:
 * esa proteccion bloquea los .reg (y .bat, .ps1, .vbs...) descargados de internet. Ahora el camino principal es la propia
 * pantalla de Windows (Configuracion > Sistema > Pantalla > Graficos), que el aviso abre con un clic
 * (ms-settings:display-advancedgraphics), con la ruta del navegador para "Examinar" y un boton para copiarla; el .reg
 * queda como "otra forma", avisando de ese bloqueo.
 *   1. El codigo.
 *   2. Unidad: la direccion de la pantalla de Windows y la ruta de cada navegador.
 *   3. El visor REAL en el navegador: el aviso con Chrome, Edge, Firefox y uno que no se conoce; "Abrir la configuracion de
 *      graficos" (el enlace a Windows), "Copiar la ruta" (al portapapeles de verdad), la otra forma (el .reg descargado),
 *      "todavia" y fuera de Windows.
 */
const fs = require('fs'), cp = require('child_process'), os = require('os'), path = require('path'), http = require('http');
const { VISOR_FALSO, threeMin, b64 } = require('./pruebas-datos/autodesk-de-mentira');
let fallos = 0;
const ok = (c, m) => { if (c) console.log('  OK  ' + m); else { console.log('FALLO ' + m); fallos++; } };
const leer = (f) => fs.readFileSync(f, 'utf8');
const IRIS = 'ANGLE (Intel, Intel(R) Iris(R) Xe Graphics (0x00009A49) Direct3D11 vs_5_0 ps_5_0, D3D11)';
const RUTA = { Chrome: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', Edge: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  Brave: 'C:\\Program Files\\BraveSoftware\\Brave-Browser\\Application\\brave.exe', Firefox: 'C:\\Program Files\\Mozilla Firefox\\firefox.exe' };

(async () => {
  console.log('--- 1. El codigo ---');
  const tg = leer('public/js/tarjeta-grafica.js'), html = leer('public/index.html');
  ok(/const GPU_AJUSTES = 'ms-settings:display-advancedgraphics';/.test(tg) && tg.includes(`'<div class="gpu-botones"><a data-gpu="ajustes" class="gpu-principal" href="' + GPU_AJUSTES + '">Abrir la configuración de gráficos</a>'`),
     'el boton principal del aviso es un ENLACE a la pantalla de graficos de Windows (ms-settings:display-advancedgraphics)');
  ok(tg.includes("if (que === 'ajustes') {") && !/if \(que === 'ajustes'\)[^\n]*preventDefault/.test(tg) && tg.includes('function copiaRuta(b, ruta) {'),
     '   el clic no se detiene (lo abre el navegador, preguntando antes) y queda anotado para confirmar al volver; "Copiar la ruta" la deja en el portapapeles');
  ok(tg.includes('<b>En Windows 11, «Control inteligente de aplicaciones» bloquea este tipo de archivo</b>') && tg.includes('<button data-gpu="otra" class="gpu-enlace">Otra forma: un archivo que lo configura solo (.reg)</button>') &&
     tg.includes("a.download = 'visor-anin-tarjeta-grafica.reg'"), 'el .reg queda como "otra forma", diciendo que Windows 11 lo bloquea (y que no se desactive esa proteccion)');
  ok(html.includes('<script src="js/tarjeta-grafica.js?v=547"></script>') && /js\/app\.js\?v=547/.test(html) && !/\?v=456/.test(html), 'token de cache 463');

  console.log('--- 2. Unidad ---');
  const T = require('./public/js/tarjeta-grafica.js');
  ok(T.GPU_AJUSTES === 'ms-settings:display-advancedgraphics', 'la direccion de Configuracion > Sistema > Pantalla > Graficos (la documentada por Microsoft)');
  ok(Object.keys(RUTA).every(n => T.gpuRutaDe(n) === RUTA[n]) && T.gpuRutaDe('Opera') === '' && T.gpuRutaDe('tu navegador') === '' && T.gpuRutaDe() === '',
     '   la ruta de cada navegador para "Examinar" (Chrome, Edge, Brave, Firefox); de uno que no conoce, ninguna (no la inventa)');
  const terser = require('terser');
  const min = await terser.minify(tg, { compress: { passes: 2 }, mangle: true, format: { comments: false } });
  const dirMin = fs.mkdtempSync(path.join(os.tmpdir(), 'v388-min-')); fs.writeFileSync(path.join(dirMin, 'tg.js'), min.code);
  const TM = require(path.join(dirMin, 'tg.js')); fs.rmSync(dirMin, { recursive: true, force: true });
  ok(!min.error && TM.GPU_AJUSTES === T.GPU_AJUSTES && TM.gpuRutaDe('Edge') === RUTA.Edge, '   minificado (como en Render) sigue igual');

  console.log('--- 3. El visor REAL ---');
  const VFED = 'urn:adsk.wipprod:fs.file:vf.ITEMFED?version=7', IFED = 'urn:adsk.wipprod:dm.lineage:ITEMFED';
  const aps = http.createServer((req, res) => {
    req.resume(); req.on('end', () => {
      const u = decodeURIComponent(req.url.split('?')[0]);
      const j = (x, c) => { res.writeHead(c || 200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(x)); };
      if (u === '/project/v1/hubs') return j({ data: [{ type: 'hubs', id: 'b.h1', attributes: { name: 'GHEMET' } }], links: {} });
      if (u === '/project/v1/hubs/b.h1/projects') return j({ data: [{ type: 'projects', id: 'b.p1', attributes: { name: '100017-E.S. SECHURA' } }], links: {} });
      j({ errors: [{ detail: 'no existe en el APS de mentira' }] }, 404);
    });
  });
  await new Promise(r0 => aps.listen(0, '127.0.0.1', r0));
  const datos = fs.mkdtempSync(path.join(os.tmpdir(), 'v388-')), puerto = 41000 + Math.floor(Math.random() * 90);
  const env = Object.assign({}, process.env, { PORT: String(puerto), DATOS_DIR: datos, HORA_CIERRE: '24', HORA_APERTURA: '0', ADMIN_USER: 'admin', ADMIN_PASS: 'clave-de-prueba', APS_API_BASE: 'http://127.0.0.1:' + aps.address().port, PRUEBA_SESION: '1' });
  delete env.GH_TOKEN; delete env.GH_REPO;
  const envoltorio = path.join(process.cwd(), '_srv-prueba-v388.js');
  fs.writeFileSync(envoltorio, leer('server.js').replace("const API_BASE = 'https://developer.api.autodesk.com';", "const API_BASE = process.env.APS_API_BASE || 'https://developer.api.autodesk.com';"));
  const pr = cp.spawn(process.execPath, [envoltorio], { env, cwd: process.cwd() }); let log = ''; pr.stdout.on('data', t => { log += t; }); pr.stderr.on('data', t => { log += t; });
  const vivo = () => new Promise((res) => { const q = http.get({ host: '127.0.0.1', port: puerto, path: '/acceso', timeout: 5000 }, (x) => { x.resume(); res(x.statusCode === 200); }); q.on('error', () => res(false)); });
  let listo = false; for (let i = 0; i < 60 && !listo; i++) { await new Promise(r0 => setTimeout(r0, 500)); listo = await vivo(); }
  ok(listo, 'el servidor arranca'); if (!listo) console.log(log.slice(-1500));
  const tres = threeMin();
  if (!tres) { console.log('FALTA three.js r71 para la biblioteca de mentira (sin red a npm)'); fallos++; }
  let R = null;
  if (listo && tres) {
    const libRuta = path.join(datos, 'viewer3D.min.js'); fs.writeFileSync(libRuta, tres + '\n;\n' + VISOR_FALSO);
    const sesion = JSON.stringify({ project: '100017-E.S. SECHURA', docs: [{ id: IFED, name: '100017-CNSG001-131-ZZ-MD-BM-100001.nwd', urn: b64(VFED), project: '100017-E.S. SECHURA', proj: 'b.p1' }],
      nav: { hub: 'b.h1', project: 'b.p1', projectName: '100017-E.S. SECHURA' } });
    fs.writeFileSync(path.join(datos, 'conf.json'), JSON.stringify({ B: 'http://127.0.0.1:' + puerto, LIB: libRuta, SES: sesion, IRIS, CAP: process.env.V388_CAPTURAS || '' }));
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
PRUEBA=r"""(a) => { localStorage.setItem('prueba.gpu', JSON.stringify({ renderer: a[0], navegador: a[1], plataforma: a[2] || 'Windows' })); }"""
LIMPIA="() => ['vbim.gpu.ultimo', 'vbim.gpu.sinOtra', 'vbim.gpu.despues', 'vbim.gpu.config'].forEach(k => localStorage.removeItem(k))"
AVISO=r"""() => { const w = document.getElementById('gpuAviso'), T = (x) => (x && x.innerText || '').replace(/\s+/g, ' ').trim(), a = w && w.querySelector('[data-gpu="ajustes"]'), r = w ? w.getBoundingClientRect() : null;
  return w ? { vis: !w.classList.contains('hidden'), tit: T(w.querySelector('.gpu-cab b')), txt: T(w.querySelector('.gpu-cuerpo')),
    pasos: [...w.querySelectorAll('.gpu-cuerpo ol li')].map(T), visibles: [...w.querySelectorAll('[data-gpu]')].filter(b => b.offsetParent !== null).map(b => b.getAttribute('data-gpu') + ':' + T(b)),
    ajustes: a ? { tag: a.tagName, href: a.getAttribute('href'), txt: T(a), principal: a.classList.contains('gpu-principal') } : null, ruta: T(w.querySelector('.gpu-ruta code')) || null,
    otra: !!w.querySelector('.gpu-otra') && !w.querySelector('.gpu-otra').classList.contains('hidden'), otraTxt: T(w.querySelector('.gpu-otra')), hecho: w.querySelector('.gpu-hecho:not(.hidden)') ? T(w.querySelector('.gpu-hecho')) : null,
    flotante: w.dataset.flotante || '', resize: getComputedStyle(w).resize, rect: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)],
    config: localStorage.getItem('vbim.gpu.config'), nAjustes: (window.__vbimGpu && window.__vbimGpu.ajustes) || 0, copiado: (window.__vbimGpu && window.__vbimGpu.copiado) || null } : null; }"""
with sync_playwright() as p:
  b=p.chromium.launch(); ctx=b.new_context(viewport={"width":1280,"height":720}, accept_downloads=True)
  ctx.add_init_script("window.__visorFalsoOpciones = { edificio: true }; try { const g = localStorage.getItem('prueba.gpu'); if (g) window.__vbimGpuPrueba = JSON.parse(g); } catch (e) {}" +
    # el enlace a Windows: se anota a donde iba y no se lanza (en este navegador de prueba no hay Windows que abrir); el visor ve el clic igual
    "document.addEventListener('click', (e) => { const a = e.target.closest && e.target.closest('a[href^=\"ms-settings:\"]'); if (a) { window.__lanzado = (window.__lanzado || []).concat(a.getAttribute('href')); e.preventDefault(); } }, true);")
  ctx.route("**/lmv/**", lambda rt: rt.fulfill(status=200, content_type=("text/css" if rt.request.url.endswith(".css") else "application/javascript"), body=("" if rt.request.url.endswith(".css") else LIB)))
  ctx.route("https://cdnjs.cloudflare.com/**", lambda rt: rt.fulfill(status=200, content_type="application/javascript", body="/* sin red */"))
  ctx.route("**/api/contenido/**", lambda rt: rt.fulfill(status=200, content_type="application/json", body='{"fichas":{}}'))
  ctx.request.post(B+"/api/acceso/admin", data={"usuario":"admin","clave":"clave-de-prueba"})
  ctx.request.post(B+"/api/__prueba/sesion-autodesk", data={"token":"tk-prueba","nombre":"Erick","portal":True})
  try: ctx.grant_permissions(["clipboard-read","clipboard-write"], origin=B)
  except Exception as x: R["err"].append("permisos: "+str(x)[:100])
  pg=ctx.new_page()
  pg.on("pageerror", lambda x: R["err"].append(str(x)[:300]))
  pg.on("console", lambda m: R["consola"].append(m.text[:200]) if m.type in ("error","warning") else None)
  def abre():
    pg.goto(B+"/?entrar=1&interfaz=nueva")
    espera(pg, "() => window.__vbimGpu && window.__vbimGpu.info", 25000)
    return espera(pg, "() => document.getElementById('gpuAviso') && !document.getElementById('gpuAviso').classList.contains('hidden')", 6000)
  try:
    pg.goto(B+"/acceso"); pg.evaluate("s => { localStorage.clear(); localStorage.setItem('visor_session', s); }", C["SES"])
    # ---------------- a) Chrome en Windows con la Intel Iris Xe ----------------
    pg.evaluate(PRUEBA, [C["IRIS"], "Chrome"])
    R["tChrome"]=abre()
    R["chrome"]=pg.evaluate(AVISO)
    if CAP:
      try: pg.screenshot(path=CAP+"/v1.387-aviso-configuracion.png")
      except Exception: pass
    # "Abrir la configuracion de graficos"
    pg.click('#gpuAviso [data-gpu="ajustes"]'); pg.wait_for_timeout(300)
    R["ajustes"]=pg.evaluate(AVISO); R["lanzado"]=pg.evaluate("() => window.__lanzado || []")
    # "Copiar la ruta de Chrome"
    pg.click('#gpuAviso [data-gpu="copia"]'); pg.wait_for_timeout(400)
    R["copia"]=pg.evaluate(AVISO)
    try: R["portapapeles"]=pg.evaluate("() => navigator.clipboard.readText()")
    except Exception as x: R["portapapeles"]="ERROR "+str(x)[:100]
    pg.wait_for_timeout(2600)
    R["copiaVuelve"]=pg.evaluate(AVISO)
    # la otra forma: el .reg
    pg.click('#gpuAviso [data-gpu="otra"]'); pg.wait_for_timeout(200)
    R["otra"]=pg.evaluate(AVISO)
    with pg.expect_download() as dl:
      pg.click('#gpuAviso [data-gpu="config"]')
    d=dl.value; R["descarga"]={"nombre": d.suggested_filename}
    try:
      cuerpo=open(d.path(),"rb").read(); R["descarga"]["texto"]=cuerpo[2:].decode("utf-16-le"); R["descarga"]["bom"]=list(cuerpo[:2])
    except Exception as x: R["descarga"]["error"]=str(x)[:200]
    pg.wait_for_timeout(300)
    R["reg"]=pg.evaluate(AVISO)
    R["regEsperado"]=pg.evaluate("() => window.__vbimGpu.P.gpuRegTexto()")
    # ---------------- b) la vez siguiente, todavia con la integrada ----------------
    R["tTodavia"]=abre()
    R["todavia"]=pg.evaluate(AVISO)
    # ---------------- c) Edge, Firefox y un navegador que no conoce ----------------
    for nav in ["Edge", "Firefox", "Opera"]:
      pg.evaluate(LIMPIA); pg.evaluate(PRUEBA, [C["IRIS"], nav])
      R["t"+nav]=abre(); R[nav]=pg.evaluate(AVISO)
    # ---------------- d) fuera de Windows (un Mac con la Intel): sin aviso solo; desde "como activar la potente", sin el enlace a Windows ----------------
    pg.evaluate(LIMPIA); pg.evaluate(PRUEBA, [C["IRIS"], "Chrome", "macOS"])
    R["tMac"]=abre()
    R["macSolo"]=pg.evaluate(AVISO)
    pg.evaluate("() => window.__vbimGpu.abreAviso(true)"); pg.wait_for_timeout(200)
    R["mac"]=pg.evaluate(AVISO)
  except Exception as x:
    R["excepcion"]=str(x)[:600]
  b.close()
print(json.dumps(R, default=str))
`);
    const corre = (args, ms) => new Promise((res) => { const h = cp.spawn('python3', args); let o = '', e2 = ''; h.stdout.on('data', t => { o += t; }); h.stderr.on('data', t => { e2 += t; }); const t = setTimeout(() => { h.kill(); }, ms); h.on('close', () => { clearTimeout(t); res({ o, e: e2 }); }); });
    const sal = await corre([path.join(datos, 'v.py'), path.join(datos, 'conf.json')], 600000);
    try { R = JSON.parse(sal.o.trim().split('\n').pop()); } catch (e) { console.log(sal.o.slice(-1500) + sal.e.slice(-3000)); }
  }
  if (R) {
    if (process.env.V388_DEBUG) console.log(JSON.stringify(R, null, 1).slice(0, 30000));
    if (R.excepcion) ok(false, 'la prueba en el navegador se corto: ' + R.excepcion.slice(0, 300));
    const Ch = R.chrome || {}, P = Ch.pasos || [];
    console.log('   a) Chrome en Windows, con la integrada');
    ok(R.tChrome != null && Ch.vis && Ch.tit === 'Tu visor no está usando la tarjeta gráfica potente' && /^Está dibujando con Intel\(R\) Iris\(R\) Xe Graphics, la gráfica integrada/.test(Ch.txt || ''), 'al abrir el visor, el aviso: "' + Ch.tit + '"');
    ok(P.length === 4 && P[0] === 'Pulsa Abrir la configuración de gráficos (si Chrome pregunta si abrir Configuración, acepta).' &&
       P[1] === 'Si Chrome no está en la lista: Agregar aplicación de escritorio › Examinar, pega su ruta (Copiar la ruta) en «Nombre de archivo» y pulsa Agregar.' &&
       P[2] === 'Haz clic en Chrome en la lista › Opciones › Alto rendimiento (debe decir tu NVIDIA o AMD) › Guardar.' && P[3] === 'Cierra todas las ventanas de Chrome y vuelve a abrir el visor. Te confirmaré si funcionó.',
       '   los 4 pasos en la pantalla de Windows: ' + P.map((x, i) => (i + 1) + ') ' + x.slice(0, 48) + '…').join(' '));
    ok(JSON.stringify(Ch.ajustes) === JSON.stringify({ tag: 'A', href: 'ms-settings:display-advancedgraphics', txt: 'Abrir la configuración de gráficos', principal: true }) && Ch.ruta === RUTA.Chrome &&
       JSON.stringify(Ch.visibles) === '["x:×","ajustes:Abrir la configuración de gráficos","copia:Copiar la ruta de Chrome","otra:Otra forma: un archivo que lo configura solo (.reg)","sinotra:No tengo otra tarjeta","despues:Recordármelo mañana"]' && !Ch.otra,
       '   el boton principal ABRE la configuracion de graficos de Windows (un enlace ms-settings:), con la ruta de Chrome a la vista y "Copiar la ruta de Chrome"; el .reg queda escondido como "otra forma"');
    ok(Ch.flotante === '1' && Ch.resize === 'both' && /El visor anota el nombre de la tarjeta gráfica con la que dibuja \(nada más\)/.test(Ch.txt || ''), '   se mueve y se agranda, y sigue diciendo lo que anota (' + (Ch.rect || []).join(', ') + ')');
    const Aj = R.ajustes || {};
    ok(JSON.stringify(R.lanzado) === '["ms-settings:display-advancedgraphics"]' && Aj.nAjustes === 1 && +Aj.config > 0 &&
       Aj.hecho === 'Si Windows abrió la configuración de gráficos, sigue los pasos 2 a 4. (Si no se abrió, entra a mano: Configuración › Sistema › Pantalla › Gráficos.) Al volver a abrir el visor te confirmo si ya usa la tarjeta potente.',
       '"Abrir la configuración de gráficos": el navegador recibe el enlace a Windows (aqui se intercepta) y el aviso explica que sigue; queda anotado para confirmar al volver');
    const Co = R.copia || {}, Cv = R.copiaVuelve || {};
    ok(R.portapapeles === RUTA.Chrome && Co.copiado === RUTA.Chrome && (Co.visibles || []).includes('copia:✓ Ruta copiada') && (Cv.visibles || []).includes('copia:Copiar la ruta de Chrome'),
       '"Copiar la ruta de Chrome": "' + R.portapapeles + '" queda en el PORTAPAPELES (para pegarla en Examinar) y el boton lo confirma');
    const Ot = R.otra || {}, Ds = R.descarga || {}, Rg = R.reg || {};
    ok(Ot.otra && /^Descarga «visor-anin-tarjeta-grafica\.reg», ábrelo con doble clic y acepta los avisos de Windows \(pone «Alto rendimiento» a Chrome, Edge, Brave y Firefox\)\. En Windows 11, «Control inteligente de aplicaciones» bloquea este tipo de archivo: si te sale ese aviso, es normal; usa los pasos de arriba \(no desactives esa protección\)\./.test(Ot.otraTxt || ''),
       '"Otra forma": el .reg, diciendo que Windows 11 lo bloquea y que se usen los pasos (sin desactivar la proteccion)');
    ok(Ds.nombre === 'visor-anin-tarjeta-grafica.reg' && JSON.stringify(Ds.bom) === '[255,254]' && Ds.texto === R.regEsperado && /^Descargado\. Ábrelo desde Descargas \(doble clic\).*Si Windows lo bloquea \(«Control inteligente de aplicaciones»\), usa Abrir la configuración de gráficos\./.test(Rg.hecho || ''),
       '   y sigue descargandose de verdad (el mismo .reg), con la misma advertencia al descargarlo');
    console.log('   b) La vez siguiente');
    const Td = R.todavia || {};
    ok(R.tTodavia != null && Td.tit === 'El visor todavía usa la gráfica integrada' && /^Sigue dibujando con Intel\(R\) Iris\(R\) Xe Graphics\. ¿Cerraste el navegador por completo \(todas sus ventanas, y desde el ícono junto al reloj si sigue abierto\)\? Si ya lo hiciste, revisa que Chrome tenga Alto rendimiento:/.test(Td.txt || '') &&
       (Td.pasos || []).length === 4 && (Td.ajustes || {}).href === 'ms-settings:display-advancedgraphics', 'si sigue con la integrada: "' + Td.tit + '", con los mismos pasos y el enlace a Windows');
    console.log('   c) Cada navegador');
    const Ed = R.Edge || {}, Ff = R.Firefox || {}, Op = R.Opera || {};
    ok(Ed.ruta === RUTA.Edge && (Ed.visibles || []).includes('copia:Copiar la ruta de Edge') && /^Haz clic en Edge en la lista/.test((Ed.pasos || [])[2] || '') && /^Cierra todas las ventanas de Edge/.test((Ed.pasos || [])[3] || ''),
       'con Edge, su ruta (' + Ed.ruta + ') y sus pasos');
    ok(Ff.ruta === RUTA.Firefox && (Ff.visibles || []).includes('copia:Copiar la ruta de Firefox'), '   con Firefox, la suya (' + Ff.ruta + ')');
    ok(Op.ruta === null && !(Op.visibles || []).some(x => /^copia/.test(x)) && (Op.pasos || [])[1] === 'Si Opera no está en la lista: Agregar aplicación de escritorio › Examinar, busca el archivo de tu navegador (.exe) y pulsa Agregar.' && (Op.ajustes || {}).href === 'ms-settings:display-advancedgraphics',
       '   con un navegador que no conoce, no inventa una ruta: "busca el archivo de tu navegador (.exe)"');
    console.log('   d) Fuera de Windows');
    const Ms = R.macSolo, Mc = R.mac || {};
    ok((Ms === null || Ms.vis === false) && Mc.vis && !Mc.ajustes && /En tu sistema, elige la tarjeta potente para el navegador en la configuración de gráficos del equipo/.test(Mc.txt || ''),
       'en un Mac no sale solo; desde "cómo activar la potente", el texto general, sin el enlace a Windows');
    ok(!(R.err || []).length, 'sin errores de JavaScript' + ((R.err || []).length ? ': ' + R.err.join(' | ').slice(0, 300) : ''));
    const avisos = (R.consola || []).filter(t => /tarjeta-grafica/.test(t));
    ok(!avisos.length, 'y sin avisos de tarjeta-grafica.js en la consola' + (avisos.length ? ': ' + avisos.join(' | ').slice(0, 300) : ''));
  } else if (listo && tres) ok(false, 'el visor corre en el navegador');
  pr.kill(); aps.close(); try { fs.unlinkSync(envoltorio); } catch (e) {}
  fs.rmSync(datos, { recursive: true, force: true });
  if (fallos) { console.log('\n== ' + fallos + ' FALLOS =='); process.exit(1); }
  console.log('\n== v1.387 EN ORDEN ==');
})();
