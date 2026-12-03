/*
 * BATERIA v1.385 — MODO INMERSIVO: LOS AMBIENTES DEL MODELO ("TRANSPORTAR AL AMBIENTE"), LA NORMA DIRESA AL ENTRAR A CADA
 * AMBIENTE, "EMPLAZAR MAPA CON MODELO MANUALMENTE" (2 PUNTOS) Y EL EQUIPAMIENTO / MOBILIARIO DEL PLANO VS EL MODELO.
 *
 * Lo que pidio Erick:
 *  - que reconozca los ambientes del modelo en un panel como el de Modelos / Planos, con "Transportar al ambiente";
 *  - ya que el mapa no siempre lo puede ubicar: al elegir el mapa, la opcion "Emplazar mapa con modelo manualmente", como
 *    lo hacemos en la ventana de planos ("Enlazar con 2 puntos");
 *  - cada vez que entre a un ambiente, que el asistente verifique si cumple la norma DIRESA (el Auditor PMA del visor):
 *    cumple o no y, si no, que le falta para cumplir;
 *  - que reconozca el equipamiento y mobiliario de los planos y, con el plano emplazado, que el asistente verifique si el
 *    del modelo corresponde al plano.
 *   1. El codigo.
 *   2. Unidad: la norma dicha para una persona, los codigos de equipo del plano, el cotejo plano-modelo; el servidor (puro).
 *   3. El servidor: guardar, ver y quitar el emplazamiento de un plano (quien puede y quien no).
 *   4. El visor REAL (app.js, el Auditor PMA con el oficio DIRESA de Sechura, modo-inmersivo.js, Modelos / Planos,
 *      planolink.js... tal cual) con el Autodesk de mentira (el edificio de dos niveles, sus ambientes con area y UPS/UPSS y
 *      su mobiliario con codigo de equipo) y un PLANO DE EQUIPAMIENTO de verdad hecho aqui con pdfkit (sin codigos de
 *      ambiente: no ubica solo), con su leyenda.
 */
const fs = require('fs'), cp = require('child_process'), os = require('os'), path = require('path'), http = require('http'), vm = require('vm');
const { VISOR_FALSO, threeMin, b64 } = require('./pruebas-datos/autodesk-de-mentira');
let fallos = 0;
const ok = (c, m) => { if (c) console.log('  OK  ' + m); else { console.log('FALLO ' + m); fallos++; } };
const leer = (f) => fs.readFileSync(f, 'utf8');
const cerca = (a, b, t) => typeof a === 'number' && typeof b === 'number' && Math.abs(a - b) <= t;
/** El texto de una funcion (declaracion) del codigo real. */
const fn = (src, n) => {
  let i = src.indexOf('\nfunction ' + n + '(');
  if (i < 0) i = src.indexOf('\nasync function ' + n + '(');
  if (i < 0) throw new Error('no esta ' + n);
  let j = src.indexOf('{', i), prof = 0;
  for (; j < src.length; j++) { if (src[j] === '{') prof++; else if (src[j] === '}' && --prof === 0) break; }
  return src.slice(i + 1, j + 1) + '\n';
};
/** La linea (o las lineas hasta el ;) de una constante del codigo real. */
const cst = (src, inicio) => {
  const i = src.indexOf('\n' + inicio); if (i < 0) throw new Error('no esta ' + inicio);
  let prof = 0, txt = '', k = i + 1;
  for (; k < src.length; k++) {
    const c = src[k];
    if (txt) { if (c === '\\') { k++; continue; } if (c === txt) txt = ''; continue; }
    if (c === "'" || c === '"' || c === '`') { txt = c; continue; }
    if (c === '/' && src[k + 1] === '/') { k = src.indexOf('\n', k) - 1; continue; }
    if (c === '{' || c === '(' || c === '[') prof++;
    else if (c === '}' || c === ')' || c === ']') prof--;
    else if (c === ';' && prof === 0) break;
  }
  return src.slice(i + 1, k + 1) + '\n';
};

/** Los planos de prueba (A3 apaisado, 1:100) del primer nivel del edificio de mentira. 1 m = 28.35 pt; del modelo (m, y al
 * norte) a la hoja: x = 120 + (x - 20) * K, y (desde abajo) = 140 + (y - 10) * K. */
const K = 28.3465;
function hoja(dibuja) {
  const PDFDocument = require('pdfkit');
  return new Promise((listo) => {
    const doc = new PDFDocument({ size: 'A3', layout: 'landscape', margin: 0 });
    const trozos = []; doc.on('data', (b) => trozos.push(b)); doc.on('end', () => listo(Buffer.concat(trozos)));
    const H = doc.page.height, X = (x) => 120 + (x - 20) * K, Y = (y) => H - (140 + (y - 10) * K);
    doc.lineWidth(3).strokeColor('#222');
    const linea = (x1, y1, x2, y2) => doc.moveTo(X(x1), Y(y1)).lineTo(X(x2), Y(y2)).stroke();
    linea(20, 10, 33, 10); linea(37, 10, 50, 10); linea(50, 10, 50, 30); linea(50, 30, 26.2, 30); linea(25, 30, 20, 30); linea(20, 30, 20, 10);
    doc.lineWidth(1.6); linea(26, 18, 34, 18); linea(36, 18, 49.8, 18); linea(42, 10.2, 42, 12); linea(42, 13, 42, 18);
    doc.lineWidth(0.8).rect(X(33), Y(14.6), 4 * K, 0.6 * K).stroke();   // el mostrador
    doc.fillColor('#222').font('Helvetica');
    const centro = (t, x, y, fs) => { doc.fontSize(fs || 8); const w = doc.widthOfString(t); doc.text(t, X(x) - w / 2, Y(y) - (fs || 8) / 2, { lineBreak: false }); };
    dibuja(doc, { X, Y, centro });
    doc.end();
  });
}
/** El general de arquitectura, con los codigos de ambiente 101, 102 y 103 (para el indice; aqui no se abre). */
const planoAR = () => hoja((doc, h) => { h.centro('101', 31.1, 14.1, 10); h.centro('102', 45.975, 14.1, 10); h.centro('103', 35, 23.975, 10); });
const planoEE = () => hoja((doc, h) => { for (const [t, x, y] of [['C-1', 26, 18], ['C-2', 38, 18]]) h.centro(t, x, y, 9); });
/**
 * El PLANO DE EQUIPAMIENTO del primer nivel: los nombres de los ambientes pero NO sus codigos (no ubica solo), cada pieza con
 * su codigo donde va y la LEYENDA fuera del edificio (codigo y, a su derecha, la descripcion; uno con todo en un texto).
 *   M-01 mostrador (35, 14.3), M-02 silla (33.9, 15.6), E-07 monitor (36.45, 14.6): donde estan en el modelo;
 *   M-05 reloj: rotulado en (30, 16.0), en el modelo esta en el muro (30, 17.98): DESPLAZADO unos 2 m;
 *   M-08 banca de espera en la sala de espera (45, 15): NO esta en el modelo;
 *   P-1 (puerta) y V-1 (ventana): no son equipamiento (sus familias no estan en el codigo de equipo del modelo).
 *   El panel informativo M-06 esta en el modelo pero no en el plano.
 */
const planoMD = () => hoja((doc, h) => {
  h.centro('HALL DE INGRESO', 26, 12, 9); h.centro('SALA DE ESPERA', 46, 16.8, 9); h.centro('CIRCULACION', 35, 24, 9);
  h.centro('M-01', 35, 14.3); h.centro('M-02', 33.9, 15.6); h.centro('E-07', 36.45, 14.6); h.centro('M-05', 30, 16.0); h.centro('M-08', 45, 15);
  h.centro('P-1', 35, 10.6); h.centro('V-1', 31.8, 17.6);
  doc.fontSize(9).text('LEYENDA DE EQUIPAMIENTO', h.X(51), h.Y(29), { lineBreak: false });
  [['M-01', 'MOSTRADOR DE ATENCION'], ['M-02', 'SILLA GIRATORIA'], ['E-07', 'MONITOR LED 24"'], ['M-05', 'RELOJ DE PARED']].forEach(([c, d], i) => {
    doc.fontSize(7).text(c, h.X(51), h.Y(28 - i * 0.8), { lineBreak: false }); doc.text(d, h.X(52.4), h.Y(28 - i * 0.8), { lineBreak: false });
  });
  doc.fontSize(7).text('M-08 BANCA DE ESPERA 3 CUERPOS', h.X(51), h.Y(28 - 4 * 0.8), { lineBreak: false });
  doc.lineWidth(1).rect(850, 700, 320, 120).stroke();
  doc.fontSize(13).text('Plano General de Equipamiento - Primer Nivel', 860, 712, { width: 300 });
  doc.fontSize(9).text('Escala 1:100', 860, 760, { lineBreak: false }).text('100017-CNSG001-131-01-DR-MD-000001', 860, 776, { lineBreak: false });
});

(async () => {
  console.log('--- 1. El codigo ---');
  const vi = leer('public/js/modo-inmersivo.js'), srv = leer('server.js'), html = leer('public/index.html');
  ok(/function viAmbAlterna\(abrir\)/.test(vi) && vi.includes('>Transportar al ambiente</button>') && /function viTransporta\(r\)/.test(vi) && /else if \(c === 'KeyB'\) viAmbAlterna\(\);/.test(vi) && /'viAmb'(, 'viDiag')?\]\) hazFlotante\(vi\$\(id\)\)/.test(vi),
     'el panel de AMBIENTES (B), como Modelos / Planos: por nivel y UPS/UPSS, con buscador y "Transportar al ambiente"; se mueve y se agranda');
  ok(/function viPuntoEnAmbiente\(r\)/.test(vi) && /if \(zf < c\.min\.z - 0\.6 \* m \|\| zf > c\.min\.z \+ 0\.3 \* m\) continue;/.test(vi) && /for \(const hh of \[0\.45, 0\.9, 1\.45\]\)/.test(vi),
     '   transportar: un sitio LIBRE dentro del ambiente, sobre su piso (no sobre un mueble), sin nada a 45 cm ni sobre la cabeza');
  ok(/ex = nrExigeDe\(r\);/.test(vi) && /finally \{ NR\.fuente = g\.fuente; NR\.proy = g\.proy; NR\.cat = g\.cat; \}/.test(vi) && /nrEvalua\(\{ area: d\.exige \}, d\.tiene, cat\)/.test(vi),
     'la NORMA de cada ambiente con el AUDITOR PMA del visor (nrExigeDe y nrEvalua de app.js): el oficio DIRESA del proyecto o la NTS 113; lo elegido en el auditor queda como estaba');
  ok(/if \(cambioAmb\) \{ if \(amb\) viAmbAlEntrar\(amb, inicio\);/.test(vi) && /const VI_AMB_ESPERA = 900;/.test(vi) && /function viAmbAnuncia\(\)/.test(vi) && /m²\. Para cumplir le faltan '/.test(vi),
     '   al ENTRAR a un ambiente el asistente dice si cumple y, si no, cuanto le falta (pasado un instante dentro, sin repetir ni cortarse)');
  ok(vi.includes("'⌖ Emplazar mapa con modelo manualmente'") && /const c = calculaCalib\(E\.p1, E\.P1, E\.p2, E\.P2\);/.test(vi) && /'\/planos\/' \+ encodeURIComponent\(M\.id\), \{ method: 'PUT'/.test(vi) && /em && em\.c\) viMapaAplicaCalib/.test(vi),
     '"EMPLAZAR MAPA CON MODELO MANUALMENTE" debajo del mapa: 2 puntos del plano y los mismos 2 del modelo (calculaCalib, como "Enlazar con 2 puntos"); queda en el servidor para el equipo');
  ok(/models\[mi\]\.getBulkProperties2\(ids\.slice\(a, a \+ 1500\)/.test(vi) && /const r = viEqCompara\(plano\.map/.test(vi) && /function viEqPinta\(ctx, M, w, h\)/.test(vi) && /M\.textos = \(tc\.items/.test(vi),
     'el EQUIPAMIENTO: los codigos rotulados en el plano (sus textos, con PDF.js) contra los del modelo (todas sus propiedades), uno a uno, marcados en el mapa');
  ok(/app\.get\('\/api\/inmersivo\/:project\/planos', requireAuth,/.test(srv) && /app\.put\('\/api\/inmersivo\/:project\/planos\/:item', requireAuth,/.test(srv) && /app\.delete\('\/api\/inmersivo\/:project\/planos\/:item', requireAuth,/.test(srv) && /guardaYRespalda\(RUTA_INMERSIVO_PLANOS\(\), d\)/.test(srv),
     'el servidor guarda los emplazamientos por proyecto y por plano (disco + respaldo en GitHub)');
  ok(/js\/modo-inmersivo\.js\?v=547/.test(html) && /js\/app\.js\?v=547/.test(html), 'token de cache 463');

  console.log('--- 2. Unidad ---');
  const V = require('./public/js/modo-inmersivo.js');
  ok(V.viAreaNum('13,50 m²') === 13.5 && V.viAreaNum(8.9) === 8.9 && V.viAreaNum('') === 0 && V.viAreaNum('n/a') === 0 && V.viAreaNum('-3') === 0, 'el area del ambiente como numero ("13,50 m²" -> 13.5; sin dato -> 0)');
  const dNo = { fuente: 'diresa', viaOficio: true, estado: 'no', exige: 9.4, tiene: 8.9, delta: -0.5, nota: '' };
  const dSi = { fuente: 'diresa', viaOficio: true, estado: 'cumple', exige: 26.45, tiene: 30.1, delta: 3.65 };
  ok(V.viDiresaTexto('102 · SALA DE ESPERA', dNo) === '«102 · SALA DE ESPERA» NO CUMPLE con el oficio DIRESA: tiene 8.90 m² y pide 9.40 m². Para cumplir le faltan 0.50 m².' && V.viDiresaCorto(dNo) === 'DIRESA: NO cumple (faltan 0.50 m²)',
     'lo que dice el asistente cuando NO CUMPLE: cuanto tiene, cuanto pide el oficio y cuanto le FALTA ("' + V.viDiresaCorto(dNo) + '" en el HUD)');
  ok(V.viDiresaTexto('201 · SALA DE REUNIONES', dSi) === '«201 · SALA DE REUNIONES» CUMPLE con el oficio DIRESA: tiene 30.10 m² y pide 26.45 m².' && V.viDiresaCorto(dSi) === 'DIRESA: cumple (+3.65 m²)', '   y cuando CUMPLE');
  ok(/le faltan 0\.50 m² \(observación del oficio: MODIFICAR ACCESO AL MODULO\)\.$/.test(V.viDiresaTexto('X', Object.assign({}, dNo, { nota: 'MODIFICAR ACCESO AL MODULO' }))), '   con la observacion del oficio, si la tiene');
  const dNts = { fuente: 'normativo', estado: 'no', exige: 13.5, tiene: 12.2, delta: -1.3 };
  ok(V.viDiresaTexto('Consultorio', dNts) === '«Consultorio» NO CUMPLE con la norma técnica NTS 113: tiene 12.20 m² y pide 13.50 m². Para cumplir le faltan 1.30 m².' && V.viDiresaCorto(dNts) === 'NTS 113: NO cumple (faltan 1.30 m²)' &&
     V.viDiresaFuente({ fuente: 'diresa', viaOficio: false }) === 'el PMA del contratista (no figura en el oficio DIRESA)',
     '   dice de donde sale lo que pide: el oficio DIRESA, el PMA del contratista (si el oficio no lo trae) o la NTS 113 (un proyecto sin oficio)');
  ok(V.viDiresaTexto('101 · HALL DE INGRESO', { fuente: 'diresa', estado: 'nd', exige: null, tiene: 170 }) === '«101 · HALL DE INGRESO» no figura en el oficio DIRESA ni en el PMA del contratista: no lo puedo verificar.' &&
     V.viDiresaTexto('X', { fuente: 'diresa', viaOficio: true, estado: 'nd', exige: 9.4, tiene: 0 }) === '«X»: el modelo no trae su área, así que no lo puedo verificar (el oficio DIRESA pide 9.40 m²).' && V.viDiresaCorto({ fuente: 'diresa', estado: 'nd' }) === 'DIRESA: sin dato',
     '   y sin inventar: si el ambiente no figura, o el modelo no trae su area, lo dice');
  ok(V.viEqNorm('m - 012') === 'M-12' && V.viEqNorm('D-12a') === 'D-12A' && V.viEqNorm('101') === '' && V.viEqNorm('A-237cex') === '' && V.viEqNorm('MESA') === '' &&
     JSON.stringify(V.viEqTokens('M-01 SILLA; d - 12a, A-237cex, 101, EM-104A')) === '["M-1","D-12A","EM-104A"]' && JSON.stringify(V.viEqTokensTxt('m - 012').map(x => x.txt)) === '["M-012"]',
     'los CODIGOS de equipo de un texto (M-01, D-12A, EM-104A; con guion), no los de ambiente (101, A-237cex); se comparan normalizados y se muestran como estan escritos');
  const T = [{ s: 'M-01', x: 100, y: 200, w: 14, h: 8 }, { s: 'M-01', x: 900, y: 600, w: 14, h: 7 }, { s: 'MOSTRADOR DE ATENCION', x: 920, y: 600.5, w: 80, h: 7 }, { s: 'M-08 BANCA DE ESPERA 3 CUERPOS', x: 900, y: 580, w: 110, h: 7 }, { s: 'Escala 1:100', x: 1, y: 1, w: 40, h: 9 }];
  const Et = V.viEqEtiquetas(T), Ds = V.viEqLeyenda(T, Et.slice(1));
  ok(Et.length === 3 && Et[0].cod === 'M-1' && Et[0].ver === 'M-01' && Et[0].x === 107 && Et[0].y === 204 && Et[0].solo === true && Et[2].solo === false && Ds.get('M-1') === 'MOSTRADOR DE ATENCION' && Ds.get('M-8') === 'BANCA DE ESPERA 3 CUERPOS',
     'los rotulos del plano con codigo (con su centro) y la LEYENDA: lo escrito a la derecha del codigo, en su linea, o en el mismo texto, es su descripcion');
  const pl = [{ cod: 'M-1', x: 0, y: 0 }, { cod: 'M-1', x: 10, y: 0 }, { cod: 'M-5', x: 20, y: 0 }, { cod: 'M-8', x: 30, y: 0 }];
  const mo = [{ cod: 'M-1', x: 9.5, y: 0 }, { cod: 'M-1', x: 0.4, y: 0.3 }, { cod: 'M-5', x: 22, y: 0 }, { cod: 'M-6', x: 40, y: 0 }, { cod: 'M-1', x: 100, y: 0 }];
  const Cm = V.viEqCompara(pl, mo, 1.5, 6), par = (p) => Cm.pares.find(x => x.p === p) || {};
  ok(Cm.pares.length === 3 && par(pl[0]).m === mo[1] && par(pl[1]).m === mo[0] && par(pl[2]).estado === 'desplazado' && Cm.pares.filter(x => x.estado === 'ok').length === 2 && Cm.faltan.length === 1 && Cm.faltan[0] === pl[3] && Cm.sobran.length === 2,
     'el COTEJO: cada rotulo con el elemento de su mismo codigo mas cercano (dos M-01, cada uno con el suyo): en su sitio hasta 1,5 m, desplazado hasta 6 m; lo demas falta en el modelo o sobra');
  const Rr = { param: 'Código de equipo', items: [{ ver: 'M-01', cod: 'M-1', estado: 'ok', desc: 'MOSTRADOR' }, { ver: 'M-05', cod: 'M-5', estado: 'desplazado', d: 1.94, desc: 'RELOJ DE PARED' }, { ver: 'M-08', cod: 'M-8', estado: 'falta', desc: 'BANCA' }, { ver: 'M-06', cod: 'M-6', estado: 'sobra', nombre: 'Panel informativo' }] };
  ok(V.viEqResumenTexto(Rr, 'Equipamiento N1') === 'Revisé el equipamiento de «Equipamiento N1»: el plano rotula 3 equipo(s) y mobiliario (en el modelo, su código está en «Código de equipo»): 1 en su sitio, 1 desplazado (M-05 RELOJ DE PARED, a 1.9 m), 1 falta en el modelo (M-08 BANCA) y 1 del modelo no figura en el plano (M-06 Panel informativo). Los marqué en el mapa.',
     '   y el resumen que dice el asistente');
  const ctxS = { Object, Math, String, JSON, isFinite };
  vm.createContext(ctxS);
  vm.runInContext(cst(srv, 'const claveEmplaza = ') + fn(srv, 'emplazaLimpio') + 'this.F = { claveEmplaza, emplazaLimpio };', ctxS);
  const F = ctxS.F, C0 = { s: 0.035, cos: 1, sen: 0, tx: 15.77, ty: 5.06, ang: 0 };
  ok(JSON.stringify(F.emplazaLimpio({ c: C0, escala: 99.6, sep: 27.46, nombre: ' Plano\n MD ', raro: 1 })) === JSON.stringify({ c: C0, metodo: 'dos-puntos', escala: 100, sep: 27.5, nombre: 'Plano  MD' }),
     'servidor: del emplazamiento solo se guarda la semejanza plano-modelo, la escala, la separacion de los puntos y el nombre del plano');
  ok(F.emplazaLimpio({ c: Object.assign({}, C0, { s: 0 }) }) === null && F.emplazaLimpio({ c: Object.assign({}, C0, { cos: 0.5 }) }) === null && F.emplazaLimpio({ c: Object.assign({}, C0, { tx: NaN }) }) === null &&
     F.emplazaLimpio({ c: Object.assign({}, C0, { ty: '5' }) }) === null && F.emplazaLimpio({}) === null && F.emplazaLimpio(null) === null && F.claveEmplaza('__proto__') === '' && F.claveEmplaza('x'.repeat(301)) === '' && F.claveEmplaza(' urn:a ') === 'urn:a',
     '   uno imposible (escala 0, giro no unitario, numeros que no lo son) no se guarda; ni una clave rara (__proto__)');

  console.log('--- 3. El servidor ---');
  const VFED = 'urn:adsk.wipprod:fs.file:vf.ITEMFED?version=7', IFED = 'urn:adsk.wipprod:dm.lineage:ITEMFED';
  const aps = http.createServer((req, res) => {
    req.resume(); req.on('end', () => {
      const u = decodeURIComponent(req.url.split('?')[0]);
      const j = (x, c) => { res.writeHead(c || 200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(x)); };
      if (u === '/project/v1/hubs') return j({ data: [{ type: 'hubs', id: 'b.h1', attributes: { name: 'GHEMET' } }], links: {} });
      if (u === '/project/v1/hubs/b.h1/projects') return j({ data: [{ type: 'projects', id: 'b.p1', attributes: { name: '100017-E.S. SECHURA' } }], links: {} });
      j({ errors: [{ detail: 'no existe en el APS de mentira' }] }, 404);
    });
  });
  await new Promise(r => aps.listen(0, '127.0.0.1', r));
  const datos = fs.mkdtempSync(path.join(os.tmpdir(), 'v386-')), puerto = 40800 + Math.floor(Math.random() * 90);
  const env = Object.assign({}, process.env, { PORT: String(puerto), DATOS_DIR: datos, HORA_CIERRE: '24', HORA_APERTURA: '0', ADMIN_USER: 'admin', ADMIN_PASS: 'clave-de-prueba', APS_API_BASE: 'http://127.0.0.1:' + aps.address().port, PRUEBA_SESION: '1',
    VISOR_MAESTRO: 'MIEMBRO:ClaveMiembro123', VISITANTE_USUARIO: 'visita.prueba', VISITANTE_CLAVE: 'ClaveVisita123' });
  delete env.GH_TOKEN; delete env.GH_REPO;
  const envoltorio = path.join(process.cwd(), '_srv-prueba-v386.js');
  fs.writeFileSync(envoltorio, leer('server.js').replace("const API_BASE = 'https://developer.api.autodesk.com';", "const API_BASE = process.env.APS_API_BASE || 'https://developer.api.autodesk.com';"));
  const pr = cp.spawn(process.execPath, [envoltorio], { env, cwd: process.cwd() }); let log = ''; pr.stdout.on('data', t => { log += t; }); pr.stderr.on('data', t => { log += t; });
  const jarras = { A: '', B: '', V: '', N: '' };
  const pide = (m, rt, cuerpo, quien) => new Promise((res) => {
    const b = cuerpo == null ? null : Buffer.from(JSON.stringify(cuerpo)), q0 = quien || 'A';
    const q = http.request({ host: '127.0.0.1', port: puerto, path: rt, method: m, timeout: 20000, agent: false, headers: Object.assign({ Accept: 'application/json' }, jarras[q0] ? { Cookie: jarras[q0] } : {}, b ? { 'Content-Type': 'application/json', 'Content-Length': b.length } : {}) }, (x) => {
      const trozos = []; x.on('data', c => trozos.push(c)); x.on('end', () => { const buf = Buffer.concat(trozos), sc = x.headers['set-cookie']; if (sc && sc.length && q0 !== 'N') jarras[q0] = sc.map(c => c.split(';')[0]).join('; '); let j = null; try { j = JSON.parse(buf.toString('utf8')); } catch (e) {} res({ s: x.statusCode, j }); });
    });
    q.on('error', () => res({ s: 0 })); if (b) q.write(b); q.end();
  });
  let listo = false; for (let i = 0; i < 60 && !listo; i++) { await new Promise(r => setTimeout(r, 500)); listo = (await pide('GET', '/acceso', null, 'N')).s === 200; }
  ok(listo, 'el servidor arranca'); if (!listo) console.log(log.slice(-1500));
  if (listo) {
    await pide('POST', '/api/acceso/admin', { usuario: 'admin', clave: 'clave-de-prueba' }, 'A');   // A: el administrador (Erick)
    await pide('POST', '/api/__prueba/sesion-autodesk', { token: 'tk-prueba', nombre: 'Erick', portal: true }, 'A');
    await pide('POST', '/api/acceso/entrar', { codigo: 'MIEMBRO', clave: 'ClaveMiembro123' }, 'B');   // B: otra persona del equipo
    await pide('POST', '/api/__prueba/sesion-autodesk', { token: 'tk-b', nombre: 'Ana Ruiz' }, 'B');
    await pide('POST', '/api/acceso/entrar', { codigo: 'visita.prueba', clave: 'ClaveVisita123', tipo: 'visitante' }, 'V');   // V: un visitante
    await pide('POST', '/api/__prueba/sesion-autodesk', { token: 'tk-v', nombre: 'Visitante' }, 'V');
    const it = 'urn:adsk.wipprod:dm.lineage:PLANO-X', ruta = '/api/inmersivo/b.p1/planos/' + encodeURIComponent(it);
    const C1 = { s: 0.0352777, cos: 1, sen: 0, tx: 15.7666, ty: 5.0611, ang: 0 };
    const g0 = await pide('GET', '/api/inmersivo/b.p1/planos', null, 'A');
    const p0 = await pide('PUT', ruta, { c: C1, escala: 100.2, sep: 27.46, nombre: '  Plano de prueba ', otro: 'x' }, 'A');
    const e0 = (p0.j || {}).emplazado || {};
    ok(g0.s === 200 && JSON.stringify(g0.j) === '{"emplazados":{}}' && p0.s === 200 && e0.por === 'Erick' && e0.escala === 100 && e0.sep === 27.5 && e0.nombre === 'Plano de prueba' && e0.otro === undefined && e0.metodo === 'dos-puntos' && e0.cuando > 0,
       'Erick emplaza un plano: queda guardado con quien y cuando (' + JSON.stringify(e0).slice(0, 160) + ')');
    const gB = await pide('GET', '/api/inmersivo/b.p1/planos', null, 'B');
    ok(gB.s === 200 && ((gB.j || {}).emplazados || {})[it] && gB.j.emplazados[it].c.s === C1.s, '   Ana (del equipo) lo ve: el emplazamiento queda para todos');
    const malS = await pide('PUT', ruta, { c: Object.assign({}, C1, { s: 0 }) }, 'A'), malG = await pide('PUT', ruta, { c: Object.assign({}, C1, { cos: 0.5 }) }, 'A'), malN = await pide('PUT', ruta, { c: { s: 1 } }, 'A');
    const proto = await pide('PUT', '/api/inmersivo/b.p1/planos/__proto__', { c: C1 }, 'A'), visita = await pide('PUT', ruta, { c: C1 }, 'V'), nadie = await pide('GET', '/api/inmersivo/b.p1/planos', null, 'N');
    ok(malS.s === 400 && malG.s === 400 && malN.s === 400 && proto.s === 400, 'uno imposible no se guarda (escala 0, giro no unitario, incompleto, clave __proto__: ' + [malS.s, malG.s, malN.s, proto.s].join(', ') + ')');
    ok(visita.s === 403 && nadie.s === 401, '   un VISITANTE no puede emplazar; sin sesion, nada (' + visita.s + ', ' + nadie.s + ')');
    let disco = {}; try { disco = JSON.parse(fs.readFileSync(path.join(datos, 'inmersivo-planos.json'), 'utf8')); } catch (e) {}
    const dB = await pide('DELETE', ruta, null, 'B'), g1 = await pide('GET', '/api/inmersivo/b.p1/planos', null, 'A'), ent = await pide('GET', '/api/inmersivo/b.p1', null, 'A');
    ok(disco['b.p1'] && disco['b.p1'][it] && disco['b.p1'][it].c.tx === C1.tx && dB.s === 200 && (dB.j || {}).habia === true && JSON.stringify(g1.j) === '{"emplazados":{}}',
       '   en el disco del servidor (inmersivo-planos.json, con respaldo); alguien del equipo lo puede quitar');
    ok(ent.s === 200 && ent.j && typeof ent.j.entradas === 'object', '   (la entrada fijada del recorrido, de la v1.380, sigue igual)');
  }

  console.log('--- 4. El visor REAL ---');
  const tres = threeMin();
  if (!tres) { console.log('FALTA three.js r71 para la biblioteca de mentira (sin red a npm)'); fallos++; }
  let R = null;
  const SALIDA = process.env.V386_CAPTURAS || (fs.existsSync('/mnt/user-data/outputs') ? '/mnt/user-data/outputs' : '');
  if (listo && tres) {
    const libRuta = path.join(datos, 'viewer3D.min.js'); fs.writeFileSync(libRuta, tres + '\n;\n' + VISOR_FALSO);
    fs.writeFileSync(path.join(datos, 'plano-ar.pdf'), await planoAR());
    fs.writeFileSync(path.join(datos, 'plano-ee.pdf'), await planoEE());
    fs.writeFileSync(path.join(datos, 'plano-md.pdf'), await planoMD());
    const sesion = JSON.stringify({ project: '100017-E.S. SECHURA', docs: [{ id: IFED, name: '100017-CNSG001-131-ZZ-MD-BM-100001.nwd', urn: b64(VFED), project: '100017-E.S. SECHURA', proj: 'b.p1' }],
      nav: { hub: 'b.h1', project: 'b.p1', projectName: '100017-E.S. SECHURA' } });
    const conf = { B: 'http://127.0.0.1:' + puerto, LIB: libRuta, SES: sesion, TRABAJADOR: path.join(process.cwd(), 'public', 'vendor', 'pdf.worker.min.js'), CAP: SALIDA,
      AR: path.join(datos, 'plano-ar.pdf'), EE: path.join(datos, 'plano-ee.pdf'), MD: path.join(datos, 'plano-md.pdf') };
    fs.writeFileSync(path.join(datos, 'conf.json'), JSON.stringify(conf));
    fs.writeFileSync(path.join(datos, 'v.py'), String.raw`from playwright.sync_api import sync_playwright
import json,sys,time,base64,struct
from urllib.parse import urlparse, parse_qs
C=json.load(open(sys.argv[1])); B=C["B"]; LIB=open(C["LIB"]).read(); CAP=C.get("CAP") or ""
PDF_AR=open(C["AR"],"rb").read(); PDF_EE=open(C["EE"],"rb").read(); PDF_MD=open(C["MD"],"rb").read()
R={"err":[],"consola":[]}
def espera(pg, js, ms):
  t0=time.time()
  while time.time()-t0 < ms/1000.0:
    try:
      if pg.evaluate(js): return round(time.time()-t0, 2)
    except Exception: pass
    pg.wait_for_timeout(100)
  return None
def foto(pg, nombre):
  if CAP:
    try: pg.screenshot(path=CAP+"/"+nombre)
    except Exception as x: R["err"].append("foto: "+str(x)[:120])
def limpia(pg):
  pg.evaluate("() => { const a = document.querySelector('#viHud .vi-aviso'); if (a) a.textContent = ''; }")
U="urn:adsk.wipprod:dm.lineage:"
FILAS=[{"id":U+"PLANO-AR-1","name":"100017-CNSG001-131-01-DR-AR-000001.pdf","desc":"275. Planta General Del Primer Nivel - Sechura","ruta":"02_SHARED/02.04_RIBA 4/02.04.02_AR/02.04.02.02_DR","vers":3,"mod":"2026-09-01","ext":"pdf"},
 {"id":U+"PLANO-EE-1","name":"100017-CNSG001-131-01-DR-EE-000101.pdf","desc":"Planta General de Estructuras del Primer Nivel","ruta":"02_SHARED/02.04_RIBA 4/02.04.03_EE","vers":1,"mod":"2026-09-01","ext":"pdf"},
 {"id":U+"PLANO-MD-1","name":"100017-CNSG001-131-01-DR-MD-000001.pdf","desc":"Plano General de Equipamiento - Primer Nivel","ruta":"02_SHARED/02.04_RIBA 4/02.04.09_MD","vers":1,"mod":"2026-09-01","ext":"pdf"},
 {"id":U+"PLANO-AR-10","name":"100017-CNSG001-131-02-DR-AR-000010.pdf","desc":"280. Planta General Del Segundo Nivel - Sechura","ruta":"02_SHARED/02.04_RIBA 4/02.04.02_AR","vers":1,"mod":"2026-09-01","ext":"pdf"}]
muestras=b"\x00\x00"*800
WAV=base64.b64encode(b"RIFF"+struct.pack("<I",36+len(muestras))+b"WAVEfmt "+struct.pack("<IHHIIHH",16,1,1,8000,16000,2,16)+b"data"+struct.pack("<I",len(muestras))+muestras).decode()
HABLA=[]; ARCHIVO={}
def indice(rt): rt.fulfill(status=200, content_type="application/json", body=json.dumps({"hay":True,"filas":FILAS,"cuando":int(time.time()*1000),"carpetas":120,"motor":"servidor","completo":True,"noLeidas":0}))
def archivo(rt):
  q=parse_qs(urlparse(rt.request.url).query); item=(q.get("item") or [""])[0]
  ARCHIVO[item]=ARCHIVO.get(item,0)+1
  b = PDF_EE if "PLANO-EE" in item else (PDF_MD if "PLANO-MD" in item else PDF_AR)
  rt.fulfill(status=200, content_type="application/pdf", headers={"Content-Length": str(len(b))}, body=b)
def habla(rt):
  try: HABLA.append(json.loads(rt.request.post_data or "{}").get("texto",""))
  except Exception: pass
  rt.fulfill(status=200, content_type="application/json", body=json.dumps({"audio": WAV, "mime":"audio/wav"}))
DICHOS="() => (__inmersivo.INM.dichos || []).slice()"
# (como si llegara caminando: el piso se vuelve a leer, y con el el nivel)
LLEVA=r"""(p) => { const V = __inmersivo.INM, e = V.e; e.x = p[0]; e.y = p[1]; e.z = p[2]; e.yaw = p[3]; e.pitch = p[4] || 0; e.vz = 0; e.posado = undefined; e.suelo = false; e.zSalto = p[2]; return true; }"""
# mirar un punto del modelo desde otro (los pies sobre el piso, a 0,15): asi el punto queda en la pantalla para hacerle clic
MIRA=r"""(a) => { const V = __inmersivo.INM, e = V.e, [x, y, tx, ty, tz] = a; e.x = x; e.y = y; e.z = 0.15; e.vz = 0; e.suelo = true; e.posado = undefined; const oz = e.z + V.ojos; e.yaw = Math.atan2(ty - y, tx - x); e.pitch = Math.atan2(tz - oz, Math.hypot(tx - x, ty - y)); return true; }"""
ENPANT=r"""(a) => { const p = viewer.worldToClient(new THREE.Vector3(a[0], a[1], a[2])), r = viewer.impl.canvas.getBoundingClientRect(); return [r.left + p.x, r.top + p.y]; }"""
# donde esta en la pantalla un punto del modelo dibujado en el plano (la hoja: 1:100 desde (20, 10) -> (120, 140) pt)
ENPLANO=r"""(a) => { const M = __inmersivo.INM.mapa, cv = document.querySelector('#viMapa .vi-mapa-lienzo'), r = cv.getBoundingClientRect(), K = 28.3465; const v = M.vp.convertToViewportPoint(120 + (a[0] - 20) * K, 140 + (a[1] - 10) * K); return [r.left + r.width / 2 + (v[0] - M.cx) * M.z, r.top + r.height / 2 + (v[1] - M.cy) * M.z]; }"""
TRANSPORTA=r"""(n) => { const r = __inmersivo.viAmbientes().map(a => a.r).find(x => x.num === n); return !!r && __inmersivo.viTransporta(r); }"""
PANEL=r"""() => { const w = document.getElementById('viAmb'), r = w.getBoundingClientRect(), T = (x) => (x && x.innerText || '').replace(/\s+/g, ' ').trim();
  return { vis: !w.classList.contains('hidden'), cab: T(w.querySelector('.vi-va-cab')), sub: T(w.querySelector('.vi-va-sub')), chips: [...w.querySelectorAll('[data-va-nivel]')].map(b => T(b) + (b.classList.contains('on') ? '*' : '')),
    upss: [...w.querySelectorAll('[data-va-upss]')].map(b => T(b) + (b.classList.contains('on') ? '*' : '')), busca: !!w.querySelector('.vi-va-busca'),
    filas: [...w.querySelectorAll('.vi-va-fila')].map(f => ({ k: f.getAttribute('data-va-sel'), num: T(f.querySelector('.vi-va-num')), nom: T(f.querySelector('.vi-va-nom')), area: T(f.querySelector('.vi-va-area')), dir: T(f.querySelector('.vi-va-dir')), cls: f.querySelector('.vi-va-dir').className,
      eq: T(f.querySelector('.vi-va-eq')), aqui: !!f.querySelector('.vi-va-aqui'), ir: T(f.querySelector('[data-va-ir]')), on: f.classList.contains('on'), det: T(f.querySelector('.vi-va-det')) })),
    tit: [...w.querySelectorAll('.vi-va-tit')].map(T), pie: T(w.querySelector('.vi-va-pie')), rect: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)], flotante: w.dataset.flotante || '', resize: getComputedStyle(w).resize,
    mp: !!document.getElementById('mpVentana') && !document.getElementById('mpVentana').classList.contains('hidden'), panel: __inmersivo.INM.panel, lock: !!document.pointerLockElement, menu: __inmersivo.INM.menu }; }"""
SITIO=r"""() => { const V = __inmersivo.INM, e = V.e, h = document.getElementById('viHud');
  return { x: +e.x.toFixed(3), y: +e.y.toFixed(3), z: +e.z.toFixed(3), yaw: +e.yaw.toFixed(4), amb: V.amb && V.amb.label, nivel: h.querySelector('.vi-nivel').innerText, hudAmb: h.querySelector('.vi-amb').innerText, dir: h.querySelector('.vi-dir').innerText, cls: h.querySelector('.vi-dir').className,
    rotulo: h.querySelector('.vi-rot-t').innerText, panelVis: !document.getElementById('viAmb').classList.contains('hidden'), panel: V.panel, lock: !!document.pointerLockElement, fundido: window.__fundido, globo: document.querySelector('#viCompa .vi-compa-dice').innerText }; }"""
MAPA=r"""() => { const M = __inmersivo.INM.mapa, el = document.getElementById('viMapa'), b = el.querySelector('.vi-ma-empl'), q = el.querySelector('.vi-ma-eq'), V = __inmersivo.INM;
  return M ? { id: M.id, estado: M.estado, calib: !!M.calib, info: M.calibInfo, motivo: M.motivo, grande: !!M.grande, boton: b.innerText, bVis: !b.classList.contains('hidden') && !b.closest('.vi-mapa-acc').classList.contains('hidden'),
    llama: b.classList.contains('llama'), cancela: b.classList.contains('cancela'), eqVis: !q.classList.contains('hidden'), eqOn: q.classList.contains('on'), ley: el.querySelector('.vi-ma-ley').innerText, pie: el.querySelector('.vi-mapa-pie').innerText,
    emplazando: el.classList.contains('emplazando'), paso: V.empl ? V.empl.paso : 0, panel: V.panel, lock: !!document.pointerLockElement, clic: document.querySelector('#viHud .vi-clic').innerText,
    globo: document.querySelector('#viCompa .vi-compa-dice').innerText, dicho: (V.dichos || []).slice(-1)[0] || '', equipa: M.equipa ? M.equipa.estado : '', pal: !!V.pal, menu: V.menu } : null; }"""
# donde el mapa pone al personaje parado en el centro de cada ambiente (mirando al norte) vs donde esta ese punto en el plano (en metros)
YO=r"""() => { const V = __inmersivo, e = V.INM.e, g = { x: e.x, y: e.y, yaw: e.yaw }, M = V.INM.mapa, K = 28.3465, out = [];
  for (const [x, y] of [[31.1, 14.1], [45.975, 14.1], [35, 23.975]]) { e.x = x; e.y = y; e.yaw = Math.PI / 2; const a = V.viMapaJugador(), v = M.vp.convertToViewportPoint(120 + (x - 20) * K, 140 + (y - 10) * K); out.push(a ? [Math.hypot(a.x - v[0], a.y - v[1]) / M.pxm, a.ang] : null); }
  e.x = g.x; e.y = g.y; e.yaw = g.yaw; return out; }"""
# el color del mapa donde va la marca de cada pieza (3 x 3 pixeles alrededor de su centro)
PIX=r"""() => { const M = __inmersivo.INM.mapa, cv = document.querySelector('#viMapa .vi-mapa-lienzo'), w = cv.clientWidth, h = cv.clientHeight, dpr = cv.width / w, ctx = cv.getContext('2d'), z = M.z;
  return M.equipa.items.map(it => { const v = M.vp.convertToViewportPoint(it.pdf.x, it.pdf.y), x = w / 2 + (v[0] - M.cx) * z, y = h / 2 + (v[1] - M.cy) * z; if (x < 3 || y < 3 || x > w - 3 || y > h - 3) return [it.ver, it.estado, null];
    const d = ctx.getImageData(Math.round(x * dpr) - 1, Math.round(y * dpr) - 1, 3, 3).data, px = []; for (let i = 0; i < d.length; i += 4) px.push([d[i], d[i + 1], d[i + 2]]); return [it.ver, it.estado, px]; }); }"""
NR0="() => ({ fuente: NR.fuente, proy: NR.proy, cat: NR.cat })"
with sync_playwright() as p:
  b=p.chromium.launch(); ctx=b.new_context(viewport={"width":1280,"height":720})
  ctx.add_init_script("window.__visorFalsoOpciones = { edificio: true, mobiliario: true, progresivo: true, proyecta: true, pma: true, equipos: true };")
  ctx.route("**/lmv/**", lambda rt: rt.fulfill(status=200, content_type=("text/css" if rt.request.url.endswith(".css") else "application/javascript"), body=("" if rt.request.url.endswith(".css") else LIB)))
  TRAB=open(C["TRABAJADOR"]).read()
  ctx.route("https://cdnjs.cloudflare.com/**", lambda rt: rt.fulfill(status=200, content_type="application/javascript", body=(TRAB if rt.request.url.endswith("/pdf.js/3.11.174/pdf.worker.min.js") else "/* sin red */")))
  ctx.route("**/api/indice/b.p1", indice)
  ctx.route("**/api/contenido/**", lambda rt: rt.fulfill(status=200, content_type="application/json", body='{"fichas":{}}'))
  ctx.route("**/api/archivo?**", archivo)
  ctx.route("**/api/habla", habla)
  ctx.request.post(B+"/api/acceso/admin", data={"usuario":"admin","clave":"clave-de-prueba"})
  ctx.request.post(B+"/api/__prueba/sesion-autodesk", data={"token":"tk-prueba","nombre":"Erick","portal":True})
  pg=ctx.new_page()
  pg.on("pageerror", lambda x: R["err"].append(str(x)[:300]))
  pg.on("dialog", lambda d: d.accept())
  pg.on("console", lambda m: R["consola"].append(m.text[:200]) if m.type in ("error","warning") else None)
  def abre():
    pg.goto(B+"/acceso"); pg.evaluate("s => localStorage.setItem('visor_session', s)", C["SES"])
    pg.goto(B+"/?entrar=1&interfaz=nueva")
    return espera(pg, "() => typeof props !== 'undefined' && props.byParam && props.byParam.get(CANON_PREFIX + 'Nivel') && !indiceEnMarcha && models.length > 0 && typeof allRooms !== 'undefined' && allRooms.length >= 4", 90000)
  R["tIndice"]=abre()
  if R["tIndice"] is not None:
   try:
    pg.wait_for_timeout(2500)
    pg.evaluate("() => { localStorage.setItem('visor-inmersivo-graficos', JSON.stringify({ modo: 'bueno', det: {} })); ['visor-inmersivo-pregunta-planos', 'visor-inmersivo-voz', 'vbim.asis.voz', 'visor-inmersivo-diresa'].forEach(k => localStorage.removeItem(k)); }")
    R["salasApp"]=pg.evaluate("() => allRooms.map(r => [r.num, r.name, r.level, r.area, r.subdep]).sort()")
    R["nr0"]=pg.evaluate(NR0)
    pg.click("#btnInmersivo")
    R["tJuego"]=espera(pg, "() => __inmersivo.INM.fase === 'juego'", 30000)
    pg.wait_for_timeout(600)
    R["inicio"]=pg.evaluate("() => { const V = __inmersivo.INM; return { amb: V.amb && V.amb.label, dir: document.querySelector('#viHud .vi-dir').innerText, callado: !!(V.ambDir && V.ambDir.dicho) }; }")
    espera(pg, "() => __inmersivo.INM.planos && __inmersivo.INM.planos.anunciado", 25000)
    pg.wait_for_timeout(900)
    R["dichosInicio"]=pg.evaluate(DICHOS)
    # ---------------- a) B: el panel de AMBIENTES (con el panel de planos abierto: se cierra) ----------------
    pg.keyboard.press("b"); pg.wait_for_timeout(600)
    R["panel"]=pg.evaluate(PANEL)
    limpia(pg); foto(pg, "v1.385-ambientes.png")
    pg.fill('#viAmb .vi-va-busca', 'espera'); pg.wait_for_timeout(300)
    R["busca"]=pg.evaluate(PANEL)
    pg.fill('#viAmb .vi-va-busca', ''); pg.wait_for_timeout(300)
    pg.click('#viAmb [data-va-upss="UPSS FARMACIA"]'); pg.wait_for_timeout(300)
    R["upss"]=pg.evaluate(PANEL)
    pg.click('#viAmb [data-va-upss=""]'); pg.wait_for_timeout(300)
    k102=pg.evaluate("() => { const f = [...document.querySelectorAll('#viAmb .vi-va-fila')].find(x => x.querySelector('.vi-va-num').innerText === '102'); return f ? f.getAttribute('data-va-sel') : ''; }")
    pg.click('#viAmb .vi-va-fila[data-va-sel="'+k102+'"] .vi-va-nom'); pg.wait_for_timeout(300)
    R["detalle"]=pg.evaluate(PANEL)
    # ---------------- b) "Transportar al ambiente": la sala de espera (NO cumple) ----------------
    pg.evaluate("() => { window.__fundido = 0; const f = document.querySelector('#viHud .vi-fundido'); new MutationObserver(() => { if (f.classList.contains('on')) window.__fundido++; }).observe(f, { attributes: true, attributeFilter: ['class'] }); }")
    nh=len(HABLA); nd=len(pg.evaluate(DICHOS))
    pg.click('#viAmb [data-va-ir="'+k102+'"]')
    R["tLlega102"]=espera(pg, "() => __inmersivo.INM.amb && __inmersivo.INM.amb.num === '102'", 8000)
    R["tDice102"]=espera(pg, "() => (__inmersivo.INM.dichos || []).some(t => t.indexOf('SALA DE ESPERA» NO CUMPLE') >= 0)", 10000)
    pg.wait_for_timeout(300)
    R["sala"]=pg.evaluate(SITIO); R["sala"]["dichos"]=pg.evaluate(DICHOS)[nd:]; R["sala"]["habla"]=HABLA[nh:]
    limpia(pg); foto(pg, "v1.385-transportado-diresa.png")
    # ---------------- c) al segundo nivel: la sala de reuniones (CUMPLE) ----------------
    pg.keyboard.press("b"); pg.wait_for_timeout(500)
    pg.click('#viAmb [data-va-nivel="Segundo Nivel"]'); pg.wait_for_timeout(300)
    R["panel2"]=pg.evaluate(PANEL)
    k201=pg.evaluate("() => { const f = [...document.querySelectorAll('#viAmb .vi-va-fila')].find(x => x.querySelector('.vi-va-num').innerText === '201'); return f ? f.getAttribute('data-va-sel') : ''; }")
    nd=len(pg.evaluate(DICHOS))
    pg.click('#viAmb [data-va-ir="'+k201+'"]')
    R["tLlega201"]=espera(pg, "() => __inmersivo.INM.amb && __inmersivo.INM.amb.num === '201'", 8000)
    R["tDice201"]=espera(pg, "() => (__inmersivo.INM.dichos || []).some(t => t.indexOf('SALA DE REUNIONES» CUMPLE') >= 0)", 10000)
    pg.wait_for_timeout(300)
    R["reuniones"]=pg.evaluate(SITIO); R["reuniones"]["dichos"]=pg.evaluate(DICHOS)[nd:]
    # ---------------- d) caminando: el hall (se dice), el pasillo (sin requisito: silencio) y la sala otra vez (no repite) ----------------
    nd=len(pg.evaluate(DICHOS))
    pg.evaluate(LLEVA, [30, 14, 0.15, 1.5707963])
    R["tDice101"]=espera(pg, "() => (__inmersivo.INM.dichos || []).some(t => t.indexOf('HALL DE INGRESO» no figura') >= 0)", 15000)
    R["hall"]=pg.evaluate(SITIO)
    pg.evaluate(LLEVA, [35, 24, 0.15, 1.5707963]); pg.wait_for_timeout(600)
    R["pasillo"]=pg.evaluate(SITIO)
    pg.wait_for_timeout(2600)
    pg.evaluate(LLEVA, [46, 14, 0.15, 1.5707963]); pg.wait_for_timeout(3000)
    R["camina"]=pg.evaluate(SITIO); R["camina"]["dichos"]=pg.evaluate(DICHOS)[nd:]
    # ---------------- e) Pausa: "Verificar la norma (DIRESA) al entrar: no" ----------------
    pg.evaluate("() => __inmersivo.viMenu(true)"); pg.wait_for_timeout(300)
    pg.click('#viMenu button[data-vi="diresa"]'); pg.wait_for_timeout(250)
    R["menuDiresa"]=pg.evaluate("() => ({ clave: localStorage.getItem('visor-inmersivo-diresa'), botones: [...document.querySelectorAll('#viMenu .vi-menu-cuerpo > button')].map(b => b.innerText) })")
    pg.click('#viMenu button[data-vi="seguir"]'); pg.wait_for_timeout(400)
    nd=len(pg.evaluate(DICHOS)); nh=len(HABLA)
    pg.evaluate(TRANSPORTA, "201")
    R["tLlegaOff"]=espera(pg, "() => __inmersivo.INM.amb && __inmersivo.INM.amb.num === '201'", 8000)
    pg.wait_for_timeout(2600)
    R["off"]=pg.evaluate(SITIO); R["off"]["dichos"]=pg.evaluate(DICHOS)[nd:]; R["off"]["habla"]=len(HABLA)-nh
    pg.evaluate("() => __inmersivo.viMenu(true)"); pg.wait_for_timeout(300)
    pg.click('#viMenu button[data-vi="diresa"]'); pg.wait_for_timeout(250)
    R["menuDiresa2"]=pg.evaluate("() => ({ clave: localStorage.getItem('visor-inmersivo-diresa'), botones: [...document.querySelectorAll('#viMenu .vi-menu-cuerpo > button')].map(b => b.innerText) })")
    pg.click('#viMenu button[data-vi="seguir"]'); pg.wait_for_timeout(400)
    # ---------------- f) el plano de EQUIPAMIENTO en el mapa (sin codigos de ambiente: no ubica solo) ----------------
    pg.evaluate(LLEVA, [30, 14, 0.15, 1.5707963]); pg.wait_for_timeout(1500)
    pg.keyboard.press("m"); pg.wait_for_timeout(800)
    pg.click('#mpVentana [data-mpesp="MD"]'); pg.wait_for_timeout(300)
    pg.click('#mpVentana [data-mpplano="'+U+'PLANO-MD-1"]')
    R["tMD"]=espera(pg, "() => __inmersivo.INM.mapa && __inmersivo.INM.mapa.estado === 'listo'", 25000)
    pg.wait_for_timeout(700)
    R["md"]=pg.evaluate(MAPA)
    limpia(pg); foto(pg, "v1.385-mapa-sin-ubicar.png")
    # ---------------- g) "Emplazar mapa con modelo manualmente": Esc cancela; luego los 4 clics ----------------
    pg.click('#viMapa [data-vi="mapa-emplaza"]'); pg.wait_for_timeout(600)
    R["paso1"]=pg.evaluate(MAPA)
    pg.keyboard.press("Escape"); pg.wait_for_timeout(500)
    R["cancelado"]=pg.evaluate(MAPA)
    pg.click('#viMapa [data-vi="mapa-emplaza"]'); pg.wait_for_timeout(600)
    pg.mouse.click(640, 700); pg.wait_for_timeout(400)   # (un clic en la vista, fuera del plano: en el paso 1 no hace nada)
    R["clic3d"]=pg.evaluate(MAPA)
    limpia(pg); foto(pg, "v1.385-emplazar-paso1.png")
    q1=pg.evaluate(ENPLANO, [21, 11]); pg.mouse.click(q1[0], q1[1]); pg.wait_for_timeout(600)
    R["paso2"]=pg.evaluate(MAPA)
    pg.evaluate(MIRA, [24, 13.5, 21, 11, 0.15]); pg.wait_for_timeout(900)
    s1=pg.evaluate(ENPANT, [21, 11, 0.15])
    limpia(pg); foto(pg, "v1.385-emplazar-paso2.png")
    pg.mouse.click(s1[0], s1[1]); pg.wait_for_timeout(700)
    R["paso3"]=pg.evaluate(MAPA)
    R["marcas"]=pg.evaluate("() => { const e = viewer._overlays.get('vbim-inmersivo-emplaza'); return e ? e.children.filter(c => c.type === 'Mesh').map(c => [+c.position.x.toFixed(2), +c.position.y.toFixed(2), +c.position.z.toFixed(2)]) : null; }")
    q2=pg.evaluate(ENPLANO, [48, 16]); pg.mouse.click(q2[0], q2[1]); pg.wait_for_timeout(600)
    R["paso4"]=pg.evaluate(MAPA)
    pg.evaluate(MIRA, [45, 13.2, 48, 16, 0.15]); pg.wait_for_timeout(900)
    s2=pg.evaluate(ENPANT, [48, 16, 0.15]); pg.mouse.click(s2[0], s2[1]); pg.wait_for_timeout(1000)
    R["emplazado"]=pg.evaluate(MAPA)
    R["calib"]=pg.evaluate("() => { const M = __inmersivo.INM.mapa; return M.calib ? { s: M.calib.s, ang: M.calib.ang, N: escalaDibujo(M.calib), metodo: M.calib.metodo } : null; }")
    R["marcasFin"]=pg.evaluate("() => viewer._overlays.has('vbim-inmersivo-emplaza')")
    R["yo"]=pg.evaluate(YO)
    R["srv"]=pg.evaluate("async () => { const r = await fetch('/api/inmersivo/b.p1/planos'); return { st: r.status, j: await r.json() }; }")
    R["dichoEmpl"]=pg.evaluate("() => (__inmersivo.INM.dichos || []).filter(t => t.indexOf('Listo: emplacé') === 0)")
    # ---------------- h) el EQUIPAMIENTO del plano vs el del modelo ----------------
    R["tEq"]=espera(pg, "() => __inmersivo.INM.mapa.equipa && __inmersivo.INM.mapa.equipa.estado === 'listo'", 15000)
    pg.wait_for_timeout(600)
    R["eq"]=pg.evaluate("() => { const Q = __inmersivo.INM.mapa.equipa; return { param: Q.param, ign: Q.ignorados, rev: Q.revisados, items: Q.items.map(i => [i.ver, i.cod, i.estado, +(i.d || 0).toFixed(2), i.desc, i.nombre, i.amb ? i.amb.num : '']) }; }")
    R["eqDicho"]=pg.evaluate("() => (__inmersivo.INM.dichos || []).filter(t => t.indexOf('Revisé el equipamiento') === 0)")
    R["mapaEq"]=pg.evaluate(MAPA)
    pg.keyboard.press("m"); pg.wait_for_timeout(800)   # el mapa en grande: todo el plano
    R["px"]=pg.evaluate(PIX)
    limpia(pg); foto(pg, "v1.385-equipamiento.png")
    pg.click('#viMapa [data-vi="mapa-eq"]'); pg.wait_for_timeout(400)
    R["pxOff"]=pg.evaluate(PIX); R["eqOff"]=pg.evaluate(MAPA)
    pg.click('#viMapa [data-vi="mapa-eq"]'); pg.wait_for_timeout(400)
    R["pxOn"]=pg.evaluate(PIX); R["eqOn"]=pg.evaluate(MAPA)
    pg.keyboard.press("m"); pg.wait_for_timeout(600)
    # ---------------- i) al entrar a cada ambiente: la norma y su equipamiento; el panel con el detalle ----------------
    nd=len(pg.evaluate(DICHOS))
    pg.evaluate(TRANSPORTA, "101")
    R["tEq101"]=espera(pg, r"""() => (__inmersivo.INM.dichos || []).some(t => /HALL DE INGRESO» no figura[\s\S]*Equipamiento según el plano/.test(t))""", 15000)
    pg.evaluate(TRANSPORTA, "102")
    R["tEq102"]=espera(pg, r"""() => (__inmersivo.INM.dichos || []).some(t => /SALA DE ESPERA» NO CUMPLE[\s\S]*falta en el modelo: M-08/.test(t))""", 15000)
    R["dichosEq"]=pg.evaluate(DICHOS)[nd:]
    pg.keyboard.press("b"); pg.wait_for_timeout(500)
    k101=pg.evaluate("() => { const f = [...document.querySelectorAll('#viAmb .vi-va-fila')].find(x => x.querySelector('.vi-va-num').innerText === '101'); return f ? f.getAttribute('data-va-sel') : ''; }")
    pg.click('#viAmb .vi-va-fila[data-va-sel="'+k101+'"] .vi-va-nom'); pg.wait_for_timeout(300)
    R["panelEq"]=pg.evaluate(PANEL)
    limpia(pg); foto(pg, "v1.385-ambiente-equipamiento.png")
    pg.keyboard.press("Escape"); pg.wait_for_timeout(400)
    R["escPanel"]=pg.evaluate(PANEL)
    # ---------------- j) la pausa y la ayuda ----------------
    pg.evaluate("() => __inmersivo.viMenu(true)"); pg.wait_for_timeout(300)
    R["menu"]=pg.evaluate(r"""() => ({ botones: [...document.querySelectorAll('#viMenu .vi-menu-cuerpo > button')].map(b => b.innerText), info: document.querySelector('#viMenu .vi-menu-info').innerText, ayuda: document.querySelector('#viHud .vi-ayuda').innerText.replace(/\s+/g, ' ') })""")
    pg.click('#viMenu button[data-vi="ambientes"]'); pg.wait_for_timeout(500)
    R["menuAmb"]=pg.evaluate(PANEL)
    pg.click('#viAmb [data-vi="amb-x"]'); pg.wait_for_timeout(300)
    R["ambX"]=pg.evaluate(PANEL)
    pg.evaluate("() => __inmersivo.viMenu(true)"); pg.wait_for_timeout(300)
    pg.click('#viMenu button[data-vi="emplaza"]'); pg.wait_for_timeout(600)
    R["menuEmpl"]=pg.evaluate(MAPA)
    pg.keyboard.press("Escape"); pg.wait_for_timeout(500)
    R["menuEmplEsc"]=pg.evaluate(MAPA)
    R["contexto"]=pg.evaluate("() => __inmersivo.viContextoAsistente()")
    # ---------------- k) salir ----------------
    pg.evaluate("() => __inmersivo.viMenu(true)"); pg.wait_for_timeout(250)
    pg.click('#viMenu button[data-vi="salir"]'); pg.wait_for_timeout(900)
    R["salida"]=pg.evaluate("() => ({ activo: __inmersivo.INM.activo, hud: !!document.getElementById('viHud'), marcas: viewer._overlays.has('vbim-inmersivo-emplaza'), empl: __inmersivo.INM.empl, nr: { fuente: NR.fuente, proy: NR.proy, cat: NR.cat } })")
    # ---------------- l) otro dia (la pagina de nuevo): el plano ya esta emplazado ----------------
    R["tIndice2"]=abre()
    pg.wait_for_timeout(2000)
    pg.evaluate("() => localStorage.setItem('visor-inmersivo-pregunta-planos', 'no')")
    pg.click("#btnInmersivo")
    espera(pg, "() => __inmersivo.INM.fase === 'juego'", 30000)
    pg.wait_for_timeout(800)
    pg.keyboard.press("m"); pg.wait_for_timeout(800)
    pg.click('#mpVentana [data-mpesp="MD"]'); pg.wait_for_timeout(300)
    pg.click('#mpVentana [data-mpplano="'+U+'PLANO-MD-1"]')
    R["tMD2"]=espera(pg, "() => __inmersivo.INM.mapa && __inmersivo.INM.mapa.estado === 'listo'", 25000)
    pg.wait_for_timeout(700)
    R["md2"]=pg.evaluate(MAPA)
    R["yo2"]=pg.evaluate(YO)
    R["tEq2"]=espera(pg, "() => __inmersivo.INM.mapa.equipa && __inmersivo.INM.mapa.equipa.estado === 'listo'", 15000)
    R["eq2"]=pg.evaluate("() => { const Q = __inmersivo.INM.mapa.equipa; return Q && Q.items ? Q.items.map(i => i.ver + ':' + i.estado) : null; }")
    R["dicho2"]=pg.evaluate(DICHOS)
    pg.evaluate("() => __inmersivo.viMenu(true)"); pg.wait_for_timeout(250)
    pg.click('#viMenu button[data-vi="salir"]'); pg.wait_for_timeout(700)
    pg.evaluate("() => localStorage.removeItem('visor-inmersivo-pregunta-planos')")
    R["archivo"]=dict(ARCHIVO)
    R["habla"]=list(HABLA)
   except Exception as x:
    R["excepcion"]=str(x)[:600]
    try: R["estado"]=pg.evaluate("() => ({ fase: __inmersivo.INM.fase, panel: __inmersivo.INM.panel, menu: __inmersivo.INM.menu, empl: __inmersivo.INM.empl && __inmersivo.INM.empl.paso, mapa: __inmersivo.INM.mapa && __inmersivo.INM.mapa.estado, dichos: __inmersivo.INM.dichos })")
    except Exception: pass
  b.close()
print(json.dumps(R, default=str))
`);
    const corre = (args, ms) => new Promise((res) => { const h = cp.spawn('python3', args); let o = '', e2 = ''; h.stdout.on('data', t => { o += t; }); h.stderr.on('data', t => { e2 += t; }); const t = setTimeout(() => { h.kill(); }, ms); h.on('close', () => { clearTimeout(t); res({ o, e: e2 }); }); });
    const sal = await corre([path.join(datos, 'v.py'), path.join(datos, 'conf.json')], 900000);
    try { R = JSON.parse(sal.o.trim().split('\n').pop()); } catch (e) { console.log(sal.o.slice(-1500) + sal.e.slice(-3000)); }
  }
  if (R) {
    if (process.env.V386_DEBUG) console.log(JSON.stringify(R, null, 1).slice(0, 40000));
    ok(R.tIndice != null, 'el visor abre el federado (el edificio con sus ambientes y su mobiliario) y arma su indice');
    if (R.excepcion) ok(false, 'la prueba en el navegador se corto: ' + R.excepcion.slice(0, 300) + ' ' + JSON.stringify(R.estado || {}).slice(0, 400));
    const U = 'urn:adsk.wipprod:dm.lineage:';
    const fila = (P, n) => ((P || {}).filas || []).find(f => f.num === n) || {};
    const T102 = '«102 · SALA DE ESPERA» NO CUMPLE con el oficio DIRESA: tiene 8.90 m² y pide 9.40 m². Para cumplir le faltan 0.50 m².';
    const T201 = '«201 · SALA DE REUNIONES» CUMPLE con el oficio DIRESA: tiene 30.10 m² y pide 26.45 m².';
    const T101 = '«101 · HALL DE INGRESO» no figura en el oficio DIRESA ni en el PMA del contratista: no lo puedo verificar.';
    console.log('   a) El panel de AMBIENTES');
    ok(JSON.stringify(R.salasApp) === JSON.stringify([['101', 'HALL DE INGRESO', 'Primer Nivel', '170,04 m²', 'UPSS CONSULTA EXTERNA'], ['102', 'SALA DE ESPERA', 'Primer Nivel', '8,90 m²', 'UPSS FARMACIA'], ['103', 'CIRCULACIÓN', 'Primer Nivel', '339,48 m²', ''], ['201', 'SALA DE REUNIONES', 'Segundo Nivel', '30,10 m²', 'UPS ADMINISTRACION']]),
       'el visor reconoce los ambientes del modelo (los de siempre: numero, nombre, nivel, area y UPS/UPSS)');
    const In = R.inicio || {};
    ok(R.tJuego != null && In.amb === null && In.dir === '' && !(R.dichosInicio || []).some(t => /DIRESA|NTS 113/.test(t)),
       'en la entrada (fuera de los ambientes, bajo la marquesina) no hay norma que verificar: ni en el HUD ni en lo que dice el asistente');
    const Pa = R.panel || {}, f101 = fila(Pa, '101'), f102 = fila(Pa, '102'), f103 = fila(Pa, '103');
    ok(Pa.vis && /^AMBIENTES Primer Nivel/i.test(Pa.cab) && !Pa.mp && Pa.panel === 'ambientes' && Pa.lock === false && Pa.flotante === '1' && Pa.resize === 'both' && Pa.rect[0] > 640 && Pa.rect[2] >= 300,
       'B abre el panel AMBIENTES a la derecha, como Modelos / Planos (que se cierra), con el cursor libre; se mueve y se agranda (' + (Pa.rect || []).join(', ') + ')');
    ok(JSON.stringify(Pa.chips) === '["Primer Nivel 3*","Segundo Nivel 1"]' && JSON.stringify(Pa.upss) === '["Todas 3*","UPSS CONSULTA EXTERNA 1","UPSS FARMACIA 1"]' && Pa.busca && (Pa.tit || []).includes('PRIMER NIVEL · 3 AMBIENTE(S) · 1 NO CUMPLE(N)'),
       '   por NIVEL (el tuyo primero) y por UPS / UPSS, con buscador: ' + (Pa.chips || []).join(' | ') + ' · ' + (Pa.upss || []).join(' | '));
    ok(f101.nom === 'HALL DE INGRESO' && f101.area === '170.04 m²' && f101.dir === 'DIRESA: sin dato' && f102.nom === 'SALA DE ESPERA' && f102.area === '8.90 m²' && f102.dir === 'DIRESA: NO cumple (faltan 0.50 m²)' && /\bno\b/.test(f102.cls) &&
       f103.nom === 'CIRCULACIÓN' && [f101, f102, f103].every(f => f.ir === 'Transportar al ambiente'),
       '   cada ambiente con su area, su norma ("' + f102.dir + '") y el boton "Transportar al ambiente"');
    ok(/^Norma: DIRESA — OFICIO N 5762-2025\/GRP-DRSP-4300203 \(C\.S\. Sechura\) · el Auditor PMA del visor/.test(Pa.pie || ''), '   la norma que usa, al pie: "' + (Pa.pie || '').slice(0, 110) + '"');
    const Bu = R.busca || {}, Up = R.upss || {}, De = fila(R.detalle, '102');
    ok((Bu.filas || []).length === 1 && fila(Bu, '102').nom === 'SALA DE ESPERA' && (Up.filas || []).length === 1 && fila(Up, '102').nom && JSON.stringify(Up.upss) === '["Todas 3","UPSS CONSULTA EXTERNA 1","UPSS FARMACIA 1*"]',
       '   el buscador ("espera") y la UPSS FARMACIA dejan solo la sala de espera');
    ok(De.on && De.det.indexOf(T102) === 0 && /Origen: PMA RESULTANTE VALIDADO en OFICIO N 5762-2025\/GRP-DRSP-4300203 \(2025-09-16\)/.test(De.det) && /UPS\/UPSS: UPSS FARMACIA/.test(De.det),
       '   un clic en el ambiente: lo que pide la norma, con su ORIGEN en el oficio (el mismo del Auditor PMA)');
    console.log('   b) Transportar al ambiente, y la norma al entrar');
    const Sa = R.sala || {};
    ok(R.tLlega102 != null && Sa.x > 42.6 && Sa.x < 49.4 && Sa.y > 10.6 && Sa.y < 17.6 && cerca(Sa.z, 0.15, 0.03) && Sa.amb === '102 · SALA DE ESPERA' && Sa.hudAmb === '102 · SALA DE ESPERA' && Sa.rotulo === 'SALA DE ESPERA',
       '"Transportar al ambiente" te lleva DENTRO, sobre su piso (' + [Sa.x, Sa.y, Sa.z].join(', ') + '), con su rotulo grande');
    ok(Sa.fundido >= 1 && !Sa.panelVis && Sa.panel === '' && Sa.lock === true, '   con un fundido, como en los juegos; el panel se cierra y sigues caminando (raton capturado)');
    const hab102 = (Sa.habla || []).join(' ').replace(/\s+/g, '');
    ok(R.tDice102 != null && (Sa.dichos || []).includes(T102) && Sa.globo === T102 && hab102.includes('NOCUMPLEconeloficioDIRESA') && hab102.includes('Paracumplirlefaltan0.50'),
       'al ENTRAR, el asistente dice (globo, chat y voz) si cumple y que le falta: "' + T102 + '"');
    ok(Sa.dir === 'DIRESA: NO cumple (faltan 0.50 m²)' && Sa.cls === 'vi-dir no', '   y queda en el HUD, bajo el nombre del ambiente, en rojo: "' + Sa.dir + '"');
    const P2 = R.panel2 || {}, Re = R.reuniones || {};
    ok(JSON.stringify(P2.chips) === '["Primer Nivel 3","Segundo Nivel 1*"]' && fila(P2, '201').dir === 'DIRESA: cumple (+3.65 m²)' && R.tLlega201 != null && cerca(Re.z, 3.65, 0.03) && Re.nivel === 'SEGUNDO NIVEL' && Re.rotulo === 'SEGUNDO NIVEL',
       'otro nivel: la sala de reuniones del segundo nivel (te deja sobre su losa, a +3,65)');
    ok(R.tDice201 != null && (Re.dichos || []).includes(T201) && Re.dir === 'DIRESA: cumple (+3.65 m²)' && Re.cls === 'vi-dir ok', '   "' + T201 + '"');
    const Ha = R.hall || {}, Ps = R.pasillo || {}, Ca = R.camina || {};
    ok(R.tDice101 != null && Ha.amb === '101 · HALL DE INGRESO' && (Ca.dichos || []).length === 1 && Ca.dichos[0] === T101, 'caminando tambien: al entrar al hall lo dice ("' + T101.slice(0, 70) + '…")');
    ok(Ps.amb === '103 · CIRCULACIÓN' && Ps.dir === 'DIRESA: sin dato' && Ca.amb === '102 · SALA DE ESPERA' && !(Ca.dichos || []).some(t => /CIRCULACI|SALA DE ESPERA/.test(t)),
       '   un pasillo sin requisito no lo hace hablar; y volver a un ambiente antes de un minuto no lo repite');
    const Md1 = R.menuDiresa || {}, Of = R.off || {}, Md2 = R.menuDiresa2 || {};
    ok(Md1.clave === 'no' && (Md1.botones || []).includes('Verificar la norma (DIRESA) al entrar a cada ambiente: no') && R.tLlegaOff != null && (Of.dichos || []).length === 0 && Of.habla === 0 && Of.dir === 'DIRESA: cumple (+3.65 m²)' &&
       Md2.clave === 'si' && (Md2.botones || []).includes('Verificar la norma (DIRESA) al entrar a cada ambiente: sí'),
       'Pausa › "Verificar la norma (DIRESA) al entrar: no" lo calla (el HUD la sigue mostrando); se recuerda en el equipo y se vuelve a encender');
    console.log('   c) Emplazar mapa con modelo manualmente');
    const Mc = R.md || {};
    ok(R.tMD != null && Mc.calib === false && /coinciden/.test(Mc.motivo || '') && /^Sin tu ubicación/.test(Mc.pie || '') && /Para ubicarte, pulsa «Emplazar mapa con modelo manualmente» \(debajo del mapa\) y marca 2 puntos\./.test(Mc.dicho || ''),
       'el plano de equipamiento no te ubica solo (sin codigos de ambiente) y el asistente dice que hacer: "' + (Mc.dicho || '').slice(0, 150) + '…"');
    ok(Mc.bVis && Mc.boton === '⌖ Emplazar mapa con modelo manualmente' && Mc.llama === true, '   debajo del mapa, el boton "' + Mc.boton + '" (resaltado: el mapa no te ubica)');
    const P1 = R.paso1 || {}, Cn = R.cancelado || {}, C3 = R.clic3d || {}, Q2 = R.paso2 || {}, Q3 = R.paso3 || {}, Q4 = R.paso4 || {}, Em = R.emplazado || {};
    ok(P1.paso === 1 && P1.grande && P1.emplazando && P1.cancela && P1.boton === '✕ Cancelar el emplazamiento (paso 1 de 4)' && /^Paso 1 de 4: clic en el PLANO/.test(P1.pie) && /^Paso 1 de 4 · haz clic en un punto del PLANO/.test(P1.globo) && P1.lock === false,
       'paso 1: el plano en GRANDE para marcar el primer punto (el asistente lo explica: "' + (P1.globo || '').slice(0, 80) + '…")');
    ok(Cn.paso === 0 && !Cn.grande && Cn.calib === false && Cn.globo === 'Emplazamiento cancelado: el mapa queda como estaba.' && Cn.boton === '⌖ Emplazar mapa con modelo manualmente', '   Esc lo cancela (el mapa queda como estaba)');
    ok(C3.paso === 1 && C3.grande && !C3.pal, '   en los pasos del plano, un clic en la vista no hace nada (ni abre la paleta)');
    ok(Q2.paso === 2 && !Q2.grande && Q2.panel === 'emplazar' && Q2.lock === false && /^Paso 2 de 4: clic en ese punto del MODELO/.test(Q2.pie) && /^Emplazar: clic en ese punto del modelo \(paso 2 de 4\)/.test(Q2.clic),
       'paso 2: el mapa vuelve a pequeno (con el punto 1 marcado) para hacer clic en ESE punto del modelo; W A S D anda y arrastrar mira');
    const Mk = R.marcas || [];
    ok(Q3.paso === 3 && Q3.grande && Mk.length === 1 && cerca(Mk[0][0], 21, 0.05) && cerca(Mk[0][1], 11, 0.05) && cerca(Mk[0][2], 0.15, 0.02) && Q4.paso === 4,
       '   el punto del modelo queda marcado en el 3D (' + JSON.stringify(Mk) + '); pasos 3 y 4: el segundo par');
    const Cb = R.calib || {}, Yo = R.yo || [], Sv = (((R.srv || {}).j || {}).emplazados || {})[U + 'PLANO-MD-1'] || {};
    ok(Em.paso === 0 && Em.calib && (Em.info || {}).metodo === 'dos puntos' && (Em.info || {}).escala === 100 && (Em.info || {}).sep === 27.5 && cerca(Cb.N, 100, 0.5) && Math.abs(Cb.ang) < 0.002 && R.marcasFin === false,
       'EMPLAZADO con los 2 puntos (calculaCalib, como "Enlazar con 2 puntos"): escala 1:' + (Cb.N || 0).toFixed(2) + ', puntos a ' + (Em.info || {}).sep + ' m; las marcas se quitan');
    ok(Yo.length === 3 && Yo.every(y => y && y[0] < 0.15 && Math.abs(y[1] + Math.PI / 2) < 0.02), '   YA TE UBICA: parado en el centro de cada ambiente, el punto cae donde va en el plano (a ' + Math.max(...Yo.map(y => y ? y[0] : 9)).toFixed(3) + ' m como mucho) y el cono mira al norte');
    ok(Em.boton === '⌖ Emplazar mapa con modelo manualmente' && !Em.llama && /^Tú: el punto azul \(emplazado a mano\)/.test(Em.pie) && Em.lock === true && (R.dichoEmpl || [])[0] === 'Listo: emplacé «Plano General de Equipamiento - Primer Nivel» con el modelo (escala 1:100, puntos a 27.5 m). Ya te ubico en el mapa. Queda guardado para el equipo.',
       '   y lo dice: "' + ((R.dichoEmpl || [])[0] || '') + '"');
    ok((R.srv || {}).st === 200 && Sv.por === 'Erick' && Sv.escala === 100 && Sv.sep === 27.5 && Sv.metodo === 'dos-puntos' && Sv.nombre === 'Plano General de Equipamiento - Primer Nivel' && Sv.c && cerca(Sv.c.s, Cb.s, 1e-12),
       '   GUARDADO en el servidor para el equipo (por Erick)');
    console.log('   d) El equipamiento y mobiliario del plano vs el modelo');
    const Eq = R.eq || {}, it = (v) => (Eq.items || []).find(i => i[0] === v) || [];
    ok(R.tEq != null && Eq.param === 'Código de equipo' && Eq.ign === 2 && (Eq.items || []).length === 6, 'con el plano emplazado se revisa solo: el codigo de los equipos esta en «' + Eq.param + '» del modelo (P-1 y V-1, puerta y ventana, no son equipamiento)');
    ok(it('M-01')[2] === 'ok' && it('M-02')[2] === 'ok' && it('E-07')[2] === 'ok' && it('M-01')[3] < 0.5 && it('M-01')[5] === 'Mostrador de recepción' && it('E-07')[5] === 'Monitor de recepción',
       '   EN SU SITIO: M-01 (el mostrador), M-02 (la silla) y E-07 (el monitor), donde el plano los rotula');
    ok(it('M-05')[2] === 'desplazado' && it('M-05')[3] > 1.5 && it('M-05')[3] < 2.5 && it('M-05')[5] === 'Reloj de pared', '   DESPLAZADO: M-05, el reloj, a ' + it('M-05')[3] + ' m de donde lo pone el plano');
    ok(it('M-08')[2] === 'falta' && it('M-08')[6] === '102' && it('M-06')[2] === 'sobra' && it('M-06')[5] === 'Panel informativo' && it('M-06')[6] === '101',
       '   FALTA EN EL MODELO: M-08, la banca de la sala de espera; EN EL MODELO Y NO EN EL PLANO: M-06, el panel informativo');
    ok(it('M-01')[4] === 'MOSTRADOR DE ATENCION' && it('E-07')[4] === 'MONITOR LED 24"' && it('M-05')[4] === 'RELOJ DE PARED' && it('M-08')[4] === 'BANCA DE ESPERA 3 CUERPOS' && it('M-01')[6] === '101',
       '   cada uno con la descripcion de la LEYENDA del plano y su ambiente');
    ok((R.eqDicho || []).length === 1 && /^Revisé el equipamiento de «Plano General de Equipamiento - Primer Nivel»: el plano rotula 5 equipo\(s\) y mobiliario \(en el modelo, su código está en «Código de equipo»\): 3 en su sitio, 1 desplazado \(M-05 RELOJ DE PARED, a [12]\.\d m\), 1 falta en el modelo \(M-08 BANCA DE ESPERA 3 CUERPOS\) y 1 del modelo no figura en el plano \(M-06 Panel informativo\)\. Los marqué en el mapa\.$/.test((R.eqDicho || [])[0] || ''),
       'el asistente lo dice: "' + ((R.eqDicho || [])[0] || '').slice(0, 200) + '…"');
    const COL = { ok: [63, 185, 80], desplazado: [232, 163, 61], falta: [229, 83, 75], sobra: [163, 113, 247] };
    const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), mejor = (x) => x[2] ? Math.min(...x[2].map(c => dist(c, COL[x[1]]))) : 999;
    const Px = R.px || [], PxOff = R.pxOff || [], PxOn = R.pxOn || [], Me = R.mapaEq || {};
    ok(Me.ley === '●3●1✕1◆1' && Me.eqVis && Me.eqOn && Px.length === 6 && Px.every(x => mejor(x) < 60),
       'MARCADOS EN EL MAPA, cada uno con su color donde lo pone el plano (verde en su sitio, ambar desplazado, ✕ rojo falta, ◆ morado de mas), con su leyenda debajo: ' + Px.map(x => x[0] + ' ' + Math.round(mejor(x))).join(', '));
    ok(PxOff.filter(x => x[1] === 'ok').every(x => mejor(x) > 60) && !(R.eqOff || {}).eqOn && PxOn.every(x => mejor(x) < 60) && (R.eqOn || {}).eqOn, '   el boton "Equipamiento" las oculta y las vuelve a mostrar');
    const Dq = R.dichosEq || [], Pe = R.panelEq || {}, e101 = fila(Pe, '101'), e102 = fila(Pe, '102');
    const d101 = Dq.find(t => t.indexOf(T101) === 0) || '', d102 = Dq.find(t => t.indexOf(T102) === 0) || '';
    ok(R.tEq101 != null && /^«101 · HALL DE INGRESO» no figura .* Equipamiento según el plano: 3 de 4 en su sitio; M-05 \(RELOJ DE PARED\) desplazado [12]\.\d m; en el modelo, sin estar en el plano: M-06 \(Panel informativo\)\.$/.test(d101),
       'al ENTRAR a un ambiente, ademas de la norma, su equipamiento: "' + d101.slice(T101.length + 1, T101.length + 140) + '…"');
    ok(R.tEq102 != null && d102 === T102 + ' Equipamiento según el plano: 0 de 1 en su sitio; falta en el modelo: M-08 (BANCA DE ESPERA 3 CUERPOS).', '   "' + d102.slice(T102.length + 1) + '"');
    ok(e101.eq === 'Equipamiento: 3/4 en su sitio · 1 de más' && e102.eq === 'Equipamiento: 0/1 en su sitio' && e102.aqui && !e101.aqui && e101.on && /M-01 MOSTRADOR DE ATENCION — en su sitio/.test(e101.det) && /M-05 RELOJ DE PARED — desplazado [12]\.\d m/.test(e101.det) && /M-06 Panel informativo — en el modelo, no en el plano/.test(e101.det) &&
       / · Equipamiento: plano «Plano General de Equipamiento - Primer Nivel»$/.test(Pe.pie || ''),
       '   y en el panel de ambientes: "' + e101.eq + '" (con el detalle de cada pieza; "estas aqui" en el tuyo)');
    ok(!(R.escPanel || {}).vis && (R.escPanel || {}).menu === false, '   Esc cierra el panel (sin abrir la pausa)');
    console.log('   e) La pausa, la ayuda y el asistente');
    const Mn = R.menu || {}, Ma = R.menuAmb || {}, Me1 = R.menuEmpl || {}, Me2 = R.menuEmplEsc || {};
    ok(['Ambientes del modelo (transportar · B)', 'Emplazar mapa con modelo manualmente (2 puntos)', 'Verificar la norma (DIRESA) al entrar a cada ambiente: sí'].every(t => (Mn.botones || []).includes(t)) && /Ambientes \(B\):/.test(Mn.info || '') && /B: ambientes/.test(Mn.ayuda || ''),
       'en la PAUSA: "Ambientes del modelo (transportar · B)", "Emplazar mapa con modelo manualmente (2 puntos)" y "Verificar la norma (DIRESA)…"; la ayuda dice B: ambientes');
    ok(Ma.vis && Ma.menu === false && Ma.panel === 'ambientes' && Ma.lock === false && !(R.ambX || {}).vis && Me1.paso === 1 && Me1.grande && Me1.menu === false && Me2.paso === 0 && Me2.calib && (Me2.info || {}).metodo === 'dos puntos',
       '   desde la pausa se abren el panel (× lo cierra) y el emplazamiento (cancelarlo deja el emplazamiento que habia)');
    const Cx = R.contexto || {};
    ok(/NO CUMPLE con el oficio DIRESA/.test(Cx.normaDelAmbiente || '') && /Origen: PMA RESULTANTE/.test(Cx.normaDelAmbiente || '') && /M-08/.test(Cx.equipamientoDelAmbiente || '') && Cx.mapa && Cx.mapa.ubicado === true && Cx.mapa.como === 'emplazado a mano con 2 puntos',
       'el asistente (T) sabe la norma del ambiente donde estas, su equipamiento y como esta emplazado el mapa');
    const Sl = R.salida || {};
    ok(Sl.activo === false && !Sl.hud && Sl.marcas === false && Sl.empl === null && JSON.stringify(Sl.nr) === JSON.stringify(R.nr0), 'al SALIR no queda nada (ni marcas) y el Auditor PMA queda con su fuente, proyecto y categoria (' + JSON.stringify(R.nr0) + ')');
    console.log('   f) Otro dia');
    const M2 = R.md2 || {}, Y2 = R.yo2 || [], E2 = R.eq2 || [];
    ok(R.tIndice2 != null && R.tMD2 != null && M2.calib && (M2.info || {}).metodo === 'guardado' && (M2.info || {}).por === 'Erick' && /^Tú: el punto azul \(emplazado a mano por Erick\)/.test(M2.pie || '') &&
       (R.dicho2 || []).some(t => t.indexOf('Te ubiqué con el emplazamiento que dejó Erick') >= 0) && !M2.llama,
       'con la pagina de nuevo, el mismo plano TE UBICA al abrirlo: "Te ubiqué con el emplazamiento que dejó Erick" (el del servidor)');
    ok(Y2.length === 3 && Y2.every(y => y && y[0] < 0.15) && R.tEq2 != null && E2.length === 6 && E2.includes('M-08:falta'), '   en el mismo sitio (a ' + Math.max(...Y2.map(y => y ? y[0] : 9)).toFixed(3) + ' m como mucho), y vuelve a revisar el equipamiento');
    ok(((R.archivo || {})[U + 'PLANO-MD-1'] || 0) === 2, '   (el PDF se bajo una vez por pagina: ' + JSON.stringify(R.archivo || {}).replace(/urn:adsk\.wipprod:dm\.lineage:/g, '') + ')');
    ok(!(R.err || []).length, 'sin errores de JavaScript en el visor' + ((R.err || []).length ? ': ' + R.err.join(' | ').slice(0, 300) : ''));
    const avisos = (R.consola || []).filter(t => /inmersivo/.test(t));
    ok(!avisos.length, 'y sin avisos del modo inmersivo en la consola' + (avisos.length ? ': ' + avisos.join(' | ').slice(0, 300) : ''));
  } else if (listo && tres) ok(false, 'el visor corre en el navegador');
  pr.kill(); aps.close(); try { fs.unlinkSync(envoltorio); } catch (e) {}
  fs.rmSync(datos, { recursive: true, force: true });
  if (fallos) { console.log('\n== ' + fallos + ' FALLOS =='); process.exit(1); }
  console.log('\n== v1.385 EN ORDEN ==');
})();
