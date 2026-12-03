/*
 * TABLAS DE PLANIFICACION (v1.477; al dia con el CDE v0.36.24 en la v1.479). El modulo del CDE (public/js/visor-tablas.js), traido al visor con todas sus funciones.
 *
 * Una tabla agrupa los elementos del modelo por parametros (en niveles, como un arbol: WBS › partida › …), con pestanas por un parametro
 * (p. ej. el modulo o el nivel) y cantidades sumadas (volumen, area, longitud…). La RECETA de cada tabla se guarda en el proyecto para todo
 * el equipo (/api/tablas-plan): no hay que armarla cada vez; al abrirla se calcula sobre el indice del visor (tablas-plan-calculo.js).
 * Clic en una fila aisla sus elementos en el modelo. Los parametros se guardan POR NOMBRE: la misma tabla sirve en cualquier modelo del proyecto.
 *
 * Lo que cambia respecto del CDE: alla el calculo lo hace el servidor y la tabla va acoplada junto al menu; aqui el calculo va en el
 * navegador (el indice del visor vive ahi) y la tabla va en una ventana que se mueve y se agranda, como las demas del visor.
 * El resto de este archivo es el del CDE; `V` (abajo, en tpV) le da al modulo el indice, el visor y el servidor de este visor.
 */
function tpMonta(V) {
  const { esc, api, num, panel, PID, DIMS } = V;
  const $ = (id) => document.getElementById(id);
  const T = { tablas: null, puede: false, params: null, vidParams: '', sec: null, vidSec: '' };
  const descarga = (nombre, contenido, tipo) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([contenido], { type: tipo || 'text/csv;charset=utf-8' })); a.download = nombre; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); };
  const csvDe = (filas) => '﻿' + filas.map(f => f.map(c => '"' + String(c == null ? '' : c).replace(/"/g, '""') + '"').join(';')).join('\r\n');
  const f2 = (n) => (Math.round(n * 100) / 100).toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const nombreCampo = (c) => !c ? '' : c.tipo === 'dim' ? '● ' + DIMS[c.dim] : (c.nombres && c.nombres.length > 1 ? c.nombres.join(' + ') : c.nombre);
  const corto = (c) => !c ? '' : c.tipo === 'dim' ? DIMS[c.dim] : c.nombre.replace(/^.*\/\s*/, '') + (c.nombres && c.nombres.length > 1 ? ' (+' + (c.nombres.length - 1) + ')' : '');
  /* v0.36.24 · REPETIDOS: una pestaña o un nivel junta hasta 6 parámetros que solo cambian en el número o en el grupo («ID Partida», «ID Partida 02»,
     «ID Partida N°01», «… [Datos]»). El elemento entra en la fila de CADA uno de sus valores; dos casillas con repetidos se emparejan por orden. */
  const MAXJ = 6, nombresDe = (c) => !c || c.tipo !== 'param' ? [] : (c.nombres && c.nombres.length ? c.nombres : [c.nombre]);
  const campoN = (ns) => { ns = [...new Set(ns)].slice(0, MAXJ); return ns.length > 1 ? { tipo: 'param', nombre: ns[0], nombres: ns, cada: true } : ns.length ? { tipo: 'param', nombre: ns[0] } : null; };
  const sinT = (x) => String(x == null ? '' : x).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  /** La raíz de un nombre de parámetro sin grupo, corchetes ni número final, y su número (0 si no lleva). Pura. */
  const raizRep = (nombre) => { let x = String(nombre == null ? '' : nombre); const i = x.lastIndexOf(' / '); if (i >= 0) x = x.slice(i + 3); x = x.replace(/\s*\[[^\]]*\]\s*$/, '');
    const m = /^(.*?)(?:[\s_\-.#]*n\s*[°º.]\s*|[\s_\-.#]*)(\d{1,3})\s*$/i.exec(x), conN = !!(m && m[1].trim()); return { b: sinT(conN ? m[1] : x).replace(/[\s_\-.#]+/g, ' ').trim(), n: conN ? +m[2] : 0 }; };
  /** Los repetidos de un parámetro en la lista P (él incluido), por número (sin número primero), hasta 6; fuera: los que no cupieron. Pura. */
  const repetidosDe = (P, nombre) => { const r0 = raizRep(nombre); if (!r0.b) return { ns: [nombre], fuera: [] }; const est = (n) => /n\s*[°º.]\s*\d{1,3}\s*(\[[^\]]*\])?\s*$/i.test(n) ? 1 : 0,   /* primero la forma más común («ID Partida», «… 02»…) y después la otra («… N°01»…): así el 2.º de cada casilla suele ser el 02 */
      ord = (a, b) => { const x = raizRep(a), y = raizRep(b); return est(a) - est(b) || (x.n || 1) - (y.n || 1) || (x.n ? 1 : 0) - (y.n ? 1 : 0) || a.localeCompare(b, 'es', { numeric: true }); };
    let L = [...new Set(P.map(p => p.nombre).filter(n => raizRep(n).b === r0.b).concat([nombre]))].sort(ord), fuera = L.slice(MAXJ); L = L.slice(0, MAXJ);
    if (fuera.includes(nombre)) { fuera = fuera.filter(n => n !== nombre).concat([L.pop()]).sort(ord); L = L.concat([nombre]).sort(ord); } return { ns: L, fuera }; };
  const mismo = (a, b) => !!a && !!b && a.tipo === b.tipo && (a.tipo === 'dim' ? a.dim === b.dim : a.nombre === b.nombre);

  const pesDe = (t) => Array.isArray(t.pestanas) ? t.pestanas : (t.pestanas ? [t.pestanas] : []);   /* las tablas guardadas antes traían un solo campo */
  async function cargaTablas() { const d = await api('/api/proyectos/' + PID + '/tablas-planificacion'); T.tablas = (d.tablas || []).map(t => Object.assign(t, { pestanas: pesDe(t) })); T.puede = !!d.puedeGuardar; return T.tablas; }
  async function guardaTablas() { const d = await api('/api/proyectos/' + PID + '/tablas-planificacion', { method: 'PUT', json: { tablas: T.tablas } }); T.tablas = d.tablas.map(t => Object.assign(t, { pestanas: pesDe(t) })); }
  async function parametros() { if (T.params && T.vidParams === V.VID) return T.params; const P = await api('/api/modelos/' + PID + '/' + V.VID + '/parametros'); T.params = (Array.isArray(P) ? P : (P.parametros || [])).filter(p => !/^●/.test(p.nombre)); T.vidParams = V.VID; return T.params; }

  // ---------- las tres vistas (tablas guardadas, editor y tabla) ocupan la misma ventana: una reemplaza a la otra ----------
  const VARIOS = '\u0003', AUTOMATICA = () => ({ id: '', nombre: 'Tabla automática', nota: '', pestanas: [], grupos: [{ tipo: 'dim', dim: 'cat' }, { tipo: 'dim', dim: 'fam' }, { tipo: 'dim', dim: 'tip' }], cantidades: [], __auto: true });
  let VISTA = '';
  const limpiaCab = () => { const x = document.getElementById('tpCab'); if (x) x.remove(); };
  function acopla(vista, titulo, html) {
    limpiaCab();
    const c = panel(titulo, '<div class="tpacople" data-vista="' + vista + '">' + html + '</div>'); VISTA = vista; if (V.alVista) V.alVista(vista);
    return c.querySelector('.tpacople');
  }

  // ---------- el panel: las tablas guardadas ----------
  V.MODULOS.tablas = async () => {
    const c = acopla('lista', 'Tablas de planificación', '<p class="pista">Agrupa los elementos por parámetros para armar tablas de metrados. Cada tabla queda <b>guardada en el proyecto</b>, para todo el equipo y para cualquier modelo.</p><div class="filab"><button class="primario" id="tpNueva">+ Nueva tabla</button><button id="tpAuto" title="Sin elegir nada: todos los elementos por categoría, familia y tipo, con las columnas automáticas">Tabla automática</button></div><div id="tpLista" class="pista">Cargando…</div>');
    try { await cargaTablas(); } catch (e) { c.querySelector('#tpLista').textContent = e.message; return; }
    c.querySelector('#tpNueva').disabled = !T.puede; if (!T.puede) c.querySelector('#tpNueva').title = 'Tu nivel de acceso permite abrir las tablas, no crearlas';
    c.querySelector('#tpNueva').onclick = () => edita(null);
    c.querySelector('#tpAuto').onclick = () => abre(AUTOMATICA(), { desde: 'lista' });
    pintaLista();
  };
  function pintaLista() {
    const l = $('tpLista'); if (!l) return;
    l.innerHTML = T.tablas.map(t => '<div class="filtro"><div class="ft"><b title="' + esc(t.nombre) + '" style="cursor:pointer" data-abre="' + t.id + '">' + esc(t.nombre) + '</b>' + (T.puede ? '<button data-ed="' + t.id + '" title="Editar la tabla">✎</button><button data-dup="' + t.id + '" title="Duplicar">⧉</button><button data-bor="' + t.id + '" title="Borrar">✕</button>' : '') + '</div>' +
      '<div class="pista">' + (t.pestanas.length ? 'Pestañas: ' + esc(t.pestanas.map(corto).join(' + ')) + ' · ' : '') + esc(t.grupos.map(corto).join(' › ')) + (t.cantidades.length ? ' · suma ' + esc(t.cantidades.map(q => q.etiqueta || corto(q.campo)).join(', ')) : '') + '</div><div class="filab" style="margin-top:4px"><button class="primario" data-abre="' + t.id + '">Abrir</button></div></div>').join('') ||
      '<p class="pista">Aún no hay tablas. Pulsa <b>+ Nueva tabla</b>: eliges los parámetros que agrupan (por ejemplo WBS › partida), las cantidades que se suman y, si quieres, un parámetro para las pestañas (módulo, nivel…).</p>';
    const de = (id) => T.tablas.find(x => x.id === id);
    l.querySelectorAll('[data-abre]').forEach(b => b.onclick = () => abre(de(b.dataset.abre)));
    l.querySelectorAll('[data-ed]').forEach(b => b.onclick = () => edita(de(b.dataset.ed)));
    l.querySelectorAll('[data-dup]').forEach(b => b.onclick = async () => { const t = de(b.dataset.dup); T.tablas.push(Object.assign(JSON.parse(JSON.stringify(t)), { id: '', nombre: t.nombre + ' (copia)' })); try { await guardaTablas(); } catch (e) { alert(e.message); } pintaLista(); });
    l.querySelectorAll('[data-bor]').forEach(b => b.onclick = async () => { const t = de(b.dataset.bor); if (!confirm('¿Borrar la tabla «' + t.nombre + '»? Se borra para todo el equipo.')) return; T.tablas = T.tablas.filter(x => x !== t); try { await guardaTablas(); } catch (e) { alert(e.message); } pintaLista(); });
  }

  /* el selector de parámetros (lo usan el editor y, desde v0.34.3, «+ Columna o nivel» de la tabla) */
  function eligeParam(P, ancla, alElegir, soloParam) {
      const d = document.createElement('div'); d.className = 'selparam'; const r = ancla.getBoundingClientRect(); d.style.left = Math.min(r.left, innerWidth - 340) + 'px'; d.style.top = Math.min(r.bottom + 4, innerHeight - 390) + 'px'; d.style.zIndex = 200;
      d.innerHTML = '<input placeholder="Buscar parámetro…"><div class="lista"></div>'; document.body.appendChild(d);
      const cierra = () => { d.remove(); document.removeEventListener('mousedown', fuera); }, fuera = (e) => { if (!d.contains(e.target)) cierra(); };
      const pinta = (q) => {
        q = (q || '').toLowerCase(); let h = '';
        if (!soloParam) { const norm = Object.entries(DIMS).filter(([k, n]) => !q || n.toLowerCase().includes(q)); if (norm.length) h += '<div class="g">Normalizado</div>' + norm.map(([k, n]) => '<div class="o" data-dim="' + k + '">● ' + n + '</div>').join(''); }
        const grupos = new Map(); for (const p of P) { if (q && !p.nombre.toLowerCase().includes(q)) continue; const i = p.nombre.indexOf(' / '), mg = /\[([^\]]+)\]\s*$/.exec(p.nombre), g = i > 0 ? p.nombre.slice(0, i) : mg ? mg[1] : 'Otros'; if (!grupos.has(g)) grupos.set(g, []); grupos.get(g).push(p); }
        let n = 0; for (const [g, ps] of [...grupos.entries()].sort((a, b) => a[0].localeCompare(b[0], 'es'))) { if (n > 600) break; h += '<div class="g">' + esc(g) + '</div>' + ps.slice(0, 200).map(p => '<div class="o" data-p="' + esc(p.nombre) + '" title="' + esc(p.nombre) + '">' + esc(p.nombre.slice(p.nombre.indexOf(' / ') > 0 ? p.nombre.indexOf(' / ') + 3 : 0)) + '</div>').join(''); n += ps.length; }
        d.querySelector('.lista').innerHTML = h || '<div class="o pista">Nada coincide.</div>';
        d.querySelectorAll('.o[data-dim]').forEach(o => o.onclick = () => { cierra(); alElegir({ tipo: 'dim', dim: o.dataset.dim }); });
        d.querySelectorAll('.o[data-p]').forEach(o => o.onclick = () => { cierra(); alElegir({ tipo: 'param', nombre: o.dataset.p }); });
      };
      setTimeout(() => document.addEventListener('mousedown', fuera), 0); d.querySelector('input').oninput = (e) => pinta(e.target.value); pinta(''); d.querySelector('input').focus();
    }

  // ---------- el editor de una tabla ----------
  async function edita(t0, crudo) {
    if (!V.EL) { alert('Abre un modelo: los parámetros se eligen de su índice.'); return; }
    let P; try { P = await parametros(); } catch (e) { alert(e.message); return; }
    const t = crudo && t0 ? t0 : t0 ? JSON.parse(JSON.stringify(t0)) : { id: '', nombre: '', nota: '', pestanas: [], grupos: [], cantidades: [] }; t.pestanas = pesDe(t);   /* crudo: se vuelve de una prueba con el borrador tal como quedó */
    const w = acopla('editor', t.id ? 'Editar tabla' : 'Nueva tabla de planificación', '<div class="tped"><div class="filab" style="margin:0 0 4px"><button id="teVolver" title="Vuelve a las tablas guardadas">← Tablas guardadas</button></div><label>Nombre de la tabla</label><input id="teNom" value="' + esc(t.nombre) + '" placeholder="Metrado por módulo y partida">' +
      '<p class="pista tprep">Los parámetros <b>repetidos</b> («ID Partida», «ID Partida 02», «ID Partida N°01»…) se juntan solos en una misma pestaña o nivel, hasta ' + MAXJ + ': el elemento sale en cada uno de sus valores (con dos partidas cuenta en las dos; en los subtotales y el total, una vez). Con <b>＋ Otro</b> juntas otro a mano, con <b>×</b> lo quitas y con <b>‹</b> lo adelantas: si dos casillas juntan repetidos, se emparejan por orden (el 1.º con el 1.º).</p>' +
      '<label>Pestañas por <span class="pista">(opcional, hasta 8 parámetros: cada uno es una fila de pestañas, p. ej. módulo, especialidad, partida…)</span></label><div id="tePes"></div><div class="filab"><button id="teMasP">+ Añadir parámetro de pestañas</button></div>' +
      '<label>Niveles de agrupación <span class="pista">(en orden: el primero es el más general)</span></label><div id="teGru"></div><div class="filab"><button id="teMasG">+ Añadir nivel</button></div>' +
      '<label>Columnas <span class="pista">(parámetros que no agrupan: los numéricos se suman —volumen, área, longitud…— y los de texto se muestran; el recuento de elementos sale siempre)</span></label><div id="teCan"></div><div class="filab"><button id="teMasC">+ Añadir columna</button></div>' +
      '<div class="filab" style="margin-top:12px"><button class="primario" id="teOk">Guardar tabla</button><button id="teProbar">Probar sin guardar</button><button id="teAuto" title="Sin elegir parámetros ni niveles: todos los elementos por categoría, familia y tipo, con las columnas automáticas">Tablas automáticas</button></div><div class="pista" id="teMsg" style="margin-top:6px"></div></div>');
    w.querySelector('#teVolver').onclick = () => V.MODULOS.tablas();
    const elige = (ancla, alElegir, soloParam) => eligeParam(P, ancla, alElegir, soloParam);
    const ficha = (c) => '<span class="tpcampo" title="' + esc(nombreCampo(c)) + '">' + esc(nombreCampo(c)) + '</span>';
    /* v0.36.24 · la casilla de una pestaña o un nivel: sus parámetros (repetidos juntos) con ‹ y ×, y ＋ Otro para juntar uno más */
    const fichaJ = (c, sec, i) => { const ns = nombresDe(c); if (ns.length < 2) return ficha(c) + (c && c.tipo === 'param' ? '<button class="tpotro" data-otro="' + sec + '.' + i + '" title="Juntar otro parámetro repetido en esta casilla (hasta ' + MAXJ + ')">＋ Otro</button>' : '');
      return '<span class="tpcampo tpjunta" title="' + esc(ns.length + ' parámetros juntos: el elemento sale en cada uno de sus valores\n' + ns.join('\n')) + '">' + ns.map((n, k) => '<span class="tpchip"><span>' + esc(n.replace(/^.*\/\s*/, '')) + '</span>' + (k ? '<button data-izq="' + sec + '.' + i + '.' + k + '" title="Adelantar (el orden empareja las casillas con repetidos)">‹</button>' : '') + '<button data-q1="' + sec + '.' + i + '.' + k + '" title="Quitar «' + esc(n) + '» de la casilla">×</button></span>').join('') + '</span>' +
        (ns.length < MAXJ ? '<button class="tpotro" data-otro="' + sec + '.' + i + '" title="Juntar otro parámetro repetido en esta casilla (hasta ' + MAXJ + ')">＋ Otro</button>' : ''); };
    const lista = (sec) => sec === 'p' ? t.pestanas : t.grupos;
    /** Al elegir un parámetro para una pestaña o un nivel entran solos sus repetidos; el aviso dice cuáles y deja usar solo el elegido. */
    const conRep = (c, sec, i) => { if (!c || c.tipo !== 'param') return c; const r = repetidosDe(P, c.nombre); if (r.ns.length < 2) return c; const m = w.querySelector('#teMsg');
      m.innerHTML = 'Se juntaron ' + r.ns.length + ' parámetros repetidos: ' + esc(r.ns.map(n => n.replace(/^.*\/\s*/, '')).join(', ')) + '. El elemento sale en cada uno de sus valores.' + (r.fuera.length ? ' Caben ' + MAXJ + ': quedó fuera ' + esc(r.fuera.map(n => '«' + n.replace(/^.*\/\s*/, '') + '»').join(', ')) + '.' : '') + ' <button data-solo="' + sec + '.' + i + '">Usar solo «' + esc(c.nombre.replace(/^.*\/\s*/, '')) + '»</button>';
      const b = m.querySelector('[data-solo]'); b.onclick = () => { const L = lista(sec); if (L[i]) L[i] = { tipo: 'param', nombre: c.nombre }; m.textContent = ''; pinta(); };
      return campoN(r.ns); };
    const pinta = () => {
      w.querySelector('#tePes').innerHTML = t.pestanas.map((c, i) => '<div class="tpfila"><i>' + (i + 1) + '</i>' + fichaJ(c, 'p', i) + '<button data-psube="' + i + '" title="Subir"' + (i ? '' : ' disabled') + '>↑</button><button data-qp="' + i + '" title="Quitar">✕</button></div>').join('') || '<div class="pista">Sin pestañas: la tabla sale en una sola hoja.</div>';
      w.querySelector('#teGru').innerHTML = t.grupos.map((c, i) => '<div class="tpfila"><i>' + (i + 1) + '</i>' + fichaJ(c, 'g', i) + '<button data-sube="' + i + '" title="Subir"' + (i ? '' : ' disabled') + '>↑</button><button data-baja="' + i + '" title="Bajar"' + (i < t.grupos.length - 1 ? '' : ' disabled') + '>↓</button><button data-qg="' + i + '" title="Quitar">✕</button></div>').join('') || '<div class="pista">Añade al menos un nivel.</div>';
      w.querySelector('#teCan').innerHTML = t.cantidades.map((c, i) => '<div class="tpfila">' + ficha(c.campo) + '<input data-et="' + i + '" value="' + esc(c.etiqueta || '') + '" placeholder="Título de la columna" style="max-width:170px"><button data-qc="' + i + '" title="Quitar">✕</button></div>').join('') || '<div class="pista">Sin columnas propias: salen las automáticas (ID, Familia, Tipo, Área, Perímetro, Volumen, Longitud y Diámetro).</div>';
      w.querySelectorAll('[data-qp]').forEach(b => b.onclick = () => { t.pestanas.splice(+b.dataset.qp, 1); pinta(); });
      w.querySelectorAll('[data-psube]').forEach(b => b.onclick = () => { const i = +b.dataset.psube; [t.pestanas[i - 1], t.pestanas[i]] = [t.pestanas[i], t.pestanas[i - 1]]; pinta(); });
      w.querySelectorAll('[data-sube]').forEach(b => b.onclick = () => { const i = +b.dataset.sube; [t.grupos[i - 1], t.grupos[i]] = [t.grupos[i], t.grupos[i - 1]]; pinta(); });
      w.querySelectorAll('[data-baja]').forEach(b => b.onclick = () => { const i = +b.dataset.baja; [t.grupos[i + 1], t.grupos[i]] = [t.grupos[i], t.grupos[i + 1]]; pinta(); });
      w.querySelectorAll('[data-qg]').forEach(b => b.onclick = () => { t.grupos.splice(+b.dataset.qg, 1); pinta(); });
      w.querySelectorAll('[data-qc]').forEach(b => b.onclick = () => { t.cantidades.splice(+b.dataset.qc, 1); pinta(); });
      w.querySelectorAll('[data-et]').forEach(i => i.oninput = () => { t.cantidades[+i.dataset.et].etiqueta = i.value; });
      const lugar = (v) => { const x = String(v).split('.'); return { L: lista(x[0]), i: +x[1], k: +x[2] }; };
      w.querySelectorAll('[data-q1]').forEach(b => b.onclick = () => { const x = lugar(b.dataset.q1), ns = nombresDe(x.L[x.i]).filter((n, k) => k !== x.k); x.L[x.i] = campoN(ns); pinta(); });
      w.querySelectorAll('[data-izq]').forEach(b => b.onclick = () => { const x = lugar(b.dataset.izq), ns = nombresDe(x.L[x.i]).slice(); [ns[x.k - 1], ns[x.k]] = [ns[x.k], ns[x.k - 1]]; x.L[x.i] = campoN(ns); pinta(); });
      w.querySelectorAll('[data-otro]').forEach(b => b.onclick = (e) => { const x = lugar(b.dataset.otro); elige(e.currentTarget, (c) => { const ns = nombresDe(x.L[x.i]); if (!c || c.tipo !== 'param' || ns.includes(c.nombre)) return; if (ns.length >= MAXJ) return alert('Caben ' + MAXJ + ' parámetros por casilla.'); x.L[x.i] = campoN(ns.concat([c.nombre])); pinta(); }, true); });
    };
    const yaEsta = (L, c) => L.some(g => mismo(g, c) || (c.tipo === 'param' && nombresDe(g).includes(c.nombre)));
    w.querySelector('#teMasP').onclick = (e) => { if (t.pestanas.length >= 8) return alert('Hasta 8 parámetros de pestañas.'); elige(e.currentTarget, (c) => { if (!yaEsta(t.pestanas, c)) t.pestanas.push(conRep(c, 'p', t.pestanas.length)); pinta(); }); };
    w.querySelector('#teMasG').onclick = (e) => { if (t.grupos.length >= 8) return alert('Hasta 8 niveles.'); elige(e.currentTarget, (c) => { if (!yaEsta(t.grupos, c)) t.grupos.push(conRep(c, 'g', t.grupos.length)); pinta(); }); };
    w.querySelector('#teMasC').onclick = (e) => { if (t.cantidades.length >= 12) return alert('Hasta 12 columnas.'); elige(e.currentTarget, (c) => { t.cantidades.push({ campo: c, etiqueta: corto(c) }); pinta(); }, true); };
    const lee = () => { t.nombre = w.querySelector('#teNom').value.trim(); if (!t.grupos.length) { w.querySelector('#teMsg').textContent = 'Añade al menos un nivel de agrupación.'; return false; } return true; };
    w.querySelector('#teProbar').onclick = () => { if (lee()) abre(Object.assign({}, t, { nombre: t.nombre || 'Tabla sin guardar' }), { desde: 'editor', borrador: t }); };
    w.querySelector('#teAuto').onclick = () => { t.nombre = w.querySelector('#teNom').value.trim(); abre(AUTOMATICA(), { desde: 'editor', borrador: t }); };
    w.querySelector('#teOk').onclick = async () => {
      if (!lee()) return; if (!t.nombre) { w.querySelector('#teMsg').textContent = 'Ponle un nombre a la tabla.'; return; }
      const i = T.tablas.findIndex(x => x.id && x.id === t.id); if (i >= 0) T.tablas[i] = t; else T.tablas.push(t);
      try { await guardaTablas(); w.querySelector('#teMsg').textContent = 'Guardada para todo el equipo.'; const g = T.tablas.find(x => x.nombre === t.nombre) || t; abre(g, { desde: 'lista' }); }
      catch (e) { w.querySelector('#teMsg').textContent = e.message; }
    };
    pinta();
  }

  // ---------- la tabla ----------
  async function abre(t, o) {
    o = o || { desde: 'lista' };
    if (!t) return; if (!V.EL) { alert('Abre un modelo primero.'); return; }
    t.excluye = Array.isArray(t.excluye) ? t.excluye : [];
    const serExc = (r) => r.ks ? { ks: r.ks, etiqueta: r.etiqueta } : r.cat != null ? { cat: r.cat, etiqueta: r.etiqueta } : r.fam != null ? { fam: r.fam, etiqueta: r.etiqueta } : { e: r.e, etiqueta: r.etiqueta };
    const sinGuardar = T.puede;   /* v0.34.7: el botón existe siempre que se pueda guardar; se muestra si la tabla es nueva o cambió */
    const hayQueGuardar = () => !t.id || !!t.__cambios;   /* v0.34.3: una tabla guardada a la que se le añadió una columna o un nivel ofrece «Guardar cambios» */
    const w = acopla('tabla', t.nombre, '<div class="tpv"><div class="filab" style="margin:0 0 6px"><button id="tvVolver">' + (o.desde === 'editor' ? '← Volver a los parámetros' : '← Tablas guardadas') + '</button><input id="tvQ" placeholder="Buscar partida, código…" style="max-width:220px;min-width:150px"><button id="tvExp">Expandir todo</button><button id="tvCon">Contraer</button><button id="tvIds" title="Muestra los identificadores de los elementos de la fila elegida">IDs</button><button id="tvSin" title="Aísla los elementos que no tienen valor en alguno de los parámetros de la tabla">Sin valor</button><button id="tvTodo">Ver todo el modelo</button><span style="flex:1"></span>' + (sinGuardar ? '<button class="primario' + (hayQueGuardar() ? '' : ' oculto') + '" id="tvGuardar" title="Guarda esta tabla en el proyecto, para todo el equipo">' + (t.id ? 'Guardar cambios' : 'Guardar tabla') + '</button>' : '') + '<button id="tvCsv">CSV</button><button id="tvXls" title="La tabla en Excel, en formato institucional">Excel</button><button id="tvHtml" title="La tabla en un archivo HTML institucional que se puede manipular: filtrar por columna, abrir y cerrar niveles, ocultar columnas, editar celdas y bajar a CSV">HTML</button><button id="tvPdf" title="La tabla en PDF, en formato institucional">PDF</button><button id="tvDash" title="Tablero de esta tabla: cifras, gráficos por cada nivel y tabla; pulsar una barra filtra todo lo demás. Se abre en otra pestaña y se puede guardar o imprimir">Dashboard</button></div>' +
      '<div class="filab tpfil" id="tvFil" style="margin:0 0 6px"><span class="pista">Modelo</span><select id="tvMod" disabled><option value="">Todos</option></select><span class="pista">Categoría</span><select id="tvCat" disabled><option value="">Todas</option></select><span class="pista">Familia</span><select id="tvFam" disabled><option value="">Todas</option></select><button id="tvExcluir" title="Saca de la tabla la fila o el elemento elegido (por ejemplo los ejes): deja de contar en las sumas, en el total y en la exportación">Excluir</button><button id="tvExcluidos" class="oculto" title="Lo que se sacó de esta tabla; desde aquí se devuelve"></button><button id="tvMasCol" title="Añade un parámetro a esta tabla: como nivel de agrupación (igual que Categoría, Familia o Tipo) o como una columna más (igual que Área o Perímetro)">+ Columna o nivel</button><button id="tvOrd" class="oculto" title="Devuelve las columnas a su orden original">↺ Orden original de columnas</button></div>' +
      '<div id="tvPes"></div><div class="tpcuerpo"><table id="tvTabla" class="tptabla"></table></div><div class="pista" id="tvPie" style="margin-top:4px">⏳ Calculando la tabla sobre el modelo…</div><div id="tvIdsCaja" class="tpids oculto"></div></div>');
    /* v0.34.1 · «Sector/zona/bloque/ambiente», junto al título: los parámetros del modelo que guardan esa división; elegir uno lo pone como pestañas de la tabla */
    { const cab = document.createElement('span'); cab.id = 'tpCab'; const PES0 = pesDe(t), act = PES0.find(c => c.__sector);
      cab.innerHTML = '<button id="tvSector" title="Busca en todo el modelo los parámetros que guardan el sector, la zona, el bloque o el ambiente (por el nombre del parámetro y por sus valores) y reparte la tabla por el que elijas">Sector/zona/bloque/ambiente' + (act ? ': ' + esc(corto(act)) : '') + '</button>';
      const tit = $('tpTitulo'); if (tit && tit.parentNode) tit.parentNode.insertBefore(cab, tit.nextSibling);
      cab.querySelector('#tvSector').onclick = async (ev) => {
        const b = ev.currentTarget, r0 = b.getBoundingClientRect(), d = document.createElement('div'); d.className = 'selparam'; d.style.position = 'fixed'; d.style.left = Math.min(r0.left, innerWidth - 400) + 'px'; d.style.top = (r0.bottom + 4) + 'px'; d.style.zIndex = 200; d.style.width = '390px';
        d.innerHTML = '<div class="g">Sector / zona / bloque / ambiente</div><div class="lista"><div class="o pista">⏳ Buscando en los parámetros y en sus valores… La primera vez en un modelo grande puede tardar.</div></div>'; document.body.appendChild(d);
        const cierra = () => { d.remove(); document.removeEventListener('mousedown', fuera); }, fuera = (e) => { if (!d.contains(e.target) && e.target !== b) cierra(); }; setTimeout(() => document.addEventListener('mousedown', fuera), 0);
        let L; try { if (!T.sec || T.vidSec !== V.VID) { T.sec = (await api('/api/modelos/' + PID + '/' + V.VID + '/tabla-planificacion-sectores')).parametros || []; T.vidSec = V.VID; } L = T.sec; } catch (e) { d.querySelector('.lista').innerHTML = '<div class="o tpmal">' + esc(e.message) + '</div>'; return; }
        if (!document.body.contains(d)) return;
        d.querySelector('.lista').innerHTML = (act ? '<div class="o" data-quita="1">✕ Quitar el reparto por ' + esc(corto(act)) + '</div>' : '') + (L.map((x, i) => '<div class="o tpsec" data-i="' + i + '" title="' + esc(x.nombre) + '"><b>' + esc(x.nombre) + '</b><br><span class="pista">' + (x.pendiente ? 'se lee al elegirlo' : num(x.valores) + ' valor(es) · ' + num(x.elementos) + ' elementos') + (x.por === 'valor' ? ' · detectado por sus valores' : '') + (x.ejemplos.length ? ' · ' + esc(x.ejemplos.join(', ')) : '') + '</span></div>').join('') || '<div class="o pista">Este modelo no tiene parámetros cuyo nombre o cuyos valores digan sector, zona, bloque o ambiente.</div>');
        const reabre = (pes) => { cierra(); const t2 = Object.assign({}, t, { pestanas: pes }); if (o.borrador && !t.__auto) o.borrador.pestanas = pes.map(c => Object.assign({ tipo: c.tipo, nombre: c.nombre, dim: c.dim }, c.nombres && c.nombres.length > 1 ? { nombres: c.nombres, cada: c.cada === true } : {})); abre(t2, o); };
        d.querySelectorAll('[data-quita]').forEach(x => x.onclick = () => reabre(PES0.filter(c => !c.__sector)));
        d.querySelectorAll('.tpsec').forEach(x => x.onclick = () => { const c = { tipo: 'param', nombre: L[+x.dataset.i].nombre, __sector: true }; reabre([c].concat(PES0.filter(g => !g.__sector && !mismo(g, c))).slice(0, 8)); });
      };
    }
    /* v0.34.3 · «+ Columna o nivel»: añade un parámetro a la tabla abierta, como nivel de agrupación o como una columna más, y la vuelve a calcular */
    const conCambio = (cambia) => { const t2 = Object.assign({}, t, { grupos: t.grupos.slice(), cantidades: t.cantidades.slice() }); cambia(t2); if (t2.id) t2.__cambios = true; if (o.borrador && !t.__auto) { o.borrador.grupos = t2.grupos.slice(); o.borrador.cantidades = t2.cantidades.slice(); } abre(t2, o); };
    w.querySelector('#tvMasCol').onclick = async (ev) => {
      const b = ev.currentTarget, r0 = b.getBoundingClientRect(), d = document.createElement('div'); d.className = 'selparam'; d.style.position = 'fixed'; d.style.left = Math.min(r0.left, innerWidth - 380) + 'px'; d.style.top = (r0.bottom + 4) + 'px'; d.style.zIndex = 200; d.style.width = '370px';
      d.innerHTML = '<div class="g">¿Cómo entra el parámetro en la tabla?</div><div class="lista"><div class="o tpsec" data-como="nivel"><b>Como nivel de agrupación</b><br><span class="pista">Agrupa las filas, igual que Categoría, Familia o Tipo. Se añade debajo del último nivel.</span></div><div class="o tpsec" data-como="columna"><b>Como una columna más</b><br><span class="pista">No agrupa, igual que Área o Perímetro. Si es un número se suma; si es un texto se muestra.</span></div></div>'; document.body.appendChild(d);
      const cierra = () => { d.remove(); document.removeEventListener('mousedown', fuera); }, fuera = (e) => { if (!d.contains(e.target) && e.target !== b) cierra(); }; setTimeout(() => document.addEventListener('mousedown', fuera), 0);
      d.querySelectorAll('[data-como]').forEach(x => x.onclick = async () => { const como = x.dataset.como; cierra(); let P; try { P = await parametros(); } catch (e) { alert(e.message); return; }
        if (como === 'nivel') { if (t.grupos.length >= 8) return alert('Hasta 8 niveles.'); eligeParam(P, b, (c) => { if (t.grupos.some(g => mismo(g, c) || (c.tipo === 'param' && nombresDe(g).includes(c.nombre)))) return alert('Ese parámetro ya es un nivel de la tabla.'); conCambio(t2 => t2.grupos.push(c.tipo === 'param' ? campoN(repetidosDe(P, c.nombre).ns) : c)); }); }   /* v0.36.24: con sus repetidos (se quitan en «Volver a los parámetros») */
        else { if (t.cantidades.length >= 12) return alert('Hasta 12 columnas.'); eligeParam(P, b, (c) => { if (t.cantidades.some(q => mismo(q.campo, c))) return alert('Ese parámetro ya es una columna de la tabla.'); conCambio(t2 => t2.cantidades.push({ campo: c, etiqueta: corto(c) })); }, true); } });
    };
    const vuelve = () => { if (o.desde === 'editor' && o.borrador) edita(o.borrador, true); else V.MODULOS.tablas(); };
    w.querySelector('#tvVolver').onclick = vuelve;
    if (sinGuardar) w.querySelector('#tvGuardar').onclick = async (ev) => {
      if (t.id) { const b0 = ev.currentTarget; b0.disabled = true; try { if (!T.tablas) await cargaTablas(); const i0 = T.tablas.findIndex(x => x.id === t.id), limpia = { id: t.id, nombre: t.nombre, nota: t.nota || '', pestanas: pesDe(t), grupos: t.grupos, cantidades: t.cantidades, excluye: t.excluye.map(serExc), orden: t.orden || [] }; if (i0 >= 0) T.tablas[i0] = Object.assign({}, T.tablas[i0], limpia); else T.tablas.push(limpia); await guardaTablas(); t.__cambios = false; b0.disabled = false; b0.textContent = '✓ Guardada'; b0.classList.remove('primario'); } catch (e) { b0.disabled = false; alert(e.message); } return; }
      const b = ev.currentTarget, propuesto = /^(Tabla sin guardar|Tabla automática)$/.test(t.nombre || '') ? (t.__auto ? 'Tabla automática' : '') : t.nombre;
      const nombre = (prompt('Nombre con el que se guarda la tabla, para todo el equipo:', propuesto || '') || '').trim(); if (!nombre) return;
      b.disabled = true; try { if (!T.tablas) await cargaTablas(); const nueva = { id: '', nombre, nota: t.nota || '', pestanas: pesDe(t), grupos: t.grupos, cantidades: t.cantidades, excluye: t.excluye.map(serExc), orden: t.orden || [] }; T.tablas.push(nueva); await guardaTablas(); const g = T.tablas.find(x => x.nombre === nombre); if (g) t.id = g.id; t.nombre = nombre; if (o.borrador && !t.__auto) { o.borrador.id = t.id; o.borrador.nombre = nombre; } $('tpTitulo').textContent = nombre; b.textContent = '✓ Guardada'; b.classList.remove('primario'); b.title = 'La tabla ya está en «Tablas guardadas»'; }
      catch (e) { b.disabled = false; T.tablas = (T.tablas || []).filter(x => x.id || x.nombre !== nombre); alert(e.message); }
    };
    /* v0.33.0 · el cálculo va por pasos: el servidor devuelve un número de trabajo y aquí se pregunta cada segundo en qué fase va; la tabla
       calculada queda guardada junto al índice, así la próxima vez llega al momento */
    const pie = w.querySelector('#tvPie'), base0 = '/api/modelos/' + PID + '/' + V.VID + '/tabla-planificacion', vivo = () => document.body.contains(w);
    let R; try {
      R = await api(base0, { json: { pestanas: pesDe(t), grupos: t.grupos, cantidades: t.cantidades, porPasos: true, rehacer: !!t.__rehacer } });
      const trabajo = R && R.trabajo, t0 = Date.now(); let fallos = 0;
      while (trabajo && vivo()) {
        await new Promise(r => setTimeout(r, 1000));
        let e; try { e = await api(base0 + '/' + trabajo, { fresco: true }); fallos = 0; } catch (x) { if (x && x.status && x.status !== 502 && x.status !== 503 && x.status !== 504) throw x; if (++fallos > 20) throw x; continue; }
        if (e && e.hojas) { R = e; break; }
        const seg = Math.round((Date.now() - t0) / 1000);
        pie.textContent = '⏳ ' + (e.fase || 'Calculando la tabla sobre el modelo…') + ' · ' + seg + ' s';
      }
      if (!vivo()) return;
    } catch (e) { pie.innerHTML = '<span class="tpmal">No se pudo calcular: ' + esc(e.message) + '</span> <button id="tvReint">Reintentar</button>'; const b = w.querySelector('#tvReint'); if (b) b.onclick = () => abre(t, o); return; }
    if (!R || !Array.isArray(R.hojas)) { pie.innerHTML = '<span class="tpmal">El servidor no devolvió la tabla.</span>'; return; }
    if (!R.total) { pie.innerHTML = '<span class="tpmal">El índice de este modelo no tiene elementos: no hay nada que agrupar.</span>'; return; }
    const AU = R.auto && Array.isArray(R.auto.cols) ? R.auto : { cols: [], unidades: [], hay: [] }, NA = AU.cols.length, iDia = NA - 1;
    /* v0.36.24 · los elementos que están en varias hojas (casillas con repetidos) y sus medidas: los subtotales y el total los cuentan una sola vez */
    const DUP = new Map(); if (R.dup && Array.isArray(R.dup.e)) R.dup.e.forEach((e, i) => DUP.set(e, (R.dup.m || [])[i] || []));
    const extras = (hs) => { const c = new Map(); let r = 0; if (!DUP.size) return { r, c }; for (const h of hs) if (h.d) for (const e of h.d) { const k = (c.get(e) || 0) + 1; c.set(e, k); if (k > 1) r++; } return { r, c }; };
    const junta = (x, h) => { /* familia, tipo y medidas automáticas de un nodo, a partir de sus hojas */
      if (x.f === undefined) { x.m = h.m || ''; x.f = h.f || ''; x.tp = h.tp || ''; x.qv = (h.qv || []).slice(); } else { if (x.m !== (h.m || '')) x.m = VARIOS; if (x.f !== (h.f || '')) x.f = VARIOS; if (x.tp !== (h.tp || '')) x.tp = VARIOS; for (let j = 0; j < nq; j++) { const v = (h.qv || [])[j] || ''; if (!v) continue; if (!x.qv[j]) x.qv[j] = v; else if (x.qv[j] !== v) x.qv[j] = VARIOS; } }
      for (let j = 0; j < NA; j++) { const v = (h.a || [])[j] || 0, n = (h.an || [])[j] || 0; if (!n) continue; if (j !== iDia) { x.a[j] += v; x.an[j] += n; } else if (n < 0 || x.an[j] < 0) { x.an[j] = -1; x.a[j] = 0; } else if (x.an[j] === 0) { x.a[j] = v; x.an[j] = n; } else if (Math.abs(x.a[j] - v) > 1e-9) { x.an[j] = -1; x.a[j] = 0; } else x.an[j] += n; } };
    const nq = t.cantidades.length, PES = pesDe(t), nP = Math.min(PES.length, R.nPestanas != null ? R.nPestanas : (R.conPestanas ? 1 : 0)), conP = nP > 0;
    const ordenTxt = (a, b) => String(a).localeCompare(String(b), 'es', { numeric: true });
    // cada parámetro de pestañas es una fila; los valores de una fila dependen de lo elegido en las anteriores. TODOS = sin elegir en esa fila.
    const TODOS = '\u0002todos', S = { pes: new Array(nP).fill(TODOS), abiertos: new Set(), q: '', sel: null, ids: false, selE: 0, mod: '', cat: '', fam: '' }, EC = new Map(), TANDA = 500;   /* EC: los elementos ya pedidos de cada fila del último nivel */
    const pasa = (h, hasta) => { for (let j = 0; j < hasta; j++) if (S.pes[j] !== TODOS && h.k[j] !== S.pes[j]) return false; return true; };
    const pasaF = (h) => (!S.mod || (h.m || '') === S.mod) && (!S.cat || (h.c || '') === S.cat) && (!S.fam || (h.f || '') === S.fam);   /* v0.34.3: filtros por categoría y por familia (cada hoja es de una sola) */
    /* v0.36.4 · los valores (y sus cuentas) de cada fila de pestañas siguen a los filtros de Modelo, Categoría y Familia y a lo excluido: antes listaban siempre todo el modelo */
    const valoresFila = (j) => [...new Set(R.hojas.filter(h => pasaPes(h, j)).map(h => h.k[j]))].sort(ordenTxt);
    const MUCHAS = 14;   /* con más valores que estos, la fila de pestañas es una lista desplegable (un parámetro como la partida trae cientos) */
    // el árbol de una pestaña: nodos { k: etiqueta, ruta, n, q[], es[], hijos: Map }
    /* v0.34.2 · lo que se escribe en «Buscar» filtra también las sumas y los totales: solo cuentan las hojas con ese texto en alguno de sus niveles */
    const QT = Array.isArray(R.qTexto) ? R.qTexto : [];
    const pasaQ = (ks) => { const q = S.q.trim().toLowerCase(); return !q || ks.some(k => String(k).toLowerCase().includes(q)); };
    /* v0.34.7 · EXCLUIR: lo que el usuario saca de la tabla. Una fila se excluye por su ruta de niveles (vale en todas las pestañas: excluir «Ejes» los quita de
       todos los bloques); un elemento, por su id (a su hoja se le restan ese elemento y sus medidas). No se recalcula nada en el servidor. */
    const reglasK = () => t.excluye.filter(r => r.ks), excluida = (ks, h) => { for (const r of t.excluye) { if (r.ks) { if (r.ks.length <= ks.length && r.ks.every((k, i) => k === ks[i])) return true; } else if (r.cat != null) { if ((h.c || '') === r.cat) return true; } else if (r.fam != null) { if ((h.f || '') === r.fam) return true; } } return false; };
    const pasaPes = (h, j) => pasaF(h) && pasa(h, j) && !(t.excluye.length && excluida(h.k.slice(nP), h));
    if (conP) { const v0 = valoresFila(0); if (v0.length <= MUCHAS) S.pes[0] = v0.find(x => x) != null ? v0.find(x => x) : v0[0]; }
    let quitaDe = null, pintaFil0 = () => {};   /* hoja -> [filas de elementos excluidos]; se arma cuando cambia lo excluido */
    const armaQuita = () => { quitaDe = new Map(); const es = t.excluye.filter(r => r.e); if (!es.length) return; const porE = new Map(es.map(r => [r.e, r])); for (const h of R.hojas) for (const e of h.es) { const r = porE.get(e); if (r) { if (!quitaDe.has(h)) quitaDe.set(h, []); quitaDe.get(h).push(r); } } };
    const efectiva = (h) => { if (!quitaDe) armaQuita(); const rs = quitaDe.get(h); if (!rs) return h; const fuera = new Set(rs.map(r => r.e)), a = h.a.slice(), an = h.an.slice(), q = h.q.slice();
      for (const r of rs) { const f = r.f; if (!f) continue; for (let j = 0; j < NA; j++) if (j !== iDia && f.a[j] != null) { a[j] -= f.a[j]; an[j]--; } for (let j = 0; j < nq; j++) if (!QT[j] && f.q[j] != null) q[j] -= f.q[j]; }
      return Object.assign({}, h, { n: h.n - rs.length, a, an, q, es: h.es.filter(e => !fuera.has(e)), d: h.d ? h.d.filter(e => !fuera.has(e)) : h.d }); };
    const arbolDe = (pes) => {
      const raiz = { hijos: new Map(), n: 0, q: new Array(nq).fill(0), es: [], hojas: [], a: new Array(NA).fill(0), an: new Array(NA).fill(0) };
      for (let h of R.hojas) {
        if (!pasa(h, nP)) continue; const ks = h.k.slice(nP); if (!pasaF(h) || !pasaQ(ks)) continue; if (excluida(ks, h)) continue; h = efectiva(h); if (h.n <= 0) continue; let nodo = raiz; nodo.n += h.n; for (let j = 0; j < nq; j++) nodo.q[j] += h.q[j]; junta(raiz, h); raiz.hojas.push(h);
        ks.forEach((k, i) => { let x = nodo.hijos.get(k); if (!x) { x = { k, nivel: i, ruta: ks.slice(0, i + 1).join('\u0001'), hijos: new Map(), n: 0, q: new Array(nq).fill(0), hojas: [], a: new Array(NA).fill(0), an: new Array(NA).fill(0) }; nodo.hijos.set(k, x); } x.n += h.n; for (let j = 0; j < nq; j++) x.q[j] += h.q[j]; junta(x, h); x.hojas.push(h); nodo = x; });
      }
      if (DUP.size) { const corrige = (x) => { const { r, c } = extras(x.hojas); if (r) { x.n -= r; for (const [e, k] of c) { if (k < 2) continue; const m = DUP.get(e) || [], v = k - 1;
          for (let j = 0; j < NA; j++) if (j !== iDia && m[j] != null && x.an[j] > 0) { x.a[j] -= v * m[j]; x.an[j] -= v; } for (let j = 0; j < nq; j++) if (!QT[j] && m[NA + j] != null) x.q[j] -= v * m[NA + j]; } }
        for (const y of x.hijos.values()) corrige(y); }; corrige(raiz); }   /* v0.36.24: el elemento con varias partidas cuenta una vez en cada subtotal que las reúne y en el total */
      return raiz;
    };
    const orden = (m) => [...m.values()].sort((a, b) => String(a.k).localeCompare(String(b.k), 'es', { numeric: true }));
    const esDe = (x) => { const s = new Set(); for (const h of x.hojas) for (const e of h.es) s.add(e); return s; };
    { const faltan = t.excluye.filter(r => r.e && !r.f); if (faltan.length) { try { const r = await api(base0 + '-elementos', { json: { ids: faltan.map(x => x.e), cantidades: t.cantidades } }), m = new Map((r.filas || []).map(f => [f.e, f])); for (const x of faltan) x.f = m.get(x.e) || null; } catch (e) {} if (!vivo()) return; } }
    let A = arbolDe(), porRuta = new Map();
    const etPes = () => S.pes.map((p) => p === TODOS ? '' : (p || '(sin valor)')).filter(Boolean).join(' · ');
    /* las columnas que salen siempre: ID del elemento, familia, tipo y las cinco medidas (vacías si el elemento no las tiene) */
    const idDe = (e) => V.idDe ? V.idDe(e) : e, primerId = (x) => { for (const h of x.hojas) if (h.es.length) return idDe(h.es[0]); return ''; };
    const celId = (x) => '<td class="mono tpid"' + (x.n > 1 ? ' title="' + num(x.n) + ' elementos: elige la fila y pulsa IDs para verlos todos"' : '') + '>' + (x.n === 1 ? primerId(x) : primerId(x) + ' <span class="pista">+' + num(x.n - 1) + '</span>') + '</td>';
    const celTxt = (v) => '<td>' + (v === VARIOS ? '<span class="pista">(varios)</span>' : esc(v || '')) + '</td>';
    const celAuto = (x) => { let h = ''; for (let j = 0; j < NA; j++) h += '<td class="num">' + (x.an[j] > 0 ? f2(x.a[j]) : x.an[j] < 0 ? '<span class="pista">(varios)</span>' : '') + '</td>'; return h; };
    const TOTAL = '\u0006total';   /* v0.34.4: la fila del total también se elige: aísla todo lo que hay en la tabla en ese momento (la pestaña y los filtros elegidos) */
    const celQ = (x) => x.q.map((v, j) => QT[j] ? '<td>' + ((x.qv || [])[j] === VARIOS ? '<span class="pista">(varios)</span>' : esc((x.qv || [])[j] || '')) + '</td><td></td>' : '<td class="num">' + f2(v) + '</td><td class="pista">' + esc((R.unidades[j] || [])[0] || '') + '</td>').join('');
    const titAuto = (j) => AU.cols[j] + ((AU.unidades[j] || [])[0] ? ' (' + AU.unidades[j][0] + ')' : '');
    /* v0.34.1 · al abrir una fila del último nivel salen sus ELEMENTOS, uno por fila, con su ID y sus medidas; se piden al servidor por tandas */
    const claveE = (x) => S.pes.join('\u0002') + '\u0004' + [S.mod, S.cat, S.fam, S.q.trim().toLowerCase()].join('\u0002') + '\u0004' + x.ruta,   /* los filtros cambian qué elementos tiene una misma fila */
       idsDeFila = (x) => [...esDe(x)].sort((a, b) => a - b);
    const pideElem = async (x) => { const k = claveE(x), c = EC.get(k); if (c.cargando) return; c.cargando = true; const ids = (c.ids || (c.ids = idsDeFila(x))).slice(c.filas.length, c.filas.length + TANDA);
      try { const r = await api(base0 + '-elementos', { json: { ids, cantidades: t.cantidades } }); c.filas = c.filas.concat(r.filas || []); c.error = ''; if ((r.filas || []).length < ids.length) c.fin = true; } catch (e) { c.error = e.message; } c.cargando = false; if (vivo()) pinta(); };
    const nCols = 7 + NA + nq * 2; let VF = [];
    /* v1.480 · las columnas se ordenan a gusto (arrastrando su encabezado). Cada columna tiene una clave que no depende de su sitio; el orden elegido
       (t.orden) se guarda con la tabla y vale igual en pantalla, CSV, Excel, HTML y PDF. Una columna nueva entra al final. */
    const COLK = (() => { const ks = ['nivel', 'modelo', 'grupo', 'id', 'fam', 'tip', 'n'].concat(AU.cols.map(c => 'a:' + c)), vistos = new Map();
      t.cantidades.forEach(c => { const b = nombreCampo(c.campo), k = vistos.get(b) || 0; vistos.set(b, k + 1); const z = b + (k ? '#' + k : ''); ks.push('q:' + z, 'u:' + z); }); return ks; })();
    const permDe = (o) => { const idx = [...new Set((Array.isArray(o) ? o : []).map(k => COLK.indexOf(k)).filter(i => i >= 0))]; if (!idx.length) return null; for (let i = 0; i < COLK.length; i++) if (!idx.includes(i)) idx.push(i); return idx.every((v, i) => v === i) ? null : idx; };
    let PERM = permDe(t.orden); const ord = (a) => PERM ? PERM.map(i => a[i]) : a;
    const mueveCol = (de, a, despues) => { if (de === a) return; const L = (PERM || COLK.map((_, i) => i)).filter(i => i !== de); L.splice(L.indexOf(a) + (despues ? 1 : 0), 0, de); ponOrden(L.map(i => COLK[i])); };
    const ponOrden = (claves) => { t.orden = claves; PERM = permDe(claves); if (!PERM) t.orden = []; if (o.borrador && !t.__auto) o.borrador.orden = t.orden.slice(); if (t.id) t.__cambios = true;
      const g = w.querySelector('#tvGuardar'); if (g) { g.classList.remove('oculto'); g.classList.add('primario'); g.disabled = false; g.textContent = t.id ? 'Guardar cambios' : 'Guardar tabla'; } pinta(); };   /* VF: las filas que se ven, en orden (para exportar lo mismo) */
    const filasElem = (x) => { const k = claveE(x); let c = EC.get(k); if (!c) { c = { filas: [], cargando: false, error: '', fin: false }; EC.set(k, c); pideElem(x); } else if (c.sinPintar) { c.sinPintar = false; if (c.todas) { c.filas = c.todas.slice(0, TANDA); } else pideElem(x); }
      for (const f of c.filas) VF.push({ x, f });
      const sang = 6 + (x.nivel + 1) * 16; let h = c.filas.map(f => '<tr class="clic tpel' + (S.selE === f.e ? ' sel' : '') + '" data-e="' + f.e + '"><td class="pista">Elemento</td>' + celTxt(f.m) + '<td style="padding-left:' + sang + 'px">' + esc(f.nombre || '(sin nombre)') + '</td><td class="mono tpid">' + esc(f.id || f.e) + '</td><td>' + esc(f.f) + '</td><td>' + esc(f.tp) + '</td><td class="num">1</td>' + f.a.map(v => '<td class="num">' + (v == null ? '' : f2(v)) + '</td>').join('') + f.q.map((v, j) => QT[j] ? '<td>' + esc((f.qs || [])[j] || '') + '</td><td></td>' : '<td class="num">' + (v == null ? '' : f2(v)) + '</td><td class="pista">' + esc((R.unidades[j] || [])[0] || '') + '</td>').join('') + '</tr>').join('');
      const faltan = x.n - c.filas.length;
      if (c.error) h += '<tr><td></td><td colspan="' + (nCols - 1) + '" style="padding-left:' + sang + 'px"><span class="tpmal">' + esc(c.error) + '</span> <button data-mas="' + esc(x.ruta) + '">Reintentar</button></td></tr>';
      else if (c.cargando) h += '<tr><td></td><td colspan="' + (nCols - 1) + '" class="pista" style="padding-left:' + sang + 'px">⏳ Cargando elementos…</td></tr>';
      else if (faltan > 0 && !c.fin) h += '<tr><td></td><td colspan="' + (nCols - 1) + '" style="padding-left:' + sang + 'px"><button data-mas="' + esc(x.ruta) + '">Ver ' + num(Math.min(TANDA, faltan)) + ' más</button> <span class="pista">' + num(c.filas.length) + ' de ' + num(x.n) + ' elementos</span></td></tr>';
      return h; };
    const pinta = () => {
      const q = S.q.toLowerCase(); porRuta = new Map(); VF = []; let filas = '';
      const baja = (x) => {
        porRuta.set(x.ruta, x); VF.push({ x });
        const hoja = !x.hijos.size, ab = S.abiertos.has(x.ruta) || (!!q && !hoja);
        filas += '<tr class="clic n' + Math.min(x.nivel, 5) + (S.sel === x.ruta ? ' sel' : '') + '" data-r="' + esc(x.ruta) + '"><td class="pista">' + esc(corto(t.grupos[x.nivel])) + '</td>' + celTxt(x.m) + '<td style="padding-left:' + (6 + x.nivel * 16) + 'px"><span class="tpmas" data-t="' + esc(x.ruta) + '">' + (ab ? '−' : '+') + '</span> ' + (x.k ? esc(x.k) : '<span class="pista">(sin valor)</span>') + '</td>' + celId(x) + celTxt(x.f) + celTxt(x.tp) + '<td class="num">' + num(x.n) + '</td>' + celAuto(x) + celQ(x) + '</tr>';
        if (!hoja && ab) for (const h of orden(x.hijos)) baja(h);
        if (hoja && ab) filas += filasElem(x);
      };
      for (const x of orden(A.hijos)) baja(x);
      w.querySelector('#tvTabla').innerHTML = '<tr><th>Nivel de la tabla</th><th>Modelo</th><th>' + esc(t.grupos.map(corto).join(' › ')) + '</th><th>ID del elemento</th><th>Familia</th><th>Tipo</th><th>Elementos</th>' + AU.cols.map((c, j) => '<th' + (AU.hay[j] ? '' : ' title="Este modelo no tiene un parámetro con ese nombre"') + '>' + esc(titAuto(j)) + '</th>').join('') + t.cantidades.map((c, j) => '<th title="' + esc(nombreCampo(c.campo)) + (QT[j] ? ' · columna de texto: no se suma' : '') + '">' + esc(c.etiqueta || corto(c.campo)) + ' <span class="tpquita" data-qcol="' + j + '" title="Quitar esta columna de la tabla">✕</span></th><th>Unidad</th>').join('') + '</tr>' + filas +
        '<tr class="tptotal clic' + (S.sel === TOTAL ? ' sel' : '') + '" data-total="1" title="Clic: aísla en el modelo todo lo que suma este total"><td></td><td></td><td>Total' + (conP && etPes() ? ' · ' + esc(etPes()) : '') + ([S.mod, S.cat, S.fam, S.q.trim()].filter(Boolean).length ? ' · filtrado por ' + esc([S.mod, S.cat, S.fam, S.q.trim()].filter(Boolean).map(x => '«' + x + '»').join(' + ')) : '') + '</td><td></td><td></td><td></td><td class="num">' + num(A.n) + '</td>' + celAuto(A) + celQ(A) + '</tr>';
      { const T0 = w.querySelector('#tvTabla'), cab = T0.rows[0]; [...cab.cells].forEach((th, i) => { th.dataset.ci = i; th.draggable = true; th.classList.add('tpmueve'); th.title = (th.title ? th.title + ' · ' : '') + 'Arrastra el encabezado para mover la columna'; });
        if (PERM) for (const tr of T0.rows) { if (tr.cells.length !== nCols) continue; const cs = [...tr.cells]; for (const i of PERM) tr.appendChild(cs[i]); }
        let de = -1; const limpia = () => T0.querySelectorAll('th.tpizq, th.tpder').forEach(x => x.classList.remove('tpizq', 'tpder'));
        [...cab.cells].forEach(th => { th.ondragstart = (ev) => { de = +th.dataset.ci; try { ev.dataTransfer.effectAllowed = 'move'; ev.dataTransfer.setData('text/plain', String(de)); } catch (e) {} };
          th.ondragover = (ev) => { if (de < 0) return; ev.preventDefault(); const b = th.getBoundingClientRect(), der = ev.clientX > b.left + b.width / 2; limpia(); th.classList.add(der ? 'tpder' : 'tpizq'); };
          th.ondragleave = limpia; th.ondragend = () => { de = -1; limpia(); };
          th.ondrop = (ev) => { ev.preventDefault(); const b = th.getBoundingClientRect(), der = ev.clientX > b.left + b.width / 2, d0 = de; de = -1; limpia(); if (d0 >= 0) mueveCol(d0, +th.dataset.ci, der); }; });
        const bo = w.querySelector('#tvOrd'); if (bo) { bo.classList.toggle('oculto', !PERM); bo.onclick = () => ponOrden([]); } }
      let hp = ''; const filasPes = [];
      const cuenta = (j) => { const m = new Map(), g = new Map(); for (const h of R.hojas) if (pasaPes(h, j)) { m.set(h.k[j], (m.get(h.k[j]) || 0) + h.n); if (h.d) { if (!g.has(h.k[j])) g.set(h.k[j], []); g.get(h.k[j]).push(h); } } for (const [k, hs] of g) m.set(k, m.get(k) - extras(hs).r); return m; };
      for (let j = 0; j < nP; j++) {
        const vs = valoresFila(j); if (S.pes[j] !== TODOS && !vs.includes(S.pes[j])) S.pes[j] = TODOS; filasPes.push(vs);
        const rot = '<span class="pista tppest" title="' + esc(nombreCampo(PES[j])) + '">' + esc(corto(PES[j])) + '</span>';
        if (vs.length > MUCHAS) { const n = cuenta(j); hp += '<div class="tppes">' + rot + '<select data-fs="' + j + '" title="' + esc(corto(PES[j])) + ': ' + num(vs.length) + ' valores"><option value="-1">Todos (' + num(vs.length) + ' valores)</option>' + vs.map((p, i) => '<option value="' + i + '"' + (p === S.pes[j] ? ' selected' : '') + '>' + esc(p || '(sin valor)') + ' · ' + num(n.get(p) || 0) + '</option>').join('') + '</select></div>'; }
        else hp += '<div class="tppes">' + rot + '<button data-f="' + j + '" data-p="-1"' + (S.pes[j] === TODOS ? ' class="activa"' : '') + '>Todos</button>' + vs.map((p, i) => '<button data-f="' + j + '" data-p="' + i + '"' + (p === S.pes[j] ? ' class="activa"' : '') + ' title="' + esc(corto(PES[j]) + ': ' + (p || '(sin valor)')) + '">' + esc(p || '(sin valor)') + '</button>').join('') + '</div>';
      }
      w.querySelector('#tvPes').innerHTML = hp;
      const elige = (j, i) => { S.pes[j] = i < 0 ? TODOS : filasPes[j][i]; S.sel = null; A = arbolDe(); pinta(); };
      w.querySelectorAll('#tvPes button').forEach(b => b.onclick = () => elige(+b.dataset.f, +b.dataset.p));
      w.querySelectorAll('#tvPes select').forEach(c => c.onchange = () => elige(+c.dataset.fs, +c.value));
      w.querySelectorAll('tr[data-r]').forEach(tr => tr.onclick = (ev) => {
        const x = porRuta.get(tr.dataset.r); if (!x) return;
        if (ev.target.classList.contains('tpmas')) { if (S.abiertos.has(x.ruta)) S.abiertos.delete(x.ruta); else S.abiertos.add(x.ruta); pinta(); return; }
        S.sel = x.ruta; S.selE = 0; if (!S.abiertos.has(x.ruta)) S.abiertos.add(x.ruta);
        V.muestraSolo(esDe(x), true); pinta(); pintaIds();
      });
      const ft = w.querySelector('tr[data-total]'); if (ft) ft.onclick = () => { if (!A.n) return; S.sel = TOTAL; S.selE = 0; V.muestraSolo(esDe(A), true); pinta(); pintaIds(); };
      w.querySelectorAll('[data-qcol]').forEach(x => x.onclick = (ev) => { ev.stopPropagation(); const j = +x.dataset.qcol; conCambio(t2 => t2.cantidades.splice(j, 1)); });
      w.querySelectorAll('tr[data-e]').forEach(tr => tr.onclick = () => { S.selE = +tr.dataset.e; S.sel = null; const v = VF.find(z => z.f && z.f.e === S.selE); S.selF = v ? v.f : null; V.muestraSolo(new Set([S.selE]), true); pinta(); });
      w.querySelectorAll('button[data-mas]').forEach(b => b.onclick = (ev) => { ev.stopPropagation(); const x = porRuta.get(b.dataset.mas); if (x) { pideElem(x); pinta(); } });
      const mal = R.unidades.map((u, j) => u.length > 1 ? (t.cantidades[j].etiqueta || corto(t.cantidades[j].campo)) + ' mezcla unidades (' + u.join(', ') + ')' : '').filter(Boolean);
      w.querySelector('#tvPie').innerHTML = num(R.total) + ' elementos del modelo' + (conP ? ' · ' + num(A.n) + ' en lo elegido' : '') + (R.sinValor ? ' · <b>' + num(R.sinValor) + '</b> sin valor en algún parámetro (botón «Sin valor»)' : '') + (R.faltan.length ? ' · <span style="color:#f0b640">este modelo no tiene: ' + esc(R.faltan.map(n => n.replace(/^.*\/\s*/, '')).join(', ')) + '</span>' : '') + (mal.length ? ' · <span class="tpaviso">' + esc(mal.join('; ')) + '</span>' : '') + ' · clic en una fila aísla sus elementos; el <b>+</b> del último nivel lista cada elemento con su ID' + (R.ms != null ? ' · <span title="Se calcula en el navegador, sobre el índice del visor">calculada en ' + (R.ms < 1000 ? 'menos de 1' : String(Math.round(R.ms / 1000))) + ' s</span>' : '');
    };
    const pintaIds = () => { const c = w.querySelector('#tvIdsCaja'); c.classList.toggle('oculto', !S.ids); if (!S.ids) return; const x = S.sel === TOTAL ? Object.assign({ k: 'Total' }, A) : (S.sel != null ? porRuta.get(S.sel) : null); if (!x) { c.textContent = 'Elige una fila para ver los identificadores de sus elementos.'; return; } const es = [...esDe(x)]; c.innerHTML = '<b>' + esc(x.k || '(sin valor)') + '</b> · ' + num(es.length) + ' elemento(s): <span class="mono">' + es.slice(0, 400).map(idDe).join('; ') + (es.length > 400 ? ' …' : '') + '</span>'; };
    const todas = (x, out) => { for (const h of orden(x.hijos)) { out.push(h); todas(h, out); } return out; };
    /* la exportación lleva TODO el modelo (todas las pestañas), una fila por hoja, con sus parámetros de pestaña como columnas */
    /* v0.34.4 · la exportación sale COMO SE VE la tabla en ese momento: las mismas filas, en el mismo orden, con los filtros y las pestañas elegidas
       (lo contraído no sale; lo abierto, sí, elementos incluidos). El Excel va en formato institucional y como tabla con filtros. */
    const filtrosTxt = () => { const fs = []; for (let j = 0; j < nP; j++) if (S.pes[j] !== TODOS) fs.push(corto(PES[j]) + ' = ' + (S.pes[j] || '(sin valor)')); if (S.mod) fs.push('Modelo = ' + S.mod); if (S.cat) fs.push('Categoría = ' + S.cat); if (S.fam) fs.push('Familia = ' + S.fam); if (S.q.trim()) fs.push('Buscar = ' + S.q.trim()); return fs; };
    const colsExp = () => ord([{ t: 'Nivel de la tabla', tipo: 's', ancho: 20 }, { t: 'Modelo', tipo: 's', ancho: 30 }, { t: t.grupos.map(corto).join(' › '), tipo: 's', ancho: 46 }, { t: 'ID del elemento', tipo: 's', ancho: 16 }, { t: 'Familia', tipo: 's', ancho: 30 }, { t: 'Tipo', tipo: 's', ancho: 30 }, { t: 'Elementos', tipo: 'i', ancho: 11 }]
      .concat(AU.cols.map((c, j) => ({ t: titAuto(j), tipo: 'n', ancho: 14 })), t.cantidades.flatMap((c, j) => [{ t: c.etiqueta || corto(c.campo), tipo: QT[j] ? 's' : 'n', ancho: QT[j] ? 22 : 14 }, { t: 'Unidad', tipo: 's', ancho: 9 }])));
    const r3 = (v) => Math.round(v * 1000) / 1000, txtV = (v) => v === VARIOS ? '(varios)' : (v || '');
    const autoNodo = (x) => AU.cols.map((c, j) => x.an[j] > 0 ? r3(x.a[j]) : x.an[j] < 0 ? '(varios)' : ''), qNodo = (x) => x.q.flatMap((v, j) => QT[j] ? [txtV((x.qv || [])[j]), ''] : [r3(v), (R.unidades[j] || [])[0] || '']);
    const filaNodo = (x) => ord([corto(t.grupos[x.nivel]), txtV(x.m), '  '.repeat(x.nivel) + (x.k || '(sin valor)'), x.n === 1 ? String(primerId(x)) : primerId(x) + ' (+' + (x.n - 1) + ')', txtV(x.f), txtV(x.tp), x.n].concat(autoNodo(x), qNodo(x)));
    const filaElem = (x, f) => ord(['Elemento', f.m || '', '  '.repeat(x.nivel + 1) + (f.nombre || '(sin nombre)'), String(f.id || f.e), f.f || '', f.tp || '', 1].concat(f.a.map(v => v == null ? '' : r3(v)), f.q.flatMap((v, j) => QT[j] ? [(f.qs || [])[j] || '', ''] : [v == null ? '' : r3(v), (R.unidades[j] || [])[0] || ''])));
    const filasVista = () => VF.map(v => v.f ? filaElem(v.x, v.f) : filaNodo(v.x));
    /* v0.34.5 · para el Excel: el desglose COMPLETO de lo filtrado (todos los niveles, y los elementos ya cargados), con el nivel de cada fila y si está
       abierta en el visor: Excel lo arma como esquema, con sus + y −, abierto y cerrado igual que en pantalla */
    const TOPE_XLS = 150000, TOPE_ELEM = 50000, LOTE = 2000;
    /* v0.34.6 · el Excel llega SIEMPRE hasta el elemento, tenga la tabla los niveles que tenga: antes de armarlo se piden al servidor los elementos de todas
       las filas del último nivel que aún no se han abierto (por lotes de 2,000, varias filas en una misma petición). Quedan en c.todas, aparte de lo que pinta la tabla. */
    const hojasDe = (x, out) => { if (!x.hijos.size) { if (x.ruta != null) out.push(x); } else for (const h of orden(x.hijos)) hojasDe(h, out); return out; };
    const traeElementos = async (avisa, cual) => {
      const pend = [], dueno = new Map(); let hechos = 0;
      for (const x of hojasDe(A, [])) { if (cual && !cual(x)) continue; const k = claveE(x); let c = EC.get(k); if (!c) { c = { filas: [], cargando: false, error: '', fin: false, sinPintar: true }; EC.set(k, c); } if (!c.ids) c.ids = idsDeFila(x);
        if (c.todas && c.todas.length >= c.ids.length) continue; if (c.filas.length >= c.ids.length) { c.todas = c.filas; continue; } c.tmp = new Map(c.filas.map(f => [f.e, f])); for (const e of c.ids) if (!c.tmp.has(e)) { pend.push(e); dueno.set(e, c); } }
      for (let i = 0; i < pend.length; i += LOTE) { const r = await api(base0 + '-elementos', { json: { ids: pend.slice(i, i + LOTE), cantidades: t.cantidades } }); for (const f of (r.filas || [])) { const c = dueno.get(f.e); if (c) c.tmp.set(f.e, f); } hechos = Math.min(pend.length, i + LOTE); if (avisa) avisa(hechos, pend.length); if (!vivo()) throw new Error('Se cerró la tabla antes de terminar.'); }
      for (const c of new Set(dueno.values())) { c.todas = c.ids.map(e => c.tmp.get(e)).filter(Boolean); c.tmp = null; }
    };
    const desglose = (sinElem) => { const filas = [], niveles = [], abiertas = [], negritas = [], nodos = [], todos = [], q = S.q.trim(); let corto_ = false;
      const baja = (x) => { if (filas.length >= TOPE_XLS) { corto_ = true; return; } const hoja = !x.hijos.size, ab = S.abiertos.has(x.ruta) || (!!q && !hoja); filas.push(filaNodo(x)); niveles.push(x.nivel); abiertas.push(ab); negritas.push(x.nivel === 0); nodos.push(hoja ? x : null); todos.push(x);
        if (!hoja) { for (const h of orden(x.hijos)) baja(h); return; } if (sinElem) return;
        const c = EC.get(claveE(x)); if (c) for (const f of (c.todas || c.filas)) { if (filas.length >= TOPE_XLS) { corto_ = true; break; } filas.push(filaElem(x, f)); niveles.push(x.nivel + 1); abiertas.push(false); negritas.push(false); nodos.push(null); todos.push(null); } };
      for (const x of orden(A.hijos)) baja(x); return { filas, niveles, abiertas, negritas, nodos, todos, cortado: corto_ }; };
    const totalVista = () => ord(['', '', 'Total' + (filtrosTxt().length ? ' · ' + filtrosTxt().join(' · ') : ''), '', '', '', A.n].concat(autoNodo(A), qNodo(A)));
    { const bE = w.querySelector('#tvExcluir'), bL = w.querySelector('#tvExcluidos'), bG = w.querySelector('#tvGuardar');
      const cambio = () => { quitaDe = null; EC.clear(); S.sel = null; S.selE = 0; S.selF = null; if (o.borrador && !t.__auto) o.borrador.excluye = t.excluye; if (t.id) t.__cambios = true; if (bG) { bG.disabled = false; bG.classList.toggle('oculto', !hayQueGuardar()); bG.classList.add('primario'); bG.textContent = t.id ? 'Guardar cambios' : 'Guardar tabla'; } pintaExc(); A = arbolDe(); pinta(); pintaIds(); };
      const pintaExc = () => { const n = t.excluye.length; bL.classList.toggle('oculto', !n); bL.textContent = 'Excluidos (' + num(n) + ')'; };
      const excluyeSel = () => {
        if (S.selE && S.selF) { if (!t.excluye.some(r => r.e === S.selE)) t.excluye.push({ e: S.selE, etiqueta: (S.selF.nombre || 'Elemento') + ' · ID ' + (S.selF.id || S.selE), f: S.selF }); return cambio(); }
        const x = S.sel != null && S.sel !== TOTAL ? porRuta.get(S.sel) : null; if (!x) return alert('Elige primero en la tabla la fila o el elemento que quieres excluir (clic en la fila).');
        const ks = x.ruta.split('\u0001'); t.excluye.push({ ks, etiqueta: ks.map(k => k || '(sin valor)').join(' › ') + ' · ' + num(x.n) + ' elemento(s)' }); cambio(); V.muestraSolo(null, false);
      };
      /* v0.35.1 · «Excluir» ofrece dos caminos con su lista: por categoría o por familia (varias a la vez); la fila o el elemento elegido sigue como tercera opción */
      const flota = (ancla, ancho) => { const r0 = ancla.getBoundingClientRect(), d = document.createElement('div'); d.className = 'selparam'; d.style.position = 'fixed'; d.style.left = Math.max(8, Math.min(r0.left, innerWidth - ancho - 10)) + 'px'; d.style.top = Math.min(r0.bottom + 4, innerHeight - 440) + 'px'; d.style.zIndex = 200; d.style.width = ancho + 'px'; d.style.maxHeight = '430px'; document.body.appendChild(d);
        const cierra = () => { d.remove(); document.removeEventListener('mousedown', fuera); }, fuera = (e) => { if (!d.contains(e.target) && e.target !== ancla) cierra(); }; setTimeout(() => document.addEventListener('mousedown', fuera), 0); return { d, cierra }; };
      const listaExc = (campo) => { const esCat = campo === 'cat', ya = new Set(t.excluye.filter(r => r[campo] != null).map(r => r[campo])), m = new Map();
        for (const h of R.hojas) { if (S.mod && (h.m || '') !== S.mod) continue; if (!esCat && S.cat && (h.c || '') !== S.cat) continue; if (t.excluye.length && excluida(h.k.slice(nP), h)) continue; const k = (esCat ? h.c : h.f) || ''; if (ya.has(k)) continue; let x = m.get(k); if (!x) { x = { n: 0, cats: new Set() }; m.set(k, x); } x.n += h.n; if (!esCat) x.cats.add(h.c || ''); }
        const L0 = [...m.entries()].sort((a, b) => ordenTxt(a[0], b[0])), marc = new Set(), { d, cierra } = flota(bE, 460);
        d.innerHTML = '<div class="g">Excluir por ' + (esCat ? 'categoría' : 'familia') + (!esCat && S.cat ? ' <span class="pista">(de la categoría ' + esc(S.cat) + ')</span>' : '') + '</div><input placeholder="Buscar ' + (esCat ? 'categoría' : 'familia') + '…"><div class="lista"></div><div class="filab" style="margin:6px 8px 8px"><button class="primario" data-ok disabled>Excluir</button><button data-no>Cancelar</button><span class="pista" data-cu></span></div>';
        const pintaL = (q) => { q = (q || '').toLowerCase(); const vis = L0.filter(([k]) => !q || k.toLowerCase().includes(q)).slice(0, 600);
          d.querySelector('.lista').innerHTML = vis.map(([k, x]) => '<label class="o tpsec tpmarca"><input type="checkbox" data-k="' + esc(k) + '"' + (marc.has(k) ? ' checked' : '') + '> <b>' + esc(k || '(sin valor)') + '</b> <span class="pista">' + num(x.n) + ' elemento(s)' + (!esCat && !S.cat ? ' · ' + esc([...x.cats].slice(0, 2).join(', ')) : '') + '</span></label>').join('') || '<div class="o pista">' + (L0.length ? 'Nada coincide.' : 'No queda nada por excluir.') + '</div>';
          d.querySelectorAll('input[data-k]').forEach(c => c.onchange = () => { if (c.checked) marc.add(c.dataset.k); else marc.delete(c.dataset.k); let n = 0; for (const k of marc) n += m.get(k).n; d.querySelector('[data-ok]').disabled = !marc.size; d.querySelector('[data-cu]').textContent = marc.size ? num(marc.size) + ' elegida(s) · ' + num(n) + ' elemento(s)' : ''; }); };
        d.querySelector('input').oninput = (e) => pintaL(e.target.value); d.querySelector('[data-no]').onclick = cierra;
        d.querySelector('[data-ok]').onclick = () => { if (t.excluye.length + marc.size > 300) return alert('Hasta 300 exclusiones por tabla.'); for (const k of marc) t.excluye.push({ [campo]: k, etiqueta: (esCat ? 'Categoría: ' : 'Familia: ') + (k || '(sin valor)') + ' · ' + num(m.get(k).n) + ' elemento(s)' }); cierra(); if (esCat && marc.has(S.cat)) S.cat = ''; if (!esCat && marc.has(S.fam)) S.fam = ''; cambio(); pintaFil0(); };
        pintaL(''); d.querySelector('input').focus(); };
      bE.onclick = () => { const haySel = (S.selE && S.selF) || (S.sel != null && S.sel !== TOTAL && porRuta.get(S.sel)), { d, cierra } = flota(bE, 380);
        d.innerHTML = '<div class="g">¿Qué quieres excluir de la tabla?</div><div class="lista"><div class="o tpsec" data-op="cat"><b>Por categoría</b><br><span class="pista">Eliges de la lista una o varias categorías (por ejemplo los ejes).</span></div><div class="o tpsec" data-op="fam"><b>Por familia</b><br><span class="pista">Eliges de la lista una o varias familias.</span></div>' + (haySel ? '<div class="o tpsec" data-op="sel"><b>La fila o el elemento elegido</b><br><span class="pista">Lo que está marcado ahora en la tabla.</span></div>' : '') + '</div>';
        d.querySelectorAll('[data-op]').forEach(x => x.onclick = () => { const op = x.dataset.op; cierra(); if (op === 'sel') excluyeSel(); else listaExc(op); }); };
      bL.onclick = () => { const r0 = bL.getBoundingClientRect(), d = document.createElement('div'); d.className = 'selparam'; d.style.position = 'fixed'; d.style.left = Math.min(r0.left, innerWidth - 440) + 'px'; d.style.top = (r0.bottom + 4) + 'px'; d.style.zIndex = 200; d.style.width = '430px'; document.body.appendChild(d);
        const cierra = () => { d.remove(); document.removeEventListener('mousedown', fuera); }, fuera = (e) => { if (!d.contains(e.target) && e.target !== bL) cierra(); }; setTimeout(() => document.addEventListener('mousedown', fuera), 0);
        const lista = () => { if (!t.excluye.length) return cierra(); d.innerHTML = '<div class="g">Excluido de esta tabla <span class="pista">(clic para devolverlo)</span></div><div class="lista">' + t.excluye.map((r, i) => '<div class="o tpsec" data-i="' + i + '" title="Devolver a la tabla">↩ ' + esc(r.etiqueta || (r.ks ? r.ks.join(' › ') : 'ID ' + r.e)) + (r.e ? ' <span class="pista">(elemento)</span>' : '') + '</div>').join('') + '<div class="o tpsec" data-todo="1"><b>↩ Devolver todo</b></div></div>';
          d.querySelectorAll('[data-i]').forEach(x => x.onclick = () => { t.excluye.splice(+x.dataset.i, 1); cambio(); lista(); }); d.querySelector('[data-todo]').onclick = () => { t.excluye.length = 0; cambio(); cierra(); }; };
        lista(); };
      pintaExc(); }
    { const selM = w.querySelector('#tvMod'), selC = w.querySelector('#tvCat'), selF = w.querySelector('#tvFam'), cuenta = (campo, solo) => { const m = new Map(), g = new Map(); for (const h of R.hojas) { if (campo !== 'm' && S.mod && (h.m || '') !== S.mod) continue; if (solo && (h.c || '') !== S.cat) continue; if (t.excluye.length && excluida(h.k.slice(nP), h)) continue; const k = h[campo] || ''; m.set(k, (m.get(k) || 0) + h.n); if (h.d) { if (!g.has(k)) g.set(k, []); g.get(k).push(h); } } for (const [k, hs] of g) m.set(k, m.get(k) - extras(hs).r); return [...m.entries()].sort((a, b) => ordenTxt(a[0], b[0])); };
      const llena = (sel, lista, val, todas) => { if (val && !lista.some(x => x[0] === val)) lista = lista.concat([[val, 0]]);   /* lo elegido sigue a la vista aunque ya no quede nada */ sel.innerHTML = '<option value="">' + todas + ' (' + num(lista.length) + ')</option>' + lista.map(([k, n]) => '<option value="' + esc(k || '\u0005') + '"' + (k === val && val ? ' selected' : '') + '>' + esc(k || '(sin valor)') + ' · ' + num(n) + '</option>').join(''); sel.disabled = false; };
      pintaFil0 = () => pintaFil(); const pintaFil = () => { llena(selM, cuenta('m', false), S.mod, 'Todos'); llena(selC, cuenta('c', false), S.cat, 'Todas'); llena(selF, cuenta('f', !!S.cat), S.fam, 'Todas'); };
      selM.onchange = () => { S.mod = selM.value === '\u0005' ? '' : selM.value; S.cat = ''; S.fam = ''; S.sel = null; pintaFil(); A = arbolDe(); pinta(); };
      selC.onchange = () => { S.cat = selC.value === '\u0005' ? '' : selC.value; S.fam = ''; S.sel = null; pintaFil(); A = arbolDe(); pinta(); };
      selF.onchange = () => { S.fam = selF.value === '\u0005' ? '' : selF.value; S.sel = null; A = arbolDe(); pinta(); };
      pintaFil(); }
    w.querySelector('#tvQ').oninput = (e) => { S.q = e.target.value; S.sel = null; A = arbolDe(); pinta(); };
    w.querySelector('#tvExp').onclick = () => { for (const x of todas(A, [])) if (x.hijos.size) S.abiertos.add(x.ruta); pinta(); };
    w.querySelector('#tvCon').onclick = () => { S.abiertos.clear(); pinta(); };
    w.querySelector('#tvIds').onclick = (e) => { S.ids = !S.ids; e.currentTarget.classList.toggle('activo', S.ids); pintaIds(); };
    w.querySelector('#tvSin').onclick = () => { const s = new Set(); for (const h of R.hojas) if (h.k.some(k => !k)) for (const e of h.es) s.add(e); if (!s.size) return alert('Todos los elementos tienen valor en los parámetros de esta tabla.'); V.muestraSolo(s, true); };
    w.querySelector('#tvTodo').onclick = () => { S.sel = null; S.selE = 0; V.muestraSolo(null, false); V.encuadra(); pinta(); pintaIds(); };
    const base = (t.nombre || 'tabla').replace(/[^\w.-]+/g, '_').slice(0, 50);
    w.querySelector('#tvCsv').onclick = () => descarga(base + '.csv', csvDe([colsExp().map(c => c.t)].concat(filasVista(), [totalVista()])));
    /* v1.479 · la misma tabla en HTML (se manipula), en PDF y como tablero, con el formato institucional (exporta-anin.js). Sale lo filtrado, como el Excel. */
    /* v1.481 · la medida (del tablero) de cada columna, en el orden de las columnas: Elementos, las medidas que se suman y las cantidades numéricas (las demás, ninguna) */
    const medCol = () => { const L = []; let iq = -1; for (const k of COLK) { if (k === 'n') L.push('n'); else if (k.startsWith('a:')) { const j = AU.cols.indexOf(k.slice(2)); L.push(j >= 0 && j !== iDia && A.an[j] > 0 ? 'a' + j : null); }
        else if (k.startsWith('q:')) { iq++; L.push(!QT[iq] ? 'q' + iq : null); } else L.push(null); } return ord(L); };
    /* v1.481 · lo que lleva el tablero de la tabla (registros, medidas, cifras y gráficos). Lo usan el «Dashboard» y el resumen gráfico del HTML, así los dos dicen lo mismo. */
    const specTablero = () => { const dims = [], vistos = new Set(), pon = (k, tt) => { const z = String(tt || '').toLowerCase(); if (!tt || vistos.has(z)) return false; vistos.add(z); dims.push({ k, t: tt }); return true; };
      PES.forEach((c, j) => pon('p' + j, corto(c))); const propias = dims.length; t.grupos.forEach((c, j) => pon('g' + j, corto(c)));
      const medidas = [{ k: 'n', t: 'Elementos', dec: 0 }]; AU.cols.forEach((c, j) => { if (j !== iDia && A.an[j] > 0) medidas.push({ k: 'a' + j, t: c, u: (AU.unidades[j] || [])[0] || '', dec: 2 }); }); t.cantidades.forEach((c, j) => { if (!QT[j]) medidas.push({ k: 'q' + j, t: c.etiqueta || corto(c.campo), u: (R.unidades[j] || [])[0] || '', dec: 2 }); });
      const registros = A.hojas.map(h => { const r = { n: h.n, m: txtV(h.m), c: txtV(h.c), f: txtV(h.f), tp: txtV(h.tp) }; h.k.forEach((k, i) => { r[i < nP ? 'p' + i : 'g' + (i - nP)] = k || ''; }); AU.cols.forEach((c, j) => { if (j !== iDia) r['a' + j] = h.an[j] > 0 ? r3(h.a[j]) : 0; }); t.cantidades.forEach((c, j) => { if (!QT[j]) r['q' + j] = r3(h.q[j] || 0); }); return r; });
      const varios = (k) => new Set(registros.map(r => r[k])).size > 1; [['m', 'Modelo'], ['c', 'Categoría'], ['f', 'Familia'], ['tp', 'Tipo']].forEach(([k, tt]) => { if (varios(k)) pon(k, tt); });
      const principales = dims.slice(propias).concat(dims.slice(0, propias)), g0 = (principales[0] || dims[0]).k;
      return { dims, medidas, registros, hojas: A.hojas, g0,
        nota: DUP.size ? 'Esta tabla junta parámetros repetidos: un elemento con varias partidas cuenta en cada una de ellas, así que la suma de las barras puede pasar del total de elementos de la tabla (' + num(A.n) + ').' : '',
        kpis: [{ t: 'Elementos', tipo: 'suma', m: 'n' }, { t: (dims.find(d => d.k === g0) || {}).t + ' (valores distintos)', tipo: 'distintos', dim: g0 }].concat(medidas.slice(1, 5).map(m => ({ t: m.t + ' total', tipo: 'suma', m: m.k }))),
        graficos: principales.slice(0, 6).map((d, i, L) => ({ tipo: 'barras', dim: d.k, titulo: 'Por ' + d.t, ancho: i === 0 && L.length % 2 ? 2 : 1 })), tabla: { dim: g0, cols: medidas.map(m => m.k) } }; };
    /* v1.481 · el resumen gráfico que va en el HTML antes de la tabla: las cifras del tablero y los gráficos por Modelo, por Categoría y por el primer parámetro de la tabla
       (su primera pestaña o, si no tiene, su primer nivel que sea un parámetro). Los registros van juntados por lo que esos gráficos usan, para que el archivo no crezca. */
    const resumenTablero = (filaDe) => { if (!A.n) return null; const sp = specTablero(), deT = (tt) => sp.dims.find(d => d.t.toLowerCase() === String(tt || '').toLowerCase()), el = [], pon = (d) => { if (d && !el.includes(d)) el.push(d); };
      pon(deT('Modelo')); pon(deT('Categoría'));
      if (PES.length) pon(deT(corto(PES[0]))); else { const j = t.grupos.findIndex(c => c.tipo === 'param'); if (j >= 0) pon(deT(corto(t.grupos[j]))); }
      if (!el.length) return null;
      /* cada registro es «una fila del último nivel de la tabla × una combinación de lo que miden los gráficos» (_f: la fila); así un clic en un gráfico sabe qué filas y qué
         elementos de la tabla quedan, y un clic en una fila sabe qué parte de los gráficos es suya */
      const K = [...new Set(el.map(d => d.k).concat([sp.g0]))], M = sp.medidas.map(m => m.k), junta = new Map(), recDeHoja = new Map();
      sp.registros.forEach((r, ix) => { const h = sp.hojas[ix], f = filaDe ? filaDe(h) : null, fi = f == null ? -1 : f, clave = K.map(k => r[k]).join('\u0001') + '\u0002' + fi; let a = junta.get(clave);
        if (!a) { a = { _f: fi }; K.forEach(k => { a[k] = r[k]; }); M.forEach(k => { a[k] = 0; }); a._i = junta.size; junta.set(clave, a); } M.forEach(k => { a[k] += +r[k] || 0; }); recDeHoja.set(h, a._i); });
      const registros = [...junta.values()]; registros.forEach(a => { delete a._i; M.forEach(k => { a[k] = r3(a[k]); }); });
      return { titulo: 'Resumen gráfico', recDeHoja, nota: sp.nota, selector: true, cuenta: '', registros, dims: sp.dims.filter(d => K.includes(d.k)), medidas: sp.medidas, kpis: sp.kpis,
        graficos: el.map((d, i, L) => ({ tipo: 'barras', dim: d.k, titulo: 'Por ' + d.t, ancho: L.length % 2 && i === L.length - 1 ? 2 : 1 })) }; };
    /* v1.480 · el HTML llega SIEMPRE hasta el elemento: cada fila del último nivel trae sus elementos (con su ID, familia, tipo y medidas), que el archivo pinta al
       abrir la fila o al filtrar. Topes para que el archivo se pueda abrir: una fila con más de TOPE_FILA elementos (lo típico: «(sin valor)») va sin detalle, y entre todas, TOPE_HTML. */
    const TOPE_FILA = 20000, TOPE_HTML = 250000;
    const docExp = async (conElem, avisa) => { const X = window.exportaAnin; if (!X) throw new Error('falta exporta-anin.js'); let nota = '', det = null, detR = null, RES = null;
      const cx = V.contexto ? V.contexto() : {}, fs = filtrosTxt(); let D;
      if (conElem) { const hojas = hojasDe(A, []), van = new Set(), fuera = []; let suma = 0; for (const x of hojas) { if (x.n <= TOPE_FILA && suma + x.n <= TOPE_HTML) { van.add(x); suma += x.n; } else fuera.push(x); }
        await traeElementos(avisa, (x) => van.has(x)); D = desglose(true); det = [];
        const hojaFila = new Map(); D.nodos.forEach((x, i) => { if (x) for (const h of x.hojas) hojaFila.set(h, i); }); RES = resumenTablero((h) => hojaFila.get(h)); detR = RES ? [] : null; D.d = D.nodos.map(x => { if (!x || !van.has(x)) return null; const c = EC.get(claveE(x)), L = c && (c.todas || (c.filas.length >= x.n ? c.filas : null)); if (!L || !L.length) return null; det.push(L.map(f => filaElem(x, f)));
          if (detR) { const eh = new Map(); for (const h of x.hojas) for (const e of h.es) eh.set(String(e), h); detR.push(L.map(f => { const h = eh.get(String(f.e)), ri = h ? RES.recDeHoja.get(h) : null; return ri == null ? -1 : ri; })); } return det.length - 1; });
        const conD = det.reduce((n, b) => n + b.length, 0), nF = fuera.reduce((n, x) => n + x.n, 0);
        nota = 'Detalle elemento por elemento: ' + num(conD) + ' elemento(s) en ' + num(det.length) + ' fila(s) del último nivel; se ven al abrir cada fila (▸) o al filtrar.' + (fuera.length ? ' Sin detalle: ' + num(fuera.length) + ' fila(s) con ' + num(nF) + ' elemento(s) (' + fuera.slice(0, 3).map(x => '«' + (x.k || '(sin valor)') + '»: ' + num(x.n)).join(', ') + (fuera.length > 3 ? '…' : '') + '), porque pasan de ' + num(TOPE_FILA) + ' elementos por fila o de ' + num(TOPE_HTML) + ' en total; filtra la tabla para exportarlas.' : ''); }
      else D = desglose();
      return { titulo: t.nombre || 'Tabla de planificación', modulo: 'Tablas de planificación', logo: await X.logo(), quien: cx.quien || '', tablero: RES,
        contexto: [[cx.proyecto ? 'Proyecto: ' + cx.proyecto : '', cx.modelo ? 'Modelo: ' + cx.modelo : ''].filter(Boolean).join(' · '), 'Filtros: ' + (fs.length ? fs.join(' · ') : 'ninguno') + (t.excluye.length ? ' · Excluido: ' + t.excluye.slice(0, 6).map(r => r.etiqueta || '').join('; ') + (t.excluye.length > 6 ? ' y ' + (t.excluye.length - 6) + ' más' : '') : ''), num(A.n) + ' elemento(s) en ' + num(D.filas.length) + ' fila(s), con todos sus niveles' + (D.cortado ? ' · la tabla se cortó en ' + num(TOPE_XLS) + ' filas: filtra para exportar el resto' : ''), nota],
        secciones: [{ titulo: RES ? 'Tabla de planificación' : '', notas: [], kpis: [], tabla: { cols: colsExp().map((c, j) => Object.assign({ t: c.t, num: c.tipo !== 's' }, RES && medCol()[j] ? { m: medCol()[j] } : {})), filas: D.filas.map((f, i) => Object.assign({ c: f, nv: D.niveles[i], neg: D.negritas[i], ab: D.d && D.d[i] != null ? false : D.abiertas[i] }, D.d && D.d[i] != null ? { d: D.d[i] } : {}, RES && D.todos[i] ? { rot: D.todos[i].ruta.split('\u0001').map(k => k || '(sin valor)').join(' › ') } : {})), total: totalVista(), det, detR } }] }; };
    const conBoton = (id, fn) => { const b = w.querySelector(id); if (!b) return; b.onclick = async () => { const rot = b.textContent; b.disabled = true; try { await fn(b); } catch (e) { alert('No se pudo exportar: ' + e.message); } b.textContent = rot; b.disabled = false; }; };
    conBoton('#tvHtml', async (b) => { const X = window.exportaAnin, d = await docExp(true, (h, n) => { b.textContent = 'HTML · ' + num(h) + ' de ' + num(n) + '…'; }); X.descarga(base + '.html', X.htmlDoc(d)); });
    conBoton('#tvPdf', async (b) => { const X = window.exportaAnin; b.textContent = 'PDF…'; const d = await docExp(false), T = d.secciones[0].tabla, nG = t.grupos.length; let abierto = false;
      /* el PDF lleva todos los niveles; el detalle elemento por elemento, solo de las filas que están abiertas en pantalla */
      T.filas = T.filas.filter(f => { if (f.nv < nG) { if (f.nv === nG - 1) abierto = !!f.ab; return true; } return abierto; }); const r = await X.pdfDoc(d); X.descarga(base + '.pdf', r.blob, 'application/pdf'); });
    conBoton('#tvDash', async () => { const X = window.exportaAnin; if (!X) throw new Error('falta exporta-anin.js'); if (!A.n) throw new Error('La tabla no tiene elementos con los filtros elegidos.');
      const cx = V.contexto ? V.contexto() : {}, fs = filtrosTxt(), sp = specTablero();
      const html = X.htmlTablero({ titulo: 'Tablero · ' + (t.nombre || 'Tabla de planificación'), modulo: 'Tablas de planificación', logo: await X.logo(), quien: cx.quien || '', cuenta: 'Filas', selector: true, registros: sp.registros, dims: sp.dims, medidas: sp.medidas,
        contexto: [[cx.proyecto ? 'Proyecto: ' + cx.proyecto : '', cx.modelo ? 'Modelo: ' + cx.modelo : ''].filter(Boolean).join(' · '), 'Filtros de la tabla: ' + (fs.length ? fs.join(' · ') : 'ninguno') + ' · ' + num(A.n) + ' elemento(s)'],
        nota: sp.nota, kpis: sp.kpis, graficos: sp.graficos, tabla: sp.tabla });
      X.abre(html, base + '_tablero.html'); });
    w.querySelector('#tvXls').onclick = async (ev) => {
      const b = ev.currentTarget; b.disabled = true;
      try {
        if (V.cargaExcel) await V.cargaExcel(); const m = { libroAnin: window.libroAnin }; if (typeof m.libroAnin !== 'function') throw new Error('falta excel-anin.js'); let logo = null; try { const r = await fetch('img/anin-logo.png'); if (r.ok) logo = new Uint8Array(await r.arrayBuffer()); } catch (e) {}
        const cx = V.contexto ? V.contexto() : {}, modelo = cx.modelo || '', pry = cx.proyecto ? { textContent: cx.proyecto } : null, quien = cx.quien ? { textContent: cx.quien } : null, fs = filtrosTxt(); let conElem = true;
        if (A.n > TOPE_ELEM) { conElem = false; if (!confirm('Lo que hay en la tabla suma ' + num(A.n) + ' elementos. El Excel lleva el detalle elemento por elemento hasta ' + num(TOPE_ELEM) + '.\n\nAceptar: exportar todos los niveles (y solo los elementos que ya abriste).\nCancelar: volver a la tabla para filtrar por modelo, categoría, familia, sector o búsqueda y exportar con todos sus elementos.')) { b.disabled = false; return; } }
        const rot = b.textContent; if (conElem) { try { await traeElementos((h, n) => { b.textContent = 'Excel · ' + num(h) + ' de ' + num(n) + ' elementos…'; }); } finally { b.textContent = rot; } }
        const D = desglose(), filas = D.filas;
        const datos = m.libroAnin({ titulo: t.nombre || 'Tabla de planificación', hoja: 'Tabla', logo, columnas: colsExp(), filas, negritas: D.negritas, niveles: D.niveles, abiertas: D.abiertas, total: totalVista(),
          contexto: [[pry ? 'Proyecto: ' + pry.textContent.trim() : '', modelo ? 'Modelo: ' + modelo : '', new Date().toLocaleString('es-PE', { dateStyle: 'short', timeStyle: 'short' }), quien ? quien.textContent.trim() : ''].filter(Boolean).join(' · '), 'Filtros: ' + (fs.length ? fs.join(' · ') : 'ninguno') + (t.excluye.length ? ' · Excluido: ' + t.excluye.slice(0, 6).map(r => r.etiqueta || '').join('; ') + (t.excluye.length > 6 ? ' y ' + (t.excluye.length - 6) + ' más' : '') : '') + ' · ' + num(filas.length) + ' fila(s) con todos los niveles' + (conElem ? ', hasta el elemento' : ' (sin el detalle por elemento: son más de ' + num(TOPE_ELEM) + ')') + ': se abren y se cierran con los botones + y − del margen izquierdo, igual que en el visor' + (D.cortado ? ' · la tabla se cortó en ' + num(TOPE_XLS) + ' filas: filtra para exportar el resto' : '')] });
        descarga(base + '.xlsx', datos, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      } catch (e) { alert('No se pudo generar el Excel: ' + e.message); }
      b.disabled = false;
    };
    pinta();
  }
  V.alCargarModelo.push(() => { T.params = null; T.sec = null; });
  V.tablas = { abre, edita, T, acopla, eligeParam, parametros };
}

/* =====================================================================================================================
 * EL VISOR POR DEBAJO: la ventana, el indice, el aislado y el guardado que el modulo de arriba pide a traves de `V`.
 * ===================================================================================================================== */
const TP = { abierto: false, V: null, ses: null, firma: '', tListo: 0, modo: 'tablas', pide: { tablas: false, lookahead: false }, tSinc: 0 };
const TP_TITULO = { tablas: 'Tablas de planificación', lookahead: 'Lookahead 4D' };
const TP_NOMBRES = { modelo: 'Modelo', cat: 'Categoría', fam: 'Familia', tip: 'Tipo', niv: 'Nivel' };
const tpEsc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const tpN = (n) => Number(n || 0).toLocaleString('es-PE');

function tpEstilos() {
  if (document.getElementById('tpEstilos')) return;
  const st = document.createElement('style');
  st.id = 'tpEstilos';
  const O = 'var(--acento,#38C6E0)';
  st.textContent = [
    /* (su id no termina en «Panel» ni en «Win»: la interfaz nueva ancla esos a un lado con su ancho fijo; esta se mueve y se estira) */
    '#tpVentana{position:fixed;resize:both;overflow:hidden;display:flex;flex-direction:column;background:var(--panel,#111922);color:var(--texto,#E8EEF5);',
    'border:1px solid var(--linea-s,#293645);border-radius:10px;box-shadow:var(--sombra-g,0 28px 72px rgba(2,7,12,.62));font-size:12.5px;',
    'top:64px;left:86px;width:min(1180px,calc(100vw - 110px));height:min(84vh,900px);min-width:340px;min-height:260px;z-index:78}',
    '#tpVentana.hidden{display:none}#tpVentana[data-vista="lista"]{width:380px}#tpVentana[data-vista="editor"]{width:500px}',
    '.tpCab{display:flex;align-items:center;gap:8px;padding:8px 12px;cursor:move;user-select:none;border-bottom:1px solid var(--linea,#1D2833);background:var(--alto,#17212C);border-radius:10px 10px 0 0}',
    '.tpCab b{font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.tpCab .tpSub{flex:1;color:var(--tenue,#8FA2B6);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
    '.tpCab .tpX{cursor:pointer;font-size:18px;line-height:1;padding:0 4px;color:var(--tenue,#8FA2B6)}.tpCab .tpX:hover{color:var(--texto,#E8EEF5)}',
    '#tpCuerpo{flex:1;min-height:0;display:flex;flex-direction:column;padding:10px 12px;overflow:hidden}',
    '#tpVentana .oculto{display:none!important}',
    '#tpVentana .pista,.selparam .pista{color:var(--tenue,#8FA2B6);font-size:11.5px}#tpVentana p.pista{margin:0 0 8px;line-height:1.45}',
    '#tpVentana .mono{font-family:ui-monospace,Menlo,Consolas,monospace}',
    '#tpVentana .filab,.selparam .filab{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:6px 0}',
    '#tpVentana button,.selparam button{font:inherit;font-size:12px;padding:4px 10px;border-radius:6px;border:1px solid var(--linea-s,#293645);background:var(--alto,#17212C);color:var(--texto,#E8EEF5);cursor:pointer;white-space:nowrap}',
    '#tpVentana button:hover,.selparam button:hover{border-color:' + O + '}#tpVentana button[disabled],.selparam button[disabled]{opacity:.45;cursor:default}',
    '#tpVentana button.primario,.selparam button.primario{background:' + O + ';border-color:' + O + ';color:#1B1405;font-weight:600}#tpVentana button.activo{border-color:' + O + ';color:' + O + '}',
    '#tpVentana input,#tpVentana select,.selparam input{font:inherit;font-size:12px;padding:4px 8px;border-radius:6px;border:1px solid var(--linea-s,#293645);background:var(--fondo,#0B1118);color:var(--texto,#E8EEF5);min-width:0}',
    '#tpVentana .filtro{border:1px solid var(--linea,#1D2833);border-radius:8px;padding:8px 10px;margin:6px 0}#tpVentana .filtro .ft{display:flex;gap:4px;align-items:center}#tpVentana .filtro .ft b{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
    '#tpVentana .filtro .ft button{padding:1px 7px}#tpLista{overflow:auto;flex:1;min-height:0}',
    '.tpacople{display:flex;flex-direction:column;flex:1;min-height:0}.tpacople .tpv{flex:1;min-height:0}.tpacople .tped{overflow:auto}',
    '.tped label{display:block;margin:10px 0 4px}.tped>input{width:100%;box-sizing:border-box}.tpfila{display:flex;gap:6px;align-items:center;margin:3px 0}.tpfila i{width:18px;text-align:center;color:' + O + ';font-style:normal}',
    '.tpcampo{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;padding:4px 8px;border:1px solid var(--linea-s,#293645);border-radius:4px;background:rgba(56,198,224,.08);font-size:12px}',
    '.tpv{display:flex;flex-direction:column}.tpcuerpo{flex:1;min-height:0;overflow:auto;border:1px solid var(--linea-s,#293645);border-radius:6px}',
    '.tppes{display:flex;gap:2px;overflow-x:auto;margin-bottom:4px;align-items:center}#tpVentana .tppes button{border-radius:5px 5px 0 0;opacity:.7}#tpVentana .tppes button.activa{opacity:1;border-bottom:2px solid ' + O + ';color:' + O + '}',
    '.tppest{align-self:center;min-width:90px;white-space:nowrap;margin-right:4px}.tppes select{flex:1;min-width:0;max-width:520px}',
    '.tptabla{width:100%;border-collapse:collapse;font-size:12px}.tptabla th{position:sticky;top:0;background:var(--alto,#17212C);text-align:left;padding:5px 6px;font-weight:600;color:var(--tenue,#8FA2B6);z-index:1;white-space:nowrap}',
    '.tptabla td{padding:3px 6px;border-bottom:1px solid var(--linea,#1D2833)}.tptabla td.num{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}',
    '.tptabla tr.clic{cursor:pointer}.tptabla tr.clic:hover{background:rgba(56,198,224,.10)}.tptabla tr.sel{background:rgba(56,198,224,.22)}',
    '.tptabla tr.n0 td:nth-child(3){font-weight:600}.tptabla td.tpid{white-space:nowrap;font-size:11px}',
    '.tptabla tr.tptotal td{border-top:2px solid ' + O + ';font-weight:600;position:sticky;bottom:0;background:var(--alto,#17212C)}.tptabla tr.tptotal.clic:hover td,.tptabla tr.tptotal.sel td{background:#143541}',
    '.tptabla tr.tpel td{font-size:11.5px}.tptabla tr.tpel td:nth-child(3){color:var(--tenue,#8FA2B6)}.tptabla td:nth-child(2){font-size:11.5px;color:var(--tenue,#8FA2B6);max-width:190px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
    '.tpmas{display:inline-block;width:14px;text-align:center;color:' + O + ';font-weight:700}.tpids{margin-top:4px;padding:6px 8px;border:1px solid var(--linea-s,#293645);border-radius:6px;max-height:70px;overflow:auto;font-size:11px}',
    '.tpmal{color:#F0837A}.tpaviso{color:#E8A33D}.tpfil{align-items:center}.tpfil select{max-width:230px;min-width:120px}.tpfil .pista{white-space:nowrap}',
    '.tpquita{cursor:pointer;opacity:.55;margin-left:2px}#tvTabla th.tpmueve{cursor:grab}#tvTabla th.tpizq{box-shadow:inset 3px 0 0 var(--acento,#38C6E0)}#tvTabla th.tpder{box-shadow:inset -3px 0 0 var(--acento,#38C6E0)}.tpquita:hover{opacity:1;color:#F0837A}#tpCab{margin-left:4px;white-space:nowrap}#tpVentana #tpCab button{padding:2px 10px}',
    '.selparam{position:absolute;z-index:200;width:330px;max-height:380px;display:flex;flex-direction:column;background:var(--panel,#111922);color:var(--texto,#E8EEF5);border:1px solid ' + O + ';border-radius:8px;box-shadow:0 18px 48px rgba(2,7,12,.6);font-size:12.5px}',
    '.selparam>input{margin:8px;width:calc(100% - 16px);box-sizing:border-box}.selparam .lista{overflow:auto;flex:1;padding-bottom:6px}.selparam .g{padding:6px 10px 2px;color:' + O + ';font-size:12px}',
    '.selparam .o{padding:4px 14px;cursor:pointer;font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.selparam .o:hover{background:rgba(56,198,224,.14)}',
    '.selparam .o.tpsec{white-space:normal;padding:6px 14px;border-bottom:1px solid var(--linea,#1D2833)}.selparam .o.tpmarca{display:block}.selparam .o.tpmarca input{vertical-align:-2px;margin:0 4px 0 0;width:auto}',
  ].join('');
  document.head.appendChild(st);
}

function tpArrastre(w, cab) {
  if (typeof axArrastre === 'function') return axArrastre(w, cab);   // el arrastre de las ventanas del visor
  let sx = 0, sy = 0, px = 0, py = 0, mov = false;
  cab.addEventListener('pointerdown', (e) => { if (e.target.closest('button, input, select, .tpX')) return; mov = true; sx = e.clientX; sy = e.clientY; const r = w.getBoundingClientRect(); px = r.left; py = r.top; try { cab.setPointerCapture(e.pointerId); } catch (x) {} });
  cab.addEventListener('pointermove', (e) => { if (!mov) return; w.style.right = 'auto'; w.style.left = Math.max(0, Math.min(window.innerWidth - 120, px + e.clientX - sx)) + 'px'; w.style.top = Math.max(0, Math.min(window.innerHeight - 50, py + e.clientY - sy)) + 'px'; });
  cab.addEventListener('pointerup', () => { mov = false; });
}

function tpVentana() {
  let w = document.getElementById('tpVentana');
  if (w) return w;
  tpEstilos();
  w = document.createElement('div');
  w.id = 'tpVentana';
  w.className = 'hidden';
  w.innerHTML = '<div class="tpCab" id="tpAsa"><b>▦</b><b id="tpTitulo">Tablas de planificación</b><span class="tpSub" id="tpSub"></span><span class="tpX axX" id="tpCerrar" title="Cerrar">×</span></div><div id="tpCuerpo"></div>';
  document.body.appendChild(w);
  tpArrastre(w, w.querySelector('#tpAsa'));
  w.querySelector('#tpCerrar').onclick = () => {
    tpCierra();
    for (const m of ['tablas', 'lookahead']) { try { const b = document.querySelector('#modulos .mod[data-m="' + m + '"]'); if (b && b.classList.contains('on')) b.click(); } catch (e) {} }
  };
  return w;
}

/** Lo que falta para poder armar tablas ('' si nada). */
function tpListo() {
  if (typeof props === 'undefined' || !props.byParam || !props.byParam.size) return 'Hace falta el índice: pulsa <b>Indexar TODO</b> en «Visor con filtros» y vuelve.';
  if (typeof indiceEnMarcha !== 'undefined' && indiceEnMarcha) return 'El índice se está armando: espera a que termine y vuelve a abrir.';
  if (!props.byParam.get(CANON_PREFIX + 'Modelo')) return 'El índice no tiene el campo «Modelo»: vuelve a indexar.';
  return '';
}
function tpFirma() {
  return ((typeof session !== 'undefined' && session.docs) || []).map(d => d.urn).join('|') + '#' + (props.params || []).length + '#' + (props.total || 0);
}
function tpProyecto() {
  const d = (typeof session !== 'undefined' && session.docs && session.docs[0]) || null;
  return (typeof nav !== 'undefined' && nav && nav.project) || (d && d.proj) || '';
}
/** El identificador que se ensena de un elemento: el que trae su nombre en el modelo («Muro básico [351234]»); si no lo trae, el del visor. */
function tpIdDe(k) {
  let n = ''; try { n = String(labelOf(decMi(k), decId(k)) || ''); } catch (e) {}
  const m = /\[(\d+)\]\s*$/.exec(n);
  return m ? m[1] : String(decId(k));
}
/** La FUENTE del calculo: el indice del visor. Los elementos y sus campos normalizados son los del analisis de interferencias (axIndice). */
function tpFuente() {
  const P = CANON_PREFIX;
  let todas, D;
  if (typeof axIndice === 'function') { const I = axIndice(); todas = I.todas; D = { modelo: I.mod, cat: I.cat, fam: I.fam, tip: I.tip, niv: I.niv }; }
  else {
    todas = new Set(); const mm = props.byParam.get(P + 'Modelo'); if (mm) for (const ids of mm.values()) for (const k of ids) todas.add(k);
    D = { modelo: valoresDeClaves([P + 'Modelo'], todas), cat: valoresDeClaves([P + 'Categoria'], todas), fam: valoresDeClaves([P + 'Familia'], todas), tip: valoresDeClaves([P + 'Tipo'], todas), niv: valoresDeClaves([P + 'Nivel'], todas) };
  }
  return {
    firma: tpFirma(), claves: Array.from(todas).sort((a, b) => a - b),
    dim: (d) => D[d] || new Map(),
    /* un parametro que el indice liviano aun no leyo se lee al pedirlo, como en los filtros */
    param: async (nombre) => {
      if (!props.byParam.has(nombre) && typeof esPendiente === 'function' && esPendiente(nombre) && typeof cargaParamBajoDemanda === 'function') { try { await cargaParamBajoDemanda(nombre); } catch (e) {} }
      return props.byParam.get(nombre) || null;
    },
    nombres: () => (props.params || []).filter(n => !/^●/.test(n)),
    nombre: (k) => { try { return labelOf(decMi(k), decId(k)); } catch (e) { return ''; } },
    id: tpIdDe,
  };
}
function tpSesionViva() {
  const f = tpFirma();
  if (!TP.ses || TP.ses.firma !== f) { TP.ses = tpSesion(tpFuente()); if (TP.V) TP.V.alCargarModelo.forEach(fn => { try { fn(); } catch (e) {} }); }
  return TP.ses;
}

/** Aisla en el modelo los elementos dados (calcado de cbAisla: el visor corre en modo fantasma); con null, vuelve todo. */
function tpMuestraSolo(set, encuadrar) {
  if (!set) {
    for (const mm of models || []) { if (!mm) continue; try { const t = mm.getInstanceTree && mm.getInstanceTree(); viewer.isolate([], mm); if (t) viewer.show(t.getRootId(), mm); } catch (e) {} }
    try { viewer.setGhosting(true); } catch (e) {}
    return;
  }
  const per = models.map(() => []);
  for (const k of set) { const mi = decMi(k); if (per[mi]) per[mi].push(decId(k)); }
  let n = 0;
  TP.aislo = true;   // v1.481: al cerrar el módulo se devuelve el modelo como estaba
  try { viewer.setGhosting(false); } catch (e) {}
  models.forEach((m, mi) => { try { n += per[mi].length; if (per[mi].length) viewer.isolate(per[mi], m); else { const t = m.getInstanceTree(); if (t) viewer.hide(t.getRootId(), m); } } catch (e) {} });
  try { if (n && encuadrar) viewer.fitToView(); } catch (e) {}
}

/** Lo que el modulo pide «al servidor»: aqui las recetas van al servidor del visor y el calculo, al indice del navegador. */
async function tpApi(url, o) {
  o = o || {};
  if (typeof laApi === 'function') { const r = laApi(url, o); if (r) return r; }   // v1.478: lo del Lookahead 4D (lookahead.js)
  if (/^\/api\/proyectos\/.*\/tablas-planificacion$/.test(url)) {
    const pr = tpProyecto();
    if (o.method === 'PUT') {
      if (!pr) throw new Error('Abre el modelo desde su proyecto para poder guardar tablas.');
      return api('/api/tablas-plan', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ proyecto: pr, tablas: (o.json && o.json.tablas) || [] }) });
    }
    if (!pr) return { tablas: [], puedeGuardar: false };
    return api('/api/tablas-plan?proyecto=' + encodeURIComponent(pr));
  }
  const S = tpSesionViva();
  if (/\/parametros$/.test(url)) return S.F.nombres().map(n => ({ nombre: n }));
  if (/\/tabla-planificacion-elementos$/.test(url)) return tpElementos(S, o.json && o.json.ids, { cantidades: o.json && o.json.cantidades });
  if (/\/tabla-planificacion-sectores$/.test(url)) return tpSectores(props.byParam, props.pendientes ? [...props.pendientes.keys()] : []);
  if (/\/tabla-planificacion$/.test(url)) {
    const avance = async (txt) => { const p = document.getElementById('tvPie'); if (p) p.textContent = '⏳ ' + txt; await new Promise(r => setTimeout(r, 16)); };
    return tpCalcula(S, o.json || {}, avance);
  }
  throw new Error('Consulta desconocida: ' + url);
}

function tpV() {
  if (TP.V) return TP.V;
  const V = {
    esc: tpEsc, num: tpN, api: tpApi, PID: tpProyecto() || 'sin-proyecto', DIMS: TP_NOMBRES, MODULOS: {}, alCargarModelo: [],
    panel: (titulo, html) => { const w = tpVentana(); w.querySelector('#tpTitulo').textContent = titulo; const c = w.querySelector('#tpCuerpo'); c.innerHTML = html; return c; },
    alVista: (vista) => { const w = tpVentana(); if (w.getAttribute('data-vista') !== vista) { w.style.width = ''; w.setAttribute('data-vista', vista); } },
    muestraSolo: tpMuestraSolo,
    encuadra: () => { try { viewer.fitToView(); } catch (e) {} },
    idDe: tpIdDe,
    cargaExcel: async () => { if (!window.XLSX && typeof cargaVendorApp === 'function') await cargaVendorApp('vendor/xlsx.full.min.js', () => window.XLSX); },
    contexto: () => ({
      proyecto: (typeof session !== 'undefined' && session.project) || (typeof nav !== 'undefined' && nav && nav.projectName) || '',
      modelo: ((typeof session !== 'undefined' && session.docs) || []).map(d => d.name).join(' + '),
      quien: '',
    }),
  };
  Object.defineProperty(V, 'EL', { get: () => !tpListo() });
  Object.defineProperty(V, 'VID', { get: () => tpFirma() });
  TP.V = V;
  tpMonta(V);
  if (typeof laPrepara === 'function') { try { laPrepara(V); } catch (e) { console.warn('[lookahead]', e); } }   // v1.478: el Lookahead 4D comparte este `V`
  return V;
}

async function tpAbre(modo) {
  modo = modo === 'lookahead' && typeof laMonta === 'function' ? 'lookahead' : 'tablas';
  const w = tpVentana();
  w.classList.remove('hidden');
  TP.abierto = true;
  clearTimeout(TP.tListo);
  if (TP.V && TP.V.PID !== (tpProyecto() || 'sin-proyecto')) { TP.V = null; TP.firma = ''; }
  const V = tpV(), falta = tpListo();
  const sub = w.querySelector('#tpSub'), n = ((typeof session !== 'undefined' && session.docs) || []).map(d => d.name).join(' + ');
  if (sub) { sub.textContent = n ? '· ' + n : ''; sub.title = n; }
  if (falta) {
    // el visor puede reabrir el modulo (sesion guardada) antes de que termine el indice: se vuelve a mirar solo
    V.panel(TP_TITULO[modo], '<div class="pista" style="padding:14px;font-size:13px">' + falta + '</div>'); V.alVista('lista'); TP.modo = '';
    TP.tListo = setTimeout(() => { if (TP.abierto) tpAbre(modo); }, 1500);
    return;
  }
  const f = tpFirma();
  if (TP.firma !== f || TP.modo !== modo || !w.querySelector('.tpacople')) { TP.firma = f; TP.modo = modo; tpSesionViva(); await V.MODULOS[modo](); }  else if (modo === 'lookahead' && V.laRefresca) V.laRefresca();
}
window.addEventListener('focus', () => { if (TP.abierto && TP.modo === 'lookahead' && TP.V && TP.V.laRefresca) TP.V.laRefresca(); });
function tpCierra() {
  const w = document.getElementById('tpVentana');
  if (w) w.classList.add('hidden');
  document.querySelectorAll('.selparam').forEach(d => d.remove());
  clearTimeout(TP.tListo);
  // lo que el Lookahead dejo pintado en el modelo se despinta al cerrar
  if (TP.V && TP.V.TINTES && TP.V.TINTES.size) { try { TP.V.TINTES = new Map(); TP.V.aplicaTintes(); (TP.V.alMostrarTodo || []).forEach(fn => { try { fn(); } catch (e) {} }); } catch (e) {} }
  /* v1.481: lo que el módulo aisló u ocultó en el modelo no se queda puesto al cerrarlo: vuelve todo y manda otra vez lo que digan los filtros del visor */
  if (TP.aislo) { TP.aislo = false; try { tpMuestraSolo(null); } catch (e) {} try { if (typeof applyView === 'function') applyView(); } catch (e) {} }
  TP.abierto = false;
}
/* Los dos modulos (tablas y Lookahead) comparten la ventana, como en el CDE comparten el panel: se ve el ultimo que se encendio. */
function tpSincroniza() {
  clearTimeout(TP.tSinc);
  TP.tSinc = setTimeout(() => {
    const P = TP.pide, quiere = P.lookahead && (!P.tablas || TP.ultimo === 'lookahead') ? 'lookahead' : P.tablas ? 'tablas' : P.lookahead ? 'lookahead' : '';
    if (!quiere) { if (TP.abierto) tpCierra(); return; }
    if (!TP.abierto || TP.modo !== quiere) tpAbre(quiere);
  }, 0);
}
/** Lo llama modulos.js al encender o apagar «Tablas de planificación». */
function tpAlternar(on) { on = !!on; if (on && !TP.pide.tablas) TP.ultimo = 'tablas'; TP.pide.tablas = on; tpSincroniza(); }
/** Lo llama modulos.js al encender o apagar «Lookahead 4D». */
function laAlternar(on) { on = !!on; if (on && !TP.pide.lookahead) TP.ultimo = 'lookahead'; TP.pide.lookahead = on; tpSincroniza(); }
