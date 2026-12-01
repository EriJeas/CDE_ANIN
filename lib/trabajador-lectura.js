/*
 * PROCESO APARTE PARA LECTURAS PESADAS (v0.36.5, lo lanza lib/aparte.js con un límite de memoria del sistema operativo).
 * Recibe por IPC { tarea, datos }, responde { ok, resultado } o { ok: false, error, maxRssMb } y termina.
 *   resumen : { ruta, archivo, codigo, proyecto, nombres } -> { ex, analisis }   (texto del documento y su análisis, lib/resumen.js)
 *   portada : { ruta, nombre }                             -> pt                  (lectura de la portada para la Validación QA, lib/qa.js)
 */
'use strict';
const fs = require('fs');
const responde = (m) => { if (!m.ok) m.maxRssMb = Math.round(process.resourceUsage().maxRSS / 1024); try { process.send(m, () => process.exit(m.ok ? 0 : 3)); } catch (e) { process.exit(3); } };
process.on('message', async ({ tarea, datos }) => {
  try {
    if (tarea === 'portada') return responde({ ok: true, resultado: await require('./qa').leePortada(fs.readFileSync(datos.ruta), datos.nombre) });
    if (tarea === 'resumen') {
      const R = require('./resumen'), buf = fs.readFileSync(datos.ruta), ext = String(datos.archivo || '').split('.').pop().toLowerCase();
      const ex = R.extraeTexto(buf, datos.archivo);
      if (ex.tipo === 'pdf' && !ex.texto) { const t = await R.textoPdfJs(buf); if (t) { ex.texto = t; ex.nota = ''; } }
      let analisis = null;
      if (['pdf', 'docx'].includes(ext)) { const hay = new Set(datos.nombres || []); try { analisis = await require('./analisis').analiza(buf, datos.archivo, { codigo: datos.codigo, proyecto: datos.proyecto, texto: ex.texto, existe: (cod) => hay.has(cod) }); } catch (e) { analisis = null; } }
      return responde({ ok: true, resultado: { ex, analisis } });
    }
    responde({ ok: false, error: 'Tarea desconocida: ' + tarea });
  } catch (e) { responde({ ok: false, error: (e && (e.stack || e.message)) || String(e) }); }
});
process.send({ listo: true });
