/*
 * BATERIA v1.478 — LOOKAHEAD 4D: el modulo del CDE (v0.35.8), en el visor.
 *
 * Pedido del 30/11/2026: traer al visor todo lo del Lookahead 4D y lo ultimo de las tablas de planificacion del CDE (las tablas no cambiaron
 * entre la v0.35.1 y la v0.35.8). La pantalla (lookahead.js) es la del CDE; el calculo es el de las tablas, sobre el indice del visor; la
 * configuracion, las fechas reales, los protocolos, su conformidad y sus fotos se guardan por proyecto en el servidor del visor.
 *
 * v1.479: la pantalla y el servidor del Lookahead pasaron a ser los del «Lookahead 4D variable» del CDE (v0.36.24). Aqui queda lo que no cambio
 * (el codigo en su sitio y las reglas del servidor); el recorrido en el navegador, con la pantalla nueva, esta en pruebas-v479.js.
 */
'use strict';
const fs = require('fs'), cp = require('child_process'), os = require('os'), path = require('path'), http = require('http'), vm = require('vm');
const { VISOR_FALSO, threeMin, b64 } = require('./pruebas-datos/autodesk-de-mentira');
let fallos = 0;
const ok = (c, m) => { if (c) console.log('  OK  ' + m); else { console.log('FALLO ' + m); fallos++; } };
const leer = (f) => fs.readFileSync(f, 'utf8');
const SALIDA = process.env.V478_CAPTURAS || '';
const fin = () => { console.log(fallos ? '\n' + fallos + ' FALLO(S)' : '\nTODO OK'); process.exit(fallos ? 1 : 0); };

console.log('--- 0. El codigo ---');
const la = leer('public/js/lookahead.js'), tp = leer('public/js/tablas-plan.js'), srv = leer('server.js'), ls = leer('lookahead-servidor.js'), html = leer('public/index.html'), mods = leer('public/js/modulos.js'), inu = leer('public/js/interfaz-nueva.js'), cj = leer('public/js/conformidad.js');
ok(/data-m="lookahead"/.test(html) && /js\/lookahead\.js\?v=548/.test(html) && html.indexOf('js/tablas-plan.js') < html.indexOf('js/lookahead.js') && fs.existsSync('public/js/visor-video4d.js') && fs.existsSync('public/vendor/mp4-muxer.js') &&
   fs.existsSync('public/conformidad.html') && fs.existsSync('public/css/conformidad.css') && /conformidad\.js\?v=548/.test(leer('public/conformidad.html')),
   'el modulo esta en la barra (data-m="lookahead"), se carga despues de las tablas; vienen el video 4D, su codificador y la pagina de conformidades para celular; token 548');
ok(/lookahead:\s+\{ grupo: 'libre', lookahead: true \}/.test(mods) && /laAlternar\(tiene\('lookahead'\)\)/.test(mods) && /'tablas', 'lookahead', 'clash'/.test(mods) && /'Lookahead 4D', 'lookahead', 'izq'/.test(inu) && !/PERMITIDOS_VISITANTE = \[[^\]]*lookahead/.test(inu),
   'modulos.js lo enciende y lo apaga; esta en «Componentes a usar» de la interfaz nueva, y no entre los de visitantes');
ok(/require\('\.\/lookahead-servidor'\)\.monta\(app, \{/.test(srv) && !/app\.put\(/.test(ls) && (ls.match(/app\.post\(/g) || []).length === 5 && (ls.match(/app\.get\(/g) || []).length === 2 && /escribe, crudo/.test(ls) && /soloEquipo/.test(ls) && /if \(visitante\(req\)\) return res\.json\(\{ config: null/.test(ls) && /firmaFoto\(req\.body\)/.test(ls),
   'servidor: configuracion por proyecto, conformidad y fotos (solo imagenes, por la firma del archivo); guarda quien puede escribir; un visitante no recibe nada');
ok(/function laMonta\(V\) \{/.test(la) && /function laPrepara\(V\) \{/.test(la) && /laPrepara\(V\)/.test(tp) && /laApi\(url, o\)/.test(tp) && !/\bCDE\b/.test(la.slice(la.indexOf('function laMonta'), la.indexOf('function laEstilos'))) && !/export |\.vtop/.test(la) && /method: 'POST'/.test(cj) && !/'PUT'/.test(cj),
   'lookahead.js es el modulo del CDE con el `V` de las tablas; lo que pide de mas (colorear, captura, ventanas) se lo da el visor');

console.log('--- 1. El servidor (con un almacen de prueba) ---');
{
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'v478s-')), R = {}, app = { post: (u, ...h) => { R['POST ' + u] = h; }, get: (u, ...h) => { R['GET ' + u] = h; } };
  let rol = 'miembro';
  const M = require('./lookahead-servidor.js').monta(app, { requireAuth: (q, s, n) => n(), puedeEscribir: () => rol === 'miembro', quienEs: () => 'usuario.prueba@ejemplo.pe', leeJsonSeguro: (r, v) => { try { return JSON.parse(fs.readFileSync(r, 'utf8')); } catch (e) { return v; } },
    guardaYRespalda: (r, d) => { fs.mkdirSync(path.dirname(r), { recursive: true }); fs.writeFileSync(r, JSON.stringify(d)); }, RAIZ_DATOS: dir, seguro: (p) => String(p || '').replace(/[^\w.-]/g, '_').slice(0, 120), campo: (c) => c && c.tipo === 'param' && c.nombre ? { tipo: 'param', nombre: String(c.nombre) } : null, express: null });
  const llama = (ruta, req) => { let st = 200, cuerpo = null; const res = { status: (c) => { st = c; return res; }, json: (j) => { cuerpo = j; return res; }, setHeader: () => {} }; const hs = R[ruta]; let i = 0; const sig = () => { const h = hs[i++]; if (h) h(Object.assign({ params: {}, query: {}, session: rol === 'visitante' ? { visitante: true } : {} }, req), res, sig); }; sig(); return { st, cuerpo }; };
  const K = '01.01|Muros|SECTOR A|2026-11-02|2026-11-06', P = { pid: 'b.p1' };
  const g1 = llama('POST /api/proyectos/:pid/lookahead', { params: P, body: { config: { campos: { codigo: { tipo: 'param', nombre: 'Partida' }, inicio: { tipo: 'param', nombre: 'Ini' }, fin: { tipo: 'param', nombre: 'Fin' }, otro: { tipo: 'param', nombre: 'x' } }, semanas: 99, reales: { [K]: { ini: '2026-11-02', fin: 'ayer' }, z: {} }, protocolos: { [K]: { n: 'PL-001', por: 'A' }, mal: { n: 'X-1' } }, mascaras: [{ largo: 6, partes: [2, 2, 2], orden: 'dma' }, { largo: 6, partes: [1, 2, 2], orden: 'dma' }], noFecha: ['n/a', 'N/A '] } } });
  const c1 = (g1.cuerpo || {}).config || {};
  ok(g1.st === 200 && Object.keys(c1.campos).join() === 'codigo,inicio,fin' && c1.semanas === 12 && Object.keys(c1.reales).length === 1 && c1.reales[K].fin === '' && Object.keys(c1.protocolos).join() === K && c1.mascaras.length === 1 && c1.noFecha.join() === 'N/A',
     'guardar limpia lo que entra: solo los siete campos, semanas de 1 a 12, fechas reales validas, protocolos PL-nnn, mascaras que suman y textos «no es fecha» sin repetir');
  const mal1 = llama('POST /api/proyectos/:pid/lookahead/conformidad', { params: P, body: { clave: K, conf: { nod: 'si', por: 'usuario.prueba' } } }), mal2 = llama('POST /api/proyectos/:pid/lookahead/conformidad', { params: P, body: { clave: K, conf: { nod: 'si', por: 'Rosa Diaz' } } }), mal3 = llama('POST /api/proyectos/:pid/lookahead/conformidad', { params: P, body: { clave: 'no-esta', conf: {} } });
  const bien = llama('POST /api/proyectos/:pid/lookahead/conformidad', { params: P, body: { clave: K, conf: { nod: 'si', nodCod: 'NOD-7', por: 'Rosa Diaz', liberada: 'si', liberadaPor: 'Luis Rojas', resultado: 'correcto', enModelo: 'no', fotos: [{ id: 'fabcdefgh1', nombre: 'a.jpg' }, { id: '../x' }] } } });
  ok(mal1.st === 400 && /nombre y apellido/.test(mal1.cuerpo.mensaje) && mal2.st === 400 && /código de la NOD/.test(mal2.cuerpo.mensaje) && mal3.st === 404 && bien.st === 200 && bien.cuerpo.conf.nod === 'si' && /^\d{4}-\d{2}-\d{2}$/.test(bien.cuerpo.conf.nodDesde) && bien.cuerpo.conf.fotos.length === 1 && bien.cuerpo.conf.por === 'Rosa Diaz',
     'la conformidad sigue las reglas del CDE: nombre de la persona (no el alias de la cuenta), codigo de la NOD, su fecha la pone el servidor, y solo fotos con identificador valido');
  const cierra = llama('POST /api/proyectos/:pid/lookahead/conformidad', { params: P, body: { clave: K, conf: { nod: 'no', por: 'Rosa Diaz', nodCierre: bien.cuerpo.conf.nodDesde } } });
  const pisa = llama('POST /api/proyectos/:pid/lookahead', { params: P, body: { config: { campos: c1.campos, protocolos: {} } } });
  ok(cierra.st === 200 && cierra.cuerpo.conf.nod === 'no' && cierra.cuerpo.conf.nodCod === 'NOD-7' && cierra.cuerpo.conf.nodCierre === bien.cuerpo.conf.nodDesde && pisa.cuerpo.config.protocolos[K] && pisa.cuerpo.config.protocolos[K].conf.nodCod === 'NOD-7',
     'cerrar la NOD conserva su codigo y su fecha; guardar desde una pantalla vieja no borra protocolos ni pisa una conformidad mas reciente');
  const jpg = Buffer.concat([Buffer.from([0xFF, 0xD8, 0xFF, 0xE0]), Buffer.alloc(40)]), f1 = llama('POST /api/proyectos/:pid/lookahead/fotos', { params: P, body: jpg }), f0 = llama('POST /api/proyectos/:pid/lookahead/fotos', { params: P, body: Buffer.from('<html>no soy una foto</html>') });
  const fid = ((f1.cuerpo || {}).foto || {}).id || '';
  ok(f1.st === 200 && /^f[a-z0-9]{8,40}$/.test(fid) && f1.cuerpo.foto.tipo === 'image/jpeg' && fs.existsSync(path.join(dir, 'lookahead', 'fotos', 'b.p1', fid + '.jpg')) && f0.st === 415 && llama('GET /api/proyectos/:pid/lookahead/fotos/:fid', { params: { pid: 'b.p1', fid: '..%2f..%2fx' } }).st === 404 && llama('GET /api/proyectos/:pid/lookahead/fotos/:fid', { params: { pid: 'b.otro', fid } }).st === 404,
     'fotos: solo imagenes de verdad (JPG, PNG, WebP), con un identificador que pone el servidor; cada proyecto ve las suyas');
  rol = 'lector';
  const l1 = llama('GET /api/proyectos/:pid/lookahead', { params: P }), l2 = llama('POST /api/proyectos/:pid/lookahead', { params: P, body: { config: {} } }), l3 = llama('POST /api/proyectos/:pid/lookahead/fotos', { params: P, body: jpg });
  rol = 'visitante';
  const v1 = llama('GET /api/proyectos/:pid/lookahead', { params: P }), v2 = llama('GET /api/proyectos/:pid/lookahead/fotos/:fid', { params: { pid: 'b.p1', fid } });
  ok(l1.st === 200 && l1.cuerpo.puedeGuardar === false && l1.cuerpo.config.protocolos[K].n === 'PL-001' && l2.st === 403 && l3.st === 403 && v1.cuerpo.config === null && v1.cuerpo.puedeGuardar === false && v2.st === 403,
     'quien solo lee ve la configuracion pero no guarda ni sube fotos; un visitante no recibe ni la configuracion ni las fotos');
  try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {}
}


fin();
