/*
 * BATERIA v1.386 — LA TARJETA GRAFICA CON LA QUE DIBUJA EL VISOR Y EL DIAGNOSTICO DE FLUIDEZ DEL MODO INMERSIVO.
 *
 * Lo que pidio Erick: que el visor aproveche la tarjeta grafica (las laptops de los especialistas traen una RTX 3050 y el
 * navegador suele dibujar con la integrada), que avise a cada usuario y le deje configurarlo, que el administrador vea
 * quien la tiene sin configurar, y el diagnostico de fluidez (sin la nota para informatica: lo veran despues).
 *   1. El codigo.
 *   2. Unidad: reconocer la tarjeta (los textos reales de Chrome/Edge en Windows, Mac, Linux), el archivo .reg, que hacer
 *      al abrir el visor, la limpieza del servidor, lo medido y el veredicto del diagnostico.
 *   3. El servidor: anotar (miembros), ver (solo el administrador), visitantes y sin sesion.
 *   4. El visor REAL (app.js, tarjeta-grafica.js, modo-inmersivo.js... tal cual) con el Autodesk de mentira (el edificio de
 *      dos niveles con su mobiliario): el aviso con sus pasos y el .reg (descargado de verdad; v1.387: como otra forma), "Listo" al
 *      volver con la NVIDIA, sin aceleracion, la lista del administrador y el diagnostico con su prueba automatica.
 */
const fs = require('fs'), cp = require('child_process'), os = require('os'), path = require('path'), http = require('http'), vm = require('vm');
const { VISOR_FALSO, threeMin, b64 } = require('./pruebas-datos/autodesk-de-mentira');
let fallos = 0;
const ok = (c, m) => { if (c) console.log('  OK  ' + m); else { console.log('FALLO ' + m); fallos++; } };
const leer = (f) => fs.readFileSync(f, 'utf8');
const cerca = (a, b, t) => typeof a === 'number' && typeof b === 'number' && Math.abs(a - b) <= t;
/** El texto de una funcion (declaracion) del codigo real. */
const fn = (src, n) => {
  let i = src.indexOf('\nfunction ' + n + '(');
  if (i < 0) i = src.indexOf('\nasync function ' + n + '(');
  if (i < 0) throw new Error('no esta ' + n);
  let j = src.indexOf('{', i), prof = 0;
  for (; j < src.length; j++) { if (src[j] === '{') prof++; else if (src[j] === '}' && --prof === 0) break; }
  return src.slice(i + 1, j + 1) + '\n';
};
/** La linea (o las lineas hasta el ;) de una constante del codigo real. */
const cst = (src, inicio) => {
  const i = src.indexOf('\n' + inicio); if (i < 0) throw new Error('no esta ' + inicio);
  let prof = 0, txt = '', k = i + 1;
  for (; k < src.length; k++) {
    const c = src[k];
    if (txt) { if (c === '\\') { k++; continue; } if (c === txt) txt = ''; continue; }
    if (c === "'" || c === '"' || c === '`') { txt = c; continue; }
    if (c === '/' && src[k + 1] === '/') { k = src.indexOf('\n', k) - 1; continue; }
    if (c === '{' || c === '(' || c === '[') prof++;
    else if (c === '}' || c === ')' || c === ']') prof--;
    else if (c === ';' && prof === 0) break;
  }
  return src.slice(i + 1, k + 1) + '\n';
};
// lo que dicen los navegadores de verdad (WEBGL_debug_renderer_info) en los equipos del equipo
const GPU = {
  rtx: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 3050 Laptop GPU (0x000025A2) Direct3D11 vs_5_0 ps_5_0, D3D11)',
  iris: 'ANGLE (Intel, Intel(R) Iris(R) Xe Graphics (0x00009A49) Direct3D11 vs_5_0 ps_5_0, D3D11)',
  uhd: 'ANGLE (Intel, Intel(R) UHD Graphics (0x00009B41) Direct3D11 vs_5_0 ps_5_0, D3D11)',
  swift: 'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)',
  basica: 'ANGLE (Microsoft, Microsoft Basic Render Driver (0x0000008C) Direct3D11 vs_5_0 ps_5_0, D3D11)',
  amdInt: 'ANGLE (AMD, AMD Radeon(TM) Graphics (0x00001638) Direct3D11 vs_5_0 ps_5_0, D3D11)',
  amdRx: 'ANGLE (AMD, AMD Radeon RX 6600M (0x000073FF) Direct3D11 vs_5_0 ps_5_0, D3D11)',
  m2: 'ANGLE (Apple, ANGLE Metal Renderer: Apple M2, Unspecified Version)',
  arc: 'ANGLE (Intel, Intel(R) Arc(TM) A370M Graphics (0x00005693) Direct3D11 vs_5_0 ps_5_0, D3D11)',
  mesa: 'Mesa Intel(R) UHD Graphics 620 (KBL GT2)', llvm: 'llvmpipe (LLVM 15.0.7, 256 bits)', mali: 'Mali-G78', gtx: 'NVIDIA GeForce GTX 1650/PCIe/SSE2'
};

(async () => {
  console.log('--- 1. El codigo ---');
  const tg = leer('public/js/tarjeta-grafica.js'), vi = leer('public/js/modo-inmersivo.js'), srv = leer('server.js'), html = leer('public/index.html');
  ok(/HTMLCanvasElement\.prototype\.getContext = conPreferencia;/.test(tg) && /if \(!a\.powerPreference \|\| a\.powerPreference === 'default'\) a\.powerPreference = 'high-performance';/.test(tg) && /\/\^\(webgl2\?\|experimental-webgl\)\$\//.test(tg),
     'el visor PIDE la tarjeta de alto rendimiento al crear cada dibujo WebGL (powerPreference; si alguien pidio "low-power", se respeta)');
  const iDisp = html.indexOf('js/dispositivo.js?v=547'), iTg = html.indexOf('<script src="js/tarjeta-grafica.js?v=547"></script>'), iApp = html.indexOf('js/app.js?v=547');
  ok(iDisp > 0 && iTg > iDisp && iTg < html.indexOf('</head>') && iTg < iApp, '   tarjeta-grafica.js va en la cabecera, antes de que el visor cree su dibujo (app.js)');
  ok(/gl\.getExtension\('WEBGL_debug_renderer_info'\)/.test(tg) && /UNMASKED_RENDERER_WEBGL/.test(tg) && /suelta\.loseContext\(\)/.test(tg) && /a\.download = 'visor-anin-tarjeta-grafica\.reg'/.test(tg) && /\\\\Software\\\\Microsoft\\\\DirectX\\\\UserGpuPreferences\]/.test(tg),
     'lee con que tarjeta dibuja (WEBGL_debug_renderer_info, un dibujo de prueba que se suelta) y "Configurar con un clic" descarga el .reg de Windows (UserGpuPreferences)');
  ok(/navigator\.webdriver\) && !prueba\(\)/.test(tg) && /typeof SOY_VISITANTE !== 'undefined' && SOY_VISITANTE\) return Promise\.resolve\(false\)/.test(tg) && /const pie = visitante \? '' : '<div class="gpu-pie">/.test(tg) && /if \(typeof module !== 'undefined' && module\.exports\) \{ module\.exports = P; return; \}/.test(tg),
     '   en un navegador automatizado no avisa ni anota (salvo la prueba); los visitantes no anotan (y su aviso no dice que se anota); en node solo exporta las piezas puras');
  ok(/app\.post\('\/api\/gpu', requireAuth,/.test(srv) && /app\.get\('\/api\/gpu', requireAuth, requireAdmin,/.test(srv) && /guardaYRespalda\(RUTA_GPU\(\), d\)/.test(srv) && /require\('\.\/public\/js\/tarjeta-grafica\.js'\)/.test(srv),
     'el servidor anota la tarjeta de cada uno (disco + respaldo en GitHub) y solo el ADMINISTRADOR ve la lista; la clase la recalcula con las mismas funciones del visor');
  ok(/'<button data-vi="diag" title="[^"]*">Diagnóstico de fluidez<\/button>'/.test(vi) && /'viAmb', 'viDiag'\]\) hazFlotante\(vi\$\(id\)\)/.test(vi) && /if \(INM\.diag && INM\.diag\.gira\) viDiagCuadro\(ts, bruto\);/.test(vi) && /finally \{ viCuadroMide\(performance\.now\(\) - t0\); \}/.test(vi),
     'Pausa › "Diagnóstico de fluidez": su ventana se mueve y se agranda; la vuelta y la medida van en el cuadro del recorrido');
  ok(/INM\.menu \|\| INM\.diag \|\| !\(dt > 0\)/.test(vi) && /if \(INM\.diag\) \{   \/\/ v1\.386: durante la prueba de fluidez la vista gira sola: el teclado/.test(vi) && /try \{ viDiagFin\(true\); \} catch \(e\) \{\}   \/\/ v1\.386/.test(vi),
     '   durante la prueba el automatico no cambia la calidad, el teclado y el raton no mueven nada, y al salir del modo todo vuelve a como estaba');
  ok(/js\/modo-inmersivo\.js\?v=547/.test(html) && /js\/app\.js\?v=547/.test(html) && !/\?v=454/.test(html), 'token de cache 463');

  console.log('--- 2. Unidad ---');
  const T = require('./public/js/tarjeta-grafica.js');
  const cl = (k) => T.gpuClasifica(GPU[k]), nom = (k) => T.gpuNombre(GPU[k]);
  ok(cl('rtx') === 'dedicada' && nom('rtx') === 'NVIDIA GeForce RTX 3050 Laptop GPU' && cl('gtx') === 'dedicada' && nom('gtx') === 'NVIDIA GeForce GTX 1650' && cl('amdRx') === 'dedicada' && nom('amdRx') === 'AMD Radeon RX 6600M' && cl('arc') === 'dedicada',
     'la tarjeta POTENTE: "' + nom('rtx') + '", GTX, Radeon RX, Intel Arc (de lo que dice Chrome/Edge en Windows)');
  ok(cl('iris') === 'integrada' && nom('iris') === 'Intel(R) Iris(R) Xe Graphics' && cl('uhd') === 'integrada' && cl('amdInt') === 'integrada' && nom('amdInt') === 'AMD Radeon(TM) Graphics' && cl('mesa') === 'integrada',
     '   la INTEGRADA: "' + nom('iris') + '", Intel UHD, la Radeon del procesador AMD');
  ok(cl('swift') === 'software' && nom('swift') === 'SwiftShader (dibujo por software)' && cl('basica') === 'software' && cl('llvm') === 'software' && nom('llvm') === 'llvmpipe (dibujo por software)',
     '   SIN ACELERACION: SwiftShader, "Microsoft Basic Render Driver", llvmpipe');
  ok(cl('m2') === 'apple' && nom('m2') === 'Apple M2' && cl('mali') === 'movil' && T.gpuClasifica('') === 'desconocida' && T.gpuClasifica('Tarjeta rara 3000') === 'desconocida', '   Apple (Mac), movil, y lo que no reconoce no se inventa');
  const UA = { chrome: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Safari/537.36', edge: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Safari/537.36 Edg/129.0.0.0',
    ff: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:131.0) Gecko/20100101 Firefox/131.0', mac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15' };
  ok(T.gpuNavegador(UA.chrome, [{ brand: 'Google Chrome' }, { brand: 'Chromium' }]) === 'Chrome' && T.gpuNavegador(UA.edge, [{ brand: 'Microsoft Edge' }]) === 'Edge' && T.gpuNavegador(UA.chrome, [{ brand: 'Brave' }, { brand: 'Chromium' }]) === 'Brave' &&
     T.gpuNavegador(UA.ff, []) === 'Firefox' && T.gpuNavegador(UA.mac, []) === 'Safari' && T.gpuSistema(UA.chrome, 'Windows') === 'Windows' && T.gpuSistema(UA.mac, '') === 'macOS' && T.gpuSistema('X11; Linux x86_64', 'Linux') === 'Linux',
     'el navegador (Chrome, Edge, Brave, Firefox, Safari) y el sistema, para dar los pasos con su nombre');
  const reg = T.gpuRegTexto(), lin = reg.split('\r\n');
  ok(lin[0] === 'Windows Registry Editor Version 5.00' && reg.indexOf('[HKEY_CURRENT_USER\\Software\\Microsoft\\DirectX\\UserGpuPreferences]') > 0 && !/[^\r]\n/.test(reg) && reg.endsWith('\r\n') &&
     lin.filter(l => /^"C:\\\\Program Files.*\.exe"="GpuPreference=2;"$/.test(l)).length === 6 && lin.includes('"C:\\\\Program Files\\\\Google\\\\Chrome\\\\Application\\\\chrome.exe"="GpuPreference=2;"') &&
     lin.includes('"C:\\\\Program Files (x86)\\\\Microsoft\\\\Edge\\\\Application\\\\msedge.exe"="GpuPreference=2;"') && lin.includes('"C:\\\\Program Files\\\\Mozilla Firefox\\\\firefox.exe"="GpuPreference=2;"') && !/HKEY_LOCAL_MACHINE/.test(reg),
     'el .reg: el ajuste de Configuracion > Pantalla > Graficos > "Alto rendimiento" (GpuPreference=2) para Chrome, Edge, Brave y Firefox, solo del usuario (HKEY_CURRENT_USER), con su explicacion');
  const by = T.gpuRegBytes(reg);
  ok(by[0] === 0xFF && by[1] === 0xFE && by.length === 2 + reg.length * 2 && Buffer.from(by.slice(2)).toString('utf16le') === reg, '   en UTF-16 con su marca (el formato del Editor del Registro): ' + by.length + ' bytes');
  const ID = { renderer: GPU.iris, clase: 'integrada' }, IR = { renderer: GPU.rtx, clase: 'dedicada' }, IS = { renderer: GPU.swift, clase: 'software' }, ahora = 1e12;
  const de = (i, e, so) => JSON.stringify(T.gpuDecide(i, e || {}, so || 'Windows', ahora));
  ok(de(ID) === '{"aviso":"integrada","listo":false}' && de(ID, { config: '1' }) === '{"aviso":"todavia","listo":false}' && de(ID, { sinOtra: GPU.iris }) === '{"aviso":null,"listo":false}' && de(ID, { despues: ahora + 1000 }) === '{"aviso":null,"listo":false}' &&
     de(ID, { despues: ahora - 1000 }) === '{"aviso":"integrada","listo":false}' && de(ID, {}, 'macOS') === '{"aviso":null,"listo":false}' && de(IS, {}, 'Linux') === '{"aviso":"software","listo":false}',
     'al abrir el visor: con la integrada en Windows, el aviso (o "todavia" tras configurar); "No tengo otra tarjeta" y "Recordarmelo manana" lo callan; sin aceleracion, siempre');
  ok(de(IR, { ultimo: { clase: 'integrada' } }) === '{"aviso":null,"listo":true}' && de(IR, { ultimo: { clase: 'dedicada' } }) === '{"aviso":null,"listo":false}' && de(IR) === '{"aviso":null,"listo":false}' && de({ renderer: '' }) === '{"aviso":null,"listo":false}',
     '   con la potente: "Listo" solo si antes dibujaba con la integrada; nada que decir si ya la usaba');
  // lo que hace el build de Render (npm run minifica: terser en el sitio): el servidor sigue leyendo las piezas puras
  const terser = require('terser');
  const min = await terser.minify(tg, { compress: { passes: 2 }, mangle: true, format: { comments: false } });
  const dirMin = fs.mkdtempSync(path.join(os.tmpdir(), 'v387-min-')); fs.writeFileSync(path.join(dirMin, 'tg.js'), min.code);
  const TM = require(path.join(dirMin, 'tg.js'));
  const minVi = await terser.minify(vi, { compress: { passes: 2 }, mangle: true, format: { comments: false } });
  ok(!min.error && TM.gpuClasifica(GPU.iris) === 'integrada' && TM.gpuNombre(GPU.rtx) === 'NVIDIA GeForce RTX 3050 Laptop GPU' && TM.gpuRegTexto() === reg && !minVi.error && minVi.code.length > 1000,
     'minificado (como en el despliegue de Render), tarjeta-grafica.js sigue sirviendo al servidor; modo-inmersivo.js minifica (' + Math.round(min.code.length / 1024) + ' KB y ' + Math.round(minVi.code.length / 1024) + ' KB)');
  fs.rmSync(dirMin, { recursive: true, force: true });
  // el servidor (puro): limpiar y anotar
  const ctxS = { Object, Math, String, JSON, Array, Date, isFinite };
  vm.createContext(ctxS); ctxS.GPU_P = T;
  vm.runInContext(cst(srv, 'const claveEmplaza = ') + cst(srv, 'const tienePropia = ') + cst(srv, "const GPU_CLASES = ") + cst(srv, 'const GPU_MAX_EQUIPOS = ') +
    fn(srv, 'gpuLimpio') + fn(srv, 'gpuClaveUsuario') + fn(srv, 'gpuAnota') + 'this.F = { gpuLimpio, gpuClaveUsuario, gpuAnota };', ctxS);
  const F = ctxS.F;
  const L1 = F.gpuLimpio({ renderer: '  ' + GPU.iris + '\n', nombre: 'lo que diga', clase: 'dedicada', navegador: 'Chrome', so: 'Windows', pantalla: '1920x1080@1.25', extra: 'x', ip: '1.2.3.4',
    diag: { res: [{ t: 'Bueno', fps: 14.26, p95: 88.04, js: 2.13, otro: 1 }, { t: 'Regular', fps: NaN }, { t: '', fps: 30 }, { t: 'Bajo', fps: 33 }].concat(Array(10).fill({ t: 'x', fps: 1 })), veredicto: 'v'.repeat(500), modelo: 'M.nwd' } });
  ok(L1 && L1.renderer === GPU.iris && L1.clase === 'integrada' && L1.nombre === 'Intel(R) Iris(R) Xe Graphics' && L1.extra === undefined && L1.ip === undefined && L1.pantalla === '1920x1080@1.25' &&
     L1.diag && L1.diag.res.length === 6 && JSON.stringify(L1.diag.res[0]) === '{"t":"Bueno","fps":14.3,"p95":88,"js":2.1}' && L1.diag.res[1].t === 'Bajo' && L1.diag.veredicto.length === 400 && L1.diag.cuando > 0,
     'servidor: guarda solo la tarjeta (la clase y el nombre los recalcula: el navegador decia "dedicada" de una Intel), el navegador, el sistema, la pantalla y la prueba de fluidez limpia');
  ok(F.gpuLimpio({}) === null && F.gpuLimpio(null) === null && F.gpuLimpio({ renderer: '   ' }) === null && F.gpuLimpio({ renderer: 'x'.repeat(500) }).renderer.length === 200 && F.gpuClaveUsuario({ email: ' Deo_15@ANIN.gob.pe ' }) === 'deo_15@anin.gob.pe' &&
     F.gpuClaveUsuario({ nombre: 'Ana' }) === 'nombre:Ana' && F.gpuClaveUsuario({}) === '' && F.gpuClaveUsuario({ email: '__proto__' }) === '',
     '   sin tarjeta no se anota; textos largos se recortan; cada persona por su correo (o su nombre), nunca una clave rara');
  const D0 = {}, per = { nombre: 'Ana Ruiz', email: 'deo_15@anin.gob.pe' }, k0 = 'deo_15@anin.gob.pe';
  F.gpuAnota(D0, k0, per, F.gpuLimpio({ renderer: GPU.iris, navegador: 'Chrome', so: 'Windows' }), 1000);
  F.gpuAnota(D0, k0, per, L1, 2000);
  F.gpuAnota(D0, k0, per, F.gpuLimpio({ renderer: GPU.iris, navegador: 'Chrome', so: 'Windows' }), 3000);
  const u0 = D0[k0], e0 = u0.equipos[0];
  ok(u0.equipos.length === 1 && e0.veces === 2 && e0.primero === 1000 && e0.ultimo === 3000 && e0.diag && e0.diag.res.length === 6 && u0.nombre === 'Ana Ruiz',
     '   la misma tarjeta y el mismo navegador son UN equipo (2 veces abierto); abrir el visor no borra su ultima prueba de fluidez');
  for (let i = 0; i < 8; i++) F.gpuAnota(D0, k0, per, F.gpuLimpio({ renderer: GPU.rtx + i, navegador: 'Edge', so: 'Windows' }), 4000 + i);
  ok(D0[k0].equipos.length === 6 && D0[k0].equipos[0].renderer === GPU.rtx + 7 && !D0[k0].equipos.some(x => x.renderer === GPU.iris), '   por persona, los 6 equipos mas recientes');
  const V = require('./public/js/modo-inmersivo.js');
  const M1 = V.viDiagMide([16, 17, 16, 18, 15, 50, 16, 17, 16, 16, 3000], [1, 2, 1.5]);
  ok(JSON.stringify(M1) === '{"fps":62.5,"p95":3000,"js":1.5,"n":11}' && JSON.stringify(V.viDiagMide([], [])) === '{"fps":0,"p95":0,"js":0,"n":0}' && V.viDiagMide([16, 70000], []).n === 1,
     'diagnostico: lo medido en una vuelta (la mediana de los cuadros, el 5 % mas lento y el calculo por cuadro; desde la v1.388 un cuadro de 3 s de un modelo pesado SI cuenta, solo se descarta mas de un minuto)');
  const r = (id, t, fps, p95, js) => ({ id, t, fps, p95, js, n: 100 }), LIG = 'Bueno sin los interiores de otros niveles';
  const vIris = V.viDiagVeredicto([r('bueno', 'Bueno', 14, 90, 2.1), r('regular', 'Regular', 26, 50, 2), r('bajo', 'Bajo', 33, 40, 1.9), r('ligero', LIG, 16, 80, 2)], { clase: 'integrada', nombre: 'Intel(R) Iris(R) Xe Graphics' }, 145230);
  ok(vIris[0] === 'Para que vaya fluido usa Bajo (33 cuadros por segundo); Bueno va a 14.' && /^Dibuja con la gráfica integrada \(Intel\(R\) Iris\(R\) Xe Graphics\)\. Si tu laptop tiene una tarjeta NVIDIA o AMD, actívala con «Cómo activar la potente»/.test(vIris[1]) &&
     vIris[2] === 'Bajar la resolución y los efectos ayuda mucho (Regular: +86 %): el límite es la tarjeta gráfica, por los píxeles que dibuja.' && vIris.length === 3,
     '   el VEREDICTO en palabras simples: que calidad usar, que active la potente y por que (la tarjeta grafica: "' + vIris[2].slice(0, 60) + '…")');
  const vPz = V.viDiagVeredicto([r('bueno', 'Bueno', 18, 70, 2.1), r('regular', 'Regular', 19, 66, 2), r('bajo', 'Bajo', 22, 60, 1.9), r('ligero', LIG, 31, 40, 2)], { clase: 'dedicada' }, 145230);
  const vCpu = V.viDiagVeredicto([r('bueno', 'Bueno', 15, 70, 2.1), r('regular', 'Regular', 16, 66, 2), r('bajo', 'Bajo', 17, 60, 1.9), { id: 'ligero', t: LIG, fps: 0, p95: 0, js: 0, n: 0, nota: 'x' }], { clase: 'dedicada' }, 0);
  ok(/^Ocultar el mobiliario, los equipos y las instalaciones de los otros niveles ayuda \(\+72 %\): el límite es la cantidad de piezas del modelo \(145.230\)\.$/.test(vPz[1]) &&
     vCpu[0] === 'Ninguna calidad llega a fluido (24 cuadros por segundo): lo mejor fue Bajo, con 17.' && /^Ninguna calidad cambia mucho: el límite es el procesador o el navegador\./.test(vCpu[1]),
     '   …o la cantidad de piezas del modelo, o el procesador (y lo que se puede hacer)');
  const vIs = V.viDiagVeredicto([r('bueno', 'Bueno', 60, 18, 0.5)], { clase: 'integrada', nombre: 'Intel(R) UHD Graphics' }, 1);
  ok(vIs[0] === 'Tu equipo va sobrado: Bueno a 60 cuadros por segundo.' && vIs[1] === 'Dibuja con la gráfica integrada (Intel(R) UHD Graphics) y aun así va sobrado con este modelo. Si tu laptop tiene una tarjeta NVIDIA o AMD, actívala igual («Cómo activar la potente»): con modelos más pesados se nota.',
     '   con la integrada y aun asi sobrado, lo dice tal cual (y que con modelos mas pesados la potente se nota)');
  const vOk = V.viDiagVeredicto([r('bueno', 'Bueno', 58, 20, 1.2), r('regular', 'Regular', 60, 18, 1.2)], { clase: 'dedicada' }, 1), vTir = V.viDiagVeredicto([r('bueno', 'Bueno', 40, 160, 9.5), r('bajo', 'Bajo', 50, 24, 1.9)], null, 1);
  ok(JSON.stringify(vOk) === '["Tu equipo va sobrado: Bueno a 58 cuadros por segundo."]' && vTir.some(t => /^Hay tirones: en Bueno el 5 % más lento de los cuadros tarda 160 ms \(lo normal serían 25\)/.test(t)) && vTir.some(t => /^El cálculo del recorrido toma 9\.5 ms por cuadro/.test(t)) &&
     JSON.stringify(V.viDiagVeredicto([], null, 0)) === '["No se pudo medir: la prueba no llegó a dibujar cuadros con la calidad Bueno."]',
     '   si va sobrado lo dice en una linea; avisa de tirones y de un calculo lento; sin medida, no inventa');
  const interior = (c) => V.VI_DIAG_INTERIOR.test(c) && !V.VI_DIAG_ENVOLVENTE.test(c);
  ok(['Mobiliario', 'Equipos especializados', 'Equipo médico', 'Aparatos sanitarios', 'Luminarias', 'Tuberías', 'Uniones de tubería', 'Conductos', 'Bandejas de cables', 'Rociadores', 'Terminales de aire', 'Modelos genéricos', 'Equipos eléctricos', 'Dispositivos de alarma de incendios', 'Señalización', 'Furniture', 'Plumbing Fixtures'].every(interior) &&
     ['Muros', 'Suelos', 'Techos', 'Cubiertas', 'Puertas', 'Ventanas', 'Pilares estructurales', 'Armazón estructural', 'Escaleras', 'Barandillas', 'Muros cortina', 'Paneles de muro cortina', 'Habitaciones', 'Emplazamiento', 'Topografía', 'Walls', 'Doors'].every(c => !interior(c)),
     '   la ultima vuelta oculta de los OTROS niveles el contenido (mobiliario, equipos, instalaciones), nunca la envolvente (muros, losas, techos, puertas, ventanas)');

  console.log('--- 3. El servidor ---');
  const VFED = 'urn:adsk.wipprod:fs.file:vf.ITEMFED?version=7', IFED = 'urn:adsk.wipprod:dm.lineage:ITEMFED';
  const aps = http.createServer((req, res) => {
    req.resume(); req.on('end', () => {
      const u = decodeURIComponent(req.url.split('?')[0]);
      const j = (x, c) => { res.writeHead(c || 200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(x)); };
      if (u === '/project/v1/hubs') return j({ data: [{ type: 'hubs', id: 'b.h1', attributes: { name: 'GHEMET' } }], links: {} });
      if (u === '/project/v1/hubs/b.h1/projects') return j({ data: [{ type: 'projects', id: 'b.p1', attributes: { name: '100017-E.S. SECHURA' } }], links: {} });
      j({ errors: [{ detail: 'no existe en el APS de mentira' }] }, 404);
    });
  });
  await new Promise(r0 => aps.listen(0, '127.0.0.1', r0));
  const datos = fs.mkdtempSync(path.join(os.tmpdir(), 'v387-')), puerto = 40900 + Math.floor(Math.random() * 90);
  const env = Object.assign({}, process.env, { PORT: String(puerto), DATOS_DIR: datos, HORA_CIERRE: '24', HORA_APERTURA: '0', ADMIN_USER: 'admin', ADMIN_PASS: 'clave-de-prueba', APS_API_BASE: 'http://127.0.0.1:' + aps.address().port, PRUEBA_SESION: '1',
    VISOR_MAESTRO: 'MIEMBRO:ClaveMiembro123', VISITANTE_USUARIO: 'visita.prueba', VISITANTE_CLAVE: 'ClaveVisita123' });
  delete env.GH_TOKEN; delete env.GH_REPO;
  const envoltorio = path.join(process.cwd(), '_srv-prueba-v387.js');
  fs.writeFileSync(envoltorio, leer('server.js').replace("const API_BASE = 'https://developer.api.autodesk.com';", "const API_BASE = process.env.APS_API_BASE || 'https://developer.api.autodesk.com';"));
  const pr = cp.spawn(process.execPath, [envoltorio], { env, cwd: process.cwd() }); let log = ''; pr.stdout.on('data', t => { log += t; }); pr.stderr.on('data', t => { log += t; });
  const jarras = { A: '', B: '', V: '', N: '' };
  const pide = (m, rt, cuerpo, quien) => new Promise((res) => {
    const b = cuerpo == null ? null : Buffer.from(JSON.stringify(cuerpo)), q0 = quien || 'A';
    const q = http.request({ host: '127.0.0.1', port: puerto, path: rt, method: m, timeout: 20000, agent: false, headers: Object.assign({ Accept: 'application/json' }, jarras[q0] ? { Cookie: jarras[q0] } : {}, b ? { 'Content-Type': 'application/json', 'Content-Length': b.length } : {}) }, (x) => {
      const trozos = []; x.on('data', c => trozos.push(c)); x.on('end', () => { const buf = Buffer.concat(trozos), sc = x.headers['set-cookie']; if (sc && sc.length && q0 !== 'N') jarras[q0] = sc.map(c => c.split(';')[0]).join('; '); let j = null; try { j = JSON.parse(buf.toString('utf8')); } catch (e) {} res({ s: x.statusCode, j }); });
    });
    q.on('error', () => res({ s: 0 })); if (b) q.write(b); q.end();
  });
  let listo = false; for (let i = 0; i < 60 && !listo; i++) { await new Promise(r0 => setTimeout(r0, 500)); listo = (await pide('GET', '/acceso', null, 'N')).s === 200; }
  ok(listo, 'el servidor arranca'); if (!listo) console.log(log.slice(-1500));
  if (listo) {
    await pide('POST', '/api/acceso/admin', { usuario: 'admin', clave: 'clave-de-prueba' }, 'A');   // A: el administrador (Erick)
    await pide('POST', '/api/__prueba/sesion-autodesk', { token: 'tk-prueba', nombre: 'Erick', portal: true }, 'A');
    await pide('POST', '/api/acceso/entrar', { codigo: 'MIEMBRO', clave: 'ClaveMiembro123' }, 'B');   // B: otra persona del equipo
    await pide('POST', '/api/__prueba/sesion-autodesk', { token: 'tk-b', nombre: 'Ana Ruiz' }, 'B');
    await pide('POST', '/api/acceso/entrar', { codigo: 'visita.prueba', clave: 'ClaveVisita123', tipo: 'visitante' }, 'V');   // V: un visitante
    await pide('POST', '/api/__prueba/sesion-autodesk', { token: 'tk-v', nombre: 'Visitante' }, 'V');
    const g0 = await pide('GET', '/api/gpu', null, 'A');
    const b1 = await pide('POST', '/api/gpu', { renderer: GPU.iris, nombre: 'x', clase: 'dedicada', navegador: 'Chrome', so: 'Windows', pantalla: '1920x1080@1.25' }, 'B');
    const b2 = await pide('POST', '/api/gpu', { renderer: GPU.iris, navegador: 'Chrome', so: 'Windows', diag: { res: [{ t: 'Bueno', fps: 14.2, p95: 90, js: 2 }, { t: 'Regular', fps: 26, p95: 50, js: 2 }], veredicto: 'Para que vaya fluido usa Regular.', modelo: 'X.nwd' } }, 'B');
    const b3 = await pide('POST', '/api/gpu', { renderer: GPU.iris, navegador: 'Chrome', so: 'Windows' }, 'B');
    const a1 = await pide('POST', '/api/gpu', { renderer: GPU.rtx, navegador: 'Edge', so: 'Windows' }, 'A');
    ok(g0.s === 200 && JSON.stringify(g0.j) === '{"usuarios":[]}' && b1.s === 200 && (b1.j || {}).clase === 'integrada' && b2.s === 200 && b3.s === 200 && a1.s === 200 && (a1.j || {}).clase === 'dedicada',
       'cada visor anota su tarjeta (Ana: la integrada, con su prueba de fluidez; Erick: la RTX)');
    const vis = await pide('POST', '/api/gpu', { renderer: GPU.iris }, 'V'), nadie = await pide('POST', '/api/gpu', { renderer: GPU.iris }, 'N'), mal = await pide('POST', '/api/gpu', { nombre: 'sin tarjeta' }, 'B');
    const gB = await pide('GET', '/api/gpu', null, 'B'), gV = await pide('GET', '/api/gpu', null, 'V'), gN = await pide('GET', '/api/gpu', null, 'N');
    ok(vis.s === 403 && nadie.s === 401 && mal.s === 400, '   un VISITANTE no anota; sin sesion, nada; sin tarjeta, no se anota (' + [vis.s, nadie.s, mal.s].join(', ') + ')');
    ok(gB.s === 403 && (gB.j || {}).error === 'solo-admin' && gV.s === 403 && gN.s === 401, '   la LISTA es solo del administrador: ni Ana ni un visitante la ven (' + [gB.s, gV.s, gN.s].join(', ') + ')');
    const gA = await pide('GET', '/api/gpu', null, 'A'), us = (gA.j || {}).usuarios || [], ana = us.find(u => u.nombre === 'Ana Ruiz') || {}, eri = us.find(u => u.nombre === 'Erick') || {}, ea = (ana.equipos || [])[0] || {};
    ok(gA.s === 200 && us.length === 2 && us[0].nombre === 'Erick' && (ana.equipos || []).length === 1 && ea.clase === 'integrada' && ea.nombre === 'Intel(R) Iris(R) Xe Graphics' && ea.veces === 2 && ea.diag && ea.diag.res.length === 2 && ea.diag.veredicto === 'Para que vaya fluido usa Regular.' && ea.pantalla === '1920x1080@1.25' &&
       ((eri.equipos || [])[0] || {}).clase === 'dedicada' && ea.firma === undefined,
       'el administrador ve a cada persona con su tarjeta, su estado, cuantas veces abrio el visor y su ultima prueba de fluidez (el mas reciente primero)');
    let disco = {}; try { disco = JSON.parse(fs.readFileSync(path.join(datos, 'gpu-equipo.json'), 'utf8')); } catch (e) {}
    ok(Object.keys(disco).length === 2 && Object.values(disco).every(u => Array.isArray(u.equipos)), '   en el disco del servidor (gpu-equipo.json, con respaldo en GitHub)');
  }

  console.log('--- 4. El visor REAL ---');
  const tres = threeMin();
  if (!tres) { console.log('FALTA three.js r71 para la biblioteca de mentira (sin red a npm)'); fallos++; }
  let R = null;
  const SALIDA = process.env.V387_CAPTURAS || '';
  if (listo && tres) {
    const libRuta = path.join(datos, 'viewer3D.min.js'); fs.writeFileSync(libRuta, tres + '\n;\n' + VISOR_FALSO);
    const sesion = JSON.stringify({ project: '100017-E.S. SECHURA', docs: [{ id: IFED, name: '100017-CNSG001-131-ZZ-MD-BM-100001.nwd', urn: b64(VFED), project: '100017-E.S. SECHURA', proj: 'b.p1' }],
      nav: { hub: 'b.h1', project: 'b.p1', projectName: '100017-E.S. SECHURA' } });
    const conf = { B: 'http://127.0.0.1:' + puerto, LIB: libRuta, SES: sesion, TRABAJADOR: path.join(process.cwd(), 'public', 'vendor', 'pdf.worker.min.js'), CAP: SALIDA, GPU, REG: reg };
    fs.writeFileSync(path.join(datos, 'conf.json'), JSON.stringify(conf));
    fs.writeFileSync(path.join(datos, 'v.py'), String.raw`from playwright.sync_api import sync_playwright
import json,sys,time
C=json.load(open(sys.argv[1])); B=C["B"]; LIB=open(C["LIB"]).read(); CAP=C.get("CAP") or ""; G=C["GPU"]
R={"err":[],"consola":[]}
def espera(pg, js, ms):
  t0=time.time()
  while time.time()-t0 < ms/1000.0:
    try:
      if pg.evaluate(js): return round(time.time()-t0, 2)
    except Exception: pass
    pg.wait_for_timeout(100)
  return None
def foto(pg, nombre):
  if CAP:
    try: pg.screenshot(path=CAP+"/"+nombre)
    except Exception as x: R["err"].append("foto: "+str(x)[:120])
PRUEBA_GPU=r"""(g) => { if (g) localStorage.setItem('prueba.gpu', JSON.stringify({ renderer: g, navegador: 'Chrome', plataforma: 'Windows' })); else localStorage.removeItem('prueba.gpu'); }"""
AVISO=r"""() => { const w = document.getElementById('gpuAviso'), T = (x) => (x && x.innerText || '').replace(/\s+/g, ' ').trim(), r = w ? w.getBoundingClientRect() : null;
  return w ? { vis: !w.classList.contains('hidden'), tit: T(w.querySelector('.gpu-cab b')), txt: T(w.querySelector('.gpu-cuerpo')), botones: [...w.querySelectorAll('[data-gpu]')].map(b => b.getAttribute('data-gpu') + ':' + T(b)),
    manual: !!w.querySelector('.gpu-otra') && !w.querySelector('.gpu-otra').classList.contains('hidden'), hecho: w.querySelector('.gpu-hecho') ? T(w.querySelector('.gpu-hecho')) : null, hechoVis: !!w.querySelector('.gpu-hecho:not(.hidden)'),
    flotante: w.dataset.flotante || '', resize: getComputedStyle(w).resize, z: +getComputedStyle(w).zIndex, rect: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)] } : null; }"""
ESTADO=r"""() => { const z = document.getElementById('gpuEstado'), I = window.__vbimGpu && window.__vbimGpu.info, ls = (k) => localStorage.getItem(k);
  return { estado: z ? z.innerText.replace(/\s+/g, ' ').trim() : null, previo: z && z.previousElementSibling ? (z.previousElementSibling.querySelector('#imgRueda') ? 'imgRueda' : z.previousElementSibling.id) : null,
    info: I ? { renderer: I.renderer, nombre: I.nombre, clase: I.clase, navegador: I.navegador, so: I.so } : null, decision: window.__vbimGpu ? window.__vbimGpu.decision || null : null,
    ls: { ultimo: ls('vbim.gpu.ultimo'), sinOtra: ls('vbim.gpu.sinOtra'), despues: ls('vbim.gpu.despues'), config: ls('vbim.gpu.config') }, ahora: Date.now(),
    listo: document.getElementById('gpuListo') ? { vis: !document.getElementById('gpuListo').classList.contains('hidden'), txt: document.getElementById('gpuListo').innerText.replace(/\s+/g, ' ').trim() } : null,
    boton: document.getElementById('btnGpuEquipo') ? { txt: document.getElementById('btnGpuEquipo').innerText, trasSolic: document.getElementById('btnGpuEquipo').previousElementSibling === document.getElementById('btnSolic') } : null,
    diagImagen: !!document.getElementById('btnDiagImagen'), admin: typeof ES_ADMIN !== 'undefined' && ES_ADMIN, webdriver: !!navigator.webdriver }; }"""
EQUIPO=r"""() => { const w = document.getElementById('gpuEquipo'), T = (x) => (x && x.innerText || '').replace(/\s+/g, ' ').trim();
  return w ? { vis: !w.classList.contains('hidden'), chips: [...w.querySelectorAll('[data-gq-filtro]')].map(b => T(b) + (b.classList.contains('on') ? '*' : '')), cab: [...w.querySelectorAll('th')].map(T),
    filas: [...w.querySelectorAll('tbody tr')].map(tr => [...tr.children].map(T)), pie: T(w.querySelector('.gpu-pie')), flotante: w.dataset.flotante || '', resize: getComputedStyle(w).resize } : null; }"""
DIAGW=r"""() => { const w = document.getElementById('viDiag'), T = (x) => (x && x.innerText || '').replace(/\s+/g, ' ').trim(), V = __inmersivo.INM, r = w.getBoundingClientRect();
  return { vis: !w.classList.contains('hidden'), cab: T(w.querySelector('.vi-va-cab')), filas: [...w.querySelectorAll('.vi-dg-tabla tr')].map(tr => [T(tr.children[0]), T(tr.children[1])]), botones: [...w.querySelectorAll('[data-vi]')].map(b => b.getAttribute('data-vi') + ':' + T(b)),
    res: [...w.querySelectorAll('.vi-dg-res tbody tr')].map(tr => [...tr.children].map(T)), ver: [...w.querySelectorAll('.vi-dg-ver p')].map(T), prog: T(w.querySelector('.vi-dg-prog')), org: T(w.querySelector('.vi-va-org')), pie: T(w.querySelector('.vi-va-pie')),
    flotante: w.dataset.flotante || '', resize: getComputedStyle(w).resize, rect: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)], panel: V.panel, menu: V.menu, lock: !!document.pointerLockElement, clic: document.querySelector('#viHud .vi-clic').innerText }; }"""
# lo que oculta la vuelta "sin interiores", contra el indice del visor: su categoria y su nivel, y si quedo visible algo de eso o se oculto algo mas
OCULTA=r"""() => { const D = __inmersivo.INM.diag, ids = []; if (D && D.ocultos) for (const [mi, l] of D.ocultos.porMi) for (const id of l) ids.push(id);
  const cat = new Map(), niv = new Map(), aqui = __inmersivo.INM.nivel, dentro = /^(Mobiliario|Equipo médico|Equipos especializados|Modelos genéricos)$/;
  for (const [v, ks] of props.byParam.get(CANON_PREFIX + 'Categoria')) for (const k of ks) cat.set(k, String(v));
  for (const [v, ks] of props.byParam.get(CANON_PREFIX + 'Nivel')) for (const k of ks) niv.set(k, String(v));
  const set = new Set(ids); let quedan = 0, envolvente = 0;
  for (const [k, c] of cat) { const id = decId(k), n = niv.get(k) || ''; if (decMi(k) !== 0 || !n) continue;
    if (dentro.test(c) && n !== aqui && !set.has(id) && viewer.isNodeVisible(id)) quedan++;
    if (!dentro.test(c) && set.has(id)) envolvente++; }
  return { ids, nombres: ids.map(id => models[0].getInstanceTree().getNodeName(id)), cats: [...new Set(ids.map(id => cat.get(encId(0, id))))].sort(), niveles: [...new Set(ids.map(id => niv.get(encId(0, id))))].sort(),
    visibles: ids.filter(id => viewer.isNodeVisible(id)).length, quedan, envolvente, aqui, murosOtros: [...cat].filter(([k, c]) => c === 'Muros' && (niv.get(k) || aqui) !== aqui).length, ocultos: viewer.getHiddenNodes().length }; }"""
GRAF=r"""() => { const V = __inmersivo.INM, G = V.graf; return { modo: G.modo, nivel: G.nivel, yaw: V.e.yaw, pitch: V.e.pitch, x: V.e.x, y: V.e.y, z: V.e.z, ocultos: viewer.getHiddenNodes().length, diag: !!V.diag, aviso: document.querySelector('#viHud .vi-aviso').innerText, nivelHud: document.querySelector('#viHud .vi-nivel').innerText }; }"""
with sync_playwright() as p:
  b=p.chromium.launch(); ctx=b.new_context(viewport={"width":1280,"height":720}, accept_downloads=True)
  ctx.add_init_script("window.__visorFalsoOpciones = { edificio: true, mobiliario: true, progresivo: true, proyecta: true, pma: true, equipos: true }; try { const g = localStorage.getItem('prueba.gpu'); if (g) window.__vbimGpuPrueba = JSON.parse(g); } catch (e) {}")
  ctx.route("**/lmv/**", lambda rt: rt.fulfill(status=200, content_type=("text/css" if rt.request.url.endswith(".css") else "application/javascript"), body=("" if rt.request.url.endswith(".css") else LIB)))
  TRAB=open(C["TRABAJADOR"]).read()
  ctx.route("https://cdnjs.cloudflare.com/**", lambda rt: rt.fulfill(status=200, content_type="application/javascript", body=(TRAB if rt.request.url.endswith("/pdf.js/3.11.174/pdf.worker.min.js") else "/* sin red */")))
  ctx.route("**/api/contenido/**", lambda rt: rt.fulfill(status=200, content_type="application/json", body='{"fichas":{}}'))
  ctx.route("**/api/habla", lambda rt: rt.fulfill(status=200, content_type="application/json", body='{"audio":"","mime":"audio/wav"}'))
  ctx.request.post(B+"/api/acceso/admin", data={"usuario":"admin","clave":"clave-de-prueba"})
  ctx.request.post(B+"/api/__prueba/sesion-autodesk", data={"token":"tk-prueba","nombre":"Erick","portal":True})
  try: ctx.grant_permissions(["clipboard-read","clipboard-write"], origin=B)
  except Exception as x: R["err"].append("permisos: "+str(x)[:100])
  pg=ctx.new_page()
  POSTS=[]
  pg.on("request", lambda q: POSTS.append(json.loads(q.post_data or "{}")) if q.url.endswith("/api/gpu") and q.method == "POST" else None)
  pg.on("pageerror", lambda x: R["err"].append(str(x)[:300]))
  pg.on("dialog", lambda d: d.accept())
  pg.on("console", lambda m: R["consola"].append(m.text[:200]) if m.type in ("error","warning") else None)
  def abre(espera_indice):
    pg.goto(B+"/acceso"); pg.evaluate("s => localStorage.setItem('visor_session', s)", C["SES"])
    pg.goto(B+"/?entrar=1&interfaz=nueva")
    if espera_indice: return espera(pg, "() => typeof props !== 'undefined' && props.byParam && props.byParam.get(CANON_PREFIX + 'Nivel') && !indiceEnMarcha && models.length > 0 && typeof allRooms !== 'undefined' && allRooms.length >= 4", 90000)
    t=espera(pg, "() => window.__vbimGpu && window.__vbimGpu.info", 25000); pg.wait_for_timeout(500); return t
  try:
    # ---------------- a) un navegador automatizado (las pruebas de siempre): ni aviso ni anota ----------------
    pg.goto(B+"/acceso"); pg.evaluate("() => { localStorage.clear(); }")
    R["tIndice"]=abre(True)
    pg.wait_for_timeout(2500)
    R["auto"]=pg.evaluate(ESTADO); R["auto"]["aviso"]=pg.evaluate(AVISO); R["auto"]["posts"]=len(POSTS)
    R["pp"]=pg.evaluate("() => { const a = viewer.canvas.getContext('webgl') || viewer.canvas.getContext('experimental-webgl'); const c = document.createElement('canvas').getContext('webgl', { powerPreference: 'low-power' }); const d = document.createElement('canvas').getContext('webgl2'); return [a && a.getContextAttributes().powerPreference, c && c.getContextAttributes().powerPreference, d && d.getContextAttributes().powerPreference]; }")
    # ---------------- b) con la INTEGRADA (Intel Iris Xe en Windows): el aviso ----------------
    pg.evaluate(PRUEBA_GPU, G["iris"])
    R["tIris"]=abre(False)
    espera(pg, "() => document.getElementById('gpuAviso') && !document.getElementById('gpuAviso').classList.contains('hidden')", 8000)
    R["iris"]=pg.evaluate(ESTADO); R["iris"]["aviso"]=pg.evaluate(AVISO)
    espera(pg, "() => false", 600)
    R["iris"]["posts"]=[x.get("renderer") for x in POSTS]
    foto(pg, "v1.386-aviso-tarjeta.png")
    pg.click('#gpuAviso [data-gpu="otra"]'); pg.wait_for_timeout(200)   # (v1.387: el .reg, como "otra forma")
    R["manual"]=pg.evaluate(AVISO)
    with pg.expect_download() as dl:
      pg.click('#gpuAviso [data-gpu="config"]')
    d=dl.value; R["descarga"]={"nombre": d.suggested_filename}
    try:
      cuerpo=open(d.path(),"rb").read(); R["descarga"]["bom"]=list(cuerpo[:2]); R["descarga"]["texto"]=cuerpo[2:].decode("utf-16-le"); R["descarga"]["n"]=len(cuerpo)
    except Exception as x: R["descarga"]["error"]=str(x)[:200]
    pg.wait_for_timeout(300)
    R["config"]=pg.evaluate(AVISO); R["config"]["ls"]=pg.evaluate(ESTADO)["ls"]
    # ---------------- c) vuelve a abrir el visor, todavia con la integrada: "todavia"; "Recordarmelo manana" ----------------
    R["tTodavia"]=abre(False)
    espera(pg, "() => document.getElementById('gpuAviso') && !document.getElementById('gpuAviso').classList.contains('hidden')", 8000)
    R["todavia"]=pg.evaluate(AVISO); R["todavia"]["dec"]=pg.evaluate(ESTADO)["decision"]
    pg.click('#gpuAviso [data-gpu="despues"]'); pg.wait_for_timeout(200)
    R["despues"]=pg.evaluate(ESTADO); R["despues"]["aviso"]=pg.evaluate(AVISO)
    abre(False); pg.wait_for_timeout(800)
    R["manana"]=pg.evaluate(ESTADO); R["manana"]["aviso"]=pg.evaluate(AVISO)
    # ---------------- d) "No tengo otra tarjeta" ----------------
    pg.evaluate("() => localStorage.removeItem('vbim.gpu.despues')")
    abre(False); espera(pg, "() => document.getElementById('gpuAviso') && !document.getElementById('gpuAviso').classList.contains('hidden')", 8000)
    pg.click('#gpuAviso [data-gpu="sinotra"]'); pg.wait_for_timeout(200)
    abre(False); pg.wait_for_timeout(800)
    R["sinotra"]=pg.evaluate(ESTADO); R["sinotra"]["aviso"]=pg.evaluate(AVISO)
    # ---------------- e) vuelve con la RTX 3050: "Listo" ----------------
    pg.evaluate("() => localStorage.setItem('vbim.gpu.config', String(Date.now()))")
    pg.evaluate(PRUEBA_GPU, G["rtx"])
    abre(False); espera(pg, "() => document.getElementById('gpuListo') && !document.getElementById('gpuListo').classList.contains('hidden')", 8000)
    R["rtx"]=pg.evaluate(ESTADO); R["rtx"]["aviso"]=pg.evaluate(AVISO)
    foto(pg, "v1.386-listo.png")
    # ---------------- f) sin aceleracion (dibujo por software) ----------------
    pg.evaluate(PRUEBA_GPU, G["basica"])
    abre(False); espera(pg, "() => document.getElementById('gpuAviso') && !document.getElementById('gpuAviso').classList.contains('hidden')", 8000)
    R["soft"]=pg.evaluate(ESTADO); R["soft"]["aviso"]=pg.evaluate(AVISO)
    # ---------------- g) el administrador: "Tarjetas graficas" ----------------
    pg.evaluate(PRUEBA_GPU, G["iris"]); pg.evaluate("() => { localStorage.removeItem('vbim.gpu.sinOtra'); localStorage.removeItem('vbim.gpu.config'); }")
    R["tIndice2"]=abre(True)
    espera(pg, "() => document.getElementById('gpuAviso') && !document.getElementById('gpuAviso').classList.contains('hidden')", 8000)
    pg.click('#gpuAviso [data-gpu="x"]'); pg.wait_for_timeout(200)
    R["cerrado"]=pg.evaluate(AVISO)
    pg.evaluate("() => document.getElementById('btnGpuEquipo').click()")
    espera(pg, "() => document.querySelector('#gpuEquipo tbody tr')", 8000)
    R["equipo"]=pg.evaluate(EQUIPO)
    foto(pg, "v1.386-tarjetas-del-equipo.png")
    pg.click('#gpuEquipo [data-gq-filtro="integrada"]'); pg.wait_for_timeout(200)
    R["equipoInt"]=pg.evaluate(EQUIPO)
    pg.click('#gpuEquipo [data-gq-filtro=""]'); pg.wait_for_timeout(100)
    pg.click('#gpuEquipo [data-gq="x"]'); pg.wait_for_timeout(100)
    R["equipoX"]=pg.evaluate(EQUIPO)
    # ---------------- h) el modo inmersivo: Pausa > "Diagnostico de fluidez" ----------------
    pg.evaluate("() => { localStorage.setItem('visor-inmersivo-graficos', JSON.stringify({ modo: 'auto', det: {} })); ['visor-inmersivo-pregunta-planos', 'visor-inmersivo-voz', 'vbim.asis.voz', 'visor-inmersivo-diresa'].forEach(k => localStorage.removeItem(k)); localStorage.setItem('visor-inmersivo-pregunta-planos', 'no'); }")
    pg.click("#btnInmersivo")
    R["tJuego"]=espera(pg, "() => __inmersivo.INM.fase === 'juego'", 30000)
    pg.wait_for_timeout(1200)
    pg.evaluate("() => { __inmersivo.VI_DIAG.seg = 1.5; __inmersivo.VI_DIAG.asienta = 350; }")
    pg.evaluate("() => __inmersivo.viMenu(true)"); pg.wait_for_timeout(250)
    R["menu"]=pg.evaluate("() => ({ botones: [...document.querySelectorAll('#viMenu button[data-vi]')].map(b => b.innerText.trim()), info: document.querySelector('#viMenu .vi-menu-info').innerText })")
    pg.click('#viMenu button[data-vi="diag"]'); pg.wait_for_timeout(400)
    R["ventana"]=pg.evaluate(DIAGW)
    pg.click('#viDiag [data-vi="diag-gpu"]'); pg.wait_for_timeout(300)
    R["desdeDiag"]=pg.evaluate(AVISO)
    pg.click('#gpuAviso [data-gpu="x"]'); pg.wait_for_timeout(150)
    R["antes"]=pg.evaluate(GRAF)
    n0=len(POSTS)
    pg.click('#viDiag [data-vi="diag-prueba"]'); pg.wait_for_timeout(150)
    R["durante"]=pg.evaluate(DIAGW); R["durante"]["graf"]=pg.evaluate(GRAF)
    foto(pg, "v1.386-diagnostico-probando.png")
    pg.keyboard.down("w"); pg.wait_for_timeout(400); pg.keyboard.up("w")
    yaws=[]; niveles=[]
    t0=time.time()
    while time.time()-t0 < 30:
      s=pg.evaluate("() => { const V = __inmersivo.INM; return V.diag ? [V.e.yaw, V.graf.nivel, V.diag.actual && V.diag.actual.id, V.diag.gira] : null; }")
      if not s: break
      yaws.append(round(s[0],3)); niveles.append(s[1]+":"+str(s[2])+":"+str(s[3]))
      pg.wait_for_timeout(120)
    R["yaws"]=yaws; R["niveles"]=sorted(set(niveles))
    pg.wait_for_timeout(500)
    R["despuesP"]=pg.evaluate(GRAF); R["fin"]=pg.evaluate(DIAGW)
    R["dichoDiag"]=pg.evaluate("() => (__inmersivo.INM.dichos || []).slice(-1)[0] || ''")
    espera(pg, "() => __inmersivo.INM.diagRes && __inmersivo.INM.diagRes.anotado != null", 5000)
    R["diagRes"]=pg.evaluate("() => { const D = __inmersivo.INM.diagRes; return D ? { res: D.res, lineas: D.lineas, ocultos: D.ocultos, anotado: D.anotado } : null; }")
    R["postsDiag"]=POSTS[n0:]
    foto(pg, "v1.386-diagnostico.png")
    pg.click('#viDiag [data-vi="diag-copia"]'); pg.wait_for_timeout(400)
    R["copia"]=pg.evaluate("() => __inmersivo.INM.diagCopiado || ''")
    try: R["portapapeles"]=pg.evaluate("() => navigator.clipboard.readText()")
    except Exception as x: R["portapapeles"]="ERROR "+str(x)[:120]
    # ---------------- i) en el segundo nivel: la ultima vuelta oculta el mobiliario del primero (y lo devuelve) ----------------
    pg.click('#viDiag [data-vi="diag-x"]'); pg.wait_for_timeout(200)
    pg.evaluate("() => { const r = __inmersivo.viAmbientes().map(a => a.r).find(x => x.num === '201'); return !!r && __inmersivo.viTransporta(r); }")
    R["tN2"]=espera(pg, "() => __inmersivo.INM.nivel === 'Segundo Nivel' && __inmersivo.INM.amb && __inmersivo.INM.amb.num === '201'", 10000)
    pg.wait_for_timeout(1500)
    pg.evaluate("() => __inmersivo.viDiagAbre()"); pg.wait_for_timeout(200)
    R["antes2"]=pg.evaluate(GRAF)
    pg.click('#viDiag [data-vi="diag-prueba"]')
    R["tLigero"]=espera(pg, "() => { const D = __inmersivo.INM.diag; return D && D.actual && D.actual.id === 'ligero' && D.gira; }", 30000)
    R["ligero"]=pg.evaluate(OCULTA)
    espera(pg, "() => !__inmersivo.INM.diag", 20000)
    pg.wait_for_timeout(400)
    R["despues2"]=pg.evaluate(GRAF); R["fin2"]=pg.evaluate(DIAGW)
    R["res2"]=pg.evaluate("() => { const D = __inmersivo.INM.diagRes; return D ? { res: D.res, ocultos: D.ocultos } : null; }")
    R["vuelven"]=pg.evaluate("(ids) => ids.filter(id => viewer.isNodeVisible(id)).length", R["ligero"]["ids"])
    # ---------------- j) Esc cancela la prueba; Esc otra vez cierra la ventana ----------------
    pg.click('#viDiag [data-vi="diag-prueba"]')
    espera(pg, "() => __inmersivo.INM.diag && __inmersivo.INM.diag.gira", 8000)
    pg.keyboard.press("Escape"); pg.wait_for_timeout(250)
    R["cancelada"]=pg.evaluate(GRAF); R["cancelada"]["w"]=pg.evaluate(DIAGW)
    pg.keyboard.press("Escape"); pg.wait_for_timeout(250)
    R["escCierra"]=pg.evaluate(DIAGW)
    # ---------------- k) salir del modo en plena vuelta "sin interiores": todo vuelve a verse ----------------
    pg.evaluate("() => __inmersivo.viDiagAbre()"); pg.wait_for_timeout(150)
    pg.click('#viDiag [data-vi="diag-prueba"]')
    espera(pg, "() => { const D = __inmersivo.INM.diag; return D && D.actual && D.actual.id === 'ligero' && D.gira; }", 30000)
    R["salirOcultos"]=pg.evaluate("(ids) => ids.filter(id => !viewer.isNodeVisible(id)).length", R["ligero"]["ids"])
    pg.evaluate("() => __inmersivo.viSale()"); pg.wait_for_timeout(500)
    R["salida"]=pg.evaluate("(ids) => ({ activo: __inmersivo.INM.activo, diag: __inmersivo.INM.diag, visibles: ids.filter(id => viewer.isNodeVisible(id)).length, hud: !!document.getElementById('viHud') })", R["ligero"]["ids"])
    R["posts"]=len(POSTS)
  except Exception as x:
    R["excepcion"]=str(x)[:600]
    try: R["estado"]=pg.evaluate("() => ({ fase: __inmersivo.INM.fase, panel: __inmersivo.INM.panel, menu: __inmersivo.INM.menu, diag: !!__inmersivo.INM.diag })")
    except Exception: pass
  # ---------------- l) Ana (del equipo, no administradora) ----------------
  try:
    ctx2=b.new_context(viewport={"width":1280,"height":720})
    ctx2.add_init_script("window.__visorFalsoOpciones = { edificio: true }; try { const g = localStorage.getItem('prueba.gpu'); if (g) window.__vbimGpuPrueba = JSON.parse(g); } catch (e) {}")
    ctx2.route("**/lmv/**", lambda rt: rt.fulfill(status=200, content_type=("text/css" if rt.request.url.endswith(".css") else "application/javascript"), body=("" if rt.request.url.endswith(".css") else LIB)))
    ctx2.route("https://cdnjs.cloudflare.com/**", lambda rt: rt.fulfill(status=200, content_type="application/javascript", body="/* sin red */"))
    ctx2.route("**/api/contenido/**", lambda rt: rt.fulfill(status=200, content_type="application/json", body='{"fichas":{}}'))
    ctx2.request.post(B+"/api/acceso/entrar", data={"codigo":"MIEMBRO","clave":"ClaveMiembro123"})
    ctx2.request.post(B+"/api/__prueba/sesion-autodesk", data={"token":"tk-b2","nombre":"Ana Ruiz"})
    pa=ctx2.new_page()
    P2=[]
    pa.on("request", lambda q: P2.append(q.post_data or "") if q.url.endswith("/api/gpu") and q.method == "POST" else None)
    pa.on("pageerror", lambda x: R["err"].append("Ana: "+str(x)[:300]))
    pa.goto(B+"/acceso"); pa.evaluate("s => localStorage.setItem('visor_session', s)", C["SES"])
    pa.evaluate(PRUEBA_GPU, G["uhd"])
    pa.goto(B+"/?entrar=1&interfaz=nueva")
    espera(pa, "() => window.__vbimGpu && window.__vbimGpu.info && document.getElementById('gpuAviso')", 25000)
    pa.wait_for_timeout(800)
    R["ana"]=pa.evaluate(ESTADO); R["ana"]["aviso"]=pa.evaluate(AVISO); R["ana"]["posts"]=len(P2)
    R["anaGet"]=pa.evaluate("() => fetch('/api/gpu', { credentials: 'same-origin' }).then(r => r.status)")
    ctx2.close()
  except Exception as x:
    R["excepcionAna"]=str(x)[:400]
  b.close()
print(json.dumps(R, default=str))
`);
    const corre = (args, ms) => new Promise((res) => { const h = cp.spawn('python3', args); let o = '', e2 = ''; h.stdout.on('data', t => { o += t; }); h.stderr.on('data', t => { e2 += t; }); const t = setTimeout(() => { h.kill(); }, ms); h.on('close', () => { clearTimeout(t); res({ o, e: e2 }); }); });
    const sal = await corre([path.join(datos, 'v.py'), path.join(datos, 'conf.json')], 900000);
    try { R = JSON.parse(sal.o.trim().split('\n').pop()); } catch (e) { console.log(sal.o.slice(-1500) + sal.e.slice(-3000)); }
  }
  if (R) {
    if (process.env.V387_DEBUG) console.log(JSON.stringify(R, null, 1).slice(0, 60000));
    ok(R.tIndice != null, 'el visor abre el federado (el edificio de dos niveles con su mobiliario) y arma su indice');
    if (R.excepcion) ok(false, 'la prueba en el navegador se corto: ' + R.excepcion.slice(0, 300) + ' ' + JSON.stringify(R.estado || {}).slice(0, 300));
    console.log('   a) Pedir la potente y leer con cual dibuja');
    const Au = R.auto || {}, I0 = Au.info || {};
    ok(JSON.stringify(R.pp) === '["high-performance","low-power","high-performance"]', 'el dibujo del visor (y cualquier WebGL de la pagina) se crea pidiendo la tarjeta de ALTO RENDIMIENTO; quien pide "low-power" lo conserva (' + JSON.stringify(R.pp) + ')');
    ok(Au.webdriver === true && I0.renderer && I0.nombre && Au.aviso === null && Au.posts === 0 && Au.decision === null, '   en un navegador automatizado lee la tarjeta ("' + I0.nombre + '") pero no avisa ni anota (las baterias de siempre no se enteran)');
    ok(Au.estado === ('Tarjeta gráfica: ' + I0.nombre + ' ' + ({ software: '(sin aceleración) · cómo arreglarlo', integrada: '(integrada) · cómo activar la potente', dedicada: '✓', apple: '✓' }[I0.clase] || '')).trim() && Au.previo === 'imgRueda',
       '   en Modelos en proyecto › IMAGEN, bajo "Rueda estilo Navisworks": "' + Au.estado + '"');
    console.log('   b) Con la integrada: el aviso, sus pasos y el .reg (otra forma)');
    const Ir = R.iris || {}, Av = Ir.aviso || {};
    ok(R.tIris != null && Av.vis && Av.tit === 'Tu visor no está usando la tarjeta gráfica potente' && /^Está dibujando con Intel\(R\) Iris\(R\) Xe Graphics, la gráfica integrada \(la que ahorra batería\)\. Si tu laptop tiene una tarjeta NVIDIA o AMD \(por ejemplo una RTX 3050\), el visor y el modo inmersivo irán mucho más fluidos con ella\./.test(Av.txt || '') &&
       (Ir.decision || {}).aviso === 'integrada',
       'al abrir el visor con la Intel Iris Xe: "' + Av.tit + '" (' + (Av.txt || '').slice(0, 70) + '…)');
    ok(JSON.stringify(Av.botones) === '["x:×","ajustes:Abrir la configuración de gráficos","copia:Copiar la ruta de Chrome","otra:Otra forma: un archivo que lo configura solo (.reg)","config:Descargar el archivo .reg","sinotra:No tengo otra tarjeta","despues:Recordármelo mañana"]' &&
       /Pulsa Abrir la configuración de gráficos \(si Chrome pregunta si abrir Configuración, acepta\)\..*Cierra todas las ventanas de Chrome y vuelve a abrir el visor\. Te confirmaré si funcionó\./.test(Av.txt || ''),
       '   con los pasos y sus botones: ' + (Av.botones || []).map(x => x.split(':')[1]).join(' · '));
    ok(/El visor anota el nombre de la tarjeta gráfica con la que dibuja \(nada más\) para que el administrador sepa quién necesita configurarla\.$/.test(Av.txt || '') && Av.flotante === '1' && Av.resize === 'both' && Av.z >= 9800 && Av.rect[0] > 700,
       '   transparente (dice lo que anota), abajo a la derecha, y se mueve y se agranda (' + (Av.rect || []).join(', ') + ')');
    ok(Ir.estado === 'Tarjeta gráfica: Intel(R) Iris(R) Xe Graphics (integrada) · cómo activar la potente' && JSON.stringify(Ir.posts) === JSON.stringify([GPU.iris]), '   y lo anota en el servidor (una vez por sesion): ' + JSON.stringify(Ir.posts || []).slice(0, 90));
    const Mn = R.manual || {}, Ds = R.descarga || {}, Cf = R.config || {};
    ok(Mn.manual && /En Windows 11, «Control inteligente de aplicaciones» bloquea este tipo de archivo: si te sale ese aviso, es normal; usa los pasos de arriba \(no desactives esa protección\)\./.test(Mn.txt || ''), '"Otra forma": el .reg, avisando que Windows 11 («Control inteligente de aplicaciones») lo bloquea');
    ok(Ds.nombre === 'visor-anin-tarjeta-grafica.reg' && JSON.stringify(Ds.bom) === '[255,254]' && Ds.texto === REG_ESPERADO() && Ds.n === 2 + REG_ESPERADO().length * 2,
       'el .reg se DESCARGA de verdad «' + Ds.nombre + '» (' + Ds.n + ' bytes, UTF-16 con su marca): el mismo .reg de la unidad');
    ok(Cf.hechoVis && /^Descargado\. Ábrelo desde Descargas \(doble clic\), acepta los avisos de Windows y luego cierra todas las ventanas del navegador\. Si Windows lo bloquea \(«Control inteligente de aplicaciones»\), usa Abrir la configuración de gráficos\./.test(Cf.hecho || '') && +((Cf.ls || {}).config) > 0, '   y explica que sigue: "' + (Cf.hecho || '').slice(0, 80) + '…"');
    console.log('   c) Las veces siguientes');
    const Td = R.todavia || {}, Dp = R.despues || {}, Mñ = R.manana || {}, So = R.sinotra || {};
    ok(Td.vis && Td.tit === 'El visor todavía usa la gráfica integrada' && /¿Cerraste el navegador por completo/.test(Td.txt || '') && (Td.dec || {}).aviso === 'todavia', 'si vuelve a abrir el visor y sigue con la integrada: "' + Td.tit + '" (¿cerraste el navegador por completo?)');
    ok((Dp.aviso || {}).vis === false && +(Dp.ls || {}).despues > Dp.ahora + 19 * 3600e3 && (Mñ.decision || {}).aviso === null && (Mñ.aviso === null || Mñ.aviso.vis === false), '   "Recordármelo mañana": no vuelve a salir hasta dentro de 20 horas');
    ok((So.ls || {}).sinOtra === GPU.iris && (So.decision || {}).aviso === null && (So.aviso === null || So.aviso.vis === false), '   "No tengo otra tarjeta": no vuelve a salir con esa tarjeta');
    const Rx = R.rtx || {}, Sf = R.soft || {};
    ok(Rx.listo && Rx.listo.vis && Rx.listo.txt === 'Listo: ahora el visor dibuja con tu NVIDIA GeForce RTX 3050 Laptop GPU (antes, Intel(R) Iris(R) Xe Graphics). Irá más fluido.' && (Rx.ls || {}).config === null && (Rx.aviso === null || Rx.aviso.vis === false) &&
       Rx.estado === 'Tarjeta gráfica: NVIDIA GeForce RTX 3050 Laptop GPU ✓', 'al volver con la RTX 3050 lo CONFIRMA: "' + (Rx.listo || {}).txt + '"');
    ok((Sf.aviso || {}).vis && Sf.aviso.tit === 'El navegador no está usando la tarjeta gráfica' && /Está dibujando por software \(Microsoft Basic Render Driver\)/.test(Sf.aviso.txt || '') && /activa «Usar aceleración de gráficos cuando esté disponible»/.test(Sf.aviso.txt || '') &&
       !(Sf.aviso.botones || []).some(x => /^config/.test(x)), 'sin aceleracion (dibujo por software): "' + (Sf.aviso || {}).tit + '", con como activarla en Chrome y Edge');
    console.log('   d) El administrador: "Tarjetas gráficas"');
    const Eq = R.equipo || {}, Ei = R.equipoInt || {}, fila = (n, t) => (Eq.filas || []).find(f => f[0].indexOf(n) === 0 && f[1].indexOf(t) === 0) || [];
    ok(((R.auto || {}).boton || {}).txt === 'Tarjetas gráficas' && (R.auto.boton || {}).trasSolic, 'en la portada, junto a "Solicitudes de acceso", el boton "Tarjetas gráficas" (solo el administrador)');
    ok(Eq.vis && JSON.stringify((Eq.cab || []).map(x => x.toUpperCase())) === JSON.stringify(['Persona', 'Tarjeta con la que dibuja', 'Estado', 'Navegador', 'Última vez', 'Prueba de fluidez (cuadros por segundo)'].map(x => x.toUpperCase())) && fila('Ana Ruiz', 'Intel(R) Iris(R) Xe Graphics')[2] === '⚠ integrada' &&
       /^Bueno: 14 · Regular: 26 Para que vaya fluido usa Regular\./.test(fila('Ana Ruiz', 'Intel(R) Iris(R) Xe Graphics')[5] || '') && fila('Erick', 'NVIDIA GeForce RTX 3050 Laptop GPU')[2] === '✓ la potente' && fila('Erick', 'Microsoft Basic Render Driver')[2] === '✗ sin aceleración',
       'la lista: cada persona con la tarjeta con la que dibuja, su estado, su navegador y su ultima prueba de fluidez (' + (Eq.filas || []).length + ' equipos)');
    const nInt = (Eq.filas || []).filter(f => f[2] === '⚠ integrada').length;
    ok((Eq.chips || [])[0] === 'Todos ' + (Eq.filas || []).length + '*' && (Eq.chips || []).includes('⚠ Integrada ' + nInt) && (Ei.filas || []).length === nInt && (Ei.filas || []).every(f => f[2] === '⚠ integrada') && (Ei.chips || []).includes('⚠ Integrada ' + nInt + '*'),
       '   con filtros de un clic (' + (Eq.chips || []).join(' | ') + '): "Integrada" deja solo a quienes les falta configurarla');
    ok(Eq.flotante === '1' && Eq.resize === 'both' && (R.equipoX || {}).vis === false && /Quien usa la integrada recibe el aviso con los pasos para activar la potente\.$/.test(Eq.pie || ''), '   se mueve y se agranda; × la cierra');
    console.log('   e) El diagnostico de fluidez (modo inmersivo)');
    const Me = R.menu || {}, W0 = R.ventana || {}, f0 = (k) => ((W0.filas || []).find(x => x[0] === k) || [])[1] || '';
    ok(R.tJuego != null && (Me.botones || []).includes('Diagnóstico de fluidez') && /Diagnóstico de fluidez: con qué tarjeta gráfica dibuja tu equipo/.test(Me.info || ''), 'en la PAUSA, "Diagnóstico de fluidez" (y lo explica abajo)');
    ok(W0.vis && /^DIAGNÓSTICO DE FLUIDEZ/i.test(W0.cab) && W0.menu === false && W0.panel === 'diag' && W0.lock === false && W0.flotante === '1' && W0.resize === 'both',
       '   abre su ventana (con el cursor libre); se mueve y se agranda (' + (W0.rect || []).join(', ') + ')');
    ok(f0('Tarjeta gráfica') === 'Intel(R) Iris(R) Xe Graphics ⚠ integrada Cómo activar la potente' && f0('Navegador') === 'Chrome · Windows' && /^1280×720 \(escala 100 %\) · dibujo de \d+×\d+ píxeles$/.test(f0('Pantalla')) && /^1 modelo · [\d.,]+ piezas de dibujo( · choques: con todo el modelo \(liviano\))?$/.test(f0('Modelo')) && /^(Bueno|Regular|Bajo) \(automático\)$/.test(f0('Gráficos')),
       '   tu equipo: ' + (W0.filas || []).map(x => x[0] + ': ' + x[1]).join(' | ').slice(0, 260));
    ok((R.desdeDiag || {}).vis && R.desdeDiag.tit === 'Tu visor no está usando la tarjeta gráfica potente', '   "Cómo activar la potente" abre el aviso con sus pasos (encima del recorrido)');
    const An = R.antes || {}, Du = R.durante || {}, Dg = Du.graf || {}, Dp2 = R.despuesP || {}, Fi = R.fin || {}, Rs = (R.diagRes || {}).res || [];
    const yawsDistintos = new Set((R.yaws || []).map(y => Math.round(y * 10))).size;
    ok(Dg.diag && /^Probando Bueno \(1 de 4\): la vista gira sola\. No toques nada · Esc cancela\.$/.test(Du.prog || '') && Du.clic === 'Diagnóstico de fluidez: la vista gira sola · Esc: cancelar' && JSON.stringify(Du.botones.filter(x => /^diag-(prueba|cancela|copia)/.test(x))) === '["diag-cancela:Cancelar la prueba"]',
       '"Hacer la prueba": "' + Du.prog + '"');
    ok(yawsDistintos >= 8 && ['bueno:bueno:True', 'regular:regular:True', 'bajo:bajo:True'].every(x => (R.niveles || []).includes(x)) && cerca(Dp2.x, An.x, 1e-6) && cerca(Dp2.y, An.y, 1e-6),
       '   la vista da la vuelta sola con cada calidad (Bueno, Regular, Bajo) y la W no mueve al personaje');
    ok(Rs.length === 4 && Rs.map(x => x.id).join() === 'bueno,regular,bajo,ligero' && Rs.every(x => x.n >= 10 && x.fps > 0 && x.p95 > 0 && x.js >= 0) && (R.diagRes || {}).ocultos > 0,
       '   MIDE de verdad cada vuelta: ' + Rs.map(x => x.t + ' ' + (x.n ? Math.round(x.fps) + ' cps (' + x.n + ' cuadros)' : '— ' + x.nota)).join(' · '));
    ok(Dp2.modo === An.modo && Dp2.nivel === An.nivel && cerca(Dp2.yaw, An.yaw, 1e-9) && cerca(Dp2.pitch, An.pitch, 1e-9) && Dp2.ocultos === An.ocultos && !Dp2.diag, '   y al terminar TODO vuelve a como estaba: la calidad (' + An.modo + ' · ' + An.nivel + '), la vista y lo oculto');
    const Lv = (R.diagRes || {}).lineas || [];
    ok((Fi.res || []).length === 4 && (Fi.res[0] || [])[0] === 'Bueno' && /^\d+$/.test((Fi.res[0] || [])[1] || '') && / ms$/.test((Fi.res[0] || [])[2] || '') && (Fi.res[3] || [])[0] === 'Bueno sin los interiores de otros niveles' && /^\d+$/.test((Fi.res[3] || [])[1] || '') &&
       Lv.length >= 1 && JSON.stringify(Fi.ver) === JSON.stringify(Lv) && R.dichoDiag === Lv.slice(0, 2).join(' ') && Lv.some(t => /^Dibuja con la gráfica integrada \(Intel\(R\) Iris\(R\) Xe Graphics\)/.test(t)) && new RegExp('ocultó ' + (R.diagRes || {}).ocultos + ' elementos durante su vuelta').test(Fi.org || ''),
       '   la tabla y el VEREDICTO en la ventana (y lo dice el asistente): "' + Lv.join(' ').slice(0, 170) + '…"');
    const Pd = (R.postsDiag || []).find(x => x.diag) || {};
    ok(Pd.renderer === GPU.iris && Pd.diag && Pd.diag.res.length === 4 && Pd.diag.res[0].t === 'Bueno' && Pd.diag.res[0].fps > 0 && Pd.diag.veredicto === Lv.join(' ').slice(0, 400) && (R.diagRes || {}).anotado === true && /queda[n]? para el administrador\.$/.test(Fi.pie || ''),
       '   el resultado queda para el administrador (anotado con la tarjeta: ' + JSON.stringify((Pd.diag || {}).res || []).slice(0, 120) + ')');
    ok(/^Diagnóstico de fluidez · Visor BIM ANIN \(modo inmersivo\)/.test(R.copia || '') && /\nCalidad\tCuadros por segundo\tTirones \(ms\)\tCálculo del recorrido \(ms\)\nBueno\t\d+\t\d+\t[\d.]+\n/.test(R.copia || '') && R.portapapeles === R.copia,
       '"Copiar resultados": la tabla y el veredicto, en el portapapeles (para un correo)');
    const A2 = R.antes2 || {}, Lg = R.ligero || {}, D2 = R.despues2 || {}, Rs2 = (R.res2 || {}).res || [], F2 = R.fin2 || {};
    const nomL = new Set((Lg.nombres || []).map(n => n.replace(/ \[\d+\]$/, '')));
    ok(R.tN2 != null && A2.nivelHud === 'SEGUNDO NIVEL' && R.tLigero != null && Lg.aqui === 'Segundo Nivel' && (Lg.ids || []).length > 6 && Lg.visibles === 0 && Lg.quedan === 0 && Lg.envolvente === 0 && Lg.murosOtros > 0 &&
       !(Lg.niveles || []).includes('Segundo Nivel') && (Lg.cats || []).every(c => /^(Mobiliario|Equipo médico|Equipos especializados|Modelos genéricos)$/.test(c)) &&
       ['Mostrador de recepción', 'Silla de oficina', 'Monitor de recepción', 'Reloj de pared', 'Panel informativo', 'Señal de ingreso'].every(n => nomL.has(n)),
       'en el SEGUNDO NIVEL, la ultima vuelta oculta TODO el contenido de los otros niveles (' + (Lg.ids || []).length + ' elementos de ' + (Lg.cats || []).join(', ') + ' en ' + (Lg.niveles || []).join(' y ') + ', con el mostrador, la silla y el monitor del hall) y nada de la envolvente (sus muros siguen)');
    const nL = (Lg.ids || []).length;
    ok(Rs2.length === 4 && Rs2[3].id === 'ligero' && Rs2[3].n >= 10 && Rs2[3].fps > 0 && (R.res2 || {}).ocultos === nL && R.vuelven === nL && D2.ocultos === A2.ocultos && new RegExp('ocultó ' + nL + ' elementos durante su vuelta y los volvió a mostrar\\.$').test(F2.org || ''),
       '   la mide (' + Math.round((Rs2[3] || {}).fps || 0) + ' cps) y los VUELVE A MOSTRAR al terminar ("' + (F2.org || '') + '")');
    const Cn = R.cancelada || {}, Ec = R.escCierra || {}, Sl = R.salida || {};
    ok(!Cn.diag && /^Prueba cancelada\. Todo volvió a como estaba\.$/.test(Cn.aviso || '') && Cn.modo === A2.modo && Cn.nivel === A2.nivel && cerca(Cn.yaw, A2.yaw, 1e-9) && (Cn.w || {}).vis && !Ec.vis && Ec.menu === false,
       'Esc CANCELA la prueba (todo como estaba; la ventana sigue abierta) y otro Esc cierra la ventana (sin abrir la pausa)');
    ok(R.salirOcultos === (Lg.ids || []).length && R.salirOcultos > 6 && Sl.activo === false && Sl.diag === null && Sl.visibles === R.salirOcultos && !Sl.hud, 'salir del modo inmersivo en plena vuelta "sin interiores" deja todo visible otra vez');
    console.log('   f) Ana (del equipo)');
    const Aa = R.ana || {};
    ok(!R.excepcionAna && Aa.admin === false && Aa.boton === null && Aa.diagImagen === false && Aa.estado === 'Tarjeta gráfica: Intel(R) UHD Graphics (integrada) · cómo activar la potente' && Aa.previo === 'imgRueda',
       'Ana no tiene el boton "Tarjetas gráficas" (ni "Diagnosticar imagen"), pero si su linea en IMAGEN: "' + Aa.estado + '"' + (R.excepcionAna ? ' ' + R.excepcionAna : ''));
    ok((Aa.aviso || {}).vis && Aa.aviso.tit === 'Tu visor no está usando la tarjeta gráfica potente' && Aa.posts === 1 && R.anaGet === 403, '   a ella tambien le sale el aviso y su tarjeta se anota; la lista no la puede leer (' + R.anaGet + ')');
    ok(!(R.err || []).length, 'sin errores de JavaScript en el visor' + ((R.err || []).length ? ': ' + R.err.join(' | ').slice(0, 300) : ''));
    const avisos = (R.consola || []).filter(t => /inmersivo|tarjeta-grafica/.test(t));
    ok(!avisos.length, 'y sin avisos de tarjeta-grafica.js ni del modo inmersivo en la consola' + (avisos.length ? ': ' + avisos.join(' | ').slice(0, 300) : ''));
  } else if (listo && tres) ok(false, 'el visor corre en el navegador');
  pr.kill(); aps.close(); try { fs.unlinkSync(envoltorio); } catch (e) {}
  fs.rmSync(datos, { recursive: true, force: true });
  if (fallos) { console.log('\n== ' + fallos + ' FALLOS =='); process.exit(1); }
  console.log('\n== v1.386 EN ORDEN ==');
})();
function REG_ESPERADO() { return require('./public/js/tarjeta-grafica.js').gpuRegTexto(); }
