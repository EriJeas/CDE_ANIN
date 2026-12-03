/*
 * BATERIA v1.395 — "¿POR QUE ME APARECE ESE MENSAJE?": EL ALMACEN DEL NAVEGADOR LLENO AL FEDERAR.
 *
 * Lo que vio Erick, en "Elegir modelo" > Federar seleccionados: "El almacen de este navegador esta lleno: no se pudo
 * guardar un ajuste del visor". La causa, comprobada con el servidor real y el visor en el navegador:
 *   - el servidor guarda hasta 40 MB de ajustes por usuario (lo de todos sus equipos y proyectos); el navegador, unos 5;
 *   - al entrar, ajustes.js copiaba al navegador TODO lo del servidor. Cuando no cabia, la copia se cortaba a mitad con
 *     un error que nadie veia: el visor esperaba 5 s en cada entrada, la compactacion de la v1.394 no llegaba a correr y
 *     el almacen quedaba lleno hasta la ultima letra. Al federar, el visor guarda el "ultimo federado" (visor_session):
 *     no cabia, y salia el aviso ("un ajuste del visor").
 * Lo que cambia (ajustes.js): lo del servidor se copia hasta un presupuesto (4 M letras, primero lo del proyecto abierto
 * y lo chico); lo que no cabe se lee de la memoria de la sesion (y sigue en el servidor); al guardar, se hace sitio con lo
 * que el servidor ya tiene igual; y lo sincronizado que aun asi no cabe va al servidor sin aviso, porque no se pierde.
 *   1. El codigo.   2. Unidad: ajustes.js con un almacen de 5,2 M letras y un servidor de mentira (el real: fusionaAjustes).
 *   3. El servidor REAL y el visor en el navegador: otro equipo de Erick con 6,8 M letras en el servidor; federar; el
 *      almacen lleno hasta la ultima letra por otra cosa; los conjuntos que no se pierden; el aviso que si sale (con su
 *      nombre) y el panel "Vistas guardadas" con lo que ocupa y "Liberar espacio"; y al recargar, todo vuelve.
 */
const fs = require('fs'), cp = require('child_process'), os = require('os'), path = require('path'), http = require('http'), vm = require('vm');
const { VISOR_FALSO, threeMin, b64 } = require('./pruebas-datos/autodesk-de-mentira');
let fallos = 0;
const ok = (c, m) => { if (c) console.log('  OK  ' + m); else { console.log('FALLO ' + m); fallos++; } };
const leer = (f) => fs.readFileSync(f, 'utf8');
const fn = (src, n) => {
  let i = src.indexOf('\nfunction ' + n + '(');
  if (i < 0) throw new Error('no esta ' + n);
  let j = src.indexOf('{', i), prof = 0;
  for (; j < src.length; j++) { if (src[j] === '{') prof++; else if (src[j] === '}' && --prof === 0) break; }
  return src.slice(i + 1, j + 1) + '\n';
};
const cst = (src, inicio) => { const i = src.indexOf('\n' + inicio); if (i < 0) throw new Error('no esta ' + inicio); const j = src.indexOf('\n', i + 1); return src.slice(i + 1, j + 1); };

(async () => {
  console.log('--- 1. El codigo ---');
  const aj = leer('public/js/ajustes.js'), app = leer('public/js/app.js'), vis = leer('public/js/vistas.js'), html = leer('public/index.html'), srv = leer('server.js');
  ok(aj.includes('const PRESUPUESTO = 4000000;') && aj.includes('const memoria = new Map();') && aj.includes('Storage.prototype.getItem = function (k) {') &&
     aj.includes('function haceSitio(necesita, excepto, soloOtros) {') && aj.includes('function aMemoria(k, v, cuando) {') && aj.includes('function aplicaRemoto(d) {') &&
     /try \{ res = aplicaRemoto\(d\); \}\s*catch \(e\) \{[^}]*\}\s*finally \{\s*window\.__ajustesListos = res;\s*listo\(\);/.test(aj),
     'ajustes.js: presupuesto, memoria de la sesion (getItem tambien se intercepta), hacer sitio con lo que el servidor ya tiene, y la copia del servidor que SIEMPRE termina');
  ok(aj.includes("const LAPIDA = '\\u0000visor:en-el-servidor\\u0000';") && aj.includes('const aSalvo = (k) => duradero === true && !!meta[k] && remoto[k] === meta[k] && Date.now() - Date.parse(meta[k]) > MARGEN_MS;') &&
     aj.includes('const MARGEN_MS = 120000;') && aj.includes("const QUEDAN_AQUI = new Set(['seguimiento_bim_v3']);") && aj.includes("window.addEventListener('beforeunload', (ev) => {") &&
     aj.includes("window.addEventListener('storage', (ev) => {") && aj.includes('const metaTodo = Object.assign({}, meta, cuandoMem);') && aj.includes('function reintentaEsperan() {') &&
     srv.includes("res.json({ usuario: email, ajustes: ajustesLee(email), duradero: !!(est ? !est.ultimoError : process.env.DATOS_DIR) });"),
     '   solo se deja en el servidor lo que alli esta IGUAL y a salvo (almacen duradero, no lo recien subido), con una lapida para las otras pestanas; el servidor dice si es duradero');
  ok(aj.includes('keepalive: true') && aj.includes("avisaSinSitio(k, 'servidor')") && aj.includes("avisaSinSitio(solo[0], 'conexion')") &&
     aj.includes('for (const [k, c] of Object.entries(nuevos)) { pendientes[k] = c; borrados.delete(k); }') && aj.includes('Object.assign(pendientes, cambios); for (const k of quitar) borrados.add(k);') &&
     aj.includes('Storage.prototype.setItem = function (k, v) {') && aj.includes('if (this !== localStorage || aplicandoRemoto || !sincroniza(k)) return;') && aj.includes('function fusionaLocal(') &&
     aj.includes('espera = setTimeout(envia, 1500);') && aj.includes("window.dispatchEvent(new CustomEvent('almacen-lleno', { detail: window.__almacenLleno }));") && aj.includes('throw e;'),
     '   se avisa solo lo que no llega a ningun sitio; lo pendiente sale al cerrar; y lo de siempre sigue (fusion por fecha, respiro de 1,5 s, el aviso de la v1.394)');
  ok(app.includes('sin tope de espera A PROPOSITO') && app.includes('try { if (window.__ajustesListosP) await window.__ajustesListosP; } catch (e) {}') &&
     !app.includes('await Promise.race([window.__ajustesListosP, new Promise(r => setTimeout(r, 8000))])') && app.includes('const r2 = compactaAlmacen(almacenDeClaves(enMem));') &&
     app.includes('function almacenNombre(k, nombreDe) {') && app.includes('sesionesDe((window.ajustesSync && window.ajustesSync.todo) ? window.ajustesSync.todo() : localStorage)') &&
     app.includes('copiaArma((window.ajustesSync && window.ajustesSync.todo) ? window.ajustesSync.todo() : localStorage)') && app.includes('data-almver') && app.includes('const r = compactaAlmacen(localStorage);'),
     'app.js: la compactacion corre cuando ya llego lo del servidor (y ahora siempre llega), tambien sobre lo de la memoria; el aviso dice que ocupa y abre el panel; las vistas antiguas y la copia de seguridad ven lo de la memoria');
  ok(vis.includes('id="viLibera"') && vis.includes('r = AS.libera();') && vis.includes('no caben aqui: se leen del servidor en esta sesion, nada se pierde.') && vis.includes("' Lo que mas ocupa: '"),
     'vistas.js: el panel "Vistas guardadas" dice que ocupa el almacen, lo que se lee del servidor y tiene "Liberar espacio"');
  ok(/js\/ajustes\.js\?v=547/.test(html) && /js\/app\.js\?v=547/.test(html) && /js\/vistas\.js\?v=547/.test(html) && !/\?v=463/.test(html), 'token de cache 465');

  console.log('--- 2. Unidad: ajustes.js con un almacen de 5,2 M letras, varias pestanas y un servidor de mentira ---');
  const fusionaAjustes = new Function(cst(srv, 'const AJUSTE_MAX_CLAVE = ') + fn(srv, 'fusionaAjustes') + 'return fusionaAjustes;')();
  const CUOTA = 5200000, LAP = '\u0000visor:en-el-servidor\u0000', esLap = (v) => typeof v === 'string' && v.indexOf(LAP) === 0;
  const tick = (ms) => new Promise(r => setTimeout(r, ms || 0));
  /** El servidor de mentira, con la fusion REAL del servidor (fusionaAjustes). */
  function servidor(datos = {}, duradero = true) { return { datos: JSON.parse(JSON.stringify(datos)), puts: 0, falla: null, compuerta: null, duradero }; }
  /** El almacen del navegador (uno por sitio, compartido por sus pestanas), con tope como Chrome. */
  function almacen(local = {}, meta = {}) { const m = new Map(Object.entries(local)); m.set('visor.ajustes.meta', JSON.stringify(meta)); return { m, pestanas: [] }; }
  /** Una pestana con ajustes.js: su "window", sus temporizadores y los eventos "storage" de las otras. */
  function pestana({ S, A, nav = null, compuertaGet = null } = {}) {
    const yo = { vivo: true };
    class Storage {
      constructor(m) { Object.defineProperty(this, '_m', { value: m || A.m }); }
      get length() { return this._m.size; }
      key(i) { const k = [...this._m.keys()][i]; return k === undefined ? null : k; }
      getItem(k) { k = String(k); return this._m.has(k) ? this._m.get(k) : null; }
      setItem(k, v) {
        k = String(k); v = String(v);
        let u = 0; for (const [a, b] of this._m) if (a !== k) u += a.length + b.length;
        if (u + k.length + v.length > CUOTA) { const e = new Error('lleno'); e.name = 'QuotaExceededError'; e.code = 22; throw e; }
        const viejo = this._m.has(k) ? this._m.get(k) : null; this._m.set(k, v);
        if (this._m === A.m) for (const p of A.pestanas) if (p !== yo && p.vivo) p.win.dispatchEvent({ type: 'storage', key: k, oldValue: viejo, newValue: v, storageArea: p.ls });
      }
      removeItem(k) {
        k = String(k); const viejo = this._m.has(k) ? this._m.get(k) : null; this._m.delete(k);
        if (this._m === A.m && viejo !== null) for (const p of A.pestanas) if (p !== yo && p.vivo) p.win.dispatchEvent({ type: 'storage', key: k, oldValue: viejo, newValue: null, storageArea: p.ls });
      }
    }
    const ls = new Storage(), eventos = [], oyentes = {}, timers = [];
    const win = { addEventListener: (t, f) => { (oyentes[t] = oyentes[t] || []).push(f); },
      dispatchEvent: (ev) => { eventos.push({ type: ev.type, detail: ev.detail }); for (const f of oyentes[ev.type] || []) f(ev); return true; } };
    class CustomEvent { constructor(t, o) { this.type = t; this.detail = o && o.detail; } }
    const fetch = async (url, o) => {
      o = o || {};
      const get = !o.method || o.method === 'GET', gate = get ? yo.compuertaGet : S.compuerta;
      if (gate) await gate;
      if (S.falla === 'red') throw new Error('Failed to fetch');
      if (S.falla) return { status: S.falla, ok: false, json: async () => ({}) };
      if (get) return { status: 200, ok: true, json: async () => ({ usuario: 'erick', ajustes: JSON.parse(JSON.stringify(S.datos)), duradero: S.duradero }) };
      const b = JSON.parse(o.body); S.puts++;
      const r = fusionaAjustes(S.datos, b.cambios, b.borrados); S.datos = r.out;
      return { status: 200, ok: true, json: async () => ({ ok: true, aceptadas: r.aceptadas, rechazadas: r.rechazadas }) };
    };
    const fetchContado = async (url, o) => { const put = o && o.method === 'PUT'; if (put) { S.vuelo = (S.vuelo || 0) + 1; S.maxVuelo = Math.max(S.maxVuelo || 0, S.vuelo); } try { return await fetch(url, o); } finally { if (put) S.vuelo--; } };
    yo.compuertaGet = compuertaGet;
    // el canal entre pestanas (BroadcastChannel): llega a las otras pestanas vivas del mismo almacen, un poco despues
    class BroadcastChannel {
      constructor(n) { this.n = n; this.de = yo; (A.canales = A.canales || []).push(this); }
      postMessage(d) { const m = JSON.parse(JSON.stringify(d)); for (const c of A.canales) if (c !== this && c.de.vivo && c.n === this.n && c.onmessage) Promise.resolve().then(() => c.onmessage({ data: m })); }
    }
    const ctx = { Storage, localStorage: ls, window: win, CustomEvent, fetch: fetchContado, BroadcastChannel, console: { log() {}, warn() {} },
      setTimeout: (f, ms) => { timers.push({ f, ms, hecho: false }); return timers.length; }, clearTimeout: (id) => { if (timers[id - 1]) timers[id - 1].hecho = true; },
      Promise, JSON, Object, Array, Map, Set, Date, Math, String, Number, Error, Infinity, isFinite, parseInt };
    if (nav) ctx.nav = nav;
    vm.createContext(ctx);
    vm.runInContext(aj, ctx);
    const uso = () => { let u = 0; for (const [a, b] of A.m) u += a.length + b.length; return u; };
    Object.assign(yo, { S, A, ls, win, ctx, eventos, timers, AS: win.ajustesSync, listo: () => win.__ajustesListosP,
      nativo: (k) => (A.m.has(k) ? A.m.get(k) : null), lee: (k) => ls.getItem(k), uso,
      llenos: () => eventos.filter(e => e.type === 'almacen-lleno'), meta: () => JSON.parse(A.m.get('visor.ajustes.meta') || '{}'),
      rellena: (deja) => { let u = 0; for (const [a, b] of A.m) if (a !== 'portal.cache') u += a.length + b.length; A.m.set('portal.cache', 'x'.repeat(Math.max(0, CUOTA - u - deja - 'portal.cache'.length))); },
      dispara: async (hasta) => { for (const t of timers) if (!t.hecho && t.ms <= hasta) { t.hecho = true; await t.f(); } await tick(); },
      cierra: () => { yo.vivo = false; } });
    A.pestanas.push(yo);
    return yo;
  }
  /** Lo de siempre: un equipo con su almacen, su servidor y una pestana. */
  function equipo({ servidor: sv = {}, local = {}, meta = {}, nav = null, falla = null, duradero = true } = {}) {
    const S = servidor(sv, duradero); S.falla = falla;
    return pestana({ S, A: almacen(local, meta), nav });
  }
  const T0 = '2026-10-10T10:00:00.000Z', T1 = '2026-10-11T10:00:00.000Z';
  const grande = (n, c) => JSON.stringify({ d: String(c).repeat(n) });
  const sesion = (p, nombre) => JSON.stringify({ project: nombre, docs: [], nav: { hub: 'b.h1', project: p, projectName: nombre } });
  const abre = () => { let r; const p = new Promise(x => { r = x; }); return { p, abre: r }; };

  // ---- A. OTRO EQUIPO: el servidor tiene 6,8 M letras de Erick (otros proyectos y el tablero); el navegador, nada ----
  const servA = { 'visor.interferencias.b.p9': { valor: grande(3200000, 'i'), cuando: T1 }, 'visor.sesion.b.p8': { valor: grande(1260000, 's'), cuando: T1 },
    'seguimiento_bim_v3': { valor: grande(2300000, 'a'), cuando: T1 }, 'visor_session': { valor: sesion('b.p1', '100017-HOSPITAL'), cuando: T1 } };
  const A = equipo({ servidor: servA });
  await A.listo();
  const LA = A.win.__ajustesListos || {};
  ok(LA.aplicadas === 4 && LA.enMemoria === 1 && LA.duradero === true && A.AS.enMemoria().map(x => x.k).join() === 'visor.interferencias.b.p9' && A.nativo('visor.interferencias.b.p9') === null &&
     Object.keys(servA).every(k => A.lee(k) === servA[k].valor) && A.uso() <= A.AS.PRESUPUESTO && A.llenos().length === 0,
     'OTRO EQUIPO (6,8 M letras en el servidor, caben 5,2): la copia TERMINA (antes se cortaba con un error y el visor esperaba); lo que no cabe (3,2 M de interferencias de otro proyecto) se lee de la memoria; las 4 claves se leen igual que siempre; el navegador queda en ' + (A.uso() / 1e6).toFixed(2) + ' M de 4');
  let errA = null; try { A.ls.setItem('visor.conjuntos.b.p1', grande(300000, 'c')); A.ls.setItem('visor_session', sesion('b.p1', '100017-HOSPITAL')); } catch (e) { errA = e; }
  ok(!errA && A.nativo('visor.conjuntos.b.p1') !== null && A.llenos().length === 0, '   y queda sitio para lo que se hace en la sesion (conjuntos, el ultimo federado): se guarda en el navegador, sin aviso');

  // ---- B. EL NAVEGADOR DE SIEMPRE, LLENO HASTA LA ULTIMA LETRA con lo que el servidor ya tiene igual (y hace dias) ----
  const locB = { 'visor.interferencias.b.p2': grande(1800000, 'i'), 'visor.sesion.b.p3': grande(1200000, 's'), 'visor_vistas_OTRO': grande(400000, 'v'),
    'visor.sesion.b.p1': grande(500000, 'm'), 'visor_session': sesion('b.p1', '100017-HOSPITAL') };
  const metaB = {}, servB = {};
  for (const [k, v] of Object.entries(locB)) { metaB[k] = T0; servB[k] = { valor: v, cuando: T0 }; }
  const B = equipo({ servidor: servB, local: locB, meta: metaB });
  B.rellena(40);
  const usoB0 = B.uso();
  await B.listo();
  const nadaMovido = B.AS.movidas().length === 0;
  let errB = null; try { B.ls.setItem('visor.conjuntos.b.p1', grande(300000, 'c')); } catch (e) { errB = e; }
  const movB = B.AS.movidas().map(x => x.k);
  ok(usoB0 > CUOTA - 100 && nadaMovido && !errB && movB.join() === 'visor.interferencias.b.p2' && esLap(B.nativo('visor.interferencias.b.p2')) && B.lee('visor.interferencias.b.p2') === locB['visor.interferencias.b.p2'] &&
     B.nativo('visor.conjuntos.b.p1') !== null && B.nativo('visor.sesion.b.p1') === locB['visor.sesion.b.p1'] && B.nativo('visor.sesion.b.p3') !== null && !('visor.interferencias.b.p2' in B.meta()) && B.llenos().length === 0,
     'EL NAVEGADOR DE SIEMPRE, LLENO (' + (usoB0 / 1e6).toFixed(2) + ' M): al entrar no se saca nada; al guardar un conjunto que no cabe, lo mas grande de OTRO proyecto que el servidor tiene igual (1,8 M) pasa a la memoria (queda su lapida), se sigue leyendo, y el conjunto se guarda; sin aviso');
  let errB1 = null; try { B.ls.setItem('visor_session', sesion('b.p1', '100017-HOSPITAL') + ' '); } catch (e) { errB1 = e; }
  ok(!errB1 && B.llenos().length === 0, '   federar (guardar el ultimo federado) ya no da el aviso');
  // lo de este equipo que se guarda MIENTRAS llegan los ajustes del servidor (con el almacen aun lleno): espera y entra
  const B2 = equipo({ servidor: servB, local: locB, meta: metaB });
  B2.rellena(40);
  let errB2 = null; try { B2.ls.setItem('visor-inmersivo-graficos', '"alto"'.repeat(800)); } catch (e) { errB2 = e; }
  const enEspera = B2.lee('visor-inmersivo-graficos') === '"alto"'.repeat(800) && B2.nativo('visor-inmersivo-graficos') === null;
  await B2.listo();
  ok(!errB2 && enEspera && B2.nativo('visor-inmersivo-graficos') === '"alto"'.repeat(800) && B2.llenos().length === 0 && !B2.AS.enMemoria().some(x => x.k === 'visor-inmersivo-graficos'),
     '   lo de este equipo que se guarda al arrancar, con el almacen aun lleno (antes de que llegue el servidor): espera en la memoria y entra en cuanto se puede hacer sitio, sin aviso');
  const B3 = equipo({ servidor: {}, local: { visor_session: sesion('b.p1', 'H') }, meta: {} });
  B3.rellena(10);
  let errB3 = null; try { B3.ls.setItem('visor-inmersivo-graficos', '"alto"'.repeat(800)); } catch (e) { errB3 = e; }
  await B3.listo();
  ok(!errB3 && (B3.llenos().pop() || { detail: {} }).detail.clave === 'visor-inmersivo-graficos', '   (si ni asi cabe, entonces si avisa)');
  // lo recien subido no se toca (puede no estar aun en el respaldo del servidor), ni nada si el servidor no es duradero
  const recien = new Date(Date.now() - 30000).toISOString(), metaR = {}, servR = {};
  for (const [k, v] of Object.entries(locB)) { metaR[k] = recien; servR[k] = { valor: v, cuando: recien }; }
  const BR = equipo({ servidor: servR, local: locB, meta: metaR });
  BR.rellena(40); await BR.listo();
  try { BR.ls.setItem('visor.conjuntos.b.p1', grande(300000, 'c')); } catch (e) {}
  const BN = equipo({ servidor: servB, local: locB, meta: metaB, duradero: false });
  BN.rellena(40); await BN.listo();
  try { BN.ls.setItem('visor.conjuntos.b.p1', grande(300000, 'c')); } catch (e) {}
  ok(BR.AS.movidas().length === 0 && BR.nativo('visor.interferencias.b.p2') === locB['visor.interferencias.b.p2'] && BR.lee('visor.conjuntos.b.p1') === grande(300000, 'c') &&
     BN.AS.movidas().length === 0 && BN.nativo('visor.interferencias.b.p2') === locB['visor.interferencias.b.p2'] && BN.lee('visor.conjuntos.b.p1') === grande(300000, 'c') &&
     (BN.llenos().pop() || { detail: {} }).detail.motivo === 'efimero',
     '   lo recien guardado en el servidor (hace 30 s) NO se saca del navegador, ni nada si el servidor no tiene almacen duradero (el conjunto va a la memoria y, sin disco duradero, se dice)');

  // ---- C. LLENO DE COSAS QUE NO SON DEL VISOR (nada que mover) ----
  const C = equipo({ servidor: {}, local: { 'visor_session': sesion('b.p1', '100017-HOSPITAL') }, meta: { visor_session: T0 } });
  await C.listo();
  C.rellena(10);
  const conjC = grande(50000, 'c');
  let errC = null; try { C.ls.setItem('visor.conjuntos.b.p1', conjC); } catch (e) { errC = e; }
  const urgente = C.timers.some(t => !t.hecho && t.ms === 50);
  await C.AS.envia();
  ok(!errC && C.llenos().length === 0 && C.lee('visor.conjuntos.b.p1') === conjC && C.nativo('visor.conjuntos.b.p1') === null && urgente &&
     C.AS.enMemoria().some(x => x.k === 'visor.conjuntos.b.p1') && (C.S.datos['visor.conjuntos.b.p1'] || {}).valor === conjC,
     'LLENO DE COSAS AJENAS AL VISOR: los conjuntos que no caben NO se pierden (antes: aviso y perdidos): se leen de la memoria y salen al servidor ENSEGUIDA (50 ms, no 1,5 s); sin aviso');
  let errC2 = null; try { C.ls.setItem('visor-inmersivo-graficos', '"alto"'.repeat(1000)); } catch (e) { errC2 = e; }
  const evC = C.llenos().pop() || {};
  ok(errC2 && errC2.name === 'QuotaExceededError' && evC.detail && evC.detail.clave === 'visor-inmersivo-graficos' && evC.detail.motivo === 'navegador',
     '   lo que es SOLO de este equipo (no viaja al servidor) y no cabe: ahi si se avisa, con su clave, y quien guardaba se entera como siempre');
  const ss = new C.ctx.Storage(new Map()); ss.setItem('x', '1');
  ok(ss.getItem('x') === '1' && ss.getItem('visor.conjuntos.b.p1') === null, '   otro almacen (sessionStorage) no se mezcla con la memoria');
  // cerrar la pestana justo despues de guardar algo que solo esta en la memoria: el navegador pregunta antes de salir
  const C7 = equipo({ servidor: { visor_session: { valor: sesion('b.p1', 'H'), cuando: T0 } }, local: { visor_session: sesion('b.p1', 'H') }, meta: { visor_session: T0 } });
  await C7.listo(); C7.rellena(1000);
  const v7 = JSON.stringify({ Muros: 'm'.repeat(100000) });
  C7.ls.setItem('visor.conjuntos.b.p1', v7);
  let pregunta = false; C7.win.dispatchEvent({ type: 'beforeunload', preventDefault: () => { pregunta = true; } });
  await C7.dispara(50);
  let preguntaDespues = false; C7.win.dispatchEvent({ type: 'beforeunload', preventDefault: () => { preguntaDespues = true; } });
  C7.cierra();
  const C7b = pestana({ S: C7.S, A: C7.A, nav: { project: 'b.p1', projectName: 'H' } });
  await C7b.listo();
  ok(pregunta && !preguntaDespues && C7b.lee('visor.conjuntos.b.p1') === v7,
     '   si cierras justo despues de guardar algo que solo esta en la memoria, el navegador pregunta antes de salir; en cuanto llega al servidor (50 ms) ya no pregunta y, al volver, el conjunto esta');

  // ---- D. LA COPIA VIEJA: se cambia por su lapida solo si el servidor la tiene a salvo; al entrar otra vez gana la nueva ----
  const D = equipo({ servidor: { 'visor.sesion.b.p1': { valor: grande(100000, 'o'), cuando: T0 }, 'visor_session': { valor: sesion('b.p1', 'H'), cuando: T0 } },
    local: { 'visor.sesion.b.p1': grande(100000, 'o'), 'visor_session': sesion('b.p1', 'H') }, meta: { 'visor.sesion.b.p1': T0, visor_session: T0 } });
  await D.listo();
  D.rellena(10);
  const nuevaD = grande(200000, 'n');
  D.ls.setItem('visor.sesion.b.p1', nuevaD);
  const sinViejaD = esLap(D.nativo('visor.sesion.b.p1')) && !('visor.sesion.b.p1' in D.meta());
  await D.AS.envia();
  D.cierra();
  const D2 = pestana({ S: D.S, A: D.A });
  await D2.listo();
  ok(sinViejaD && D.lee('visor.sesion.b.p1') === nuevaD && D.S.datos['visor.sesion.b.p1'].valor === nuevaD && D2.lee('visor.sesion.b.p1') === nuevaD && D2.llenos().length === 0,
     'LA SESION CRECE Y NO CABE: la copia vieja del navegador (que el servidor tiene igual) deja su lapida, la nueva va al servidor, y al entrar otra vez se lee la NUEVA');
  const E = equipo({ servidor: {}, local: { 'visor.conjuntos.b.p1': grande(80000, 'o') }, meta: { 'visor.conjuntos.b.p1': T0 } });
  await E.listo();                                      // (el servidor no la tiene: esta pendiente de subir)
  E.rellena(10);
  E.S.falla = 'red';
  E.ls.setItem('visor.conjuntos.b.p1', grande(160000, 'n'));
  await E.AS.envia();
  const unFallo = E.llenos().length;
  await E.AS.envia();
  const evE = E.llenos().pop() || {};
  ok(E.nativo('visor.conjuntos.b.p1') === grande(80000, 'o') && unFallo === 0 && evE.detail && evE.detail.motivo === 'conexion' && evE.detail.clave === 'visor.conjuntos.b.p1',
     '   si el servidor no la tiene, la vieja se queda (es la unica copia) y, si lo nuevo no llega al servidor dos veces seguidas, se avisa ("si cierras ahora, se pierde")');
  E.S.falla = null; await E.AS.envia();
  ok(E.S.datos['visor.conjuntos.b.p1'].valor === grande(160000, 'n'), '   y en cuanto vuelve la red, llega');

  // ---- E. LO QUE SE GUARDA ANTES DE QUE LLEGUE LO DEL SERVIDOR (y no cabe): lo del servidor no lo tapa ----
  const K = 'visor.conjuntos.b.p1';
  {
    const S = servidor({ [K]: { valor: JSON.stringify({ A: 'a'.repeat(30000) }), cuando: T0 }, visor_session: { valor: sesion('b.p1', 'H'), cuando: T0 } });
    const AL = almacen({ visor_session: sesion('b.p1', 'H') }, { visor_session: T0 });
    AL.m.set('portal.cache', 'x'.repeat(CUOTA - 200 - 'portal.cache'.length - sesion('b.p1', 'H').length - 'visor_session'.length - 40));
    const g = abre(), t = pestana({ S, A: AL, compuertaGet: g.p, nav: { project: 'b.p1', projectName: 'H' } });
    const nuevo = JSON.stringify({ A: 'a'.repeat(30000), B: 'b'.repeat(500) });
    let err = null; try { t.ls.setItem(K, nuevo); } catch (e) { err = e; }
    g.abre(); await t.listo(); await tick();
    const lee1 = t.lee(K);
    await t.AS.envia();
    const todo = JSON.parse(t.lee(K) || '{}'); todo.C = 'c'; t.ls.setItem(K, JSON.stringify(todo)); await t.AS.envia();
    const fin = Object.keys(JSON.parse(S.datos[K].valor)).join(',');
    // y una copia local MAS NUEVA que el servidor, con algo aun mas nuevo guardado antes de que llegue: sube lo ultimo
    const S2 = servidor({ [K]: { valor: JSON.stringify({ A: 1 }), cuando: T0 }, visor_session: { valor: sesion('b.p1', 'H'), cuando: T0 } });
    const AL2 = almacen({ [K]: JSON.stringify({ A: 1, L1: 'l'.repeat(30000) }), visor_session: sesion('b.p1', 'H') }, { [K]: T1, visor_session: T0 });
    let u2 = 0; for (const [a, b] of AL2.m) u2 += a.length + b.length; AL2.m.set('portal.cache', 'x'.repeat(CUOTA - u2 - 3000 - 'portal.cache'.length));
    const g2 = abre(), t2 = pestana({ S: S2, A: AL2, compuertaGet: g2.p, nav: { project: 'b.p1', projectName: 'H' } });
    t2.ls.setItem(K, JSON.stringify({ A: 1, L1: 'l'.repeat(30000), NUEVO: 'n'.repeat(8000) }));
    g2.abre(); await t2.listo(); await tick(); await t2.AS.envia();
    const enSrv2 = Object.keys(JSON.parse(S2.datos[K].valor)).join(',');
    t2.cierra();
    const t2b = pestana({ S: S2, A: AL2, nav: { project: 'b.p1', projectName: 'H' } }); await t2b.listo();
    ok(!err && lee1 === nuevo && fin === 'A,B,C' && enSrv2 === 'A,L1,NUEVO' && Object.keys(JSON.parse(t2b.lee(K) || '{}')).join(',') === 'A,L1,NUEVO',
       'LO QUE SE GUARDA ANTES DE QUE LLEGUE EL SERVIDOR (y no cabe) cuenta como lo mas nuevo: lo del servidor no lo tapa, sube, y el siguiente guardado conserva todo (servidor: ' + fin + '; con copia local mas nueva: ' + enSrv2 + ')');
  }

  // ---- F. DOS PESTANAS DEL VISOR (mismo almacen) ----
  {
    const KI = 'visor.interferencias.b.pB';
    const interf = JSON.stringify({ par1: { clashes: 'x'.repeat(1500000) }, par2: { clashes: 'y'.repeat(1000000) } });
    const S = servidor({ [KI]: { valor: interf, cuando: T0 }, visor_session: { valor: sesion('b.pA', 'PA'), cuando: T0 } });
    const AL = almacen({ [KI]: interf, visor_session: sesion('b.pA', 'PA') }, { [KI]: T0, visor_session: T0 });
    const tB = pestana({ S, A: AL, nav: { project: 'b.pB', projectName: 'PB' } });
    await tB.listo();
    const tA = pestana({ S, A: AL, nav: { project: 'b.pA', projectName: 'PA' } });
    await tA.listo();
    tA.rellena(1000);
    try { tA.ls.setItem('visor.sesion.b.pA', grande(200000, 'q')); } catch (e) {}    // la pestana A guarda algo que no cabe: hace sitio con lo de pB
    const movioA = tA.AS.movidas().map(x => x.k).join(), leeB = tB.lee(KI);
    const todo = JSON.parse(tB.lee(KI) || '{}'); todo.parNueva = { clashes: 'z' };
    try { tB.ls.setItem(KI, JSON.stringify(todo)); } catch (e) {}
    await tB.AS.envia();
    const enSrv = Object.keys(JSON.parse(S.datos[KI].valor)).join(',');
    ok(movioA === KI && leeB === interf && enSrv === 'par1,par2,parNueva',
       'DOS PESTANAS: si una hace sitio con lo del proyecto de la otra, la otra lo sigue leyendo (por la lapida) y su siguiente guardado conserva todo (servidor: ' + enSrv + ')');
    // la pestana con fechas viejas no saca del almacen lo que la otra acaba de escribir (y aun no subio)
    const KB = 'visor.interferencias.b.pC';
    const V0 = JSON.stringify({ par1: 'x'.repeat(300000) }), VB = JSON.stringify({ par1: 'x'.repeat(300000), par2: 'y'.repeat(5000) });
    const S5 = servidor({ [KB]: { valor: V0, cuando: T0 }, visor_session: { valor: sesion('b.pA', 'PA'), cuando: T0 } });
    const A5 = almacen({ [KB]: V0, visor_session: sesion('b.pA', 'PA') }, { [KB]: T0, visor_session: T0 });
    const t5A = pestana({ S: S5, A: A5, nav: { project: 'b.pA', projectName: 'PA' } }); await t5A.listo();
    const t5B = pestana({ S: S5, A: A5, nav: { project: 'b.pC', projectName: 'PC' } }); await t5B.listo();
    let u5 = 0; for (const [a, b] of A5.m) u5 += a.length + b.length; A5.m.set('portal.cache', 'x'.repeat(CUOTA - u5 - 20000 - 'portal.cache'.length));
    t5B.ls.setItem(KB, VB);
    S5.falla = 'red'; await t5B.AS.envia(); S5.falla = null;
    try { t5A.ls.setItem('visor.sesion.b.pA', 'q'.repeat(100000)); } catch (e) {}
    t5A.cierra(); t5B.cierra();
    const t5C = pestana({ S: S5, A: A5, nav: { project: 'b.pC', projectName: 'PC' } }); await t5C.listo();
    ok(t5C.lee(KB) === VB, '   y la pestana con fechas viejas no saca del almacen lo que la otra acaba de escribir y aun no subio (al volver, sigue ahi)');
  }

  // ---- G. MAS DE 4 MB: no cabe ni aqui ni en el servidor ----
  const F = equipo({ servidor: {}, local: { 'portal.cache': 'x'.repeat(2000000) } });
  await F.listo();
  F.ls.setItem('visor.interferencias.b.p1', grande(4300000, 'i'));
  await F.AS.envia();
  const evF = F.llenos().pop() || {};
  ok(evF.detail && evF.detail.motivo === 'servidor' && evF.detail.clave === 'visor.interferencias.b.p1' && !F.S.datos['visor.interferencias.b.p1'],
     'UNA LISTA DE MAS DE 4 MB que tampoco cabe en el navegador: el servidor la rechaza y se avisa (antes: se perdia al recargar, sin aviso)');

  // ---- H. LO QUE SE ESCRIBE MIENTRAS SE ENVIA NO LO PISA LO QUE FALLO ----
  const G = equipo({ servidor: {} });
  await G.listo(); await G.AS.envia();
  const gG = abre(); G.S.compuerta = gG.p; G.S.falla = 'red';
  G.ls.setItem('visor.conjuntos.b.p1', 'v1');
  const pG = G.AS.envia();
  G.ls.setItem('visor.conjuntos.b.p1', 'v2');
  gG.abre(); await pG;
  G.S.falla = null; G.S.compuerta = null; await G.AS.envia();
  ok(G.S.datos['visor.conjuntos.b.p1'].valor === 'v2', 'si un envio falla, lo escrito mientras tanto (mas nuevo) gana: antes lo pisaba lo que fallo');

  // ---- I. LA META (fechas de cada clave) YA NO CRECE SIN FIN ----
  const metaH = { 'vbim.img': T0, visor_session: T0 };
  for (let i = 0; i < 3000; i++) metaH['visor.interferencias.b.borrada' + i] = T0;
  const H = equipo({ servidor: { 'vbim.img': { valor: '{}', cuando: T0 }, visor_session: { valor: sesion('b.p1', 'H'), cuando: T0 } }, local: { 'vbim.img': '{}', visor_session: sesion('b.p1', 'H') }, meta: metaH });
  await H.listo();
  ok(Object.keys(H.meta()).sort().join() === 'vbim.img,visor_session', 'la meta guarda solo las fechas de lo que hay en el navegador (tenia 3000 de claves borradas hace tiempo)');

  // ---- J. EL TABLERO DE AVANCE nunca va a la memoria (lo lee en su propio marco) ----
  const I = equipo({ servidor: { 'seguimiento_bim_v3': { valor: grande(2300000, 'a'), cuando: T1 } }, local: { 'seguimiento_bim_v3': grande(500000, 'v') }, meta: { 'seguimiento_bim_v3': T0 } });
  I.rellena(1000000);
  await I.listo();
  let errI = null; try { I.ls.setItem('seguimiento_bim_v3', grande(3000000, 'b')); } catch (e) { errI = e; }
  ok(!I.AS.enMemoria().some(x => x.k === 'seguimiento_bim_v3') && I.lee('seguimiento_bim_v3') === grande(500000, 'v') && I.win.__ajustesListos && errI && errI.name === 'QuotaExceededError',
     'el tablero de avance se queda en el navegador o no se guarda (como antes, con aviso): su pagina lo lee directamente del almacen');

  // ---- K. SIN SESION (401): como antes ----
  const J = equipo({ servidor: {}, falla: 401 });
  await J.listo();
  J.rellena(10);
  let errJ = null; try { J.ls.setItem('visor.conjuntos.b.p1', grande(50000, 'c')); } catch (e) { errJ = e; }
  ok(errJ && errJ.name === 'QuotaExceededError' && (J.llenos().pop() || {}).detail.clave === 'visor.conjuntos.b.p1', 'sin sesion en el servidor no hay donde ponerlo: se avisa y se entera quien guardaba, como antes');

  // ---- L. LA COMPACTACION, despues de lo del servidor: no pisa lo de otro equipo ----
  {
    const KI = 'visor.interferencias.b.p1';
    const caja = { mi: 0, id: 7, frs: [1, 2], x1: 0.123456789 };
    const viejo = JSON.stringify({ '⚡ Muros × Tuberias': { cuando: T0, clashes: [{ a: caja, b: caja, depth: 0.1234567 }] } });
    const nuevoOtro = JSON.stringify({ '⚡ Muros × Tuberias': { cuando: T1, clashes: [] }, '⚡ Losas × Ductos': { cuando: T1, clashes: [{ a: { mi: 0, id: 1 }, b: { mi: 1, id: 2 }, depth: 0.2 }] } });
    const S = servidor({ [KI]: { valor: nuevoOtro, cuando: T1 } });
    const t = pestana({ S, A: almacen({ [KI]: viejo }, { [KI]: T0 }) });
    vm.runInContext(cst(app, "const INTERF_CLAVE = 'visor.interferencias.';") + cst(app, "const CONJ_CLAVE = 'visor.conjuntos.';") +
      ['idDeExtremo', 'compactaClash', 'compactaClashes', 'clashesCompactos', 'esConjuntoIntegral', 'esInterfIntegral', 'compactaAlmacen'].map(n => fn(app, n)).join('') + 'this.compactaAlmacen = compactaAlmacen;', t.ctx);
    await t.listo();                                       // (como app.js: espera a lo del servidor)
    t.ctx.compactaAlmacen(t.ls);
    await t.AS.envia();
    ok(/Losas/.test(S.datos[KI].valor) && /Losas/.test(t.lee(KI)), 'la compactacion corre despues de aplicar lo del servidor: la pareja "Losas x Ductos" de otro equipo se queda');
  }

  // ---- M. LO BORRADO AQUI Y QUE AUN NO LLEGO AL SERVIDOR NO RESUCITA AL RECARGAR ----
  {
    const KG = 'vbim.gpu.sinOtra';
    const S = servidor({ [KG]: { valor: 'Intel', cuando: T0 }, visor_session: { valor: sesion('b.p1', 'H'), cuando: T0 } });
    const AL = almacen({ [KG]: 'Intel', visor_session: sesion('b.p1', 'H') }, { [KG]: T0, visor_session: T0 });
    const t = pestana({ S, A: AL }); await t.listo();
    t.ls.removeItem(KG);                                    // y se recarga antes de que salga el borrado (1,5 s)
    t.cierra();
    const t2 = pestana({ S, A: AL }); await t2.listo();
    const sigue = t2.lee(KG);
    await t2.AS.envia();
    ok(sigue === null && S.datos[KG] && S.datos[KG].borrado === true,
       'lo que se borra aqui y se recarga antes de que el borrado llegue al servidor NO vuelve (antes resucitaba con lo del servidor); el borrado sale al entrar');
  }

  // ---- N. TRAS UNA LAPIDA, SIN HABER LEIDO EL SERVIDOR: nada se sube encima ----
  {
    const KI = 'visor.interferencias.b.p1', lista = JSON.stringify({ par1: 'x'.repeat(30000), par2: 'y'.repeat(30000) });
    const S = servidor({ [KI]: { valor: lista, cuando: T0 }, visor_session: { valor: sesion('b.p1', 'H'), cuando: T0 } });
    const AL = almacen({ [KI]: LAP + T0, visor_session: sesion('b.p1', 'H') }, { visor_session: T0 });
    const g = abre(), t = pestana({ S, A: AL, compuertaGet: g.p, nav: { project: 'b.p1', projectName: 'H' } });
    const esperaria = t.AS.hayLapidas(), leidoAntes = t.lee(KI);
    t.ls.setItem(KI, JSON.stringify({ parNueva: 'z' }));         // lo que guardaria el visor si no esperara: solo la pareja nueva
    const sinSubir = t.nativo(KI) === LAP + T0;
    g.abre(); await t.listo(); await tick(); await t.AS.envia();
    const S2 = servidor({ [KI]: { valor: lista, cuando: T0 } }); S2.falla = 'red';
    const t2 = pestana({ S: S2, A: almacen({ [KI]: LAP + T0 }, {}) }); await t2.listo();
    t2.ls.setItem(KI, JSON.stringify({ parNueva: 'z' }));
    S2.falla = null; await t2.AS.envia();
    const ev2 = t2.llenos().pop() || { detail: {} };
    ok(esperaria && leidoAntes === null && sinSubir && S.datos[KI].valor === lista && t.lee(KI) === lista &&
       S2.datos[KI].valor === lista && ev2.detail.motivo === 'sin-servidor' && ev2.detail.clave === KI,
       'LO QUE ESTE NAVEGADOR DEJO EN EL SERVIDOR (lapida): el visor espera a leerlo (hasta 95 s); lo guardado encima antes de leerlo no se sube (al llegar, manda el servidor: par1 y par2 siguen); y si el servidor no llega en esta carga, se retiene y se avisa');
  }

  // ---- O. DOS PESTANAS EN EL MISMO PROYECTO, almacen lleno: lo que una guarda en su memoria lo lee la otra ----
  {
    const KC = 'visor.conjuntos.b.p1', v0 = JSON.stringify({ Muros: 'm'.repeat(30000) });
    const S = servidor({ [KC]: { valor: v0, cuando: T0 }, visor_session: { valor: sesion('b.p1', 'H'), cuando: T0 } });
    const AL = almacen({ [KC]: v0, visor_session: sesion('b.p1', 'H') }, { [KC]: T0, visor_session: T0 });
    const tA = pestana({ S, A: AL, nav: { project: 'b.p1', projectName: 'H' } }); await tA.listo();
    const tB = pestana({ S, A: AL, nav: { project: 'b.p1', projectName: 'H' } }); await tB.listo();
    tA.rellena(100);
    const vA = JSON.stringify({ Muros: 'm'.repeat(30000), Tuberias: 't'.repeat(5000) });
    tA.ls.setItem(KC, vA);                                        // no cabe: a la memoria de A (y al servidor)
    await tick(); await tick();
    const leeB = tB.lee(KC);
    const todoB = JSON.parse(tB.lee(KC)); todoB.Ductos = 'd'; tB.ls.setItem(KC, JSON.stringify(todoB));
    await tick(); await tick();
    await tA.AS.envia(); await tB.AS.envia();
    const fin = Object.keys(JSON.parse(S.datos[KC].valor)).join(','), finA = Object.keys(JSON.parse(tA.lee(KC))).join(',');
    ok(leeB === vA && fin === 'Muros,Tuberias,Ductos' && finA === 'Muros,Tuberias,Ductos',
       'DOS PESTANAS EN EL MISMO PROYECTO con el almacen lleno: lo que una guarda en su memoria la otra lo lee al momento, y el servidor queda con todo (' + fin + ')');
  }

  // ---- P. UN ENVIO A LA VEZ ----
  {
    const S = servidor({ visor_session: { valor: sesion('b.p1', 'H'), cuando: T0 } });
    const t = pestana({ S, A: almacen({ visor_session: sesion('b.p1', 'H') }, { visor_session: T0 }) }); await t.listo();
    const g = abre(); S.compuerta = g.p;
    t.ls.setItem('vbim.img', '{"a":1}');
    const p1 = t.AS.envia();                                      // un envio lento en curso
    t.rellena(10);
    t.ls.setItem('visor.conjuntos.b.p1', grande(50000, 'c'));       // no cabe: memoria; quiere salir enseguida
    const p2 = t.AS.envia();
    let pregunta = false; t.win.dispatchEvent({ type: 'beforeunload', preventDefault: () => { pregunta = true; } });
    g.abre(); await p1; await p2; S.compuerta = null;
    await t.dispara(300);
    let despues = false; t.win.dispatchEvent({ type: 'beforeunload', preventDefault: () => { despues = true; } });
    ok(pregunta && !despues && S.maxVuelo === 1 && (S.datos['visor.conjuntos.b.p1'] || {}).valor === grande(50000, 'c') && !!S.datos['vbim.img'],
       'un envio al servidor a la vez: el segundo espera su turno (el servidor reescribe el archivo entero en cada uno) y, mientras, el navegador sigue preguntando antes de salir');
  }

  // ---- Q. UNA CLAVE CHICA QUE NO CABE NO DEJA LAPIDA ----
  {
    const KS = 'vbim.sonidoSolic';
    const S = servidor({ [KS]: { valor: '0', cuando: T0 }, visor_session: { valor: sesion('b.p1', 'H'), cuando: T0 } });
    const t = pestana({ S, A: almacen({ [KS]: '0', visor_session: sesion('b.p1', 'H') }, { [KS]: T0, visor_session: T0 }) }); await t.listo();
    t.rellena(0);
    t.ls.setItem(KS, '1'.repeat(50));
    ok(t.nativo(KS) === '0' && t.lee(KS) === '1'.repeat(50), 'una clave chica que no cabe no deja lapida: las otras paginas del sitio (Opciones) la siguen leyendo tal cual');
  }

  // ---- R. UNA LAPIDA CON FECHA EN LA META NO ES UN BORRADO ----
  {
    const KI = 'visor.interferencias.b.p5', lista = grande(30000, 'l');
    const S = servidor({ [KI]: { valor: lista, cuando: T0 } });
    const t = pestana({ S, A: almacen({ [KI]: LAP + T0 }, { [KI]: T1 }) }); await t.listo(); await t.AS.envia();
    ok(t.lee(KI) === lista && !S.datos[KI].borrado, 'una lapida con fecha en la meta (se la dejo otra pestana) no se toma por un borrado: lo del servidor se trae y alla no se borra');
  }

  // ---- el nombre de cada cosa, para una persona ----
  const cxN = { String };
  vm.createContext(cxN);
  vm.runInContext(cst(app, "const INTERF_CLAVE = 'visor.interferencias.';") + cst(app, "const CONJ_CLAVE = 'visor.conjuntos.';") + fn(app, 'almacenNombre') + 'this.almacenNombre = almacenNombre;', cxN);
  const nom = (k) => cxN.almacenNombre(k, (id) => ({ 'b.p9': '100022-HOSPITAL LA CALETA' })[id] || '');
  ok(nom('visor.interferencias.b.p9') === 'interferencias de 100022-HOSPITAL LA CALETA' && nom('seguimiento_bim_v3') === 'tablero de avance' && nom('visor.sesion.b.p8') === 'sesion (filtros y conjuntos) de b.p8' &&
     nom('visor_vistas_SECHURA') === 'vistas antiguas de SECHURA' && nom('visor_session') === 'ultimo federado abierto' && nom('vbim.cs.tot2.b.p9') === 'curva S de 100022-HOSPITAL LA CALETA' && nom('x.y') === 'x.y',
     'lo que ocupa, con su nombre: "interferencias de 100022-HOSPITAL LA CALETA", "tablero de avance", "ultimo federado abierto"...');

  console.log('--- 3. El servidor REAL y el visor en el navegador ---');
  const datosDir = fs.mkdtempSync(path.join(os.tmpdir(), 'v396-')), puerto = 42400 + Math.floor(Math.random() * 90);
  const VFED = 'urn:adsk.wipprod:fs.file:vf.ITEMFED?version=7', IFED = 'urn:adsk.wipprod:dm.lineage:ITEMFED';
  const aps = http.createServer((req, res) => { req.resume(); req.on('end', () => {
    const u = decodeURIComponent(req.url.split('?')[0]), j = (x, c) => { res.writeHead(c || 200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(x)); };
    if (u === '/project/v1/hubs') return j({ data: [{ type: 'hubs', id: 'b.h1', attributes: { name: 'ANIN' } }], links: {} });
    if (u === '/project/v1/hubs/b.h1/projects') return j({ data: [{ type: 'projects', id: 'b.p1', attributes: { name: '100017-HOSPITAL' } }], links: {} });
    j({ errors: [{ detail: 'no existe en el APS de mentira' }] }, 404);
  }); });
  await new Promise(r0 => aps.listen(0, '127.0.0.1', r0));
  const env = Object.assign({}, process.env, { PORT: String(puerto), DATOS_DIR: datosDir, HORA_CIERRE: '24', HORA_APERTURA: '0', ADMIN_USER: 'admin', ADMIN_PASS: 'clave-de-prueba', APS_API_BASE: 'http://127.0.0.1:' + aps.address().port, PRUEBA_SESION: '1' });
  for (const k of ['GH_TOKEN', 'GH_REPO', 'GH_API', 'DATOS_CLAVE']) delete env[k];
  const envoltorio = path.join(process.cwd(), '_srv-prueba-v396.js');
  fs.writeFileSync(envoltorio, srv.replace("const API_BASE = 'https://developer.api.autodesk.com';", "const API_BASE = process.env.APS_API_BASE || 'https://developer.api.autodesk.com';"));
  const pr = cp.spawn(process.execPath, [envoltorio], { env, cwd: process.cwd() }); let log = ''; pr.stdout.on('data', t => { log += t; }); pr.stderr.on('data', t => { log += t; });
  const vivo = () => new Promise((res3) => { const q = http.get({ host: '127.0.0.1', port: puerto, path: '/acceso', timeout: 5000 }, (x) => { x.resume(); res3(x.statusCode === 200); }); q.on('error', () => res3(false)); });
  let listo = false; for (let i = 0; i < 60 && !listo; i++) { await new Promise(r0 => setTimeout(r0, 500)); listo = await vivo(); }
  ok(listo, 'el servidor arranca'); if (!listo) console.log(log.slice(-1500));
  const tres = threeMin();
  if (!tres) { console.log('FALTA three.js r71 para la biblioteca de mentira (sin red a npm)'); fallos++; }
  let RB = null;
  if (listo && tres) {
    const libRuta = path.join(datosDir, 'viewer3D.min.js'); fs.writeFileSync(libRuta, tres + '\n;\n' + VISOR_FALSO);
    const ses = JSON.stringify({ project: '100017-HOSPITAL', docs: [{ id: IFED, name: 'MD-FED-100010.nwd', urn: b64(VFED), project: '100017-HOSPITAL', proj: 'b.p1' }], nav: { hub: 'b.h1', project: 'b.p1', projectName: '100017-HOSPITAL' } });
    // lo que el servidor tiene de Erick, de otros equipos y proyectos: cada clave por debajo de 4 MB; juntas, 7,2 M letras (caben 5,2)
    const choque = (j) => ({ a: { mi: 0, id: 100000 + j }, b: { mi: 1, id: 200000 + j }, depth: 0.012346, aprox: true, punto: { x: 12.3456, y: 1.2345, z: 0.1234 }, motivo: 'sin-malla' });
    const ahora = new Date(Date.now() - 3600000).toISOString();   // (hace una hora: lo recien guardado no se saca del navegador)
    const cambios = {
      'visor.interferencias.b.p9': { valor: JSON.stringify({ '⚡ Muros × Tuberías': { cuando: ahora, a: 'Muros', b: 'Tuberías', federado: 'OTRO.nwd', clashes: Array.from({ length: 22000 }, (x, j) => choque(j)) } }), cuando: ahora },
      'visor.sesion.b.p8': { valor: JSON.stringify({ cuando: ahora, federado: 'OTRO.nwd', modulos: [], sets: [{ name: 'Todo MEP', keys: Array.from({ length: 140000 }, (x, j) => 10000000 + j) }], filtros: [] }), cuando: ahora },
      'visor.conjuntos.b.p7': { valor: JSON.stringify({ 'Equipos': { name: 'Equipos', regla: null, porModelo: { 'OTRO2.nwd': Array.from({ length: 45000 }, (x, j) => 300000 + j) }, cuando: ahora } }), cuando: ahora },
      'seguimiento_bim_v3': { valor: JSON.stringify({ proyectos: Array.from({ length: 9000 }, (x, j) => ({ id: j, nombre: 'Actividad ' + j, avance: 0.5, fecha: '2026-10-01', resp: 'Ingeniero de campo ' + j, obs: 'observacion ' + 'x'.repeat(120) })) }), cuando: ahora },
    };
    const largos = Object.fromEntries(Object.entries(cambios).map(([k, v]) => [k, v.valor.length]));
    fs.writeFileSync(path.join(datosDir, 'cambios.json'), JSON.stringify({ cambios, borrados: [] }));
    fs.writeFileSync(path.join(datosDir, 'conf.json'), JSON.stringify({ B: 'http://127.0.0.1:' + puerto, LIB: libRuta, SES: ses, CAMBIOS: path.join(datosDir, 'cambios.json'), LARGOS: largos, CAP: process.env.V396_CAPTURAS || '' }));
    fs.writeFileSync(path.join(datosDir, 'v.py'), String.raw`from playwright.sync_api import sync_playwright
import json,sys,time
C=json.load(open(sys.argv[1])); B=C["B"]; LIB=open(C["LIB"]).read(); CAP=C.get("CAP") or ""; CAM=json.load(open(C["CAMBIOS"])); LARGOS=C["LARGOS"]
R={"err":[]}
def espera(pg, js, ms, arg=None):
  t0=time.time()
  while time.time()-t0 < ms/1000.0:
    try:
      if pg.evaluate(js, arg): return round(time.time()-t0, 2)
    except Exception: pass
    pg.wait_for_timeout(150)
  return None
def foto(pg, nombre, sel=None):
  if CAP:
    try:
      if sel: pg.locator(sel).screenshot(path=CAP+"/"+nombre)
      else: pg.screenshot(path=CAP+"/"+nombre)
    except Exception as x: R["err"].append("foto: "+str(x)[:120])
LISTO="() => typeof props !== 'undefined' && props.byParam && props.byParam.get(CANON_PREFIX + 'Categoria') && !indiceEnMarcha && models.length > 0"
ALM=r"""() => { const t = ajustesSync.usoLocal();   // (lo que de verdad hay en el almacen: getItem tambien lee la memoria)
  return { listos: window.__ajustesListos || null, compactado: !!window.__almacenCompactado, uso: t, enMem: ajustesSync.enMemoria().map(x => x.k), movidas: ajustesSync.movidas().map(x => x.k),
    lee: Object.fromEntries(['visor.interferencias.b.p9', 'visor.sesion.b.p8', 'visor.conjuntos.b.p7', 'seguimiento_bim_v3'].map(k => [k, (localStorage.getItem(k) || '').length])),
    aviso: (document.getElementById('almacenAviso') || {}).innerText || '' }; }"""
# el almacen, lleno hasta la ULTIMA letra por otra cosa del mismo sitio (un marco sin el visor: escribe directo al almacen)
RELLENA=r"""() => { let f = document.getElementById('__rellenador'); if (!f) { f = document.createElement('iframe'); f.id = '__rellenador'; f.style.display = 'none'; document.body.appendChild(f); }
  const L = f.contentWindow.localStorage; let n = 0, tam = 100000, i = window.__nRelleno || 0, err = 'sin tope', g = 0;
  while (tam >= 1 && g < 5000) { g++; try { L.setItem('relleno' + i, 'x'.repeat(tam)); i++; n += tam; } catch (e) { err = e.name; tam = Math.floor(tam / 10); } }
  window.__nRelleno = i; return [n, err]; }"""
NOMBRES=[]
def dialogo(d):
  if d.type == "prompt": d.accept(NOMBRES.pop(0) if NOMBRES else "x")
  else: d.accept()
def prepara(ctx):
  ctx.add_init_script("window.__visorFalsoOpciones = { edificio: true, choques: true };")
  ctx.add_init_script("try { localStorage.setItem('visor-inmersivo-pregunta-planos', 'no'); } catch (e) {}")
  ctx.route("**/lmv/**", lambda rt: rt.fulfill(status=200, content_type=("text/css" if rt.request.url.endswith(".css") else "application/javascript"), body=("" if rt.request.url.endswith(".css") else LIB)))
  ctx.route("https://cdnjs.cloudflare.com/**", lambda rt: rt.fulfill(status=200, content_type="application/javascript", body="/* sin red */"))
def entra(ctx):
  ctx.request.post(B+"/api/acceso/admin", data={"usuario":"admin","clave":"clave-de-prueba"})
  ctx.request.post(B+"/api/__prueba/sesion-autodesk", data={"token":"tk-erick","nombre":"Erick","portal":True})
def conjunto(pg, valor, nombre):
  # como a mano: un filtro de Categoria, marcar el valor y "+ Conjunto"
  pg.evaluate("() => { addFilter(CANON_PREFIX + 'Categoria'); renderFilters(); }")
  pg.evaluate("v => { const cards = document.querySelectorAll('#filters .fcard'); const c = cards[cards.length - 1]; const fila = [...c.querySelectorAll('.vrow')].find(r => r.innerText.trim().split('\\n')[0].trim() === v || r.innerText.indexOf(v) === 0); fila.querySelector('input[type=checkbox]').click(); }", valor)
  NOMBRES.append(nombre)
  pg.evaluate("() => { const cards = document.querySelectorAll('#filters .fcard'); cards[cards.length - 1].querySelector('.mkset').click(); }")
CONJ="() => Object.keys(JSON.parse(localStorage.getItem('visor.conjuntos.b.p1') || '{}'))"
AVISO="() => (document.getElementById('almacenAviso') || {}).innerText || ''"
with sync_playwright() as p:
  b=p.chromium.launch()
  try:
    # ===== en su equipo de siempre, Erick ya tiene en el servidor lo de otros proyectos y el tablero (7,2 M letras) =====
    c1=b.new_context(); prepara(c1); entra(c1)
    R["put"]=c1.request.put(B+"/api/ajustes", data=CAM).status
    # ===== OTRO equipo de Erick (navegador nuevo): entra al visor =====
    c2=b.new_context(viewport={"width":1400,"height":860}); prepara(c2); entra(c2)
    pg=c2.new_page()
    pg.on("pageerror", lambda x: R["err"].append(str(x)[:300]))
    pg.on("dialog", dialogo)
    pg.goto(B+"/acceso"); pg.evaluate("s => localStorage.setItem('visor_session', s)", C["SES"])
    pg.goto(B+"/?entrar=1&interfaz=nueva")
    R["tAjustes"]=espera(pg, "() => !!window.__ajustesListos", 15000)
    R["tIndice"]=espera(pg, LISTO, 90000)
    R["tCompacta"]=espera(pg, "() => !!window.__almacenCompactado", 15000)
    R["a1"]=pg.evaluate(ALM)
    # federar: guarda el ultimo federado (lo que daba el aviso)
    pg.evaluate("() => saveSession()")
    pg.wait_for_timeout(400)
    R["aviso1"]=pg.evaluate(AVISO)
    pg.wait_for_timeout(800)
    conjunto(pg, "Muros", "Muros")
    pg.wait_for_timeout(2500)
    R["c1"]=pg.evaluate(CONJ)
    # ===== el almacen, lleno hasta la ultima letra: al guardar se hace sitio con lo que el servidor ya tiene igual =====
    R["relleno1"]=pg.evaluate(RELLENA)
    conjunto(pg, "Tuberías", "Tuberías")
    pg.wait_for_timeout(2800)
    R["c2"]=pg.evaluate("() => ({ conj: " + CONJ[6:] + ", movidas: ajustesSync.movidas().map(x => x.k), p8: (localStorage.getItem('visor.sesion.b.p8') || '').length, aviso: (document.getElementById('almacenAviso') || {}).innerText || '' })")
    # el boton "Liberar espacio" del panel de vistas
    pg.evaluate("() => { const p = document.getElementById('viPanel'); p.classList.remove('hidden'); viLista(); }")
    pg.wait_for_timeout(700)
    R["panel0"]=pg.evaluate("() => (document.getElementById('viAlmacen') || {}).innerText || ''")
    pg.evaluate("() => document.getElementById('viLibera').click()")
    pg.wait_for_timeout(300)
    R["libera"]=pg.evaluate("() => ({ txt: (document.getElementById('viAlmacen') || {}).innerText || '', movidas: ajustesSync.movidas().map(x => x.k), p7: (localStorage.getItem('visor.conjuntos.b.p7') || '').length })")
    foto(pg, "v1.395-liberar-espacio.png", "#viPanel")
    pg.evaluate("() => document.getElementById('viPanel').classList.add('hidden')")
    # ===== lleno otra vez y ya NADA que mover: los conjuntos van al servidor (y se leen de la memoria) =====
    R["relleno2"]=pg.evaluate(RELLENA)
    conjunto(pg, "Conductos", "Conductos")
    pg.wait_for_timeout(3500)
    R["c3"]=pg.evaluate("() => ({ conj: " + CONJ[6:] + ", enMem: ajustesSync.enMemoria().map(x => x.k), aviso: (document.getElementById('almacenAviso') || {}).innerText || '' })")
    sa=c2.request.get(B+"/api/ajustes").json()
    R["srvConj"]=list(json.loads(((sa.get("ajustes") or {}).get("visor.conjuntos.b.p1") or {}).get("valor") or "{}").keys())
    # algo que es SOLO de este equipo (no viaja al servidor) y no cabe: ahi si avisa, con su nombre
    R["ajeno"]=pg.evaluate("() => { try { localStorage.setItem('visor-inmersivo-graficos', JSON.stringify({ calidad: 'alta', nota: 'x'.repeat(300000) })); return 'guardado'; } catch (e) { return e.name; } }")
    pg.wait_for_timeout(300)
    R["aviso2"]=pg.evaluate(AVISO)
    foto(pg, "v1.395-aviso.png")
    pg.evaluate("() => document.querySelector('#almacenAviso [data-almver]').click()")
    pg.wait_for_timeout(900)
    R["panel"]=pg.evaluate("() => ({ visible: !document.getElementById('viPanel').classList.contains('hidden'), txt: (document.getElementById('viAlmacen') || {}).innerText || '' })")
    foto(pg, "v1.395-panel-vistas.png", "#viPanel")
    # la copia de seguridad lleva tambien lo que se lee del servidor
    R["copia"]=pg.evaluate("() => { const p = copiaArma(ajustesSync.todo()); return ['visor.conjuntos.b.p1', 'visor.interferencias.b.p9'].map(k => !!p.datos[k]); }")
    # ===== recarga (el almacen sigue lleno de lo ajeno): TODO vuelve =====
    pg.goto(B+"/?entrar=1&interfaz=nueva")
    espera(pg, LISTO, 90000)
    R["tVuelve"]=espera(pg, "() => ['Muros', 'Tuberías', 'Conductos'].every(n => sets.some(s => s.name === n && !s.esInterf))", 25000)
    R["a2"]=pg.evaluate(ALM)
  except Exception as x:
    R["excepcion"]=str(x)[:900]
  b.close()
print(json.dumps(R, default=str))
`);
    const corre = (args, ms) => new Promise((res4) => { const h = cp.spawn('python3', args); let o = '', e2 = ''; h.stdout.on('data', t => { o += t; }); h.stderr.on('data', t => { e2 += t; }); const t = setTimeout(() => { h.kill(); }, ms); h.on('close', () => { clearTimeout(t); res4({ o, e: e2 }); }); });
    const sal = await corre([path.join(datosDir, 'v.py'), path.join(datosDir, 'conf.json')], 900000);
    try { RB = JSON.parse(sal.o.trim().split('\n').pop()); } catch (e) { console.log(sal.o.slice(-1500) + sal.e.slice(-3000)); }
    if (RB) RB.largos = largos;
  }
  if (RB) {
    const R = RB, L = R.largos;
    if (process.env.V396_DEBUG) fs.writeFileSync(process.env.V396_DEBUG, JSON.stringify(R, null, 1));
    if (R.excepcion) ok(false, 'la prueba en el navegador se corto: ' + R.excepcion.slice(0, 500));
    const A1 = R.a1 || {}, lee1 = A1.lee || {};
    const total = Object.values(L).reduce((s, n) => s + n, 0);
    ok(R.put === 200 && total > 7000000 && R.tAjustes != null && R.tAjustes < 4 && R.tIndice != null && R.tCompacta != null && A1.listos && A1.listos.aplicadas >= 4 && A1.listos.enMemoria >= 1 &&
       Object.keys(L).every(k => lee1[k] === L[k]) && A1.uso <= 4100000 && (A1.enMem || []).includes('visor.interferencias.b.p9'),
       'OTRO EQUIPO DE ERICK (el servidor tiene ' + (total / 1e6).toFixed(1) + ' M letras suyas, caben 5,2): los ajustes llegan en ' + R.tAjustes + ' s (antes la copia se cortaba y el visor esperaba 5 s), la compactacion corre, las 4 claves se leen enteras y el navegador queda en ' + (A1.uso / 1e6).toFixed(2) + ' M');
    ok(R.aviso1 === '' && (R.c1 || []).join() === 'Muros', '   FEDERAR ya no da el aviso, y el conjunto nuevo se guarda solo');
    const C2 = R.c2 || {};
    ok((R.relleno1 || [])[1] === 'QuotaExceededError' && (C2.conj || []).join() === 'Muros,Tuberías' && (C2.movidas || []).includes('visor.sesion.b.p8') && C2.p8 === L['visor.sesion.b.p8'] && C2.aviso === '',
       'EL ALMACEN LLENO HASTA LA ULTIMA LETRA por otra cosa: el conjunto "Tuberias" se guarda igual (se hizo sitio con la sesion de otro proyecto que el servidor ya tiene, que se sigue leyendo); sin aviso');
    const Lb = R.libera || {};
    ok(/Lo que mas ocupa: tablero de avance \d+,\d MB/.test(R.panel0 || '') && !/de b\.p8/.test(R.panel0 || '') && /no caben aqui: se leen del servidor en esta sesion, nada se pierde\./.test(R.panel0 || '') &&
       /Se liberaron (\d+ KB|\d+,\d MB) \(1 ajuste\(s\) de otros proyectos\): siguen en el servidor y vuelven solos cuando hagan falta\./.test(Lb.txt || '') && (Lb.movidas || []).includes('visor.conjuntos.b.p7') && Lb.p7 === L['visor.conjuntos.b.p7'],
       'el panel "Vistas guardadas" dice que ocupa (' + ((R.panel0 || '').match(/Lo que mas ocupa: [^.]*\./) || [''])[0].slice(0, 90) + ') y "Liberar espacio" pasa al servidor lo de otros proyectos, que se sigue leyendo');
    const C3 = R.c3 || {};
    ok((R.relleno2 || [])[1] === 'QuotaExceededError' && (C3.conj || []).join() === 'Muros,Tuberías,Conductos' && (C3.enMem || []).some(k => k === 'visor.conjuntos.b.p1' || k === 'visor.sesion.b.p1') && C3.aviso === '' &&
       (R.srvConj || []).join() === 'Muros,Tuberías,Conductos',
       'LLENO OTRA VEZ Y SIN NADA QUE MOVER: "Conductos" no se pierde: va al servidor (alli esta: ' + (R.srvConj || []).join(', ') + ') y se lee de la memoria; sin aviso (antes: aviso y perdido)');
    ok(R.ajeno === 'QuotaExceededError' && /El almacen de este navegador esta lleno: no se pudo guardar un ajuste del visor \(visor-inmersivo-graficos\)\./.test(R.aviso2 || '') &&
       /Lo que mas ocupa: tablero de avance \d+,\d MB/.test(R.aviso2 || '') && /Ver que ocupa y liberar espacio/.test(R.aviso2 || '') && (R.panel || {}).visible && /Liberar espacio/.test((R.panel || {}).txt || ''),
       'lo que es SOLO de este equipo y no cabe: el aviso sale, dice cual es y que ocupa mas, y su boton abre el panel con "Liberar espacio"');
    ok((R.copia || []).join() === 'true,true', 'la copia de seguridad lleva tambien lo que se lee del servidor');
    const A2 = R.a2 || {};
    ok(R.tVuelve != null && Object.keys(L).every(k => (A2.lee || {})[k] === L[k]) && !/los conjuntos|la sesion/.test(A2.aviso || ''),
       'AL RECARGAR (con el almacen aun lleno de lo ajeno): vuelven los tres conjuntos y todo lo del servidor se lee entero' + (A2.aviso ? ' (aviso de algo de este equipo: ' + A2.aviso.slice(0, 120) + ')' : '; sin aviso'));
    const errs = (R.err || []).filter(e => !/favicon|net::ERR|Failed to load resource/.test(e));
    ok(errs.length === 0, 'sin errores de JavaScript' + (errs.length ? ': ' + JSON.stringify(errs).slice(0, 400) : ''));
  } else if (listo && tres) ok(false, 'la prueba en el navegador no devolvio resultados');
  pr.kill(); aps.close();
  try { fs.unlinkSync(envoltorio); } catch (e) {}
  try { fs.rmSync(datosDir, { recursive: true, force: true }); } catch (e) {}
  if (fallos) { console.log('\n== ' + fallos + ' FALLOS =='); process.exit(1); }
  console.log('\n== v1.395 EN ORDEN ==');
})();
