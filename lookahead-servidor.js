/*
 * LOOKAHEAD 4D · EL SERVIDOR (v1.479). Es lo que el CDE (v0.36.24) tiene en lib/modelos.js, con el almacen de este visor.
 *
 * El cronograma sale del modelo; aqui solo se guarda, por proyecto, QUE parametro es cada cosa (tambien los juegos armados a mano), las fechas reales
 * registradas a mano por actividad, los protocolos emitidos con su conformidad, su registro de calidad y sus firmas, los equipos de medicion,
 * y las fotos de obra. La limpieza de lo que se guarda y las reglas de la conformidad, el registro y las firmas son, linea por linea, las del CDE.
 *
 * En el CDE hay dos modulos (Lookahead 4D y Lookahead 4D variable) con dos configuraciones. En el visor hay UNO, con todo lo del variable, y UNA
 * configuracion por proyecto: el parametro «variante» de las consultas se acepta y no cambia nada.
 */
'use strict';
const fs = require('fs'), path = require('path');

function monta(app, d) {
  const { requireAuth, puedeEscribir, quienEs, leeJsonSeguro, guardaYRespalda, RAIZ_DATOS, seguro, campo, express } = d;
  const DIR = path.join(RAIZ_DATOS, 'lookahead'), RUTA = (p) => path.join(DIR, 'lookahead-' + seguro(p) + '.json'), DIR_FOTOS = (p) => path.join(DIR, 'fotos', seguro(p));
  const lee = (p) => { const x = leeJsonSeguro(RUTA(p), null); return x && typeof x === 'object' ? x : {}; };
  const guarda = (p, cfg, quien) => guardaYRespalda(RUTA(p), { proyecto: String(p), guardado: new Date().toISOString(), por: quien, lookahead: cfg.lookahead });
  const ahora = () => new Date().toISOString();
  const visitante = (req) => !!(req.session && req.session.visitante);
  const soloEquipo = (req, res, next) => visitante(req) ? res.status(403).json({ error: 'solo-miembros' }) : next();
  const escribe = (req, res, next) => puedeEscribir(req) ? next() : res.status(403).json({ error: 'solo-miembros', mensaje: 'Tu nivel de acceso no permite guardar.' });
  const crudo = express && express.raw ? express.raw({ type: () => true, limit: '12mb' }) : (q, s, n) => n();
  const isoLA = (v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) ? String(v) : '';
  const FOTO_ID = /^f[a-z0-9]{8,40}$/i;
  /* v0.36.0 · registro de calidad de un protocolo (formato por tipo de partida, mediciones, equipos) y firmas por rol */
  require('./public/js/protocolo-formatos.js'); const FMT = globalThis.CDE_FORMATOS, ROLES_F = FMT.ROLES.map(r => r[0]);
  const hojaJ = (v, prof) => { if (v == null) return ''; if (typeof v === 'number') return Number.isFinite(v) ? v : ''; if (typeof v === 'string') return v.slice(0, 400); if (prof > 4) return ''; if (Array.isArray(v)) return v.slice(0, 200).map(x => hojaJ(x, prof + 1)); if (typeof v === 'object') { const o = {}; for (const k of Object.keys(v).slice(0, 80)) o[String(k).slice(0, 40)] = hojaJ(v[k], prof + 1); return o; } return ''; };
  const limpiaReg = (r) => { if (!r || typeof r !== 'object' || !FMT.de(String(r.fmt || ''))) return null; const t = (v, m) => String(v == null ? '' : v).slice(0, m), datos = hojaJ(r.datos && typeof r.datos === 'object' ? r.datos : {}, 0);
    return { fmt: String(r.fmt), datos, res: FMT.calcula(String(r.fmt), datos).res, fecha: isoLA(r.fecha), plano: t(r.plano, 200), equipos: (Array.isArray(r.equipos) ? r.equipos : []).map(x => t(x, 40)).filter(Boolean).slice(0, 12), obs: t(r.obs, 1500), por: t(r.por, 120), act: t(r.act, 30) }; };
  const limpiaFirmas = (L) => (Array.isArray(L) ? L : []).filter(f => f && ROLES_F.includes(f.rol)).slice(0, 4).map(f => ({ rol: f.rol, nombre: String(f.nombre || '').slice(0, 120), por: String(f.por || '').slice(0, 120), cuando: String(f.cuando || '').slice(0, 30) }));
  function limpiaLookahead(c) {
    c = c && typeof c === 'object' ? c : {}; const o = { campos: {}, semanas: Math.max(1, Math.min(12, Number(c.semanas) || 6)), reales: {}, protocolos: {}, numerados: c.numerados !== false, planComun: c.planComun === true, atras: Math.max(0, Math.min(99, c.atras == null ? 99 : (Number(c.atras) || 0))), sinModelos: (Array.isArray(c.sinModelos) ? c.sinModelos : []).map(x => String(x).slice(0, 300)).slice(0, 200),
      /* v0.35.7 · formato dado a mano a las fechas que no se reconocen: máscaras de cifras corridas y textos que no son fecha */
      mascaras: (Array.isArray(c.mascaras) ? c.mascaras : []).filter(k => k && Number.isInteger(k.largo) && k.largo >= 4 && k.largo <= 8 && Array.isArray(k.partes) && k.partes.length === 3 && k.partes.every(n => Number.isInteger(n) && n >= 1 && n <= 4) && k.partes[0] + k.partes[1] + k.partes[2] === k.largo && ['dma', 'amd', 'mda'].includes(k.orden)).slice(0, 8).map(k => ({ largo: k.largo, partes: k.partes.slice(), orden: k.orden })),
      noFecha: [...new Set((Array.isArray(c.noFecha) ? c.noFecha : []).map(x => String(x).trim().toUpperCase().slice(0, 80)).filter(Boolean))].slice(0, 300),
      /* v0.36.11 · máscara de cada fecha elegida en la Estructura: dd/mm/aa (dma) o aa/mm/dd (amd) */
      formatos: Object.fromEntries(['inicio', 'fin', 'inicioReal', 'finReal'].filter(k => c.formatos && typeof c.formatos === 'object' && ['dma', 'amd'].includes(c.formatos[k])).map(k => [k, c.formatos[k]])) };
    for (const k of ['codigo', 'descripcion', 'sector', 'inicio', 'fin', 'inicioReal', 'finReal']) { const f = campo((c.campos || {})[k]); if (f) o.campos[k] = f; }
    /* v0.36.13 · la máscara se elige por PARÁMETRO (solo de los parámetros que el campo tiene elegidos): { inicioReal: { 'SHYD1_FECHA DE INICIO': 'amd' } } */
    o.formatosP = {}; for (const k of ['inicio', 'fin', 'inicioReal', 'finReal']) { const F = c.formatosP && typeof c.formatosP === 'object' ? c.formatosP[k] : null, ns = o.campos[k] && o.campos[k].tipo === 'param' ? (o.campos[k].nombres || [o.campos[k].nombre]) : []; if (!F || typeof F !== 'object') continue;
      const m = {}; for (const n of ns) if (['dma', 'amd'].includes(F[n])) m[n] = F[n]; if (Object.keys(m).length) o.formatosP[k] = m; }
    /* v0.36.19 · JUEGOS armados a mano (Lookahead 4D variable): cada juego dice qué parámetros son su partida, su nombre, su sector y sus fechas; sus máscaras van con las del campo */
    if (c.juegosManual === true) o.juegosManual = true;
    if (['fecha', 'correl'].includes(c.relacion)) o.relacion = c.relacion;
    if (c.relPat && typeof c.relPat === 'object') { const rp = {}; for (const [k, v] of Object.entries(c.relPat).slice(0, 400)) if (typeof k === 'string' && k.length <= 300 && ['fecha', 'correl'].includes(v)) rp[k] = v; if (Object.keys(rp).length) o.relPat = rp; }   /* v0.36.21: relación decidida por patrón */   /* v0.36.20: cómo relaciona la matriz lo planificado con lo real */
    if (Array.isArray(c.juegos)) { o.juegos = c.juegos.slice(0, 20).map(j => { const cj = {}; for (const k of ['codigo', 'descripcion', 'sector', 'inicio', 'fin', 'inicioReal', 'finReal']) { const f = campo(((j || {}).campos || {})[k]); if (f) cj[k] = f; } return { campos: cj }; });
      for (const k of ['inicio', 'fin', 'inicioReal', 'finReal']) { const F = c.formatosP && typeof c.formatosP === 'object' ? c.formatosP[k] : null; if (!F || typeof F !== 'object') continue; const m = o.formatosP[k] || {};
        for (const j of o.juegos) { const f = j.campos[k]; for (const n of (f && f.tipo === 'param' ? (f.nombres || [f.nombre]) : [])) if (['dma', 'amd'].includes(F[n])) m[n] = F[n]; } if (Object.keys(m).length) o.formatosP[k] = m; } }
    const R = c.reales && typeof c.reales === 'object' ? c.reales : {}; for (const k of Object.keys(R).slice(0, 5000)) { const r = R[k] || {}, ini = isoLA(r.ini), fin = isoLA(r.fin); if (ini || fin) o.reales[String(k).slice(0, 400)] = { ini, fin, por: String(r.por || '').slice(0, 120), cuando: String(r.cuando || '').slice(0, 30) }; }
    const P = c.protocolos && typeof c.protocolos === 'object' ? c.protocolos : {}; for (const k of Object.keys(P).slice(0, 5000)) { const r = P[k] || {}, n = String(r.n || '').slice(0, 20); if (/^PL-\d{3,6}$/.test(n)) { const pr = o.protocolos[String(k).slice(0, 400)] = { n, por: String(r.por || '').slice(0, 120), cuando: String(r.cuando || '').slice(0, 30) }, cf = r.conf && typeof r.conf === 'object' ? r.conf : null;
      /* v0.35.6 · la conformidad del protocolo: NOD, liberación en campo, resultado de la verificación y si el modelo está actualizado */
      if (cf) { const sn = (v) => v === 'si' || v === 'no' ? v : '', f = (v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) ? String(v) : '', t = (v, m) => String(v == null ? '' : v).slice(0, m);
        pr.conf = { nod: sn(cf.nod), nodCod: t(cf.nodCod, 60), nodDesde: f(cf.nodDesde), nodCierre: f(cf.nodCierre), liberada: sn(cf.liberada), liberadaPor: t(cf.liberadaPor, 120), resultado: ['correcto', 'no-verificado'].includes(cf.resultado) ? cf.resultado : '', enModelo: sn(cf.enModelo), obs: t(cf.obs, 1500), por: t(cf.por, 120), cuando: t(cf.cuando, 30), actPor: t(cf.actPor, 120), act: t(cf.act, 30),
          fotos: (Array.isArray(cf.fotos) ? cf.fotos : []).filter(x => x && FOTO_ID.test(String(x.id || ''))).slice(0, 12).map(x => ({ id: String(x.id), nombre: t(x.nombre, 160), por: t(x.por, 120), cuando: t(x.cuando, 30) })) }; }
      const rg = limpiaReg(r.reg); if (rg) pr.reg = rg; const fs = limpiaFirmas(r.firmas); if (fs.length) pr.firmas = fs; } }
    /* equipos de medición con su certificado de calibración */
    o.equipos = (Array.isArray(c.equipos) ? c.equipos : []).filter(e => e && /^[a-z0-9]{4,40}$/i.test(String(e.id || '')) && String(e.nombre || '').trim()).slice(0, 300).map(e => ({ id: String(e.id), nombre: String(e.nombre).slice(0, 120), serie: String(e.serie || '').slice(0, 80), cert: String(e.cert || '').slice(0, 80), emision: isoLA(e.emision), vence: isoLA(e.vence) }));
    return o;
  }
  /* v0.35.7 · fotos de obra de la conformidad de un protocolo. Solo imágenes (se mira la firma del archivo, no lo que diga el navegador); cada una en su
     carpeta del almacén, con un id que pone el servidor: la ruta nunca sale de lo que escribe el usuario. */
  const TIPO_FOTO = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
  const firmaFoto = (b) => !Buffer.isBuffer(b) || b.length < 16 ? '' : (b[0] === 0xFF && b[1] === 0xD8 && b[2] === 0xFF) ? 'image/jpeg' : (b.readUInt32BE(0) === 0x89504E47 && b.readUInt32BE(4) === 0x0D0A1A0A) ? 'image/png' : (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') ? 'image/webp' : '';
  const rutaFoto = (pid, fid) => { for (const t of Object.keys(TIPO_FOTO)) { const r = path.join(DIR_FOTOS(pid), fid + '.' + TIPO_FOTO[t]); if (fs.existsSync(r)) return { ruta: r, tipo: t }; } return null; };
  app.post('/api/proyectos/:pid/lookahead/fotos', requireAuth, escribe, crudo, (req, res) => {
    const tipo = firmaFoto(req.body); if (!tipo) return res.status(415).json({ error: 'formato', mensaje: 'Solo se aceptan fotos en JPG, PNG o WebP (hasta 12 MB).' });
    try { const fid = 'f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10), dir = DIR_FOTOS(req.params.pid); fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, fid + '.' + TIPO_FOTO[tipo]), req.body);
      res.json({ ok: true, foto: { id: fid, tamano: req.body.length, tipo, obra: '' } });
    } catch (e) { res.status(500).json({ error: 'almacen', mensaje: e.message }); }
  });
  app.get('/api/proyectos/:pid/lookahead/fotos/:fid', requireAuth, soloEquipo, (req, res) => {
    const f = FOTO_ID.test(String(req.params.fid)) ? rutaFoto(req.params.pid, String(req.params.fid)) : null; if (!f) return res.status(404).json({ error: 'no-existe' });
    res.setHeader('Content-Type', f.tipo); res.setHeader('Cache-Control', 'private, max-age=86400'); res.setHeader('X-Content-Type-Options', 'nosniff'); fs.createReadStream(f.ruta).pipe(res);
  });
  app.get('/api/proyectos/:pid/lookahead', requireAuth, (req, res) => {
    if (visitante(req)) return res.json({ config: null, quien: '', puedeGuardar: false });
    const cfg = lee(req.params.pid);
    res.json({ config: cfg.lookahead ? limpiaLookahead(cfg.lookahead) : null, quien: String(quienEs(req) || ''), puedeGuardar: !!puedeEscribir(req) });
  });
  /* LA CONFORMIDAD DE UN PROTOCOLO, SOLA (para llenarla desde el celular o la tableta, sin abrir el modelo). Solo toca ese protocolo. */
  app.post('/api/proyectos/:pid/lookahead/conformidad', requireAuth, escribe, (req, res) => {
    const b = req.body || {}, clave = String(b.clave || ''), d = b.conf && typeof b.conf === 'object' ? b.conf : null, mal = (m) => res.status(400).json({ error: 'datos', mensaje: m });
    const cfg = lee(req.params.pid);
    const lk = limpiaLookahead(cfg.lookahead || {}), pr = lk.protocolos[clave]; if (!d || !pr) return res.status(404).json({ error: 'no-existe', mensaje: 'Ese protocolo no está en el proyecto.' });
    const ant = pr.conf || {}, sn = (v) => v === 'si' || v === 'no' ? v : '', t = (v, n) => String(v == null ? '' : v).trim().slice(0, n), ah = ahora(), hoyI = new Date(Date.now() - 5 * 3600e3).toISOString().slice(0, 10), alias = String(quienEs(req) || '').split('@')[0].toLowerCase(), esAlias = (n) => !n || /@/.test(n) || n.toLowerCase() === alias;
    const c = { nod: sn(d.nod), nodCod: t(d.nodCod, 60), nodDesde: isoLA(d.nodDesde), nodCierre: '', liberada: sn(d.liberada), liberadaPor: t(d.liberadaPor, 120), resultado: ['correcto', 'no-verificado'].includes(d.resultado) ? d.resultado : '', enModelo: sn(d.enModelo), obs: t(d.obs, 1500), por: t(d.por, 120) || (esAlias(ant.por) ? '' : ant.por), cuando: ant.cuando || ah, actPor: '', act: ah };
    if (esAlias(c.por)) return mal('Escribe el nombre y apellido de quien elabora la conformidad (no el de la licencia).'); c.actPor = t(d.actPor, 120) || c.por;
    const viejas = ant.fotos || []; c.fotos = (Array.isArray(d.fotos) ? d.fotos : viejas).filter(x => x && FOTO_ID.test(String(x.id || ''))).slice(0, 12).map(x => viejas.find(y => y.id === x.id) || { id: String(x.id), nombre: t(x.nombre, 160), por: c.actPor, cuando: ah });
    const habia = ant.nod === 'si' && !!ant.nodDesde, cierre = isoLA(d.nodCierre);
    if (c.nod === 'si' && !(habia && cierre)) { c.nodCod = c.nodCod || (habia ? ant.nodCod : ''); if (!c.nodCod) return mal('Indica el código de la NOD.'); c.nodDesde = habia ? ant.nodDesde : (c.nodDesde || hoyI); if (c.nodDesde > hoyI) return mal('La fecha de la NOD no puede ser futura.'); }
    else if (habia) { c.nod = 'no'; c.nodCod = ant.nodCod; c.nodDesde = ant.nodDesde; c.nodCierre = cierre || hoyI; if (c.nodCierre < c.nodDesde) return mal('La fecha de cierre de la NOD no puede ser anterior a la fecha en que se abrió.'); if (c.nodCierre > hoyI) return mal('La fecha de cierre de la NOD no puede ser futura.'); }
    else { c.nodCod = ant.nodCierre ? (ant.nodCod || '') : ''; c.nodDesde = c.nodCod ? (ant.nodDesde || '') : ''; c.nodCierre = c.nodCod ? ant.nodCierre : ''; }
    if (c.liberada === 'si' && !c.liberadaPor) return mal('Indica el nombre de la persona encargada de la liberación.'); if (c.liberada !== 'si') c.liberadaPor = '';
    pr.conf = c; cfg.lookahead = limpiaLookahead(lk);
    try { guarda(req.params.pid, cfg, quienEs(req)); } catch (e) { return res.status(500).json({ error: 'no-se-pudo-guardar' }); }
    res.json({ ok: true, conf: cfg.lookahead.protocolos[clave].conf });
  });
  const conProt = (req, res, fn) => { const clave = String((req.body || {}).clave || ''), cfg = lee(req.params.pid);
    const lk = limpiaLookahead(cfg.lookahead || {}), pr = lk.protocolos[clave]; if (!pr) return res.status(404).json({ error: 'no-existe', mensaje: 'Ese protocolo no está en el proyecto.' });
    const m = fn(pr, lk); if (typeof m === 'string') return res.status(400).json({ error: 'datos', mensaje: m });
    cfg.lookahead = limpiaLookahead(lk);
    try { guarda(req.params.pid, cfg, quienEs(req)); } catch (e) { return res.status(500).json({ error: 'no-se-pudo-guardar' }); }
    res.json({ ok: true, protocolo: cfg.lookahead.protocolos[clave] }); };
  /** El registro de calidad de un protocolo: formato, mediciones, fecha de la actividad, plano y equipos. El resultado (C / NC) lo calcula el servidor. Cambiarlo borra las firmas. */
  app.post('/api/proyectos/:pid/lookahead/registro', requireAuth, escribe, (req, res) => conProt(req, res, (pr, lk) => {
    const b = req.body.reg || {}, rg = limpiaReg(Object.assign({}, b, { act: ahora() })); if (!rg) return 'Elige el formato del registro.'; if (!rg.fecha) return 'Indica la fecha de la actividad.';
    const ids = new Set(lk.equipos.map(e => e.id)); rg.equipos = rg.equipos.filter(x => ids.has(x)); rg.por = String(b.por || '').trim().slice(0, 120) || String(quienEs(req) || '');
    const venc = lk.equipos.filter(e => rg.equipos.includes(e.id) && FMT.estadoEquipo(e, rg.fecha) === 'vencido'); if (venc.length && !b.aceptaVencidos) return 'El certificado de calibración de «' + venc.map(e => e.nombre).join('», «') + '» estaba vencido en la fecha de la actividad (' + rg.fecha + '). Cambia el equipo o confirma que se registra así.';
    pr.reg = rg; delete pr.firmas; }));
  /** Firma por rol, en orden (subcontratista → contratista → supervision → ANIN); la fecha y la hora las pone el servidor. */
  app.post('/api/proyectos/:pid/lookahead/firma', requireAuth, escribe, (req, res) => conProt(req, res, (pr) => {
    const rol = String(req.body.rol || ''), nombre = String(req.body.nombre || '').trim().slice(0, 120), i = ROLES_F.indexOf(rol), F = pr.firmas || [], tiene = (r) => F.some(f => f.rol === r), alias = String(quienEs(req) || '').split('@')[0].toLowerCase();
    if (i < 0) return 'Rol de firma no válido.'; if (!pr.reg) return 'Primero guarda el registro de calidad: se firma lo registrado.'; if (!pr.reg.res) return 'El registro aún está en proceso (faltan ítems por marcar): complétalo antes de firmar.';
    if (!nombre || /@/.test(nombre) || nombre.toLowerCase() === alias) return 'Escribe el nombre y apellido de quien firma (no el de la licencia).'; if (tiene(rol)) return 'Ese rol ya firmó este protocolo.';
    if (ROLES_F.slice(i + 1).some(tiene)) return 'Ya firmó un rol posterior: las firmas van en orden.'; if (i >= 2 && !tiene('contratista')) return 'Falta la firma del contratista: las firmas van en orden.'; if (i === 3 && !tiene('supervision')) return 'Falta la firma de la supervisión: las firmas van en orden.';
    pr.firmas = F.concat([{ rol, nombre, por: String(quienEs(req) || ''), cuando: ahora() }]); }));
  app.post('/api/proyectos/:pid/lookahead', requireAuth, escribe, (req, res) => {
    const c = req.body && req.body.config; if (!c || typeof c !== 'object') return res.status(400).json({ error: 'datos' });
    const limpio = limpiaLookahead(c), cfg = lee(req.params.pid);
    /* varias personas a la vez (visor y celulares): guardar desde una pantalla abierta hace rato no borra protocolos ni pisa una conformidad mas reciente */
    { const viejo = cfg.lookahead ? limpiaLookahead(cfg.lookahead).protocolos : {}; for (const k of Object.keys(viejo)) { const a = viejo[k], n = limpio.protocolos[k]; if (!n) { limpio.protocolos[k] = a; continue; } if (a.conf && (!n.conf || String(a.conf.act || '') > String(n.conf.act || ''))) n.conf = a.conf;
        /* el registro de calidad y las firmas solo cambian por sus propias rutas: aquí se conserva lo guardado */
        delete n.reg; delete n.firmas; if (a.reg) n.reg = a.reg; if (a.firmas) n.firmas = a.firmas; }
      for (const k of Object.keys(limpio.protocolos)) if (!viejo[k]) { delete limpio.protocolos[k].reg; delete limpio.protocolos[k].firmas; } }
    cfg.lookahead = limpio;
    try { guarda(req.params.pid, cfg, quienEs(req)); } catch (e) { return res.status(500).json({ error: 'no-se-pudo-guardar' }); }
    res.json({ ok: true, config: limpio });
  });
  return { limpiaLookahead };
}
module.exports = { monta };
