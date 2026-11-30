/*
 * LOOKAHEAD 4D (v0.35.0): seguimiento del proyecto a través de los modelos.
 *
 * El cronograma NO se carga aparte: sale del modelo. Cada elemento trae en sus parámetros la partida a la que pertenece y sus fechas (inicio y fin de
 * línea base y, si existen, inicio y fin real). Se elige una vez qué parámetro es cada cosa (pestaña 2, se guarda en el proyecto) y el módulo agrupa los
 * elementos en ACTIVIDADES (misma partida, mismo sector y mismas fechas) con el cálculo de las tablas de planificación, sin otro recorrido del modelo.
 * Ocho pestañas: 1 Modelos · 2 Estructura · 3 Cronograma · 4 Lookahead · 5 Metrado · 6 Sectores · 7 Alertas · 8 Seguimiento.
 * Clic en una actividad aísla sus piezas; «Colorear por estado» pinta el modelo a la fecha de corte; la línea de tiempo mueve el corte.
 */
export function monta(V) {
  const { esc, api, num, PID } = V, $ = (id) => document.getElementById(id);
  const ORDEN = ['codigo', 'descripcion', 'sector', 'inicio', 'fin', 'inicioReal', 'finReal'];
  const ROT = { codigo: 'Partida o referencia', descripcion: 'Descripción de la actividad', sector: 'Sector, bloque o frente', inicio: 'Inicio (línea base)', fin: 'Fin (línea base)', inicioReal: 'Inicio real', finReal: 'Fin real' };
  const PISTA = { codigo: /partida|codigo|código|wbs|edt|referencia|item|ítem/i, descripcion: /descrip|actividad|nombre.*partida|partida(?!.*cod)/i, sector: /sector|bloque|zona|frente|ambiente/i, inicio: /(inicio|comienzo|start|fecha.*ini)(?!.*real)/i, fin: /(fin|termino|término|finish|end|fecha.*fin)(?!.*real)/i, inicioReal: /(inicio|comienzo|start).*real|real.*(inicio|start)|actual.*start/i, finReal: /(fin|termino|término|finish|end).*real|real.*(fin|finish)|actual.*(finish|end)/i };
  const LIN = { avance: { t: 'Avance', titulo: 'Avance de obra', est: ['ejecutado', 'curso', 'atrasado', 'iniciar'], color: '#3fa34d' }, pend: { t: 'Pendiente', titulo: 'Trabajo pendiente', est: ['pendiente'], color: '#8a99a8' } };   // v0.35.5 · las dos líneas de reproducción
  const EST = { ejecutado: ['Ejecutado', '#3fa34d'], curso: ['En ejecución', '#f0a030'], atrasado: ['Atrasado', '#e24b4a'], iniciar: ['Debió iniciar', '#e6c229'], pendiente: ['Pendiente', '#8a99a8'], sinfecha: ['Sin fecha', '#6b7480'] };
  const PES = [['modelos', '1 · Modelos'], ['estructura', '2 · Estructura'], ['cronograma', '3 · Cronograma'], ['lookahead', '4 · Lookahead'], ['metrado', '5 · Metrado'], ['sectores', '6 · Sectores'], ['alertas', '7 · Alertas'], ['seguimiento', '8 · Seguimiento']];

  // ---------- fechas: todo se maneja como número de día (días desde 1970-01-01, sin horas ni zonas) ----------
  const dia = (y, m, d) => { const t = Date.UTC(y, m - 1, d); return Number.isFinite(t) && m >= 1 && m <= 12 && d >= 1 && d <= 31 ? Math.round(t / 864e5) : null; };
  /** El día de un texto de fecha del modelo («24/12/2026», «2026-12-24», «24-12-26», «2026-12-24T00:00», número de serie de Excel). '' = vacío; null = ilegible. */
  const leeFecha = (t) => {
    const s = String(t == null ? '' : t).trim(); if (!s) return '';
    let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(s); if (m) return dia(+m[1], +m[2], +m[3]);
    m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/.exec(s); if (m) return dia(+m[3] < 100 ? 2000 + +m[3] : +m[3], +m[2], +m[1]);
    if (/^\d{5}(\.\d+)?$/.test(s) && +s > 30000 && +s < 80000) return Math.floor(+s) - 25569;
    return null;
  };
  const aISO = (n) => n == null || n === '' ? '' : new Date(n * 864e5).toISOString().slice(0, 10), deISO = (s) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ''); return m ? dia(+m[1], +m[2], +m[3]) : null; };
  const fch = (n) => { if (n == null || n === '') return ''; const d = new Date(n * 864e5); return String(d.getUTCDate()).padStart(2, '0') + '/' + String(d.getUTCMonth() + 1).padStart(2, '0') + '/' + d.getUTCFullYear(); };
  const lunes = (n) => n - ((n + 3) % 7), hoy = () => Math.floor((Date.now() - new Date().getTimezoneOffset() * 6e4) / 864e5);
  const corto = (c) => !c ? '' : c.tipo === 'dim' ? V.DIMS[c.dim] : c.nombre.replace(/^.*\/\s*/, '');

  const L = { cfg: null, puede: false, quien: '', vid: '', H: [], A: [], est: new Set(), soloRC: false, rc: null, cargado: false, error: '', pest: 'lookahead', modo: '', corte: hoy(), color: false, sel: '', q: '', sucio: false, w: null, reloj: null, faltan: [] };
  const cfg0 = () => ({ campos: {}, semanas: 6, reales: {}, protocolos: {}, sinModelos: [], numerados: true });
  const base = () => '/api/modelos/' + PID + '/' + V.VID + '/tabla-planificacion';
  const vivo = () => !!(L.w && document.body.contains(L.w));

  // ---------- datos ----------
  async function cargaCfg() { const d = await api('/api/proyectos/' + PID + '/lookahead', { fresco: true }); L.cfg = d.config || cfg0(); L.puede = !!d.puedeGuardar; L.quien = d.quien || ''; }
  async function guardaCfg() { const d = await api('/api/proyectos/' + PID + '/lookahead', { method: 'PUT', json: { config: L.cfg } }); L.cfg = d.config; L.sucio = false; }
  /** Propone qué parámetro es cada cosa por su nombre (el usuario lo confirma o lo cambia). */
  async function sugiere() { let P = []; try { P = await V.tablas.parametros(); } catch (e) { return 0; } let n = 0; const usados = new Set(Object.values(L.cfg.campos).map(c => c.nombre));
    for (const k of ['inicioReal', 'finReal', 'inicio', 'fin', 'sector', 'codigo', 'descripcion']) { if (L.cfg.campos[k]) continue; const cand = P.filter(x => !usados.has(x.nombre) && PISTA[k].test(x.nombre.replace(/\s*\[[^\]]*\]\s*$/, '').replace(/^.*\/\s*/, ''))), p = cand.find(x => !partes(x.nombre).num) || cand[0];   /* de varios numerados, el que no lleva número */ if (p) { L.cfg.campos[k] = { tipo: 'param', nombre: p.nombre }; usados.add(p.nombre); n++; } }
    try { recetas(P); } catch (e) {} return n; }
  const listo = () => !!(L.cfg && L.cfg.campos.codigo && L.cfg.campos.inicio && L.cfg.campos.fin);
  /*
   * v0.35.2 · PARÁMETROS NUMERADOS. Un modelo puede traer la misma fecha varias veces: «Fecha Inicio Plan», «Fecha Inicio Plan 02», «… 03»… (una pieza que
   * entra en varias actividades). Todos los que comparten nombre y solo cambian en el número final se toman como UNO: cada número es una serie, y cada
   * serie se calcula con sus propios parámetros (el inicio 02 con el fin 02, el real 02…). La partida, la descripción y el sector usan su parámetro
   * numerado si existe y, si no, el único que haya. Así entran todas las fechas cargadas, no solo las del primer parámetro.
   */
  const partes = (nombre) => { let n = String(nombre || ''), pre = '', post = ''; const i = n.lastIndexOf(' / '); if (i >= 0) { pre = n.slice(0, i + 3); n = n.slice(i + 3); } const m = /\s*\[[^\]]*\]\s*$/.exec(n); if (m) { post = m[0]; n = n.slice(0, m.index); }
    const k = /^(.*?\D)[\s_.\-]*\(?0*(\d{1,2})\)?$/.exec(n); return k ? { pre, post, base: k[1].replace(/[\s_.\-(]+$/, ''), num: +k[2] } : { pre, post, base: n, num: 0 }; };
  /** Las series de un parámetro: [{ serie, nombre }] con el propio (serie 1 si no lleva número) y sus hermanos numerados. */
  const series = (P, c) => { if (!c || c.tipo !== 'param') return []; const yo = partes(c.nombre), out = new Map();
    for (const p of P) { const x = partes(p.nombre); if (x.pre === yo.pre && x.post === yo.post && x.base.toLowerCase() === yo.base.toLowerCase()) { const s = x.num || 1; if (!out.has(s) || !x.num) out.set(s, p.nombre); } }
    if (!out.size) out.set(yo.num || 1, c.nombre); return [...out.entries()].sort((a, b) => a[0] - b[0]).map(([serie, nombre]) => ({ serie, nombre })); };
  /** Las recetas a calcular: una por serie de fechas (una sola si no hay numerados o si se desactiva juntarlos). */
  function recetas(P) { const C = L.cfg.campos, junta = L.cfg.numerados !== false, S = {}; for (const k of ORDEN) S[k] = junta ? series(P, C[k]) : [];
    const nums = junta ? [...new Set(S.inicio.map(x => x.serie).filter(n => S.fin.some(y => y.serie === n)))].sort((a, b) => a - b) : [];
    L.series = S; if (nums.length < 2) return [{ serie: 0, campos: Object.fromEntries(ORDEN.filter(k => C[k]).map(k => [k, C[k]])) }];
    return nums.map(n => { const campos = {}; for (const k of ORDEN) { if (!C[k]) continue; const v = S[k].find(x => x.serie === n); if (v) campos[k] = { tipo: 'param', nombre: v.nombre }; else if (['codigo', 'descripcion', 'sector'].includes(k)) campos[k] = C[k]; }   /* sin su numerado, vale el parámetro elegido */ return { serie: n, campos }; }).filter(r => r.campos.codigo && r.campos.inicio && r.campos.fin); }
  async function pide(campos, avisa, rot) { const orden = ORDEN.filter(k => campos[k]), pos = Object.fromEntries(orden.map((k, i) => [k, i]));
    let R = await api(base(), { json: { pestanas: [], grupos: orden.map(k => campos[k]), cantidades: [], porPasos: true } }); const trabajo = R && R.trabajo, t0 = Date.now(); let fallos = 0;
    while (trabajo && vivo()) { await new Promise(r => setTimeout(r, 1000)); let e; try { e = await api(base() + '/' + trabajo, { fresco: true }); fallos = 0; } catch (x) { if (x && x.status && ![502, 503, 504].includes(x.status)) throw x; if (++fallos > 20) throw x; continue; } if (e && e.hojas) { R = e; break; } if (avisa) avisa(rot + (e.fase || 'Calculando sobre el modelo…') + ' · ' + Math.round((Date.now() - t0) / 1000) + ' s'); }
    if (!R || !Array.isArray(R.hojas)) throw new Error('El servidor no devolvió el cálculo.'); return { R, pos }; }
  /** Pide al servidor la agrupación (la misma de las tablas de planificación), una vez por serie de fechas, y arma las hojas con sus fechas. */
  async function calcula(avisa) {
    let P = []; try { P = await V.tablas.parametros(); } catch (e) {} const recs = recetas(P); if (!recs.length) throw new Error('Los parámetros numerados no forman ninguna serie completa (inicio y fin con el mismo número).');
    const H = [], faltan = new Set(); let primero = null;
    for (let i = 0; i < recs.length; i++) { const { R, pos } = await pide(recs[i].campos, avisa, recs.length > 1 ? 'Serie ' + (i + 1) + ' de ' + recs.length + ' · ' : ''); if (!vivo()) return; primero = primero || R; for (const f of (R.faltan || [])) faltan.add(f);
      const g = (h, k) => pos[k] == null ? '' : (h.k[pos[k]] || '');
      for (const h of R.hojas) { const ini = leeFecha(g(h, 'inicio')), fin = leeFecha(g(h, 'fin')), iniR = leeFecha(g(h, 'inicioReal')), finR = leeFecha(g(h, 'finReal'));
        if (recs[i].serie > 1 && ini === '' && fin === '') continue;   /* una serie numerada vacía en una pieza no es una pieza «sin fechas»: ya cuenta en la primera */
        H.push({ m: h.m || '', cod: g(h, 'codigo'), des: g(h, 'descripcion'), sec: g(h, 'sector'), ini: ini === null ? '' : ini, fin: fin === null ? '' : fin, iniR: iniR === null ? '' : iniR, finR: finR === null ? '' : finR, mala: ini === null || fin === null || iniR === null || finR === null, n: h.n, es: h.es, a: h.a || [], an: h.an || [], f: h.f || '', c: h.c || '', serie: recs[i].serie }); } }
    L.auto = primero.auto || { cols: [], unidades: [] }; L.faltan = [...faltan]; L.total = primero.total || 0; L.vid = V.VID; L.nSeries = recs.length; L.H = H;
    L.cargado = true; agrupa();
  }
  const clave = (h) => [h.cod, h.des, h.sec, aISO(h.ini), aISO(h.fin)].join('|');
  /** Las ACTIVIDADES: hojas con la misma partida, descripción, sector y fechas de línea base (de los modelos incluidos). */
  function agrupa() { const m = new Map(), fuera = new Set(L.cfg.sinModelos || []);
    for (const h of L.H) { if (fuera.has(h.m)) continue; const k = clave(h); let a = m.get(k); if (!a) { a = { clave: k, cod: h.cod, des: h.des, sec: h.sec, ini: h.ini, fin: h.fin, n: 0, hojas: [], modelos: new Set() }; m.set(k, a); } a.n += h.n; a.hojas.push(h); a.modelos.add(h.m); }
    L.rc = null; L.A = [...m.values()]; for (const a of L.A) { const r = (L.cfg.reales || {})[a.clave]; a.manIni = r ? deISO(r.ini) : null; a.manFin = r ? deISO(r.fin) : null; }
    const conF = L.A.filter(a => a.ini !== '' && a.fin !== ''); L.obraIni = conF.length ? Math.min(...conF.map(a => a.ini)) : null; L.obraFin = conF.length ? Math.max(...conF.map(a => a.fin)) : null; }
  /** Fechas reales de una hoja: las registradas a mano en la actividad mandan sobre las del modelo. */
  const realH = (a, h) => ({ ini: a.manIni != null ? a.manIni : (a.manFin != null ? a.manFin : h.iniR), fin: a.manFin != null ? a.manFin : h.finR });
  const estadoH = (a, h, corte) => { const r = realH(a, h); if (a.ini === '' || a.fin === '') return 'sinfecha'; if (r.fin !== '' && r.fin <= corte) return 'ejecutado'; if (a.fin < corte) return 'atrasado'; if (r.ini !== '' && r.ini <= corte) return 'curso'; if (a.ini <= corte) return 'iniciar'; return 'pendiente'; };
  /** Estado y avance de una actividad a la fecha de corte. */
  const mide = (a, corte) => { let eje = 0, cur = 0, iniR = '', finR = ''; for (const h of a.hojas) { const r = realH(a, h); if (r.fin !== '' && r.fin <= corte) eje += h.n; else if (r.ini !== '' && r.ini <= corte) cur += h.n; if (r.ini !== '' && (iniR === '' || r.ini < iniR)) iniR = r.ini; if (r.fin !== '' && (finR === '' || r.fin > finR)) finR = r.fin; }
    const est = a.ini === '' || a.fin === '' ? 'sinfecha' : eje >= a.n ? 'ejecutado' : a.fin < corte ? 'atrasado' : (eje > 0 || cur > 0) ? 'curso' : a.ini <= corte ? 'iniciar' : 'pendiente';
    return { est, eje, cur, iniR, finR: eje >= a.n ? finR : '' }; };
  /*
   * v0.35.2 · RUTA CRÍTICA PROPUESTA. El modelo trae fechas, no dependencias: la ruta se DEDUCE. Es la cadena de actividades que se suceden sin holgura —cada una
   * empieza mientras la anterior sigue en curso o a lo más 3 días después de que termina, para saltar un fin de semana— que llega al fin de obra y arranca más atrás.
   * Es una propuesta para revisar, no la ruta de un cronograma con vínculos.
   */
  function rutaCritica() { if (L.rc) return L.rc; const acts = L.A.filter(a => a.ini !== '' && a.fin !== '' && a.fin >= a.ini).sort((a, b) => a.ini - b.ini || a.fin - b.fin), porFin = new Map(), arranque = new Map(), ant = new Map();
    /* antecesora de una actividad: otra que empezó antes y que sigue en curso cuando esta empieza, o que terminó a lo más 3 días antes; de las posibles, la que lleva la cadena más atrás */
    for (const a of acts) { let m = a.ini, p = null; for (let d = a.ini - 3; d <= a.fin; d++) for (const x of (porFin.get(d) || [])) { if (x.ini >= a.ini) continue; const v = arranque.get(x); if (v < m || (v === m && p && x.n > p.n)) { m = v; p = x; } }
      arranque.set(a, m); ant.set(a, p); if (!porFin.has(a.fin)) porFin.set(a.fin, []); porFin.get(a.fin).push(a); }
    let fin = null; for (const a of acts) { if (L.obraFin != null && a.fin < L.obraFin - 3) continue; if (!fin || arranque.get(a) < arranque.get(fin) || (arranque.get(a) === arranque.get(fin) && a.fin > fin.fin)) fin = a; }
    const set = new Set(), orden = []; for (let a = fin; a; a = ant.get(a)) { set.add(a); orden.unshift(a); }
    return (L.rc = { set, orden, dias: fin ? fin.fin - arranque.get(fin) + 1 : 0 }); }
  const ORD_EST = ['ejecutado', 'curso', 'atrasado', 'iniciar', 'pendiente'];
  /** Los botones de estado (con cuántas actividades hay en cada uno) y el de la ruta crítica propuesta; filtran la lista. */
  const botones = (acts) => { const n = {}; for (const a of acts) { const e = mide(a, L.corte).est; n[e] = (n[e] || 0) + 1; } const rc = rutaCritica();
    return '<div class="filab laest">' + ORD_EST.map(k => '<button data-est="' + k + '" class="' + (L.est.has(k) ? 'activo' : '') + '" title="Muestra solo las actividades en este estado"><i style="background:' + EST[k][1] + '"></i>' + EST[k][0] + ' · ' + num(n[k] || 0) + '</button>').join('') + '<button data-rc="1" class="' + (L.soloRC ? 'activo' : '') + '" title="La cadena más larga de actividades que se suceden sin holgura hasta el fin de obra, deducida de las fechas del modelo">◆ Ruta crítica propuesta · ' + num(rc.set.size) + '</button>' + (L.est.size || L.soloRC ? '<button data-est="">Quitar filtros</button>' : '') + '</div>' +
      (L.soloRC ? '<p class="pista">◆ Ruta crítica propuesta: ' + num(rc.set.size) + ' actividades encadenadas sin holgura (cada una empieza mientras la anterior sigue en curso, o a lo más 3 días después de que termina) que llegan al fin de obra · ' + num(rc.dias) + ' días calendario. Se deduce de las fechas: el modelo no trae las dependencias reales, así que es una propuesta para revisar.</p>' : ''); };
  const pasaEst = (a) => (!L.est.size || L.est.has(mide(a, L.corte).est)) && (!L.soloRC || rutaCritica().set.has(a));
  const rombo = (a) => rutaCritica().set.has(a) ? '<span class="larc" title="En la ruta crítica propuesta">◆ </span>' : '';
  const esDe = (acts) => { const s = new Set(); for (const a of acts) for (const h of a.hojas) for (const e of h.es) s.add(e); return s; };
  const semanaN = (n) => L.obraIni == null ? 0 : Math.floor((lunes(n) - lunes(L.obraIni)) / 7) + 1;
  const suma = (hs, j) => { let t = 0; for (const h of hs) if ((h.an[j] || 0) > 0) t += h.a[j]; return t; };
  const f2 = (v) => v ? (Math.round(v * 100) / 100).toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '';

  // ---------- modelo: aislar y colorear ----------
  const aisla = (acts, k) => { L.sel = k || ''; const s = esDe(acts); if (s.size) V.muestraSolo(s, true); };
  /* v0.35.5 · con una línea de reproducción activa (L.modo) solo se ven sus piezas: «avance» = ejecutado, en ejecución, atrasado y debió iniciar; «pend» = pendiente.
     Lo demás se oculta (no queda en gris tapando el avance). Sin línea activa, se colorea todo como antes. */
  function colorea() { const suelta = () => { if (L.modoVis) { L.modoVis = false; V.muestraSolo(null, false); } };
    if (!L.color) { suelta(); V.TINTES = new Map(); V.aplicaTintes(); return; } const T = new Map(), rgb = {}, PRI = { sinfecha: 0, ejecutado: 1, pendiente: 2, iniciar: 3, curso: 4, atrasado: 5 }, P2 = new Map(), E2 = new Map(); for (const k in EST) rgb[k] = V.hexLin(EST[k][1]);
    for (const a of L.A) for (const h of a.hojas) { const est = estadoH(a, h, L.corte), p = PRI[est]; for (const e of h.es) { const q = P2.get(e); if (q == null || p > q) { P2.set(e, p); E2.set(e, est); } } }   /* una pieza con varias actividades toma el estado más urgente */
    const lin = LIN[L.modo];
    if (lin) { const ver = new Set(); for (const [e, est] of E2) if (lin.est.includes(est)) { ver.add(e); T.set(e, rgb[est]); } V.muestraSolo(ver, false); L.modoVis = true; }
    else { suelta(); for (const [e, est] of E2) T.set(e, rgb[est]); }
    V.TINTES = T; V.aplicaTintes(); }

  // ---------- la ventana del lookahead: semanas desde el lunes de la fecha de corte ----------
  /* v0.35.3 · la ventana incluye SEMANAS ATRÁS (lo ya ejecutado y cuándo estaba programado) además de las que vienen. Una actividad sale en las semanas
     de su línea base, esté o no ejecutada; lo que debió terminar antes de la semana del corte y sigue pendiente sale una sola vez, arrastrado, en esa semana. */
  function ventana() { const wc = lunes(L.corte), N = L.cfg.semanas || 6, at = Math.max(0, L.cfg.atras == null ? 99 : L.cfg.atras), tope = L.obraIni != null ? Math.max(0, Math.round((wc - lunes(L.obraIni)) / 7)) : 0, B = Math.min(at >= 99 ? tope : at, Math.max(tope, 0), 200), sem = [];
    for (let i = -B; i < N; i++) { const a0 = wc + i * 7; sem.push({ ini: a0, fin: a0 + 6, n: semanaN(a0), acts: [], pasada: i < 0, corte: i === 0 }); }
    const sc = sem[B];
    for (const a of L.A) { if (a.ini === '' || a.fin === '') continue; const m = mide(a, L.corte); a._m = m; a._arr = a.fin < wc && m.est !== 'ejecutado'; a._ult = null;
      if (a._arr) { sc.acts.push(a); a._ult = sc; continue; }
      for (const s of sem) { if (a.ini <= s.fin && a.fin >= s.ini) { s.acts.push(a); a._ult = s; } } }
    for (const s of sem) s.acts.sort((x, y) => (x.sec || '').localeCompare(y.sec || '', 'es', { numeric: true }) || x.ini - y.ini || (x.cod || '').localeCompare(y.cod || '', 'es', { numeric: true }));
    return sem; }

  // ---------- protocolo: documento que se genera con el resultado del análisis de una actividad ----------
  function protocolo(a) {
    const P = L.cfg.protocolos = L.cfg.protocolos || {}; let p = P[a.clave];
    if (!p) { if (!L.puede) return alert('Tu nivel de acceso permite ver los protocolos, no emitirlos.'); let mx = 0; for (const k in P) { const n = +(/(\d+)$/.exec(P[k].n) || [0, 0])[1]; if (n > mx) mx = n; } p = P[a.clave] = { n: 'PL-' + String(mx + 1).padStart(3, '0'), por: L.quien, cuando: new Date().toISOString() }; guardaCfg().catch(e => alert('El protocolo se generó, pero no se pudo guardar su número: ' + e.message)); pinta(); }
    const m = mide(a, L.corte), AU = L.auto || { cols: [], unidades: [] }, ids = [...esDe([a])].sort((x, y) => x - y), obs = [];
    if (m.est === 'atrasado') obs.push('La actividad debió terminar el ' + fch(a.fin) + ' y a la fecha de corte lleva ' + (L.corte - a.fin) + ' día(s) de atraso, con ' + num(a.n - m.eje) + ' pieza(s) pendiente(s).');
    if (m.est === 'iniciar') obs.push('La actividad debió iniciar el ' + fch(a.ini) + ' y no registra inicio real.');
    if (m.est === 'ejecutado' && m.finR !== '' && m.finR > a.fin) obs.push('La actividad terminó el ' + fch(m.finR) + ', ' + (m.finR - a.fin) + ' día(s) después de su fin de línea base.');
    if (m.est === 'ejecutado' && m.finR !== '' && m.finR <= a.fin) obs.push('La actividad terminó dentro de su línea base.');
    if (m.est === 'curso') obs.push('Actividad en ejecución: ' + num(m.eje) + ' de ' + num(a.n) + ' pieza(s) ejecutadas.');
    if (m.est === 'pendiente') obs.push('Actividad programada; aún no le corresponde iniciar a la fecha de corte.');
    if (a.hojas.some(h => h.mala)) obs.push('Hay piezas con fechas que no se pudieron leer en el modelo.');
    const sel = document.querySelector('.vtop select'), modelo = sel && sel.selectedOptions[0] ? sel.selectedOptions[0].textContent.trim() : '', pry = document.querySelector('.vtop .pastilla');
    const fila = (a1, b1) => '<tr><th>' + esc(a1) + '</th><td>' + esc(b1 == null || b1 === '' ? '—' : b1) + '</td></tr>';
    const html = '<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>Protocolo ' + esc(p.n) + '</title><style>body{font:13px/1.45 "Segoe UI",Arial,sans-serif;color:#1f2937;margin:28px auto;max-width:820px;padding:0 20px}header{display:flex;align-items:center;gap:16px;border-bottom:3px solid #df0b19;padding-bottom:10px}header img{height:46px}header div{flex:1}h1{font-size:19px;margin:0;color:#17304f}h2{font-size:14px;color:#17304f;margin:20px 0 6px;border-bottom:1px solid #d0d7e0;padding-bottom:3px}table{border-collapse:collapse;width:100%}th,td{border:1px solid #d0d7e0;padding:5px 8px;text-align:left;vertical-align:top}th{background:#eef2f6;width:32%;font-weight:600}.n{font:600 16px "Segoe UI",Arial;color:#17304f}.ids{font:11px Consolas,monospace;word-break:break-all}.firmas{display:grid;grid-template-columns:repeat(3,1fr);gap:26px;margin-top:54px}.firmas div{border-top:1px solid #1f2937;padding-top:5px;text-align:center}.est{display:inline-block;padding:1px 10px;border-radius:10px;color:#fff;font-weight:600}button{font:inherit;padding:6px 14px;margin:14px 0}@media print{button{display:none}body{margin:0}}</style></head><body>' +
      '<header><img src="' + location.origin + '/img/anin-logo.png" alt=""><div><h1>Protocolo de verificación de actividad</h1>Autoridad Nacional de Infraestructura · Seguimiento por modelo (lookahead)</div><span class="n">' + esc(p.n) + '</span></header><button onclick="print()">Imprimir o guardar como PDF</button>' +
      '<h2>Datos generales</h2><table>' + fila('Proyecto', pry ? pry.textContent.trim() : '') + fila('Archivo', modelo.split(' · ')[0]) + fila('Modelo', [...a.modelos].filter(x => x && !/acmsession=/i.test(x)).join(', ')) + fila('Fecha de corte del análisis', fch(L.corte)) + fila('Emitido', new Date(p.cuando).toLocaleString('es-PE', { dateStyle: 'short', timeStyle: 'short' }) + (p.por ? ' · ' + p.por : '')) + '</table>' +
      '<h2>Actividad</h2><table>' + fila('Partida o referencia', a.cod) + fila('Descripción', a.des) + fila('Sector', a.sec) + fila('Semana de obra', 'S' + semanaN(a.ini) + (semanaN(a.fin) !== semanaN(a.ini) ? ' a S' + semanaN(a.fin) : '')) + fila('Inicio y fin de línea base', fch(a.ini) + ' al ' + fch(a.fin) + ' (' + (a.fin - a.ini + 1) + ' día(s))') + fila('Inicio y fin real', (m.iniR !== '' ? fch(m.iniR) : 'sin inicio real') + ' · ' + (m.finR !== '' ? fch(m.finR) : 'sin fin real')) + '</table>' +
      '<h2>Resultado del análisis</h2><table><tr><th>Estado a la fecha de corte</th><td><span class="est" style="background:' + EST[m.est][1] + '">' + EST[m.est][0] + '</span></td></tr>' + fila('Piezas del modelo', num(a.n) + ' en total · ' + num(m.eje) + ' ejecutada(s) · ' + num(m.cur) + ' en ejecución · ' + num(a.n - m.eje - m.cur) + ' por ejecutar') + fila('Avance', (a.n ? Math.round(m.eje / a.n * 100) : 0) + ' %') +
      AU.cols.map((c, j) => { const v = suma(a.hojas, j); return v && j < 4 ? fila(c + ((AU.unidades[j] || [])[0] ? ' (' + AU.unidades[j][0] + ')' : ''), f2(v)) : ''; }).join('') + fila('Observaciones', obs.join(' ')) + '</table>' +
      '<h2>Piezas verificadas (ID del elemento)</h2><p class="ids">' + ids.slice(0, 600).join('; ') + (ids.length > 600 ? ' … y ' + num(ids.length - 600) + ' más' : '') + '</p>' +
      '<h2>Conformidad</h2><table>' + fila('Resultado de la verificación en campo', ' ') + fila('Observaciones de campo', ' ') + '</table><div class="firmas"><div>Elaborado por</div><div>Revisado por</div><div>Aprobado por</div></div></body></html>';
    const u = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' })); window.open(u, '_blank'); setTimeout(() => URL.revokeObjectURL(u), 60000);
  }

  // ---------- piezas de la interfaz ----------
  const chip = (est) => '<span class="lachip" style="background:' + EST[est][1] + '">' + EST[est][0] + '</span>';
  const filtra = (acts) => { const q = L.q.trim().toLowerCase(); return q ? acts.filter(a => (a.cod + ' ' + a.des + ' ' + a.sec).toLowerCase().includes(q)) : acts; };
  const POR = new Map();   /* clave de fila -> actividades que aísla */
  const tr = (k, acts, celdas, cls) => { POR.set(k, acts); return '<tr class="clic' + (cls ? ' ' + cls : '') + (L.sel === k ? ' sel' : '') + '" data-k="' + esc(k) + '">' + celdas + '</tr>'; };
  const vacio = (t) => '<p class="pista" style="padding:10px 4px">' + t + '</p>';

  function vModelos() { const m = new Map(); for (const h of L.H) { let x = m.get(h.m); if (!x) { x = { n: 0, con: 0, sin: 0 }; m.set(h.m, x); } x.n += h.n; if (h.ini !== '' && h.fin !== '') x.con += h.n; else x.sin += h.n; }
    const fuera = new Set(L.cfg.sinModelos || []), ses = [...m.keys()].some(k => /\.svf2?(\?|$)|[?&]acmsession=/i.test(k));
    return '<p class="pista">Los modelos del federado y cuántas de sus piezas traen fechas. Desmarca los que no entran al seguimiento.' + (V.rehaceIndice ? ' <button id="laReIdx" title="Vuelve a leer el índice de parámetros de este modelo. No se suprime ni se vuelve a traer el documento; tarda unos minutos y el visor se recarga.">Volver a leer el índice</button>' : '') + '</p>' + (ses ? '<p class="tpaviso">El índice de este modelo es anterior a la regla que reconoce los modelos que componen un federado: por eso aparece una sesión de Autodesk como único modelo.' + (V.rehaceIndice ? ' Usa «Volver a leer el índice».' : '') + '</p>' : '') + '<table class="tptabla"><tr><th>Entra</th><th>Modelo</th><th>Piezas</th><th>Con fechas</th><th>Sin fechas</th></tr>' +
      [...m.entries()].sort((a, b) => a[0].localeCompare(b[0], 'es', { numeric: true })).map(([k, x]) => '<tr><td><input type="checkbox" data-mod="' + esc(k) + '"' + (fuera.has(k) ? '' : ' checked') + '></td><td>' + esc(k || '(sin modelo)') + '</td><td class="num">' + num(x.n) + '</td><td class="num">' + num(x.con) + '</td><td class="num">' + (x.sin ? '<span class="tpaviso">' + num(x.sin) + '</span>' : '0') + '</td></tr>').join('') + '</table>'; }

  function vEstructura() { const C = L.cfg.campos;
    let h = '<p class="pista">Indica una vez qué parámetro del modelo es cada cosa; queda guardado en el proyecto. La partida y las dos fechas de línea base son obligatorias.</p><div class="lacampos">' +
      ORDEN.map(k => '<div class="tpfila"><span class="pista" style="min-width:170px">' + ROT[k] + (['codigo', 'inicio', 'fin'].includes(k) ? ' *' : '') + '</span><span class="tpcampo" title="' + esc(C[k] ? (C[k].nombre || corto(C[k])) : '') + '">' + (C[k] ? esc(C[k].tipo === 'dim' ? '● ' + corto(C[k]) : C[k].nombre) + ((L.series && (L.series[k] || []).length > 1 && L.cfg.numerados !== false) ? ' <span class="lanum" title="' + esc(L.series[k].map(x => x.nombre).join('\n')) + '">+ ' + (L.series[k].length - 1) + ' numerado(s)</span>' : '') : '<span class="pista">sin elegir</span>') + '</span><button data-elige="' + k + '">Elegir</button><button data-quita="' + k + '" title="Quitar"' + (C[k] ? '' : ' disabled') + '>✕</button></div>').join('') + '</div>' +
      '<label class="pista" style="display:block;margin:6px 0"><input type="checkbox" id="laNum"' + (L.cfg.numerados !== false ? ' checked' : '') + '> Juntar los parámetros que solo cambian en el número final (02, 03, 04…): cada número es una serie de fechas de la misma pieza' + (L.nSeries > 1 ? ' · <b>' + L.nSeries + ' series</b> en este modelo' : '') + '</label>' +
      '<div class="filab" style="margin:8px 0"><button class="primario" id="laCalc">' + (L.cargado ? 'Volver a calcular' : 'Calcular') + '</button>' + (L.puede ? '<button id="laGuarda">Guardar en el proyecto</button>' : '') + '<button id="laSug" title="Propone los parámetros por su nombre">Proponer por el nombre</button><span class="pista" id="laMsg"></span></div>';
    if (!L.cargado) return h;
    const m = new Map(); for (const a of L.A) { const k = a.cod + '\u0001' + a.des; let x = m.get(k); if (!x) { x = { cod: a.cod, des: a.des, acts: [], n: 0, sin: 0 }; m.set(k, x); } x.acts.push(a); x.n += a.n; if (a.ini === '' || a.fin === '') x.sin += a.n; }
    h += '<table class="tptabla"><tr><th>Partida</th><th>Descripción</th><th>Actividades</th><th>Piezas</th><th>Sin fechas</th></tr>' + [...m.values()].sort((a, b) => a.cod.localeCompare(b.cod, 'es', { numeric: true })).map(x => tr('e:' + x.cod + '|' + x.des, x.acts, '<td class="mono">' + (x.cod ? esc(x.cod) : '<span class="tpaviso">(sin partida)</span>') + '</td><td>' + esc(x.des) + '</td><td class="num">' + num(x.acts.length) + '</td><td class="num">' + num(x.n) + '</td><td class="num">' + (x.sin ? '<span class="tpaviso">' + num(x.sin) + '</span>' : '') + '</td>')).join('') + '</table>';
    return h; }

  function vCronograma() { const todas = filtra(L.A.filter(a => a.ini !== '' && a.fin !== '')), acts = todas.filter(pasaEst).sort((a, b) => a.ini - b.ini || a.fin - b.fin); if (!todas.length) return vacio('No hay actividades con fechas.');
    const d0 = L.obraIni, d1 = L.obraFin, an = Math.max(1, d1 - d0 + 1), pc = Math.max(0, Math.min(100, (L.corte - d0) / an * 100));
    return botones(todas) + '<p class="pista">' + num(acts.length) + ' actividades · del ' + fch(d0) + ' al ' + fch(d1) + ' (' + num(an) + ' días) · la línea roja es la fecha de corte</p><table class="tptabla"><tr><th>Descripción</th><th>Referencia</th><th>Sector</th><th>Inicio LB</th><th>Fin LB</th><th>Días</th><th>Piezas</th><th>Estado</th><th style="min-width:220px">Programa</th></tr>' +
      acts.slice(0, 1500).map(a => { const m = mide(a, L.corte); return tr('c:' + a.clave, [a], '<td>' + rombo(a) + esc(a.des || a.cod) + '</td><td class="mono">' + esc(a.cod) + '</td><td>' + esc(a.sec) + '</td><td>' + fch(a.ini) + '</td><td>' + fch(a.fin) + '</td><td class="num">' + (a.fin - a.ini + 1) + '</td><td class="num">' + num(a.n) + '</td><td>' + chip(m.est) + '</td><td><div class="labarra"><i style="left:' + ((a.ini - d0) / an * 100).toFixed(2) + '%;width:' + Math.max(0.6, (a.fin - a.ini + 1) / an * 100).toFixed(2) + '%;background:' + EST[m.est][1] + '"></i><u style="left:' + pc.toFixed(2) + '%"></u></div></td>'); }).join('') + '</table>' + (acts.length > 1500 ? vacio('Se muestran las primeras 1,500 actividades: usa el buscador para acotar.') : ''); }

  function vLookahead() { const sem = ventana(), tot = new Set(), P = L.cfg.protocolos || {}; let piezas = 0, arr = 0, h = '';
    const unicas = new Set(); for (const s of sem) for (const a of filtra(s.acts)) unicas.add(a);
    for (const s of sem) { const acts = filtra(s.acts).filter(pasaEst); let secAnt = null;
      h += '<tr class="lasem' + (s.pasada ? ' lapas' : '') + '"><td colspan="9">Semana ' + s.n + ' · del ' + fch(s.ini) + ' al ' + fch(s.fin) + (s.corte ? ' · semana del corte' : s.pasada ? ' · anterior al corte' : '') + ' · ' + num(acts.length) + ' actividad(es)</td></tr>';
      for (const a of acts) { if (!tot.has(a)) { tot.add(a); piezas += a.n; if (a._arr) arr++; } const m = a._m;
        if (L.cfg.campos.sector && a.sec !== secAnt) { secAnt = a.sec; h += '<tr class="lasec"><td colspan="9">' + esc(a.sec || '(sin sector)') + '</td></tr>'; }
        const pr = a._ult !== s ? '<span class="pista">→ S' + a._ult.n + '</span>' : (P[a.clave] ? '<button class="laprot" data-prot="' + esc(a.clave) + '" title="Abrir el protocolo">' + esc(P[a.clave].n) + '</button>' : '<button class="laprot" data-prot="' + esc(a.clave) + '" title="Generar el protocolo de esta actividad con el resultado del análisis">+</button>');
        h += tr('l:' + s.n + ':' + a.clave, [a], '<td style="padding-left:18px">' + (a._arr ? '<span class="tpmal" title="Arrastrada: debió terminar antes de esta semana">↳ </span>' : '') + rombo(a) + esc(a.des || a.cod) + '</td><td class="mono">' + esc(a.cod) + '</td><td>' + fch(a.ini) + '</td><td>' + fch(a.fin) + '</td><td>' + fch(m.iniR) + '</td><td>' + fch(m.finR) + '</td><td class="num">' + num(a.n) + '</td><td>' + chip(m.est) + '</td><td>' + pr + '</td>'); } }
    return botones([...unicas]) + '<p class="pista">' + num(tot.size) + ' actividades en ' + sem.length + ' semanas · ' + num(piezas) + ' piezas · <b>' + num(arr) + '</b> arrastrada(s) al corte · semana 1 = ' + fch(lunes(L.obraIni)) + ' (inicio de obra) · cada semana lista lo programado en ella, ejecutado o no; lo pendiente de semanas anteriores sale arrastrado (↳) en la semana del corte</p>' +
      '<table class="tptabla"><tr><th>Semana / descripción</th><th>Referencia</th><th>Inicio LB</th><th>Fin LB</th><th>Inicio real</th><th>Fin real</th><th>Piezas</th><th>Estado</th><th>Prot.</th></tr>' + h + '</table>'; }

  function vMetrado() { const sem = ventana(), AU = L.auto || { cols: [], unidades: [] }, J = [0, 2, 3].filter(j => AU.cols[j]); let h = '';
    for (const s of sem) { const m = new Map();
      for (const a of L.A) { if (a.fin === '' ) continue; const prog = a.fin >= s.ini && a.fin <= s.fin; for (const hj of a.hojas) { const r = realH(a, hj), ej = r.fin !== '' && r.fin >= s.ini && r.fin <= s.fin; if (!prog && !ej) continue; const k = a.cod + '\u0001' + a.des; let x = m.get(k); if (!x) { x = { cod: a.cod, des: a.des, acts: new Set(), pn: 0, en: 0, p: J.map(() => 0), e: J.map(() => 0) }; m.set(k, x); } x.acts.add(a); if (prog) { x.pn += hj.n; J.forEach((j, i) => { if ((hj.an[j] || 0) > 0) x.p[i] += hj.a[j]; }); } if (ej) { x.en += hj.n; J.forEach((j, i) => { if ((hj.an[j] || 0) > 0) x.e[i] += hj.a[j]; }); } } }
      h += '<tr class="lasem' + (s.pasada ? ' lapas' : '') + '"><td colspan="' + (4 + J.length * 2) + '">Semana ' + s.n + ' · del ' + fch(s.ini) + ' al ' + fch(s.fin) + (s.corte ? ' · semana del corte' : s.pasada ? ' · anterior al corte' : '') + '</td></tr>' + ([...m.values()].sort((a, b) => a.cod.localeCompare(b.cod, 'es', { numeric: true })).map(x => tr('m:' + s.n + ':' + x.cod + '|' + x.des, [...x.acts], '<td style="padding-left:18px">' + esc(x.des || x.cod) + '</td><td class="mono">' + esc(x.cod) + '</td><td class="num">' + num(x.pn) + '</td><td class="num">' + num(x.en) + '</td>' + J.map((j, i) => '<td class="num">' + f2(x.p[i]) + '</td><td class="num">' + f2(x.e[i]) + '</td>').join(''))).join('') || '<tr><td colspan="' + (4 + J.length * 2) + '" class="pista" style="padding-left:18px">Nada programado ni ejecutado esta semana.</td></tr>'); }
    return '<p class="pista">Por semana y partida: lo programado (actividades que terminan esa semana según la línea base) y lo ejecutado (piezas con fin real en esa semana).</p><table class="tptabla"><tr><th>Semana / partida</th><th>Referencia</th><th>Piezas prog.</th><th>Piezas ejec.</th>' + J.map(j => '<th>' + esc(AU.cols[j]) + ' prog.' + ((AU.unidades[j] || [])[0] ? ' (' + esc(AU.unidades[j][0]) + ')' : '') + '</th><th>' + esc(AU.cols[j]) + ' ejec.</th>').join('') + '</tr>' + h + '</table>'; }

  function vSectores() { if (!L.cfg.campos.sector) return vacio('Elige en la pestaña «2 · Estructura» el parámetro del sector, bloque o frente para repartir el lookahead.');
    const sem = ventana(), m = new Map(); for (const s of sem) for (const a of s.acts) { let x = m.get(a.sec); if (!x) { x = { acts: new Set() }; m.set(a.sec, x); } x.acts.add(a); }
    return '<p class="pista">Las actividades abiertas en las ' + sem.length + ' semanas del lookahead, por sector. Clic en un sector aísla sus piezas.</p><table class="tptabla"><tr><th>Sector</th><th>Actividades</th><th>Piezas</th><th>Ejecutadas</th><th>Atrasadas</th><th>Avance</th></tr>' +
      [...m.entries()].sort((a, b) => a[0].localeCompare(b[0], 'es', { numeric: true })).map(([k, x]) => { const acts = [...x.acts]; let n = 0, eje = 0, atr = 0; for (const a of acts) { n += a.n; eje += a._m.eje; if (a._m.est === 'atrasado') atr++; } const p = n ? Math.round(eje / n * 100) : 0;
        return tr('s:' + k, acts, '<td>' + esc(k || '(sin sector)') + '</td><td class="num">' + num(acts.length) + '</td><td class="num">' + num(n) + '</td><td class="num">' + num(eje) + '</td><td class="num">' + (atr ? '<span class="tpmal">' + num(atr) + '</span>' : '0') + '</td><td><div class="labarra"><i style="left:0;width:' + p + '%;background:' + EST.ejecutado[1] + '"></i></div> ' + p + ' %</td>'); }).join('') + '</table>'; }

  /* v0.35.2 · ALERTAS: cada grupo dice QUÉ pasa, por qué importa y qué hacer; se abre para ver sus actividades (con partida, sector, piezas y el dato que la delata) */
  function vAlertas() { const c = L.corte, G = [], pz = (acts) => acts.reduce((t, a) => t + a.n, 0), ms = L.A.map(a => [a, mide(a, c)]);
    const de = (id, nivel, t, que, hacer, acts, det) => { if (acts.length) G.push({ id, nivel, t, que, hacer, acts, det }); };
    de('atr', 'alta', 'Actividades atrasadas', 'Su fin de línea base ya pasó (es anterior a la fecha de corte) y todavía tienen piezas sin fin real.', 'Revisar en campo si ya se ejecutaron (y registrar su fin real) o reprogramarlas.', ms.filter(x => x[1].est === 'atrasado').map(x => x[0]).sort((x, y) => x.fin - y.fin), a => 'debió terminar el ' + fch(a.fin) + ' · ' + (c - a.fin) + ' día(s) de atraso');
    de('ini', 'alta', 'Actividades que debieron iniciar', 'Su inicio de línea base ya pasó y no registran inicio real, aunque su fin aún no vence.', 'Confirmar si ya empezaron y registrar el inicio real.', ms.filter(x => x[1].est === 'iniciar').map(x => x[0]).sort((x, y) => x.ini - y.ini), a => 'debió iniciar el ' + fch(a.ini) + ' · hace ' + (c - a.ini) + ' día(s)');
    de('tar', 'media', 'Actividades terminadas con atraso', 'Ya están ejecutadas, pero su fin real fue posterior a su fin de línea base.', 'Sirve para medir el desvío; no requiere acción sobre el modelo.', ms.filter(x => x[1].est === 'ejecutado' && x[1].finR !== '' && x[1].finR > x[0].fin).map(x => x[0]), a => 'fin de línea base ' + fch(a.fin) + ' · terminó ' + (mide(a, c).finR - a.fin) + ' día(s) después');
    de('inv', 'media', 'Fechas invertidas', 'El fin de línea base es anterior al inicio: la fecha está mal cargada en el modelo.', 'Corregir las fechas de esas piezas en el modelo.', L.A.filter(a => a.ini !== '' && a.fin !== '' && a.fin < a.ini), a => 'inicio ' + fch(a.ini) + ' · fin ' + fch(a.fin));
    de('sinf', 'media', 'Piezas sin fechas de línea base', 'Tienen partida, pero les falta el inicio o el fin: no entran al cronograma ni al lookahead.', 'Cargar las fechas en el modelo, o excluir su modelo en «1 · Modelos» si no se programan.', L.A.filter(a => (a.ini === '' || a.fin === '') && a.cod), () => 'sin inicio o sin fin');
    de('sinp', 'media', 'Piezas con fechas pero sin partida', 'Están programadas, pero no dicen a qué partida pertenecen: no se pueden metrar ni agrupar por partida.', 'Cargar el código de partida en el modelo.', L.A.filter(a => !a.cod && a.ini !== '' && a.fin !== ''), a => fch(a.ini) + ' al ' + fch(a.fin));
    de('nada', 'baja', 'Piezas sin partida ni fechas', 'No traen ningún dato de programación (suelen ser ejes, niveles, anotaciones o elementos que no se construyen).', 'No requieren acción si no son parte de la obra; si lo son, cargar sus datos.', L.A.filter(a => !a.cod && (a.ini === '' || a.fin === '')), () => '');
    de('mala', 'media', 'Fechas que no se pudieron leer', 'El parámetro tiene un texto que no es una fecha reconocible.', 'Usar el formato día/mes/año (24/12/2026) o año-mes-día.', L.A.filter(a => a.hojas.some(h => h.mala)), () => '');
    if (!G.length) return vacio('Sin alertas a la fecha de corte.');
    const COL = { alta: '#e24b4a', media: '#f0a030', baja: '#8a99a8' }; L.alAb = L.alAb || new Set();
    return '<p class="pista">Lo que conviene revisar a la fecha de corte (' + fch(c) + '). Clic en un aviso lo abre y aísla sus piezas en el modelo.</p>' + (L.faltan.length ? '<p class="tpaviso">Este modelo no tiene los parámetros: ' + esc(L.faltan.map(n => n.replace(/^.*\/\s*/, '')).join(', ')) + '</p>' : '') +
      G.map(g => { const ab = L.alAb.has(g.id), acts = filtra(g.acts); POR.set('a:' + g.id, g.acts);
        return '<div class="lalerta" style="border-left-color:' + COL[g.nivel] + '"><div class="lalcab" data-al="' + g.id + '"><b>' + (ab ? '− ' : '+ ') + esc(g.t) + '</b> <span class="lachip" style="background:' + COL[g.nivel] + '">' + num(g.acts.length) + ' actividad(es) · ' + num(pz(g.acts)) + ' pieza(s)</span><div class="pista"><b>Qué pasa:</b> ' + esc(g.que) + '<br><b>Qué hacer:</b> ' + esc(g.hacer) + '</div></div>' +
          (ab ? '<table class="tptabla"><tr><th>Actividad</th><th>Partida</th><th>Sector</th><th>Piezas</th><th>Detalle</th></tr>' + acts.slice(0, 300).map(a => tr('a:' + g.id + ':' + a.clave, [a], '<td>' + (a.des ? esc(a.des) : '<span class="pista">(sin descripción)</span>') + '</td><td class="mono">' + (a.cod ? esc(a.cod) : '<span class="pista">(sin partida)</span>') + '</td><td>' + esc(a.sec) + '</td><td class="num">' + num(a.n) + '</td><td class="pista">' + esc(g.det(a)) + '</td>')).join('') + (acts.length > 300 ? '<tr><td colspan="5" class="pista">… y ' + num(acts.length - 300) + ' más: usa el buscador para acotar.</td></tr>' : '') + '</table>' : '') + '</div>'; }).join(''); }

  function vSeguimiento() { const c = L.corte, conF = L.A.filter(a => a.ini !== '' && a.fin !== ''), tot = conF.reduce((t, a) => t + a.n, 0); if (!tot) return vacio('No hay actividades con fechas.');
    let prog = 0, real = 0; for (const a of conF) { if (a.fin <= c) prog += a.n; real += mide(a, c).eje; }
    const w0 = lunes(L.obraIni), nS = Math.max(1, Math.ceil((L.obraFin - w0 + 1) / 7)), P = new Array(nS).fill(0), Rl = new Array(nS).fill(0);
    for (const a of conF) { P[Math.min(nS - 1, Math.max(0, Math.floor((a.fin - w0) / 7)))] += a.n; for (const h of a.hojas) { const r = realH(a, h); if (r.fin !== '') Rl[Math.min(nS - 1, Math.max(0, Math.floor((r.fin - w0) / 7)))] += h.n; } }
    for (let i = 1; i < nS; i++) { P[i] += P[i - 1]; Rl[i] += Rl[i - 1]; }
    const W = 640, Hh = 190, x = (i) => 36 + (nS > 1 ? i / (nS - 1) : 0) * (W - 50), y = (v) => 10 + (1 - v / tot) * (Hh - 34), sc = Math.min(nS - 1, Math.max(0, Math.floor((c - w0) / 7))), linea = (S, hasta) => S.slice(0, hasta + 1).map((v, i) => (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(v).toFixed(1)).join(' ');
    const sem = ventana(), vis = []; for (const s of sem) for (const a of filtra(s.acts)) if (!vis.includes(a)) vis.push(a);
    return '<div class="lakpis"><div><b>' + Math.round(prog / tot * 100) + ' %</b><span>avance programado al corte</span></div><div><b>' + Math.round(real / tot * 100) + ' %</b><span>avance real al corte</span></div><div><b>' + num(real) + ' / ' + num(tot) + '</b><span>piezas ejecutadas</span></div><div><b class="' + (real < prog ? 'tpmal' : '') + '">' + (real - prog >= 0 ? '+' : '') + num(real - prog) + '</b><span>piezas respecto al programa</span></div></div>' +
      '<div class="lacurva" id="laCurva"><button class="agr" id="laAgr" title="Agrandar o reducir">⤢</button><svg viewBox="0 0 ' + W + ' ' + Hh + '" preserveAspectRatio="none" role="img" aria-label="Curva de avance programado y real por semana"><line x1="36" y1="' + y(0) + '" x2="' + (W - 14) + '" y2="' + y(0) + '" stroke="currentColor" opacity=".3"/><line x1="36" y1="' + y(tot) + '" x2="' + (W - 14) + '" y2="' + y(tot) + '" stroke="currentColor" opacity=".15"/><text x="2" y="' + (y(tot) + 4) + '" font-size="10" fill="currentColor">100 %</text><text x="14" y="' + (y(0) + 4) + '" font-size="10" fill="currentColor">0</text>' +
      '<path d="' + linea(P, nS - 1) + '" fill="none" stroke="#5aa9e6" stroke-width="2"/><path d="' + linea(Rl, sc) + '" fill="none" stroke="' + EST.ejecutado[1] + '" stroke-width="2.5"/><line x1="' + x(sc) + '" y1="8" x2="' + x(sc) + '" y2="' + y(0) + '" stroke="#e24b4a" stroke-dasharray="4 3"/>' +
      '<text x="36" y="' + (Hh - 4) + '" font-size="10" fill="currentColor">S1 · ' + fch(w0) + '</text><text x="' + (W - 14) + '" y="' + (Hh - 4) + '" font-size="10" text-anchor="end" fill="currentColor">S' + nS + ' · ' + fch(L.obraFin) + '</text></svg><p class="pista"><span style="color:#5aa9e6">■</span> programado &nbsp; <span style="color:' + EST.ejecutado[1] + '">■</span> real &nbsp; <span style="color:#e24b4a">┆</span> corte (S' + (sc + 1) + ')</p></div>' +
      '<p class="pista">Fechas reales de las actividades del lookahead. ' + (L.puede ? 'Lo que registres aquí manda sobre lo que traiga el modelo y queda guardado en el proyecto.' : 'Tu nivel de acceso permite verlas, no registrarlas.') + '</p>' +
      '<table class="tptabla"><tr><th>Actividad</th><th>Referencia</th><th>Fin LB</th><th>Piezas</th><th>Estado</th><th>Inicio real</th><th>Fin real</th></tr>' + vis.map(a => { const m = mide(a, c), r = (L.cfg.reales || {})[a.clave] || {};
        return tr('g:' + a.clave, [a], '<td>' + esc(a.des || a.cod) + '</td><td class="mono">' + esc(a.cod) + '</td><td>' + fch(a.fin) + '</td><td class="num">' + num(m.eje) + ' / ' + num(a.n) + '</td><td>' + chip(m.est) + '</td><td><input type="date" data-rini="' + esc(a.clave) + '" value="' + esc(r.ini || aISO(m.iniR)) + '"' + (L.puede ? '' : ' disabled') + '></td><td><input type="date" data-rfin="' + esc(a.clave) + '" value="' + esc(r.fin || aISO(m.finR)) + '"' + (L.puede ? '' : ' disabled') + '></td>'); }).join('') + '</table>' +
      (L.puede ? '<div class="filab" style="margin-top:8px"><button class="primario" id="laGuardaR"' + (L.sucio ? '' : ' disabled') + '>Guardar fechas reales</button><span class="pista" id="laMsgR"></span></div>' : ''); }

  const VISTAS = { modelos: vModelos, estructura: vEstructura, cronograma: vCronograma, lookahead: vLookahead, metrado: vMetrado, sectores: vSectores, alertas: vAlertas, seguimiento: vSeguimiento };

  // ---------- pintar ----------
  function pinta() {
    const w = L.w; if (!vivo()) return; POR.clear();
    const hayDatos = L.cargado && L.obraIni != null, pest = !L.cargado && L.pest !== 'estructura' ? 'estructura' : L.pest;
    w.querySelector('#laPes').innerHTML = PES.map(([k, t]) => '<button data-pes="' + k + '"' + (k === pest ? ' class="activa"' : '') + (!L.cargado && k !== 'estructura' ? ' disabled' : '') + '>' + t + '</button>').join('');
    w.querySelector('#laBarra').classList.toggle('oculto', !hayDatos);
    if (hayDatos) { w.querySelector('#laCorte').value = aISO(L.corte); w.querySelector('#laSem').value = String(L.cfg.semanas || 6); w.querySelector('#laAtras').value = String(L.cfg.atras == null ? 99 : L.cfg.atras); const s0 = lunes(L.obraIni); w.querySelectorAll('.laT').forEach(t => { t.max = String(Math.max(1, Math.ceil((L.obraFin - s0 + 1) / 7))); t.value = String(Math.min(+t.max, Math.max(1, semanaN(L.corte)))); }); w.querySelectorAll('.lalin').forEach(d => d.classList.toggle('activa', L.color && d.dataset.lin === L.modo)); w.querySelector('#laTiempoTxt').textContent = 'S' + semanaN(L.corte) + ' · ' + fch(L.corte); w.querySelector('#laColor').classList.toggle('activo', L.color); }
    let cuerpo; try { cuerpo = L.error ? '<p class="tpmal">' + esc(L.error) + '</p>' : VISTAS[pest](); } catch (e) { cuerpo = '<p class="tpmal">No se pudo armar esta pestaña: ' + esc(e.message) + '</p>'; }
    w.querySelector('#laCuerpo').innerHTML = cuerpo;
    w.querySelectorAll('#laPes button').forEach(b => b.onclick = () => { L.pest = b.dataset.pes; L.sel = ''; pinta(); });
    w.querySelectorAll('tr[data-k]').forEach(f => f.onclick = (ev) => { if (ev.target.closest('button, input')) return; const acts = POR.get(f.dataset.k); if (acts) { aisla(acts, f.dataset.k); w.querySelectorAll('tr.sel').forEach(x => x.classList.remove('sel')); f.classList.add('sel'); } });
    w.querySelectorAll('[data-est]').forEach(b => b.onclick = () => { const k = b.dataset.est; if (!k) { L.est.clear(); L.soloRC = false; } else if (L.est.has(k)) L.est.delete(k); else L.est.add(k); L.sel = ''; pinta(); });
    w.querySelectorAll('[data-rc]').forEach(b => b.onclick = () => { L.soloRC = !L.soloRC; L.sel = ''; pinta(); if (L.soloRC) aisla([...rutaCritica().set], ''); });
    w.querySelectorAll('[data-al]').forEach(d => d.onclick = () => { const k = d.dataset.al; if (L.alAb.has(k)) L.alAb.delete(k); else L.alAb.add(k); const acts = POR.get('a:' + k); pinta(); if (acts && L.alAb.has(k)) aisla(acts, ''); });
    w.querySelectorAll('[data-prot]').forEach(b => b.onclick = (ev) => { ev.stopPropagation(); const a = L.A.find(x => x.clave === b.dataset.prot); if (a) protocolo(a); });
    { const br = w.querySelector('#laReIdx'); if (br) br.onclick = () => { br.disabled = true; br.textContent = 'Leyendo el índice…'; V.rehaceIndice().catch(e => { br.disabled = false; br.textContent = 'Volver a leer el índice'; const p = document.createElement('p'); p.className = 'tpaviso'; p.textContent = 'No se pudo volver a leer el índice: ' + (e.message || e); br.parentNode.after(p); }); }; }
    w.querySelectorAll('[data-mod]').forEach(c => c.onchange = () => { const s = new Set(L.cfg.sinModelos || []); if (c.checked) s.delete(c.dataset.mod); else s.add(c.dataset.mod); L.cfg.sinModelos = [...s]; agrupa(); colorea(); if (L.puede) guardaCfg().catch(() => {}); });
    w.querySelectorAll('[data-elige]').forEach(b => b.onclick = async () => { const k = b.dataset.elige; let P; try { P = await V.tablas.parametros(); } catch (e) { return alert(e.message); } V.tablas.eligeParam(P, b, (c) => { L.cfg.campos[k] = c; L.cargado = false; try { recetas(P); } catch (e) {} pinta(); }, !['codigo', 'descripcion', 'sector'].includes(k)); });
    w.querySelectorAll('[data-quita]').forEach(b => b.onclick = () => { delete L.cfg.campos[b.dataset.quita]; L.cargado = false; pinta(); });
    const msg = (t) => { const m = w.querySelector('#laMsg'); if (m) m.textContent = t; };
    const bC = w.querySelector('#laCalc'); if (bC) bC.onclick = () => corre(msg);
    const cN = w.querySelector('#laNum'); if (cN) cN.onchange = () => { L.cfg.numerados = cN.checked; L.cargado = false; pinta(); };
    const bG = w.querySelector('#laGuarda'); if (bG) bG.onclick = async () => { try { await guardaCfg(); msg('Guardado en el proyecto.'); } catch (e) { msg(e.message); } };
    const bS = w.querySelector('#laSug'); if (bS) bS.onclick = async () => { const n = await sugiere(); L.cargado = false; pinta(); const m2 = w.querySelector('#laMsg'); if (m2) m2.textContent = n ? 'Propuse ' + n + ' parámetro(s) por su nombre: revísalos antes de calcular.' : 'No encontré más parámetros con nombres de partida o de fecha.'; };
    const marca = (el, campo) => { const k = el.dataset[campo === 'ini' ? 'rini' : 'rfin'], r = L.cfg.reales[k] = L.cfg.reales[k] || { ini: '', fin: '' }; r[campo] = el.value || ''; r.por = L.quien; r.cuando = new Date().toISOString(); if (!r.ini && !r.fin) delete L.cfg.reales[k]; L.sucio = true; const b = w.querySelector('#laGuardaR'); if (b) b.disabled = false; };
    w.querySelectorAll('[data-rini]').forEach(i => i.onchange = () => marca(i, 'ini')); w.querySelectorAll('[data-rfin]').forEach(i => i.onchange = () => marca(i, 'fin'));
    const bR = w.querySelector('#laGuardaR'); if (bR) bR.onclick = async () => { try { await guardaCfg(); agrupa(); colorea(); pinta(); const m3 = w.querySelector('#laMsgR'); if (m3) m3.textContent = 'Guardado.'; } catch (e) { const m3 = w.querySelector('#laMsgR'); if (m3) m3.textContent = e.message; } };
    const bA = w.querySelector('#laAgr'); if (bA) bA.onclick = () => w.querySelector('#laCurva').classList.toggle('grande');
  }
  async function corre(msg) { if (!listo()) { if (msg) msg('Elige al menos la partida y las dos fechas de línea base.'); return; } L.error = ''; try { await calcula(msg); if (!vivo()) return; if (L.obraIni != null && (L.corte < L.obraIni - 7 || L.corte > L.obraFin + 7)) L.corte = L.obraIni; if (L.pest === 'estructura' && L.obraIni != null) L.pest = 'lookahead'; if (L.obraIni == null) L.pest = 'alertas'; } catch (e) { L.error = 'No se pudo calcular: ' + e.message; L.cargado = false; } colorea(); pinta(); }
  const para = () => { if (L.reloj) { clearInterval(L.reloj); L.reloj = null; } if (L.w) L.w.querySelectorAll('[data-play]').forEach(b => { b.textContent = '▶'; }); };

  // ---------- v0.35.5 · el video de una línea: el modelo en cada semana y el avance del metrado ----------
  const UND0 = { 0: 'm²', 2: 'm³', 3: 'm' };
  const cant = (x, h) => x.j < 0 ? h.n : ((h.an[x.j] || 0) > 0 ? h.a[x.j] : 0);
  /** Las partidas (código + descripción) con la medida en que se cuentan: la que traen más piezas entre volumen, área y longitud; si ninguna, piezas. */
  function partidas() { const AU = L.auto || { cols: [], unidades: [] }, J = [2, 0, 3].filter(j => AU.cols[j]), m = new Map();
    for (const a of L.A) { if (a.ini === '' || a.fin === '') continue; const k = a.cod + '\u0001' + a.des; let x = m.get(k); if (!x) { x = { cod: a.cod, des: a.des, acts: [], peso: J.map(() => 0) }; m.set(k, x); } x.acts.push(a); for (const h of a.hojas) J.forEach((j, i) => { if (((h.an || [])[j] || 0) > 0) x.peso[i] += h.n; }); }
    for (const x of m.values()) { let mi = -1, mp = 0; x.peso.forEach((p, i) => { if (p > mp) { mp = p; mi = i; } }); x.j = mi < 0 ? -1 : J[mi]; x.und = x.j < 0 ? 'und' : ((AU.unidades[x.j] || [])[0] || UND0[x.j]); x.tot = 0; for (const a of x.acts) for (const h of a.hojas) x.tot += cant(x, h); }
    return [...m.values()]; }
  /** Lo que muestra el panel del video en una fecha: piezas por estado y, por partida, lo ejecutado acumulado («avance») o lo que falta («pend»). */
  function datosVideo(modo, P, corte) { const cnt = {}, filas = [], avance = modo === 'avance', por = (a, b) => (a.x.cod || '').localeCompare(b.x.cod || '', 'es', { numeric: true }); for (const k in EST) cnt[k] = 0;
    for (const x of P) { let q = 0, ult = -1e9, prox = 1e9, abierta = false;
      for (const a of x.acts) for (const h of a.hojas) { const est = estadoH(a, h, corte); cnt[est] += h.n;
        if (avance) { if (est === 'ejecutado') { q += cant(x, h); const r = realH(a, h); if (r.fin !== '' && r.fin > ult) ult = r.fin; } else if (est !== 'pendiente') abierta = true; }
        else if (est === 'pendiente') { q += cant(x, h); if (a.ini < prox) prox = a.ini; } }
      if (avance ? (q > 0 || abierta) : q > 0) filas.push({ x, q, ult, prox }); }
    filas.sort(avance ? (a, b) => b.ult - a.ult || por(a, b) : (a, b) => a.prox - b.prox || por(a, b));
    return { fecha: fch(corte), semana: 'Semana ' + semanaN(corte), tiempo: L.obraFin > L.obraIni ? (corte - L.obraIni) / (L.obraFin - L.obraIni) : 1, chips: LIN[modo].est.map(k => ({ t: EST[k][0], color: EST[k][1], n: num(cnt[k]) + ' piezas' })),
      colCant: avance ? 'Ejecutado' : 'Pendiente', pie: avance ? 'Barra: ejecutado sobre el total de la partida · primero lo más reciente' : 'Barra: pendiente sobre el total de la partida · primero lo que inicia antes', vacio: avance ? 'Aún no hay partidas en ejecución a esta fecha.' : 'No queda trabajo pendiente a esta fecha.',
      filas: filas.map(f => ({ cod: f.x.cod, des: f.x.des || f.x.cod, cant: f.x.j < 0 ? num(Math.round(f.q)) : (f2(f.q) || '0.00'), und: f.x.und, parte: f.x.tot > 0 ? f.q / f.x.tot : null, nuevo: avance && f.ult > corte - 7 })) }; }
  async function video(modo) { const w = L.w, caja = w && w.querySelector('#laVidEst'), txt = w && w.querySelector('#laVidTxt'), no = w && w.querySelector('#laVidNo'); if (!caja || L.grabando || L.obraFin == null) return;
    para(); caja.classList.remove('oculto'); const dice = (t, mal) => { txt.textContent = t; txt.classList.toggle('tpaviso', !!mal); };
    if (!V.captura) { no.classList.add('oculto'); return dice('Este visor no entrega la imagen del modelo: el video no está disponible aquí.', true); }
    const c0 = L.corte, m0 = L.modo, col0 = L.color, G = L.grabando = { cancela: false }; no.classList.remove('oculto'); no.onclick = () => { G.cancela = true; dice('Cancelando…'); }; w.querySelectorAll('[data-video],[data-play],.laT').forEach(b => { b.disabled = true; });
    try { dice('Preparando el video…'); const M = await import('./visor-video4d.js?v=355'), s0 = lunes(L.obraIni), N = Math.min(520, Math.max(1, Math.ceil((L.obraFin - s0 + 1) / 7))), P = partidas(), lin = LIN[modo], x = (V.LISTA || []).find(l => l.vid === V.VID) || {};
      L.modo = modo; L.color = true;
      const r = await M.graba({ proyecto: (V.PROY && V.PROY.nombre) || '', modelo: x.contenedor || x.nombre || x.archivo || '', linea: lin.titulo, color: lin.color, pasos: N, captura: (a, b) => V.captura(a, b), cancelado: () => G.cancela,
        alPaso: (i) => { L.corte = s0 + i * 7 + 6; colorea(); return datosVideo(modo, P, L.corte); }, alAvance: (i, n, f) => { if (!G.cancela) dice('Generando el video «' + lin.t + '» · semana ' + i + ' de ' + n + ' · ' + f + ' · deja esta pestaña a la vista'); } });
      const nombre = 'lookahead-' + (modo === 'avance' ? 'avance' : 'pendiente') + '-' + String(x.contenedor || x.nombre || 'modelo').replace(/[^\w.-]+/g, '_').slice(0, 80) + '.mp4', a = document.createElement('a'); a.href = URL.createObjectURL(r.blob); a.download = nombre; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
      dice('Video listo: ' + nombre + ' · ' + r.formato + ' · ' + Math.round(r.segundos) + ' s · ' + (r.blob.size / 1048576).toFixed(1) + ' MB.' + (r.aviso ? ' ' + r.aviso : ''), !!r.aviso);
    } catch (e) { dice(e.cancelado ? 'Video cancelado.' : 'No se pudo generar el video: ' + (e.message || e), !e.cancelado); }
    finally { L.grabando = null; no.classList.add('oculto'); L.corte = c0; L.modo = m0; L.color = col0; if (vivo()) { w.querySelectorAll('[data-video],[data-play],.laT').forEach(b => { b.disabled = false; }); colorea(); pinta(); } } }

  async function excel() { const sem = ventana(), filas = [], niveles = [], abiertas = [], negritas = [], P = L.cfg.protocolos || {};
    for (const s of sem) { const acts = filtra(s.acts); filas.push(['Semana ' + s.n, fch(s.ini) + ' al ' + fch(s.fin), '', '', '', '', '', '', acts.length, '', '', '']); niveles.push(0); abiertas.push(true); negritas.push(true);
      for (const a of acts) { const m = a._m; filas.push(['', a.sec, (a._arr ? '↳ ' : '') + (a.des || a.cod), a.cod, fch(a.ini), fch(a.fin), fch(m.iniR), fch(m.finR), a.n, m.eje, EST[m.est][0], a._ult === s ? (P[a.clave] ? P[a.clave].n : '') : '→ S' + a._ult.n]); niveles.push(1); abiertas.push(false); negritas.push(false); } }
    const m = await import('./excel-anin.js?v=355'); let logo = null; try { const r = await fetch('img/anin-logo.png'); if (r.ok) logo = new Uint8Array(await r.arrayBuffer()); } catch (e) {}
    const sel = document.querySelector('.vtop select'), modelo = sel && sel.selectedOptions[0] ? sel.selectedOptions[0].textContent.trim() : '', pry = document.querySelector('.vtop .pastilla');
    const bin = m.libroAnin({ titulo: 'Lookahead de ' + sem.length + ' semanas · corte ' + fch(L.corte), hoja: 'Lookahead', logo, filas, niveles, abiertas, negritas, total: null,
      columnas: [{ t: 'Semana', tipo: 's', ancho: 18 }, { t: 'Sector', tipo: 's', ancho: 22 }, { t: 'Descripción', tipo: 's', ancho: 44 }, { t: 'Referencia', tipo: 's', ancho: 16 }, { t: 'Inicio LB', tipo: 's', ancho: 12 }, { t: 'Fin LB', tipo: 's', ancho: 12 }, { t: 'Inicio real', tipo: 's', ancho: 12 }, { t: 'Fin real', tipo: 's', ancho: 12 }, { t: 'Piezas', tipo: 'i', ancho: 10 }, { t: 'Ejecutadas', tipo: 'i', ancho: 11 }, { t: 'Estado', tipo: 's', ancho: 15 }, { t: 'Protocolo', tipo: 's', ancho: 12 }],
      contexto: [[pry ? 'Proyecto: ' + pry.textContent.trim() : '', modelo ? 'Modelo: ' + modelo : '', new Date().toLocaleString('es-PE', { dateStyle: 'short', timeStyle: 'short' }), L.quien].filter(Boolean).join(' · '), 'Fechas tomadas de los parámetros del modelo: ' + ['inicio', 'fin', 'inicioReal', 'finReal'].filter(k => L.cfg.campos[k]).map(k => ROT[k] + ' = ' + corto(L.cfg.campos[k])).join(' · ') + (L.q.trim() ? ' · Buscar = ' + L.q.trim() : '')] });
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([bin], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })); a.download = 'Lookahead_' + aISO(L.corte) + '.xlsx'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }

  // ---------- el módulo ----------
  V.MODULOS.lookahead = async () => {
    const acopla = V.tablas && V.tablas.acopla; if (!acopla) { V.panel('Lookahead 4D', '<p class="pista">El módulo aún está cargando; vuelve a pulsarlo en un momento.</p>'); return; }
    para();
    const w = L.w = acopla('lookahead', 'Lookahead 4D', '<div class="tpv la"><div class="lapes" id="laPes"></div>' +
      '<div class="filab oculto" id="laBarra" style="margin:6px 0"><span class="pista">Corte</span><input type="date" id="laCorte" title="Fecha de corte del análisis"><select id="laSem" title="Semanas hacia adelante, desde la semana del corte">' + [2, 3, 4, 5, 6, 8, 10, 12].map(n => '<option value="' + n + '">' + n + ' semanas</option>').join('') + '</select><select id="laAtras" title="Semanas hacia atrás: lo ya ejecutado y lo que estaba programado antes del corte">' + [[0, 'sin semanas atrás'], [1, '+ 1 atrás'], [2, '+ 2 atrás'], [4, '+ 4 atrás'], [8, '+ 8 atrás'], [12, '+ 12 atrás'], [99, '+ desde el inicio']].map(([n, t]) => '<option value="' + n + '">' + t + '</option>').join('') + '</select><input id="laQ" placeholder="Buscar partida, actividad, sector…" style="max-width:210px;min-width:130px"><button id="laColor" title="Pinta el modelo según el estado de cada pieza a la fecha de corte">Colorear por estado</button><button id="laTodo">Ver todo el modelo</button><span style="flex:1"></span><button id="laXls" title="El lookahead en Excel, en formato institucional">Excel</button></div>' +
      '<div class="tpcuerpo" id="laCuerpo"><p class="pista">⏳ Cargando…</p></div>' +
      '<div class="latiempo oculto" id="laPie"><div class="filab"><span class="pista" id="laTiempoTxt"></span><span class="pista">· cada línea recorre las semanas con las fechas del modelo y deja a la vista solo sus piezas</span></div>' +
      Object.keys(LIN).map((k, i) => '<div class="filab lalin" data-lin="' + k + '"><button id="laPlay' + (i ? '2' : '') + '" data-play="' + k + '" title="Reproducir «' + LIN[k].t + '»: recorre las semanas de la obra mostrando solo ' + LIN[k].est.map(e => EST[e][0].toLowerCase()).join(', ') + '">▶</button><b>' + LIN[k].t + '</b><input type="range" class="laT"' + (i ? '' : ' id="laTiempo"') + ' data-lin="' + k + '" min="1" max="2" step="1" value="1" aria-label="Semana de corte · ' + LIN[k].t + '"><span class="laley">' + LIN[k].est.map(e => '<i style="background:' + EST[e][1] + '"></i>' + EST[e][0]).join(' ') + '</span><button data-video="' + k + '" title="Genera un MP4 (4K si el navegador lo codifica) con el modelo de esta línea semana a semana y el metrado: código, descripción, cantidad y unidad de cada partida">Video MP4</button></div>').join('') +
      '<div class="filab oculto" id="laVidEst"><span class="pista" id="laVidTxt"></span><button id="laVidNo">Cancelar</button></div></div></div>');
    if (!V.EL) { w.querySelector('#laCuerpo').innerHTML = '<p class="pista">Abre un modelo: el lookahead se calcula sobre sus parámetros.</p>'; return; }
    const cambiaCorte = (n) => { L.corte = n; colorea(); pinta(); };
    w.querySelector('#laCorte').onchange = (e) => { const n = deISO(e.target.value); if (n != null) cambiaCorte(n); };
    w.querySelector('#laSem').onchange = (e) => { L.cfg.semanas = +e.target.value || 6; pinta(); };
    w.querySelector('#laAtras').onchange = (e) => { L.cfg.atras = +e.target.value || 0; pinta(); };
    w.querySelector('#laQ').oninput = (e) => { L.q = e.target.value; pinta(); };
    w.querySelector('#laColor').onclick = () => { L.color = !L.color; if (!L.color) L.modo = ''; colorea(); pinta(); };
    w.querySelector('#laTodo').onclick = () => { L.sel = ''; para(); L.modo = ''; L.modoVis = false; V.muestraSolo(null, false); colorea(); V.encuadra(); pinta(); };
    w.querySelector('#laXls').onclick = async (ev) => { const b = ev.currentTarget; b.disabled = true; try { await excel(); } catch (e) { alert('No se pudo generar el Excel: ' + e.message); } b.disabled = false; };
    w.querySelectorAll('.laT').forEach(t => { t.oninput = (e) => { L.modo = t.dataset.lin; L.color = true; cambiaCorte(lunes(L.obraIni) + (+e.target.value - 1) * 7 + 6); }; });
    w.querySelectorAll('[data-video]').forEach(b => { b.onclick = () => video(b.dataset.video); });
    w.querySelectorAll('[data-play]').forEach(b => { b.onclick = () => { const modo = b.dataset.play, mismo = L.reloj && L.modo === modo; para(); if (mismo || L.grabando || L.obraFin == null) return; L.modo = modo; L.color = true; if (lunes(L.corte) >= lunes(L.obraFin)) L.corte = lunes(L.obraIni) + 6; cambiaCorte(L.corte); b.textContent = '❚❚'; L.reloj = setInterval(() => { if (!vivo() || L.obraFin == null) return para(); const sig = lunes(L.corte) + 13; if (lunes(sig) > lunes(L.obraFin) + 7) return para(); cambiaCorte(sig); }, 1100); }; });
    try { if (!L.cfg) await cargaCfg(); } catch (e) { w.querySelector('#laCuerpo').innerHTML = '<p class="tpmal">' + esc(e.message) + '</p>'; return; }
    if (!vivo()) return;
    if (!listo()) { await sugiere(); if (!vivo()) return; }
    if (L.cargado && L.vid === V.VID) { w.querySelector('#laPie').classList.remove('oculto'); return pinta(); }
    L.cargado = false;
    if (!listo()) { L.pest = 'estructura'; return pinta(); }
    pinta(); w.querySelector('#laCuerpo').innerHTML = '<p class="pista" id="laEsp">⏳ Leyendo las partidas y las fechas del modelo…</p>';
    await corre((t) => { const e = $('laEsp'); if (e) e.textContent = '⏳ ' + t; });
    if (vivo()) w.querySelector('#laPie').classList.toggle('oculto', L.obraIni == null);
  };
  V.alCargarModelo.push(() => { L.cargado = false; L.H = []; L.A = []; para(); });
  if (V.alMostrarTodo) V.alMostrarTodo.push(() => { L.color = false; });
  V.lookahead = { L, LIN, leeFecha, lunes, mide, ventana, agrupa, partes, series, recetas, rutaCritica, colorea, partidas, datosVideo };
}
