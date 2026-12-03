/*
 * v1.336 — INTERFAZ NUEVA (solo administrador, desde Opciones -> "Interfaz nueva").
 *
 * No reimplementa NADA: ordena lo que ya existe. Cada boton, panel y modulo sigue
 * siendo el mismo, con su mismo codigo; esta capa solo decide QUE se ve y DONDE:
 *  - Barra superior: se mantienen Incidencias, Tablero, Vistas guardadas, Llenado,
 *    Proyectos, Elegir modelo, Vistas, Anotar, Visita guiada y Salir. "Informacion
 *    de documento" y "Listado de entregables" pasan a un solo boton "Documentos de
 *    proyecto". Llevar a calidad, Pestana calidad, Cronograma, Informe de
 *    interferencias y Fuentes de datos pasan a "Variados".
 *  - Engranaje junto a Salir: Opciones graficas, Componentes a usar y Variados,
 *    en paneles translucidos (se ve el modelo detras).
 *  - Barra lateral: solo los componentes elegidos (por defecto, Visor con filtros).
 *    Los modulos no elegidos NO aparecen (no quedan inactivos: no estan).
 *  - Panel de filtros: sin Niveles, Ambientes ni Conjuntos (pasan a sus componentes).
 *  - Los paneles de cada modulo se anclan a la izquierda o a la derecha.
 * Sin "?interfaz=nueva" o sin ser administrador, esta capa no hace nada.
 */
(function () {
  'use strict';
  const ACTIVA = (() => { try { return new URLSearchParams(location.search).get('interfaz') === 'nueva'; } catch (e) { return false; } })();

  /* ------------------------------ catalogo ------------------------------ */
  // Componentes: [grupo, nombre, modulo de la barra (data-m) o especial, lado del panel]
  const COMPONENTES = [
    ['Filtros', 'Visor con filtros', 'filtros', 'izq'],
    ['Filtros', 'Filtro con sectores', 'sectores', 'izq'],
    ['Filtros', 'Filtro horizontales', 'horiz', 'izq'],
    ['Interferencias', 'Por conjuntos', 'in-conjuntos', 'der'],
    ['Interferencias', 'Integrales', 'integral', 'der'],
    ['Documentos Forma', 'Cronograma', 'cronograma', 'izq'],
    ['Documentos Forma', 'Archivos GIS', 'gis', 'izq'],
    ['Documentos Forma', 'Visor GIS', 'in-gis', 'izq'],   // v1.424: el visor como Web GIS (terreno, ortofotos, mapa 2D, capas, ficha y corte: visor-gis.js)
    ['Analisis desde modelos', 'Movimiento de tierras', 'in-tierras', 'izq'],   // v1.425: corte, relleno y excedente por progresivas; materiales (movimiento-tierras.js)
    ['Documentos Forma', 'Documentos', 'planos', 'izq'],
    ['Documentos Forma', 'Extraccion de datos de Forma', 'docforma', 'izq'],   // v1.339: renombrado a pedido
    ['Documentos Forma', 'Modelos / Planos', 'in-planos', 'der'],   // v1.379: los planos del nivel elegido, por especialidad (modelos-planos.js)
    ['Documentos Forma', 'Documentos del elemento', 'in-docelem', 'der'],   // v1.392: los documentos que hablan del elemento elegido (documentos-elemento.js)
    ['Informacion de modelos', 'Modelos en proyecto', 'modelos', 'der'],
    ['Informacion de modelos', 'Aconex', 'aconex', 'der'],
    ['Informacion de modelos', 'Niveles / Ambientes', 'in-niveles', 'der'],
    ['Informacion de modelos', 'Edicion de parametros', 'in-parametros', 'der'],   // v1.349: se aplican en Revit con el complemento
    ['Analisis desde modelos', 'Avance de modelado', 'in-avance', 'izq'],   // v1.350: curva S de lo modelado, por version
    ['Informacion de modelos', 'Tablero (metricas BIM)', 'mbim', 'der'],
    ['Informacion de modelos', 'Tablero', 'in-tablero', 'der'],   // v1.338: el panel derecho que acompana a Visor con filtros (#dash)
    ['Analisis desde modelos', 'Cronograma desde modelo', 'crmodelo', 'izq'],
    ['Analisis desde modelos', 'Tablas de planificacion', 'tablas', 'izq'],   // v1.477: metrados agrupando parametros (tablas-plan.js, el modulo del CDE)
    ['Analisis desde modelos', 'Lookahead 4D', 'lookahead', 'izq'],   // v1.478: seguimiento con las fechas del modelo (lookahead.js, el modulo del CDE)
    ['Analisis desde modelos', 'Auditor de diseno', 'disenio', 'izq'],
    ['Analisis desde modelos', 'Auditor de PMA', 'norma', 'izq'],
    ['Analisis desde modelos', 'Verificacion de LOD', 'lod', 'izq'],
    ['Analisis desde modelos', 'Comparar modelos', 'comparar', 'izq'],
    ['Analisis desde modelos', 'Comparar versiones', 'in-versiones', 'izq'],   // v1.405: la version abierta contra otra de Forma (comparar-versiones.js)
    ['Analisis desde modelos', 'Verificar levantamiento', 'in-levanta', 'izq'],   // v1.413: ¿el elemento de cada incidencia cambio de verdad? (verifica-levantamiento.js)
    ['Analisis desde modelos', 'Flujos hospitalarios', 'in-flujos', 'izq'],   // v1.413: rutas, relaciones entre UPSS, limpio/sucio y salidas (flujos-hospitalarios.js)
    ['Mantenimiento', 'COBie / Uniclass', 'cobie', 'izq'],
    ['Mantenimiento', 'Operacion y mantenimiento', 'mant', 'izq'],
  ];
  // Lo que todavia no tiene sitio: va a "Variados" (botones de la barra superior y modulos sueltos)
  const BARRA_A_COMPONENTE = [];
  const VARIADOS_BARRA = [['btnTablero', 'Tablero de graficos (ventana)'], ['btnLlevarCalidad', 'Llevar a Gestion de calidad'], ['btnCalidadTab', 'Pestana Gestion de calidad'],
    ['btnCrono', 'Cronograma (Project / Primavera)'], ['btnInfClash', 'Interferencias para el informe'], ['btnFuentes', 'Fuentes de datos']];
  const VARIADOS_MODULOS = [['verifica', 'Verificar planos vs modelos'], ['ia', 'Inteligencia asistida']];
  const DOC_PROYECTO = [['btnInfoDoc', 'Informacion de documento'], ['btnEntregables', 'Listado de entregables']];

  const CLAVE_COMP = 'vbim.interfaz.componentes', CLAVE_GRAF = 'vbim.interfaz.grafica', CLAVE_FIJOS = 'vbim.interfaz.fijos', CLAVE_ESTILO = 'vbim.interfaz.estilo';
  // v1.337: estilos visuales (solo aspecto; la funcionalidad es la misma en los tres)
  const ESTILOS = [['neon', 'Neon (el de la v1.336)'], ['cyber', 'Ciudad neon (inspirado en Cyberpunk)'], ['elden', 'Tierras doradas (inspirado en Elden Ring)'],
    ['mar', 'Mar y pergamino (inspirado en Assassin\'s Creed Black Flag)'], ['hack', 'Hacker urbano (inspirado en Watch Dogs 2)'],
    ['grim', 'Grimorio (inspirado en Hogwarts Legacy)'], ['tela', 'Telarana urbana (inspirado en Marvel\'s Spider-Man 2)'],
    ['estel', 'Constelacion (inspirado en Starfield)'], ['cosmo', 'Atlas cosmico (inspirado en No Man\'s Sky)'],
    ['ds', 'Hilos quirales (inspirado en Death Stranding 2)'], ['ios', 'Cristal (inspirado en iOS 27)']];   // v1.338 / v1.340
  const ESTILO_DEFECTO = 'elden';
  // v1.345: los VISITANTES solo ven estos componentes (los marcados por Erick)
  const PERMITIDOS_VISITANTE = ['filtros', 'in-conjuntos', 'modelos', 'in-niveles', 'disenio', 'norma'];
  const esVisitante = () => { try { return typeof SOY_VISITANTE !== 'undefined' && SOY_VISITANTE === true; } catch (e) { return false; } };   // v1.336: por defecto, Tierras doradas (inspirado en Elden Ring)
  function inEstilo(e) {
    const v = ESTILOS.some(x => x[0] === e) ? e : ESTILO_DEFECTO;
    ESTILOS.forEach(x => document.documentElement.classList.remove('in-tema-' + x[0]));
    document.documentElement.classList.add('in-tema-' + v);
    return v;
  }
  const lee = (k, def) => { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? def : v; } catch (e) { return def; } };
  const guarda = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  /** Los componentes elegidos (por defecto, solo Visor con filtros). Pura. */
  function inElegidos(guardado) {
    const s = new Set(Array.isArray(guardado) && guardado.length ? guardado : ['filtros']);
    if (esVisitante()) for (const m of [...s]) if (PERMITIDOS_VISITANTE.indexOf(m) < 0) s.delete(m);   // v1.345: el visitante, solo lo permitido
    if (!s.size) s.add('filtros');
    return s;
  }
  /** v1.345: los componentes que este usuario puede usar (el visitante, solo los permitidos). */
  function inComponentesDe() { return esVisitante() ? COMPONENTES.filter(c => PERMITIDOS_VISITANTE.indexOf(c[2]) >= 0) : COMPONENTES; }
  /** Opciones graficas por calidad. Pura. */
  function inPreset(nombre) {
    return ({
      ultra: { res: 'nativa', fps: 0, aa: true, ao: true, sombraSuelo: true, navOpt: false, progresivo: false },
      alta: { res: 'nativa', fps: 60, aa: true, ao: false, sombraSuelo: true, navOpt: false, progresivo: true },
      media: { res: '1080', fps: 45, aa: true, ao: false, sombraSuelo: false, navOpt: true, progresivo: true },
      baja: { res: '720', fps: 30, aa: false, ao: false, sombraSuelo: false, navOpt: true, progresivo: true },
    })[nombre] || null;
  }
  /** El pixelRatio para una resolucion objetivo ("nativa", "1080", "900", "720", "540"). Pura. */
  function inPixelRatio(res, altoLienzo, dpr) {
    const alto = { 1080: 1080, 900: 900, 720: 720, 540: 540 }[res];
    if (!alto || !altoLienzo) return dpr || 1;
    return Math.max(0.25, Math.min(dpr || 1, alto / altoLienzo));
  }

  /* ---------------------------- aplicar la capa ---------------------------- */
  function inEstilos() {
    if ($('inEstilos')) return;
    const l = document.createElement('link');
    l.id = 'inEstilos'; l.rel = 'stylesheet'; l.href = 'interfaz-nueva.css?v=548';
    document.head.appendChild(l);
  }

  function inBarra() {
    const top = $('top');
    if (!top || $('inEngranaje')) return;
    // Documentos de proyecto: un boton con los dos de siempre dentro
    const primero = $(DOC_PROYECTO[0][0]);
    if (primero) {
      const b = document.createElement('button');
      b.id = 'inDocProy'; b.className = 'tb'; b.textContent = 'Documentos de proyecto \u25be';
      primero.parentNode.insertBefore(b, primero);
      b.onclick = (e) => { e.stopPropagation(); if (esVisitante()) return; inMenu(b, DOC_PROYECTO); };   // v1.347: el visitante no entra a Documentos de proyecto
    }
    const salir = $('btnLogout');
    const g = document.createElement('button');
    g.id = 'inEngranaje'; g.className = 'tb ico'; g.title = 'Configuracion del visor'; g.innerHTML = '&#9881;';
    (salir && salir.parentNode ? salir.parentNode : top).insertBefore(g, salir ? salir.nextSibling : null);
    g.onclick = (e) => { e.stopPropagation(); inMenu(g, [['in:graficas', 'Opciones graficas'], ['in:componentes', 'Componentes a usar'], ['in:variados', 'Variados']]); };
    inOcultaBarra();
    // v1.339: ir a Proyectos o a Elegir modelo cierra antes las ventanas de los modulos (no estorban)
    for (const id of ['btnHome', 'btnBrowse']) { const b = $(id); if (b && !b.__inCierra) { b.__inCierra = true; b.addEventListener('click', inCierraPaneles, true); } }
  }
  /** v1.347: al visitante, "Documentos de proyecto" (y sus dos botones de siempre) inactivos y marcados. */
  function inVetaVisitante() {
    const v = esVisitante();
    for (const id of ['inDocProy'].concat(DOC_PROYECTO.map(x => x[0]))) {
      const b = $(id); if (!b) continue;
      b.disabled = v; b.classList.toggle('vetado', v);
      if (v) b.title = 'No disponible para visitantes';
    }
  }
  function inOcultaBarra() {
    const fijos = new Set(lee(CLAVE_FIJOS, []));
    for (const [id] of VARIADOS_BARRA.concat(DOC_PROYECTO)) { const b = $(id); if (b) b.classList.toggle('in-fuera', !fijos.has(id)); }
    for (const id of BARRA_A_COMPONENTE) { const b = $(id); if (b) b.classList.add('in-fuera'); }   // v1.337
  }

  function inMenu(ancla, items) {
    let m = $('inMenu');
    if (m) m.remove();
    m = document.createElement('div');
    m.id = 'inMenu'; m.className = 'in-vidrio';
    m.innerHTML = items.map(([id, t]) => '<button data-in="' + esc(id) + '">' + esc(t) + '</button>').join('');
    document.body.appendChild(m);
    const r = ancla.getBoundingClientRect();
    m.style.top = (r.bottom + 6) + 'px';
    m.style.left = Math.max(8, Math.min(window.innerWidth - m.offsetWidth - 8, r.right - m.offsetWidth)) + 'px';
    m.onclick = (e) => {
      const b = e.target.closest('[data-in]'); if (!b) return;
      const id = b.getAttribute('data-in'); m.remove();
      if (id === 'in:graficas') inPanel('graficas'); else if (id === 'in:componentes') inPanel('componentes'); else if (id === 'in:variados') inPanel('variados');
      else { const o = $(id); if (o) o.click(); }   // el boton de siempre, con su codigo de siempre
    };
    setTimeout(() => document.addEventListener('click', function fuera() { const x = $('inMenu'); if (x) x.remove(); document.removeEventListener('click', fuera); }), 0);
  }

  /* ------------------------- barra lateral: componentes ------------------------- */
  function inLateral() {
    const nav = $('modulos');
    if (!nav) return;
    const elegidos = inElegidos(lee(CLAVE_COMP, null));
    // botones propios de la capa (Niveles/Ambientes y Conjuntos), una sola vez
    for (const [, nombre, m] of inComponentesDe()) {
      if (!m.startsWith('in-') || nav.querySelector('.mod[data-m="' + m + '"]')) continue;
      const b = document.createElement('button');
      b.className = 'mod'; b.setAttribute('data-m', m); b.title = nombre;
      b.innerHTML = '<i>' + (m === 'in-niveles' ? '&#9636;' : m === 'in-tablero' ? '&#128202;' : m === 'in-parametros' ? '&#9998;' : m === 'in-avance' ? '&#128200;' : m === 'in-planos' ? '&#128208;' : m === 'in-docelem' ? '&#128209;' : m === 'in-gis' ? '&#127757;' : m === 'in-tierras' ? '&#9968;' : m === 'in-versiones' ? '&#8644;' : m === 'in-levanta' ? '&#10004;' : m === 'in-flujos' ? '&#128694;' : '&#9881;') + '</i><span>' + esc(nombre) + '</span>';   // v1.413: + Verificar levantamiento y Flujos hospitalarios
      b.addEventListener('click', (e) => { e.stopPropagation(); inAbrePropio(m, nombre); }, true);   // v1.415: nunca en silencio
      nav.appendChild(b);
    }
    const lado = new Map(COMPONENTES.map(c => [c[2], c[3]]));
    { const d = nav.querySelector('.mod[data-m="docforma"] span'); if (d) d.textContent = 'Extraccion de datos de Forma'; }   // v1.339
    const sinTab = !elegidos.has('in-tablero');
    if (document.documentElement.classList.contains('in-sin-tablero') !== sinTab) {   // v1.338: sin el componente, el panel derecho no aparece
      document.documentElement.classList.toggle('in-sin-tablero', sinTab);
      try { window.dispatchEvent(new Event('resize')); } catch (e) {}
    }
    nav.querySelectorAll('.mod[data-m]').forEach(b => {
      const m = b.getAttribute('data-m');
      b.classList.toggle('in-fuera', !elegidos.has(m));
      if (!b.__inDock) {   // al abrir un modulo, su panel se ancla a su lado
        b.__inDock = true;
        let antes = null;
        b.addEventListener('click', () => { antes = inVisibles(); }, true);          // ANTES de que el modulo abra su panel
        b.addEventListener('click', () => inAncla(lado.get(m) || 'izq', antes));     // y despues, el que aparecio se ancla
      }
    });
  }

  // v1.339: cualquier panel FLOTANTE (posicion fija), este donde este en la pagina (el Auditor PMA vive dentro del contenedor principal)
  const SEL_PANELES = 'aside, .flot, .flota, div[id$="Panel"], div[id$="Win"]';
  // v1.339: paneles que se abren desde DENTRO de un modulo, con su lado fijo
  const DOCK_POR_ID = { nrPanel: 'izq', rdsPanel: 'der', tsWin: 'der', llPanel: 'izq', llValores: 'der' };   // v1.340: + Sectores por fecha, Llenado y sus valores
  /** Cierra las ventanas de modulos y las flotantes (al ir a Proyectos o a Elegir modelo, para que no estorben). */
  // Solo se cierran los que se abren y cierran con la clase "hidden" (los que nacen ocultos asi): a los que se
  // muestran de otra forma no se les pone "hidden", porque luego su propio codigo no podria volver a abrirlos.
  const USA_HIDDEN = new WeakSet();
  function inAnotaHidden() { document.querySelectorAll(SEL_PANELES).forEach(x => { if (x.classList.contains('hidden')) USA_HIDDEN.add(x); }); }
  function inCierraPaneles() {
    document.querySelectorAll(SEL_PANELES + ', .in-dock-izq, .in-dock-der, #inPanel, #inMenu').forEach(x => {
      if (x.id === 'dash' || x.classList.contains('hidden')) return;
      if (!(USA_HIDDEN.has(x) || x.id === 'inPanel' || x.id === 'inMenu' || /^inDock-/.test(x.id))) return;
      const cs = getComputedStyle(x);
      if (cs.display === 'none' || cs.position !== 'fixed') return;
      if (x.id === 'inMenu') { x.remove(); return; }
      x.classList.add('hidden');
    });
  }
  /*
   * v1.340 — LA LINEA DE TIEMPO TAMBIEN EN "SECTORES POR FECHA". Cada barra de la linea de
   * tiempo de los filtros (la de siempre) tiene aqui su espejo: mover el espejo mueve la
   * original (que hace todo lo de siempre: filtra, colorea, rehace la tabla) y al reves.
   * "Reproducir" la recorre de principio a fin: se ve la evolucion del modelo en el tiempo.
   */
  let tlRepro = null;
  function inEspejoTl() {
    const win = $('tsWin'); if (!win) return;
    let caja = $('inTlEspejo');
    if (!caja) {
      caja = document.createElement('div'); caja.id = 'inTlEspejo';
      const bar = win.querySelector('.fbar'); if (bar && bar.nextSibling) win.insertBefore(caja, bar.nextSibling); else win.appendChild(caja);
    }
    const orig = [...document.querySelectorAll('.tlFila input[type="range"]')].filter(r => !caja.contains(r));
    caja.innerHTML = orig.length ? '<div class="in-tl-tit">Linea de tiempo</div>' : '';
    orig.forEach((r) => {
      const fila = r.closest('.tlFila'), ini = fila && fila.querySelector('.tlIni'), fec = fila && [...fila.querySelectorAll('.tlFecha')].find(x => !x.classList.contains('tlIni'));
      const d = document.createElement('div'); d.className = 'in-tl-fila';
      d.innerHTML = '<button class="sm in-tl-play" title="Reproducir: recorre la linea de tiempo de principio a fin">\u25b6</button><span class="in-tl-ini"></span><input type="range"><span class="in-tl-fec"></span>';
      const m = d.querySelector('input'), lab = d.querySelector('.in-tl-fec'), play = d.querySelector('.in-tl-play');
      m.min = r.min; m.max = r.max; m.value = r.value;
      d.querySelector('.in-tl-ini').textContent = ini ? ini.textContent : '';
      const sinc = () => { lab.textContent = fec ? fec.textContent : ''; };
      m.oninput = () => { r.value = m.value; r.dispatchEvent(new Event('input', { bubbles: true })); sinc(); };   // mueve la ORIGINAL: hace todo lo de siempre
      r.addEventListener('input', () => { if (m.value !== r.value) m.value = r.value; sinc(); });
      play.onclick = () => {
        if (tlRepro) { clearInterval(tlRepro); tlRepro = null; play.textContent = '\u25b6'; return; }
        let v = +r.min; play.textContent = '\u25a0';
        tlRepro = setInterval(() => {
          v = Math.min(+r.max, v + Math.max(1, Math.round((+r.max - +r.min) / 80)));
          m.value = v; m.oninput();
          if (v >= +r.max) { clearInterval(tlRepro); tlRepro = null; play.textContent = '\u25b6'; }
        }, 100);
      };
      sinc(); caja.appendChild(d);
    });
  }

  let incIzqUlt = '';
  function inIncidenciaIzq() {
    const ab = document.querySelector('#incList .iinc.abierta');
    let p = $('inDock-incidencia');
    if (!ab) { if (p) p.classList.add('hidden'); incIzqUlt = ''; return; }
    const id = ab.getAttribute('data-id') || '';
    if (!p) {
      p = document.createElement('aside'); p.id = 'inDock-incidencia'; p.className = 'in-dock-izq in-vidrio-panel';
      p.innerHTML = '<div class="in-cab"><b>Incidencia</b><button class="sm" data-cerrar>\u00d7</button></div><div class="in-cuerpo"></div>';
      document.body.appendChild(p);
      p.querySelector('[data-cerrar]').onclick = () => p.classList.add('hidden');
    }
    if (id !== incIzqUlt || p.classList.contains('hidden')) {
      const c = p.querySelector('.in-cuerpo'); c.innerHTML = '';
      const copia = ab.cloneNode(true); copia.classList.add('in-inc-copia'); c.appendChild(copia);
      c.insertAdjacentHTML('beforeend', '<div class="hint" style="margin-top:8px">Copia para leerla entera; para cambiar algo, usa la tarjeta de la derecha.</div>');
      incIzqUlt = id;
    }
    p.classList.remove('hidden');
  }

  /** Ancla los paneles de DOCK_POR_ID en cuanto se muestran, los abra quien los abra. */
  function inVigilaPaneles() {
    if (typeof MutationObserver === 'undefined') return;
    for (const [id, lado] of Object.entries(DOCK_POR_ID)) {
      const el = $(id);
      if (!el || el.__inVigia) continue;
      el.__inVigia = true;
      const clase = lado === 'der' ? 'in-dock-der' : 'in-dock-izq';
      // solo si hace falta: tocar la clase siempre volveria a disparar al vigilante (bucle)
      const aplica = () => { if (!el.classList.contains('hidden') && !(el.classList.contains(clase) && el.classList.contains('in-vidrio-panel'))) el.classList.add(clase, 'in-vidrio-panel'); };
      new MutationObserver(aplica).observe(el, { attributes: true, attributeFilter: ['class'] });
      aplica();
      if (id === 'tsWin') { new MutationObserver(() => { if (!el.classList.contains('hidden')) inEspejoTl(); }).observe(el, { attributes: true, attributeFilter: ['class'] }); }
    }
  }
  function inVisibles() { return new Set([...document.querySelectorAll(SEL_PANELES)].filter(x => !x.classList.contains('hidden') && getComputedStyle(x).display !== 'none')); }
  /** El panel que el modulo acaba de abrir se ancla a la izquierda o a la derecha. */
  function inAncla(lado, antesDado) {
    const antes = antesDado || inVisibles();
    setTimeout(() => {
      document.querySelectorAll(SEL_PANELES).forEach(x => {
        if (x.id === 'dash' || x.id === 'incPanel' || x.id === 'side') return;   // v1.339: los paneles fijos del diseno no se anclan
        if (antes.has(x) || x.classList.contains('hidden') || getComputedStyle(x).display === 'none') return;
        if (getComputedStyle(x).position !== 'fixed' || x.id === 'inPanel') return;
        x.classList.remove('in-dock-izq', 'in-dock-der');
        x.classList.add(lado === 'der' ? 'in-dock-der' : 'in-dock-izq', 'in-vidrio-panel');
      });
    }, 60);
  }

  /*
   * v1.415 — UN CLIC EN LA BARRA NUNCA SE QUEDA EN SILENCIO (a pedido: "Comparar versiones no hace nada"). Cada componente
   * con ventana propia vive en su archivo; si ese archivo no cargo en esta pagina (una copia vieja en la cache del
   * navegador, un script que fallo) o su ventana falla al abrir, se dice QUE paso y que hacer, en vez de no pasar nada.
   */
  const PROPIOS = { 'in-gis': 'vgAlterna', 'in-tierras': 'mtAlterna', 'in-parametros': 'epAlterna', 'in-avance': 'avAlterna', 'in-planos': 'mpAlterna', 'in-docelem': 'deAlterna', 'in-versiones': 'cvAlterna', 'in-levanta': 'vlAlterna', 'in-flujos': 'flAlterna' };
  function inAbrePropio(m, nombre) {
    const fn = PROPIOS[m];
    if (fn && typeof window[fn] !== 'function') {
      alert('"' + nombre + '" no cargo en esta pagina (falta ' + fn + '): recarga con Ctrl+F5 para traer la version nueva del visor. Si sigue igual, abre la consola del navegador (F12) y mandale al administrador del visor lo que diga en rojo.');
      return;
    }
    try { inPanelPropio(m, nombre); }
    catch (e) { alert('No se pudo abrir "' + nombre + '": ' + ((e && e.message) || e) + '. Abre la consola del navegador (F12) para ver el detalle.'); try { console.error(e); } catch (e2) {} }
  }
  /** Niveles / Ambientes y Conjuntos: sus secciones de siempre, MOVIDAS (con sus manejadores) a un panel anclado a la derecha. */
  function inPanelPropio(m, nombre) {
    // v1.349: "Edicion de parametros" tiene su propia ventana flotante (editor-parametros.js)
    if (m === 'in-parametros') { if (typeof epAlterna === 'function') epAlterna(); return; }
    if (m === 'in-avance') { if (typeof avAlterna === 'function') avAlterna(); return; }   // v1.350
    if (m === 'in-planos') { if (typeof mpAlterna === 'function') mpAlterna(); return; }   // v1.379: Modelos / Planos
    if (m === 'in-docelem') { if (typeof deAlterna === 'function') deAlterna(); return; }   // v1.392: Documentos del elemento
    if (m === 'in-versiones') { if (typeof cvAlterna === 'function') cvAlterna(); return; }   // v1.405: Comparar versiones
    if (m === 'in-gis') { if (typeof vgAlterna === 'function') vgAlterna(); return; }   // v1.424: Visor GIS
    if (m === 'in-tierras') { if (typeof mtAlterna === 'function') mtAlterna(); return; }   // v1.425: Movimiento de tierras
    if (m === 'in-levanta') { if (typeof vlAlterna === 'function') vlAlterna(); return; }   // v1.413: Verificar levantamiento
    if (m === 'in-flujos') { if (typeof flAlterna === 'function') flAlterna(); return; }   // v1.413: Flujos hospitalarios
    // v1.338: "Tablero" es el panel derecho de siempre (#dash): el boton lo muestra u oculta
    if (m === 'in-tablero') {
      document.documentElement.classList.toggle('in-dash-oculto');
      try { window.dispatchEvent(new Event('resize')); } catch (e) {}   // el visor ocupa el espacio que deja
      return;
    }
    let p = $('inDock-' + m);
    if (p && !p.classList.contains('hidden')) { p.classList.add('hidden'); return; }
    if (!p) {
      p = document.createElement('aside');
      p.id = 'inDock-' + m; p.className = 'in-dock-der in-vidrio-panel';
      p.innerHTML = '<div class="in-cab"><b>' + esc(nombre) + '</b><button class="sm" data-cerrar>\u00d7</button></div><div class="in-cuerpo"></div>';
      document.body.appendChild(p);
      p.querySelector('[data-cerrar]').onclick = () => p.classList.add('hidden');
      const cuerpo = p.querySelector('.in-cuerpo');
      const ids = m === 'in-niveles' ? ['levelsPanel', 'roomsPanel'] : ['setsPanel'];
      // v1.339: "Inventario" abre la tabla de abajo: este panel se oculta para que se vea entera
      if (m === 'in-niveles') { const inv = $('btnDock'); if (inv && !inv.__inOculta) { inv.__inOculta = true; inv.addEventListener('click', () => p.classList.add('hidden')); } }
      for (const id of ids) { const s = $(id); if (s) { s.classList.add('in-movido'); cuerpo.appendChild(s); } }
      // v1.337: en "Por conjuntos" va TAMBIEN todo lo de interferencias de la interfaz anterior
      // (Conjunto A/B, tolerancia, solo confirmadas, analizar, importar XML y resultados): la
      // misma seccion del panel de interferencias, movida con sus manejadores.
      if (m === 'in-conjuntos') {
        const a = document.getElementById('clashA');
        const sec = a && a.closest('.panel');
        if (sec) { sec.classList.add('in-movido'); cuerpo.appendChild(sec); }
      }
      // (v1.337: el boton "Agregar interferencias con estos conjuntos" ya no hace falta: la seccion esta aqui mismo)
    }
    p.classList.remove('hidden');
  }

  /* ----------------------------- paneles del engranaje ----------------------------- */
  function inPanel(cual) {
    let p = $('inPanel');
    if (!p) {
      p = document.createElement('div');
      p.id = 'inPanel'; p.className = 'in-vidrio';
      document.body.appendChild(p);
    }
    p.classList.remove('hidden');
    p.setAttribute('data-cual', cual);
    const cab = (t) => '<div class="in-cab" data-arrastre><b>' + t + '</b><button class="sm" data-cerrar>\u00d7</button></div>';
    if (cual === 'componentes') {
      const el = inElegidos(lee(CLAVE_COMP, null));
      const COMPS = inComponentesDe();   // v1.345
      const grupos = [...new Set(COMPS.map(c => c[0]))];
      p.innerHTML = cab('Componentes a usar') + '<div class="in-cuerpo"><div class="hint">Marca lo que quieres en la barra izquierda (como el equipo de un juego). Lo que no marques no aparece.</div><div class="in-grupos">' +
        grupos.map(g => '<div class="in-grupo"><h4>' + esc(g) + ' <span class="hint">' + (COMPONENTES.find(c => c[0] === g)[3] === 'der' ? 'panel derecho' : 'panel izquierdo') + '</span></h4>' +
          COMPS.filter(c => c[0] === g).map(c => '<label class="in-comp' + (el.has(c[2]) ? ' on' : '') + '"><input type="checkbox" data-comp="' + c[2] + '"' + (el.has(c[2]) ? ' checked' : '') + '><span class="in-check">\u2713</span>' + esc(c[1]) + '</label>').join('') +
          '</div>').join('') + '</div></div>';
      p.querySelectorAll('[data-comp]').forEach(c => c.onchange = () => {
        const s = inElegidos(lee(CLAVE_COMP, null));
        if (c.checked) s.add(c.getAttribute('data-comp')); else s.delete(c.getAttribute('data-comp'));
        if (!s.size) s.add('filtros');
        guarda(CLAVE_COMP, [...s]); c.closest('label').classList.toggle('on', c.checked); inLateral();
      });
    } else if (cual === 'variados') {
      const fijos = new Set(lee(CLAVE_FIJOS, []));
      p.innerHTML = cab('Variados') + '<div class="in-cuerpo"><div class="hint">Lo que aun no tiene sitio fijo. Pulsa para usarlo; con el alfiler lo dejas tambien en la barra de arriba.</div><div class="in-tejas">' +
        VARIADOS_BARRA.map(([id, t]) => '<div class="in-teja"><button data-ir="' + id + '">' + esc(t) + '</button><label title="Fijar en la barra de arriba"><input type="checkbox" data-fijo="' + id + '"' + (fijos.has(id) ? ' checked' : '') + '> \ud83d\udccc</label></div>').join('') +
        VARIADOS_MODULOS.map(([m, t]) => '<div class="in-teja"><button data-mod="' + m + '">' + esc(t) + '</button></div>').join('') + '</div></div>';
      p.querySelectorAll('[data-ir]').forEach(b => b.onclick = () => { const o = $(b.getAttribute('data-ir')); if (o) { p.classList.add('hidden'); o.click(); } });
      p.querySelectorAll('[data-mod]').forEach(b => b.onclick = () => { const o = document.querySelector('#modulos .mod[data-m="' + b.getAttribute('data-mod') + '"]'); if (o) { p.classList.add('hidden'); const a = inVisibles(); o.click(); inAncla('izq', a); } });
      p.querySelectorAll('[data-fijo]').forEach(c => c.onchange = () => {
        const s = new Set(lee(CLAVE_FIJOS, [])); if (c.checked) s.add(c.getAttribute('data-fijo')); else s.delete(c.getAttribute('data-fijo'));
        guarda(CLAVE_FIJOS, [...s]); inOcultaBarra();
      });
    } else {
      const g = Object.assign({ preset: 'alta' }, inPreset('alta'), lee(CLAVE_GRAF, {}));
      const sel = (id, ops, v) => '<select id="' + id + '">' + ops.map(([k, t]) => '<option value="' + k + '"' + (String(v) === String(k) ? ' selected' : '') + '>' + t + '</option>').join('') + '</select>';
      const chk = (id, t, v) => '<label class="in-op"><input type="checkbox" id="' + id + '"' + (v ? ' checked' : '') + '> ' + t + '</label>';
      p.innerHTML = cab('Opciones graficas') + '<div class="in-cuerpo"><div class="in-graf">' +
        '<div class="in-fila"><span>Estilo de la interfaz</span>' + sel('inEstiloSel', ESTILOS, lee(CLAVE_ESTILO, ESTILO_DEFECTO)) + '</div>' +   // v1.337
        '<div class="in-fila"><span>Calidad</span>' + sel('inPreset', [['ultra', 'Ultra'], ['alta', 'Alta'], ['media', 'Media'], ['baja', 'Baja'], ['propia', 'Personalizada']], g.preset) + '</div>' +
        '<div class="in-fila"><span>Resolucion de render</span>' + sel('inRes', [['nativa', 'Nativa de la pantalla'], ['1080', '1920 x 1080'], ['900', '1600 x 900'], ['720', '1280 x 720'], ['540', '960 x 540']], g.res) + '</div>' +
        '<div class="in-fila"><span>FPS objetivo</span>' + sel('inFps', [['0', 'Sin limite'], ['60', '60'], ['45', '45'], ['30', '30']], g.fps) + '</div>' +
        chk('inAA', 'Suavizado de bordes (antialiasing)', g.aa) + chk('inAO', 'Sombras de ambiente', g.ao) + chk('inSombra', 'Sombra en el suelo', g.sombraSuelo) +
        chk('inNav', 'Navegacion optimizada (simplifica al mover la camara)', g.navOpt) + chk('inProg', 'Dibujo progresivo (mas fluido en modelos pesados)', g.progresivo) +
        chk('inFpsVer', 'Mostrar contador de FPS', g.verFps) +
        '<div class="hint">Tambien siguen en "Modelos en proyecto": Dibujar aristas y Modo ligero (no se duplican).</div></div></div>';
      const pq = (id) => p.querySelector('#' + id);   // controles creados en este panel
      const leeForm = () => ({ preset: pq('inPreset').value, res: pq('inRes').value, fps: +pq('inFps').value, aa: pq('inAA').checked, ao: pq('inAO').checked,
        sombraSuelo: pq('inSombra').checked, navOpt: pq('inNav').checked, progresivo: pq('inProg').checked, verFps: pq('inFpsVer').checked });
      p.querySelector('#inPreset').onchange = () => {
        const pr = inPreset(pq('inPreset').value);
        if (pr) { pq('inRes').value = pr.res; pq('inFps').value = String(pr.fps); pq('inAA').checked = pr.aa; pq('inAO').checked = pr.ao; pq('inSombra').checked = pr.sombraSuelo; pq('inNav').checked = pr.navOpt; pq('inProg').checked = pr.progresivo; }
        const v = leeForm(); guarda(CLAVE_GRAF, v); inAplicaGrafica(v);
      };
      p.querySelector('#inEstiloSel').onchange = (e) => { guarda(CLAVE_ESTILO, inEstilo(e.target.value)); };   // v1.337
      p.querySelectorAll('.in-graf select:not(#inPreset):not(#inEstiloSel), .in-graf input').forEach(x => x.onchange = () => { pq('inPreset').value = 'propia'; const v = leeForm(); guarda(CLAVE_GRAF, v); inAplicaGrafica(v); });
    }
    p.querySelector('[data-cerrar]').onclick = () => p.classList.add('hidden');
    if (typeof hazFlotante === 'function' && !p.__flot) { p.__flot = true; try { hazFlotante(p); } catch (e) {} }
  }

  /** Aplica las opciones graficas al visor (solo con las funciones que el visor trae; si alguna no esta, se salta). */
  function inAplicaGrafica(g) {
    if (typeof viewer === 'undefined' || !viewer || !viewer.impl) return false;
    const v = viewer;
    try { if (v.setQualityLevel) v.setQualityLevel(!!g.ao, !!g.aa); } catch (e) {}
    try { if (v.setGroundShadow) v.setGroundShadow(!!g.sombraSuelo); } catch (e) {}
    try { if (v.setOptimizeNavigation) v.setOptimizeNavigation(!!g.navOpt); } catch (e) {}
    try { if (v.setProgressiveRendering) v.setProgressiveRendering(!!g.progresivo); } catch (e) {}
    try {
      const r = v.impl.glrenderer && v.impl.glrenderer();
      const alto = (v.container && v.container.clientHeight) || window.innerHeight;
      if (r && r.setPixelRatio) { r.setPixelRatio(inPixelRatio(g.res, alto, window.devicePixelRatio || 1)); if (v.resize) v.resize(); }
    } catch (e) {}
    try { if (v.impl.setFPSTargets) { const f = +g.fps || 0; if (f) v.impl.setFPSTargets(Math.max(10, f - 15), f, f + 15); } } catch (e) {}
    inContadorFps(!!g.verFps);
    return true;
  }
  let fpsCorriendo = false;
  function inContadorFps(on) {
    let c = $('inFps-cont');
    if (!on) { if (c) c.remove(); fpsCorriendo = false; return; }
    if (!c) { c = document.createElement('div'); c.id = 'inFps-cont'; c.className = 'in-vidrio'; document.body.appendChild(c); }
    if (fpsCorriendo) return;
    fpsCorriendo = true;
    let n = 0, t0 = performance.now();
    const paso = (t) => { if (!fpsCorriendo) return; n++; if (t - t0 >= 1000) { const el = $('inFps-cont'); if (el) el.textContent = Math.round(n * 1000 / (t - t0)) + ' FPS'; n = 0; t0 = t; } requestAnimationFrame(paso); };
    requestAnimationFrame(paso);
  }

  /* ----------------------------- arranque ----------------------------- */
  /** v1.379: "Modelos / Planos" aparece UNA vez en la barra izquierda de quien no es visitante (despues, lo que elija en Componentes a usar). */
  function inOfrecePlanos() {
    if (esVisitante()) return;
    if (!lee('vbim.interfaz.planos-ofrecido', false)) {
      const s = inElegidos(lee(CLAVE_COMP, null)); s.add('in-planos');
      guarda(CLAVE_COMP, [...s]); guarda('vbim.interfaz.planos-ofrecido', true);
    }
    if (!lee('vbim.interfaz.docelem-ofrecido', false)) {   // v1.392: "Documentos del elemento", tambien una vez
      const s = inElegidos(lee(CLAVE_COMP, null)); s.add('in-docelem');
      guarda(CLAVE_COMP, [...s]); guarda('vbim.interfaz.docelem-ofrecido', true);
    }
    if (!lee('vbim.interfaz.versiones-ofrecido', false)) {   // v1.405: "Comparar versiones", tambien una vez
      const s = inElegidos(lee(CLAVE_COMP, null)); s.add('in-versiones');
      guarda(CLAVE_COMP, [...s]); guarda('vbim.interfaz.versiones-ofrecido', true);
    }
    // v1.405: y ENCENDIDO (no en gris, como un modulo apagado). Quien nunca eligio sus modulos (doble clic) sigue con los de
    // fabrica: se enciende solo en esta pagina, sin guardar su lista (asi le siguen llegando los cambios de fabrica); quien
    // ya tiene su lista, se le anade UNA vez (si despues lo apaga con doble clic, se respeta).
    try {
      if (typeof MODULOS_DISPONIBLES !== 'undefined' && MODULOS_DISPONIBLES && MODULOS_DISPONIBLES.add) {
        let propia = false; try { propia = !!localStorage.getItem('visor.modulos.disponibles'); } catch (e) {}
        if (!propia) MODULOS_DISPONIBLES.add('in-versiones');
        else if (!lee('vbim.interfaz.versiones-encendido', false)) {
          MODULOS_DISPONIBLES.add('in-versiones'); guarda('vbim.interfaz.versiones-encendido', true);
          if (typeof guardaModulosDisponibles === 'function') guardaModulosDisponibles();
        }
      }
    } catch (e) {}
    // v1.413: "Verificar levantamiento" y "Flujos hospitalarios", igual que "Comparar versiones": aparecen UNA vez en la barra
    // izquierda y encendidos (despues manda lo que cada uno elija en Componentes a usar o con doble clic)
    for (const [m, k] of [['in-levanta', 'levanta'], ['in-flujos', 'flujos'], ['in-gis', 'gis'], ['in-tierras', 'tierras']]) {   // v1.424: + Visor GIS; v1.425: + Movimiento de tierras
      if (!lee('vbim.interfaz.' + k + '-ofrecido', false)) {
        const s = inElegidos(lee(CLAVE_COMP, null)); s.add(m);
        guarda(CLAVE_COMP, [...s]); guarda('vbim.interfaz.' + k + '-ofrecido', true);
      }
      try {
        if (typeof MODULOS_DISPONIBLES !== 'undefined' && MODULOS_DISPONIBLES && MODULOS_DISPONIBLES.add) {
          let propia = false; try { propia = !!localStorage.getItem('visor.modulos.disponibles'); } catch (e) {}
          if (!propia) MODULOS_DISPONIBLES.add(m);
          else if (!lee('vbim.interfaz.' + k + '-encendido', false)) {
            MODULOS_DISPONIBLES.add(m); guarda('vbim.interfaz.' + k + '-encendido', true);
            if (typeof guardaModulosDisponibles === 'function') guardaModulosDisponibles();
          }
        }
      } catch (e) {}
    }
  }
  function inArranca() {
    document.documentElement.classList.add('in-nueva');
    inOfrecePlanos();
    inEstilo(lee(CLAVE_ESTILO, ESTILO_DEFECTO));   // v1.337
    inAnotaHidden(); inEstilos(); inBarra(); inLateral(); inVigilaPaneles();   // v1.339
    // v1.345: el visor sabe que es visitante al rato de arrancar: entonces se repasa la barra izquierda (solo lo permitido)
    { let vis = esVisitante(), n = 0; const tv = setInterval(() => { const v = esVisitante(); if (v !== vis) { vis = v; inLateral(); inVetaVisitante(); } if (++n > 60) clearInterval(tv); }, 1000); }
    inVetaVisitante();
    // v1.342: la incidencia que se abre en la lista de la derecha se muestra tambien en un recuadro a la IZQUIERDA (sus valores enteros)
    const lista = $('incList');
    if (lista && typeof MutationObserver !== 'undefined') new MutationObserver(() => inIncidenciaIzq()).observe(lista, { attributes: true, attributeFilter: ['class'], subtree: true, childList: true });
    // v1.340: ventanas que se crean despues (p. ej. la de valores de Llenado): se vigilan al aparecer
    if (typeof MutationObserver !== 'undefined') new MutationObserver(() => { inAnotaHidden(); inVigilaPaneles(); }).observe(document.body, { childList: true });
    // las opciones graficas guardadas se aplican cuando el visor esta listo
    let n = 0;
    const t = setInterval(() => { if (inAplicaGrafica(Object.assign({}, inPreset('alta'), lee(CLAVE_GRAF, {}))) || ++n > 120) clearInterval(t); }, 1000);
    // un modulo que se repinta puede recrear botones: la barra lateral se vuelve a ordenar
    const nav = $('modulos');
    if (nav && typeof MutationObserver !== 'undefined') new MutationObserver(() => inLateral()).observe(nav, { childList: true });
  }

  if (typeof window !== 'undefined') {
    window.__interfazNueva = { PERMITIDOS_VISITANTE, inComponentesDe, inElegidos, inEspejoTl, inCierraPaneles, DOCK_POR_ID, ESTILOS, ESTILO_DEFECTO, inEstilo, inElegidos, inPreset, inPixelRatio, COMPONENTES, VARIADOS_BARRA, VARIADOS_MODULOS, DOC_PROYECTO, inArranca, inAplicaGrafica, inPanel };
  }
  /*
   * v1.404: la interfaz ANTIGUA no es para visitantes. El servidor ya les abre en la nueva cualquier direccion del visor;
   * esto cubre la pagina que el navegador repone de su memoria al ir "Atras" (esa no vuelve a pasar por el servidor):
   * si la sesion es ahora de un visitante, la antigua se va a la nueva; y la nueva que se abrio para otra persona se
   * recarga, con los permisos de quien entra ahora.
   */
  function inUrlNueva() {
    const q = new URLSearchParams(location.search); q.set('interfaz', 'nueva');
    return '/' + location.pathname.replace(/^\/+/, '') + '?' + q.toString() + location.hash;   // (sin barras de mas al inicio: nunca "//otro-sitio")
  }
  function inMiraVisitante(alVolver) {
    try {
      fetch('/api/acceso/soy', { credentials: 'same-origin', headers: { Accept: 'application/json' } })
        .then((r) => (r && r.ok ? r.json() : null))
        .then((d) => {
          if (!d || typeof d.visitante !== 'boolean') return;
          if (!ACTIVA && d.visitante) location.replace(inUrlNueva());
          else if (ACTIVA && alVolver && d.visitante !== esVisitante()) location.reload();
        }).catch(() => {});
    } catch (e) {}
  }
  try { window.addEventListener('pageshow', (ev) => { if (ev && ev.persisted) inMiraVisitante(true); }); } catch (e) {}
  if (!ACTIVA) {   // sin "?interfaz=nueva", nada cambia (la interfaz antigua)
    inMiraVisitante(false);
    return;
  }
  // v1.342: es la interfaz PRINCIPAL, para todos ("Ingresar al Visor" la trae); ya no se espera al administrador
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', inArranca); else inArranca();
})();
