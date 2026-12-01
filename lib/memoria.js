/*
 * MEMORIA DEL SERVIDOR (v0.36.2). En Render el servicio tiene un tope de memoria (plan Starter: 512 MB) para TODO el proceso, hilos incluidos.
 * Si se pasa, la plataforma mata el proceso y lo vuelve a levantar: mientras tanto el navegador recibe «El CDE respondió 502».
 * Aquí se lee ese tope (variable MEMORIA_MB o, si no, el límite del contenedor) y lo que usa el proceso (RSS: lo mismo que cuenta la
 * plataforma), para que los trabajos pesados se detengan ANTES de llegar al tope, y para mostrarlo en /api/estado.
 *
 * v0.36.5 · lo que usa el servidor cuenta también sus procesos hijos (el lector RVT corre en Python, fuera de Node: su memoria no
 * aparecía en el RSS del proceso, pero sí cuenta para el tope del contenedor). Y un CARRIL para los trabajos pesados (leer un modelo
 * con el lector propio, el índice de un modelo de Forma en el servidor, analizar un PDF grande): van de uno en uno, porque cada uno
 * por sí solo cabe en la memoria del servidor, pero dos a la vez no (medido: un IFC de 27 MB de La Caleta lleva el proceso a ~425 MB;
 * el análisis de un PDF de 40 MB, a ~266 MB; el tope es 512 MB). Antes corrían a la vez y, al sincronizar una carpeta de Forma con
 * varios modelos, el servidor se caía (HTTP 502).
 */
'use strict';
const fs = require('fs');
const ARRANQUE = new Date().toISOString();
/** El tope del contenedor (cgroup v2 o v1), en MB; 0 si no hay uno legible o es absurdo (sin límite). */
function topeContenedor() {
  for (const r of ['/sys/fs/cgroup/memory.max', '/sys/fs/cgroup/memory/memory.limit_in_bytes']) {
    try { const t = fs.readFileSync(r, 'utf8').trim(); const b = Number(t); if (b > 64 * 1048576 && b < 256 * 1073741824) return Math.round(b / 1048576); } catch (e) {}
  }
  return 0;
}
const TOPE = topeContenedor();
/** El tope de memoria del servidor en MB: MEMORIA_MB si se fijó; si no, el del contenedor; si no, 512 (el plan Starter de Render). */
const limiteMb = () => Number(process.env.MEMORIA_MB) || TOPE || 512;
/** ¿Se conoce un tope real? (MEMORIA_MB, el del contenedor o un servicio de Render). En una PC sin tope, los límites nuevos no se aplican. */
const hayTope = () => !!(Number(process.env.MEMORIA_MB) || TOPE || process.env.RENDER);
/** v0.36.5 · RSS de los procesos hijos y nietos de este proceso, en MB (Linux: /proc). 0 donde no hay /proc. */
function hijosMb() {
  if (process.platform !== 'linux') return 0;
  let L; try { L = fs.readdirSync('/proc').filter(x => /^\d+$/.test(x)); } catch (e) { return 0; }
  const padre = new Map();
  for (const p of L) { try { const s = fs.readFileSync('/proc/' + p + '/stat', 'utf8'), i = s.lastIndexOf(')'); padre.set(Number(p), Number(s.slice(i + 2).split(' ')[1])); } catch (e) {} }
  const mios = new Set([process.pid]); let crece = true;
  while (crece) { crece = false; for (const [p, pp] of padre) if (!mios.has(p) && mios.has(pp)) { mios.add(p); crece = true; } }
  mios.delete(process.pid); let kb = 0;
  for (const p of mios) { try { const m = /VmRSS:\s+(\d+)/.exec(fs.readFileSync('/proc/' + p + '/status', 'utf8')); if (m) kb += Number(m[1]); } catch (e) {} }
  return Math.round(kb / 1024);
}
/** Lo que usa ahora el servidor (el proceso con sus hilos y, desde v0.36.5, sus procesos hijos), en MB. */
const usoMb = () => Math.round(process.memoryUsage().rss / 1048576) + hijosMb();
/** A partir de aquí se detiene un trabajo pesado: el 90 % del tope (MEMORIA_ALERTA, entre 0.5 y 0.95); deja margen para unos segundos de crecimiento. */
const umbralMb = () => { const f = Number(process.env.MEMORIA_ALERTA); return Math.round(limiteMb() * (f >= 0.5 && f <= 0.95 ? f : 0.9)); };
/** Lo que queda hasta el umbral, en MB (lo que un trabajo pesado puede tomar sin acercar el servidor al tope). */
const libreMb = () => Math.max(0, umbralMb() - usoMb());

// ───────── v0.36.5 · CARRIL DE TRABAJOS PESADOS: uno a la vez, en el orden en que se pidieron
const CARRIL = { ocupado: null, cola: [], hechos: 0 };
const MAX_TURNO_MS = () => (Number(process.env.MEMORIA_TURNO_MAX_MIN) || 70) * 60000;   // un trabajo que no suelta su turno (colgado) lo pierde a los 70 min
/** Pide el turno para un trabajo pesado. Resuelve con libera() (llamarla al terminar, por cualquier camino; llamarla dos veces no hace nada),
 *  o con null si se dio maxEsperaMs y el turno no llegó a tiempo. */
function turno(que, o) {
  o = o || {};
  return new Promise((ok) => {
    const p = { que: String(que || 'trabajo').slice(0, 160), ok, pedido: Date.now(), reloj: null };
    if (o.maxEsperaMs > 0) { p.reloj = setTimeout(() => { const i = CARRIL.cola.indexOf(p); if (i >= 0) { CARRIL.cola.splice(i, 1); ok(null); } }, o.maxEsperaMs); if (p.reloj.unref) p.reloj.unref(); }
    CARRIL.cola.push(p); sigue();
  });
}
function sigue() {
  if (CARRIL.ocupado || !CARRIL.cola.length) return;
  const p = CARRIL.cola.shift(); if (p.reloj) clearTimeout(p.reloj);
  let suelto = false;
  const libera = () => { if (suelto) return; suelto = true; clearTimeout(tope); if (CARRIL.ocupado === p) { CARRIL.ocupado = null; CARRIL.hechos++; } setImmediate(sigue); };
  const tope = setTimeout(() => { console.error('[memoria] un trabajo pesado retuvo el turno demasiado tiempo; se libera:', p.que); libera(); }, MAX_TURNO_MS()); if (tope.unref) tope.unref();
  p.desde = Date.now(); CARRIL.ocupado = p; p.ok(libera);
}
/** Lo que pasa en el carril (para /api/estado y la ayuda): qué corre, desde hace cuánto, y qué espera. */
const carril = () => ({ ocupado: CARRIL.ocupado ? { que: CARRIL.ocupado.que, segundos: Math.round((Date.now() - CARRIL.ocupado.desde) / 1000) } : null, enEspera: CARRIL.cola.length, siguientes: CARRIL.cola.slice(0, 5).map(x => x.que), hechos: CARRIL.hechos });
/** Espera (hasta maxMs) a que el uso baje de la fracción del tope; resuelve true si bajó, false si se acabó el tiempo. */
async function espera(fraccion, maxMs) {
  const hasta = Date.now() + (maxMs || 0), tope = limiteMb() * (fraccion || 0.8);
  while (usoMb() > tope) { if (Date.now() >= hasta) return false; await new Promise(r => { const t = setTimeout(r, 2000); if (t.unref) t.unref(); }); }
  return true;
}
const estado = () => ({ usoMb: usoMb(), limiteMb: limiteMb(), arranque: ARRANQUE, carril: carril() });
module.exports = { ARRANQUE, limiteMb, usoMb, umbralMb, estado, hayTope, hijosMb, libreMb, turno, carril, espera };
