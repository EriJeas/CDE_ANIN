/*
 * BATERIA v1.479 — UN SOLO LOOKAHEAD 4D (con todo lo del «Lookahead 4D variable» del CDE v0.36.24), tablas de planificacion al dia y exportaciones institucionales.
 *
 * Pedidos del 02/12/2026:
 *  1. Lo nuevo del CDE, al visor; y el modulo «Lookahead 4D variable» del CDE, DENTRO del Lookahead 4D del visor, para no tener dos modulos parecidos:
 *     diez pestañas (Modelos, Matriz, Estructura, Cronograma, Lookahead, Metrado, Sectores, Alertas, Seguimiento, Protocolos), el registro de calidad
 *     por formato, las firmas por rol en orden, los equipos con su certificado de calibracion, y en las tablas, parametros repetidos y hasta 8 pestañas.
 *  2. Tablas de planificacion: exportar en HTML (que se pueda manipular) y PDF, y un tablero por tabla. Lookahead 4D: exportar cada pestaña en HTML y
 *     PDF, y un tablero de partidas. Todo con el formato institucional del Excel.
 */
'use strict';
const fs = require('fs'), cp = require('child_process'), os = require('os'), path = require('path'), http = require('http'), vm = require('vm');
const { VISOR_FALSO, threeMin, b64 } = require('./pruebas-datos/autodesk-de-mentira');
let fallos = 0;
const ok = (c, m) => { if (c) console.log('  OK  ' + m); else { console.log('FALLO ' + m); fallos++; } };
const leer = (f) => fs.readFileSync(f, 'utf8');
const SALIDA = process.env.V479_CAPTURAS || '';
const fin = () => { console.log(fallos ? '\n' + fallos + ' FALLO(S)' : '\nTODO OK'); process.exit(fallos ? 1 : 0); };

console.log('--- 0. El codigo ---');
const la = leer('public/js/lookahead.js'), tp = leer('public/js/tablas-plan.js'), srv = leer('server.js'), ls = leer('lookahead-servidor.js'), html = leer('public/index.html'), mods = leer('public/js/modulos.js'), inu = leer('public/js/interfaz-nueva.js'), cj = leer('public/js/conformidad.js');
ok(/data-m="lookahead"/.test(html) && /js\/lookahead\.js\?v=545/.test(html) && html.indexOf('js/tablas-plan.js') < html.indexOf('js/lookahead.js') && fs.existsSync('public/js/visor-video4d.js') && fs.existsSync('public/vendor/mp4-muxer.js') &&
   fs.existsSync('public/conformidad.html') && fs.existsSync('public/css/conformidad.css') && /conformidad\.js\?v=545/.test(leer('public/conformidad.html')),
   'el modulo esta en la barra (data-m="lookahead"), se carga despues de las tablas; vienen el video 4D, su codificador y la pagina de conformidades para celular; token 545');
ok(/lookahead:\s+\{ grupo: 'libre', lookahead: true \}/.test(mods) && /laAlternar\(tiene\('lookahead'\)\)/.test(mods) && /'tablas', 'lookahead', 'clash'/.test(mods) && /'Lookahead 4D', 'lookahead', 'izq'/.test(inu) && !/PERMITIDOS_VISITANTE = \[[^\]]*lookahead/.test(inu),
   'modulos.js lo enciende y lo apaga; esta en «Componentes a usar» de la interfaz nueva, y no entre los de visitantes');
ok(/require\('\.\/lookahead-servidor'\)\.monta\(app, \{/.test(srv) && !/app\.put\(/.test(ls) && (ls.match(/app\.post\(/g) || []).length === 5 && (ls.match(/app\.get\(/g) || []).length === 2 && /escribe, crudo/.test(ls) && /soloEquipo/.test(ls) && /if \(visitante\(req\)\) return res\.json\(\{ config: null/.test(ls) && /firmaFoto\(req\.body\)/.test(ls),
   'servidor: configuracion por proyecto, conformidad y fotos (solo imagenes, por la firma del archivo); guarda quien puede escribir; un visitante no recibe nada');
ok(/function laMonta\(V\) \{/.test(la) && /function laPrepara\(V\) \{/.test(la) && /laPrepara\(V\)/.test(tp) && /laApi\(url, o\)/.test(tp) && !/\bCDE\b/.test(la.slice(la.indexOf('function laMonta'), la.indexOf('function laEstilos'))) && !/export |\.vtop/.test(la) && /method: 'POST'/.test(cj) && !/'PUT'/.test(cj),
   'lookahead.js es el modulo del CDE con el `V` de las tablas; lo que pide de mas (colorear, captura, ventanas) se lo da el visor');

{
  const ex = leer('public/js/exporta-anin.js'), css = leer('public/css/cde-modulos.css'), tc = leer('public/js/tablas-plan-calculo.js');
  ok((la.match(/data-pes=|\['modelos', '1 · Modelos'\]|1 · Modelos/g) || []).length >= 1 && ['1 · Modelos', '2 · Matriz', '3 · Estructura', '4 · Cronograma', '5 · Lookahead', '6 · Metrado', '7 · Sectores', '8 · Alertas', '9 · Seguimiento', '10 · Protocolos'].every(t => la.includes(t.split(' · ')[1])) && !/lookaheadVar|Lookahead 4D variable|variante=variable/.test(la + tp + html + mods + inu) && (html.match(/data-m="lookahead"/g) || []).length === 1,
     'hay UN modulo Lookahead 4D: lleva las diez pestañas del «variable» del CDE y no queda rastro de un segundo modulo');
  ok(/app\.post\('\/api\/proyectos\/:pid\/lookahead\/registro'/.test(ls) && /app\.post\('\/api\/proyectos\/:pid\/lookahead\/firma'/.test(ls) && /require\('\.\/public\/js\/protocolo-formatos\.js'\)/.test(ls) && fs.existsSync('public/js/protocolo-formatos.js') && /protocolo-formatos\.js\?v=545/.test(leer('public/conformidad.html')),
     'servidor: suma el registro de calidad y la firma por rol; los formatos de los protocolos son un solo archivo para el navegador y el servidor');
  ok(/css\/cde-modulos\.css\?v=545/.test(html) && /:is\(#tpVentana, ?\.tpFlota, ?\.selparam\)/.test(css) && html.indexOf('js/excel-anin.js') < html.indexOf('js/exporta-anin.js') && html.indexOf('js/exporta-anin.js') < html.indexOf('js/tablas-plan.js'),
     'los estilos de las dos pantallas van en su hoja (acotados a sus ventanas); exporta-anin.js se carga despues del Excel institucional y antes de los dos modulos');
  ok(/V\.laRefresca = async/.test(la) && /V\.laRefresca\(\)/.test(tp) && /addEventListener\('focus'/.test(tp), 'al volver a la ventana o reabrir el modulo se traen los protocolos como estan en el proyecto (registro, firmas y conformidad se llenan en otra pestaña)');
  ok(/id="tvHtml"/.test(tp) && /id="tvPdf"/.test(tp) && /id="tvDash"/.test(tp) && /id="laHtml"/.test(la) && /id="laPdf"/.test(la) && /id="laDash"/.test(la) && /window\.exportaAnin = \{ deDom, htmlDoc, pdfDoc, htmlTablero/.test(ex) && /cargaVendorApp\('vendor\/jspdf\.umd\.min\.js'/.test(ex) && !/https?:\/\/(?!www\.w3\.org)/.test(ex),
     'botones HTML, PDF y Dashboard en las dos pantallas; el PDF usa la libreria que el visor ya tenia; lo exportado no pide nada a internet');
  ok(/TP_MAX_PES = 8/.test(tc) && /cada === true/.test(tc) && /'longitud total de barra'/.test(tc), 'tablas: hasta 8 parametros de pestañas, parametros repetidos (cada valor) y «Longitud total de barra» como longitud');
}

console.log('--- 1. El servidor (con un almacen de prueba) ---');
{
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'v479s-')), R = {}, app = { post: (u, ...h) => { R['POST ' + u] = h; }, get: (u, ...h) => { R['GET ' + u] = h; } };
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
  rol = 'miembro';
  {
    const U = (ruta, body) => llama('POST /api/proyectos/:pid/lookahead/' + ruta, { params: P, body });
    const eq = llama('POST /api/proyectos/:pid/lookahead', { params: P, body: { config: { campos: c1.campos, equipos: [{ id: 'eq01', nombre: 'Nivel de prueba', serie: 'S1', cert: 'C-1', emision: '2025-01-01', vence: '2025-12-31' }, { id: 'eq02', nombre: 'Cinta de prueba', vence: '2030-01-01' }, { nombre: '' }], relacion: 'fecha', juegosManual: true } } }).cuerpo.config;
    ok(eq.equipos.length === 2 && eq.equipos[0].vence === '2025-12-31' && eq.relacion === 'fecha' && eq.protocolos[K].n === 'PL-001', 'la configuracion guarda los equipos con su certificado y la relacion de la matriz; los protocolos siguen ahi');
    const sinF = U('registro', { clave: K, reg: { fmt: 'no-existe', datos: {} } }), sinFecha = U('registro', { clave: K, reg: { fmt: 'insp-general', datos: {} } }), f0 = U('firma', { clave: K, rol: 'contratista', nombre: 'Carla Rojas' });
    const C5 = { check: { 0: ['C', 'C', 'C', 'C', 'C'] } };
    const venc = U('registro', { clave: K, reg: { fmt: 'insp-general', datos: C5, fecha: '2026-11-06', equipos: ['eq01', 'eq02', 'otro'] } });
    const parcial = U('registro', { clave: K, reg: { fmt: 'insp-general', datos: { check: { 0: ['C', 'C'] } }, fecha: '2026-11-06', equipos: ['eq02'] } }), f1 = U('firma', { clave: K, rol: 'contratista', nombre: 'Carla Rojas' });
    const bien2 = U('registro', { clave: K, reg: { fmt: 'insp-general', datos: C5, fecha: '2026-11-06', equipos: ['eq01', 'eq02', 'otro'], aceptaVencidos: true, res: 'NC', plano: 'PL-01' } });
    ok(sinF.st === 400 && /formato/.test(sinF.cuerpo.mensaje) && sinFecha.st === 400 && /fecha/.test(sinFecha.cuerpo.mensaje) && f0.st === 400 && /Primero guarda el registro/.test(f0.cuerpo.mensaje) && venc.st === 400 && /vencido/.test(venc.cuerpo.mensaje) && parcial.st === 200 && parcial.cuerpo.protocolo.reg.res === '' && f1.st === 400 && /en proceso/.test(f1.cuerpo.mensaje) &&
       bien2.st === 200 && bien2.cuerpo.protocolo.reg.res === 'C' && bien2.cuerpo.protocolo.reg.equipos.join() === 'eq01,eq02' && bien2.cuerpo.protocolo.reg.plano === 'PL-01',
       'registro de calidad: pide formato y fecha; el resultado (C / NC) lo calcula el servidor, no quien lo envia; un equipo con certificado vencido se rechaza salvo que se confirme; sin registro completo no se firma');
    const a1 = U('firma', { clave: K, rol: 'anin', nombre: 'Rosa Diaz' }), s1 = U('firma', { clave: K, rol: 'supervision', nombre: 'Luis Paredes' }), al = U('firma', { clave: K, rol: 'contratista', nombre: 'usuario.prueba' }), co = U('firma', { clave: K, rol: 'contratista', nombre: 'Carla Rojas' }), co2 = U('firma', { clave: K, rol: 'contratista', nombre: 'Otra Persona' });
    const sub = U('firma', { clave: K, rol: 'subcontratista', nombre: 'Juan Soto' }), su = U('firma', { clave: K, rol: 'supervision', nombre: 'Luis Paredes' }), an = U('firma', { clave: K, rol: 'anin', nombre: 'Rosa Diaz' }), rara = U('firma', { clave: K, rol: 'gerente', nombre: 'X Y' });
    ok(a1.st === 400 && /contratista/.test(a1.cuerpo.mensaje) && s1.st === 400 && al.st === 400 && /nombre y apellido/.test(al.cuerpo.mensaje) && co.st === 200 && co2.st === 400 && /ya firmó/.test(co2.cuerpo.mensaje) && sub.st === 400 && /posterior/.test(sub.cuerpo.mensaje) && su.st === 200 && an.st === 200 && rara.st === 400 &&
       an.cuerpo.protocolo.firmas.map(f => f.rol).join() === 'contratista,supervision,anin' && an.cuerpo.protocolo.firmas.every(f => /^\d{4}-\d\d-\d\dT/.test(f.cuando) && f.por === 'usuario.prueba@ejemplo.pe'),
       'firmas: en orden (contratista, supervision, ANIN; el subcontratista es opcional y no firma despues), una por rol, con nombre y apellido, y con la fecha, la hora y la cuenta que pone el servidor');
    const otra = U('registro', { clave: K, reg: { fmt: 'insp-general', datos: { check: { 0: ['NC', 'C', 'C', 'C', 'C'] } }, fecha: '2026-11-06', equipos: [] } }), viejo = llama('POST /api/proyectos/:pid/lookahead', { params: P, body: { config: { campos: c1.campos, protocolos: { [K]: { n: 'PL-001' } } } } });
    ok(otra.st === 200 && otra.cuerpo.protocolo.reg.res === 'NC' && !otra.cuerpo.protocolo.firmas && viejo.cuerpo.config.protocolos[K].reg && viejo.cuerpo.config.protocolos[K].reg.res === 'NC',
       'cambiar el registro borra las firmas (se firma lo registrado); guardar la configuracion desde una pantalla abierta hace rato no borra el registro');
    rol = 'lector'; const lr = U('registro', { clave: K, reg: { fmt: 'insp-general', datos: C5, fecha: '2026-11-06' } }), lf = U('firma', { clave: K, rol: 'contratista', nombre: 'Carla Rojas' });
    ok(lr.st === 403 && lf.st === 403, 'quien solo lee no registra ni firma');
  }
  try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {}
}


console.log('--- 2. Tablas: parametros repetidos y pestañas (calculo, con un indice de mentira) ---');
(async () => {
  const C = {}; vm.createContext(C); vm.runInContext(leer('public/js/tablas-plan-calculo.js') + '\nthis.F = { tpReceta, tpCampo, tpSesion, tpCalcula, TP_MAX_PES };', C); const T = C.F;
  const el = []; for (let i = 1; i <= 6; i++) el.push({ k: i, mod: 'A.nwc', cat: 'Muros', fam: 'Muro', tip: 'M', niv: 'N1', p1: i <= 3 ? '01.01' : '01.02', p2: i <= 2 ? '02.05' : (i === 3 ? '01.01' : null), f1: 'S1', f2: i <= 2 ? 'S3' : null, vol: i + ' m³', ltb: (i * 2) + ' m' });
  const mapa = (c) => { const m = new Map(); for (const e of el) if (e[c] != null) { if (!m.has(e[c])) m.set(e[c], []); m.get(e[c]).push(e.k); } return m; }, porK = (c) => new Map(el.filter(e => e[c] != null).map(e => [e.k, e[c]]));
  const PAR = new Map([['Tarea', mapa('p1')], ['Tarea 02', mapa('p2')], ['Semana', mapa('f1')], ['Semana 02', mapa('f2')], ['Cotas / Volumen', mapa('vol')], ['Longitud total de barra [Cotas]', mapa('ltb')]]);
  const F = { firma: 'f1', claves: el.map(e => e.k), dim: (d) => porK({ modelo: 'mod', cat: 'cat', fam: 'fam', tip: 'tip', niv: 'niv' }[d]), param: async (n) => PAR.get(n) || null, nombres: () => [...PAR.keys()], nombre: (k) => 'E' + k, id: (k) => String(k) };
  const S = T.tpSesion(F), c1 = T.tpCampo({ tipo: 'param', nombres: ['a', 'b', 'a', ' '], cada: true }), c2 = T.tpCampo({ tipo: 'param', nombre: 'x', nombres: ['x'], cada: true });
  ok(c1.nombres.join() === 'a,b' && c1.cada === true && c1.nombre === 'a' && !c2.nombres && !c2.cada && T.tpReceta({ pestanas: Array.from({ length: 10 }, (_, i) => ({ tipo: 'param', nombre: 'P' + i })), grupos: [{ tipo: 'dim', dim: 'cat' }] }).pestanas.length === 8,
     'un campo junta hasta 6 parametros sin repetir; con uno solo es un campo normal; una tabla admite hasta 8 parametros de pestañas');
  const R = await T.tpCalcula(S, { grupos: [{ tipo: 'param', nombre: 'Tarea', nombres: ['Tarea', 'Tarea 02'], cada: true }], cantidades: [{ campo: { tipo: 'param', nombre: 'Cotas / Volumen' }, etiqueta: 'Vol' }] }), H = (k) => R.hojas.find(h => h.k.join() === k) || {};
  ok(R.hojas.length === 3 && H('01.01').n === 3 && H('01.01').q[0] === 6 && H('02.05').n === 2 && H('02.05').q[0] === 3 && H('01.02').n === 3 && R.dup.e.join() === '1,2' && H('01.01').d.join() === '1,2' && !H('01.02').d && R.total === 6 && R.auto.cols[3] === 'Longitud' && H('01.02').a[3] === 30,
     'repetidos («Tarea», «Tarea 02») con «cada valor»: el elemento entra en la fila de cada una de sus partidas (la misma partida dos veces cuenta una); se anotan los que estan en mas de una fila para no sumarlos dos veces en el total; la «Longitud total de barra» se suma como longitud');
  const R2 = await T.tpCalcula(S, { grupos: [{ tipo: 'param', nombre: 'Tarea', nombres: ['Tarea', 'Tarea 02'], cada: true }, { tipo: 'param', nombre: 'Semana', nombres: ['Semana', 'Semana 02'], cada: true }], cantidades: [] });
  const R3 = await T.tpCalcula(S, { grupos: [{ tipo: 'param', nombre: 'Tarea 02', nombres: ['Tarea 02', 'Tarea'] }], cantidades: [] });
  ok(R2.hojas.map(h => h.k.join('/') + '=' + h.n).join() === '01.01/S1=3,02.05/S3=2,01.01/=1,01.02/S1=3' && R3.hojas.map(h => h.k[0] + '=' + h.n).join() === '02.05=2,01.01=1,01.02=3' && !R3.dup,
     'dos casillas con repetidos se emparejan por orden (la 1.ª partida con la 1.ª semana, la 2.ª con la 2.ª); sin «cada valor», por elemento vale el primer parametro que tenga valor');
})();
(async () => {
  console.log('--- 2. De punta a punta: el visor real ---');
  const tres = threeMin();
  const datos = fs.mkdtempSync(path.join(os.tmpdir(), 'v479-')), puerto = 47520 + Math.floor(Math.random() * 150);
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
    PRUEBA_SESION: '1', SESSION_SECRET: 'secreto-de-sesion-de-prueba-v479' });
  for (const k of ['GH_TOKEN', 'GH_REPO', 'VISOR_ACCESO', 'GROQ_API_KEY', 'ANTHROPIC_API_KEY', 'GEMINI_API_KEY', 'IA_PROVEEDOR', 'DATOS_CLAVE']) delete envBase[k];
  const envoltorio = path.join(process.cwd(), '_srv-prueba-v479.js');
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
import json,sys,time,atexit,os
C=json.load(open(sys.argv[1])); B=C["B"]; LIB=open(C["LIB"]).read(); CAP=C.get("CAP") or ""; DIR=C["DIR"]
R={"err":[]}
DIALOGOS=[]; RESP=[]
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
  ctx.add_init_script("window.__visorFalsoOpciones = { edificio: true, choques: true, especialidades: true, mallasCaja: true, codigos900: true, cronograma: true };")
  ctx.add_init_script("try { localStorage.setItem('visor-inmersivo-pregunta-planos', 'no'); if (!localStorage.getItem('visor.modulos.disponibles')) localStorage.setItem('visor.modulos.disponibles', JSON.stringify(['filtros','sectores','clash','planos','gis','cronograma','aconex','modelos','integral','tablas','lookahead'])); if (!localStorage.getItem('vbim.interfaz.componentes')) localStorage.setItem('vbim.interfaz.componentes', JSON.stringify(['filtros','integral','tablas','lookahead'])); } catch (e) {}")
  ctx.route("**/lmv/**", lambda rt: rt.fulfill(status=200, content_type=("text/css" if rt.request.url.endswith(".css") else "application/javascript"), body=("" if rt.request.url.endswith(".css") else LIB)))
  ctx.route("https://cdnjs.cloudflare.com/**", lambda rt: rt.fulfill(status=200, content_type="application/javascript", body="/* sin red */"))
  ctx.request.post(B+"/api/acceso/admin", data={"usuario":"admin","clave":"clave-de-prueba"})
  ctx.request.post(B+"/api/__prueba/sesion-autodesk", data={"token":"tk-erick","nombre":"Erick","portal":True})
  try:
    pg=ctx.new_page()
    pg.on("pageerror", lambda x: R["err"].append(str(x)[:300]))
    pg.on("dialog", lambda d: (DIALOGOS.append(d.type+": "+d.message[:200]), d.accept(RESP.pop(0)) if (d.type == "prompt" and RESP) else d.accept()))
    pg.goto(B+"/acceso"); pg.evaluate("s => localStorage.setItem('visor_session', s)", C["SES"])
    pg.goto(B+"/?entrar=1&interfaz=nueva")
    R["tIndice"]=espera(pg, LISTO, 90000)
    pg.wait_for_timeout(1500)
    pg.click('#modulos .mod[data-m="lookahead"]')
    espera(pg, "() => !document.getElementById('tpVentana').classList.contains('hidden') && !!document.querySelector('#tpVentana .lapes') && !!document.querySelector('#tpCuerpo tr[data-k], #tpCuerpo .laest')", 30000)
    pg.wait_for_timeout(800)
    VE = "(() => { const c = document.getElementById('tpCuerpo'); return { pes: [...document.querySelectorAll('#tpVentana .lapes button')].find(b => b.classList.contains('activa')).textContent, txt: c.innerText.replace(/\\s+/g, ' ').slice(0, 1900), filas: c.querySelectorAll('tr[data-k]').length, botones: [...c.querySelectorAll('button')].map(b => b.id || b.textContent.trim().slice(0, 24)).filter((x, i, a) => a.indexOf(x) === i).slice(0, 40) }; })()"
    R["p4"]=pg.evaluate("() => " + VE)
    R["est"]=pg.evaluate("() => [...document.querySelectorAll('#tpCuerpo .laest button')].map(b => b.textContent.trim())")
    # las diez pestanas
    for pes in ['modelos', 'matriz', 'estructura', 'cronograma', 'metrado', 'sectores', 'alertas', 'seguimiento', 'protocolos', 'lookahead']:
        pg.click('#tpVentana .lapes button[data-pes="%s"]' % pes)
        pg.wait_for_timeout(700)
        R["pes_" + pes]=pg.evaluate("() => " + VE)
        if pes in ('matriz', 'estructura', 'cronograma', 'seguimiento', 'alertas', 'protocolos'):
            foto(pg, "v1.479-" + pes + ".png", "#tpVentana")
    # clic en una actividad: aisla sus elementos
    R["clic"]=pg.evaluate("""async () => { const tr = [...document.querySelectorAll('#tpCuerpo tr.clic[data-k]')].find(t => !t.classList.contains('lasem') && !t.classList.contains('lasec')); const n = +tr.children[6].textContent.replace(/,/g, ''); const a0 = (window.__visorFalso.aislados || []).length; tr.click(); await new Promise(r => setTimeout(r, 300));
      return { n, ais: (window.__visorFalso.aislados || []).slice(a0).reduce((t, x) => t + x.length, 0), sel: !!document.querySelector('#tpCuerpo tr.sel') }; }""")
    # colorear por estado: pinta los elementos; ver todo el modelo lo despinta
    R["color"]=pg.evaluate("""async () => { const t0 = (window.__visorFalso.tema || []).length; document.getElementById('laColor').click(); await new Promise(r => setTimeout(r, 400)); const T = (window.__visorFalso.tema || []).slice(t0);
      const cols = new Set(T.map(x => x[1] && x[1].map(v => Math.round(v * 255)).join(','))); const activo = document.getElementById('laColor').classList.contains('activo'); document.getElementById('laTodo').click(); await new Promise(r => setTimeout(r, 300));
      return { pintados: T.length, colores: [...cols], activo, ley: (document.querySelector('#tpCuerpo .laley') || {}).textContent || '' }; }""")
    foto(pg, "v1.479-lookahead.png", "#tpVentana")
    # protocolo de una actividad
    R["protBtn"]=pg.evaluate("() => { const b = document.querySelector('#tpCuerpo [data-prot]'); return b ? b.outerHTML.slice(0, 300) : null; }")
    try:
        with ctx.expect_page(timeout=8000) as nueva:
            pg.click('#tpCuerpo [data-prot]')
        pp = nueva.value; pp.wait_for_load_state(); pg.wait_for_timeout(800)
        R["prot"] = { "titulo": pp.title(), "txt": pp.evaluate("() => document.body.innerText.replace(/\\s+/g, ' ').slice(0, 900)"), "campos": pp.evaluate("() => [...document.querySelectorAll('input, select, textarea, button')].map(x => (x.id || x.name || x.getAttribute('data-c') || x.tagName) + ':' + (x.type || '')).slice(0, 40)") }
        pp.screenshot(path=os.path.join(CAP or DIR, 'v1.479-protocolo.png'))
        # la conformidad, desde el protocolo: NOD, liberacion, resultado, modelo, observaciones, una foto y quien la elabora
        import base64
        png = os.path.join(DIR, 'foto-obra.png'); open(png, 'wb').write(base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='))
        pp.check('input[name=nod][value=si]'); pp.fill('[name=nodCod]', 'NOD-015'); pp.check('input[name=liberada][value=si]'); pp.fill('[name=liberadaPor]', 'Ana Quispe'); pp.select_option('[name=resultado]', 'correcto'); pp.check('input[name=enModelo][value=no]'); pp.fill('[name=obs]', 'Falta resanar una junta.'); pp.fill('[name=por]', 'Erick Prueba')
        pp.set_input_files('#cfArch', png); pp.wait_for_timeout(1500)
        pp.click('#cfGuarda')
        try:
            pp.wait_for_timeout(2500)
        except Exception as e:
            pass
        try:
            R["conf"] = pp.evaluate("() => document.body.innerText.replace(/\\s+/g, ' ').slice(-500)"); pp.close()
        except Exception as e:
            R["conf"] = "(la pestaña del protocolo se cerró sola al guardar)"
    except Exception as e:
        R["prot"] = { "error": str(e)[:300] }
    pg.wait_for_timeout(500)
    R["vfotos"]=pg.evaluate("() => { const v = document.querySelector('.tpFlota'); if (!v) return null; const cs = getComputedStyle(v); return { titulo: v.querySelector('.tpCab b').textContent, imgs: v.querySelectorAll('img').length, src: (v.querySelector('img') || {}).src || '', resize: cs.resize, pos: cs.position }; }")
    if R["vfotos"]:
        pg.wait_for_timeout(600); foto(pg, "v1.479-fotos-de-obra.png", ".tpFlota")
        R["vfMov0"]=caja(pg, '.tpFlota'); arrastra(pg, '.tpFlota .tpCab', -60, 30); R["vfMov1"]=caja(pg, '.tpFlota')
        pg.click('.tpFlota .tpX'); pg.wait_for_timeout(200)
    R["vfCerrada"]=pg.evaluate("() => !document.querySelector('.tpFlota')")
    R["trasProt"]=pg.evaluate("async () => { const d = await api('/api/proyectos/' + encodeURIComponent(tpProyecto()) + '/lookahead'); return { campos: d.config && d.config.campos, prot: d.config && d.config.protocolos, puede: d.puedeGuardar, quien: d.quien, chips: [...document.querySelectorAll('#tpCuerpo [data-prot]')].slice(0, 3).map(b => b.textContent) }; }")
    # la linea de tiempo y el video
    pg.click('#tpVentana .lapes button[data-pes="seguimiento"]')
    pg.wait_for_timeout(700)
    R["seg"]=pg.evaluate("() => ({ html: document.getElementById('tpCuerpo').innerHTML.replace(/<tr[\\s\\S]*?<\\/tr>/g, '').slice(0, 2500) })")
    # una fecha real puesta a mano manda sobre la del modelo y se guarda en el proyecto
    R["real"]=pg.evaluate("""async () => { const inp = [...document.querySelectorAll('#tpCuerpo input[data-rfin]')].find(i => !i.value); const k = inp.getAttribute('data-rfin'); const hoy = new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
      inp.value = hoy; inp.dispatchEvent(new Event('change', { bubbles: true })); await new Promise(r => setTimeout(r, 300)); const b = document.getElementById('laGuardaR'); b.click(); await new Promise(r => setTimeout(r, 1500));
      const d = await api('/api/proyectos/' + encodeURIComponent(tpProyecto()) + '/lookahead'); return { k, hoy, guardado: d.config.reales[k], msg: (document.getElementById('laMsgR') || {}).textContent, kpi: [...document.querySelectorAll('#tpCuerpo .lakpis b')].map(x => x.textContent) }; }""")
    # la linea de tiempo mueve el corte
    R["tiempo"]=pg.evaluate("""async () => { const t = document.querySelector('#tpCuerpo input.laT, #tpCuerpo input[type=range]'); const antes = document.getElementById('laCorte').value, txt0 = (document.getElementById('laTiempoTxt') || {}).textContent; t.value = 0; t.dispatchEvent(new Event('input', { bubbles: true })); await new Promise(r => setTimeout(r, 500));
      return { antes, despues: document.getElementById('laCorte').value, txt0, txt1: (document.getElementById('laTiempoTxt') || {}).textContent, kpi: [...document.querySelectorAll('#tpCuerpo .lakpis b')].map(x => x.textContent) }; }""")
    with pg.expect_download(timeout=60000) as dl:
        pg.click('#laXls')
    px = os.path.join(CAP or DIR, 'v479-lookahead.xlsx'); dl.value.save_as(px); R["xlsx"] = px; R["xlsxNombre"] = dl.value.suggested_filename
    # conformidades desde el celular: la pagina aparte, con el protocolo emitido y su conformidad
    pc = ctx.new_page(); pc.set_viewport_size({"width": 420, "height": 860}); pc.goto(pg.url.split('//')[0] + '//' + pg.url.split('//')[1].split('/')[0] + '/conformidad.html?pid=b.p1'); pc.wait_for_timeout(2500)
    R["movil"] = pc.evaluate("() => document.body.innerText.replace(/\\s+/g, ' ').slice(0, 600)")
    pc.screenshot(path=os.path.join(CAP or DIR, 'v1.479-conformidad-celular.png')); pc.close()
    R["cfg"]=pg.evaluate("async () => (await api('/api/proyectos/' + encodeURIComponent(tpProyecto()) + '/lookahead')).config")
    R["fotoSrv"]=pg.evaluate("async () => { const c = (await api('/api/proyectos/b.p1/lookahead')).config, p = Object.values(c.protocolos)[0], f = ((p.conf || {}).fotos || [])[0]; if (!f) return null; const r = await fetch('/api/proyectos/b.p1/lookahead/fotos/' + f.id); return { st: r.status, tipo: r.headers.get('content-type'), n: (await r.arrayBuffer()).byteLength, mal: (await fetch('/api/proyectos/b.p1/lookahead/fotos/fzzzzzzzzzz')).status, otro: (await fetch('/api/proyectos/b.p9/lookahead/fotos/' + f.id)).status }; }")
    # v1.479 · equipos de medicion con su certificado (uno vencido), en «10 · Protocolos»
    pg.click('#tpVentana .lapes button[data-pes="protocolos"]'); pg.wait_for_timeout(700)
    pg.fill('#eqN', 'Nivel óptico de prueba'); pg.fill('#eqS', 'S-001'); pg.fill('#eqC', 'CERT-009'); pg.fill('#eqE', '2025-01-01'); pg.fill('#eqV', '2025-12-31'); pg.click('#eqMas'); pg.wait_for_timeout(1500)
    R["equipos"]=pg.evaluate("async () => ({ cfg: (await api('/api/proyectos/b.p1/lookahead')).config.equipos, txt: document.getElementById('laCuerpo').innerText.replace(/\\s+/g, ' ').slice(-600) })")
    # v1.479 · la matriz: relacionar lo planificado con lo real
    pg.click('#tpVentana .lapes button[data-pes="matriz"]'); pg.wait_for_timeout(600)
    pg.click('#laCuerpo [data-rel="fecha"]'); pg.wait_for_timeout(4000)
    R["matriz"]=pg.evaluate("async () => ({ txt: document.getElementById('laCuerpo').innerText.replace(/\\s+/g, ' ').slice(0, 1800), activo: (document.querySelector('#laCuerpo [data-rel].activo') || {}).textContent, rel: (await api('/api/proyectos/b.p1/lookahead')).config.relacion })")
    foto(pg, "v1.479-matriz-encendida.png", "#tpVentana")
    pg.click('#laCuerpo [data-rel=""]'); pg.wait_for_timeout(3000)
    R["matrizOff"]=pg.evaluate("() => (document.querySelector('#laCuerpo [data-rel].activo') || {}).textContent")
    # v1.479 · el registro de calidad y las firmas por rol, en la pagina del protocolo
    pr = ctx.new_page(); PRD=[]; pr.on("dialog", lambda d: (PRD.append(d.message[:300]), d.accept())); pr.set_viewport_size({"width": 900, "height": 1100})
    pr.goto(pg.url.split('//')[0] + '//' + pg.url.split('//')[1].split('/')[0] + '/conformidad.html?pid=b.p1&p=PL-001'); pr.wait_for_timeout(2500)
    R["reg0"]=pr.evaluate("() => ({ fmt: document.getElementById('rFmt').value, n: document.querySelectorAll('#rFmt option').length, res: document.querySelector('#rCuerpo [data-res]').innerText, firmas: document.getElementById('rFirmas').innerText.replace(/\\s+/g, ' '), eq: document.getElementById('rEq').innerText.replace(/\\s+/g, ' ') })")
    pr.evaluate("() => { document.querySelectorAll('#rCuerpo input[type=radio][value=C]').forEach(i => { i.checked = true; i.dispatchEvent(new Event('change', { bubbles: true })); }); document.querySelector('#rEq [data-eq]').checked = true; document.getElementById('rPlano').value = 'PL-EST-01 rev. 2'; }")
    pr.click('#rGuarda'); pr.wait_for_timeout(2500)
    R["reg1"]=pr.evaluate("() => ({ msg: document.getElementById('rMsg').textContent, res: document.querySelector('#rCuerpo [data-res]').innerText, firmas: document.getElementById('rFirmas').innerText.replace(/\\s+/g, ' '), botones: [...document.querySelectorAll('#rFirmas [data-fr]')].map(b => b.dataset.fr) })"); R["regDialogos"]=list(PRD)
    pr.fill('#rFirmas [data-fn="contratista"]', 'Carla Rojas'); pr.click('#rFirmas [data-fr="contratista"]'); pr.wait_for_timeout(1500)
    pr.fill('#rFirmas [data-fn="supervision"]', 'Luis Paredes'); pr.click('#rFirmas [data-fr="supervision"]'); pr.wait_for_timeout(1500)
    R["reg2"]=pr.evaluate("async () => ({ firmas: document.getElementById('rFirmas').innerText.replace(/\\s+/g, ' '), botones: [...document.querySelectorAll('#rFirmas [data-fr]')].map(b => b.dataset.fr), srv: Object.values((await (await fetch('/api/proyectos/b.p1/lookahead')).json()).config.protocolos)[0] })")
    pr.screenshot(path=os.path.join(CAP or DIR, 'v1.479-registro-y-firmas.png'), full_page=True)
    # de vuelta en el visor: el log de protocolos y las alertas lo recogen
    pg.click('#modulos .mod[data-m="lookahead"]'); pg.wait_for_timeout(800); pg.click('#modulos .mod[data-m="lookahead"]'); pg.wait_for_timeout(4000)
    pg.click('#tpVentana .lapes button[data-pes="protocolos"]'); pg.wait_for_timeout(1500)
    R["log"]=pg.evaluate("() => document.getElementById('laCuerpo').innerText.replace(/\\s+/g, ' ').slice(0, 1500)")
    foto(pg, "v1.479-log-de-protocolos.png", "#tpVentana")
    pg.click('#tpVentana .lapes button[data-pes="alertas"]'); pg.wait_for_timeout(700)
    R["alertas2"]=pg.evaluate("() => document.getElementById('laCuerpo').innerText.replace(/\\s+/g, ' ')")
    # cambiar el registro borra las firmas: un item no conforme
    pr.evaluate("() => { const i = document.querySelector('#rCuerpo input[type=radio][value=NC]'); i.checked = true; i.dispatchEvent(new Event('change', { bubbles: true })); }")
    pr.click('#rGuarda'); pr.wait_for_timeout(2500)
    R["reg3"]=pr.evaluate("async () => ({ msg: document.getElementById('rMsg').textContent, srv: Object.values((await (await fetch('/api/proyectos/b.p1/lookahead')).json()).config.protocolos)[0] })"); R["regDialogos2"]=list(PRD)
    pr.close()
    pg.click('#tpVentana .lapes button[data-pes="seguimiento"]'); pg.wait_for_timeout(700)
    # el video 4D (lo que tarde el codificador del navegador)
    try:
        with pg.expect_download(timeout=240000) as dl:
            pg.click('#tpCuerpo [data-video]')
        pv = os.path.join(CAP or DIR, 'v479-avance.mp4'); dl.value.save_as(pv); R["video"] = { "nombre": dl.value.suggested_filename, "bytes": os.path.getsize(pv), "txt": pg.evaluate("() => (document.getElementById('laVidTxt') || {}).textContent || ''") }
    except Exception as e:
        R["video"] = { "error": str(e)[:200], "txt": pg.evaluate("() => ((document.getElementById('laVidTxt') || {}).textContent || '') + ' | ' + ((document.getElementById('laVidEst') || {}).textContent || '')") }
    # v1.479 · exportar la pestaña que se ve en HTML y PDF, y el tablero de partidas
    pg.click('#laBarra [data-hoy]'); pg.wait_for_timeout(700)
    R["exp"]={}
    for pes in ['cronograma','lookahead','metrado','sectores','seguimiento']:
        pg.click('#tpVentana .lapes button[data-pes="'+pes+'"]'); pg.wait_for_timeout(800)
        with pg.expect_download(timeout=60000) as dl:
            pg.click('#laHtml')
        fh = os.path.join(CAP or DIR, 'v479-la-'+pes+'.html'); dl.value.save_as(fh); nh = dl.value.suggested_filename
        with pg.expect_download(timeout=120000) as dl:
            pg.click('#laPdf')
        fp = os.path.join(CAP or DIR, 'v479-la-'+pes+'.pdf'); dl.value.save_as(fp)
        R["exp"][pes] = { "html": fh, "htmlN": nh, "pdf": fp, "pdfN": dl.value.suggested_filename, "pdfB": os.path.getsize(fp), "pant": pg.evaluate("() => ({ filas: document.querySelectorAll('#laCuerpo table.tptabla tr.clic').length, kpis: document.querySelectorAll('#laCuerpo .lakpis b').length })") }
    def abreArchivo(ruta, ancho=1500, alto=950):
        q = ctx.new_page(); q.set_viewport_size({"width": ancho, "height": alto}); q.on("pageerror", lambda e: R["err"].append("exportado: "+str(e))); q.goto('file://' + ruta); q.wait_for_timeout(700); return q
    VIS = "[...document.querySelectorAll('table.dato tbody tr')].filter(r => !r.hidden).length"
    q = abreArchivo(R["exp"]["lookahead"]["html"])
    R["hLook"]=q.evaluate("""async () => { const vis = () => """+VIS+""", espera = () => new Promise(r => setTimeout(r, 120)), o = { titulo: document.querySelector('.cab h1').textContent, ent: document.querySelector('.cab .ent').textContent, logo: (document.querySelector('.cab img') || {}).naturalWidth || 0, ctx: [...document.querySelectorAll('.ctx li')].map(x => x.textContent), tablas: document.querySelectorAll('table.dato').length, cab: [...document.querySelector('table.dato thead tr').cells].map(c => c.textContent), filas: document.querySelectorAll('table.dato tbody tr').length, vis0: vis(), g1: document.querySelectorAll('tr.g1').length, chips: document.querySelectorAll('.chip').length, externos: document.querySelectorAll('link[rel=stylesheet], script[src], img:not([src^="data:"])').length };
      const B = document.querySelector('.tabla'), q = B.querySelector('.q'); B.querySelector('.con').click(); await espera(); o.contraido = [...B.querySelectorAll('tbody tr')].filter(r => !r.hidden).length; o.g1Tabla = B.querySelectorAll('tr.g1').length; B.querySelector('.exp').click(); await espera(); o.expandido = [...B.querySelectorAll('tbody tr')].filter(r => !r.hidden).length; o.todasTabla = B.querySelectorAll('tbody tr').length;
      q.value = 'albañiler'; q.dispatchEvent(new Event('input')); await espera(); const v = [...B.querySelectorAll('tbody tr')].filter(r => !r.hidden); o.busca = { n: v.length, conTexto: v.filter(r => /alba.iler/i.test(r.textContent)).length, grupos: v.filter(r => r.classList.contains('g')).length, cta: B.querySelector('.cta').textContent }; q.value = ''; q.dispatchEvent(new Event('input'));
      const fi = B.querySelectorAll('tr.fil input')[1]; fi.value = 'tabiq'; fi.dispatchEvent(new Event('input')); await espera(); const v2 = [...B.querySelectorAll('tbody tr')].filter(r => !r.hidden && !r.classList.contains('g')); o.filtroCol = { n: v2.length, ok: v2.every(r => /tabiq/i.test(r.cells[1].textContent)) }; fi.value = ''; fi.dispatchEvent(new Event('input')); await espera();
      B.querySelector('.cols > button').click(); const cs = B.querySelectorAll('.cols input'); cs[cs.length - 1].click(); await espera(); const fila = [...B.querySelectorAll('tbody tr')].find(r => !r.classList.contains('g')); o.colOculta = getComputedStyle(fila.cells[fila.cells.length - 1]).display; cs[cs.length - 1].click();
      B.querySelector('.edi').click(); o.editable = B.querySelector('tbody').getAttribute('contenteditable'); B.querySelector('.edi').click(); return o; }""")
    with q.expect_download(timeout=20000) as dl:
        q.click('.tabla .csv')
    fc = os.path.join(CAP or DIR, 'v479-la-lookahead.csv'); dl.value.save_as(fc); R["hLook"]["csv"] = open(fc, encoding='utf-8-sig').read()[:600]
    q.screenshot(path=os.path.join(CAP or DIR, 'v1.479-html-lookahead.png')); q.close()
    q = abreArchivo(R["exp"]["sectores"]["html"])
    R["hSec"]=q.evaluate("""async () => { const T = document.querySelector('table.dato'), col = () => [...T.tBodies[0].rows].map(r => +r.cells[2].getAttribute('data-v')); const antes = col(); T.tHead.rows[0].cells[2].click(); const asc = col(); T.tHead.rows[0].cells[2].click(); const des = col(); return { antes, asc, des, barras: document.querySelectorAll('.barra i').length, cab: [...T.tHead.rows[0].cells].map(c => c.textContent), expOculto: document.querySelector('.exp').hidden }; }""")
    q.close()
    q = abreArchivo(R["exp"]["seguimiento"]["html"])
    R["hSeg"]=q.evaluate("() => ({ kpis: [...document.querySelectorAll('.kpi')].map(k => k.textContent), svg: document.querySelectorAll('.graf svg path').length, tablas: document.querySelectorAll('table.dato').length, fechas: [...document.querySelectorAll('table.dato tbody td')].filter(td => /^\\d\\d\\/\\d\\d\\/\\d{4}$/.test(td.textContent)).length, inputs: document.querySelectorAll('table.dato tbody input').length })")
    q.screenshot(path=os.path.join(CAP or DIR, 'v1.479-html-seguimiento.png')); q.close()
    q = abreArchivo(R["exp"]["cronograma"]["html"])
    R["hCro"]=q.evaluate("() => ({ barras: document.querySelectorAll('.barra i').length, cortes: document.querySelectorAll('.barra u').length, filas: document.querySelectorAll('table.dato tbody tr').length, h2: [...document.querySelectorAll('h2')].map(h => h.textContent) })")
    q.screenshot(path=os.path.join(CAP or DIR, 'v1.479-html-cronograma.png')); q.close()
    q = abreArchivo(R["exp"]["metrado"]["html"])
    R["hMet"]=q.evaluate("() => ({ cab: [...document.querySelector('table.dato thead tr').cells].map(c => c.textContent), filas: document.querySelectorAll('table.dato tbody tr').length, g1: document.querySelectorAll('tr.g1').length })"); q.close()
    # el tablero de partidas: en otra pestaña
    with ctx.expect_page(timeout=20000) as nueva:
        pg.click('#laDash')
    td = nueva.value; td.on("pageerror", lambda e: R["err"].append("tablero: "+str(e))); td.wait_for_load_state(); td.set_viewport_size({"width": 1500, "height": 1000}); td.wait_for_timeout(800)
    LEE = "() => ({ kpis: [...document.querySelectorAll('#kpis .kpi')].map(k => k.querySelector('span').textContent + '=' + k.querySelector('b').textContent), tarjetas: [...document.querySelectorAll('.tj h3 span')].map(x => x.textContent), barras: [...document.querySelectorAll('.tj')].map(t => t.querySelectorAll('.br').length), filtros: document.getElementById('filtros').textContent, filasT: document.querySelectorAll('#tabla tbody tr').length, total: document.querySelector('#tabla tfoot').textContent, curva: document.querySelectorAll('.cur svg path').length })"
    R["tab0"]=td.evaluate(LEE); R["tabUrl"]=td.url[:5]; R["tabTit"]=td.evaluate("() => ({ t: document.querySelector('.cab h1').textContent, logo: (document.querySelector('.cab img') || {}).naturalWidth || 0, estados: [...document.querySelectorAll('#g0 .br')].map(b => b.querySelector('.eti').textContent + '|' + b.querySelector('.pis i').style.background + '|' + b.querySelector('.val').textContent), externos: document.querySelectorAll('link[rel=stylesheet], script[src], img:not([src^=\"data:\"])').length })")
    td.screenshot(path=os.path.join(CAP or DIR, 'v1.479-tablero-partidas.png'), full_page=True)
    td.click('#g0 .br >> nth=0'); td.wait_for_timeout(300); R["tab1"]=td.evaluate(LEE); R["tab1sel"]=td.evaluate("() => ({ si: document.querySelectorAll('#g0 .br.si').length, no: document.querySelectorAll('#g0 .br.no').length })")
    td.click('#g2 .br >> nth=0'); td.wait_for_timeout(300); R["tab2"]=td.evaluate(LEE)
    td.screenshot(path=os.path.join(CAP or DIR, 'v1.479-tablero-partidas-filtrado.png'), full_page=True)
    td.click('#limpia'); td.wait_for_timeout(300); R["tab3"]=td.evaluate(LEE)
    td.select_option('#agr', 'sector'); td.wait_for_timeout(200); R["tabAgr"]=td.evaluate("() => ({ cab: [...document.querySelectorAll('#tabla th')].map(x => x.textContent), filas: [...document.querySelectorAll('#tabla tbody tr')].map(r => r.textContent) })")
    td.click('#tabla tbody tr >> nth=0'); td.wait_for_timeout(300); R["tabFila"]=td.evaluate("() => document.getElementById('filtros').textContent"); td.click('#limpia'); td.wait_for_timeout(200)
    td.click('#g1 .agr'); td.wait_for_timeout(300); R["tabGr"]=td.evaluate("() => { const t = document.getElementById('g1'), b = t.getBoundingClientRect(); return { gr: t.classList.contains('gr'), w: Math.round(b.width), vw: innerWidth, velo: !!document.querySelector('.velo') }; }")
    td.mouse.move(700, 450); td.wait_for_timeout(200); R["tabTip"]=td.evaluate("() => { const t = document.querySelector('#g1 .tip'); return t.hidden ? '' : t.textContent; }")
    td.screenshot(path=os.path.join(CAP or DIR, 'v1.479-tablero-curva-agrandada.png'))
    td.keyboard.press('Escape'); td.wait_for_timeout(200); R["tabGr2"]=td.evaluate("() => document.getElementById('g1').classList.contains('gr')")
    with td.expect_download(timeout=20000) as dl:
        td.click('#gua')
    ft = os.path.join(CAP or DIR, 'v479-tablero-partidas.html'); dl.value.save_as(ft); td.close()
    q = abreArchivo(ft); R["tabGuardado"]=q.evaluate(LEE); R["tabGuardadoB"]=os.path.getsize(ft); q.close()
    # las dos ventanas son una: encender Tablas la cambia; apagarla vuelve al Lookahead
    pg.click('#modulos .mod[data-m="tablas"]'); pg.wait_for_timeout(1500)
    R["dos1"]=pg.evaluate("() => ({ titulo: document.getElementById('tpTitulo').textContent, lista: !!document.getElementById('tpLista') })")
    # v1.479 · la tabla de planificacion en HTML, PDF y tablero
    pg.click('#tpAuto')
    espera(pg, "() => !!document.querySelector('#tvTabla tr[data-total]')", 30000)
    R["tvBot"]=pg.evaluate("() => ['tvCsv','tvXls','tvHtml','tvPdf','tvDash'].map(i => (document.getElementById(i) || {}).textContent || '')")
    R["tvPant"]=pg.evaluate("() => ({ total: [...document.querySelector('#tvTabla tr[data-total]').children].map(td => td.textContent.trim()), n0: document.querySelectorAll('#tvTabla tr.n0').length, cab: [...document.querySelectorAll('#tvTabla th')].map(x => x.textContent.trim()) })")
    with pg.expect_download(timeout=90000) as dl:
        pg.click('#tvHtml')
    fh = os.path.join(CAP or DIR, 'v479-tabla.html'); dl.value.save_as(fh); R["tvHtmlN"] = dl.value.suggested_filename
    with pg.expect_download(timeout=120000) as dl:
        pg.click('#tvPdf')
    fp = os.path.join(CAP or DIR, 'v479-tabla.pdf'); dl.value.save_as(fp); R["tvPdf"] = { "n": dl.value.suggested_filename, "b": os.path.getsize(fp), "ruta": fp }
    q = abreArchivo(fh)
    R["hTab"]=q.evaluate("""async () => { const B = document.querySelector('.tabla'), vis = () => [...B.querySelectorAll('tbody tr')].filter(r => !r.hidden && !r.classList.contains('tot')).length, espera = () => new Promise(r => setTimeout(r, 150)); const o = { titulo: document.querySelector('.cab h1').textContent, mod: document.querySelector('.cab .mod b').textContent, ctx: [...document.querySelectorAll('.ctx li')].map(x => x.textContent), cab: [...B.querySelector('thead tr').cells].map(c => c.textContent), filas: B.querySelectorAll('tbody tr').length, vis0: vis(), nv: [...new Set([...B.querySelectorAll('tbody tr')].map(r => r.getAttribute('data-nv')))], total: [...B.querySelector('tr.tot').cells].map(c => c.textContent), elementos: [...B.querySelectorAll('tbody tr')].filter(r => r.cells[0] && /Elemento/.test(r.cells[0].textContent)).length };
      B.querySelector('.exp').click(); await espera(); o.expandido = vis(); B.querySelector('.con').click(); await espera(); o.contraido = vis(); const g = [...B.querySelectorAll('tbody tr')].find(r => !r.hidden).querySelector('.tg'); g.click(); await espera(); o.unoAbierto = vis(); return o; }""")
    q.screenshot(path=os.path.join(CAP or DIR, 'v1.479-html-tabla.png')); q.close()
    with ctx.expect_page(timeout=20000) as nueva:
        pg.click('#tvDash')
    td = nueva.value; td.on("pageerror", lambda e: R["err"].append("tablero tabla: "+str(e))); td.wait_for_load_state(); td.set_viewport_size({"width": 1500, "height": 1000}); td.wait_for_timeout(800)
    R["tt0"]=td.evaluate(LEE); R["ttMed"]=td.evaluate("() => [...document.querySelectorAll('#med option')].map(o => o.textContent)"); R["ttAgr"]=td.evaluate("() => [...document.querySelectorAll('#agr option')].map(o => o.textContent)")
    td.screenshot(path=os.path.join(CAP or DIR, 'v1.479-tablero-tabla.png'), full_page=True)
    td.click('#g0 .br >> nth=0'); td.wait_for_timeout(300); R["tt1"]=td.evaluate(LEE)
    if len(R["ttMed"]) > 1:
        td.select_option('#med', index=1); td.wait_for_timeout(300); R["tt2"]=td.evaluate("() => ({ sub: document.querySelector('#g0 .sub').textContent, val: document.querySelector('#g0 .br .val').textContent })")
    td.close()
    pg.click('#modulos .mod[data-m="tablas"]'); pg.wait_for_timeout(1500)
    R["dos2"]=pg.evaluate("() => ({ titulo: document.getElementById('tpTitulo').textContent, la: !!document.querySelector('#tpVentana .lapes') })")
    pg.click('#tpCerrar'); pg.wait_for_timeout(300)
    R["cerrada"]=pg.evaluate("() => ({ oculta: document.getElementById('tpVentana').classList.contains('hidden'), on: document.querySelector('#modulos .mod[data-m=lookahead]').classList.contains('on') })")
    R["dialogos"]=DIALOGOS
  except Exception as x:
    import traceback; R["err"].append("py: "+traceback.format_exc()[-900:])
  b.close()
`);
  const corre = (args, ms) => new Promise((res) => { const h = cp.spawn('python3', args); let o = '', e2 = ''; h.stdout.on('data', t => { o += t; }); h.stderr.on('data', t => { e2 += t; }); const t = setTimeout(() => { h.kill(); }, ms); h.on('close', () => { clearTimeout(t); res({ o, e: e2 }); }); });
  const sal = await corre([path.join(datos, 'v.py'), path.join(datos, 'conf.json')], 900000);
  let R = null; try { R = JSON.parse(sal.o.trim().split('\n').pop()); } catch (e) { console.log(sal.o.slice(-1500) + sal.e.slice(-3000)); }
  if (!R) ok(false, 'el recorrido en el navegador corre');
  else {
    if (process.env.V479_DEPURA) fs.writeFileSync(process.env.V479_DEPURA, JSON.stringify(R, null, 1));
    const pes = (k) => R['pes_' + k] || {}, p4 = R.p4 || {}, tp = R.trasProt || {}, cfg = R.cfg || {}, vf = R.vfotos || {}, re = R.real || {}, ti = R.tiempo || {}, co = R.color || {}, vi = R.video || {}, K = Object.keys(tp.prot || {})[0] || '', cf = ((cfg.protocolos || {})[K] || {}).conf || {};
    const DIEZ = ['1 · Modelos', '2 · Matriz', '3 · Estructura', '4 · Cronograma', '5 · Lookahead', '6 · Metrado', '7 · Sectores', '8 · Alertas', '9 · Seguimiento', '10 · Protocolos'], est = R.est || [];
    console.log('--- B. Lookahead 4D en el navegador: las diez pestañas ---');
    ok(R.tIndice != null && /5 · Lookahead/.test(p4.pes || '') && DIEZ.every((t, i) => (p4.botones || [])[i] === t) && p4.filas > 50 && est.some(t => /^Proyectado · \d+/.test(t)) && est.some(t => /^Ejecutado · \d+/.test(t)) && est.some(t => /^Atrasado · \d+/.test(t)) && est.some(t => /Ruta crítica propuesta · \d+/.test(t)) && /Sólo planificado · \d+ actividad\(es\)/.test(p4.txt || '') && /Planificado con real · \d+ actividad\(es\)/.test(p4.txt),
       'B1. el módulo abre en «5 · Lookahead», con las diez pestañas; propone solo qué parámetro es cada cosa y separa lo «Sólo planificado» (Proyectado) de lo «Planificado con real» (' + est.slice(0, 7).join(', ') + ')');
    ok(/Entra Modelo Elementos Con fechas Sin fechas/.test(pes('modelos').txt || '') && /MD-ARQ-900010\.nwc \d+ \d+ \d+/.test(pes('modelos').txt) && /Partida o referencia \*/.test(pes('estructura').txt || '') && /Emparejar la partida con sus fechas: Automático, por el número final Manual, juego por juego/.test(pes('estructura').txt) && ['laCalc', 'laGuarda', 'laSug', 'Elegir', '＋ Otro'].every(b => pes('estructura').botones.includes(b)),
       'B2. «1 · Modelos» lista los modelos del federado con cuántos elementos traen fechas; «3 · Estructura» muestra el parámetro de cada campo (uno o varios, con «＋ Otro»), el emparejado automático o manual, y Volver a calcular, Guardar y Proponer');
    ok(pes('cronograma').filas > 100 && /\d+ actividades · del \d\d\/\d\d\/\d{4} al \d\d\/\d\d\/\d{4} \(\d+ días\)/.test(pes('cronograma').txt || '') && /Elementos prog\. Elementos ejec\. Diferencia/.test(pes('metrado').txt || '') && pes('metrado').filas > 50 && /SECTOR A \d+ \d+ \d+ \d+ \d+ %/.test(pes('sectores').txt || '') && pes('sectores').filas === 2,
       'B3. «4 · Cronograma» (barras con la línea de corte), «6 · Metrado» (programado, ejecutado y diferencia por semana y partida) y «7 · Sectores» (avance por sector)');
    ok(/Cuadre con los módulos/.test(pes('alertas').txt || '') && /Total del modelo/.test(pes('alertas').txt) && /avance programado al corte \d+ % avance real al corte \d+ \/ \d+ elementos ejecutados/.test(pes('seguimiento').txt || '') && pes('seguimiento').botones.includes('laGuardaR') && pes('seguimiento').botones.includes('laAgr') && /Relacionar lo planificado con lo real: Por coincidencia de fecha Por correlativo Sin matriz/.test(pes('matriz').txt || '') && /Log de protocolos de calidad/.test(pes('protocolos').txt || '') && /Equipos y certificados de calibración/.test(pes('protocolos').txt) && pes('protocolos').botones.includes('eqMas'),
       'B4. «8 · Alertas» (con el cuadre contra los módulos), «9 · Seguimiento» (avance programado y real, curva que se agranda, fechas reales), «2 · Matriz» y «10 · Protocolos» (log y equipos)');
    ok((R.clic || {}).n >= 1 && R.clic.ais === R.clic.n && R.clic.sel === true && co.pintados > 100 && co.colores.length >= 4 && co.colores.includes('63,163,77') && co.colores.includes('226,75,74') && co.colores.includes('142,107,209') && co.activo === true,
       'B5. clic en una actividad aísla sus elementos; «Colorear por estado» pinta el modelo (' + co.pintados + ' elementos en ' + (co.colores || []).length + ' colores: ejecutado verde, atrasado rojo, proyectado morado…)');
    ok(!(R.prot || {}).error && R.prot.titulo === 'Protocolo PL-001' && /Protocolo de verificación de actividad Autoridad Nacional de Infraestructura/.test(R.prot.txt) && /Proyecto 900417-CENTRO DE SALUD PRUEBA Archivo MD-FED-900010\.nwd/.test(R.prot.txt) && tp.puede === true && (tp.prot[K] || {}).n === 'PL-001' && /PL-001/.test((tp.chips || []).join(' ')) && Object.keys(tp.campos || {}).length === 7,
       'B6. el + de «Prot.» emite el protocolo PL-001 de la actividad en una pestaña (para imprimir o PDF) y queda en el proyecto');
    ok(cf.nod === 'si' && cf.nodCod === 'NOD-015' && cf.liberada === 'si' && cf.liberadaPor === 'Ana Quispe' && cf.resultado === 'correcto' && cf.enModelo === 'no' && cf.obs === 'Falta resanar una junta.' && cf.por === 'Erick Prueba' && (cf.fotos || []).length === 1 && /^f[a-z0-9]{8,40}$/.test(cf.fotos[0].id),
       'B7. la conformidad del protocolo se llena y se guarda: NOD con su código, liberación, resultado, modelo sin actualizar, observaciones, quién la elabora y una foto');
    const m0 = R.vfMov0 || [], m1 = R.vfMov1 || [], fs0 = R.fotoSrv || {};
    ok(/^Fotos de obra · PL-001/.test(vf.titulo || '') && vf.imgs >= 1 && /\/api\/proyectos\/b\.p1\/lookahead\/fotos\/f/.test(vf.src || '') && vf.resize === 'both' && vf.pos === 'fixed' && m1[0] === m0[0] - 60 && m1[1] === m0[1] + 30 && R.vfCerrada === true && fs0.st === 200 && fs0.tipo === 'image/png' && fs0.mal === 404 && fs0.otro === 404,
       'B8. al guardar la conformidad, las fotos de obra se abren junto al modelo en una ventana que se mueve y se agranda; el servidor las sirve solo a su proyecto');
    ok(re.msg === 'Guardado.' && re.guardado && re.guardado.fin === re.hoy && re.guardado.por === 'Erick' && (cfg.reales || {})[re.k] && ti.antes !== ti.despues && ti.txt0 !== ti.txt1 && /^S1 · /.test(ti.txt1 || '') && (ti.kpi || [])[0] !== (re.kpi || [])[0],
       'B9. una fecha real puesta a mano se guarda en el proyecto; la línea de tiempo mueve la fecha de corte y todo se recalcula (' + ti.txt0 + ' → ' + ti.txt1 + ')');
    let xl = {}; try { const X = require('./public/vendor/xlsx.full.min.js'), wb = X.read(fs.readFileSync(R.xlsx)), A = X.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '' }); xl = { hojas: wb.SheetNames, ent: A[0][1], filas: A.length }; } catch (e) { xl = { error: e.message }; }
    ok(!xl.error && xl.ent === 'AUTORIDAD NACIONAL DE INFRAESTRUCTURA' && xl.filas > 20 && /^Lookahead_\d{4}-\d{2}-\d{2}\.xlsx$/.test(R.xlsxNombre || ''), 'B10. «Excel» sigue exportando el lookahead en formato institucional (' + xl.filas + ' filas)' + (xl.error ? ' — ' + xl.error : ''));
    ok(/1 protocolo\(s\) emitidos en el Lookahead 4D/.test(R.movil || '') && /«5 · Lookahead»/.test(R.movil) && /PL-001/.test(R.movil) && /Sin registro/.test(R.movil) && /0 de 4 firmas/.test(R.movil) && /Con conformidad/.test(R.movil) && /NOD-015/.test(R.movil) && /1 foto\(s\)/.test(R.movil), 'B11. conformidad.html (celular o tableta) lista el protocolo con su registro, sus firmas, su conformidad, su NOD y sus fotos');
    ok(!vi.error && /\.mp4$/.test(vi.nombre || '') && vi.bytes > 100000 && /Video listo: .* · \d+ s · /.test(vi.txt || ''), 'B12. «Video MP4» graba el recorrido de la obra en el tiempo: ' + (vi.txt || vi.error || ''));
    ok((R.dos1 || {}).titulo === 'Tablas de planificación' && R.dos1.lista === true && (R.dos2 || {}).titulo === 'Lookahead 4D' && R.dos2.la === true && (R.cerrada || {}).oculta === true && R.cerrada.on === false,
       'B13. Lookahead y Tablas comparten la ventana: se ve el último que se encendió; el aspa la cierra y apaga el módulo');

    console.log('--- C. Lo nuevo del «variable»: equipos, matriz, registro de calidad y firmas ---');
    const eq = R.equipos || {}, mx = R.matriz || {}, r0 = R.reg0 || {}, r1 = R.reg1 || {}, r2 = R.reg2 || {}, r3 = R.reg3 || {}, sv = r2.srv || {};
    ok((eq.cfg || []).length === 1 && eq.cfg[0].nombre === 'Nivel óptico de prueba' && eq.cfg[0].vence === '2025-12-31' && /Nivel óptico de prueba S-001 CERT-009 01\/01\/2025 31\/12\/2025 Vencido/.test(eq.txt || ''), 'C1. «10 · Protocolos»: un equipo de medición se agrega con su certificado y queda en el proyecto; el vencido se marca');
    ok(mx.activo === 'Por coincidencia de fecha' && mx.rel === 'fecha' && /Resultado con cada relación/.test(mx.txt || '') && /Sólo planificado \d+ · \d+ elem\./.test(mx.txt) && /Patrones del modelo/.test(mx.txt) && R.matrizOff === 'Sin matriz',
       'C2. «2 · Matriz»: al elegir una relación entre lo planificado y lo real se recalcula, compara las dos relaciones y lista los patrones del modelo; queda guardada; «Sin matriz» la apaga');
    ok(r0.fmt === 'insp-general' && r0.n === 18 && /En proceso/.test(r0.res || '') && /primero se guarda el registro/.test(r0.firmas || '') && /VENCIDO a la fecha de la actividad/.test(r0.eq || '') && (R.regDialogos || []).length === 1 && /estaba vencido/.test(R.regDialogos[0]) && r1.msg === 'Registro guardado · CONFORME.' && r1.botones.join() === 'subcontratista,contratista',
       'C3. el registro de calidad se llena en la página del protocolo: propone el formato por la partida (18 formatos), calcula el resultado, avisa del certificado vencido y pide confirmar; al guardarlo se habilitan las firmas en su orden');
    ok(/Contratista \(calidad\) Carla Rojas/.test(r2.firmas || '') && /Supervisión Luis Paredes/.test(r2.firmas) && /No firmó \(ya firmó un rol posterior\)/.test(r2.firmas) && r2.botones.join() === 'anin' && (sv.reg || {}).res === 'C' && sv.reg.plano === 'PL-EST-01 rev. 2' && sv.reg.equipos.length === 1 && (sv.firmas || []).map(f => f.rol).join() === 'contratista,supervision' && sv.conf.nodCod === 'NOD-015',
       'C4. firman el contratista y la supervisión, cada uno con su nombre; queda por firmar ANIN; el registro y las firmas se guardan sin tocar la conformidad');
    ok(/Estado En firmas · 1 Resultado Conforme · 1/.test(R.log || '') && /PL-001 Inspección general de la partida/.test(R.log) && /Conforme 2 de 4 NOD-015 \(pendiente\) En firmas/.test(R.log) && /certificado|calibración/i.test(R.alertas2 || '') && /Partidas con NOD pendiente 1 actividad/.test(R.alertas2),
       'C5. de vuelta en el visor, al reabrir el módulo el log de protocolos ya trae el registro y las firmas hechos en la otra pestaña; las alertas recogen el equipo vencido y la NOD pendiente');
    ok(r3.msg === 'Registro guardado · NO CONFORME.' && r3.srv.reg.res === 'NC' && !r3.srv.firmas && (R.regDialogos2 || []).length === 2, 'C6. cambiar el registro (un ítem no conforme) lo deja NO CONFORME y borra las firmas: hay que volver a firmar');

    console.log('--- D. Exportar cada pestaña del Lookahead en HTML y PDF ---');
    const E = R.exp || {}, hL = R.hLook || {}, PEST = ['cronograma', 'lookahead', 'metrado', 'sectores', 'seguimiento'], pdfOk = (f) => { try { const b = fs.readFileSync(f); return b.slice(0, 5).toString() === '%PDF-' && b.length > 8000 && b.length < 1500000; } catch (e) { return false; } };
    const pag = (f) => { try { return (fs.readFileSync(f, 'latin1').match(/\/Type\s*\/Page[^s]/g) || []).length; } catch (e) { return 0; } };
    ok(PEST.every(p => E[p] && /^Lookahead_[A-Za-z]+_\d{4}-\d\d-\d\d\.html$/.test(E[p].htmlN) && /^Lookahead_[A-Za-z]+_\d{4}-\d\d-\d\d\.pdf$/.test(E[p].pdfN) && pdfOk(E[p].pdf) && pag(E[p].pdf) >= 1 && fs.statSync(E[p].html).size > 20000),
       'D1. Cronograma, Lookahead, Metrado, Sectores y Seguimiento salen cada uno en HTML y en PDF (' + PEST.map(p => p + ': ' + pag((E[p] || {}).pdf) + ' pág.').join(', ') + ')');
    ok(hL.titulo === 'Lookahead · corte ' + (re.hoy || '').split('-').reverse().join('/') && hL.ent === 'Autoridad Nacional de Infraestructura' && hL.logo > 100 && /^Proyecto: 900417-CENTRO DE SALUD PRUEBA · Modelo: MD-FED-900010\.nwd/.test((hL.ctx || [])[0]) && /Fecha de corte: .* semana \d+ de obra · ventana de \d+ semana/.test(hL.ctx[1]) && /Inicio \(línea base\) = Fecha Inicio Plan/.test(hL.ctx[2]) && hL.externos === 0,
       'D2. el HTML lleva la cabecera institucional (logotipo, entidad, título, proyecto, modelo, fecha de corte, parámetros de las fechas, filtros) y es un solo archivo: no pide nada a internet');
    ok(hL.cab.join('|') === 'Semana / descripción|Referencia|Inicio LB|Fin LB|Inicio real|Fin real|Elementos|Estado|NOD|Prot.' && hL.filas === (E.lookahead.pant.filas + hL.g1 + (hL.filas - E.lookahead.pant.filas - hL.g1)) && hL.g1 >= 10 && hL.chips > 50 && hL.vis0 === hL.filas,
       'D3. trae lo que se ve en la pestaña: las mismas columnas, las semanas, los sectores y las actividades con su estado en color (' + hL.filas + ' filas, ' + hL.chips + ' estados)');
    ok(hL.contraido === hL.g1Tabla && hL.expandido === hL.todasTabla && hL.busca.n < hL.todasTabla && hL.busca.conTexto >= 1 && hL.busca.grupos >= 1 && /^\d+ de \d+ fila/.test(hL.busca.cta) && hL.filtroCol.n >= 1 && hL.filtroCol.ok === true && hL.colOculta === 'none' && hL.editable === 'true' && /^Semana \/ descripción,Referencia,Inicio LB/.test(hL.csv || '') && /Semana 1 · del /.test(hL.csv),
       'D4. el HTML se manipula: contraer deja solo las semanas y expandir las abre, el buscador y el filtro de cada columna dejan las filas que coinciden con su semana, se ocultan columnas, se editan celdas y se baja a CSV');
    const hS = R.hSec || {}, hG = R.hSeg || {}, hC = R.hCro || {}, hM = R.hMet || {};
    ok((hS.asc || []).join() === [...hS.antes].sort((a, b) => a - b).join() && hS.des.join() === [...hS.antes].sort((a, b) => b - a).join() && hS.barras === 2 && hS.expOculto === true && hG.kpis.length >= 3 && /avance real al corte/.test(hG.kpis.join(' ')) && hG.svg >= 1 && hG.fechas > 20 && hG.inputs === 0 && hC.barras === hC.filas && hC.cortes === hC.filas && hC.filas === E.cronograma.pant.filas && /Elementos prog\./.test(hM.cab.join(' ')) && hM.g1 >= 10,
       'D5. Sectores se ordena pulsando el encabezado y trae su barra de avance; Seguimiento, sus cifras, su curva y las fechas reales como texto; Cronograma, la barra de cada actividad con la línea de corte; Metrado, sus semanas y partidas');

    console.log('--- E. Tablero de partidas (Lookahead) ---');
    const t0 = R.tab0 || {}, t1 = R.tab1 || {}, t2 = R.tab2 || {}, t3 = R.tab3 || {}, tt = R.tabTit || {}, kp = (t, n) => { const x = (t.kpis || []).find(k => k.indexOf(n + '=') === 0); return x ? x.split('=')[1] : null; }, nk = (t, n) => Number(String(kp(t, n)).replace(/[^\d.-]/g, ''));
    ok(R.tabUrl === 'blob:' && /^Tablero de partidas · corte /.test(tt.t || '') && tt.logo > 100 && tt.externos === 0 && t0.tarjetas.join('|') === 'Elementos por estado|Avance acumulado: programado y real|Avance por sector|Elementos programados por semana|Partidas: elementos y avance|Según sus fechas|Actividades en la ruta crítica propuesta|Tabla' && t0.curva === 2,
       'E1. «Dashboard» abre el tablero en otra pestaña, con la cabecera institucional: siete gráficos y una tabla, en un solo archivo');
    ok(nk(t0, 'Actividades') === E.cronograma.pant.filas && nk(t0, 'Elementos') === 313 && kp(t0, 'Avance real al corte') === Math.round(122 / 313 * 100) + ' %' && nk(t0, 'Partidas') === t0.filasT && tt.estados.length >= 3 && tt.estados.some(e => /^Ejecutado\|rgb\(63, 163, 77\)\|122$/.test(e)) && tt.estados.some(e => /^Atrasado\|rgb\(226, 75, 74\)/.test(e)) && tt.estados.reduce((s, e) => s + Number(e.split('|')[2].replace(/,/g, '')), 0) === 313,
       'E2. las cifras cuadran con el módulo: ' + kp(t0, 'Actividades') + ' actividades (las del Cronograma), ' + kp(t0, 'Elementos') + ' elementos, avance real ' + kp(t0, 'Avance real al corte') + '; los estados llevan los colores del visor y suman el total');
    ok(/Estado: Proyectado/.test(t1.filtros || '') && nk(t1, 'Elementos') === 156 && nk(t1, 'Actividades') < nk(t0, 'Actividades') && R.tab1sel.si === 1 && R.tab1sel.no === 2 && /Sector: /.test(t2.filtros) && nk(t2, 'Elementos') < nk(t1, 'Elementos') && t3.kpis.join() === t0.kpis.join() && /^Sin filtros/.test(t3.filtros),
       'E3. pulsar una barra filtra todo el tablero (cifras, gráficos y tabla); se suman filtros de varios gráficos y «Quitar filtros» lo devuelve');
    ok((R.tabAgr.cab || [])[0] === 'Sector' && R.tabAgr.cab.filter(c => /^Actividades( [▲▼])?$/.test(c)).length === 1 && R.tabAgr.filas.length === 2 && /Sector: /.test(R.tabFila || '') && R.tabGr.gr === true && R.tabGr.w > R.tabGr.vw * 0.85 && R.tabGr.velo === true && /^S\d+ · \d\d\/\d\d\/\d{4} al .*Programado: \d+ \(\d+ %\)/.test(R.tabTip || '') && R.tabGr2 === false,
       'E4. la tabla se reagrupa (por partida, sector, semana, estado…), una fila también filtra; cada gráfico se agranda y se reduce (Esc); la curva dice el avance de cada semana al pasar el cursor');
    ok((R.tabGuardado || {}).kpis.join() === t0.kpis.join() && R.tabGuardado.barras.join() === t0.barras.join() && R.tabGuardadoB > 30000, 'E5. «Guardar HTML» baja el tablero como archivo; abierto desde el disco funciona igual');

    console.log('--- F. Tablas de planificación: HTML, PDF y tablero ---');
    const hT = R.hTab || {}, q0 = R.tt0 || {}, q1 = R.tt1 || {}, tvp = R.tvPant || {};
    ok((R.tvBot || []).join() === 'CSV,Excel,HTML,PDF,Dashboard' && /\.html$/.test(R.tvHtmlN || '') && /\.pdf$/.test((R.tvPdf || {}).n || '') && pdfOk(R.tvPdf.ruta) && pag(R.tvPdf.ruta) >= 1, 'F1. la tabla tiene, junto a CSV y Excel, los botones HTML, PDF y Dashboard; el PDF sale (' + pag((R.tvPdf || {}).ruta) + ' pág., ' + Math.round(((R.tvPdf || {}).b || 0) / 1024) + ' KB)');
    ok(hT.titulo === 'Tabla automática' && hT.mod === 'Tablas de planificación' && /^Proyecto: 900417/.test(hT.ctx[0]) && /^Filtros: ninguno/.test(hT.ctx[1]) && hT.cab.join('|') === tvp.cab.join('|') && hT.total[6] === tvp.total[6] && hT.vis0 === tvp.n0 && hT.elementos === Number(tvp.total[6].replace(/,/g, '')) && hT.nv.includes('3'),
       'F2. el HTML de la tabla trae las columnas y el total de la pantalla, con todos los niveles hasta el elemento (' + hT.elementos + ' elementos), y abre como se ve: ' + hT.vis0 + ' filas a la vista');
    ok(hT.expandido === hT.filas - 1 && hT.contraido === tvp.n0 && hT.unoAbierto > hT.contraido, 'F3. sus niveles se abren y se cierran uno por uno o todos a la vez, igual que los + y − del Excel');
    ok(q0.tarjetas.join('|') === 'Por Categoría|Por Familia|Por Tipo|Por Modelo|Tabla' && nk(q0, 'Elementos') === Number(tvp.total[6].replace(/,/g, '')) && q0.barras[0] === tvp.n0 && (R.ttMed || []).length >= 2 && R.ttMed[0] === 'Elementos' && R.ttAgr.join() === 'Categoría,Familia,Tipo,Modelo' && /^Filtros:Categoría: /.test(q1.filtros) && nk(q1, 'Elementos') < nk(q0, 'Elementos') && q1.barras[1] < q0.barras[1] && /^Área \(m²\) por categoría/.test((R.tt2 || {}).sub || ''),
       'F4. el tablero de la tabla: un gráfico por cada nivel (y por modelo), las cifras cuadran con el total de la tabla, una barra filtra lo demás y «Medir por» cambia de elementos a área, volumen o longitud');
    ok(!(R.err || []).length, 'sin errores de JavaScript, tampoco en los archivos exportados' + ((R.err || []).length ? ': ' + R.err.join(' | ').slice(0, 600) : ''));
  }
  cierra();
  fin();
})();
