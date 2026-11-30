/*
 * EL HILO DE CONSULTAS AL ÍNDICE (v0.32.1). Las consultas pesadas al índice de un modelo (tablero, valores de un parámetro, inventario, tablas de
 * planificación…) recorren cientos de miles de filas. Hechas en el hilo del servidor lo dejaban sin responder (y sin memoria) con un federado
 * grande: Render lo daba por caído y lo reiniciaba (HTTP 502). Aquí corren aparte, de a una, con su propio tope de memoria: si una no cabe,
 * falla esa consulta, no el servidor.
 */
const { parentPort } = require('worker_threads');
const I = require('../compartido-visor/indice-modelos'), TP = require('./tabla-plan');
const fs = require('fs');
parentPort.on('message', (m) => {
  if (m.cierra) { try { I.cierra(m.cierra); } catch (e) {} return; }
  parentPort.postMessage({ id: m.id, empieza: true });   /* v0.33.0: el plazo de una consulta cuenta desde que empieza, no desde que entra a la cola */
  try {
    let r;
    if (m.op === 'tabla-plan') {
      r = TP.calcula(I.abre(m.ruta), m.args[0], (texto) => parentPort.postMessage({ id: m.id, avance: texto }));
      /* con archivo: el resultado queda escrito junto al índice (la próxima vez no se calcula) y al servidor solo va el aviso */
      if (m.args[1]) { parentPort.postMessage({ id: m.id, avance: 'Guardando la tabla…' }); fs.writeFileSync(m.args[1] + '.tmp', JSON.stringify(r)); fs.renameSync(m.args[1] + '.tmp', m.args[1]); r = { archivo: m.args[1], ms: r.ms }; }
    } else if (m.op === 'tp-elementos') r = TP.elementos(I.abre(m.ruta), m.args[0], m.args[1]);
    else if (m.op === 'tp-sectores') {
      r = TP.sectores(I.abre(m.ruta), (texto) => parentPort.postMessage({ id: m.id, avance: texto }));
      if (m.args[0]) { fs.writeFileSync(m.args[0] + '.tmp', JSON.stringify(r)); fs.renameSync(m.args[0] + '.tmp', m.args[0]); }
    } else r = I[m.op](m.ruta, ...m.args);
    parentPort.postMessage({ id: m.id, ok: true, r });
  } catch (e) { parentPort.postMessage({ id: m.id, ok: false, error: String((e && e.message) || e), datos: !!(e && e.datos) }); }
});
