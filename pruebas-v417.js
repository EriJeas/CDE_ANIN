/*
 * BATERIA v1.417 — EL PERMISO VIVO EN LAS LECTURAS LARGAS (IREN Sur) Y LA BARRA DEL PORTAL SIN "TOMAR INSTANTANEA" NI "PRE PORTADA".
 *
 * Erick (26/10/2026): "el proyecto de Iren sur tiene una gran cantidad de documentos... esperé casi una hora y me apareció un
 * mensaje indicando algo así como que no había logrado extraer toda la data, necesito que indiferente a la cantidad de
 * documentos, se pueda extraer toda la documentación"; "retira el botón tomar instantánea ahora ya que no lo uso, quita la pre
 * portada". Causa: el permiso de Autodesk dura 60 min y "Actualizar analisis" seguia con el mismo; pasada la hora, cada carpeta
 * que faltaba daba 401 y el censo quedaba INCOMPLETO. Se prueba:
 *   - lo puro: tokenVivoSesion renueva con el refresco guardado (y comparte el candado con tokenDe); tokenVivoInformes renueva
 *     con infTokenPara (y no acepta el permiso de la aplicacion sola); apsFetch con una funcion: la resuelve en cada peticion y
 *     ante un 401 renueva y repite UNA vez; con un texto, como siempre;
 *   - el servidor real con un Autodesk de mentira que VENCE el permiso a mitad del censo: "Actualizar analisis" termina COMPLETO,
 *     con todas las carpetas, y el analisis queda guardado; un trabajo que lleva mas de 30 min no se borra mientras siga leyendo;
 *   - en el navegador: la barra sin "Tomar instantanea ahora" ni "Pre portada", la pre portada no se abre sola, y el administrador
 *     sigue con "Compartir por enlace", "Actualizar" y "Actualizacion automatica".
 */
const fs = require('fs'), vm = require('vm'), path = require('path'), os = require('os'), cp = require('child_process'), http = require('http');
let fallos = 0;
const ok = (c, m) => { if (c) console.log('  OK  ' + m); else { console.log('FALLO ' + m); fallos++; } };
const srv = fs.readFileSync('server.js', 'utf8'), po = fs.readFileSync('public/js/portal.js', 'utf8'), html = fs.readFileSync('public/portal.html', 'utf8'), idx = fs.readFileSync('public/index.html', 'utf8');
const { declaracion } = require('./reporte-forma');
const SALIDA = fs.existsSync('/mnt/user-data/outputs') ? '/mnt/user-data/outputs' : os.tmpdir();

console.log('--- 0. Donde esta cada cosa ---');
ok(srv.includes('function tokenVivoSesion(sid, tokenInicial) {') && srv.includes('function tokenVivoInformes(inicial) {') &&
   srv.includes("const tk = typeof token === 'function' ? await token() : token;   // v1.417: el permiso vivo (una funcion) se resuelve en cada peticion") &&
   srv.includes("if (res.status === 401 && typeof token === 'function' && !renovado) { renovado = true; await res.text().catch(() => ''); await token(true); continue; }   // v1.417: vencio en el camino: se renueva y se repite una vez") &&
   srv.includes("await fgAnaliza(pid, hub, tokenVivoSesion(req.session.sid, req.session.token), quienLee, job, false);") &&
   srv.includes("if (t && t.token && !/^aplicacion/.test(String(t.via || ''))) tv = tokenVivoInformes(t);") && srv.includes("try { await fgAnaliza(pid, hub, tv, 'actualizacion automatica (' + motivo + ')', job, true); FG_AUTO.hechos++; }") &&
   srv.includes("const tk = typeof tokenInicial === 'function' ? tokenInicial : ((vivo && vivo.at) || tokenInicial);"),
   'el servidor: el permiso vivo (tokenVivoSesion / tokenVivoInformes), resuelto en apsFetch y apsEnvia (401 -> renovar y repetir), en "Actualizar analisis" a mano y en la actualizacion automatica');
ok(srv.includes("if (Date.now() - j.t > 30 * 60 * 1000 && j.estado !== 'andando') portalFormas.delete(k);"), '   un analisis que lleva mas de 30 minutos leyendo no se borra de la lista de trabajos');
ok(srv.includes('function paAnotaSesion(c, req) {') && srv.includes("if (paAnotaSesion(c, req)) paGuardaConf(c);   // v1.417") && srv.includes("paAnotaSesion(c, req);   // v1.417\n  paGuardaConf(c);") &&
   srv.includes("if (at) { tv = tokenVivoSesion(conf.sid, at); tv.via = 'sesion de ' + (conf.quien || 'quien la programo'); }") && po.includes("con la cuenta de Autodesk de quien la guardo ("),
   '   la actualizacion programada: sin cuenta de informes, lee con la cuenta de Autodesk del administrador que pulso "Guardar" / "Actualizar ahora" (y la ventana dice con cual lee)');
ok(po.includes("const g = $p('pGenerar'); if (g) g.style.display = 'none';") && po.includes("for (const id of ['pActualizar', 'pAuto']) { const b = $p(id); if (b) b.style.display = PO.esAdmin && !PO_ENLACE ? '' : 'none'; }") &&
   po.includes("const b = $p('pPreBtn'); if (b) b.style.display = 'none';") && !po.includes("if (!PO_ENLACE) setTimeout(() => poPrePortada(true), 300);") && po.includes('function poPrePortada(mostrar) {'),
   'el portal: sin "Tomar instantanea ahora" ni "Pre portada" en la barra; la pre portada no se abre sola al entrar (la funcion queda)');
ok(/<script src="js\/portal\.js\?v=545"><\/script>/.test(html) && /\?v=545/.test(idx) && !/\?v=483/.test(idx + html), 'token de cache 484');

(async () => {
  console.log('--- 1. Lo puro (el codigo real) ---');
  const pedidos = [];
  const C = { String, Object, Array, Number, Date, JSON, Promise, Error, Math, RegExp, Map, Set, console, setTimeout, Buffer,
    tokens: new Map(), renovando: new Map(), MARGEN: 5 * 60 * 1000, SCOPES: ['data:read'], RT: { s1: 'rt-1' },
    rtGuardado: (sid) => C.RT[sid] || '', rtGuarda: (sid, rt) => { C.RT[sid] = rt; }, infCuentaLee: () => null, infCuentaGuarda: () => true, sinTokens: (s) => s,
    pideToken: async (cuerpo) => { pedidos.push(cuerpo); if (C.FALLA) throw new Error('token-rechazado'); return { access_token: 'tk-' + (pedidos.length + 1), refresh_token: 'rt-' + (pedidos.length + 1), expires_in: 3600 }; },
    infTokenPara: async () => C.TOKEN, TOKEN: { token: 'tk-inf-2', via: 'cuenta' },
    esperaTurno: async () => {}, duerme: async () => {}, apsFondo: 0, apsPenal: 5000, apsEnfria: 0,
    fetch: async (url, op) => { const at = String((op && op.headers && op.headers.Authorization) || '').replace('Bearer ', ''); C.VISTOS.push(at);
      const malo = C.MUERTOS.includes(at); return { ok: !malo, status: malo ? 401 : 200, headers: { get: () => '' }, text: async () => 'caduco', json: async () => ({ con: at }) }; },
    VISTOS: [], MUERTOS: [] };
  vm.createContext(C);
  vm.runInContext(['tokenVivoSesion', 'tokenVivoInformes', 'apsFetch', 'apsEnvia'].map(n => declaracion(srv, n)).join('\n'), C);
  // la sesion: con permiso fresco no renueva; vencido (o forzado), renueva con el refresco guardado y guarda el nuevo
  C.tokens.set('s1', { at: 'tk-1', exp: Date.now() + 3600 * 1000 });
  const f1 = C.tokenVivoSesion('s1', 'tk-1');
  ok(await f1() === 'tk-1' && !pedidos.length, 'sesion: con el permiso fresco, se usa tal cual (sin pedir nada a Autodesk)');
  C.tokens.get('s1').exp = Date.now() + 60 * 1000;   // vence en 1 min (dentro del margen de 5)
  const f1b = C.tokenVivoSesion('s1', 'tk-1');
  const [a1, a2] = await Promise.all([f1b(), f1b()]);
  ok(a1 === 'tk-2' && a2 === 'tk-2' && pedidos.length === 1 && pedidos[0].grant_type === 'refresh_token' && pedidos[0].refresh_token === 'rt-1' && C.RT.s1 === 'rt-2' && C.tokens.get('s1').at === 'tk-2' && !C.renovando.size,
     '   a punto de vencer: renueva con el refresco guardado (rt-1 -> rt-2), una sola vez aunque lo pidan dos a la vez, y deja el permiso nuevo en la sesion');
  ok(await f1b(true) === 'tk-3' && pedidos.length === 2 && pedidos[1].refresh_token === 'rt-2', '   forzado (un 401): renueva otra vez, con el refresco mas reciente');
  C.FALLA = true; const antes = pedidos.length;
  ok(await f1b(true) === 'tk-3' && pedidos.length === antes + 1, '   si Autodesk rechaza la renovacion, se sigue con el permiso que habia (no se corta la lectura)');
  C.FALLA = false;
  // tokenDe ya esta renovando: se espera a ESA renovacion (mismo candado)
  { let suelta; C.renovando.set('s1', new Promise(r => { suelta = r; })); const pf = f1b(true); await new Promise(r => setTimeout(r, 10)); const n0 = pedidos.length; suelta({ at: 'tk-de-tokenDe', rt: 'rt-x' }); C.renovando.delete('s1');
    ok(await pf === 'tk-de-tokenDe' && pedidos.length === n0, '   si tokenDe (el navegador que sondea) ya esta renovando, se espera a esa renovacion: no se piden dos'); }
  ok(await C.tokenVivoSesion('', 'tk-suelto')(true) === 'tk-suelto', '   sin sesion (sid vacio): el permiso inicial, sin intentar nada');
  // la cuenta de los informes
  const g = C.tokenVivoInformes({ token: 'tk-inf-1', via: 'cuenta' });
  ok(await g() === 'tk-inf-1' && await g(true) === 'tk-inf-2', 'cuenta de los informes: fresco se usa; forzado, pide otro a infTokenPara');
  C.TOKEN = { token: 'tk-app', via: 'aplicacion' };
  ok(await g(true) === 'tk-inf-2', '   si solo queda el permiso de la aplicacion (sin flujos ni incidencias), NO se cambia: se sigue con el de la cuenta');
  // apsFetch: la funcion se resuelve en cada peticion; 401 -> renovar y repetir una vez; un texto, como siempre
  C.VISTOS.length = 0; C.MUERTOS = ['tk-3'];
  C.tokens.set('s2', { at: 'tk-3', exp: Date.now() + 3600 * 1000 }); C.RT.s2 = 'rt-s2';
  const f2 = C.tokenVivoSesion('s2', 'tk-3');
  const r = await C.apsFetch('http://aps/x', f2);
  ok(r.con !== 'tk-3' && C.VISTOS[0] === 'tk-3' && C.VISTOS.length === 2 && C.VISTOS[1] === r.con && C.tokens.get('s2').at === r.con, 'apsFetch con el permiso vivo: Autodesk dice 401 (vencio) -> se renueva y se repite UNA vez (' + C.VISTOS.join(' -> ') + ')');
  C.VISTOS.length = 0; C.MUERTOS = ['tk-texto'];
  let err = null; try { await C.apsFetch('http://aps/x', 'tk-texto'); } catch (e) { err = e; }
  ok(err && err.status === 401 && C.VISTOS.length === 1, '   con un texto (todo el visor), como siempre: el 401 se devuelve tal cual');
  C.VISTOS.length = 0; C.MUERTOS = [];
  const r2 = await C.apsEnvia('http://aps/y', f2, { a: 1 });
  ok(r2.con === C.tokens.get('s2').at && C.VISTOS.length === 1, '   apsEnvia (POST) tambien resuelve la funcion');

  // la actualizacion programada sin cuenta de informes: con la cuenta de quien la programo (conf.sid)
  { const datos = fs.mkdtempSync(path.join(os.tmpdir(), 'v417a-')), FG = path.join(datos, 'portal-forma'); fs.mkdirSync(FG, { recursive: true });
    fs.writeFileSync(path.join(datos, 'portal-proyectos.json'), JSON.stringify({ proyectos: [{ id: 'b.p1', nombre: 'IREN SUR', hub: 'b.h1' }] }));
    const vistos = [];
    const D = { String, Object, Array, Number, Date, JSON, Promise, Error, Math, RegExp, Map, Set, setTimeout, console, path, fs, RAIZ_DATOS: datos, FORMA_GUARDADA_DIR: FG, INF_SIN_USUARIO: 'sin cuenta',
      leeJsonSeguro: (r, v) => { try { return JSON.parse(fs.readFileSync(r, 'utf8')) || v; } catch (e) { return v; } }, sinTokens: (x) => x, guardaYRespalda: (r, o) => fs.writeFileSync(r, JSON.stringify(o)),
      fgMetaDe: () => null, fgAnotaMeta: () => {}, fgRuta: (pid) => path.join(FG, pid + '.json'), INF_ESTADO: { corriendo: false }, infCuentaLee: () => null,
      infTokenPara: async () => ({ token: 'tk-app', via: 'aplicacion' }), fgAnaliza: async (pid, hub, token) => { vistos.push(await token()); },
      tokens: new Map(), renovando: new Map(), MARGEN: 5 * 60 * 1000, SCOPES: ['data:read'], RT: { 'sid-erick': 'rt-e1' }, rtGuardado: (sid) => D.RT[sid] || '', rtGuarda: (sid, rt) => { D.RT[sid] = rt; }, infCuentaGuarda: () => true,
      pideToken: async () => ({ access_token: 'tk-erick', refresh_token: 'rt-e2', expires_in: 3600 }) };
    vm.createContext(D);
    vm.runInContext(srv.slice(srv.indexOf('const FG_AUTO = {'), srv.indexOf('\nasync function fgActualizaGuardados')) + '\n' + ['fgActualizaGuardados', 'paLeeConf', 'paGuardaConf', 'paEstado', 'tokenVivoSesion', 'tokenVivoInformes'].map(n => declaracion(srv, n)).join('\n') + '\nconst PA_CONF = path.join(RAIZ_DATOS, "portal-actualizacion.json");', D);
    const r0 = await D.fgActualizaGuardados('programada 07:00', ['b.p1']);
    ok(r0 === false && /pulsa "Guardar"/.test(D.paEstado().errores[0] || '') && !vistos.length, 'sin cuenta de informes NI sesion anotada: no corre y dice que pulses "Guardar" con tu sesion');
    D.paGuardaConf(Object.assign(D.paLeeConf(), { sid: 'sid-erick', quien: 'Erick' }));
    const r1 = await D.fgActualizaGuardados('programada 07:00', ['b.p1']);
    ok(r1 === true && vistos[0] === 'tk-erick' && D.RT['sid-erick'] === 'rt-e2' && D.paEstado().via === 'sesion de Erick' && D.paEstado().conCuentaPropia === true && D.paEstado().quien === 'Erick',
       '   con la sesion de Erick anotada (su refresco en el servidor): lee con SU cuenta (rt-e1 -> rt-e2) y el estado lo dice (' + D.paEstado().via + ')');
    fs.rmSync(datos, { recursive: true, force: true }); }

  console.log('--- 2. El servidor real: Autodesk vence el permiso a mitad del censo ---');
  const datos2 = fs.mkdtempSync(path.join(os.tmpdir(), 'v417b-')), puerto = 42500 + Math.floor(Math.random() * 90);
  fs.mkdirSync(path.join(datos2, 'portal-forma'), { recursive: true });
  fs.writeFileSync(path.join(datos2, 'portal-proyectos.json'), JSON.stringify({ proyectos: [{ id: 'b.p17', nombre: '100021-IREN SUR', hub: 'b.h' }] }));
  const A = { llamadas: 0, muertos: [], refrescos: [], porToken: {} };
  const carpetas = { f1: ['f2', 'f3'], f2: ['f4'], f3: [], f4: [] };
  const item = (n) => ({ type: 'items', id: 'urn:i' + n, attributes: { displayName: 'DOC-' + n + '.pdf', createTime: '2026-09-0' + (n % 9 + 1) + 'T10:00:00Z', createUserName: 'Ana' }, relationships: { tip: { data: { id: 'urn:v' + n } } } });
  const ver = (n) => ({ type: 'versions', id: 'urn:v' + n, attributes: { versionNumber: 1, storageSize: 1000 } });
  const aps = http.createServer((q, r2) => {
    const at = String(q.headers.authorization || '').replace('Bearer ', '');
    if (q.url.startsWith('/auth/token')) { let b = ''; q.on('data', t => { b += t; }); q.on('end', () => { const ps = new URLSearchParams(b); A.refrescos.push(ps.get('refresh_token'));
      r2.writeHead(200, { 'Content-Type': 'application/json' }); r2.end(JSON.stringify({ access_token: 'tk-nuevo-' + A.refrescos.length, refresh_token: 'rt-nuevo-' + A.refrescos.length, expires_in: 3600 })); }); return; }
    A.llamadas++; A.porToken[at] = (A.porToken[at] || 0) + 1; if (process.env.DEPURA) console.log('aps', at, q.url.slice(0, 90));
    if (A.llamadas > 4 && !A.muertos.includes('tk-a')) A.muertos.push('tk-a');   // a la 5ta lectura (nubes, proyectos, raiz, 1ra carpeta), el permiso con el que arranco "vence"
    if (A.muertos.includes(at)) { r2.writeHead(401, { 'Content-Type': 'application/json' }); r2.end(JSON.stringify({ developerMessage: 'The token has expired' })); return; }
    let out = { data: [], included: [], links: {}, results: [] };
    const mTop = /\/topFolders/.test(q.url), mCont = q.url.match(/\/folders\/([^/]+)\/contents/);
    if (mTop) out = { data: [{ type: 'folders', id: 'f1', attributes: { displayName: '01 ESTUDIO' } }] };
    else if (/\/project\/v1\/hubs$|\/project\/v1\/hubs\?/.test(q.url)) out = { data: [{ type: 'hubs', id: 'b.h', attributes: { name: 'ANIN' } }] };
    else if (/\/hubs\/[^/]+\/projects\?/.test(q.url)) out = { data: [{ type: 'projects', id: 'b.p17', attributes: { name: '100021-IREN SUR' } }] };
    else if (mCont) { const f = decodeURIComponent(mCont[1]); const n = Number(f.slice(1));
      out = { data: (carpetas[f] || []).map(x => ({ type: 'folders', id: x, attributes: { displayName: 'SUB-' + x } })).concat([item(n), item(n + 10)]), included: [ver(n), ver(n + 10)], links: {} }; }
    r2.writeHead(200, { 'Content-Type': 'application/json' }); r2.end(JSON.stringify(out));
  });
  await new Promise(r => aps.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + aps.address().port;
  const env = Object.assign({}, process.env, { PORT: String(puerto), DATOS_DIR: datos2, HORA_CIERRE: '24', HORA_APERTURA: '0', ADMIN_USER: 'admin', ADMIN_PASS: 'clave-de-prueba', APS_API_BASE: base, APS_AUTH_BASE: base + '/auth', PRUEBA_SESION: '1' });
  delete env.GH_TOKEN; delete env.GH_REPO; delete env.VISOR_ACCESO;
  const envoltorio = path.join(process.cwd(), '_srv-prueba-v417.js');
  fs.writeFileSync(envoltorio, srv.replace("const API_BASE = 'https://developer.api.autodesk.com';", "const API_BASE = process.env.APS_API_BASE || 'https://developer.api.autodesk.com';")
    .replace("const AUTH_BASE = 'https://developer.api.autodesk.com/authentication/v2';", "const AUTH_BASE = process.env.APS_AUTH_BASE || 'https://developer.api.autodesk.com/authentication/v2';"));
  const pr = cp.spawn(process.execPath, [envoltorio], { env, cwd: process.cwd() }); let log = ''; pr.stdout.on('data', t => { log += t; }); pr.stderr.on('data', t => { log += t; });
  const pide = (r, metodo, cuerpo, cookie) => new Promise((resv) => { const q = http.request({ host: '127.0.0.1', port: puerto, path: r, method: metodo || 'GET', timeout: 8000, headers: Object.assign({ 'Content-Type': 'application/json' }, cookie ? { Cookie: cookie } : {}) },
    (x) => { let b = ''; x.on('data', t => { b += t; }); x.on('end', () => { let j = null; try { j = JSON.parse(b); } catch (e) {} resv({ status: x.statusCode, j, cookie: (x.headers['set-cookie'] || []).map(c => c.split(';')[0]).join('; ') }); }); });
    q.on('error', () => resv({ status: 0 })); q.on('timeout', () => { q.destroy(); resv({ status: 0 }); }); q.end(cuerpo ? JSON.stringify(cuerpo) : undefined); });
  let listo = false; for (let i = 0; i < 80 && !listo; i++) { await new Promise(r => setTimeout(r, 500)); listo = (await pide('/acceso')).status === 200; }
  ok(listo, 'el servidor arranca');
  let ck = (await pide('/api/acceso/admin', 'POST', { usuario: 'admin', clave: 'clave-de-prueba' })).cookie;
  const s = await pide('/api/__prueba/sesion-autodesk', 'POST', { token: 'tk-a', nombre: 'Erick', portal: true, rt: 'rt-1' }, ck); if (s.cookie) ck = s.cookie;
  const t = await pide('/api/portal/b.p17/forma', 'POST', { hub: 'b.h' }, ck);
  ok(t.status === 200 && t.j && t.j.trabajo, '"Actualizar analisis" de IREN SUR arranca (trabajo ' + (t.j && t.j.trabajo) + ')');
  let j = null; for (let i = 0; i < 120; i++) { await new Promise(r => setTimeout(r, 500)); j = (await pide('/api/portal/forma/' + t.j.trabajo, 'GET', null, ck)).j; if (process.env.DEPURA) console.log('sondeo', JSON.stringify(j).slice(0, 300)); if (j && j.estado !== 'andando') break; }
  const g2 = (() => { try { return JSON.parse(fs.readFileSync(path.join(datos2, 'portal-forma', 'b.p17.json'), 'utf8')); } catch (e) { return null; } })();
  ok(j && j.estado === 'listo' && j.completitud && j.completitud.completo === true && j.completitud.carpetasNoLeidas === 0 && j.archivos === 8,
     'el permiso vencio a la 5ta lectura y aun asi el analisis termina COMPLETO: los 8 archivos de las 4 carpetas, ninguna sin leer (' + (j ? 'estado ' + j.estado + ', ' + JSON.stringify(j.completitud) + (j.error ? ', error: ' + j.error : '') : 'sin respuesta') + ')');
  ok(A.refrescos.length === 1 && A.refrescos[0] === 'rt-1' && (A.porToken['tk-a'] || 0) >= 5 && (A.porToken['tk-nuevo-1'] || 0) >= 3,
     '   Autodesk recibio UNA renovacion (con el refresco rt-1) y las lecturas siguieron con el permiso nuevo (tk-a: ' + A.porToken['tk-a'] + ', tk-nuevo-1: ' + A.porToken['tk-nuevo-1'] + ')');
  ok(g2 && g2.DF && g2.DF.filas.length === 8 && g2.completitud && g2.completitud.completo === true && g2.quien === 'Erick', '   y queda GUARDADO para todos (8 archivos, completo, por Erick)');
  // la sesion siguio viva: la siguiente peticion usa el permiso renovado (el refresco nuevo quedo guardado)
  const t2 = await pide('/api/portal/b.p17/forma-guardada?completo=1', 'GET', null, ck);   // v1.419: con los datos dentro solo a pedido
  ok(t2.status === 200 && t2.j && t2.j.estado === 'listo' && t2.j.archivos === 8, '   el administrador sigue dentro (la sesion no se cayo con la renovacion) y ve el analisis guardado');
  // "Guardar" anota la sesion del administrador; "Actualizar ahora" sin cuenta de informes lee con ella (y renueva su refresco)
  const pu = await pide('/api/portal/actualizacion', 'PUT', { activo: true, horas: ['07:00', '13:00'], proyectos: ['b.p17'] }, ck);
  const confA = (() => { try { return JSON.parse(fs.readFileSync(path.join(datos2, 'portal-actualizacion.json'), 'utf8')); } catch (e) { return null; } })();
  ok(pu.status === 200 && pu.j && pu.j.conCuentaPropia === true && pu.j.quien === 'Erick' && confA && confA.sid && confA.quien === 'Erick', '"Guardar" anota la sesion de Erick (portal-actualizacion.json: sid y quien) y la ventana sabra que lee con su cuenta');
  const n0 = A.refrescos.length;
  const ah = await pide('/api/portal/actualizacion/ahora', 'POST', null, ck);
  let e2 = null; for (let i = 0; i < 120; i++) { await new Promise(r => setTimeout(r, 500)); e2 = (await pide('/api/portal/actualizacion', 'GET', null, ck)).j; if (e2 && !e2.corriendo && e2.ultima) break; }
  ok(ah.status === 200 && ah.j && ah.j.ok === true && e2 && e2.hechos === 1 && !e2.errores.length && e2.via === 'sesion de Erick' && A.refrescos.length >= n0 + 1,
     '"Actualizar ahora" sin cuenta de informes: lee con la cuenta de Erick (' + (e2 && e2.via) + '), 1 proyecto actualizado, sin errores; Autodesk renovo su refresco (' + A.refrescos.join(' -> ') + ')');
  pr.kill(); aps.close(); try { fs.unlinkSync(envoltorio); } catch (e) {}
  if (!(j && j.estado === 'listo' && e2 && e2.hechos === 1)) console.log(log.slice(-2500));

  console.log('--- 3. El portal en un navegador: la barra ---');
  const datos3 = fs.mkdtempSync(path.join(os.tmpdir(), 'v417c-')), puerto3 = 42600 + Math.floor(Math.random() * 90);
  fs.mkdirSync(path.join(datos3, 'informes'), { recursive: true });
  fs.writeFileSync(path.join(datos3, 'informes', 'inf-2026-10-22-1000.json'), JSON.stringify({ fecha: '2026-10-22', hora: '10:00', proyectos: [{ id: 'b.p17', nombre: '100021-IREN SUR', hub: 'b.h', resumen: { docs: { total: 1, aprobados: 0, porEstado: {}, porCarpeta: {} }, incid: { total: 0, porEstado: {}, porCriticidad: {}, vencidas: 0, criterio: 'criticidad', serieNeta: [], estados: 'forma' }, flujos: { total: 0, porEstado: {}, porPlantilla: {}, vencidos: 0 } } }] }));
  const aps3 = http.createServer((q, r2) => { r2.writeHead(200, { 'Content-Type': 'application/json' }); r2.end(JSON.stringify({ data: [], included: [], links: {}, results: [] })); });
  await new Promise(r => aps3.listen(0, '127.0.0.1', r));
  const env3 = Object.assign({}, process.env, { PORT: String(puerto3), DATOS_DIR: datos3, HORA_CIERRE: '24', HORA_APERTURA: '0', ADMIN_USER: 'admin', ADMIN_PASS: 'clave-de-prueba', APS_API_BASE: 'http://127.0.0.1:' + aps3.address().port, PRUEBA_SESION: '1' });
  delete env3.GH_TOKEN; delete env3.GH_REPO; delete env3.VISOR_ACCESO;
  const env3b = path.join(process.cwd(), '_srv-prueba-v417b.js');
  fs.writeFileSync(env3b, srv.replace("const API_BASE = 'https://developer.api.autodesk.com';", "const API_BASE = process.env.APS_API_BASE || 'https://developer.api.autodesk.com';"));
  const pr3 = cp.spawn(process.execPath, [env3b], { env: env3, cwd: process.cwd() }); let log3 = ''; pr3.stdout.on('data', t => { log3 += t; }); pr3.stderr.on('data', t => { log3 += t; });
  const pide3 = (r) => new Promise((resv) => { const q = http.request({ host: '127.0.0.1', port: puerto3, path: r, timeout: 4000 }, (x) => { x.resume(); x.on('end', () => resv(x.statusCode)); }); q.on('error', () => resv(0)); q.on('timeout', () => { q.destroy(); resv(0); }); q.end(); });
  listo = false; for (let i = 0; i < 80 && !listo; i++) { await new Promise(r => setTimeout(r, 500)); listo = (await pide3('/acceso')) === 200; }
  ok(listo, 'el servidor arranca');
  fs.writeFileSync(path.join(datos3, 'conf.json'), JSON.stringify({ B: 'http://127.0.0.1:' + puerto3, SAL: SALIDA }));
  fs.writeFileSync(path.join(datos3, 'v.py'), String.raw`from playwright.sync_api import sync_playwright
import json,sys
C=json.load(open(sys.argv[1])); B=C["B"]; SAL=C["SAL"]
R={"err":[]}
BOT="(()=>({vis:['pGenerar','pPreBtn','pEnlaces','pActualizar','pAuto','pModelos','pVisor'].map(id=>{const b=document.getElementById(id); return [id, !!b && getComputedStyle(b).display!=='none']}), pre:(()=>{const w=document.getElementById('pPre'); return w ? getComputedStyle(w).display : 'no existe'})(), n:PO.proyectos.length, admin:PO.esAdmin}))()"
with sync_playwright() as p:
  b=p.chromium.launch()
  ctx=b.new_context(viewport={"width":1500,"height":1000})
  ctx.request.post(B+"/api/acceso/admin", data={"usuario":"admin","clave":"clave-de-prueba"})
  ctx.request.post(B+"/api/__prueba/sesion-autodesk", data={"token":"tk-a","nombre":"Erick","portal":True})
  pg=ctx.new_page(); pg.on("pageerror", lambda x: R["err"].append("admin: "+str(x)[:300]))
  pg.goto(B+"/portal.html")
  pg.wait_for_function("typeof PO!=='undefined' && PO.rolLeido===true && PO.proyectos.length>0", timeout=60000); pg.wait_for_timeout(1500)
  R["A"]=pg.evaluate(BOT)
  try:
    pg.screenshot(path=SAL+"/v1.417-barra-del-portal.png", clip={"x":0,"y":0,"width":1500,"height":70})
  except Exception as e:
    R["cap"]=str(e)
  b.close()
print(json.dumps(R))
`);
  const salida = await new Promise((resv) => { const pp = cp.spawn('python3', [path.join(datos3, 'v.py'), path.join(datos3, 'conf.json')]); let so = '', se = ''; pp.stdout.on('data', t => { so += t; }); pp.stderr.on('data', t => { se += t; }); pp.on('close', () => resv({ so, se })); });
  let B = null; try { B = JSON.parse(salida.so.trim().split('\n').pop()); } catch (e) { B = null; }
  pr3.kill(); aps3.close(); try { fs.unlinkSync(env3b); } catch (e) {}
  if (!B) { ok(false, 'el portal se abrio en el navegador'); console.log(salida.se.slice(-2500), log3.slice(-1500)); }
  else {
    ok(!B.err.length, 'sin errores de JavaScript' + (B.err.length ? ': ' + B.err.join(' | ') : ''));
    const v = Object.fromEntries(B.A.vis);
    ok(B.A.admin && !v.pGenerar && !v.pPreBtn && v.pEnlaces && v.pActualizar && v.pAuto && v.pModelos && v.pVisor, 'el ADMINISTRADOR ya no ve "Tomar instantanea ahora" ni "Pre portada"; sigue con "Compartir por enlace", "Actualizar", "Actualizacion automatica", "Modelos" e "Ir al visor"');
    ok(B.A.pre !== 'flex', '   la pre portada no se abre sola al entrar (' + B.A.pre + ')');
    ok(!B.cap && fs.existsSync(path.join(SALIDA, 'v1.417-barra-del-portal.png')), 'captura: v1.417-barra-del-portal.png');
  }
  fs.rmSync(datos2, { recursive: true, force: true }); fs.rmSync(datos3, { recursive: true, force: true });
  if (fallos) { console.log('\n== ' + fallos + ' FALLOS =='); process.exit(1); }
  console.log('\n== v1.417 EN ORDEN ==');
})().catch(e => { console.log('FALLO (excepcion): ' + (e && e.stack || e)); process.exit(1); });
