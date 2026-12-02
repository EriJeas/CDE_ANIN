/*
 * BATERIA v1.423 — LA ESPECIALIDAD REAL EN LA MATRIZ Y LAS CINCO CATEGORIAS, CON SU SUSTENTO.
 *
 * Erick (27/10/2026): en la matriz "tipo de documento x especialidad" salian como especialidad "EMS", "Planos", "% Pasa"...
 * ("eso debe corresponder a una especialidad... generalmente el nombre del documento... se encuentra en la portada del
 * documento"); "Otros" se llevaba observaciones planimetricas; cada grafico por categoria debe poder agrandarse; segregar mejor
 * entre contractual, diseno y planimetria; y una quinta categoria, "Criterio constructivo" (obra en ejecucion: Yungay, IREN Sur).
 * Se prueba:
 *   1. lo puro: las especialidades viales (Canteras, EMS, % Pasa, Trafico, DL 1192...); un valor que no es especialidad
 *      ("Correccion", "Planos") ya no se usa: la del documento y, si no, la de su portada; leer la especialidad de una portada;
 *      las reglas guardadas antes se ponen al dia solas; las categorias de las observaciones reales (Sechura y las de la captura
 *      G27..G50, mas las de obra), con su sustento; la respuesta de la IA (con y sin adornos) en el servidor;
 *   2. el servidor real (un Autodesk y una IA de mentira) y el portal en un navegador: la matriz sin valores que no son
 *      especialidad; "Leer la portada" lee SOLO la primera pagina del PDF (por partes) y la especialidad queda guardada para
 *      todos; las cinco categorias con un grafico agrandable cada una; "Clasificar con IA" con su porque; lo fijado a mano manda;
 *      un proyecto vial en la pantalla inicial con sus especialidades (v1.444: en su tablero; la portada ya no lleva la relacion).
 */
'use strict';
const fs = require('fs'), vm = require('vm'), path = require('path'), os = require('os'), cp = require('child_process'), http = require('http');
let fallos = 0;
const ok = (c, m) => { if (c) console.log('  OK  ' + m); else { console.log('FALLO ' + m); fallos++; } };
const srv = fs.readFileSync('server.js', 'utf8'), po = fs.readFileSync('public/js/portal.js', 'utf8'), ri = fs.readFileSync('public/js/relacion-incidencias.js', 'utf8');
const html = fs.readFileSync('public/portal.html', 'utf8'), idx = fs.readFileSync('public/index.html', 'utf8');
const { declaracion } = require('./reporte-forma');
const RI = require('./public/js/relacion-incidencias.js');
const SALIDA = fs.existsSync('/mnt/user-data/outputs') ? '/mnt/user-data/outputs' : os.tmpdir();

console.log('--- 0. Donde esta cada cosa ---');
ok(ri.includes("const RI_CATS = ['Contractuales', 'Planimétricas', 'Diseño', 'Criterio constructivo', 'Otros'];") && ri.includes('function riCatDetalle(t, P) {') && ri.includes('function riEspecialidad(x, fila, P, portada) {') &&
   ri.includes('function riEspDePortada(texto, P) {') && ri.includes('async function riPortadasLee() {') && ri.includes('async function riCatIAClasifica(todo) {') && ri.includes("data-zoom=\"' + id + '\"") &&
   ri.includes('function riEspsAlDia(r) {') && ri.includes('function riCatsAlDia(r) {') && ri.includes('const RI_SUMA_423 = {') && ri.includes('function riPortadaEsp(pt, P) {') && ri.includes('function riCatIAPendientes(A, pid, todo) {'),
   'relacion-incidencias.js: cinco categorias con su sustento, la especialidad (documento y portada), "Clasificar con IA", cada grafico con su ⤢, las reglas guardadas al dia');
ok(srv.includes("const CAT_COD = new Set(['C', 'P', 'D', 'K', 'O']);") && srv.includes("app.post('/api/portal/:pid/categorias-ia', requirePortal,") && srv.includes('function iaCatParsea(texto, n) {') &&
   srv.includes("app.get('/api/portal/:pid/portadas', requirePortal, portLeeApi);") && srv.includes("app.post('/api/portal/:pid/portadas', requirePortal,") && srv.includes("app.get('/api/portal/:pid/portada-pdf', requirePortal,") &&
   srv.includes("app.get('/api/enlace/portadas/:pid', requireEnlace, portLeeApi);") && srv.includes('async function portStorageDe(req, pid, q) {') && srv.includes('function iaCatCodigo(v) {'),
   'el servidor: la categoria K, la clasificacion con IA (solo el administrador), las portadas (leer por partes, guardar, ver tambien desde el enlace)');
ok(/<script src="js\/portal\.js\?v=545"><\/script>/.test(html) && /<script src="js\/relacion-incidencias\.js\?v=545"><\/script>/.test(html) && /\?v=545/.test(idx) && !/\?v=489/.test(idx + html), 'token de cache 490');

(async () => {
  console.log('--- 1. Lo puro (el codigo real) ---');
  const P = RI.riPrepara(null);
  {
    const v = ['Canteras', 'EMS', '% Pasa', 'Hidrología', 'Tráfico', 'Modificatorias DL 1192', 'Gestión del riesgo', 'Calicatas', 'Seguridad vial', 'Seguridad', 'Corrección', 'Planos', 'Deficiencia informativa', 'General']
      .map(t => t + '=' + (RI.riEspDeTexto(t, P, true) || '-'));
    ok(v.join('|') === 'Canteras=Canteras y fuentes de agua|EMS=Geotecnia|% Pasa=Suelos y pavimentos|Hidrología=Hidrología e hidráulica|Tráfico=Tráfico|Modificatorias DL 1192=Afectaciones prediales|Gestión del riesgo=Gestión de riesgos|Calicatas=Geotecnia|Seguridad vial=Señalización y seguridad vial|Seguridad=Seguridad y evacuación|Corrección=-|Planos=-|Deficiencia informativa=-|General=-',
       'las especialidades de las obras viales; "Correccion", "Planos", "Deficiencia informativa" y "General" no son especialidades: ' + v.join(' · '));
    const e = (x, f, port) => { const r = RI.riEspecialidad(x, f || null, P, port); return r.esp + '/' + r.por + (r.noRec && r.noRec.length ? '/' + r.noRec.join('+') : ''); };
    const lam = { nombre: 'LAMINA-0001.pdf', ruta: 'Project Files/ENTREGA 3', k: 'LAM1' };   // (como lo guarda el analisis: los PDF sin su version de Forma)
    const casos = [e({ ti: 'ANIN-Arquitectura', di: 'Planos' }), e({ ti: 'Obs 1', di: 'Canteras' }), e({ ti: 'Obs 2', di: 'Corrección' }, { nombre: 'IREN-SUR-IIEE-PL-0001.pdf', ruta: 'X' }),
      e({ ti: 'Obs 3', di: 'Planos' }, lam), e({ ti: 'Obs 3', di: 'Planos' }, lam, (f) => f.k === 'LAM1' ? { texto: 'GOBIERNO REGIONAL\nESTUDIO DE HIDROLOGÍA E HIDRÁULICA' } : null), e({ ti: 'ANIN-Patología' })];
    ok(casos.join(' | ') === 'Arquitectura/título | Canteras y fuentes de agua/disciplina | Instalaciones eléctricas/documento/Corrección | (sin especialidad)//Planos | Hidrología e hidráulica/portada del documento/Planos | (sin especialidad)//Patología',
       'la ESPECIALIDAD: titulo, Disciplina (si es una especialidad), documento, portada; el valor que no es especialidad queda anotado, no como columna: ' + casos.join(' · '));
    const p1 = RI.riEspDePortada('GOBIERNO REGIONAL DE LA LIBERTAD\nEXPEDIENTE TÉCNICO\nESTUDIO DE HIDROLOGÍA E HIDRÁULICA\nVOLUMEN III', P), p2 = RI.riEspDePortada('HOSPITAL X\nESPECIALIDAD: INSTALACIONES SANITARIAS\nLÁMINA IS-01', P),
      p3 = RI.riEspDePortada('PLANOS DE ARQUITECTURA\nARQUITECTURA - PLANTA PRIMER PISO\nCORTE A-A', P), p4 = RI.riEspDePortada('INFORME MENSUAL\nOCTUBRE 2026', P);
    ok(p1.esp === 'Hidrología e hidráulica' && /ESTUDIO DE HIDROLOG/.test(p1.linea) && p2.esp === 'Instalaciones sanitarias' && /ESPECIALIDAD/.test(p2.linea) && p3.esp === 'Arquitectura' && p4.esp === '',
       'la especialidad de una PORTADA: lo rotulado (ESTUDIO DE..., ESPECIALIDAD:...) o lo que mas se repite; nada si no lo dice: ' + [p1.esp, p2.esp, p3.esp, p4.esp || '-'].join(' · '));
    ok(RI.riClaveDoc({ k: 'LIN1' }) === 'LIN1' && RI.riClaveDoc({ tipUrn: 'urn:adsk.wipprod:fs.file:vf.ABC123?version=4' }) === 'ABC123', '   la clave del documento es la del visor (su linaje o su version)');
    // (revision: el rotulo solo en su linea; lo guardado es el TEXTO y la especialidad se decide con las reglas vigentes)
    const p6 = RI.riEspDePortada('GOBIERNO REGIONAL\nESTUDIO DE HIDROLOGIA E HIDRAULICA DEL PROYECTO MEJORAMIENTO DE LA CARRETERA DEPARTAMENTAL LI-123 TRAMO EMP. PE-10 - SANTIAGO DE CHUCO', P);
    ok(p6.esp === 'Hidrología e hidráulica', '   (revision) un rotulo con mas de 90 letras detras tambien vale: ' + (p6.esp || '-'));
    const p5 = RI.riEspDePortada('HOSPITAL X\nESPECIALIDAD:\nARQUITECTURA\nPLANTA GENERAL', P), pt = { texto: RI.riPortadaRecorta('x\n' + 'LINEA DE RELLENO DEL DIBUJO\n'.repeat(300) + 'ESPECIALIDAD:\nINSTALACIONES ELECTRICAS') };
    const Pmia = RI.riPrepara(Object.assign({}, RI.RI_REGLAS_BASE, { especialidades: [{ esp: 'Electricidad', cod: [], pal: ['instalaciones electricas'] }], espVersion: 2 }));
    ok(p5.esp === 'Arquitectura' && pt.texto.length <= 2000 && /^ESPECIALIDAD:\nINSTALACIONES ELECTRICAS/.test(pt.texto) && RI.riPortadaEsp(pt, P).esp === 'Instalaciones eléctricas' && RI.riPortadaEsp(pt, Pmia).esp === 'Electricidad',
       '   el rotulo solo en su linea ("ESPECIALIDAD:" y debajo "ARQUITECTURA"); se guardan las lineas (lo rotulado primero, 2.000 letras) y la especialidad se decide con las reglas VIGENTES (otras reglas: otra especialidad, sin volver a bajar el PDF)');
    ok(RI.riPortadaUrl('b.p1', { k: 'LAM1' }, 'wipemea') === '/api/portal/b.p1/portada-pdf?k=LAM1&region=wipemea' && RI.riPortadaUrl('b.p1', { k: 'M1', tipUrn: 'urn:adsk.wipprod:fs.file:vf.M1?version=3' }, '') === '/api/portal/b.p1/portada-pdf?version=urn%3Aadsk.wipprod%3Afs.file%3Avf.M1%3Fversion%3D3' &&
       RI.riRegionDe({ cls: [{ fila: { k: 'A' } }, { fila: { tipUrn: 'urn:adsk.wipemea:fs.file:vf.B?version=1' } }] }) === 'wipemea' &&
       RI.riPortPendientes({ cls: [{ esp: RI.RI_SIN.esp, fila: { nombre: 'A.pdf', k: 'LAM1' }, x: {} }, { esp: RI.RI_SIN.esp, fila: { nombre: 'B.pdf', k: '../x' }, x: {} }] }).length === 0,
       '   el PDF se pide por su CLAVE (el analisis guardado no conserva la version de los PDF) y la region de Forma de los otros archivos; una clave rara no se pide');
  }
  {
    // (revision: en los hospitales la especialidad sigue siendo la de antes; las viales solo entran donde antes no habia ninguna; y frases que la CONTIENEN desplazan a la palabra suelta)
    const h = [['Señalización de seguridad y evacuación', 'Seguridad y evacuación'], ['vulnerabilidad estructural', 'Estructuras'], ['nivel de rasante de las cajas de registro', '-'], ['Red de alcantarillado', '-'],
      ['cableado estructurado', 'Comunicaciones'], ['Estudio de mecánica de suelos', 'Geotecnia'], ['Señalización vial', 'Señalización y seguridad vial'], ['Instalaciones sanitarias', 'Instalaciones sanitarias'],
      ['Sistema TIC y señalética', 'Comunicaciones'], ['Red TIC - alineamiento vertical', 'Comunicaciones']].map(([t, esp]) => [t, esp, RI.riEspDeTexto(t, P, false) || '-'])
      .concat([['TRF', 'Tráfico'], ['HID', 'Hidrología e hidráulica'], ['IE - Subestación TRF', 'Instalaciones eléctricas']].map(([t, esp]) => [t, esp, RI.riEspDeTexto(t, P, true) || '-']));
    const d = [[{ nombre: 'PRE-ENTREGA ARQUITECTURA.pdf', ruta: 'Project Files/ENTREGA' }, 'Arquitectura'], [{ nombre: 'Plano 01.pdf', ruta: 'Project Files/ARQUITECTURA/Senalizacion y evacuacion' }, 'Arquitectura'],
      [{ nombre: 'EMS-001.pdf', ruta: 'Project Files/ESTUDIOS' }, 'Geotecnia'], [{ nombre: 'SE-TRF-01.pdf', ruta: 'Project Files/04_IE' }, 'Instalaciones eléctricas'],
      [{ nombre: 'HID-01 Sistema contra incendio.pdf', ruta: 'Project Files' }, 'Seguridad y evacuación'], [{ nombre: 'EMS-01 Memoria.pdf', ruta: 'Project Files/02_ES' }, 'Estructuras'],
      [{ nombre: 'CLL-HID-001.pdf', ruta: 'Project Files/ESTUDIOS' }, 'Hidrología e hidráulica']].map(([f, esp]) => [f.ruta + '/' + f.nombre, esp, RI.riEspDoc(f, P) || '-']);
    const mal = h.concat(d).filter(x => x[1] !== x[2]);
    ok(!mal.length, 'en los HOSPITALES la especialidad es la de antes (Senalizacion de seguridad y evacuacion, PRE-ENTREGA ARQUITECTURA, la carpeta ARQUITECTURA; los codigos viales nuevos van despues de las palabras: SE-TRF-01 de la carpeta IE, HID-01 contra incendio, EMS-01 de ES; "tic" no esta en "senaletica"); "seguridad vial", "mecanica de suelos", "cableado estructurado": la frase que contiene a la palabra' + (mal.length ? ' · distintas: ' + mal.map(x => x.join(' -> ')).join(' | ') : ''));
  }
  {
    // reglas guardadas con la v1.421 (sin espVersion/catVersion): se suman las especialidades viales y las categorias nuevas, sin quitar lo escrito
    const v421 = { version: 2, tipos: RI.RI_REGLAS_BASE.tipos, especialidades: [{ esp: 'Arquitectura', cod: ['AR'], pal: ['arquitect', 'mi palabra'] }, { esp: 'Patología', cod: [], pal: ['patolog'] }],
      sinonimos: [], categorias: [{ cat: 'Contractuales', pal: ['contrato', 'mi clausula'] }, { cat: 'Planimétricas', pal: ['membrete'] }, { cat: 'Diseño', pal: ['junta'] }], cercania: 0.5, similitud: 40 };
    const E = RI.riEspsAlDia(v421), C = RI.riCatsAlDia(v421);
    ok(E[0].pal.includes('mi palabra') && !E[0].cod.includes('ARQ') && E.some(x => x.esp === 'Patología') && E.some(x => x.esp === 'Canteras y fuentes de agua') && C.find(x => x.cat === 'Contractuales').pal.includes('mi clausula') &&
       C.some(x => x.cat === 'Criterio constructivo') && C.some(x => x.cat === 'Otros' && x.pal.includes('marcar aqui')),
       'unas reglas guardadas con la v1.421 se ponen al dia solas: suman las especialidades viales, "Criterio constructivo" y las frases de "Otros", sin quitar lo que escribio el administrador (ni devolverle el codigo ARQ que quito)');
    // (revision: solo se suma lo NUEVO de la v1.423: lo que el administrador quito o movio no vuelve)
    const quito = { version: 2, tipos: RI.RI_REGLAS_BASE.tipos, especialidades: [{ esp: 'Comunicaciones', cod: ['IC'], pal: ['comunicacion'] }], sinonimos: [], cercania: 0.5, similitud: 40,
      categorias: [{ cat: 'Contractuales', pal: ['contrato'] }, { cat: 'Planimétricas', pal: ['membrete'] }, { cat: 'Diseño', pal: ['junta', 'cota'] }] };
    const E2 = RI.riEspsAlDia(quito), C2 = RI.riCatsAlDia(quito);
    ok(!E2.find(x => x.esp === 'Comunicaciones').cod.includes('COM') && !E2.some(x => x.esp === 'Arquitectura') && E2.some(x => x.esp === 'Tráfico') && !C2.find(x => x.cat === 'Planimétricas').pal.includes('cota') &&
       C2.find(x => x.cat === 'Planimétricas').pal.includes('numerar') && RI.riCatDeTexto('Falta la cota del eje', RI.riPrepara(quito)) === 'Diseño',
       '   solo se suma lo NUEVO de la v1.423: el codigo COM, la especialidad Arquitectura o la palabra "cota" (movida a Diseno) que el administrador quito no vuelven');
    const ren = { version: 2, tipos: RI.RI_REGLAS_BASE.tipos, sinonimos: [], cercania: 0.5, similitud: 40, especialidades: [{ esp: 'Arquitectura', cod: ['AR'], pal: ['arquitect'] }, { esp: 'Mecánica de suelos', cod: ['GEO'], pal: ['geotecn'] }],
      categorias: [{ cat: 'Contractuales', pal: ['contrato'] }, { cat: 'Planimétricas', pal: ['membrete', 'rotulo'] }, { cat: 'Diseño', pal: ['junta'] }] };
    const E3 = RI.riEspsAlDia(ren), C3 = RI.riCatsAlDia(ren);
    ok(!E3.some(x => x.esp === 'Topografía' || x.esp === 'Geotecnia') && E3.some(x => x.esp === 'Tráfico') && !C3.find(x => x.cat === 'Planimétricas').pal.includes('codific') && C3.find(x => x.cat === 'Planimétricas').pal.includes('numerar'),
       '   (revision) la Topografia que borro o la Geotecnia que renombro ("Mecanica de suelos") no vuelven, y una palabra nueva que cubre una quitada ("codific" por "codificacion") no se suma');
    const v423 = Object.assign({}, v421, { espVersion: 2, catVersion: 2 });
    ok(RI.riEspsAlDia(v423) === v423.especialidades && RI.riCatsAlDia(v423) === v423.categorias, '   y unas guardadas desde la v1.423 se usan tal cual (si el administrador quito algo, no vuelve)');
  }
  {
    const C = [
      ['G1', 'SE HA VERIFICADO QUE LOS PLANOS REMITIDOS NO PRESENTAN EVIDENCIA DE HABER SIDO EXTRAÍDOS DIRECTAMENTE DEL MODELO BIM, TAL COMO EXIGE EL CONTRATO.', 'Contractuales'],
      ['G7', 'No se presenta en la red de agua caliente y en la de retorno de agua caliente las juntas de dilatación (Anexo 3, Requerimiento de diseño, 3.7.5.).', 'Diseño'],
      ['G12', 'Se solicita identificar los elementos representados, así como mejorar la expresión gráfica del plano', 'Planimétricas'],
      ['G27', 'Se solicita identificar el tipo de falso cielo raso.', 'Planimétricas'],
      ['G28', 'Drenaje pluvial sin dimensionamiento ni memoria (CE.040). El detalle muestra "Canaleta para drenaje pluvial" pero no define sección, pendiente longitudinal', 'Diseño'],
      ['G29', 'Se deberá actualizar el plano de acuerdo al levantamiento de las presentes observaciones (RIBA 4) de la especialidad de instalaciones sanitarias', 'Otros'],
      ['G32', 'Similar a la observación del plano: Planta de Encofrado - Sector A1 - Primer Nivel', 'Otros'],
      ['G33', 'Diferencie los circuitos con el mismo nombre pero de diferente tablero o sub tablero.', 'Planimétricas'],
      ['G35', 'General: En ese sentido, se deja constancia de que, una vez presentada la versión completa y actualizada, podrían identificarse nuevas incidencias', 'Otros'],
      ['G40', 'se constata que los cerramientos acristalados tipo Muro Cortina presentan un nivel de desarrollo genérico y bidimensional', 'Contractuales'],
      ['G42', 'al publicar los modelos de Revit en Autodesk Forma, el Consultor no está publicando las vistas 2D (planos) y/o la vista 3D; si bien el Anexo 02 - Requerimientos de Dis', 'Contractuales'],
      ['G43', 'Todos los gabinetes contra incendio (GCI) deberán ser numerados.', 'Planimétricas'],
      ['G45', 'marcar aquí', 'Otros'],
      ['G46', 'La observación es equivalente a la del plano de vigas del sector A - primer nivel. De dicho documento, solo se verifica la viga BA/3V-03', 'Otros'],
      ['G48', 'Se solicita colocar la materialidad del contrazócalo, a fin de identificar claramente las especificaciones del elemento y asegurar su correcta ejecución en obra', 'Planimétricas'],
      ['G49', 'se constata una inconsistencia geométrica en las transiciones de los acabados de pisos, ya que las líneas de cambio de material no se encuentran correctamente', 'Planimétricas'],
      ['K1', 'Se verificó que el vaciado de la losa del eje 3 se ejecutó sin las juntas de construcción indicadas; el residente de obra debe proponer el tratamiento.', 'Criterio constructivo'],
      ['K2', 'Durante la ejecución de la partida de excavación se encontró napa freática; se sugiere modificar el procedimiento constructivo con bombeo.', 'Criterio constructivo'],
      ['K3', 'La tubería se instaló con pendiente menor a la del expediente; registrar en el cuaderno de obra y corregir antes de la prueba hidráulica.', 'Criterio constructivo'],
    ];
    const r = C.map(([g, t, esp]) => { const d = RI.riCatDetalle(t, P); return [g, d.cat, esp, d.pal]; }), malos = r.filter(x => x[1] !== x[2]);
    ok(!malos.length, 'las CINCO categorias automaticas (por las reglas) de observaciones reales (Sechura y la captura G27..G50) y de obra: ' + r.map(x => x[0] + '=' + x[1].slice(0, 5)).join(' ') + (malos.length ? ' · distintas: ' + malos.map(x => x[0] + ' (' + x[2] + ')').join(', ') : ''));
    const d = RI.riCatDetalle('Corregir el membrete y el tipo de letra del rótulo', P);
    ok(d.cat === 'Planimétricas' && d.pal.join() === 'membrete,rotulo,tipo de letra' && d.pts === 5, '   con su SUSTENTO: las palabras que la deciden («membrete», «rótulo», «tipo de letra»: 1 + 1 + 3 = 5 puntos; las frases pesan mas)');
    const dv = RI.riPortDivide([{ fila: { peso: 3e6 } }, { fila: { peso: 50e6 } }, { fila: {} }]);
    ok(dv.leer.length === 2 && dv.grandes.length === 1 && dv.mb === 3 && RI.RI_PORT_MAX === 20 * 1048576, 'la portada: los PDF de mas de 20 MB no se leen (su texto obliga a bajar casi todo el archivo); el boton dice cuantos MB como mucho');
    ok(RI.riCatDeTexto('Asegurar su correcta ejecución en obra del contrazócalo', P) !== 'Criterio constructivo' && RI.riCatDeTexto('', P) === 'Otros', '   "ejecucion en obra" como proposito (diseno) no es obra en ejecucion; vacio: Otros');
    // (revision: un mismo tramo no suma dos veces; "seccion s" es "Seccion S360", no "seccion superior"; "via publica" no es contractual)
    const q = [RI.riCatDetalle('Ver observación anterior', P).pts, RI.riCatDeTexto('La sección superior del muro debe ampliarse', P), RI.riCatDeTexto('Mejorar el acceso desde la vía pública: reubicar la rampa', P),
      RI.riCatDeTexto('No cumple lo que exige el contrato, sección S360 del Vol. 2B', P), RI.riCatDetalle('Falta la memoria de cálculo de la cisterna', P).pts];
    ok(RI.riCatDeTexto('La losa será de concreto vaciado in situ con f\'c=280', P) !== 'Criterio constructivo' && RI.riCatDeTexto('La losa del eje 3 ya vaciada presenta cangrejeras: proponer el tratamiento en obra', P) === 'Criterio constructivo',
       '   (revision) "concreto vaciado in situ" en un proyecto de diseno no es Criterio constructivo; "la losa ya vaciada" si');
    ok(q.join('|') === '2|Diseño|Diseño|Contractuales|3', '   un mismo tramo suma una vez ("ver observacion anterior": 2, no 4; "memoria de calculo" no suma tambien "calculo"); "seccion superior" no es la "Seccion S360" del contrato; "via publica" no es contractual: ' + q.join(' · '));
  }
  {
    // el servidor: lo que responde la IA (con texto alrededor, con ```json, con codigos raros y numeros repetidos)
    const S = { String, Number, Math, JSON, Array, Set, CAT_COD: new Set(['C', 'P', 'D', 'K', 'O']) }; vm.createContext(S); vm.runInContext(declaracion(srv, 'iaCatCodigo') + '\n' + declaracion(srv, 'iaCatParsea'), S); const pa = vm.runInContext('iaCatParsea', S);
    const a = pa('Claro, aqui va:\n```json\n[{"i":1,"c":"p","r":"pide \\"numerar\\""},{"i":2,"c":"K","r":"obra"},{"i":2,"c":"D","r":"repetido"},{"i":3,"c":"X","r":"raro"},{"i":9,"c":"D","r":"fuera"}]\n```', 3);
    ok(JSON.stringify(a) === '[{"i":1,"c":"P","r":"pide \\"numerar\\""},{"i":2,"c":"K","r":"obra"}]' && JSON.stringify(pa('no se', 2)) === '[]',
       'la respuesta de la IA en el servidor: el JSON aunque venga con texto o ```json; fuera los codigos raros, los repetidos y los que no corresponden');
    const b = pa('[{"i":1,"c":"Criterio constructivo","r":"obra"},{"i":2,"c":"Planimétricas","r":"pide "numerar" los gabinetes"},{"i":3,"c":"D","r":"dimensionar"},{"i":4,"c":"O","r":"cort', 4);
    ok(JSON.stringify(b) === '[{"i":1,"c":"K","r":"obra"},{"i":2,"c":"P","r":"pide \\"numerar\\" los gabinetes"},{"i":3,"c":"D","r":"dimensionar"}]',
       '   (revision) "Criterio constructivo" por su nombre es K (no la C de su inicial); unas comillas sueltas en un porque o la respuesta cortada al final no hacen perder el lote: ' + JSON.stringify(b));
    const c0 = pa('[{"i":0,"c":"P","r":"a"},{"i":1,"c":"D","r":"b"}]', 2), c1 = pa('[{"i":1,"c":"K - Criterio constructivo","r":"a"},{"i":2,"c":"C (Contractuales)","r":"b"}]', 2),
      c2 = pa('[lote 1] aqui va:\n[{"i":1,"c":"P","r":"llaves {x} en el porque"},{"i":2,"c":"D","r":"pide "dimensionar""}]', 2), c3 = pa('[{"c":"P","r":"a"},{"c":"D","r":"b"}]', 2);
    ok([c0, c1, c2, c3].map(x => x.map(y => y.i + y.c).join(',')).join(' | ') === '1P,2D | 1K,2C | 1P,2D | 1P,2D',
       '   (revision) numeradas desde 0, con la categoria rotulada ("K - Criterio constructivo"), con llaves en el porque y un "[lote 1]" antes, o sin numero: cada una en su observacion');
    const T = { String, Object, Array, CLASIF_MALAS: new Set(['__proto__', 'constructor', 'prototype']), CLASIF_MAX_CAMBIOS: 5000, CAT_COD: new Set(['C', 'P', 'D', 'K', 'O']), clasifClave: (t) => String(t == null ? '' : t).replace(/\s+/g, ' ').trim() };
    vm.createContext(T); vm.runInContext(declaracion(srv, 'catAplica'), T);
    ok(T.catAplica({}, [{ k: 'vaciado sin juntas', c: 'k' }], 'Erick', '1').doc['vaciado sin juntas'].c === 'K', '   y a mano tambien se fija "Criterio constructivo" (K)');
    const L = {}; vm.createContext(L); vm.runInContext(declaracion(srv, 'riLimpiaReglas'), L); const lim = vm.runInContext('riLimpiaReglas', L);
    ok(JSON.stringify(lim(JSON.parse(JSON.stringify(RI.RI_REGLAS_BASE)))) === JSON.stringify(RI.RI_REGLAS_BASE), '   las reglas de fabrica (con espVersion/catVersion y las cinco categorias) se guardan tal cual');
    const sinCat = lim({ version: 2, tipos: RI.RI_REGLAS_BASE.tipos, especialidades: RI.RI_REGLAS_BASE.especialidades, espVersion: 2, sinonimos: [], cercania: 0.5, similitud: 40 });
    ok(sinCat && sinCat.espVersion === 2 && !sinCat.categorias, '   (revision) unas guardadas sin categorias conservan su marca espVersion: las especialidades no se vuelven a sumar en cada carga');
  }

  {
    // (revision) "Clasificar con IA": tambien las incidencias SUELTAS (sin grupo); la corrida se corta con un 401/403/501 y al cambiar de proyecto
    const A = { grupos: [], cls: [] };
    for (let g = 1; g <= 20; g++) { A.grupos.push({ id: g, desc: 'Descripcion del grupo ' + g, catMano: g === 1 ? 'Diseño' : '' }); A.cls.push({ grupo: g, x: { d: 'Descripcion del grupo ' + g } }, { grupo: g, x: { d: 'Descripcion del grupo ' + g } }); }
    for (let k = 1; k <= 6; k++) A.cls.push({ grupo: 0, x: { d: 'Incidencia suelta ' + k } });
    A.cls.push({ grupo: 0, x: { d: 'Muy larga '.repeat(250) } });   // (mas de 2.000 letras: el servidor no la guardaria)
    A.cls.push({ grupo: 0, catMano: 'Otros', x: { d: 'Suelta fijada a mano' } });
    global.PO = { sel: 'b.p1', proyectos: [] }; RI.RI.A = A; RI.RI_CATM.ia = Object.create(null); RI.RI_CATM.iaCorre = null;
    const pe = RI.riCatIAPendientes(A, 'b.p1', false);
    let llamadas = 0, cuerpos = [];
    global.fetch = async (u, op) => { llamadas++; cuerpos.push(JSON.parse(op.body).textos.length); return { ok: false, status: 403, json: async () => ({ error: 'solo-administrador', mensaje: 'La clasificacion con IA la lanza el administrador del portal.' }) }; };
    await RI.riCatIAClasifica(false); const r403 = llamadas, av403 = RI.RI_CATM.iaAviso;
    llamadas = 0;
    global.fetch = async (u, op) => { llamadas++; const t = JSON.parse(op.body).textos, doc = {}; for (const x of t) doc[x] = { c: 'D', r: 'prueba' }; global.PO.sel = 'b.p2'; return { ok: true, status: 200, json: async () => ({ ok: true, doc, proveedor: 'gemini' }) }; };
    await RI.riCatIAClasifica(false); const rCambio = llamadas, avCambio = RI.RI_CATM.iaAviso;
    delete global.fetch; delete global.PO; RI.RI.A = null; RI.RI_CATM.ia = Object.create(null); RI.RI_CATM.iaAviso = '';
    ok(pe.nG === 19 && pe.nS === 6 && pe.largas === 1 && pe.lista[0] === 'Descripcion del grupo 2' && pe.lista[19] === 'Incidencia suelta 1' && cuerpos[0] === 12 && r403 === 1 && /interrumpida: 0 de 25/.test(av403) && /administrador/.test(av403) && /2\.000 letras/.test(av403) &&
       rCambio === 1 && /se cambió de proyecto/.test(avCambio) && /proyecto anterior/.test(avCambio) && /12 de 25/.test(avCambio),
       '"Clasificar con IA" manda los grupos (19: el fijado a mano no) y despues las 6 incidencias SUELTAS, de a 12 (la de mas de 2.000 letras no: se dice); un 403 corta la corrida al primer pedido y dice "interrumpida: 0 de 25" (' + av403.slice(0, 60) + '...); al cambiar de proyecto se detiene y lo dice (' + avCambio.slice(0, 90) + '...)');
  }

  console.log('--- 2. El servidor real (Autodesk e IA de mentira) y el portal en un navegador ---');
  const datos = fs.mkdtempSync(path.join(os.tmpdir(), 'v423-')), puerto = 43200 + Math.floor(Math.random() * 600);
  fs.mkdirSync(path.join(datos, 'portal-forma'), { recursive: true }); fs.mkdirSync(path.join(datos, 'informes'), { recursive: true });
  // un PDF de verdad (pdfkit): la portada dice su especialidad; detras, 60 paginas de relleno (para ver que se lee solo una parte)
  const pdfBuf = await new Promise((resv) => {
    const PDF = require('pdfkit'), doc = new PDF({ size: 'A4', compress: false }), partes = [];
    doc.on('data', b => partes.push(b)); doc.on('end', () => resv(Buffer.concat(partes)));
    doc.fontSize(14).text('GOBIERNO REGIONAL DE LA LIBERTAD').moveDown().text('EXPEDIENTE TÉCNICO').moveDown().fontSize(20).text('ESTUDIO DE HIDROLOGÍA E HIDRÁULICA').moveDown().fontSize(14).text('VOLUMEN III');
    for (let i = 0; i < 60; i++) { doc.addPage(); doc.fontSize(9).text(('Memoria de calculo hidrologico, cuenca ' + i + ', caudal de diseno, periodo de retorno. ').repeat(70)); for (let j = 0; j < 120; j++) doc.moveTo(20 + j * 4, 700).lineTo(30 + j * 4, 800).stroke(); }
    doc.end();
  });
  // (revision) un plano: su primera pagina con un dibujo de mas de 8 MB (el lector pide ese tramo de una vez) y el rotulo solo en su linea
  const pdfGrande = await new Promise((resv) => {
    const PDF = require('pdfkit'), doc = new PDF({ size: 'A1', compress: false }), partes = [];
    doc.on('data', b => partes.push(b)); doc.on('end', () => resv(Buffer.concat(partes)));
    doc.fontSize(30).text('ESPECIALIDAD:', 60, 60).text('ARQUITECTURA', 60, 110).fontSize(12).text('PLANTA GENERAL - PRIMER NIVEL', 60, 170);
    for (let j = 0; j < 480000; j++) doc.moveTo(100 + (j % 1500), 300 + (j % 900)).lineTo(102 + (j % 1500), 302 + (j % 900));
    doc.stroke(); doc.end();
  });
  // Autodesk de mentira (solo lo que usa la portada) y el "S3" que sirve los PDF por partes
  const S3 = { pedidos: 0, bytes: 0, sinRango: 0 }, S3g = { pedidos: 0, bytes: 0, sinRango: 0, mayor: 0 }, TIP = [];
  const aps = http.createServer((req, res) => {
    const u = decodeURIComponent(req.url);
    const j = (c, x) => { res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(x)); };
    if (/\/data\/v1\/projects\/b\.p1\/versions\/urn:adsk\.wipprod:fs\.file:vf\.LAM1\?version=1$/.test(u)) return j(200, { data: { relationships: { storage: { data: { id: 'urn:adsk.objects:os.object:cubo/lamina-0001.pdf' } } } } });
    if (/\/oss\/v2\/buckets\/cubo\/objects\/lamina-0001\.pdf\/signeds3download$/.test(u)) return j(200, { url: 'http://127.0.0.1:' + aps.address().port + '/s3/lamina-0001.pdf' });
    // (por la CLAVE: la version vigente del archivo; el proyecto de prueba esta en la region europea: primero contesta 404 la de EE. UU.)
    const mt = /\/data\/v1\/projects\/b\.p1\/items\/urn:adsk\.(wip[a-z]+):dm\.lineage:(LAM[12])\/tip$/.exec(u);
    if (mt) { TIP.push(mt[1] + ':' + mt[2]); return mt[1] === 'wipemea' ? j(200, { data: { relationships: { storage: { data: { id: 'urn:adsk.objects:os.object:cubo/' + (mt[2] === 'LAM1' ? 'lamina-0001.pdf' : 'lamina-0002.pdf') } } } } }) : j(404, { errors: [{ detail: 'no' }] }); }
    if (/\/oss\/v2\/buckets\/cubo\/objects\/lamina-0002\.pdf\/signeds3download$/.test(u)) return j(200, { url: 'http://127.0.0.1:' + aps.address().port + '/s3/lamina-0002.pdf' });
    if (u === '/s3/lamina-0002.pdf') {
      S3g.pedidos++;
      const m = /^bytes=(\d+)-(\d+)$/.exec(req.headers.range || '');
      if (!m) { S3g.sinRango++; S3g.bytes += pdfGrande.length; res.writeHead(200, { 'Content-Type': 'application/pdf', 'Content-Length': pdfGrande.length }); return res.end(pdfGrande); }
      const a = +m[1], b = Math.min(+m[2], pdfGrande.length - 1), t = pdfGrande.subarray(a, b + 1); S3g.bytes += t.length; S3g.mayor = Math.max(S3g.mayor, t.length);
      res.writeHead(206, { 'Content-Type': 'application/pdf', 'Content-Range': 'bytes ' + a + '-' + b + '/' + pdfGrande.length, 'Content-Length': t.length }); return res.end(t);
    }
    if (u.startsWith('/control/')) {   // (la prueba de "Detener": el S3 lento y sus contadores)
      const ms = /ms=(\d+)/.exec(u); if (ms) S3.lento = +ms[1];
      const foto = { pedidos: S3.pedidos + S3g.pedidos, bytes: S3.bytes + S3g.bytes };
      if (/reinicia=1/.test(u)) { S3.pedidos = 0; S3.bytes = 0; S3.sinRango = 0; S3g.pedidos = 0; S3g.bytes = 0; S3g.sinRango = 0; S3g.mayor = 0; }
      return j(200, foto);
    }
    if (u === '/s3/lamina-0001.pdf' && S3.lento && !req.__lento) { req.__lento = true; S3.pedidos++; const lento = S3.lento; S3.pedidos--; return setTimeout(() => aps.emit('request', req, res), lento); }
    if (u === '/s3/lamina-0001.pdf') {
      S3.pedidos++;
      const m = /^bytes=(\d+)-(\d+)$/.exec(req.headers.range || '');
      if (!m) { S3.sinRango++; S3.bytes += pdfBuf.length; res.writeHead(200, { 'Content-Type': 'application/pdf', 'Content-Length': pdfBuf.length }); return res.end(pdfBuf); }
      const a = +m[1], b = Math.min(+m[2], pdfBuf.length - 1), t = pdfBuf.subarray(a, b + 1); S3.bytes += t.length;
      res.writeHead(206, { 'Content-Type': 'application/pdf', 'Content-Range': 'bytes ' + a + '-' + b + '/' + pdfBuf.length, 'Content-Length': t.length }); return res.end(t);
    }
    j(404, { message: 'no' });
  });
  await new Promise(r => aps.listen(0, '127.0.0.1', r));
  // la IA de mentira: se carga antes que el servidor y contesta en lugar de Gemini (con texto alrededor, como lo hacen)
  const IA = path.join(datos, 'ia-de-prueba.js');
  fs.writeFileSync(IA, String.raw`const orig = globalThis.fetch; let n = 0;
globalThis.fetch = async (url, op) => {
  if (!String(url).startsWith('https://generativelanguage.googleapis.com/')) return orig(url, op);
  n++; require('fs').writeFileSync(${JSON.stringify(path.join(datos, 'ia-llamadas.txt'))}, String(n));
  const b = JSON.parse(op.body), t = b.contents.map(c => c.parts.map(p => p.text).join('')).join('\n');
  const lineas = t.split('\n').filter(l => /^\d+\. /.test(l)), sin = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const r = lineas.map(l => { const i = +l.split('.')[0], x = sin(l);
    const c = /marcar aqui|similar a la observacion/.test(x) ? 'O' : /vaciado|ejecut|cuaderno de obra|residente/.test(x) ? 'K' : /membrete|rotulo|tipo de letra/.test(x) ? 'P' : /contrato|anexo/.test(x) ? 'C' : 'D';
    return { i, c, r: 'IA de prueba: "' + l.slice(3, 30) + '"' }; });
  const texto = 'Aqui tienes la clasificacion:\n` + '```json' + String.raw`\n' + JSON.stringify(r) + '\n` + '```' + String.raw`';
  return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: texto }] } }] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
};`);
  const proys = [{ id: 'b.p1', nombre: '100021-IREN SUR', hub: 'b.h', hubNombre: 'ANIN' }, { id: 'b.p2', nombre: 'CARRETERAS LA LIBERTAD', hub: 'b.h', hubNombre: 'ANIN' }];
  fs.writeFileSync(path.join(datos, 'portal-proyectos.json'), JSON.stringify({ proyectos: proys.map(p => ({ id: p.id, nombre: p.nombre, hub: p.hub, nube: p.hubNombre })) }));
  const DESC = ['Corregir el membrete y el tipo de letra del plano', 'No cumple lo que exige el contrato, sección S360 del Vol. 2B', 'Redimensionar la red de agua caliente: juntas de dilatación',
    'Se verificó que el vaciado de la losa del eje 3 se ejecutó sin las juntas; el residente de obra debe proponer el tratamiento', 'Similar a la observación del plano: Planta de Encofrado - Sector A1 - Primer Nivel', 'Revisar el costo unitario de la partida'];
  const fila = (n, nom, k, tip) => ({ nombre: nom, ruta: 'Project Files/ENTREGA ' + (n % 3), nivel1: 'Project Files', nivel2: 'ENTREGA ' + (n % 3), nivel3: '', desc: '', estado: 'Aprobado', flujo: '', flujoId: '', fPrim: '2026-0' + (1 + n % 8) + '-1' + (n % 9) + 'T10:00:00Z', fUlt: '2026-09-01T10:00:00Z', quien: 'Ana', quienUlt: 'Ana', version: 1, peso: 1, p: 0, k, tipUrn: tip || '' });
  const inc = (n, d, ti, di, du) => ({ p: 0, e: ['Abierto', 'Cerrado', 'Borrador', 'Cerrado'][n % 4], v: 'En plazo', c: 'x', t: 'Revisores - ANIN', o: 'Ana', a: 'CONSORCIO', f: '2026-0' + (1 + n % 8) + '-1' + (n % 9), n, ti, d, cr: '', im: 'Nivel Alto', ri: 'RIBA 04', di, fv: '', fc: n % 4 === 1 || n % 4 === 3 ? '2026-09-0' + (1 + n % 8) : '', fu: '2026-09-02', du, doc: '' });
  {
    // (como los guarda el censo de verdad: los PDF SIN su version de Forma, solo su clave)
    const filas = [fila(0, 'IREN-SUR-ARQ-PL-0001.pdf', 'ARQ1'), fila(1, 'IREN-SUR-IIEE-PL-0001.pdf', 'IEE1'), fila(2, 'LAMINA-0001.pdf', 'LAM1'), Object.assign(fila(3, 'LAMINA-0002.pdf', 'LAM2'), { peso: pdfGrande.length })], incid = [];
    for (let n = 0; n < 48; n++) { const t = n % 3; incid.push(inc(n, DESC[n % 6], t === 0 ? 'ANIN-Arquitectura' : 'Obs ' + n, t === 1 ? 'Corrección' : t === 2 ? 'Planos' : '', ['ARQ1', 'IEE1', n % 2 ? 'LAM2' : 'LAM1'][t])); }
    fs.writeFileSync(path.join(datos, 'portal-forma', 'b.p1.json'), JSON.stringify({ DF: { filas, proys: [proys[0]], revs: [], conEstado: true }, incid, flujos: [], hoy: '2026-10-27', fecha: '2026-10-27T15:00:00Z', quien: 'Erick', hub: 'b.h', archivos: 4, incidencias: 48, chinchetas: 1, estadosForma: 1, completitud: { completo: true } }));
  }
  {
    const VIAL = ['Canteras', 'EMS', '% Pasa', 'Tráfico', 'Modificatorias DL 1192', 'Hidrología'];
    const filas = [fila(0, 'CLL-EST-001.pdf', 'V1')], incid = [];
    for (let n = 0; n < 24; n++) incid.push(inc(100 + n, 'Revisar el estudio: ' + VIAL[n % 6], 'Obs ' + n, VIAL[n % 6], 'V1'));
    fs.writeFileSync(path.join(datos, 'portal-forma', 'b.p2.json'), JSON.stringify({ DF: { filas, proys: [proys[1]], revs: [], conEstado: true }, incid, flujos: [], hoy: '2026-10-27', fecha: '2026-10-27T16:00:00Z', quien: 'Erick', hub: 'b.h', archivos: 1, incidencias: 24, chinchetas: 1, estadosForma: 1, completitud: { completo: true } }));
  }
  const env = Object.assign({}, process.env, { PORT: String(puerto), DATOS_DIR: datos, HORA_CIERRE: '24', HORA_APERTURA: '0', ADMIN_USER: 'admin', ADMIN_PASS: 'clave-de-prueba', APS_API_BASE: 'http://127.0.0.1:' + aps.address().port, PRUEBA_SESION: '1',
    GEMINI_API_KEY: 'clave-de-prueba', IA_PROVEEDOR: 'gemini' });
  delete env.GH_TOKEN; delete env.GH_REPO; delete env.VISOR_ACCESO; delete env.GROQ_API_KEY; delete env.ANTHROPIC_API_KEY;
  const envoltorio = path.join(process.cwd(), '_srv-prueba-v423.js');
  fs.writeFileSync(envoltorio, srv.replace("const API_BASE = 'https://developer.api.autodesk.com';", "const API_BASE = process.env.APS_API_BASE || 'https://developer.api.autodesk.com';"));
  const pr = cp.spawn(process.execPath, ['--require', IA, envoltorio], { env, cwd: process.cwd() }); let log = ''; pr.stdout.on('data', t => { log += t; }); pr.stderr.on('data', t => { log += t; });
  const pide = (r, metodo, cuerpo, cookie, cab) => new Promise((resv) => { const q = http.request({ host: '127.0.0.1', port: puerto, path: r, method: metodo || 'GET', timeout: 30000, headers: Object.assign({ 'Content-Type': 'application/json' }, cookie ? { Cookie: cookie } : {}, cab || {}) },
    (x) => { const t = []; x.on('data', d => t.push(d)); x.on('end', () => { const b = Buffer.concat(t); let j = null; try { j = JSON.parse(b.toString('utf8')); } catch (e) {} resv({ status: x.statusCode, j, b, h: x.headers, cookie: (x.headers['set-cookie'] || []).map(c => c.split(';')[0]).join('; ') }); }); });
    q.on('error', () => resv({ status: 0 })); q.on('timeout', () => { q.destroy(); resv({ status: 0 }); }); q.end(cuerpo ? JSON.stringify(cuerpo) : undefined); });
  let listo = false; for (let i = 0; i < 80 && !listo; i++) { await new Promise(r => setTimeout(r, 500)); listo = (await pide('/acceso')).status === 200; }
  ok(listo, 'el servidor arranca (con la IA de mentira en lugar de Gemini)');
  let ck = (await pide('/api/acceso/admin', 'POST', { usuario: 'admin', clave: 'clave-de-prueba' })).cookie;
  const s = await pide('/api/__prueba/sesion-autodesk', 'POST', { token: 'tk-a', nombre: 'Erick', portal: true }, ck); if (s.cookie) ck = s.cookie;
  {
    const sin = [(await pide('/api/portal/b.p1/categorias-ia', 'POST', { textos: ['x'] })).status, (await pide('/api/portal/b.p1/portada-pdf?version=urn:adsk.wipprod:fs.file:vf.LAM1%3Fversion%3D1', 'GET', null, null, { Range: 'bytes=0-10' })).status,
      (await pide('/api/portal/b.p1/portadas', 'POST', { docs: { x: { esp: 'A' } } })).status];
    const sinRango = await pide('/api/portal/b.p1/portada-pdf?version=' + encodeURIComponent('urn:adsk.wipprod:fs.file:vf.LAM1?version=1'), 'GET', null, ck);
    const conRango = await pide('/api/portal/b.p1/portada-pdf?version=' + encodeURIComponent('urn:adsk.wipprod:fs.file:vf.LAM1?version=1'), 'GET', null, ck, { Range: 'bytes=0-1023' });
    const port = await pide('/api/portal/__portafolio/categorias-ia', 'POST', { textos: ['x'] }, ck);
    const porClave = await pide('/api/portal/b.p1/portada-pdf?k=LAM1', 'GET', null, ck, { Range: 'bytes=0-1023' }), raro = await pide('/api/portal/b.p1/portada-pdf?k=..%2Fx', 'GET', null, ck, { Range: 'bytes=0-10' });
    const malo = await pide('/api/portal/b.p1/portadas', 'POST', { docs: { LAM9: { esp: 'Arquitectura' }, '__proto__': { texto: 'x' } } }, ck);
    ok(porClave.status === 206 && porClave.b.equals(pdfBuf.subarray(0, 1024)) && TIP.join() === 'wipprod:LAM1,wipemea:LAM1' && raro.status === 400 && malo.status === 400,
       '(revision) el PDF que el analisis guarda SIN su version se pide por su CLAVE: el servidor busca la vigente en Forma (la region europea, tras el 404 de la de EE. UU.: ' + TIP.join(' ') + '); una clave rara: ' + raro.status + '; lo guardado sin texto o con claves raras no entra: ' + malo.status);
    ok(sin.every(x => x === 401 || x === 403) && sinRango.status === 416 && conRango.status === 206 && conRango.b.length === 1024 && conRango.b.equals(pdfBuf.subarray(0, 1024)) && /\/\d+$/.test(conRango.h['content-range'] || '') && port.status === 400,
       'el servidor: sin sesion nada (' + sin.join(', ') + '); /portada-pdf solo entrega por partes (sin rango: ' + sinRango.status + '; con rango: ' + conRango.status + ', 1.024 bytes exactos y el tamano total); la IA no clasifica en el portafolio (' + port.status + ')');
  }
  fs.writeFileSync(path.join(datos, 'conf.json'), JSON.stringify({ B: 'http://127.0.0.1:' + puerto, SAL: SALIDA, APS: 'http://127.0.0.1:' + aps.address().port }));
  fs.writeFileSync(path.join(datos, 'v.py'), String.raw`from playwright.sync_api import sync_playwright
import json,sys
C=json.load(open(sys.argv[1])); B=C["B"]; SAL=C["SAL"]
R={"err":[]}
Q="""(()=>({chips:[...document.querySelectorAll("[data-caja='ri-cat'] .riCatChip")].map(c=>c.innerText.replace(/\s+/g,' ')), paneles:[...document.querySelectorAll("[data-caja='ri-cat'] .riCatPanel")].map(p=>p.getAttribute('data-caja')+':'+(p.querySelector('button.zoom')?1:0)+':'+(p.querySelector('svg')?1:0)),
  sel:[...document.querySelectorAll('select[data-ri-cat]')].map(x=>x.value+'|'+x.options[x.selectedIndex].text+'|'+(x.title||'').slice(0,160)), cols:[...document.querySelectorAll("[data-caja='ri-matriz'] th.riVert")].map(t=>t.title),
  diag:((document.querySelector('#riFi .riDiag')||{}).textContent||'').replace(/\s+/g,' ').slice(0,900), port:((document.querySelector('#riFi .riPort')||{}).innerText||'').replace(/\s+/g,' '), nota:((document.querySelector("[data-caja='ri-cat'] .riNota")||{}).innerText||'').replace(/\s+/g,' '),
  ia:[...document.querySelectorAll("[data-caja='ri-cat'] button[data-ri-accion^='ia']")].map(b=>b.textContent), chipsAviso:[...document.querySelectorAll('#riFi .chip')].map(c=>c.innerText.replace(/\s+/g,' ')).join(' / ')}))()"""
with sync_playwright() as p:
  b=p.chromium.launch()
  ctx=b.new_context(viewport={"width":1600,"height":1100})
  ctx.request.post(B+"/api/acceso/admin", data={"usuario":"admin","clave":"clave-de-prueba"})
  ctx.request.post(B+"/api/__prueba/sesion-autodesk", data={"token":"tk-a","nombre":"Erick","portal":True})
  pg=ctx.new_page(); pg.on("pageerror", lambda x: R["err"].append(str(x)[:300]))
  pg.goto(B+"/portal.html")
  # v1.444: la relacion de incidencias (matriz y categorias) ya no va en la portada del portafolio (sigue en cada proyecto)
  pg.wait_for_function("typeof PO_FORMA!=='undefined' && PO_FORMA.pid==='__portafolio' && PO_FORMA.estado==='listo' && PO.portCarga && PO.portCarga.hechos===PO.portCarga.total && document.querySelectorAll('#pTabGraf .caja').length>5", timeout=90000); pg.wait_for_timeout(2500)
  R["portSin"]=pg.evaluate("!document.getElementById('riFi') && !document.querySelector(\"[data-caja='ri-matriz']\")")
  pg.evaluate("poEligeProyecto({id:'b.p1'})"); pg.wait_for_function("PO_FORMA.pid==='b.p1' && PO_FORMA.estado==='listo'", timeout=60000); pg.wait_for_timeout(600)
  pg.click("[data-pest='fi']"); pg.wait_for_function("!!document.querySelector(\"[data-caja='ri-cat'] .riCatPanel\") && document.querySelectorAll('select[data-ri-cat]').length===6 && !!document.querySelector(\"#riFi button[data-ri-accion='portadas']\")", timeout=60000); pg.wait_for_timeout(1500)
  R["p0"]=pg.evaluate(Q)
  try:
    c=pg.evaluate("(()=>{const r=document.querySelector(\"[data-caja='ri-matriz']\").getBoundingClientRect(); const d=document.querySelector('#riFi .riPort').getBoundingClientRect(); return {x:r.left, y:r.top+scrollY, width:r.width, height:Math.min(d.bottom-r.top+8,900)}})()")
    pg.screenshot(path=SAL+"/v1.423-matriz-especialidades.png", clip=c, full_page=True)
  except Exception as e:
    R["cap1"]=str(e)
  # la portada: lee solo la primera pagina del PDF (por partes) y la especialidad queda guardada
  # (revision) "Detener" a media descarga: no se sigue bajando nada del documento que se estaba leyendo
  APS=C["APS"]; ctx.request.get(APS+"/control/lento?ms=900")
  pg.click("#riFi button[data-ri-accion='portadas']")
  pg.wait_for_function("RI_PORT.leyendo && RI_PORT.leyendo.i>=1", timeout=30000); pg.wait_for_timeout(3500)
  pg.click("#riFi button[data-ri-accion='portadas-parar']")
  pg.wait_for_function("!RI_PORT.leyendo", timeout=30000); pg.wait_for_timeout(1500)
  e1=ctx.request.get(APS+"/control/estado").json(); pg.wait_for_timeout(5000); e2=ctx.request.get(APS+"/control/estado").json()
  R["parar"]={"e1":e1,"e2":e2,"aviso":pg.evaluate("RI_PORT.aviso||''"),"guardadas":len((ctx.request.get(B+"/api/portal/b.p1/portadas").json().get("docs") or {}).get("b.p1") or {})}
  ctx.request.get(APS+"/control/lento?ms=0&reinicia=1"); pg.wait_for_timeout(500)
  t0=pg.evaluate("Date.now()")
  pg.click("#riFi button[data-ri-accion='portadas']")
  pg.wait_for_function("!RI_PORT.leyendo && /Portadas le/.test(RI_PORT.aviso||'')", timeout=180000); t1=pg.evaluate("Date.now()"); pg.wait_for_timeout(2500)
  R["tras"]=pg.evaluate(Q); R["portSrv"]=ctx.request.get(B+"/api/portal/b.p1/portadas").json(); R["tras"]["portT"]=t1-t0
  R["tras"]["espPor"]=pg.evaluate("[...new Set(RI.A.cls.filter(c=>c.fila&&/^LAM/.test(c.fila.k||'')).map(c=>c.espPor))]")
  # cada grafico por categoria se agranda solo
  pg.click("[data-caja='ri-cat-K'] button.zoom"); pg.wait_for_timeout(1200)
  R["zoom"]=pg.evaluate("(()=>{const z=document.getElementById('pZoom'); return {vis:!!z && z.style.display!=='none', tit:(document.getElementById('pZoomTit')||{}).textContent||'', svg:!!document.querySelector('#pZoomCuerpo svg'), ancho:Math.round(((document.querySelector('#pZoomCuerpo svg')||{getBoundingClientRect:()=>({width:0})}).getBoundingClientRect()).width)}})()")
  try:
    zb=pg.query_selector('#pZoom').bounding_box()
    pg.screenshot(path=SAL+"/v1.423-grafico-agrandado.png", clip={"x":zb["x"],"y":zb["y"],"width":zb["width"],"height":min(zb["height"],700)})
  except Exception as e:
    R["cap2"]=str(e)
  pg.click("#pZoomCerrar"); pg.wait_for_timeout(500)
  # clasificar con IA: cada grupo con su categoria y su porque
  pg.click("[data-caja='ri-cat'] button[data-ri-accion='ia']")
  pg.wait_for_function("!RI_CATM.iaCorre && /terminada/.test(RI_CATM.iaAviso||'')", timeout=60000); pg.wait_for_timeout(1500)
  R["ia"]=pg.evaluate(Q); R["iaSrv"]=ctx.request.get(B+"/api/portal/b.p1/categorias").json()
  try:
    c=pg.evaluate("(()=>{const r=document.querySelector(\"[data-caja='ri-cat']\").getBoundingClientRect(); return {x:r.left, y:r.top+scrollY, width:r.width, height:Math.min(r.height,1500)}})()")
    pg.screenshot(path=SAL+"/v1.423-categorias-cinco.png", clip=c, full_page=True)
  except Exception as e:
    R["cap3"]=str(e)
  # lo fijado a mano manda sobre la IA
  i=pg.evaluate("[...document.querySelectorAll('select[data-ri-cat]')].findIndex(x=>x.options[0].text==='IA · Otros')")
  pg.select_option("select[data-ri-cat] >> nth="+str(i), "Planimétricas"); pg.wait_for_function("[...document.querySelectorAll('select[data-ri-cat]')].some(x=>x.value==='Planimétricas')", timeout=30000); pg.wait_for_timeout(1200)
  R["mano"]=pg.evaluate(Q)
  # el Excel lleva de donde sale cada categoria y por que
  R["xls"]=pg.evaluate("(()=>{const h=riHojas(RI.A, null, []); return {agr:h['Agrupación'][0], fila:h['Agrupación'].slice(1).map(r=>r.slice(0,5)), inc:h['Incidencias'][0]}})()")
  # el proyecto VIAL, en su tablero (v1.444: ya no en la portada): sus especialidades
  pg.evaluate("poEligeProyecto({id:'b.p2'})"); pg.wait_for_function("PO_FORMA.pid==='b.p2' && PO_FORMA.estado==='listo'", timeout=60000); pg.wait_for_timeout(600)
  if not pg.evaluate("PO.pestana==='fi'"): pg.click("[data-pest='fi']")
  pg.wait_for_function("!!document.querySelector(\"[data-caja='ri-matriz'] th.riVert\")", timeout=60000); pg.wait_for_timeout(1500)
  R["port"]=pg.evaluate(Q)
  b.close()
print(json.dumps(R))
`);
  const salida = await new Promise((resv) => { const pp2 = cp.spawn('python3', [path.join(datos, 'v.py'), path.join(datos, 'conf.json')]); let so = '', se = ''; pp2.stdout.on('data', t => { so += t; }); pp2.stderr.on('data', t => { se += t; }); pp2.on('close', () => resv({ so, se })); });
  let B = null; try { B = JSON.parse(salida.so.trim().split('\n').pop()); } catch (e) { B = null; }
  const iaLlamadas = (() => { try { return +fs.readFileSync(path.join(datos, 'ia-llamadas.txt'), 'utf8'); } catch (e) { return 0; } })();
  pr.kill(); aps.close(); try { fs.unlinkSync(envoltorio); } catch (e) {}
  if (!B) { ok(false, 'el portal se abrio en el navegador'); console.log(salida.se.slice(-3000), log.slice(-2000)); }
  else {
    const n = (chips, k) => { const c = chips.find(x => x.indexOf(k) === 0); const m = c && /([\d,]+) incidencia\(s\) · ([\d,]+) sin resolver/.exec(c); return m ? +m[1].replace(/,/g, '') : null; };
    ok(!B.err.length, 'sin errores de JavaScript' + (B.err.length ? ': ' + B.err.join(' | ') : ''));
    const c0 = B.p0.cols;
    ok(c0.includes('Arquitectura') && c0.includes('Instalaciones eléctricas') && c0.includes('(sin especialidad)') && !c0.includes('Corrección') && !c0.includes('Planos'),
       'IREN Sur: la matriz ya no tiene "Correccion" ni "Planos" como especialidad (las de la Disciplina que no son especialidad): toma la del documento (IIEE -> Instalaciones electricas) · columnas: ' + c0.join(', '));
    ok(/Corrección/.test(B.p0.diag) && /Planos/.test(B.p0.diag) && /no son una especialidad/.test(B.p0.diag) && /Leer la portada de 2 documento/.test(B.p0.port),
       '   lo dice (en "Lo que las reglas no reconocieron": Correccion y Planos, y en que especialidad quedaron) y ofrece "Leer la portada de 2 documento(s)" para las que siguen sin especialidad (los PDF guardados SIN su version)');
    const pd = (B.portSrv.docs || {})['b.p1'] || {};
    ok(B.tras.cols.includes('Hidrología e hidráulica') && B.tras.cols.includes('Arquitectura') && !B.tras.cols.includes('(sin especialidad)') && pd.LAM1 && /ESTUDIO DE HIDROLOG/.test(pd.LAM1.texto) && pd.LAM2 && /^ESPECIALIDAD:\nARQUITECTURA/.test(pd.LAM2.texto) &&
       /Portadas leídas: 2 de 2 documento\(s\); en 2 se encontró/.test(B.tras.chipsAviso) && B.tras.espPor.join() === 'portada del documento',
       '"Leer la portada": LAMINA-0001.pdf dice "ESTUDIO DE HIDROLOGIA E HIDRAULICA" y LAMINA-0002.pdf "ESPECIALIDAD:" con "ARQUITECTURA" debajo -> sus incidencias pasan a esas especialidades; se guardan sus lineas en el servidor, para todos');
    ok(B.parar.e1.pedidos >= 1 && B.parar.e2.pedidos === B.parar.e1.pedidos && /^Lectura de portadas detenida: 1 de 2/.test(B.parar.aviso) && !/No se pudieron/.test(B.parar.aviso) && B.parar.guardadas === 0,
       '   (revision) "Detener" a media descarga corta tambien lo que estaba bajando: ' + B.parar.e1.pedidos + ' pedidos al detener y ' + B.parar.e2.pedidos + ' cinco segundos despues; nada a medias queda guardado (' + B.parar.aviso.slice(0, 60) + '...)');
    ok(S3.pedidos >= 2 && S3.sinRango === 0 && S3.bytes <= pdfBuf.length + 65536,
       '   el PDF se pidio SIEMPRE por partes (' + S3.pedidos + ' pedidos, ' + Math.round(S3.bytes / 1024) + ' KB de ' + Math.round(pdfBuf.length / 1024) + ' KB; con este PDF el lector recorre todas sus paginas para ubicar la primera) y nunca de una sola vez');
    ok(S3g.pedidos >= 3 && S3g.sinRango === 0 && S3g.mayor <= 4 * 1048576 && S3g.bytes <= pdfGrande.length + 65536 && TIP.slice(2).length >= 2 && TIP.slice(2).every(x => /^wipemea:/.test(x)) && B.tras.portT < 60000,
       '   (revision) el plano de ' + (pdfGrande.length / 1048576).toFixed(1) + ' MB, cuyo dibujo el lector pide de una vez (mas de 8 MB): se pide de a 4 MB como mucho (' + S3g.pedidos + ' pedidos, el mayor de ' + (S3g.mayor / 1048576).toFixed(1) + ' MB) y se lee sin esperar el minuto (' + Math.round(B.tras.portT / 1000) + ' s); la region que respondio se recuerda (' + TIP.slice(2).join(' ') + ')');
    ok(B.p0.chips.length === 5 && n(B.p0.chips, 'Criterio constructivo') === 8 && n(B.p0.chips, 'Otros') === 16 && n(B.p0.chips, 'Planimétricas') === 8 && n(B.p0.chips, 'Contractuales') === 8 && n(B.p0.chips, 'Diseño') === 8,
       'las CINCO categorias (por las reglas): Contractuales 8, Planimetricas 8, Diseno 8, Criterio constructivo 8 (el vaciado ejecutado sin juntas), Otros 16 · ' + B.p0.chips.join(' / '));
    ok(B.p0.paneles.join() === 'ri-cat-C:1:1,ri-cat-P:1:1,ri-cat-D:1:1,ri-cat-K:1:1,ri-cat-O:1:1' && B.zoom.vis && /^Criterio constructivo · 8 incidencia/.test(B.zoom.tit) && B.zoom.svg && B.zoom.ancho > 600,
       'cada grafico por categoria con su ⤢: "Criterio constructivo" se agranda solo, en la ventana movible (' + B.zoom.ancho + ' px de ancho)');
    ok(B.p0.sel.every(x => /^\|Auto · /.test(x) && /Reglas: /.test(x)) && B.p0.sel.some(x => /Auto · Planimétricas\|.*palabras «membrete», «tipo de letra»/.test(x)) && /0<\/b>|0 clasificados con IA|clasificados con IA/.test(B.p0.nota) && B.p0.ia.some(t => /Clasificar con IA los 6 grupo/.test(t)),
       '   la agrupacion dice de donde sale cada categoria y POR QUE (Reglas: palabras «membrete», «tipo de letra»...); el administrador ve "Clasificar con IA los 6 grupo(s) pendientes"');
    const iaDoc = (B.iaSrv.ia || {})['b.p1'] || {};
    ok(B.ia.sel.every(x => /^\|IA · /.test(x) && /IA \(gemini/.test(x)) && B.ia.sel.some(x => /^\|IA · Diseño\|.*costo unitario/.test(x)) && n(B.ia.chips, 'Diseño') === 16 && n(B.ia.chips, 'Otros') === 8 && Object.keys(iaDoc).length === 6 && iaLlamadas === 1 && /6 clasificados con IA/.test(B.ia.nota),
       '"Clasificar con IA": los 6 grupos con su categoria y su porque (guardado para todos, ' + iaLlamadas + ' llamada); "Revisar el costo unitario" pasa de Otros a Diseno (Diseno 16, Otros 8) · ' + B.ia.sel.map(x => x.split('|')[1]).join(', '));
    ok(B.mano.sel.some(x => /^Planimétricas\|Planimétricas\|Fijada a mano/.test(x)) && n(B.mano.chips, 'Planimétricas') === 16 && n(B.mano.chips, 'Otros') === 0, '   lo fijado a mano manda sobre la IA (Otros -> Planimetricas: 16)');
    ok(B.xls.agr.slice(0, 5).join('|') === 'Grupo|Descripción de incidencia (la que representa al grupo)|Categoría|De dónde sale la categoría|Por qué' && B.xls.fila.some(r => r[3] === 'IA' && /IA de prueba/.test(r[4])) && B.xls.fila.some(r => r[3] === 'fijada a mano') &&
       B.xls.inc.includes('Valor del título o la Disciplina que no es especialidad'),
       'el Excel: de donde sale cada categoria (a mano, IA, reglas) y por que; y en las incidencias, el valor que no era especialidad');
    const cp0 = B.port.cols;
    ok(B.portSin === true, 'v1.444: la relacion de incidencias (matriz y categorias) ya no va en la portada del portafolio');
    ok(['Canteras y fuentes de agua', 'Geotecnia', 'Suelos y pavimentos', 'Tráfico', 'Afectaciones prediales', 'Hidrología e hidráulica'].every(c => cp0.includes(c)) && !cp0.some(c => /^(EMS|% Pasa|Canteras|Tráfico vehicular|Modificatorias DL 1192|Hidrología)$/.test(c)),
       'en su tablero (v1.444: ya no en la portada), el proyecto VIAL: Canteras, EMS, % Pasa, Trafico, DL 1192 e Hidrologia son especialidades de verdad (Canteras y fuentes de agua, Geotecnia, Suelos y pavimentos...) · ' + cp0.join(', '));
    ok(!B.cap1 && !B.cap2 && !B.cap3 && fs.existsSync(path.join(SALIDA, 'v1.423-categorias-cinco.png')), 'capturas: v1.423-matriz-especialidades.png, v1.423-grafico-agrandado.png, v1.423-categorias-cinco.png');
  }
  fs.rmSync(datos, { recursive: true, force: true });
  if (fallos) { console.log('\n== ' + fallos + ' FALLOS =='); process.exit(1); }
  console.log('\n== v1.423 EN ORDEN ==');
})().catch(e => { console.log('FALLO (excepcion): ' + (e && e.stack || e)); process.exit(1); });
