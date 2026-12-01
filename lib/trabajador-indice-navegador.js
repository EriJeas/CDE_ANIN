/*
 * HILO APARTE (v0.36.3): guarda el índice de parámetros que arma el NAVEGADOR (public/js/indice-navegador.js) para un modelo que no cabe en el
 * servidor, como el visor (exporta-indice.js → Indice.trozoVisor). Escribe con la clase Indice del extractor compartido (mismo SQLite, mismas
 * tablas que cuando lo arma el servidor): elementos con su clasificación (Indice.elem), parámetros con grupo y nombre, valores y pares
 * (Indice.trozoVisor, el formato liviano del visor) y, al cerrar, los nombres como el visor (nombraDesdeJs) y el cierre de siempre (cierra).
 * La memoria no crece con el modelo: cada trozo se escribe y se suelta.
 *
 * workerData: { ruta, modelo } · mensajes: { id, trozo } → { id, ok, elem, pares } · { id, cierra } → { id, ok, cerrado: { nodos, pares } }
 */
'use strict';
const { parentPort, workerData: W } = require('worker_threads');
const X = require('../compartido-visor/extractor-modelos');
const ix = new X.Indice(W.ruta);
const insA = ix.db.prepare('INSERT OR IGNORE INTO attr VALUES (?,?,?,?)'), comoSqlite = ix.db.prepare('SELECT CAST(? AS TEXT) AS t');
/* un número real llega como número ([id, x, 'r']): lo escribe este SQLite, como CAST(value AS TEXT) al copiar la base de propiedades */
const valores = (l) => (l || []).map((v) => (v && v[2] === 'r' && typeof v[1] === 'number' ? [v[0], String(comoSqlite.get(v[1]).t)] : v));
const txt = (v, n) => String(v == null ? '' : v).slice(0, n || 300);
parentPort.on('message', (m) => {
  try {
    if (m.trozo) {
      const t = m.trozo;
      for (const a of (t.attrs || [])) insA.run(Number(a[0]), '', txt(a[1]), txt(a[2]));
      for (const r of (t.elem || [])) ix.elem(Number(r[0]), r[1], { archivo: txt(r[2]), cat: txt(r[3]), fam: txt(r[4]), tip: txt(r[5]), niv: txt(r[6]) }, Number(r[7]) || 0, Number(r[8]) || 0);
      const p = ((t.vals && t.vals.length) || (t.eavd && t.eavd.length)) ? ix.trozoVisor({ vals: valores(t.vals), eavd: t.eavd }).pares : 0;
      parentPort.postMessage({ id: m.id, ok: true, elem: (t.elem || []).length, pares: p });
    } else if (m.cierra) {
      ix.nombraDesdeJs();
      const r = ix.cierra({ origen: 'navegador', modelo: W.modelo || '' });
      try { require('../compartido-visor/indice-modelos').cierra(W.ruta); } catch (e) {}
      parentPort.postMessage({ id: m.id, ok: true, cerrado: r });
    }
  } catch (e) { parentPort.postMessage({ id: m.id, ok: false, error: String((e && e.message) || e).slice(0, 800) }); }
});
