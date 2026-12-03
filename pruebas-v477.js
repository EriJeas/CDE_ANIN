/*
 * BATERIA v1.477 — TABLAS DE PLANIFICACION: el modulo del CDE, en el visor.
 *
 * Pedido del 30/11/2026: traer al visor, con todas sus funciones, el modulo «Tablas de planificación» del CDE. Alla el calculo lo hace el
 * servidor sobre el indice SQLite; aqui, el navegador sobre el indice del visor (tablas-plan-calculo.js). La pantalla (tablas-plan.js) es
 * la del CDE; las recetas se guardan por proyecto en el servidor del visor (/api/tablas-plan).
 */
'use strict';
const fs = require('fs'), cp = require('child_process'), os = require('os'), path = require('path'), http = require('http'), vm = require('vm');
const { VISOR_FALSO, threeMin, b64 } = require('./pruebas-datos/autodesk-de-mentira');
let fallos = 0;
const ok = (c, m) => { if (c) console.log('  OK  ' + m); else { console.log('FALLO ' + m); fallos++; } };
const leer = (f) => fs.readFileSync(f, 'utf8');
const SALIDA = process.env.V477_CAPTURAS || '';
const fin = () => { console.log(fallos ? '\n' + fallos + ' FALLO(S)' : '\nTODO OK'); process.exit(fallos ? 1 : 0); };

console.log('--- 0. El codigo ---');
const calc = leer('public/js/tablas-plan-calculo.js'), ui = leer('public/js/tablas-plan.js'), xls = leer('public/js/excel-anin.js'), srv = leer('server.js'), html = leer('public/index.html'), mods = leer('public/js/modulos.js'), inu = leer('public/js/interfaz-nueva.js');
ok(/data-m="tablas"/.test(html) && /js\/excel-anin\.js\?v=547/.test(html) && /js\/tablas-plan-calculo\.js\?v=547/.test(html) && /js\/tablas-plan\.js\?v=547/.test(html) &&
   html.indexOf('js/analisis-interferencias.js') < html.indexOf('js/tablas-plan-calculo.js') && html.indexOf('js/tablas-plan-calculo.js') < html.indexOf('js/tablas-plan.js'),
   'el modulo esta en la barra (data-m="tablas") y sus tres archivos se cargan despues del analisis de interferencias; token 547');
ok(/tablas:\s+\{ grupo: 'libre', tablas: true \}/.test(mods) && /tpAlternar\(tiene\('tablas'\)\)/.test(mods) && /'integral', 'tablas', 'lookahead', 'clash'/.test(mods) && /'Tablas de planificacion', 'tablas', 'izq'/.test(inu) && !/PERMITIDOS_VISITANTE = \[[^\]]*tablas/.test(inu),
   'modulos.js lo enciende y lo apaga; no esta en el modo documentacion; esta en «Componentes a usar» de la interfaz nueva, y no entre los de visitantes');
ok(/app\.get\('\/api\/tablas-plan', requireAuth/.test(srv) && /app\.post\('\/api\/tablas-plan', requireAuth/.test(srv) && /if \(!puedeEscribir\(req\)\) return res\.status\(403\)\.json\(\{ error: 'solo-miembros' \}\);\n  const b = req\.body \|\| \{\}, p = String\(b\.proyecto/.test(srv) &&
   /visitante\) return res\.json\(\{ tablas: \[\], puedeGuardar: false \}\)/.test(srv) && /guardaYRespalda\(TPL_RUTA\(p\)/.test(srv),
   'servidor: las recetas se guardan por proyecto y van al respaldo; solo guarda quien puede escribir; un visitante no recibe las guardadas');
ok(/typeof axIndice === 'function'/.test(ui) && /cargaParamBajoDemanda\(nombre\)/.test(ui) && /axArrastre\(w, cab\)/.test(ui) && /resize:both/.test(ui) && !/import\(|export /.test(ui + calc + xls) && /window\.libroAnin = libroAnin/.test(xls),
   'reutiliza lo del visor: los elementos y campos normalizados del analisis de interferencias, la lectura bajo demanda del indice liviano y el arrastre de ventanas; la ventana se agranda');

console.log('--- 1. El calculo (con un indice de mentira) ---');
const C = {}; vm.createContext(C);
vm.runInContext(calc + '\nthis.F = { tpReceta, tpNumero, tpCortoDe, tpSesion, tpCalcula, tpElementos, tpSectores, TP_VARIOS };', C);
const T = C.F;
(async () => {
  {
    const n = T.tpNumero;
    ok(n('12,50 m²').n === 12.5 && n('12,50 m²').u === 'm²' && n('1,234.5 m3').n === 1234.5 && n('1,234').n === 1234 && n('1.234,5').n === 1234.5 && n('3').n === 3 && n('1.25e-05').n === 1.25e-5 && n('-2.5 m').n === -2.5 && n('abc') === null && n('') === null,
       'numeros: «12,50 m²», «1,234.5 m3», «1,234» (mil doscientos treinta y cuatro), «1.25e-05»; un texto no es numero');
    ok(T.tpCortoDe('Cotas / Área') === 'area' && T.tpCortoDe('Área [Cotas]') === 'area' && T.tpCortoDe('VOLUMEN') === 'volumen' && T.tpCortoDe('Dimensions / Length') === 'length',
       'el nombre corto de un parametro: «Cotas / Área» y «Área [Cotas]» son «area»');
    const r = T.tpReceta({ pestanas: { tipo: 'dim', dim: 'niv' }, grupos: [{ tipo: 'dim', dim: 'cat' }, { tipo: 'dim', dim: 'nada' }, { tipo: 'param', nombre: ' WBS ' }, null], cantidades: [{ campo: { tipo: 'dim', dim: 'cat' } }, { campo: { tipo: 'param', nombre: 'Volumen' }, etiqueta: ' Vol ' }], excluye: [{ ks: ['a', null] }, { cat: 'Eje' }, { fam: 'F' }, { e: 7 }, { e: 0 }, 5] });
    ok(r.pestanas.length === 1 && r.grupos.length === 2 && r.grupos[1].nombre === 'WBS' && r.cantidades.length === 1 && r.cantidades[0].etiqueta === 'Vol' && r.excluye.length === 4 && r.excluye[0].ks[1] === '',
       'la receta se limpia: una pestaña suelta vale como lista, fuera los campos que no existen, las columnas solo son parametros, lo excluido por fila, categoria, familia o elemento');
  }
  /* 12 elementos en dos modelos. Muros (6): WBS 01.01 y 01.02, con volumen y area; Tuberias (4): con longitud y diametro; 2 sin categoria ni WBS */
  const el = [];
  for (let i = 1; i <= 6; i++) el.push({ k: i, mod: 'A.nwc', cat: 'Muros', fam: i <= 4 ? 'Muro básico' : 'Muro cortina', tip: i <= 2 ? 'M-15' : 'M-25', niv: i % 2 ? 'N1' : 'N2', wbs: i <= 3 ? '01.01' : '01.02', vol: (i * 1.5).toFixed(2) + ' m³', area: i + ',50 m²', marca: 'MK-' + (i <= 3 ? 1 : i) });
  for (let i = 7; i <= 10; i++) el.push({ k: 10000000 + i, mod: 'B.nwc', cat: 'Tuberías', fam: 'Tubería PVC', tip: 'PVC 4"', niv: 'N1', wbs: '02.01', lon: (i - 6) * 2 + ' m', dia: i <= 8 ? '100 mm' : (i === 9 ? '100 mm' : '150 mm'), sector: i <= 8 ? 'SECTOR A' : 'SECTOR B' });
  el.push({ k: 10000011, mod: 'B.nwc', sector: 'SECTOR B' }, { k: 10000012, mod: 'B.nwc', wbs: '02.01', sector: 'SECTOR B' });
  const mapa = (campo) => { const m = new Map(); for (const e of el) if (e[campo] != null) { if (!m.has(e[campo])) m.set(e[campo], []); m.get(e[campo]).push(e.k); } return m; };
  const porK = (campo) => new Map(el.filter(e => e[campo] != null).map(e => [e.k, e[campo]]));
  const PAR = new Map([['WBS [Datos]', mapa('wbs')], ['Cotas / Volumen', mapa('vol')], ['Área [Cotas]', mapa('area')], ['Longitud [Cotas]', mapa('lon')], ['Diámetro [Mecánica]', mapa('dia')], ['Marca [Datos de identidad]', mapa('marca')], ['Frente de obra [Datos]', mapa('sector')]]);
  let pedidos = [];
  const F = { firma: 'f1', claves: el.map(e => e.k), dim: (d) => porK({ modelo: 'mod', cat: 'cat', fam: 'fam', tip: 'tip', niv: 'niv' }[d]), param: async (n) => { pedidos.push(n); return PAR.get(n) || null; }, nombres: () => [...PAR.keys()], nombre: (k) => 'Elemento [' + (900000 + k % 100) + ']', id: (k) => String(900000 + k % 100) };
  const S = T.tpSesion(F), fases = [];
  const R1 = await T.tpCalcula(S, { grupos: [{ tipo: 'dim', dim: 'cat' }, { tipo: 'param', nombre: 'WBS [Datos]' }], cantidades: [{ campo: { tipo: 'param', nombre: 'Cotas / Volumen' }, etiqueta: 'Vol' }, { campo: { tipo: 'param', nombre: 'Marca [Datos de identidad]' }, etiqueta: 'Marca' }, { campo: { tipo: 'param', nombre: 'No existe' }, etiqueta: 'X' }] }, async (t) => { fases.push(t); });
  const hoja = (c, w, f) => R1.hojas.find(h => h.k[0] === c && h.k[1] === w && (f == null || h.f === f));
  const h1 = hoja('Muros', '01.01'), h2 = hoja('Muros', '01.02', 'Muro básico'), h3 = hoja('Muros', '01.02', 'Muro cortina'), ht = hoja('Tuberías', '02.01');
  ok(R1.total === 12 && R1.sinValor === 2 && R1.niveles === 2 && R1.nPestanas === 0 && R1.faltan.length === 1 && R1.faltan[0] === 'No existe' && R1.hojas.length === 6 && R1.hojas.reduce((t, h) => t + h.n, 0) === 12,
     'la tabla: 12 elementos en hojas de un solo modelo, categoria y familia; 2 sin valor en algun nivel; el parametro que el modelo no tiene se avisa');
  ok(h1 && h1.n === 3 && Math.abs(h1.q[0] - 9) < 1e-9 && h1.m === 'A.nwc' && h1.c === 'Muros' && h1.f === 'Muro básico' && h1.tp === T.TP_VARIOS && h1.es.join() === '1,2,3' && h2.n === 1 && h3.n === 2 && Math.abs(h3.q[0] - 16.5) < 1e-9 && h3.tp === 'M-25',
     'cada hoja suma su cantidad (volumen 1.5 + 3 + 4.5 = 9), guarda sus elementos y dice «varios» cuando no comparten el tipo');
  ok(R1.qTexto.join() === 'false,true,false' && h1.qv[1] === 'MK-1' && h3.qv[1] === T.TP_VARIOS && R1.unidades[0][0] === 'm³' && h1.sinQ[2] === 3,
     'una columna de texto (la marca) no se suma: muestra el valor que comparten o «varios»; la unidad sale de los valores');
  ok(R1.auto.cols.join() === 'Área,Perímetro,Volumen,Longitud,Diámetro' && R1.auto.hay.join() === 'true,false,true,true,true' && Math.abs(h1.a[0] - 7.5) < 1e-9 && h1.an[0] === 3 && Math.abs(h1.a[2] - 9) < 1e-9 && Math.abs(ht.a[3] - 20) < 1e-9 && ht.an[4] === -1 && R1.auto.unidades[0][0] === 'm²',
     'las medidas de siempre se encuentran con cualquier forma de nombre («Área [Cotas]», «Cotas / Volumen»): area, volumen y longitud se suman; el diametro solo vale si es el mismo (aqui, varios)');
  ok(fases.length >= 6 && /Leyendo los elementos/.test(fases[0]) && fases.some(t => /Leyendo «WBS \[Datos\]» \(1 de /.test(t)) && /Agrupando 12 elementos/.test(fases[fases.length - 1]), 'el calculo cuenta en que fase va');
  const antes = pedidos.length, R2 = await T.tpCalcula(S, { pestanas: [{ tipo: 'dim', dim: 'modelo' }, { tipo: 'dim', dim: 'niv' }], grupos: [{ tipo: 'param', nombre: 'WBS [Datos]' }], cantidades: [] });
  ok(pedidos.length === antes && R2.nPestanas === 2 && R2.conPestanas && R2.hojas.every(h => h.k.length === 3) && R2.hojas.filter(h => h.k[0] === 'A.nwc' && h.k[1] === 'N1').reduce((t, h) => t + h.n, 0) === 3,
     'con pestañas (hasta 3), los valores de las pestañas van delante de los niveles; lo ya leido del indice no se vuelve a pedir');
  let mal = ''; try { await T.tpCalcula(S, { grupos: [] }); } catch (e) { mal = e.message; }
  ok(/al menos un nivel/.test(mal), 'una tabla sin niveles no se calcula');
  const E = await T.tpElementos(S, [1, 10000009, 999, 1], { cantidades: [{ campo: { tipo: 'param', nombre: 'Cotas / Volumen' } }, { campo: { tipo: 'param', nombre: 'Marca [Datos de identidad]' } }] });
  ok(E.filas.length === 2 && E.filas[0].e === 1 && E.filas[0].id === '900001' && E.filas[0].nombre === 'Elemento [900001]' && E.filas[0].m === 'A.nwc' && E.filas[0].cat === 'Muros' && E.filas[0].f === 'Muro básico' && E.filas[0].tp === 'M-15' && E.filas[0].a[0] === 1.5 && E.filas[0].a[2] === 1.5 && E.filas[0].q[0] === 1.5 && E.filas[0].qs[1] === 'MK-1' && E.filas[0].q[1] === null &&
     E.filas[1].a[3] === 6 && E.filas[1].a[4] === 100 && E.filas[1].a[0] === null,
     'los elementos de una fila, uno por uno: nombre, identificador, modelo, familia, tipo, sus cinco medidas y las columnas de la tabla');
  const Sx = T.tpSectores(new Map([...PAR, ['● Sector', mapa('sector')], ['Comentarios', new Map([['revisar zona', [1]], ['ok', [2, 3, 4, 5, 6]]])], ['Zona de trabajo', mapa('niv')]]), ['Bloque constructivo', 'Otro pendiente']).parametros;
  ok(Sx.length === 3 && Sx[0].nombre === 'Zona de trabajo' && Sx[0].por === 'nombre' && Sx[0].palabra === 'zona' && Sx[0].valores === 2 && Sx[0].elementos === 10 && Sx.some(x => x.nombre === 'Bloque constructivo' && x.pendiente) &&
     Sx.some(x => x.nombre === 'Frente de obra [Datos]' && x.por === 'valor' && x.ejemplos.join() === 'SECTOR A,SECTOR B') && !Sx.some(x => /Comentarios|●/.test(x.nombre)),
     'sector / zona / bloque / ambiente: se reconocen por el nombre del parametro (tambien uno aun no leido) y por sus valores («SECTOR A»); un comentario suelto no cuenta');
  const lib = {}; vm.createContext(lib); lib.window = lib; lib.TextEncoder = TextEncoder; lib.DataView = DataView; lib.Uint8Array = Uint8Array;
  vm.runInContext(leer('public/vendor/xlsx.full.min.js') + '\n;' + xls, lib);
  const bin = lib.libroAnin({ titulo: 'Prueba', hoja: 'Tabla', logo: new Uint8Array(fs.readFileSync('public/img/anin-logo.png')), columnas: [{ t: 'Nivel', tipo: 's', ancho: 20 }, { t: 'Nombre', tipo: 's', ancho: 30 }, { t: 'Elementos', tipo: 'i', ancho: 10 }, { t: 'Volumen', tipo: 'n', ancho: 12 }],
    filas: [['Categoría', 'Muros', 6, 31.5], ['WBS', '  01.01', 3, 9], ['Elemento', '    Muro [1]', 1, 1.5], ['WBS', '  01.02', 3, 22.5]], niveles: [0, 1, 2, 1], abiertas: [true, false, false, false], negritas: [true, false, false, false], total: ['', 'Total', 6, 31.5], contexto: ['Proyecto: prueba', 'Filtros: ninguno'] });
  const X = require('./public/vendor/xlsx.full.min.js'), wb = X.read(Buffer.from(bin), { type: 'buffer', cellStyles: true }), ws = wb.Sheets.Tabla, zip = X.CFB.read(Buffer.from(bin), { type: 'buffer' }), parte = (n) => { const f = X.CFB.find(zip, n); return f ? Buffer.from(f.content).toString('utf8') : ''; };
  const hx = parte('/xl/worksheets/sheet1.xml');
  ok(wb.SheetNames[0] === 'Tabla' && ws.B1.v === 'AUTORIDAD NACIONAL DE INFRAESTRUCTURA' && ws.B2.v === 'Prueba' && ws.A6.v === 'Nivel' && ws.D7.v === 31.5 && ws.C11.v === 6 && /outlineLevel="2" hidden="1"/.test(hx) && /outlineLevel="1" collapsed="1"/.test(hx) && /<autoFilter ref="A6:D10"\/>/.test(parte('/xl/tables/table1.xml')) && !!X.CFB.find(zip, '/xl/media/image1.png') && /ySplit="6"/.test(hx),
     'el Excel institucional: logotipo y nombre de la entidad, titulo, contexto, los datos como tabla con filtros y encabezado fijo, total, y el desglose por niveles con sus + y − (cerrado lo que estaba cerrado)');

})().catch(e => ok(false, 'las pruebas del calculo fallaron: ' + String((e && e.stack) || e).slice(0, 500)));

(async () => {
  console.log('--- 2. De punta a punta: el visor real ---');
  const tres = threeMin();
  const datos = fs.mkdtempSync(path.join(os.tmpdir(), 'v477-')), puerto = 47520 + Math.floor(Math.random() * 150);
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
    PRUEBA_SESION: '1', SESSION_SECRET: 'secreto-de-sesion-de-prueba-v477' });
  for (const k of ['GH_TOKEN', 'GH_REPO', 'VISOR_ACCESO', 'GROQ_API_KEY', 'ANTHROPIC_API_KEY', 'GEMINI_API_KEY', 'IA_PROVEEDOR', 'DATOS_CLAVE']) delete envBase[k];
  const envoltorio = path.join(process.cwd(), '_srv-prueba-v477.js');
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
  ctx.add_init_script("window.__visorFalsoOpciones = { edificio: true, choques: true, especialidades: true, mallasCaja: true, codigos900: true };")
  ctx.add_init_script("try { localStorage.setItem('visor-inmersivo-pregunta-planos', 'no'); if (!localStorage.getItem('visor.modulos.disponibles')) localStorage.setItem('visor.modulos.disponibles', JSON.stringify(['filtros','sectores','clash','planos','gis','cronograma','aconex','modelos','integral','tablas'])); if (!localStorage.getItem('vbim.interfaz.componentes')) localStorage.setItem('vbim.interfaz.componentes', JSON.stringify(['filtros','integral','tablas'])); } catch (e) {}")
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
    pg.click('#modulos .mod[data-m="tablas"]')
    espera(pg, "() => !!document.getElementById('tpLista') && !document.getElementById('tpVentana').classList.contains('hidden') && !/Cargando/.test(document.getElementById('tpLista').textContent)", 20000)
    R["lista0"]=pg.evaluate("() => ({ txt: document.getElementById('tpLista').textContent, nueva: !document.getElementById('tpNueva').disabled, vista: document.getElementById('tpVentana').getAttribute('data-vista'), on: document.querySelector('#modulos .mod[data-m=tablas]').classList.contains('on') })")
    # --- la tabla automatica: categoria > familia > tipo
    pg.click('#tpAuto')
    espera(pg, "() => !!document.querySelector('#tvTabla tr[data-total]')", 30000)
    R["auto"]=pg.evaluate("""() => { const I = axIndice(); const filas = [...document.querySelectorAll('#tvTabla tr[data-r]')].map(tr => [...tr.children].map(td => td.textContent.trim()));
      const cats = new Map(); for (const k of I.todas) { const c = I.cat.get(k) || ''; cats.set(c, (cats.get(c) || 0) + 1); }
      return { cab: [...document.querySelectorAll('#tvTabla th')].map(x => x.textContent.trim()), filas, total: [...document.querySelector('#tvTabla tr[data-total]').children].map(td => td.textContent.trim()), pie: document.getElementById('tvPie').textContent,
        todas: I.todas.size, cats: [...cats.entries()], titulo: document.getElementById('tpTitulo').textContent, mods: [...document.querySelectorAll('#tvMod option')].map(o => o.textContent), guardar: !!document.getElementById('tvGuardar') }; }""")
    # clic en una fila: aisla sus elementos y la abre
    R["clic"]=pg.evaluate("""async () => { const tr = [...document.querySelectorAll('#tvTabla tr[data-r]')].find(t => /Muros/.test(t.children[2].textContent)); const n = +tr.children[6].textContent.replace(/,/g, ''); const a0 = (window.__visorFalso.aislados || []).length; tr.click(); await new Promise(r => setTimeout(r, 300));
      const ais = (window.__visorFalso.aislados || []).slice(a0).reduce((t, x) => t + x.length, 0); document.getElementById('tvIds').click(); const ids = document.getElementById('tvIdsCaja').textContent; document.getElementById('tvIds').click();
      return { n, ais, ids, hijas: document.querySelectorAll('#tvTabla tr[data-r]').length, sel: !!document.querySelector('#tvTabla tr.sel') }; }""")
    # expandir todo y abrir el ultimo nivel: salen los elementos, uno por fila
    pg.click('#tvExp')
    R["elem"]=pg.evaluate("""async () => { const hojas = [...document.querySelectorAll('#tvTabla tr.n2')]; const tr = hojas[0]; tr.querySelector('.tpmas').click(); await new Promise(r => setTimeout(r, 500));
      const els = [...document.querySelectorAll('#tvTabla tr.tpel')].map(t => [...t.children].map(td => td.textContent.trim())); return { n2: hojas.length, els: els.slice(0, 3), nEls: els.length }; }""")
    R["elemClic"]=pg.evaluate("""async () => { const t = document.querySelector('#tvTabla tr.tpel'); const e = +t.getAttribute('data-e'); const a0 = (window.__visorFalso.aislados || []).length; t.click(); await new Promise(r => setTimeout(r, 200)); return { e, ais: (window.__visorFalso.aislados || []).slice(a0).filter(x => x.length) }; }""")
    # filtros por categoria y busqueda: cambian filas, sumas y total
    R["fil"]=pg.evaluate("""async () => { const s = document.getElementById('tvCat'); const o = [...s.options].find(x => /^Muros/.test(x.textContent)); s.value = o.value; s.dispatchEvent(new Event('change')); await new Promise(r => setTimeout(r, 200));
      const tot = document.querySelector('#tvTabla tr[data-total]').children; return { opciones: [...s.options].map(x => x.textContent), totalTxt: tot[2].textContent, totalN: tot[6].textContent, fams: [...document.querySelectorAll('#tvFam option')].length }; }""")
    R["busca"]=pg.evaluate("""async () => { const s = document.getElementById('tvCat'); s.value = ''; s.dispatchEvent(new Event('change')); const q = document.getElementById('tvQ'); q.value = 'conduct'; q.dispatchEvent(new Event('input')); await new Promise(r => setTimeout(r, 200));
      const tot = document.querySelector('#tvTabla tr[data-total]').children; const r = { totalTxt: tot[2].textContent, totalN: tot[6].textContent, filas: [...document.querySelectorAll('#tvTabla tr.n0')].map(t => t.children[2].textContent.trim()) }; q.value = ''; q.dispatchEvent(new Event('input')); return r; }""")
    # total: aisla todo lo de la tabla; ver todo el modelo lo deshace
    R["total"]=pg.evaluate("""async () => { const n = +document.querySelector('#tvTabla tr[data-total]').children[6].textContent.replace(/,/g, ''); let a0 = (window.__visorFalso.aislados || []).length; document.querySelector('#tvTabla tr[data-total]').click(); await new Promise(r => setTimeout(r, 200)); const ais = (window.__visorFalso.aislados || []).slice(a0).reduce((t, x) => t + x.length, 0);
      a0 = (window.__visorFalso.aislados || []).length; document.getElementById('tvTodo').click(); await new Promise(r => setTimeout(r, 200)); const des = (window.__visorFalso.aislados || []).slice(a0); return { n, ais, des: des.length, desVacios: des.every(x => !x.length) }; }""")
    # excluir por categoria
    R["exc"]=pg.evaluate("""async () => { const antes = +document.querySelector('#tvTabla tr[data-total]').children[6].textContent.replace(/,/g, ''); document.getElementById('tvExcluir').click(); await new Promise(r => setTimeout(r, 100));
      document.querySelector('.selparam [data-op=cat]').click(); await new Promise(r => setTimeout(r, 100)); const c = [...document.querySelectorAll('.selparam input[data-k]')].find(x => x.getAttribute('data-k') === 'Muros'); c.click(); await new Promise(r => setTimeout(r, 50));
      const cu = document.querySelector('.selparam [data-cu]').textContent; document.querySelector('.selparam [data-ok]').click(); await new Promise(r => setTimeout(r, 300));
      const b = document.getElementById('tvExcluidos'); return { antes, despues: +document.querySelector('#tvTabla tr[data-total]').children[6].textContent.replace(/,/g, ''), cu, boton: b.textContent, visible: !b.classList.contains('oculto'), n0: [...document.querySelectorAll('#tvTabla tr.n0')].map(t => t.children[2].textContent.trim()) }; }""")
    # guardar la tabla (con lo excluido) para todo el equipo
    RESP.append("Metrado por categoria")
    pg.click('#tvGuardar')
    espera(pg, "() => /Guardada/.test(document.getElementById('tvGuardar').textContent)", 15000)
    R["guardada"]=pg.evaluate("async () => { const d = await api('/api/tablas-plan?proyecto=' + encodeURIComponent(tpProyecto())); return { d, titulo: document.getElementById('tpTitulo').textContent, pr: tpProyecto() }; }")
    # exportar: CSV como se ve; Excel institucional con el desglose hasta el elemento
    with pg.expect_download() as dl:
        pg.click('#tvCsv')
    p1 = os.path.join(CAP or DIR, 'v477-tabla.csv'); dl.value.save_as(p1); R["csv"] = open(p1, encoding='utf-8-sig').read()[:3000]
    with pg.expect_download(timeout=60000) as dl:
        pg.click('#tvXls')
    p2 = os.path.join(CAP or DIR, 'v477-tabla.xlsx'); dl.value.save_as(p2); R["xlsx"] = p2; R["xlsxNombre"] = dl.value.suggested_filename
    foto(pg, "v1.477-tabla-automatica.png", "#tpVentana")
    # --- volver a la lista: la tabla guardada esta; editarla: pestanas por modelo, niveles categoria > nivel, una columna
    pg.click('#tvVolver')
    espera(pg, "() => !!document.querySelector('#tpLista [data-ed]')", 15000)
    R["lista1"]=pg.evaluate("() => document.getElementById('tpLista').textContent")
    pg.click('#tpNueva')
    espera(pg, "() => !!document.getElementById('teNom')", 15000)
    R["editor"]=pg.evaluate("""async () => { const pulsa = async (boton, elige) => { document.getElementById(boton).click(); await new Promise(r => setTimeout(r, 150)); const d = document.querySelector('.selparam'); const o = elige(d); o.click(); await new Promise(r => setTimeout(r, 150)); };
      const grupos = [...new Set((await tpApi('x/parametros')).map(p => p.nombre))];
      await pulsa('teMasP', d => d.querySelector('.o[data-dim=modelo]'));
      await pulsa('teMasG', d => d.querySelector('.o[data-dim=cat]'));
      await pulsa('teMasG', d => d.querySelector('.o[data-dim=niv]'));
      const vol = grupos.find(n => /volumen|volume|area|área|longitud|length/i.test(n)) || grupos[0];
      document.getElementById('teMasC').click(); await new Promise(r => setTimeout(r, 150)); const d = document.querySelector('.selparam'); const gs = [...d.querySelectorAll('.g')].map(x => x.textContent); const o = [...d.querySelectorAll('.o[data-p]')].find(x => x.getAttribute('data-p') === vol); o.click(); await new Promise(r => setTimeout(r, 150));
      document.getElementById('teNom').value = 'Por modelo y nivel';
      return { nParams: grupos.length, vol, gs: gs.slice(0, 6), pes: document.getElementById('tePes').textContent, gru: document.getElementById('teGru').textContent, can: document.getElementById('teCan').textContent, vista: document.getElementById('tpVentana').getAttribute('data-vista') }; }""")
    pg.click('#teOk')
    espera(pg, "() => !!document.querySelector('#tvTabla tr[data-total]') && document.getElementById('tpTitulo').textContent === 'Por modelo y nivel'", 30000)
    R["t2"]=pg.evaluate("""() => ({ cab: [...document.querySelectorAll('#tvTabla th')].map(x => x.textContent.trim()), pes: [...document.querySelectorAll('#tvPes button')].map(b => b.textContent + (b.classList.contains('activa') ? '*' : '')), total: [...document.querySelector('#tvTabla tr[data-total]').children].map(td => td.textContent.trim()),
      filas: [...document.querySelectorAll('#tvTabla tr[data-r]')].map(tr => [...tr.children].map(td => td.textContent.trim())).slice(0, 6), pie: document.getElementById('tvPie').textContent, guardarOculto: document.getElementById('tvGuardar').classList.contains('oculto') })""")
    R["t2todos"]=pg.evaluate("async () => { [...document.querySelectorAll('#tvPes button')].find(b => b.textContent === 'Todos').click(); await new Promise(r => setTimeout(r, 200)); return document.querySelector('#tvTabla tr[data-total]').children[6].textContent; }")
    # + Columna o nivel: anade Familia como nivel; la tabla guardada ofrece «Guardar cambios»
    R["masNivel"]=pg.evaluate("""async () => { document.getElementById('tvMasCol').click(); await new Promise(r => setTimeout(r, 150)); document.querySelector('.selparam [data-como=nivel]').click(); await new Promise(r => setTimeout(r, 200)); document.querySelector('.selparam .o[data-dim=fam]').click();
      for (let i = 0; i < 100; i++) { await new Promise(r => setTimeout(r, 100)); if (document.querySelector('#tvTabla tr[data-total]') && /Familia/.test(document.querySelector('#tvTabla th:nth-child(3)').textContent)) break; }
      const g = document.getElementById('tvGuardar'); return { cab3: document.querySelector('#tvTabla th:nth-child(3)').textContent, guardar: g.textContent, oculto: g.classList.contains('oculto') }; }""")
    # Sector/zona/bloque/ambiente
    R["sector"]=pg.evaluate("""async () => { document.getElementById('tvSector').click(); for (let i = 0; i < 50; i++) { await new Promise(r => setTimeout(r, 100)); if (!/Buscando/.test(document.querySelector('.selparam .lista').textContent)) break; } const t = document.querySelector('.selparam .lista').textContent; document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })); return t.slice(0, 300); }""")
    foto(pg, "v1.477-tabla-con-pestanas.png", "#tpVentana")
    # la ventana se mueve y se agranda
    R["ventana"]=pg.evaluate("""() => { const w = document.getElementById('tpVentana'), cs = getComputedStyle(w); return { resize: cs.resize, pos: cs.position, ancho: w.getBoundingClientRect().width }; }""")
    R["antesMover"]=caja(pg, '#tpVentana'); arrastra(pg, '#tpAsa', 70, 45); R["movida"]=caja(pg, '#tpVentana')
    pg.evaluate("() => { const w = document.getElementById('tpVentana'); w.style.width = '900px'; w.style.height = '600px'; }"); R["agrandada"]=caja(pg, '#tpVentana')
    # cerrar con el aspa apaga el modulo; al volver a encenderlo, la ventana vuelve
    pg.click('#tpCerrar')
    pg.wait_for_timeout(200)
    R["cerrada"]=pg.evaluate("() => ({ oculta: document.getElementById('tpVentana').classList.contains('hidden'), on: document.querySelector('#modulos .mod[data-m=tablas]').classList.contains('on') })")
    R["dialogos"]=DIALOGOS
    pg.click('#modulos .mod[data-m="tablas"]')
    espera(pg, "() => !document.getElementById('tpVentana').classList.contains('hidden')", 8000)
    R["reabre"]=pg.evaluate("() => ({ tabla: !!document.querySelector('#tvTabla tr[data-total]'), titulo: document.getElementById('tpTitulo').textContent })")
    # un visitante no recibe las tablas guardadas ni puede guardar; sin sesion, nada
    R["srv"]=pg.evaluate("""async () => { const mal = await fetch('/api/tablas-plan', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ proyecto: 'b.p1' }) }); const sinP = await fetch('/api/tablas-plan');
      const sucia = await (await fetch('/api/tablas-plan', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ proyecto: 'b.p9', tablas: [{ nombre: '  Con basura  ', grupos: [{ tipo: 'dim', dim: 'cat' }, { tipo: 'dim', dim: 'otra' }, { tipo: 'param', nombre: '' }], cantidades: [{ campo: { tipo: 'dim', dim: 'cat' } }, { campo: { tipo: 'param', nombre: 'Volumen' }, etiqueta: 'Vol' }], excluye: [{ e: -1 }, { cat: 'Eje' }], otra: 1 }, { nombre: 'sin niveles', grupos: [] }, { nombre: '', grupos: [{ tipo: 'dim', dim: 'cat' }] }] }) })).json();
      const otro = await (await fetch('/api/tablas-plan?proyecto=b.p9')).json(); return { mal: mal.status, sinP: sinP.status, sucia, otro: otro.tablas.length }; }""")
  except Exception as x:
    import traceback; R["err"].append("py: "+traceback.format_exc()[-900:])
  b.close()
`);
  const corre = (args, ms) => new Promise((res) => { const h = cp.spawn('python3', args); let o = '', e2 = ''; h.stdout.on('data', t => { o += t; }); h.stderr.on('data', t => { e2 += t; }); const t = setTimeout(() => { h.kill(); }, ms); h.on('close', () => { clearTimeout(t); res({ o, e: e2 }); }); });
  const sal = await corre([path.join(datos, 'v.py'), path.join(datos, 'conf.json')], 900000);
  let R = null; try { R = JSON.parse(sal.o.trim().split('\n').pop()); } catch (e) { console.log(sal.o.slice(-1500) + sal.e.slice(-3000)); }
  if (!R) ok(false, 'el recorrido en el navegador corre');
  else {
    if (process.env.V477_DEPURA) fs.writeFileSync(process.env.V477_DEPURA, JSON.stringify(R, null, 1));
    const n = (t) => Number(String(t || '').replace(/,/g, ''));
    const l0 = R.lista0 || {}, au = R.auto || {}, cl = R.clic || {}, el = R.elem || {}, ec = R.elemClic || {}, fi = R.fil || {}, bu = R.busca || {}, to = R.total || {}, ex = R.exc || {}, gu = R.guardada || {}, ed = R.editor || {}, t2 = R.t2 || {}, mn = R.masNivel || {}, sv = R.srv || {};
    ok(R.tIndice != null && l0.on === true && l0.vista === 'lista' && l0.nueva === true && /Aún no hay tablas/.test(l0.txt || ''), 'B1. el módulo abre su ventana con las tablas guardadas del proyecto (aún ninguna) y «+ Nueva tabla»');
    const cats = new Map(au.cats || []), filaDe = (c) => (au.filas || []).find(f => f[2].replace(/^[+−]\s*/, '') === (c || '(sin valor)'));
    ok((au.cab || []).join('|') === 'Nivel de la tabla|Modelo|Categoría › Familia › Tipo|ID del elemento|Familia|Tipo|Elementos|Área (m²)|Perímetro|Volumen|Longitud|Diámetro' && au.titulo === 'Tabla automática' && (au.filas || []).length === cats.size && cats.size > 5 &&
       [...cats.entries()].every(([c, k]) => filaDe(c) && n(filaDe(c)[6]) === k) && n((au.total || [])[6]) === au.todas && /^892 elementos del modelo/.test(au.pie || '') && au.todas === 892 && (au.mods || []).length === 5 && au.guardar,
       'B2. «Tabla automática»: categoría › familia › tipo con las columnas de siempre; cada categoría con tantos elementos como dice el índice (' + cats.size + ' categorías, ' + au.todas + ' elementos) y el total cuadra');
    ok(cl.n === 52 && cl.ais === 52 && cl.sel === true && cl.hijas > (au.filas || []).length && /^Muros · 52 elemento\(s\): (\d+; ){51}\d+$/.test(cl.ids || ''), 'B3. clic en una fila: aísla sus 52 elementos en el modelo, la abre, e «IDs» lista sus identificadores');
    ok(el.n2 > 10 && el.nEls === 500 && (el.els || []).length === 3 && el.els.every(f => f[0] === 'Elemento' && f[6] === '1' && f[3]) && (ec.ais || []).length === 1 && ec.ais[0].length === 1 && ec.ais[0][0] === ec.e % 10000000,
       'B4. el + del último nivel lista los elementos uno por uno (por tandas de 500), con su ID; clic en uno lo aísla');
    ok(fi.totalN === '52' && /filtrado por «Muros»/.test(fi.totalTxt || '') && (fi.opciones || [])[0] === 'Todas (16)' && fi.opciones.includes('Muros · 52') && fi.fams === 4 && bu.totalN === '1' && (bu.filas || []).length === 1 && /Conductos/.test(bu.filas[0]),
       'B5. las listas Modelo / Categoría / Familia y «Buscar» filtran filas, sumas y total (Muros: 52; «conduct»: 1)');
    ok(to.n === 892 && to.ais === 892 && to.des >= 1 && to.desVacios === true, 'B6. clic en «Total» aísla todo lo que hay en la tabla; «Ver todo el modelo» lo deshace');
    ok(ex.antes === 892 && ex.despues === 840 && ex.cu === '1 elegida(s) · 52 elemento(s)' && ex.boton === 'Excluidos (1)' && ex.visible && !(ex.n0 || []).some(x => /Muros/.test(x)), 'B7. «Excluir» por categoría: los 52 muros dejan de contar en filas y total, y quedan en «Excluidos (1)»');
    const g0 = ((gu.d || {}).tablas || [])[0] || {};
    ok(gu.pr === 'b.p1' && gu.d.puedeGuardar === true && gu.d.tablas.length === 1 && g0.nombre === 'Metrado por categoria' && /^[a-z0-9]{4,24}$/.test(g0.id || '') && g0.por === 'Erick' && g0.grupos.length === 3 && g0.excluye.length === 1 && g0.excluye[0].cat === 'Muros' && gu.titulo === 'Metrado por categoria' &&
       (R.dialogos || []).length === 1 && /^prompt: Nombre con el que se guarda/.test(R.dialogos[0]),
       'B8. «Guardar tabla» pide el nombre y la deja en el servidor, en el proyecto, con lo excluido');
    const csv = String(R.csv || '').split(/\r?\n/);
    ok(/^"Nivel de la tabla";"Modelo";"Categoría › Familia › Tipo";"ID del elemento"/.test(csv[0]) && csv.some(l => /^"Elemento";/.test(l)) && !csv.some(l => /^"Categoría";[^;]*;"Muros"/.test(l)) && csv.length > 20, 'B9. CSV: sale como se ve la tabla (niveles abiertos y sus elementos, sin lo excluido)');
    let xl = {}; try { const X = require('./public/vendor/xlsx.full.min.js'), wb = X.read(fs.readFileSync(R.xlsx)), ws = wb.Sheets[wb.SheetNames[0]], A = X.utils.sheet_to_json(ws, { header: 1, defval: '' });
      const ic = A.findIndex(f => f[0] === 'Nivel de la tabla'); xl = { hoja: wb.SheetNames[0], ent: A[0][1], tit: A[1][1], ctx: String(A[2][1]) + ' | ' + String(A[3][0]), cab: A[ic], cuerpo: A.slice(ic + 1), total: A[A.length - 1] }; } catch (e) { xl = { error: e.message }; }
    const nEl = (xl.cuerpo || []).filter(f => f[0] === 'Elemento').length;
    ok(!xl.error && xl.hoja === 'Tabla' && xl.ent === 'AUTORIDAD NACIONAL DE INFRAESTRUCTURA' && xl.tit === 'Metrado por categoria' && /Proyecto: 900417-CENTRO DE SALUD PRUEBA · Modelo: MD-FED-900010\.nwd/.test(xl.ctx) && /Excluido: Categoría: Muros/.test(xl.ctx) && /hasta el elemento/.test(xl.ctx) &&
       xl.cab[3] === 'ID del elemento' && nEl === 840 && xl.total[6] === 840 && /^Total/.test(xl.total[2]) && /\.xlsx$/.test(R.xlsxNombre || ''),
       'B10. Excel institucional: entidad, título, proyecto, modelo, lo excluido, y el desglose completo hasta el elemento (' + nEl + ' elementos, total ' + ((xl.total || [])[6]) + ')' + (xl.error ? ' — ' + xl.error : ''));
    ok(/Metrado por categoria/.test(R.lista1 || '') && /Abrir/.test(R.lista1) && ed.vista === 'editor' && ed.nParams > 5 && /● Modelo/.test(ed.pes || '') && /● Categoría.*● Nivel/.test(ed.gru || '') && (ed.can || '').indexOf(ed.vol) === 0 && (ed.gs || []).length >= 2,
       'B11. la tabla guardada queda en la lista (abrir, editar, duplicar, borrar); el editor elige pestañas, niveles y columnas de los ' + ed.nParams + ' parámetros del índice, por grupo');
    ok((t2.cab || []).length === 14 && t2.cab[2] === 'Categoría › Nivel' && /^Área/.test(t2.cab[12]) && t2.cab[13] === 'Unidad' && (t2.pes || []).length === 5 && t2.pes[0] === 'Todos' && t2.pes.filter(p => /\*$/.test(p)).length === 1 && n(t2.total[6]) < 892 && /Total · /.test(t2.total[2]) && t2.guardarOculto === true && R.t2todos === '892',
       'B12. la tabla nueva se guarda y se abre: una pestaña por modelo (y «Todos»), su columna con unidad, y el total de la pestaña elegida');
    ok(mn.cab3 === 'Categoría › Nivel › Familia' && mn.guardar === 'Guardar cambios' && mn.oculto === false && /no tiene parámetros cuyo nombre o cuyos valores digan sector/.test(R.sector || ''),
       'B13. «+ Columna o nivel» añade Familia como nivel y la tabla guardada ofrece «Guardar cambios»; «Sector/zona/bloque/ambiente» busca en el índice');
    const a = R.antesMover || [], m = R.movida || [], gr = R.agrandada || [];
    ok(a[4] === 'fixed' && a[5] === 'both' && m[0] === a[0] + 70 && m[1] === a[1] + 45 && gr[2] === 900 && gr[3] === 600 && (R.cerrada || {}).oculta === true && R.cerrada.on === false && (R.reabre || {}).tabla === true && R.reabre.titulo === 'Por modelo y nivel',
       'B14. la ventana se mueve y se agranda; el aspa la cierra y apaga el módulo; al encenderlo de nuevo vuelve con la tabla que tenía');
    const s0 = ((sv.sucia || {}).tablas || [])[0] || {};
    ok(sv.mal === 400 && sv.sinP === 400 && sv.sucia.tablas.length === 1 && s0.nombre === 'Con basura' && s0.grupos.length === 1 && s0.cantidades.length === 1 && s0.cantidades[0].etiqueta === 'Vol' && s0.excluye.length === 1 && s0.excluye[0].cat === 'Eje' && s0.otra === undefined && sv.otro === 1,
       'B15. el servidor limpia lo que guarda (campos que no existen, tablas sin nombre o sin niveles) y cada proyecto tiene sus tablas');
    ok(!(R.err || []).length, 'sin errores de JavaScript' + ((R.err || []).length ? ': ' + R.err.join(' | ').slice(0, 600) : ''));
  }
  cierra();
  fin();
})();
