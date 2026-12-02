/*
 * BATERIA v1.455 — LA SUPERVISION DEL REPORTE DEL DOCUMENT CONTROL: SE LEEN TODAS SUS HOJAS («DATA CONT» Y «Super»), UNA COMUNICACION PUEDE IR EN
 * LOS DOS CONTRATOS, EL RESUMEN Y EL EXCEL COMO LOS DEL DOCUMENT CONTROL (CON «SUPERVISION»); «TIPO DE PROYECTO» EN VEZ DE «UNIDAD FUNCIONAL».
 *
 * Erick (9/11/2026): «el excel contiene información del contratista y supervisión, sin embargo, el portal de proyectos no me da nada de la
 * supervisión … mi DC ha elaborado esos cuadros para reportar y hay información de la supervisión»; «ya no existen las unidades funcionales,
 * ahora solo es salud, soluciones integrales, etc.». Se prueba (proyecto, comunicaciones, personas y numeros inventados):
 *   1. lo puro: el lector lee todas las hojas con comunicaciones (no las ocultas ni el resumen) y junta la que esta en dos; la comunicacion con
 *      los dos contratos (ECC y PSC); el reporte con las que van en los dos; el resumen y el Excel del document control (DATA CONT, Super y
 *      la tabla SUPERVISION); lo importado antes se vuelve a leer; el servidor guarda el otro contrato; el tablero dice «tipo de proyecto»;
 *   2. en un navegador, con el servidor real: importar el reporte (las dos hojas; la que ya estaba solo con el contratista queda tambien en
 *      la supervision), «Por contrato», el resumen con «Supervisión» (y su clic), el Excel y el tablero con la supervision; sin errores.
 */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process'), http = require('http'), vm = require('vm');
let fallos = 0;
const ok = (c, m) => { if (c) console.log('  OK  ' + m); else { console.log('FALLO ' + m); fallos++; } };
const gp = fs.readFileSync('public/js/gestion-portafolio.js', 'utf8'), html = fs.readFileSync('public/portal.html', 'utf8');
const SALIDA = fs.existsSync('/mnt/user-data/outputs') ? '/mnt/user-data/outputs' : os.tmpdir();
global.poBarras = () => ''; global.poCab = (t) => '<h2><span>' + t + '</span></h2>'; global.poDona = (m, t) => '<div class="caja">' + t + '</div>';
vm.runInThisContext(require('./reporte-forma').fuentesComunes(['PORTADA_CAT', 'PORTADA_GLIFO', 'portadaTitulo', 'portadaCategoria', 'portadaNombre']));
const M = require('./public/js/gestion-portafolio.js'), GS = require('./gestion-servidor.js'), X = require('./public/vendor/xlsx.full.min.js');

// el reporte del document control de mentira: la hoja del contratista, la de la supervision, el resumen y una hoja oculta
const CAB = M.GP_DC_COLS.slice(), ECCn = '40.100 Contratista Principal Salud Hospital Modelo', PSCn = '50.300 Consultor de Servicios Profesionales Supervisión Salud Hospital Modelo';
const ANIN = 'AUTORIDAD NACIONAL DE INFRAESTRUCTURA', CDS = 'CONSTRUCTORA DEL SUR S.A.', SUP = 'SUPERVISORA DEL NORTE S.A.', CAS = 'CONSULTORA ANDINA S.A.C.';
const PSC2n = '60.500 Consultor de Servicios Profesionales Diseño Centro de Salud Norte';
const fila = (psc, ecc, tipo, ref, para, est) => [psc ? PSCn : '', ecc ? ECCn : '', tipo, ref, 'DEO - HOSPITAL MODELO - Consulta ' + ref.slice(-3), '07-nov-2026', '08-nov-2026', 'Ana Ríos', ANIN, 'Luis Mora', para, est];
const R1 = fila(false, true, '(ECC) Comunicación del Contratista', 'HM-EC-CCom-000101', ANIN, 'Pendiente'), R2 = fila(true, true, 'Retroalimentación', 'ANIN-FB-000102', ANIN, 'Vencido');
const R3 = fila(true, true, 'Retroalimentación', 'ANIN-FB-000103', CDS, 'Pendiente'), R4 = fila(false, true, '(ECC) Solicitud de Extensión al Plazo de Respuesta', 'HM-EC-EXT-000104', ANIN, 'Vencido');
const S1 = fila(true, false, '(PSC) Comunicación del Agente del Empleador', 'ANIN-PS-SMC-000105', SUP, 'Vencido'), S2 = fila(true, false, '(PSC) Comunicación del Agente del Empleador', 'ANIN-PS-SMC-000106', ANIN, 'Pendiente');
const libro = () => {
  const wb = X.utils.book_new();
  X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet([CAB, R1, R2, R3, R4]), 'DATA CONT');
  X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet([CAB, R2, R3, S1, S2]), 'Super');
  X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet([[], ['', 'POR ORGANIZACIÓN', 'Etiquetas de columna'], ['', 'Etiquetas de fila', 'Pendiente', 'Vencido', 'Total general']]), 'RESUMEN');
  X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet([CAB, fila(false, true, '(ECC) Comunicación del Contratista', 'HM-EC-CCom-000999', ANIN, 'Pendiente')]), 'No va');
  wb.Workbook = { Sheets: [{ Hidden: 0 }, { Hidden: 0 }, { Hidden: 0 }, { Hidden: 1 }] };
  return X.write(wb, { type: 'buffer', bookType: 'xlsx' });
};
const NOMBRE = 'REPORTE_COM_HOSPITAL_MODELO-12112026.xlsx';

console.log('--- 0. Donde esta cada cosa ---');
ok(gp.includes('function gpLeeLibro(XL, datos, nombre) {') && gp.includes("const GP_DC_SUPER = ['org', 'SUPERVISION', 10, 'gp-pvs'];") && gp.includes("seg('uf', 'Tipo de proyecto', GP_DASH_UF") && gp.includes('>Tipo de proyecto y prioridad</button>'),
   'el lector, la tabla «Supervisión» del resumen y, en el «Dashboard DEO», el filtro «Tipo de proyecto» y el botón «Tipo de proyecto y prioridad»');
ok(/js\/gestion-portafolio\.js\?v=545/.test(html), 'token de cache 545');

console.log('--- 1. Lo puro ---');
const L = M.gpLeeLibro(X, new Uint8Array(libro()), NOMBRE);
{
  const refs = L.filas.map(f => f.ref).join();
  ok(L.filas.length === 6 && refs === 'HM-EC-CCom-000101,ANIN-FB-000102,ANIN-FB-000103,HM-EC-EXT-000104,ANIN-PS-SMC-000105,ANIN-PS-SMC-000106' && /Hojas «DATA CONT» \(4\) y «Super» \(4\): 6 comunicaciones \(2 en las dos: van en los dos contratos\)/.test(L.info) &&
     L.hojas.map(h => h.nombre).join() === 'DATA CONT,Super' && L.filas.every(f => f.reporte === '2026-11-12'),
     'el lector lee las dos hojas con comunicaciones («DATA CONT» y «Super»), no el resumen ni la hoja oculta, y junta las que están en las dos (6 comunicaciones, 2 en las dos)');
}
const pid = 'b.p1', cands = M.gpCandidatosCrudos(L.filas, pid, M.gpDocDe({}), new Set(), 'excel'), cd = (r) => cands.find(x => x.ref === r) || {};
ok(cd('ANIN-FB-000102').contrato === 'ECC' && cd('ANIN-FB-000102').cto2 === 'PSC' && cd('ANIN-FB-000102').ctoNombre === ECCn && cd('ANIN-FB-000102').cto2Nombre === PSCn &&
   cd('HM-EC-CCom-000101').cto2 === '' && cd('ANIN-PS-SMC-000105').contrato === 'PSC' && cd('ANIN-PS-SMC-000105').ctoNombre === PSCn && cd('ANIN-PS-SMC-000105').cto2 === '',
   'la retroalimentación con los dos contratos va en el del contratista (ECC) y también en el de la supervisión (PSC), cada uno con su nombre; la de la supervisión, en el PSC');
{
  const reps = [...M.gpReportesDeFilas(L.filas, cands, { fecha: '2026-11-12' }, '2026-11-12').values()][0];
  const g = (c) => reps.g.filter(x => x[4] === c).reduce((n, x) => n + x[3].length, 0);
  ok(reps && reps.fecha === '2026-11-12' && g('AMBOS') === 2 && g('ECC') === 2 && g('PSC') === 2, 'el reporte de ese Excel: 2 en los dos contratos («AMBOS»), 2 del contratista y 2 de la supervisión');
  const EV = { cols: [{ items: new Map(reps.g.flatMap(x => x[3].map(r => [pid + '|' + M.gpNorm(r), { e: x[1], t: x[2], c: x[4] }]))) }] };
  const n = (cto) => { const S = M.gpEvSeries(EV, 'todo', 'estado', cto); let k = 0; for (const it of EV.cols[0].items.values()) if (S.pasa(it)) k++; return k; };
  ok(n('') === 6 && n('ECC') === 4 && n('PSC') === 4, '   en la evolución, el contrato elegido cuenta también las que van en los dos (ECC: 4, PSC: 4)');
}
{
  const doc = {}; cands.forEach((x, i) => { const it = Object.assign({}, x); for (const k of ['sel', 'dup', 'reg', 'remitente', 'respuesta', 'cierra', 'contractual', 'abierto', 'entra', 'clase']) delete it[k]; doc['r:x' + i] = it; });
  const D = M.gpDocDe(doc), Xc = M.gpDcContexto(D.registro, D.proys);
  const z = D.registro.map(r => { const k = M.gpReloj(r, D.cfg, {}, '2026-11-12'), dc = M.gpFilaDC(r, k, Xc, 'P', '2026-11-12'); dc[11] = L.filas.find(f => f.ref === r.ref).estadoAconex; return { r, k, dc, nec: [], ctos: M.gpCtosDe(r, k) }; });
  const zr = (ref) => z.find(x => x.r.ref === ref);
  ok(zr('ANIN-FB-000102').ctos.join() === 'ECC,PSC' && zr('ANIN-FB-000102').dc[0] === PSCn && zr('ANIN-FB-000102').dc[1] === ECCn && zr('ANIN-PS-SMC-000105').dc[0] === PSCn && zr('ANIN-PS-SMC-000105').dc[1] === '' &&
     M.gpDcMixto(z) && !M.gpDcMixto(z.filter(x => x.r.contrato === 'ECC' && !x.r.cto2)),
     'en el formato del document control, la que va en los dos contratos lleva los dos («(PSC) Contrato» y «(ECC) Contrato»); con las dos clases de comunicaciones el resumen va «mixto»');
  const wb = M.gpLibroDC(X, z, ['nota']), hoja = (n) => X.utils.sheet_to_json(wb.Sheets[n], { header: 1 }), R = hoja('RESUMEN');
  const tabla = (tit) => { const i = R.findIndex(f => f[0] === tit); if (i < 0) return null; const cols = R[i + 1]; const out = {}; for (let j = i + 2; j < R.length && R[j][0] !== 'Total general'; j++) out[R[j][0]] = R[j].slice(1, cols.length).join('/'); const t = R.slice(i + 2).find(f => f[0] === 'Total general'); return { cols: cols.slice(1).join('/'), filas: out, total: t ? t.slice(1, cols.length).join('/') : '' }; };
  const org = tabla('POR ORGANIZACIÓN'), sup = tabla('SUPERVISION');
  ok(wb.SheetNames.join() === 'DATA CONT,Super,RESUMEN,RELOJ NEC' && hoja('DATA CONT').length === 5 && hoja('Super').length === 5 && hoja('DATA CONT')[0].join('|') === CAB.join('|') &&
     org && org.total === '2/2/4' && org.filas[ANIN] === '1/2/3' && sup && sup.cols === 'Pendiente/Vencido/Total general' && sup.total === '2/2/4' && sup.filas[ANIN] === '1/1/2' && sup.filas[SUP] === '/1/1' && sup.filas[CDS] === '1//1',
     'el Excel como el del document control: «DATA CONT» (las 4 del contratista) y «Super» (las 4 de la supervisión), y en el RESUMEN las tres tablas del contratista y «SUPERVISION» (por «Para organización»)');
  // un proyecto que solo tiene PSC (el consultor que diseña): su PSC es el contrato principal (va en «DATA CONT» y en las tres tablas, no en la supervision)
  const pe = M.gpDcPidsEcc([{ pid: 'b.p1', contrato: 'ECC' }, { pid: 'b.p1', contrato: 'PSC' }, { pid: 'b.p2', contrato: 'PSC' }, { pid: 'b.p3', contrato: 'PSC', cto2: 'ECC' }]), L1 = (c, p) => JSON.stringify(M.gpDcLado(c, p, pe));
  ok([...pe].sort().join() === 'b.p1,b.p3' && L1(['PSC'], 'b.p1') === '{"c":false,"s":true}' && L1(['PSC'], 'b.p2') === '{"c":true,"s":false}' && L1(['ECC', 'PSC'], 'b.p1') === '{"c":true,"s":true}' && L1(['ECC'], 'b.p1') === '{"c":true,"s":false}' &&
     JSON.stringify(M.gpDcLado(['PSC'], 'b.p2', null)) === '{"c":false,"s":true}',
     'el lado de cada comunicación: en un proyecto con contratista (ECC), el PSC es la supervisión; en uno que solo tiene PSC (el consultor que diseña), ese PSC es el contrato principal');
  { const zz = z.map(x => Object.assign({}, x, { lado: M.gpDcLado(x.ctos, 'b.p1', pe) })).concat([Object.assign({}, z.find(x => x.r.ref === 'ANIN-PS-SMC-000106'), { lado: M.gpDcLado(['PSC'], 'b.p2', pe) })]);
    const w = M.gpLibroDC(X, zz, []), n = (h) => X.utils.sheet_to_json(w.Sheets[h], { header: 1 }).length - 1;
    ok(w.SheetNames.join() === 'DATA CONT,Super,RESUMEN,RELOJ NEC' && n('DATA CONT') === 5 && n('Super') === 4, '   en el Excel: la del proyecto que solo tiene PSC va en «DATA CONT» (5), no en «Super» (4)'); }
  const wb1 = M.gpLibroDC(X, z.filter(x => !x.ctos.includes('PSC')), []);
  ok(wb1.SheetNames.join() === 'DATA,RESUMEN,RELOJ NEC' && !X.utils.sheet_to_json(wb1.Sheets.RESUMEN, { header: 1 }).some(f => f[0] === 'SUPERVISION'), '   con un solo contrato, como antes: «DATA» y las tres tablas');
  // el Dashboard DEO con un proyecto que solo tiene PSC (el consultor que diseña): sus vencidas son del «Contratista Principal», no del «Supervisor NEC»
  const q = (ref, para, vence) => ({ pid: 'b.p2', tipo: 'com', ref, asunto: 'Consulta ' + ref.slice(-3), de: 'ANIN', contrato: 'PSC', responde: 'ANIN', fecha: '2026-11-07', vence, origen: 'excel', aconexTipo: '(PSC) Comunicación del Consultor', paraOrg: para });
  const D2 = M.gpDocDe(Object.assign({}, doc, { 'r:q1': q('CSN-PS-CCom-000201', 'CONSULTORA ANDINA S.A.C.', '2026-11-08'), 'r:q2': q('CSN-PS-CCom-000202', ANIN, '2026-12-12') }));
  const Vd = M.gpDashDatos({ D: D2, hoy: '2026-11-12', lista: [{ pid: 'b.p1', nombre: '100088-HOSPITAL MODELO' }, { pid: 'b.p2', nombre: '600099-CENTRO DE SALUD NORTE' }] }, { f: { es: ['Vencido'] }, col: 'todo' }, '');
  const v2 = Vd.vis.filter(x => x.pid === 'b.p2'), v1s = Vd.vis.filter(x => x.pid === 'b.p1' && x.cto === 'PSC');
  ok(v2.length === 1 && v2[0].ct === 'Contratista Principal' && v2[0].or === 'CONTRATISTA PRINCIPAL' && v1s.length > 0 && v1s.every(x => x.ct === 'Supervisor NEC') && v1s.some(x => x.or === 'SUPERVISOR NEC'),
     '   en el «Dashboard DEO», igual: el PSC del proyecto con contratista es el «Supervisor NEC»; el del proyecto que solo tiene PSC, el «Contratista Principal»');
}
{
  const a = { id: 'x1', eTag: '' }, c = (lector) => [{ archivoId: 'x1', ids: ['r1'], reporte: { fecha: '2026-10-29', g: [] }, t: 5, lector }];
  ok(M.gpLocEstado(a, c(0)) === 'releer' && M.gpLocEstado(a, c(2)) === 'importado' && M.gpLocEstado(a, []) === 'nuevo',
     'un Excel importado antes de leer todas las hojas queda «Léelo de nuevo» en «Importar carpeta» (se marca para importarlo); leído con todas las hojas, «Ya está en el registro»');
  const r = GS.gsLimpia('r', { pid: 'b.p1', ref: 'X-1', asunto: 'a', contrato: 'ECC', cto2: 'PSC', cto2Nombre: PSCn }), r2 = GS.gsLimpia('r', { pid: 'b.p1', ref: 'X-2', asunto: 'a', contrato: 'PSC', cto2: 'PSC' });
  const ca = GS.gsLimpia('ca', { t: 1, archivo: 'a.xlsx', lector: 2, reporte: { fecha: '2026-11-12', g: [['b.p1', 'Vencido', 'Retroalimentación', ['A-1'], 'AMBOS']] } });
  ok(r.cto2 === 'PSC' && r.cto2Nombre === PSCn && !('cto2' in r2) && ca.lector === 2 && ca.reporte.g[0][4] === 'AMBOS' && GS.gsCaCampos({ cto2: 'PSC', cto2Nombre: 'n' }).cto2 === 'PSC',
     'el servidor guarda el otro contrato de una comunicación (no el mismo), las «AMBOS» del reporte y con qué lector se leyó cada Excel');
  ok(M.GP_DASH_DIM.uf === 'tipo de proyecto' && M.GP_DASH_REP_COLS[4] === 'Tipo de proyecto' && !/SESDI/.test(gp) && M.GP_DASH_UF.join() === 'Salud,Educación,Soluciones Integrales,Proyectos Lineales' &&
     M.gpDashUF('b.p1', '100088-HOSPITAL MODELO', { proys: { 'b.p1': { uf: 'SESDI' } } }) === 'Salud' && M.gpDashUF('b.p1', '100088-HOSPITAL MODELO', { proys: { 'b.p1': { uf: 'Soluciones Integrales' } } }) === 'Soluciones Integrales' && /tit: '3\. ' \+ vo \+ ' POR TIPO DE PROYECTO'/.test(gp),
     'en el «Dashboard DEO» ya no hay «unidad funcional»: es el «tipo de proyecto» (Salud, Educación, Soluciones Integrales, Proyectos Lineales), también en su Excel; el que eligió el administrador se mantiene, y uno que ya no existe vuelve al de su nombre');
}

(async () => {
  console.log('--- 2. En un navegador ---');
  const datos = fs.mkdtempSync(path.join(os.tmpdir(), 'v455-')), puerto = 47200 + Math.floor(Math.random() * 300);
  fs.mkdirSync(path.join(datos, 'portal-forma'), { recursive: true }); fs.mkdirSync(path.join(datos, 'gestion'), { recursive: true });
  const PRO = [{ id: 'b.p1', nombre: '100088-HOSPITAL MODELO' }, { id: 'b.p2', nombre: '600099-CENTRO DE SALUD NORTE' }];   // (el segundo: solo con PSC, el consultor que diseña)
  fs.writeFileSync(path.join(datos, 'portal-proyectos.json'), JSON.stringify({ proyectos: PRO.map(p => ({ id: p.id, nombre: p.nombre, hub: 'b.h', nube: 'ANIN' })) }));
  const HOY = new Date().toISOString().slice(0, 10);
  for (const p of PRO) fs.writeFileSync(path.join(datos, 'portal-forma', p.id + '.json'), JSON.stringify({ DF: { filas: [{ nombre: 'D.pdf', ruta: 'A', nivel1: 'A', nivel2: '', nivel3: '', desc: '', estado: 'Aprobado', flujo: '', flujoId: '', fPrim: HOY + 'T10:00:00Z', fUlt: HOY + 'T10:00:00Z', quien: 'Ana', quienUlt: 'Ana', version: 1, peso: 1, k: 'K', p: 0 }], proys: [{ id: p.id, nombre: p.nombre }], revs: [], conEstado: true }, incid: [], flujos: [], hoy: HOY, fecha: HOY + 'T08:00:00Z', quien: 'Erick', hub: 'b.h', archivos: 1, incidencias: 0, completitud: { completo: true } }));
  // lo que ya estaba: dos comunicaciones importadas antes, solo con el contrato del contratista (la retroalimentacion sin la supervision)
  const viejo = (ref, tipo, est) => ({ pid: 'b.p1', tipo: tipo === 'Retroalimentación' ? 'otro' : 'com', ref, asunto: 'DEO - HOSPITAL MODELO - Consulta ' + ref.slice(-3), de: 'ANIN', contrato: 'ECC', responde: 'ANIN', fecha: '2026-11-07', vence: '2026-11-08',
    estadoAconex: est, origen: 'excel', aconexTipo: tipo, ctoNombre: ECCn, deNombre: 'Ana Ríos', deOrg: ANIN, para: 'Luis Mora', paraOrg: ANIN, por: 'Erick', cuando: 100 });
  // y un proyecto que solo tiene PSC (el consultor que diseña): su PSC es el contrato principal, no la supervision
  const dise = (ref, para, est, vence) => ({ pid: 'b.p2', tipo: 'com', ref, asunto: 'DEO - CENTRO DE SALUD NORTE - Consulta ' + ref.slice(-3), de: 'ANIN', contrato: 'PSC', responde: 'ANIN', fecha: '2026-11-07', vence,
    estadoAconex: est, origen: 'excel', aconexTipo: '(PSC) Comunicación del Consultor', ctoNombre: PSC2n, deNombre: 'Rosa Vega', deOrg: CAS, para: 'Luis Mora', paraOrg: para, por: 'Erick', cuando: 100 });
  fs.writeFileSync(path.join(datos, 'gestion', 'gestion-portafolio.json'), JSON.stringify({ 'r:v1': viejo('HM-EC-CCom-000101', '(ECC) Comunicación del Contratista', 'Pendiente'), 'r:v2': viejo('ANIN-FB-000102', 'Retroalimentación', 'Vencido'),
    'r:q1': dise('CSN-PS-CCom-000201', ANIN, 'Pendiente', new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10)), 'r:q2': dise('CSN-PS-CCom-000202', CAS, 'Vencido', '2026-11-08') }));   // (sin reporte: su estatus, a la fecha)
  const DIR = path.join(datos, 'arch'); fs.mkdirSync(DIR); fs.writeFileSync(path.join(DIR, NOMBRE), libro());
  const BASE = 'http://127.0.0.1:' + puerto;
  const env = Object.assign({}, process.env, { PORT: String(puerto), DATOS_DIR: datos, HORA_CIERRE: '24', HORA_APERTURA: '0', ADMIN_USER: 'admin', ADMIN_PASS: 'clave-de-prueba', APS_API_BASE: 'http://127.0.0.1:1', PRUEBA_SESION: '1',
    SESSION_SECRET: 'secreto-de-sesion-de-prueba-v455' });
  delete env.GH_TOKEN; delete env.GH_REPO; delete env.VISOR_ACCESO;
  const srv = fs.readFileSync('server.js', 'utf8'), envoltorio = path.join(process.cwd(), '_srv-prueba-v455.js');
  fs.writeFileSync(envoltorio, srv.replace("const API_BASE = 'https://developer.api.autodesk.com';", "const API_BASE = process.env.APS_API_BASE || 'https://developer.api.autodesk.com';"));
  const pr = cp.spawn(process.execPath, [envoltorio], { env, cwd: process.cwd() }); let log = ''; pr.stdout.on('data', t => { log += t; }); pr.stderr.on('data', t => { log += t; });
  const pide = (r) => new Promise((resv) => { const q = http.request({ host: '127.0.0.1', port: puerto, path: r, timeout: 4000 }, (x) => { x.resume(); x.on('end', () => resv(x.statusCode)); }); q.on('error', () => resv(0)); q.on('timeout', () => { q.destroy(); resv(0); }); q.end(); });
  let listo = false; for (let i = 0; i < 80 && !listo; i++) { await new Promise(r => setTimeout(r, 500)); listo = (await pide('/acceso')) === 200; }
  ok(listo, 'el servidor arranca');
  fs.writeFileSync(path.join(datos, 'conf.json'), JSON.stringify({ B: BASE, SAL: SALIDA, DIR, NOMBRE }));
  fs.writeFileSync(path.join(datos, 'v.py'), String.raw`from playwright.sync_api import sync_playwright
import json,sys,os
C=json.load(open(sys.argv[1])); B=C["B"]; SAL=C["SAL"]; DIR=C["DIR"]
R={"err":[]}
def esp(pg, js, t=20000): pg.wait_for_function(js, timeout=t)
RES=r"""(()=>{const out={}; for(const c of document.querySelectorAll('#gpCuerpo .gpPvs .caja')){const t=c.querySelector('h2 span').textContent; const rows=[...c.querySelectorAll('tr')]; if(!rows.length){out[t]=null; continue} const tot=rows.pop(); out[t]={cols:[...rows[0].children].map(x=>x.innerText), tot:[...tot.children].map(x=>x.innerText).join('/'), filas:rows.slice(1).map(r=>[...r.children].map(x=>x.innerText).join('|'))}} return out})()"""
CTO=r"""[...document.querySelectorAll("#gpCuerpo [data-caja='gp-rc'] g[data-graf='gp-rc']")].map(g=>g.getAttribute('data-k')+'='+g.querySelector('title').textContent.split(': ').pop())"""
with sync_playwright() as p:
  b=p.chromium.launch()
  ctx=b.new_context(viewport={"width":1600,"height":1000}, accept_downloads=True)
  ctx.request.post(B+"/api/acceso/admin", data={"usuario":"admin","clave":"clave-de-prueba"})
  ctx.request.post(B+"/api/__prueba/sesion-autodesk", data={"token":"tk-a","nombre":"Erick","portal":True})
  pg=ctx.new_page(); pg.on("pageerror", lambda x: R["err"].append("admin: "+str(x)[:300]))
  pg.goto(B+"/portal.html")
  esp(pg, "typeof gpAbre==='function' && PO.rolLeido===true && PO.portCarga && PO.portCarga.hechos===2", 60000)
  pg.click("#pGestion"); pg.wait_for_selector("#gpPests [data-gpt='registro']", timeout=30000); pg.click("#gpPests [data-gpt='registro']"); pg.wait_for_timeout(600)
  R["antes"]=pg.evaluate(CTO)
  # importar el reporte del document control (sus dos hojas)
  with pg.expect_file_chooser() as fc:
    pg.click("[data-gpa='regImporta']")
  fc.value.set_files(os.path.join(DIR, C["NOMBRE"])); pg.wait_for_selector(".gpModal #gpImpCnt", timeout=15000); pg.wait_for_timeout(400)
  R["imp"]={"info":pg.evaluate("(document.querySelector('.gpModal .gpMc .gpHint')||{}).innerText||''"), "cnt":pg.inner_text(".gpModal #gpImpCnt"), "txt":pg.inner_text(".gpModal .gpMc")[:4000], "upd":pg.evaluate("(document.querySelector('.gpModal .gpUpdLista')||{}).textContent||''")}
  pg.click(".gpModal .gpMp .gpPrim"); esp(pg, "!document.querySelector('.gpModal')", 30000); pg.wait_for_timeout(800)
  R["doc"]=pg.evaluate("Object.fromEntries(Object.entries(GP.doc).filter(([k])=>/^r:/.test(k)).map(([k,v])=>[v.ref,(v.contrato||'')+(v.cto2?'+'+v.cto2:'')+'|'+((v.cto2Nombre||'').slice(0,6))]))")
  R["carga"]=pg.evaluate("Object.values(GP.doc).filter(v=>v&&v.reporte).map(v=>({lector:v.lector, ambos:v.reporte.g.filter(g=>g[4]==='AMBOS').reduce((n,g)=>n+g[3].length,0)}))")
  pg.evaluate("GP.reg.verRep='ultimo'; GP.reg.pid=''; gpPinta()"); pg.wait_for_timeout(500)
  R["cto"]=pg.evaluate(CTO); R["res"]=pg.evaluate(RES)
  R["tabla"]=pg.evaluate("(()=>{const t=[...document.querySelectorAll('#gpCuerpo table.gpT')].pop(); const cab=[...t.querySelector('tr').children].map(c=>c.innerText); const f=[...t.querySelectorAll('tr')].slice(1).find(r=>/ANIN-FB-000102/.test(r.innerText)); return f?[...f.children].slice(0,2).map(c=>c.innerText.slice(0,6)):null})()")
  try:
    pg.locator("#gpCuerpo .gpPvs").screenshot(path=SAL+"/v1.455-resumen-con-supervision.png")
  except Exception as e:
    R["cap1"]=str(e)
  # la tabla «Supervisión» filtra (su organizacion, en el contrato de la supervision)
  pg.evaluate("document.querySelector(\"#gpCuerpo [data-graf='gp-pvs'][data-k='SUPERVISORA DEL NORTE S.A.']\").click()"); pg.wait_for_timeout(500)
  R["selS"]={"cto":pg.evaluate("GP.reg.cto"), "lado":pg.evaluate("GP.reg.lado"), "org":pg.evaluate("GP.reg.org"), "filas":pg.evaluate("[...document.querySelectorAll('#gpCuerpo table.gpT')].pop().querySelectorAll('tr').length-1")}
  R["selS"]["res"]=pg.evaluate(RES); R["selS"]["on"]=pg.evaluate("[...document.querySelectorAll(\"#gpCuerpo [data-graf='gp-pvs'].on\")].map(x=>x.getAttribute('data-k')).join()")
  pg.evaluate("document.querySelector(\"#gpCuerpo [data-graf='gp-pvs'][data-k='SUPERVISORA DEL NORTE S.A.']\").click()"); pg.wait_for_timeout(500)
  R["solS"]={"cto":pg.evaluate("GP.reg.cto"), "lado":pg.evaluate("GP.reg.lado"), "org":pg.evaluate("GP.reg.org"), "filas":pg.evaluate("[...document.querySelectorAll('#gpCuerpo table.gpT')].pop().querySelectorAll('tr').length-1")}
  # «Por organización» (del contrato principal): ANIN, de ese lado (sin la de la supervision para ANIN)
  pg.evaluate("document.querySelector(\"#gpCuerpo td[data-graf='gp-pvo'][data-k='AUTORIDAD NACIONAL DE INFRAESTRUCTURA']:not([data-i])\").click()"); pg.wait_for_timeout(500)
  R["selO"]={"lado":pg.evaluate("GP.reg.lado"), "org":pg.evaluate("GP.reg.org"), "refs":pg.evaluate("[...[...document.querySelectorAll('#gpCuerpo table.gpT')].pop().querySelectorAll('tr')].slice(1).map(r=>r.children[3].innerText.trim()).sort().join()")}
  pg.evaluate("document.querySelector(\"#gpCuerpo td[data-graf='gp-pvo'][data-k='AUTORIDAD NACIONAL DE INFRAESTRUCTURA']:not([data-i])\").click()"); pg.wait_for_timeout(500)
  R["solO"]={"lado":pg.evaluate("GP.reg.lado"), "org":pg.evaluate("GP.reg.org")}
  pg.evaluate("GP.reg.cto=null; GP.reg.org=null; GP.reg.lado=null; gpPinta()"); pg.wait_for_timeout(400)
  # el Excel del registro
  with pg.expect_download() as d:
    pg.click("#gpCuerpo [data-gpa='regExcel']")
  ruta=os.path.join(DIR, "reg.xlsx"); d.value.save_as(ruta); R["xls"]={"nombre":d.value.suggested_filename, "ruta":ruta}
  # el «Dashboard DEO» con la supervision
  pg.evaluate("GP.pest='dash'; gpPinta()"); pg.wait_for_selector("#gpCuerpo .gpDash", timeout=20000); pg.wait_for_timeout(500)
  R["dash"]=pg.evaluate("""(()=>{const c=document.querySelector('#gpCuerpo'); return {n:+c.querySelector('.gpDashKpi b').innerText, seg:[...c.querySelectorAll('.gpSeg h4 span')].map(x=>x.innerText), tit:[...c.querySelectorAll('[data-caja^="gpd-c"] h2 span')].map(x=>x.innerText),
    c2:[...c.querySelectorAll("[data-caja='gpd-c2'] g[data-graf] title")].map(t=>t.textContent), btn:[...c.querySelectorAll('.gpBar button')].map(b=>b.innerText)}})()""")
  b.close()
print(json.dumps(R))
`);
  const salida = await new Promise((resv) => { const pp = cp.spawn('python3', [path.join(datos, 'v.py'), path.join(datos, 'conf.json')]); let so = '', se = ''; pp.stdout.on('data', t => { so += t; }); pp.stderr.on('data', t => { se += t; }); pp.on('close', () => resv({ so, se })); });
  let B = null; try { B = JSON.parse(salida.so.trim().split('\n').pop()); } catch (e) { B = null; }
  pr.kill(); try { fs.unlinkSync(envoltorio); } catch (e) {}
  if (B && process.env.V455_DEPURA) fs.writeFileSync(process.env.V455_DEPURA, JSON.stringify(B, null, 1));
  if (!B) { ok(false, 'el portal se abrio en el navegador'); console.log(salida.se.slice(-3000), log.slice(-1500)); }
  else {
    ok(!B.err.length, 'sin errores de JavaScript' + (B.err.length ? ': ' + B.err.join(' | ') : ''));
    ok(B.antes.join() === 'ECC=2,PSC=2', 'antes: lo importado con la versión anterior, solo del contratista (ECC 2), y el proyecto que solo tiene PSC (2)');
    ok(/Hojas «DATA CONT» \(4\) y «Super» \(4\): 6 comunicaciones \(2 en las dos/.test(B.imp.info) && /1 ya registrada\(s\) se actualizan con lo que dice este archivo \(su estado en Aconex y su fecha de respuesta; 1 también van en el contrato de la supervisión \(PSC\)\)/.test(B.imp.txt) && /también va en el contrato de la supervisión \(PSC\)/.test(B.imp.upd),
       'al importar el reporte: lee sus dos hojas, y la retroalimentación que ya estaba «también va en el contrato de la supervisión (PSC)»');
    ok(B.doc['ANIN-FB-000102'] === 'ECC+PSC|50.300' && B.doc['ANIN-FB-000103'] === 'ECC+PSC|50.300' && B.doc['ANIN-PS-SMC-000105'] === 'PSC|' && B.doc['HM-EC-CCom-000101'] === 'ECC|' && Object.keys(B.doc).length === 8 &&
       B.carga.length === 1 && B.carga[0].lector === 2 && B.carga[0].ambos === 2,
       '   el registro: las 6 comunicaciones, 2 en los dos contratos (con el nombre del de la supervisión) y 2 solo de la supervisión; su reporte, leído con todas las hojas');
    ok(B.cto.join() === 'ECC=4,PSC=6', '«Por contrato»: ECC 4 y PSC 6 (la retroalimentación cuenta en los dos; y las 2 del proyecto que solo tiene PSC)');
    const r = B.res, o = r['Por organización'], s = r['Supervisión'];
    ok(o && s && ['Por organización', 'Por tipo', 'Por responsable', 'Supervisión'].every(k => k in r) && o.tot === 'Total general/3/3/6' && s.tot === 'Total general/2/2/4' &&
       o.filas.includes('AUTORIDAD NACIONAL DE INFRAESTRUCTURA|2|2|4') && o.filas.includes('CONSULTORA ANDINA S.A.C.||1|1') && !s.filas.some(f => /CONSULTORA ANDINA/.test(f)) &&
       s.filas.includes('SUPERVISORA DEL NORTE S.A.||1|1') && s.filas.includes('AUTORIDAD NACIONAL DE INFRAESTRUCTURA|1|1|2') && B.tabla && B.tabla[0] === '50.300' && B.tabla[1] === '40.100',
       'el resumen como el del document control: las tres tablas del contrato principal (las 4 del contratista y las 2 del proyecto que solo tiene PSC) y «Supervisión» (4, por «Para organización»); en la tabla, la retroalimentación con sus dos contratos');
    ok(!B.selS.cto && B.selS.lado === 's' && B.selS.org === 'SUPERVISORA DEL NORTE S.A.' && B.selS.filas === 1 && B.selS.res['Supervisión'] && B.selS.res['Supervisión'].tot === 'Total general/2/2/4' && B.selS.on === 'SUPERVISORA DEL NORTE S.A.' &&
       !B.solS.lado && !B.solS.org && B.solS.filas === 8 && B.selO.lado === 'c' && B.selO.org === ANIN && B.selO.refs === 'ANIN-FB-000102,CSN-PS-CCom-000201,HM-EC-CCom-000101,HM-EC-EXT-000104' && !B.solO.lado && !B.solO.org,
       '   un clic en «Supervisión» filtra todo: esa organización en la supervisión (1); la tabla sigue a la vista con su fila marcada, y otro clic lo suelta (8). Un clic en «Por organización»: esa organización en el contrato principal (ANIN: 4, sin la de la supervisión)');
    const xr = (() => { try { const wb = X.read(fs.readFileSync(B.xls.ruta)); return { n: wb.SheetNames, c: X.utils.sheet_to_json(wb.Sheets['DATA CONT'], { header: 1 }).length - 1, s: X.utils.sheet_to_json(wb.Sheets.Super, { header: 1 }).length - 1, r: X.utils.sheet_to_json(wb.Sheets.RESUMEN, { header: 1 }).map(f => f[0]) }; } catch (e) { return null; } })();
    ok(xr && /^REPORTE_COM_ECC-PSC_PORTAFOLIO_\d{8}\.xlsx$/.test(B.xls.nombre) && xr.n.slice(0, 5).join() === 'Portada,DATA CONT,Super,RESUMEN,RELOJ NEC' && xr.c === 6 && xr.s === 4 && xr.r.includes('SUPERVISION'),
       'el Excel del registro: «DATA CONT» (las 4 del contratista y las 2 del proyecto que solo tiene PSC), «Super» (4) y el RESUMEN con «SUPERVISION» (' + (B.xls.nombre || '') + ')');
    const d = B.dash;
    ok(d.n === 3 && d.seg[0] === 'Tipo de proyecto' && d.tit[2] === '3. VENCIDOS POR TIPO DE PROYECTO' && d.c2.join() === 'Contratista Principal: 2,Supervisor NEC: 1' && d.btn.includes('Tipo de proyecto y prioridad'),
       'el «Dashboard DEO» con la supervisión: 3 vencidas (2 del contratista y 1 de la supervisión), con «Tipo de proyecto» en vez de «Unidad funcional»');
    ok(!B.cap1 && fs.existsSync(path.join(SALIDA, 'v1.455-resumen-con-supervision.png')), 'captura: v1.455-resumen-con-supervision.png');
  }
  fs.rmSync(datos, { recursive: true, force: true });
  if (fallos) { console.log('\n== ' + fallos + ' FALLOS =='); process.exit(1); }
  console.log('\n== v1.455 EN ORDEN ==');
})().catch(e => { console.log('FALLO (excepcion): ' + (e && e.stack || e)); process.exit(1); });
