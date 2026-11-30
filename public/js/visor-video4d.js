/*
 * VIDEO 4D (v0.35.5). Arma un MP4 con el recorrido de la obra en el tiempo: a la izquierda el modelo (lo que dibuja el visor en cada
 * fecha de corte) y a la derecha el avance del metrado (código, descripción, cantidad y unidad de cada partida).
 *
 * No depende de un visor en particular: quien lo llama entrega «captura(w, h)» (la imagen del modelo) y «alPaso(i)» (pone el modelo en
 * la fecha i y devuelve lo que va en el panel). Se codifica cuadro a cuadro en el navegador (no en tiempo real: cada cuadro espera a que
 * el modelo termine de dibujarse), así que la calidad no depende de la velocidad del equipo.
 *
 * Códec: H.264 en 3840 × 2160 si el navegador lo codifica; si no, se prueba lo siguiente de CANDIDATOS y el resultado dice cuál se usó.
 */
const CANDIDATOS = [
  { W: 3840, H: 2160, codec: 'avc1.640034', mux: 'avc', nombre: 'H.264 · 3840 × 2160' },
  { W: 3840, H: 2160, codec: 'avc1.640033', mux: 'avc', nombre: 'H.264 · 3840 × 2160' },
  { W: 3840, H: 2160, codec: 'hvc1.1.6.L153.B0', mux: 'hevc', nombre: 'H.265 · 3840 × 2160', aviso: 'Este navegador no codifica H.264 en 4K: el video va en H.265 (HEVC).' },
  { W: 3840, H: 2160, codec: 'vp09.00.51.08', mux: 'vp9', nombre: 'VP9 · 3840 × 2160', aviso: 'Este navegador no codifica H.264 en 4K: el video va en VP9 dentro del MP4 (se reproduce en Chrome, Edge y VLC; algunos reproductores no lo abren).' },
  { W: 3840, H: 2160, codec: 'av01.0.12M.08', mux: 'av1', nombre: 'AV1 · 3840 × 2160', aviso: 'Este navegador no codifica H.264 en 4K: el video va en AV1 dentro del MP4 (algunos reproductores no lo abren).' },
  { W: 2560, H: 1440, codec: 'avc1.640032', mux: 'avc', nombre: 'H.264 · 2560 × 1440', aviso: 'Este navegador no codifica en 4K: el video sale en 2560 × 1440.' },
  { W: 1920, H: 1080, codec: 'avc1.640028', mux: 'avc', nombre: 'H.264 · 1920 × 1080', aviso: 'Este navegador no codifica en 4K: el video sale en 1920 × 1080.' }
];
const FPS = 30;
const configDe = (c) => Object.assign({ codec: c.codec, width: c.W, height: c.H, framerate: FPS, bitrate: Math.round(c.W * c.H * 3.4), latencyMode: 'quality' }, c.mux === 'avc' ? { avc: { format: 'avc' } } : c.mux === 'hevc' ? { hevc: { format: 'hevc' } } : {});

/** El primer formato de CANDIDATOS que este navegador codifica (null si ninguno o si no hay codificador de video). */
export async function formato() {
  if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined') return null;
  for (const c of CANDIDATOS) { try { const r = await VideoEncoder.isConfigSupported(configDe(c)); if (r && r.supported) return c; } catch (e) {} }
  return null;
}

const corta = (g, t, ancho) => { t = String(t == null ? '' : t); if (g.measureText(t).width <= ancho) return t; let a = 0, b = t.length; while (a < b) { const m = (a + b + 1) >> 1; if (g.measureText(t.slice(0, m) + '…').width <= ancho) a = m; else b = m - 1; } return t.slice(0, a).trimEnd() + '…'; };

/** Un cuadro: el modelo a la izquierda y el panel del metrado a la derecha. d: lo que devolvió alPaso. Pura respecto del lienzo que recibe. */
export function compone(g, W, H, img, o, d) {
  const s = W / 3840, PW = Math.round(1300 * s), AW = W - PW, F = "'Segoe UI', 'Helvetica Neue', Arial, sans-serif";
  // --- el modelo ---
  g.fillStyle = '#dfe6ec'; g.fillRect(0, 0, AW, H);
  if (img) {
    const iw = img.width, ih = img.height;
    if (iw > 1 && ih > 1) {
      try { g.drawImage(img, 0, 0, 1, ih, 0, 0, AW, H); } catch (e) {}   // el borde izquierdo de la imagen, estirado: el mismo cielo detrás si la proporción no coincide
      const k = Math.min(AW / iw, H / ih), w = iw * k, h = ih * k; g.drawImage(img, (AW - w) / 2, (H - h) / 2, w, h);
    }
  }
  // --- el panel ---
  g.fillStyle = '#0f1b26'; g.fillRect(AW, 0, PW, H); g.fillStyle = '#1d3145'; g.fillRect(AW, 0, Math.max(2, 3 * s), H);
  const x0 = AW + 56 * s, x1 = W - 56 * s, ancho = x1 - x0; let y = 108 * s;
  g.textBaseline = 'alphabetic'; g.textAlign = 'left';
  g.fillStyle = '#8fa3b5'; g.font = '500 ' + 34 * s + 'px ' + F; g.fillText(corta(g, o.proyecto || '', ancho), x0, y); y += 58 * s;
  g.fillStyle = '#ffffff'; g.font = '600 ' + 46 * s + 'px ' + F; g.fillText(corta(g, o.modelo || '', ancho), x0, y); y += 84 * s;
  g.fillStyle = o.color || '#3fa34d'; g.font = '700 ' + 40 * s + 'px ' + F; g.fillText(corta(g, o.linea || '', ancho), x0, y); y += 118 * s;
  g.fillStyle = '#ffffff'; g.font = '700 ' + 92 * s + 'px ' + F; g.fillText(d.fecha || '', x0, y);
  g.textAlign = 'right'; g.fillStyle = '#8fa3b5'; g.font = '500 ' + 40 * s + 'px ' + F; g.fillText(d.semana || '', x1, y); g.textAlign = 'left'; y += 44 * s;
  g.fillStyle = '#1d3145'; g.fillRect(x0, y, ancho, 12 * s); g.fillStyle = o.color || '#3fa34d'; g.fillRect(x0, y, ancho * Math.max(0, Math.min(1, d.tiempo || 0)), 12 * s); y += 84 * s;
  // estados: cuadro de color, nombre y piezas
  g.font = '500 ' + 34 * s + 'px ' + F;
  for (const c of d.chips || []) { g.fillStyle = c.color; g.fillRect(x0, y - 27 * s, 30 * s, 30 * s); g.fillStyle = '#d5dee6'; g.fillText(c.t, x0 + 48 * s, y); g.textAlign = 'right'; g.fillStyle = '#ffffff'; g.fillText(c.n, x1, y); g.textAlign = 'left'; y += 54 * s; }
  y += 40 * s;
  // tabla del metrado
  const cC = 250 * s, cU = 96 * s, cQ = 270 * s, xD = x0 + cC + 20 * s, xU = x1 - cU, xQ = xU - 24 * s, aD = xQ - cQ - xD - 16 * s;
  g.fillStyle = '#8fa3b5'; g.font = '600 ' + 28 * s + 'px ' + F; g.fillText('Código', x0, y); g.fillText('Descripción de la partida', xD, y); g.textAlign = 'right'; g.fillText(d.colCant || 'Cantidad', xQ, y); g.textAlign = 'left'; g.fillText('Und.', xU, y); y += 20 * s;
  g.fillStyle = '#2a4258'; g.fillRect(x0, y, ancho, 2 * s); y += 52 * s;
  const alto = 64 * s, pie = H - 96 * s, caben = Math.max(0, Math.floor((pie - y) / alto) + 1), filas = d.filas || [], ver = filas.slice(0, caben);
  for (const f of ver) {
    g.font = '500 ' + 31 * s + 'px ' + F; g.fillStyle = '#9fd0ff'; g.fillText(corta(g, f.cod, cC), x0, y);
    g.fillStyle = f.nuevo ? '#ffffff' : '#d5dee6'; g.fillText(corta(g, f.des, aD), xD, y);
    g.textAlign = 'right'; g.font = '600 ' + 31 * s + 'px ' + F; g.fillStyle = '#ffffff'; g.fillText(f.cant, xQ, y); g.textAlign = 'left'; g.font = '500 ' + 29 * s + 'px ' + F; g.fillStyle = '#8fa3b5'; g.fillText(f.und, xU, y);
    if (f.parte != null) { g.fillStyle = '#1d3145'; g.fillRect(x0, y + 14 * s, ancho, 5 * s); g.fillStyle = o.color || '#3fa34d'; g.fillRect(x0, y + 14 * s, ancho * Math.max(0, Math.min(1, f.parte)), 5 * s); }
    y += alto;
  }
  if (!filas.length) { g.fillStyle = '#8fa3b5'; g.font = '400 ' + 32 * s + 'px ' + F; g.fillText(d.vacio || 'Sin partidas a esta fecha.', x0, y); }
  g.fillStyle = '#8fa3b5'; g.font = '400 ' + 27 * s + 'px ' + F;
  g.fillText(filas.length > ver.length ? '+ ' + (filas.length - ver.length).toLocaleString('es-PE') + ' partida(s) más · ' + (d.pie || '') : (d.pie || ''), x0, H - 44 * s);
  return { caben, modelo: [AW, H] };
}

/**
 * Graba el video. o: { proyecto, modelo, linea, color, pasos (número de fechas), captura(w, h) → imagen, alPaso(i) → datos del panel (puede ser
 * async), alAvance(i, n, texto), cancelado() }. Devuelve { blob, formato, aviso, segundos, cuadros }.
 */
export async function graba(o) {
  const c = await formato(); if (!c) throw new Error('Este navegador no puede codificar video (hace falta Chrome o Edge reciente).');
  const { Muxer, ArrayBufferTarget } = await import('../vendor/mp4-muxer.js');
  const cv = document.createElement('canvas'); cv.width = c.W; cv.height = c.H; const g = cv.getContext('2d', { alpha: false });
  const mux = new Muxer({ target: new ArrayBufferTarget(), video: { codec: c.mux, width: c.W, height: c.H, frameRate: FPS }, fastStart: 'in-memory' });
  let fallo = null; const enc = new VideoEncoder({ output: (trozo, meta) => { try { mux.addVideoChunk(trozo, meta); } catch (e) { fallo = fallo || e; } }, error: (e) => { fallo = fallo || e; } });
  enc.configure(configDe(c));
  const N = o.pasos, porPaso = N <= 75 ? 24 : N <= 160 ? 15 : 9 /* 0,8 s por semana; menos si la obra es larga */, alFinal = Math.round(FPS * 2.5), us = 1e6 / FPS; let k = 0;
  const cuadros = async (n) => { for (let i = 0; i < n; i++) { if (fallo) throw fallo; const f = new VideoFrame(cv, { timestamp: Math.round(k * us), duration: Math.round(us) }); enc.encode(f, { keyFrame: i === 0 || k % (FPS * 2) === 0 }); f.close(); k++; while (enc.encodeQueueSize > 3) await new Promise(r => setTimeout(r, 4)); } };
  const AW = c.W - Math.round(1300 * (c.W / 3840));
  try {
    for (let i = 0; i < N; i++) {
      if (o.cancelado && o.cancelado()) throw Object.assign(new Error('Cancelado.'), { cancelado: true });
      const d = await o.alPaso(i); if (o.alAvance) o.alAvance(i + 1, N, c.nombre);
      let img = null; try { img = await o.captura(AW, c.H); } catch (e) { if (i === 0) throw new Error('El visor no entregó la imagen del modelo: ' + (e.message || e)); }
      compone(g, c.W, c.H, img, o, d); if (img && img.close) try { img.close(); } catch (e) {}
      await cuadros(i === N - 1 ? porPaso + alFinal : porPaso);
    }
    await enc.flush(); if (fallo) throw fallo; mux.finalize();
  } finally { try { enc.close(); } catch (e) {} }
  return { blob: new Blob([mux.target.buffer], { type: 'video/mp4' }), formato: c.nombre, aviso: c.aviso || '', segundos: k / FPS, cuadros: k, ancho: c.W, alto: c.H };
}
