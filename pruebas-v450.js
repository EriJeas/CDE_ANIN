/*
 * BATERIA v1.450 — LA CARPETA DE UN PROYECTO CON UNA SUBCARPETA POR MES, LAS REPETIDAS Y LA EVOLUCION POR REPORTE DEL DOCUMENT CONTROL.
 *
 * Erick (7/11/2026), con la carpeta de un hospital (31 reportes semanales del document control, de junio a octubre, una subcarpeta por mes):
 * «en el visor hay más de un proyecto cargado, quiero saber si es lo que ha reconocido el visor o si realmente a mi DC se le ha pasado» y
 * «quiero ver una gráfica que muestre el avance conforme lo que va subiendo mi DC semanalmente... este ejemplo llevarlo a cada excel que mi
 * DC extrae de aconex». Se prueba (reportes inventados en el formato del document control; personas, numeros y contratos de mentira):
 *   1. lo puro: la fecha de un reporte por el nombre de su Excel; que subcarpetas son tiempos (meses, semanas); la carpeta de un proyecto
 *      con sus meses (y cambiarla a «un proyecto por subcarpeta»); las repetidas dentro de lo que se importa (queda la del reporte mas
 *      reciente, con la carga del primero donde aparecio); el reporte de cada Excel y su carga (aunque no agregue nada); el estado «sin su
 *      reporte»; las columnas de la evolucion (por fecha; por semana en el portafolio), sus series (estado, tipo, contrato), lo que elige
 *      cada clic (un tramo, una fecha, la leyenda, las que entraron o salieron); juntar las repetidas que ya estaban; el servidor (guarda el
 *      reporte de una carga, la acepta con solo su reporte, lo limpia, lo entrega y la quita);
 *   2. en un navegador, con el servidor real: «Juntar repetidas» (el aviso, la ventana, queda la del reporte mas reciente con lo que le
 *      faltaba); la carpeta con sus meses reconocida como un proyecto (y el cambio, recordado); importar: las repetidas se juntan, una carga
 *      por Excel con su reporte; la evolucion (columnas, abiertas y todo, entraron y salieron, los avisos de alcance y de contratos); cada
 *      clic filtra la tabla y los demas graficos, y los filtros del registro filtran la evolucion; el color por tipo; se agranda y en grande
 *      tambien filtra; «Excel cargados» dice su reporte; quitar un Excel quita su columna; dentro de un proyecto tambien esta; sin errores.
 */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process'), http = require('http');
let fallos = 0;
const ok = (c, m) => { if (c) console.log('  OK  ' + m); else { console.log('FALLO ' + m); fallos++; } };
const srv = fs.readFileSync('server.js', 'utf8'), gp = fs.readFileSync('public/js/gestion-portafolio.js', 'utf8'), gs = fs.readFileSync('gestion-servidor.js', 'utf8'), html = fs.readFileSync('public/portal.html', 'utf8');
const SALIDA = fs.existsSync('/mnt/user-data/outputs') ? '/mnt/user-data/outputs' : os.tmpdir();
global.poBarras = () => ''; global.poCab = () => '';
const M = require('./public/js/gestion-portafolio.js'), GS = require('./gestion-servidor.js'), X = require('./public/vendor/xlsx.full.min.js');

console.log('--- 0. Donde esta cada cosa ---');
ok(gp.includes("gpEvolucionHtml(V, S) + gpRepVeHtml(C, V, S) + poBarras(porE, 'Relojes por estado (clic: filtra)'") && gp.includes("const tit = 'Evolución por reporte del document control';"),   // (v1.452: + el reporte que se ve)
   'la evolucion va arriba en los graficos del registro (v1.451: despues del avance), a todo lo ancho');
ok(gp.includes('<button data-gpa="regJunta"') && gp.includes('regJunta: () => gpJuntaVentana(C),') && gp.includes('data-gpcp="modo"') && gp.includes("['repetidas', 'Repetidas en estos Excel']"),
   '«Juntar repetidas» (cuando las hay), el cambio de la carpeta (meses de un proyecto) y «Ver: Repetidas en estos Excel» al importar');
ok(gs.includes('function gsReporte(o) {') && gs.includes('const GS_MAX_CARGAS = 1000'), 'el servidor guarda el reporte de cada carga y guarda hasta 1000 cargas');
ok(/js\/gestion-portafolio\.js\?v=548/.test(html), 'token de cache 548');

console.log('--- 1. Lo puro ---');
{
  const F = M.gpFechaReporte;
  ok(F('REPORTE_COM_HM-03072026.xlsx') === '2026-07-03' && F('ExportMailAll-20261104_06-23.xlsx') === '2026-11-04' && F('Reporte 2026-10-02.xlsx') === '2026-10-02' && F('R_02.10.2026.xls') === '2026-10-02' &&
     F('R-20122026.xlsx') === '2026-12-20' && F('sin fecha.xlsx') === '' && F('R-31022026.xlsx') === '' && F('R-03072026_10-07-2026.xlsx') === '2026-07-10',
     'la fecha de un reporte por su nombre: DDMMAAAA, AAAAMMDD, con guiones o puntos; la ultima del nombre; nada si no es una fecha valida');
  const T = M.gpLocEsTiempo;
  ok(['JULIO', 'SETIEMBRE', 'Septiembre 2026', 'oct', '07 JULIO', '2026-10', '10-2026', '2026', 'Semana 38', 'S38', 'Q3 2026', '20261004'].every(T) && !['Hospital Modelo', 'Otra obra', 'Planos', 'ECC', 'Junio Torres'].some(T),
     'que subcarpetas son tiempos: meses (tambien «SETIEMBRE» y abreviados), años, meses con año, semanas, trimestres; no los nombres de proyectos');
  const lista = [{ rel: 'HOSPITAL MODELO/SETIEMBRE/REPORTE_COM_HM-04092026.xlsx', size: 5, mod: 4 }, { rel: 'HOSPITAL MODELO/JULIO/REPORTE_COM_HM-10072026.xlsx', size: 2, mod: 2 },
    { rel: 'HOSPITAL MODELO/JULIO/REPORTE_COM_HM-03072026.xlsx', size: 1, mod: 1 }, { rel: 'HOSPITAL MODELO/AGOSTO/REPORTE_COM_HM-07082026.xlsx', size: 3, mod: 3 },
    { rel: 'HOSPITAL MODELO/AGOSTO/~$REPORTE.xlsx', size: 1, mod: 1 }, { rel: 'HOSPITAL MODELO/resumen.xlsx', size: 1, mod: 9e12 }];
  const E = M.gpLocEstructura(lista);
  ok(E.modo === 'uno' && E.auto && E.subs.length === 1 && E.subs[0].nombre === 'HOSPITAL MODELO' && E.subs[0].esRaiz && E.subs[0].partes.join() === 'AGOSTO,JULIO,SETIEMBRE' && !E.sueltos.length && E.otros === 1 &&
     E.subs[0].archivos.map(a => a.ruta + ':' + a.nombre.slice(-13, -5)).join(' ') === 'JULIO:03072026 JULIO:10072026 AGOSTO:07082026 SETIEMBRE:04092026 :resumen' &&
     E.subs[0].archivos[0].id === 'loc.' + M.gpLocHuella('HOSPITAL MODELO/JULIO/REPORTE_COM_HM-03072026.xlsx'),
     'la carpeta de un proyecto con una subcarpeta por mes: es UN proyecto (la carpeta), cada Excel con su mes, ordenados por la fecha del reporte (la misma huella)');
  const E2 = M.gpLocEstructura(lista, 'varios'), E3 = M.gpLocEstructura([{ rel: 'DC/Hospital Modelo/a.xlsx' }, { rel: 'DC/Otra obra/b.xlsx' }]), E4 = M.gpLocEstructura([{ rel: 'DC/Hospital Modelo/a.xlsx' }, { rel: 'DC/Otra obra/b.xlsx' }], 'uno');
  ok(E2.modo === 'varios' && E2.subs.map(s => s.nombre).join() === 'AGOSTO,JULIO,SETIEMBRE' && E2.sueltos.length === 1 && E3.modo === 'varios' && E3.subs.length === 2 && E4.modo === 'uno' && E4.subs[0].archivos.length === 2,
     '   se cambia a mano: «un proyecto por subcarpeta» (los meses como proyectos) o «un proyecto» (subcarpetas con nombres de proyectos); las subcarpetas con nombres de proyectos siguen siendo proyectos');
  // las repetidas dentro de lo que se importa
  const D = { registro: [], proys: { p1: {} } };
  const fila = (ref, est, rep, arch, tipo) => ({ ref, asunto: 'HM - asunto ' + ref, tipo: tipo || '(ECC) Comunicación del Contratista', de: 'Juan Pérez', org: 'CONSTRUCTORA DEL SUR S.A.', fecha: '2026-06-20', vence: '2026-07-20', estadoAconex: est, reporte: rep, archivo: arch, archivoId: 'loc.' + arch });
  const filas = [fila('HM-1', 'Pendiente', '2026-07-03', 'a'), fila('HM-2', 'Pendiente', '2026-07-03', 'a'), fila('HM-2', 'Pendiente', '2026-07-03', 'a'), fila('HM-4', 'Respondido', '2026-07-03', 'a'),
    fila('HM-1', 'Respondido', '2026-07-10', 'b'), fila('HM-3', 'Vencido', '2026-07-10', 'b')];
  const c = M.gpCandidatos(filas, 'p1', D, new Set(), 'excel'), ver = c.map(x => x.ref + (x.lote ? ':rep' : '') + (x.sel ? ':m' : '') + (x.primero ? ':1º' + x.primero.archivo : '')).join(' ');
  ok(ver === 'HM-1:rep HM-2:rep HM-2:m HM-4 HM-1:m:1ºa HM-3:m' && c[4].estadoAconex === 'Respondido' && !c[4].dup,
     'las repetidas en lo que se importa (otro reporte o la misma fila dos veces): queda la del reporte mas reciente (su estado), marcada si en algun reporte estuvo abierta, con la carga del primer Excel donde aparecio');
  const R = M.gpReportesDeFilas(filas, c, { archivos: [{ i: 'loc.a', fecha: '2026-07-03' }] }, '2026-11-07');
  ok(R.size === 2 && R.get('loc.a').fecha === '2026-07-03' && R.get('loc.a').filas === 4 && JSON.stringify(R.get('loc.a').g) === '[["p1","Pendiente","(ECC) Comunicación del Contratista",["HM-1","HM-2"],"ECC"],["p1","Respondido","(ECC) Comunicación del Contratista",["HM-4"],"ECC"]]' &&
     R.get('loc.b').fecha === '2026-07-10',
     'el reporte de cada Excel: su fecha, sus filas y sus comunicaciones distintas por proyecto, estado en Aconex, tipo y contrato (entren o no al registro)');
  const A = M.gpArmaCargas([{ id: 'r1', pid: 'p1', a: M.gpArchDe(c[4].primero) }], [], [], { origen: 'excel', archivos: [{ i: 'loc.a', nombre: 'a.xlsx' }, { i: 'loc.b', nombre: 'b.xlsx' }] }, 7, (() => { let n = 0; return () => 'ca' + n++; })(), R);
  ok(A.cargas.length === 2 && A.cargas[0].item.agregados.join() === 'r1' && A.cargas[0].item.archivo === 'a.xlsx' && A.cargas[0].item.reporte.fecha === '2026-07-03' && !A.cargas[1].item.agregados.length && A.cargas[1].item.reporte.fecha === '2026-07-10' && A.cargas[1].item.pids.join() === 'p1',
     '   una carga por Excel con su reporte, tambien la del Excel que no agrega nada (su reporte cuenta para la evolucion)');
  const S1 = M.gpArmaCargas([], [], [], { origen: 'excel', archivo: 'REPORTE_COM_HM-03072026.xlsx' }, 7, () => 'caS', M.gpReportesDeFilas([fila('HM-9', 'Pendiente', '', '', '')].map(f => Object.assign(f, { archivo: '', archivoId: '' })), [{ pid: 'p1', ref: 'HM-9', estadoAconex: 'Pendiente', aconexTipo: 'X', contrato: 'ECC' }], { fecha: '2026-07-03' }, '2026-11-07'));
  ok(S1.cargas.length === 1 && S1.cargas[0].item.archivo === 'REPORTE_COM_HM-03072026.xlsx' && S1.cargas[0].item.reporte.fecha === '2026-07-03', '   un Excel suelto («Importar Excel de Aconex») tambien guarda su reporte, con la fecha de su nombre');
  const a = { id: 'loc.x', eTag: '1.1' }, cg = (o) => Object.assign({ archivoId: 'loc.x', eTag: '1.1', ids: ['r1'], quitada: 0, t: 5, lector: 2 }, o);   // (v1.455: leido con todas las hojas)
  ok(M.gpLocEstado(a, [cg()]) === 'sinReporte' && M.gpLocEstado(a, [cg(), cg({ ids: [], reporte: { fecha: '2026-07-03', g: [] }, t: 6 })]) === 'importado' && M.gpLocEstado(a, [cg({ ids: [], reporte: { fecha: 'x' } })]) === 'importado' && M.gpLocEstado(a, [cg({ eTag: '1.0', reporte: { fecha: 'x' } })]) === 'actualizado',
     'el estado «en el registro, sin su reporte» (importado antes de la v1.450: se vuelve a importar para la evolucion, sin duplicar)');
  // la evolucion
  const car = (archivo, fecha, g, o) => Object.assign({ t: 10, archivo, archivoId: 'loc.' + archivo, reporte: { fecha, g } }, o || {});
  const P = 'p1', ECC = '(ECC) Comunicación del Contratista', NCE = '(ECC) Notificación de Evento Compensable';
  const Dv = { cargas: {
    c1: car('r1', '2026-07-03', [[P, 'Pendiente', ECC, ['HM-1', 'HM-2'], 'ECC'], [P, 'Vencido', NCE, ['HM-3'], 'ECC'], [P, 'Respondido', ECC, ['HM-4'], 'ECC'], [P, 'Pendiente', '(PSC) Comunicación del Consultor', ['HM-101'], 'PSC']]),
    c2: car('r2', '2026-07-10', [[P, 'Pendiente', ECC, ['HM-1', 'HM-6'], 'ECC'], [P, 'Vencido', NCE, ['HM-3'], 'ECC']]),
    c2b: car('r2', '2026-07-10', [[P, 'Pendiente', ECC, ['HM-1'], 'ECC']], { t: 5 }),   // (una carga vieja del mismo Excel: vale la ultima)
    c3: car('r3', '2026-08-07', [[P, 'Vencido', NCE, ['HM-3'], 'ECC'], [P, 'Vencido', ECC, ['HM-6'], 'ECC'], [P, 'Pendiente', ECC, ['HM-7'], 'ECC']]),
    c4: car('r4', '2026-09-04', [[P, 'Pendiente', ECC, ['HM-7', 'HM-8'], 'ECC']]),
    cq: car('r5', '2026-09-11', [[P, 'Pendiente', ECC, ['HM-9'], 'ECC']], { quitada: 99 }),   // (quitada: no cuenta)
    c4b: car('r4b', '2026-09-04', [[P, 'Pendiente', '(PSC) Comunicación del Consultor', ['HM-102'], 'PSC']]) } };   // (el mismo dia, otro Excel: el del PSC; se suman)
  const EV = M.gpEvColumnas(Dv, '');
  ok(EV.modo === 'reporte' && EV.cols.map(x => x.etiqueta + '=' + x.items.size).join(' ') === '03/07=5 10/07=3 07/08=3 04/09=3' && EV.cols[3].archivos.join() === 'r4,r4b' && EV.cols[0].items.get('p1|hm-3').e === 'Vencido',
     'las columnas de la evolucion: una por fecha de reporte (la ultima carga de cada Excel; sin las quitadas; dos Excel del mismo dia se suman)');
  const SE = M.gpEvSeries(EV, 'abiertas', 'estado'), ST = M.gpEvSeries(EV, 'todo', 'estado'), SC = M.gpEvSeries(EV, 'abiertas', 'estado', 'ECC'), STi = M.gpEvSeries(EV, 'abiertas', 'tipo');
  const cuenta = (S, i) => [...EV.cols[i].items.values()].filter(S.pasa).length;
  ok(SE.series.join() === 'Vencido,Pendiente' && ST.series.join() === 'Vencido,Pendiente,Respondido' && [0, 1, 2, 3].map(i => cuenta(SE, i)).join() === '4,3,3,3' && cuenta(ST, 0) === 5 && [0, 3].map(i => cuenta(SC, i)).join() === '3,2' &&
     STi.series.join() === ECC + ',' + NCE + ',(PSC) Comunicación del Consultor' && STi.colorDe(ECC) !== STi.colorDe(NCE),
     '   lo que se cuenta: las abiertas (lo que traen todos los reportes) o todo; por estado o por tipo; el contrato elegido en «Por contrato»');
  const muchos = { cargas: { c: car('m', '2026-07-03', 'ABCDEFGHIJ'.split('').map((t, i) => [P, 'Pendiente', 'Tipo ' + t, Array.from({ length: 10 - i }, (_, j) => t + j), 'ECC'])) } };
  const SM = M.gpEvSeries(M.gpEvColumnas(muchos, ''), 'abiertas', 'tipo');
  ok(SM.series.length === 8 && SM.series[7] === 'Otros' && SM.otros.join() === 'Tipo H,Tipo I,Tipo J' && SM.serieDe({ t: 'Tipo J' }) === 'Otros', '   con mas de 7 tipos, los demas van juntos en «Otros» (sin inventar colores)');
  const set = (r, S) => [...M.gpEvSet(EV, r, S || SE)].sort().join();
  ok(set({ key: 'f:2026-07-10', serie: 'Pendiente' }) === 'p1|hm-1,p1|hm-6' && set({ key: 'f:2026-07-10' }) === 'p1|hm-1,p1|hm-3,p1|hm-6' && set({ serie: 'Vencido' }) === 'p1|hm-3,p1|hm-6' &&
     set({ key: 'f:2026-07-10', mov: 'entra' }) === 'p1|hm-6' && set({ key: 'f:2026-07-10', mov: 'sale' }) === 'p1|hm-101,p1|hm-2' && set({ key: 'f:2026-07-10', mov: 'sale' }, SC) === 'p1|hm-2' &&
     set({ key: 'f:2026-09-04', mov: 'sale' }) === 'p1|hm-3,p1|hm-6' && set({ key: 'f:2026-01-01' }) === '',
     '   lo que elige cada clic: un tramo (un reporte y un estado), una fecha, la leyenda (en todos los reportes), las abiertas que entraron o salieron (tambien por contrato)');
  ok(M.gpEvTxt({ key: 'f:2026-07-10', serie: 'Pendiente' }) === 'reporte del 10-jul-2026 · Pendiente' && M.gpEvTxt({ key: 'f:2026-09-04', mov: 'sale' }) === 'abiertas que salieron · reporte del 04-sep-2026' &&
     M.gpEvTxt({ serie: 'Vencido' }) === 'todos los reportes · Vencido' && M.gpEvTxt({ key: 's:2026-W38' }) === 'semana 38 de 2026' && !M.gpEvFiltroActivo({ cto: 'ECC', pid: 'p1' }) && M.gpEvFiltroActivo({ tipo: 'x' }),
     '   lo elegido en palabras (para el filtro del registro y el Excel); el contrato y el proyecto van en cada reporte, los demas filtros del registro filtran por lo que esta en el registro');
  const Dp = { cargas: { a1: car('a1', '2026-07-03', [['p1', 'Pendiente', ECC, ['A-1'], 'ECC']]), a2: car('a2', '2026-07-17', [['p1', 'Pendiente', ECC, ['A-2'], 'ECC']]),
    b1: car('b1', '2026-07-08', [['p2', 'Vencido', ECC, ['B-1', 'B-2'], 'ECC']]) } };
  const EP = M.gpEvColumnas(Dp, ''), EP1 = M.gpEvColumnas(Dp, 'p2');
  ok(EP.modo === 'semana' && EP.cols.map(x => x.etiqueta + '=' + [...x.items.keys()].join('+')).join(' ') === 'S27=p1|a-1 S28=p1|a-1+p2|b-1+p2|b-2 S29=p1|a-2+p2|b-1+p2|b-2' && EP1.modo === 'reporte' && EP1.cols.length === 1,
     '   en el portafolio (varios proyectos): una columna por semana con el ultimo reporte de cada proyecto (si no tiene esa semana, sigue el anterior); con un proyecto, por fecha');
  // juntar las repetidas que ya estaban en el registro
  const Dj = { registro: [{ id: 'rA', pid: 'p1', ref: 'HM-900', estadoAconex: 'Pendiente', carga: 'k1', notas: 'Llamar al supervisor', tipo: 'com' }, { id: 'rB', pid: 'p1', ref: 'hm-900 ', estadoAconex: 'Vencido', carga: 'k2', deOrg: 'CONSTRUCTORA DEL SUR S.A.' },
    { id: 'rC', pid: 'p2', ref: 'HM-900' }, { id: 'rD', pid: 'p1', ref: 'HM-901' }], cargas: { k1: { archivo: 'REPORTE_COM_HM-01062026.xlsx', t: 9 }, k2: { archivo: 'REPORTE_COM_HM-08062026.xlsx', t: 1 } } };
  const J = M.gpJuntaPlan(Dj, ''), J2 = M.gpJuntaPlan(Dj, 'p2');
  ok(J.length === 1 && J[0].queda.id === 'rB' && J[0].quita.map(r => r.id).join() === 'rA' && J[0].item.estadoAconex === 'Vencido' && J[0].item.deOrg === 'CONSTRUCTORA DEL SUR S.A.' && J[0].item.notas === 'Llamar al supervisor' && J[0].cambia && !J[0].item.id && !J2.length,
     'juntar repetidas: por proyecto y numero queda la del reporte mas reciente (su estado), con las notas de las otras; otro proyecto con el mismo numero no es repetida');
  // el servidor
  const lim = GS.gsLimpia('ca', { t: 5, origen: 'excel', archivo: 'R.xlsx', archivoId: 'loc.abc', reporte: { fecha: '2026-07-03', filas: 9, g: [['b.p1', 'Pendiente', ECC, ['HM-1', 'HM-1', '', 'HM-2'], 'ECC'], ['', 'Pendiente', 'x', ['Z']], ['b.p1', 'Raro', 'x'.repeat(200), ['HM-3'], 'OTRO'], 'basura'] } });
  ok(lim && lim.reporte && lim.reporte.fecha === '2026-07-03' && lim.reporte.filas === 9 && JSON.stringify(lim.reporte.g) === JSON.stringify([['b.p1', 'Pendiente', ECC, ['HM-1', 'HM-2'], 'ECC'], ['b.p1', '', 'x'.repeat(80), ['HM-3'], '']]) && lim.pids.join() === 'b.p1' &&
     GS.gsLimpia('ca', { t: 5, reporte: { fecha: 'mal', g: [['b.p1', 'Pendiente', 'x', ['A']]] } }) === null && GS.gsLimpia('ca', { t: 5 }) === null,
     'el servidor: una carga con solo su reporte se guarda (limpio: sin numeros repetidos ni vacios, estado y contrato conocidos, textos recortados); sin reporte valido ni nada mas, no');
  const doc = {}, admin = { admin: true, quien: 'Erick' };
  const ap = GS.gsAplica(doc, 'ca', 'caR', { t: 5, origen: 'excel', archivo: 'R.xlsx', reporte: { fecha: '2026-07-03', g: [['b.p1', 'Vencido', ECC, ['HM-3'], 'ECC']] } }, admin, 5);
  const pub = GS.gsPublico(doc)['ca:caR'], q = GS.gsQuitaCarga(doc, { id: 'caR' }, admin, 9);
  ok(ap.ok && pub.reporte && pub.reporte.g[0][3][0] === 'HM-3' && pub.nAgr === 0 && q.ok && doc['ca:caR'].quitada === 9 && doc['ca:caR'].reporte, '   la entrega al navegador (con su reporte) y «Quitar del registro» (queda quitada: su reporte ya no cuenta)');
}

(async () => {
  console.log('--- 2. En un navegador ---');
  const ANIN = 'AUTORIDAD NACIONAL DE INFRAESTRUCTURA', CDS = 'CONSTRUCTORA DEL SUR S.A.', CSN = 'CONSORCIO SUPERVISOR NORTE';
  const ECC = '40.100 Contratista Principal Hospital Modelo', PSC = '40.101 Consultor de Servicios Profesionales Supervisión Hospital Modelo';
  const filaDC = (esPsc, tipo, n, asunto, fe, ve, est, deOrg) => [esPsc ? PSC : '', esPsc ? '' : ECC, tipo, n, asunto, M.gpFechaDC(fe), M.gpFechaDC(ve), 'Juan Pérez', deOrg || CDS, 'Rosa Díaz', ANIN, est];
  const CC = '(ECC) Comunicación del Contratista', NCE = '(ECC) Notificación de Evento Compensable';
  const h1 = filaDC(0, CC, 'HM-EC-CCom-000001', 'HM - Consulta sobre acabados', '2026-06-20', '2026-07-20', 'Pendiente');
  const h2 = filaDC(0, CC, 'HM-EC-CCom-000002', 'HM - Consulta sobre veredas', '2026-06-22', '2026-07-06', 'Pendiente');
  const h3 = (est) => filaDC(0, NCE, 'HM-EC-NCE-000003', 'HM - Evento compensable por interferencias', '2026-06-10', '2026-06-30', est || 'Vencido');
  const h4 = filaDC(0, CC, 'HM-EC-CCom-000004', 'HM - Remisión de planos', '2026-06-01', '2026-06-15', 'Respondido');
  const h5 = filaDC(0, '(ECC) Transmisión', 'HM-EC-TRA-000005', 'HM - Transmisión de documentos', '2026-06-25', '', 'N/A');
  const h101 = filaDC(1, '(PSC) Comunicación del Consultor', 'HM-PS-CCom-000101', 'HM - Informe mensual de supervisión', '2026-06-28', '2026-07-12', 'Pendiente', CSN);
  const h6 = (est) => filaDC(0, CC, 'HM-EC-CCom-000006', 'HM - Consulta sobre luminarias', '2026-07-08', '2026-07-30', est);
  const h7 = filaDC(0, CC, 'HM-EC-CCom-000007', 'HM - Consulta sobre ascensores', '2026-08-05', '2026-09-20', 'Pendiente');
  const h8 = filaDC(0, CC, 'HM-EC-CCom-000008', 'HM - Consulta sobre grupo electrógeno', '2026-09-02', '2026-10-02', 'Pendiente');
  const libroDC = (filas) => { const wb = X.utils.book_new(); X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet([M.GP_DC_COLS.slice()].concat(filas)), 'DATA'); return X.write(wb, { type: 'buffer', bookType: 'xlsx' }); };
  const datos = fs.mkdtempSync(path.join(os.tmpdir(), 'v450-')), puerto = 48600 + Math.floor(Math.random() * 400);
  const CARP = path.join(datos, 'HOSPITAL MODELO');
  for (const m of ['JULIO', 'AGOSTO', 'SETIEMBRE']) fs.mkdirSync(path.join(CARP, m), { recursive: true });
  fs.writeFileSync(path.join(CARP, 'JULIO', 'REPORTE_COM_HM-03072026.xlsx'), libroDC([h1, h2, h2, h3(), h4, h5, h101]));   // (completo: tambien lo respondido, lo que no pide respuesta y el PSC; una fila repetida)
  fs.writeFileSync(path.join(CARP, 'JULIO', 'REPORTE_COM_HM-10072026.xlsx'), libroDC([h1, h3(), h6('Pendiente')]));   // (desde aqui, solo las abiertas)
  fs.writeFileSync(path.join(CARP, 'AGOSTO', 'REPORTE_COM_HM-07082026.xlsx'), libroDC([h3(), h6('Vencido'), h7]));
  fs.writeFileSync(path.join(CARP, 'SETIEMBRE', 'REPORTE_COM_HM-04092026.xlsx'), libroDC([h7, h8]));
  fs.mkdirSync(path.join(datos, 'portal-forma'), { recursive: true }); fs.mkdirSync(path.join(datos, 'gestion'), { recursive: true });
  const PRO = [{ id: 'b.p1', nombre: '100022-HOSPITAL MODELO' }, { id: 'b.p2', nombre: '100099-HOSPITAL DE OXAPAMPA' }];
  fs.writeFileSync(path.join(datos, 'portal-proyectos.json'), JSON.stringify({ proyectos: PRO.map(p => ({ id: p.id, nombre: p.nombre, hub: 'b.h', nube: 'ANIN' })) }));
  const HOY = M.gpSuma(new Date().toISOString().slice(0, 10), 0);
  for (const p of PRO) { const filas = []; for (let i = 0; i < 4; i++) filas.push({ nombre: 'DOC-' + i + '.pdf', ruta: 'Proyecto/Doc', estado: 'Aprobado', flujoId: '', fPrim: M.gpSuma(HOY, -40 + i) + 'T10:00:00Z', fUlt: M.gpSuma(HOY, -5) + 'T10:00:00Z', quien: 'X', p: 0 });
    fs.writeFileSync(path.join(datos, 'portal-forma', p.id + '.json'), JSON.stringify({ DF: { filas, revs: [], proys: [{ id: p.id, nombre: p.nombre, hub: 'b.h' }], conEstado: true }, incid: [], flujos: [], hoy: HOY, fecha: HOY + 'T08:00:00Z', quien: 'Erick', hub: 'b.h', archivos: 4, incidencias: 0, completitud: { completo: true } })); }
  // lo importado antes: la misma comunicacion dos veces (de dos reportes de junio) y otra de otro proyecto con el mismo numero
  const rec = (id, o) => Object.assign({ pid: 'b.p1', tipo: 'com', ref: 'HM-EC-CCom-000900', asunto: 'HM - Consulta sobre sardineles', de: 'Contratista', contrato: 'ECC', responde: 'ANIN', fecha: '2026-05-20', origen: 'excel', por: 'Erick', cuando: 1000 }, o);
  fs.writeFileSync(path.join(datos, 'gestion', 'gestion-portafolio.json'), JSON.stringify({
    'r:rD1': rec('rD1', { estadoAconex: 'Pendiente', carga: 'caD1', notas: 'Llamar al supervisor' }), 'r:rD2': rec('rD2', { estadoAconex: 'Vencido', carga: 'caD2', deOrg: CDS, cuando: 900 }),
    'r:rD3': rec('rD3', { pid: 'b.p2', carga: '' }),
    'ca:caD1': { t: 1000, origen: 'excel', archivo: 'REPORTE_COM_HM-01062026.xlsx', agregados: ['rD1'], actualizados: [], ctos: [], pids: ['b.p1'], por: 'Erick', cuando: 1000 },
    'ca:caD2': { t: 1000, origen: 'excel', archivo: 'REPORTE_COM_HM-08062026.xlsx', agregados: ['rD2'], actualizados: [], ctos: [], pids: ['b.p1'], por: 'Erick', cuando: 1000 } }));
  const BASE = 'http://127.0.0.1:' + puerto;
  const env = Object.assign({}, process.env, { PORT: String(puerto), DATOS_DIR: datos, HORA_CIERRE: '24', HORA_APERTURA: '0', ADMIN_USER: 'admin', ADMIN_PASS: 'clave-de-prueba', APS_API_BASE: 'http://127.0.0.1:1', PRUEBA_SESION: '1',
    SESSION_SECRET: 'secreto-de-sesion-de-prueba-v450' });
  delete env.GH_TOKEN; delete env.GH_REPO; delete env.VISOR_ACCESO;
  const envoltorio = path.join(process.cwd(), '_srv-prueba-v450.js');
  fs.writeFileSync(envoltorio, srv.replace("const API_BASE = 'https://developer.api.autodesk.com';", "const API_BASE = process.env.APS_API_BASE || 'https://developer.api.autodesk.com';"));
  const pr = cp.spawn(process.execPath, [envoltorio], { env, cwd: process.cwd() }); let log = ''; pr.stdout.on('data', t => { log += t; }); pr.stderr.on('data', t => { log += t; });
  const pide = (r) => new Promise((resv) => { const q = http.request({ host: '127.0.0.1', port: puerto, path: r, timeout: 4000 }, (x) => { x.resume(); x.on('end', () => resv(x.statusCode)); }); q.on('error', () => resv(0)); q.on('timeout', () => { q.destroy(); resv(0); }); q.end(); });
  let listo = false; for (let i = 0; i < 80 && !listo; i++) { await new Promise(r => setTimeout(r, 500)); listo = (await pide('/acceso')) === 200; }
  ok(listo, 'el servidor arranca');
  fs.writeFileSync(path.join(datos, 'conf.json'), JSON.stringify({ B: BASE, SAL: SALIDA, CARP }));
  fs.writeFileSync(path.join(datos, 'v.py'), String.raw`from playwright.sync_api import sync_playwright
import json,sys
C=json.load(open(sys.argv[1])); B=C["B"]; SAL=C["SAL"]; CARP=C["CARP"]
R={"err":[]}
def esp(pg, js, t=20000): pg.wait_for_function(js, timeout=t)
VENT=r"""(()=>{const w=document.getElementById('gpCarpVent'); if(!w) return null; const ts=[...w.querySelectorAll('table.gpT')]; const filas=(t)=>t?[...t.querySelectorAll('tr')].slice(1).map(r=>[...r.children].map(c=>c.innerText.replace(/\s+/g,' ').trim())):[];
 return {bar:(w.querySelector('.gpBar .hint')||{}).innerText||'', modo:(w.querySelector('[data-gpcp="modo"]')||{}).checked, modoTxt:((w.querySelector('[data-gpcp="modo"]')||{}).parentElement||{}).innerText||'', subs:filas(ts[0]), xls:filas(ts[1]),
  sel:[...w.querySelectorAll('select[data-gpcps]')].map(s=>s.getAttribute('data-gpcps')+'='+s.value), marc:[...w.querySelectorAll('input[data-gpcpx]:not([data-gpcpx="*"])')].map(i=>i.checked), boton:(w.querySelector('.gpMp .gpPrim')||{}).innerText||''}})()"""
EVO=r"""(()=>{const c=document.querySelector('#gpCuerpo .gpEvo'); if(!c) return null; const col=(k)=>[...c.querySelectorAll('rect[data-graf="gp-evs"]')].filter(r=>r.getAttribute('data-k')===k);
 const cols=[...new Set([...c.querySelectorAll('[data-graf="gp-evx"]')].map(x=>x.getAttribute('data-k')))];
 const tot={}; for(const k of cols){ const o={}; for(const r of col(k)){ const t=r.querySelector('title').textContent; o[r.getAttribute('data-i')]=+t.replace(/ \(clic.*$/,'').split(': ').pop(); } tot[k]=o; }
 const mov={}; for(const g of c.querySelectorAll('g[data-graf="gp-evd"]')) mov[g.getAttribute('data-k')+'|'+g.getAttribute('data-i')]=g.querySelector('text').textContent;
 return {cols, etq:[...c.querySelectorAll('g[data-graf="gp-evx"] text')].map(t=>t.textContent), tot, mov, ley:[...c.querySelectorAll('.gpEvoLey span')].map(s=>s.innerText.trim()), res:(c.querySelector(':scope > div.gpHint')||{}).innerText||'', vacio:(c.querySelector('.vacio')||{}).innerText||'',
  bot:[...c.querySelectorAll('.gpEvoB.on')].map(b=>b.getAttribute('data-k'))}})()"""
TABLA=r"""(()=>{const ts=[...document.querySelectorAll('#gpCuerpo table.gpT')]; const t=ts[ts.length-1]; const refs=t?[...t.querySelectorAll('tr')].slice(1).map(r=>(r.children[3]||{}).innerText||'').map(s=>s.trim()).filter(Boolean):[];
 const chip=(document.querySelector('#gpCuerpo .gpChip')||{}).innerText||''; const re=document.querySelector('#gpCuerpo [data-caja="gp-re"]'); const sumRe=re?[...re.querySelectorAll('g[data-graf] title')].map(x=>+x.textContent.split(': ').pop()).reduce((a,b)=>a+b,0):-1;
 return {refs, chip, sumRe}})()"""
REG="Object.fromEntries(Object.entries(GP.doc).filter(([k,v])=>/^r:/.test(k)&&v&&!v.borrado).map(([k,v])=>[k.slice(2),{ref:v.ref,pid:v.pid,carga:v.carga||'',estado:v.estadoAconex||'',deOrg:v.deOrg||'',notas:v.notas||''}]))"
CAR="Object.fromEntries(Object.entries(GP.doc).filter(([k])=>/^ca:/.test(k)).map(([k,v])=>[k.slice(3),{archivo:v.archivo,n:v.nAgr!=null?v.nAgr:(v.agregados||[]).length,rep:v.reporte?v.reporte.fecha:'',nrep:v.reporte?v.reporte.g.reduce((a,g)=>a+g[3].length,0):0,quitada:!!v.quitada}]))"
def elige(pg, sel):
  with pg.expect_file_chooser() as fc:
    pg.click(sel)
  fc.value.set_files(CARP)
  esp(pg, "!!document.getElementById('gpCarpVent') && gpLocDe() && gpLocDe().leidos===gpLocDe().total", 30000); pg.wait_for_timeout(400)
def clic(pg, sel):
  pg.click(sel); pg.wait_for_timeout(350)
with sync_playwright() as p:
  b=p.chromium.launch()
  ctx=b.new_context(viewport={"width":1600,"height":1000})
  ctx.add_init_script("window.showDirectoryPicker = undefined;")   # (v1.461: el selector de carpetas de siempre, como en un navegador sin el que deja volver a leerla)
  ctx.request.post(B+"/api/acceso/admin", data={"usuario":"admin","clave":"clave-de-prueba"})
  ctx.request.post(B+"/api/__prueba/sesion-autodesk", data={"token":"tk-a","nombre":"Erick","portal":True})
  pg=ctx.new_page(); pg.on("pageerror", lambda x: R["err"].append(str(x)[:300]))
  pg.goto(B+"/portal.html")
  esp(pg, "typeof gpAbre==='function' && PO.rolLeido===true && PO.portCarga && PO.portCarga.hechos===2", 60000)
  pg.click("#pGestion"); pg.wait_for_selector("#gpVentana table.gpT", timeout=30000)
  pg.click("[data-gpt='registro']"); pg.wait_for_timeout(400); pg.evaluate("GP.reg.verRep='todo'; gpPinta()")   # (v1.452: todo el registro, como antes)
  R["evo0"]=pg.evaluate(EVO)
  # 1) juntar las repetidas que ya estaban
  R["aviso0"]=pg.evaluate("(()=>{const b=document.querySelector('#gpCuerpo [data-gpa=\"regJunta\"]'); return b?b.parentElement.innerText:''})()")
  clic(pg, "#gpCuerpo [data-gpa='regJunta']")
  R["junta"]=pg.evaluate("(document.querySelector('.gpModal .gpMc')||{}).innerText||''")
  pg.click(".gpModal .gpMp .gpPrim"); esp(pg, "!document.querySelector('.gpModal')", 20000); pg.wait_for_timeout(500)
  R["reg1"]=pg.evaluate(REG); R["aviso1"]=pg.evaluate("!!document.querySelector('#gpCuerpo [data-gpa=\"regJunta\"]')")
  # 2) la carpeta del proyecto con una subcarpeta por mes
  elige(pg, "[data-gpa='regCarpeta']")
  R["v0"]=pg.evaluate(VENT)
  try:
    pg.locator("#gpCarpVent").screenshot(path=SAL+"/v1.450-carpeta-con-meses.png")
  except Exception as e:
    R["cap1"]=str(e)
  clic(pg, "#gpCarpVent [data-gpcp='modo']")
  R["v1"]=pg.evaluate(VENT); R["modoGuardado"]=pg.evaluate("(()=>{try{return JSON.parse(localStorage.getItem('gpCarpetaModo')||'{}')}catch(e){return {}}})()")
  clic(pg, "#gpCarpVent [data-gpcp='modo']")
  R["v2"]=pg.evaluate(VENT)
  # 3) importar: las repetidas se juntan
  pg.click("#gpCarpVent .gpMp .gpPrim"); pg.wait_for_selector(".gpModal #gpImpCnt", timeout=15000); pg.wait_for_timeout(400)
  R["imp"]={"cnt":pg.inner_text(".gpModal #gpImpCnt"), "sub":pg.inner_text(".gpModal .gpCab .gpSub"), "vistas":pg.evaluate("[...document.querySelectorAll('.gpModal #gpImpVista option')].map(o=>o.textContent)"),
    "filas":pg.evaluate("document.querySelectorAll('.gpModal table.gpT tr').length-1")}
  pg.select_option(".gpModal #gpImpVista", "repetidas"); pg.wait_for_timeout(300)
  R["impRep"]=pg.evaluate("[...document.querySelectorAll('.gpModal table.gpT tr')].slice(1).map(r=>r.innerText.replace(/\s+/g,' ').trim()).slice(0,3)")
  R["impRepN"]=pg.evaluate("document.querySelectorAll('.gpModal table.gpT tr').length-1")
  pg.select_option(".gpModal #gpImpVista", "todas"); pg.wait_for_timeout(200)
  pg.click(".gpModal .gpMp .gpPrim"); esp(pg, "!document.querySelector('.gpModal')", 30000); pg.wait_for_timeout(700)
  R["aviso"]=pg.evaluate("(document.getElementById('gpAvisoV')||{}).innerText||''")
  R["reg2"]=pg.evaluate(REG); R["car2"]=pg.evaluate(CAR)
  # 4) la evolucion
  R["evo1"]=pg.evaluate(EVO)
  try:
    pg.locator("#gpCuerpo .gpEvo").screenshot(path=SAL+"/v1.450-evolucion-por-reporte.png")
  except Exception as e:
    R["cap2"]=str(e)
  clic(pg, "#gpCuerpo .gpEvo [data-graf='gp-evm'][data-k='todo']")
  R["evoTodo"]=pg.evaluate(EVO)
  clic(pg, "#gpCuerpo .gpEvo [data-graf='gp-evm'][data-k='abiertas']")
  # un tramo: el reporte del 10/07, Pendiente
  clic(pg, "#gpCuerpo .gpEvo rect[data-graf='gp-evs'][data-k='f:2026-07-10'][data-i='Pendiente']")
  R["t1"]=pg.evaluate(TABLA); R["rep1"]=pg.evaluate("GP.reg.rep")
  clic(pg, "#gpCuerpo .gpEvo rect[data-graf='gp-evs'][data-k='f:2026-07-10'][data-i='Pendiente']")
  R["t1b"]=pg.evaluate(TABLA)
  # las que salieron en el reporte del 04/09
  clic(pg, "#gpCuerpo .gpEvo g[data-graf='gp-evd'][data-k='f:2026-09-04'][data-i='sale']")
  R["t2"]=pg.evaluate(TABLA)
  # la leyenda: Vencido en todos los reportes
  clic(pg, "#gpCuerpo [data-gpa='regQuita']")
  clic(pg, "#gpCuerpo .gpEvo .gpEvoLey [data-graf='gp-evl'][data-k='Vencido']")
  R["t3"]=pg.evaluate(TABLA)
  clic(pg, "#gpCuerpo [data-gpa='regQuita']")
  # los filtros del registro filtran la evolucion: el contrato ECC (en «Por contrato») y un tipo NEC
  clic(pg, "#gpCuerpo [data-caja='gp-rc'] g[data-graf='gp-rc'][data-k='ECC']")
  R["evoEcc"]=pg.evaluate(EVO)
  clic(pg, "#gpCuerpo [data-caja='gp-rc'] g[data-graf='gp-rc'][data-k='ECC']")
  pg.evaluate("(()=>{const g=[...document.querySelectorAll('#gpCuerpo [data-caja=\"gp-rt\"] g[data-graf=\"gp-rt\"]')].find(x=>/Evento compensable/i.test(x.getAttribute('data-k'))); if(g) g.dispatchEvent(new MouseEvent('click',{bubbles:true}))})()"); pg.wait_for_timeout(400)
  R["evoTipo"]=pg.evaluate(EVO); R["tipoSel"]=pg.evaluate("GP.reg.tipo")
  clic(pg, "#gpCuerpo [data-gpa='regQuita']")
  # el color por tipo
  clic(pg, "#gpCuerpo .gpEvo [data-graf='gp-evc'][data-k='tipo']")
  R["evoPorTipo"]=pg.evaluate(EVO)
  clic(pg, "#gpCuerpo .gpEvo [data-graf='gp-evc'][data-k='estado']")
  # se agranda, y en grande tambien filtra
  clic(pg, "#gpCuerpo [data-zoom='gp-ev']")
  R["zoom"]=pg.evaluate("(()=>{const z=document.getElementById('gpZoom'); return z?{t:z.querySelector('.gpCab b').innerText, n:z.querySelectorAll('rect[data-graf=\"gp-evs\"]').length, resize:getComputedStyle(z).resize}:null})()")
  clic(pg, "#gpZoom rect[data-graf='gp-evs'][data-k='f:2026-08-07'][data-i='Vencido']")
  R["zoomT"]=pg.evaluate(TABLA); R["zoomOn"]=pg.evaluate("(()=>{const z=document.getElementById('gpZoom'); return z?[...z.querySelectorAll('rect[data-graf=\"gp-evs\"]')].filter(r=>!r.getAttribute('opacity')).map(r=>r.getAttribute('data-k')+'/'+r.getAttribute('data-i')):null})()")
  pg.click("#gpZoom [data-gpm='x']"); pg.wait_for_timeout(200)
  clic(pg, "#gpCuerpo [data-gpa='regQuita']")
  # la carpeta otra vez: todo en el registro
  clic(pg, "[data-gpa='regCarpeta']")
  R["v3"]=pg.evaluate(VENT)
  pg.click("#gpCarpVent [data-gpm='x']"); pg.wait_for_timeout(200)
  # «Excel cargados» dice su reporte; quitar el del 04/09 quita su columna
  clic(pg, "[data-gpa='regCargas']")
  R["cargas"]=pg.evaluate("[...document.querySelectorAll('#gpCargasVent table.gpT tr')].slice(1).map(r=>r.innerText.replace(/\s+/g,' ').trim())")
  pg.click("#gpCargasVent tr:has-text('REPORTE_COM_HM-04092026.xlsx') [data-gpcq^='quita']"); pg.wait_for_selector("#gpCargaQuita", timeout=5000); pg.wait_for_timeout(200)
  R["quitaTxt"]=pg.inner_text("#gpCargaQuita .gpMc")
  pg.click("#gpCargaQuita .gpMp .gpPrim"); esp(pg, "!document.getElementById('gpCargaQuita')", 20000); pg.wait_for_timeout(500)
  pg.click("#gpCargasVent [data-gpm='x']"); pg.wait_for_timeout(300)
  R["evo2"]=pg.evaluate(EVO); R["reg3"]=pg.evaluate(REG)
  pg.evaluate("gpCierra()"); pg.wait_for_timeout(300)
  # dentro de un proyecto: «Aconex» → «Registro ACONEX»
  pg.click(".pCard[data-pk='b.p1']"); pg.wait_for_timeout(1200); pg.click("#pPortVer")
  esp(pg, "PO.sel==='b.p1' && !!document.querySelector('#pTabCont .pests [data-pest=\"ax\"]')", 60000); pg.wait_for_timeout(800)
  pg.click("#pTabCont .pests [data-pest='ax']"); pg.wait_for_selector("#pAconexCasa #gpVentana.gpDock table.gpT", timeout=30000); pg.wait_for_timeout(500)
  R["dock"]=pg.evaluate("(()=>{const c=document.querySelector('#pAconexCasa .gpEvo'); return c?[...new Set([...c.querySelectorAll('[data-graf=\"gp-evx\"]')].map(x=>x.getAttribute('data-k')))].length:-1})()")
  b.close()
print(json.dumps(R))
`);
  const salida = await new Promise((resv) => { const pp = cp.spawn('python3', [path.join(datos, 'v.py'), path.join(datos, 'conf.json')]); let so = '', se = ''; pp.stdout.on('data', t => { so += t; }); pp.stderr.on('data', t => { se += t; }); pp.on('close', () => resv({ so, se })); });
  let B = null; try { B = JSON.parse(salida.so.trim().split('\n').pop()); } catch (e) { B = null; }
  pr.kill(); try { fs.unlinkSync(envoltorio); } catch (e) {}
  if (B && process.env.V450_DEPURA) fs.writeFileSync(process.env.V450_DEPURA, JSON.stringify(B, null, 1));
  if (!B) { ok(false, 'el registro se abrio en el navegador'); console.log(salida.se.slice(-3000), log.slice(-1500)); }
  else {
    const K = ['f:2026-07-03', 'f:2026-07-10', 'f:2026-08-07', 'f:2026-09-04'];
    ok(!B.err.length, 'sin errores de JavaScript' + (B.err.length ? ': ' + B.err.join(' | ') : ''));
    ok(B.evo0 && /Todavía no hay reportes guardados/.test(B.evo0.vacio), 'la evolución, antes de importar: explica que cada Excel del document control que importes será una columna');
    ok(/Hay 1 comunicación\(es\) repetida\(s\) en el registro \(mismo proyecto y número\): 1 registro\(s\) de más/.test(B.aviso0) && /Se borran 1 registro/.test(B.junta) && /HM-EC-CCom-000900/.test(B.junta),
       '«Juntar repetidas»: el aviso cuando las hay y la ventana con lo que va a pasar y ejemplos');
    const r1 = B.reg1;
    ok(!r1.rD1 && r1.rD2 && r1.rD2.estado === 'Vencido' && r1.rD2.deOrg === 'CONSTRUCTORA DEL SUR S.A.' && r1.rD2.notas === 'Llamar al supervisor' && r1.rD3 && !B.aviso1,
       '   queda la del reporte más reciente (vencida), con las notas de la otra; la del otro proyecto no se toca; el aviso se va');
    const v0 = B.v0, v1 = B.v1, v2 = B.v2;
    ok(v0.modo === true && /reconocido por sus nombres/.test(v0.modoTxt) && v0.subs.length === 1 && /HOSPITAL MODELO \(la carpeta elegida; sus subcarpetas AGOSTO, JULIO, SETIEMBRE son partes del proyecto\)/.test(v0.subs[0][0]) && v0.sel.join() === 'HOSPITAL MODELO=b.p1' &&
       /Carpeta HOSPITAL MODELO · un proyecto con 3 subcarpeta\(s\) · 4 Excel de Aconex reconocido\(s\) \(4 por importar\)/.test(v0.bar),
       'la carpeta con una subcarpeta por mes: es UN proyecto (reconocido por los nombres de sus subcarpetas), con su proyecto por el nombre');
    ok(v0.xls.map(f => f[2] + '@' + f[1]).join(' ') === 'REPORTE_COM_HM-03072026.xlsx@JULIO REPORTE_COM_HM-10072026.xlsx@JULIO REPORTE_COM_HM-07082026.xlsx@AGOSTO REPORTE_COM_HM-04092026.xlsx@SETIEMBRE' && /^03-jul-2026/.test(v0.xls[0][3]) && v0.xls[0][4] === '7 6 distintas' && v0.marc.every(Boolean) && v0.marc.length === 4,
       '   cada Excel con su mes, ordenados por la fecha del reporte (que sale de su nombre), con sus comunicaciones distintas (una fila repetida en el Excel), todos marcados');
    ok(v1.modo === false && v1.subs.map(s => s[0]).join() === 'AGOSTO,JULIO,SETIEMBRE' && B.modoGuardado['hospital modelo'] === 'varios' && v2.modo === true && v2.subs.length === 1 && v2.marc.length === 4,
       '   se puede cambiar a «un proyecto por subcarpeta» (se recuerda en este navegador) y volver; lo leído se conserva');
    ok(/9 comunicación\(es\) · 7 marcada\(s\) · 0 ya están en el registro · 6 repetida\(s\) en estos Excel \(queda la del reporte más reciente\)/.test(B.imp.cnt) && B.imp.vistas.includes('Repetidas en estos Excel') && B.imp.filas === 9 &&
       B.impRepN === 6 && B.impRep.every(t => /repetida en estos Excel \(REPORTE_COM_HM-/.test(t)),
       'importar: 15 filas, 9 comunicaciones distintas (7 marcadas: las que estuvieron abiertas en algún reporte); las 6 repetidas aparte, en «Ver: Repetidas en estos Excel», con su Excel');
    const r2 = B.reg2, porRef = {}; for (const v of Object.values(r2)) (porRef[v.ref] = porRef[v.ref] || []).push(v);
    const c2 = B.car2, carDe = (n) => Object.entries(c2).find(([, v]) => v.archivo === n) || [];
    ok(['HM-EC-CCom-000001', 'HM-EC-CCom-000002', 'HM-EC-NCE-000003', 'HM-PS-CCom-000101', 'HM-EC-CCom-000006', 'HM-EC-CCom-000007', 'HM-EC-CCom-000008'].every(k => (porRef[k] || []).length === 1 && porRef[k][0].pid === 'b.p1') &&
       !porRef['HM-EC-CCom-000004'] && !porRef['HM-EC-TRA-000005'] && porRef['HM-EC-NCE-000003'][0].estado === 'Vencido' && porRef['HM-EC-CCom-000006'][0].estado === 'Vencido' &&
       porRef['HM-EC-NCE-000003'][0].carga === carDe('REPORTE_COM_HM-03072026.xlsx')[0] && porRef['HM-EC-CCom-000006'][0].carga === carDe('REPORTE_COM_HM-10072026.xlsx')[0],
       '   cada comunicación una sola vez, con el estado del reporte más reciente y la carga del primer Excel donde apareció');
    ok(Object.values(c2).filter(v => /REPORTE_COM_HM-\d{8}/.test(v.archivo) && v.rep).map(v => v.archivo.slice(15, 23) + ':' + v.n + ':' + v.rep + ':' + v.nrep).sort().join(' ') === '03072026:4:2026-07-03:6 04092026:1:2026-09-04:2 07082026:1:2026-08-07:3 10072026:1:2026-07-10:3' &&
       /7 comunicación\(es\) agregada\(s\) al registro; 4 reporte\(s\) guardado\(s\) para «Evolución por reporte del document control»/.test(B.aviso),
       '   una carga por Excel con lo que agregó y su reporte (la fecha de su nombre y sus comunicaciones)');
    const e1 = B.evo1, t = (k) => e1.tot[k] || {};
    ok(e1.cols.join() === K.join() && e1.etq.join() === '03/07,10/07,07/08,04/09' && JSON.stringify(t(K[0])) === '{"Vencido":1,"Pendiente":3}' && JSON.stringify(t(K[1])) === '{"Vencido":1,"Pendiente":2}' &&
       JSON.stringify(t(K[2])) === '{"Vencido":2,"Pendiente":1}' && JSON.stringify(t(K[3])) === '{"Pendiente":2}' && e1.ley.join() === 'Vencido,Pendiente' && e1.bot.join() === 'abiertas,estado',
       'la evolución: una columna por reporte (03/07, 10/07, 07/08, 04/09), las abiertas apiladas por estado en Aconex');
    ok(e1.mov[K[1] + '|entra'] === '+1' && e1.mov[K[1] + '|sale'] === '−2' && e1.mov[K[2] + '|entra'] === '+1' && e1.mov[K[2] + '|sale'] === '−1' && e1.mov[K[3] + '|entra'] === '+1' && e1.mov[K[3] + '|sale'] === '−2' && !(K[0] + '|entra' in e1.mov),
       '   las abiertas que entraron y salieron respecto al reporte anterior (+1 −2, +1 −1, +1 −2)');
    ok(/4 reporte\(s\), del 03-jul-2026 al 04-sep-2026 · el último trae 2 abiertas \(−1 respecto al anterior\)/.test(e1.res) && /no todos los reportes traen los mismos contratos/.test(e1.res),
       '   el resumen (cuántos reportes, el último frente al anterior) y el aviso: un reporte trae el ECC y el PSC, los demás solo el ECC');
    const et = B.evoTodo;
    ok(JSON.stringify(et.tot[K[0]]) === '{"Vencido":1,"Pendiente":3,"Respondido":1,"N/A":1}' && et.ley.join() === 'Vencido,Pendiente,Respondido,N/A' && /no todos los reportes traen lo mismo \(algunos solo las abiertas\)/.test(et.res),
       '   «Todo lo que trae el reporte»: también lo respondido y lo que no pide respuesta, con el aviso de que no todos los reportes traen lo mismo');
    ok(B.t1.refs.slice().sort().join() === 'HM-EC-CCom-000001,HM-EC-CCom-000006' && /evolución: reporte del 10-jul-2026 · Pendiente/.test(B.t1.chip) && B.t1.sumRe === 2 && B.rep1.key === K[1] && B.rep1.serie === 'Pendiente' && B.t1b.refs.length >= 8,
       'clic en un tramo (10/07, Pendiente): la tabla y los demás gráficos solo con esas 2; otro clic lo suelta');
    ok(B.t2.refs.slice().sort().join() === 'HM-EC-CCom-000006,HM-EC-NCE-000003' && /abiertas que salieron · reporte del 04-sep-2026/.test(B.t2.chip), 'clic en ▼ (04/09): las que salieron (se respondieron o cerraron)');
    ok(B.t3.refs.slice().sort().join() === 'HM-EC-CCom-000006,HM-EC-NCE-000003' && /todos los reportes · Vencido/.test(B.t3.chip), 'clic en la leyenda (Vencido): las que estuvieron vencidas en algún reporte');
    ok(JSON.stringify(B.evoEcc.tot[K[0]]) === '{"Vencido":1,"Pendiente":2}' && !/no todos los reportes traen los mismos contratos/.test(B.evoEcc.res) && /contrato ECC/.test(B.evoEcc.res) && B.evoEcc.mov[K[1] + '|sale'] === '−1',
       'los filtros del registro filtran la evolución: con el contrato ECC (en «Por contrato») el 03/07 trae 3 abiertas, sale 1 el 10/07 y se va el aviso de contratos');
    ok(/Evento compensable/i.test(B.tipoSel || '') && JSON.stringify(B.evoTipo.tot[K[0]]) === '{"Vencido":1}' && JSON.stringify(B.evoTipo.tot[K[3]] || {}) === '{}' && /con los filtros del registro/.test(B.evoTipo.res),
       '   con un tipo NEC (evento compensable, en «Por tipo»): solo cuenta ese, en cada reporte');
    ok(B.evoPorTipo.ley.join() === '(ECC) Comunicación del Contratista,(ECC) Notificación de Evento Compensable,(PSC) Comunicación del Consultor' && B.evoPorTipo.bot.join() === 'abiertas,tipo', 'el color por tipo: cada tipo de comunicación de Aconex con su color');
    ok(B.zoom && /Evolución por reporte del document control/.test(B.zoom.t) && B.zoom.n === 7 && B.zoom.resize !== 'none' && B.zoomT.refs.slice().sort().join() === 'HM-EC-CCom-000006,HM-EC-NCE-000003' && B.zoomOn && B.zoomOn.join() === K[2] + '/Vencido',
       'se agranda (ventana que se mueve y cambia de tamaño) y en grande también filtra (07/08, Vencido)');
    ok(B.v3.xls.every(f => /^Ya está en el registro/.test(f[5])) && /\(0 por importar\)/.test(B.v3.bar), 'la carpeta otra vez: los 4 Excel «Ya está en el registro»');
    ok(B.cargas.filter(x => /reporte del \d\d-\w{3}-2026: \d+ comunicación\(es\) \(en «Evolución por reporte»\)/.test(x)).length === 4 && /Su reporte del 04-sep-2026 \(2 comunicaciones\) sale de «Evolución por reporte del document control»/.test(B.quitaTxt),
       '«Excel cargados» dice el reporte de cada Excel; quitarlo avisa que sale de la evolución');
    ok(B.evo2.cols.join() === K.slice(0, 3).join() && !Object.values(B.reg3).some(v => v.ref === 'HM-EC-CCom-000008') && Object.values(B.reg3).some(v => v.ref === 'HM-EC-CCom-000007'),
       '   quitado el Excel del 04/09: su columna sale de la evolución y sale lo que agregó (la 000008); la 000007 (de un Excel anterior) queda');
    ok(B.dock === 3, 'dentro de un proyecto («Aconex» → «Registro ACONEX») la evolución también está, con los reportes de ese proyecto');
    ok(!B.cap1 && !B.cap2 && fs.existsSync(path.join(SALIDA, 'v1.450-evolucion-por-reporte.png')) && fs.existsSync(path.join(SALIDA, 'v1.450-carpeta-con-meses.png')), 'capturas: v1.450-evolucion-por-reporte.png y v1.450-carpeta-con-meses.png' + (B.cap1 || B.cap2 ? ' (' + (B.cap1 || B.cap2) + ')' : ''));
  }
  fs.rmSync(datos, { recursive: true, force: true });
  if (fallos) { console.log('\n== ' + fallos + ' FALLOS =='); process.exit(1); }
  console.log('\n== v1.450 EN ORDEN ==');
})().catch(e => { console.log('FALLO (excepcion): ' + (e && e.stack || e)); process.exit(1); });
