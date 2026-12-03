/*
 * BATERIA v1.397 — MUCHOS MODELOS PESADOS: LA MEMORIA DEL VISOR.
 *
 * Lo que dijo Erick: "cuando cargo el modelo de arquitectura principal [1,5 GB], 5 modelos de equipamiento, 1 plano de
 * estructuras y quiero superponer un plano de equipamiento sobre el modelo, me aparece ese mensaje [Edge: 'Esta pagina
 * tiene problemas - Out of Memory'] ... ¿hay alguna forma de mejorar el uso del visor para cuando se tengan muchos
 * modelos pesados? porque de caso contrario no podre federar todos los modelos del Hospital La Caleta".
 *   1. El codigo.
 *   2. Unidad: la lamina del plano (pesado y liviano), la cache de interferencias con tope (y lo que pesa cada entrada),
 *      el presupuesto del indice entero, el canario del PC (uno por pestana; una pestana viva no cuenta como caida), los
 *      elementos de unos niveles, el mapa y su resumen, y la comprobacion de la carga parcial.
 *   3. El servidor REAL y el visor: "Memoria del visor", "Cargar solo algunos niveles" (y al volver a entrar, y pasar de
 *      un piso a otro), el mapa de niveles que se arma solo, ANADIR modelos a una sesion por niveles, la lista de otra
 *      vista, un visor de Autodesk que no respetara la lista, el plano superpuesto (pesado y liviano; lo que se suelta,
 *      el PDF anterior), y la pagina que murio a mitad de una carga (de verdad: el proceso de la pestana se cae).
 */
const fs = require('fs'), cp = require('child_process'), os = require('os'), path = require('path'), http = require('http'), vm = require('vm');
const { VISOR_FALSO, threeMin, b64 } = require('./pruebas-datos/autodesk-de-mentira');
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
/** El cuerpo de una funcion (con sus llaves), buscada por su cabecera exacta (vale con sangria). */
const cuerpo = (src, cabecera) => {
  const i = src.indexOf(cabecera);
  if (i < 0) return '';
  let j = src.indexOf('{', i), prof = 0;
  for (; j < src.length; j++) { if (src[j] === '{') prof++; else if (src[j] === '}' && --prof === 0) break; }
  return src.slice(i, j + 1);
};
const MB = 1048576;
/** Un plano A0 (2384 x 3370 pt) con N trazos (y un rectangulo si se pide): para la lamina superpuesta. */
function pdfPlano(n, titulo, rect) {
  return new Promise((res, rej) => {
    try {
      const PDF = require('pdfkit'), d = new PDF({ size: [2384, 3370], margin: 0 }), trozos = [];
      d.on('data', t => trozos.push(t)); d.on('end', () => res(Buffer.concat(trozos))); d.on('error', rej);
      d.fontSize(40).text(titulo, 120, 120);
      for (let i = 0; i < n; i++) {
        if (i % 2) d.moveTo(200, 300 + i * 14).lineTo(2200, 300 + i * 14).stroke();
        else d.moveTo(200 + i * 9, 300).lineTo(200 + i * 9, 3100).stroke();
      }
      if (rect) d.rect(600, 900, 800, 500).stroke();
      d.end();
    } catch (e) { rej(e); }
  });
}

(async () => {
  console.log('--- 1. El codigo ---');
  const app = leer('public/js/app.js'), plk = leer('public/js/planolink.js'), disp = leer('public/js/dispositivo.js'), aj = leer('public/js/ajustes.js');
  const mem = leer('public/js/memoria.js'), html = leer('public/index.html'), srv = leer('server.js'), vis = leer('public/js/vistas.js');
  ok(plk.includes('const SUP_LADO_MAX = 4096;') && plk.includes('const SUP_BYTES_MAX = 64e6;') && plk.includes('const SUP_LADO_LIVIANO = 8192;') && plk.includes('const SUP_BYTES_LIVIANO = 256e6;') &&
     plk.includes('const NIT_BYTES_MAX = 64e6;') && plk.includes('const factor = factorLamina(v1.width, v1.height, maxTex, !pesado);') && plk.includes('function federacionPesada(docs, ms) {') &&
     !plk.includes('380e6) factor *= 0.85') && plk.includes('while (S > 0.05 && (bw * S) * (bh * S) * 4 > NIT_BYTES_MAX) S *= 0.9;'),
     'planolink.js: la lamina base hasta 4.096 px y 64 MB con un federado pesado (8.192 px y 256 MB con uno liviano; antes, hasta la guarda de 380 MB); el parche de nitidez, hasta 64 MB');
  ok(plk.includes('function sueltaTextura(tex) {') && plk.includes('function liberaSuperpuesto() {') && plk.includes('function memoriaPlano() {') &&
     /function quitaParcheNitidez\(\) \{[\s\S]{0,500}sueltaTextura\(viejo\.material && viejo\.material\.map\)/.test(plk) &&
     /apagaSuperpuesto\(true\);\s*\/\/[^\n]*\n[^\n]*\n\s*liberaSuperpuesto\(\);/.test(plk),
     'planolink.js: lo que se reemplaza se SUELTA (textura en la tarjeta y lienzo): el parche viejo, la lamina de otra pagina, la del plano anterior');
  ok(plk.includes("if (!SUP.segs || SUP.segsPage !== page) {") && plk.includes('SUP.segs = await extraeSegmentosPdf(page, 300000);') && plk.includes('try { page.cleanup(); } catch (e) {}') &&
     plk.includes('if (!SUP.tex || SUP.texPage !== page) {') && !plk.includes('SUP.segsPag !== pdfPage'),
     'planolink.js: los trazos y la lamina van atados a la PAGINA de ese PDF (antes, al numero: otro PDF heredaba las lineas del anterior); la lista de operaciones se suelta');
  ok(plk.includes("if ($('plDiag')) $('plDiag').onclick = () => {"),
     "planolink.js: si el boton Diagnostico ya no esta (quien no es administrador), no se engancha: antes fallaba ahi y el plano superpuesto no llegaba a cargarse");
  ok(plk.includes('if (bw * bh > 0.5 * PL.vp.width * PL.vp.height) {') && plk.includes('for (let iy = 0; iy <= 4; iy++) {') && plk.includes('if (enVp1.length < 4) {') &&
     plk.includes('const pagina = SUP.page;') && plk.includes('if (!SUP.activo || SUP.page !== pagina) { cv.width = 0; cv.height = 0; NIT.ocupado = false; return; }'),
     'planolink.js: el parche de nitidez mira una rejilla de 5 x 5 puntos (en vista oblicua tambien) y no se pega si mientras se dibujaba se quito el superpuesto o se cambio de plano');
  ok(app.includes("if (viejo && viejo !== pdfDoc && !(typeof SUP !== 'undefined' && SUP && SUP.doc === viejo)) {") && app.includes('setTimeout(() => { try { viejo.destroy(); } catch (e) {} }, 0);'),
     'app.js: al abrir otro plano, el PDF anterior se SUELTA (salvo que siga superpuesto: entonces lo suelta liberaSuperpuesto)');
  ok(app.includes('class CacheTris extends Map {') && app.includes('const trisCache = new CacheTris(TRIS_CACHE_MAX);') && app.includes('const TRIS_CACHE_MAX = 256 * 1048576;') &&
     app.includes('const TRIS_SOBRECOSTE = 96;'),
     'app.js: la cache de triangulos de las interferencias con tope (256 MB, contando lo que pesa cada entrada; suelta lo que hace mas que no se usa)');
  ok(app.includes('const yaHay = from ? entradasIndice() : 0;') && (app.includes('if (!indiceCompleto && decideEsenciales(util, yaHay, topeEnt)) soloEsenciales = true;') || app.includes('if (!indiceCompleto && !liviano && decideEsenciales(util, yaHay, topeEnt)) soloEsenciales = true;')) &&
     app.includes('if (yaHay && soloEsenciales && !decideEsenciales(util, 0, topeEnt))') && app.includes("AVISOS_FIN_INDICE.push('Índice: lo añadido entró con las propiedades útiles"),
     'app.js: el presupuesto del indice es del indice ENTERO al anadir modelos (y si por eso lo nuevo entra esencial, se dice)');
  ok(app.includes('const IDS_PARCIALES = new WeakMap();') && app.includes('if (idsP && idsP.length && !otraVista) {\n          IDS_ENVIADOS.add(it);') &&
     app.includes('opts.ids = Array.from(idsP);') && app.includes('} else IDS_ENVIADOS.delete(it);') &&
     app.includes('const otraVista = !!(idsP && idsP.vista && it.__vista && idsP.vista !== it.__vista);') &&
     app.includes('function compruebaParcial(m, ids, piezasAntes) {') && app.includes('try { verificaParciales(firstNew); }') &&
     app.includes('const soloEstos = (typeof conjuntoParcial === \'function\') ? conjuntoParcial(mi) : null;') &&
     app.includes("try { if (append && typeof nivelesAlAnadir === 'function') nivelesAlAnadir(items); } catch (e) {}") &&
     app.includes('  next();                                  // v1.204: el arranque de siempre'),
     'app.js: la carga "por niveles" (opcion ids, solo si la lista es de la vista que se carga), comprobada tras cargar; el indice solo con lo cargado; al anadir, se ofrece por niveles');
  ok(disp.includes("const CANARIO_PC = 'visor.cargaPc';") && disp.includes("const MI_CANARIO = CANARIO_PC + '.' + TAB;") && disp.includes("canalPc = new BroadcastChannel('visor-carga');") &&
     disp.includes("TAB_PREVIO = sessionStorage.getItem('visor.pestana'); sessionStorage.setItem('visor.pestana', TAB);") && disp.includes('const LATIDO_MS = 4000, PARADO_MS = 30000;') &&
     disp.includes('window.cargaPcTerminaTipo = (tipo, previo) => {') &&
     disp.includes('window.cargaPcQueCayo = async () => {') && disp.includes("window.addEventListener('pagehide', () => { if (!MOVIL) window.cargaPcTermina(); });") &&
     /const EXCLUIR = new Set\(\[META, 'vbim\.ligero\.sugerido', 'visor\.cargaMovil'(, '[^']+')*\]\);/.test(aj) && aj.includes("k.indexOf('visor.cargaPc') !== 0") &&
     app.includes('cayoPc = await cargaPcQueCayo();') && app.includes("const caidaDeCarga = !!(cayoPc && cayoPc.tipo !== 'plano' && cayoPc.tipo !== 'mapa');") &&
     app.includes("cargaPcEmpieza('modelos', todos.map(x => x && x.name), mb);") && plk.includes("cargaPcEmpieza('plano',") && mem.includes("canPrevio = cargaPcEmpieza('mapa', [doc.name || '']);"),
     'el canario del PC: uno por pestana (con latido), antes de cargar modelos, superponer un plano o armar un mapa de niveles; si una pestana murio a mitad, no se reabre sola; no viaja al servidor');
  ok(app.includes("(esEsencial.todos = ESENCIALES.concat((typeof CANON !== 'undefined') ? CANON.map(c => c.name).filter(Boolean) : []));") &&
     app.includes("modelInfo[cur.mi].indiceIncompleto = true;") && app.includes('incompleto(w);   // v1.397') && app.includes('sinSuIndice();') &&
     mem.includes('if (inf.indiceIncompleto) return false;') && mem.includes('function nivelesEnUso() {') && mem.includes('if (preparando || W.__sinMapasSolos || ocupado() || (D && D.hidden) || !nivelesEnUso()) return;') &&
     mem.includes("try { if (typeof equipoLigero === 'function' && equipoLigero()) return; } catch (e) {}") && mem.includes('async function armaMapasAhora() {') && mem.includes('id="memArmaMapas"') &&
     disp.includes("return { mantiene: true };") && disp.includes('if (c && c.id && vivos.has(c.id)) continue;') &&
     app.includes('IDS_PARCIALES.delete(it);   // la proxima carga vuelve a leer la lista') && app.includes('if (!out.aplicado && conGeo && dentro > 0 && dentroGeo >= dentro * 0.5') &&
     cuerpo(mem, 'function recargaSesion(docs) {').includes('loadModels(docs, false);') && !cuerpo(mem, 'function recargaSesion(docs) {').includes('saveSession()'),
     'el indice esencial guarda TODO lo que da el nivel; un indice a medias no da mapa; los mapas solos, solo si se usan los niveles; la carga por niveles se comprueba tambien por la geometria');
  ok(fs.existsSync('public/js/memoria.js') && /<button id="btnMemoria" class="tb"[^>]*>Memoria<\/button>/.test(html) && html.includes('id="btnMemoriaModelos"') &&
     /js\/memoria\.js\?v=548/.test(html) && html.indexOf('js/ventanas.js?v=') < html.indexOf('js/memoria.js?v=') && mem.includes('function memIdsDeNiveles(o) {') &&
     mem.includes("W.idsGuardadosDe = idsGuardadosDe;") && mem.includes('W.nivelesAlAnadir = nivelesAlAnadir;') && mem.includes('async function preparaMapas() {') &&
     mem.includes("const IDB = { nombre: 'visor-niveles', version: 2, mapas: 'mapas', resumenes: 'resumenes', db: null };") && mem.includes('function siOcupado() {'),
     'index.html: boton "Memoria" en la barra de arriba (y en Modelos en proyecto) y memoria.js, despues de ventanas.js (la ventana se mueve y cambia de tamano)');
  ok(vis.includes('d.soloNiveles ? { soloNiveles: { niveles: (d.soloNiveles.niveles || []).slice(), sinNivel: !!d.soloNiveles.sinNivel } } : {}'),
     'vistas.js: una vista guardada recuerda si sus modelos iban por niveles (y cuales)');
  ok(srv.includes('storageSize: +ta.storageSize || 0,   // v1.397') && app.includes('storageSize: +it.storageSize || 0 });   // v1.397'),
     'server.js: cada archivo lleva su peso (storageSize) y viaja con el modelo elegido');
  ok(/js\/app\.js\?v=548/.test(html) && /js\/planolink\.js\?v=548/.test(html) && !/\?v=465/.test(html), 'token de cache 466');

  console.log('--- 2. Unidad ---');
  // 2a) la lamina
  const P = {};
  vm.createContext(P);
  const iL = plk.indexOf('const SUP_LADO_MAX'), fL = plk.indexOf('\n', plk.indexOf('const NIT_BYTES_MAX'));
  vm.runInContext(plk.slice(iL, fL) + '\n' + fn(plk, 'factorLamina') + fn(plk, 'federacionPesada') + '\nthis.F = { factorLamina, federacionPesada };', P);
  const viejo = (w, h, maxTex) => { let f = Math.min(6, maxTex / Math.max(w, h)); while (f > 1 && (w * f) * (h * f) * 4 > 380e6) f *= 0.85; return f; };
  const casos = [['A0 vertical', 2384, 3370], ['A0 apaisado', 3370, 2384], ['A1', 2384, 1684], ['cuadrado grande', 3370, 3370], ['A3', 1191, 842], ['A4', 595, 842], ['hoja enorme', 6000, 4000]];
  const malos = [], filas = [];
  for (const [n, w, h] of casos) {
    for (const mt of [16384, 8192, 4096, 2048]) {
      for (const liv of [false, true]) {
        const f = P.F.factorLamina(w, h, mt, liv), lado = Math.max(w, h) * f, bytes = w * f * h * f * 4;
        const L = liv ? 8192 : 4096, T = liv ? 256e6 : 64e6;
        if (!(f > 0 && f <= 6 && Math.ceil(lado) <= Math.min(mt, L) && Math.ceil(w * f) * Math.ceil(h * f) * 4 <= T + 4 * (w * f + h * f + 1))) malos.push([n, mt, liv, f, lado, bytes]);
        if (mt === 16384 && !liv) filas.push(n + ': ' + Math.round(bytes / MB) + ' MB (antes ' + Math.round(w * viejo(w, h, mt) * h * viejo(w, h, mt) * 4 / MB) + ' MB)');
      }
    }
  }
  const fA0 = P.F.factorLamina(2384, 3370, 16384), bA0 = 2384 * fA0 * 3370 * fA0 * 4, bA0v = 2384 * viejo(2384, 3370, 16384) * 3370 * viejo(2384, 3370, 16384) * 4;
  const fA0l = P.F.factorLamina(2384, 3370, 16384, true), bA0l = 2384 * fA0l * 3370 * fA0l * 4;
  ok(!malos.length && Math.round(Math.max(2384, 3370) * fA0) === 4096 && bA0 < 50 * MB && bA0v > 250 * MB && Math.ceil(3370 * fA0l) === 8192 && bA0l < 200 * MB,
     'la lamina base: con un federado pesado, lado mayor <= 4.096 px y <= 64 MB (un A0 con una tarjeta normal: de ' + Math.round(bA0v / MB) + ' MB a ' + Math.round(bA0 / MB) +
     ' MB); con uno liviano, <= 8.192 px y <= 256 MB (' + Math.round(bA0l / MB) + ' MB)' + (malos.length ? ': ' + JSON.stringify(malos) : ''));
  console.log('       ' + filas.join(' · '));
  const pz = (n, geo) => ({ getFragmentList: () => ({ fragments: { fragId2dbId: { length: n } } }), getGeometryList: () => ({ geomMemory: (geo || 0) * MB }) });
  ok(P.F.federacionPesada([{ storageSize: 1536 * MB }], [pz(1000)]) === true && P.F.federacionPesada([{ storageSize: 50 * MB }], [pz(1000)]) === false &&
     P.F.federacionPesada([{ storageSize: 50 * MB }], [pz(400000)]) === true && P.F.federacionPesada([{}], [pz(10, 900)]) === true &&
     P.F.federacionPesada([{}, {}, {}, {}], [pz(1), pz(1), pz(1), pz(1)]) === true,
     '   pesado = mas de 1 GB en archivos, 300.000 piezas, 800 MB de geometria o 4 modelos (el de La Caleta lo es); un modelo chico, liviano');
  // 2b) la cache de triangulos
  const C = {};
  vm.createContext(C);
  const iT = app.indexOf('const TRIS_CACHE_MAX'), fT = app.indexOf('\n', app.indexOf('const trisCache = new CacheTris('));
  vm.runInContext(app.slice(iT, fT) + '\nthis.T = { CacheTris, trisCache, TRIS_CACHE_MAX, TRIS_SOBRECOSTE };', C);
  const ca = new C.T.CacheTris(1000000);   // 1 MB
  for (let i = 0; i < 10; i++) ca.set('0:' + i, new Float32Array(50000));   // 200 KB cada una
  const quedan = [...ca.keys()];
  ca.get('0:6');                                                         // usada: pasa al final
  ca.set('0:10', new Float32Array(50000)); ca.set('0:11', 'grande'); ca.set('0:12', null);
  const tras = [...ca.keys()];
  ok(ca.bytes <= 1000000 && quedan.length < 10 && quedan[quedan.length - 1] === '0:9' && !quedan.includes('0:0') && tras.includes('0:6') && tras.includes('0:10') &&
     ca.get('0:11') === 'grande' && ca.has('0:12') && ca.get('0:12') === null && ca.soltados > 0 && C.T.trisCache.tope === 256 * MB,
     'la cache de triangulos no pasa de su tope: suelta las piezas usadas hace mas tiempo (las recien usadas se quedan); "grande" y null siguen valiendo; la del visor, 256 MB');
  const suma = () => [...ca.values()].reduce((s, v) => s + 96 + ((v && v.byteLength) || 0), 0);
  ok(ca.bytes === suma() && C.T.TRIS_SOBRECOSTE === 96, '   cada entrada cuenta lo suyo mas 96 bytes (la clave y el objeto), tambien las que no tienen triangulos');
  ca.clear();
  for (let i = 0; i < 20000; i++) ca.set('1:' + i, null);                // 20.000 piezas sin malla: antes "no pesaban nada"
  ok(ca.bytes <= 1000000 && ca.size < 20000 && ca.bytes === suma() && ca.has('1:19999') && !ca.has('1:0'),
     '   20.000 piezas sin malla (null) ya no se cuelan sin contar: la cache tambien las suelta (' + ca.size + ' quedan)');
  ca.delete('1:19999'); ca.delete('no-esta');
  ok(ca.bytes === suma(), '   borrar una entrada (o una que no esta) deja la cuenta exacta');
  ca.clear();
  ok(ca.bytes === 0 && ca.size === 0, '   y al vaciarla vuelve a cero');
  // 2c) el presupuesto del indice entero, la comprobacion de la carga parcial
  const A = {};
  vm.createContext(A);
  vm.runInContext(fn(app, 'decideEsenciales') + fn(app, 'enListaOrdenada') + fn(app, 'compruebaParcial') + '\nthis.A = { decideEsenciales, compruebaParcial, enListaOrdenada };', A);
  ok(A.A.decideEsenciales(30e6, 0, 60e6) === false && A.A.decideEsenciales(30e6, 40e6, 60e6) === true && A.A.decideEsenciales(70e6, 0, 60e6) === true,
     'el presupuesto del indice (60 M entradas) cuenta lo que ya hay: 30 M nuevas solas caben; sobre 40 M ya indexadas, entran con el indice esencial');
  const mod = (f2d) => ({ getFragmentList: () => ({ fragments: { fragId2dbId: Int32Array.from(f2d) } }) });
  const r1 = A.A.compruebaParcial(mod([5, 6, 7, 7]), [5, 6, 7, 8], 12), r2 = A.A.compruebaParcial(mod([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]), [5, 6, 7], 12),
        r3 = A.A.compruebaParcial(mod([]), [5], 12), r4 = A.A.compruebaParcial(mod([5, 6, 7, 99]), [5, 6, 7], 0);
  const L1 = A.A.enListaOrdenada(Int32Array.from([2, 5, 9, 40])), L2 = A.A.enListaOrdenada([9, 2, 40, 5]);
  ok(r1.aplicado === true && r1.piezas === 4 && r1.fuera === 0 && r2.aplicado === false && r2.fuera === 9 && r3.aplicado === true && r3.piezas === 0 && r4.aplicado === false &&
     [2, 5, 9, 40].every(x => L1.has(x) && L2.has(x)) && ![1, 3, 10, 41, 0].some(x => L1.has(x) || L2.has(x)),
     'la carga parcial se COMPRUEBA contando piezas: solo las de la lista = aplicada; todas (Autodesk ignoro la lista) = no; ninguna pieza (esos niveles sin geometria) = aplicada; sin saber cuantas tenia entero, cualquier pieza de fuera = no');
  // y por la geometria: Autodesk deja todas las piezas en su lista pero solo trae la geometria de las pedidas
  // (30 elementos pedidos, 60 de fuera; mallaDe: la malla de cada pieza, que Autodesk COMPARTE entre piezas iguales)
  const pedidos = Array.from({ length: 30 }, (x, i) => i + 1), todos90 = Array.from({ length: 90 }, (x, i) => i + 1);
  const modG = (f2d, conGeo, mallaDe) => ({ getFragmentList: () => ({ fragments: { fragId2dbId: Int32Array.from(f2d) },
    getGeometry: (f) => (conGeo(f2d[f], mallaDe ? mallaDe(f2d[f]) : null) ? {} : null), getGeometryId: mallaDe ? (f) => mallaDe(f2d[f]) : undefined }) });
  const g1 = A.A.compruebaParcial(modG(todos90, (id) => id <= 30), pedidos, 0);
  const g2 = A.A.compruebaParcial(modG(todos90, () => true), pedidos, 0);
  const g3 = A.A.compruebaParcial(modG(todos90, () => false), pedidos, 0);
  // un tercio de las piezas comparten 4 mallas (la misma puerta en todos los pisos): las de fuera con esas mallas tienen geometria
  const malla = (id) => (id % 3 === 0 ? 'c' + (id % 4) : 'u' + id), cargadas = new Set(pedidos.map(malla));
  const g4 = A.A.compruebaParcial(modG(todos90, (id, mm) => cargadas.has(mm), malla), pedidos, 0);
  const g4sin = A.A.compruebaParcial(modG(todos90, (id) => cargadas.has(malla(id))), pedidos, 0);   // (sin saber que malla usa cada pieza)
  const g5 = A.A.compruebaParcial(modG(todos90, () => true, (id) => 'c' + (id % 4)), pedidos, 0);   // todas comparten: no se puede decidir
  ok(g1.aplicado === true && g1.porGeometria === true && g1.piezas === 30 && g1.listadas === 90 && g2.aplicado === false && !g2.porGeometria && g3.aplicado === false && !g3.porGeometria,
     '   y por la GEOMETRIA: si Autodesk lista todas las piezas pero solo trae la geometria de las pedidas, cuenta como aplicada; si trae la de todas, no; si no se puede medir (ninguna trae geometria), manda la cuenta de piezas');
  ok(g4.aplicado === true && g4.porGeometria === true && g4.compartidas > 0 && g4sin.aplicado === false && g5.aplicado === false && !g5.porGeometria,
     '   con las MALLAS COMPARTIDAS de SVF2 (la misma puerta en otro piso tiene geometria porque la trajo la pedida): esas no cuentan; si todo comparte malla, no se decide por la geometria');
  // el indice esencial guarda todo lo que da el nivel (antes perdia "Restriccion de base" y "Nivel de base")
  const ES = {};
  vm.createContext(ES);
  const iC = app.indexOf('const CANON = ['), fC = app.indexOf('\n];', iC) + 3, iE = app.indexOf('const ESENCIALES = ['), fE = app.indexOf('\n];', iE) + 3;
  vm.runInContext(app.slice(iC, fC) + '\n' + app.slice(iE, fE) + '\n' + fn(app, 'esEsencial') + '\nthis.e = esEsencial; this.C = CANON;', ES);
  const nivelSi = ['Restricción de base', 'Restriccion de base', 'Nivel de base', 'Nivel de planificación', 'Nivel', 'Nivel de referencia', 'Level', 'Base Constraint', 'Restricción inferior'];
  const canonNivel = ES.C.find(c => c.label === 'Nivel').name;
  ok(nivelSi.every(n => ES.e(n, 'Restricciones') && canonNivel.test(n)) && ES.e('Categoría', 'Elemento') && ES.e('Material estructural', 'Materiales') && !ES.e('_Author', 'Tipo de Revit'),
     'el indice ESENCIAL (el de los modelos grandes) guarda TODO lo que da el nivel: "Restricción de base" (muros), "Nivel de base" (columnas), "Nivel de planificación"... (antes los perdia y esos elementos quedaban sin nivel)');
  // 2d) el canario del PC (dispositivo.js real): uno por pestana; las vivas contestan por el canal
  const bus = new Set();
  class CanalFalso {
    constructor(n) { this.n = n; this.l = []; this.vivo = true; bus.add(this); }
    addEventListener(t, f) { this.l.push(f); } removeEventListener(t, f) { this.l = this.l.filter(x => x !== f); }
    postMessage(m) { for (const o of bus) if (o !== this && o.n === this.n && o.vivo) setTimeout(() => { if (o.vivo) o.l.slice().forEach(f => f({ data: m })); }, 5); }
  }
  // (sessionStorage: el de la pestana, que sobrevive a recargarla; los relojes del latido, de mentira: aqui no corren)
  const equipo = (ua, alm, ses) => {
    const almacen = alm || new Map(), sesion = ses || new Map(), oy = {};
    let canal = null;
    const almDe = (m) => ({ getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k),
                            key: (i) => { const ks = [...m.keys()]; return i < ks.length ? ks[i] : null; }, get length() { return m.size; } });
    const ctx = { window: { addEventListener: (t, f) => { oy[t] = f; } }, navigator: { userAgent: ua, maxTouchPoints: /iPhone/.test(ua) ? 5 : 0 }, screen: { width: 1920, height: 1080 },
      localStorage: almDe(almacen), sessionStorage: almDe(sesion),
      BroadcastChannel: function (n) { canal = new CanalFalso(n); return canal; },
      location: { search: '' }, URLSearchParams, Date, JSON, Math, setTimeout, clearTimeout, setInterval: () => 1, clearInterval: () => {}, confirm: () => true,
      document: { documentElement: { classList: { add() {}, remove() {} } }, querySelector: () => null, head: { appendChild() {} }, createElement: () => ({}), body: null, addEventListener() {}, getElementById: () => null } };
    vm.createContext(ctx); vm.runInContext(disp, ctx);
    return { w: ctx.window, almacen, sesion, oy, cae: () => { if (canal) canal.vivo = false; } };
  };
  const canarios = (alm) => [...alm.keys()].filter(k => k.indexOf('visor.cargaPc.') === 0);
  const envejece = (alm, k, ms) => { const c = JSON.parse(alm.get(k)); c.t -= ms; c.v -= ms; alm.set(k, JSON.stringify(c)); };
  const UAPC = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/128.0 Safari/537.36 Edg/128.0';
  const alm = new Map();
  const E1 = equipo(UAPC, alm);
  E1.w.cargaPcEmpieza('modelos', ['ARQ.rvt', 'EQ-01.rvt'], 1700);
  const k1 = canarios(alm), c1 = JSON.parse(alm.get(k1[0]) || '{}');
  const E2 = equipo(UAPC, alm);                                         // otra pestana mientras la primera sigue cargando
  const enOtra = await E2.w.cargaPcQueCayo();
  ok(k1.length === 1 && c1.v === c1.t && enOtra === null && canarios(alm).join() === k1.join(),
     'el canario del PC es POR PESTANA (' + (k1[0] || '').replace(/\.[^.]+$/, '.<pestana>') + ', con latido): otra pestana que se abre mientras una carga no cree que "la pagina murio" (la que carga contesta que sigue viva)');
  E1.cae();                                                             // la pagina que cargaba se cae (sin memoria): ya no contesta
  const E3 = equipo(UAPC, alm);
  const reciente = await E3.w.cargaPcQueCayo();
  ok(reciente === null && canarios(alm).length === 1,
     '   una pestana que no contesta pero cuyo latido es reciente (puede estar ocupada en un paso largo, o congelada en segundo plano) NO se da por muerta ni se le borra el canario');
  envejece(alm, k1[0], 31000);                                          // su latido lleva mas de 30 s parado: murio
  const E4 = equipo(UAPC, alm);
  const cayo = await E4.w.cargaPcQueCayo();
  ok(cayo && cayo.tipo === 'modelos' && cayo.n.join() === 'ARQ.rvt,EQ-01.rvt' && cayo.total === 2 && cayo.mb === 1700 && !canarios(alm).length && (await E4.w.cargaPcQueCayo()) === null,
     '   si no contesta y su latido lleva mas de 30 s parado, murio a mitad de la carga: al volver se sabe (que modelos, cuantos, cuanto pesaban) y se avisa UNA vez');
  // la MISMA pestana que se recarga tras caerse (el caso de siempre: "Esta pagina tiene problemas" > Volver a cargar)
  const aS = new Map(), sS = new Map();
  const P1 = equipo(UAPC, aS, sS);
  P1.w.cargaPcEmpieza('modelos', ['ARQ-1.5GB.nwd'], 1536);
  const idP1 = (canarios(aS)[0] || '').slice('visor.cargaPc.'.length);
  P1.cae();
  const P2 = equipo(UAPC, aS, sS);                                      // misma pestana (su sessionStorage), recien recargada
  const propia = await P2.w.cargaPcQueCayo();
  ok(idP1 && propia && propia.n.join() === 'ARQ-1.5GB.nwd' && !canarios(aS).length && sS.get('visor.pestana') && sS.get('visor.pestana') !== idP1,
     '   la MISMA pestana recargada tras caerse lo sabe al instante, aunque su latido sea reciente (su pagina anterior no se cerro normal: no hubo pagehide)');
  // "Duplicar pestaña": la copia hereda el sessionStorage de la original, que sigue viva cargando
  const aD = new Map(), sD = new Map();
  const O1 = equipo(UAPC, aD, sD);
  O1.w.cargaPcEmpieza('modelos', ['ORIGINAL.rvt'], 10);
  const O2 = equipo(UAPC, aD, new Map(sD));
  const dup = await O2.w.cargaPcQueCayo();
  ok(dup === null && canarios(aD).length === 1,
     '   "Duplicar pestana" (la copia hereda el sessionStorage de la original): la original sigue viva y contesta, asi que no se da por caida ni se le borra el canario');
  const a2 = new Map(), E5 = equipo(UAPC, a2);
  E5.w.cargaPcEmpieza('plano', ['EQ-PLANO.pdf']); E5.w.cargaPcTermina();
  const E6 = equipo(UAPC, a2); E6.w.cargaPcEmpieza('modelos', ['A.rvt']); E6.oy.pagehide();
  ok(!canarios(a2).length && (await equipo(UAPC, a2).w.cargaPcQueCayo()) === null,
     '   si termino bien, o si la pagina se cerro NORMAL (recargar, cerrar la pestana: pagehide), no queda nada que avisar');
  const a3 = new Map(), E7 = equipo(UAPC, a3);
  E7.w.cargaPcEmpieza('modelos', ['A.rvt'], 10); const prev = E7.w.cargaPcEmpieza('plano', ['P.pdf']);
  const durantePlano = JSON.parse(a3.get(canarios(a3)[0]) || '{}').tipo;
  E7.w.cargaPcTermina(prev); const trasPlano = JSON.parse(a3.get(canarios(a3)[0]) || '{}').tipo;
  E7.w.cargaPcTerminaTipo('mapa', null); const trasMapaAjeno = JSON.parse(a3.get(canarios(a3)[0]) || '{}').tipo;
  E7.w.cargaPcTerminaModelos();
  a3.set('visor.cargaPc.vieja', JSON.stringify({ t: Date.now() - 7 * 3600000, id: 'vieja', tipo: 'modelos', n: ['X.rvt'] }));
  // y un plano que se superpone DESPUES, sin carga en curso: su canario, y al terminar se retira
  const a4 = new Map(), E8 = equipo(UAPC, a4);
  const p8 = E8.w.cargaPcEmpieza('plano', ['P.pdf']); const soloPlano = JSON.parse(a4.get(canarios(a4)[0]) || '{}').tipo; E8.w.cargaPcTermina(p8);
  ok(prev && prev.mantiene === true && durantePlano === 'modelos' && trasPlano === 'modelos' && trasMapaAjeno === 'modelos' && !canarios(a3).filter(k => k !== 'visor.cargaPc.vieja').length &&
     soloPlano === 'plano' && !canarios(a4).length && (await equipo(UAPC, a3).w.cargaPcQueCayo()) === null && !a3.has('visor.cargaPc.vieja'),
     '   con una carga de modelos en curso, superponer un plano (o armar un mapa) no pisa su canario (manda la carga, que lo retira al terminar); sin carga, el plano lleva el suyo; uno de hace mas de 6 horas se borra sin avisar');
  const aM = new Map(), EM = equipo('Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1', aM);
  EM.w.cargaPcEmpieza('modelos', ['A.rvt']);
  ok(!canarios(aM).length && (await EM.w.cargaPcQueCayo()) === null && typeof EM.w.movilCargaQueCayo === 'function',
     '   en celular y tableta manda el canario de siempre (v1.271)');
  const S0 = {};
  vm.createContext(S0);
  const iP = aj.indexOf('const PREFIJOS'), fS = aj.indexOf('\n', aj.indexOf('const sincroniza = '));
  vm.runInContext(aj.slice(iP, fS) + '\nthis.s = sincroniza;', S0);
  ok(S0.s('visor.cargaPc') === false && S0.s('visor.cargaPc.k2j3h4') === false && S0.s('visor.cargaMovil') === false && S0.s('visor_session') === true && S0.s('vbim.img') === true,
     '   los canarios son de ESTE equipo: no viajan al servidor (ajustes.js); la sesion y los ajustes, si');
  // 2e) los elementos de unos niveles (memoria.js real)
  const M = require('./public/js/memoria.js');
  const MSTEP = 10000000, enc = (mi, id) => mi * MSTEP + id, dec = { mi: (k) => Math.floor(k / MSTEP), id: (k) => k % MSTEP };
  // un NWD: raiz 1 > archivo 2 > capas 3 (N1) y 4 (N2) > elementos (con nivel) > "Solido"; un eje sin nivel (13) bajo el archivo; otro modelo (mi 1)
  const arbolDe = (padres) => {
    const hijos = {}; for (const [h, p] of Object.entries(padres)) (hijos[p] = hijos[p] || []).push(+h);
    return { getNodeParentId: (id) => padres[id] || 0, getChildCount: (id) => (hijos[id] || []).length,
      enumNodeChildren(id, cb, rec) { const pila = [...(hijos[id] || [])]; while (pila.length) { const a = pila.shift(); cb(a); if (rec) pila.push(...(hijos[a] || [])); } } };
  };
  const padres = { 2: 1, 3: 2, 4: 2, 5: 3, 6: 5, 7: 3, 8: 7, 9: 7, 10: 4, 11: 10, 12: 4, 13: 2, 14: 13 };
  const arbol = arbolDe(padres);
  const porNivel = new Map([['N1', [enc(0, 5), enc(0, 7), enc(1, 3)]], ['N2', [enc(0, 10), enc(0, 12)]]]);
  const elementos = [[2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14].map(i => enc(0, i)), [enc(1, 3), enc(1, 4)]];
  const ids = (niv, sin, arb) => [...M.memIdsDeNiveles({ porNivel, elementos, mi: 0, niveles: new Set(niv), sinNivel: sin, arbol: arb || arbol, dec })];
  const n1 = ids(['N1'], false), n1s = ids(['N1'], true), n2 = ids(['N2'], false), ambos = ids(['N1', 'N2'], true);
  ok(n1.join() === '5,6,7,8,9' && n2.join() === '10,11,12' && n1s.join() === '5,6,7,8,9,13,14' && ambos.join() === '5,6,7,8,9,10,11,12,13,14',
     'los elementos de unos niveles, con lo que cuelga de ellos (sus "Solido"); "lo que no tiene nivel" trae el eje (y su pieza) pero NO el archivo ni las capas (con ellos se cargaria todo) ni las piezas de otros niveles; los del otro modelo, fuera' +
     ' [' + [n1, n2, n1s, ambos].map(a => a.join(' ')).join(' | ') + ']');
  // un contenedor con un id MAS ALTO que cualquier elemento entre la capa y el archivo (3 > 99 > 2): se sigue subiendo por encima
  const arbol99 = arbolDe(Object.assign({}, padres, { 3: 99, 99: 2 }));
  const n1s99 = ids(['N1'], true, arbol99);
  ok(n1s99.join() === '5,6,7,8,9,13,14', '   aunque entre un elemento y el archivo haya un contenedor de id mas alto que cualquier elemento, el archivo sigue sin colarse en "lo que no tiene nivel" [' + n1s99.join(' ') + ']');
  const mapa = M.memMapaNiveles({ porNivel, elementos, mi: 0, arbol, dec });
  const deMapa = (niv, sin) => [...M.memIdsDeMapa(mapa, new Set(niv), sin)].join();
  ok(JSON.stringify(mapa.niveles.map(([n, c, a]) => [n, c, [...a]])) === '[["N1",2,[5,6,7,8,9]],["N2",2,[10,11,12]]]' && mapa.sinNivel[0] === 2 && [...mapa.sinNivel[1]].join() === '13,14' &&
     deMapa(['N1'], false) === n1.join() && deMapa(['N1'], true) === n1s.join() && deMapa(['N1', 'N2'], true) === ambos.join() && deMapa([], false) === '',
     'el MAPA de niveles de un modelo (cada nivel con sus elementos y lo que se carga, y lo que no tiene nivel): de el sale lo mismo para cualquier eleccion de pisos (asi se pasa de un piso a otro sin cargar el modelo entero)');
  mapa.vista = 'Vista 3D';
  const res = M.memResumenMapa(mapa);
  ok(JSON.stringify(res) === '{"niveles":[["N1",2],["N2",2]],"sinNivel":2,"vista":"Vista 3D"}',
     '   en memoria solo queda su RESUMEN (pisos, cuantos elementos y de que vista): las listas se leen del almacen cuando hacen falta');
  {
    // el almacen del equipo no crece sin fin: como mucho 60 mapas y 400 MB; fuera los mas viejos que no estan en la sesion
    const todos = [];
    for (let i = 0; i < 70; i++) todos.push(['u' + i, 1000 + i, 1 * MB]);    // u69 el mas reciente
    const fuera = M.memAPodar(todos, (k) => k === 'u0' || k === 'u1', 60, 400 * MB);
    const grandes = [['g1', 5, 150 * MB], ['g2', 4, 150 * MB], ['g3', 3, 150 * MB], ['ses', 1, 120 * MB]];
    const fueraG = M.memAPodar(grandes, (k) => k === 'ses', 60, 400 * MB);
    ok(fuera.length === 10 && !fuera.includes('u0') && !fuera.includes('u1') && fuera.includes('u2') && fuera.includes('u11') && !fuera.includes('u12') && !fuera.includes('u69') &&
       JSON.stringify(fueraG) === '["g2","g3"]' && M.bytesDeMapa(mapa) === (5 + 3 + 2) * 4,
       '   el almacen del equipo tiene tope (60 mapas y 400 MB): salen los mas viejos, nunca los de la sesion abierta');
  }
  ok(M.memFmt(1610612736) === '1.50 GB' && M.memFmt(47 * MB) === '47 MB' && M.memFmt(null) === '—',
     'memoria.js: las cifras legibles, como en todo el visor (1.50 GB; 47 MB)');
  const est = M.memIndiceEstimado({ raw: new Map([['a', new Map([['x', Int32Array.from([1, 2, 3])], ['y', [4]]])]]),
                                    byParam: new Map([['● Nivel', new Map([['N1', [1, 2]]])], ['A', null]]) });
  ok(est.entradas === 6 && est.valores === 3 && est.bytes === 6 * 4 + 3 * 80, 'el tamano estimado del indice (entradas a 4 bytes y valores distintos)');
  // armar el mapa de un modelo pesado: por tandas (en el navegador lo hace solo, con el visor quieto, sin congelar la pagina)
  {
    const N = 600000, pad = new Int32Array(2 * N + 8), pn = new Map([['P1', []], ['P2', []], ['P3', []]]), el = [];
    let id = 3; pad[2] = 1;
    const capas = [id++, id++, id++]; capas.forEach(c => { pad[c] = 2; el.push(enc(0, c)); });
    const hijoDe = new Int32Array(2 * N + 8);
    for (let i = 0; i < N; i++) { const e = id++, c = capas[i % 3]; pad[e] = c; el.push(enc(0, e)); pn.get('P' + (1 + (i % 3))).push(enc(0, e)); const s = id++; pad[s] = e; hijoDe[e] = s; }
    const T = { getNodeParentId: (x) => pad[x] || 0, getChildCount: (x) => (hijoDe[x] ? 1 : 0), enumNodeChildren: (x, cb) => { if (hijoDe[x]) cb(hijoDe[x]); } };
    const t0 = Date.now(), it = M.memMapaNivelesG({ porNivel: pn, elementos: [el], mi: 0, arbol: T, dec });
    let r, tandas = 0, larga = 0;
    do { const a = Date.now(), tope = a + 30; do { r = it.next(); } while (!r.done && Date.now() < tope); larga = Math.max(larga, Date.now() - a); tandas++; } while (!r.done);
    const mp = r.value, ms = Date.now() - t0;
    const sync = M.memMapaNiveles({ porNivel: pn, elementos: [el], mi: 0, arbol: T, dec });
    ok(mp.niveles.length === 3 && mp.niveles.every(([, n, a]) => n === N / 3 && a.length === 2 * N / 3) && mp.sinNivel[0] === 0 && tandas > 5 && larga < 400 &&
       JSON.stringify(sync.niveles.map(([n, c, a]) => [n, c, a.length])) === JSON.stringify(mp.niveles.map(([n, c, a]) => [n, c, a.length])),
       '   un modelo de ' + (N / 1000) + ' mil elementos y ' + Math.round((2 * N + 5) / 1000) + ' mil nodos: su mapa se arma en ' + ms + ' ms, en ' + tandas +
       ' tandas (la mas larga, ' + larga + ' ms: la pagina no se congela); el mismo resultado que de un tiron');
  }

  console.log('--- 3. El servidor REAL y el visor ---');
  const datosDir = fs.mkdtempSync(path.join(os.tmpdir(), 'v398-')), puerto = 42700 + Math.floor(Math.random() * 90);
  const VFED = 'urn:adsk.wipprod:fs.file:vf.ITEMFED?version=7', IFED = 'urn:adsk.wipprod:dm.lineage:ITEMFED';
  const VOTRO = 'urn:adsk.wipprod:fs.file:vf.OTRO?version=2', IOTRO = 'urn:adsk.wipprod:dm.lineage:OTRO';
  const VEQ = 'urn:adsk.wipprod:fs.file:vf.EQUIPO01?version=3', IEQ = 'urn:adsk.wipprod:dm.lineage:EQUIPO01';
  const aps = http.createServer((req, res) => { req.resume(); req.on('end', () => {
    const u = decodeURIComponent(req.url.split('?')[0]), j = (x, c) => { res.writeHead(c || 200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(x)); };
    if (u === '/project/v1/hubs') return j({ data: [{ type: 'hubs', id: 'b.h1', attributes: { name: 'ANIN' } }], links: {} });
    if (u === '/project/v1/hubs/b.h1/projects') return j({ data: [{ type: 'projects', id: 'b.p2', attributes: { name: '100022-HOSPITAL LA CALETA' } }], links: {} });
    j({ errors: [{ detail: 'no existe en el APS de mentira' }] }, 404);
  }); });
  await new Promise(r0 => aps.listen(0, '127.0.0.1', r0));
  const env = Object.assign({}, process.env, { PORT: String(puerto), DATOS_DIR: datosDir, HORA_CIERRE: '24', HORA_APERTURA: '0', ADMIN_USER: 'admin', ADMIN_PASS: 'clave-de-prueba', APS_API_BASE: 'http://127.0.0.1:' + aps.address().port, PRUEBA_SESION: '1' });
  for (const k of ['GH_TOKEN', 'GH_REPO', 'GH_API', 'DATOS_CLAVE']) delete env[k];
  const envoltorio = path.join(process.cwd(), '_srv-prueba-v398.js');
  fs.writeFileSync(envoltorio, leer('server.js').replace("const API_BASE = 'https://developer.api.autodesk.com';", "const API_BASE = process.env.APS_API_BASE || 'https://developer.api.autodesk.com';"));
  const pr = cp.spawn(process.execPath, [envoltorio], { env, cwd: process.cwd() }); let log = ''; pr.stdout.on('data', t => { log += t; }); pr.stderr.on('data', t => { log += t; });
  const vivo = () => new Promise((res3) => { const q = http.get({ host: '127.0.0.1', port: puerto, path: '/acceso', timeout: 5000 }, (x) => { x.resume(); res3(x.statusCode === 200); }); q.on('error', () => res3(false)); });
  let listo = false; for (let i = 0; i < 60 && !listo; i++) { await new Promise(r0 => setTimeout(r0, 500)); listo = await vivo(); }
  ok(listo, 'el servidor arranca'); if (!listo) console.log(log.slice(-1500));
  const tres = threeMin();
  if (!tres) { console.log('FALTA three.js r71 para la biblioteca de mentira (sin red a npm)'); fallos++; }
  let RB = null;
  if (listo && tres) {
    const libRuta = path.join(datosDir, 'viewer3D.min.js'); fs.writeFileSync(libRuta, tres + '\n;\n' + VISOR_FALSO);
    fs.writeFileSync(path.join(datosDir, 'plano1.pdf'), await pdfPlano(200, 'EQUIPAMIENTO - PRIMER NIVEL', false));
    fs.writeFileSync(path.join(datosDir, 'plano2.pdf'), await pdfPlano(30, 'ESTRUCTURAS - PRIMER NIVEL', true));
    const doc = (id, name, urn, mb) => ({ id, name, urn: b64(urn), project: '100022-HOSPITAL LA CALETA', proj: 'b.p2', storageSize: Math.round(mb * MB) });
    const nav = { hub: 'b.h1', project: 'b.p2', projectName: '100022-HOSPITAL LA CALETA' };
    const ses = (...docs) => JSON.stringify({ project: '100022-HOSPITAL LA CALETA', docs, nav });
    const dFED = doc(IFED, 'MD-FED-100022.nwd', VFED, 1536), dOTRO = doc(IOTRO, 'OTRO-MODELO.rvt', VOTRO, 50), dEQ = doc(IEQ, 'MD-EQ-01.rvt', VEQ, 200);
    fs.writeFileSync(path.join(datosDir, 'conf.json'), JSON.stringify({ B: 'http://127.0.0.1:' + puerto, LIB: libRuta, SES2: ses(dFED, dOTRO), SES1: ses(dFED), SESO: ses(dOTRO),
      DEQ: dEQ, P1: path.join(datosDir, 'plano1.pdf'), P2: path.join(datosDir, 'plano2.pdf'), CAP: process.env.V398_CAPTURAS || '' }));
    fs.writeFileSync(path.join(datosDir, 'v.py'), String.raw`from playwright.sync_api import sync_playwright
import json,sys,time,base64,subprocess,os,signal
C=json.load(open(sys.argv[1])); B=C["B"]; LIB=open(C["LIB"]).read(); CAP=C.get("CAP") or ""
def mata_renderers_propios():
  # SIGKILL a los procesos de pagina que cuelgan de ESTA prueba (no de otras que corran a la vez)
  filas=subprocess.run(["ps", "-eo", "pid=,ppid=,args="], capture_output=True, text=True).stdout.splitlines()
  procs=[]
  for l in filas:
    partes=l.split(None, 2)
    if len(partes) >= 2: procs.append((int(partes[0]), int(partes[1]), partes[2] if len(partes) > 2 else ""))
  desc={os.getpid()}; cambio=True
  while cambio:
    cambio=False
    for pid, ppid, a in procs:
      if ppid in desc and pid not in desc: desc.add(pid); cambio=True
  n=0
  for pid, ppid, a in procs:
    if pid in desc and "--type=renderer" in a:
      try: os.kill(pid, signal.SIGKILL); n+=1
      except Exception: pass
  return n
P1=base64.b64encode(open(C["P1"],"rb").read()).decode(); P2=base64.b64encode(open(C["P2"],"rb").read()).decode()
R={"err":[], "dialogos":[]}
ACEPTA=[True]
def espera(pg, js, ms, arg=None):
  t0=time.time()
  while time.time()-t0 < ms/1000.0:
    try:
      if pg.evaluate(js, arg): return round(time.time()-t0, 2)
    except Exception: pass
    pg.wait_for_timeout(150)
  return None
CANARIOS="Object.keys(localStorage).filter(k => k.indexOf('visor.cargaPc.') === 0)"
LISTO="() => !!(typeof props !== 'undefined' && props.byParam && props.byParam.get(CANON_PREFIX + 'Categoria') && !indiceEnMarcha && models.length > 0)"
NIVELES="() => { const M = props.byParam.get(CANON_PREFIX + 'Nivel'); return M ? [...M.keys()].sort() : []; }"
ESTADO="() => ({ piezas: models.map(m => memoriaVisor.memPiezasDe(m)), parcial: modelInfo.map(i => i.parcial || null), solo: session.docs.map(d => d.soloNiveles || null), total: props.total, cargas: (window.__visorFalso.opcionesCarga || []).map(x => x.ids), canario: " + CANARIOS + ".length, ultima: window.__ultimaCargaNiveles || null, vistas: modelInfo.map(i => i.vista || '') })"
IDB="() => new Promise(ok => { const r = indexedDB.open('visor-niveles'); r.onsuccess = () => { const db = r.result; try { const tx = db.transaction(['mapas', 'resumenes'], 'readonly'); const a = tx.objectStore('mapas').getAllKeys(), b = tx.objectStore('resumenes').getAll(); tx.oncomplete = () => { ok({ v: db.version, mapas: a.result.length, resumenes: b.result.map(x => [x.nombre, x.niveles.map(n => n[0] + ':' + n[1]).join('|'), x.vista]) }); db.close(); }; } catch (e) { ok({ err: String(e) }); db.close(); } }; r.onerror = () => ok({ err: 'open' }); })"
TIENE_MAPA="async (i) => { const r = await memoriaVisor.resumenDe(session.docs[i]); return !!(r && r.vista === (modelInfo[i] && modelInfo[i].vista)); }"
def dialogo(d):
  R["dialogos"].append(d.type + ": " + d.message[:900])
  if ACEPTA[0]: d.accept()
  else: d.dismiss()
def contexto(b, opc, quien):
  cc=b.new_context(viewport={"width":1500,"height":900})
  cc.add_init_script("window.__visorFalsoOpciones = " + json.dumps(opc) + ";")
  cc.add_init_script("try { localStorage.setItem('visor-inmersivo-pregunta-planos', 'no'); if (!localStorage.getItem('visor.modulos.disponibles')) localStorage.setItem('visor.modulos.disponibles', JSON.stringify(['filtros', 'sectores', 'clash', 'planos', 'gis', 'cronograma', 'aconex', 'modelos', 'norma'])); } catch (e) {}")
  cc.route("**/lmv/**", lambda rt: rt.fulfill(status=200, content_type=("text/css" if rt.request.url.endswith(".css") else "application/javascript"), body=("" if rt.request.url.endswith(".css") else LIB)))
  cc.route("https://cdnjs.cloudflare.com/**", lambda rt: rt.fulfill(status=200, content_type="application/javascript", body="/* sin red */"))
  # cada escenario con su usuario: los ajustes (la sesion) viajan al servidor por usuario y no se mezclan
  cc.request.post(B+"/api/acceso/entrar", data={"codigo":quien+"@anin.gob.pe","clave":"Clave12345"})
  cc.request.post(B+"/api/__prueba/sesion-autodesk", data={"token":"tk-"+quien,"nombre":quien,"portal":True})
  pg=pagina(cc)
  return cc, pg
def pagina(cc):
  pg=cc.new_page()
  pg.on("pageerror", lambda x: R["err"].append((str(x) + " @ " + " | ".join(((getattr(x, "stack", "") or "").splitlines())[1:3]) + " @ " + (pg.url or ""))[:420]))
  pg.on("dialog", dialogo)
  return pg
def entra(pg, ses, extra=None):
  pg.goto(B+"/acceso")
  pg.evaluate("s => localStorage.setItem('visor_session', s)", ses)
  if extra: pg.evaluate(extra)
  pg.goto(B+"/?entrar=1&interfaz=nueva")
def abrePanel(pg):
  pg.evaluate("() => { const p = document.getElementById('memPanel'); if (!p || p.classList.contains('hidden')) document.getElementById('btnMemoria').click(); }")
def eligeNiveles(pg, niveles, sinNivel):
  abrePanel(pg)
  espera(pg, "() => document.querySelectorAll('#memNivLista [data-memniv]').length > 0", 15000)
  pg.evaluate("([n, s]) => { document.querySelectorAll('#memNivLista [data-memniv]').forEach(x => { x.checked = n.indexOf(x.getAttribute('data-memniv')) >= 0; }); document.querySelectorAll('[data-memmod]').forEach(x => { x.checked = true; }); document.getElementById('memSinNivel').checked = s; }", [niveles, sinNivel])
  pg.click("#memAplicaNiv")
TABLA="() => { memoriaVisor.pintaTabla(); return document.getElementById('memTabla').innerText; }"
with sync_playwright() as p:
  b=p.chromium.launch()
  try:
    ce=b.new_context()
    ce.request.post(B+"/api/acceso/admin", data={"usuario":"admin","clave":"clave-de-prueba"})
    R["invita"]=max(ce.request.post(B+"/api/acceso/invitar", data={"correo":q+"@anin.gob.pe","nombre":q,"clave":"Clave12345"}).status for q in ["carla","beto","cami","dani","eva","fabi","gil","hugo"])
    # ===== A) Memoria del visor y Cargar solo algunos niveles =====
    cc, pg = contexto(b, { "bytesPorPieza": 40000, "descargaAlCargar": True }, "carla")
    entra(pg, C["SES2"])
    R["A_t"]=espera(pg, LISTO, 90000)
    espera(pg, "() => /\\d/.test(document.getElementById('btnMemoria').textContent)", 9000)
    R["A_boton"]=pg.evaluate("() => { const b = document.getElementById('btnMemoria'); return b ? { visible: getComputedStyle(b).display !== 'none' && b.offsetWidth > 0, texto: b.textContent } : null; }")
    if CAP:
      try:
        pg.evaluate("() => { const b = document.getElementById('btnMemoria'); b.style.outline = '3px solid #f5a623'; b.style.outlineOffset = '2px'; }")
        pg.locator("#top").screenshot(path=CAP+"/v1.397-barra.png")
        pg.evaluate("() => { const b = document.getElementById('btnMemoria'); b.style.outline = ''; b.style.outlineOffset = ''; }")
      except Exception as x: R["err"].append("foto0: "+str(x)[:120])
    R["A_canario"]=pg.evaluate("() => " + CANARIOS + ".length")
    # quien no usa los niveles no gasta nada: con la ventana cerrada y nada por niveles, no se arma ningun mapa
    pg.wait_for_timeout(7000)
    R["A_sinMapa"]=pg.evaluate("async () => !(await memoriaVisor.resumenDe(session.docs[0])) && !(await memoriaVisor.resumenDe(session.docs[1]))")
    pg.click("#btnMemoria")
    espera(pg, "() => !document.getElementById('memPanel').classList.contains('hidden') && document.querySelectorAll('#memTabla tbody tr').length >= 2", 10000)
    espera(pg, "() => document.querySelectorAll('#memNivLista [data-memniv]').length > 0", 15000)
    # abrir la ventana tampoco arma nada (puede abrirse justo cuando falta memoria); "Armar los mapas de niveles", a pedido
    pg.wait_for_timeout(6000)
    R["A_sinMapa2"]=pg.evaluate("async () => !(await memoriaVisor.resumenDe(session.docs[0]))")
    R["A_btnMapas"]=pg.evaluate("() => { const b = document.getElementById('memArmaMapas'); return b ? b.textContent : null; }")
    pg.click("#memArmaMapas")
    R["A_mapaSolo"]=espera(pg, "() => (" + TIENE_MAPA + ")(0)", 20000)
    espera(pg, "() => /MD-FED-100022\\.nwd · mapa ✓/.test(document.getElementById('memNiveles').innerText)", 15000)
    R["A_idb0"]=pg.evaluate(IDB)
    R["A_tabla"]=pg.evaluate("() => document.getElementById('memTabla').innerText")
    R["A_formTxt"]=pg.evaluate("() => document.getElementById('memNiveles').innerText")
    R["A_info"]=pg.evaluate("() => { const I = memoriaVisor.memInfo(); return { filas: I.filas.map(f => [f.nombre, f.archivo, f.geo, f.piezas]), indice: I.indice, total: I.total }; }")
    R["A_niveles0"]=pg.evaluate(NIVELES)
    R["A_antes"]=pg.evaluate(ESTADO)
    R["A_flot"]=pg.evaluate("() => { const p = document.getElementById('memPanel'); return { flotante: p.dataset.flotante === '1', resize: p.style.resize }; }")
    # lo que marcas se conserva al rehacer el formulario (niveles, modelos y "lo que no tiene nivel")
    R["A_form"]=pg.evaluate("async () => { const z = document.getElementById('memNiveles'); z.querySelectorAll('[data-memniv]').forEach(x => { x.checked = x.getAttribute('data-memniv') === 'Tercer Nivel'; }); z.querySelector('[data-memmod=\"1\"]').checked = false; document.getElementById('memSinNivel').checked = false; await memoriaVisor.pintaNiveles(); return { niv: [...z.querySelectorAll('[data-memniv]:checked')].map(x => x.getAttribute('data-memniv')), mod0: z.querySelector('[data-memmod=\"0\"]').checked, mod1: z.querySelector('[data-memmod=\"1\"]').checked, sin: document.getElementById('memSinNivel').checked }; }")
    # con el visor ocupado (cargando), los botones de la ventana no hacen nada: lo dicen
    nd=len(R["dialogos"])
    R["A_ocupado"]=pg.evaluate("() => { const a = CARGA_EN_CURSO; CARGA_EN_CURSO = Date.now(); try { const n = models.length; document.querySelector('[data-memquita]').click(); return { o: memoriaVisor.ocupado(), n0: n, n1: models.length }; } finally { CARGA_EN_CURSO = a; } }")
    R["A_dlgOcupado"]=R["dialogos"][nd:]
    if CAP:
      try: pg.locator("#memPanel").screenshot(path=CAP+"/v1.397-memoria.png")
      except Exception as x: R["err"].append("foto: "+str(x)[:120])
    # lo demas de la sesion (modo de coordenadas, origen GIS) sobrevive a la recarga por niveles
    pg.evaluate("() => { session.modoFed = 'compartidas'; session.gisOrigen = { e: 512000.5, n: 9300000.25 }; saveSession(); }")
    eligeNiveles(pg, ["Primer Nivel"], False)
    R["A_tRed"]=espera(pg, "() => !!((window.__visorFalso.opcionesCarga || []).some(x => x.ids > 0) && models.length === 2 && modelInfo[0] && modelInfo[0].parcial && !indiceEnMarcha && props.byParam.get(CANON_PREFIX + 'Categoria'))", 60000)
    pg.wait_for_timeout(800)
    R["A_despues"]=pg.evaluate(ESTADO)
    R["A_ses1"]=pg.evaluate("() => ({ modoFed: session.modoFed, gis: session.gisOrigen || null, oculta: document.getElementById('memPanel').classList.contains('hidden'), guardada: JSON.parse(localStorage.getItem('visor_session')).modoFed })")
    R["A_niveles1"]=pg.evaluate(NIVELES)
    R["A_tabla1"]=pg.evaluate(TABLA)
    R["A_idb"]=pg.evaluate("async () => { const a = await memoriaVisor.idsGuardadosDe(session.docs[0]); return a ? a.length : -1; }")
    R["A_ses"]=pg.evaluate("() => JSON.parse(localStorage.getItem('visor_session')).docs.map(d => d.soloNiveles || null)")
    if CAP:
      try:
        abrePanel(pg); pg.wait_for_timeout(600)
        pg.locator("#memPanel").screenshot(path=CAP+"/v1.397-niveles.png")
      except Exception as x: R["err"].append("foto2: "+str(x)[:120])
    # al volver a entrar (recargar la pagina): por niveles otra vez, con la lista guardada en este equipo
    pg.reload()
    R["A_t2"]=espera(pg, "() => !!(models.length === 2 && modelInfo[0] && modelInfo[0].parcial && !indiceEnMarcha && props.byParam && props.byParam.get(CANON_PREFIX + 'Categoria'))", 90000)
    pg.wait_for_timeout(500)
    R["A_vuelta"]=pg.evaluate(ESTADO)
    R["A_niveles2"]=pg.evaluate(NIVELES)
    # pasar a OTRO piso (Segundo Nivel) sin cargar el modelo entero: la lista de niveles sale del mapa guardado
    abrePanel(pg)
    espera(pg, "() => document.querySelectorAll('#memNivLista [data-memniv]').length > 0", 15000)
    R["A_lista2"]=pg.evaluate("() => [...document.querySelectorAll('#memNivLista [data-memniv]')].map(x => x.getAttribute('data-memniv'))")
    R["A_marcados2"]=pg.evaluate("() => [...document.querySelectorAll('#memNivLista [data-memniv]:checked')].map(x => x.getAttribute('data-memniv'))")
    eligeNiveles(pg, ["Segundo Nivel"], False)
    R["A_t25"]=espera(pg, "() => !!((window.__visorFalso.opcionesCarga || []).length >= 4 && models.length === 2 && modelInfo[0] && modelInfo[0].parcial && !indiceEnMarcha && props.byParam.get(CANON_PREFIX + 'Categoria') && session.docs[0].soloNiveles && session.docs[0].soloNiveles.niveles[0] === 'Segundo Nivel')", 60000)
    pg.wait_for_timeout(800)
    R["A_otro"]=pg.evaluate(ESTADO)
    R["A_nivelesO"]=pg.evaluate(NIVELES)
    # "Volver a cargar todo completo"
    abrePanel(pg)
    espera(pg, "() => document.getElementById('memCompleto') && !document.getElementById('memCompleto').disabled", 10000)
    n0=pg.evaluate("() => (window.__visorFalso.opcionesCarga || []).length")
    pg.click("#memCompleto")
    R["A_t3"]=espera(pg, "n => (window.__visorFalso.opcionesCarga || []).length >= n + 2 && models.length === 2 && !indiceEnMarcha && props.byParam.get(CANON_PREFIX + 'Categoria') && !session.docs.some(d => d.soloNiveles)", 60000, n0)
    pg.wait_for_timeout(800)
    R["A_completo"]=pg.evaluate(ESTADO)
    R["A_niveles3"]=pg.evaluate(NIVELES)
    cc.close()
    # ===== B) un visor de Autodesk que NO respetara la lista =====
    cc, pg = contexto(b, { "idsIgnora": True, "descargaAlCargar": True }, "beto")
    entra(pg, C["SES1"])
    R["B_t"]=espera(pg, LISTO, 90000)
    R["B_antes"]=pg.evaluate(ESTADO)
    eligeNiveles(pg, ["Primer Nivel"], True)
    R["B_t2"]=espera(pg, "() => !!((window.__visorFalso.opcionesCarga || []).some(x => x.ids > 0) && models.length === 1 && modelInfo[0] && modelInfo[0].parcial && !indiceEnMarcha && props.byParam.get(CANON_PREFIX + 'Categoria'))", 60000)
    pg.wait_for_timeout(800)
    R["B_despues"]=pg.evaluate(ESTADO)
    R["B_niveles"]=pg.evaluate(NIVELES)
    R["B_tabla"]=pg.evaluate(TABLA)
    cc.close()
    # ===== C) el plano superpuesto (federado pesado: 1,5 GB) =====
    cc, pg = contexto(b, { "maxTex": 16384 }, "cami")
    entra(pg, C["SES1"])
    R["C_t"]=espera(pg, LISTO, 90000)
    pg.evaluate("() => { pdfjsLib.GlobalWorkerOptions.workerSrc = '/vendor/pdf.worker.min.js'; window.__disp = 0; const o = THREE.Texture.prototype.dispose; THREE.Texture.prototype.dispose = function () { window.__disp++; return o.apply(this, arguments); }; }")
    ABRE="async ([b64, nombre]) => { const bin = atob(b64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); const f = new File([u], nombre, { type: 'application/pdf' }); await cargarPdf(f, nombre); showPdfSplit(); return true; }"
    SUPER="async () => { PL.calib = { s: 0.01, cos: 1, sen: 0, tx: -12, ty: -17, ang: 0 }; actualizaBotonesPL(); await enciendeSuperpuesto(); return { tex: SUP.texInfo, segs: SUP.segs ? SUP.segs.length : -1, activo: SUP.activo, mem: memoriaPlano(), lienzo: SUP.tex && SUP.tex.image ? [SUP.tex.image.width, SUP.tex.image.height] : null, disp: window.__disp, canario: " + CANARIOS + ".length, msg: document.getElementById('plMsg').textContent }; }"
    ESPIA="() => { window.__destruido = 0; const d = pdfDoc, o = d.destroy.bind(d); d.destroy = function () { window.__destruido++; return o(); }; return true; }"
    # el plano de estructuras en el panel 2D; al abrir el de equipamiento, el de estructuras se SUELTA
    pg.evaluate(ABRE, [P2, "EST-PLANO-2.pdf"])
    espera(pg, "() => PL.vp && pdfDoc && pdfName === 'EST-PLANO-2.pdf'", 20000)
    pg.evaluate(ESPIA)
    pg.evaluate(ABRE, [P1, "EQ-PLANO-1.pdf"])
    espera(pg, "() => PL.vp && pdfDoc && pdfDoc.numPages === 1 && pdfName === 'EQ-PLANO-1.pdf'", 20000)
    pg.wait_for_timeout(300)
    R["C_suelta0"]=pg.evaluate("() => window.__destruido")
    R["C_1"]=pg.evaluate(SUPER)
    R["C_lienzo1"]=pg.evaluate("() => { window.__tex1 = SUP.tex; return true; }")
    pg.evaluate(ESPIA)
    pg.evaluate(ABRE, [P2, "EST-PLANO-2.pdf"])
    espera(pg, "() => PL.vp && pdfName === 'EST-PLANO-2.pdf'", 20000)
    pg.wait_for_timeout(400)
    R["C_cambio"]=pg.evaluate("() => ({ tex: !!SUP.tex, segs: SUP.segs, disp: window.__disp, lienzoViejo: window.__tex1 && window.__tex1.image ? [window.__tex1.image.width, window.__tex1.image.height] : null, destruido: window.__destruido })")
    R["C_2"]=pg.evaluate(SUPER)
    pg.evaluate("() => apagaSuperpuesto(false)")
    R["C_apagado"]=pg.evaluate("() => ({ tex: !!SUP.tex, mem: memoriaPlano() })")
    pg.click("#btnMemoria")
    espera(pg, "() => !!document.getElementById('memLibPlano')", 10000)
    pg.click("#memLibPlano")
    pg.wait_for_timeout(300)
    R["C_libre"]=pg.evaluate("() => ({ tex: !!SUP.tex, segs: SUP.segs, mem: memoriaPlano(), disp: window.__disp })")
    R["C_vuelve"]=pg.evaluate(SUPER)
    # los planos descargados de Forma: se cuentan y se pueden soltar (se vuelven a descargar al abrirlos)
    pg.evaluate("() => { planos.push({ nombre: 'AR-PLANTA-1.pdf', desc: '', origen: 'forma', item: 'it-1', project: 'b.p2', file: new File([new Uint8Array(3 * 1048576)], 'AR-PLANTA-1.pdf', { type: 'application/pdf' }) }); planos.push({ nombre: 'LOCAL.pdf', desc: '', origen: 'local', file: new File([new Uint8Array(1048576)], 'LOCAL.pdf') }); return true; }")
    R["C_planos"]=pg.evaluate(TABLA)
    pg.click("#memLibPlanos")
    pg.wait_for_timeout(200)
    R["C_planosLib"]=pg.evaluate("() => ({ forma: !!planos.find(p => p.nombre === 'AR-PLANTA-1.pdf').file, local: !!planos.find(p => p.nombre === 'LOCAL.pdf').file, boton: !!document.getElementById('memLibPlanos') })")
    cc.close()
    # ===== G) el plano superpuesto con un federado LIVIANO (50 MB): la lamina puede ser mas nitida =====
    cc, pg = contexto(b, { "maxTex": 16384 }, "gil")
    entra(pg, C["SESO"])
    R["G_t"]=espera(pg, LISTO, 90000)
    pg.evaluate("() => { pdfjsLib.GlobalWorkerOptions.workerSrc = '/vendor/pdf.worker.min.js'; window.__disp = 0; }")
    pg.evaluate(ABRE, [P1, "EQ-PLANO-1.pdf"])
    espera(pg, "() => PL.vp && pdfDoc && pdfDoc.numPages === 1", 20000)
    R["G_1"]=pg.evaluate(SUPER)
    cc.close()
    # ===== E) el mapa que se arma solo y ANADIR modelos a una sesion por niveles =====
    cc, pg = contexto(b, { "bytesPorPieza": 40000, "descargaAlCargar": True }, "eva")
    entra(pg, C["SES1"])
    R["E_t"]=espera(pg, LISTO, 90000)
    pg.wait_for_timeout(6000)
    R["E_mapa0"]=pg.evaluate("async () => !!(await memoriaVisor.resumenDe(session.docs[0]))")
    # "Armar los mapas de niveles" pulsado dos veces seguidas: el segundo no arma otra vez el mismo modelo
    R["E_doble"]=pg.evaluate("async () => await Promise.all([memoriaVisor.armaMapasAhora(), memoriaVisor.armaMapasAhora()])")
    R["E_antes"]=pg.evaluate(ESTADO)
    eligeNiveles(pg, ["Primer Nivel"], True)
    R["E_t1"]=espera(pg, "() => !!(models.length === 1 && modelInfo[0] && modelInfo[0].parcial && modelInfo[0].parcial.aplicado && !indiceEnMarcha && props.byParam.get(CANON_PREFIX + 'Categoria'))", 60000)
    pg.wait_for_timeout(500)
    # se anade un modelo que este equipo nunca cargo entero: se ofrece por niveles; sin su mapa, va entero esta vez (y se dice)
    nd=len(R["dialogos"])
    pg.evaluate("d => { loadModels([d], true); return true; }", C["DEQ"])
    R["E_t2"]=espera(pg, "() => !!(models.length === 2 && modelInfo[1] && modelInfo[1].parcial && !indiceEnMarcha && props.byParam.get(CANON_PREFIX + 'Categoria'))", 60000)
    pg.wait_for_timeout(500)
    R["E_dlg"]=R["dialogos"][nd:]
    R["E_anade"]=pg.evaluate(ESTADO)
    R["E_nivelesA"]=pg.evaluate(NIVELES)
    R["E_tabla"]=pg.evaluate(TABLA)
    # y su mapa se arma solo (esta entero): la proxima carga ya ira por niveles
    R["E_mapa1"]=espera(pg, "() => (" + TIENE_MAPA + ")(1)", 20000)
    R["E_idb"]=pg.evaluate(IDB)
    R["E_vista"]=pg.evaluate("() => viCaptura().docs.map(d => d.soloNiveles || null)")
    # los motivos, directo: niveles que el modelo no tiene, un modelo sin mapa en este equipo, y la lista con su vista
    R["E_motivos"]=pg.evaluate("async () => { const d0 = session.docs[0]; const a = { urn: d0.urn, name: d0.name, soloNiveles: { niveles: ['Nivel inexistente'], sinNivel: false } }, b = { urn: 'dXJuOm5vLWVzdGE', name: 'X.rvt', soloNiveles: { niveles: ['Primer Nivel'], sinNivel: true } }, c = { urn: d0.urn, name: d0.name, soloNiveles: { niveles: ['Segundo Nivel'], sinNivel: false } }; const ia = await memoriaVisor.idsGuardadosDe(a), ib = await memoriaVisor.idsGuardadosDe(b), ic = await memoriaVisor.idsGuardadosDe(c); return { a: ia, ma: (memoriaVisor.motivoSinNiveles(a) || {}).codigo, b: ib, mb: (memoriaVisor.motivoSinNiveles(b) || {}).codigo, c: ic ? ic.length : -1, vc: ic ? ic.vista : null, mc: memoriaVisor.motivoSinNiveles(c) }; }")
    # al volver a entrar: los dos por niveles, cada uno con su mapa
    pg.reload()
    R["E_t3"]=espera(pg, "() => !!(models.length === 2 && modelInfo[1] && modelInfo[1].parcial && !indiceEnMarcha && props.byParam && props.byParam.get(CANON_PREFIX + 'Categoria'))", 90000)
    pg.wait_for_timeout(500)
    R["E_vuelta"]=pg.evaluate(ESTADO)
    R["E_niveles"]=pg.evaluate(NIVELES)
    # niveles que ese modelo no tiene (otro nombre): va entero y la eleccion se quita
    pg.evaluate("() => { session.docs[1].soloNiveles = { niveles: ['Nivel inexistente'], sinNivel: false }; saveSession(); }")
    pg.reload()
    R["E_t4"]=espera(pg, "() => !!(models.length === 2 && modelInfo[1] && modelInfo[1].parcial && !indiceEnMarcha && props.byParam && props.byParam.get(CANON_PREFIX + 'Categoria'))", 90000)
    pg.wait_for_timeout(500)
    R["E_vacio"]=pg.evaluate(ESTADO)
    cc.close()
    # ===== F) la lista de niveles es de UNA vista del modelo: si se carga otra, va entero =====
    cc, pg = contexto(b, { "dosVistas": True, "descargaAlCargar": True }, "fabi")
    entra(pg, C["SES1"])
    R["F_t"]=espera(pg, LISTO, 90000)
    R["F_v0"]=pg.evaluate("() => modelInfo[0].vista")
    eligeNiveles(pg, ["Segundo Nivel"], False)
    R["F_t1"]=espera(pg, "() => !!(modelInfo[0] && modelInfo[0].parcial && modelInfo[0].parcial.aplicado && !indiceEnMarcha && props.byParam.get(CANON_PREFIX + 'Categoria'))", 60000)
    pg.wait_for_timeout(500)
    R["F_parcial"]=pg.evaluate(ESTADO)
    pg.evaluate("() => { session.docs[0].vistaNombre = 'Vista 3D B'; saveSession(); }")
    pg.reload()
    R["F_t2"]=espera(pg, "() => !!(models.length === 1 && modelInfo[0] && modelInfo[0].parcial && !indiceEnMarcha && props.byParam && props.byParam.get(CANON_PREFIX + 'Categoria'))", 90000)
    pg.wait_for_timeout(500)
    R["F_otra"]=pg.evaluate(ESTADO)
    R["F_mapaB"]=espera(pg, "async () => { const r = await memoriaVisor.resumenDe(session.docs[0]); return !!(r && r.vista === 'Vista 3D B'); }", 20000)
    # en la MISMA pagina, sin recargarla ("Recargar con esta vista"): la siguiente carga ya va por niveles con la vista nueva
    pg.evaluate("() => { loadModels(session.docs.slice(), false); return true; }")
    R["F_t25"]=espera(pg, "() => !!(models.length === 1 && modelInfo[0] && modelInfo[0].parcial && modelInfo[0].parcial.aplicado && !indiceEnMarcha && props.byParam && props.byParam.get(CANON_PREFIX + 'Categoria'))", 60000)
    pg.wait_for_timeout(300)
    R["F_misma"]=pg.evaluate(ESTADO)
    pg.reload()
    R["F_t3"]=espera(pg, "() => !!(models.length === 1 && modelInfo[0] && modelInfo[0].parcial && modelInfo[0].parcial.aplicado && !indiceEnMarcha && props.byParam && props.byParam.get(CANON_PREFIX + 'Categoria'))", 90000)
    pg.wait_for_timeout(300)
    R["F_vueltaB"]=pg.evaluate(ESTADO)
    cc.close()
    # ===== H) un visor de Autodesk que deja TODAS las piezas en su lista pero solo trae la geometria de las pedidas =====
    cc, pg = contexto(b, { "idsSoloGeometria": True, "mallasCompartidas": True, "bytesPorPieza": 40000, "descargaAlCargar": True }, "hugo")
    entra(pg, C["SES1"])
    R["H_t"]=espera(pg, LISTO, 90000)
    R["H_antes"]=pg.evaluate("() => ({ piezas: memoriaVisor.memPiezasDe(models[0]), geo: memoriaVisor.memGeometriaDe(models[0]) })")
    eligeNiveles(pg, ["Primer Nivel"], False)
    R["H_t1"]=espera(pg, "() => !!((window.__visorFalso.opcionesCarga || []).some(x => x.ids > 0) && models.length === 1 && modelInfo[0] && modelInfo[0].parcial && !indiceEnMarcha && props.byParam.get(CANON_PREFIX + 'Categoria'))", 60000)
    pg.wait_for_timeout(500)
    R["H_despues"]=pg.evaluate(ESTADO)
    R["H_geo"]=pg.evaluate("() => ({ piezas: memoriaVisor.memPiezasDe(models[0]), geo: memoriaVisor.memGeometriaDe(models[0]) })")
    R["H_niveles"]=pg.evaluate(NIVELES)
    R["H_tabla"]=pg.evaluate(TABLA)
    cc.close()
    # ===== D) la pagina que murio a mitad de una carga (el canario) =====
    cc, pg = contexto(b, {}, "dani")
    SEMBRADO="([id, t, n, mb, hace]) => { const x = Date.now() - hace; localStorage.setItem('visor.cargaPc.' + id, JSON.stringify({ t: x, v: x, id: id, tipo: t, n: n, total: n.length, mb: mb })); }"
    def siembra(pg, t, n, mb, hace=60000, id="muerta1"):
      # otra pestana que murio a mitad (su canario quedo, ya no contesta y su latido lleva 1 minuto parado), y la sesion
      pg.goto(B+"/acceso")
      pg.evaluate("s => localStorage.setItem('visor_session', s)", C["SES1"])
      pg.evaluate(SEMBRADO, [id, t, n, mb, hace])
      pg.goto(B+"/?entrar=1&interfaz=nueva")
    ACEPTA[0]=False
    nd=len(R["dialogos"])
    siembra(pg, "modelos", ["MD-FED-100022.nwd", "MD-EQ-01.rvt"], 1700)
    pg.wait_for_timeout(5000)
    R["D_cancela"]=pg.evaluate("() => ({ modelos: models.length, cargas: (window.__visorFalso.cargas || []).length, canario: " + CANARIOS + ".length })")
    R["D_dlg1"]=R["dialogos"][nd:]
    ACEPTA[0]=True
    nd=len(R["dialogos"])
    siembra(pg, "modelos", ["MD-FED-100022.nwd"], 1536)
    R["D_t"]=espera(pg, LISTO, 90000)
    pg.wait_for_timeout(300)
    R["D_acepta"]=pg.evaluate("() => ({ modelos: models.length, canario: " + CANARIOS + ".length })")
    R["D_dlg2"]=R["dialogos"][nd:]
    nd=len(R["dialogos"])
    siembra(pg, "plano", ["EQ-PLANO.pdf"], 0)
    R["D_tp"]=espera(pg, LISTO, 90000)
    pg.wait_for_timeout(2500)
    R["D_plano"]=pg.evaluate("() => ({ modelos: models.length })")
    R["D_dlg3"]=R["dialogos"][nd:]
    # si murio armando un MAPA DE NIVELES: la sesion se abre como siempre, se avisa, y en esa pagina los mapas no se arman solos
    nd=len(R["dialogos"])
    siembra(pg, "mapa", ["MD-FED-100022.nwd"], 0)
    R["D_tm"]=espera(pg, LISTO, 90000)
    pg.wait_for_timeout(2500)
    R["D_mapa"]=pg.evaluate("() => ({ modelos: models.length, sinMapasSolos: window.__sinMapasSolos === true })")
    R["D_dlgM"]=R["dialogos"][nd:]
    # otra pestana que no contesta pero cuyo latido es RECIENTE (ocupada en un paso largo): no se da por muerta
    nd=len(R["dialogos"])
    siembra(pg, "modelos", ["OCUPADA.rvt"], 10, 2000, "ocupada1")
    R["D_to"]=espera(pg, LISTO, 90000)
    pg.wait_for_timeout(500)
    R["D_ocupada"]=pg.evaluate("() => ({ modelos: models.length, sigue: !!localStorage.getItem('visor.cargaPc.ocupada1') })")
    R["D_dlgO"]=R["dialogos"][nd:]
    pg.evaluate("() => { localStorage.removeItem('visor.cargaPc.ocupada1'); return true; }")
    # una carga que se corta cerrando la pagina NORMAL (navegar a otra): no queda canario
    nd=len(R["dialogos"])
    pg.goto(B+"/acceso"); pg.evaluate("s => localStorage.setItem('visor_session', s)", C["SES1"])
    pg.goto(B+"/?entrar=1&interfaz=nueva")
    R["D_durante"]=None
    t0=time.time()
    while time.time()-t0 < 20:
      v=pg.evaluate("() => { const k = " + CANARIOS + "; return k.length ? localStorage.getItem(k[0]) : null; }")
      if v: R["D_durante"]=v; break
      pg.wait_for_timeout(30)
    pg.goto(B+"/acceso")
    R["D_trasNavegar"]=pg.evaluate("() => " + CANARIOS + ".length")
    pg.goto(B+"/?entrar=1&interfaz=nueva")
    R["D_t4"]=espera(pg, LISTO, 90000)
    R["D_dlg4"]=R["dialogos"][nd:]
    # DOS PESTANAS: mientras una carga, abrir otra no la da por muerta
    pg.evaluate("() => { cargaPcEmpieza('modelos', ['VIVA-EN-OTRA-PESTANA.rvt'], 10); return true; }")
    nd=len(R["dialogos"])
    pg2=pagina(cc)
    pg2.goto(B+"/?entrar=1&interfaz=nueva")
    R["D_t5"]=espera(pg2, LISTO, 90000)
    pg2.wait_for_timeout(500)
    R["D_dosPest"]=pg2.evaluate("() => ({ modelos: models.length, canarios: " + CANARIOS + ".length })")
    R["D_dlg5"]=R["dialogos"][nd:]
    pg2.close()
    # y si esa pestana MUERE de verdad: se mata el proceso de su pagina (SIGKILL, como cuando el sistema la cierra por
    # memoria: sin pagehide ni nada; solo los procesos de pagina de ESTA prueba) y se vuelve a cargar LA MISMA pestana,
    # como con "Volver a cargar" en "Esta pagina tiene problemas". Playwright ya no maneja esa pagina: se sigue por CDP.
    R["D_cayo"]=[]
    pg.on("crash", lambda x: R["D_cayo"].append(1))
    R["D_idViva"]=pg.evaluate("() => { const k = Object.keys(localStorage).find(x => x.indexOf('visor.cargaPc.') === 0 && /VIVA-EN-OTRA/.test(localStorage.getItem(x))); return k ? k.slice('visor.cargaPc.'.length) : null; }")
    R["D_matados"]=mata_renderers_propios()
    time.sleep(1.5)
    # 1) desde una pestana NUEVA: su canario quedo (sin pagehide). Mientras su latido es reciente podria estar ocupada; en
    #    cuanto lleva mas de 30 s parado (aqui se envejece) se sabe que murio y se pregunta. Aceptar: abre la sesion.
    nd=len(R["dialogos"])
    pg3=pagina(cc)
    pg3.goto(B+"/acceso")
    R["D_quedo"]=pg3.evaluate("id => !!localStorage.getItem('visor.cargaPc.' + id)", R["D_idViva"])
    pg3.evaluate("id => { const k = 'visor.cargaPc.' + id, c = JSON.parse(localStorage.getItem(k)); c.t -= 60000; c.v = Date.now() - 45000; localStorage.setItem(k, JSON.stringify(c)); return true; }", R["D_idViva"])
    pg3.goto(B+"/?entrar=1&interfaz=nueva")
    R["D_t6"]=espera(pg3, LISTO, 90000)
    pg3.wait_for_timeout(500)
    R["D_trasCaida"]=pg3.evaluate("() => ({ modelos: models.length, canarios: " + CANARIOS + ".length })")
    R["D_dlg6"]=R["dialogos"][nd:]
    # 2) la direccion de Erick (?portada=mapa: abre el mapa, nada se reabre solo): igual se avisa que la pagina murio
    pg3.goto(B+"/acceso")
    pg3.evaluate("() => { const x = Date.now() - 60000; localStorage.setItem('visor.cargaPc.muerta2', JSON.stringify({ t: x, v: x, id: 'muerta2', tipo: 'modelos', n: ['ARQ-PRINCIPAL.nwd'], total: 7, mb: 2300 })); return true; }")
    nd=len(R["dialogos"])
    pg3.goto(B+"/?entrar=1&interfaz=nueva&portada=mapa")
    pg3.wait_for_timeout(4500)
    R["D_mapaPortada"]=pg3.evaluate("() => ({ modelos: models.length, canarios: " + CANARIOS + ".length })")
    R["D_dlg7"]=R["dialogos"][nd:]
    try: cc.close()
    except Exception as x: R["err"].append("al cerrar: "+str(x)[:160])
    # 3) la MISMA pestana que se vuelve a cargar tras caerse conserva su sessionStorage: de eso se fia el visor para saber
    #    al instante que fue ESA la que murio. Se comprueba en Chromium de verdad, en el servidor del visor, en un contexto
    #    sin desvios de red (con ellos, Playwright no deja volver a cargar una pagina caida).
    R["D_sesionTrasCaida"]=None
    try:
      cx=b.new_context(); px=cx.new_page()
      px.goto(B+"/acceso")
      px.evaluate("() => { sessionStorage.setItem('visor.pestana', 'pestana-de-prueba'); return true; }")
      cdpx=cx.new_cdp_session(px)
      R["D_matados2"]=mata_renderers_propios()
      time.sleep(1.5)
      cdpx.send("Page.reload")
      time.sleep(3)
      r=cdpx.send("Runtime.evaluate", {"expression": "JSON.stringify([sessionStorage.getItem('visor.pestana'), location.pathname])", "returnByValue": True})
      R["D_sesionTrasCaida"]=json.loads(((r or {}).get("result") or {}).get("value") or "null")
      cx.close()
    except Exception as x: R["err"].append("misma pestana: "+str(x)[:200])
  except Exception as x:
    R["excepcion"]=str(x)[:900]
  b.close()
print(json.dumps(R, default=str))
`);
    const corre = (args, ms) => new Promise((res4) => { const h = cp.spawn('python3', args); let o = '', e2 = ''; h.stdout.on('data', t => { o += t; }); h.stderr.on('data', t => { e2 += t; }); const t = setTimeout(() => { h.kill(); }, ms); h.on('close', () => { clearTimeout(t); res4({ o, e: e2 }); }); });
    const sal = await corre([path.join(datosDir, 'v.py'), path.join(datosDir, 'conf.json')], 1500000);
    try { RB = JSON.parse(sal.o.trim().split('\n').pop()); } catch (e) { console.log(sal.o.slice(-1500) + sal.e.slice(-3000)); }
  }
  if (RB) try {
    const Q = RB;
    const seccion = (nombre, f) => { try { f(); } catch (e) { ok(false, 'las comprobaciones del escenario ' + nombre + ' se cortaron (falta lo suyo): ' + ((e && e.message) || e)); } };
    if (process.env.V398_DEBUG) fs.writeFileSync(process.env.V398_DEBUG, JSON.stringify(Q, null, 1));
    if (Q.excepcion) ok(false, 'la prueba en el navegador se corto: ' + Q.excepcion.slice(0, 500));
    // A) Memoria del visor
    seccion('A', () => {
    const I = Q.A_info || { filas: [] }, f0 = I.filas[0] || [], f1 = I.filas[1] || [];
    ok(Q.invita === 200 && Q.A_t != null && Q.A_boton && Q.A_boton.visible && /^Memoria \d/.test(Q.A_boton.texto || '') && Q.A_canario === 0,
       'EL VISOR (interfaz nueva) con dos modelos: el boton "Memoria" esta en la barra de arriba con la cifra (' + (Q.A_boton || {}).texto + '); terminada la carga, sin canario');
    ok(f0[0] === 'MD-FED-100022.nwd' && f0[1] === 1536 * MB && f0[2] && f0[2].cpu === f0[3] * 40000 && f1[1] === 50 * MB && I.indice.entradas > 0 && I.indice.bytes > 0 &&
       /1\.50 GB/.test(Q.A_tabla || '') && /Índice de propiedades/.test(Q.A_tabla || '') && /Plano superpuesto/.test(Q.A_tabla || '') && /Caché de interferencias/.test(Q.A_tabla || '') && !/Límite del visor de Autodesk/.test(Q.A_tabla || '') &&
       !/Planos descargados/.test(Q.A_tabla || '') && Q.A_flot && Q.A_flot.flotante && Q.A_flot.resize === 'both',
       '"Memoria del visor": cada modelo con su archivo (1.50 GB), la geometria que el visor de Autodesk dice tener y sus piezas; el indice, el plano y la cache de interferencias; la ventana se mueve y cambia de tamano');
    const idb0 = Q.A_idb0 || {}, rFed = (idb0.resumenes || []).find(x => x[0] === 'MD-FED-100022.nwd') || [];
    ok(Q.A_sinMapa === true && Q.A_sinMapa2 === true && /^Armar los mapas de niveles \(2\)$/.test(Q.A_btnMapas || '') && Q.A_mapaSolo != null && idb0.v === 2 && idb0.mapas >= 2 &&
       /^Primer Nivel:\d+\|Segundo Nivel:\d+\|Tercer Nivel:\d+$/.test(rFed[1] || '') && rFed[2] === 'Vista 3D' && /MD-FED-100022\.nwd · mapa ✓/.test(Q.A_formTxt || ''),
       'EL MAPA DE NIVELES: quien no usa los niveles no gasta nada (ni con la ventana abierta); "Armar los mapas de niveles (2)" arma el de cada modelo entero y lo guarda en este equipo (' +
       rFed[1] + ', de la "' + rFed[2] + '"); la ventana lo dice ("mapa ✓")');
    const fm = Q.A_form || {};
    ok(JSON.stringify(fm.niv) === '["Tercer Nivel"]' && fm.mod0 === true && fm.mod1 === false && fm.sin === false,
       '   lo que estabas marcando (niveles, modelos y "lo que no tiene nivel") se conserva cuando la ventana se rehace sola');
    const oc = Q.A_ocupado || {};
    ok(oc.o === 'cargando modelos' && oc.n0 === 2 && oc.n1 === 2 && (Q.A_dlgOcupado || []).some(x => /Espera a que el visor termine \(cargando modelos\)/.test(x)),
       '   con el visor cargando, "Quitar" (y Recargar, Liberar, Vaciar) no hace nada y lo dice');
    const a0 = Q.A_antes || {}, a1 = Q.A_despues || {}, a2 = Q.A_vuelta || {}, a3 = Q.A_completo || {};
    const p1 = (a1.parcial || [])[0] || {};
    ok(JSON.stringify(Q.A_niveles0) === '["Primer Nivel","Segundo Nivel","Tercer Nivel"]' && Q.A_tRed != null && p1.aplicado === true && p1.fuera === 0 &&
       a1.piezas[0] < a0.piezas[0] * 0.5 && a1.piezas[0] === p1.piezas && p1.antes === a0.piezas[0] && (a1.cargas || []).some(x => x > 0) &&
       JSON.stringify(Q.A_niveles1) === '["Primer Nivel"]' && a1.total < a0.total && a1.canario === 0,
       '"CARGAR SOLO ALGUNOS NIVELES" (Primer Nivel): el modelo se recarga con la lista (opcion ids), Autodesk lo respeta (' + (a1.piezas || [])[0] + ' de ' + (a0.piezas || [])[0] +
       ' piezas) y el indice queda con lo cargado (● Nivel: Primer Nivel; ' + a1.total + ' de ' + a0.total + ' elementos)');
    ok((a1.solo || [])[0] && a1.solo[0].niveles.join() === 'Primer Nivel' && a1.solo[0].sinNivel === false && (a1.solo || [])[1] === null && a1.piezas[1] === a0.piezas[1] &&
       (Q.A_ses || [])[0] && Q.A_ses[0].niveles.join() === 'Primer Nivel' && Q.A_idb > 0 && /solo Primer Nivel/.test(Q.A_tabla1 || '') && /✓/.test(Q.A_tabla1 || ''),
       '   el modelo sin elementos en ese nivel se queda como estaba; la sesion dice "soloNiveles", la lista se guarda en este equipo (' + Q.A_idb + ' elementos) y la ventana lo muestra');
    const s1 = Q.A_ses1 || {};
    ok(s1.modoFed === 'compartidas' && s1.gis && s1.gis.e === 512000.5 && s1.guardada === 'compartidas' && s1.oculta === true,
       '   la recarga por niveles conserva lo demas de la sesion (modo de coordenadas, origen GIS); la ventana se esconde mientras recarga');
    const p2 = (a2.parcial || [])[0] || {};
    ok(Q.A_t2 != null && p2.aplicado === true && a2.piezas[0] === a1.piezas[0] && (a2.cargas || []).some(x => x > 0) && JSON.stringify(Q.A_niveles2) === '["Primer Nivel"]',
       '   AL VOLVER A ENTRAR (recargar la pagina): se carga por niveles otra vez, con la lista de este equipo, sin pedir nada');
    const ao = Q.A_otro || {}, po = (ao.parcial || [])[0] || {};
    ok(JSON.stringify(Q.A_lista2) === '["Primer Nivel","Segundo Nivel","Tercer Nivel"]' && JSON.stringify(Q.A_marcados2) === '["Primer Nivel"]' && Q.A_t25 != null && po.aplicado === true && po.fuera === 0 &&
       ao.piezas[0] < a0.piezas[0] * 0.5 && ao.piezas[0] !== a1.piezas[0] && JSON.stringify(Q.A_nivelesO) === '["Segundo Nivel"]' && (ao.cargas || []).slice(-2)[0] > 0,
       '   PASAR A OTRO PISO sin cargar todo: con el modelo por niveles, la ventana ofrece los 3 niveles (del resumen de su mapa; marcado el actual) y "Segundo Nivel" carga solo ese (' +
       (ao.piezas || [])[0] + ' piezas; ● Nivel: Segundo Nivel)');
    ok(Q.A_t3 != null && (a3.solo || []).every(x => x === null) && a3.piezas[0] === a0.piezas[0] && JSON.stringify(Q.A_niveles3) === JSON.stringify(Q.A_niveles0),
       '   "Volver a cargar todo completo": los modelos enteros otra vez (todos los niveles)');
    });
    // B) Autodesk no respeta la lista
    seccion('B', () => {
    const b0 = Q.B_antes || {}, b1 = Q.B_despues || {}, pb = (b1.parcial || [])[0] || {};
    ok(Q.B_t2 != null && pb.aplicado === false && pb.fuera > 0 && b1.piezas[0] === b0.piezas[0] && (b1.solo || [])[0] === null && JSON.stringify(Q.B_niveles) === '["Primer Nivel","Segundo Nivel","Tercer Nivel"]' &&
       /NO respeto la lista/.test(JSON.stringify(b1.ultima || '')) && /Autodesk no aplicó los niveles/.test(Q.B_tabla || ''),
       'SI EL VISOR DE AUTODESK NO RESPETARA LA LISTA (cargara todo): se detecta contando piezas, se DICE ("NO respeto la lista") y el modelo queda como entero (indice completo)');
    });
    // C) el plano superpuesto
    seccion('C', () => {
    const c1 = Q.C_1 || {}, c2 = Q.C_2 || {}, cc0 = Q.C_cambio || {}, cl = Q.C_libre || {}, cv = Q.C_vuelve || {};
    ok(Q.C_t != null && c1.activo && c1.tex && Math.max(c1.tex.w, c1.tex.h) === 4096 && c1.tex.bytes <= 64e6 && c1.tex.bytes === c1.tex.w * c1.tex.h * 4 && c1.tex.pesado === true &&
       c1.lienzo && c1.lienzo[0] === c1.tex.w && c1.mem.base && c1.mem.bytes >= c1.tex.bytes * 2 && c1.segs === 200 && c1.canario === 0,
       'EL PLANO SUPERPUESTO (A0, tarjeta de 16.384, federado de 1,5 GB): la lamina sale de ' + (c1.tex ? c1.tex.w + ' x ' + c1.tex.h + ' = ' + Math.round(c1.tex.bytes / MB) + ' MB' : '?') +
       ' (con la guarda de antes, ' + Math.round(bA0v / MB) + ' MB), los 200 trazos del plano, y el canario se retira al terminar');
    ok(Q.C_suelta0 === 1, '   abrir el plano de equipamiento con el de estructuras abierto SUELTA el de estructuras (su PDF entero, que antes quedaba en memoria)');
    ok(cc0.tex === false && cc0.segs === null && cc0.disp > c1.disp && cc0.lienzoViejo && cc0.lienzoViejo[0] === 0 && cc0.destruido === 1 &&
       c2.activo && c2.segs === 34 && c2.tex && c2.tex.bytes <= 64e6,
       '   al abrir OTRO plano con uno superpuesto, la lamina del anterior se SUELTA (textura, lienzo y su PDF) y el nuevo trae SUS trazos (34), no los 200 del anterior (el error de antes con la misma pagina)');
    ok((Q.C_apagado || {}).tex === true && cl.tex === false && cl.segs === null && cl.mem.bytes === 0 && cl.disp > c2.disp && cv.activo && cv.segs === 34,
       '   quitarlo de la vista la guarda (volver a ponerlo es inmediato); "Liberar" en Memoria del visor la suelta del todo, y se vuelve a dibujar al pedirla');
    const cpl = Q.C_planosLib || {};
    ok(/Planos descargados\s+3 MB\s+1 PDF de Forma o Aconex/.test(Q.C_planos || '') && cpl.forma === false && cpl.local === true && cpl.boton === false,
       '   "Planos descargados" (los PDF bajados de Forma o Aconex): se cuentan y "Liberar" los suelta (se vuelven a descargar al abrirlos); los del equipo no se tocan');
    const g1 = Q.G_1 || {};
    ok(Q.G_t != null && g1.activo && g1.tex && Math.max(g1.tex.w, g1.tex.h) === 8192 && g1.tex.bytes <= 256e6 && g1.tex.pesado === false && g1.segs === 200,
       '   con un federado LIVIANO (un modelo de 50 MB, donde no falta memoria) la lamina es mas nitida: ' + (g1.tex ? g1.tex.w + ' x ' + g1.tex.h + ' = ' + Math.round(g1.tex.bytes / MB) + ' MB' : '?'));
    });
    // E) el mapa solo y anadir por niveles
    seccion('E', () => {
    const e0 = Q.E_antes || {}, ea = Q.E_anade || {}, pa = (ea.parcial || [])[1] || {}, ev = Q.E_vuelta || {}, ez = Q.E_vacio || {};
    const dlgE = (Q.E_dlg || []).join(' ');
    ok(JSON.stringify(Q.E_doble) === '[1,0]', '"Armar los mapas de niveles" dos veces seguidas: el primero arma el mapa, el segundo no repite (en un modelo pesado serian dos veces la memoria)');
    ok(Q.E_t != null && Q.E_mapa0 === false && Q.E_t1 != null && Q.E_t2 != null && /confirm: La sesión está cargada por niveles: Primer Nivel \(y lo que no tiene nivel\)/.test(dlgE) &&
       /¿Cargar también el modelo que añades solo con esos niveles\?/.test(dlgE) && (ea.solo || [])[1] && ea.solo[1].niveles.join() === 'Primer Nivel' && ea.solo[1].sinNivel === true &&
       pa.sinLista === true && pa.motivo === 'sinMapa' && ea.piezas[1] === e0.piezas[0] && (ea.cargas || []).slice(-1)[0] === 0 &&
       /"MD-EQ-01\.rvt": este equipo aún no tiene su mapa de niveles, así que va entero/.test((ea.ultima || []).join(' ')) &&
       /todos \(pedido: Primer Nivel \+ sin nivel; aquí va entero\)/.test(Q.E_tabla || '') && JSON.stringify(Q.E_nivelesA) === '["Primer Nivel","Segundo Nivel","Tercer Nivel"]',
       'ANADIR MODELOS A UNA SESION POR NIVELES: se ofrece cargarlos con los mismos niveles; uno que este equipo nunca cargo entero va entero esta vez, y se dice (la tabla: "aquí va entero")');
    const ie = Q.E_idb || {};
    ok(Q.E_mapa1 != null && (ie.resumenes || []).some(x => x[0] === 'MD-EQ-01.rvt' && /Primer Nivel:\d+/.test(x[1])) &&
       JSON.stringify(Q.E_vista) === '[{"niveles":["Primer Nivel"],"sinNivel":true},{"niveles":["Primer Nivel"],"sinNivel":true}]',
       '   y su mapa se arma solo en cuanto termina de leerlo (' + Q.E_mapa1 + ' s); una vista guardada recuerda que van por niveles');
    const mo = Q.E_motivos || {};
    ok(mo.a === null && mo.ma === 'vacio' && mo.b === null && mo.mb === 'sinMapa' && mo.c > 0 && mo.vc === 'Vista 3D' && mo.mc === null,
       '   la lista de un modelo sale de su mapa (y lleva la vista de la que es); sin elementos en esos niveles o sin mapa en este equipo, se sabe por que');
    const pv0 = (ev.parcial || [])[0] || {}, pv1 = (ev.parcial || [])[1] || {};
    ok(Q.E_t3 != null && pv0.aplicado === true && pv1.aplicado === true && ev.piezas[1] < e0.piezas[0] * 0.5 && (ev.cargas || []).slice(-2).every(x => x > 0) &&
       JSON.stringify(Q.E_niveles) === '["Primer Nivel"]',
       '   AL VOLVER A ENTRAR, los dos por niveles (cada uno con su mapa): ' + (ev.piezas || []).join(' y ') + ' piezas en vez de ' + e0.piezas[0] + ' cada uno');
    const pz1 = (ez.parcial || [])[1] || {};
    ok(Q.E_t4 != null && pz1.sinLista === true && pz1.motivo === 'vacio' && (ez.solo || [])[1] === null && ez.piezas[1] === e0.piezas[0] &&
       /no tiene elementos en esos niveles/.test((ez.ultima || []).join(' ')),
       '   con niveles que ese modelo no tiene (se llaman distinto): va entero, se dice y la eleccion se quita');
    });
    // F) otra vista
    seccion('F', () => {
    const fp = Q.F_parcial || {}, fo = Q.F_otra || {}, pf = (fo.parcial || [])[0] || {}, fb = Q.F_vueltaB || {}, pfb = (fb.parcial || [])[0] || {};
    ok(Q.F_v0 === 'Vista 3D' && Q.F_t1 != null && Q.F_t2 != null && (fo.vistas || [])[0] === 'Vista 3D B' && pf.sinLista === true && pf.motivo === 'otraVista' &&
       (fo.cargas || []).slice(-1)[0] === 0 && fo.piezas[0] > fp.piezas[0] && (fo.solo || [])[0] && fo.solo[0].niveles.join() === 'Segundo Nivel' &&
       /es de la vista "Vista 3D" y se cargó "Vista 3D B": va entero/.test((fo.ultima || []).join(' ')),
       'LA LISTA ES DE UNA VISTA: si el modelo se carga con otra vista (sus elementos pueden ser otros), va entero y se dice; la eleccion se conserva');
    const fm2 = Q.F_misma || {}, pfm = (fm2.parcial || [])[0] || {};
    ok(Q.F_mapaB != null && Q.F_t25 != null && pfm.aplicado === true && (fm2.cargas || []).slice(-1)[0] > 0 && fm2.piezas[0] === fp.piezas[0] &&
       Q.F_t3 != null && pfb.aplicado === true && fb.piezas[0] === fp.piezas[0] && (fb.cargas || []).slice(-1)[0] > 0,
       '   el mapa de la otra vista se arma solo (' + Q.F_mapaB + ' s) y la siguiente carga ya va por niveles con esa vista: en la misma pagina y al volver a entrar');
    });
    // H) Autodesk lista todas las piezas pero solo trae la geometria de las pedidas
    seccion('H', () => {
    const h0 = Q.H_antes || {}, h1 = Q.H_despues || {}, ph = (h1.parcial || [])[0] || {}, hg = Q.H_geo || {};
    ok(Q.H_t1 != null && ph.aplicado === true && ph.porGeometria === true && ph.listadas === h0.piezas && ph.piezas < h0.piezas * 0.5 && ph.compartidas > 0 && (h1.solo || [])[0] &&
       hg.piezas === h0.piezas && hg.geo && h0.geo && hg.geo.cpu < h0.geo.cpu * 0.5 && JSON.stringify(Q.H_niveles) === '["Primer Nivel"]' &&
       /Autodesk deja las demas en su lista, pero sin su geometria/.test((h1.ultima || []).join(' ')) && /solo Primer Nivel/.test(Q.H_tabla || '') && /✓/.test(Q.H_tabla || ''),
       'SI AUTODESK DEJA TODAS LAS PIEZAS EN SU LISTA PERO SOLO TRAE LA GEOMETRIA DE LAS PEDIDAS (como podria hacerlo con SVF2, que ademas comparte mallas entre piezas iguales): se reconoce por la geometria (' +
       (hg.geo ? Math.round(hg.geo.cpu / MB) : '?') + ' MB en vez de ' + (h0.geo ? Math.round(h0.geo.cpu / MB) : '?') + '), cuenta como aplicada y se dice');
    });
    // D) el canario
    seccion('D', () => {
    const d1 = (Q.D_dlg1 || []).join(' '), d2 = (Q.D_dlg2 || []).join(' '), d3 = (Q.D_dlg3 || []).join(' '), d4 = (Q.D_dlg4 || []), d5 = (Q.D_dlg5 || []), d6 = (Q.D_dlg6 || []).join(' ');
    ok((Q.D_cancela || {}).modelos === 0 && (Q.D_cancela || {}).cargas === 0 && /confirm: La ultima vez, la pagina se cerro a mitad de cargar 2 modelo\(s\) \(1\.66 GB en archivos\)/.test(d1) &&
       /MD-EQ-01\.rvt/.test(d1) && /Cargar solo algunos niveles/.test(d1) && (Q.D_cancela || {}).canario === 0,
       'SI LA PAGINA MURIO A MITAD DE UNA CARGA: al volver NO se reabre sola; pregunta (que modelos, cuanto pesaban, que hacer); Cancelar: a Proyectos');
    ok(Q.D_t != null && (Q.D_acepta || {}).modelos === 1 && (Q.D_acepta || {}).canario === 0 && /se cerro a mitad de cargar/.test(d2),
       '   Aceptar: se abre la sesion igual (y terminada la carga no queda canario)');
    ok(Q.D_tp != null && (Q.D_plano || {}).modelos === 1 && /alert: La ultima vez, la pagina se cerro al superponer el plano "EQ-PLANO\.pdf"/.test(d3) && !/confirm:/.test(d3),
       '   si murio al SUPERPONER EL PLANO: la sesion se abre como siempre (los modelos cabian) y se avisa que fue el plano');
    const dM = (Q.D_dlgM || []).join(' '), dO = (Q.D_dlgO || []);
    ok(Q.D_tm != null && (Q.D_mapa || {}).modelos === 1 && (Q.D_mapa || {}).sinMapasSolos === true && !/confirm:/.test(dM) &&
       /alert: La ultima vez, la pagina se cerro mientras armaba el mapa de niveles de "MD-FED-100022\.nwd"/.test(dM),
       '   si murio ARMANDO UN MAPA DE NIVELES: la sesion se abre como siempre, se avisa, y en esa pagina los mapas ya no se arman solos (no hay bucle)');
    ok(Q.D_to != null && (Q.D_ocupada || {}).modelos === 1 && (Q.D_ocupada || {}).sigue === true && !dO.some(x => /se cerro/.test(x)),
       '   otra pestana que no contesta pero con el latido reciente (ocupada) no se da por muerta: ni pregunta ni se le borra el canario');
    ok(Q.D_durante && /"tipo":"modelos"/.test(Q.D_durante) && Q.D_trasNavegar === 0 && Q.D_t4 != null && !d4.some(x => /se cerro/.test(x)),
       '   una carga cortada cerrando la pagina NORMAL (ir a otra pagina) no deja canario: al volver, todo como siempre');
    ok(Q.D_t5 != null && (Q.D_dosPest || {}).modelos === 1 && (Q.D_dosPest || {}).canarios === 1 && !d5.some(x => /se cerro/.test(x)),
       '   DOS PESTANAS: abrir el visor en otra pestana mientras la primera carga no la da por muerta (no pregunta nada y no borra su canario)');
    const tc = Q.D_trasCaida || {};
    ok(Q.D_matados >= 1 && (Q.D_cayo || []).length > 0 && Q.D_idViva && Q.D_quedo === true && Q.D_t6 != null &&
       /confirm: La ultima vez, la pagina se cerro a mitad de cargar 1 modelo\(s\)/.test(d6) && /VIVA-EN-OTRA-PESTANA\.rvt/.test(d6) && tc.modelos === 1 && tc.canarios === 0,
       '   y si esa pestana se CAE de verdad (se mata el proceso de su pagina, como con "Out of Memory"): su canario queda; desde otra pestana, en cuanto su latido lleva medio minuto parado, se sabe y se pregunta; Aceptar: abre la sesion');
    ok(Q.D_matados2 >= 1 && JSON.stringify(Q.D_sesionTrasCaida) === '["pestana-de-prueba","/acceso"]',
       '   la MISMA pestana que se vuelve a cargar tras caerse (Chromium de verdad, proceso matado) conserva su sessionStorage: con eso el visor sabe AL INSTANTE que fue ella (la logica, en la prueba de unidad de arriba)');
    const d7 = (Q.D_dlg7 || []).join(' '), mp = Q.D_mapaPortada || {};
    ok(/alert: La ultima vez, la pagina se cerro a mitad de cargar 7 modelo\(s\) \(2\.25 GB en archivos\)/.test(d7) && /ARQ-PRINCIPAL\.nwd/.test(d7) && /Cargar solo algunos niveles/.test(d7) &&
       !/confirm:/.test(d7) && mp.modelos === 0 && mp.canarios === 0,
       '   con la direccion de Erick (?portada=mapa, que abre el mapa y no reabre nada solo) tambien se AVISA que la pagina murio, cuantos modelos y que hacer');
    });
    const errs = (Q.err || []).filter(e => !/favicon|net::ERR|Failed to load resource/.test(e));
    ok(errs.length === 0, 'sin errores de JavaScript' + (errs.length ? ': ' + JSON.stringify(errs).slice(0, 400) : ''));
  } catch (e) { ok(false, 'las comprobaciones del navegador se cortaron (falta lo de algun escenario): ' + ((e && e.message) || e)); }
  else if (listo && tres) ok(false, 'la prueba en el navegador no devolvio resultados');
  pr.kill(); aps.close();
  try { fs.unlinkSync(envoltorio); } catch (e) {}
  try { fs.rmSync(datosDir, { recursive: true, force: true }); } catch (e) {}
  if (fallos) { console.log('\n== ' + fallos + ' FALLOS =='); process.exit(1); }
  console.log('\n== v1.397 EN ORDEN ==');
})();
