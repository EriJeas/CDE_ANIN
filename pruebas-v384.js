/*
 * BATERIA v1.383 — MODO INMERSIVO MAS FLUIDO (GRAFICOS), LA PALETA, LAS PROPIEDADES COMPLETAS, LAS ANOTACIONES GUARDADAS Y
 * EL ASISTENTE QUE ACOMPANA.
 *
 * Lo que pidio Erick:
 *  - "Graficos" dentro del modo inmersivo, como en los videojuegos: Bueno, Regular y Bajo, y que se detecte solo el que va
 *    fluido en cada equipo;
 *  - al seleccionar un elemento "apenas me cargan algunos datos": que aparezcan TODOS sus parametros (como en "Llenado de
 *    parametros");
 *  - una PALETA (como la de Fortnite) al hacer clic sobre un elemento: Ver propiedades, Lanzar incidencia (el panel de
 *    siempre), Ocultar elemento, Transparencia de elemento y Tomar notas (Anotar con "Guardar anotacion", guardada como
 *    imagen, con "Anotaciones guardadas" y su descarga);
 *  - el asistente del visor acompanando el recorrido, siempre delante.
 *   1. El codigo.
 *   2. Unidad: niveles de graficos, deteccion, sectores de la paleta, propiedades, nombres; las piezas puras del servidor.
 *   3. El servidor: guardar, listar, ver, descargar y eliminar anotaciones (quien puede y quien no).
 *   4. El visor REAL (app.js, anotaciones.js, modo-inmersivo.js... tal cual) con el Autodesk de mentira que dibuja el
 *      edificio (con su mobiliario), cambia sus preferencias de dibujo y su resolucion como el de Autodesk, captura la
 *      pantalla y deja cambiar el material de cada fragmento (la transparencia).
 */
const fs = require('fs'), cp = require('child_process'), os = require('os'), path = require('path'), http = require('http'), vm = require('vm');
const { VISOR_FALSO, threeMin, b64 } = require('./pruebas-datos/autodesk-de-mentira');
let fallos = 0;
const ok = (c, m) => { if (c) console.log('  OK  ' + m); else { console.log('FALLO ' + m); fallos++; } };
const leer = (f) => fs.readFileSync(f, 'utf8');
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
const cst = (src, inicio) => {   // hasta el ; que cierra la declaracion (fuera de llaves, parentesis y textos)
  const i = src.indexOf('\n' + inicio); if (i < 0) throw new Error('no esta ' + inicio);
  let prof = 0, txt = '', k = i + 1;
  for (; k < src.length; k++) {
    const c = src[k];
    if (txt) { if (c === '\\') { k++; continue; } if (c === txt) txt = ''; continue; }
    if (c === "'" || c === '"' || c === '`') { txt = c; continue; }
    if (c === '/' && src[k + 1] === '/' ) { k = src.indexOf('\n', k) - 1; continue; }
    if (c === '{' || c === '(' || c === '[') prof++;
    else if (c === '}' || c === ')' || c === ']') prof--;
    else if (c === ';' && prof === 0) break;
  }
  return src.slice(i + 1, k + 1) + '\n';
};

(async () => {
  console.log('--- 1. El codigo ---');
  const vi = leer('public/js/modo-inmersivo.js'), an = leer('public/js/anotaciones.js'), html = leer('public/index.html'), srv = leer('server.js'), app = leer('public/js/app.js');
  ok(/function viGrafPreset\(nivel, previo, altoLienzo\)/.test(vi) && /function viGrafSiguiente\(/.test(vi) && /function viGrafInicial\(/.test(vi) && /function viGrafMide\(dt\)/.test(vi) && /function viGrafVigila\(\)/.test(vi),
     'modo-inmersivo.js: niveles de GRAFICOS (Bueno, Regular, Bajo) y el AUTOMATICO que mide los cuadros por segundo al moverse');
  ok(/v\.setProgressiveRendering\(!!P\.prog\)/.test(vi) && /v\.setQualityLevel\(!!P\.sao, !!P\.aa\)/.test(vi) && /v\.hideLines\(!P\.lineas\)/.test(vi) && /r\.setPixelRatio\(P\.pr\)/.test(vi),
     '   con los mismos ajustes que ya usan "Opciones graficas" y el modo ligero (dibujo por partes, calidad, aristas, resolucion)');
  ok(/viGrafSale\(\);   \/\/ v1\.382\/v1\.383/.test(vi) && /localStorage\.setItem\(VI_CLAVE_PREVIO/.test(vi) && /window\.addEventListener\('pagehide'/.test(vi),
     '   al salir (y si se cierra la pagina a medias) el visor vuelve a sus ajustes');
  ok(/pasos = Math\.max\(1, Math\.min\(3, Math\.ceil\(total \/ 0\.05/.test(vi) && /if \(firma !== INM\.rumboHud\)/.test(vi),
     '   fluidez aparte de la tarjeta: como mucho 3 pasos de fisica por cuadro y la brujula solo se repinta si giras');
  ok(/const VI_PALETA = \[\s*\{ k: 'props', t: \['Ver', 'propiedades'\] \}, \{ k: 'inc', t: \['Lanzar', 'incidencia'\] \}, \{ k: 'ocultar', t: \['Ocultar', 'elemento'\] \},\s*\{ k: 'transp', t: \['Transparencia', 'de elemento'\] \}, \{ k: 'notas', t: \['Tomar', 'notas'\] \},/.test(vi),
     'la PALETA con las 5 opciones pedidas, en su orden (la v1.384 suma tres detras: restablecer y la regla)');
  ok(/capturaElemento\(P\.mi, P\.id, punto\)/.test(vi) && /abrirInc\(true\)/.test(vi) && /aplicaTransparencia\(\[T\.k\], p\)/.test(vi) && /anAbre\(\);/.test(vi) && /viewer\.hide\(P\.id, models\[P\.mi\]\)/.test(vi),
     '   y cada opcion usa lo que el visor ya tiene: el panel de incidencias (capturaElemento), la transparencia de Visor con filtros, Anotar y ocultar');
  ok(/m\.getProperties\(id,/.test(vi) && /function viAgrupaProps\(props\)/.test(vi) && /'Tipo · '/.test(vi) && /'Pieza · '/.test(vi),
     'las PROPIEDADES completas: las del elemento (getProperties, el origen del indice de Llenado), las de su tipo y las de su pieza');
  ok(/function viCompaHabla\(\)/.test(vi) && /getElementById\('asisBurbuja'\)/.test(vi) && /o\.modoInmersivo = ci;/.test(app),
     'el ASISTENTE que acompana: su capsula delante, T abre su chat de siempre y el asistente sabe donde estas y que miras');
  ok(/async function anGuarda\(\)/.test(an) && /\/api\/anotaciones\//.test(an) && /function anAbreLista\(\)/.test(an) && /<button id="anGuardar"/.test(html) && /<button id="anGuardadasBtn"/.test(html) && /<input id="anTitulo"/.test(html),
     'Anotar: "Guardar anotacion" y "Anotaciones guardadas" (ver, descargar, eliminar)');
  ok(/app\.get\('\/api\/anotaciones\/:project', requireAuth,/.test(srv) && /app\.get\('\/api\/anotaciones\/:project\/:id\/imagen', requireAuth,/.test(srv) && /app\.post\('\/api\/anotaciones\/:project', requireAuth,/.test(srv) && /app\.delete\('\/api\/anotaciones\/:project\/:id', requireAuth,/.test(srv) && /respaldo\.marca\(f, true\)/.test(srv),
     'el servidor guarda las anotaciones por proyecto (disco + respaldo en GitHub) y las sirve, descarga y elimina');
  ok(/js\/modo-inmersivo\.js\?v=547/.test(html) && /js\/anotaciones\.js\?v=547/.test(html) && /js\/app\.js\?v=547/.test(html), 'token de cache 463');

  console.log('--- 2. Unidad ---');
  const V = require('./public/js/modo-inmersivo.js');
  const previo = { prog: true, sao: true, aa: true, sombra: true, reflejo: false, lineas: true, aristas: false, pr: 1.25 };
  const bu = V.viGrafPreset('bueno', previo, 864), re = V.viGrafPreset('regular', previo, 864), ba = V.viGrafPreset('bajo', previo, 864);
  ok(JSON.stringify(bu) === JSON.stringify(Object.assign({}, previo, { prog: false })), 'Bueno: todo como lo tenia el visor, con el DIBUJO COMPLETO (todo el modelo en cada cuadro)');
  ok(re.prog === false && re.sao === false && re.sombra === false && re.lineas === false && re.aristas === false && re.aa === true && Math.abs(re.pr - 900 / 864) < 0.002,
     'Regular: dibujo completo, sin sombras, sin aristas ni lineas y hasta 900 px reales de alto (pixelRatio ' + re.pr + ' en una pantalla de 864 px)');
  ok(ba.prog === true && ba.aa === false && ba.sao === false && ba.lineas === false && Math.abs(ba.pr - 650 / 864) < 0.002 && V.viGrafPreset('bajo', { pr: 0.5 }, 864).pr === 0.5,
     'Bajo: lo cercano primero mientras te mueves (se completa al detenerte), sin suavizado y hasta 650 px de alto (nunca sube la resolucion)');
  ok(V.viGrafSiguiente('bueno', 20) === 'regular' && V.viGrafSiguiente('regular', 12) === 'bajo' && V.viGrafSiguiente('bajo', 4) === 'bajo' && V.viGrafSiguiente('bueno', 30) === 'bueno' && V.viGrafSiguiente('regular', 0) === 'regular',
     'el automatico: por debajo de ' + V.VI_FPS.fluido + ' cuadros por segundo baja un nivel (nunca de Bajo); con fluidez, se queda');
  ok(V.viGrafInicial(null) === 'bueno' && V.viGrafInicial({ nivel: 'regular', fps: 31 }) === 'regular' && V.viGrafInicial({ nivel: 'bajo', fps: 55 }) === 'regular' && V.viGrafInicial({ nivel: 'bueno', fps: 60 }) === 'bueno',
     '   empieza por lo detectado en ese equipo; si iba sobrado (' + V.VI_FPS.sobrado + '+), la proxima vez prueba un nivel mas');
  ok(Math.abs(V.viFps([0.02, 0.021, 0.019, 0.5, 0.02]) - 50) < 0.5, '   los cuadros por segundo por la mediana: un tiron suelto (0,5 s) no cuenta');
  const sec = [[0, -60], [55, -20], [35, 45], [-35, 45], [-55, -20], [8, 8]].map(([x, y]) => V.viPaletaSector(x, y));
  ok(JSON.stringify(sec) === '[0,1,2,3,4,-1]', 'la paleta: arriba Ver propiedades, y en el sentido del reloj Lanzar incidencia, Ocultar, Transparencia y Tomar notas; en el centro, nada');
  const props = [{ displayCategory: '__category__', displayName: 'Category', displayValue: 'Revit Muros' }, { displayCategory: 'Restricciones', displayName: 'Altura', displayValue: 3.4567, units: 'm', type: 3, precision: 2 },
    { displayCategory: 'Datos de identidad', displayName: 'Marca', displayValue: 'M-1' }, { displayCategory: 'Datos de identidad', displayName: 'Marca', displayValue: 'M-1' }, { displayCategory: 'Cotas', displayName: 'Área', displayValue: 12.5, units: 'm^2', type: 3, precision: 1 },
    { displayCategory: 'Fases', displayName: 'Oculto', displayValue: 'x', hidden: true }, { displayCategory: 'Construcción', displayName: 'Estructural', displayValue: 0, type: 1 }, { displayCategory: 'Datos', displayName: 'Vacio', displayValue: '' }];
  ok(JSON.stringify(V.viAgrupaProps(props)) === JSON.stringify([{ tab: 'Restricciones', filas: [['Altura', '3.46 m']] }, { tab: 'Datos de identidad', filas: [['Marca', 'M-1']] }, { tab: 'Cotas', filas: [['Área', '12.5 m²']] }, { tab: 'Construcción', filas: [['Estructural', 'No']] }]),
     'las propiedades: por pestana y en su orden, con unidades (m²), si/no; sin las internas, las ocultas, las vacias ni repetidas');
  const A = require('./public/js/anotaciones.js');
  ok(A.anTituloDe('  Fachada   norte ', 'x') === 'Fachada norte' && A.anTituloDe('', '9/10/2026') === 'Anotación 9/10/2026' && A.anNombreArchivo('Reloj de pared · HALL', Date.UTC(2026, 9, 9), 'jpg') === 'anotacion-2026-10-09-reloj-de-pared-hall.jpg',
     'anotaciones: el titulo (el escrito o "Anotacion" con la fecha) y el nombre del archivo al descargarla');
  const ctxS = { Buffer, String, Object, Math, Date, JSON, Array, RegExp };
  vm.createContext(ctxS);
  vm.runInContext(fn(srv, 'miniABuffer') + cst(srv, 'const ANOTA_MAX_BYTES = ') + fn(srv, 'anotaContexto') + fn(srv, 'anotaImagen') + fn(srv, 'anotaNombre') +
    cst(srv, 'const quienEs = ') + cst(srv, 'const anotaPuedeBorrar = ') + cst(srv, 'const ANOTA_ID = ') + cst(srv, 'const anotaDe = ') + cst(srv, 'const anotaMiembro = ') +
    'this.F = { anotaContexto, anotaImagen, anotaNombre, anotaPuedeBorrar, anotaDe, anotaMiembro };', ctxS);
  const F = ctxS.F;
  ok(JSON.stringify(F.anotaContexto({ nivel: 'Primer Nivel', ambiente: 'HALL', elemento: 'x'.repeat(300), inmersivo: true, raro: '<script>', camara: { a: 1 } })) === JSON.stringify({ nivel: 'Primer Nivel', ambiente: 'HALL', elemento: 'x'.repeat(160), inmersivo: true }),
     'servidor: del contexto solo se guardan textos cortos y conocidos (nivel, ambiente, elemento...)');
  const png = 'data:image/png;base64,' + Buffer.alloc(200, 7).toString('base64');
  ok(F.anotaImagen(png) && F.anotaImagen(png).mime === 'image/png' && !F.anotaImagen('data:text/html;base64,' + Buffer.alloc(200).toString('base64')) && !F.anotaImagen('data:image/jpeg;base64,' + Buffer.alloc(6.5 * 1024 * 1024).toString('base64')) && !F.anotaImagen('hola'),
     '   solo imagenes (JPEG, PNG, WebP) de hasta 6 MB');
  ok(F.anotaNombre({ titulo: 'Panel informativo · HALL DE INGRESO', cuando: Date.UTC(2026, 9, 9), ext: 'jpg' }) === 'anotacion-2026-10-09-panel-informativo-hall-de-ingreso.jpg', '   la descarga se llama anotacion-fecha-titulo.jpg');
  const rq = (s) => ({ session: s });
  ok(F.anotaPuedeBorrar(rq({ email: 'ana@x' }), { email: 'ana@x' }) && !F.anotaPuedeBorrar(rq({ email: 'luis@x' }), { email: 'ana@x' }) && F.anotaPuedeBorrar(rq({ email: 'luis@x', admin: true }), { email: 'ana@x' }),
     '   la elimina quien la guardo o el administrador; nadie mas');
  let st = 0; const rs = { status(c) { st = c; return this; }, json() { return this; } };
  ok(F.anotaMiembro(rq({ visitante: true }), rs) === false && st === 403 && F.anotaMiembro(rq({ email: 'a' }), rs) === true && F.anotaDe({ abc: 1 }, '__proto__') === null && F.anotaDe({ 'mv1abcd-0a1b2c': { id: 1 } }, 'mv1abcd-0a1b2c').id === 1,
     '   los visitantes no las ven; y un id raro (__proto__) no toca nada');

  console.log('--- 3. El servidor ---');
  const VFED = 'urn:adsk.wipprod:fs.file:vf.ITEMFED?version=7', IFED = 'urn:adsk.wipprod:dm.lineage:ITEMFED';
  const F_ = (n) => 'urn:adsk.wipprod:fs.folder:co.' + n;
  const aps = http.createServer((req, res) => {
    req.resume(); req.on('end', () => {
      const u = decodeURIComponent(req.url.split('?')[0]);
      const j = (x, c) => { res.writeHead(c || 200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(x)); };
      if (u === '/project/v1/hubs') return j({ data: [{ type: 'hubs', id: 'b.h1', attributes: { name: 'GHEMET' } }], links: {} });
      if (u === '/project/v1/hubs/b.h1/projects') return j({ data: [{ type: 'projects', id: 'b.p1', attributes: { name: '100017-E.S. SECHURA' } }], links: {} });
      if (u === '/project/v1/hubs/b.h1/projects/b.p1/topFolders') return j({ data: [{ type: 'folders', id: F_('TOP'), attributes: { name: 'Archivos de proyecto', displayName: 'Archivos de proyecto' } }], included: [], links: {} });
      j({ errors: [{ detail: 'no existe en el APS de mentira' }] }, 404);
    });
  });
  await new Promise(r => aps.listen(0, '127.0.0.1', r));
  const datos = fs.mkdtempSync(path.join(os.tmpdir(), 'v384-')), puerto = 40600 + Math.floor(Math.random() * 90);
  const env = Object.assign({}, process.env, { PORT: String(puerto), DATOS_DIR: datos, HORA_CIERRE: '24', HORA_APERTURA: '0', ADMIN_USER: 'admin', ADMIN_PASS: 'clave-de-prueba', APS_API_BASE: 'http://127.0.0.1:' + aps.address().port, PRUEBA_SESION: '1',
    VISOR_MAESTRO: 'MIEMBRO:ClaveMiembro123', VISITANTE_USUARIO: 'visita.prueba', VISITANTE_CLAVE: 'ClaveVisita123' });   // (un miembro del equipo que no es administrador, y un visitante)
  delete env.GH_TOKEN; delete env.GH_REPO;
  const envoltorio = path.join(process.cwd(), '_srv-prueba-v384.js');
  fs.writeFileSync(envoltorio, leer('server.js').replace("const API_BASE = 'https://developer.api.autodesk.com';", "const API_BASE = process.env.APS_API_BASE || 'https://developer.api.autodesk.com';"));
  const pr = cp.spawn(process.execPath, [envoltorio], { env, cwd: process.cwd() }); let log = ''; pr.stdout.on('data', t => { log += t; }); pr.stderr.on('data', t => { log += t; });
  const jarras = { A: '', B: '', V: '', N: '' };
  const pide = (m, rt, cuerpo, quien) => new Promise((res) => {
    const b = cuerpo == null ? null : Buffer.from(JSON.stringify(cuerpo)), q0 = quien || 'A';
    const q = http.request({ host: '127.0.0.1', port: puerto, path: rt, method: m, timeout: 20000, agent: false, headers: Object.assign({ Accept: 'application/json' }, jarras[q0] ? { Cookie: jarras[q0] } : {}, b ? { 'Content-Type': 'application/json', 'Content-Length': b.length } : {}) }, (x) => {
      const trozos = []; x.on('data', c => trozos.push(c)); x.on('end', () => { const buf = Buffer.concat(trozos), sc = x.headers['set-cookie']; if (sc && sc.length && q0 !== 'N') jarras[q0] = sc.map(c => c.split(';')[0]).join('; '); let j = null; try { j = JSON.parse(buf.toString('utf8')); } catch (e) {} res({ s: x.statusCode, j, buf, h: x.headers }); });
    });
    q.on('error', () => res({ s: 0 })); if (b) q.write(b); q.end();
  });
  let listo = false; for (let i = 0; i < 60 && !listo; i++) { await new Promise(r => setTimeout(r, 500)); listo = (await pide('GET', '/acceso', null, 'N')).s === 200; }
  ok(listo, 'el servidor arranca'); if (!listo) console.log(log.slice(-1500));
  if (listo) {
    await pide('POST', '/api/acceso/admin', { usuario: 'admin', clave: 'clave-de-prueba' }, 'A');   // A: el administrador (Erick)
    await pide('POST', '/api/__prueba/sesion-autodesk', { token: 'tk-prueba', nombre: 'Erick', portal: true }, 'A');
    await pide('POST', '/api/acceso/entrar', { codigo: 'MIEMBRO', clave: 'ClaveMiembro123' }, 'B');   // B: otra persona del equipo (no administradora)
    await pide('POST', '/api/__prueba/sesion-autodesk', { token: 'tk-b', nombre: 'Ana Ruiz' }, 'B');
    await pide('POST', '/api/acceso/entrar', { codigo: 'visita.prueba', clave: 'ClaveVisita123', tipo: 'visitante' }, 'V');   // V: un visitante
    await pide('POST', '/api/__prueba/sesion-autodesk', { token: 'tk-v', nombre: 'Visitante' }, 'V');
    const img = 'data:image/png;base64,' + Buffer.from('89504e470d0a1a0a' + '00'.repeat(120), 'hex').toString('base64');
    const s0 = await pide('POST', '/api/anotaciones/b.p1', { titulo: '  Fachada norte: falta el zocalo  ', imagen: img, contexto: { inmersivo: true, nivel: 'Primer Nivel', ambiente: 'HALL DE INGRESO', elemento: 'Muro básico', raro: 'x' }, trazos: 3, ancho: 1280, alto: 720 }, 'A');
    const id0 = s0.j && s0.j.anotacion && s0.j.anotacion.id;
    ok(s0.s === 200 && /^[a-z0-9]+-[a-f0-9]{6}$/.test(id0 || '') && s0.j.anotacion.titulo === 'Fachada norte: falta el zocalo' && s0.j.anotacion.autor === 'Erick', 'Erick guarda una anotacion en el proyecto (titulo limpio, su autor)');
    const lA = await pide('GET', '/api/anotaciones/b.p1', null, 'A'), lB = await pide('GET', '/api/anotaciones/b.p1', null, 'B');
    const a0 = ((lA.j || {}).lista || [])[0] || {};
    ok(lA.s === 200 && lA.j.lista.length === 1 && a0.puedeBorrar === true && JSON.stringify(a0.contexto) === JSON.stringify({ nivel: 'Primer Nivel', ambiente: 'HALL DE INGRESO', elemento: 'Muro básico', inmersivo: true }) && a0.email === undefined,
       '   la lista del proyecto la trae con su contexto (sin el correo de nadie); Erick la puede eliminar');
    ok(lB.s === 200 && lB.j.lista.length === 1 && lB.j.lista[0].puedeBorrar === false, '   Ana (del equipo) tambien la ve, pero no la puede eliminar');
    const iA = await pide('GET', '/api/anotaciones/b.p1/' + id0 + '/imagen', null, 'B'), dA = await pide('GET', '/api/anotaciones/b.p1/' + id0 + '/imagen?descarga=1', null, 'A');
    ok(iA.s === 200 && iA.h['content-type'] === 'image/png' && iA.buf.equals(Buffer.from(img.split(',')[1], 'base64')) && /private/.test(iA.h['cache-control'] || ''), '   su IMAGEN se sirve tal cual se guardo (image/png, ' + (iA.buf ? iA.buf.length : 0) + ' bytes)');
    ok(dA.s === 200 && /^attachment; filename="anotacion-\d{4}-\d{2}-\d{2}-fachada-norte-falta-el-zocalo\.png"$/.test(dA.h['content-disposition'] || ''), '   y se DESCARGA como archivo: ' + (dA.h['content-disposition'] || ''));
    const dB = await pide('DELETE', '/api/anotaciones/b.p1/' + id0, null, 'B');
    ok(dB.s === 403 && /quien la guard/.test((dB.j || {}).mensaje || ''), 'Ana no puede eliminar la de Erick: "' + ((dB.j || {}).mensaje || '') + '"');
    const mal = await pide('POST', '/api/anotaciones/b.p1', { titulo: 'x', imagen: 'data:text/html;base64,PHNjcmlwdD4=' }, 'A');
    const grande = await pide('POST', '/api/anotaciones/b.p1', { titulo: 'x', imagen: 'data:image/jpeg;base64,' + Buffer.alloc(6.3 * 1024 * 1024, 1).toString('base64') }, 'A');
    const nadie = await pide('GET', '/api/anotaciones/b.p1', null, 'N'), visita = await pide('GET', '/api/anotaciones/b.p1', null, 'V'), visitaGuarda = await pide('POST', '/api/anotaciones/b.p1', { titulo: 'x', imagen: img }, 'V');
    ok(mal.s === 400 && grande.s === 400 && nadie.s === 401, 'lo que no es imagen o pesa mas de 6 MB no se guarda; sin sesion, nada (' + mal.s + ', ' + grande.s + ', ' + nadie.s + ')');
    ok(visita.s === 403 && visitaGuarda.s === 403, 'un VISITANTE no las ve ni guarda (' + visita.s + ', ' + visitaGuarda.s + ')');
    const sB = await pide('POST', '/api/anotaciones/b.p1', { titulo: 'Nota de Ana', imagen: img }, 'B');
    const idB = sB.j && sB.j.anotacion && sB.j.anotacion.id;
    const borraB = await pide('DELETE', '/api/anotaciones/b.p1/' + idB, null, 'A');   // el administrador si puede
    const borraA = await pide('DELETE', '/api/anotaciones/b.p1/' + id0, null, 'A');   // y la suya
    const lFin = await pide('GET', '/api/anotaciones/b.p1', null, 'A'), iFin = await pide('GET', '/api/anotaciones/b.p1/' + id0 + '/imagen', null, 'A');
    let disco = {}; try { disco = JSON.parse(fs.readFileSync(path.join(datos, 'anotaciones', 'b.p1.json'), 'utf8')); } catch (e) {}
    ok(sB.s === 200 && borraB.s === 200 && borraA.s === 200 && lFin.j && lFin.j.lista.length === 0 && iFin.s === 404 && !fs.existsSync(path.join(datos, 'anotaciones', 'b.p1__' + id0 + '.json')),
       'el administrador elimina la de Ana y Erick la suya: la lista queda vacia, la imagen ya no existe');
    ok(disco[id0] && disco[id0].borrada === true && disco[idB] && disco[idB].borrada === true, '   (en el disco quedan como eliminadas: si dos servidores guardan a la vez al desplegar, no reviven)');
    // para el navegador: el indice de documentos no hace falta; se limpia la carpeta de anotaciones
    try { fs.rmSync(path.join(datos, 'anotaciones'), { recursive: true, force: true }); } catch (e) {}
  }

  console.log('--- 4. El visor REAL ---');
  const tres = threeMin();
  if (!tres) { console.log('FALTA three.js r71 para la biblioteca de mentira (sin red a npm)'); fallos++; }
  let R = null;
  const SALIDA = process.env.V384_CAPTURAS || (fs.existsSync('/mnt/user-data/outputs') ? '/mnt/user-data/outputs' : '');
  if (listo && tres) {
    const libRuta = path.join(datos, 'viewer3D.min.js'); fs.writeFileSync(libRuta, tres + '\n;\n' + VISOR_FALSO);
    const sesion = JSON.stringify({ project: '100017-E.S. SECHURA', docs: [{ id: IFED, name: '100017-CNSG001-131-ZZ-MD-BM-100001.nwd', urn: b64(VFED), project: '100017-E.S. SECHURA', proj: 'b.p1' }],
      nav: { hub: 'b.h1', project: 'b.p1', projectName: '100017-E.S. SECHURA' } });
    const conf = { B: 'http://127.0.0.1:' + puerto, LIB: libRuta, SES: sesion, TRABAJADOR: path.join(process.cwd(), 'public', 'vendor', 'pdf.worker.min.js'), CAP: SALIDA };
    fs.writeFileSync(path.join(datos, 'conf.json'), JSON.stringify(conf));
    fs.writeFileSync(path.join(datos, 'v.py'), String.raw`from playwright.sync_api import sync_playwright
import json,sys,time
C=json.load(open(sys.argv[1])); B=C["B"]; LIB=open(C["LIB"]).read(); CAP=C.get("CAP") or ""
R={"err":[],"consola":[],"post":None}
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
def hueco(pg):
  # lo que en la pantalla quedo SIN DIBUJAR (transparente): con un fondo opaco en la zona con barra de la ventana de
  # incidencias, Chrome dejaba sin dibujar el modelo en la franja de encima de la ventana. None = nada sin dibujar.
  try:
    from PIL import Image
    import io
  except Exception: return "sin PIL"
  im=Image.open(io.BytesIO(pg.screenshot())).convert("RGBA")
  return im.getchannel("A").point(lambda v: 255 if v<255 else 0).getbbox()
def limpia(pg):
  pg.evaluate("() => { const a = document.querySelector('#viHud .vi-aviso'); if (a) a.textContent = ''; }")
# los elementos del edificio por su nombre: { hoja (el Solido), el (el elemento), su centro }
EL=r"""(n) => { const t = models[0].getInstanceTree(); const m = viewer._escena.mallas.find(o => (t.getNodeName(t.getNodeParentId(o.userData.dbId)) || '').indexOf(n) === 0); if (!m) return null; return { hoja: m.userData.dbId, el: t.getNodeParentId(m.userData.dbId), x: m.position.x, y: m.position.y, z: m.position.z }; }"""
PANTALLA=r"""(n) => { const t = models[0].getInstanceTree(); const m = viewer._escena.mallas.find(o => (t.getNodeName(t.getNodeParentId(o.userData.dbId)) || '').indexOf(n) === 0); const v = m.position.clone().project(viewer.impl.camera), r = viewer.impl.canvas.getBoundingClientRect(); return { x: r.left + (v.x + 1) / 2 * r.width, y: r.top + (1 - v.y) / 2 * r.height }; }"""
APUNTA=r"""(n) => { const t = models[0].getInstanceTree(); const m = viewer._escena.mallas.find(o => (t.getNodeName(t.getNodeParentId(o.userData.dbId)) || '').indexOf(n) === 0); const V = __inmersivo.INM, e = V.e, oz = e.z + V.ojos; const dx = m.position.x - e.x, dy = m.position.y - e.y, dz = m.position.z - oz; e.yaw = Math.atan2(dy, dx); e.pitch = Math.atan2(dz, Math.hypot(dx, dy)); V.dyaw = 0; V.dpitch = 0; return true; }"""
FOTO="() => __inmersivo.viGrafFoto()"
G="() => { const G = __inmersivo.INM.graf; return { modo: G.modo, nivel: G.nivel, fps: G.fps, bajadas: G.bajadas, foto: __inmersivo.viGrafFoto(), hud: document.querySelector('#viHud .vi-modo').innerText }; }"
PROPS=r"() => { const f = document.getElementById('viFicha'); return { vis: !f.classList.contains('hidden'), nom: (f.querySelector('.vi-ficha-nom') || {}).innerText || '', cuenta: (f.querySelector('.vi-ficha-cuenta') || {}).innerText || '', grupos: [...f.querySelectorAll('details summary')].map(s => s.innerText.replace(/\s+/g, ' ')), filas: f.querySelectorAll('details tr').length, base: [...f.querySelectorAll('.vi-ficha-base tr')].map(r => r.innerText.replace(/\s+/g, ' ')) }; }"
PLANT={"tipos":[{"id":"t1","titulo":"Revisión de diseño","subtipos":[{"id":"s1","titulo":"Observación","atributos":None}]}],"campos":[],"permisos":None,"causas":[],"gente":{"usuarios":[],"empresas":[],"roles":[]},"asignaciones":0,"uso":None}
def incidencias(rt):
  rq=rt.request; u=rq.url.split("?")[0]
  if rq.method=="POST" and u.endswith("/api/incidencias/b.p1"):
    try: R["post"]=json.loads(rq.post_data or "{}")
    except Exception: R["post"]={"crudo": (rq.post_data or "")[:200]}
    return rt.fulfill(status=200, content_type="application/json", body=json.dumps({"id":"i-101","num":101,"publicada":True,"enlazada":True}))
  if u.endswith("/plantillas"): return rt.fulfill(status=200, content_type="application/json", body=json.dumps(PLANT))
  if "/subtipo/" in u: return rt.fulfill(status=200, content_type="application/json", body=json.dumps({"muestras":0,"usa":{"locationDetails":0,"rootCauseId":0},"attrs":[],"observadores":[]}))
  if u.endswith("/api/incidencias/b.p1"): return rt.fulfill(status=200, content_type="application/json", body=json.dumps({"lista":[]}))
  return rt.fulfill(status=200, content_type="application/json", body="{}")
with sync_playwright() as p:
  b=p.chromium.launch(); ctx=b.new_context(viewport={"width":1280,"height":720})
  ctx.add_init_script("window.__visorFalsoOpciones = { edificio: true, mobiliario: true, progresivo: true, persistePrefs: true };")   # (el de Autodesk recuerda sus preferencias de dibujo)
  ctx.add_init_script("try { localStorage.setItem('visor-inmersivo-pregunta-planos', 'no'); } catch (e) {}")   # (v1.384: sin la pregunta de los planos al entrar: esta bateria prueba lo suyo; la pregunta, pruebas-v385.js)
  ctx.route("**/lmv/**", lambda rt: rt.fulfill(status=200, content_type=("text/css" if rt.request.url.endswith(".css") else "application/javascript"), body=("" if rt.request.url.endswith(".css") else LIB)))
  TRAB=open(C["TRABAJADOR"]).read()
  ctx.route("https://cdnjs.cloudflare.com/**", lambda rt: rt.fulfill(status=200, content_type="application/javascript", body=(TRAB if rt.request.url.endswith("/pdf.js/3.11.174/pdf.worker.min.js") else "/* sin red */")))
  ctx.route("**/api/incidencias/**", incidencias)
  ctx.request.post(B+"/api/acceso/admin", data={"usuario":"admin","clave":"clave-de-prueba"})
  ctx.request.post(B+"/api/__prueba/sesion-autodesk", data={"token":"tk-prueba","nombre":"Erick","portal":True})
  pg=ctx.new_page()
  pg.on("pageerror", lambda x: R["err"].append(str(x)[:300]))
  pg.on("dialog", lambda d: d.accept())
  pg.on("console", lambda m: R["consola"].append(m.text[:200]) if m.type in ("error","warning") else None)
  pg.goto(B+"/acceso"); pg.evaluate("s => localStorage.setItem('visor_session', s)", C["SES"])
  pg.goto(B+"/?entrar=1&interfaz=nueva")
  R["tIndice"]=espera(pg, "() => typeof props !== 'undefined' && props.byParam && props.byParam.get(CANON_PREFIX + 'Nivel') && props.byParam.get(CANON_PREFIX + 'Categoria') && !indiceEnMarcha && models.length > 0 && typeof allRooms !== 'undefined' && allRooms.length >= 4", 90000)
  if R["tIndice"] is not None:
   try:
    pg.wait_for_timeout(2500)   # (que el visor termine de aplicar sus ajustes de arranque: Opciones graficas, imagen)
    # ---------------- a) ANOTAR en el visor normal: Guardar anotacion y Anotaciones guardadas ----------------
    pg.click("#btnAnotar"); espera(pg, "() => AN.activo && !document.getElementById('anPanel').classList.contains('hidden')", 5000)
    R["anBarra"]=pg.evaluate("() => [...document.querySelectorAll('#anPanel button, #anPanel input')].map(x => x.id || x.textContent.trim()).filter(Boolean)")
    pg.mouse.move(420, 300); pg.mouse.down(); pg.mouse.move(520, 340, steps=6); pg.mouse.move(600, 300, steps=6); pg.mouse.up()
    pg.fill("#anTitulo", "Revision de fachada")
    pg.click("#anGuardar")
    R["tGuardaNormal"]=espera(pg, "() => /Guardada/.test(document.getElementById('anEstado').textContent)", 15000)
    pg.click("#anGuardadasBtn")
    R["tListaNormal"]=espera(pg, "() => document.querySelectorAll('#anGuardadas .an-g-item').length === 1 && document.querySelector('#anGuardadas .an-g-item img').naturalWidth > 0", 15000)
    R["listaNormal"]=pg.evaluate(r"() => ({ items: [...document.querySelectorAll('#anGuardadas .an-g-item')].map(i => i.innerText.replace(/\s+/g, ' ')), img: [document.querySelector('#anGuardadas .an-g-item img').naturalWidth, document.querySelector('#anGuardadas .an-g-item img').naturalHeight], movible: document.getElementById('anGuardadas').dataset.flotante === '1' && getComputedStyle(document.getElementById('anGuardadas')).resize, sinTapar: (() => { const a = document.getElementById('anPanel').getBoundingClientRect(), w = document.getElementById('anGuardadas').getBoundingClientRect(); return !(w.left < a.right && w.right > a.left && w.top < a.bottom && w.bottom > a.top); })() })")
    pg.evaluate("() => document.querySelector('#anGuardadas [data-an=cierra]').click()")
    pg.click("#anCerrar"); pg.wait_for_timeout(300)
    # ---------------- b) GRAFICOS: el automatico ----------------
    pg.evaluate("() => { localStorage.removeItem('visor-inmersivo-graficos'); localStorage.removeItem('visor-inmersivo-asistente'); }")
    R["fotoAntes"]=pg.evaluate(FOTO)
    R["ocultosAntes"]=pg.evaluate("() => viewer._ocultos.size")
    pg.click("#btnInmersivo")
    R["tJuego"]=espera(pg, "() => __inmersivo.INM.fase === 'juego'", 30000)
    R["entra"]=pg.evaluate("() => ({ previo: localStorage.getItem('visor-inmersivo-previo'), modo: __inmersivo.INM.graf.modo })")
    R["tSaludo"]=espera(pg, "() => document.getElementById('viCompa').classList.contains('habla')", 8000)
    R["saludo"]=pg.evaluate("() => ({ vis: !document.getElementById('viCompa').classList.contains('hidden'), dice: document.querySelector('#viCompa .vi-compa-dice').innerText })")
    # los avisos se anotan al aparecer (duran unos segundos: con el equipo cargado, el de los graficos puede irse antes de mirarlo)
    pg.evaluate("() => { window.__avisos = []; const z = document.querySelector('#viHud .vi-aviso'); if (z) new MutationObserver(() => { const t = z.textContent; if (t) window.__avisos.push(t); }).observe(z, { childList: true, characterData: true, subtree: true }); }")
    pg.keyboard.down("w")
    R["tMostrador"]=espera(pg, "() => __inmersivo.INM.e.y > 12 && __inmersivo.INM.e.bloqueado", 40000)
    pg.keyboard.up("w")
    R["tAuto"]=espera(pg, "() => { const G = __inmersivo.INM.graf; return G.fps > 0 && (G.nivel === 'bajo' || G.fps >= 24); }", 25000)
    R["auto"]=pg.evaluate(G)
    R["autoAviso"]=pg.evaluate("() => (window.__avisos || []).find(t => /Gráficos en/.test(t)) || document.querySelector('#viHud .vi-aviso').innerText")
    R["autoGuardado"]=pg.evaluate("() => JSON.parse(localStorage.getItem('visor-inmersivo-graficos') || 'null')")
    # ---------------- c) GRAFICOS a mano, en la pausa ----------------
    pg.evaluate("() => __inmersivo.viMenu(true)"); pg.wait_for_timeout(300)
    for n in ["bueno", "regular", "bajo"]:
      pg.evaluate("(n) => document.querySelector('#viMenu button[data-vi-graf=' + n + ']').click()", n); pg.wait_for_timeout(350)
      R["m_"+n]=pg.evaluate(G)
    pg.evaluate("() => document.querySelector('#viMenu button[data-vi-graf=auto]').click()"); pg.wait_for_timeout(350)
    R["m_auto"]=pg.evaluate("() => ({ g: (" + G + ")(), menu: document.querySelector('#viMenu .vi-graf-ahora').innerText, botones: [...document.querySelectorAll('#viMenu button[data-vi-graf]')].map(b => b.innerText + (b.classList.contains('on') ? '*' : '')) })")
    limpia(pg); foto(pg, "v1.383-inmersivo-graficos.png")
    pg.evaluate("() => document.querySelector('#viMenu button[data-vi-graf=bueno]').click()"); pg.wait_for_timeout(300)   # (para las fotos: el dibujo completo)
    pg.keyboard.press("Escape")   # (Esc cierra la pausa y, como es una tecla de verdad, el navegador deja capturar el raton)
    R["tCaptura"]=espera(pg, "() => !!document.pointerLockElement && !__inmersivo.INM.menu", 5000)
    # ---------------- d) LA PALETA con el raton capturado: clic sobre la pizarra (Panel informativo) ----------------
    pg.evaluate(APUNTA, "Panel informativo"); pg.wait_for_timeout(600)
    R["lockAntes"]=pg.evaluate("() => !!document.pointerLockElement")
    pg.mouse.click(640, 360)
    R["tPal"]=espera(pg, "() => !!__inmersivo.INM.pal", 4000)
    R["pal"]=pg.evaluate(r"() => { const P = __inmersivo.INM.pal; return P ? { el: P.id, hoja: P.hoja, punto: P.punto, libre: P.libre, info: document.querySelector('#viPaleta .vi-pal-info').innerText.replace(/\s+/g, ' '), ops: [...document.querySelectorAll('#viPaleta .vi-pal-op')].map(g => [...g.querySelectorAll('text')].map(t => t.textContent).join(' ')), sel: __visorFalso.seleccion.slice(-1)[0] } : null; }")
    R["pizarra"]=pg.evaluate(EL, "Panel informativo")
    pg.mouse.move(700, 300, steps=4); pg.wait_for_timeout(200)
    R["palMueve"]=pg.evaluate("() => __inmersivo.INM.pal ? __inmersivo.INM.pal.sel : null")
    pg.evaluate(APUNTA, "Panel informativo"); pg.wait_for_timeout(500)   # (para la foto: mover el raton para hacer clic gira un poco la vista)
    pg.evaluate("() => { const P = __inmersivo.INM.pal; if (P) { P.vx = 0; P.vy = -90; } document.querySelectorAll('#viPaleta .vi-pal-op').forEach(g => g.classList.toggle('on', g.getAttribute('data-vipal') === '0')); const c = document.querySelector('#viPaleta .vi-pal-cursor'); if (c) { const C = (__inmersivo.VI_PAL ? __inmersivo.VI_PAL.lado : 340) / 2; c.setAttribute('cx', String(C)); c.setAttribute('cy', String(C - 90)); c.style.display = ''; } }")
    limpia(pg); foto(pg, "v1.383-inmersivo-paleta.png")
    # 1: Ver propiedades
    pg.keyboard.press("1")
    R["tProps"]=espera(pg, "() => /parámetros/.test(document.querySelector('#viFicha .vi-ficha-cuenta').innerText)", 8000)
    R["props"]=pg.evaluate(PROPS)
    R["propsPanel"]=pg.evaluate("() => ({ panel: __inmersivo.INM.panel, lock: !!document.pointerLockElement, clic: document.querySelector('#viHud .vi-clic').innerText })")
    pg.fill("#viFicha .vi-ficha-busca", "marca"); pg.wait_for_timeout(200)
    R["propsBusca"]=pg.evaluate(PROPS)
    pg.fill("#viFicha .vi-ficha-busca", ""); pg.wait_for_timeout(150)
    pg.click("#viFicha [data-vi=ficha-copia]"); pg.wait_for_timeout(400)
    R["propsCopia"]=pg.evaluate("() => document.querySelector('#viHud .vi-aviso').innerText")
    limpia(pg); foto(pg, "v1.383-inmersivo-propiedades.png")
    pg.click("#viFicha [data-vi=ficha-x]"); pg.wait_for_timeout(200)
    # 2: Lanzar incidencia (otra vez la paleta sobre la pizarra: un clic en la vista vuelve a capturar el raton; otro, la paleta)
    pg.mouse.click(640, 360); pg.wait_for_timeout(500)
    R["lockVuelve"]=pg.evaluate("() => ({ lock: !!document.pointerLockElement, panel: __inmersivo.INM.panel, pal: !!__inmersivo.INM.pal })")
    pg.evaluate(APUNTA, "Panel informativo"); pg.wait_for_timeout(500)   # (otra vez la cruz sobre la pizarra: al capturar el raton la vista pudo moverse)
    pg.mouse.click(640, 360); espera(pg, "() => !!__inmersivo.INM.pal", 4000)
    R["pal2"]=pg.evaluate("() => __inmersivo.INM.pal && __inmersivo.INM.pal.id")
    pg.keyboard.press("2")
    R["tIncForm"]=espera(pg, "() => !document.getElementById('incForm').classList.contains('hidden') && document.getElementById('incTipo').options.length > 0", 15000)
    R["inc"]=pg.evaluate(r"() => { const w = document.getElementById('viInc'), inc = document.getElementById('inc'), t = document.getElementById('incTitulo'), q = t.getBoundingClientRect(); return { vis: !w.classList.contains('hidden'), dentro: w.contains(inc), sel: document.getElementById('incSel').innerText.replace(/\s+/g, ' '), incSel: (typeof incSel !== 'undefined' && incSel) ? { dbId: incSel.dbId, mi: incSel.mi, punto: incSel.punto, elemento: incSel.elemento } : null, alcanza: document.elementFromPoint(q.left + 10, q.top + q.height / 2) === t, movible: w.dataset.flotante === '1', letra: getComputedStyle(document.getElementById('incNueva')).fontFamily }; }")
    pg.fill("#incTitulo", "Pizarra sin anclaje visible")
    pg.fill("#incDesc", "Revisar fijacion del panel informativo en el hall de ingreso.")
    pg.evaluate(APUNTA, "Panel informativo"); pg.wait_for_timeout(500)
    limpia(pg); foto(pg, "v1.383-inmersivo-incidencia.png")
    R["incHueco"]=hueco(pg)
    pg.click("#incCrear")
    R["tCreada"]=espera(pg, "() => /Creada la incidencia #101/.test(document.getElementById('incMsg').textContent)", 15000)
    R["incCompa"]=pg.evaluate("() => document.querySelector('#viCompa .vi-compa-dice').innerText")
    R["incCamara"]=pg.evaluate("() => { const V = __inmersivo.INM; return { ojo: V.ojo }; }")
    pg.click("#viInc [data-vi=inc-x]"); pg.wait_for_timeout(300)
    R["incVuelta"]=pg.evaluate("() => { const inc = document.getElementById('inc'); return { enHud: !!inc.closest('#viHud'), padre: inc.parentNode && inc.parentNode.id, oculto: inc.classList.contains('hidden') }; }")
    # 3: Ocultar elemento, con el raton LIBRE (como en un equipo sin captura del raton): clic sobre el reloj -> la paleta ahi; clic en "Ocultar elemento"
    pg.mouse.click(640, 360); espera(pg, "() => !!document.pointerLockElement", 3000)   # (seguir caminando)
    pg.keyboard.press("Tab"); pg.wait_for_timeout(300)
    R["tab"]=pg.evaluate("() => ({ lock: !!document.pointerLockElement, panel: __inmersivo.INM.panel, menu: __inmersivo.INM.menu })")
    pg.evaluate("() => { const v = document.getElementById('viewer'); v.requestPointerLock = null; }")
    pg.mouse.click(300, 600); pg.wait_for_timeout(300)   # (con una ventana abierta, el clic en la vista es "seguir": aqui sin captura)
    pg.evaluate(APUNTA, "Panel informativo"); pg.wait_for_timeout(600)   # (el reloj, a la vista)
    reloj=pg.evaluate(PANTALLA, "Reloj de pared")
    pg.mouse.click(reloj["x"], reloj["y"])
    R["tPalLibre"]=espera(pg, "() => !!__inmersivo.INM.pal", 4000)
    R["palLibre"]=pg.evaluate("() => { const P = __inmersivo.INM.pal, p = document.getElementById('viPaleta'), r = p.getBoundingClientRect(); return P ? { el: P.id, libre: p.classList.contains('libre'), centro: [r.left + r.width / 2, r.top + r.height / 2] } : null; }")
    R["reloj"]=pg.evaluate(EL, "Reloj de pared"); R["relojPantalla"]=reloj
    q=pg.evaluate("() => { const t = document.querySelector('#viPaleta .vi-pal-op[data-vipal=\"2\"] text'); const r = t.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }")
    pg.mouse.move(q["x"], q["y"]); pg.wait_for_timeout(150)
    R["hover"]=pg.evaluate("(q) => { const e = document.elementFromPoint(q.x, q.y); const g = e && e.closest ? e.closest('[data-vipal]') : null; return e ? (e.getAttribute('class') || e.tagName) + '|' + (g ? g.getAttribute('data-vipal') : '') : null; }", q)
    pg.mouse.click(q["x"], q["y"]); pg.wait_for_timeout(500)
    R["oculta"]=pg.evaluate("() => ({ ocultos: __inmersivo.INM.ocultos.map(o => o.nom), dice: document.querySelector('#viCompa .vi-compa-dice').innerText, aviso: document.querySelector('#viHud .vi-aviso').innerText })")
    R["ocultaFake"]=pg.evaluate("(r) => viewer._ocultos.has(r.el) && viewer._ocultos.has(r.hoja)", R["reloj"])
    R["rayoReloj"]=pg.evaluate("(r) => { const V = __inmersivo.INM, o = V.ojo, d = { x: r.x - o.x, y: r.y - o.y, z: r.z - o.z }, l = Math.hypot(d.x, d.y, d.z); const h = __inmersivo.viRayo(o, { x: d.x / l, y: d.y / l, z: d.z / l }, 40, null); const t = models[0].getInstanceTree(); return h ? (t.getNodeName(t.getNodeParentId(h.hit.dbId)) || '') + ' a ' + (h.dist).toFixed(2) + ' m' : null; }", R["reloj"])
    limpia(pg); foto(pg, "v1.383-inmersivo-asistente.png")
    pg.evaluate("() => { const v = document.getElementById('viewer'); delete v.requestPointerLock; }")
    # 4: Transparencia de la ventana fija
    ven=pg.evaluate(EL, "Mostrador de recepción")
    pg.evaluate("(i) => __inmersivo.viPaletaAbre(0, i.hoja, { x: i.x, y: i.y, z: i.z })", ven)
    pg.keyboard.press("4"); pg.wait_for_timeout(500)
    R["ventana"]=ven
    R["transp"]=pg.evaluate("() => ({ vis: !document.getElementById('viTransp').classList.contains('hidden'), nom: document.querySelector('#viTransp .vi-tr-nom').innerText, val: document.querySelector('#viTransp .vi-tr-val').innerText, pct: [...TRANSP.pct.entries()], mat: __visorFalso.materiales.slice(-1)[0], movible: document.getElementById('viTransp').dataset.flotante === '1' })")
    pg.click("#viTransp [data-vi-tr='90']"); pg.wait_for_timeout(250)
    R["transp90"]=pg.evaluate("() => ({ val: document.querySelector('#viTransp .vi-tr-val').innerText, pct: [...TRANSP.pct.entries()], mat: __visorFalso.materiales.slice(-1)[0] })")
    pg.click("#viTransp [data-vi-tr='0']"); pg.wait_for_timeout(250)
    R["transp0"]=pg.evaluate("() => ({ val: document.querySelector('#viTransp .vi-tr-val').innerText, pct: [...TRANSP.pct.entries()], mat: __visorFalso.materiales.slice(-1)[0] })")
    pg.evaluate("() => { const r = document.querySelector('#viTransp .vi-tr-rango'); r.value = '60'; r.dispatchEvent(new Event('input', { bubbles: true })); }"); pg.wait_for_timeout(250)
    R["transp60"]=pg.evaluate("() => ({ val: document.querySelector('#viTransp .vi-tr-val').innerText, pct: [...TRANSP.pct.entries()] })")
    limpia(pg); foto(pg, "v1.383-inmersivo-transparencia.png")
    pg.click("#viTransp [data-vi=transp-listo]"); pg.wait_for_timeout(300)
    # 5: Tomar notas (sobre la silla): Anotar encima del recorrido, Guardar anotacion y Anotaciones guardadas
    silla=pg.evaluate(EL, "Silla de oficina")
    pg.evaluate("(i) => __inmersivo.viPaletaAbre(0, i.hoja, { x: i.x, y: i.y, z: i.z })", silla)
    pg.keyboard.press("5"); pg.wait_for_timeout(600)
    R["notas"]=pg.evaluate("() => { const b = document.getElementById('anGuardar'), q = b.getBoundingClientRect(); return { an: AN.activo, lienzoEnVisor: !!document.querySelector('#viewer #anLienzo'), titulo: document.getElementById('anTitulo').value, alcanza: document.elementFromPoint(q.left + 5, q.top + 5) === b, panel: __inmersivo.INM.panel }; }")
    pg.evaluate("() => document.querySelector('#anPanel [data-anh=rect]').click()")
    pg.mouse.move(470, 330); pg.mouse.down(); pg.mouse.move(640, 430, steps=5); pg.mouse.up()
    pg.evaluate("() => document.querySelector('#anPanel [data-anh=flecha]').click()")
    pg.mouse.move(820, 520); pg.mouse.down(); pg.mouse.move(655, 440, steps=5); pg.mouse.up()
    R["trazos"]=pg.evaluate("() => AN.trazos.length")
    pg.click("#anGuardar")
    R["tGuarda"]=espera(pg, "() => /Guardada/.test(document.getElementById('anEstado').textContent)", 15000)
    pg.click("#anGuardadasBtn")
    R["tLista"]=espera(pg, "() => document.querySelectorAll('#anGuardadas .an-g-item').length === 2 && [...document.querySelectorAll('#anGuardadas .an-g-item img')].every(i => i.naturalWidth > 0)", 15000)
    R["lista"]=pg.evaluate(r"() => ({ info: document.querySelector('#anGuardadas .an-g-info').innerText, items: [...document.querySelectorAll('#anGuardadas .an-g-item')].map(i => i.innerText.replace(/\s+/g, ' ')), z: getComputedStyle(document.getElementById('anGuardadas')).zIndex, alcanza: (() => { const b = document.querySelector('#anGuardadas [data-an=ver]'), q = b.getBoundingClientRect(); return document.elementFromPoint(q.left + 4, q.top + 4) === b; })(), sinTapar: (() => { const a = document.getElementById('anPanel').getBoundingClientRect(), w = document.getElementById('anGuardadas').getBoundingClientRect(); return !(w.left < a.right && w.right > a.left && w.top < a.bottom && w.bottom > a.top); })() })")
    limpia(pg); foto(pg, "v1.383-inmersivo-notas.png")
    href=pg.evaluate("() => document.querySelector('#anGuardadas .an-g-item a[download]').getAttribute('href')")
    rd=ctx.request.get(B+href)
    R["descarga"]={"s": rd.status, "tipo": rd.headers.get("content-type"), "disp": rd.headers.get("content-disposition"), "bytes": len(rd.body())}
    pg.evaluate("() => document.querySelector('#anGuardadas .an-g-item [data-an=ver]').click()")
    R["tVer"]=espera(pg, "() => { const i = document.querySelector('#anGuardadas .an-g-lista > div img'); return i && i.naturalWidth > 0; }", 8000)
    R["ver"]=pg.evaluate("() => { const i = document.querySelector('#anGuardadas .an-g-lista > div img'); return [i.naturalWidth, i.naturalHeight, Math.round(i.getBoundingClientRect().width)]; }")
    pg.evaluate("() => document.querySelector('#anGuardadas [data-an=volver]').click()")
    espera(pg, "() => document.querySelectorAll('#anGuardadas .an-g-item').length === 2", 8000)
    pg.evaluate("() => { const it = [...document.querySelectorAll('#anGuardadas .an-g-item')].find(i => /Revision de fachada/.test(i.innerText)); it.querySelector('[data-an=borra]').click(); }")
    R["tBorra"]=espera(pg, "() => document.querySelectorAll('#anGuardadas .an-g-item').length === 1", 8000)
    pg.evaluate("() => document.querySelector('#anGuardadas [data-an=cierra]').click()")
    pg.click("#anCerrar"); pg.wait_for_timeout(300)
    # ---------------- e) EL ASISTENTE: T abre su chat sobre el recorrido ----------------
    pg.mouse.click(640, 360); pg.wait_for_timeout(400)   # (seguir caminando: vuelve a capturar el raton)
    pg.evaluate(APUNTA, "Panel informativo"); pg.wait_for_timeout(500)
    pg.keyboard.press("t"); pg.wait_for_timeout(800)
    R["chat"]=pg.evaluate(r"() => { const p = document.getElementById('iaPanel'), r = p.getBoundingClientRect(), e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height - 30); let ctx = ''; try { ctx = asistenteContexto(); } catch (x) {} const m = /.modoInmersivo.:(\{.*?\}\}?)[,}]/.exec(ctx); return { vis: !p.classList.contains('hidden'), z: getComputedStyle(p).zIndex, encima: p.contains(e), lock: !!document.pointerLockElement, pantalla: /PANTALLA ACTUAL: el MODO INMERSIVO/.test(ctx), inm: m ? m[1] : '' }; }")
    limpia(pg); foto(pg, "v1.383-inmersivo-chat.png")
    pg.evaluate("() => document.getElementById('iaPanel').classList.add('hidden')")
    # el asistente oculto (y que se recuerde) y otra vez visible; en tercera persona se pone junto al personaje
    pg.evaluate("() => __inmersivo.viMenu(true)"); pg.wait_for_timeout(250)
    pg.evaluate("() => document.querySelector('#viMenu button[data-vi=compa]').click()"); pg.wait_for_timeout(200)
    R["compaOculto"]=pg.evaluate("() => ({ oculto: document.getElementById('viCompa').classList.contains('hidden'), guardado: localStorage.getItem('visor-inmersivo-asistente'), boton: document.querySelector('#viMenu button[data-vi=compa]').innerText })")
    pg.evaluate("() => document.querySelector('#viMenu button[data-vi=compa]').click()"); pg.wait_for_timeout(200)
    R["compaVuelve"]=pg.evaluate("() => !document.getElementById('viCompa').classList.contains('hidden')")
    pg.evaluate("() => __inmersivo.viMenu(false)"); pg.wait_for_timeout(300)
    c1=pg.evaluate("() => { const r = document.getElementById('viCompa').getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top)]; }")
    pg.keyboard.press("v"); pg.wait_for_timeout(500)
    c2=pg.evaluate("() => { const r = document.getElementById('viCompa').getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), document.getElementById('viHud').classList.contains('vi-tercera')]; }")
    R["compaTercera"]=[c1, c2]
    pg.keyboard.press("v"); pg.wait_for_timeout(300)
    # ---------------- f) E: las propiedades de lo que se mira (como antes) ----------------
    pg.evaluate(APUNTA, "Panel informativo"); pg.wait_for_timeout(500)
    pg.keyboard.press("e")
    espera(pg, "() => /parámetros/.test(document.querySelector('#viFicha .vi-ficha-cuenta').innerText)", 8000)
    R["tecE"]=pg.evaluate(PROPS)
    R["ayuda"]=pg.evaluate(r"() => document.querySelector('#viHud .vi-ayuda').innerText.replace(/\s+/g, ' ')")
    # ---------------- g) SALIR: el visor queda como estaba ----------------
    pg.evaluate("() => __inmersivo.viMenu(true)"); pg.wait_for_timeout(250)
    pg.evaluate("() => document.querySelector('#viMenu button[data-vi=salir]').click()"); pg.wait_for_timeout(800)
    R["salida"]=pg.evaluate("() => { const inc = document.getElementById('inc'); return { activo: __inmersivo.INM.activo, foto: __inmersivo.viGrafFoto(), ocultos: viewer._ocultos.size, pct: [...TRANSP.pct.entries()], previo: localStorage.getItem('visor-inmersivo-previo'), incPadre: inc.parentNode && inc.parentNode.id, incEnHud: !!inc.closest('#viHud'), an: AN.activo, hud: !!document.getElementById('viHud'), fs: !!document.fullscreenElement }; }")
    # ---------------- h) si la pagina se cierra a medias: al volver, el visor recupera sus ajustes ----------------
    pg.evaluate("(f) => { localStorage.setItem('visor-inmersivo-previo', JSON.stringify(f)); viewer.hideLines(true); viewer.setQualityLevel(false, false); viewer.setGroundShadow(false); viewer.setProgressiveRendering(false); }", R["fotoAntes"])
    R["aMedias"]=pg.evaluate(FOTO)
    pg.reload()
    R["tVuelta"]=espera(pg, "() => typeof viewer !== 'undefined' && viewer && viewer.prefs && localStorage.getItem('visor-inmersivo-previo') === null && __visorFalso.graf.length > 0", 30000)
    pg.wait_for_timeout(500)
    R["vuelta"]=pg.evaluate("() => ({ lineas: viewer.prefs.get('lineRendering'), prog: viewer._prog, sombra: viewer.prefs.get('groundShadow'), clave: localStorage.getItem('visor-inmersivo-previo') })")
   except Exception as x:
    R["excepcion"]=str(x)[:600]
    try: R["estado"]=pg.evaluate("() => ({ inc: !document.getElementById('viInc').classList.contains('hidden'), pal: __inmersivo.INM.pal && __inmersivo.INM.pal.id, ocultos: __inmersivo.INM.ocultos.map(o => o.nom), panel: __inmersivo.INM.panel })")
    except Exception: pass
  b.close()
print(json.dumps(R))
`);
    const corre = (args, ms) => new Promise((res) => { const h = cp.spawn('python3', args); let o = '', e2 = ''; h.stdout.on('data', t => { o += t; }); h.stderr.on('data', t => { e2 += t; }); const t = setTimeout(() => { h.kill(); }, ms); h.on('close', () => { clearTimeout(t); res({ o, e: e2 }); }); });
    const sal = await corre([path.join(datos, 'v.py'), path.join(datos, 'conf.json')], 900000);
    try { R = JSON.parse(sal.o.trim().split('\n').pop()); } catch (e) { console.log(sal.o.slice(-1500) + sal.e.slice(-3000)); }
  }
  if (R) {
    if (process.env.V384_DEBUG) console.log(JSON.stringify(R, null, 1).slice(0, 20000));
    ok(R.tIndice != null, 'el visor abre el federado (el edificio con su mobiliario) y arma su indice');
    if (R.excepcion) ok(false, 'la prueba en el navegador se corto: ' + R.excepcion.slice(0, 300) + ' ' + JSON.stringify(R.estado || {}));
    console.log('   a) Anotar en el visor de siempre');
    ok(['anTitulo', 'anGuardar', 'anGuardadasBtn'].every(x => (R.anBarra || []).includes(x)), 'la barra de Anotar trae "Guardar anotacion", "Anotaciones guardadas" y el titulo');
    const LN = R.listaNormal || {};
    ok(R.tGuardaNormal != null && R.tListaNormal != null && /Revision de fachada/.test((LN.items || [])[0] || '') && /Erick/.test((LN.items || [])[0] || '') && (LN.img || [])[0] > 0 && LN.movible === 'both' && LN.sinTapar === true,
       'se guarda la anotacion (imagen ' + JSON.stringify(LN.img) + ') y aparece en "Anotaciones guardadas" con su titulo y su autor; la ventana se mueve, se agranda y no tapa la barra de Anotar');
    console.log('   b) Graficos: el automatico');
    const Au = R.auto || {}, Fa = R.fotoAntes || {};
    ok(R.tJuego != null && (R.entra || {}).modo === 'auto' && !!(R.entra || {}).previo, 'por defecto en AUTOMATICO; al entrar se guarda como tenia el visor sus ajustes (por si se cierra la pagina a medias)');
    const debia = Au.fps < 24 ? (Au.bajadas > 0) : true;
    ok(R.tAuto != null && Au.fps > 0 && debia && /Gráficos: (Bueno|Regular|Bajo) \(auto\)/.test(Au.hud || ''),
       'mide el equipo al moverse (' + (Au.fps || 0).toFixed(1) + ' cuadros por segundo en este navegador de prueba, sin tarjeta grafica) y baja solo lo necesario: ahora "' + Au.nivel + '" tras ' + Au.bajadas + ' bajada(s)');
    ok(Au.nivel !== 'bajo' || (Au.foto.prog === true && Au.foto.aa === false && Au.foto.lineas === false && Au.foto.pr < 1), '   en Bajo: dibujo por partes, sin suavizado ni aristas y menos resolucion (pixelRatio ' + (Au.foto || {}).pr + ')');
    const ag = R.autoGuardado || {}, det = ag.det && Object.values(ag.det)[0];
    ok(ag.modo === 'auto' && det && det.nivel === Au.nivel, '   y lo detectado se recuerda en este equipo para este modelo (' + JSON.stringify(det) + ')');
    ok(Au.bajadas === 0 || /Gráficos en (Regular|Bajo) \(automático\)/.test(R.autoAviso || '') || /cuadros por segundo/.test(R.autoAviso || ''), '   y lo dice en pantalla: "' + (R.autoAviso || '') + '"');
    console.log('   c) Graficos a mano');
    const mb = (R.m_bueno || {}).foto || {}, mr = (R.m_regular || {}).foto || {}, mj = (R.m_bajo || {}).foto || {};
    ok((R.m_bueno || {}).nivel === 'bueno' && mb.prog === false && mb.sao === Fa.sao && mb.aa === Fa.aa && mb.lineas === Fa.lineas && mb.sombra === Fa.sombra && Math.abs(mb.pr - Fa.pr) < 0.01,
       'Bueno: el dibujo completo y todo lo demas como lo tenia el visor (' + JSON.stringify(mb) + ')');
    ok((R.m_regular || {}).nivel === 'regular' && mr.prog === false && mr.sao === false && mr.sombra === false && mr.lineas === false && mr.aa === Fa.aa && mr.pr <= Fa.pr,
       'Regular: dibujo completo sin sombras ni aristas (' + JSON.stringify(mr) + ')');
    ok((R.m_bajo || {}).nivel === 'bajo' && mj.prog === true && mj.aa === false && mj.lineas === false && Math.abs(mj.pr - 650 / 720) < 0.01,
       'Bajo: dibujo por partes y 650 px de alto (pixelRatio ' + mj.pr + ' en la ventana de 720 px)');
    const MA = R.m_auto || {};
    ok(JSON.stringify(MA.botones) === '["Automático*","Bueno","Regular","Bajo"]' && /^Ahora: (Bueno|Regular|Bajo) \(elegido solo\)/.test(MA.menu || ''), 'la pausa: "Graficos: Automatico / Bueno / Regular / Bajo" y lo que hay ahora: "' + MA.menu + '"');
    console.log('   d) La paleta y sus 5 opciones');
    const Pa = R.pal || {}, Pz = R.pizarra || {};
    ok(R.tPal != null && Pa.el === Pz.el && Pa.hoja === Pz.hoja && !Pa.libre && /Panel informativo/.test(Pa.info || '') && JSON.stringify((Pa.ops || []).slice(0, 5)) === JSON.stringify(['Ver propiedades 1', 'Lanzar incidencia 2', 'Ocultar elemento 3', 'Transparencia de elemento 4', 'Tomar notas 5']) && JSON.stringify(Pa.sel) === JSON.stringify([Pz.el]),
       'clic (raton capturado) sobre la pizarra: la PALETA de ESE elemento (el elemento, no su malla suelta), seleccionado en el visor, con sus 5 opciones');
    ok(R.palMueve != null && R.palMueve >= -1, '   moviendo el raton se apunta a una opcion (sector ' + R.palMueve + ')');
    const Pr = R.props || {};
    ok(R.tProps != null && Pr.nom === 'Panel informativo' && /^7 parámetros en 2 grupo\(s\)$/.test(Pr.cuenta) && Pr.filas === 7 && JSON.stringify(Pr.grupos) === '["Elemento 5","Item 2"]',
       '1 · Ver propiedades: TODOS sus parametros (' + Pr.cuenta + ': ' + JSON.stringify(Pr.grupos) + '), los mismos que tiene el elemento en el indice de "Llenado"');
    ok((R.propsPanel || {}).panel === 'props' && (R.propsPanel || {}).lock === false && /seguir caminando/.test((R.propsPanel || {}).clic || ''), '   el cursor queda libre para usar la ventana ("' + (R.propsPanel || {}).clic + '")');
    ok(/^1 de 7 parámetros$/.test((R.propsBusca || {}).cuenta || '') && /^Copiadas 7 propiedades/.test(R.propsCopia || ''), '   con buscador ("marca": ' + (R.propsBusca || {}).cuenta + ') y "Copiar" (' + R.propsCopia + ')');
    const In = R.inc || {}, Po = R.post || {}, An = Po.ancla || {};
    ok((R.lockVuelve || {}).lock === true && (R.lockVuelve || {}).panel === '' && !(R.lockVuelve || {}).pal, 'un clic en la vista vuelve a caminar (captura el raton) y no abre la paleta');
    ok(R.tIncForm != null && In.vis && In.dentro && In.incSel && In.incSel.dbId === Pz.el && /Panel informativo/.test(In.sel) && In.alcanza && In.movible,
       '2 · Lanzar incidencia: el panel de incidencias de siempre, ENCIMA del recorrido, con el formulario abierto y la pizarra ya situada: "' + (In.sel || '').slice(0, 80) + '"');
    ok(!/Cinzel/.test(In.letra || '') , '   y se ve como en el visor (no toma la letra del HUD)');
    ok(R.incHueco === null || R.incHueco === 'sin PIL', '   y el modelo se sigue viendo alrededor de la ventana: ninguna franja sin dibujar en la pantalla' + (R.incHueco === 'sin PIL' ? ' (sin PIL: no se mira)' : (R.incHueco ? ' (hueco en ' + JSON.stringify(R.incHueco) + ')' : '')));
    const ojo = (R.incCamara || {}).ojo || {};
    ok(R.tCreada != null && An.dbId === Pz.el && /Panel informativo/.test(An.elemento || '') && An.punto && Math.abs(An.punto.y - 17.98) < 0.1 && Po.titulo === 'Pizarra sin anclaje visible' && /^data:image\/jpeg/.test(Po.miniatura || ''),
       '   al pulsar Crear sale como siempre: su ancla es la pizarra, en el punto donde se apunto (y=' + (An.punto ? An.punto.y.toFixed(2) : '?') + '), con la foto de la vista del recorrido');
    ok(/Creada la incidencia #101/.test(R.incCompa || ''), '   y el asistente lo celebra: "' + R.incCompa + '"');
    ok((R.incVuelta || {}).enHud === false && (R.incVuelta || {}).padre === 'layout', '   al cerrar la ventana, el panel de incidencias vuelve a su sitio');
    ok((R.tab || {}).lock === false && (R.tab || {}).menu === false && (R.tab || {}).panel === 'cursor', 'Tab suelta el cursor (para usar las ventanas) sin abrir la pausa');
    const Pl = R.palLibre || {}, Rl = R.reloj || {}, Rp = R.relojPantalla || {};
    ok(R.tPalLibre != null && Pl.el === Rl.el && Pl.libre && Math.abs(Pl.centro[0] - Rp.x) < 2 && Math.abs(Pl.centro[1] - Rp.y) < 2, 'raton LIBRE (o tactil): clic sobre el reloj -> la paleta se abre AHI, sobre el reloj');
    ok(/vi-pal-sec\|2/.test(R.hover || '') && JSON.stringify((R.oculta || {}).ocultos) === '["Reloj de pared"]' && R.ocultaFake === true,
       '3 · Ocultar elemento (clic en la opcion): el reloj se oculta en el visor');
    ok(R.rayoReloj && !/Reloj/.test(R.rayoReloj), '   y deja de ser solido: el rayo pasa y da en "' + R.rayoReloj + '"');
    ok(/oculté «Reloj de pared»/.test((R.oculta || {}).dice || '') && /Mostrar ocultos \(1\)/.test((R.oculta || {}).aviso || ''), '   el asistente lo cuenta: "' + (R.oculta || {}).dice + '"');
    const T0 = R.transp || {}, Vn = R.ventana || {};
    ok(T0.vis && T0.nom === 'Mostrador de recepción' && T0.val === '60 %' && JSON.stringify(T0.pct) === JSON.stringify([[Vn.el, 60]]) && T0.mat && T0.mat[0] === Vn.hoja && Math.abs(T0.mat[1] - 0.4) < 0.001 && T0.movible,
       '4 · Transparencia: el mostrador al 60 % con la transparencia de Visor con filtros (su material a opacidad 0,40), en una ventanita que se mueve');
    ok((R.transp90 || {}).val === '90 %' && Math.abs(((R.transp90 || {}).mat || [])[1] - 0.1) < 0.001 && (R.transp0 || {}).val === 'sin transparencia' && JSON.stringify((R.transp0 || {}).pct) === '[]' && ((R.transp0 || {}).mat || [])[1] === 1 && (R.transp60 || {}).val === '60 %',
       '   se gradua (90 %), se quita (vuelve su material) y se pone con la barra (60 %)');
    const No = R.notas || {}, Li = R.lista || {};
    ok(No.an && No.lienzoEnVisor && No.alcanza && No.titulo === 'Silla de oficina · HALL DE INGRESO · Primer Nivel' && R.trazos === 2,
       '5 · Tomar notas: Anotar sobre la vista del recorrido (su barra encima), con el titulo propuesto "' + No.titulo + '"; se dibuja (2 trazos)');
    ok(R.tGuarda != null && R.tLista != null && (Li.items || []).length === 2 && /Silla de oficina · HALL DE INGRESO · Primer Nivel Erick · .*modo inmersivo Primer Nivel · HALL DE INGRESO · Silla de oficina/.test((Li.items || [])[0] || '') && +Li.z >= 9650 && Li.alcanza && Li.sinTapar === true,
       '   "Guardar anotacion" la guarda y "Anotaciones guardadas" la muestra (con donde se tomo), encima del recorrido: "' + ((Li.items || [])[0] || '').slice(0, 120) + '"');
    const De = R.descarga || {};
    ok(De.s === 200 && De.tipo === 'image/jpeg' && /^attachment; filename="anotacion-\d{4}-\d{2}-\d{2}-silla-de-oficina-hall-de-ingreso-primer-nivel\.jpg"$/.test(De.disp || '') && De.bytes > 5000,
       '   "Descargar": la imagen (' + De.bytes + ' bytes, ' + De.disp + ')');
    ok(R.tVer != null && (R.ver || [])[0] === 1280 && (R.ver || [])[1] === 720 && R.tBorra != null, '   "Ver" la muestra en grande (1280 x 720) y "Eliminar" la quita');
    console.log('   e) El asistente');
    ok(R.tSaludo != null && (R.saludo || {}).vis && /¡Hola, Erick! Te acompaño en el recorrido/.test((R.saludo || {}).dice || ''), 'el asistente aparece delante al entrar y saluda: "' + ((R.saludo || {}).dice || '').slice(0, 90) + '"');
    const Ch = R.chat || {};
    ok(Ch.vis && +Ch.z >= 9700 && Ch.encima && Ch.lock === false && Ch.pantalla && /"nivel":"Primer Nivel"/.test(Ch.inm || '') && /"ambiente":"101 · HALL DE INGRESO"/.test(Ch.inm || '') && /"elemento":"Panel informativo"/.test(Ch.inm || ''),
       'T: el chat del asistente de siempre ENCIMA del recorrido, y el asistente sabe donde estas y que miras: ' + (Ch.inm || '').slice(0, 160));
    ok((R.compaOculto || {}).oculto && (R.compaOculto || {}).guardado === 'oculto' && /Asistente: oculto/.test((R.compaOculto || {}).boton || '') && R.compaVuelve === true, 'en la pausa se oculta (y se recuerda en este equipo) y se vuelve a mostrar');
    const CT = R.compaTercera || [[0, 0], [0, 0, false]];
    ok(CT[1][2] === true && (CT[0][0] !== CT[1][0] || CT[0][1] !== CT[1][1]), '   en tercera persona se pone junto al personaje (' + JSON.stringify(CT) + ')');
    console.log('   f) Lo de siempre');
    ok((R.tecE || {}).nom === 'Panel informativo' && /7 parámetros/.test((R.tecE || {}).cuenta || ''), 'E: las propiedades completas de lo que se mira');
    ok(/Clic sobre un elemento: paleta · E: propiedades · T: asistente/.test(R.ayuda || '') && /Tab: cursor/.test(R.ayuda || ''), 'la ayuda en pantalla lo cuenta: "' + (R.ayuda || '').slice(0, 160) + '"');
    const Sa = R.salida || {};
    ok(Sa.activo === false && JSON.stringify(Sa.foto) === JSON.stringify(R.fotoAntes) && Sa.previo === null && !Sa.hud,
       'al SALIR, el visor queda con SUS ajustes de dibujo de antes: ' + JSON.stringify(Sa.foto));
    ok(Sa.ocultos === R.ocultosAntes && JSON.stringify(Sa.pct) === '[]' && Sa.incPadre === 'layout' && !Sa.incEnHud && Sa.an === false,
       '   y deshace lo hecho con la paleta: el reloj vuelve a verse, la ventana sin transparencia, Anotar cerrado y el panel de incidencias en su sitio');
    const Vu = R.vuelta || {};
    ok(R.tVuelta != null && Vu.lineas === R.fotoAntes.lineas && Vu.prog === R.fotoAntes.prog && Vu.sombra === R.fotoAntes.sombra && Vu.clave === null && (R.aMedias || {}).lineas === false,
       'si la pagina se cerro con el modo abierto, al volver el visor recupera sus ajustes (aristas, sombra, dibujo por partes)');
    ok(!(R.err || []).length, 'sin errores de JavaScript en el visor' + ((R.err || []).length ? ': ' + R.err.join(' | ').slice(0, 300) : ''));
  } else if (listo && tres) ok(false, 'el visor corre en el navegador');
  pr.kill(); aps.close(); try { fs.unlinkSync(envoltorio); } catch (e) {}
  fs.rmSync(datos, { recursive: true, force: true });
  if (fallos) { console.log('\n== ' + fallos + ' FALLOS =='); process.exit(1); }
  console.log('\n== v1.383 EN ORDEN ==');
})();
