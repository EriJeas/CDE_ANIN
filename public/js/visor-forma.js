/*
 * VISOR DE AUTODESK FORMA (v0.28.0) · visor-forma.html?pid=&vid=
 *
 * El modelo lo DIBUJA el visualizador de Autodesk con la traducción que Forma ya tiene del archivo (forma-lienzo.html, en un marco
 * aparte): la geometría es la de Forma, completa, sin armar ni aligerar nada en el CDE. Encima van las funciones del visor del CDE,
 * que trabajan con el ÍNDICE DE PARÁMETROS del CDE (las mismas rutas /api/modelos/... que usa visor.js).
 *
 * Regla del proyecto: no reimplementar lo que ya funciona. Por eso:
 *   - los filtros, el resumen y la ficha del elemento son los de visor.js (misma lógica, mismas rutas), cambiando solo a quién se le
 *     pide dibujar: aquí manda sobre el visualizador de Autodesk (aislar / ocultar / colorear / seleccionar / encuadrar);
 *   - Inventario y Planos (PDF) son los de visor-modulos.js, tal cual;
 *   - Filtro con sectores, Tablero (métricas BIM), COBie / Uniclass y Modelos / Planos son los del Visor BIM Federado, tal cual,
 *     por visor-puente.js (que solo necesita el objeto V de abajo).
 * Aún solo en el Visor GIS/BIM (necesitan la geometría propia del CDE): Niveles / Ambientes, Conjuntos e interferencias, Comparar
 * versiones, Flujos hospitalarios e Incidencias.
 *
 * LOS IDS. El índice usa los ids de la base de propiedades de Autodesk (SVF); el visualizador, los de SVF2. forma-lienzo.js trae la
 * correspondencia de Autodesk y aquí se comprueba con los nombres contra el índice (ruta visor-ids) antes de vincular nada: si no
 * coinciden, el modelo se ve, pero las funciones del CDE no se activan (no se muestran datos cruzados).
 */
(function () {
  'use strict';
  const { esc, api, num, ventana, barras } = CDE;
  const Q = new URLSearchParams(location.search), PID = Q.get('pid') || '';
  let VID = Q.get('vid') || '';
  const F = '/api/proyectos/' + encodeURIComponent(PID) + '/forma';
  const $ = (id) => document.getElementById(id);
  const f3 = (n) => (Math.round(n * 1000) / 1000).toLocaleString('es-PE', { minimumFractionDigits: 3, maximumFractionDigits: 3 });
  const DIMS = { modelo: 'Modelo', cat: 'Categoría', fam: 'Familia', tip: 'Tipo', niv: 'Nivel' };
  const srgbLin = (v) => v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  const linSrgb = (v) => v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055;
  const COLOR_SEL = [0.78, 0.63, 0.29];
  const duerme = (ms) => new Promise((ok) => setTimeout(ok, ms));

  // ---------- estado ----------
  let LZ = null;       // window.LIENZO del marco (visualizador de Autodesk)
  if (window.VTEMA) VTEMA.alCambiar((t) => { try { if (LZ && LZ.tema) LZ.tema(t === 'oscuro'); } catch (e) {} });
  let I = null;        // correspondencia de ids { v1, v2 }
  let G = null;        // { elem: [{ e }], porE, nElem }: los elementos del índice (sin geometría propia: la dibuja Autodesk)
  let EL = null;       // { columnas, diccionarios, idx }
  let BASE = null;     // lo que dejan los filtros / aislar (null = todo)
  let VIS = null;      // BASE menos lo oculto (null = todo)
  let OCULTOS = new Set();
  let SEL = null, SUELTO = null;   // elemento del índice seleccionado · pieza seleccionada sin elemento en el índice
  let LISTA = [], PROY = null, QUIEN = null, INFO = null, VINC = null, FANTASMA = false;
  const idsV = (set) => { const out = []; if (!I) return out; for (const e of set) { const d = I.v2(e); if (d > 0) out.push(d); } return out; };

  // ---------- lista de modelos ----------
  async function cargaLista() {
    const [p, qn] = await Promise.all([api('/api/proyectos/' + PID), api('/api/acceso/quien').catch(() => null)]);
    PROY = p; QUIEN = qn;
    $('proyectoNombre').textContent = (p.codigo ? p.codigo + ' · ' : '') + (p.nombre || PID); $('proyectoNombre').title = $('proyectoNombre').textContent;
    if (qn) $('quien').innerHTML = '<span class="av">' + esc((qn.nombre || qn.email || '?').slice(0, 2).toUpperCase()) + '</span><span>' + esc(qn.nombre || qn.email) + '</span>';
    const d = await api(F + '/modelos');
    LISTA = d.modelos.map(m => ({ vid: m.vid, cid: m.cid, contenedor: m.nombre, carpeta: m.carpeta, n: m.n, revision: '', estado: '', archivo: m.archivo, indice: m.estadoIndice === 'listo', vigente: m.vigente }));
    const extDe = (x) => { const m = /\.[A-Za-z0-9]{2,5}$/.exec(x.archivo || ''); return m && !String(x.contenedor || '').toLowerCase().endsWith(m[0].toLowerCase()) ? m[0].toLowerCase() : ''; };
    const grupos = new Map(); for (const x of LISTA) { if (!grupos.has(x.carpeta)) grupos.set(x.carpeta, []); grupos.get(x.carpeta).push(x); }
    const sel = $('selModelo');
    sel.innerHTML = '<option value="">' + (LISTA.length ? 'Elige un modelo traído de Autodesk Forma…' : 'Este proyecto aún no tiene modelos traídos de Autodesk Forma') + '</option>' + [...grupos].map(([carp, L]) => '<optgroup label="' + esc(carp || 'Archivos de proyecto') + '">' + L.map(x => '<option value="' + x.vid + '"' + (x.vid === VID ? ' selected' : '') + '>' + esc(x.contenedor) + esc(extDe(x)) + ' · v' + x.n + (x.vigente ? '' : ' (anterior)') + ' · ' + (x.indice ? 'índice listo' : 'el índice se prepara al abrirlo') + '</option>').join('') + '</optgroup>').join('');
    sel.onchange = () => { if (sel.value) location.href = 'visor-forma.html?pid=' + encodeURIComponent(PID) + '&vid=' + encodeURIComponent(sel.value); };   // otro modelo = página nueva (el visualizador de Autodesk arranca limpio)
    if (VID) abre().catch(falla); else { $('estadoCarga').innerHTML = LISTA.length ? 'Elige un modelo arriba.' : 'Este proyecto aún no tiene modelos traídos de Autodesk Forma.<br><small>Se traen en Integración con otros CDE → Autodesk Forma.</small>'; abreModulo('filtros'); }
  }
  $('btnVolver').onclick = () => { const x = LISTA.find(l => l.vid === VID); location.href = 'index.html#/p/' + PID + (x ? '/c/' + x.cid : ''); };
  $('btnPropio').onclick = () => window.open('visor.html?pid=' + encodeURIComponent(PID) + (VID ? '&vid=' + encodeURIComponent(VID) : ''), '_blank');
  function falla(e) {
    const caja = $('estadoCarga'); caja.classList.remove('oculto', 'lado');
    const cod = e.codigo || (e.datos && e.datos.error) || '', que = cod === 'forma-sin-conexion' || e.status === 401 ? 'Conecta tu cuenta de Autodesk: en el CDE, Integración con otros CDE → Autodesk Forma → Conectar. Después vuelve a abrir este visor.' : e.message;
    caja.innerHTML = esc(que) + '<br><button id="vfOtra" class="mini" style="margin-top:8px">Intentar de nuevo</button>'; $('vfOtra').onclick = () => location.reload();
  }

  // ---------- v0.36.10 · ESPERA: barra de avance, tiempo transcurrido, tiempo que falta (aprox.) y frases de la ANIN ----------
  // Frases tomadas de documentos oficiales de la ANIN (cada una con su fuente, que se muestra debajo). La Visión no se cita: en esos
  // documentos el campo está vacío. Cada 5 frases va la frase que pidió el usuario.
  const FUENTE_TG = { f: 'ANIN · Informe de transferencia de gestión (mayo 2025)', u: 'https://cdn.www.gob.pe/uploads/document/file/8119401/5401811-informe-de-transferencia-de-gestion-2025-pcm-anin-mayo.pdf' };
  const FUENTE_RC = { f: 'ANIN · Informe de rendición de cuentas (marzo 2024)', u: 'https://cdn.www.gob.pe/uploads/document/file/6109393/5401811-informe-de-rendicion-de-cuentas-anin-2024-1-marzo.pdf' };
  const FRASES_ANIN = [
    Object.assign({ t: 'Nuestra misión: contribuir al cierre de la brecha de infraestructura para garantizar la efectiva prestación de servicios públicos.' }, FUENTE_RC),
    Object.assign({ t: '…y dinamizar la economía en beneficio de la población y sus medios de vida, con enfoque territorial, de prevención y de sostenibilidad ambiental.' }, FUENTE_RC),
    Object.assign({ t: 'La Ley N.° 31841 creó la ANIN: un organismo público ejecutor con autonomía funcional, administrativa, técnica y económica.' }, FUENTE_TG),
    Object.assign({ t: 'Nos orientamos a resultados: cada acción apunta a los objetivos institucionales, con calidad y foco en el impacto para la ciudadanía.' }, FUENTE_RC),
    Object.assign({ t: '34 instituciones educativas entregadas en 6 regiones, para más de 16 000 estudiantes.' }, FUENTE_TG),
    Object.assign({ t: 'Tenemos vocación de servicio: escuchamos con empatía y respondemos con respeto y amabilidad.' }, FUENTE_RC),
    Object.assign({ t: '6 establecimientos de salud culminados —entre ellos los hospitales de Sullana, Chulucanas, Yungay y Matucana— para más de 864 000 habitantes.' }, FUENTE_TG),
    Object.assign({ t: 'Trabajamos en equipo: colaboramos, compartimos información y coordinamos esfuerzos con otras áreas.' }, FUENTE_RC),
    Object.assign({ t: '7 soluciones integrales de mitigación ante desastres, en beneficio de más de 90 000 personas.' }, FUENTE_TG),
    Object.assign({ t: 'Somos innovadores: buscamos soluciones nuevas con herramientas tecnológicas y metodologías ágiles.' }, FUENTE_TG),
    Object.assign({ t: '99,9 % de ejecución del presupuesto 2024: S/ 5 224 millones.' }, FUENTE_TG),
    Object.assign({ t: 'Simplificamos los trámites: reducimos pasos y demoras innecesarias.' }, FUENTE_RC)
  ];
  const FRASE_CADA_5 = 'Papitas dueño de LATAM gracias por renovarme';
  let FRASE_N = 0, FRASE_I = 0;   // siguen de una espera a la otra (no vuelve a empezar por la misma frase)
  const siguienteFrase = () => { FRASE_N++; if (FRASE_N % 6 === 0) return { t: FRASE_CADA_5 }; const x = FRASES_ANIN[FRASE_I % FRASES_ANIN.length]; FRASE_I++; return x; };
  const reloj = (ms) => { const sg = Math.max(0, Math.round(ms / 1000)), h = Math.floor(sg / 3600), m = Math.floor((sg % 3600) / 60), x = sg % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0'); };
  /** Un panel de espera dentro de `caja`: html() lo pinta (con la clase .vespera) y se actualiza solo cada segundo; pon(fracción) mueve la barra. */
  function espera(caja, calcula) {
    const t0 = Date.now(); let pct = 0, faltaMs = null, frase = siguienteFrase(), vivo = true;
    const interior = () => {
      const tr = Date.now() - t0, p = Math.round(pct * 100);
      const falta = pct >= 0.03 && tr >= 5000 && faltaMs != null ? 'faltan aprox. ' + reloj(faltaMs) : 'calculando cuánto falta…';
      return '<div class="vbarra" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + p + '"><span style="width:' + p + '%"></span></div>' +
        '<div class="vtiempos"><b>' + p + ' %</b><span>Transcurrido ' + reloj(tr) + ' · ' + falta + '</span></div>' +
        '<div class="vfrase">' + esc(frase.t) + (frase.u ? '<div class="vfuente">Fuente: <a href="' + esc(frase.u) + '" target="_blank" rel="noopener">' + esc(frase.f) + '</a></div>' : '') + '</div>';
    };
    const repinta = () => { if (!vivo) return; if (calcula) try { api0.pon(calcula()); } catch (e) {} const el = caja.querySelector('.vespera'); if (el) el.innerHTML = interior(); };
    const rT = setInterval(repinta, 1000), rF = setInterval(() => { frase = siguienteFrase(); repinta(); }, 8000);
    const api0 = {
      html: () => '<div class="vespera">' + interior() + '</div>',
      pon(f) {
        pct = Math.max(pct, Math.min(0.99, Math.max(0, Number(f) || 0)));   // la barra no retrocede; llega a 100 % al terminar
        const tr = Date.now() - t0;
        if (pct >= 0.03 && tr >= 5000) { const est = tr * (1 - pct) / pct; faltaMs = faltaMs == null ? est : faltaMs * 0.8 + est * 0.2; }   // promedio móvil: no salta a cada aviso
      },
      fin() { vivo = false; clearInterval(rT); clearInterval(rF); }
    };
    return api0;
  }
  // avance total de la preparación del índice: cada paso pesa según lo que suele tardar; un paso sin porcentaje avanza despacio con el tiempo
  const PESO_PASO = { prep: 5, abrir: 10, geo: 30, mallas: 15, indice: 40 };
  const avanceDe = (pasos) => { let s = 0, tot = 0; for (const [k, w] of Object.entries(PESO_PASO)) { tot += w; const x = pasos[k] || {}; if (x.e === 'ok') s += w; else if (x.e === 'va') { if (typeof x.p === 'number') s += w * Math.min(1, x.p > 1 ? x.p / 100 : x.p); else s += w * Math.min(0.9, 1 - Math.exp(-(Date.now() - (x.desde || Date.now())) / 120000)); } } return tot ? s / tot : 0; };

  // ---------- el índice, si el CDE aún no lo tiene: forma-paso.html?solo=indice (el mismo paso de siempre, sin armar geometría) ----------
  const PASOS = [['prep', 'Preparar'], ['abrir', 'Abrir la traducción de Autodesk'], ['geo', 'Traer la geometría'], ['mallas', 'Revisar los elementos'], ['indice', 'Índice de parámetros (en el servidor)']];
  /* v0.35.4 · volver a leer el índice de un modelo que ya lo tiene (sin suprimir ni volver a traer el documento): el mismo paso de siempre, con «rehacer» */
  let REHACER = false;
  async function rehaceIndice() { if (REHACER) return; REHACER = true; try { await preparaIndice(); } finally { REHACER = false; } location.reload(); }
  function preparaIndice() {
    return new Promise((ok, mal) => {
      const caja = $('estadoCarga'), pasos = {}, x = LISTA.find(l => l.vid === VID) || {}, ESP = espera(caja, () => avanceDe(pasos));   // v0.36.10
      const pinta = (extra) => { ESP.pon(avanceDe(pasos)); caja.classList.remove('oculto'); caja.classList.add('lado'); caja.innerHTML = '<b>' + esc(x.contenedor || x.archivo || 'Modelo') + '</b><br><small>' + (REHACER ? 'El CDE vuelve a leer el índice de parámetros de este modelo con la base de propiedades de Autodesk. No se arma geometría ni se pide una traducción nueva. Tarda unos minutos; al terminar, el visor se recarga.' : INFO && INFO.reordenar ? 'El índice de este modelo se ordenó con una regla anterior: el CDE lo vuelve a ordenar (las líneas de centro pasan a ser elementos, como en Forma). No se arma geometría. Tarda unos minutos, una sola vez.' : 'Primera vez que se abre: el CDE arma su índice de parámetros con la base de propiedades de Autodesk (no se arma geometría). Tarda unos minutos; después abre directo.') + '</small><div class="fpasos">' + PASOS.map(([k, t]) => { const s = pasos[k] || {}; return '<div class="fpaso ' + (s.e || '') + '"><i>' + (s.e === 'ok' ? '✓' : s.e === 'mal' ? '✗' : s.e === 'va' ? '…' : '·') + '</i> ' + t + (s.t ? ' <small>' + esc(s.t) + '</small>' : '') + (s.e === 'va' && typeof s.p === 'number' ? ' <small>' + Math.round(s.p * 100) + ' %</small>' : '') + '</div>'; }).join('') + '</div>' + ESP.html() + (extra || ''); };
      const ifr = document.createElement('iframe'); ifr.id = 'fpaso'; ifr.title = 'Preparando el índice del modelo';
      const oye = (ev) => {
        const m = ev.data; if (ev.origin !== location.origin || !m || !m.cdePaso || m.vid !== VID) return;
        if (m.k) { pasos[m.k] = { e: m.e, t: m.t, p: m.p, desde: (pasos[m.k] && pasos[m.k].desde) || Date.now() }; pinta(); }
        if (m.fin) {
          window.removeEventListener('message', oye); ESP.fin();
          if (m.ok) { ifr.remove(); caja.classList.remove('lado'); ok(); return; }
          for (const k of Object.keys(pasos)) if (pasos[k].e === 'va') pasos[k].e = 'mal';
          ifr.remove(); caja.classList.remove('lado');
          mal(Object.assign(new Error(m.status === 403 ? 'El índice de este modelo aún no está en el CDE y tu nivel de acceso no permite prepararlo: pídeselo a un miembro del proyecto (basta con que lo abra una vez aquí).' : m.error || 'No se pudo preparar el índice.'), { codigo: m.codigo, status: m.status }));
        }
      };
      window.addEventListener('message', oye);
      ifr.src = 'forma-paso.html?pid=' + encodeURIComponent(PID) + '&vid=' + encodeURIComponent(VID) + '&solo=indice' + (REHACER ? '&rehacer=1' : '');
      document.body.appendChild(ifr); pinta();
    });
  }

  // ---------- abrir el modelo ----------
  async function abre() {
    const caja = $('estadoCarga'); caja.classList.remove('oculto', 'lado'); caja.textContent = 'Consultando el modelo…';
    INFO = await api(F + '/modelos/' + encodeURIComponent(VID) + '/visor-forma');
    let avisoIdx = '';   // v0.36.2: si el índice no cabe en la memoria del servidor, el modelo se abre igual (sin las funciones del CDE) y se dice por qué
    if (!INFO.indice) { try { await preparaIndice(); } catch (e) { if (e.codigo !== 'sin-memoria') throw e; avisoIdx = e.message; } INFO = await api(F + '/modelos/' + encodeURIComponent(VID) + '/visor-forma'); }
    caja.classList.remove('lado'); caja.textContent = 'Abriendo el visualizador de Autodesk…';
    const ifr = document.createElement('iframe'); ifr.id = 'lienzoForma'; ifr.title = 'Visualizador de Autodesk';
    await new Promise((ok, mal) => { ifr.onload = ok; ifr.onerror = () => mal(new Error('No se pudo abrir el lienzo.')); ifr.src = 'forma-lienzo.html?v=361'; document.body.appendChild(ifr); });
    LZ = ifr.contentWindow.LIENZO; if (!LZ) throw new Error('El lienzo no se inició.');
    LZ.alGeometria = () => { GEO = 1; pintaCifras(); };
    // v0.36.10 · mientras Autodesk entrega el modelo: barra, tiempos y frases (el texto de la fase va arriba)
    const ESP2 = espera(caja), fase2 = (t) => { const el = caja.querySelector('.vfase'); if (el) el.textContent = t; else caja.innerHTML = '<div class="vfase">' + esc(t) + '</div>' + ESP2.html(); };
    caja.innerHTML = ''; caja.classList.add('conespera');
    LZ.alAvance = (p) => { if (GEO < 1) { GEO = Math.min(0.99, p); pintaCifras(); } if (!caja.classList.contains('oculto') && caja.dataset.fase === 'geo') { ESP2.pon(p); fase2('Autodesk entrega la geometría… ' + Math.round(p * 100) + ' %'); } };
    caja.dataset.fase = 'geo'; fase2('Autodesk entrega el modelo…');
    let r; try { r = await LZ.abre({ urn: INFO.urn, region: INFO.region }); } finally { ESP2.fin(); caja.classList.remove('conespera'); }
    try { LZ.fantasma(FANTASMA); } catch (e) {}   // v0.36.1: la silueta de Autodesk sigue al botón «Silueta» del CDE (apagada salvo que se pida)
    try { if (LZ.tema && window.VTEMA) LZ.tema(VTEMA.lee() === 'oscuro'); } catch (e) {}
    try { if (LZ.modelo && LZ.modelo.isLoadDone && LZ.modelo.isLoadDone()) GEO = 1; } catch (e) {}
    caja.dataset.fase = ''; caja.textContent = 'Leyendo el índice del CDE…';
    if (INFO.indice) { try { EL = await api('/api/modelos/' + PID + '/' + VID + '/elementos'); EL.idx = new Map(EL.columnas.e.map((e, i) => [e, i])); } catch (e) { EL = null; } }
    // los ids: se elige la lectura de la correspondencia que coincide con los nombres del índice; si ninguna coincide, no se vincula
    let aviso = '';
    I = LZ.I;
    const P = LZ.piezas(400);
    if (!EL) aviso = avisoIdx || 'Este modelo aún no tiene índice en el CDE: se ve el modelo, pero las funciones del CDE no están activas.';
    else if (!I) aviso = 'El visualizador de Autodesk no entregó la correspondencia de identificadores: se ve el modelo, pero las funciones del CDE no se activan para no mostrar datos cruzados.';
    else {
      const pares = (M) => P.muestra.map((d2) => { const fila = [M.v1(d2), LZ.nombreDe(d2)]; let p2 = d2; for (let k = 0; k < 6; k++) { const pa = LZ.padreDe(p2); if (!pa) break; const p1 = M.v1(pa), pn = LZ.nombreDe(pa); if (p1 > 0 && pn) fila.push(p1, pn); p2 = pa; } return fila; }).filter(f => f[0] > 0 && f[1]);
      const vale = (v) => !(v.total >= 20 && v.coinciden / v.total < 0.8);
      let VI = await api(F + '/modelos/' + encodeURIComponent(VID) + '/visor-ids', { json: { pares: pares(I) } });
      if (I.otra && !(VI.total >= 20 && VI.coinciden / VI.total >= 0.8)) { const VB = await api(F + '/modelos/' + encodeURIComponent(VID) + '/visor-ids', { json: { pares: pares(I.otra) } }); if (VB.coinciden > VI.coinciden) { I = I.otra; VI = VB; } }
      if (!vale(VI)) { aviso = 'Los identificadores del visualizador de Autodesk no coinciden con los del índice del CDE (' + VI.coinciden + ' de ' + VI.total + ' nombres): se ve el modelo, pero las funciones del CDE no se activan para no mostrar datos cruzados.'; EL = null; }
      INFO.ids = VI;
    }
    if (EL) {
      G = { elem: EL.columnas.e.map(e => ({ e })), porE: new Map(EL.columnas.e.map((e, i) => [e, i])), nElem: EL.columnas.e.length, posiciones: [], meta: { modelo: INFO.archivo || '' }, ambientes: new Set() };
      { const C = EL.columnas, D = EL.diccionarios; for (let i = 0; i < C.e.length; i++) if (ROOM_RE.test(String(D.cat[C.cat[i]] || '').trim())) G.ambientes.add(C.e[i]); }
      // el vínculo: de una muestra de piezas con geometría, cuántas llegan (ellas o un antecesor) a un elemento del índice
      let con = 0; const sin = [], sinIds = [];
      for (const d of P.muestra) { if (elementoDePieza(d) != null) con++; else { if (sin.length < 12) sin.push(LZ.nombreDe(d) || ('id ' + d)); sinIds.push(d); } }
      VINC = { piezas: P.total, muestra: P.muestra.length, con, sin, sinIds, aux: 0, cats: [] };
      // v0.28.2 · de las piezas sin elemento, cuáles son líneas auxiliares (ejes, líneas de centro): el índice las deja fuera a propósito y no cuentan como fallo del vínculo
      if (sinIds.length) try {
        const R = await api(F + '/modelos/' + encodeURIComponent(VID) + '/visor-diagnostico', { json: { ids: sinIds.map(d => I.v1(d)).filter(x => x > 0) } }), cats = new Map();
        const de = new Map((R.filas || []).map(x => [x.e, x])), queda = [], quedaIds = [];
        for (const d of sinIds) { const r = de.get(I.v1(d)); if (r && r.aux) { VINC.aux++; cats.set(r.cat, (cats.get(r.cat) || 0) + 1); } else { quedaIds.push(d); if (queda.length < 12) queda.push((LZ.nombreDe(d) || ('id ' + d)) + (r && r.cat ? ' (' + r.cat + ')' : '')); } }
        VINC.sin = queda; VINC.sinIds = quedaIds; VINC.cats = [...cats];
      } catch (e) { console.warn('diagnóstico del vínculo', e); }
    } else { G = null; VINC = null; }
    CIFRAS = (EL ? num(EL.columnas.e.length) + ' elementos en el índice · ' : '') + num(P.total) + ' elementos con geometría · ' + (INFO.archivo || '') + ' · v' + (INFO.version || '?') + ' de Forma'; pintaCifras();
    pintaVinculo(aviso);
    if (aviso) { caja.classList.add('lado'); caja.innerHTML = esc(aviso) + '<br><button id="vfCierra" class="mini" style="margin-top:8px">Entendido</button>'; $('vfCierra').onclick = () => caja.classList.add('oculto'); } else caja.classList.add('oculto');
    LZ.alSeleccionar = alSeleccionarEnVisor;
    FILTROS.length = 0; PARAMS = null; selecciona(null, true);
    abreModulo(MODULO && MODULOS[MODULO] ? MODULO : 'filtros', true);
    V.alCargarModelo.forEach(f => { try { f(); } catch (e) { console.warn(e); } });
    // v0.30.1: el índice entero YA NO se adelanta al abrir el modelo (en un modelo grande cargaba al servidor sin que nadie lo hubiera pedido): se pide al abrir un módulo que lo use
  }
  // v0.28.1 · mientras Autodesk sigue entregando geometría (las líneas y los vidrios llegan al final) la cabecera lo dice: el modelo aún no está completo
  let CIFRAS = '', GEO = 0;
  function pintaCifras() { const c = $('cifras'); if (!c) return; c.innerHTML = (GEO < 1 ? '<b style="color:var(--ambar)">⏳ Autodesk sigue entregando geometría… ' + Math.round(GEO * 100) + ' %</b> · ' : '<span style="color:var(--verde)">✓ geometría completa</span> · ') + esc(CIFRAS); c.title = c.textContent; }
  /** v0.28.1 · De las piezas de la muestra sin elemento: su cadena de antecesores y lo que el índice dice de cada uno (texto para copiar). */
  async function diagnosticoVinculo() {
    const cad = VINC.sinIds.slice(0, 10).map(d => { const c = []; let p = d; for (let k = 0; k < 9 && p > 0; k++) { c.push([p, I.v1(p), LZ.nombreDe(p).slice(0, 36)]); p = LZ.padreDe(p); } return c; });
    const pedir = [...new Set(cad.flatMap(c => c.map(x => x[1])).filter(x => x > 0))];
    const R = await api(F + '/modelos/' + encodeURIComponent(VID) + '/visor-diagnostico', { json: { ids: pedir } }), de = new Map((R.filas || []).map(x => [x.e, x]));
    return ['Visor de Autodesk Forma · ' + (INFO.archivo || '') + ' · v' + INFO.version + ' de Forma · ids ' + I.tipo + ' · árbol ' + (R.arbol || '-') + ' · regla ' + (R.reglaElem || '-') + (R.soloIndice ? ' · solo índice' : ''),
      'Índice: ' + JSON.stringify(R.clases || {}) + ' · elementos ' + EL.columnas.e.length + ' · objetos del visualizador ' + VINC.piezas + ' · muestra ' + VINC.con + ' de ' + VINC.muestra + ' vinculados',
      ...cad.map((c, i) => (i + 1) + ') ' + c.map(x => { const r = de.get(x[1]); return '[' + x[0] + '→' + x[1] + ' «' + x[2] + '» ' + (x[1] <= 0 ? 'SIN CORRESPONDENCIA' : !r || r.falta ? 'NO ESTÁ' : 'clase ' + r.clase + (r.icono ? ' icono «' + r.icono + '»' : '') + ' cat «' + r.cat + '»' + (r.anc ? ' anc ' + r.anc : '')) + ']'; }).join(' ← '))].join('\n');
  }
  /** De una pieza del visualizador (id SVF2) a su elemento del índice: ella misma o su primer antecesor que lo sea. null si ninguno. */
  function elementoDePieza(d) {
    if (!EL || !I || !LZ) return null;
    for (let k = 0; d > 0 && k < 60; k++) { const e = I.v1(d); if (e > 0 && EL.idx.has(e)) return e; d = LZ.padreDe(d); }
    return null;
  }
  function pintaVinculo(aviso) {
    const b = $('vinculo'); b.classList.remove('oculto');
    const base = VINC ? VINC.muestra - (VINC.aux || 0) : 0, pct = VINC && base ? Math.round(100 * VINC.con / base) : (VINC && VINC.muestra ? 100 : 0), bien = !aviso && VINC && pct >= 98;
    b.classList.toggle('reducida', !bien);
    b.textContent = aviso ? '⚠ Sin vínculo con el índice' : (bien ? '✓ ' : '⚠ ') + 'Vínculo con el índice: ' + pct + ' %';
    b.title = 'Geometría: la de Autodesk Forma, completa. Datos: el índice de parámetros del CDE. Pulsa para ver el detalle.';
    b.onclick = () => {
      const fila = (a, t) => '<tr><td style="text-align:right;padding-right:8px;white-space:nowrap"><b>' + a + '</b></td><td>' + t + '</td></tr>';
      ventana('Geometría y datos de este modelo', '<div class="tfid"><p><b>Geometría:</b> la dibuja el visualizador de Autodesk con la traducción de Forma (versión ' + esc(String((INFO || {}).version || '?')) + '). El CDE no arma, simplifica ni omite nada.</p><p><b>Datos:</b> el índice de parámetros del CDE.</p>' +
        (aviso ? '<div class="aviso ambar">' + esc(aviso) + '</div>' : '<table>' + fila(num(EL.columnas.e.length), 'elementos en el índice del CDE') + fila(num(VINC.piezas), 'elementos con geometría en el modelo de Autodesk') + fila(num(VINC.con) + ' de ' + num(base), 'objetos de la muestra que llegan a un elemento del índice (<b>' + pct + ' %</b>)') + (VINC.aux ? fila(num(VINC.aux) + ' de ' + num(VINC.muestra), 'objetos de la muestra que son <b>líneas auxiliares</b> (' + VINC.cats.map(c => esc(c[0]) + ': ' + c[1]).join(', ') + '). Por regla del índice no son elementos, igual que en el complemento de Navisworks: se dibujan, pero no entran en filtros ni conteos') : '') +
          (INFO.ids ? fila(INFO.ids.coinciden + ' de ' + INFO.ids.total, 'nombres que coinciden entre el visualizador y el índice (comprobación de identificadores, ' + esc(I.tipo) + ')') : '') + '</table>' +
          (VINC.sin.length ? '<p class="pista" style="margin-top:8px">Objetos de la muestra sin elemento en el índice (se ven, pero no responden a los filtros; al pulsarlos se muestran las propiedades de Autodesk): ' + VINC.sin.map(esc).join(' · ') + '</p>' : '<p class="pista" style="margin-top:8px">Todos los objetos de la muestra están vinculados a su elemento.</p>') + (VINC.sinIds.length ? '<p style="margin-top:8px"><button class="mini" id="vdHaz">Diagnóstico de los objetos sin vincular</button> <button class="mini oculto" id="vdCopia">Copiar</button></p><textarea id="vdTxt" class="oculto" readonly style="width:100%;height:150px;font:11px monospace"></textarea>' : '')) + '</div>', { ancho: 620, alto: 460 });
      const bh = document.getElementById('vdHaz'); if (bh) bh.onclick = async () => { const t = document.getElementById('vdTxt'), bc = document.getElementById('vdCopia'); bh.disabled = true; t.classList.remove('oculto'); t.value = 'Consultando…'; try { t.value = await diagnosticoVinculo(); bc.classList.remove('oculto'); bc.onclick = () => { t.select(); try { navigator.clipboard.writeText(t.value); } catch (e) { document.execCommand('copy'); } bc.textContent = 'Copiado'; }; } catch (e) { t.value = 'No se pudo armar: ' + e.message; } bh.disabled = false; };
    };
  }

  // ---------- visibilidad y colores (sobre el visualizador de Autodesk) ----------
  function aplicaVis() {
    if (LZ && I && G && G.ambientes && G.ambientes.size) { const fuera = []; if (!MOSTRAR_AMB) for (const e of G.ambientes) if (!BASE || !BASE.has(e)) fuera.push(e); if (fuera.length || AMB_FUERA) { AMB_FUERA = fuera.length; setTimeout(() => { try { LZ.ocultaAparte(idsV(fuera)); } catch (e) {} }, 0); } }
    VIS = BASE ? new Set(BASE) : null;
    if (OCULTOS.size && G) { VIS = VIS || new Set(EL.columnas.e); for (const e of OCULTOS) VIS.delete(e); }
    if (LZ && I) LZ.visibles(BASE ? idsV(BASE) : null, OCULTOS.size ? idsV(OCULTOS) : null);
  }
  function muestraSolo(set, encuadrar) { BASE = set ? new Set(set) : null; aplicaVis(); pintaEstadoFiltros(); if (encuadrar && VIS) encuadra(cajaDe(VIS)); }
  /** En este visor no hay cajas propias: «la caja de un conjunto» es el conjunto mismo, y encuadrar se lo pide al visualizador. */
  function cajaDe(set) { const ids = [...(set || [])], cero = { x: 0, y: 0, z: 0, length: () => 0 }; return { __ids: ids, isEmpty: () => !ids.length, getSize: () => cero, getCenter: () => cero }; }
  function encuadra(caja) { if (!LZ || !I) return; if (caja && caja.__ids) LZ.encuadra(idsV(caja.__ids)); else LZ.encuadra(null); }
  let AMB_FUERA = 0;
  let TINTES = new Map();   // e -> rgb lineal (igual que en visor.js: lo que escriben «colorear por» y los módulos)
  let rafT = 0;
  function aplicaTintes() {
    if (!LZ || !I || rafT) return;
    rafT = requestAnimationFrame(() => { rafT = 0; const pares = []; for (const [e, c] of TINTES) { const d = I.v2(e); if (d > 0) pares.push([d, [linSrgb(c[0]), linSrgb(c[1]), linSrgb(c[2])]]); } LZ.colores(pares); });
  }
  const PALETA = ['#c8a24a', '#5aa9e6', '#7fc47f', '#e07a6a', '#b58bd8', '#f0b640', '#4fd1c5', '#e68ac0', '#9ab0c0', '#d4a373', '#8ecae6', '#ffafcc', '#a7c957', '#f4a261', '#90be6d', '#577590'];
  const hexLin = (h) => [1, 3, 5].map(i => srgbLin(parseInt(h.slice(i, i + 2), 16) / 255));
  let COLOREAR = '', COLOREAR_LEY = new Map();
  function coloreaPor(dim) {
    COLOREAR = dim; TINTES = new Map();
    if (dim && EL) { const C = EL.columnas, D = EL.diccionarios, mapa = new Map(); for (let i = 0; i < C.e.length; i++) { const k = D[dim][C[dim][i]]; if (!mapa.has(k)) mapa.set(k, hexLin(PALETA[mapa.size % PALETA.length])); TINTES.set(C.e[i], mapa.get(k)); } COLOREAR_LEY = mapa; }
    aplicaTintes(); pintaLeyenda();
  }
  function pintaLeyenda() { const l = $('leyendaColor'); if (!l) return; if (!COLOREAR) { l.innerHTML = ''; return; } const it = [...COLOREAR_LEY.keys()].slice(0, 40); l.innerHTML = it.map((k, i) => '<span><i style="background:' + PALETA[i % PALETA.length] + '"></i>' + esc(k || '(vacío)') + '</span>').join('') + (COLOREAR_LEY.size > 40 ? '<span class="pista">… ' + (COLOREAR_LEY.size - 40) + ' más</span>' : ''); }

  // ---------- filtros (los de visor.js: misma lógica y mismas rutas del índice) ----------
  const FILTROS = [];
  let PARAMS = null, NF = 0;
  async function parametros() { if (!PARAMS) PARAMS = await api('/api/modelos/' + PID + '/' + VID + '/parametros'); return PARAMS; }
  function pasaFiltro(f) {
    if (f.tipo === 'grupo') { if (!f.valores.size) return null; const out = new Set(); for (const x of (f.lista || [])) if (f.valores.has(x.value)) for (const e of x.ids) out.add(e); return out; }
    if (f.tipo === 'dim') { if (!f.valores.size) return null; const C = EL.columnas, D = EL.diccionarios, out = new Set(); for (let i = 0; i < C.e.length; i++) if (f.valores.has(D[f.dim][C[f.dim][i]])) out.add(C.e[i]); return out; }
    if (!f.valores.size && !f.vacio) return null;
    const out = new Set(); for (const v of f.valores) for (const e of (f.cache.get(v) || [])) out.add(e); if (f.vacio) for (const e of (f.cache.get('__vacio__') || [])) out.add(e);
    return out;
  }
  function pasanTodos(sin) {
    let out = null;
    for (const f of FILTROS) { if (f === sin) continue; const s = pasaFiltro(f); if (!s) continue; if (!out) out = new Set(s); else for (const e of out) if (!s.has(e)) out.delete(e); }
    return out;
  }
  async function cargaValoresParam(f) {
    const qs = new URLSearchParams({ param: f.param.id, conCero: '1' });
    for (const g of FILTROS) if (g !== f && g.tipo === 'dim' && g.valores.size) qs.set(g.dim, [...g.valores].join('\u0001'));
    const r = await api('/api/modelos/' + PID + '/' + VID + '/valores?' + qs);
    f.lista = r.valores;
  }
  async function elementosConValor(f, v) {
    if (f.cache.has(v)) return f.cache.get(v);
    const qs = new URLSearchParams({ param: f.param.id }); if (v === '__vacio__') qs.set('vacio', '1'); else qs.set('valores', v);
    const r = await api('/api/modelos/' + PID + '/' + VID + '/elementos-con?' + qs); const s = new Set(r.e); f.cache.set(v, s); return s;
  }
  function recalcula(encuadrar) {
    if (!G || !EL) return;
    const s = pasanTodos(null);
    BASE = s ? new Set(s) : null; aplicaVis();
    pintaFiltros(); pintaEstadoFiltros();
    if (encuadrar && VIS && FILTROS.some(f => f.valores.size || f.vacio)) encuadra(cajaDe(VIS));
    V.alRecalcular.forEach(fn => { try { fn(); } catch (e) { console.warn(e); } });
  }
  function pintaEstadoFiltros() { const n = $('filtrosN'); if (!n) return; const act = FILTROS.filter(f => f.valores.size || f.vacio).length; n.textContent = (VIS ? num(VIS.size) + ' de ' : '') + num(G ? G.nElem : 0) + ' elementos' + (act ? ' · ' + act + ' filtro(s)' : '') + (OCULTOS.size ? ' · ' + OCULTOS.size + ' ocultos' : ''); }
  async function anadeFiltro(def) {
    const f = Object.assign({ id: ++NF, valores: new Set(), vacio: false, cache: new Map(), lista: null, q: '' }, def);
    FILTROS.push(f);
    if (f.tipo === 'param') await cargaValoresParam(f);
    pintaFiltros(); return f;
  }
  function quitaFiltro(f) { const i = FILTROS.indexOf(f); if (i >= 0) FILTROS.splice(i, 1); recalcula(false); }
  async function alternaValor(f, v, si) {
    if (si) { if (f.tipo === 'param') await elementosConValor(f, v); f.valores.add(v); } else f.valores.delete(v);
    if (f.tipo === 'grupo') { f.cache.set(v, new Set(((f.lista || []).find(x => x.value === v) || { ids: [] }).ids)); }
    recalcula(true);
  }
  function cuentaDim(dim, sinFiltroDe) {
    const base = pasanTodos(sinFiltroDe), C = EL.columnas, D = EL.diccionarios, cuenta = new Map();
    for (let i = 0; i < C.e.length; i++) { if (base && !base.has(C.e[i])) continue; const k = D[dim][C[dim][i]]; cuenta.set(k, (cuenta.get(k) || 0) + 1); }
    return [...cuenta.entries()].sort((a, b) => b[1] - a[1]);
  }
  let DIM = 'cat';
  function pintaFiltros() {
    if ((MODULO !== 'filtros' && MODULO !== 'sectores') || !$('filtrosLista') || !EL) return;
    const cont = $('filtrosLista');
    cont.innerHTML = FILTROS.map(f => {
      const titulo = f.tipo === 'dim' ? DIMS[f.dim] : f.tipo === 'grupo' ? f.titulo : f.param.nombre;
      let vals;
      if (f.tipo === 'grupo') vals = (f.lista || []).map(x => ({ v: x.value, n: x.ids.length }));
      else if (f.tipo === 'dim') { const fd = FILTROS.find(g => g.tipo === 'dim' && g.dim === f.dim); vals = cuentaDim(f.dim, fd).map(([v, n]) => ({ v, n })); }
      else vals = (f.lista || []).map(x => ({ v: x.v, n: x.n, hueco: x.hueco }));
      const q = (f.q || '').toLowerCase(); if (q) vals = vals.filter(x => String(x.v).toLowerCase().includes(q));
      const marcados = vals.filter(x => f.valores.has(x.v)), resto = vals.filter(x => !f.valores.has(x.v));
      const fila = (x) => '<label class="val' + (x.hueco ? ' hueco' : '') + '"><input type="checkbox" data-f="' + f.id + '" data-v="' + esc(x.v) + '"' + (f.valores.has(x.v) ? ' checked' : '') + '><span title="' + esc(x.v) + '">' + esc(x.v || '(vacío)') + '</span><i>' + num(x.n) + '</i></label>';
      return '<div class="filtro" data-f="' + f.id + '"><div class="ft"><b title="' + esc(titulo) + '">' + esc(titulo) + '</b><span class="pista">' + (f.valores.size ? f.valores.size + ' ✓' : '') + '</span><button data-limpia="' + f.id + '" title="Quitar valores">○</button><button data-quita="' + f.id + '" title="Quitar filtro">✕</button></div>' +
        '<input data-q="' + f.id + '" placeholder="Buscar valor…" value="' + esc(f.q || '') + '" style="margin:4px 0;padding:3px 6px;font-size:12px">' +
        '<div class="vals">' + marcados.map(fila).join('') + (f.tipo === 'param' ? '<label class="val hueco"><input type="checkbox" data-f="' + f.id + '" data-v="__vacio__"' + (f.vacio ? ' checked' : '') + '><span>(sin valor)</span><i></i></label>' : '') + resto.slice(0, 400).map(fila).join('') + (resto.length > 400 ? '<div class="pista">… ' + (resto.length - 400) + ' valores más: usa el buscador</div>' : '') + '</div></div>';
    }).join('') || '<p class="pista">Sin filtros. Pulsa <b>+ Añadir filtro</b> y elige un parámetro: aparecen sus valores con el número de elementos; marca los que quieras ver.</p>';
    cont.querySelectorAll('input[type=checkbox]').forEach(ch => ch.onchange = () => { const f = FILTROS.find(x => x.id === +ch.dataset.f); if (ch.dataset.v === '__vacio__') { f.vacio = ch.checked; if (ch.checked) elementosConValor(f, '__vacio__').then(() => recalcula(true)); else recalcula(true); } else alternaValor(f, ch.dataset.v, ch.checked); });
    cont.querySelectorAll('input[data-q]').forEach(i => i.oninput = () => { const f = FILTROS.find(x => x.id === +i.dataset.q); f.q = i.value; const pos = i.selectionStart; pintaFiltros(); const j = $('filtrosLista').querySelector('input[data-q="' + f.id + '"]'); if (j) { j.focus(); j.setSelectionRange(pos, pos); } });
    cont.querySelectorAll('button[data-quita]').forEach(b => b.onclick = () => quitaFiltro(FILTROS.find(x => x.id === +b.dataset.quita)));
    cont.querySelectorAll('button[data-limpia]').forEach(b => b.onclick = () => { const f = FILTROS.find(x => x.id === +b.dataset.limpia); f.valores.clear(); f.vacio = false; recalcula(false); });
    const fd = FILTROS.find(g => g.tipo === 'dim' && g.dim === DIM), items = cuentaDim(DIM, fd).slice(0, 300);
    const l = $('barrasDim'); if (l) {
      l.innerHTML = barras(items, fd && fd.valores.size === 1 ? [...fd.valores][0] : '', null);
      l.querySelectorAll('.barra[data-k]').forEach(b => b.onclick = async () => { let f = fd; if (!f) f = await anadeFiltro({ tipo: 'dim', dim: DIM }); if (f.valores.has(b.dataset.k)) f.valores.delete(b.dataset.k); else f.valores.add(b.dataset.k); recalcula(true); });   // v0.29.1: cada clic suma o quita (varias a la vez)
      if (fd) l.querySelectorAll('.barra[data-k]').forEach(b => b.classList.toggle('activa', fd.valores.has(b.dataset.k)));
    }
    V.alPintarFiltros.forEach(fn => { try { fn(cont); } catch (e) { console.warn(e); } });
  }
  async function selectorParametro(ancla, alElegir) {
    const P = await parametros(), lista = Array.isArray(P) ? P : (P.parametros || []);
    const grupos = new Map(); for (const p of lista) { if (/^●/.test(p.nombre)) continue; const i = p.nombre.indexOf(' / '); const g = i > 0 ? p.nombre.slice(0, i) : 'Otros'; if (!grupos.has(g)) grupos.set(g, []); grupos.get(g).push(p); }
    const d = document.createElement('div'); d.className = 'selparam'; const r = ancla.getBoundingClientRect(); d.style.left = Math.min(r.left, innerWidth - 340) + 'px'; d.style.top = Math.min(r.bottom + 4, innerHeight - 390) + 'px';
    d.innerHTML = '<input placeholder="Buscar parámetro…"><div class="lista"></div>'; document.body.appendChild(d);
    const pinta = (q) => {
      q = (q || '').toLowerCase(); let h = '';
      const norm = Object.entries(DIMS).filter(([k, n]) => !q || n.toLowerCase().includes(q)); if (norm.length) h += '<div class="g">Normalizado</div>' + norm.map(([k, n]) => '<div class="o" data-dim="' + k + '">● ' + n + '</div>').join('');
      for (const [g, ps] of [...grupos.entries()].sort((a, b) => a[0].localeCompare(b[0], 'es'))) { const f = ps.filter(p => !q || p.nombre.toLowerCase().includes(q)); if (!f.length) continue; h += '<div class="g">' + esc(g) + '</div>' + f.slice(0, 200).map(p => '<div class="o" data-p="' + p.id + '" title="' + esc(p.nombre) + '">' + esc(p.nombre.slice(p.nombre.indexOf(' / ') > 0 ? p.nombre.indexOf(' / ') + 3 : 0)) + '</div>').join(''); }
      d.querySelector('.lista').innerHTML = h || '<div class="o pista">Nada coincide.</div>';
      d.querySelectorAll('.o[data-dim]').forEach(o => o.onclick = () => { cierra(); alElegir({ tipo: 'dim', dim: o.dataset.dim }); });
      d.querySelectorAll('.o[data-p]').forEach(o => o.onclick = () => { cierra(); const p = lista.find(x => x.id === +o.dataset.p); alElegir({ tipo: 'param', param: p }); });
    };
    const cierra = () => { d.remove(); document.removeEventListener('mousedown', fuera); };
    const fuera = (e) => { if (!d.contains(e.target)) cierra(); };
    setTimeout(() => document.addEventListener('mousedown', fuera), 0);
    d.querySelector('input').oninput = (e) => pinta(e.target.value); pinta(''); d.querySelector('input').focus();
  }

  // ---------- paneles y módulos ----------
  let MODULO = '';
  const herr = (k) => document.querySelector('.herramientas button[data-h="' + k + '"]');
  function panel(titulo, html) { $('ptitulo').textContent = titulo; $('pcuerpo').innerHTML = html; $('panel').classList.remove('oculto'); return $('pcuerpo'); }
  function cierraPanel() { $('panel').classList.add('oculto'); MODULO = ''; document.querySelectorAll('.carril .mod').forEach(m => m.classList.remove('activo')); }
  $('pcerrar').onclick = cierraPanel;
  (function arrastrePanel() { const p = $('panel'), cab = $('pcab'); let a = null; cab.addEventListener('mousedown', (e) => { if (e.target.tagName === 'BUTTON') return; a = { x: e.clientX - p.offsetLeft, y: e.clientY - p.offsetTop }; e.preventDefault(); document.body.classList.add('arrastrando'); const lz = $('lienzoForma'); if (lz) lz.style.pointerEvents = 'none'; }); window.addEventListener('mousemove', (e) => { if (!a) return; p.style.left = Math.max(0, e.clientX - a.x) + 'px'; p.style.top = Math.max(48, e.clientY - a.y) + 'px'; }); window.addEventListener('mouseup', () => { a = null; const lz = $('lienzoForma'); if (lz) lz.style.pointerEvents = ''; }); })();
  // las ventanas del CDE se arrastran por encima del marco del visualizador: mientras se arrastra o se agranda una, el marco no captura el ratón
  document.addEventListener('mousedown', (e) => { if (e.target.closest && e.target.closest('.ventana, .flota')) { const lz = $('lienzoForma'); if (lz) { lz.style.pointerEvents = 'none'; const suelta = () => { lz.style.pointerEvents = ''; window.removeEventListener('mouseup', suelta); }; window.addEventListener('mouseup', suelta); } } }, true);
  const MODULOS = {}, CON_INDICE = { sectores: 'Filtro Sectores', mbim: 'Tablero (métricas BIM)', cobie: 'COBie / Uniclass', modplanos: 'Modelos / Planos' };
  function abreModulo(m, silencioso) {
    if (m === 'elemento') { const p = $('panelEl'); if (!silencioso && !p.classList.contains('oculto')) p.classList.add('oculto'); else { muestraElem(); pintaElemento(); } return; }   /* no cambia el panel abierto */
    if (MODULO === m && !silencioso && !$('panel').classList.contains('oculto')) { cierraPanel(); return; }
    MODULO = m; document.querySelectorAll('.carril .mod').forEach(x => x.classList.toggle('activo', x.dataset.m === m));
    // v0.29.2: los módulos que necesitan el índice entero responden al instante: primero el aviso de carga, después su contenido
    const lento = CON_INDICE[m] && VID && EL && !(window.props && window.props.total);
    if (lento) panel(CON_INDICE[m], '<p class="pista vfcarga">⏳ Cargando el índice de parámetros del modelo… Solo tarda la primera vez que se abre este modelo.</p>');
    let r; if (MODULOS[m]) r = MODULOS[m](); else panel(m, '<p class="pista">Este módulo aún no está disponible.</p>');
    if (lento && r && r.then) r.then(() => { if ($('pcuerpo').querySelector('.vfcarga')) $('panel').classList.add('oculto'); }, (e) => { const c = $('pcuerpo').querySelector('.vfcarga'); if (c) c.textContent = 'No se pudo cargar el índice: ' + e.message; });
  }
  document.querySelectorAll('.carril .mod').forEach(m => m.onclick = () => abreModulo(m.dataset.m));
  const sinDatos = () => '<p class="pista">' + (VID ? 'Las funciones del CDE no están activas en este modelo (pulsa el aviso de arriba para ver por qué).' : 'Elige un modelo arriba.') + '</p>';
  MODULOS.filtros = () => {
    const c = panel('Filtros', '<div class="filab"><button class="primario" id="fAnade">+ Añadir filtro</button><button id="fLimpia" title="Quitar todos los filtros">Limpiar</button><span class="pista" id="filtrosN" style="margin-left:auto"></span></div>' +
      '<div id="filtrosLista"></div>' +
      '<div class="grupo"><h4>Colorear por<span class="hint">pinta cada valor de un color</span></h4><select id="fColor"><option value="">Colores del modelo</option>' + Object.entries(DIMS).map(([k, n]) => '<option value="' + k + '"' + (COLOREAR === k ? ' selected' : '') + '>' + n + '</option>').join('') + '</select><div class="leyenda" id="leyendaColor"></div></div>' +
      '<div class="grupo"><h4>Resumen<span class="hint">clic en una barra la suma al filtro; otro clic la quita</span></h4><div class="lienzo-pestanas">' + Object.entries(DIMS).filter(([k]) => k !== 'tip').map(([k, n]) => '<button data-d="' + k + '"' + (DIM === k ? ' class="activa"' : '') + '>' + n + '</button>').join('') + '</div><div id="barrasDim" class="pista">' + (EL ? '' : (VID ? 'Las funciones del CDE no están activas en este modelo.' : 'Elige un modelo.')) + '</div></div>');
    c.querySelector('#fAnade').onclick = (e) => { if (!EL) return; selectorParametro(e.currentTarget, (def) => anadeFiltro(def).then(() => { const el = $('filtrosLista').querySelector('.filtro:last-child'); if (el) el.scrollIntoView({ block: 'nearest' }); })); };
    c.querySelector('#fLimpia').onclick = () => { FILTROS.length = 0; OCULTOS = new Set(); recalcula(false); encuadra(); };
    c.querySelector('#fColor').onchange = (e) => coloreaPor(e.target.value);
    c.querySelectorAll('.lienzo-pestanas button').forEach(b => b.onclick = () => { DIM = b.dataset.d; c.querySelectorAll('.lienzo-pestanas button').forEach(x => x.classList.toggle('activa', x === b)); pintaFiltros(); });
    if (EL) { pintaFiltros(); pintaEstadoFiltros(); pintaLeyenda(); }
    V.alAbrirFiltros.forEach(fn => { try { fn(c); } catch (e) { console.warn(e); } });
  };
/* v0.34.2 · la ficha del ELEMENTO tiene su propio panel, a la derecha: al seleccionar un elemento no reemplaza al panel que esté abierto (tablas, filtros…) */
  function muestraElem() { const p = $('panelEl'); if (!p.dataset.puesto) { p.style.left = Math.max(210, innerWidth - 372) + 'px'; p.dataset.puesto = '1'; } p.classList.remove('oculto'); }
  $('pcerrarEl').onclick = () => $('panelEl').classList.add('oculto');
  (function arrastreElem() { const p = $('panelEl'), cab = $('pcabEl'); let a = null; cab.addEventListener('mousedown', (e) => { if (e.target.tagName === 'BUTTON') return; a = { x: e.clientX - p.offsetLeft, y: e.clientY - p.offsetTop }; e.preventDefault(); const lz = $('lienzoForma'); if (lz) lz.style.pointerEvents = 'none'; }); window.addEventListener('mousemove', (e) => { if (!a) return; p.style.left = Math.max(0, Math.min(innerWidth - 80, e.clientX - a.x)) + 'px'; p.style.top = Math.max(48, e.clientY - a.y) + 'px'; }); window.addEventListener('mouseup', () => { if (!a) return; a = null; const lz = $('lienzoForma'); if (lz) lz.style.pointerEvents = ''; }); })();
  MODULOS.elemento = () => { muestraElem(); pintaElemento(); };
  MODULOS.ayuda = () => panel('Ayuda', '<div class="grupo"><h4>Qué es este visor</h4><p>El modelo lo dibuja el <b>visualizador de Autodesk</b> con la traducción que Forma ya tiene del archivo: la geometría es la de Forma, completa. Las funciones de la izquierda son las del visor del CDE y trabajan con el índice de parámetros del CDE.</p></div>' +
    '<div class="grupo"><h4>Dónde está cada cosa</h4><p><b>Izquierda:</b> módulos del CDE (filtros, sectores, inventario, planos, tableros, elemento). «<b>⇤ Ocultar menú</b>», al pie, lo oculta para dar más ancho al modelo y a los paneles; «<b>☰</b>», arriba a la izquierda, lo vuelve a mostrar. <b>Abajo a la izquierda:</b> Encuadrar, Aislar, Ocultar, Mostrar todo y Silueta (al aislar, el resto del modelo no se ve; con Silueta encendida queda como silueta transparente). <b>Abajo al centro</b> (barra de Autodesk): órbita, encuadre, medir, sección, explosión, navegador del modelo, propiedades de Autodesk y ajustes. <b>Arriba a la derecha:</b> el cubo de vistas.</p></div>' +
    '<div class="grupo"><h4>Ratón</h4><p>Arrastrar: girar · Rueda: acercar · Botón central o derecho: desplazar · Clic: seleccionar (abre «Elemento») · Doble clic: acercar al elemento.</p></div>' +
    '<div class="grupo"><h4>Módulos con geometría</h4><p>Conjuntos e interferencias, Niveles / Ambientes, Flujos hospitalarios, Comparar versiones e Incidencias leen las cajas, los triángulos y la cámara del visualizador de Autodesk. La primera vez que se abre uno en un modelo se miden sus objetos (unos segundos). En Comparar versiones se comparan los parámetros y se pintan los elementos nuevos y modificados; el desplazamiento geométrico y los eliminados en rojo se ven en el Visor GIS/BIM.</p></div>');
  for (const [k, t] of [])
    MODULOS[k] = () => { const c = panel(t, '<p class="pista">Este módulo trabaja con la geometría propia del CDE y por ahora solo está en el <b>Visor GIS/BIM</b>. Se irá incorporando aquí.</p><div class="filab"><button id="vfPropio">Abrir este modelo en el Visor GIS/BIM</button></div>'); c.querySelector('#vfPropio').onclick = () => $('btnPropio').click(); };


  // ---------- v0.29.3 · la geometría del visualizador, para los módulos que calculan con ella ----------
  // El censo de piezas (cajas en metros, Z arriba: las coordenadas del .cdeg del visor propio) se hace una vez por modelo, cuando un módulo lo pide.
  let CENSO = null, PIEZAS = null;   // PIEZAS: e -> [fid…] (solo mallas)
  async function censo(alAvance) {
    if (CENSO) return CENSO; if (!LZ || !G) throw new Error('El modelo aún no está listo.');
    const c = await LZ.censo(alAvance), porDb = new Map(), cajas = new Map(); PIEZAS = new Map();
    for (let f = 0; f < c.n; f++) {
      if (c.tipo[f] !== 1) continue; const d = c.db(f); let e = porDb.get(d); if (e === undefined) { e = elementoDePieza(d); porDb.set(d, e); } if (e == null) continue;
      let l = PIEZAS.get(e); if (!l) { l = []; PIEZAS.set(e, l); } l.push(f);
      // el censo viene en coordenadas del CDE (Z arriba); los módulos del visor propio trabajan en su escena (Y arriba): (x, y, z) -> (x, z, -y)
      const o = f * 6, q = [c.caja[o], c.caja[o + 2], -c.caja[o + 4], c.caja[o + 3], c.caja[o + 5], -c.caja[o + 1]]; let b = cajas.get(e);
      if (!b) cajas.set(e, q); else { for (let k = 0; k < 3; k++) { if (q[k] < b[k]) b[k] = q[k]; if (q[3 + k] > b[3 + k]) b[3 + k] = q[3 + k]; } }
    }
    G.cajas = cajas; CENSO = c; return c;
  }
  /** Las cajas [x1,y1,z1,x2,y2,z2] por elemento (como V.cajasDe del visor propio). Sin censo aún: vacío. */
  function cajasDe(D) { return (D && D.cajas) || (G && G.cajas) || new Map(); }
  /** Los triángulos de un elemento, como los pide visor-modulos.js: [[índices, desde, cuántos]] sobre G.posiciones. Se leen del visualizador la primera vez. */
  const TRIS = new Map();
  function trozosDe(x, D) {
    D = D || G; if (!D || !PIEZAS || !LZ) return [];
    if (D.posiciones.length > 24e6) { D.posiciones.length = 0; TRIS.clear(); }   // el depósito de vértices se vacía si crece demasiado (se vuelve a leer lo que haga falta)
    let t = TRIS.get(x.e);
    if (!t) { const P = LZ.triangulos(PIEZAS.get(x.e) || [], 0), base = D.posiciones.length / 3, nv = P ? P.length / 3 : 0; if (P) for (let k = 0; k < P.length; k += 3) D.posiciones.push(P[k], P[k + 2], -P[k + 1]); /* a la escena (Y arriba) */ const src = new Uint32Array(nv); for (let k = 0; k < nv; k++) src[k] = base + k; t = { src, n: nv - nv % 3 }; TRIS.set(x.e, t); }
    return [[t.src, 0, t.n, false]];
  }
  // ----- v0.30.0 · lo que piden Niveles / Ambientes y Flujos hospitalarios (visor-ambientes.js), sobre el visualizador de Autodesk -----
  // Los módulos hablan en la escena del visor propio (Y arriba); el lienzo, en coordenadas del CDE (Z arriba): escena (x, y, z) = CDE (x, -z, y).
  const aCde = (p) => [p.x, -p.z, p.y];
  class Vector3 { constructor(x, y, z) { this.x = x || 0; this.y = y || 0; this.z = z || 0; } clone() { return new Vector3(this.x, this.y, this.z); } copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; } add(v) { this.x += v.x; this.y += v.y; this.z += v.z; return this; } sub(v) { this.x -= v.x; this.y -= v.y; this.z -= v.z; return this; } multiplyScalar(k) { this.x *= k; this.y *= k; this.z *= k; return this; } length() { return Math.hypot(this.x, this.y, this.z); } distanceTo(v) { return Math.hypot(this.x - v.x, this.y - v.y, this.z - v.z); } normalize() { const l = this.length() || 1; return this.multiplyScalar(1 / l); } set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } }
  class Box3 { constructor() { this.min = new Vector3(Infinity, Infinity, Infinity); this.max = new Vector3(-Infinity, -Infinity, -Infinity); } expandByPoint(p) { for (const k of ['x', 'y', 'z']) { if (p[k] < this.min[k]) this.min[k] = p[k]; if (p[k] > this.max[k]) this.max[k] = p[k]; } return this; } expandByScalar(s) { for (const k of ['x', 'y', 'z']) { this.min[k] -= s; this.max[k] += s; } return this; } isEmpty() { return this.max.x < this.min.x; } getCenter(v) { return (v || new Vector3()).set((this.min.x + this.max.x) / 2, (this.min.y + this.max.y) / 2, (this.min.z + this.max.z) / 2); } getSize(v) { return (v || new Vector3()).set(this.max.x - this.min.x, this.max.y - this.min.y, this.max.z - this.min.z); } }
  const cajaCde = (b) => [b.min.x, -b.max.z, b.min.y, b.max.x, -b.min.z, b.max.y];
  function limpiaCapa() { if (LZ) LZ.limpiaCapa(); }
  function dibujaRuta(pts, color, o) { if (LZ) LZ.ruta(pts.map(aCde), color, o); }
  function vistaPlanta(caja) { if (LZ && caja && !caja.isEmpty()) LZ.planta(cajaCde(caja)); }
  function cortaPlanta(y, caja) { if (!LZ) return; LZ.corte(y); if (caja) vistaPlanta(caja); }
  function quitaCortePlanta() { if (LZ) LZ.corte(null); }
  function cieloAbierto(p, alcance) { return LZ ? LZ.cieloAbierto(aCde(p), alcance) : null; }
  /** Los triángulos de un elemento [ax,ay,az, bx,by,bz, …] en la escena (como V.triangulosDe del visor propio). */
  function triangulosDe(x) { const P = (LZ && PIEZAS && LZ.triangulos(PIEZAS.get(x.e) || [], 0)) || new Float32Array(0), out = new Float32Array(P.length); for (let k = 0; k < P.length; k += 3) { out[k] = P[k]; out[k + 1] = P[k + 2]; out[k + 2] = -P[k + 1]; } return out; }
  // los ambientes (Habitaciones, Rooms, Spaces): la misma expresión del visor propio. Ocultos mientras no se pida verlos o se abra uno.
  const ROOM_RE = /^(revit\s+)?(rooms?|habitaci[oó]n(es)?|ambientes?|spaces?|espacios?|mep\s*spaces?|ifcspace)$/i;
  let MOSTRAR_AMB = false;
  /** Asegura el censo antes de abrir un módulo que calcula con geometría, avisando mientras tanto. */
  async function conGeometria(titulo, abre) {
    if (!G) { panel(titulo, sinDatos()); return; }
    if (!CENSO) { const c = panel(titulo, '<p class="pista" id="vfCenso">⏳ Midiendo los elementos del modelo… Solo la primera vez que se usa en este modelo.</p>'); try { await censo((p) => { const el = c.querySelector('#vfCenso'); if (el) el.textContent = '⏳ Midiendo los elementos del modelo… ' + Math.round(p * 100) + ' %'; }); } catch (e) { const el = c.querySelector('#vfCenso'); if (el) el.textContent = 'No se pudo medir el modelo: ' + e.message; return; } }
    abre();
  }

  // ---------- v0.29.3 · incidencias (las mismas del visor propio: mismas rutas y misma ficha; la cámara es la del visualizador de Autodesk) ----------
  async function abreIncidencia(iid) {
    const i = await api('/api/proyectos/' + PID + '/incidencias/' + iid);
    const propios = EL ? (i.elementos || []).map(el => (el.e != null && EL.idx.has(Number(el.e)) ? Number(el.e) : null)).filter(x => x != null) : [];
    if (propios.length) { selecciona({ e: propios[0] }, true); if (LZ && I) LZ.selecciona(idsV(propios)); }
    const c = i.camara || {};
    if (c.pos && c.dir && LZ) {
      let ob = null; const C = cajasDe(G), bs = propios.map(e => C.get(e)).filter(Boolean);
      if (bs.length) { const m = [Infinity, Infinity, Infinity], M = [-Infinity, -Infinity, -Infinity]; for (const b of bs) for (let k = 0; k < 3; k++) { if (b[k] < m[k]) m[k] = b[k]; if (b[3 + k] > M[k]) M[k] = b[3 + k]; } ob = aCde({ x: (m[0] + M[0]) / 2, y: (m[1] + M[1]) / 2, z: (m[2] + M[2]) / 2 }); }
      LZ.ponCamara(c, ob);
    } else if (propios.length) encuadra(cajaDe(new Set(propios)));
    const lista = (i.elementos || []).map(el => (el.e != null ? 'id ' + el.e : '') + (el.uid ? ' · ' + el.uid.slice(0, 14) + '…' : '') + (el.modelo ? ' · ' + el.modelo : '')).join('<br>');
    const v = ventana(i.codigo || ('#' + i.numero), '<b>' + esc(i.titulo) + '</b> <span class="estado ' + esc(i.estado) + '">' + esc(i.estado) + '</span> · ' + esc(i.tipo) + ' · ' + esc(i.prioridad) + (i.contractual ? ' · <span class="estado COMPARTIDO">contractual</span>' : '') +
      '<p>' + esc(i.descripcion || '') + '</p><div class="pista">' + [i.disciplina && 'Disciplina ' + i.disciplina, i.etapa && 'Etapa / RIBA ' + i.etapa, i.tipo_revision && 'Revisión ' + i.tipo_revision, i.entregable && 'Entregable ' + i.entregable, i.asignado && 'Asignada a ' + i.asignado, i.inicio && 'Inicio ' + i.inicio].filter(Boolean).map(esc).join(' · ') + '</div>' +
      '<div class="pista" style="margin-top:6px">' + propios.length + ' de ' + (i.elementos || []).length + ' elemento(s) encontrados en esta versión' + (lista ? ':<br>' + lista : '') + '</div>' +
      '<div class="filab"><button id="incEnc">Encuadrar</button><button id="incAis">Aislar</button><a class="boton" href="index.html#/p/' + PID + '/incidencias/' + i.id + '" target="_blank">Ficha completa</a></div>', { x: window.innerWidth - 420, y: 70, ancho: 390, alto: 340 });
    v.querySelector('#incEnc').onclick = () => propios.length && encuadra(cajaDe(new Set(propios)));
    v.querySelector('#incAis').onclick = () => propios.length && muestraSolo(new Set(propios), true);
  }
  /** Crear una incidencia con la camara actual y los elementos dados (ids e). */
  function nuevaIncidencia(es, prellenado) {
    if (!G) return;
    if (!LZ) return; const cam = LZ.camara();   // la cámara del visualizador de Autodesk, en las coordenadas del CDE (las mismas del visor propio)
    const TIPOS = ['observacion', 'interferencia', 'consulta', 'no-conformidad', 'cambio-de-diseno', 'mejora'], IMP = ['plazo', 'costo', 'calidad', 'seguridad', 'alcance'];
    const info = (e) => { if (!EL || !EL.idx.has(e)) return { nombre: 'id ' + e, cat: '', niv: '' }; const i = EL.idx.get(e), D = EL.diccionarios, C = EL.columnas; return { nombre: C.nombre[i], cat: D.cat[C.cat[i]], niv: D.niv[C.niv[i]] }; };
    const i0 = es.length ? info(es[0]) : { nombre: '', cat: '', niv: '' }, pre = prellenado || {};
    const c = ventana('Incidencia' + (es.length ? ' · ' + es.length + ' elemento(s)' : ''), '<label>Título</label><input id="iT" value="' + esc(pre.titulo || ((i0.cat ? i0.cat + ' · ' : '') + i0.nombre + (es.length ? ': ' : ''))) + '"><label>Descripción</label><textarea id="iD">' + esc(pre.descripcion || '') + '</textarea>' +
      '<div class="fila"><div style="flex:1"><label>Tipo</label><select id="iTipo">' + TIPOS.map(t => '<option' + (t === (pre.tipo || 'observacion') ? ' selected' : '') + '>' + t + '</option>').join('') + '</select></div><div style="flex:1"><label>Prioridad</label><select id="iP"><option>baja</option><option selected>media</option><option>alta</option><option>critica</option></select></div></div>' +
      '<div class="fila"><div style="flex:1"><label>Disciplina</label><input id="iDis"></div><div style="flex:1"><label>Etapa / RIBA</label><input id="iEt" placeholder="E3 · RIBA 04"></div></div>' +
      '<div class="fila"><div style="flex:1"><label>Tipo de revisión</label><input id="iTR" placeholder="Avance"></div><div style="flex:1"><label>N.º entregable</label><input id="iEn" placeholder="E3 - Presentación 4 (P4)"></div></div>' +
      '<label>Impacto</label><div>' + IMP.map(x => '<label style="display:inline-block;margin-right:10px"><input type="checkbox" class="iImp" value="' + x + '" style="width:auto"> ' + x + '</label>').join('') + '</div>' +
      '<label><input type="checkbox" id="iC" style="width:auto"> Contractual (alto impacto)</label><div style="margin-top:10px"><button class="primario" id="iOk">Crear</button></div><div id="iMsg"></div>', { ancho: 560, alto: 560 });
    c.querySelector('#iOk').onclick = async () => {
      try {
        const r = await api('/api/proyectos/' + PID + '/incidencias', { json: { titulo: c.querySelector('#iT').value, descripcion: c.querySelector('#iD').value, tipo: c.querySelector('#iTipo').value, prioridad: c.querySelector('#iP').value, disciplina: c.querySelector('#iDis').value, etapa: c.querySelector('#iEt').value, tipo_revision: c.querySelector('#iTR').value, entregable: c.querySelector('#iEn').value, nivel: i0.niv || '', impacto: [...c.querySelectorAll('.iImp:checked')].map(x => x.value), origen: 'auditoria-modelo', contractual: c.querySelector('#iC').checked, version_id: VID, elementos: es.map(e => ({ e, uid: (SEL && SEL.e === e && SEL.uid) || '', modelo: (INFO || {}).archivo || '' })), camara: cam } });
        c.querySelector('#iMsg').innerHTML = '<div class="aviso verde">Creada la incidencia ' + esc(r.codigo || ('#' + r.numero)) + '.</div>'; 
      } catch (e) { c.querySelector('#iMsg').innerHTML = '<div class="aviso rojo">' + esc(/failed to fetch|networkerror|load failed/i.test(e.message) ? 'No hubo respuesta del servidor del CDE (¿se está reiniciando o se cerró su ventana?). La incidencia NO se creó: comprueba que el servidor esté arrancado y pulsa Crear otra vez.' : e.message) + '</div>'; }
    };
  }
  MODULOS.incidencias = async () => {
    const c = panel('Incidencias', '<div class="filab"><input id="incQ" placeholder="Buscar…"><select id="incE" style="width:120px"><option value="">Todas</option><option>abierta</option><option>en-curso</option><option>respondida</option><option>cerrada</option></select><button class="primario" id="incNueva" title="Nueva incidencia con la selección">+ Nueva</button></div><div id="incLista" class="pista">Cargando…</div>');
    c.querySelector('#incNueva').onclick = () => nuevaIncidencia(SEL ? [SEL.e] : []);
    let d; try { d = await api('/api/proyectos/' + PID + '/incidencias'); } catch (e) { c.querySelector('#incLista').textContent = e.message; return; }
    const pinta = () => {
      const q = c.querySelector('#incQ').value.toLowerCase(), est = c.querySelector('#incE').value;
      const L = d.incidencias.filter(i => (!est || i.estado === est) && (!q || (i.titulo + ' ' + (i.codigo || '') + ' ' + (i.descripcion || '')).toLowerCase().includes(q)));
      c.querySelector('#incLista').innerHTML = L.map(i => '<div class="filtro" style="cursor:pointer" data-i="' + i.id + '"><div class="ft"><b>' + esc(i.codigo || '#' + i.numero) + ' · ' + esc(i.titulo) + '</b><span class="estado ' + esc(i.estado) + '">' + esc(i.estado) + '</span></div><div class="pista">' + esc(i.tipo) + ' · ' + esc(i.prioridad) + (i.nivel ? ' · ' + esc(i.nivel) : '') + ' · ' + (i.elementos || []).length + ' elem.' + (i.version_id === VID ? ' · esta versión' : i.version_id ? ' · otra versión' : '') + '</div></div>').join('') || '<p class="pista">Sin incidencias.</p>';
      c.querySelectorAll('[data-i]').forEach(x => x.onclick = () => abreIncidencia(x.dataset.i).catch(e => alert(e.message)));
    };
    c.querySelector('#incQ').oninput = pinta; c.querySelector('#incE').onchange = pinta; pinta();
  };

  // ---------- herramientas ----------
  document.querySelectorAll('.herramientas button[data-h]').forEach(b => b.onclick = () => {
    const h = b.dataset.h; if (!LZ) return;
    if (h === 'fantasma') { FANTASMA = !FANTASMA; LZ.fantasma(FANTASMA); b.classList.toggle('activo', FANTASMA); return; }
    if (h === 'encuadrar') { if (VIS && EL) encuadra(cajaDe(VIS)); else if (SEL) encuadra(cajaDe(new Set([SEL.e]))); else LZ.encuadra(null); return; }
    if (!G) return;
    if (h === 'aislar' && SEL) muestraSolo(new Set([SEL.e]), true);
    if (h === 'ocultar' && SEL) { OCULTOS.add(SEL.e); selecciona(null); recalcula(false); }
    if (h === 'incidencia' && SEL) nuevaIncidencia([SEL.e]);
    if (h === 'todo') { FILTROS.length = 0; OCULTOS = new Set(); V.alMostrarTodo.forEach(f => { try { f(); } catch (e) {} }); BASE = null; recalcula(false); aplicaVis(); encuadra(); }
  });

  // ---------- selección ----------
  /** x: { e } del índice (o null). deVisor: la selección la hizo el usuario en el visualizador (no se le vuelve a pedir que seleccione). */
  function selecciona(x, sinPanel, deVisor) {
    SEL = x ? { e: x.e, idx: G ? G.porE.get(x.e) : undefined } : null; if (x) SUELTO = null;
    if (LZ && I && !deVisor) LZ.selecciona(x ? idsV([x.e]) : []);
    for (const k of ['aislar', 'ocultar', 'incidencia']) { const b = herr(k); if (b) b.disabled = !x; }
    if (x && EL && EL.idx.has(x.e)) { const i = EL.idx.get(x.e), D = EL.diccionarios, C = EL.columnas; SEL.nombre = C.nombre[i]; SEL.cat = D.cat[C.cat[i]]; SEL.niv = D.niv[C.niv[i]]; SEL.fam = D.fam[C.fam[i]]; SEL.tip = D.tip[C.tip[i]]; }
    if (!sinPanel && (x || SUELTO)) abreModulo('elemento', true);
    pintaElemento();
    V.alSeleccionar.forEach(f => { try { f(SEL); } catch (e) {} });
  }
  function alSeleccionarEnVisor(dbIds) {
    if (!dbIds || !dbIds.length) { SUELTO = null; selecciona(null, true, true); return; }
    const d = dbIds[0], e = elementoDePieza(d);
    if (e != null) { selecciona({ e }, false, true); return; }
    SUELTO = { d, nombre: LZ.nombreDe(d) }; selecciona(null, false, true);
  }
  function pintaElemento() {
    const d = $('elemFicha'); if (!d) return;
    const tabla = (ps, q) => { q = (q || '').toLowerCase(); const fs = ps.filter(p => !q || (p[0] + ' ' + p[1]).toLowerCase().includes(q)); return '<table style="width:100%;table-layout:fixed">' + fs.map(p => '<tr><td class="pista" style="width:42%;min-width:130px;overflow-wrap:anywhere">' + esc(p[0]) + '</td><td style="word-break:break-word">' + esc(p[1]) + '</td></tr>').join('') + '</table>' + (fs.length ? '' : '<div class="pista">Nada coincide.</div>'); };
    if (!SEL && SUELTO) {   // una pieza que no llega a ningún elemento del índice: se dice, y se muestran las propiedades que da Autodesk
      const s = SUELTO;
      d.innerHTML = '<b>' + esc(s.nombre || ('id ' + s.d)) + '</b><div class="aviso ambar" style="margin:6px 0">' + (EL ? 'Este objeto no está vinculado a un elemento del índice del CDE: no responde a los filtros.' : 'Sin índice del CDE para este modelo.') + ' Estas son las propiedades que entrega Autodesk.</div><input id="elQ" placeholder="Buscar propiedad…" style="margin:8px 0 4px"><div id="elProps" class="pista">Cargando propiedades…</div>';
      LZ.propiedades(s.d).then(r => { if (SUELTO !== s) return; const ps = ((r && r.properties) || []).filter(p => !p.hidden).map(p => [(p.displayCategory ? p.displayCategory + ' / ' : '') + p.displayName, String(p.displayValue == null ? '' : p.displayValue) + (p.units ? ' ' + p.units : '')]); const el = d.querySelector('#elProps'); if (el) el.innerHTML = tabla(ps, ''); const q = d.querySelector('#elQ'); if (q) q.oninput = () => { const e2 = d.querySelector('#elProps'); if (e2) e2.innerHTML = tabla(ps, q.value); }; });
      return;
    }
    if (!SEL) { d.innerHTML = '<p class="pista">Haz clic en el modelo para ver el elemento. Doble clic: acercar.</p>'; return; }
    d.innerHTML = '<b>' + esc(SEL.nombre || ('id ' + SEL.e)) + '</b><div class="pista">' + [SEL.cat, SEL.fam, SEL.tip, SEL.niv].filter(Boolean).map(esc).join(' · ') + '</div><div class="pista mono">id ' + SEL.e + '</div>' +
      '<div class="filab" style="margin-top:8px"><button id="elAislar">Aislar</button><button id="elOcultar">Ocultar</button><button id="elEnc">Acercar</button></div><input id="elQ" placeholder="Buscar propiedad…" style="margin:8px 0 4px"><div id="elProps" class="pista">Cargando propiedades…</div>';
    d.querySelector('#elAislar').onclick = () => muestraSolo(new Set([SEL.e]), true); d.querySelector('#elOcultar').onclick = () => { OCULTOS.add(SEL.e); selecciona(null); recalcula(false); };
    d.querySelector('#elEnc').onclick = () => encuadra(cajaDe(new Set([SEL.e])));
    const e = SEL.e;
    api('/api/modelos/' + PID + '/' + VID + '/elemento/' + e).then(r => {
      if (!SEL || SEL.e !== e) return;
      SEL.uid = (r.propiedades.find(p => /UniqueId/i.test(p[0])) || [])[1] || '';
      const el = d.querySelector('#elProps'); if (el) el.innerHTML = tabla(r.propiedades, ''); const q = d.querySelector('#elQ'); if (q) q.oninput = () => { const e2 = d.querySelector('#elProps'); if (e2) e2.innerHTML = tabla(r.propiedades, q.value); };
    }).catch(() => {});
  }

  // ---------- V: lo que esperan visor-modulos.js y visor-puente.js del visor (misma forma que en visor.js) ----------
  class Vector4 { constructor(x, y, z, w) { this.x = x || 0; this.y = y || 0; this.z = z || 0; this.w = w == null ? 1 : w; } }
  const V = {
    THREE: { Vector4, Vector3, Box3 }, PID, api, esc, num, ventana, barras, panel, abreModulo, MODULOS, DIMS, PALETA, hexLin, f3, FORMA: true, rehaceIndice,
    /* v0.35.5 · la imagen del modelo para el video 4D: los colores se aplican en el siguiente cuadro del navegador, así que se espera a que pasen */
    captura: async (w, h) => { if (!LZ || !LZ.captura) throw new Error('El visualizador aún no está listo.'); for (let i = 0; i < 2; i++) await new Promise(r => { let ya = false; const f = () => { if (!ya) { ya = true; r(); } }; requestAnimationFrame(f); setTimeout(f, 250); }); return LZ.captura(w, h); },
    get VID() { return VID; }, get G() { return G; }, get EL() { return EL; }, get VIS() { return VIS; }, get SEL() { return SEL; }, get LISTA() { return LISTA; }, get FILTROS() { return FILTROS; }, get TINTES() { return TINTES; }, set TINTES(t) { TINTES = t; },
    get QUIEN() { return QUIEN; }, get PROY() { return PROY; }, get MODULO() { return MODULO; }, get OCULTOS() { return OCULTOS; }, get LIENZO() { return LZ; }, get INFO() { return INFO; }, get VINCULO() { return VINC; },
    cajaDe, encuadra, dibuja: () => {}, muestraSolo, recalcula, selecciona, aplicaTintes, pasanTodos, cuentaDim, anadeFiltro, quitaFiltro, pintaFiltros, pintaEstadoFiltros, elementoDePieza, idsV,
    nuevaIncidencia, abreIncidencia, cajasDe, trozosDe, censo, limpiaCapa, dibujaRuta, cortaPlanta, quitaCortePlanta, vistaPlanta, triangulosDe, cieloAbierto, ROOM_RE,
    get MOSTRAR_AMB() { return MOSTRAR_AMB; }, set MOSTRAR_AMB(v) { MOSTRAR_AMB = !!v; aplicaVis(); },
    info: (e) => { if (!EL || !EL.idx.has(e)) return null; const i = EL.idx.get(e), D = EL.diccionarios, C = EL.columnas; return { e, nombre: C.nombre[i], modelo: D.modelo[C.modelo[i]], cat: D.cat[C.cat[i]], fam: D.fam[C.fam[i]], tip: D.tip[C.tip[i]], niv: D.niv[C.niv[i]] }; },
    alCargarModelo: [], alCambiarModelo: [], alSeleccionar: [], alMostrarTodo: [], alClicFantasma: [], extraRaycast: [], alRecalcular: [], alPintarFiltros: [], alAbrirFiltros: [], COLOR_SEL, srgbLin
  };
  window.VISOR = V; window.V = V;
  // Inventario, Planos (PDF) y Conjuntos e interferencias: los de visor-modulos.js. Comparar versiones dibuja la otra versión con la geometría propia: queda con el aviso.
  import('./visor-modulos.js?v=330').then(m => { const antes = { conjuntos: MODULOS.conjuntos, comparar: MODULOS.comparar }; m.monta(V); const cj = MODULOS.conjuntos, cv = MODULOS.comparar; MODULOS.conjuntos = () => conGeometria('Conjuntos', cj); MODULOS.comparar = () => conGeometria('Comparar versiones', cv); })   // v0.29.3: Conjuntos e interferencias, el de visor-modulos.js, con las cajas y triángulos del visualizador.catch(e => console.error('visor-modulos', e));

  // v0.30.0 · Niveles / Ambientes y Flujos hospitalarios: los de visor-ambientes.js, tal cual, con las cajas, triángulos, rutas y cortes del visualizador
  import('./visor-ambientes.js?v=330').then(m => { m.monta(V); const am = MODULOS.ambientes, fl = MODULOS.flujos; MODULOS.ambientes = () => conGeometria('Niveles / Ambientes', am); MODULOS.flujos = () => conGeometria('Flujos hospitalarios', fl); }).catch(e => console.error('visor-ambientes', e));

  // v0.32.0 · Tablas de planificación (metrados por agrupación de parámetros, guardadas en el proyecto)
  import('./visor-tablas.js?v=3625').then(m => { m.monta(V); return import('./visor-lookahead.js?v=3617'); }).then(m => { m.monta(V); return import('./visor-lookahead-var.js?v=3622'); }).then(m => m.monta(V)).catch(e => console.error('visor-tablas / visor-lookahead', e));   // v0.35.0: Lookahead 4D se monta después de las tablas (reutiliza su acople y su selector de parámetros)

  cargaLista().catch(e => { $('estadoCarga').textContent = 'No se pudo cargar: ' + e.message; });
})();
