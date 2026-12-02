/*
 * BATERIA v1.446 — «EXCEL CARGADOS»: QUITAR DEL REGISTRO UN EXCEL QUE SE CARGO POR ERROR.
 *
 * Erick (6/11/2026): «dame la opción de eliminar archivos excel que he cargado, me pongo en el lugar que me equivoqué al cargar un excel y lo
 * quiera quitar del portal de proyectos». Cada importacion guarda una carga por Excel (lo que agrego, lo que cambio en los registros que ya
 * estaban y los contratos que dejo recordados); «Excel cargados» las muestra y «Quitar del registro» lo deshace en el servidor. Se prueba
 * (con reportes inventados en el formato del document control; personas y contratos de mentira):
 *   1. lo puro: las cargas de una importacion (una por Excel); el servidor las limpia, no deja marcarlas como quitadas por fuera y solo
 *      deja cambiarlas a quien las cargo o al administrador; quitar una carga (lo que agrego, cada campo de lo que cambio si nadie lo toco
 *      despues, los contratos si ya nadie los usa; dos veces no; otra persona no); lo cargado antes (sin carga), agrupado por como, quien y
 *      el instante del alta, sin tocar lo escrito a mano; lo que el navegador recibe (liviano); la poda;
 *   2. en un navegador, con el servidor real y una carpeta de OneDrive de mentira: importar un Excel suelto y luego otro que agrega uno y
 *      actualiza otro; «Excel cargados» (movible y de tamaño libre) con esas dos cargas y lo cargado antes; «Ver en la tabla»; quitar la
 *      segunda (lo agregado sale y lo actualizado vuelve a como estaba); quitar la primera desde el filtro; quitar lo cargado antes (lo
 *      escrito a mano queda); importar de la carpeta de OneDrive y quitarlo desde «Carpeta de OneDrive» (el Excel queda «quitado del
 *      registro» y no vuelve a avisar); el formulario dice de que Excel vino; sin errores de JavaScript.
 */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process'), http = require('http');
let fallos = 0;
const ok = (c, m) => { if (c) console.log('  OK  ' + m); else { console.log('FALLO ' + m); fallos++; } };
const srv = fs.readFileSync('server.js', 'utf8'), gp = fs.readFileSync('public/js/gestion-portafolio.js', 'utf8'), gs = fs.readFileSync('gestion-servidor.js', 'utf8'), od = fs.readFileSync('onedrive-servidor.js', 'utf8'), html = fs.readFileSync('public/portal.html', 'utf8');
const SALIDA = fs.existsSync('/mnt/user-data/outputs') ? '/mnt/user-data/outputs' : os.tmpdir();
global.poBarras = () => ''; global.poCab = () => '';
const M = require('./public/js/gestion-portafolio.js'), GS = require('./gestion-servidor.js'), X = require('./public/vendor/xlsx.full.min.js');
const hoyLocal = () => { const t = new Date(); return new Date(t.getTime() - t.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const HOY = hoyLocal(), d = (n) => M.gpSuma(HOY, n);

console.log('--- 0. Donde esta cada cosa ---');
ok(gp.includes('<button data-gpa="regCargas"') && gp.includes('function gpCargasVentana(C) {') && gp.includes('function gpCargaQuita(g, despues) {') && gp.includes("regCargas: () => gpCargasVentana(C),") &&
   gp.includes('data-gpodq=') && gp.includes("id: 'gpCargasVent'") && gs.includes("app.post('/api/gestion/carga/quitar'") && gs.includes('function gsQuitaCarga(doc, b, rol, ahora) {') &&
   od.includes("a.accion === 'descartado' || a.accion === 'quitado' ? a.accion : 'importado'"),
   'el registro: «Excel cargados» en la barra, la ventana, «Quitar del registro» (tambien en «Carpeta de OneDrive»), la ruta del servidor y el estado «quitado» de OneDrive');
ok(/js\/gestion-portafolio\.js\?v=545/.test(html), 'token de cache 512');

console.log('--- 1. Lo puro ---');
const admin = { admin: true, quien: 'Erick' }, ana = { admin: false, quien: 'Ana Ríos' }, pepe = { admin: false, quien: 'Pepe' };
{
  let n = 0; const nid = () => 'ca' + (++n);
  const A = M.gpArmaCargas([{ id: 'r1', pid: 'p1', a: { k: 'OD1', n: 'a.xlsx' } }, { id: 'r2', pid: 'p1', a: { k: 'OD2', n: 'b.xlsx' } }, { id: 'r3', pid: 'p2', a: { k: 'OD1', n: 'a.xlsx' } }],
    [{ r: { id: 'rV', pid: 'p1', estadoAconex: 'Pendiente', notas: '' }, c: { estadoAconex: 'Respondido', notas: 'Respondida con X.' }, a: { k: 'OD2', n: 'b.xlsx' } }], [{ pid: 'p1', nombre: 'Contrato B', a: { k: 'OD1', n: 'a.xlsx' } }],
    { origen: 'onedrive', archivos: [{ i: 'OD1', eTag: 'e1', nombre: 'a.xlsx', pid: 'p1', carpeta: 'Sub A' }, { i: 'OD2', eTag: 'e2', nombre: 'b.xlsx', pid: 'p1', carpeta: 'Sub B' }] }, 1000, nid);
  const c1 = A.cargas.find(c => c.item.archivoId === 'OD1'), c2 = A.cargas.find(c => c.item.archivoId === 'OD2');
  ok(A.cargas.length === 2 && c1.item.agregados.join() === 'r1,r3' && c1.item.pids.join() === 'p1,p2' && c1.item.ctos.length === 1 && c1.item.carpeta === 'Sub A' && c1.item.eTag === 'e1' &&
     c2.item.agregados.join() === 'r2' && c2.item.actualizados[0].antes.estadoAconex === 'Pendiente' && c2.item.actualizados[0].puso.estadoAconex === 'Respondido' && A.cargaDe.r3 === c1.id,
     'las cargas de una importacion: una por Excel (lo que agrega, lo que cambia —como estaba y lo que pone— y el contrato que deja recordado)');
  const B = M.gpArmaCargas([{ id: 'r9', pid: 'p1', a: M.gpArchDe(null) }], [], [], { origen: 'excel', archivo: 'suelto.xlsx' }, 5, nid);
  ok(B.cargas.length === 1 && B.cargas[0].item.archivo === 'suelto.xlsx' && B.cargas[0].item.origen === 'excel' && M.gpArmaCargas([], [], [], { origen: 'excel' }, 1, nid).cargas.length === 0,
     '   un Excel suelto: una carga con su nombre; sin nada, ninguna');
  const L = GS.gsLimpia('ca', { t: 5, origen: 'raro', archivo: 'x'.repeat(300), archivoId: 'mal id', agregados: ['r1', 'r1', 'r<2>'], actualizados: [{ id: 'r1', antes: { estadoAconex: 'Pendiente', tipo: 'alerta' }, puso: { estadoAconex: 'Respondido', pid: 'otro' } }, { id: 'r2', antes: {}, puso: { tipo: 'x' } }], quitada: 99, extra: 1 });
  ok(L.origen === 'excel' && L.archivo.length === 200 && L.archivoId === '' && L.agregados.join() === 'r1,r2' && L.actualizados.length === 1 && Object.keys(L.actualizados[0].puso).join() === 'estadoAconex' && !('tipo' in L.actualizados[0].antes) && !('extra' in L) &&
     GS.gsLimpia('ca', { agregados: [] }) === null, 'el servidor limpia la carga: solo los campos que una importacion toca, ids seguros, sin datos de mas');
  const doc = {};
  GS.gsAplica(doc, 'ca', 'caZ', { t: 5, agregados: ['r1'], quitada: 123 }, ana, 10);
  ok(doc['ca:caZ'].quitada === 0 && doc['ca:caZ'].por === 'Ana Ríos' && GS.gsAplica(doc, 'ca', 'caZ', { t: 5, agregados: ['r1', 'r2'] }, pepe, 11).error === 'solo-autor' && GS.gsAplica(doc, 'ca', 'caZ', { borrado: true }, pepe, 12).error === 'solo-autor',
     '   «quitada» no se pone por fuera; la carga la cambia o la borra quien la cargo o el administrador');
}
{
  // quitar una carga: dos que ya estaban, una carga de Ana que agrega dos, cambia dos y recuerda un contrato; despues alguien toca uno a mano
  const doc = {};
  GS.gsAplica(doc, 'r', 'rYa1', { pid: 'p1', tipo: 'com', ref: 'YA-1', asunto: 'ya 1', estadoAconex: 'Pendiente', notas: 'n0' }, admin, 1000);
  GS.gsAplica(doc, 'r', 'rYa2', { pid: 'p1', tipo: 'com', ref: 'YA-2', asunto: 'ya 2' }, admin, 1000);
  GS.gsAplica(doc, 'r', 'rMan', { pid: 'p1', tipo: 'com', ref: 'MAN', asunto: 'a mano', origen: 'manual' }, admin, 1000);
  GS.gsAplica(doc, 'p', 'p1', { fase: 'Diseño', aconex: ['Contrato A'] }, admin, 1000);
  GS.gsAplica(doc, 'ca', 'caA', { t: 5000, origen: 'excel', archivo: 'equivocado.xlsx', pids: ['p1'], agregados: ['rN1', 'rN2'], ctos: [{ pid: 'p1', nombre: 'Contrato B' }],
    actualizados: [{ id: 'rYa1', antes: { estadoAconex: 'Pendiente', notas: 'n0', respondido: '' }, puso: { estadoAconex: 'Respondido', notas: 'n0\nRespondida con X.', respondido: d(-1) } }, { id: 'rYa2', antes: { deNombre: '' }, puso: { deNombre: 'Juan' } }] }, ana, 5000);
  GS.gsAplica(doc, 'r', 'rN1', { pid: 'p1', tipo: 'com', ref: 'N-1', asunto: 'nuevo 1', carga: 'caA', origen: 'excel', ctoNombre: 'Contrato B' }, ana, 5001);
  GS.gsAplica(doc, 'r', 'rN2', { pid: 'p1', tipo: 'com', ref: 'N-2', asunto: 'nuevo 2', carga: 'caA', origen: 'excel' }, ana, 5001);
  GS.gsAplica(doc, 'r', 'rYa1', Object.assign({}, doc['r:rYa1'], { estadoAconex: 'Respondido', notas: 'n0\nRespondida con X.', respondido: d(-1) }), ana, 5002);
  GS.gsAplica(doc, 'r', 'rYa2', Object.assign({}, doc['r:rYa2'], { deNombre: 'Juan' }), ana, 5002);
  GS.gsAplica(doc, 'p', 'p1', Object.assign({}, doc['p:p1'], { aconex: ['Contrato A', 'Contrato B'] }), ana, 5002);
  GS.gsAplica(doc, 'r', 'rYa2', Object.assign({}, doc['r:rYa2'], { deNombre: 'Juana' }), admin, 6000);   // (cambiado despues, a mano)
  const pub = GS.gsPublico(doc)['ca:caA'];
  ok(pub.nAgr === 2 && pub.nAct === 2 && pub.nCtos === 1 && !('agregados' in pub) && !('actualizados' in pub), 'al navegador va liviana (cuantas, no las listas: lo agregado lleva su carga)');
  ok(GS.gsQuitaCarga(JSON.parse(JSON.stringify(doc)), { id: 'caA' }, pepe, 7000).error === 'solo-autor', 'otra persona no la quita (la quita quien la cargo o el administrador)');
  const q = GS.gsQuitaCarga(doc, { id: 'caA' }, ana, 7000);
  ok(q.ok && q.res.quitados === 2 && q.res.restaurados === 1 && q.res.cambiadosDespues === 1 && q.res.ctosQuitados === 1 && doc['r:rN1'].borrado && doc['r:rN2'].borrado &&
     doc['r:rYa1'].estadoAconex === 'Pendiente' && doc['r:rYa1'].notas === 'n0' && doc['r:rYa1'].respondido === '' && doc['r:rYa1'].por === 'Erick' && doc['r:rYa2'].deNombre === 'Juana' &&
     doc['p:p1'].aconex.join() === 'Contrato A' && !doc['r:rMan'].borrado && doc['ca:caA'].quitada === 7000 && doc['ca:caA'].quitadaPor === 'Ana Ríos',
     'quitar: sale lo que agrego; lo que cambio vuelve a como estaba (estado, respuesta, notas) salvo lo tocado despues; se olvida el contrato; la carga queda «quitada»');
  ok(GS.gsQuitaCarga(doc, { id: 'caA' }, ana, 8000).error === 'ya-quitada' && GS.gsQuitaCarga(doc, { id: 'noexiste' }, admin, 8000).error === 'no-existe', '   dos veces no; una que no existe, tampoco');
  // lo cargado antes (sin carga): solo lo importado y sin carga guardada; lo escrito a mano nunca
  GS.gsAplica(doc, 'r', 'rL1', { pid: 'p1', tipo: 'com', ref: 'L-1', asunto: 'viejo 1', origen: 'excel' }, admin, 9000);
  GS.gsAplica(doc, 'r', 'rL2', { pid: 'p1', tipo: 'com', ref: 'L-2', asunto: 'viejo 2', origen: 'excel' }, admin, 9000);
  const l = GS.gsQuitaCarga(doc, { legado: { ids: ['rL1', 'rL2', 'rMan', 'rYa1', 'inventado'], t: 9000, origen: 'excel', archivo: '', pids: ['p1'] } }, admin, 9500);
  const log = Object.entries(doc).find(([k, v]) => /^ca:/.test(k) && v.legado);
  ok(l.ok && l.res.quitados === 2 && doc['r:rL1'].borrado && doc['r:rL2'].borrado && !doc['r:rMan'].borrado && !doc['r:rYa1'].borrado && log && log[1].quitada === 9500 && log[1].agregados.join() === 'rL1,rL2' && log[1].por === 'Erick',
     'lo cargado antes (sin carga): sale lo importado; lo escrito a mano y lo que ya estaba no; queda anotado como quitado');
  const MAXC = GS.GS_MAX_CARGAS || 300;   // (v1.450: 1000; cada reporte semanal del document control es una carga)
  for (let i = 0; i < MAXC + 20; i++) GS.gsAplica(doc, 'ca', 'caP' + i, { t: 10000 + i, agregados: ['x' + i] }, admin, 10000 + i);
  GS.gsPoda(doc, 20000);
  const quedan = Object.keys(doc).filter(k => /^ca:/.test(k));
  ok(quedan.length === MAXC && quedan.includes('ca:caP' + (MAXC + 19)) && !quedan.includes('ca:caP0'), 'la poda deja las ultimas ' + MAXC + ' cargas (lo agregado por una olvidada se puede quitar igual)');
}
{
  // lo cargado antes, en el navegador: por como, quien (y de OneDrive, el proyecto) y el instante del alta
  const T = Date.now() - 2 * 86400000, id = (t, k) => 'r' + t.toString(36) + 'zzzz' + String(k).padStart(4, '0');
  const doc = {};
  for (let k = 0; k < 5; k++) doc['r:' + id(T, k)] = { pid: 'p1', ref: 'E' + k, asunto: 'e', origen: 'excel', por: 'Erick' };
  for (let k = 5; k < 7; k++) doc['r:' + id(T + 600000, k)] = { pid: 'p1', ref: 'E' + k, asunto: 'e', origen: 'excel', por: 'Erick' };
  for (let k = 7; k < 10; k++) doc['r:' + id(T + 3600000, k)] = { pid: 'p1', ref: 'O' + k, asunto: 'o', origen: 'onedrive', por: 'Erick' };
  doc['r:' + id(T, 99)] = { pid: 'p1', ref: 'MAN', asunto: 'm', origen: 'manual', por: 'Erick' };
  doc['r:rH1'] = { pid: 'p1', ref: 'H1', asunto: 'h', origen: 'excel', carga: 'caPerdida', por: 'Erick' };
  doc['ca:caV'] = { t: T + 7200000, origen: 'excel', archivo: 'nuevo.xlsx', pids: ['p1'], nAgr: 1, nAct: 0, nCtos: 0, por: 'Erick' };
  doc['r:rV1'] = { pid: 'p1', ref: 'V1', asunto: 'v', origen: 'excel', carga: 'caV', por: 'Erick' };
  const V = M.gpCargasVista(M.gpDocDe(doc), [{ i: 'ODX', nombre: 'carpeta.xlsx', pid: 'p1', leido: { accion: 'importado', cuando: T + 3600000 + 40000, pid: 'p1', eTag: 'E1' } }]);
  const g = (f) => V.find(f) || {};
  ok(V.length === 5 && g(x => x.archivo === 'nuevo.xlsx').ids.join() === 'rV1' && g(x => x.guardada).legado === false && g(x => x.origen === 'excel' && x.legado && x.n === 5).ids.length === 5 && g(x => x.origen === 'excel' && x.legado && x.n === 2).t === T + 600000 &&
     g(x => x.origen === 'onedrive').archivo === 'carpeta.xlsx' && g(x => x.origen === 'onedrive').archivoId === 'ODX' && g(x => x.ids.includes('rH1')).n === 1 && !V.some(x => x.ids.some(i => doc['r:' + i].origen === 'manual')) &&
     V[0].archivo === 'nuevo.xlsx' && M.gpIdTiempo(id(T, 1)) === T,
     'en «Excel cargados»: las cargas guardadas y lo cargado antes, agrupado por como, quien y el momento (dos importaciones a 10 minutos son dos); lo de OneDrive con el nombre de su Excel; lo escrito a mano no');
}

(async () => {
  console.log('--- 2. En un navegador ---');
  const ANIN = 'AUTORIDAD NACIONAL DE INFRAESTRUCTURA', CSN = 'CONSORCIO SUPERVISOR NORTE', CDS = 'CONSTRUCTORA DEL SUR S.A.';
  const PSC = '40.101 Consultor de Servicios Profesionales Supervisión Hospital Modelo', ECC = '40.100 Contratista Principal Hospital Modelo';
  const filaDC = (cto, esPsc, tipo, n, asunto, fe, ve, de, deOrg, para, paraOrg, est) => [esPsc ? cto : '', esPsc ? '' : cto, tipo, n, asunto, M.gpFechaDC(fe), M.gpFechaDC(ve), de, deOrg, para, paraOrg, est || (ve < HOY ? 'Vencido' : 'Pendiente')];
  const R1 = [
    filaDC(PSC, 1, '(PSC) Comunicación del Agente del Empleador', 'ANIN1-PS-EACom-000101', 'HM - Observaciones al informe mensual', d(-48), d(-38), 'Rosa Díaz', ANIN, 'Ana Ríos', CSN),
    filaDC(PSC, 1, '(PSC) Comunicación del Consultor', 'CSN-PS-CCom-000102', 'HM - Remisión del informe mensual', d(-20), d(-6), 'Ana Ríos', CSN, 'Rosa Díaz', ANIN),
    filaDC(PSC, 1, '(PSC) Respuesta a Notificación de Alerta Temprana', 'CSN-PS-REWN-000104', 'HM - Respuesta a la alerta temprana 03', d(-5), d(5), 'Ana Ríos', CSN, 'Rosa Díaz', ANIN),
    filaDC(PSC, 1, '(PSC) Comunicación del Agente del Empleador', 'ANIN1-PS-EACom-000105', 'HM - Solicitud de corrección del cronograma', d(-3), d(7), 'Rosa Díaz', ANIN, 'Ana Ríos', CSN),
  ];
  // el segundo: la 000102 ya respondida en Aconex y una nueva (000107)
  const R2 = R1.map(f => (f[3] === 'CSN-PS-CCom-000102' ? f.slice(0, 11).concat(['Respondido']) : f)).concat([filaDC(PSC, 1, '(PSC) Comunicación del Agente del Empleador', 'ANIN1-PS-EACom-000107', 'HM - Pedido de planos de detalle', d(-1), d(9), 'Rosa Díaz', ANIN, 'Ana Ríos', CSN)]);
  const R3 = [filaDC(ECC, 0, '(ECC) Comunicación del Contratista', 'CDS-EC-CCom-000201', 'HM - Consulta sobre acabados de fachada', d(-12), d(2), 'Juan Pérez', CDS, 'Rosa Díaz', ANIN),
    filaDC(ECC, 0, '(ECC) Notificación de Evento Compensable', 'CDS-EC-NCE-000202', 'HM - Evento compensable por interferencias', d(-9), d(-1), 'Juan Pérez', CDS, 'Rosa Díaz', ANIN)];
  const libro = (filas) => { const wb = X.utils.book_new(); X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet([M.GP_DC_COLS.slice()].concat(filas)), 'DATA'); return X.write(wb, { type: 'buffer', bookType: 'xlsx' }); };
  const datos = fs.mkdtempSync(path.join(os.tmpdir(), 'v446-')), puerto = 47800 + Math.floor(Math.random() * 400);
  fs.mkdirSync(path.join(datos, 'portal-forma'), { recursive: true }); fs.mkdirSync(path.join(datos, 'gestion'), { recursive: true });
  fs.writeFileSync(path.join(datos, 'portal-proyectos.json'), JSON.stringify({ proyectos: [{ id: 'b.p1', nombre: '100022-HOSPITAL MODELO', hub: 'b.h', nube: 'ANIN' }] }));
  { const filas = []; for (let i = 0; i < 4; i++) filas.push({ nombre: 'DOC-' + i + '.pdf', ruta: 'Proyecto/Doc', estado: 'Aprobado', flujoId: '', fPrim: d(-40 + i) + 'T10:00:00Z', fUlt: d(-5) + 'T10:00:00Z', quien: 'X', p: 0 });
    fs.writeFileSync(path.join(datos, 'portal-forma', 'b.p1.json'), JSON.stringify({ DF: { filas, revs: [], proys: [{ id: 'b.p1', nombre: '100022-HOSPITAL MODELO', hub: 'b.h' }], conEstado: true }, incid: [], flujos: [], hoy: HOY, fecha: HOY + 'T08:00:00Z', quien: 'Erick', hub: 'b.h', archivos: 4, incidencias: 0, completitud: { completo: true } })); }
  // lo cargado antes de esta version (sin carga): 3 de un Excel de hace dos dias y uno escrito a mano
  const T0 = Date.now() - 2 * 86400000, idV = (k) => 'r' + T0.toString(36) + 'vvvv' + String(k).padStart(4, '0'), sem = {};
  for (let k = 0; k < 3; k++) sem['r:' + idV(k)] = { pid: 'b.p1', tipo: 'com', ref: 'VIEJO-00' + k, asunto: 'Correo viejo ' + k, de: 'Contratista', contrato: 'ECC', responde: 'ANIN', fecha: d(-30), vence: d(-20), origen: 'excel', por: 'Erick', cuando: T0, quien: 'Erick' };
  sem['r:rmanual1'] = { pid: 'b.p1', tipo: 'com', ref: 'MAN-1', asunto: 'Escrito a mano', de: 'ANIN', contrato: 'ECC', responde: 'Contratista', fecha: d(-10), origen: 'manual', por: 'Erick', cuando: T0, quien: 'Erick' };
  fs.writeFileSync(path.join(datos, 'gestion', 'gestion-portafolio.json'), JSON.stringify(sem));
  fs.writeFileSync(path.join(datos, 'REPORTE_COM_PSC_HM_1.xlsx'), libro(R1)); fs.writeFileSync(path.join(datos, 'REPORTE_COM_PSC_HM_2.xlsx'), libro(R2));
  const B_ECC = libro(R3);
  // Microsoft de mentira: una carpeta con una subcarpeta y el reporte ECC
  const MS = { tokens: new Set(), n: 1, rt: 'RT1' };
  const it = (id, name, extra) => Object.assign({ id, name, parentReference: { driveId: 'D1', id: 'P' }, webUrl: 'https://x.sharepoint.com/' + id, lastModifiedDateTime: HOY + 'T09:00:00Z', lastModifiedBy: { user: { displayName: 'Document Control' } } }, extra || {});
  const HIJOS = { FACX: [it('FHM', 'Hospital Modelo', { folder: { childCount: 1 } })], FHM: [it('XECC', 'REPORTE_COM_ECC_HM.xlsx', { file: {}, size: B_ECC.length, eTag: '"{XECC},1"' })] };
  const ms = http.createServer((q, r) => {
    const u = new URL(q.url, 'http://x'), envia = (s, j) => { r.writeHead(s, { 'Content-Type': 'application/json' }); r.end(JSON.stringify(j)); };
    let cuerpo = ''; q.on('data', c => { cuerpo += c; });
    q.on('end', () => {
      if (/\/oauth2\/v2\.0\/authorize$/.test(u.pathname)) { MS.redir = u.searchParams.get('redirect_uri'); r.writeHead(302, { Location: MS.redir + '?code=COD&state=' + encodeURIComponent(u.searchParams.get('state')) }); return r.end(); }
      if (/\/oauth2\/v2\.0\/token$/.test(u.pathname)) { const at = 'AT' + (MS.n++); MS.tokens.add(at); return envia(200, { access_token: at, refresh_token: MS.rt, expires_in: 3600 }); }
      if (!MS.tokens.has(String(q.headers.authorization || '').replace(/^Bearer /, ''))) return envia(401, { error: { message: 'no' } });
      let m;
      if (u.pathname === '/v1.0/me') return envia(200, { displayName: 'Erick', mail: 'erick@ejemplo.pe' });
      if ((m = /^\/v1\.0\/drives\/D1\/items\/([^/]+)(\/children|\/content)?$/.exec(u.pathname))) {
        const id = decodeURIComponent(m[1]);
        if (m[2] === '/children') return envia(200, { value: HIJOS[id] || [] });
        if (m[2] === '/content') { r.writeHead(200, { 'Content-Type': 'application/octet-stream' }); return r.end(B_ECC); }
        return envia(200, it(id, id === 'FACX' ? 'Aconex' : id, { folder: { childCount: 1 } }));
      }
      envia(404, { error: { message: 'ruta ' + u.pathname } });
    });
  });
  await new Promise(r => ms.listen(0, '127.0.0.1', r));
  const MSB = 'http://127.0.0.1:' + ms.address().port, BASE = 'http://127.0.0.1:' + puerto;
  const env = Object.assign({}, process.env, { PORT: String(puerto), DATOS_DIR: datos, HORA_CIERRE: '24', HORA_APERTURA: '0', ADMIN_USER: 'admin', ADMIN_PASS: 'clave-de-prueba', APS_API_BASE: 'http://127.0.0.1:1', PRUEBA_SESION: '1',
    SESSION_SECRET: 'secreto-de-sesion-de-prueba-v446', MS_CLIENT_ID: 'id', MS_CLIENT_SECRET: 'secreto', MS_LOGIN_BASE: MSB, MS_GRAPH_BASE: MSB + '/v1.0', MS_REDIRECT_URI: BASE + '/api/onedrive/vuelta' });
  delete env.GH_TOKEN; delete env.GH_REPO; delete env.VISOR_ACCESO;
  const envoltorio = path.join(process.cwd(), '_srv-prueba-v446.js');
  fs.writeFileSync(envoltorio, srv.replace("const API_BASE = 'https://developer.api.autodesk.com';", "const API_BASE = process.env.APS_API_BASE || 'https://developer.api.autodesk.com';"));
  const pr = cp.spawn(process.execPath, [envoltorio], { env, cwd: process.cwd() }); let log = ''; pr.stdout.on('data', t => { log += t; }); pr.stderr.on('data', t => { log += t; });
  const pide = (r) => new Promise((resv) => { const q = http.request({ host: '127.0.0.1', port: puerto, path: r, timeout: 4000 }, (x) => { x.resume(); x.on('end', () => resv(x.statusCode)); }); q.on('error', () => resv(0)); q.on('timeout', () => { q.destroy(); resv(0); }); q.end(); });
  let listo = false; for (let i = 0; i < 80 && !listo; i++) { await new Promise(r => setTimeout(r, 500)); listo = (await pide('/acceso')) === 200; }
  ok(listo, 'el servidor arranca');
  fs.writeFileSync(path.join(datos, 'conf.json'), JSON.stringify({ B: BASE, SAL: SALIDA, DIR: datos }));
  fs.writeFileSync(path.join(datos, 'v.py'), String.raw`from playwright.sync_api import sync_playwright
import json,sys,os
C=json.load(open(sys.argv[1])); B=C["B"]; SAL=C["SAL"]; DIR=C["DIR"]
R={"err":[]}
def esp(pg, js, t=20000): pg.wait_for_function(js, timeout=t)
TAB="(()=>{const t=[...document.querySelectorAll('#gpCuerpo table.gpT')].pop(); if(!t) return []; return [...t.querySelectorAll('tr')].slice(1).map(r=>[...r.children].map(c=>c.innerText.replace(/\\s+/g,' ').trim())).filter(f=>f.length>3)})()"
VENT="(()=>{const w=document.getElementById('gpCargasVent'); if(!w) return null; const t=w.querySelector('table.gpT'); return t?[...t.querySelectorAll('tr')].slice(1).map(r=>({c:[...r.children].map(c=>c.innerText.replace(/\\s+/g,' ').trim()), q:(r.querySelector('[data-gpcq^=\"quita|\"]')||{}).getAttribute?r.querySelector('[data-gpcq^=\"quita|\"]').getAttribute('data-gpcq'):'', v:(r.querySelector('[data-gpcq^=\"ver|\"]')||{}).getAttribute?r.querySelector('[data-gpcq^=\"ver|\"]').getAttribute('data-gpcq'):''})):[]})()"
REG="Object.fromEntries(Object.entries(GP.doc).filter(([k])=>/^r:/.test(k)).map(([k,v])=>[v.ref,{estadoAconex:v.estadoAconex||'',respondido:v.respondido||'',notas:v.notas||'',carga:v.carga||'',origen:v.origen}]))"
def fila(rows, texto): return next((r for r in rows if any(texto in c for c in r["c"])), None)
def importa(pg, nombre):
  with pg.expect_file_chooser() as fc:
    pg.click("[data-gpa='regImporta']")
  fc.value.set_files(os.path.join(DIR, nombre)); pg.wait_for_selector(".gpModal #gpImpCnt", timeout=15000); pg.wait_for_timeout(300)
  sub=pg.inner_text(".gpModal .gpCab .gpSub")
  pg.click(".gpModal .gpMp .gpPrim"); esp(pg, "!document.querySelector('.gpModal')", 30000); pg.wait_for_timeout(500)
  return {"sub":sub, "aviso":pg.evaluate("(document.getElementById('gpAvisoV')||{}).innerText||''")}
def quita_confirma(pg):
  pg.wait_for_selector("#gpCargaQuita", timeout=5000); pg.wait_for_timeout(200)
  txt=pg.inner_text("#gpCargaQuita .gpMc"); clase=pg.get_attribute("#gpCargaQuita .gpMp .gpPrim","class")
  pg.click("#gpCargaQuita .gpMp .gpPrim"); esp(pg, "!document.getElementById('gpCargaQuita')", 20000); pg.wait_for_timeout(500)
  return {"txt":txt, "clase":clase, "aviso":pg.evaluate("(document.getElementById('gpAvisoV')||{}).innerText||''")}
with sync_playwright() as p:
  b=p.chromium.launch()
  ctx=b.new_context(viewport={"width":1600,"height":1000})
  ctx.request.post(B+"/api/acceso/admin", data={"usuario":"admin","clave":"clave-de-prueba"})
  ctx.request.post(B+"/api/__prueba/sesion-autodesk", data={"token":"tk-a","nombre":"Erick","portal":True})
  pg=ctx.new_page(); pg.on("pageerror", lambda x: R["err"].append(str(x)[:300]))
  pg.goto(B+"/portal.html")
  esp(pg, "typeof gpAbre==='function' && PO.rolLeido===true && PO.portCarga && PO.portCarga.hechos===1", 60000)
  pg.click("#pGestion"); pg.wait_for_selector("#gpVentana table.gpT", timeout=30000)
  pg.click("[data-gpt='registro']"); pg.wait_for_timeout(300); pg.evaluate("GP.reg.verRep='todo'; gpPinta()")   # (v1.452: todo el registro, como antes)
  R["boton"]=pg.evaluate("(()=>{const b=document.querySelector('#gpCuerpo .gpBar [data-gpa=\"regCargas\"]'); const i=document.querySelector('#gpCuerpo .gpBar [data-gpa=\"regImporta\"]'); return b?{t:b.innerText, despues: !!(i && (i.compareDocumentPosition(b) & 4))}:null})()")
  R["i1"]=importa(pg, "REPORTE_COM_PSC_HM_1.xlsx")
  R["antes2"]=pg.evaluate(REG)
  R["i2"]=importa(pg, "REPORTE_COM_PSC_HM_2.xlsx")
  R["tras2"]=pg.evaluate(REG)
  # «Excel cargados»
  pg.click("[data-gpa='regCargas']"); pg.wait_for_selector("#gpCargasVent table.gpT", timeout=5000); pg.wait_for_timeout(300)
  R["v0"]=pg.evaluate(VENT)
  w=pg.evaluate("(()=>{const w=document.getElementById('gpCargasVent'); const r=w.getBoundingClientRect(); return {resize:getComputedStyle(w).resize, x:r.left, y:r.top}})()")
  cab=pg.locator("#gpCargasVent .gpCab b").bounding_box()
  pg.mouse.move(cab["x"]+20, cab["y"]+8); pg.mouse.down(); pg.mouse.move(cab["x"]-140, cab["y"]+70, steps=6); pg.mouse.up(); pg.wait_for_timeout(200)
  w2=pg.evaluate("(()=>{const r=document.getElementById('gpCargasVent').getBoundingClientRect(); return {x:r.left, y:r.top}})()")
  R["mueve"]={"resize":w["resize"], "dx":w2["x"]-w["x"], "dy":w2["y"]-w["y"]}
  try:
    pg.locator("#gpCargasVent").screenshot(path=SAL+"/v1.446-excel-cargados.png")
  except Exception as e:
    R["cap"]=str(e)
  # «Ver en la tabla» del primero
  f1=fila(R["v0"], "REPORTE_COM_PSC_HM_1.xlsx")
  pg.click("#gpCargasVent [data-gpcq='"+f1["v"]+"']"); pg.wait_for_timeout(400)
  R["ver1"]={"tab":pg.evaluate(TAB), "chip":pg.evaluate("(document.querySelector('#gpCuerpo .gpCargaSel')||{}).innerText||''"), "vent":pg.evaluate("!!document.getElementById('gpCargasVent')")}
  pg.click("[data-gpa='regCargaTodo']"); pg.wait_for_timeout(300)
  R["todo"]=len(pg.evaluate(TAB))
  # quitar el segundo desde la ventana
  pg.click("[data-gpa='regCargas']"); pg.wait_for_selector("#gpCargasVent table.gpT", timeout=5000); pg.wait_for_timeout(200)
  f2=fila(pg.evaluate(VENT), "REPORTE_COM_PSC_HM_2.xlsx")
  pg.click("#gpCargasVent [data-gpcq='"+f2["q"]+"']")
  R["q2"]=quita_confirma(pg)
  R["v1"]=pg.evaluate(VENT); R["tras_q2"]=pg.evaluate(REG); R["tab_q2"]=len(pg.evaluate(TAB))
  pg.select_option("#gpCargasVent [data-gpcv='ver']", "quitadas"); pg.wait_for_timeout(200)
  R["vq"]=pg.evaluate(VENT)
  pg.click("#gpCargasVent [data-gpm='x']"); pg.wait_for_timeout(200)
  # el formulario dice de que Excel vino
  ref101=[k for k,v in pg.evaluate("Object.fromEntries(Object.entries(GP.doc).filter(([k])=>/^r:/.test(k)).map(([k,v])=>[k.slice(2),v.ref]))").items() if v=='ANIN1-PS-EACom-000101'][0]
  pg.click("[data-gpa='regEdita|"+ref101+"']"); pg.wait_for_selector(".gpModal #gpF_ref", timeout=5000)
  R["form"]=pg.evaluate("[...document.querySelectorAll('.gpModal .gpHint')].map(x=>x.innerText).join(' / ')")
  pg.click(".gpModal [data-gpm='x']"); pg.wait_for_timeout(200)
  # quitar el primero desde el filtro «Ver en la tabla»
  pg.click("[data-gpa='regCargas']"); pg.wait_for_selector("#gpCargasVent table.gpT", timeout=5000); pg.wait_for_timeout(200)
  f1=fila(pg.evaluate(VENT), "REPORTE_COM_PSC_HM_1.xlsx")
  pg.click("#gpCargasVent [data-gpcq='"+f1["v"]+"']"); pg.wait_for_timeout(300)
  pg.click("#gpCuerpo .gpCargaSel [data-gpa='regCargaQuita']")
  R["q1"]=quita_confirma(pg)
  R["tras_q1"]=pg.evaluate(REG); R["chip_q1"]=pg.evaluate("!!document.querySelector('#gpCuerpo .gpCargaSel')")
  # lo cargado antes (sin carga)
  pg.click("[data-gpa='regCargas']"); pg.wait_for_selector("#gpCargasVent table.gpT", timeout=5000); pg.wait_for_timeout(200)
  R["v2"]=pg.evaluate(VENT)
  fl=next((r for r in R["v2"] if "antes" in r["q"]), None)
  R["legadoTxt"]=fl["c"] if fl else None
  if fl:
    pg.click("#gpCargasVent [data-gpcq='"+fl["q"]+"']"); R["ql"]=quita_confirma(pg)
  R["tras_ql"]=pg.evaluate(REG)
  pg.click("#gpCargasVent [data-gpm='x']") if pg.query_selector("#gpCargasVent [data-gpm='x']") else None
  # la carpeta de OneDrive: conectar, elegir, importar y quitar desde «Carpeta de OneDrive»
  ctx.request.get(B+"/api/onedrive/conectar")
  ctx.request.post(B+"/api/onedrive/carpeta", data={"d":"D1","i":"FACX"})
  pg.evaluate("gpOdTrasConectar()"); esp(pg, "GP.od.cont && GP.od.cont.nuevos===1", 15000); pg.wait_for_timeout(300)
  pg.click(".gpOdAv [data-gpa='odRevisa']"); pg.wait_for_selector(".gpModal #gpImpCnt", timeout=20000); pg.wait_for_timeout(300)
  pg.click(".gpModal .gpMp .gpPrim"); esp(pg, "!document.querySelector('.gpModal')", 30000); pg.wait_for_timeout(600)
  R["od1"]={"reg":pg.evaluate(REG), "cargas":pg.evaluate("Object.values(GP.doc).filter(v=>v&&v.origen==='onedrive'&&v.archivoId).map(v=>v.archivo+'|'+v.archivoId+'|'+v.carpeta)")}
  pg.click(".gpBar [data-gpa='odVer']"); pg.wait_for_selector("#gpOdVent", timeout=10000); pg.wait_for_timeout(300)
  R["odBoton"]=pg.evaluate("(()=>{const b=document.querySelector('#gpOdVent [data-gpodq]'); return b?b.innerText:''})()")
  pg.click("#gpOdVent [data-gpodq]")
  R["qod"]=quita_confirma(pg)
  R["odTras"]={"reg":pg.evaluate(REG), "cont":ctx.request.get(B+"/api/onedrive/contenido").json(), "fila":pg.evaluate("(()=>{const w=document.getElementById('gpOdVent'); return w?w.innerText:''})()"), "banner":pg.evaluate("!!document.querySelector('.gpOdAv')")}
  R["srv"]=ctx.request.get(B+"/api/gestion").json().get("doc",{})
  b.close()
print(json.dumps(R))
`);
  const salida = await new Promise((resv) => { const pp = cp.spawn('python3', [path.join(datos, 'v.py'), path.join(datos, 'conf.json')]); let so = '', se = ''; pp.stdout.on('data', t => { so += t; }); pp.stderr.on('data', t => { se += t; }); pp.on('close', () => resv({ so, se })); });
  let B = null; try { B = JSON.parse(salida.so.trim().split('\n').pop()); } catch (e) { B = null; }
  pr.kill(); ms.close(); try { fs.unlinkSync(envoltorio); } catch (e) {}
  if (B && process.env.V446_DEPURA) fs.writeFileSync(process.env.V446_DEPURA, JSON.stringify(B, null, 1));
  if (!B) { ok(false, 'el portal se abrio en el navegador'); console.log(salida.se.slice(-3000), log.slice(-1500)); }
  else {
    ok(!B.err.length, 'sin errores de JavaScript' + (B.err.length ? ': ' + B.err.join(' | ') : ''));
    ok(B.boton && B.boton.t === 'Excel cargados' && B.boton.despues, '«Excel cargados» en la barra del registro, junto a «Importar Excel de Aconex»');
    const a2 = B.antes2, t2 = B.tras2;
    ok(Object.keys(a2).filter(k => /^ANIN1|^CSN/.test(k)).length === 4 && a2['CSN-PS-CCom-000102'].carga && /quítalo en «Excel cargados»/.test(B.i2.aviso) &&
       t2['ANIN1-PS-EACom-000107'] && t2['ANIN1-PS-EACom-000107'].carga && t2['ANIN1-PS-EACom-000107'].carga !== a2['CSN-PS-CCom-000102'].carga && t2['CSN-PS-CCom-000102'].estadoAconex === 'Respondido' && /ya registradas se actualizan/.test(B.i2.sub),
       'importar dos Excel: el primero agrega 4; el segundo agrega 1 y actualiza la 000102 (Respondido en Aconex); cada registro nuevo sabe de que Excel vino; el aviso dice donde quitarlo');
    const v0 = B.v0 || [], c1 = v0.find(r => r.c[1].includes('REPORTE_COM_PSC_HM_1.xlsx')), c2 = v0.find(r => r.c[1].includes('REPORTE_COM_PSC_HM_2.xlsx')), cl = v0.find(r => /antes/.test(r.q));
    ok(v0.length === 3 && c2 === v0[0] && c1 && c1.c[2] === 'Excel suelto' && c1.c[3] === '100022-HOSPITAL MODELO' && c1.c[4] === '4' && c1.c[5] === '0' && c2.c[4] === '1' && Number(c2.c[5]) >= 1 && /En el registro/.test(c1.c[7]) &&
       cl && cl.c[4] === '3' && /sin nombre/.test(cl.c[1]) && /cargado antes de esta función/.test(cl.c[7]) && !v0.some(r => /MAN-1/.test(r.c.join(' '))),
       '«Excel cargados»: los dos Excel (el mas nuevo arriba, cuantas agrego y actualizo, de que proyecto, por quien) y lo cargado antes (3, sin nombre); lo escrito a mano no aparece');
    ok(B.mueve.resize === 'both' && B.mueve.dx < -100 && B.mueve.dy > 40, '   la ventana se mueve por su cabecera y cambia de tamaño (esquina)');
    ok(B.ver1.tab.length === 4 && B.ver1.tab.every(f => /^ANIN1|^CSN/.test(f[3])) && /Solo lo que agregó «REPORTE_COM_PSC_HM_1\.xlsx» \(4\)/.test(B.ver1.chip) && /Quitar del registro/.test(B.ver1.chip) && !B.ver1.vent && B.todo === 9,
       '«Ver en la tabla»: el registro solo con lo que agrego ese Excel (4), con «Quitar del registro» y «Ver todo» (vuelven las 9)');
    const q2 = B.q2, r2 = B.tras_q2;
    ok(/Se quitan 1 comunicación/.test(q2.txt) && /vuelven a como estaban/.test(q2.txt) && /gpQuita/.test(q2.clase) && !r2['ANIN1-PS-EACom-000107'] && r2['CSN-PS-CCom-000102'] &&
       r2['CSN-PS-CCom-000102'].estadoAconex === a2['CSN-PS-CCom-000102'].estadoAconex && r2['CSN-PS-CCom-000102'].respondido === a2['CSN-PS-CCom-000102'].respondido && r2['CSN-PS-CCom-000102'].notas === a2['CSN-PS-CCom-000102'].notas &&
       B.tab_q2 === 8 && /Se quitó «REPORTE_COM_PSC_HM_2\.xlsx» del registro: 1 comunicación\(es\) quitada\(s\) y 1 registro\(s\) devuelto\(s\) a como estaban/.test(q2.aviso),
       'quitar el segundo (con confirmacion, boton rojo): sale la 000107 y la 000102 vuelve a como estaba (' + (a2['CSN-PS-CCom-000102'] || {}).estadoAconex + ', su respuesta y sus notas)');
    ok((B.v1 || []).length === 2 && (B.vq || []).length === 1 && /Quitado/.test(B.vq[0].c[7]) && /1 quitada/.test(B.vq[0].c[7]) && !B.vq[0].q, '   la ventana se actualiza: quedan 2 en el registro; en «Quitados», el segundo con lo que se hizo y sin boton');
    ok(/Excel: «REPORTE_COM_PSC_HM_1\.xlsx», cargado el \d\d\/\d\d\/\d{4} \d\d:\d\d/.test(B.form) && /Origen: Excel de Aconex/.test(B.form), 'el formulario de un registro dice de que Excel vino y cuando');
    ok(/Se quitan 4 comunicación/.test(B.q1.txt) && !Object.keys(B.tras_q1).some(k => /^ANIN1|^CSN/.test(k)) && !B.chip_q1 && B.tras_q1['MAN-1'], 'quitar el primero desde el filtro «Ver en la tabla»: salen sus 4 y el filtro se suelta');
    ok(B.legadoTxt && B.ql && /Se cargó antes de esta función/.test(B.ql.txt) && Object.keys(B.tras_ql).filter(k => /^VIEJO/.test(k)).length === 0 && B.tras_ql['MAN-1'] && Object.keys(B.tras_ql).length === 1,
       'quitar lo cargado antes de esta funcion: salen sus 3; lo escrito a mano queda');
    const odR = B.od1.reg;
    ok(odR['CDS-EC-CCom-000201'] && odR['CDS-EC-CCom-000201'].origen === 'onedrive' && odR['CDS-EC-CCom-000201'].carga && B.od1.cargas.join() === 'REPORTE_COM_ECC_HM.xlsx|XECC|Hospital Modelo', 'importar de la carpeta de OneDrive: la carga con el Excel, su id y su subcarpeta');
    const arch = ((((B.odTras.cont || {}).subcarpetas || [])[0] || {}).archivos || [])[0] || {};
    ok(B.odBoton === 'Quitar del registro' && /Se quitan 2 comunicación/.test(B.qod.txt) && /quitado del registro/.test(B.qod.txt) && !B.odTras.reg['CDS-EC-CCom-000201'] && !B.odTras.reg['CDS-EC-NCE-000202'] &&
       arch.estado === 'leido' && arch.leido && arch.leido.accion === 'quitado' && B.odTras.cont.nuevos === 0 && !B.odTras.banner && /importado y quitado del registro/.test(B.odTras.fila) && /Volver a importar/.test(B.odTras.fila),
       '«Carpeta de OneDrive» → «Quitar del registro»: salen sus 2; el Excel queda «importado y quitado del registro» (no vuelve a avisar; «Volver a importar» sigue)');
    const ca = Object.entries(B.srv).filter(([k]) => /^ca:/.test(k)).map(([, v]) => v);
    ok(ca.length === 4 && ca.every(v => v.quitada) && ca.every(v => !('agregados' in v)) && ca.some(v => v.legado), 'en el servidor quedan las 4 cargas como quitadas (las del navegador, livianas)');
    ok(!B.cap && fs.existsSync(path.join(SALIDA, 'v1.446-excel-cargados.png')), 'captura: v1.446-excel-cargados.png');
  }
  fs.rmSync(datos, { recursive: true, force: true });
  if (fallos) { console.log('\n== ' + fallos + ' FALLOS =='); process.exit(1); }
  console.log('\n== v1.446 EN ORDEN ==');
})().catch(e => { console.log('FALLO (excepcion): ' + (e && e.stack || e)); process.exit(1); });
