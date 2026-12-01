/*
 * USO DEL DISCO DEL CDE (v0.36.7). Lo ve y lo gestiona un administrador del CDE.
 *
 * El disco del servidor (en Render, el disco persistente del servicio) guarda todo lo del CDE: los archivos de cada versión, los índices y la
 * geometría de los modelos, la base de datos y temporales. Aquí se mide qué ocupa cada cosa (por tipo, por proyecto y los archivos más
 * pesados) y se ofrecen dos limpiezas que no tocan nada en uso:
 *  · Huérfanos: archivos e índices de versiones que ya no existen en la base de datos (quedaban, por ejemplo, de «Vaciar» antes de v0.36.7).
 *  · Repetidos: versiones con el mismo contenido (misma huella SHA-256 y tamaño) guardadas dos veces: se juntan en un solo archivo del disco
 *    (enlace duro del sistema de archivos). Cada versión sigue teniendo su archivo; al borrar una, la otra no se toca. Nadie escribe dentro
 *    de un archivo ya guardado (solo se leen), así que compartirlo es seguro.
 */
'use strict';
const fs = require('fs'), path = require('path');

const MB = (b) => Math.round((b || 0) / 1048576 * 10) / 10;
const VIEJO_MS = 2 * 3600 * 1000;   // lo modificado hace menos de 2 h no se considera huérfano (puede ser una subida en curso)

function monta(app, ctx) {
  const { q, audita } = require('./bd'), { requiereSesion, almacen, express } = ctx, J = express.json();
  const DATOS = ctx.datosDir, ARCH = almacen.raiz, IDX = path.join(DATOS, 'indices');
  const soloAdmin = (req, res, next) => req.admin ? next() : res.status(403).json({ error: 'sin-permiso', mensaje: 'Solo un administrador del CDE ve y limpia el disco.' });

  /** Recorre el disco del CDE y clasifica cada archivo. Un archivo con varios enlaces duros se cuenta una sola vez. */
  function mide() {
    const versiones = new Map(); for (const v of q.todos('SELECT v.id, v.contenedor_id, v.n, v.archivo, v.tamano, v.sha256, v.ruta_almacen, c.proyecto_id, c.carpeta, c.nombre, c.borrado FROM versiones v JOIN contenedores c ON c.id = v.contenedor_id')) versiones.set(v.id, v);
    const proyectos = new Map(); for (const p of q.todos('SELECT id, codigo, nombre FROM proyectos')) proyectos.set(p.id, p);
    const vistos = new Set(), cats = new Map(), porProy = new Map(), lista = [];
    const ahoraMs = Date.now();
    const suma = (cat, nombre, b) => { const c = cats.get(cat) || { clave: cat, nombre, bytes: 0, archivos: 0 }; c.bytes += b; c.archivos++; cats.set(cat, c); };
    const sumaP = (pid, campo, b) => { if (!pid) return; const x = porProy.get(pid) || { pid, documentos: 0, suprimidos: 0, indices: 0, otros: 0, huerfanos: 0 }; x[campo] += b; porProy.set(pid, x); };
    function clasifica(abs, st) {
      const rel = path.relative(DATOS, abs).split(path.sep), relA = abs.startsWith(ARCH + path.sep) ? path.relative(ARCH, abs).split(path.sep) : null;
      const viejo = ahoraMs - st.mtimeMs > VIEJO_MS;
      if (relA) {
        if (relA[0] === '_traspaso') return { cat: 'temporales', nombre: 'Temporales (descargas a medias, lecturas)' };
        const [pid, cid, vid] = relA;
        if (cid === 'forma-incidencias') return { cat: 'adjuntos', nombre: 'Adjuntos de incidencias de Forma', pid };
        if (cid === 'correos') return { cat: 'correo', nombre: 'Correo y sus adjuntos', pid };
        const v = versiones.get(vid);
        if (v) return v.borrado ? { cat: 'suprimidos', nombre: 'Documentos en «Elementos suprimidos» (se liberan con «Vaciar»)', pid: v.proyecto_id, v, campo: 'suprimidos' } : { cat: 'documentos', nombre: 'Documentos (archivos de cada versión)', pid: v.proyecto_id, v, campo: 'documentos' };
        if (/^v[a-z0-9]+$/i.test(vid || '') && viejo) return { cat: 'huerfanos', nombre: 'Huérfanos (de versiones que ya no existen)', pid, huerfano: true, campo: 'huerfanos' };
        return { cat: 'otros', nombre: 'Otros', pid };
      }
      if (rel[0] === 'indices') {
        const nom = rel[1] || '', vid = nom.split('.')[0], v = versiones.get(vid);
        if (nom === 'tmp-forma') return { cat: 'temporales', nombre: 'Temporales (descargas a medias, lecturas)' };
        const forma = /\.forma\./.test(nom);
        if (v) return { cat: forma ? 'idxforma' : 'idxmodelos', nombre: forma ? 'Índices y geometría de modelos de Forma' : 'Índices y geometría de modelos (lector propio y complementos)', pid: v.proyecto_id, v, campo: 'indices', indice: true };
        if (/^v[a-z0-9]+$/i.test(vid) && viejo) return { cat: 'huerfanos', nombre: 'Huérfanos (de versiones que ya no existen)', huerfano: true, indice: true };
        return { cat: 'otros', nombre: 'Otros' };
      }
      if (/^cde\.sqlite/.test(rel[0])) return { cat: 'bd', nombre: 'Base de datos del CDE' };
      if (['qa-pre', 'firma-pend', 'firma-raices'].includes(rel[0])) return { cat: 'temporales', nombre: 'Temporales (descargas a medias, lecturas)' };
      return { cat: 'otros', nombre: 'Otros' };
    }
    (function anda(dir) {
      let L = []; try { L = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return; }
      for (const d of L) {
        const abs = path.join(dir, d.name);
        if (d.isDirectory()) { anda(abs); continue; }
        if (!d.isFile()) continue;
        let st; try { st = fs.statSync(abs); } catch (e) { continue; }
        const llave = st.dev + ':' + st.ino, ya = vistos.has(llave); vistos.add(llave);
        const b = ya ? 0 : st.size, k = clasifica(abs, st);
        suma(k.cat, k.nombre, b); if (k.pid) sumaP(k.pid, k.campo || 'otros', b);
        lista.push({ abs, bytes: st.size, cuenta: b, enlaces: st.nlink, ino: llave, mtime: st.mtimeMs, ...k });
      }
    })(DATOS);
    // repetidos: versiones con la misma huella y tamaño cuyos archivos aún son distintos en el disco
    const grupos = new Map();
    for (const it of lista) if (it.v && it.cat !== 'idxforma' && it.cat !== 'idxmodelos' && it.v.sha256 && path.resolve(ARCH, it.v.ruta_almacen || '') === it.abs) { const g = it.v.sha256 + ':' + it.bytes; (grupos.get(g) || grupos.set(g, []).get(g)).push(it); }
    let repBytes = 0, repN = 0; const repetidos = [];
    for (const [, L] of grupos) { const inos = new Set(L.map(x => x.ino)); if (inos.size < 2) continue; repBytes += (inos.size - 1) * L[0].bytes; repN += inos.size - 1; repetidos.push(L); for (const x of L) x.repetido = true; }
    const huer = lista.filter(x => x.huerfano), huerBytes = huer.reduce((s, x) => s + x.cuenta, 0);
    return { versiones, proyectos, cats, porProy, lista, repetidos, repBytes, repN, huer, huerBytes };
  }

  const fichaArchivo = (x, proyectos) => {
    const p = x.pid && proyectos.get(x.pid);
    return { ruta: path.relative(DATOS, x.abs).split(path.sep).join('/'), mb: MB(x.bytes), cuentaMb: MB(x.cuenta), tipo: x.cat, tipoNombre: x.nombre,
      proyecto: p ? (p.codigo || p.nombre) : '', pid: x.pid || '', carpeta: x.v ? x.v.carpeta : '', documento: x.v ? x.v.nombre : '', version: x.v ? x.v.n : null, archivo: x.v ? x.v.archivo : '',
      estado: x.huerfano ? 'huerfano' : x.cat === 'suprimidos' ? 'suprimido' : x.repetido ? 'repetido' : x.enlaces > 1 && !x.cuenta ? 'juntado' : x.cat === 'temporales' ? 'temporal' : 'en-uso', enlaces: x.enlaces };
  };

  app.get('/api/admin/disco', requiereSesion, soloAdmin, (req, res) => {
    const t0 = Date.now(), m = mide(), dsc = require('./traspaso').disco(DATOS);
    const usados = [...m.cats.values()].reduce((s, c) => s + c.bytes, 0);
    res.json({
      disco: dsc, cdeMb: MB(usados), segundos: Math.round((Date.now() - t0) / 100) / 10, fecha: new Date().toISOString(),
      categorias: [...m.cats.values()].sort((a, b) => b.bytes - a.bytes).map(c => ({ clave: c.clave, nombre: c.nombre, mb: MB(c.bytes), archivos: c.archivos })),
      proyectos: [...m.porProy.values()].map(x => { const p = m.proyectos.get(x.pid); return { pid: x.pid, codigo: p ? p.codigo : '', nombre: p ? p.nombre : '(proyecto que ya no existe)', documentosMb: MB(x.documentos), suprimidosMb: MB(x.suprimidos), indicesMb: MB(x.indices), huerfanosMb: MB(x.huerfanos), otrosMb: MB(x.otros), totalMb: MB(x.documentos + x.suprimidos + x.indices + x.huerfanos + x.otros) }; }).sort((a, b) => b.totalMb - a.totalMb),
      repetidos: { mb: MB(m.repBytes), archivos: m.repN }, huerfanos: { mb: MB(m.huerBytes), archivos: m.huer.length },
      lectorPropio: ctx.modelos && ctx.modelos.lectorPropio ? ctx.modelos.lectorPropio() : null,   // v0.36.9
      archivos: m.lista.slice().sort((a, b) => b.bytes - a.bytes).slice(0, Math.min(2000, Number(req.query.max) || 400)).map(x => fichaArchivo(x, m.proyectos))
    });
  });

  /** Borra los huérfanos (archivos e índices de versiones que ya no existen; modificados hace más de 2 h). */
  app.post('/api/admin/disco/huerfanos', requiereSesion, soloAdmin, J, (req, res) => {
    const m = mide(); let liberado = 0, n = 0; const dirs = new Set();
    for (const x of m.huer) { try { fs.rmSync(x.abs, { force: true }); liberado += x.cuenta; n++; dirs.add(path.dirname(x.abs)); } catch (e) {} }
    for (const d of dirs) { let x = d; while (x.startsWith(DATOS + path.sep) && x !== ARCH && x !== IDX) { try { if (fs.readdirSync(x).length) break; fs.rmdirSync(x); } catch (e) { break; } x = path.dirname(x); } }
    audita(req.quien, 'disco.huerfanos', '', '', { archivos: n, mb: MB(liberado) });
    res.json({ ok: true, archivos: n, liberadoMb: MB(liberado) });
  });

  /** Junta las versiones repetidas (mismo contenido) en un solo archivo del disco. */
  app.post('/api/admin/disco/repetidos', requiereSesion, soloAdmin, J, (req, res) => {
    const m = mide(); let liberado = 0, n = 0, fallos = 0;
    for (const L of m.repetidos) {
      const base = L[0];
      for (const x of L.slice(1)) { if (x.ino === base.ino) continue; if (enlaza(x.abs, base.abs)) { liberado += x.enlaces > 1 ? 0 : x.bytes; n++; } else fallos++; }
    }
    audita(req.quien, 'disco.repetidos', '', '', { archivos: n, mb: MB(liberado), fallos });
    res.json({ ok: true, archivos: n, liberadoMb: MB(liberado), fallos });
  });

  /** v0.36.8 · BORRAR DEFINITIVAMENTE lo que el administrador marca en la lista. El servidor vuelve a medir y decide qué es cada ruta (no
   *  se fía de lo que diga la página):
   *   · el archivo de una versión → se borra esa versión (archivo, índices y su registro en Forma); si era la única, el documento completo
   *     (como «Vaciar»); si era la vigente, pasa a vigente la anterior. Con modo «documentos», el documento completo con todas sus versiones.
   *     Una versión citada por una revisión, transición, incidencia o marca se conserva (se avisa); su documento completo sí se puede borrar.
   *   · un archivo de índice → el índice completo de esa versión (el propio o el de Forma); el documento queda, sin índice.
   *   · un huérfano o un temporal con más de 2 h → el archivo.
   *  Lo liberado se mide con el espacio libre del disco antes y después. Todo queda en la auditoría. */
  app.post('/api/admin/disco/borrar', requiereSesion, soloAdmin, J, (req, res) => {
    const b = req.body || {}, rutas = Array.isArray(b.rutas) ? b.rutas.slice(0, 2000).map(String) : [], modo = b.modo === 'documentos' ? 'documentos' : 'versiones';
    if (!rutas.length) return res.status(400).json({ error: 'nada', mensaje: 'No marcaste ningún archivo.' });
    const antes = (require('./traspaso').disco(DATOS) || {}).libreMb || 0, m = mide(), porRuta = new Map(m.lista.map(x => [path.relative(DATOS, x.abs).split(path.sep).join('/'), x]));
    const G = require('./gestion'), MOD = require('./modelos'), rech = [], hecho = { documentos: 0, versiones: 0, indices: 0, archivos: 0 };
    const docs = new Map(), vers = new Map(), idxP = new Set(), idxF = new Set(), sueltos = [];
    for (const r of rutas) {
      const x = porRuta.get(r); if (!x) { rech.push({ ruta: r, motivo: 'Ya no está en el disco.' }); continue; }
      const principal = x.v && path.resolve(ARCH, x.v.ruta_almacen || '') === x.abs;
      if ((x.cat === 'documentos' || x.cat === 'suprimidos') && principal) { if (modo === 'documentos') docs.set(x.v.contenedor_id, x.v); else vers.set(x.v.id, x.v); }
      else if (x.cat === 'idxmodelos' && x.v) idxP.add(x.v.id);
      else if (x.cat === 'idxforma' && x.v) idxF.add(x.v.id);
      else if (x.huerfano || (x.cat === 'temporales' && Date.now() - x.mtime > VIEJO_MS)) sueltos.push(x);
      else rech.push({ ruta: r, motivo: x.cat === 'temporales' ? 'Temporal en uso (tiene menos de 2 h).' : 'Este tipo de archivo no se borra desde aquí (' + x.nombre + ').' });
    }
    // versiones sueltas: la única de su documento → documento completo; citadas → se conservan
    for (const [vid, v] of vers) {
      if (docs.has(v.contenedor_id)) continue;
      const total = q.uno('SELECT COUNT(*) AS n FROM versiones WHERE contenedor_id = ?', v.contenedor_id).n;
      if (total <= 1) { docs.set(v.contenedor_id, v); continue; }
      const citas = q.uno("SELECT (SELECT COUNT(*) FROM revisiones WHERE version_id = ?) + (SELECT COUNT(*) FROM transiciones WHERE version_id = ?) + (SELECT COUNT(*) FROM incidencias WHERE version_id = ?) + (SELECT COUNT(*) FROM marcas WHERE version_id = ? AND borrada = '') AS n", vid, vid, vid, vid).n;
      if (citas) { rech.push({ ruta: v.ruta_almacen, motivo: v.nombre + ' V' + v.n + ': una revisión, transición, incidencia o marca cita esta versión. Se conserva; puedes borrar el documento completo.' }); continue; }
      almacen.borraCarpeta(v.proyecto_id, v.contenedor_id, vid); MOD.borraIndices(DATOS, vid);
      q.corre('DELETE FROM indices_modelo WHERE version_id = ?', vid); q.corre('DELETE FROM versiones WHERE id = ?', vid);
      try { q.corre('DELETE FROM forma_items WHERE contenedor_id = ? AND n_cde = ?', v.contenedor_id, v.n); } catch (e) {}
      q.corre('UPDATE contenedores SET version_actual = (SELECT COALESCE(MAX(n), 0) FROM versiones WHERE contenedor_id = ?), actualizado = ? WHERE id = ?', v.contenedor_id, new Date().toISOString(), v.contenedor_id);
      audita(req.quien, 'disco.borrar.version', v.proyecto_id, v.nombre, { version: v.n, archivo: v.archivo, tamano: v.tamano });
      hecho.versiones++;
    }
    for (const [cid, v] of docs) {
      const nv = q.uno('SELECT COUNT(*) AS n FROM versiones WHERE contenedor_id = ?', cid).n;
      G.purgaContenedor(almacen, DATOS, v.proyecto_id, cid);
      audita(req.quien, 'disco.borrar.documento', v.proyecto_id, v.nombre, { carpeta: v.carpeta, versiones: nv });
      hecho.documentos++;
    }
    const sueltaForma = (vid) => { let L = []; try { L = fs.readdirSync(IDX); } catch (e) {} for (const n of L) if (n.startsWith(vid + '.forma.')) try { fs.rmSync(path.join(IDX, n), { recursive: true, force: true }); } catch (e) {} };
    for (const vid of idxP) {
      if (!m.versiones.has(vid) || !q.uno('SELECT 1 FROM versiones WHERE id = ?', vid)) continue;   // ya se fue con su documento
      let L = []; try { L = fs.readdirSync(IDX); } catch (e) {}
      for (const n of L) if (n.startsWith(vid + '.') && !n.startsWith(vid + '.forma.')) try { fs.rmSync(path.join(IDX, n), { recursive: true, force: true }); } catch (e) {}
      q.corre('DELETE FROM indices_modelo WHERE version_id = ?', vid);
      const v = m.versiones.get(vid); audita(req.quien, 'disco.borrar.indice', v.proyecto_id, v.nombre, { version: v.n, tipo: 'propio' }); hecho.indices++;
    }
    for (const vid of idxF) { if (!q.uno('SELECT 1 FROM versiones WHERE id = ?', vid)) continue; sueltaForma(vid); const v = m.versiones.get(vid); audita(req.quien, 'disco.borrar.indice', v.proyecto_id, v.nombre, { version: v.n, tipo: 'forma' }); hecho.indices++; }
    for (const x of sueltos) { try { fs.rmSync(x.abs, { force: true }); hecho.archivos++; } catch (e) {} }
    if (sueltos.length) audita(req.quien, 'disco.borrar.archivos', '', '', { archivos: hecho.archivos });
    const despues = (require('./traspaso').disco(DATOS) || {}).libreMb || 0;
    res.json({ ok: true, ...hecho, rechazados: rech, liberadoMb: Math.max(0, despues - antes), libreMb: despues });
  });

  ctx.disco = { enlaza };
}

/** Reemplaza el archivo `abs` por un enlace duro a `original` si son del mismo tamaño (el contenido igual lo garantiza quien llama, por la
 *  huella SHA-256 guardada). Atómico: se crea el enlace con otro nombre y se renombra encima. Devuelve true si quedaron juntos. */
function enlaza(abs, original) {
  try {
    const a = fs.statSync(abs), b = fs.statSync(original);
    if (a.dev === b.dev && a.ino === b.ino) return true;
    if (a.size !== b.size || a.dev !== b.dev) return false;
    const tmp = abs + '.enlace-' + process.pid;
    try { fs.unlinkSync(tmp); } catch (e) {}
    fs.linkSync(original, tmp); fs.renameSync(tmp, abs);
    return true;
  } catch (e) { return false; }
}

module.exports = { monta, enlaza };
