/*
 * BATERIA v1.384 — MODO INMERSIVO: "BUENO" MAS FLUIDO, LA PALETA CON 8 OPCIONES (RESTABLECER EL ULTIMO OCULTO, TODOS Y
 * LA REGLA), EL MODO AEREO Y MODELOS / PLANOS EN EL RECORRIDO (EL MINIMAPA).
 *
 * Lo que pidio Erick:
 *  - que "Bueno" vaya mucho mas fluido;
 *  - en la paleta, ademas de ocultar: "Restablecer ultimo elemento oculto" y "Restablecer todos los elementos ocultos";
 *  - en la paleta, "Regla": todos los tipos de medicion del visor (los de Autodesk y los que agrego el visor);
 *  - el modo aereo con una tecla: volar sin atravesar muros ni pisos;
 *  - Modelos / Planos en el recorrido: al entrar, el asistente pregunta (por voz y por mensaje) "¿Quieres ver el plano
 *    donde te encuentras? Analizare los planos del proyecto. Te avisare en cuanto lo tenga", muestra los resultados para
 *    elegir, recomienda "usa los planos generales hasta que conozcas mejor el proyecto" y el plano elegido aparece como
 *    MINIMAPA, como en los juegos (sin abrir la ventana de planos del visor: romperia la inmersion).
 *   1. El codigo.
 *   2. Unidad: Bueno hasta Full HD y aligerado en movimiento; el vuelo (la fisica pura, en un mundo de cajas); la paleta de 8.
 *   3. El visor REAL (app.js, modo-inmersivo.js, modelos-planos.js, planolink.js, medidas-extra.js... tal cual) con el
 *      Autodesk de mentira (el edificio de dos niveles con su mobiliario y su regla), el indice de documentos del proyecto
 *      con sus planos (PDF de verdad hechos aqui con pdfkit: la planta del primer nivel con los codigos de ambiente 101,
 *      102 y 103 donde estan en el modelo, y una de estructuras sin codigos) y la voz del asistente (/api/habla).
 */
const fs = require('fs'), cp = require('child_process'), os = require('os'), path = require('path'), http = require('http');
const { VISOR_FALSO, threeMin, b64 } = require('./pruebas-datos/autodesk-de-mentira');
let fallos = 0;
const ok = (c, m) => { if (c) console.log('  OK  ' + m); else { console.log('FALLO ' + m); fallos++; } };
const leer = (f) => fs.readFileSync(f, 'utf8');
const cerca = (a, b, t) => typeof a === 'number' && typeof b === 'number' && Math.abs(a - b) <= t;

/** Los planos de prueba (A3 apaisado, 1:100): la planta del primer nivel del edificio de mentira, con o sin codigos de ambiente. */
function plano(conCodigos, titulo, codigo) {
  const PDFDocument = require('pdfkit');
  return new Promise((listo) => {
    const doc = new PDFDocument({ size: 'A3', layout: 'landscape', margin: 0 });
    const trozos = []; doc.on('data', (b) => trozos.push(b)); doc.on('end', () => listo(Buffer.concat(trozos)));
    const H = doc.page.height, K = 28.3465, X0 = 120, Y0 = 140;   // 1 m = 28.35 pt (1:100)
    const X = (x) => X0 + (x - 20) * K, Y = (y) => H - (Y0 + (y - 10) * K);   // del modelo (m, y al norte) a la hoja (pt, y hacia abajo)
    doc.lineWidth(3).strokeColor('#222');
    const linea = (x1, y1, x2, y2) => doc.moveTo(X(x1), Y(y1)).lineTo(X(x2), Y(y2)).stroke();
    linea(20, 10, 33, 10); linea(37, 10, 50, 10); linea(50, 10, 50, 30); linea(50, 30, 26.2, 30); linea(25, 30, 20, 30); linea(20, 30, 20, 10);
    doc.lineWidth(1.6);
    linea(26, 18, 34, 18); linea(36, 18, 49.8, 18); linea(42, 10.2, 42, 12); linea(42, 13, 42, 18);
    doc.lineWidth(0.8).rect(X(33), Y(14.6), 4 * K, 0.6 * K).stroke();   // el mostrador
    doc.rect(X(22), Y(24), 2 * K, 5 * K).stroke(); for (let i = 1; i < 20; i++) linea(22, 19 + i * 0.25, 24, 19 + i * 0.25);   // la escalera
    doc.lineWidth(0.4).strokeColor('#999').dash(6, { space: 3 });   // los ejes
    for (const x of [20, 26, 32, 38, 44, 50]) linea(x, 8.5, x, 31.5);
    for (const y of [10, 18, 24, 30]) linea(18.5, y, 51.5, y);
    doc.undash().strokeColor('#222');
    doc.fillColor('#222').font('Helvetica');
    const rotulo = (nombre, num, x, y) => {   // el nombre encima y el codigo debajo, centrados en el centro del ambiente
      doc.fontSize(9); const w1 = doc.widthOfString(nombre); doc.text(nombre, X(x) - w1 / 2, Y(y) - 16, { lineBreak: false });
      doc.fontSize(10); const w2 = doc.widthOfString(num); doc.text(num, X(x) - w2 / 2, Y(y), { lineBreak: false });
    };
    if (conCodigos) { rotulo('HALL DE INGRESO', '101', 31.1, 14.1); rotulo('SALA DE ESPERA', '102', 45.975, 14.1); rotulo('CIRCULACION', '103', 35, 23.975); }
    else { doc.fontSize(9); for (const [t, x, y] of [['C-1', 26, 18], ['C-2', 38, 18], ['V-101', 32, 24], ['V-102', 44, 24]]) doc.text(t, X(x) + 4, Y(y) + 4, { lineBreak: false }); }
    doc.lineWidth(1.2).moveTo(1080, 120).lineTo(1080, 60).stroke().moveTo(1072, 76).lineTo(1080, 60).lineTo(1088, 76).stroke();   // el norte, arriba
    doc.fontSize(12).text('N', 1075, 40, { lineBreak: false });
    doc.lineWidth(1).rect(850, 700, 320, 120).stroke();
    doc.fontSize(13).text(titulo, 860, 712, { width: 300 });
    doc.fontSize(9).text('Escala 1:100', 860, 760, { lineBreak: false }).text(codigo, 860, 776, { lineBreak: false });
    doc.end();
  });
}

/** Un mundo de cajas [x0, y0, z0, x1, y1, z1] para la fisica pura: rayo(o, d, max) -> distancia al primer choque o null. */
function mundo(cajas) {
  return (o, d, max) => {
    let mejor = null;
    for (const c of cajas) {
      let t0 = 0, t1 = max, si = true;
      for (const [oo, dd, lo, hi] of [[o.x, d.x, c[0], c[3]], [o.y, d.y, c[1], c[4]], [o.z, d.z, c[2], c[5]]]) {
        if (Math.abs(dd) < 1e-12) { if (oo < lo || oo > hi) { si = false; break; } continue; }
        let a = (lo - oo) / dd, b = (hi - oo) / dd; if (a > b) { const t = a; a = b; b = t; }
        t0 = Math.max(t0, a); t1 = Math.min(t1, b); if (t0 > t1) { si = false; break; }
      }
      if (si && (mejor == null || t0 < mejor)) mejor = t0;
    }
    return mejor;
  };
}

(async () => {
  console.log('--- 1. El codigo ---');
  const vi = leer('public/js/modo-inmersivo.js'), mp = leer('public/js/modelos-planos.js'), pl = leer('public/js/planolink.js'), mx = leer('public/js/medidas-extra.js'), html = leer('public/index.html');
  ok(/function viGrafEnMovimiento\(P\) \{ return Object\.assign\(\{\}, P, \{ sao: false, aa: false, lineas: false, aristas: false \}\); \}/.test(vi) && /const VI_REPOSO = 350;/.test(vi) && /viGrafMovimiento\(INM\.camMovio, ts\);   \/\/ v1\.384/.test(vi),
     'BUENO mas fluido: con la camara en movimiento se apagan sombras de ambiente, suavizado, aristas y lineas (TODO el modelo se sigue dibujando) y vuelven a los 350 ms quieto');
  ok(/return Object\.assign\(base, \{ pr: viRatio\(1080, altoLienzo, base\.pr\) \}\);/.test(vi) && /function viAltoDibujo\(\)/.test(vi) && /function viGrafAlto\(\)/.test(vi) && /if \(dur > 80 && \+\+G\.lentos >= 3\)/.test(vi),
     '   y Bueno no pasa de Full HD (1080 pixeles reales de alto, con el alto del recorrido); si los cambios tardan en un equipo, se dejan quietos');
  ok(/const VI_PALETA = \[\s*\{ k: 'props', t: \['Ver', 'propiedades'\] \}, \{ k: 'inc', t: \['Lanzar', 'incidencia'\] \}, \{ k: 'ocultar', t: \['Ocultar', 'elemento'\] \},\s*\{ k: 'transp', t: \['Transparencia', 'de elemento'\] \}, \{ k: 'notas', t: \['Tomar', 'notas'\] \},[\s\S]{0,80}\{ k: 'ver1', t: \['Restablecer', 'último oculto'\] \}, \{ k: 'vertodos', t: \['Restablecer', 'todos'\] \}, \{ k: 'regla', t: \['Regla', 'medir'\] \},\s*\];/.test(vi),
     'la PALETA con 8: las 5 de siempre en su sitio + Restablecer ultimo oculto, Restablecer todos y Regla');
  ok(/else if \(k === 'ver1'\) viMuestraUltimo\(\);/.test(vi) && /const o = INM\.ocultos\.pop\(\);/.test(vi) && /else if \(k === 'vertodos'\) viMuestraTodos\(\);/.test(vi),
     '   restablecer: el ULTIMO oculto (el mas reciente) o TODOS (viewer.show, como "Mostrar ocultos")');
  ok(/ext\.options && Array\.isArray\(ext\.options\.measurementTypes\)/.test(vi) && /try \{ ext\.activate\(t\); R\.tipo = t; \}/.test(vi) && /const VI_REGLA_EXTRA = \[\['dist', 'Distancia mínima'\], \['area', 'Área de una cara'\], \['nota', 'Nota'\]\];/.test(vi) && /window\.__medidasExtra = \{[^}]*mxModo, mxLimpia \};/.test(mx),
     'la REGLA: los tipos de la regla de Autodesk que carga el visor (ext.activate, como su barra) y los del visor (medidas-extra.js: distancia minima, area de una cara, nota)');
  ok(/if \(c === 'KeyF'\) viVuela\(!INM\.volar\);/.test(vi) && /const r = rayo\(\{ x: n\.x, y: n\.y, z: cab \}, \{ x: 0, y: 0, z: 1 \}, dz \+ holg\);/.test(vi) && /const alturas = vuela \? \(C\.alturasVuelo/.test(vi),
     'el MODO AEREO (F): sube y baja con los rayos del visor hacia arriba y hacia abajo; de lado, los de siempre (y uno mas a la altura de la cabeza)');
  ok(vi.includes("'! ¿Quieres ver el plano donde te encuentras? Analizaré los planos del proyecto. Te avisaré en cuanto lo tenga.'") && vi.includes('Te recomiendo: usa los planos generales hasta que conozcas mejor el proyecto.') && /viHablaAsistente\(texto\);/.test(vi) && /iaBurbuja\('ia', texto\)/.test(vi),
     'MODELOS / PLANOS al entrar: la pregunta y la recomendacion, con la voz del asistente (asisHabla) y en su chat (iaBurbuja)');
  ok(/MP\.alAbrir = viPlanoElegido;/.test(vi) && /mpAlterna\(true, \{ sinFiltros: true \}\)/.test(vi) && /if \(typeof MP\.alAbrir === 'function'\) \{/.test(mp) && /!\(op && op\.sinFiltros\)/.test(mp),
     '   el panel Modelos / Planos de siempre (sin abrir Visor con filtros detras) y el plano elegido va al minimapa (MP.alAbrir)');
  ok(/const r = await calculaPorAmbientes\(page\);/.test(vi) && /const page = pagina \|\| await pdfDoc\.getPage\(pdfPage\);/.test(pl) && /fetch\('\/api\/archivo\?project='/.test(vi) && !/abrirPlano\(|anadePlano\(/.test(vi),
     '   el MINIMAPA: el PDF por la misma puerta (/api/archivo), dibujado con PDF.js y ubicado con el cotejo "Por ambientes" del enlace plano-modelo; nunca abre la ventana de planos');
  ok(/MP\.alAbrir = null;/.test(vi) && /try \{ viVozRestaura\(\); \} catch \(e\) \{\}/.test(vi) && /'visor-inmersivo-pregunta-planos'/.test(vi) && /const VI_CLAVE_VOZ = 'visor-inmersivo-voz';/.test(vi),
     'al salir: el panel de planos vuelve a lo de siempre y la voz del asistente como estaba; en la pausa: voz y pregunta se apagan (se recuerda en el equipo)');
  ok(/js\/modo-inmersivo\.js\?v=547/.test(html) && /js\/modelos-planos\.js\?v=547/.test(html) && /js\/planolink\.js\?v=547/.test(html) && /js\/medidas-extra\.js\?v=547/.test(html), 'token de cache 463');

  console.log('--- 2. Unidad ---');
  const V = require('./public/js/modo-inmersivo.js');
  ok(V.viGrafPreset('bueno', { pr: 2 }, 1080).pr === 1 && V.viGrafPreset('bueno', { pr: 2 }, 1440).pr === 0.75 && V.viGrafPreset('bueno', { pr: 1.25 }, 864).pr === 1.25 && V.viGrafPreset('bueno', { pr: 1 }, 720).pr === 1 && V.viGrafPreset('bueno', { pr: 1.5 }, 600).pr === 1.5,
     'Bueno hasta Full HD: pantalla 2K/4K o escala de Windows (pixelRatio 2 en 1080 px -> 1; en 1440 -> 0,75); donde no pasa de 1080 px reales, nada cambia (y nunca sube)');
  const P0 = { prog: false, sao: true, aa: true, sombra: true, reflejo: false, lineas: true, aristas: true, pr: 1.5 }, copia = JSON.stringify(P0), PM = V.viGrafEnMovimiento(P0);
  ok(JSON.stringify(PM) === JSON.stringify({ prog: false, sao: false, aa: false, sombra: true, reflejo: false, lineas: false, aristas: false, pr: 1.5 }) && JSON.stringify(P0) === copia && V.VI_REPOSO === 350,
     'Bueno en movimiento: el mismo dibujo completo (prog false) y resolucion, sin sombras de ambiente, suavizado, aristas ni lineas; lo de reposo queda intacto');
  // el vuelo, en un mundo de cajas: suelo (arriba en 0), losa encima (abajo en 3.5), un muro en x=10, un escalon de 25 cm (x 3-4),
  // una caja de 60 cm (x 6-7) y una viga a la altura de la cabeza (y 20-20.4, de 1.75 a 2.0 m)
  const rayo = mundo([[-50, -50, -1, 50, 50, 0], [-50, -50, 3.5, 50, 50, 3.65], [10, -50, 0, 10.2, 50, 3.5], [3, -50, 0, 4, 50, 0.25], [6, -50, 0, 7, 50, 0.6], [-50, 20, 1.75, 50, 20.4, 2.0]]);
  const E = (x, y, z, yaw) => ({ x, y, z, vz: 0, suelo: false, yaw: yaw || 0, pitch: 0, aliento: 1, agotado: false, corriendo: false, fase: 0, zSalto: null });
  const anda = (e, k, seg) => { let n = e; const pasos = Math.round(seg / 0.05); for (let i = 0; i < pasos; i++) n = V.viPaso(n, k, 0.05, rayo, 1, V.VI_CFG); return n; };
  const quieto = anda(E(0, 0, 1.0), { volar: true }, 1), cae = anda(E(0, 0, 1.0), {}, 1);
  ok(quieto.z === 1.0 && quieto.vz === 0 && quieto.posado === false && cae.z === 0 && cae.suelo === true, 'volando no hay gravedad: quieto en el aire se queda a 1,00 m (andando, cae al suelo)');
  const arriba = anda(E(0, 0, 0), { volar: true, sube: true }, 3);
  ok(cerca(arriba.z, 3.5 - 0.05 - (1.70 + 0.15), 1e-9) && arriba.techo === true, 'Espacio sube hasta que la cabeza llega a la losa: los pies a ' + arriba.z.toFixed(2) + ' m (losa a 3,50; cabeza 15 cm sobre los ojos y 5 cm de holgura)');
  const abajo = anda(arriba, { volar: true, baja: true }, 2);
  ok(abajo.z === 0 && abajo.posado === true, 'C baja hasta el suelo y ahi se posa (no lo atraviesa)');
  const escalon = anda(E(2.9, 0, 0), { volar: true, ad: true }, 0.25), caja = anda(E(5, 0, 0), { volar: true, ad: true }, 1), sobre = anda(E(6.5, 0, 2), { volar: true, baja: true }, 2);
  ok(cerca(escalon.x, 3.8, 1e-6) && escalon.z === 0.25 && escalon.posado === true && cerca(caja.x, 6 - 0.30, 1e-9) && caja.bloqueado === true && caja.z === 0 && sobre.z === 0.6 && sobre.posado === true,
     'a ras del suelo: un escalon bajo (25 cm) lo pasa posandose encima; una caja de 60 cm lo frena a 30 cm; bajando sobre ella, se posa en su tapa');
  const muro = anda(E(8, 0, 2.0), { volar: true, ad: true }, 1), viga = anda(E(0, 15, 0, Math.PI / 2), { volar: true, ad: true }, 2);
  ok(cerca(muro.x, 10 - 0.30, 1e-9) && muro.bloqueado === true && cerca(viga.y, 20 - 0.30, 1e-9),
     'volando tampoco atraviesa muros (se frena a 30 cm, a 2 m de altura) ni lo que hay a la altura de la cabeza (una viga a 1,75 m: x=' + muro.x.toFixed(2) + ', y=' + viga.y.toFixed(2) + ')');
  const lento = anda(E(-20, -20, 1), { volar: true, ad: true }, 0.5), rapido = anda(E(-20, -20, 1), { volar: true, ad: true, correr: true }, 0.5), subeR = anda(E(-20, -20, 0), { volar: true, sube: true, correr: true }, 0.25);
  ok(cerca(lento.x + 20, 1.8, 1e-9) && cerca(rapido.x + 20, 4.4, 1e-9) && rapido.aliento === 1 && cerca(subeR.z, 1.2, 1e-9),
     'volando: 3,6 m/s; con Shift 8,8 m/s sin gastar aliento; y sube al doble con Shift (' + (rapido.x + 20).toFixed(2) + ' m en medio segundo)');
  const sec8 = [[0, -60], [42, -42], [60, 0], [42, 42], [0, 60], [-42, 42], [-60, 0], [-42, -42], [5, 5]].map(([x, y]) => V.viPaletaSector(x, y, 8, 30));
  ok(JSON.stringify(sec8) === '[0,1,2,3,4,5,6,7,-1]' && V.VI_PALETA.length === 8 && V.VI_PAL.R0 < V.VI_PAL.rTexto && V.VI_PAL.rTexto < V.VI_PAL.R1 && V.VI_PAL.cursor <= V.VI_PAL.R1,
     'la paleta de 8: arriba Ver propiedades y en el sentido del reloj hasta Regla (arriba a la izquierda); en el centro, nada');

  console.log('--- 3. El visor REAL ---');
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
  const datos = fs.mkdtempSync(path.join(os.tmpdir(), 'v385-')), puerto = 40700 + Math.floor(Math.random() * 90);
  const env = Object.assign({}, process.env, { PORT: String(puerto), DATOS_DIR: datos, HORA_CIERRE: '24', HORA_APERTURA: '0', ADMIN_USER: 'admin', ADMIN_PASS: 'clave-de-prueba', APS_API_BASE: 'http://127.0.0.1:' + aps.address().port, PRUEBA_SESION: '1' });
  delete env.GH_TOKEN; delete env.GH_REPO;
  const envoltorio = path.join(process.cwd(), '_srv-prueba-v385.js');
  fs.writeFileSync(envoltorio, leer('server.js').replace("const API_BASE = 'https://developer.api.autodesk.com';", "const API_BASE = process.env.APS_API_BASE || 'https://developer.api.autodesk.com';"));
  const pr = cp.spawn(process.execPath, [envoltorio], { env, cwd: process.cwd() }); let log = ''; pr.stdout.on('data', t => { log += t; }); pr.stderr.on('data', t => { log += t; });
  const pide = (rt) => new Promise((res) => { const q = http.request({ host: '127.0.0.1', port: puerto, path: rt, timeout: 5000, agent: false }, (x) => { x.resume(); x.on('end', () => res(x.statusCode)); }); q.on('error', () => res(0)); q.end(); });
  let listo = false; for (let i = 0; i < 60 && !listo; i++) { await new Promise(r => setTimeout(r, 500)); listo = (await pide('/acceso')) === 200; }
  ok(listo, 'el servidor arranca'); if (!listo) console.log(log.slice(-1500));
  const tres = threeMin();
  if (!tres) { console.log('FALTA three.js r71 para la biblioteca de mentira (sin red a npm)'); fallos++; }
  let R = null;
  const SALIDA = process.env.V385_CAPTURAS || (fs.existsSync('/mnt/user-data/outputs') ? '/mnt/user-data/outputs' : '');
  if (listo && tres) {
    const libRuta = path.join(datos, 'viewer3D.min.js'); fs.writeFileSync(libRuta, tres + '\n;\n' + VISOR_FALSO);
    fs.writeFileSync(path.join(datos, 'plano-ar.pdf'), await plano(true, 'PLANTA GENERAL DEL PRIMER NIVEL - SECHURA', '100017-CNSG001-131-01-DR-AR-000001'));
    fs.writeFileSync(path.join(datos, 'plano-ee.pdf'), await plano(false, 'PLANTA DE ESTRUCTURAS DEL PRIMER NIVEL', '100017-CNSG001-131-01-DR-EE-000101'));
    const sesion = JSON.stringify({ project: '100017-E.S. SECHURA', docs: [{ id: IFED, name: '100017-CNSG001-131-ZZ-MD-BM-100001.nwd', urn: b64(VFED), project: '100017-E.S. SECHURA', proj: 'b.p1' }],
      nav: { hub: 'b.h1', project: 'b.p1', projectName: '100017-E.S. SECHURA' } });
    const conf = { B: 'http://127.0.0.1:' + puerto, LIB: libRuta, SES: sesion, TRABAJADOR: path.join(process.cwd(), 'public', 'vendor', 'pdf.worker.min.js'), CAP: SALIDA,
      AR: path.join(datos, 'plano-ar.pdf'), EE: path.join(datos, 'plano-ee.pdf') };
    fs.writeFileSync(path.join(datos, 'conf.json'), JSON.stringify(conf));
    fs.writeFileSync(path.join(datos, 'v.py'), String.raw`from playwright.sync_api import sync_playwright
import json,sys,time,base64,struct
from urllib.parse import urlparse, parse_qs
C=json.load(open(sys.argv[1])); B=C["B"]; LIB=open(C["LIB"]).read(); CAP=C.get("CAP") or ""
PDF_AR=open(C["AR"],"rb").read(); PDF_EE=open(C["EE"],"rb").read()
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
def hueco(pg):
  # lo que quedo SIN DIBUJAR (transparente) en la pantalla: None = nada (como en la v1.383, por las ventanas sobre el 3D)
  try:
    from PIL import Image
    import io
  except Exception: return "sin PIL"
  im=Image.open(io.BytesIO(pg.screenshot())).convert("RGBA")
  return im.getchannel("A").point(lambda v: 255 if v<255 else 0).getbbox()
def limpia(pg):
  pg.evaluate("() => { const a = document.querySelector('#viHud .vi-aviso'); if (a) a.textContent = ''; }")
def suelta(pg):
  # el cursor libre para usar las ventanas (como Tab); con el raton capturado, el clic iria a la vista
  pg.evaluate("() => { if (document.pointerLockElement) __inmersivo.viSuelta('cursor'); }"); pg.wait_for_timeout(300)
# el indice de documentos del proyecto (el de Modelos / Planos): 5 planos y una memoria
U="urn:adsk.wipprod:dm.lineage:"
FILAS=[{"id":U+"PLANO-AR-1","name":"100017-CNSG001-131-01-DR-AR-000001.pdf","desc":"275. Planta General Del Primer Nivel - Sechura","ruta":"02_SHARED/02.04_RIBA 4/02.04.02_AR/02.04.02.02_DR","vers":3,"mod":"2026-09-01","ext":"pdf"},
 {"id":U+"PLANO-AR-2","name":"100017-CNSG001-131-01-DR-AR-000002.pdf","desc":"276. Planta del Primer Nivel - Sector 2","ruta":"02_SHARED/02.04_RIBA 4/02.04.02_AR/02.04.02.02_DR","vers":2,"mod":"2026-09-01","ext":"pdf"},
 {"id":U+"PLANO-EE-1","name":"100017-CNSG001-131-01-DR-EE-000101.pdf","desc":"Planta General de Estructuras del Primer Nivel","ruta":"02_SHARED/02.04_RIBA 4/02.04.03_EE","vers":1,"mod":"2026-09-01","ext":"pdf"},
 {"id":U+"PLANO-MD-1","name":"100017-CNSG001-131-01-DR-MD-000001.pdf","desc":"Plano General de Equipamiento - Primer Nivel","ruta":"02_SHARED/02.04_RIBA 4/02.04.09_MD","vers":1,"mod":"2026-09-01","ext":"pdf"},
 {"id":U+"PLANO-AR-10","name":"100017-CNSG001-131-02-DR-AR-000010.pdf","desc":"280. Planta General Del Segundo Nivel - Sechura","ruta":"02_SHARED/02.04_RIBA 4/02.04.02_AR","vers":1,"mod":"2026-09-01","ext":"pdf"},
 {"id":U+"MEM-AR","name":"100017-CNSG001-131-ZZ-MD-AR-000001.pdf","desc":"Memoria descriptiva de arquitectura","ruta":"02_SHARED/02.04_RIBA 4/02.04.02_AR","vers":1,"mod":"2026-09-01","ext":"pdf"}]
muestras=b"\x00\x00"*800
WAV=base64.b64encode(b"RIFF"+struct.pack("<I",36+len(muestras))+b"WAVEfmt "+struct.pack("<IHHIIHH",16,1,1,8000,16000,2,16)+b"data"+struct.pack("<I",len(muestras))+muestras).decode()
HABLA=[]; ARCHIVO={}
def indice(rt): rt.fulfill(status=200, content_type="application/json", body=json.dumps({"hay":True,"filas":FILAS,"cuando":int(time.time()*1000),"carpetas":120,"motor":"servidor","completo":True,"noLeidas":0}))
def archivo(rt):
  q=parse_qs(urlparse(rt.request.url).query); item=(q.get("item") or [""])[0]
  if not q.get("prueba"): ARCHIVO[item]=ARCHIVO.get(item,0)+1
  b = PDF_EE if "PLANO-EE" in item else PDF_AR
  rt.fulfill(status=200, content_type="application/pdf", headers={"Content-Length": str(len(b))}, body=b)
def habla(rt):
  try: HABLA.append(json.loads(rt.request.post_data or "{}").get("texto",""))
  except Exception: pass
  rt.fulfill(status=200, content_type="application/json", body=json.dumps({"audio": WAV, "mime":"audio/wav"}))
EL=r"""(n) => { const t = models[0].getInstanceTree(); const m = viewer._escena.mallas.find(o => (t.getNodeName(t.getNodeParentId(o.userData.dbId)) || '').indexOf(n) === 0); if (!m) return null; return { hoja: m.userData.dbId, el: t.getNodeParentId(m.userData.dbId), x: m.position.x, y: m.position.y, z: m.position.z }; }"""
OPS=r"""() => ({ ops: [...document.querySelectorAll('#viPaleta .vi-pal-op')].map(g => [...g.querySelectorAll('text')].map(t => t.textContent).join(' ') + (g.classList.contains('off') ? ' [off]' : '')), info: document.querySelector('#viPaleta .vi-pal-info').innerText.replace(/\s+/g, ' '), vis: !document.getElementById('viPaleta').classList.contains('hidden') })"""
ESTADO=r"""() => { const V = __inmersivo.INM, e = V.e, h = document.getElementById('viHud'); return { x: +e.x.toFixed(3), y: +e.y.toFixed(3), z: +e.z.toFixed(3), volar: V.volar, posado: e.posado, techo: !!e.techo, bloq: !!e.bloqueado, suelo: !!e.suelo, nivel: V.nivel, hudNivel: h.querySelector('.vi-nivel').innerText, cota: h.querySelector('.vi-cota').innerText, modo: h.querySelector('.vi-modo').innerText.replace(/\s+/g, ' '), ayuda: h.querySelector('.vi-ayuda').innerText.replace(/\s+/g, ' '), aviso: h.querySelector('.vi-aviso').innerText, mapaTit: (document.querySelector('#viMapa .vi-mapa-tit') || {}).innerText || '' }; }"""
LLEVA=r"""(p) => { const V = __inmersivo.INM, e = V.e; e.x = p[0]; e.y = p[1]; e.z = p[2]; e.yaw = p[3]; e.pitch = p[4] || 0; e.vz = 0; e.posado = undefined; if (!V.volar) e.suelo = true; return true; }"""
MAPA=r"""() => { const M = __inmersivo.INM.mapa, el = document.getElementById('viMapa'), r = el.getBoundingClientRect(), cv = el.querySelector('.vi-mapa-lienzo'), s = document.getElementById('pdfSplit');
  return M ? { id: M.id, estado: M.estado, calib: !!M.calib, info: M.calibInfo, motivo: M.motivo, pxm: M.pxm, img: M.img ? [M.img.width, M.img.height] : null, ultimo: M.ultimo, sigue: M.sigue, zf: M.zf, libre: M.libre, grande: M.grande,
    vis: !el.classList.contains('hidden'), claseGrande: el.classList.contains('grande'), rect: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)], lienzo: [cv.clientWidth, cv.clientHeight],
    tit: el.querySelector('.vi-mapa-tit').innerText, pie: el.querySelector('.vi-mapa-pie').innerText, flotante: el.dataset.flotante || '', resize: getComputedStyle(el).resize,
    mp: !!document.getElementById('mpVentana') && !document.getElementById('mpVentana').classList.contains('hidden'), split: !!s && !s.classList.contains('hidden'),
    planosApp: (typeof planos !== 'undefined') ? planos.length : -1, visorPlanos: window.__visorPlanos, panel: __inmersivo.INM.panel, lock: !!document.pointerLockElement, dicho: (__inmersivo.INM.dichos || []).slice(-1)[0] || '' } : null; }"""
with sync_playwright() as p:
  b=p.chromium.launch(); ctx=b.new_context(viewport={"width":1280,"height":720})
  ctx.add_init_script("window.__visorFalsoOpciones = { edificio: true, mobiliario: true, progresivo: true, proyecta: true };")   # (proyecta: las notas de la regla se ven donde van)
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
  pg.goto(B+"/acceso"); pg.evaluate("s => localStorage.setItem('visor_session', s)", C["SES"])
  pg.goto(B+"/?entrar=1&interfaz=nueva")
  R["tIndice"]=espera(pg, "() => typeof props !== 'undefined' && props.byParam && props.byParam.get(CANON_PREFIX + 'Nivel') && !indiceEnMarcha && models.length > 0 && typeof allRooms !== 'undefined' && allRooms.length >= 4", 90000)
  if R["tIndice"] is not None:
   try:
    pg.wait_for_timeout(2500)   # (que el visor termine de aplicar sus ajustes de arranque)
    # Graficos en Bueno (lo que se prueba); una pantalla con pixelRatio 2 (2K/4K o la escala de Windows); la voz del asistente apagada en el visor
    pg.evaluate("() => { localStorage.setItem('visor-inmersivo-graficos', JSON.stringify({ modo: 'bueno', det: {} })); ['visor-inmersivo-pregunta-planos', 'visor-inmersivo-voz', 'vbim.asis.voz'].forEach(k => localStorage.removeItem(k)); viewer.impl.glrenderer().setPixelRatio(2); }")
    # quien abriria la ventana de planos del visor (no debe pasar en el recorrido)
    R["espias"]=pg.evaluate("() => { window.__visorPlanos = 0; for (const n of ['abrirPlano', 'anadePlano']) { const f = window[n]; if (typeof f === 'function') window[n] = function () { window.__visorPlanos++; return f.apply(this, arguments); }; } return { abrir: typeof abrirPlano, anade: typeof anadePlano, planos: typeof planos !== 'undefined' ? planos.length : -1, filtros: (typeof modulosOn !== 'undefined') ? modulosOn.has('filtros') : null }; }")
    R["fotoAntes"]=pg.evaluate("() => __inmersivo.viGrafFoto()")
    R["ocultosVisor"]=pg.evaluate("() => viewer._ocultos.size")
    # ---------------- a) al entrar: la pregunta (voz y mensaje), el analisis y los resultados ----------------
    # (cuando entra cada mensaje al chat del asistente, con el reloj de la pagina: con el equipo cargado, mirar desde fuera se atrasa)
    pg.evaluate("() => { window.__hist = []; const h = document.getElementById('iaHist'); if (h) new MutationObserver((ms) => { for (const m of ms) for (const n of m.addedNodes) window.__hist.push([performance.now(), (n.textContent || '').slice(0, 80)]); }).observe(h, { childList: true }); }")
    pg.click("#btnInmersivo")
    t0=time.time()
    R["tJuego"]=espera(pg, "() => __inmersivo.INM.fase === 'juego'", 30000)
    R["grafEntra"]=pg.evaluate("() => ({ nivel: __inmersivo.INM.graf.nivel, foto: __inmersivo.viGrafFoto(), alto: __inmersivo.viAltoDibujo(), pr: __visorFalso.pixelRatio.slice(-3) })")
    espera(pg, "() => (__inmersivo.INM.dichos || []).some(t => /Quieres ver el plano/.test(t))", 15000)
    R["tPregunta"]=round(time.time()-t0, 2)
    R["pregunta"]=pg.evaluate("() => ({ dichos: (__inmersivo.INM.dichos || []).slice(), globo: document.querySelector('#viCompa .vi-compa-dice').innerText, voz: localStorage.getItem('vbim.asis.voz') })")
    espera(pg, "() => __inmersivo.INM.planos && __inmersivo.INM.planos.anunciado", 25000)
    R["tAnuncio"]=round(time.time()-t0, 2)
    pg.wait_for_timeout(900)
    R["planos"]=pg.evaluate(r"""() => { const w = document.getElementById('mpVentana'), q = w && w.querySelector('[data-mpplano]'), r = q && q.getBoundingClientRect(), e = r && document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return { vis: !!w && !w.classList.contains('hidden'), z: w && getComputedStyle(w).zIndex, encima: !!e && w.contains(e), tits: w && [...w.querySelectorAll('.mp-tit')].map(x => x.innerText.replace(/\s+/g, ' ')), chips: w && [...w.querySelectorAll('.mp-chip.on')].map(x => x.innerText.replace(/\s+/g, ' ')),
        esp: w && [...w.querySelectorAll('.mp-esp.on .mp-cod')].map(x => x.innerText), esps: w && [...w.querySelectorAll('.mp-esp .mp-cod')].map(x => x.innerText), lista: w && [...w.querySelectorAll('[data-mpplano]')].map(x => x.getAttribute('data-mpplano')),
        dichos: (__inmersivo.INM.dichos || []).slice(), panel: __inmersivo.INM.panel, lock: !!document.pointerLockElement, hist: [...document.querySelectorAll('#iaHist > div')].map(d => d.textContent.replace(/\s+/g, ' ')),
        globo: document.querySelector('#viCompa .vi-compa-dice').innerText, voz: localStorage.getItem('vbim.asis.voz'), filtros: (typeof modulosOn !== 'undefined') ? modulosOn.has('filtros') : null }; }""")
    R["habla1"]=list(HABLA)
    R["histT"]=pg.evaluate("() => window.__hist.slice()")
    R["preguntado"]=pg.evaluate("() => __inmersivo.INM.planos && __inmersivo.INM.planos.preguntado")
    limpia(pg); foto(pg, "v1.384-inmersivo-planos.png")
    # ---------------- b) el plano general de arquitectura -> el MINIMAPA ----------------
    pg.click('#mpVentana [data-mpplano="'+U+'PLANO-AR-1"]')
    R["tMapa"]=espera(pg, "() => __inmersivo.INM.mapa && __inmersivo.INM.mapa.estado === 'listo'", 25000)
    pg.wait_for_timeout(700)
    R["mapa"]=pg.evaluate(MAPA)
    R["dichosMapa"]=pg.evaluate("() => (__inmersivo.INM.dichos || []).slice()")
    # donde estan los codigos 101, 102 y 103 en la imagen del plano (PDF.js, a la escala del minimapa) y donde pone el mapa al
    # personaje parado en el centro de cada ambiente del modelo, mirando al norte
    R["rotulos"]=pg.evaluate(r"""async () => { const M = __inmersivo.INM.mapa; const r = await fetch('/api/archivo?project=b.p1&prueba=1&item=' + encodeURIComponent('urn:adsk.wipprod:dm.lineage:PLANO-AR-1')); const d = await pdfLib().getDocument({ data: await r.arrayBuffer() }).promise; const p = await d.getPage(1); const t = await p.getTextContent(); const vp = p.getViewport({ scale: M.vp.scale }); const out = {}; for (const it of t.items) { const s = (it.str || '').trim(); if (/^10[123]$/.test(s)) out[s] = vp.convertToViewportPoint(it.transform[4], it.transform[5]); } try { d.destroy(); } catch (e) {} return out; }""")
    R["marca"]=pg.evaluate("() => { const V = __inmersivo, e = V.INM.e, g = { x: e.x, y: e.y, yaw: e.yaw }, out = {}; for (const [k, x, y] of [['101', 31.1, 14.1], ['102', 45.975, 14.1], ['103', 35, 23.975]]) { e.x = x; e.y = y; e.yaw = Math.PI / 2; out[k] = V.viMapaJugador(); } e.x = g.x; e.y = g.y; e.yaw = g.yaw; return out; }")
    # ---------------- c) caminar: el minimapa te sigue; y BUENO aligerado en movimiento ----------------
    yaw0=pg.evaluate("() => __inmersivo.INM.e.yaw")
    pg.mouse.click(640, 360); pg.wait_for_timeout(500)   # (seguir caminando: captura el raton)
    R["sigueLock"]=pg.evaluate("(y) => ({ lock: !!document.pointerLockElement, panel: __inmersivo.INM.panel, pal: !!__inmersivo.INM.pal, giro: __inmersivo.INM.e.yaw - y })", yaw0)
    # el salto falso de Chrome (cientos de pixeles en un evento, al capturar o soltar el raton) no gira; un movimiento de verdad, si
    pg.wait_for_timeout(1200)   # (que se asiente: al capturar el raton la vista pudo moverse un poco)
    R["salto"]=pg.evaluate("() => { const V = __inmersivo.INM, c = viewer.impl.canvas, d0 = V.dyaw; c.dispatchEvent(new PointerEvent('pointermove', { movementX: 640, movementY: 360, bubbles: true, pointerType: 'mouse' })); const d1 = V.dyaw; c.dispatchEvent(new PointerEvent('pointermove', { movementX: 20, movementY: 0, bubbles: true, pointerType: 'mouse' })); return { salto: d1 - d0, normal: V.dyaw - d1, bloqueado: V.bloqueado }; }")
    pg.wait_for_timeout(1200)   # (y que pase el giro de prueba de 20 px: se empieza a caminar con la vista quieta)
    pg.evaluate("() => { __visorFalso.graf.length = 0; __visorFalso.lineas.length = 0; window.__cm0 = __inmersivo.INM.graf.cambiosMov; }")
    R["u0"]=pg.evaluate("() => __inmersivo.INM.mapa.ultimo")
    pg.keyboard.down("w"); pg.wait_for_timeout(700)
    R["grafMov"]=pg.evaluate("() => ({ foto: __inmersivo.viGrafFoto(), enMov: __inmersivo.INM.graf.enMov, nivel: __inmersivo.INM.graf.nivel })")
    pg.wait_for_timeout(1900); pg.keyboard.up("w")
    pg.wait_for_timeout(1100)
    R["grafQuieto"]=pg.evaluate("() => { const G = __inmersivo.INM.graf; return { foto: __inmersivo.viGrafFoto(), enMov: G.enMov, base: G.base, graf: __visorFalso.graf.slice(), lineas: __visorFalso.lineas.slice(), cambios: G.cambiosMov - window.__cm0, dur: G.durCambios.slice(), agilNo: G.agilNo }; }")
    R["u1"]=pg.evaluate("() => __inmersivo.INM.mapa.ultimo")
    # el aligerado no va y viene en cada cuadro: 30 cuadros moviendose (cada 16 ms), 200 ms quieto y luego 400 ms quieto (en un
    # solo paso, sin que corra el recorrido entre medias)
    R["histeresis"]=pg.evaluate("() => { const V = __inmersivo, G = V.INM.graf, L = __visorFalso.graf, t0 = performance.now() + 10000; if (G.enMov) V.viGrafMovimiento(false, t0); const n0 = L.length, enMov = []; for (let i = 0; i < 30; i++) { V.viGrafMovimiento(true, t0 + 100 + i * 16); enMov.push(G.enMov); } const t1 = t0 + 100 + 29 * 16; V.viGrafMovimiento(false, t1 + 200); const a200 = G.enMov; V.viGrafMovimiento(false, t1 + 400); return { cambios: L.slice(n0), enMov: enMov.every(x => x), a200, a400: G.enMov }; }")
    R["lienzo"]=pg.evaluate("() => { const c = document.querySelector('#viMapa .vi-mapa-lienzo'); return [c.clientWidth, c.clientHeight]; }")
    # (para la foto, ya dentro del hall: este navegador de prueba, sin tarjeta grafica, dibuja 2 o 3 cuadros por segundo y se anda despacio)
    pg.evaluate(LLEVA, [31.6, 12.4, 0.15, 1.5707963]); pg.wait_for_timeout(1200)
    limpia(pg); foto(pg, "v1.384-inmersivo-minimapa.png")
    R["mapaHueco"]=hueco(pg)
    # ---------------- d) M: el mapa en grande (y la rueda, el doble clic); M o Esc lo devuelven ----------------
    yaw1=pg.evaluate("() => __inmersivo.INM.e.yaw")
    pg.keyboard.press("m"); pg.wait_for_timeout(700)
    R["grande"]=pg.evaluate(MAPA)
    R["giroGrande"]=pg.evaluate("(y) => __inmersivo.INM.e.yaw - y", yaw1)
    limpia(pg); foto(pg, "v1.384-inmersivo-mapa-grande.png")
    c=pg.evaluate("() => { const r = document.querySelector('#viMapa .vi-mapa-lienzo').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }")
    pg.mouse.move(c["x"], c["y"]); pg.mouse.wheel(0, -240); pg.wait_for_timeout(300)
    R["rueda"]=pg.evaluate("() => ({ zf: __inmersivo.INM.mapa.zf, libre: __inmersivo.INM.mapa.libre, menu: __inmersivo.INM.menu })")
    pg.mouse.dblclick(c["x"], c["y"]); pg.wait_for_timeout(300)
    R["doble"]=pg.evaluate("() => ({ zf: __inmersivo.INM.mapa.zf, libre: __inmersivo.INM.mapa.libre, pal: !!__inmersivo.INM.pal })")
    pg.keyboard.press("m"); pg.wait_for_timeout(600)
    R["chico"]=pg.evaluate(MAPA)
    pg.keyboard.press("m"); pg.wait_for_timeout(400); pg.keyboard.press("Escape"); pg.wait_for_timeout(500)
    R["escMapa"]=pg.evaluate("() => ({ grande: document.getElementById('viMapa').classList.contains('grande'), menu: __inmersivo.INM.menu })")
    # ---------------- e) otro plano desde el minimapa: el de estructuras (sin codigos de ambiente) y de vuelta el general ----------------
    suelta(pg)
    pg.click('#viMapa [data-vi="mapa-planos"]'); pg.wait_for_timeout(500)
    R["otroPanel"]=pg.evaluate("() => ({ mp: !document.getElementById('mpVentana').classList.contains('hidden'), alAbrir: typeof MP.alAbrir })")
    pg.click('#mpVentana [data-mpesp="EE"]'); pg.wait_for_timeout(300)
    pg.click('#mpVentana [data-mpplano="'+U+'PLANO-EE-1"]')
    R["tEE"]=espera(pg, "() => __inmersivo.INM.mapa && __inmersivo.INM.mapa.id === 'urn:adsk.wipprod:dm.lineage:PLANO-EE-1' && __inmersivo.INM.mapa.estado === 'listo'", 25000)
    pg.wait_for_timeout(500)
    R["ee"]=pg.evaluate(MAPA)
    suelta(pg)
    pg.click('#viMapa [data-vi="mapa-planos"]'); pg.wait_for_timeout(500)
    pg.click('#mpVentana [data-mpesp="AR"]'); pg.wait_for_timeout(300)
    pg.click('#mpVentana [data-mpplano="'+U+'PLANO-AR-1"]')
    R["tAR2"]=espera(pg, "() => __inmersivo.INM.mapa && __inmersivo.INM.mapa.id === 'urn:adsk.wipprod:dm.lineage:PLANO-AR-1' && __inmersivo.INM.mapa.estado === 'listo'", 15000)
    pg.wait_for_timeout(400)
    R["ar2"]=pg.evaluate(MAPA)
    R["archivo"]=dict(ARCHIVO)
    # ---------------- f) la PALETA con 8: ocultar tres, restablecer el ultimo, todos ----------------
    suelta(pg)
    def paleta(nombre):
      i=pg.evaluate(EL, nombre)
      pg.evaluate("(i) => __inmersivo.viPaletaAbre(0, i.hoja, { x: i.x, y: i.y, z: i.z }, 640, 360)", i); pg.wait_for_timeout(200)
      return i
    mos=paleta("Mostrador de recepción")
    R["pal0"]=pg.evaluate(OPS)
    pg.keyboard.press("3"); pg.wait_for_timeout(250)
    sil=paleta("Silla de oficina"); pg.keyboard.press("3"); pg.wait_for_timeout(250)
    rel=paleta("Reloj de pared"); pg.keyboard.press("3"); pg.wait_for_timeout(250)
    R["tres"]=pg.evaluate("() => __inmersivo.INM.ocultos.map(o => o.nom)")
    R["mos"]=mos; R["sil"]=sil; R["rel"]=rel
    pan=paleta("Panel informativo")
    R["pal3"]=pg.evaluate(OPS)
    q=pg.evaluate("() => { const t = document.querySelector('#viPaleta .vi-pal-op[data-vipal=\"5\"] text'); const r = t.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }")
    pg.mouse.move(q["x"], q["y"]); pg.wait_for_timeout(200)
    R["hover6"]=pg.evaluate("(q) => { const e = document.elementFromPoint(q.x, q.y); const g = e && e.closest ? e.closest('[data-vipal]') : null; return g ? g.getAttribute('data-vipal-k') : null; }", q)
    limpia(pg); foto(pg, "v1.384-inmersivo-paleta.png")
    RAYO="(r) => { const h = __inmersivo.viRayo({ x: r.x, y: 16.0, z: r.z }, { x: 0, y: 1, z: 0 }, 10, null); const t = models[0].getInstanceTree(); return h ? (t.getNodeName(t.getNodeParentId(h.hit.dbId)) || '').replace(/ \\[\\d+\\]$/, '') + ' a ' + h.dist.toFixed(2) + ' m' : null; }"
    R["rayoOculto"]=pg.evaluate(RAYO, rel)   # (desde el hall hacia el reloj: oculto, el rayo pasa y da en el tabique)
    pg.mouse.click(q["x"], q["y"]); pg.wait_for_timeout(400)
    R["ver1"]=pg.evaluate("(r) => ({ ocultos: __inmersivo.INM.ocultos.map(o => o.nom), aviso: document.querySelector('#viHud .vi-aviso').innerText, dice: document.querySelector('#viCompa .vi-compa-dice').innerText, visto: !viewer._ocultos.has(r.el) && !viewer._ocultos.has(r.hoja), mostrado: __visorFalso.mostrados.slice(-1)[0], pal: !!__inmersivo.INM.pal })", rel)
    R["rayoReloj"]=pg.evaluate(RAYO, rel)
    paleta("Panel informativo"); pg.keyboard.press("7"); pg.wait_for_timeout(400)
    R["todos"]=pg.evaluate("(t) => ({ ocultos: __inmersivo.INM.ocultos.length, aviso: document.querySelector('#viHud .vi-aviso').innerText, dice: document.querySelector('#viCompa .vi-compa-dice').innerText, quedan: t.filter(i => viewer._ocultos.has(i.el) || viewer._ocultos.has(i.hoja)).length, puertas: __inmersivo.INM.abiertas.size })", [mos, sil, rel])
    paleta("Panel informativo")
    R["pal0b"]=pg.evaluate(OPS)
    pg.keyboard.press("6"); pg.wait_for_timeout(300)
    R["ver1Nada"]=pg.evaluate("() => ({ aviso: document.querySelector('#viHud .vi-aviso').innerText, pal: !!__inmersivo.INM.pal })")
    # ---------------- g) la REGLA: todos los tipos de medicion del visor sobre el recorrido ----------------
    paleta("Panel informativo"); pg.keyboard.press("8"); pg.wait_for_timeout(500)
    REGLA=r"""() => { const w = document.getElementById('viRegla'), R = __inmersivo.INM.regla, mi = document.querySelector('#viHud .vi-mira'); return { vis: !w.classList.contains('hidden'), regla: R ? { tipo: R.tipo, extra: R.extra } : null, autodesk: [...w.querySelectorAll('[data-vi-rg]')].map(b => b.innerText + (b.classList.contains('on') ? '*' : '')), visor: [...w.querySelectorAll('[data-vi-rgx]')].map(b => b.innerText + (b.classList.contains('on') ? '*' : '')), txt: w.querySelector('.vi-rg-txt').innerText, medir: __visorFalso.medir.slice(), mx: window.__medidasExtra.MX.modo, panel: __inmersivo.INM.panel, lock: !!document.pointerLockElement, clic: document.querySelector('#viHud .vi-clic').innerText, claseHtml: document.documentElement.classList.contains('vi-regla'), cruz: mi ? getComputedStyle(mi).display : '', menu: __inmersivo.INM.menu, flotante: w.dataset.flotante || '', resize: getComputedStyle(w).resize, pal: !!__inmersivo.INM.pal }; }"""
    R["regla"]=pg.evaluate(REGLA)
    pg.mouse.click(600, 330); pg.wait_for_timeout(300); pg.mouse.click(700, 380); pg.wait_for_timeout(300)
    R["reglaClics"]=pg.evaluate(REGLA)
    pg.click('#viRegla [data-vi-rg="angle"]'); pg.wait_for_timeout(250)
    R["angulo"]=pg.evaluate(REGLA)
    pg.evaluate("() => { window.prompt = () => 'Revisar junta'; }")
    pg.click('#viRegla [data-vi-rgx="nota"]'); pg.wait_for_timeout(250)
    R["notaModo"]=pg.evaluate(REGLA)
    pg.mouse.click(640, 360); pg.wait_for_timeout(800)
    R["nota"]=pg.evaluate("() => ({ etq: [...document.querySelectorAll('.mx-etq')].map(e => { const r = e.getBoundingClientRect(); return [e.textContent, getComputedStyle(e).zIndex, Math.round(r.left + r.width / 2), Math.round(r.bottom), e.style.visibility]; }), mx: window.__medidasExtra.MX.modo, extra: __inmersivo.INM.regla && __inmersivo.INM.regla.extra, on: [...document.querySelectorAll('#viRegla [data-vi-rgx].on')].length, pal: !!__inmersivo.INM.pal })")
    pg.click('#viRegla [data-vi-rg="distance"]'); pg.wait_for_timeout(250)
    limpia(pg); foto(pg, "v1.384-inmersivo-regla.png")
    R["reglaHueco"]=hueco(pg)
    pg.click('#viRegla [data-vi-rgx="dist"]'); pg.wait_for_timeout(250)
    R["distModo"]=pg.evaluate("() => window.__medidasExtra.MX.modo")
    pg.keyboard.press("Escape"); pg.wait_for_timeout(700)
    R["escExtra"]=pg.evaluate(REGLA)
    pg.click('#viRegla [data-vi-rg="distance"]'); pg.wait_for_timeout(250)
    n0=pg.evaluate("() => __visorFalso.medir.length")
    a0=pg.evaluate("() => [__inmersivo.INM.e.x, __inmersivo.INM.e.y, __inmersivo.INM.e.yaw]")
    pg.keyboard.down("s"); pg.wait_for_timeout(800); pg.keyboard.up("s"); pg.wait_for_timeout(200)
    pg.mouse.move(640, 360); pg.mouse.down(); pg.mouse.move(760, 360, steps=8); pg.mouse.up(); pg.wait_for_timeout(400)
    a1=pg.evaluate("() => [__inmersivo.INM.e.x, __inmersivo.INM.e.y, __inmersivo.INM.e.yaw]")
    R["reglaAnda"]={"antes": a0, "despues": a1, "medir": pg.evaluate("(n) => __visorFalso.medir.slice(n)", n0)}
    pg.mouse.click(560, 400); pg.wait_for_timeout(400)
    R["clicTras"]=pg.evaluate("(n) => __visorFalso.medir.slice(n)", n0)
    pg.click('#viRegla [data-vi="regla-borra"]'); pg.wait_for_timeout(300)
    R["borra"]=pg.evaluate("() => ({ medir: __visorFalso.medir.slice(-1)[0], etq: document.querySelectorAll('.mx-etq').length })")
    pg.click('#viRegla [data-vi="regla-listo"]'); pg.wait_for_timeout(600)
    R["listo"]=pg.evaluate(REGLA)
    paleta("Panel informativo"); pg.keyboard.press("8"); pg.wait_for_timeout(500)
    pg.keyboard.press("Escape"); pg.wait_for_timeout(500)
    R["escRegla"]=pg.evaluate(REGLA)
    # ---------------- h) el MODO AEREO: F, Espacio sube, C baja; sin atravesar losas, techos ni muros ----------------
    pg.evaluate(LLEVA, [30, 15, 0.15, 1.5707963])   # (en el hall, bajo la losa del segundo nivel, mirando al norte)
    pg.wait_for_timeout(500)
    R["v0"]=pg.evaluate(ESTADO)
    pg.keyboard.press("f"); pg.wait_for_timeout(300)
    R["v1"]=pg.evaluate(ESTADO)
    pg.keyboard.down("Space"); pg.wait_for_timeout(2500)
    R["v2"]=pg.evaluate(ESTADO)   # (mientras se pulsa: la cabeza contra la losa)
    pg.keyboard.up("Space"); pg.wait_for_timeout(300)
    pg.keyboard.down("w"); pg.wait_for_timeout(1800)
    R["v3"]=pg.evaluate(ESTADO)
    pg.keyboard.up("w"); pg.wait_for_timeout(200)
    pg.keyboard.down("c"); pg.wait_for_timeout(2500); pg.keyboard.up("c"); pg.wait_for_timeout(200)
    R["v4"]=pg.evaluate(ESTADO)
    pg.evaluate(LLEVA, [24.5, 21, 2.0, 0])   # (por el hueco de la escalera, hasta la cubierta)
    pg.keyboard.down("Space"); pg.wait_for_timeout(3500)
    R["v5"]=pg.evaluate(ESTADO)
    pg.keyboard.up("Space"); pg.wait_for_timeout(200)
    pg.keyboard.down("w"); pg.wait_for_timeout(2000); pg.keyboard.up("w"); pg.wait_for_timeout(900)
    R["v6"]=pg.evaluate(ESTADO)
    pg.keyboard.press("f"); pg.wait_for_timeout(2500)
    R["v7"]=pg.evaluate(ESTADO)
    # la foto: volando sobre la marquesina del ingreso, en tercera persona
    pg.evaluate(LLEVA, [29, 6.0, 7.5, 1.0, -0.4]); pg.keyboard.press("f"); pg.wait_for_timeout(300)
    pg.keyboard.press("v"); pg.wait_for_timeout(1200)
    R["vFoto"]=pg.evaluate(ESTADO)
    limpia(pg); foto(pg, "v1.384-inmersivo-volar.png")
    pg.keyboard.press("v"); pg.wait_for_timeout(300)
    pg.keyboard.press("f"); pg.wait_for_timeout(2200)
    pg.evaluate(LLEVA, [45, 20, 3.65, 0]); pg.keyboard.press("f"); pg.wait_for_timeout(200)
    pg.keyboard.down("w"); pg.wait_for_timeout(3500)
    R["v8"]=pg.evaluate(ESTADO)
    pg.keyboard.up("w"); pg.wait_for_timeout(200)
    pg.evaluate(LLEVA, [-30, 20, 5, 0]); pg.wait_for_timeout(300)
    pg.keyboard.press("f"); pg.wait_for_timeout(300)
    R["v9"]=pg.evaluate(ESTADO)
    pg.evaluate(LLEVA, [35, 20, 4.2, 0]); pg.keyboard.press("f"); pg.wait_for_timeout(1500)
    R["v10"]=pg.evaluate(ESTADO)
    # ---------------- i) la pausa: modo aereo, planos, voz y pregunta ----------------
    pg.evaluate("() => __inmersivo.viMenu(true)"); pg.wait_for_timeout(300)
    BOTONES="() => [...document.querySelectorAll('#viMenu button[data-vi]')].map(b => b.innerText)"
    R["menu"]=pg.evaluate("() => ({ botones: [...document.querySelectorAll('#viMenu button[data-vi]')].map(b => b.innerText), info: document.querySelector('#viMenu .vi-menu-info').innerText.replace(/\\s+/g, ' ') })")
    pg.click('#viMenu button[data-vi="voz"]'); pg.wait_for_timeout(200)
    R["vozNo"]={"botones": pg.evaluate(BOTONES), "clave": pg.evaluate("() => localStorage.getItem('visor-inmersivo-voz')")}
    nh=len(HABLA)
    pg.evaluate("() => __inmersivo.viCompaAnuncia('Prueba sin voz: solo el mensaje.')"); pg.wait_for_timeout(1500)
    R["sinVoz"]={"habla": len(HABLA)-nh, "dicho": pg.evaluate("() => __inmersivo.INM.dichos.slice(-1)[0]"), "hist": pg.evaluate("() => [...document.querySelectorAll('#iaHist > div')].some(d => /Prueba sin voz/.test(d.textContent))")}
    pg.click('#viMenu button[data-vi="voz"]'); pg.wait_for_timeout(200)
    R["vozSi"]={"botones": pg.evaluate(BOTONES), "clave": pg.evaluate("() => localStorage.getItem('visor-inmersivo-voz')")}
    pg.click('#viMenu button[data-vi="pregunta"]'); pg.wait_for_timeout(200)
    R["preguntaNo"]={"botones": pg.evaluate(BOTONES), "clave": pg.evaluate("() => localStorage.getItem('visor-inmersivo-pregunta-planos')")}
    pg.click('#viMenu button[data-vi="volar"]'); pg.wait_for_timeout(300)
    R["menuVuela"]={"botones": pg.evaluate(BOTONES), "volar": pg.evaluate("() => __inmersivo.INM.volar")}
    pg.click('#viMenu button[data-vi="volar"]'); pg.wait_for_timeout(1200)
    R["menuAterriza"]=pg.evaluate("() => ({ volar: __inmersivo.INM.volar, z: __inmersivo.INM.e.z })")
    pg.click('#viMenu button[data-vi="planos"]'); pg.wait_for_timeout(600)
    R["menuPlanos"]=pg.evaluate("() => ({ mp: !document.getElementById('mpVentana').classList.contains('hidden'), menu: __inmersivo.INM.menu, panel: __inmersivo.INM.panel, lock: !!document.pointerLockElement, alAbrir: typeof MP.alAbrir })")
    pg.click('#mpVentana [data-mp="cerrar"]'); pg.wait_for_timeout(300)
    # ---------------- j) SALIR: todo como estaba ----------------
    pg.evaluate("() => __inmersivo.viMenu(true)"); pg.wait_for_timeout(250)
    pg.click('#viMenu button[data-vi="salir"]'); pg.wait_for_timeout(900)
    R["salida"]=pg.evaluate("() => { const s = document.getElementById('pdfSplit'); return { activo: __inmersivo.INM.activo, voz: localStorage.getItem('vbim.asis.voz'), alAbrir: MP.alAbrir, mp: !document.getElementById('mpVentana').classList.contains('hidden'), hud: !!document.getElementById('viHud'), regla: document.documentElement.classList.contains('vi-regla'), foto: __inmersivo.viGrafFoto(), previo: localStorage.getItem('visor-inmersivo-previo'), ocultos: viewer._ocultos.size, visorPlanos: window.__visorPlanos, planos: typeof planos !== 'undefined' ? planos.length : -1, split: !!s && !s.classList.contains('hidden'), filtros: (typeof modulosOn !== 'undefined') ? modulosOn.has('filtros') : null, etq: document.querySelectorAll('.mx-etq').length, medir: __visorFalso.medir.slice(-1)[0] }; }")
    # ---------------- k) otra vez, con "Preguntar por el plano al entrar: no" ----------------
    nh=len(HABLA)
    pg.click("#btnInmersivo")
    espera(pg, "() => __inmersivo.INM.fase === 'juego'", 30000)
    R["tSaludo2"]=espera(pg, "() => /Te acompaño en el recorrido/.test(document.querySelector('#viCompa .vi-compa-dice').innerText)", 12000)
    pg.wait_for_timeout(1500)
    R["sinPregunta"]=pg.evaluate("() => ({ planos: __inmersivo.INM.planos, dichos: __inmersivo.INM.dichos.slice(), mp: !document.getElementById('mpVentana').classList.contains('hidden'), mapa: !!__inmersivo.INM.mapa })")
    R["sinPregunta"]["habla"]=len(HABLA)-nh
    pg.evaluate("() => __inmersivo.viMenu(true)"); pg.wait_for_timeout(250)
    pg.click('#viMenu button[data-vi="salir"]'); pg.wait_for_timeout(700)
    pg.evaluate("() => localStorage.removeItem('visor-inmersivo-pregunta-planos')")
    R["habla"]=list(HABLA)
   except Exception as x:
    R["excepcion"]=str(x)[:600]
    try: R["estado"]=pg.evaluate("() => ({ fase: __inmersivo.INM.fase, panel: __inmersivo.INM.panel, menu: __inmersivo.INM.menu, pal: !!__inmersivo.INM.pal, regla: __inmersivo.INM.regla, mapa: __inmersivo.INM.mapa && __inmersivo.INM.mapa.estado, dichos: __inmersivo.INM.dichos })")
    except Exception: pass
  b.close()
print(json.dumps(R, default=str))
`);
    const corre = (args, ms) => new Promise((res) => { const h = cp.spawn('python3', args); let o = '', e2 = ''; h.stdout.on('data', t => { o += t; }); h.stderr.on('data', t => { e2 += t; }); const t = setTimeout(() => { h.kill(); }, ms); h.on('close', () => { clearTimeout(t); res({ o, e: e2 }); }); });
    const sal = await corre([path.join(datos, 'v.py'), path.join(datos, 'conf.json')], 900000);
    try { R = JSON.parse(sal.o.trim().split('\n').pop()); } catch (e) { console.log(sal.o.slice(-1500) + sal.e.slice(-3000)); }
  }
  if (R) {
    if (process.env.V385_DEBUG) console.log(JSON.stringify(R, null, 1).slice(0, 30000));
    ok(R.tIndice != null, 'el visor abre el federado (el edificio con su mobiliario) y arma su indice');
    if (R.excepcion) ok(false, 'la prueba en el navegador se corto: ' + R.excepcion.slice(0, 300) + ' ' + JSON.stringify(R.estado || {}).slice(0, 400));
    const U = 'urn:adsk.wipprod:dm.lineage:';
    console.log('   a) Al entrar: la pregunta, el analisis y los resultados');
    const PREG = '¡Hola, Erick! ¿Quieres ver el plano donde te encuentras? Analizaré los planos del proyecto. Te avisaré en cuanto lo tenga.';
    const RES = 'Listo: encontré 4 planos del primer nivel en 3 especialidades. Elige el plano que quieras usar. Te recomiendo: usa los planos generales hasta que conozcas mejor el proyecto.';
    const Pg = R.pregunta || {}, Pl = R.planos || {};
    ok(R.tJuego != null && (Pg.dichos || [])[0] === PREG && Pg.globo === PREG, 'el asistente pregunta al entrar, en su globo delante: "' + ((Pg.dichos || [])[0] || '') + '"');
    const sinEsp = (s) => String(s || '').replace(/\s+/g, '');
    const hablado = sinEsp((R.habla1 || []).join(' '));
    ok(hablado.includes(sinEsp(PREG.replace(/^¡Hola, Erick! /, ''))) && Pg.voz === '1' && (Pl.hist || []).some(t => t.includes('¿Quieres ver el plano donde te encuentras?')),
       '   y lo dice por VOZ (la del asistente: ' + (R.habla1 || []).length + ' tramos pedidos a /api/habla) y por MENSAJE (queda en su chat)');
    ok((Pl.dichos || [])[1] === RES && Pl.globo === RES && hablado.includes(sinEsp('usa los planos generales hasta que conozcas mejor el proyecto')) && (Pl.hist || []).some(t => t.includes('usa los planos generales')),
       'analiza los planos del proyecto y avisa (voz y mensaje): "' + ((Pl.dichos || [])[1] || '') + '"');
    const hT = R.histT || [], tP = (hT.find(h => /Quieres ver el plano/.test(h[1])) || [])[0], tR = (hT.find(h => /^Listo: encontré/.test(h[1])) || [])[0];
    ok(tP > 0 && R.preguntado > 0 && tR - R.preguntado >= 4150, '   la respuesta llega despues de la pregunta, sin pisarla (' + ((tR - R.preguntado) / 1000).toFixed(1) + ' s despues; en el chat del asistente, una debajo de la otra)');
    ok(Pl.vis && +Pl.z >= 9650 && Pl.encima && JSON.stringify(Pl.esp) === '["AR"]' && /^Primer nivel/.test((Pl.chips || [])[0] || '') && (Pl.chips || []).length === 1 && JSON.stringify(Pl.lista) === JSON.stringify([U + 'PLANO-AR-1', U + 'PLANO-AR-2']) && JSON.stringify((Pl.esps || []).slice().sort()) === '["AR","EE","MD"]',
       'los RESULTADOS en el panel Modelos / Planos de siempre, ENCIMA del recorrido: el nivel donde estas, Arquitectura primero, su plano general y el de sector (' + (Pl.tits || []).join(' | ').slice(0, 120) + ')');
    ok(Pl.panel === 'planos' && Pl.lock === false && Pl.filtros === (R.espias || {}).filtros, '   con el cursor libre para elegir (y sin abrir Visor con filtros detras)');
    console.log('   b) El plano elegido: el MINIMAPA');
    const Ma = R.mapa || {}, Ro = R.rotulos || {}, Mk = R.marca || {};
    ok(R.tMapa != null && Ma.vis && !Ma.mp && Ma.visorPlanos === 0 && !Ma.split && Ma.planosApp === (R.espias || {}).planos,
       'al elegir el plano general NO se abre la ventana de planos del visor (ni la lista de planos): aparece como minimapa y el panel se cierra');
    ok(Ma.lienzo && Ma.lienzo[0] >= 440 && Ma.lienzo[1] >= 270 && Ma.rect[2] >= 440 && Ma.rect[3] >= 320 && (Ma.img || [])[0] === 3000 && Ma.flotante === '1' && Ma.resize === 'both',
       '   un minimapa bien visible (' + (Ma.lienzo || []).join(' x ') + ' px en una pantalla de 1280 x 720; el plano a ' + (Ma.img || []).join(' x ') + ' px para acercarlo), que se mueve y se agranda');
    ok(/^AR · 275\. Planta General Del Primer Nivel - Sechura$/.test(Ma.tit || '') && /Tú: el punto azul/.test(Ma.pie || ''), '   con su titulo ("' + Ma.tit + '") y su ayuda ("' + Ma.pie + '")');
    ok(Ma.calib && Ma.info && Ma.info.usados === 3 && Ma.info.medio <= 0.05, 'TE UBICA en el plano: los codigos de ambiente del plano (101, 102, 103) coinciden con los del modelo (' + JSON.stringify(Ma.info) + ', el cotejo "Por ambientes" del enlace plano-modelo)');
    const errs = ['101', '102', '103'].map(k => (Mk[k] && Ro[k]) ? Math.hypot(Mk[k].x - Ro[k][0], Mk[k].y - Ro[k][1]) : 1e9), peor = Math.max(...errs), pxm = Ma.pxm || 1;
    const angOk = ['101', '102', '103'].every(k => Mk[k] && Math.abs(Mk[k].ang + Math.PI / 2) < 0.02);
    ok(peor < 0.25 * pxm && angOk, '   parado en el centro de cada ambiente, el punto cae sobre su codigo en el plano (a ' + (peor / pxm * 100).toFixed(1) + ' cm como mucho) y, mirando al norte, el cono apunta arriba como el norte del plano');
    ok(((R.dichosMapa || []).slice(-1)[0] || '').startsWith('Listo: «275. Planta General Del Primer Nivel - Sechura» está en tu mapa. Te ubiqué en el plano: el punto azul eres tú y el cono, hacia donde miras.'),
       '   y el asistente lo dice: "' + ((R.dichosMapa || []).slice(-1)[0] || '').slice(0, 140) + '"');
    const u0 = R.u0 || {}, u1 = R.u1 || {}, Li = R.lienzo || [0, 0];
    const Sl = R.salto || {};
    ok((R.sigueLock || {}).lock === true && Math.abs((R.sigueLock || {}).giro) < 0.01 && Math.abs(R.giroGrande || 0) < 0.01 && Sl.bloqueado === true && Sl.salto === 0 && cerca(Sl.normal, -20 * 0.0022, 1e-9),
       'capturar y soltar el raton no gira la vista: el salto falso de Chrome (640 px en un evento) se descarta; un movimiento de verdad (20 px) si gira');
    ok((R.sigueLock || {}).lock === true && !(R.sigueLock || {}).pal && u1.y < u0.y - 50 && cerca(u1.sx, Li[0] / 2, 1) && cerca(u1.sy, Li[1] / 2, 1),
       'al caminar, el minimapa te SIGUE: el punto avanza por el plano (' + Math.round(u0.y - u1.y) + ' px hacia el norte) y se queda en el centro del minimapa');
    ok(R.mapaHueco === null || R.mapaHueco === 'sin PIL', '   y el modelo se sigue viendo alrededor del minimapa (ninguna franja sin dibujar)' + (R.mapaHueco && R.mapaHueco !== 'sin PIL' ? ': ' + JSON.stringify(R.mapaHueco) : ''));
    const Gr = R.grande || {}, Rd = R.rueda || {}, Db = R.doble || {}, Ch = R.chico || {}, Es = R.escMapa || {};
    ok(Gr.claseGrande && Gr.rect[2] >= 0.8 * 1280 && Gr.rect[3] >= 0.75 * 720 && Gr.panel === 'mapa' && Gr.lock === false && Gr.sigue === false,
       'M: el mapa en GRANDE (' + (Gr.rect || []).slice(2).join(' x ') + ' px, el plano entero) con el cursor libre');
    ok(cerca(Rd.zf, 1.18, 0.001) && Rd.libre === true && Rd.menu === false && Db.zf === 1 && Db.libre === false && Db.pal === false, '   la rueda acerca (x' + Rd.zf + ') alrededor del cursor y el doble clic lo vuelve a encuadrar');
    ok(!Ch.claseGrande && Ch.panel === '' && Ch.sigue === true && !Es.grande && Es.menu === false, '   M otra vez (o Esc) lo devuelve a minimapa (Esc no abre la pausa)');
    const Ee = R.ee || {}, A2 = R.ar2 || {}, Ar = R.archivo || {};
    ok((R.otroPanel || {}).mp && (R.otroPanel || {}).alAbrir === 'function' && R.tEE != null && Ee.calib === false && /coinciden/.test(Ee.motivo || '') && /^Sin tu ubicación/.test(Ee.pie || '') && Ee.ultimo === null && /No pude ubicarte en este plano/.test(Ee.dicho || ''),
       'otro plano desde el minimapa (el de estructuras, sin codigos de ambiente): se ve, pero sin ubicarte, y se dice por que: "' + (Ee.pie || '').slice(0, 110) + '"');
    ok(R.tAR2 != null && A2.calib && Ar[U + 'PLANO-AR-1'] === 1 && Ar[U + 'PLANO-EE-1'] === 1 && A2.visorPlanos === 0, '   y de vuelta el general: ya estaba en memoria (cada PDF se bajo una sola vez: ' + JSON.stringify(Ar).replace(/urn:adsk\.wipprod:dm\.lineage:/g, '') + ')');
    console.log('   c) Bueno, mas fluido');
    const Ge = R.grafEntra || {}, Fa = R.fotoAntes || {}, Gm = R.grafMov || {}, Gq = R.grafQuieto || {};
    ok(Ge.nivel === 'bueno' && Fa.pr === 2 && cerca(Ge.foto.pr, 1080 / 720, 0.01) && Ge.alto === 720 && Ge.foto.prog === false,
       'Bueno en una pantalla con pixelRatio 2 (2K/4K o escala de Windows): dibuja hasta Full HD (pixelRatio ' + (Ge.foto || {}).pr + ' en 720 px de alto = 1080 pixeles reales) y TODO el modelo en cada cuadro');
    ok(Gm.enMov === true && Gm.foto.sao === false && Gm.foto.aa === false && Gm.foto.lineas === false && Gm.foto.prog === false,
       'caminando: sin sombras de ambiente, suavizado ni lineas, pero con el dibujo completo (nada desaparece): ' + JSON.stringify(Gm.foto));
    ok(Gq.enMov === false && Gq.foto.sao === Fa.sao && Gq.foto.aa === Fa.aa && Gq.foto.lineas === Fa.lineas && Gq.foto.prog === false && Gq.graf.slice(-1)[0] === 'calidad:' + Fa.sao + ',' + Fa.aa && Gq.lineas.slice(-1)[0] === !Fa.lineas,
       '   al detenerte vuelve todo como lo tiene el visor (' + Gq.graf.join(', ') + ' · lineas ' + JSON.stringify(Gq.lineas) + ')');
    const Hi = R.histeresis || {};
    ok(JSON.stringify(Hi.cambios) === JSON.stringify((Fa.sao || Fa.aa) ? ['calidad:false,false', 'calidad:' + Fa.sao + ',' + Fa.aa] : []) && Hi.enMov === true && Hi.a200 === true && Hi.a400 === false && Gq.agilNo === false && (Gq.dur || []).every(d => d < 80),
       '   no va y viene en cada cuadro: un cambio al empezar a moverte y otro a los 0,35 s quieto (30 cuadros moviendote: ' + JSON.stringify(Hi.cambios) + '), y cada cambio es rapido (' + JSON.stringify(Gq.dur) + ' ms)');
    console.log('   d) La paleta con 8');
    const OPS8 = ['Ver propiedades 1', 'Lanzar incidencia 2', 'Ocultar elemento 3', 'Transparencia de elemento 4', 'Tomar notas 5', 'Restablecer último oculto 6', 'Restablecer todos 7', 'Regla medir 8'];
    const P0b = R.pal0 || {}, P3 = R.pal3 || {};
    ok(JSON.stringify(P0b.ops) === JSON.stringify(OPS8.map((o, i) => (i === 5 || i === 6) ? o + ' [off]' : o)) && /clic · 1-8 · Esc/.test(P0b.info || ''),
       'la paleta trae las 8 opciones en su orden; sin nada oculto, las de restablecer se ven apagadas ("' + (P0b.info || '') + '")');
    ok(JSON.stringify(R.tres) === '["Mostrador de recepción","Silla de oficina","Reloj de pared"]' && JSON.stringify(P3.ops) === JSON.stringify(OPS8.map((o, i) => i === 6 ? 'Restablecer todos (3) 7' : o)),
       '   con tres elementos ocultos se encienden, y "todos" dice cuantos: ' + JSON.stringify((P3.ops || []).slice(5, 7)));
    const V1 = R.ver1 || {};
    ok(R.hover6 === 'ver1' && JSON.stringify(V1.ocultos) === '["Mostrador de recepción","Silla de oficina"]' && V1.visto && V1.mostrado === (R.rel || {}).el && !V1.pal && /Se ve otra vez «Reloj de pared» · quedan 2 oculto\(s\)/.test(V1.aviso || '') && /«Reloj de pared» se ve otra vez/.test(V1.dice || ''),
       '6 · Restablecer ultimo oculto (clic en la opcion): vuelve el RELOJ (el ultimo que se oculto); los otros dos siguen ocultos: "' + V1.aviso + '"');
    ok(/^Tabique 15 cm a 2\.00 m$|^Muro básico a 2\.00 m$/.test(R.rayoOculto || '') && R.rayoReloj === 'Reloj de pared a 1.96 m', '   y vuelve a ser solido: el rayo desde el hall ya no pasa al tabique ("' + R.rayoOculto + '") sino que da en el reloj ("' + R.rayoReloj + '")');
    const To = R.todos || {};
    ok(To.ocultos === 0 && To.quedan === 0 && /2 elemento\(s\) visibles otra vez/.test(To.aviso || '') && /los 2 elementos ocultos se ven otra vez/.test(To.dice || ''),
       '7 · Restablecer todos: los que quedaban (el mostrador y la silla) se ven otra vez; ninguno de los tres sigue oculto en el visor (las puertas abiertas al pasar siguen a lo suyo: ' + To.puertas + ')');
    ok(JSON.stringify((R.pal0b || {}).ops) === JSON.stringify(P0b.ops) && /No hay elementos ocultos/.test((R.ver1Nada || {}).aviso || ''), '   sin ocultos, otra vez apagadas; y si se elige igual, lo dice: "' + (R.ver1Nada || {}).aviso + '"');
    console.log('   e) La regla');
    const Rg = R.regla || {};
    ok(Rg.vis && JSON.stringify(Rg.autodesk) === '["Distancia*","Ángulo","Área","Arco","Llamada","Calibrar"]' && JSON.stringify(Rg.visor) === '["Distancia mínima","Área de una cara","Nota"]' && (Rg.medir || []).slice(-1)[0] === 'activa:distance',
       '8 · Regla: TODOS los tipos de medicion del visor: los de Autodesk ' + JSON.stringify(Rg.autodesk) + ' y los que agrego el visor ' + JSON.stringify(Rg.visor) + '; empieza en Distancia');
    ok(Rg.panel === 'regla' && Rg.lock === false && Rg.claseHtml && Rg.cruz === 'none' && /^Regla: clic en el modelo para medir/.test(Rg.clic || '') && Rg.flotante === '1' && Rg.resize === 'both' && !Rg.pal,
       '   en una ventana que se mueve y se agranda, con el cursor libre (sin la cruz) y la indicacion: "' + Rg.clic + '"');
    const Rc = R.reglaClics || {};
    ok((Rc.medir || []).filter(x => x === 'clic:distance').length === 2 && !Rc.pal && Rc.menu === false, '   los clics en el modelo son de la regla de Autodesk (2 puntos de distancia), no abren la paleta');
    const An = R.angulo || {};
    ok((An.medir || []).slice(-1)[0] === 'activa:angle' && An.txt === 'Ángulo: clic en tres puntos (el del medio es el vértice)' && (An.autodesk || []).includes('Ángulo*'), '   Angulo: "' + An.txt + '"');
    const Nm = R.notaModo || {}, No = R.nota || {};
    ok((Nm.medir || []).slice(-1)[0] === 'apaga' && Nm.mx === 'nota' && (Nm.visor || []).includes('Nota*') && No.etq && No.etq.length === 1 && No.etq[0][0] === 'Revisar junta' && +No.etq[0][1] >= 9100 && cerca(No.etq[0][2], 640, 60) && No.etq[0][3] > 100 && No.etq[0][3] < 400 && No.etq[0][4] === 'visible' && No.mx === '' && No.extra === '' && No.on === 0 && !No.pal,
       '   Nota (la del visor): se apaga la de Autodesk, clic en el modelo y la nota queda anclada ENCIMA del recorrido ("' + ((No.etq || [[]])[0][0] || '') + '"); luego la regla queda lista para otra');
    const Ex = R.escExtra || {};
    ok(R.distModo === 'dist' && Ex.mx === '' && Ex.regla && Ex.regla.extra === '' && Ex.vis && Ex.menu === false, '   Distancia minima (del visor) se activa; Esc la cancela sin cerrar la regla ni abrir la pausa');
    const Ra = R.reglaAnda || {}, a0 = Ra.antes || [0, 0, 0], a1 = Ra.despues || [0, 0, 0];
    ok(Math.hypot(a1[0] - a0[0], a1[1] - a0[1]) > 0.3 && Math.abs(a1[2] - a0[2]) > 0.1 && !(Ra.medir || []).some(x => /^clic/.test(x)) && (R.clicTras || []).filter(x => x === 'clic:distance').length === 1,
       '   con la regla abierta se sigue ANDANDO (W A S D: ' + Math.hypot(a1[0] - a0[0], a1[1] - a0[1]).toFixed(2) + ' m) y arrastrando se MIRA (sin medir); un clic, si mide');
    ok(R.reglaHueco === null || R.reglaHueco === 'sin PIL', '   y el modelo se ve alrededor de la ventana de la regla (ninguna franja sin dibujar)');
    ok((R.borra || {}).medir === 'borra' && (R.borra || {}).etq === 0, '"Borrar medidas": las de Autodesk y las notas del visor');
    const Lt = R.listo || {}, Er = R.escRegla || {};
    ok(!Lt.vis && Lt.regla === null && !Lt.claseHtml && (Lt.medir || []).slice(-1)[0] === 'apaga' && Lt.panel === '' && Lt.lock === true,
       '"Listo" cierra la regla (apaga la de Autodesk) y se vuelve a caminar con el raton capturado');
    ok(!Er.vis && Er.regla === null && Er.menu === false && Er.panel === 'cursor', '   y Esc tambien la cierra (sin abrir la pausa)');
    console.log('   f) El modo aereo');
    const v0 = R.v0 || {}, v1 = R.v1 || {}, v2 = R.v2 || {}, v3 = R.v3 || {}, v4 = R.v4 || {}, v5 = R.v5 || {}, v6 = R.v6 || {}, v7 = R.v7 || {}, v8 = R.v8 || {}, v9 = R.v9 || {}, v10 = R.v10 || {};
    ok(v0.volar === false && v1.volar === true && /^Modo aéreo/.test(v1.modo || '') && /Espacio: subir · C: bajar · Shift: más rápido · F: aterrizar/.test(v1.ayuda || '') && /Modo aéreo: Espacio sube/.test(v1.aviso || ''),
       'F: MODO AEREO, con su aviso, su marca en pantalla y la ayuda: "' + (v1.ayuda || '').slice(0, 150) + '"');
    ok(cerca(v2.z, 3.5 - 0.05 - 1.85, 0.011) && v2.techo && /^Volando · pies a \+1\.60 m/.test(v2.cota || ''), 'Espacio: sube hasta que la cabeza toca la losa del segundo nivel (pies a ' + v2.z + ' m; losa a 3,50) y no la atraviesa ("' + v2.cota + '")');
    ok(v3.y > 17 && v3.y < 17.75 && v3.bloq, '   hacia el fondo del hall: se frena antes del tabique (y = ' + v3.y + '; el tabique en 18, el reloj en 17,96)');
    ok(v4.z === 0.15 && v4.posado === true, 'C: baja hasta el piso del hall (0,15) y se posa');
    ok(cerca(v5.z, 7.0 - 0.05 - 1.85, 0.011) && v5.techo, 'por el hueco de la escalera sube hasta la cubierta (pies a ' + v5.z + ' m; la cubierta a 7,00)');
    ok(v6.x > 27 && v6.z === v5.z && v6.nivel === 'Segundo Nivel' && v6.hudNivel === 'SEGUNDO NIVEL' && /^De otro nivel · AR · 275\./.test(v6.mapaTit || ''),
       '   y sobre la losa del segundo nivel: el HUD dice "' + v6.hudNivel + '" y el minimapa avisa que su plano es de otro nivel ("' + (v6.mapaTit || '').slice(0, 40) + '...")');
    ok(v7.volar === false && cerca(v7.z, 3.65, 0.001) && v7.suelo && !/Modo aéreo/.test(v7.modo || ''), 'F otra vez: ATERRIZA en la losa del segundo nivel (3,65) y vuelve a caminar');
    ok(cerca(v8.x, 49.8 - 0.30, 0.011) && v8.bloq && v8.volar === true, 'volando contra el muro exterior: se frena a 30 cm (x = ' + v8.x + '; el muro en 49,80)');
    ok((R.vFoto || {}).volar === true && cerca((R.vFoto || {}).z, 7.5, 0.001), '   (y en el aire sobre la marquesina del ingreso, donde no hay nada: ni sube ni cae)');
    ok(v9.volar === true && /No hay suelo debajo/.test(v9.aviso || '') && v10.volar === false && cerca(v10.z, 3.65, 0.001), 'fuera del modelo no aterriza ("' + v9.aviso + '"); de vuelta sobre el edificio, si');
    console.log('   g) La pausa');
    const Mn = R.menu || {}, bot = Mn.botones || [];
    ok(bot.includes('Modo aéreo: no (F)') && bot.includes('Planos de este nivel (Modelos / Planos · M)') && bot.includes('Voz del asistente: sí') && bot.includes('Preguntar por el plano al entrar: sí'),
       'la pausa: "Modo aereo: no (F)", "Planos de este nivel (Modelos / Planos · M)", "Voz del asistente: si" y "Preguntar por el plano al entrar: si"');
    ok(/Paleta: clic sobre un elemento \(teclas 1-8\)/.test(Mn.info || '') && /Volar \(F\):/.test(Mn.info || '') && /Mapa \(M\):/.test(Mn.info || '') && /mientras te mueves se apagan las sombras de ambiente/.test(Mn.info || ''),
       '   y su informacion cuenta la paleta de 8, volar, el mapa y lo de Bueno en movimiento');
    const Sv = R.sinVoz || {};
    ok((R.vozNo || {}).clave === 'no' && ((R.vozNo || {}).botones || []).includes('Voz del asistente: no') && Sv.habla === 0 && Sv.dicho === 'Prueba sin voz: solo el mensaje.' && Sv.hist && (R.vozSi || {}).clave === 'si',
       '"Voz del asistente: no": el asistente solo escribe (ningun audio pedido); se recuerda en el equipo y se vuelve a encender');
    ok((R.preguntaNo || {}).clave === 'no' && ((R.preguntaNo || {}).botones || []).includes('Preguntar por el plano al entrar: no'), '"Preguntar por el plano al entrar: no" (se recuerda en el equipo)');
    ok(((R.menuVuela || {}).botones || []).includes('Modo aéreo: sí (F)') && (R.menuVuela || {}).volar === true && (R.menuAterriza || {}).volar === false, '"Modo aereo" desde la pausa: vuela y aterriza');
    ok((R.menuPlanos || {}).mp && (R.menuPlanos || {}).menu === false && (R.menuPlanos || {}).panel === 'planos' && (R.menuPlanos || {}).lock === false && (R.menuPlanos || {}).alAbrir === 'function', '"Planos de este nivel" abre Modelos / Planos encima del recorrido, con el cursor libre para elegir (el plano elegido iria al minimapa)');
    console.log('   h) Al salir, y la proxima vez');
    const Sa = R.salida || {};
    ok(Sa.activo === false && Sa.voz === null && Sa.alAbrir === null && !Sa.mp && !Sa.hud && !Sa.regla && Sa.etq === 0, 'al SALIR: la voz del asistente vuelve a como estaba (apagada), el panel de planos a lo de siempre y no queda ni el mapa ni la regla');
    ok(JSON.stringify(Sa.foto) === JSON.stringify(Fa) && Sa.previo === null && Sa.ocultos === R.ocultosVisor, '   el visor con SUS ajustes de dibujo (pixelRatio ' + (Sa.foto || {}).pr + ' otra vez) y lo oculto como estaba');
    ok(Sa.visorPlanos === 0 && Sa.planos === (R.espias || {}).planos && !Sa.split && Sa.filtros === (R.espias || {}).filtros, '   en todo el recorrido la ventana de planos del visor NO se abrio (ni se cargo ningun plano en ella)');
    const Sp = R.sinPregunta || {};
    ok(R.tSaludo2 != null && Sp.planos === null && (Sp.dichos || []).length === 0 && !Sp.mp && Sp.habla === 0, 'con "Preguntar por el plano al entrar: no", la proxima vez solo saluda (sin pregunta, sin panel y sin voz)');
    ok(!(R.err || []).length, 'sin errores de JavaScript en el visor' + ((R.err || []).length ? ': ' + R.err.join(' | ').slice(0, 300) : ''));
    const avisos = (R.consola || []).filter(t => /inmersivo/.test(t));
    ok(!avisos.length, 'y sin avisos del modo inmersivo en la consola' + (avisos.length ? ': ' + avisos.join(' | ').slice(0, 300) : ''));
  } else if (listo && tres) ok(false, 'el visor corre en el navegador');
  pr.kill(); aps.close(); try { fs.unlinkSync(envoltorio); } catch (e) {}
  fs.rmSync(datos, { recursive: true, force: true });
  if (fallos) { console.log('\n== ' + fallos + ' FALLOS =='); process.exit(1); }
  console.log('\n== v1.384 EN ORDEN ==');
})();
