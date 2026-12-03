/*
 * ANALISIS DE INTERFERENCIAS — EL INFORME (v1.471): todo el resultado en HTML y en PDF, con capturas
 * ===========================================================================
 * Lo pidio Erick: que todo lo que se ve en «Resultado» (cifras, matriz por especialidad, matriz por tipo, graficos, IA y
 * lista) se exporte en HTML y en PDF, y que al exportar el diga de que interferencias quiere tambien la CAPTURA (solo los
 * dos elementos que chocan: «Aislar todo»). Se obtienen miles de interferencias, asi que:
 *   - las capturas son las que el elige: las filas MARCADAS en la lista, o las N primeras de la lista (como esta filtrada
 *     y ordenada);
 *   - un PDF lleva como mucho 100 capturas (con mas, el archivo se vuelve inmanejable): si pide mas, salen VARIOS PDF
 *     (parte 1 de k...); el primero lleva todo el resultado y los demas, sus capturas;
 *   - el HTML es DINAMICO (v1.473: se filtra al abrirlo, con tablero-html.js), un solo archivo, y admite las capturas de TODAS (v1.472): sin tope; con muchas, la imagen va mas chica
 *     para que el archivo se pueda abrir, y se arma por trozos (un texto de cientos de MB no cabe de una pieza).
 * La captura es la de «Interferencias por conjuntos» (capturaDeClash: encuadra, espera a la geometria, detecta la captura
 * vacia y reintenta); aqui solo se pasa a JPEG para que pese menos. Exporta LO QUE SE VE: con los filtros puestos.
 */

const AXI_PDF_CAPS = 100;      // capturas por PDF
const AXI_CAPS_MAX = 1000;     // capturas por exportacion en PDF (10 archivos de 100); el HTML no tiene tope
const AXI_PDF_FILAS = 1500;    // filas de la lista en el PDF (el HTML y el Excel las llevan todas)
const AXI_RAMPA_CLARA = ['#E6F4F7', '#C2E4EC', '#97D0DD', '#62B6C9', '#2E97AE', '#136F86'];
const AXI_COL = { grave: '#D8463E', media: '#E09A2B', leve: '#8A99A8' };

/** En cuantos PDF salen n capturas. Pura. */
function axiPartes(n, porPdf) { return Math.max(1, Math.ceil((n || 0) / (porPdf || AXI_PDF_CAPS))); }

/** Las interferencias que llevan captura: las marcadas (en el orden de la lista) o las n primeras; con tope. Pura. */
function axiElige(lista, modo, n, marcas, marcaDe, tope) {
  let out = [];
  if (modo === 'marcadas') lista.forEach((f, i) => { if (marcas && marcas.has(marcaDe(f))) out.push(i); });
  else if (modo === 'primeras') for (let i = 0; i < Math.min(lista.length, Math.max(0, n | 0)); i++) out.push(i);
  else if (modo === 'todas') for (let i = 0; i < lista.length; i++) out.push(i);
  return out.slice(0, tope || AXI_CAPS_MAX);
}

/** Todo lo que lleva el informe, ya contado (con los filtros que se ven). Pura sobre el resultado. */
function axiDatos(res, F, meta) {
  const E = res.els, vis = axFiltra(res.filas, E, F || {}).sort(axOrden), k = axKpis(vis, E);
  const M = axMatriz(vis, E, res.esps), MT = axMatrizTipos(vis, E, 5), MTtodo = axMatrizTipos(vis, E, 0);
  const cm = (d) => Math.round(d * 1000) / 10;
  const nomDim = { mat: 'Matriz', crit: 'Criticidad', niv: 'Nivel', cat: 'Categoría', pcat: 'Categorías', ptip: 'Tipos', el: 'Elemento' };
  nomDim.q = 'Buscar';
  const filtros = Object.keys(F || {}).filter(d => F[d] != null).map(d => {
    let v = F[d];
    if (d === 'mat') v = v.slice(0, 3) === 'par' ? v.slice(4).replace('|', ' × ') : v.slice(4) + ' (todas)';
    if (d === 'el') v = (E[v] && E[v].nom) || v;
    if (d === 'crit') v = AX_CRIT_TXT[v];
    if (d === 'ptip') v = axParTipoTxt(v);
    if (d === 'no') return 'Quitado del resultado (nombre, familia o tipo contiene): ' + v.map(x => '«' + x + '»').join(', ');
    return nomDim[d] + ': ' + v;
  });
  const pf = res.perfil || {};
  return {
    meta: Object.assign({ fecha: res.fecha, tolCm: res.tolCm, nElem: res.nElem, zonas: res.zonas, federado: (res.modelos || []).join(' + ') }, meta || {}),
    filtros, kpis: k, totalAnalisis: (res.filas || []).length, sinConfirmar: (res.sin || []).length,
    matriz: { esps: M.esps, celdas: M.celdas }, tipos: MT,
    paresTipo: [...MTtodo.celdas.entries()].sort((a, b) => b[1].n - a[1].n).slice(0, 60).map(([kk, c]) => ({ par: axParTipoTxt(kk), n: c.n, grave: c.grave, media: c.media, leve: c.leve, maxCm: cm(c.max) })),
    crit: ['grave', 'media', 'leve'].map(c => ({ k: AX_CRIT_TXT[c] + 's', n: k[c], grave: c === 'grave' ? k[c] : 0, media: c === 'media' ? k[c] : 0, leve: c === 'leve' ? k[c] : 0 })),
    pcat: axCuenta(vis, f => [axParCat(E[f.a].cat, E[f.b].cat)]).slice(0, 15),
    niv: axCuenta(vis, f => [axNivel(f, E)]).slice(0, 15),
    cat: axCuenta(vis, f => [E[f.a].cat, E[f.b].cat]).slice(0, 15),
    el: axCuenta(vis, f => [f.a, f.b]).slice(0, 10).map(x => Object.assign({}, x, { k: E[x.k].nom + ' · ' + E[x.k].cat + ' (' + E[x.k].esp + ')' })),
    ia: (res.ia && res.ia.texto) || '',
    fuera: { categorias: pf.catFuera || [], familias: pf.famFuera || [], reglas: (pf.reglas || []).map(axReglaTxt), pares: (pf.paresFuera || []).map(p => p.replace('|', ' × ')), modelos: pf.modFuera || [] },
    lista: vis,
    tab: vis.map(f => { const A = E[f.a], B = E[f.b]; return [AX_CRIT_TXT[f.c], A.esp, B.esp, A.nom, A.cat + ' \u00b7 ' + axTipoDe(A), B.nom, B.cat + ' \u00b7 ' + axTipoDe(B), axNivel(f, E), cm(f.d), A.cat, B.cat,
      axParCat(A.cat, B.cat), axTipoDe(A), axTipoDe(B), A.nom + ' \u00b7 ' + A.cat + ' (' + A.esp + ')', B.nom + ' \u00b7 ' + B.cat + ' (' + B.esp + ')', [A.fam, A.tip].join(' | '), [B.fam, B.tip].join(' | ')]; }),
    filas: vis.map((f, i) => { const A = E[f.a], B = E[f.b]; return { n: i + 1, c: f.c, esp: A.esp + ' × ' + B.esp, a: A.nom, aSub: A.cat + ' · ' + axTipoDe(A), b: B.nom, bSub: B.cat + ' · ' + axTipoDe(B), niv: axNivel(f, E), cm: cm(f.d) }; }),
  };
}

function axiTinta(n, max) {
  if (!n) return null;
  const L = AXI_RAMPA_CLARA.length, i = Math.max(0, Math.min(L - 1, Math.ceil(Math.min(1, n / Math.max(1, max)) * L) - 1));
  return { fondo: AXI_RAMPA_CLARA[i], texto: i >= 4 ? '#FFFFFF' : '#10212B' };
}
const axiN = (n) => Number(n || 0).toLocaleString('es-PE');
function axiFecha(iso) { try { const d = new Date(iso); return d.toLocaleDateString('es-PE') + ' ' + d.toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' }); } catch (e) { return String(iso || ''); } }

/*
 * EL HTML (v1.473): DINAMICO. Ya no es un dibujo del resultado: lleva los datos y se filtra al abrirlo (una cifra, una
 * celda de cualquiera de las dos matrices, una barra, el buscador), y con el filtro cambian las cifras, las matrices,
 * los graficos, la lista y las capturas. Lo arma tablero-html.js; aqui solo se le dice que hay en cada fila. Pura.
 */
function axiTablero(D) {
  const C = tabCompacta(D.tab, [8]);
  const fuera = [['Categorías', D.fuera.categorias.join(', ')], ['Familias', D.fuera.familias.join(', ')], ['Reglas de texto', D.fuera.reglas.join('; ')], ['Parejas no cruzadas', D.fuera.pares.join(', ')], ['Modelos', D.fuera.modelos.join(', ')]].filter(x => x[1]);
  const extras = [];
  if (D.ia) extras.push({ t: 'Resumen y prioridades (del análisis completo)', html: axTextoIA(D.ia) });
  if (fuera.length) extras.push({ t: 'Lo que se dejó fuera del análisis', html: fuera.map(x => '<p><b>' + axEsc(x[0]) + ':</b> ' + axEsc(x[1]) + '</p>').join('') });
  return {
    id: 'interferencias', titulo: 'Análisis de interferencias', unidadTit: 'Interferencias confirmadas',
    lineas: [D.meta.proyecto || '', D.meta.federado || '', axiFecha(D.meta.fecha) + ' · tolerancia ' + D.meta.tolCm + ' cm · ' + axiN(D.meta.nElem) + ' elementos analizados',
      D.filtros.length ? 'Exportado con filtros: ' + D.filtros.join(' · ') + ' (' + axiN(D.kpis.total) + ' de ' + axiN(D.totalAnalisis) + ' interferencias)' : ''],
    nota: 'Grave: entre especialidades distintas con 5 cm o más, o contra estructura con 2 cm o más. Media: entre especialidades con 1 a 5 cm, o en la misma con 5 cm o más. Leve: el resto.',
    campos: ['criticidad', 'espA', 'espB', 'nomA', 'subA', 'nomB', 'subB', 'nivel', 'cm', 'catA', 'catB', 'parCat', 'tipoA', 'tipoB', 'elA', 'elB', 'famTipA', 'famTipB'],
    excluir: { t: 'Quitar del resultado', rot: 'nombre, familia o tipo', f: [3, 16, 5, 17], ej: 'puerta' },   // v1.482
    dic: C.dic, filas: C.filas, num: [8],
    sev: { f: 0, valores: [{ v: 'Grave', plural: 'Graves', col: AXI_COL.grave, ico: '▲' }, { v: 'Media', plural: 'Medias', col: AXI_COL.media, ico: '◆' }, { v: 'Leve', plural: 'Leves', col: AXI_COL.leve, ico: '●' }] },
    dims: [{ t: 'Criticidad', f: [0] }, { t: 'Parejas de categorías', f: [11] }, { t: 'Niveles', f: [7] }, { t: 'Categorías', f: [9, 10] }, { t: 'Elementos con más interferencias', f: [14, 15] }],
    mats: [{ t: 'Matriz de interferencias por especialidad', a: 1, b: 2, orden: D.matriz.esps, nota: 'Cada celda: interferencias entre dos especialidades (la diagonal, dentro de la misma) y cuántas son graves.' },
      { t: 'Matriz de interferencias por tipo', a: 1, b: 2, ka: 12, kb: 13, orden: D.matriz.esps, nota: 'Cada especialidad, abierta en sus tipos.' }],
    distintos: [{ t: 'Especialidades', f: [1, 2] }, { t: 'Elementos implicados', f: [14, 15] }],
    fijos: [{ t: 'Sin confirmar (no cuentan)', v: '≈ ' + axiN(D.sinConfirmar) }],
    cols: [{ t: 'Criticidad', sev: true }, { t: 'Especialidades', con: [1, 2] }, { t: 'Elemento A', f: 3, sub: 4 }, { t: 'Elemento B', f: 5, sub: 6 }, { t: 'Nivel', f: 7 }, { t: 'Penetración', f: 8, num: true, uni: ' cm' }],
    cap: { a: 3, sa: 4, b: 5, sb: 6, pie: [{ f: 8, uni: ' cm' }, 7], nota: 'Solo los dos elementos que chocan: A en rojo, B en verde.' },
    extras,
  };
}
function axiHtmlTrozos(D, caps) { return tabHtmlTrozos(axiTablero(D), caps); }
function axiHtml(D, caps) { return axiHtmlTrozos(D, caps).join(''); }

/* ===================== con el visor ===================== */

function axiHex(h) { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }

/** El tamano de cada captura segun cuantas van: con miles, mas chica (el archivo ha de poder abrirse). Pura. */
function axiTamano(n) { return n <= 300 ? { w: 900, h: 540, q: 0.82, kb: 85 } : n <= 1500 ? { w: 720, h: 432, q: 0.75, kb: 55 } : { w: 600, h: 360, q: 0.7, kb: 38 }; }

/** Una captura (lo que da capturaDeClash) a JPEG. */
function axiAJpeg(url, tam) {
  const T = tam || axiTamano(1);
  return new Promise((res) => {
    if (!url) return res(null);
    const img = new Image();
    img.onload = () => {
      try {
        const cv = document.createElement('canvas');
        cv.width = T.w; cv.height = T.h;
        const g = cv.getContext('2d');
        g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, T.w, T.h);
        g.drawImage(img, 0, 0, T.w, T.h);
        res(cv.toDataURL('image/jpeg', T.q));
      } catch (e) { res(null); }
    };
    img.onerror = () => res(null);
    img.src = url;
  });
}

/** Las capturas de las filas elegidas, con «Aislar todo» (solo los dos elementos). Devuelve [{ n, img }]. */
async function axiCapturas(D, indices, avisa, cancelado) {
  const out = [], E = AX.res.els, tam = axiTamano(indices.length);
  const antes = clashGhost, estado = (() => { try { return viewer.getState(); } catch (e) { return null; } })();
  clashGhost = Math.max(0, GHOST_MODES.findIndex(x => x.mode === 'solo'));
  try {
    for (let j = 0; j < indices.length; j++) {
      if (cancelado && cancelado()) break;
      const i = indices[j], f = D.lista[i], A = E[f.a], B = E[f.b];
      avisa(j, indices.length);
      let img = null;
      try { img = await axiAJpeg(await capturaDeClash({ a: { mi: A.mi, id: A.id }, b: { mi: B.mi, id: B.id }, depth: f.d, punto: f.p || null }), tam); } catch (e) {}
      out.push({ n: i + 1, img });
    }
  } finally {
    clashGhost = antes;
    try { const b = document.getElementById('btnClashGhost'); if (b) b.textContent = GHOST_MODES[antes].label; } catch (e) {}
    try { axMuestraTodo(); } catch (e) {}
    try { if (estado) viewer.restoreState(estado); } catch (e) {}
  }
  return out;
}

/** UN PDF. parte 1: todo el resultado y sus capturas; las demas, solo sus capturas. caps: las de ESTA parte. */
function axiPdf(D, caps, parte, partes, totalCaps) {
  const doc = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4' });
  const W = doc.internal.pageSize.getWidth(), k = D.kpis;
  const titulo = (t, y) => { doc.setFontSize(12); doc.setTextColor(23, 34, 44); doc.setFont(undefined, 'bold'); doc.text(t, 14, y); doc.setFont(undefined, 'normal'); return y + 5; };
  const sitio = (alto) => { let y = (doc.lastAutoTable && doc.lastAutoTable.finalY ? doc.lastAutoTable.finalY : 20) + 10; if (y + alto > 285) { doc.addPage(); y = 18; } return y; };
  doc.setFillColor(20, 32, 43); doc.rect(0, 0, W, 40, 'F');
  doc.setTextColor(255); doc.setFontSize(19); doc.text('Análisis de interferencias', 14, 16);
  doc.setFontSize(10); doc.setTextColor(200);
  doc.text(doc.splitTextToSize(String(D.meta.proyecto || ''), W - 28)[0] || '', 14, 24);
  doc.text(doc.splitTextToSize(String(D.meta.federado || ''), W - 28)[0] || '', 14, 30);
  doc.text(axiFecha(D.meta.fecha) + '  ·  tolerancia ' + D.meta.tolCm + ' cm  ·  ' + axiN(D.meta.nElem) + ' elementos analizados' + (partes > 1 ? '  ·  parte ' + parte + ' de ' + partes : ''), 14, 36);
  let y = 48;
  if (parte === 1) {
    const caja = (x, col, num, rot) => { doc.setFillColor.apply(doc, col); doc.roundedRect(x, y, 43, 22, 2, 2, 'F'); doc.setTextColor(255); doc.setFontSize(16); doc.text(String(num), x + 21.5, y + 10, { align: 'center' }); doc.setFontSize(8.5); doc.text(rot, x + 21.5, y + 17, { align: 'center' }); };
    caja(14, [34, 100, 150], axiN(k.total), 'Confirmadas'); caja(60, axiHex(AXI_COL.grave), axiN(k.grave), 'Graves'); caja(106, axiHex(AXI_COL.media), axiN(k.media), 'Medias'); caja(152, axiHex(AXI_COL.leve), axiN(k.leve), 'Leves');
    y += 28;
    doc.setTextColor(70); doc.setFontSize(9);
    const lin = [axiN(k.esps) + ' especialidades  ·  ' + axiN(k.elementos) + ' elementos implicados  ·  ' + axiN(D.sinConfirmar) + ' sin confirmar (no cuentan)'];
    if (D.filtros.length) lin.push('Filtros: ' + D.filtros.join('  ·  ') + ' (' + axiN(k.total) + ' de ' + axiN(D.totalAnalisis) + ')');
    lin.push('Grave: entre especialidades distintas con 5 cm o más, o contra estructura con 2 cm o más. Media: entre especialidades con 1 a 5 cm, o en la misma con 5 cm o más. Leve: el resto.');
    for (const l of lin) { const t = doc.splitTextToSize(l, W - 28); doc.text(t, 14, y); y += t.length * 4.2 + 1; }
    // matriz por especialidad
    y = titulo('Matriz de interferencias por especialidad', y + 5);
    let max = 0;
    for (const c of D.matriz.celdas.values()) if (c.n > max) max = c.n;
    const es = D.matriz.esps;
    doc.autoTable({ startY: y, theme: 'grid', styles: { fontSize: es.length > 12 ? 6 : 7.5, halign: 'center', cellPadding: 1.2, lineColor: [225, 230, 235] }, headStyles: { fillColor: [231, 236, 240], textColor: [40, 55, 70] }, margin: { left: 14, right: 14 },
      head: [[''].concat(es, ['Total'])],
      body: es.map((ea, i) => { let tot = 0; for (const [kk, c] of D.matriz.celdas) { const p = kk.split('|'); if (p[0] === ea || p[1] === ea) tot += c.n; }
        return [ea].concat(es.map((eb, j) => { if (j < i) return ''; const c = D.matriz.celdas.get(axPar(ea, eb)); return c ? axiN(c.n) + (c.grave ? '\n' + axiN(c.grave) + ' gr.' : '') : ''; }), [axiN(tot)]); }),
      didParseCell: (d) => { if (d.section !== 'body') return; const i = d.row.index, j = d.column.index - 1; if (d.column.index === 0) { d.cell.styles.fontStyle = 'bold'; return; } if (j < i || j >= es.length) return;
        const c = D.matriz.celdas.get(axPar(es[i], es[j])), t = axiTinta(c ? c.n : 0, max); if (t) { d.cell.styles.fillColor = axiHex(t.fondo); d.cell.styles.textColor = axiHex(t.texto); } } });
    // graficos, como tablas con su barra
    const tabla = (tit, filas) => {
      if (!filas.length) return;
      const m = filas.reduce((a, x) => Math.max(a, x.n), 0);
      const y0 = titulo(tit, sitio(30));
      doc.autoTable({ startY: y0, theme: 'plain', styles: { fontSize: 8, cellPadding: 1.1, overflow: 'ellipsize' }, margin: { left: 14, right: 14 }, columnStyles: { 0: { cellWidth: 84 }, 1: { cellWidth: 78 }, 2: { halign: 'right' } },
        body: filas.map(x => [String(x.k), '', axiN(x.n)]),
        didDrawCell: (d) => { if (d.section !== 'body' || d.column.index !== 1) return; const x = filas[d.row.index]; let px = d.cell.x + 1; const w = d.cell.width - 2;
          for (const c of ['grave', 'media', 'leve']) { if (!x[c]) continue; const a = w * x[c] / Math.max(1, m); doc.setFillColor.apply(doc, axiHex(AXI_COL[c])); doc.rect(px, d.cell.y + 1.2, Math.max(0.4, a), d.cell.height - 2.4, 'F'); px += a + 0.3; } } });
    };
    tabla('Criticidad', D.crit); tabla('Parejas de categorías', D.pcat); tabla('Niveles', D.niv); tabla('Categorías', D.cat); tabla('Elementos con más interferencias', D.el);
    // matriz por tipo: una hoja apaisada, dibujada
    const cols = [];
    D.tipos.grupos.forEach((g, gi) => g.tipos.forEach((t, ti) => cols.push({ k: t.k, tipo: t.tipo, esp: g.esp, gi, pri: ti === 0 })));
    if (cols.length) {
      doc.addPage('a4', 'landscape');
      const LW = doc.internal.pageSize.getWidth(), LH = doc.internal.pageSize.getHeight();
      titulo('Matriz de interferencias por tipo (los 5 tipos con más interferencias de cada especialidad)', 14);
      const x0 = 72, y0t = 62, lado = Math.max(2.2, Math.min(6.5, (LW - x0 - 10) / cols.length, (LH - y0t - 10) / cols.length));
      let maxT = 0;
      for (let r = 0; r < cols.length; r++) for (let c = r; c < cols.length; c++) { const x = D.tipos.celdas.get(axParTipoK(cols[r].k, cols[c].k)); if (x && x.n > maxT) maxT = x.n; }
      const corta = (s, n) => { s = String(s); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
      doc.setFontSize(Math.min(6, lado * 1.9)); doc.setTextColor(60);
      cols.forEach((c, i) => {
        doc.text(corta(c.tipo, 30), x0 + i * lado + lado * 0.7, y0t - 1.5, { angle: 90 });
        doc.text(corta(c.tipo, 40), x0 - 1.5, y0t + i * lado + lado * 0.7, { align: 'right' });
        if (c.pri) { doc.setFont(undefined, 'bold'); doc.text(c.esp, x0 + i * lado + 0.5, y0t - 44); doc.text(c.esp, 14, y0t + i * lado + lado * 0.7); doc.setFont(undefined, 'normal');
          doc.setDrawColor(150); doc.setLineWidth(0.2); doc.line(x0 + i * lado, y0t - 46, x0 + i * lado, y0t + cols.length * lado); doc.line(12, y0t + i * lado, x0 + cols.length * lado, y0t + i * lado); }
      });
      for (let r = 0; r < cols.length; r++) for (let c = r; c < cols.length; c++) {
        const x = D.tipos.celdas.get(axParTipoK(cols[r].k, cols[c].k)), t = axiTinta(x ? x.n : 0, maxT);
        if (t) doc.setFillColor.apply(doc, axiHex(t.fondo)); else doc.setFillColor(244, 246, 248);
        doc.rect(x0 + c * lado + 0.1, y0t + r * lado + 0.1, lado - 0.2, lado - 0.2, 'F');
        if (t && lado >= 3) { doc.setFontSize(Math.min(5.5, lado * 1.5)); doc.setTextColor.apply(doc, axiHex(t.texto)); doc.text(String(x.n), x0 + c * lado + lado / 2, y0t + r * lado + lado * 0.68, { align: 'center' }); }
      }
      doc.addPage('a4', 'portrait');
      titulo('Parejas de tipos con más interferencias', 16);
      doc.autoTable({ startY: 20, theme: 'striped', styles: { fontSize: 7.5, cellPadding: 1.2 }, headStyles: { fillColor: [20, 32, 43] }, margin: { left: 14, right: 14 }, columnStyles: { 1: { halign: 'right' }, 2: { halign: 'right' }, 3: { halign: 'right' }, 4: { halign: 'right' }, 5: { halign: 'right' } },
        head: [['Pareja de tipos', 'Total', 'Graves', 'Medias', 'Leves', 'Mayor (cm)']], body: D.paresTipo.map(p => [p.par, axiN(p.n), axiN(p.grave), axiN(p.media), axiN(p.leve), p.maxCm.toFixed(1)]) });
    }
    if (D.ia) {
      let yi = titulo('Resumen y prioridades', sitio(40));
      doc.setFontSize(9); doc.setTextColor(40);
      for (const l0 of String(D.ia).split(/\r?\n/)) {
        const l = l0.trim(); if (!l) { yi += 2; continue; }
        const esT = /^#{1,4}\s+/.test(l), txt = l.replace(/^#{1,4}\s+/, '').replace(/\*\*/g, '').replace(/^[-*•]\s+/, '• ');
        doc.setFont(undefined, esT ? 'bold' : 'normal');
        for (const t of doc.splitTextToSize(txt, W - 28)) { if (yi > 285) { doc.addPage(); yi = 18; } doc.text(t, 14, yi); yi += 4.3; }
      }
      doc.setFont(undefined, 'normal');
      doc.lastAutoTable = { finalY: yi };
    }
    const fuera = [['Categorías', D.fuera.categorias.join(', ')], ['Familias', D.fuera.familias.join(', ')], ['Reglas de texto', D.fuera.reglas.join('; ')], ['Parejas no cruzadas', D.fuera.pares.join(', ')], ['Modelos', D.fuera.modelos.join(', ')]].filter(x => x[1]);
    if (fuera.length) { const yf = titulo('Lo que se dejó fuera del análisis', sitio(30)); doc.autoTable({ startY: yf, theme: 'plain', styles: { fontSize: 8, cellPadding: 1.2 }, margin: { left: 14, right: 14 }, columnStyles: { 0: { cellWidth: 36, fontStyle: 'bold' } }, body: fuera }); }
    // la lista
    doc.addPage();
    titulo('Interferencias (' + axiN(D.filas.length) + ')' + (D.filas.length > AXI_PDF_FILAS ? ': las ' + axiN(AXI_PDF_FILAS) + ' más graves; todas van en el HTML y en el Excel' : ''), 16);
    doc.autoTable({ startY: 20, theme: 'striped', styles: { fontSize: 7, cellPadding: 1.1, overflow: 'linebreak' }, headStyles: { fillColor: [20, 32, 43] }, margin: { left: 10, right: 10 },
      columnStyles: { 0: { cellWidth: 11, halign: 'right' }, 1: { cellWidth: 14 }, 2: { cellWidth: 17 }, 5: { cellWidth: 24 }, 6: { cellWidth: 15, halign: 'right' } },
      head: [['Nº', 'Criticidad', 'Especialid.', 'Elemento A', 'Elemento B', 'Nivel', 'Penetr.']],
      body: D.filas.slice(0, AXI_PDF_FILAS).map(f => [f.n, AX_CRIT_TXT[f.c], f.esp, f.a + '\n' + f.aSub, f.b + '\n' + f.bSub, f.niv, f.cm.toFixed(1) + ' cm']),
      didParseCell: (d) => { if (d.section === 'body' && d.column.index === 1) { const f = D.filas[d.row.index]; d.cell.styles.textColor = axiHex(AXI_COL[f.c]); d.cell.styles.fontStyle = 'bold'; } } });
  }
  // capturas: dos por hoja
  if (caps && caps.length) {
    doc.addPage();
    titulo('Capturas' + (partes > 1 ? ' (parte ' + parte + ' de ' + partes + ')' : '') + ': ' + axiN(totalCaps) + ' en total. Solo los dos elementos que chocan: A en rojo, B en verde.', 14);
    const imgW = W - 28, imgH = imgW * 540 / 900;
    caps.forEach((c, i) => {
      if (i && i % 2 === 0) doc.addPage();
      const yc = (i % 2 === 0) ? (i ? 14 : 20) : 152, f = D.filas[c.n - 1];
      doc.setFontSize(9.5); doc.setTextColor.apply(doc, axiHex(AXI_COL[f.c])); doc.setFont(undefined, 'bold');
      doc.text('Nº ' + c.n + '  ·  ' + AX_CRIT_TXT[f.c] + '  ·  ' + f.esp + '  ·  ' + f.cm.toFixed(1) + ' cm  ·  ' + f.niv, 14, yc);
      doc.setFont(undefined, 'normal'); doc.setTextColor(50); doc.setFontSize(8);
      doc.text(doc.splitTextToSize('A: ' + f.a + '  (' + f.aSub + ')', imgW)[0], 14, yc + 4.5);
      doc.text(doc.splitTextToSize('B: ' + f.b + '  (' + f.bSub + ')', imgW)[0], 14, yc + 8.5);
      if (c.img) { try { doc.addImage(c.img, 'JPEG', 14, yc + 11, imgW, imgH); } catch (e) {} }
      else { doc.setDrawColor(200); doc.rect(14, yc + 11, imgW, imgH); doc.text('No se pudo tomar la captura.', 18, yc + 20); }
    });
  }
  const n = doc.getNumberOfPages();
  for (let p = 1; p <= n; p++) { doc.setPage(p); const pw = doc.internal.pageSize.getWidth(), ph = doc.internal.pageSize.getHeight(); doc.setFontSize(7.5); doc.setTextColor(140); doc.text('Página ' + p + ' de ' + n, pw - 12, ph - 6, { align: 'right' }); }
  return doc;
}

/* ---------- la ventana de exportar ---------- */
const AXE = { modo: 'ninguna', n: 20, corriendo: false, cancelar: false, enlaces: [], estado: '' };

function axExportaAbre() {
  if (!AX.res) return;
  let w = document.getElementById('axExp');
  if (!w) {
    w = document.createElement('div');
    w.id = 'axExp';
    w.innerHTML = '<div class="axCab" id="axExpAsa"><b>Exportar el resultado</b><span class="axSub"></span><span class="axX" data-axe="cerrar" title="Cerrar">×</span></div><div class="axCuerpo" id="axExpC"></div>';
    document.body.appendChild(w);
    axArrastre(w, w.querySelector('#axExpAsa'));
    w.addEventListener('click', axExportaClic);
    w.addEventListener('change', axExportaCambio);
  }
  w.classList.remove('hidden');
  if (!AXE.corriendo) { AXE.estado = ''; AXE.enlaces = []; if ((AX.marcas && AX.marcas.size) && AXE.modo === 'ninguna') AXE.modo = 'marcadas'; }
  axExportaPinta();
}

/** Las filas que llevan captura. El PDF tiene tope (10 archivos de 100); el HTML, no. */
function axExportaIndices(formato) {
  const L = axFiltra(AX.res.filas, AX.res.els, AX.F).sort(axOrden);
  return axiElige(L, AXE.modo, AXE.n, AX.marcas, axMarcaDe, formato === 'pdf' ? AXI_CAPS_MAX : 1e9);
}
function axiDura(n) { const s = n * 1.3; return s < 90 ? Math.round(s) + ' s' : s < 5400 ? Math.round(s / 60) + ' min' : (s / 3600).toFixed(1).replace('.', ',') + ' h'; }

function axExportaPinta() {
  const c = document.getElementById('axExpC');
  if (!c || !AX.res) return;
  const vis = axFiltra(AX.res.filas, AX.res.els, AX.F), hayF = Object.keys(AX.F).some(d => AX.F[d] != null);
  const idx = axExportaIndices('html'), nCap = idx.length, nPdf = Math.min(nCap, AXI_CAPS_MAX), porPdf = (window.__axPdfMax || AXI_PDF_CAPS);
  const mismos = axModelosIguales();
  const marc = (AX.marcas ? axiElige(vis.slice().sort(axOrden), 'marcadas', 0, AX.marcas, axMarcaDe, 1e9).length : 0);
  let h = '<div class="axNota">Se exporta lo que estás viendo: ' + axN(vis.length) + ' interferencias' + (hayF ? ' (con los filtros puestos)' : ' (todo el análisis)') +
    ', con las cifras, la matriz por especialidad, la matriz por tipo, los gráficos, el resumen de la IA y la lista.</div>' +
    '<div style="margin:10px 0 4px;font-weight:600">¿De qué interferencias quieres también la captura?</div>' +
    '<div class="axNota" style="margin-bottom:6px">Cada captura muestra solo los dos elementos que chocan («Aislar todo») y tarda cerca de un segundo.</div>' +
    '<label style="display:block;padding:2px 0"><input type="radio" name="axeModo" data-axe="modo" value="ninguna"' + (AXE.modo === 'ninguna' ? ' checked' : '') + '> Sin capturas</label>' +
    '<label style="display:block;padding:2px 0"><input type="radio" name="axeModo" data-axe="modo" value="marcadas"' + (AXE.modo === 'marcadas' ? ' checked' : '') + (marc ? '' : ' disabled') + '> Las que marqué en la lista (' + axN(marc) + ')' +
    (marc ? '' : ' <span class="axNota">— marca filas con su casilla</span>') + '</label>' +
    '<label style="display:block;padding:2px 0"><input type="radio" name="axeModo" data-axe="modo" value="primeras"' + (AXE.modo === 'primeras' ? ' checked' : '') + '> Las primeras <input class="axIn" type="number" min="1" max="' + Math.max(1, vis.length) + '" data-axe="n" value="' + AXE.n +
    '" style="width:84px"> de la lista (las más graves primero)</label>' +
    '<label style="display:block;padding:2px 0"><input type="radio" name="axeModo" data-axe="modo" value="todas"' + (AXE.modo === 'todas' ? ' checked' : '') + '> Todas las de la lista (' + axN(vis.length) + ')</label>';
  if (!mismos) h += '<div class="axNota" style="color:var(--atencion,#E8A33D);margin-top:6px">Este análisis es de otra versión de los modelos: se puede exportar, pero sin capturas (vuelve a analizar para tenerlas).</div>';
  else if (nCap) h += '<div class="axNota" style="margin-top:8px"><b>HTML:</b> un solo archivo con las ' + axN(nCap) + ' captura(s); unos ' + axiDura(nCap) + ' y cerca de ' + axN(Math.max(1, Math.round(nCap * axiTamano(nCap).kb * 1.37 / 1024))) + ' MB' +
    (nCap > 1500 ? '. Con tantas, cada imagen va más chica; deja esta pestaña a la vista mientras se toman' : '') + '.<br><b>PDF:</b> ' + (nCap > nPdf ? 'lleva las primeras ' + axN(nPdf) + ' capturas (su tope); ' : '') +
    (axiPartes(nPdf, porPdf) > 1 ? 'un PDF lleva hasta ' + porPdf + ' capturas, así que saldrán ' + axiPartes(nPdf, porPdf) + ' archivos (el primero con todo el resultado; los demás, con sus capturas); unos ' + axiDura(nPdf) + '.' : 'un solo archivo; unos ' + axiDura(nPdf) + '.') + '</div>';
  h += '<div class="axFila" style="margin-top:14px"><button class="axGo" data-axe="html"' + (AXE.corriendo ? ' disabled' : '') + '>Exportar HTML</button><button class="axGo" data-axe="pdf"' + (AXE.corriendo ? ' disabled' : '') + '>Exportar PDF</button>' +
    (AXE.corriendo ? '<button class="sm" data-axe="cancelar">Cancelar</button>' : '') + '</div>' +
    '<div class="axNota" id="axExpEstado" style="margin-top:8px">' + axEsc(AXE.estado) + '</div>';
  if (AXE.enlaces.length) h += '<div style="margin-top:6px">' + AXE.enlaces.map(l => '<div><a class="axLink" href="' + l.url + '" download="' + axEsc(l.nombre) + '">' + axEsc(l.nombre) + '</a></div>').join('') +
    '<div class="axNota">Si el navegador no bajó alguno solo (pide permiso para varios archivos), púlsalo aquí.</div></div>';
  c.innerHTML = h;
}
function axExportaEstado(t) { AXE.estado = t; const e = document.getElementById('axExpEstado'); if (e) e.textContent = t; }
function axExportaCambio(ev) {
  const t = ev.target, a = t.getAttribute && t.getAttribute('data-axe');
  if (a === 'modo') { AXE.modo = t.value; axExportaPinta(); }
  if (a === 'n') { AXE.n = Math.max(1, parseInt(t.value, 10) || 1); AXE.modo = 'primeras'; axExportaPinta(); }
}
function axExportaClic(ev) {
  const t = ev.target.closest('[data-axe]');
  if (!t || t.disabled) return;
  const a = t.getAttribute('data-axe');
  if (a === 'cerrar') { document.getElementById('axExp').classList.add('hidden'); return; }
  if (a === 'cancelar') { AXE.cancelar = true; axExportaEstado('Cancelando…'); return; }
  if (a === 'html' || a === 'pdf') void axExporta(a);
}
function axiBaja(blob, nombre) {
  const url = URL.createObjectURL(blob);
  AXE.enlaces.push({ url, nombre });
  const a = document.createElement('a');
  a.href = url; a.download = nombre;
  document.body.appendChild(a); a.click(); a.remove();
}

async function axExporta(formato) {
  if (AXE.corriendo || !AX.res) return;
  AXE.corriendo = true; AXE.cancelar = false; AXE.enlaces = [];
  axExportaPinta();
  try {
    const R = AX.res;
    const D = axiDatos(R, AX.F, { proyecto: (typeof nav !== 'undefined' && nav && (nav.projectName || nav.project)) || '' });
    const idx = axModelosIguales() ? axExportaIndices(formato) : [];
    let caps = [];
    if (idx.length) {
      const t0 = Date.now();
      caps = await axiCapturas(D, idx, (j, n) => axExportaEstado('Tomando capturas: ' + (j + 1) + ' de ' + n + (j > 5 ? ' · faltan unos ' + axiDura((n - j) * ((Date.now() - t0) / 1000 / j) / 1.3) : '') + '…'), () => AXE.cancelar);
      if (AXE.cancelar) { AXE.corriendo = false; AXE.estado = 'Cancelado.'; return axExportaPinta(); }
    }
    const base = 'analisis-interferencias-' + String(R.fecha || '').slice(0, 10);
    if (formato === 'html') {
      axExportaEstado('Armando el HTML…');
      await new Promise(r => setTimeout(r, 30));
      axiBaja(new Blob(axiHtmlTrozos(D, caps), { type: 'text/html;charset=utf-8' }), base + '.html');
      AXE.estado = 'HTML listo' + (caps.length ? ', con ' + caps.length + ' captura(s).' : '.');
    } else {
      axExportaEstado('Armando el PDF…');
      await cargaVendorApp('vendor/jspdf.umd.min.js', () => window.jspdf && window.jspdf.jsPDF);
      await cargaVendorApp('vendor/jspdf.plugin.autotable.min.js', () => window.jspdf && window.jspdf.jsPDF.API.autoTable);
      const porPdf = window.__axPdfMax || AXI_PDF_CAPS, partes = axiPartes(caps.length, porPdf);
      for (let p = 1; p <= partes; p++) {
        axExportaEstado('Armando el PDF' + (partes > 1 ? ' ' + p + ' de ' + partes : '') + '…');
        await new Promise(r => setTimeout(r, 30));
        const doc = axiPdf(D, caps.slice((p - 1) * porPdf, p * porPdf), p, partes, caps.length);
        axiBaja(doc.output('blob'), base + (partes > 1 ? '-parte-' + p + '-de-' + partes : '') + '.pdf');
        await new Promise(r => setTimeout(r, 400));
      }
      AXE.estado = (partes > 1 ? partes + ' PDF listos' : 'PDF listo') + (caps.length ? ', con ' + caps.length + ' captura(s).' : '.');
    }
  } catch (e) {
    console.error('[analisis-interferencias] exportar', e);
    AXE.estado = 'No se pudo exportar: ' + ((e && e.message) || e);
  }
  AXE.corriendo = false;
  axExportaPinta();
  try { const lc = document.getElementById('axListaCard'); if (lc) lc.innerHTML = axPintaLista(); } catch (e) {}
}

if (typeof window !== 'undefined') window.axInforme = { axiDatos, axiTablero, axiHtml, axiHtmlTrozos, axiPartes, axiElige, axiTamano, AXE };
