/*
 * BATERIA v1.404 — LOS VISITANTES SIN INTERFAZ ANTIGUA, SIN INFORMES AUTOMATICOS Y SIN MODO INMERSIVO; Y AL VOLVER A
 * ENTRAR, EL VISOR SE REABRE EN LA INTERFAZ NUEVA. (Base: v1.403)
 *   0. Donde esta cada cosa.
 *   1. Las funciones puras del servidor: la ruta como la lee el servidor de archivos, la pagina del visor, lo vetado al
 *      visitante, el dato de la direccion y la misma direccion en la interfaz nueva.
 *   2. El servidor REAL (con un Autodesk de mentira, tambien para iniciar sesion): que abre a quien un visitante, un
 *      miembro y el administrador (la interfaz, el codigo del modo inmersivo, las rutas de informes e inmersivo), las
 *      variantes de la direccion que el servidor de archivos igual entrega, y la vuelta del inicio de sesion de Autodesk.
 *   3. El visor REAL en un navegador (app.js, interfaz-nueva.js, modo-inmersivo.js... tal cual, con la biblioteca de
 *      Autodesk de mentira):
 *      A. Erick vuelve a entrar al visor, Autodesk le pide iniciar sesion: vuelve a la interfaz NUEVA y su modelo se
 *         reabre ahi (antes: la antigua).
 *      B. "Interfaz antigua" de Opciones, a proposito, sigue abriendo la antigua (y al recargar sigue en ella).
 *      C. La direccion pelada ("/") abre la nueva y reabre el modelo; el modo inmersivo y los informes del administrador,
 *         como siempre; las guardas del codigo (por si a un visitante le llegara el codigo de verdad).
 *      D. El VISITANTE: la antigua pedida a proposito le abre la nueva; en Opciones "Interfaz antigua" inactiva; en el
 *         visor "Modo inmersivo" inactivo y sin su codigo; en la portada "Informes automaticos" inactivo y apagado a la
 *         vista; sus rutas le dicen 403; y una pagina antigua que no pasa por el servidor se va sola a la nueva.
 *      E. Una pagina antigua repuesta por el navegador ("Atras") cuando la sesion ya es de visitante: se va a la nueva.
 */
const fs = require('fs'), vm = require('vm'), cp = require('child_process'), os = require('os'), path = require('path'), http = require('http');
const { VISOR_FALSO, threeMin, b64 } = require('./pruebas-datos/autodesk-de-mentira');
const { declaracion } = require('./reporte-forma');
let fallos = 0;
const ok = (c, m) => { if (c) console.log('  OK  ' + m); else { console.log('FALLO ' + m); fallos++; } };
const leer = (f) => fs.readFileSync(f, 'utf8');
const espera = (ms) => new Promise(r => setTimeout(r, ms));
const srv = leer('server.js'), html = leer('public/index.html'), opc = leer('public/opciones.html'), mod = leer('public/js/modulos.js');
const vi = leer('public/js/modo-inmersivo.js'), inf = leer('public/js/informes.js'), inn = leer('public/js/interfaz-nueva.js'), css = leer('public/main.css');

(async () => {
  console.log('--- 0. Donde esta ---');
  ok(srv.includes("if ((req.method !== 'GET' && req.method !== 'HEAD') || !esPaginaVisor(req.path)) return next();") &&
     srv.includes("if (i === 'nueva' || (i === 'antigua' && !visitante)) {") && srv.includes('res.redirect(conInterfazNueva(req.originalUrl, rutaNormal(req.path)));'),
     'servidor: la pagina del visor sin interfaz va a la NUEVA; la antigua solo pedida a proposito, y nunca para visitantes');
  ok(srv.includes("return res.redirect('/?entrar=1&interfaz=nueva');   // v1.404") && srv.includes("if (vetadoAlVisitante(req.path)) {   // v1.404") && srv.includes("res.set('Cache-Control', 'no-store');"),
     '   el modo documentacion del visitante, a la nueva; el codigo del modo inmersivo, vacio para el visitante (y sin guardarse en el navegador)');
  ok((srv.match(/return res\.status\(403\)\.json\(\{ error: 'solo-miembros', mensaje: MSG_INMERSIVO_VISITANTE \}\);   \/\/ v1\.404/g) || []).length === 2 &&
     (srv.match(/return res\.status\(403\)\.json\(\{ error: 'solo-miembros', mensaje: MSG_INFORMES_VISITANTE \}\);   \/\/ v1\.404/g) || []).length === 2,
     '   403 al visitante en lo que lee el modo inmersivo (entrada fijada, planos emplazados) y en las interferencias programadas de los informes');
  ok(srv.includes('function paginaVisor(visitante) {') && srv.includes("const ETIQUETA_INMERSIVO = /<script\\b[^>]*modo-inmersivo[^>]*>[\\s\\S]*?<\\/script>/gi;") &&
     srv.includes("return res.set('Cache-Control', 'no-store').type('html').send(paginaVisor(visitante));"),
     '   la pagina del visor la entrega el servidor sin guardarse en el navegador (no-store), y al visitante sin la etiqueta del modo inmersivo');
  ok(srv.includes("const SIN_GUARDAR = new Set(['/api/whoami', '/api/acceso/soy', '/api/acceso/quien', '/api/acceso/marca', '/api/auth/token', '/api/auth/quien', '/api/hubs']);") &&
     srv.includes('(!v.deVisitante || x.deVisitante));') && srv.includes('if (req.session && req.session.visitante && !VISTAS[i].deVisitante && !esAdmin)'),
     '   quien eres, tu token, tu marca de agua y tus centros tampoco se guardan en el navegador; un visitante no reemplaza ni borra vistas de miembros');
  ok(srv.includes("req.session.visitante = false;   // v1.404") && srv.includes('filter(v => vigEsTarea(v.nombre) && !v.deVisitante)') && srv.includes('if (req.session && req.session.visitante) v.deVisitante = true;'),
     '   el administrador que entra tras un visitante deja de serlo; las vistas de un visitante no son tareas de los informes');
  ok(opc.includes("$('opInterfazNueva').onclick = () => { location.href = '/?entrar=1&portada=mapa&interfaz=antigua'; };") &&
     opc.includes("['opAvance', 'opCalidad', 'opNats', 'opVisorDocs', 'opPortal', 'opModelos', 'opInterfazNueva'].forEach"),
     'Opciones: "Interfaz antigua" pide la antigua (interfaz=antigua) y al visitante le queda inactiva');
  ok(mod.includes("['portadaDocs', 'portadaWf', 'portadaInformes', 'btnInfoDoc', 'btnEntregables', 'inDocProy', 'btnInmersivo'].forEach"), 'visor: "Modo inmersivo" inactivo para el visitante (con los de la v1.347)');
  ok(vi.includes("if (viEsVisitante()) { alert('El modo inmersivo no está disponible para visitantes.'); return; }") && inf.includes("if (typeof SOY_VISITANTE !== 'undefined' && SOY_VISITANTE === true) { alert('Los informes automáticos no están disponibles para visitantes.'); return; }"),
     'y el codigo tampoco los abre a un visitante (viEntra, infAbre)');
  ok(inn.includes('function inMiraVisitante(alVolver) {') && inn.includes("window.addEventListener('pageshow', (ev) => { if (ev && ev.persisted) inMiraVisitante(true); });") && inn.includes("return '/' + location.pathname.replace(/^\\/+/, '') + '?' + q.toString() + location.hash;") && css.includes('#portadaInformes:disabled { opacity: .4; cursor: not-allowed; }'),
     'la interfaz antigua manda al visitante a la nueva (tambien la que repone el navegador); "Informes automaticos" inactivo se ve apagado');
  ok(/js\/interfaz-nueva\.js\?v=547/.test(html) && /js\/modo-inmersivo\.js\?v=547/.test(html) && /main\.css\?v=547/.test(html) && !/\?v=473/.test(html) && /interfaz-nueva\.css\?v=547/.test(inn), 'token de cache 474');

  console.log('--- 1. Funciones puras del servidor ---');
  const S = { URL, URLSearchParams, String, path, decodeURIComponent }; vm.createContext(S);
  vm.runInContext(['rutaNormal', 'esPaginaVisor', 'vetadoAlVisitante', 'consultaDe', 'paramDe', 'conInterfazNueva'].map(n => declaracion(srv, n)).join('\n'), S);
  const F = vm.runInContext('({ rutaNormal, esPaginaVisor, vetadoAlVisitante, paramDe, conInterfazNueva })', S);
  ok(['/', '/index.html', '//', '/./', '/%69ndex.html', '//index.html', '/x/../index.html', '/.%2Findex.html'].every(F.esPaginaVisor) && !['/index.html/', '/INDEX.html', '/opciones', '/js/app.js', '/index.htm'].some(F.esPaginaVisor),
     'la pagina del visor, tambien escrita de otras formas que el servidor de archivos igual entrega (/%69ndex.html, //index.html, /./)');
  ok(['/js/modo-inmersivo.js', '/js//modo-inmersivo.js', '/js/./modo-inmersivo.js', '/js/modo-inmersivo%2Ejs', '/js%2Fmodo-inmersivo.js', '/js/x/../modo-inmersivo.js', '/js/MODO-INMERSIVO.js', '/js/modo-inmersivo.min.js'].every(F.vetadoAlVisitante) &&
     !['/js/app.js', '/js/modo-inmersivo.jsx', '/js/informes.js', '/', '/js/modo-inmersivo.js/'].some(F.vetadoAlVisitante),
     'lo vetado al visitante: el codigo del modo inmersivo, se pida como se pida; nada mas');
  const CI = F.conInterfazNueva;
  ok(CI('/', '/') === '/?interfaz=nueva' && CI('/?entrar=1&portada=mapa', '/') === '/?entrar=1&portada=mapa&interfaz=nueva' &&
     CI('/?entrar=1&portada=mapa&interfaz=antigua', '/') === '/?entrar=1&portada=mapa&interfaz=nueva' && CI('/?interfaz=antigua&interfaz=nueva', '/') === '/?interfaz=nueva' &&
     CI('/?extraer=1&ruta=02_SHARED%2FNWD&carpeta=urn%3Aadsk.wipprod%3Afs.folder%3Aco.NWD', '/') === '/?extraer=1&ruta=02_SHARED%2FNWD&carpeta=urn%3Aadsk.wipprod%3Afs.folder%3Aco.NWD&interfaz=nueva' &&
     CI('/index.html?vista=ab%20c', '/index.html') === '/index.html?vista=ab+c&interfaz=nueva' && CI('//?vista=abc&entrar=1', '/') === '/?vista=abc&entrar=1&interfaz=nueva',
     'la misma direccion en la interfaz nueva: la pagina en su forma limpia y todos sus datos igual (el modelo del portal, la vista del enlace)');
  ok(['//otro.example/x%2F..%2F..?x=1', '/.//otro.example/x%2F..%2F..', '/\\otro.example/..', '//otro.example/'].every(u => /^\/(index\.html)?\?/.test(CI(u, F.rutaNormal(u.split('?')[0])))),
     '   y nunca hacia otro sitio, aunque la ruta llegue como "//otro-sitio/..." (antes la Location podia empezar con "//")');
  const comoVisor = (u) => new URLSearchParams(new URL(u, 'http://x').search).get('interfaz') || '';
  const casos = ['/?interfaz=nueva', '/??interfaz=nueva&entrar=1', '/?%69nterfaz=nueva', '/?interfaz=nueva#x', '/?a=1?interfaz=nueva', '/?interfaz=nu%65va', '/?&interfaz=antigua', '/index.html?x=?&interfaz=nueva'];
  ok(casos.every(u => F.paramDe(u.split('#')[0], 'interfaz') === comoVisor(u)), 'el servidor lee la interfaz de la direccion EXACTAMENTE como el visor (tambien con "??", codificada o con "?" de mas): ' + casos.map(u => u + '=' + (F.paramDe(u.split('#')[0], 'interfaz') || '-')).join(' '));
  ok(new URLSearchParams(CI('/??interfaz=nueva&entrar=1', '/').split('?').slice(1).join('?')).get('interfaz') === 'nueva' && comoVisor(CI('/??interfaz=nueva&entrar=1', '/')) === 'nueva', '   y la direccion a la que manda, el visor la lee como interfaz nueva');
  ok(F.paramDe('/?interfaz=antigua&interfaz=nueva', 'interfaz') === 'antigua' && F.paramDe('/?modo=docs&modo=docs', 'modo') === 'docs' && F.paramDe('/?modo=%64ocs', 'modo') === 'docs' && F.paramDe('/', 'modo') === '',
     'el dato de la direccion, leido COMO EL VISOR (el primero, decodificado): ?modo=docs&modo=docs ya no pasa');

  console.log('--- 2. El servidor real ---');
  const VFED = 'urn:adsk.wipprod:fs.file:vf.ITEMFED?version=7', IFED = 'urn:adsk.wipprod:dm.lineage:ITEMFED';
  // el APS de mentira (centros y proyectos de la portada) y el inicio de sesion de Autodesk de mentira
  const aps = http.createServer((req, res2) => {
    req.resume(); req.on('end', () => {
      const u = decodeURIComponent(req.url.split('?')[0]);
      const j = (x, c) => { res2.writeHead(c || 200, { 'Content-Type': 'application/json' }); res2.end(JSON.stringify(x)); };
      if (u === '/project/v1/hubs') return j({ data: [{ type: 'hubs', id: 'b.h1', attributes: { name: 'GHEMET' } }], links: {} });
      if (u === '/project/v1/hubs/b.h1/projects') return j({ data: [{ type: 'projects', id: 'b.p1', attributes: { name: '100017-E.S. SECHURA' } }], links: {} });
      j({ errors: [{ detail: 'no existe en el APS de mentira' }] }, 404);
    });
  });
  await new Promise(r0 => aps.listen(0, '127.0.0.1', r0));
  const AUT = { authorize: [], token: [], perfil: 0 };
  const aut = http.createServer((req, res2) => {
    let cu = ''; req.on('data', t => { cu += t; }); req.on('end', () => {
      const u = new URL(req.url, 'http://x');
      const j = (x, c) => { res2.writeHead(c || 200, { 'Content-Type': 'application/json' }); res2.end(JSON.stringify(x)); };
      if (u.pathname === '/authorize') { AUT.authorize.push(u.search); res2.writeHead(302, { Location: (u.searchParams.get('redirect_uri') || '') + '?code=codigo-de-prueba' }); return res2.end(); }
      if (u.pathname === '/token' && req.method === 'POST') { const b = new URLSearchParams(cu); AUT.token.push(b.get('grant_type') + ':' + (b.get('code') || '')); return j({ access_token: 'tk-autodesk-' + AUT.token.length, refresh_token: 'rt-autodesk', expires_in: 3600, token_type: 'Bearer' }); }
      if (u.pathname === '/userinfo') { AUT.perfil++; return j({ email: 'erick.torres@anin.gob.pe', name: 'Erick Torres' }); }
      j({ error: 'no existe' }, 404);
    });
  });
  await new Promise(r0 => aut.listen(0, '127.0.0.1', r0));
  const AUTH = 'http://127.0.0.1:' + aut.address().port;
  const datos = fs.mkdtempSync(path.join(os.tmpdir(), 'v405-')), puerto = 43100 + Math.floor(Math.random() * 90), B = 'http://127.0.0.1:' + puerto;
  const env = Object.assign({}, process.env, { PORT: String(puerto), DATOS_DIR: datos, HORA_CIERRE: '24', HORA_APERTURA: '0', ADMIN_USER: 'admin', ADMIN_PASS: 'clave-de-prueba', PRUEBA_SESION: '1',
    APS_API_BASE: 'http://127.0.0.1:' + aps.address().port, APS_AUTH_BASE: AUTH, APS_PERFIL: AUTH + '/userinfo', APS_CALLBACK_URL: B + '/api/auth/callback', APS_CLIENT_ID: 'cid-prueba', APS_CLIENT_SECRET: 'sec-prueba',
    VISITANTE_USUARIO: 'visita.prueba', VISITANTE_CLAVE: 'ClaveVisita123', LMV_VERSION: '7.99' });
  delete env.GH_TOKEN; delete env.GH_REPO; delete env.DATOS_CLAVE; delete env.VISOR_ACCESO;
  const envoltorio = path.join(process.cwd(), '_srv-prueba-v405.js');
  fs.writeFileSync(envoltorio, srv.replace("const API_BASE = 'https://developer.api.autodesk.com';", "const API_BASE = process.env.APS_API_BASE || 'https://developer.api.autodesk.com';")
    .replace("const AUTH_BASE = 'https://developer.api.autodesk.com/authentication/v2';", "const AUTH_BASE = process.env.APS_AUTH_BASE || 'https://developer.api.autodesk.com/authentication/v2';")
    .split("fetch('https://api.userprofile.autodesk.com/userinfo',").join("fetch(process.env.APS_PERFIL || 'https://api.userprofile.autodesk.com/userinfo',"));
  const pr = cp.spawn(process.execPath, [envoltorio], { env, cwd: process.cwd() }); let log = ''; pr.stdout.on('data', t => { log += t; }); pr.stderr.on('data', t => { log += t; });
  const jar = {};
  // (las cookies se UNEN por nombre: una respuesta que solo siembra el identificador del navegador no borra la sesion)
  const galleta = (quien) => Object.entries(jar[quien] || {}).map(([k, v]) => k + '=' + v).join('; ');
  const pide = (quien, m, rt, cuerpo, extra) => new Promise((resv) => { const q = http.request({ host: '127.0.0.1', port: puerto, path: rt, method: m, timeout: 15000, headers: Object.assign({ Accept: 'application/json' }, jar[quien] ? { Cookie: galleta(quien) } : {}, cuerpo != null ? { 'Content-Type': 'application/json' } : {}, extra || {}) }, (x) => {
    let b = ''; x.on('data', t => { b += t; }); x.on('end', () => { for (const v of x.headers['set-cookie'] || []) { const par = v.split(';')[0], i = par.indexOf('='); const o = jar[quien] = jar[quien] || {}; if (/expires=Thu, 01 Jan 1970/i.test(v) || par.slice(i + 1) === '') delete o[par.slice(0, i)]; else o[par.slice(0, i)] = par.slice(i + 1); } let j = null; try { j = JSON.parse(b); } catch (e) {} resv({ s: x.statusCode, j, b, h: x.headers, donde: x.headers.location || '' }); }); });
    q.on('error', () => resv({ s: 0, h: {}, b: '' })); q.on('timeout', () => { q.destroy(); resv({ s: 0, h: {}, b: '' }); }); if (cuerpo != null) q.write(JSON.stringify(cuerpo)); q.end(); });
  const pagina = (quien, rt) => pide(quien, 'GET', rt, null, { Accept: 'text/html' });
  let listo = false; for (let i = 0; i < 80 && !listo; i++) { await espera(400); listo = (await pide('x', 'GET', '/acceso')).s === 200; }
  ok(listo, 'el servidor arranca'); if (!listo) console.log(log.slice(-1500));
  const ES_NUEVA = (r) => r.s === 200 && r.b.includes('js/interfaz-nueva.js?v=547') && r.b.includes('id="btnInmersivo"');
  if (listo) {
    // --- las tres personas ---
    await pide('adm', 'POST', '/api/acceso/admin', { usuario: 'admin', clave: 'clave-de-prueba' });
    await pide('adm', 'POST', '/api/__prueba/sesion-autodesk', { token: 'tk-a', nombre: 'Erick', portal: true });
    await pide('vis', 'POST', '/api/acceso/entrar', { codigo: 'visita.prueba', clave: 'ClaveVisita123', tipo: 'visitante' });
    await pide('vis', 'POST', '/api/__prueba/sesion-autodesk', { token: 'tk-v', nombre: 'Visitante' });
    const inv = await pide('adm', 'POST', '/api/acceso/invitar', { correo: 'nora@anin.gob.pe', nombre: 'Nora', clave: 'Clave-Nora-1' });
    const en = await pide('mie', 'POST', '/api/acceso/entrar', { codigo: 'nora@anin.gob.pe', clave: 'Clave-Nora-1' });
    await pide('mie', 'POST', '/api/__prueba/sesion-autodesk', { token: 'tk-m', nombre: 'Nora' });
    const soyV = await pide('vis', 'GET', '/api/acceso/soy'), soyM = await pide('mie', 'GET', '/api/acceso/soy');
    ok(inv.s === 200 && en.s === 200 && soyV.j && soyV.j.visitante === true && soyM.j && soyM.j.visitante === false && soyM.j.admin === false, 'entran un visitante, un miembro (Nora, con licencia) y el administrador');

    console.log('   a) el visitante');
    const v1 = await pagina('vis', '/'), v2 = await pagina('vis', '/?entrar=1&portada=mapa&interfaz=antigua'), v3 = await pagina('vis', '/index.html?interfaz=antigua');
    ok(v1.s === 302 && v1.donde === '/?interfaz=nueva' && v2.s === 302 && v2.donde === '/?entrar=1&portada=mapa&interfaz=nueva' && v3.s === 302 && v3.donde === '/index.html?interfaz=nueva',
       'la interfaz ANTIGUA, aunque la pida a proposito, se le abre en la nueva (' + [v1.donde, v2.donde, v3.donde].join(' · ') + ')');
    const variantes = ['/%69ndex.html?interfaz=antigua', '//index.html?interfaz=antigua', '/./?interfaz=antigua', '/?interfaz=antigua&interfaz=nueva', '/?interfaz=Antigua'];
    const rv = []; for (const x of variantes) rv.push(await pagina('vis', x));
    const seguidas = []; for (const r of rv) seguidas.push(await pagina('vis', r.donde));
    ok(rv.every(r => r.s === 302 && /[?&]interfaz=nueva(&|$)/.test(r.donde) && !/antigua/i.test(r.donde)) && seguidas.every(ES_NUEVA),
       '   tampoco escrita de otra forma (/%69ndex.html, //index.html, /./, dos veces el dato): siempre a la nueva, que si abre (' + rv.map(r => r.s + ' ' + r.donde).join(' · ') + ')');
    const raro1 = await pagina('vis', '/.//otro.example/x%2F..%2F..?interfaz=antigua&entrar=1'), raro2 = await pagina('vis', '//?vista=abc&entrar=1');
    ok(raro1.s === 302 && raro1.donde === '/?interfaz=nueva&entrar=1' && raro2.s === 302 && raro2.donde === '/?vista=abc&entrar=1&interfaz=nueva',
       '   una ruta que empieza con "//otro-sitio" vuelve al MISMO sitio (antes la Location podia ser "//otro-sitio/..."), y sin perder la vista del enlace (' + raro1.donde + ' · ' + raro2.donde + ')');
    const vNueva = await pagina('vis', '/?entrar=1&interfaz=nueva&portada=mapa'), vHead = await pide('vis', 'HEAD', '/?entrar=1&interfaz=nueva', null, { Accept: 'text/html' });
    const mNueva = await pagina('mie', '/?entrar=1&interfaz=nueva&portada=mapa');
    ok(ES_NUEVA(vNueva) && vHead.s === 200, '   "Ingresar al Visor" (la interfaz nueva) le abre como siempre');
    ok(!/modo-inmersivo\.js/.test(vNueva.b) && vNueva.b.includes('<!-- v1.404: el modo inmersivo no esta disponible para visitantes -->') && vNueva.h['cache-control'] === 'no-store' &&
       ES_NUEVA(mNueva) && /<script src="js\/modo-inmersivo\.js\?v=547"><\/script>/.test(mNueva.b) && mNueva.h['cache-control'] === 'no-store',
       '   su pagina del visor no lleva la etiqueta que carga el modo inmersivo (la del miembro, si): aunque su navegador lo tuviera guardado, nada lo pide; y ninguna de las dos se guarda en el navegador');
    const dq = await pagina('vis', '/??interfaz=nueva&entrar=1'), dq2 = dq.donde ? await pagina('vis', dq.donde) : { s: 0, b: '' };
    ok(dq.s === 302 && new URLSearchParams(new URL(dq.donde, 'http://x').search).get('interfaz') === 'nueva' && ES_NUEVA(dq2),
       '   "/??interfaz=nueva" (que el visor leeria como la ANTIGUA) tambien la manda a la nueva (' + dq.donde + ')');
    const sinG = []; for (const x of ['/api/acceso/soy', '/api/acceso/quien', '/api/acceso/marca', '/api/whoami', '/api/auth/token', '/API/WHOAMI', '/api/whoami/']) sinG.push(await pide('vis', 'GET', x));
    const conG = await pide('vis', 'GET', '/api/ajustes');
    ok(sinG.every(r => r.s === 200 && r.h['cache-control'] === 'no-store') && conG.s === 200 && conG.h['cache-control'] === undefined,
       'quien es, su token y su marca de agua se responden sin guardarse en el navegador (tambien /API/WHOAMI o con "/" al final); lo pesado (sus ajustes) se sigue revalidando como siempre (' + sinG.map(r => r.s + ' ' + r.h['cache-control']).join(' · ') + ')');
    const d1 = await pagina('vis', '/?modo=docs&interfaz=nueva'), d2 = await pagina('vis', '/?modo=docs&modo=docs&interfaz=nueva'), d3 = await pagina('vis', '/%69ndex.html?modo=docs&interfaz=nueva'), d4 = await pagina('vis', '/?modo=docs');
    ok([d1, d2, d3, d4].every(r => r.s === 302 && r.donde === '/?entrar=1&interfaz=nueva'), 'el visor en modo documentacion lo lleva al visor normal, en la interfaz nueva (tambien ?modo=docs&modo=docs, que antes pasaba)');
    const vv = await pagina('vis', '/?vista=abc123');
    ok(vv.s === 302 && vv.donde === '/?vista=abc123&interfaz=nueva', 'un enlace de vista guardada abre la vista, en la nueva');
    const js = ['/js/modo-inmersivo.js?v=547', '/js//modo-inmersivo.js', '/js/./modo-inmersivo.js', '/js/modo-inmersivo%2Ejs', '/js%2Fmodo-inmersivo.js', '/js/x/../modo-inmersivo.js'];
    const rj = []; for (const x of js) rj.push(await pide('vis', 'GET', x, null, { Accept: '*/*' }));
    ok(rj.every(r => r.s === 200 && /no esta disponible para visitantes/.test(r.b) && !/viEntra/.test(r.b) && r.b.length < 200 && r.h['cache-control'] === 'no-store' && /javascript/.test(r.h['content-type'] || '')),
       'el CODIGO del modo inmersivo no se le entrega (un archivo vacio que el navegador no guarda), se pida como se pida (' + rj.map(r => r.s + '/' + r.b.length + 'B').join(' ') + ')');
    const vApp = await pide('vis', 'GET', '/js/app.js?v=547', null, { Accept: '*/*' }), vInf = await pide('vis', 'GET', '/js/informes.js?v=547', null, { Accept: '*/*' });
    ok(vApp.s === 200 && vApp.b.length > 300000 && vInf.s === 200 && vInf.b.includes('function infAbre'), '   el resto del visor le llega como siempre');
    const ar = ['/api/inmersivo/b.p1', '/api/inmersivo/b.p1/planos', '/api/vigia/tareas', '/api/vigia/resultados', '/api/informes', '/api/informes/inf-2026.pdf'];
    const ra = []; for (const x of ar) ra.push(await pide('vis', 'GET', x));
    const gen = await pide('vis', 'POST', '/api/informes/generar', { proyectos: ['b.p1'] }), pon = await pide('vis', 'PUT', '/api/inmersivo/b.p1', { modelo: 'M', x: 1, y: 1, z: 1, yaw: 0 });
    ok(ra.every(r => r.s === 403 && r.j && r.j.error === 'solo-miembros') && gen.s === 403 && pon.s === 403 &&
       /modo inmersivo no esta disponible/.test(ra[0].j.mensaje) && /informes automaticos no estan disponibles/.test(ra[2].j.mensaje),
       'sus rutas le dicen 403: lo que lee el modo inmersivo, los informes automaticos (lista, PDF, generar) y sus interferencias programadas (' + ra.map(r => r.s).join(',') + ',' + gen.s + ',' + pon.s + ')');
    const vvs = await pide('vis', 'POST', '/api/vistas', { nombre: 'Interferencias programadas del visitante', proyecto: 'b.p1', datos: { x: 1 } });
    const avs = await pide('adm', 'POST', '/api/vistas', { nombre: 'Interferencias programadas ARQ-EST', proyecto: 'b.p1', datos: { x: 1 } });
    const tar = await pide('adm', 'GET', '/api/vigia/tareas'), nomT = ((tar.j || {}).tareas || []).map(t => t.nombre);
    ok(vvs.s === 200 && avs.s === 200 && tar.s === 200 && nomT.includes('Interferencias programadas ARQ-EST') && !nomT.includes('Interferencias programadas del visitante'),
       '   una vista que guarde un visitante con ese nombre no entra como "Interferencias programadas" de los informes (' + JSON.stringify(nomT) + ')');
    // un visitante que se llama igual que un miembro (el autor de una vista es su nombre): no reemplaza ni borra la del miembro
    await pide('vis2', 'POST', '/api/acceso/entrar', { codigo: 'visita.prueba', clave: 'ClaveVisita123', tipo: 'visitante' });
    await pide('vis2', 'POST', '/api/__prueba/sesion-autodesk', { token: 'tk-v2', nombre: 'Erick' });
    const idA = (avs.j && avs.j.vista && avs.j.vista.id) || '';
    const v2p = await pide('vis2', 'POST', '/api/vistas', { nombre: 'Interferencias programadas ARQ-EST', proyecto: 'b.p1', datos: { pisa: 1 } });
    const v2d = await pide('vis2', 'DELETE', '/api/vistas/' + encodeURIComponent(idA));
    const tar2 = await pide('adm', 'GET', '/api/vigia/tareas'), vA = await pide('adm', 'GET', '/api/vistas/' + encodeURIComponent(idA));
    ok(idA && v2p.s === 200 && v2p.j.vista.id !== idA && v2d.s === 403 && ((tar2.j || {}).tareas || []).some(t => t.id === idA) && vA.s === 200 && JSON.stringify(vA.j.vista.datos) === '{"x":1}',
       '   y un visitante que se llame igual que un miembro no reemplaza ni borra la vista del miembro (' + [v2p.s, v2d.s].join(', ') + ')');
    const vAv = await pagina('vis', '/%61vance.html');
    ok(vAv.s === 302 && vAv.donde === '/opciones', 'de paso: avance, calidad, NATs y los portales tampoco escribiendo la direccion de otra forma (/%61vance.html -> ' + vAv.donde + ')');

    console.log('   b) un miembro y el administrador');
    const m1 = await pagina('mie', '/'), m2 = await pagina('mie', '/?entrar=1&portada=mapa'), m3 = await pagina('mie', '/?interfaz=otra&entrar=1');
    ok(m1.s === 302 && m1.donde === '/?interfaz=nueva' && m2.s === 302 && m2.donde === '/?entrar=1&portada=mapa&interfaz=nueva' && m3.s === 302 && m3.donde === '/?interfaz=nueva&entrar=1',
       'la direccion sin interfaz (o con una que no existe) abre la NUEVA, con lo demas igual (' + [m1.donde, m2.donde, m3.donde].join(' · ') + ')');
    const m4 = await pagina('mie', '/?entrar=1&portada=mapa&interfaz=antigua'), a4 = await pagina('adm', '/?entrar=1&portada=mapa&interfaz=antigua'), a5 = await pagina('adm', '/?modo=docs'), a6 = await pagina('adm', '/?modo=docs&interfaz=nueva');
    ok(m4.s === 200 && a4.s === 200 && m4.b.includes('js/interfaz-nueva.js?v=547') && a5.s === 302 && a5.donde === '/?modo=docs&interfaz=nueva' && a6.s === 200,
       'la ANTIGUA, pedida a proposito, sigue abriendo para el miembro y el administrador; el modo documentacion, como siempre (en la nueva)');
    const mJs = await pide('mie', 'GET', '/js/modo-inmersivo.js?v=547', null, { Accept: '*/*' }), aJs = await pide('adm', 'GET', '/js/modo-inmersivo.js?v=547', null, { Accept: '*/*' });
    ok(mJs.s === 200 && /viEntra/.test(mJs.b) && mJs.b.length > 100000 && /private/.test(mJs.h['cache-control'] || '') && aJs.s === 200 && /viEntra/.test(aJs.b), 'el modo inmersivo les llega entero, como siempre');
    const mm = await pide('mie', 'GET', '/js//app.js', null, { Accept: '*/*' });
    ok(mm.s === 200 && /^\/\*! Visor BIM ANIN/.test(mm.b) && /private/.test(mm.h['cache-control'] || ''), 'de paso: /js//app.js (y variantes) ya no salta la marca de agua ni la minificacion del codigo');
    const rm = []; for (const x of ['/api/inmersivo/b.p1', '/api/inmersivo/b.p1/planos', '/api/vigia/tareas', '/api/vigia/resultados', '/api/informes']) rm.push(await pide('mie', 'GET', x));
    ok(rm.every(r => r.s === 200), 'un miembro sigue leyendo las rutas del modo inmersivo y de los informes (' + rm.map(r => r.s).join(',') + ')');

    // el administrador que entra en un navegador donde se habia entrado como visitante (sin salir)
    await pide('mix', 'POST', '/api/acceso/entrar', { codigo: 'visita.prueba', clave: 'ClaveVisita123', tipo: 'visitante' });
    const mx0 = await pide('mix', 'GET', '/api/acceso/soy');
    await pide('mix', 'POST', '/api/acceso/admin', { usuario: 'admin', clave: 'clave-de-prueba' });
    const mx1 = await pide('mix', 'GET', '/api/acceso/soy'), mx2 = await pagina('mix', '/?entrar=1&portada=mapa&interfaz=antigua'), mx3 = await pide('mix', 'GET', '/js/modo-inmersivo.js?v=547', null, { Accept: '*/*' });
    ok(mx0.j && mx0.j.visitante === true && mx1.j && mx1.j.visitante === false && mx1.j.admin === true && mx2.s === 200 && /viEntra/.test(mx3.b),
       'el administrador que entra en un navegador donde se habia entrado como visitante ya no queda como visitante (antes seguia vetado hasta salir)');

    console.log('   c) la vuelta del inicio de sesion de Autodesk');
    await pide('erk', 'POST', '/api/acceso/admin', { usuario: 'admin', clave: 'clave-de-prueba' });   // con su pase, SIN sesion de Autodesk
    const t0 = await pide('erk', 'GET', '/api/auth/token');
    const l1 = await pide('erk', 'GET', '/api/auth/login', null, { Accept: 'text/html' });
    const cb = await pide('erk', 'GET', '/api/auth/callback?code=codigo-de-prueba', null, { Accept: 'text/html' });
    const r1 = await pagina('erk', cb.donde || '/'), r2 = r1.donde ? await pagina('erk', r1.donde) : { s: 0, b: '' };
    const t1 = await pide('erk', 'GET', '/api/auth/token');
    ok(t0.s === 401 && l1.s === 302 && l1.donde.indexOf(AUTH + '/authorize?') === 0 && !/prompt=login/.test(l1.donde) && cb.s === 302 && cb.donde === '/' && r1.s === 302 && r1.donde === '/?interfaz=nueva' && ES_NUEVA(r2),
       'tras iniciar sesion con Autodesk, la vuelta a "/" abre el visor en la interfaz NUEVA (' + [l1.s, cb.donde, r1.donde, r2.s].join(' -> ') + ')');
    ok(t1.s === 200 && t1.j && /^tk-autodesk-/.test(t1.j.access_token || '') && AUT.token.includes('authorization_code:codigo-de-prueba') && AUT.perfil >= 1, '   y la sesion de Autodesk queda abierta (el token de Autodesk de mentira)');
    const lp = await pide('erk', 'GET', '/api/auth/login?forzar=1&volver=%2Fportal.html', null, { Accept: 'text/html' });
    const cp2 = await pide('erk', 'GET', '/api/auth/callback?code=codigo-de-prueba', null, { Accept: 'text/html' });
    ok(lp.s === 302 && /prompt=login/.test(lp.donde) && cp2.s === 302 && cp2.donde === '/portal.html', 'entrar a un portal sigue volviendo al portal (con la clave de Autodesk), como en la v1.363');
  }

  console.log('--- 3. El visor real en un navegador ---');
  const tres = threeMin();
  if (!tres) { console.log('FALTA three.js r71 para la biblioteca de mentira (sin red a npm)'); fallos++; }
  let R = null;
  if (listo && tres) {
    const libRuta = path.join(datos, 'viewer3D.min.js'); fs.writeFileSync(libRuta, tres + '\n;\n' + VISOR_FALSO);
    // (la misma biblioteca de mentira, en la cache del servidor: asi la sirve el propio servidor, sin interceptar nada en el navegador)
    fs.mkdirSync(path.join(datos, 'lmv-cache', '7.99'), { recursive: true });
    fs.copyFileSync(libRuta, path.join(datos, 'lmv-cache', '7.99', 'viewer3D.min.js')); fs.writeFileSync(path.join(datos, 'lmv-cache', '7.99', 'style.min.css'), '');
    const sesion = JSON.stringify({ project: '100017-E.S. SECHURA', docs: [{ id: IFED, name: '100017-CNSG001-131-ZZ-MD-BM-100001.nwd', urn: b64(VFED), project: '100017-E.S. SECHURA', proj: 'b.p1' }],
      nav: { hub: 'b.h1', project: 'b.p1', projectName: '100017-E.S. SECHURA' } });
    const CAP = process.env.CAPTURAS_V405 || '';
    fs.writeFileSync(path.join(datos, 'conf.json'), JSON.stringify({ B, LIB: libRuta, SES: sesion, CAP, VU: 'visita.prueba', VC: 'ClaveVisita123' }));
    fs.writeFileSync(path.join(datos, 'v.py'), String.raw`from playwright.sync_api import sync_playwright
import json,sys,time
C=json.load(open(sys.argv[1])); B=C["B"]; LIB=open(C["LIB"]).read(); CAP=C.get("CAP") or ""
R={"err":[],"dialogos":[]}
def espera(pg, js, ms):
  t0=time.time()
  while time.time()-t0 < ms/1000.0:
    try:
      if pg.evaluate(js): return round(time.time()-t0, 2)
    except Exception: pass
    pg.wait_for_timeout(150)
  return None
def foto(pg, nombre):
  if CAP:
    try:
      pg.evaluate("() => document.documentElement.classList.remove('ac-velo')")
      pg.screenshot(path=CAP+"/"+nombre)
    except Exception as x: R["err"].append("foto: "+str(x)[:120])
def prepara(ctx):
  ctx.route("**/lmv/**", lambda rt: rt.fulfill(status=200, content_type=("text/css" if rt.request.url.endswith(".css") else "application/javascript"), body=("" if rt.request.url.endswith(".css") else LIB)))
  ctx.route("https://cdnjs.cloudflare.com/**", lambda rt: rt.fulfill(status=200, content_type="application/javascript", body="/* sin red */"))
  ctx.route("**/api/contenido/**", lambda rt: rt.fulfill(status=200, content_type="application/json", body='{"fichas":{}}'))
  ctx.route("**/api/habla", lambda rt: rt.fulfill(status=200, content_type="application/json", body='{"audio":"","mime":"audio/wav"}'))
def ir(pg, url):
  # (si la pagina se va sola a otra direccion antes de terminar de cargar, goto lo cuenta como interrumpido: no es un fallo)
  try: pg.goto(url)
  except Exception as x: R.setdefault("goto", []).append(str(x)[:160])
def pagina(ctx, clave):
  pg=ctx.new_page()
  pg.on("pageerror", lambda x: R["err"].append(clave+": "+str(x)[:300]))
  def dialogo(d):
    R["dialogos"].append([clave, d.message[:160]])
    d.accept()
  pg.on("dialog", dialogo)
  return pg
ESTADO="() => ({ url: location.pathname + location.search, nueva: document.documentElement.classList.contains('in-nueva'), modelos: typeof models !== 'undefined' ? models.length : -1, nombre: (typeof modelInfo !== 'undefined' && modelInfo[0] && modelInfo[0].name) || '', home: !!document.getElementById('home') && !document.getElementById('home').classList.contains('hidden') })"
LISTO="() => typeof models !== 'undefined' && models.length > 0 && typeof indiceEnMarcha !== 'undefined' && !indiceEnMarcha"
with sync_playwright() as p:
  b=p.chromium.launch()
  # ================= A. Erick vuelve a entrar al visor y Autodesk le pide iniciar sesion =================
  ctx=b.new_context(viewport={"width":1280,"height":720}); prepara(ctx)
  ctx.request.post(B+"/api/acceso/admin", data={"usuario":"admin","clave":"clave-de-prueba"})   # su pase, SIN sesion de Autodesk
  pg=pagina(ctx, "A")
  navs=[]
  pg.on("request", lambda rq: navs.append(rq.url.replace(B, "")) if rq.is_navigation_request() and rq.frame.parent_frame is None else None)
  try:
    pg.goto(B+"/acceso"); pg.evaluate("s => localStorage.setItem('visor_session', s)", C["SES"])
    del navs[:]
    ir(pg, B+"/?entrar=1&interfaz=nueva&portada=mapa")   # "Ingresar al Visor"
    t=espera(pg, "() => location.search === '?interfaz=nueva' && typeof models !== 'undefined' && models.length > 0", 60000)
    R["A"]=pg.evaluate(ESTADO); R["A"]["t"]=t; R["A"]["navs"]=navs[:]
    espera(pg, LISTO, 60000); pg.wait_for_timeout(800)
    foto(pg, "v1.404-erick-vuelve-a-entrar.png")
    # ================= B. "Interfaz antigua" de Opciones, a proposito =================
    pg.goto(B+"/opciones"); pg.wait_for_timeout(1000)
    R["B0"]=pg.evaluate("() => { const b = document.getElementById('opInterfazNueva'); return { dis: b.disabled, tit: b.title }; }")
    pg.click("#opInterfazNueva")
    espera(pg, "() => /interfaz=antigua/.test(location.search) && document.readyState === 'complete'", 15000); pg.wait_for_timeout(2500)
    R["B"]=pg.evaluate(ESTADO)
    pg.reload(); pg.wait_for_timeout(2500)
    R["B2"]=pg.evaluate(ESTADO)
    # ================= C. La direccion pelada; el modo inmersivo y los informes del administrador =================
    pg.goto(B+"/")
    t=espera(pg, "() => location.search === '?interfaz=nueva' && typeof models !== 'undefined' && models.length > 0", 60000)
    R["C"]=pg.evaluate(ESTADO); R["C"]["t"]=t
    espera(pg, LISTO, 60000); pg.wait_for_timeout(1200)
    R["C1"]=pg.evaluate("() => { const b = document.getElementById('btnInmersivo'); return { dis: b.disabled, tit: b.title, vi: typeof window.__inmersivo, sabe: QUIEN_SOY_LISTO, vis: SOY_VISITANTE }; }")
    pg.click("#btnInmersivo", timeout=8000)
    R["C2"]=espera(pg, "() => window.__inmersivo && __inmersivo.INM.activo === true && !!__inmersivo.INM.e", 30000)
    pg.evaluate("() => __inmersivo.viSale()"); espera(pg, "() => !__inmersivo.INM.activo && !document.fullscreenElement", 8000); pg.wait_for_timeout(900)
    R["C3"]=pg.evaluate("""async () => {
      SOY_VISITANTE = true;   // como si a un visitante le hubiera llegado el codigo de verdad (de la memoria del navegador, en un equipo compartido)
      await __inmersivo.viEntra();
      const inm = __inmersivo.INM.activo;
      infAbre();
      const w = document.getElementById('infPanel');
      SOY_VISITANTE = false;
      return { inm, inf: !!w && !w.classList.contains('hidden') }; }""")
    pg.goto(B+"/?entrar=1&interfaz=nueva&portada=mapa")
    espera(pg, "() => !document.getElementById('home').classList.contains('hidden') && QUIEN_SOY_LISTO === true", 30000); pg.wait_for_timeout(600)
    R["C4"]=pg.evaluate("() => { const b = document.getElementById('portadaInformes'); return { dis: b.disabled, op: getComputedStyle(b).opacity }; }")
    pg.click("#portadaInformes")
    R["C5"]=espera(pg, "() => { const w = document.getElementById('infPanel'); return !!w && !w.classList.contains('hidden') && /Historial/.test(w.innerText); }", 15000)
    # ================= E. Una pagina antigua repuesta por el navegador cuando la sesion ya es de visitante =================
    pg.goto(B+"//otro.example/x%2F..%2F../?entrar=1&portada=mapa&interfaz=antigua"); pg.wait_for_timeout(2500)   # (una ruta que empieza con "//otro-sitio": el servidor de archivos igual entrega el visor)
    R["E0"]=pg.evaluate(ESTADO)
    ctx.request.post(B+"/api/acceso/entrar", data={"codigo":C["VU"],"clave":C["VC"],"tipo":"visitante"})
    pg.wait_for_timeout(300)
    R["E1"]=pg.evaluate(ESTADO)
    pg.evaluate("() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))")
    t=espera(pg, "() => /interfaz=nueva/.test(location.search) && !/antigua/.test(location.search) && document.documentElement.classList.contains('in-nueva')", 15000)
    R["E"]=pg.evaluate(ESTADO); R["E"]["t"]=t; R["E"]["origen"]=pg.evaluate("() => location.origin")
    # E2: la nueva, abierta como visitante, repuesta cuando ya entro el administrador: se recarga con SUS permisos
    espera(pg, "() => QUIEN_SOY_LISTO === true && SOY_VISITANTE === true", 20000)
    R["E2a"]=pg.evaluate("() => ({ vis: SOY_VISITANTE, dis: document.getElementById('btnInmersivo').disabled })")
    ctx.request.post(B+"/api/acceso/admin", data={"usuario":"admin","clave":"clave-de-prueba"})
    pg.evaluate("() => { window.__antes = 1; window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })); }")
    t=espera(pg, "() => !window.__antes && typeof QUIEN_SOY_LISTO !== 'undefined' && QUIEN_SOY_LISTO === true && SOY_VISITANTE === false", 20000)
    R["E2"]=pg.evaluate("() => ({ vis: SOY_VISITANTE, dis: document.getElementById('btnInmersivo').disabled, nueva: document.documentElement.classList.contains('in-nueva') })"); R["E2"]["t"]=t
  except Exception as x:
    R["err"].append("A-E: "+str(x)[:400])
  ctx.close()
  # ================= D. El visitante =================
  ctx2=b.new_context(viewport={"width":1280,"height":720}); prepara(ctx2)
  ctx2.add_init_script("try { sessionStorage.setItem('vbim.legal.visitante', '1'); } catch (e) {}")
  ctx2.request.post(B+"/api/acceso/entrar", data={"codigo":C["VU"],"clave":C["VC"],"tipo":"visitante"})
  ctx2.request.post(B+"/api/__prueba/sesion-autodesk", data={"token":"tk-v","nombre":"Visitante"})
  pv=pagina(ctx2, "V")
  scripts=[]
  pv.on("response", lambda r: scripts.append([r.status, r.headers.get("cache-control", "")]) if "modo-inmersivo" in r.url else None)
  servida=[]
  def sin_servidor(rt):
    servida.append(rt.request.url.replace(B, ""))
    rt.fulfill(response=rt.fetch(url=B+"/?entrar=1&interfaz=nueva"))   # la pagina del visor sin pasar por la regla del servidor
  ctx2.route(lambda u: "prueba=sin-servidor" in u and "interfaz=antigua" in u, sin_servidor)
  try:
    pv.goto(B+"/acceso"); pv.evaluate("s => localStorage.setItem('visor_session', s)", C["SES"])
    ir(pv, B+"/?entrar=1&portada=mapa&interfaz=antigua"); pv.wait_for_timeout(2500)
    R["V1"]=pv.evaluate(ESTADO)
    pv.goto(B+"/opciones")
    espera(pv, "() => document.getElementById('opInterfazNueva').disabled === true", 10000)
    R["V2"]=pv.evaluate("() => { const b = document.getElementById('opInterfazNueva'); b.click(); return { dis: b.disabled, tit: b.title, op: b.style.opacity, cur: b.style.cursor, visor: document.getElementById('opVisor').disabled }; }")
    pv.wait_for_timeout(800); R["V2"]["url"]=pv.evaluate("() => location.pathname + location.search")
    foto(pv, "v1.404-visitante-opciones.png")
    pv.goto(B+"/?entrar=1&interfaz=nueva")
    t=espera(pv, "() => typeof models !== 'undefined' && models.length > 0 && QUIEN_SOY_LISTO === true", 60000)
    espera(pv, LISTO, 60000); pv.wait_for_timeout(800)
    R["V3"]=pv.evaluate("""async () => { const b = document.getElementById('btnInmersivo'); b.click(); await new Promise(r => setTimeout(r, 500));
      const txt = await (await fetch('/js/modo-inmersivo.js?v=547')).text();
      const st = async (u) => (await fetch(u, { headers: { Accept: 'application/json' } })).status;
      return { dis: b.disabled, tit: b.title, vetado: b.classList.contains('vetado'), op: getComputedStyle(b).opacity, vi: typeof window.__inmersivo, viEntra: typeof viEntra, activo: document.documentElement.classList.contains('vbim-inmersivo'), tag: !!document.querySelector('script[src*="modo-inmersivo"]'),
        stub: /no esta disponible para visitantes/.test(txt) && !/viEntra/.test(txt), largo: txt.length, nueva: document.documentElement.classList.contains('in-nueva'), modelos: models.length,
        apis: [await st('/api/inmersivo/b.p1'), await st('/api/inmersivo/b.p1/planos'), await st('/api/informes'), await st('/api/vigia/tareas'), await st('/api/vigia/resultados')] }; }""")
    R["V3"]["t"]=t; R["V3"]["scripts"]=scripts[:]
    foto(pv, "v1.404-visitante-visor.png")
    pv.goto(B+"/?entrar=1&interfaz=nueva&portada=mapa")
    espera(pv, "() => !document.getElementById('home').classList.contains('hidden') && QUIEN_SOY_LISTO === true", 30000); pv.wait_for_timeout(800)
    R["V4"]=pv.evaluate("""() => { const b = document.getElementById('portadaInformes'); b.click(); const cs = getComputedStyle(b);
      const r = { dis: b.disabled, tit: b.title, op: cs.opacity, cur: cs.cursor, trasClic: !!document.getElementById('infPanel') };
      infAbre(); r.trasLlamar = !!document.getElementById('infPanel'); return r; }""")
    foto(pv, "v1.404-visitante-portada.png")
    ir(pv, B+"/?entrar=1&interfaz=antigua&prueba=sin-servidor")
    t=espera(pv, "() => /interfaz=nueva/.test(location.search) && !/antigua/.test(location.search) && document.documentElement.classList.contains('in-nueva')", 20000)
    R["V5"]=pv.evaluate(ESTADO); R["V5"]["t"]=t; R["V5"]["servida"]=servida[:]
  except Exception as x:
    R["err"].append("V: "+str(x)[:400])
  ctx2.close(); b.close()
  # ================= F. Un navegador donde antes entro un miembro: el codigo del modo inmersivo que guardo =================
  b2=p.chromium.launch(args=["--host-resolver-rules=MAP cdnjs.cloudflare.com 127.0.0.1:9"])   # (sin red y sin interceptar: aqui se prueba la cache del navegador)
  GUARDADO=r"""async () => { let guardado = null; try { guardado = /viEntra/.test(await (await fetch('/js/modo-inmersivo.js?v=547', { cache: 'only-if-cached', mode: 'same-origin' })).text()); } catch (e) { guardado = 'sin: ' + e.message; }
    return { vi: typeof window.__inmersivo, vis: SOY_VISITANTE, dis: document.getElementById('btnInmersivo').disabled, tag: !!document.querySelector('script[src*="modo-inmersivo"]'), guardado }; }"""
  def cache_caso(clave):
    c3=b2.new_context(viewport={"width":1280,"height":720})
    c3.add_init_script("try { sessionStorage.setItem('vbim.legal.visitante', '1'); } catch (e) {}")
    c3.request.post(B+"/api/acceso/admin", data={"usuario":"admin","clave":"clave-de-prueba"})
    c3.request.post(B+"/api/__prueba/sesion-autodesk", data={"token":"tk-f","nombre":"Erick","portal":True})
    pf=pagina(c3, clave)
    r={}
    try:
      ir(pf, B+"/?entrar=1&interfaz=nueva&portada=mapa")
      r["antes"]=espera(pf, "() => typeof window.__inmersivo === 'object' && QUIEN_SOY_LISTO === true", 40000)
      # el visitante entra en ESE navegador, en la MISMA pestana (el navegador tiene guardado el codigo de verdad)
      r["st"]=pf.evaluate("async (c) => (await fetch('/api/acceso/entrar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ codigo: c[0], clave: c[1], tipo: 'visitante' }) })).status", [C["VU"], C["VC"]])
      ir(pf, B+"/?entrar=1&interfaz=nueva&portada=mapa")
      espera(pf, "() => typeof QUIEN_SOY_LISTO !== 'undefined' && QUIEN_SOY_LISTO === true && SOY_VISITANTE === true", 40000); pf.wait_for_timeout(800)
      r.update(pf.evaluate(GUARDADO))
    except Exception as x:
      R["err"].append(clave+": "+str(x)[:300])
    c3.close()
    return r
  R["F"]=cache_caso("F")
  # ================= G. Volver "Atras" en un equipo compartido =================
  c4=b2.new_context(viewport={"width":1280,"height":720})
  c4.add_init_script("try { sessionStorage.setItem('vbim.legal.visitante', '1'); } catch (e) {}")
  c4.request.post(B+"/api/acceso/entrar", data={"codigo":"nora@anin.gob.pe","clave":"Clave-Nora-1"})   # un MIEMBRO (con su marca de agua)
  c4.request.post(B+"/api/__prueba/sesion-autodesk", data={"token":"tk-g","nombre":"Nora"})
  pgg=pagina(c4, "G")
  try:
    ir(pgg, B+"/?entrar=1&interfaz=nueva&portada=mapa")
    R["G0"]=espera(pgg, "() => typeof window.__inmersivo === 'object' && QUIEN_SOY_LISTO === true && SOY_VISITANTE === false && !!document.getElementById('acMarca')", 40000)
    R["G0m"]=pgg.evaluate("() => (document.getElementById('acMarca') || {}).innerText || ''")[:80]
    ir(pgg, B+"/opciones"); pgg.wait_for_timeout(600)
    ir(pgg, B+"/api/auth/logout"); pgg.wait_for_timeout(800)   # "Salir": termina en la pagina de acceso
    R["G1"]=pgg.evaluate("() => location.pathname")
    R["G2"]=pgg.evaluate("""async (c) => { const a = await fetch('/api/acceso/entrar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ codigo: c[0], clave: c[1], tipo: 'visitante' }) });
      const b = await fetch('/api/__prueba/sesion-autodesk', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: 'tk-g2', nombre: 'Visitante' }) });
      return [a.status, b.status]; }""", [C["VU"], C["VC"]])
    vuelta=[]
    for k in range(4):
      try: pgg.go_back(timeout=15000)
      except Exception as x: R.setdefault("goto", []).append("atras: "+str(x)[:120])
      pgg.wait_for_timeout(600)
      u=pgg.evaluate("() => location.pathname + location.search"); vuelta.append(u)
      if "interfaz=nueva" in u: break
    R["G3"]=vuelta
    espera(pgg, "() => typeof QUIEN_SOY_LISTO !== 'undefined' && QUIEN_SOY_LISTO === true", 30000); pgg.wait_for_timeout(800)
    espera(pgg, "() => !!document.getElementById('acMarca')", 10000)
    R["G"]=pgg.evaluate("() => ({ url: location.pathname + location.search, vi: typeof window.__inmersivo, tag: !!document.querySelector('script[src*=\"modo-inmersivo\"]'), vis: SOY_VISITANTE, dis: document.getElementById('btnInmersivo').disabled, nueva: document.documentElement.classList.contains('in-nueva'), marca: ((document.getElementById('acMarca') || {}).innerText || '').slice(0, 80) })")
  except Exception as x:
    R["err"].append("G: "+str(x)[:300])
  c4.close()
  b2.close()
print(json.dumps(R))
`);
    // (asincrono: el Autodesk de mentira vive en este proceso y debe seguir respondiendo mientras corre el navegador)
    const salida = await new Promise((resv) => cp.execFile('python3', [path.join(datos, 'v.py'), path.join(datos, 'conf.json')], { timeout: 900000, maxBuffer: 64 * 1024 * 1024 },
      (err, so, se) => { if (err) console.log(String(se || err.message || '').slice(-3000)); resv(String(so || '')); }));
    try { R = JSON.parse(salida.trim().split('\n').pop()); } catch (e) { R = null; }
  }
  if (!R) ok(false, 'el visor abre en el navegador');
  else {
    const sinEsperados = R.err.filter(e => !/^foto: /.test(e));
    ok(!sinEsperados.length, 'sin errores de JavaScript' + (sinEsperados.length ? ': ' + sinEsperados.join(' | ').slice(0, 600) : ''));
    const dl = (c) => R.dialogos.filter(d => d[0] === c).map(d => d[1]);
    console.log('   A. Erick vuelve a entrar');
    const A = R.A || {}, navs = A.navs || [];
    const iCad = dl('A').findIndex(m => /Tu sesion con Autodesk ha caducado/.test(m));
    const cadena = ['/?entrar=1&interfaz=nueva&portada=mapa', '/api/auth/login', '/api/auth/callback?code=codigo-de-prueba', '/', '/?interfaz=nueva'];
    const pos = cadena.map(c => navs.findIndex(n => n === c)), enOrden = pos.every((x, k) => x >= 0 && (k === 0 || x > pos[k - 1]));
    ok(iCad >= 0 && enOrden && navs.some(n => n.indexOf(AUTH + '/authorize?') === 0),
       'entra con "Ingresar al Visor"; Autodesk le pide iniciar sesion y, al volver, el servidor lo lleva de "/" a la interfaz nueva (' + navs.map(n => n.replace(AUTH, '[autodesk]').slice(0, 48)).join(' -> ') + ')');
    ok(A.url === '/?interfaz=nueva' && A.nueva === true && A.modelos > 0 && A.nombre === '100017-CNSG001-131-ZZ-MD-BM-100001.nwd' && A.home === false,
       '   su modelo se reabre en la interfaz NUEVA (' + A.nombre + ', en ' + A.t + ' s; antes se reabria en la antigua)');
    console.log('   B. "Interfaz antigua", a proposito');
    const B0 = R.B0 || {}, Bv = R.B || {}, B2 = R.B2 || {};
    ok(B0.dis === false && Bv.url === '/?entrar=1&portada=mapa&interfaz=antigua' && Bv.nueva === false && Bv.home === true && B2.url === Bv.url && B2.nueva === false,
       'el administrador la sigue abriendo desde Opciones (y al recargar sigue en ella): ' + Bv.url);
    console.log('   C. La direccion pelada; el modo inmersivo y los informes del administrador');
    const C = R.C || {}, C1 = R.C1 || {}, C3 = R.C3 || {}, C4 = R.C4 || {};
    ok(C.url === '/?interfaz=nueva' && C.nueva === true && C.modelos > 0 && C.home === false, '"/" (un marcador, "Volver al visor" de calidad...) abre la interfaz nueva y reabre el modelo (' + C.t + ' s)');
    ok(C1.dis === false && C1.vi === 'object' && C1.sabe === true && C1.vis === false && typeof R.C2 === 'number', 'el administrador entra al modo inmersivo como siempre (' + R.C2 + ' s)');
    ok(C4.dis === false && +C4.op === 1 && typeof R.C5 === 'number', '   y abre "Informes automaticos" desde la portada (' + R.C5 + ' s)');
    ok(C3.inm === false && C3.inf === false && dl('A').some(m => /El modo inmersivo no est. disponible para visitantes/.test(m)) && dl('A').some(m => /Los informes autom.ticos no est.n disponibles para visitantes/.test(m)),
       'si a un visitante le llegara el codigo de verdad (memoria del navegador en un equipo compartido), tampoco entra: lo dice y no abre');
    console.log('   D. El visitante');
    const V1 = R.V1 || {}, V2 = R.V2 || {}, V3 = R.V3 || {}, V4 = R.V4 || {}, V5 = R.V5 || {};
    ok(V1.url === '/?entrar=1&portada=mapa&interfaz=nueva' && V1.nueva === true, 'la interfaz antigua pedida a proposito se le abre en la nueva: ' + V1.url);
    ok(V2.dis === true && V2.tit === 'No disponible para visitantes' && Math.abs(+V2.op - 0.45) < 0.01 && V2.cur === 'not-allowed' && V2.url === '/opciones' && V2.visor === false,
       'en Opciones "Interfaz antigua" le queda inactiva (como avance, calidad...) y pulsarla no hace nada; "Ingresar al Visor" sigue activo' + (V2.dis === true && V2.url === '/opciones' ? '' : ' ' + JSON.stringify(V2)));
    ok(V3.nueva === true && V3.modelos > 0 && V3.dis === true && V3.vetado === true && V3.tit === 'No disponible para visitantes' && +V3.op < 0.6 && V3.activo === false,
       'en el visor (con su modelo) "Modo inmersivo" le queda inactivo y apagado a la vista; pulsarlo no hace nada');
    ok(V3.vi === 'undefined' && V3.viEntra === 'undefined' && V3.tag === false && V3.stub === true && (V3.scripts || []).length >= 1 && V3.scripts.every(s => s[0] === 200 && s[1] === 'no-store'),
       '   y su codigo no le llega: la pagina no lo carga y, pedido a mano, es un archivo vacio que el navegador no guarda (' + JSON.stringify(V3.scripts) + ')');
    ok(JSON.stringify(V3.apis) === '[403,403,403,403,403]', '   sus rutas (y las de los informes) le dicen 403 desde el propio visor');
    ok(V4.dis === true && V4.tit === 'No disponible para visitantes' && Math.abs(+V4.op - 0.4) < 0.01 && V4.cur === 'not-allowed' && V4.trasClic === false && V4.trasLlamar === false &&
       dl('V').some(m => /Los informes autom.ticos no est.n disponibles para visitantes/.test(m)),
       'en la portada "Informes automaticos" le queda inactivo y AHORA se ve apagado (opacidad ' + V4.op + '); ni pulsandolo ni llamandolo se abre');
    ok(V5.url === '/?entrar=1&interfaz=nueva&prueba=sin-servidor' && V5.nueva === true && (V5.servida || []).length === 1 && /interfaz=antigua/.test(V5.servida[0]),
       'una pagina de la interfaz antigua que no pasa por el servidor (la memoria del navegador) se va sola a la nueva (' + (V5.servida || [])[0] + ' -> ' + V5.url + ', ' + V5.t + ' s)');
    console.log('   E. La pagina repuesta por el navegador ("Atras")');
    const E0 = R.E0 || {}, E1 = R.E1 || {}, E = R.E || {};
    ok(E0.url === '//otro.example/x%2F..%2F../?entrar=1&portada=mapa&interfaz=antigua' && E0.nueva === false && E1.url === E0.url && E.url === '/otro.example/x%2F..%2F../?entrar=1&portada=mapa&interfaz=nueva' && E.nueva === true && E.origen === B,
       'abierta la antigua como administrador, si al reponerla la sesion ya es de visitante, se va a la nueva, en el MISMO sitio aunque la ruta empezara con "//otro-sitio" (' + E.t + ' s)');
    const E2a = R.E2a || {}, E2 = R.E2 || {};
    ok(E2a.vis === true && E2a.dis === true && E2.vis === false && E2.dis === false && E2.nueva === true && typeof E2.t === 'number',
       '   y la nueva, abierta para un visitante, repuesta cuando ya entro el administrador, se recarga con SUS permisos (' + E2.t + ' s)');
    console.log('   F. Un navegador donde antes entro un miembro');
    const F = R.F || {};
    ok(typeof F.antes === 'number' && F.st === 200 && F.vis === true && F.guardado === true,
       'el miembro abrio el visor y el navegador guardo el codigo de verdad del modo inmersivo; luego entra un visitante en esa misma pestana' + (F.guardado === true ? '' : ' ' + JSON.stringify(F)));
    ok(F.vi === 'undefined' && F.tag === false && F.dis === true,
       '   al visitante no le corre: su pagina no lo carga, aunque el navegador lo tenga guardado (antes lo usaba sin preguntar)' + (F.vi === 'undefined' ? '' : ' ' + JSON.stringify(F)));
    console.log('   G. Volver "Atras" en un equipo compartido');
    const G = R.G || {};
    ok(typeof R.G0 === 'number' && /Nora/.test(R.G0m || '') && R.G1 === '/acceso' && JSON.stringify(R.G2) === '[200,200]' && (R.G3 || []).length >= 1,
       'un miembro (Nora) usa el visor (con el modo inmersivo y su marca de agua), sale, y en esa pestana entra un visitante que pulsa "Atras" hasta el visor (' + (R.G3 || []).join(' <- ') + ')');
    ok(G.url === '/?entrar=1&interfaz=nueva&portada=mapa' && G.vi === 'undefined' && G.tag === false && G.vis === true && G.dis === true && G.nueva === true,
       '   la pagina vuelve a pedirse al servidor (no la de Nora guardada): el visitante la ve como visitante, sin el modo inmersivo' + (G.vi === 'undefined' && G.vis === true ? '' : ' ' + JSON.stringify(G)));
    ok(/Visitante/.test(G.marca || '') && !/Nora/.test(G.marca || ''), '   y su marca de agua es la SUYA, no la de Nora ("' + String(G.marca || '').replace(/\s+/g, ' ').slice(0, 50) + '")');
    if (process.env.CAPTURAS_V405) console.log('   (capturas en ' + process.env.CAPTURAS_V405 + ')');
  }
  pr.kill('SIGTERM'); aps.close(); aut.close();
  await espera(600);
  try { fs.unlinkSync(envoltorio); } catch (e) {}
  try { fs.rmSync(datos, { recursive: true, force: true }); } catch (e) {}
  if (fallos) { console.log('\n== ' + fallos + ' FALLOS =='); process.exit(1); }
  console.log('\n== v1.404 EN ORDEN ==');
})();
