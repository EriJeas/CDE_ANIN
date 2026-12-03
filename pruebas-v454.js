/*
 * BATERIA v1.454 — EL DASHBOARD DEO: EL TABLERO DE LAS COMUNICACIONES VENCIDAS DE LA SUBDIRECCION DE OBRAS, CON EL REGISTRO Y LOS REPORTES DEL
 * DOCUMENT CONTROL DE SIEMPRE (EL FORMATO DE ESTUDIOS).
 *
 * Erick (9/11/2026): «centrémonos en la pestaña Dashboard DEO para obtener un formato similar en el visor, recuerda la idea es obtener gráficos
 * similares a los que hacen las DC de proyecto, esto lo maneja la subdirección de obras y hay que uniformizarlo con el formato que te pase antes
 * que fue de la subdirección de estudios». Se prueba (proyectos, comunicaciones, personas y numeros inventados):
 *   1. lo puro: el nivel de prioridad por el tipo (y el que elige el administrador), quien debe responder, el trimestre, la unidad funcional por
 *      el nombre, la semana de cada reporte; lo que muestra el tablero (el ultimo reporte, las vencidas, los filtros, la evolucion) y sus diez
 *      tablas; el Excel en el formato de Obras; el importador reconoce el reporte de Obras; el servidor guarda la unidad funcional y la prioridad;
 *   2. en un navegador, con el servidor real: la pestaña «Dashboard DEO» en la gestion del portafolio (el total, los diez graficos y los
 *      filtros de la izquierda; cada clic filtra todo; un reporte de la evolucion; agrandar; Excel, HTML y PDF; la unidad funcional y la
 *      prioridad del administrador), dentro del proyecto («Aconex») y en el enlace compartido con «Aconex» (solo mirar); sin errores.
 */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process'), http = require('http'), crypto = require('crypto'), vm = require('vm');
let fallos = 0;
const ok = (c, m) => { if (c) console.log('  OK  ' + m); else { console.log('FALLO ' + m); fallos++; } };
const gp = fs.readFileSync('public/js/gestion-portafolio.js', 'utf8'), po = fs.readFileSync('public/js/portal.js', 'utf8'), html = fs.readFileSync('public/portal.html', 'utf8'), gsx = fs.readFileSync('gestion-servidor.js', 'utf8');
const SALIDA = fs.existsSync('/mnt/user-data/outputs') ? '/mnt/user-data/outputs' : os.tmpdir();
global.poBarras = () => ''; global.poCab = (t) => '<h2><span>' + t + '</span></h2>'; global.poDona = (m, t) => '<div class="caja">' + t + '</div>';
vm.runInThisContext(require('./reporte-forma').fuentesComunes(['PORTADA_CAT', 'PORTADA_GLIFO', 'portadaTitulo', 'portadaCategoria', 'portadaNombre']));   // (la tipologia y el titulo de la portada, como en el portal)
const M = require('./public/js/gestion-portafolio.js'), GS = require('./gestion-servidor.js'), X = require('./public/vendor/xlsx.full.min.js');

console.log('--- 0. Donde esta cada cosa ---');
ok(gp.includes('dash: gpPestDash,') && !/\['dash', 'Dashboard DEO'\]/.test(gp),
   '(v1.459: sin la pestaña «Dashboard DEO»: el tablero se sigue armando por dentro y sus gráficos van en el registro, «Dashboard Aconex»)');
ok(gp.includes('data-gpa="dashExcel"') && gp.includes('data-gpa="dashHtml"') && gp.includes('data-gpa="dashPdf"') && gp.includes('data-gpa="dashCfg"') && gp.includes('data-gpf="dashCol"') &&
   po.includes("const dash = GP.pest === 'dash';"), 'en su barra: el reporte, «Quitar filtros», «Tipo de proyecto y prioridad» (administrador) y «Exportar: Excel · HTML · PDF»; y los botones de exportar del proyecto lo exportan cuando está abierto');
ok(po.includes("' Z M ' + P(0, r) + ' A ' + r + ' ' + r + ' 0 1 0 ' + P(Math.PI, r)") && po.includes('fill-rule="evenodd"'), 'una dona de una sola parte (p. ej. todo «Vencido») se ve como anillo, con su total legible en el centro');
ok(/js\/gestion-portafolio\.js\?v=547/.test(html) && /js\/portal\.js\?v=547/.test(html), 'token de cache 547');

console.log('--- 1. Lo puro ---');
{
  const P = M.gpDashPrioridad;
  const alta = ['(ECC) Notificación de Alerta Temprana', '(ECC) Notificaciones de Eventos Compensables', '(ECC) Instrucción del Gerente del Proyecto', '(ECC) Solicitud de Pago', '(ECC) Cotización para un Evento Compensable',
    '(PSC) Early Warning Notice', 'Solicitud de información (RFI)', '(ECC) Notificación de Controversia', 'Solicitud de cambio', '(ECC) Certificado de Defectos', '(ECC) Notificación del Supervisor de Calidad'];
  const normal = ['(ECC) Comunicación del Contratista', '(ECC) Comunicación del Gerente de Proyecto', '(ECC) Respuesta a Notificacion de Alerta Temprana', 'Retroalimentación', 'Transmisión',
    '(PSC) Comunicación del Supervisor de Calidad', '(ECC) Solicitud de Extensión al Plazo de Respuesta', 'Solicitud de Registro de Cambio', 'Correspondencia general', ''];
  ok(alta.every(t => P(t) === 'Alta') && normal.every(t => P(t) === 'Normal'),
     'el nivel de prioridad por el tipo: «Alta» los contractuales que corren un plazo (alerta temprana, eventos compensables, instrucciones, pagos, cotizaciones, controversias, cambios, certificados, RFI); «Normal» las comunicaciones, las respuestas a una alerta y lo demás');
  const cfg = { prioridad: { '(ecc) comunicacion del contratista': 'Alta', '(ecc) solicitud de pago': 'Normal' } };
  ok(P('(ECC) Comunicación del Contratista', cfg) === 'Alta' && P('(ECC) Solicitud de Pago', cfg) === 'Normal' && P('(ECC) Notificación de Alerta Temprana', cfg) === 'Alta', '   y el que elige el administrador manda sobre la regla');
  ok(M.gpDashOrg('AUTORIDAD NACIONAL DE INFRAESTRUCTURA', 'ECC') === 'ANIN' && M.gpDashOrg('Autoridad para la Reconstrucción con Cambios', 'PSC') === 'ANIN' && M.gpDashOrg('CONSTRUCTORA DEL SUR S.A.', 'ECC') === 'CONTRATISTA PRINCIPAL' &&
     M.gpDashOrg('SUPERVISORA DEL NORTE S.A.', 'PSC') === 'SUPERVISOR NEC' && M.gpDashOrg('CONSTRUCTORA DEL SUR S.A.; AUTORIDAD NACIONAL DE INFRAESTRUCTURA', 'ECC') === 'ANIN',
     '«Organización» (quien debe responder) como la cuenta Obras: ANIN si va a ANIN; si no, el contratista (ECC) o la supervisión (PSC)');
  ok(M.gpDashTrim('2026-10-05', 2026).t === 'Cuarto Trimestre - 2026' && M.gpDashTrim('2026-02-01', 2026).t === 'Primer Trimestre - 2026' && M.gpDashTrim('2025-12-15', 2026).t === 'Año 2025' && M.gpDashTrim('', 2026).t === '(sin fecha)' &&
     M.gpDashTrim('2025-12-15', 2026).o < M.gpDashTrim('2026-02-01', 2026).o, 'el trimestre por la fecha del correo («Cuarto Trimestre - 2026»; los años anteriores al del reporte, «Año 2025»), en su orden');
  ok(M.gpDashUFAuto('100088-HOSPITAL MODELO') === 'Salud' && M.gpDashUFAuto('_DEO-100099-IREN_DEL_CENTRO') === 'Salud' && M.gpDashUFAuto('600099-CARRETERA DEL SUR') === 'Proyectos Lineales' &&
     M.gpDashUFAuto('CANAL DEL VALLE') === 'Proyectos Lineales' && M.gpDashUFAuto('COLEGIO EMBLEMATICO DEL NORTE') === 'Educación' && M.gpDashUFAuto('DRENAJE PLUVIAL DE LA CIUDAD') === 'Soluciones Integrales' &&
     M.gpDashUFAuto('PAQUETE 30') === '(sin asignar)' && M.gpDashUF('b.x', 'PAQUETE 30', { proys: { 'b.x': { uf: 'Soluciones Integrales' } } }) === 'Soluciones Integrales',
     'el tipo de proyecto por el nombre del proyecto (Salud, Proyectos Lineales, Educación, Soluciones Integrales; si no se sabe, sin asignar) o la que eligió el administrador');
  ok(M.gpDashSemanaTxt('2026-07-28', '2026-08-04') === 'del 29 de julio al 4 de agosto' && M.gpDashSemanaTxt('2026-08-20', '2026-08-27') === 'del 21 al 27 de agosto' && M.gpDashSemanaTxt('', '2026-09-03') === 'al 3 de setiembre' &&
     M.gpDashSemanaTxt('2025-12-29', '2026-01-05') === 'del 30 de diciembre de 2025 al 5 de enero de 2026', 'la semana de cada reporte como la escribe Obras («del 29 de julio al 4 de agosto»; «setiembre»)');
}
// el registro y los reportes de mentira (los mismos en el navegador)
const ECC = (t) => '(ECC) ' + t, CDS = 'CONSTRUCTORA DEL SUR S.A.', ANIN = 'AUTORIDAD NACIONAL DE INFRAESTRUCTURA';
const REG = [
  ['R1', 'b.p1', ECC('Notificación de Alerta Temprana'), '2026-08-05', ANIN, 'ECC'], ['R2', 'b.p1', ECC('Comunicación del Contratista'), '2026-08-20', ANIN, 'ECC'],
  ['R3', 'b.p1', ECC('Instrucción del Gerente del Proyecto'), '2026-09-02', ANIN, 'ECC'], ['R4', 'b.p1', ECC('Comunicación del Contratista'), '2026-09-15', ANIN, 'ECC'],
  ['R5', 'b.p1', ECC('Respuesta a Notificacion de Alerta Temprana'), '2026-07-10', ANIN, 'ECC'], ['R6', 'b.p1', ECC('Notificaciones de Eventos Compensables'), '2026-10-01', ANIN, 'ECC'],
  ['R7', 'b.p1', '(PSC) Comunicación del Supervisor de Calidad', '2026-10-03', 'SUPERVISORA DEL NORTE S.A.', 'PSC'], ['R8', 'b.p1', ECC('Comunicación del Gerente de Proyecto'), '2025-12-15', CDS, 'ECC'],
  ['C1', 'b.p2', ECC('Solicitud de Pago'), '2026-09-20', ANIN, 'ECC'], ['C2', 'b.p2', ECC('Comunicación del Contratista'), '2026-10-02', ANIN, 'ECC'], ['C3', 'b.p2', ECC('Comunicación del Contratista'), '2026-10-05', ANIN, 'ECC']];
const ref = (k) => (k[0] === 'R' ? 'HM-EC-CCom-0000' : 'CS-EC-CCom-0000') + k.slice(1).padStart(2, '0');
const docDe = () => {
  const doc = {};
  for (const [k, pid, t, f, para, c] of REG) doc['r:' + k] = { pid, tipo: 'com', ref: ref(k), asunto: (pid === 'b.p1' ? 'DEO - HOSPITAL MODELO - ' : 'DEO - CARRETERA DEL SUR - ') + 'Consulta ' + k, de: 'Contratista', contrato: c, responde: 'ANIN', fecha: f, vence: '2026-10-' + (k === 'R4' || k === 'C3' ? '30' : '01'),
    estadoAconex: 'Pendiente', origen: 'excel', deNombre: 'Juan Pérez', deOrg: CDS, aconexTipo: t, ctoNombre: pid === 'b.p1' ? (c === 'PSC' ? '50.300 Supervisor NEC Hospital Modelo' : '40.100 Contratista Principal Hospital Modelo') : '40.200 Contratista Principal Carretera del Sur',
    paraOrg: para, para: 'Rosa Díaz', por: 'Erick', cuando: 1000 };
  const carga = (id, fecha, pids, g) => { doc['ca:' + id] = { t: 2000, origen: 'excel', archivo: id + '.xlsx', archivoId: 'loc.' + id, agregados: [], actualizados: [], ctos: [], pids, por: 'Erick', cuando: 2000, reporte: { fecha, filas: 9, g } }; };
  const g = (pid, e, k) => [pid, e, REG.find(x => x[0] === k)[2], [ref(k)], REG.find(x => x[0] === k)[5]];
  carga('a1', '2026-10-02', ['b.p1'], [g('b.p1', 'Vencido', 'R1'), g('b.p1', 'Pendiente', 'R2'), g('b.p1', 'Vencido', 'R3'), g('b.p1', 'Respondido', 'R5')]);
  carga('a2', '2026-10-09', ['b.p1'], ['R2', 'R3', 'R6', 'R7', 'R8'].map(k => g('b.p1', 'Vencido', k)).concat([g('b.p1', 'Pendiente', 'R4')]));
  carga('b1', '2026-10-08', ['b.p2'], [g('b.p2', 'Vencido', 'C1'), g('b.p2', 'Vencido', 'C2'), g('b.p2', 'Pendiente', 'C3')]);
  return doc;
};
const PRO = [{ id: 'b.p1', nombre: '100088-HOSPITAL MODELO' }, { id: 'b.p2', nombre: '600099-CARRETERA DEL SUR' }];
{
  const D = M.gpDocDe(docDe()), C = { D, hoy: '2026-11-09', lista: PRO.map(p => ({ pid: p.id, nombre: p.nombre })) };
  const V = M.gpDashDatos(C, { f: { es: ['Vencido'] }, col: '' }, '');
  const cnt = (rs, d) => { const o = {}; for (const r of rs) o[r[d]] = (o[r[d]] || 0) + 1; return JSON.stringify(Object.keys(o).sort().map(k => k + '=' + o[k])); };
  ok(V.EV.modo === 'semana' && V.cols.length === 2 && V.sel === V.cols[1] && V.sel.fecha === '2026-10-09' && V.vis.length === 7 && V.totEs === 7 && V.serie.join() === '2,7' && !V.uno,
     'el tablero, por defecto: el último reporte de cada proyecto (semana del 09-oct) y sus vencidas (7: 5 del hospital y 2 de la carretera); la evolución semanal 2 → 7');
  ok(cnt(V.vis, 'pr') === '["Carretera del Sur=2","Hospital Modelo=5"]' && cnt(V.vis, 'uf') === '["Proyectos Lineales=2","Salud=5"]' && cnt(V.vis, 'or') === '["ANIN=5","CONTRATISTA PRINCIPAL=1","SUPERVISOR NEC=1"]' &&
     cnt(V.vis, 'pi') === '["Alta=3","Normal=4"]' && cnt(V.vis, 'ct') === '["Contratista Principal=6","Supervisor NEC=1"]' && cnt(V.vis, 'tr') === '["Año 2025=1","Cuarto Trimestre - 2026=3","Tercer Trimestre - 2026=3"]',
     '   cada una con su proyecto, tipo de proyecto, quién debe responder, prioridad, contrato y trimestre');
  const r2 = V.vis.find(r => r.key === 'b.p1|' + ref('R2').toLowerCase());
  ok(r2 && r2.es === 'Vencido' && r2.dias === 8 && r2.ti === ECC('Comunicación del Contratista'), '   con el estado que decía el reporte (la R2, «Vencido» el 09-oct aunque el registro diga «Pendiente») y sus días vencidos a esa fecha (8)');
  const V2 = M.gpDashDatos(C, { f: { es: ['Vencido'], uf: ['Proyectos Lineales'] }, col: '' }, ''), V3 = M.gpDashDatos(C, { f: { es: ['Vencido', 'Pendiente'] }, col: '' }, '');
  const V4 = M.gpDashDatos(C, { f: { es: ['Vencido'] }, col: V.cols[0].key }, ''), V5 = M.gpDashDatos(C, { f: { es: ['Vencido'] }, col: 'todo' }, ''), V6 = M.gpDashDatos(C, { f: { es: ['Vencido'], pi: ['Alta'], or: ['ANIN'] }, col: '' }, '');
  ok(V2.vis.length === 2 && V2.serie.join() === '0,2' && V2.totEs === 7 && V3.vis.length === 9 && V4.vis.length === 2 && V4.sel.fecha === '2026-10-02' && V5.sel === null && V5.base.length === 11 && V6.vis.length === 3,
     '   los filtros: un tipo de proyecto (2, y la evolución también), vencidas y pendientes (9), otro reporte (el 02-oct: 2), todo el registro (11 comunicaciones) y dos a la vez (ANIN y Alta: 3)');
  const Vp = M.gpDashDatos(C, { f: { es: ['Vencido'] }, col: '' }, 'b.p1');
  ok(Vp.EV.modo === 'reporte' && Vp.cols.length === 2 && Vp.vis.length === 5 && Vp.serie.join() === '2,5' && Vp.uno, '   dentro del proyecto: sus reportes (02-oct y 09-oct) y sus vencidas (5)');
  const G = M.gpDashGraficos(V), t = (n) => G.find(g => g.n === n), fs2 = (g) => g.filas.map(f => f.k + '=' + f.t).join(', ');
  ok(G.length === 10 && t(1).tit === '1. ESTADO GENERAL DE COMUNICACIONES' && fs2(t(1)) === 'Vencido=7, Pendiente=2' && t(2).tit === '2. COMUNICACIONES VENCIDAS POR PROYECTO' && fs2(t(2)) === 'Hospital Modelo=5, Carretera del Sur=2' &&
     t(3).tit === '3. VENCIDOS POR TIPO DE PROYECTO' && fs2(t(4)) === 'ANIN=5, CONTRATISTA PRINCIPAL=1, SUPERVISOR NEC=1' && t(4).series.join() === 'Alta,Normal' && t(4).filas[0].n.Alta === 3 &&
     t(5).tit === '5. COMUNICACIONES VENCIDAS POR ORGANIZACIÓN' && fs2(t(6)) === 'Alta=3, Normal=4' && t(7).tit === '7. PROYECTOS CON VENCIMIENTOS DE PRIORIDAD ALTA' && fs2(t(7)) === 'Hospital Modelo=2, Carretera del Sur=1' &&
     t(8).series.join('|') === 'Año 2025|Tercer Trimestre - 2026|Cuarto Trimestre - 2026' && t(9).filas[0].k === ECC('Comunicación del Contratista') && t(9).filas[0].t === 2 &&
     t(10).tit === '10. EVOLUCIÓN SEMANAL DE COMUNICACIONES VENCIDAS' && t(10).filas.map(f => f.t).join() === '2,7',
     'las diez tablas, con los títulos de Obras: estado general, por proyecto, por tipo de proyecto, por prioridad y contrato, por organización, por nivel de prioridad, prioridad alta por proyecto, por trimestre, por tipo y la evolución semanal');
  const Gp = M.gpDashGraficos(Vp);
  ok(Gp[1].tit === '2. COMUNICACIONES VENCIDAS POR CONTRATO' && Gp[1].filas.map(f => f.k + '=' + f.t).join() === 'Contratista Principal=4,Supervisor NEC=1' && Gp[6].tit === '7. TIPOS CON VENCIMIENTOS DE PRIORIDAD ALTA' && Gp[9].tit === '10. EVOLUCIÓN POR REPORTE DE COMUNICACIONES VENCIDAS',
     '   dentro del proyecto: por contrato, los tipos de prioridad alta y la evolución por reporte');
  const wb = M.gpLibroDash(X, V, G, { reporte: 'Del document control', filtros: 'Filtros: estado: Vencido', kpi: 'TOTAL DE VENCIDOS', pct: 100 });
  const R = X.utils.sheet_to_json(wb.Sheets.Reporte, { header: 1 }), cab = R[0], fila = R.find(f => f[11] === ref('R7')) || [], sh = wb.Sheets.Reporte;
  const dashT = X.utils.sheet_to_json(wb.Sheets['DASHBOARD DEO'], { header: 1 }), ev = X.utils.sheet_to_json(wb.Sheets['EVOLUCIÓN SEMANAL'], { header: 1 });
  ok(wb.SheetNames.join() === 'Reporte,DASHBOARD DEO,EVOLUCIÓN SEMANAL' && cab.join('|') === M.GP_DASH_REP_COLS.join('|') && cab.length === 28 && R.length === 8 && sh['!autofilter'].ref === 'A1:AB8' && sh.N2.t === 'n' && /dd-mmm-yyyy/.test(sh.N2.z || ''),
     'el Excel en el formato de Obras: la hoja «Reporte» con sus 28 columnas (Ítem, ECC, Contrato, Sector, Tipo de proyecto, Paquete, Proyecto, Nombre, las 12 del document control, Estado, Organización, Nivel de Prioridad, Trimestre, Días vencidos, Año, Mes), fechas de verdad y su filtro');
  ok(fila[1] === '50.300' && fila[2] === 'Supervisor NEC' && fila[3] === 'DEO' && fila[4] === 'Salud' && fila[5] === 'Hospital Modelo' && fila[6] === '100088' && fila[7] === 'Supervisor NEC Hospital Modelo' && fila[19] === 'Vencido' &&
     fila[20] === 'SUPERVISOR NEC' && fila[23] === 'Normal' && fila[24] === 'Cuarto Trimestre - 2026' && fila[25] === 8 && fila[26] === 2026 && fila[27] === 'Octubre',
     '   cada fila como la arma Obras (la R7: 50.300, Supervisor NEC, DEO, Salud, Hospital Modelo, 100088, … Vencido, SUPERVISOR NEC, Normal, Cuarto Trimestre - 2026, 8 días, 2026, Octubre)');
  ok(dashT.some(f => f[0] === 'TOTAL DE VENCIDOS' && f[1] === 7) && dashT.some(f => f[0] === '4. TOTAL DE VENCIDOS POR PRIORIDAD Y CONTRATO') && dashT.some(f => f[0] === '9. TIPO DE COMUNICACIONES VENCIDAS') &&
     ev.length === 3 && ev[1][0] === 'al 2 de octubre' && ev[2][0] === 'del 3 al 9 de octubre' && ev[2][2] === 7,
     '   la hoja «DASHBOARD DEO» (el total y las tablas de los gráficos) y «EVOLUCIÓN SEMANAL» («del 3 al 9 de octubre»: 7)');
  // el clic: un valor (varios a la vez), un tramo (los dos valores) y un reporte
  const GPx = { dash: { f: { es: ['Vencido'] }, col: '' } };
  const clic = (d, k, i) => { vm.runInContext('gpDashClic', ctxClic)(d, k, i); return JSON.stringify(GPx.dash); };
  const ctxClic = vm.createContext({ GP: GPx, GP_DASH_DIM: M.GP_DASH_DIM }); vm.runInContext(require('./reporte-forma').declaracion(gp, 'gpDashClic'), ctxClic);
  const a = clic('uf', 'Salud'), b = clic('uf', 'Proyectos Lineales'), c = clic('uf', 'Salud'), d = clic('or', 'ANIN', 'pi:Alta'), e = clic('or', 'ANIN', 'pi:Alta'), f = clic('es', ''), g = clic('rep', 's:2026-W40');
  ok(a === '{"f":{"es":["Vencido"],"uf":["Salud"]},"col":""}' && b.includes('"uf":["Salud","Proyectos Lineales"]') && c.includes('"uf":["Proyectos Lineales"]') && d.includes('"or":["ANIN"],"pi":["Alta"]') && !/"or"|"pi"/.test(e) && !/"es"/.test(f) && g.includes('"col":"s:2026-W40"'),
     'el clic: elige un valor (varios a la vez; otro clic lo suelta), un tramo elige sus dos valores (otro clic los suelta), «×» quita el filtro y un punto de la evolución elige ese reporte');
}
{
  // el importador: el reporte de Obras (sus titulos: «Tipo de Comunicación», «Fecha y Hora», «Contrato PSC», «Contrato ECC»)
  const cab = M.GP_DASH_REP_COLS.map(t => (t === 'Fecha y Hora' ? 'Fecha y\nHora' : t));
  const fila = [1, '40.100', 'Contratista Principal', 'DEO', 'Salud', 'Hospital Modelo', '100088', 'Contratista Principal Hospital Modelo', '', '40.100 Contratista Principal Hospital Modelo', ECC('Notificación de Alerta Temprana'), 'HM-EC-EWN-000001',
    'DEO - HOSPITAL MODELO - Alerta', '28-oct-2026 9:41:05 AM PET', '30-oct-2026', 'Juan Pérez', CDS, 'Rosa Díaz', ANIN, 'Vencido', 'ANIN', '28-oct-2026', 46323, 'Alta', 'Cuarto Trimestre - 2026', 7, 2026, 'Octubre'];
  const mp = M.gpDetectaColumnas(cab, [fila]), F = M.gpFilasDeHoja([cab, fila], mp)[0] || {};
  ok(cab[mp.tipo] === 'Tipo de Comunicación' && cab[mp.fecha] === 'Fecha y\nHora' && cab[mp.ctoEcc] === 'Contrato ECC' && cab[mp.ctoPsc] === 'Contrato PSC' && F.contrato === '40.100 Contratista Principal Hospital Modelo' && F.tipoCto === 'ECC' &&
     M.gpFechaDe(F.fecha) === '2026-10-28' && F.estadoAconex === 'Vencido' && M.gpFechaReporte('REPORTE DEO - COMUNICACIONES VENCIDAS AL 13.11.2026.xlsx') === '2026-11-13',
     'el importador también lee el reporte de Obras: el tipo, la fecha y hora, los contratos ECC y PSC (no su columna «Contrato»), el estado, y la fecha del reporte por su nombre («… AL 13.11.2026»)');
  // el servidor: la unidad funcional del proyecto y la prioridad del administrador
  const p = GS.gsLimpia('p', { uf: '  Soluciones   Integrales ' }), cfg = GS.gsLimpia('cfg', { prioridad: { '(ecc) comunicacion del contratista': 'Alta', x: 'Urgente', __proto__: 'Alta', 'retroalimentacion': 'Normal' } });
  const doc = { 'p:b.p1': { uf: 'Salud', fase: 'Diseño' } }, rm = GS.gsAplica(doc, 'p', 'b.p1', { uf: 'Educación', fase: 'Obra' }, { admin: false, quien: 'Ana' }, 5), rc = GS.gsAplica({}, 'cfg', 'general', { prioridad: { a: 'Alta' } }, { admin: false, quien: 'Ana' }, 5);
  ok(p.uf === 'Soluciones Integrales' && JSON.stringify(cfg.prioridad) === '{"(ecc) comunicacion del contratista":"Alta","retroalimentacion":"Normal"}' && rm.ok && doc['p:b.p1'].uf === 'Salud' && doc['p:b.p1'].fase === 'Obra' && rc.error === 'solo-administrador',
     'el servidor guarda el tipo de cada proyecto y la prioridad elegida (solo «Alta» o «Normal»); un miembro no las cambia (solo el administrador)');
}

(async () => {
  console.log('--- 2. En un navegador ---');
  const datos = fs.mkdtempSync(path.join(os.tmpdir(), 'v454-')), puerto = 47600 + Math.floor(Math.random() * 400);
  fs.mkdirSync(path.join(datos, 'portal-forma'), { recursive: true }); fs.mkdirSync(path.join(datos, 'gestion'), { recursive: true });
  fs.writeFileSync(path.join(datos, 'portal-proyectos.json'), JSON.stringify({ proyectos: PRO.map(p => ({ id: p.id, nombre: p.nombre, hub: 'b.h', nube: 'ANIN' })) }));
  const HOY = new Date().toISOString().slice(0, 10);
  for (const p of PRO) {
    const filas = [], incid = [];
    for (let n = 0; n < 6; n++) filas.push({ nombre: 'DOC-' + n + '.pdf', ruta: '01 ESTUDIO/SUB' + (n % 2), nivel1: '01 ESTUDIO', nivel2: 'SUB' + (n % 2), nivel3: '', desc: '', estado: ['Aprobado', 'En revision', 'Rechazado'][n % 3], flujo: '', flujoId: '',
      fPrim: '2026-0' + (1 + n) + '-10T10:00:00Z', fUlt: '2026-09-0' + (1 + n) + 'T10:00:00Z', quien: 'Ana', quienUlt: 'Beto', version: 1, peso: 1000, k: 'K' + n, p: 0 });
    for (let n = 0; n < 3; n++) incid.push({ p: 0, e: n % 2 ? 'Cerrado' : 'Abierto', v: 'En plazo', c: 'Plantilla A', t: 'Revisores - ANIN', o: 'Ana', a: 'Consultor', f: '2026-07-0' + (1 + n), n: n + 1, ti: 'Incidencia ' + (n + 1), d: 'descripción ' + n,
      cr: 'Moderada', im: '', ri: '', di: 'ARQ', fv: '', fc: '', fu: '2026-10-25', du: '', doc: 'DOC-' + n + '.pdf' });
    fs.writeFileSync(path.join(datos, 'portal-forma', p.id + '.json'), JSON.stringify({ DF: { filas, proys: [{ id: p.id, nombre: p.nombre }], revs: [], conEstado: true }, incid, flujos: [], hoy: HOY, fecha: HOY + 'T08:00:00Z', quien: 'Erick', hub: 'b.h', archivos: filas.length, incidencias: incid.length, completitud: { completo: true } }));
  }
  fs.writeFileSync(path.join(datos, 'gestion', 'gestion-portafolio.json'), JSON.stringify(docDe()));
  const manana = new Date(Date.now() + 86400000).toISOString().slice(0, 10), H = (c) => crypto.createHash('sha256').update('enlace|' + c).digest('hex');
  fs.writeFileSync(path.join(datos, 'portal-enlaces.json'), JSON.stringify([{ id: 'eA', nombre: 'Enlace con Aconex', vence: manana, huella: H('CODIGO-V454-ENLACE-AAAAAA'), accesos: 0, proyectos: ['b.p1'], ve: { aconex: true } }]));
  const BASE = 'http://127.0.0.1:' + puerto;
  const env = Object.assign({}, process.env, { PORT: String(puerto), DATOS_DIR: datos, HORA_CIERRE: '24', HORA_APERTURA: '0', ADMIN_USER: 'admin', ADMIN_PASS: 'clave-de-prueba', APS_API_BASE: 'http://127.0.0.1:1', PRUEBA_SESION: '1',
    SESSION_SECRET: 'secreto-de-sesion-de-prueba-v454' });
  delete env.GH_TOKEN; delete env.GH_REPO; delete env.VISOR_ACCESO;
  const srv = fs.readFileSync('server.js', 'utf8'), envoltorio = path.join(process.cwd(), '_srv-prueba-v454.js');
  fs.writeFileSync(envoltorio, srv.replace("const API_BASE = 'https://developer.api.autodesk.com';", "const API_BASE = process.env.APS_API_BASE || 'https://developer.api.autodesk.com';"));
  const pr = cp.spawn(process.execPath, [envoltorio], { env, cwd: process.cwd() }); let log = ''; pr.stdout.on('data', t => { log += t; }); pr.stderr.on('data', t => { log += t; });
  const pide = (r) => new Promise((resv) => { const q = http.request({ host: '127.0.0.1', port: puerto, path: r, timeout: 4000 }, (x) => { x.resume(); x.on('end', () => resv(x.statusCode)); }); q.on('error', () => resv(0)); q.on('timeout', () => { q.destroy(); resv(0); }); q.end(); });
  let listo = false; for (let i = 0; i < 80 && !listo; i++) { await new Promise(r => setTimeout(r, 500)); listo = (await pide('/acceso')) === 200; }
  ok(listo, 'el servidor arranca');
  const DESC = path.join(datos, 'desc'); fs.mkdirSync(DESC);
  fs.writeFileSync(path.join(datos, 'conf.json'), JSON.stringify({ B: BASE, SAL: SALIDA, DESC }));
  fs.writeFileSync(path.join(datos, 'v.py'), String.raw`from playwright.sync_api import sync_playwright
import json,sys,os
C=json.load(open(sys.argv[1])); B=C["B"]; SAL=C["SAL"]; DESC=C["DESC"]
R={"err":[]}
def esp(pg, js, t=20000): pg.wait_for_function(js, timeout=t)
def clic(pg, sel):
  pg.click(sel); pg.wait_for_timeout(450)
def ev(pg, js): pg.evaluate(js); pg.wait_for_timeout(450)
TAB=r"""(()=>{const c=document.querySelector('#gpCuerpo'); const k=c.querySelector('.gpDashKpi'); const sel=c.querySelector('[data-gpf="dashCol"]');
 const seg=[...c.querySelectorAll('.gpSeg')].map(s=>({t:s.querySelector('h4 span').innerText, on:[...s.querySelectorAll('.gpSegB.on span')].map(x=>x.innerText), v:[...s.querySelectorAll('.gpSegB')].map(b=>b.querySelector('span').innerText+'='+b.querySelector('b').innerText)}));
 const cajas=[...c.querySelectorAll('[data-caja^="gpd-c"]')]; return {kt:k?k.querySelector('.t').innerText:'', n:k?+k.querySelector('b').innerText:-1, pct:k?k.querySelector('.p').innerText:'', ant:(k&&k.querySelector('.gpHint'))?k.querySelector('.gpHint').innerText:'',
 tit:cajas.map(x=>x.querySelector('h2 span').innerText), svg:cajas.filter(x=>x.querySelector('svg')).length, seg, sel:sel?sel.value:null, ops:sel?[...sel.options].map(o=>o.textContent):[],
 botones:[...c.querySelectorAll('.gpBar button')].filter(b=>getComputedStyle(b).display!=='none').map(b=>b.innerText), chip:(c.querySelector('.gpChip')||{}).innerText||''}})()"""
def baja(pg, sel, nombre):
  with pg.expect_download() as d:
    pg.click(sel)
  ruta=os.path.join(DESC, nombre); d.value.save_as(ruta); return d.value.suggested_filename
def ventana(ctx, pg, sel):
  with ctx.expect_page() as w:
    pg.click(sel)
  p2=w.value; p2.wait_for_load_state(); p2.wait_for_timeout(500)
  out={"titulo":p2.title(), "imprime":"window.print()" in p2.content(), "svg":p2.evaluate("document.querySelectorAll('svg').length")}
  p2.close(); return out
with sync_playwright() as p:
  b=p.chromium.launch()
  ctx=b.new_context(viewport={"width":1600,"height":1000}, accept_downloads=True)
  ctx.request.post(B+"/api/acceso/admin", data={"usuario":"admin","clave":"clave-de-prueba"})
  ctx.request.post(B+"/api/__prueba/sesion-autodesk", data={"token":"tk-a","nombre":"Erick","portal":True})
  pg=ctx.new_page(); pg.on("pageerror", lambda x: R["err"].append("admin: "+str(x)[:300]))
  pg.goto(B+"/portal.html")
  esp(pg, "typeof gpAbre==='function' && PO.rolLeido===true && PO.portCarga && PO.portCarga.hechos===2", 60000)
  # ---- la gestion del portafolio: la pestaña «Dashboard DEO» ----
  pg.click("#pGestion"); pg.wait_for_selector("#gpVentana #gpPests [data-gpt='registro']", timeout=30000)
  R["pests"]=pg.evaluate("[...document.querySelectorAll('#gpPests button')].map(b=>b.innerText.replace(/\\s*\\d+$/,''))")
  pg.evaluate("GP.pest='dash'; gpPinta()"); pg.wait_for_selector("#gpCuerpo .gpDash", timeout=20000); pg.wait_for_timeout(500)   # (v1.459: sin su pestaña)
  R["d0"]=pg.evaluate(TAB)
  try:
    pg.evaluate("document.getElementById('gpCuerpo').scrollTop=0")
    pg.locator("#gpCuerpo").screenshot(path=SAL+"/v1.454-dashboard-deo.png")
  except Exception as e:
    R["cap1"]=str(e)
  # los filtros de la izquierda y los graficos: cada clic filtra todo
  clic(pg, "#gpCuerpo .gpSeg .gpSegB[data-graf='gpd-uf'][data-k='Proyectos Lineales']"); R["d1"]=pg.evaluate(TAB)
  clic(pg, "#gpCuerpo .gpSeg .gpSegX[data-graf='gpd-uf']"); R["d1b"]=pg.evaluate(TAB)
  ev(pg, "document.querySelector(\"#gpCuerpo [data-caja='gpd-c2'] g[data-graf='gpd-pr'][data-k='Hospital Modelo']\").dispatchEvent(new MouseEvent('click',{bubbles:true}))"); R["d2"]=pg.evaluate(TAB)
  ev(pg, "document.querySelector(\"#gpCuerpo [data-caja='gpd-c2'] g[data-graf='gpd-pr'][data-k='Hospital Modelo']\").dispatchEvent(new MouseEvent('click',{bubbles:true}))")
  ev(pg, "document.querySelector(\"#gpCuerpo [data-caja='gpd-c1'] path[data-graf='gpd-es'][data-k='Pendiente']\").dispatchEvent(new MouseEvent('click',{bubbles:true}))"); R["d3"]=pg.evaluate(TAB)
  clic(pg, "#gpCuerpo [data-gpa='dashQuita']"); R["d4"]=pg.evaluate(TAB)
  ev(pg, "document.querySelector(\"#gpCuerpo [data-caja='gpd-c4'] rect[data-graf='gpd-or'][data-k='ANIN'][data-i='pi:Alta']\").dispatchEvent(new MouseEvent('click',{bubbles:true}))"); R["d5"]=pg.evaluate(TAB)
  clic(pg, "#gpCuerpo [data-gpa='dashQuita']")
  ev(pg, "document.querySelector(\"#gpCuerpo [data-caja='gpd-c8'] .gpEvoLey span[data-k='Año 2025']\").dispatchEvent(new MouseEvent('click',{bubbles:true}))"); R["d6"]=pg.evaluate(TAB)
  clic(pg, "#gpCuerpo [data-gpa='dashQuita']")
  ev(pg, "document.querySelector(\"#gpCuerpo [data-caja='gpd-c10'] g[data-graf='gpd-rep']\").dispatchEvent(new MouseEvent('click',{bubbles:true}))"); R["d7"]=pg.evaluate(TAB)
  pg.select_option("#gpCuerpo [data-gpf='dashCol']", ""); pg.wait_for_timeout(400); R["d7b"]=pg.evaluate(TAB)
  # agrandar: el grafico en grande, y alli el clic tambien filtra
  clic(pg, "#gpCuerpo [data-zoom='gpd-c9']"); pg.wait_for_selector("#gpZoom svg", timeout=8000)
  R["z0"]=pg.evaluate("({t:document.querySelector('#gpZoom .gpCab b').innerText, w:Math.round(document.querySelector('#gpZoom svg').getBoundingClientRect().width)})")
  ev(pg, "document.querySelector(\"#gpZoom g[data-graf='gpd-ti']\").dispatchEvent(new MouseEvent('click',{bubbles:true}))")
  R["z1"]=pg.evaluate("({n:+document.querySelector('#gpCuerpo .gpDashKpi b').innerText, enZoom:!!document.querySelector('#gpZoom svg g[opacity=\"0.35\"]')})")
  pg.evaluate("document.querySelectorAll('#gpZoom').forEach(m=>m.remove()); GP.zoom=null"); clic(pg, "#gpCuerpo [data-gpa='dashQuita']")
  # exportar: Excel (formato de Obras), HTML y PDF
  R["xN"]=baja(pg, "#gpCuerpo [data-gpa='dashExcel']", "dash.xlsx"); R["hN"]=baja(pg, "#gpCuerpo [data-gpa='dashHtml']", "dash.html"); R["pdf"]=ventana(ctx, pg, "#gpCuerpo [data-gpa='dashPdf']")
  # el administrador: la unidad funcional de la carretera y la prioridad de «Comunicación del Contratista»
  clic(pg, "#gpCuerpo [data-gpa='dashCfg']"); pg.wait_for_selector(".gpModal [data-gpdcu='b.p2']", timeout=8000)
  R["cfgV"]=pg.evaluate("(()=>{const m=[...document.querySelectorAll('.gpModal')].pop(); return {t:m.querySelector('.gpCab b').innerText, uf:[...m.querySelectorAll('[data-gpdcu]')].map(s=>s.getAttribute('data-gpdcu')+':'+s.options[0].text), pr:m.querySelectorAll('[data-gpdcp]').length, rs:getComputedStyle(m).resize}})()")
  pg.select_option(".gpModal [data-gpdcu='b.p2']", "Soluciones Integrales"); pg.select_option(".gpModal [data-gpdcp='(ecc) comunicacion del contratista']", "Alta")
  pg.click(".gpModal .gpMp button.gpPrim"); pg.wait_for_timeout(1500)
  R["cfgD"]=pg.evaluate("fetch('/api/gestion',{credentials:'include'}).then(x=>x.json()).then(j=>({uf:(j.doc['p:b.p2']||{}).uf, pr:(j.doc.cfg||{}).prioridad}))")
  R["d8"]=pg.evaluate(TAB)
  # ---- dentro del proyecto («Aconex») ----
  pg.evaluate("gpCierra()"); pg.wait_for_timeout(300)
  pg.click(".pCard[data-pk='b.p1']"); pg.wait_for_timeout(1200); pg.click("#pPortVer")
  esp(pg, "PO.sel==='b.p1' && PO_FORMA.pid==='b.p1' && PO_FORMA.estado==='listo' && !!document.querySelector('#pTabCont .pExp')", 60000); pg.wait_for_timeout(600)
  pg.click("#pTabCont .pests [data-pest='ax']"); pg.wait_for_selector("#pAconexCasa #gpVentana.gpDock #gpPests button", timeout=30000); pg.wait_for_timeout(800)   # (v1.459: «Dashboard Aconex»)
  R["dk"]=pg.evaluate("[...document.querySelectorAll('#pAconexCasa #gpPests button')].map(b=>b.innerText.replace(/\\s*\\d+$/,''))")
  R["dkA"]=pg.evaluate("!!document.querySelector('#pAconexCasa [data-caja=\"gpa-c1\"] svg.gpPizza') && !!document.querySelector('#pAconexCasa [data-caja=\"gpa-c10\"]')")
  # ---- el enlace compartido con «Aconex»: solo mirar ----
  cv=b.new_context(viewport={"width":1600,"height":1000})
  pv=cv.new_page(); pv.on("pageerror", lambda x: R["err"].append("enlace: "+str(x)[:300]))
  pv.goto(B+"/portal/v/CODIGO-V454-ENLACE-AAAAAA"); esp(pv, "typeof PO!=='undefined' && PO.proyectos && PO.proyectos.length>=1 && !!PO.enlace", 60000); pv.wait_for_timeout(1000)
  pv.evaluate("document.querySelector(\"#pLista .proy[data-k='b.p1']\").click()")
  esp(pv, "PO.sel==='b.p1' && PO_FORMA.pid==='b.p1' && PO_FORMA.estado==='listo' && !!document.querySelector('#pFormaVivo .pCajBtns')", 60000); pv.wait_for_timeout(1000)
  pv.click("#pTabCont .pests [data-pest='ax']"); pv.wait_for_selector("#pAconexCasa #gpPests button", timeout=30000); pv.wait_for_timeout(800)   # (v1.459: «Dashboard Aconex», con los graficos del tablero)
  R["vdk"]=pv.evaluate("[...document.querySelectorAll('#pAconexCasa #gpPests button')].map(b=>b.innerText.replace(/\\s*\\d+$/,''))")
  R["v0"]=pv.evaluate("!!document.querySelector('#pAconexCasa [data-caja=\"gpa-c1\"] svg.gpPizza')")
  ev(pv, "document.querySelector(\"#pAconexCasa [data-caja='gpa-c1'] path[data-k='Vencido']\").dispatchEvent(new MouseEvent('click',{bubbles:true}))"); R["v1"]=pv.evaluate("JSON.stringify(GP.reg.rep||null)")
  b.close()
print(json.dumps(R))
`);
  const salida = await new Promise((resv) => { const pp = cp.spawn('python3', [path.join(datos, 'v.py'), path.join(datos, 'conf.json')]); let so = '', se = ''; pp.stdout.on('data', t => { so += t; }); pp.stderr.on('data', t => { se += t; }); pp.on('close', () => resv({ so, se })); });
  let B = null; try { B = JSON.parse(salida.so.trim().split('\n').pop()); } catch (e) { B = null; }
  pr.kill(); try { fs.unlinkSync(envoltorio); } catch (e) {}
  if (B && process.env.V454_DEPURA) { fs.writeFileSync(process.env.V454_DEPURA, JSON.stringify(B, null, 1)); fs.cpSync(DESC, process.env.V454_DEPURA + '-desc', { recursive: true }); }
  if (!B) { ok(false, 'el portal se abrio en el navegador'); console.log(salida.se.slice(-3000), log.slice(-1500)); }
  else {
    ok(!B.err.length, 'sin errores de JavaScript' + (B.err.length ? ': ' + B.err.join(' | ') : ''));
    const d0 = B.d0, seg = (d, t) => (d.seg.find(s => s.t === t) || { on: [], v: [] });
    ok(B.pests.join('|').includes('Registro contractual NEC|Alertas propuestas') && !B.pests.includes('Dashboard DEO'), '(v1.459) «Gestión del portafolio» ya no tiene la pestaña «Dashboard DEO»; el tablero se sigue armando por dentro');
    ok(d0.kt === 'TOTAL DE VENCIDOS' && d0.n === 7 && d0.pct === '100% DEL TOTAL' && /▲ 5 frente al reporte anterior \(2\)/.test(d0.ant) && d0.tit.length === 10 && d0.svg === 10 &&
       d0.tit[0] === '1. ESTADO GENERAL DE COMUNICACIONES' && d0.tit[9] === '10. EVOLUCIÓN SEMANAL DE COMUNICACIONES VENCIDAS',
       'el total de vencidos (7, 100% del total; ▲ 5 frente al reporte anterior) y los diez gráficos, con los títulos de Obras');
    ok(seg(d0, 'Tipo de proyecto').v.join() === 'Salud=5,Proyectos Lineales=2' && seg(d0, 'Proyecto').v.join() === 'Hospital Modelo=5,Carretera del Sur=2' && seg(d0, 'Estado').on.join() === 'Vencido' && seg(d0, 'Estado').v.join() === 'Vencido=7,Pendiente=2' &&
       d0.sel === '' && d0.ops[0] === 'Reporte: el último (09-oct-2026)' && d0.ops.includes('Hasta el 02-oct-2026') && d0.botones.join('|') === 'Quitar filtros|Tipo de proyecto y prioridad|Excel|HTML|PDF',
       '   a la izquierda los filtros de Obras (tipo de proyecto, proyecto y estado: «Vencido» elegido); arriba el reporte, «Quitar filtros», «Tipo de proyecto y prioridad» y «Exportar: Excel · HTML · PDF»');
    ok(B.d1.n === 2 && seg(B.d1, 'Tipo de proyecto').on.join() === 'Proyectos Lineales' && B.d1b.n === 7 && B.d2.n === 5 && B.d3.n === 9 && B.d3.kt === 'TOTAL: VENCIDO, PENDIENTE' && B.d4.n === 7 && B.d4.kt === 'TOTAL DE VENCIDOS',
       'cada clic filtra todo: un tipo de proyecto (2; «×» la suelta: 7), un proyecto en «Por proyecto» (5), «Pendiente» en el estado general (vencidas y pendientes: 9) y «Quitar filtros» (7)');
    ok(B.d5.n === 3 && /organización ANIN · prioridad Alta/.test(B.d5.chip) && B.d6.n === 1 && B.d7.n === 2 && B.d7.sel === 's:2026-W40' && B.d7b.n === 7,
       '   un tramo elige sus dos valores (ANIN y Alta: 3), la leyenda de «Por trimestre» («Año 2025»: 1) y un punto de la evolución elige ese reporte (el 02-oct: 2; y se vuelve al último)');
    ok(B.z0.t === '9. TIPO DE COMUNICACIONES VENCIDAS' && B.z0.w > 700 && B.z1.n === 2 && B.z1.enZoom, 'cada gráfico se agranda, y en grande el clic también filtra (un tipo: 2)');
    const xa = (() => { try { const wb = X.read(fs.readFileSync(path.join(DESC, 'dash.xlsx'))); return { n: wb.SheetNames, R: X.utils.sheet_to_json(wb.Sheets.Reporte, { header: 1 }), D: X.utils.sheet_to_json(wb.Sheets['DASHBOARD DEO'], { header: 1 }) }; } catch (e) { return null; } })();
    ok(xa && B.xN === 'REPORTE_DEO_-_COMUNICACIONES_VENCIDAS_AL_09.10.2026.xlsx' && xa.n.join() === 'Reporte,DASHBOARD DEO,EVOLUCIÓN SEMANAL' && xa.R.length === 8 && xa.R[0].length === 28 && xa.D.some(f => f[0] === 'TOTAL DE VENCIDOS' && f[1] === 7),
       'el Excel en el formato de Obras: ' + B.xN + ' (Reporte con las 7, DASHBOARD DEO y EVOLUCIÓN SEMANAL)');
    const ha = (() => { try { return fs.readFileSync(path.join(DESC, 'dash.html'), 'utf8'); } catch (e) { return ''; } })();
    ok(/^DASHBOARD_DEO_-_COMUNICACIONES_VENCIDAS_AL_09\.10\.2026\.html$/.test(B.hN) && /DASHBOARD DEL ESTADO DE COMUNICACIONES - ACONEX/.test(ha) && (ha.match(/<svg/g) || []).length >= 10 && !/<[a-z]+ [^>]*data-gpa=/.test(ha) && B.pdf.imprime && B.pdf.svg >= 10,
       '   el HTML (el tablero tal como se ve, sin botones) y el PDF (la ventana de imprimir con el tablero)');
    ok(/Tipo de proyecto y prioridad/.test(B.cfgV.t) && B.cfgV.uf.join() === 'b.p1:Del nombre: Salud,b.p2:Del nombre: Proyectos Lineales' && B.cfgV.pr === 8 && B.cfgV.rs === 'both' &&
       B.cfgD.uf === 'Soluciones Integrales' && B.cfgD.pr['(ecc) comunicacion del contratista'] === 'Alta' && seg(B.d8, 'Tipo de proyecto').v.join() === 'Salud=5,Soluciones Integrales=2',
       'el administrador elige el tipo de un proyecto y la prioridad de un tipo (ventana que se mueve y se agranda); se guarda en el servidor y el tablero la usa');
    ok(B.dk.join('|') === 'Dashboard Aconex|Alertas propuestas' && B.dkA, '(v1.459) dentro del proyecto: «Dashboard Aconex» (antes «Registro ACONEX»), con los gráficos del tablero (la torta y la evolución por reporte)');
    ok(B.vdk.join('|') === 'Dashboard Aconex|Alertas propuestas' && B.v0 && /"e":"Vencido"/.test(B.v1), '   en el enlace compartido con «Aconex»: «Dashboard Aconex» con sus gráficos, y filtran (Vencido)');
    ok(!B.cap1 && fs.existsSync(path.join(SALIDA, 'v1.454-dashboard-deo.png')), 'captura');
  }
  fs.rmSync(datos, { recursive: true, force: true });
  if (fallos) { console.log('\n== ' + fallos + ' FALLOS =='); process.exit(1); }
  console.log('\n== v1.454 EN ORDEN ==');
})().catch(e => { console.log('FALLO (excepcion): ' + (e && e.stack || e)); process.exit(1); });
