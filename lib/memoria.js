/*
 * MEMORIA DEL SERVIDOR (v0.36.2). En Render el servicio tiene un tope de memoria (plan Starter: 512 MB) para TODO el proceso, hilos incluidos.
 * Si se pasa, la plataforma mata el proceso y lo vuelve a levantar: mientras tanto el navegador recibe «El CDE respondió 502».
 * Aquí se lee ese tope (variable MEMORIA_MB o, si no, el límite del contenedor) y lo que usa el proceso (RSS: lo mismo que cuenta la
 * plataforma), para que los trabajos pesados se detengan ANTES de llegar al tope, y para mostrarlo en /api/estado.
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
/** Lo que usa ahora el proceso (con sus hilos), en MB. */
const usoMb = () => Math.round(process.memoryUsage().rss / 1048576);
/** A partir de aquí se detiene un trabajo pesado: el 90 % del tope (MEMORIA_ALERTA, entre 0.5 y 0.95); deja margen para unos segundos de crecimiento. */
const umbralMb = () => { const f = Number(process.env.MEMORIA_ALERTA); return Math.round(limiteMb() * (f >= 0.5 && f <= 0.95 ? f : 0.9)); };
const estado = () => ({ usoMb: usoMb(), limiteMb: limiteMb(), arranque: ARRANQUE });
module.exports = { ARRANQUE, limiteMb, usoMb, umbralMb, estado };
