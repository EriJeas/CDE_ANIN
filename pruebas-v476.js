/*
 * BATERIA v1.476 — ANALISIS DE INTERFERENCIAS: LA ESPECIALIDAD DE LOS NOMBRES DE 7 CAMPOS Y EL MOTIVO DE «NO ENTRO NINGUN ELEMENTO».
 *
 * Pedido del 18/11/2026: en otro proyecto (nombres Proyecto-Originador-Volumen-Nivel-Tipo-ESPECIALIDAD-…-Numero) la matriz
 * mostraba como especialidad el principio del nombre del archivo, y el aviso «No entró ningún elemento de…» no decia por que.
 */
'use strict';
const fs = require('fs'), cp = require('child_process'), os = require('os'), path = require('path'), http = require('http'), vm = require('vm');
const { VISOR_FALSO, threeMin, b64 } = require('./pruebas-datos/autodesk-de-mentira');
let fallos = 0;
const ok = (c, m) => { if (c) console.log('  OK  ' + m); else { console.log('FALLO ' + m); fallos++; } };
const leer = (f) => fs.readFileSync(f, 'utf8');
const SALIDA = process.env.V476_CAPTURAS || '';
const fin = () => { console.log(fallos ? '\n' + fallos + ' FALLO(S)' : '\nTODO OK'); process.exit(fallos ? 1 : 0); };

console.log('--- 0. El codigo ---');
const ax = leer('public/js/analisis-interferencias.js'), ii = leer('public/js/integral.js'), srv = leer('server.js'), html = leer('public/index.html');
ok(/const c = s\.split\('-'\);\n  if \(c\.length >= 7 /.test(ax) && ax.indexOf("if (AX_ESP_CONOCIDAS.has(t)) return t;") < ax.indexOf("const c = s.split('-');") && /-ZZ-MD-\(\[A-Za-z\]\{2,4\}\)/.test(ax),
   'la regla nueva va DESPUES de las de siempre: un nombre que ya se reconocia se sigue leyendo igual');
ok(/anotaFuera\(inf0\.mod, por, inf0\.cat\)/.test(ax) && /axSinElementosHtml\(R\.sinElementos\)/.test(ax) && /js\/analisis-interferencias\.js\?v=545/.test(html) && /js\/integral\.js\?v=545/.test(html) && !/sinElementos/.test(srv),
   'el calculo anota por que queda fuera cada elemento, modelo por modelo, y la cabecera del resultado lo dice; el servidor no cambia; token 542');

console.log('--- 1. Las funciones puras ---');
{
  const C = {}; vm.createContext(C);
  vm.runInContext(ax + '\nthis.F = { axEspecialidad, axSinElementosMotivo, axSinElementosHtml, axCompacta, axDescompacta };', C);
  const e = C.F.axEspecialidad, N = (esp, num) => '900030-ORG01-000-ZZZ-MBM-' + esp + '-E2-' + (num || '000001') + '.nwc';
  ok(e(N('CIV')) === 'CIV' && e(N('EME')) === 'EME' && e(N('PDR')) === 'PDR' && e(N('PDR', '000002')) === 'PDR' && e(N('ARQ')) === 'ARQ' && e(N('EST')) === 'EST' && e(N('SEG')) === 'SEG' && e(N('TEL')) === 'TEL',
     'nombres de 7 campos o mas: la especialidad es el sexto campo aunque el codigo no este en la lista (CIV, EME, PDR); dos modelos de la misma especialidad (…-000001 y …-000002) son la misma');
  ok(e('H-ZZ-MD-IS-900011.nwc') === 'IS' && e('MD-ARQ-900010.nwc') === 'ARQ' && e('PRY-ZZ-M3-IE-000003.nwc') === 'IE' && e('900417-XX-100-P01-ABC-EST-E5-000005.rvt') === 'EST' && e('900020-ORG001-121-ZZ-MD-AR-900010.nwc') === 'AR' &&
     e('Mi modelo raro.nwc') === 'Mi modelo raro' && e(N('ZZZ').replace('.nwc', '.nwd')) === '900030-ORG01-0' && e('A-B-C-D-E-12345-G.nwc') === 'A-B-C-D-E-1234',
     'lo de siempre no cambia (…-ZZ-MD-XX-…, MD-XXX, codigo suelto conocido); un sexto campo que no es un codigo (ZZZ, numeros) no se toma por especialidad');
  const C2 = {}; vm.createContext(C2);
  const a = ii.indexOf('function iiEspecialidad'), b = ii.indexOf('/** Cuenta por criticidad');
  vm.runInContext(ii.slice(a, b) + '\nthis.e = iiEspecialidad; this.c = iiCriticidad;', C2);
  ok(C2.e(N('PDR', '000002')) === 'PDR' && C2.e('900020-ORG001-121-ZZ-MD-AR-900010.nwc') === 'AR' && C2.e('AR') === 'AR' && C2.e('modelo suelto.nwc') === 'MODELO SUELTO.NWC' &&
     C2.c(0.03, N('PDR'), N('PDR', '000002')) === 'leve' && C2.c(0.03, N('EST'), N('ARQ')) === 'grave' && C2.c(0.06, N('CIV'), N('PDR')) === 'grave' && C2.c(0.03, 'AR', 'ST') === 'grave',
     'la criticidad de integral.js lee igual esos nombres: dos modelos de la misma especialidad no cuentan como especialidades distintas, y EST es estructura');
  const m = C.F.axSinElementosMotivo, h = C.F.axSinElementosHtml;
  const x1 = { mod: N('EME'), esp: 'EME', n: 288, fuera: 250, por: { categoria: 240, familia: 6, regla: 4 }, cats: [['Mobiliario', 230], ['(sin categoría)', 10]] };
  const x2 = { mod: N('SEG'), esp: 'SEG', n: 1230, fuera: 0, por: {}, cats: [] }, x3 = { mod: 'm', esp: 'X', n: 0, fuera: 0, por: {}, cats: [] };
  ok(/^sus 250 elementos con geometría quedaron fuera: 240 por categoría desmarcada \(Mobiliario 230 · \(sin categoría\) 10\); 6 por familia desmarcada; 4 por una regla de texto$/.test(m(x1)) &&
     /ninguna de sus piezas con geometría se encontró en el índice \(de 1,230 elementos indexados\)/.test(m(x2)) && m(x3) === 'no tiene elementos en el índice' && m({ mod: 'viejo', esp: 'A' }) === '',
     'el motivo, con cifras: cuantos por categoria (y cuales), por familia, por regla; o que sus piezas no estan en el indice; un resultado guardado antes no trae motivo');
  const t1 = h([x1, x2]), t0 = h([{ mod: 'viejo.nwc', esp: 'A' }]);
  ok(h([]) === '' && h(null) === '' && /No entró ningún elemento de: .*EME.* \(EME\) — sus 250/.test(t1) && /Si deben entrar, márcalas en «Qué entra» y vuelve a analizar\./.test(t1) && !/<script/.test(h([{ mod: '<script>', esp: 'x', fuera: 0, n: 0 }])) &&
     /viejo\.nwc \(A\)\. Revisa «Qué entra»/.test(t0),
     'el aviso de la cabecera: un renglon por modelo con su motivo y que hacer; con un resultado guardado antes, el aviso de siempre');
  const res = { fecha: '2026-11-18T00:00:00Z', tolCm: 0.5, seg: 1, zonas: 1, nElem: 0, nPiezas: 0, els: [], filas: [], sin: [], sinElementos: [x1] };
  const ida = C.F.axDescompacta(JSON.parse(JSON.stringify(C.F.axCompacta(res))));
  ok(ida.sinElementos.length === 1 && ida.sinElementos[0].fuera === 250 && ida.sinElementos[0].cats[0][0] === 'Mobiliario' && m(ida.sinElementos[0]) === m(x1), 'el motivo se guarda con el resultado y se lee igual al volver a abrirlo');
}

(async () => {
  console.log('--- 2. De punta a punta: el visor real ---');
  const tres = threeMin();
  const datos = fs.mkdtempSync(path.join(os.tmpdir(), 'v476-')), puerto = 47520 + Math.floor(Math.random() * 150);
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
    PRUEBA_SESION: '1', SESSION_SECRET: 'secreto-de-sesion-de-prueba-v476' });
  for (const k of ['GH_TOKEN', 'GH_REPO', 'VISOR_ACCESO', 'GROQ_API_KEY', 'ANTHROPIC_API_KEY', 'GEMINI_API_KEY', 'IA_PROVEEDOR', 'DATOS_CLAVE']) delete envBase[k];
  const envoltorio = path.join(process.cwd(), '_srv-prueba-v476.js');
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
import json,sys,time,atexit
C=json.load(open(sys.argv[1])); B=C["B"]; LIB=open(C["LIB"]).read(); CAP=C.get("CAP") or ""; DIR=C["DIR"]
R={"err":[]}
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
  ctx.add_init_script("window.__visorFalsoOpciones = { edificio: true, choques: true, especialidades: true, mallasCaja: true, codigos900: true };")
  ctx.add_init_script("try { localStorage.setItem('visor-inmersivo-pregunta-planos', 'no'); if (!localStorage.getItem('visor.modulos.disponibles')) localStorage.setItem('visor.modulos.disponibles', JSON.stringify(['filtros','sectores','clash','planos','gis','cronograma','aconex','modelos','integral'])); if (!localStorage.getItem('vbim.interfaz.componentes')) localStorage.setItem('vbim.interfaz.componentes', JSON.stringify(['filtros','integral'])); } catch (e) {}")
  ctx.route("**/lmv/**", lambda rt: rt.fulfill(status=200, content_type=("text/css" if rt.request.url.endswith(".css") else "application/javascript"), body=("" if rt.request.url.endswith(".css") else LIB)))
  ctx.route("https://cdnjs.cloudflare.com/**", lambda rt: rt.fulfill(status=200, content_type="application/javascript", body="/* sin red */"))
  ctx.request.post(B+"/api/acceso/admin", data={"usuario":"admin","clave":"clave-de-prueba"})
  ctx.request.post(B+"/api/__prueba/sesion-autodesk", data={"token":"tk-erick","nombre":"Erick","portal":True})
  try:
    pg=ctx.new_page()
    pg.on("pageerror", lambda x: R["err"].append(str(x)[:300]))
    pg.on("dialog", lambda d: d.accept())
    pg.goto(B+"/acceso"); pg.evaluate("s => localStorage.setItem('visor_session', s)", C["SES"])
    pg.goto(B+"/?entrar=1&interfaz=nueva")
    R["tIndice"]=espera(pg, LISTO, 90000)
    pg.wait_for_timeout(1500)
    pg.click('#modulos .mod[data-m="integral"]')
    espera(pg, "() => !!document.getElementById('axCats') && !document.getElementById('axVentana').classList.contains('hidden')", 20000)
    R["nombres"]=pg.evaluate("() => ['900030-ORG01-000-ZZZ-MBM-EME-E2-000001.nwc', '900030-ORG01-000-ZZZ-MBM-PDR-E2-000002.nwc', 'H-ZZ-MD-IS-900011.nwc'].map(n => [axEspecialidad(n), iiEspecialidad(n)])")
    R["t1"]=analiza(pg)
    R["a1"]=pg.evaluate("() => ({ sin: AX.res.sinElementos, cab: document.querySelector('#axCuerpo .axNota').textContent, esps: AX.res.esps })")
    # las categorias del modelo de sanitarias, desmarcadas: de ese modelo no entra nada, y el aviso dice por que
    R["is"]=pg.evaluate("""() => { const I = axIndice(), M = props.byParam.get(CANON_PREFIX + 'Modelo'); const mo = [...M.keys()].find(k => /MD-IS-/.test(k)); const cats = new Map();
      for (const k of M.get(mo)) { const c = I.cat.get(k); if (c) cats.set(c, (cats.get(c) || 0) + 1); }
      window.__antes = AX.perfil.catFuera.slice(); for (const c of cats.keys()) if (AX.perfil.catFuera.indexOf(c) < 0) AX.perfil.catFuera.push(c);
      return { mo, cats: [...cats.entries()], n: (M.get(mo).size != null ? M.get(mo).size : M.get(mo).length) }; }""")
    R["t2"]=analiza(pg)
    R["a2"]=pg.evaluate("() => ({ sin: AX.res.sinElementos, cab: document.querySelector('#axCuerpo .axNota').textContent, esps: AX.res.esps, fuera: AX.res.fuera })")
    foto(pg, "v1.476-aviso-con-motivo.png", "#axVentana")
    # vuelven a entrar: el aviso desaparece
    pg.evaluate("() => { AX.perfil.catFuera = window.__antes; }")
    R["t3"]=analiza(pg)
    R["a3"]=pg.evaluate("() => ({ sin: AX.res.sinElementos, cab: document.querySelector('#axCuerpo .axNota').textContent, esps: AX.res.esps })")
  except Exception as x:
    import traceback; R["err"].append("py: "+traceback.format_exc()[-900:])
  b.close()
`);
  const corre = (args, ms) => new Promise((res) => { const h = cp.spawn('python3', args); let o = '', e2 = ''; h.stdout.on('data', t => { o += t; }); h.stderr.on('data', t => { e2 += t; }); const t = setTimeout(() => { h.kill(); }, ms); h.on('close', () => { clearTimeout(t); res({ o, e: e2 }); }); });
  const sal = await corre([path.join(datos, 'v.py'), path.join(datos, 'conf.json')], 900000);
  let R = null; try { R = JSON.parse(sal.o.trim().split('\n').pop()); } catch (e) { console.log(sal.o.slice(-1500) + sal.e.slice(-3000)); }
  if (!R) ok(false, 'el recorrido en el navegador corre');
  else {
    if (process.env.V476_DEPURA) fs.writeFileSync(process.env.V476_DEPURA, JSON.stringify(R, null, 1));
    const a1 = R.a1 || {}, a2 = R.a2 || {}, a3 = R.a3 || {}, is = R.is || {}, nm = R.nombres || [];
    ok(R.tIndice != null && nm.length === 3 && nm[0][0] === 'EME' && nm[0][1] === 'EME' && nm[1][0] === 'PDR' && nm[1][1] === 'PDR' && nm[2][0] === 'IS' && nm[2][1] === 'IS',
       'B1. en el visor, las dos funciones (análisis e integral) leen la especialidad de los nombres de 7 campos y la de los de siempre');
    const soloEst = (a) => (a.sin || []).length === 1 && a.sin[0].esp === 'EST' && a.sin[0].fuera > 0 && a.sin[0].por.categoria === a.sin[0].fuera && a.sin[0].cats.length === 1 && a.sin[0].cats[0][0] === '(sin categoría)';
    ok(R.t1 != null && soloEst(a1) && /\(EST\) — sus \d+ elementos con geometría quedaron fuera: \d+ por categoría desmarcada \(\(sin categoría\) \d+\)/.test(a1.cab || '') && (a1.cab || '').indexOf(is.mo) < 0 && (a1.esps || []).indexOf('IS') >= 0,
       'B2. de entrada solo avisa del modelo cuyos elementos no traen categoría en el índice, y dice que es por eso; el de sanitarias entra (especialidades: ' + (a1.esps || []).join(', ') + ')');
    const x = (a2.sin || []).find(s => s.mod === is.mo) || {};
    ok(R.t2 != null && !!is.mo && (is.cats || []).length > 0 && (a2.sin || []).length === 2 && x.esp === 'IS' && x.fuera > 0 && x.por && x.por.categoria === x.fuera && x.n === is.n &&
       is.cats.every(d => (x.cats || []).some(c => c[0] === d[0] && c[1] >= d[1])) && x.cats.reduce((t, c) => t + c[1], 0) === x.fuera && (a2.esps || []).indexOf('IS') < 0,
       'B3. con sus categorías desmarcadas (' + (is.cats || []).map(c => c[0]).join(', ') + '), del modelo de sanitarias no entra nada: ' + x.fuera + ' elemento(s) fuera, todos por categoría');
    ok((a2.cab || '').indexOf(is.mo + ' (IS) — sus ' + x.fuera + ' elementos con geometría quedaron fuera: ' + x.fuera + ' por categoría desmarcada (') >= 0 &&
       (x.cats || []).every(c => (a2.cab || '').indexOf(c[0] + ' ' + c[1]) >= 0) && /Si deben entrar, márcalas en «Qué entra» y vuelve a analizar\./.test(a2.cab || ''),
       'B4. la cabecera del resultado lo dice con el motivo y las cifras: «' + String(a2.cab || '').replace(/\s+/g, ' ').replace(/^.*?(No entró)/, '$1').slice(0, 230) + '»');
    ok(R.t3 != null && soloEst(a3) && (a3.cab || '').indexOf(is.mo) < 0 && (a3.esps || []).indexOf('IS') >= 0, 'B5. al volver a marcarlas y analizar, el modelo entra y el aviso desaparece');
    ok(!(R.err || []).length, 'sin errores de JavaScript' + ((R.err || []).length ? ': ' + R.err.join(' | ').slice(0, 600) : ''));
  }
  cierra();
  fin();
})();
