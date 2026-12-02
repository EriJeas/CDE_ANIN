/*
 * BATERIA v1.392 — "DOCUMENTOS DEL ELEMENTO"
 *
 * Lo que pidio Erick: al seleccionar un elemento del modelo (un muro, un equipo...), que el visor diga que documentos de
 * los cargados en Forma hablan de ese elemento (fichas, memorias, especificaciones, listados), para ver si lo modelado
 * corresponde. La busqueda se acota por especialidad: un muro en Arquitectura, un equipo en Equipamiento...
 *   1. El codigo.
 *   2. Unidad: los terminos de un elemento, los patrones (codigos, frases, medidas, palabras), los documentos del indice
 *      con su especialidad y su tipo, la especialidad de un elemento, la busqueda y la pregunta de "¿Corresponde?".
 *   3. El servidor REAL, un Autodesk de mentira (con documentos de verdad: PDF, Excel, Word y un escaneo) y el visor en el
 *      navegador: seleccionar una silla y un muro, leer los documentos una vez, recargar, abrir la pagina, la IA, quitar y
 *      anadir terminos, cambiar la especialidad, la ventana flotante y los visitantes.
 */
const fs = require('fs'), cp = require('child_process'), os = require('os'), path = require('path'), http = require('http'), vm = require('vm'), zlib = require('zlib');
const { VISOR_FALSO, threeMin, b64 } = require('./pruebas-datos/autodesk-de-mentira');
let fallos = 0;
const ok = (c, m) => { if (c) console.log('  OK  ' + m); else { console.log('FALLO ' + m); fallos++; } };
const leer = (f) => fs.readFileSync(f, 'utf8');
const fn = (src, n) => {
  let i = src.indexOf('\nfunction ' + n + '(');
  if (i < 0) throw new Error('no esta ' + n);
  let j = src.indexOf('{', i), prof = 0;
  for (; j < src.length; j++) { if (src[j] === '{') prof++; else if (src[j] === '}' && --prof === 0) break; }
  return src.slice(i + 1, j + 1) + '\n';
};
const cst = (src, inicio) => { const i = src.indexOf('\n' + inicio); if (i < 0) throw new Error('no esta ' + inicio); const j = src.indexOf('\n', i + 1); return src.slice(i + 1, j + 1); };
const pdfPaginas = (paginas, escaneo) => new Promise((res, rej) => {
  try {
    const PDF = require('pdfkit'), d = new PDF({ size: 'A4', autoFirstPage: false }), trozos = [];
    d.on('data', t => trozos.push(t)); d.on('end', () => res(Buffer.concat(trozos))); d.on('error', rej);
    for (const p of paginas) { d.addPage(); if (escaneo) { d.rect(50, 50, 480, 300).fill('#999'); d.rect(80, 400, 400, 200).stroke(); } else d.fontSize(12).text(p, 60, 70, { width: 470 }); }
    d.end();
  } catch (e) { rej(e); }
});

(async () => {
  console.log('--- 1. El codigo ---');
  const de = leer('public/js/documentos-elemento.js'), srv = leer('server.js'), inn = leer('public/js/interfaz-nueva.js'), html = leer('public/index.html');
  ok(de.includes("fichaLector(d.ext)") && de.includes("'/api/archivo?project='") && de.includes('busIndiceCarga()') && de.includes("typeof IDX !== 'undefined'") && de.includes('mpCodigo') && de.includes('mpEspecialidad') && de.includes('mpUnicos') &&
     de.includes('hazFlotante(el)') && de.includes('anadePlano(') && de.includes('abrirPlano(p)') && de.includes('idIrPagina(n)') && de.includes("'/api/ia/documento'") && de.includes('Autodesk.Viewing.AGGREGATE_SELECTION_CHANGED_EVENT') && de.includes("x.label === label") && de.includes("cargaVendorApp('vendor/xlsx.full.min.js'"),
     'documentos-elemento.js reutiliza lo del visor: el indice de documentos, los lectores de la Ficha, el codigo y la especialidad de Modelos / Planos, la ventana de planos, la IA de "Informacion de documento", la ventana flotante y los nombres del indice (CANON)');
  ok(srv.includes("app.get('/api/textos/:project/:esp', requireAuth,") && srv.includes("app.put('/api/textos/:project/:esp/:item', requireAuth,") && srv.includes("const TEXTOS_DIR = () => path.join(RAIZ_DATOS, 'textos');") &&
     (srv.match(/if \(req\.session && req\.session\.visitante\) return res\.status\(403\)\.json\(\{ error: 'solo-miembros' \}\);/g) || []).length >= 2 && srv.includes('function txRespaldo(ruta)') && srv.includes('TX_QUIETO_MS'),
     'server.js guarda lo leido por proyecto y especialidad (/api/textos), no para visitantes, con su respaldo en GitHub al dejar de leer');
  ok(/\['Documentos Forma', 'Documentos del elemento', 'in-docelem', 'der'\]/.test(inn) && inn.includes("if (m === 'in-docelem') { if (typeof deAlterna === 'function') deAlterna(); return; }") && inn.includes("'vbim.interfaz.docelem-ofrecido'") &&
     /const PERMITIDOS_VISITANTE = \[[^\]]*\];/.test(inn) && !/PERMITIDOS_VISITANTE = \[[^\]]*in-docelem/.test(inn),
     'interfaz-nueva.js: el componente "Documentos del elemento" (barra izquierda, aparece una vez solo), no para visitantes');
  ok(/js\/documentos-elemento\.js\?v=545/.test(html) && html.indexOf('js/modelos-planos.js') < html.indexOf('js/documentos-elemento.js') && !/\?v=460/.test(html), 'index.html lo carga tras modelos-planos.js; token de cache 463');

  console.log('--- 2. Unidad ---');
  const P = require('./public/js/documentos-elemento.js');
  const ctxM = {}; vm.createContext(ctxM);
  vm.runInContext(leer('public/js/modelos-planos.js') + ';this.M = { mpCodigo, mpEspecialidad, mpEsPlano, mpUnicos, mpNombrePorDescripciones, TIPOS_DOC: MP_TIPOS_DOC, TIPOS_PLANO: MP_TIPOS_PLANO, ESP: MP_ESP, RESPALDO: MP_ESP_RESPALDO };', ctxM);
  const M = ctxM.M;
  const silla = { nombre: 'Silla de oficina [900023]', categoria: 'Mobiliario', familia: 'Silla', tipo: 'Silla de oficina', archivo: 'MD-ARQ-100010.nwc',
    props: [{ n: 'Categoría', v: 'Mobiliario' }, { n: 'Familia', v: 'Silla' }, { n: 'Tipo', v: 'Silla de oficina' }, { n: 'Nivel', v: 'Primer Nivel' }, { n: 'Marca', v: 'E-23' },
            { n: 'Código de equipo', v: 'M-02' }, { n: 'Marca de tipo', v: 'SO-01' }, { n: 'Fabricante', v: 'Ergo S.A.C.' }, { n: 'Comentarios', v: 'revisar en obra' }, { n: 'Área', v: '12,5 m²' },
            { n: 'Restricción de base', v: 'NV-1' }, { n: 'Fase de creación', v: 'Nueva construcción' }, { n: 'Name', v: 'Silla de oficina [900023]' }, { n: 'Source File', v: 'MD-ARQ-100010.nwc' }, { n: 'Altura', v: '1.42' }] };
  const T = P.deTerminos(silla), tx = (k) => T.filter(t => t.k === k).map(t => t.txt);
  ok(JSON.stringify(tx('codigo').sort()) === JSON.stringify(['E-23', 'M-02', 'SO-01']) && tx('frase').includes('silla oficina') && tx('palabra').includes('silla') && tx('palabra').includes('oficina') && tx('palabra').includes('mobiliario') &&
     tx('palabra').includes('ergo') && !T.some(t => /nv|primer|nivel|revisar|construccion|12|1\.42|md-arq|arq/i.test(t.txt)) && T[0].k === 'codigo',
     'los TERMINOS de una silla: sus codigos (codigo de equipo M-02, marca de tipo SO-01, marca E-23), su frase "silla oficina", sus palabras y su categoria; ni el nivel, ni comentarios, ni area, ni fase, ni el archivo; los codigos pesan mas');
  const T2 = P.deTerminos({ nombre: 'Puerta metálica [9]', categoria: 'Puertas', familia: 'P-1 Puerta metálica', tipo: 'Puerta metálica 1.20 x 2.10', props: [{ n: 'Tipo', v: 'Puerta metálica 1.20 x 2.10' }, { n: 'Ancho', v: '200 mm' }] });
  const T3 = P.deTerminos({ nombre: 'ACB_E-7//DISPENSADOR [5]', categoria: 'Equipo médico', familia: 'ACB_E-7', tipo: 'ACB_E-7//DISPENSADOR', props: [{ n: 'Nivel', v: 'NV-2' }] });
  ok(T2.some(t => t.k === 'medida' && t.txt === '1.20 x 2.10') && T2.some(t => t.k === 'codigo' && t.txt === 'P-1') && T2.some(t => t.k === 'frase' && t.txt === 'puerta metalica') && !T2.some(t => t.txt === '200 mm') &&
     T3.some(t => t.k === 'codigo' && t.txt === 'E-7') && T3.some(t => t.txt === 'dispensador') && !T3.some(t => /NV/.test(t.txt)),
     '   una puerta: su medida "1.20 x 2.10" y su codigo P-1 (el ancho suelto, no); un equipo de Revit "ACB_E-7//DISPENSADOR": E-7 y "dispensador"; el nivel NV-2, no');
  const hits = (t, k, txt) => P.deHits(P.dePatron({ txt: t, k }), P.deNorm(txt), 50).length;
  ok(hits('M-02', 'codigo', 'M-02; m 02; M02 y M.2 (no M-021, AM-02 ni M-020)') === 4 && hits('silla oficina', 'frase', 'SILLA DE OFICINA, silla, oficina y silla y mesa de oficina') === 2 &&
     hits('20 cm', 'medida', 'muro de 20 cm, 20cm o 120 cm') === 2 && hits('1.20 x 2.10', 'medida', 'vano de 1,20x2,10 m y 1.20 X 2.10') === 2 && hits('silla', 'palabra', 'Sillas y SILLA, no sillón') === 2,
     'los PATRONES: un codigo con o sin guion, espacio o ceros (y no dentro de otro); una frase con "de", comas...; una medida con coma o punto; una palabra con su plural');
  const ruta = (e) => 'Archivos de proyecto / 02_SHARED / 02.04_RIBA 4 / 02.04.' + e;
  const filas = [
    { id: 'D1', name: '100017-CNSG001-131-01-ET-MD-000001.pdf', desc: 'Especificaciones técnicas de equipamiento', ext: 'pdf', ruta: ruta('09_MD') },
    { id: 'D2', name: '100017-CNSG001-131-01-LS-MD-000002.xlsx', desc: 'Listado de equipamiento por ambiente', ext: 'xlsx', ruta: ruta('09_MD') },
    { id: 'D3', name: '100017-CNSG001-131-01-DR-MD-000101.pdf', desc: 'Equipamiento - Primer Nivel', ext: 'pdf', ruta: ruta('09_MD') },
    { id: 'D4', name: '100017-CNSG001-131-01-MD-AR-000001.docx', desc: 'Memoria descriptiva de arquitectura', ext: 'docx', ruta: ruta('02_AR') },
    { id: 'D5', name: '100017-CNSG001-131-01-ET-MD-000006.doc', desc: 'Especificaciones antiguas', ext: 'doc', ruta: ruta('09_MD') },
    { id: 'D6', name: 'Especificaciones de tabiqueria.pdf', desc: 'Especificaciones técnicas de tabiquería', ext: 'pdf', ruta: ruta('02_AR') },
    { id: 'D7', name: '100017-CNSG001-131-01-ET-MD-000001.pdf', desc: 'Especificaciones (RIBA 3)', ext: 'pdf', ruta: 'Archivos de proyecto / 02_SHARED / 02.03_RIBA 3 / 02.03.09_MD', mod: '2026-01-01' },
    { id: 'D8', name: 'MD-FED-100010.nwd', desc: '', ext: 'nwd', ruta: ruta('NWD') },
    { id: 'D9', name: '100017-CNSG001-131-01-FT-MD-000003.pdf', desc: 'Ficha técnica - Monitor', ext: 'pdf', ruta: ruta('09_MD') }];
  const docs = P.deDocs(filas, M), por = (id) => docs.find(d => d.f.id === id) || {};
  ok(docs.length === 6 && por('D1').esp.cod === 'MD' && por('D1').esp.nombre === 'Equipamiento' && por('D1').tipo === 'Especificaciones técnicas' && !por('D1').plano && por('D1').copias && por('D1').copias.length === 1 &&
     por('D2').tipo === 'Listado' && por('D3').plano === true && por('D3').esp.cod === 'MD' && por('D4').esp.cod === 'AR' && por('D4').tipo === 'Memoria descriptiva' &&
     por('D6').esp.cod === 'AR' && por('D6').tipo === 'Especificaciones técnicas' && por('D9').tipo === 'Ficha técnica' && !docs.some(d => /D5|D7|D8/.test(d.f.id)),
     'los DOCUMENTOS del indice: especialidad por el codigo (...-ET-MD-: Equipamiento; ...-MD-AR-: memoria de Arquitectura) o por su carpeta, su tipo, los planos aparte, una copia por codigo (la de la RIBA 4); ni .doc ni modelos');
  const esps = P.deEspecialidades(docs);
  ok(JSON.stringify(esps.map(e => e.cod + ':' + e.textos + '+' + e.planos)) === JSON.stringify(['MD:3+1', 'AR:2+0']), 'las especialidades con sus documentos de texto y sus planos');
  const E = (o) => P.deEspDelElemento(o, esps.concat([{ cod: 'ES', nombre: 'Estructuras', textos: 1, planos: 0 }, { cod: 'GM', nombre: 'Gases medicinales', textos: 1, planos: 0 }]), M);
  const e1 = E(silla), e2 = E({ categoria: 'Mobiliario', archivo: '100017-CNSG001-131-01-M3-AR-000001.nwc' }), e3 = E({ categoria: 'Muros', archivo: '100017-CNSG001-131-01-M3-ES-000001.nwc' }),
    e4 = E({ categoria: 'Muros', archivo: 'MD-ARQ-100010.nwc' }), e5 = E({ categoria: 'Tuberías', props: [{ n: 'Tipo de sistema', v: 'Oxígeno medicinal' }] }), e6 = E({ categoria: 'Cosa rara', archivo: 'x-M3-ES-000001.nwc' }),
    e7 = E({ categoria: 'Equipos especializados' }), e8 = E({ categoria: 'Cosa rara' });
  ok(e1.cod === 'MD' && e1.por === 'su categoría' && e2.cod === 'MD' && e3.cod === 'ES' && /archivo \(ES\)/.test(e3.por) && e4.cod === 'AR' && e5.cod === 'GM' && /sistema/.test(e5.por) && e6.cod === 'ES' && e7.cod === 'MD' && e8.cod === '',
     'la ESPECIALIDAD del elemento: una silla, Equipamiento (aunque se modelara en el archivo de Arquitectura); un muro del archivo de Estructuras, Estructuras (una placa); un muro, Arquitectura; oxigeno, Gases medicinales; sin categoria conocida, la de su archivo; si nada, a elegir');
  const textos = new Map([['D1', { paginas: [{ r: '1', t: 'ESPECIFICACIONES TÉCNICAS DE EQUIPAMIENTO. Mobiliario administrativo.' }, { r: '2', t: 'M-01 MOSTRADOR DE RECEPCIÓN de melamina.' },
    { r: '3', t: 'M-02 SILLA DE OFICINA. Silla giratoria ergonómica con brazos regulables. Cantidad: 2 unidades.' }] }], ['D2', { paginas: [{ r: 'Equipamiento', t: 'Código,Descripción\nM-01,Mostrador\nM-02,Silla de oficina' }] }],
    ['D9', { paginas: [{ r: '1', t: 'FICHA TÉCNICA. Código E-07. Monitor LED.' }] }]]);
  const R = P.deBusca(T, docs.filter(d => d.esp.cod === 'MD' && !d.plano), textos, (s) => s.replace(/</g, '&lt;'));
  const r1 = R.find(r => r.d.f.id === 'D1') || {};
  ok(R.length === 2 && R.every(r => r.d.f.id !== 'D9') && r1.paginas && r1.paginas[0].r === '3' && /<mark>M-02<\/mark> <mark>SILLA DE OFICINA<\/mark>/.test(r1.paginas[0].extracto) && r1.terminos[0].txt === 'M-02' && r1.leido === true,
     'la BUSQUEDA: los que hablan de la silla (la especificacion, en su p. 3, y el listado), resaltado; la ficha del monitor, no');
  const q = P.dePregunta(silla), mucho = P.dePregunta(Object.assign({}, silla, { props: silla.props.concat(Array.from({ length: 120 }, (x, i) => ({ n: 'Parámetro ' + i, v: 'un valor bastante largo número ' + i }))) }));
  ok(/^Compara este elemento del modelo BIM/.test(q) && /citando siempre la pagina/.test(q) && /no habla de este elemento, dilo/.test(q) && /Elemento: Mobiliario \/ Silla \/ Silla de oficina/.test(q) && /- Código de equipo: M-02/.test(q) &&
     !/Restricción de base|Source File|Nivel:/.test(q) && mucho.length <= 1900 && /- Código de equipo: M-02/.test(mucho) && /^Compara/.test(mucho),
     'la pregunta de "¿Corresponde?": primero QUE se pide (que cite la pagina, o diga que no habla de el) y luego el elemento; nunca mas de 1.900 letras (la IA del visor corta la consulta en 2.000), con los codigos primero');
  const largo = { paginas: Array.from({ length: 40 }, (x, i) => ({ r: String(i + 1), t: (i >= 4 ? 'M-02 silla de oficina ' : 'otra cosa ') + 'x'.repeat(9000) })) };
  const PI = P.dePaginasIA(largo, { paginas: [{ r: '30' }] }, T), letrasPI = PI.reduce((n, p) => n + p.texto.length, 0);
  ok(PI.length <= 12 && letrasPI <= 60000 && PI[0].rotulo === '1' && PI.some(p => p.rotulo === '30') && PI.every((p, i) => !i || +p.rotulo > +PI[i - 1].rotulo) && !PI.some(p => ['2', '3', '4'].includes(p.rotulo)),
     '   y sus paginas: donde aparece (la de mas peso primero) y la primera, hasta 12 y 60.000 letras, en su orden (' + PI.map(p => p.rotulo).join(', ') + ')');
  const ctxS = { String, Array, JSON, Math }; vm.createContext(ctxS);
  vm.runInContext(cst(srv, 'const TX_MAX_DOC = ') + fn(srv, 'txDocLimpio') + 'this.F = txDocLimpio;', ctxS);
  const L1 = ctxS.F({ version: '3', nombre: 'x.pdf', unidad: 'pagina', paginas: [{ r: '1', t: 'hola\u0000  mundo\n\n' }, { r: '2', t: 'x'.repeat(30000) }] }), L2 = ctxS.F({ paginas: [{ r: '1', t: '  ' }] }), L3 = ctxS.F({ paginas: [{ r: '1', t: 'corto' }] });
  ok(L1.paginas[0].t === 'hola mundo' && L1.paginas[1].t.length === 20000 && L1.escaneo === false && L2.escaneo === true && L3.escaneo === true && ctxS.F(null) === null,
     'el servidor guarda el texto limpio y con topes (20.000 letras por pagina) y marca los escaneos (sin texto)');

  console.log('--- 3. El servidor REAL y el visor ---');
  const datos = fs.mkdtempSync(path.join(os.tmpdir(), 'v393-')), puerto = 41600 + Math.floor(Math.random() * 90);
  // los documentos, de verdad
  const DOC = {
    D1: { nombre: '100017-CNSG001-131-01-ET-MD-000001.pdf', desc: 'Especificaciones técnicas de equipamiento y mobiliario', carpeta: '09_MD', pdf: [
      'ESPECIFICACIONES TÉCNICAS DE EQUIPAMIENTO. Proyecto: Centro de Salud Sechura. Contenido: mobiliario administrativo y equipos informáticos del hall de ingreso.',
      'M-01 MOSTRADOR DE RECEPCIÓN. Mostrador de melamina de 18 mm con tablero de 4.00 m de largo y 1.10 m de alto, con zócalo de acero.',
      'M-02 SILLA DE OFICINA. Silla giratoria ergonómica con brazos regulables, asiento y respaldo tapizados en tela, base de cinco ruedas. Altura de asiento regulable de 0.42 a 0.52 m. Cantidad: 2 unidades (Hall de ingreso).',
      'E-07 MONITOR LED DE 24 PULGADAS. Resolución 1920 x 1080, entradas HDMI y DisplayPort, soporte regulable.'] },
    D2: { nombre: '100017-CNSG001-131-01-LS-MD-000002.xlsx', desc: 'Listado de equipamiento por ambiente', carpeta: '09_MD', xlsx: [['Código', 'Descripción', 'Ambiente', 'Cantidad'], ['M-01', 'Mostrador de recepción', 'HALL DE INGRESO', 1], ['M-02', 'Silla de oficina', 'HALL DE INGRESO', 2], ['E-07', 'Monitor 24 pulgadas', 'HALL DE INGRESO', 1]] },
    D3: { nombre: '100017-CNSG001-131-01-FT-MD-000003.pdf', desc: 'Ficha técnica - Monitor de recepción', carpeta: '09_MD', pdf: ['FICHA TÉCNICA. Código E-07. Monitor LED de 24 pulgadas.', 'Garantía de 3 años.'] },
    D4: { nombre: '100017-CNSG001-131-01-FT-MD-000004.pdf', desc: 'Ficha técnica - Silla de oficina (escaneada)', carpeta: '09_MD', pdf: ['', ''], escaneo: true },
    D5: { nombre: '100017-CNSG001-131-01-MD-MD-000005.docx', desc: 'Memoria descriptiva de equipamiento', carpeta: '09_MD', docx: ['MEMORIA DESCRIPTIVA DE EQUIPAMIENTO', 'La recepción del hall de ingreso cuenta con un mostrador (M-01) y dos sillas de oficina (M-02) para el personal de admisión.', 'Los equipos informáticos (E-07) se ubican sobre el mostrador.'] },
    D6: { nombre: '100017-CNSG001-131-01-ET-MD-000006.doc', desc: 'Especificaciones antiguas (Word 97)', carpeta: '09_MD', bytes: Buffer.from('formato antiguo') },
    P1: { nombre: '100017-CNSG001-131-01-DR-MD-000101.pdf', desc: 'Equipamiento - Primer Nivel', carpeta: '09_MD', pdf: ['PLANO DE EQUIPAMIENTO'] },
    P2: { nombre: '100017-CNSG001-131-01-DR-MD-000102.pdf', desc: 'Detalle de mobiliario: sillas y mostrador de recepción', carpeta: '09_MD', pdf: ['DETALLE'] },
    A1: { nombre: '100017-CNSG001-131-01-ET-AR-000001.pdf', desc: 'Especificaciones técnicas de arquitectura', carpeta: '02_AR', pdf: ['ESPECIFICACIONES TÉCNICAS DE ARQUITECTURA. Centro de Salud Sechura.',
      'MUROS Y TABIQUES. Muro exterior de 20 cm de albañilería de ladrillo King Kong, asentado con mortero 1:4, tarrajeado y pintado con látex en dos manos.', 'CARPINTERÍA. Puerta metálica de 1.20 x 2.10 con cerradura de tres golpes.'] },
    A2: { nombre: '100017-CNSG001-131-01-DR-AR-000111.pdf', desc: 'Planta General del Primer Nivel', carpeta: '02_AR', pdf: ['PLANTA'] },
    I1: { nombre: '100017-CNSG001-131-01-ET-IE-000001.pdf', desc: 'Especificaciones técnicas de instalaciones eléctricas', carpeta: '06_IE', pdf: ['INSTALACIONES ELÉCTRICAS'] },
  };
  const XLSX = require('./public/vendor/xlsx.full.min.js');
  fs.writeFileSync(path.join(datos, 'hace-word.py'), 'import sys, json, docx\nd = docx.Document()\nfor p in json.loads(sys.argv[2]): d.add_paragraph(p)\nd.save(sys.argv[1])\n');
  for (const [id, x] of Object.entries(DOC)) {
    x.id = 'urn:adsk.wipprod:dm.lineage:' + id; x.obj = 'o' + id.toLowerCase() + '.' + x.nombre.split('.').pop();
    if (x.pdf) x.bytes = await pdfPaginas(x.pdf, x.escaneo);
    else if (x.xlsx) { const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(x.xlsx), 'Equipamiento'); x.bytes = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }); }
    else if (x.docx) { const f = path.join(datos, id + '.docx'); cp.execFileSync('python3', [path.join(datos, 'hace-word.py'), f, JSON.stringify(x.docx)]); x.bytes = fs.readFileSync(f); }
  }
  const POR_ID = new Map(Object.values(DOC).map(x => [x.id, x])), POR_OBJ = new Map(Object.values(DOC).map(x => [x.obj, x])), bajados = [];
  const VFED = 'urn:adsk.wipprod:fs.file:vf.ITEMFED?version=7', IFED = 'urn:adsk.wipprod:dm.lineage:ITEMFED';
  const aps = http.createServer((req, res) => { req.resume(); req.on('end', () => {
    const u = decodeURIComponent(req.url.split('?')[0]), j = (x, c) => { res.writeHead(c || 200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(x)); };
    if (u === '/project/v1/hubs') return j({ data: [{ type: 'hubs', id: 'b.h1', attributes: { name: 'ANIN' } }], links: {} });
    if (u === '/project/v1/hubs/b.h1/projects') return j({ data: [{ type: 'projects', id: 'b.p1', attributes: { name: '_DEO-100017-CENTRO_DE_SALUD_SECHURA' } }], links: {} });
    let m = /^\/data\/v1\/projects\/b\.p1\/items\/(.+)\/versions$/.exec(u);
    if (m && POR_ID.has(m[1])) return j({ data: [{ type: 'versions', id: m[1] + '?version=3', relationships: { storage: { data: { id: 'urn:adsk.objects:os.object:wip.dm.prod/' + POR_ID.get(m[1]).obj } } } }] });
    m = /^\/oss\/v2\/buckets\/wip\.dm\.prod\/objects\/(.+)\/signeds3download$/.exec(u);
    if (m) return j({ url: 'http://127.0.0.1:' + aps.address().port + '/s3/' + m[1] });
    m = /^\/s3\/(.+)$/.exec(u);
    if (m && POR_OBJ.has(m[1])) { const x = POR_OBJ.get(m[1]); bajados.push(x.id.split(':').pop()); res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Length': String(x.bytes.length) }); return res.end(x.bytes); }
    j({ errors: [{ detail: 'no existe en el APS de mentira' }] }, 404);
  }); });
  await new Promise(r0 => aps.listen(0, '127.0.0.1', r0));
  const env = Object.assign({}, process.env, { PORT: String(puerto), DATOS_DIR: datos, HORA_CIERRE: '24', HORA_APERTURA: '0', ADMIN_USER: 'admin', ADMIN_PASS: 'clave-de-prueba', APS_API_BASE: 'http://127.0.0.1:' + aps.address().port, PRUEBA_SESION: '1' });
  for (const k of ['GH_TOKEN', 'GH_REPO', 'GH_API', 'DATOS_CLAVE']) delete env[k];
  const envoltorio = path.join(process.cwd(), '_srv-prueba-v393.js');
  fs.writeFileSync(envoltorio, leer('server.js').replace("const API_BASE = 'https://developer.api.autodesk.com';", "const API_BASE = process.env.APS_API_BASE || 'https://developer.api.autodesk.com';"));
  const pr = cp.spawn(process.execPath, [envoltorio], { env, cwd: process.cwd() }); let log = ''; pr.stdout.on('data', t => { log += t; }); pr.stderr.on('data', t => { log += t; });
  const vivo = () => new Promise((res3) => { const q = http.get({ host: '127.0.0.1', port: puerto, path: '/acceso', timeout: 5000 }, (x) => { x.resume(); res3(x.statusCode === 200); }); q.on('error', () => res3(false)); });
  let listo = false; for (let i = 0; i < 60 && !listo; i++) { await new Promise(r0 => setTimeout(r0, 500)); listo = await vivo(); }
  ok(listo, 'el servidor arranca'); if (!listo) console.log(log.slice(-1500));
  const tres = threeMin();
  if (!tres) { console.log('FALTA three.js r71 para la biblioteca de mentira (sin red a npm)'); fallos++; }
  let RB = null;
  if (listo && tres) {
    const libRuta = path.join(datos, 'viewer3D.min.js'); fs.writeFileSync(libRuta, tres + '\n;\n' + VISOR_FALSO);
    const rutaDe = (c) => 'Archivos de proyecto / 02_SHARED / 02.04_RIBA 4 / 02.04.' + c;
    const filasIdx = Object.values(DOC).map(x => ({ id: x.id, name: x.nombre, desc: x.desc, ext: x.nombre.split('.').pop(), mod: '2026-09-30T09:32:00Z', modPor: 'Ana', vers: 3, ruta: rutaDe(x.carpeta), carpetaId: 'urn:adsk.wipprod:fs.folder:co.' + x.carpeta }))
      .concat([{ id: IFED, name: 'MD-FED-100010.nwd', desc: '', ext: 'nwd', mod: '2026-10-01T10:00:00Z', modPor: 'Ana', vers: 7, ruta: rutaDe('NWD'), carpetaId: 'urn:adsk.wipprod:fs.folder:co.NWD' }]);
    const sesion = JSON.stringify({ project: '_DEO-100017-CENTRO_DE_SALUD_SECHURA', docs: [{ id: IFED, name: 'MD-FED-100010.nwd', urn: b64(VFED), project: '_DEO-100017-CENTRO_DE_SALUD_SECHURA', proj: 'b.p1' }],
      nav: { hub: 'b.h1', project: 'b.p1', projectName: '_DEO-100017-CENTRO_DE_SALUD_SECHURA' } });
    const ids = {}; for (const [k, x] of Object.entries(DOC)) ids[k] = x.id;
    fs.writeFileSync(path.join(datos, 'conf.json'), JSON.stringify({ B: 'http://127.0.0.1:' + puerto, LIB: libRuta, SES: sesion, FILAS: filasIdx, IDS: ids, TRABAJADOR: path.join(process.cwd(), 'public', 'vendor', 'pdf.worker.min.js'), CAP: process.env.V393_CAPTURAS || '' }));
    fs.writeFileSync(path.join(datos, 'v.py'), String.raw`from playwright.sync_api import sync_playwright
import json,sys,time
C=json.load(open(sys.argv[1])); B=C["B"]; LIB=open(C["LIB"]).read(); CAP=C.get("CAP") or ""; I=C["IDS"]
R={"err":[],"req":{"pg":[],"pg2":[]},"consola":[]}
def espera(pg, js, ms, arg=None):
  t0=time.time()
  while time.time()-t0 < ms/1000.0:
    try:
      if pg.evaluate(js, arg): return round(time.time()-t0, 2)
    except Exception: pass
    pg.wait_for_timeout(150)
  return None
def foto(pg, nombre):
  if CAP:
    try: pg.screenshot(path=CAP+"/"+nombre)
    except Exception as x: R["err"].append("foto: "+str(x)[:120])
VENT=r"""() => { const w = document.getElementById('deVentana'), T = (x) => (x && x.innerText || '').replace(/\s+/g, ' ').trim(); if (!w) return null;
  const sel = w.querySelector('[data-de="esp"]'), bloques = []; let actual = null;
  for (const n of w.querySelectorAll('.de-cuerpo > *')) {
    if (n.classList.contains('de-sec')) { actual = { sec: T(n), docs: [] }; bloques.push(actual); continue; }
    if (!actual || !n.classList.contains('de-doc')) continue;
    const ab = n.querySelector('button[data-de-abre]');
    actual.docs.push({ id: ab ? ab.getAttribute('data-de-abre') : '', tit: T(n.querySelector('.de-doc-cab b')), tipo: T(n.querySelector('.de-tipo')), terms: [...n.querySelectorAll('.de-t')].map(T),
      pags: [...n.querySelectorAll('.de-pag')].map(p => ({ r: p.querySelector('a').getAttribute('data-de-pag'), html: p.innerHTML })), ia: !!n.querySelector('[data-de-ia]'), sinLeer: /sin leer/.test(T(n)), iaTxt: T(n.querySelector('.de-ia')) });
  }
  return { visible: !w.classList.contains('hidden'), el: T(w.querySelector('.de-el')), esp: sel ? sel.value : null, opciones: sel ? [...sel.options].map(o => o.value) : [], fila: sel ? T(sel.parentElement) : '',
    chips: [...w.querySelectorAll('.de-chip')].map(c => c.className.replace('de-chip ', '') + ':' + T(c).replace(/×$/, '').trim()), cob: T(w.querySelector('.de-cob')), bloques, texto: T(w.querySelector('.de-cuerpo')).slice(0, 3000) }; }"""
SEL=r"""(pref) => { const m = models[0], t = m.getInstanceTree(); let e = 0; t.enumNodeChildren(t.getRootId(), (id) => { if (!e && String(t.getNodeName(id) || '').indexOf(pref) === 0) e = id; }, true); if (!e) return null;
  let s = 0; t.enumNodeChildren(e, (c) => { if (!s) s = c; }); viewer.select([s || e], m); return { e, s }; }"""
LISTO="() => typeof props !== 'undefined' && props.byParam && props.byParam.get(CANON_PREFIX + 'Categoria') && !indiceEnMarcha && models.length > 0"
def abre(pg, quien):
  pg.on("pageerror", lambda x: R["err"].append(str(x)[:300]))
  pg.on("request", lambda q: R["req"][quien].append(q.method+" "+q.url.replace(B,"")) if "/api/" in q.url else None)
  pg.on("dialog", lambda d: d.accept())
  pg.goto(B+"/acceso"); pg.evaluate("s => localStorage.setItem('visor_session', s)", C["SES"])
  pg.goto(B+"/?entrar=1&interfaz=nueva")
  return espera(pg, LISTO, 90000)
with sync_playwright() as p:
  b=p.chromium.launch(); ctx=b.new_context(viewport={"width":1366,"height":800})
  ctx.add_init_script("window.__visorFalsoOpciones = { edificio: true, mobiliario: true, equipos: true, seleccion: true };")
  ctx.add_init_script("try { localStorage.setItem('visor-inmersivo-pregunta-planos', 'no'); } catch (e) {}")
  ctx.route("**/lmv/**", lambda rt: rt.fulfill(status=200, content_type=("text/css" if rt.request.url.endswith(".css") else "application/javascript"), body=("" if rt.request.url.endswith(".css") else LIB)))
  TRAB=open(C["TRABAJADOR"]).read()
  ctx.route("https://cdnjs.cloudflare.com/**", lambda rt: rt.fulfill(status=200, content_type="application/javascript", body=(TRAB if rt.request.url.endswith("/pdf.js/3.11.174/pdf.worker.min.js") else "/* sin red */")))
  IA={"cuerpos":[]}
  def ia(rt):
    IA["cuerpos"].append(rt.request.post_data or "")
    rt.fulfill(status=200, content_type="application/json", body=json.dumps({"texto":"- **Coincide** el código M-02 y la descripción (p. 3).\n- El documento no dice el color del tapiz (p. 3).","proveedor":"prueba","modelo":"x"}))
  ctx.route("**/api/ia/documento", ia)
  ctx.request.post(B+"/api/acceso/admin", data={"usuario":"admin","clave":"clave-de-prueba"})
  ctx.request.post(B+"/api/__prueba/sesion-autodesk", data={"token":"tk-prueba","nombre":"Erick","portal":True})
  R["indice"]=ctx.request.put(B+"/api/indice/b.p1", data={"carpetas":4,"filas":C["FILAS"]}).status
  pg=ctx.new_page()
  try:
    R["tIndice"]=abre(pg, "pg")
    R["boton"]=pg.evaluate("() => { const b = document.querySelector('#modulos .mod[data-m=\"in-docelem\"]'); return b ? b.innerText.replace(/\\s+/g, ' ').trim() : null; }")
    pg.click("#modulos .mod[data-m='in-docelem']")
    R["tVent"]=espera(pg, "() => { const w = document.getElementById('deVentana'); return w && !w.classList.contains('hidden') && /Selecciona un elemento/.test(w.innerText); }", 20000)
    R["v0"]=pg.evaluate(VENT)
    # ---- la silla (se elige su pieza de geometria, como en un NWD) ----
    R["silla"]=pg.evaluate(SEL, "Silla de oficina")
    R["tSilla"]=espera(pg, "() => /Silla de oficina/.test((document.querySelector('#deVentana .de-el') || {}).innerText || '') && /faltan leer/.test((document.querySelector('#deVentana .de-cob') || {}).innerText || '')", 20000)
    R["v1"]=pg.evaluate(VENT)
    foto(pg, "v1.392-silla-antes-de-leer.png")
    pg.click('#deVentana [data-de="leer"]')
    R["tLeido"]=espera(pg, "() => /Se buscó en lo que dicen todos/.test((document.querySelector('#deVentana .de-cob') || {}).innerText || '')", 120000)
    pg.wait_for_timeout(300)
    R["v2"]=pg.evaluate(VENT)
    foto(pg, "v1.392-silla-leidos.png")
    # ---- otra sesion (recargar): lo leido ya esta guardado para todos ----
    pg.close()
    pg2=ctx.new_page()
    R["tIndice2"]=abre(pg2, "pg2")
    pg2.click("#modulos .mod[data-m='in-docelem']")
    espera(pg2, "() => { const w = document.getElementById('deVentana'); return w && !w.classList.contains('hidden'); }", 20000)
    pg2.evaluate(SEL, "Silla de oficina")
    R["tRecarga"]=espera(pg2, "() => /Silla de oficina/.test((document.querySelector('#deVentana .de-el') || {}).innerText || '') && /Se buscó en lo que dicen todos/.test((document.querySelector('#deVentana .de-cob') || {}).innerText || '')", 30000)
    R["v3"]=pg2.evaluate(VENT)
    R["archivosRecarga"]=[x for x in R["req"]["pg2"] if "/api/archivo" in x]
    # ---- Abrir: el PDF en su pagina ----
    pg2.click('#deVentana .de-pag a[data-de-abre="'+I["D1"]+'"][data-de-pag="3"]')
    R["tAbre"]=espera(pg2, "(id) => typeof pdfDoc !== 'undefined' && pdfDoc && pdfPage === 3 && planoActivo && planoActivo.item === id && !document.getElementById('pdfSplit').classList.contains('hidden')", 40000, I["D1"])
    R["pdf"]=pg2.evaluate("() => ({ pagina: pdfPage, paginas: pdfDoc ? pdfDoc.numPages : 0, nombre: pdfName })")
    foto(pg2, "v1.392-abrir-pagina.png")
    # ---- ¿Corresponde? ----
    pg2.click('#deVentana [data-de-ia="'+I["D1"]+'"]')
    R["tIA"]=espera(pg2, "() => /Coincide/.test((document.querySelector('#deVentana .de-ia') || {}).innerText || '')", 20000)
    R["iaCuerpos"]=IA["cuerpos"]
    R["iaEnlace"]=pg2.evaluate("(id) => !!document.querySelector('#deVentana .de-ia a[data-de-abre=\"' + id + '\"][data-de-pag=\"3\"]')", I["D1"])
    foto(pg2, "v1.392-corresponde.png")
    # ---- los terminos: quitar M-02, anadir "giratoria" ----
    pg2.click('#deVentana [data-de-quita="codigo:m-02"]')
    pg2.fill('#deVentana [data-de-nuevo]', 'giratoria'); pg2.press('#deVentana [data-de-nuevo]', 'Enter')
    pg2.wait_for_timeout(300)
    R["v4"]=pg2.evaluate(VENT)
    # ---- soltar la seleccion (un clic en vacio): se queda lo encontrado ----
    pg2.evaluate("() => viewer.clearSelection()"); pg2.wait_for_timeout(500)
    R["vSuelta"]=pg2.evaluate(VENT)
    # ---- la especialidad a mano ----
    pg2.select_option('#deVentana [data-de="esp"]', 'AR')
    R["tAR"]=espera(pg2, "() => /elegida por ti/.test(document.querySelector('#deVentana').innerText) && /Arquitectura:/.test((document.querySelector('#deVentana .de-cob') || {}).innerText || '')", 15000)
    R["v5"]=pg2.evaluate(VENT)
    # ---- un muro ----
    pg2.evaluate(SEL, "Muro básico")
    R["tMuro"]=espera(pg2, "() => /Muro básico/.test((document.querySelector('#deVentana .de-el') || {}).innerText || '') && /por su categoría/.test(document.querySelector('#deVentana').innerText) && /faltan leer 1/.test((document.querySelector('#deVentana .de-cob') || {}).innerText || '')", 20000)
    R["v6"]=pg2.evaluate(VENT)
    pg2.click('#deVentana [data-de="leer"]')
    R["tMuroLeido"]=espera(pg2, "() => /Se buscó en lo que dicen todos/.test((document.querySelector('#deVentana .de-cob') || {}).innerText || '')", 60000)
    pg2.wait_for_timeout(300)
    R["v7"]=pg2.evaluate(VENT)
    foto(pg2, "v1.392-muro.png")
    # ---- dos elementos a la vez ----
    pg2.evaluate("() => { const m = models[0], t = m.getInstanceTree(); const a = []; t.enumNodeChildren(t.getRootId(), (id) => { if (a.length < 2 && /^Muro básico/.test(t.getNodeName(id) || '')) a.push(id); }, true); viewer.select(a, m); }")
    R["tMulti"]=espera(pg2, "() => /Hay 2 elementos seleccionados: selecciona UNO/.test(document.querySelector('#deVentana').innerText)", 15000)
    # ---- la ventana flotante ----
    bb=pg2.locator('#deVentana .de-cab b').bounding_box(); r0=pg2.evaluate("() => { const r = document.getElementById('deVentana').getBoundingClientRect(); return [r.left, r.top]; }")
    pg2.mouse.move(bb["x"]+40, bb["y"]+8); pg2.mouse.down(); pg2.mouse.move(bb["x"]-200, bb["y"]+60, steps=6); pg2.mouse.up()
    r1=pg2.evaluate("() => { const w = document.getElementById('deVentana'), r = w.getBoundingClientRect(); return [r.left, r.top, getComputedStyle(w).resize]; }")
    R["mueve"]=[r0, r1]
    # ---- quien puede: un miembro con licencia lee lo guardado; un visitante, no ----
    R["invM"]=ctx.request.post(B+"/api/acceso/invitar", data={"correo":"miembro@x.com","nombre":"Miembro","clave":"Clave12345"}).status
    R["invV"]=ctx.request.post(B+"/api/acceso/invitar", data={"correo":"vis@x.com","nombre":"Visita","clave":"Clave12345"}).status
    cm=b.new_context(); cm.request.post(B+"/api/acceso/entrar", data={"codigo":"miembro@x.com","clave":"Clave12345"}); cm.request.post(B+"/api/__prueba/sesion-autodesk", data={"token":"tk-m","nombre":"Miembro","portal":True})
    rm=cm.request.get(B+"/api/textos/b.p1/MD"); R["miembroGet"]=rm.status
    try: R["miembroItems"]=sorted(json.loads(rm.text())["items"].keys())
    except Exception as x: R["miembroItems"]=str(x)[:200]
    cv=b.new_context(); R["visEntra"]=cv.request.post(B+"/api/acceso/entrar", data={"codigo":"vis@x.com","clave":"Clave12345","tipo":"visitante"}).json(); cv.request.post(B+"/api/__prueba/sesion-autodesk", data={"token":"tk-v","nombre":"Visita","portal":True})
    R["visGet"]=cv.request.get(B+"/api/textos/b.p1/MD").status
    R["visPut"]=cv.request.put(B+"/api/textos/b.p1/MD/x", data={"paginas":[{"r":"1","t":"x"}]}).status
    cs=b.new_context(); R["sinGet"]=cs.request.get(B+"/api/textos/b.p1/MD").status
  except Exception as x:
    R["excepcion"]=str(x)[:800]
  b.close()
print(json.dumps(R, default=str))
`);
    const corre = (args, ms) => new Promise((res4) => { const h = cp.spawn('python3', args); let o = '', e2 = ''; h.stdout.on('data', t => { o += t; }); h.stderr.on('data', t => { e2 += t; }); const t = setTimeout(() => { h.kill(); }, ms); h.on('close', () => { clearTimeout(t); res4({ o, e: e2 }); }); });
    const sal = await corre([path.join(datos, 'v.py'), path.join(datos, 'conf.json')], 600000);
    try { RB = JSON.parse(sal.o.trim().split('\n').pop()); } catch (e) { console.log(sal.o.slice(-1500) + sal.e.slice(-3000)); }
  }
  if (RB) {
    const R = RB, I = {}; for (const [k, x] of Object.entries(DOC)) I[k] = x.id;
    if (process.env.V393_DEBUG) fs.writeFileSync(process.env.V393_DEBUG, JSON.stringify(R, null, 1));
    if (R.excepcion) ok(false, 'la prueba en el navegador se corto: ' + R.excepcion.slice(0, 400));
    ok(R.indice === 200 && R.tIndice != null && /Documentos del elemento$/.test(R.boton || '') && R.tVent != null && R.v0 && /Selecciona un elemento del modelo/.test(R.v0.texto),
       'en la barra izquierda esta "Documentos del elemento"; abre la ventana, que pide seleccionar un elemento');
    const V1 = R.v1 || {}, sec = (V, i) => ((V.bloques || [])[i] || { docs: [] }), ids = (V, i) => sec(V, i).docs.map(d => d.id).sort();
    ok(R.tSilla != null && /^Silla de oficina \[900\d+\] Mobiliario · Silla · Silla de oficina$/.test(V1.el) && V1.esp === 'MD' && /por su categoría/.test(V1.fila) &&
       JSON.stringify(V1.opciones) === JSON.stringify(['', 'MD', 'AR', 'IE']) && V1.chips.includes('codigo:M-02') && V1.chips.includes('frase:silla oficina') && !V1.chips.some(c => /nivel|NV/i.test(c)),
       'al seleccionar la SILLA (su pieza de geometria): sube al elemento, Equipamiento (MD) por su categoria, y busca M-02, "silla oficina"...; las especialidades con documentos del proyecto');
    ok(/Equipamiento \(MD\)|Equipamiento/.test(V1.fila) && /5 documentos de texto/.test(V1.cob) && /2 planos/.test(V1.cob) && /faltan leer 5/.test(V1.cob) && /Leer los 5 que faltan/.test(V1.cob) &&
       JSON.stringify(ids(V1, 0)) === JSON.stringify([I.D1, I.D4].sort()) && sec(V1, 0).docs.every(d => d.sinLeer) && JSON.stringify(ids(V1, 1)) === JSON.stringify([I.P2]),
       '   antes de leer: 5 documentos de texto (el .doc antiguo no cuenta) y 2 planos; por su nombre ya salen la especificacion y la ficha escaneada, y el plano de detalle de mobiliario');
    const V2 = R.v2 || {}, d1 = sec(V2, 0).docs.find(d => d.id === I.D1) || {}, d2 = sec(V2, 0).docs.find(d => d.id === I.D2) || {}, d5 = sec(V2, 0).docs.find(d => d.id === I.D5) || {}, d4 = sec(V2, 0).docs.find(d => d.id === I.D4) || {};
    const bajadosLeer = ((R.req || {}).pg || []).filter(x => /\/api\/archivo\?/.test(x)).map(x => decodeURIComponent((/[?&]item=([^&]+)/.exec(x) || [0, ''])[1]).split(':').pop()).sort();
    ok(R.tLeido != null && JSON.stringify(bajadosLeer) === JSON.stringify(['D1', 'D2', 'D3', 'D4', 'D5']) && /1 es un escaneo/.test(V2.cob),
       '"Leer los 5 que faltan" descarga y lee SOLO esos (PDF, Excel, Word y el escaneo; los planos no se descargan) (' + R.tLeido + ' s)');
    ok(JSON.stringify(ids(V2, 0)) === JSON.stringify([I.D1, I.D2, I.D4, I.D5].sort()) && !sec(V2, 0).docs.some(d => d.id === I.D3) &&
       d1.tipo === 'Especificaciones técnicas' && (d1.pags[0] || {}).r === '3' && /<mark>M-02<\/mark> <mark>SILLA DE OFICINA<\/mark>/.test((d1.pags[0] || {}).html) && d1.terms.some(t => /^M-02 ×1$/.test(t)) && d1.ia &&
       d2.tipo === 'Listado' && (d2.pags[0] || {}).r === 'Equipamiento' && /<mark>M-02<\/mark>/.test((d2.pags[0] || {}).html) && d5.tipo === 'Memoria descriptiva' && /<mark>M-02<\/mark>/.test(d5.pags.map(p => p.html).join(' ')) &&
       d4.terms.some(t => /\(nombre\)/.test(t)) && !d4.ia && JSON.stringify(ids(V2, 1)) === JSON.stringify([I.P2]),
       'despues: hablan de la silla la especificacion (p. 3, "M-02 SILLA DE OFICINA" resaltado), el listado (hoja Equipamiento), la memoria (Word) y la ficha escaneada (por su nombre); la ficha del MONITOR, no');
    const pack = (() => { try { const j = JSON.parse(leer(path.join(datos, 'textos', 'b.p1', 'MD.json'))); return JSON.parse(zlib.gunzipSync(Buffer.from(j.gz, 'base64')).toString('utf8')); } catch (e) { return null; } })();
    const it = (k) => ((pack && pack.items) || {})[I[k]] || {};
    ok(pack && Object.keys(pack.items).length === 5 && it('D1').paginas.length === 4 && /SILLA DE OFICINA/.test(it('D1').paginas[2].t) && it('D4').escaneo === true && it('D3').escaneo === false && it('D2').unidad === 'hoja' && it('D1').version === '3' && it('D1').por === 'Erick',
       'lo leido queda en el servidor (textos/b.p1/MD.json, comprimido): 5 documentos, con su version, quien lo leyo y el escaneo marcado (una ficha CORTA, de 2 paginas, no es un escaneo)');
    const V3 = R.v3 || {};
    ok(R.tRecarga != null && R.archivosRecarga && R.archivosRecarga.length === 0 && JSON.stringify(ids(V3, 0)) === JSON.stringify(ids(V2, 0)),
       'en otra sesion (recargar) ya esta todo leido: los mismos resultados SIN volver a descargar ningun documento');
    ok(R.tAbre != null && R.pdf && R.pdf.pagina === 3 && R.pdf.paginas === 4, '"p. 3" abre el PDF en la ventana de planos, en la pagina 3 (' + R.tAbre + ' s)');
    let cuerpo = {}; try { cuerpo = JSON.parse((R.iaCuerpos || [])[0] || '{}'); } catch (e) {}
    ok(R.tIA != null && (R.iaCuerpos || []).length === 1 && cuerpo.nombre === DOC.D1.nombre && JSON.stringify((cuerpo.paginas || []).map(p => p.rotulo)) === JSON.stringify(['1', '3']) && cuerpo.total === 4 &&
       /Silla de oficina/.test(cuerpo.pregunta) && /Código de equipo: M-02/.test(cuerpo.pregunta) && /citando siempre la pagina/.test(cuerpo.pregunta) && R.iaEnlace,
       '"¿Corresponde?" (a pedido) manda a la IA del visor el elemento y SOLO las paginas donde aparece (y la primera); la respuesta cita "p. 3" con enlace a esa pagina');
    const V4 = R.v4 || {}, d1b = sec(V4, 0).docs.find(d => d.id === I.D1) || {};
    ok(!V4.chips.includes('codigo:M-02') && V4.chips.includes('palabra:giratoria') && !d1b.terms.some(t => /^M-02/.test(t)) && d1b.terms.some(t => /^giratoria ×1$/.test(t)),
       'los terminos se quitan (×) y se anaden (Enter): sin M-02 y con "giratoria"');
    const VS = R.vSuelta || {};
    ok(/^Silla de oficina/.test(VS.el || '') && sec(VS, 0).docs.length === 4, 'al soltar la seleccion (clic en vacio) se queda el ultimo elemento con lo encontrado');
    const V5 = R.v5 || {};
    ok(R.tAR != null && V5.esp === 'AR' && /elegida por ti/.test(V5.fila) && /Arquitectura: 1 documento de texto/.test(V5.cob) && /faltan leer 1/.test(V5.cob), 'la especialidad se cambia a mano (Arquitectura)');
    const V6 = R.v6 || {}, V7 = R.v7 || {}, a1 = sec(V7, 0).docs.find(d => d.id === I.A1) || {};
    ok(R.tMuro != null && /^Muro básico \[900\d+\] Muros · Muro básico · Muro exterior 20 cm$/.test(V6.el) && V6.esp === 'AR' && V6.chips.includes('frase:muro exterior') && V6.chips.includes('medida:20 cm') &&
       R.tMuroLeido != null && (a1.pags[0] || {}).r === '2' && /<mark>Muro exterior<\/mark> de <mark>20 cm<\/mark>/.test((a1.pags[0] || {}).html) && sec(V7, 1).docs.length === 0 && bajados.filter(x => x === 'A1').length === 1,
       'un MURO: Arquitectura por su categoria; busca "muro exterior" y "20 cm" y los encuentra en la p. 2 de las especificaciones de arquitectura');
    ok(R.tMulti != null, 'con dos elementos seleccionados pide elegir UNO');
    const mv = R.mueve || [[0, 0], [0, 0, '']];
    ok(Math.abs((mv[1][0] - mv[0][0]) + 240) < 12 && Math.abs((mv[1][1] - mv[0][1]) - 52) < 12 && mv[1][2] === 'both', 'la ventana se mueve por su cabecera y se agranda por la esquina');
    ok(R.invM === 200 && R.miembroGet === 200 && JSON.stringify(R.miembroItems) === JSON.stringify([I.D1, I.D2, I.D3, I.D4, I.D5].sort()) && R.visEntra && R.visEntra.ok === true && R.visGet === 403 && R.visPut === 403 && [401, 403].includes(R.sinGet),
       'lo leido es para todos los miembros (uno con licencia lo recibe); un visitante no (403), ni quien no entro');
    const errs = (R.err || []).filter(e => !/favicon|net::ERR|Failed to load resource/.test(e));
    ok(errs.length === 0, 'sin errores de JavaScript' + (errs.length ? ': ' + JSON.stringify(errs).slice(0, 400) : ''));
  } else if (listo && tres) ok(false, 'la prueba en el navegador no devolvio resultados');
  pr.kill(); aps.close();
  try { fs.unlinkSync(envoltorio); } catch (e) {}
  try { fs.rmSync(datos, { recursive: true, force: true }); } catch (e) {}
  if (fallos) { console.log('\n== ' + fallos + ' FALLOS =='); process.exit(1); }
  console.log('\n== v1.392 EN ORDEN ==');
})();
