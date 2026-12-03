/*
 * BATERIA v1.382 — MODO INMERSIVO SIN ELEMENTOS QUE DESAPARECEN; MODELOS / PLANOS SIN COLOREAR Y LA ESPECIALIDAD POR EL
 * PENULTIMO CODIGO.
 *
 * Lo que pidio Erick: (1) "conforme avanzo se desaparecen muros, mobiliario y demas" en el modo inmersivo (en su captura,
 * abajo: "Renderizando..."); (2) en Modelos / Planos, "al seleccionar cualquier nivel no se coloree el modelo (se mantenga
 * normal sin aplicar filtros de color)"; (3) los planos en "?" (sin especialidad): "el codigo para Sechura, Mancora y Talara
 * es el penultimo de su codificacion completa" — 100017-CNSG001-131-01-DR-MD-000001: MD, y sus planos dicen "Equipamiento".
 *   1. El codigo.
 *   2. Unidad: la especialidad por el penultimo campo (MD tras DR) y su nombre por lo que dicen sus planos.
 *   3. El visor REAL (app.js, modelos-planos.js, modo-inmersivo.js... tal cual) con un Autodesk de mentira que DIBUJA el
 *      edificio (con la silla, el monitor, el reloj, la pizarra y la ventana del hall) y que, como el de Autodesk, dibuja POR
 *      PARTES mientras la camara se mueve (primero lo grande y cercano; lo pequeno, lo lejano y los vidrios al final) y
 *      completa el cuadro cuando la camara se queda quieta:
 *      a) Modelos / Planos: el boton de nivel no crea ni cambia el filtro ● Nivel ni colorea; MD sale como "Equipamiento";
 *      b) modo inmersivo: con el "Dibujo completo" (por defecto) cada cuadro trae TODO tambien caminando; parado, la camara
 *         no se toca; en "rapido" al caminar falta lo pequeno y al detenerse se completa; al salir vuelve lo que habia; si
 *         la pagina se cerro a medias, al volver se devuelve.
 */
const fs = require('fs'), cp = require('child_process'), os = require('os'), path = require('path'), http = require('http');
const { VISOR_FALSO, threeMin, b64 } = require('./pruebas-datos/autodesk-de-mentira');
let fallos = 0;
const ok = (c, m) => { if (c) console.log('  OK  ' + m); else { console.log('FALLO ' + m); fallos++; } };
const leer = (f) => fs.readFileSync(f, 'utf8');

(async () => {
  console.log('--- 1. El codigo ---');
  const mp = leer('public/js/modelos-planos.js'), vi = leer('public/js/modo-inmersivo.js'), html = leer('public/index.html');
  const eligeNivel = mp.slice(mp.indexOf('function mpEligeNivel('), mp.indexOf('\n}\n', mp.indexOf('function mpEligeNivel(')));
  ok(eligeNivel.length > 50 && !/addFilter|applyView|renderFilters|filters\.|setThemingColor|isolate/.test(eligeNivel) && /MP\.propio = \{ clave:/.test(eligeNivel),
     'modelos-planos.js: elegir un nivel con los botones del panel NO toca el modelo (ni filtro ● Nivel, ni colores, ni aislar)');
  ok(/let cod = c\.rol && \(MP_TIPOS_PLANO\.has\(c\.tipo\) \|\| !c\.tipo \|\| !MP_TIPOS_DOC\.has\(c\.rol\)\) \? c\.rol : '';/.test(mp) && /const MP_ESP_RESPALDO = \{ MD: 'Equipamiento' \};/.test(mp),
     'modelos-planos.js: la especialidad es el PENULTIMO campo del codigo tras un tipo de plano (DR), aunque sea "MD"');
  // v1.383: el "Dibujo completo" es ahora el nivel de graficos "Bueno" (y "rapido" el "Bajo"): Pausa › Graficos
  ok(/const base = \{ prog: false,/.test(vi) && /v\.setProgressiveRendering\(!!P\.prog\)/.test(vi) && /viGrafSale\(\);   \/\/ v1\.382\/v1\.383/.test(vi) && /window\.addEventListener\('pagehide'/.test(vi),
     'modo-inmersivo.js: "Dibujo completo" (Graficos: Bueno, el visor dibuja todo en cada cuadro) mientras dura el modo; al salir (o si se cierra la pagina) vuelve lo que habia');
  ok(/if \(u && igual\(u\.ojo, ojo\) && igual\(u\.foco, foco\) && igual\(nv\.getPosition\(\), ojo\)\) return false;/.test(vi) && /if \(firma === a\.firma\) return;/.test(vi),
     'modo-inmersivo.js: la camara (y la figura) solo se tocan si cambian: parado, el visor completa el cuadro');
  ok(/data-vi-graf="' \+ v \+ '"/.test(vi) && /js\/modo-inmersivo\.js\?v=547/.test(html) && /js\/modelos-planos\.js\?v=547/.test(html), 'la pausa tiene "Graficos: Bueno (completo) / Bajo (rapido)"; token 454');

  console.log('--- 2. Unidad ---');
  const M = require('./public/js/modelos-planos.js');
  const E = (n, r) => JSON.stringify(M.mpEspecialidad(n, r || ''));
  ok(E('100017-CNSG001-131-01-DR-MD-000001.pdf') === '{"cod":"MD","nombre":"Equipamiento"}' && E('100017-CNSG001-131-01-DR-MD-000106.pdf') === '{"cod":"MD","nombre":"Equipamiento"}',
     'la especialidad de 100017-CNSG001-131-01-DR-MD-000001 es el penultimo codigo: MD (Equipamiento); antes caia en "Sin especialidad"');
  ok(E('100017-CNSG001-131-01-DR-AR-000102.pdf') === '{"cod":"AR","nombre":"Arquitectura"}' && E('100017-CNSG001-131-01-DR-ET-000001.pdf') === '{"cod":"ET","nombre":"Especialidad ET"}' &&
     E('plano.pdf', 'Archivos de proyecto / 02_SHARED / 02.04_RIBA 4 / 02.04.03_ES / 02.04.03.02_DR') === '{"cod":"ES","nombre":"Estructuras"}',
     '   las demas como siempre (AR = Arquitectura; un codigo nuevo, "Especialidad ET"; sin codigo, por su carpeta)');
  ok(!M.mpEsPlano('100017-CNSG001-131-01-MD-AR-000001.pdf', 'Memoria descriptiva') && M.mpEsPlano('100017-CNSG001-131-01-DR-MD-000001.pdf', 'x'), '   una MEMORIA (tipo MD) sigue sin ser plano; un plano DR-MD si lo es');
  ok(M.mpNombrePorDescripciones(['359. Plano General De Equipamiento Primer Nivel', '149. Plano General de Equipamiento - Primer Nivel', '149. Plano general de equipamiento 2 - Primer nivel']) === 'Equipamiento',
     '   y su nombre sale de lo que dicen sus planos ("Plano General de Equipamiento..."): Equipamiento');

  console.log('--- 3. El visor REAL ---');
  const VFED = 'urn:adsk.wipprod:fs.file:vf.ITEMFED?version=7', IFED = 'urn:adsk.wipprod:dm.lineage:ITEMFED';
  const F = (n) => 'urn:adsk.wipprod:fs.folder:co.' + n;
  const aps = http.createServer((req, res) => {
    req.resume(); req.on('end', () => {
      const u = decodeURIComponent(req.url.split('?')[0]);
      const j = (x, c) => { res.writeHead(c || 200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(x)); };
      if (u === '/project/v1/hubs') return j({ data: [{ type: 'hubs', id: 'b.h1', attributes: { name: 'GHEMET' } }], links: {} });
      if (u === '/project/v1/hubs/b.h1/projects') return j({ data: [{ type: 'projects', id: 'b.p1', attributes: { name: '100017-E.S. SECHURA' } }], links: {} });
      if (u === '/project/v1/hubs/b.h1/projects/b.p1/topFolders') return j({ data: [{ type: 'folders', id: F('TOP'), attributes: { name: 'Archivos de proyecto', displayName: 'Archivos de proyecto' } }], included: [], links: {} });
      if (u === '/data/v1/projects/b.p1/folders/' + F('TOP') + '/contents') return j({ data: [{ type: 'folders', id: F('NWD'), attributes: { name: 'NWD', displayName: 'NWD' } }], included: [], links: {} });
      if (u === '/data/v1/projects/b.p1/folders/' + F('NWD') + '/contents') return j({ data: [{ type: 'items', id: IFED, attributes: { displayName: '100017-CNSG001-131-ZZ-MD-BM-100001.nwd' }, relationships: { tip: { data: { type: 'versions', id: VFED } } } }],
        included: [{ type: 'versions', id: VFED, attributes: { name: '100017-CNSG001-131-ZZ-MD-BM-100001.nwd', displayName: '100017-CNSG001-131-ZZ-MD-BM-100001.nwd', versionNumber: 7, lastModifiedTime: '2026-10-01T10:00:00Z' }, relationships: { item: { data: { id: IFED } } } }], links: {} });
      j({ errors: [{ detail: 'no existe en el APS de mentira' }] }, 404);
    });
  });
  await new Promise(r => aps.listen(0, '127.0.0.1', r));
  const datos = fs.mkdtempSync(path.join(os.tmpdir(), 'v383-')), puerto = 40500 + Math.floor(Math.random() * 90);
  const env = Object.assign({}, process.env, { PORT: String(puerto), DATOS_DIR: datos, HORA_CIERRE: '24', HORA_APERTURA: '0', ADMIN_USER: 'admin', ADMIN_PASS: 'clave-de-prueba', APS_API_BASE: 'http://127.0.0.1:' + aps.address().port, PRUEBA_SESION: '1' });
  delete env.GH_TOKEN; delete env.GH_REPO;
  const envoltorio = path.join(process.cwd(), '_srv-prueba-v383.js');
  fs.writeFileSync(envoltorio, leer('server.js').replace("const API_BASE = 'https://developer.api.autodesk.com';", "const API_BASE = process.env.APS_API_BASE || 'https://developer.api.autodesk.com';"));
  const pr = cp.spawn(process.execPath, [envoltorio], { env, cwd: process.cwd() }); let log = ''; pr.stdout.on('data', t => { log += t; }); pr.stderr.on('data', t => { log += t; });
  let galleta = '';
  const pide = (m, rt, cuerpo) => new Promise((res) => {
    const b = cuerpo == null ? null : Buffer.from(JSON.stringify(cuerpo));
    const q = http.request({ host: '127.0.0.1', port: puerto, path: rt, method: m, timeout: 15000, agent: false, headers: Object.assign({ Accept: 'application/json' }, galleta ? { Cookie: galleta } : {}, b ? { 'Content-Type': 'application/json', 'Content-Length': b.length } : {}) }, (x) => {
      let t = ''; x.on('data', c => { t += c; }); x.on('end', () => { const sc = x.headers['set-cookie']; if (sc && sc.length) galleta = sc.map(c => c.split(';')[0]).join('; '); let j = null; try { j = JSON.parse(t); } catch (e) {} res({ s: x.statusCode, j, t }); });
    });
    q.on('error', () => res({ s: 0 })); if (b) q.write(b); q.end();
  });
  let listo = false; for (let i = 0; i < 60 && !listo; i++) { await new Promise(r => setTimeout(r, 500)); listo = (await pide('GET', '/acceso')).s === 200; }
  ok(listo, 'el servidor arranca'); if (!listo) console.log(log.slice(-1500));
  if (listo) {
    await pide('POST', '/api/acceso/admin', { usuario: 'admin', clave: 'clave-de-prueba' });
    await pide('POST', '/api/__prueba/sesion-autodesk', { token: 'tk-prueba', nombre: 'Erick', portal: true });
    // el indice de documentos del proyecto (el de "Buscar en todo el proyecto"), con los planos MD de Equipamiento de Sechura
    const R4 = 'Archivos de proyecto / 02_SHARED / 02.04_RIBA 4';
    const fila = (n, desc, carpeta, k) => ({ id: 'urn:adsk.wipprod:dm.lineage:PL' + k, name: '100017-CNSG001-131-01-' + n + '.pdf', desc, ext: 'pdf', mod: '2026-09-30T09:32:00Z', modPor: 'Ana', vers: 3, ruta: R4 + ' / ' + carpeta, carpetaId: F('C' + k) });
    let k = 0;
    const filas = [
      fila('DR-AR-000111', '275. Planta General Del Primer Nivel - Sechura', '02.04.02_AR / 02.04.02.02_DR', ++k),
      fila('DR-AR-000119', '276. Planta del Primer Nivel - Sector A1 - Sechura', '02.04.02_AR / 02.04.02.02_DR', ++k),
      fila('DR-AR-000201', '277. Planta General Del Segundo Nivel - Sechura', '02.04.02_AR / 02.04.02.02_DR', ++k),
      fila('DR-MD-000001', '359. Plano General De Equipamiento Primer Nivel', '02.04.13_MD / 02.04.13.02_DR', ++k),
      fila('DR-MD-000101', '149. Plano General de Equipamiento - Primer Nivel', '02.04.13_MD / 02.04.13.02_DR', ++k),
      fila('DR-MD-000105', '149. Plano general de equipamiento 2 - Primer nivel', '02.04.13_MD / 02.04.13.02_DR', ++k),
      fila('DR-MD-000106', '149. Plano general de equipamiento 3 - Primer nivel', '02.04.13_MD / 02.04.13.02_DR', ++k),
      fila('DR-MD-000120', '150. Plano de equipamiento del Primer Nivel - Sector B - Sechura', '02.04.13_MD / 02.04.13.02_DR', ++k),
      fila('DR-MD-000201', '151. Plano General de Equipamiento - Segundo Nivel', '02.04.13_MD / 02.04.13.02_DR', ++k),
      fila('MD-AR-000001', 'Memoria descriptiva de arquitectura del Primer Nivel', '02.04.02_AR', ++k),
    ];
    const pv = await pide('PUT', '/api/indice/b.p1', { carpetas: 24, filas });
    ok(pv.s === 200, '(el indice de documentos del proyecto, con los planos MD de Equipamiento)');
  }
  const tres = threeMin();
  if (!tres) { console.log('FALTA three.js r71 para la biblioteca de mentira (sin red a npm)'); fallos++; }
  let R = null;
  const SALIDA = process.env.V383_CAPTURAS || (fs.existsSync('/mnt/user-data/outputs') ? '/mnt/user-data/outputs' : '');
  if (listo && tres) {
    const libRuta = path.join(datos, 'viewer3D.min.js'); fs.writeFileSync(libRuta, tres + '\n;\n' + VISOR_FALSO);
    const sesion = JSON.stringify({ project: '100017-E.S. SECHURA', docs: [{ id: IFED, name: '100017-CNSG001-131-ZZ-MD-BM-100001.nwd', urn: b64(VFED), project: '100017-E.S. SECHURA', proj: 'b.p1' }],
      nav: { hub: 'b.h1', project: 'b.p1', projectName: '100017-E.S. SECHURA' } });
    const conf = { B: 'http://127.0.0.1:' + puerto, LIB: libRuta, SES: sesion, TRABAJADOR: path.join(process.cwd(), 'public', 'vendor', 'pdf.worker.min.js'), CAP: SALIDA };
    fs.writeFileSync(path.join(datos, 'conf.json'), JSON.stringify(conf));
    fs.writeFileSync(path.join(datos, 'v.py'), `from playwright.sync_api import sync_playwright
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
D="() => { const d = __visorFalso.dibujo; return { cuadros: d.cuadros, completos: d.completos, parciales: d.parciales, setView: d.setView, ultimo: d.ultimo ? { n: d.ultimo.n, total: d.ultimo.total, completo: d.ultimo.completo, faltan: d.ultimo.faltan.map(i => (models[0].getInstanceTree().getNodeName(models[0].getInstanceTree().getNodeParentId(i)) || '').replace(/ \\\\[\\\\d+\\\\]$/, '')) } : null, prog: viewer._prog }; }"
def muestrea(pg, segundos, basta=None):
  # muestras del dibujo durante "segundos" (o hasta que "basta(muestras)" se cumpla, si el equipo va lento: hasta 3 veces mas)
  out=[]; t0=time.time()
  while True:
    out.append(pg.evaluate(D)); pg.wait_for_timeout(90)
    t=time.time()-t0
    if t >= segundos and (basta is None or basta(out) or t >= segundos * 3): break
  return out
with sync_playwright() as p:
  b=p.chromium.launch(); ctx=b.new_context(viewport={"width":1280,"height":720})
  ctx.add_init_script("window.__visorFalsoOpciones = { edificio: true, mobiliario: true, progresivo: true };")
  ctx.add_init_script("try { localStorage.setItem('visor-inmersivo-pregunta-planos', 'no'); } catch (e) {}")   # (v1.384: sin la pregunta de los planos al entrar: esta bateria prueba lo suyo; la pregunta, pruebas-v385.js)
  ctx.route("**/lmv/**", lambda rt: rt.fulfill(status=200, content_type=("text/css" if rt.request.url.endswith(".css") else "application/javascript"), body=("" if rt.request.url.endswith(".css") else LIB)))
  TRAB=open(C["TRABAJADOR"]).read()
  ctx.route("https://cdnjs.cloudflare.com/**", lambda rt: rt.fulfill(status=200, content_type="application/javascript", body=(TRAB if rt.request.url.endswith("/pdf.js/3.11.174/pdf.worker.min.js") else "/* sin red */")))
  ctx.request.post(B+"/api/acceso/admin", data={"usuario":"admin","clave":"clave-de-prueba"})
  ctx.request.post(B+"/api/__prueba/sesion-autodesk", data={"token":"tk-prueba","nombre":"Erick","portal":True})
  pg=ctx.new_page()
  pg.on("pageerror", lambda x: R["err"].append(str(x)[:300]))
  pg.on("dialog", lambda d: d.accept())
  pg.on("console", lambda m: R["consola"].append(m.text[:200]) if m.type in ("error","warning") else None)
  pg.goto(B+"/acceso"); pg.evaluate("s => localStorage.setItem('visor_session', s)", C["SES"])
  pg.goto(B+"/?entrar=1&interfaz=nueva")
  R["tIndice"]=espera(pg, "() => typeof props !== 'undefined' && props.byParam && props.byParam.get(CANON_PREFIX + 'Nivel') && props.byParam.get(CANON_PREFIX + 'Categoria') && !indiceEnMarcha && models.length > 0 && typeof allRooms !== 'undefined' && allRooms.length >= 4", 90000)
  if R["tIndice"] is not None:
    # ---------------- a) MODELOS / PLANOS ----------------
    pg.click("#modulos .mod[data-m='in-planos']")
    R["tChips"]=espera(pg, "() => document.querySelectorAll('#mpVentana [data-mpnivel]').length > 0 && typeof IDX !== 'undefined' && IDX.filas && IDX.filas.length >= 10 && /Elige un nivel/.test(document.getElementById('mpVentana').innerText)", 30000)
    EST="() => ({ filtros: filters.map(f => f.param + ':' + f.selected.size + (f.colorBy ? ':color' : '')), tema: __visorFalso.tema.length, ocultos: viewer._ocultos.size })"
    R["mpAntes"]=pg.evaluate(EST)
    pg.click("#mpVentana [data-mpnivel='n1']")
    espera(pg, "() => document.querySelectorAll('#mpVentana [data-mpesp]').length > 0", 10000)
    pg.wait_for_timeout(600)
    R["mpN1"]=pg.evaluate(EST)
    R["esp"]=pg.evaluate("() => [...document.querySelectorAll('#mpVentana [data-mpesp]')].map(b => [b.getAttribute('data-mpesp'), b.querySelector('.mp-nom').innerText, b.querySelector('.mp-n').innerText, b.title || ''])")
    R["chipOn"]=pg.evaluate("() => [...document.querySelectorAll('#mpVentana .mp-chip.on')].map(b => b.getAttribute('data-mpnivel'))")
    R["chipTitulo"]=pg.evaluate("() => (document.querySelector('#mpVentana [data-mpnivel=n1]') || {}).title || ''")
    pg.click("#mpVentana [data-mpesp='MD']"); pg.wait_for_timeout(250)
    R["listaMD"]=pg.evaluate("""() => { const out = []; for (const el of document.querySelectorAll('#mpVentana .mp-grupo, #mpVentana [data-mpplano]')) out.push(el.classList.contains('mp-grupo') ? '# ' + el.textContent : el.querySelector('.mp-pc').innerText + (el.querySelector('.mp-sector') ? ' [' + el.querySelector('.mp-sector').innerText + ']' : '') + ' | ' + el.querySelector('.mp-pd').innerText); return out; }""")
    pg.evaluate("() => { viewer.navigation.setView(new THREE.Vector3(8, -22, 26), new THREE.Vector3(36, 20, 0)); }"); pg.wait_for_timeout(700)   # el edificio a la vista: sin colores
    R["mpColores"]=pg.evaluate("() => __visorFalso.tema.length")
    foto(pg, "v1.382-modelos-planos-equipamiento.png")
    pg.click("#mpVentana [data-mpnivel='n1']"); pg.wait_for_timeout(400)
    R["ninguno"]=pg.evaluate("() => ({ on: [...document.querySelectorAll('#mpVentana .mp-chip.on')].length, pide: /Elige un nivel/.test(document.getElementById('mpVentana').innerText), est: (" + EST + ")() })")
    # quien elige el nivel en Visor con filtros (como siempre): el panel le sigue
    pg.evaluate("() => { const f = addFilter(CANON_PREFIX + 'Nivel'); f.selected = new Set(f.values.map(v => v.value).filter(v => /segundo/i.test(v))); renderFilters(); applyView(); }")
    R["tSegundo"]=espera(pg, "() => /Segundo nivel/.test(document.querySelector('#mpVentana .mp-sub').innerText)", 10000)
    R["segundo"]=pg.evaluate("() => ({ chipOn: [...document.querySelectorAll('#mpVentana .mp-chip.on')].map(b => b.getAttribute('data-mpnivel')), esp: [...document.querySelectorAll('#mpVentana [data-mpesp]')].map(b => b.getAttribute('data-mpesp') + ':' + b.querySelector('.mp-n').innerText) })")
    pg.evaluate("() => { filters.length = 0; renderFilters(); applyView(); }")
    pg.click("#mpVentana [data-mp='cerrar']")
    # ---------------- b) EL MODO INMERSIVO ----------------
    pg.evaluate("() => { try { localStorage.removeItem('visor-inmersivo-dibujo'); localStorage.setItem('visor-inmersivo-graficos', JSON.stringify({ modo: 'bueno', det: {} })); } catch (e) {} }")   # v1.383: Graficos "Bueno" = el dibujo completo
    R["progAntes"]=pg.evaluate("() => viewer._prog")
    pg.click("#btnInmersivo")
    R["tJuego"]=espera(pg, "() => __inmersivo.INM.fase === 'juego'", 30000)
    pg.wait_for_timeout(500)
    R["entra"]=pg.evaluate("() => ({ prog: viewer._prog, dibujo: __inmersivo.INM.graf.nivel === 'bueno' ? 'completo' : __inmersivo.INM.graf.nivel, clave: localStorage.getItem('visor-inmersivo-previo') ? '1' : null, modo: document.querySelector('#viHud .vi-modo').innerText })")
    # parado en la entrada: la camara no se toca y no se redibuja nada
    d0=pg.evaluate(D); pg.wait_for_timeout(800); d1=pg.evaluate(D)
    R["quieto"]={"antes": d0, "despues": d1}
    # algo mas del visor vuelve a encender el dibujo por partes (las "Opciones graficas" que la interfaz aplica al arrancar): se vuelve al completo
    pg.evaluate("() => viewer.setProgressiveRendering(true)")
    R["tVigila"]=espera(pg, "() => viewer._prog === false", 5000)
    espera(pg, "() => __visorFalso.dibujo.ultimo && __visorFalso.dibujo.ultimo.completo && viewer._prog === false", 5000)   # (el cuadro ya con el dibujo completo)
    # caminar hacia el mostrador con el DIBUJO COMPLETO: cada cuadro trae todo
    pg.keyboard.down("w")
    R["caminando"]=muestrea(pg, 3.0, lambda m: len(m) >= 6 and m[-1]["cuadros"] - m[0]["cuadros"] >= 4)
    R["tMostrador"]=espera(pg, "() => __inmersivo.INM.e.y > 12 && __inmersivo.INM.e.bloqueado", 40000)
    pg.keyboard.up("w"); pg.wait_for_timeout(300)
    pg.evaluate("() => { __inmersivo.INM.e.yaw = Math.PI / 2 + 0.32; __inmersivo.INM.e.pitch = -0.06; }"); pg.wait_for_timeout(600)
    R["hall"]=pg.evaluate(D)
    R["hallVisibles"]=pg.evaluate("() => viewer._escena.mallas.filter(o => o.visible).map(o => (models[0].getInstanceTree().getNodeName(models[0].getInstanceTree().getNodeParentId(o.userData.dbId)) || '').replace(/ \\\\[\\\\d+\\\\]$/, ''))")
    pg.evaluate("() => { const a = document.querySelector('#viHud .vi-aviso'); if (a) a.textContent = ''; }")   # (el aviso de cuadros por segundo es del navegador de prueba, sin tarjeta grafica)
    foto(pg, "v1.382-inmersivo-dibujo-completo.png")
    # la pausa: "Graficos: Bajo" (el "Dibujo: rapido" de la v1.382)
    pg.evaluate("() => { if (document.pointerLockElement) document.exitPointerLock(); }"); pg.wait_for_timeout(200)
    pg.evaluate("() => __inmersivo.viMenu(true)"); pg.wait_for_timeout(300)
    R["menuDibujo"]=pg.evaluate("() => { const b = document.querySelector('#viMenu button[data-vi-graf].on'); return b ? 'Dibujo: completo (Graficos: ' + b.innerText + ')' : ''; }")
    pg.evaluate("() => document.querySelector('#viMenu button[data-vi-graf=bajo]').click()"); pg.wait_for_timeout(200)
    R["rapido"]=pg.evaluate("() => ({ prog: viewer._prog, dibujo: __inmersivo.INM.graf.nivel === 'bajo' ? 'rapido' : __inmersivo.INM.graf.nivel, guardado: JSON.parse(localStorage.getItem('visor-inmersivo-graficos') || '{}').modo === 'bajo' ? 'rapido' : '', boton: 'rápido (Graficos: ' + ((document.querySelector('#viMenu button[data-vi-graf].on') || {}).innerText || '') + ')' })")
    pg.evaluate("() => __inmersivo.viMenu(false)"); pg.wait_for_timeout(300)
    # en "rapido", caminando falta lo pequeno; al detenerse se completa (la camara ya no se toca)
    pg.keyboard.down("s")
    R["rapidoCaminando"]=muestrea(pg, 2.0, lambda m: len(m) >= 6 and m[-1]["parciales"] - m[0]["parciales"] >= 3)
    pg.evaluate("() => { __inmersivo.INM.e.yaw = Math.PI / 2 + 0.32; }")
    pg.keyboard.up("s")
    R["tCompleta"]=espera(pg, "() => __visorFalso.dibujo.ultimo && __visorFalso.dibujo.ultimo.completo", 4000)
    pg.wait_for_timeout(300)
    s0=pg.evaluate(D); pg.wait_for_timeout(700); s1=pg.evaluate(D)
    R["rapidoQuieto"]={"antes": s0, "despues": s1}
    # vuelta al completo (lo que se quiere para verificar) y salir: el visor queda como estaba
    pg.evaluate("() => __inmersivo.viMenu(true)"); pg.wait_for_timeout(200)
    pg.evaluate("() => document.querySelector('#viMenu button[data-vi-graf=bueno]').click()"); pg.wait_for_timeout(200)
    R["deNuevo"]=pg.evaluate("() => ({ prog: viewer._prog, dibujo: __inmersivo.INM.graf.nivel === 'bueno' ? 'completo' : __inmersivo.INM.graf.nivel })")
    pg.evaluate("() => document.querySelector('#viMenu button[data-vi=salir]').click()"); pg.wait_for_timeout(500)
    R["salida"]=pg.evaluate("() => ({ activo: __inmersivo.INM.activo, prog: viewer._prog, clave: localStorage.getItem('visor-inmersivo-previo') || localStorage.getItem('visor-inmersivo-progresivo'), progresivo: __visorFalso.progresivo.slice() })")
    # si la pagina se cerro con el modo abierto: al volver, el visor recupera el dibujo por partes
    pg.evaluate("() => { localStorage.setItem('visor-inmersivo-progresivo', '1'); }")
    pg.reload()
    R["tVuelta"]=espera(pg, "() => typeof viewer !== 'undefined' && viewer && viewer._prog === true && localStorage.getItem('visor-inmersivo-progresivo') === null && __visorFalso.progresivo.length > 0", 30000)
    R["vuelta"]=pg.evaluate("() => ({ prog: (typeof viewer !== 'undefined' && viewer) ? viewer._prog : null, clave: localStorage.getItem('visor-inmersivo-progresivo'), progresivo: __visorFalso.progresivo.slice() })")
  b.close()
print(json.dumps(R))
`);
    const corre = (args, ms) => new Promise((res) => { const h = cp.spawn('python3', args); let o = '', e2 = ''; h.stdout.on('data', t => { o += t; }); h.stderr.on('data', t => { e2 += t; }); const t = setTimeout(() => { h.kill(); }, ms); h.on('close', () => { clearTimeout(t); res({ o, e: e2 }); }); });
    const sal = await corre([path.join(datos, 'v.py'), path.join(datos, 'conf.json')], 600000);
    try { R = JSON.parse(sal.o.trim().split('\n').pop()); } catch (e) { console.log(sal.o.slice(-1500) + sal.e.slice(-3000)); }
  }
  if (R) {
    if (process.env.V383_DEBUG) console.log(JSON.stringify(R, null, 1).slice(0, 14000));
    ok(R.tIndice != null, 'el visor abre el federado (con el edificio y su mobiliario) y arma su indice');
    console.log('   a) Modelos / Planos');
    const A0 = R.mpAntes || {}, A1 = R.mpN1 || {};
    ok(R.tChips != null && JSON.stringify(R.chipOn) === '["n1"]' && JSON.stringify(A1.filtros) === JSON.stringify(A0.filtros) && !(A1.filtros || []).some(x => /Nivel/.test(x)) && A1.tema === A0.tema && A1.ocultos === A0.ocultos,
       'el boton "Primer nivel" muestra sus planos y el modelo SE QUEDA NORMAL: sin filtro ● Nivel, sin colores (' + A1.tema + ' colores puestos, igual que antes), nada oculto');
    ok(/el modelo no cambia/.test(R.chipTitulo || ''), '   y el boton lo dice al pasar el raton: "' + R.chipTitulo + '"');
    const esp = (R.esp || []).map(x => x[0] + ' ' + x[1] + ': ' + x[2]);
    ok(JSON.stringify(esp) === JSON.stringify(['AR Arquitectura: 2 plano(s): 1 general(es), 1 de sectores', 'MD Equipamiento: 5 plano(s): 4 general(es), 1 de sectores']) && !(R.esp || []).some(x => x[0] === '?'),
       'los planos MD ya no estan en "?" (Sin especialidad): MD = Equipamiento, por el penultimo codigo: ' + JSON.stringify(esp));
    ok((R.esp || []).some(x => x[0] === 'MD' && /deducido/.test(x[3])), '   el nombre "Equipamiento" sale de lo que dicen sus planos ("Plano General de Equipamiento...")');
    const lMD = (R.listaMD || []).map(x => x.split(' | ')[0]);
    ok(JSON.stringify(lMD) === JSON.stringify(['# Generales (4)', '100017-CNSG001-131-01-DR-MD-000001', '100017-CNSG001-131-01-DR-MD-000101', '100017-CNSG001-131-01-DR-MD-000105', '100017-CNSG001-131-01-DR-MD-000106', '# Sectores (1)', '100017-CNSG001-131-01-DR-MD-000120 [Sector B]']),
       '   Equipamiento del primer nivel: ' + JSON.stringify(lMD));
    ok(R.ninguno && R.ninguno.on === 0 && R.ninguno.pide && JSON.stringify(R.ninguno.est.filtros) === JSON.stringify(A0.filtros), '   otro clic en el mismo nivel lo quita (sin tocar el modelo)');
    ok(R.tSegundo != null && JSON.stringify((R.segundo || {}).chipOn) === '["n2"]' && JSON.stringify((R.segundo || {}).esp) === JSON.stringify(['AR:1 plano(s): 1 general(es), 0 de sectores', 'MD:1 plano(s): 1 general(es), 0 de sectores']),
       '   si el nivel se elige en Visor con filtros (como siempre), el panel le sigue: ' + JSON.stringify((R.segundo || {}).esp));
    console.log('   b) Modo inmersivo');
    const En = R.entra || {};
    ok(R.progAntes === true && R.tJuego != null && En.prog === false && En.dibujo === 'completo' && En.clave === '1' && /Gráficos: Bueno/.test(En.modo || ''),
       'al entrar: "Dibujo completo" — el visor deja de dibujar por partes mientras dura el modo (estaba encendido, como viene de fabrica)');
    const Q = R.quieto || {};
    ok(Q.antes && Q.despues && Q.despues.setView === Q.antes.setView && Q.despues.cuadros === Q.antes.cuadros && Q.despues.ultimo && Q.despues.ultimo.completo,
       'parado: la camara NO se toca (setView ' + (Q.antes || {}).setView + ' -> ' + (Q.despues || {}).setView + ') y el ultimo cuadro esta completo (' + ((Q.despues || {}).ultimo || {}).n + '/' + ((Q.despues || {}).ultimo || {}).total + ')');
    ok(R.tVigila != null, '   si algo mas del visor vuelve a encender el dibujo por partes (las "Opciones graficas" al arrancar, el modo ligero), el modo lo nota y vuelve al completo (' + R.tVigila + ' s)');
    const cam = R.caminando || [], c0 = cam[0] || {}, c1 = cam[cam.length - 1] || {};
    // (v1.383: con el equipo cargado (baterias en paralelo) salen menos muestras; lo que cuenta: 3 cuadros o mas al caminar, todos completos)
    ok(cam.length >= 4 && c1.setView - c0.setView >= 3 && c1.cuadros - c0.cuadros >= 3 && c1.parciales === c0.parciales && cam.every(x => x.ultimo && x.ultimo.completo),
       'CAMINANDO con el dibujo completo: ' + (c1.cuadros - c0.cuadros) + ' cuadros, TODOS completos (muros, mobiliario, vidrios): ' + ((c1.ultimo || {}).n) + '/' + ((c1.ultimo || {}).total) + ' elementos en cada uno' +
       ' [' + cam.length + ' muestras, parciales ' + c0.parciales + '->' + c1.parciales + ', incompletas ' + cam.filter(x => !(x.ultimo && x.ultimo.completo)).length + ']');
    const H = R.hall || {};
    const hv = R.hallVisibles || [];
    ok(R.tMostrador != null && H.ultimo && H.ultimo.completo && H.ultimo.faltan.length === 0 && ['Silla de oficina', 'Monitor de recepción', 'Reloj de pared', 'Panel informativo', 'Ventana fija', 'Mostrador de recepción'].every(x => hv.includes(x)),
       '   frente al mostrador, mirando el hall: todo dibujado (silla, monitor, reloj, pizarra, ventana y el mostrador)');
    const Rp = R.rapido || {};
    ok(/Dibujo: completo \(Graficos: Bueno\)/.test(R.menuDibujo || '') && Rp.prog === true && Rp.dibujo === 'rapido' && Rp.guardado === 'rapido' && /Graficos: Bajo/.test(Rp.boton || ''), 'la pausa: "Graficos: Bajo" (el "rapido" de la v1.382) vuelve al dibujo por partes (se recuerda en este equipo)');
    const rc = R.rapidoCaminando || [], r0 = rc[0] || {}, r1 = rc[rc.length - 1] || {};
    const faltaron = [...new Set(rc.flatMap(x => (x.ultimo && !x.ultimo.completo) ? x.ultimo.faltan : []))];
    // (v1.384: con el equipo cargado salen menos muestras; lo que cuenta: cuadros parciales al caminar y que falte lo pequeno)
    ok(rc.length >= 3 && r1.parciales - r0.parciales >= 2 && faltaron.some(x => /Silla|Monitor|Ventana|Reloj|Panel/.test(x)),
       '   en "rapido", al caminar el visor dibuja por partes y falta lo pequeno (como en tu captura): ' + JSON.stringify(faltaron.filter(x => /Silla|Monitor|Ventana|Reloj|Panel/.test(x))) +
       ' [' + rc.length + ' muestras, ' + (r1.parciales - r0.parciales) + ' cuadros parciales]');
    const RQ = R.rapidoQuieto || {};
    ok(R.tCompleta != null && RQ.despues && RQ.despues.ultimo && RQ.despues.ultimo.completo && RQ.despues.setView === RQ.antes.setView,
       '   y al detenerse se COMPLETA (' + R.tCompleta + ' s): la camara ya no se toca estando quieto (antes se tocaba en cada cuadro y el dibujo nunca terminaba)');
    ok(R.deNuevo && R.deNuevo.prog === false && R.deNuevo.dibujo === 'completo', '   y vuelve al "Dibujo completo"');
    const Sa = R.salida || {};
    ok(Sa.activo === false && Sa.prog === true && Sa.clave === null, 'al SALIR el visor queda como estaba (dibujo por partes encendido) y no queda pendiente nada');
    const Vu = R.vuelta || {};
    ok(R.tVuelta != null && Vu.prog === true && Vu.clave === null && (Vu.progresivo || []).slice(-1)[0] === true, 'si la pagina se cerro con el modo abierto, al volver el visor recupera su dibujo por partes');
    ok(!(R.err || []).length, 'sin errores de JavaScript en el visor' + ((R.err || []).length ? ': ' + R.err.join(' | ').slice(0, 300) : ''));
  } else if (listo && tres) ok(false, 'el visor corre en el navegador');
  pr.kill(); aps.close(); try { fs.unlinkSync(envoltorio); } catch (e) {}
  fs.rmSync(datos, { recursive: true, force: true });
  if (fallos) { console.log('\n== ' + fallos + ' FALLOS =='); process.exit(1); }
  console.log('\n== v1.382 EN ORDEN ==');
})();
