/*
 * BATERIA v1.393 — "DAR ACCESO A ALGUIEN": COMO MIEMBRO O COMO INVITADO
 *
 * Lo que pidio Erick: al dar acceso a un usuario, elegir si se agrega como "Invitado" o como "Miembro".
 * Invitado es la licencia de VISITANTE de siempre (la misma de "Solo visitante"): entra por la tarjeta "Visitante" del
 * acceso y ve solo lo permitido a los visitantes. Miembro, como hasta ahora.
 *   1. El codigo.  2. Unidad: el lote con su quinto campo (miembro / invitado).
 *   3. El servidor REAL y el panel de administracion en el navegador: uno a uno y en lote, y despues cada uno ENTRA con
 *      su licencia (el invitado solo por la tarjeta Visitante y como visitante; el miembro, por la de Miembro).
 */
const fs = require('fs'), cp = require('child_process'), os = require('os'), path = require('path'), http = require('http');
const { VISOR_FALSO, threeMin } = require('./pruebas-datos/autodesk-de-mentira');
let fallos = 0;
const ok = (c, m) => { if (c) console.log('  OK  ' + m); else { console.log('FALLO ' + m); fallos++; } };
const leer = (f) => fs.readFileSync(f, 'utf8');
const fn = (src, n) => {
  let i = src.indexOf('\nfunction ' + n + '(');
  if (i < 0) throw new Error('no esta ' + n);
  let j = src.indexOf('{', i), prof = 0;
  for (; j < src.length; j++) { if (src[j] === '{') prof++; else if (src[j] === '}' && --prof === 0) break; }
  return src.slice(i + 1, j + 1) + '\n';
};

(async () => {
  console.log('--- 1. El codigo ---');
  const srv = leer('server.js'), app = leer('public/js/app.js'), css = leer('public/main.css'), html = leer('public/index.html');
  ok(srv.includes("const tipo = /^(visitante|invitado|invitada)$/i.test(String(b.tipo || '').trim()) ? 'visitante' : 'miembro';") && srv.includes("    tipo,                                   // v1.393: 'miembro' o 'visitante' (invitado)") &&
     srv.includes('Eres INVITADO: entra desde la pantalla de acceso del visor, en el recuadro "Visitante",') && srv.includes('res.json({ ok: true, correo, nombre, clave, generada, hasta, enviado, tipo,'),
     'server.js: "Dar acceso" guarda el tipo (miembro o invitado = la licencia de visitante de siempre) y el correo al invitado le dice que entre por "Visitante"');
  ok(app.includes("'<select id=\"invTipo\"' + invTipoOpciones() +") && app.includes("<select id=\"invLoteTipo\"' + invTipoOpciones() + '<button id=\"btnInvitarLote\"") && app.includes("tipo: ($('invTipo') || {}).value || 'miembro' })") && app.includes("tipo: f.tipo || ($('invLoteTipo') || {}).value || 'miembro' })") &&
     app.includes("const r = await api('/api/acceso/invitar', {\n            method: 'POST'") && css.includes('.invitar .ifila select.invtipo { flex: none;'),
     'app.js: "Como: Miembro / Invitado (visitante)" en "Dar acceso a alguien" y en "Dar acceso en lote", por el MISMO endpoint de siempre');
  ok(/js\/app\.js\?v=547/.test(html) && /main\.css\?v=547/.test(html) && !/\?v=461/.test(html), 'token de cache 463');

  console.log('--- 2. Unidad: el lote ---');
  const parsea = new Function(fn(app, 'parseaLoteAcceso') + '; return parseaLoteAcceso;')();
  const L = parsea('a1@x.com;Clave12345;Uno\na2@x.com;Clave12345;Dos;;miembro\na3@x.com;;Tres;2026-12-31;Invitado\na4@x.com\tClave12345\tCuatro\t\tvisitante\na5@x.com;Clave12345;Cinco;;otra-cosa');
  ok(L.length === 5 && L[0].tipo === '' && L[1].tipo === 'miembro' && L[2].tipo === 'visitante' && L[2].hasta === '2026-12-31' && L[2].clave === '' && L[3].tipo === 'visitante' && L[4].tipo === '' &&
     L[0].nombre === 'Uno' && L[1].hasta === '',
     'el lote: un quinto campo opcional (miembro / invitado / visitante, con mayusculas o tabuladores) cambia el de esa linea; sin el (o con otra cosa), vale el elegido para el lote');

  console.log('--- 3. El servidor REAL y el panel ---');
  const datos = fs.mkdtempSync(path.join(os.tmpdir(), 'v394-')), puerto = 41800 + Math.floor(Math.random() * 90);
  const aps = http.createServer((req, res2) => { req.resume(); req.on('end', () => {
    const u = decodeURIComponent(req.url.split('?')[0]), j = (x, c) => { res2.writeHead(c || 200, { 'Content-Type': 'application/json' }); res2.end(JSON.stringify(x)); };
    if (u === '/project/v1/hubs') return j({ data: [{ type: 'hubs', id: 'b.h1', attributes: { name: 'ANIN' } }], links: {} });
    j({ errors: [{ detail: 'no existe en el APS de mentira' }] }, 404);
  }); });
  await new Promise(r0 => aps.listen(0, '127.0.0.1', r0));
  const env = Object.assign({}, process.env, { PORT: String(puerto), DATOS_DIR: datos, HORA_CIERRE: '24', HORA_APERTURA: '0', ADMIN_USER: 'admin', ADMIN_PASS: 'clave-de-prueba', APS_API_BASE: 'http://127.0.0.1:' + aps.address().port, PRUEBA_SESION: '1' });
  for (const k of ['GH_TOKEN', 'GH_REPO', 'GH_API', 'DATOS_CLAVE', 'GMAIL_USER', 'GMAIL_APP_PASSWORD']) delete env[k];
  const envoltorio = path.join(process.cwd(), '_srv-prueba-v394.js');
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
    fs.writeFileSync(path.join(datos, 'conf.json'), JSON.stringify({ B: 'http://127.0.0.1:' + puerto, LIB: libRuta, CAP: process.env.V394_CAPTURAS || '' }));
    fs.writeFileSync(path.join(datos, 'v.py'), String.raw`from playwright.sync_api import sync_playwright
import json,sys,time
C=json.load(open(sys.argv[1])); B=C["B"]; LIB=open(C["LIB"]).read(); CAP=C.get("CAP") or ""
R={"err":[]}
def espera(pg, js, ms):
  t0=time.time()
  while time.time()-t0 < ms/1000.0:
    try:
      if pg.evaluate(js): return round(time.time()-t0, 2)
    except Exception: pass
    pg.wait_for_timeout(150)
  return None
def foto(pg, nombre):
  if CAP:
    try: pg.locator('#solicitudes').screenshot(path=CAP+"/"+nombre)
    except Exception as x: R["err"].append("foto: "+str(x)[:120])
T="(s) => (document.querySelector(s) || {}).innerText || ''"
def entra(datos):
  c=b.new_context(); r=c.request.post(B+"/api/acceso/entrar", data=datos); st=r.status; e=(r.json() if st != 200 else {}).get("error", ""); s=c.request.get(B+"/api/acceso/soy").json(); c.close()
  return [st, e, s.get("pase"), s.get("visitante")]
with sync_playwright() as p:
  b=p.chromium.launch(); ctx=b.new_context(viewport={"width":1500,"height":900})
  ctx.route("**/lmv/**", lambda rt: rt.fulfill(status=200, content_type=("text/css" if rt.request.url.endswith(".css") else "application/javascript"), body=("" if rt.request.url.endswith(".css") else LIB)))
  ctx.route("https://cdnjs.cloudflare.com/**", lambda rt: rt.fulfill(status=200, content_type="application/javascript", body="/* sin red */"))
  ctx.request.post(B+"/api/acceso/admin", data={"usuario":"admin","clave":"clave-de-prueba"})
  ctx.request.post(B+"/api/__prueba/sesion-autodesk", data={"token":"tk-prueba","nombre":"Erick","portal":True})
  pg=ctx.new_page()
  pg.on("pageerror", lambda x: R["err"].append(str(x)[:300]))
  try:
    pg.goto(B+"/?entrar=0&interfaz=nueva")
    espera(pg, "() => { const b = document.getElementById('btnSolic'); return b && !b.classList.contains('hidden'); }", 30000)
    pg.click("#btnSolic")
    R["tPanel"]=espera(pg, "() => !!document.getElementById('invTipo')", 15000)
    R["opciones"]=pg.evaluate("() => [...document.querySelectorAll('#invTipo option')].map(o => o.value + '=' + o.text)")
    R["defecto"]=pg.evaluate("() => document.getElementById('invTipo').value")
    R["opcionesLote"]=pg.evaluate("() => [...document.querySelectorAll('#invLoteTipo option')].map(o => o.value)")
    R["ayuda"]=pg.evaluate(T, "#solicitudes .invitar .hint")
    foto(pg, "v1.393-dar-acceso.png")
    # ---- uno a uno: un INVITADO ----
    pg.fill("#invCorreo", "ana.invitada@externo.com"); pg.fill("#invNombre", "Ana Invitada"); pg.fill("#invClave", "Clave12345")
    pg.select_option("#invTipo", "visitante")
    pg.click("#btnInvitar")
    R["tInv"]=espera(pg, "() => /Acceso concedido/.test((document.getElementById('invMsg') || {}).innerText || '')", 15000)
    R["msgInv"]=pg.evaluate(T, "#invMsg")
    foto(pg, "v1.393-invitado.png")
    R["tipoQueda"]=pg.evaluate("() => document.getElementById('invTipo').value")
    # ---- uno a uno: un MIEMBRO ----
    pg.select_option("#invTipo", "miembro")
    pg.fill("#invCorreo", "bruno.miembro@externo.com"); pg.fill("#invNombre", "Bruno Miembro"); pg.fill("#invClave", "Clave12345")
    pg.click("#btnInvitar")
    R["tMie"]=espera(pg, "() => /bruno\\.miembro@externo\\.com/.test((document.getElementById('invMsg') || {}).innerText || '')", 15000)
    R["msgMie"]=pg.evaluate(T, "#invMsg")
    # ---- en lote: como invitados, salvo la linea que dice miembro ----
    pg.click("#solicitudes details.invlote summary")
    pg.fill("#invLote", "c1@x.com;Clave12345;Uno\nc2@x.com;Clave12345;Dos;;miembro\nc3@x.com;;Tres;2026-12-31;invitado")
    pg.select_option("#invLoteTipo", "visitante")
    pg.click("#btnInvitarLote")
    R["tLote"]=espera(pg, "() => /3 de 3 con acceso/.test((document.getElementById('invLoteMsg') || {}).innerText || '')", 20000)
    R["lote"]=pg.evaluate("() => [...document.querySelectorAll('#invLoteRes tbody tr')].map(tr => [...tr.children].map(td => td.innerText.trim()))")
    R["cabLote"]=pg.evaluate("() => [...document.querySelectorAll('#invLoteRes thead th')].map(th => th.innerText.trim())")
    foto(pg, "v1.393-lote.png")
    # ---- la lista de licencias (al volver a abrir el panel) ----
    pg.click("#btnSolic"); pg.wait_for_timeout(200); pg.click("#btnSolic")
    R["tLista"]=espera(pg, "() => [...document.querySelectorAll('#solicitudes .srow')].some(r => /ana\\.invitada@externo\\.com/.test(r.innerText))", 15000)
    R["filas"]=pg.evaluate("() => [...document.querySelectorAll('#solicitudes .srow')].map(r => r.innerText.replace(/\\s+/g, ' ').trim())")
    # ---- y ENTRAN ----
    R["invPorMiembro"]=entra({"codigo":"ana.invitada@externo.com","clave":"Clave12345"})
    R["invPorVisitante"]=entra({"codigo":"ana.invitada@externo.com","clave":"Clave12345","tipo":"visitante"})
    R["miePorMiembro"]=entra({"codigo":"bruno.miembro@externo.com","clave":"Clave12345"})
    R["c1"]=entra({"codigo":"c1@x.com","clave":"Clave12345","tipo":"visitante"})
    R["c2"]=entra({"codigo":"c2@x.com","clave":"Clave12345"})
    # ---- volver a dar acceso a la invitada, ahora como miembro ----
    R["reinv"]=ctx.request.post(B+"/api/acceso/invitar", data={"correo":"ana.invitada@externo.com","nombre":"Ana Invitada","clave":"Clave67890","tipo":"miembro"}).json()
    R["anaDespues"]=entra({"codigo":"ana.invitada@externo.com","clave":"Clave67890"})
    # ---- solo el administrador ----
    cn=b.new_context(); R["ajeno"]=cn.request.post(B+"/api/acceso/invitar", data={"correo":"z@x.com","tipo":"visitante"}).status; cn.close()
  except Exception as x:
    R["excepcion"]=str(x)[:800]
  b.close()
print(json.dumps(R, default=str))
`);
    const corre = (args, ms) => new Promise((res4) => { const h = cp.spawn('python3', args); let o = '', e2 = ''; h.stdout.on('data', t => { o += t; }); h.stderr.on('data', t => { e2 += t; }); const t = setTimeout(() => { h.kill(); }, ms); h.on('close', () => { clearTimeout(t); res4({ o, e: e2 }); }); });
    const sal = await corre([path.join(datos, 'v.py'), path.join(datos, 'conf.json')], 600000);
    try { R = JSON.parse(sal.o.trim().split('\n').pop()); } catch (e) { console.log(sal.o.slice(-1500) + sal.e.slice(-3000)); }
  }
  if (R) {
    if (process.env.V394_DEBUG) fs.writeFileSync(process.env.V394_DEBUG, JSON.stringify(R, null, 1));
    if (R.excepcion) ok(false, 'la prueba en el navegador se corto: ' + R.excepcion.slice(0, 400));
    ok(R.tPanel != null && JSON.stringify(R.opciones) === JSON.stringify(['miembro=Como: Miembro', 'visitante=Como: Invitado (visitante)']) && R.defecto === 'miembro' &&
       JSON.stringify(R.opcionesLote) === JSON.stringify(['miembro', 'visitante']) && /Elige si entra como Miembro .* o como Invitado/.test(R.ayuda),
       '"Dar acceso a alguien" ofrece "Como: Miembro" (por defecto) o "Como: Invitado (visitante)", y lo explica; "Dar acceso en lote", igual');
    ok(R.tInv != null && /Acceso concedido a ana\.invitada@externo\.com como Invitado \(visitante\)\./.test(R.msgInv) && /Entra por la tarjeta «Visitante» del acceso/.test(R.msgInv) && /Contrasena: Clave12345/.test(R.msgInv) && R.tipoQueda === 'visitante',
       'un INVITADO: "Acceso concedido ... como Invitado (visitante). Entra por la tarjeta «Visitante»" (la eleccion se queda para el siguiente)');
    ok(R.tMie != null && /como Miembro\./.test(R.msgMie) && /Entra por la tarjeta «Miembro» del acceso/.test(R.msgMie), 'un MIEMBRO: "como Miembro. Entra por la tarjeta «Miembro»"');
    const lote = R.lote || [];
    ok(R.tLote != null && JSON.stringify(R.cabLote) === JSON.stringify(['Correo (codigo)', 'Estado', 'Contrasena', 'Como', 'Hasta', 'Nota']) && lote.length === 3 &&
       lote[0][0] === 'c1@x.com' && lote[0][3] === 'Invitado (visitante)' && lote[1][3] === 'Miembro' && lote[2][3] === 'Invitado (visitante)' && lote[2][4] === '2026-12-31' && /\S{6,}/.test(lote[2][2]),
       'en LOTE "Como: Invitado": invitados, salvo la linea que dice "miembro"; la tabla dice como entro cada uno');
    const fila = (c) => (R.filas || []).find(f => f.includes(c)) || '';
    ok(/visitante · invitada/.test(fila('ana.invitada@externo.com')) && /Hacer miembro/.test(fila('ana.invitada@externo.com')) && !/· visitante/.test(fila('bruno.miembro@externo.com')) && /Solo visitante/.test(fila('bruno.miembro@externo.com')) &&
       /visitante/.test(fila('c1@x.com')) && !/visitante ·/.test(fila('c2@x.com')),
       'en "Licencias A.Forma" el invitado sale como "visitante" (con "Hacer miembro", como siempre) y el miembro no');
    const I1 = R.invPorMiembro || [], I2 = R.invPorVisitante || [], M1 = R.miePorMiembro || [], C1 = R.c1 || [], C2 = R.c2 || [];
    ok(I1[0] === 403 && I1[1] === 'solo-visitante' && !I1[2] && I2[0] === 200 && I2[2] === true && I2[3] === true && M1[0] === 200 && M1[2] === true && M1[3] === false &&
       C1[0] === 200 && C1[3] === true && C2[0] === 200 && C2[3] === false,
       'y ENTRAN: el invitado no pasa por la tarjeta Miembro ("solo-visitante") y por la de Visitante entra COMO visitante; el miembro entra como miembro (y los del lote, igual)');
    const A = R.anaDespues || [];
    ok(R.reinv && R.reinv.tipo === 'miembro' && A[0] === 200 && A[3] === false, 'volver a dar acceso a la invitada como Miembro la hace miembro');
    ok(R.ajeno === 403, 'solo el administrador da acceso');
    const lic = (() => { try { return JSON.parse(leer(path.join(datos, 'data-acceso.json'))).licencias || []; } catch (e) { return []; } })(), dl = (c) => lic.find(l => l.licencia === c) || {};
    ok(dl('bruno.miembro@externo.com').tipo === 'miembro' && dl('c1@x.com').tipo === 'visitante' && dl('c3@x.com').tipo === 'visitante' && dl('c3@x.com').hasta === '2026-12-31' && dl('c1@x.com').invitada === true && !JSON.stringify(lic).includes('Clave12345'),
       'queda guardado en data-acceso.json (tipo, fecha), y la contrasena solo con hash y sal');
    const errs = (R.err || []).filter(e => !/favicon|net::ERR|Failed to load resource/.test(e));
    ok(errs.length === 0, 'sin errores de JavaScript' + (errs.length ? ': ' + JSON.stringify(errs).slice(0, 400) : ''));
  } else if (listo && tres) ok(false, 'la prueba en el navegador no devolvio resultados');
  pr.kill(); aps.close();
  try { fs.unlinkSync(envoltorio); } catch (e) {}
  try { fs.rmSync(datos, { recursive: true, force: true }); } catch (e) {}
  if (fallos) { console.log('\n== ' + fallos + ' FALLOS =='); process.exit(1); }
  console.log('\n== v1.393 EN ORDEN ==');
})();
