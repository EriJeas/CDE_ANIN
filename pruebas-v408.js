/*
 * BATERIA v1.407 — EL REEMPLAZO COMO CREADOR (traspaso de incidencias). (Base: v1.406)
 * Erick (19/10/2026): al traspasar las 252 incidencias de David Berly Cruz Tintaya a ANIN GERENCIA, solo salio el
 * aviso y en Forma "Creado por: ANIN GERENCIA" seguia en 0. Autodesk no deja cambiar el creador de una incidencia que
 * ya existe; lo decidido: RECREAR desde la cuenta del reemplazo SOLO LAS ABIERTAS que creo quien se va, y CERRAR la
 * original con un comentario que cite la nueva.
 *   0. Donde esta cada cosa.
 *   1. Lo puro (en Node): el plan (abiertas, cerradas, ya recreadas, solo asignadas), el asignado, la chincheta sobre el
 *      MISMO archivo y version, la descripcion (1.000 caracteres: la nota primero), el cuerpo (el motor de "Copiar
 *      incidencias desde otra nube"), la sesion = el reemplazo, y que el servidor reconozca lo ya recreado aunque la
 *      descripcion traiga otra nota antes.
 *   2. El servidor REAL con un Autodesk de mentira (incidencias que se crean a nombre de la cuenta del token):
 *      /yo, /traspaso-recreada (si la nueva no dice "Creado por" el reemplazo, la original NO se toca), "Entrar con la
 *      cuenta del reemplazo" (prompt=login, solo el administrador) y lo de siempre del portal.
 *   3. El visor REAL en un navegador (app.js, incidencias-traspaso.js, copia-incidencias.js tal cual):
 *      A. Con la sesion de Autodesk de Erick: la casilla nueva avisa que saldrian a SU nombre y no deja recrear.
 *      B. Con la de ANIN GERENCIA: recrea las abiertas de David a su nombre (todo su contenido, chincheta, ubicacion,
 *         estado, miniatura), cierra las originales con el comentario, deja como historial las cerradas, traspasa como
 *         siempre las que solo tenia asignadas y, si Forma no acepta todo, NO toca la original y lo dice.
 *      C. Repetir no duplica.
 */
const fs = require('fs'), vm = require('vm'), cp = require('child_process'), os = require('os'), path = require('path'), http = require('http');
const { VISOR_FALSO, threeMin, b64 } = require('./pruebas-datos/autodesk-de-mentira');
const { declaracion } = require('./reporte-forma');
let fallos = 0;
const ok = (c, m) => { if (c) console.log('  OK  ' + m); else { console.log('FALLO ' + m); fallos++; } };
const leer = (f) => fs.readFileSync(f, 'utf8');
const espera = (ms) => new Promise(r => setTimeout(r, ms));
const srv = leer('server.js'), html = leer('public/index.html'), it = leer('public/js/incidencias-traspaso.js'), ci = leer('public/js/copia-incidencias.js');
const PROY = '100017-E.S. SECHURA';
const VID = (lin, v) => 'urn:adsk.wipprod:fs.file:vf.' + lin + '?version=' + v, LIN = (lin) => 'urn:adsk.wipprod:dm.lineage:' + lin;
const b64u = (s) => Buffer.from(s).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

/* ------------------------------ el proyecto de prueba (como Sechura en GHEMET) ------------------------------ */
const GENTE = [
  { autodeskId: 'DAVID', firstName: 'David Berly', lastName: 'Cruz Tintaya L', email: 'david.cruz@anin.gob.pe', companyName: 'ANIN', companyId: 'c-anin', roles: [{ id: 'r-anin', name: 'ANIN-BIM', roleGroupId: '777000111' }] },
  { autodeskId: 'GER', firstName: 'ANIN', lastName: 'GERENCIA', email: 'gerencia@anin.gob.pe', companyName: 'ANIN', companyId: 'c-anin', roles: [] },
  { autodeskId: 'ERICK', firstName: 'Erick', lastName: 'Torres', email: 'erick.torres@anin.gob.pe', companyName: 'ANIN', companyId: 'c-anin', roles: [] },
  { autodeskId: 'NORA', firstName: 'Nora', lastName: 'Paz', email: 'nora.paz@ghemet.pe', companyName: 'GHEMET', companyId: 'c-gh', roles: [{ id: 'r-gh', name: 'GHEMET-Diseño', roleGroupId: '543858385' }] },
];
const USUARIO_DE = { 'tk-a': 'ERICK', 'tk-g': 'GER', 'tk-m': 'NORA' };
const TODOS_ESTADOS = ['draft', 'open', 'pending', 'in_review', 'closed'];
const PIN = (lin, v, x) => [{ type: 'TwoDVectorPushpin', urn: LIN(lin), createdAtVersion: v,
  details: { viewable: { name: '{3D}', guid: 'g-3d-' + lin, is3D: true, viewableId: 'g-3d-' + lin }, position: { x, y: 2.5, z: 3 }, objectId: 1234, externalId: 'ext-1234',
             viewerState: { seedURN: b64u(VID(lin, v)), globalOffset: { x: 0, y: 0, z: 0 }, viewport: { eye: [10, 10, 10], target: [0, 0, 0], up: [0, 0, 1], aspectRatio: 1.5, fieldOfView: 45, isOrthographic: false } } } }];
function semilla() {
  const L = [];
  const mk = (o) => { L.push(Object.assign({ id: 'iss-' + o.displayId, containerId: 'p1', deleted: false, title: 'ANIN-BIM', description: 'Observacion ' + o.displayId,
    issueTypeId: 't1', issueSubtypeId: 's1', status: 'open', assignedTo: '543858385', assignedToType: 'role', dueDate: '2025-12-26', startDate: '2025-12-12',
    locationId: null, locationDetails: '', rootCauseId: null, published: true, watchers: [], watcherObjects: [],
    customAttributes: [{ attributeDefinitionId: 'riba', value: 'opt-r3', type: 'list' }, { attributeDefinitionId: 'imp', value: 'opt-alto', type: 'list' }],
    createdBy: 'DAVID', createdAt: '2025-12-' + String(10 + (o.displayId % 17)).padStart(2, '0') + 'T10:00:00Z', linkedDocuments: [], snapshotUrn: null }, o)); };
  // las de David (las abiertas se recrean; la cerrada queda como historial)
  mk({ displayId: 3116, description: 'Muro sin acabado en el eje 3', watchers: ['DAVID', 'NORA'], locationId: 'loc-1', locationDetails: 'Eje 3, nivel 1', rootCauseId: 'rc1',
       linkedDocuments: PIN('ARQL', 3, 1.5), snapshotUrn: 'urn:adsk.objects:os.object:bkt/snap-3116.png' });
  mk({ displayId: 3115, description: 'Puerta P1 sin marca', status: 'pending', assignedTo: 'DAVID', assignedToType: 'user' });
  mk({ displayId: 3114, description: 'Falta la cota del vano', assignedTo: '', assignedToType: '' });
  mk({ displayId: 3113, description: 'Ya resuelta', status: 'closed' });
  mk({ displayId: 3112, description: 'Una que Forma no deja cerrar a ANIN GERENCIA', noCerrable: true });
  mk({ displayId: 3110, description: 'Observacion copiada antes de la nube secundaria.\n---\nCopiada desde la incidencia #64 de "100017 - HOSPITAL SECHURA" (creada el 2025-11-02 por Nora Paz; estado en origen: open).' });
  mk({ displayId: 3109, description: 'Plantilla dada de baja', issueTypeId: 't2', issueSubtypeId: 's9' });
  mk({ displayId: 3108, description: 'Con un observador que ya salio del proyecto', watchers: ['LUIS'], linkedDocuments: PIN('ARQL', 3, 4) });
  mk({ displayId: 3107, description: 'x'.repeat(990), linkedDocuments: [] });   // la descripcion casi llena (1.000 caracteres de Autodesk)
  mk({ displayId: 3106, description: 'En revision: Forma no deja ponerle ese estado a la nueva', status: 'in_review' });
  mk({ displayId: 3105, description: 'Con una ubicacion que Forma ya no acepta', locationId: 'loc-mala' });
  mk({ displayId: 3104, description: 'Una a la que no se le puede comentar', comentarioFalla: true });
  mk({ displayId: 3103, description: 'RECHAZA-DESCRIPCION: Forma no acepta esta descripcion al crear' });
  mk({ displayId: 3102, description: 'Ya recreada, pero la nueva salio a nombre de otra cuenta' });
  mk({ displayId: 3101, description: 'Con una causa principal dada de baja', rootCauseId: 'rc-baja' });
  // la que David solo tiene ASIGNADA (la creo Nora): el traspaso de siempre
  mk({ displayId: 3111, description: 'Asignada a David', createdBy: 'NORA', assignedTo: 'DAVID', assignedToType: 'user' });
  // de otros (no se tocan)
  mk({ displayId: 3090, description: 'Creada por Erick (para la prueba del creador distinto)', createdBy: 'ERICK' });
  mk({ displayId: 3089, description: 'De Nora', createdBy: 'NORA' });
  // la nueva de la #3102 salio a nombre de Erick (la nota con un nombre de proyecto distinto y con comillas: se reconoce igual)
  mk({ displayId: 3091, createdBy: 'ERICK', description: 'Copiada desde la incidencia #3102 de "Otro "nombre" del proyecto" (creada el 2025-12-01 por David; estado en origen: open). Traspaso (18/10/2026): David deja el proyecto; ANIN GERENCIA queda como creador.\n---\nYa recreada' });
  mk({ displayId: 3095, createdBy: 'GER', description: '', descripcionBloqueada: true });   // (prueba directa: la nota no se le puede poner)
  return L;
}
const COMENTARIOS0 = { 'iss-3116': [{ body: 'Corregir el acabado del eje 3', createdBy: 'DAVID', createdAt: '2025-12-13T11:00:00Z' }, { body: 'Levantado en la v2 del modelo', createdBy: 'NORA', createdAt: '2025-12-20T09:00:00Z' }],
  'iss-3107': Array.from({ length: 6 }, (_, k) => ({ body: 'Comentario largo ' + k + ' ' + 'y'.repeat(200), createdBy: 'NORA', createdAt: '2025-12-2' + k + 'T09:00:00Z' })) };
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

/* ------------------------------ el Autodesk de mentira (incidencias con estado) ------------------------------ */
function autodeskDeMentira() {
  const A = { ISS: new Map(), COM: new Map(), pedidos: [], seq: 10096 };
  for (const x of semilla()) A.ISS.set(x.id, x);
  for (const [k, v] of Object.entries(COMENTARIOS0)) A.COM.set(k, v.slice());
  const miembros = new Set(GENTE.map(g => g.autodeskId));
  const vista = (x) => { const y = JSON.parse(JSON.stringify(x)); delete y.noCerrable; delete y.comentarioFalla; delete y.descripcionBloqueada;
    y.permittedStatuses = x.noCerrable ? ['open', 'pending'] : TODOS_ESTADOS.slice(); y.permittedAttributes = ['title', 'description', 'status', 'assignedTo', 'dueDate', 'locationId', 'watchers']; return y; };
  const server = http.createServer((req, res) => {
    let cuerpo = ''; req.on('data', t => { cuerpo += t; }); req.on('end', function manejar() {
      const [ruta, qs] = req.url.split('?'), u = decodeURIComponent(ruta), q = new URLSearchParams(qs || '');
      const quien = USUARIO_DE[String(req.headers.authorization || '').replace(/^Bearer /, '')] || '';
      let b = null; try { b = cuerpo ? JSON.parse(cuerpo) : null; } catch (e) {}
      A.pedidos.push({ m: req.method, u, quien, b });
      const j = (x, c) => { res.writeHead(c || 200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(x)); };
      const I = '/construction/issues/v1/projects/p1';
      if (u === '/project/v1/hubs') return j({ data: [{ type: 'hubs', id: 'b.h1', attributes: { name: 'GHEMET' } }], links: {} });
      if (u === '/project/v1/hubs/b.h1/projects') return j({ data: [{ type: 'projects', id: 'b.p1', attributes: { name: PROY } }], links: {} });
      if (u === '/construction/admin/v1/projects/p1/users') return j({ results: GENTE, pagination: { totalResults: GENTE.length } });
      if (u === I + '/users/me') return quien ? j({ id: quien, isProjectAdmin: false, issues: { new: { permittedStatuses: ['draft', 'open'], permittedAttributes: ['title', 'description', 'status', 'assignedTo', 'dueDate', 'locationDetails', 'watchers'], permittedActions: [] } } }) : j({ detail: 'sin token' }, 401);
      if (u === I + '/issue-types') return j({ results: [{ id: 't1', title: 'ANIN-BIM', isActive: true, subtypes: [{ id: 's1', title: 'Revisores', isActive: true }] },
                                                        { id: 't2', title: 'Antiguo', isActive: false, subtypes: [{ id: 's9', title: 'Baja', isActive: true }] }], pagination: { totalResults: 2 } });
      if (u === I + '/issue-attribute-definitions') return j({ results: [{ id: 'riba', title: 'RIBA', dataType: 'list', metadata: { list: { options: [{ id: 'opt-r3', value: 'RIBA 03' }, { id: 'opt-r4', value: 'RIBA 04' }] } } },
                                                                          { id: 'imp', title: 'Impacto', dataType: 'list', metadata: { list: { options: [{ id: 'opt-alto', value: 'Nivel Alto' }] } } }], pagination: { totalResults: 2 } });
      if (u === I + '/issue-attribute-mappings') return j({ results: [{ id: 'm1', mappedItemId: 's1', mappedItemType: 'issueSubtype', attributeDefinitionId: 'riba', isRequired: true }, { id: 'm2', mappedItemId: 's1', mappedItemType: 'issueSubtype', attributeDefinitionId: 'imp' }], pagination: { totalResults: 2 } });
      if (u === I + '/issue-root-cause-categories') return j({ results: [{ id: 'rcc', title: 'Diseno', rootCauses: [{ id: 'rc1', title: 'Omision', isActive: true }] }], pagination: { totalResults: 1 } });
      if (u === I + '/issues' && req.method === 'GET') {
        let L = [...A.ISS.values()].filter(x => !x.deleted);
        if (q.get('filter[createdBy]')) L = L.filter(x => x.createdBy === q.get('filter[createdBy]'));
        if (q.get('filter[assignedTo]')) L = L.filter(x => x.assignedTo === q.get('filter[assignedTo]'));
        L.sort((x, y) => (y.createdAt > x.createdAt ? 1 : y.createdAt < x.createdAt ? -1 : y.displayId - x.displayId));
        const off = +q.get('offset') || 0, lim = +q.get('limit') || 100;
        return j({ pagination: { limit: lim, offset: off, totalResults: L.length }, results: L.slice(off, off + lim).map(vista) });
      }
      if (u === I + '/issues' && req.method === 'POST' && !req.__esperado) { req.__esperado = true; return setTimeout(() => manejar(), 250); }
      if (u === I + '/issues' && req.method === 'POST') {
        if (!quien) return j({ detail: 'sin token' }, 401);
        if (b && /RECHAZA-DESCRIPCION/.test(b.description || '')) return j({ title: 'Bad Request', details: [{ message: 'description contains forbidden text' }] }, 400);
        if (b && b.rootCauseId === 'rc-baja') return j({ title: 'Bad Request', details: [{ message: 'rootCauseId is not active' }] }, 400);
        if (!b || !b.title || b.issueSubtypeId !== 's1') return j({ title: 'request validation failed', details: [{ message: 'issueSubtypeId is not valid' }] }, 400);
        const malos = (b.watchers || []).filter(w => !miembros.has(w));
        if (malos.length) return j({ title: 'Bad Request', details: [{ message: 'watchers: ' + malos.join(',') + ' is not a member of the project' }] }, 400);
        if (String(b.description || '').length > 1000) return j({ title: 'request validation failed', details: [{ message: 'description is too long' }] }, 400);
        const n = ++A.seq, x = Object.assign({ id: 'iss-' + n, containerId: 'p1', deleted: false, displayId: n, issueTypeId: 't1', locationId: null, watchers: [], watcherObjects: [], customAttributes: [],
          linkedDocuments: [], snapshotUrn: null, assignedTo: null, assignedToType: null, rootCauseId: null, locationDetails: '' }, b, { createdBy: quien, createdAt: new Date().toISOString() });
        A.ISS.set(x.id, x);
        return j(vista(x), 201);
      }
      const mi = /^\/construction\/issues\/v1\/projects\/p1\/issues\/([^/]+)(\/comments)?$/.exec(u);
      if (mi) {
        const x = A.ISS.get(mi[1]);
        if (!x) return j({ detail: 'no existe' }, 404);
        if (mi[2] && req.method === 'GET') { const c = A.COM.get(x.id) || []; return j({ results: c, pagination: { totalResults: c.length } }); }
        if (mi[2] && req.method === 'POST' && x.comentarioFalla) return j({ title: 'Internal Server Error', detail: 'comments service unavailable' }, 500);
        if (mi[2] && req.method === 'POST') { const c = A.COM.get(x.id) || []; c.push({ body: b.body, createdBy: quien, createdAt: new Date().toISOString() }); A.COM.set(x.id, c); return j({ id: 'c' + c.length }, 201); }
        if (req.method === 'GET') return j(vista(x));
        if (req.method === 'PATCH') {
          if (b.status === 'closed' && x.noCerrable) return j({ title: 'Forbidden', detail: 'status transition not permitted' }, 403);
          if (b.locationId === 'loc-mala') return j({ title: 'Bad Request', detail: 'locationId not found' }, 400);
          if (b.status === 'in_review') return j({ title: 'Forbidden', detail: 'status transition not permitted for this user' }, 403);
          if (b.description !== undefined && x.descripcionBloqueada) return j({ title: 'Forbidden', detail: 'description not editable' }, 403);
          Object.assign(x, b); return j(vista(x));
        }
      }
      if (u === '/oss/v2/buckets/bkt/objects/snap-3116.png/signeds3download') return j({ url: 'http://127.0.0.1:' + server.address().port + '/s3/snap-3116.png' });
      if (u === '/s3/snap-3116.png') { res.writeHead(200, { 'Content-Type': 'image/png' }); return res.end(PNG); }
      j({ errors: [{ detail: 'no existe en el APS de mentira' }] }, 404);
    });
  });
  A.server = server;
  return A;
}

(async () => {
  console.log('--- 0. Donde esta ---');
  ok(html.includes('<input id="itCreador" type="checkbox"> Que el reemplazo quede como CREADOR (recrea a su nombre las abiertas que creo)</label>') && html.includes('<div id="itYo" class="hint hidden"') &&
     html.indexOf('id="itCreador"') > html.indexOf('id="itMantener"') && html.indexOf('id="itCreador"') < html.indexOf('id="itResumen"') && html.indexOf('id="itCreador"') > html.indexOf('id="incTraspaso"'),
     'index.html: panel Incidencias -> "Traspasar incidencias (reemplazo)" trae la casilla "Que el reemplazo quede como CREADOR" (bajo "Conservar el asignado") y la linea de la sesion de Autodesk');
  ok(/<script src="js\/incidencias-traspaso\.js\?v=547"><\/script>/.test(html) && /<script src="js\/copia-incidencias\.js\?v=547"><\/script>/.test(html) && !/\?v=474/.test(html) &&
     leer('public/js/interfaz-nueva.js').includes("interfaz-nueva.css?v=547") && ['acceso', 'avance', 'calidad', 'capacidad', 'modelos', 'nats', 'opciones', 'portal'].every(p => !/\?v=474/.test(leer('public/' + p + '.html'))),
     'token de cache 475 (en todas las paginas)');
  ok(it.includes("const r = ciCuerpo(issue, { plO: ctx.pl, plD: ctx.pl,") && it.includes("const nota = ") === false && it.includes("ciNota(issue, [], ctx.proyecto, ctx.pl)") && it.includes("await ciPoneEstado(proj, d.id, meta)") &&
     it.includes("await ciPlantillas(proj)") && it.includes("'/miniatura-origen/'") && it.includes("api('/api/incidencias/' + encodeURIComponent(proj), { method: 'POST'") && it.includes("muestraDiagnostico(texto, 'traspaso-creador-resultado')"),
     'incidencias-traspaso.js reutiliza el motor de "Copiar incidencias desde otra nube" (ciCuerpo, ciNota, ciPoneEstado, ciPlantillas, la miniatura) y crea por la ruta de "Nueva incidencia"');
  ok(srv.includes("app.get('/api/incidencias/:proj/yo', requireAuth,") && srv.includes("app.post('/api/incidencias/:proj/traspaso-recreada', requireAuth,") &&
     srv.includes("if (out.creador !== reemplazo) { out.creadorDistinto = true; return res.json(out); }") &&
     srv.includes("req.session.cuentaAjena = !!(req.query && req.query.otra === '1' && req.session.admin);") && srv.includes("else if (req.session.cuentaAjena) url.searchParams.set('prompt', 'login');") &&
     srv.includes("if (req.session.cuentaAjena) return false;   // v1.407"),
     'servidor: /yo, /traspaso-recreada (la original no se toca si la nueva no es del reemplazo) y entrar con otra cuenta de Autodesk (solo el administrador; esa cuenta no pasa a ser la de los informes automaticos)');
  const nPost = (srv.match(/app\.post\('\/api\/incidencias\/:proj',/g) || []).length;
  ok(nPost === 1 && srv.includes("const TOPE_DESC = 1000;"), '"Nueva incidencia" sigue siendo UNA sola ruta (la chincheta y la vista no se tocan)');

  console.log('--- 1. Lo puro ---');
  const C = { console, Map, Set, JSON, String, Array, Object, Math, Date, Buffer, Promise, RegExp, encodeURIComponent, nav: { project: 'b.p1', projectName: PROY, hub: 'b.h1' },
    esc: (s) => String(s), escAttr: (s) => String(s) };
  vm.createContext(C);
  vm.runInContext(ci + '\n' + it + '\n;this.__X = { itPlanCreador, itAsignadoRecreada, itDeB64, itDocPropio, itDescripcionRecreada, itCuerpoRecreada, itComentarioReemplazada, itEsReemplazo, itSalioEntera, itPlan, ciNota, itUneRecreadas };', C);
  const X = C.__X;
  const S0 = semilla(), por = (n) => JSON.parse(JSON.stringify(S0.find(x => x.displayId === n)));
  const res = (x) => ({ id: x.id, num: x.displayId, estado: x.status, autor: x.createdBy, asignada: x.assignedTo, asignadaTipo: x.assignedToType });
  const cand = S0.filter(x => x.createdBy === 'DAVID' || (x.assignedToType === 'user' && x.assignedTo === 'DAVID')).map(res);
  const P = X.itPlanCreador(cand, 'DAVID', { 3110: { n: 10120, autor: 'GER' }, 3102: { n: 3091, autor: 'ERICK' } }, 'GER');
  ok(P.recrear.map(i => i.num).join(',') === '3116,3115,3114,3112,3109,3108,3107,3106,3105,3104,3103,3101' && P.cerradas.map(i => i.num).join(',') === '3113' && P.yaRecreadas.length === 1 && P.yaRecreadas[0].i.num === 3110 && P.yaRecreadas[0].nueva === 10120 &&
     P.ajenas.length === 1 && P.ajenas[0].i.num === 3102 && P.ajenas[0].autor === 'ERICK' && P.resto.map(i => i.num).join(',') === '3111',
     'el plan: se recrean las ABIERTAS que creo David; la cerrada queda como historial; la ya recreada no se repite; la que ya tiene una nueva de OTRA cuenta va aparte (se avisa); la que solo tiene asignada va por el traspaso de siempre');
  const U = X.itUneRecreadas({ 3110: { n: 10120, autor: 'GER' } }, { 3112: 10100, 3108: 99999, 3110: 1 }, [{ num: 10100, autor: 'GER' }, { num: 10120, autor: 'GER' }]);
  ok(U[3110].n === 10120 && U[3112].n === 10100 && U[3112].local && !U[3108],
     '   lo anotado en el navegador cuenta como ya recreado solo mientras esa nueva exista (si se suprimio en Forma, se puede volver a recrear); lo que dice el servidor manda');
  ok(X.itAsignadoRecreada(por(3116), 'DAVID', 'GER', true) === null && X.itAsignadoRecreada(por(3115), 'DAVID', 'GER', true).id === 'GER' && X.itAsignadoRecreada(por(3114), 'DAVID', 'GER', true).id === 'GER' &&
     X.itAsignadoRecreada(por(3116), 'DAVID', 'GER', false).id === 'GER',
     'el asignado (la regla de "Conservar el asignado"): la del rol GHEMET-Diseño lo conserva; la asignada a David o sin asignar pasa al reemplazo; sin conservar, todas al reemplazo');
  const dp = X.itDocPropio(por(3116));
  ok(dp.lineage === LIN('ARQL') && dp.version === 3 && dp.versionUrn === VID('ARQL', 3) && X.itDeB64(b64u('hola?x=1')) === 'hola?x=1' && X.itDocPropio(por(3114)) === null &&
     X.itDocPropio({ linkedDocuments: [{ urn: LIN('Z'), createdAtVersion: 2, details: { position: { x: 1, y: 1, z: 1 } } }] }).versionUrn === VID('Z', 2),
     'la chincheta va sobre el MISMO archivo y la misma version de la original (de su vista guardada o de su linaje)');
  const pl = { tipos: [{ id: 't1', titulo: 'ANIN-BIM', subtipos: [{ id: 's1', titulo: 'Revisores' }] }],
    campos: [{ id: 'riba', titulo: 'RIBA', opciones: [{ id: 'opt-r3', value: 'RIBA 03' }] }, { id: 'imp', titulo: 'Impacto', opciones: [{ id: 'opt-alto', value: 'Nivel Alto' }] }],
    causas: [{ id: 'rc1', titulo: 'Diseno > Omision' }], gente: { usuarios: GENTE.map(g => ({ id: g.autodeskId, nombre: g.firstName + ' ' + g.lastName, correo: g.email })) } };
  const coms = COMENTARIOS0['iss-3116'].map(c => ({ texto: c.body, por: c.createdBy, cuando: c.createdAt }));
  const ctx = { pl, comentarios: coms, proyecto: PROY, hub: 'b.h1', de: 'DAVID', a: 'GER', deN: 'David Berly Cruz Tintaya L', aN: 'ANIN GERENCIA', fecha: '19/10/2026', mantener: true };
  const R1 = X.itCuerpoRecreada(por(3116), ctx), c1 = R1.cuerpo;
  ok(!R1.error && c1.titulo === 'ANIN-BIM' && c1.subtipo === 's1' && c1.vence === '2025-12-26' && c1.inicio === '2025-12-12' && c1.ubicacion === 'Eje 3, nivel 1' && c1.causaRaiz === 'rc1' && c1.publicar === true &&
     c1.estado === 'open' && JSON.stringify(c1.campos) === JSON.stringify([{ attributeDefinitionId: 'riba', value: 'opt-r3' }, { attributeDefinitionId: 'imp', value: 'opt-alto' }]),
     'el cuerpo: el mismo titulo, plantilla, fechas, detalle de ubicacion, causa, campos (RIBA, Impacto) y publicada');
  ok(c1.asignada === '543858385' && c1.asignadaTipo === 'role' && JSON.stringify(c1.asignadaIds) === '["543858385"]' && JSON.stringify(c1.observadores) === '["NORA"]',
     '   el asignado de la original con SU id exacto (el rol GHEMET-Diseño); observadores: los mismos sin David (se va) ni ANIN GERENCIA (es el creador)');
  ok(c1.ancla && c1.ancla.urn === LIN('ARQL') && c1.ancla.version === 3 && c1.ancla.guid === 'g-3d-ARQL' && c1.ancla.punto.x === 1.5 && c1.ancla.dbId === 1234 && c1.ancla.ext === 'ext-1234' &&
     c1.ancla.estadoVisor && c1.ancla.estadoVisor.seedURN === b64u(VID('ARQL', 3)) && c1.ancla.estadoVisor.viewport.eye[0] === 10,
     '   la chincheta y la vista guardada, identicas (mismo archivo, version, punto, elemento y camara)');
  ok(c1.descripcion.indexOf('Copiada desde la incidencia #3116 de "' + PROY + '" (creada el ') === 0 && c1.descripcion.includes('por David Berly Cruz Tintaya L; estado en origen: open). Traspaso (19/10/2026): David Berly Cruz Tintaya L deja el proyecto; ANIN GERENCIA queda como creador.') &&
     c1.descripcion.includes('\n---\nMuro sin acabado en el eje 3\n---\nComentarios en origen:\n- 2025-12-13 David Berly Cruz Tintaya L: Corregir el acabado del eje 3\n- 2025-12-20 Nora Paz: Levantado en la v2 del modelo') && c1.descripcion.length <= 1000,
     '   la descripcion: PRIMERO la nota que identifica la original (numero, autor, fecha, estado) y el traspaso; despues su texto y sus comentarios');
  const R7 = X.itCuerpoRecreada(por(3107), Object.assign({}, ctx, { comentarios: COMENTARIOS0['iss-3107'].map(c => ({ texto: c.body, por: c.createdBy, cuando: c.createdAt })) }));
  ok(R7.cuerpo.descripcion.length <= 1000 && R7.cuerpo.descripcion.indexOf('Copiada desde la incidencia #3107 de "' + PROY + '"') === 0 && /\.\.\. \(completa en la #3107\)/.test(R7.cuerpo.descripcion) && /Comentarios: en la #3107$/.test(R7.cuerpo.descripcion),
     '   con una descripcion casi llena: no pasa de 1.000 caracteres (lo que admite Autodesk), la nota sigue primero y dice que el texto y los comentarios completos estan en la original');
  const R9 = X.itCuerpoRecreada(por(3109), ctx);
  ok(R9.error && /no esta entre los activos/.test(R9.error) && it.includes("'su plantilla (tipo de incidencia) ya no esta activa en el proyecto'"), 'una plantilla dada de baja: no se recrea (y se dice por que)');
  ok(X.itComentarioReemplazada(10097, 'David', 'ANIN GERENCIA', '19/10/2026') === 'Reemplazada por la incidencia #10097 (traspaso, 19/10/2026): David deja el proyecto y ANIN GERENCIA queda como creador. El seguimiento continua en la #10097; los adjuntos, las referencias y el historial completo quedan en esta.',
     'el comentario que queda en la original cita la nueva (y dice que los adjuntos y el historial quedan en ella)');
  const Rc = X.itCuerpoRecreada(Object.assign(por(3101), { customAttributes: [{ attributeDefinitionId: 'otro-campo', value: 'x-1' }, { attributeDefinitionId: 'vacio', value: '' }] }), Object.assign({}, ctx, { pl: Object.assign({}, pl, { campos: [] }) }));
  ok(Rc.cuerpo.causaRaiz === 'rc-baja' && JSON.stringify(Rc.cuerpo.campos) === '[{"attributeDefinitionId":"otro-campo","value":"x-1"}]',
     '   en el mismo proyecto, los campos propios y la causa viajan con SUS ids (aunque la causa este dada de baja o la plantilla no se haya podido leer): si Autodesk los rechaza, se sabe y la original no se toca');
  ok(X.itEsReemplazo({ id: 'GER' }, 'GER', pl.gente) && !X.itEsReemplazo({ id: 'ERICK', correo: 'erick.torres@anin.gob.pe' }, 'GER', pl.gente) && X.itEsReemplazo({ id: 'otro-id', correo: 'GERENCIA@anin.gob.pe' }, 'GER', pl.gente) && !X.itEsReemplazo(null, 'GER', pl.gente),
     'la sesion de Autodesk es la del reemplazo: por su id de Autodesk o, si no coincide, por su correo');
  ok(X.itSalioEntera({ comoSalio: 'con chincheta y vista guardada' }) && X.itSalioEntera({ comoSalio: 'ajustada a los permisos del proyecto' }) && X.itSalioEntera({ comoSalio: 'completa' }) &&
     !X.itSalioEntera({ comoSalio: 'con chincheta y vista guardada — sin watchers (Autodesk los rechazo por nombre)' }) && !X.itSalioEntera({ comoSalio: 'ajustada a los permisos del proyecto (sin assignedTo)' }) &&
     !X.itSalioEntera({ comoSalio: 'sin "dueDate"' }) && !X.itSalioEntera({ comoSalio: 'minima (titulo + subtipo)' }),
     'si "Nueva incidencia" tuvo que quitar algo (lo dice en comoSalio), se sabe');
  {
    // "Entrar con la cuenta del reemplazo" no convierte esa cuenta en la de los informes automaticos (infReactiva, con su arnes de v347)
    const os2 = require('os'), dir = fs.mkdtempSync(path.join(os2.tmpdir(), 'inf408-'));
    const CI = { fs, path, crypto: require('crypto'), process: { env: { SESSION_SECRET: 'clave-de-prueba' } }, Buffer, String, JSON, Date, console: { log() {} }, INF_DIR: dir, INF_LLAVE: path.join(dir, 'cuenta.bin'),
      infLeeConf: () => CI.conf, infGuardaConf: (c) => { CI.conf = c; }, conf: { activo: true, cuenta: 'erick@anin.gob.pe' } };
    vm.createContext(CI); vm.runInContext(['infCifra', 'infDescifra', 'infCuentaLee', 'infCuentaGuarda', 'infReactiva'].map(n => declaracion(srv, n)).join('\n'), CI);
    const re = vm.runInContext('infReactiva', CI);
    const r1 = re({ session: { admin: true, rt: 'RT-GER', sid: 'sg', email: 'gerencia@anin.gob.pe', cuentaAjena: true } });
    const r2 = re({ session: { admin: true, rt: 'RT-ERICK', sid: 'se', email: 'erick@anin.gob.pe', cuentaAjena: false } });
    ok(r1 === false && r2 === true && JSON.stringify(vm.runInContext('infCuentaLee()', CI)) === '{"rt":"RT-ERICK","sid":"se"}' && CI.conf.cuenta === 'erick@anin.gob.pe',
       'la cuenta del reemplazo NO pasa a ser la de los informes automaticos; al volver a entrar con la tuya, si (como siempre)');
    fs.rmSync(dir, { recursive: true, force: true });
  }
  const SC = { String }; vm.createContext(SC); vm.runInContext(declaracion(srv, 'copiaDeOrigen'), SC);
  const cdo = vm.runInContext('copiaDeOrigen', SC);
  const dos = 'Copiada desde la incidencia #3110 de "' + PROY + '" (creada...). Traspaso...\n---\nObservacion.\n---\nCopiada desde la incidencia #64 de "100017 - HOSPITAL SECHURA" (creada...).';
  const SR = { String }; vm.createContext(SR); vm.runInContext(declaracion(srv, 'recreadaDe'), SR);
  const rde = vm.runInContext('recreadaDe', SR);
  const cabT = (n, nom) => 'Copiada desde la incidencia #' + n + ' de "' + nom + '" (creada el 2025-12-13 por David (ANIN); estado en origen: open). Traspaso (19/10/2026): David deja el proyecto; ANIN GERENCIA queda como creador.';
  ok(rde(cabT(3116, PROY) + '\n---\nTexto') === '3116' && rde(cabT(3116, 'Otro "nombre"')) === '3116' && rde(cabT(3116, '')) === '3116' && rde(cabT(10097, PROY) + '\n---\n' + cabT(3116, PROY)) === '10097' &&
     rde('Copiada desde la incidencia #64 de "' + PROY + '" (creada el 2025-11-02 por Nora Paz; estado en origen: open).') === '' && rde('') === '',
     'el servidor reconoce lo ya recreado por la nota de la nueva SIN depender del nombre del proyecto (vacio, cambiado o con comillas), no la confunde con una copia de otra nube y, si la nueva se vuelve a traspasar, toma la nota mas reciente');
  ok(cdo(dos, PROY) === '3110' && cdo(dos, '100017 - HOSPITAL SECHURA') === '64' && cdo('Copiada desde la incidencia #64 de "Nube 2" (x)', 'nube 2') === '64' && cdo('Copiada desde la incidencia #64 de "Nube 2"', 'Otra') === '' && cdo('', 'x') === '',
     'el servidor reconoce lo ya recreado (y lo ya copiado) aunque la descripcion traiga mas de una nota; con una sola, igual que antes');

  console.log('--- 2. El servidor real ---');
  const A = autodeskDeMentira();
  await new Promise(r0 => A.server.listen(0, '127.0.0.1', r0));
  const datos = fs.mkdtempSync(path.join(os.tmpdir(), 'v408-')), puerto = 43300 + Math.floor(Math.random() * 90), B = 'http://127.0.0.1:' + puerto;
  const env = Object.assign({}, process.env, { PORT: String(puerto), DATOS_DIR: datos, HORA_CIERRE: '24', HORA_APERTURA: '0', ADMIN_USER: 'admin', ADMIN_PASS: 'clave-de-prueba', PRUEBA_SESION: '1',
    APS_API_BASE: 'http://127.0.0.1:' + A.server.address().port, VISITANTE_USUARIO: 'visita.prueba', VISITANTE_CLAVE: 'ClaveVisita123', LMV_VERSION: '7.99' });
  delete env.GH_TOKEN; delete env.GH_REPO; delete env.DATOS_CLAVE; delete env.VISOR_ACCESO;
  const envoltorio = path.join(process.cwd(), '_srv-prueba-v408.js');
  fs.writeFileSync(envoltorio, srv.replace("const API_BASE = 'https://developer.api.autodesk.com';", "const API_BASE = process.env.APS_API_BASE || 'https://developer.api.autodesk.com';"));
  const pr2 = cp.spawn(process.execPath, [envoltorio], { env, cwd: process.cwd() }); let log = ''; pr2.stdout.on('data', t => { log += t; }); pr2.stderr.on('data', t => { log += t; });
  const jar = {};
  const galleta = (quien) => Object.entries(jar[quien] || {}).map(([k, v]) => k + '=' + v).join('; ');
  const pide = (quien, m, rt, cuerpo) => new Promise((resv) => { const q = http.request({ host: '127.0.0.1', port: puerto, path: rt, method: m, timeout: 20000, headers: Object.assign({ Accept: 'application/json' }, jar[quien] ? { Cookie: galleta(quien) } : {}, cuerpo != null ? { 'Content-Type': 'application/json' } : {}) }, (x) => {
    let b = ''; x.on('data', t => { b += t; }); x.on('end', () => { for (const v of x.headers['set-cookie'] || []) { const par = v.split(';')[0], i = par.indexOf('='); const o = jar[quien] = jar[quien] || {}; if (/expires=Thu, 01 Jan 1970/i.test(v) || par.slice(i + 1) === '') delete o[par.slice(0, i)]; else o[par.slice(0, i)] = par.slice(i + 1); } let j = null; try { j = JSON.parse(b); } catch (e) {} resv({ s: x.statusCode, j, b, h: x.headers }); }); });
    q.on('error', () => resv({ s: 0, h: {}, b: '' })); q.on('timeout', () => { q.destroy(); resv({ s: 0, h: {}, b: '' }); }); if (cuerpo != null) q.write(JSON.stringify(cuerpo)); q.end(); });
  let listo = false; for (let i = 0; i < 80 && !listo; i++) { await espera(400); listo = (await pide('x', 'GET', '/acceso')).s === 200; }
  ok(listo, 'el servidor arranca'); if (!listo) console.log(log.slice(-1500));
  if (listo) {
    await pide('ger', 'POST', '/api/acceso/admin', { usuario: 'admin', clave: 'clave-de-prueba' });
    await pide('ger', 'POST', '/api/__prueba/sesion-autodesk', { token: 'tk-g', nombre: 'ANIN GERENCIA' });
    await pide('erk', 'POST', '/api/acceso/admin', { usuario: 'admin', clave: 'clave-de-prueba' });
    await pide('erk', 'POST', '/api/__prueba/sesion-autodesk', { token: 'tk-a', nombre: 'Erick' });
    await pide('erk', 'POST', '/api/acceso/invitar', { correo: 'nora.paz@ghemet.pe', nombre: 'Nora', clave: 'Clave-Nora-1' });
    await pide('mie', 'POST', '/api/acceso/entrar', { codigo: 'nora.paz@ghemet.pe', clave: 'Clave-Nora-1' });
    await pide('mie', 'POST', '/api/__prueba/sesion-autodesk', { token: 'tk-m', nombre: 'Nora' });
    const yg = await pide('ger', 'GET', '/api/incidencias/b.p1/yo'), ye = await pide('erk', 'GET', '/api/incidencias/b.p1/yo'), ym = await pide('mie', 'GET', '/api/incidencias/b.p1/yo'), yx = await pide('nadie', 'GET', '/api/incidencias/b.p1/yo');
    ok(yg.s === 200 && yg.j.id === 'GER' && yg.j.nombre === 'ANIN GERENCIA' && ye.j && ye.j.id === 'ERICK' && ym.s === 403 && yx.s === 401,
       '/yo: la cuenta de Autodesk de la sesion, con el mismo id que "Creado por" (ANIN GERENCIA / Erick); un miembro, 403; sin sesion, 401');
    // la nueva NO es del reemplazo (la #3090 la creo Erick): la original (#3089) no se toca
    const antes = JSON.stringify(A.ISS.get('iss-3089')), nCom = (A.COM.get('iss-3089') || []).length;
    const td = await pide('ger', 'POST', '/api/incidencias/b.p1/traspaso-recreada', { nueva: 'iss-3090', original: 'iss-3089', reemplazo: 'GER', comentario: 'Reemplazada por la incidencia #3090', ubicacionId: 'loc-1' });
    ok(td.s === 200 && td.j.creadorDistinto === true && td.j.creador === 'ERICK' && JSON.stringify(A.ISS.get('iss-3089')) === antes && (A.COM.get('iss-3089') || []).length === nCom && A.ISS.get('iss-3090').locationId === null,
       '/traspaso-recreada: si la nueva NO dice "Creado por" el reemplazo, se detiene: la original queda tal cual (ni comentario ni cierre) y a la nueva no se le toca nada');
    const f1 = await pide('ger', 'POST', '/api/incidencias/b.p1/traspaso-recreada', { nueva: 'iss-3090', original: 'iss-3090', reemplazo: 'GER', comentario: 'x' }),
          f2 = await pide('ger', 'POST', '/api/incidencias/b.p1/traspaso-recreada', { nueva: 'iss-3090', original: 'iss-3089', reemplazo: 'GER' }),
          f3 = await pide('mie', 'POST', '/api/incidencias/b.p1/traspaso-recreada', { nueva: 'iss-3090', original: 'iss-3089', reemplazo: 'GER', comentario: 'x' });
    ok(f1.s === 400 && f2.s === 400 && f3.s === 403, '   datos que faltan o la misma incidencia: 400; un miembro: 403');
    const antes89 = JSON.stringify(A.ISS.get('iss-3089')), nCom89 = (A.COM.get('iss-3089') || []).length;
    const sn = await pide('ger', 'POST', '/api/incidencias/b.p1/traspaso-recreada', { nueva: 'iss-3095', original: 'iss-3089', reemplazo: 'GER', comentario: 'Reemplazada por la incidencia #3095', nota: cabT(3089, PROY) });
    ok(sn.s === 200 && sn.j.sinTocar === true && /la nueva quedo sin la nota que la identifica \(description not editable\)/.test(sn.j.motivoSinTocar) && JSON.stringify(A.ISS.get('iss-3089')) === antes89 && (A.COM.get('iss-3089') || []).length === nCom89,
       '   si la nueva no tiene la nota que la identifica y no se le puede poner, la original no se toca (asi no se recrea dos veces)');
    const loc = (r) => String(r.h.location || '');
    const l1 = await pide('erk', 'GET', '/api/auth/login?otra=1'), l2 = await pide('mie', 'GET', '/api/auth/login?otra=1'), l3 = await pide('erk', 'GET', '/api/auth/login'),
          l4 = await pide('mie', 'GET', '/api/auth/login?volver=%2Fportal&forzar=1');
    ok(l1.s === 302 && /\/authorize\?/.test(loc(l1)) && /[?&]prompt=login(&|$)/.test(loc(l1)) && l2.s === 302 && !/prompt=/.test(loc(l2)) && l3.s === 302 && !/prompt=/.test(loc(l3)) && /[?&]prompt=login(&|$)/.test(loc(l4)),
       '"Entrar con la cuenta del reemplazo": al administrador, Autodesk le pide iniciar sesion (prompt=login); a un miembro no; el inicio de siempre, igual; entrar al portal, igual que antes');
  }

  console.log('--- 3. El visor real en un navegador ---');
  const tres = threeMin();
  if (!tres) { console.log('FALTA three.js r71 para la biblioteca de mentira (sin red a npm)'); fallos++; }
  let R = null;
  if (listo && tres) {
    const libRuta = path.join(datos, 'viewer3D.min.js'); fs.writeFileSync(libRuta, tres + '\n;\n' + VISOR_FALSO);
    const el = (n, nombre, cat, caja) => ({ ext: 'aaaaaaaa-bbbb-4ccc-8ddd-' + String(n).padStart(12, '0') + '-' + n.toString(16).padStart(8, '0'), nombre: nombre + ' [' + n + ']', cat, fam: nombre, tip: nombre, nivel: 'Nivel 1', caja, props: [['Marca', 'M-' + n]] });
    const opc = { modelosPrueba: [{ clave: 'vf.ARQL?version=3', nombre: 'ARQ-100010.rvt', elementos: [el(1001, 'Muro A', 'Muros', [0, 0, 0, 5, 0.2, 3]), el(1002, 'Puerta P1', 'Puertas', [1, 0, 0, 2, 0.2, 2.1])] }] };
    const ses = JSON.stringify({ project: PROY, docs: [{ id: LIN('ARQL'), name: 'ARQ-100010.rvt', urn: b64(VID('ARQL', 3)), project: PROY, proj: 'b.p1' }], nav: { hub: 'b.h1', project: 'b.p1', projectName: PROY } });
    const CAP = process.env.CAPTURAS_V408 || '';
    fs.writeFileSync(path.join(datos, 'conf.json'), JSON.stringify({ B, LIB: libRuta, OPC: opc, SES: ses, CAP }));
    fs.writeFileSync(path.join(datos, 'v.py'), String.raw`from playwright.sync_api import sync_playwright
import json,sys,time
C=json.load(open(sys.argv[1])); B=C["B"]; LIB=open(C["LIB"]).read(); CAP=C.get("CAP") or ""
R={"err":[],"dialogos":[]}
def paso(t):
  sys.stderr.write("[v408] "+t+"\n"); sys.stderr.flush()
def espera(pg, js, ms):
  paso("espera: "+js[:90])
  t0=time.time()
  while time.time()-t0 < ms/1000.0:
    try:
      if pg.evaluate(js): return round(time.time()-t0, 2)
    except Exception: pass
    pg.wait_for_timeout(150)
  return None
def foto(pg, nombre, sel=None):
  if CAP:
    try:
      pg.evaluate("() => document.documentElement.classList.remove('ac-velo')")
      if sel: pg.locator(sel).screenshot(path=CAP+"/"+nombre)
      else: pg.screenshot(path=CAP+"/"+nombre)
    except Exception as x: R["err"].append("foto: "+str(x)[:120])
def prepara(ctx):
  ctx.add_init_script("window.__visorFalsoOpciones = " + json.dumps(C["OPC"]) + ";")
  ctx.route("**/lmv/**", lambda rt: rt.fulfill(status=200, content_type=("text/css" if rt.request.url.endswith(".css") else "application/javascript"), body=("" if rt.request.url.endswith(".css") else LIB)))
  ctx.route("https://cdnjs.cloudflare.com/**", lambda rt: rt.fulfill(status=200, content_type="application/javascript", body="/* sin red */"))
  ctx.route("**/api/contenido/**", lambda rt: rt.fulfill(status=200, content_type="application/json", body='{"fichas":{}}'))
  ctx.route("**/api/habla", lambda rt: rt.fulfill(status=200, content_type="application/json", body='{"audio":"","mime":"audio/wav"}'))
def pagina(ctx, clave):
  pg=ctx.new_page()
  pg.on("pageerror", lambda x: R["err"].append(clave+": "+str(x)[:300]))
  def dialogo(d):
    R["dialogos"].append([clave, d.message[:900]])
    d.accept()
  pg.on("dialog", dialogo)
  return pg
LISTO="() => typeof models !== 'undefined' && models.length > 0 && typeof indiceEnMarcha !== 'undefined' && !indiceEnMarcha && document.getElementById('busy').classList.contains('hidden')"
ESTADO="""() => { const b = document.getElementById('itHacer'), y = document.getElementById('itYo'), o = document.getElementById('itOtraCuenta');
  return { yo: y.innerText.replace(/\\s+/g, ' ').trim(), yoOculto: y.classList.contains('hidden'), resumen: document.getElementById('itResumen').innerText.replace(/\\s+/g, ' ').trim(),
    boton: b.textContent, desactivado: b.disabled, otra: o ? o.getAttribute('href') : null, msg: document.getElementById('itMsg').innerText, todas: IT.estadoTodas, recreadas: IT.recreadas }; }"""
def abre_traspaso(pg):
  pg.evaluate("() => abrirInc(true)")
  espera(pg, "() => !document.getElementById('inc').classList.contains('hidden') && typeof incGente !== 'undefined' && incGente.usuarios.length > 0", 30000)
  pg.click('#incTraspasoBtn')
  t=espera(pg, "() => IT.estadoTodas === 'ok' && !IT.personaCargando", 30000)
  pg.select_option('#itDe', 'DAVID'); pg.wait_for_timeout(200)
  espera(pg, "() => !IT.personaCargando", 20000)
  pg.select_option('#itA', 'GER')
  return t
with sync_playwright() as p:
  b=p.chromium.launch()
  ctx=b.new_context(viewport={"width":1440,"height":900}); prepara(ctx)
  ctx.request.post(B+"/api/acceso/admin", data={"usuario":"admin","clave":"clave-de-prueba"})
  ctx.request.post(B+"/api/__prueba/sesion-autodesk", data={"token":"tk-a","nombre":"Erick"})
  pg=pagina(ctx, "A")
  try:
    # ================= A. con la sesion de Autodesk de Erick =================
    pg.goto(B+"/acceso"); pg.evaluate("s => localStorage.setItem('visor_session', s)", C["SES"])
    pg.goto(B+"/?interfaz=nueva")
    R["A0t"]=espera(pg, LISTO, 60000)
    R["A0"]=abre_traspaso(pg)
    paso('A1'); R["A1"]=pg.evaluate(ESTADO)
    R["A1opc"]=pg.evaluate("() => ({ de: [...document.getElementById('itDe').options].map(o => o.value + '|' + o.textContent), creador: document.getElementById('itCreador').checked, visible: !!document.getElementById('itCreador').offsetParent })")
    pg.check('#itCreador')
    R["A2t"]=espera(pg, "() => /Tu sesion de Autodesk es/.test(document.getElementById('itYo').innerText)", 20000)
    R["A2"]=pg.evaluate(ESTADO)
    foto(pg, "v1.407-traspaso-tu-cuenta.png", "#inc")
    # ================= B. con la de ANIN GERENCIA ("Entrar con la cuenta del reemplazo") =================
    ctx.request.post(B+"/api/__prueba/sesion-autodesk", data={"token":"tk-g","nombre":"ANIN GERENCIA"})
    pg.goto(B+"/?interfaz=nueva")
    R["B0t"]=espera(pg, LISTO, 60000)
    abre_traspaso(pg)
    pg.check('#itCreador')
    R["B1t"]=espera(pg, "() => /Creado por ANIN GERENCIA/.test(document.getElementById('itYo').innerText) && !document.getElementById('itHacer').disabled", 20000)
    R["B1"]=pg.evaluate(ESTADO)
    foto(pg, "v1.407-traspaso-como-creador.png", "#inc")
    paso('click itHacer'); pg.click('#itHacer')
    # mientras corre, tocar el panel no vuelve a encender el boton (no se puede lanzar dos veces)
    pg.wait_for_timeout(400)
    pg.evaluate("() => { const c = document.getElementById('itCerradas'); c.checked = !c.checked; c.dispatchEvent(new Event('change')); }")
    R["B15"]=pg.evaluate(ESTADO)
    pg.evaluate("() => { const c = document.getElementById('itCerradas'); c.checked = !c.checked; c.dispatchEvent(new Event('change')); }")
    R["B2t"]=espera(pg, "() => /^Listo:/.test(document.getElementById('itMsg').innerText) && !!document.getElementById('diagTxt')", 90000)
    R["B2"]=pg.evaluate("() => ({ msg: document.getElementById('itMsg').innerText, titulo: document.querySelector('#diagCaja b').textContent, txt: document.getElementById('diagTxt').value })")
    foto(pg, "v1.407-traspaso-resultado.png")
    # ================= C. repetir no duplica =================
    pg.click('#diagCierra')
    R["C0t"]=espera(pg, "() => IT.estadoTodas === 'ok' && !IT.personaCargando && /ya estan recreadas/.test(document.getElementById('itResumen').innerText)", 40000)
    R["C1"]=pg.evaluate(ESTADO)
    # ================= D. el traspaso de siempre (sin la casilla): su "Listo: ..." ya no lo tapa la relectura =================
    pg.uncheck('#itCreador')
    pg.select_option('#itDe', 'ERICK'); espera(pg, "() => !IT.personaCargando", 20000)
    pg.select_option('#itA', 'NORA'); pg.wait_for_timeout(300)
    R["D0"]=pg.evaluate(ESTADO)
    pg.click('#itHacer')
    R["D1t"]=espera(pg, "() => /^Listo: /.test(document.getElementById('itMsg').innerText) && IT.estadoTodas === 'ok' && /incidencias del proyecto leidas/.test(document.getElementById('itMsg').innerText)", 40000)
    R["D1"]=pg.evaluate(ESTADO)
  except Exception as x:
    R["err"].append("A/B/C: "+str(x)[:400])
  b.close()
print(json.dumps(R))
`);
    if (process.env.PAUSA_V408) { console.log('PAUSA ' + datos); fs.writeFileSync(process.env.PAUSA_V408, datos); await new Promise(r => setTimeout(r, 900000)); }
    // ASINCRONO: el Autodesk de mentira corre en ESTE proceso y tiene que seguir contestando mientras el navegador trabaja
    const salida = await new Promise((resv) => { const pp = cp.spawn('python3', [path.join(datos, 'v.py'), path.join(datos, 'conf.json')]); let so = '', se = '';
      pp.stdout.on('data', t => { so += t; }); pp.stderr.on('data', t => { se += t; });
      const tm = setTimeout(() => { try { pp.kill(); } catch (e) {} }, 600000); pp.on('close', () => { clearTimeout(tm); resv({ stdout: so, stderr: se }); }); });
    if (process.env.DEPURA_V408) console.log(String(salida.stderr || '').slice(-6000));
    try { R = JSON.parse(String(salida.stdout || '').trim().split('\n').pop()); if (process.env.DEPURA_R_V408 && R) fs.writeFileSync(process.env.DEPURA_R_V408, JSON.stringify(R, null, 1)); } catch (e) { console.log('(salida de python)\n' + String(salida.stdout || '').slice(-2000) + '\n' + String(salida.stderr || '').slice(-3000)); }
  }
  if (R) {
    const ER = R.err || [];
    ok(R.A0t != null && R.A0 != null && R.A1 && R.A1.todas === 'ok' && R.A1opc.visible && !R.A1opc.creador && R.A1opc.de.some(x => /^DAVID\|David Berly Cruz Tintaya L/.test(x)) && R.A1.yoOculto && R.A1.boton === 'Traspasar',
       'A. el visor abre, el panel de traspaso lee TODAS las incidencias; la casilla nueva esta ahi, desmarcada (sin marcarla, el traspaso de siempre)' + (ER.length ? ' — errores: ' + JSON.stringify(ER).slice(0, 600) : ''));
    ok(R.A2t != null && /Tu sesion de Autodesk es Erick/.test(R.A2.yo) && /las nuevas saldrian a TU nombre/.test(R.A2.yo) && R.A2.otra === '/api/auth/login?otra=1' && R.A2.desactivado && R.A2.boton === 'Recrear a nombre del reemplazo',
       '   con la sesion de Erick: avisa que saldrian a SU nombre, ofrece "Entrar con la cuenta del reemplazo" y NO deja recrear');
    ok(/Se recrearan a nombre de ANIN GERENCIA 13 incidencia\(s\) abierta\(s\) que creo: #3116, #3115, #3114, #3112, #3110, #3109, #3108, #3107, #3106, #3105, #3104, #3103\.\.\.\. /.test(R.A2.resumen) &&
       /OJO: 1 tienen ya una nueva que NO es de ANIN GERENCIA \(#3102 -> #3091 de Erick Torres\): si sobra, suprimela en Forma/.test(R.A2.resumen),
       '   el resumen: cuantas y cuales se recrearan (las abiertas que creo David) y el aviso de la que ya tiene una nueva de otra cuenta (' + R.A2.resumen.slice(0, 200) + ')');
    ok(/1 que solo tiene asignadas se traspasan como siempre/.test(R.A2.resumen) && /numero nuevo y fecha de hoy/.test(R.A2.resumen) && /la original queda con un comentario que cita la nueva y se cierra/.test(R.A2.resumen),
       '   y lo que pasara: numero nuevo y fecha de hoy, la original cerrada con el comentario; la que solo tiene asignada, como siempre');
    ok(R.B1t != null && /Sesion de Autodesk: ANIN GERENCIA/.test(R.B1.yo) && /Las nuevas saldran "Creado por ANIN GERENCIA"/.test(R.B1.yo) && !R.B1.desactivado,
       'B. con la sesion de ANIN GERENCIA: lo confirma y deja recrear');
    const dlg = (R.dialogos || []).find(d => /^Recrear 13 incidencia\(s\) abierta\(s\) de David Berly Cruz Tintaya L a nombre de ANIN GERENCIA\?/.test(d[1]));
    ok(!!dlg && /NUMERO NUEVO y fecha de hoy/.test(dlg[1]) && /se CIERRA/.test(dlg[1]) && /1 que solo tiene asignadas se traspasan como siempre/.test(dlg[1]) && /- 1 ya tienen una nueva que NO es de ANIN GERENCIA: no se tocan\./.test(dlg[1]) &&
       (R.dialogos || []).filter(d => /^Recrear /.test(d[1])).length === 1, '   pide confirmacion (una sola vez) diciendo lo que hara');
    ok(R.B15 && R.B15.desactivado && /^Recreando\.\.\./.test(R.B15.resumen), '   mientras recrea, tocar el panel NO vuelve a encender el boton (no se puede lanzar dos veces): "' + (R.B15 && R.B15.resumen) + '"');
    const T = (R.B2 && R.B2.txt) || '';
    ok(R.B2t != null && R.B2.titulo === 'Traspaso como creador: resultado' && /^Listo: 12 de 13 recreada\(s\) a nombre de ANIN GERENCIA\./.test(R.B2.msg),
       '   termina: "Listo: 12 de 13" y la ventana de resultados (' + (R.B2 && R.B2.msg) + ')');
    // lo que quedo en "Forma"
    const nuevas = [...A.ISS.values()].filter(x => x.displayId > 10096), deOrig = (n) => nuevas.find(x => new RegExp('^Copiada desde la incidencia #' + n + ' de "').test(x.description || ''));
    const n16 = deOrig(3116), n15 = deOrig(3115), n14 = deOrig(3114), n12 = deOrig(3112), n10 = deOrig(3110), n08 = deOrig(3108), n07 = deOrig(3107);
    ok(nuevas.length === 12 && nuevas.every(x => x.createdBy === 'GER') && !deOrig(3109) && !deOrig(3113) && !deOrig(3111) && !deOrig(3102),
       '   en Forma: 12 incidencias nuevas, TODAS "Creado por ANIN GERENCIA"; la de plantilla dada de baja, la cerrada, la que ya tenia una nueva de otra cuenta y la que solo tenia asignada no se recrean (' + nuevas.map(x => x.displayId + ':' + x.createdBy).join(',') + ')');
    const L16 = (n16 && n16.linkedDocuments && n16.linkedDocuments[0]) || {}, O16 = A.ISS.get('iss-3116').linkedDocuments[0];
    ok(n16 && n16.title === 'ANIN-BIM' && n16.issueSubtypeId === 's1' && n16.assignedTo === '543858385' && n16.assignedToType === 'role' && JSON.stringify(n16.watchers) === '["NORA"]' && n16.dueDate === '2025-12-26' && n16.startDate === '2025-12-12' &&
       n16.locationDetails === 'Eje 3, nivel 1' && n16.locationId === 'loc-1' && n16.rootCauseId === 'rc1' && n16.published === true && n16.status === 'open' &&
       JSON.stringify(n16.customAttributes) === JSON.stringify([{ attributeDefinitionId: 'riba', value: 'opt-r3' }, { attributeDefinitionId: 'imp', value: 'opt-alto' }]),
       '   la #3116 recreada: misma plantilla, asignado (rol GHEMET-Diseño), observadores (sin David), fechas, ubicacion (LBS y detalle), causa, RIBA e Impacto, publicada');
    ok(L16.urn === O16.urn && L16.createdAtVersion === 3 && JSON.stringify(L16.details.position) === JSON.stringify(O16.details.position) && L16.details.objectId === 1234 && L16.details.viewable.guid === O16.details.viewable.guid &&
       L16.details.viewerState && L16.details.viewerState.seedURN === O16.details.viewerState.seedURN && JSON.stringify(L16.details.viewerState.viewport) === JSON.stringify(O16.details.viewerState.viewport),
       '   con su chincheta y su vista guardada, iguales a las de la original (mismo archivo, version, punto, elemento y camara)');
    ok(n16 && n16.description.includes('Traspaso (') && n16.description.includes('\n---\nMuro sin acabado en el eje 3\n---\nComentarios en origen:') && n16.description.includes('Corregir el acabado del eje 3') && n16.description.includes('Levantado en la v2 del modelo') && n16.description.length <= 1000,
       '   su descripcion: la nota (numero, autor, fecha y traspaso), el texto de la original y sus comentarios');
    const mini = n16 ? await pide('ger', 'GET', '/api/incidencias/b.p1/miniatura/' + encodeURIComponent(n16.id)) : null;
    ok(mini && mini.j && mini.j.d === 'data:image/png;base64,' + PNG.toString('base64'), '   y su miniatura (la de la original)');
    ok(n15 && n15.assignedTo === 'GER' && n15.assignedToType === 'user' && n15.status === 'pending' && n14 && n14.assignedTo === 'GER' && n07 && n07.description.length <= 1000 && n10 && /Copiada desde la incidencia #64 de "100017 - HOSPITAL SECHURA"/.test(n10.description),
       '   la asignada a David y la sin asignar pasan a ANIN GERENCIA; el estado se conserva (Pendiente); la de descripcion larga cabe en 1.000; la que ya era copia de la nube secundaria conserva esa nota');
    const com = (id) => (A.COM.get(id) || []).filter(c => c.createdBy === 'GER').map(c => c.body);
    ok(A.ISS.get('iss-3116').status === 'closed' && com('iss-3116').length === 1 && com('iss-3116')[0].indexOf('Reemplazada por la incidencia #' + n16.displayId + ' (traspaso, ') === 0 &&
       ['iss-3115', 'iss-3114', 'iss-3110', 'iss-3107'].every(id => A.ISS.get(id).status === 'closed' && com(id).length === 1),
       '   las originales quedan CERRADAS con el comentario que cita la nueva ("Reemplazada por la incidencia #' + (n16 && n16.displayId) + ' ...")');
    ok(A.ISS.get('iss-3112').status === 'open' && com('iss-3112').length === 1 && new RegExp('#3112 -> #' + (n12 && n12.displayId) + ' \\(Creado por ANIN GERENCIA\\); original NO cerrada \\(Forma no deja cerrarla a esta cuenta; permite: Abierta, Pendiente\\), con el comentario que cita la nueva\\.').test(T),
       '   la que Forma no deja cerrar a esa cuenta: queda con el comentario, abierta, y el resultado dice por que');
    ok(n08 && A.ISS.get('iss-3108').status === 'open' && com('iss-3108').length === 0 && JSON.stringify(n08.watchers) === '[]' &&
       /#3108 -> #\d+ \(Creado por ANIN GERENCIA — Forma no acepto todo \(con chincheta y vista guardada — sin watchers \(Autodesk los rechazo por nombre\)\), con su chincheta\); original SIN TOCAR \(ni comentada ni cerrada\): revisa la #\d+ en Forma y cierra la #3108 a mano si esta bien\./.test(T),
       '   si Forma no acepta todo (un observador que ya no es del proyecto): la nueva queda, pero la ORIGINAL NO SE TOCA y el resultado lo dice');
    ok(A.ISS.get('iss-3113').status === 'closed' && com('iss-3113').length === 0 && A.ISS.get('iss-3109').status === 'open' && com('iss-3109').length === 0 &&
       /#3109: NO recreada — su plantilla \(tipo de incidencia\) ya no esta activa en el proyecto \(la original no se toco\)/.test(T),
       '   la cerrada (historial) y la de plantilla dada de baja no se tocan; el resultado dice por que');
    ok(A.ISS.get('iss-3111').assignedTo === 'GER' && (A.COM.get('iss-3111') || []).some(c => /^Traspaso de incidencia: David Berly Cruz Tintaya L deja el proyecto; queda a cargo de ANIN GERENCIA/.test(c.body)) &&
       /Las que solo tenia asignadas: 1 de 1 traspasadas a ANIN GERENCIA\./.test(T),
       '   la que solo tenia asignada (la creo Nora): reasignada a ANIN GERENCIA con el comentario de siempre');
    ok(new RegExp('#3116 -> #' + (n16 && n16.displayId) + ' \\(Creado por ANIN GERENCIA, con su chincheta, con su ubicacion\\); original cerrada, con el comentario que cita la nueva\\.').test(T),
       '   el resultado, linea por linea ("#3116 -> #' + (n16 && n16.displayId) + ' (Creado por ANIN GERENCIA, con su chincheta, con su ubicacion); original cerrada...")');
    ok(!A.pedidos.some(p => p.quien === 'ERICK' && p.m !== 'GET' && /\/issues/.test(p.u)), '   y nada se escribio en Forma con la cuenta de Erick');
    const n06 = deOrig(3106), n05 = deOrig(3105), n04 = deOrig(3104), n03 = deOrig(3103), n01 = deOrig(3101);
    ok(n06 && A.ISS.get('iss-3106').status === 'in_review' && com('iss-3106').length === 0 && /#3106 -> #\d+ \(Creado por ANIN GERENCIA — Forma no acepto todo \(estado "En revisi\u00f3n" NO aplicado, quedo Abierta: [^\n]*\)\); original SIN TOCAR/.test(T),
       '   si no se le puede poner su estado (En revision), la original no se toca y el resultado lo dice');
    ok(n05 && A.ISS.get('iss-3105').status === 'open' && com('iss-3105').length === 0 && /#3105 -> #\d+ \(Creado por ANIN GERENCIA, SIN su ubicacion \(locationId not found\)\); original SIN TOCAR \(ni comentada ni cerrada: no se le pudo poner su ubicacion \(locationId not found\)\)/.test(T),
       '   si no se le puede poner su ubicacion, la original no se toca');
    ok(n04 && A.ISS.get('iss-3104').status === 'open' && /#3104 -> #\d+ \(Creado por ANIN GERENCIA\); original NO cerrada \(no se cerro porque no se pudo dejar el comentario que cita la nueva\); el comentario NO se pudo dejar \(comments service unavailable\)\./.test(T),
       '   si no se le puede dejar el comentario a la original, NO se cierra (cerrada sin el comentario nadie sabria donde sigue)');
    ok(n03 && n03.description.indexOf('Copiada desde la incidencia #3103 de "' + PROY + '"') === 0 && A.ISS.get('iss-3103').status === 'open' && com('iss-3103').length === 0 &&
       /#3103 -> #\d+ \(Creado por ANIN GERENCIA — Forma no acepto todo \(ajustada a los permisos del proyecto — sin description \(Autodesk los rechazo por nombre\)\)\); original SIN TOCAR/.test(T),
       '   si Forma no acepta la descripcion, la nueva igual queda con la nota que la identifica (se le pone despues) y la original no se toca');
    ok(n01 && !n01.rootCauseId && A.ISS.get('iss-3101').status === 'open' && /#3101 -> #\d+ \(Creado por ANIN GERENCIA — Forma no acepto todo \([^\n]*sin rootCauseId[^\n]*\)\); original SIN TOCAR/.test(T),
       '   una causa principal dada de baja: Forma la rechaza, se dice y la original no se toca');
    ok(A.ISS.get('iss-3102').status === 'open' && com('iss-3102').length === 0 && /1 no se tocaron porque ya tienen una nueva que NO es de ANIN GERENCIA: #3102 -> #3091\. Si sobran, suprimelas en Forma y vuelve a recrear\./.test(T),
       '   la que ya tenia una nueva a nombre de otra cuenta no se toca y el resultado lo dice');
    ok(R.C0t != null && /7 ya estan recreadas \(no se repiten\)/.test(R.C1.resumen) && /Se recrearan a nombre de ANIN GERENCIA 1 incidencia\(s\) abierta\(s\) que creo: #3109\./.test(R.C1.resumen) &&
       R.C1.recreadas && String(R.C1.recreadas['3112'].n) === String(n12 && n12.displayId) && String(R.C1.recreadas['3108'].n) === String(n08 && n08.displayId) && String(R.C1.recreadas['3103'].n) === String(n03 && n03.displayId),
       'C. repetir NO duplica: las que quedaron abiertas (no se pudo cerrar o no se tocaron) se reconocen por la nota de la nueva; solo queda la de plantilla dada de baja (' + (R.C1 && R.C1.resumen.slice(0, 160)) + ')');
    ok(R.C1 && /^Listo: 12 de 13 recreada\(s\) a nombre de ANIN GERENCIA\..* — \d+ incidencias del proyecto leidas/.test(R.C1.msg),
       '   y el "Listo: 12 de 13 ..." sigue a la vista despues de releer las incidencias (' + (R.C1 && R.C1.msg.slice(0, 160)) + ')');
    ok(R.D1t != null && R.D0.boton === 'Traspasar' && R.D0.yoOculto && /^Listo: 2 de 2 traspasadas a Nora Paz \(0 reasignadas; 2 con su asignado y Nora Paz de observador\)\. — \d+ incidencias del proyecto leidas/.test(R.D1.msg) &&
       (A.ISS.get('iss-3090').watchers || []).includes('NORA') && (A.COM.get('iss-3090') || []).some(c => /^Traspaso de incidencia: Erick Torres deja el proyecto; queda a cargo de Nora Paz/.test(c.body)),
       'D. sin la casilla, el traspaso de siempre; y su "Listo: ..." ya no lo tapa la relectura (antes quedaba "N incidencias del proyecto leidas" y parecia que no habia pasado nada) (' + (R.D1 && R.D1.msg.slice(0, 160)) + ')');
    ok(!ER.length, 'sin errores de JavaScript en el visor' + (ER.length ? ': ' + JSON.stringify(ER).slice(0, 800) : ''));
  } else if (listo && tres) { ok(false, 'el navegador no devolvio resultados'); }

  try { pr2.kill(); } catch (e) {}
  try { A.server.close(); } catch (e) {}
  try { fs.unlinkSync(envoltorio); } catch (e) {}
  if (fallos) { console.log('\n== ' + fallos + ' FALLOS =='); process.exit(1); }
  console.log('\n== v1.407 EN ORDEN ==');
})().catch(e => { console.log('FALLO inesperado: ' + (e && e.stack || e)); try { fs.unlinkSync(path.join(process.cwd(), '_srv-prueba-v408.js')); } catch (x) {} process.exit(1); });
