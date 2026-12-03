/*
 * v1.440 — LA CODIFICACIÓN DE LOS DOCUMENTOS DE FORMA, PROYECTO POR PROYECTO, SOLO PARA EL ADMINISTRADOR (Erick, 04/11/2026:
 * «necesito que hagamos un mapeo de toda la documentación cargada en Autodesk Forma de todos los proyectos... para entender cómo se
 * ha codificado cada documento en cada proyecto»; «para los centros de salud de Sechura, Talara y Máncora... lo que representan esas
 * partes»; «para el resto de proyectos de ANIN se ha elaborado siguiendo la librería maestra de nomenclatura»; «el mapeo me indicas en
 * qué parte del visor me lo entregarás, al que solo yo tenga acceso»).
 * Los nombres de archivo de esta prueba son inventados, con la forma de las dos codificaciones.
 */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), http = require('http'), cp = require('child_process');
let fallos = 0;
const ok = (c, m) => { console.log((c ? 'OK   ' : 'FALLO ') + m); if (!c) fallos++; };
const SALIDA = process.env.SALIDA || (fs.existsSync('/mnt/user-data/outputs') ? '/mnt/user-data/outputs' : os.tmpdir());
const srv = fs.readFileSync('server.js', 'utf8'), gpTxt = fs.readFileSync('public/js/gestion-portafolio.js', 'utf8'), gsTxt = fs.readFileSync('gestion-servidor.js', 'utf8');
const cdTxt = fs.readFileSync('gestion-codificacion.js', 'utf8'), portalHtml = fs.readFileSync('public/portal.html', 'utf8');
const M = require('./gestion-codificacion.js'), GS = require('./gestion-servidor');

console.log('--- 0. Dónde está ---');
ok(!fs.existsSync('public/js/gestion-codificacion.js') && !/codificacion/.test(portalHtml) && gsTxt.includes("app.get('/api/gestion/codificacion.js', requirePortal, (req, res) => {") &&
   gsTxt.includes("if (!r.admin) { res.status(403).json({ error: 'solo-administrador'"),
   'el código del mapeo no está entre los archivos públicos ni en la página del portal: lo entrega el servidor, solo al administrador');
ok(gpTxt.includes("['codif', 'Codificación']") && gpTxt.includes('const GP_SOLO_ADMIN = { codif: true };') && gpTxt.includes(".filter(([k]) => !GP_SOLO_ADMIN[k] || GP.admin)") &&
   gpTxt.includes("s.src = '/api/gestion/codificacion.js?v=548'"), '   la pestaña «Codificación» de la gestión del portafolio aparece solo para el administrador y trae el código la primera vez');

console.log('--- 1. Las tablas ---');
ok(Object.keys(M.CD_TIPOS_ANIN).length === 66 && Object.keys(M.CD_DISC_ANIN).length === 55 && Object.keys(M.CD_ACTIVOS).length === 486 && Object.keys(M.CD_ETAPA_ANIN).length === 10 &&
   M.CD_NIVEL_ANIN.P12 && M.CD_NIVEL_ANIN.B12 && M.CD_NIVEL_ANIN.ZZZ && M.CD_TIPOS_ANIN.RFI && M.CD_TIPOS_ANIN.FCR && M.CD_TIPOS_ANIN.BDT && M.CD_ACTIVOS['106'] === 'Edificio de Salud 4',
   'Librería Maestra DOCPG002 V03: 66 tipos de documento (con los de la V03: RFI, solicitud de cambio en campo, base de datos...), 55 disciplinas, 486 activos, los niveles con los rasantes del 04 al 12 (V01) y las 10 etapas');
ok(Object.keys(M.CD_ESP_P11).length === 28 && M.CD_ESP_P11.MSSOM && M.CD_ESP_P11.SL === 'Aterrizajes suaves' && Object.keys(M.CD_TIPOS_P11).join(',') === 'DM,PH,PL,RP,SP,MD' &&
   M.CD_EST.p11.pos.map(p => p.k).join('-') === 'proy-orig-act-niv-tipo-esp-sec' && M.CD_EST.anin.pos.map(p => p.k).join('-') === 'proy-orig-act-niv-tipo-esp-eta-sec',
   'Paquete 11: las 28 especialidades y los tipos DM, PH, PL, RP, SP y MD; Proyecto-Originador-Activo-Nivel-Tipo-Especialidad-Secuencial (la Librería, con la etapa antes del secuencial)');

console.log('--- 2. Leer un nombre ---');
{
  const L = (n) => M.cdLee(n);
  const a = L('100017-CXYZ001-131-XX-DM-AR-000001.pdf'), b = L('100022-CCAB1-106-B01-PLA-ARQ-E4-000001 PLANTA GENERAL.dwg'), c = L('100022_CCAB1_106_B01_PLA_ARQ_E4_000001.pdf');
  const d = L('100022 - CCAB1 - 106 - B01 - PLA - ARQ - E4 - 000001.pdf'), e = L('100022-CCAB1-106-B01-PLA-ARQ-E4-000001-R02.pdf'), f = L('Plano de arquitectura.pdf'), g = L('100022-ccab1-106-b01-pla-arq-e4-000001.pdf');
  const h = L('100022-CCAB1-106-B01-PLA-ARQ-E4-000001-Memoria descriptiva.pdf');
  ok(a.P.join(' ') === '100017 CXYZ001 131 XX DM AR 000001' && a.forma === 'N6-A4N3-N3-A2-A2-A2-N6' && a.ext === 'pdf' && !a.fmt.length &&
     b.P.length === 8 && b.resto === 'PLANTA GENERAL' && c.fmt.includes('sep') && d.P.length === 8 && d.fmt.includes('esp') && e.rev === 'R02' && e.P.length === 8 && !f.P.length && f.resto === 'Plano de arquitectura' &&
     g.fmt.includes('min') && h.P.length === 8 && h.resto === 'Memoria descriptiva',
     'el código es lo del inicio, separado por guiones; el título que sigue no es parte del código; se anotan el «_», los espacios, las minúsculas y la revisión pegada (R02); «Plano de arquitectura» es un nombre libre');
}

console.log('--- 3. Cada parte contra su estándar ---');
const doc = (nombre, desc, est, cod, ruta) => M.cdDoc({ nombre, desc: desc || '', ruta: ruta || 'Proyecto/Docs' }, { est, cod });
const lee = (d) => M.cdLecturaTxt(d).join(' · ') || 'Cumple';
const obs = (d) => d.obs.map(o => M.cdObsTxt(o, d.est));
{
  const A = (n, desc) => doc(n, desc, 'anin', '100022', 'Proyecto/01 Memorias');
  const x1 = A('100022-CCAB1-106-B01-PLA-ARQ-E4-000001.pdf', '12. Plano de distribución sótano 1'), x2 = A('100022-CCAB1-106-B01-PLA-ARQ-000003.pdf'),
    x3 = A('100022-CCAB1-106-B01-ARQ-PLA-E4-000004.pdf'), x4 = A('100022-CCAB1-106-B01-PLA-ARQ-E4-005.pdf'), x5 = A('100022-CCAB1-106-B01-XYZ-ARQ-E4-000006.pdf'),
    x6 = A('100099-CCAB1-106-B01-PLA-ARQ-E4-000007.pdf'), x7 = A('999999-ANIN1-000-XXX-INF-ZZZ-00-000001.docx'), x8 = A('100022-CXYZ001-131-XX-DM-AR-000001.pdf'),
    x9 = A('100022-CCAB1-106-B01-PLA-ARQ-E4-000009-R01.pdf'), x10 = A('100022-CCAB1-106-B01-PLA-ARQ-E4-000010-PLANO.pdf');
  ok(x1.cumple && lee(x1) === 'Cumple' && x1.pos.every(p => p.st === 'ok' || p.st === 'okf') && x1.pos.find(p => p.k === 'act').sig === 'Edificio de Salud 4' && x1.tipoOk === true,
     'Librería Maestra: 100022-CCAB1-106-B01-PLA-ARQ-E4-000001 cumple (activo 106 = Edificio de Salud 4; el plano lleva PLA)');
  ok(!x2.cumple && obs(x2).includes('Falta: etapa') && lee(x2) === 'Le falta etapa', '   sin la etapa: «' + lee(x2) + '» (la lectura que mejor encaja: el resto queda en su sitio)');
  ok(!x3.cumple && obs(x3).includes('Partes cruzadas') && lee(x3) === 'Tipo de documento y disciplina cruzados', '   ARQ-PLA: «' + lee(x3) + '» (PLA también es la disciplina «Planeamiento», pero ARQ no es un tipo)');
  ok(obs(x4).includes('Secuencial: otro formato') && /tiene 3 cifras; el estándar pide 6/.test(lee(x4)), '   secuencial de 3 cifras: «' + lee(x4) + '»');
  ok(obs(x5).includes('Tipo: fuera de tabla') && obs(x6).includes('Código de otro proyecto') && /el proyecto es 100022/.test(lee(x6)), '   un tipo que no está en la tabla y el código de otro proyecto: «' + lee(x6) + '»');
  ok(x7.cumple && x7.pos[0].sig === 'Gestión de la ANIN', '   999999 (gestión de la ANIN) se acepta, como dice la Librería');
  ok(!x8.cumple && obs(x8).includes('Encaja mejor en Paquete 11'), '   un código con el formato del Paquete 11 en un proyecto de la Librería: «Encaja mejor en Paquete 11»');
  ok(x9.cumple && obs(x9).includes('Revisión en el nombre') && !x10.cumple && lee(x10) === 'De más: «PLANO»', '   la revisión pegada es un aviso (en la Librería es un metadato); una parte de más: «' + lee(x10) + '»');
}
{
  const P = (n, desc) => doc(n, desc, 'p11', '100017', 'Proyecto/Entregables');
  const y1 = P('100017-CXYZ001-131-XX-DM-AR-000001.pdf', '265. Memoria Descriptiva de Arquitectura'), y2 = P('100017-CXYZ001-131-XX-RP-AR-000002.pdf', '270. Cuadro de Acabados'),
    y3 = P('100017-CXYZ001-131-XX-RP-ST-000003.pdf', '301. Memoria de Cálculo de Estructuras'), y4 = P('100017-CXYZ001-131-DM-AR-000011.pdf', 'Memoria descriptiva'),
    y5 = P('100017-CXYZ001-131-XX-AR-DM-000012.pdf'), y6 = P('100017-CXYZ001-999-XX-DM-AR-000014.pdf', 'Memoria descriptiva'), y7 = P('100017-CXYZ001-131-ZZ-MD-AR-000009.rvt'),
    y8 = P('100017-CXYZ001-131-XX-RP-GE-000005.pdf', '310. Estudio de Mecánica de Suelos'), y9 = P('100017-CXYZ001-131-XX-PL-BM-000010.pdf', '330. Plan de Ejecución BIM');
  ok(y1.cumple && y1.tipoOk === true && y1.espOk === true && y1.cont.n === 'Memoria descriptiva' && y1.cont.fuente === 'descripción',
     'Paquete 11: 100017-CXYZ001-131-XX-DM-AR-000001 «265. Memoria Descriptiva de Arquitectura» cumple; su tipo DM y su especialidad AR corresponden a lo que dice la descripción');
  ok(y2.cumple && y2.tipoOk === false && obs(y2).includes('Tipo no acorde al contenido') && y3.tipoOk === false && y3.espOk === true && y8.tipoOk === false && y8.espOk === true && y8.espT.n === 'Geotecnia',
     '   RP puesto a un cuadro de acabados, a una memoria de cálculo y a un estudio de mecánica de suelos: el código cumple, pero el tipo no corresponde al contenido (la «mecánica de suelos» es geotecnia, no mecánicas)');
  ok(!y4.cumple && lee(y4) === 'Le falta nivel' && !y5.cumple && lee(y5) === 'Tipo de documento y especialidad cruzados' && y6.cumple && obs(y6).includes('Activo: fuera de tabla'),
     '   sin el nivel; tipo y especialidad cruzados; un activo que no está en la tabla de la Librería es solo un aviso en el Paquete 11');
  ok(y7.cumple && y7.tipoOk === true && y7.cont.fuente === 'formato' && y9.tipoOk === true && y9.espOk === true, '   el .rvt con MD es un modelo (por su formato); PL para el «Plan de Ejecución BIM», con la especialidad BM');
}
{
  const p = (nombre, filas) => ({ id: 'x', nombre, g: { DF: { filas, proys: [{ hubNombre: 'ANIN' }] }, fecha: '2026-11-01' } });
  const R = M.cdProyecto(p('100022-HOSPITAL MODELO', [{ nombre: '100022-CCAB1-106-ZZZ-ETT-SAN-E4-000001.pdf', ruta: 'P/A' }, { nombre: '100022-CCAB1-106-ZZZ-ETT-SAN-E4-000001 Especificaciones.pdf', ruta: 'P/A' },
    { nombre: '100022-CCAB1-106-B01-PLA-ARQ-E4-000001.pdf', ruta: 'P/A' }, { nombre: '100022-CCAB1-106-B01-PLA-ARQ-E4-000001.pdf', ruta: 'P/B' }, { nombre: '100022-CCAB1-106-B01-PLA-ARQ-E4-000001.dwg', ruta: 'P/B' }]));
  ok(R.docs.filter(d => d.obs.includes('rep')).length === 2 && R.docs.slice(2).every(d => d.cumple), 'el mismo código en dos archivos de nombre distinto: «Código repetido» (el mismo archivo en dos carpetas, o su .dwg y su .pdf, no)');
  ok(M.cdEstandarAuto('100017-CENTRO DE SALUD SECHURA', '') === 'p11' && M.cdEstandarAuto('C.S. Máncora', '') === 'p11' && M.cdEstandarAuto('Hospital Talara', '') === 'p11' && M.cdEstandarAuto('Proyecto X', 'GHEMET') === 'p11' &&
     M.cdEstandarAuto('100022-HOSPITAL MODELO', 'ANIN') === 'anin', 'el estándar de cada proyecto: el Paquete 11 en Sechura, Talara y Máncora (o el hub de GHEMET); los demás, la Librería Maestra');
  const R2 = M.cdProyecto(p('HOSPITAL SIN CODIGO', [{ nombre: '100055-CCAB1-106-B01-PLA-ARQ-E4-000001.pdf' }, { nombre: '100055-CCAB1-106-B01-PLA-ARQ-E4-000002.pdf' }, { nombre: '100099-CCAB1-106-B01-PLA-ARQ-E4-000003.pdf' }]));
  ok(R2.cod === '100055' && R2.codDe === 'mayoría' && R2.docs[2].obs.includes('ot'), '   si el nombre del proyecto no trae su código, se toma el de la mayoría de sus archivos');
  const H = M.cdHojas({ P: [Object.assign(R, { R: M.cdResume(R.docs) })], porPid: { x: R } }, '');
  ok(H.map(h => h.nombre).join('|') === 'Documentos|Por proyecto|Partes del código|Tipo y contenido|Descripciones no reconocidas|Estructuras|Tablas' && H[0].filas.length === 5 && H[0].cab.length === H[0].filas[0].length &&
     H[6].filas.some(f => f[2] === 'RP' && /Informe, Reporte/.test(f[3])), 'el Excel: Documentos, Por proyecto, Partes del código, Tipo y contenido, Estructuras y Tablas (con el contenido de cada tipo del Paquete 11)');
}
{
  const filas = []; for (let i = 0; i < 30000; i++) filas.push({ nombre: '100022-CCAB1-106-B0' + (i % 3 + 1) + '-' + ['PLA', 'MDE', 'INF', 'XYZ'][i % 4] + '-ARQ' + (i % 7 ? '-E4' : '') + '-' + String(i).padStart(6, '0') + '.pdf', desc: i % 5 ? '' : (i % 9) + '. Memoria de cálculo', ruta: 'P/' + (i % 4) });
  const t0 = Date.now(); const A = M.cdAnaliza([{ id: 'g', nombre: '100022-GRANDE', g: { DF: { filas, proys: [{}] } }, firma: 'f' }], { estandar: {} }); const ms = Date.now() - t0;
  ok(A.docs.length === 30000 && ms < 8000, '30 000 archivos se mapean en ' + ms + ' ms');
}

console.log('--- 4. El servidor ---');
ok(JSON.stringify(GS.gsCdPublico({ 'e:b.p1': { est: 'p11', cuando: 1 }, 'e:b.p2': { est: '', cuando: 2 }, otro: 1 })) === '{"estandar":{"b.p1":"p11"},"carpetas":{},"contenidos":{}}', 'el estándar elegido de cada proyecto (los vacíos son «automático»)');

console.log('--- 5. En un navegador ---');
(async () => {
  const datos = fs.mkdtempSync(path.join(os.tmpdir(), 'v440-')), puerto = 46800 + Math.floor(Math.random() * 500);
  fs.mkdirSync(path.join(datos, 'portal-forma'), { recursive: true });
  const F = (nombre, desc, ruta) => ({ nombre, desc: desc || '', ruta, estado: 'Aprobado', fPrim: '2026-10-01T10:00:00Z', fUlt: '2026-10-20T10:00:00Z', quien: 'X' });
  const P1 = [F('100022-CCAB1-106-B01-PLA-ARQ-E4-000001.pdf', '12. Plano de distribución sótano 1', 'Proyecto/02 Planos/ARQ'), F('100022-CCAB1-106-P01-PLA-ARQ-E4-000002.dwg', '', 'Proyecto/02 Planos/ARQ'),
    F('100022-CCAB1-106-ZZZ-MDE-ARQ-E4-000001.pdf', '3. Memoria descriptiva de arquitectura', 'Proyecto/01 Memorias'), F('100022-CCAB1-106-ZZZ-INF-EST-E4-000001.pdf', '7. Memoria de cálculo de estructuras', 'Proyecto/01 Memorias'),
    F('100022-CCAB1-106-ZZZ-MCA-ARQ-E4-000002.pdf', 'Memoria de cálculo estructural', 'Proyecto/01 Memorias'), F('100022-CCAB1-106-B01-PLA-ARQ-000003.pdf', '', 'Proyecto/02 Planos/ARQ'),
    F('100022-CCAB1-106-B01-ARQ-PLA-E4-000004.pdf', '', 'Proyecto/02 Planos/ARQ'), F('100022-CCAB1-106-B01-PLA-ARQ-E4-005.pdf', '', 'Proyecto/02 Planos/ARQ'), F('100022-CCAB1-106-B01-XYZ-ARQ-E4-000006.pdf', '', 'Proyecto/02 Planos/ARQ'),
    F('100099-CCAB1-106-B01-PLA-ARQ-E4-000007.pdf', '', 'Proyecto/02 Planos/ARQ'), F('100022_CCAB1_106_B01_PLA_ARQ_E4_000008.pdf', '', 'Proyecto/02 Planos/ARQ'), F('100022-CCAB1-106-B01-PLA-ARQ-E4-000009-R01.pdf', '', 'Proyecto/02 Planos/ARQ'),
    F('Plano general de ubicación.pdf', '', 'Proyecto/02 Planos'), F('100022-CCAB1-106-ZZZ-MBM-ARQ-E4-000001.rvt', '', 'Proyecto/04 Modelos'),
    F('100022-CCAB1-106-ZZZ-ETT-SAN-E4-000001.pdf', 'Especificaciones técnicas de instalaciones sanitarias', 'Proyecto/01 Memorias'), F('100022-CCAB1-106-ZZZ-ETT-SAN-E4-000001 Especificaciones.pdf', '', 'Proyecto/01 Memorias'),
    F('100022-CCAB1-106-B01-PLA-ARQ-E4-000001.pdf', '12. Plano de distribución sótano 1', 'Proyecto/03 Publicado/ARQ')];
  const p2 = (n, t, e, desc, ext) => F('100017-CXYZ001-131-' + n + '-' + t + '-' + e + '.' + (ext || 'pdf'), desc, 'Proyecto/Entregables');
  const P2 = [F('100017-CXYZ001-131-XX-DM-AR-000001.pdf', '265. Memoria Descriptiva de Arquitectura', 'Proyecto/Entregables'), F('100017-CXYZ001-131-XX-RP-AR-000002.pdf', '270. Cuadro de Acabados', 'Proyecto/Entregables'),
    F('100017-CXYZ001-131-XX-RP-ST-000003.pdf', '301. Memoria de Cálculo de Estructuras', 'Proyecto/Entregables'), F('100017-CXYZ001-131-XX-RP-AR-000004.pdf', '280. Programa Médico Arquitectónico', 'Proyecto/Entregables'),
    F('100017-CXYZ001-131-XX-RP-GE-000005.pdf', '310. Estudio de Mecánica de Suelos', 'Proyecto/Entregables'), F('100017-CXYZ001-131-XX-RP-AR-000006.pdf', '290. Informe de Compatibilización', 'Proyecto/Entregables'),
    F('100017-CXYZ001-131-XX-SP-EE-000007.pdf', '320. Especificaciones Técnicas de Instalaciones Eléctricas', 'Proyecto/Entregables'), F('100017-CXYZ001-131-XX-PH-AR-000008.jpg', '', 'Proyecto/Fotos'),
    F('100017-CXYZ001-131-ZZ-MD-AR-000009.rvt', '', 'Proyecto/Modelos'), F('100017-CXYZ001-131-XX-PL-BM-000010.pdf', '330. Plan de Ejecución BIM', 'Proyecto/Entregables'),
    F('100017-CXYZ001-131-DM-AR-000011.pdf', 'Memoria descriptiva', 'Proyecto/Entregables'), F('100017-CXYZ001-131-XX-AR-DM-000012.pdf', '', 'Proyecto/Entregables'),
    F('100017-CXYZ001-131-XX-RP-AR-000013.pdf', '295. Cargo de Entrega de Documentos', 'Proyecto/Entregables'), F('100017-CXYZ001-999-XX-DM-AR-000014.pdf', 'Memoria descriptiva', 'Proyecto/Entregables')];
  const P3 = [F('100114-CVIA1-250-XXX-PLA-VIA-E3-000001.pdf', 'Plano de planta y perfil', 'Proyecto/Planos'), F('100114-CXYZ001-250-XX-DM-CV-000002.pdf', 'Memoria descriptiva', 'Proyecto/Memorias'),
    F('100114-CXYZ001-250-XX-RP-CV-000003.pdf', '', 'Proyecto/Memorias'), F('Informe mensual octubre.docx', '', 'Proyecto/Informes')];
  const PROYS = [['b.p1', '100022-HOSPITAL MODELO', P1], ['b.p2', '100017-CENTRO DE SALUD SECHURA', P2], ['b.p3', '100114-CARRETERA OTUZCO - USQUIL', P3]];
  fs.writeFileSync(path.join(datos, 'portal-proyectos.json'), JSON.stringify({ proyectos: PROYS.map(([id, nombre]) => ({ id, nombre, hub: 'b.h', nube: 'ANIN' })) }));
  for (const [id, nombre, filas] of PROYS) fs.writeFileSync(path.join(datos, 'portal-forma', id + '.json'), JSON.stringify({ DF: { filas, revs: [], proys: [{ id, nombre, hub: 'b.h', hubNombre: 'ANIN' }], conEstado: true }, incid: [], flujos: [], hoy: '2026-11-03', fecha: '2026-11-03T08:00:00Z', quien: 'Erick', hub: 'b.h', archivos: filas.length, incidencias: 0, completitud: { completo: true } }));
  const aps = http.createServer((q, r) => { r.writeHead(404, { 'Content-Type': 'application/json' }); r.end('{"message":"no"}'); });
  await new Promise(r => aps.listen(0, '127.0.0.1', r));
  const B = 'http://127.0.0.1:' + puerto;
  const env = Object.assign({}, process.env, { PORT: String(puerto), DATOS_DIR: datos, HORA_CIERRE: '24', HORA_APERTURA: '0', ADMIN_USER: 'admin', ADMIN_PASS: 'clave-de-prueba', APS_API_BASE: 'http://127.0.0.1:' + aps.address().port, PRUEBA_SESION: '1',
    VISOR_MAESTRO: 'MIEMBRO1:clave-m', SESSION_SECRET: 'secreto-de-sesion-de-prueba-v440' });
  delete env.GH_TOKEN; delete env.GH_REPO; delete env.VISOR_ACCESO;
  const envoltorio = path.join(process.cwd(), '_srv-prueba-v440.js');
  fs.writeFileSync(envoltorio, srv.replace("const API_BASE = 'https://developer.api.autodesk.com';", "const API_BASE = process.env.APS_API_BASE || 'https://developer.api.autodesk.com';"));
  const pr = cp.spawn(process.execPath, [envoltorio], { env, cwd: process.cwd() }); let log = ''; pr.stdout.on('data', t => { log += t; }); pr.stderr.on('data', t => { log += t; });
  const pide = (r) => new Promise((resv) => { const q = http.request({ host: '127.0.0.1', port: puerto, path: r, timeout: 4000 }, (x) => { let b = ''; x.on('data', c => { b += c; }); x.on('end', () => resv({ s: x.statusCode, b })); }); q.on('error', () => resv({ s: 0, b: '' })); q.on('timeout', () => { q.destroy(); resv({ s: 0, b: '' }); }); q.end(); });
  let listo = false; for (let i = 0; i < 80 && !listo; i++) { await new Promise(r => setTimeout(r, 500)); listo = (await pide('/acceso')).s === 200; }
  ok(listo, 'el servidor arranca');
  const anon = await pide('/api/gestion/codificacion.js');
  fs.writeFileSync(path.join(datos, 'conf.json'), JSON.stringify({ B, SAL: SALIDA, DL: datos }));
  fs.writeFileSync(path.join(datos, 'v.py'), String.raw`from playwright.sync_api import sync_playwright
import json,sys
C=json.load(open(sys.argv[1])); B=C["B"]; SAL=C["SAL"]
R={"err":[],"errM":[]}
FILAS="()=>{const hs=[...document.querySelectorAll('#gpCuerpo h3.cdSec')]; const h=hs.find(x=>/^Los archivos/.test(x.innerText)); if(!h) return null; let t=h.nextElementSibling; while(t && !t.querySelector('table')) t=t.nextElementSibling; return t?[...t.querySelectorAll('tr')].slice(1).map(tr=>({p:tr.children[0].innerText, a:tr.children[1].querySelector('b').innerText, partes:[...tr.children[2].querySelectorAll('.cdS')].map(s=>s.innerText+':'+s.className.replace('cdS ','')), lee:tr.children[3].innerText, cont:tr.children[4].innerText.split('\\n')[0], tipo:tr.children[5].innerText.split('\\n')[0], esp:tr.children[6].innerText.split('\\n')[0]})):[]}"
KPIS="()=>[...document.querySelectorAll('#gpCuerpo .gpKpi')].map(k=>k.innerText.replace(/\\s+/g,' '))"
GRAF="(id)=>{const c=document.querySelector('#gpCuerpo [data-caja=\"'+id+'\"]'); return c?[...c.querySelectorAll('[data-graf]')].map(g=>g.getAttribute('data-k')+'='+g.querySelector('title').textContent.split(': ').pop()):null}"
with sync_playwright() as p:
  b=p.chromium.launch()
  ctx=b.new_context(viewport={"width":1600,"height":1000}, accept_downloads=True)
  ctx.request.post(B+"/api/acceso/admin", data={"usuario":"admin","clave":"clave-de-prueba"})
  ctx.request.post(B+"/api/__prueba/sesion-autodesk", data={"token":"tk-a","nombre":"Erick","portal":True})
  R["estatico"]=[ctx.request.get(B+u).text().count("function cdPestana") for u in ["/gestion-codificacion.js","/js/gestion-codificacion.js","/public/gestion-codificacion.js"]]
  pg=ctx.new_page(); pg.on("pageerror", lambda x: R["err"].append(str(x)[:300]))
  pg.goto(B+"/portal.html")
  pg.wait_for_function("typeof gpAbre==='function' && PO.rolLeido===true && PO.portCarga && PO.portCarga.hechos===3", timeout=60000)
  R["antes"]=pg.evaluate("typeof cdPestana")
  pg.click("#pGestion"); pg.wait_for_selector("#gpVentana table.gpT", timeout=30000)
  R["pests"]=pg.evaluate("[...document.querySelectorAll('#gpPests button')].map(b=>b.innerText.replace(/\\d+$/,'').trim())")
  pg.click("[data-gpt='codif']"); pg.wait_for_selector("#gpCuerpo [data-caja='gp-cdo']", timeout=20000); pg.wait_for_timeout(300)
  R["despues"]=pg.evaluate("typeof cdPestana")
  R["kpis"]=pg.evaluate(KPIS)
  R["graf"]={k:pg.evaluate("("+GRAF+")('"+k+"')") for k in ["gp-cdp","gp-cdo","gp-cde","gp-cdt","gp-cdc"]}
  R["zoomBtns"]=pg.evaluate("document.querySelectorAll('#gpCuerpo [data-zoom^=\"gp-cd\"]').length")
  R["proys"]=pg.evaluate("(()=>{const h=[...document.querySelectorAll('#gpCuerpo h3.cdSec')].find(x=>x.innerText==='Cada proyecto'); let t=h.nextElementSibling; return [...t.querySelectorAll('tr')].slice(1).map(tr=>[...tr.children].slice(0,6).map(td=>td.innerText.replace(/\\s+/g,' ')).join(' | '))})()")
  R["secs"]=pg.evaluate("[...document.querySelectorAll('#gpCuerpo h3.cdSec')].map(h=>h.innerText.split('(p. ej.')[0].trim())")
  R["todos"]=len(pg.evaluate("("+FILAS+")()"))
  pg.locator("#gpVentana").screenshot(path=SAL+"/v1.440-codificacion-portafolio.png")
  pg.click("#gpCuerpo [data-graf='gp-cdo'][data-k='Falta: etapa']"); pg.wait_for_timeout(300)
  R["etapa"]=pg.evaluate("("+FILAS+")()"); R["chip"]=pg.inner_text("#gpCuerpo .gpChip:has([data-gpa='cdQuita'])")
  pg.click("[data-gpa='cdQuita']"); pg.wait_for_timeout(300)
  pg.click("#gpCuerpo [data-zoom='gp-cdt']"); pg.wait_for_selector("#gpZoom svg", timeout=5000)
  R["zoom"]={"titulo":pg.inner_text("#gpZoom .gpCab b"), "resize":pg.evaluate("getComputedStyle(document.getElementById('gpZoom')).resize")}
  pg.click("#gpZoom [data-graf='gp-cdt'][data-k='RP']"); pg.wait_for_timeout(300)
  R["rp"]=pg.evaluate("("+FILAS+")()")
  R["zoomSel"]=pg.evaluate("[...document.querySelectorAll('#gpZoom [data-graf]')].filter(g=>g.getAttribute('opacity')!=='0.3').map(g=>g.getAttribute('data-k'))")
  pg.click("#gpZoom [data-gpm='x']"); pg.click("[data-gpa='cdQuita']"); pg.wait_for_timeout(300)
  pg.select_option("#gpCuerpo [data-gpf='cdPid']", "b.p2"); pg.wait_for_timeout(400)
  R["p2"]={"kpis":pg.evaluate(KPIS), "secs":pg.evaluate("[...document.querySelectorAll('#gpCuerpo h3.cdSec')].map(h=>h.innerText.split('(p. ej.')[0].trim())"), "est":pg.evaluate("(()=>{const s=document.querySelector('#gpCuerpo [data-gpf=\"cdEst\"]'); return s?s.options[s.selectedIndex].text:''})()"),
    "tipoFila":pg.evaluate("(()=>{const td=[...document.querySelectorAll('#gpCuerpo table.cdT td')].find(t=>t.innerText.startsWith('RP\\n')); const tr=td&&td.parentElement; return tr?{conts:[...tr.children[1].querySelectorAll('.cdS')].map(s=>s.childNodes[0].textContent+':'+s.className.replace('cdS cdV ','')), n:tr.children[2].innerText}:null})()"),
    "posTipo":pg.evaluate("[...document.querySelectorAll('#gpCuerpo [data-gpa^=\"cdPos|p11|tipo|\"]')].map(s=>s.innerText.replace(/\\s+/g,''))"), "car":pg.evaluate("("+GRAF+")('gp-cdk')")}
  pg.locator("#gpVentana").screenshot(path=SAL+"/v1.440-codificacion-paquete11.png")
  pg.evaluate("(()=>{const h=[...document.querySelectorAll('#gpCuerpo h3.cdSec')].find(x=>/^Cada parte/.test(x.innerText)); h.scrollIntoView({block:'start'})})()"); pg.wait_for_timeout(200)
  pg.locator("#gpVentana").screenshot(path=SAL+"/v1.440-codificacion-partes-y-tipos.png")
  pg.evaluate("(()=>{const h=[...document.querySelectorAll('#gpCuerpo h3.cdSec')].find(x=>/^Los archivos/.test(x.innerText)); h.scrollIntoView({block:'start'})})()"); pg.wait_for_timeout(200)
  pg.locator("#gpVentana").screenshot(path=SAL+"/v1.440-codificacion-archivos.png")
  pg.evaluate("document.getElementById('gpCuerpo').scrollTop=0")
  pg.click("#gpCuerpo [data-gpa='cdPos|p11|tipo|RP']"); pg.wait_for_timeout(300)
  R["p2rp"]=len(pg.evaluate("("+FILAS+")()"))
  pg.click("#gpCuerpo [data-gpa='cdPos|p11|tipo|RP']"); pg.wait_for_timeout(300)
  pg.click("#gpCuerpo [data-gpa='cdTC|RP|Cuadro (acabados, áreas, vanos...)']"); pg.wait_for_timeout(300)
  R["p2cuadro"]=pg.evaluate("("+FILAS+")()")
  pg.click("[data-gpa='cdQuita']"); pg.wait_for_timeout(300)
  pg.fill("#gpCuerpo [data-gpf='cdQ']", "suelos"); pg.wait_for_timeout(800)
  R["busca"]=[f["a"] for f in pg.evaluate("("+FILAS+")()")]
  pg.fill("#gpCuerpo [data-gpf='cdQ']", ""); pg.wait_for_timeout(800)
  with pg.expect_download() as dl: pg.click("#gpCuerpo [data-gpa='cdExcel']")
  R["excel"]=dl.value.suggested_filename; dl.value.save_as(C["DL"]+"/p2.xlsx")
  pg.select_option("#gpCuerpo [data-gpf='cdPid']", "b.p3"); pg.wait_for_timeout(400)
  R["p3a"]={"kpis":pg.evaluate(KPIS), "filas":pg.evaluate("("+FILAS+")()")}
  pg.select_option("#gpCuerpo [data-gpf='cdEst']", "p11"); pg.wait_for_function("CD.cfg && CD.cfg.estandar && CD.cfg.estandar['b.p3']==='p11' && !!document.querySelector('#gpCuerpo [data-gpf=\"cdEst\"]')", timeout=10000); pg.wait_for_timeout(300)
  R["p3b"]={"kpis":pg.evaluate(KPIS), "filas":pg.evaluate("("+FILAS+")()"), "srv":ctx.request.get(B+"/api/gestion/codificacion").json()}
  pg.select_option("#gpCuerpo [data-gpf='cdEst']", ""); pg.wait_for_function("CD.cfg && CD.cfg.estandar && !CD.cfg.estandar['b.p3']", timeout=10000); pg.wait_for_timeout(300)
  R["p3c"]={"kpis":pg.evaluate(KPIS), "srv":ctx.request.get(B+"/api/gestion/codificacion").json()}
  pg.select_option("#gpCuerpo [data-gpf='cdPid']", ""); pg.wait_for_timeout(400)
  with pg.expect_download() as dl: pg.click("#gpCuerpo [data-gpa='cdExcel']")
  R["excel2"]=dl.value.suggested_filename; dl.value.save_as(C["DL"]+"/todo.xlsx")
  pg.click("[data-gpt='ficha']"); pg.wait_for_timeout(300); pg.click("[data-gpt='codif']"); pg.wait_for_selector("#gpCuerpo [data-caja='gp-cdo']", timeout=10000)
  R["vuelve"]=pg.evaluate(KPIS)[0]
  # el miembro no ve la pestaña ni puede traer su código ni el estándar
  c2=b.new_context(viewport={"width":1400,"height":900})
  c2.request.post(B+"/api/acceso/entrar", data={"codigo":"MIEMBRO1","clave":"clave-m"}); c2.request.post(B+"/api/__prueba/sesion-autodesk", data={"token":"tk-m","nombre":"Beto","portal":True})
  pm=c2.new_page(); pm.on("pageerror", lambda x: R["errM"].append(str(x)[:300]))
  pm.goto(B+"/portal.html"); pm.wait_for_function("typeof gpAbre==='function' && PO.rolLeido===true && PO.portCarga && PO.portCarga.hechos===3", timeout=60000)
  pm.click("#pGestion"); pm.wait_for_selector("#gpVentana table.gpT", timeout=30000)
  pm.evaluate("GP.pest='codif'; gpPinta()"); pm.wait_for_timeout(300)
  R["miembro"]={"pests":pm.evaluate("[...document.querySelectorAll('#gpPests button')].map(b=>b.innerText.replace(/\\d+$/,'').trim())"), "pest":pm.evaluate("GP.pest"), "cd":pm.evaluate("typeof cdPestana"),
    "js":c2.request.get(B+"/api/gestion/codificacion.js").status, "cfg":c2.request.get(B+"/api/gestion/codificacion").status,
    "post":c2.request.post(B+"/api/gestion/codificacion", data={"pid":"b.p1","estandar":"p11"}).status, "gestion":c2.request.get(B+"/api/gestion").status}
  b.close()
print(json.dumps(R))
`);
  const salida = await new Promise((resv) => { const pp = cp.spawn('python3', [path.join(datos, 'v.py'), path.join(datos, 'conf.json')]); let so = '', se = ''; pp.stdout.on('data', t => { so += t; }); pp.stderr.on('data', t => { se += t; }); pp.on('close', () => resv({ so, se })); });
  let V = null; try { V = JSON.parse(salida.so.trim().split('\n').pop()); } catch (x) { V = null; }
  const X = require('./public/vendor/xlsx.full.min.js');
  const libro = (n) => { try { const wb = X.read(fs.readFileSync(path.join(datos, n)), { type: 'buffer' }); const o = {}; for (const s of wb.SheetNames) o[s] = X.utils.sheet_to_json(wb.Sheets[s], { header: 1 }); return o; } catch (x) { return null; } };
  const xl2 = libro('p2.xlsx'), xlT = libro('todo.xlsx');
  const cfgFinal = (() => { try { return JSON.parse(fs.readFileSync(path.join(datos, 'gestion', 'codificacion.json'), 'utf8')); } catch (x) { return null; } })();
  pr.kill(); aps.close(); try { fs.unlinkSync(envoltorio); } catch (x) {}
  if (!V) { ok(false, 'el portal se abrió en el navegador'); console.log(salida.se.slice(-3000), log.slice(-1500)); }
  else {
    ok(!V.err.length && !V.errM.length, 'sin errores de JavaScript' + (V.err.length || V.errM.length ? ': ' + V.err.concat(V.errM).join(' | ') : ''));
    ok(anon.s !== 200 && !/cdPestana/.test(anon.b) && (V.estatico || []).every(n => n === 0), 'sin sesión, el código del mapeo no se entrega; tampoco sale como archivo suelto (ni en / ni en /js/)');
    ok(V.antes === 'undefined' && (V.pests || []).includes('Codificación') && V.despues === 'function', 'el administrador ve la pestaña «Codificación» en «Gestión del portafolio»; su código llega recién al abrirla');
    const kp = V.kpis || [];
    ok(kp[0] === '35 archivos en 3 proyecto(s)' && /^94[,.]3 % con código \(33\)/.test(kp[1]) && /^60 % cumplen su estándar \(21\)/.test(kp[2]) && /\(17 de 23\)$/.test(kp[3]) && /\(9 de 10\)$/.test(kp[4]) && /^2 con un código repetido/.test(kp[5]),
       'los indicadores de todo el portafolio: ' + kp.join(' · '));
    const G = V.graf || {};
    ok((G['gp-cdp'] || []).join(',') === '100022-HOSPITAL MODELO=9,100114-CARRETERA OTUZCO - USQUIL=3,100017-CENTRO DE SALUD SECHURA=2' && (G['gp-cdo'] || []).includes('Falta: etapa=3') && (G['gp-cdo'] || []).includes('Tipo no acorde al contenido=6') &&
       (G['gp-cdo'] || []).includes('Encaja mejor en Paquete 11=2') && (G['gp-cde'] || [])[0] === 'N6-A4N3-N3-A2-A2-A2-N6=15' && (G['gp-cdt'] || []).includes('RP=7') && (G['gp-cdc'] || []).includes('Memoria descriptiva=5') && V.zoomBtns === 5,
       'cinco gráficos que se agrandan: por proyecto, qué se observa, las estructuras, el tipo puesto y el contenido leído (' + (G['gp-cdo'] || []).slice(0, 6).join(', ') + '…)');
    ok((V.proys || []).length === 3 && /^100114-CARRETERA OTUZCO - USQUIL \| Librería Maestra ANIN automático · código 100114 \| todas \| 4 \| 75 % \| 25 %/.test(V.proys[0]) && /^100017-CENTRO DE SALUD SECHURA \| Paquete 11 \(GHEMET\) automático/.test(V.proys[2]),
       '«Cada proyecto», del que menos cumple al que más; Sechura con el Paquete 11 (automático, por su nombre): ' + (V.proys || []).join(' // ').slice(0, 260));
    ok((V.secs || []).join('|') === 'Cada proyecto|Cada parte del código — Librería Maestra de Nomenclaturas de ANIN (DOCPG002 V03)|Cada parte del código — Codificación del Paquete 11 (Sechura, Talara y Máncora)|El tipo de documento y lo que contiene (verde: acorde · rojo: no acorde · gris: sin juicio, porque no se reconoce el contenido o el estándar no tiene tipo para él)|Los archivos (35)',
       '   y debajo: cada parte del código de los dos estándares, el tipo y lo que contiene, y los archivos (' + V.todos + ')');
    const et = V.etapa || [];
    const e1 = et.find(f => f.a === '100022-CCAB1-106-B01-PLA-ARQ-000003.pdf') || {};
    ok(et.length === 3 && e1.lee === 'Le falta etapa' && (e1.partes || []).includes('—:cdFalta') && et.filter(f => /CXYZ001-250/.test(f.a)).length === 2 && /Falta: etapa/.test(V.chip || ''),
       'clic en «Falta: etapa»: los 3 archivos sin etapa (el del hospital y los 2 de Otuzco con el formato del Paquete 11), con sus partes en colores y la que falta marcada');
    const rp = V.rp || [];
    ok(V.zoom && V.zoom.resize === 'both' && /Tipo de documento puesto/.test(V.zoom.titulo) && rp.length === 7 && rp.every(f => /-XX-RP-/.test(f.a)) && (V.zoomSel || []).join(',') === 'RP',
       '«Ver en grande» (movible y de tamaño libre) y desde allí también filtra: RP, sus 7 archivos (6 de Sechura y 1 de Otuzco)');
    const p2 = V.p2 || {};
    ok(/^14 archivos/.test((p2.kpis || [])[0] || '') && /^85,7 % cumplen|^85.7 % cumplen/.test((p2.kpis || [])[2] || '') && /\(8 de 13\)$/.test((p2.kpis || [])[3] || '') && /^Automático: Paquete 11/.test(p2.est || '') &&
       (p2.secs || []).some(s => /^Cada parte del código — Codificación del Paquete 11/.test(s)) && !(p2.secs || []).some(s => /Librería Maestra de Nomenclaturas/.test(s)),
       'Sechura (Paquete 11): ' + (p2.kpis || []).slice(0, 4).join(' · ') + '; «Estándar: ' + p2.est + '»');
    const tf = p2.tipoFila || {};
    ok(tf.conts && tf.conts.length === 6 && tf.conts.includes('Informe:cdOk') && tf.conts.includes('Cuadro (acabados, áreas, vanos...):cdMal') && tf.conts.includes('Memoria de cálculo:cdMal') && tf.conts.includes('Carta / oficio / cargo:cdMal') && /^6/.test(tf.n || ''),
       '   «El tipo de documento y lo que contiene»: RP puesto a 6 contenidos distintos (' + (tf.conts || []).join(', ') + ')');
    ok((p2.posTipo || []).join(',') === 'RP6,DM3,SP1,PH1,MD1,PL1,AR1' && (p2.car || []).length >= 1 && V.p2rp === 6 && (V.p2cuadro || []).length === 1 && /Cuadro/.test((V.p2cuadro[0] || {}).cont || '') && (V.p2cuadro[0] || {}).tipo === 'No',
       '   cada parte con sus valores (clic en RP: sus 6 archivos; clic en «RP → Cuadro»: el cuadro de acabados, con su tipo no acorde)');
    ok((V.busca || []).join(',') === '100017-CXYZ001-131-XX-RP-GE-000005.pdf', '   «Buscar» en el nombre, la descripción o la carpeta («suelos»)');
    ok(/^codificacion-documentos-100017-CENTRO-DE-SALUD-SECHURA-\d{4}-\d{2}-\d{2}\.xlsx$/.test(V.excel || '') && xl2 && Object.keys(xl2).join('|') === 'Documentos|Por proyecto|Partes del código|Tipo y contenido|Descripciones no reconocidas|Estructuras|Tablas' &&
       xl2.Documentos.length === 15 && xl2.Documentos[0].includes('Tipo acorde al contenido') && xl2.Documentos.some(f => f[3] === '100017-CXYZ001-131-XX-RP-AR-000002.pdf' && f[14] === 'RP' && f[25] === 'Cuadro (acabados, áreas, vanos...)' && f[27] === 'No'),
       '«Exportar el mapeo a Excel» (el proyecto): ' + V.excel + ' — siete hojas, cada archivo con sus partes, su significado, lo observado y su contenido');
    ok(/^codificacion-documentos-portafolio-/.test(V.excel2 || '') && xlT && xlT.Documentos.length === 36 && xlT['Por proyecto'].length === 4 && xlT.Tablas.length > 250 && xlT['Partes del código'].length > 40,
       '   todo el portafolio: ' + (xlT ? (xlT.Documentos.length - 1) + ' archivos, ' + (xlT['Partes del código'].length - 1) + ' valores de las partes, ' + (xlT.Tablas.length - 1) + ' códigos de las tablas' : 'sin Excel'));
    const a3 = V.p3a || {}, b3 = V.p3b || {}, c3 = V.p3c || {};
    ok(/^25 % cumplen/.test((a3.kpis || [])[2] || '') && (a3.filas || []).filter(f => /Encaja mejor en paquete 11/i.test(f.lee)).length === 2 &&
       /^50 % cumplen/.test((b3.kpis || [])[2] || '') && JSON.stringify((b3.srv || {}).estandar) === '{"b.p3":"p11"}' && /^25 % cumplen/.test((c3.kpis || [])[2] || '') && JSON.stringify((c3.srv || {}).estandar) === '{}' &&
       cfgFinal && cfgFinal['e:b.p3'] && cfgFinal['e:b.p3'].est === '' && cfgFinal['e:b.p3'].quien,
       'Otuzco: 2 archivos «encajan mejor en el Paquete 11»; al elegir «Paquete 11» se guarda (solo el administrador) y se recalcula (25 % → 50 %); «Automático» lo devuelve');
    ok(V.vuelve === '35 archivos en 3 proyecto(s)', '   al volver a la pestaña, sigue igual (sin volver a traer el código)');
    const mi = V.miembro || {};
    ok(mi.pests && !mi.pests.includes('Codificación') && mi.pests.includes('Estado del portafolio') && mi.pest === 'ficha' && mi.cd === 'undefined' && mi.js === 403 && mi.cfg === 403 && mi.post === 403 && mi.gestion === 200,
       'un miembro usa la gestión, pero no ve «Codificación», no recibe su código (403) ni ve ni cambia el estándar (403)');
    ok(fs.existsSync(path.join(SALIDA, 'v1.440-codificacion-portafolio.png')) && fs.existsSync(path.join(SALIDA, 'v1.440-codificacion-paquete11.png')) && fs.existsSync(path.join(SALIDA, 'v1.440-codificacion-partes-y-tipos.png')) && fs.existsSync(path.join(SALIDA, 'v1.440-codificacion-archivos.png')),
       'capturas: v1.440-codificacion-portafolio.png, -paquete11.png, -partes-y-tipos.png y -archivos.png');
  }
  fs.rmSync(datos, { recursive: true, force: true });
  if (fallos) { console.log('\n== ' + fallos + ' FALLOS =='); process.exit(1); }
  console.log('\n== v1.440 EN ORDEN ==');
})().catch(x => { console.log('FALLO (excepcion): ' + (x && x.stack || x)); process.exit(1); });
