/*
 * BATERIA v1.359 — "MODELOS DEO - ESTUDIOS": EXTRAER LOS PARAMETROS DE UN MODELO SIN ABRIRLO.
 * 1) El extractor con respuestas de Autodesk SIMULADAS (Model Derivative): RVT (categoria por el arbol), NWD
 *    de Revit (capa de niveles: categoria anclada en la declarada, como el visor), paginas, completitud.
 * 2) El servidor de verdad: la pagina y las APIs piden sesion; los modelos salen del analisis guardado.
 * 3) La pagina en navegador real: proyectos por tipologia, modelos, cifras, graficos, tabla de parametros,
 *    detalle, muestra con columnas, ver en grande.
 */
const fs = require('fs'), vm = require('vm'), cp = require('child_process'), os = require('os'), path = require('path'), http = require('http');
let fallos = 0;
const ok = (c, m) => { if (c) console.log('  OK  ' + m); else { console.log('FALLO ' + m); fallos++; } };
const X = require('./extractor-modelos'), srv = fs.readFileSync('server.js', 'utf8'), { declaracion } = require('./reporte-forma');
// --- un RVT simulado: Model > categoria > familia > tipo > ejemplar ---
function rvt() {
  let id = 2; const cats = [];
  const props = new Map();
  for (const [cat, fam, tip, n] of [['Walls', 'Basic Wall', 'Generic - 200mm', 30], ['Doors', 'Single-Flush', '0915 x 2134mm', 12], ['Floors', 'Floor', 'Losa 20', 8]]) {
    const ej = [];
    for (let i = 0; i < n; i++) { const oid = id++; ej.push({ objectid: oid, name: fam + ' [' + (5000 + oid) + ']' });
      props.set(oid, { objectid: oid, name: fam + ' [' + (5000 + oid) + ']', properties: { 'Constraints': { 'Base Constraint': i % 2 ? 'Level 1' : 'Level 2' }, 'Identity Data': { 'Mark': i % 3 ? 'M-' + i : '', 'Comments': i % 5 ? '' : 'revisar' },
        'Dimensions': { 'Area': (10 + i) + '.000 m^2', 'Volume': (1 + i / 10) + ' m^3' }, '__internal__': { x: 1 } } }); }
    const t = { objectid: id++, name: tip, objects: ej }, f = { objectid: id++, name: fam, objects: [t] };
    cats.push({ objectid: id++, name: cat, objects: [f] });
  }
  return { arbol: { data: { type: 'objects', objects: [{ objectid: 1, name: 'Model', objects: cats }] } }, props: [...props.values()] };
}
// --- un NWD de Revit: archivo > NIVEL > categoria > familia > tipo > ejemplar (Element/Category) > pieza ---
function nwd() {
  let id = 2; const props = new Map(); const archivos = [];
  for (const arch of ['EST-000203.nwc']) {
    const niveles = [];
    for (const lv of ['<No level>', 'NIVEL 00', 'NIVEL 01']) {
      const cats = [];
      for (const [cat, fam, tip] of [['Structural Connections', 'APT_ANCLAJE', 'APT 40'], ['Walls', 'Muro', 'Muro 30cm']]) {
        const ej = [];
        for (let i = 0; i < 10; i++) { const oid = id++, pid = id++;
          ej.push({ objectid: oid, name: fam, objects: [{ objectid: pid, name: tip }] });
          props.set(oid, { objectid: oid, name: fam, properties: { 'Item': { 'Name': fam, 'Type': cat + ': ' + fam + ': ' + tip }, 'Element': { 'Category': cat, 'Family': fam, 'Type': tip, 'Mark': 'E' + i } } });
          props.set(pid, { objectid: pid, name: tip, properties: { 'Item': { 'Name': tip, 'Type': cat } } }); }
        const t = { objectid: id++, name: tip, objects: ej }, f = { objectid: id++, name: fam, objects: [t] };
        props.set(t.objectid, { objectid: t.objectid, name: tip, properties: { 'Item': { 'Name': tip } } });
        cats.push({ objectid: id++, name: cat, objects: [f] });
      }
      niveles.push({ objectid: id++, name: lv, objects: cats });
    }
    archivos.push({ objectid: id++, name: arch, objects: niveles });
  }
  return { arbol: { data: { type: 'objects', objects: [{ objectid: 1, name: 'federado.nwd', objects: archivos }] } }, props: [...props.values()] };
}
function apiDe(m, opc) {
  const o = opc || {};
  return { get: async (u) => /\/metadata$/.test(u) ? { data: { metadata: [{ name: '{3D}', role: '3d', guid: 'g1', isMasterView: true }, { name: 'Plano', role: '2d', guid: 'g2' }] } } : m.arbol,
    post: async (u, b) => {
      // v1.364: como el Autodesk real: sin "query" -> 400; con "$in" ["objectid", ...] -> esos objetos, paginados
      if (!b.query || !Array.isArray(b.query.$in)) { const e = new Error('APS 400: {"diagnostic":"Invalid `query` format: not a JSON object"}'); e.status = 400; throw e; }
      const ids = new Set(b.query.$in.slice(1)), todos = m.props.filter(p => ids.has(p.objectid));
      const off = b.pagination.offset, lim = Math.min(b.pagination.limit, o.pag || 25);
      if (o.corta && off >= o.corta) return { data: { collection: [] }, pagination: { offset: off, limit: lim, totalResults: todos.length } };
      return { data: { collection: todos.slice(off, off + lim) }, pagination: { offset: off, limit: lim, totalResults: todos.length } }; } };
}
(async () => {
  console.log('--- 1. El extractor (Autodesk simulado) ---');
  const R = rvt(), r = await X.extraeModelo(apiDe(R), 'https://aps', 'urnX', 'ARQ.rvt', null);
  ok(r.elementos === 50 && r.objetos === 50 && r.formato === 'rvt' && r.completitud.completo, 'RVT: 50 elementos de 50 objetos, pedidos por objeto ("$in", como exige Autodesk) y en paginas (de 25), completo');
  ok(r.categorias.map(x => x[0]).join() === 'Walls,Doors,Floors' && r.familias[0][0] === 'Basic Wall' && r.tipos.some(x => x[0] === 'Generic - 200mm'), 'RVT: categoria, familia y tipo salen del ARBOL (como el visor en los RVT)');
  const area = r.params.find(x => x.k === 'Dimensions / Area'), marca = r.params.find(x => x.k === 'Identity Data / Mark'), com = r.params.find(x => x.k === 'Identity Data / Comments');
  ok(area && area.llenos === 50 && area.num && area.num.min === 10 && area.num.max === 39, 'parametro numerico: llenado, minimo y maximo (de "10.000 m^2")');
  ok(marca && marca.vacios === 17 && marca.llenos === 33 && com.llenos === 11, 'llenos y vacios por parametro (Mark: 33 con valor, 17 vacios)');
  ok(!r.params.some(x => /__internal__/.test(x.k)), 'los grupos internos del visor (__...__) no cuentan');
  ok(r.niveles.length === 2 && r.niveles[0][1] === 25, 'el nivel sale de "Base Constraint"');
  ok(r.catsCobertura[0] === 'Walls' && marca.porCat[0] > 0 && r.muestra.length === 50 && r.indiceMuestra.length > 3, 'llenado por categoria y muestra de elementos');
  const N = nwd(), n = await X.extraeModelo(apiDe(N), 'https://aps', 'urnY', 'federado.nwd', null);
  ok(n.elementos === 60 && n.partes === 60, 'NWD: 60 elementos (los que declaran Element/Category) y sus 60 piezas aparte');
  ok(n.categorias.map(x => x[0]).sort().join() === 'Structural Connections,Walls' && !n.categorias.some(x => /level|NIVEL/i.test(x[0])), 'NWD de Revit: la categoria es la DECLARADA, nunca el nivel (la regla del visor)');
  ok(n.archivos[0][0] === 'EST-000203.nwc', 'NWD: el archivo de origen de cada elemento (el NWC)');
  const c = await X.extraeModelo(apiDe(R, { corta: 25 }), 'https://aps', 'urnX', 'ARQ.rvt', null);
  ok(!c.completitud.completo && /no entrego \d+ objeto/.test(c.completitud.avisos.join()), 'si Autodesk corta las paginas: INCOMPLETO, con cuantos faltaron (' + c.completitud.avisos.join() + ')');
  let err = ''; try { await X.extraeModelo({ get: async () => ({ data: { metadata: [{ role: '2d', guid: 'x' }] } }), post: async () => ({}) }, 'b', 'u', 'a.ifc'); } catch (e) { err = e.message; }
  ok(/vista 3D traducida/.test(err), 'sin vista 3D traducida, lo dice');
  ok(X.numero('12,5 m²') === 12.5 && X.numero('1.234,5') === 1234.5 && X.numero('3.5 m') === 3.5 && X.numero('abc') === null, 'numeros con coma o punto decimal');
  console.log('--- 2. El servidor ---');
  { const S = { RX_MODELO: /\.(rvt|nwd|nwc|ifc)$/i, Map, String }; vm.createContext(S); vm.runInContext(declaracion(srv, 'modelosDeFilas'), S);
    const l = vm.runInContext('modelosDeFilas', S)([{ nombre: 'A.rvt', k: 'k1', version: 2, tipUrn: 'u2' }, { nombre: 'A.rvt', k: 'k1', version: 3, tipUrn: 'u3' }, { nombre: 'B.pdf', k: 'k2' }, { nombre: 'F.nwd', k: 'k3', version: 1 }, { nombre: 'M.ifc', k: 'k4', version: 1 }]);
    ok(l.length === 3 && l.find(x => x.k === 'k1').version === 3 && l.map(x => x.formato).join() === 'IFC,NWD,RVT', 'los modelos salen del analisis guardado: RVT, NWD, IFC (la ultima version de cada uno)'); }
  ok(srv.includes("app.post('/api/modelos/:pid/extraer', requirePortal,") && srv.includes("if (!modeloPermitido(req)) return res.status(403)") && srv.includes("const SOLO_MIEMBROS = /^\\/(avance|calidad|nats|portal|modelos)"),
     'extraer lo lanza quien entro con su cuenta (miembro o administrador; v1.360); la pagina y las APIs piden sesion');
  ok(fs.readFileSync('public/opciones.html', 'utf8').includes("['opAvance', 'opCalidad', 'opNats', 'opVisorDocs', 'opPortal', 'opModelos', 'opInterfazNueva'].forEach") && fs.readFileSync('public/opciones.html', 'utf8').includes('id="opModelos"'),
     'entrada propia en Opciones ("Modelos DEO - Estudios"); el visitante la ve inactiva, como el portal');
  ok(srv.includes("if (previo && previo.completitud && previo.completitud.completo && !(r.completitud && r.completitud.completo)) { job.noGuardado"), 'una extraccion INCOMPLETA no pisa a una completa');   // v1.371: (y quita el indice nuevo)
  const datos = fs.mkdtempSync(path.join(os.tmpdir(), 'v360-')), puerto = 39400 + Math.floor(Math.random() * 90);
  const env = Object.assign({}, process.env, { PORT: String(puerto), DATOS_DIR: datos, HORA_CIERRE: '24', HORA_APERTURA: '0', ADMIN_USER: 'admin', ADMIN_PASS: 'clave-de-prueba' }); delete env.GH_TOKEN; delete env.GH_REPO;
  const pr = cp.spawn(process.execPath, ['server.js'], { env });
  const pide = (rt) => new Promise((res) => { const q = http.request({ host: '127.0.0.1', port: puerto, path: rt, timeout: 4000 }, (x) => { x.resume(); x.on('end', () => res(x.statusCode)); }); q.on('error', () => res(0)); q.on('timeout', () => { q.destroy(); res(0); }); q.end(); });
  let listo = false; for (let i = 0; i < 60 && !listo; i++) { await new Promise(rr => setTimeout(rr, 500)); listo = (await pide('/acceso')) === 200; }
  if (listo) { const a = await pide('/modelos'), b = await pide('/api/modelos/b.p1/archivos'), cjs = await pide('/js/modelos.js');
    ok([302, 401].includes(a) && [401, 403].includes(b) && [302, 401].includes(cjs), 'sin sesion: ni la pagina, ni sus datos, ni su codigo (' + [a, b, cjs].join(',') + ')'); }
  else ok(false, 'el servidor arranca');
  pr.kill(); fs.rmSync(datos, { recursive: true, force: true });
  console.log('--- 3. La pagina (navegador real) ---');
  const portal = fs.readFileSync('public/portal.html', 'utf8'), estilo = (/<style>[\s\S]*?<\/style>/.exec(portal) || [''])[0];
  const comun = require('./reporte-forma').fuentesComunes(['PORTADA_CAT', 'PORTADA_GLIFO', 'portadaTitulo', 'portadaCategoria', 'portadaNombre']);
  const ext = Object.assign({}, r, { fecha: '2026-10-07T21:00:00Z', quien: 'Erick', versionLeida: 3 });
  const mock = 'window.__llam=[];window.fetch=async(u,o)=>{__llam.push(u);const J=(x)=>({ok:true,status:200,json:async()=>x});' +
    'if(/\\/api\\/modelos\\/proyectos$/.test(u)) return J({puedeExtraer:true,proyectos:[{id:"b.p1",nombre:"_DEO-100030-HOSPITAL_REGIONAL_LA_ESPERANZA_(HUANUCO)",hub:"h"},{id:"b.p2",nombre:"_DEO-400216-LA_HUAQUILLA",hub:"h"}]});' +
    'if(/documentos-todo$/.test(u)) return J({trabajo:"t1"});' +
    'if(/\\/api\\/modelos\\/censo\\//.test(u)) return J({estado:"listo",puedeExtraer:true,incompleto:false,noLeidas:0,modelos:[{k:"k1",nombre:"100030-ARQ.rvt",ruta:"02_ETAPA 2/BIM",version:3,formato:"RVT",extraido:{fecha:"2026-10-07",elementos:50,completo:true,version:3}},{k:"k2",nombre:"FED.nwd",ruta:"x",version:1,formato:"NWD"}]});' +
    'if(/extraccion/.test(u)) return J(' + JSON.stringify(ext).replace(/</g, '\\u003c') + '); return J({});};';
  const pag = fs.readFileSync('public/modelos.html', 'utf8').replace('<!--ESTILOS_DEL_PORTAL-->', estilo).replace('<script src="/js/portal-comun.js?v=547"></script>', '<script>' + comun + '<\/script>').replace(/<script src="\/js\/llenado\.js[^"]*"><\/script>/, '<script>' + fs.readFileSync('public/js/llenado.js', 'utf8') + '<\/script>').replace(/<script src="\/js\/portada-mapa\.js[^"]*"><\/script>/, '<script>' + fs.readFileSync('public/js/portada-mapa.js', 'utf8') + '<\/script>')
    .replace('<script src="/js/modelos.js?v=547"></script>', '<script>' + mock + '<\/script><script>' + fs.readFileSync('public/js/modelos.js', 'utf8') + '<\/script>');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'v360p-')); fs.writeFileSync(path.join(tmp, 'm.html'), pag);
  const py = `from playwright.sync_api import sync_playwright
import json,sys
r={}
with sync_playwright() as p:
  b=p.chromium.launch(); pg=b.new_page(viewport={"width":1600,"height":1000}); e=[]; pg.on("pageerror", lambda x: e.append(str(x)))
  pg.goto("file://"+sys.argv[1]); pg.wait_for_timeout(800)
  q=lambda js: pg.evaluate(js)
  r["grupos"]=q("[...document.querySelectorAll('#pLista .gcab b')].map(x=>x.textContent)")
  pg.evaluate("document.querySelector(\\"#pLista [data-p='b.p1']\\").click()"); pg.wait_for_timeout(600)
  pg.evaluate("document.getElementById('mSoloExt').checked && document.getElementById('mSoloExt').click()"); pg.wait_for_timeout(200)   # v1.464: «solo los extraídos» viene marcado
  r["modelos"]=q("[...document.querySelectorAll('#mModelos .mod')].map(x=>x.innerText.replace(/\\\\s+/g,' '))")
  pg.click("#mModelos [data-k='k1']"); pg.wait_for_timeout(800)
  r["kpis"]=q("document.querySelector('#mTablero .kpis').innerText.replace(/\\\\s+/g,' ')")
  r["cats"]=q("[...document.querySelectorAll('.mBarra[data-f=rcat] .t')].map(x=>x.textContent)")
  r["params"]=q("document.querySelectorAll('.mParam tr[data-rparam]').length")
  pg.click(".mParam tr[data-rparam='Identity Data / Mark']"); pg.wait_for_timeout(400)
  r["detalle"]=q("[...document.querySelectorAll('.mBarra[data-f=rval] .t')].length")
  pg.click(".mBarra[data-f=rcat][data-k='Doors']"); pg.wait_for_timeout(400)
  r["chip"]=q("([...document.querySelectorAll('#mTablero .chip')].find(c=>/Categoria elegida/.test(c.innerText))||{}).innerText||''")
  r["llenDoors"]=q("(document.querySelector(\\".mParam tr[data-rparam='Identity Data / Mark'] td:nth-child(3)\\")||{}).textContent")
  pg.click("#mAgregaCol"); pg.wait_for_timeout(300)
  r["cols"]=q("[...document.querySelectorAll('[data-caja=muestra] th')].map(x=>x.textContent)")
  r["filasMuestra"]=q("document.querySelectorAll('[data-caja=muestra] tr').length-1")
  pg.click("[data-zoom=cat]"); pg.wait_for_timeout(300)
  r["zoom"]=q("[getComputedStyle(document.getElementById('mZoom')).display, getComputedStyle(document.getElementById('mZoom')).resize, document.getElementById('mZoomTit').textContent]")
  pg.fill("#mBusca","volume"); pg.wait_for_timeout(300)
  r["busca"]=q("document.querySelectorAll('.mParam tr[data-rparam]').length")
  pg.keyboard.press("Escape"); pg.fill("#mBusca",""); pg.wait_for_timeout(300); pg.evaluate("document.documentElement.setAttribute('data-tema','oscuro')"); pg.screenshot(path="/mnt/user-data/outputs/v1.359-modelos.png")
  r["err"]=e; print(json.dumps(r)); b.close()
`;
  fs.writeFileSync(path.join(tmp, 'v.py'), py);
  let rr = null; try { rr = JSON.parse(cp.execSync('python3 ' + path.join(tmp, 'v.py') + ' ' + path.join(tmp, 'm.html'), { timeout: 90000 }).toString().trim().split('\n').pop()); } catch (e) { console.log(String(e.stderr || '').slice(-600)); }
  fs.rmSync(tmp, { recursive: true, force: true });
  if (!rr) ok(false, 'la pagina abre'); else {
    ok(!rr.err.length, 'sin errores de JavaScript' + (rr.err.length ? ': ' + rr.err[0] : ''));
    ok(rr.grupos.includes('Salud') && rr.grupos.some(x => /H.drico/.test(x)), 'proyectos agrupados por tipologia (como la portada del visor)');
    ok(rr.modelos.length === 2 && /RVT.*100030-ARQ\.rvt.*extraido/.test(rr.modelos[0]) && /sin extraer/.test(rr.modelos[1]), 'los modelos del proyecto con su formato y si ya se extrajeron');
    ok(/50 elementos/.test(rr.kpis) && /parametros/.test(rr.kpis) && rr.cats.join() === 'Walls,Doors,Floors', 'cifras y elementos por categoria');
    ok(rr.params >= 5 && rr.detalle >= 3, 'tabla de TODOS los parametros; al pulsar uno, sus valores');
    ok(/Doors/.test(rr.chip) && rr.llenDoors && Number(String(rr.llenDoors).replace(/\D/g, '')) <= 12, 'clic en una categoria: la tabla de parametros pasa a su llenado en esa categoria (' + rr.llenDoors + ' en Doors)');
    ok(rr.cols.includes('Mark') && rr.filasMuestra === 12, 'la muestra de elementos sigue la categoria y suma la columna elegida');
    ok(rr.zoom[0] === 'flex' && rr.zoom[1] === 'both' && /categoria/i.test(rr.zoom[2]), 'cada grafico se agranda (ventana que se mueve y cambia de tamano)');
    ok(rr.busca === 1, 'buscador de parametros');
  }
  if (fallos) { console.log('\n== ' + fallos + ' FALLOS =='); process.exit(1); }
  console.log('\n== v1.359 EN ORDEN ==');
})();
