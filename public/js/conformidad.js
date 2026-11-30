/*
 * CONFORMIDADES EN CELULAR Y TABLETA (v0.35.8). La conformidad de los protocolos del Lookahead 4D, sin abrir el modelo: se elige el protocolo,
 * se llenan los mismos campos que en el visor (NOD, liberación en campo, resultado, modelo actualizado, observaciones), se toman o eligen
 * las fotos y se guarda. El servidor aplica las mismas reglas que el visor y solo toca ese protocolo, así que varias personas pueden llenar
 * conformidades a la vez. Las fotos quedan además en Seguimiento de obra › Fotos, en la carpeta del sector de la actividad.
 *
 * conformidad.html?pid=<proyecto>[&p=PL-003]
 */
(function () {
  'use strict';
  const Q = new URLSearchParams(location.search), PID = Q.get('pid') || '', app = document.getElementById('app');
  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const RES = { correcto: 'Ejecutado correctamente', 'no-verificado': 'No se ha verificado en campo' };
  const BASE = '/api/proyectos/' + encodeURIComponent(PID) + '/lookahead';
  const fch = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ''); return m ? m[3] + '/' + m[2] + '/' + m[1] : ''; };
  const hoyI = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
  const diasDe = (a, b) => Math.max(0, Math.round((Date.parse(b) - Date.parse(a)) / 864e5));
  let P = {}, PUEDE = false, QUIEN = '', busca = '';

  async function api(ruta, o) {
    const r = await fetch(ruta, Object.assign({ credentials: 'same-origin', cache: 'no-store' }, o || {})); let j = null; try { j = await r.json(); } catch (e) {}
    if (r.status === 401) { const e = new Error('Inicia sesión en el CDE y vuelve a abrir esta página.'); e.sesion = true; throw e; }
    if (!r.ok) throw new Error((j && (j.mensaje || j.error)) || ('El CDE respondió ' + r.status));
    return j || {};
  }
  /** «partida | descripción | sector | inicio | fin» de la clave con que el Lookahead guarda cada protocolo. */
  const partes = (clave) => { const x = String(clave).split('|'), n = x.length; return n >= 5 ? { cod: x[0], des: x.slice(1, n - 3).join('|'), sec: x[n - 3], ini: x[n - 2], fin: x[n - 1] } : { cod: x[0] || '', des: x[1] || '', sec: x[2] || '', ini: '', fin: '' }; };
  const nombreMio = () => { let g = ''; try { g = localStorage.getItem('cde.la.elabora') || ''; } catch (e) {} return g; };
  const esAlias = (n) => !n || /@/.test(n) || n.toLowerCase() === String(QUIEN).split('@')[0].toLowerCase();

  function lista() {
    const L = Object.keys(P).map((k) => Object.assign({ clave: k }, P[k], partes(k))).sort((a, b) => String(b.n).localeCompare(String(a.n), 'es', { numeric: true }));
    const q = busca.trim().toLowerCase(), V = q ? L.filter((x) => (x.n + ' ' + x.cod + ' ' + x.des + ' ' + x.sec + ' ' + ((x.conf || {}).nodCod || '')).toLowerCase().includes(q)) : L;
    app.innerHTML = '<input type="search" id="cQ" placeholder="Buscar protocolo, partida, sector o NOD" value="' + esc(busca) + '" autocomplete="off">' +
      '<p class="nota">' + L.length + ' protocolo(s) emitidos en el Lookahead 4D. Los protocolos se emiten en el visor, sobre el modelo (pestaña «4 · Lookahead», columna Prot.); aquí se llena su conformidad.</p>' +
      (V.length ? V.map((x) => { const c = x.conf || {}, ab = c.nod === 'si';
        return '<button class="tarj" data-k="' + esc(x.clave) + '"><b>' + esc(x.n) + '</b> <span class="ref">' + esc(x.cod) + '</span><div>' + esc(x.des || '(sin descripción)') + '</div><div class="sub">' + esc(x.sec || 'Sin sector') + (x.ini ? ' · ' + fch(x.ini) + ' al ' + fch(x.fin) : '') + '</div>' +
          (c.act ? '<span class="chip c-ok">Con conformidad</span>' : '<span class="chip c-gris">Sin conformidad</span>') + (ab ? '<span class="chip c-nod">' + esc(c.nodCod || 'NOD') + (c.nodDesde ? ' · ' + diasDe(c.nodDesde, hoyI()) + ' d' : '') + '</span>' : '') + (c.enModelo === 'no' ? '<span class="chip c-mod">Modelo sin actualizar</span>' : '') + ((c.fotos || []).length ? '<span class="chip c-gris">' + c.fotos.length + ' foto(s)</span>' : '') + '</button>'; }).join('') : '<p class="nota">' + (L.length ? 'Ningún protocolo coincide con la búsqueda.' : 'Aún no hay protocolos en este proyecto.') + '</p>');
    const i = document.getElementById('cQ'); i.oninput = () => { busca = i.value; const p = i.selectionStart; lista(); const j = document.getElementById('cQ'); j.focus(); try { j.setSelectionRange(p, p); } catch (e) {} };
    app.querySelectorAll('[data-k]').forEach((b) => { b.onclick = () => ficha(b.dataset.k); });
  }

  function ficha(clave) {
    const pr = P[clave]; if (!pr) return lista(); const x = partes(clave), c = pr.conf || {}, ed = PUEDE, bloq = c.nod === 'si' && !!c.nodDesde, F = (c.fotos || []).map((f) => ({ id: f.id, nombre: f.nombre }));
    const sn = (n, v) => '<div class="sino"><label><input type="radio" name="' + n + '" value="si"' + (v === 'si' ? ' checked' : '') + (ed ? '' : ' disabled') + '> Sí</label><label><input type="radio" name="' + n + '" value="no"' + (v === 'no' ? ' checked' : '') + (ed ? '' : ' disabled') + '> No</label></div>';
    const nombre = (esAlias(c.por) ? '' : c.por) || nombreMio();
    history.replaceState(null, '', '?pid=' + encodeURIComponent(PID) + '&p=' + encodeURIComponent(pr.n));
    app.innerHTML = '<button class="bot" id="cAtras" style="flex:none;min-width:0;width:auto;margin:4px 0 8px">← Protocolos</button>' +
      '<div class="tarj" style="cursor:default"><b>' + esc(pr.n) + '</b> <span class="ref">' + esc(x.cod) + '</span><div>' + esc(x.des || '(sin descripción)') + '</div><div class="sub">' + esc(x.sec || 'Sin sector') + (x.ini ? ' · línea base ' + fch(x.ini) + ' al ' + fch(x.fin) : '') + '</div>' + (c.act ? '<div class="sub">Última actualización: ' + esc(new Date(c.act).toLocaleString('es-PE', { dateStyle: 'short', timeStyle: 'short' })) + (c.actPor ? ' · ' + esc(c.actPor) : '') + '</div>' : '') + '</div>' +
      '<form id="cf" onsubmit="return false"><h2>Conformidad</h2>' +
      '<div class="campo"><span class="tit">Tiene NOD pendiente</span>' + sn('nod', c.nod) + '<div class="sub2" data-si="nod"><span>Código de la NOD</span><input type="text" name="nodCod" value="' + esc(c.nodCod || '') + '" placeholder="p. ej. NOD-015"' + (ed ? '' : ' disabled') + '><span>Abierta desde</span><input type="date" name="nodDesde" value="' + esc(c.nodDesde || '') + '"' + (ed && !bloq ? '' : ' disabled') + '>' +
        (bloq ? '<span>Fecha de cierre de la NOD (déjala vacía mientras siga pendiente)</span><input type="date" name="nodCierre" value=""' + (ed ? '' : ' disabled') + '>' : '<input type="hidden" name="nodCierre" value="">') + '</div>' + (c.nod !== 'si' && c.nodCod ? '<p class="nota">NOD ' + esc(c.nodCod) + ' cerrada' + (c.nodCierre ? ' el ' + fch(c.nodCierre) : '') + '.</p>' : '') + '</div>' +
      '<div class="campo"><span class="tit">Partida liberada en campo</span>' + sn('liberada', c.liberada) + '<div class="sub2" data-si="liberada"><span>Persona encargada</span><input type="text" name="liberadaPor" value="' + esc(c.liberadaPor || '') + '" placeholder="Nombre y apellido"' + (ed ? '' : ' disabled') + '></div></div>' +
      '<div class="campo"><label for="cRes">Resultado de la verificación en campo</label><select name="resultado" id="cRes"' + (ed ? '' : ' disabled') + '><option value="">(elige una opción)</option>' + Object.keys(RES).map((k) => '<option value="' + k + '"' + (c.resultado === k ? ' selected' : '') + '>' + RES[k] + '</option>').join('') + '</select></div>' +
      '<div class="campo"><span class="tit">Actualizado en modelo</span>' + sn('enModelo', c.enModelo) + '<p class="mal" data-no="enModelo" style="margin-bottom:0">Se genera una alerta en el Lookahead del CDE para que la partida se actualice en el modelo.</p></div>' +
      '<div class="campo"><label for="cObs">Observaciones de campo</label><textarea name="obs" id="cObs"' + (ed ? '' : ' disabled') + '>' + esc(c.obs || '') + '</textarea></div>' +
      '<div class="campo"><span class="tit">Fotos de obra</span><div class="fotos" id="cFotos"></div>' + (ed ? '<div class="botones"><label class="bot">Tomar foto<input type="file" accept="image/*" capture="environment" data-f="1"></label><label class="bot">Elegir de la galería<input type="file" accept="image/jpeg,image/png,image/webp" multiple data-f="1"></label></div><p class="nota" style="margin-bottom:0">Hasta 12 fotos. Quedan también en Seguimiento de obra › Fotos' + (x.sec ? ', en «' + esc(x.sec) + '»' : '') + '.</p>' : '') + '</div>' +
      '<div class="campo"><label for="cPor">Elaborado por</label><input type="text" name="por" id="cPor" value="' + esc(nombre) + '" placeholder="Nombre y apellido" autocomplete="name"' + (ed ? '' : ' disabled') + '></div></form>' +
      '<p class="mal" id="cMsg"></p>' + (ed ? '<div class="pie"><button class="bot pri" id="cGuarda">Actualizar conformidad</button></div>' : '<p class="nota">Tu nivel de acceso permite ver la conformidad, no llenarla.</p>');
    const f = document.getElementById('cf'), m = document.getElementById('cMsg'), caja = document.getElementById('cFotos'), val = (n) => { const r = f.querySelector('[name=' + n + ']:checked'); return r ? r.value : ''; };
    const ve = () => { app.querySelectorAll('[data-si]').forEach((d) => { d.style.display = val(d.dataset.si) === 'si' ? 'block' : 'none'; }); app.querySelectorAll('[data-no]').forEach((d) => { d.style.display = val(d.dataset.no) === 'no' ? 'block' : 'none'; }); };
    f.addEventListener('change', (e) => { if (!e.target || e.target.type !== 'file') m.textContent = ''; ve(); }); ve();
    const pf = () => { caja.innerHTML = F.map((z, i) => '<div class="foto"><img src="' + BASE + '/fotos/' + encodeURIComponent(z.id) + '" alt="' + esc(z.nombre || 'Foto de obra') + '" loading="lazy">' + (ed ? '<button type="button" data-q="' + i + '" aria-label="Quitar la foto">×</button>' : '') + '</div>').join(''); caja.querySelectorAll('[data-q]').forEach((b) => { b.onclick = () => { F.splice(+b.dataset.q, 1); pf(); }; }); };
    pf();
    app.querySelectorAll('[data-f]').forEach((inp) => { inp.onchange = async () => { const L = Array.from(inp.files || []);
      try { for (let k = 0; k < L.length; k++) { if (F.length >= 12) throw new Error('Caben 12 fotos por conformidad.'); m.textContent = 'Subiendo foto ' + (k + 1) + ' de ' + L.length + '…'; const z = await sube(L[k], x, pr); F.push(z); pf(); } m.textContent = ''; } catch (e) { m.textContent = e.message || 'No se pudo cargar la foto.'; }
      inp.value = ''; }; });
    document.getElementById('cAtras').onclick = () => { history.replaceState(null, '', '?pid=' + encodeURIComponent(PID)); lista(); window.scrollTo(0, 0); };
    const g = document.getElementById('cGuarda'); if (g) g.onclick = async () => {
      const d = { por: f.por.value, actPor: f.por.value, fotos: F, nod: val('nod'), nodCod: f.nodCod.value, nodDesde: f.nodDesde.value, nodCierre: f.nodCierre.value, liberada: val('liberada'), liberadaPor: f.liberadaPor.value, resultado: f.resultado.value, enModelo: val('enModelo'), obs: f.obs.value };
      g.disabled = true; m.textContent = 'Guardando…';
      try { const r = await api(BASE + '/conformidad', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ clave, conf: d }) }); pr.conf = r.conf; try { localStorage.setItem('cde.la.elabora', r.conf.por); } catch (e) {} ficha(clave); document.getElementById('cMsg').textContent = 'Conformidad guardada.'; document.getElementById('cMsg').className = 'nota'; }
      catch (e) { g.disabled = false; m.textContent = e.message || 'No se pudo guardar la conformidad.'; m.scrollIntoView({ block: 'center' }); }
    };
    window.scrollTo(0, 0);
  }

  /** Las fotos del celular pesan mucho: se reducen a 2000 px de lado mayor (JPEG) antes de subirlas; si el navegador no puede, va la original. */
  async function achica(file) {
    try { const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }), k = Math.min(1, 2000 / Math.max(bmp.width, bmp.height)); if (k === 1 && file.size <= 3 * 1048576 && /jpeg|png|webp/.test(file.type)) return file;
      const cv = document.createElement('canvas'); cv.width = Math.round(bmp.width * k); cv.height = Math.round(bmp.height * k); cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height);
      const b = await new Promise((ok) => cv.toBlob(ok, 'image/jpeg', 0.86)); return b || file;
    } catch (e) { return file; }
  }
  async function sube(file, x, pr) {
    const b = await achica(file); if (!/^image\/(jpeg|png|webp)$/.test(b.type || '')) throw new Error('Ese formato de foto no se puede cargar desde este equipo: usa JPG o PNG.'); if (b.size > 12 * 1048576) throw new Error('La foto pesa más de 12 MB.');
    const nombre = (String(file.name || 'foto').replace(/\.[^.]+$/, '') || 'foto') + (b === file ? (/\.[^.]+$/.exec(file.name || '') || ['.jpg'])[0] : '.jpg');
    const r = await api(BASE + '/fotos?ambiente=' + encodeURIComponent(x.sec || '') + '&nombre=' + encodeURIComponent(nombre) + '&nota=' + encodeURIComponent('Conformidad ' + pr.n + ' · ' + [x.cod, x.des].filter(Boolean).join(' · ')), { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: b });
    return { id: r.foto.id, nombre };
  }

  (async () => {
    if (!PID) { app.innerHTML = '<p class="mal">Falta el proyecto en la dirección (…conformidad.html?pid=…). Ábrela desde el Lookahead 4D del visor.</p>'; return; }
    try {
      const [d, p] = await Promise.all([api(BASE), api('/api/proyectos/' + encodeURIComponent(PID)).catch(() => null)]);
      P = (d.config && d.config.protocolos) || {}; PUEDE = !!d.puedeGuardar; QUIEN = d.quien || ''; if (p && p.nombre) document.getElementById('cProy').textContent = (p.codigo ? p.codigo + ' · ' : '') + p.nombre;
      const n = Q.get('p'), k = n && Object.keys(P).find((c) => P[c].n === n); if (k) ficha(k); else lista();
    } catch (e) { app.innerHTML = '<p class="mal">' + esc(e.message) + '</p>' + (e.sesion ? '<a class="bot pri" href="index.html">Ir al CDE a iniciar sesión</a>' : ''); }
  })();
})();
