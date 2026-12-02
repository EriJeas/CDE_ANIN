/*
 * BATERIA v1.424 — EL VISOR COMO WEB GIS.
 *
 * Erick (27/10/2026): "el visor podemos volverlo como una especie de Web GIS ya que muchas veces el federado no es exportado
 * correctamente" (capturas de ArcGIS Pro y del Atlas GIS de Ica en ArcGIS Online). Eligio: dentro del visor; datos de
 * Forma, de geodatabases y de ArcGIS Online; y las cuatro piezas: modelos por coordenadas, terreno y ortofotos, mapa 2D
 * enlazado con capas, corte 3D y ficha al clic. Para carreteras, quebradas, drenajes e inundaciones.
 * Los datos de prueba son REALES, hechos con GDAL 3.12 (pruebas-datos/gis): una geodatabase de archivos con un conjunto de
 * entidades (lineas con Z, poligonos con hueco y multiparte, puntos con fechas, nulos y tildes, multipuntos, una capa en
 * grados) y GeoTIFF en UTM 17S (teselado con vistas generales y en tiras sin ellas), en grados y en PSAD56; la ortofoto
 * codifica el Este en el rojo y el Norte en el verde, y el DEM es h = 30 + 0,002 (E - 627000) + 5 sen((N - 9286000) / 150).
 * Se prueba:
 *   1. lo puro: la geodatabase contra lo que lee GDAL; los sistemas de coordenadas; las cotas del DEM (tambien bloque a
 *      bloque, para un DEM enorme sin vistas generales); servicios de ArcGIS (direcciones, Esri JSON); la entidad en un punto;
 *   2. el servidor: /api/gis/raster (por partes, en flujo, la firma de Autodesk recordada, sin sesion nada);
 *   3. el visor real en un navegador (Autodesk de mentira, modelo en UTM 17S): el Visor GIS en la barra, el suelo con el
 *      DEM y la ortofoto (cada vertice a su cota, cada pixel en su sitio), la geodatabase, el mapa 2D enlazado, la ficha al
 *      clic (elemento, entidad y punto), el corte por caja, las etiquetas, un servicio de ArcGIS de mentira, un .tif de Forma
 *      por partes, y "Coordenadas reales (GIS)" al federar.
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), os = require('os'), cp = require('child_process'), http = require('http');
let fallos = 0;
const ok = (c, m) => { if (c) console.log('  OK  ' + m); else { console.log('FALLO ' + m); fallos++; } };
const leer = (f) => fs.readFileSync(f, 'utf8');
const { declaracion } = require('./reporte-forma');
const DATOS = path.join(__dirname, 'pruebas-datos', 'gis');
const SALIDA = fs.existsSync('/mnt/user-data/outputs') ? '/mnt/user-data/outputs' : os.tmpdir();
const E0 = 627000, N0 = 9286000, hDem = (E, N) => 30 + 0.002 * (E - E0) + 5 * Math.sin((N - N0) / 150);

const app = leer('public/js/app.js'), gis = leer('public/js/gis.js'), vg = leer('public/js/visor-gis.js'), gdbJs = leer('public/js/gdb.js'), mod = leer('public/js/modulos.js');
const srv = leer('server.js'), html = leer('public/index.html'), inu = leer('public/js/interfaz-nueva.js');

console.log('--- 0. Donde esta cada cosa ---');
ok(fs.existsSync('public/vendor/geotiff.js') && fs.existsSync('public/vendor/geotiff-LICENSE') && fs.existsSync('public/vendor/leaflet/leaflet.js') && fs.existsSync('public/vendor/leaflet/leaflet.css') && fs.existsSync('public/vendor/leaflet/LICENSE'),
   'las bibliotecas, en el visor (sin internet de por medio) y con su licencia: geotiff.js (MIT) y Leaflet (BSD)');
ok(html.includes('<script src="js/visor-gis.js?v=545"></script>') && !html.includes('vendor/geotiff.js') && vg.includes("cargaLib('geotiff', 'vendor/geotiff.js?v=' + VER_LIB)") && vg.includes("cargaLib('leaflet', 'vendor/leaflet/leaflet.js?v=' + VER_LIB"),
   'index.html carga visor-gis.js; geotiff.js y Leaflet se bajan SOLO al usar el Visor GIS (no pesan en cada visor)');
ok(inu.includes("['Documentos Forma', 'Visor GIS', 'in-gis', 'izq']") && inu.includes("'in-gis': 'vgAlterna'") && inu.includes("['in-gis', 'gis']"),
   'interfaz nueva: "Visor GIS" en la barra izquierda (componente in-gis; aparece solo una vez y encendido, como Comparar versiones)');
ok(html.includes('<option value="gis">Coordenadas reales (GIS)</option>') && app.includes("if (forzado === 'gis')") && app.includes('function modoGis() {') && app.includes("if (modoGis() && models.length && opts && opts.globalOffset) p = viewer.loadDocumentNode(doc, node, opts);"),
   'Modelos en proyecto: "Coordenadas reales (GIS)" (cada modelo por sus coordenadas, sin acomodarlo a su gemelo)');
ok(gis.includes("const zv = typeof GIS.zVertice === 'function' ? GIS.zVertice(capa, e, n, p) : null;") && gis.includes("const enSuelo = typeof GIS.enSuelo === 'function' ? GIS.enSuelo(capa) : null;") && gis.includes("GIS.trasDibujo()") && gis.includes("GIS.trasCambio()"),
   'gis.js: con el Visor GIS activo, cada vertice a su cota y los rellenos en el terreno (sin el Visor GIS, como siempre)');
ok(mod.includes("'tif', 'tiff', 'zip'];") && mod.includes('VG.agregaRasterForma(g, g.hermanos || navMod.items)') && mod.includes('VG.agregaZipForma(g, buf)') && mod.includes('VG.abreGdbDeForma(navMod.items, nav.project'),
   'Archivos GIS (Forma): los .tif van al Visor GIS por partes; un .zip con .gdb, o una carpeta .gdb, se leen enteros');
ok(srv.includes("app.get('/api/gis/raster', requireAuth, async (req, res) => {") && srv.includes('async function gisFirma(req, project, item, ver, nueva) {'), 'el servidor: /api/gis/raster');

(async () => {
  console.log('--- 1. Lo puro ---');
  // ---- la geodatabase contra GDAL ----
  const G = require('./public/js/gdb.js');
  const ref = JSON.parse(leer(path.join(DATOS, 'proyecto-prueba-ref.json')));
  // (la geodatabase de prueba viaja comprimida: un solo archivo en el repositorio; se descomprime aqui, como la sacaria Windows)
  const gdbTmp = fs.mkdtempSync(path.join(os.tmpdir(), 'v424-gdb-'));
  const ex = cp.spawnSync('python3', ['-I', '-c', 'import zipfile,sys\nzipfile.ZipFile(sys.argv[1]).extractall(sys.argv[2])', path.join(DATOS, 'proyecto-prueba.gdb.zip'), gdbTmp]);
  const dir = path.join(gdbTmp, 'proyecto-prueba.gdb'), arch = {};
  for (const f of fs.readdirSync(dir)) arch['proyecto-prueba.gdb/' + f] = fs.readFileSync(path.join(dir, f));
  const r = G.gdbLee(arch);
  const wkt = (c) => {
    const n6 = (v) => String(Math.round(v * 1e6) / 1e6);
    const pt = (p) => p.map(n6).join(' ');
    const anillo = (a) => '(' + a.map(pt).join(', ') + ')';
    const z = c.conZ && c.geos.some(g => g.partes.some(pa => pa.some(p => p.length > 2))) ? ' Z' : '';
    return c.geos.map(g => g.tipo === 'punto' ? (g.partes.length > 1 ? 'MULTIPOINT' + z + ' (' + g.partes.map(pa => pt(pa[0])).join(', ') + ')' : 'POINT' + z + ' (' + pt(g.partes[0][0]) + ')')
      : g.tipo === 'linea' ? 'MULTILINESTRING' + z + ' (' + g.partes.map(anillo).join(', ') + ')' : 'POLY:' + g.partes.map(anillo).join(','));
  };
  const norm = (s) => String(s).replace(/MULTIPOLYGON\s*\(\(|\)\)\)|\(\(\(/g, '').replace(/[()\s,]+/g, ' ').trim();
  const cmp = [];
  for (const [nombre, R0] of Object.entries(ref)) {
    const c = r.capas.find(x => x.nombre === nombre);
    if (!c) { cmp.push(nombre + ': NO LEIDA'); continue; }
    const mios = wkt(c).map(norm), suyos = R0.wkt.map(w => norm(String(w).replace(/^\w+( Z)? /, '')));
    const coordsOk = mios.length === suyos.length && mios.every((m, i) => m.replace(/^\w+(:)?\s*/, '').replace(/^Z /, '').split(' ').map(Number).every((v, k) => Math.abs(v - Number(suyos[i].split(' ')[k])) < 1e-6));
    const valsOk = R0.campos.every((campo, k) => R0.valores[k].every((v, i) => {
      const mio = c.geos[i].attr[campo];
      if (v == null || v === 'NaT') return mio == null || mio === '';
      if (typeof v === 'number' || (typeof mio === 'number' && v !== '' && isFinite(Number(v)))) return Math.abs(Number(mio) - Number(v)) < 1e-4;
      if (/^\d{4}-\d\d-\d\d/.test(String(v))) return String(mio).slice(0, 10) === String(v).slice(0, 10);
      return String(mio) === String(v);
    }));
    cmp.push(nombre + ': ' + (coordsOk ? 'coordenadas' : 'COORDENADAS DISTINTAS') + ', ' + (valsOk ? 'atributos' : 'ATRIBUTOS DISTINTOS') + (c.n === R0.n ? '' : ', CANTIDAD ' + c.n + ' vs ' + R0.n));
  }
  ok(cmp.length === 5 && cmp.every(x => /: coordenadas, atributos$/.test(x)) && !r.omitidas.length,
     'la GEODATABASE (.gdb hecha por GDAL) leida en el navegador da lo mismo que GDAL: las 5 capas, cada coordenada (con Z) y cada atributo · ' + cmp.join(' | '));
  const ln = r.capas.find(c => c.nombre === 'EstructurasPropuestas_Ln'), py = r.capas.find(c => c.nombre === 'EstructurasPropuestas_Py'), pt = r.capas.find(c => c.nombre === 'Hitos_Pt'), pr = r.capas.find(c => c.nombre === 'Predios');
  ok(ln.grupo === 'PAQUETE_E1' && py.grupo === 'PAQUETE_E1' && pt.grupo === 'PAQUETE_E1' && pr.grupo === '' && ln.srs.epsg === 32717 && ln.srs.zona === 17 && ln.srs.sur && pr.srs.sistema === 'grados' &&
     py.geos[0].partes.length === 2 && py.geos[1].partes.length === 2 && pt.geos[2].attr.CODIGO === 'Ñandú áéíóú' && pt.geos[1].attr.NOTA === null && pt.geos[0].attr.VERIFICADO === '2026-10-19' && ln.geos[0].partes[0][1][2] === 32.25,
     '   por conjunto de entidades (PAQUETE_E1) y suelta (Predios, en grados); poligono con hueco y multiparte; Z de las lineas; tildes, nulos y fechas');
  const srs = [G.srsDeWkt('PROJCS["WGS_1984_UTM_Zone_18S",GEOGCS["GCS_WGS_1984"]]'), G.srsDeWkt('PROJCS["PSAD_1956_UTM_Zone_17S",GEOGCS["GCS_Provisional_S_American_1956"]]'),
    G.srsDeWkt('PROJCS["WGS_1984_Web_Mercator_Auxiliary_Sphere",GEOGCS["GCS_WGS_1984"]]'), G.srsDeWkt('PROJCS["SIRGAS_2000_UTM_Zone_19S",GEOGCS["GCS_SIRGAS_2000"]]')];
  ok(srs[0].sistema === 'utm' && srs[0].zona === 18 && srs[0].sur && srs[0].epsg === 32718 && srs[1].sistema === '?' && /PSAD56/.test(srs[1].aviso) && srs[2].sistema === 'webmerc' && srs[3].zona === 19 && /SIRGAS/.test(srs[3].aviso),
     '   sistemas de coordenadas de ArcGIS: UTM 18S, PSAD56 (se rechaza y se dice: su datum se corre), Web Mercator, SIRGAS 2000 (como WGS84, avisado)');
  { // un ZIP con la .gdb dentro (como sale del Explorador de Windows) se lee igual
    ok(ex.status === 0 && fs.readdirSync(dir).filter(f => /\.gdbtabl[ex]$/.test(f)).length === 24, '   (la .gdb de prueba, del .zip con que viaja: el mismo que se abre en el navegador)');
  }

  // ---- visor-gis.js en node (sus partes puras), con las cuentas UTM del visor (app.js y gis.js) ----
  globalThis.Worker = globalThis.Worker || function () {};
  globalThis.GeoTIFF = require('./public/vendor/geotiff.js');
  globalThis.R_MERC = 6378137;
  vm.runInThisContext(declaracion(app, 'utmALatLon') + '\n' + declaracion(gis, 'aUtm') + '\n' + declaracion(gis, 'webMercAGrados') + '\nglobalThis.utmALatLon = utmALatLon; globalThis.aUtm = aUtm; globalThis.webMercAGrados = webMercAGrados;');
  vm.runInThisContext(vg);
  const V = globalThis.VG, P = V._;
  const cl = (k) => P.crsDeClaves(k);
  const c1 = [cl({ ProjectedCSTypeGeoKey: 32717 }), cl({ ProjectedCSTypeGeoKey: 32718 }), cl({ ProjectedCSTypeGeoKey: 24877 }), cl({ GTModelTypeGeoKey: 2, GeographicTypeGeoKey: 4326 }),
    cl({ ProjectedCSTypeGeoKey: 3857 }), cl({ ProjectedCSTypeGeoKey: 31978 }), cl({ ProjectedCSTypeGeoKey: 32767, GTCitationGeoKey: 'WGS_1984_UTM_Zone_19S' }), cl({})];
  ok(c1[0].tipo === 'utm' && c1[0].zona === 17 && c1[0].sur && c1[1].zona === 18 && c1[2].tipo === '?' && /PSAD56/.test(c1[2].aviso) && c1[3].tipo === 'grados' && c1[4].tipo === 'webmerc' &&
     c1[5].tipo === 'utm' && c1[5].zona === 18 && c1[5].sur && /SIRGAS/.test(c1[5].aviso) && c1[6].zona === 19 && c1[7].tipo === '?' && /eligelo/.test(c1[7].aviso),
     'el sistema de un GeoTIFF por sus claves: UTM 17S/18S, PSAD56 (rechazado: "reproyectalo a WGS84"), grados, Web Mercator, SIRGAS 2000 18S, citas de ArcGIS; sin datos se pide elegirlo');
  const abre = async (f) => { const t = await P.abreTiff({ tipo: 'bytes', buf: fs.readFileSync(path.join(DATOS, f)).buffer.slice(0) }); const r0 = { nombre: f, tiff: t.tiff, ovr: null }; await P.describeRaster(r0); return r0; };
  const puntos = [[E0 - 400, N0 - 300], [E0 - 10.3, N0 + 7.7], [E0 + 250.5, N0 + 120.25], [E0 + 470, N0 + 350], [E0 + 3, N0 - 199]];
  const errMax = (c) => Math.max(...puntos.map((p, i) => Math.abs(c[i] - hDem(p[0], p[1]))));
  const dTes = await abre('dem-utm17s.tif'), dTir = await abre('dem-utm17s-tiras.tif'), d4326 = await abre('dem-4326.tif'), dPsad = await abre('dem-psad56.tif'), oJpg = await abre('orto-jpeg.tif'), oUtm = await abre('orto-utm17s.tif');
  const eT = errMax(await P.cotasDe(dTes, puntos, 0)), eTir = errMax(await P.cotasDe(dTir, puntos, 0)), e4 = errMax(await P.cotasDe(d4326, puntos, 0));
  const lejos = await P.cotasDe(dTes, puntos, 16), eLejos = errMax(lejos);
  const fuera = await P.cotasDe(dTes, [[E0 + 900, N0], [E0 - 499, N0 + 399]], 0);
  ok(dTes.rol === 'terreno' && dTes.niveles.length === 4 && dTes.crs.zona === 17 && dTir.niveles.length === 1 && eT < 0.02 && eTir < 0.02 && e4 < 0.3 && eLejos < 1.5 && isNaN(fuera[0]) && isNaN(fuera[1]),
     'las COTAS del DEM en cualquier punto (UTM de la sesion): teselado con vistas generales (error ' + eT.toFixed(3) + ' m), en tiras sin ellas (' + eTir.toFixed(3) + ' m), en grados (' + e4.toFixed(3) + ' m), de lejos con su vista general (' + eLejos.toFixed(2) +
     ' m); fuera del DEM o en su "sin dato": sin cota');
  ok(dPsad.crs.tipo === '?' && /PSAD56/.test(dPsad.crs.aviso) && oJpg.rol === 'imagen' && oUtm.rol === 'imagen' && oUtm.bandas === 4 && oUtm.niveles.length === 5,
     '   el PSAD56 se dice (no se dibuja corrido); las ortofotos (RGB con transparencia, y JPEG) son imagen, con sus 4 vistas generales');
  { // un DEM ENORME sin vistas generales (40.000 x 40.000): las cotas se leen bloque a bloque, solo donde caen los puntos
    let lecturas = 0;
    const img = { getTileWidth: () => 512, getTileHeight: () => 512, readRasters: async ({ window: w }) => { lecturas++; const [x0, y0, x1, y1] = w, out = new Float32Array((x1 - x0) * (y1 - y0)); for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) out[(y - y0) * (x1 - x0) + (x - x0)] = hDem(500000 + (x + 0.5) * 0.25, 9300000 - (y + 0.5) * 0.25); return out; } };
    const enorme = { crs: { tipo: 'utm', zona: 17, sur: true }, x0: 500000, y0: 9300000, rx: 0.25, ry: 0.25, ancho: 40000, alto: 40000, nodata: null, niveles: [{ img, w: 40000, h: 40000, f: 1 }] };
    const pts = [[500010, 9299990], [500011, 9299991], [505000.3, 9295000.7], [509999, 9290001]];
    const c = await P.cotasDe(enorme, pts, 0), err = Math.max(...pts.map((p, i) => Math.abs(c[i] - hDem(p[0], p[1]))));
    const antes = lecturas; await P.cotasDe(enorme, pts.slice().reverse(), 0);
    ok(err < 0.01 && antes === 3 && lecturas === antes, 'un DEM enorme (40.000 x 40.000 px) SIN vistas generales: las cotas salen leyendo solo los ' + antes + ' bloques donde caen los puntos (y no se vuelven a leer), error ' + err.toFixed(4) + ' m');
  }
  // ---- ArcGIS Online / Portal ----
  const u = [V.claseUrlArcgis('https://services.arcgis.com/ab/arcgis/rest/services/Diques/FeatureServer/0'), V.claseUrlArcgis('https://www.arcgis.com/home/item.html?id=0123456789abcdef0123456789abcdef'),
    V.claseUrlArcgis('https://anin.maps.arcgis.com/home/webscene/viewer.html?webscene=0123456789abcdef0123456789abcdef'), V.claseUrlArcgis('https://gis.anin.gob.pe/portal/home/item.html?id=0123456789abcdef0123456789abcdef'),
    V.claseUrlArcgis('https://tiles.arcgis.com/x/arcgis/rest/services/Orto/MapServer'), V.claseUrlArcgis('https://experience.arcgis.com/experience/eb80a37043a643aab049d0b4b0aeea86/'), V.claseUrlArcgis('no es una url')];
  ok(u[0].clase === 'servicio' && u[0].capa === 0 && /FeatureServer$/.test(u[0].url) && u[1].clase === 'item' && u[1].portal === 'https://www.arcgis.com/sharing/rest' && u[2].portal === 'https://anin.maps.arcgis.com/sharing/rest' &&
     u[3].portal === 'https://gis.anin.gob.pe/portal/sharing/rest' && u[4].clase === 'servicio' && u[4].capa === null && u[5].clase === 'experiencia' && u[6] === null,
     'ArcGIS: un servicio (FeatureServer/0, MapServer), un elemento de ArcGIS Online, de una organizacion o de un Portal propio; una Experience se explica (no es un dato)');
  const ej = V.esriJsonAGeos({ features: [{ geometry: { x: -79.8, y: -6.4 }, attributes: { a: 1 } }, { geometry: { paths: [[[-79.8, -6.4], [-79.7, -6.3]]] }, attributes: {} }, { geometry: { rings: [[[0, 0], [1, 0], [1, 1], [0, 0]]] }, attributes: {} }, { geometry: { points: [[1, 2], [3, 4]] }, attributes: {} }] });
  ok(ej.map(g => g.tipo).join() === 'punto,linea,poligono,punto,punto', '   Esri JSON (servidores sin GeoJSON): puntos, lineas, poligonos, multipuntos');
  // ---- la entidad en un punto (ficha) ----
  globalThis.GIS = { capas: [] };
  const capa = (nombre, sistema, geos, extra) => Object.assign({ nombre, sistema, geos, visible: true, color: '#c00' }, extra || {});
  GIS.capas.push(capa('Pol', 'utm', [{ tipo: 'poligono', partes: [[[E0 - 50, N0 - 50], [E0 + 50, N0 - 50], [E0 + 50, N0 + 50], [E0 - 50, N0 + 50], [E0 - 50, N0 - 50]], [[E0 - 10, N0 - 10], [E0 + 10, N0 - 10], [E0 + 10, N0 + 10], [E0 - 10, N0 + 10], [E0 - 10, N0 - 10]]], attr: { n: 'poza' } }]));
  GIS.capas.push(capa('Lin', 'utm', [{ tipo: 'linea', partes: [[[E0 - 100, N0 + 30], [E0 + 100, N0 + 30]]], attr: { n: 'dique' } }]));
  GIS.capas.push(capa('Pto', 'grados', [{ tipo: 'punto', partes: [[[P.aLL({ tipo: 'utm', zona: 17, sur: true }, E0 + 30, N0 + 30.5).lon, P.aLL({ tipo: 'utm', zona: 17, sur: true }, E0 + 30, N0 + 30.5).lat]]], attr: { n: 'hito' } }]));
  const en = (e, n, tol) => { const ll = P.aLL({ tipo: 'utm', zona: 17, sur: true }, e, n); const h = V.entidadEn(ll.lat, ll.lon, tol || 2); return h ? h.g.attr.n : '-'; };
  const fe = [en(E0 + 30, N0 - 30), en(E0, N0), en(E0 - 80, N0 + 31), en(E0 + 30.3, N0 + 30.4), en(E0 + 300, N0)];
  ok(fe.join() === 'poza,-,dique,hito,-', 'la FICHA al clic: el poligono (no su hueco), la linea a 1 m, el punto antes que la linea, y nada fuera · ' + fe.join(', '));
  // ---- (revision) CURVAS de verdad: ejes de carretera y pozos con arcos (geodatabase escrita por GDAL con curvas) ----
  {
    const tc = fs.mkdtempSync(path.join(os.tmpdir(), 'v424-curvas-'));
    cp.spawnSync('python3', ['-I', '-c', 'import zipfile,sys\nzipfile.ZipFile(sys.argv[1]).extractall(sys.argv[2])', path.join(DATOS, 'curvas.gdb.zip'), tc]);
    const dc = path.join(tc, 'curvas.gdb'), ac = {}; for (const f of fs.readdirSync(dc)) ac[f] = fs.readFileSync(path.join(dc, f));
    const rc = G.gdbLee(ac), eje = rc.capas.find(c => c.nombre === 'Eje_Curvas'), poz = rc.capas.find(c => c.nombre === 'Pozos_Curvos');
    const enCirculo = (pts, cx, cy, r) => pts.every(p => Math.abs(Math.hypot(p[0] - cx, p[1] - cy) - r) < 0.01);
    const angs = (pts, cx, cy) => pts.map(p => Math.atan2(p[1] - cy, p[0] - cx) * 180 / Math.PI);
    const a1 = eje.geos[0].partes[0], g1 = angs(a1, E0, N0), crece = (g) => g.every((v, i) => !i || v > g[i - 1]);
    const a2 = eje.geos[1].partes[0], arco2 = a2.slice(1, -1), g2 = angs(arco2.slice(1, -1), E0 - 200, N0 - 100);
    const c3 = poz.geos[0].partes[0];
    ok(eje.conCurvas === 2 && a1.length > 40 && enCirculo(a1, E0, N0, 100) && crece(g1) && Math.abs(g1[0]) < 0.01 && Math.abs(g1[g1.length - 1] - 90) < 0.01 &&
       a2[0][0] === E0 - 300 && a2[1][0] === E0 - 200 && enCirculo(arco2, E0 - 200, N0 - 100, 100) && crece(g2) && g2[0] > -90 && g2[g2.length - 1] < 0 && a2[a2.length - 1][1] === N0 + 50 &&
       c3.length > 100 && enCirculo(c3, E0 + 200, N0, 30),
       '(revision) CURVAS: el arco de un eje (100 m de radio, 0 a 90 grados) sale en ' + a1.length + ' puntos sobre su circunferencia, no recto; recta + curva + recta; un pozo circular (' + c3.length + ' puntos)');
    const A = [E0 + 100, N0], Bq = [E0, N0 + 100], ccw = G.densificaArco(A, Bq, E0, N0, 0x8), cw = G.densificaArco(A, Bq, E0, N0, 0);
    const gc = angs(ccw, E0, N0), gw = angs(cw, E0, N0);
    ok(enCirculo(ccw, E0, N0, 100) && gc[0] > 0 && gc[gc.length - 1] < 90 && enCirculo(cw, E0, N0, 100) && gw[0] < 0 && gw.some(v => v < -170 || v > 170) && cw.length > 2.5 * ccw.length,
       '   un arco guardado por su CENTRO (como ArcGIS): antihorario, el corto; horario, el largo (' + ccw.length + ' y ' + cw.length + ' puntos)');
    const ped2 = [], r3 = await G.gdbLeePorPartes({ nombres: fs.readdirSync(dc), lee: async (n) => { ped2.push(n); return fs.readFileSync(path.join(dc, n)); } });
    const nTablas = fs.readdirSync(dc).filter(n => /\.gdbtabl[ex]$/.test(n)).length;
    ok(r3.capas.length === 2 && ped2.length === 8 && !r3.omitidas.length && !ped2.some(n => /0000000[bc]\./.test(n)),
       '   (revision) por partes, solo las CLASES DE ENTIDADES (lo dice GDB_Items): una tabla de atributos (Propietarios) y la de fotos adjuntas ni se bajan (' + ped2.length + ' de ' + nTablas + ' archivos)');
    // la version 4 del indice de filas (OBJECTID de 64 bits: ArcGIS Pro 3.2)
    const tam = 5, buf = Buffer.alloc(16 + 1024 * tam + 20); buf.writeUInt32LE(4, 0); buf.writeUInt32LE(1, 4); buf.writeUInt32LE(0, 8); buf.writeUInt32LE(tam, 12);
    for (let i = 0; i < 3; i++) buf.writeUIntLE(40 + i * 100, 16 + i * tam, tam);
    const tr = 16 + 1024 * tam; buf.writeBigUInt64LE(3n, tr); buf.writeUInt32LE(0, tr + 8);
    const v4 = G.leeTablx(new Uint8Array(buf)); buf.writeUInt32LE(32842, tr + 8); let v4b = ''; try { G.leeTablx(new Uint8Array(buf)); } catch (e) { v4b = e.message; }
    ok(v4.join() === '40,140,240' && /64 bits/.test(v4b), '   (revision) tablas de ArcGIS Pro 3.2 con OBJECTID de 64 bits: sus filas se leen; con paginas salteadas se dice (no se leen vacias)');
  }
  {
    const pedidos = [];
    const r2 = await G.gdbLeePorPartes({ nombres: fs.readdirSync(dir), lee: async (n) => { pedidos.push(n); return fs.readFileSync(path.join(dir, n)); }, tam: (n) => /a0000000b\./.test(n) ? 3e9 : fs.statSync(path.join(dir, n)).size });
    ok(r2.capas.length === 4 && r2.omitidas.some(o => o.nombre === 'Hitos_Pt' && /\d{4} MB/.test(o.motivo)) && !pedidos.some(n => /a0000000b\./.test(n)) && pedidos.length === 12,
       '(revision) la geodatabase se lee POR PARTES: solo el catalogo y las tablas de las capas (' + pedidos.length + ' archivos de ' + fs.readdirSync(dir).length + '); una tabla enorme no se baja: se dice (' + (r2.omitidas[0] || {}).motivo + ')');
  }
  {
    const dP = await abre('dem-punto.tif');
    const cP = await P.cotasDe(dP, puntos, 0), errP = Math.max(...puntos.map((p, i) => Math.abs(cP[i] - hDem(p[0], p[1]))));
    ok(dP.pixelPunto && dP.x0 === E0 - 500 && dP.y0 === N0 + 400 && errP < 0.01, '(revision) un DEM "pixel es punto" (como los SRTM) no se corre medio pixel: error ' + errP.toFixed(4) + ' m');
    const oM = await abre('orto-jpeg-mascara.tif');
    ok(oM.niveles.length === 3 && oM.niveles.every(n => n.mascara && n.mascara.w === n.w), '   una ortofoto JPEG con su mascara interna (sin bordes negros): la mascara de cada nivel');
  }
  {
    const conf = new Set(['gis.anin.gob.pe']);
    const t = [P.tokenPara('https://services3.arcgis.com/abc/arcgis/rest/services/X/FeatureServer', 'TK', conf), P.tokenPara('https://gis.anin.gob.pe/server/rest/services/Y/MapServer', 'TK', conf),
      P.tokenPara('https://otro.ejemplo.com/arcgis/rest/services/Z/MapServer', 'TK', conf), P.tokenPara('https://arcgis.com.malo.net/x', 'TK', conf)];
    ok(t.join() === 'TK,TK,,', '(revision) el token de ArcGIS solo viaja a ArcGIS Online y a los servidores del portal, nunca a uno ajeno de un mapa web');
  }

  console.log('--- 2. El servidor: /api/gis/raster ---');
  const { VISOR_FALSO, threeMin, b64 } = require('./pruebas-datos/autodesk-de-mentira');
  const demBuf = fs.readFileSync(path.join(DATOS, 'dem-utm17s.tif')), ortoBuf = fs.readFileSync(path.join(DATOS, 'orto-utm17s.tif'));
  const S3 = { pedidos: 0, sinRango: 0, mayor: 0, firmas: 0, tip: 0, versiones: 0, caducaHasta: 0, bytes: 0, version: 1 };
  const aps = http.createServer((req, res) => {
    const [ruta, q] = req.url.split('?'), u = decodeURIComponent(ruta);
    const j = (c, x) => { res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(x)); };
    const mt = /^\/data\/v1\/projects\/b\.p1\/items\/urn:adsk\.wipprod:dm\.lineage:(DEM1|ORTO1|CHICO1)\/tip$/.exec(u);
    const obj = (k, ver) => (k === 'DEM1' && +ver === 2) ? 'dem2.tif' : { DEM1: 'dem.tif', ORTO1: 'orto.tif', CHICO1: 'chico.tif' }[k];   // (la version 2 del DEM: otro archivo)
    if (mt) { S3.tip++; return j(200, { data: { id: 'urn:adsk.wipprod:fs.file:vf.' + mt[1] + '?version=' + S3.version, relationships: { storage: { data: { id: 'urn:adsk.objects:os.object:cubo/' + obj(mt[1], S3.version) } } } } }); }
    const mv = /^\/data\/v1\/projects\/b\.p1\/versions\/urn:adsk\.wipprod:fs\.file:vf\.(DEM1|ORTO1|CHICO1)\?version=(\d+)$/.exec(u);
    if (mv) { S3.versiones++; return j(200, { data: { id: 'urn:adsk.wipprod:fs.file:vf.' + mv[1] + '?version=' + mv[2], relationships: { storage: { data: { id: 'urn:adsk.objects:os.object:cubo/' + obj(mv[1], mv[2]) } } } } }); }
    const mf = /^\/oss\/v2\/buckets\/cubo\/objects\/(dem|dem2|orto|chico)\.tif\/signeds3download$/.exec(u);
    if (mf) { S3.firmas++; return j(200, { url: 'http://127.0.0.1:' + aps.address().port + '/s3/' + mf[1] + '.tif?firma=' + S3.firmas }); }
    const ms = /^\/s3\/(dem|dem2|orto|chico)\.tif$/.exec(u);
    if (ms) {
      S3.pedidos++;
      if (S3.caducaHasta && +((/firma=(\d+)/.exec(q || '') || [])[1] || 0) <= S3.caducaHasta) { res.writeHead(403, { 'Content-Type': 'application/xml' }); return res.end('<Error>Request has expired</Error>'); }
      const buf = ms[1] === 'orto' || ms[1] === 'dem2' ? ortoBuf : demBuf;
      const m = /^bytes=(\d+)-(\d+)$/.exec(req.headers.range || '');
      if (!m || ms[1] === 'chico') { S3.sinRango++; res.writeHead(200, { 'Content-Type': 'image/tiff', 'Content-Length': buf.length }); return res.end(buf); }   // (chico: un origen que no entrega por partes)
      const a = +m[1], b = Math.min(+m[2], buf.length - 1);
      if (a >= buf.length) { res.writeHead(416, {}); return res.end(); }
      const t = buf.subarray(a, b + 1); S3.mayor = Math.max(S3.mayor, t.length); S3.bytes += t.length;
      res.writeHead(206, { 'Content-Type': 'image/tiff', 'Content-Range': 'bytes ' + a + '-' + b + '/' + buf.length, 'Content-Length': t.length }); return res.end(t);
    }
    if (u === '/control') { const r0 = Object.assign({}, S3); if (/reinicia/.test(q || '')) Object.assign(S3, { pedidos: 0, sinRango: 0, mayor: 0, bytes: 0 }); return j(200, r0); }
    j(404, { errors: [{ detail: 'no existe en el APS de mentira' }] });
  });
  await new Promise(r0 => aps.listen(0, '127.0.0.1', r0));
  const datos = fs.mkdtempSync(path.join(os.tmpdir(), 'v424-')), puerto = 43700 + Math.floor(Math.random() * 90), B = 'http://127.0.0.1:' + puerto;
  const env = Object.assign({}, process.env, { PORT: String(puerto), DATOS_DIR: datos, HORA_CIERRE: '24', HORA_APERTURA: '0', ADMIN_USER: 'admin', ADMIN_PASS: 'clave-de-prueba', PRUEBA_SESION: '1',
    APS_API_BASE: 'http://127.0.0.1:' + aps.address().port, VISITANTE_USUARIO: 'visita.prueba', VISITANTE_CLAVE: 'ClaveVisita123', LMV_VERSION: '7.99' });
  delete env.GH_TOKEN; delete env.GH_REPO; delete env.DATOS_CLAVE; delete env.VISOR_ACCESO; delete env.GEMINI_API_KEY; delete env.GROQ_API_KEY; delete env.ANTHROPIC_API_KEY;
  const envoltorio = path.join(process.cwd(), '_srv-prueba-v424.js');
  fs.writeFileSync(envoltorio, srv.replace("const API_BASE = 'https://developer.api.autodesk.com';", "const API_BASE = process.env.APS_API_BASE || 'https://developer.api.autodesk.com';"));
  const proc = cp.spawn(process.execPath, [envoltorio], { env, cwd: process.cwd() }); let log = ''; proc.stdout.on('data', t => { log += t; }); proc.stderr.on('data', t => { log += t; });
  const pide = (r, metodo, cuerpo, cookie, cab) => new Promise((resv) => { const q = http.request({ host: '127.0.0.1', port: puerto, path: r, method: metodo || 'GET', timeout: 30000, headers: Object.assign({ 'Content-Type': 'application/json' }, cookie ? { Cookie: cookie } : {}, cab || {}) },
    (x) => { const t = []; x.on('data', d => t.push(d)); x.on('end', () => { const b = Buffer.concat(t); let jj = null; try { jj = JSON.parse(b.toString('utf8')); } catch (e) {} resv({ status: x.statusCode, j: jj, b, h: x.headers, cookie: (x.headers['set-cookie'] || []).map(c => c.split(';')[0]).join('; ') }); }); });
    q.on('error', () => resv({ status: 0, b: Buffer.alloc(0), h: {} })); q.on('timeout', () => { q.destroy(); resv({ status: 0, b: Buffer.alloc(0), h: {} }); }); q.end(cuerpo ? JSON.stringify(cuerpo) : undefined); });
  let listo = false; for (let i = 0; i < 80 && !listo; i++) { await new Promise(r0 => setTimeout(r0, 400)); listo = (await pide('/acceso')).status === 200; }
  ok(listo, 'el servidor arranca'); if (!listo) console.log(log.slice(-1500));
  const rr = (item) => '/api/gis/raster?project=b.p1&item=' + encodeURIComponent('urn:adsk.wipprod:dm.lineage:' + item);
  let ck = (await pide('/api/acceso/admin', 'POST', { usuario: 'admin', clave: 'clave-de-prueba' })).cookie;
  const sinAut = await pide(rr('DEM1'), 'GET', null, ck, { Range: 'bytes=0-99' });
  const s0 = await pide('/api/__prueba/sesion-autodesk', 'POST', { token: 'tk-a', nombre: 'Erick' }, ck); if (s0.cookie) ck = s0.cookie;
  const nadie = await pide(rr('DEM1'), 'GET', null, null, { Range: 'bytes=0-99' });
  const malo = await pide('/api/gis/raster?project=b.p1&item=..%2F..%2Fetc', 'GET', null, ck, { Range: 'bytes=0-99' }), malo2 = await pide('/api/gis/raster?project=b%2Fp1&item=' + encodeURIComponent('urn:adsk.wipprod:dm.lineage:DEM1'), 'GET', null, ck, { Range: 'bytes=0-99' });
  const sinRango = await pide(rr('DEM1'), 'GET', null, ck), grande = await pide(rr('DEM1'), 'GET', null, ck, { Range: 'bytes=0-' + (8 * 1048576) });
  const p1 = await pide(rr('DEM1'), 'GET', null, ck, { Range: 'bytes=0-1023' }), p2 = await pide(rr('DEM1'), 'GET', null, ck, { Range: 'bytes=50000-69999' });
  const tip1 = S3.tip, firmas1 = S3.firmas;
  S3.caducaHasta = S3.firmas; const p3 = await pide(rr('DEM1'), 'GET', null, ck, { Range: 'bytes=100-199' }); S3.caducaHasta = 0; const firmas3 = S3.firmas;
  const fueraArch = await pide(rr('DEM1'), 'GET', null, ck, { Range: 'bytes=' + (demBuf.length + 10) + '-' + (demBuf.length + 20) });
  const chico = await pide(rr('CHICO1'), 'GET', null, ck, { Range: 'bytes=1000-1999' });
  // (revision) una version nueva en Forma a media lectura: quien la abrio sigue leyendo SU version (la manda en cada pedido)
  const v1 = p1.h['x-version-forma'] || '';
  S3.version = 2; S3.caducaHasta = S3.firmas;
  const sigue = await pide(rr('DEM1') + '&v=' + encodeURIComponent(v1), 'GET', null, ck, { Range: 'bytes=0-99' });
  const nueva = await pide(rr('DEM1'), 'GET', null, ck, { Range: 'bytes=0-99' });
  S3.caducaHasta = 0; S3.version = 1;
  const malaV = await pide(rr('DEM1') + '&v=' + encodeURIComponent('../../x'), 'GET', null, ck, { Range: 'bytes=0-99' });
  const cv = (await pide('/api/acceso/entrar', 'POST', { codigo: 'visita.prueba', clave: 'ClaveVisita123', tipo: 'visitante' })).cookie;
  const sv0 = await pide('/api/__prueba/sesion-autodesk', 'POST', { token: 'tk-v', nombre: 'Visitante' }, cv);
  const visita = await pide(rr('DEM1'), 'GET', null, sv0.cookie || cv, { Range: 'bytes=0-99' });
  ok([sinAut.status, nadie.status].every(x => x === 401) && malo.status === 400 && malo2.status === 400 && sinRango.status === 416 && grande.status === 416,
     'sin sesion de Autodesk o sin entrar: 401 (' + sinAut.status + ', ' + nadie.status + '); un archivo o proyecto raro: 400; sin rango o de 8 MB o mas: 416 (siempre por partes)');
  ok(p1.status === 206 && p1.b.equals(demBuf.subarray(0, 1024)) && p1.h['content-range'] === 'bytes 0-1023/' + demBuf.length && p2.status === 206 && p2.b.equals(demBuf.subarray(50000, 70000)) && tip1 === 1 && firmas1 === 1,
     'cada parte, exacta y con el tamano del archivo; la direccion firmada de Autodesk se pide UNA vez y se recuerda (' + tip1 + ' consulta, ' + firmas1 + ' firma para 2 partes)');
  ok(p3.status === 206 && p3.b.equals(demBuf.subarray(100, 200)) && firmas3 === 2 && fueraArch.status === 416 && chico.status === 206 && chico.b.equals(demBuf.subarray(1000, 2000)) && chico.h['content-range'] === 'bytes 1000-1999/' + demBuf.length,
     '   vencida la firma, se pide otra sola (' + firmas3 + ' firmas); fuera del archivo: 416; un origen que no entrega por partes (archivo chico): se corta en el servidor lo pedido (' + chico.status + ')');
  ok(v1 === 'urn:adsk.wipprod:fs.file:vf.DEM1?version=1' && sigue.status === 206 && sigue.b.equals(demBuf.subarray(0, 100)) && sigue.h['x-version-forma'] === v1 && S3.versiones >= 1 &&
     nueva.status === 206 && nueva.b.equals(ortoBuf.subarray(0, 100)) && /version=2$/.test(nueva.h['x-version-forma'] || '') && malaV.status === 400 && visita.status === 403,
     '   (revision) si en Forma suben una version nueva a media lectura, quien la abrio sigue leyendo SU version (la manda en cada pedido: nunca partes de otro archivo, aunque el servidor se reinicie); lo que se abre despues, la nueva; un visitante: ' + visita.status);

  console.log('--- 3. El visor real en un navegador ---');
  const tres = threeMin();
  if (!tres) { console.log('FALTA three.js r71 para la biblioteca de mentira (sin red a npm)'); fallos++; }
  if (listo && tres && !process.env.SIN_NAVEGADOR_V424) {
    const libRuta = path.join(datos, 'viewer3D.min.js'); fs.writeFileSync(libRuta, tres + '\n;\n' + VISOR_FALSO);
    // dos modelos de una quebrada (en coordenadas UTM: globalOffset en E0, N0, 30 msnm): el dique por el eje de la linea de la
    // geodatabase y la poza de disipacion; cada elemento con su caja y sus propiedades (como un RVT exportado)
    const dique = [], poza = [];
    for (let i = 0; i < 8; i++) { const x0 = -40 + i * 10, y0 = -10 + i * 1.25; dique.push({ ext: 'd' + i, nombre: 'Muro de encauzamiento [' + (1001 + i) + ']', cat: 'Muros', fam: 'Muro basico', tip: 'Concreto f\'c=280 - 40 cm', nivel: 'Nivel 1', caja: [x0, y0 - 0.2, -1.5, x0 + 10, y0 + 0.2, 3.5], color: 0x9aa7b4, props: [['Marca', 'DQ-' + (i + 1)], ['Progresiva', '0+' + String(250 + i * 10).padStart(3, '0')]] }); }
    poza.push({ ext: 'p0', nombre: 'Losa de fondo [2001]', cat: 'Suelos estructurales', fam: 'Losa', tip: 'Losa 30 cm', nivel: 'Nivel 1', caja: [-58, -28, -2.3, 58, 28, -2], color: 0xc9b38a, props: [['Marca', 'PZ-L1']] });
    for (const [k, c] of [[0, [-60, -30, -2.3, -58, 30, 1.5]], [1, [58, -30, -2.3, 60, 30, 1.5]], [2, [-60, -30, -2.3, 60, -28, 1.5]], [3, [-60, 28, -2.3, 60, 30, 1.5]]]) poza.push({ ext: 'pm' + k, nombre: 'Muro de poza [' + (2002 + k) + ']', cat: 'Muros', fam: 'Muro basico', tip: 'Concreto 25 cm', nivel: 'Nivel 1', caja: c, color: 0xb59a6a, props: [['Marca', 'PZ-M' + (k + 1)]] });
    const opc = { utm: { x: E0, y: N0, z: 30 }, eventosCamara: true, proyecta: true, descargaAlCargar: true, edificio: true, dibujaTodos: true, modelosPrueba: [{ clave: 'vf.FEDA', nombre: 'QLL-HID-FED.nwd', elementos: dique }, { clave: 'vf.FEDB', nombre: 'QLL-EST-FED.nwd', elementos: poza }] };
    const doc = (k, n) => ({ id: 'urn:adsk.wipprod:dm.lineage:' + k, name: n, urn: b64('urn:adsk.wipprod:fs.file:vf.' + k + '?version=1'), project: '100030-QUEBRADA LA LECHE', proj: 'b.p1' });
    const ses = JSON.stringify({ project: '100030-QUEBRADA LA LECHE', docs: [doc('FEDA', 'QLL-HID-FED.nwd'), doc('FEDB', 'QLL-EST-FED.nwd')], nav: { hub: 'b.h1', project: 'b.p1', projectName: '100030-QUEBRADA LA LECHE' }, modoFed: 'gis', modoFedPropio: 'gis' });
    const zipGdb = path.join(DATOS, 'proyecto-prueba.gdb.zip');
    const gdb64 = {}; for (const f of fs.readdirSync(dir)) gdb64[f] = fs.readFileSync(path.join(dir, f)).toString('base64');
    fs.writeFileSync(path.join(datos, 'conf.json'), JSON.stringify({ B, LIB: libRuta, OPC: opc, SES: ses, SAL: SALIDA, DEM: path.join(DATOS, 'dem-utm17s.tif'), ORTO: path.join(DATOS, 'orto-utm17s.tif'), MASCARA: path.join(DATOS, 'orto-jpeg-mascara.tif'), GDB: dir, ZIP: zipGdb, GDB64: gdb64,
      APS: 'http://127.0.0.1:' + aps.address().port, E0, N0 }));
    fs.writeFileSync(path.join(datos, 'v.py'), String.raw`from playwright.sync_api import sync_playwright
import json,sys,time,zlib,struct,re
import numpy as np
from rasterio.io import MemoryFile
from rasterio.transform import from_bounds
from rasterio.warp import transform as wt
C=json.load(open(sys.argv[1])); B=C["B"]; LIB=open(C["LIB"]).read(); SAL=C["SAL"]; E0=C["E0"]; N0=C["N0"]
R={"err":[],"dialogos":[],"pedidos":{"esri":0,"tile":0,"srv":[]}}
def png(r,g,b):
  raw=b''.join(b'\x00'+bytes([r,g,b])*256 for _ in range(256))
  def ch(t,d): return struct.pack('>I',len(d))+t+d+struct.pack('>I',zlib.crc32(t+d)&0xffffffff)
  return b'\x89PNG\r\n\x1a\n'+ch(b'IHDR',struct.pack('>IIBBBBB',256,256,8,2,0,0,0))+ch(b'IDAT',zlib.compress(raw))+ch(b'IEND',b'')
VERDE=png(40,90,40); MAGENTA=png(255,0,255)
CORS={"Access-Control-Allow-Origin":"*"}
def h_dem(E,N): return 30+0.002*(E-E0)+5*np.sin((N-N0)/150.0)
def tiff_elev(bbox,n,sr):
  # como un ImageServer con adjustAspectRatio=false: la caja pedida, n x n pixeles, cada uno con la cota de su centro
  o,s,e,nn=bbox
  xs=o+(np.arange(n)+0.5)*(e-o)/n; ys=nn-(np.arange(n)+0.5)*(nn-s)/n
  X,Y=np.meshgrid(xs,ys)
  E,N=wt('EPSG:'+sr,'EPSG:32717',X.ravel().tolist(),Y.ravel().tolist())
  H=h_dem(np.array(E),np.array(N)).reshape(n,n).astype('float32')
  with MemoryFile() as mf:
    with mf.open(driver='GTiff',width=n,height=n,count=1,dtype='float32',crs='EPSG:'+sr,transform=from_bounds(o,s,e,nn,n,n)) as d: d.write(H,1)
    return mf.read()
QUEB={"type":"FeatureCollection","features":[{"type":"Feature","properties":{"NOMBRE":"Quebrada "+str(i),"CAUDAL_M3S":10.5*i},"geometry":{"type":"LineString","coordinates":c}} for i,c in enumerate([
  [[-79.8370,-6.4570],[-79.8340,-6.4580]],[[-79.8360,-6.4550],[-79.8330,-6.4560]],[[-79.8380,-6.4590],[-79.8350,-6.4600]]],1)]}
def arcgis(rt):
  u=rt.request.url; R["pedidos"]["srv"].append(re.sub(r'\?.*','',u.replace('https://services.arcgis.com/fake/arcgis/rest/services/','')))
  j=lambda x: rt.fulfill(status=200,content_type="application/json",headers=CORS,body=json.dumps(x))
  if '/Quebradas/FeatureServer/0/query' in u:
    off=int(re.search(r'resultOffset=(\d+)',u).group(1)); fs=QUEB["features"][off:off+2]
    return j({"type":"FeatureCollection","features":fs,"properties":{"exceededTransferLimit":off+2<len(QUEB["features"])}})
  if '/Quebradas/FeatureServer/0?' in u: return j({"type":"Feature Layer","id":0,"name":"Quebradas","geometryType":"esriGeometryPolyline","maxRecordCount":2,"supportedQueryFormats":"JSON, geoJSON, PBF","drawingInfo":{"renderer":{"symbol":{"color":[0,92,230,255]}}}})
  if '/Orto/MapServer/tile/' in u: return rt.fulfill(status=200,content_type="image/png",headers=CORS,body=MAGENTA)
  if '/Orto/MapServer?' in u: return j({"documentInfo":{"Title":"Orto vuelo 2026"},"singleFusedMapCache":True,"tileInfo":{"rows":256,"cols":256,"origin":{"x":-20037508.342787,"y":20037508.342787},"spatialReference":{"wkid":102100,"latestWkid":3857},"lods":[{"level":l,"resolution":156543.03392804097/2**l} for l in range(0,21)]}})
  if '/Elevacion/ImageServer/exportImage' in u:
    bb=[float(v) for v in re.search(r'bbox=([^&]+)',u).group(1).split(',')]; n=int(re.search(r'size=(\d+)',u).group(1)); sr=re.search(r'bboxSR=(\d+)',u).group(1)
    R["pedidos"]["ajuste"]=R["pedidos"].get("ajuste",0)+(0 if 'adjustAspectRatio=false' in u else 1)
    return rt.fulfill(status=200,content_type="image/tiff",headers=CORS,body=tiff_elev(bb,n,sr))
  if '/Elevacion/ImageServer?' in u: return j({"name":"Elevacion","bandCount":1,"pixelType":"F32"})
  return rt.fulfill(status=404,content_type="application/json",headers=CORS,body='{"error":{"code":404,"message":"no"}}')
def esri(rt):
  R["pedidos"]["esri"]+=1; rt.fulfill(status=200,content_type="image/jpeg",headers=CORS,body=VERDE)
def tile(rt):
  R["pedidos"]["tile"]+=1; rt.fulfill(status=200,content_type="image/png",body=VERDE)
def espera(pg, js, ms):
  t0=time.time()
  while time.time()-t0 < ms/1000.0:
    try:
      if pg.evaluate(js): return round(time.time()-t0, 2)
    except Exception: pass
    pg.wait_for_timeout(150)
  return None
def estable(pg, js, ms):
  # (la condicion se cumple dos veces seguidas, con 0,8 s entre ambas: el suelo pide mas detalle al conocer las cotas)
  t0=time.time()
  while time.time()-t0 < ms/1000.0:
    if espera(pg, js, max(1000, ms-(time.time()-t0)*1000)) is None: return None
    pg.wait_for_timeout(800)
    try:
      if pg.evaluate(js): return round(time.time()-t0, 2)
    except Exception: pass
  return None
SUELO_LISTO="() => VG.activo && VG.SUELO.visibles > 0 && VG.SUELO.cola.length === 0 && VG.SUELO.enCurso === 0 && ![...VG.SUELO.tiles.values()].some(t => t.estado === 'cargando')"
# las cotas de las teselas listas: cada vertice (sin el faldon) contra el DEM (o el servicio, fuera del DEM)
COTAS="""() => { const P = VG._, N = 17, dem = { e1: %f - 500, e2: %f + 500, n1: %f - 400, n2: %f + 400 }, h = (E, Nn) => 30 + 0.002 * (E - %f) + 5 * Math.sin((Nn - %f) / 150);
  let dentro = 0, fuera = 0, eD = 0, eF = 0, listas = 0, z = [], eFino = 0, nFino = 0;
  for (const t of VG.SUELO.tiles.values()) { if (t.estado !== 'listo' || !t.malla) continue; listas++; if (!z.includes(t.z)) z.push(t.z);
    const a = t.malla.geometry.attributes.position.array;
    for (let k = 0; k < N * N; k++) { const u = P.visorAUtm(a[k * 3], a[k * 3 + 1], a[k * 3 + 2]); const err = Math.abs(u.h - h(u.e, u.n));
      if (u.e > dem.e1 + 3 && u.e < dem.e2 - 3 && u.n > dem.n1 + 3 && u.n < dem.n2 - 3) { dentro++; eD = Math.max(eD, err); if (t.z >= 18) { nFino++; eFino = Math.max(eFino, err); } } else if (u.e < dem.e1 - 3 || u.e > dem.e2 + 3 || u.n < dem.n1 - 3 || u.n > dem.n2 + 3) { fuera++; eF = Math.max(eF, err); } } }
  return { listas, z: z.sort(), dentro, fuera, eD: Math.round(eD * 1000) / 1000, eF: Math.round(eF * 1000) / 1000, eFino: Math.round(eFino * 1000) / 1000, nFino, visibles: VG.SUELO.visibles }; }""" % (E0, E0, N0, N0, E0, N0)
# el color del fondo de la tesela mas detallada que contiene cada punto (UTM)
COLOR="""(pts) => { const P = VG._, out = [];
  for (const [E, Nn] of pts) { const ll = P.aLL({ tipo: 'utm', zona: 17, sur: true }, E, Nn); let mejor = null;
    for (const t of VG.SUELO.tiles.values()) { if (t.estado !== 'listo' || !t.fondo) continue; const fx = P.lonT(ll.lon, t.z) - t.x, fy = P.latT(ll.lat, t.z) - t.y; if (fx >= 0 && fx < 1 && fy >= 0 && fy < 1 && (!mejor || t.z > mejor.t.z)) mejor = { t, fx, fy }; }
    if (!mejor) { out.push(null); continue; }
    const d = mejor.t.fondo.getContext('2d').getImageData(Math.floor(mejor.fx * 256), Math.floor(mejor.fy * 256), 1, 1).data; out.push([d[0], d[1], d[2], mejor.t.z]); }
  return out; }"""
with sync_playwright() as p:
  b=p.chromium.launch()
  ctx=b.new_context(viewport={"width":1600,"height":950})
  ctx.add_init_script("window.__visorFalsoOpciones = " + json.dumps(C["OPC"]) + ";")
  ctx.route("**/lmv/**", lambda rt: rt.fulfill(status=200, content_type=("text/css" if rt.request.url.endswith(".css") else "application/javascript"), body=("" if rt.request.url.endswith(".css") else LIB)))
  ctx.route("https://cdnjs.cloudflare.com/**", lambda rt: rt.fulfill(status=200, content_type="application/javascript", body="/* sin red */"))
  ctx.route("**/api/contenido/**", lambda rt: rt.fulfill(status=200, content_type="application/json", body='{"fichas":{}}'))
  ctx.route("**/api/habla", lambda rt: rt.fulfill(status=200, content_type="application/json", body='{"audio":"","mime":"audio/wav"}'))
  ctx.route("https://server.arcgisonline.com/**", esri)
  ctx.route("**/api/tile/**", tile)
  ctx.route("https://services.arcgis.com/fake/**", arcgis)
  ctx.request.post(B+"/api/acceso/admin", data={"usuario":"admin","clave":"clave-de-prueba"})
  ctx.request.post(B+"/api/__prueba/sesion-autodesk", data={"token":"tk-a","nombre":"Erick"})
  pg=ctx.new_page(); pg.on("pageerror", lambda x: R["err"].append(str(x)[:300]))
  def dialogo(d):
    R["dialogos"].append(d.message[:200]); d.accept()
  pg.on("dialog", dialogo)
  try:
    pg.goto(B+"/acceso"); pg.evaluate("s => localStorage.setItem('visor_session', s)", C["SES"])
    pg.goto(B+"/?interfaz=nueva")
    R["t0"]=espera(pg, "() => typeof models !== 'undefined' && models.length === 2 && typeof indiceEnMarcha !== 'undefined' && !indiceEnMarcha && document.getElementById('busy').classList.contains('hidden')", 90000); pg.wait_for_timeout(1200)
    R["fed"]=pg.evaluate("() => ({ emp: modelInfo.map(i => i.emplazamiento), modo: session.modoFed, sel: document.getElementById('fedModo').value, opt: [...document.getElementById('fedModo').options].map(o => o.value + '|' + o.text) })")
    R["barra"]=pg.evaluate("""() => { const b = document.querySelector('#modulos .mod[data-m="in-gis"]'); return { hay: !!b, vis: !!b && !b.classList.contains('in-fuera') && getComputedStyle(b).display !== 'none', gris: !!b && b.classList.contains('modoff'), texto: b ? b.innerText.trim() : '', libs: { geotiff: !!window.GeoTIFF, leaflet: !!window.L } }; }""")
    pg.click('#modulos .mod[data-m="in-gis"]'); pg.wait_for_timeout(600)
    R["win"]=pg.evaluate("() => { const w = document.getElementById('vgWin'); return { hay: !!w, vis: !!w && !w.classList.contains('hidden') && w.offsetWidth > 0, arrastre: !!(w && w.querySelector('[data-arrastre]')), flota: !!w && w.classList.contains('flota'), resize: w ? getComputedStyle(w).resize : '', botones: w ? [...w.querySelectorAll('button')].map(x => x.id) : [] }; }")
    # 1) el DEM y la ortofoto, del equipo
    pg.click('#vgAddTif'); pg.wait_for_selector('#gfWin:not(.hidden) #gfEquipo')
    with pg.expect_file_chooser() as fc: pg.click('#gfEquipo')   # (v1.425: el boton abre primero las carpetas de Forma; el equipo, en la misma ventana)
    fc.value.set_files([C["DEM"], C["ORTO"]])
    R["ras_t"]=espera(pg, "() => VG.rasters.length === 2", 30000)
    R["ras"]=pg.evaluate("() => ({ r: VG.rasters.map(r => [r.nombre, r.rol, r.crs.nombre, r.niveles.length, r.ancho, r.alto]), aviso: VG.ultimoAviso, arbol: document.getElementById('vgArbol').innerText.slice(0, 600), libs: { geotiff: !!window.GeoTIFF } })")
    # 2) la geodatabase: la carpeta .gdb
    try:
      pg.click('#vgAddGdb'); pg.wait_for_selector('#gfWin:not(.hidden) #gfEquipo')
      with pg.expect_file_chooser() as fc: pg.click('#gfEquipo')   # (v1.425: el boton abre primero las carpetas de Forma; el equipo, en la misma ventana)
      fc.value.set_files(C["GDB"])
      R["gdb_t"]=espera(pg, "() => GIS.capas.length >= 5", 30000)
    except Exception as x:
      R["gdb_err"]=str(x)[:300]
    R["gdb"]=pg.evaluate("() => ({ capas: GIS.capas.map(c => [c.nombre, c.grupo, c.sistema, c.geos.length, !!c.conZ]), aviso: VG.ultimoAviso, grupos: [...document.querySelectorAll('#vgArbol .vgGrupo')].map(g => g.textContent) })")
    # 3) el suelo GIS
    pg.evaluate("() => viewer.navigation.setView(new THREE.Vector3(-330, -520, 330), new THREE.Vector3(0, 0, 0))")
    # (revision) cuantas veces se calcula el modelo en UTM (su cota del suelo ordena todo el indice) mientras se arma el suelo
    pg.evaluate("() => { const f = window.modeloUTM; window.__nUtm = 0; window.modeloUTM = function () { window.__nUtm++; return f.apply(this, arguments); }; }")
    pg.click('#vgActivar')
    R["suelo_t"]=estable(pg, SUELO_LISTO, 120000); pg.wait_for_timeout(800)
    R["suelo"]=pg.evaluate(COTAS)
    R["nUtm"]=pg.evaluate("() => window.__nUtm")
    # (revision) un DEM que falla al leerse (sesion vencida, compresion rara) no deja el visor redibujando en bucle
    R["bucle"]=pg.evaluate("""async () => { const f = window.dibujaGis; let n = 0; window.dibujaGis = function () { n++; return f.apply(this, arguments); };
      const malo = Object.assign({}, VG.rasters[0], { nombre: 'falla.tif', niveles: VG.rasters[0].niveles.map(nv => Object.assign({}, nv, { img: { getTileWidth: () => 256, getTileHeight: () => 256, readRasters: () => Promise.reject(new Error('HTTP 401')) } })) });
      VG.rasters.push(malo); VG.refrescaTodo(false); VG._.cambioTerreno(); await new Promise(r => setTimeout(r, 4000));
      VG.rasters.pop(); window.dibujaGis = f; VG._.cambioTerreno(); return n; }""")
    R["suelo"]["escena"]=pg.evaluate("() => ({ ov: viewer._overlays.has('vbim-gis-suelo'), mallas: viewer._overlays.has('vbim-gis-suelo') ? viewer._overlays.get('vbim-gis-suelo').children.filter(c => c.__vgTesela).length : 0, mats: [...VG.SUELO.tiles.values()].filter(t => t.mat).length, boton: document.getElementById('vgActivar').textContent, estado: document.getElementById('vgSuelo').textContent, esri: VG.esriDirecto })")
    E=E0; N=N0
    R["color"]=pg.evaluate(COLOR, [[E+100.5, N+50.5], [E-300.5, N-200.5], [E+450.5, N+350.5], [E-490, N], [E+700, N+100]])
    # (revision) una ortofoto JPEG con su mascara interna, encima: fuera de su mascara (los primeros 60 m) se ve lo de abajo, no negro
    pg.click('#vgAddTif'); pg.wait_for_selector('#gfWin:not(.hidden) #gfEquipo')
    with pg.expect_file_chooser() as fc: pg.click('#gfEquipo')   # (v1.425: el boton abre primero las carpetas de Forma; el equipo, en la misma ventana)
    fc.value.set_files([C["MASCARA"]])
    espera(pg, "() => VG.rasters.length === 3", 20000)
    estable(pg, SUELO_LISTO, 120000)
    R["mascara"]=pg.evaluate(COLOR, [[E-470, N], [E+200.5, N+100.5]])
    pg.click('#vgArbol [data-quitaras="2"]')
    espera(pg, "() => VG.rasters.length === 2", 10000); estable(pg, SUELO_LISTO, 120000)
    # las capas de la geodatabase sobre el terreno: puntos a la cota del DEM; las lineas con Z, a su Z
    R["alturas"]=pg.evaluate("""() => { const P = VG._, h = (E, Nn) => 30 + 0.002 * (E - %f) + 5 * Math.sin((Nn - %f) / 150);
      const hit = GIS.capas.find(c => c.nombre === 'Hitos_Pt'), pts = hit.geos.map(g => g.partes[0][0]);
      const alt = pts.map(p => { const k = Math.round(p[0] * 2) + '|' + Math.round(p[1] * 2); return VG.ALT.cache.has(k) ? Math.round((VG.ALT.cache.get(k) - h(p[0], p[1])) * 1000) / 1000 : null; });
      const esc = viewer._overlays.get(GIS.overlay || 'gis-capas'); const zs = [];
      if (esc) esc.traverse(o => { const g = o.geometry; if (!g) return; const arr = g.attributes && g.attributes.position ? g.attributes.position.array : null; if (arr) for (let i = 2; i < arr.length; i += 3) zs.push(arr[i]); else if (g.vertices) for (const v of g.vertices) zs.push(v.z); });
      const cerca = (v) => zs.some(z => Math.abs(z - v) < 0.02);
      return { alt, zLinea: [cerca(31.5 - 30), cerca(32.25 - 30), cerca(33 - 30)], nZ: zs.length, overlay: GIS.overlay }; }""" % (E0, N0))
    # 4) etiquetas: el campo CODIGO de los hitos
    i_h=pg.evaluate("() => GIS.capas.findIndex(c => c.nombre === 'Hitos_Pt')")
    pg.select_option('#vgArbol select[data-etq="%d"]' % i_h, 'CODIGO')
    R["etq_t"]=espera(pg, "() => document.querySelectorAll('#vgEtq3d .vgEtq').length >= 2", 15000)
    R["etq"]=pg.evaluate("() => [...document.querySelectorAll('#vgEtq3d .vgEtq')].map(e => e.textContent)")
    R["gl"]=pg.evaluate("() => { const L = window.__visorFalso, c = viewer.canvas, r = c.getBoundingClientRect(), e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return { cuadros: L.dibujo.cuadros, errores: L.errores.slice(0, 5), r: [r.left, r.top, r.width, r.height], encima: e ? (e.id || e.className || e.tagName) : null, escena: !!viewer._escena, gl: !!(viewer._escena && viewer._escena.gl) }; }")
    # la captura, de cerca (el suelo se rehace con mas detalle) y despues la camara vuelve
    pg.evaluate("() => viewer.navigation.setView(new THREE.Vector3(-95, -150, 70), new THREE.Vector3(5, 0, 0))")
    R["cerca_t"]=estable(pg, SUELO_LISTO, 120000); pg.wait_for_timeout(1500)
    R["cerca"]=pg.evaluate("() => ({ z: Math.max(...[...VG.SUELO.tiles.values()].filter(t => t.malla && t.malla.visible).map(t => t.z)), etq: [...document.querySelectorAll('#vgEtq3d .vgEtq')].map(e => e.textContent) })")
    try: pg.screenshot(path=SAL+"/v1.424-visor-gis-3d.png")
    except Exception as x: R["err"].append("cap1: "+str(x)[:120])
    pg.evaluate("() => viewer.navigation.setView(new THREE.Vector3(-330, -520, 330), new THREE.Vector3(0, 0, 0))")
    estable(pg, SUELO_LISTO, 120000); pg.wait_for_timeout(500)
    # 5) la ficha al clic en el 3D: un punto del terreno y un hito
    def pantalla(e, n):
      return pg.evaluate("""([e, n]) => { const P = VG._, h = 30 + 0.002 * (e - %f) + 5 * Math.sin((n - %f) / 150), m = P.utmAVisor(e, n), v = new THREE.Vector3(m.x, m.y, P.cotaAVisor(h)).project(viewer.impl.camera), r = viewer.canvas.getBoundingClientRect();
        return [r.left + (v.x + 1) / 2 * r.width, r.top + (1 - v.y) / 2 * r.height]; }""" % (E0, N0), [e, n])
    x,y=pantalla(E+300, N+200); pg.mouse.click(x, y); pg.wait_for_timeout(1500)
    R["clic"]=pg.evaluate("() => { const f = VG.fichaActual, w = document.getElementById('vgFicha'); let u = null; if (f && f.tipo === 'punto') { const q = VG._.llUtm(f.lat, f.lon, 17, true); u = [Math.round(q.e * 10) / 10, Math.round(q.n * 10) / 10]; } return { tipo: f && f.tipo, u, tit: w && document.getElementById('vgFichaTit').textContent, txt: w ? document.getElementById('vgFichaCuerpo').innerText.replace(/\\s+/g, ' ').slice(0, 400) : '', punto: VG.ultimoPunto ? [VG.ultimoPunto.x, VG.ultimoPunto.y, VG.ultimoPunto.z] : null }; }")
    # el corte por caja alrededor de ese punto
    pg.fill('#vgCorteM', '40'); pg.dispatch_event('#vgCorteM', 'change')
    pg.click('#vgCorte'); pg.wait_for_timeout(500)
    R["corte"]=pg.evaluate("() => ({ sec: (window.__visorFalso.seccion || []).slice(), modo: VG.corteModo, aviso: VG.ultimoAviso })")
    pg.click('#vgCorteNo'); pg.wait_for_timeout(300)
    R["corte"]["fin"]=pg.evaluate("() => ({ sec: (window.__visorFalso.seccion || []).slice(-1)[0], caja: VG.caja })")
    # (revision) sin un corte del Visor GIS, "Quitar corte" no toca la herramienta de seccion (un corte de la barra de Autodesk)
    R["corte"]["ajeno"]=pg.evaluate("() => { const n = (window.__visorFalso.seccion || []).length; VG.quitaCorte(); return { n0: n, n1: (window.__visorFalso.seccion || []).length, aviso: VG.ultimoAviso }; }")
    x,y=pantalla(E-30, N+5); pg.mouse.click(x, y); pg.wait_for_timeout(1500)
    R["clicHito"]=pg.evaluate("() => { const f = VG.fichaActual; return { tipo: f && f.tipo, capa: f && f.capa, attr: f && f.attr, tit: document.getElementById('vgFichaTit').textContent }; }")
    # el arrastre de la vista no abre la ficha
    antes=pg.evaluate("() => JSON.stringify(VG.fichaActual)")
    x,y=pantalla(E+200, N-100); pg.mouse.move(x, y); pg.mouse.down(); pg.mouse.move(x+60, y+30, steps=5); pg.mouse.up(); pg.wait_for_timeout(800)
    R["arrastre"]=pg.evaluate("() => JSON.stringify(VG.fichaActual)") == antes
    # un elemento del modelo elegido: su ficha con sus propiedades
    pg.evaluate("() => { const m = models[0], id = [...m.d.nodos.keys()].find(k => /\\[\\d+\\]$/.test(m.d.nodos.get(k).nombre)); viewer.fireEvent({ type: Autodesk.Viewing.SELECTION_CHANGED_EVENT, dbIdArray: [id], model: m }); }")
    pg.wait_for_timeout(900)
    R["elem"]=pg.evaluate("() => ({ f: VG.fichaActual, tit: document.getElementById('vgFichaTit').textContent, grupos: [...document.querySelectorAll('#vgFichaCuerpo .vgGrupo')].map(g => g.textContent) })")
    try:
      fb=pg.query_selector('#vgFicha').bounding_box(); pg.screenshot(path=SAL+"/v1.424-ficha.png", clip={"x":fb["x"],"y":fb["y"],"width":fb["width"],"height":fb["height"]})
    except Exception as x: R["err"].append("cap2: "+str(x)[:120])
    # 6) el mapa 2D enlazado
    pg.click('#vgMapa2D')
    R["m2_t"]=espera(pg, "() => window.L && VG.M2.mapa && document.querySelectorAll('#vgMapa .leaflet-interactive').length > 3", 20000); pg.wait_for_timeout(1500)
    R["m2"]=pg.evaluate("() => ({ vect: VG.M2.vect.length, inter: document.querySelectorAll('#vgMapa .leaflet-interactive').length, etq: [...document.querySelectorAll('#vgMapa .vgEtq2d')].map(e => e.textContent), cam: !!VG.M2.cam, camTxt: VG.M2.camTxt, huella: !!VG.M2.huella, base: VG.M2.base && VG.M2.base.__url, flota: document.getElementById('vgMapaWin').className, arrastre: !!document.querySelector('#vgMapaWin [data-arrastre]'), resize: getComputedStyle(document.getElementById('vgMapaWin')).resize })")
    # clic en el mapa: el 3D va ahi (y la ficha del punto)
    pt=pg.evaluate("() => { const ll = VG._.aLL({ tipo: 'utm', zona: 17, sur: true }, %f + 230, %f + 160); VG.M2.mapa.setView([ll.lat, ll.lon], 17, { animate: false }); const c = VG.M2.mapa.latLngToContainerPoint([ll.lat, ll.lon]), r = document.getElementById('vgMapa').getBoundingClientRect(); return [r.left + c.x, r.top + c.y]; }" % (E0, N0))
    pg.wait_for_timeout(600); pg.mouse.click(pt[0], pt[1]); pg.wait_for_timeout(1500)
    R["m2clic"]=pg.evaluate("() => { const t = viewer.navigation.getTarget(), u = VG._.visorAUtm(t.x, t.y, t.z), f = VG.fichaActual; return { e: Math.round(u.e * 10) / 10, n: Math.round(u.n * 10) / 10, h: Math.round(u.h * 100) / 100, ficha: f && f.tipo, cam: VG.M2.camTxt }; }")
    # clic en un poligono del 2D: su ficha
    pt=pg.evaluate("() => { const ll = VG._.aLL({ tipo: 'utm', zona: 17, sur: true }, %f + 35, %f - 20); VG.M2.mapa.setView([ll.lat, ll.lon], 19, { animate: false }); const c = VG.M2.mapa.latLngToContainerPoint([ll.lat, ll.lon]), r = document.getElementById('vgMapa').getBoundingClientRect(); return [r.left + c.x, r.top + c.y]; }" % (E0, N0))
    pg.wait_for_timeout(700); pg.mouse.click(pt[0], pt[1]); pg.wait_for_timeout(1200)
    R["m2pol"]=pg.evaluate("() => ({ f: VG.fichaActual, tit: document.getElementById('vgFichaTit').textContent })")
    # (revision) la zona UTM cambiada en el desplegable del VISOR (no en el del Visor GIS): todo se rehace con ella, y de vuelta
    R["zona"]=pg.evaluate("""async () => { const s = document.getElementById('utmZona'), c = GIS.capas.find(x => x.nombre === 'Hitos_Pt'), v0 = VG.SUELO.version;
      const ll0 = VG.capaLL(c).geos[0].partes[0][0].slice(); s.value = '18S'; s.dispatchEvent(new Event('change')); await new Promise(r => setTimeout(r, 400));
      const ll1 = VG.capaLL(c).geos[0].partes[0][0].slice(), z1 = VG.capaLL(c).zona, v1 = VG.SUELO.version;
      s.value = '17S'; s.dispatchEvent(new Event('change')); await new Promise(r => setTimeout(r, 400));
      const ll2 = VG.capaLL(c).geos[0].partes[0][0].slice(); return { z1, mov: Math.abs(ll1[0] - ll0[0]) > 1, vuelve: Math.abs(ll2[0] - ll0[0]) < 1e-9, rehace: v1 > v0, z2: VG.capaLL(c).zona }; }""")
    estable(pg, SUELO_LISTO, 120000)
    pg.evaluate("() => { const ll = VG._.aLL({ tipo: 'utm', zona: 17, sur: true }, %f, %f); VG.M2.mapa.setView([ll.lat, ll.lon], 18, { animate: false }); }" % (E0, N0)); pg.wait_for_timeout(1500)
    R["m2etq"]=pg.evaluate("() => { const v = [...document.querySelectorAll('#vgMapa .vgEtq2d')].filter(e => e.style.visibility !== 'hidden'), r = v.map(e => e.getBoundingClientRect()); let choque = false; for (let i = 0; i < r.length; i++) for (let j = 0; j < i; j++) if (r[i].left < r[j].right && r[i].right > r[j].left && r[i].top < r[j].bottom && r[i].bottom > r[j].top) choque = true; return { vis: v.map(e => e.textContent), choque, fondo: v[0] ? getComputedStyle(v[0]).backgroundColor : '' }; }")
    try:
      mb=pg.query_selector('#vgMapaWin').bounding_box(); pg.screenshot(path=SAL+"/v1.424-mapa-2d.png", clip={"x":mb["x"],"y":mb["y"],"width":mb["width"],"height":mb["height"]})
    except Exception as x: R["err"].append("cap3: "+str(x)[:120])
    # 7) ArcGIS Online: una capa (por paginas), teselas de imagen y un servicio de elevacion
    pg.click('#vgAddArcgis')
    for url in ["https://services.arcgis.com/fake/arcgis/rest/services/Quebradas/FeatureServer/0", "https://services.arcgis.com/fake/arcgis/rest/services/Orto/MapServer", "https://services.arcgis.com/fake/arcgis/rest/services/Elevacion/ImageServer"]:
      pg.fill('#vgArcgisUrl', url); pg.click('#vgArcgisOk'); espera(pg, "() => /Agregado|No se agrego|ArcGIS:/.test(VG.ultimoAviso || '')", 15000); R.setdefault("arcAvisos", []).append(pg.evaluate("() => VG.ultimoAviso")); pg.evaluate("() => { VG.ultimoAviso = ''; }")
    R["arc"]=pg.evaluate("() => ({ capa: (GIS.capas.find(c => c.nombre === 'Quebradas') || {}).geos ? [GIS.capas.find(c => c.nombre === 'Quebradas').geos.length, GIS.capas.find(c => c.nombre === 'Quebradas').color, GIS.capas.find(c => c.nombre === 'Quebradas').grupo] : null, srv: VG.servicios.map(s => [s.nombre, s.rol, s.modo]) })")
    pg.evaluate("() => viewer.navigation.setView(new THREE.Vector3(-700, -1100, 700), new THREE.Vector3(0, 0, 0))")
    R["srv_t"]=estable(pg, SUELO_LISTO, 120000); pg.wait_for_timeout(800)
    R["srvCotas"]=pg.evaluate(COTAS)
    R["srvColor"]=pg.evaluate(COLOR, [[E+700, N+100], [E+100.5, N+50.5]])
    R["srvPunto"]=pg.evaluate("async () => { const ll = VG._.aLL({ tipo: 'utm', zona: 17, sur: true }, %f + 720.4, %f + 130.6); await VG.vuelaA(ll.lat, ll.lon); const t = viewer.navigation.getTarget(), u = VG._.visorAUtm(t.x, t.y, t.z); return [u.e, u.n, u.h]; }" % (E0, N0))
    # 8) un .tif de Forma, por partes (el servidor con el Autodesk de mentira)
    ctx.request.get(C["APS"]+"/control?reinicia=1")
    R["forma"]=pg.evaluate("""async () => { try { const r = await VG.agregaRasterForma({ project: 'b.p1', item: 'urn:adsk.wipprod:dm.lineage:DEM1', nombre: 'DEM-FORMA.tif', carpeta: '05 GIS' }, []);
        const c = await VG._.cotasDe(r, [[%f + 123.4, %f - 77.7], [%f - 333, %f + 250]], 0); const h = (E, Nn) => 30 + 0.002 * (E - %f) + 5 * Math.sin((Nn - %f) / 150);
        return { ok: true, rol: r.rol, crs: r.crs.nombre, niveles: r.niveles.length, err: Math.max(Math.abs(c[0] - h(%f + 123.4, %f - 77.7)), Math.abs(c[1] - h(%f - 333, %f + 250))), grupo: r.grupo }; } catch (e) { return { ok: false, e: e.message }; } }""" % (E0, N0, E0, N0, E0, N0, E0, N0, E0, N0))
    R["formaS3"]=ctx.request.get(C["APS"]+"/control").json()
    R["sesion"]=pg.evaluate("() => JSON.parse(localStorage.getItem('visor_session') || '{}').gis || null")
    # 9) al volver a entrar: lo de Forma y los servicios vuelven; lo del equipo se pide
    pg.reload()
    R["vuelta_t"]=espera(pg, "() => typeof VG !== 'undefined' && VG.restaurado && VG.activo && VG.rasters.length >= 1 && VG.servicios.length === 2", 90000); pg.wait_for_timeout(1500)
    R["vuelta"]=pg.evaluate("() => ({ activo: VG.activo, ras: VG.rasters.map(r => r.nombre + '|' + (r.origen && r.origen.tipo)), srv: VG.servicios.map(s => s.nombre), aviso: VG.ultimoAviso, ficha: VG.ficha, corteM: VG.corteM, etq: Object.assign({}, VG.etiquetas) })")
    # 10) desde "Archivos GIS" (Forma): un .tif se lee por partes y va al Visor GIS (sin bajarlo)
    ctx.request.get(C["APS"]+"/control?reinicia=1")
    pg.evaluate("() => { const w = document.getElementById('vgWin'); if (w) w.classList.add('hidden'); }")
    pg.evaluate("async () => { const g = { nombre: 'ORTO-2026.tif', desc: '', carpeta: '05 GIS', acx: null, item: 'urn:adsk.wipprod:dm.lineage:ORTO1', project: 'b.p1', ext: 'tif' }; gisFiles.push(g); await abreGisFile(g); }")
    R["archGis"]=pg.evaluate("() => { const g = gisFiles.find(x => x.nombre === 'ORTO-2026.tif'); const r = g && g.raster; return { ras: r ? [r.nombre, r.rol, r.niveles.length, r.grupo, r.origen.tipo] : null, txt: (document.getElementById('gisFilesList') || {}).innerText || '', win: !document.getElementById('vgWin').classList.contains('hidden') }; }")
    R["archGisS3"]=ctx.request.get(C["APS"]+"/control").json()
    # un .zip con la .gdb (del equipo) y una carpeta .gdb de Forma (sus tablas se bajan)
    pg.click('#vgAddZip'); pg.wait_for_selector('#gfWin:not(.hidden) #gfEquipo')
    with pg.expect_file_chooser() as fc: pg.click('#gfEquipo')   # (v1.425: el boton abre primero las carpetas de Forma; el equipo, en la misma ventana)
    fc.value.set_files(C["ZIP"])
    R["zip_t"]=espera(pg, "() => GIS.capas.length >= 5", 30000)
    pg.wait_for_timeout(1500)
    R["zip"]=pg.evaluate("() => { const zs = []; const esc = viewer._overlays.get(GIS.overlay || 'gis-capas'); if (esc) esc.traverse(o => { const g = o.geometry; const a = g && g.attributes && g.attributes.position ? g.attributes.position.array : null; if (a) for (let i = 2; i < a.length; i += 3) zs.push(a[i]); else if (g && g.vertices) for (const v of g.vertices) zs.push(v.z); }); return { n: GIS.capas.length, grupos: [...new Set(GIS.capas.map(c => c.grupo))], aviso: VG.ultimoAviso, activo: VG.activo, z3d: [2.25, 3].map(v => zs.some(z => Math.abs(z - v) < 0.02)) }; }")
    R["gdbForma"]=pg.evaluate("""async (b64) => { const items = [{ type: 'folder', name: 'x', id: 'f1' }].concat(Object.keys(b64).map((n, i) => ({ type: 'file', name: n, id: 'urn:adsk.wipprod:dm.lineage:G' + i }))), pedidos = [];
      const baja = async (g) => { pedidos.push(g.item); const n = items.find(x => x.id === g.item).name, s = atob(b64[n]), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u.buffer; };
      try { const r = await VG.abreGdbDeForma(items, 'b.p1', 'ESTUDIO_DEFINITIVO.gdb', baja); return { hechas: r.hechas, pedidos: pedidos.length, tablas: items.filter(x => /gdbtabl[ex]$/.test(x.name)).length, n: GIS.capas.length, grupos: [...new Set(GIS.capas.map(c => c.grupo))] }; } catch (e) { return { e: e.message }; } }""", C["GDB64"])
    # volver a federar el mismo proyecto: lo de Forma y los servicios vuelven solos (las capas, como siempre, no)
    pg.evaluate("() => { window.__vgAntes = VG.rasters.length; session.modoFed = 'compartidas'; loadModels(session.docs.map(d => Object.assign({}, d))); }")
    R["refed_t"]=espera(pg, "() => typeof models !== 'undefined' && models.length === 2 && VG.restaurado && VG.activo && VG.rasters.length === 2 && VG.servicios.length === 2", 90000); pg.wait_for_timeout(800)
    R["refed"]=pg.evaluate("() => ({ ras: VG.rasters.map(r => r.nombre + '|' + r.origen.tipo), srv: VG.servicios.length, capas: GIS.capas.length, modo: session.modoFed, emp: modelInfo.map(i => i.emplazamiento) })")
    # un visitante no abre el Visor GIS
    ctxV=b.new_context(viewport={"width":1200,"height":800})
    ctxV.add_init_script("window.__visorFalsoOpciones = " + json.dumps(C["OPC"]) + ";")
    ctxV.route("**/lmv/**", lambda rt: rt.fulfill(status=200, content_type=("text/css" if rt.request.url.endswith(".css") else "application/javascript"), body=("" if rt.request.url.endswith(".css") else LIB)))
    ctxV.route("https://cdnjs.cloudflare.com/**", lambda rt: rt.fulfill(status=200, content_type="application/javascript", body="/* sin red */"))
    ctxV.request.post(B+"/api/acceso/entrar", data={"codigo":"visita.prueba","clave":"ClaveVisita123","tipo":"visitante"})
    ctxV.request.post(B+"/api/__prueba/sesion-autodesk", data={"token":"tk-v","nombre":"Visitante"})
    pV=ctxV.new_page(); dV=[]
    pV.on("dialog", lambda d: (dV.append(d.message[:160]), d.accept()))
    pV.goto(B+"/acceso"); pV.evaluate("s => localStorage.setItem('visor_session', s)", C["SES"]); pV.goto(B+"/?interfaz=nueva")
    espera(pV, "() => typeof models !== 'undefined' && models.length > 0", 60000); pV.wait_for_timeout(800)
    pV.evaluate("() => vgAlterna()"); pV.wait_for_timeout(400)
    R["visitante"]={"soy": pV.evaluate("() => typeof SOY_VISITANTE !== 'undefined' && SOY_VISITANTE === true"), "win": pV.evaluate("() => !!document.getElementById('vgWin')"), "dlg": dV}
    ctxV.close()
  except Exception as x:
    R["fatal"]=str(x)[:600]
    try: pg.screenshot(path=SAL+"/v1.424-fallo.png")
    except Exception: pass
  b.close()
print(json.dumps(R))
`);
    const salida = await new Promise((resv) => { const pp2 = cp.spawn('python3', [path.join(datos, 'v.py'), path.join(datos, 'conf.json')]); let so = '', se = ''; pp2.stdout.on('data', t => { so += t; }); pp2.stderr.on('data', t => { se += t; }); pp2.on('close', () => resv({ so, se })); });
    let R = null; try { R = JSON.parse(salida.so.trim().split('\n').pop()); } catch (e) { R = null; }
    proc.kill(); aps.close(); try { fs.unlinkSync(envoltorio); } catch (e) {}
    if (!R) { ok(false, 'el visor se abrio en el navegador'); console.log(salida.se.slice(-3000), log.slice(-2000)); }
    else if (R.fatal) { ok(false, 'el recorrido en el navegador se corto: ' + R.fatal); console.log(JSON.stringify(R).slice(0, 6000)); }
    else {
      if (process.env.VER_V424) console.log(JSON.stringify(R.gl), JSON.stringify(R).slice(0, 3000));
      ok(R.t0 != null && R.fed.emp.length === 2 && R.fed.emp.every(e => /^coordenadas reales \(GIS\)/.test(e) && !/LEJOS/.test(e)) && R.fed.sel === 'gis' && R.fed.opt.some(o => o === 'gis|Coordenadas reales (GIS)'),
         'MODELOS POR COORDENADAS: con "Coordenadas reales (GIS)" los dos federados entran por sus coordenadas, sin acomodarlos a su gemelo · ' + R.fed.emp.join(' | '));
      ok(R.barra.hay && R.barra.vis && !R.barra.gris && /Visor GIS/.test(R.barra.texto) && !R.barra.libs.geotiff && !R.barra.libs.leaflet && R.win.vis && R.win.arrastre && R.win.flota &&
         ['vgActivar', 'vgMapa2D', 'vgAddTif', 'vgAddGdb', 'vgAddZip', 'vgAddCapas', 'vgAddForma', 'vgAddArcgis', 'vgCorte', 'vgCorteNo'].every(id => R.win.botones.includes(id)),
         'barra izquierda: "Visor GIS" (encendido) abre su ventana movible, con sus botones; las bibliotecas aun sin bajar · resize: ' + R.win.resize);
      ok(R.ras.r.length === 2 && R.ras.r[0][1] === 'terreno' && R.ras.r[1][1] === 'imagen' && R.ras.r[0][2] === 'WGS 84 / UTM 17S' && R.ras.r[0][3] === 4 && R.ras.r[1][3] === 5 && R.ras.libs.geotiff,
         'el DEM y la ortofoto del equipo: terreno e imagen, UTM 17S, con sus vistas generales · ' + R.ras.r.map(x => x.join(' ')).join(' | '));
      const cap = Object.fromEntries((R.gdb.capas || []).map(c => [c[0], c]));
      ok(!R.gdb_err && R.gdb.capas.length === 5 && cap.EstructurasPropuestas_Ln[1] === 'proyecto-prueba.gdb / PAQUETE_E1' && cap.Hitos_Pt[3] === 3 && cap.Predios[1] === 'proyecto-prueba.gdb' && cap.Predios[2] === 'grados' && cap.EstructurasPropuestas_Ln[4] && !cap.Hitos_Pt[4] &&
         R.gdb.grupos.includes('proyecto-prueba.gdb / PAQUETE_E1') && R.gdb.grupos.includes('proyecto-prueba.gdb'),
         'la GEODATABASE (la carpeta .gdb elegida): sus 5 capas, agrupadas por su conjunto de entidades como en el Catalogo de ArcGIS · ' + (R.gdb_err || R.gdb.grupos.join(' | ')));
      const S = R.suelo;
      ok(R.suelo_t != null && S.listas >= 4 && S.dentro > 500 && S.nFino > 100 && S.eFino < 0.05 && S.eD < 0.3 && S.escena.ov && S.escena.mallas === S.escena.mats && S.visibles > 0 && /Apagar/.test(S.escena.boton),
         'el SUELO GIS: ' + S.listas + ' teselas (zoom ' + S.z.join(', ') + '), ' + S.visibles + ' a la vista; cada vertice sobre el DEM a su cota: de cerca ' + S.eFino + ' m (' + S.nFino + ' vertices), de lejos con su vista general ' + S.eD + ' m (' + S.dentro + ') · ' + S.escena.estado);
      ok(R.nUtm != null && R.nUtm <= 20 && R.nUtm < R.suelo.listas / 3 && R.bucle != null && R.bucle <= 6,
         '(revision) armar ' + R.suelo.listas + ' teselas calcula el modelo en UTM ' + R.nUtm + ' veces (casi todas, los redibujos de las capas de siempre; no una por tesela: en un federado grande eso congelaba la pantalla); un DEM que falla no deja el visor redibujando en bucle (' + R.bucle + ' redibujos en 4 s)');
      const col = R.color, exp = (E, Nn) => [(E - (E0 - 500)) / 1000 * 255, (Nn - (N0 - 400)) / 800 * 255, 128];
      const okCol = (c, e) => c && Math.abs(c[0] - e[0]) <= 6 && Math.abs(c[1] - e[1]) <= 6 && Math.abs(c[2] - e[2]) <= 6;
      ok(okCol(col[0], exp(E0 + 100.5, N0 + 50.5)) && okCol(col[1], exp(E0 - 300.5, N0 - 200.5)) && okCol(col[2], exp(E0 + 450.5, N0 + 350.5)) && col[3] && col[3][0] === 40 && col[3][1] === 90 && col[4] && col[4][0] === 40 && R.pedidos.esri > 0 && S.escena.esri === true,
         'la ORTOFOTO en la textura del suelo, cada pixel en su sitio (su color codifica Este y Norte); donde es transparente o no llega, el satelital de Esri (directo, sin gastar el servidor) · ' + JSON.stringify(col));
      const mk = R.mascara || [];
      ok(mk[0] && Math.abs(mk[0][0] - 7.65) <= 6 && Math.abs(mk[0][1] - 127.5) <= 6 && mk[1] && Math.abs(mk[1][0] - (700 / 1000 * 255)) <= 8 && Math.abs(mk[1][1] - (500.5 / 800 * 255)) <= 8,
         '(revision) una ortofoto JPEG con su MASCARA interna encima: fuera de la mascara se ve la de abajo (no un borde negro), dentro, la suya; y se quita con su x · ' + JSON.stringify(mk));
      ok(R.alturas.alt.every(a => a != null && Math.abs(a) < 0.05) && R.alturas.zLinea.every(Boolean),
         'las capas sobre el terreno: los hitos a la cota del DEM (' + R.alturas.alt.join(', ') + ' m de diferencia); las lineas con Z, a SU cota (31,5 - 32,25 - 33 msnm)');
      ok(R.etq_t != null && R.etq.includes('H-01') && R.etq.includes('H-02') && R.cerca_t != null && R.cerca.etq.length === 3 && R.cerca.z >= 19,
         'ETIQUETAS en el 3D por un campo (CODIGO), sin encimarse: de lejos ' + R.etq.join(', ') + '; de cerca las tres (' + R.cerca.etq.join(', ') + '), con el suelo al detalle de la ortofoto (zoom ' + R.cerca.z + ')');
      ok(R.clic.tipo === 'punto' && R.clic.u && Math.abs(R.clic.u[0] - (E0 + 300)) < 2 && Math.abs(R.clic.u[1] - (N0 + 200)) < 2 && /Cota \(dem-utm17s\.tif\)/.test(R.clic.txt) && R.clic.tit === 'Punto del terreno',
         'la FICHA al clic en el 3D: el punto del terreno (Este/Norte a menos de 2 m del clic, y su cota del DEM) · ' + R.clic.txt.slice(0, 160));
      const cj = (R.corte.sec.find(s => /^caja:/.test(s)) || '').slice(5).split(',').map(Number), pc = R.clic.punto || [0, 0, 0];
      ok(R.corte.sec.includes('activa:box') && cj.length === 6 && Math.abs(cj[3] - cj[0] - 40) < 0.01 && Math.abs((cj[0] + cj[3]) / 2 - pc[0]) < 0.01 && Math.abs((cj[1] + cj[4]) / 2 - pc[1]) < 0.01 && R.corte.modo === 'seccion' && R.corte.fin.sec === 'apaga' && R.corte.fin.caja === null,
         'el CORTE por caja: la herramienta de seccion de Autodesk con una caja de 40 m alrededor del punto elegido; "Quitar corte" la apaga · ' + R.corte.sec.join(' '));
      ok(R.corte.ajeno && R.corte.ajeno.n1 === R.corte.ajeno.n0 && /No hay un corte del Visor GIS/.test(R.corte.ajeno.aviso), '   (revision) sin un corte del Visor GIS, "Quitar corte" no toca el de la barra de Autodesk');
      ok(R.zona && R.zona.z1 === '18S' && R.zona.mov && R.zona.vuelve && R.zona.rehace && R.zona.z2 === '17S', '(revision) la zona UTM cambiada en el desplegable del visor: las capas y el suelo se rehacen con ella (y de vuelta)');
      ok(R.clicHito.tipo === 'entidad' && R.clicHito.capa === 'Hitos_Pt' && R.clicHito.attr && R.clicHito.attr.CODIGO === 'H-01' && /PAQUETE_E1/.test(R.clicHito.tit) && R.arrastre,
         '   clic sobre un hito: su ficha con sus atributos (' + JSON.stringify(R.clicHito.attr) + '); arrastrar la vista no abre ninguna');
      ok(R.elem.f && R.elem.f.tipo === 'elemento' && R.elem.grupos.includes('Elemento') && R.elem.grupos.includes('Datos de identidad') && /\[\d+\]/.test(R.elem.tit), '   un elemento del modelo elegido: su ficha con sus propiedades (' + R.elem.tit + ': ' + R.elem.grupos.join(', ') + ')');
      ok(R.m2etq && !R.m2etq.choque && R.m2etq.vis.length >= 2 && /255, 236, 170/.test(R.m2etq.fondo), '   las etiquetas del 2D sin encimarse (a la vista: ' + (R.m2etq && R.m2etq.vis.join(', ')) + ')');
      ok(R.m2_t != null && R.m2.vect === 5 && R.m2.etq.includes('H-01') && R.m2.cam && R.m2.huella && R.m2.base === '/api/tile/sat/{z}/{y}/{x}' && /flota/.test(R.m2.flota) && R.m2.arrastre,
         'el MAPA 2D (en su ventana movible): las 5 capas, las etiquetas, la huella de los modelos y la camara del 3D · camara ' + R.m2.camTxt);
      ok(Math.abs(R.m2clic.e - (E0 + 230)) < 1.5 && Math.abs(R.m2clic.n - (N0 + 160)) < 1.5 && Math.abs(R.m2clic.h - hDem(E0 + 230, N0 + 160)) < 0.1 && R.m2clic.ficha === 'punto',
         '   clic en el 2D: el 3D va a ese punto, a la cota del terreno (' + R.m2clic.e + ', ' + R.m2clic.n + ', ' + R.m2clic.h + ' msnm), y su ficha');
      ok(R.m2pol.f && R.m2pol.f.tipo === 'entidad' && R.m2pol.f.capa === 'EstructurasPropuestas_Py' && R.m2pol.f.attr.NOMBRE === 'Poza de disipacion', '   clic en un poligono del 2D: su ficha (' + (R.m2pol.f && R.m2pol.f.attr && R.m2pol.f.attr.NOMBRE) + ')');
      const sv = R.srvCotas;
      ok(R.arc.capa && R.arc.capa[0] === 3 && R.arc.capa[1] === '#005ce6' && /^ArcGIS/.test(R.arc.capa[2]) && R.arc.srv.length === 2 && R.arc.srv[0][1] === 'imagen' && R.arc.srv[0][2] === 'teselas' && R.arc.srv[1][1] === 'elevacion',
         'ARCGIS ONLINE: una capa (3 entidades en 2 paginas, con su color), unas teselas de imagen y un servicio de elevacion · ' + (R.arcAvisos || []).join(' | '));
      const sp = R.srvPunto || [0, 0, 0];
      ok(Math.abs(sp[0] - (E0 + 720.4)) < 1 && Math.abs(sp[2] - hDem(sp[0], sp[1])) < 0.1 && !R.pedidos.ajuste,
         '   (revision) un punto fuera del DEM toma la cota del SERVICIO de elevacion (ir a un punto, la ficha, las capas, las etiquetas): ' + sp[2].toFixed(2) + ' msnm; pedido en Web Mercator sin que el servidor estire la caja');
      ok(R.srv_t != null && sv.fuera > 200 && sv.eF < 0.3 && sv.eD < 0.3 && R.srvColor[0] && R.srvColor[0][0] === 255 && R.srvColor[0][1] === 0 && R.srvColor[0][2] === 255 && okCol(R.srvColor[1], exp(E0 + 100.5, N0 + 50.5)),
         '   fuera del DEM, la cota del servicio de elevacion (' + sv.fuera + ' vertices, error ' + sv.eF + ' m); dentro manda el DEM (' + sv.eD + ' m); la imagen del servicio, bajo la ortofoto');
      const F = R.forma, FS = R.formaS3;
      ok(F.ok && F.rol === 'terreno' && F.niveles === 4 && F.err < 0.02 && FS.pedidos > 0 && FS.sinRango === 0 && FS.mayor <= 4 * 1048576 && F.grupo === 'Forma: 05 GIS',
         'un .TIF DE FORMA se lee por partes (' + FS.pedidos + ' pedidos al almacenamiento de Autodesk, ' + Math.round(FS.bytes / 1024) + ' KB de ' + Math.round(demBuf.length / 1024) + ' KB, ninguno entero): sus cotas exactas (' + (F.err != null ? F.err.toFixed(3) : F.e) + ' m)');
      const ss = R.sesion;
      ok(ss && ss.activo && ss.rasters.length === 3 && ss.rasters.filter(r => r.origen.tipo === 'forma').length === 1 && ss.servicios.length === 2 && ss.etiquetas.Hitos_Pt === 'CODIGO' && !JSON.stringify(ss).includes('tk-a'),
         'lo elegido queda en la sesion (sin tokens): ' + ss.rasters.map(r => r.nombre + ':' + r.origen.tipo).join(', ') + '; ' + ss.servicios.length + ' servicios');
      ok(R.vuelta_t != null && R.vuelta.activo && R.vuelta.ras.includes('DEM-FORMA.tif|forma') && R.vuelta.srv.length === 2 && /Del equipo hay que volver a elegir: dem-utm17s\.tif, orto-utm17s\.tif/.test(R.vuelta.aviso) && R.vuelta.corteM === 40 && R.vuelta.etq.Hitos_Pt === 'CODIGO',
         'al VOLVER A ENTRAR: el suelo, el .tif de Forma, los servicios y las etiquetas vuelven solos; lo del equipo se dice que hay que volver a elegirlo · ' + R.vuelta.aviso);
      const AG = R.archGis, AS = R.archGisS3;
      ok(AG.ras && AG.ras[1] === 'imagen' && AG.ras[2] === 5 && AG.ras[3] === 'Forma: 05 GIS' && AG.ras[4] === 'forma' && /En el Visor GIS \(imagen\)/.test(AG.txt) && AG.win && AS.pedidos >= 2 && AS.sinRango === 0 && AS.bytes < ortoBuf.length,
         'ARCHIVOS GIS (Forma): un .tif va al Visor GIS leido por partes (' + AS.pedidos + ' pedidos, ' + Math.round(AS.bytes / 1024) + ' de ' + Math.round(ortoBuf.length / 1024) + ' KB: solo lo que se ve), y su ventana se abre sola');
      const GF = R.gdbForma;
      ok(R.zip.activo && R.zip.z3d.every(Boolean), '   (revision) una geodatabase agregada con el suelo puesto se dibuja en el 3D de una vez (la linea con Z a su cota)');
      ok(R.zip_t != null && R.zip.n === 5 && R.zip.grupos.includes('proyecto-prueba.gdb / PAQUETE_E1') && GF.hechas && GF.hechas.length === 5 && GF.pedidos === 14 && GF.n === 10 && GF.grupos.includes('ESTUDIO_DEFINITIVO.gdb / PAQUETE_E1'),
         'una geodatabase en .zip (del equipo) y una CARPETA .gdb DE FORMA (se bajan solo el catalogo y las tablas de las capas: ' + GF.pedidos + ' de ' + (GF.tablas || '?') + ' archivos): las mismas 5 capas, con su conjunto · ' + (GF.e || GF.grupos.join(' | ')));
      ok(R.refed_t != null && R.refed.ras.join() === 'DEM-FORMA.tif|forma,ORTO-2026.tif|forma' && R.refed.srv === 2 && R.refed.capas === 0 && R.refed.modo === 'gis' && R.refed.emp.every(e => /^coordenadas reales \(GIS\)/.test(e)),
         'al VOLVER A FEDERAR el mismo proyecto: sigue "Coordenadas reales (GIS)" -el que eligio quien federa, no el que dejo una vista ajena-, los .tif de Forma y los servicios (las capas, como siempre, se vuelven a abrir) · ' + JSON.stringify(R.refed || 'no volvio').slice(0, 400));
      ok(R.visitante.soy && !R.visitante.win && R.visitante.dlg.some(d => /no esta disponible para visitantes/.test(d)), 'un VISITANTE no abre el Visor GIS (se le dice)');
      ok(!R.err.length && !R.dialogos.length, 'sin errores en la pagina ni avisos que bloqueen' + (R.err.length ? ': ' + R.err.join(' | ') : '') + (R.dialogos.length ? ' · dialogos: ' + R.dialogos.join(' | ') : ''));
    }
  } else { proc.kill(); aps.close(); try { fs.unlinkSync(envoltorio); } catch (e) {} }
  if (fallos) { console.log('\n== ' + fallos + ' FALLOS =='); process.exit(1); }
  console.log('\n== v1.424 EN ORDEN ==');
})().catch(e => { console.log('FALLO excepcion: ' + (e && e.stack || e)); process.exit(1); });
