/*
 * EXPORTACIONES EN FORMATO INSTITUCIONAL (v1.479): HTML que se puede manipular, PDF y tableros.
 *
 * El Excel institucional ya existia (excel-anin.js). Esto suma, con la misma cabecera (logotipo, entidad, titulo, datos de contexto):
 *
 *   exportaAnin.deDom(cont)        lee una pantalla ya pintada (tablas, cifras, curvas) y la devuelve como secciones: sale lo que se ve, con sus filtros
 *   exportaAnin.htmlDoc(doc)       → texto HTML de un solo archivo: tablas que se filtran por columna, se ordenan, se abren y se cierran por niveles,
 *                                    se les ocultan columnas, se editan y se bajan a CSV; se imprime o se guarda como PDF desde el navegador
 *   exportaAnin.pdfDoc(doc)        → Blob con el PDF (jsPDF y autotable, los mismos del informe de interferencias)
 *   exportaAnin.htmlTablero(spec)  → texto HTML de un tablero: cifras, graficos y tabla sobre los mismos registros; pulsar una barra filtra todo lo demas
 *                                    (cada barra dice su valor y su parte del total del grafico, en %)
 *   doc.tablero = spec (sin tabla)  → htmlDoc pone ese tablero, como «Resumen grafico», antes de las secciones del documento
 *
 *   doc     = { titulo, modulo, contexto: [texto…], logo: dataURL, secciones: [{ titulo, notas: [texto…], kpis: [{ v, t, mal }], svg, leyenda,
 *               tabla: { cols: [{ t, num }], filas: [{ c: [celda…], nv, neg, grupo, ab, d }], total: [celda…], det: [[fila de celdas…]…] } }] }
 *             (det: el detalle elemento por elemento de las filas que traen `d` = su posicion en det; no se pinta hasta abrir la fila o filtrar)
 *   celda   = texto | numero | { t, color } (etiqueta de estado) | { barra: { x, w, color, corte } } (barra del cronograma, en % del ancho)
 *   tablero = { titulo, modulo, contexto, logo, nota, cuenta: 'Filas', registros: [{…}], dims: [{ k, t, colores, natural }], medidas: [{ k, t, u, dec }],
 *               selector: bool, kpis: [{ t, tipo: 'suma'|'cuenta'|'razon'|'distintos', m, a, b, dim, mal }], graficos: [{ tipo: 'barras', dim, m, parte, titulo, ancho }
 *               | { tipo: 'curva', titulo, semanas: [rotulo…], prog, real, corte }], tabla: { dim, cols: [k…], pct: { t, a, b } } }
 */
(function () {
'use strict';
const AZUL = '#17304F', ROJO = '#DF0B19', CIAN = '#1F7F97';
const esc = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const limpio = (t) => String(t == null ? '' : t).replace(/\s+/g, ' ').trim();
const ahora = () => new Date().toLocaleString('es-PE', { dateStyle: 'short', timeStyle: 'short' });
const fechaDe = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ''); return m ? m[3] + '/' + m[2] + '/' + m[1] : (iso || ''); };
const textoDe = (c) => c == null ? '' : typeof c === 'object' ? (c.t != null ? String(c.t) : '') : String(c);
const archivo = (t) => (String(t || 'exportacion').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w.-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 70) || 'exportacion');

let LOGO = null;
/** El logotipo como dataURL (se pide una vez). */
async function logo() { if (LOGO != null) return LOGO; try { const r = await fetch('img/anin-logo.png'); if (!r.ok) throw 0; const b = await r.blob(); LOGO = await new Promise((ok) => { const f = new FileReader(); f.onload = () => ok(String(f.result)); f.onerror = () => ok(''); f.readAsDataURL(b); }); } catch (e) { LOGO = ''; } return LOGO; }
function descarga(nombre, contenido, tipo) { const a = document.createElement('a'); a.href = URL.createObjectURL(contenido instanceof Blob ? contenido : new Blob([contenido], { type: tipo || 'text/html;charset=utf-8' })); a.download = nombre; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
/** Abre un HTML en otra pestaña; si el navegador la bloquea, lo descarga. */
function abre(html, nombre) { const u = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' })); let w = null; try { w = window.open(u, '_blank'); } catch (e) {} if (!w) descarga(nombre || 'tablero.html', html); setTimeout(() => URL.revokeObjectURL(u), 60000); return !!w; }

/* ------------------------------------------------------------------ 1. LEER UNA PANTALLA ------------------------------------------------------------------ */
function celdaDom(td) {
  const barra = td.querySelector('.labarra');
  if (barra) { const i = barra.querySelector('i'), u = barra.querySelector('u'), pct = limpio(td.textContent); if (i) return { barra: { x: parseFloat(i.style.left) || 0, w: parseFloat(i.style.width) || 0, color: i.style.background || i.style.backgroundColor || CIAN, corte: u ? parseFloat(u.style.left) : null }, t: pct }; }
  const inp = td.querySelector('input, select, textarea');
  if (inp && !limpio(td.textContent.replace(inp.textContent || '', ''))) { if (inp.tagName === 'SELECT') return inp.selectedOptions[0] ? limpio(inp.selectedOptions[0].textContent) : ''; return inp.type === 'date' ? fechaDe(inp.value) : inp.type === 'checkbox' ? (inp.checked ? 'Sí' : 'No') : String(inp.value || ''); }
  const chips = td.querySelectorAll('.lachip');
  if (chips.length === 1 && limpio(td.textContent) === limpio(chips[0].textContent)) return { t: limpio(chips[0].textContent), color: chips[0].style.background || chips[0].style.backgroundColor || '' };
  let t = limpio(td.textContent); if (/^[+＋]$/.test(t) && td.querySelector('button')) t = '';
  if (td.classList.contains('num') && /^-?[\d.,\s]+$/.test(t) && t) { const n = Number(t.replace(/[\s,]/g, '')); if (Number.isFinite(n)) return n; }
  return t;
}
function tablaDom(T) {
  const trs = [...T.querySelectorAll('tr')].filter((tr) => tr.closest('table') === T), cab = trs.find((tr) => tr.querySelector('th')); if (!cab) return null;
  const cols = [...cab.children].map((th) => ({ t: limpio(th.textContent), num: false })), filas = []; let base = 0, enSem = false, enSec = false;
  for (const tr of trs) { if (tr === cab || tr.querySelector('th')) continue; const tds = [...tr.children]; if (!tds.length) continue;
    if (tds.length === 1 && tds[0].colSpan > 1) { const sem = tr.classList.contains('lasem'), sec = tr.classList.contains('lasec');
      const partes = [...tds[0].childNodes].map((x) => limpio(x.textContent)).filter(Boolean), t = partes.length > 1 ? partes.join(' · ') : limpio(tds[0].textContent);
      if (sem) { enSem = true; enSec = false; filas.push({ c: [t], nv: 0, neg: true, grupo: 1, ab: true }); } else if (sec) { enSec = true; filas.push({ c: [t], nv: enSem ? 1 : 0, neg: true, grupo: 2, ab: true }); } else filas.push({ c: [t], nv: (enSem ? 1 : 0) + (enSec ? 1 : 0), nota: true });
      continue; }
    base = (enSem ? 1 : 0) + (enSec ? 1 : 0);
    const c = tds.map(celdaDom); while (c.length < cols.length) c.push(''); filas.push({ c: c.slice(0, cols.length), nv: base, neg: false });
  }
  cols.forEach((col, j) => { let n = 0, m = 0; for (const f of filas) { if (f.grupo || f.nota) continue; const v = f.c[j]; if (v === '' || v == null) continue; m++; if (typeof v === 'number') n++; } col.num = m > 0 && n === m; });
  /* la ultima columna sin titulo y sin contenido (botones) no sale */
  while (cols.length > 1 && !cols[cols.length - 1].t && filas.every((f) => f.grupo || f.nota || !textoDe(f.c[cols.length - 1]))) { cols.pop(); filas.forEach((f) => { if (!f.grupo && !f.nota) f.c.pop(); }); }
  return { cols, filas };
}
/** Lee lo pintado en `cont` (una pestaña del Lookahead, por ejemplo): cifras, curvas y tablas, en el orden en que se ven. */
function deDom(cont) {
  const secciones = [], filtros = []; let act = null;
  const nueva = (titulo) => { act = { titulo: titulo || '', notas: [], kpis: [] }; secciones.push(act); return act; };
  const sec = () => act || nueva('');
  const anda = (nodo, prefijo) => { for (const el of [...nodo.children]) {
    if (el.hidden || el.classList.contains('oculto') || el.classList.contains('hidden')) continue;
    if (el.classList.contains('latipo')) { const h = el.querySelector(':scope > h4'); let t = ''; if (h) { const s = h.querySelector('span'); t = limpio(h.textContent.replace(s ? s.textContent : '', '')) + (s ? ' · ' + limpio(s.textContent) : ''); } nueva(t); anda(el, t); act = null; continue; }
    if (el.tagName === 'H4' || el.tagName === 'H3') { if (el.parentNode.classList.contains('latipo')) continue; nueva(limpio(el.textContent)); continue; }
    if (el.classList.contains('lakpis')) { for (const d of el.children) { const b = d.querySelector('b'), s = d.querySelector('span'); if (b) sec().kpis.push({ v: limpio(b.textContent), t: s ? limpio(s.textContent) : '', mal: b.classList.contains('tpmal') }); } continue; }
    if (el.classList.contains('filab')) { const a = [...el.querySelectorAll('button.activo')].map((b) => limpio(b.textContent)).filter(Boolean), r = el.querySelector('.pista'); if (a.length && !el.classList.contains('lajmodo')) filtros.push((r ? limpio(r.textContent).replace(/:$/, '') + ': ' : '') + a.join(', ')); continue; }
    if (el.classList.contains('lacurva')) { const s = el.querySelector('svg'); if (s) { let seccion = sec(); if (seccion.svg || seccion.tabla) seccion = nueva(''); const c = s.cloneNode(true); c.removeAttribute('style'); seccion.svg = c.outerHTML.replace(/currentColor/g, '#44566B'); const p = el.querySelector('p.pista'); seccion.leyenda = p ? limpio(p.textContent) : ''; const b = el.querySelector('button.activo'); if (b && !seccion.titulo) seccion.titulo = 'Curva de avance · ' + limpio(b.textContent); } continue; }
    if (el.tagName === 'TABLE') { const t = tablaDom(el); if (t && t.filas.length) { let seccion = sec(); if (seccion.tabla) { seccion = nueva(''); } seccion.tabla = t; } continue; }
    if (el.tagName === 'P') { if (el.querySelector('button, input, select')) { const c = el.cloneNode(true); c.querySelectorAll('button, input, select').forEach((x) => x.remove()); const t = limpio(c.textContent); if (t && el.classList.contains('lacorte')) sec().notas.push(t); continue; } const t = limpio(el.textContent); if (t) { let seccion = sec(); if (seccion.tabla || seccion.svg) seccion = nueva(''); seccion.notas.push(t); } continue; }
    if (el.tagName === 'DIV' || el.tagName === 'SECTION') anda(el, prefijo);
  } };
  anda(cont, '');
  return { secciones: secciones.filter((s) => s.tabla || s.svg || s.kpis.length || s.notas.length), filtros };
}

/* ------------------------------------------------------------------ 2. DOCUMENTO HTML ------------------------------------------------------------------ */
const CSS_BASE = 'html{font-family:"Segoe UI",Inter,system-ui,-apple-system,Arial,sans-serif;font-size:14px;color:#1B2733;background:#F3F5F8}body{margin:0}' +
  '.hoja{max-width:1500px;margin:0 auto;padding:22px 26px 40px;background:#fff;min-height:100vh;box-sizing:border-box;box-shadow:0 0 0 1px #E3E8EE}' +
  '.cab{display:flex;align-items:center;gap:18px;padding-bottom:12px;border-bottom:3px solid ' + ROJO + '}.cab img{height:54px;flex:none}.cab .ent{font-size:12px;letter-spacing:.08em;color:#44566B;font-weight:600;text-transform:uppercase}' +
  '.cab h1{margin:2px 0 0;font-size:22px;color:' + AZUL + ';line-height:1.2}.cab .mod{margin-left:auto;text-align:right;font-size:12px;color:#44566B;white-space:nowrap}.cab .mod b{display:block;color:' + AZUL + ';font-size:13px}' +
  '.ctx{margin:10px 0 0;padding:0;list-style:none;font-size:12.5px;color:#44566B}.ctx li{margin:2px 0}' +
  'h2{font-size:16px;color:' + AZUL + ';margin:26px 0 6px;padding-bottom:4px;border-bottom:1px solid #D5DCE4}.nota{font-size:12.5px;color:#56687B;margin:4px 0;max-width:1100px}' +
  '.kpis{display:flex;flex-wrap:wrap;gap:10px;margin:10px 0}.kpi{border:1px solid #D5DCE4;border-top:3px solid ' + AZUL + ';border-radius:4px;padding:8px 14px;min-width:150px;background:#fff}.kpi b{display:block;font-size:22px;color:' + AZUL + ';line-height:1.15}.kpi span{font-size:12px;color:#56687B}.kpi.mal{border-top-color:' + ROJO + '}.kpi.mal b{color:#B00612}' +
  'button,select,input{font:inherit}.bot{border:1px solid #B9C4D0;background:#fff;color:' + AZUL + ';border-radius:4px;padding:5px 11px;cursor:pointer;font-size:13px}.bot:hover{background:#EEF2F6}.bot.on{background:' + AZUL + ';color:#fff;border-color:' + AZUL + '}.bot.pri{background:' + AZUL + ';color:#fff;border-color:' + AZUL + '}' +
  '.pie{margin-top:30px;padding-top:8px;border-top:1px solid #D5DCE4;font-size:11.5px;color:#6B7B8C;display:flex;justify-content:space-between;gap:20px;flex-wrap:wrap}' +
  '@media print{html{background:#fff;font-size:11px}.hoja{box-shadow:none;padding:0;max-width:none}.nop{display:none!important}@page{size:A4 landscape;margin:10mm}h2{break-after:avoid}}';
const CSS_DOC = '.herr{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:8px 0}.herr input[type=search]{border:1px solid #B9C4D0;border-radius:4px;padding:5px 9px;min-width:240px}.herr .cta{font-size:12px;color:#56687B;margin-left:auto}' +
  '.cols{position:relative}.cols div{position:absolute;z-index:5;top:100%;left:0;background:#fff;border:1px solid #B9C4D0;border-radius:4px;padding:8px 10px;box-shadow:0 8px 22px rgba(23,48,79,.18);max-height:320px;overflow:auto;white-space:nowrap}.cols label{display:block;font-size:12.5px;padding:2px 0}' +
  '.caja{overflow:auto;max-height:78vh;border:1px solid #D5DCE4;border-radius:4px}table.dato{border-collapse:collapse;width:100%;font-size:12.5px}table.dato th{position:sticky;top:0;z-index:2;background:' + AZUL + ';color:#fff;text-align:left;padding:7px 8px;font-weight:600;white-space:nowrap;border-right:1px solid #2C4A70}table.dato th.ord{cursor:pointer}table.dato th.ord:hover{background:#21436D}' +
  'table.dato tr.fil th{top:31px;background:#E9EEF4;padding:3px 4px;border-right:1px solid #D5DCE4}table.dato tr.fil input{width:100%;min-width:46px;box-sizing:border-box;border:1px solid #B9C4D0;border-radius:3px;padding:2px 5px;font-size:12px;font-weight:400}' +
  'table.dato td{padding:5px 8px;border-bottom:1px solid #E6EBF0;vertical-align:top}table.dato td.n{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}table.dato tr.neg td{font-weight:600;background:#F2F5F9}table.dato tr.g1 td{background:' + CIAN + ';color:#fff;font-weight:600}table.dato tr.g2 td{background:#FBF3DF;color:#5C4306;font-weight:600;border-left:3px solid #C8961E}table.dato tr.av td{color:#56687B;font-style:italic}table.dato tr.el td{background:#FCFDFE;color:#33475B}table.dato.enl tbody tr[data-rot]{cursor:pointer}table.dato tr.selF td{background:#DCEAF5!important;font-weight:600}table.dato tr.el.mas td{background:#F6F8FB}' +
  'table.dato tr.tot td{font-weight:700;background:#E9EEF4;border-top:2px solid ' + AZUL + '}table.dato tbody tr:hover td{box-shadow:inset 0 0 0 9999px rgba(23,48,79,.05)}.tg{display:inline-block;width:16px;margin-left:-16px;cursor:pointer;user-select:none;font-size:11px;opacity:.85}.tg.v{cursor:default;opacity:0}' +
  '.chip{display:inline-block;border-radius:10px;padding:1px 9px;color:#fff;font-size:11.5px;font-weight:600;white-space:nowrap}.barra{position:relative;height:12px;min-width:200px;background:#EEF2F6;border-radius:3px;display:inline-block;width:100%;vertical-align:middle}.barra i{position:absolute;top:1px;bottom:1px;border-radius:2px}.barra u{position:absolute;top:-2px;bottom:-2px;width:0;border-left:2px solid ' + ROJO + '}' +
  '.graf{margin:10px 0;max-width:1000px;border:1px solid #D5DCE4;border-radius:4px;padding:10px}.graf svg{width:100%;height:auto;display:block}[contenteditable=true] td{outline:1px dashed #C8961E;outline-offset:-1px}' +
  '@media print{.caja{max-height:none;overflow:visible;border:0}table.dato th{position:static}table.dato tr.fil{display:none}table.dato{font-size:9.5px}table.dato td{padding:3px 5px}table.dato tr.g1 td,table.dato th,.chip,.barra i{-webkit-print-color-adjust:exact;print-color-adjust:exact}thead{display:table-header-group}tr{break-inside:avoid}}';

/* Lo que hace vivas las tablas del archivo exportado. Va dentro del HTML tal cual (como texto de esta funcion): no usa nada de fuera. */
function motorDoc() {
  var norma = function (t) { return String(t == null ? '' : t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); };
  var miles = function (v) { return Number(v).toLocaleString('es-PE'); };
  [].forEach.call(document.querySelectorAll('.tabla'), function (B, bi) {
    var T = B.querySelector('table.dato'), cuerpo = T.tBodies[0], filas = [].slice.call(cuerpo.rows).filter(function (r) { return !r.classList.contains('tot'); }), n = filas.length;
    var nv = filas.map(function (r) { return +r.getAttribute('data-nv') || 0; }), abierta = filas.map(function (r) { return r.getAttribute('data-ab') !== '0'; });
    /* el detalle elemento por elemento no esta pintado: va aparte (valores sin repetir + indices) y se pinta al abrir cada fila o al filtrar */
    var cajaD = document.getElementById(B.id + '-d'), DET = cajaD ? JSON.parse(cajaD.textContent) : null, det = filas.map(function (r) { var d = r.getAttribute('data-d'); return d == null ? -1 : +d; });
    var LOTE = 200, lim = filas.map(function () { return LOTE; }), totalD = 0; if (DET) DET.b.forEach(function (b) { totalD += b.length; });
    var valD = function (d, e, j) { return DET.v[DET.b[d][e][j]]; };
    /* filtrar el detalle sin recorrer textos: se mira una vez que valores (sin repetir) coinciden, y cada elemento solo consulta sus indices */
    var NV = null, coincide = function (t) { if (!NV) NV = DET.v.map(norma); var o = new Uint8Array(NV.length); for (var x = 0; x < NV.length; x++) if (NV[x].indexOf(t) >= 0) o[x] = 1; return o; };
    var arbol = !!DET || nv.some(function (x) { return x > 0; }), padre = [], pila = [];
    for (var i = 0; i < n; i++) { pila.length = nv[i]; padre.push(nv[i] > 0 && pila[nv[i] - 1] != null ? pila[nv[i] - 1] : -1); pila[nv[i]] = i; }
    var conHijas = filas.map(function (r, i) { return det[i] >= 0 || (i + 1 < n && nv[i + 1] > nv[i]); });
    var txt = filas.map(function (r) { return norma(r.textContent); }), nc = T.tHead.rows[0].cells.length;
    var q = B.querySelector('.q'), fc = [].slice.call(T.querySelectorAll('tr.fil input')), cta = B.querySelector('.cta');
    var celda = function (r, j) { return r.cells.length === 1 ? (j === 0 ? r.cells[0] : null) : r.cells[j]; };
    /* v1.481 · enlace con el resumen gráfico (la primera tabla de un documento que lo trae): un clic en un gráfico deja en esta tabla solo las filas y los elementos
       que corresponden y recalcula sus cifras (Elementos, medidas que se suman, cantidades y total); un clic en una fila filtra por ella las cifras y los gráficos */
    var E = bi === 0 && document.getElementById('rej') ? (window.__aninEnlace = window.__aninEnlace || {}) : null, recOk = null, fuera = filas.map(function () { return false; }), rotDe = filas.map(function (r) { return r.getAttribute('data-rot'); });
    var MC = [].map.call(T.tHead.rows[0].cells, function (th) { return th.getAttribute('data-m'); }), DR = DET && DET.r ? DET.r : null;
    var filaElem = function (i, e) { var d = det[i], tr = document.createElement('tr'); tr.className = 'el'; for (var j = 0; j < nc; j++) { var td = document.createElement('td'), v = valD(d, e, j); if (typeof v === 'number') { td.className = 'n'; td.textContent = v.toLocaleString('es-PE', { maximumFractionDigits: 3 }); } else td.textContent = String(v == null ? '' : v).replace(/^\s+/, ''); if (j === 0) td.style.paddingLeft = (26 + (nv[i] + 1) * 16) + 'px'; tr.appendChild(td); } return tr; };
    function pinta() {
      var Q = norma(q.value).trim(), F = fc.map(function (x) { return norma(x.value).trim(); }), hayFC = F.some(Boolean), hayF = !!Q || hayFC, vis = new Array(n), k = 0, i, p, j, e, cuales = {};
      [].slice.call(cuerpo.querySelectorAll('tr.el')).forEach(function (r) { r.remove(); });
      if (hayF) {
        var da = new Array(n), HQ = DET && Q ? coincide(Q) : null, HF = DET ? F.map(function (t) { return t ? coincide(t) : null; }) : [];
        for (i = 0; i < n; i++) { var ok = !Q || txt[i].indexOf(Q) >= 0; if (ok) for (j = 0; j < F.length; j++) { if (!F[j]) continue; var c = celda(filas[i], j); if (!c || filas[i].cells.length === 1 || norma(c.textContent).indexOf(F[j]) < 0) { ok = false; break; } } da[i] = ok; vis[i] = false;
          if (det[i] >= 0) { var BL = DET.b[det[i]], L = []; for (e = 0; e < BL.length; e++) { var f = BL[e], va = true; if (HQ) { va = false; for (j = 0; j < f.length; j++) if (HQ[f[j]]) { va = true; break; } } if (va) for (j = 0; j < HF.length; j++) if (HF[j] && !HF[j][f[j]]) { va = false; break; } if (va && (!recOk || (DR && recOk[DR[det[i]][e]]))) L.push(e); } if (L.length) { cuales[i] = L; da[i] = true; } } }
        for (i = 0; i < n; i++) { if (!da[i]) continue; vis[i] = true; for (p = padre[i]; p >= 0; p = padre[p]) vis[p] = true; if (!hayFC) for (var h = i + 1; h < n && nv[h] > nv[i]; h++) vis[h] = true; }
      } else for (i = 0; i < n; i++) { vis[i] = true; for (p = padre[i]; p >= 0; p = padre[p]) if (!abierta[p]) { vis[i] = false; break; } }
      if (recOk) for (i = 0; i < n; i++) if (fuera[i]) vis[i] = false;
      for (i = 0; i < n; i++) { filas[i].hidden = !vis[i]; if (vis[i]) k++; var g = filas[i].querySelector('.tg'); if (g && conHijas[i]) g.textContent = (hayF ? (det[i] < 0 || !!cuales[i]) : abierta[i]) ? '▾' : '▸'; }
      /* al filtrar no se pintan mas de 3,000 elementos de una vez (cada fila ofrece «Ver más») */
      var cupo = hayF ? 3000 : Infinity, coinc = 0;
      if (DET) for (i = 0; i < n; i++) { if (det[i] < 0 || !vis[i]) continue; var lista = hayF ? cuales[i] : (abierta[i] ? null : []);
        if (recOk && lista === null) { lista = []; var rr = DR ? DR[det[i]] : []; for (e = 0; e < rr.length; e++) if (recOk[rr[e]]) lista.push(e); }
        var total = lista ? lista.length : DET.b[det[i]].length; if (!total) continue; coinc += total;
        var frag = document.createDocumentFragment(), hasta = Math.max(0, Math.min(total, lim[i], cupo)); cupo -= hasta; for (e = 0; e < hasta; e++) frag.appendChild(filaElem(i, lista ? lista[e] : e)); k += hasta;
        if (total > hasta) { var tr = document.createElement('tr'), td = document.createElement('td'), b = document.createElement('button'), s = document.createElement('span'); tr.className = 'el g mas'; td.colSpan = nc; td.style.paddingLeft = (26 + (nv[i] + 1) * 16) + 'px'; b.className = 'bot'; b.textContent = 'Ver ' + miles(Math.min(LOTE * 5, total - hasta)) + ' más'; s.textContent = ' ' + miles(hasta) + ' de ' + miles(total) + ' elemento(s)' + (hayF ? ' que coinciden' : ''); s.style.color = '#56687B';
          (function (i) { b.onclick = function () { lim[i] += LOTE * 5; pinta(); }; })(i); td.appendChild(b); td.appendChild(s); tr.appendChild(td); frag.appendChild(tr); }
        cuerpo.insertBefore(frag, filas[i].nextSibling); }
      cta.textContent = (hayF && DET ? miles(coinc) + ' elemento(s) coinciden · ' : '') + (hayF || k !== n ? miles(k) + ' fila(s) a la vista · la tabla tiene ' : '') + miles(n) + ' fila(s)' + (DET ? ' y ' + miles(totalD) + ' elemento(s)' : '') + (recOk ? ' · filtrada por los gráficos' : '');
    }
    var espera = null, luego = function () { if (!DET) return pinta(); clearTimeout(espera); espera = setTimeout(pinta, 220); };
    filas.forEach(function (r, i) { var g = r.querySelector('.tg'); if (!g) return; if (!conHijas[i]) { g.className = 'tg v'; return; } g.onclick = function (e) { e.stopPropagation(); abierta[i] = !abierta[i]; if (!abierta[i]) lim[i] = LOTE; pinta(); }; });
    if (E) {
      var keysM = MC.filter(function (m, j, a) { return m && a.indexOf(m) === j; }), tot = cuerpo.querySelector('tr.tot');
      var ponTxt = function (td, t) { var g = td.querySelector('.tg'); td.textContent = t; if (g) td.insertBefore(g, td.firstChild); };
      var guarda = function (td) { if (!td.hasAttribute('data-o0')) { td.setAttribute('data-o0', td.textContent.replace(/^[▾▸]/, '')); if (td.hasAttribute('data-v')) td.setAttribute('data-v0', td.getAttribute('data-v')); } };
      var vuelve = function (td) { if (td && td.hasAttribute('data-o0')) { ponTxt(td, td.getAttribute('data-o0')); if (td.hasAttribute('data-v0')) td.setAttribute('data-v', td.getAttribute('data-v0')); } };
      var pon = function (td, v) { if (!td) return; guarda(td); var o = td.getAttribute('data-o0'); ponTxt(td, o === '' && !v ? '' : (Math.round(v * 1000) / 1000).toLocaleString('es-PE', { maximumFractionDigits: 3 })); if (td.hasAttribute('data-v')) td.setAttribute('data-v', v); };
      E.alCambiar = function () { var R = E.registros || [], act = !!(E.activo && E.activo()), x, i, j, p;
        if (!act) { recOk = null; for (i = 0; i < n; i++) fuera[i] = false; filas.concat(tot ? [tot] : []).forEach(function (r) { if (r.cells.length > 1) MC.forEach(function (m, j) { if (m) vuelve(r.cells[j]); }); }); }
        else { recOk = new Uint8Array(R.length); var S = filas.map(function () { return {}; }), cnt = new Uint32Array(n), T0 = {};
          for (x = 0; x < R.length; x++) { var r = R[x]; if (!E.pasaTabla(r)) continue; recOk[x] = 1; for (j = 0; j < keysM.length; j++) T0[keysM[j]] = (T0[keysM[j]] || 0) + (+r[keysM[j]] || 0);
            var f = +r._f; if (f >= 0 && f < n) for (p = f; p >= 0; p = padre[p]) { cnt[p]++; for (j = 0; j < keysM.length; j++) S[p][keysM[j]] = (S[p][keysM[j]] || 0) + (+r[keysM[j]] || 0); } }
          for (i = 0; i < n; i++) { fuera[i] = !cnt[i]; if (fuera[i] || filas[i].cells.length < 2) continue; for (j = 0; j < MC.length; j++) if (MC[j]) pon(filas[i].cells[j], S[i][MC[j]] || 0); }
          if (tot) for (j = 0; j < MC.length; j++) if (MC[j]) pon(tot.cells[j], T0[MC[j]] || 0); }
        var sel = E.fila ? E.fila() : null; filas.forEach(function (r, i) { r.classList.toggle('selF', !!sel && rotDe[i] === sel); });
        pinta(); };
      T.classList.add('enl');
      filas.forEach(function (r, i) { if (!rotDe[i]) return; r.title = 'Pulsa la fila para filtrar por ella las cifras y los gráficos del resumen'; r.addEventListener('click', function () { if (cuerpo.getAttribute('contenteditable') === 'true' || !E.filtraFila) return; var ids = [i]; for (var h = i + 1; h < n && nv[h] > nv[i]; h++) ids.push(h); E.filtraFila(ids, rotDe[i]); }); });
    }
    q.oninput = luego; fc.forEach(function (x) { x.oninput = luego; });
    var bE = B.querySelector('.exp'), bC = B.querySelector('.con');
    if (!arbol) { bE.hidden = true; bC.hidden = true; } else {
      /* expandir abre todos los niveles; el detalle por elemento, solo si es poco (si no, se abre fila por fila o se filtra) */
      bE.onclick = function () { abierta = abierta.map(function (a, i) { return det[i] < 0 || totalD <= 3000; }); pinta(); }; bC.onclick = function () { abierta = abierta.map(function () { return false; }); lim = lim.map(function () { return LOTE; }); pinta(); };
      if (DET && totalD > 3000) bE.title = 'Abre todos los niveles. Los elementos de cada fila se abren con su ▸ (son ' + miles(totalD) + '), o filtrando.'; }
    /* ordenar: solo en tablas sin niveles (en las que los tienen, el orden es el de los grupos) */
    [].forEach.call(T.tHead.rows[0].cells, function (th, j) { if (arbol) { th.title = 'Esta tabla va por niveles: usa los filtros de cada columna'; return; } th.classList.add('ord'); th.title = 'Pulsa para ordenar'; var asc = false;
      th.onclick = function () { asc = !asc; var v = function (r) { var c = r.cells[j]; if (!c) return ''; var d = c.getAttribute('data-v'); return d != null ? +d : norma(c.textContent); };
        filas.slice().sort(function (a, b) { var x = v(a), y = v(b), s = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'es', { numeric: true }); return asc ? s : -s; }).forEach(function (r) { cuerpo.insertBefore(r, cuerpo.querySelector('tr.tot')); });
        [].forEach.call(T.tHead.rows[0].cells, function (o) { o.removeAttribute('data-o'); }); th.setAttribute('data-o', asc ? '▲' : '▼'); }; });
    /* columnas a la vista */
    var estilo = document.createElement('style'); document.head.appendChild(estilo); var ocultas = {}, caja = B.querySelector('.cols div'), sel = '#' + B.id + ' table.dato';
    [].forEach.call(T.tHead.rows[0].cells, function (th, j) { var l = document.createElement('label'), c = document.createElement('input'); c.type = 'checkbox'; c.checked = true; c.disabled = j === 0; l.appendChild(c); l.appendChild(document.createTextNode(' ' + (th.textContent || 'Columna ' + (j + 1)))); caja.appendChild(l);
      c.onchange = function () { ocultas[j] = !c.checked; estilo.textContent = Object.keys(ocultas).filter(function (x) { return ocultas[x]; }).map(function (x) { var k = +x + 1; return sel + ' tr:not(.g) > :nth-child(' + k + '){display:none}'; }).join(''); }; });
    B.querySelector('.cols > button').onclick = function (e) { e.stopPropagation(); caja.hidden = !caja.hidden; }; caja.onclick = function (e) { e.stopPropagation(); }; document.addEventListener('click', function () { caja.hidden = true; });
    var bEd = B.querySelector('.edi'); bEd.onclick = function () { var on = cuerpo.getAttribute('contenteditable') !== 'true'; cuerpo.setAttribute('contenteditable', on ? 'true' : 'false'); bEd.classList.toggle('on', on); bEd.textContent = on ? 'Terminar edición' : 'Editar celdas'; };
    var bCsv = B.querySelector('.csv'); if (DET) bCsv.title = 'Baja las filas que se ven. Para llevar todos los elementos, usa el botón «CSV con elementos».';
    var aCsv = function (L, nombre) { var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + L.join('\r\n')], { type: 'text/csv;charset=utf-8' })); a.download = nombre; a.click(); };
    var filaCsv = function (cs) { return cs.filter(function (x) { return x !== null; }).map(function (t) { t = String(t == null ? '' : t).replace(/\s+/g, ' ').trim(); return /[",;\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; }).join(','); };
    var cabCsv = function () { return filaCsv([].map.call(T.tHead.rows[0].cells, function (th, j) { return ocultas[j] ? null : th.textContent; })); };
    var deTr = function (r) { var cs = []; for (var j = 0; j < nc; j++) { if (ocultas[j]) { cs.push(null); continue; } var c = r.cells.length === 1 ? (j === 0 ? r.cells[0] : null) : r.cells[j]; cs.push(c ? c.textContent.replace(/^[▾▸]\s*/, '') : ''); } return filaCsv(cs); };
    bCsv.onclick = function () { var L = [cabCsv()]; [].forEach.call(cuerpo.rows, function (r) { if (!r.hidden && !r.classList.contains('mas')) L.push(deTr(r)); }); aCsv(L, (document.title || 'tabla') + (bi ? '_' + (bi + 1) : '') + '.csv'); };
    var bTodo = B.querySelector('.csvd'); if (bTodo) { if (!DET) bTodo.hidden = true; else bTodo.onclick = function () { var L = [cabCsv()];
      filas.forEach(function (r, i) { L.push(deTr(r)); if (det[i] >= 0) DET.b[det[i]].forEach(function (f) { var cs = []; for (var j = 0; j < nc; j++) cs.push(ocultas[j] ? null : DET.v[f[j]]); L.push(filaCsv(cs)); }); }); var t = cuerpo.querySelector('tr.tot'); if (t) L.push(deTr(t)); aCsv(L, (document.title || 'tabla') + '_con_elementos.csv'); }; }
    pinta();
  });
  [].forEach.call(document.querySelectorAll('.imp'), function (b) { b.onclick = function () { window.print(); }; });
}

function celdaHtml(v, col, primera, nv, conArbol) {
  const sangria = primera && conArbol ? '<span class="tg">▾</span>' : '', td0 = (cls) => '<td' + (cls ? ' class="' + cls + '"' : '') + (primera && conArbol ? ' style="padding-left:' + (26 + nv * 16) + 'px"' : '');
  if (v != null && typeof v === 'object') {
    if (v.barra) { const b = v.barra; return td0('') + '>' + sangria + '<span class="barra"><i style="left:' + (+b.x).toFixed(2) + '%;width:' + Math.max(0.6, +b.w).toFixed(2) + '%;background:' + esc(b.color) + '"></i>' + (b.corte != null && Number.isFinite(b.corte) ? '<u style="left:' + (+b.corte).toFixed(2) + '%"></u>' : '') + '</span>' + (v.t ? ' ' + esc(v.t) : '') + '</td>'; }
    return td0('') + '>' + sangria + (v.t ? '<span class="chip" style="background:' + esc(v.color || '#5B6B7B') + '">' + esc(v.t) + '</span>' : '') + '</td>';
  }
  if (typeof v === 'number' && Number.isFinite(v)) return td0('n') + ' data-v="' + v + '">' + sangria + esc(v.toLocaleString('es-PE', { maximumFractionDigits: 3 })) + '</td>';
  return td0(col && col.num ? 'n' : '') + '>' + sangria + esc(v == null ? '' : String(v).replace(/^\s+/, '')) + '</td>';
}
function tablaHtml(t, id) {
  const nc = t.cols.length, conArbol = !!t.det || t.filas.some((f) => (f.nv || 0) > 0);
  let h = '<div class="tabla" id="' + id + '"><div class="herr nop"><input type="search" class="q" placeholder="Buscar en la tabla…" aria-label="Buscar en la tabla"><button class="bot exp">Expandir todo</button><button class="bot con">Contraer</button>' +
    '<span class="cols"><button class="bot">Columnas ▾</button><div hidden></div></span><button class="bot edi" title="Permite corregir o anotar las celdas de esta copia">Editar celdas</button><button class="bot csv" title="Baja las filas que se ven, con las columnas que se ven">CSV</button><button class="bot csvd" title="Baja la tabla completa: todas sus filas y, debajo de cada una, todos sus elementos">CSV con elementos</button><button class="bot imp">Imprimir o guardar PDF</button><span class="cta"></span></div>' +
    '<div class="caja"><table class="dato"><thead><tr>' + t.cols.map((c) => '<th' + (c.m ? ' data-m="' + esc(c.m) + '"' : '') + '>' + esc(c.t) + '</th>').join('') + '</tr><tr class="fil nop">' + t.cols.map((c) => '<th><input placeholder="filtrar" aria-label="Filtrar ' + esc(c.t) + '"></th>').join('') + '</tr></thead><tbody>';
  for (const f of t.filas) { const nv = f.nv || 0, at = ' data-nv="' + nv + '"' + (f.ab === false ? ' data-ab="0"' : '') + (f.d != null ? ' data-d="' + f.d + '"' : '') + (f.rot ? ' data-rot="' + esc(f.rot) + '"' : '');
    if (f.grupo || f.nota) { h += '<tr class="g ' + (f.nota ? 'av' : 'g' + f.grupo) + '"' + at + '><td colspan="' + nc + '" style="padding-left:' + (26 + nv * 16) + 'px">' + (f.nota ? '' : '<span class="tg">▾</span>') + esc(textoDe(f.c[0])) + '</td></tr>'; continue; }
    h += '<tr' + (f.neg ? ' class="neg"' : '') + at + '>' + t.cols.map((c, j) => celdaHtml(f.c[j], c, j === 0, nv, conArbol)).join('') + '</tr>'; }
  if (t.total) h += '<tr class="tot">' + t.cols.map((c, j) => celdaHtml(t.total[j], c, false, 0, false)).join('') + '</tr>';
  h += '</tbody></table></div></div>';
  /* el detalle elemento por elemento va aparte y sin pintar: los valores, una sola vez cada uno, y por elemento sus indices; el archivo lo pinta al abrir una fila o al filtrar */
  if (t.det && t.det.length) { const V = new Map(), v = [], ix = (x) => { if (x != null && typeof x === 'object') x = textoDe(x); if (typeof x === 'string') x = x.replace(/^\s+/, ''); const k = (typeof x === 'number' ? 'n' : 's') + x; let i = V.get(k); if (i == null) { i = v.length; v.push(x == null ? '' : x); V.set(k, i); } return i; };
    const b = t.det.map((bl) => bl.map((f) => { const o = new Array(nc); for (let j = 0; j < nc; j++) o[j] = ix(f[j]); return o; }));
    h += '<script type="application/json" id="' + id + '-d">' + JSON.stringify(Object.assign({ v, b }, t.detR && t.detR.length === t.det.length ? { r: t.detR } : {})).replace(/</g, '\\u003c').replace(/[\u2028\u2029]/g, ' ') + '</' + 'script>'; }
  return h;
}
function cabHtml(d) {
  return '<div class="cab">' + (d.logo ? '<img src="' + d.logo + '" alt="ANIN">' : '') + '<div><div class="ent">Autoridad Nacional de Infraestructura</div><h1>' + esc(d.titulo) + '</h1></div><div class="mod"><b>' + esc(d.modulo || '') + '</b>' + esc(d.fecha || ahora()) + '</div></div>' +
    ((d.contexto || []).filter(Boolean).length ? '<ul class="ctx">' + d.contexto.filter(Boolean).map((t) => '<li>' + esc(t) + '</li>').join('') + '</ul>' : '');
}
/** El documento (una o varias secciones con sus tablas) como un HTML de un solo archivo. */
/* v1.481 · el resumen gráfico de un documento (cifras y gráficos del tablero, que se filtran entre sí), antes de sus tablas */
function resumenHtml(T) {
  return '<h2>' + esc(T.titulo || 'Resumen gráfico') + '</h2>' + (T.nota ? '<p class="nota">' + esc(T.nota) + '</p>' : '') +
    '<p class="nota nop">Cifras y gráficos de lo exportado, enlazados con la tabla de más abajo. Pulsa una barra para filtrar las cifras, los otros gráficos y la tabla (sus cifras se recalculan); se suman filtros de varios gráficos. Pulsa una fila de la tabla para filtrar por ella las cifras y los gráficos. ⤢ agranda un gráfico.</p>' +
    '<div class="herr nop"><span id="medir"></span></div><div class="barraF nop" id="filtros"></div><div class="kpis" id="kpis"></div><div class="rej" id="rej"></div>';
}
function htmlDoc(d) {
  let h = '', k = 0; const T = d.tablero && d.tablero.graficos && d.tablero.graficos.length && d.tablero.registros && d.tablero.registros.length ? d.tablero : null;
  for (const s of d.secciones || []) {
    if (s.titulo) h += '<h2>' + esc(s.titulo) + '</h2>';
    if (s.kpis && s.kpis.length) h += '<div class="kpis">' + s.kpis.map((x) => '<div class="kpi' + (x.mal ? ' mal' : '') + '"><b>' + esc(x.v) + '</b><span>' + esc(x.t) + '</span></div>').join('') + '</div>';
    for (const n of (s.notas || [])) h += '<p class="nota">' + esc(n) + '</p>';
    if (s.svg) h += '<div class="graf">' + s.svg + (s.leyenda ? '<p class="nota">' + esc(s.leyenda) + '</p>' : '') + '</div>';
    if (s.tabla) h += tablaHtml(s.tabla, 't' + (++k));
  }
  return '<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + esc(archivo(d.titulo)) + '</title><style>' + CSS_BASE + CSS_DOC + (T ? CSS_TAB : '') + 'th[data-o]::after{content:" " attr(data-o);font-size:10px}</style></head><body><div class="hoja">' +
    cabHtml(d) + (T ? resumenHtml(T) : '') + h + '<div class="pie"><span>Autoridad Nacional de Infraestructura · ' + esc(d.modulo || '') + '</span><span>Generado el ' + esc(d.fecha || ahora()) + (d.quien ? ' · ' + esc(d.quien) : '') + '</span></div></div><script>(' + motorDoc.toString() + ')();' + (T ? '(' + motorTablero.toString() + ')(' + datosTablero(T, { incrustado: true, sinTabla: true }) + ');' : '') + '</' + 'script></body></html>';
}

/* ------------------------------------------------------------------ 3. PDF ------------------------------------------------------------------ */
const PDF_CAMBIA = { '›': '>', '→': '->', '←': '<-', '↳': '>', '↦': '->', '⇄': '<>', '−': '-', '–': '-', '—': '-', '◆': '*', '■': '', '┆': '|', '≥': '>=', '≤': '<=', '…': '...', '“': '"', '”': '"', '’': "'", '‘': "'", '⤢': '', '＋': '+', '²': '2', '³': '3', '\u00a0': ' ' };
const pdfTxt = (t) => String(t == null ? '' : t).replace(/[›→←↳↦⇄−–—◆■┆≥≤…“”’‘⤢＋\u00a0]/g, (c) => PDF_CAMBIA[c]).replace(/m²/g, 'm2').replace(/m³/g, 'm3').replace(/[^\x09\x0a\x0d\x20-\x7e¡-ÿ]/g, '');
const rgb = (c) => { c = String(c || '').trim(); let m = /^#?([0-9a-f]{6})$/i.exec(c); if (m) return [parseInt(m[1].slice(0, 2), 16), parseInt(m[1].slice(2, 4), 16), parseInt(m[1].slice(4, 6), 16)]; m = /^#?([0-9a-f]{3})$/i.exec(c); if (m) return m[1].split('').map((x) => parseInt(x + x, 16)); m = /rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/.exec(c); return m ? [+m[1], +m[2], +m[3]] : [91, 107, 123]; };
const svgPng = (svg, ancho) => new Promise((ok) => { try { const vb = /viewBox="([\d.\s-]+)"/.exec(svg), p = vb ? vb[1].trim().split(/\s+/).map(Number) : [0, 0, 640, 190], w = ancho || 1400, h = Math.round(w * p[3] / p[2]);
  let s = svg.replace(/preserveAspectRatio="[^"]*"/, ''); if (!/xmlns=/.test(s)) s = s.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"'); s = s.replace('<svg', '<svg width="' + w + '" height="' + h + '"');
  const img = new Image(); img.onload = () => { try { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.drawImage(img, 0, 0, w, h); ok({ url: c.toDataURL('image/jpeg', 0.92), w, h }); } catch (e) { ok(null); } }; img.onerror = () => ok(null);
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s); } catch (e) { ok(null); } });
/* el logotipo para el PDF: reducido y sobre blanco, para que el archivo no pese */
const logoPdf = (url) => new Promise((ok, mal) => { const img = new Image(); img.onload = () => { try { const w = Math.min(420, img.naturalWidth), h = Math.round(w * img.naturalHeight / img.naturalWidth), c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.drawImage(img, 0, 0, w, h); ok({ url: c.toDataURL('image/jpeg', 0.92), tipo: 'JPEG', w, h }); } catch (e) { mal(e); } }; img.onerror = mal; img.src = url; });
const TOPE_PDF = 6000;
/** El mismo documento, en PDF (A4 apaisado). Devuelve { blob, paginas, cortado }. */
async function pdfDoc(d) {
  if (!(window.jspdf && window.jspdf.jsPDF && window.jspdf.jsPDF.API.autoTable)) { if (typeof cargaVendorApp !== 'function') throw new Error('La librería de PDF no está disponible.'); await cargaVendorApp('vendor/jspdf.umd.min.js', () => window.jspdf && window.jspdf.jsPDF); await cargaVendorApp('vendor/jspdf.plugin.autotable.min.js', () => window.jspdf && window.jspdf.jsPDF.API.autoTable); }
  const doc = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4', orientation: 'landscape', compress: true }), W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight(), M = 10, A = rgb(AZUL), R = rgb(ROJO), fecha = d.fecha || ahora();
  let y = M, cortado = false;
  /* cabecera de la primera pagina */
  let x0 = M; if (d.logo) { try { const lg = await logoPdf(d.logo), hh = 13, ww = hh * lg.w / lg.h; doc.addImage(lg.url, lg.tipo, M, y, ww, hh); x0 = M + ww + 5; } catch (e) {} }
  doc.setFont('helvetica', 'bold'); doc.setFontSize(8); doc.setTextColor(68, 86, 107); doc.text('AUTORIDAD NACIONAL DE INFRAESTRUCTURA', x0, y + 4);
  doc.setFontSize(15); doc.setTextColor(A[0], A[1], A[2]); const tit = doc.splitTextToSize(pdfTxt(d.titulo), W - x0 - M - 52); doc.text(tit.slice(0, 2), x0, y + 10.5);
  doc.setFontSize(9); doc.text(pdfTxt(d.modulo || ''), W - M, y + 4, { align: 'right' }); doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(68, 86, 107); doc.text(pdfTxt(fecha), W - M, y + 8.5, { align: 'right' });
  y += 15 + (tit.length > 1 ? 5 : 0); doc.setDrawColor(R[0], R[1], R[2]); doc.setLineWidth(0.8); doc.line(M, y, W - M, y); y += 4.5;
  doc.setFontSize(8); for (const c of (d.contexto || []).filter(Boolean)) { const L = doc.splitTextToSize(pdfTxt(c), W - 2 * M).slice(0, 4); doc.text(L, M, y); y += L.length * 3.5 + 0.8; }
  const sitio = (alto) => { if (y + alto > H - 12) { doc.addPage(); y = M + 2; } };
  for (const s of d.secciones || []) {
    if (s.titulo) { sitio(16); y += 3; doc.setFont('helvetica', 'bold'); doc.setFontSize(11); doc.setTextColor(A[0], A[1], A[2]); doc.text(pdfTxt(s.titulo).slice(0, 150), M, y + 3); y += 5; doc.setDrawColor(213, 220, 228); doc.setLineWidth(0.2); doc.line(M, y, W - M, y); y += 3; }
    if (s.kpis && s.kpis.length) { sitio(18); const n = s.kpis.length, an = Math.min(52, (W - 2 * M - (n - 1) * 3) / n); s.kpis.forEach((k, i) => { const x = M + i * (an + 3), col = k.mal ? R : A; doc.setDrawColor(213, 220, 228); doc.setLineWidth(0.2); doc.rect(x, y, an, 13); doc.setFillColor(col[0], col[1], col[2]); doc.rect(x, y, an, 0.9, 'F');
        doc.setFont('helvetica', 'bold'); doc.setFontSize(13); doc.setTextColor(col[0], col[1], col[2]); doc.text(pdfTxt(k.v), x + 2.5, y + 6.8); doc.setFont('helvetica', 'normal'); doc.setFontSize(7); doc.setTextColor(86, 104, 123); doc.text(doc.splitTextToSize(pdfTxt(k.t), an - 4).slice(0, 1), x + 2.5, y + 11); }); y += 16; }
    doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor(86, 104, 123);
    for (const n of (s.notas || []).slice(0, 3)) { const L = doc.splitTextToSize(pdfTxt(n), W - 2 * M).slice(0, 5); sitio(L.length * 3.3 + 2); doc.text(L, M, y + 2); y += L.length * 3.3 + 1.5; }
    if (s.svg) { const im = await svgPng(s.svg, 1500); if (im) { const an = Math.min(W - 2 * M, 190), al = an * im.h / im.w; sitio(al + 8); try { doc.addImage(im.url, 'JPEG', M, y, an, al); } catch (e) {} y += al + 1; if (s.leyenda) { doc.setFontSize(7.5); doc.setTextColor(86, 104, 123); const L = doc.splitTextToSize(pdfTxt(s.leyenda.replace(/■|┆/g, '')), W - 2 * M).slice(0, 2); doc.text(L, M, y + 3); y += L.length * 3.3 + 2; }
        /* la leyenda de la curva: azul programado, verde real, rojo corte */
        doc.setFontSize(7.5); let lx = M; [['programado', [90, 169, 230]], ['real', [63, 163, 77]], ['fecha de corte', [226, 75, 74]]].forEach(([t, c]) => { if (s.svg.indexOf(t === 'programado' ? '#5aa9e6' : t === 'real' ? '#3fa34d' : '#e24b4a') < 0) return; doc.setFillColor(c[0], c[1], c[2]); doc.rect(lx, y + 0.6, 3, 2, 'F'); doc.setTextColor(68, 86, 107); doc.text(t, lx + 4, y + 2.4); lx += 8 + doc.getTextWidth(t); }); y += 6; } }
    if (s.tabla) { const t = s.tabla, nc = t.cols.length; let filas = t.filas; if (filas.length > TOPE_PDF) { filas = filas.slice(0, TOPE_PDF); cortado = true; }
      const conBarra = t.cols.map((c, j) => filas.some((f) => f.c[j] && typeof f.c[j] === 'object' && f.c[j].barra));
      const body = filas.map((f) => { const nv = f.nv || 0;
        if (f.grupo || f.nota) return [{ content: pdfTxt(textoDe(f.c[0])), colSpan: nc, styles: f.nota ? { fontStyle: 'italic', textColor: [86, 104, 123] } : f.grupo === 1 ? { fillColor: rgb(CIAN), textColor: 255, fontStyle: 'bold' } : { fillColor: [251, 243, 223], textColor: [92, 67, 6], fontStyle: 'bold', cellPadding: { left: 1.4 + nv * 3, top: 1.1, bottom: 1.1, right: 1.4 } } }];
        return t.cols.map((c, j) => { const v = f.c[j], st = {}; if (f.neg) { st.fontStyle = 'bold'; st.fillColor = [242, 245, 249]; } if (j === 0 && nv) st.cellPadding = { left: 1.4 + nv * 3, top: 1.1, bottom: 1.1, right: 1.4 };
          if (v != null && typeof v === 'object') { if (v.barra) return { content: v.t ? pdfTxt(v.t) : '', barra: v.barra, styles: Object.assign(st, { halign: 'right', minCellWidth: 42 }) }; if (v.t) return { content: pdfTxt(v.t), chip: rgb(v.color), styles: Object.assign(st, { halign: 'center', textColor: 255, fontStyle: 'bold', fontSize: 6.5 }) }; return { content: '', styles: st }; }
          if (typeof v === 'number') return { content: v.toLocaleString('es-PE', { maximumFractionDigits: 3 }), styles: Object.assign(st, { halign: 'right' }) };
          return { content: pdfTxt(String(v == null ? '' : v).replace(/^\s+/, '')), styles: c.num ? Object.assign(st, { halign: 'right' }) : st }; }); });
      if (t.total) body.push(t.cols.map((c, j) => { const v = t.total[j]; return { content: typeof v === 'number' ? v.toLocaleString('es-PE', { maximumFractionDigits: 3 }) : pdfTxt(textoDe(v)), styles: { fontStyle: 'bold', fillColor: [233, 238, 244], halign: typeof v === 'number' ? 'right' : 'left' } }; }));
      sitio(22);
      doc.autoTable({ startY: y, theme: 'grid', margin: { left: M, right: M, top: M + 2, bottom: 12 }, head: [t.cols.map((c) => pdfTxt(c.t))], body, rowPageBreak: 'avoid',
        styles: { font: 'helvetica', fontSize: nc > 12 ? 6 : nc > 9 ? 6.8 : 7.5, cellPadding: { left: 1.4, right: 1.4, top: 1.1, bottom: 1.1 }, lineColor: [225, 230, 236], lineWidth: 0.1, textColor: [27, 39, 51], overflow: 'linebreak', valign: 'middle' },
        headStyles: { fillColor: A, textColor: 255, fontStyle: 'bold', halign: 'left' },
        didDrawCell: (h) => { if (h.section !== 'body') return; const raw = h.cell.raw; if (!raw || typeof raw !== 'object') return; const c = h.cell;
          if (raw.chip) { doc.setFont('helvetica', 'bold'); doc.setFontSize(6.5); const tw = Math.min(c.width - 1.2, doc.getTextWidth(c.chipTxt || '') + 4), cx = c.x + (c.width - tw) / 2, alto = Math.min(4.2, c.height - 1.2); doc.setFillColor(raw.chip[0], raw.chip[1], raw.chip[2]); doc.roundedRect(cx, c.y + (c.height - alto) / 2, tw, alto, 1.6, 1.6, 'F'); doc.setTextColor(255, 255, 255); doc.text(c.chipTxt || '', c.x + c.width / 2, c.y + c.height / 2 + 0.1, { align: 'center', baseline: 'middle' }); }
          if (raw.barra) { const b = raw.barra, reserva = raw.content ? doc.getTextWidth(String(raw.content)) + 3 : 0, bx = c.x + 1.2, bw = Math.max(8, c.width - 2.4 - reserva), by = c.y + c.height / 2 - 1.3; doc.setFillColor(238, 242, 246); doc.rect(bx, by, bw, 2.6, 'F'); const col = rgb(b.color); doc.setFillColor(col[0], col[1], col[2]); doc.rect(bx + bw * Math.max(0, Math.min(100, b.x)) / 100, by + 0.3, Math.max(0.5, bw * Math.min(100 - Math.max(0, b.x), Math.max(0.6, b.w)) / 100), 2, 'F');
            if (b.corte != null && Number.isFinite(b.corte)) { doc.setDrawColor(R[0], R[1], R[2]); doc.setLineWidth(0.35); const lx = bx + bw * Math.max(0, Math.min(100, b.corte)) / 100; doc.line(lx, by - 0.7, lx, by + 3.3); } } },
        didParseCell: (h) => { if (h.section === 'body' && h.cell.raw && typeof h.cell.raw === 'object' && h.cell.raw.chip) { h.cell.chipTxt = h.cell.text.join(' '); h.cell.text = ['']; } },
        columnStyles: Object.fromEntries(conBarra.map((b, j) => [j, b ? { minCellWidth: 42 } : {}])) });
      y = doc.lastAutoTable.finalY + 4;
      if (t.filas.length > TOPE_PDF) { sitio(6); doc.setFontSize(7.5); doc.setTextColor(176, 6, 18); doc.text('La tabla tiene ' + t.filas.length.toLocaleString('es-PE') + ' filas: el PDF lleva las primeras ' + TOPE_PDF.toLocaleString('es-PE') + '. El Excel y el HTML las llevan todas.', M, y); y += 5; } }
  }
  const n = doc.getNumberOfPages(); for (let i = 1; i <= n; i++) { doc.setPage(i); doc.setFont('helvetica', 'normal'); doc.setFontSize(7); doc.setTextColor(107, 123, 140); doc.setDrawColor(213, 220, 228); doc.setLineWidth(0.2); doc.line(M, H - 8.5, W - M, H - 8.5);
    doc.text(pdfTxt('Autoridad Nacional de Infraestructura · ' + (d.modulo || '') + ' · ' + d.titulo).slice(0, 170), M, H - 5); doc.text('Página ' + i + ' de ' + n, W - M, H - 5, { align: 'right' }); }
  return { blob: doc.output('blob'), paginas: n, cortado };
}

/* ------------------------------------------------------------------ 4. TABLERO ------------------------------------------------------------------ */
const CSS_TAB = '.barraF{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:12px 0 4px;min-height:32px}.barraF .et{font-size:12.5px;color:#56687B}.fch{display:inline-flex;align-items:center;gap:6px;background:#E9EEF4;border:1px solid #B9C4D0;border-radius:14px;padding:2px 6px 2px 11px;font-size:12.5px;color:' + AZUL + '}.fch button{border:0;background:none;cursor:pointer;color:' + AZUL + ';font-size:14px;line-height:1;padding:0 3px}' +
  '.rej{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px;margin-top:8px;align-items:start}.tj{border:1px solid #D5DCE4;border-radius:5px;background:#fff;padding:10px 12px 12px;min-width:0;display:flex;flex-direction:column}.tj.w2{grid-column:1/-1}.tj h3{margin:0 0 2px;font-size:14px;color:' + AZUL + ';display:flex;align-items:center;gap:8px}.tj h3 span{flex:1}.tj h3 button{border:1px solid #B9C4D0;background:#fff;border-radius:4px;cursor:pointer;color:' + AZUL + ';font-size:13px;padding:1px 7px}' +
  '.tj .sub{font-size:11.5px;color:#6B7B8C;margin:0 0 8px}.tj .cu{overflow:auto;max-height:330px;flex:1}.tj.gr{position:fixed;inset:3vh 3vw;z-index:50;box-shadow:0 20px 70px rgba(10,25,45,.45);padding:16px 20px}.tj.gr .cu{max-height:none}.velo{position:fixed;inset:0;background:rgba(10,25,45,.45);z-index:40}' +
  '.br{display:grid;grid-template-columns:minmax(90px,34%) 1fr auto 54px;gap:8px;align-items:center;padding:3px 4px;border-radius:3px;cursor:pointer;font-size:12.5px}.br.cp{grid-template-columns:minmax(90px,30%) 1fr auto 54px auto}.br:hover{background:#F2F5F9}.br .eti{overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;line-height:1.25;overflow-wrap:anywhere}.br .pis{position:relative;height:14px;background:#EEF2F6;border-radius:0 4px 4px 0}.br .pis i{position:absolute;left:0;top:0;bottom:0;border-radius:0 4px 4px 0;min-width:1px}.br .pis u{position:absolute;left:0;top:3px;bottom:3px;background:rgba(255,255,255,.0);border-right:2px solid #fff;box-shadow:inset 0 0 0 99px rgba(10,25,45,.38);border-radius:0 2px 2px 0}' +
  '.br .val{font-variant-numeric:tabular-nums;white-space:nowrap;color:#1B2733;min-width:52px;text-align:right}.br .pct{font-variant-numeric:tabular-nums;white-space:nowrap;color:#44566B;font-size:12px;text-align:right}.br .av{font-variant-numeric:tabular-nums;white-space:nowrap;color:#2E7D3A;font-size:11.5px;font-weight:600;text-align:right;min-width:78px}.br.no{opacity:.35}.br.si .eti{font-weight:700;color:' + AZUL + '}.ley{display:flex;flex-wrap:wrap;gap:12px;font-size:12px;color:#44566B;margin:6px 0 0}.ley i{display:inline-block;width:12px;height:10px;border-radius:2px;margin-right:5px;vertical-align:-1px}' +
  '.cur{position:relative}.cur svg{width:100%;height:auto;display:block}.tip{position:absolute;pointer-events:none;background:#17304F;color:#fff;font-size:12px;border-radius:4px;padding:6px 9px;white-space:nowrap;z-index:5;box-shadow:0 6px 18px rgba(10,25,45,.3)}.tip b{display:block;margin-bottom:2px}' +
  '.tt{border-collapse:collapse;width:100%;font-size:12.5px}.tt th{position:sticky;top:0;background:' + AZUL + ';color:#fff;padding:6px 8px;text-align:left;cursor:pointer;white-space:nowrap;font-weight:600}.tt th.n,.tt td.n{text-align:right;font-variant-numeric:tabular-nums}.tt td{padding:5px 8px;border-bottom:1px solid #E6EBF0}.tt tbody tr{cursor:pointer}.tt tbody tr:hover td{background:#F2F5F9}.tt tr.si td{background:#E3ECF6;font-weight:600}.tt tfoot td{font-weight:700;background:#E9EEF4;border-top:2px solid ' + AZUL + ';position:sticky;bottom:0}' +
  '.mini{display:inline-block;width:70px;height:8px;background:#EEF2F6;border-radius:2px;vertical-align:middle;margin-right:6px;position:relative}.mini i{position:absolute;left:0;top:0;bottom:0;background:#3fa34d;border-radius:2px}' +
  '@media (max-width:900px){.rej{grid-template-columns:1fr}}@media print{.rej{gap:8px}.tj{break-inside:avoid}.tj .cu{max-height:none;overflow:visible}.br:nth-child(n+26){display:none}.tt tbody tr:nth-child(n+61){display:none}.br .pis i,.br .pis u,.ley i,.tt th,.mini i{-webkit-print-color-adjust:exact;print-color-adjust:exact}.tt th,.tt tfoot td{position:static}}';

/* El tablero vivo. Va dentro del HTML tal cual (como texto de esta funcion): recibe los datos y no usa nada de fuera. */
function motorTablero(D) {
  /* incrustado: va dentro de otro documento (el resumen gráfico del HTML de una tabla); sinTabla: sin la tabla propia del tablero */
  var FUENTE = D.incrustado ? '' : '<!doctype html>' + document.documentElement.outerHTML, conTabla = !D.sinTabla;
  /* incrustado junto a una tabla: el enlace con ella (lo crea la tabla). «_f» es el filtro por fila de la tabla: las filas de su último nivel que caen bajo la fila pulsada */
  var ENLACE = D.incrustado && window.__aninEnlace ? window.__aninEnlace : null, FROT = '';
  /* la parte de un valor en el total del gráfico, con un decimal */
  var pc = function (v, t) { if (!t || !v) return '0.0 %'; var p = v / t * 100; return p > 0 && p < 0.05 ? '<0.1 %' : p.toLocaleString('es-PE', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' %'; };
  var $ = function (i) { return document.getElementById(i); }, esc = function (t) { return String(t == null ? '' : t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var norma = function (t) { return String(t == null ? '' : t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); };
  var R = D.registros, DIM = {}, MED = {}; D.dims.forEach(function (d) { DIM[d.k] = d; }); D.medidas.forEach(function (m) { MED[m.k] = m; });
  var F = {}, med = D.medidas[0].k, tabDim = (D.tabla && D.tabla.dim) || D.dims[0].k, orden = { k: null, asc: false }, busca = '', COLOR = '#1F7F97', VACIO = '(sin valor)';
  var fmt = function (v, m) { var d = m && m.dec != null ? m.dec : (Math.abs(v) < 100 && v % 1 ? 2 : 0); return (Math.round(v * Math.pow(10, d)) / Math.pow(10, d)).toLocaleString('es-PE', { minimumFractionDigits: 0, maximumFractionDigits: d }); };
  var valor = function (r, k) { var v = r[k]; return v == null || v === '' ? VACIO : String(v); };
  var pasa = function (r, menos) { for (var k in F) { if (k === menos || !F[k] || !F[k].size) continue; if (!F[k].has(valor(r, k))) return false; } return true; };
  var filtrados = function (menos) { return R.filter(function (r) { return pasa(r, menos); }); };
  var suma = function (L, k) { var t = 0; for (var i = 0; i < L.length; i++) t += +L[i][k] || 0; return t; };
  var alterna = function (dim, v) { var s = F[dim] || (F[dim] = new Set()); if (s.has(v)) s.delete(v); else s.add(v); if (!s.size) delete F[dim]; pinta(); };
  var grupos = function (L, dim, ks) { var m = new Map(); for (var i = 0; i < L.length; i++) { var r = L[i], v = valor(r, dim), g = m.get(v); if (!g) { g = { v: v, c: 0, s: {} }; ks.forEach(function (k) { g.s[k] = 0; }); m.set(v, g); } g.c++; for (var j = 0; j < ks.length; j++) g.s[ks[j]] += +r[ks[j]] || 0; } return Array.from(m.values()); };
  var natural = function (a, b) { return String(a.v).localeCompare(String(b.v), 'es', { numeric: true }); };

  function kpis(L) { $('kpis').innerHTML = (D.kpis || []).map(function (k) { var v, mal = false;
      if (k.tipo === 'cuenta') v = L.length.toLocaleString('es-PE'); else if (k.tipo === 'distintos') v = new Set(L.map(function (r) { return valor(r, k.dim); })).size.toLocaleString('es-PE');
      else if (k.tipo === 'razon') { var b = suma(L, k.b), a = suma(L, k.a); v = (b ? Math.round(a / b * 100) : 0) + ' %'; } else { var s = suma(L, k.m); v = fmt(s, MED[k.m]) + (MED[k.m] && MED[k.m].u ? ' ' + MED[k.m].u : ''); mal = !!k.mal && s > 0; }
      return '<div class="kpi' + (mal ? ' mal' : '') + '"><b>' + esc(v) + '</b><span>' + esc(k.t) + '</span></div>'; }).join(''); }
  function barras(g, i) { var d = DIM[g.dim], m = g.m || med, ks = [m].concat(g.parte ? [g.parte] : []), L = grupos(filtrados(g.dim), g.dim, ks), sel = F[g.dim];
    if (d.natural) L.sort(natural); else L.sort(function (a, b) { return b.s[m] - a.s[m] || natural(a, b); });
    var max = Math.max.apply(null, L.map(function (x) { return x.s[m]; }).concat([0])) || 1, tot0 = L.reduce(function (t, x) { return t + x.s[m]; }, 0), M = MED[m] || {}, P = g.parte ? (MED[g.parte] || {}) : null, avR = g.parteRot || 'avance';
    var h = L.map(function (x) { var col = (d.colores && d.colores[x.v]) || COLOR, w = Math.max(0, x.s[m] / max * 100), pp = g.parte && x.s[m] ? Math.min(100, x.s[g.parte] / x.s[m] * 100) : 0;
        var tit = x.v + ': ' + fmt(x.s[m], M) + (M.u ? ' ' + M.u : '') + ' · ' + pc(x.s[m], tot0) + ' del total del gráfico' + (P ? ' · ' + P.t + ': ' + fmt(x.s[g.parte], P) + ' (' + avR + ' ' + Math.round(pp) + ' %)' : '') + (D.cuenta ? ' · ' + x.c.toLocaleString('es-PE') + ' ' + D.cuenta.toLowerCase() : '');
        return '<div class="br' + (P ? ' cp' : '') + (sel ? (sel.has(x.v) ? ' si' : ' no') : '') + '" data-v="' + esc(x.v) + '" title="' + esc(tit) + '"><span class="eti">' + esc(x.v) + '</span><span class="pis"><i style="width:' + w.toFixed(2) + '%;background:' + col + '"></i>' + (g.parte ? '<u style="width:' + (w * pp / 100).toFixed(2) + '%"></u>' : '') + '</span><span class="val">' + fmt(x.s[m], M) + '</span><span class="pct">' + pc(x.s[m], tot0) + '</span>' + (P ? '<span class="av">' + esc(avR) + ' ' + Math.round(pp) + ' %</span>' : '') + '</div>'; }).join('') || '<p class="sub">Sin datos con los filtros elegidos.</p>';
    var c = $('g' + i); c.querySelector('.cu').innerHTML = h; c.querySelector('.sub').textContent = (M.t || '') + (M.u ? ' (' + M.u + ')' : '') + ' por ' + d.t.toLowerCase() + ' · ' + L.length.toLocaleString('es-PE') + ' valor(es) · total del gráfico: ' + fmt(tot0, M) + (M.u ? ' ' + M.u : '') + '; el % es la parte de cada valor en ese total' + (P ? ' · la parte oscura de la barra y «' + avR + '» son ' + P.t.toLowerCase() + ' sobre el total de la barra' : '') + ' · pulsa una barra para filtrar';
    [].forEach.call(c.querySelectorAll('.br'), function (b) { b.onclick = function () { alterna(g.dim, b.getAttribute('data-v')); }; }); }
  function curva(g, i) { var L = filtrados(null), n = g.semanas.length, P = new Array(n).fill(0), Q = new Array(n).fill(0), tot = 0, k, c = $('g' + i);
    L.forEach(function (r) { tot += +r[g.total] || 0; var w = r[g.prog]; if (w != null && w >= 0 && w < n) P[w] += +r[g.total] || 0; var rw = r[g.real] || {}; for (var s in rw) if (+s >= 0 && +s < n) Q[+s] += rw[s]; });
    for (k = 1; k < n; k++) { P[k] += P[k - 1]; Q[k] += Q[k - 1]; }
    var W = 760, H = 250, x0 = 46, x1 = W - 16, y0 = H - 30, y1 = 14, mx = Math.max(tot, 1), X = function (j) { return x0 + (n > 1 ? j / (n - 1) : 0) * (x1 - x0); }, Y = function (v) { return y0 - v / mx * (y0 - y1); }, ct = Math.max(0, Math.min(n - 1, g.corte));
    var lin = function (S, hasta) { return S.slice(0, hasta + 1).map(function (v, j) { return (j ? 'L' : 'M') + X(j).toFixed(1) + ' ' + Y(v).toFixed(1); }).join(' '); }, s = '';
    [0, 0.25, 0.5, 0.75, 1].forEach(function (p) { s += '<line x1="' + x0 + '" x2="' + x1 + '" y1="' + Y(mx * p) + '" y2="' + Y(mx * p) + '" stroke="#E3E8EE"/><text x="' + (x0 - 6) + '" y="' + (Y(mx * p) + 3.5) + '" font-size="10.5" text-anchor="end" fill="#6B7B8C">' + Math.round(p * 100) + ' %</text>'; });
    var paso = Math.max(1, Math.ceil(n / 12)); for (k = 0; k < n; k += paso) s += '<text x="' + X(k) + '" y="' + (H - 12) + '" font-size="10.5" text-anchor="middle" fill="#6B7B8C">' + esc(g.semanas[k]) + '</text>';
    s += '<line x1="' + X(ct) + '" x2="' + X(ct) + '" y1="' + y1 + '" y2="' + y0 + '" stroke="#DF0B19" stroke-dasharray="5 4" stroke-width="1.5"/><text x="' + X(ct) + '" y="' + (y1 - 3) + '" font-size="10.5" text-anchor="' + (ct > n * 0.85 ? 'end' : 'middle') + '" fill="#B00612">corte · ' + esc(g.semanas[ct]) + '</text>';
    s += '<path d="' + lin(P, n - 1) + '" fill="none" stroke="#17304F" stroke-width="2"/><path d="' + lin(Q, ct) + '" fill="none" stroke="#3fa34d" stroke-width="2.6"/><circle cx="' + X(ct) + '" cy="' + Y(Q[ct]) + '" r="4.5" fill="#3fa34d" stroke="#fff" stroke-width="2"/><circle cx="' + X(ct) + '" cy="' + Y(P[ct]) + '" r="4.5" fill="#17304F" stroke="#fff" stroke-width="2"/><line class="guia" x1="0" x2="0" y1="' + y1 + '" y2="' + y0 + '" stroke="#44566B" stroke-width="1" visibility="hidden"/>';
    c.querySelector('.cu').innerHTML = '<div class="cur"><svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(g.titulo) + '">' + s + '</svg><div class="tip" hidden></div></div><div class="ley"><span><i style="background:#17304F"></i>Programado (fin de línea base), acumulado</span><span><i style="background:#3fa34d"></i>Real (fin real), acumulado hasta el corte</span><span><i style="background:#DF0B19"></i>Fecha de corte</span></div>';
    c.querySelector('.sub').textContent = fmt(tot) + ' elemento(s) en ' + L.length.toLocaleString('es-PE') + ' ' + (D.cuenta || 'registros').toLowerCase() + ' · al cierre de la semana del corte (' + g.semanas[ct] + '): programado ' + Math.round(P[ct] / mx * 100) + ' % · real a la fecha de corte ' + Math.round(Q[ct] / mx * 100) + ' % · pasa el cursor para ver cada semana';
    var svg = c.querySelector('svg'), tip = c.querySelector('.tip'), guia = c.querySelector('.guia'), caja = c.querySelector('.cur');
    svg.onmousemove = function (e) { var b = svg.getBoundingClientRect(), px = (e.clientX - b.left) / b.width * W, j = Math.max(0, Math.min(n - 1, Math.round((px - x0) / (x1 - x0) * (n - 1)))); guia.setAttribute('x1', X(j)); guia.setAttribute('x2', X(j)); guia.setAttribute('visibility', 'visible');
      tip.hidden = false; tip.innerHTML = '<b>' + esc(g.semanas[j]) + (g.fechas ? ' · ' + esc(g.fechas[j]) : '') + '</b>Programado: ' + fmt(P[j]) + ' (' + Math.round(P[j] / mx * 100) + ' %)<br>' + (j <= ct ? 'Real: ' + fmt(Q[j]) + ' (' + Math.round(Q[j] / mx * 100) + ' %)' : 'Real: después del corte');
      var cb = caja.getBoundingClientRect(), tx = e.clientX - cb.left + 14; if (tx + tip.offsetWidth > cb.width) tx = e.clientX - cb.left - tip.offsetWidth - 14; tip.style.left = Math.max(0, tx) + 'px'; tip.style.top = Math.max(0, e.clientY - cb.top - 20) + 'px'; };
    svg.onmouseleave = function () { tip.hidden = true; guia.setAttribute('visibility', 'hidden'); }; }
  function tabla() { var T = D.tabla, cols = T.cols, L = grupos(filtrados(tabDim), tabDim, cols), d = DIM[tabDim], sel = F[tabDim], q = norma(busca).trim(), pct = T.pct;
    if (q) L = L.filter(function (x) { return norma(x.v).indexOf(q) >= 0; });
    var val = function (x, k) { return k === '_v' ? x.v : k === '_c' ? x.c : k === '_p' ? (x.s[pct.b] ? x.s[pct.a] / x.s[pct.b] : 0) : x.s[k]; }, ok = orden.k || (d.natural ? '_v' : cols[0]), asc = orden.k ? orden.asc : !!d.natural;
    L.sort(function (a, b) { var x = val(a, ok), y = val(b, ok), s = typeof x === 'number' ? x - y : String(x).localeCompare(String(y), 'es', { numeric: true }); return asc ? s : -s; });
    var fl = function (k) { return ok === k ? (asc ? ' ▲' : ' ▼') : ''; }, tope = 1000, todos = filtrados(tabDim);
    var h = '<table class="tt"><thead><tr><th data-k="_v">' + esc(d.t) + fl('_v') + '</th><th class="n" data-k="_c">' + esc(D.cuenta || 'Registros') + fl('_c') + '</th>' + cols.map(function (k) { return '<th class="n" data-k="' + k + '">' + esc(MED[k].t + (MED[k].u ? ' (' + MED[k].u + ')' : '')) + fl(k) + '</th>'; }).join('') + (pct ? '<th data-k="_p">' + esc(pct.t) + fl('_p') + '</th>' : '') + '</tr></thead><tbody>' +
      L.slice(0, tope).map(function (x) { var p = pct && x.s[pct.b] ? Math.min(100, x.s[pct.a] / x.s[pct.b] * 100) : 0; return '<tr data-v="' + esc(x.v) + '"' + (sel && sel.has(x.v) ? ' class="si"' : '') + '><td>' + esc(x.v) + '</td><td class="n">' + x.c.toLocaleString('es-PE') + '</td>' + cols.map(function (k) { return '<td class="n">' + fmt(x.s[k], MED[k]) + '</td>'; }).join('') + (pct ? '<td><span class="mini"><i style="width:' + p.toFixed(1) + '%"></i></span>' + Math.round(p) + ' %</td>' : '') + '</tr>'; }).join('') +
      '</tbody><tfoot><tr><td>Total · ' + L.length.toLocaleString('es-PE') + ' fila(s)' + (L.length > tope ? ' (se muestran ' + tope.toLocaleString('es-PE') + ')' : '') + '</td><td class="n">' + todos.length.toLocaleString('es-PE') + '</td>' + cols.map(function (k) { return '<td class="n">' + fmt(suma(todos, k), MED[k]) + '</td>'; }).join('') + (pct ? '<td>' + (suma(todos, pct.b) ? Math.round(suma(todos, pct.a) / suma(todos, pct.b) * 100) : 0) + ' %</td>' : '') + '</tr></tfoot></table>';
    var c = $('tabla'); c.querySelector('.cu').innerHTML = h;
    [].forEach.call(c.querySelectorAll('th'), function (th) { th.onclick = function () { var k = th.getAttribute('data-k'); if (orden.k === k) orden.asc = !orden.asc; else { orden.k = k; orden.asc = k === '_v'; } tabla(); }; });
    [].forEach.call(c.querySelectorAll('tbody tr'), function (tr) { tr.onclick = function () { alterna(tabDim, tr.getAttribute('data-v')); }; });
    c._csv = function () { var fila = function (cs) { return cs.map(function (t) { t = String(t); return /[",;\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; }).join(','); }, out = [fila([d.t, D.cuenta || 'Registros'].concat(cols.map(function (k) { return MED[k].t + (MED[k].u ? ' (' + MED[k].u + ')' : ''); })))];
      L.forEach(function (x) { out.push(fila([x.v, x.c].concat(cols.map(function (k) { return Math.round(x.s[k] * 1000) / 1000; })))); }); return '\ufeff' + out.join('\r\n'); }; }
  function filtros() { var ks = Object.keys(F).filter(function (k) { return F[k] && F[k].size; }), h = '<span class="et">' + (ks.length ? 'Filtros:' : conTabla ? 'Sin filtros: pulsa una barra o una fila de la tabla para filtrar todo el tablero.' : ENLACE ? 'Sin filtros: pulsa una barra, o una fila de la tabla de más abajo, para filtrar las cifras, los gráficos y la tabla.' : 'Sin filtros: pulsa una barra para filtrar las cifras y los gráficos.') + '</span>';
    ks.forEach(function (k) { if (k === '_f') { h += '<span class="fch">Fila de la tabla: <b>' + esc(FROT) + '</b><button data-k="_f" data-v="" title="Quitar este filtro" aria-label="Quitar">×</button></span>'; return; } F[k].forEach(function (v) { h += '<span class="fch">' + esc(DIM[k].t) + ': <b>' + esc(v) + '</b><button data-k="' + esc(k) + '" data-v="' + esc(v) + '" title="Quitar este filtro" aria-label="Quitar">×</button></span>'; }); });
    if (ks.length) h += '<button class="bot" id="limpia">Quitar filtros</button>'; var c = $('filtros'); c.innerHTML = h;
    [].forEach.call(c.querySelectorAll('.fch button'), function (b) { b.onclick = function () { if (b.getAttribute('data-k') === '_f') { delete F._f; pinta(); } else alterna(b.getAttribute('data-k'), b.getAttribute('data-v')); }; }); var l = $('limpia'); if (l) l.onclick = function () { F = {}; pinta(); }; }
  function pinta() { filtros(); kpis(filtrados(null)); D.graficos.forEach(function (g, i) { if (g.tipo === 'curva') curva(g, i); else barras(g, i); }); if (conTabla) tabla(); if (ENLACE && ENLACE.alCambiar) ENLACE.alCambiar(); }

  /* el armazon */
  var h = ''; D.graficos.forEach(function (g, i) { h += '<section class="tj' + (g.ancho === 2 ? ' w2' : '') + '" id="g' + i + '"><h3><span>' + esc(g.titulo) + '</span><button class="agr nop" title="Agrandar o reducir" aria-label="Agrandar o reducir">⤢</button></h3><p class="sub"></p><div class="cu"></div></section>'; });
  if (conTabla) h += '<section class="tj w2" id="tabla"><h3><span>Tabla</span><label class="nop" style="font-size:12.5px;font-weight:400;color:#44566B">Agrupar por <select id="agr">' + D.dims.map(function (d) { return '<option value="' + esc(d.k) + '"' + (d.k === tabDim ? ' selected' : '') + '>' + esc(d.t) + '</option>'; }).join('') + '</select></label><input class="nop" id="bus" type="search" placeholder="Buscar…" style="border:1px solid #B9C4D0;border-radius:4px;padding:3px 8px;font-size:12.5px;font-weight:400"><button class="nop" id="csv" title="Baja la tabla como se ve">CSV</button><button class="agr nop" title="Agrandar o reducir" aria-label="Agrandar o reducir">⤢</button></h3><p class="sub">Pulsa una fila para filtrar por ella; pulsa un encabezado para ordenar.</p><div class="cu"></div></section>';
  $('rej').innerHTML = h;
  if (D.selector && D.medidas.length > 1) { $('medir').innerHTML = '<label style="font-size:13px;color:#44566B">Medir por <select id="med">' + D.medidas.map(function (m) { return '<option value="' + esc(m.k) + '">' + esc(m.t + (m.u ? ' (' + m.u + ')' : '')) + '</option>'; }).join('') + '</select></label>'; $('med').onchange = function (e) { med = e.target.value; pinta(); }; }
  if (conTabla) { $('agr').onchange = function (e) { tabDim = e.target.value; orden.k = null; tabla(); }; $('bus').oninput = function (e) { busca = e.target.value; tabla(); }; }
  if (conTabla) $('csv').onclick = function () { var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([$('tabla')._csv()], { type: 'text/csv;charset=utf-8' })); a.download = (document.title || 'tablero') + '.csv'; a.click(); };
  var velo = null; [].forEach.call(document.querySelectorAll('.agr'), function (b) { b.onclick = function () { var t = b.closest('.tj'), on = !t.classList.contains('gr'); [].forEach.call(document.querySelectorAll('.tj.gr'), function (x) { x.classList.remove('gr'); }); if (velo) { velo.remove(); velo = null; } if (on) { t.classList.add('gr'); velo = document.createElement('div'); velo.className = 'velo'; velo.onclick = function () { b.onclick(); }; document.body.appendChild(velo); } }; });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { var g = document.querySelector('.tj.gr .agr'); if (g) g.onclick(); } });
  if ($('imp')) $('imp').onclick = function () { window.print(); };
  if ($('gua')) $('gua').onclick = function () { var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([FUENTE], { type: 'text/html;charset=utf-8' })); a.download = (document.title || 'tablero') + '.html'; a.click(); };
  if (ENLACE) { ENLACE.registros = R; ENLACE.pasaTabla = function (r) { return pasa(r, '_f'); }; ENLACE.activo = function () { return Object.keys(F).some(function (k) { return k !== '_f' && F[k] && F[k].size; }); };
    ENLACE.fila = function () { return F._f ? FROT : null; }; ENLACE.filtraFila = function (ids, rot) { if (!ids || (F._f && FROT === rot)) delete F._f; else { F._f = new Set(ids.map(String)); FROT = rot; } pinta(); }; }
  pinta();
}
/** El tablero como un HTML de un solo archivo (los datos van dentro). */
/** Los datos de un tablero, como texto JSON para ir dentro del HTML. */
const datosTablero = (s, extra) => JSON.stringify(Object.assign({ registros: s.registros, dims: s.dims, medidas: s.medidas, kpis: s.kpis || [], graficos: s.graficos || [], tabla: s.tabla || { cols: s.medidas.map((m) => m.k) }, selector: !!s.selector, cuenta: s.cuenta == null ? 'Registros' : s.cuenta }, extra || {})).replace(/</g, '\\u003c').replace(/[\u2028\u2029]/g, ' ');
function htmlTablero(s) {
  const datos = datosTablero(s);
  return '<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + esc(archivo(s.titulo)) + '</title><style>' + CSS_BASE + CSS_TAB + '</style></head><body><div class="hoja">' + cabHtml(s) +
    (s.nota ? '<p class="nota">' + esc(s.nota) + '</p>' : '') + '<div class="herr nop" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:10px"><span id="medir"></span><span style="flex:1"></span><button class="bot" id="gua" title="Guarda este tablero como un archivo HTML: se abre en cualquier navegador, sin conexión">Guardar HTML</button><button class="bot pri" id="imp">Imprimir o guardar PDF</button></div>' +
    '<div class="barraF nop" id="filtros"></div><div class="kpis" id="kpis"></div><div class="rej" id="rej"></div>' +
    '<div class="pie"><span>Autoridad Nacional de Infraestructura · ' + esc(s.modulo || '') + '</span><span>Generado el ' + esc(s.fecha || ahora()) + (s.quien ? ' · ' + esc(s.quien) : '') + '</span></div></div><script>(' + motorTablero.toString() + ')(' + datos + ');</' + 'script></body></html>';
}

window.exportaAnin = { deDom, htmlDoc, pdfDoc, htmlTablero, logo, descarga, abre, archivo, ahora };
})();
