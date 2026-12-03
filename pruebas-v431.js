/*
 * PRUEBAS v1.431 — Los ascensores del NWC de Transporte vertical de Mancora, en "Equipos mecánicos".
 *
 * Tu "Diagnóstico del índice" (29/10) lo mostro:
 *  - en el VT, "Categoría" viene en 6 pestanas que cubren los mismos 5 nodos: "Componente" (Equipos mecánicos, la del
 *    ascensor), y "Familia", "Tipo", "Nivel", "Fase de creación" y "Tipo de Revit". En el nodo de FAMILIA, Navisworks pone en
 *    "Familia > Categoría" el NOMBRE de la familia. El empate lo ganaba la primera en aparecer: "Familia". Asi salian 5
 *    categorias "CPC_Ascensores ..." de 1 elemento, y los ascensores mismos sin categoria;
 *  - el VT tiene 10 hojas en total (menos que la muestra minima de 20 para aprender la capa de niveles), y se quedaba sin la
 *    regla anclada de los otros 12 NWC: el nodo de familia y el de tipo contaban como elementos, y el Tipo salia "Familia",
 *    "Tipo" o "Equipos mecánicos: CPC_...: EME-TV_...".
 *
 *   1. Lo puro: el empate y el modelo chico entero.
 *   2. El visor real con el Autodesk de mentira y el indice liviano: un federado como el de Mancora (AR, ST, ME y el VT, cada
 *      uno su modelo) con el arbol y las pestanas del NWC: Nivel > Categoria > Familia > Tipo > ascensor > grupo > piezas.
 *      El VT sale en Equipos mecánicos / CPC_... / EME-TV_..., y los otros tres EXACTAMENTE como en la v1.430.
 *
 *   node pruebas-v431.js
 */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process'), http = require('http'), vm = require('vm'), crypto = require('crypto');
let fallos = 0;
const ok = (c, m) => { if (c) console.log('  OK  ' + m); else { console.log('FALLO ' + m); fallos++; } };
const leer = (f) => fs.readFileSync(f, 'utf8');
const html = leer('public/index.html'), app = leer('public/js/app.js');
function trozo(src, nombre) {
  for (const pre of ['\nfunction ', '\nasync function ', '\nfunction* ']) {
    const i = src.indexOf(pre + nombre + '(');
    if (i < 0) continue;
    const linea = src.slice(i + 1, src.indexOf('\n', i + 1));
    if (/\}\s*$/.test(linea)) return linea;
    return src.slice(i + 1, src.indexOf('\n}\n', i + 1) + 2);
  }
  for (const pre of ['\nconst ', '\nlet ']) {
    const i = src.indexOf(pre + nombre + ' ');
    if (i < 0) continue;
    const linea = src.slice(i + 1, src.indexOf('\n', i + 1));
    if (/;\s*(\/\/.*)?$/.test(linea)) return linea;
    if (!/[\[(]\s*$/.test(linea)) return src.slice(i + 1, src.indexOf(';\n', i + 1) + 1);
    const fin = src.indexOf('\n];\n', i + 1), fin2 = src.indexOf('\n]);\n', i + 1);
    return src.slice(i + 1, (fin < 0 || (fin2 >= 0 && fin2 < fin)) ? fin2 + 4 : fin + 3);
  }
  throw new Error('no encuentro ' + nombre);
}

console.log('--- 0. Donde esta cada cosa ---');
ok(/<script src="js\/app\.js\?v=547"><\/script>/.test(html), 'index.html: app.js con el token 498');
ok(app.includes("|| (c.score === b.score && n === b.n && c.propia && !b.propia))") && app.includes("propia: /^(componente|component|elemento|element)$/i.test(tab) });"),
   'app.js: en un empate exacto entre propiedades "Categoría" (misma prioridad, mismos elementos), gana la pestana del propio elemento');
ok(app.includes('function capasModeloEntero(muestras) {') && app.includes("if (!off && pasoM === 1 && hojasGeo.length < 20 && typeof capasModeloEntero === 'function') off = capasModeloEntero(muestras);"),
   'app.js: un modelo chico (menos de 20 hojas) se ancla si TODAS sus hojas tienen la categoria a la misma distancia');

console.log('--- 1. Lo puro ---');
try {
  const P = { Set, Map, Math, String, Array, Number, Int32Array }; vm.createContext(P);
  vm.runInContext(['MSTEP', 'encId', 'decMi', 'decId', 'CANON_PREFIX', 'CANON', 'INTERNAL_TAB', 'CATEGORIA_BASURA', 'TIPO_GENERICO', 'RX_ARCHIVO', 'esNombreDeArchivo', 'sinTildes', 'esTipoGenerico', 'normValue',
    'buildCanonical', 'capasHastaCategoria', 'capasModeloEntero'].map(n => trozo(app, n)).join('\n'), P);
  const cme = vm.runInContext('capasModeloEntero', P), chc = vm.runInContext('capasHastaCategoria', P);
  const diez = Array.from({ length: 10 }, () => ({ i0: 0, j: 1 }));
  ok(chc(diez) === 0 && cme(diez) === 1, 'el VT (10 hojas, todas con la categoria debajo del nivel): la muestra minima dice 0 (como siempre); el modelo entero dice 1 capa');
  ok(cme(diez.concat([{ i0: 0, j: -1 }])) === 0 && cme(diez.concat([{ i0: 0, j: 2 }])) === 0 && cme(Array.from({ length: 10 }, () => ({ i0: 0, j: 0 }))) === 0 && cme([{ i0: 0, j: 1 }, { i0: 0, j: 1 }]) === 0,
     '   y no se ancla si UNA hoja no la tiene, si estan a distinta distancia, si la categoria va pegada al archivo o con menos de 3 hojas');
  const bc = vm.runInContext('buildCanonical', P), enc = vm.runInContext('encId', P);
  const k = (i) => enc(0, i);
  const m = (pares) => new Map(pares.map(([v, ids]) => [v, ids.map(k)]));
  const VT = new Map([
    ['Categoría\u0000Familia', m([['CPC_Ascensores publicos mancora_1', [4]], ['CPC_Ascensores montacarga mancora', [5]]])],
    ['Categoría\u0000Tipo', m([['Equipos mecánicos', [9, 10]]])],
    ['Categoría\u0000Componente', m([['Equipos mecánicos', [20, 21]]])],
    ['Categoría\u0000Nivel', m([['Niveles', [20, 21]]])]]);
  const cat = (bp) => { const r = bc(bp).get('● Categoria'); return r ? [...r].map(([v, ids]) => v + ':' + [...ids].map(x => x % 10000000).join(',')).sort().join(' | ') : ''; };
  ok(cat(VT) === 'Equipos mecánicos:20,21', 'el empate del VT (cuatro "Categoría" de 2 nodos cada una, la de Familia primero): gana "Componente" -> Equipos mecánicos para los ascensores (antes: CPC_... para los nodos de familia)');
  const AR = new Map([['Categoría\u0000Familia', m([['Muro básico', [4]]])], ['Categoría\u0000Componente', m([['Muros', [20, 21, 22]]])], ['Categoría\u0000Tipo de Revit', m([['Muros', [20, 21]]])]]);
  const sin = new Map([['Categoría\u0000Nivel', m([['Niveles', [20, 21, 22]]])], ['Categoría\u0000Componente', m([['Muros', [20, 21]]])]]);
  const intern = new Map([['Category\u0000__category__', m([['Revit Puertas', [30]]])], ['Categoría\u0000Componente', m([['Puertas', [30, 31]]])]]);
  ok(cat(AR) === 'Muros:20,21,22' && cat(sin) === 'Niveles:20,21,22' && cat(intern) === 'Puertas:30',
     '   sin empate, todo como antes: gana la que cubre mas (aunque no sea la del elemento), y la interna __category__ sigue mandando');
} catch (e) { ok(false, 'lo puro: ' + e.message); }

const HUELLA_V430 = process.env.HUELLA || 'f45a7240db38';   // AR, ST y ME con la v1.430 (la misma prueba sobre la v1.430)

(async () => {
  console.log('--- 2. El visor real (Autodesk de mentira) ---');
  const { VISOR_FALSO, threeMin, b64 } = require('./pruebas-datos/autodesk-de-mentira');
  const tres = threeMin(); if (!tres) { console.log('FALTA three.js r71 para la biblioteca de mentira'); fallos++; return fin(); }
  const aps = http.createServer((req, res) => { res.writeHead(404, { 'Content-Type': 'application/json' }); res.end('{"errors":[{"detail":"no existe en el APS de mentira"}]}'); });
  await new Promise(r0 => aps.listen(0, '127.0.0.1', r0));
  const datos = fs.mkdtempSync(path.join(os.tmpdir(), 'v431-')), puerto = 44700 + Math.floor(Math.random() * 90), B = 'http://127.0.0.1:' + puerto;
  const env = Object.assign({}, process.env, { PORT: String(puerto), DATOS_DIR: datos, HORA_CIERRE: '24', HORA_APERTURA: '0', ADMIN_USER: 'admin', ADMIN_PASS: 'clave-de-prueba', PRUEBA_SESION: '1',
    APS_API_BASE: 'http://127.0.0.1:' + aps.address().port, LMV_VERSION: '7.99' });
  for (const k of ['GH_TOKEN', 'GH_REPO', 'DATOS_CLAVE', 'VISOR_ACCESO', 'GEMINI_API_KEY', 'GROQ_API_KEY', 'ANTHROPIC_API_KEY']) delete env[k];
  const envoltorio = path.join(process.cwd(), '_srv-prueba-v431.js');
  fs.writeFileSync(envoltorio, leer('server.js').replace("const API_BASE = 'https://developer.api.autodesk.com';", "const API_BASE = process.env.APS_API_BASE || 'https://developer.api.autodesk.com';"));
  const proc = cp.spawn(process.execPath, [envoltorio], { env, cwd: process.cwd() }); let log = ''; proc.stdout.on('data', t => { log += t; }); proc.stderr.on('data', t => { log += t; });
  const pide = (r) => new Promise((resv) => { const q = http.request({ host: '127.0.0.1', port: puerto, path: r, method: 'GET', timeout: 5000 }, (x) => { x.resume(); x.on('end', () => resv(x.statusCode)); }); q.on('error', () => resv(0)); q.on('timeout', () => { q.destroy(); resv(0); }); q.end(); });
  let listo = false; for (let i = 0; i < 80 && !listo; i++) { await new Promise(r0 => setTimeout(r0, 400)); listo = (await pide('/acceso')) === 200; }
  ok(listo, 'el servidor arranca'); if (!listo) { console.log(log.slice(-1500)); proc.kill(); aps.close(); return fin(); }
  try {
    const libRuta = path.join(datos, 'viewer3D.min.js'); fs.writeFileSync(libRuta, tres + '\n;\n' + VISOR_FALSO);
    const porArch = new Map(); let n = 0;
    const pon = (a, x) => { if (!porArch.has(a)) porArch.set(a, []); porArch.get(a).push(x); };
    const ME = '100020-CNSG001-121-ZZ-MD-ME-100010.nwc', VT = '100020-CNSG001-121-ZZ-MD-VT-101010.nwc';
    for (const [arch, cats] of [['100020-CNSG001-121-ZZ-MD-AR-100010.nwc', ['Muros', 'Puertas', 'Suelos', 'Mobiliario']], ['100020-CNSG001-121-ZZ-MD-ST-100010.nwc', ['Pilares estructurales', 'Armazón estructural']], [ME, ['Conductos', 'Equipos mecánicos']]])
      for (const c of cats) for (let i = 0; i < 30; i++) { n++; pon(arch, { ext: 'e' + n, nombre: c + ' tipo ' + (i % 3), cat: c, fam: c + ' fam ' + (i % 2), tip: 'T' + (i % 3), nivel: i % 2 ? 'Primer Nivel' : 'Segundo Nivel', caja: [i, n % 50, 0, i + 0.5, n % 50 + 0.5, 3], solido: true,
        componente: arch === ME ? { archivo: '100020-CNSG001-121-ZZ-MD-ME-101010.rvt', sinInterna: true } : null }); }
    // el VT de Mancora, como lo dice el diagnostico: 5 ascensores, cada familia con UN ejemplar; el ascensor sin la pestana interna
    // __category__, con sus pestanas Componente / Nivel / Fase de creación / Tipo de Revit; debajo un grupo y dos piezas
    [['CPC_Ascensores Montacamillas mancora-2', 'EME-TV_ASCENSOR MONTACAMILLAS (24 PERSONAS)'], ['CPC_Ascensores montacarga mancora', 'EME-TV_ASCENSOR MONTACARGAS (20 PERSONAS)'], ['CPC_Ascensores Montacamillas mancora-1', 'EME-TV_ASCENSOR MONTACAMILLAS (24 PERSONAS)'],
     ['CPC_Ascensores publicos mancora-2', 'EME-TV_ASCENSOR PUBLICO (15 PERSONAS)'], ['CPC_Ascensores publicos mancora_1', 'EME-TV_ASCENSOR PUBLICO (15 PERSONAS)']].forEach(([fam, tip], i) => { n++;
      pon(VT, { ext: 'v' + n, nombre: fam, cat: 'Equipos mecánicos', fam, tip, nivel: 'Primer Nivel', componente: { archivo: '100020-CNSG001-121-ZZ-MD-VT-101010.rvt', sinInterna: true }, anidado: { nombre: tip },
        piezasCajas: [['Sólido', [100 + i * 3, 0, 0, 102 + i * 3, 2, 16]], ['QF_Clearences_Door', [100 + i * 3, 2, 0, 102 + i * 3, 3, 2.2]]] }); });
    const mps = [], docs = []; let q = 0;
    for (const [a, L] of porArch) { q++; const cl = 'vf.M431X' + q; mps.push({ clave: cl, nombre: a, capaCategoria: true, capaFamilia: true, capaProps: true, solidoItem: true, elementos: L });
      docs.push({ id: 'urn:adsk.wipprod:dm.lineage:M431X' + q, name: a, urn: b64('urn:adsk.wipprod:fs.file:' + cl + '?version=1'), project: '100020 - HOSPITAL MANCORA', proj: 'b.p1' }); }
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
LEE = r'''() => {
  const P = CANON_PREFIX, mapa = (et) => props.byParam.get(P + et) || new Map();
  const inv = (et) => { const m = new Map(); for (const [v, ids] of mapa(et)) for (const k of ids) m.set(k, v); return m; };
  const cat = inv('Categoria'), fam = inv('Familia'), tip = inv('Tipo'), mod = inv('Modelo');
  const filas = [];
  for (const k of mod.keys()) { const mi = decMi(k), id = decId(k); let nom = ''; try { nom = models[mi].getInstanceTree().getNodeName(id); } catch (e) {}
    filas.push([mi, id, nom, cat.get(k) || '-', fam.get(k) || '-', tip.get(k) || '-']); }
  filas.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const vt = models.findIndex((m, i) => /-VT-/.test((modelInfo[i] && modelInfo[i].name) || ''));
  return { filas, vt, cats: [...mapa('Categoria').keys()], nombres: modelInfo.map(x => x && x.name), total: props.total };
}'''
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
        R["ind"] = pg.evaluate(LEE)
        # el filtro de Categoria con "Equipos mecánicos": los ascensores del VT entran
        R["filtro"] = pg.evaluate("() => { const f = filters[0]; f.param = CANON_PREFIX + 'Categoria'; loadFilterValues(f); const v = f.values.find(x => x.value === 'Equipos mecánicos'); return { valores: f.values.map(x => x.value), em: v ? v.ids.length : 0, cpc: f.values.filter(x => /^CPC_/.test(x.value)).length }; }")
        pg.evaluate("() => document.getElementById('btnDiagIndice').click()")
        R["tDiag"] = espera(pg, "() => !!document.getElementById('diagCaja') && document.getElementById('diagTxt').value.length > 100", 60000)
        R["txt"] = pg.evaluate("() => { const t = document.getElementById('diagTxt'); return t ? t.value : ''; }")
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
    const I = R.ind || { filas: [] }, vt = I.vt, filas = I.filas;
    const deVT = filas.filter(f => f[0] === vt), otros = filas.filter(f => f[0] !== vt);
    if (process.env.VER) { console.log(deVT.map(f => '      ' + f.slice(1).join(' | ')).join('\n')); }
    ok(R.t0 != null && R.liviano === true && vt >= 0, 'el federado como el de Mancora (AR, ST, ME y VT, cada uno su modelo) con el indice liviano');
    // 1. el VT
    const asc = deVT.filter(f => /^CPC_/.test(f[2]));
    ok(!I.cats.some(c => /^CPC_/.test(c)) && R.filtro && R.filtro.cpc === 0, 'NINGUNA categoria "CPC_Ascensores ...": ● Categoria trae ' + I.cats.length + ' valores (' + I.cats.join(', ') + ')');
    ok(asc.length === 5 && asc.every(f => f[3] === 'Equipos mecánicos' && f[4] === f[2] && /^EME-TV_ASCENSOR /.test(f[5])),
       'los 5 ascensores: Equipos mecánicos / su familia CPC_... / su tipo EME-TV_...: ' + asc.map(f => f[4] + ' > ' + f[5]).join(' ; '));
    ok(deVT.length > 0 && deVT.every(f => f[3] === 'Equipos mecánicos' && /^CPC_Ascensores /.test(f[4]) && /^EME-TV_ASCENSOR /.test(f[5])),
       '   y todo lo que cuelga de ellos (el grupo y las piezas: ' + deVT.length + ' en total), con la categoria, la familia y el tipo de su ascensor');
    ok(!deVT.some(f => f[2] === 'Primer Nivel' || f[2] === 'Equipos mecánicos') && deVT.filter(f => /^CPC_/.test(f[2])).length === 5,
       '   los nodos de agrupacion (nivel, categoria, familia, tipo) ya no cuentan como elementos, como en los otros NWC');
    ok(R.filtro && R.filtro.em >= 60 + deVT.length, '   el filtro ● Categoria = Equipos mecánicos los incluye junto con los del ME (' + (R.filtro && R.filtro.em) + ' elementos)');
    // 2. los otros, como antes
    const huella = crypto.createHash('sha1').update(JSON.stringify(otros)).digest('hex').slice(0, 12);
    if (process.env.VER) console.log('      huella de AR, ST y ME: ' + huella + ' (' + otros.length + ' elementos)');
    ok(huella === HUELLA_V430, 'AR, ST y ME: EXACTAMENTE lo mismo que la v1.430 (' + otros.length + ' elementos con su categoria, familia y tipo; huella ' + huella + ')');
    // 3. el diagnostico lo dice
    const T = R.txt || '', i = T.indexOf('=== DE DONDE SALE'), sec = i < 0 ? '' : T.slice(i, T.indexOf('\n=== ', i + 5));
    const bvt = sec.split('\n  [').find(b => /^\d+\] 100020-CNSG001-121-ZZ-MD-VT-101010\.nwc/.test(b)) || '';
    ok(/Categoria: Categoría \[Componente\] \(prioridad 50, 5 elementos\)/.test(bvt) && /arbol: categoria, familia y tipo ANCLADOS en la categoria declarada \(1 capa\(s\) de niveles\)/.test(bvt) && !/nombre de familia: [^\n]*CPC_/.test(sec),
       'el "Diagnóstico del índice" lo cuenta: ' + ((bvt.match(/Categoria: [^|\n]*/) || [''])[0]).trim() + ' y "' + ((bvt.match(/arbol: [^(\n]*/) || [''])[0]).trim() + '"');
    ok(R.err.length === 0, 'sin errores de JavaScript' + (R.err.length ? ': ' + R.err.join(' | ') : ''));
    ok(R.dialogos.length === 0, 'sin ventanas de alerta' + (R.dialogos.length ? ': ' + R.dialogos.join(' | ') : ''));
  }
  function fin() { console.log(fallos ? '\n' + fallos + ' FALLO(S)' : '\nTODO OK'); process.exit(fallos ? 1 : 0); }
})();
