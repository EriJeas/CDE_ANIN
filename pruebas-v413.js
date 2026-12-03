/*
 * BATERIA v1.412 — "CREADO POR" Y "ASIGNADO A" CON EL NOMBRE DE QUIEN YA NO ESTA EN EL PROYECTO; LA "CURVA DE AVANCE DE
 * INCIDENCIAS" SE VE EN GRANDE. Ejecutar: node pruebas-v413.js
 *
 * El caso (Erick, 21/10/2026, Sechura, con la v1.411): en las tablas salian codigos (AU3JCFGEMT37YWFL, NASAMX2ASZYW,
 * RH9FPJJX827J en "Creado por"; 493835386, 493798945 en "Asignado a"): "hay usuarios que se han retirado del proyecto ...
 * necesito que aparezca el usuario aunque diga eliminado". La lista de miembros que pedia el visor era la que la API da
 * por defecto (activos y pendientes); los retirados salen con filter[status]=deleted. Los numeros son empresas y
 * funciones (member_group_id). Se comprueba, con el codigo real:
 *   - genteDelProyecto trae a los RETIRADOS aparte ("Nombre (eliminado)"; no se ofrecen para asignar), las empresas del
 *     proyecto y las funciones por su numero (con la cuenta del usuario y, si Autodesk se la niega, con el permiso de la
 *     aplicacion) y los nombres que el administrador puso a mano; nada de eso pisa a los miembros activos;
 *   - la lectura de incidencias (censaPortafolio) los usa y dice cuantos retirados salen y que codigos quedan sin nombre;
 *   - el portal: las tablas con los nombres, el aviso, el boton para ponerle nombre a un codigo (administrador) y la
 *     "Curva de avance de incidencias" (y la "Curva S de diseno") con "ver en grande" y clic en una semana (o mes).
 */
const fs = require('fs'), vm = require('vm'), path = require('path'), os = require('os'), cp = require('child_process'), http = require('http');
let fallos = 0;
const ok = (c, m) => { if (c) console.log('  OK  ' + m); else { console.log('FALLO ' + m); fallos++; } };
const srv = fs.readFileSync('server.js', 'utf8'), po = fs.readFileSync('public/js/portal.js', 'utf8'), app = fs.readFileSync('public/js/app.js', 'utf8'), html = fs.readFileSync('public/portal.html', 'utf8'), idx = fs.readFileSync('public/index.html', 'utf8');
const { declaracion } = require('./reporte-forma');
const SALIDA = fs.existsSync('/mnt/user-data/outputs') ? '/mnt/user-data/outputs' : os.tmpdir();
const cuentaPor = (filas, f) => { const m = {}; for (const x of filas) m[f(x)] = (m[f(x)] || 0) + 1; return m; };

console.log('--- 0. Donde esta cada cosa ---');
ok(srv.includes('`${API_BASE}/construction/admin/v1/projects/${limpio}/users?filter[status]=deleted`') && srv.includes("out.retirados.push({ id, nombre, etiqueta: nombre + ' (eliminado)'") &&
   srv.includes('`${API_BASE}/hq/v1/accounts/${accG}/projects/${limpio}/companies`') && srv.includes('async function hqTodo(url, token, paginar, soloApp) {') && srv.includes('async function tokenAppCuenta() {'),
   'el servidor: los miembros RETIRADOS (filter[status]=deleted), las empresas del proyecto (HQ) y el permiso de la aplicacion si la cuenta no alcanza');
ok(srv.includes("for (const r of (g.retirados || [])) if (r.id && !quien[String(r.id)]) quien[String(r.id)] = r.etiqueta || r.nombre;") &&
   srv.includes("q.nombres = { retirados: u.ret.size, sinNombre:") && srv.includes('nombres: p.nombres || null }, infDetalleFiConCreador(flP, inP))') && srv.includes('nombres: job.nombres }); }') && srv.includes('nombres: g.nombres || null'),
   '   la lectura de incidencias los usa (solo llenan huecos) y lo que encontro queda con el analisis y la instantanea');
ok(srv.includes("app.get('/api/portal/:pid/nombres', requirePortal, nombresCodApi);") && srv.includes("app.get('/api/enlace/nombres/:pid', requireEnlace, nombresCodApi);") &&
   srv.includes("app.put('/api/portal/:pid/nombre', requirePortal, (req, res) => {") && srv.includes("if (!(req.session && req.session.admin) || req.enlaceOk) return res.status(403)"),
   '   los nombres que pone el administrador a un codigo: se leen con sesion (o por enlace) y solo el administrador los escribe');
ok(po.includes("h += '<div class=\"pPersonas\">' + poPersonasHtml(inc, Fi, 'creado por', 'Creado por', nom) + poPersonasHtml(inc, Fi, 'asignado a', 'Asignado a', nom) + '</div>' + (det.portafolio ? '' : poNombresHtml(det, inc, nom)); }") &&
   po.includes("const nb = e.target.closest && e.target.closest('[data-nombrar]');") && po.includes("{ id: 'px-i:semana de creaci\\u00f3n', selI: poIdxFecha(cvI, sI('semana de creaci\\u00f3n'))") &&
   po.includes("{ id: 'px-d:mes', selI: poIdxFecha(curvaS, sD('mes'))"),
   'el portal -> "Flujos de trabajo e incidencias": las tablas con los nombres y el aviso debajo; la curva con "ver en grande" (y la Curva S de documentos)');
ok(app.includes("const x = (incGente.retirados || []).find(y => y.id === String(id)) || (incGente.grupos || []).find(y => y.id === String(id));"), 'el visor (ficha de la incidencia): "Asignado a" tambien con el nombre de quien ya no esta');
ok(html.includes('.pPerNombrar {') && /<script src="js\/portal\.js\?v=548"><\/script>/.test(html) && /\?v=548/.test(idx) && !/\?v=482/.test(idx + html), 'estilos del boton y token de cache 483');

(async () => {
  console.log('--- 1. genteDelProyecto (el codigo real) ---');
  // ---- un Autodesk de mentira para la gente del proyecto ----
  const ACTIVOS = [{ autodeskId: 'U1', firstName: 'Revisor', lastName: 'ANIN Arquitectura', companyId: 'c-anin', companyName: 'ANIN', roles: [{ id: 'r-uuid-1', name: 'GHEMET-Diseño', roleGroupId: '543858385' }] },
    { autodeskId: 'U2', firstName: 'Yanela', lastName: 'Vargas Vargas', companyId: 'c-anin', companyName: 'ANIN', roles: [] }];
  const RETIRADOS = [{ autodeskId: 'AU3JCFGEMT37YWFL', firstName: 'Jesenia', lastName: 'Custodio', status: 'deleted', email: 'jc@x.pe', companyName: 'GHEMET', roles: [{ id: 'r-uuid-9', name: 'ANIN-TIC', roleGroupId: '493111222' }] },
    { autodeskId: 'NASAMX2ASZYW', name: 'WIDMARK JARA', status: 'deleted', roles: [] },
    { autodeskId: 'U2', firstName: 'Yanela', lastName: 'Vargas Vargas', status: 'deleted' },                // (activa: NO sale como eliminada)
    { autodeskId: 'ACTIVO999XX9', firstName: 'Se', lastName: 'Colo', status: 'active' }];                   // (si Autodesk ignorara el filtro)
  const EMPRESAS = Array.from({ length: 100 }, (_, k) => ({ id: 'e' + k, name: 'Empresa ' + k, member_group_id: String(600000000 + k) })).concat([{ id: 'e-ukdt', name: 'UKDT', member_group_id: '493835386' }]);
  const T = { llamadas: [], fallaRetirados: false, fallaApp: false, tokens: 0 };
  const err = (s, b) => { const e = new Error('APS ' + s + ': ' + (b || '')); e.status = s; return e; };
  const apsGente = async (url, token) => {
    T.llamadas.push(url.replace('https://aps', '') + ' [' + token + ']');
    const [ruta, qs] = url.split('?'), q = new URLSearchParams(qs || '');
    if (/\/construction\/admin\/v1\/projects\/p17\/users$/.test(ruta)) {
      if (q.get('filter[status]') === 'deleted') { if (T.fallaRetirados) throw err(400, '{"detail":"filter not allowed"}'); return { pagination: { totalResults: RETIRADOS.length }, results: RETIRADOS.slice(+q.get('offset') || 0, (+q.get('offset') || 0) + 100) }; }
      return { pagination: { totalResults: ACTIVOS.length }, results: ACTIVOS };
    }
    if (/\/construction\/admin\/v1\/projects\/p17$/.test(ruta)) return { id: 'p17', accountId: 'acc1' };
    if (/\/hq\/v[12]\/accounts\/acc1\/projects\/p17\/industry_roles$/.test(ruta)) { if (token !== 'tk-app' || T.fallaApp) throw err(403, '{"code":"Forbidden"}'); return [{ id: 'ir1', name: 'ANIN-Arqueología', member_group_id: 493798945 }]; }
    if (/\/hq\/v1\/accounts\/acc1\/projects\/p17\/companies$/.test(ruta)) { if (token !== 'tk-app' || T.fallaApp) throw err(403, '{"code":"Forbidden"}'); const off = +q.get('offset') || 0, lim = +q.get('limit') || 10; return EMPRESAS.slice(off, off + lim); }
    if (/issue-types/.test(url)) return { results: [{ id: 't1', title: 'Revisores', subtypes: [{ id: 's1', title: 'Revisores - ANIN' }] }] };
    if (/issue-attribute-definitions/.test(url)) return { results: [] };
    return { results: [] };
  };
  const MANUAL = { p17: { 'KQ7MANUAL9ZZ': 'Rubi Canaza Alfaro' } };
  const G = { String, Object, Number, Math, Date, Array, Map, Set, JSON, Promise, RegExp, Error, encodeURIComponent, console, Buffer,
    API_BASE: 'https://aps', cacheGente: new Map(), rolesAprendidos: new Map(), ROLES_NOMBRES_FILE: 'roles.json', NOMBRES_COD_FILE: 'nombres.json',
    leerJson: (f) => f === 'nombres.json' ? JSON.parse(JSON.stringify(MANUAL)) : null, sinTokens: (s) => s,
    apsFetch: (u, t) => apsGente(u, t), pideToken: async () => { T.tokens++; return { access_token: 'tk-app', expires_in: 3600 }; } };
  vm.createContext(G);
  vm.runInContext(['traeTodo', 'genteDelProyecto', 'agregaNombres', 'hqTodo', 'tokAppCuenta', 'tokenAppCuenta'].map(n => declaracion(srv, n)).join('\n'), G);
  const g = await vm.runInContext('genteDelProyecto("b.p17", "p17", "tk")', G);
  ok(g.retirados.map(r => r.id + '=' + r.etiqueta).join(' | ') === 'AU3JCFGEMT37YWFL=Jesenia Custodio (eliminado) | NASAMX2ASZYW=WIDMARK JARA (eliminado)',
     'los RETIRADOS del proyecto (filter[status]=deleted) con su nombre y "(eliminado)": ' + g.retirados.map(r => r.etiqueta).join(', '));
  ok(!g.retirados.some(r => r.id === 'U2' || r.id === 'ACTIVO999XX9') && g.usuarios.map(u => u.id).join(',') === 'U1,U2',
     '   un miembro activo nunca sale como eliminado (aunque venga en la lista de retirados), y los retirados NO entran a la lista para asignar');
  const gr = Object.fromEntries(g.grupos.map(x => [x.id, x.nombre + ' (' + x.tipo + ')']));
  ok(gr['493835386'] === 'UKDT (empresa)' && gr['493798945'] === 'ANIN-Arqueología (rol)' && gr['493111222'] === 'ANIN-TIC (rol)' && !gr['543858385'] && g.grupos.length === 103,
     'los NUMEROS: 493835386 = UKDT (empresa del proyecto, en la 2a pagina), 493798945 = ANIN-Arqueología (funcion), 493111222 = ANIN-TIC (la funcion de un retirado); 543858385 ya lo tenia el miembro activo');
  ok(T.tokens === 1 && T.llamadas.some(l => /companies\?limit=100&offset=100 \[tk-app\]/.test(l)) && T.llamadas.some(l => /companies\?limit=100&offset=0 \[tk\]/.test(l)) && T.llamadas.some(l => /industry_roles \[tk-app\]/.test(l)),
     '   con la cuenta del usuario primero; como Autodesk se la nego (403), con el permiso de la aplicacion (un solo token, guardado)');
  ok(JSON.stringify(g.manuales) === JSON.stringify({ 'KQ7MANUAL9ZZ': 'Rubi Canaza Alfaro' }) && !g.avisosNombres.length && g.roles.length === 1 && g.roles[0].nombre === 'GHEMET-Diseño',
     '   los nombres que puso el administrador; sin avisos; las funciones de siempre, intactas');
  // si Autodesk no da los retirados (o tampoco a la aplicacion): no se cae nada y se dice
  // "Uso de licencias" (solo correos de miembros): sin los nombres extra; despues, quien los pide los recibe sin volver a pedir los miembros
  G.cacheGente.clear(); const n0 = T.llamadas.length;
  const gU = await vm.runInContext('genteDelProyecto("b.p17", "p17", "tk", { nombres: false })', G), llU = T.llamadas.slice(n0), sinRet = !gU.retirados && gU.usuarios.length === 2;
  const n1 = T.llamadas.length, gC = await vm.runInContext('genteDelProyecto("b.p17", "p17", "tk")', G), llC = T.llamadas.slice(n1);
  ok(sinRet && !llU.some(l => /deleted|companies/.test(l)) && gC.retirados.length === 2 && gC.grupos.length === 103 && !llC.some(l => /\/users\?limit=100/.test(l)) && llC.some(l => /deleted/.test(l)),
     '"Uso de licencias" no pide los retirados ni las empresas (' + llU.length + ' consultas); quien los pide despues los recibe sin volver a pedir los miembros');
  G.cacheGente.clear(); T.fallaRetirados = true; T.fallaApp = true;
  const g2 = await vm.runInContext('genteDelProyecto("b.p17", "p17", "tk")', G);
  ok(g2.usuarios.length === 2 && !g2.retirados.length && g2.avisosNombres.some(a => /^usuarios retirados del proyecto: APS 400/.test(a)) && g2.avisosNombres.some(a => /^empresas del proyecto: con la cuenta: APS 403.* · con la aplicacion: APS 403/.test(a)),
     'si Autodesk no los da: la gente de siempre sigue y se dice por que (' + g2.avisosNombres.map(a => a.slice(0, 60)).join(' | ') + ')');
  T.fallaRetirados = false; T.fallaApp = false; G.cacheGente.clear();

  console.log('--- 2. La lectura de incidencias (censaPortafolio, el codigo real) ---');
  // 320 incidencias en 16 semanas; creadas por un activo, dos retirados, un codigo que nadie conoce, uno con nombre puesto a
  // mano y uno que solo conocen los flujos; asignadas a una funcion activa, una empresa y una funcion por su numero y un numero desconocido
  const CRE = ['U1', 'AU3JCFGEMT37YWFL', 'NASAMX2ASZYW', 'RH9FPJJX827J', 'KQ7MANUAL9ZZ', 'RV1'], ASI = ['543858385', '493835386', '493798945', '493000999', ''];
  const L = Array.from({ length: 320 }, (_, k) => ({ id: 'i' + k, displayId: 500 + k, status: ['open', 'closed', 'closed', 'draft'][k % 4], title: 'Inc ' + k, description: '', createdBy: CRE[k % 6], assignedTo: ASI[k % 5],
    assignedToType: /^\d+$/.test(ASI[k % 5]) ? 'role' : 'user', issueSubtypeId: 's1', createdAt: new Date(Date.UTC(2026, 5, 1) + Math.floor(140 * Math.pow(k / 320, 0.8)) * 86400000).toISOString(),
    deleted: false, customAttributes: [], linkedDocuments: [] }));
  for (const x of L) if (x.status === 'closed') x.closedAt = new Date(Date.parse(x.createdAt) + (12 + (x.displayId % 23)) * 86400000).toISOString();   // (cerradas 12 a 34 dias despues)
  const pagina = (url) => {
    const q = new URLSearchParams(url.split('?')[1] || ''), off = +q.get('offset') || 0, lim = +q.get('limit') || 100, st = q.get('filter[status]');
    let LL = st ? L.filter(x => x.status === st) : L.slice(); LL = LL.sort((a, b) => a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0); if ((q.get('sortBy') || '') === '-createdAt') LL.reverse();
    return { pagination: { totalResults: LL.length, offset: off, limit: lim }, results: LL.slice(off, off + lim).map(x => Object.assign({}, x)) };
  };
  Object.assign(G, { ISSUES: (pid) => 'https://aps/construction/issues/v1/projects/' + pid,
    proyectosDeTodasLasNubes: async () => ({ hubs: [{ id: 'b.h', nombre: 'GHEMET' }], proys: [{ id: 'b.p17', nombre: '100017-E.S. SECHURA', hub: 'b.h' }] }),
    pagNextUrl: async (u) => /\/reviews\?/.test(u) ? [{ id: 'rv', status: 'OPEN', name: 'Flujo 1', sequenceId: 1, createdAt: '2026-06-01', createdBy: { autodeskId: 'RV1', name: 'Claudia Albornoz' } }] : [],
    paginaIssues: async (url) => pagina(url) });
  vm.runInContext([srv.slice(srv.indexOf('const ESTADOS_INCIDENCIA = {'), srv.indexOf('function estadoIncidencia(')), srv.slice(srv.indexOf('const ESTADOS_ACC = ['), srv.indexOf('\n', srv.indexOf('const ESTADOS_ACC = [')))]
    .concat(['estadoIncidencia', 'estadoFlujo', 'estadoVencimiento', 'atributoDe', 'criticidadDe', 'descLimpia', 'chinchetaCorta', 'cuentaIncidenciasForma', 'verificaIncidencias', 'censaPortafolio'].map(n => declaracion(srv, n))).join('\n'), G);
  const R = await vm.runInContext('censaPortafolio("tk", "b.h", { errores: [] }, ["b.p17"])', G);
  const pc = cuentaPor(R.incid, x => x.o), pa = cuentaPor(R.incid, x => x.a || '(sin asignar)'), nm = R.proys[0].nombres || {};
  console.log('       (Creado por: ' + JSON.stringify(pc) + ')\n       (Asignado a: ' + JSON.stringify(pa) + ')');
  ok(pc['Jesenia Custodio (eliminado)'] && pc['WIDMARK JARA (eliminado)'] && !pc.AU3JCFGEMT37YWFL && !pc.NASAMX2ASZYW && pc['Revisor ANIN Arquitectura'] && pc['Rubi Canaza Alfaro'] && pc['Claudia Albornoz'],
     '"CREADO POR": AU3JCFGEMT37YWFL -> Jesenia Custodio (eliminado), NASAMX2ASZYW -> WIDMARK JARA (eliminado); el nombre puesto a mano y el que solo conocen los flujos tambien salen');
  ok(pa['UKDT'] && pa['ANIN-Arqueología'] && pa['GHEMET-Diseño'] && !pa['493835386'] && !pa['493798945'] && pa['493000999'] && pc.RH9FPJJX827J,
     '"ASIGNADO A": 493835386 -> UKDT y 493798945 -> ANIN-Arqueología; lo que Autodesk no identifica de ninguna forma queda como codigo (493000999, RH9FPJJX827J)');
  ok(nm.retirados === 2 && JSON.stringify(nm.sinNombre) === JSON.stringify(['493000999', 'RH9FPJJX827J']) && nm.sinNombreTotal === 2 && JSON.stringify(nm.manuales) === JSON.stringify({ KQ7MANUAL9ZZ: 'Rubi Canaza Alfaro' }) && Array.isArray(nm.avisos) && !nm.avisos.length && !('_nom' in R.proys[0]),
     '   y lo dice: ' + JSON.stringify(nm) + ' (el que solo conocen los flujos no cuenta como sin nombre)');
  ok(R.incid.length === 320 && R.proys[0].verif && R.proys[0].verif.cuadra, '   la lectura sigue completa y verificada con Forma (320)');

  console.log('--- 3. El portal y el visor (lo puro) ---');
  const P = { String, Object, Number, Math, Map, Set, Array, RegExp, JSON, Date, isNaN, PO_ENLACE: false, PO: { esAdmin: true, cmp: null } }; vm.createContext(P);
  vm.runInContext(['escP', 'poCab', 'poFiltra', 'poEscala', 'poLinea', 'poAcumulada'].map(n => declaracion(po, n)).join('\n') + '\n' + po.slice(po.indexOf('const poColorEstado ='), po.indexOf('\n', po.indexOf('const poColorIncidencia ='))) + '\n' +
    po.slice(po.indexOf('const PO_ORDEN_EST = ['), po.indexOf('async function poCmpForma(')) + '\nconst fmt = (n) => Number(n || 0).toLocaleString("es-PE");', P);
  const cods = ['AU3JCFGEMT37YWFL', 'NASAMX2ASZYW', 'RH9FPJJX827J', '493835386', '493798945'], noms = ['Jesenia Custodio', 'ERICK SANTIAGO BALMACEDA OBLEA', 'ANIN BIM_C', 'GHEMET-Diseño', 'KP1-Director de Proyecto', 'ANIN MEP_A', '(sin asignar)', 'ANIN-IISS', 'Jesenia Custodio (eliminado)', 'DIRECTOR DEL PROYECTO GHEMET'];
  ok(cods.every(k => P.poEsCodigo(k)) && noms.every(k => !P.poEsCodigo(k)), 'los codigos de tus capturas se reconocen como codigos (' + cods.join(', ') + '); los nombres, no');
  const inc = R.incid.map(x => ({ estado: x.e, o: x.o, a: x.a, f: x.f, 'creado por': x.o || '(sin dato)', 'asignado a': x.a || '(sin asignar)' }));
  const det = { conSesion: true, fi: { nombres: nm } }, nomA = P.poNomInfo(det, { '777': 'Fulano' }), t1 = P.poPersonasHtml(inc, {}, 'creado por', 'Creado por', nomA), t2 = P.poPersonasHtml(inc, {}, 'asignado a', 'Asignado a', nomA);
  ok(/data-k="RH9FPJJX827J"[^>]*><button class="pPerNombrar" data-nombrar="RH9FPJJX827J"[^>]*>\u270e<\/button>RH9FPJJX827J<\/td>/.test(t1) && /data-nombrar="493000999"/.test(t2) && !/data-nombrar="Jesenia/.test(t1) && (t1 + t2).match(/data-nombrar=/g).length === 2,
     'las tablas: el boton \u270e junto a cada codigo sin nombre (y solo ahi), para el administrador');
  P.PO.esAdmin = false; const nomV = P.poNomInfo(det, {}), t3 = P.poPersonasHtml(inc, {}, 'creado por', 'Creado por', nomV), av = P.poNombresHtml(det, inc, nomV); P.PO.esAdmin = true;
  const avA = P.poNombresHtml(det, inc, nomA);
  ok(!/data-nombrar/.test(t3) && /2 persona\(s\) ya no son miembros del proyecto/.test(avA) && /2 codigo\(s\) sin nombre \(493000999, RH9FPJJX827J\)/.test(avA) && /Pulsa \u270e junto al codigo/.test(avA) && /El administrador les puede poner nombre/.test(av),
     '   sin el boton para quien no es administrador; el aviso: "2 persona(s) ya no son miembros ... 2 codigo(s) sin nombre (493000999, RH9FPJJX827J) ..."');
  const conMan = inc.map(x => Object.assign({}, x, { 'creado por': x.o === 'RH9FPJJX827J' ? 'Gloria Medina' : x['creado por'] })), nomM = P.poNomInfo(det, { RH9FPJJX827J: 'Gloria Medina' });
  ok(/data-k="Gloria Medina"[^>]*><button class="pPerNombrar" data-nombrar="RH9FPJJX827J" title="Cambiar el nombre[^>]*>\u270e<\/button>Gloria Medina<\/td>/.test(P.poPersonasHtml(conMan, {}, 'creado por', 'Creado por', nomM)),
     '   un codigo con nombre puesto: sale el nombre, y el boton lo deja cambiar');
  const ahora = P.poNombreAhora({ KQ7MANUAL9ZZ: 'Rubi Canaza (eliminado)', RH9FPJJX827J: 'Gloria Medina' }, nm), quitado = P.poNombreAhora({}, nm), cargando = P.poNombreAhora(null, nm);
  ok(ahora('Rubi Canaza Alfaro') === 'Rubi Canaza (eliminado)' && ahora('RH9FPJJX827J') === 'Gloria Medina' && ahora('UKDT') === null && quitado('Rubi Canaza Alfaro') === 'KQ7MANUAL9ZZ' && cargando('Rubi Canaza Alfaro') === null && cargando('RH9FPJJX827J') === null && ahora('constructor') === null,
     '   un nombre puesto a mano y CAMBIADO despues de la lectura sale con el nombre nuevo al instante; quitado, vuelve el codigo (con su boton); mientras llegan, como se leyo');
  const nomD = P.poNomInfo(det, {}), nomV2 = P.poNomInfo({ fi: {} }, {});
  ok(!nomD.esCodigo('CONSORCIO2024') && nomD.esCodigo('RH9FPJJX827J') && nomD.esCodigo('KQ7MANUAL9ZZ') && nomV2.esCodigo('CONSORCIO2024'),
     '   con una lectura de la v1.412, solo son codigos los que el servidor no identifico (un nombre como "CONSORCIO2024" no); con una anterior, por su forma');
  const viejo = P.poNombresHtml({ conSesion: true, fi: {} }, [{ o: 'NASAMX2ASZYW', a: '' }], P.poNomInfo({ fi: {} }, {}));
  ok(/1 codigo\(s\) sin nombre \(NASAMX2ASZYW\)/.test(viejo) && /anterior a la v1\.412: con \u00abActualizar analisis\u00bb/.test(viejo), '   una lectura anterior a la v1.412: lo dice y que hacer');
  // la curva: semana igual a la de poAcumulada, "ver en grande" y clic
  const serie = P.poAcumulada(inc, 'f', 'fc', false), sem = new Set(serie.map(s => s.fecha));
  ok(inc.every(x => sem.has(P.poSemana(x.f))) && serie.length > 10, 'la semana de cada incidencia es la misma de la curva (' + serie.length + ' semanas)');
  const k0 = serie[5].fecha, cv = P.poLinea(serie, [{ nombre: 'Creadas', color: '#7a5cc4', val: x => x.alta }], 'Curva de avance de incidencias (por semana)', { id: 'px-i:semana de creación', selI: P.poIdxFecha(serie, k0), tit: 'Clic: solo las creadas la semana del ' });
  ok(cv.includes('data-zoom="px-i:semana de creación"') && cv.includes('data-caja="px-i:semana de creación"') && cv.includes('data-graf="px-i:semana de creación" data-i="5" data-k="' + k0 + '"') && cv.includes('<title>' + k0 + ' \u00b7 Creadas: ' + serie[5].alta.toLocaleString('es-PE') + '\nClic: solo las creadas la semana del ' + k0 + '</title>') && /r="5"/.test(cv),
     '"CURVA DE AVANCE DE INCIDENCIAS": boton "ver en grande" y cada semana con su clic (la elegida, marcada)');
  const sin = P.poLinea(serie, [{ nombre: 'x', color: '#000', val: x => x.alta }], 'X');
  ok(!/data-zoom|data-graf/.test(sin), '   (una curva sin id sigue igual que antes)');
  // la matriz tipo x especialidad: sigue lo elegido en los demas graficos; lo elegido en ella misma (o en su "ver en grande") la deja completa
  { const RIm = require('./public/js/relacion-incidencias.js'), D = RIm.RI_DIM;
    global.PO = { filtroOrigen: { ['i:' + D.tipo]: 'ri-matriz', ['i:' + D.esp]: 'px-i:' + D.tipo, ['i:' + D.grupo]: 'ri-grupos' } };
    const pm = RIm.riPropias('ri-matriz', [D.tipo, D.esp]), pg = RIm.riPropias('ri-grupos', [D.grupo, D.esp]); delete global.PO;
    ok(JSON.stringify(pm) === JSON.stringify([D.tipo]) && JSON.stringify(pg) === JSON.stringify([D.grupo]) && JSON.stringify(RIm.riPropias('ri-matriz', [D.tipo])) === '[]' &&
       po.includes("const cj = el.closest && el.closest('#pZoomCuerpo') ? PO.zoom : ((el.closest && el.closest('[data-caja]')) || { getAttribute: () => '' }).getAttribute('data-caja');") &&
       fs.readFileSync('public/js/relacion-incidencias.js', 'utf8').includes("riMatrizHtml(riSinFiltros(inc, F, sM), Fm)"),
       '"MATRIZ: TIPO DE DOCUMENTO x ESPECIALIDAD": sigue lo elegido en los DEMAS graficos (el portal anota donde se eligio cada filtro, tambien en "ver en grande"); lo suyo la deja completa (en el navegador: pruebas-v410.js)'); }
  // el visor: la ficha de la incidencia
  const V = { String, incGente: { usuarios: [{ id: 'U1', nombre: 'Revisor', empresa: '' }], empresas: [], roles: [], retirados: g.retirados, grupos: g.grupos, manuales: g.manuales } }; vm.createContext(V);
  vm.runInContext(declaracion(app, 'nombreGente'), V);
  ok(V.nombreGente('AU3JCFGEMT37YWFL') === 'Jesenia Custodio (eliminado)' && V.nombreGente('493835386') === 'UKDT' && V.nombreGente('KQ7MANUAL9ZZ') === 'Rubi Canaza Alfaro' && V.nombreGente('U1') === 'Revisor' && V.nombreGente('ZZ') === 'ZZ',
     'el visor -> ficha de la incidencia -> "Asignado a": con el nombre de quien ya no esta, la empresa por su numero y el nombre puesto a mano');

  // ---------------- el portal en un navegador ----------------
  console.log('--- 4. El portal en un navegador ---');
  const datos = fs.mkdtempSync(path.join(os.tmpdir(), 'v413-')), inf = path.join(datos, 'informes'), puerto = 42200 + Math.floor(Math.random() * 90);
  fs.mkdirSync(inf, { recursive: true }); fs.mkdirSync(path.join(datos, 'portal-forma'), { recursive: true });
  const NOM = '100017-E.S. SECHURA';
  const fila = { nombre: '100017-CNSG-AR-ZZ-DR-0001.pdf', ruta: '02_ESTUDIOS/02.04.02_AR', nivel1: '02_ESTUDIOS', nivel2: '02.04.02_AR', nivel3: '', desc: '', estado: 'EN REVISION', flujo: '', flujoId: 0,
    fPrim: '2026-09-01T10:00:00Z', fUlt: '2026-10-01T10:00:00Z', quien: 'Ana', quienUlt: 'Beto', version: 1, peso: 1000, p: 0, k: 'K1', tipUrn: 'urn:adsk.wipprod:fs.file:vf.K1?version=1' };
  const res0 = { docs: { total: 1, aprobados: 0, porEstado: {}, porCarpeta: {} }, incid: { total: R.incid.length, porEstado: cuentaPor(R.incid, x => x.e), porCriticidad: {}, vencidas: 0, criterio: 'criticidad', serieNeta: [], estados: 'forma' }, flujos: { total: 0, porEstado: {}, porPlantilla: {}, vencidos: 0 } };
  fs.writeFileSync(path.join(inf, 'inf-2026-10-21-1445.json'), JSON.stringify({ fecha: '2026-10-21', hora: '14:45', proyectos: [{ id: 'b.p17', nombre: NOM, hub: 'h', resumen: res0 }] }));
  fs.mkdirSync(path.join(datos, 'data'), { recursive: true }); fs.writeFileSync(path.join(datos, 'data', 'nombres-codigos.json'), JSON.stringify({ p17: { KQ7MANUAL9ZZ: 'Rubi Canaza Alfaro' } }));
  fs.writeFileSync(path.join(datos, 'portal-forma', 'b.p17.json'), JSON.stringify({ DF: { filas: [fila], proys: [{ id: 'b.p17', nombre: NOM }], revs: [], conEstado: true }, incid: R.incid, flujos: [], hoy: '2026-10-21',
    fecha: '2026-10-21T19:40:00Z', quien: 'Erick', archivos: 1, incidencias: R.incid.length, chinchetas: 1, estadosForma: 1, verificacion: R.proys[0].verif, nombres: nm }));
  const semanas = cuentaPor(R.incid, x => P.poSemana(x.f)), semMax = Object.entries(semanas).sort((a, b) => b[1] - a[1])[0];
  const aps = http.createServer((q, r2) => { r2.writeHead(200, { 'Content-Type': 'application/json' }); r2.end(JSON.stringify({ data: [], included: [], links: {}, results: [] })); });
  await new Promise(r => aps.listen(0, '127.0.0.1', r));
  const env = Object.assign({}, process.env, { PORT: String(puerto), DATOS_DIR: datos, HORA_CIERRE: '24', HORA_APERTURA: '0', ADMIN_USER: 'admin', ADMIN_PASS: 'clave-de-prueba', APS_API_BASE: 'http://127.0.0.1:' + aps.address().port, PRUEBA_SESION: '1' });
  delete env.GH_TOKEN; delete env.GH_REPO; delete env.VISOR_ACCESO;
  const envoltorio = path.join(process.cwd(), '_srv-prueba-v413.js');
  fs.writeFileSync(envoltorio, srv.replace("const API_BASE = 'https://developer.api.autodesk.com';", "const API_BASE = process.env.APS_API_BASE || 'https://developer.api.autodesk.com';"));
  const pr = cp.spawn(process.execPath, [envoltorio], { env, cwd: process.cwd() }); let log = ''; pr.stdout.on('data', t => { log += t; }); pr.stderr.on('data', t => { log += t; });
  const pide = (r, metodo) => new Promise((resv) => { const q = http.request({ host: '127.0.0.1', port: puerto, path: r, method: metodo || 'GET', timeout: 4000, headers: { 'Content-Type': 'application/json' } }, (x) => { x.resume(); x.on('end', () => resv(x.statusCode)); }); q.on('error', () => resv(0)); q.on('timeout', () => { q.destroy(); resv(0); }); q.end(metodo === 'PUT' ? '{"codigo":"X","nombre":"Y"}' : undefined); });
  let listo = false; for (let i = 0; i < 80 && !listo; i++) { await new Promise(r => setTimeout(r, 500)); listo = (await pide('/acceso')) === 200; }
  ok(listo, 'el servidor arranca con el analisis de Sechura (con retirados y codigos sin nombre)');
  const sinSes = [await pide('/api/portal/b.p17/nombre', 'PUT'), await pide('/api/portal/b.p17/nombres'), await pide('/api/enlace/nombres/b.p17')];
  ok(sinSes.every(s => s === 401 || s === 403) && JSON.parse(fs.readFileSync(path.join(datos, 'data', 'nombres-codigos.json'), 'utf8')).p17.X === undefined, '   sin sesion: ni se leen ni se ponen nombres (' + sinSes.join(', ') + ')');
  fs.writeFileSync(path.join(datos, 'conf.json'), JSON.stringify({ B: 'http://127.0.0.1:' + puerto, SAL: SALIDA, SEM: semMax[0] }));
  fs.writeFileSync(path.join(datos, 'v.py'), String.raw`from playwright.sync_api import sync_playwright
import json,sys
C=json.load(open(sys.argv[1])); B=C["B"]; SAL=C["SAL"]; SEM=C["SEM"]
R={"err":[], "dlg":[]}
def W(pg, js, t=30000): pg.wait_for_function(js, timeout=t)
KPI="(()=>{const s=[...document.querySelectorAll('.kpi span')].find(s=>/^incidencias \\(de/.test(s.textContent)); return s?+s.parentNode.querySelector('b').textContent.replace(/\\D/g,''):-1})()"
TB="(id)=>{const c=document.querySelector('#pTablero [data-caja=\"'+id+'\"]'); if(!c) return null; return [...c.querySelectorAll('tbody tr')].map(r=>[r.querySelector('td').getAttribute('data-k'), r.lastElementChild.innerText.trim(), !!r.querySelector('.pPerNombrar')])}"
CUR="[data-caja='px-i:semana de creación']"
with sync_playwright() as p:
  b=p.chromium.launch()
  ctx=b.new_context(viewport={"width":1500,"height":1000})
  ctx.add_init_script("try{localStorage.setItem('portal.tema','oscuro')}catch(e){}")
  ctx.request.post(B+"/api/acceso/admin", data={"usuario":"admin","clave":"clave-de-prueba"})
  ctx.request.post(B+"/api/__prueba/sesion-autodesk", data={"token":"tk-a","nombre":"Erick","portal":True})
  pg=ctx.new_page(); pg.on("pageerror", lambda x: R["err"].append(str(x)[:300]))
  def dlg(d):
    R["dlg"].append(d.message[:120]); d.accept("Rubi Canaza (eliminado)" if "KQ7MANUAL9ZZ" in d.message else "Gloria Medina")
  pg.on("dialog", dlg)
  pg.goto(B+"/portal.html")
  W(pg, "typeof PO!=='undefined' && PO.proyectos.length>0 && (typeof poPrePortada==='function' && typeof PO!=='undefined' && PO.rolLeido===true && PO.proyectos.length>0 && (poPrePortada(true), true)) && getComputedStyle(document.getElementById('pPre')).display==='flex'")
  dep=pg.evaluate("poDepto(PO.proyectos.find(p=>p.id==='b.p17'))")
  pg.click("#pPreCuerpo .proy[data-pdep='"+dep+"']"); pg.wait_for_timeout(300)
  pg.click("#pPre [data-pproy='b.p17']")
  W(pg, "!!document.querySelector('[data-pest=fi]') && typeof window.__repEstado==='function'", 60000); pg.wait_for_timeout(500)
  # la Curva S de documentos: tambien "ver en grande"
  W(pg, "PO_FORMA.pid==='b.p17' && PO_FORMA.estado==='listo' && !!document.querySelector(\"[data-caja='px-d:mes']\")", 60000); pg.wait_for_timeout(300)   # v1.418: el reporte del proyecto, no el del portafolio
  R["docsZoom"]=pg.evaluate("!!document.querySelector(\"[data-caja='px-d:mes'] button.zoom\")")
  pg.click("[data-pest='fi']")
  W(pg, "!!document.querySelector('[data-caja=\"px-i:creado por\"]')", 60000); pg.wait_for_timeout(800)
  R["cre"]=pg.evaluate("("+TB+")('px-i:creado por')"); R["asi"]=pg.evaluate("("+TB+")('px-i:asignado a')")
  R["aviso"]=pg.evaluate("(document.getElementById('pNombres')||{}).innerText||''")
  R["k0"]=pg.evaluate(KPI)
  # ponerle nombre a un codigo
  pg.click("[data-caja='px-i:creado por'] .pPerNombrar[data-nombrar='RH9FPJJX827J']")
  W(pg, "!!document.querySelector(\"[data-caja='px-i:creado por'] td.pPerNom[data-k='Gloria Medina']\")", 10000); pg.wait_for_timeout(300)
  R["cre2"]=pg.evaluate("("+TB+")('px-i:creado por')"); R["aviso2"]=pg.evaluate("(document.getElementById('pNombres')||{}).innerText||''")
  R["get"]=ctx.request.get(B+"/api/portal/b.p17/nombres").json()
  R["k1"]=pg.evaluate(KPI)
  # el nombre puesto a mano CON el que se leyo, cambiado con su boton: sale el nuevo al instante (sin volver a leer)
  pg.click("[data-caja='px-i:creado por'] td.pPerNom[data-k='Rubi Canaza Alfaro'] .pPerNombrar")
  W(pg, "!!document.querySelector(\"[data-caja='px-i:creado por'] td.pPerNom[data-k='Rubi Canaza (eliminado)']\")", 10000); pg.wait_for_timeout(300)
  R["cre3"]=pg.evaluate("("+TB+")('px-i:creado por')")
  # un clic en el nombre puesto filtra como cualquier persona
  pg.click("[data-caja='px-i:creado por'] td.pPerNom[data-k='Gloria Medina']"); pg.wait_for_timeout(600)
  R["kG"]=pg.evaluate(KPI)
  CMAX="(()=>{const c=document.querySelector(\"#pTablero [data-caja='px-i:semana de creación']\"); if(!c) return -1; return Math.max(...[...c.querySelectorAll('svg.linea text.gs[x=\"2\"]')].map(t=>+t.textContent.replace(/\\D/g,'')||0))})()"
  R["cG"]=pg.evaluate(CMAX)
  pg.click("#pQuitarFiltros"); pg.wait_for_timeout(500)
  R["c0"]=pg.evaluate(CMAX)
  pg.click("#pTabGraf g[data-graf='px-i:estado'][data-k='Cerrado']"); pg.wait_for_timeout(600)
  R["kE"]=pg.evaluate(KPI); R["cE"]=pg.evaluate(CMAX)
  pg.click("#pQuitarFiltros"); pg.wait_for_timeout(500)
  try:
    r=pg.evaluate("(()=>{const a=document.querySelector('.pPersonas').getBoundingClientRect(), n=document.getElementById('pNombres').getBoundingClientRect(); return {x:Math.max(0,a.left+scrollX-6), y:a.top+scrollY-6, width:Math.min(a.width+12, innerWidth), height:Math.min(n.bottom-a.top+14, 900)}})()")
    pg.screenshot(path=SAL+"/v1.412-nombres-eliminados.png", full_page=True, clip=r)
  except Exception as e:
    R["cap1"]=str(e)
  # la curva: "ver en grande"
  R["curZoom"]=pg.evaluate("!!document.querySelector(\""+CUR+" button.zoom\")")
  pg.click(CUR+" button.zoom"); W(pg, "document.getElementById('pZoom').style.display==='flex' && !!document.querySelector('#pZoomCuerpo svg.linea')", 8000); pg.wait_for_timeout(400)
  R["z"]=pg.evaluate("[document.getElementById('pZoomTit').textContent, getComputedStyle(document.getElementById('pZoom')).resize, document.querySelector('#pZoomCuerpo svg.linea').getBoundingClientRect().width, document.querySelector(\""+CUR+" svg.linea\").getBoundingClientRect().width]")
  # un clic en una semana, DENTRO de la ventana grande: filtra todo y la ventana se queda con la semana marcada
  pg.click("#pZoomCuerpo rect[data-k='"+SEM+"']"); pg.wait_for_timeout(700)
  R["kS"]=pg.evaluate(KPI); R["chipS"]=pg.evaluate("(()=>{const c=[...document.querySelectorAll('#pTabCont .chip')].find(c=>/Filtrando/.test(c.textContent)); return c?c.innerText:''})()")
  R["zMarca"]=pg.evaluate("[document.getElementById('pZoom').style.display, document.querySelectorAll('#pZoomCuerpo circle[r=\"5\"]').length, document.querySelectorAll('#pZoomCuerpo line[stroke-dasharray]').length]")
  try:
    pg.evaluate("(()=>{const z=document.getElementById('pZoom'); z.style.left='40px'; z.style.top='40px'; z.style.transform='none'; z.style.width='1100px'; z.style.height='560px'})()"); pg.wait_for_timeout(300)
    bb=pg.evaluate("(()=>{const r=document.getElementById('pZoom').getBoundingClientRect(); return {x:r.left, y:r.top, width:r.width, height:r.height}})()")
    pg.screenshot(path=SAL+"/v1.412-curva-en-grande.png", clip=bb)
  except Exception as e:
    R["cap2"]=str(e)
  pg.click("#pZoomCerrar"); pg.wait_for_timeout(300)
  pg.click("#pQuitarFiltros"); pg.wait_for_timeout(400)
  R["kF"]=pg.evaluate(KPI)
  b.close()
print(json.dumps(R))
`);
  const salida = await new Promise((resv) => { const pp = cp.spawn('python3', [path.join(datos, 'v.py'), path.join(datos, 'conf.json')]); let so = '', se = ''; pp.stdout.on('data', t => { so += t; }); pp.stderr.on('data', t => { se += t; }); pp.on('close', () => resv({ so, se })); });
  let B = null; try { B = JSON.parse(salida.so.trim().split('\n').pop()); } catch (e) { B = null; }
  const archivo = path.join(datos, 'data', 'nombres-codigos.json'), guardado = fs.existsSync(archivo) ? JSON.parse(fs.readFileSync(archivo, 'utf8')) : null;
  pr.kill(); aps.close(); try { fs.unlinkSync(envoltorio); } catch (e) {}
  if (!B) { ok(false, 'el portal se abrio en el navegador'); console.log(salida.se.slice(-2500), log.slice(-1500)); }
  else {
    const n = (t) => +String(t || '').replace(/[^\d]/g, '');
    ok(!B.err.length, 'sin errores de JavaScript' + (B.err.length ? ': ' + B.err.join(' | ') : ''));
    const cre = Object.fromEntries((B.cre || []).map(f => [f[0], f])), asi = Object.fromEntries((B.asi || []).map(f => [f[0], f]));
    ok(cre['Jesenia Custodio (eliminado)'] && n(cre['Jesenia Custodio (eliminado)'][1]) === pc['Jesenia Custodio (eliminado)'] && cre['WIDMARK JARA (eliminado)'] && !cre['Jesenia Custodio (eliminado)'][2] && asi['UKDT'] && asi['ANIN-Arqueología'],
       '"FLUJOS DE TRABAJO E INCIDENCIAS" -> "Creado por": ' + (B.cre || []).map(f => f[0] + ' ' + f[1]).join(', '));
    ok(cre.RH9FPJJX827J && cre.RH9FPJJX827J[2] && asi['493000999'] && asi['493000999'][2] && cre['Rubi Canaza Alfaro'] && cre['Rubi Canaza Alfaro'][2] && (B.cre || []).concat(B.asi || []).filter(f => f[2]).length === 3,
       '   los dos codigos que Autodesk no identifica, con su boton \u270e (y el nombre puesto a mano, para cambiarlo); nadie mas');
    ok(/2 persona\(s\) ya no son miembros del proyecto/.test(B.aviso) && /2 codigo\(s\) sin nombre \(493000999, RH9FPJJX827J\)/.test(B.aviso), '   el aviso debajo de las tablas: "' + B.aviso.slice(0, 150) + '..."');
    const g1 = Object.fromEntries((B.cre2 || []).map(f => [f[0], f]));
    ok(B.dlg.length >= 1 && /RH9FPJJX827J/.test(B.dlg[0]) && g1['Gloria Medina'] && n(g1['Gloria Medina'][1]) === pc.RH9FPJJX827J && g1['Gloria Medina'][2] && !g1.RH9FPJJX827J && /1 codigo\(s\) sin nombre \(493000999\)/.test(B.aviso2) && B.k1 === B.k0,
       '\u270e en RH9FPJJX827J -> "Gloria Medina": la fila sale con el nombre al instante (' + (g1['Gloria Medina'] || [])[1] + ' incidencias), el aviso queda con 1 codigo y el total no cambia');
    ok(guardado && guardado.p17 && guardado.p17.RH9FPJJX827J === 'Gloria Medina' && guardado.p17.KQ7MANUAL9ZZ === 'Rubi Canaza (eliminado)' && B.get && B.get.nombres && B.get.nombres.RH9FPJJX827J === 'Gloria Medina',
       '   se guarda en el servidor (data/nombres-codigos.json, con respaldo) y vale para todo el portal');
    const g3 = Object.fromEntries((B.cre3 || []).map(f => [f[0], f]));
    ok(B.dlg.length === 2 && /KQ7MANUAL9ZZ/.test(B.dlg[1]) && g3['Rubi Canaza (eliminado)'] && n(g3['Rubi Canaza (eliminado)'][1]) === pc['Rubi Canaza Alfaro'] && !g3['Rubi Canaza Alfaro'] && g3['Gloria Medina'],
       '   un nombre puesto a mano con el que ya se leyo ("Rubi Canaza Alfaro"), cambiado con \u270e: sale "Rubi Canaza (eliminado)" al instante, sin volver a leer');
    ok(B.c0 === 320 && B.cG === B.kG && B.kE === cuentaPor(R.incid, x => x.e).Cerrado && B.cE === B.kE,
       '"CURVA DE AVANCE DE INCIDENCIAS" sigue a los demas graficos: con "Gloria Medina" llega a ' + B.cG + ' (= ' + B.kG + '); con la dona "Estado" en Cerrado, a ' + B.cE + ' (= ' + B.kE + '); sin filtros, 320');
    ok(B.kG === pc.RH9FPJJX827J, '   un clic en "Gloria Medina" filtra todo el tablero (' + B.kG + ')');
    ok(B.curZoom && B.docsZoom && /Curva de avance de incidencias/.test(B.z[0]) && B.z[1] === 'both' && B.z[2] > B.z[3],
       '"CURVA DE AVANCE DE INCIDENCIAS": boton "ver en grande" (y la "Curva S de diseno" de documentos): ventana movible y redimensionable, mas ancha (' + Math.round(B.z[2]) + ' px contra ' + Math.round(B.z[3]) + ')');
    ok(B.kS === semMax[1] && /semana de creación = /.test(B.chipS) && B.zMarca[0] === 'flex' && B.zMarca[1] === 3 && B.zMarca[2] === 1 && B.kF === 320,
       '   un clic en una semana (dentro de la ventana grande) filtra todo: ' + B.kS + ' creadas la semana del ' + semMax[0] + ' (la semana queda marcada); "Quitar filtros" vuelve a 320');
    ok(!B.cap1 && !B.cap2 && fs.existsSync(path.join(SALIDA, 'v1.412-nombres-eliminados.png')) && fs.existsSync(path.join(SALIDA, 'v1.412-curva-en-grande.png')),
       'capturas: v1.412-nombres-eliminados.png y v1.412-curva-en-grande.png' + (B.cap1 || B.cap2 ? ' (' + (B.cap1 || '') + ' ' + (B.cap2 || '') + ')' : ''));
  }
  fs.rmSync(datos, { recursive: true, force: true });
  if (fallos) { console.log('\n== ' + fallos + ' FALLOS =='); process.exit(1); }
  console.log('\n== v1.412 EN ORDEN ==');
})();
