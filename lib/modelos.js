/*
 * MODELOS EN EL CDE: recibir el paquete de un modelo (indice de parametros + geometria liviana), armar su indice SQLite
 * con la clase Indice del visor y responder las consultas (tablero, parametros, llenado, valores, inventario) con
 * indice-modelos.js del visor, sin cambios. El protocolo de subida es el MISMO que usa el visor con su portal
 * (inicio -> trozos -> fin), para que el complemento de Revit, el complemento de Navisworks y el propio visor hablen igual.
 *
 *   POST /api/modelos/:pid/:vid/indice/inicio        { modelos: [..], elementos, parametros, pares, meta }
 *   POST /api/modelos/:pid/:vid/indice/trozo/:sid    cuerpo: un trozo JSON (gzip o plano) con el formato de exporta-indice.js
 *   POST /api/modelos/:pid/:vid/geometria/:sid       cuerpo: geometria.cdeg (docs/FORMATO-PAQUETE.md), en flujo
 *   POST /api/modelos/:pid/:vid/indice/fin/:sid      { resumen? }  -> arma el indice en un hilo aparte
 *   GET  /api/modelos/:pid/:vid/estado
 *   GET  /api/modelos/:pid/:vid/(tablero|parametros|llenado|valores|inventario)
 *   GET  /api/modelos/:pid/:vid/geometria            -> el .cdeg para el visor liviano del CDE
 */
'use strict';
const { recorre, recorreSt } = require('../compartido-visor/recorre');   // v0.25.6: recorrido sin «statement has been finalized» (Node 22.13)
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const { Worker } = require('worker_threads');
const { q, ahora, id, audita } = require('./bd');
const I = require('../compartido-visor/indice-modelos');
const PT = require('./partes');   // v0.27.0: geometría por partes

const SUBIDAS = new Map();   // sid -> { pid, vid, dir, n, bytes, t, geometria, quien }
const TRABAJOS = new Map();  // vid -> { avance }

function monta(app, ctx) {
  const { requiereLlave, requiereSesion, requiereRol, rolEn, express } = ctx;
  const DIR = path.join(ctx.datosDir, 'indices'); fs.mkdirSync(DIR, { recursive: true });
  const rutaIndice = (vid) => path.join(DIR, saneo(vid) + '.sqlite');
  const dirTrozos = (vid) => path.join(DIR, saneo(vid) + '.trozos');

  /** Entra con llave de complemento O con sesion (rol minimo). */
  const llaveOSesion = (min) => (req, res, next) => {
    if (req.get('x-cde-llave')) return requiereLlave(req, res, next);
    requiereSesion(req, res, () => requiereRol(min)(req, res, next));
  };
  const versionDe = (req, res) => {
    const v = q.uno('SELECT v.*, c.proyecto_id, c.nombre AS contenedor FROM versiones v JOIN contenedores c ON c.id = v.contenedor_id WHERE v.id = ? AND c.proyecto_id = ?', String(req.params.vid || ''), String(req.params.pid || ''));
    if (!v) res.status(404).json({ error: 'no-existe', mensaje: 'Esa version no existe en este proyecto.' });
    return v;
  };

  /** Arma el indice de una subida completa (trozos + geometria): lo usan el fin de la subida (complemento) y los lectores
   *  IFC / RVT del propio CDE. s: { pid, vid, dir, n, bytes, geometria, quien, meta }. Devuelve la ruta de la geometria. */
  function arma(s) {
    const dirFinal = dirTrozos(s.vid);
    let rutaGeo = '';
    // v0.25.6: s.rearma = los trozos ya están en su sitio (falló solo el armado del índice): no se vuelve a leer el modelo
    if (s.rearma) rutaGeo = s.geometria || '';
    else { rmrf(dirFinal); fs.renameSync(s.dir, dirFinal); try { fs.writeFileSync(path.join(dirFinal, 'meta.json'), JSON.stringify(s.meta)); } catch (e) {} }
    if (s.geometria && !s.rearma) { rutaGeo = path.join(DIR, saneo(s.vid) + '.cdeg'); try { fs.renameSync(path.join(dirFinal, 'geometria.cdeg'), rutaGeo); } catch (e) { rutaGeo = ''; } }
    q.corre('UPDATE indices_modelo SET estado = ?, trozos = ?, bytes = ?, ruta_geometria = ?, fecha = ? WHERE version_id = ?', 'armando', s.n, s.bytes, rutaGeo, ahora(), s.vid);
    audita(s.quien, 'modelo.paquete', s.pid, s.vid, { trozos: s.n, bytes: s.bytes, geometria: !!rutaGeo, meta: s.meta });
    const meta = { modelos: s.meta.modelos.join(' | ').slice(0, 2000), herramienta: s.meta.herramienta, origen_paquete: s.meta.origen_paquete, version_cde: s.vid };
    cierraIndice(rutaIndice(s.vid));   // en Windows no se puede reemplazar un indice que el servidor tiene abierto (lo estaba consultando el visor)
    const w = new Worker(path.join(__dirname, 'trabajador-indice.js'), { workerData: { dirTrozos: dirFinal, rutaIndice: rutaIndice(s.vid), meta } });
    TRABAJOS.set(s.vid, { avance: null });
    const suelta = () => { if (s.libera) { const l = s.libera; s.libera = null; l(); } };   // v0.36.5: el turno del carril del lector propio se suelta al terminar el armado
    w.on('exit', suelta);
    w.on('message', (m) => {
      if (m.avance) { TRABAJOS.set(s.vid, { avance: m }); return; }
      TRABAJOS.delete(s.vid); suelta();
      if (m.ok) {
        q.corre('UPDATE indices_modelo SET estado = ?, ruta_sqlite = ?, resumen = ?, fecha = ? WHERE version_id = ?', 'listo', rutaIndice(s.vid), JSON.stringify(Object.assign({ nodos: m.nodos, pares: m.pares }, m.resumen || {})), ahora(), s.vid);
        rmrf(dirFinal);   // los trozos ya estan en el indice
        // el resumen de la ficha de un modelo leido por el CDE se escribe con lo que trae el indice (elementos, niveles, categorias)
        if (ctx.resumenes && /^lector/.test(String((s.meta || {}).origen_paquete || ''))) { const v = q.uno('SELECT contenedor_id FROM versiones WHERE id = ?', s.vid); if (v) try { ctx.resumenes.encola(s.pid, v.contenedor_id, s.vid); } catch (e) {} }
      } else { q.corre('UPDATE indices_modelo SET estado = ?, error = ?, fecha = ? WHERE version_id = ?', 'error', String(m.error).slice(0, 2000), ahora(), s.vid); if (s.rearma) rmrf(dirFinal); }   // si ni rearmando sale, la próxima vez se lee el modelo de nuevo
    });
    w.on('error', (e) => { TRABAJOS.delete(s.vid); suelta(); q.corre('UPDATE indices_modelo SET estado = ?, error = ?, fecha = ? WHERE version_id = ?', 'error', String(e.message || e).slice(0, 2000), ahora(), s.vid); });
    return rutaGeo;
  }

  // ---------- LECTORES PROPIOS (sin Autodesk): IFC siempre; RVT con el lector libre rvt-rs; NWD no tiene lector libre ----------
  const FORMATO = { ifc: 'ifc', ifczip: '', rvt: 'rvt', nwd: 'nwd', nwc: 'nwd', nwf: 'nwd' };
  const NO_NWD = 'Navisworks (NWD / NWC / NWF) es un formato cerrado sin lector libre: solo lo abren Navisworks Manage / Simulate o el servicio de pago de Autodesk. Carga al CDE los modelos de origen (IFC o RVT) para verlos en el visor.';
  const COLA = []; let convirtiendo = null;
  const pon = (vid, estado, error) => q.corre('INSERT INTO indices_modelo (version_id, estado, error, fecha) VALUES (?,?,?,?) ON CONFLICT(version_id) DO UPDATE SET estado = excluded.estado, error = excluded.error, fecha = excluded.fecha', vid, estado, String(error || '').slice(0, 2000), ahora());
  /** ¿El CDE lee este archivo por su cuenta? 'ifc' | 'rvt' | 'nwd' (no legible) | ''. */
  const formatoDe = (archivo) => FORMATO[String(path.extname(String(archivo || '')).slice(1)).toLowerCase()] || '';
  /** Pone en cola la conversion de una version (IFC / RVT). Devuelve el estado inicial. */
  // v0.36.5 · el lector propio (rvt-rs / web-ifc) con la memoria del servidor a la vista: corre en el CARRIL de trabajos pesados
  // (uno a la vez, lib/memoria.js), con un vigía que lo detiene antes del tope y, si aun así el servidor se cae leyendo, al
  // arrancar ese modelo queda anotado como «grande» y no se vuelve a leer solo (no se repite la caída).
  const MEM = require('./memoria');
  const GRANDES_M = () => path.join(ctx.datosDir, 'modelos-grandes.json'), CURSO_M = () => path.join(ctx.datosDir, 'modelo-en-curso.json');
  const leeJM = (r, d) => { try { return JSON.parse(fs.readFileSync(r, 'utf8')); } catch (e) { return d; } };
  const grandesM = () => leeJM(GRANDES_M(), {});
  const esGrandeM = (vid) => !!grandesM()[vid];
  const textoGrandeM = (g) => 'Este modelo necesita más memoria de la que tiene el servidor' + (g && g.usoMb && g.motivo !== 'estimado' ? ' (llegó a ' + g.usoMb + ' MB de ' + (g.limiteMb || MEM.limiteMb()) + ' MB)' : '') +
    (g && g.motivo === 'reinicio' ? ': el servidor se reinició mientras lo leía' : '') + (g && g.motivo === 'estimado' ? ': su IFC (' + g.ifcMb + ' MB) necesitaría unos ' + g.necesitaMb + ' MB y el servidor tiene libres ' + g.libreMb + ' MB' : '') + ', y el lector propio se detuvo para que el CDE siga en pie. Para verlo completo: si vino de Autodesk Forma, ábrelo en el Visor de Autodesk Forma (usa la traducción que Autodesk ya hizo y arma el índice en tu navegador); si es un RVT, cárgalo con el complemento de Revit (envía su índice y su geometría). «Procesar» lo intenta otra vez.';
  function marcaGrandeM(vid, archivo, d) { const G = grandesM(); G[vid] = Object.assign({ archivo: archivo || '', fecha: ahora(), limiteMb: MEM.limiteMb() }, d || {}); try { fs.writeFileSync(GRANDES_M(), JSON.stringify(G)); } catch (e) {} return G[vid]; }
  function quitaGrandeM(vid) { const G = grandesM(); if (!G[vid]) return; delete G[vid]; try { fs.writeFileSync(GRANDES_M(), JSON.stringify(G)); } catch (e) {} }
  // al arrancar: si quedó anotado un modelo en lectura, el proceso anterior se cayó leyéndolo (sin memoria)
  const caidaM = leeJM(CURSO_M(), null); if (caidaM && caidaM.vid) { marcaGrandeM(caidaM.vid, caidaM.archivo, { motivo: 'reinicio', usoMb: caidaM.usoMb || 0 }); try { fs.unlinkSync(CURSO_M()); } catch (e) {} }

  // v0.36.9 · INTERRUPTOR DEL LECTOR PROPIO. Con el visor propio del CDE en pausa, el CDE no lee los modelos que se suben (lector IFC/RVT)
  // ni guarda el índice y la geometría que mandan los complementos: no gasta memoria ni disco en eso. El archivo se guarda igual, y el
  // Visor de Autodesk Forma sigue con su propio camino (no depende de esto). Lo prende o lo apaga un administrador en «Uso del disco del
  // CDE»; queda en DATOS/lector-propio.json. Sin ese archivo: apagado, salvo LECTOR_PROPIO=1.
  const LECTOR_ARCH = () => path.join(ctx.datosDir, 'lector-propio.json');
  function lectorPropio() { try { const j = JSON.parse(fs.readFileSync(LECTOR_ARCH(), 'utf8')); return { encendido: !!j.encendido, fecha: j.fecha || '', por: j.por || '' }; } catch (e) { return { encendido: process.env.LECTOR_PROPIO === '1', fecha: '', por: '' }; } }
  function ponLectorPropio(encendido, por) { const j = { encendido: !!encendido, fecha: ahora(), por: por || '' }; fs.writeFileSync(LECTOR_ARCH(), JSON.stringify(j)); return j; }
  const TEXTO_APAGADO = 'El lector propio del CDE está apagado (el visor propio está en pausa): el archivo se guardó, pero el CDE no lo lee ni guarda su índice y su geometría. Lo enciende un administrador en «Uso del disco del CDE».';
  function procesa(pid, vid, quien, opc) {
    const v = q.uno('SELECT v.*, c.proyecto_id FROM versiones v JOIN contenedores c ON c.id = v.contenedor_id WHERE v.id = ? AND c.proyecto_id = ?', vid, pid);
    if (!v) return { estado: 'no-existe' };
    if (!lectorPropio().encendido) return { estado: 'apagado', mensaje: TEXTO_APAGADO };   // v0.36.9: no se lee ni se guarda nada
    const f = formatoDe(v.archivo);
    if (f === 'nwd') { pon(vid, 'no-legible', NO_NWD); return { estado: 'no-legible', mensaje: NO_NWD }; }
    if (f !== 'ifc' && f !== 'rvt') return { estado: 'no-modelo', mensaje: 'El visor lee modelos IFC y RVT.' };
    if (f === 'rvt' && !require('./lector-rvt').disponible()) { const m = require('./lector-rvt').QUE_FALTA; pon(vid, 'no-legible', m); return { estado: 'no-legible', mensaje: m }; }
    if (convirtiendo === vid || COLA.some(x => x.vid === vid)) return { estado: 'convirtiendo' };
    if (TRABAJOS.has(vid)) return { estado: 'armando' };
    // v0.25.6: si el modelo ya se leyó y lo que falló fue armar el índice, se rearma con lo leído (un minuto) en vez de leer el modelo otra vez
    try {
      const i = q.uno('SELECT * FROM indices_modelo WHERE version_id = ?', vid), dF = dirTrozos(vid);
      if (i && i.estado === 'error' && i.trozos > 0 && fs.existsSync(dF)) {
        const tz = fs.readdirSync(dF).filter(x => /^\d+\.json\.gz$/.test(x)); let meta = null; try { meta = JSON.parse(fs.readFileSync(path.join(dF, 'meta.json'), 'utf8')); } catch (e) {}
        if (!meta && f === 'ifc') meta = { modelos: [v.archivo], origen_paquete: 'lector-ifc', herramienta: 'Lector IFC del CDE (IFC)' };
        const geo = i.ruta_geometria && fs.existsSync(i.ruta_geometria) ? i.ruta_geometria : '';
        if (meta && Array.isArray(meta.modelos) && tz.length === i.trozos && geo) {
          arma({ pid, vid, n: tz.length, bytes: i.bytes, geometria: geo, quien, meta, rearma: true });
          audita(quien || 'sistema', 'modelo.rearma', pid, vid, { trozos: tz.length });
          return { estado: 'armando' };
        }
      }
    } catch (e) {}
    // v0.36.5 · un modelo que ya agotó la memoria no se vuelve a leer solo; «Procesar» (manual) sí lo intenta, con el vigía puesto
    if (esGrandeM(vid) && !(opc && opc.manual)) { const m = textoGrandeM(grandesM()[vid]); pon(vid, 'error', m); return { estado: 'grande', mensaje: m }; }
    if (opc && opc.manual) quitaGrandeM(vid);
    pon(vid, 'en-cola', ''); COLA.push({ pid, vid, quien, ruta: ctx.almacen.rutaAbsoluta(v.ruta_almacen), ext: f, modelo: v.archivo });
    siguiente(); return { estado: 'en-cola' };
  }
  function siguiente() {
    if (convirtiendo || !COLA.length) return;
    const t = COLA.shift(); convirtiendo = t.vid;
    MEM.turno('Lector propio · ' + t.modelo).then((libera) => lee(t, libera));   // v0.36.5: espera su turno en el carril (en-cola mientras tanto)
  }
  function lee(t, libera) {
    const tope = MEM.hayTope(), minimo = Number(process.env.LECTOR_MIN_MB) || 160;
    // v0.36.5 · sin memoria libre para un lector (lo usa otra cosa que no es un trabajo pesado), se espera hasta 2 min a que baje
    if (tope && MEM.limiteMb() - MEM.usoMb() - 64 < minimo) {
      pon(t.vid, 'en-cola', '');
      return MEM.espera(Math.max(0.3, (MEM.limiteMb() - 64 - minimo) / MEM.limiteMb()), Number(process.env.LECTOR_ESPERA_MS) || 120000).then((hay) => {
        if (hay) return leeYa(t, libera);
        const m = 'El servidor no tiene memoria libre en este momento para leer el modelo (usa ' + MEM.usoMb() + ' MB de ' + MEM.limiteMb() + ' MB). «Procesar» lo intenta otra vez.';
        convirtiendo = null; libera(); pon(t.vid, 'error', m); audita(t.quien || 'sistema', 'modelo.lector.sin-memoria-libre', t.pid, t.vid, { usoMb: MEM.usoMb() }); setImmediate(siguiente);
      });
    }
    leeYa(t, libera);
  }
  function leeYa(t, libera) {
    const dir = dirTrozos(t.vid) + '.lector'; rmrf(dir);
    pon(t.vid, 'convirtiendo', ''); TRABAJOS.set(t.vid, { avance: { fase: t.ext === 'rvt' ? 'rvt' : 'abriendo', n: 0, total: 0 } });
    // v0.36.5 · vigía de memoria y marca «en curso» en el disco (si el servidor se cae leyendo, al arrancar se sabe cuál fue)
    const tope = MEM.hayTope(), curso = { vid: t.vid, archivo: t.modelo, pid: t.pid, inicio: ahora(), limiteMb: MEM.limiteMb(), usoMb: 0 };
    if (tope) try { fs.writeFileSync(CURSO_M(), JSON.stringify(curso)); } catch (e) {}
    let hecho = false, w = null, hijo = 0, pico = 0, vigia = null;
    const mataHijo = () => { if (hijo) { try { process.kill(hijo, 'SIGKILL'); } catch (e) {} hijo = 0; } };
    const grande = (uso) => { const g = marcaGrandeM(t.vid, t.modelo, { motivo: 'memoria', usoMb: Math.max(pico, uso || 0, MEM.usoMb()) }); audita(t.quien || 'sistema', 'modelo.lector.sin-memoria', t.pid, t.vid, { usoMb: g.usoMb, limiteMb: MEM.limiteMb() }); return textoGrandeM(g); };
    const termina = (ok, error, resumen) => {
      if (hecho) return; hecho = true;
      clearInterval(vigia); if (!ok) mataHijo(); try { const c = leeJM(CURSO_M(), null); if (c && c.vid === t.vid) fs.unlinkSync(CURSO_M()); } catch (e) {}
      convirtiendo = null; TRABAJOS.delete(t.vid); if (!ok) libera();
      if (ok) {
        const trozos = fs.readdirSync(dir).filter(f => /^\d+\.json\.gz$/.test(f));
        const bytes = trozos.reduce((b, f) => b + fs.statSync(path.join(dir, f)).size, 0);
        const geo = path.join(dir, 'geometria.cdeg');
        try { arma({ libera, pid: t.pid, vid: t.vid, dir, n: trozos.length, bytes, geometria: fs.existsSync(geo) ? geo : '', quien: t.quien,
          meta: { modelos: [t.modelo], elementos: resumen.elementos, parametros: resumen.parametros, pares: resumen.pares, origen_paquete: t.ext === 'rvt' ? 'lector-rvt' : 'lector-ifc', herramienta: resumen.revit ? 'Lector RVT libre (Revit ' + resumen.revit + ')' : 'Lector IFC del CDE (' + (resumen.esquema || 'IFC') + ')' } }); } catch (e) { libera(); pon(t.vid, 'error', 'No se pudo armar el índice: ' + e.message); }
        if (resumen.avisos && resumen.avisos.length) q.corre('UPDATE indices_modelo SET error = ? WHERE version_id = ?', resumen.avisos.join(' ').slice(0, 2000), t.vid);
        audita(t.quien || 'sistema', 'modelo.lector', t.pid, t.vid, { formato: t.ext, elementos: resumen.elementos, triangulos: resumen.triangulos, avisos: resumen.avisos });
      } else { rmrf(dir); pon(t.vid, 'error', error); audita(t.quien || 'sistema', 'modelo.lector.error', t.pid, t.vid, { formato: t.ext, error: String(error).slice(0, 500) }); }
      setImmediate(siguiente);
    };
    // v0.36.5 · con un tope conocido (Render): el montón de JS del hilo y el lector RVT (Python, con límite del sistema) toman a lo más lo que
    // queda libre; y antes de abrir el IFC, el hilo compara lo que necesitaría (medido: ~14 MB por MB de IFC, más ~60 MB) con lo libre: si no
    // cabe, no lo abre (el modelo queda «grande», con la explicación). Sin tope (una PC), como antes: 6 GB de montón y sin esa comparación.
    // (Un proceso aparte con «ulimit -d» se probó y no sirve para Node + WebAssembly: reserva mucho más de lo que usa; un IFC de 0,4 MB no
    // abría con menos de 350 MB de límite.)
    const libre = MEM.libreMb(), heapMb = tope ? Math.max(128, libre - 32) : 6144, hijoMb = tope ? Math.max(160, libre - 32) : 0;
    const datos = { ruta: t.ruta, ext: t.ext, modelo: t.modelo, dirSalida: dir, hijoMb, topeUsoMb: tope ? Math.min(MEM.umbralMb(), MEM.limiteMb() - 80) : 0 };
    try { w = new Worker(path.join(__dirname, 'trabajador-modelo.js'), { workerData: datos, resourceLimits: { maxOldGenerationSizeMb: heapMb } }); } catch (e) { return termina(false, e.message); }
    if (tope) {
      vigia = setInterval(() => {
        const uso = MEM.usoMb(); if (uso > pico) { pico = uso; if (uso > curso.usoMb + 16) { curso.usoMb = uso; try { fs.writeFileSync(CURSO_M(), JSON.stringify(curso)); } catch (e) {} } }
        if (uso < Math.min(MEM.umbralMb(), MEM.limiteMb() - 80) || hecho) return;   // con margen: medido, el lector IFC sube hasta ~95 MB cada 100 ms
        const m = grande(uso); mataHijo(); try { w.terminate(); } catch (e) {}
        termina(false, m);
      }, Number(process.env.MEMORIA_VIGIA_MS) || 50);
      if (vigia.unref) vigia.unref();
    }
    const deMemoria = (txt) => /out of memory|heap limit|Allocation failed|MemoryError|memory allocation|Cannot allocate|memoria/i.test(String(txt || ''));
    w.on('message', (m) => {
      if (m.hijo) { hijo = m.hijo; return; }   // v0.36.5: el pid del lector RVT (Python), para detenerlo junto con el lector
      if (m.avance) { TRABAJOS.set(t.vid, { avance: m.avance }); return; }
      if (!m.ok && m.necesitaMb) { const g = marcaGrandeM(t.vid, t.modelo, { motivo: 'estimado', usoMb: MEM.usoMb(), necesitaMb: m.necesitaMb, libreMb: m.libreMb, ifcMb: m.ifcMb }); audita(t.quien || 'sistema', 'modelo.lector.no-cabe', t.pid, t.vid, { necesitaMb: m.necesitaMb, libreMb: m.libreMb, ifcMb: m.ifcMb }); return termina(false, textoGrandeM(g)); }
      if (!m.ok && deMemoria(m.error)) return termina(false, grande(0));
      termina(!!m.ok, m.error, m.resumen);
    });
    w.on('error', (e) => {
      if (e && (e.code === 'ERR_WORKER_OUT_OF_MEMORY' || deMemoria(e.message))) return termina(false, grande(0));
      termina(false, 'El lector se detuvo: ' + (e.message || e));
    });
    w.on('exit', (code) => { if (!hecho) termina(false, 'El lector terminó sin respuesta (código ' + code + ').'); });
  }
  // lo que quedo a medias si el servidor se reinicio mientras convertia
  try { if (caidaM && caidaM.vid) q.corre("UPDATE indices_modelo SET estado = 'error', error = ? WHERE version_id = ? AND estado IN ('convirtiendo', 'en-cola')", textoGrandeM(grandesM()[caidaM.vid]), caidaM.vid); } catch (e) {}
  try { q.corre("UPDATE indices_modelo SET estado = 'error', error = 'La lectura se interrumpió (se reinició el servidor): vuelve a procesar el modelo.' WHERE estado IN ('convirtiendo', 'en-cola')"); } catch (e) {}
  /** Instala un modelo armado fuera del protocolo de subida (p. ej. traido de Autodesk Forma): un indice SQLite ya hecho
   *  (con la clase Indice del visor) y su geometria .cdeg. s: { pid, vid, indice, geometria, resumen, meta, quien }.
   *  Los archivos deben estar en el mismo disco que los indices (se mueven, no se copian). */
  function instala(s) {
    const ri = rutaIndice(s.vid), rg = path.join(DIR, saneo(s.vid) + '.cdeg');
    cierraIndice(ri);   // en Windows no se reemplaza un indice abierto
    try { fs.unlinkSync(ri); } catch (e) {} fs.renameSync(s.indice, ri);
    let rutaGeo = ''; if (s.geometria) { try { fs.unlinkSync(rg); } catch (e) {} fs.renameSync(s.geometria, rg); rutaGeo = rg; }
    else if (s.conservaGeometria) { const a = q.uno('SELECT ruta_geometria FROM indices_modelo WHERE version_id = ?', s.vid); if (a && a.ruta_geometria && fs.existsSync(a.ruta_geometria)) rutaGeo = a.ruta_geometria; }   // v0.29.0: se cambia solo el índice
    q.corre('INSERT INTO indices_modelo (version_id, estado, trozos, bytes, ruta_sqlite, ruta_geometria, resumen, error, fecha) VALUES (?,?,?,?,?,?,?,?,?) ON CONFLICT(version_id) DO UPDATE SET estado = excluded.estado, trozos = excluded.trozos, bytes = excluded.bytes, ruta_sqlite = excluded.ruta_sqlite, ruta_geometria = excluded.ruta_geometria, resumen = excluded.resumen, error = excluded.error, fecha = excluded.fecha',
      s.vid, 'listo', 0, rutaGeo ? fs.statSync(rutaGeo).size : 0, ri, rutaGeo, JSON.stringify(s.resumen || {}), String(s.aviso || '').slice(0, 2000), ahora());
    audita(s.quien || 'sistema', 'modelo.instalado', s.pid, s.vid, Object.assign({ geometria: !!rutaGeo }, s.meta || {}));
    if (ctx.resumenes) { const v = q.uno('SELECT contenedor_id FROM versiones WHERE id = ?', s.vid); if (v) try { ctx.resumenes.encola(s.pid, v.contenedor_id, s.vid); } catch (e) {} }
    return { indice: ri, geometria: rutaGeo };
  }
  /** v0.36.2 · suelta el hilo de consultas si está ocioso (su memoria vuelve al sistema; se crea de nuevo con la próxima consulta): antes de un trabajo pesado. */
  const sueltaHilos = () => { const w = CONS.w; if (!w || CONS.pend.size) return false; CONS.w = null; try { w.terminate(); } catch (e) {} return true; };
  // v0.36.9 · ver y cambiar el interruptor (administradores)
  app.get('/api/admin/lector-propio', requiereSesion, (req, res) => { if (!req.admin) return res.status(403).json({ error: 'sin-permiso' }); res.json(lectorPropio()); });
  app.put('/api/admin/lector-propio', requiereSesion, express.json(), (req, res) => {
    if (!req.admin) return res.status(403).json({ error: 'sin-permiso', mensaje: 'Solo un administrador del CDE enciende o apaga el lector propio.' });
    const j = ponLectorPropio(!!(req.body || {}).encendido, req.quien); audita(req.quien, j.encendido ? 'lector-propio.encender' : 'lector-propio.apagar', '', '', {}); res.json(j);
  });
  ctx.modelos = { procesa, formatoDe, instala, lectorPropio, dirIndices: DIR, numTP: (v) => numTP(v), sueltaHilos, esGrande: esGrandeM, textoGrande: (vid) => textoGrandeM(grandesM()[vid]), borraIndices: (vid) => borraIndices(ctx.datosDir, vid) };
  /** Los modelos del proyecto en CUALQUIER carpeta (WIP, compartido, publicado), con lo que el CDE sabe de cada version:
   *  lo que lista el visor. Solo lo que el usuario puede leer. */
  app.get('/api/modelos/:pid/lista', requiereSesion, requiereRol('lector'), (req, res) => {
    const I2 = ctx.cdeInterno, p = I2 && I2.proyecto(req.params.pid), u = p && I2.yo(req, p);
    const filas = q.todos("SELECT c.id AS cid, c.nombre AS contenedor, c.carpeta, c.carpeta_publicada, c.estado, c.retencion, v.id AS vid, v.n, v.revision, v.archivo, v.fecha, v.origen, i.estado AS ie, i.ruta_geometria AS geo, i.resumen AS ir, i.error AS ierr FROM contenedores c JOIN versiones v ON v.contenedor_id = c.id LEFT JOIN indices_modelo i ON i.version_id = v.id WHERE c.proyecto_id = ? AND c.borrado = '' ORDER BY c.carpeta, c.nombre, v.n DESC", req.params.pid);
    const out = [];
    for (const f of filas) {
      if (!formatoDe(f.archivo) && !f.ie) continue;
      if (p && u && I2.permisoEn) { const pe = (r) => r && I2.permisoEn(p, u, r).leer; if (!(pe(f.carpeta) || pe(f.carpeta_publicada) || (f.retencion && I2.permisoEn(p, u, f.retencion).subir))) continue; }
      let rs = {}; try { rs = JSON.parse(f.ir || '{}'); } catch (e) {}
      const t = TRABAJOS.get(f.vid);
      out.push({ vid: f.vid, cid: f.cid, contenedor: f.contenedor, carpeta: f.carpeta || f.retencion || '', estado: f.estado, n: f.n, revision: f.revision, archivo: f.archivo, fecha: f.fecha, formato: formatoDe(f.archivo), origen: f.origen || '',
        indice: f.ie ? { estado: f.ie, geometria: !!f.geo, elementos: rs.elementos || 0, error: f.ierr || '', avance: t && t.avance } : null });
    }
    res.json({ modelos: out });
  });
  app.post('/api/modelos/:pid/:vid/procesar', llaveOSesion('autor'), (req, res) => {
    const v = versionDe(req, res); if (!v) return;
    const r = procesa(v.proyecto_id, v.id, req.quien, { manual: true });
    if (r.estado === 'apagado') return res.status(409).json({ error: 'lector-apagado', mensaje: r.mensaje });   // v0.36.9
    if (r.estado === 'no-modelo') return res.status(400).json({ error: 'formato', mensaje: r.mensaje });
    res.json(r);
  });

  app.post('/api/modelos/:pid/:vid/indice/inicio', llaveOSesion('autor'), express.json({ limit: '256kb' }), (req, res) => {
    const v = versionDe(req, res); if (!v) return;
    if (!lectorPropio().encendido) return res.status(409).json({ error: 'lector-apagado', mensaje: 'El visor propio del CDE está en pausa: el modelo se guardó, pero el CDE no guarda su índice ni su geometría (no hace falta enviarlos). Lo enciende un administrador en «Uso del disco del CDE».' });   // v0.36.9
    for (const [sid, s] of SUBIDAS) if (s.vid === v.id) { rmrf(s.dir); SUBIDAS.delete(sid); }   // una subida a la vez por version
    const sid = id('su'), dir = dirTrozos(v.id) + '.' + sid;
    rmrf(dir); fs.mkdirSync(dir, { recursive: true });
    const b = req.body || {};
    SUBIDAS.set(sid, { pid: v.proyecto_id, vid: v.id, dir, n: 0, bytes: 0, t: Date.now(), geometria: '', quien: req.quien,
      meta: { modelos: Array.isArray(b.modelos) ? b.modelos.slice(0, 50).map(String) : [], elementos: Number(b.elementos) || 0, parametros: Number(b.parametros) || 0, pares: Number(b.pares) || 0, origen_paquete: String(b.origen || ''), herramienta: String(b.herramienta || '').slice(0, 120) } });
    q.corre('INSERT OR REPLACE INTO indices_modelo (version_id, estado, fecha) VALUES (?,?,?)', v.id, 'recibiendo', ahora());
    res.json({ subida: sid });
  });

  app.post('/api/modelos/:pid/:vid/indice/trozo/:sid', llaveOSesion('autor'), express.raw({ type: () => true, limit: '96mb' }), (req, res) => {
    const s = SUBIDAS.get(String(req.params.sid || ''));
    if (!s || s.vid !== String(req.params.vid)) return res.status(404).json({ error: 'subida', mensaje: 'La subida ya no existe (¿se reinicio el servidor?): vuelve a empezar.' });
    let b = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    if (!b.length) return res.status(400).json({ error: 'vacio', mensaje: 'Trozo vacio.' });
    if (!(b[0] === 0x1f && b[1] === 0x8b)) b = zlib.gzipSync(b);
    try { JSON.parse(zlib.gunzipSync(b).toString('utf8')); } catch (e) { return res.status(400).json({ error: 'formato', mensaje: 'El trozo no es un JSON valido (comprimido o plano).' }); }
    s.n++; s.bytes += b.length; s.t = Date.now();
    fs.writeFileSync(path.join(s.dir, s.n + '.json.gz'), b);
    res.json({ ok: true, n: s.n, bytes: s.bytes });
  });

  // la geometria llega en FLUJO (puede pesar cientos de MB): no pasa por memoria
  app.post('/api/modelos/:pid/:vid/geometria/:sid', llaveOSesion('autor'), (req, res) => {
    const s = SUBIDAS.get(String(req.params.sid || ''));
    if (!s || s.vid !== String(req.params.vid)) return res.status(404).json({ error: 'subida', mensaje: 'La subida ya no existe: vuelve a empezar.' });
    const destino = path.join(s.dir, 'geometria.cdeg'), w = fs.createWriteStream(destino);
    let bytes = 0, primero = null;
    req.on('data', (c) => { bytes += c.length; if (!primero) primero = c.subarray(0, 4).toString('latin1'); });
    req.on('error', () => { try { w.destroy(); } catch (e) {} });
    w.on('finish', () => {
      if (primero !== 'CDEG') { try { fs.unlinkSync(destino); } catch (e) {} return res.status(400).json({ error: 'formato', mensaje: 'La geometria no empieza con la firma CDEG (ver docs/FORMATO-PAQUETE.md).' }); }
      s.geometria = destino; s.t = Date.now(); res.json({ ok: true, bytes });
    });
    w.on('error', (e) => res.status(500).json({ error: 'disco', mensaje: e.message }));
    req.pipe(w);
  });

  app.post('/api/modelos/:pid/:vid/indice/fin/:sid', llaveOSesion('autor'), express.json({ limit: '4mb' }), (req, res) => {
    const s = SUBIDAS.get(String(req.params.sid || ''));
    if (!s || s.vid !== String(req.params.vid)) return res.status(404).json({ error: 'subida', mensaje: 'La subida ya no existe: vuelve a empezar.' });
    SUBIDAS.delete(req.params.sid);
    if (!s.n) { rmrf(s.dir); return res.status(400).json({ error: 'sin-trozos', mensaje: 'No llego ningun trozo del indice.' }); }
    const rutaGeo = arma(s);
    res.json({ estado: 'armando', trozos: s.n, bytes: s.bytes, geometria: !!rutaGeo });
  });

  app.get('/api/modelos/:pid/:vid/estado', llaveOSesion('lector'), (req, res) => {
    const v = versionDe(req, res); if (!v) return;
    const i = q.uno('SELECT * FROM indices_modelo WHERE version_id = ?', v.id);
    if (!i) return res.json({ estado: 'sin-indice' });
    const t = TRABAJOS.get(v.id);
    res.json({ estado: i.estado, trozos: i.trozos, bytes: i.bytes, geometria: !!i.ruta_geometria, resumen: JSON.parse(i.resumen || '{}'), error: i.error, fecha: i.fecha, avance: t && t.avance });
  });

  // consultas: las del visor (indice-modelos.js), con los mismos filtros (modelo, cat, fam, tip, niv, ambito)
  // v0.32.1 · el hilo de consultas (lib/trabajador-consultas.js): una a la vez, con tope de memoria y de tiempo; si se cae, se vuelve a crear
  /* v0.33.0 · el plazo de cada consulta cuenta desde que EMPIEZA (antes, desde que entraba a la cola: una consulta larga hacía caducar a las que
     esperaban detrás); si una se pasa del plazo solo falla ella y las que esperaban se vuelven a encolar. `alAvance(texto)` recibe la fase. */
  const CONS = { w: null, n: 0, pend: new Map() };
  const PLAZO = () => Number(process.env.CDE_CONSULTAS_SEG || 180) * 1000, PLAZO_COLA = 15 * 60 * 1000;
  const hiloCons = () => {
    if (CONS.w) return CONS.w;
    const w = new Worker(path.join(__dirname, 'trabajador-consultas.js'), { resourceLimits: { maxOldGenerationSizeMb: Number(process.env.CDE_CONSULTAS_MB) || 256 } }); CONS.w = w;
    w.on('message', (m) => {
      const p = CONS.pend.get(m.id); if (!p) return;
      if (m.empieza) { p.corre = true; clearTimeout(p.reloj); p.reloj = setTimeout(() => caeCons(m.id, 'La consulta tardó más de ' + Math.round(PLAZO() / 1000) + ' s y se canceló: acótala con filtros.'), PLAZO()); if (p.alAvance) try { p.alAvance(''); } catch (e) {} return; }
      if (m.avance != null) { if (p.alAvance) try { p.alAvance(String(m.avance)); } catch (e) {} return; }
      CONS.pend.delete(m.id); clearTimeout(p.reloj); if (m.ok) p.ok(m.r); else { const e = new Error(m.error); e.datos = m.datos; p.mal(e); }
    });
    w.on('error', (e) => { if (CONS.w === w) caeCons(0, /out of memory/i.test(String(e && e.message)) ? 'Esta consulta no cabe en la memoria del servidor con un modelo de este tamaño: acótala con filtros.' : 'La consulta al índice falló: ' + String(e && e.message)); });
    w.on('exit', () => { if (CONS.w === w) caeCons(0, 'La consulta al índice se interrumpió.'); });
    return w;
  };
  /** El hilo se cae (o se corta por plazo): falla la consulta que corría (o la `id`), y las que esperaban van a un hilo nuevo. */
  function caeCons(id, motivo) {
    const w = CONS.w; CONS.w = null; if (w) try { w.terminate(); } catch (e) {}
    const siguen = [];
    for (const [k, p] of CONS.pend) { if (k === id || p.corre) { clearTimeout(p.reloj); CONS.pend.delete(k); p.mal(new Error(motivo)); } else siguen.push(p); }
    for (const p of siguen) try { hiloCons().postMessage(p.msg); } catch (e) {}
  }
  function consulta(op, ruta, args, alAvance) {
    return new Promise((ok, mal) => {
      const id = ++CONS.n, msg = { id, op, ruta, args };
      const reloj = setTimeout(() => { const p = CONS.pend.get(id); if (!p) return; CONS.pend.delete(id); p.mal(new Error('El servidor estuvo ocupado demasiado tiempo con otras consultas: vuelve a intentarlo.')); }, PLAZO_COLA);
      CONS.pend.set(id, { ok, mal, reloj, msg, alAvance, corre: false });
      try { hiloCons().postMessage(msg); } catch (e) { clearTimeout(reloj); CONS.pend.delete(id); mal(e); }
    });
  }
  const cierraIndice = (ruta) => { try { I.cierra(ruta); } catch (e) {} if (CONS.w) try { CONS.w.postMessage({ cierra: ruta }); } catch (e) {} };
  const conIndice = (op, args) => (req, res) => {
    const v = versionDe(req, res); if (!v) return;
    const i = q.uno('SELECT * FROM indices_modelo WHERE version_id = ? AND estado = ?', v.id, 'listo');
    if (!i || !fs.existsSync(i.ruta_sqlite)) return res.status(409).json({ error: 'sin-indice', mensaje: 'Esta version aun no tiene indice listo.' });
    consulta(op, i.ruta_sqlite, args(req)).then((r) => res.json(r), (e) => res.status(500).json({ error: 'indice', mensaje: e.message }));   /* v0.32.1: en el hilo de consultas */
  };
  const filtros = (req) => I.filtrosLimpios(req.query || {});
  app.get('/api/modelos/:pid/:vid/tablero', requiereSesion, requiereRol('lector'), conIndice('tablero', (r) => [filtros(r)]));
  app.get('/api/modelos/:pid/:vid/parametros', requiereSesion, requiereRol('lector'), conIndice('parametros', () => []));
  app.get('/api/modelos/:pid/:vid/llenado', requiereSesion, requiereRol('lector'), conIndice('llenado', (r) => [filtros(r), r.query.conCero === '1']));
  app.get('/api/modelos/:pid/:vid/valores', requiereSesion, requiereRol('lector'), conIndice('valores', (r) => [filtros(r), Number(r.query.param) || 0, r.query.conCero === '1', 3000]));
  app.get('/api/modelos/:pid/:vid/inventario', requiereSesion, requiereRol('lector'), conIndice('inventario', (r) => [filtros(r), { cats: r.query.cats, cols: r.query.cols, q: r.query.q }]));

  /**
   * v0.6.2 — EL INDICE ENTERO EN EL NAVEGADOR, como el `props` / IV del Visor BIM Federado (modelos-local.js / exporta-indice.js):
   * los modulos portados de ese visor (Filtro con sectores, Metricas BIM, COBie/Uniclass, Modelos/Planos) leen `props.byParam`
   * (parametro -> valor -> [elementos]) y `props.params`. Se entrega tal cual sale del indice SQLite del visor (tablas attr/val/eav)
   * mas las canonicas "● Categoria / Familia / Tipo / Nivel / Modelo" de la tabla elem. Un parametro con mas de 3000 valores
   * distintos (longitudes, areas...) se omite igual que en el visor; esas cantidades se piden aparte (/cantidades).
   * Formato: { total, params: [nombre...], vals: [texto...], byParam: [[iParam, [[iVal, [e...]], ...]], ...] }
   */
  const PROPS_EN_CURSO = new Map();   // archivo de copia -> promesa de su construcción
  app.get('/api/modelos/:pid/:vid/props', requiereSesion, requiereRol('lector'), (req, res) => {
    const v = versionDe(req, res); if (!v) return;
    const i = q.uno('SELECT * FROM indices_modelo WHERE version_id = ? AND estado = ?', v.id, 'listo');
    if (!i || !fs.existsSync(i.ruta_sqlite)) return res.status(409).json({ error: 'sin-indice', mensaje: 'Esta version aun no tiene indice listo.' });
    try {
      const TOPE = Number(req.query.tope) || 3000;
      // v0.29.2: armar esta respuesta recorre el índice entero (segundos en un federado): se guarda junto al índice y las siguientes veces sale del disco.
      // La clave lleva el tamaño y la fecha del índice: si el índice cambia, la copia deja de valer.
      const stI = fs.statSync(i.ruta_sqlite), copia = i.ruta_sqlite + '.props.' + stI.size + '.' + Math.round(stI.mtimeMs) + '.' + TOPE + '.json';
      if (fs.existsSync(copia)) { res.set('Content-Type', 'application/json; charset=utf-8'); res.set('X-CDE-Props', 'copia'); return fs.createReadStream(copia).on('error', () => { try { res.destroy(); } catch (e) {} }).pipe(res); }
      // v0.30.1: se arma en un HILO APARTE (lib/trabajador-props.js), no en el del servidor: en un modelo grande tarda decenas de segundos y,
      // hecho aquí, el servidor dejaba de responder (Render lo daba por caído y lo reiniciaba: HTTP 502). Con tope de memoria propio: si no
      // alcanza, falla esta consulta y no el servidor. Varias peticiones del mismo índice esperan a la misma construcción.
      let p = PROPS_EN_CURSO.get(copia);
      if (!p) {
        p = new Promise((ok, mal) => {
          let w; try { w = new Worker(path.join(__dirname, 'trabajador-props.js'), { workerData: { ruta: i.ruta_sqlite, copia, tope: TOPE }, resourceLimits: { maxOldGenerationSizeMb: 220 } }); } catch (e) { return mal(e); }
          w.once('message', (m) => (m && m.ok ? ok() : mal(new Error((m && m.error) || 'no se pudo armar'))));
          w.once('error', (e) => mal(new Error(/out of memory/i.test(String(e && e.message)) ? 'El índice de este modelo es demasiado grande para armarlo entero con la memoria del servidor.' : String(e && e.message))));
          w.once('exit', (c) => { if (c !== 0) mal(new Error('La construcción del índice se interrumpió.')); });
        }).finally(() => PROPS_EN_CURSO.delete(copia));
        PROPS_EN_CURSO.set(copia, p);
      }
      p.then(() => { res.set('Content-Type', 'application/json; charset=utf-8'); fs.createReadStream(copia).on('error', () => { try { res.destroy(); } catch (e) {} }).pipe(res); },
        (e) => { if (!res.headersSent) res.status(500).json({ error: 'indice', mensaje: e.message }); });
    } catch (e) { res.status(500).json({ error: 'indice', mensaje: e.message }); }
  });
  /** Cantidades (area / longitud / volumen) de unos elementos, leidas de sus parametros (como pideCantidades del visor, que se lo pedia al modelo). */
  app.post('/api/modelos/:pid/:vid/cantidades', requiereSesion, requiereRol('lector'), require('express').json({ limit: '4mb' }), (req, res) => {
    const v = versionDe(req, res); if (!v) return;
    const i = q.uno('SELECT * FROM indices_modelo WHERE version_id = ? AND estado = ?', v.id, 'listo');
    if (!i || !fs.existsSync(i.ruta_sqlite)) return res.status(409).json({ error: 'sin-indice' });
    try {
      const db = I.abre(i.ruta_sqlite), es = (Array.isArray((req.body || {}).e) ? req.body.e : []).map(Number).filter(Number.isFinite).slice(0, 60000);
      const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s*\[.*$/, '').trim();
      const RX = { area: /^(area|superficie)$/, vol: /^(volumen|volume)$/, largo: /^(longitud|length|largo)$/ };
      const casilla = {}; for (const a of db.prepare('SELECT id, nombre FROM attr').all()) { const n = norm(a.nombre); for (const [k, rx] of Object.entries(RX)) if (rx.test(n)) casilla[a.id] = k; }
      const ids = Object.keys(casilla).map(Number), out = {};
      if (ids.length && es.length) {
        const aNum = (x) => { const m = String(x == null ? '' : x).trim().match(/^-?\d[\d.,]*/); if (!m) return null; let t = m[0].replace(/[.,]+$/, ''); const ic = t.lastIndexOf(','), ip = t.lastIndexOf('.'); if (ic >= 0 && ip >= 0) t = ic > ip ? t.replace(/\./g, '').replace(',', '.') : t.replace(/,/g, ''); else if (ic >= 0) t = (t.length - ic - 1) === 3 ? t.replace(',', '') : t.replace(',', '.'); const n = parseFloat(t); return isFinite(n) ? n : null; };
        for (let k = 0; k < es.length; k += 900) { const lote = es.slice(k, k + 900); const st2 = db.prepare('SELECT eav.e AS e, eav.a AS a, val.v AS v FROM eav JOIN val ON val.id = eav.v WHERE eav.a IN (' + ids.map(() => '?').join(',') + ') AND eav.e IN (' + lote.map(() => '?').join(',') + ')'); for (const r of st2.all(...ids, ...lote)) { const n = aNum(r.v); if (n == null) continue; const o = out[r.e] || (out[r.e] = { area: 0, largo: 0, vol: 0 }); o[casilla[r.a]] = n; } }
      }
      res.json({ cantidades: out });
    } catch (e) { res.status(500).json({ error: 'indice', mensaje: e.message }); }
  });
  /** Indice de PLANOS del proyecto para Modelos/Planos (lo que en el visor armaba "Buscar en todo el proyecto > Rehacer indice" sobre Forma): los PDF del CDE con nombre, descripcion, carpeta y version. */
  app.get('/api/proyectos/:pid/planos-indice', requiereSesion, requiereRol('lector'), (req, res) => {
    const filas = q.todos("SELECT c.id AS cid, c.nombre, c.carpeta, c.atributos, v.id AS vid, v.n, v.archivo, v.revision, v.fecha, v.resumen FROM contenedores c JOIN versiones v ON v.contenedor_id = c.id WHERE c.proyecto_id = ? AND c.borrado = '' AND v.n = (SELECT MAX(n) FROM versiones WHERE contenedor_id = c.id) ORDER BY c.carpeta, c.nombre", req.pid)
      .filter(r => /\.pdf$/i.test(r.archivo || '')).map(r => { let at = {}, rs = {}; try { at = JSON.parse(r.atributos || '{}'); } catch (e) {} try { rs = JSON.parse(r.resumen || '{}'); } catch (e) {}
        return { id: r.vid, cid: r.cid, name: r.archivo, nombre: r.nombre, desc: at.descripcion || rs.descripcion || '', ruta: r.carpeta || '', version: r.n, vers: r.n, ext: 'pdf', revision: r.revision, fecha: r.fecha }; });
    res.json({ project: req.pid, cuando: new Date().toISOString(), motor: 'servidor', completo: true, filas, carpetas: new Set(filas.map(f => f.ruta)).size });
  });

  /** Propio del CDE (no esta en el visor): la clasificacion de TODOS los elementos, en columnas, para que el visor liviano
   *  coloree y aisle sin pedir nada mas: { e: [...], modelo: [...], cat: [...], fam: [...], tip: [...], niv: [...] } con
   *  diccionarios (los textos repetidos van una vez). Lee la tabla elem del indice del visor tal cual. */
  app.get('/api/modelos/:pid/:vid/elementos', requiereSesion, requiereRol('lector'), (req, res) => {
    const v = versionDe(req, res); if (!v) return;
    const i = q.uno('SELECT * FROM indices_modelo WHERE version_id = ? AND estado = ?', v.id, 'listo');
    if (!i || !fs.existsSync(i.ruta_sqlite)) return res.status(409).json({ error: 'sin-indice', mensaje: 'Esta version aun no tiene indice listo.' });
    try {
      const db = I.abre(i.ruta_sqlite), dic = {}, out = { e: [], modelo: [], cat: [], fam: [], tip: [], niv: [], nombre: [] };
      const idDe = (col, t) => { const m = dic[col] || (dic[col] = new Map()); let k = m.get(t); if (k == null) { k = m.size; m.set(t, k); } return k; };
      for (const r of recorre(db, 'SELECT e, nombre, modelo, cat, fam, tip, niv FROM elem WHERE clase = 1 ORDER BY e')) {
        out.e.push(Number(r.e)); out.nombre.push(String(r.nombre || ''));
        for (const c of ['modelo', 'cat', 'fam', 'tip', 'niv']) out[c].push(idDe(c, String(r[c] || '')));
      }
      const dics = {}; for (const c of Object.keys(dic)) dics[c] = [...dic[c].keys()];
      res.json({ n: out.e.length, columnas: out, diccionarios: dics });
    } catch (e) { res.status(500).json({ error: 'indice', mensaje: e.message }); }
  });
  /** Las propiedades de UN elemento (lo que muestra el panel al hacer clic). */
  app.get('/api/modelos/:pid/:vid/elemento/:e', requiereSesion, requiereRol('lector'), (req, res) => {
    const v = versionDe(req, res); if (!v) return;
    const i = q.uno('SELECT * FROM indices_modelo WHERE version_id = ? AND estado = ?', v.id, 'listo');
    if (!i || !fs.existsSync(i.ruta_sqlite)) return res.status(409).json({ error: 'sin-indice' });
    try {
      const db = I.abre(i.ruta_sqlite), e = Number(req.params.e) || 0;
      const el = db.prepare('SELECT * FROM elem WHERE e = ?').get(e);
      const props = db.prepare('SELECT attr.nombre AS n, val.v AS v FROM eav JOIN attr ON attr.id = eav.a JOIN val ON val.id = eav.v WHERE eav.e = ? ORDER BY attr.nombre').all(e).map(r => [String(r.n), String(r.v == null ? '' : r.v)]);
      res.json({ elemento: el, propiedades: props });
    } catch (e) { res.status(500).json({ error: 'indice', mensaje: e.message }); }
  });

  /** v0.4 (visor como el Visor BIM Federado): los elementos que tienen ALGUNO de los valores pedidos en un parametro
   *  (o ninguno, con vacio=1) para los filtros "+ Añadir filtro" sobre cualquier parametro del proyecto: { e: [...] }. */
  app.get('/api/modelos/:pid/:vid/elementos-con', requiereSesion, requiereRol('lector'), (req, res) => {
    const v = versionDe(req, res); if (!v) return;
    const i = q.uno('SELECT * FROM indices_modelo WHERE version_id = ? AND estado = ?', v.id, 'listo');
    if (!i || !fs.existsSync(i.ruta_sqlite)) return res.status(409).json({ error: 'sin-indice' });
    try {
      const db = I.abre(i.ruta_sqlite), a = Number(req.query.param) || 0;
      const vals = String(req.query.valores || '').split('\u0001').filter(x => x !== '').slice(0, 500);
      let rows;
      if (req.query.vacio === '1') rows = db.prepare('SELECT el.e AS e FROM elem el WHERE el.clase = 1 AND NOT EXISTS (SELECT 1 FROM eav WHERE eav.e = el.e AND eav.a = ?)').all(a);
      else if (!vals.length) rows = db.prepare('SELECT DISTINCT eav.e AS e FROM eav JOIN elem el ON el.e = eav.e WHERE eav.a = ? AND el.clase = 1').all(a);
      else rows = db.prepare('SELECT DISTINCT eav.e AS e FROM eav JOIN val ON val.id = eav.v JOIN elem el ON el.e = eav.e WHERE eav.a = ? AND el.clase = 1 AND val.v IN (' + vals.map(() => '?').join(',') + ')').all(a, ...vals);
      res.json({ e: rows.map(r => Number(r.e)) });
    } catch (e) { res.status(500).json({ error: 'indice', mensaje: e.message }); }
  });

  /** v0.5 (Niveles / Ambientes y Flujos hospitalarios, como el visor): los AMBIENTES del indice (Habitaciones, Rooms,
   *  Spaces) con sus datos: numero, nombre, nivel, area, CGM_Area Inicial / Normativa, CGM_Subdepartamento (UPSS), codigo.
   *  Las expresiones son las de buildRooms() del visor; aqui el nombre del parametro va sin su grupo ("Cotas / Área" -> "Área"). */
  const RX_AMB = { cat: /^(revit\s+)?(rooms?|habitaci[oó]n(es)?|ambientes?|spaces?|espacios?|mep\s*spaces?|ifcspace)$/i,
    num: /^(number|n[uú]mero|numero|room\s*number|n[uú]m\.?)$/i, name: /^(name|nombre|room\s*name|long\s*name)$/i,
    level: /^(level|nivel|reference\s*level|nivel\s*de\s*referencia|schedule\s*level|planta|storey)$/i, area: /^([aá]rea|area)$/i,
    areaIni: /^CGM_?\s*Area\s*Inicial$/i, areaNorma: /^CGM_?\s*Area\s*Normativa$/i, subdep: /^CGM_?\s*Subdepartamento$/i, cod: /(^|[_\s])C[OÓ]DIGO[\s_]*(DE[\s_]*)?AMBIENTE$/i, dep: /^(department|departamento)$/i };
  const RX_PUERTA = { cat: /^(revit\s+)?(puertas?|doors?)$/i, ancho: /^(ancho|width|anchura|ancho de hoja|ancho de paso|ancho libre|clear width|rough width|ancho en bruto)$/i };
  const corto = (n) => { const i = String(n).lastIndexOf(' / '); return i >= 0 ? String(n).slice(i + 3).trim() : String(n).trim(); };
  /** Un valor con unidad ("0.90 m", "900 mm", "90 cm", "2' 11\"") a metros, o 0. Pura. */
  function metrosDe(v) {
    const s = String(v == null ? '' : v).trim().replace(',', '.');
    const m = /^(-?\d+(?:\.\d+)?)\s*(mm|cm|m|ft|in|'|")?/i.exec(s); if (!m) return 0;
    const n = parseFloat(m[1]), u = (m[2] || '').toLowerCase();
    if (!(n > 0)) return 0;
    if (u === 'mm') return n / 1000; if (u === 'cm') return n / 100; if (u === 'ft' || u === "'") return n * 0.3048; if (u === 'in' || u === '"') return n * 0.0254;
    return n >= 50 ? n / 1000 : n >= 8 ? n / 100 : n;   // sin unidad: 900 -> mm, 90 -> cm, 0.9 -> m
  }
  function elementosDeCategoria(db, rx) {
    const out = []; for (const r of recorre(db, 'SELECT e, nombre, cat, niv FROM elem WHERE clase = 1')) if (rx.test(String(r.cat || '').trim())) out.push({ e: Number(r.e), nombre: String(r.nombre || ''), cat: String(r.cat || ''), niv: String(r.niv || '') });
    return out;
  }
  /** Los valores de los parametros cuyo nombre corto cumple alguna de las expresiones, por elemento: Map e -> { clave: valor }. */
  function paramsPorRegex(db, es, rxs) {
    const attrs = db.prepare('SELECT id, nombre FROM attr').all().map(a => { const c = corto(a.nombre); for (const k in rxs) if (rxs[k].test(c)) return { id: Number(a.id), k, nombre: String(a.nombre) }; return null; }).filter(Boolean);
    const set = new Set(es), out = new Map(); if (!attrs.length) return out;
    for (const a of attrs) for (const r of recorre(db, 'SELECT eav.e AS e, val.v AS v FROM eav JOIN val ON val.id = eav.v WHERE eav.a = ?', a.id)) {
      const e = Number(r.e); if (!set.has(e)) continue;
      let o = out.get(e); if (!o) { o = {}; out.set(e, o); }
      if (o[a.k] === undefined || o[a.k] === '') { o[a.k] = String(r.v || ''); o[a.k + '_de'] = a.nombre; }
    }
    return out;
  }
  app.get('/api/modelos/:pid/:vid/ambientes', requiereSesion, requiereRol('lector'), (req, res) => {
    const v = versionDe(req, res); if (!v) return;
    const i = q.uno('SELECT * FROM indices_modelo WHERE version_id = ? AND estado = ?', v.id, 'listo');
    if (!i || !fs.existsSync(i.ruta_sqlite)) return res.status(409).json({ error: 'sin-indice' });
    try {
      const db = I.abre(i.ruta_sqlite), L = elementosDeCategoria(db, RX_AMB.cat);
      const P = paramsPorRegex(db, L.map(x => x.e), { num: RX_AMB.num, name: RX_AMB.name, level: RX_AMB.level, area: RX_AMB.area, areaIni: RX_AMB.areaIni, areaNorma: RX_AMB.areaNorma, subdep: RX_AMB.subdep, cod: RX_AMB.cod, dep: RX_AMB.dep });
      const ambientes = L.map(x => { const p = P.get(x.e) || {}; const nombre = (p.name || x.nombre.replace(/\s*\[\d+\]\s*$/, '') || ('Ambiente ' + x.e)).trim(); return { e: x.e, nombre, num: p.num || '', nivel: p.level || x.niv || '', area: p.area || '', areaIni: p.areaIni || '', areaNorma: p.areaNorma || '', subdep: p.subdep || p.dep || '', cod: (p.cod || '').trim(), cat: x.cat }; });
      ambientes.sort((a, b) => a.nivel.localeCompare(b.nivel, 'es') || a.num.localeCompare(b.num, 'es', { numeric: true }) || a.nombre.localeCompare(b.nombre, 'es'));
      res.json({ ambientes });
    } catch (e) { res.status(500).json({ error: 'indice', mensaje: e.message }); }
  });
  /** v0.5: las PUERTAS del indice con su ancho en metros (del parametro Ancho / Width si lo tiene; si no, 0 y el visor usa su caja). */
  app.get('/api/modelos/:pid/:vid/puertas', requiereSesion, requiereRol('lector'), (req, res) => {
    const v = versionDe(req, res); if (!v) return;
    const i = q.uno('SELECT * FROM indices_modelo WHERE version_id = ? AND estado = ?', v.id, 'listo');
    if (!i || !fs.existsSync(i.ruta_sqlite)) return res.status(409).json({ error: 'sin-indice' });
    try {
      const db = I.abre(i.ruta_sqlite), L = elementosDeCategoria(db, RX_PUERTA.cat), P = paramsPorRegex(db, L.map(x => x.e), { ancho: RX_PUERTA.ancho });
      res.json({ puertas: L.map(x => { const p = P.get(x.e) || {}; const m = metrosDe(p.ancho); return { e: x.e, nombre: x.nombre, niv: x.niv, ancho: m, anchoDe: m ? 'parámetro «' + corto(p.ancho_de) + '»' : '' }; }) });
    } catch (e) { res.status(500).json({ error: 'indice', mensaje: e.message }); }
  });
  /** v0.5: la configuracion de Flujos hospitalarios del proyecto (relaciones exigidas, reglas de clases, maximo a la salida,
   *  ancho de camilla, salidas marcadas a mano): la lee cualquiera, la guarda el gestor; va en config.flujosHospitalarios. */
  /*
   * v0.32.0 · TABLAS DE PLANIFICACIÓN (metrados por agrupación de parámetros). Una tabla es una RECETA guardada en el proyecto (config.tablasPlan),
   * para todo el equipo y para cualquier modelo: pestañas por un campo (opcional), niveles de agrupación (campos, en orden) y cantidades a sumar.
   * Un campo es una dimensión normalizada ({ tipo: 'dim', dim: modelo|cat|fam|tip|niv }) o un parámetro POR NOMBRE ({ tipo: 'param', nombre }): los
   * ids de parámetro cambian de un índice a otro; el nombre no. La receta se calcula sobre el índice del modelo abierto (ruta tabla-planificacion).
   */
  const TPm = require('./tabla-plan'), recetaTP = TPm.receta, numTP = TPm.numero;
  app.get('/api/proyectos/:pid/tablas-planificacion', requiereSesion, requiereRol('lector'), (req, res) => {
    const p = q.uno('SELECT config FROM proyectos WHERE id = ?', req.pid); let cfg = {}; try { cfg = JSON.parse(p.config || '{}'); } catch (e) {}
    res.json({ tablas: Array.isArray(cfg.tablasPlan) ? cfg.tablasPlan : [], puedeGuardar: (() => { const R = require('./iso19650').RANGO_ROL; return (R[req.rol] || 0) >= (R.autor || 0); })() });
  });
  app.put('/api/proyectos/:pid/tablas-planificacion', requiereSesion, requiereRol('autor'), express.json({ limit: '1mb' }), (req, res) => {
    const L = req.body && req.body.tablas; if (!Array.isArray(L)) return res.status(400).json({ error: 'datos' });
    const limpias = L.slice(0, 100).map(t => { const r = recetaTP(t || {}), nombre = String((t && t.nombre) || '').trim().slice(0, 120); if (!nombre || !r.grupos.length) return null; return Object.assign({ id: /^[a-z0-9]{4,24}$/.test(String(t.id || '')) ? String(t.id) : 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), nombre, nota: String(t.nota || '').slice(0, 300), por: String(t.por || req.quien || ''), cuando: String(t.cuando || new Date().toISOString()) }, r); }).filter(Boolean);
    const p = q.uno('SELECT config FROM proyectos WHERE id = ?', req.pid); let cfg = {}; try { cfg = JSON.parse(p.config || '{}'); } catch (e) {}
    cfg.tablasPlan = limpias; q.corre('UPDATE proyectos SET config = ? WHERE id = ?', JSON.stringify(cfg), req.pid);
    audita(req.quien, 'tablas-planificacion.guardar', req.pid, '', { tablas: limpias.length }); res.json({ ok: true, tablas: limpias });
  });
  /*
   * v0.33.0 · la tabla calculada queda GUARDADA junto al índice (una por receta): la segunda vez no se calcula. Con `porPasos` la petición no
   * espera: devuelve un número de trabajo y el visor pregunta cada segundo en qué fase va (así se ve qué hace y cuánto lleva).
   */
  const crypto = require('crypto'), TPT = new Map();   // trabajo -> { estado: cola|calculando|listo|error, fase, t0, archivo, mensaje, datos, clave }
  const archivoTP = (ruta, receta) => { let st = null; try { st = fs.statSync(ruta); } catch (e) {} return ruta + '.tp.' + (st ? st.size + '.' + Math.round(st.mtimeMs) : '0') + '.' + crypto.createHash('sha1').update(JSON.stringify(receta) + '|auto6').digest('hex').slice(0, 16) + '.json'; };
  const podaTP = (ruta) => { try { const dir = path.dirname(ruta), base = path.basename(ruta) + '.tp.'; const fs_ = fs.readdirSync(dir).filter(n => n.startsWith(base) && n.endsWith('.json')).map(n => ({ n, t: fs.statSync(path.join(dir, n)).mtimeMs })).sort((x, y) => y.t - x.t); for (const f of fs_.slice(40)) try { fs.unlinkSync(path.join(dir, f.n)); } catch (e) {} } catch (e) {} };
  const enviaTP = (res, archivo) => { res.type('application/json'); const f = fs.createReadStream(archivo); f.on('error', () => { if (!res.headersSent) res.status(500).json({ error: 'indice', mensaje: 'No se pudo leer la tabla guardada.' }); else res.end(); }); f.pipe(res); };
  const lanzaTP = (ruta, receta, archivo, T) => consulta('tabla-plan', ruta, [receta, archivo], (fase) => { if (T) { T.estado = 'calculando'; if (!T.tIni) T.tIni = Date.now(); if (fase) T.fase = fase; } }).then((r) => { podaTP(ruta); return r; });
  app.post('/api/modelos/:pid/:vid/tabla-planificacion', requiereSesion, requiereRol('lector'), express.json({ limit: '200kb' }), (req, res) => {
    const v = versionDe(req, res); if (!v) return;
    const i = q.uno('SELECT * FROM indices_modelo WHERE version_id = ? AND estado = ?', v.id, 'listo');
    if (!i || !fs.existsSync(i.ruta_sqlite)) return res.status(409).json({ error: 'sin-indice', mensaje: 'Esta versión aún no tiene índice listo.' });
    const receta = recetaTP(req.body || {}); delete receta.excluye;   /* lo excluido se aplica al mostrar: no cambia el cálculo ni su archivo guardado */
    const archivo = archivoTP(i.ruta_sqlite, receta);
    if (!receta.grupos.length) return res.status(400).json({ error: 'datos', mensaje: 'La tabla necesita al menos un nivel de agrupación.' });
    if (!(req.body || {}).rehacer && fs.existsSync(archivo)) return enviaTP(res, archivo);
    if (!(req.body || {}).porPasos) return lanzaTP(i.ruta_sqlite, receta, archivo, null).then(() => enviaTP(res, archivo), (e) => res.status(e.datos ? 400 : 500).json({ error: e.datos ? 'datos' : 'indice', mensaje: e.message }));
    for (const [id, T] of TPT) { if (Date.now() - T.t0 > 30 * 60 * 1000) TPT.delete(id); else if (T.clave === archivo && (T.estado === 'cola' || T.estado === 'calculando')) return res.json({ trabajo: id }); }
    const id = 'tp' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8), T = { estado: 'cola', fase: '', t0: Date.now(), tIni: 0, archivo, clave: archivo, pid: req.pid, vid: v.id }; TPT.set(id, T);
    lanzaTP(i.ruta_sqlite, receta, archivo, T).then(() => { T.estado = 'listo'; }, (e) => { T.estado = 'error'; T.mensaje = e.message; T.datos = !!e.datos; console.error('[tabla-planificacion]', v.id, e.message); });
    res.json({ trabajo: id });
  });
  /*
   * v0.35.0 · LOOKAHEAD 4D. El cronograma sale del propio modelo: cada elemento trae en sus parámetros la partida y sus fechas (inicio y fin de línea base
   * y, si existen, inicio y fin real). El cálculo es el de las tablas de planificación (agrupar por esos parámetros); aquí solo se guarda, por proyecto,
   * QUÉ parámetro es cada cosa, las fechas reales registradas a mano por actividad y los protocolos emitidos (config.lookahead).
   */
  const isoLA = (v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) ? String(v) : '';
  const FOTO_ID = /^f[a-z0-9]{8,40}$/i;
  /* v0.36.0 · registro de calidad de un protocolo (formato por tipo de partida, mediciones, equipos) y firmas por rol */
  require('../public/js/protocolo-formatos.js'); const FMT = globalThis.CDE_FORMATOS, ROLES_F = FMT.ROLES.map(r => r[0]);
  const hojaJ = (v, prof) => { if (v == null) return ''; if (typeof v === 'number') return Number.isFinite(v) ? v : ''; if (typeof v === 'string') return v.slice(0, 400); if (prof > 4) return ''; if (Array.isArray(v)) return v.slice(0, 200).map(x => hojaJ(x, prof + 1)); if (typeof v === 'object') { const o = {}; for (const k of Object.keys(v).slice(0, 80)) o[String(k).slice(0, 40)] = hojaJ(v[k], prof + 1); return o; } return ''; };
  const limpiaReg = (r) => { if (!r || typeof r !== 'object' || !FMT.de(String(r.fmt || ''))) return null; const t = (v, m) => String(v == null ? '' : v).slice(0, m), datos = hojaJ(r.datos && typeof r.datos === 'object' ? r.datos : {}, 0);
    return { fmt: String(r.fmt), datos, res: FMT.calcula(String(r.fmt), datos).res, fecha: isoLA(r.fecha), plano: t(r.plano, 200), equipos: (Array.isArray(r.equipos) ? r.equipos : []).map(x => t(x, 40)).filter(Boolean).slice(0, 12), obs: t(r.obs, 1500), por: t(r.por, 120), act: t(r.act, 30) }; };
  const limpiaFirmas = (L) => (Array.isArray(L) ? L : []).filter(f => f && ROLES_F.includes(f.rol)).slice(0, 4).map(f => ({ rol: f.rol, nombre: String(f.nombre || '').slice(0, 120), por: String(f.por || '').slice(0, 120), cuando: String(f.cuando || '').slice(0, 30) }));
  function limpiaLookahead(c) {
    c = c && typeof c === 'object' ? c : {}; const o = { campos: {}, semanas: Math.max(1, Math.min(12, Number(c.semanas) || 6)), reales: {}, protocolos: {}, numerados: c.numerados !== false, planComun: c.planComun === true, atras: Math.max(0, Math.min(99, c.atras == null ? 99 : (Number(c.atras) || 0))), sinModelos: (Array.isArray(c.sinModelos) ? c.sinModelos : []).map(x => String(x).slice(0, 300)).slice(0, 200),
      /* v0.35.7 · formato dado a mano a las fechas que no se reconocen: máscaras de cifras corridas y textos que no son fecha */
      mascaras: (Array.isArray(c.mascaras) ? c.mascaras : []).filter(k => k && Number.isInteger(k.largo) && k.largo >= 4 && k.largo <= 8 && Array.isArray(k.partes) && k.partes.length === 3 && k.partes.every(n => Number.isInteger(n) && n >= 1 && n <= 4) && k.partes[0] + k.partes[1] + k.partes[2] === k.largo && ['dma', 'amd', 'mda'].includes(k.orden)).slice(0, 8).map(k => ({ largo: k.largo, partes: k.partes.slice(), orden: k.orden })),
      noFecha: [...new Set((Array.isArray(c.noFecha) ? c.noFecha : []).map(x => String(x).trim().toUpperCase().slice(0, 80)).filter(Boolean))].slice(0, 300),
      /* v0.36.11 · máscara de cada fecha elegida en la Estructura: dd/mm/aa (dma) o aa/mm/dd (amd) */
      formatos: Object.fromEntries(['inicio', 'fin', 'inicioReal', 'finReal'].filter(k => c.formatos && typeof c.formatos === 'object' && ['dma', 'amd'].includes(c.formatos[k])).map(k => [k, c.formatos[k]])) };
    for (const k of ['codigo', 'descripcion', 'sector', 'inicio', 'fin', 'inicioReal', 'finReal']) { const f = TPm.campo((c.campos || {})[k]); if (f) o.campos[k] = f; }
    /* v0.36.13 · la máscara se elige por PARÁMETRO (solo de los parámetros que el campo tiene elegidos): { inicioReal: { 'SHYD1_FECHA DE INICIO': 'amd' } } */
    o.formatosP = {}; for (const k of ['inicio', 'fin', 'inicioReal', 'finReal']) { const F = c.formatosP && typeof c.formatosP === 'object' ? c.formatosP[k] : null, ns = o.campos[k] && o.campos[k].tipo === 'param' ? (o.campos[k].nombres || [o.campos[k].nombre]) : []; if (!F || typeof F !== 'object') continue;
      const m = {}; for (const n of ns) if (['dma', 'amd'].includes(F[n])) m[n] = F[n]; if (Object.keys(m).length) o.formatosP[k] = m; }
    /* v0.36.19 · JUEGOS armados a mano (Lookahead 4D variable): cada juego dice qué parámetros son su partida, su nombre, su sector y sus fechas; sus máscaras van con las del campo */
    if (c.juegosManual === true) o.juegosManual = true;
    if (['fecha', 'correl'].includes(c.relacion)) o.relacion = c.relacion;
    if (c.relPat && typeof c.relPat === 'object') { const rp = {}; for (const [k, v] of Object.entries(c.relPat).slice(0, 400)) if (typeof k === 'string' && k.length <= 300 && ['fecha', 'correl'].includes(v)) rp[k] = v; if (Object.keys(rp).length) o.relPat = rp; }   /* v0.36.21: relación decidida por patrón */   /* v0.36.20: cómo relaciona la matriz lo planificado con lo real */
    if (Array.isArray(c.juegos)) { o.juegos = c.juegos.slice(0, 20).map(j => { const cj = {}; for (const k of ['codigo', 'descripcion', 'sector', 'inicio', 'fin', 'inicioReal', 'finReal']) { const f = TPm.campo(((j || {}).campos || {})[k]); if (f) cj[k] = f; } return { campos: cj }; });
      for (const k of ['inicio', 'fin', 'inicioReal', 'finReal']) { const F = c.formatosP && typeof c.formatosP === 'object' ? c.formatosP[k] : null; if (!F || typeof F !== 'object') continue; const m = o.formatosP[k] || {};
        for (const j of o.juegos) { const f = j.campos[k]; for (const n of (f && f.tipo === 'param' ? (f.nombres || [f.nombre]) : [])) if (['dma', 'amd'].includes(F[n])) m[n] = F[n]; } if (Object.keys(m).length) o.formatosP[k] = m; } }
    const R = c.reales && typeof c.reales === 'object' ? c.reales : {}; for (const k of Object.keys(R).slice(0, 5000)) { const r = R[k] || {}, ini = isoLA(r.ini), fin = isoLA(r.fin); if (ini || fin) o.reales[String(k).slice(0, 400)] = { ini, fin, por: String(r.por || '').slice(0, 120), cuando: String(r.cuando || '').slice(0, 30) }; }
    const P = c.protocolos && typeof c.protocolos === 'object' ? c.protocolos : {}; for (const k of Object.keys(P).slice(0, 5000)) { const r = P[k] || {}, n = String(r.n || '').slice(0, 20); if (/^PL-\d{3,6}$/.test(n)) { const pr = o.protocolos[String(k).slice(0, 400)] = { n, por: String(r.por || '').slice(0, 120), cuando: String(r.cuando || '').slice(0, 30) }, cf = r.conf && typeof r.conf === 'object' ? r.conf : null;
      /* v0.35.6 · la conformidad del protocolo: NOD, liberación en campo, resultado de la verificación y si el modelo está actualizado */
      if (cf) { const sn = (v) => v === 'si' || v === 'no' ? v : '', f = (v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) ? String(v) : '', t = (v, m) => String(v == null ? '' : v).slice(0, m);
        pr.conf = { nod: sn(cf.nod), nodCod: t(cf.nodCod, 60), nodDesde: f(cf.nodDesde), nodCierre: f(cf.nodCierre), liberada: sn(cf.liberada), liberadaPor: t(cf.liberadaPor, 120), resultado: ['correcto', 'no-verificado'].includes(cf.resultado) ? cf.resultado : '', enModelo: sn(cf.enModelo), obs: t(cf.obs, 1500), por: t(cf.por, 120), cuando: t(cf.cuando, 30), actPor: t(cf.actPor, 120), act: t(cf.act, 30),
          fotos: (Array.isArray(cf.fotos) ? cf.fotos : []).filter(x => x && FOTO_ID.test(String(x.id || ''))).slice(0, 12).map(x => ({ id: String(x.id), nombre: t(x.nombre, 160), por: t(x.por, 120), cuando: t(x.cuando, 30) })) }; }
      const rg = limpiaReg(r.reg); if (rg) pr.reg = rg; const fs = limpiaFirmas(r.firmas); if (fs.length) pr.firmas = fs; } }
    /* equipos de medición con su certificado de calibración */
    o.equipos = (Array.isArray(c.equipos) ? c.equipos : []).filter(e => e && /^[a-z0-9]{4,40}$/i.test(String(e.id || '')) && String(e.nombre || '').trim()).slice(0, 300).map(e => ({ id: String(e.id), nombre: String(e.nombre).slice(0, 120), serie: String(e.serie || '').slice(0, 80), cert: String(e.cert || '').slice(0, 80), emision: isoLA(e.emision), vence: isoLA(e.vence) }));
    return o;
  }
  /* v0.35.7 · fotos de obra de la conformidad de un protocolo. Solo imágenes (se mira la firma del archivo, no lo que diga el navegador); cada una en su
     carpeta del almacén, con un id que pone el servidor: la ruta nunca sale de lo que escribe el usuario. */
  const TIPO_FOTO = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
  const firmaFoto = (b) => !Buffer.isBuffer(b) || b.length < 16 ? '' : (b[0] === 0xFF && b[1] === 0xD8 && b[2] === 0xFF) ? 'image/jpeg' : (b.readUInt32BE(0) === 0x89504E47 && b.readUInt32BE(4) === 0x0D0A1A0A) ? 'image/png' : (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') ? 'image/webp' : '';
  /* v0.36.19 · «Lookahead 4D variable» (módulo de prueba): guarda su propia configuración y sus protocolos aparte (config.lookaheadVar), sin tocar los del Lookahead 4D */
  const LK = (req) => String((req.query || {}).variante || '') === 'variable' ? 'lookaheadVar' : 'lookahead';
  const rutaFoto = (pid, fid) => { for (const t of Object.keys(TIPO_FOTO)) { const rel = [pid, 'lookahead', fid, 'foto.' + TIPO_FOTO[t]].join('/'); if (ctx.almacen.existe(rel)) return { rel, tipo: t }; } return null; };
  app.post('/api/proyectos/:pid/lookahead/fotos', requiereSesion, requiereRol('autor'), require('express').raw({ type: () => true, limit: '12mb' }), async (req, res) => {
    const tipo = firmaFoto(req.body); if (!tipo) return res.status(415).json({ error: 'formato', mensaje: 'Solo se aceptan fotos en JPG, PNG o WebP (hasta 12 MB).' });
    try { const fid = 'f' + id('').replace(/[^a-z0-9]/gi, ''), g = await ctx.almacen.guarda(req.pid, 'lookahead', fid, 'foto.' + TIPO_FOTO[tipo], req.body);
      /* v0.35.8 · la misma foto (el mismo archivo, sin copiarlo) queda en Seguimiento de obra › Fotos, en la carpeta (ambiente) del sector, bloque o zona de la actividad en el modelo */
      let obra = ''; try { const t = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n), amb = t(req.query.ambiente, 160), nom = t(req.query.nombre, 170).replace(/[\\/]/g, '-') || ('foto.' + TIPO_FOTO[tipo]); obra = id('of');
        q.corre('INSERT INTO obra_fotos (id, proyecto_id, tarea_id, parte_id, autor, fecha, nombre, ruta, tamano, mime, nota, es360, ambiente) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)', obra, req.pid, '', '', req.quien, ahora(), nom, g.ruta, g.tamano, tipo, t(req.query.nota, 400), 0, amb); } catch (e) { obra = ''; }
      audita(req.quien, 'lookahead.foto', req.pid, '', { id: fid, tamano: g.tamano, obra }); res.json({ ok: true, foto: { id: fid, tamano: g.tamano, tipo, obra } });
    } catch (e) { res.status(500).json({ error: 'almacen', mensaje: e.message }); }
  });
  app.get('/api/proyectos/:pid/lookahead/fotos/:fid', requiereSesion, requiereRol('lector'), (req, res) => {
    const f = FOTO_ID.test(String(req.params.fid)) ? rutaFoto(req.pid, String(req.params.fid)) : null; if (!f) return res.status(404).json({ error: 'no-existe' });
    res.setHeader('Content-Type', f.tipo); res.setHeader('Cache-Control', 'private, max-age=86400'); res.setHeader('X-Content-Type-Options', 'nosniff'); ctx.almacen.flujo(f.rel).pipe(res);
  });
  app.get('/api/proyectos/:pid/lookahead', requiereSesion, requiereRol('lector'), (req, res) => {
    const p = q.uno('SELECT config FROM proyectos WHERE id = ?', req.pid); let cfg = {}; try { cfg = JSON.parse(p.config || '{}'); } catch (e) {}
    res.json({ config: cfg[LK(req)] ? limpiaLookahead(cfg[LK(req)]) : null, quien: String(req.quien || ''), puedeGuardar: (() => { const R = require('./iso19650').RANGO_ROL; return (R[req.rol] || 0) >= (R.autor || 0); })() });
  });
  /* v0.35.8 · LA CONFORMIDAD DE UN PROTOCOLO, SOLA (para llenarla desde el celular o la tableta, sin abrir el modelo). Las mismas reglas que en el visor: nombre de la persona
     (no el alias de la licencia), código de la NOD, su fecha una sola vez y su cierre, y quién libera. Solo toca ese protocolo. */
  app.put('/api/proyectos/:pid/lookahead/conformidad', requiereSesion, requiereRol('autor'), require('express').json({ limit: '200kb' }), (req, res) => {
    const b = req.body || {}, clave = String(b.clave || ''), d = b.conf && typeof b.conf === 'object' ? b.conf : null, mal = (m) => res.status(400).json({ error: 'datos', mensaje: m });
    const p = q.uno('SELECT config FROM proyectos WHERE id = ?', req.pid); let cfg = {}; try { cfg = JSON.parse(p.config || '{}'); } catch (e) {}
    const lk = limpiaLookahead(cfg[LK(req)] || {}), pr = lk.protocolos[clave]; if (!d || !pr) return res.status(404).json({ error: 'no-existe', mensaje: 'Ese protocolo no está en el proyecto.' });
    const ant = pr.conf || {}, sn = (v) => v === 'si' || v === 'no' ? v : '', t = (v, n) => String(v == null ? '' : v).trim().slice(0, n), ah = ahora(), hoyI = new Date(Date.now() - 5 * 3600e3).toISOString().slice(0, 10), alias = String(req.quien || '').split('@')[0].toLowerCase(), esAlias = (n) => !n || /@/.test(n) || n.toLowerCase() === alias;
    const c = { nod: sn(d.nod), nodCod: t(d.nodCod, 60), nodDesde: isoLA(d.nodDesde), nodCierre: '', liberada: sn(d.liberada), liberadaPor: t(d.liberadaPor, 120), resultado: ['correcto', 'no-verificado'].includes(d.resultado) ? d.resultado : '', enModelo: sn(d.enModelo), obs: t(d.obs, 1500), por: t(d.por, 120) || (esAlias(ant.por) ? '' : ant.por), cuando: ant.cuando || ah, actPor: '', act: ah };
    if (esAlias(c.por)) return mal('Escribe el nombre y apellido de quien elabora la conformidad (no el de la licencia).'); c.actPor = t(d.actPor, 120) || c.por;
    const viejas = ant.fotos || []; c.fotos = (Array.isArray(d.fotos) ? d.fotos : viejas).filter(x => x && FOTO_ID.test(String(x.id || ''))).slice(0, 12).map(x => viejas.find(y => y.id === x.id) || { id: String(x.id), nombre: t(x.nombre, 160), por: c.actPor, cuando: ah });
    const habia = ant.nod === 'si' && !!ant.nodDesde, cierre = isoLA(d.nodCierre);
    if (c.nod === 'si' && !(habia && cierre)) { c.nodCod = c.nodCod || (habia ? ant.nodCod : ''); if (!c.nodCod) return mal('Indica el código de la NOD.'); c.nodDesde = habia ? ant.nodDesde : (c.nodDesde || hoyI); if (c.nodDesde > hoyI) return mal('La fecha de la NOD no puede ser futura.'); }
    else if (habia) { c.nod = 'no'; c.nodCod = ant.nodCod; c.nodDesde = ant.nodDesde; c.nodCierre = cierre || hoyI; if (c.nodCierre < c.nodDesde) return mal('La fecha de cierre de la NOD no puede ser anterior a la fecha en que se abrió.'); if (c.nodCierre > hoyI) return mal('La fecha de cierre de la NOD no puede ser futura.'); }
    else { c.nodCod = ant.nodCierre ? (ant.nodCod || '') : ''; c.nodDesde = c.nodCod ? (ant.nodDesde || '') : ''; c.nodCierre = c.nodCod ? ant.nodCierre : ''; }
    if (c.liberada === 'si' && !c.liberadaPor) return mal('Indica el nombre de la persona encargada de la liberación.'); if (c.liberada !== 'si') c.liberadaPor = '';
    pr.conf = c; cfg[LK(req)] = limpiaLookahead(lk); q.corre('UPDATE proyectos SET config = ? WHERE id = ?', JSON.stringify(cfg), req.pid);
    audita(req.quien, 'lookahead.conformidad', req.pid, pr.n, { nod: c.nod, fotos: c.fotos.length }); res.json({ ok: true, conf: cfg[LK(req)].protocolos[clave].conf });
  });
  const conProt = (req, res, fn) => { const clave = String((req.body || {}).clave || ''), p = q.uno('SELECT config FROM proyectos WHERE id = ?', req.pid); let cfg = {}; try { cfg = JSON.parse(p.config || '{}'); } catch (e) {}
    const lk = limpiaLookahead(cfg[LK(req)] || {}), pr = lk.protocolos[clave]; if (!pr) return res.status(404).json({ error: 'no-existe', mensaje: 'Ese protocolo no está en el proyecto.' });
    const m = fn(pr, lk); if (typeof m === 'string') return res.status(400).json({ error: 'datos', mensaje: m });
    cfg[LK(req)] = limpiaLookahead(lk); q.corre('UPDATE proyectos SET config = ? WHERE id = ?', JSON.stringify(cfg), req.pid); res.json({ ok: true, protocolo: cfg[LK(req)].protocolos[clave] }); };
  /** El registro de calidad de un protocolo: formato, mediciones, fecha de la actividad, plano y equipos. El resultado (C / NC) lo calcula el servidor. Cambiarlo borra las firmas. */
  app.put('/api/proyectos/:pid/lookahead/registro', requiereSesion, requiereRol('autor'), require('express').json({ limit: '400kb' }), (req, res) => conProt(req, res, (pr, lk) => {
    const b = req.body.reg || {}, rg = limpiaReg(Object.assign({}, b, { act: ahora() })); if (!rg) return 'Elige el formato del registro.'; if (!rg.fecha) return 'Indica la fecha de la actividad.';
    const ids = new Set(lk.equipos.map(e => e.id)); rg.equipos = rg.equipos.filter(x => ids.has(x)); rg.por = String(b.por || '').trim().slice(0, 120) || String(req.quien);
    const venc = lk.equipos.filter(e => rg.equipos.includes(e.id) && FMT.estadoEquipo(e, rg.fecha) === 'vencido'); if (venc.length && !b.aceptaVencidos) return 'El certificado de calibración de «' + venc.map(e => e.nombre).join('», «') + '» estaba vencido en la fecha de la actividad (' + rg.fecha + '). Cambia el equipo o confirma que se registra así.';
    pr.reg = rg; delete pr.firmas; audita(req.quien, 'lookahead.registro', req.pid, pr.n, { fmt: rg.fmt, res: rg.res }); }));
  /** Firma por rol, en orden (subcontratista → contratista → supervisión → ANIN); la fecha y la hora las pone el servidor. */
  app.post('/api/proyectos/:pid/lookahead/firma', requiereSesion, requiereRol('autor'), require('express').json({ limit: '20kb' }), (req, res) => conProt(req, res, (pr) => {
    const rol = String(req.body.rol || ''), nombre = String(req.body.nombre || '').trim().slice(0, 120), i = ROLES_F.indexOf(rol), F = pr.firmas || [], tiene = (r) => F.some(f => f.rol === r), alias = String(req.quien || '').split('@')[0].toLowerCase();
    if (i < 0) return 'Rol de firma no válido.'; if (!pr.reg) return 'Primero guarda el registro de calidad: se firma lo registrado.'; if (!pr.reg.res) return 'El registro aún está en proceso (faltan ítems por marcar): complétalo antes de firmar.';
    if (!nombre || /@/.test(nombre) || nombre.toLowerCase() === alias) return 'Escribe el nombre y apellido de quien firma (no el de la licencia).'; if (tiene(rol)) return 'Ese rol ya firmó este protocolo.';
    if (ROLES_F.slice(i + 1).some(tiene)) return 'Ya firmó un rol posterior: las firmas van en orden.'; if (i >= 2 && !tiene('contratista')) return 'Falta la firma del contratista: las firmas van en orden.'; if (i === 3 && !tiene('supervision')) return 'Falta la firma de la supervisión: las firmas van en orden.';
    pr.firmas = F.concat([{ rol, nombre, por: String(req.quien), cuando: ahora() }]); audita(req.quien, 'lookahead.firma', req.pid, pr.n, { rol }); }));
  app.put('/api/proyectos/:pid/lookahead', requiereSesion, requiereRol('autor'), express.json({ limit: '12mb' }), (req, res) => {
    const c = req.body && req.body.config; if (!c || typeof c !== 'object') return res.status(400).json({ error: 'datos' });
    const limpio = limpiaLookahead(c), p = q.uno('SELECT config FROM proyectos WHERE id = ?', req.pid); let cfg = {}; try { cfg = JSON.parse(p.config || '{}'); } catch (e) {}
    /* v0.35.8 · varias personas a la vez (visor y celulares): guardar desde una pantalla abierta hace rato no borra protocolos ni pisa una conformidad más reciente */
    { const viejo = cfg[LK(req)] ? limpiaLookahead(cfg[LK(req)]).protocolos : {}; for (const k of Object.keys(viejo)) { const a = viejo[k], n = limpio.protocolos[k]; if (!n) { limpio.protocolos[k] = a; continue; } if (a.conf && (!n.conf || String(a.conf.act || '') > String(n.conf.act || ''))) n.conf = a.conf;
        /* el registro de calidad y las firmas solo cambian por sus propias rutas: aquí se conserva lo guardado */
        delete n.reg; delete n.firmas; if (a.reg) n.reg = a.reg; if (a.firmas) n.firmas = a.firmas; }
      for (const k of Object.keys(limpio.protocolos)) if (!viejo[k]) { delete limpio.protocolos[k].reg; delete limpio.protocolos[k].firmas; } }
    cfg[LK(req)] = limpio; q.corre('UPDATE proyectos SET config = ? WHERE id = ?', JSON.stringify(cfg), req.pid);
    audita(req.quien, 'lookahead.guardar', req.pid, '', { campos: Object.keys(limpio.campos).length, reales: Object.keys(limpio.reales).length, protocolos: Object.keys(limpio.protocolos).length }); res.json({ ok: true, config: limpio });
  });
  /* v0.34.1 · los elementos de una fila (al abrirla) y los parámetros de sector, zona, bloque o ambiente que tiene el modelo (se buscan una vez y quedan junto al índice) */
  app.post('/api/modelos/:pid/:vid/tabla-planificacion-elementos', requiereSesion, requiereRol('lector'), express.json({ limit: '400kb' }), (req, res) => {
    const v = versionDe(req, res); if (!v) return;
    const i = q.uno('SELECT * FROM indices_modelo WHERE version_id = ? AND estado = ?', v.id, 'listo');
    if (!i || !fs.existsSync(i.ruta_sqlite)) return res.status(409).json({ error: 'sin-indice', mensaje: 'Esta versión aún no tiene índice listo.' });
    const ids = Array.isArray((req.body || {}).ids) ? req.body.ids.slice(0, 2000) : [];
    consulta('tp-elementos', i.ruta_sqlite, [ids, { cantidades: (req.body || {}).cantidades }]).then((r) => res.json(r), (e) => res.status(500).json({ error: 'indice', mensaje: e.message }));
  });
  app.get('/api/modelos/:pid/:vid/tabla-planificacion-sectores', requiereSesion, requiereRol('lector'), (req, res) => {
    const v = versionDe(req, res); if (!v) return;
    const i = q.uno('SELECT * FROM indices_modelo WHERE version_id = ? AND estado = ?', v.id, 'listo');
    if (!i || !fs.existsSync(i.ruta_sqlite)) return res.status(409).json({ error: 'sin-indice', mensaje: 'Esta versión aún no tiene índice listo.' });
    let st = null; try { st = fs.statSync(i.ruta_sqlite); } catch (e) {} const archivo = i.ruta_sqlite + '.sec.' + (st ? st.size + '.' + Math.round(st.mtimeMs) : '0') + '.json';
    if (fs.existsSync(archivo)) return enviaTP(res, archivo);
    consulta('tp-sectores', i.ruta_sqlite, [archivo]).then((r) => res.json(r), (e) => res.status(500).json({ error: 'indice', mensaje: e.message }));
  });
  app.get('/api/modelos/:pid/:vid/tabla-planificacion/:tid', requiereSesion, requiereRol('lector'), (req, res) => {
    const v = versionDe(req, res); if (!v) return;
    const T = TPT.get(String(req.params.tid)); if (!T || T.vid !== v.id) return res.status(404).json({ error: 'sin-trabajo', mensaje: 'Ese cálculo ya no está en el servidor (se reinició): vuelve a abrir la tabla.' });
    if (T.estado === 'listo') return enviaTP(res, T.archivo);
    if (T.estado === 'error') return res.status(T.datos ? 400 : 500).json({ error: T.datos ? 'datos' : 'indice', mensaje: T.mensaje });
    res.set('Cache-Control', 'no-store').json({ estado: T.estado, fase: T.fase, seg: Math.round((Date.now() - T.t0) / 1000), segCalculo: T.tIni ? Math.round((Date.now() - T.tIni) / 1000) : 0 });
  });
  app.get('/api/proyectos/:pid/flujos-hospitalarios', requiereSesion, requiereRol('lector'), (req, res) => {
    const p = q.uno('SELECT config FROM proyectos WHERE id = ?', req.pid); let cfg = {}; try { cfg = JSON.parse(p.config || '{}'); } catch (e) {}
    res.json({ config: cfg.flujosHospitalarios || null, puedeGuardar: ['gestor', 'administrador'].includes(req.rol) });
  });
  app.put('/api/proyectos/:pid/flujos-hospitalarios', requiereSesion, requiereRol('gestor'), express.json({ limit: '1mb' }), (req, res) => {
    const c = req.body && req.body.config; if (!c || typeof c !== 'object') return res.status(400).json({ error: 'datos' });
    const limpio = { relaciones: Array.isArray(c.relaciones) ? c.relaciones.slice(0, 200).map(r => ({ a: String(r.a || '').slice(0, 80), b: String(r.b || '').slice(0, 80), tipo: ['directa', 'cercana', 'indirecta'].includes(r.tipo) ? r.tipo : 'cercana', maxM: Math.max(0, Number(r.maxM) || 0), nota: String(r.nota || '').slice(0, 200), mismoNivel: !!r.mismoNivel })).filter(r => r.a && r.b) : [],
      clases: {}, maxSalidaM: Math.max(0, Number(c.maxSalidaM) || 0), anchoCamillaM: Math.max(0, Number(c.anchoCamillaM) || 0), salidasExcluidas: (Array.isArray(c.salidasExcluidas) ? c.salidasExcluidas : []).map(Number).filter(Boolean).slice(0, 500), salidasExtra: (Array.isArray(c.salidasExtra) ? c.salidasExtra : []).map(Number).filter(Boolean).slice(0, 500), por: String(req.quien || ''), cuando: new Date().toISOString() };
    if (c.clases && typeof c.clases === 'object') for (const k of Object.keys(c.clases).slice(0, 20)) { const t = String(c.clases[k] || '').slice(0, 500); try { new RegExp(t, 'i'); } catch (e) { return res.status(400).json({ error: 'regla', mensaje: 'La regla de «' + k + '» no es una expresión válida.' }); } if (t) limpio.clases[k] = t; }
    const p = q.uno('SELECT config FROM proyectos WHERE id = ?', req.pid); let cfg = {}; try { cfg = JSON.parse(p.config || '{}'); } catch (e) {}
    cfg.flujosHospitalarios = limpio; q.corre('UPDATE proyectos SET config = ? WHERE id = ?', JSON.stringify(cfg), req.pid);
    audita(req.quien, 'flujos.config', req.pid, '', { relaciones: limpio.relaciones.length }); res.json({ ok: true, config: limpio });
  });

  /** v0.4: comparar dos versiones (a = antigua, b = nueva) del mismo contenedor por UniqueId (lib/comparar.js). */
  app.get('/api/modelos/:pid/comparar', requiereSesion, requiereRol('lector'), (req, res) => {
    const pid = String(req.params.pid || ''), ver = (vid) => q.uno('SELECT v.*, c.proyecto_id, c.nombre AS contenedor FROM versiones v JOIN contenedores c ON c.id = v.contenedor_id WHERE v.id = ? AND c.proyecto_id = ?', String(vid || ''), pid);
    const a = ver(req.query.a), b = ver(req.query.b);
    if (!a || !b) return res.status(404).json({ error: 'no-existe', mensaje: 'Elige dos versiones de este proyecto.' });
    if (a.id === b.id) return res.status(400).json({ error: 'misma', mensaje: 'Elige dos versiones distintas.' });
    const ia = q.uno('SELECT * FROM indices_modelo WHERE version_id = ? AND estado = ?', a.id, 'listo'), ib = q.uno('SELECT * FROM indices_modelo WHERE version_id = ? AND estado = ?', b.id, 'listo');
    if (!ia || !ib || !fs.existsSync(ia.ruta_sqlite) || !fs.existsSync(ib.ruta_sqlite)) return res.status(409).json({ error: 'sin-indice', mensaje: 'Las dos versiones necesitan su indice listo.' });
    try {
      const r = require('./comparar').comparaConCache(ia.ruta_sqlite, ib.ruta_sqlite, a.id);
      const cab = (v) => ({ id: v.id, n: v.n, revision: v.revision, archivo: v.archivo, fecha: v.fecha, contenedor: v.contenedor, contenedor_id: v.contenedor_id });
      if (req.query.formato === 'csv') {
        const F = require('./comparar').filas(r, { conIguales: req.query.iguales === '1' });
        const csv = '﻿' + F.map(f => f.map(c => '"' + String(c == null ? '' : c).replace(/"/g, '""') + '"').join(';')).join('\r\n');
        res.setHeader('Content-Type', 'text/csv; charset=utf-8'); res.setHeader('Content-Disposition', 'attachment; filename="comparacion-' + saneo(b.contenedor) + '-v' + a.n + '-v' + b.n + '.csv"'); return res.send(csv);
      }
      audita(req.quien, 'modelo.comparar', pid, b.contenedor_id, { a: a.n, b: b.n, mismo: a.contenedor_id === b.contenedor_id });
      res.json(Object.assign({ a: cab(a), b: cab(b), mismoContenedor: a.contenedor_id === b.contenedor_id }, r));
    } catch (e) { res.status(500).json({ error: 'comparar', mensaje: e.message }); }
  });

  app.get('/api/modelos/:pid/:vid/geometria', requiereSesion, requiereRol('lector'), (req, res) => {
    const v = versionDe(req, res); if (!v) return;
    const i = q.uno('SELECT ruta_geometria FROM indices_modelo WHERE version_id = ?', v.id);
    if (!i || !i.ruta_geometria || !fs.existsSync(i.ruta_geometria)) return res.status(404).json({ error: 'sin-geometria', mensaje: 'Esta version no trae geometria liviana.' });
    res.setHeader('Content-Type', 'application/octet-stream'); res.setHeader('Cache-Control', 'no-store');   // un modelo se puede volver a procesar: el navegador no debe guardar la geometria anterior
    // v0.27.0 · ?partes=0,3,5: solo esas partes del modelo, con todo su detalle, compuestas en flujo desde el .cdeg completo
    if (req.query.partes !== undefined) {
      const mapa = PT.leeMapa(i.ruta_geometria); if (!mapa) return res.status(409).json({ error: 'sin-partes', mensaje: 'El modelo aún no está dividido en partes.' });
      const sel = String(req.query.partes).split(',').map(Number).filter(k => Number.isInteger(k) && k >= 0 && k < mapa.partes.length);
      if (!sel.length) return res.status(400).json({ error: 'partes', mensaje: 'Indica al menos una parte del modelo.' });
      const gz = /\bgzip\b/.test(String(req.headers['accept-encoding'] || '')) ? zlib.createGzip({ level: 1 }) : null;
      if (gz) { res.setHeader('Content-Encoding', 'gzip'); res.setHeader('Vary', 'Accept-Encoding'); gz.pipe(res); }
      const sale = gz || res; res.on('close', () => { if (gz) gz.destroy(); });
      PT.compone(i.ruta_geometria, mapa, sel, sale).then(() => sale.end(), (e) => { console.error('[partes]', e.message); try { res.destroy(); } catch (x) {} });
      return;
    }
    // v0.9.15: comprimida (un federado pesa cientos de MB; los indices y colores se comprimen bien). Se guarda la copia .gz junto a la
    // geometria la primera vez y se reusa mientras sea mas nueva; el navegador la descomprime solo (Content-Encoding).
    if (/\bgzip\b/.test(String(req.headers['accept-encoding'] || ''))) {
      const gz = i.ruta_geometria + '.gz';
      let fresca = false; try { fresca = fs.statSync(gz).mtimeMs >= fs.statSync(i.ruta_geometria).mtimeMs; } catch (e) {}
      res.setHeader('Content-Encoding', 'gzip'); res.setHeader('Vary', 'Accept-Encoding');
      if (fresca) return fs.createReadStream(gz).pipe(res);
      const tmp = gz + '.' + process.pid + '.tmp', comp = zlib.createGzip({ level: 4 }), archivo = fs.createWriteStream(tmp);
      comp.on('data', (b) => archivo.write(b)); comp.on('end', () => archivo.end(() => { try { fs.renameSync(tmp, gz); } catch (e) { try { fs.rmSync(tmp, { force: true }); } catch (e2) {} } }));
      fs.createReadStream(i.ruta_geometria).pipe(comp).pipe(res);
      return;
    }
    fs.createReadStream(i.ruta_geometria).pipe(res);
  });

  /**
   * v0.27.0 · PARTES DEL MODELO. Un modelo con más triángulos que CDE_PARTES_MIN (3 millones) se sirve por partes (niveles y sus
   * sectores): el visor carga las que el usuario elige, completas. El mapa se arma una vez, en un hilo aparte.
   */
  const PARTES_MIN = Number(process.env.CDE_PARTES_MIN) || 3000000, PARTES_MAX = Number(process.env.CDE_PARTES_TRI) || 2000000, DIVIDIENDO = new Map();
  app.get('/api/modelos/:pid/:vid/partes', requiereSesion, requiereRol('lector'), (req, res) => {
    const v = versionDe(req, res); if (!v) return;
    const i = q.uno('SELECT ruta_geometria, ruta_sqlite, estado FROM indices_modelo WHERE version_id = ?', v.id);
    if (!i || !i.ruta_geometria || !fs.existsSync(i.ruta_geometria)) return res.json({ aplica: false });
    let tri = 0; try { const fd = fs.openSync(i.ruta_geometria, 'r'); try { tri = PT.cabecera(fd).nIdx / 3; } finally { fs.closeSync(fd); } } catch (e) { return res.json({ aplica: false }); }
    if (tri <= PARTES_MIN) return res.json({ aplica: false, triangulos: tri });
    const mapa = PT.leeMapa(i.ruta_geometria);
    if (mapa) return res.json({ aplica: true, estado: 'listo', total: mapa.total, partes: mapa.partes.map(p => ({ n: p.n, grupo: p.grupo, etiqueta: p.etiqueta, elementos: p.elementos, triangulos: p.triangulos, caja: p.caja })) });
    const d = DIVIDIENDO.get(v.id);
    if (d && d.error) { DIVIDIENDO.delete(v.id); return res.json({ aplica: true, estado: 'error', error: d.error }); }
    if (!d) {
      const t = { desde: Date.now(), error: '' }; DIVIDIENDO.set(v.id, t);
      let w; try { w = new Worker(path.join(__dirname, 'trabajador-partes.js'), { workerData: { geometria: i.ruta_geometria, indice: i.ruta_sqlite && fs.existsSync(i.ruta_sqlite) ? i.ruta_sqlite : '', maxTri: PARTES_MAX } }); } catch (e) { DIVIDIENDO.delete(v.id); return res.json({ aplica: true, estado: 'error', error: e.message }); }
      w.on('message', (m) => { if (m.ok) { DIVIDIENDO.delete(v.id); audita('sistema', 'modelo.partes', req.pid, v.id, { partes: m.partes, triangulos: tri }); } else t.error = m.error || 'no se pudo dividir'; });
      w.on('error', (e) => { t.error = e.message; });
    }
    res.json({ aplica: true, estado: 'dividiendo', triangulos: tri });
  });

  // limpieza de subidas abandonadas (30 min)
  setInterval(() => { for (const [sid, s] of SUBIDAS) if (Date.now() - s.t > 30 * 60000) { rmrf(s.dir); SUBIDAS.delete(sid); } }, 60000).unref();
}

const saneo = (s) => String(s || '').replace(/[^A-Za-z0-9_-]/g, '_');
const rmrf = (d) => { try { fs.rmSync(d, { recursive: true, force: true }); } catch (e) {} };

/** v0.36.7 · borra todo lo que el índice de una versión dejó en el disco: el índice propio y el de Forma, su geometría, trozos y cachés
 *  (todo lo que en DATOS/indices empieza por «<id de la versión>.»). Devuelve los bytes liberados. Sin ctx: lo usa también «Vaciar». */
function borraIndices(datosDir, vid) {
  const DIR = path.join(datosDir, 'indices'), pre = saneo(vid) + '.'; let liberado = 0;
  let L = []; try { L = fs.readdirSync(DIR); } catch (e) { return 0; }
  for (const n of L) {
    if (!n.startsWith(pre)) continue;
    const r = path.join(DIR, n);
    try { const st = fs.statSync(r); if (st.isDirectory()) { for (const f of fs.readdirSync(r)) { try { liberado += fs.statSync(path.join(r, f)).size; } catch (e) {} } } else if (st.nlink <= 1) liberado += st.size; fs.rmSync(r, { recursive: true, force: true }); } catch (e) {}
  }
  return liberado;
}
module.exports = { monta, borraIndices };
