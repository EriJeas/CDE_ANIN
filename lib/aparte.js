/*
 * LECTURAS PESADAS EN UN PROCESO APARTE (v0.36.5).
 *
 * Leer un PDF con pdf.js puede ocupar mucha más memoria de lo que pesa el archivo: medido en el servidor del CDE, un PDF de 2,4 MB
 * (con una imagen grande en la portada) llevó el proceso a +681 MB al leer su portada para la Validación QA; uno de 4 MB, a +142 MB.
 * Dentro del proceso del CDE eso basta para pasar el tope de Render (512 MB) y tumbar el servidor (HTTP 502).
 *
 * Aquí esa lectura corre en un proceso Node aparte con un límite de memoria del sistema operativo (ulimit -d): si el documento no
 * cabe, falla ese proceso, no el CDE, y quien pidió la lectura recibe un error con `memoria: true`. Solo en Linux con un tope de
 * memoria conocido (el servidor en Render); en una PC sin tope, la lectura sigue dentro del proceso, como antes.
 */
'use strict';
const path = require('path');
const MEM = require('./memoria');
/** ¿Las lecturas pesadas van en un proceso aparte? (no dentro de otro proceso aparte: CDE_EN_APARTE) */
const usar = () => MEM.hayTope() && process.platform === 'linux' && !process.env.CDE_EN_APARTE && process.env.LECTURA_EN_PROCESO !== '1';
const MEMORIA_RX = /out of memory|heap limit|Allocation failed|Array buffer allocation failed|Cannot allocate|memory allocation|MemoryError/i;
/** Corre una tarea de lib/trabajador-lectura.js en un proceso aparte. Resuelve con su resultado; rechaza con un Error (memoria: true si
 *  no le alcanzó la memoria). o: { maxMb (límite del proceso; por omisión, lo que queda hasta el tope menos 64 MB), maxMs (5 min) }. */
function ejecuta(tarea, datos, o) {
  o = o || {};
  return new Promise((ok, mal) => {
    const { spawn } = require('child_process');
    // el límite del sistema cuenta lo que el proceso reserva, no solo lo que usa: medido, un proceso con límite de 300 MB leyó la portada del
    // PDF de 2,4 MB usando ~233 MB. Con «tope − uso − 24 MB», lo que de verdad ocupa deja al servidor por debajo de su tope.
    const dataMb = Math.max(200, Math.round(o.maxMb || (MEM.limiteMb() - MEM.usoMb() - 24))), heapMb = Math.max(128, dataMb - 64);
    let cola = '', fin = false, resp = null;
    const c = spawn('/bin/sh', ['-c', 'ulimit -d ' + (dataMb * 1024) + ' && exec "$0" "$@"', process.execPath, '--max-old-space-size=' + heapMb, path.join(__dirname, 'trabajador-lectura.js')],
      { env: Object.assign({}, process.env, { CDE_EN_APARTE: '1' }), stdio: ['ignore', 'ignore', 'pipe', 'ipc'], detached: true });
    const mata = () => { try { process.kill(-c.pid, 'SIGKILL'); } catch (e) { try { c.kill('SIGKILL'); } catch (x) {} } };
    const reloj = setTimeout(() => { if (!fin) { resp = { ok: false, error: 'La lectura tardó más de ' + Math.round((o.maxMs || 300000) / 60000) + ' min y se detuvo.' }; mata(); } }, o.maxMs || 300000); if (reloj.unref) reloj.unref();
    c.stderr.on('data', (d) => { cola = (cola + d).slice(-2000); });
    c.on('message', (m) => { if (m && m.listo) { try { c.send({ tarea, datos }); } catch (e) {} return; } resp = m; });
    c.on('error', (e) => { if (fin) return; fin = true; clearTimeout(reloj); mal(e); });
    c.on('exit', (code, senal) => {
      if (fin) return; fin = true; clearTimeout(reloj);
      if (resp && resp.ok) return ok(resp.resultado);
      const txt = (resp && resp.error) || cola || ('código ' + (code == null ? senal : code));
      const e = new Error(String(txt).trim().split(/\r?\n/).slice(-2).join(' ').slice(0, 300));
      e.memoria = MEMORIA_RX.test(txt) || MEMORIA_RX.test(cola) || code == null || code >= 128 || !!(resp && resp.maxRssMb >= 0.5 * dataMb && /RangeError|WebAssembly|RuntimeError/.test(txt));
      e.limiteMb = dataMb; mal(e);
    });
  });
}
module.exports = { usar, ejecuta };
