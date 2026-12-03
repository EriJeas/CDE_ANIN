/*
 * TABLERO HTML (v1.473) — un dashboard DINAMICO en un solo archivo .html
 * ===========================================================================
 * Lo pidio Erick: el HTML que se exporta de «Interferencias integrales» solo se podia mirar; un dashboard se toca:
 * se elige (una celda de la matriz, una barra, una cifra, un texto) y TODO se actualiza: cifras, matrices, graficos,
 * lista y capturas. Y lo mismo para el «Auditor de diseño». Este archivo arma ese HTML para los dos (y para lo que venga).
 *
 * El archivo exportado lleva los DATOS (no un dibujo de ellos) y un programa pequeno (tabCliente, abajo) que los pinta y
 * los filtra en el navegador de quien lo abre: sin conexion, sin el visor y sin nada de fuera. Las capturas van aparte,
 * una por trozo, para poder armar el archivo aunque sean miles.
 *
 * DATOS (lo arma cada modulo):
 *   titulo, lineas[], nota, unidad ('interferencias'), id
 *   campos: nombres de los campos de cada fila (solo para leer el codigo); filas: [[c0, c1, ...], ...] con indices al
 *   diccionario `dic` (textos) o numeros (campos de `num`)
 *   sev: { f, valores: [{ v, col, ico }] }           la gravedad: da el color de las barras y las cifras
 *   dims: [{ t, f: [campo, ...] }]                    un grafico de barras por dimension (varios campos: cuenta en cada uno)
 *   mats: [{ t, a, b, orden?, ka?, kb?, nota? }]      matrices de parejas (a, b); con ka/kb, abierta en subgrupos (tipos)
 *   distintos: [{ t, f: [...] }]                      cifras de «cuantos distintos» (especialidades, elementos)
 *   fijos: [{ t, v }]                                 cifras que no dependen del filtro
 *   cols: [{ t, f, sub?, num?, uni?, con?, sev? }]    la tabla; `con` une dos campos (A × B)
 *   cap: { a, sa, b, sb (campos), ea, eb (rotulos; por defecto A y B), pie: [campo...], nota }   lo que acompana a cada captura
 *   extras: [{ t, html }]                             apartados fijos ya en HTML (resumen de la IA, lo que se dejo fuera)
 */

/** El programa que va DENTRO del archivo exportado. No usa nada de fuera de si mismo (se copia con toString). */
function tabCliente() {
  var D = window.DATA, C = window.C || {}, dic = D.dic, F = {}, pag = 0, pagC = 0, masBar = {}, tope = {}, soloCap = false;
  var N = function (n) { return Number(n || 0).toLocaleString('es-PE'); };
  var E = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var norm = function (s) { return String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); };
  var esNum = {}; (D.num || []).forEach(function (i) { esNum[i] = 1; });
  var val = function (r, f) { return esNum[f] ? r[f] : dic[r[f]]; };
  var sevV = D.sev.valores, sevI = {}; sevV.forEach(function (s, i) { sevI[s.v] = i; });
  var sevDe = function (r) { return sevI[val(r, D.sev.f)] || 0; };
  var texto = D.filas.map(function (r) { return null; });
  var RAMPA = ['#E6F4F7', '#C2E4EC', '#97D0DD', '#62B6C9', '#2E97AE', '#136F86'];
  var tinta = function (n, max) { if (!n) return null; var i = Math.max(0, Math.min(5, Math.ceil(Math.min(1, n / Math.max(1, max)) * 6) - 1)); return [RAMPA[i], i >= 4 ? '#fff' : '#10212B']; };
  var cmp = function (orden) { return function (a, b) { var ia = orden ? orden.indexOf(a) : -1, ib = orden ? orden.indexOf(b) : -1; if (ia !== ib) return (ia < 0 ? 1e9 : ia) - (ib < 0 ? 1e9 : ib); return a < b ? -1 : a > b ? 1 : 0; }; };
  var SEP = '␞', SUB = '␟';
  var par = function (a, b, c) { return c(a, b) <= 0 ? a + SEP + b : b + SEP + a; };
  var cmpK = function (orden) { var c = cmp(orden); return function (x, y) { var a = x.split(SUB), b = y.split(SUB); return c(a[0], b[0]) || (a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0); }; };
  var clavesMat = function (m, r) { var a = val(r, m.a), b = val(r, m.b); if (m.ka == null) return [a, b]; return [a + SUB + val(r, m.ka), b + SUB + val(r, m.kb)]; };

  /* v1.482 · «Quitar del resultado» (D.excluir = { t, rot, f: [campos], ej }): textos que sacan las filas en las que alguno de esos campos los contiene */
  var NO = [], noTxt = D.excluir ? D.filas.map(function () { return null; }) : null;
  function quitada(r, i) { if (!NO.length) return false; if (noTxt[i] == null) noTxt[i] = norm(D.excluir.f.map(function (f) { return esNum[f] ? '' : dic[r[f]]; }).join(' | ')); for (var x = 0; x < NO.length; x++) if (noTxt[i].indexOf(NO[x]) >= 0) return true; return false; }
  function pasa(r, i, exc) {
    if (D.excluir && exc !== 'no' && quitada(r, i)) return false;
    for (var k in F) {
      if (k === exc || F[k] == null) continue;
      if (k === 'q') {
        if (texto[i] == null) texto[i] = norm(r.map(function (x, f) { return esNum[f] ? '' : dic[x]; }).join(' | '));
        var ws = norm(F.q).split(/\s+/);
        for (var w = 0; w < ws.length; w++) if (ws[w] && texto[i].indexOf(ws[w]) < 0) return false;
      } else if (k.charAt(0) === 'd') {
        var d = D.dims[+k.slice(1)], hay = false;
        for (var j = 0; j < d.f.length; j++) if (val(r, d.f[j]) === F[k]) hay = true;
        if (!hay) return false;
      } else if (k.charAt(0) === 'm') {
        var m = D.mats[+k.slice(1)], v = F[k];
        if (v.t === 'g') { if (val(r, m.a) !== v.v && val(r, m.b) !== v.v) return false; }
        else { var ks = clavesMat(m, r); if (par(ks[0], ks[1], m.ka == null ? cmp(m.orden) : cmpK(m.orden)) !== v.v) return false; }
      }
    }
    if (soloCap && exc !== 'cap' && !C[i + 1]) return false;
    return true;
  }
  function vis(exc) { var o = []; for (var i = 0; i < D.filas.length; i++) if (pasa(D.filas[i], i, exc)) o.push(i); return o; }

  function barras(di) {
    var d = D.dims[di], L = vis('d' + di), m = {}, sel = F['d' + di];
    L.forEach(function (i) { var r = D.filas[i], s = sevDe(r), ya = {}; d.f.forEach(function (f) { var v = val(r, f); if (ya[v]) return; ya[v] = 1; var c = m[v] || (m[v] = { k: v, n: 0, s: sevV.map(function () { return 0; }) }); c.n++; c.s[s]++; }); });
    var fs = Object.keys(m).map(function (k) { return m[k]; });
    if (d.f.length === 1 && d.f[0] === D.sev.f) fs.sort(function (a, b) { return sevI[a.k] - sevI[b.k]; }); else fs.sort(function (a, b) { return b.n - a.n || (a.k < b.k ? -1 : 1); });
    var lim = masBar[di] ? 60 : 10, max = fs.reduce(function (x, c) { return Math.max(x, c.n); }, 0);
    var h = '<section class="card"><h3>' + E(d.t) + ' <small>' + N(fs.length) + '</small></h3><div class="' + (sel != null ? 'aten' : '') + '">';
    if (!fs.length) h += '<p class="nota">Nada con estos filtros.</p>';
    fs.slice(0, lim).forEach(function (c) {
      h += '<div class="bar' + (sel === c.k ? ' sel' : '') + '" data-f="d' + di + '" data-v="' + E(c.k) + '" title="' + E(c.k + ': ' + N(c.n) + ' (' + sevV.map(function (s, i) { return c.s[i] + ' ' + s.v.toLowerCase(); }).join(', ') + ')') + '"><span class="et">' + E(c.k) +
        '</span><span class="pista">' + c.s.map(function (n, i) { return n ? '<i style="width:' + (100 * n / Math.max(1, max)).toFixed(2) + '%;background:' + sevV[i].col + '"></i>' : ''; }).join('') + '</span><span class="vl">' + N(c.n) + '</span></div>';
    });
    if (fs.length > 10) h += '<a class="mas" data-mas="' + di + '">' + (masBar[di] ? 'ver menos' : 'ver más (' + N(fs.length - 10) + ')') + '</a>';
    return h + '</div></section>';
  }

  function matriz(mi) {
    var m = D.mats[mi], L = vis('m' + mi), sel = F['m' + mi], abierta = m.ka != null, c0 = cmp(m.orden), cK = abierta ? cmpK(m.orden) : c0;
    var cel = {}, grupos = {}, porG = {};
    L.forEach(function (i) {
      var r = D.filas[i], ks = clavesMat(m, r), s = sevDe(r), kk = par(ks[0], ks[1], cK), c = cel[kk] || (cel[kk] = { n: 0, s0: 0 });
      c.n++; if (s === 0) c.s0++;
      (ks[0] === ks[1] ? [ks[0]] : ks).forEach(function (k) { var g = abierta ? k.split(SUB)[0] : k; grupos[g] = 1; if (abierta) { var p = porG[g] || (porG[g] = {}); p[k] = (p[k] || 0) + 1; } });
    });
    if (!abierta && m.orden) m.orden.forEach(function (g) { grupos[g] = 1; });
    var gs = Object.keys(grupos).sort(c0), cols = [], nT = tope[mi] || 5, restos = [];
    if (!abierta) gs.forEach(function (g) { cols.push({ k: g, g: g, t: g, pri: false }); });
    else gs.forEach(function (g) {
      var ts = Object.keys(porG[g] || {}).sort(function (a, b) { return porG[g][b] - porG[g][a] || (a < b ? -1 : 1); });
      if (ts.length > nT) restos.push(g + ': ' + nT + ' de ' + ts.length);
      ts.slice(0, nT).forEach(function (k, j) { cols.push({ k: k, g: g, t: k.split(SUB)[1], pri: j === 0, n: ts.slice(0, nT).length }); });
    });
    var max = 0;
    for (var r1 = 0; r1 < cols.length; r1++) for (var c1 = r1; c1 < cols.length; c1++) { var x = cel[par(cols[r1].k, cols[c1].k, cK)]; if (x && x.n > max) max = x.n; }
    var h = '<section class="card"><h3>' + E(m.t) + ' <small>' + N(L.length) + '</small>' + (abierta ? ' <label class="sel">por grupo <select data-tope="' + mi + '">' + [3, 5, 10, 20].map(function (n) { return '<option' + (n === nT ? ' selected' : '') + '>' + n + '</option>'; }).join('') + '</select></label>' : '') + '</h3>';
    if (!cols.length) return h + '<p class="nota">Nada con estos filtros.</p></section>';
    h += '<div class="scroll"><table class="' + (abierta ? 'matt' : 'mat') + '"><tr>' + (abierta ? '<th colspan="2"></th>' : '<th></th>');
    if (abierta) { gs.forEach(function (g) { var n = cols.filter(function (c) { return c.g === g; }).length; if (n) h += '<th class="grp" colspan="' + n + '" data-f="m' + mi + '" data-g="' + E(g) + '">' + E(g) + '</th>'; }); h += '</tr><tr><th colspan="2"></th>'; }
    cols.forEach(function (c) { h += abierta ? '<th class="vt' + (c.pri ? ' sep' : '') + '"><span title="' + E(c.t) + '">' + E(c.t) + '</span></th>' : '<th class="cab' + (sel && sel.t === 'g' && sel.v === c.g ? ' sel' : '') + '" data-f="m' + mi + '" data-g="' + E(c.g) + '">' + E(c.t) + '</th>'; });
    if (!abierta) h += '<th>Total</th>';
    h += '</tr>';
    cols.forEach(function (r, ri) {
      h += '<tr' + (r.pri ? ' class="sepf"' : '') + '>';
      if (abierta) { if (r.pri) h += '<th class="grp" rowspan="' + r.n + '">' + E(r.g) + '</th>'; h += '<th class="tn" title="' + E(r.t) + '">' + E(r.t) + '</th>'; }
      else h += '<th class="cab' + (sel && sel.t === 'g' && sel.v === r.g ? ' sel' : '') + '" data-f="m' + mi + '" data-g="' + E(r.g) + '">' + E(r.t) + '</th>';
      var tot = 0;
      cols.forEach(function (c, ci) {
        var kk = par(r.k, c.k, cK), x = cel[kk], n = x ? x.n : 0;
        if (!abierta) { var y = cel[par(r.k, c.k, cK)]; if (y) tot += y.n; }
        if (ci < ri) { h += '<td class="vac' + (c.pri ? ' sep' : '') + '"></td>'; return; }
        var t = tinta(n, max);
        h += '<td class="' + (c.pri ? 'sep ' : '') + (t ? '' : 'cero') + (sel && sel.t === 'p' && sel.v === kk ? ' sel' : '') + '"' + (t ? ' data-f="m' + mi + '" data-p="' + E(kk) + '" style="background:' + t[0] + ';color:' + t[1] + '" title="' + E(r.t + ' × ' + c.t + ': ' + N(n) + (x.s0 ? ' · ' + N(x.s0) + ' ' + sevV[0].v.toLowerCase() : '')) + '"' : '') + '>' +
          (n ? (abierta ? N(n) : '<b>' + N(n) + '</b>' + (x.s0 ? '<small>' + N(x.s0) + ' ' + E(sevV[0].v.toLowerCase()) + '</small>' : '')) : (abierta ? '' : '·')) + '</td>';
      });
      if (!abierta) h += '<td class="tot">' + N(tot) + '</td>';
      h += '</tr>';
    });
    h += '</table></div><p class="nota">' + E(m.nota || '') + (restos.length ? ' Se ven los ' + nT + ' con más por grupo (' + E(restos.slice(0, 8).join(' · ')) + ').' : '') + ' Pulsa una celda o un encabezado para filtrar.</p></section>';
    return h;
  }

  function chips() {
    var h = '';
    for (var k in F) {
      if (F[k] == null) continue;
      var t = k === 'q' ? 'Buscar: ' + F.q : k.charAt(0) === 'd' ? D.dims[+k.slice(1)].t + ': ' + F[k] : (F[k].t === 'g' ? F[k].v + ' (todas)' : F[k].v.split(SEP).map(function (x) { return x.replace(SUB, ' · '); }).join(' × '));
      h += '<span class="chip" data-quita="' + k + '">' + E(t) + ' ×</span>';
    }
    if (soloCap) h += '<span class="chip" data-quita="cap">Solo con captura ×</span>';
    return h ? '<span class="nota">Filtros:</span>' + h + '<a class="mas" data-quita="*">quitar todos</a>' : '<span class="nota">Pulsa una cifra, una celda de la matriz o una barra, o escribe en el buscador: todo se actualiza.</span>';
  }

  function celda(r, c) {
    if (c.sev) { var s = sevV[sevDe(r)]; return '<span style="color:' + s.col + ';font-weight:600">' + (s.ico ? s.ico + ' ' : '') + E(s.v) + '</span>'; }
    if (c.con) return E(val(r, c.con[0]) + ' × ' + val(r, c.con[1]));
    var v = val(r, c.f);
    if (c.num) return v == null || v === '' ? '—' : Number(v).toFixed(c.dec == null ? 1 : c.dec) + (c.uni || '');
    return E(v) + (c.sub != null ? '<div class="sub">' + E(val(r, c.sub)) + '</div>' : '');
  }

  function pinta() {
    var L = vis(), tot = D.filas.length, cnt = sevV.map(function () { return 0; });
    L.forEach(function (i) { cnt[sevDe(D.filas[i])]++; });
    var sd = -1; D.dims.forEach(function (d, i) { if (d.f.length === 1 && d.f[0] === D.sev.f) sd = i; });
    var h = '<div class="kpis"><div class="kpi"><b>' + N(L.length) + (L.length !== tot ? '<small> de ' + N(tot) + '</small>' : '') + '</b><span>' + E(D.unidadTit || 'Resultados') + '</span></div>';
    sevV.forEach(function (s, i) { h += '<div class="kpi clic' + (sd >= 0 && F['d' + sd] === s.v ? ' sel' : '') + '"' + (sd >= 0 ? ' data-f="d' + sd + '" data-v="' + E(s.v) + '"' : '') + '><b style="color:' + s.col + '">' + N(cnt[i]) + '</b><span>' + (s.ico ? s.ico + ' ' : '') + E(s.plural || s.v) + '</span></div>'; });
    (D.distintos || []).forEach(function (x) { var s = {}; L.forEach(function (i) { x.f.forEach(function (f) { s[val(D.filas[i], f)] = 1; }); }); h += '<div class="kpi"><b>' + N(Object.keys(s).length) + '</b><span>' + E(x.t) + '</span></div>'; });
    (D.fijos || []).forEach(function (x) { h += '<div class="kpi"><b>' + E(x.v) + '</b><span>' + E(x.t) + '</span></div>'; });
    var nCap = Object.keys(C).length;
    h += '</div>' + (D.nota ? '<p class="nota">' + E(D.nota) + '</p>' : '') + '<div class="filtros"><input id="q" type="search" placeholder="Buscar…" value="' + E(F.q || '') + '">' + chips() + '</div>';
    (D.mats || []).forEach(function (m, i) { h += matriz(i); });
    h += '<div class="ley">' + sevV.map(function (s) { return '<i style="background:' + s.col + '"></i>' + E(s.plural || s.v); }).join('') + '</div><div class="grid">';
    D.dims.forEach(function (d, i) { h += barras(i); });
    if (D.excluir) { var X = D.excluir, nq = NO.length ? vis('no').length - L.length : 0;
      h += '<section class="card" id="quita"><h3>' + E(X.t) + (NO.length ? ' <small>' + N(nq) + ' quitada(s)</small>' : '') + '</h3><div class="quita"><input id="no" type="text" placeholder="Texto en ' + E(X.rot) + '…"><button id="noMas">Quitar lo que contiene esto</button></div>' +
        (NO.length ? '<div class="quita">' + NO.map(function (t, i) { return '<span class="chip" data-no="' + i + '">' + E(X.rot + ' contiene «' + t + '»') + ' ×</span>'; }).join('') + '<a class="mas" data-no="*">mostrar todo de nuevo</a></div>'
          : '<p class="nota">Para no ver lo que no interesa' + (X.ej ? ' (p. ej. «' + E(X.ej) + '»)' : '') + ': escribe un texto y se quitan de las cifras, las matrices, los gráficos y la lista las filas cuyo ' + E(X.rot) + ' lo contenga.</p>') + '</section>'; }
    h += '</div>';
    (D.extras || []).forEach(function (x) { h += '<h2>' + E(x.t) + '</h2><section class="card extra">' + x.html + '</section>'; });
    // capturas de lo filtrado
    if (nCap) {
      var Lc = L.filter(function (i) { return C[i + 1]; }), pc = Math.max(1, Math.ceil(Lc.length / 12));
      if (pagC >= pc) pagC = pc - 1;
      h += '<h2 id="caps">Capturas <small>' + N(Lc.length) + ' de las ' + N(L.length) + ' a la vista (' + N(nCap) + ' en el archivo)</small></h2><p class="nota">' + E((D.cap && D.cap.nota) || '') +
        ' <label><input type="checkbox" id="soloCap"' + (soloCap ? ' checked' : '') + '> ver solo las que tienen captura</label></p><div class="caps">';
      Lc.slice(pagC * 12, pagC * 12 + 12).forEach(function (i) {
        var r = D.filas[i], s = sevV[sevDe(r)], cp = D.cap || {};
        h += '<div class="cap" id="cap' + (i + 1) + '"><h4>Nº ' + (i + 1) + ' · <span style="color:' + s.col + '">' + E(s.v) + '</span>' + (cp.pie || []).map(function (f) { return ' · ' + (typeof f === 'object' ? (val(r, f.f) == null ? '\u2014' : Number(val(r, f.f)).toFixed(f.dec == null ? 1 : f.dec) + (f.uni || '')) : E(val(r, f))); }).join('') + '</h4>' +
          '<img alt="Captura ' + (i + 1) + '" src="' + C[i + 1] + '">' +
          (cp.a != null ? '<p><span class="ra">' + E(cp.ea || 'A') + '</span> ' + E(val(r, cp.a)) + (cp.sa != null ? ' <span class="nota">' + E(val(r, cp.sa)) + '</span>' : '') + '</p>' : '') +
          (cp.b != null ? '<p><span class="ve">' + E(cp.eb || 'B') + '</span> ' + E(val(r, cp.b)) + (cp.sb != null ? ' <span class="nota">' + E(val(r, cp.sb)) + '</span>' : '') + '</p>' : '') + '</div>';
      });
      h += '</div>' + (pc > 1 ? '<div class="pags"><button data-pc="-1"' + (pagC ? '' : ' disabled') + '>‹ anteriores</button> Página ' + (pagC + 1) + ' de ' + N(pc) + ' <button data-pc="1"' + (pagC < pc - 1 ? '' : ' disabled') + '>siguientes ›</button></div>' : '');
    }
    // la lista
    var pg = Math.max(1, Math.ceil(L.length / 100));
    if (pag >= pg) pag = pg - 1;
    h += '<h2>' + E(D.unidadTit || 'Resultados') + ' <small>' + N(L.length) + '</small></h2><div class="scroll"><table class="lst"><thead><tr><th>Nº</th>' + D.cols.map(function (c) { return '<th' + (c.num ? ' class="num"' : '') + '>' + E(c.t) + '</th>'; }).join('') + (nCap ? '<th></th>' : '') + '</tr></thead><tbody>';
    L.slice(pag * 100, pag * 100 + 100).forEach(function (i) {
      var r = D.filas[i];
      h += '<tr data-n="' + (i + 1) + '"><td class="num">' + (i + 1) + '</td>' + D.cols.map(function (c) { return '<td' + (c.num ? ' class="num"' : '') + '>' + celda(r, c) + '</td>'; }).join('') + (nCap ? '<td>' + (C[i + 1] ? '<a class="mas" data-ver="' + (i + 1) + '">captura</a>' : '') + '</td>' : '') + '</tr>';
    });
    h += '</tbody></table></div>' + (pg > 1 ? '<div class="pags"><button data-pg="-1"' + (pag ? '' : ' disabled') + '>‹ anteriores</button> Página ' + (pag + 1) + ' de ' + N(pg) + ' (100 por página) <button data-pg="1"' + (pag < pg - 1 ? '' : ' disabled') + '>siguientes ›</button></div>' : '');
    var q = document.getElementById('q'), foco = q && document.activeElement === q, pos = foco ? q.selectionStart : 0;
    document.getElementById('app').innerHTML = h;
    if (foco) { q = document.getElementById('q'); q.focus(); try { q.setSelectionRange(pos, pos); } catch (e) {} }
  }

  var app = document.getElementById('app'), tq = null;
  app.addEventListener('click', function (ev) {
    var t = ev.target, x;
    if ((x = t.closest('[data-quita]'))) { var k = x.getAttribute('data-quita'); if (k === '*') { F = {}; soloCap = false; } else if (k === 'cap') soloCap = false; else delete F[k]; pag = pagC = 0; return pinta(); }
    if ((x = t.closest('[data-no]'))) { var q = x.getAttribute('data-no'); if (q === '*') NO = []; else NO.splice(+q, 1); pag = pagC = 0; return pinta(); }
    if (t.id === 'noMas') { var e0 = document.getElementById('no'), w0 = e0 ? norm(e0.value).trim() : ''; if (w0 && NO.indexOf(w0) < 0) NO.push(w0); pag = pagC = 0; return pinta(); }
    if ((x = t.closest('[data-mas]'))) { var d = x.getAttribute('data-mas'); masBar[d] = !masBar[d]; return pinta(); }
    if ((x = t.closest('[data-pg]'))) { pag += +x.getAttribute('data-pg'); return pinta(); }
    if ((x = t.closest('[data-pc]'))) { pagC += +x.getAttribute('data-pc'); pinta(); var c = document.getElementById('caps'); if (c) c.scrollIntoView(); return; }
    if ((x = t.closest('[data-ver]'))) {
      var n = +x.getAttribute('data-ver'), L = vis().filter(function (i) { return C[i + 1]; });
      pagC = Math.max(0, Math.floor(L.indexOf(n - 1) / 12)); pinta();
      var e = document.getElementById('cap' + n); if (e) e.scrollIntoView({ block: 'center' });
      return;
    }
    if ((x = t.closest('[data-f]'))) {
      var f = x.getAttribute('data-f');
      if (f.charAt(0) === 'd') { var v = x.getAttribute('data-v'); if (F[f] === v) delete F[f]; else F[f] = v; }
      else { var g = x.getAttribute('data-g'), p = x.getAttribute('data-p'), nv = g != null ? { t: 'g', v: g } : { t: 'p', v: p }; if (F[f] && F[f].t === nv.t && F[f].v === nv.v) delete F[f]; else F[f] = nv; }
      pag = pagC = 0; return pinta();
    }
    if ((x = t.closest('tr[data-n]')) && window.parent !== window) { try { window.parent.postMessage({ tablero: D.id || '', n: +x.getAttribute('data-n') }, '*'); } catch (e2) {} }
  });
  app.addEventListener('change', function (ev) {
    var t = ev.target;
    if (t.id === 'soloCap') { soloCap = t.checked; pag = pagC = 0; pinta(); }
    if (t.getAttribute('data-tope')) { tope[t.getAttribute('data-tope')] = +t.value; pinta(); }
  });
  app.addEventListener('input', function (ev) {
    if (ev.target.id !== 'q') return;
    clearTimeout(tq);
    tq = setTimeout(function () { var v = ev.target.value.trim(); if (v) F.q = v; else delete F.q; pag = pagC = 0; pinta(); }, 300);
  });
  app.addEventListener('keydown', function (ev) { if (ev.key === 'Enter' && ev.target.id === 'no') { var b = document.getElementById('noMas'); if (b) b.click(); } });
  window.TAB = { F: function () { return F; }, vis: vis, pinta: pinta, NO: function () { return NO; } };
  pinta();
}

const TAB_CSS = 'body{font:14px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#17222C;background:#F3F5F7;margin:0}main{max-width:1320px;margin:0 auto;padding:24px 20px 60px}' +
  'header{background:#14202B;color:#fff;padding:20px 24px;border-radius:10px}header h1{margin:0 0 6px;font-size:23px}header p{margin:2px 0;color:#C5D0DA;font-size:13px}' +
  'h2{font-size:17px;margin:26px 0 10px}h2 small,h3 small{font-weight:400;color:#5A6B7A;font-size:12.5px}h3{font-size:13.5px;margin:0 0 8px;color:#3A4A59}' +
  '.kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px;margin-top:14px}.kpi{background:#fff;border:1px solid #DCE2E8;border-radius:8px;padding:10px 14px}.kpi b{display:block;font-size:25px}.kpi b small{font-size:12px;color:#5A6B7A;font-weight:400}' +
  '.kpi span{color:#5A6B7A;font-size:12.5px}.kpi.clic{cursor:pointer}.kpi.clic:hover{border-color:#8FA2B6}.kpi.sel{border-color:#136F86;box-shadow:0 0 0 2px #C2E4EC}' +
  '.filtros{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:14px 0 4px;position:sticky;top:0;background:#F3F5F7;padding:8px 0;z-index:5}#q{font:inherit;padding:6px 10px;border:1px solid #C5D0DA;border-radius:6px;width:min(320px,100%)}' +
  '.chip{background:#E6F4F7;border:1px solid #97D0DD;color:#0F5567;border-radius:12px;padding:2px 9px;cursor:pointer;font-size:12.5px}.mas{color:#136F86;cursor:pointer;font-size:12.5px;text-decoration:underline}' +
  '.card{background:#fff;border:1px solid #DCE2E8;border-radius:8px;padding:12px 14px;min-width:0;margin-top:12px}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(380px,1fr));gap:12px}.grid .card{margin-top:0}' +
  '.nota{color:#5A6B7A;font-size:12.5px;margin:4px 0}.scroll{overflow:auto}.sel select{font:inherit}label.sel{font-weight:400;font-size:12.5px;color:#5A6B7A;margin-left:10px}' +
  '.mat{border-collapse:separate;border-spacing:3px}.mat th{font-size:12.5px;padding:3px 8px;color:#3A4A59}.mat th.cab{cursor:pointer}.mat th.cab:hover,.mat th.sel{color:#136F86;text-decoration:underline}' +
  '.mat td{min-width:62px;height:40px;text-align:center;border-radius:6px;font-variant-numeric:tabular-nums;cursor:pointer}.mat td small{display:block;font-size:10.5px;opacity:.85}.mat td.cero{background:#F1F3F5;color:#B5BEC7;cursor:default}.mat td.vac{cursor:default}.mat td.tot{color:#3A4A59;font-weight:600;cursor:default}' +
  '.mat td.sel,.matt td.sel{outline:3px solid #14202B;outline-offset:-1px}' +
  '.matt{border-collapse:separate;border-spacing:1px}.matt th{font-size:11px;font-weight:400;color:#3A4A59;padding:1px 3px;white-space:nowrap}.matt th.grp{font-weight:700;background:#E7ECF0;border-radius:4px;text-align:center;padding:2px 6px;cursor:pointer}' +
  '.matt th.vt{vertical-align:bottom}.matt th.vt span{display:inline-block;writing-mode:vertical-rl;transform:rotate(180deg);max-height:150px;overflow:hidden;text-overflow:ellipsis}.matt th.tn{text-align:right;max-width:260px;overflow:hidden;text-overflow:ellipsis}' +
  '.matt td{min-width:28px;height:22px;text-align:center;font-size:10.5px;border-radius:3px;font-variant-numeric:tabular-nums;cursor:pointer}.matt td.cero{background:#F1F3F5;cursor:default}.matt td.vac{cursor:default}.matt .sep{border-left:6px solid transparent}.matt tr.sepf>*{border-top:6px solid transparent}' +
  '.bar{display:grid;grid-template-columns:minmax(90px,44%) 1fr 56px;gap:8px;align-items:center;padding:2px 0;font-size:12.5px;cursor:pointer;border-radius:4px}.bar:hover{background:#F1F3F5}.bar .et{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
  '.bar .pista{display:flex;height:12px}.bar .pista i{display:block;height:100%}.bar .pista i+i{margin-left:2px}.bar .pista i:last-child{border-radius:0 4px 4px 0}.bar .vl{text-align:right;font-variant-numeric:tabular-nums;color:#3A4A59}' +
  '.bar.sel .et{font-weight:700;color:#0F5567}.aten .bar:not(.sel){opacity:.45}.ley{font-size:12px;color:#5A6B7A;margin:14px 0 6px}.ley i{display:inline-block;width:10px;height:10px;border-radius:2px;margin:0 4px 0 10px;vertical-align:-1px}.ley i:first-child{margin-left:0}' +
  '.extra h5{font-size:13.5px;margin:10px 0 4px}.extra ul{margin:2px 0 6px 20px;padding:0}.extra p{margin:4px 0}' +
  'table.lst{width:100%;border-collapse:collapse;font-size:12.5px;background:#fff}table.lst th{background:#E7ECF0;text-align:left;padding:6px 8px}table.lst td{padding:5px 8px;border-bottom:1px solid #E3E8ED;vertical-align:top}' +
  'table.lst .sub{color:#5A6B7A;font-size:11.5px}table.lst .num{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}table.lst tbody tr:hover td{background:#F7F9FA}' +
  '.pags{margin:8px 0;font-size:12.5px;color:#5A6B7A;text-align:right}.pags button{font:inherit;padding:3px 10px;border:1px solid #C5D0DA;border-radius:6px;background:#fff;cursor:pointer}.pags button:disabled{opacity:.4;cursor:default}' +
  '.caps{display:grid;grid-template-columns:repeat(auto-fit,minmax(400px,1fr));gap:12px}.cap{background:#fff;border:1px solid #DCE2E8;border-radius:8px;padding:10px;break-inside:avoid}.cap img{width:100%;aspect-ratio:5/3;border-radius:4px;display:block;background:#EEF1F4}' +
  '.cap h4{margin:0 0 4px;font-size:13px}.cap p{margin:1px 0;font-size:12px}.cap .ra{color:#B5322B;font-weight:600}.cap .ve{color:#23803A;font-weight:600}' +
  '.quita{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:6px 0}#no{font:inherit;padding:6px 10px;border:1px solid #C5D0DA;border-radius:6px;flex:1;min-width:140px}#noMas{font:inherit;padding:6px 10px;border:1px solid #C5D0DA;border-radius:6px;background:#fff;cursor:pointer}#noMas:hover{background:#EEF2F6}' +
  '@media print{body{background:#fff}.filtros{position:static}#q,#no,#noMas,.pags,.mas{display:none}.card,.cap,.kpi{break-inside:avoid}}';

function tabEsc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
/** Un texto dentro de <script>: sin poder cerrarlo. Pura. */
function tabJson(x) { return JSON.stringify(x).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029'); }

/**
 * Arma las filas con diccionario: campos de texto -> indice; los de `num`, tal cual. filasObj: [[v0, v1, ...]]. Pura.
 */
function tabCompacta(filasObj, num) {
  const dic = [], idx = new Map(), esNum = new Set(num || []);
  const d = (s) => { s = String(s == null ? '' : s); let i = idx.get(s); if (i === undefined) { i = dic.length; dic.push(s); idx.set(s, i); } return i; };
  return { dic, filas: filasObj.map(r => r.map((v, f) => esNum.has(f) ? v : d(v))) };
}

/** EL HTML, en trozos (uno por captura). caps: [{ n, img }]. Pura. */
function tabHtmlTrozos(DATOS, caps) {
  const T = [];
  T.push('<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + tabEsc(DATOS.titulo) + '</title><style>' + TAB_CSS + '</style></head><body><main>' +
    '<header><h1>' + tabEsc(DATOS.titulo) + '</h1>' + (DATOS.lineas || []).filter(Boolean).map(l => '<p>' + tabEsc(l) + '</p>').join('') + '</header><div id="app"><p class="nota">Cargando…</p></div></main>' +
    '<script>window.DATA=' + tabJson(DATOS) + ';window.C={};</' + 'script>');
  for (const c of caps || []) if (c && c.img && /^data:image\/[a-z]+;base64,[A-Za-z0-9+/=]+$/.test(c.img)) T.push('<script>C[' + (+c.n) + ']="' + c.img + '";</' + 'script>');
  T.push('<script>(' + tabCliente.toString() + ')();</' + 'script></body></html>');
  return T;
}
function tabHtml(DATOS, caps) { return tabHtmlTrozos(DATOS, caps).join(''); }

if (typeof window !== 'undefined') window.tabTablero = { tabHtml, tabHtmlTrozos, tabCompacta, tabCliente };
