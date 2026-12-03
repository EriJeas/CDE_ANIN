/*
 * BATERIA v1.380 — MODELOS / PLANOS RECONOCE TODOS LOS PLANOS, Y EL MODO INMERSIVO.
 *
 * Lo que pidio Erick: (1) "Modelos/Planos reconocio 2 planos del primer nivel; con el modulo Documentos encuentro muchos
 * mas"; (2) un MODO INMERSIVO (boton en la barra, junto a Incidencias): como un videojuego, "aparece un personaje en la
 * entrada principal", la vista a 1.70 m, en primera persona, para recorrer el proyecto.
 *   1. El codigo.
 *   2. Unidad: la fisica del personaje (andar, paredes, escalones y escaleras, caer, saltar, aliento) en un mundo de cajas;
 *      la entrada por su texto; el rumbo; los sectores con varias letras; un plano una vez (la copia de la etapa vigente);
 *      el nombre de una especialidad por sus descripciones; el indice antiguo (600 carpetas).
 *   3. El servidor: el indice de documentos lo recorre ENTERO (650 carpetas antes de las de planos, una que responde 429),
 *      uno a la vez por proyecto, con el formato de siempre; y la entrada fijada del modo inmersivo (guardar/leer/quitar).
 *   4. El visor REAL (app.js, interfaz-nueva.js, modelos-planos.js, modo-inmersivo.js... tal cual) con un Autodesk de mentira
 *      que DIBUJA un edificio (un centro de salud de dos niveles) y un Forma de mentira con carpetas hondas:
 *      a) Modelos / Planos con el indice antiguo (se detuvo en 600 carpetas) avisa y "Completar el indice" trae todos;
 *      b) el modo inmersivo: el boton donde lo pidio, el personaje en la entrada principal, primera persona a 1.70 m,
 *         andar (puertas que se abren, mostrador que frena), escalera al segundo nivel, saltar, tercera persona, que es
 *         esto, pausa, fijar la entrada para todos y salir dejando todo como estaba.
 */
const fs = require('fs'), cp = require('child_process'), os = require('os'), path = require('path'), http = require('http');
const { VISOR_FALSO, threeMin, b64 } = require('./pruebas-datos/autodesk-de-mentira');
let fallos = 0;
const ok = (c, m) => { if (c) console.log('  OK  ' + m); else { console.log('FALLO ' + m); fallos++; } };
const leer = (f) => fs.readFileSync(f, 'utf8');
function pdfDe(titulo) {
  return new Promise((res, rej) => {
    try {
      const PDF = require('pdfkit'), d = new PDF({ size: 'A3', layout: 'landscape' }), trozos = [];
      d.on('data', t => trozos.push(t)); d.on('end', () => res(Buffer.concat(trozos))); d.on('error', rej);
      d.fontSize(28).text(titulo, 60, 60); d.rect(60, 140, 900, 500).stroke(); d.fontSize(14).text('Plano de prueba (v1.380)', 60, 680); d.end();
    } catch (e) { rej(e); }
  });
}

(async () => {
  console.log('--- 1. El codigo ---');
  const srv = leer('server.js'), bus = leer('public/js/buscador.js'), mp = leer('public/js/modelos-planos.js'), vi = leer('public/js/modo-inmersivo.js'), html = leer('public/index.html');
  ok(/async function recorreCola\(token, project, job, cola, filas, mapea\)/.test(srv) && /mapea \? mapea\(r, c\) : resumeCenso\(r\.data, r\.included, c\.ruta\)/.test(srv) && /function filasIndiceDe\(r, c\)/.test(srv) &&
     /recorreCola\(token, project, job, cola, filas, filasIndiceDe\)/.test(srv) && /app\.post\('\/api\/indice\/:project\/rehacer'/.test(srv) && /mapaContenidos\(\(r && r\.data\)/.test(srv),
     'server.js: el indice de documentos lo recorre el servidor con el MISMO motor del censo (recorreCola) y las MISMAS filas de Documentos Forma (mapaContenidos)');
  ok(/async function busRehaceIndiceNavegador\(\)/.test(bus) && /\/api\/indice\/' \+ encodeURIComponent\(nav\.project\) \+ '\/rehacer'/.test(bus) && /if \(!trabajo\) return busRehaceIndiceNavegador\(\);/.test(bus),
     'buscador.js: "Rehacer indice" pide el recorrido al servidor (y si no lo ofrece, el de siempre)');
  ok(/function mpUnicos\(/.test(mp) && /MP\.prep = mpUnicos\(todos\)/.test(mp) && /function mpNombrePorDescripciones\(/.test(mp) && /antiguo600/.test(mp),
     'modelos-planos.js: un plano una vez (la copia vigente), el nombre de la especialidad por sus planos y el aviso del indice antiguo');
  ok(/<button id="btnInmersivo" class="tb"[^>]*>[^<]*Modo inmersivo<\/button>\n\s*<button id="btnInc"/.test(html.replace(/<!--[^>]*-->\n\s*/g, '')) && /js\/modo-inmersivo\.js\?v=547/.test(html),
     'index.html: el boton "Modo inmersivo" va justo antes de Incidencias (el recuadro de la captura) y carga modo-inmersivo.js');
  ok(['viewer.navigation', '.setView(', 'viewer.impl', '.rayIntersect(', 'createOverlayScene(', 'addOverlay(', 'props.byParam', 'allRooms', 'hazFlotante(', 'viewer.hide(', 'viewer.show('].every(x => vi.includes(x)),
     'modo-inmersivo.js usa lo del visor: la camara (setView), el rayo de seleccion (rayIntersect), la escena de superposicion, el indice, los ambientes y las ventanas flotantes');

  console.log('--- 2. Unidad ---');
  const V = require('./public/js/modo-inmersivo.js'), M = require('./public/js/modelos-planos.js');
  // un mundo de cajas: terreno, losa (escalon de 15 cm), muro con vano, mostrador, escalera de 20 pasos y losa alta
  const cajas = [[-50, -50, -0.2, 50, 50, 0], [-20, 0, 0, 20, 30, 0.15], [-20, 10, 0.15, -1, 10.2, 3], [1, 10, 0.15, 20, 10.2, 3], [-2, 14, 0.15, 2, 14.6, 1.25]];
  for (let i = 0; i < 20; i++) cajas.push([5, 12 + i * 0.25, 0.15, 7, 12 + (i + 1) * 0.25, 0.15 + (i + 1) * 0.175]);
  cajas.push([3, 17, 3.5, 20, 19.9, 3.65]);
  const rayo = (o, d, max) => {
    let mejor = null;
    for (const b of cajas) {
      let t0 = -Infinity, t1 = Infinity, fuera = false;
      for (const [a, i] of [['x', 0], ['y', 1], ['z', 2]]) {
        if (Math.abs(d[a]) < 1e-12) { if (o[a] < b[i] || o[a] > b[i + 3]) fuera = true; continue; }
        let ta = (b[i] - o[a]) / d[a], tb = (b[i + 3] - o[a]) / d[a]; if (ta > tb) [ta, tb] = [tb, ta];
        t0 = Math.max(t0, ta); t1 = Math.min(t1, tb);
      }
      if (fuera || t0 > t1 || t1 < 0) continue;
      const t = Math.max(0, t0); if (t <= max && (mejor == null || t < mejor)) mejor = t;
    }
    return mejor;
  };
  let e = { x: 0, y: -4, z: 0, vz: 0, suelo: true, yaw: Math.PI / 2, pitch: 0, aliento: 1 };
  const anda = (k, s) => { for (let t = 0; t < s; t += 1 / 60) e = V.viPaso(e, k, 1 / 60, rayo, 1); };
  anda({ ad: true }, 2.5);
  ok(Math.abs(e.y - (-4 + 1.8 * 2.5)) < 0.15 && Math.abs(e.z - 0.15) < 1e-6 && e.suelo, 'fisica: anda a 1.8 m/s y SUBE el escalon de 15 cm de la losa (y=' + e.y.toFixed(2) + ', z=' + e.z.toFixed(2) + ')');
  anda({ ad: true }, 8.5);
  ok(e.y > 10.2 && Math.abs(e.y - (14 - 0.3)) < 0.06, 'fisica: pasa por el VANO del muro y el MOSTRADOR (1.10 m) lo frena a 30 cm (y=' + e.y.toFixed(2) + ')');
  e = Object.assign(e, { x: -6, y: 5, z: 0.15 }); anda({ ad: true }, 5);
  ok(Math.abs(e.y - 9.7) < 0.06, 'fisica: contra un MURO sin vano se detiene a 30 cm (y=' + e.y.toFixed(2) + ')');
  anda({ ad: true, de: true }, 1);
  ok(Math.abs(e.y - 9.7) < 0.06 && e.x > -6 + 1.0, 'fisica: contra el muro, en diagonal, se DESLIZA a lo largo (x=' + e.x.toFixed(2) + ')');
  e = Object.assign(e, { x: 6, y: 11, z: 0.15, yaw: Math.PI / 2 }); anda({ ad: true }, 3.9);
  ok(Math.abs(e.z - 3.65) < 1e-6 && e.y > 17, 'fisica: sube la ESCALERA de 20 pasos hasta la losa del segundo nivel (z=' + e.z.toFixed(2) + ')');
  let zmax = e.z; e = V.viPaso(e, { saltar: true }, 1 / 60, rayo, 1); for (let i = 0; i < 80; i++) { e = V.viPaso(e, {}, 1 / 60, rayo, 1); zmax = Math.max(zmax, e.z); }
  ok(zmax - 3.65 > 0.45 && zmax - 3.65 < 0.7 && Math.abs(e.z - 3.65) < 1e-6 && e.suelo, 'fisica: SALTA (' + (zmax - 3.65).toFixed(2) + ' m) y vuelve a la losa');
  e = Object.assign(e, { x: 10, y: 18, z: 3.65, yaw: -Math.PI / 2 }); anda({ ad: true }, 2);
  ok(Math.abs(e.z - 0.15) < 1e-6 && e.suelo, 'fisica: al pasar el BORDE de la losa CAE con gravedad hasta el piso de abajo');
  e = Object.assign(e, { x: 0, y: 1, z: 0.15, yaw: Math.PI / 2, aliento: 1, agotado: false }); anda({ ad: true, correr: true }, 3);
  const corrio = e.y - 1; anda({ ad: true, correr: true }, 10);
  ok(corrio > 3 * 4.0 && e.aliento < 0.5, 'fisica: Shift CORRE (' + (corrio / 3).toFixed(1) + ' m/s) y gasta el aliento (' + e.aliento.toFixed(2) + ')');
  const P = V.viPuntajeEntrada;
  ok(P('SEÑAL INGRESO PEATONAL 1') > P('HALL DE INGRESO') && P('HALL DE INGRESO') > P('HALL') && P('Ingreso principal') >= 12 && P('INGRESO DE SERVICIO') === 0 && P('Ingreso de emergencia') === 0 && P('Salida de evacuación') === 0 && P('Muro básico') === 0,
     'la ENTRADA por su texto: "Ingreso peatonal 1" > "Hall de ingreso" > "Hall"; "Ingreso de servicio", "de emergencia" o una salida no son la principal');
  ok(Math.round(V.viRumbo(0, 1, 0, 1)) === 0 && Math.round(V.viRumbo(1, 0, 0, 1)) === 90 && Math.round(V.viRumbo(0, -1, 0, 1)) === 180 && Math.round(V.viRumbo(-1, 0, 0, 1)) === 270 && V.viEjePuerta({ min: { x: 0, y: 0 }, max: { x: 4, y: 0.1 } }) === 'y',
     'la BRUJULA (rumbo con el norte del modelo) y la direccion que atraviesa una puerta');
  ok(V.viTituloProyecto('100017-E.S. SECHURA') === 'E.S. SECHURA' && V.viTituloProyecto('_DEO-100017-CENTRO_DE_SALUD_SECHURA') === 'CENTRO DE SALUD SECHURA', 'el rotulo del proyecto: "100017-E.S. SECHURA" -> "E.S. SECHURA"');
  ok(M.mpSector('276. Planta del Primer Nivel - Sector B, C, D y E, I5 - Sechura') === 'Sector B, C, D y E, I5' && M.mpSector('276. Planta del Primer Nivel - Sector F Y G - Sechura') === 'Sector F y G' &&
     M.mpSector('276. Planta del Primer Nivel - Sector A1 - Sechura') === 'Sector A1' && M.mpSector('Zona de carga') === '' && M.mpSector('Sect. 4') === 'Sector 4',
     'SECTORES con varias letras: "Sector B, C, D y E, I5", "Sector F y G", "Sector A1"');
  const pp = (name, ruta, mod, desc) => ({ f: { id: ruta + '/' + name, name, ruta, mod, desc, vers: 3 }, plano: true, claves: [], esp: { cod: 'AR', nombre: 'Arquitectura' }, sector: '', sinDesc: false });
  const un = M.mpUnicos([pp('X-000111.pdf', 'Archivos / 02_SHARED / 02.03_RIBA 3 / 02.03.02_AR', '2026-07-01', '89. Planta General del Primer Nivel'), pp('X-000111.pdf', 'Archivos / 02_SHARED / 02.04_RIBA 4 / 02.04.02_AR / 02.04.02.02_DR', '2026-05-01', '275. Planta General Del Primer Nivel'), pp('X-000112.pdf', 'Archivos / 01_WIP', '2026-09-01', 'x')]);
  ok(un.length === 2 && /^275\./.test(un[0].f.desc) && un[0].copias.length === 1 && M.mpEtapa('02_SHARED / 02.04_RIBA 4') === 4,
     'un PLANO UNA VEZ: del mismo codigo en la RIBA 3 y la RIBA 4 queda la de la etapa mas avanzada (aunque la otra sea mas reciente)');
  ok(M.mpNombrePorDescripciones(['Instalaciones de Gases Medicinales - Primer Nivel', 'Gases medicinales - Segundo Nivel', 'Detalle de tomas']) === 'Gases medicinales' && M.mpNombrePorDescripciones(['Planta 1', 'Planta 2']) === '',
     'una especialidad que no esta en la lista toma su nombre de lo que dicen sus planos (si no hay mayoria, no se inventa)');
  ok(M.mpIndiceIncompleto({ filas: [1], carpetas: 602 }) === 'antiguo600' && M.mpIndiceIncompleto({ filas: [1], motor: 'servidor', completo: true }) === '' && M.mpIndiceIncompleto({ filas: [1], motor: 'servidor', completo: false }) === 'parcial',
     'el indice ANTIGUO (el del navegador, que se detenia en 600 carpetas) se reconoce');

  console.log('--- 3. El servidor ---');
  const VFED = 'urn:adsk.wipprod:fs.file:vf.ITEMFED?version=7', IFED = 'urn:adsk.wipprod:dm.lineage:ITEMFED';
  const F = (n) => 'urn:adsk.wipprod:fs.folder:co.' + n;
  const PL = (rol, num, desc, tipo, mod) => ({ nombre: '100017-CNSG001-131-01-' + (tipo || 'DR') + '-' + rol + '-' + num + '.pdf', desc, mod: mod || '2026-09-30T09:32:00Z' });
  const RELLENO = 650;   // 650 carpetas de trabajo ANTES de las de planos: el recorrido antiguo (tope 600) nunca llegaba
  const ARBOL = {
    TOP: { nombre: 'Archivos de proyecto', hijos: ['WIP', 'SHARED'] },
    WIP: { nombre: '01_WIP', hijos: Array.from({ length: RELLENO }, (x, i) => 'R' + i) },
    SHARED: { nombre: '02_SHARED', hijos: ['RIBA3', 'RIBA4', 'NWD'] },
    RIBA3: { nombre: '02.03_RIBA 3', hijos: ['AR3'] },
    AR3: { nombre: '02.03.02_AR', archivos: [PL('AR', '000102', '89. Plano de Zonificación y Flujos Primer Nivel', 'DR', '2026-08-15T10:00:00Z'), PL('AR', '000111', '89. Planta General del Primer Nivel - Sechura', 'DR', '2026-08-15T10:00:00Z')] },
    RIBA4: { nombre: '02.04_RIBA 4', hijos: ['AR', 'ES', 'IS', 'MG'] },
    AR: { nombre: '02.04.02_AR', hijos: ['ARDR'] }, ES: { nombre: '02.04.03_ES', hijos: ['ESDR'] }, IS: { nombre: '02.04.04_IS', hijos: ['ISDR'] }, MG: { nombre: '02.04.10_MG', hijos: ['MGDR'] },
    ARDR: { nombre: '02.04.02.02_DR', archivos: [PL('AR', '000001', '275. Plano De Ubicación Y Localización - Sechura'), PL('AR', '000102', '275. Plano De Zonificación Y Flujos Primer Nivel - Sechura'),
      PL('AR', '000111', '275. Planta General Del Primer Nivel - Sechura'), PL('AR', '000119', '276. Planta del Primer Nivel - Sector A1 - Sechura'), PL('AR', '000120', '276. Planta del Primer Nivel - Sector A2 - Sechura'),
      PL('AR', '000121', '276. Planta del Primer Nivel - Sector B, C, D y E, I5 - Sechura'), PL('AR', '000122', '276. Planta del Primer Nivel - Sector F Y G - Sechura'),
      PL('AR', '000201', '277. Planta General Del Segundo Nivel - Sechura'), PL('AR', '000001', 'Memoria descriptiva de arquitectura del Primer Nivel', 'MD'), PL('AR', '000300', '')] },
    ESDR: { nombre: '02.04.03.02_DR', archivos: [PL('ES', '000101', 'Encofrado de Losa del Primer Nivel'), PL('ES', '000102', 'Encofrado Primer Nivel - Sector A')] },
    ISDR: { nombre: '02.04.04.02_DR', archivos: [PL('IS', '000110', 'Instalaciones Sanitarias Agua Fría - Primer Nivel - Sector 1')] },
    MGDR: { nombre: '02.04.10.02_DR', archivos: [PL('MG', '000101', 'Instalaciones de Gases Medicinales - Primer Nivel'), PL('MG', '000102', 'Gases Medicinales - Primer Nivel - Sector 2'), PL('MG', '000201', 'Gases Medicinales - Segundo Nivel')] },
  };
  for (let i = 0; i < RELLENO; i++) ARBOL['R' + i] = { nombre: 'Trabajo ' + String(i + 1).padStart(3, '0') };
  const ITEMS = new Map();
  let nItem = 0;
  for (const c of Object.values(ARBOL)) for (const a of (c.archivos || [])) { const id = 'urn:adsk.wipprod:dm.lineage:PL' + (++nItem); a.id = id; a.obj = 'pl' + nItem + '.pdf'; ITEMS.set(id, a); }
  const pedidosAps = [], ya429 = new Set();
  const aps = http.createServer((req, res) => {
    let cuerpo = ''; req.on('data', t => { cuerpo += t; }); req.on('end', async () => {
      const u = decodeURIComponent(req.url.split('?')[0]); pedidosAps.push(req.method + ' ' + u);
      const j = (x, c) => { res.writeHead(c || 200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(x)); };
      if (u === '/project/v1/hubs') return j({ data: [{ type: 'hubs', id: 'b.h1', attributes: { name: 'ANIN' } }], links: {} });
      if (u === '/project/v1/hubs/b.h1/projects') return j({ data: [{ type: 'projects', id: 'b.p1', attributes: { name: '_DEO-100017-CENTRO_DE_SALUD_SECHURA' } }], links: {} });
      if (u === '/project/v1/hubs/b.h1/projects/b.p1/topFolders') return j({ data: [{ type: 'folders', id: F('TOP'), attributes: { name: 'Archivos de proyecto', displayName: 'Archivos de proyecto' } }], included: [], links: {} });
      let m = /^\/data\/v1\/projects\/b\.p1\/folders\/urn:adsk\.wipprod:fs\.folder:co\.([A-Z0-9]+)\/contents$/.exec(u);
      if (m && m[1] === 'NWD') return j({ data: [{ type: 'items', id: IFED, attributes: { displayName: 'MD-FED-100010.nwd' }, relationships: { tip: { data: { type: 'versions', id: VFED } } } }],
        included: [{ type: 'versions', id: VFED, attributes: { name: 'MD-FED-100010.nwd', displayName: 'MD-FED-100010.nwd', versionNumber: 7, lastModifiedTime: '2026-10-01T10:00:00Z' }, relationships: { item: { data: { id: IFED } } } }], links: {} });
      if (m && m[1] === 'ESDR' && !ya429.has('ESDR')) { ya429.add('ESDR'); return j({ developerMessage: 'Too many requests' }, 429); }   // la cuota de Autodesk: se reintenta
      if (m && ARBOL[m[1]]) {
        const c = ARBOL[m[1]], data = [], inc = [];
        for (const h of (c.hijos || [])) data.push({ type: 'folders', id: F(h), attributes: { name: ARBOL[h] ? ARBOL[h].nombre : 'NWD', displayName: ARBOL[h] ? ARBOL[h].nombre : 'NWD' } });
        for (const a of (c.archivos || [])) {
          const v = a.id.replace('dm.lineage:', 'fs.file:vf.') + '?version=' + (m[1] === 'AR3' ? 10 : 3);
          data.push({ type: 'items', id: a.id, attributes: { displayName: a.nombre, extension: { data: { description: a.desc } } }, relationships: { tip: { data: { type: 'versions', id: v } } } });
          inc.push({ type: 'versions', id: v, attributes: { name: a.nombre, displayName: a.nombre, versionNumber: m[1] === 'AR3' ? 10 : 3, lastModifiedTime: a.mod }, relationships: { item: { data: { id: a.id } } } });
        }
        // paginas de 200, como Autodesk (page[limit], page[number] y links.next)
        const qs = new URL(req.url, 'http://x').searchParams, lim = +(qs.get('page[limit]') || 200), num = +(qs.get('page[number]') || 0);
        const trozo = data.slice(num * lim, (num + 1) * lim), ids = new Set(trozo.map(d => d.id));
        const sig = (num + 1) * lim < data.length ? { next: { href: 'http://127.0.0.1:' + aps.address().port + req.url.split('?')[0] + '?page[number]=' + (num + 1) + '&page[limit]=' + lim } } : {};
        return j({ data: trozo, included: inc.filter(v => ids.has(v.relationships.item.data.id)), links: sig });
      }
      m = /^\/data\/v1\/projects\/b\.p1\/items\/(.+)\/versions$/.exec(u);
      if (m && ITEMS.has(m[1])) return j({ data: [{ type: 'versions', id: m[1] + '?version=3', relationships: { storage: { data: { id: 'urn:adsk.objects:os.object:wip.dm.prod/' + ITEMS.get(m[1]).obj } } } }] });
      m = /^\/oss\/v2\/buckets\/wip\.dm\.prod\/objects\/(.+)\/signeds3download$/.exec(u);
      if (m) return j({ url: 'http://127.0.0.1:' + aps.address().port + '/s3/' + m[1] });
      m = /^\/s3\/(pl\d+\.pdf)$/.exec(u);
      if (m) { const a = [...ITEMS.values()].find(x => x.obj === m[1]); const b = await pdfDe(a ? a.desc || a.nombre : 'plano'); res.writeHead(200, { 'Content-Type': 'application/pdf', 'Content-Length': String(b.length) }); return res.end(b); }
      j({ errors: [{ detail: 'no existe en el APS de mentira' }] }, 404);
    });
  });
  await new Promise(r => aps.listen(0, '127.0.0.1', r));
  const datos = fs.mkdtempSync(path.join(os.tmpdir(), 'v381-')), puerto = 40100 + Math.floor(Math.random() * 90);
  const env = Object.assign({}, process.env, { PORT: String(puerto), DATOS_DIR: datos, HORA_CIERRE: '24', HORA_APERTURA: '0', ADMIN_USER: 'admin', ADMIN_PASS: 'clave-de-prueba', APS_API_BASE: 'http://127.0.0.1:' + aps.address().port, PRUEBA_SESION: '1' }); delete env.GH_TOKEN; delete env.GH_REPO;
  const envoltorio = path.join(process.cwd(), '_srv-prueba-v381.js');
  fs.writeFileSync(envoltorio, leer('server.js').replace("const API_BASE = 'https://developer.api.autodesk.com';", "const API_BASE = process.env.APS_API_BASE || 'https://developer.api.autodesk.com';"));
  const pr = cp.spawn(process.execPath, [envoltorio], { env, cwd: process.cwd() }); let log = ''; pr.stdout.on('data', t => { log += t; }); pr.stderr.on('data', t => { log += t; });
  let galleta = '';
  const pide = (m, rt, cuerpo) => new Promise((res) => {
    const b = cuerpo == null ? null : Buffer.from(JSON.stringify(cuerpo));
    const q = http.request({ host: '127.0.0.1', port: puerto, path: rt, method: m, timeout: 15000, agent: false, headers: Object.assign({ Accept: 'application/json' }, galleta ? { Cookie: galleta } : {}, b ? { 'Content-Type': 'application/json', 'Content-Length': b.length } : {}) }, (x) => {
      let t = ''; x.on('data', c => { t += c; }); x.on('end', () => { const sc = x.headers['set-cookie']; if (sc && sc.length) galleta = sc.map(c => c.split(';')[0]).join('; '); let j = null; try { j = JSON.parse(t); } catch (e) {} res({ s: x.statusCode, j, t }); });
    });
    q.on('error', () => res({ s: 0 })); if (b) q.write(b); q.end();
  });
  let listo = false; for (let i = 0; i < 60 && !listo; i++) { await new Promise(r => setTimeout(r, 500)); listo = (await pide('GET', '/acceso')).s === 200; }
  ok(listo, 'el servidor arranca'); if (!listo) console.log(log.slice(-1500));
  if (listo) {
    await pide('POST', '/api/acceso/admin', { usuario: 'admin', clave: 'clave-de-prueba' });
    await pide('POST', '/api/__prueba/sesion-autodesk', { token: 'tk-prueba', nombre: 'Erick', portal: true });
    const r1 = await pide('POST', '/api/indice/b.p1/rehacer', { hub: 'b.h1' }), r2 = await pide('POST', '/api/indice/b.p1/rehacer', { hub: 'b.h1' });
    ok(r1.s === 200 && r1.j && r1.j.trabajo && r2.j && r2.j.trabajo === r1.j.trabajo && r2.j.enCurso, 'pedir el indice lanza UN recorrido en el servidor; pedirlo otra vez mientras corre devuelve el mismo');
    let st = null, t0 = Date.now();
    while (Date.now() - t0 < 90000) { await new Promise(r => setTimeout(r, 700)); st = (await pide('GET', '/api/indice-trabajo/' + encodeURIComponent(r1.j.trabajo))).j; if (st && st.estado !== 'andando') break; }
    const idx = (await pide('GET', '/api/indice/b.p1')).j || {};
    const filas = idx.filas || [], deDR = filas.filter(f => /02\.04\.02\.02_DR$/.test(f.ruta));
    ok(st && st.estado === 'listo' && st.carpetas >= RELLENO + 14 && idx.motor === 'servidor' && idx.completo === true, 'el servidor recorre TODAS las carpetas (' + (st && st.carpetas) + ': 650 de trabajo antes de las de planos) y lo marca completo (' + ((st && ((Date.now() - t0) / 1000).toFixed(1)) || '?') + ' s)');
    ok(deDR.length === 10 && deDR.every(f => f.ruta === 'Archivos de proyecto / 02_SHARED / 02.04_RIBA 4 / 02.04.02_AR / 02.04.02.02_DR' && f.id && f.ext === 'pdf' && f.carpetaId === F('ARDR')),
       'las carpetas HONDAS entran (02_SHARED › 02.04_RIBA 4 › 02.04.02_AR › 02.04.02.02_DR: ' + deDR.length + ' archivos), con el formato de siempre (id, ruta, ext, carpeta)');
    if (process.env.V381_DEBUG) console.log('DEBUG estado', JSON.stringify(st), 'idx', JSON.stringify({ motor: idx.motor, completo: idx.completo, noLeidas: idx.noLeidas, carpetas: idx.carpetas, n: filas.length, es: filas.filter(f => /-ES-/.test(f.name)).map(f => f.name + ' @ ' + f.ruta) }), 'ESDR', pedidosAps.filter(x => /ESDR/.test(x)));
    const f121 = filas.find(f => /000121/.test(f.name));
    ok(f121 && f121.desc === '276. Planta del Primer Nivel - Sector B, C, D y E, I5 - Sechura' && f121.vers === 3 && /2026-09-30/.test(f121.mod), '   con la descripcion de Forma, la version y la fecha (las mismas filas que Documentos Forma)');
    ok(filas.some(f => /DR-ES-000101/.test(f.name)) && pedidosAps.filter(x => /co\.ESDR\/contents/.test(x)).length >= 2 && !st.noLeidas, 'una carpeta que responde 429 (cuota) se REINTENTA: no se pierde nada (' + pedidosAps.filter(x => /co\.ESDR\/contents/.test(x)).length + ' pedidos a ESDR)');
    const sinPase = await new Promise((res) => { const q = http.request({ host: '127.0.0.1', port: puerto, path: '/api/indice/b.p1/rehacer', method: 'POST', agent: false, headers: { 'Content-Type': 'application/json', Accept: 'application/json' } }, (x) => { x.resume(); res(x.statusCode); }); q.on('error', () => res(0)); q.end('{}'); });
    ok(sinPase === 401 || sinPase === 302, 'sin sesion no se puede lanzar el recorrido (' + sinPase + ')');
    // la entrada fijada del modo inmersivo
    const g0 = (await pide('GET', '/api/inmersivo/b.p1')).j;
    const pu = await pide('PUT', '/api/inmersivo/b.p1', { modelo: 'MD-FED-100010.nwd', x: 35, y: 6.1, z: 0, yaw: 1.5708, escala: 1 });
    const g1 = (await pide('GET', '/api/inmersivo/b.p1')).j;
    const malo = await pide('PUT', '/api/inmersivo/b.p1', { modelo: 'MD-FED-100010.nwd', x: 'a' });
    const de = await pide('DELETE', '/api/inmersivo/b.p1?modelo=' + encodeURIComponent('MD-FED-100010.nwd'));
    const g2 = (await pide('GET', '/api/inmersivo/b.p1')).j;
    ok(g0 && JSON.stringify(g0.entradas) === '{}' && pu.s === 200 && g1.entradas['MD-FED-100010.nwd'] && g1.entradas['MD-FED-100010.nwd'].x === 35 && g1.entradas['MD-FED-100010.nwd'].por === 'Erick' && malo.s === 400 && de.j && de.j.habia && JSON.stringify(g2.entradas) === '{}',
       'la ENTRADA del modo inmersivo se fija para todos (por proyecto y modelo, con quien la fijo), se rechaza si viene incompleta y se quita');
    // para el visor: el indice ANTIGUO del navegador (602 carpetas) con solo las copias de la RIBA 3, como lo tenia Erick
    const viejas = ARBOL.AR3.archivos.map(a => ({ id: a.id, name: a.nombre, desc: a.desc, ext: 'pdf', mod: a.mod, modPor: 'Ana', vers: 10, ruta: 'Archivos de proyecto / 02_SHARED / 02.03_RIBA 3 / 02.03.02_AR', carpetaId: F('AR3') }));
    const pv = await pide('PUT', '/api/indice/b.p1', { carpetas: 602, filas: viejas });
    ok(pv.s === 200, '(se deja el indice antiguo para la prueba del visor)');
  }

  if (process.env.V381_SOLO_SERVIDOR) { pr.kill(); aps.close(); try { fs.unlinkSync(envoltorio); } catch (e) {} fs.rmSync(datos, { recursive: true, force: true }); console.log(fallos ? '\n== ' + fallos + ' FALLOS ==' : '\n== hasta el servidor, en orden =='); process.exit(fallos ? 1 : 0); }
  console.log('--- 4. El visor REAL ---');
  const tres = threeMin();
  if (!tres) { console.log('FALTA three.js r71 para la biblioteca de mentira (sin red a npm)'); fallos++; }
  let R = null;
  if (listo && tres) {
    const libRuta = path.join(datos, 'viewer3D.min.js'); fs.writeFileSync(libRuta, tres + '\n;\n' + VISOR_FALSO);
    const sesion = JSON.stringify({ project: '_DEO-100017-CENTRO_DE_SALUD_SECHURA', docs: [{ id: IFED, name: 'MD-FED-100010.nwd', urn: b64(VFED), project: '_DEO-100017-CENTRO_DE_SALUD_SECHURA', proj: 'b.p1' }],
      nav: { hub: 'b.h1', project: 'b.p1', projectName: '_DEO-100017-CENTRO_DE_SALUD_SECHURA' } });
    const cap = process.env.V381_CAPTURAS || '';
    const conf = { B: 'http://127.0.0.1:' + puerto, LIB: libRuta, SES: sesion, TRABAJADOR: path.join(process.cwd(), 'public', 'vendor', 'pdf.worker.min.js'), CAP: cap };
    fs.writeFileSync(path.join(datos, 'conf.json'), JSON.stringify(conf));
    fs.writeFileSync(path.join(datos, 'v.py'), `from playwright.sync_api import sync_playwright
import json,sys,time,math
C=json.load(open(sys.argv[1])); B=C["B"]; LIB=open(C["LIB"]).read(); CAP=C.get("CAP") or ""
R={"err":[],"req":[],"consola":[]}
def espera(pg, js, ms):
  t0=time.time()
  while time.time()-t0 < ms/1000.0:
    try:
      if pg.evaluate(js): return round(time.time()-t0, 2)
    except Exception: pass
    pg.wait_for_timeout(120)
  return None
def foto(pg, nombre):
  if CAP: pg.screenshot(path=CAP+"/"+nombre)
with sync_playwright() as p:
  b=p.chromium.launch(); ctx=b.new_context(viewport={"width":1280,"height":720})
  ctx.add_init_script("window.__visorFalsoOpciones = { edificio: true };")
  ctx.add_init_script("try { localStorage.setItem('visor-inmersivo-pregunta-planos', 'no'); } catch (e) {}")   # (v1.384: sin la pregunta de los planos al entrar: esta bateria prueba lo suyo; la pregunta, pruebas-v385.js)
  ctx.route("**/lmv/**", lambda rt: rt.fulfill(status=200, content_type=("text/css" if rt.request.url.endswith(".css") else "application/javascript"), body=("" if rt.request.url.endswith(".css") else LIB)))
  TRAB=open(C["TRABAJADOR"]).read()
  ctx.route("https://cdnjs.cloudflare.com/**", lambda rt: rt.fulfill(status=200, content_type="application/javascript", body=(TRAB if rt.request.url.endswith("/pdf.js/3.11.174/pdf.worker.min.js") else "/* sin red */")))
  ctx.request.post(B+"/api/acceso/admin", data={"usuario":"admin","clave":"clave-de-prueba"})
  ctx.request.post(B+"/api/__prueba/sesion-autodesk", data={"token":"tk-prueba","nombre":"Erick","portal":True})
  pg=ctx.new_page()
  pg.on("pageerror", lambda x: R["err"].append(str(x)[:300]))
  pg.on("request", lambda q: R["req"].append(q.method+" "+q.url.replace(B,"")) if "/api/" in q.url else None)
  pg.on("dialog", lambda d: d.accept())
  pg.on("console", lambda m: R["consola"].append(m.text[:200]) if m.type in ("error","warning") else None)
  pg.goto(B+"/acceso"); pg.evaluate("s => localStorage.setItem('visor_session', s)", C["SES"])
  pg.goto(B+"/?entrar=1&interfaz=nueva")
  R["tIndice"]=espera(pg, "() => typeof props !== 'undefined' && props.byParam && props.byParam.get(CANON_PREFIX + 'Nivel') && props.byParam.get(CANON_PREFIX + 'Categoria') && !indiceEnMarcha && models.length > 0 && typeof allRooms !== 'undefined' && allRooms.length >= 4", 90000)
  if R["tIndice"] is not None:
    # ---------------- a) MODELOS / PLANOS con el indice antiguo ----------------
    pg.click("#modulos .mod[data-m='in-planos']")
    R["tAviso"]=espera(pg, "() => /detenia en 600 carpetas/.test((document.getElementById('mpVentana') || {}).innerText || '') && document.querySelectorAll('#mpVentana [data-mpnivel]').length > 0", 30000)
    pg.click("#mpVentana [data-mpnivel='n1']")
    espera(pg, "() => document.querySelectorAll('#mpVentana [data-mpesp]').length > 0", 10000)
    R["antes"]=pg.evaluate("() => [...document.querySelectorAll('#mpVentana [data-mpesp]')].map(b => b.getAttribute('data-mpesp') + ':' + b.querySelector('.mp-n').innerText)")
    R["avisoTxt"]=pg.evaluate("() => (document.querySelector('#mpVentana .mp-aviso') || {}).innerText || ''")
    foto(pg, "v380-planos-antes.png")
    pg.click("#mpVentana .mp-aviso [data-mp='indice']")
    R["tProgreso"]=espera(pg, "() => /servidor recorre/.test((document.getElementById('mpVentana') || {}).innerText || '')", 15000)
    R["tCompleto"]=espera(pg, "() => typeof IDX !== 'undefined' && !IDX.est && IDX.motor === 'servidor' && IDX.completo && document.querySelectorAll('#mpVentana [data-mpesp]').length > 0", 120000)
    R["esp"]=pg.evaluate("() => [...document.querySelectorAll('#mpVentana [data-mpesp]')].map(b => [b.getAttribute('data-mpesp'), b.querySelector('.mp-nom').innerText, b.querySelector('.mp-n').innerText, b.title || ''])")
    pg.click("#mpVentana [data-mpesp='AR']"); pg.wait_for_timeout(250)
    R["listaAR"]=pg.evaluate("""() => { const out = []; for (const el of document.querySelectorAll('#mpVentana .mp-grupo, #mpVentana [data-mpplano]')) out.push(el.classList.contains('mp-grupo') ? '# ' + el.textContent : el.querySelector('.mp-pc').innerText + (el.querySelector('.mp-sector') ? ' [' + el.querySelector('.mp-sector').innerText + ']' : '') + ' | ' + el.querySelector('.mp-pd').innerText + (el.querySelector('.mp-copias') ? ' | ' + el.querySelector('.mp-copias').innerText : '')); return out; }""")
    R["pie"]=pg.evaluate("() => (document.querySelector('#mpVentana .mp-pie') || {}).innerText || ''")
    R["hayAviso"]=pg.evaluate("() => !!document.querySelector('#mpVentana .mp-aviso')")
    foto(pg, "v380-planos-despues.png")
    pg.click("#mpVentana [data-mp='cerrar']")
    # ---------------- b) EL MODO INMERSIVO ----------------
    pg.set_viewport_size({"width":1909,"height":950}); pg.wait_for_timeout(600)
    R["boton"]=pg.evaluate("""() => { const b = document.getElementById('btnInmersivo'), i = document.getElementById('btnInc'), mn = document.getElementById('modelName'), tp = document.getElementById('top'); if (!b) return null; const rb = b.getBoundingClientRect(), ri = i.getBoundingClientRect(), rm = mn.getBoundingClientRect(), rt = tp.getBoundingClientRect();
      return { txt: b.innerText.replace(/\\s+/g, ' ').trim(), visible: getComputedStyle(b).display !== 'none' && rb.width > 0, sig: b.nextElementSibling && b.nextElementSibling.id, ant: b.previousElementSibling && b.previousElementSibling.id, hueco: Math.round(ri.left - rb.right), dentro: rb.top >= rt.top && rb.bottom <= rt.bottom, unaLinea: rb.height < 40, trasModelo: rb.left >= rm.left }; }""")
    if CAP: pg.screenshot(path=CAP+"/v380-boton-barra.png", clip={"x":0,"y":0,"width":1909,"height":70})
    pg.set_viewport_size({"width":1280,"height":720}); pg.wait_for_timeout(600)
    camAntes=pg.evaluate("() => { const p = viewer.navigation.getPosition(), t = viewer.navigation.getTarget(); return [p.x, p.y, p.z, t.x, t.y, t.z]; }")
    pg.click("#btnInmersivo")
    R["tIntro"]=espera(pg, "() => __inmersivo.INM.fase === 'intro'", 20000)
    pg.evaluate("() => { __inmersivo.INM.introFija = 1.25; }"); pg.wait_for_timeout(700)   # se congela la entrada en escena para fotografiarla
    R["intro"]=pg.evaluate("""() => { const V = __inmersivo.INM, p = viewer.navigation.getPosition(); return { fase: V.fase, avatar: !!(V.avatar && V.avatar.ok && V.avatar.raiz.visible), overlays: __visorFalso.overlays.slice(), cam: [p.x, p.y, p.z], ent: V.entrada, clase: document.documentElement.classList.contains('vbim-inmersivo'), hud: !!document.getElementById('viHud') }; }""")
    foto(pg, "v380-inmersivo-1-aparece.png")
    pg.evaluate("() => { __inmersivo.INM.introFija = 2.2; }"); pg.wait_for_timeout(600)
    foto(pg, "v380-inmersivo-1b-aparece.png")
    pg.evaluate("() => { __inmersivo.INM.introFija = null; }")
    R["tJuego"]=espera(pg, "() => __inmersivo.INM.fase === 'juego'", 15000)
    pg.wait_for_timeout(400)
    R["inicio"]=pg.evaluate("""() => { const V = __inmersivo.INM, p = viewer.navigation.getPosition(), t = viewer.navigation.getTarget(); return { e: { x: V.e.x, y: V.e.y, z: V.e.z, yaw: V.e.yaw }, cam: [p.x, p.y, p.z], tgt: [t.x, t.y, t.z], fov: viewer.navigation.getVerticalFov(),
      avatarVisible: !!(V.avatar && V.avatar.raiz.visible), rotulo: document.querySelector('#viHud .vi-rotulo').innerText.replace(/\\\\s+/g, ' ').trim(), rotuloOn: document.querySelector('#viHud .vi-rotulo').classList.contains('on'),
      nivel: document.querySelector('#viHud .vi-nivel').innerText, cota: document.querySelector('#viHud .vi-cota').innerText, brujula: [...document.querySelectorAll('#viHud .vi-br-m.may')].filter(x => x.style.display !== 'none').map(x => x.innerText + '@' + parseFloat(x.style.left).toFixed(0)) }; }""")
    foto(pg, "v380-inmersivo-2-primera-persona.png")
    # andar hacia la puerta: se abre sola, se cruza el vano y el mostrador frena
    pg.keyboard.down("w")
    R["tPuerta"]=espera(pg, "() => __inmersivo.INM.abiertas.size > 0", 30000)
    R["enPuerta"]=pg.evaluate("() => ({ y: __inmersivo.INM.e.y, abiertas: [...__inmersivo.INM.abiertas.values()].map(p => p.nombre), ocultas: __visorFalso.ocultos.slice(-5) })")
    R["tMostrador"]=espera(pg, "() => __inmersivo.INM.e.y > 12 && __inmersivo.INM.e.bloqueado", 40000)
    pg.keyboard.up("w"); pg.wait_for_timeout(300)
    pg.evaluate("() => { __inmersivo.INM.e.yaw = Math.PI / 2 + 0.55; }"); pg.wait_for_timeout(500)
    foto(pg, "v380-inmersivo-3-hall.png")
    pg.evaluate("() => { __inmersivo.INM.e.yaw = Math.PI / 2; __inmersivo.INM.e.pitch = -0.8; }"); pg.wait_for_timeout(450)   # mirar el mostrador (abajo)
    R["dentro"]=pg.evaluate("""() => { const V = __inmersivo.INM, p = viewer.navigation.getPosition(); return { e: { x: V.e.x, y: V.e.y, z: V.e.z }, camZ: p.z, amb: document.querySelector('#viHud .vi-amb').innerText, nivel: document.querySelector('#viHud .vi-nivel').innerText,
      cota: document.querySelector('#viHud .vi-cota').innerText, rotulo: document.querySelector('#viHud .vi-rotulo').innerText.replace(/\\\\s+/g, ' ').trim(), mira: document.querySelector('#viHud .vi-mira-tx').innerText, rayos: __visorFalso.rayos }; }""")
    # que es esto: E sobre el mostrador
    pg.keyboard.press("e"); pg.wait_for_timeout(400)
    R["ficha"]=pg.evaluate("() => { const f = document.getElementById('viFicha'); return { visible: f && !f.classList.contains('hidden'), txt: f ? f.innerText.replace(/\\\\s+/g, ' ').trim() : '', sel: __visorFalso.seleccion.slice(-1)[0] || null }; }")
    R["fichaPunto"]=pg.evaluate("() => { const b = document.querySelector('#viFicha .vi-ficha-cab button'); if (!b) return null; const r = b.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, el = document.elementFromPoint(x, y); return { x, y, el: el ? el.tagName + '#' + el.id + '.' + el.className : null, hud: getComputedStyle(document.getElementById('viHud')).zIndex, fs: !!document.fullscreenElement }; }")
    foto(pg, "v380-inmersivo-3b-ficha.png")
    pg.evaluate("() => { const b = document.querySelector('#viFicha .vi-ficha-cab button'); if (b) b.click(); }")
    R["fichaCerrada"]=pg.evaluate("() => document.getElementById('viFicha').classList.contains('hidden')")
    pg.evaluate("() => { __inmersivo.INM.e.pitch = 0; }")
    # volver a salir: la puerta se cierra al alejarse
    pg.keyboard.down("s"); espera(pg, "() => __inmersivo.INM.e.y < 6.2", 40000); pg.keyboard.up("s")
    espera(pg, "() => __inmersivo.INM.abiertas.size === 0", 5000)
    R["fuera"]=pg.evaluate("() => ({ y: __inmersivo.INM.e.y, abiertas: __inmersivo.INM.abiertas.size, mostradas: __visorFalso.mostrados.slice(-3) })")
    # tercera persona
    pg.keyboard.press("v"); pg.wait_for_timeout(500)
    R["tercera"]=pg.evaluate("""() => { const V = __inmersivo.INM, p = viewer.navigation.getPosition(); return { tercera: V.tercera, avatar: !!(V.avatar && V.avatar.raiz.visible), dist: Math.hypot(p.x - V.e.x, p.y - V.e.y, p.z - (V.e.z + 1.55)), modo: document.querySelector('#viHud .vi-modo').innerText }; }""")
    foto(pg, "v380-inmersivo-4-tercera-persona.png")
    pg.keyboard.press("v"); pg.wait_for_timeout(200)
    # la escalera al segundo nivel
    pg.evaluate("() => { const V = __inmersivo.INM; Object.assign(V.e, { x: 23, y: 18.4, z: 0.15, vz: 0, suelo: true, yaw: Math.PI / 2, pitch: 0 }); }")
    pg.keyboard.down("w"); R["tEscalera"]=espera(pg, "() => __inmersivo.INM.e.z > 3.6 && __inmersivo.INM.e.y > 25", 50000); pg.keyboard.up("w")
    espera(pg, "() => /SEGUNDO/.test(document.querySelector('#viHud .vi-nivel').innerText)", 5000)
    R["arriba"]=pg.evaluate("() => ({ e: { x: __inmersivo.INM.e.x, y: __inmersivo.INM.e.y, z: __inmersivo.INM.e.z }, nivel: document.querySelector('#viHud .vi-nivel').innerText, amb: document.querySelector('#viHud .vi-amb').innerText })")
    foto(pg, "v380-inmersivo-5-segundo-nivel.png")
    # saltar
    pg.evaluate("() => { __inmersivo.INM.zMax = -Infinity; }")
    pg.keyboard.press("Space")
    espera(pg, "() => __inmersivo.INM.zMax > 3.9 && __inmersivo.INM.e.suelo && Math.abs(__inmersivo.INM.e.z - 3.65) < 0.01", 20000)
    R["salto"]=pg.evaluate("() => ({ max: __inmersivo.INM.zMax, fin: __inmersivo.INM.e.z })")
    # mirar con el raton (arrastrando, sin raton capturado): cambia el rumbo y la brujula
    y0=pg.evaluate("() => __inmersivo.INM.e.yaw")
    pg.evaluate("() => { __inmersivo.INM.dyaw += 0.6; }"); pg.wait_for_timeout(200)
    R["mirar"]={"antes": y0, "despues": pg.evaluate("() => __inmersivo.INM.e.yaw")}
    # volver a la entrada (R) y la pausa (Esc): fijar la entrada aqui, para todos
    pg.keyboard.press("r"); pg.wait_for_timeout(300)
    R["vuelta"]=pg.evaluate("() => ({ x: __inmersivo.INM.e.x, y: __inmersivo.INM.e.y })")
    pg.evaluate("() => { Object.assign(__inmersivo.INM.e, { x: 36, y: 5, yaw: Math.PI / 2 }); }"); pg.wait_for_timeout(200)
    pg.evaluate("() => { if (document.pointerLockElement) document.exitPointerLock(); }"); pg.wait_for_timeout(200)
    if not pg.evaluate("() => __inmersivo.INM.menu"): pg.keyboard.press("Escape")
    R["tMenu"]=espera(pg, "() => __inmersivo.INM.menu && !document.getElementById('viMenu').classList.contains('hidden')", 4000)
    R["menu"]=pg.evaluate("() => [...document.querySelectorAll('#viMenu button')].map(b => b.innerText.trim())")
    R["menuInfo"]=pg.evaluate("() => (document.querySelector('#viMenu .vi-menu-info') || {}).innerText || ''")
    foto(pg, "v380-inmersivo-6-pausa.png")
    R["menuPunto"]=pg.evaluate("() => { const b = document.querySelector('#viMenu button[data-vi=fijar]'); if (!b) return null; const r = b.getBoundingClientRect(), el = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return el === b; }")
    pg.evaluate("() => document.querySelector('#viMenu button[data-vi=fijar]').click()")
    R["tFijada"]=espera(pg, "() => __inmersivo.INM.entrada && __inmersivo.INM.entrada.fijada", 8000)
    pg.evaluate("() => document.querySelector('#viMenu button[data-vi=salir]').click()")
    pg.wait_for_timeout(500)
    R["salida"]=pg.evaluate("""() => { const p = viewer.navigation.getPosition(), t = viewer.navigation.getTarget(); return { activo: __inmersivo.INM.activo, clase: document.documentElement.classList.contains('vbim-inmersivo'), hud: !!document.getElementById('viHud'),
      cam: [p.x, p.y, p.z, t.x, t.y, t.z], ocultasPuertas: __inmersivo.INM.puertas.filter(q => viewer._ocultos.has(q.id)).length, puertas: __inmersivo.INM.puertas.length, overlays: __visorFalso.overlays.slice(-3), fov: viewer.navigation.getVerticalFov() }; }""")
    R["camAntes"]=camAntes
    # entrar otra vez: empieza en la entrada fijada
    pg.click("#btnInmersivo")
    espera(pg, "() => __inmersivo.INM.fase === 'intro' || __inmersivo.INM.fase === 'juego'", 15000)
    pg.keyboard.press("w")
    espera(pg, "() => __inmersivo.INM.fase === 'juego'", 8000)
    R["otraVez"]=pg.evaluate("() => ({ ent: __inmersivo.INM.entrada, e: { x: __inmersivo.INM.e.x, y: __inmersivo.INM.e.y } })")
    pg.evaluate("() => __inmersivo.viSale()")
    pg.wait_for_timeout(300)
  b.close()
print(json.dumps(R))
`);
    const corre = (args, ms) => new Promise((res) => { const h = cp.spawn('python3', args); let o = '', e2 = ''; h.stdout.on('data', t => { o += t; }); h.stderr.on('data', t => { e2 += t; }); const t = setTimeout(() => { h.kill(); }, ms); h.on('close', () => { clearTimeout(t); res({ o, e: e2 }); }); });
    const sal = await corre([path.join(datos, 'v.py'), path.join(datos, 'conf.json')], 900000);
    try { R = JSON.parse(sal.o.trim().split('\n').pop()); } catch (e) { console.log(sal.o.slice(-1500) + sal.e.slice(-3000)); }
  }
  if (R) {
    if (process.env.V381_DEBUG) console.log(JSON.stringify(R, null, 1).slice(0, 12000));
    ok(R.tIndice != null, 'el visor abre el federado (con el edificio) y arma su indice y sus ambientes');
    // a) Modelos / Planos
    ok(R.tAviso != null && /600 carpetas/.test(R.avisoTxt || '') && JSON.stringify(R.antes) === JSON.stringify(['AR:2 plano(s): 2 general(es), 0 de sectores']),
       'a) con el indice ANTIGUO (602 carpetas) salian solo 2 planos del primer nivel (' + JSON.stringify(R.antes) + ') y ahora el panel AVISA que el recorrido se detenia en 600 carpetas');
    ok(R.tProgreso != null && R.tCompleto != null && (R.req || []).some(x => /POST \/api\/indice\/b\.p1\/rehacer/.test(x)), '   "Completar el indice" lo recorre ENTERO en el servidor (con su avance a la vista; ' + R.tCompleto + ' s)');
    const esp = (R.esp || []).map(x => x[0] + ' ' + x[1] + ': ' + x[2]);
    ok(JSON.stringify(esp) === JSON.stringify(['AR Arquitectura: 6 plano(s): 2 general(es), 4 de sectores', 'ES Estructuras: 2 plano(s): 1 general(es), 1 de sectores', 'IS Instalaciones sanitarias: 1 plano(s): 0 general(es), 1 de sectores', 'MG Gases medicinales: 2 plano(s): 1 general(es), 1 de sectores']),
       '   ahora salen TODOS los del primer nivel, por especialidad: ' + JSON.stringify(esp));
    ok((R.esp || []).some(x => x[0] === 'MG' && /deducido/.test(x[3])), '   "MG" no esta en la lista: su nombre (Gases medicinales) sale de lo que dicen sus planos');
    const lAR = R.listaAR || [];
    ok(JSON.stringify(lAR.map(x => x.split(' | ')[0])) === JSON.stringify(['# Generales (2)', '100017-CNSG001-131-01-DR-AR-000102', '100017-CNSG001-131-01-DR-AR-000111', '# Sectores (4)', '100017-CNSG001-131-01-DR-AR-000119 [Sector A1]', '100017-CNSG001-131-01-DR-AR-000120 [Sector A2]', '100017-CNSG001-131-01-DR-AR-000121 [Sector B, C, D y E, I5]', '100017-CNSG001-131-01-DR-AR-000122 [Sector F y G]']),
       '   Arquitectura: generales y los 4 sectores (A1, A2, "B, C, D y E, I5", "F y G"): ' + JSON.stringify(lAR.map(x => x.split(' | ')[0])));
    ok(lAR.filter(x => /000102|000111/.test(x)).every(x => /\| 275\./.test(x) && /\+1 en otras carpetas/.test(x)), '   cada codigo UNA vez: la copia de la RIBA 4 ("275. ..."), con la de la RIBA 3 ("89. ...") como "+1 en otras carpetas"');
    ok(!R.hayAviso && /todas las carpetas/.test(R.pie || '') && /copia/.test(R.pie || ''), '   sin aviso y con el pie al dia: "' + String(R.pie || '').slice(0, 170) + '..."');
    // b) el modo inmersivo
    const Bt = R.boton || {};
    ok(Bt.visible && /Modo inmersivo/.test(Bt.txt) && Bt.sig === 'btnInc' && Bt.ant === 'modelName' && Bt.hueco >= 0 && Bt.hueco < 30 && Bt.dentro && Bt.unaLinea && Bt.trasModelo,
       'b) el boton "Modo inmersivo" esta en la barra superior, entre el nombre del modelo y Incidencias (el recuadro): ' + JSON.stringify(Bt));
    const I = R.intro || {};
    ok(R.tIntro != null && I.clase && I.hud && I.avatar && (I.overlays || []).some(x => /pone:vbim-inmersivo/.test(x)), '   al pulsarlo APARECE EL PERSONAJE en la entrada (figura en la escena del visor) y se ve desde atras, a pantalla completa');
    const E = I.ent || {};
    ok(E && /INGRESO PEATONAL/.test(E.motivo || '') && /Puerta doble vidrio/.test(E.motivo || '') && Math.abs(E.x - 35) < 0.05 && Math.abs(E.y - 6.1) < 0.05 && Math.abs(E.yaw - Math.PI / 2) < 0.01,
       '   la ENTRADA PRINCIPAL: por la senal "INGRESO PEATONAL 1", la puerta exterior mas cercana (la doble de vidrio bajo la marquesina), del lado de afuera y mirandola: ' + (E.motivo || '?'));
    const S = R.inicio || {};
    ok(R.tJuego != null && S.e && Math.abs(S.cam[2] - (S.e.z + 1.70)) < 0.02 && Math.abs(S.e.z - 0) < 0.02 && Math.abs(S.tgt[2] - S.cam[2]) < 0.02 && !S.avatarVisible && S.fov === 62,
       '   y la camara entra a sus ojos: PRIMERA PERSONA con los ojos a 1.70 m del suelo (camara a z=' + (S.cam ? S.cam[2].toFixed(2) : '?') + ' sobre el suelo en z=' + (S.e ? S.e.z.toFixed(2) : '?') + '), mirando de frente');
    ok(/CENTRO DE SALUD SECHURA/.test(S.rotulo || '') && /Ingreso principal/.test(S.rotulo || '') && /PRIMER NIVEL/.test(S.nivel || '') && /\+0\.00 m/.test(S.cota || '') && (S.brujula || []).some(x => /^N@50$/.test(x)),
       '   el rotulo de llegada ("' + S.rotulo + '"), el nivel, la cota y la brujula mirando al norte: ' + JSON.stringify(S.brujula));
    const P1 = R.enPuerta || {}, D = R.dentro || {};
    ok((P1.abiertas || []).includes('Puerta doble vidrio') && (P1.ocultas || []).length > 0, '   al acercarse, la PUERTA SE ABRE sola (se oculta): ' + JSON.stringify(P1.abiertas));
    ok(D.e && D.e.y > 10.2 && Math.abs(D.e.y - 13.7) < 0.1 && Math.abs(D.e.z - 0.15) < 0.01 && Math.abs(D.camZ - 1.85) < 0.03,
       '   se CRUZA el vano, se SUBE el escalon de la losa (z=' + (D.e ? D.e.z.toFixed(2) : '?') + ') y el MOSTRADOR frena a 30 cm (y=' + (D.e ? D.e.y.toFixed(2) : '?') + '); el eje (una LINEA) no frena');
    ok(/HALL DE INGRESO/.test(D.amb || '') && /PRIMER NIVEL/.test(D.nivel || '') && /\+0\.15 m/.test(D.cota || '') && /Mostrador de recepción · Mobiliario/.test(D.mira || ''),
       '   el HUD dice donde estas ("' + D.amb + '", ' + D.nivel + ', ' + D.cota + ') y que miras ("' + D.mira + '")');
    const Fi = R.ficha || {};
    ok(Fi.visible && /Mostrador de recepción/.test(Fi.txt) && /Mobiliario/.test(Fi.txt) && /Primer Nivel/.test(Fi.txt) && Fi.sel, '   E (o clic): la FICHA de lo que miras, y queda seleccionado en el visor: "' + String(Fi.txt).slice(0, 110) + '"');
    ok(R.fichaPunto && /^BUTTON/.test(R.fichaPunto.el || '') && R.fichaCerrada && R.menuPunto === true, '   los botones del HUD se pueden pulsar (lo que hay bajo el raton es el boton, no el 3D) y la ficha se cierra con su ×');
    ok(R.fuera && R.fuera.y < 7.5 && R.fuera.abiertas === 0 && (R.fuera.mostradas || []).length > 0, '   al alejarse, la puerta vuelve a CERRARSE (se muestra)');
    const T = R.tercera || {};
    ok(T.tercera && T.avatar && T.dist > 2 && T.dist < 3.6 && /Tercera persona/.test(T.modo || ''), '   V: TERCERA PERSONA (se ve al personaje desde ' + (T.dist || 0).toFixed(2) + ' m) y otra V vuelve a primera');
    const A = R.arriba || {};
    ok(A.e && Math.abs(A.e.z - 3.65) < 0.01 && A.e.y > 24 && /SEGUNDO NIVEL/.test(A.nivel || '') && /SALA DE REUNIONES/.test(A.amb || ''), '   la ESCALERA lleva al segundo nivel (z=' + (A.e ? A.e.z.toFixed(2) : '?') + '): "' + A.nivel + '", ' + A.amb);
    ok(R.salto && R.salto.max - 3.65 > 0.3 && Math.abs(R.salto.fin - 3.65) < 0.01, '   Espacio SALTA (' + (R.salto ? (R.salto.max - 3.65).toFixed(2) : '?') + ' m) y vuelve al piso');
    ok(R.mirar && Math.abs(R.mirar.despues - R.mirar.antes - 0.6) < 0.01, '   el raton gira la vista');
    ok(R.vuelta && Math.abs(R.vuelta.x - 35) < 0.05 && Math.abs(R.vuelta.y - 6.1) < 0.05, '   R vuelve a la entrada');
    const Mn = R.menu || [];
    ok(R.tMenu != null && ['Continuar', 'Volver a la entrada', 'Fijar la entrada aquí (para todos)', 'Salir del modo inmersivo'].every(x => Mn.includes(x)) && /INGRESO PEATONAL/.test(R.menuInfo || ''), '   Esc: la PAUSA, con sus opciones y de donde salio la entrada: ' + JSON.stringify(Mn));
    ok(R.tFijada != null && (R.req || []).some(x => /PUT \/api\/inmersivo\/b\.p1/.test(x)), '   "Fijar la entrada aqui" la guarda en el servidor para todos');
    const Sa = R.salida || {}, ca = R.camAntes || [];
    ok(!Sa.activo && !Sa.clase && !Sa.hud && Sa.ocultasPuertas === 0 && Sa.puertas >= 3 && Sa.cam && ca.length && Sa.cam.every((v, i) => Math.abs(v - ca[i]) < 1e-6) && (Sa.overlays || []).some(x => /fin:vbim-inmersivo/.test(x)) && Sa.fov === 45,
       '   "Salir" deja TODO como estaba: la camara, el campo de vision, ninguna puerta oculta, sin personaje ni HUD');
    const O = R.otraVez || {};
    ok(O.ent && O.ent.fijada && /fijada por Erick/.test(O.ent.motivo || '') && Math.abs(O.e.x - 36) < 0.05 && Math.abs(O.e.y - 5) < 0.05, '   al entrar otra vez empieza en la entrada FIJADA: ' + (O.ent ? O.ent.motivo : '?'));
    ok(!(R.err || []).length, 'sin errores de JavaScript en el visor' + ((R.err || []).length ? ': ' + R.err[0] : ''));
  } else if (listo && tres) ok(false, 'el visor corre en el navegador');
  pr.kill(); aps.close(); try { fs.unlinkSync(envoltorio); } catch (e) {}
  fs.rmSync(datos, { recursive: true, force: true });
  if (fallos) { console.log('\n== ' + fallos + ' FALLOS =='); process.exit(1); }
  console.log('\n== v1.380 EN ORDEN ==');
})();
