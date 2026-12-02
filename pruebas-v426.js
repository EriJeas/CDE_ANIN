/*
 * PRUEBAS v1.426 — Auditor PMA: los "Sólido" sin nivel de un NWC de Revit.
 *
 * Lo que se vio (28/10, modelo 100020-CNSG001-121-ZZ-MD-AR-101010.nwc): en "Nivel: Sin nivel" 354 ambientes llamados
 * "Sólido", con area 0 y NO CUMPLE. En un NWC exportado de Revit el arbol es Archivo > Nivel > Habitaciones > el ambiente >
 * "Sólido" (la pieza de geometria). El indice clasifica por el arbol tambien esa pieza (v1.346, categoria anclada) y la lista
 * de ambientes la tomaba como OTRO ambiente: sin nombre (el del nodo, "Sólido"), sin nivel ni area; el Auditor la emparejaba
 * por nombre con "Almacenamiento Intermedio de Residuos Sólidos".
 *
 * Aqui, con el visor real y el Autodesk de mentira, un modelo armado como ese NWC (con su capa de categorias y la pieza
 * "Sólido" de cada elemento con su pestana Item): la lista de ambientes y el Auditor no traen piezas; si de un ambiente solo
 * llega la pieza, se lee su elemento (el padre).
 *
 *   node pruebas-v426.js
 */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process'), http = require('http');
let fallos = 0;
const ok = (c, m) => { if (c) console.log('  OK  ' + m); else { console.log('FALLO ' + m); fallos++; } };
const leer = (f) => fs.readFileSync(f, 'utf8');
const SALIDA = fs.existsSync('/mnt/user-data/outputs') ? '/mnt/user-data/outputs' : os.tmpdir();
const html = leer('public/index.html'), app = leer('public/js/app.js');

console.log('--- 0. Donde esta cada cosa ---');
ok(/<script src="js\/app\.js\?v=545"><\/script>/.test(html), 'index.html carga app.js con el token 493');
ok(app.includes('function piezaDeAmbiente(') && app.includes('const finales = ambientesSinPiezas(keys);'),
   'app.js: la lista de ambientes (buildRooms) deja fuera las piezas de geometria de un ambiente y, si solo llega la pieza, lee su elemento');

(async () => {
  console.log('--- 1. El visor real con un NWC de Revit (Autodesk de mentira) ---');
  const { VISOR_FALSO, threeMin, b64 } = require('./pruebas-datos/autodesk-de-mentira');
  const tres = threeMin(); if (!tres) { console.log('FALTA three.js r71 para la biblioteca de mentira'); fallos++; return fin(); }
  const aps = http.createServer((req, res) => { res.writeHead(404, { 'Content-Type': 'application/json' }); res.end('{"errors":[{"detail":"no existe en el APS de mentira"}]}'); });
  await new Promise(r0 => aps.listen(0, '127.0.0.1', r0));
  const datos = fs.mkdtempSync(path.join(os.tmpdir(), 'v426-')), puerto = 44100 + Math.floor(Math.random() * 90), B = 'http://127.0.0.1:' + puerto;
  const env = Object.assign({}, process.env, { PORT: String(puerto), DATOS_DIR: datos, HORA_CIERRE: '24', HORA_APERTURA: '0', ADMIN_USER: 'admin', ADMIN_PASS: 'clave-de-prueba', PRUEBA_SESION: '1',
    APS_API_BASE: 'http://127.0.0.1:' + aps.address().port, LMV_VERSION: '7.99' });
  for (const k of ['GH_TOKEN', 'GH_REPO', 'DATOS_CLAVE', 'VISOR_ACCESO', 'GEMINI_API_KEY', 'GROQ_API_KEY', 'ANTHROPIC_API_KEY']) delete env[k];
  const envoltorio = path.join(process.cwd(), '_srv-prueba-v426.js');
  fs.writeFileSync(envoltorio, leer('server.js').replace("const API_BASE = 'https://developer.api.autodesk.com';", "const API_BASE = process.env.APS_API_BASE || 'https://developer.api.autodesk.com';"));
  const proc = cp.spawn(process.execPath, [envoltorio], { env, cwd: process.cwd() }); let log = ''; proc.stdout.on('data', t => { log += t; }); proc.stderr.on('data', t => { log += t; });
  const pide = (r) => new Promise((resv) => { const q = http.request({ host: '127.0.0.1', port: puerto, path: r, method: 'GET', timeout: 5000 }, (x) => { x.resume(); x.on('end', () => resv(x.statusCode)); }); q.on('error', () => resv(0)); q.on('timeout', () => { q.destroy(); resv(0); }); q.end(); });
  let listo = false; for (let i = 0; i < 80 && !listo; i++) { await new Promise(r0 => setTimeout(r0, 400)); listo = (await pide('/acceso')) === 200; }
  ok(listo, 'el servidor arranca'); if (!listo) { console.log(log.slice(-1500)); proc.kill(); aps.close(); return fin(); }
  try {
    const libRuta = path.join(datos, 'viewer3D.min.js'); fs.writeFileSync(libRuta, tres + '\n;\n' + VISOR_FALSO);
    // el modelo: como el NWC de Revit (Archivo > Nivel > Categoria > elemento > "Sólido"), con 3 niveles
    const NWC = '100020-CNSG001-121-ZZ-MD-AR-101010.nwc', elementos = [];
    const AMB = [
      ['Almacén Intermedio Residuos Sólidos', 'A-421int', 'UPSS PATOLOGIA CLINICA', 12.35], ['Sala de Espera', 'A-301cex', 'UPSS CONSULTA EXTERNA', 12.35],
      ['Consultorio de Odontología General', 'A-308cex', 'UPSS CONSULTA EXTERNA', 26.67], ['Sala de Dilatación (2 camas)', 'A-308obs', 'UPSS CENTRO OBSTETRICO', 31.5],
      ['Sala de Partos', 'A-305obs', 'UPSS CENTRO OBSTETRICO', 31.5], ['Terraza Jardín', 'A-413adm', 'UPS ADMINISTRACION', 18.26],
      ['Almacén General', 'A-101alm', 'UPS ALMACEN', 20.4], ['Laboratorio de Hematología', 'A-402lab', 'UPSS PATOLOGIA CLINICA', 18.0],
      ['Toma de Muestras', 'A-403lab', 'UPSS PATOLOGIA CLINICA', 9.6], ['Jefatura', 'A-410adm', 'UPS ADMINISTRACION', 12.0],
    ];
    const NIV = [['Primer Nivel', 0], ['Segundo Nivel', 4], ['Tercer Nivel', 8]];
    let n = 0;
    for (const [nv, z] of NIV) {
      AMB.forEach(([nom, num, upss, area], i) => {
        const x = (i % 5) * 8, y = Math.floor(i / 5) * 8, numero = num + (nv === 'Primer Nivel' ? '' : nv === 'Segundo Nivel' ? '-2' : '-3');
        n++;
        elementos.push({ ext: 'rm-' + n, nombre: nom + ' ' + numero, cat: 'Habitaciones', fam: 'Habitaciones', tip: 'Habitaciones', nivel: nv, caja: [x, y, z, x + 7.5, y + 7.5, z + 3], solido: true,
          props: [['Nombre', nom, 'Datos de identidad'], ['Número', numero, 'Datos de identidad'], ['Área', area, 'Cotas'], ['CGM_Subdepartamento', upss, 'Datos de identidad']] });
        // un muro y una puerta por ambiente (con familia y tipo debajo de su categoria, como en el NWC)
        n++; elementos.push({ ext: 'mu-' + n, nombre: 'Muro básico [' + (500000 + n) + ']', cat: 'Muros', fam: 'Muro básico', tip: 'Tabique 15 cm', nivel: nv, caja: [x, y, z, x + 7.5, y + 0.15, z + 3], solido: true });
        n++; elementos.push({ ext: 'pu-' + n, nombre: 'Puerta simple [' + (500000 + n) + ']', cat: 'Puertas', fam: 'Puerta simple', tip: '0.90 x 2.10', nivel: nv, caja: [x + 3, y, z, x + 3.9, y + 0.15, z + 2.1], solido: true });
      });
    }
    const nAmb = AMB.length * NIV.length;
    const opc = { proyecta: true, dibujaTodos: true, seleccion: true, modelosPrueba: [{ clave: 'vf.SES121', nombre: NWC, capaCategoria: true, solidoItem: true, elementos }] };
    const doc = { id: 'urn:adsk.wipprod:dm.lineage:SES121', name: NWC, urn: b64('urn:adsk.wipprod:fs.file:vf.SES121?version=1'), project: 'Revisión_Salud_SES', proj: 'b.p1' };
    const ses = JSON.stringify({ project: 'Revisión_Salud_SES', docs: [doc], nav: { hub: 'b.h1', project: 'b.p1', projectName: 'Revisión_Salud_SES' } });
    fs.writeFileSync(path.join(datos, 'conf.json'), JSON.stringify({ B, LIB: libRuta, OPC: opc, SES: ses, SAL: SALIDA }));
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
LISTO = "() => typeof props !== 'undefined' && props.byParam && props.byParam.get(CANON_PREFIX + 'Categoria') && !indiceEnMarcha && models.length > 0 && document.getElementById('busy').classList.contains('hidden')"
AMB = "() => rooms.map(r => [r.name, r.level, r.area, r.subdep, r.id])"
with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={"width": 1500, "height": 900})
    ctx.add_init_script("window.__visorFalsoOpciones = " + json.dumps(C["OPC"]) + ";")
    ctx.add_init_script("try { if (!localStorage.getItem('visor.modulos.disponibles')) localStorage.setItem('visor.modulos.disponibles', JSON.stringify(['filtros', 'sectores', 'clash', 'planos', 'gis', 'cronograma', 'aconex', 'modelos', 'norma'])); } catch (e) {}")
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
        R["tRooms"] = espera(pg, "() => typeof rooms !== 'undefined' && rooms.length > 0", 30000)
        pg.wait_for_timeout(800)
        # el indice: las piezas "Sólido" estan clasificadas (como en el NWC de Erick: la categoria anclada en el arbol)
        R["indice"] = pg.evaluate("() => { const c = props.byParam.get(CANON_PREFIX + 'Categoria'); const h = c && c.get('Habitaciones'); const t = models[0].getInstanceTree(); const ks = h ? [...h] : []; return { hab: ks.length, piezas: ks.filter(k => t.getNodeName(decId(k)) === 'Sólido').length, saltaHojas: null }; }")
        R["rooms"] = pg.evaluate(AMB)
        # el Auditor PMA (como lo enciende Erick) y "Auditar todos"
        pg.evaluate("() => activaModulo('norma')")
        R["tAud"] = espera(pg, "() => !document.getElementById('nrPanel').classList.contains('hidden')", 10000)
        pg.click("#nrTodos"); pg.wait_for_timeout(800)
        R["aud"] = pg.evaluate("() => ({ info: $('nrInfo').innerText, filas: NR.aud.filas.map(f => [f.amb, f.nivel, f.ver, f.regla, f.subdep, f.tiene]), cab: [...document.querySelectorAll('#nrTablaZona td[colspan]')].map(t => t.innerText) })")
        pg.screenshot(path=os.path.join(SAL, "v1.426-auditor-sin-solidos.png"))
        # si de un ambiente SOLO llega su pieza (el elemento no esta en el indice), se lee el elemento: su nombre, nivel y area
        R["soloPieza"] = pg.evaluate("""() => new Promise((res) => {
            const c = props.byParam.get(CANON_PREFIX + 'Categoria'), h = [...c.get('Habitaciones')], t = models[0].getInstanceTree();
            const pieza = h.find(k => t.getNodeName(decId(k)) === 'Sólido' && /^Almac.n Intermedio/.test(t.getNodeName(t.getNodeParentId(decId(k)))));
            const padre = encId(0, t.getNodeParentId(decId(pieza)));
            c.set('Habitaciones', Int32Array.from(h.filter(k => k !== padre)));
            buildRooms();
            const t0 = Date.now(); const mira = () => { const r = rooms.find(x => x.id === decId(padre)); if (r || Date.now() - t0 > 5000) { const out = { r: r ? [r.name, r.level, r.area, r.subdep] : null, n: rooms.length, solidos: rooms.filter(x => x.name === 'Sólido').length }; c.set('Habitaciones', Int32Array.from(h)); buildRooms(); res(out); } else setTimeout(mira, 100); }; mira(); })""")
        pg.wait_for_timeout(500)
        R["roomsFin"] = pg.evaluate("() => rooms.length")
    except Exception as x:
        R["excepcion"] = str(x)[:800]
    b.close()
print(json.dumps(R))
`);
    const salida = await new Promise((resv) => { const pp2 = cp.spawn('python3', [path.join(datos, 'v.py'), path.join(datos, 'conf.json')]); let so = '', se = ''; pp2.stdout.on('data', t => { so += t; }); pp2.stderr.on('data', t => { se += t; }); pp2.on('close', () => resv({ so, se })); });
    let R = null; try { R = JSON.parse(salida.so.trim().split('\n').pop()); } catch (e) { console.log('NO SALIO JSON:', salida.so.slice(-1500), salida.se.slice(-3000)); fallos++; }
    if (R) { try { fs.writeFileSync(path.join(os.tmpdir(), 'v426-resultado.json'), JSON.stringify(R)); } catch (e) {} revisa(R, nAmb); }
  } finally { proc.kill(); aps.close(); try { fs.unlinkSync(envoltorio); } catch (e) {} }
  fin();

  function revisa(R, nAmb) {
    if (R.excepcion) console.log('  (excepcion en el navegador: ' + R.excepcion + ')');
    const ro = R.rooms || [], solidos = ro.filter(r => r[0] === 'Sólido').length, sinNivel = ro.filter(r => r[1] === 'Sin nivel').length;
    ok(R.t0 != null && R.indice && R.indice.hab >= nAmb && R.indice.piezas > 0,
       'el modelo armado como el NWC de Revit (Archivo > Nivel > Habitaciones > ambiente > "Sólido"): el indice clasifica tambien las piezas (' + (R.indice ? R.indice.hab + ' en Habitaciones, ' + R.indice.piezas + ' de ellas piezas "Sólido"' : '-') + ')');
    ok(ro.length === nAmb && solidos === 0 && sinNivel === 0 && ro.every(r => Number(String(r[2]).replace(',', '.').replace(/[^\d.]/g, '')) > 0),
       'la lista de ambientes: los ' + nAmb + ' ambientes, ninguno "Sólido" ni "Sin nivel", todos con su area (' + ro.length + ' en la lista, ' + solidos + ' "Sólido", ' + sinNivel + ' sin nivel)');
    const fa = (R.aud && R.aud.filas) || [];
    ok(fa.length === nAmb && fa.every(f => Number(f[5]) > 0) && !fa.some(f => /^S[oó]lido$/.test(String(f[0]).replace(/^.* · /, ''))) && !fa.some(f => !f[1] || f[1] === 'Sin nivel') && !(R.aud.cab || []).some(c => /sin nivel/i.test(c)),
       'el Auditor PMA ("Auditar todos"): ' + fa.length + ' ambientes, todos con su area, sin filas "Sólido" ni grupo "Sin nivel": ' + ((R.aud && R.aud.cab) || []).join(' | '));
    const aim = fa.find(f => /Almac.n Intermedio Residuos S.lidos/.test(f[0]));
    ok(aim && aim[1] === 'Tercer Nivel' || (aim && /Nivel/.test(aim[1])), '   el Almacén Intermedio de Residuos Sólidos sale con SU nombre y su nivel: ' + (aim ? aim.join(' / ') : '-'));
    ok(R.soloPieza && R.soloPieza.r && /^Almac.n Intermedio Residuos S.lidos$/.test(R.soloPieza.r[0]) && R.soloPieza.r[1] !== 'Sin nivel' && R.soloPieza.n === nAmb && R.soloPieza.solidos === 0 && R.roomsFin === nAmb,
       'si de un ambiente solo llega su pieza "Sólido", se lee su elemento (el padre): ' + (R.soloPieza && R.soloPieza.r ? R.soloPieza.r.join(' / ') : JSON.stringify(R.soloPieza)));
    ok(R.err.length === 0, 'sin errores de JavaScript' + (R.err.length ? ': ' + R.err.join(' | ') : ''));
    ok(R.dialogos.length === 0, 'sin ventanas de alerta' + (R.dialogos.length ? ': ' + R.dialogos.join(' | ') : ''));
  }
  function fin() { console.log(fallos ? '\n' + fallos + ' FALLO(S)' : '\nTODO OK'); process.exit(fallos ? 1 : 0); }
})();
