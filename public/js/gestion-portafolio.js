/*
 * v1.435 — GESTION DEL PORTAFOLIO (portal "Proyectos DEO - Estudios" → barra de arriba → «Gestión del portafolio»).
 *
 * Erick (03/11/2026): "ahora necesito algo mas de portafolio, como la gestion de los proyectos, de que forma podemos aprovechar el
 * visor para gestionar proyectos y conocer realmente su estado... es necesario implementarle tableros tipo Kanban? siento que es
 * bueno pero que aun asi necesita algo mas para que se vuelva indispensable"; y luego "elabora todo lo que me has indicado".
 *
 * Todo sale de lo que el portal ya trae (los analisis guardados de cada proyecto, PO.portDatos, y el plan de la Curva S), sin leer
 * nada nuevo de Forma, mas lo que el equipo escribe aqui (gestion-servidor.js):
 *   1. Estado del portafolio: una ficha por proyecto con siete semaforos (v1.439: + el PSC) calculados con evidencia (plazo, entregables, incidencias,
 *      lo que espera de ANIN, plazos contractuales y actividad), su tendencia semanal y, con un clic, la evidencia de cada uno.
 *   2. «Le toca a ANIN»: lo que esta en manos de ANIN (revisiones, incidencias por verificar, plazos contractuales y acuerdos) y lo
 *      que el contratista tiene vencido.
 *   3. Registro contractual NEC: alertas tempranas, eventos compensables, cotizaciones, programas y comunicaciones con plazo, con su
 *      reloj. Se escribe a mano, se importa del Excel que exporta Aconex o se trae de Aconex (panel «Aconex» del visor).
 *   4. Alertas propuestas: lo que los datos sugieren registrar como alerta temprana; el equipo decide (registrar o descartar con motivo).
 *   5. Tableros: el portafolio por fase y los acuerdos y acciones (los de la Sala de coordinacion, incluidos).
 *   6. Informe semanal para imprimir o guardar en PDF, y una "foto" semanal de los semaforos para ver la tendencia.
 *   7. (v1.440) «Codificación», solo del administrador: el mapeo de los codigos de todos los documentos de Forma contra la Libreria
 *      Maestra de ANIN o la codificacion del Paquete 11 (su codigo esta en gestion-codificacion.js y lo entrega el servidor solo a el).
 *
 * Es informacion interna de ANIN: el boton y las rutas son solo del administrador y los miembros (ni visitantes ni enlaces).
 * Las funciones puras van primero (se prueban en node); la ventana, despues.
 */

/* ======================================== 1. LO PURO ======================================== */

/** Los tipos del registro contractual: nombre, clausula NEC4 (ECC; en PSC la numeracion de estas es la misma), quien lo envia por lo
 *  general, quien responde y el plazo por defecto en dias (editable en «Ajustes» y por proyecto). */
const GP_TIPOS = {
  alerta: { nombre: 'Alerta temprana', clausula: '15', de: 'ANIN', responde: '', plazo: null,
    ayuda: 'Un asunto que podría subir el costo, atrasar la terminación o afectar el desempeño de la obra. Se registra y se trata en una reunión de reducción de riesgos (cláusula 15). Queda abierta hasta que la cierres.' },
  ec: { nombre: 'Notificación de evento compensable', clausula: '61.3 / 61.4', de: 'Contratista', responde: 'ANIN', plazo: 7,
    ayuda: 'El Gerente del Proyecto responde en 1 semana (61.4). Si no responde, el contratista puede avisar y, 2 semanas después, se toma como aceptada. El contratista debía notificarlo dentro de las 8 semanas de conocerlo (61.3): por eso conviene anotar la «fecha en que lo conoció».' },
  cotSol: { nombre: 'Instrucción de presentar cotización', clausula: '61.1 / 62.3', de: 'ANIN', responde: 'Contratista', plazo: 21,
    ayuda: 'ANIN instruye cotizar un evento compensable; el contratista presenta la cotización en 3 semanas (62.3).' },
  cot: { nombre: 'Cotización presentada', clausula: '62.3 / 62.6', de: 'Contratista', responde: 'ANIN', plazo: 14,
    ayuda: 'El Gerente del Proyecto responde en 2 semanas (62.3). Si no responde, el contratista puede avisar y la cotización puede quedar aceptada (62.6).' },
  prog: { nombre: 'Programa presentado para aceptación', clausula: '31.3', de: 'Contratista', responde: 'ANIN', plazo: 14,
    ayuda: 'El Gerente del Proyecto acepta el programa o da sus razones en 2 semanas (31.3). Si no responde, el contratista puede avisar y puede quedar aceptado.' },
  com: { nombre: 'Comunicación con plazo de respuesta', clausula: '13.3', de: 'Contratista', responde: 'ANIN', plazo: 14,
    ayuda: 'El «plazo de respuesta» del contrato (13.3), salvo que el contrato diga otro para esa comunicación.' },
  pago: { nombre: 'Solicitud de pago', clausula: '50 / 51.1', de: 'Contratista', responde: 'ANIN', plazo: 7,   // v1.436
    ayuda: 'El Gerente certifica el pago dentro de 1 semana de cada fecha de evaluación (51.1). Aquí se cuenta desde el envío de la solicitud: si la fecha de evaluación es posterior, corrige «Vence». Se cierra con el «Certificado de pago».' },
  ext: { nombre: 'Solicitud de extensión del plazo de respuesta', clausula: '13.5', de: 'Contratista', responde: 'ANIN', plazo: null,   // v1.436
    ayuda: 'El plazo de respuesta se puede extender si las dos partes lo acuerdan antes de que venza (13.5). El reloj usa la fecha de respuesta que trae Aconex. Se cierra con la «Respuesta a solicitud de extensión».' },
  defecto: { nombre: 'Notificación de defecto', clausula: '', de: 'ANIN', responde: 'Contratista', plazo: null,   // v1.436
    ayuda: 'El defecto se corrige dentro del «plazo de corrección de defectos» de los datos del contrato. El reloj usa la fecha de respuesta que trae Aconex, o la que pongas en «Vence».' },
  instr: { nombre: 'Instrucción del Gerente', clausula: '27.3', de: 'ANIN', responde: '', plazo: null,   // v1.436
    ayuda: 'Una instrucción no tiene plazo de respuesta, pero puede ser un evento compensable (60.1(1)): el contratista tiene 8 semanas para notificarlo (61.3).' },
  otro: { nombre: 'Otro', clausula: '', de: 'Contratista', responde: 'ANIN', plazo: null,
    ayuda: 'Cualquier otra comunicación que quieras seguir. Si tiene fecha límite, ponla en «Vence».' },
};
/*
 * v1.439 — EL PSC CON LA SUPERVISION, ademas del ECC con el contratista (Erick, 04/11/2026: «tenemos contrato ECC con el contratista
 * y PSC con la supervisión, esto último no lo tienes considerado»). Cada comunicacion del registro lleva su contrato (lo dice Aconex:
 * el «(ECC)» o «(PSC)» de su tipo, o su columna «(ECC) Contrato» / «(PSC) Contrato»); en el PSC la contraparte es la supervision
 * (el consultor) y ANIN hace de Gerente de Servicios. Los plazos por defecto son los del NEC4 PSC (el pago: ANIN paga en 3 semanas
 * de recibida la factura, 51.1-51.2). Dos semaforos: «Contractual ECC» y «Contractual PSC».
 */
const GP_CONTRATOS = { ECC: { parte: 'Contratista', titulo: 'ECC — con el contratista', gerente: 'Gerente del Proyecto' }, PSC: { parte: 'Supervisión', titulo: 'PSC — con la supervisión', gerente: 'Gerente de Servicios' } };
const GP_PARTES = ['ANIN', 'Contratista', 'Supervisión'];
/** La contraparte de ANIN en un contrato: el contratista (ECC) o la supervision (PSC). Pura. */
function gpParte(cto) { return cto === 'PSC' ? 'Supervisión' : 'Contratista'; }
/** El contrato de una comunicacion: el suyo; si no lo dice, el de su lado (la supervision es PSC); si no, el del proyecto (o ECC). Pura. */
function gpContratoDe(r, pcfg) {
  if (r && (r.contrato === 'ECC' || r.contrato === 'PSC')) return r.contrato;
  if (r && (r.de === 'Supervisión' || r.responde === 'Supervisión')) return 'PSC';
  return pcfg && pcfg.contrato === 'PSC' ? 'PSC' : 'ECC';
}
/** El contrato que dice Aconex en el tipo de un correo («(PSC) Solicitud de Pago») o '' si no lo dice. Pura. */
function gpContratoDeTipo(tipo) { const m = /^\s*\((ecc|psc)\)/i.exec(String(tipo || '')); return m ? m[1].toUpperCase() : ''; }
// (lo que cambia en el PSC: el plazo de pago y quien es quien)
const GP_TIPOS_PSC = { pago: { plazo: 21, ayuda: 'En el PSC la supervisión factura y ANIN paga dentro de las 3 semanas de recibida la factura (51.1 / 51.2). Se cierra con el pago o su respuesta.' } };
/** La ayuda de un tipo segun el contrato. Pura. */
function gpAyuda(tipo, cto) {
  const t = GP_TIPOS[tipo] || GP_TIPOS.otro, p = cto === 'PSC' && GP_TIPOS_PSC[tipo];
  if (p && p.ayuda) return p.ayuda;
  return cto === 'PSC' ? 'PSC (con la supervisión): el Gerente de Servicios de ANIN hace lo que en el ECC hace el Gerente del Proyecto, y la supervisión lo del contratista. ' + t.ayuda : t.ayuda;
}
const GP_UMBRALES = { spiV: 0.95, spiA: 0.85, rechV: 15, rechA: 30, incV: 10, incA: 25, aninA: 1, aninR: 5, actA: 21, actR: 45, porVencer: 7, verifDias: 7,
  incDias: 30, incAntV: 20, incAntA: 40, incAltoA: 1, incAltoR: 3 };   // v1.438: las incidencias por su antiguedad (incV/incA, las vencidas de antes, ya no se usan)
const GP_FASES = ['Por iniciar', 'Diagnóstico', 'Anteproyecto', 'Expediente técnico', 'Revisión y aprobación', 'Cerrado'];
const GP_IND = [
  ['plazo', 'Plazo', 'SPI(t) por Earned Schedule: los archivos aprobados frente al plan de la Curva S (total de entregables y fecha fin).'],
  ['entregables', 'Entregables', 'Tasa de rechazo: archivos rechazados entre archivos revisados en los flujos (y la aprobación a la primera).'],
  ['incid', 'Incidencias', 'Incidencias abiertas en manos del contratista (abiertas, pendientes, en curso o no aprobadas): cuántas llevan más de los días de «Ajustes» desde que se crearon (a la fecha de los datos), las de alto impacto (contractuales con cambio fuerte al diseño) y si se cargan en planos o en modelos.'],
  ['anin', 'ANIN responde', 'Lo que espera de ANIN: revisiones vencidas con ANIN como próxima acción e incidencias por verificar hace más de una semana.'],
  ['contractual', 'Contractual ECC', 'Plazos del contrato ECC (con el contratista) que ANIN debe responder, del registro NEC: vencidos (rojo) o por vencer (ámbar).'],
  ['contrPsc', 'Contractual PSC', 'Plazos del contrato PSC (con la supervisión) que ANIN debe responder, del registro NEC: vencidos (rojo) o por vencer (ámbar).'],   // v1.439
  ['actividad', 'Actividad', 'Días desde la última carga de un archivo en el proyecto.'],
];
/** Estados de una incidencia: en manos del contratista y por verificar (en manos de quien la creo, ANIN). */
const GP_CONTRATISTA = new Set(['Abierto', 'Pendiente', 'En curso', 'No aprobada']);
const GP_VERIFICA = new Set(['En revisión', 'Completada', 'En disputa', 'Trabajo completado', 'Lista para inspección', 'Respondida']);
const GP_COLOR = { v: '#2e9e4f', a: '#d99a2b', r: '#d15b5b', n: '#9aa6b2' };
const GP_COLOR_TXT = { v: 'Verde', a: 'Ámbar', r: 'Rojo', n: 'Sin datos' };
const GP_ORDEN_C = { r: 3, a: 2, v: 1, n: 0 };

/*
 * v1.438 — LAS INCIDENCIAS POR SU ANTIGÜEDAD, SU IMPACTO Y DÓNDE SE CARGAN (Erick, 04/11/2026: la fecha de vencimiento no es
 * obligatoria ni se le hace seguimiento; lo que importa es desde cuándo está creada y si sigue abierta a la fecha de los datos;
 * la «Criticidad» del proyecto es subjetiva: el impacto sale del texto, «Alto impacto» = contractual + cambio fuerte al diseño;
 * y si se cargan sobre todo en planos o en modelos).
 *  - Antigüedad: días desde que se creó hasta la fecha del análisis (la de los datos), de las abiertas en manos del contratista.
 *  - Impacto (del título y la descripción): Alto = referencia contractual Y cambio fuerte al diseño; Medio = solo una de las dos;
 *    Bajo = ninguna. Lo contractual: las palabras de «Contractuales» de las reglas de la Relación de incidencias (las mismas del
 *    portal) más las de «Ajustes»; los cambios fuertes, los de «Ajustes». Cada línea: palabras al comienzo de una palabra, sin
 *    tildes ni mayúsculas; "entre comillas" = la palabra entera; A | B = una u otra; A + B = juntas (una al lado de la otra, sin
 *    contar artículos ni preposiciones: «reubicar el ambiente», «el ambiente debe reubicarse»; no «agregar en el ambiente 105»).
 *  - Dónde se carga: su archivo (el del análisis, como «Documentos e incidencias de la carpeta»), con el tipo de documento de la
 *    Relación de incidencias; en un modelo, la chincheta en una hoja 2D es un plano.
 */
const GP_INC_TRAMOS = [['0–15 d', 15], ['16–30 d', 30], ['31–60 d', 60], ['61–90 d', 90], ['Más de 90 d', Infinity]];
const GP_IMPACTOS = ['Alto', 'Medio', 'Bajo'];
const GP_IMP_COLOR = { Alto: '#d15b5b', Medio: '#d99a2b', Bajo: '#9aa6b2' };
const GP_CARGAS = ['Planos', 'Modelos', 'Otros documentos', 'Sin documento'];
const GP_CARGA_COLOR = { Planos: '#3b7dd8', Modelos: '#7a5cc4', 'Otros documentos': '#7d8b98', 'Sin documento': '#c3ccd5' };
const GP_IMPACTO_BASE = {
  contractual: ['alcance del contrato', 'alcance contractual', 'fuera del alcance', 'cambio de alcance', 'cambio del alcance', 'modificacion del alcance', 'requisitos del cliente',
    'requerimientos del cliente', 'requerimiento del cliente', 'evento compensable', 'eventos compensables', 'instruccion del gerente', 'instruccion de cambio', 'alerta temprana',
    'programa medico arquitectonico', '"pma"', 'programa arquitectonico', 'cartera de servicios', 'adenda', 'requerimientos tecnicos minimos', '"rtm"', 'anteproyecto aprobado',
    '"nec"', 'nec4', 'perfil aprobado', 'estudio de preinversion'],
  cambio: ['redisen',
    'replante + diseno | distribucion | propuesta | arquitectura | planteamiento',
    'reformul + diseno | propuesta | planteamiento',
    'nueva propuesta | propuesta alternativa | nueva alternativa | nuevo planteamiento',
    'redistrib + ambiente | area | espacio | planta | upss | servicio | bloque | zona | unidad',
    'reubic + ambiente | bloque | upss | servicio | unidad | nucleo | escalera | ascensor | cisterna | subestacion | casa de fuerza | acceso | ingreso | edificio | modulo | pabellon | zona | sala | quirofano | consultorio | emergencia | hospitalizacion | centro quirurgico | laboratorio | farmacia | almacen | cocina | lavanderia',
    'ampli | increment | reduc | disminu + area techada | area construida | area util | metraje | numero de camas | camas | numero de quirofanos | quirofanos | consultorios | aforo | area del terreno',
    'elimin | suprim | agreg | adicion | incorpor + ambiente | ambientes | un nivel | un piso | nivel adicional | piso adicional | sotano | bloque | modulo | upss | pabellon | edificio',
    'modific | cambi + sistema estructural | cimentacion | estructuracion | configuracion estructural | volumetria | emplazamiento | altura de entrepiso | numero de pisos | numero de niveles | programa arquitectonico | programa medico | zonificacion | trazo | rasante | seccion tipica | alineamiento | partido arquitectonico | tipologia | distribucion arquitectonica | planta arquitectonica | arquitectura',
    'no cumple | incumpl | insuficien + area minima | areas minimas | dimensiones minimas',
    'cambio de ubicacion | cambio de uso | nuevo trazo | nueva rasante | "variante" | reforzamiento estructural',
    'demol + estructura | edificacion | edificio | bloque | pabellon | modulo'],
};
// (si no estan las reglas de la Relacion de incidencias, lo minimo de su «Contractuales»)
const GP_CONTRACTUAL_MIN = ['contrato', 'contractual', 'clausula', 'anexo', 'terminos de referencia', '"tdr"', 'requerimientos de diseno', 'penalidad', 'incumpl', 'obligacion', 'segun lo establecido', 'vinculante'];
// Las palabras que no separan «A + B» (articulos, preposiciones de union, auxiliares): «reubicacion de la UPSS», «el ambiente debe reubicarse»
const GP_HUECO = new Set(('de del la las el los lo un una unos unas al a y e o se su sus que debe deben debera deberan deberia deberian sera seran es son ser ha han sido ' +
  'todo toda todos todas dicho dicha dichos dichas nuevo nueva nuevos nuevas actual actuales completamente integralmente totalmente parcialmente').split(' '));

const gpEsc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const gpNum = (n, d) => (n == null || !isFinite(n) ? '—' : Number(n).toLocaleString('es-PE', { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 }));
/** Minusculas, sin tildes ni espacios de mas (para comparar nombres). Pura. */
function gpNorm(s) { return String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim(); }
function gpHoy() { const t = new Date(); return new Date(t.getTime() - t.getTimezoneOffset() * 60000).toISOString().slice(0, 10); }   // (la fecha de aqui: en Lima, a las 20:00 sigue siendo hoy)
/** Dias enteros de a a b (fechas AAAA-MM-DD). Pura. */
function gpDias(a, b) { const t = Date.parse(String(b).slice(0, 10) + 'T00:00:00Z') - Date.parse(String(a).slice(0, 10) + 'T00:00:00Z'); return isFinite(t) ? Math.round(t / 86400000) : null; }
function gpSuma(f, n) { const t = Date.parse(String(f).slice(0, 10) + 'T00:00:00Z'); return isFinite(t) ? new Date(t + n * 86400000).toISOString().slice(0, 10) : ''; }
/** La semana ISO de una fecha: '2026-W45'. Pura. */
function gpSemana(f) {
  const d = new Date(Date.parse(String(f).slice(0, 10) + 'T00:00:00Z'));
  if (isNaN(d)) return '';
  const dia = (d.getUTCDay() + 6) % 7; d.setUTCDate(d.getUTCDate() - dia + 3);
  const y = d.getUTCFullYear(), j = new Date(Date.UTC(y, 0, 4));
  const n = 1 + Math.round(((d - j) / 86400000 - 3 + ((j.getUTCDay() + 6) % 7)) / 7);
  return y + '-W' + String(n).padStart(2, '0');
}
const gpFechaCorta = (f) => (/^\d{4}-\d{2}-\d{2}/.test(String(f || '')) ? String(f).slice(8, 10) + '/' + String(f).slice(5, 7) + '/' + String(f).slice(0, 4) : '');
let GP_ID_N = 0;   // v1.437: con un contador, para que mil altas del mismo milisegundo (una importacion) no repitan id y se pisen
function gpNuevoId(p) {
  GP_ID_N = (GP_ID_N + 1) % 1679616;
  const b4 = (n) => n.toString(36).padStart(4, '0');
  return (p || 'x') + Date.now().toString(36) + b4(Math.floor(Math.random() * 1679616)) + b4(GP_ID_N);
}

/* ---- v1.438: el impacto de una incidencia (del texto) y dónde se carga ---- */
/** Una regla de impacto («A | B + C») preparada: { w (la linea), t: [[{ n, re }]] (terminos y sus alternativas) } o null. Pura. */
function gpFrase(linea) {
  const w = String(linea == null ? '' : linea).trim(); if (!w) return null;
  const t = w.split(/\s\+\s/).map(term => term.split('|').map(a => {
    const s = a.trim(), entera = /^".+"$/.test(s), n = gpNorm(entera ? s.slice(1, -1) : s);
    // (una frase que termina en una letra suelta, como «seccion s», es un codigo: «Seccion S360»; la letra va seguida de un numero, como en la Relacion de incidencias)
    return n ? { n, re: new RegExp('(^|[^a-z0-9])(' + n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')' + (entera ? '(?![a-z0-9])' : /\s[a-z]$/.test(n) ? '(?=\\d)' : ''), 'g') } : null;
  }).filter(Boolean)).filter(alts => alts.length);
  return t.length ? { w, t } : null;
}
/** Las reglas de impacto: las contractuales (las de «Contractuales» de la Relacion de incidencias + las de los ajustes) y los cambios fuertes. Pura. */
function gpImpactoPrepara(cfg, riP) {
  const imp = (cfg && cfg.impacto) || GP_IMPACTO_BASE;
  const cats = riP && Array.isArray(riP.cats) ? riP.cats.find(c => c.cat === 'Contractuales') : null;
  const base = cats ? cats.pal.map(p => p.w) : GP_CONTRACTUAL_MIN;
  const uniq = (l) => [...new Set((l || []).map(s => String(s == null ? '' : s).trim()).filter(Boolean))];
  return { con: uniq(base.concat(imp.contractual || [])).map(gpFrase).filter(Boolean), cam: uniq(imp.cambio || []).map(gpFrase).filter(Boolean), deReglas: !!cats, base: uniq(base) };
}
/** El texto normalizado con sus palabras: inicio de cada una y su posicion sin contar las de GP_HUECO. Pura. */
function gpTextoCtx(n) {
  const ini = [], fin = [], pos = []; let k = -1;
  const re = /[a-z0-9]+/g; let m;
  while ((m = re.exec(n))) { ini.push(m.index); fin.push(m.index + m[0].length); if (!GP_HUECO.has(m[0])) k++; pos.push(GP_HUECO.has(m[0]) ? k + 0.5 : k); }
  return { n, ini, fin, pos };
}
/** La palabra del texto en la que cae un caracter. Pura. */
function gpPalabraEn(ctx, c) { let lo = 0, hi = ctx.ini.length - 1, r = 0; while (lo <= hi) { const md = (lo + hi) >> 1; if (ctx.ini[md] <= c) { r = md; lo = md + 1; } else hi = md - 1; } return r; }
/** Donde aparece un termino (sus alternativas): [[desde, hasta (posiciones sin huecos), caracter inicial, caracter final]]. Pura. */
function gpTramos(ctx, alts) {
  const out = [];
  for (const a of alts) {
    if (!ctx.n.includes(a.n)) continue;
    a.re.lastIndex = 0; let m;
    while ((m = a.re.exec(ctx.n))) {
      const c0 = m.index + m[1].length, c1 = c0 + m[2].length - 1, w0 = gpPalabraEn(ctx, c0), w1 = gpPalabraEn(ctx, c1);
      out.push([Math.ceil(ctx.pos[w0]), Math.floor(ctx.pos[w1]), c0, Math.max(c1, (ctx.fin[w1] || c1 + 1) - 1)]);
      if (m[0].length === 0) a.re.lastIndex++;
    }
  }
  return out;
}
/** El final de la palabra en la que cae un caracter (para decir el porque con palabras enteras: «reubicarse», no «reubic»). Pura. */
function gpFinPalabra(n, c) { let k = c; while (k + 1 < n.length && /[a-z0-9]/.test(n[k + 1])) k++; return k; }
/**
 * ¿Cumple el texto la regla? Un termino: aparece. Varios: cada uno junto al primero (sin mas palabras entre medio que las de GP_HUECO).
 * Devuelve el tramo del texto que la cumple ([caracter inicial, final], para decir el porque) o null. ctx: el texto con sus palabras
 * (una funcion que lo arma la primera vez: con un solo termino no hace falta). Pura.
 */
function gpCumple(ctx, F, n) {
  if (F.t.length === 1) {   // (un termino: basta encontrarlo)
    for (const a of F.t[0]) {
      if (!n.includes(a.n)) continue;
      a.re.lastIndex = 0; const m = a.re.exec(n);
      if (m) { const c0 = m.index + m[1].length; return [c0, gpFinPalabra(n, c0 + m[2].length - 1)]; }
    }
    return null;
  }
  if (!F.t[0].some(a => n.includes(a.n)) || !F.t.slice(1).every(alts => alts.some(a => n.includes(a.n)))) return null;   // (el atajo rapido)
  const cx = typeof ctx === 'function' ? ctx() : ctx;
  const t0 = gpTramos(cx, F.t[0]); if (!t0.length) return null;
  const resto = F.t.slice(1).map(alts => gpTramos(cx, alts)), hueco = (a, b) => (b[0] > a[1] ? b[0] - a[1] : a[0] - b[1]);
  for (const a of t0) {
    let lo = a[2], hi = a[3], ok = true;
    for (const tj of resto) { const b = tj.find(x => hueco(a, x) <= 1); if (!b) { ok = false; break; } lo = Math.min(lo, b[2]); hi = Math.max(hi, b[3]); }
    if (ok) return [lo, hi];
  }
  return null;
}
/**
 * El impacto de un texto: { nivel: Alto | Medio | Bajo, con / cam: las reglas contractuales / de cambio fuerte que cumple,
 * conTxt / camTxt: lo que dice el texto (el porque, sin tildes) }. Pura.
 */
function gpImpacto(texto, IP) {
  const n = gpNorm(texto); if (!n || !IP) return { nivel: 'Bajo', con: [], cam: [], conTxt: [], camTxt: [] };
  let cx = null; const ctx = () => cx || (cx = gpTextoCtx(n));
  const out = { con: [], cam: [], conTxt: [], camTxt: [] };
  for (const [lista, k] of [[IP.con, 'con'], [IP.cam, 'cam']]) for (const F of lista) {
    const r = gpCumple(ctx, F, n); if (!r) continue;
    out[k].push(F.w); const s = n.slice(r[0], r[1] + 1);
    if (!out[k + 'Txt'].some(x => x.includes(s))) out[k + 'Txt'] = out[k + 'Txt'].filter(x => !s.includes(x)).concat([s]);   // (sin repetir: «anexo» dentro de «segun el anexo»)
  }
  out.nivel = out.con.length && out.cam.length ? 'Alto' : out.con.length || out.cam.length ? 'Medio' : 'Bajo';
  return out;
}
/** El impacto con memoria: el mismo texto con las mismas reglas no se vuelve a leer (al guardar algo, al llegar otro proyecto). */
const GP_IMP_MEMO = typeof WeakMap === 'function' ? new WeakMap() : null;
function gpImpactoMemo(texto, IP) {
  if (!GP_IMP_MEMO || !IP) return gpImpacto(texto, IP);
  let m = GP_IMP_MEMO.get(IP); if (!m) { m = new Map(); GP_IMP_MEMO.set(IP, m); }
  let r = m.get(texto); if (!r) { r = gpImpacto(texto, IP); m.set(texto, r); }
  return r;
}
/** El tipo de un archivo solo por su extension (si no estan las reglas de la Relacion de incidencias). Pura. */
function gpTipoArchivo(f) {
  const e = (String((f && f.nombre) || '').match(/\.([a-z0-9]{1,6})$/i) || [])[1] || '';
  const x = e.toLowerCase();
  return /^(rvt|nwd|nwc|nwf|ifc|dgn)$/.test(x) ? { tipo: 'Modelos', por: 'extension .' + x } : /^(dwg|dxf|dwf|dwfx)$/.test(x) ? { tipo: 'Planos', por: 'extension .' + x } : { tipo: 'Otros', por: '' };
}
/**
 * Dónde se carga una incidencia: Planos, Modelos, Otros documentos o Sin documento, con el porque. fila: su archivo en el analisis
 * (dfUbicaIncidencias); el tipo, el de la Relacion de incidencias (riTipoDoc). En un modelo, la chincheta en una hoja 2D es un plano. Pura.
 */
function gpCargaDe(x, fila, riP) {
  const f = fila || (x && x.doc && /\.[a-z0-9]{2,5}$/i.test(String(x.doc)) ? { nombre: x.doc, ruta: '', desc: '' } : null);
  if (!f) return x && x.d2 ? { carga: 'Planos', por: 'chincheta en una hoja 2D' } : x && (x.du || x.doc) ? { carga: 'Otros documentos', por: 'documento fuera del análisis' } : { carga: 'Sin documento', por: '' };
  let td = null;
  if (riP && typeof riTipoDoc === 'function') {
    const cache = riP.__gpTipos || (riP.__gpTipos = typeof WeakMap === 'function' ? new WeakMap() : null);
    td = cache && fila ? cache.get(fila) : null;
    if (!td) { td = riTipoDoc(f, riP); if (cache && fila) cache.set(fila, td); }
  } else td = gpTipoArchivo(f);
  if (td.tipo === 'Modelos') return x && x.d2 ? { carga: 'Planos', por: 'hoja 2D del modelo' } : { carga: 'Modelos', por: td.por || '' };
  if (td.tipo === 'Planos') return { carga: 'Planos', por: td.por || '' };
  return { carga: 'Otros documentos', por: td.tipo === 'Otros' ? '' : td.tipo };
}
/** El tramo de antigüedad de una incidencia (o «Cerrada» / «Sin fecha»). Pura. */
function gpTramo(edad, cerrada) {
  if (cerrada) return 'Cerrada';
  if (edad == null) return 'Sin fecha';
  for (const [t, max] of GP_INC_TRAMOS) if (edad <= max) return t;
  return GP_INC_TRAMOS[GP_INC_TRAMOS.length - 1][0];
}
/** En una línea, dónde se cargan las incidencias: «en planos 72 %» o, sin mayoría, «planos 48 % · modelos 41 %». Pura. */
function gpCargaResumen(por) {
  const tot = GP_CARGAS.reduce((s, k) => s + (por[k] || 0), 0); if (!tot) return '';
  const orden = GP_CARGAS.filter(k => por[k]).sort((a, b) => por[b] - por[a]), pc = (k) => Math.round(100 * por[k] / tot);
  return pc(orden[0]) > 50 ? 'en ' + orden[0].toLowerCase() + ' ' + pc(orden[0]) + ' %' : orden.slice(0, 2).map(k => k.toLowerCase() + ' ' + pc(k) + ' %').join(' · ');
}
const GP_UB_MEMO = typeof WeakMap === 'function' ? new WeakMap() : null;   // analisis -> Map(incidencia -> su archivo)
/** Una incidencia con lo que la gestión mira: edad (a la fecha de los datos), tramo, impacto y dónde se carga. Pura. */
function gpIncFila(x, corte, IP, ub, riP) {
  const cerrada = /cerrad/i.test(String(x.e || '')), fin = cerrada ? String(x.fc || x.fu || '').slice(0, 10) || corte : corte;
  const edad = /^\d{4}-\d{2}-\d{2}/.test(String(x.f || '')) ? Math.max(0, gpDias(x.f, fin)) : null, c = gpCargaDe(x, ub && ub.get ? ub.get(x) || null : null, riP);
  return { x, edad, cerrada, tramo: gpTramo(edad, cerrada), imp: gpImpactoMemo((x.ti || '') + '. ' + (x.d || ''), IP), carga: c.carga, cargaPor: c.por };
}

/** Los ajustes con sus valores por defecto. Pura. */
function gpCfg(c) {
  const x = c || {};
  return { umbrales: Object.assign({}, GP_UMBRALES, x.umbrales || {}), anin: Array.isArray(x.anin) ? x.anin : [], noAnin: Array.isArray(x.noAnin) ? x.noAnin : [],
    aninAuto: x.aninAuto !== false, fases: Array.isArray(x.fases) && x.fases.length ? x.fases : GP_FASES.slice(), plazos: Object.assign({}, x.plazos || {}), plazosPsc: Object.assign({}, x.plazosPsc || {}),
    // v1.438: las palabras del impacto de las incidencias (las de fabrica hasta que el administrador las cambie)
    impacto: x.impacto && x.impacto.editado ? { editado: true, contractual: Array.isArray(x.impacto.contractual) ? x.impacto.contractual : [], cambio: Array.isArray(x.impacto.cambio) ? x.impacto.cambio : [] }
      : { editado: false, contractual: GP_IMPACTO_BASE.contractual.slice(), cambio: GP_IMPACTO_BASE.cambio.slice() },
    prioridad: x.prioridad && typeof x.prioridad === 'object' ? Object.assign({}, x.prioridad) : {} };   // v1.454: el nivel de prioridad que eligio el administrador (Dashboard DEO)
}
/** El documento del servidor (una clave por elemento) en listas. Pura. */
function gpDocDe(doc) {
  const o = { cfg: gpCfg(doc && doc.cfg), proys: {}, registro: [], acuerdos: [], alertas: {}, fotos: [], cargas: {}, excluidas: new Map() };
  for (const [k, v] of Object.entries(doc || {})) {
    if (!v || typeof v !== 'object' || v.borrado) continue;
    const i = k.indexOf(':'); if (i < 0) continue;
    const c = k.slice(0, i), id = k.slice(i + 1);
    if (c === 'p') o.proys[id] = v; else if (c === 'r') o.registro.push(Object.assign({ id }, v)); else if (c === 'a') o.acuerdos.push(Object.assign({ id }, v));
    else if (c === 'al') o.alertas[id] = v; else if (c === 'f') o.fotos.push(v); else if (c === 'ca') o.cargas[id] = v;   // v1.446: + las cargas (los Excel importados)
    else if (c === 'ex' && v.pid && v.ref) o.excluidas.set(v.pid + '|' + gpNorm(v.ref), Object.assign({ id }, v));   // v1.451: lo decidido sobre las de otro proyecto
  }
  o.registro.sort((a, b) => String(b.fecha || '').localeCompare(String(a.fecha || '')) || (b.cuando || 0) - (a.cuando || 0));
  // v1.451: las excluidas por ser de otro proyecto no cuentan en ninguna parte (registro, graficos, evolucion, semaforos, bandeja, informe);
  // registroTodo las conserva para lo que debe verlas (no duplicarlas al importar, «Excel cargados», juntar repetidas, volver a incluirlas)
  o.registroTodo = o.registro;
  const fuera = (r) => { const x = o.excluidas.get(r.pid + '|' + gpNorm(r.ref)); return !!(x && x.estado === 'excluida'); };
  o.excluidos = o.registroTodo.filter(fuera); o.registro = o.excluidos.length ? o.registroTodo.filter(r => !fuera(r)) : o.registroTodo;
  o.acuerdos.sort((a, b) => String(a.fecha || '9999').localeCompare(String(b.fecha || '9999')));
  o.fotos.sort((a, b) => String(a.semana).localeCompare(String(b.semana)));
  return o;
}
/** El plazo (dias) de un tipo: el del proyecto, si no el de los ajustes, si no el del contrato tipo. Pura. */
function gpPlazoTipo(tipo, cfg, pcfg, cto) {
  const k = cto === 'PSC' ? 'plazosPsc' : 'plazos';   // v1.439: los del PSC aparte
  const p = pcfg && pcfg[k] && pcfg[k][tipo];
  if (p != null && p !== '') return Number(p);
  const c = cfg && cfg[k] && cfg[k][tipo];
  if (c != null && c !== '') return Number(c);
  if (cto === 'PSC' && GP_TIPOS_PSC[tipo] && GP_TIPOS_PSC[tipo].plazo !== undefined) return GP_TIPOS_PSC[tipo].plazo;
  return (GP_TIPOS[tipo] || GP_TIPOS.otro).plazo;
}
/**
 * El reloj de un registro: vence (la fecha que trae, o la fecha + el plazo), quien responde, dias que faltan (negativo = vencido),
 * estado (vencida, por-vencer, en-plazo, respondida, tarde, cerrada, abierta, sin-plazo) y si una notificacion de evento compensable
 * llego despues de las 8 semanas (61.3). Pura.
 */
function gpReloj(r, cfg, pcfg, hoy) {
  const U = (cfg && cfg.umbrales) || GP_UMBRALES;
  const contrato = gpContratoDe(r, pcfg);   // v1.439: ECC o PSC
  const plazo = r.plazo != null && r.plazo !== '' ? Number(r.plazo) : gpPlazoTipo(r.tipo, cfg, pcfg, contrato);
  const vence = r.vence || (r.fecha && plazo != null ? gpSuma(r.fecha, plazo) : '');
  const responde = r.responde === '' ? '' : (r.responde || (r.de === 'ANIN' ? gpParte(contrato) : 'ANIN'));
  let estado, dias = null;
  const ea = r.estadoAconex || '';   // v1.437: el estado del correo en Aconex (Pendiente, Vencido, Respondido, Cerrado o N/A: no pide respuesta)
  if (r.cerrado) estado = 'cerrada';
  else if (r.respondido) estado = vence && r.respondido > vence ? 'tarde' : 'respondida';
  else if (ea === 'Respondido') estado = 'resp-aconex';
  else if (ea === 'Cerrado') estado = 'cerrada';
  else if (ea === 'N/A' && !r.vence && r.tipo !== 'alerta') estado = 'sin-plazo';
  else if (!vence) estado = ea === 'Vencido' ? 'vencida' : r.tipo === 'alerta' ? 'abierta' : 'sin-plazo';
  else { dias = gpDias(hoy, vence); estado = dias < 0 || ea === 'Vencido' ? 'vencida' : dias <= U.porVencer ? 'por-vencer' : 'en-plazo'; }
  const fuera613 = r.tipo === 'ec' && !!r.conocimiento && !!r.fecha && gpDias(r.conocimiento, r.fecha) > 56;
  return { plazo, vence, responde, estado, dias, fuera613, contrato, abierto: !['cerrada', 'respondida', 'tarde', 'resp-aconex'].includes(estado) };
}
const GP_RELOJ_TXT = { vencida: 'Vencida', 'por-vencer': 'Por vencer', 'en-plazo': 'En plazo', respondida: 'Respondida a tiempo', tarde: 'Respondida tarde', 'resp-aconex': 'Respondida (Aconex)', cerrada: 'Cerrada', abierta: 'Abierta', 'sin-plazo': 'Sin plazo' };
const GP_RELOJ_C = { vencida: 'r', 'por-vencer': 'a', 'en-plazo': 'v', respondida: 'v', tarde: 'a', 'resp-aconex': 'v', cerrada: 'n', abierta: 'a', 'sin-plazo': 'n' };

/** Las personas que aparecen en los analisis: quien crea incidencias, a quien se asignan y quien tiene la proxima accion de un flujo. Pura. */
function gpPersonas(proyectos) {
  const m = new Map();
  const suma = (n, campo) => { const k = String(n || '').trim(); if (!k) return; const o = m.get(gpNorm(k)) || { nombre: k, crea: 0, asignada: 0, flujo: 0 }; o[campo]++; m.set(gpNorm(k), o); };
  for (const p of proyectos || []) {
    const g = p.g || {};
    for (const x of g.incid || []) { suma(x.o, 'crea'); suma(x.a, 'asignada'); }
    for (const f of g.flujos || []) suma(f.a, 'flujo');
  }
  return [...m.values()].sort((a, b) => (b.crea + b.flujo) - (a.crea + a.flujo) || a.nombre.localeCompare(b.nombre));
}
/** Quienes son de ANIN: los de los ajustes y, si «automatico», quienes crean incidencias (los revisores); menos los excluidos. Pura. */
function gpAninSet(cfg, personas) {
  const s = new Set((cfg.anin || []).map(gpNorm).filter(Boolean));
  if (cfg.aninAuto !== false) for (const p of personas || []) if (p.crea > 0) s.add(gpNorm(p.nombre));
  for (const n of cfg.noAnin || []) s.delete(gpNorm(n));
  return s;
}
const gpPeor = (cs) => cs.reduce((m, c) => (GP_ORDEN_C[c] > GP_ORDEN_C[m] ? c : m), 'n');

/**
 * Los siete semaforos de un proyecto (v1.439: el contractual, uno por contrato), con su evidencia. ctx = { plan, registro, acuerdos, cfg, pcfg, anin, hoy }. Usa dfCurvaCalc,
 * dfDias y dfFechaDe (las de la Curva S del reporte, /js/gestion-comun.js): el mismo SPI(t) que ve el proyecto. Pura.
 */
function gpIndicadores(g, ctx) {
  const cfg = ctx.cfg || gpCfg(null), U = cfg.umbrales, hoy = ctx.hoy || gpHoy(), anin = ctx.anin || new Set();
  const DF = (g && g.DF) || {}, filas = DF.filas || [], revs = DF.revs || [], incid = (g && g.incid) || [], flujos = (g && g.flujos) || [];
  const I = {}, L = {};
  // --- 1. Plazo: Earned Schedule con el plan de la Curva S ---
  const cal = typeof dfCurvaCalc === 'function' ? dfCurvaCalc(filas, revs) : null;
  const pl = (ctx.plan && ctx.plan.plan) || {}, total = Number(pl.total) || 0, fin = /^\d{4}-\d{2}-\d{2}$/.test(pl.fin || '') ? pl.fin : '';
  L.cal = cal; L.plan = total > 0 && fin ? { total, fin } : null; L.hitos = ((ctx.plan && ctx.plan.hitos) || []).filter(h => h && h.c && /^\d{4}-\d{2}-\d{2}$/.test(h.f || ''));
  if (cal) {
    const corte = cal.hoyT - 28; let yCorte = 0;
    for (const p of cal.puntos) if (p.t <= corte) yCorte = p.y;
    L.vel = Math.max(0, (cal.totalAp - yCorte) / 28);   // aprobados por dia (ultimas 4 semanas)
  }
  if (!L.plan) I.plazo = { c: 'n', v: null, txt: 'Sin plan', tip: 'Falta el plan de la Curva S (total de entregables y fecha fin) en el reporte del proyecto: «Estimación de avance».' };
  else if (!cal) I.plazo = { c: 'n', v: null, txt: 'Sin aprobados', tip: 'Aún no hay archivos aprobados con fecha para medir el avance.' };
  else {
    const tFin = typeof dfDias === 'function' ? dfDias(cal.dia0, fin) : gpDias(cal.dia0, fin);
    if (!(tFin > 0)) I.plazo = { c: 'n', v: null, txt: 'Plan inválido', tip: 'La fecha fin del plan es anterior al primer flujo.' };
    else if (cal.totalAp >= total) { L.es = { tFin, es: tFin, spi: 1, ieac: fin, completo: true }; I.plazo = { c: 'v', v: 1, txt: 'Completo', tip: cal.totalAp + ' aprobados de ' + total + ' del plan.' }; }
    else {
      const es = Math.min(tFin, tFin * cal.totalAp / total), spi = cal.hoyT > 0 ? es / cal.hoyT : 0;
      const ieac = spi > 0 && typeof dfFechaDe === 'function' ? dfFechaDe(cal.dia0, tFin / spi) : '';
      L.es = { tFin, es, spi, ieac };
      I.plazo = { c: spi >= U.spiV ? 'v' : spi >= U.spiA ? 'a' : 'r', v: Math.round(spi * 100) / 100, txt: 'SPI ' + spi.toFixed(2),
        tip: 'SPI(t) = ' + spi.toFixed(2) + ' · ' + cal.totalAp + ' de ' + total + ' aprobados · fin estimado ' + (gpFechaCorta(ieac) || '—') + ' (plan ' + gpFechaCorta(fin) + ')' };
    }
  }
  // --- 2. Entregables: rechazo y aprobacion a la primera (las metricas de documentacion) ---
  let r1 = 0, r2 = 0, arch = 0, re = 0;
  for (const r of revs) { if (Number(r.ronda) === 1) r1++; else if (r.ronda === '2+' || Number(r.ronda) >= 2) r2++; arch += Number(r.arch) || 0; re += Number(r.re) || 0; }
  L.met = { r1, r2, arch, re, pct1: r1 + r2 ? Math.round(100 * r1 / (r1 + r2)) : null, pctRe: arch ? Math.round(1000 * re / arch) / 10 : null };
  if (arch < 5) I.entregables = { c: 'n', v: L.met.pctRe, txt: arch ? 'Pocos datos' : 'Sin revisiones', tip: arch + ' archivo(s) revisado(s) en flujos: todavía no alcanza para medir.' };
  else { const p = L.met.pctRe; I.entregables = { c: p <= U.rechV ? 'v' : p <= U.rechA ? 'a' : 'r', v: p, txt: gpNum(p, p < 10 ? 1 : 0) + ' % rechazo',
    tip: re + ' de ' + arch + ' archivos rechazados · aprobación a la primera ' + (L.met.pct1 == null ? '—' : L.met.pct1 + ' %') }; }
  // --- 3. Incidencias (v1.438): las abiertas en manos del contratista por su ANTIGÜEDAD (desde que se crearon hasta la fecha de
  //        los datos; la fecha de vencimiento no se llena ni se sigue), su IMPACTO (del texto) y DÓNDE SE CARGAN (planos o modelos) ---
  const corte = /^\d{4}-\d{2}-\d{2}/.test(String((g && g.hoy) || '')) ? String(g.hoy).slice(0, 10) : hoy;
  const riP = ctx.riP || null, IP = ctx.imp || gpImpactoPrepara(cfg, riP);
  let ub = g && GP_UB_MEMO ? GP_UB_MEMO.get(g) : null;   // (el archivo de cada incidencia, una vez por analisis)
  if (!ub) { ub = incid.length && typeof dfUbicaIncidencias === 'function' ? dfUbicaIncidencias(incid, filas) : null; if (ub && g && GP_UB_MEMO) GP_UB_MEMO.set(g, ub); }
  // v1.462: los ARCHIVOS con rechazo (el archivo rechazado, o en un flujo con archivos rechazados): la evidencia de «Calidad de los entregables»
  const flRe = new Set(revs.filter(r => Number(r.re) > 0).map(r => gpIdFlujo(r.s)).filter(Boolean));
  L.met.archRech = filas.filter(f => gpEsRechazo(f.estado) || flRe.has(gpIdFlujo(f.flujoId))).map(gpClaveArch);
  const porCarga = {}; for (const k of GP_CARGAS) porCarga[k] = 0;
  for (const x of incid) porCarga[gpCargaDe(x, ub && ub.get ? ub.get(x) || null : null, riP).carga]++;
  const abiertas = incid.filter(x => GP_CONTRATISTA.has(x.e)).map(x => gpIncFila(x, corte, IP, ub, riP))
    .sort((a, b) => GP_IMPACTOS.indexOf(a.imp.nivel) - GP_IMPACTOS.indexOf(b.imp.nivel) || (b.edad == null ? -1 : b.edad) - (a.edad == null ? -1 : a.edad));
  const antiguas = abiertas.filter(a => a.edad != null && a.edad > U.incDias);
  L.inc = { corte, dias: U.incDias, abiertas, antiguas, alto: abiertas.filter(a => a.imp.nivel === 'Alto'), altoAnt: antiguas.filter(a => a.imp.nivel === 'Alto'),
    porCarga, cargaTxt: gpCargaResumen(porCarga), total: incid.length, ub, IP, riP, todas: null };
  L.incAbiertas = abiertas.length;
  if (!incid.length) I.incid = { c: 'n', v: null, txt: 'Sin incidencias', tip: 'El análisis no trae incidencias.' };
  else {
    const p = abiertas.length ? Math.round(1000 * antiguas.length / abiertas.length) / 10 : 0, na = L.inc.altoAnt.length;
    let c = p <= U.incAntV ? 'v' : p <= U.incAntA ? 'a' : 'r';
    if (U.incAltoR > 0 && na >= U.incAltoR) c = 'r'; else if (U.incAltoA > 0 && na >= U.incAltoA && c === 'v') c = 'a';
    I.incid = { c, v: p, txt: abiertas.length ? antiguas.length + ' > ' + U.incDias + ' d (' + gpNum(p) + ' %)' + (na ? ' · ' + na + ' alto' : '') : 'Ninguna abierta',
      sub: L.inc.cargaTxt,
      tip: antiguas.length + ' de ' + abiertas.length + ' incidencia(s) en manos del contratista llevan más de ' + U.incDias + ' días abiertas (al ' + gpFechaCorta(corte) + ', fecha de los datos) · ' +
        L.inc.alto.length + ' de alto impacto abierta(s), ' + na + ' con más de ' + U.incDias + ' días' + (L.inc.cargaTxt ? ' · se cargan ' + (/^en /.test(L.inc.cargaTxt) ? '' : 'así: ') + L.inc.cargaTxt : '') };
  }
  // --- 4. Lo que espera de ANIN ---
  L.porVerificar = incid.filter(x => GP_VERIFICA.has(x.e) && (!anin.size || anin.has(gpNorm(x.o))))
    .map(x => Object.assign({}, x, { espera: x.fu ? gpDias(x.fu, hoy) : null })).sort((a, b) => (b.espera || 0) - (a.espera || 0));
  L.verifViejas = L.porVerificar.filter(x => x.espera == null || x.espera > U.verifDias);
  L.flujosAnin = flujos.filter(f => f.e === 'Abierto' && f.a && anin.has(gpNorm(f.a)));
  L.flujosAninVenc = L.flujosAnin.filter(f => f.v === 'Vencidos');
  { const ids = new Set(L.flujosAninVenc.map(f => gpIdFlujo(f.s)).filter(Boolean)); L.flujosAninArch = ids.size ? filas.filter(f => ids.has(gpIdFlujo(f.flujoId))).map(gpClaveArch) : []; }   // v1.462: sus archivos (la evidencia)
  L.flujosContrVenc = flujos.filter(f => f.e === 'Abierto' && f.v === 'Vencidos' && !(f.a && anin.has(gpNorm(f.a))));
  const nAnin = L.flujosAninVenc.length + L.verifViejas.length;
  if (!flujos.length && !incid.length) I.anin = { c: 'n', v: null, txt: 'Sin datos', tip: 'El análisis no trae flujos ni incidencias.' };
  else I.anin = { c: nAnin >= U.aninR ? 'r' : nAnin >= U.aninA ? 'a' : 'v', v: nAnin, txt: nAnin + ' pendiente' + (nAnin === 1 ? '' : 's'),
    tip: L.flujosAninVenc.length + ' revisión(es) vencida(s) con ANIN como próxima acción · ' + L.verifViejas.length + ' incidencia(s) por verificar hace más de ' + U.verifDias + ' días' };
  // --- 5. Plazos contractuales (registro NEC) ---
  L.relojes = (ctx.registro || []).map(r => ({ r, k: gpReloj(r, cfg, ctx.pcfg, hoy) }));
  // v1.439: un semaforo por contrato (ECC con el contratista, PSC con la supervision)
  for (const [k, cto] of [['contractual', 'ECC'], ['contrPsc', 'PSC']]) {
    const rs = L.relojes.filter(x => x.k.contrato === cto), aVenc = rs.filter(x => x.k.responde === 'ANIN' && x.k.estado === 'vencida'), aPron = rs.filter(x => x.k.responde === 'ANIN' && x.k.estado === 'por-vencer');
    if (!rs.length) I[k] = { c: 'n', v: null, txt: 'Sin registros', tip: 'No hay comunicaciones del contrato ' + cto + ' (' + (cto === 'PSC' ? 'con la supervisión' : 'con el contratista') + ') en el registro contractual de este proyecto.' };
    else I[k] = { c: aVenc.length ? 'r' : aPron.length ? 'a' : 'v', v: aVenc.length, txt: aVenc.length ? aVenc.length + ' vencido' + (aVenc.length === 1 ? '' : 's') : aPron.length ? aPron.length + ' por vencer' : 'Al día',
      tip: cto + ' · ' + aVenc.length + ' plazo(s) de ANIN vencido(s) · ' + aPron.length + ' por vencer en ' + U.porVencer + ' días · ' + rs.filter(x => x.k.abierto).length + ' abierto(s) en total' };
  }
  // --- 6. Actividad: la ultima carga ---
  let ult = '';
  for (const f of filas) { const d = String(f.fUlt || f.fPrim || '').slice(0, 10); if (/^\d{4}-\d{2}-\d{2}$/.test(d) && d > ult) ult = d; }
  L.ultCarga = ult;
  L.ultArchivos = filas.filter(f => String(f.fUlt || f.fPrim || '').slice(0, 10) >= gpSuma(ult || hoy, -14)).sort((a, b) => String(b.fUlt || b.fPrim || '').localeCompare(String(a.fUlt || a.fPrim || ''))).slice(0, 12);
  if (!ult) I.actividad = { c: 'n', v: null, txt: 'Sin cargas', tip: 'El análisis no trae archivos con fecha.' };
  else { const d = gpDias(ult, hoy); I.actividad = { c: d > U.actR ? 'r' : d > U.actA ? 'a' : 'v', v: d, txt: d === 0 ? 'Hoy' : 'Hace ' + d + ' d', tip: 'Última carga: ' + gpFechaCorta(ult) + ' (' + d + ' días)' }; }
  return { i: I, g: gpPeor(GP_IND.map(([k]) => I[k].c)), L };
}

/** v1.462: la clave de un archivo (su carpeta y su nombre: no hay dos iguales); la misma que poClaveArch del portal. Pura. */
function gpClaveArch(f) { return String((f && f.ruta) || '') + '\u0001' + String((f && f.nombre) || ''); }
/** v1.460: el numero de un flujo, sin el «#» con que lo guarda el archivo («#183» y 183 son el mismo). Pura. */
function gpIdFlujo(v) { return v == null ? '' : String(v).replace(/^#/, '').trim(); }
/** v1.460: ¿un estado de revision rechazado? (la palabra, o la letra C del codigo A/B/C, como en el reporte). Pura. */
function gpEsRechazo(v) { const t = String(v == null ? '' : v); return /rechaz|reject|no aprob|not approv|devuel/i.test(t) || /^C$/i.test(t.trim()); }
/**
 * v1.460: el analisis de un proyecto acotado a unas carpetas, como lo acota el reporte (__repEstado): los archivos que pasan, las
 * incidencias ubicadas en ellos (dfUbicaIncidencias con todos los archivos) y las revisiones y flujos de sus flujos. Pura.
 */
function gpGCarpetas(g, pred) {
  if (!g || !g.DF || typeof pred !== 'function') return g;
  const DF = g.DF, todas = DF.filas || [], filas = todas.filter(pred), en = new Set(filas), incid = g.incid || [];
  let ub = GP_UB_MEMO ? GP_UB_MEMO.get(g) : null;
  if (!ub) { ub = incid.length && typeof dfUbicaIncidencias === 'function' ? dfUbicaIncidencias(incid, todas) : null; if (ub && GP_UB_MEMO) GP_UB_MEMO.set(g, ub); }
  const ids = new Set(filas.map(x => gpIdFlujo(x.flujoId)).filter(Boolean));
  const g2 = Object.assign({}, g, { DF: Object.assign({}, DF, { filas, revs: (DF.revs || []).filter(r => ids.has(gpIdFlujo(r.s))) }),
    incid: ub && ub.get ? incid.filter(x => { const f = ub.get(x); return !!f && en.has(f); }) : [], flujos: (g.flujos || []).filter(x => ids.has(gpIdFlujo(x.s))) });
  if (ub && GP_UB_MEMO) GP_UB_MEMO.set(g2, ub);   // (cada incidencia sigue en su archivo)
  return g2;
}

/** Los indicadores de todos los proyectos. proyectos = [{ id, nombre, g }]. Pura. */
function gpPortafolio(proyectos, planes, D, hoy, anin, extra) {
  const riP = (extra && extra.riP) || null, imp = (extra && extra.imp) || gpImpactoPrepara(D.cfg, riP);   // v1.438: (las reglas, preparadas una vez)
  return (proyectos || []).map(p => {
    const ind = gpIndicadores(p.g, { plan: (planes || {})[p.id] || null, registro: D.registro.filter(r => r.pid === p.id), cfg: D.cfg, pcfg: D.proys[p.id] || null, anin, hoy, riP, imp });
    return Object.assign({ pid: p.id, nombre: p.nombre || p.id, fecha: String((p.g && p.g.fecha) || '').slice(0, 10), edad: p.g && p.g.fecha ? gpDias(p.g.fecha, hoy) : null }, ind);
  }).sort((a, b) => GP_ORDEN_C[b.g] - GP_ORDEN_C[a.g] || a.nombre.localeCompare(b.nombre));
}

/** El estado de un acuerdo segun su fecha: vencido, por vencer, en plazo, sin fecha o hecho. Pura. */
function gpAcuerdoEstado(a, hoy, U) {
  if (a.estado === 'Hecho') return { e: 'hecho', dias: null };
  if (!a.fecha) return { e: 'sin-fecha', dias: null };
  const d = gpDias(hoy, a.fecha);
  return { e: d < 0 ? 'vencido' : d <= ((U && U.porVencer) || 7) ? 'por-vencer' : 'en-plazo', dias: d };
}

/**
 * «Le toca a ANIN» y «Le toca al contratista (vencido)». Cada elemento: { pid, nombre, tipo, que, quien, desde, vence, dias, estado, c }.
 * Pura.
 */
function gpBandeja(lista, D, hoy) {
  const U = D.cfg.umbrales, anin = [], contr = [], sup = [];   // v1.439: + lo vencido de la supervision (PSC)
  const nom = {}; for (const p of lista) nom[p.pid] = p.nombre;
  for (const p of lista) {
    const L = p.L;
    for (const f of L.flujosAnin) anin.push({ pid: p.pid, nombre: p.nombre, tipo: 'Revisión (flujo)', que: f.n || f.w || '(flujo)', det: f.w || '', quien: f.a, desde: f.f, vence: '', dias: null,
      estado: f.v === 'Vencidos' ? 'Vencido' : f.v === 'Vence hoy' ? 'Vence hoy' : 'A tiempo', c: f.v === 'Vencidos' ? 'r' : f.v === 'Vence hoy' ? 'a' : 'v' });
    for (const x of L.porVerificar) { const vieja = x.espera == null || x.espera > U.verifDias;
      anin.push({ pid: p.pid, nombre: p.nombre, tipo: 'Incidencia por verificar', que: '#' + (x.n || '') + ' ' + (x.ti || ''), det: x.e, quien: x.o, desde: x.fu || x.f, vence: '', dias: x.espera,
        estado: vieja ? 'Espera ' + (x.espera == null ? '?' : x.espera) + ' d' : 'Reciente', c: vieja ? (x.espera > 3 * U.verifDias ? 'r' : 'a') : 'v' }); }
    // v1.438: del contratista, las de ALTO IMPACTO (contractuales con cambio fuerte al diseño) abiertas hace mas de los dias de los ajustes
    for (const a of (L.inc ? L.inc.altoAnt : [])) contr.push({ pid: p.pid, nombre: p.nombre, tipo: 'Incidencia de alto impacto', que: '#' + (a.x.n || '') + ' ' + (a.x.ti || ''), det: a.x.e, quien: a.x.a, desde: a.x.f, vence: '', dias: -a.edad, estado: 'Abierta hace ' + a.edad + ' d', c: 'r' });
    for (const f of L.flujosContrVenc) contr.push({ pid: p.pid, nombre: p.nombre, tipo: 'Revisión vencida (flujo)', que: f.n || f.w || '(flujo)', det: f.w || '', quien: f.a, desde: f.f, vence: '', dias: null, estado: 'Vencido', c: 'r' });
  }
  for (const r of D.registro) {
    const k = gpReloj(r, D.cfg, D.proys[r.pid], hoy);
    if (!k.abierto) continue;
    const it = { pid: r.pid, nombre: nom[r.pid] || r.pid || '(sin proyecto)', tipo: 'Plazo contractual', que: (GP_TIPOS[r.tipo] || GP_TIPOS.otro).nombre + (r.ref ? ' ' + r.ref : '') + (r.asunto ? ' — ' + r.asunto : ''),
      det: k.contrato + ((GP_TIPOS[r.tipo] || {}).clausula ? ' · NEC4 ' + GP_TIPOS[r.tipo].clausula : ''), quien: k.responde, desde: r.fecha, vence: k.vence, dias: k.dias, estado: GP_RELOJ_TXT[k.estado], c: GP_RELOJ_C[k.estado], id: r.id };
    if (k.responde === 'ANIN') anin.push(it); else if (k.responde === 'Contratista' && k.estado === 'vencida') contr.push(it); else if (k.responde === 'Supervisión' && k.estado === 'vencida') sup.push(it);
  }
  for (const a of D.acuerdos) {
    const s = gpAcuerdoEstado(a, hoy, U);
    if (s.e === 'hecho') continue;
    const it = { pid: a.pid, nombre: nom[a.pid] || a.pid || '(sin proyecto)', tipo: 'Acuerdo', que: a.texto, det: a.sala ? 'Sala ' + a.sala : '', quien: a.responsable, desde: a.fechaSala || '', vence: a.fecha, dias: s.dias,
      estado: { vencido: 'Vencido', 'por-vencer': 'Por vencer', 'en-plazo': 'En plazo', 'sin-fecha': 'Sin fecha' }[s.e], c: { vencido: 'r', 'por-vencer': 'a', 'en-plazo': 'v', 'sin-fecha': 'n' }[s.e], id: a.id };
    if (a.lado === 'ANIN') anin.push(it); else if (a.lado === 'Contratista' && s.e === 'vencido') contr.push(it); else if (a.lado === 'Supervisión' && s.e === 'vencido') sup.push(it);
  }
  const ord = (a, b) => GP_ORDEN_C[b.c] - GP_ORDEN_C[a.c] || ((a.dias == null ? 1e9 : a.dias) - (b.dias == null ? 1e9 : b.dias)) || String(a.nombre).localeCompare(String(b.nombre));
  return { anin: anin.sort(ord), contr: contr.sort(ord), sup: sup.sort(ord) };
}

/**
 * Las alertas que propone el visor (el equipo decide): avance atrasado, rechazo alto, revisiones de ANIN vencidas, incidencias vencidas,
 * sin entregas, plazos contractuales de ANIN vencidos y hitos en riesgo. Cada una con su clave (proyecto|regla), su nivel y el estado
 * que el equipo le dio (registrada / descartada hasta una fecha). Pura.
 */
function gpAlertas(lista, D, hoy) {
  const U = D.cfg.umbrales, out = [];
  const pon = (p, regla, nivel, titulo, texto, extra) => out.push(Object.assign({ key: p.pid + '|' + regla, pid: p.pid, nombre: p.nombre, regla, nivel, titulo, texto, accion: 'alerta' }, extra || {}));
  for (const p of lista) {
    const I = p.i, L = p.L;
    if (L.es && !L.es.completo && L.es.spi < 0.9) pon(p, 'spi', L.es.spi < U.spiA ? 'r' : 'a', 'Avance de entregables atrasado',
      'SPI(t) ' + L.es.spi.toFixed(2) + ' (Earned Schedule): ' + L.cal.totalAp + ' de ' + L.plan.total + ' entregables aprobados. Al ritmo actual terminaría el ' + (gpFechaCorta(L.es.ieac) || '—') + '; el plan termina el ' + gpFechaCorta(L.plan.fin) + '. Podría atrasar la terminación.');
    if (L.met.arch >= 5 && L.met.pctRe >= 30) pon(p, 'rechazo', L.met.pctRe >= 45 ? 'r' : 'a', 'Calidad de los entregables',
      gpNum(L.met.pctRe) + ' % de los archivos revisados fueron rechazados (' + L.met.re + ' de ' + L.met.arch + '); aprobación a la primera ' + (L.met.pct1 == null ? '—' : L.met.pct1 + ' %') + '. Más rondas de revisión pueden atrasar el expediente.', { archK: L.met.archRech || [] });
    if (L.flujosAninVenc.length >= 5) pon(p, 'aninRev', L.flujosAninVenc.length >= 10 ? 'r' : 'a', 'ANIN tiene revisiones vencidas',
      L.flujosAninVenc.length + ' revisiones vencidas con ANIN como próxima acción. Si el contrato fija plazo de respuesta, no responder a tiempo puede ser un evento compensable (NEC4 60.1(6)).', { accion: 'nada', archK: L.flujosAninArch || [] });
    // v1.438: por su antigüedad (la fecha de vencimiento no se sigue) y las de alto impacto
    const Li = L.inc;
    if (Li && Li.abiertas.length >= 5 && Li.antiguas.length >= 3) { const pc = 100 * Li.antiguas.length / Li.abiertas.length;
      if (pc > U.incAntV) pon(p, 'incAnt', pc > U.incAntA ? 'r' : 'a', 'Incidencias del contratista sin levantar',
        Li.antiguas.length + ' incidencias en manos del contratista llevan más de ' + Li.dias + ' días abiertas (' + Math.round(pc) + ' % de las ' + Li.abiertas.length + ', al ' + gpFechaCorta(Li.corte) + '). Más rondas sin levantar pueden atrasar el expediente.', { incN: Li.antiguas.map(a => a.x.n) }); }
    if (Li && Li.altoAnt.length && Li.altoAnt.length >= Math.max(1, U.incAltoA)) pon(p, 'incAlto', U.incAltoR > 0 && Li.altoAnt.length >= U.incAltoR ? 'r' : 'a', 'Incidencias de alto impacto abiertas',
      Li.altoAnt.length + ' incidencia(s) contractuales con cambios fuertes al diseño llevan más de ' + Li.dias + ' días abiertas (' + Li.altoAnt.slice(0, 4).map(a => '#' + (a.x.n || '?')).join(', ') + (Li.altoAnt.length > 4 ? '…' : '') +
      '). Un cambio de diseño contractual sin resolver puede afectar el plazo o el costo.', { incN: Li.altoAnt.map(a => a.x.n) });
    if (L.ultCarga && gpDias(L.ultCarga, hoy) >= U.actA) pon(p, 'sinEntregas', gpDias(L.ultCarga, hoy) > U.actR ? 'r' : 'a', 'Sin entregas recientes',
      'No se ha cargado ningún archivo en ' + gpDias(L.ultCarga, hoy) + ' días (última carga: ' + gpFechaCorta(L.ultCarga) + ').');
    for (const x of L.relojes) if (x.k.responde === 'ANIN' && x.k.estado === 'vencida') pon(p, 'nec:' + x.r.id, 'r', 'Plazo contractual de ANIN vencido (' + x.k.contrato + ')',
      (GP_TIPOS[x.r.tipo] || GP_TIPOS.otro).nombre + (x.r.ref ? ' ' + x.r.ref : '') + ' venció el ' + gpFechaCorta(x.k.vence) + ' (hace ' + (-x.k.dias) + ' días). Según el caso, ' + (x.k.contrato === 'PSC' ? 'la supervisión' : 'el contratista') + ' puede avisar y la falta de respuesta puede quedar como aceptación (NEC4 61.4, 62.6, 31.3).', { accion: 'registro', registro: x.r.id, ev: x.k.contrato === 'PSC' ? 'contrPsc' : 'contractual' });
    if (L.cal && L.plan && L.hitos.length && typeof dfPlanCurva === 'function' && typeof dfCurvaY === 'function') {
      const fit = dfPlanCurva(L.cal, L.plan.total, L.plan.fin);
      for (const h of L.hitos) {
        const dd = gpDias(hoy, h.f); if (!fit || dd == null || dd < 0 || dd > 30) continue;
        const t = gpDias(L.cal.dia0, h.f), exige = Math.round(dfCurvaY(fit, t)), llega = Math.round(L.cal.totalAp + (L.vel || 0) * dd);
        if (exige > 0 && llega < 0.9 * exige) pon(p, 'hito:' + h.c, llega < 0.75 * exige ? 'r' : 'a', 'Hito en riesgo: ' + h.c,
          'El hito ' + h.c + ' (' + gpFechaCorta(h.f) + ', en ' + dd + ' días) exige unos ' + exige + ' entregables aprobados según el plan; al ritmo de las últimas 4 semanas habría unos ' + llega + '.');
      }
    }
  }
  for (const a of out) gpAlertaEstado(a, D, hoy);
  return out.sort(gpAlertaOrden);
}
/** Lo que el equipo hizo con una alerta (por su clave): nueva, registrada o descartada hasta una fecha. */
function gpAlertaEstado(a, D, hoy) {
  const s = D.alertas[a.key];
  a.estado = !s ? 'nueva' : s.estado === 'registrada' ? 'registrada' : (s.estado === 'descartada' && (!s.hasta || s.hasta >= hoy) ? 'descartada' : 'nueva');
  a.guardada = s || null;
  return a;
}
const gpAlertaOrden = (x, y) => GP_ORDEN_C[y.nivel] - GP_ORDEN_C[x.nivel] || x.nombre.localeCompare(y.nombre);
/** v1.460: las alertas que siguen a las carpetas elegidas (las del avance y los hitos son del plan del proyecto; las contractuales, del registro). */
const GP_AL_CARP = new Set(['rechazo', 'incAnt', 'incAlto', 'incVenc', 'aninRev', 'sinEntregas']);
/**
 * v1.460: las alertas de un proyecto con sus carpetas elegidas: las que siguen a las carpetas, calculadas con el analisis acotado
 * (gpGCarpetas) y con su propia clave (lo que el equipo haga con ellas no toca a las de todo el proyecto); las demas, las de todo
 * el proyecto, marcadas. Pura (sin la memoria). cs = { pred, etiqueta, clave }.
 */
function gpAlertasCarpetas(C, pr, cs, planes) {
  const g2 = gpGCarpetas(pr.g, cs.pred);
  const lista = gpPortafolio([{ id: pr.id, nombre: pr.nombre, g: g2 }], planes, C.D, C.hoy, C.anin, { riP: C.riP, imp: C.imp });
  const suyas = gpAlertas(lista, C.D, C.hoy).filter(a => GP_AL_CARP.has(a.regla)).map(a => gpAlertaEstado(Object.assign(a, {
    key: a.key + '@c' + cs.clave, texto: a.texto + ' Carpetas: ' + cs.etiqueta + '.', carp: cs.etiqueta }), C.D, C.hoy));
  const todo = C.A.filter(a => a.pid === pr.id && !GP_AL_CARP.has(a.regla)).map(a => Object.assign({}, a, { todo: true }));
  return suyas.concat(todo).sort(gpAlertaOrden);
}

/** La foto de la semana: el semaforo global y los indicadores de cada proyecto. Pura. */
function gpFoto(lista, hoy) {
  const proyectos = {};
  for (const p of lista) { const i = {}; for (const [k] of GP_IND) i[k] = { c: p.i[k].c, v: p.i[k].v == null ? null : p.i[k].v }; proyectos[p.pid] = { g: p.g, n: p.nombre, i }; }
  return { semana: gpSemana(hoy), fecha: hoy, proyectos };
}
/** La foto anterior a esta semana que tenga el proyecto (para la flecha de tendencia). Pura. */
function gpFotoAnterior(fotos, pid, semana) {
  for (let i = (fotos || []).length - 1; i >= 0; i--) { const f = fotos[i]; if (f.semana < semana && f.proyectos && f.proyectos[pid]) return f; }
  return null;
}
/** La flecha de un indicador frente a la foto anterior: mejor, peor o igual (por el color y, a igual color, por el valor). Pura. */
function gpTendencia(actual, previo, k) {
  if (!previo) return '';
  const a = GP_ORDEN_C[actual.c], b = GP_ORDEN_C[previo.c];
  if (actual.c !== 'n' && previo.c !== 'n' && a !== b) return a < b ? 'mejor' : 'peor';
  if (actual.v == null || previo.v == null || actual.v === previo.v) return 'igual';
  const masEsMejor = k === 'plazo';
  return (actual.v > previo.v) === masEsMejor ? 'mejor' : 'peor';
}

/* ---- Importar del Excel de Aconex (o de un CSV) ---- */
const GP_COLS = {
  ref: /^(mail ?no\.?|n[ºo°.]* ?(de )?correo|n[uú]mero( de correo)?|referencia|ref\.?|document ?no\.?|n[ºo°]\.?)$|mail ?number|n[uú]m(ero)? de (correo|documento)/i,
  asunto: /^(subject|asunto|t[ií]tulo|title)$/i,
  tipo: /^(type|tipo|mail type|tipo de correo|correspondence type|tipo de correspondencia|tipo de comunicaci[oó]n)$/i,   // v1.454: + el reporte de Obras
  paraOrg: /^(to org(anization)?|para organizaci[oó]n|organizaci[oó]n (del |de los )?destinatari[oa]s?)$/i,   // v1.445: a quien va (el formato del document control)
  para: /^(to|para|destinatarios?|recipients?|to users?)$/i,
  de: /^(from|de|remitente|enviado por|from user|sender)$/i,
  org: /from org|organizaci[oó]n( del remitente| remitente)?$|^organization$|^empresa$|from company/i,
  fecha: /^(sent|sent date|date sent|enviado|fecha( de env[ií]o)?|fecha enviado|date|fecha y\s*hora)$/i,
  vence: /response due|due date|respuesta requerida|fecha (l[ií]mite|de respuesta)|vence|vencimiento|^respond by$/i,
  respondido: /^(responded|respondido|fecha respondido|response date|replied|closed( date)?|cerrado)$/i,
  estado: /^(status|estado|estatus)$/i,   // v1.436: + «Estatus» (Aconex en español)
  conocimiento: /conocimiento|aware/i,
  ctoEcc: /^\(ecc\)\s*contra(to|ct)$|^contra(to|ct)\s*ecc$/i,   // v1.436: «(ECC) Contrato» y «(PSC) Contrato» (Aconex de ANIN): de que contrato es cada correo; v1.454: + «Contrato ECC» (Obras)
  ctoPsc: /^\(psc\)\s*contra(to|ct)$|^contra(to|ct)\s*psc$/i,
  contrato: /^(contrato|contract)$/i,
};
const GP_COLS_FECHA = new Set(['fecha', 'vence', 'respondido', 'conocimiento']);
/**
 * Que columna es cada dato, por su titulo. Devuelve { campo: indice } (-1 si no esta). Con unas filas de muestra, entre dos columnas
 * de fecha que calcen (p. ej. «Respuesta requerida» con Si/No y otra con la fecha), elige la que de verdad trae fechas (v1.436). Pura.
 */
function gpDetectaColumnas(cab, muestra) {
  const out = {}, usadas = new Set();
  const fechas = (i) => (muestra || []).reduce((n, f) => n + (f && gpFechaDe(f[i]) ? 1 : 0), 0);
  for (const [k, re] of Object.entries(GP_COLS)) {
    out[k] = -1;
    const cand = [];
    for (let i = 0; i < (cab || []).length; i++) { const t = String(cab[i] == null ? '' : cab[i]).trim(); if (!usadas.has(i) && t && re.test(t)) cand.push(i); }
    if (!cand.length) continue;
    let mejor = cand[0];
    if (GP_COLS_FECHA.has(k) && muestra && muestra.length && cand.length > 1) { let max = fechas(mejor); for (const i of cand.slice(1)) { const n = fechas(i); if (n > max) { max = n; mejor = i; } } }
    out[k] = mejor; usadas.add(mejor);
  }
  return out;
}
const GP_MESES = { ene: 1, jan: 1, feb: 2, mar: 3, abr: 4, apr: 4, may: 5, jun: 6, jul: 7, ago: 8, aug: 8, sep: 9, set: 9, oct: 10, nov: 11, dic: 12, dec: 12 };
/** Una fecha de Excel o de texto (AAAA-MM-DD, DD/MM/AAAA, 05-Nov-2026, numero de serie o Date) a AAAA-MM-DD. Pura. */
function gpFechaDe(v) {
  if (v == null || v === '') return '';
  if (v instanceof Date) return isNaN(v) ? '' : new Date(v.getTime() - v.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  if (typeof v === 'number' && isFinite(v) && v > 20000 && v < 80000) return new Date(Math.round((v - 25569) * 86400000)).toISOString().slice(0, 10);
  const s = String(v).trim();
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s);
  if (m) return m[1] + '-' + m[2].padStart(2, '0') + '-' + m[3].padStart(2, '0');
  m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/.exec(s);
  if (m) { const y = m[3].length === 2 ? '20' + m[3] : m[3]; return y + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0'); }
  m = /^(\d{1,2})[\s/.-]+([a-záéíóú]{3})[a-záéíóú]*\.?[\s/.-]+(\d{2,4})/i.exec(s);
  if (m && GP_MESES[gpNorm(m[2]).slice(0, 3)]) { const y = m[3].length === 2 ? '20' + m[3] : m[3]; return y + '-' + String(GP_MESES[gpNorm(m[2]).slice(0, 3)]).padStart(2, '0') + '-' + m[1].padStart(2, '0'); }
  return '';
}
/** El tipo del registro por el tipo de correo de Aconex y el asunto. Pura. */
function gpTipoDeTexto(tipo, asunto, conVence) {
  const t = gpNorm(tipo), a = gpNorm(asunto), ta = t + ' ' + a;
  if (/alerta temprana|early warning|aviso temprano/.test(ta)) return 'alerta';
  const ec = /evento(s)? compensable|compensation event/.test(ta);
  if (/cotizaci|quotation/.test(ta)) return /instru|solicit|request|presentar/.test(ta) && !/presentad|submitted|submission|remit/.test(ta) ? 'cotSol' : 'cot';
  if (ec) return 'ec';
  if (/programa|programme|cronograma/.test(t)) return 'prog';
  return conVence ? 'com' : 'otro';
}
/*
 * v1.436 — LOS TIPOS DE CORREO DEL ACONEX DE ANIN (Erick, 03/11/2026: "esos son los tipos que tiene Aconex, en funcion a ello actualiza el
 * apartado que reconoce el archivo excel, de lo contrario hare demasiadas configuraciones manuales"). Los 33 contractuales, (ECC) y (PSC),
 * y los 5 que no lo son. Cada uno dice que es en el registro (y si se marca solo), o que comunicacion cierra si es una respuesta.
 * Lo que no esta en la lista se reconoce como antes, por las palabras del tipo y del asunto.
 */
const GP_ACONEX_NO_CONTRACTUAL = new Set(['comunicacion interna', 'respuesta a transmision', 'retroalimentacion', 'transmision', 'transmision de flujo de trabajo']);
/** El nombre de un tipo de Aconex sin «(ECC)»/«(PSC)», sin tildes y en minusculas. Pura. */
function gpTipoAconexNorm(t) { return gpNorm(String(t || '').replace(/^\s*\((ecc|psc)\)\s*/i, '')).replace(/[.:]+$/, ''); }
/**
 * Que es en el registro un correo de Aconex por su tipo (y su asunto, cuando el tipo es general):
 * { tipo, marca (se marca solo para agregar), respuesta (cierra otra comunicacion), cierra: [tipos que cierra], contractual, conocido }.
 * de = 'ANIN' | 'Contratista' (quien lo envia). Pura.
 */
function gpTipoAconex(tipoAconex, asunto, de, conVence) {
  const n = gpTipoAconexNorm(tipoAconex), contrato = /^\s*\((ecc|psc)\)/i.test(String(tipoAconex || ''));
  const r = (tipo, marca, extra) => Object.assign({ tipo, marca: !!marca, respuesta: false, cierra: null, contractual: true, conocido: true }, extra || {});
  if (!n) return r(gpTipoDeTexto('', asunto, conVence), false, { conocido: false, marca: gpTipoDeTexto('', asunto, conVence) !== 'otro' });
  if (GP_ACONEX_NO_CONTRACTUAL.has(n)) return r('otro', false, { contractual: false });
  // las respuestas: no abren un plazo, cierran el de su comunicacion
  if (/^respuesta a /.test(n)) {
    if (/cotizacion/.test(n)) return r('otro', false, { respuesta: true, cierra: ['cot'] });
    if (/alerta temprana/.test(n)) return r('otro', false, { respuesta: true, cierra: ['alerta'] });
    if (/eventos? compensables?/.test(n)) return r('otro', false, { respuesta: true, cierra: ['ec'] });
    if (/solicitud de extension/.test(n)) return r('otro', false, { respuesta: true, cierra: ['ext'] });
    if (/solicitud de pago/.test(n)) return r('otro', false, { respuesta: true, cierra: ['pago'] });
  }
  if (/^certificado de pago/.test(n)) return r('otro', false, { respuesta: true, cierra: ['pago'] });
  if (/^evaluacion del gerente/.test(n)) return r('otro', false, { respuesta: true, cierra: ['cot', 'ec'] });
  if (/^notificacion del resultado de la prueba/.test(n)) return r('otro', !!conVence);
  // las que abren un plazo (o se registran)
  if (/^notificacion(es)? de alerta temprana/.test(n)) return r('alerta', true);
  if (/^notificacion(es)? de eventos? compensables?/.test(n)) return de === 'ANIN' ? r('cotSol', true) : r('ec', true);   // (si la notifica el Gerente, instruye cotizar: 61.1)
  if (/^cotizacion para un evento compensable/.test(n)) return r('cot', true, { cierra: ['cotSol'] });   // (abre el plazo de ANIN y cierra el del contratista: la instruccion de cotizar)
  if (/^solicitud de extension/.test(n)) return r('ext', true);
  if (/^solicitud de pago/.test(n)) return r('pago', true);
  if (/^notificacion de defecto/.test(n)) return r('defecto', true);
  if (/^notificacion de prueba o inspeccion/.test(n)) return r('otro', !!conVence);
  if (/^instruccion del/.test(n)) return /cotizaci/.test(gpNorm(asunto)) ? r('cotSol', true) : r('instr', false);
  if (/^comunicacion del/.test(n)) return conVence ? r('com', true) : r('otro', false);   // v1.437: sin adivinar «programa» ni «alerta» por el asunto (en el Aconex de La Caleta salian falsos: «Programa Medico Arquitectonico», «Re: Notificacion de alerta temprana»)
  const t = gpTipoDeTexto(tipoAconex, asunto, conVence);   // (un tipo que no es de la lista)
  return r(t, t !== 'otro', { conocido: false, contractual: contrato || t !== 'otro' });
}
/** El asunto sin «RE:», «RV:», «Rpta:», «Respuesta a…» al inicio, sin tildes ni signos (para emparejar una respuesta con su comunicacion). Pura. */
function gpAsuntoBase(s) {
  let t = gpNorm(s);
  for (let i = 0; i < 6; i++) { const u = t.replace(/^(re|rv|fw|fwd|rpta|rspta|resp|respuesta|reenvio)\s*[:.\-]\s*/, '').replace(/^respuesta (a la |de la |al |a )/, ''); if (u === t) break; t = u; }
  return t.replace(/[^a-z0-9ñ]+/g, ' ').trim();
}
const GP_PALABRAS_VACIAS = new Set(['de', 'del', 'la', 'el', 'los', 'las', 'y', 'a', 'al', 'en', 'por', 'para', 'con', 'que', 'se', 'su', 'n', 'no', 'nro', 'num']);
function gpPalabras(s) { return new Set(gpAsuntoBase(s).split(' ').filter(w => w && !GP_PALABRAS_VACIAS.has(w) && (w.length >= 3 || /\d/.test(w)))); }
/** El estado de un destinatario en Aconex, en una sola forma: Pendiente, Vencido, Respondido, Cerrado o N/A ('' si no viene). Pura. */
function gpEstadoAconex(v) {
  const t = gpNorm(v);
  if (!t) return '';
  if (/^(pendiente|open|abierto|pending|awaiting)/.test(t)) return 'Pendiente';
  if (/^(vencid|overdue|late|atrasad)/.test(t)) return 'Vencido';
  if (/^(respondid|responded|replied|answered|contestad)/.test(t)) return 'Respondido';
  if (/^(cerrad|closed)/.test(t)) return 'Cerrado';
  if (/^(n\/a|na|no aplica|n\.a\.?)$/.test(t)) return 'N/A';
  return '';
}
/** El estado de un correo con varios destinatarios: si alguno esta vencido o pendiente, sigue abierto; si no, respondido o cerrado. Pura. */
function gpEstadoCorreo(estados) {
  const e = new Set((estados || []).map(gpEstadoAconex).filter(Boolean));
  for (const k of ['Vencido', 'Pendiente', 'Respondido', 'Cerrado', 'N/A']) if (e.has(k)) return k;
  return '';
}
const GP_TIPOS_COM = new Set(['com', 'otro', 'instr', 'defecto', 'prog']);
/**
 * v1.437 — LA RESPUESTA DE CADA COMUNICACION, POR SU HILO (el Aconex de ANIN responde con «Re: <el mismo asunto>», a veces con una
 * «Respuesta a…» y muchas con una «Comunicacion del Gerente / del Contratista»). La respuesta de una comunicacion es el primer correo
 * posterior DEL OTRO LADO, del mismo proyecto, que:
 *   - es de un tipo que la responde (la respuesta a una alerta, a un evento compensable, a una extension o a una cotizacion; el
 *     certificado de pago; la cotizacion a la instruccion de cotizar; o, para una comunicacion, cualquier comunicacion o respuesta),
 *     y nunca una solicitud de extension (pide mas tiempo, no responde);
 *   - nombra su numero en el asunto, o tiene el mismo asunto sin «RE:» (o, para los tipos de respuesta, uno casi igual).
 * originales = [{ r, deRegistro }]; correos = todos los candidatos del archivo. Devuelve Map(original -> { resp, por }). Pura.
 */
function gpEmparejaHilos(originales, correos) {
  const info = new Map(), porBase = new Map(), frec = new Map();
  const de = (x) => x.de || '';
  for (const m of correos) {
    const b = gpAsuntoBase(m.asunto), w = gpPalabras(m.asunto);
    info.set(m, { b, n: gpNorm(m.asunto), w });
    for (const x of w) frec.set(x, (frec.get(x) || 0) + 1);
    const k = m.pid + '|' + b; if (!porBase.has(k)) porBase.set(k, []); porBase.get(k).push(m);
  }
  const comun = new Set([...frec].filter(([, n]) => n > Math.max(4, correos.length * 0.25)).map(([x]) => x));   // («DEO», «HOSPITAL», «CALETA»: estan en todos)
  const responde = (o, m) => {
    if (m === o || !m.pid || m.pid !== o.pid || !de(m) || de(m) === de(o) || m.clase === 'ext') return false;
    if (o.contrato && m.contrato && o.contrato !== m.contrato) return false;   // v1.439: la respuesta, del mismo contrato (ECC o PSC)
    if (o.fecha && m.fecha && m.fecha < o.fecha) return false;
    if (m.cierra && m.cierra.includes(o.tipo)) return true;
    return GP_TIPOS_COM.has(o.tipo) && (m.clase === 'com' || m.clase === 'resp');
  };
  const out = new Map();
  for (const og of originales) {
    const o = og.r, ob = gpAsuntoBase(o.asunto), on = gpNorm(o.ref || '');
    let mejor = null, pts = 0, por = '';
    const prueba = (m, p, q) => { if (p > pts || (p === pts && p > 0 && String(m.fecha || '') < String(mejor.fecha || ''))) { mejor = m; pts = p; por = q; } };
    if (on.length >= 5) for (const m of correos) { if (responde(o, m) && info.get(m).n.includes(on)) prueba(m, 100, 'nombra su número'); }
    if (ob.length >= 8) for (const m of (porBase.get(o.pid + '|' + ob) || [])) { if (responde(o, m)) prueba(m, 90, 'mismo asunto (Re:)'); }
    if (!mejor && !GP_TIPOS_COM.has(o.tipo)) {
      const ow = new Set([...gpPalabras(o.asunto)].filter(x => !comun.has(x)));
      if (ow.size >= 3) for (const m of correos) {
        if (!(m.cierra && m.cierra.includes(o.tipo)) || !responde(o, m)) continue;
        const mw = [...info.get(m).w].filter(x => !comun.has(x)); let c = 0; for (const x of mw) if (ow.has(x)) c++;
        const jj = c / (ow.size + mw.length - c);
        if (jj >= 0.6 && c >= 3) prueba(m, Math.round(80 * jj), 'asunto casi igual');
      }
    }
    if (mejor) out.set(og, { resp: mejor, por });
  }
  return out;
}
/** Compatibilidad (v1.436): empareja cada respuesta con su comunicacion. Usa el mismo criterio de hilos. Pura. */
function gpEmparejaRespuestas(respuestas, abiertas) {
  const correos = respuestas.concat(abiertas.filter(o => !o.deRegistro).map(o => o.r)).map(m => Object.assign(m, { clase: m.clase || (m.respuesta ? 'resp' : 'com') }));
  const pares = gpEmparejaHilos(abiertas, correos);
  return respuestas.map(resp => { for (const [og, v] of pares) if (v.resp === resp) return { resp, orig: og, por: v.por }; return { resp, orig: null, por: '' }; });
}
/** El proyecto del portal de un contrato de Aconex: el que ya se le asigno, o el de nombre mas parecido (todas sus palabras). Pura. */
function gpProyectoDeContrato(contrato, lista, D) {
  const c = gpNorm(contrato); if (!c) return '';
  for (const [pid, pc] of Object.entries((D && D.proys) || {})) if ((pc.aconex || []).some(x => gpNorm(x) === c)) return pid;
  const pal = (s) => gpNorm(s).replace(/^\d+[-\s]*/, '').split(/[^a-z0-9ñ]+/).filter(w => w.length >= 4 && !/^(proyecto|proyectos|servicios|profesionales|consultor|contratista|principal|supervision|lineales|region)$/.test(w));
  const pc = new Set(gpNorm(contrato).split(/[^a-z0-9ñ]+/));
  let mejor = '', max = 0, empate = false;
  for (const p of lista || []) {
    const w = pal(p.nombre); if (!w.length) continue;
    const s = w.filter(x => pc.has(x)).length / w.length;
    if (s > max) { max = s; mejor = p.pid; empate = false; } else if (s === max && s > 0) empate = true;
  }
  return max >= 0.6 && !empate ? mejor : '';
}
/** ANIN o el contratista, por la organizacion (o el nombre) del remitente. Pura. */
function gpLadoDe(org, nombre, anin) {
  const o = gpNorm(org);
  if (/\banin\b|autoridad nacional de infraestructura/.test(o)) return 'ANIN';
  if (!o && anin && anin.has(gpNorm(nombre))) return 'ANIN';
  return 'Contratista';
}
/**
 * Las filas leidas (de Excel o de Aconex: { ref, asunto, tipo, de, org, fecha, vence, respondido, estado, id }) como candidatos del
 * registro, marcando las repetidas (mismo proyecto y numero, o el mismo correo de Aconex). Pura.
 */
function gpCandidatos(filas, pid, D, anin, origen) {
  return gpLoteUnico(gpCandidatosCrudos(filas, pid, D, anin, origen), filas);
}
/**
 * v1.450 — LAS REPETIDAS DENTRO DE LO QUE SE IMPORTA (la carpeta de un proyecto con los reportes semanales del document control: cada
 * reporte vuelve a traer las que siguen abiertas, y un Excel a veces repite la fila; sin juntarlas, el registro quedaba cinco veces mas grande). Queda una por
 * proyecto y numero (o por correo de Aconex): la del reporte mas reciente (su fecha, por el nombre del Excel; a igual fecha, la que se leyo
 * despues), que trae el estado de ahora; se marca si en algun reporte se marcaba (si estuvo abierta). Las demas quedan «repetidas en estos
 * Excel» (sin marcar, no se agregan). Si es nueva, se agrega
 * con la carga del primer Excel donde aparecio («primero»): quitar un reporte posterior no la borra. Pura (modifica la lista dada).
 */
function gpLoteUnico(cands, filas) {
  const grupos = new Map();
  cands.forEach((x, i) => {
    if (!x.entra) return;
    const k = x.ref ? x.pid + '|' + gpNorm(x.ref) : x.aconexId ? 'id|' + x.aconexId : '';
    if (!k) return;
    const r = String(((filas || [])[i] || {}).reporte || ''), g = grupos.get(k);
    if (!g) { grupos.set(k, { l: [i], mej: i, mejR: r, pri: i, priR: r }); return; }
    g.l.push(i);
    if (r >= g.mejR) { g.mej = i; g.mejR = r; }
    if (r < g.priR) { g.pri = i; g.priR = r; }
  });
  for (const g of grupos.values()) {
    if (g.l.length < 2) continue;
    const m = cands[g.mej], p = cands[g.pri], algunaSel = g.l.some(i => cands[i].sel);
    for (const i of g.l) if (i !== g.mej) Object.assign(cands[i], { dup: true, lote: true, sel: false, reg: null });
    if (algunaSel && !m.dup && m.pid) m.sel = true;   // (si en algun reporte estuvo abierta, entra, con el estado del mas reciente)
    if (g.pri !== g.mej && (p.archivoId || p.archivo) !== (m.archivoId || m.archivo)) m.primero = { archivo: p.archivo, archivoId: p.archivoId };
  }
  return cands;
}
function gpCandidatosCrudos(filas, pid, D, anin, origen) {
  const pidDe = typeof pid === 'function' ? pid : () => pid;   // v1.436: cada fila puede ser de otro proyecto (por su contrato de Aconex)
  const REG = D.registroTodo || D.registro;   // (v1.451: tambien las excluidas: no se vuelven a agregar)
  const ya = new Map(); for (const r of REG) if (r.ref) ya.set(r.pid + '|' + gpNorm(r.ref), r);
  const yaId = new Map(); for (const r of REG) if (r.aconexId) yaId.set(r.aconexId, r);
  const NEC = new Set(['alerta', 'ec', 'cotSol', 'cot', 'pago', 'ext', 'defecto', 'prog']);
  return (filas || []).map(f => {
    const p = pidDe(f) || '', vence = gpFechaDe(f.vence), k0 = gpLadoDe(f.org, f.de, anin);
    const cto = f.tipoCto || gpContratoDeTipo(f.tipo) || ((D.proys[p] || {}).contrato === 'PSC' ? 'PSC' : 'ECC'), parte = gpParte(cto);   // v1.439
    const de = k0 === 'ANIN' ? 'ANIN' : parte, k = gpTipoAconex(f.tipo, f.asunto, k0, !!vence);
    const cto2 = cto === 'ECC' && f.ctoPscN ? 'PSC' : cto === 'PSC' && f.ctoEccN ? 'ECC' : '';   // v1.455: tambien va en el otro contrato (la del contratista que tambien es de la supervision)
    // v1.437: el estado del correo en Aconex (de sus destinatarios) dice si pide respuesta y si ya se respondio
    const ea = f.estadoAconex != null ? f.estadoAconex : gpEstadoAconex(f.estado), conEstado = !!ea, abierto = ea === 'Pendiente' || ea === 'Vencido';
    const pide = conEstado ? ea !== 'N/A' : !!vence;
    let tipo = k.tipo, entra = !k.respuesta, marca = k.marca;
    if (!k.contractual) { tipo = 'otro'; marca = false; }
    else if (k.respuesta) { if (abierto) { tipo = 'com'; entra = true; marca = true; } }   // (una respuesta que a su vez espera respuesta: tambien es un plazo)
    else if (NEC.has(tipo)) marca = true;
    else if (pide) { tipo = 'com'; marca = conEstado ? abierto : true; }
    else marca = false;
    const reg = k.respuesta && !entra ? null : (f.ref && ya.get(p + '|' + gpNorm(f.ref))) || (f.id && yaId.get(String(f.id))) || null;
    const dup = k.respuesta && !entra ? !!(f.ref && REG.some(r => r.pid === p && String(r.notas || '').indexOf('Respondida con ' + String(f.ref).slice(0, 80)) >= 0)) : !!reg;
    // v1.445: en lo que no es contractual (la retroalimentacion: en el reporte del document control va de ANIN a ANIN) quien responde lo dice
    // «Para organización», si es de un solo lado; lo contractual va siempre de un lado al otro: responde el otro lado del que envia, como siempre
    const orgsPara = String(f.paraOrg || '').split(';').map(x => x.trim()).filter(Boolean), ladosPara = new Set(orgsPara.map(x => gpLadoDe(x, '', null)));
    const resp = (GP_TIPOS[tipo] || GP_TIPOS.otro).responde === '' ? '' : !k.contractual && ladosPara.size === 1 ? ([...ladosPara][0] === 'ANIN' ? 'ANIN' : parte) : (de === 'ANIN' ? parte : 'ANIN');
    return { sel: !dup && marca && entra && !!p, dup, reg, pid: p, tipo, ref: String(f.ref || '').slice(0, 80), asunto: String(f.asunto || '').slice(0, 400), de, contrato: cto,
      responde: tipo === 'alerta' || tipo === 'instr' ? '' : resp, fecha: gpFechaDe(f.fecha), vence, respondido: gpFechaDe(f.respondido), conocimiento: gpFechaDe(f.conocimiento),
      aconexTipo: String(f.tipo || '').slice(0, 80), aconexId: String(f.id || '').slice(0, 40), origen: origen || 'excel', remitente: [f.de, f.org].filter(Boolean).join(' · '),
      ctoNombre: String((cto === 'PSC' ? f.ctoPscN : f.ctoEccN) || f.contrato || '').slice(0, 300), cto2, cto2Nombre: String(cto2 === 'PSC' ? f.ctoPscN : cto2 === 'ECC' ? f.ctoEccN : '').slice(0, 300),   // v1.455
      respuesta: k.respuesta, cierra: k.cierra, contractual: k.contractual,
      deNombre: String(f.de || '').trim().slice(0, 120), deOrg: String(f.org || '').trim().slice(0, 160), para: String(f.para || '').trim().slice(0, 300), paraOrg: String(f.paraOrg || '').trim().slice(0, 300),   // v1.445: el formato del document control
      estadoAconex: ea, abierto, entra, clase: k.respuesta ? 'resp' : tipo === 'ext' ? 'ext' : 'com',
      archivo: String(f.archivo || '').slice(0, 200), archivoId: String(f.archivoId || '').slice(0, 200) };   // v1.446: de que Excel viene (para poder quitarlo)
  });
}
/**
 * Las filas de una hoja (lista de listas, la primera con los titulos) como objetos, con el mapeo de columnas. v1.437: en el Excel de
 * Aconex cada correo ocupa varias lineas, una por destinatario (con su «Estatus» y a veces su «Fecha de respuesta»): se juntan en el
 * correo (su estado y la primera fecha de respuesta). Pura.
 */
function gpFilasDeHoja(aoa, mapeo) {
  const out = [];
  let ult = null;
  const val = (fila, i) => (i >= 0 && fila[i] != null ? fila[i] : '');
  for (const fila of (aoa || []).slice(1)) {
    if (!fila || !fila.some(c => c != null && String(c).trim() !== '')) continue;
    const o = {};
    for (const [k, i] of Object.entries(mapeo || {})) o[k] = val(fila, i);
    if (!String(o.ref || '').trim() && !String(o.asunto || '').trim()) {   // una linea de otro destinatario del correo de arriba
      if (ult) { if (String(o.estado || '').trim()) ult._estados.push(o.estado); if (gpFechaDe(o.vence)) ult._vences.push(gpFechaDe(o.vence)); ult._dest.push({ p: String(o.para == null ? '' : o.para).trim(), o: String(o.paraOrg == null ? '' : o.paraOrg).trim(), e: o.estado }); }
      continue;
    }
    o.contrato = [o.ctoEcc, o.ctoPsc, o.contrato].map(x => String(x == null ? '' : x).trim()).find(Boolean) || '';   // v1.436
    // v1.439: ECC o PSC: lo dice el tipo («(PSC) Solicitud de Pago») o la columna del contrato
    o.tipoCto = gpContratoDeTipo(o.tipo) || (String(o.ctoPsc == null ? '' : o.ctoPsc).trim() && !String(o.ctoEcc == null ? '' : o.ctoEcc).trim() ? 'PSC' : String(o.ctoEcc == null ? '' : o.ctoEcc).trim() ? 'ECC' : '');
    o.ctoEccN = String(o.ctoEcc == null ? '' : o.ctoEcc).trim(); o.ctoPscN = String(o.ctoPsc == null ? '' : o.ctoPsc).trim();   // v1.455: los dos contratos (la retroalimentacion del document control va en los dos)
    delete o.ctoEcc; delete o.ctoPsc;
    o._estados = String(o.estado || '').trim() ? [o.estado] : []; o._vences = gpFechaDe(o.vence) ? [gpFechaDe(o.vence)] : [];
    o._dest = [{ p: String(o.para == null ? '' : o.para).trim(), o: String(o.paraOrg == null ? '' : o.paraOrg).trim(), e: o.estado }];   // v1.445
    out.push(o); ult = o;
  }
  const unico = (l) => [...new Set(l.filter(Boolean))].join('; ');
  for (const o of out) {
    if (o._estados.length) o.estadoAconex = gpEstadoCorreo(o._estados);
    if (o._vences.length) o.vence = o._vences.sort()[0];
    // v1.445: «Destinatarios» y «Para organización» (el formato del document control): los que aun deben responder; si nadie, todos
    const abiertos = o._dest.filter(d => /^(Pendiente|Vencido)$/.test(gpEstadoAconex(d.e))), usa = (abiertos.length ? abiertos : o._dest).filter(d => d.p || d.o);
    o.para = unico(usa.map(d => d.p)); o.paraOrg = unico(usa.map(d => d.o));
    delete o._estados; delete o._vences; delete o._dest;
  }
  return out;
}
/** Une un acuerdo de la Sala de coordinacion con su proyecto del portal (por id o por nombre). Pura. */
function gpProyectoDeSala(a, lista) {
  const id = String(a.proyecto || '').replace(/^b\./, '');
  const p = lista.find(x => String(x.pid).replace(/^b\./, '') === id) || lista.find(x => a.proyectoNombre && gpNorm(x.nombre) === gpNorm(a.proyectoNombre));
  return p ? p.pid : '';
}

/* ---- El informe semanal (una pagina para imprimir o guardar en PDF) ---- */
function gpInformeHtml(lista, B, alertas, D, op, hoy) {
  op = op || {};
  const sem = gpSemana(hoy), U = D.cfg.umbrales;
  const dot = (c) => '<span class="d" style="background:' + GP_COLOR[c] + '"></span>';
  const celda = (x) => '<td>' + dot(x.c) + gpEsc(x.txt) + (x.sub ? '<br><span class="m">' + gpEsc(x.sub) + '</span>' : '') + '</td>';   // v1.438: (incidencias: donde se cargan)
  const cuenta = { r: 0, a: 0, v: 0, n: 0 }; for (const p of lista) cuenta[p.g]++;
  const nuevas = alertas.filter(a => a.estado === 'nueva');
  const ver = op.soloAlerta ? lista.filter(p => p.g === 'r' || p.g === 'a') : lista;
  const tabla = (filas, cab) => filas.length ? '<table><tr>' + cab.map(c => '<th>' + c + '</th>').join('') + '</tr>' + filas.join('') + '</table>' : '<p class="m">Nada pendiente.</p>';
  const filaB = (x) => '<tr><td>' + dot(x.c) + gpEsc(x.estado) + '</td><td>' + gpEsc(x.nombre) + '</td><td>' + gpEsc(x.tipo) + '</td><td>' + gpEsc(String(x.que).slice(0, 160)) + '</td><td>' + gpEsc(x.quien || '') + '</td><td>' + gpEsc(gpFechaCorta(x.vence)) + '</td></tr>';
  let h = '<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Informe semanal del portafolio ' + sem + '</title><style>' +
    'body{font:12px/1.45 system-ui,"Segoe UI",sans-serif;color:#1f2d3a;margin:24px}h1{font-size:20px;margin:0}h2{font-size:15px;margin:22px 0 8px;border-bottom:2px solid #0e8ea3;padding-bottom:3px;color:#0e5f6e}' +
    'h3{font-size:13px;margin:14px 0 6px}table{border-collapse:collapse;width:100%;margin:4px 0 10px}th,td{border-bottom:1px solid #d8e1e8;padding:4px 6px;text-align:left;vertical-align:top}th{background:#f3f6f9;font-weight:600}' +
    '.d{display:inline-block;width:10px;height:10px;border-radius:50%;margin-right:5px;vertical-align:-1px}.m{color:#5b6c7b}.k{display:flex;gap:10px;flex-wrap:wrap;margin:10px 0}.k div{border:1px solid #d8e1e8;border-radius:8px;padding:8px 12px;min-width:120px}.k b{font-size:20px;display:block}' +
    '.pag{page-break-before:always}.al{border-left:4px solid #d99a2b;padding:4px 8px;margin:4px 0;background:#fbf7ef}.al.r{border-left-color:#d15b5b;background:#fbefef}@media print{body{margin:10mm}.np{display:none}}</style></head><body>' +
    '<div class="np" style="text-align:right"><button onclick="window.print()">Imprimir o guardar en PDF</button></div>' +
    '<h1>Informe semanal del portafolio — DEO Estudios</h1><div class="m">Semana ' + sem + ' · ' + gpFechaCorta(hoy) + ' · ' + lista.length + ' proyecto(s) con análisis guardado</div>' +
    '<div class="k"><div><b style="color:' + GP_COLOR.r + '">' + cuenta.r + '</b>en rojo</div><div><b style="color:' + GP_COLOR.a + '">' + cuenta.a + '</b>en ámbar</div><div><b style="color:' + GP_COLOR.v + '">' + cuenta.v + '</b>en verde</div>' +
    '<div><b>' + B.anin.length + '</b>le toca a ANIN (' + B.anin.filter(x => x.c === 'r').length + ' críticos)</div><div><b>' + B.contr.length + '</b>vencido del contratista</div><div><b>' + (B.sup || []).length + '</b>vencido de la supervisión</div><div><b>' + nuevas.length + '</b>alertas propuestas</div></div>' +
    '<h2>Estado de los proyectos</h2><table><tr><th>Proyecto</th><th>Global</th>' + GP_IND.map(([, n]) => '<th>' + n + '</th>').join('') + '<th>Análisis</th></tr>' +
    lista.map(p => '<tr><td>' + gpEsc(p.nombre) + '</td><td>' + dot(p.g) + GP_COLOR_TXT[p.g] + '</td>' + GP_IND.map(([k]) => celda(p.i[k])).join('') + '<td>' + gpEsc(gpFechaCorta(p.fecha)) + '</td></tr>').join('') + '</table>' +
    '<p class="m">Semáforos: plazo SPI(t) ≥ ' + U.spiV + ' verde, ≥ ' + U.spiA + ' ámbar; rechazo ≤ ' + U.rechV + ' % verde, ≤ ' + U.rechA + ' % ámbar; incidencias del contratista con más de ' + U.incDias + ' días abiertas ≤ ' + U.incAntV + ' % verde, ≤ ' + U.incAntA + ' % ámbar (y de alto impacto con más de ' + U.incDias + ' días: ámbar desde ' + U.incAltoA + ', rojo desde ' + U.incAltoR + '); ' +
    'ANIN responde: 0 verde, ' + U.aninA + '-' + (U.aninR - 1) + ' ámbar, ≥ ' + U.aninR + ' rojo; actividad: más de ' + U.actA + ' días ámbar, más de ' + U.actR + ' rojo. El global es el peor de los siete.</p>';
  h += '<h2>Alertas propuestas por el visor</h2>' + (nuevas.length ? nuevas.slice(0, 15).map(a => '<div class="al ' + a.nivel + '"><b>' + gpEsc(a.nombre) + ' — ' + gpEsc(a.titulo) + '</b><br>' + gpEsc(a.texto) + '</div>').join('') : '<p class="m">Ninguna nueva.</p>');
  h += '<h2>Le toca a ANIN</h2>' + tabla(B.anin.filter(x => x.c === 'r' || x.c === 'a').slice(0, 40).map(filaB), ['Estado', 'Proyecto', 'Tipo', 'Qué', 'Quién', 'Vence']);
  h += '<h2>Vencido del contratista</h2>' + tabla(B.contr.slice(0, 30).map(filaB), ['Estado', 'Proyecto', 'Tipo', 'Qué', 'Quién', 'Vence']);
  h += '<h2>Vencido de la supervisión</h2>' + tabla((B.sup || []).slice(0, 30).map(filaB), ['Estado', 'Proyecto', 'Tipo', 'Qué', 'Quién', 'Vence']);   // v1.439
  if (op.porProyecto !== false) for (const p of ver) {
    const de = (l) => l.filter(x => x.pid === p.pid);
    h += '<div class="pag"></div><h2>' + gpEsc(p.nombre) + ' — ' + dot(p.g) + GP_COLOR_TXT[p.g] + '</h2><table><tr><th>Indicador</th><th>Estado</th><th>Detalle</th></tr>' +
      GP_IND.map(([k, n]) => '<tr><td>' + n + '</td>' + celda(p.i[k]) + '<td class="m">' + gpEsc(p.i[k].tip) + '</td></tr>').join('') + '</table>' +
      '<h3>Le toca a ANIN</h3>' + tabla(de(B.anin).slice(0, 15).map(filaB), ['Estado', 'Proyecto', 'Tipo', 'Qué', 'Quién', 'Vence']) +
      '<h3>Vencido del contratista</h3>' + tabla(de(B.contr).slice(0, 15).map(filaB), ['Estado', 'Proyecto', 'Tipo', 'Qué', 'Quién', 'Vence']) +
      '<h3>Alertas propuestas</h3>' + (alertas.filter(a => a.pid === p.pid && a.estado === 'nueva').map(a => '<div class="al ' + a.nivel + '"><b>' + gpEsc(a.titulo) + '</b><br>' + gpEsc(a.texto) + '</div>').join('') || '<p class="m">Ninguna.</p>');
  }
  h += '<p class="m" style="margin-top:24px">Visor BIM ANIN · Gestión del portafolio · calculado con los análisis guardados del portal y el registro contractual del equipo. Generado el ' + new Date().toLocaleString('es-PE', { hour12: false }) + '.</p></body></html>';
  return h;
}

/* ======================================== 2. LA VENTANA ======================================== */

const GP = { abierta: false, pest: 'ficha', doc: null, D: null, admin: false, quien: '', planes: {}, error: '', cargando: false, ver: 0, calc: null,
  ficha: { g: null, ind: null, semana: null }, sel: null, band: { lado: 'anin', tipo: null, pid: null }, reg: { pid: '', estado: null, tipo: null, q: '', meses: [], estatus: null, org: null, tipoA: null, resp: null, mesAbierto: false, carga: null },   // v1.445: + meses, estatus y las filas del resumen; v1.446: + la carga
 
  alert: { pid: '', carp: {}, cmAbierta: '', memo: null, vista: null }, acu: { pid: '', lado: '' }, inf: { porProyecto: true, soloAlerta: false }, zoom: null, vigia: null, fotoHecha: '',
  incEv: { ver: 'abiertas', ant: null, imp: null, carga: null, mas: false }, riReglas: null, riVer: 0,
  od: { estado: null, cont: null, cargando: false, error: '' }, locs: {},
  dash: { f: { es: ['Vencido'] }, col: '' } };   // v1.454: el Dashboard DEO (por defecto, las vencidas del ultimo reporte)   // v1.439: la carpeta de OneDrive   // v1.438: la evidencia de incidencias; las reglas de la Relacion de incidencias
const $g = (id) => (typeof document !== 'undefined' ? document.getElementById(id) : null);

function gpEstilos() {
  if ($g('gpEstilo')) return;
  const s = document.createElement('style'); s.id = 'gpEstilo';
  s.textContent = '#gpVentana{position:fixed;left:3vw;top:6vh;width:94vw;height:88vh;z-index:45;background:var(--caja);color:var(--texto);border:1px solid var(--borde);border-radius:12px;box-shadow:0 24px 70px rgba(0,0,0,.35);display:none;flex-direction:column;resize:both;overflow:hidden;min-width:480px;min-height:320px}' +
    '.gpCab{display:flex;align-items:center;gap:10px;padding:10px 14px;border-bottom:1px solid var(--borde);cursor:move}.gpCab b{font-size:15px}.gpCab .gpSub{flex:1;color:var(--suave);font-size:12px}' +
    '.gpPests{display:flex;gap:6px;flex-wrap:wrap;padding:8px 14px 0}.gpPests button{border-radius:18px;padding:5px 12px;font-size:12.5px}.gpPests button.on{background:var(--acento);color:#fff;border-color:var(--acento)}.gpPests .n{display:inline-block;min-width:18px;padding:0 5px;margin-left:5px;border-radius:9px;background:rgba(209,91,91,.15);color:#b03a3a;font-size:11px}' +
    '.gpPests button.on .n{background:rgba(255,255,255,.25);color:#fff}#gpCuerpo{flex:1;overflow:auto;padding:12px 14px 18px}' +
    '.gpKpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;margin:0 0 12px}.gpKpi{border:1px solid var(--borde);border-radius:10px;padding:8px 10px;background:var(--fondo);cursor:default}.gpKpi b{display:block;font-size:20px}.gpKpi span{color:var(--suave);font-size:12px}.gpKpi[data-gpir]{cursor:pointer}.gpKpi[data-gpir]:hover{border-color:var(--acento)}' +
    '.gpGraf{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(320px,100%),1fr));gap:12px;margin:0 0 12px;align-items:start}.gpGraf .caja{padding:10px}#gpCuerpo .gpGraf svg.barras,#gpCuerpo .gpGraf svg.linea{max-width:680px}' +
    'table.gpT{width:100%;border-collapse:collapse;font-size:12.5px}table.gpT th,table.gpT td{border-bottom:1px solid var(--borde);padding:5px 6px;text-align:left;vertical-align:top}table.gpT th{position:sticky;top:0;background:var(--caja);z-index:1;font-weight:600;color:var(--suave);white-space:nowrap}' +
    '.gpCel{cursor:pointer;border-radius:4px;padding:0 2px}.gpCel:hover,.gpCel.on{outline:2px solid var(--acento);outline-offset:1px}' +   // v1.448: las celdas que eligen
    'table.gpT td.gpC{cursor:pointer;white-space:nowrap}table.gpT td.gpC:hover,table.gpT td.gpC.on{outline:2px solid var(--acento);outline-offset:-2px}table.gpT tr.gpOff{opacity:.35}.gpSubC{font-size:11px;color:var(--suave);margin:1px 0 0 15px}' +
    '.gpDot{display:inline-block;width:10px;height:10px;border-radius:50%;margin-right:6px;vertical-align:-1px;flex:none}.gpFl{font-size:11px;margin-left:4px}.gpFl.mejor{color:#2e9e4f}.gpFl.peor{color:#d15b5b}.gpFl.igual{color:var(--suave)}' +
    '.gpBar{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:0 0 10px}.gpBar .hint,.gpHint{color:var(--suave);font-size:12px}.gpBar button,.gpBar select,.gpBar input{font-size:12.5px;padding:4px 9px}.gpPrim{background:var(--acento)!important;color:#fff!important;border-color:var(--acento)!important}' +
    '.gpChip{display:inline-flex;gap:6px;align-items:center;border:1px solid var(--acento);border-radius:16px;padding:2px 4px 2px 10px;font-size:12px}.gpChip button{padding:0 7px;font-size:12px}' +
    '.gpEv{border:1px solid var(--acento);border-radius:10px;padding:10px 12px;margin:12px 0;background:var(--fondo)}.gpEv h3{margin:0 0 6px;font-size:14px}.gpEv .gpForm{font-family:ui-monospace,Consolas,monospace;font-size:12px;background:var(--caja);border:1px solid var(--borde);border-radius:6px;padding:6px 8px;margin:6px 0}' +
    '.gpAl{border:1px solid var(--borde);border-left:5px solid #d99a2b;border-radius:8px;padding:8px 10px;margin:0 0 8px}.gpAl.r{border-left-color:#d15b5b}.gpAl .t{font-weight:600}.gpAl .p{color:var(--suave);font-size:12px}.gpAl .acc{display:flex;gap:6px;margin-top:6px;flex-wrap:wrap}.gpAl .acc button{font-size:12px;padding:3px 9px}' +
    '.gpKan{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(220px,1fr);gap:10px;overflow-x:auto;align-items:start;min-height:200px}.gpCol{background:var(--fondo);border:1px solid var(--borde);border-radius:10px;padding:8px;min-height:160px}.gpCol.sobre{outline:2px dashed var(--acento)}' +
    '.gpCol h4{margin:0 0 8px;font-size:12.5px;display:flex;justify-content:space-between;color:var(--suave);text-transform:uppercase;letter-spacing:.03em}.gpCard{background:var(--caja);border:1px solid var(--borde);border-left:5px solid #9aa6b2;border-radius:8px;padding:7px 8px;margin:0 0 7px;cursor:grab;font-size:12.5px}' +
    '.gpCard:hover{border-color:var(--acento)}.gpCard .s{color:var(--suave);font-size:11.5px;margin-top:3px}.gpCard .dots{margin-top:4px}.gpCard .dots .gpDot{width:8px;height:8px;margin-right:3px}.gpCard select{font-size:11px;padding:1px 4px;margin-top:5px;max-width:100%}' +
    '.gpModal{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);width:min(760px,92vw);height:min(640px,86vh);z-index:60;background:var(--caja);color:var(--texto);border:1px solid var(--borde);border-radius:12px;box-shadow:0 24px 70px rgba(0,0,0,.4);display:flex;flex-direction:column;resize:both;overflow:hidden;min-width:360px;min-height:220px}' +
    '.gpModal .gpMc{flex:1;overflow:auto;padding:12px 14px}.gpModal .gpMp{display:flex;gap:8px;justify-content:flex-end;padding:10px 14px;border-top:1px solid var(--borde)}.gpFrm{display:grid;grid-template-columns:170px 1fr;gap:8px 10px;align-items:center}.gpFrm label{color:var(--suave);font-size:12.5px}.gpFrm input,.gpFrm select,.gpFrm textarea{width:100%}.gpFrm textarea{min-height:70px}' +
    '.gpAviso{border:1px solid #d9a13b;background:rgba(217,161,59,.08);border-radius:8px;padding:7px 10px;font-size:12.5px;margin:0 0 10px}.gpMal{color:#b03a3a}.gpBien{color:#1d7a50}details.gpDet{margin:10px 0}details.gpDet summary{cursor:pointer;color:var(--acento)}' +
    ':root[data-tema="oscuro"] .gpMal{color:#f08a8a}:root[data-tema="oscuro"] .gpBien{color:#6fd3a3}' +
    // v1.445: el resumen del document control y el selector de meses
    'table.gpPv{width:100%;border-collapse:collapse;font-size:12px}table.gpPv th,table.gpPv td{border-bottom:1px solid var(--borde);padding:3px 6px;text-align:left}table.gpPv .gpN{text-align:right;white-space:nowrap}.gpPv tr:first-child th.gpN{white-space:normal}.gpPvaCuenta button{font-size:11.5px;padding:2px 9px;margin-left:4px}.gpPvaCuenta button.on{background:var(--acento);color:#fff;border-color:var(--acento)}' +
    'table.gpPv th{color:var(--suave);font-weight:600;position:sticky;top:0;background:var(--caja)}table.gpPv tr:last-child th{position:static}table.gpPv .gpC{cursor:pointer}table.gpPv .gpC:hover,table.gpPv .gpC.on{outline:2px solid var(--acento);outline-offset:-2px}table.gpPv tr.gpOff td{opacity:.4}' +
    '.gpMes{position:relative}.gpMes summary{list-style:none;cursor:pointer;border:1px solid var(--borde);border-radius:7px;padding:4px 9px;font-size:12.5px;background:var(--caja);white-space:nowrap}.gpMes summary::-webkit-details-marker{display:none}' +
    '.gpMesOp{position:absolute;z-index:6;top:100%;left:0;min-width:210px;max-height:320px;overflow:auto;background:var(--caja);border:1px solid var(--borde);border-radius:8px;padding:8px;box-shadow:0 10px 30px rgba(0,0,0,.25)}.gpMesOp label{display:block;font-size:12.5px;padding:2px 0;white-space:nowrap}' +
    '.gpCMs{display:inline-flex;gap:6px;flex-wrap:wrap;align-items:flex-start}.gpCMb{display:flex;gap:6px;margin-bottom:4px}.gpCM .gpMesOp{min-width:260px}' +   // v1.460: las carpetas de las alertas
    '.gpAlTodo,.gpAlCarp{margin-left:8px;font-size:11px;font-weight:400;border:1px solid var(--borde);border-radius:9px;padding:0 7px;color:var(--suave);white-space:nowrap}.gpAlCarp{border-color:#3b7dd8;color:#3b7dd8}.gpAlCarpNota{margin:-2px 0 8px}.gpAlSinProy{color:var(--suave);font-size:12px}' +
    // v1.446: «Quitar del registro» (un Excel cargado)
    // v1.447: dentro del proyecto («Aconex»): sin cabecera ni ventana flotante, el proyecto fijo
    '#gpVentana.gpDock{position:relative !important;left:auto !important;top:auto !important;width:auto !important;height:auto !important;min-height:420px;z-index:auto;box-shadow:none;resize:none;margin-top:6px}' +
    '#gpVentana.gpDock > .gpCab{display:none}#gpVentana.gpDock #gpCuerpo{overflow:visible}#gpVentana.gpDock [data-gpf="regPid"],#gpVentana.gpDock [data-gpf="alPid"]{display:none}' +
    '#gpVentana.gpDock .gpPests{padding-top:10px}#gpVentana.gpDock .gpPests button{font-size:13.5px}' +
    // v1.450: la evolucion por reporte del document control
    '.gpEvoBar{display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin:0 0 6px}.gpEvoB{font-size:11.5px;padding:2px 9px;border-radius:14px}.gpEvoB.on{background:var(--acento);color:#fff;border-color:var(--acento)}' +
    '.gpEvoLey{display:flex;gap:6px;flex-wrap:wrap;margin:2px 0 4px;font-size:12px}.gpEvoLey span{cursor:pointer;display:inline-flex;align-items:center;gap:5px;padding:1px 7px;border-radius:10px}.gpEvoLey span:hover,.gpEvoLey span.on{outline:2px solid var(--acento)}.gpEvoLey span.off{opacity:.4}.gpEvoLey i{width:11px;height:11px;border-radius:2px;display:inline-block}' +
    '.gpEvo svg rect.s{stroke:var(--caja);stroke-width:1.5}' +
    // v1.452: el enlace compartido (solo lectura): no se ve lo que escribe ni exporta
    GP_SOLO_LECTURA_CSS +
    // v1.451: el avance (los numeros que eligen) y las de otro proyecto
    '.gpAvKpis{margin:0 0 6px}.gpAvKpis .gpKpi{cursor:pointer}.gpAvKpis .gpKpi:hover,.gpAvKpis .gpKpi.on{border-color:var(--acento);outline:1px solid var(--acento)}.gpAvKpis .gpKpi b{font-size:24px}.gpAvKpis .gpKpi div{font-size:12px;margin-top:2px}' +
    '.gpRepVe{font-size:12.5px;padding:7px 10px;border:1px dashed var(--acento);border-radius:8px;background:var(--caja)}' +
    '.gpAvRitmo{font-size:13px;margin:2px 0 4px}.gpAvFila{display:flex;gap:14px;align-items:flex-start;flex-wrap:wrap}.gpAvIzq{flex:0 0 auto;width:min-content;min-width:0;max-width:100%}.gpAvDer{flex:1 1 470px;min-width:min(470px,100%);display:flex;flex-direction:column;gap:8px}.gpAvDerG{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(235px,100%),1fr));gap:10px;align-items:start}.gpAvDerCab{margin:0}.gpPvCol{display:flex;flex-direction:column;gap:12px;min-width:0}.gpPvCol > .caja{margin:0}.gpAvDer .caja{margin:0}[data-caja^="gpa-c"]{padding:8px}[data-caja^="gpa-c"] h2 > span{color:#1f4e79;font-weight:700;font-size:11.5px;letter-spacing:.02em}:root[data-tema="oscuro"] [data-caja^="gpa-c"] h2 > span{color:#9cc3ee}.gpAvKpis .gpKpi .gpBien{color:#1d7a50}.gpAvKpis .gpKpi .gpMal{color:#b03a3a}:root[data-tema="oscuro"] .gpAvKpis .gpKpi .gpBien{color:#6fd3a3}:root[data-tema="oscuro"] .gpAvKpis .gpKpi .gpMal{color:#f08a8a}' +
    'button.gpQuita{border-color:#d15b5b !important;color:#b03a3a !important}:root[data-tema="oscuro"] button.gpQuita{color:#f08a8a !important}.gpModal button.gpQuita.gpPrim,button.gpQuita.gpPrim{background:#c94a4a !important;color:#fff !important}' +
    // v1.454: el Dashboard DEO (los filtros a la izquierda, como los de Obras; el total y el titulo; los diez graficos)
    '.gpDash{display:flex;gap:12px;align-items:flex-start;flex-wrap:wrap}.gpDashSeg{flex:0 0 200px;display:flex;flex-direction:column;gap:10px;min-width:0}.gpDashMain{flex:1 1 640px;min-width:0}' +
    '.gpSeg{border:1px solid var(--borde);border-radius:10px;padding:7px 8px;background:var(--fondo)}.gpSeg h4{margin:0 0 6px;font-size:12.5px;display:flex;justify-content:space-between;align-items:center;gap:6px}.gpSegX{padding:0 7px;font-size:13px;line-height:1.4}' +
    '.gpSegB{display:flex;width:100%;justify-content:space-between;align-items:center;gap:6px;margin:0 0 4px;padding:4px 8px;font-size:12px;border-radius:6px;text-align:left;background:var(--caja)}.gpSegB span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.gpSegB b{font-weight:600;font-size:11.5px}' +
    '.gpSegB.on{background:#2f5597;color:#fff;border-color:#2f5597}.gpSegB.off{opacity:.55}.gpDashCab{display:flex;gap:14px;align-items:stretch;flex-wrap:wrap;margin:0 0 12px}' +
    '.gpDashKpi{border:1px solid var(--borde);border-radius:10px;padding:8px 18px;text-align:center;min-width:200px;background:var(--caja)}.gpDashKpi .t{font-size:12px;font-weight:700;color:#1f4e79;letter-spacing:.02em}.gpDashKpi b{display:block;font-size:36px;line-height:1.15}.gpDashKpi .p{font-size:12px;font-weight:700}' +
    '.gpDashTit{flex:1;min-width:260px;display:flex;flex-direction:column;justify-content:center}.gpDashTit h2{margin:0 0 4px;font-size:19px;color:#1f4e79;letter-spacing:.01em}' +
    '.gpDashG{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(300px,100%),1fr));gap:12px;margin:0 0 12px;align-items:start}.gpDashG2{grid-template-columns:repeat(auto-fit,minmax(min(440px,100%),1fr))}' +
    '[data-caja^="gpd-c"]{padding:10px}[data-caja^="gpd-c"] h2 > span{color:#1f4e79;font-weight:700;font-size:12.5px;letter-spacing:.02em}.gpDashC svg{width:100%;height:auto;display:block;margin:0 auto}.gpDashC svg rect.s{stroke:var(--caja);stroke-width:1}.gpDashC svg.gpPizza path.s{stroke:var(--caja);stroke-width:1.2}#gpZoom .gpMc svg{max-width:none!important}' +   // (en grande, a todo lo ancho)
    ':root[data-tema="oscuro"] .gpDashKpi .t,:root[data-tema="oscuro"] .gpDashTit h2,:root[data-tema="oscuro"] [data-caja^="gpd-c"] h2 > span{color:#9cc3ee}:root[data-tema="oscuro"] .gpSegB.on{background:#3d6bc4;border-color:#3d6bc4}';
  document.head.appendChild(s);
}
/** Una ventana flotante que se mueve por su cabecera y cambia de tamano (esquina inferior derecha). */
function gpArrastrable(w, cab) {
  cab.addEventListener('mousedown', (e) => {
    if (e.target.closest('button,select,input,a')) return;
    const r = w.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top;
    w.style.transform = 'none'; w.style.left = r.left + 'px'; w.style.top = r.top + 'px';
    const mv = (ev) => { w.style.left = Math.max(0, Math.min(window.innerWidth - 60, ev.clientX - dx)) + 'px'; w.style.top = Math.max(0, Math.min(window.innerHeight - 40, ev.clientY - dy)) + 'px'; };
    const up = () => { document.removeEventListener('mousemove', mv); document.removeEventListener('mouseup', up); };
    document.addEventListener('mousemove', mv); document.addEventListener('mouseup', up); e.preventDefault();
  });
}
/** Una ventana chica (formulario, ver en grande, importar): movible y de tamano libre. Devuelve { el, cuerpo, cierra }. */
function gpModal(titulo, html, botones, op) {
  op = op || {};
  const w = document.createElement('div'); w.className = 'gpModal'; if (op.id) w.id = op.id;
  if (op.ancho) w.style.width = op.ancho; if (op.alto) w.style.height = op.alto;
  w.innerHTML = '<div class="gpCab"><b>' + gpEsc(titulo) + '</b><span class="gpSub"></span><button data-gpm="x" title="Cerrar (Esc)">\u00d7</button></div><div class="gpMc">' + html + '</div>' +
    (botones && botones.length ? '<div class="gpMp">' + botones.map((b, i) => '<button data-gpm="' + i + '"' + (b.prim ? ' class="gpPrim"' : '') + '>' + gpEsc(b.t) + '</button>').join('') + '</div>' : '');
  document.body.appendChild(w);
  gpArrastrable(w, w.querySelector('.gpCab'));
  const cierra = () => { w.remove(); if (op.alCerrar) op.alCerrar(); };
  w.addEventListener('click', (e) => {
    const b = e.target.closest('[data-gpm]');
    if (b) { const k = b.getAttribute('data-gpm'); if (k === 'x') cierra(); else if (botones[+k] && botones[+k].fn) botones[+k].fn({ el: w, cierra }); return; }
    gpClic(e);
  });
  return { el: w, cuerpo: w.querySelector('.gpMc'), cierra };
}
const gpVal = (root, sel) => { const x = root.querySelector(sel); return x ? (x.type === 'checkbox' ? x.checked : String(x.value || '').trim()) : ''; };

async function gpJson(url, op) {
  const r = await fetch(url, Object.assign({ credentials: 'include', cache: 'no-store' }, op || {}));
  let j = null; try { j = await r.json(); } catch (e) { j = null; }
  if (!r.ok) { const e = new Error((j && (j.mensaje || j.error)) || ('el servidor respondió HTTP ' + r.status)); e.status = r.status; throw e; }
  return j;
}
async function gpCarga() {
  GP.cargando = true; GP.error = '';
  try {
    // v1.452: el enlace compartido que incluye «Aconex» lee /api/enlace/gestion (sus proyectos, en solo lectura)
    const enlace = typeof PO_ENLACE !== 'undefined' && PO_ENLACE;
    const [g, cs, ri] = await Promise.all([gpJson(enlace ? '/api/enlace/gestion' : '/api/gestion'), enlace ? { planes: {} } : gpJson('/api/cs-plan').catch(() => ({ planes: {} })), enlace ? null : gpJson('/api/portal/relacion-reglas').catch(() => null)]);   // v1.438: + las reglas de la Relacion de incidencias
    GP.doc = g.doc || {}; GP.admin = !!g.admin; GP.quien = g.quien || ''; GP.planes = (cs && cs.planes) || {}; GP.ver++;
    GP.riReglas = (ri && ri.reglas) || null; GP.riVer++;
    GP.soloLectura = !!g.soloLectura; try { document.documentElement.classList.toggle('gpSoloLectura', GP.soloLectura); } catch (e) {}
    if (GP.soloLectura) { GP.cargando = false; return; }   // (sin OneDrive: es del equipo)
    // v1.439: la carpeta de OneDrive (su estado al tiro; su contenido en segundo plano: Microsoft puede tardar)
    try { GP.od.estado = await gpJson('/api/onedrive/estado'); GP.od.error = ''; } catch (e) { GP.od.estado = null; GP.od.error = e.message; }
    if (GP.od.estado && GP.od.estado.conectada && GP.od.estado.carpeta) gpOdRefresca(false).then(() => { if (GP.abierta) gpPinta(); });
  } catch (e) { GP.error = e.status === 403 ? e.message : 'No se pudo leer la gestión del portafolio: ' + e.message; }
  GP.cargando = false;
}
/*
 * v1.452 — «ACONEX» EN EL ENLACE COMPARTIDO (Erick, 09/11/2026: «todo lo vinculado a ambas opciones sea visible cuando comparto el
 * link»). Con la casilla «Aconex» del enlace, el registro y las alertas de sus proyectos se ven igual que en el equipo, en SOLO LECTURA: el
 * servidor da /api/enlace/gestion (sin escribir) y aqui no se ve ni se hace nada que escriba (ni exporta, como el resto del enlace).
 */
const GP_ESCRIBE = new Set(['regNuevo', 'regResp', 'regJunta', 'regCargaQuita', 'regImporta', 'regCarpeta', 'regCarpAct', 'regAconex', 'regExcel', 'alReg', 'alDesc', 'alReabre', 'alAcuerdo', 'dashCfg', 'dashExcel', 'dashHtml', 'dashPdf']);   // v1.454: + el tablero (exportar y ajustar)
const GP_SOLO_LECTURA_CSS = [...GP_ESCRIBE].map(a => '.gpSoloLectura [data-gpa="' + a + '"],.gpSoloLectura [data-gpa^="' + a + '|"]').join(',') +
  ',.gpSoloLectura [data-gpcq^="quita"],.gpSoloLectura [data-gpov="excluir"],.gpSoloLectura [data-gpov="propia"],.gpSoloLectura [data-gpov="revisar"],.gpSoloLectura [data-gpov="excel"],.gpSoloLectura input[data-gpovx]{display:none!important}';
/** Guarda uno o varios cambios y los pone en el documento local. cambios = [{ clase, id, item }]. */
async function gpGuarda(cambios) {
  const uno = cambios.length === 1;
  const j = await gpJson(uno ? '/api/gestion/guardar' : '/api/gestion/varios', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(uno ? cambios[0] : { cambios }) });
  for (const h of (j.hechos || [])) { if (h.item) GP.doc[h.clave] = h.item; else delete GP.doc[h.clave]; }
  GP.ver++;
  return j;
}

/** Los proyectos con su analisis ya traido por el portal. */
function gpProyectosCargados() {
  const port = (typeof PO !== 'undefined' && PO.port && PO.port.proyectos) || [], datos = (typeof PO !== 'undefined' && PO.portDatos) || {};
  return port.filter(m => datos[m.id] && datos[m.id].g && datos[m.id].g.DF).map(m => ({ id: m.id, nombre: m.nombre || m.id, g: datos[m.id].g, firma: datos[m.id].firma }));
}
/** Calcula todo (con cache: solo se rehace si cambiaron los analisis traidos, el documento o el dia). */
function gpCalcula() {
  const proys = gpProyectosCargados(), hoy = gpHoy();
  const firma = proys.map(p => p.id + ':' + p.firma).join('|') + '#' + GP.ver + '#' + hoy + '#' + GP.riVer;
  if (GP.calc && GP.calc.firma === firma) return GP.calc;
  const D = gpDocDe(GP.doc || {}), personas = gpPersonas(proys), anin = gpAninSet(D.cfg, personas);
  // v1.438: las reglas de la Relacion de incidencias (el tipo de documento y «Contractuales»), las guardadas o las de fabrica
  const claveR = GP.riVer + '|' + JSON.stringify(D.cfg.impacto);   // (preparadas una vez mientras no cambien: asi el impacto de cada texto se recuerda)
  if (!GP.prep || GP.prep.clave !== claveR) {
    let riP = null; try { riP = typeof riPrepara === 'function' ? riPrepara(GP.riReglas || (typeof RI_REGLAS_BASE !== 'undefined' ? RI_REGLAS_BASE : null)) : null; } catch (e) { riP = null; }
    GP.prep = { clave: claveR, riP, imp: gpImpactoPrepara(D.cfg, riP) };
  }
  const riP = GP.prep.riP, imp = GP.prep.imp;
  const lista = gpPortafolio(proys, GP.planes, D, hoy, anin, { riP, imp });
  const B = gpBandeja(lista, D, hoy), A = gpAlertas(lista, D, hoy);
  GP.D = D;
  GP.calc = { firma, hoy, D, personas, anin, lista, B, A, semana: gpSemana(hoy), riP, imp };
  return GP.calc;
}
function gpCargaPortal() {
  const c = (typeof PO !== 'undefined' && PO.portCarga) || null;
  const total = (typeof PO !== 'undefined' && PO.port && PO.port.proyectos) ? PO.port.proyectos.length : 0;
  return { total, hechos: c ? c.hechos : 0, cual: c ? c.cual : '', listo: !!(total && c && c.hechos >= c.total) };
}

function gpAbre() {
  if (typeof PO_ENLACE !== 'undefined' && PO_ENLACE) return;
  gpEstilos();
  const eraDock = !!GP.dock;
  if (GP.dock) gpUndock();   // v1.447: si estaba dentro del proyecto («Aconex»), vuelve a ser la ventana flotante
  const w = gpVentanaCrea();
  w.style.display = 'flex'; GP.abierta = true;
  gpPinta();
  if (!GP.doc && !GP.cargando) gpCarga().then(() => { GP.calc = null; gpPinta(); });
  gpVigia();
  if (eraDock && typeof PO !== 'undefined' && PO.pestana === 'ax' && typeof poTablero === 'function') setTimeout(poTablero, 0);   // v1.447: el proyecto dice que esta en su ventana («Verla aquí»)
}
/** La ventana de la gestion (se crea una vez, con sus oyentes). */
function gpVentanaCrea() {
  let w = $g('gpVentana');
  if (!w) {
    w = document.createElement('div'); w.id = 'gpVentana';
    w.innerHTML = '<div class="gpCab"><b>Gestión del portafolio</b><span class="gpSub" id="gpSub"></span><button id="gpRecarga" title="Volver a leer el registro, los acuerdos y los ajustes del servidor">Recargar</button>' +
      '<button id="gpCerrar" title="Cerrar (lo elegido se mantiene al volver a abrir)">\u00d7</button></div><div class="gpPests" id="gpPests"></div><div id="gpCuerpo"></div>';
    document.body.appendChild(w);
    gpArrastrable(w, w.querySelector('.gpCab'));
    $g('gpCerrar').onclick = gpCierra;
    $g('gpRecarga').onclick = async () => { await gpCarga(); GP.calc = null; gpPinta(); };
    w.addEventListener('click', gpClic);
    w.addEventListener('change', gpCambio);
    w.addEventListener('input', gpEntrada);
    w.addEventListener('dragstart', gpArrastra); w.addEventListener('dragover', gpSobre); w.addEventListener('dragleave', gpSale); w.addEventListener('drop', gpSuelta);
    document.addEventListener('keydown', (e) => {   // Esc: la ventana chica de mas arriba; si no hay, la gestion
      if (e.key !== 'Escape' || !GP.abierta) return;
      const ms = document.querySelectorAll('.gpModal');
      if (ms.length) { const x = ms[ms.length - 1].querySelector('[data-gpm="x"]'); if (x) x.click(); } else gpCierra();
    });
  }
  return w;
}
/** Mientras el portal trae los analisis (proyecto por proyecto), la ventana se pone al dia sola. */
function gpVigia() {
  clearInterval(GP.vigia);
  let visto = -1;
  GP.vigia = setInterval(() => {
    if (!GP.abierta) { clearInterval(GP.vigia); return; }
    const c = gpCargaPortal();
    if (c.hechos !== visto) { visto = c.hechos; GP.calc = null; gpPinta(); }
    if (c.listo && GP.doc) { clearInterval(GP.vigia); gpFotoSemanal(); }
  }, 1500);
}
function gpCierra() {
  if (GP.dock) return;   // v1.447: dentro del proyecto no se cierra (se sale con los botones del proyecto)
  GP.abierta = false; const w = $g('gpVentana'); if (w) w.style.display = 'none'; clearInterval(GP.vigia);
  if (typeof PO !== 'undefined' && PO.pestana === 'ax' && typeof poTablero === 'function') setTimeout(poTablero, 0);   // v1.447: el proyecto en «Aconex» la vuelve a tomar
}

/*
 * v1.447 — LA GESTION DENTRO DEL PROYECTO (Erick, 6/11/2026: el boton «Aconex» del proyecto, con «Registro ACONEX» —todo lo del
 * «Registro contractual NEC»— y «Alertas propuestas»). Es la misma ventana de la gestion (sus pestañas, sus botones, sus ventanas
 * chicas), puesta dentro del tablero del proyecto, con solo esas dos pestañas y el proyecto fijo. Al salir vuelve a ser la ventana
 * flotante con todo, como estaba.
 */
const GP_DOCK_PESTS = [['registro', 'Dashboard Aconex'], ['alertas', 'Alertas propuestas']];   // v1.459: sin el Dashboard DEO (sus graficos van en el registro), y el registro se llama «Dashboard Aconex»
function gpDock(host, pid) {
  if (!host || !pid) return false;   // (v1.452: tambien en el enlace compartido que incluye «Aconex»: el portal lo decide, el servidor da solo lectura)
  gpEstilos();
  const w = gpVentanaCrea();
  const ya = GP.dock && GP.dock.pid === pid && w.parentNode === host && GP.abierta;
  if (!GP.dock) GP.dock = { previo: { pest: GP.pest, regPid: GP.reg.pid, alPid: GP.alert.pid, carga: GP.reg.carga || null } };
  if (GP.dock.pid !== pid) { GP.reg.carga = null; GP.dock.pid = pid; }
  if (!GP_DOCK_PESTS.some(([k]) => k === GP.pest)) GP.pest = 'registro';
  GP.reg.pid = pid; GP.alert.pid = pid;
  w.classList.add('gpDock');
  if (w.parentNode !== host) host.appendChild(w);
  w.style.display = 'flex'; GP.abierta = true;
  if (ya) return true;   // (ya estaba: no se redibuja, asi no se pierde lo que se escribe)
  gpPinta();
  if (!GP.doc && !GP.cargando) gpCarga().then(() => { GP.calc = null; gpPinta(); });
  gpVigia();
  return true;
}
function gpUndock() {
  if (!GP.dock) return;
  const w = $g('gpVentana'), pv = GP.dock.previo;
  GP.dock = null;
  if (w) { w.classList.remove('gpDock'); document.body.appendChild(w); w.style.display = 'none'; }
  GP.pest = pv.pest; GP.reg.pid = pv.regPid; GP.alert.pid = pv.alPid; GP.reg.carga = pv.carga;
  GP.abierta = false; clearInterval(GP.vigia);
}
/** ¿La gestion esta abierta como ventana flotante (no dentro de un proyecto)? */
function gpFlotante() { return !!(GP.abierta && !GP.dock); }

/**
 * v1.447: el registro Aconex de un proyecto (para «Aconex y flujos de revision»): cada registro con su reloj NEC y su fila del
 * formato del document control. null mientras se lee el registro (alListo se llama al terminar); { error } si no se puede.
 */
function gpRegistroDe(pid, nombre, alListo) {
  if (GP.error) return { error: GP.error };
  if (!GP.doc) {
    const espera = GP.cargando ? new Promise(res => { const t = setInterval(() => { if (!GP.cargando) { clearInterval(t); res(); } }, 300); }) : gpCarga();
    espera.then(() => { GP.calc = null; if (alListo) alListo(); });
    return null;
  }
  const D = gpDocDe(GP.doc), hoy = gpHoy(), X = gpDcContexto(D.registro, D.proys);
  return { hoy, filas: D.registro.filter(r => r.pid === pid).map(r => { const k = gpReloj(r, D.cfg, D.proys[r.pid], hoy); return { r, k, dc: gpFilaDC(r, k, X, nombre || pid, hoy), reloj: GP_RELOJ_TXT[k.estado] || '' }; }) };
}

/** La foto de la semana: se guarda sola (una vez al dia como mucho) cuando ya llegaron todos los analisis. */
async function gpFotoSemanal() {
  try {
    if (!GP.doc || GP.error) return;
    const C = gpCalcula(); if (!C.lista.length) return;
    const previa = GP.doc['f:' + C.semana];
    if (GP.fotoHecha === C.hoy || (previa && previa.fecha >= C.hoy)) return;
    GP.fotoHecha = C.hoy;
    await gpGuarda([{ clase: 'f', id: C.semana, item: gpFoto(C.lista, C.hoy) }]);
    if (GP.pest === 'ficha' || GP.pest === 'informe') gpPinta();
  } catch (e) { /* la foto no es indispensable: se vuelve a intentar la proxima vez */ }
}

const GP_PESTS = [['ficha', 'Estado del portafolio'], ['bandeja', 'Le toca a ANIN'], ['registro', 'Registro contractual NEC'], ['alertas', 'Alertas propuestas'],   // v1.459: sin el Dashboard DEO (sus graficos van en el registro)
  ['fases', 'Portafolio por fase'], ['acuerdos', 'Acuerdos y acciones'], ['informe', 'Informe semanal'], ['codif', 'Codificación'], ['ajustes', 'Ajustes']];
const GP_SOLO_ADMIN = { codif: true };   // v1.440: la codificacion de los documentos, solo del administrador

/*
 * v1.440 — «Codificación»: el mapeo de los codigos de todos los documentos de Forma (solo el administrador). Su codigo no viaja con
 * esta pagina: el servidor lo entrega solo al administrador (/api/gestion/codificacion.js) y se trae la primera vez que abre la pestaña.
 */
function gpPestCodif(C) {
  if (!GP.admin) return '<div class="gpAviso">Esta pestaña es solo del administrador.</div>';
  if (typeof cdPestana === 'function') return cdPestana(C);
  gpCodCarga();
  return GP.cdError ? '<div class="gpAviso gpMal">' + gpEsc(GP.cdError) + ' <button data-gpa="codReintenta">Reintentar</button></div>' : '<div class="vacio">Cargando la codificación de los documentos...</div>';
}
function gpCodCarga() {
  if (GP.cdCargando || typeof document === 'undefined') return;
  GP.cdCargando = true; GP.cdError = '';
  const s = document.createElement('script'); s.src = '/api/gestion/codificacion.js?v=548'; s.async = true;
  s.onload = () => { GP.cdCargando = false; if (typeof cdPestana !== 'function') GP.cdError = 'No se pudo cargar la codificación de los documentos.'; if (GP.abierta && GP.pest === 'codif') gpPinta(); };
  s.onerror = () => { GP.cdCargando = false; GP.cdError = 'No se pudo cargar la codificación de los documentos (solo la ve el administrador; si lo eres, vuelve a entrar al portal).'; s.remove(); if (GP.abierta && GP.pest === 'codif') gpPinta(); };
  document.body.appendChild(s);
}

function gpPinta() {
  const cuerpo = $g('gpCuerpo'); if (!cuerpo || !GP.abierta) return;
  const c = gpCargaPortal();
  const sub = $g('gpSub');
  if (GP.error) { cuerpo.innerHTML = '<div class="gpAviso">' + gpEsc(GP.error) + '</div>'; $g('gpPests').innerHTML = ''; if (sub) sub.textContent = ''; return; }
  if (!GP.doc) { cuerpo.innerHTML = '<div class="vacio">Leyendo el registro, los acuerdos y los ajustes...</div>'; return; }
  if (!c.total) { cuerpo.innerHTML = '<div class="gpAviso">Todavía no llegó la lista de análisis guardados. La gestión se arma con ellos: vuelve a la pantalla inicial del portal (todos los proyectos) y espera a que carguen.</div>'; return; }
  const C = gpCalcula();
  // v1.447: dentro del proyecto («Aconex»): solo «Registro ACONEX» y «Alertas propuestas», del proyecto; otra pestaña (p. ej. la
  // evidencia de una alerta) se abre en la ventana completa de la gestion
  const dk = GP.dock;
  if (dk && !GP_DOCK_PESTS.some(([k]) => k === GP.pest)) { const quiere = GP.pest; gpUndock(); GP.pest = quiere; gpAbre(); if (typeof poTablero === 'function') setTimeout(poTablero, 0); return; }
  if (dk) { GP.reg.pid = dk.pid; GP.alert.pid = dk.pid; }
  const enP = (pid) => !dk || pid === dk.pid;
  const nuevas = C.A.filter(a => a.estado === 'nueva' && enP(a.pid)).length, criticos = C.B.anin.filter(x => x.c === 'r').length;
  if (sub) sub.textContent = C.lista.length + ' proyecto(s)' + (c.listo ? '' : ' · trayendo análisis ' + c.hechos + ' de ' + c.total + (c.cual ? ' (' + c.cual + ')' : '') + '...') + ' · hoy ' + gpFechaCorta(C.hoy) + ' · ' + C.semana;
  const n = { bandeja: criticos, alertas: nuevas, registro: C.lista.filter(p => enP(p.pid)).reduce((s, p) => s + p.L.relojes.filter(x => x.k.responde === 'ANIN' && x.k.estado === 'vencida').length, 0) };
  if (GP_SOLO_ADMIN[GP.pest] && !GP.admin) GP.pest = 'ficha';   // v1.440
  $g('gpPests').innerHTML = (dk ? GP_DOCK_PESTS : GP_PESTS.filter(([k]) => !GP_SOLO_ADMIN[k] || GP.admin)).map(([k, t]) => '<button data-gpt="' + k + '" class="' + (GP.pest === k ? 'on' : '') + '"' + (GP_SOLO_ADMIN[k] ? ' title="Solo tú (administrador) ves esta pestaña"' : '') + '>' + t + (n[k] && !dk ? '<span class="n">' + n[k] + '</span>' : '') + '</button>').join('');   // v1.460: dentro del proyecto, sin los numeros
  const f = { ficha: gpPestFicha, bandeja: gpPestBandeja, registro: gpPestRegistro, dash: gpPestDash, alertas: gpPestAlertas, fases: gpPestFases, acuerdos: gpPestAcuerdos, informe: gpPestInforme, codif: gpPestCodif, ajustes: gpPestAjustes }[GP.pest] || gpPestFicha;
  const y = cuerpo.scrollTop;
  try { cuerpo.innerHTML = gpOdBanner() + f(C); } catch (e) { cuerpo.innerHTML = '<div class="gpAviso gpMal">No se pudo armar esta pestaña: ' + gpEsc(e.message) + '</div>'; }   // v1.439: + el aviso de la carpeta de OneDrive
  cuerpo.scrollTop = y;
  gpZoomRefresca();
}

/* ---- gráficos: los de siempre del portal (poBarras / poLinea), con su clic y su «ver en grande» aquí ---- */
const gpColorSem = (k) => ({ Rojo: GP_COLOR.r, 'Ámbar': GP_COLOR.a, Verde: GP_COLOR.v, 'Sin datos': GP_COLOR.n })[k] || '#3b7dd8';
function gpZoomAbre(id) {
  GP.zoom = id;
  let m = $g('gpZoom');
  if (!m) m = gpModal('', '', [], { id: 'gpZoom', ancho: 'min(1100px,94vw)', alto: 'min(720px,86vh)', alCerrar: () => { GP.zoom = null; } }).el;
  gpZoomRefresca();
}
function gpZoomRefresca() {
  const m = $g('gpZoom'); if (!m || !GP.zoom) return;
  const c = document.querySelector('#gpCuerpo [data-caja="' + GP.zoom + '"]');
  if (!c) { m.remove(); GP.zoom = null; return; }
  const copia = c.cloneNode(true), h = copia.querySelector('h2'), t = h ? (h.querySelector('span') || h).textContent : '';
  if (h) h.remove();
  m.querySelector('.gpCab b').textContent = t;
  m.querySelector('.gpMc').innerHTML = copia.innerHTML;
}

/* ---- 1. Estado del portafolio ---- */
function gpFlecha(fl, semana) {
  return fl ? '<span class="gpFl ' + fl + '" title="' + ({ mejor: 'Mejor', peor: 'Peor', igual: 'Igual' })[fl] + ' que la semana ' + gpEsc(semana || '') + '">' + ({ mejor: '\u25B2', peor: '\u25BC', igual: '=' })[fl] + '</span>' : '';
}
function gpCelda(p, k, prev) {
  const x = p.i[k], fl = prev && prev.i && prev.i[k] ? gpTendencia(x, prev.i[k], k) : '';
  const fle = gpFlecha(fl, prev && prev.semana);
  const on = GP.sel && GP.sel.pid === p.pid && GP.sel.ind === k ? ' on' : '';
  return '<td class="gpC' + on + '" data-gpev="' + gpEsc(p.pid + '|' + k) + '" title="' + gpEsc(GP_COLOR_TXT[x.c] + ' · ' + x.tip + ' — clic: ver la evidencia') + '"><i class="gpDot" style="background:' + GP_COLOR[x.c] + '"></i>' + gpEsc(x.txt) + fle +
    (x.sub ? '<div class="gpSubC">' + gpEsc(x.sub) + '</div>' : '') + '</td>';   // v1.438: (incidencias: donde se cargan)
}
function gpPestFicha(C) {
  const F = GP.ficha, lista = C.lista;
  const fotoSel = F.semana ? C.D.fotos.find(f => f.semana === F.semana) : null;
  const pasa = (p) => (!F.g || GP_COLOR_TXT[p.g] === F.g) && (!F.ind || p.i[F.ind].c === 'r') && (!fotoSel || (fotoSel.proyectos[p.pid] && fotoSel.proyectos[p.pid].g === 'r'));
  const cuenta = {}; for (const p of lista) cuenta[GP_COLOR_TXT[p.g]] = (cuenta[GP_COLOR_TXT[p.g]] || 0) + 1;
  const ordenSem = {}; for (const k of ['Rojo', 'Ámbar', 'Verde', 'Sin datos']) if (cuenta[k]) ordenSem[k] = cuenta[k];
  const rojos = {}; for (const [k, nmb] of GP_IND) rojos[nmb] = lista.filter(p => p.i[k].c === 'r').length;
  const fotos = C.D.fotos.slice(-26);
  let h = '<div class="gpKpis">' +
    '<div class="gpKpi" data-gpir="ficha|Rojo"><b style="color:' + GP_COLOR.r + '">' + (cuenta.Rojo || 0) + '</b><span>proyectos en rojo</span></div>' +
    '<div class="gpKpi" data-gpir="ficha|Ámbar"><b style="color:' + GP_COLOR.a + '">' + (cuenta['Ámbar'] || 0) + '</b><span>en ámbar</span></div>' +
    '<div class="gpKpi" data-gpir="ficha|Verde"><b style="color:' + GP_COLOR.v + '">' + (cuenta.Verde || 0) + '</b><span>en verde</span></div>' +
    '<div class="gpKpi" data-gpir="bandeja|"><b>' + C.B.anin.length + '</b><span>le toca a ANIN · ' + C.B.anin.filter(x => x.c === 'r').length + ' críticos</span></div>' +
    '<div class="gpKpi" data-gpir="bandeja|contr"><b>' + C.B.contr.length + '</b><span>vencido del contratista</span></div>' +
    '<div class="gpKpi" data-gpir="bandeja|sup"><b>' + C.B.sup.length + '</b><span>vencido de la supervisión</span></div>' +
    '<div class="gpKpi" data-gpir="alertas|"><b>' + C.A.filter(a => a.estado === 'nueva').length + '</b><span>alertas propuestas por revisar</span></div></div>';
  h += '<div class="gpGraf">' + poBarras(ordenSem, 'Proyectos por estado global (clic: filtra la tabla)', gpColorSem, { id: 'gp-sem', sel: F.g, orden: false }) +
    poBarras(rojos, 'Dónde están los rojos (clic: los proyectos en rojo en ese indicador)', () => GP_COLOR.r, { id: 'gp-rojos', sel: F.ind ? (GP_IND.find(x => x[0] === F.ind) || [])[1] : null, orden: false, todas: true }) +
    (fotos.length >= 2 ? poLinea(fotos.map(f => ({ fecha: f.semana, r: Object.values(f.proyectos).filter(x => x.g === 'r').length, a: Object.values(f.proyectos).filter(x => x.g === 'a').length })),
      [{ nombre: 'En rojo', color: GP_COLOR.r, val: s => s.r }, { nombre: 'En ámbar', color: GP_COLOR.a, val: s => s.a }], 'Tendencia semanal (clic en una semana: los que estaban en rojo)', { id: 'gp-tend', selI: F.semana ? fotos.findIndex(f => f.semana === F.semana) : null })
      : '<div class="caja"><h2><span>Tendencia semanal</span></h2><div class="gpHint">La tendencia aparece desde la segunda semana: cada semana se guarda sola una «foto» de los semáforos (' + C.D.fotos.length + ' guardada' + (C.D.fotos.length === 1 ? '' : 's') + ').</div></div>') + '</div>';
  const chips = [];
  if (F.g) chips.push('estado global: ' + F.g); if (F.ind) chips.push('rojo en ' + (GP_IND.find(x => x[0] === F.ind) || [])[1]); if (fotoSel) chips.push('en rojo la semana ' + F.semana);
  if (chips.length) h += '<div class="gpBar"><span class="gpChip">Filtro: ' + gpEsc(chips.join(' · ')) + ' <button data-gpa="fichaQuita">Quitar</button></span></div>';
  h += '<div style="overflow:auto"><table class="gpT"><tr><th>Proyecto</th><th>Global</th>' + GP_IND.map(([, nmb, tip]) => '<th title="' + gpEsc(tip) + '">' + nmb + '</th>').join('') + '<th>Análisis</th></tr>';
  for (const p of lista) {
    const prev = gpFotoAnterior(C.D.fotos, p.pid, C.semana), pv = prev ? Object.assign({ semana: prev.semana }, prev.proyectos[p.pid]) : null;
    h += '<tr class="' + (pasa(p) ? '' : 'gpOff') + '"><td><a href="#" data-gpproy="' + gpEsc(p.pid) + '" title="Abrir este proyecto en el portal">' + gpEsc(p.nombre) + '</a></td>' +
      '<td style="white-space:nowrap"><i class="gpDot" style="background:' + GP_COLOR[p.g] + '"></i>' + GP_COLOR_TXT[p.g] + (pv ? gpFlecha(gpTendencia({ c: p.g, v: null }, { c: pv.g, v: null }, 'g'), pv.semana) : '') + '</td>' +
      GP_IND.map(([k]) => gpCelda(p, k, pv)).join('') + '<td class="gpHint" style="white-space:nowrap" title="Fecha del análisis guardado">' + gpFechaCorta(p.fecha) + (p.edad > 7 ? ' <span class="gpMal" title="El análisis tiene más de una semana: actualízalo para que el estado sea el de hoy">(' + p.edad + ' d)</span>' : '') + '</td></tr>';
  }
  h += '</table></div><div class="gpHint" style="margin-top:6px">Clic en un semáforo: su evidencia. \u25B2 mejor / \u25BC peor / = igual que la semana anterior. El global es el peor de los siete. Los umbrales se cambian en «Ajustes».</div>';
  if (GP.sel) h += gpEvidencia(C, GP.sel.pid, GP.sel.ind);
  return h;
}
function gpTablaSimple(cab, filas, vacio) {
  if (!filas.length) return '<div class="gpHint">' + (vacio || 'Nada.') + '</div>';
  return '<div style="max-height:340px;overflow:auto"><table class="gpT"><tr>' + cab.map(c => '<th>' + c + '</th>').join('') + '</tr>' + filas.map(f => '<tr>' + f.map(c => '<td>' + c + '</td>').join('') + '</tr>').join('') + '</table></div>';
}
function gpEvidencia(C, pid, k) {
  const p = C.lista.find(x => x.pid === pid); if (!p) return '';
  const x = p.i[k], L = p.L, nmb = (GP_IND.find(z => z[0] === k) || [])[1], U = C.D.cfg.umbrales;
  let h = '<div class="gpEv" id="gpEvidencia"><h3><i class="gpDot" style="background:' + GP_COLOR[x.c] + '"></i>' + gpEsc(p.nombre) + ' — ' + gpEsc(nmb) + ': ' + gpEsc(x.txt) +
    ' <button data-gpa="evCierra" style="float:right;font-size:12px">Cerrar</button><button data-gpproy="' + gpEsc(pid) + '" style="float:right;font-size:12px;margin-right:6px">Abrir el proyecto</button></h3><div class="gpHint">' + gpEsc(x.tip) + '</div>';
  if (k === 'plazo') {
    if (L.es && L.cal) h += '<div class="gpForm">día 0 = ' + gpEsc(L.cal.dia0) + ' · hoy t = ' + gpEsc(L.cal.hoyT) + ' días · aprobados = ' + gpEsc(L.cal.totalAp) + ' · plan: ' + gpEsc(L.plan.total) + ' entregables al ' + gpEsc(L.plan.fin) + ' (T = ' + gpEsc(L.es.tFin) + ' días)<br>' +
      'ES = mín(T, T·aprobados/total) = mín(' + L.es.tFin + ', ' + L.es.tFin + '·' + L.cal.totalAp + '/' + L.plan.total + ') = ' + gpNum(L.es.es, 1) + ' días<br>' +
      'SPI(t) = ES / t hoy = ' + gpNum(L.es.es, 1) + ' / ' + L.cal.hoyT + ' = <b>' + (L.es.spi || 0).toFixed(2) + '</b> · fin estimado IEAC(t) = día 0 + T/SPI = <b>' + (gpFechaCorta(L.es.ieac) || '—') + '</b></div>' +
      '<div class="gpHint">Ritmo de las últimas 4 semanas: ' + gpNum((L.vel || 0) * 7, 1) + ' aprobados por semana. Es el mismo cálculo de la Curva S del reporte del proyecto (Earned Schedule). Verde ≥ ' + U.spiV + ', ámbar ≥ ' + U.spiA + '.</div>';
    if (L.hitos.length) h += gpTablaSimple(['Hito', 'Fecha', 'En'], L.hitos.map(hh => [gpEsc(hh.c), gpFechaCorta(hh.f), (gpDias(C.hoy, hh.f) >= 0 ? gpDias(C.hoy, hh.f) + ' días' : 'pasó')]));
    if (!L.plan) h += '<div class="gpAviso">Sin plan no hay SPI. El plan (total de entregables y fecha fin, y los hitos) se pone en el reporte del proyecto: «Estimación de avance y estado de documentos» → Curva S.</div>';
  } else if (k === 'entregables') {
    h += '<div class="gpForm">tasa de rechazo = archivos rechazados / archivos revisados = ' + L.met.re + ' / ' + L.met.arch + ' = <b>' + (L.met.pctRe == null ? '—' : gpNum(L.met.pctRe, 1) + ' %') + '</b><br>' +
      'aprobación a la primera = flujos en ronda 1 / flujos con ronda = ' + L.met.r1 + ' / ' + (L.met.r1 + L.met.r2) + ' = <b>' + (L.met.pct1 == null ? '—' : L.met.pct1 + ' %') + '</b></div><div class="gpHint">Las mismas métricas de documentación del reporte (ISO 19650-2). Verde ≤ ' + U.rechV + ' %, ámbar ≤ ' + U.rechA + ' %.</div>';
  } else if (k === 'incid') {
    h += gpEvIncid(C, p);
  } else if (k === 'anin') {
    h += '<h3 style="margin-top:10px">Revisiones con ANIN como próxima acción (' + L.flujosAnin.length + ', ' + L.flujosAninVenc.length + ' vencidas)</h3>' +
      gpTablaSimple(['Flujo', 'Plantilla', 'Próxima acción', 'Creado', 'Vencimiento'], L.flujosAnin.slice(0, 60).map(f => [gpEsc(f.n), gpEsc(f.w), gpEsc(f.a), gpFechaCorta(f.f), '<span class="' + (f.v === 'Vencidos' ? 'gpMal' : '') + '">' + gpEsc(f.v) + '</span>']), 'Ninguna.') +
      '<h3 style="margin-top:10px">Incidencias por verificar (' + L.porVerificar.length + ')</h3>' +
      gpTablaSimple(['N.º', 'Título', 'Estado', 'Verifica', 'Esperando'], L.porVerificar.slice(0, 60).map(i => ['#' + gpEsc(i.n), gpEsc(i.ti), gpEsc(i.e), gpEsc(i.o), i.espera == null ? '—' : i.espera + ' días']), 'Ninguna.') +
      '<div class="gpHint">Quiénes son de ANIN se ajusta en «Ajustes» (por defecto, quienes crean incidencias: los revisores).</div>';
  } else if (k === 'contractual' || k === 'contrPsc') {
    const cto = k === 'contrPsc' ? 'PSC' : 'ECC';   // v1.439: los relojes de ese contrato
    h += '<div class="gpHint">Contrato ' + gpEsc(GP_CONTRATOS[cto].titulo) + '. Los plazos por defecto son los del NEC4 ' + cto + ' y se ajustan en «Ajustes».</div>' +
      gpTablaSimple(['Tipo', 'Ref.', 'Asunto', 'De → responde', 'Vence', 'Reloj'], L.relojes.filter(z => z.k.contrato === cto).map(z => [gpEsc((GP_TIPOS[z.r.tipo] || GP_TIPOS.otro).nombre), gpEsc(z.r.ref), gpEsc(z.r.asunto), gpEsc(z.r.de) + ' → ' + gpEsc(z.k.responde || '—'), gpFechaCorta(z.k.vence),
      '<i class="gpDot" style="background:' + GP_COLOR[GP_RELOJ_C[z.k.estado]] + '"></i>' + GP_RELOJ_TXT[z.k.estado] + (z.k.dias != null ? ' (' + z.k.dias + ' d)' : '')]), 'Sin comunicaciones del contrato ' + cto + ' en el registro de este proyecto: se agregan en «Registro contractual NEC» (o al importar el Excel de Aconex).');
  } else if (k === 'actividad') {
    h += gpTablaSimple(['Archivo', 'Carpeta', 'Fecha', 'Quién'], L.ultArchivos.map(f => [gpEsc(f.nombre), gpEsc(f.ruta || ''), gpFechaCorta(String(f.fUlt || f.fPrim || '').slice(0, 10)), gpEsc(f.quienUlt || f.quien || '')]), 'Sin archivos con fecha.');
  }
  return h + '</div>';
}

/*
 * v1.438: la evidencia de «Incidencias»: las abiertas del contratista (o todas) con su antigüedad, su impacto (del texto) y dónde
 * se cargan; tres graficos que filtran la lista con un clic (y se ven en grande) y la lista a Excel.
 */
function gpIncFilasVista(p) {
  const Li = p.L.inc;
  if (GP.incEv.ver !== 'todas') return Li.abiertas;
  if (!Li.todas) {   // (todas, solo cuando se piden: con miles de incidencias, el texto de cada una se lee una vez)
    const g = (gpProyectosCargados().find(x => x.id === p.pid) || {}).g || {};
    Li.todas = (g.incid || []).filter(x => String(x.e || '') !== 'Borrador').map(x => gpIncFila(x, Li.corte, Li.IP, Li.ub, Li.riP))
      .sort((a, b) => (a.cerrada - b.cerrada) || GP_IMPACTOS.indexOf(a.imp.nivel) - GP_IMPACTOS.indexOf(b.imp.nivel) || (b.edad == null ? -1 : b.edad) - (a.edad == null ? -1 : a.edad));
  }
  return Li.todas;
}
function gpEvIncid(C, p) {
  const L = p.L, Li = L.inc, U = C.D.cfg.umbrales, E = GP.incEv;
  if (!Li || !Li.total) return '<div class="gpHint">El análisis de este proyecto no trae incidencias.</div>';
  const todas = gpIncFilasVista(p);
  const pasa = (r, sin) => (sin === 'ant' || !E.ant || r.tramo === E.ant) && (sin === 'imp' || !E.imp || r.imp.nivel === E.imp) && (sin === 'carga' || !E.carga || r.carga === E.carga);
  const cuenta = (campo, orden, sin) => { const o = {}; for (const k of orden) o[k] = 0; for (const r of todas) if (pasa(r, sin)) { const k = campo(r); o[k] = (o[k] || 0) + 1; } for (const k of Object.keys(o)) if (!o[k] && !orden.slice(0, 5).includes(k)) delete o[k]; return o; };
  const tramos = GP_INC_TRAMOS.map(x => x[0]).concat(['Sin fecha'], E.ver === 'todas' ? ['Cerrada'] : []);
  const pc = Li.abiertas.length ? Math.round(1000 * Li.antiguas.length / Li.abiertas.length) / 10 : 0;
  let h = '<div class="gpForm">abiertas en manos del contratista = <b>' + Li.abiertas.length + '</b> · con más de ' + Li.dias + ' días desde que se crearon (al <b>' + gpFechaCorta(Li.corte) + '</b>, fecha de los datos) = <b>' + Li.antiguas.length +
    '</b> (' + gpNum(pc, pc % 1 ? 1 : 0) + ' %) → verde ≤ ' + U.incAntV + ' %, ámbar ≤ ' + U.incAntA + ' %<br>de alto impacto abiertas = <b>' + Li.alto.length + '</b>, con más de ' + Li.dias + ' días = <b>' + Li.altoAnt.length + '</b> → ámbar desde ' + U.incAltoA + ', rojo desde ' + U.incAltoR +
    '<br>dónde se cargan (las ' + Li.total + ' del proyecto): ' + GP_CARGAS.filter(k => Li.porCarga[k]).map(k => k.toLowerCase() + ' <b>' + Li.porCarga[k] + '</b> (' + Math.round(100 * Li.porCarga[k] / Li.total) + ' %)').join(' · ') + '</div>';
  h += '<div class="gpBar"><label class="gpHint">Ver:</label><select data-gpf="incVer"><option value="abiertas"' + (E.ver !== 'todas' ? ' selected' : '') + '>Abiertas del contratista (' + Li.abiertas.length + ')</option><option value="todas"' + (E.ver === 'todas' ? ' selected' : '') + '>Todas las incidencias (' + Li.total + ')</option></select>' +
    '<button data-gpa="incExcel" title="La lista que se ve, con su impacto y su porqué, a Excel">Exportar a Excel</button></div>';
  h += '<div class="gpGraf">' + poBarras(cuenta(r => r.tramo, tramos, 'ant'), 'Antigüedad: días abierta (clic: filtra la lista)', (k) => k === 'Cerrada' ? GP_COLOR.v : k === 'Sin fecha' ? GP_COLOR.n : /^(0|16)/.test(k) ? '#3b7dd8' : /^31/.test(k) ? GP_COLOR.a : GP_COLOR.r, { id: 'gp-ia', sel: E.ant, orden: false, todas: true }) +
    poBarras(cuenta(r => r.imp.nivel, GP_IMPACTOS, 'imp'), 'Impacto, leído del texto (clic: filtra)', (k) => GP_IMP_COLOR[k], { id: 'gp-ii', sel: E.imp, orden: false, todas: true }) +
    poBarras(cuenta(r => r.carga, GP_CARGAS, 'carga'), '¿Dónde se cargan? (clic: filtra)', (k) => GP_CARGA_COLOR[k], { id: 'gp-ic', sel: E.carga, orden: false, todas: true }) + '</div>';
  const chips = []; if (E.ant) chips.push('antigüedad: ' + E.ant); if (E.imp) chips.push('impacto: ' + E.imp); if (E.carga) chips.push('se carga en: ' + E.carga);
  if (chips.length) h += '<div class="gpBar"><span class="gpChip">Filtro: ' + gpEsc(chips.join(' · ')) + ' <button data-gpa="incQuita">Quitar</button></span></div>';
  const vis = todas.filter(r => pasa(r)), tope = E.mas ? vis.length : 150;
  const porque = (r) => (r.imp.conTxt.length ? 'contractual: «' + r.imp.conTxt.slice(0, 3).join('», «') + '»' : '') + (r.imp.conTxt.length && r.imp.camTxt.length ? ' · ' : '') + (r.imp.camTxt.length ? 'cambio: «' + r.imp.camTxt.slice(0, 2).join('», «') + '»' : '');
  h += gpTablaSimple(['N.º', 'Título', 'Impacto', 'Por qué', 'Se carga en', 'Estado', 'Asignada a', 'Creada', 'Días abierta'], vis.slice(0, tope).map(r => ['#' + gpEsc(r.x.n), gpEsc(r.x.ti) + (r.x.d ? '<div class="gpHint">' + gpEsc(String(r.x.d).slice(0, 160)) + (String(r.x.d).length > 160 ? '…' : '') + '</div>' : ''),
    '<i class="gpDot" style="background:' + GP_IMP_COLOR[r.imp.nivel] + '"></i>' + r.imp.nivel, '<span class="gpHint">' + gpEsc(porque(r)) + '</span>',
    gpEsc(r.carga) + (r.cargaPor ? '<div class="gpHint">' + gpEsc(r.cargaPor) + '</div>' : '') + ((Li.ub && Li.ub.get && Li.ub.get(r.x)) ? '<div class="gpHint">' + gpEsc(String(Li.ub.get(r.x).nombre || '').slice(0, 60)) + '</div>' : ''),
    gpEsc(r.x.e), gpEsc(r.x.a), gpFechaCorta(r.x.f), r.cerrada ? '<span class="gpHint">cerrada (' + (r.edad == null ? '—' : r.edad + ' d') + ')</span>' : r.edad == null ? '—' : '<span class="' + (r.edad > Li.dias ? 'gpMal' : '') + '">' + r.edad + '</span>']),
    E.ver === 'todas' ? 'Ninguna con este filtro.' : 'Ninguna incidencia abierta en manos del contratista' + (chips.length ? ' con este filtro.' : '.')).replace('max-height:340px', 'max-height:480px');
  if (vis.length > tope) h += '<div class="gpBar"><span class="hint">Se ven ' + tope + ' de ' + vis.length + '.</span><button data-gpa="incMas">Mostrar todas</button></div>';
  h += '<div class="gpHint" style="margin-top:6px">El <b>impacto</b> se lee del título y la descripción, no del campo «Criticidad»: <b>Alto</b> = referencia contractual y cambio fuerte al diseño; <b>Medio</b> = solo una de las dos; <b>Bajo</b> = ninguna. ' +
    'Lo contractual: las palabras de «Contractuales» de las reglas de la Relación de incidencias' + (Li.IP && Li.IP.deReglas ? '' : ' (aún no leídas: se usa lo mínimo)') + ' y las de «Ajustes»; los cambios fuertes, los de «Ajustes». ' +
    '<b>Se carga en</b>: el archivo de cada incidencia en el análisis, con el tipo de documento de la Relación de incidencias; en un modelo, la chincheta en una hoja 2D cuenta como plano. ' +
    'La antigüedad va desde que se creó hasta la fecha de los datos (la del análisis guardado): actualiza el análisis para que sea la de hoy.</div>';
  return h;
}

/* ---- 2. Le toca a ANIN ---- */
function gpPestBandeja(C) {
  const S = GP.band, todos = S.lado === 'contr' ? C.B.contr : S.lado === 'sup' ? C.B.sup : C.B.anin;
  const vis = todos.filter(x => (!S.tipo || x.tipo === S.tipo) && (!S.pid || x.nombre === S.pid));
  const porP = {}, porT = {}; for (const x of todos) { if (!S.tipo || x.tipo === S.tipo) porP[x.nombre] = (porP[x.nombre] || 0) + 1; if (!S.pid || x.nombre === S.pid) porT[x.tipo] = (porT[x.tipo] || 0) + 1; }
  let h = '<div class="gpBar"><button data-gpa="bandLado|anin" class="' + (S.lado !== 'contr' ? 'gpPrim' : '') + '">Le toca a ANIN (' + C.B.anin.length + ')</button>' +
    '<button data-gpa="bandLado|contr" class="' + (S.lado === 'contr' ? 'gpPrim' : '') + '">Le toca al contratista — vencido (' + C.B.contr.length + ')</button>' +
    '<button data-gpa="bandLado|sup" class="' + (S.lado === 'sup' ? 'gpPrim' : '') + '">Le toca a la supervisión — vencido (' + C.B.sup.length + ')</button>' +
    '<span class="hint">' + (S.lado === 'contr' ? 'Incidencias de alto impacto y revisiones vencidas en manos del contratista, plazos contractuales suyos (ECC) vencidos y acuerdos vencidos.' :
      S.lado === 'sup' ? 'Plazos contractuales de la supervisión (PSC) vencidos y acuerdos de la supervisión vencidos.' :
      'Revisiones con ANIN como próxima acción, incidencias por verificar, plazos contractuales que ANIN debe responder y acuerdos de ANIN.') + '</span>' +
    '<button data-gpa="bandExcel" style="margin-left:auto">Exportar a Excel</button></div>';
  if (S.tipo || S.pid) h += '<div class="gpBar"><span class="gpChip">Filtro: ' + gpEsc([S.pid, S.tipo].filter(Boolean).join(' · ')) + ' <button data-gpa="bandQuita">Quitar</button></span></div>';
  h += '<div class="gpGraf">' + poBarras(porP, 'Por proyecto (clic: filtra)', () => (S.lado === 'contr' || S.lado === 'sup' ? GP_COLOR.r : '#3b7dd8'), { id: 'gp-bp', sel: S.pid, todas: true }) +
    poBarras(porT, 'Por tipo (clic: filtra)', () => '#7a5cc4', { id: 'gp-bt', sel: S.tipo, todas: true }) + '</div>';
  h += gpTablaSimple(['Estado', 'Proyecto', 'Tipo', 'Qué', 'Quién', 'Desde', 'Vence'], vis.slice(0, 500).map(x => ['<span style="white-space:nowrap"><i class="gpDot" style="background:' + GP_COLOR[x.c] + '"></i>' + gpEsc(x.estado) + '</span>',
    gpEsc(x.nombre), gpEsc(x.tipo) + (x.det ? '<div class="gpHint">' + gpEsc(x.det) + '</div>' : ''), gpEsc(String(x.que).slice(0, 220)), gpEsc(x.quien || ''), gpFechaCorta(x.desde), gpFechaCorta(x.vence) + (x.dias != null && x.vence ? ' <span class="gpHint">(' + x.dias + ' d)</span>' : '')]),
    S.lado === 'contr' ? 'El contratista no tiene nada vencido.' : S.lado === 'sup' ? 'La supervisión no tiene nada vencido.' : 'Nada pendiente de ANIN.').replace('max-height:340px', 'max-height:none');
  if (vis.length > 500) h += '<div class="gpHint">Se muestran 500 de ' + vis.length + '; exporta a Excel para verlos todos.</div>';
  return h;
}

/* ---- 3. Registro contractual NEC ---- */
function gpProyOpciones(C, sel, conVacio) {
  return (conVacio ? '<option value="">' + gpEsc(conVacio) + '</option>' : '') + C.lista.map(p => '<option value="' + gpEsc(p.pid) + '"' + (p.pid === sel ? ' selected' : '') + '>' + gpEsc(p.nombre) + '</option>').join('');
}
/*
 * v1.445 — EL REGISTRO EN EL FORMATO DEL DOCUMENT CONTROL (Erick, 5/11/2026: «adecuarlo al formato que tiene mi DC transversal... para ECC
 * el formato es el mismo, ya que solo se llena la columna ECC... y que podamos filtrar la información por meses»). Su reporte de Aconex:
 * la hoja DATA con 12 columnas ((PSC) Contrato, (ECC) Contrato, Tipo, No. de correo, Asunto, Fecha, Vencimiento, De, De organización,
 * Destinatarios, Para organización, Estatus) y la hoja RESUMEN con tres tablas (por organización, por tipo y por responsable) contra el
 * estatus. El registro se ve y se exporta asi, con el MES de cada correo (su fecha) como filtro, y conserva el reloj del NEC4 (la columna
 * «Reloj NEC» y la hoja «RELOJ NEC» del Excel).
 */
const GP_DC_COLS = ['(PSC) Contrato', '(ECC) Contrato', 'Tipo', 'No. de correo', 'Asunto', 'Fecha', 'Vencimiento', 'De', 'De organización', 'Destinatarios', 'Para organización', 'Estatus'];
const GP_DC_ANCHOS = [79.7, 14.7, 46.6, 25.9, 231.1, 11.6, 13.3, 22.6, 42.1, 29.1, 42.1, 10.3];   // (los de su archivo)
const GP_DC_CAMPOS = ['deNombre', 'deOrg', 'para', 'paraOrg', 'ctoNombre', 'cto2', 'cto2Nombre'];   // v1.455: + el otro contrato
const GP_ANIN_ORG = 'AUTORIDAD NACIONAL DE INFRAESTRUCTURA';
const GP_ESTATUS = ['Pendiente', 'Vencido', 'Respondido', 'Cerrado', 'N/A'];
const GP_MES_TXT = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];   // (como las escribe Aconex: 23-oct-2026)
const GP_DC_RESUMEN = [['org', 'POR ORGANIZACIÓN', 10, 'gp-pvo'], ['tipoA', 'POR TIPO', 2, 'gp-pvt'], ['resp', 'POR RESPONSABLE', 9, 'gp-pvr']];   // (sus filas: Para organización, Tipo y Destinatarios)
/**
 * v1.455 — LA SUPERVISION (Erick, 09/11/2026: «mi DC ha elaborado esos cuadros para reportar y hay información de la supervisión»). El reporte
 * del document control trae la hoja del contratista («DATA CONT») y la de la supervision («Super»); la retroalimentacion va en las dos (lleva
 * los dos contratos). Una comunicacion puede ir en los dos contratos: cuenta en los dos. Con las dos en lo que se ve, el resumen es como el
 * del document control: «POR ORGANIZACIÓN», «POR TIPO» y «POR RESPONSABLE» del contratista y «SUPERVISIÓN» (por «Para organización»).
 */
function gpCtosDe(r, k) { const c = (k && k.contrato) || gpContratoDe(r); return r && (r.cto2 === 'ECC' || r.cto2 === 'PSC') && r.cto2 !== c ? [c, r.cto2] : [c]; }
/** ¿Lo que se ve trae del contratista (ECC) y de la supervision (PSC)? filas = [{ r, k }]. Pura. */
/** v1.455: los proyectos con comunicaciones del contratista (ECC): en ellos el PSC es el de la supervision. En un proyecto que solo tiene PSC
 * (el consultor que diseña, como el reporte PSC del document control), el PSC es el contrato principal y va en las tablas de siempre. Pura. */
function gpDcPidsEcc(regs) { const s = new Set(); for (const r of regs || []) if (r && gpCtosDe(r).includes('ECC')) s.add(r.pid); return s; }
/** v1.455: de que lado del reporte del document control va una comunicacion: c, el del contrato principal («DATA CONT» y las tres tablas del
 * RESUMEN); s, el de la supervision («Super» y «SUPERVISION»). La que va en los dos contratos, en los dos. Sin pe, el PSC es la supervision. Pura. */
function gpDcLado(ctos, pid, pe) { const p = ctos.includes('PSC'), s = p && (!pe || pe.has(pid)); return { c: ctos.includes('ECC') || (p && !s), s }; }
/** v1.455: hay comunicaciones de los dos lados (el resumen y el Excel van como los del document control). Pura. */
function gpDcMixto(filas) { let c = false, s = false; for (const z of filas || []) { const l = z.lado || gpDcLado(z.ctos || gpCtosDe(z.r, z.k), z.r ? z.r.pid : '', null); if (l.c) c = true; if (l.s) s = true; if (c && s) return true; } return false; }
const GP_DC_SUPER = ['org', 'SUPERVISION', 10, 'gp-pvs'];   // (la tabla de la supervision del document control: por «Para organización»)
const GP_NEC_COLS = ['Proyecto', 'Contrato', 'Tipo', 'Cláusula NEC4', 'Ref.', 'Asunto', 'De', 'Responde', 'Fecha', 'Conocimiento', 'Plazo (d)', 'Vence', 'Respondido', 'Cerrado', 'Reloj', 'Días', 'Notas', 'Origen', 'Registró'];
/** AAAA-MM-DD como la escribe Aconex (23-oct-2026), o ''. Pura. */
function gpFechaDC(f) { const t = String(f || ''); return /^\d{4}-\d{2}-\d{2}/.test(t) ? t.slice(8, 10) + '-' + GP_MES_TXT[+t.slice(5, 7) - 1] + '-' + t.slice(0, 4) : ''; }
/** El mes (AAAA-MM) de una fecha, o ''. Pura. */
function gpMesDe(f) { const t = String(f || ''); return /^\d{4}-\d{2}/.test(t) ? t.slice(0, 7) : ''; }
/** El mes AAAA-MM de «oct-2026» ('' para «(sin fecha)»). Pura. */
function gpMesDeTxt(t) { const m = /^([a-z]{3})-(\d{4})$/.exec(String(t || '')), i = m ? GP_MES_TXT.indexOf(m[1]) : -1; return i >= 0 ? m[2] + '-' + String(i + 1).padStart(2, '0') : ''; }
/** Un mes AAAA-MM en palabras (oct-2026); sin mes, «(sin fecha)». Pura. */
function gpMesTxt(m) { return /^\d{4}-\d{2}$/.test(String(m || '')) ? GP_MES_TXT[+String(m).slice(5, 7) - 1] + '-' + String(m).slice(0, 4) : '(sin fecha)'; }
/**
 * El «Estatus» del formato: Respondido o Cerrado si ya se respondio o cerro (aqui o en Aconex); N/A si Aconex dice que no pide respuesta;
 * si no, Vencido o Pendiente por su vencimiento a hoy (como Aconex: vencido = paso su fecha sin respuesta). Pura.
 */
function gpEstatusDC(r, k, hoy) {
  if (r.cerrado) return 'Cerrado';
  if (r.respondido) return 'Respondido';
  const ea = r.estadoAconex || '';
  if (ea === 'Respondido' || ea === 'Cerrado' || ea === 'N/A') return ea;
  const v = r.vence || (k && k.vence) || '';
  if (v) return v < hoy ? 'Vencido' : 'Pendiente';
  return ea === 'Vencido' ? 'Vencido' : 'Pendiente';
}
/** Lo que el registro sabe de cada proyecto y contrato: el nombre del contrato en Aconex y la organizacion de la contraparte (las mas frecuentes). Pura. */
function gpDcContexto(registro, proys) {
  const cto = new Map(), org = new Map();
  const suma = (m, k, v) => { if (!v) return; const x = m.get(k) || new Map(); x.set(v, (x.get(v) || 0) + 1); m.set(k, x); };
  for (const r of registro || []) {
    const k = r.pid + '|' + gpContratoDe(r, (proys || {})[r.pid]);
    suma(cto, k, r.ctoNombre);
    for (const o of [r.deOrg, r.paraOrg]) for (const x of String(o || '').split(';').map(s => s.trim())) if (x && gpLadoDe(x, '', null) !== 'ANIN') suma(org, k, x);
  }
  const mejor = (m) => new Map([...m].map(([k, x]) => [k, [...x].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0]), 'es'))[0][0]]));
  return { cto: mejor(cto), org: mejor(org) };
}
/**
 * Una comunicacion del registro como fila del formato (sus 12 columnas; las fechas en AAAA-MM-DD). Lo que el registro no trae (lo escrito
 * a mano, o lo importado antes de la v1.445) se completa con lo que se sabe: el contrato y la organizacion de la contraparte del mismo
 * proyecto, y ANIN. Pura.
 */
function gpFilaDC(r, k, X, nombreProy, hoy) {
  const cto = k.contrato, clave = r.pid + '|' + cto, cn = r.ctoNombre || X.cto.get(clave) || nombreProy || '';
  const orgDe = (lado) => (!lado ? '' : lado === 'ANIN' ? GP_ANIN_ORG : X.org.get(clave) || lado);
  const t = GP_TIPOS[r.tipo] || GP_TIPOS.otro;
  const otro = r.cto2 && r.cto2 !== cto ? r.cto2Nombre || X.cto.get(r.pid + '|' + r.cto2) || '' : '';   // (v1.455: la que tambien va en el otro contrato)
  return [cto === 'PSC' ? cn : r.cto2 === 'PSC' ? otro : '', cto === 'ECC' ? cn : r.cto2 === 'ECC' ? otro : '', r.aconexTipo || '(' + cto + ') ' + t.nombre, r.ref || '', r.asunto || '', r.fecha || '', r.vence || k.vence || '',
    r.deNombre || '', r.deOrg || orgDe(r.de), r.para || '', r.paraOrg || orgDe(k.responde), gpEstatusDC(r, k, hoy)];
}
/** La fila de la hoja «RELOJ NEC» (lo que exportaba el registro hasta la v1.444). Pura. */
function gpFilaNEC(r, k, nombreProy) {
  const t = GP_TIPOS[r.tipo] || GP_TIPOS.otro;
  return [nombreProy || r.pid, k.contrato, t.nombre, t.clausula, r.ref, r.asunto, r.de, k.responde, r.fecha, r.conocimiento, k.plazo, k.vence, r.respondido, r.cerrado, GP_RELOJ_TXT[k.estado], k.dias, r.notas, r.origen, r.por];
}
/** Una tabla del RESUMEN: las filas por la columna i del formato contra el estatus, con sus totales. filas = [{ dc }]. Pura. */
function gpPivote(filas, i) {
  const m = new Map(), est = new Set(), tot = {};
  for (const z of filas) { const k = String(z.dc[i] || '(en blanco)'), e = z.dc[11]; est.add(e); const o = m.get(k) || {}; o[e] = (o[e] || 0) + 1; m.set(k, o); tot[e] = (tot[e] || 0) + 1; }
  const cols = GP_ESTATUS.filter(e => est.has(e));
  return { cols, tot, total: filas.length, filas: [...m.entries()].sort((a, b) => a[0].localeCompare(b[0], 'es')).map(([k, o]) => ({ k, n: o, total: cols.reduce((s, e) => s + (o[e] || 0), 0) })) };
}
/**
 * El Excel en el formato del document control: DATA (sus 12 columnas, las fechas como fechas de Excel dd-mmm-yyyy, para filtrar por mes,
 * y el filtro puesto), RESUMEN (sus tres tablas, en sus mismas celdas: B2, y cada una tres filas debajo de la anterior) y RELOJ NEC.
 * filas = [{ dc, nec }]; notas = lo que se eligio (va al costado del resumen). Pura con XL (SheetJS).
 */
function gpLibroDC(XL, filas, notas) {
  const wb = XL.utils.book_new(), serie = (f) => { const t = Date.parse(String(f || '').slice(0, 10) + 'T00:00:00Z'); return isFinite(t) ? t / 86400000 + 25569 : null; };
  // v1.455: con comunicaciones del contratista y de la supervision (filas con ctos), como el reporte del document control: «DATA CONT» y
  // «Super» (la que va en los dos contratos, en las dos), y en el RESUMEN las tres tablas del contratista y la de la supervision
  const lado = (z) => z.lado || (z.ctos ? gpDcLado(z.ctos, '', null) : { c: true, s: false }), conC = (l) => filas.filter(z => lado(z)[l]), mixto = gpDcMixto(filas.map(z => ({ lado: lado(z) })));
  const datos = (lista, nombre) => {
    const ws = XL.utils.aoa_to_sheet([GP_DC_COLS.slice()].concat(lista.map(z => z.dc.map(v => (v == null ? '' : v)))));
    lista.forEach((z, i) => { for (const c of [5, 6]) { const n = serie(z.dc[c]), a = XL.utils.encode_cell({ r: i + 1, c }); if (n == null) delete ws[a]; else ws[a] = { t: 'n', v: n, z: 'dd-mmm-yyyy' }; } });
    ws['!cols'] = GP_DC_ANCHOS.map(w => ({ wch: w })); ws['!autofilter'] = { ref: 'A1:L' + (lista.length + 1) };
    XL.utils.book_append_sheet(wb, ws, nombre);
  };
  if (mixto) { datos(conC('c'), 'DATA CONT'); datos(conC('s'), 'Super'); } else datos(filas, 'DATA');
  const aoa = [], pon = (r, c, v) => { while (aoa.length <= r) aoa.push([]); aoa[r][c] = v; };
  let r = 1;
  for (const [, tit, i, , lista] of GP_DC_RESUMEN.map(x => x.concat([mixto ? conC('c') : filas])).concat(mixto ? [GP_DC_SUPER.concat([conC('s')])] : [])) {
    const P = gpPivote(lista, i), cT = 2 + P.cols.length;
    pon(r, 1, tit); pon(r, 2, 'Etiquetas de columna');
    pon(r + 1, 1, 'Etiquetas de fila'); P.cols.forEach((e, j) => pon(r + 1, 2 + j, e)); pon(r + 1, cT, 'Total general');
    P.filas.forEach((f, q) => { pon(r + 2 + q, 1, f.k); P.cols.forEach((e, j) => { if (f.n[e]) pon(r + 2 + q, 2 + j, f.n[e]); }); pon(r + 2 + q, cT, f.total); });
    const rt = r + 2 + P.filas.length; pon(rt, 1, 'Total general'); P.cols.forEach((e, j) => pon(rt, 2 + j, P.tot[e] || 0)); pon(rt, cT, P.total);
    r = rt + 3;
  }
  (notas || []).forEach((t, q) => pon(1 + q, 9, t));
  const wr = XL.utils.aoa_to_sheet(aoa);
  wr['!cols'] = [{ wch: 4.3 }, { wch: 41.1 }, { wch: 11.1 }, { wch: 9 }, { wch: 12.4 }, { wch: 12 }, { wch: 12 }, { wch: 12 }, { wch: 4 }, { wch: 70 }];
  XL.utils.book_append_sheet(wb, wr, 'RESUMEN');
  const wn = XL.utils.aoa_to_sheet([GP_NEC_COLS.slice()].concat(filas.map(z => (z.nec || []).map(v => (v == null ? '' : v)))));
  XL.utils.book_append_sheet(wb, wn, 'RELOJ NEC');
  return wb;
}
/*
 * v1.452 — EL REPORTE QUE SE VE (Erick, 09/11/2026: «necesito que el reporte de la imagen 2 sólo se cargue info del excel que corresponda a
 * la última fecha, sin embargo para las gráficas de la imagen 3 si necesito que se carguen todas ... dame una opción en el visor que me
 * permita elegir que excel es el que quiero que se vea su reporte»). La tabla, los cuatro graficos y el resumen del registro muestran las
 * comunicaciones de UN reporte del document control (por defecto el ultimo de cada proyecto; o el de la fecha que elijas; o todo el
 * registro), con el estado que decia ese reporte. El avance y la evolucion siguen con todos los reportes. Un proyecto sin reportes del
 * document control se ve completo.
 */
/** Los reportes guardados de cada proyecto: Map(pid → Map(fecha → [[estado, tipo, [numeros], contrato]])). Pura. */
function gpRepPorProyecto(D, pid) {
  const P = new Map();
  for (const r of gpEvReportes(D)) for (const g of r.g) {
    const [p, e, t, refs, c] = g; if (!p || (pid && p !== pid)) continue;
    if (!P.has(p)) P.set(p, new Map());
    const F = P.get(p); if (!F.has(r.fecha)) F.set(r.fecha, []);
    F.get(r.fecha).push([e || '', t || '', refs || [], c || '']);
  }
  return P;
}
/**
 * El reporte que se ve: ver '' o 'ultimo' (el ultimo de cada proyecto), 'todo' (todo el registro) o 'f:AAAA-MM-DD' (esa fecha; el proyecto
 * que no la tiene, su ultimo). null = todo el registro; si no, { items: Map('pid|numero' → { e, t, c }), pids (los proyectos con reporte),
 * fechas: { pid: fecha } }. Sin las excluidas por ser de otro proyecto. Pura.
 */
function gpRepVista(D, pid, ver) {
  if (ver === 'todo') return null;
  const P = gpRepPorProyecto(D, pid); if (!P.size) return null;
  const quiero = /^f:\d{4}-\d{2}-\d{2}$/.test(ver || '') ? ver.slice(2) : '', items = new Map(), pids = new Set(), fechas = {};
  for (const [p, F] of P) {
    const fs = [...F.keys()].sort(), f = quiero && F.has(quiero) ? quiero : fs[fs.length - 1];
    pids.add(p); fechas[p] = f;
    for (const [e, t, refs, c] of F.get(f)) for (const ref of refs) {
      const k = p + '|' + gpNorm(ref), x = D.excluidas && D.excluidas.get(k); if (x && x.estado === 'excluida') continue;
      if (!items.has(k)) items.set(k, { e, t, c });
    }
  }
  return { items, pids, fechas };
}
/** El selector «Reporte» de la barra del registro (solo si hay reportes guardados). */
function gpRepSelector(C, S) {
  const fs = gpRepFechas(C.D, S.pid || ''); if (!fs.length) return '';
  const uno = gpRepPorProyecto(C.D, S.pid || '').size === 1, v = S.verRep || 'ultimo';
  const op = (val, t) => '<option value="' + val + '"' + (v === val ? ' selected' : '') + '>' + gpEsc(t) + '</option>';
  return '<select data-gpf="regVerRep" title="El reporte del document control que muestran la tabla, los cuatro gráficos y el resumen (el avance y la evolución usan todos los reportes)">' +
    op('ultimo', uno ? 'Reporte: el último (' + gpFechaDC(fs[0]) + ')' : 'Reporte: el último de cada proyecto') + (uno ? fs.slice(1).map(f => op('f:' + f, 'Reporte del ' + gpFechaDC(f))).join('') : '') +
    op('todo', 'Todo el registro (todos los reportes)') + '</select>';
}
/** La linea que dice que reporte se ve (a todo lo ancho, entre la evolucion y los cuatro graficos). */
function gpRepVeHtml(C, V, S) {
  if (!V.RV) return (S.verRep || 'ultimo') !== 'todo' && gpRepFechas(C.D, S.pid || '').length && (S.carga || S.rep || String(S.q || '').trim())
    ? '<div class="gpRepVe" style="grid-column:1/-1">Abajo se ve <b>todo el registro</b> mientras ' + (S.carga ? 'miras lo que agregó un Excel cargado' : S.rep ? 'está elegido algo del avance o la evolución' : 'buscas') + '; al quitarlo, vuelve el reporte elegido en «Reporte».</div>' : '';
  const fx = [...new Set(Object.values(V.RV.fechas))], k = (z) => z.r.pid + '|' + gpNorm(z.r.ref);
  const enReg = V.base.filter(z => V.RV.pids.has(z.r.pid) && V.RV.items.has(k(z))).length, sinRep = V.base.some(z => !V.RV.pids.has(z.r.pid));
  return '<div class="gpRepVe" style="grid-column:1/-1">Reporte del document control que se ve abajo: <b>' + (fx.length === 1 ? 'el del ' + gpFechaDC(fx[0]) : 'el último de cada proyecto') + '</b> · ' + V.RV.items.size + ' comunicación(es)' +
    (enReg < V.RV.items.size ? ' (' + enReg + ' en el registro)' : '') + '. La tabla, los cuatro gráficos y el resumen son de ese reporte, con el estado que decía; el avance y la evolución, de todos los reportes.' +
    (sinRep ? ' Los proyectos sin reportes del document control se ven completos.' : '') + ' <span class="gpHint">Se cambia en «Reporte», en la barra de arriba.</span></div>';
}
/** Las fechas de reporte para elegir (de un proyecto, o de todos), de la mas reciente a la mas antigua. Pura. */
function gpRepFechas(D, pid) { const s = new Set(); for (const F of gpRepPorProyecto(D, pid).values()) for (const f of F.keys()) s.add(f); return [...s].sort().reverse(); }
/** Las comunicaciones del registro con sus filtros (los de la pestana: proyecto, busqueda, meses y lo elegido en los graficos y tablas). */
function gpRegVista(C) {
  const S = GP.reg, nom = {}; for (const p of C.lista) nom[p.pid] = p.nombre;
  const X = gpDcContexto(C.D.registro, C.D.proys);
  const pe = gpDcPidsEcc(C.D.registro);   // v1.455: (de que lado va cada una: el contrato principal o la supervision)
  const todas = C.D.registro.map(r => { const k = gpReloj(r, C.D.cfg, C.D.proys[r.pid], C.hoy); return { r, k, dc: gpFilaDC(r, k, X, nom[r.pid] || r.pid, C.hoy), mes: gpMesDe(r.fecha), lado: gpDcLado(gpCtosDe(r, k), r.pid, pe) }; });
  const q = gpNorm(S.q), soloC = S.carga ? new Set(S.carga.ids) : null;   // v1.446: «Ver en la tabla» de un Excel cargado
  const base = todas.filter(z => (!S.pid || z.r.pid === S.pid) && (!soloC || soloC.has(z.r.id)) && (!q || gpNorm([z.r.ref, z.r.asunto, z.r.notas, z.r.aconexTipo, z.dc[7], z.dc[8], z.dc[9], z.dc[10]].join(' ')).includes(q)));
  // v1.452: el reporte que se ve (la tabla, los cuatro graficos y el resumen), con el estado que decia ese reporte
  // (no se aplica mientras se mira otra cosa a proposito: lo que agrego un Excel cargado, lo elegido en el avance o la evolucion, una busqueda)
  const RV = S.carga || S.rep || String(S.q || '').trim() ? null : gpRepVista(C.D, S.pid || '', S.verRep || 'ultimo');
  if (RV) for (const z of todas) { const it = RV.items.get(z.r.pid + '|' + gpNorm(z.r.ref)); if (it && it.e) { z.dc = z.dc.slice(); z.dc[11] = it.e; } }
  const meses = S.meses || [], txt = (v) => String(v || '(en blanco)');
  const P = { estado: (z) => !S.estado || GP_RELOJ_TXT[z.k.estado] === S.estado, tipo: (z) => !S.tipo || (GP_TIPOS[z.r.tipo] || GP_TIPOS.otro).nombre === S.tipo,
    cto: (z) => !S.cto || gpCtosDe(z.r, z.k).includes(S.cto), meses: (z) => !meses.length || meses.includes(z.mes), estatus: (z) => !S.estatus || z.dc[11] === S.estatus,
    org: (z) => !S.org || txt(z.dc[10]) === S.org, tipoA: (z) => !S.tipoA || txt(z.dc[2]) === S.tipoA, resp: (z) => !S.resp || txt(z.dc[9]) === S.resp,
    ref: (z) => !S.ref || txt(z.dc[3]) === S.ref, de: (z) => !S.de || txt(z.dc[7]) === S.de, deOrg: (z) => !S.deOrg || txt(z.dc[8]) === S.deOrg };   // v1.448: desde las celdas de la tabla
  // v1.455: el lado elegido en el resumen (el contrato principal o la supervision); solo cuenta si hay de los dos lados
  // (con lo elegido en esas tablas: sin ello, el lado no filtra)
  let mixto = false; P.lado = (z) => !S.lado || !mixto || !(S.lado === 's' ? S.org : S.org || S.tipoA || S.resp) || !!z.lado[S.lado];
  P.ambos = (z) => !S.ambos || (z.lado.c && z.lado.s);   // v1.457: las que van en los dos contratos (la tabla «En los dos contratos»)
  // v1.450: lo elegido en «Evolución por reporte del document control» (un reporte, un estado o tipo, las que entraron o salieron)
  const EV = gpEvColumnas(C.D, S.pid || ''), SER = gpEvSeries(EV, S.evModo || 'abiertas', S.evColor || 'estado', S.cto || '');
  let setRep = S.rep ? gpEvSet(EV, S.rep, SER) : null;
  P.rep = (z) => !setRep || setRep.has(z.r.pid + '|' + gpNorm(z.r.ref));
  P.vrep = (z) => !RV || !RV.pids.has(z.r.pid) || RV.items.has(z.r.pid + '|' + gpNorm(z.r.ref));   // v1.452
  const salvo = (...dims) => base.filter(z => Object.keys(P).every(d => dims.includes(d) || P[d](z)));
  // v1.458: lo elegido en los graficos del Dashboard DEO del avance (rep.f): de ese reporte, solo las que lo cumplen
  if (setRep && S.rep.f) { const ok = new Set(gpAvDashDatos(C, salvo, SER, S, S.rep.f, S.rep.key).vis.map(r => r.key)); setRep = new Set([...setRep].filter(k => ok.has(k))); }
  mixto = gpDcMixto(salvo('cto', 'org', 'estatus', 'lado', 'ambos'));   // (sin lo que se elige en el resumen: un clic no lo cambia)
  const vis = salvo().sort((a, b) => GP_ORDEN_C[GP_RELOJ_C[b.k.estado]] - GP_ORDEN_C[GP_RELOJ_C[a.k.estado]] || ((a.k.dias == null ? 1e9 : a.k.dias) - (b.k.dias == null ? 1e9 : b.k.dias)));
  return { todas, base, vis, salvo, nom, X, EV, SER, setRep, RV, mixto };
}
/** Lo elegido, en palabras (para el aviso y el Excel). */
function gpRegFiltrosTxt(S) {
  return [S.cto ? 'contrato ' + S.cto : '', S.lado === 's' ? 'supervisión' : S.lado === 'c' ? 'contrato principal' : '', S.ambos ? 'en los dos contratos' : '', S.estatus ? 'estatus ' + S.estatus : '', S.org ? 'para ' + S.org : '', S.tipoA ? 'tipo ' + S.tipoA : '', S.resp ? 'responsable ' + S.resp : '', S.estado ? 'reloj ' + S.estado : '', S.tipo ? 'tipo NEC ' + S.tipo : '',
    S.ref ? 'correo ' + S.ref : '', S.de ? 'de ' + S.de : '', S.deOrg ? 'de organización ' + S.deOrg : '', S.rep ? 'evolución: ' + gpEvTxt(S.rep) : ''].filter(Boolean);   // v1.448; v1.450: + la evolucion
}
/** Una tabla del RESUMEN en la pestana: clic en una fila (o en su celda de un estatus, o en el estatus) filtra todo; se agranda. */
function gpPivoteHtml(P, id, tit, sel, selE) {
  const at = (k, e) => ' data-graf="' + id + '" data-k="' + gpEsc(k) + '"' + (e ? ' data-i="' + gpEsc(e) + '"' : '');
  const cab = '<tr><th>Etiquetas de fila</th>' + P.cols.map(e => '<th class="gpC gpN' + (selE === e ? ' on' : '') + '" data-graf="gp-pve" data-k="' + gpEsc(e) + '" title="Clic: solo ' + gpEsc(e) + '">' + gpEsc(e) + '</th>').join('') + '<th class="gpN">Total general</th></tr>';
  const fil = P.filas.map(f => '<tr class="' + (sel && sel !== f.k ? 'gpOff' : '') + '"><td class="gpC' + (sel === f.k && !selE ? ' on' : '') + '"' + at(f.k) + '>' + gpEsc(f.k) + '</td>' +
    P.cols.map(e => '<td class="gpC gpN' + (sel === f.k && selE === e ? ' on' : '') + '"' + at(f.k, e) + '>' + (f.n[e] || '') + '</td>').join('') + '<td class="gpC gpN"' + at(f.k) + '><b>' + f.total + '</b></td></tr>').join('');
  const pie = '<tr><th>Total general</th>' + P.cols.map(e => '<th class="gpN">' + (P.tot[e] || 0) + '</th>').join('') + '<th class="gpN">' + P.total + '</th></tr>';
  return '<div class="caja" data-caja="' + id + '">' + poCab(tit, id) + (P.filas.length ? '<div style="max-height:320px;overflow:auto"><table class="gpPv">' + cab + fil + pie + '</table></div>' : '<div class="vacio">Sin datos</div>') + '</div>';
}
/** v1.457: la tabla «En los dos contratos» del resumen: las que van en los dos (tu document control las pone en «DATA CONT» y en «Super»),
 * por tipo y estatus, con la cuenta que explica por que las tablas suman mas que las comunicaciones distintas. Un clic en una fila o en una
 * celda filtra a esas; «Ver cuáles» filtra a todas (la tabla de abajo dice cuales son); otro clic lo suelta. */
function gpDcAmbosHtml(V, S) {
  const R = V.salvo('estatus', 'ambos', 'lado'), X = R.filter(z => z.lado.c).length, Y = R.filter(z => z.lado.s).length, A = R.filter(z => z.lado.c && z.lado.s), N = R.filter(z => z.lado.c || z.lado.s).length;
  const t = gpPivoteHtml(gpPivote(V.salvo('tipoA', 'estatus', 'ambos', 'lado').filter(z => z.lado.c && z.lado.s), 2), 'gp-pva', 'En los dos contratos', S.ambos ? S.tipoA : null, S.ambos ? S.estatus : null);
  const todas = S.ambos && !S.tipoA;
  return t.slice(0, -6) + '<div class="gpHint gpPvaCuenta" style="margin-top:6px">Contratista <b>' + X + '</b> + supervisión <b>' + Y + '</b> − en los dos <b>' + A.length + '</b> = <b>' + N + '</b> comunicaciones distintas.' +
    (A.length ? ' <button type="button" class="' + (todas ? 'on' : '') + '" data-graf="gp-pva" data-k="" title="' + (todas ? 'Clic: soltar' : 'Clic: la tabla de abajo muestra solo estas') + '">' + (todas ? 'Ver todas' : 'Ver cuáles (' + A.length + ')') + '</button>' : '') + '</div></div>';
}
const GP_ESTATUS_COLOR = { Pendiente: '#d99a2b', Vencido: '#d15b5b', Respondido: '#2e9e4f', Cerrado: '#2e9e4f', 'N/A': '#8a97a3' };
/*
 * v1.450 — EVOLUCION POR REPORTE DEL DOCUMENT CONTROL (Erick, 07/11/2026: «quiero ver una gráfica que muestre el avance conforme lo que va
 * subiendo mi DC semanalmente, es decir en la semana 1 salieron x comunicaciones del motivo que fuera, en la semana 2 salieron y
 * comunicaciones... este ejemplo llevarlo a cada excel que mi DC extrae de aconex»). Cada Excel importado guarda su reporte
 * (gpReportesDeFilas): aqui es una columna (de un proyecto, una por fecha de reporte; en el portafolio, una por semana), apilada por estado
 * en Aconex o por tipo, con las abiertas que entraron y las que salieron respecto al reporte anterior. Un clic en un tramo, en la fecha, en
 * la leyenda o en «entraron / salieron» filtra el registro y los demas graficos; los filtros del registro filtran tambien la evolucion.
 */
const GP_EV_EST = ['Vencido', 'Pendiente', 'Respondido', 'Cerrado', 'N/A', '(sin estado)'];
const GP_EV_EST_COLOR = { Vencido: '#d15b5b', Pendiente: '#e0a33a', Respondido: '#2e9e4f', Cerrado: '#3b7dd8', 'N/A': '#8a97a3', '(sin estado)': '#c3ccd5' };
const GP_EV_TIPO_COLOR = ['#3b7dd8', '#c97a2c', '#7a5cc4', '#1aa39a', '#b0508a', '#6f9a2f', '#0e6f8f'];
const GP_EV_MOV_COLOR = { entra: '#e0a33a', sale: '#2e9e4f' };
const gpEvAbierta = (it) => it.e === 'Pendiente' || it.e === 'Vencido';
/** Cuantas comunicaciones trae un reporte guardado. Pura. */
function gpRepN(rep) { let n = 0; for (const g of (rep && rep.g) || []) n += (g[3] || []).length; return n; }
/** Los reportes guardados que valen: de cada Excel, su ultima carga no quitada con reporte. Pura. */
function gpEvReportes(D) {
  const M = new Map();
  for (const [id, c] of Object.entries((D && D.cargas) || {})) {
    if (!c || c.quitada || !c.reporte || !c.reporte.fecha || !Array.isArray(c.reporte.g)) continue;
    const k = c.archivoId || 'n:' + (c.archivo || id), t = c.t || c.cuando || 0, prev = M.get(k);
    if (!prev || t > prev.t) M.set(k, { id, k, t, archivo: c.archivo || '', fecha: c.reporte.fecha, g: c.reporte.g });
  }
  return [...M.values()];
}
/**
 * Las columnas de la evolucion. Con un proyecto (pid, o si solo uno tiene reportes): una por fecha de reporte (si ese dia hay varios Excel,
 * p. ej. el del ECC y el del PSC, se suman). Con varios: una por semana, con el ultimo reporte de cada proyecto hasta esa semana (si un
 * proyecto no tiene reporte esa semana, sigue el anterior). Cada columna: { key, fecha, etiqueta, titulo, items: Map('pid|numero' →
 * { e (estado en Aconex), t (tipo), c (contrato ECC o PSC), ref, pid }), archivos }. Pura.
 */
function gpEvColumnas(D, pid) {
  const P = new Map();
  for (const r of gpEvReportes(D)) for (const g of r.g) {
    const [p, e, t, refs, c] = g; if (!p || (pid && p !== pid)) continue;
    if (!P.has(p)) P.set(p, new Map());
    const F = P.get(p); if (!F.has(r.fecha)) F.set(r.fecha, { items: new Map(), archivos: new Set() });
    const d = F.get(r.fecha); if (r.archivo) d.archivos.add(r.archivo);
    for (const ref of refs || []) { const k = p + '|' + gpNorm(ref), x = D.excluidas && D.excluidas.get(k); if (x && x.estado === 'excluida') continue;   // (v1.451: sin las de otro proyecto)
      if (!d.items.has(k)) d.items.set(k, { e: e || '', t: t || '', c: c || '', ref, pid: p }); }
  }
  const pids = [...P.keys()], anios = new Set();
  for (const F of P.values()) for (const f of F.keys()) anios.add(f.slice(0, 4));
  const corta = (f) => f.slice(8, 10) + '/' + f.slice(5, 7) + (anios.size > 1 ? '/' + f.slice(2, 4) : '');
  if (pids.length <= 1) {
    const F = P.get(pids[0]) || new Map();
    return { modo: 'reporte', pids: pids.length, cols: [...F.keys()].sort().map(f => { const d = F.get(f); return { key: 'f:' + f, fecha: f, etiqueta: corta(f), titulo: 'Reporte del ' + gpFechaDC(f) + (d.archivos.size ? ' (' + [...d.archivos].join(', ') + ')' : ''), items: d.items, archivos: [...d.archivos] }; }) };
  }
  const sems = [...new Set([...P.values()].flatMap(F => [...F.keys()].map(gpSemana)))].filter(Boolean).sort(), cols = [];
  for (const sm of sems) {
    const items = new Map(), archivos = new Set(); let fecha = '';
    for (const F of P.values()) {
      const fs = [...F.keys()].filter(f => gpSemana(f) <= sm).sort(); if (!fs.length) continue;
      const f = fs[fs.length - 1], d = F.get(f); if (f > fecha) fecha = f;
      for (const [k, v] of d.items) items.set(k, v);
      for (const a of d.archivos) archivos.add(a);
    }
    cols.push({ key: 's:' + sm, fecha, etiqueta: 'S' + sm.slice(-2) + (anios.size > 1 ? '·' + sm.slice(2, 4) : ''), titulo: 'Semana ' + (+sm.slice(-2)) + ' de ' + sm.slice(0, 4) + ' (el último reporte de cada proyecto hasta esa semana)', items, archivos: [...archivos] });
  }
  return { modo: 'semana', pids: pids.length, cols };
}
/**
 * Lo que se cuenta y como se colorea: modo 'abiertas' (pendientes y vencidas: lo que traen todos los reportes) o 'todo'; color 'estado'
 * (estado en Aconex) o 'tipo' (los 7 tipos con mas comunicaciones; el resto, «Otros»). El color sigue al estado o al tipo, no a su puesto.
 * cto ('ECC' o 'PSC', el filtro «Por contrato» del registro) se aplica aqui, a lo que dice cada reporte. Pura.
 */
function gpEvSeries(EV, modo, color, cto) {
  const enModo = modo === 'todo' ? () => true : gpEvAbierta, deCto = (it) => !cto || it.c === cto || it.c === 'AMBOS', pasa = (it) => enModo(it) && deCto(it), ab = (it) => gpEvAbierta(it) && deCto(it);
  if (color === 'tipo') {
    const n = {}; for (const c of EV.cols) for (const it of c.items.values()) if (enModo(it)) { const t = it.t || '(sin tipo)'; n[t] = (n[t] || 0) + 1; }
    const ord = Object.keys(n).sort((a, b) => n[b] - n[a] || a.localeCompare(b, 'es')), top = ord.length <= GP_EV_TIPO_COLOR.length ? ord : ord.slice(0, GP_EV_TIPO_COLOR.length);
    const otros = ord.length > top.length;
    return { pasa, ab, serieDe: (it) => { const t = it.t || '(sin tipo)'; return top.includes(t) ? t : 'Otros'; }, series: top.concat(otros ? ['Otros'] : []),
      colorDe: (k) => (k === 'Otros' ? '#9aa6b2' : GP_EV_TIPO_COLOR[top.indexOf(k)] || '#9aa6b2'), otros: otros ? ord.slice(top.length) : [] };
  }
  const hay = new Set(); for (const c of EV.cols) for (const it of c.items.values()) if (enModo(it)) hay.add(it.e || '(sin estado)');
  return { pasa, ab, serieDe: (it) => it.e || '(sin estado)', series: GP_EV_EST.filter(e => hay.has(e)), colorDe: (k) => GP_EV_EST_COLOR[k] || '#9aa6b2', otros: [] };
}
/**
 * Las comunicaciones ('pid|numero') que elige un clic en la evolucion: rep = { key (la columna), serie (el estado o el tipo), mov ('entra' o
 * 'sale': las abiertas que entraron o salieron respecto a la columna anterior) }. Sin columna, la serie en todas. Pura.
 */
function gpEvSet(EV, rep, SER) {
  const out = new Set(); if (!rep) return out;
  const i = rep.key ? EV.cols.findIndex(c => c.key === rep.key) : -1;
  if (rep.key && i < 0) return out;
  if (rep.mov) {
    const ab = (c) => new Set(c ? [...c.items].filter(([, it]) => SER.ab(it)).map(([k]) => k) : []), A = ab(EV.cols[i]), B = ab(EV.cols[i - 1]);
    if (rep.mov === 'entra') { for (const k of A) if (!B.has(k)) out.add(k); } else for (const k of B) if (!A.has(k)) out.add(k);
    return out;
  }
  for (const c of rep.key ? [EV.cols[i]] : EV.cols) for (const [k, it] of c.items) if ((rep.ab || rep.e ? SER.ab(it) : SER.pasa(it)) && (rep.serie == null || SER.serieDe(it) === rep.serie) && (!rep.e || it.e === rep.e)) out.add(k);   // (v1.451: + ab y e, del avance)
  return out;
}
/** Lo elegido en la evolucion, en palabras. Pura. */
function gpEvTxt(rep) {
  if (!rep) return '';
  const k = String(rep.key || ''), col = /^f:/.test(k) ? 'reporte del ' + gpFechaDC(k.slice(2)) : /^s:/.test(k) ? 'semana ' + (+k.slice(-2)) + ' de ' + k.slice(2, 6) : 'todos los reportes';
  return (rep.mov === 'entra' ? 'abiertas que entraron · ' : rep.mov === 'sale' ? 'abiertas que salieron · ' : rep.e ? (rep.e === 'Vencido' ? 'vencidas · ' : rep.e.toLowerCase() + 's · ') : rep.ab ? 'abiertas · ' : '') + col + (rep.serie != null ? ' · ' + rep.serie : '') +
    (rep.f ? Object.entries(rep.f).map(([d, v]) => ' · ' + (GP_DASH_DIM[d] || d) + ' ' + [].concat(v).join(', ')).join('') : '');   // (v1.458: + lo elegido en sus graficos)
}
/** ¿Hay algun filtro del registro (fuera del proyecto, del contrato, que va en cada reporte, y de la propia evolucion)? Pura. */
function gpEvFiltroActivo(S) { return !!(S.estado || S.tipo || (S.meses || []).length || S.estatus || S.org || S.tipoA || S.resp || S.ref || S.de || S.deOrg || S.q || S.carga || S.ambos || S.lado); }   // (v1.458: + ambos y lado)
/**
 * Lo que cuenta cada columna de la evolucion (y del avance), con los filtros del registro (solo lo que esta en el registro y los cumple):
 * { activo, Dd: [{ c, n (por serie), tot, ab (Set de abiertas), venc, entra, sale, otras, ctos }] }.
 */
function gpEvCuentas(V, S) {
  const EV = V.EV, SER = V.SER, activo = gpEvFiltroActivo(S), M = activo ? new Set(V.salvo('rep', 'vrep').map(z => z.r.pid + '|' + gpNorm(z.r.ref))) : null, cuenta = (k) => !M || M.has(k);   // (v1.452: con todos los reportes)
  const ab = EV.cols.map(c => { const o = new Set(); for (const [k, it] of c.items) if (SER.ab(it) && cuenta(k)) o.add(k); return o; });
  const Dd = EV.cols.map((c, i) => {
    const n = {}, ctos = new Set(); let tot = 0, otras = false, venc = 0;
    for (const [k, it] of c.items) { if (!gpEvAbierta(it)) otras = true; if (it.c === 'AMBOS') { ctos.add('ECC'); ctos.add('PSC'); } else if (it.c) ctos.add(it.c); if (SER.pasa(it) && cuenta(k)) { const sr = SER.serieDe(it); n[sr] = (n[sr] || 0) + 1; tot++; } if (it.e === 'Vencido' && ab[i].has(k)) venc++; }
    let entra = null, sale = null;
    if (i > 0) { entra = 0; sale = 0; for (const k of ab[i]) if (!ab[i - 1].has(k)) entra++; for (const k of ab[i - 1]) if (!ab[i].has(k)) sale++; }
    return { c, n, tot, ab: ab[i], venc, entra, sale, otras, ctos: [...ctos].sort().join('+') };
  });
  return { activo, Dd };
}
/** El grafico (ancho completo, se agranda): las columnas apiladas, la leyenda que elige y «entraron / salieron». */
function gpEvolucionHtml(V, S) {
  const panel = V.avDash && V.avDash.abajo;   // (v1.458: el grafico 10 del Dashboard DEO del costado)
  const EV = V.EV, SER = V.SER, modo = S.evModo || 'abiertas', color = S.evColor || 'estado', id = 'gp-ev';
  const tit = 'Evolución por reporte del document control';
  const caja = '<div class="caja gpEvo" data-caja="' + id + '" style="grid-column:1/-1">';
  const btn = (g, k, txt, on, t) => '<button class="gpEvoB' + (on ? ' on' : '') + '" data-graf="' + g + '" data-k="' + k + '" title="' + gpEsc(t) + '">' + txt + '</button>';
  const barra = '<div class="gpEvoBar"><span class="gpHint">Cuenta:</span>' +
    btn('gp-evm', 'abiertas', 'Abiertas (pendientes y vencidas)', modo === 'abiertas', 'Lo que traen todos los reportes: se puede comparar reporte a reporte') +
    btn('gp-evm', 'todo', 'Todo lo que trae el reporte', modo === 'todo', 'También lo respondido, cerrado y sin respuesta pedida (N/A), si el reporte lo trae') +
    '<span class="gpHint" style="margin-left:10px">Color por:</span>' + btn('gp-evc', 'estado', 'Estado en Aconex', color === 'estado', 'Pendiente, vencido, respondido, cerrado, N/A') + btn('gp-evc', 'tipo', 'Tipo', color === 'tipo', 'El tipo de comunicación en Aconex') + '</div>';
  if (!EV.cols.length) return caja + poCab(tit, id) + '<div class="vacio" style="text-align:left;padding:8px 2px">Todavía no hay reportes guardados' + (S.pid ? ' de este proyecto' : '') + '. Cada Excel del document control que importes (con «Importar carpeta» o «Importar Excel de Aconex») queda como una columna, con la fecha de su nombre. Lo importado antes de la v1.450 no guardó su reporte: vuelve a importarlo (no se duplica nada).</div></div>';
  const { activo, Dd } = gpEvCuentas(V, S);
  const R = S.rep || null, selK = R && R.key, selS = R && !R.mov ? R.serie : null, selM = R && R.mov ? R.mov : null;
  const nC = Dd.length, paso = Math.max(30, Math.min(64, Math.floor(980 / nC))), izq = 46, top = 24, ejeY = 226, H = 296;
  const mx = Math.max(1, ...Dd.map(d => d.tot)), pas0 = mx / 4, mag = Math.pow(10, Math.floor(Math.log10(pas0))), salto = Math.max(1, [1, 2, 5, 10].map(f => f * mag).find(f => f >= pas0) || 10 * mag);   // (marcas redondas: 1, 2, 5, 10, 20...)
  const W = Math.max(720, izq + nC * paso + 24), max = Math.ceil(mx / salto) * salto, Y = (v) => ejeY - v / max * (ejeY - top);
  let sv = '<svg viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '" style="display:block;max-width:none">';
  for (let v = salto; v <= max; v += salto) { const y = Y(v); sv += '<line x1="' + izq + '" x2="' + (W - 10) + '" y1="' + y.toFixed(1) + '" y2="' + y.toFixed(1) + '" class="gl" stroke-dasharray="2,4"/><text x="' + (izq - 6) + '" y="' + (y + 3).toFixed(1) + '" class="gs" font-size="9" text-anchor="end">' + v + '</text>'; }
  sv += '<line x1="' + izq + '" x2="' + (W - 10) + '" y1="' + ejeY + '" y2="' + ejeY + '" class="gl"/>';
  Dd.forEach((d, i) => {
    const x = izq + i * paso + 5, w = paso - 10, cx = x + w / 2, colOn = !selK || selK === d.c.key;
    sv += '<rect x="' + (x - 4) + '" y="' + top + '" width="' + (w + 8) + '" height="' + (ejeY - top) + '" fill="transparent" data-graf="gp-evx" data-k="' + gpEsc(d.c.key) + '" style="cursor:pointer"><title>' + gpEsc(d.c.titulo + ': ' + d.tot) + ' (clic: todo este reporte)</title></rect>';
    let y = ejeY;
    for (const sr of SER.series) {
      const v = d.n[sr] || 0; if (!v) continue;
      const h = v / max * (ejeY - top); y -= h;
      const on = colOn && !selM && (selS == null || selS === sr);
      sv += '<rect class="s" x="' + x + '" y="' + y.toFixed(1) + '" width="' + w + '" height="' + Math.max(1, h).toFixed(1) + '" fill="' + SER.colorDe(sr) + '"' + (on || (!selK && !selS && !selM) ? '' : ' opacity="0.25"') +
        ' data-graf="gp-evs" data-k="' + gpEsc(d.c.key) + '" data-i="' + gpEsc(sr) + '" style="cursor:pointer"><title>' + gpEsc(d.c.titulo + ' · ' + sr + ': ' + v) + ' (clic: solo estas)</title></rect>';
    }
    sv += '<text x="' + cx + '" y="' + (y - 4).toFixed(1) + '" class="gt" font-size="10" font-weight="700" text-anchor="middle"' + (colOn ? '' : ' opacity="0.4"') + '>' + d.tot + '</text>';
    sv += '<g data-graf="gp-evx" data-k="' + gpEsc(d.c.key) + '" style="cursor:pointer"' + (colOn ? '' : ' opacity="0.45"') + '><title>' + gpEsc(d.c.titulo) + ' (clic: todo este reporte)</title><rect x="' + (x - 4) + '" y="' + (ejeY + 2) + '" width="' + (w + 8) + '" height="' + (H - ejeY - 4) + '" fill="transparent"/>' +
      '<text x="' + (cx + 4) + '" y="' + (ejeY + 13) + '" class="gt" font-size="10" text-anchor="end" transform="rotate(-45 ' + (cx + 4) + ' ' + (ejeY + 13) + ')"' + (selK === d.c.key ? ' font-weight="700"' : '') + '>' + gpEsc(d.c.etiqueta) + '</text></g>';
  });
  sv += '</svg>';
  // entraron (arriba) y salieron (abajo) de las abiertas, respecto a la columna anterior
  const H2 = 120, mid = 60, maxM = Math.max(1, ...Dd.map(d => Math.max(d.entra || 0, d.sale || 0))), alto = (v) => v / maxM * (mid - 16);
  let sm = '<svg viewBox="0 0 ' + W + ' ' + H2 + '" width="' + W + '" height="' + H2 + '" style="display:block;max-width:none"><line x1="' + izq + '" x2="' + (W - 10) + '" y1="' + mid + '" y2="' + mid + '" class="gl"/>' +
    '<text x="' + (izq - 6) + '" y="' + (mid - 20) + '" class="gs" font-size="9" text-anchor="end">▲</text><text x="' + (izq - 6) + '" y="' + (mid + 26) + '" class="gs" font-size="9" text-anchor="end">▼</text>';
  Dd.forEach((d, i) => {
    if (d.entra == null) return;
    const x = izq + i * paso + 5, w = paso - 10, cx = x + w / 2;
    for (const mv of ['entra', 'sale']) {
      const v = d[mv], h = alto(v), on = !R || (selK === d.c.key && selM === mv) || (!selK && !selM);
      const y0 = mv === 'entra' ? mid - Math.max(v ? 2 : 0, h) : mid, hh = Math.max(v ? 2 : 0, h);
      sm += '<g data-graf="gp-evd" data-k="' + gpEsc(d.c.key) + '" data-i="' + mv + '" style="cursor:pointer"' + (on ? '' : ' opacity="0.3"') + '><title>' + gpEsc(d.c.titulo + ' · ' + (mv === 'entra' ? 'abiertas que entraron (no estaban abiertas en el anterior)' : 'abiertas que salieron (ya no están abiertas: se respondieron o cerraron)') + ': ' + v) + ' (clic: cuáles)</title>' +
        '<rect x="' + (x - 4) + '" y="' + (mv === 'entra' ? 4 : mid) + '" width="' + (w + 8) + '" height="' + (mid - 4) + '" fill="transparent"/>' +
        (v ? '<rect x="' + x + '" y="' + y0.toFixed(1) + '" width="' + w + '" height="' + hh.toFixed(1) + '" rx="2" fill="' + GP_EV_MOV_COLOR[mv] + '"/>' : '') +
        '<text x="' + cx + '" y="' + (mv === 'entra' ? (y0 - 3).toFixed(1) : (mid + hh + 11).toFixed(1)) + '" class="gt" font-size="10" text-anchor="middle">' + (v ? (mv === 'entra' ? '+' : '−') + v : '0') + '</text></g>';
    }
  });
  sm += '</svg>';
  // el resumen: cuantos reportes, el ultimo frente al anterior, y lo que conviene saber
  const ult = Dd[nC - 1], ant = Dd[nC - 2], que = modo === 'todo' ? 'comunicaciones' : 'abiertas';
  let res = EV.modo === 'reporte' ? nC + ' reporte(s), del ' + gpFechaDC(EV.cols[0].fecha) + ' al ' + gpFechaDC(ult.c.fecha) + ' · el último trae <b>' + ult.tot + ' ' + que + '</b>' + (ant ? ' (' + (ult.tot - ant.tot >= 0 ? '+' : '−') + Math.abs(ult.tot - ant.tot) + ' respecto al anterior)' : '')
    : nC + ' semana(s) · ' + EV.pids + ' proyectos · cada semana suma el último reporte de cada proyecto (si un proyecto no tiene reporte esa semana, sigue el anterior)';
  if (activo) res += ' · <b>con los filtros del registro</b>: solo cuenta lo que está en el registro y los cumple';
  if (modo === 'todo' && Dd.some(d => d.otras) && Dd.some(d => !d.otras)) res += ' · <span class="gpMal">no todos los reportes traen lo mismo (algunos solo las abiertas): para comparar reporte a reporte usa «Abiertas»</span>';
  if (!S.cto && new Set(Dd.map(d => d.ctos).filter(Boolean)).size > 1) res += ' · <span class="gpMal">no todos los reportes traen los mismos contratos (algunos el ECC y el PSC, otros solo uno): para comparar, elige el contrato en «Por contrato»</span>';
  if (S.cto) res += ' · contrato <b>' + gpEsc(S.cto) + '</b>';
  const ley = '<div class="gpEvoLey">' + SER.series.map(sr => '<span data-graf="gp-evl" data-k="' + gpEsc(sr) + '" class="' + (selS === sr ? 'on' : selS != null ? 'off' : '') + '" title="' + gpEsc(sr === 'Otros' && SER.otros.length ? 'Otros: ' + SER.otros.join(', ') : sr) + ' (clic: solo estas, en todos los reportes o en el elegido)"><i style="background:' + SER.colorDe(sr) + '"></i>' + gpEsc(sr) + '</span>').join('') + '</div>';
  return caja + poCab(tit + (EV.modo === 'semana' ? ' (por semana)' : ''), id) + barra + '<div class="gpHint" style="margin:0 0 4px">' + res + '</div>' + ley +
    '<div class="gpAvFila"><div class="gpAvIzq">' +   // v1.458: a la derecha, el grafico 10 del Dashboard DEO (panel)
    '<div style="overflow-x:auto">' + sv + '<div class="gpHint" style="margin:4px 0 0 ' + izq + 'px">Abiertas que <b style="color:' + GP_EV_MOV_COLOR.entra + '">entraron ▲</b> y que <b style="color:' + GP_EV_MOV_COLOR.sale + '">salieron ▼</b> (se respondieron o cerraron) respecto al reporte anterior</div>' + sm + '</div>' +
    '<div class="gpHint" style="margin-top:4px">Clic en un tramo: esas comunicaciones de ese reporte; en la fecha: todo ese reporte; en la leyenda: ese ' + (color === 'tipo' ? 'tipo' : 'estado') + '; en ▲ o ▼: las que entraron o salieron. La tabla y los demás gráficos se filtran; otro clic lo suelta.</div></div>' +
    (panel ? '<div class="gpAvDer gpAvDer1">' + panel + '</div>' : '') + '</div></div>';
}
/*
 * v1.451 — AVANCE DE LAS COMUNICACIONES (Erick, 07/11/2026: «hay otra gráfica que permita ver el avance y evolución de las comunicaciones?
 * por experiencia pocos entienden ese tipo de gráfico»). Lo mismo que la evolucion, dicho de la forma mas facil de leer: cuatro numeros del
 * ultimo reporte (abiertas, vencidas, cuantas llegaron y cuantas se atendieron, cada uno frente al anterior), una frase con el ritmo de los
 * ultimos reportes y dos lineas acumuladas: las abiertas que fueron llegando y las que se fueron atendiendo; la distancia entre las dos son
 * las que siguen abiertas. Usa los mismos datos y filtros que la evolucion, y cada clic filtra igual (gpEvSet).
 */
/*
 * v1.458 — EL DASHBOARD DEO EN EL REGISTRO (Erick, 9/11/2026: los graficos 1, 2, 4, 5 y 7 del Dashboard DEO al costado del avance y el 10 al
 * costado de la evolucion, en el espacio libre de la derecha). Son los mismos graficos (los mismos numeros que el Dashboard DEO), de lo que
 * se ve en el registro: las abiertas (pendientes y vencidas) del reporte elegido —o del ultimo— con los filtros del registro. Un clic en
 * ellos filtra todo el registro (como un clic en el avance: GP.reg.rep, con lo elegido en rep.f); un punto del 10 elige el reporte.
 */
const GP_AV_DASH = [1, 2];   // (v1.459: el 4 y el 5 van en el resumen; el 7, con los graficos chicos; el 10, al costado de la evolucion)
/** Los datos del Dashboard DEO de lo que se ve en el registro (gpDashDatos con solo las abiertas que pasan los filtros del registro). */
function gpAvDashDatos(C, salvo, SER, S, f, key) {
  const M = gpEvFiltroActivo(S) ? new Set(salvo('rep', 'vrep').map(z => z.r.pid + '|' + gpNorm(z.r.ref))) : null;
  return gpDashDatos(C, { f: f || {}, col: key, solo: (k, it) => SER.ab(it) && (!M || M.has(k)) }, S.pid || '');
}
/** Lo elegido en esos graficos (los filtros del tablero): rep.f, o el estado del avance (rep.e). Pura. */
function gpAvDashF(R) { return R && R.f ? R.f : R && R.e ? { es: [R.e] } : {}; }
/** Los graficos del costado: { arriba (1, 2, 4, 5 y 7), abajo (10) }; null sin reportes guardados. */
function gpAvDash(C, V, S) {
  const EV = V.EV; if (!EV.cols.length) return null;
  const R = S.rep || null, F = gpAvDashF(R), ult = EV.cols[EV.cols.length - 1].key, key = (R && R.key && EV.cols.some(c => c.key === R.key)) ? R.key : ult;
  GP.avUlt = ult;
  const Vd = gpAvDashDatos(C, V.salvo, V.SER, S, F, key), G = gpDashGraficos(Vd);
  const g = (n) => { const x = Object.assign({}, G.find(y => y.n === n)); x.pre = 'gpa'; x.tit = String(x.tit).replace(/^\d+\.\s*/, ''); return x; };
  const graf = (x) => x.tipo === 'pizza' ? gpDashPizza(x, F) : x.tipo === 'linea' ? gpDashLinea(x, Vd.selIdx) : gpDashBarras(x, F);
  const cab = '<div class="gpHint gpAvDerCab">' + (Vd.sel ? (EV.modo === 'semana' ? 'Las abiertas de ' + Vd.sel.titulo.replace(/ \(.*$/, '') : 'Las abiertas del reporte del ' + gpFechaDC(Vd.sel.fecha)) : '') +
    (gpEvFiltroActivo(S) || S.cto ? ', con los filtros del registro' : '') + '. Clic: filtra todo el registro (otro clic lo suelta).</div>';
  return { arriba: cab + '<div class="gpAvDerG">' + GP_AV_DASH.map(n => graf(g(n))).join('') + '</div>', abajo: graf(g(10)), res: graf(g(4)) + graf(g(5)), fila: graf(g(7)), Vd };   // (v1.459: res, en el resumen; fila, con los graficos chicos)
}
/** Un clic en esos graficos: un valor (o un tramo, sus dos valores) del reporte que se ve; un punto del 10, ese reporte. Otro clic lo suelta. */
function gpAvDashClic(dim, k, i) {
  const R = GP.reg.rep || null, ult = GP.avUlt || '', st = { f: JSON.parse(JSON.stringify(gpAvDashF(R))) };
  let key = (R && R.key) || ult;
  if (dim === 'rep') key = R && R.key === k ? ult : k;
  else gpDashClic(dim, k, i, st);
  const f = st.f, ds = Object.keys(f);
  GP.reg.rep = !ds.length ? (key === ult ? null : { key, ab: true }) : ds.length === 1 && ds[0] === 'es' && f.es.length === 1 ? { key, e: f.es[0] } : { key, ab: true, f };
}
const GP_AV_COLOR = { llega: '#d9822b', atiende: '#2e9e4f', zona: 'rgba(217,130,43,.16)' };
function gpAvanceHtml(V, S) {
  const EV = V.EV, id = 'gp-av', panel = V.avDash && V.avDash.arriba;   // (v1.458: los graficos del Dashboard DEO del costado)
  if (!EV.cols.length) return '';
  const { activo, Dd } = gpEvCuentas(V, S), nC = Dd.length, R = S.rep || null;
  // v1.458: los cuatro numeros y el ritmo son del reporte elegido (una fecha, una franja o un punto); sin elegir, del ultimo
  const iE = R && R.key ? Dd.findIndex(d => d.c.key === R.key) : -1, iU = iE >= 0 ? iE : nC - 1, ult = Dd[iU], ant = Dd[iU - 1] || null;
  const fecha = (d) => (EV.modo === 'semana' ? d.c.titulo.replace(/ \(.*$/, '') : 'el reporte del ' + gpFechaDC(d.c.fecha));
  const dif = (a, b, bajaBien) => { if (b == null) return ''; const x = a - b; if (!x) return '<span class="gpHint">igual que en el anterior</span>'; const bien = bajaBien ? x < 0 : x > 0;
    return '<span class="' + (bien ? 'gpBien' : 'gpMal') + '">' + (x > 0 ? '▲ +' : '▼ −') + Math.abs(x) + '</span> <span class="gpHint">respecto al anterior</span>'; };
  const on = (o) => R && R.key === ult.c.key && !!R.ab === !!o.ab && (R.mov || '') === (o.mov || '') && (R.e || '') === (o.e || '') && R.serie == null && !R.f;
  const tile = (o, i, n, tit, sub) => '<div class="gpKpi' + (on(o) ? ' on' : '') + '" data-graf="gp-ava" data-k="' + gpEsc(ult.c.key) + '" data-i="' + i + '" title="Clic: ver cuáles (otro clic lo suelta)"><span>' + tit + '</span><b>' + n + '</b>' + sub + '</div>';
  let h = '<div class="caja gpAvance" data-caja="' + id + '" style="grid-column:1/-1">' + poCab('Avance de las comunicaciones del document control' + (EV.modo === 'semana' ? ' (por semana)' : ''), id);
  h += '<div class="gpHint" style="margin:0 0 6px">Lo que dice ' + fecha(ult) + (iE >= 0 && iE < nC - 1 ? ' (el elegido; el último es ' + fecha(Dd[nC - 1]).replace(/^el /, 'el ') + ')' : '') + (activo ? ' · <b>con los filtros del registro</b>' : '') + (S.cto ? ' · contrato <b>' + gpEsc(S.cto) + '</b>' : '') + '. Clic en un número para ver cuáles.</div><div class="gpKpis gpAvKpis">' +
    tile({ ab: true }, 'ab', ult.ab.size, 'Abiertas (pendientes y vencidas)', '<div>' + dif(ult.ab.size, ant && ant.ab.size, true) + '</div>') +
    tile({ e: 'Vencido' }, 'Vencido', ult.venc, 'Vencidas', '<div>' + dif(ult.venc, ant && ant.venc, true) + '</div>') +
    (ant ? tile({ mov: 'entra' }, 'entra', ult.entra, 'Llegaron (abiertas nuevas)', '<div class="gpHint">no estaban abiertas en el anterior</div>') +
      tile({ mov: 'sale' }, 'sale', ult.sale, 'Se atendieron', '<div class="gpHint">se respondieron o cerraron desde el anterior</div>') : '') + '</div>';
  // el ritmo: los ultimos reportes (hasta 4), en una frase
  const ult4 = Dd.slice(1, iU + 1).slice(-4), ll = ult4.reduce((a, d) => a + d.entra, 0), at = ult4.reduce((a, d) => a + d.sale, 0);
  const casi = Math.abs(at - ll) <= Math.max(2, Math.round(0.05 * Math.max(at, ll)));   // (una diferencia chica no es una tendencia)
  h += '<div class="gpAvFila"><div class="gpAvIzq">';   // v1.458: a la derecha, los graficos del Dashboard DEO (panel)
  if (ult4.length) h += '<div class="gpAvRitmo">' + (ult4.length === 1 ? 'En el último reporte' : 'En los últimos ' + ult4.length + ' reportes') + ' <b>llegaron ' + ll + '</b> y <b>se atendieron ' + at + '</b>: ' +
    (casi ? 'se atiende casi lo mismo que llega, las abiertas se mantienen.' : at > ll ? '<span class="gpBien">se atiende más de lo que llega, las abiertas bajan.</span>' : '<span class="gpMal">llega más de lo que se atiende, las abiertas suben.</span>') + '</div>';
  // las dos lineas acumuladas (la distancia entre ellas: las que siguen abiertas)
  const lleg = [], aten = []; let a1 = 0, a2 = 0;
  Dd.forEach((d, i) => { a1 += i ? d.entra : d.ab.size; a2 += i ? d.sale : 0; lleg.push(a1); aten.push(a2); });
  const paso = Math.max(30, Math.min(64, Math.floor(980 / nC))), izq = 46, top = 22, ejeY = 236, H = 300, der = 150;
  const mx = Math.max(1, ...lleg), p0 = mx / 4, mag = Math.pow(10, Math.floor(Math.log10(p0))), salto = Math.max(1, [1, 2, 5, 10].map(f => f * mag).find(f => f >= p0) || 10 * mag), max = Math.ceil(mx / salto) * salto;
  const W = Math.max(720, izq + nC * paso + der), X = (i) => izq + i * paso + paso / 2, Y = (v) => ejeY - v / max * (ejeY - top);
  let sv = '<svg viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '" style="display:block;max-width:none">';
  for (let v = salto; v <= max; v += salto) { const y = Y(v); sv += '<line x1="' + izq + '" x2="' + (W - der + 10) + '" y1="' + y.toFixed(1) + '" y2="' + y.toFixed(1) + '" class="gl" stroke-dasharray="2,4"/><text x="' + (izq - 6) + '" y="' + (y + 3).toFixed(1) + '" class="gs" font-size="9" text-anchor="end">' + v + '</text>'; }
  sv += '<line x1="' + izq + '" x2="' + (W - der + 10) + '" y1="' + ejeY + '" y2="' + ejeY + '" class="gl"/>';
  Dd.forEach((d, i) => {   // (la franja de cada reporte: clic, sus abiertas)
    const sel = R && R.key === d.c.key;
    sv += '<rect x="' + (X(i) - paso / 2) + '" y="' + top + '" width="' + paso + '" height="' + (ejeY - top) + '" fill="' + (sel ? 'rgba(14,142,163,.10)' : 'transparent') + '" data-graf="gp-ava" data-k="' + gpEsc(d.c.key) + '" data-i="ab" style="cursor:pointer"><title>' +
      gpEsc(d.c.titulo + ': siguen abiertas ' + d.ab.size + ' · llegaron ' + (i ? d.entra : d.ab.size + ' (las abiertas al inicio)') + ' (acumulado ' + lleg[i] + ') · se atendieron ' + (i ? d.sale : 0) + ' (acumulado ' + aten[i] + ')') + ' (clic: las abiertas de este reporte)</title></rect>';
  });
  const pts = (l) => l.map((v, i) => X(i).toFixed(1) + ',' + Y(v).toFixed(1)).join(' ');
  sv += '<polygon points="' + pts(lleg) + ' ' + aten.map((v, i) => [i, v]).reverse().map(([i, v]) => X(i).toFixed(1) + ',' + Y(v).toFixed(1)).join(' ') + '" fill="' + GP_AV_COLOR.zona + '" pointer-events="none"/>';
  sv += '<polyline points="' + pts(lleg) + '" fill="none" stroke="' + GP_AV_COLOR.llega + '" stroke-width="2.2" pointer-events="none"/><polyline points="' + pts(aten) + '" fill="none" stroke="' + GP_AV_COLOR.atiende + '" stroke-width="2.2" pointer-events="none"/>';
  Dd.forEach((d, i) => {
    for (const [l, mv, col, txt] of [[lleg, 'entra', GP_AV_COLOR.llega, 'llegaron'], [aten, 'sale', GP_AV_COLOR.atiende, 'se atendieron']]) {
      if (!i && mv === 'sale') continue;
      const sel = R && R.key === d.c.key && R.mov === mv, cy = Y(l[i]).toFixed(1);
      sv += '<g' + (i ? ' data-graf="gp-ava" data-k="' + gpEsc(d.c.key) + '" data-i="' + mv + '" style="cursor:pointer"' : '') + '><title>' + gpEsc(d.c.titulo + ': ' + txt + ' ' + (i ? d[mv] : d.ab.size + ' (las abiertas al inicio)') + ' · acumulado ' + l[i]) + (i ? ' (clic: cuáles)' : '') + '</title>' +
        '<circle cx="' + X(i).toFixed(1) + '" cy="' + cy + '" r="10" fill="transparent"/><circle cx="' + X(i).toFixed(1) + '" cy="' + cy + '" r="' + (sel ? 5.5 : 4) + '" fill="' + col + '" stroke="var(--caja)" stroke-width="1.5"/></g>';
    }
    sv += '<g data-graf="gp-ava" data-k="' + gpEsc(d.c.key) + '" data-i="ab" style="cursor:pointer"><title>' + gpEsc(d.c.titulo) + ' (clic: sus abiertas)</title><rect x="' + (X(i) - paso / 2) + '" y="' + (ejeY + 2) + '" width="' + paso + '" height="' + (H - ejeY - 4) + '" fill="transparent"/>' +
      '<text x="' + (X(i) + 4) + '" y="' + (ejeY + 13) + '" class="gt" font-size="10" text-anchor="end" transform="rotate(-45 ' + (X(i) + 4) + ' ' + (ejeY + 13) + ')"' + (R && R.key === d.c.key ? ' font-weight="700"' : '') + '>' + gpEsc(d.c.etiqueta) + '</text></g>';
  });
  // las etiquetas al final de cada linea y la distancia entre ellas
  const xf = X(nC - 1) + 10, y1 = Y(lleg[nC - 1]), y2 = Y(aten[nC - 1]), mid = (y1 + y2) / 2, l1 = Math.min(y1, mid - 15), l2 = Math.max(y2, mid + 15);   // (sin encimarse)
  sv += '<text x="' + xf + '" y="' + (l1 + 4).toFixed(1) + '" font-size="11" font-weight="700" fill="' + GP_AV_COLOR.llega + '">Llegaron: ' + lleg[nC - 1] + '</text>' +
    '<text x="' + xf + '" y="' + (l2 + 4).toFixed(1) + '" font-size="11" font-weight="700" fill="' + GP_AV_COLOR.atiende + '">Atendidas: ' + aten[nC - 1] + '</text>';
  if (nC > 1) sv += '<text x="' + xf + '" y="' + (mid + 4).toFixed(1) + '" class="gt" font-size="11">↕ ' + ult.ab.size + ' siguen abiertas</text>';
  sv += '<text x="' + X(0) + '" y="' + (Y(lleg[0]) - 9).toFixed(1) + '" class="gs" font-size="9.5" text-anchor="middle">' + lleg[0] + ' al inicio</text></svg>';
  h += '<div class="ley" style="margin:6px 0 2px;font-size:12px;display:flex;gap:14px;flex-wrap:wrap"><span><i style="display:inline-block;width:14px;height:3px;background:' + GP_AV_COLOR.llega + ';vertical-align:middle;margin-right:5px"></i>Abiertas que fueron llegando (acumulado, desde las del primer reporte)</span>' +
    '<span><i style="display:inline-block;width:14px;height:3px;background:' + GP_AV_COLOR.atiende + ';vertical-align:middle;margin-right:5px"></i>Atendidas: se respondieron o cerraron (acumulado)</span>' +
    '<span><i style="display:inline-block;width:14px;height:10px;background:' + GP_AV_COLOR.zona + ';vertical-align:middle;margin-right:5px"></i>Entre las dos: las que siguen abiertas</span></div>';
  return h + '<div style="overflow-x:auto">' + sv + '</div><div class="gpHint" style="margin-top:4px">Si las líneas se separan, se acumulan abiertas; si se juntan, se están atendiendo. Clic en un punto: las que llegaron o se atendieron en ese reporte; en la fecha o la franja: sus abiertas (y los cuatro números de arriba son de ese reporte). La tabla y los demás gráficos se filtran; otro clic lo suelta.</div></div>' +
    (panel ? '<div class="gpAvDer">' + panel + '</div>' : '') + '</div></div>';
}
/*
 * v1.450 — «JUNTAR REPETIDAS»: lo importado antes de que las repetidas se juntaran al importar (varios reportes semanales de la misma
 * carpeta). Por proyecto y numero queda uno: el del reporte mas reciente (la fecha del reporte de su carga; si no, cuando
 * se agrego), que trae el estado de ahora; lo que le falte (remitente, destinatarios, contrato, vencimiento...) se completa con los otros,
 * y las notas se juntan. Los demas se borran.
 */
const GP_JUNTA_CAMPOS = ['vence', 'conocimiento', 'plazo', 'deNombre', 'deOrg', 'para', 'paraOrg', 'ctoNombre', 'aconexId', 'aconexTipo', 'alerta'];
/** Los grupos de repetidas (de un proyecto, o de todos): [{ k, queda, item (como queda), quita: [registros], cambia }]. Pura. */
function gpJuntaPlan(D, pid) {
  const G = new Map();
  for (const r of (D && (D.registroTodo || D.registro)) || []) { if (!r.ref || (pid && r.pid !== pid)) continue; const k = r.pid + '|' + gpNorm(r.ref); if (!G.has(k)) G.set(k, []); G.get(k).push(r); }
  const fechaDe = (r) => { const c = r.carga && D.cargas && D.cargas[r.carga]; return (c && ((c.reporte && c.reporte.fecha) || gpFechaReporte(c.archivo) || gpFechaLocal(c.t))) || gpFechaLocal(gpIdTiempo(r.id) || r.cuando) || ''; };
  const out = [];
  for (const [k, l] of G) {
    if (l.length < 2) continue;
    const ord = l.map(r => ({ r, f: fechaDe(r), t: r.cuando || gpIdTiempo(r.id) || 0 })).sort((a, b) => (a.f < b.f ? 1 : a.f > b.f ? -1 : b.t - a.t));
    const queda = ord[0].r, item = Object.assign({}, queda);
    for (const { r } of ord.slice(1)) for (const c of GP_JUNTA_CAMPOS) if ((item[c] == null || item[c] === '') && r[c] != null && r[c] !== '') item[c] = r[c];
    const notas = [...new Set(ord.flatMap(x => String(x.r.notas || '').split('\n')).map(x => x.trim()).filter(Boolean))].join('\n');
    if (notas !== String(queda.notas || '').trim()) item.notas = notas.slice(0, 1500);
    delete item.id; delete item.cuando; delete item.quien;
    out.push({ k, queda, item, quita: ord.slice(1).map(x => x.r), cambia: GP_JUNTA_CAMPOS.concat(['notas']).some(c => String(item[c] == null ? '' : item[c]) !== String(queda[c] == null ? '' : queda[c])) });
  }
  return out;
}
/** La ventana de «Juntar repetidas»: lo que va a pasar, ejemplos, y hacerlo por tandas. */
function gpJuntaVentana(C) {
  const S = GP.reg, G = gpJuntaPlan(C.D, S.pid || ''); if (!G.length) { gpAvisoVentana('No hay comunicaciones repetidas en el registro.'); return; }
  const nom = {}; for (const p of C.lista) nom[p.pid] = p.nombre;
  const nQ = G.reduce((a, g) => a + g.quita.length, 0), ajenos = GP.admin ? 0 : G.reduce((a, g) => a + g.quita.filter(r => r.por && r.por !== GP.quien).length, 0);
  const h = '<div class="gpHint">' + (S.pid ? 'Proyecto: ' + gpEsc(nom[S.pid] || S.pid) : 'Todos los proyectos') + '</div><ul style="margin:8px 0;padding-left:18px">' +
    '<li><b>' + G.length + ' comunicación(es)</b> están más de una vez (mismo proyecto y número): quedan una vez cada una.</li>' +
    '<li>Queda la del <b>reporte más reciente</b> (trae el estado de ahora); lo que le falte (remitente, destinatarios, contrato, vencimiento) se completa con las otras y las notas se juntan.</li>' +
    '<li>Se borran <b>' + nQ + ' registro(s)</b> de más.' + (ajenos ? ' <span class="gpMal">' + ajenos + ' los registró otra persona: solo los borra ella o el administrador.</span>' : '') + '</li>' +
    '<li>Las cargas de «Excel cargados» siguen ahí: quitar un Excel quita solo lo que agregó y sigue en el registro.</li></ul>' +
    '<div class="gpHint">Por ejemplo:</div><ul style="margin:4px 0;padding-left:18px">' + G.slice(0, 8).map(g => '<li><b>' + gpEsc(g.queda.ref) + '</b> ' + gpEsc(String(g.queda.asunto || '').slice(0, 100)) + ' <span class="gpHint">— ' + (g.quita.length + 1) + ' veces' + (g.queda.estadoAconex ? '; queda «' + gpEsc(g.queda.estadoAconex) + '»' : '') + '</span></li>').join('') + (G.length > 8 ? '<li class="gpHint">y ' + (G.length - 8) + ' más</li>' : '') + '</ul>';
  gpModal('Juntar repetidas del registro', h, [{ t: 'Cancelar', fn: (mm) => mm.cierra() }, { t: 'Juntar repetidas', prim: true, fn: async (mm) => {
    const b = mm.el.querySelector('.gpMp .gpPrim'); b.disabled = true;
    const cambios = [];
    for (const g of G) { if (g.cambia) cambios.push({ clase: 'r', id: g.queda.id, item: g.item }); for (const r of g.quita) cambios.push({ clase: 'r', id: r.id, item: { borrado: true } }); }
    try {
      const j = await gpGuardaPorTandas(cambios, (n, t) => { b.textContent = 'Juntando ' + n + ' de ' + t + '...'; });
      const err = (j.errores || []).length;
      mm.cierra(); gpPinta();
      gpAvisoVentana(G.length + ' comunicación(es) repetida(s) juntada(s): ' + (nQ - err) + ' registro(s) de más borrado(s)' + (err ? '; ' + err + ' no se pudieron (los borra quien los registró o el administrador)' : '') + '.', !!err);
    } catch (e) { b.disabled = false; b.textContent = 'Juntar repetidas'; gpAvisoModal(mm.el, e.message); }
  } }], { ancho: 'min(760px,94vw)', alto: 'min(620px,88vh)' });
}
/*
 * v1.451 — LAS COMUNICACIONES DE OTRO PROYECTO (Erick, 07/11/2026: «si son errores de otro proyecto van a afectar al conteo del proyecto que
 * se quiera evaluar, esta exclusión que también actualice los gráficos»). En Aconex el contrato lo elige quien envia cada correo: si elige el
 * de otro proyecto, el reporte del document control lo trae. El asunto lo delata («DEO - <PROYECTO> - …»). Cada proyecto se reconoce por como
 * se nombran la mayoria de sus comunicaciones (y por su nombre en el portal); la que nombra otro proyecto se propone para excluir. Excluida,
 * no cuenta en ninguna parte (registro, graficos, evolucion, semaforos) y se puede volver a incluir; se guarda en el servidor (clave "ex:").
 */
const GP_OP_GENERICAS = new Set('hospital centro centros salud proyecto proyectos obra obras regional nacional instituto puesto establecimiento estrategico mejoramiento ampliacion creacion construccion servicio servicios del los las con para por general'.split(' '));
const GP_OP_DOC = new Set(('informe informes semanal semana mensual quincenal diario acta actas carta cartas oficio solicitud solicitudes notificacion notificaciones alerta alertas temprana tempranas registro ' +
  'reunion reuniones plan programa programacion cronograma entrega entregable presentacion revision observaciones observacion levantamiento respuesta consulta consultas comunicacion instruccion transmision ' +
  'valorizacion pago adelanto fianza garantia plazo adenda contrato supervision calidad ssoma seguridad ambiental social equipamiento medico documentos documento planos plano expediente tecnico estudio ' +
  'diseno avance riesgo riesgos evento compensable cotizacion requerimiento reiterativo urgente profesional profesionales personal reemplazo midp bep tdr anexo anexos ficha procura acceso formulario').split(' '));
/**
 * El proyecto que nombra el asunto al inicio: «DEO - OBRA DEL SUR - …» → { tag: 'OBRA DEL SUR', w: ['sur'] }. Sin «Re:», «RV:», «RECHAZADO:».
 * null si no empieza asi o si lo que nombra no es un proyecto («DEO - INFORME SEMANAL N°11 - …»). Pura.
 */
function gpEtiquetaAsunto(asunto) {
  let s = String(asunto || '').trim(), prev;
  do { prev = s; s = s.replace(/^\s*(re|rv|fw|fwd|reenviado|respuesta|rpta|rechazado|aceptado|reiterativo|urgente|importante)\s*[:\-–—]\s*/i, ''); } while (s !== prev);
  const m = s.match(/^\s*([A-Za-zÁÉÍÓÚÑáéíóúñ]{2,6})\s*[-–—]\s*([^-–—:]{2,80}?)\s*(?:[-–—:]|$)/);
  if (!m) return null;
  const tag = m[2].trim().replace(/\s+/g, ' '), w = [...new Set(gpNorm(tag).split(/[^a-z0-9ñ]+/).filter(x => x.length >= 3 && !GP_OP_GENERICAS.has(x)))];
  if (!w.length || /\d/.test(tag) || w.some(x => GP_OP_DOC.has(x))) return null;
  return { tag, w, u: gpNorm(m[1]) };   // (u: la unidad que lo envia, «deo»)
}
/** Las palabras propias del nombre de un proyecto del portal («100022-HOSPITAL MODELO» → modelo). Pura. */
function gpOpPalabras(nombre) { return gpNorm(String(nombre || '').replace(/^[\d.\s_-]+/, '')).split(/[^a-z0-9ñ]+/).filter(x => x.length >= 3 && !/\d/.test(x) && !GP_OP_GENERICAS.has(x) && !GP_OP_DOC.has(x)); }
/** El id de la decision sobre una comunicacion (excluida o de este proyecto): estable por proyecto y numero. Pura. */
function gpExId(pid, ref) { return 'x' + gpLocHuella(pid + '|' + gpNorm(ref)); }
/**
 * Las comunicaciones del registro cuyo asunto nombra otro proyecto. La forma propia de cada proyecto: las etiquetas de al menos el 15 % (y 3)
 * de sus comunicaciones, mas su nombre en el portal; sin una forma propia no se juzga. «otro»: el proyecto que nombra, si se conoce (por su
 * forma propia o su nombre). Devuelve [{ k ('pid|numero'), r, tag, otro, propio (como se nombran las de su proyecto), ex (la decision) }]. Pura.
 */
function gpOtroProyecto(D, lista) {
  const reg = (D && (D.registroTodo || D.registro)) || [], ex = (D && D.excluidas) || new Map(), P = new Map(), et = new Map();
  for (const r of reg) {
    const e = gpEtiquetaAsunto(r.asunto); et.set(r, e); if (!e || !r.pid) continue;
    if (!P.has(r.pid)) P.set(r.pid, { n: 0, t: new Map() });
    const x = P.get(r.pid), k = e.w.slice().sort().join(' '); x.n++;
    if (!x.t.has(k)) x.t.set(k, { n: 0, w: e.w, tags: {}, u: new Set() });
    const t = x.t.get(k); t.n++; t.tags[e.tag] = (t.tags[e.tag] || 0) + 1; t.u.add(e.u);
  }
  const firma = new Map(), propio = new Map(), unid = new Map();   // (unid: las unidades de su forma propia: solo se juzga lo que empieza igual, «DEO - …»)
  for (const [pid, x] of P) {
    const f = new Set(), u = new Set(), ord = [...x.t.values()].sort((a, b) => b.n - a.n);
    for (const t of ord) if (t.n >= Math.max(3, x.n * 0.15)) { t.w.forEach(w => f.add(w)); t.u.forEach(v => u.add(v)); }
    if (f.size) { firma.set(pid, f); unid.set(pid, u); propio.set(pid, Object.entries(ord[0].tags).sort((a, b) => b[1] - a[1])[0][0]); }
  }
  const nombres = new Map(); for (const p of lista || []) nombres.set(p.pid, new Set(gpOpPalabras(p.nombre)));
  const out = [];
  for (const r of reg) {
    const e = et.get(r), f = r.pid && firma.get(r.pid); if (!e || !f || !r.ref || !unid.get(r.pid).has(e.u)) continue;
    const nom = nombres.get(r.pid) || new Set();
    if (e.w.some(x => f.has(x) || nom.has(x))) continue;
    let otro = '';
    for (const [pid, s] of firma) if (pid !== r.pid && e.w.some(x => s.has(x))) { otro = pid; break; }
    if (!otro) for (const [pid, s] of nombres) if (pid !== r.pid && e.w.some(x => s.has(x))) { otro = pid; break; }
    const k = r.pid + '|' + gpNorm(r.ref);
    out.push({ k, r, tag: e.tag, otro, propio: propio.get(r.pid) || '', ex: ex.get(k) || null });
  }
  return out;
}
/** Las de otro proyecto de un proyecto (o de todos): las detectadas (con lo decidido) y las excluidas a mano. */
function gpOtroLista(C, pid) {
  const D = C.D, L = gpOtroProyecto(D, C.lista).filter(x => !pid || x.r.pid === pid), ks = new Set(L.map(x => x.k));
  for (const r of (D.registroTodo || D.registro)) {
    const k = r.pid + '|' + gpNorm(r.ref), ex = D.excluidas && D.excluidas.get(k);
    if (!ex || ks.has(k) || (pid && r.pid !== pid)) continue;
    ks.add(k); const e = gpEtiquetaAsunto(r.asunto); L.push({ k, r, tag: ex.proyecto || (e ? e.tag : ''), otro: ex.otro || '', propio: '', ex, manual: true });
  }
  return L;
}
/** Excluir (o dejar como de este proyecto, o volver a revisar) una lista de comunicaciones: los cambios para el servidor. Pura. */
function gpOtroCambios(lista, estado) {
  return lista.map(x => (estado ? { clase: 'ex', id: (x.ex && x.ex.id) || gpExId(x.r.pid, x.r.ref), item: { pid: x.r.pid, ref: x.r.ref, estado, proyecto: x.tag || '', otro: x.otro || '', asunto: String(x.r.asunto || '').slice(0, 200) } }
    : x.ex ? { clase: 'ex', id: x.ex.id, item: { borrado: true } } : null)).filter(Boolean);
}
/** La ventana «Comunicaciones de otro proyecto» (movible y de tamaño libre): revisar, excluir, dejar, volver a incluir y exportar. */
function gpOtroVentana(C) {
  const st = { ver: 'revisar', sel: null, msg: '' };
  const viejo = $g('gpOtroVent'); if (viejo) viejo.remove();
  const m = gpModal('Comunicaciones de otro proyecto', '', [{ t: 'Cerrar', fn: (mm) => mm.cierra() }], { id: 'gpOtroVent', ancho: 'min(1240px,97vw)', alto: 'min(780px,92vh)' });
  const sit = (x) => (!x.ex ? 'revisar' : x.ex.estado === 'excluida' ? 'excluidas' : 'propias');
  const SIT = { revisar: 'Por revisar', excluidas: 'Excluida', propias: 'De este proyecto' };
  let L = [];
  const pinta = () => {
    if (!m.el.isConnected) return;
    const C2 = gpCalcula(), S = GP.reg, nom = {}; for (const p of C2.lista) nom[p.pid] = p.nombre;
    L = gpOtroLista(C2, S.pid || '');
    const n = { revisar: 0, excluidas: 0, propias: 0, todas: L.length }; for (const x of L) n[sit(x)]++;
    if (st.sel == null) st.sel = new Set(L.filter(x => sit(x) === 'revisar').map(x => x.k));   // (las por revisar vienen marcadas)
    const vis = L.filter(x => st.ver === 'todas' || sit(x) === st.ver), marc = vis.filter(x => st.sel.has(x.k)), ej = L.find(x => x.tag && x.propio && x.otro) || L.find(x => x.tag && x.propio);
    let h = (st.msg ? '<div class="gpAviso gpBien">' + gpEsc(st.msg) + '</div>' : '') +
      '<div class="gpHint" style="margin-bottom:6px">Comunicaciones cuyo asunto nombra otro proyecto' + (ej ? ' («DEO - ' + gpEsc(ej.tag) + ' - …» en un proyecto cuyas comunicaciones dicen «DEO - ' + gpEsc(ej.propio) + ' - …»)' : '') + ': en Aconex, quien las envió eligió el contrato de este proyecto. ' +
      '<b>Excluidas no cuentan</b> en el registro, sus gráficos, la evolución, el avance ni los semáforos; se pueden volver a incluir. «Exportar a Excel» da la lista para pedir que corrijan el contrato en Aconex.' + (S.pid ? ' Proyecto: <b>' + gpEsc(nom[S.pid] || S.pid) + '</b>.' : '') + '</div>' +
      '<div class="gpBar"><select data-gpov="ver">' + [['revisar', 'Por revisar'], ['excluidas', 'Excluidas'], ['propias', 'De este proyecto'], ['todas', 'Todas']].map(([v, t]) => '<option value="' + v + '"' + (st.ver === v ? ' selected' : '') + '>' + t + ' (' + n[v] + ')</option>').join('') + '</select>' +
      '<button class="gpPrim" data-gpov="excluir"' + (marc.some(x => sit(x) !== 'excluidas') ? '' : ' disabled') + ' title="No cuentan en ninguna parte (se pueden volver a incluir)">Excluir las marcadas</button>' +
      '<button data-gpov="propia"' + (marc.some(x => sit(x) !== 'propias') ? '' : ' disabled') + ' title="Son de este proyecto: no se vuelven a proponer">Son de este proyecto</button>' +
      '<button data-gpov="revisar"' + (marc.some(x => x.ex) ? '' : ' disabled') + ' title="Vuelven a contar y a quedar por revisar">Volver a incluir</button>' +
      '<button data-gpov="excel" style="margin-left:auto" title="Lo que ves (o lo marcado), para pedir la corrección en Aconex">Exportar a Excel</button><span class="hint">' + marc.length + ' marcada(s) de ' + vis.length + '</span></div>';
    h += gpTablaSimple(['<input type="checkbox" data-gpovx="*"' + (vis.length && marc.length === vis.length ? ' checked' : '') + '>', 'N.º', 'Asunto', 'Proyecto en el registro', 'El asunto nombra', 'Lo envió', 'Estado en Aconex', 'Situación'], vis.map(x => [
      '<input type="checkbox" data-gpovx="' + gpEsc(x.k) + '"' + (st.sel.has(x.k) ? ' checked' : '') + '>', '<span class="gpCel" data-gpa="regEdita|' + gpEsc(x.r.id) + '" title="Abrir el registro">' + gpEsc(x.r.ref) + '</span>', gpEsc(String(x.r.asunto || '').slice(0, 140)),
      gpEsc(nom[x.r.pid] || x.r.pid), '<b>' + gpEsc(x.tag || '—') + '</b>' + (x.otro ? '<div class="gpHint">es de ' + gpEsc(nom[x.otro] || x.otro) + '</div>' : x.manual ? '<div class="gpHint">excluida a mano</div>' : ''),
      gpEsc(x.r.deOrg || x.r.de || ''), gpEsc(x.r.estadoAconex || ''),
      '<span class="' + (sit(x) === 'revisar' ? 'gpMal' : 'gpHint') + '">' + SIT[sit(x)] + '</span>' + (x.ex ? '<div class="gpHint">' + gpEsc(gpCargaFecha(x.ex.cuando)) + (x.ex.por ? ' · ' + gpEsc(x.ex.por) : '') + '</div>' : '')]),
      L.length ? 'Ninguna en esta vista.' : 'No hay comunicaciones que parezcan de otro proyecto.').replace('max-height:340px', 'max-height:none');
    m.cuerpo.innerHTML = h;
    m.el.querySelector('.gpCab .gpSub').textContent = n.revisar + ' por revisar · ' + n.excluidas + ' excluida(s)';
  };
  const guarda = async (lista, estado, txt) => {
    const cambios = gpOtroCambios(lista, estado); if (!cambios.length) return;
    try { const j = await gpGuardaPorTandas(cambios); const err = (j.errores || []).length; st.msg = (cambios.length - err) + ' ' + txt + (err ? '; ' + err + ' no se pudieron (lo cambia quien lo decidió o el administrador)' : '') + '.'; }
    catch (e) { st.msg = ''; gpAvisoModal(m.el, e.message); }
    st.sel = new Set(); gpPinta(); pinta();
  };
  m.el.addEventListener('change', (e) => {
    const v = e.target.closest('[data-gpov="ver"]'); if (v) { st.ver = v.value; st.msg = ''; st.sel = null; pinta(); return; }   // (al cambiar de vista, las por revisar vuelven a venir marcadas)
    const x = e.target.closest('[data-gpovx]'); if (!x) return;
    const k = x.getAttribute('data-gpovx'), vis = L.filter(z => st.ver === 'todas' || sit(z) === st.ver);
    if (k === '*') vis.forEach(z => (x.checked ? st.sel.add(z.k) : st.sel.delete(z.k))); else if (x.checked) st.sel.add(k); else st.sel.delete(k);
    pinta();
  });
  m.el.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-gpov]'); if (!b || b.disabled || b.tagName === 'SELECT') return;
    const a = b.getAttribute('data-gpov'), vis = L.filter(z => st.ver === 'todas' || sit(z) === st.ver), marc = vis.filter(z => st.sel.has(z.k));
    if (a === 'excluir') await guarda(marc.filter(z => sit(z) !== 'excluidas'), 'excluida', 'comunicación(es) excluida(s): ya no cuentan en el registro ni en los gráficos');
    else if (a === 'propia') await guarda(marc.filter(z => sit(z) !== 'propias'), 'propia', 'comunicación(es) quedan como de este proyecto');
    else if (a === 'revisar') await guarda(marc.filter(z => z.ex), '', 'comunicación(es) vuelven a contar (por revisar)');
    else if (a === 'excel') {
      const l = marc.length ? marc : vis; if (!l.length) return;
      const C2 = gpCalcula(), nom = {}; for (const p of C2.lista) nom[p.pid] = p.nombre;
      const pr = GP.reg.pid ? String(nom[GP.reg.pid] || GP.reg.pid).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w]+/g, '-').slice(0, 40) : 'PORTAFOLIO';
      gpExporta('COMUNICACIONES_DE_OTRO_PROYECTO_' + pr + '_' + C2.hoy.slice(8, 10) + C2.hoy.slice(5, 7) + C2.hoy.slice(0, 4), ['No. de correo', 'Asunto', 'Contrato en Aconex', 'De', 'De organización', 'Para', 'Para organización', 'Enviado', 'Estado en Aconex', 'El asunto nombra', 'Proyecto en el registro', 'Situación'],
        l.map(x => [x.r.ref, x.r.asunto, x.r.ctoNombre || x.r.contrato || '', x.r.deNombre || '', x.r.deOrg || '', x.r.para || '', x.r.paraOrg || '', x.r.fecha || '', x.r.estadoAconex || '', x.tag || '', nom[x.r.pid] || x.r.pid, SIT[sit(x)]]));
    }
  });
  pinta();
  return m;
}
function gpPestRegistro(C) {
  const S = GP.reg, V = gpRegVista(C), selM = S.meses || [];
  const cuenta = (lista, f) => { const o = {}; for (const z of lista) { const k = f(z); o[k] = (o[k] || 0) + 1; } return o; };
  const porE = cuenta(V.salvo('estado'), z => GP_RELOJ_TXT[z.k.estado]), porT = cuenta(V.salvo('tipo'), z => (GP_TIPOS[z.r.tipo] || GP_TIPOS.otro).nombre);
  const porC = { ECC: 0, PSC: 0 }; for (const z of V.salvo('cto')) for (const c of gpCtosDe(z.r, z.k)) porC[c] = (porC[c] || 0) + 1;   // v1.439: + por contrato; v1.455: la que va en los dos, en los dos
  const zm = V.salvo('meses'), cM = cuenta(zm, z => z.mes), mesesOrd = Object.keys(cM).sort(), porM = {};
  for (const m of mesesOrd) porM[gpMesTxt(m)] = cM[m];
  const colE = (k) => GP_COLOR[GP_RELOJ_C[Object.keys(GP_RELOJ_TXT).find(x => GP_RELOJ_TXT[x] === k)] || 'n'];
  let h = '<div class="gpAviso">Registro interno de ANIN para seguir los plazos del contrato (NEC4). La comunicación formal sigue siendo la de Aconex; aquí se ve qué vence y quién debe responder. Los plazos por defecto son los del NEC4 ECC (con el contratista) y los del NEC4 PSC (con la supervisión), en días, y se ajustan por proyecto en «Ajustes»: revísalos con cada contrato. ' +
    'La tabla, el resumen y el Excel van en el formato del reporte del document control: las comunicaciones del contratista (ECC) y las de la supervisión (PSC) —la retroalimentación va en los dos contratos— y el RESUMEN (por organización, por tipo y por responsable; y «Supervisión»), con el reloj NEC al lado; «Meses» elige por la fecha del correo.</div>' +
    '<div class="gpBar"><button class="gpPrim" data-gpa="regNuevo">+ Nuevo registro</button><button data-gpa="regImporta" title="El Excel (o CSV) que exportas desde Aconex: Correspondencia → Exportar; o el reporte del document control">Importar Excel de Aconex</button>' +
    // v1.449: la carpeta de tu equipo; v1.461: la de ESTE proyecto (con «Todos los proyectos», otra aparte), y «Actualizar» trae sus Excel nuevos
    ((nomL) => '<button data-gpa="regCarpeta" title="' + gpEsc(S.pid ? 'La carpeta de este proyecto con los Excel de Aconex del document control (en tu equipo): reconoce sus reportes de Aconex. Cada proyecto tiene la suya. Los archivos no se suben' : 'Una carpeta de tu equipo con los Excel de Aconex del document control (una subcarpeta por proyecto): reconoce sus subcarpetas y sus reportes de Aconex. Los archivos no se suben') + '">Importar carpeta' + (nomL ? ' «' + gpEsc(nomL) + '»' : '') + '</button>' +
      (nomL ? '<button data-gpa="regCarpAct" title="' + gpEsc('Vuelve a leer la carpeta «' + nomL + '» y trae los Excel de Aconex nuevos que agregó el document control (van a «Revisar e importar»)') + '">↻ Actualizar</button>' : ''))((gpLocDe() || {}).raiz || gpLocRecuerda(gpLocK())) +
    (GP.od.estado && GP.od.estado.conectada && GP.od.estado.carpeta ? '<button data-gpa="odVer" title="Los Excel de Aconex que el document control sube a la carpeta de OneDrive (una subcarpeta por proyecto)">Carpeta de OneDrive' + (GP.od.cont && GP.od.cont.nuevos ? ' <span class="n">' + GP.od.cont.nuevos + '</span>' : '') + '</button>' : '') +   // v1.439
    (GP.admin ? '<button data-gpa="regAconex" title="Lee el correo de un proyecto de Aconex con la sesión del panel «Aconex» del visor">Traer de Aconex</button>' : '') +
    (GP.admin && !GP.soloLectura ? '<button data-gpa="dashCfg" title="El nivel de prioridad de cada tipo de comunicación (lo usan «por prioridad y contrato» y «prioridad alta») y el tipo de cada proyecto">Tipo de proyecto y prioridad</button>' : '') +   // v1.459
    '<button data-gpa="regCargas" title="Los Excel importados al registro: lo que agregó cada uno, y quitarlo si te equivocaste">Excel cargados</button>' +   // v1.446
    '<select data-gpf="regPid">' + gpProyOpciones(C, S.pid, 'Todos los proyectos') + '</select>' + gpRepSelector(C, S) +
    '<details class="gpMes"' + (S.mesAbierto ? ' open' : '') + '><summary data-gpa="regMesAbre" title="Por la fecha de cada correo; puedes elegir varios">Meses: ' + gpEsc(selM.length ? selM.slice().sort().map(gpMesTxt).join(', ') : 'todos') + ' ▾</summary><div class="gpMesOp">' +
      '<div class="gpBar" style="margin:0 0 4px"><button data-gpa="regMesTodos">Todos los meses</button></div>' +
      mesesOrd.slice().reverse().concat(selM.filter(m => !(m in cM))).map(m => '<label><input type="checkbox" data-gpf="regMes" value="' + gpEsc(m) + '"' + (selM.includes(m) ? ' checked' : '') + '> ' + gpEsc(gpMesTxt(m)) + ' <span class="gpHint">(' + (cM[m] || 0) + ')</span></label>').join('') + '</div></details>' +
    '<input data-gpf="regQ" placeholder="Buscar número, asunto, persona..." value="' + gpEsc(S.q) + '" style="min-width:200px">' +
    '<button data-gpa="regExcel" style="margin-left:auto" title="DATA (con la supervisión: DATA CONT y Super), RESUMEN y RELOJ NEC: lo que ves con estos filtros">Exportar a Excel</button></div>';
  const fil = gpRegFiltrosTxt(S).concat(selM.length ? ['meses ' + selM.slice().sort().map(gpMesTxt).join(', ')] : []);
  if (fil.length) h += '<div class="gpBar"><span class="gpChip">Filtro: ' + gpEsc(fil.join(' · ')) + ' <button data-gpa="regQuita">Quitar</button></span></div>';
  if (S.carga) {   // v1.446: solo lo que agrego un Excel cargado
    const g = gpCargasLista(C).find(x => x.clave === S.carga.clave);
    h += '<div class="gpBar gpCargaSel"><span class="gpChip">Solo lo que agregó «' + gpEsc(S.carga.nombre) + '» (' + V.base.length + ')' + (g && !g.quitada ? ' <button class="gpQuita" data-gpa="regCargaQuita"' + (gpCargaPuede(g) ? '' : ' disabled title="Lo quita quien lo cargó o el administrador"') + '>Quitar del registro</button>' : '') +
      ' <button data-gpa="regCargaTodo" title="Volver a ver todo el registro">Ver todo</button></span></div>';
  }
  // v1.450: las repetidas que ya quedaron en el registro (importadas antes de que se juntaran al importar)
  const rp = gpJuntaPlan(C.D, S.pid || '');
  if (rp.length) h += '<div class="gpAviso">Hay <b>' + rp.length + ' comunicación(es) repetida(s)</b> en el registro (mismo proyecto y número): ' + rp.reduce((a, g) => a + g.quita.length, 0) + ' registro(s) de más. Pasa al importar varios reportes del document control antes de la v1.450. ' +
    '<button data-gpa="regJunta" title="Deja una por comunicación (la del reporte más reciente) y completa lo que le falte con las otras">Juntar repetidas</button></div>';
  // v1.451: las que parecen de otro proyecto (por revisar) y las excluidas
  const OPl = gpOtroLista(C, S.pid || ''), opRev = OPl.filter(x => !x.ex), opExc = OPl.filter(x => x.ex && x.ex.estado === 'excluida');
  if (opRev.length) {
    const tg = {}; for (const x of opRev) tg[x.tag || '(sin nombre)'] = (tg[x.tag || '(sin nombre)'] || 0) + 1;
    const props = [...new Set(opRev.map(x => x.propio).filter(Boolean))];
    h += '<div class="gpAviso gpOtroAv"><b>' + opRev.length + ' comunicación(es) parecen de otro proyecto</b>: su asunto nombra ' + Object.entries(tg).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([t, n]) => '«' + gpEsc(t) + '» (' + n + ')').join(', ') +
      (S.pid && props.length === 1 ? ', y las de este proyecto dicen «' + gpEsc(props[0]) + '»' : '') + '. Es el contrato equivocado en Aconex (lo elige quien envía el correo). Mientras no las excluyas, cuentan en el registro y en los gráficos. ' +
      '<button data-gpa="regOtro" title="Revisarlas y excluirlas de los conteos (se pueden volver a incluir)">Revisar</button></div>';
  }
  if (opExc.length) h += '<div class="gpBar"><span class="gpChip">' + opExc.length + ' excluida(s) por ser de otro proyecto: no cuentan en el registro, los gráficos, la evolución ni los semáforos <button data-gpa="regOtro">Ver</button></span></div>';
  if (S.rep && V.setRep) h += '<div class="gpHint" style="margin:-4px 0 8px">«Evolución»: ' + gpEsc(gpEvTxt(S.rep)) + ' — ' + V.setRep.size + ' comunicación(es) en el reporte, ' + V.vis.length + ' en el registro con estos filtros' + (V.setRep.size > V.base.filter(z => V.setRep.has(z.r.pid + '|' + gpNorm(z.r.ref))).length ? ' (las que no se importaron no están en el registro)' : '') + '.</div>';
  V.avDash = gpAvDash(C, V, S);   // v1.458: los graficos del Dashboard DEO al costado del avance y de la evolucion
  h += '<div class="gpGraf">' + gpAvanceHtml(V, S) + gpEvolucionHtml(V, S) + gpRepVeHtml(C, V, S) + poBarras(porE, 'Relojes por estado (clic: filtra)', colE, { id: 'gp-re', sel: S.estado, todas: true }) + poBarras(porT, 'Por tipo (clic: filtra)', () => '#3b7dd8', { id: 'gp-rt', sel: S.tipo, todas: true }) +
    poBarras(porC, 'Por contrato: ECC (contratista) y PSC (supervisión) (clic: filtra)', (k) => (k === 'PSC' ? '#7a5cc4' : '#0e8ea3'), { id: 'gp-rc', sel: S.cto, orden: false, todas: true }) +
    poBarras(porM, 'Por mes del correo (clic: elige; varios a la vez)', () => '#1aa39a', { id: 'gp-rm', sel: selM.length ? selM.map(gpMesTxt) : null, orden: false, todas: true }) + ((V.avDash && V.avDash.fila) || '') + '</div>';   // (v1.459: + «prioridad alta»)
  // el RESUMEN del document control: cada tabla con todo lo elegido, salvo su propia fila y el estatus (asi lo elegido se ve entre lo demas)
  const mixto = GP.resMixto = V.mixto;   // v1.455: del contratista y de la supervision, como el document control
  // (sin el contrato, la organizacion ni el estatus elegidos: un clic en «Supervisión» no la hace desaparecer y otro clic la suelta)
  h += '<h3 class="sec" style="margin-top:4px">Resumen (como el del document control)' + (mixto ? ' <span class="gpHint" style="text-transform:none;letter-spacing:0">— las tres primeras, del contratista (ECC; en un proyecto que solo tiene PSC, ese PSC); «Supervisión», de la supervisión (PSC) de los proyectos con contratista; «En los dos contratos», las que van en los dos (como la retroalimentación: tu document control las pone en las dos hojas, por eso se cuentan en las dos tablas)</span>' : '') + '</h3><div class="gpGraf gpPvs">' +
    ((pv) => '<div class="gpPvCol">' + pv[0] +   // v1.459: «Supervisión», debajo de «Por organización»
      (mixto ? gpPivoteHtml(gpPivote(V.salvo('org', 'estatus', 'cto', 'lado').filter(z => z.lado.s), GP_DC_SUPER[2]), GP_DC_SUPER[3], 'Supervisión', S.lado === 's' ? S.org : null, S.estatus) : '') + '</div>' +   // v1.455: + la de la supervision
      pv[1] + pv[2] + (mixto ? gpDcAmbosHtml(V, S) : '') +   // v1.457: + las que van en los dos contratos (v1.459: donde estaba «Supervisión»)
      (V.avDash && V.avDash.res ? '<div class="gpPvCol">' + V.avDash.res + '</div>' : ''))(   // v1.459: a la derecha, «por prioridad y contrato» y «por organización»
    GP_DC_RESUMEN.map(([d, tit, i, id]) => { const f = V.salvo(d, 'estatus'); return gpPivoteHtml(gpPivote(mixto ? f.filter(z => z.lado.c) : f, i), id, tit.charAt(0) + tit.slice(1).toLowerCase(), mixto && S.lado === 's' && d === 'org' ? null : S[d], S.estatus); })) + '</div>';
  // v1.448: cada celda con un valor ELIGE (como el resumen y los graficos de arriba): contrato, tipo, el correo, el mes del correo, quien lo
  // envia y su organizacion, destinatarios, para organizacion, estatus, reloj y proyecto; otro clic lo suelta
  // (con su propio prefijo, «gpc-»: no se confunden con las barras de los graficos; el clic las lleva al mismo filtro)
  const el = (id, k, on, html) => (id && k ? '<span class="gpCel' + (on ? ' on' : '') + '" data-graf="gpc-' + id + '" data-k="' + gpEsc(k) + '" title="Clic: solo esto (otro clic lo suelta)">' + html + '</span>' : html);
  h += gpTablaSimple(GP_DC_COLS.concat(['Reloj NEC', 'Proyecto', '']), V.vis.map(z => {
    const t = GP_TIPOS[z.r.tipo] || GP_TIPOS.otro, dc = z.dc, corto = (v) => { const s = String(v || ''); return s ? '<span title="' + gpEsc(s) + '">' + gpEsc(s.length > 38 ? s.slice(0, 36) + '…' : s) + '</span>' : ''; };
    const rel = GP_RELOJ_TXT[z.k.estado];
    return [el(dc[0] ? 'gp-rc' : '', 'PSC', S.cto === 'PSC', corto(dc[0])), el(dc[1] ? 'gp-rc' : '', 'ECC', S.cto === 'ECC', corto(dc[1])), el('gp-pvt', dc[2], S.tipoA === dc[2], gpEsc(dc[2])), el('gp-dref', dc[3], S.ref === dc[3], gpEsc(dc[3])),
      gpEsc(dc[4]) + (z.r.notas ? '<div class="gpHint">' + gpEsc(z.r.notas.slice(0, 160)) + '</div>' : ''),
      el(z.mes ? 'gp-rm' : '', z.mes ? gpMesTxt(z.mes) : '', selM.includes(z.mes), '<span style="white-space:nowrap">' + gpFechaDC(dc[5]) + '</span>'),
      '<span style="white-space:nowrap">' + gpFechaDC(dc[6]) + '</span>' + (z.k.plazo != null && !z.r.vence ? '<div class="gpHint">plazo NEC: ' + z.k.plazo + ' d</div>' : ''),
      el('gp-dde', dc[7], S.de === dc[7], gpEsc(dc[7])), el('gp-ddo', dc[8], S.deOrg === dc[8], gpEsc(dc[8])), el('gp-pvr', dc[9], S.resp === dc[9], gpEsc(dc[9])), el('gp-pvo', dc[10], S.org === dc[10], gpEsc(dc[10])),
      el('gp-pve', dc[11], S.estatus === dc[11], '<b style="color:' + (GP_ESTATUS_COLOR[dc[11]] || 'inherit') + '">' + gpEsc(dc[11]) + '</b>'),
      el('gp-re', rel, S.estado === rel, '<span style="white-space:nowrap"><i class="gpDot" style="background:' + GP_COLOR[GP_RELOJ_C[z.k.estado]] + '"></i>' + rel + (z.k.dias != null ? ' <b>' + (z.k.dias < 0 ? z.k.dias : '+' + z.k.dias) + ' d</b>' : '') + '</span>') +
        (z.k.fuera613 ? '<div class="gpMal" title="Notificada más de 8 semanas después de que el contratista conoció el evento (61.3)">fuera de las 8 semanas (61.3)</div>' : '') +
        '<div class="gpHint">' + z.k.contrato + ' · ' + gpEsc(t.nombre) + (t.clausula ? ' (' + gpEsc(t.clausula) + ')' : '') + (z.k.responde ? ' · responde ' + gpEsc(z.k.responde) : '') + (z.r.respondido || z.r.cerrado ? ' · ' + (z.r.cerrado ? 'cerrada ' : 'respondida ') + gpFechaCorta(z.r.respondido || z.r.cerrado) : '') + '</div>',
      el(GP.dock ? '' : 'gp-dpid', z.r.pid, S.pid === z.r.pid, gpEsc(V.nom[z.r.pid] || z.r.pid || '—')),
      '<span style="white-space:nowrap"><button data-gpa="regEdita|' + gpEsc(z.r.id) + '" style="font-size:11.5px;padding:2px 7px">Editar</button>' +
      (z.k.abierto ? ' <button data-gpa="regResp|' + gpEsc(z.r.id) + '" style="font-size:11.5px;padding:2px 7px" title="' + (z.r.tipo === 'alerta' ? 'Cerrar la alerta temprana con fecha de hoy' : 'Anotar que se respondió hoy') + '">' + (z.r.tipo === 'alerta' ? 'Cerrar' : 'Respondida hoy') + '</button>' : '') + '</span>'];
  }), C.D.registro.length ? 'Nada con ese filtro.' : 'El registro está vacío. Agrega la primera comunicación con «+ Nuevo registro» o importa el Excel de Aconex.').replace('max-height:340px', 'max-height:none');
  return h;
}
/** «Exportar a Excel»: lo que se ve, en el formato del document control (DATA y RESUMEN) y con el reloj NEC (RELOJ NEC). */
async function gpExportaDC(C) {
  const S = GP.reg, V = gpRegVista(C), filas = V.vis;
  if (!filas.length) { gpAvisoVentana('No hay comunicaciones con estos filtros.', true); return; }
  const ctos = [...new Set(filas.flatMap(z => gpCtosDe(z.r, z.k)))].sort(), proy = S.pid ? (V.nom[S.pid] || S.pid) : '', meses = (S.meses || []).slice().sort();   // (v1.455: con el otro contrato)
  const corto = (t) => String(t).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
  const nombre = ['REPORTE_COM', ctos.length === 1 ? ctos[0] : 'ECC-PSC', proy ? corto(proy) : 'PORTAFOLIO', C.hoy.slice(8, 10) + C.hoy.slice(5, 7) + C.hoy.slice(0, 4)].concat(meses.length ? [meses.map(gpMesTxt).join('_')] : []).join('_');
  const notas = ['Registro contractual NEC del portal, en el formato del reporte del document control', 'Proyecto: ' + (proy || 'todos'), 'Contrato: ' + ctos.join(' y '),
    'Meses (fecha del correo): ' + (meses.length ? meses.map(gpMesTxt).join(', ') : 'todos'), 'Otros filtros: ' + (gpRegFiltrosTxt(S).concat(S.q ? ['búsqueda "' + S.q + '"'] : []).join(' · ') || 'ninguno'),
    'Estatus a la fecha: ' + gpFechaDC(C.hoy), filas.length + ' comunicación(es)'];
  if (V.RV) notas.splice(2, 0, 'Reporte del document control: ' + ([...new Set(Object.values(V.RV.fechas))].length === 1 ? 'el del ' + gpFechaDC(Object.values(V.RV.fechas)[0]) : 'el último de cada proyecto') + ' (el estatus, el que decía ese reporte)');   // v1.452
  try {
    const XL = await poXlsx();
    const wb = gpLibroDC(XL, filas.map(z => ({ dc: z.dc, nec: gpFilaNEC(z.r, z.k, V.nom[z.r.pid]), ctos: gpCtosDe(z.r, z.k), lado: z.lado })), notas);   // (v1.455: + sus contratos y su lado)
    // v1.452: el avance por reporte del document control (lo de «Avance» y «Evolución»: con todos los reportes y los mismos filtros)
    if (V.EV && V.EV.cols.length) {
      const { Dd } = gpEvCuentas(V, S), cab = ['Reporte', 'Fecha', 'Abiertas (pendientes y vencidas)', 'Pendientes', 'Vencidas', 'Llegaron (abiertas nuevas)', 'Se atendieron', 'Comunicaciones que trae el reporte'];
      const aoa = [cab].concat(Dd.map((d, i) => { const tot = [...d.c.items.keys()].length; return [d.c.etiqueta, d.c.fecha, d.ab.size, d.ab.size - d.venc, d.venc, i ? d.entra : '', i ? d.sale : '', tot]; }));
      const w = XL.utils.aoa_to_sheet(aoa); w['!cols'] = [{ wch: 12 }, { wch: 12 }, { wch: 18 }, { wch: 12 }, { wch: 10 }, { wch: 16 }, { wch: 14 }, { wch: 16 }];
      XL.utils.book_append_sheet(wb, w, 'AVANCE POR REPORTE');
    }
    // v1.462: con formato institucional (la portada con el logo de ANIN, y las hojas con estilo; los datos y sus columnas, los mismos)
    if (typeof poGuardaExcel === 'function') await poGuardaExcel(XL, wb, nombre + '.xlsx', { titulo: 'Registro de comunicaciones Aconex', subtitulo: 'En el formato del reporte del document control', proyecto: proy || 'Todos los proyectos',
      notas: notas.slice(1).filter(t => !/^Proyecto: /.test(t)), hojas: { DATA: 'Las comunicaciones (formato del document control)', 'DATA CONT': 'Las comunicaciones con el contratista', Super: 'Las comunicaciones con la supervisión', RESUMEN: 'Los totales', 'RELOJ NEC': 'Los plazos NEC de cada comunicación', 'AVANCE POR REPORTE': 'El avance por reporte del document control' } });
    else XL.writeFile(wb, nombre + '.xlsx');
  } catch (e) { gpAvisoVentana('No se pudo exportar: ' + e.message, true); }
}
function gpRegForm(C, r) {
  r = r || { tipo: 'ec', de: 'Contratista', contrato: 'ECC', fecha: C.hoy, pid: GP.reg.pid || (C.lista[0] || {}).pid || '' };
  const nuevo = !r.id, cto0 = gpContratoDe(r, C.D.proys[r.pid]), parte0 = gpParte(cto0);   // v1.439
  const html = '<div class="gpFrm">' +
    '<label>Proyecto</label><select id="gpF_pid">' + gpProyOpciones(C, r.pid, '(sin proyecto)') + '</select>' +
    '<label>Contrato</label><select id="gpF_contrato">' + ['ECC', 'PSC'].map(x => '<option value="' + x + '"' + (x === cto0 ? ' selected' : '') + '>' + gpEsc(GP_CONTRATOS[x].titulo) + '</option>').join('') + '</select>' +
    '<label>Tipo</label><select id="gpF_tipo">' + Object.entries(GP_TIPOS).map(([k, t]) => '<option value="' + k + '"' + (k === r.tipo ? ' selected' : '') + '>' + gpEsc(t.nombre) + (t.clausula ? ' (NEC4 ' + t.clausula + ')' : '') + '</option>').join('') + '</select>' +
    '<label></label><div class="gpHint" id="gpF_ayuda"></div>' +
    '<label>N.º / referencia</label><input id="gpF_ref" value="' + gpEsc(r.ref || '') + '" placeholder="p. ej. el número del correo en Aconex">' +
    '<label>Asunto</label><input id="gpF_asunto" value="' + gpEsc(r.asunto || '') + '">' +
    '<label>Lo envía</label><select id="gpF_de">' + [parte0, 'ANIN'].map(x => '<option' + (x === r.de ? ' selected' : '') + '>' + x + '</option>').join('') + '</select>' +
    '<label>Debe responder</label><select id="gpF_responde"><option value="">(nadie: sin reloj)</option>' + ['ANIN', parte0].map(x => '<option' + (x === (r.responde == null ? '' : r.responde) ? ' selected' : '') + '>' + x + '</option>').join('') + '</select>' +
    '<label>De (persona)</label><input id="gpF_deNombre" value="' + gpEsc(r.deNombre || '') + '" placeholder="quien lo envía, como en Aconex (opcional)">' +   // v1.445: las columnas «De» y «Destinatarios» del formato del document control
    '<label>Destinatarios</label><input id="gpF_para" value="' + gpEsc(r.para || '') + '" placeholder="a quién va (opcional; varios con «;»)">' +
    '<label>Fecha (enviado)</label><input id="gpF_fecha" type="date" value="' + gpEsc(r.fecha || '') + '">' +
    '<label>Fecha en que el contratista lo conoció</label><input id="gpF_conocimiento" type="date" value="' + gpEsc(r.conocimiento || '') + '" title="Solo para eventos compensables: el contratista debe notificar dentro de las 8 semanas (61.3)">' +
    '<label>Plazo (días)</label><input id="gpF_plazo" type="number" min="0" max="365" value="' + gpEsc(r.plazo == null ? '' : r.plazo) + '" placeholder="vacío = el del tipo y el proyecto">' +
    '<label>Vence (si trae fecha propia)</label><input id="gpF_vence" type="date" value="' + gpEsc(r.vence || '') + '">' +
    '<label>Respondido el</label><input id="gpF_respondido" type="date" value="' + gpEsc(r.respondido || '') + '">' +
    '<label>Cerrado el</label><input id="gpF_cerrado" type="date" value="' + gpEsc(r.cerrado || '') + '">' +
    '<label>Notas</label><textarea id="gpF_notas">' + gpEsc(r.notas || '') + '</textarea></div>' +
    (r.origen && r.origen !== 'manual' ? '<div class="gpHint" style="margin-top:8px">Origen: ' + gpEsc(r.carga && C.D.cargas[r.carga] && /^loc\./.test(C.D.cargas[r.carga].archivoId || '') ? 'Carpeta de tu equipo' : ({ excel: 'Excel de Aconex', aconex: 'Aconex', onedrive: 'Carpeta de OneDrive', visor: 'Alerta propuesta por el visor', sala: 'Sala de coordinación' }[r.origen] || r.origen)) + (r.aconexTipo ? ' · tipo en Aconex: ' + gpEsc(r.aconexTipo) : '') +
      (r.carga && C.D.cargas[r.carga] ? ' · Excel: «' + gpEsc((C.D.cargas[r.carga].carpeta ? C.D.cargas[r.carga].carpeta + ' / ' : '') + (C.D.cargas[r.carga].archivo || 'sin nombre')) + '», cargado el ' + gpEsc(gpCargaFecha(C.D.cargas[r.carga].t)) + ' (se quita en «Excel cargados»)' : '') + '</div>' : '') +   // v1.446
    (r.por ? '<div class="gpHint">Registrado por ' + gpEsc(r.por) + (r.quien && r.quien !== r.por ? ' · último cambio: ' + gpEsc(r.quien) : '') + '</div>' : '');
  const botones = [];
  if (!nuevo && (GP.admin || r.por === GP.quien)) botones.push({ t: 'Borrar', fn: async (m) => { if (!confirmaEnBoton(m.el, 'Borrar')) return; try { await gpGuarda([{ clase: 'r', id: r.id, item: { borrado: true } }]); m.cierra(); gpPinta(); } catch (e) { gpAvisoModal(m.el, e.message); } } });
  if (!nuevo && r.ref) {   // v1.451: es de otro proyecto (el contrato equivocado en Aconex): sale de los conteos, o vuelve
    const kx = r.pid + '|' + gpNorm(r.ref), ex = C.D.excluidas && C.D.excluidas.get(kx), fuera = !!(ex && ex.estado === 'excluida');
    botones.push({ t: fuera ? 'Volver a incluir' : 'Excluir: es de otro proyecto', fn: async (m) => {
      const e = gpEtiquetaAsunto(r.asunto), x = { k: kx, r, tag: (ex && ex.proyecto) || (e ? e.tag : ''), otro: (ex && ex.otro) || '', ex };
      try { await gpGuarda(gpOtroCambios([x], fuera ? '' : 'excluida')); m.cierra(); gpPinta(); gpAvisoVentana(fuera ? 'Vuelve a contar en el registro y en los gráficos.' : 'Excluida por ser de otro proyecto: ya no cuenta en el registro ni en los gráficos (se ve en «Comunicaciones de otro proyecto»).'); }
      catch (err) { gpAvisoModal(m.el, err.message); }
    } });
  }
  botones.push({ t: 'Cancelar', fn: (m) => m.cierra() });
  botones.push({ t: nuevo ? 'Agregar' : 'Guardar', prim: true, fn: async (m) => {
    const v = (id) => gpVal(m.el, '#gpF_' + id);
    const item = Object.assign({}, nuevo ? { origen: 'manual' } : r, { pid: v('pid'), contrato: v('contrato'), tipo: v('tipo'), ref: v('ref'), asunto: v('asunto'), de: v('de'), responde: v('responde'), fecha: v('fecha'), conocimiento: v('conocimiento'),
      deNombre: v('deNombre'), para: v('para'),
      plazo: v('plazo'), vence: v('vence'), respondido: v('respondido'), cerrado: v('cerrado'), notas: m.el.querySelector('#gpF_notas').value });
    delete item.id; delete item.cuando; delete item.quien;
    if (!item.asunto && !item.ref) return gpAvisoModal(m.el, 'Escribe al menos el asunto o el número.');
    try { await gpGuarda([{ clase: 'r', id: r.id || gpNuevoId('r'), item }]); m.cierra(); gpPinta(); } catch (e) { gpAvisoModal(m.el, e.message); }
  } });
  if (GP.soloLectura) botones.splice(0, botones.length, { t: 'Cerrar', fn: (mm) => mm.cierra() });   // v1.452: el enlace compartido solo mira
  const m = gpModal(nuevo ? 'Nuevo registro contractual' : 'Registro contractual' + (GP.soloLectura ? ' (solo lectura)' : ''), html, botones, { alto: 'min(720px,90vh)' });
  if (GP.soloLectura) m.el.querySelectorAll('.gpFrm input, .gpFrm select, .gpFrm textarea').forEach(x => { x.disabled = true; });
  const ayuda = () => { const tp = gpVal(m.el, '#gpF_tipo'), cto = gpVal(m.el, '#gpF_contrato'), pc = C.D.proys[gpVal(m.el, '#gpF_pid')], pl = gpPlazoTipo(tp, C.D.cfg, pc, cto);
    m.el.querySelector('#gpF_ayuda').textContent = gpAyuda(tp, cto) + (pl != null ? ' Plazo por defecto aquí (' + cto + '): ' + pl + ' días.' : ''); };
  const parteDe = (x) => (x === 'Contratista' || x === 'Supervisión' ? gpParte(gpVal(m.el, '#gpF_contrato')) : x);
  const alTipo = () => { const t = GP_TIPOS[gpVal(m.el, '#gpF_tipo')] || GP_TIPOS.otro; if (nuevo) { m.el.querySelector('#gpF_de').value = parteDe(t.de); m.el.querySelector('#gpF_responde').value = parteDe(t.responde); } ayuda(); };
  // v1.439: al cambiar el contrato, la contraparte cambia (el contratista en el ECC, la supervision en el PSC)
  const alContrato = () => { const p = gpParte(gpVal(m.el, '#gpF_contrato'));
    for (const id of ['#gpF_de', '#gpF_responde']) { const s = m.el.querySelector(id), v = s.value; for (const o of s.options) if (o.value === 'Contratista' || o.value === 'Supervisión') { o.value = p; o.textContent = p; } if (v === 'Contratista' || v === 'Supervisión') s.value = p; }
    ayuda(); };
  m.el.querySelector('#gpF_tipo').onchange = alTipo; m.el.querySelector('#gpF_pid').onchange = ayuda; m.el.querySelector('#gpF_contrato').onchange = alContrato;
  if (nuevo) alTipo(); else ayuda();
}
function confirmaEnBoton(el, texto) {
  const b = [...el.querySelectorAll('.gpMp button')].find(x => x.textContent === texto || x.textContent === '¿Seguro? ' + texto);
  if (!b) return true;
  if (b.textContent.indexOf('¿Seguro?') === 0) return true;
  b.textContent = '¿Seguro? ' + texto; setTimeout(() => { if (b.isConnected) b.textContent = texto; }, 4000);
  return false;
}
function gpAvisoModal(el, txt) {
  let a = el.querySelector('.gpModalAviso');
  if (!a) { a = document.createElement('div'); a.className = 'gpAviso gpModalAviso gpMal'; el.querySelector('.gpMc').prepend(a); }
  a.textContent = txt; a.scrollIntoView({ block: 'nearest' });
}

/** La vista previa de lo que se va a importar (de Excel o de Aconex): elegir proyecto, tipos y cuales entran. */
/** La fecha de vencimiento que tendra en el registro: la de Aconex, o la del plazo del tipo (v1.436: se ve antes de agregar). */
function gpVencePrevio(x, C) {
  if (x.vence) return gpFechaCorta(x.vence);
  if (x.estadoAconex === 'N/A' && x.tipo !== 'alerta') return '<span class="gpHint">no pide respuesta</span>';
  const pl = x.fecha ? gpPlazoTipo(x.tipo, C.D.cfg, C.D.proys[x.pid]) : null;
  return pl != null ? gpFechaCorta(gpSuma(x.fecha, pl)) + '<div class="gpHint">plazo NEC: ' + pl + ' d</div>' : '';
}
/** v1.446: de que Excel viene una fila o un candidato: { k (su clave: el id de OneDrive o el nombre), n (el nombre) }. Pura. */
function gpArchDe(x) { return x ? { k: String(x.archivoId || x.archivo || ''), n: String(x.archivo || '') } : { k: '', n: '' }; }
/**
 * v1.446: las cargas de una importacion, una por Excel: lo que agrega (los ids nuevos), lo que cambia en los registros que ya estaban
 * (cada campo: como estaba y lo que pone) y los contratos que deja recordados en su proyecto. Pura.
 *   nuevos [{ id, pid, a }] · upd [{ r, c, a }] · ctos [{ pid, nombre, a }] (a = gpArchDe) · op { origen, archivo (si es uno), archivos (los de OneDrive: i, eTag, nombre, pid, carpeta) }
 * Devuelve { cargas: [{ id, item }], cargaDe: { idDelRegistro: idDeLaCarga } }.
 */
function gpArmaCargas(nuevos, upd, ctos, op, ahora, nuevoId, reportes) {   // v1.450: + el reporte de cada Excel (gpReportesDeFilas)
  const M = new Map(), arch = (op && op.archivos) || [], cargaDe = {};
  const de = (a) => {
    const k = (a && a.k) || '';
    if (!M.has(k)) {
      const od = arch.find(x => x.i === k) || null;
      M.set(k, { id: nuevoId(), item: { t: ahora, origen: (op && op.origen) || 'excel', archivo: String((od && od.nombre) || (a && a.n) || (op && op.archivo) || '').slice(0, 200), archivoId: od ? od.i : '', eTag: od ? od.eTag || '' : '',
        carpeta: od ? od.carpeta || '' : '', pids: [], agregados: [], actualizados: [], ctos: [], lector: GP_LECTOR } });   // (v1.455: + el lector)
    }
    return M.get(k);
  };
  const pid = (c, p) => { if (p && !c.item.pids.includes(p)) c.item.pids.push(p); };
  for (const n of nuevos || []) { const c = de(n.a); c.item.agregados.push(n.id); pid(c, n.pid); cargaDe[n.id] = c.id; }
  for (const u of upd || []) {
    const c = de(u.a), antes = {};
    for (const k of Object.keys(u.c || {})) antes[k] = u.r[k] == null ? '' : u.r[k];
    c.item.actualizados.push({ id: u.r.id, antes, puso: Object.assign({}, u.c) }); pid(c, u.r.pid);
  }
  for (const x of ctos || []) { const c = de(x.a); c.item.ctos.push({ pid: x.pid, nombre: x.nombre }); pid(c, x.pid); }
  for (const [k, rep] of reportes || []) { const c = de({ k, n: '' }); c.item.reporte = rep; for (const g of rep.g) pid(c, g[0]); }
  return { cargas: [...M.values()].filter(c => c.item.agregados.length || c.item.actualizados.length || c.item.ctos.length || c.item.reporte), cargaDe };
}
/**
 * v1.450: el reporte de cada Excel de lo que se importa (lo que dice el document control ese dia, entre o no al registro): su fecha (por el
 * nombre del Excel; si no, la del archivo o la de hoy), cuantas filas trae y sus comunicaciones distintas por proyecto, estado en Aconex,
 * tipo y contrato: [[pid, estado, tipo, [numeros], 'ECC' o 'PSC']]. Las filas sin proyecto o sin numero no cuentan. Pura.
 *   filas y cands van a la par (gpCandidatos) · op { archivos: [{ i, fecha }], fecha (la de un Excel suelto) } · hoy AAAA-MM-DD
 * Devuelve Map(clave del Excel (gpArchDe) → { fecha, filas, g }).
 */
function gpReportesDeFilas(filas, cands, op, hoy) {
  const M = new Map(), arch = (op && op.archivos) || [];
  (filas || []).forEach((f, i) => {
    const x = (cands || [])[i]; if (!x || !x.pid || !String(x.ref || '').trim()) return;
    const k = gpArchDe(f).k;
    let r = M.get(k);
    if (!r) { const od = arch.find(z => z.i === k); r = { fecha: f.reporte || (od && od.fecha) || (op && op.fecha) || hoy || '', filas: 0, vistos: new Set(), g: new Map() }; M.set(k, r); }
    r.filas++;
    const kk = x.pid + '|' + gpNorm(x.ref); if (r.vistos.has(kk)) return;
    r.vistos.add(kk);
    const e = x.estadoAconex || '', t = String(x.aconexTipo || '').trim(), c = x.cto2 ? 'AMBOS' : x.contrato === 'PSC' ? 'PSC' : x.contrato === 'ECC' ? 'ECC' : '', gk = x.pid + '\u0001' + e + '\u0001' + t + '\u0001' + c;   // (v1.455: 'AMBOS', en los dos contratos)
    if (!r.g.has(gk)) r.g.set(gk, [x.pid, e, t, [], c]);
    r.g.get(gk)[3].push(String(x.ref).trim());
  });
  const out = new Map();
  for (const [k, r] of M) if (r.fecha && r.g.size) out.set(k, { fecha: r.fecha, filas: r.filas, g: [...r.g.values()] });
  return out;
}
/** Guarda muchos cambios por tandas (v1.437: un Excel de Aconex trae mas de mil correos). aviso(n, total) dice por donde va. */
async function gpGuardaPorTandas(cambios, aviso, tanda) {
  const T = tanda || 400, res = { hechos: [], errores: [] };
  for (let i = 0; i < cambios.length; i += T) {
    if (aviso) aviso(i, cambios.length);
    const j = await gpGuarda(cambios.slice(i, i + T));
    res.hechos = res.hechos.concat(j.hechos || []); res.errores = res.errores.concat(j.errores || []);
  }
  return res;
}
const GP_IMP_VISTAS = [['todas', 'Todas'], ['marcadas', 'Marcadas'], ['abiertas', 'Abiertas en Aconex'], ['respondidas', 'Respondidas o cerradas en Aconex'], ['sin', 'Sin marcar'], ['repetidas', 'Repetidas en estos Excel']];   // v1.450: + las repetidas
function gpImportaVista(C, titulo, filasLeidas, origen, pidIni, mapeoInfo, op) {
  op = op || {};   // v1.439: { alGuardar }: la carpeta de OneDrive marca sus archivos como leidos al agregar
  /*
   * v1.436: cada fila va al proyecto de su contrato de Aconex («(ECC) Contrato» / «(PSC) Contrato»; se recuerda para la proxima).
   * v1.437 (el Excel real de La Caleta, 1409 correos): el estado de cada correo en Aconex (de sus destinatarios) decide lo que se marca;
   * la respuesta de cada comunicacion sale de su hilo (su fecha, para saber si se respondio a tiempo); las ya registradas se ponen al
   * dia (su estado y su respuesta); y se guarda por tandas, sin tope.
   */
  const st = { pid: pidIni || GP.reg.pid || (C.lista[0] || {}).pid || '', mapa: {}, nomCto: {}, cands: [], resp: new Map(), upd: [], vista: 'todas', limite: 300, actualiza: true };
  for (const f of filasLeidas) { if (f.pidCarpeta) continue; const c = String(f.contrato || '').trim(); if (c && !st.nomCto[gpNorm(c)]) st.nomCto[gpNorm(c)] = c; }   // (v1.439: la fila de una subcarpeta ya tiene su proyecto)
  const conCarpeta = filasLeidas.some(f => f.pidCarpeta), sueltas = filasLeidas.filter(f => !f.pidCarpeta);
  const ctos = Object.keys(st.nomCto), conProy = ctos.length > 0 || conCarpeta, conEstado = filasLeidas.some(f => f.estadoAconex || gpEstadoAconex(f.estado));
  for (const k of ctos) st.mapa[k] = gpProyectoDeContrato(st.nomCto[k], C.lista, C.D);
  const permite = (estado) => !(estado === 'Pendiente' || estado === 'Vencido');   // (si Aconex dice que sigue abierta, no se da por respondida)
  // v1.445: un REPORTE DE PENDIENTES (como el del document control: todas sus filas siguen pendientes o vencidas en Aconex) entra entero
  const soloPend = filasLeidas.length > 0 && filasLeidas.every(f => { const e = f.estadoAconex != null ? f.estadoAconex : gpEstadoAconex(f.estado); return e === 'Pendiente' || e === 'Vencido'; });
  const recalc = () => {
    st.cands = gpCandidatos(filasLeidas, (f) => (f.pidCarpeta ? f.pidCarpeta : String(f.contrato || '').trim() ? st.mapa[gpNorm(f.contrato)] || '' : st.pid), C.D, C.anin, origen);
    if (soloPend) for (const x of st.cands) if (x.entra && !x.dup && x.pid) x.sel = true;
    for (const x of st.cands) { const e = C.D.excluidas && x.ref && C.D.excluidas.get(x.pid + '|' + gpNorm(x.ref)); if (e && e.estado === 'excluida') { x.excl = true; x.sel = false; } }   // (v1.451: las de otro proyecto, excluidas)
    const abiertasReg = C.D.registro.filter(r => !r.respondido && !r.cerrado).map(r => ({ r, deRegistro: true }));
    const nuevas = st.cands.filter(x => x.entra && !x.dup && x.pid).map(x => ({ r: x, deRegistro: false }));
    const pares = gpEmparejaHilos(abiertasReg.concat(nuevas), st.cands);
    st.resp = new Map(); for (const [og, v] of pares) if (!og.deRegistro) st.resp.set(og.r, v);
    // las ya registradas que cambian: su estado en Aconex, su fecha de respuesta y su vencimiento
    const candDe = new Map(); for (const x of st.cands) if (x.reg) candDe.set(x.reg, x);
    st.upd = [];
    const completa = (r, x, c, txt) => {   // v1.445: lo del formato del document control que el registro aun no tiene
      if (!x) return; let n = 0;
      for (const kk of GP_DC_CAMPOS) if (x[kk] && !r[kk]) { c[kk] = x[kk]; n++; }
      if (n) txt.push(c.cto2 ? 'también va en el contrato ' + (c.cto2 === 'PSC' ? 'de la supervisión (PSC)' : 'del contratista (ECC)') : 'completa remitente, destinatarios y organizaciones');
    };
    const abiertasSet = new Set(abiertasReg.map(og => og.r));
    for (const [r, x] of candDe) { if (abiertasSet.has(r)) continue; const c = {}, txt = []; completa(r, x, c, txt); if (txt.length) st.upd.push({ r, c, txt: txt.join(' · '), a: gpArchDe(x) }); }
    for (const og of abiertasReg) {
      const r = og.r, x = candDe.get(r), v = pares.get(og), c = {}, txt = [];
      completa(r, x, c, txt);
      const ea = x ? x.estadoAconex : r.estadoAconex;
      if (x && x.estadoAconex && x.estadoAconex !== (r.estadoAconex || '')) { c.estadoAconex = x.estadoAconex; txt.push('Aconex: ' + (r.estadoAconex || '—') + ' → ' + x.estadoAconex); }
      if (x && x.vence && !r.vence) { c.vence = x.vence; txt.push('vence ' + gpFechaCorta(x.vence)); }
      if (v && permite(ea)) { c.respondido = v.resp.fecha || ''; c.notas = (r.notas ? r.notas + '\n' : '') + 'Respondida con ' + (v.resp.ref || 'su respuesta') + (v.resp.fecha ? ' (' + gpFechaCorta(v.resp.fecha) + ')' : '') + '.'; txt.push('respondida el ' + gpFechaCorta(v.resp.fecha) + ' con ' + v.resp.ref); }
      if (txt.length) st.upd.push({ r, c, txt: txt.join(' · '), a: gpArchDe(x || (v && v.resp)) });   // v1.446: (el Excel que lo cambia)
    }
  };
  recalc();
  const nombreDe = {}; for (const p of C.lista) nombreDe[p.pid] = p.nombre;
  // v1.450: las repetidas en estos Excel solo se ven con «Ver: Repetidas en estos Excel» (queda la del reporte mas reciente)
  const filasVista = () => st.cands.filter(x => x.entra).filter(x => (st.vista === 'repetidas') === !!x.lote).filter(x => st.vista === 'todas' || st.vista === 'repetidas' || (st.vista === 'marcadas' && x.sel) || (st.vista === 'sin' && !x.sel) ||
    (st.vista === 'abiertas' && x.abierto) || (st.vista === 'respondidas' && (x.estadoAconex === 'Respondido' || x.estadoAconex === 'Cerrado')));
  const cuentas = () => { const e = st.cands.filter(x => x.entra), u = e.filter(x => !x.lote); return { filas: u.length, sel: u.filter(x => x.sel).length, dup: u.filter(x => x.dup).length, lote: e.length - u.length, resps: st.cands.filter(x => x.respuesta && !x.entra).length, conResp: [...st.resp.keys()].filter(x => x.sel && permite(x.estadoAconex)).length }; };
  const textoCuentas = () => { const k = cuentas(); return k.filas + ' comunicación(es) · ' + k.sel + ' marcada(s) · ' + k.dup + ' ya están en el registro' + (k.lote ? ' · ' + k.lote + ' repetida(s) en estos Excel (queda la del reporte más reciente)' : '') + (k.resps ? ' · ' + k.resps + ' respuesta(s) (cierran relojes, no se agregan)' : ''); };
  const textoSub = () => { const k = cuentas(); return k.sel + ' para agregar' + (k.conResp ? ' · ' + k.conResp + ' con su fecha de respuesta' : '') + (st.upd.length && st.actualiza ? ' · ' + st.upd.length + ' ya registradas se actualizan' : ''); };
  const pinta = (m) => {
    const k = cuentas();
    let h = (mapeoInfo ? '<div class="gpHint" style="margin-bottom:6px">' + mapeoInfo + '</div>' : '');
    if (ctos.length) {
      const n = {}, tc = {}; for (const f of filasLeidas) { const kk = gpNorm(f.contrato || ''); if (kk) { n[kk] = (n[kk] || 0) + 1; if (f.tipoCto) (tc[kk] = tc[kk] || new Set()).add(f.tipoCto); } }
      h += '<h3 class="sec" style="margin-top:4px">Contratos del archivo → proyecto del portal</h3>' +
        gpTablaSimple(['Contrato en Aconex', 'ECC / PSC', 'Correos', 'Proyecto del portal'], ctos.map(kk => [gpEsc(st.nomCto[kk]), tc[kk] ? [...tc[kk]].map(x => x + (x === 'PSC' ? ' (supervisión)' : ' (contratista)')).join(', ') : '—', String(n[kk] || 0),
          '<select data-gpcto="' + gpEsc(kk) + '">' + gpProyOpciones(C, st.mapa[kk], '(elige el proyecto)') + '</select>' + (st.mapa[kk] && (((C.D.proys[st.mapa[kk]] || {}).aconex) || []).some(x => gpNorm(x) === kk) ? '' : (st.mapa[kk] ? ' <span class="gpHint">por el nombre</span>' : ''))]), '') +
        '<div class="gpHint" style="margin-bottom:8px">Cada correo va al proyecto de su contrato. Lo que elijas aquí se recuerda para la próxima importación.' +
        (sueltas.some(f => !String(f.contrato || '').trim()) ? ' Los correos sin contrato van a: <select id="gpImpPid">' + gpProyOpciones(C, st.pid) + '</select>' : '') + '</div>';
    }
    if (st.upd.length) h += '<div class="gpAviso" style="margin:6px 0"><label><input type="checkbox" id="gpImpUpd"' + (st.actualiza ? ' checked' : '') + '> <b>' + st.upd.length + ' ya registrada(s) se actualizan</b> con lo que dice este archivo (su estado en Aconex y su fecha de respuesta' +
      ((k2) => k2 ? '; ' + k2 + ' también van en el contrato de la supervisión (PSC)' : '')(st.upd.filter(u => u.c.cto2 === 'PSC').length) + ')</label>' +   // v1.455

      '<details style="margin-top:4px"><summary class="gpHint">Ver cuáles</summary><ul class="gpUpdLista" style="margin:4px 0;padding-left:18px;max-height:220px;overflow:auto">' +
      st.upd.slice(0, 300).map(u => '<li><b>' + gpEsc(u.r.ref || '(sin número)') + '</b> ' + gpEsc(String(u.r.asunto || '').slice(0, 110)) + ' <span class="gpHint">— ' + gpEsc(u.txt) + '</span></li>').join('') + '</ul></details></div>';
    const vis = filasVista();
    if (soloPend) h += '<div class="gpAviso" style="margin:6px 0">Es un <b>reporte de pendientes</b> (como el de tu document control): todas sus filas siguen pendientes o vencidas en Aconex, así que se marcan todas, también la retroalimentación.</div>';   // v1.445
    h += '<div class="gpBar">' + (ctos.length || (conCarpeta && !sueltas.length) ? '' : '<label class="gpHint">Proyecto del portal:</label><select id="gpImpPid">' + gpProyOpciones(C, st.pid) + '</select>') +
      '<label class="gpHint">Ver:</label><select id="gpImpVista">' + GP_IMP_VISTAS.map(([v, t]) => '<option value="' + v + '"' + (st.vista === v ? ' selected' : '') + '>' + t + '</option>').join('') + '</select>' +
      '<span class="hint" id="gpImpCnt">' + textoCuentas() + '</span>' +
      '<button data-gpi="todas" title="Marca las que se ven con este filtro">Marcar todas</button><button data-gpi="ninguna" title="Desmarca las que se ven con este filtro">Ninguna</button></div>' +
      '<div class="gpHint">Se marcan solas las que abren un plazo contractual (alerta temprana, evento compensable, cotización, solicitud de pago o de extensión, defecto) y las comunicaciones que ' +
      (conEstado ? '<b>siguen pendientes o vencidas en Aconex</b>' : 'traen fecha de respuesta') + '; no las repetidas ni las no contractuales (transmisiones, retroalimentación, comunicación interna). ' +
      (conEstado ? 'Para guardar también el historial ya respondido, elige «Ver: Respondidas o cerradas en Aconex» y «Marcar todas».' : '') + '</div>';
    const cab = ['', 'N.º', 'Asunto', 'Tipo en Aconex', 'Tipo en el registro', 'De', 'Enviado', 'Vence'].concat(conEstado ? ['Estado en Aconex'] : []).concat(['Respondida']).concat(conProy ? ['Proyecto'] : []);
    h += gpTablaSimple(cab, vis.slice(0, st.limite).map((x) => { const i = st.cands.indexOf(x), v = st.resp.get(x); return [
      '<input type="checkbox" data-gpic="' + i + '"' + (x.sel ? ' checked' : '') + (!x.pid ? ' disabled title="Elige el proyecto de su contrato"' : x.lote ? ' disabled title="Viene en otro Excel de estos: queda la del reporte más reciente"' : x.dup ? ' disabled title="Ya está en el registro"' : '') + '>', gpEsc(x.ref) + (x.excl ? '<div class="gpHint">excluida: de otro proyecto</div>' : '') + (x.lote ? '<div class="gpHint">repetida en estos Excel' + (x.archivo ? ' (' + gpEsc(x.archivo) + ')' : '') + '</div>' : x.dup ? '<div class="gpHint">ya registrado</div>' : ''), gpEsc(x.asunto),
      gpEsc(x.aconexTipo) + (x.contractual === false ? '<div class="gpHint">no contractual</div>' : '') + (x.respuesta ? '<div class="gpHint">respuesta que también espera respuesta</div>' : ''),
      '<select data-gpit="' + i + '">' + Object.entries(GP_TIPOS).map(([kk, t]) => '<option value="' + kk + '"' + (kk === x.tipo ? ' selected' : '') + '>' + gpEsc(t.nombre) + '</option>').join('') + '</select>',
      gpEsc(x.de) + (x.remitente ? '<div class="gpHint">' + gpEsc(x.remitente) + '</div>' : ''), gpFechaCorta(x.fecha), '<span data-gpvp="' + i + '">' + gpVencePrevio(x, C) + '</span>'].concat(conEstado ? [x.estadoAconex ? '<span class="' + (x.abierto ? 'gpMal' : '') + '">' + gpEsc(x.estadoAconex) + '</span>' : ''] : [])
      .concat([v && permite(x.estadoAconex) ? gpFechaCorta(v.resp.fecha) + '<div class="gpHint">' + gpEsc(v.resp.ref) + ' · ' + gpEsc(v.por) + '</div>' : (x.estadoAconex === 'Respondido' || x.estadoAconex === 'Cerrado' ? '<span class="gpHint">según Aconex</span>' : '')])
      .concat(conProy ? [x.pid ? gpEsc(nombreDe[x.pid] || x.pid) : '<span class="gpMal">elige el proyecto</span>'] : []); }), 'Ninguna con este filtro.').replace('max-height:340px', 'max-height:none');
    if (vis.length > st.limite) h += '<div class="gpBar"><span class="hint">Se ven ' + st.limite + ' de ' + vis.length + '.</span><button data-gpi="mas">Mostrar ' + Math.min(500, vis.length - st.limite) + ' más</button><button data-gpi="todasver">Mostrar todas</button></div>';
    m.cuerpo.innerHTML = h;
    m.el.querySelector('.gpCab .gpSub').textContent = textoSub();
  };
  const refrescaCuentas = (m) => { const c = m.el.querySelector('#gpImpCnt'); if (c) c.textContent = textoCuentas(); m.el.querySelector('.gpCab .gpSub').textContent = textoSub(); };
  const m = gpModal(titulo, '', [{ t: 'Cancelar', fn: (mm) => mm.cierra() }, { t: 'Agregar las marcadas', prim: true, fn: async (mm) => {
    const l = st.cands.filter(x => x.sel && x.entra && x.pid), cambios = [];
    const limpio = (x) => { const it = Object.assign({}, x); for (const kk of ['sel', 'dup', 'reg', 'remitente', 'respuesta', 'cierra', 'contractual', 'abierto', 'entra', 'clase', 'id', 'cuando', 'quien', 'archivo', 'archivoId', 'lote', 'primero', 'excl']) delete it[kk]; return it; };   // (v1.450: + lote y primero; v1.451: + excl)   // (v1.439: el contrato ECC/PSC se guarda; v1.445: y el nombre del contrato)
    let conFecha = 0;
    const nuevos = [];   // v1.446: (para la carga de cada Excel)
    for (const x of l) {
      const it = limpio(x), v = st.resp.get(x), id = gpNuevoId('r');
      if (v && permite(x.estadoAconex)) { it.respondido = v.resp.fecha || ''; it.notas = (it.notas ? it.notas + '\n' : '') + 'Respondida con ' + (v.resp.ref || 'su respuesta') + (v.resp.fecha ? ' (' + gpFechaCorta(v.resp.fecha) + ')' : '') + '.'; conFecha++; }
      cambios.push({ clase: 'r', id, item: it }); nuevos.push({ id, pid: x.pid, a: gpArchDe(x.primero || x), item: it });   // v1.450: (la carga del primer Excel donde aparecio)
    }
    let actualizadas = 0;
    if (st.actualiza) for (const u of st.upd) { const it = Object.assign({}, u.r, u.c); delete it.id; delete it.cuando; delete it.quien; cambios.push({ clase: 'r', id: u.r.id, item: it }); actualizadas++; }
    // v1.450: el reporte de cada Excel (para «Evolución por reporte del document control»), aunque no traiga nada nuevo
    const reportes = origen === 'aconex' ? new Map() : gpReportesDeFilas(filasLeidas, st.cands, { archivos: op.archivos || [], fecha: op.fecha || '' }, gpHoy());
    if (!cambios.length && !reportes.size && op.alGuardar) { await op.alGuardar(); mm.cierra(); gpPinta(); gpAvisoVentana('Nada nuevo en esos archivos (todo ya estaba en el registro): quedan como leídos.'); return; }   // v1.439
    if (!cambios.length && !reportes.size) return gpAvisoModal(mm.el, 'No hay nada marcado para agregar ni registros que actualizar.');
    const porPid = {}, ctosNuevos = [];   // (los contratos elegidos se recuerdan en su proyecto; v1.446: y en la carga del Excel que los trajo)
    const archCto = (kk) => { const f = filasLeidas.find(y => !y.pidCarpeta && gpNorm(y.contrato || '') === kk); return gpArchDe(f); };
    for (const kk of ctos) { const pid = st.mapa[kk]; if (!pid) continue; const prev = (C.D.proys[pid] || {}).aconex || []; if (prev.some(x => gpNorm(x) === kk)) continue; (porPid[pid] = porPid[pid] || prev.slice()).push(st.nomCto[kk]); ctosNuevos.push({ pid, nombre: st.nomCto[kk], a: archCto(kk) }); }
    // v1.439: los contratos de las filas de una subcarpeta tambien se recuerdan en su proyecto (para un Excel suelto despues)
    for (const f of filasLeidas) { const c = String(f.contrato || '').trim(), pid = f.pidCarpeta; if (!c || !pid) continue; const prev = porPid[pid] || ((C.D.proys[pid] || {}).aconex || []).slice(); if (prev.some(x => gpNorm(x) === gpNorm(c))) continue; prev.push(c); porPid[pid] = prev; ctosNuevos.push({ pid, nombre: c, a: gpArchDe(f) }); }
    for (const [pid, lista] of Object.entries(porPid)) { const it = Object.assign({}, C.D.proys[pid] || {}, { aconex: lista.slice(-10) }); delete it.cuando; delete it.quien; cambios.push({ clase: 'p', id: pid, item: it }); }
    // v1.446: la carga de cada Excel (va primero: si algo fallara a medias, lo que si entro se puede quitar igual)
    const A = gpArmaCargas(nuevos, st.actualiza ? st.upd : [], ctosNuevos, { origen, archivo: op.archivo || '', archivos: op.archivos || [] }, Date.now(), () => gpNuevoId('ca'), reportes);
    const nRep = A.cargas.filter(c => c.item.reporte).length;
    for (const n of nuevos) n.item.carga = A.cargaDe[n.id] || '';
    cambios.unshift(...A.cargas.map(c => ({ clase: 'ca', id: c.id, item: c.item })));
    const b = mm.el.querySelector('.gpMp .gpPrim'); b.disabled = true;
    try {
      const j = await gpGuardaPorTandas(cambios, (n, t) => { b.textContent = 'Guardando ' + n + ' de ' + t + '...'; });
      if (op.alGuardar && !(j.errores && j.errores.length)) await op.alGuardar();   // v1.439: (los archivos de la carpeta, como leidos)
      mm.cierra(); if (!ctos.length && !conCarpeta) GP.reg.pid = st.pid; gpPinta();
      gpAvisoVentana((!l.length && !actualizadas ? 'Nada nuevo en esos archivos (todo ya estaba en el registro)' + (op.alGuardar ? ': quedan como leídos' : '')   // (v1.450: igual se guarda su reporte)
        : l.length + ' comunicación(es) agregada(s) al registro' + (conFecha ? ' (' + conFecha + ' con su fecha de respuesta)' : '') + (actualizadas ? ' y ' + actualizadas + ' ya registrada(s) actualizada(s)' : '')) +
        (nRep ? '; ' + nRep + ' reporte(s) guardado(s) para «Evolución por reporte del document control»' : '') +   // v1.450
        (j.errores && j.errores.length ? '; ' + j.errores.length + ' no se pudieron guardar' : '') + '.' + (A.cargas.length ? ' Si te equivocaste de archivo, quítalo en «Excel cargados».' : ''));   // v1.446
    } catch (e) { b.disabled = false; b.textContent = 'Agregar las marcadas'; gpAvisoModal(mm.el, e.message + ' (lo ya guardado queda guardado: vuelve a importar el mismo archivo y saldrá como repetido)'); }
  } }], { ancho: 'min(1320px,97vw)', alto: 'min(820px,94vh)' });
  m.el.addEventListener('change', (e) => {
    const c = e.target.closest('[data-gpic]'); if (c) { st.cands[+c.getAttribute('data-gpic')].sel = c.checked; refrescaCuentas(m); return; }
    const t = e.target.closest('[data-gpit]');
    if (t) { const i = +t.getAttribute('data-gpit'), x = st.cands[i]; x.tipo = t.value; x.responde = (GP_TIPOS[t.value] || GP_TIPOS.otro).responde === '' ? '' : (x.de === 'ANIN' ? gpParte(x.contrato) : 'ANIN'); const vp = m.el.querySelector('[data-gpvp="' + i + '"]'); if (vp) vp.innerHTML = gpVencePrevio(x, C); return; }
    const kk = e.target.closest('[data-gpcto]'); if (kk) { st.mapa[kk.getAttribute('data-gpcto')] = kk.value; recalc(); pinta(m); return; }
    if (e.target.id === 'gpImpPid') { st.pid = e.target.value; recalc(); pinta(m); return; }
    if (e.target.id === 'gpImpVista') { st.vista = e.target.value; st.limite = 300; pinta(m); return; }
    if (e.target.id === 'gpImpUpd') { st.actualiza = e.target.checked; refrescaCuentas(m); }
  });
  m.el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-gpi]'); if (!b) return;
    const a = b.getAttribute('data-gpi');
    if (a === 'mas') { st.limite += 500; pinta(m); return; }
    if (a === 'todasver') { st.limite = 1e9; pinta(m); return; }
    const v = a === 'todas'; for (const x of filasVista()) if (x.pid && !x.dup) x.sel = v; pinta(m);   // (las ya registradas nunca: se duplicarian)
  });
  pinta(m);
}
/**
 * v1.450: la fecha de un reporte por el nombre de su Excel (el document control le pone la fecha: «REPORTE_COM_…-03082026.xlsx»;
 * el export de Aconex, «ExportMailAll-20261104_06-23.xlsx»): la ultima fecha valida del nombre, en DDMMAAAA, AAAAMMDD, DD-MM-AAAA o
 * AAAA-MM-DD (con guion, punto, guion bajo o espacio). Devuelve AAAA-MM-DD o ''. Pura.
 */
function gpFechaReporte(nombre) {
  const s = String(nombre || '').replace(/\.[A-Za-z0-9]{2,5}$/, '');
  const ok = (a, m, d) => {
    a = +a; m = +m; d = +d;
    if (!(a >= 2000 && a <= 2100 && m >= 1 && m <= 12 && d >= 1 && d <= 31)) return '';
    const t = a + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0'), x = new Date(t + 'T00:00:00Z');
    return !isNaN(x) && x.getUTCDate() === d ? t : '';
  };
  const re = /(^|\D)(\d{8}|\d{4}[-_. ]\d{1,2}[-_. ]\d{1,2}|\d{1,2}[-_. ]\d{1,2}[-_. ]\d{4})(?=\D|$)/g;
  let m, ult = '';
  while ((m = re.exec(s))) {
    const t = m[2]; let f = '';
    if (/^\d{8}$/.test(t)) f = ok(t.slice(0, 4), t.slice(4, 6), t.slice(6, 8)) || ok(t.slice(4, 8), t.slice(2, 4), t.slice(0, 2));   // (AAAAMMDD o DDMMAAAA)
    else { const p = t.split(/[-_. ]/); f = p[0].length === 4 ? ok(p[0], p[1], p[2]) : ok(p[2], p[1], p[0]); }
    if (f) ult = f;
  }
  return ult;
}
/** v1.450: la fecha (AAAA-MM-DD, de aqui) de un instante en milisegundos, o ''. Pura. */
function gpFechaLocal(ms) { const n = Number(ms); if (!(n > 0)) return ''; const d = new Date(n); return isNaN(d) ? '' : new Date(n - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); }
/**
 * v1.439: un libro de Excel (o CSV) de Aconex leido: sus correos (filas) y las columnas que reconocio, o el error.
 * v1.455 (Erick, 09/11/2026: «el excel contiene información del contratista y supervisión, sin embargo, el portal de proyectos no me da nada
 * de la supervisión»): se leen TODAS las hojas con comunicaciones (el reporte del document control trae «DATA CONT», la del contratista, y
 * «Super», la de la supervision), no solo la primera; las ocultas no. La misma comunicacion en dos hojas es una sola, con sus dos contratos.
 */
function gpLeeLibro(XL, datos, nombre) {
  const wb = XL.read(datos, { type: 'array', cellDates: true });
  const ocultas = new Set(((wb.Workbook && wb.Workbook.Sheets) || []).filter(x => x && x.Hidden).map(x => x.name));
  const hojas = [];
  for (const nh of wb.SheetNames) {   // la hoja (y la fila) donde estan los titulos: Aconex a veces pone filas de encabezado antes
    if (ocultas.has(nh)) continue;
    const a = XL.utils.sheet_to_json(wb.Sheets[nh], { header: 1, raw: true, defval: '', blankrows: true });
    for (let i = 0; i < Math.min(15, a.length); i++) { const mp = gpDetectaColumnas(a[i], a.slice(i + 1, i + 60)); if ((mp.ref >= 0 || mp.asunto >= 0) && (mp.fecha >= 0 || mp.vence >= 0 || mp.tipo >= 0)) { hojas.push({ nh, aoa: a.slice(i), mapeo: mp, filaCab: i + 1 }); break; } }
  }
  if (!hojas.length) return { error: 'No encontré las columnas en «' + nombre + '» (se buscan títulos como «Mail No.» o «N.º», «Subject» o «Asunto», «Sent» o «Fecha», «Response Due» o «Vence», «Type» o «Tipo»).' };
  const nombres = { ref: 'número', asunto: 'asunto', tipo: 'tipo', de: 'remitente', org: 'organización', fecha: 'enviado', vence: 'vence', respondido: 'respondido', estado: 'estado', conocimiento: 'conocimiento', ctoEcc: 'contrato ECC', ctoPsc: 'contrato PSC', contrato: 'contrato', paraOrg: 'para organización', para: 'destinatarios' };
  const filas = [], porRef = new Map(), nHoja = [];
  let enDos = 0;
  for (const h of hojas) {
    const fs = gpFilasDeHoja(h.aoa, h.mapeo); nHoja.push(fs.length);
    for (const f of fs) {
      const k = gpNorm(f.ref), y = k ? porRef.get(k) : null;
      if (!y || y.hoja === h.nh) { filas.push(f); if (k && !y) porRef.set(k, { f, hoja: h.nh }); continue; }
      // (la misma comunicacion en otra hoja: se juntan sus contratos, su vencimiento y sus destinatarios)
      const o = y.f; enDos++;
      if (!o.ctoEccN && f.ctoEccN) o.ctoEccN = f.ctoEccN; if (!o.ctoPscN && f.ctoPscN) o.ctoPscN = f.ctoPscN; if (!o.tipoCto) o.tipoCto = f.tipoCto; if (!o.contrato) o.contrato = f.contrato;
      if (f.vence && (!o.vence || String(f.vence) < String(o.vence))) o.vence = f.vence; if (!o.estadoAconex && f.estadoAconex) o.estadoAconex = f.estadoAconex;
      for (const c of ['para', 'paraOrg']) { const l = [...new Set(String(o[c] || '').split('; ').concat(String(f[c] || '').split('; ')).map(x => x.trim()).filter(Boolean))]; o[c] = l.join('; '); }
    }
  }
  const h0 = hojas[0];
  const info = (hojas.length > 1 ? 'Hojas ' + hojas.map((h, i) => '«' + gpEsc(h.nh) + '» (' + nHoja[i] + ')').join(' y ') + ': ' + filas.length + ' comunicaciones' + (enDos ? ' (' + enDos + ' en las dos: van en los dos contratos)' : '') + '. '
    : 'Hoja «' + gpEsc(h0.nh) + '», ') + 'títulos en la fila ' + h0.filaCab + '. Columnas: ' + Object.entries(h0.mapeo).filter(([, i]) => i >= 0).map(([k, i]) => (nombres[k] || k) + ' = «' + gpEsc(h0.aoa[0][i]) + '»').join(' · ');
  const fr = gpFechaReporte(nombre);   // v1.450: la fecha del reporte (por su nombre)
  if (fr) for (const f of filas) f.reporte = fr;
  return { filas, info, hojas: hojas.map((h, i) => ({ nombre: h.nh, filas: nHoja[i] })) };
}
function gpImportaExcel(C) {
  let inp = $g('gpArchivo');
  if (!inp) { inp = document.createElement('input'); inp.type = 'file'; inp.id = 'gpArchivo'; inp.accept = '.xlsx,.xls,.csv,.txt'; inp.style.display = 'none'; document.body.appendChild(inp); }
  inp.value = '';
  inp.onchange = async () => {
    const f = inp.files && inp.files[0]; if (!f) return;
    try {
      const L = gpLeeLibro(await poXlsx(), await f.arrayBuffer(), f.name);   // v1.439: (el mismo lector de la carpeta de OneDrive)
      if (L.error) { gpAvisoVentana(L.error, true); return; }
      gpImportaVista(C, 'Importar del Excel de Aconex: ' + f.name, L.filas, 'excel', null, L.info, { archivo: f.name, fecha: gpFechaReporte(f.name) || gpFechaLocal(f.lastModified) });   // v1.446: (el nombre, para «Excel cargados»); v1.450: + la fecha de su reporte
    } catch (e) { gpAvisoVentana('No se pudo leer el archivo: ' + e.message, true); }
  };
  inp.click();
}
async function gpTraeAconex(C) {
  let est = null;
  try { est = await gpJson('/api/aconex/estado'); } catch (e) { est = null; }
  if (!est || !est.configurado) { gpAvisoVentana('Primero entra en Aconex desde el visor: «Ir al visor» → panel «Aconex» (administrador), con tu usuario, tu clave y tu región. Si Aconex responde 401 o 403, pide la clave de aplicación (Integration ID) al administrador de Aconex de ANIN. Mientras tanto, «Importar Excel de Aconex» funciona sin la API.', true); return; }
  let proys = [];
  try { proys = await gpJson('/api/aconex/proyectos'); } catch (e) { gpAvisoVentana('Aconex no entregó la lista de proyectos: ' + e.message, true); return; }
  const html = '<div class="gpFrm"><label>Proyecto de Aconex</label><select id="gpAxP">' + proys.map(p => '<option value="' + gpEsc(p.id) + '">' + gpEsc(p.nombre + (p.codigo ? ' (' + p.codigo + ')' : '')) + '</option>').join('') + '</select>' +
    '<label>Bandeja</label><select id="gpAxC"><option value="inbox">Recibidos</option><option value="sentbox">Enviados</option></select>' +
    '<label>Buscar (opcional)</label><input id="gpAxQ" placeholder="texto del asunto o del tipo; vacío = los últimos correos"></div><div class="gpHint" style="margin-top:8px">Entra con tu sesión de Aconex del panel del visor (' + gpEsc(est.usuario || est.via || '') + '). Se leen hasta 1000 correos.</div>';
  gpModal('Traer de Aconex', html, [{ t: 'Cancelar', fn: (m) => m.cierra() }, { t: 'Leer el correo', prim: true, fn: async (m) => {
    const b = m.el.querySelector('.gpPrim'); b.disabled = true; b.textContent = 'Leyendo...';
    try {
      const j = await gpJson('/api/aconex/proyectos/' + encodeURIComponent(gpVal(m.el, '#gpAxP')) + '/correo?caja=' + gpVal(m.el, '#gpAxC') + '&q=' + encodeURIComponent(gpVal(m.el, '#gpAxQ')));
      const sp = m.el.querySelector('#gpAxP'), nomP = sp && sp.selectedOptions && sp.selectedOptions[0] ? sp.selectedOptions[0].textContent : '';
      m.cierra();
      gpImportaVista(C, 'Traer de Aconex (' + (j.correos || []).length + ' correos)', j.correos || [], 'aconex', null, 'Leídos de Aconex: ' + (j.correos || []).length + ' correo(s) de la bandeja ' + (j.caja === 'sentbox' ? 'de enviados' : 'de recibidos') + '.',
        { archivo: 'Aconex: ' + nomP + ' (' + (j.caja === 'sentbox' ? 'enviados' : 'recibidos') + ')' });   // v1.446
    } catch (e) { b.disabled = false; b.textContent = 'Leer el correo'; gpAvisoModal(m.el, e.message); }
  } }], { alto: 'min(380px,80vh)' });
}

/*
 * v1.439 — LA CARPETA DE ONEDRIVE CON LOS EXCEL DE ACONEX. El document control sube a una carpeta de OneDrive (una subcarpeta por
 * proyecto) los Excel que exporta de Aconex; el visor los lee con la cuenta de Microsoft que el administrador conecto (en el servidor:
 * el navegador nunca ve ese permiso), AVISA de los nuevos o cambiados y se revisan e importan con la misma ventana de «Importar Excel
 * de Aconex» (que sigue para los archivos sueltos). Al agregar, quedan como leidos. La carpeta se cambia en «Ajustes».
 */
async function gpOdRefresca(fresco) {
  const o = GP.od;
  if (!o.estado || !o.estado.conectada || !o.estado.carpeta) { o.cont = null; return; }
  o.cargando = true;
  try { o.cont = await gpJson('/api/onedrive/contenido' + (fresco ? '?fresco=1' : '')); o.error = ''; }
  catch (e) { o.error = e.message; }
  o.cargando = false;
}
/** La hora y la fecha de aqui (Lima) de una fecha ISO de Microsoft (que viene en UTC). */
function gpHoraLocal(iso) { const t = new Date(iso || 0); return isNaN(t) || !iso ? '' : String(t.getHours()).padStart(2, '0') + ':' + String(t.getMinutes()).padStart(2, '0'); }
function gpFechaHoraLocal(iso) { const t = new Date(iso || 0); return isNaN(t) || !iso ? '' : String(t.getDate()).padStart(2, '0') + '/' + String(t.getMonth() + 1).padStart(2, '0') + '/' + t.getFullYear() + ' ' + gpHoraLocal(iso); }
/** El proyecto de una subcarpeta: el elegido, o el de nombre parecido (como los contratos de Aconex). */
function gpOdPid(s, C) { return s.pid || gpProyectoDeContrato(s.nombre, C.lista, C.D); }
function gpOdBanner() {
  const o = GP.od, c = o.cont;
  if (!c || !c.nuevos || GP.pest === 'ajustes') return '';
  return '<div class="gpAviso gpOdAv" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:8px">Carpeta de OneDrive «' + gpEsc((c.carpeta || {}).nombre || '') + '»: <b>' + c.nuevos + ' Excel de Aconex nuevo(s) o actualizado(s)</b>.' +
    '<button class="gpPrim" data-gpa="odRevisa">Revisar e importar</button><button data-gpa="odVer">Ver la carpeta</button></div>';
}
/** Lo de la carpeta en «Ajustes» (la cuenta y la carpeta: las cambia el administrador). */
function gpOdAjustes() {
  const o = GP.od, e = o.estado;
  let h = '<h3 class="sec">Carpeta de OneDrive con los Excel de Aconex</h3><div class="gpHint">Tu document control sube a esa carpeta, en una subcarpeta por proyecto, los Excel que exporta de Aconex. El visor avisa de los nuevos y los revisas e importas en «Registro contractual NEC». «Importar Excel de Aconex» sigue para los archivos sueltos.</div>';
  if (!e) return h + '<div class="gpAviso">No se pudo leer el estado de la carpeta' + (o.error ? ': ' + gpEsc(o.error) : '') + '.</div>';
  if (!e.configurada) return h + '<div class="gpAviso">Falta registrar el visor en Microsoft 365 de ANIN (lo hace TI una vez: ver ONEDRIVE-CONFIGURAR.md). Para ese registro:<br>' +
    '· URI de redirección (Web): <code>' + gpEsc(e.redireccion || '(define MS_REDIRECT_URI en Render)') + '</code><br>· Permisos delegados de Microsoft Graph: <code>Files.Read.All</code>, <code>User.Read</code> y <code>offline_access</code><br>' +
    '· En Render: <code>MS_CLIENT_ID</code>, <code>MS_TENANT_ID</code> y <code>MS_CLIENT_SECRET</code> (el secreto no se comparte con nadie).</div>';
  if (!e.conectada) return h + (GP.admin ? '<div class="gpBar"><button class="gpPrim" data-gpa="odConecta">Conectar mi cuenta de Microsoft</button><span class="hint">Se abre Microsoft en otra pestaña; el visor solo podrá leer archivos (Files.Read.All).</span></div>'
    : '<div class="gpHint">El administrador conecta su cuenta de Microsoft y elige la carpeta.</div>');
  const cu = e.cuenta || {}, ca = e.carpeta;
  h += '<div class="gpForm">cuenta de Microsoft: <b>' + gpEsc(cu.quien || '') + '</b> ' + gpEsc(cu.correo ? '(' + cu.correo + ')' : '') + (cu.desde ? ' · conectada el ' + gpFechaCorta(new Date(cu.desde).toISOString()) + (cu.por ? ' por ' + gpEsc(cu.por) : '') : '') +
    '<br>carpeta: ' + (ca ? '<b>' + gpEsc(ca.nombre) + '</b> ' + gpEsc(ca.ruta ? '(' + ca.ruta + ')' : '') + (ca.web ? ' · <a href="' + gpEsc(ca.web) + '" target="_blank" rel="noopener">abrir en OneDrive</a>' : '') : '<span class="gpMal">todavía no hay carpeta elegida</span>') + '</div>';
  if (cu.fallo) h += '<div class="gpAviso gpMal">' + gpEsc(cu.fallo) + '</div>';
  if (o.error) h += '<div class="gpAviso gpMal">No se pudo leer la carpeta: ' + gpEsc(o.error) + '</div>';
  if (GP.admin) h += '<div class="gpBar"><button class="gpPrim" data-gpa="odExplora">' + (ca ? 'Cambiar la carpeta' : 'Elegir la carpeta') + '</button><button data-gpa="odConecta">Conectar otra cuenta</button><button data-gpa="odDesconecta">Desconectar la cuenta</button></div>';
  return h;
}
async function gpOdTrasConectar() { try { GP.od.estado = await gpJson('/api/onedrive/estado'); } catch (e) { GP.od.estado = null; } await gpOdRefresca(true); gpPinta(); }
if (typeof window !== 'undefined' && window.addEventListener) window.addEventListener('message', (e) => { if (e.origin === location.origin && e.data && e.data.onedrive === 'ok') gpOdTrasConectar(); });
/** Elegir la carpeta: navegando la cuenta (Mi OneDrive y lo compartido) o con su enlace. */
function gpOdExplora() {
  const st = { pila: [], datos: null, cargando: false, error: '' };
  const m = gpModal('Elegir la carpeta de los Excel de Aconex', '', [{ t: 'Cancelar', fn: (mm) => mm.cierra() }, { t: 'Elegir esta carpeta', prim: true, fn: async (mm) => {
    const a = st.pila[st.pila.length - 1]; if (!a) return gpAvisoModal(mm.el, 'Entra a una carpeta (clic en su nombre) y luego elígela.');
    try { await gpJson('/api/onedrive/carpeta', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ d: a.d, i: a.i }) }); mm.cierra(); await gpOdTrasConectar(); gpAvisoVentana('Carpeta elegida: ' + a.nombre + '.'); }
    catch (e) { gpAvisoModal(mm.el, e.message); }
  } }], { ancho: 'min(760px,94vw)', alto: 'min(620px,88vh)' });
  const pinta = () => {
    const a = st.pila[st.pila.length - 1], d = st.datos || {};
    let h = '<div class="gpBar"><button data-gpox="raiz"' + (st.pila.length ? '' : ' disabled') + '>Inicio</button><button data-gpox="atras"' + (st.pila.length ? '' : ' disabled') + '>Atrás</button><span class="hint">' +
      gpEsc(st.pila.length ? st.pila.map(x => x.nombre).join(' / ') : 'Mi OneDrive y lo compartido conmigo') + '</span></div>';
    if (st.cargando) h += '<div class="gpHint">Leyendo...</div>';
    else if (st.error) h += '<div class="gpAviso gpMal">' + gpEsc(st.error) + '</div>';
    else {
      if (a) h += '<div class="gpHint" style="margin:4px 0">En «' + gpEsc(a.nombre) + '»: ' + (d.carpetas || []).length + ' subcarpeta(s) y ' + (d.excel || 0) + ' Excel sueltos.</div>';
      h += gpTablaSimple(['Carpeta', 'Dónde', 'Contiene'], (d.carpetas || []).map((c, k) => ['<a href="#" data-gpox="' + k + '">' + gpEsc(c.nombre) + '</a>', gpEsc(c.de || (a ? a.nombre : '')), c.hijos ? c.hijos + ' elemento(s)' : '']), 'No hay subcarpetas aquí.').replace('max-height:340px', 'max-height:330px');
    }
    h += '<div class="gpFrm" style="margin-top:10px"><label>O pega el enlace de la carpeta</label><input id="gpOdEnlace" placeholder="https://...sharepoint.com/... (Compartir → Copiar vínculo)"></div><div class="gpBar"><button data-gpox="enlace">Usar el enlace</button></div>';
    m.cuerpo.innerHTML = h;
  };
  const lee = async () => {
    const a = st.pila[st.pila.length - 1]; st.cargando = true; st.error = ''; pinta();
    try { st.datos = await gpJson('/api/onedrive/explorar' + (a ? '?d=' + encodeURIComponent(a.d) + '&i=' + encodeURIComponent(a.i) : '')); } catch (e) { st.error = e.message; st.datos = null; }
    st.cargando = false; pinta();
  };
  m.el.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-gpox]'); if (!b) return; e.preventDefault();
    const k = b.getAttribute('data-gpox');
    if (k === 'raiz') { st.pila = []; return lee(); }
    if (k === 'atras') { st.pila.pop(); return lee(); }
    if (k === 'enlace') {
      const u = (m.el.querySelector('#gpOdEnlace') || {}).value || '';
      try { await gpJson('/api/onedrive/carpeta', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ enlace: u.trim() }) }); m.cierra(); await gpOdTrasConectar(); gpAvisoVentana('Carpeta elegida por su enlace.'); }
      catch (x) { gpAvisoModal(m.el, x.message); }
      return;
    }
    const c = ((st.datos || {}).carpetas || [])[+k]; if (!c) return;
    st.pila.push({ d: c.d, i: c.i, nombre: c.nombre }); lee();
  });
  lee();
}
/** La carpeta: cada subcarpeta con su proyecto y sus Excel (nuevo, actualizado, leido), para importar o marcar como leidos. */
function gpOdVentana(C, aviso) {
  const m = gpModal('Carpeta de OneDrive con los Excel de Aconex', '', [{ t: 'Cerrar', fn: (mm) => mm.cierra() }, { t: 'Revisar e importar los nuevos', prim: true, fn: (mm) => { mm.cierra(); gpOdRevisa(gpCalcula()); } }],
    { id: 'gpOdVent', ancho: 'min(1100px,96vw)', alto: 'min(760px,90vh)' });
  const pinta = () => {
    const c = GP.od.cont; let h = aviso ? '<div class="gpAviso gpMal">' + gpEsc(aviso) + '</div>' : '';
    if (!c) { m.cuerpo.innerHTML = h + '<div class="gpAviso">' + (GP.od.error ? 'No se pudo leer la carpeta: ' + gpEsc(GP.od.error) : 'Todavía no hay carpeta: el administrador la elige en «Ajustes».') + '</div>'; return; }
    const est = { nuevo: 'Nuevo', actualizado: 'Actualizado', leido: 'Leído' };
    h += '<div class="gpBar"><span class="hint">Carpeta <b>' + gpEsc((c.carpeta || {}).nombre || '') + '</b>' + ((c.carpeta || {}).web ? ' · <a href="' + gpEsc(c.carpeta.web) + '" target="_blank" rel="noopener">abrir en OneDrive</a>' : '') + ' · leída a las ' + gpEsc(gpHoraLocal(c.leida)) +
      ' · ' + c.nuevos + ' nuevo(s) o actualizado(s)</span><button data-gpod="fresco" style="margin-left:auto">Actualizar</button></div>';
    h += '<h3 class="sec">Subcarpetas → proyecto del portal</h3>' + gpTablaSimple(['Subcarpeta', 'Proyecto del portal', 'Excel'], c.subcarpetas.map(s => {
      const pid = gpOdPid(s, C), sug = !s.pid && pid;
      return [gpEsc(s.nombre), '<select data-gpods="' + gpEsc(s.i) + '" data-gpodn="' + gpEsc(s.nombre) + '">' + gpProyOpciones(C, pid, '(elige el proyecto)') + '</select>' + (sug ? ' <span class="gpHint">por el nombre (se guarda al importar)</span>' : ''),
        s.archivos.length + (s.archivos.some(a => a.estado !== 'leido') ? ' · <b>' + s.archivos.filter(a => a.estado !== 'leido').length + ' nuevo(s)</b>' : '')]; }), 'La carpeta no tiene subcarpetas: crea una por proyecto.').replace('max-height:340px', 'max-height:none');
    const filas = [];
    for (const s of c.subcarpetas) for (const a of s.archivos) filas.push({ s, a });
    for (const a of c.sueltos) filas.push({ s: null, a });
    const cargasOd = gpCargasLista(gpCalcula()).filter(g => g.archivoId && !g.quitada && (g.ids.length || g.nAct || g.nCtos));   // v1.446: lo que sigue en el registro de cada Excel
    h += '<h3 class="sec">Los Excel</h3>' + gpTablaSimple(['Subcarpeta', 'Archivo', 'Modificado', 'Por', 'Estado', ''], filas.map(({ s, a }) => { const cg = cargasOd.find(g => g.archivoId === a.i); return [s ? gpEsc(s.nombre) : '<span class="gpHint">(suelto: por su contrato)</span>', gpEsc(a.nombre),
      gpEsc(gpFechaHoraLocal(a.modificado)), gpEsc(a.por || ''),
      '<span class="' + (a.estado === 'leido' ? 'gpHint' : 'gpMal') + '">' + est[a.estado] + '</span>' + (a.leido ? '<div class="gpHint">' + (a.leido.accion === 'descartado' ? 'marcado como leído' : a.leido.accion === 'quitado' ? 'importado y quitado del registro' : 'importado') + ' por ' + gpEsc(a.leido.por || '') + ' el ' + gpFechaCorta(new Date(a.leido.cuando || 0).toISOString()) + '</div>' : ''),
      '<span style="white-space:nowrap"><button data-gpodi="' + gpEsc(a.i) + '" style="font-size:11.5px;padding:2px 7px">' + (a.estado === 'leido' ? 'Volver a importar' : 'Importar') + '</button>' +
      (a.estado !== 'leido' ? ' <button data-gpodl="' + gpEsc(a.i) + '" style="font-size:11.5px;padding:2px 7px" title="No importarlo y que deje de avisar">Marcar como leído</button>' : '') +
      (cg ? ' <button class="gpQuita" data-gpodq="' + gpEsc(cg.clave) + '" style="font-size:11.5px;padding:2px 7px" title="Lo que agregó este Excel (' + cg.ids.length + ') sale del registro"' + (gpCargaPuede(cg) ? '' : ' disabled') + '>Quitar del registro</button>' : '') + '</span>']; }), 'No hay Excel en la carpeta.').replace('max-height:340px', 'max-height:none');
    m.cuerpo.innerHTML = h;
    const b = m.el.querySelector('.gpMp .gpPrim'); if (b) { b.disabled = !c.nuevos; b.textContent = 'Revisar e importar los nuevos (' + c.nuevos + ')'; }
  };
  m.el.addEventListener('change', async (e) => {
    const s = e.target.closest('[data-gpods]'); if (!s) return;
    try { await gpJson('/api/onedrive/mapa', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mapa: [{ i: s.getAttribute('data-gpods'), pid: s.value, nombre: s.getAttribute('data-gpodn') }] }) });
      await gpOdRefresca(false); const sub = (GP.od.cont.subcarpetas || []).find(x => x.i === s.getAttribute('data-gpods')); if (sub) sub.pid = s.value; pinta(); gpPinta(); } catch (x) { gpAvisoModal(m.el, x.message); }
  });
  m.el.addEventListener('click', async (e) => {
    const f = e.target.closest('[data-gpod="fresco"]'); if (f) { f.disabled = true; await gpOdRefresca(true); pinta(); gpPinta(); return; }
    const i = e.target.closest('[data-gpodi]'); if (i) { m.cierra(); gpOdRevisa(gpCalcula(), [i.getAttribute('data-gpodi')]); return; }
    const qq = e.target.closest('[data-gpodq]');   // v1.446: quitar del registro lo que agrego ese Excel
    if (qq && !qq.disabled) { const g = gpCargasLista(gpCalcula()).find(x => x.clave === qq.getAttribute('data-gpodq')); if (g) gpCargaQuita(g, () => { if (m.el.isConnected) pinta(); }); return; }
    const l = e.target.closest('[data-gpodl]');
    if (l) { const id = l.getAttribute('data-gpodl'), a = gpOdArchivos().find(x => x.a.i === id); if (!a) return;
      try { await gpJson('/api/onedrive/leidos', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ archivos: [{ i: id, eTag: a.a.eTag, nombre: a.a.nombre, pid: a.pid, accion: 'descartado' }] }) }); await gpOdRefresca(true); pinta(); gpPinta(); }
      catch (x) { gpAvisoModal(m.el, x.message); } }
  });
  pinta();
  return m;
}
/** Todos los Excel de la carpeta con su subcarpeta y su proyecto. */
function gpOdArchivos() {
  const c = GP.od.cont || { subcarpetas: [], sueltos: [] }, C = GP.calc, out = [];
  for (const s of c.subcarpetas) for (const a of s.archivos) out.push({ a, s, pid: C ? gpOdPid(s, C) : s.pid });
  for (const a of c.sueltos) out.push({ a, s: null, pid: '' });
  return out;
}
/** Revisar e importar: trae los Excel (los nuevos o los elegidos), los lee como «Importar Excel de Aconex» y abre la misma ventana. */
async function gpOdRevisa(C, ids) {
  if (!GP.od.cont) await gpOdRefresca(false);
  const lista = gpOdArchivos().filter(x => (ids ? ids.includes(x.a.i) : x.a.estado !== 'leido'));
  if (!lista.length) return gpAvisoVentana('No hay Excel nuevos en la carpeta de OneDrive.');
  const sinP = lista.filter(x => x.s && !x.pid);
  if (sinP.length) { gpOdVentana(C, 'Elige el proyecto de ' + [...new Set(sinP.map(x => x.s.nombre))].join(', ') + ' antes de importar.'); return; }
  // (los proyectos sugeridos por el nombre se guardan: la proxima vez ya estan)
  const sugeridos = [...new Map(lista.filter(x => x.s && !x.s.pid && x.pid).map(x => [x.s.i, { i: x.s.i, pid: x.pid, nombre: x.s.nombre }])).values()];
  if (sugeridos.length) { try { await gpJson('/api/onedrive/mapa', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mapa: sugeridos }) }); for (const x of sugeridos) { const s = GP.od.cont.subcarpetas.find(y => y.i === x.i); if (s) s.pid = x.pid; } } catch (e) {} }
  let XL = null; try { XL = await poXlsx(); } catch (e) { return gpAvisoVentana('No se pudo cargar el lector de Excel: ' + e.message, true); }
  const filas = [], leidos = [], errores = [], nom = {}; for (const p of C.lista) nom[p.pid] = p.nombre;
  for (let k = 0; k < lista.length; k++) {
    const x = lista[k]; gpAvisoVentana('Trayendo de OneDrive ' + (k + 1) + ' de ' + lista.length + ': ' + x.a.nombre + '...');
    try {
      const r = await fetch('/api/onedrive/archivo?i=' + encodeURIComponent(x.a.i), { credentials: 'include', cache: 'no-store' });
      if (!r.ok) { let j = {}; try { j = await r.json(); } catch (e) {} throw new Error(j.mensaje || ('HTTP ' + r.status)); }
      const L = gpLeeLibro(XL, await r.arrayBuffer(), x.a.nombre);
      if (L.error) { errores.push(L.error); continue; }
      for (const f of L.filas) { if (x.pid) f.pidCarpeta = x.pid; f.archivo = x.a.nombre; f.archivoId = x.a.i; filas.push(f); }   // v1.446: + su id (dos subcarpetas pueden tener un Excel del mismo nombre)
      leidos.push({ i: x.a.i, eTag: x.a.eTag, nombre: x.a.nombre, pid: x.pid, carpeta: x.s ? x.s.nombre : '', fecha: gpFechaReporte(x.a.nombre) || String(x.a.modificado || '').slice(0, 10) });   // v1.450: + la fecha de su reporte
    } catch (e) { errores.push(x.a.nombre + ': ' + e.message); }
  }
  const av = $g('gpAvisoV'); if (av) av.remove();
  if (!filas.length) return gpAvisoVentana('No se pudo leer ningún Excel de la carpeta' + (errores.length ? ': ' + errores.join(' · ') : '.'), true);
  const info = 'De la carpeta de OneDrive «' + gpEsc((GP.od.cont.carpeta || {}).nombre || '') + '»: ' + leidos.map(l => gpEsc(l.nombre) + (l.pid ? ' → ' + gpEsc(nom[l.pid] || l.pid) : ' → por su contrato')).join(' · ') +
    (errores.length ? '<br><span class="gpMal">No se leyeron: ' + gpEsc(errores.join(' · ')) + '</span>' : '');
  gpImportaVista(C, 'Carpeta de OneDrive: ' + leidos.length + ' Excel de Aconex', filas, 'onedrive', null, info, {
    archivos: leidos,   // v1.446: (una carga por Excel)
    alGuardar: async () => { try { await gpJson('/api/onedrive/leidos', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ archivos: leidos.map(l => ({ accion: 'importado', i: l.i, eTag: l.eTag, nombre: l.nombre, pid: l.pid })) }) }); } catch (e) {} await gpOdRefresca(true); },
  });
}

/*
 * v1.449 — «IMPORTAR CARPETA»: UNA CARPETA DE TU EQUIPO CON LOS EXCEL DE ACONEX (Erick, 07/11/2026: «dame la opción de seleccionar una
 * carpeta y que se reconozcan las subcarpetas y archivos de aconex que hay en ella»). Como la carpeta de OneDrive, pero elegida en el
 * navegador: cada subcarpeta es un proyecto (el de nombre parecido o el que elijas; se recuerda en este navegador), cada Excel se lee con
 * el mismo lector de «Importar Excel de Aconex» para reconocer si es un reporte de Aconex y cuantas comunicaciones trae, y se ve si es
 * nuevo, si cambio desde que se importo o si ya esta en el registro (por su carga, v1.446). Se revisa e importa con la misma ventana, una
 * carga por Excel. Los archivos NO se suben: el navegador los lee aqui y solo se guardan las comunicaciones que importas.
 */
/** Una huella corta y estable de un texto (para el id de un archivo de la carpeta: «loc.» + 16 hexadecimales). Pura. */
function gpLocHuella(t) {
  let a = 0x811c9dc5, b = 0x01000193 ^ 0x5bd1e995; const s = String(t || '');
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193) >>> 0; b = Math.imul(b ^ c, 0x5bd1e995) >>> 0; b ^= b >>> 13; }
  return a.toString(16).padStart(8, '0') + (b >>> 0).toString(16).padStart(8, '0');
}
/** ¿Es un Excel (o CSV) que se puede leer? (sin los temporales de Office «~$…» ni los ocultos). Pura. */
function gpLocEsExcel(nombre) { const n = String(nombre || ''); return /\.(xlsx|xlsm|xls|csv)$/i.test(n) && !/^(~\$|\.)/.test(n); }
/**
 * v1.450: ¿el nombre de una subcarpeta es un tiempo (un mes, un año, una semana, una fecha)? La carpeta del document control de un proyecto
 * trae una subcarpeta por mes (JULIO, AGOSTO, SETIEMBRE...): son partes del mismo proyecto, no proyectos. Pura.
 */
function gpLocEsTiempo(nombre) {
  const s = gpNorm(nombre).replace(/[_.]+/g, ' ').replace(/\s*-\s*/g, '-').replace(/\s+/g, ' ').trim();
  if (!s) return false;
  const mes = '(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre|ene|feb|mar|abr|may|jun|jul|ago|sep|sept|set|oct|nov|dic|january|february|march|april|june|july|august|september|october|november|december|jan|apr|aug|dec)';
  const anio = '(19|20)\\d{2}', sep = '[ -]*';
  return new RegExp('^(' + anio + sep + ')?(\\d{1,2}' + sep + ')?' + mes + '(' + sep + '(\\d{2}|' + anio + '))?$').test(s) ||   // «JULIO», «07 JULIO», «JULIO 2026», «2026-JULIO»
    new RegExp('^' + anio + '([ -]\\d{1,2}){0,2}$').test(s) || new RegExp('^\\d{1,2}([ -]\\d{1,2})?[ -]' + anio + '$').test(s) ||   // «2026», «2026-10», «10-2026», «02-10-2026»
    new RegExp('^(semana|sem|week|wk|w|s)' + sep + '\\d{1,2}(' + sep + anio + ')?$').test(s) || new RegExp('^' + anio + sep + '(semana|sem|w|s|q|t|trimestre)' + sep + '\\d{1,2}$').test(s) ||
    new RegExp('^(q|t|trimestre)' + sep + '[1-4](' + sep + anio + ')?$').test(s) || /^\d{8}$/.test(s);
}
/** v1.450: como se leyo la carpeta (sus subcarpetas son proyectos o partes de uno), recordado en este navegador por su nombre. */
function gpLocModo(raiz, modo) {
  const k = 'gpCarpetaModo', n = String(raiz || '').trim().toLowerCase(); let m = {};
  try { m = JSON.parse(localStorage.getItem(k) || '{}') || {}; } catch (e) { m = {}; }
  if (modo === undefined) return m[n] || '';
  if (modo) m[n] = modo; else delete m[n];
  try { localStorage.setItem(k, JSON.stringify(m)); } catch (e) {}
  return modo;
}
/**
 * La carpeta elegida: [{ rel ('Carpeta/Sub/…/archivo.xlsx'), size, mod }] → { raiz, subs: [{ nombre, archivos }], sueltos, otros, modo, auto }.
 * Cada subcarpeta de primer nivel es un proyecto (lo de mas adentro va con ella, con su ruta); si la carpeta no tiene subcarpetas, ella
 * misma es la del proyecto. Los Excel sueltos (junto a las subcarpetas) van al proyecto de su contrato. Pura.
 * v1.450: modo 'uno': la carpeta es de UN proyecto y sus subcarpetas (meses, semanas...) son partes de el: todo va con la carpeta, cada
 * Excel con su ruta, ordenados por la fecha del reporte. Con modo 'auto' (o sin modo) es 'uno' si las subcarpetas son tiempos.
 */
function gpLocEstructura(lista, modo) {
  const subs = new Map(), sueltos = [], todos = []; let raiz = '', otros = 0;
  for (const f of lista || []) {
    const partes = String(f.rel || '').split('/').filter(Boolean); if (!partes.length) continue;
    if (!raiz) raiz = partes.length > 1 ? partes[0] : '';
    const nombre = partes[partes.length - 1];
    if (!gpLocEsExcel(nombre)) { otros++; continue; }
    const sub = partes.length > 2 ? partes[1] : '', ruta = partes.length > 3 ? partes.slice(2, -1).join(' / ') : '';
    const a = { id: 'loc.' + gpLocHuella(partes.join('/')), rel: partes.join('/'), nombre, ruta, sub, size: +f.size || 0, mod: +f.mod || 0, eTag: (+f.size || 0) + '.' + (+f.mod || 0) };
    todos.push(a);
    if (sub) { if (!subs.has(sub)) subs.set(sub, { nombre: sub, archivos: [] }); subs.get(sub).archivos.push(a); } else sueltos.push(a);
  }
  let L = [...subs.values()].sort((x, y) => x.nombre.localeCompare(y.nombre, 'es'));
  const tiempos = L.filter(x => gpLocEsTiempo(x.nombre)).length, auto = !modo || modo === 'auto';
  const uno = raiz && (modo === 'uno' || (auto && L.length > 0 && tiempos >= Math.ceil(L.length * 2 / 3)));
  if (uno) {   // v1.450: una sola carpeta de proyecto: sus subcarpetas son su ruta
    const fr = (a) => gpFechaReporte(a.nombre) || gpFechaLocal(a.mod);
    for (const a of todos) { const p = a.rel.split('/'); a.ruta = p.slice(1, -1).join(' / '); a.sub = raiz; }
    todos.sort((p, q) => (fr(p) < fr(q) ? -1 : fr(p) > fr(q) ? 1 : (p.ruta + '/' + p.nombre).localeCompare(q.ruta + '/' + q.nombre, 'es')));
    return { raiz, subs: [{ nombre: raiz, archivos: todos, esRaiz: true, partes: L.map(x => x.nombre) }], sueltos: [], otros, modo: 'uno', auto };
  }
  if (!L.length && sueltos.length && raiz) { L = [{ nombre: raiz, archivos: sueltos.map(a => Object.assign(a, { sub: raiz })), esRaiz: true }]; sueltos.length = 0; }
  for (const x of L) x.archivos.sort((p, q) => (p.ruta + '/' + p.nombre).localeCompare(q.ruta + '/' + q.nombre, 'es'));
  return { raiz, subs: L, sueltos, otros, modo: 'varios', auto };
}
/**
 * El estado de un Excel de la carpeta frente a lo cargado: 'nuevo', 'actualizado' (cambio desde que se importo), 'importado' o 'quitado'.
 * v1.450: 'sinReporte': esta en el registro, pero se importo antes de que se guardara su reporte (vuelve a importarlo para la evolucion). Pura.
 */
function gpLocEstado(a, cargas) {
  const mias = (cargas || []).filter(g => g.archivoId === a.id);
  const vivas = mias.filter(g => !g.quitada && ((g.ids || []).length || g.nAct || g.nCtos || g.reporte)).sort((x, y) => (y.t || 0) - (x.t || 0));
  // (v1.455: lo importado antes de leer todas las hojas se vuelve a leer: trae la hoja de la supervision)
  if (vivas.length) { const cr = vivas.find(g => g.reporte); return vivas[0].eTag && vivas[0].eTag !== a.eTag ? 'actualizado' : cr ? ((cr.lector || 0) >= GP_LECTOR ? 'importado' : 'releer') : 'sinReporte'; }
  return mias.some(g => g.quitada) ? 'quitado' : 'nuevo';
}
const GP_LOC_EST = { nuevo: 'Nuevo', actualizado: 'Cambió desde que se importó', importado: 'Ya está en el registro', quitado: 'Importado y quitado del registro',
  sinReporte: 'En el registro, sin su reporte', releer: 'Léelo de nuevo: ahora se leen todas sus hojas (también la de la supervisión)' };   // v1.450; v1.455: + releer
const GP_LECTOR = 2;   // v1.455: el lector que lee todas las hojas (la del contratista y la de la supervision)
const gpLocPorImportar = (e) => e === 'nuevo' || e === 'actualizado' || e === 'sinReporte' || e === 'releer';
/** El proyecto que se recuerda (en este navegador) para el nombre de una subcarpeta. */
function gpLocMapa(nombre, pid) {
  const k = 'gpCarpetaMapa', n = String(nombre || '').trim().toLowerCase(); let m = {};
  try { m = JSON.parse(localStorage.getItem(k) || '{}') || {}; } catch (e) { m = {}; }
  if (pid === undefined) return m[n] || '';
  if (pid) m[n] = pid; else delete m[n];
  try { localStorage.setItem(k, JSON.stringify(m)); } catch (e) {}
  return pid;
}
/** El proyecto de una subcarpeta: el elegido, el recordado, el de nombre parecido o (dentro de un proyecto, en «Aconex») ese proyecto. */
function gpLocPid(s, C) {
  if (s.pid) return s.pid;
  const rec = gpLocMapa(s.nombre); if (rec && C.lista.some(p => p.pid === rec)) return rec;
  // v1.450: el proyecto al que ya va el contrato de Aconex de sus comunicaciones (el mas comun de sus Excel)
  const n = {}; for (const a of s.archivos || []) for (const f of a.filas || []) { const c = gpNorm(f.contrato || ''); if (c) n[c] = (n[c] || 0) + 1; }
  for (const c of Object.keys(n).sort((x, y) => n[y] - n[x])) for (const [pid, pc] of Object.entries(C.D.proys || {})) if ((pc.aconex || []).some(x => gpNorm(x) === c) && C.lista.some(p => p.pid === pid)) return pid;
  return gpProyectoDeContrato(s.nombre, C.lista, C.D) || (gpLocK() !== '*' ? gpLocK() : '');   // v1.461: (o el proyecto de la carpeta)
}
/* ---- v1.461: la carpeta es DE CADA PROYECTO (dentro de un proyecto, la suya; con «Todos los proyectos», otra aparte). Su acceso dura
 * lo que la pagina abierta y su nombre se recuerda en este navegador; «Actualizar» la vuelve a leer (sin pedirla, mientras la pagina siga
 * abierta; si se volvio a abrir, la pide una vez) y trae los Excel nuevos que agrego el document control ---- */
/** El ambito de la carpeta: el proyecto del registro (dentro de un proyecto, ese proyecto) o '*' con todos los proyectos. */
function gpLocK() { return (GP.reg && GP.reg.pid) || '*'; }
/** La carpeta de un ambito leida en esta sesion (o null). */
function gpLocDe(k) { return (GP.locs || {})[k || gpLocK()] || null; }
/** El nombre de la carpeta de un ambito que se recuerda en este navegador (para el boton, aun antes de leerla). raiz: undefined lee, null olvida. */
function gpLocRecuerda(k, raiz) {
  const c = 'gpCarpetaProy'; let m = {};
  try { m = JSON.parse(localStorage.getItem(c) || '{}') || {}; } catch (e) { m = {}; }
  if (raiz === undefined) return (m[k] && m[k].raiz) || '';
  if (raiz) m[k] = { raiz: String(raiz), t: Date.now() }; else delete m[k];
  try { localStorage.setItem(c, JSON.stringify(m)); } catch (e) {}
  return raiz || '';
}
/** ¿Se puede leer la carpeta? (con el acceso que dio el selector; si el navegador lo pide, lo pide). */
async function gpLocPermiso(dir) {
  try {
    if (dir.queryPermission && (await dir.queryPermission({ mode: 'read' })) === 'granted') return true;
    if (dir.requestPermission) return (await dir.requestPermission({ mode: 'read' })) === 'granted';
    return true;
  } catch (e) { return false; }
}
/** Los archivos de una carpeta (y sus subcarpetas), como los da el selector de siempre: { rel: 'Raiz/sub/archivo', size, mod, f }. */
async function gpLocRecorre(dir) {
  const out = [];
  const anda = async (d, pre, prof) => {
    if (prof > 10) return;
    for await (const [n, h] of d.entries()) {
      const rel = pre + '/' + n;
      if (h.kind === 'directory') await anda(h, rel, prof + 1);
      else if (gpLocEsExcel(n)) { try { const f = await h.getFile(); out.push({ rel, size: f.size, mod: f.lastModified, f }); } catch (e) { out.push({ rel, size: 0, mod: 0, f: null }); } }
      else out.push({ rel, size: 0, mod: 0, f: null });
    }
  };
  await anda(dir, dir.name || 'carpeta', 0);
  return out.sort((a, b) => a.rel.localeCompare(b.rel, 'es'));
}
/**
 * Lee una carpeta para un ambito: arma su estructura, abre su ventana y lee sus Excel (sin subirlos). Lo ya leido antes (el mismo
 * archivo, sin cambios) no se vuelve a leer. tras(E): al terminar de leer. crudo = [{ rel, size, mod, f }]; dir: su acceso (o null).
 */
async function gpLocLee(C, k, crudo, dir, tras) {
  const prev = gpLocDe(k);
  const r0 = String((crudo[0] || {}).rel || '').split('/').filter(Boolean), E = gpLocEstructura(crudo, (r0.length > 1 && gpLocModo(r0[0])) || 'auto');   // v1.450: (como se leyo esta carpeta la ultima vez)
  E.lista = crudo.map(x => ({ rel: x.rel, size: x.size, mod: x.mod }));
  const porRel = new Map(crudo.map(x => [String(x.rel || '').split('/').filter(Boolean).join('/'), x.f]));
  const todos = E.subs.flatMap(x => x.archivos).concat(E.sueltos);
  const viejos = new Map(prev ? prev.subs.flatMap(x => x.archivos).concat(prev.sueltos).map(a => [a.id, a]) : []);
  let ya = 0;
  for (const a of todos) {
    a.f = porRel.get(a.rel);
    const v = viejos.get(a.id);
    if (v && v.eTag === a.eTag && (v.filas || v.error)) { Object.assign(a, { filas: v.filas, info: v.info, error: v.error, aconex: v.aconex, leido: true }); ya++; }
  }
  for (const sub of E.subs) { const ps = prev && prev.subs.find(x => x.nombre === sub.nombre); if (ps && ps.pid) sub.pid = ps.pid; }   // (el proyecto elegido para una subcarpeta)
  Object.assign(E, { k, dir: dir || null, leidos: ya, total: todos.length, cuando: Date.now() });
  (GP.locs || (GP.locs = {}))[k] = E;
  gpLocRecuerda(k, E.raiz || '(sin nombre)');
  const v = $g('gpCarpVent'); if (v) v.remove();
  gpLocVentana(gpCalcula(), '', E);
  gpPinta();   // (la barra del registro: «Importar carpeta «…»» y «Actualizar»)
  let XL = null;
  if (ya < todos.length) { try { XL = await poXlsx(); } catch (e) { E.errorXL = 'No se pudo cargar el lector de Excel: ' + e.message; } }
  for (const a of todos) {
    if (gpLocDe(k) !== E) return;   // (se eligio otra carpeta mientras tanto)
    if (a.leido) continue;
    if (XL && a.f) { try { const L = gpLeeLibro(XL, await a.f.arrayBuffer(), a.nombre); if (L.error) a.error = L.error; else { a.filas = L.filas; a.info = L.info; } } catch (e) { a.error = 'No se pudo leer: ' + e.message; } }
    else a.error = E.errorXL || 'No se pudo leer';
    a.aconex = !!(a.filas && a.filas.length);
    E.leidos++; if (E.repinta) E.repinta();
  }
  if (E.repinta) E.repinta();
  if (tras) tras(E);
  return E;
}
/** «Importar carpeta»: el navegador pide la carpeta (con el selector que deja volver a leerla; si no lo tiene, el de siempre). */
async function gpLocElige(C, tras) {
  const k = gpLocK();
  if (typeof window.showDirectoryPicker === 'function') {
    let dir = null;
    try { dir = await window.showDirectoryPicker({ id: 'aconex-' + gpHash(k), mode: 'read' }); }
    catch (e) { if (e && e.name === 'AbortError') return; dir = null; }
    if (dir) { let crudo = null; try { crudo = await gpLocRecorre(dir); } catch (e) { crudo = null; } if (crudo) return gpLocLee(gpCalcula(), k, crudo, dir, tras); }
  }
  let inp = $g('gpCarpetaInp');
  if (!inp) { inp = document.createElement('input'); inp.type = 'file'; inp.id = 'gpCarpetaInp'; inp.multiple = true; inp.setAttribute('webkitdirectory', ''); inp.setAttribute('directory', ''); inp.style.display = 'none'; document.body.appendChild(inp); }
  inp.value = '';
  inp.onchange = () => {
    const fs = [...(inp.files || [])]; if (!fs.length) return;
    gpLocLee(gpCalcula(), k, fs.map(f => ({ rel: f.webkitRelativePath || f.name, size: f.size, mod: f.lastModified, f })), null, tras);
  };
  inp.click();
}
/** La carpeta del proyecto: la ya elegida en esta pagina (se vuelve a leer) o, si no hay, se elige. nuevos: al terminar, trae los Excel nuevos. */
async function gpLocAbre(C, nuevos) {
  const k = gpLocK(), E = gpLocDe(k), dir = E && E.dir, tras = nuevos ? gpLocNuevos : null;
  if (dir && await gpLocPermiso(dir)) {
    let crudo = null; try { crudo = await gpLocRecorre(dir); } catch (e) { crudo = null; }   // (la carpeta ya no esta donde estaba: se elige de nuevo)
    if (crudo) return gpLocLee(gpCalcula(), k, crudo, dir, tras);
  }
  return gpLocElige(gpCalcula(), tras);
}
/** «Actualizar»: con la carpeta leida de nuevo, los Excel de Aconex nuevos (o cambiados) van a «Revisar e importar»; si no hay, lo dice. */
function gpLocNuevos(E) {
  if (gpLocDe(E.k) !== E) return;
  const C = gpCalcula(), cargas = gpCargasLista(C), todos = E.subs.flatMap(x => x.archivos).concat(E.sueltos);
  for (const a of todos) a.estado = gpLocEstado(a, cargas);
  const nv = todos.filter(a => a.aconex && gpLocPorImportar(a.estado));
  const m = (E.ventana && E.ventana.el.isConnected) ? E.ventana : gpLocVentana(C, '', E);
  if (!nv.length) { E.alDia = 'Al día: la carpeta no tiene Excel de Aconex nuevos (' + todos.filter(a => a.aconex).length + ' ya están en el registro). Revisada el ' + gpCargaFecha(Date.now()) + '.'; if (E.repinta) E.repinta(); return; }
  for (const a of todos) if (a.aconex) a.sel = nv.includes(a);
  gpLocRevisa(C, nv.map(a => a.id), m);
}
/** «Quitar la carpeta de este proyecto»: se olvida en este navegador (lo importado sigue en el registro). */
function gpLocOlvida(k) { if (GP.locs) delete GP.locs[k]; gpLocRecuerda(k, null); }
/** La ventana de la carpeta: cada subcarpeta con su proyecto y cada Excel con lo que se reconocio, su estado y si se importa. */
function gpLocVentana(C, aviso, E0) {
  const E = E0 || gpLocDe(); if (!E) return gpLocAbre(C);   // v1.461: la carpeta del proyecto (o la de todos)
  const m = gpModal('Carpeta de tu equipo con los Excel de Aconex', '', [{ t: 'Cerrar', fn: (mm) => mm.cierra() }, { t: 'Revisar e importar los marcados', prim: true, fn: (mm) => gpLocRevisa(gpCalcula(), null, mm) }],
    { id: 'gpCarpVent', ancho: 'min(1150px,96vw)', alto: 'min(780px,90vh)', alCerrar: () => { E.repinta = null; if (E.ventana === m) E.ventana = null; } });
  m.E = E; E.ventana = m;
  const todos = () => E.subs.flatMap(x => x.archivos).concat(E.sueltos);
  const pinta = () => {
    if (!m.el.isConnected) return;
    const C2 = gpCalcula(), cargas = gpCargasLista(C2), lista = todos(), ac = lista.filter(a => a.aconex);
    for (const a of lista) { a.estado = gpLocEstado(a, cargas); if (a.sel == null && a.aconex) a.sel = gpLocPorImportar(a.estado); if (a.error) a.sel = false; }   // (lo que aun se lee queda sin decidir)
    const leyendo = E.leidos < E.total, porImp = ac.filter(a => gpLocPorImportar(a.estado)).length, noAc = lista.filter(a => a.error).length;
    const partes = E.modo === 'uno' && E.subs[0] ? E.subs[0].partes || [] : [];
    let h = aviso ? '<div class="gpAviso gpMal">' + gpEsc(aviso) + '</div>' : '';
    // v1.461: de que proyecto es esta carpeta; si sus subcarpetas parecen de otro, se avisa (antes de importar)
    const nomP = (pid) => (C2.lista.find(p => p.pid === pid) || {}).nombre || pid;
    const ajenas = E.k && E.k !== '*' ? E.subs.map(s0 => ({ s0, pid: gpLocPid(s0, C2) })).filter(x => x.pid && x.pid !== E.k) : [];
    if (ajenas.length) h += '<div class="gpAviso gpMal">Ojo: ' + ajenas.map(x => '«' + gpEsc(x.s0.nombre) + '» parece de <b>' + gpEsc(nomP(x.pid)) + '</b>').join('; ') + ', no de este proyecto (<b>' + gpEsc(nomP(E.k)) + '</b>). Revisa el proyecto de cada subcarpeta antes de importar, o elige la carpeta de este proyecto.</div>';
    if (E.alDia && !leyendo) h += '<div class="gpAviso">' + gpEsc(E.alDia) + '</div>';
    h += '<div class="gpBar"><span class="hint">' + (E.k && E.k !== '*' ? 'Carpeta de <b>' + gpEsc(nomP(E.k)) + '</b>: ' : 'Carpeta ') + '<b>' + gpEsc(E.raiz || '(sin nombre)') + '</b> · ' + (E.modo === 'uno' ? 'un proyecto' + (partes.length ? ' con ' + partes.length + ' subcarpeta(s)' : '') : E.subs.length + ' subcarpeta(s)') + ' · <b>' + ac.length + ' Excel de Aconex</b> reconocido(s)' + (ac.length ? ' (' + porImp + ' por importar)' : '') +
      (noAc ? ' · ' + noAc + ' Excel que no son reportes de Aconex' : '') + (E.otros ? ' · ' + E.otros + ' archivo(s) que no son Excel' : '') + (leyendo ? ' · <b>leyendo ' + (E.leidos + 1) + ' de ' + E.total + '…</b>' : '') + '</span>' +
      '<button data-gpcp="act" style="margin-left:auto"' + (leyendo ? ' disabled' : '') + ' title="Vuelve a leer esta carpeta y trae los Excel de Aconex nuevos (o cambiados) que agregó el document control: van a «Revisar e importar». Lo ya leído no se vuelve a leer">↻ Actualizar</button>' +   // v1.461
      '<button data-gpcp="otra" title="Elige otra carpeta para este proyecto (el navegador la pide)">Elegir la carpeta otra vez</button>' +
      '<button data-gpcp="olvida" class="gpQuita" title="Este proyecto deja de tener carpeta en este navegador. Lo importado sigue en el registro; las carpetas de los demás proyectos no cambian">Quitar la carpeta de este proyecto</button>' +
      // v1.452: todos los Excel, para las graficas (el avance y la evolucion usan cada reporte; el registro muestra el ultimo)
      '<button data-gpcp="todos"' + (leyendo || !ac.length ? ' disabled' : '') + ' title="Marca todos los Excel de Aconex y los importa: cada uno queda como un reporte para el avance y la evolución. La tabla, los cuatro gráficos y el resumen del registro muestran el último (o el que elijas en «Reporte»). No se duplica nada">Cargar todos (para las gráficas)</button></div>' +
      // v1.450: la carpeta de UN proyecto con una subcarpeta por mes (se reconoce sola; se cambia aqui y se recuerda)
      '<div class="gpBar" style="margin:2px 0"><label class="gpHint" title="Si la carpeta es de un solo proyecto y sus subcarpetas son meses, semanas o partes de él, márcalo: no se te pide un proyecto por subcarpeta"><input type="checkbox" data-gpcp="modo"' + (E.modo === 'uno' ? ' checked' : '') + '> Las subcarpetas son meses o partes de <b>un mismo proyecto</b>' + (E.auto && E.modo === 'uno' ? ' (reconocido por sus nombres)' : '') + '</label></div>' +
      '<div class="gpHint" style="margin:2px 0 8px">Los archivos no se suben: el navegador los lee aquí y solo se guardan las comunicaciones que importes. ' +
      (E.modo === 'uno' ? 'La carpeta es de un proyecto: cada Excel es un reporte del document control, ordenado por su fecha. Una comunicación que viene en varios reportes entra una sola vez, con el estado del más reciente, y cada reporte queda para «Evolución por reporte del document control».'
        : 'Cada subcarpeta es un proyecto; los Excel sueltos (fuera de una subcarpeta) van al proyecto de su contrato.') + '</div>';
    h += '<h3 class="sec">Subcarpetas → proyecto del portal</h3>' + gpTablaSimple(['Subcarpeta', 'Proyecto del portal', 'Excel de Aconex'], E.subs.map(s => {
      const pid = gpLocPid(s, C2), sug = !s.pid && pid && pid !== gpLocMapa(s.nombre), n = s.archivos.filter(a => a.aconex).length, nn = s.archivos.filter(a => a.aconex && gpLocPorImportar(a.estado)).length;
      return [gpEsc(s.nombre) + (s.esRaiz ? ' <span class="gpHint">(la carpeta elegida' + (partes.length ? '; sus subcarpetas ' + gpEsc(partes.slice(0, 8).join(', ') + (partes.length > 8 ? '…' : '')) + ' son partes del proyecto' : '') + ')</span>' : ''), '<select data-gpcps="' + gpEsc(s.nombre) + '">' + gpProyOpciones(C2, pid, '(elige el proyecto)') + '</select>' + (sug ? ' <span class="gpHint">por el nombre (se recuerda al importar)</span>' : ''),
        n + (nn ? ' · <b>' + nn + ' por importar</b>' : '') + (s.archivos.length > n ? ' <span class="gpHint">(de ' + s.archivos.length + ' Excel)</span>' : '')]; }), 'La carpeta no tiene subcarpetas.').replace('max-height:340px', 'max-height:none');
    const filas = E.subs.flatMap(s => s.archivos.map(a => ({ s, a }))).concat(E.sueltos.map(a => ({ s: null, a })));
    const marc = filas.filter(x => x.a.sel).length, todosMarc = ac.length && ac.every(a => a.sel);
    h += '<h3 class="sec">Los Excel</h3>' + gpTablaSimple(['<input type="checkbox" data-gpcpx="*"' + (todosMarc ? ' checked' : '') + ' title="Marcar o desmarcar todos los de Aconex">', 'Subcarpeta', 'Archivo', 'Fecha', 'Comunicaciones', 'Estado', ''], filas.map(({ s, a }) => {
      // (v1.450: la carga viva de ese Excel con mas comunicaciones agregadas; si no, la mas reciente)
      const cg = cargas.filter(g => g.archivoId === a.id && !g.quitada && ((g.ids || []).length || g.nAct || g.nCtos || g.reporte)).sort((x, y) => (y.ids.length - x.ids.length) || ((y.t || 0) - (x.t || 0)))[0];
      const est = a.aconex ? '<span class="' + (a.estado === 'importado' || a.estado === 'quitado' ? 'gpHint' : 'gpMal') + '">' + GP_LOC_EST[a.estado] + '</span>' + (cg ? '<div class="gpHint">cargado el ' + gpEsc(gpCargaFecha(cg.t)) + (cg.por ? ' por ' + gpEsc(cg.por) : '') + '</div>' : '') +
          (a.estado === 'sinReporte' ? '<div class="gpHint">se importó antes de que se guardara el reporte: vuelve a importarlo para verlo en «Evolución por reporte» (no se duplica nada)</div>' : '')
        : (a.error ? '<span class="gpHint" title="' + gpEsc(a.error) + '">No es un reporte de Aconex</span>' : '<span class="gpHint">leyendo…</span>');
      const fr = gpFechaReporte(a.nombre), dist = a.aconex ? new Set(a.filas.map(f => gpNorm(f.ref)).filter(Boolean)).size : 0;   // v1.450: la fecha del reporte (por su nombre) y sus comunicaciones distintas
      const uno = E.modo === 'uno';   // (v1.450: en la carpeta de un proyecto, la subcarpeta es el mes)
      return [a.aconex ? '<input type="checkbox" data-gpcpx="' + gpEsc(a.id) + '"' + (a.sel ? ' checked' : '') + '>' : '', uno ? (a.ruta ? gpEsc(a.ruta) : '<span class="gpHint">(en la carpeta)</span>') : s ? gpEsc(s.nombre) : '<span class="gpHint">(suelto: por su contrato)</span>',
        '<span title="' + gpEsc(a.rel) + (a.info ? '\n' + String(a.info).replace(/<[^>]+>/g, '') : '') + '">' + gpEsc(a.nombre) + '</span>' + (a.ruta && !uno ? '<div class="gpHint">' + gpEsc(a.ruta) + '</div>' : ''),
        (fr ? '<b title="La fecha del reporte, por el nombre del Excel">' + gpEsc(gpFechaDC(fr)) + '</b><div class="gpHint">modificado ' + gpEsc(gpFechaHoraLocal(a.mod ? new Date(a.mod).toISOString() : '')) + '</div>' : gpEsc(gpFechaHoraLocal(a.mod ? new Date(a.mod).toISOString() : ''))),
        a.aconex ? String(a.filas.length) + (dist && dist < a.filas.length ? '<div class="gpHint">' + dist + ' distintas</div>' : '') : '—', est,
        '<span style="white-space:nowrap">' + (a.aconex ? '<button data-gpcpi="' + gpEsc(a.id) + '" style="font-size:11.5px;padding:2px 7px">' + (a.estado === 'importado' || a.estado === 'quitado' || a.estado === 'sinReporte' ? 'Volver a importar' : 'Importar') + '</button>' : '') +
        (cg ? ' <button class="gpQuita" data-gpcpq="' + gpEsc(cg.clave) + '" style="font-size:11.5px;padding:2px 7px" title="Lo que agregó este Excel (' + cg.ids.length + ') sale del registro"' + (gpCargaPuede(cg) ? '' : ' disabled') + '>Quitar del registro</button>' : '') + '</span>']; }),
      'No hay Excel en la carpeta.').replace('max-height:340px', 'max-height:none');
    m.cuerpo.innerHTML = h;
    const b = m.el.querySelector('.gpMp .gpPrim'); if (b) { b.disabled = !marc || leyendo; b.textContent = 'Revisar e importar los marcados (' + marc + ')'; }
    m.el.querySelector('.gpCab .gpSub').textContent = leyendo ? 'leyendo ' + E.leidos + ' de ' + E.total : '';
  };
  E.repinta = pinta;
  m.el.addEventListener('change', (e) => {
    if (e.target.closest('[data-gpcp="modo"]')) {   // v1.450: un proyecto (subcarpetas = meses) o un proyecto por subcarpeta; lo leido se conserva
      const N = gpLocEstructura(E.lista || [], e.target.checked ? 'uno' : 'varios'), viejos = new Map(todos().map(a => [a.id, a]));
      const usa = (a) => Object.assign(viejos.get(a.id) || a, { ruta: a.ruta, sub: a.sub });
      for (const x of N.subs) x.archivos = x.archivos.map(usa);
      Object.assign(E, { subs: N.subs, sueltos: N.sueltos.map(usa), modo: N.modo, auto: false });
      gpLocModo(E.raiz, N.modo); pinta(); return;
    }
    const s = e.target.closest('[data-gpcps]');
    if (s) { const sub = E.subs.find(x => x.nombre === s.getAttribute('data-gpcps')); if (sub) { sub.pid = s.value; gpLocMapa(sub.nombre, s.value); } pinta(); return; }
    const x = e.target.closest('[data-gpcpx]'); if (!x) return;
    const k = x.getAttribute('data-gpcpx');
    if (k === '*') todos().forEach(a => { if (a.aconex) a.sel = x.checked; }); else { const a = todos().find(z => z.id === k); if (a) a.sel = x.checked; }
    pinta();
  });
  m.el.addEventListener('click', (e) => {
    if (e.target.closest('[data-gpcp="otra"]')) { gpLocElige(gpCalcula()); return; }
    { const b = e.target.closest('[data-gpcp="act"]'); if (b && !b.disabled) { gpLocAbre(gpCalcula(), true); return; } }   // v1.461
    if (e.target.closest('[data-gpcp="olvida"]')) { const k = E.k; m.cierra(); gpLocOlvida(k); gpPinta(); return; }
    { const b = e.target.closest('[data-gpcp="todos"]'); if (b && !b.disabled) { for (const a of todos()) if (a.aconex) a.sel = true; pinta(); gpLocRevisa(gpCalcula(), null, m); return; } }   // v1.452
    const i = e.target.closest('[data-gpcpi]'); if (i) { gpLocRevisa(gpCalcula(), [i.getAttribute('data-gpcpi')], m); return; }
    const q = e.target.closest('[data-gpcpq]');
    if (q && !q.disabled) { const g = gpCargasLista(gpCalcula()).find(x => x.clave === q.getAttribute('data-gpcpq')); if (g) gpCargaQuita(g, () => pinta()); }
  });
  pinta();
  return m;
}
/** Revisar e importar (los marcados o uno): la misma ventana de «Importar Excel de Aconex», con una carga por Excel. */
function gpLocRevisa(C, ids, m) {
  const E = (m && m.E) || gpLocDe(); if (!E) return;
  const todos = E.subs.flatMap(s => s.archivos.map(a => ({ s, a }))).concat(E.sueltos.map(a => ({ s: null, a })));
  const lista = todos.filter(x => x.a.aconex && (ids ? ids.includes(x.a.id) : x.a.sel));
  if (!lista.length) return gpAvisoModal(m.el, 'Marca los Excel que quieres importar.');
  for (const x of lista) x.pid = x.s ? gpLocPid(x.s, C) : '';
  const sinP = [...new Set(lista.filter(x => x.s && !x.pid).map(x => x.s.nombre))];
  if (sinP.length) return gpAvisoModal(m.el, 'Elige el proyecto de ' + sinP.join(', ') + ' antes de importar.');
  for (const x of lista) if (x.s) gpLocMapa(x.s.nombre, x.pid);   // (se recuerda para la proxima vez)
  const nom = {}; for (const p of C.lista) nom[p.pid] = p.nombre;
  const filas = [], archivos = [];
  for (const { s, a, pid } of lista) {
    const fecha = gpFechaReporte(a.nombre) || gpFechaLocal(a.mod);   // v1.450: la fecha del reporte (por su nombre; si no, la del archivo): decide cual es el mas reciente
    for (const f of a.filas) { const g = Object.assign({}, f, { archivo: a.nombre, archivoId: a.id, reporte: f.reporte || fecha }); if (pid) g.pidCarpeta = pid; filas.push(g); }
    archivos.push({ i: a.id, eTag: a.eTag, nombre: a.nombre, pid, carpeta: s ? s.nombre : '', fecha });
  }
  const info = 'De la carpeta «' + gpEsc(E.raiz) + '» de tu equipo: ' + lista.map(x => gpEsc((x.s ? x.s.nombre + ' / ' : '') + x.a.nombre) + ' (' + x.a.filas.length + ')' + (x.pid ? ' → ' + gpEsc(nom[x.pid] || x.pid) : ' → por su contrato')).join(' · ');
  m.cierra();
  gpImportaVista(C, 'Carpeta «' + E.raiz + '»: ' + lista.length + ' Excel de Aconex', filas, 'excel', null, info, { archivos });
}
/** v1.449: cómo se cargó (un Excel de la carpeta de tu equipo se guarda como Excel, con su id «loc.»). */
function gpOrigCarga(g) { return g && g.origen === 'excel' && /^loc\./.test(g.archivoId || '') ? 'Carpeta de tu equipo' : (GP_ORIG_CARGA[g && g.origen] || (g && g.origen) || 'Excel'); }

/*
 * v1.446 — «EXCEL CARGADOS» (Erick, 06/11/2026: «dame la opción de eliminar archivos excel que he cargado, me pongo en el lugar que me
 * equivoqué al cargar un excel y lo quiera quitar del portal de proyectos»). Cada importación guarda una carga por Excel; aquí se ven
 * todas, se ve en la tabla lo que agregó cada una y se quita del registro (en el servidor, de una vez: ver gestion-servidor.js).
 * Lo cargado antes de esta función no tiene carga: se agrupa por cómo se cargó, quién y el instante del alta, y se quita igual (solo lo que agregó).
 */
const GP_ORIG_CARGA = { excel: 'Excel suelto', onedrive: 'Carpeta de OneDrive', aconex: 'Traer de Aconex' };
/** El instante en que se dio de alta un registro (va en su id: «r» + Date.now() en base 36), o 0. Pura. */
function gpIdTiempo(id) { const n = parseInt(String(id || '').slice(1, 9), 36); return n > 1.5e12 && n < 4.2e12 ? n : 0; }
/**
 * Los Excel cargados al registro, del más nuevo al más viejo. Las cargas guardadas y, para lo cargado antes (sin carga), grupos por cómo
 * se cargó, quién (y de OneDrive, el proyecto) y el instante del alta: una importación da de alta todo en el mismo momento. Pura.
 * od: los Excel de la carpeta de OneDrive con lo leído ({ i, nombre, pid, leido }), para nombrar lo que se cargó de ahí antes.
 */
function gpCargasVista(D, od) {
  const out = [], porCarga = {}, cargas = D.cargas || {}, REG = D.registroTodo || D.registro;   // (v1.451: tambien las excluidas)
  for (const r of REG) if (r.carga && cargas[r.carga]) (porCarga[r.carga] = porCarga[r.carga] || []).push(r);
  for (const [id, c] of Object.entries(cargas)) {
    const vig = porCarga[id] || [];
    out.push({ clave: id, id, t: c.t || c.cuando || 0, origen: c.origen || 'excel', archivo: c.archivo || '', archivoId: c.archivoId || '', eTag: c.eTag || '', carpeta: c.carpeta || '',
      pids: c.pids || [], n: c.nAgr != null ? c.nAgr : (c.agregados || []).length, ids: vig.map(r => r.id), nAct: c.nAct != null ? c.nAct : (c.actualizados || []).length,
      nCtos: c.nCtos != null ? c.nCtos : (c.ctos || []).length, por: c.por || '', quitada: c.quitada || 0, quitadaPor: c.quitadaPor || '', res: c.res || {}, legado: !!c.legado, guardada: true,
      reporte: c.reporte && c.reporte.fecha ? c.reporte : null, lector: c.lector || 0 });   // v1.450: lo que decia ese reporte (para la evolucion); v1.455: + con que lector se leyo
  }
  const sueltas = REG.filter(r => GP_ORIG_CARGA[r.origen] && !(r.carga && cargas[r.carga])).map(r => ({ r, t: gpIdTiempo(r.id) || r.cuando || 0 })).sort((a, b) => a.t - b.t);
  const abiertos = new Map(), grupos = [];
  for (const z of sueltas) {
    const k = z.r.carga ? 'c|' + z.r.carga : z.r.origen + '|' + (z.r.por || '') + (z.r.origen === 'onedrive' ? '|' + z.r.pid : '');
    let g = abiertos.get(k);
    if (!g || (!z.r.carga && z.t - g.tUlt > 120000)) { g = { k, t: z.t, tUlt: z.t, origen: z.r.origen, por: z.r.por || '', rs: [] }; abiertos.set(k, g); grupos.push(g); }
    g.rs.push(z.r); g.tUlt = Math.max(g.tUlt, z.t);
  }
  for (const g of grupos) {
    const pids = [...new Set(g.rs.map(r => r.pid).filter(Boolean))];
    let archivo = '', archivoId = '', eTag = '';
    if (g.origen === 'onedrive') {   // (el Excel de la carpeta que se marcó como importado en ese momento, para ese proyecto)
      const m = (od || []).filter(a => a.leido && a.leido.accion === 'importado' && pids.includes(a.leido.pid || a.pid) && (a.leido.cuando || 0) >= g.t - 60000 && (a.leido.cuando || 0) <= g.tUlt + 30 * 60000);
      archivo = m.map(a => a.nombre).join(', '); if (m.length === 1) { archivoId = m[0].i; eTag = m[0].leido.eTag || ''; }
    }
    out.push({ clave: 'antes:' + g.k + ':' + g.t, id: '', t: g.t, origen: g.origen, archivo, archivoId, eTag, carpeta: '', pids, n: g.rs.length, ids: g.rs.map(r => r.id), nAct: null, nCtos: 0, por: g.por,
      quitada: 0, quitadaPor: '', res: {}, legado: true, guardada: false, reporte: null });
  }
  return out.sort((a, b) => b.t - a.t);
}
/** El nombre de una carga para mostrar. */
function gpCargaNombre(g) { return g.archivo || gpOrigCarga(g) + ' (sin nombre: se cargó antes de que el registro guardara los archivos)'; }
function gpCargaFecha(t) { return t ? gpFechaHoraLocal(new Date(t).toISOString()) : ''; }
/** Los Excel de la carpeta de OneDrive con lo leído, para gpCargasVista. */
function gpCargasOd() { return gpOdArchivos().map(x => ({ i: x.a.i, nombre: x.a.nombre, pid: x.pid, leido: x.a.leido || null })); }
function gpCargasLista(C) { return gpCargasVista(C.D, gpCargasOd()); }
/** ¿Puede quitarla? El administrador o quien la cargó. */
function gpCargaPuede(g) { return GP.admin || !g.por || g.por === GP.quien; }

/** La ventana «Excel cargados al registro» (movible y de tamaño libre). */
function gpCargasVentana(C) {
  const st = { pid: GP.reg.pid || '', ver: 'vigentes', q: '', L: [] };
  const viejo = $g('gpCargasVent'); if (viejo) viejo.remove();
  const m = gpModal('Excel cargados al registro', '', [{ t: 'Cerrar', fn: (mm) => mm.cierra() }], { id: 'gpCargasVent', ancho: 'min(1240px,97vw)', alto: 'min(780px,92vh)' });
  const pinta = () => {
    const C2 = gpCalcula(), nom = {}; for (const p of C2.lista) nom[p.pid] = p.nombre;
    st.L = gpCargasLista(C2);
    const q = gpNorm(st.q);
    const vis = st.L.filter(g => (!st.pid || g.pids.includes(st.pid)) && (st.ver === 'todas' || (st.ver === 'quitadas' ? !!g.quitada : !g.quitada)) && (!q || gpNorm(gpCargaNombre(g) + ' ' + g.por + ' ' + g.carpeta).includes(q)));
    const vig = st.L.filter(g => !g.quitada).length, qui = st.L.length - vig;
    let h = '<div class="gpHint" style="margin-bottom:6px">Cada Excel de Aconex que importas (suelto, de la carpeta de OneDrive o traído de Aconex) queda aquí. <b>«Ver en la tabla»</b> muestra lo que agregó; <b>«Quitar del registro»</b> lo deshace: borra lo que agregó y devuelve a como estaban los registros que ya existían y ese Excel actualizó (si nadie los cambió después). Lo quita quien lo cargó o el administrador.</div>' +
      '<div class="gpBar"><select data-gpcv="pid">' + gpProyOpciones(C2, st.pid, 'Todos los proyectos') + '</select>' +
      '<select data-gpcv="ver"><option value="vigentes"' + (st.ver === 'vigentes' ? ' selected' : '') + '>En el registro (' + vig + ')</option><option value="quitadas"' + (st.ver === 'quitadas' ? ' selected' : '') + '>Quitados (' + qui + ')</option><option value="todas"' + (st.ver === 'todas' ? ' selected' : '') + '>Todos (' + st.L.length + ')</option></select>' +
      '<input data-gpcv="q" placeholder="Buscar archivo o persona..." value="' + gpEsc(st.q) + '" style="min-width:220px"><span class="hint">' + vis.length + ' carga(s)</span></div>';
    h += gpTablaSimple(['Cargado', 'Archivo', 'Cómo', 'Proyecto', 'Agregó', 'Actualizó', 'Por', 'Estado', ''], vis.map(g => {
      const puede = gpCargaPuede(g), algo = g.ids.length || g.nAct || g.nCtos || g.reporte;   // (v1.450: + su reporte)
      const agr = g.quitada ? String(g.n) : g.ids.length + (g.n > g.ids.length ? '<div class="gpHint">de ' + g.n + ' (las demás ya no están)</div>' : '');
      const r = g.res || {};
      const est = g.quitada ? '<span class="gpMal">Quitado</span><div class="gpHint">el ' + gpEsc(gpCargaFecha(g.quitada)) + (g.quitadaPor ? ' por ' + gpEsc(g.quitadaPor) : '') + (r.quitados != null ? ' · ' + r.quitados + ' quitada(s)' + (r.restaurados ? ', ' + r.restaurados + ' devuelta(s) a como estaban' : '') + (r.cambiadosDespues ? ', ' + r.cambiadosDespues + ' sin tocar (cambiadas después)' : '') : '') + '</div>'
        : '<span class="gpBien">En el registro</span>' + (g.legado ? '<div class="gpHint">cargado antes de esta función</div>' : '');
      return ['<span style="white-space:nowrap">' + gpEsc(gpCargaFecha(g.t)) + '</span>', '<b>' + gpEsc(gpCargaNombre(g)) + '</b>' + (g.carpeta ? '<div class="gpHint">subcarpeta «' + gpEsc(g.carpeta) + '»</div>' : '') +
        (g.reporte ? '<div class="gpHint">reporte del ' + gpEsc(gpFechaDC(g.reporte.fecha)) + ': ' + gpRepN(g.reporte) + ' comunicación(es) (en «Evolución por reporte»)</div>' : ''),   // v1.450
        gpEsc(gpOrigCarga(g)), gpEsc(g.pids.map(p => nom[p] || p).join(', ') || '—'), agr, g.nAct == null ? '<span class="gpHint" title="Antes de esta función no se guardaba">—</span>' : String(g.nAct),
        gpEsc(g.por || ''), est,
        '<span style="white-space:nowrap">' + (g.ids.length ? '<button data-gpcq="ver|' + gpEsc(g.clave) + '" style="font-size:11.5px;padding:2px 7px">Ver en la tabla</button>' : '') +
        (!g.quitada && algo ? ' <button class="gpQuita" data-gpcq="quita|' + gpEsc(g.clave) + '" style="font-size:11.5px;padding:2px 7px"' + (puede ? '' : ' disabled title="Lo quita quien lo cargó (' + gpEsc(g.por) + ') o el administrador"') + '>Quitar del registro</button>' : '') + '</span>'];
    }), st.L.length ? 'Nada con ese filtro.' : 'Todavía no se ha importado ningún Excel al registro.').replace('max-height:340px', 'max-height:none');
    m.cuerpo.innerHTML = h;
  };
  m.el.addEventListener('change', (e) => { const c = e.target.closest('[data-gpcv]'); if (!c) return; const k = c.getAttribute('data-gpcv'); if (k === 'pid' || k === 'ver') { st[k] = c.value; pinta(); } });
  m.el.addEventListener('input', (e) => { const c = e.target.closest('[data-gpcv="q"]'); if (!c) return; st.q = c.value; clearTimeout(st.qT); st.qT = setTimeout(() => { pinta(); const i = m.el.querySelector('[data-gpcv="q"]'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 300); });
  m.el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-gpcq]'); if (!b || b.disabled) return;
    const [acc, clave] = [b.getAttribute('data-gpcq').split('|')[0], b.getAttribute('data-gpcq').split('|').slice(1).join('|')];
    const g = st.L.find(x => x.clave === clave); if (!g) return;
    if (acc === 'ver') { gpCargaVer(g); m.cierra(); return; }
    if (acc === 'quita') gpCargaQuita(g, () => { if (m.el.isConnected) pinta(); });
  });
  pinta();
  return m;
}
/** «Ver en la tabla»: el registro solo con lo que agregó esa carga (y que sigue ahí). */
function gpCargaVer(g) {
  GP.reg.carga = { clave: g.clave, nombre: gpCargaNombre(g), ids: g.ids.slice() };
  if (GP.reg.pid && !g.pids.includes(GP.reg.pid)) GP.reg.pid = '';
  GP.pest = 'registro'; gpPinta();
}
/** «Quitar del registro»: confirma con lo que va a pasar y lo hace en el servidor. */
function gpCargaQuita(g, despues) {
  if (!gpCargaPuede(g)) { gpAvisoVentana('Lo quita quien lo cargó (' + g.por + ') o el administrador.', true); return; }
  const C = gpCalcula(), nom = {}; for (const p of C.lista) nom[p.pid] = p.nombre;
  const ids = new Set(g.ids), ej = (C.D.registroTodo || C.D.registro).filter(r => ids.has(r.id)).slice(0, 8);
  const otraViva = g.archivoId && gpCargasLista(C).some(x => x.clave !== g.clave && x.archivoId === g.archivoId && !x.quitada);
  let h = '<div class="gpHint">Cargado el ' + gpEsc(gpCargaFecha(g.t)) + (g.por ? ' por ' + gpEsc(g.por) : '') + ' · ' + gpEsc(gpOrigCarga(g)) + ' · ' + gpEsc(g.pids.map(p => nom[p] || p).join(', ') || '—') + '</div><ul style="margin:8px 0;padding-left:18px">' +
    (g.ids.length || g.n || !g.reporte ? '<li>Se quitan <b>' + g.ids.length + ' comunicación(es)</b> que agregó y siguen en el registro' + (g.n > g.ids.length ? ' (agregó ' + g.n + '; las demás ya no están)' : '') + '.</li>' : '');   // (v1.450: una carga con solo su reporte no agrego nada)
  if (g.nAct) h += '<li>Los <b>' + g.nAct + ' registro(s) que ya estaban</b> y este Excel actualizó vuelven a como estaban (estado en Aconex, fecha de respuesta, notas, remitente y destinatarios). Si alguien los cambió después, eso no se toca.</li>';
  if (g.nCtos) h += '<li>Se olvidan los contratos de Aconex que dejó asignados a su proyecto, si ninguna otra comunicación los usa.</li>';
  if (g.reporte) h += '<li>Su reporte del ' + gpEsc(gpFechaDC(g.reporte.fecha)) + ' (' + gpRepN(g.reporte) + ' comunicaciones) sale de «Evolución por reporte del document control».</li>';   // v1.450
  if (g.legado) h += '<li>Se cargó antes de esta función: se quita lo que agregó; lo que haya actualizado en registros que ya estaban no se puede devolver (entonces no se guardaba cómo estaban).</li>';
  if (g.origen === 'onedrive' && g.archivoId && !otraViva) h += '<li>El Excel sigue en la carpeta de OneDrive, marcado como «quitado del registro»: no vuelve a avisar y puedes traerlo con «Volver a importar» en «Carpeta de OneDrive».</li>';
  h += '<li>Si te equivocas, vuelve a importar el mismo Excel.</li></ul>';
  if (ej.length) h += '<div class="gpHint" style="margin-top:4px">Por ejemplo:</div><ul style="margin:4px 0;padding-left:18px">' + ej.map(r => '<li><b>' + gpEsc(r.ref || '(sin número)') + '</b> ' + gpEsc(String(r.asunto || '').slice(0, 110)) + '</li>').join('') + (g.ids.length > ej.length ? '<li class="gpHint">y ' + (g.ids.length - ej.length) + ' más</li>' : '') + '</ul>';
  const m = gpModal('Quitar del registro: ' + gpCargaNombre(g), h, [{ t: 'Cancelar', fn: (mm) => mm.cierra() }, { t: 'Quitar del registro', prim: true, fn: async (mm) => {
    const b = mm.el.querySelector('.gpMp .gpPrim'); b.disabled = true; b.textContent = 'Quitando...';
    try {
      const cuerpo = g.guardada ? { id: g.id } : { legado: { ids: g.ids, t: g.t, origen: g.origen, archivo: g.archivo, pids: g.pids } };
      const j = await gpJson('/api/gestion/carga/quitar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) });
      for (const x of (j.hechos || [])) { if (x.item) GP.doc[x.clave] = x.item; else delete GP.doc[x.clave]; }
      GP.ver++;
      if (g.origen === 'onedrive' && g.archivoId && !otraViva) {
        try { await gpJson('/api/onedrive/leidos', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ archivos: [{ i: g.archivoId, eTag: g.eTag, nombre: g.archivo, pid: g.pids[0] || '', accion: 'quitado' }] }) }); } catch (e) {}
        await gpOdRefresca(true);
      }
      if (GP.reg.carga && GP.reg.carga.clave === g.clave) GP.reg.carga = null;
      mm.cierra(); gpPinta(); if (despues) despues();
      const r = j.res || {};
      gpAvisoVentana('Se quitó «' + gpCargaNombre(g) + '» del registro: ' + (r.quitados || 0) + ' comunicación(es) quitada(s)' + (r.restaurados ? ' y ' + r.restaurados + ' registro(s) devuelto(s) a como estaban' : '') +
        (r.cambiadosDespues ? '; ' + r.cambiadosDespues + ' no se tocaron porque se cambiaron después' : '') + (r.sinPermiso ? '; ' + r.sinPermiso + ' no se quitaron (las registró otra persona)' : '') + '.');
    } catch (e) { b.disabled = false; b.textContent = 'Quitar del registro'; gpAvisoModal(mm.el, e.message); }
  } }], { id: 'gpCargaQuita', ancho: 'min(720px,94vw)', alto: 'min(560px,88vh)' });
  m.el.querySelector('.gpMp .gpPrim').classList.add('gpQuita');
  return m;
}

/*
 * v1.454 — DASHBOARD DEO (Erick, 09/11/2026: «centrémonos en la pestaña Dashboard DEO para obtener un formato similar en el visor, recuerda la
 * idea es obtener gráficos similares a los que hacen las DC de proyecto, esto lo maneja la subdirección de obras y hay que uniformizarlo con el
 * formato que te pase antes que fue de la subdirección de estudios»). El tablero del reporte de comunicaciones vencidas de la Subdireccion de
 * Obras, armado con el mismo registro y los mismos reportes del document control que el formato de Estudios (DATA y RESUMEN): el total de
 * vencidos y sus diez graficos (estado general, por proyecto, por tipo de proyecto, por prioridad y contrato, por organizacion, por nivel de
 * prioridad, prioridad alta por proyecto, por trimestre, por tipo y la evolucion semanal), con los filtros de la izquierda (tipo de proyecto,
 * proyecto y estado). Lo que agrega Obras a cada comunicacion sale de lo que ya sabe el visor: el contrato (ECC = Contratista Principal, PSC =
 * Supervisor NEC), quien debe responder («Organización»: ANIN si va a ANIN; si no, la del contrato), el nivel de prioridad (por el tipo de
 * comunicacion: los contractuales con plazo son «Alta»), el trimestre (por la fecha del correo), los dias vencidos (a la fecha del reporte) y
 * el tipo de proyecto (por su nombre, o el que elija el administrador; v1.455: «ya no existen las unidades funcionales, ahora solo es salud,
 * soluciones integrales, etc.»). Un clic en un grafico o en un filtro filtra todo, y cada
 * grafico se agranda. El Excel sale en el formato de Obras (hoja «Reporte» con sus 28 columnas, las tablas del tablero y la evolucion semanal).
 */
const GP_DASH_UF = ['Salud', 'Educación', 'Soluciones Integrales', 'Proyectos Lineales'];   // (el tipo de proyecto; v1.455: ya no son unidades funcionales)
const GP_DASH_SIN_UF = '(sin asignar)';
const GP_DASH_ORG = ['ANIN', 'CONTRATISTA PRINCIPAL', 'SUPERVISOR NEC'];
const GP_DASH_PRIO = ['Alta', 'Normal'];
const GP_DASH_EST = ['Vencido', 'Pendiente', 'Respondido', 'Cerrado', 'N/A', '(sin estado)'];
const GP_DASH_DIM = { uf: 'tipo de proyecto', pr: 'proyecto', es: 'estado', or: 'organización', pi: 'prioridad', ct: 'contrato', ti: 'tipo', tr: 'trimestre' };
const GP_DASH_COLOR = { Vencido: '#c00000', Pendiente: '#ed7d31', Respondido: '#2e9e4f', Cerrado: '#3b7dd8', 'N/A': '#8a97a3', '(sin estado)': '#b9c3cc', Alta: '#c00000', Normal: '#ed7d31',
  ANIN: '#2e75b6', 'CONTRATISTA PRINCIPAL': '#c00000', 'SUPERVISOR NEC': '#ed7d31', 'Contratista Principal': '#c00000', 'Supervisor NEC': '#ed7d31' };
const GP_DASH_TRIM_COLOR = ['#a9cfe6', '#79b4dc', '#4f97cf', '#2f7cc0', '#2063a8', '#1a5296'];   // (de lo mas antiguo, claro, a lo mas reciente, oscuro)
// el nivel de prioridad de un tipo de comunicacion (sin tildes, en minusculas): los contractuales que corren un plazo son «Alta»
const GP_DASH_ALTA = /pago|payment|eventos? compensables?|compensation event|\bnce\b|cotizacion|quotation|\bquote\b|instruccion|instruction|controversia|dispute|certificado|certification|alerta temprana|early warning|decision|solicitud de cambio|change forecast|cambio de pronostico|impacto|acuerdo|aprobacion|\brfi\b|notificacion del supervisor de calidad|evaluacion de gerente del proyecto/;
const GP_DASH_NORMAL = /^(\([a-z]+\) )?respuesta a notificacion de alerta temprana/;
const GP_MES_LARGO = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Setiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const GP_DASH_REP_COLS = ['Ítem', 'ECC', 'Contrato', 'Sector', 'Tipo de proyecto', 'Paquete', 'Proyecto', 'Nombre', 'Contrato PSC', 'Contrato ECC', 'Tipo de Comunicación', 'No de Correo', 'Asunto',
  'Fecha y Hora', 'Vencimiento', 'De', 'De Organización', 'Destinatario', 'Para Organización', 'Estado', 'Organización', 'Fecha nombre', '# Fecha', 'Nivel de Prioridad', 'Trimestre', 'Días vencidos', 'Año', 'Mes'];

/** El nivel de prioridad de un tipo de comunicacion: el que eligio el administrador o el de la regla. Pura. */
function gpDashPrioridad(tipo, cfg) {
  const n = gpNorm(tipo), o = n && cfg && cfg.prioridad ? cfg.prioridad[n] : '';
  if (o === 'Alta' || o === 'Normal') return o;
  return !n || GP_DASH_NORMAL.test(n) ? 'Normal' : GP_DASH_ALTA.test(n) ? 'Alta' : 'Normal';
}
/** El tipo de proyecto por su nombre: Salud, Educacion, Proyectos Lineales o Soluciones Integrales (si no se sabe, sin asignar). Pura. */
function gpDashUFAuto(nombre) {
  const x = ' ' + gpNorm(String(nombre || '').replace(/[_-]+/g, ' ')) + ' ';
  if (/carreter|camino|\bvial\b|puente|\bcanal\b|autopista|tunel|ferrovi|lineal/.test(x)) return 'Proyectos Lineales';
  let cat = ''; try { if (typeof portadaCategoria === 'function') cat = portadaCategoria(nombre); } catch (e) { cat = ''; }   // (la tipologia de la portada del visor)
  if (cat === 'salud' || /hospital|salud|clinic|\biren\b|posta|materno/.test(x)) return 'Salud';
  if (/colegio|escuela|educa|institucion educativa|universidad/.test(x)) return 'Educación';
  if (cat === 'hidrico' || /\brios?\b|quebrad|drenaj|defensa|pluvial|inundac/.test(x)) return 'Soluciones Integrales';
  return GP_DASH_SIN_UF;
}
/** El tipo de un proyecto: el que eligio el administrador o el de su nombre. Pura. */
function gpDashUF(pid, nombre, D) { const p = D && D.proys && D.proys[pid]; return (p && GP_DASH_UF.includes(p.uf) && p.uf) || gpDashUFAuto(nombre || pid); }   // (v1.455: uno que ya no existe vuelve al de su nombre)
/** Quien debe responder, como lo cuenta Obras: ANIN si va a ANIN; si no, el del contrato (ECC: el contratista; PSC: la supervision). Pura. */
function gpDashOrg(paraOrg, cto) {
  if (/autoridad nacional de infraestructura|reconstruccion con cambios|(^|; )anin($|;)/.test(gpNorm(paraOrg))) return 'ANIN';
  return cto === 'PSC' ? 'SUPERVISOR NEC' : 'CONTRATISTA PRINCIPAL';
}
/** El trimestre de una fecha como lo escribe Obras («Cuarto Trimestre - 2026»; los años anteriores al del reporte, «Año 2025»), con su orden. Pura. */
function gpDashTrim(fecha, anio) {
  const f = String(fecha || ''); if (!/^\d{4}-\d{2}/.test(f)) return { t: '(sin fecha)', o: 0 };
  const y = +f.slice(0, 4), q = Math.ceil(+f.slice(5, 7) / 3);
  if (anio && y < anio) return { t: 'Año ' + y, o: y * 10 };
  return { t: ['Primer', 'Segundo', 'Tercer', 'Cuarto'][q - 1] + ' Trimestre - ' + y, o: y * 10 + q };
}
/** «del 29 de julio al 4 de agosto» (la semana de un reporte, desde el dia siguiente al anterior). Pura. */
function gpDashSemanaTxt(antes, fecha) {
  const d = (f) => ({ d: +f.slice(8, 10), m: GP_MES_LARGO[+f.slice(5, 7) - 1].toLowerCase(), y: f.slice(0, 4) });
  if (!/^\d{4}-\d{2}-\d{2}/.test(String(fecha || ''))) return '';
  const b = d(fecha);
  if (!/^\d{4}-\d{2}-\d{2}/.test(String(antes || ''))) return 'al ' + b.d + ' de ' + b.m;
  const a = d(gpSuma(antes, 1));
  return a.y !== b.y ? 'del ' + a.d + ' de ' + a.m + ' de ' + a.y + ' al ' + b.d + ' de ' + b.m + ' de ' + b.y : a.m !== b.m ? 'del ' + a.d + ' de ' + a.m + ' al ' + b.d + ' de ' + b.m : 'del ' + a.d + ' al ' + b.d + ' de ' + b.m;
}
/** El titulo corto de un proyecto (el de la portada del visor). */
function gpDashNombre(n) { try { if (typeof portadaNombre === 'function') return portadaNombre(n).titulo || n; } catch (e) { /* el nombre tal cual */ } return n; }
/**
 * Lo que se ve en el Dashboard DEO. S = { f: { dim: [valores] }, col: '' (el ultimo reporte) | clave de un reporte | 'todo' (el registro de
 * hoy) }; pidFijo = el proyecto (dentro de «Aconex»). Las comunicaciones son las del reporte del document control elegido, con el estado que
 * decia (el proyecto que nunca tuvo reporte no entra: con «todo», el registro completo con su estado de hoy). Pura (con C).
 */
function gpDashDatos(C, S, pidFijo) {
  const solo = S && S.solo;   // (v1.458: solo lo que deja pasar quien lo pide: las abiertas del registro con sus filtros)
  const nom = {}; for (const p of C.lista || []) nom[p.pid] = p.nombre;
  if (!C._dash) {   // (el registro con su reloj y su fila del document control: una vez por calculo)
    const X = gpDcContexto(C.D.registro, C.D.proys), por = new Map();
    const todas = C.D.registro.map(r => { const k = gpReloj(r, C.D.cfg, C.D.proys[r.pid], C.hoy), z = { r, k, dc: gpFilaDC(r, k, X, nom[r.pid] || r.pid, C.hoy) }; por.set(r.pid + '|' + gpNorm(r.ref), z); return z; });
    C._dash = { todas, por, dims: new Map(), uf: {}, pe: gpDcPidsEcc(C.D.registro) };   // (v1.455: + los proyectos con contratista)
  }
  const B = C._dash, pf = pidFijo || '', EV = gpEvColumnas(C.D, pf), cols = EV.cols;
  const uf = (pid) => B.uf[pid] || (B.uf[pid] = gpDashUF(pid, nom[pid] || pid, C.D));
  // lo que no cambia de un reporte a otro (el proyecto, su tipo, el contrato, quien responde, la prioridad, el tipo y las fechas)
  const fijo = (key, z, it) => {
    const ck = key + '\u0001' + ((it && it.c) || '') + '\u0001' + (z ? '' : (it && it.t) || '');
    let d = B.dims.get(ck); if (d) return d;
    const c0 = (it && it.c) || '', pid = z ? z.r.pid : it.pid, cto = (c0 === 'AMBOS' ? 'ECC' : c0) || (z && z.k.contrato) || '', ti = String((z && z.dc[2]) || (it && it.t) || '(sin tipo)');
    // (v1.455: el PSC es el de la supervision en un proyecto con contratista; en uno que solo tiene PSC, el consultor es el contrato principal)
    const sup = cto === 'PSC' && B.pe.has(pid);
    d = { key, pid, pnom: nom[pid] || pid, pr: gpDashNombre(nom[pid] || pid), uf: uf(pid), cto, ct: sup ? 'Supervisor NEC' : 'Contratista Principal', or: gpDashOrg(z ? z.dc[10] : '', sup ? 'PSC' : 'ECC'),
      pi: gpDashPrioridad(ti, C.D.cfg), ti, fecha: z ? String(z.dc[5] || '') : '', vence: z ? String(z.dc[6] || '') : '', z };
    B.dims.set(ck, d); return d;
  };
  const sel = S.col === 'todo' || !cols.length ? null : (cols.find(c => c.key === S.col) || cols[cols.length - 1]);
  const ref = sel ? sel.fecha : C.hoy, anio = +String(ref).slice(0, 4) || 0, trims = new Map();
  const tr = (f) => { let t = trims.get(f); if (!t) { t = gpDashTrim(f, anio); trims.set(f, t); } return t; };
  // el estado que decia el reporte; si no lo trae (p. ej. «#¡VALOR!» en el Excel), el de su vencimiento a la fecha del reporte (o lo respondido o cerrado)
  const estAl = (z, fecha) => { if (!z) return '(sin estado)'; const e = z.dc[11], v = String(z.dc[6] || ''); if (e === 'Respondido' || e === 'Cerrado' || e === 'N/A' || !v || !fecha) return e || '(sin estado)'; return v < fecha ? 'Vencido' : 'Pendiente'; };
  const filaDe = (key, z, it, fecha) => { const d = fijo(key, z, it), t = tr(d.fecha); return Object.assign({}, d, { es: (it && it.e) || (it ? estAl(z, fecha) : (z && z.dc[11]) || '(sin estado)'), tr: t.t, trO: t.o, dias: d.vence && fecha ? gpDias(d.vence, fecha) : null }); };
  const deCol = (col, cada) => { for (const [key, it] of col.items) if ((!pf || it.pid === pf) && (!solo || solo(key, it))) cada(key, B.por.get(key), it); };   // (v1.458: + solo)
  const base = [];
  if (sel) deCol(sel, (key, z, it) => base.push(filaDe(key, z, it, sel.fecha)));
  else for (const z of B.todas) if (!pf || z.r.pid === pf) base.push(filaDe(z.r.pid + '|' + gpNorm(z.r.ref), z, null, C.hoy));
  const F = (S && S.f) || {}, dims = Object.keys(GP_DASH_DIM).filter(d => F[d] && F[d].length);
  const pasa = (r, sin) => dims.every(d => sin.includes(d) || F[d].includes(r[d]));
  const salvo = (...sin) => base.filter(r => pasa(r, sin));
  // la evolucion: lo mismo (todos los filtros) en cada reporte
  const serie = cols.map(c => { let n = 0; deCol(c, (key, z, it) => { const d = fijo(key, z, it), t = tr(d.fecha), r = { es: it.e || estAl(z, c.fecha), tr: t.t }; if (dims.every(k => F[k].includes(k in r ? r[k] : d[k]))) n++; }); return n; });
  const conRep = new Set(), enReg = new Set();
  for (const c of cols) for (const it of c.items.values()) conRep.add(it.pid);
  for (const z of B.todas) if (!pf || z.r.pid === pf) enReg.add(z.r.pid);
  return { EV, cols, sel, selIdx: sel ? cols.indexOf(sel) : -1, ref, base, vis: salvo(), salvo, serie, totEs: base.filter(r => !(F.es && F.es.length) || F.es.includes(r.es)).length,
    sinRep: [...enReg].filter(p => !conRep.has(p)).map(p => gpDashNombre(nom[p] || p)), uno: !!pf || new Set(base.map(r => r.pid)).size <= 1, F };
}
/** Las tablas de los diez graficos (las mismas para la pantalla y para el Excel). Pura. */
function gpDashGraficos(V) {
  const F = V.F || {}, soloV = (F.es || []).length === 1 && F.es[0] === 'Vencido', ve = soloV ? ' VENCIDAS' : '', vo = soloV ? 'VENCIDOS' : 'COMUNICACIONES';
  const cuenta = (rows, fr, fs) => { const m = new Map(); for (const r of rows) { const k = fr(r), s = fs ? fs(r) : 'n'; if (!m.has(k)) m.set(k, {}); const o = m.get(k); o[s] = (o[s] || 0) + 1; } return m; };
  const orden = (lista) => (a, b) => { const i = lista.indexOf(a.k), j = lista.indexOf(b.k); return (i < 0 ? 99 : i) - (j < 0 ? 99 : j) || String(a.k).localeCompare(String(b.k), 'es'); };
  const filas = (m, ord) => { const a = [...m.entries()].map(([k, n]) => ({ k, n, t: Object.values(n).reduce((x, y) => x + y, 0) })); return a.sort(ord || ((x, y) => y.t - x.t || String(x.k).localeCompare(String(y.k), 'es'))); };
  const series = (m, lista) => { const s = new Set(); for (const o of m.values()) for (const k of Object.keys(o)) s.add(k); return lista.filter(x => s.has(x)).concat([...s].filter(x => !lista.includes(x)).sort()); };
  const G = [], d2 = V.uno ? 'ct' : 'pr', d7 = V.uno ? 'ti' : 'pr', d8 = V.uno ? 'ct' : 'pr';
  const m1 = cuenta(V.salvo('es'), r => r.es);
  G.push({ n: 1, tipo: 'pizza', dim: 'es', tit: '1. ESTADO GENERAL DE COMUNICACIONES', filas: filas(m1, orden(GP_DASH_EST)), series: ['n'] });   // (v1.456: la torta de Obras)
  G.push({ n: 2, tipo: 'barras', dim: d2, tit: '2. COMUNICACIONES' + ve + ' POR ' + (V.uno ? 'CONTRATO' : 'PROYECTO'), filas: filas(cuenta(V.salvo(d2), r => r[d2])), series: ['n'] });
  const m3 = cuenta(V.salvo('uf'), r => r.uf, r => r.es);
  G.push({ n: 3, tipo: 'barras', dim: 'uf', dimS: 'es', tit: '3. ' + vo + ' POR TIPO DE PROYECTO', filas: filas(m3), series: series(m3, GP_DASH_EST) });
  const m4 = cuenta(V.salvo('or', 'pi'), r => r.or, r => r.pi);
  G.push({ n: 4, tipo: 'barras', dim: 'or', dimS: 'pi', tit: '4. TOTAL DE ' + vo + ' POR PRIORIDAD Y CONTRATO', filas: filas(m4, orden(GP_DASH_ORG)), series: series(m4, GP_DASH_PRIO), siempreLey: true });
  const m5 = cuenta(V.salvo('or'), r => r.or, r => r.es);
  G.push({ n: 5, tipo: 'columnas', dim: 'or', dimS: 'es', tit: '5. COMUNICACIONES' + ve + ' POR ORGANIZACIÓN', filas: filas(m5, orden(GP_DASH_ORG)), series: series(m5, GP_DASH_EST) });
  G.push({ n: 6, tipo: 'dona', dim: 'pi', tit: '6. COMUNICACIONES POR NIVEL DE PRIORIDAD', filas: filas(cuenta(V.salvo('pi'), r => r.pi), orden(GP_DASH_PRIO)), series: ['n'] });
  G.push({ n: 7, tipo: 'barras', dim: d7, par: 'pi:Alta', tit: '7. ' + (V.uno ? 'TIPOS' : 'PROYECTOS') + ' CON ' + (soloV ? 'VENCIMIENTOS' : 'COMUNICACIONES') + ' DE PRIORIDAD ALTA',
    filas: filas(cuenta(V.salvo(d7, 'pi').filter(r => r.pi === 'Alta'), r => r[d7])), series: ['n'] });
  const z8 = V.salvo(d8, 'tr'), oTr = {}; for (const r of z8) oTr[r.tr] = r.trO;
  const m8 = cuenta(z8, r => r[d8], r => r.tr);
  G.push({ n: 8, tipo: 'barras', dim: d8, dimS: 'tr', tit: '8. EVOLUCIÓN POR TRIMESTRE', filas: filas(m8), series: Object.keys(oTr).sort((a, b) => oTr[a] - oTr[b]), trim: true, siempreLey: true });
  G.push({ n: 9, tipo: 'barras', dim: 'ti', tit: '9. TIPO DE COMUNICACIONES' + ve, filas: filas(cuenta(V.salvo('ti'), r => r.ti)), series: ['n'], lab: 270, W: 560 });
  G.push({ n: 10, tipo: 'linea', dim: 'rep', tit: '10. EVOLUCIÓN ' + (V.EV.modo === 'semana' ? 'SEMANAL' : 'POR REPORTE') + ' DE COMUNICACIONES' + ve,
    filas: V.cols.map((c, i) => ({ k: c.key, fecha: c.fecha, titulo: c.titulo, n: { n: V.serie[i] }, t: V.serie[i] })), series: ['n'] });
  return G;
}
/** El color de una serie de un grafico del tablero (los trimestres, de claro a oscuro). */
function gpDashColor(g, s, i) {
  if (g.trim) { const n = g.series.length, p = GP_DASH_TRIM_COLOR; return p[Math.min(p.length - 1, Math.round(n <= 1 ? p.length - 2 : (p.length - 1) * i / (n - 1)))]; }
  return GP_DASH_COLOR[s] || '#c00000';
}
/** El eje de un grafico de conteos: el tope y los pasos enteros «redondos» (1, 2, 5, 10, 20, 50...). Pura. */
function gpDashEje(max) {
  const crudo = Math.max(1, max) / 5, pot = Math.pow(10, Math.floor(Math.log10(crudo))), n = crudo / pot, paso = Math.max(1, (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * pot), tope = Math.max(paso, Math.ceil(Math.max(1, max) / paso) * paso);
  const marcas = []; for (let v = 0; v <= tope + 1e-9; v += paso) marcas.push(v);
  return { tope, paso, marcas };
}
/** El color del numero dentro de un tramo: oscuro sobre los claros, blanco sobre los oscuros. Pura. */
function gpDashTxt(hex) { const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(String(hex || '')); if (!m) return '#fff'; const [r, g, b] = m.slice(1).map(x => parseInt(x, 16) / 255); return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.55 ? '#1f2d3d' : '#fff'; }
/** Barras del tablero: horizontales o columnas, de una serie o apiladas; un clic en la fila, en un tramo o en la leyenda filtra. */
function gpDashBarras(g, F) {
  const pre = g.pre || 'gpd', caja = '<div class="caja gpDashC" data-caja="' + pre + '-c' + g.n + '">' + poCab(gpEsc(g.tit), pre + '-c' + g.n);   // (v1.458: g.pre, otro dueño)
  if (!g.filas.length) return caja + '<div class="vacio">Sin datos</div></div>';
  const SER = g.series, multi = !!g.dimS, sel = F[g.dim] && F[g.dim].length ? F[g.dim] : null, selS = g.dimS && F[g.dimS] && F[g.dimS].length ? F[g.dimS] : null;
  const col = (s, i) => (multi ? gpDashColor(g, s, i) : '#c00000');
  const ley = multi && (SER.length > 1 || g.siempreLey) ? '<div class="gpEvoLey">' + SER.map((s, i) => '<span data-graf="' + pre + '-' + g.dimS + '" data-k="' + gpEsc(s) + '" class="' + (selS ? (selS.includes(s) ? 'on' : 'off') : '') + '" title="' +
    gpEsc('Clic: solo ' + s + ' (otro clic lo suelta)') + '"><i style="background:' + col(s, i) + '"></i>' + gpEsc(s) + '</span>').join('') + '</div>' : '';
  const at = (k, s) => ' data-graf="' + pre + '-' + g.dim + '" data-k="' + gpEsc(k) + '"' + (s != null ? ' data-i="' + gpEsc(g.dimS + ':' + s) + '"' : g.par ? ' data-i="' + gpEsc(g.par) + '"' : '') + ' style="cursor:pointer"';
  const max = Math.max(1, ...g.filas.map(f => f.t)), W = g.W || 340;
  let sv = '';
  if (g.tipo === 'columnas') {
    const H = 230, M = 28, base = H - 40, n = g.filas.length, paso = (W - M - 6) / n, bw = Math.min(58, paso * 0.58), alto = base - 20, E = gpDashEje(max);
    sv = '<svg class="barras" viewBox="0 0 ' + W + ' ' + H + '" style="max-width:' + W + 'px">';
    for (const v of E.marcas) { const y = base - alto * v / E.tope; sv += '<line x1="' + M + '" x2="' + (W - 4) + '" y1="' + y.toFixed(1) + '" y2="' + y.toFixed(1) + '" class="gl"/><text x="' + (M - 4) + '" y="' + (y + 3).toFixed(1) + '" text-anchor="end" class="gs" font-size="9">' + v + '</text>'; }
    g.filas.forEach((f, i) => {
      const cx = M + paso * i + paso / 2, on = !sel || sel.includes(f.k); let y = base;
      sv += '<g' + (on ? '' : ' opacity="0.35"') + '><rect x="' + (cx - paso / 2).toFixed(1) + '" y="4" width="' + paso.toFixed(1) + '" height="' + (H - 4) + '" fill="transparent"' + at(f.k) + '><title>' + gpEsc(f.k + ': ' + f.t) + '</title></rect>';
      SER.forEach((s, j) => {
        const v = f.n[s] || 0; if (!v) return; const h = Math.max(1.5, alto * v / E.tope), off = selS && !selS.includes(s); y -= h;
        sv += '<rect class="s" x="' + (cx - bw / 2).toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + h.toFixed(1) + '" fill="' + col(s, j) + '"' + (off ? ' opacity="0.3"' : '') + at(f.k, multi ? s : null) + '><title>' + gpEsc(f.k + (multi ? ' · ' + s : '') + ': ' + v) + '</title></rect>';
        if (multi && SER.length > 1 && h > 15) sv += '<text x="' + cx.toFixed(1) + '" y="' + (y + h / 2 + 4).toFixed(1) + '" text-anchor="middle" font-size="10" fill="' + gpDashTxt(col(s, j)) + '" pointer-events="none">' + v + '</text>';
      });
      sv += '<text x="' + cx.toFixed(1) + '" y="' + (y - 5).toFixed(1) + '" text-anchor="middle" class="gt" font-size="12" font-weight="700" pointer-events="none">' + f.t + '</text>';
      const l1 = [], l2 = []; for (const w of String(f.k).split(' ')) ((l1.concat(w).join(' ').length <= 14 && !l2.length) ? l1 : l2).push(w);
      sv += '<text x="' + cx.toFixed(1) + '" y="' + (base + 14) + '" text-anchor="middle" class="gt" font-size="10" pointer-events="none"' + (sel && sel.includes(f.k) ? ' font-weight="700"' : '') + '>' + gpEsc(l1.join(' ')) + '</text>' +
        (l2.length ? '<text x="' + cx.toFixed(1) + '" y="' + (base + 26) + '" text-anchor="middle" class="gt" font-size="10" pointer-events="none">' + gpEsc(l2.join(' ').slice(0, 18)) + '</text>' : '') + '</g>';
    });
    return caja + ley + sv + '</svg></div>';
  }
  const lab = g.lab || 138, fh = 25, top = 3, ancho = W - lab - 34, cab = Math.floor(lab / 5.7), H = top + g.filas.length * fh + 4;
  sv = '<svg class="barras" viewBox="0 0 ' + W + ' ' + H + '" style="max-width:' + W + 'px">';
  g.filas.forEach((f, i) => {
    const y = top + i * fh, on = !sel || sel.includes(f.k), t = String(f.k), corto = t.length > cab ? t.slice(0, cab - 1) + '…' : t;
    sv += '<g' + (on ? '' : ' opacity="0.35"') + '><g' + at(f.k) + '><title>' + gpEsc(t + ': ' + f.t) + '</title><rect x="0" y="' + y + '" width="' + W + '" height="' + fh + '" fill="transparent"/>' +
      '<text x="' + (lab - 6) + '" y="' + (y + 16) + '" text-anchor="end" class="gt" font-size="10.5"' + (sel && sel.includes(f.k) ? ' font-weight="700"' : '') + '>' + gpEsc(corto) + '</text></g>';
    let x = lab;
    SER.forEach((s, j) => {
      const v = f.n[s] || 0; if (!v) return; const w = Math.max(1.5, ancho * v / max), off = selS && !selS.includes(s);
      sv += '<rect class="s" x="' + x.toFixed(1) + '" y="' + (y + 4) + '" width="' + w.toFixed(1) + '" height="' + (fh - 8) + '" fill="' + col(s, j) + '"' + (off ? ' opacity="0.3"' : '') + at(f.k, multi ? s : null) + '><title>' + gpEsc(t + (multi ? ' · ' + s : '') + ': ' + v) + '</title></rect>';
      if (multi && SER.length > 1 && w > 20) sv += '<text x="' + (x + w / 2).toFixed(1) + '" y="' + (y + 16) + '" text-anchor="middle" font-size="10" fill="' + gpDashTxt(col(s, j)) + '" pointer-events="none">' + v + '</text>';
      x += w;
    });
    sv += '<text x="' + (x + 4).toFixed(1) + '" y="' + (y + 16) + '" class="gs" font-size="10.5" pointer-events="none">' + f.t + '</text></g>';
  });
  return caja + ley + sv + '</svg></div>';
}
/** La evolucion: el area y la linea con su numero en cada reporte; un clic en un reporte lo elige para todo el tablero. */
function gpDashLinea(g, selIdx) {
  const pre = g.pre || 'gpd', caja = '<div class="caja gpDashC" data-caja="' + pre + '-c' + g.n + '">' + poCab(gpEsc(g.tit), pre + '-c' + g.n);   // (v1.458: g.pre, otro dueño)
  if (!g.filas.length) return caja + '<div class="vacio">Sin reportes del document control guardados: impórtalos en el registro («Importar Excel de Aconex» o «Importar carpeta»).</div></div>';
  const W = 560, H = 230, M = 34, top = 26, base = H - 36, n = g.filas.length, vals = g.filas.map(f => f.t), E = gpDashEje(Math.max(...vals) * 1.08), paso = n > 1 ? (W - M - 30) / (n - 1) : 0;
  const X = (i) => (n === 1 ? (W + M) / 2 : M + 14 + paso * i), Y = (v) => base - (base - top) * v / E.tope, cada = Math.max(1, Math.ceil(n / 12)), banda = Math.min(56, n > 1 ? paso : 56);
  let sv = '<svg class="linea" viewBox="0 0 ' + W + ' ' + H + '" style="max-width:' + W + 'px"><defs><linearGradient id="gpDashArea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2e75b6" stop-opacity=".38"/><stop offset="1" stop-color="#2e75b6" stop-opacity=".04"/></linearGradient></defs>';
  for (const v of E.marcas) { const y = Y(v); sv += '<line x1="' + M + '" x2="' + (W - 6) + '" y1="' + y.toFixed(1) + '" y2="' + y.toFixed(1) + '" class="gl"/><text x="' + (M - 5) + '" y="' + (y + 3).toFixed(1) + '" text-anchor="end" class="gs" font-size="9">' + v + '</text>'; }
  const pts = vals.map((v, i) => X(i).toFixed(1) + ',' + Y(v).toFixed(1));
  if (selIdx >= 0 && selIdx < n) sv += '<rect x="' + (X(selIdx) - banda / 2).toFixed(1) + '" y="' + top + '" width="' + banda.toFixed(1) + '" height="' + (base - top) + '" fill="rgba(46,117,182,.12)" rx="4"/>';
  if (n > 1) sv += '<path d="M' + pts.join(' L') + ' L' + X(n - 1).toFixed(1) + ',' + base + ' L' + X(0).toFixed(1) + ',' + base + ' Z" fill="url(#gpDashArea)"/><polyline fill="none" stroke="#2e75b6" stroke-width="2.4" points="' + pts.join(' ') + '"/>';
  g.filas.forEach((f, i) => {
    const x = X(i), y = Y(f.t), on = i === selIdx, zona = n > 1 ? paso : W - M;
    sv += '<g data-graf="' + pre + '-rep" data-k="' + gpEsc(f.k) + '" style="cursor:pointer"><title>' + gpEsc((f.titulo || f.fecha) + ': ' + f.t + (g.pre ? ' (clic: todo con este reporte)' : ' (clic: el tablero con este reporte)')) + '</title><rect x="' + (x - zona / 2).toFixed(1) + '" y="' + top + '" width="' + zona.toFixed(1) + '" height="' + (base - top + 30) + '" fill="transparent"/>' +
      '<circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="' + (on ? 6 : 4) + '" fill="' + (on ? '#1f4e79' : '#2e75b6') + '" style="stroke:var(--caja);stroke-width:2"/>' +
      '<text x="' + x.toFixed(1) + '" y="' + (y - 10).toFixed(1) + '" text-anchor="middle" class="gt" font-size="11"' + (on ? ' font-weight="700"' : '') + '>' + f.t + '</text>' +
      (i % cada === 0 || i === n - 1 ? '<text x="' + x.toFixed(1) + '" y="' + (base + 16) + '" text-anchor="middle" class="gs" font-size="10"' + (on ? ' font-weight="700"' : '') + '>' + gpEsc(String(f.fecha || '').slice(8, 10) + '/' + String(f.fecha || '').slice(5, 7)) + '</text>' : '') + '</g>';
  });
  return caja + sv + '</svg></div>';
}
/** La pestaña «Dashboard DEO». */
function gpPestDash(C) {
  const S = GP.dash, pf = GP.dock ? GP.dock.pid : '', V = gpDashDatos(C, S, pf), G = gpDashGraficos(V), F = V.F;
  const soloV = (F.es || []).length === 1 && F.es[0] === 'Vencido', N = V.vis.length;
  const pct = V.totEs ? Math.round(1000 * N / V.totEs) / 10 : 0, ant = V.selIdx > 0 ? V.serie[V.selIdx - 1] : null;
  const repTxt = V.sel ? (V.EV.modo === 'semana' ? 'el último reporte de cada proyecto hasta el ' + gpFechaDC(V.sel.fecha) : 'el reporte del ' + gpFechaDC(V.sel.fecha)) : 'todo el registro, con su estado de hoy (' + gpFechaDC(C.hoy) + ')';
  const op = (v, t) => '<option value="' + gpEsc(v) + '"' + ((S.col || '') === v ? ' selected' : '') + '>' + gpEsc(t) + '</option>';
  const elige = V.cols.length ? '<select data-gpf="dashCol" title="El reporte del document control que muestra el tablero (también: clic en un punto de «Evolución»)">' + op('', 'Reporte: el último (' + gpFechaDC(V.cols[V.cols.length - 1].fecha) + ')') +
    V.cols.slice(0, -1).reverse().map(c => op(c.key, (V.EV.modo === 'semana' ? 'Hasta el ' : 'Reporte del ') + gpFechaDC(c.fecha))).join('') + op('todo', 'Todo el registro (estado de hoy)') + '</select>' : '';
  let h = '<div class="gpBar">' + elige + '<button data-gpa="dashQuita" title="Quita los filtros y vuelve a las vencidas">Quitar filtros</button>' +
    (GP.admin ? '<button data-gpa="dashCfg" title="El tipo de cada proyecto (Salud, Soluciones Integrales…) y el nivel de prioridad de cada tipo de comunicación (los que da el visor o los que elijas)">Tipo de proyecto y prioridad</button>' : '') +
    '<span style="margin-left:auto" class="gpHint">Exportar:</span><button data-gpa="dashExcel" title="En el formato de la Subdirección de Obras: la hoja «Reporte» (28 columnas), las tablas del tablero y la evolución semanal">Excel</button>' +
    '<button data-gpa="dashHtml" title="El tablero tal como se ve, en un archivo que se abre solo">HTML</button><button data-gpa="dashPdf" title="Se abre la ventana de imprimir: elige «Guardar como PDF»">PDF</button></div>';
  const otros = ['or', 'pi', 'ct', 'ti', 'tr'].filter(d => F[d] && F[d].length);
  if (otros.length) h += '<div class="gpBar"><span class="gpChip">Filtro: ' + gpEsc(otros.map(d => GP_DASH_DIM[d] + ' ' + F[d].join(', ')).join(' · ')) + ' <button data-gpa="dashQuita">Quitar</button></span></div>';
  // los filtros de la izquierda (como los de Obras): tipo de proyecto, proyecto (en el portafolio) y estado; varios a la vez
  const seg = (dim, tit, lista) => {
    const m = {}; for (const r of V.salvo(dim)) m[r[dim]] = (m[r[dim]] || 0) + 1;
    const ks = Object.keys(m).concat((F[dim] || []).filter(k => !(k in m))), on = F[dim] && F[dim].length ? F[dim] : null;
    ks.sort((a, b) => (lista ? (lista.indexOf(a) < 0 ? 99 : lista.indexOf(a)) - (lista.indexOf(b) < 0 ? 99 : lista.indexOf(b)) : 0) || (m[b] || 0) - (m[a] || 0) || a.localeCompare(b, 'es'));
    return '<div class="gpSeg"><h4><span>' + gpEsc(tit) + '</span>' + (on ? '<button class="gpSegX" data-graf="gpd-' + dim + '" data-k="" title="Quitar este filtro">×</button>' : '') + '</h4>' +
      (ks.length ? ks.map(k => '<button class="gpSegB' + (on ? (on.includes(k) ? ' on' : ' off') : '') + '" data-graf="gpd-' + dim + '" data-k="' + gpEsc(k) + '" title="' + gpEsc(k + ': ' + (m[k] || 0) + ' (clic: elige; varios a la vez)') + '"><span>' + gpEsc(k) + '</span><b>' + (m[k] || 0) + '</b></button>').join('') : '<div class="gpHint">Sin datos</div>') + '</div>';
  };
  const segs = seg('uf', 'Tipo de proyecto', GP_DASH_UF.concat([GP_DASH_SIN_UF])) + (pf ? '' : seg('pr', 'Proyecto', null)) + seg('es', 'Estado', GP_DASH_EST);
  const tit = soloV ? 'TOTAL DE VENCIDOS' : (F.es || []).length ? 'TOTAL: ' + F.es.join(', ').toUpperCase() : 'TOTAL DE COMUNICACIONES';
  const cab = '<div class="gpDashCab"><div class="gpDashKpi"><div class="t">' + gpEsc(tit) + '</div><b>' + N + '</b><div class="p">' + String(pct).replace('.', ',') + '% DEL TOTAL</div>' +
    (ant != null ? '<div class="gpHint">' + (N === ant ? 'igual que en el reporte anterior' : (N < ant ? '<span class="gpBien">▼ ' + (ant - N) + '</span>' : '<span class="gpMal">▲ ' + (N - ant) + '</span>') + ' frente al reporte anterior (' + ant + ')') + '</div>' : '') + '</div>' +
    '<div class="gpDashTit"><h2>DASHBOARD DEL ESTADO DE COMUNICACIONES - ACONEX</h2><div class="gpHint">' + gpEsc('Del document control: ' + repTxt + '. ' + (V.sel ? 'Última actualización: ' + gpFechaDC(V.sel.fecha) + '.' : '')) +
    (V.sinRep.length && V.sel ? ' <span title="' + gpEsc(V.sinRep.join(', ')) + '">' + V.sinRep.length + ' proyecto(s) sin reportes del document control no entran (elige «Todo el registro» para verlos).</span>' : '') +
    ' Un clic en un gráfico o en un filtro de la izquierda filtra todo (otro clic lo suelta); cada gráfico se agranda (⤢).' + '</div></div></div>';
  const graf = (g) => g.tipo === 'dona' ? poDona(Object.fromEntries(g.filas.map(f => [f.k, f.t])), gpEsc(g.tit), (k) => GP_DASH_COLOR[k], { id: 'gpd-' + g.dim, caja: 'gpd-c' + g.n, sel: F[g.dim] && F[g.dim].length ? F[g.dim] : null })
    : g.tipo === 'pizza' ? gpDashPizza(g, F) : g.tipo === 'linea' ? gpDashLinea(g, V.selIdx) : gpDashBarras(g, F);
  h += '<div class="gpDash"><div class="gpDashSeg">' + segs + '</div><div class="gpDashMain">' + cab + '<div class="gpDashG">' + G.slice(0, 8).map(graf).join('') + '</div><div class="gpDashG gpDashG2">' + G.slice(8).map(graf).join('') + '</div></div></div>';
  return h;
}
/** v1.456: el grafico 1 como el de Obras: una torta con las partes menores separadas (como una rebanada de pizza), con su sombra, la etiqueta
 * «Estado; n; %» en cada parte y la leyenda a la derecha. Empieza a las 12 y va en el sentido del reloj, en el orden de los estados.
 * Un clic en una parte, en su etiqueta o en la leyenda filtra todo (otro clic lo suelta); se agranda (⤢) como los demas. */
function gpDashPizza(g, F) {
  const pre = g.pre || 'gpd', cj = pre + '-c' + g.n, id = pre + '-' + g.dim, caja = '<div class="caja gpDashC" data-caja="' + cj + '">' + poCab(gpEsc(g.tit), cj);
  const ent = g.filas.filter(f => f.t > 0);
  if (!ent.length) return caja + '<div class="vacio">Sin datos</div></div>';
  const sel = F[g.dim] && F[g.dim].length ? F[g.dim] : null, tot = ent.reduce((a, f) => a + f.t, 0), mayor = ent.reduce((m, f) => f.t > m.t ? f : m, ent[0]);
  const W = 330, H = 196, cx = 122, cy = 98, R = 68, SEP = 8, pct = (v) => Math.round(v * 100 / tot);   // (margen a la izquierda: las partes chicas caen arriba a la izquierda)
  const clic = (k) => ' data-graf="' + id + '" data-k="' + gpEsc(k) + '" style="cursor:pointer"', apag = (k) => sel && !sel.includes(k);
  const P = (x, y, a, r) => (x + r * Math.cos(a)).toFixed(2) + ' ' + (y + r * Math.sin(a)).toFixed(2);
  const cajas = [], sinEtiq = new Set();   // (las etiquetas de afuera no se pisan: la que no cabe, su numero va en la leyenda)
  let a0 = -Math.PI / 2, tortas = '', etiq = '';
  ent.forEach((f) => {
    const sw = 2 * Math.PI * f.t / tot, a1 = a0 + sw, am = a0 + sw / 2, col = GP_DASH_COLOR[f.k] || '#8a97a3', uno = ent.length === 1;
    const d = uno ? R : (f === mayor ? 0 : SEP), x = cx + d * Math.cos(am), y = cy + d * Math.sin(am);   // (las menores, separadas)
    const tt = '<title>' + gpEsc(f.k + ': ' + f.t + ' (' + pct(f.t) + '%)') + '</title>';
    tortas += '<path class="s" d="' + (uno ? 'M ' + P(cx, cy, 0, R) + ' A ' + R + ' ' + R + ' 0 1 1 ' + P(cx, cy, Math.PI, R) + ' A ' + R + ' ' + R + ' 0 1 1 ' + P(cx, cy, 0, R) + ' Z'
      : 'M ' + x.toFixed(2) + ' ' + y.toFixed(2) + ' L ' + P(x, y, a0, R) + ' A ' + R + ' ' + R + ' 0 ' + (sw > Math.PI ? 1 : 0) + ' 1 ' + P(x, y, a1, R) + ' Z') + '" fill="' + col + '"' +
      (apag(f.k) ? ' opacity="0.25"' : '') + clic(f.k) + '>' + tt + '</path>';
    // la etiqueta «Estado; n; %»: dentro de la parte (en blanco, como en Obras) si cabe; si no, afuera
    const l1 = f.k + ';', l2 = f.t + '; ' + pct(f.t) + '%', w = 5.7 * Math.max(l1.length, l2.length), ri = R * (sw > Math.PI ? 0.55 : 0.66);
    const dentro = uno || sw > Math.PI || ri * sw >= 0.6 * w, rr = uno ? 0 : dentro ? ri : R + 14, lx = uno ? cx : x + rr * Math.cos(am), ly = uno ? cy : y + rr * Math.sin(am);
    const an = dentro ? 'middle' : Math.cos(am) < -0.25 ? 'end' : Math.cos(am) > 0.25 ? 'start' : 'middle';
    if (!dentro) {
      const x0 = an === 'end' ? lx - w : an === 'start' ? lx : lx - w / 2, b = { x0, x1: x0 + w, y0: ly - 12, y1: ly + 12 };
      if (b.x0 < 2 || b.x1 > 208 || b.y0 < 0 || b.y1 > H || cajas.some(c => b.x0 < c.x1 && c.x0 < b.x1 && b.y0 < c.y1 && c.y0 < b.y1)) { sinEtiq.add(f.k); a0 = a1; return; }
      cajas.push(b);
    }
    etiq += '<text x="' + lx.toFixed(1) + '" y="' + (ly - 2).toFixed(1) + '" text-anchor="' + an + '" font-size="9.5" font-weight="700"' + (dentro ? ' fill="#fff" stroke="rgba(0,0,0,.4)" stroke-width="2.2" stroke-linejoin="round" paint-order="stroke"' : ' class="gt"') +
      (apag(f.k) ? ' opacity="0.35"' : '') + clic(f.k) + '><tspan x="' + lx.toFixed(1) + '">' + gpEsc(l1) + '</tspan><tspan x="' + lx.toFixed(1) + '" dy="11">' + gpEsc(l2) + '</tspan>' + tt + '</text>';
    a0 = a1;
  });
  // la leyenda, a la derecha (la parte sin etiqueta lleva su numero debajo de su nombre)
  const n8 = ent.slice(0, 8), alto = (f) => sinEtiq.has(f.k) ? 27 : 16;
  let yl = cy - n8.reduce((a, f) => a + alto(f), 0) / 2 + 3;
  const ley = n8.map((f) => { const y = yl; yl += alto(f); return '<g' + clic(f.k) + (apag(f.k) ? ' opacity="0.35"' : '') + '><rect x="216" y="' + y + '" width="9" height="9" fill="' + (GP_DASH_COLOR[f.k] || '#8a97a3') +
    '"/><text x="230" y="' + (y + 8.5) + '" class="gt" font-size="10.5">' + gpEsc(f.k) + (sinEtiq.has(f.k) ? '<tspan x="230" dy="11.5" font-size="9.5">' + f.t + '; ' + pct(f.t) + '%</tspan>' : '') + '</text></g>'; }).join('');
  const fid = 'gpPzSom' + g.n;
  return caja + '<svg class="gpPizza" viewBox="0 0 ' + W + ' ' + H + '" style="max-width:' + W + 'px"><defs><filter id="' + fid + '" x="-25%" y="-25%" width="160%" height="160%"><feDropShadow dx="3" dy="4" stdDeviation="3" flood-color="#000" flood-opacity="0.35"/></filter></defs>' +
    '<g filter="url(#' + fid + ')">' + tortas + '</g>' + etiq + ley + '</svg></div>';
}
/** Un clic en el tablero: un valor de un filtro o de un grafico (varios a la vez), un tramo (los dos valores), o un reporte de la evolucion. */
function gpDashClic(dim, k, i, S0) {
  const S = S0 || GP.dash, F = S.f = S.f || {};   // (v1.458: S0, otro estado: el del registro)
  if (dim === 'rep') { S.col = S.col === k ? '' : k; return; }
  if (!GP_DASH_DIM[dim]) return;
  if (k == null || k === '') { delete F[dim]; return; }
  const par = i ? /^(\w+):([\s\S]*)$/.exec(i) : null;
  if (par && GP_DASH_DIM[par[1]] && par[1] !== dim) {
    const d2 = par[1], v2 = par[2], ya = (F[dim] || []).length === 1 && F[dim][0] === k && (F[d2] || []).length === 1 && F[d2][0] === v2;
    if (ya) { delete F[dim]; delete F[d2]; } else { F[dim] = [k]; F[d2] = [v2]; }
    return;
  }
  const l = (F[dim] || []).slice(), j = l.indexOf(k); if (j >= 0) l.splice(j, 1); else l.push(k);
  if (l.length) F[dim] = l; else delete F[dim];
}
/** Una fila de la hoja «Reporte» (las 28 columnas de Obras). r = una fila de gpDashDatos. Pura. */
function gpDashFilaRep(r, i) {
  const dc = r.z ? r.z.dc : ['', '', r.ti, String(r.key || '').split('|').slice(1).join('|'), '', '', '', '', '', '', '', r.es];
  const cn = String(dc[1] || dc[0] || ''), m = /^\s*(\d{1,3}\.\d{3})\s*(.*)$/.exec(cn), f = String(dc[5] || '');
  let cod = ''; try { if (typeof portadaNombre === 'function') cod = portadaNombre(r.pnom).codigo || ''; } catch (e) { cod = ''; }
  if (!cod) cod = (/(^|\D)(\d{6})(\D|$)/.exec(String(r.pnom || '')) || [])[2] || '';
  return [i + 1, m ? m[1] : '', r.ct, 'DEO', r.uf, r.pr, cod, m ? m[2] : cn, dc[0], dc[1], dc[2], dc[3], dc[4], f, dc[6], dc[7], dc[8], dc[9], dc[10], r.es, r.or, gpFechaDC(f), f, r.pi, r.tr,
    r.dias == null ? '' : r.dias, /^\d{4}/.test(f) ? +f.slice(0, 4) : '', /^\d{4}-\d{2}/.test(f) ? GP_MES_LARGO[+f.slice(5, 7) - 1] : ''];
}
/** El Excel del tablero en el formato de Obras: «Reporte» (28 columnas, fechas de verdad y filtro), «DASHBOARD DEO» (sus tablas) y «EVOLUCIÓN SEMANAL». Pura con XL. */
function gpLibroDash(XL, V, G, meta) {
  const M = meta || {}, wb = XL.utils.book_new(), serie = (f) => { const t = Date.parse(String(f || '').slice(0, 10) + 'T00:00:00Z'); return isFinite(t) ? t / 86400000 + 25569 : null; };
  const filas = V.vis.slice().sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)) || String(a.pr).localeCompare(String(b.pr), 'es'));
  const ws = XL.utils.aoa_to_sheet([GP_DASH_REP_COLS.slice()].concat(filas.map((r, i) => gpDashFilaRep(r, i).map(v => (v == null ? '' : v)))));
  filas.forEach((r, i) => { for (const c of [13, 14, 22]) { const a = XL.utils.encode_cell({ r: i + 1, c }), n = serie(ws[a] && ws[a].v); if (n == null) delete ws[a]; else ws[a] = { t: 'n', v: n, z: 'dd-mmm-yyyy' }; } });
  ws['!cols'] = [6, 9, 20, 7, 20, 26, 9, 34, 30, 30, 34, 20, 60, 13, 13, 24, 30, 24, 30, 11, 22, 13, 11, 10, 22, 9, 7, 11].map(w => ({ wch: w }));
  ws['!autofilter'] = { ref: 'A1:AB' + (filas.length + 1) };
  XL.utils.book_append_sheet(wb, ws, 'Reporte');
  const aoa = [['DASHBOARD DEL ESTADO DE COMUNICACIONES - ACONEX'], [M.reporte || ''], [M.filtros || 'Filtros: ninguno'], [], [M.kpi || 'TOTAL', V.vis.length], ['% del total', M.pct == null ? '' : M.pct / 100], []];
  for (const g of G) {
    if (g.tipo === 'linea') continue;
    const multi = g.series.length > 1 || g.dimS, ser = multi ? g.series : ['Cantidad'];
    aoa.push([g.tit]); aoa.push(['Etiquetas de fila'].concat(ser, multi ? ['Total general'] : []));
    for (const f of g.filas) aoa.push([f.k].concat(multi ? g.series.map(s => f.n[s] || '') : [f.t], multi ? [f.t] : []));
    aoa.push(['Total general'].concat(multi ? g.series.map(s => g.filas.reduce((x, f) => x + (f.n[s] || 0), 0)) : [g.filas.reduce((x, f) => x + f.t, 0)], multi ? [g.filas.reduce((x, f) => x + f.t, 0)] : []));
    aoa.push([]);
  }
  const wd = XL.utils.aoa_to_sheet(aoa); wd['!cols'] = [{ wch: 52 }, { wch: 14 }, { wch: 14 }, { wch: 14 }, { wch: 14 }, { wch: 14 }, { wch: 14 }];
  if (wd.B6 && typeof wd.B6.v === 'number') wd.B6.z = '0.0%';
  XL.utils.book_append_sheet(wb, wd, 'DASHBOARD DEO');
  const g10 = G.find(g => g.tipo === 'linea') || { filas: [] };
  const we = XL.utils.aoa_to_sheet([['Semana', 'Fecha del reporte', 'Total']].concat(g10.filas.map((f, i) => [gpDashSemanaTxt(i ? g10.filas[i - 1].fecha : '', f.fecha), f.fecha, f.t])));
  g10.filas.forEach((f, i) => { const a = 'B' + (i + 2), n = serie(f.fecha); if (n != null) we[a] = { t: 'n', v: n, z: 'dd-mmm-yyyy' }; });
  we['!cols'] = [{ wch: 40 }, { wch: 16 }, { wch: 10 }];
  XL.utils.book_append_sheet(wb, we, 'EVOLUCIÓN SEMANAL');
  return wb;
}
/** Lo que se exporta del tablero (el nombre del archivo y lo que dice arriba del Excel). */
function gpDashMeta(C, V) {
  const F = V.F, soloV = (F.es || []).length === 1 && F.es[0] === 'Vencido', fecha = V.sel ? V.sel.fecha : C.hoy, pf = GP.dock ? GP.dock.pid : '';
  const p = pf ? (C.lista.find(x => x.pid === pf) || {}) : null, corto = (t) => String(t).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w]+/g, '-').replace(/^-+|-+$/g, '').toUpperCase().slice(0, 40);
  const fil = Object.keys(GP_DASH_DIM).filter(d => F[d] && F[d].length).map(d => GP_DASH_DIM[d] + ': ' + F[d].join(', '));
  return { nombre: 'REPORTE_DEO_-_COMUNICACIONES' + (soloV ? '_VENCIDAS' : '') + (p ? '_' + corto(gpDashNombre(p.nombre || pf)) : '') + '_AL_' + fecha.slice(8, 10) + '.' + fecha.slice(5, 7) + '.' + fecha.slice(0, 4),
    reporte: 'Del document control: ' + (V.sel ? (V.EV.modo === 'semana' ? 'el último reporte de cada proyecto hasta el ' : 'el reporte del ') + gpFechaDC(V.sel.fecha) : 'todo el registro, con su estado del ' + gpFechaDC(C.hoy)) + (p ? ' · Proyecto: ' + (p.nombre || pf) : ''),
    filtros: 'Filtros: ' + (fil.join(' · ') || 'ninguno'), kpi: soloV ? 'TOTAL DE VENCIDOS' : 'TOTAL', pct: V.totEs ? Math.round(1000 * V.vis.length / V.totEs) / 10 : null };
}
async function gpExportaDash(C) {
  const V = gpDashDatos(C, GP.dash, GP.dock ? GP.dock.pid : '');
  if (!V.vis.length) { gpAvisoVentana('No hay comunicaciones con estos filtros.', true); return; }
  try { const XL = await poXlsx(), M = gpDashMeta(C, V); XL.writeFile(gpLibroDash(XL, V, gpDashGraficos(V), M), M.nombre + '.xlsx'); } catch (e) { gpAvisoVentana('No se pudo exportar: ' + e.message, true); }
}
/** El tablero tal como se ve, en una pagina que se abre sola (sin botones). */
function gpDashInstantanea(C) {
  const cu = $g('gpCuerpo'); if (!cu) return '';
  const c = cu.cloneNode(true), V = gpDashDatos(C, GP.dash, GP.dock ? GP.dock.pid : ''), M = gpDashMeta(C, V);
  c.querySelectorAll('button:not(.gpSegB), select, input, textarea, summary, [data-zoom], script').forEach(x => x.remove());
  c.querySelectorAll('.gpBar').forEach(x => { if (!x.textContent.trim() || /^\s*Exportar:\s*$/.test(x.textContent)) x.remove(); });
  const css = [...document.querySelectorAll('style')].map(x => x.textContent).join('\n'), tema = document.documentElement.getAttribute('data-tema') || '';
  return '<!doctype html><html lang="es"' + (tema ? ' data-tema="' + gpEsc(tema) + '"' : '') + '><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + gpEsc(M.nombre) + '</title><style>' + css +
    '\nbody{padding:18px}#gpVentana{position:static;display:block;width:auto;height:auto;box-shadow:none;border:0}#gpCuerpo{overflow:visible;height:auto}.gpSegB{pointer-events:none}</style></head><body>' +
    '<div class="sub" style="margin:0 0 10px">' + gpEsc(M.reporte + ' · ' + M.filtros + ' · Exportado del portal el ' + new Date().toLocaleString('es-PE')) + '</div><div id="gpVentana"><div id="gpCuerpo">' + c.innerHTML + '</div></div></body></html>';
}
/** El administrador: el tipo de cada proyecto y el nivel de prioridad de cada tipo de comunicacion (o los del visor). */
function gpDashCfgVentana(C) {
  if (!GP.admin) return;
  const V = gpDashDatos(C, { f: {}, col: 'todo' }, ''), pids = [...new Set(C.lista.map(p => p.pid).concat(V.base.map(r => r.pid)))];
  const nom = {}; for (const p of C.lista) nom[p.pid] = p.nombre;
  const nTi = {}; for (const r of V.base) nTi[r.ti] = (nTi[r.ti] || 0) + 1;
  const tipos = Object.keys(nTi).sort((a, b) => nTi[b] - nTi[a] || a.localeCompare(b, 'es')), PR = C.D.cfg.prioridad || {};
  const opUF = (pid) => { const p = C.D.proys[pid] || {}, a = gpDashUFAuto(nom[pid] || pid); return '<select data-gpdcu="' + gpEsc(pid) + '"><option value="">Del nombre: ' + gpEsc(a) + '</option>' + GP_DASH_UF.map(u => '<option' + (p.uf === u ? ' selected' : '') + '>' + gpEsc(u) + '</option>').join('') + '</select>'; };
  const opPr = (t) => { const n = gpNorm(t), a = gpDashPrioridad(t, null); return '<select data-gpdcp="' + gpEsc(n) + '"><option value="">Del visor: ' + a + '</option>' + GP_DASH_PRIO.map(x => '<option' + (PR[n] === x ? ' selected' : '') + '>' + x + '</option>').join('') + '</select>'; };
  const html = '<div class="gpHint">Lo que usan los gráficos del registro («Dashboard Aconex»). Lo que no cambies lo da el visor: el tipo de proyecto por su nombre y la prioridad por el tipo (los contractuales que corren un plazo son «Alta»: pagos, eventos compensables, cotizaciones, instrucciones, alertas tempranas, controversias, cambios, certificados, RFI, aprobaciones y acuerdos).</div>' +
    '<h3 class="sec">Tipo de cada proyecto</h3><table class="gpT">' + pids.map(pid => '<tr><td>' + gpEsc(gpDashNombre(nom[pid] || pid)) + '</td><td style="width:260px">' + opUF(pid) + '</td></tr>').join('') + '</table>' +
    '<h3 class="sec">Nivel de prioridad de cada tipo de comunicación (los del registro)</h3>' + (tipos.length ? '<table class="gpT">' + tipos.map(t => '<tr><td>' + gpEsc(t) + ' <span class="gpHint">(' + nTi[t] + ')</span></td><td style="width:200px">' + opPr(t) + '</td></tr>').join('') + '</table>' : '<div class="gpHint">Aún no hay comunicaciones en el registro.</div>');
  gpModal('Tipo de proyecto y prioridad', html, [{ t: 'Cancelar', fn: (m) => m.cierra() }, { t: 'Guardar', prim: true, fn: async (m) => {
    const cambios = [];
    m.el.querySelectorAll('[data-gpdcu]').forEach(s => { const pid = s.getAttribute('data-gpdcu'), prev = C.D.proys[pid] || {}; if ((prev.uf || '') === s.value) return;
      const item = Object.assign({ plazos: {}, plazosPsc: {} }, prev, { uf: s.value }); delete item.cuando; delete item.quien; cambios.push({ clase: 'p', id: pid, item }); });
    const pr = Object.assign({}, PR); let cambia = false;
    m.el.querySelectorAll('[data-gpdcp]').forEach(s => { const n = s.getAttribute('data-gpdcp'); if ((pr[n] || '') === s.value) return; cambia = true; if (s.value) pr[n] = s.value; else delete pr[n]; });
    if (cambia) cambios.push({ clase: 'cfg', id: 'general', item: Object.assign({}, C.D.cfg, { prioridad: pr }) });
    if (!cambios.length) { m.cierra(); return; }
    try { await gpGuarda(cambios); m.cierra(); gpPinta(); gpAvisoVentana('Guardado: el tablero ya usa lo que elegiste.'); } catch (x) { gpAvisoModal(m.el, x.message); }
  } }], { ancho: 'min(820px,94vw)', alto: 'min(680px,88vh)' });
}

/* ---- 4. Alertas propuestas ---- */
function gpPestAlertas(C) {
  // v1.460: con un proyecto, sus carpetas (las mismas listas del reporte): las alertas que dependen de lo cargado se recalculan con ellas
  const S = GP.alert, cs = S.pid ? gpAlCarpetas(S.pid) : null;
  let base = C.A;
  if (cs && cs.pred) { const Ap = gpAlertasCarpMemo(C, S.pid, cs); if (Ap) base = C.A.filter(a => a.pid !== S.pid).concat(Ap); }
  const l = base.filter(a => !S.pid || a.pid === S.pid);
  S.vista = l;   // (lo que se ve: sus botones actuan sobre estas)
  const nuevas = l.filter(a => a.estado === 'nueva'), reg = l.filter(a => a.estado === 'registrada'), desc = l.filter(a => a.estado === 'descartada');
  const tarjeta = (a) => '<div class="gpAl ' + a.nivel + '"><div class="t"><i class="gpDot" style="background:' + GP_COLOR[a.nivel] + '"></i>' + gpEsc(a.nombre) + ' — ' + gpEsc(a.titulo) +
    (cs && cs.pred ? (a.todo ? '<span class="gpAlTodo" title="' + gpEsc(/^nec:/.test(a.regla) ? 'Sale del registro contractual: es del proyecto, no de unas carpetas.' : 'Sale del plan de la Curva S, que es de todo el proyecto.') + '">todo el proyecto</span>' : '<span class="gpAlCarp" title="' + gpEsc('Calculada solo con: ' + a.carp) + '">carpetas elegidas</span>') : '') + '</div><div>' + gpEsc(a.texto) + '</div>' +
    (a.estado === 'registrada' ? '<div class="p">Registrada como alerta temprana por ' + gpEsc((a.guardada || {}).quien || '') + ' el ' + gpFechaCorta(new Date((a.guardada || {}).cuando || 0).toISOString()) + '.</div>' : '') +
    (a.estado === 'descartada' ? '<div class="p">Descartada por ' + gpEsc((a.guardada || {}).quien || '') + ' hasta el ' + gpFechaCorta((a.guardada || {}).hasta) + ': «' + gpEsc((a.guardada || {}).motivo || '') + '».</div>' : '') +
    '<div class="acc">' + (a.estado === 'nueva' ? (a.accion === 'alerta' ? '<button class="gpPrim" data-gpa="alReg|' + gpEsc(a.key) + '" title="Crea la alerta temprana en el registro contractual (luego se comunica por Aconex)">Registrar como alerta temprana</button>' : '') +
      (a.accion === 'registro' ? '<button data-gpa="regEdita|' + gpEsc(a.registro) + '">Ver en el registro</button>' : '') +
      '<button data-gpa="alAcuerdo|' + gpEsc(a.key) + '" title="Crea una acción en «Acuerdos y acciones»">Crear acción</button><button data-gpa="alDesc|' + gpEsc(a.key) + '">Descartar...</button>' :
      '<button data-gpa="alReabre|' + gpEsc(a.key) + '">Volver a proponer</button>') +
    // v1.460: las de incidencias (y la calidad de los entregables) llevan a «Detalle de incidencias» de Flujos Autodesk Forma, con esas incidencias
    (gpAlIncs(a).length && typeof poCambiaPestana === 'function' ? '<button data-gpa="alInc|' + gpEsc(a.key) + '" title="' + gpEsc('Abre «Detalle de incidencias» (Flujos Autodesk Forma) con ' + (gpAlIncs(a).length === 1 ? 'la incidencia' : 'las ' + gpAlIncs(a).length + ' incidencias') + ' de esta alerta') + '">Ver la evidencia</button>' :
    // v1.462: las de archivos (la calidad de los entregables, las revisiones de ANIN) llevan a «Estado de flujos de revisión», con esos archivos
    gpAlArchs(a).length && typeof poVeArchivos === 'function' ? '<button data-gpa="alArch|' + gpEsc(a.key) + '" title="' + gpEsc('Abre «Estado de flujos de revisión» (Flujos Autodesk Forma) con ' + (gpAlArchs(a).length === 1 ? 'el archivo' : 'los ' + gpAlArchs(a).length + ' archivos') + ' de esta alerta') + '">Ver la evidencia</button>' :
    '<button data-gpev="' + gpEsc(a.pid + '|' + ({ spi: 'plazo', rechazo: 'entregables', aninRev: 'anin', incVenc: 'incid', incAnt: 'incid', incAlto: 'incid', sinEntregas: 'actividad' }[a.regla] || (/^nec:/.test(a.regla) ? (a.ev || 'contractual') : 'plazo'))) + '">Ver la evidencia</button>') + '</div></div>';
  let h = '<div class="gpAviso">El visor propone; el equipo decide. Una alerta temprana (NEC4 cláusula 15) avisa de algo que podría subir el costo, atrasar la terminación o afectar el desempeño: al registrarla aquí queda en el registro contractual, y se comunica formalmente por Aconex. Descartar pide un motivo y vuelve a proponerse en 30 días si sigue igual.</div>' +
    '<div class="gpBar"><select data-gpf="alPid">' + gpProyOpciones(C, S.pid, 'Todos los proyectos') + '</select>' + gpAlCarpBarra(S.pid, cs) + '<span class="hint">' + nuevas.length + ' por revisar · ' + reg.length + ' registradas · ' + desc.length + ' descartadas</span></div>' +
    (cs && cs.pred ? '<div class="gpHint gpAlCarpNota">Con las carpetas elegidas (' + gpEsc(cs.etiqueta) + '): la calidad de los entregables, las incidencias, las revisiones de ANIN y las entregas se calculan solo con lo cargado en ellas. El avance y los hitos (del plan de la Curva S) y los plazos contractuales son de todo el proyecto.</div>' : '');
  h += nuevas.length ? nuevas.map(tarjeta).join('') : '<div class="gpHint">No hay alertas nuevas' + (S.pid ? ' en este proyecto' : '') + '.</div>';
  if (reg.length) h += '<details class="gpDet"><summary>Ya registradas (' + reg.length + ')</summary>' + reg.map(tarjeta).join('') + '</details>';
  if (desc.length) h += '<details class="gpDet"><summary>Descartadas (' + desc.length + ')</summary>' + desc.map(tarjeta).join('') + '</details>';
  h += '<div class="gpHint" style="margin-top:10px">Reglas: SPI(t) menor que 0.90; rechazo de 30 % o más; 5 o más revisiones de ANIN vencidas; más del ' + C.D.cfg.umbrales.incAntV + ' % de las incidencias del contratista con más de ' + C.D.cfg.umbrales.incDias + ' días abiertas (de 5 o más); incidencias de alto impacto (contractuales con cambio fuerte al diseño) con más de ' + C.D.cfg.umbrales.incDias + ' días; ' + C.D.cfg.umbrales.actA + ' días o más sin cargas; plazos contractuales de ANIN vencidos; un hito de la Curva S en los próximos 30 días al que, al ritmo actual, no se llegaría (menos del 90 % de lo que exige el plan).</div>';
  return h;
}

/* ---- v1.460: las carpetas en «Alertas propuestas» (las mismas listas en cascada del reporte del portal) ---- */
/** Un resumen corto de un texto (para la clave de una eleccion de carpetas). Pura. */
function gpHash(t) { let h = 5381; const s = String(t || ''); for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0; return h.toString(36); }
/** El proyecto abierto en el portal (su id; '' si ninguno). */
function gpPoSel() {
  if (typeof PO === 'undefined' || !PO.sel) return '';
  const p = (PO.proyectos || []).find(x => x.id === PO.sel || x.nombre === PO.sel);
  return p ? p.id : '';
}
/**
 * Donde vive la eleccion de carpetas de un proyecto: si es el proyecto abierto en el portal, con su reporte montado, es LA MISMA del
 * reporte (PO.carpMulti: lo que se elige aqui filtra tambien el reporte, sus graficos y «Detalle de incidencias», y al reves); si no,
 * la propia de las alertas (por proyecto).
 */
function gpAlCarpFuente(pid) {
  const comun = !!pid && gpPoSel() === pid && typeof PO_FORMA !== 'undefined' && PO_FORMA.pid === pid && PO_FORMA.estado === 'listo' && typeof poCarpMultiEstado === 'function';
  if (comun) return { S: PO.carpMulti || (PO.carpMulti = {}), comun: true };
  const M = GP.alert.carp || (GP.alert.carp = {});
  return { S: M[pid] || (M[pid] = {}), comun: false };
}
/**
 * Las listas de carpetas de unos archivos (nivel 1 a 10 en cascada, como el reporte: cada una con lo que dejan las de arriba; se
 * muestra hasta la primera sin eleccion) y lo elegido: { niveles: [{ campo, k, vals, sel }], pred, etiqueta, clave }. Pura.
 */
function gpCarpNiveles(filasTodas, S) {
  let base = filasTodas || []; const niveles = [];
  for (let k = 1; k <= 10; k++) {
    const campo = 'nivel' + k, sel = S[campo] instanceof Set ? S[campo] : new Set();
    const vals = [...new Set(base.map(x => x[campo]).filter(Boolean))].sort((a, b) => String(a).localeCompare(String(b), 'es'));
    if (!vals.length) break;
    niveles.push({ campo, k, vals, sel });
    if (!sel.size) break;
    base = base.filter(x => sel.has(x[campo]));
  }
  const act = Object.keys(S).filter(k => /^nivel\d+$/.test(k) && S[k] instanceof Set && S[k].size).sort((a, b) => +a.slice(5) - +b.slice(5));   // (el mismo filtro que el reporte: poCarpMultiEstado)
  if (!act.length) return { niveles, pred: null, etiqueta: '', clave: '' };
  return { niveles, pred: (x) => act.every(k => S[k].has(x[k])), etiqueta: act.map(k => [...S[k]].join(' + ')).join(' / '),
    clave: gpHash(act.map(k => k + '=' + [...S[k]].sort().join('\u0001')).join('\u0002')) };
}
/** Las carpetas de un proyecto con su analisis traido (null si aun no llega). */
function gpAlCarpetas(pid) {
  const pr = gpProyectosCargados().find(x => x.id === pid); if (!pr) return null;
  return gpCarpNiveles((pr.g.DF || {}).filas, gpAlCarpFuente(pid).S);
}
/** Las alertas del proyecto con sus carpetas, recordadas mientras no cambien los datos ni la eleccion. */
function gpAlertasCarpMemo(C, pid, cs) {
  const pr = gpProyectosCargados().find(x => x.id === pid); if (!pr) return null;
  const k = C.firma + '|' + pid + '|' + cs.clave, M = GP.alert.memo;
  if (M && M.k === k) return M.A;
  const A = gpAlertasCarpetas(C, pr, cs, GP.planes);
  GP.alert.memo = { k, A };
  return A;
}
/** La barra: una lista con casillas por nivel (las de arriba acotan las de abajo) y «Limpiar». Sin proyecto, el aviso. */
function gpAlCarpBarra(pid, cs) {
  if (!pid) return '<span class="gpAlSinProy">Elige un proyecto para ver sus alertas por carpetas.</span>';
  if (!cs || !cs.niveles.length) return '';
  const ab = GP.alert.cmAbierta || '';
  return '<span class="gpCMs">' + cs.niveles.map(n => '<details class="gpMes gpCM" data-niv="' + n.campo + '"' + (ab === n.campo ? ' open' : '') + '><summary data-gpa="alCarpAbre|' + n.campo + '">' +
    gpEsc((n.k === 1 ? 'Carpetas (nivel 1)' : 'Subcarpetas (nivel ' + n.k + ')') + ': ' + (n.sel.size ? n.sel.size + ' elegida' + (n.sel.size === 1 ? '' : 's') : 'todas')) + ' ▾</summary><div class="gpMesOp">' +
    '<div class="gpCMb"><button data-gpa="alCarpTodo|' + n.campo + '">Todas</button><button data-gpa="alCarpNada|' + n.campo + '">Ninguna</button></div>' +
    n.vals.map(v => '<label><input type="checkbox" data-gpf="alCarp" data-niv="' + n.campo + '" value="' + gpEsc(v) + '"' + (n.sel.has(v) ? ' checked' : '') + '> ' + gpEsc(v) + '</label>').join('') + '</div></details>').join('') +
    '<button data-gpa="alCarpLimpia"' + (cs.pred ? '' : ' disabled') + ' title="Quita la eleccion de carpetas">Limpiar</button></span>';
}
/** Cambia la eleccion (una casilla, todas o ninguna de un nivel, o limpiar): los niveles de abajo se reinician, como en el reporte. */
function gpAlCarpCambia(pid, campo, modo, valor, si) {
  if (!pid) return;
  const F = gpAlCarpFuente(pid), S = F.S;
  if (modo === 'limpia') { for (const k of Object.keys(S)) delete S[k]; GP.alert.cmAbierta = ''; }
  else {
    const n = +String(campo).slice(5); if (!(n >= 1)) return;
    if (modo === 'todo') { const cs = gpAlCarpetas(pid), niv = cs && cs.niveles.find(x => x.campo === campo); S[campo] = new Set(niv ? niv.vals : []); }
    else if (modo === 'nada') S[campo] = new Set();
    else { const s0 = S[campo] instanceof Set ? S[campo] : (S[campo] = new Set()); if (si) s0.add(valor); else s0.delete(valor); }
    for (let k = n + 1; k <= 10; k++) delete S['nivel' + k];
    GP.alert.cmAbierta = campo;
  }
  if (F.comun) { try { poCarpMultiEstado(); if (typeof window.__repRepinta === 'function') window.__repRepinta(); } catch (e) {} }   // (el reporte y sus graficos, con la misma eleccion)
  gpPinta();
}
/** v1.462: los archivos (sus claves, sin repetir) que respaldan una alerta. Pura. */
function gpAlArchs(a) { return [...new Set(((a && a.archK) || []).map(String).filter(k => k && k !== '\u0001'))]; }
/**
 * v1.462: «Ver la evidencia» de una alerta de archivos: el proyecto, en Flujos Autodesk Forma → «Estado de flujos de revisión», con solo
 * esos archivos (un filtro mas del reporte: se quita con «Quitar filtros»), y la tabla de archivos a la vista.
 */
function gpVeArchivos(al) {
  const cl = gpAlArchs(al);
  if (!cl.length || typeof poVeArchivos !== 'function') return false;
  if (!GP.dock) { gpCierra(); document.querySelectorAll('.gpModal').forEach(m => m.remove()); }
  if (gpPoSel() !== al.pid && typeof poEligeProyecto === 'function') poEligeProyecto({ id: al.pid, nombre: al.nombre });
  poVeArchivos(cl, al.titulo);
  gpVeTabla(() => document.getElementById('dfBiTabla'));
  return true;
}
/** La tabla de la evidencia, a la vista cuando el tablero termina de acomodarse (su lugar no cambia en dos miradas seguidas), sin quedar debajo de la cabecera fija del portal. */
function gpVeTabla(dame) {
  let n = 0, antes = null;
  const lleva = (cj) => {
    cj.scrollIntoView({ block: 'start' });
    const cab = document.querySelector('body > header'), h = cab && /sticky|fixed/.test(getComputedStyle(cab).position) ? cab.getBoundingClientRect().bottom : 0, top = cj.getBoundingClientRect().top;
    if (h && top < h + 8) window.scrollBy(0, top - h - 8);
  };
  const ve = () => {
    const cj = dame();
    if (cj && cj.offsetParent !== null) { const y = Math.round(cj.getBoundingClientRect().top + (window.scrollY || 0)); if (antes != null && Math.abs(y - antes) < 2) { lleva(cj); return; } antes = y; }
    if (++n < 40) setTimeout(ve, 150); else if (cj) lleva(cj);
  };
  setTimeout(ve, 150);
}
/** Las incidencias (sus numeros, sin repetir) que respaldan una alerta. Pura. */
function gpAlIncs(a) { return [...new Set(((a && a.incN) || []).map(n => String(n == null ? '' : n).trim()).filter(Boolean))]; }
/** La alerta por su clave: la que se ve (con carpetas) o la de todo el portafolio. */
function gpAlertaDe(C, key) { return ((GP.alert.vista || []).find(x => x.key === key)) || C.A.find(x => x.key === key) || null; }
/**
 * v1.460: «Ver la evidencia» de una alerta de incidencias: el proyecto, en Flujos Autodesk Forma → «Detalle de incidencias», con solo
 * esas incidencias (un filtro mas del tablero: se quita con «Quitar filtros»), y la tabla a la vista.
 */
function gpVeIncidencias(al) {
  const nums = gpAlIncs(al);
  if (!nums.length || typeof poCambiaPestana !== 'function') return false;
  if (!GP.dock) { gpCierra(); document.querySelectorAll('.gpModal').forEach(m => m.remove()); }
  if (gpPoSel() !== al.pid && typeof poEligeProyecto === 'function') poEligeProyecto({ id: al.pid, nombre: al.nombre });
  poCambiaPestana('fi', { 'i:n': nums }, al.titulo);
  gpVeTabla(() => { const t = document.getElementById('pDetLista'); return t ? (t.closest('.caja') || t) : null; });
  return true;
}

/* ---- 5a. Portafolio por fase ---- */
function gpPestFases(C) {
  const cols = C.D.cfg.fases, por = {}; for (const c of cols) por[c] = [];
  const sin = [];
  for (const p of C.lista) { const f = (C.D.proys[p.pid] || {}).fase; if (f && por[f]) por[f].push(p); else sin.push(p); }
  const tarjeta = (p) => {
    const pc = C.D.proys[p.pid] || {};
    return '<div class="gpCard" draggable="true" data-gpdrag="p|' + gpEsc(p.pid) + '" style="border-left-color:' + GP_COLOR[p.g] + '"><div><b>' + gpEsc(p.nombre) + '</b></div>' +
      '<div class="dots" title="' + gpEsc(GP_IND.map(([k, n]) => n + ': ' + p.i[k].txt).join(' · ')) + '">' + GP_IND.map(([k]) => '<i class="gpDot" style="background:' + GP_COLOR[p.i[k].c] + '"></i>').join('') + '</div>' +
      '<div class="s">' + gpEsc(p.i.plazo.txt) + ' · ANIN: ' + gpEsc(p.i.anin.txt) + (pc.responsable ? ' · ' + gpEsc(pc.responsable) : '') + '</div>' +
      '<select data-gpmueve="' + gpEsc(p.pid) + '" title="Mover a otra fase (también puedes arrastrar la tarjeta)"><option value="">Mover a...</option>' + cols.map(c => '<option>' + gpEsc(c) + '</option>').join('') + '</select></div>';
  };
  let h = '<div class="gpBar"><span class="hint">Arrastra cada proyecto a su fase (o usa «Mover a...»). El color de la tarjeta es su estado global y los puntos, sus siete semáforos.' + (GP.admin ? ' Las columnas se cambian en «Ajustes».' : '') + '</span></div><div class="gpKan">';
  if (sin.length) h += '<div class="gpCol" data-gpcol="p|"><h4><span>Sin fase</span><span>' + sin.length + '</span></h4>' + sin.map(tarjeta).join('') + '</div>';
  for (const c of cols) h += '<div class="gpCol" data-gpcol="p|' + gpEsc(c) + '"><h4><span>' + gpEsc(c) + '</span><span>' + por[c].length + '</span></h4>' + por[c].map(tarjeta).join('') + '</div>';
  return h + '</div>';
}
async function gpMueveProyecto(pid, fase) {
  const prev = (GP.D && GP.D.proys[pid]) || {};
  try { await gpGuarda([{ clase: 'p', id: pid, item: Object.assign({}, prev, { fase }) }]); gpPinta(); } catch (e) { gpAvisoVentana('No se pudo mover: ' + e.message, true); }
}

/* ---- 5b. Acuerdos y acciones ---- */
const GP_ACU_COLS = ['Pendiente', 'En curso', 'Hecho'];
function gpPestAcuerdos(C) {
  const S = GP.acu, nom = {}; for (const p of C.lista) nom[p.pid] = p.nombre;
  const l = C.D.acuerdos.filter(a => (!S.pid || a.pid === S.pid) && (!S.lado || a.lado === S.lado));
  const tarjeta = (a) => {
    const s = gpAcuerdoEstado(a, C.hoy, C.D.cfg.umbrales), c = { vencido: 'r', 'por-vencer': 'a', 'en-plazo': 'v', 'sin-fecha': 'n', hecho: 'v' }[s.e];
    return '<div class="gpCard" draggable="true" data-gpdrag="a|' + gpEsc(a.id) + '" data-gpa="acuEdita|' + gpEsc(a.id) + '" style="border-left-color:' + GP_COLOR[c] + '"><div>' + gpEsc(String(a.texto).slice(0, 220)) + '</div>' +
      '<div class="s">' + gpEsc(nom[a.pid] || a.pid || '(sin proyecto)') + (a.lado ? ' · <b>' + gpEsc(a.lado) + '</b>' : '') + (a.responsable ? ' · ' + gpEsc(a.responsable) : '') + '</div>' +
      '<div class="s">' + (a.fecha ? (s.e === 'vencido' ? '<span class="gpMal">venció el ' + gpFechaCorta(a.fecha) + '</span>' : 'para el ' + gpFechaCorta(a.fecha)) : 'sin fecha') + (a.sala ? ' · Sala ' + gpEsc(a.sala) : a.origen === 'visor' ? ' · de una alerta' : '') + '</div></div>';
  };
  let h = '<div class="gpBar"><button class="gpPrim" data-gpa="acuNuevo">+ Nuevo acuerdo o acción</button><button data-gpa="acuSalas" title="Los acuerdos registrados en las salas de coordinación (con su responsable y su plazo)">Traer de las salas de coordinación</button>' +
    '<select data-gpf="acuPid">' + gpProyOpciones(C, S.pid, 'Todos los proyectos') + '</select><select data-gpf="acuLado"><option value="">Todos los lados</option>' + GP_PARTES.map(x => '<option' + (S.lado === x ? ' selected' : '') + '>' + x + '</option>').join('') + '</select>' +
    '<span class="hint">Arrastra cada tarjeta a su columna; clic para editarla.</span></div><div class="gpKan">';
  for (const c of GP_ACU_COLS) { const de = l.filter(a => a.estado === c); h += '<div class="gpCol" data-gpcol="a|' + c + '"><h4><span>' + c + '</span><span>' + de.length + '</span></h4>' + de.map(tarjeta).join('') + '</div>'; }
  return h + '</div>';
}
function gpAcuForm(C, a) {
  a = a || { estado: 'Pendiente', lado: 'ANIN', pid: GP.acu.pid || '' };
  const nuevo = !a.id;
  const html = '<div class="gpFrm"><label>Proyecto</label><select id="gpA_pid">' + gpProyOpciones(C, a.pid, '(sin proyecto)') + '</select>' +
    '<label>Acuerdo o acción</label><textarea id="gpA_texto">' + gpEsc(a.texto || '') + '</textarea>' +
    '<label>Lado</label><select id="gpA_lado"><option value="">—</option>' + GP_PARTES.map(x => '<option' + (x === a.lado ? ' selected' : '') + '>' + x + '</option>').join('') + '</select>' +
    '<label>Responsable</label><input id="gpA_responsable" value="' + gpEsc(a.responsable || '') + '">' +
    '<label>Fecha límite</label><input id="gpA_fecha" type="date" value="' + gpEsc(a.fecha || '') + '">' +
    '<label>Estado</label><select id="gpA_estado">' + GP_ACU_COLS.map(x => '<option' + (x === a.estado ? ' selected' : '') + '>' + x + '</option>').join('') + '</select>' +
    '<label>Incidencia creada (N.º)</label><input id="gpA_incidencia" value="' + gpEsc(a.incidencia || '') + '"></div>' +
    (a.sala ? '<div class="gpHint" style="margin-top:8px">De la sala de coordinación ' + gpEsc(a.sala) + (a.fechaSala ? ' del ' + gpFechaCorta(a.fechaSala) : '') + '.</div>' : '') +
    (a.por ? '<div class="gpHint">Registrado por ' + gpEsc(a.por) + '</div>' : '');
  const botones = [];
  if (!nuevo && (GP.admin || a.por === GP.quien)) botones.push({ t: 'Borrar', fn: async (m) => { if (!confirmaEnBoton(m.el, 'Borrar')) return; try { await gpGuarda([{ clase: 'a', id: a.id, item: { borrado: true } }]); m.cierra(); gpPinta(); } catch (e) { gpAvisoModal(m.el, e.message); } } });
  botones.push({ t: 'Cancelar', fn: (m) => m.cierra() });
  botones.push({ t: nuevo ? 'Agregar' : 'Guardar', prim: true, fn: async (m) => {
    const v = (id) => gpVal(m.el, '#gpA_' + id);
    const item = Object.assign({}, nuevo ? { origen: 'manual' } : a, { pid: v('pid'), texto: m.el.querySelector('#gpA_texto').value.trim(), lado: v('lado'), responsable: v('responsable'), fecha: v('fecha'), estado: v('estado'), incidencia: v('incidencia') });
    if (item.estado === 'Hecho' && !item.hecho) item.hecho = C.hoy;
    delete item.id; delete item.cuando; delete item.quien;
    if (!item.texto) return gpAvisoModal(m.el, 'Escribe el acuerdo o la acción.');
    try { await gpGuarda([{ clase: 'a', id: a.id || gpNuevoId('a'), item }]); m.cierra(); gpPinta(); } catch (e) { gpAvisoModal(m.el, e.message); }
  } });
  gpModal(nuevo ? 'Nuevo acuerdo o acción' : 'Acuerdo o acción', html, botones, { alto: 'min(560px,88vh)' });
}
async function gpTraeSalas(C) {
  let j;
  try { j = await gpJson('/api/gestion/acuerdos-salas'); } catch (e) { gpAvisoVentana('No se pudieron leer las salas: ' + e.message, true); return; }
  const ya = new Set(C.D.acuerdos.filter(a => a.sala).map(a => a.sala + '|' + a.salaId));
  const nuevos = (j.acuerdos || []).filter(a => !ya.has(a.sala + '|' + a.id));
  if (!nuevos.length) { gpAvisoVentana((j.acuerdos || []).length ? 'Los ' + j.acuerdos.length + ' acuerdos de las salas ya están aquí.' : 'Las salas de coordinación no tienen acuerdos registrados.'); return; }
  const cambios = nuevos.map(a => ({ clase: 'a', id: gpNuevoId('a'), item: { pid: gpProyectoDeSala(a, C.lista), texto: a.texto, responsable: a.responsable, lado: '', fecha: a.plazo, estado: 'Pendiente', origen: 'sala', sala: a.sala, salaId: a.id, fechaSala: a.fechaSala, incidencia: a.incidencia } }));
  try { await gpGuarda(cambios); gpPinta(); gpAvisoVentana(cambios.length + ' acuerdo(s) traído(s) de las salas de coordinación. Ponles el lado (ANIN o contratista) para que entren en «Le toca a ANIN».'); }
  catch (e) { gpAvisoVentana('No se pudieron guardar: ' + e.message, true); }
}

/* ---- 6. Informe semanal ---- */
function gpPestInforme(C) {
  const S = GP.inf;
  return '<div class="gpBar"><button class="gpPrim" data-gpa="infAbre">Abrir el informe (imprimir o guardar en PDF)</button>' +
    '<label class="gpHint"><input type="checkbox" data-gpf="infPor"' + (S.porProyecto ? ' checked' : '') + '> una página por proyecto</label>' +
    '<label class="gpHint"><input type="checkbox" data-gpf="infSolo"' + (S.soloAlerta ? ' checked' : '') + '> solo los proyectos en rojo o ámbar</label>' +
    '<button data-gpa="infBaja">Descargar el HTML</button></div>' +
    '<div class="gpHint">El informe resume el estado del portafolio, las alertas propuestas, lo que le toca a ANIN y lo vencido del contratista, y una página por proyecto con su ficha. Está hecho para la dirección: se abre en una pestaña y se imprime o se guarda en PDF desde el navegador.</div>' +
    '<div class="gpHint" style="margin-top:6px">Fotos semanales guardadas: ' + C.D.fotos.length + (C.D.fotos.length ? ' (desde la semana ' + gpEsc(C.D.fotos[0].semana) + ')' : '') + '. Se toman solas al abrir esta ventana, una vez al día como mucho, con todos los análisis cargados.</div>' +
    '<iframe id="gpInfVista" style="width:100%;height:60vh;border:1px solid var(--borde);border-radius:8px;margin-top:10px;background:#fff" srcdoc="' + gpEsc(gpInformeHtml(C.lista, C.B, C.A, C.D, S, C.hoy)) + '"></iframe>';
}

/* ---- 7. Ajustes ---- */
function gpPestAjustes(C) {
  const cfg = C.D.cfg, U = cfg.umbrales, dis = GP.admin ? '' : ' disabled';
  const num = (k, t, paso) => '<label>' + t + '</label><input data-gpu="' + k + '" type="number" step="' + (paso || 1) + '" min="0" value="' + gpEsc(U[k]) + '"' + dis + '>';
  let h = (GP.admin ? '' : '<div class="gpAviso">Los ajustes los cambia el administrador; aquí los ves.</div>') +
    '<h3 class="sec">Umbrales de los semáforos</h3><div class="gpFrm" style="max-width:720px">' +
    num('spiV', 'Plazo: SPI(t) verde desde', 0.01) + num('spiA', 'Plazo: SPI(t) ámbar desde', 0.01) + num('rechV', 'Entregables: rechazo verde hasta (%)') + num('rechA', 'Entregables: rechazo ámbar hasta (%)') +
    num('incDias', 'Incidencias: antigua con más de (días abierta)') + num('incAntV', 'Incidencias antiguas: verde hasta (%)') + num('incAntA', 'Incidencias antiguas: ámbar hasta (%)') +
    num('incAltoA', 'Alto impacto antiguas: ámbar desde (n.º)') + num('incAltoR', 'Alto impacto antiguas: rojo desde (n.º)') + num('aninA', 'ANIN responde: ámbar desde (pendientes)') + num('aninR', 'ANIN responde: rojo desde (pendientes)') +
    num('verifDias', 'Incidencia por verificar cuenta tras (días)') + num('actA', 'Actividad: ámbar con más de (días sin cargas)') + num('actR', 'Actividad: rojo con más de (días)') + num('porVencer', 'Un plazo está «por vencer» a (días)') + '</div>';
  // v1.439: los plazos del ECC (con el contratista) y del PSC (con la supervision), por defecto y por proyecto
  const KP = ['ec', 'cot', 'prog', 'com', 'cotSol', 'pago'];
  h += '<h3 class="sec">Plazos de respuesta por defecto (días)</h3><div class="gpHint">Los del NEC4 ECC (con el contratista) y los del NEC4 PSC (con la supervisión). Cada proyecto puede tener los suyos (su contrato) en la tabla de abajo.</div>' +
    gpTablaSimple(['Tipo', 'Cláusula', 'ECC — contratista', 'PSC — supervisión'], Object.entries(GP_TIPOS).map(([k, t]) => {
      const ph = (cto) => { const v = gpPlazoTipo(k, { plazos: {}, plazosPsc: {} }, null, cto); return v == null ? 'sin plazo' : v; };
      return [gpEsc(t.nombre), gpEsc(t.clausula || ''), '<input data-gpz="' + k + '" type="number" min="0" max="365" style="width:90px" placeholder="' + ph('ECC') + '" value="' + gpEsc(cfg.plazos[k] == null ? '' : cfg.plazos[k]) + '"' + dis + '>',
        '<input data-gpzp="' + k + '" type="number" min="0" max="365" style="width:90px" placeholder="' + ph('PSC') + '" value="' + gpEsc(cfg.plazosPsc[k] == null ? '' : cfg.plazosPsc[k]) + '"' + dis + '>']; }), '').replace('max-height:340px', 'max-height:none');
  const corto = (k) => GP_TIPOS[k].nombre.replace('Notificación de ', '').replace(' presentada', '').replace(' para aceptación', '').replace(' con plazo de respuesta', ' (13.3)') + ' (d)';
  const filasP = [];
  for (const p of C.lista) {
    const pc = C.D.proys[p.pid] || {}, ctos = (pc.aconex || []).join(' · ');
    for (const cto of ['ECC', 'PSC']) {
      const campo = cto === 'PSC' ? 'plazoPsc' : 'plazo', pl = cto === 'PSC' ? pc.plazosPsc : pc.plazos;
      filasP.push([cto === 'ECC' ? gpEsc(p.nombre) + (ctos ? '<div class="gpHint">En Aconex: ' + gpEsc(ctos.slice(0, 200)) + '</div>' : '') : '', '<b>' + cto + '</b> <span class="gpHint">' + (cto === 'PSC' ? 'supervisión' : 'contratista') + '</span>',
        cto === 'ECC' ? '<input data-gpp="' + gpEsc(p.pid) + '|responsable" value="' + gpEsc(pc.responsable || '') + '" style="width:150px">' : '']
        .concat(KP.map(k => '<input data-gpp="' + gpEsc(p.pid) + '|' + campo + '|' + k + '" type="number" min="0" max="365" style="width:64px" placeholder="' + gpEsc(gpPlazoTipo(k, cfg, null, cto)) + '" value="' + gpEsc(pl && pl[k] != null ? pl[k] : '') + '"' + dis + '>')));
    }
  }
  h += '<h3 class="sec">Contratos y plazos por proyecto</h3>' + gpTablaSimple(['Proyecto', 'Contrato', 'Responsable ANIN'].concat(KP.map(corto)), filasP, 'Sin proyectos.').replace('max-height:340px', 'max-height:none') +
    '<div class="gpHint">Cada proyecto con su contrato ECC (con el contratista) y su contrato PSC (con la supervisión). El responsable lo puede poner cualquier miembro; los plazos, el administrador. Se guarda al salir de cada casilla.</div>';
  h += gpOdAjustes();   // v1.439: la carpeta de OneDrive
  h += '<h3 class="sec">Personas de ANIN</h3><div class="gpHint">Sirve para saber qué revisiones e incidencias «le tocan a ANIN». Por defecto son de ANIN quienes crean incidencias (los revisores). Marca o desmarca a cada persona.</div>' +
    '<label class="gpHint"><input type="checkbox" data-gpcfg="aninAuto"' + (cfg.aninAuto ? ' checked' : '') + dis + '> contar como de ANIN a quienes crean incidencias</label>' +
    gpTablaSimple(['De ANIN', 'Nombre', 'Crea incidencias', 'Tiene incidencias asignadas', 'Próxima acción en flujos'], C.personas.slice(0, 400).map(p => ['<input type="checkbox" data-gpper="' + gpEsc(p.nombre) + '"' + (C.anin.has(gpNorm(p.nombre)) ? ' checked' : '') + dis + '>', gpEsc(p.nombre), String(p.crea), String(p.asignada), String(p.flujo)]), 'Todavía no hay personas en los análisis.');
  // v1.438: el impacto de las incidencias, leido del texto
  const IP = C.imp || gpImpactoPrepara(cfg, C.riP || null);
  h += '<h3 class="sec">Impacto de las incidencias (leído del texto, no del campo «Criticidad»)</h3><div class="gpHint"><b>Alto</b> = referencia contractual <b>y</b> cambio fuerte al diseño; <b>Medio</b> = solo una de las dos; <b>Bajo</b> = ninguna. ' +
    'Una palabra o frase por línea: se busca al comienzo de una palabra, sin tildes ni mayúsculas; "entre comillas" = la palabra entera; <code>A | B</code> = una u otra; <code>A + B</code> = juntas (sin contar artículos ni preposiciones: «reubicar el ambiente», «el ambiente debe reubicarse»).</div>' +
    '<div style="display:flex;gap:14px;flex-wrap:wrap;margin-top:6px"><div style="flex:1;min-width:300px"><label class="gpHint">Cambios fuertes al diseño</label><textarea data-gpimp="cambio" style="width:100%;min-height:190px"' + dis + '>' + gpEsc(cfg.impacto.cambio.join('\n')) + '</textarea></div>' +
    '<div style="flex:1;min-width:300px"><label class="gpHint">Referencias contractuales, además de las de «Contractuales» de la Relación de incidencias</label><textarea data-gpimp="contractual" style="width:100%;min-height:190px"' + dis + '>' + gpEsc(cfg.impacto.contractual.join('\n')) + '</textarea>' +
    '<div class="gpHint">De la Relación de incidencias' + (IP.deReglas ? '' : ' (no se pudieron leer: las mínimas)') + ': ' + gpEsc(IP.base.join(' · ')) + '. Se cambian en sus «Reglas» (un proyecto → Flujos de trabajo e incidencias).</div></div></div>' +
    '<div class="gpFrm" style="max-width:860px;margin-top:6px"><label>Probar con un texto</label><textarea id="gpImpProbar" placeholder="Pega aquí el texto de una incidencia: sale su impacto con las palabras de arriba (aunque aún no las guardes)" style="min-height:54px"></textarea></div><div class="gpHint" id="gpImpProbarRes" style="margin:4px 0 0 4px"></div>';
  h += '<h3 class="sec">Columnas del portafolio por fase</h3><div class="gpHint">Una por línea (hasta 12).</div><textarea data-gpcfg="fases" style="width:100%;max-width:520px;min-height:120px"' + dis + '>' + gpEsc(cfg.fases.join('\n')) + '</textarea>';
  if (GP.admin) h += '<div class="gpBar" style="margin-top:12px"><button class="gpPrim" data-gpa="cfgGuarda">Guardar los ajustes</button><button data-gpa="cfgFabrica">Volver a los valores de fábrica</button><span class="hint" id="gpCfgMsg"></span></div>';
  return h;
}
function gpCfgDelFormulario(C) {
  const cuerpo = $g('gpCuerpo'), cfg = C.D.cfg;
  const umbrales = {}; cuerpo.querySelectorAll('[data-gpu]').forEach(i => { if (i.value !== '') umbrales[i.getAttribute('data-gpu')] = Number(i.value); });
  const plazos = {}; cuerpo.querySelectorAll('[data-gpz]').forEach(i => { if (i.value !== '') plazos[i.getAttribute('data-gpz')] = Number(i.value); });
  const plazosPsc = {}; cuerpo.querySelectorAll('[data-gpzp]').forEach(i => { if (i.value !== '') plazosPsc[i.getAttribute('data-gpzp')] = Number(i.value); });   // v1.439
  const marcados = new Set(), desmarcados = new Set();
  cuerpo.querySelectorAll('[data-gpper]').forEach(i => (i.checked ? marcados : desmarcados).add(i.getAttribute('data-gpper')));
  const auto = cuerpo.querySelector('[data-gpcfg="aninAuto"]').checked;
  const creaN = new Set(C.personas.filter(p => p.crea > 0).map(p => gpNorm(p.nombre)));
  const anin = [...marcados].filter(n => !(auto && creaN.has(gpNorm(n)))).concat((cfg.anin || []).filter(n => !C.personas.some(p => gpNorm(p.nombre) === gpNorm(n))));
  const noAnin = [...desmarcados].filter(n => auto && creaN.has(gpNorm(n)));
  const fases = cuerpo.querySelector('[data-gpcfg="fases"]').value.split('\n').map(s => s.trim()).filter(Boolean).slice(0, 12);
  return { umbrales, plazos, plazosPsc, anin, noAnin, aninAuto: auto, fases, impacto: gpImpactoDelFormulario(), prioridad: cfg.prioridad || {} };   // v1.454: (la prioridad del Dashboard DEO se conserva)   // v1.438; v1.439: + plazosPsc
}
/** v1.438: las palabras del impacto como estan en el formulario de «Ajustes». */
function gpImpactoDelFormulario() {
  const v = (k) => { const e = document.querySelector('#gpCuerpo [data-gpimp="' + k + '"]'); return e ? e.value.split('\n').map(s => s.trim()).filter(Boolean) : null; };
  const cambio = v('cambio'), contractual = v('contractual');
  return cambio && contractual ? { editado: true, cambio: cambio.slice(0, 300), contractual: contractual.slice(0, 300) } : undefined;
}
/** v1.438: «Probar con un texto»: el impacto con las palabras del formulario (aunque no esten guardadas). */
function gpImpactoPrueba() {
  const t = $g('gpImpProbar'), out = $g('gpImpProbarRes'); if (!t || !out) return;
  const C = GP.calc, imp = gpImpactoDelFormulario(); if (!C) return;
  const r = gpImpacto(t.value, gpImpactoPrepara(Object.assign({}, C.D.cfg, { impacto: imp || C.D.cfg.impacto }), C.riP || null));
  out.innerHTML = t.value.trim() ? '<i class="gpDot" style="background:' + GP_IMP_COLOR[r.nivel] + '"></i><b>' + r.nivel + '</b> · contractual: ' + gpEsc(r.conTxt.map(s => '«' + s + '»').join(' ') || 'ninguna') + ' · cambio fuerte: ' + gpEsc(r.camTxt.map(s => '«' + s + '»').join(' ') || 'ninguno') +
    (r.cam.length ? ' <span class="gpHint">(regla: ' + gpEsc(r.cam.map(w => w.length > 60 ? w.slice(0, 60) + '…' : w).join(' · ')) + ')</span>' : '') : '';
}

/* ---- avisos en la ventana ---- */
function gpAvisoVentana(txt, mal) {
  const c = $g('gpCuerpo'); if (!c) return;
  let a = $g('gpAvisoV');
  if (!a) { a = document.createElement('div'); a.id = 'gpAvisoV'; a.style.cssText = 'position:sticky;top:0;z-index:3'; }
  a.className = 'gpAviso' + (mal ? ' gpMal' : ' gpBien');
  a.innerHTML = gpEsc(txt) + ' <button style="float:right;font-size:12px;padding:0 7px">\u00d7</button>';
  a.querySelector('button').onclick = () => a.remove();
  c.prepend(a);
  clearTimeout(GP.avisoT); if (!mal) GP.avisoT = setTimeout(() => { if (a.isConnected) a.remove(); }, 9000);
}

/* ---- eventos (un solo oyente por ventana) ---- */
function gpClic(e) {
  const t = e.target;
  const z = t.closest('[data-zoom]');
  if (z && z.closest('.gpModal, #gpVentana')) { e.stopPropagation(); e.preventDefault(); gpZoomAbre(z.getAttribute('data-zoom')); return; }
  const g = t.closest('[data-graf]');
  if (g && g.closest('.gpModal, #gpVentana')) { e.stopPropagation(); gpClicGrafico(g.getAttribute('data-graf'), g.getAttribute('data-k'), g.getAttribute('data-i')); return; }
  if (!t.closest('#gpVentana, .gpModal')) return;
  const p = t.closest('[data-gpt]'); if (p) { GP.pest = p.getAttribute('data-gpt'); $g('gpCuerpo').scrollTop = 0; gpPinta(); return; }
  const ev = t.closest('[data-gpev]');
  if (ev) { const [pid, k] = ev.getAttribute('data-gpev').split('|'); GP.sel = GP.sel && GP.sel.pid === pid && GP.sel.ind === k && GP.pest === 'ficha' ? null : { pid, ind: k }; GP.pest = 'ficha'; GP.incEv = { ver: 'abiertas', ant: null, imp: null, carga: null, mas: false }; gpPinta(); const el = $g('gpEvidencia'); if (el) el.scrollIntoView({ block: 'nearest' }); return; }
  const pr = t.closest('[data-gpproy]');
  if (pr) { e.preventDefault(); const pid = pr.getAttribute('data-gpproy'), pp = (GP.calc && GP.calc.lista.find(x => x.pid === pid)) || {}; gpCierra(); document.querySelectorAll('.gpModal').forEach(m => m.remove()); if (typeof poEligeProyecto === 'function') poEligeProyecto({ id: pid, nombre: pp.nombre }); return; }
  const ir = t.closest('[data-gpir]');
  if (ir) { const [pest, v] = ir.getAttribute('data-gpir').split('|'); GP.pest = pest; if (pest === 'ficha') GP.ficha = { g: GP.ficha.g === v ? null : v, ind: null, semana: null }; if (pest === 'bandeja') GP.band = { lado: v || 'anin', tipo: null, pid: null }; gpPinta(); return; }
  const a = t.closest('[data-gpa]'); if (!a) return;
  if (t.closest('select, input')) return;
  const [acc, arg] = [a.getAttribute('data-gpa').split('|')[0], a.getAttribute('data-gpa').split('|').slice(1).join('|')];
  if (GP.soloLectura && GP_ESCRIBE.has(acc)) return;   // v1.452: el enlace compartido solo mira
  const C = gpCalcula();
  ({
    fichaQuita: () => { GP.ficha = { g: null, ind: null, semana: null }; gpPinta(); },
    evCierra: () => { GP.sel = null; gpPinta(); },
    incQuita: () => { Object.assign(GP.incEv, { ant: null, imp: null, carga: null, mas: false }); gpPinta(); },
    incMas: () => { GP.incEv.mas = true; gpPinta(); },
    incExcel: () => { const p = C.lista.find(x => GP.sel && x.pid === GP.sel.pid); if (!p || !p.L.inc) return; const E = GP.incEv;
      const filas = gpIncFilasVista(p).filter(r => (!E.ant || r.tramo === E.ant) && (!E.imp || r.imp.nivel === E.imp) && (!E.carga || r.carga === E.carga));
      gpExporta('incidencias-' + String(p.nombre).replace(/[^\w.-]+/g, '-').slice(0, 40) + '-' + p.L.inc.corte, ['N.º', 'Título', 'Descripción', 'Impacto', 'Contractual: lo que dice', 'Cambio fuerte: lo que dice', 'Reglas contractuales', 'Reglas de cambio fuerte', 'Se carga en', 'Por qué', 'Archivo', 'Estado', 'Asignada a', 'Creada por', 'Creada', 'Días abierta', 'Antigüedad'],
        filas.map(r => { const f = p.L.inc.ub && p.L.inc.ub.get ? p.L.inc.ub.get(r.x) : null; return [r.x.n, r.x.ti, r.x.d || '', r.imp.nivel, r.imp.conTxt.join(' ; '), r.imp.camTxt.join(' ; '), r.imp.con.join(' ; '), r.imp.cam.join(' ; '), r.carga, r.cargaPor, f ? f.nombre : (r.x.doc || ''), r.x.e, r.x.a, r.x.o, r.x.f, r.edad, r.tramo]; })); },
    bandLado: () => { GP.band = { lado: arg, tipo: null, pid: null }; gpPinta(); },
    bandQuita: () => { GP.band.tipo = null; GP.band.pid = null; gpPinta(); },
    bandExcel: () => gpExporta('le-toca-' + (GP.band.lado === 'contr' ? 'al-contratista' : GP.band.lado === 'sup' ? 'a-la-supervision' : 'a-ANIN') + '-' + C.hoy, ['Estado', 'Proyecto', 'Tipo', 'Detalle', 'Qué', 'Quién', 'Desde', 'Vence', 'Días'],
      (GP.band.lado === 'contr' ? C.B.contr : GP.band.lado === 'sup' ? C.B.sup : C.B.anin).filter(x => (!GP.band.tipo || x.tipo === GP.band.tipo) && (!GP.band.pid || x.nombre === GP.band.pid)).map(x => [x.estado, x.nombre, x.tipo, x.det, x.que, x.quien, x.desde, x.vence, x.dias])),
    regNuevo: () => gpRegForm(C, null),
    regEdita: () => { const r = (C.D.registroTodo || C.D.registro).find(x => x.id === arg); if (r) gpRegForm(C, r); else gpAvisoVentana('Ese registro ya no existe.', true); },
    regResp: async () => { const r = C.D.registro.find(x => x.id === arg); if (!r) return; const it = Object.assign({}, r); delete it.id; delete it.cuando; delete it.quien; if (r.tipo === 'alerta') it.cerrado = C.hoy; else it.respondido = C.hoy;
      try { await gpGuarda([{ clase: 'r', id: r.id, item: it }]); gpPinta(); } catch (x) { gpAvisoVentana(x.message, true); } },
    regQuita: () => { Object.assign(GP.reg, { estado: null, tipo: null, cto: null, lado: null, ambos: null, meses: [], estatus: null, org: null, tipoA: null, resp: null, carga: null, ref: null, de: null, deOrg: null, rep: null }); gpPinta(); },
    regJunta: () => gpJuntaVentana(C),   // v1.450
    regOtro: () => gpOtroVentana(C),   // v1.451
    regCargas: () => gpCargasVentana(C),   // v1.446: los Excel cargados (ver lo que agregó cada uno y quitarlo)
    regCargaTodo: () => { GP.reg.carga = null; gpPinta(); },
    regCargaQuita: () => { const g = GP.reg.carga && gpCargasLista(C).find(x => x.clave === GP.reg.carga.clave); if (g) gpCargaQuita(g); },
    regMesAbre: () => { e.preventDefault(); GP.reg.mesAbierto = !GP.reg.mesAbierto; gpPinta(); },   // v1.445: el selector de meses
    regMesTodos: () => { GP.reg.meses = []; gpPinta(); },
    regImporta: () => gpImportaExcel(C),
    regCarpeta: () => (gpLocDe() ? gpLocVentana(C) : gpLocAbre(C)),   // v1.449: la carpeta de tu equipo (si ya se eligio, vuelve a su ventana); v1.461: la de este proyecto, recordada
    regCarpAct: () => gpLocAbre(C, true),   // v1.461: «Actualizar»: la vuelve a leer y trae los Excel nuevos
    odVer: () => gpOdVentana(C), odRevisa: () => gpOdRevisa(C), odExplora: () => gpOdExplora(),   // v1.439: la carpeta de OneDrive
    odConecta: () => { const w = window.open('/api/onedrive/conectar', '_blank'); if (!w) location.href = '/api/onedrive/conectar'; },
    odDesconecta: async () => { if (a.textContent.indexOf('¿Seguro?') !== 0) { a.textContent = '¿Seguro? Desconectar la cuenta'; return; }
      try { await gpJson('/api/onedrive/desconectar', { method: 'POST' }); await gpOdTrasConectar(); gpAvisoVentana('Cuenta de Microsoft desconectada.'); } catch (x) { gpAvisoVentana(x.message, true); } },
    regAconex: () => gpTraeAconex(C),
    regExcel: () => gpExportaDC(C),
    dashQuita: () => { GP.dash.f = { es: ['Vencido'] }; gpPinta(); },   // v1.454: el Dashboard DEO
    dashCfg: () => gpDashCfgVentana(C),
    dashExcel: () => gpExportaDash(C),
    dashHtml: () => { const h = gpDashInstantanea(C); if (h && typeof poDescarga === 'function') poDescarga(h, gpDashMeta(C, gpDashDatos(C, GP.dash, GP.dock ? GP.dock.pid : '')).nombre.replace(/^REPORTE_DEO/, 'DASHBOARD_DEO') + '.html'); },
    dashPdf: () => { const h = gpDashInstantanea(C); if (h && typeof poImprime === 'function') poImprime(h); },   // v1.445: en el formato del document control (DATA y RESUMEN) y con el reloj NEC
    alReg: async () => { const al = gpAlertaDe(C, arg); if (!al) return; const id = gpNuevoId('r');
      try { await gpGuarda([{ clase: 'r', id, item: { pid: al.pid, tipo: 'alerta', asunto: al.titulo + ': ' + al.texto.slice(0, 300), de: 'ANIN', responde: '', fecha: C.hoy, origen: 'visor', alerta: al.key } },
        { clase: 'al', id: al.key, item: { estado: 'registrada', registro: id, pid: al.pid, texto: al.titulo } }]); gpPinta(); gpAvisoVentana('Alerta temprana registrada en el registro contractual. Recuerda comunicarla formalmente por Aconex.'); } catch (x) { gpAvisoVentana(x.message, true); } },
    alDesc: () => { const al = gpAlertaDe(C, arg); if (!al) return;
      gpModal('Descartar la alerta', '<div class="gpHint">' + gpEsc(al.nombre + ' — ' + al.titulo) + '</div><div class="gpFrm" style="margin-top:8px"><label>Motivo</label><textarea id="gpD_motivo" placeholder="Por qué no es una alerta temprana (queda anotado con tu nombre)"></textarea>' +
        '<label>Volver a proponer el</label><input id="gpD_hasta" type="date" value="' + gpSuma(C.hoy, 30) + '"></div>', [{ t: 'Cancelar', fn: (m) => m.cierra() }, { t: 'Descartar', prim: true, fn: async (m) => {
        const motivo = m.el.querySelector('#gpD_motivo').value.trim(); if (!motivo) return gpAvisoModal(m.el, 'Escribe el motivo.');
        try { await gpGuarda([{ clase: 'al', id: al.key, item: { estado: 'descartada', motivo, hasta: gpVal(m.el, '#gpD_hasta'), pid: al.pid, texto: al.titulo } }]); m.cierra(); gpPinta(); } catch (x) { gpAvisoModal(m.el, x.message); }
      } }], { alto: 'min(360px,80vh)' }); },
    alInc: () => { const al = gpAlertaDe(C, arg); if (al) gpVeIncidencias(al); },   // v1.460: la evidencia, en «Detalle de incidencias»
    alArch: () => { const al = gpAlertaDe(C, arg); if (al) gpVeArchivos(al); },   // v1.462: la evidencia, en «Estado de flujos de revisión»
    alCarpAbre: () => { e.preventDefault(); GP.alert.cmAbierta = GP.alert.cmAbierta === arg ? '' : arg; gpPinta(); },   // v1.460: las carpetas
    alCarpTodo: () => { e.preventDefault(); gpAlCarpCambia(GP.alert.pid, arg, 'todo'); },
    alCarpNada: () => { e.preventDefault(); gpAlCarpCambia(GP.alert.pid, arg, 'nada'); },
    alCarpLimpia: () => gpAlCarpCambia(GP.alert.pid, null, 'limpia'),
    alReabre: async () => { try { await gpGuarda([{ clase: 'al', id: arg, item: { borrado: true } }]); gpPinta(); } catch (x) { gpAvisoVentana(x.message, true); } },
    alAcuerdo: () => { const al = gpAlertaDe(C, arg); if (al) gpAcuForm(C, { estado: 'Pendiente', lado: 'ANIN', pid: al.pid, texto: al.titulo + ': ' + al.texto, origen: 'visor', alerta: al.key }); },
    acuNuevo: () => gpAcuForm(C, null),
    acuEdita: () => { const x = C.D.acuerdos.find(y => y.id === arg); if (x) gpAcuForm(C, x); },
    acuSalas: () => gpTraeSalas(C),
    infAbre: () => { const u = URL.createObjectURL(new Blob([gpInformeHtml(C.lista, C.B, C.A, C.D, GP.inf, C.hoy)], { type: 'text/html' })); window.open(u, '_blank'); setTimeout(() => URL.revokeObjectURL(u), 120000); },
    infBaja: () => { if (typeof poBaja === 'function') poBaja('informe-portafolio-' + gpSemana(C.hoy) + '.html', gpInformeHtml(C.lista, C.B, C.A, C.D, GP.inf, C.hoy), 'text/html'); },
    cfgGuarda: async () => { const msg = $g('gpCfgMsg'); try { await gpGuarda([{ clase: 'cfg', id: 'general', item: gpCfgDelFormulario(C) }]); gpPinta(); gpAvisoVentana('Ajustes guardados.'); } catch (x) { if (msg) msg.textContent = x.message; } },
    cfgFabrica: async () => { try { await gpGuarda([{ clase: 'cfg', id: 'general', item: { aninAuto: true, prioridad: C.D.cfg.prioridad || {} } }]); gpPinta(); gpAvisoVentana('Ajustes de fábrica.'); } catch (x) { gpAvisoVentana(x.message, true); } },
    codReintenta: () => { GP.cdError = ''; gpPinta(); },   // v1.440
  }[acc] || (/^cd/.test(acc) && typeof cdAccion === 'function' ? () => { e.preventDefault(); cdAccion(acc, arg, C, a); } : () => {}))();
}
function gpClicGrafico(id, k, i) {
  const celda = /^gpc-/.test(id || '');   // (v1.455)
  if (/^gpc-/.test(id || '')) id = id.slice(4);   // v1.448: una celda de la tabla del registro elige lo mismo que su grafico o su resumen
  if (id === 'gp-sem') { GP.ficha = { g: GP.ficha.g === k ? null : k, ind: null, semana: null }; }
  else if (id === 'gp-rojos') { const ind = (GP_IND.find(x => x[1] === k) || [])[0] || null; GP.ficha = { g: null, ind: GP.ficha.ind === ind ? null : ind, semana: null }; }
  else if (id === 'gp-tend') { GP.ficha = { g: null, ind: null, semana: GP.ficha.semana === k ? null : k }; }
  else if (id === 'gp-ia') { GP.incEv.ant = GP.incEv.ant === k ? null : k; GP.incEv.mas = false; }   // v1.438: la evidencia de incidencias
  else if (id === 'gp-ii') { GP.incEv.imp = GP.incEv.imp === k ? null : k; GP.incEv.mas = false; }
  else if (id === 'gp-ic') { GP.incEv.carga = GP.incEv.carga === k ? null : k; GP.incEv.mas = false; }
  else if (id === 'gp-bp') GP.band.pid = GP.band.pid === k ? null : k;
  else if (id === 'gp-bt') GP.band.tipo = GP.band.tipo === k ? null : k;
  else if (id === 'gp-re') GP.reg.estado = GP.reg.estado === k ? null : k;
  else if (id === 'gp-rt') GP.reg.tipo = GP.reg.tipo === k ? null : k;
  else if (id === 'gp-rc') GP.reg.cto = GP.reg.cto === k ? null : k;   // v1.439
  else if (id === 'gp-rm') { const m = gpMesDeTxt(k), l = (GP.reg.meses || []).slice(), j = l.indexOf(m); if (j >= 0) l.splice(j, 1); else l.push(m); GP.reg.meses = l; }   // v1.445: el mes del correo (varios)
  else if (id === 'gp-pve') GP.reg.estatus = GP.reg.estatus === k ? null : k;   // v1.445: el resumen del document control
  else if (id === 'gp-pva') {   // v1.457: «En los dos contratos» (todas, un tipo o un tipo y estatus); otro clic lo suelta
    if (!k) { const on = GP.reg.ambos && !GP.reg.tipoA; GP.reg.ambos = on ? null : true; GP.reg.tipoA = null; }
    else { const igual = GP.reg.ambos && GP.reg.tipoA === k && (GP.reg.estatus || null) === (i || null);
      if (igual) { GP.reg.ambos = null; GP.reg.tipoA = null; if (i) GP.reg.estatus = null; } else { GP.reg.ambos = true; GP.reg.tipoA = k; if (i) GP.reg.estatus = i; } }
  }
  else if (id === 'gp-pvs') {   // v1.455: la tabla «Supervisión» (su «Para organización», en el contrato de la supervision)
    // (las de la supervision de los proyectos con contratista; en un proyecto solo con PSC, el PSC es el contrato principal)
    const igual = GP.reg.lado === 's' && GP.reg.org === k && (GP.reg.estatus || null) === (i || null);
    if (igual) { GP.reg.org = null; GP.reg.lado = null; if (i) GP.reg.estatus = null; } else { GP.reg.org = k; GP.reg.lado = 's'; GP.reg.cto = null; if (i) GP.reg.estatus = i; }
  }
  else if (id === 'gp-pvo' || id === 'gp-pvt' || id === 'gp-pvr') {
    const d = { 'gp-pvo': 'org', 'gp-pvt': 'tipoA', 'gp-pvr': 'resp' }[id];
    if (i) { const igual = GP.reg[d] === k && GP.reg.estatus === i; GP.reg[d] = igual ? null : k; GP.reg.estatus = igual ? null : i; }
    else GP.reg[d] = GP.reg[d] === k ? null : k;
    // v1.455: con la tabla «Supervisión» al lado, las tres tablas son del contrato principal: lo elegido en ellas es de ese lado
    if (!celda && GP.resMixto) GP.reg.lado = GP.reg.org || GP.reg.tipoA || GP.reg.resp ? 'c' : GP.reg.lado === 'c' ? null : GP.reg.lado;
  }
  else if (id === 'gp-dref' || id === 'gp-dde' || id === 'gp-ddo') { const d = { 'gp-dref': 'ref', 'gp-dde': 'de', 'gp-ddo': 'deOrg' }[id]; GP.reg[d] = GP.reg[d] === k ? null : k; }   // v1.448: las celdas de la tabla
  else if (id === 'gp-dpid') { if (!GP.dock) { GP.reg.pid = GP.reg.pid === k ? '' : k; GP.reg.rep = null; } }
  // v1.450: la evolucion por reporte del document control (lo que cuenta, el color, un tramo, una fecha, la leyenda, entraron / salieron)
  else if (id === 'gp-evm') { if ((GP.reg.evModo || 'abiertas') !== k) { GP.reg.evModo = k; GP.reg.rep = null; } }
  else if (id === 'gp-evc') { if ((GP.reg.evColor || 'estado') !== k) { GP.reg.evColor = k; GP.reg.rep = null; } }
  else if (id === 'gp-evs') { const r = GP.reg.rep; GP.reg.rep = r && !r.mov && r.key === k && r.serie === i ? null : { key: k, serie: i }; }
  else if (id === 'gp-evx') { const r = GP.reg.rep && !GP.reg.rep.mov ? GP.reg.rep : {}, key = r.key === k ? '' : k; GP.reg.rep = key || r.serie != null ? { key, serie: r.serie } : null; }
  else if (id === 'gp-evl') { const r = GP.reg.rep && !GP.reg.rep.mov ? GP.reg.rep : {}, serie = r.serie === k ? null : k; GP.reg.rep = r.key || serie != null ? { key: r.key || '', serie } : null; }
  else if (id === 'gp-evd') { const r = GP.reg.rep; GP.reg.rep = r && r.key === k && r.mov === i ? null : { key: k, mov: i }; }
  else if (id === 'gp-ava') {   // v1.451: el avance (un numero, un punto, una franja o una fecha)
    const r = GP.reg.rep, n = i === 'ab' ? { key: k, ab: true } : i === 'entra' || i === 'sale' ? { key: k, mov: i } : { key: k, e: i };
    GP.reg.rep = r && r.key === n.key && !!r.ab === !!n.ab && (r.mov || '') === (n.mov || '') && (r.e || '') === (n.e || '') && r.serie == null ? null : n;
  }
  else if (/^gpa-/.test(id)) gpAvDashClic(id.slice(4), k, i);   // v1.458: los graficos del Dashboard DEO en el registro
  else if (/^gpd-/.test(id)) gpDashClic(id.slice(4), k, i);   // v1.454: el Dashboard DEO
  else if (/^gp-cd/.test(id) && typeof cdClicGrafico === 'function') cdClicGrafico(id, k);   // v1.440: la codificacion
  gpPinta();
}
function gpCambio(e) {
  const t = e.target, f = t.getAttribute && t.getAttribute('data-gpf');
  if (f) {
    if (/^cd/.test(f)) { if (typeof cdCambio === 'function' && f !== 'cdQ' && f !== 'cdRuta') cdCambio(f, t); return; }   // v1.440: la codificacion (v1.442: la ruta va por cdEntrada)
    if (f === 'alCarp') { gpAlCarpCambia(GP.alert.pid, t.getAttribute('data-niv'), 'uno', t.value, t.checked); return; }   // v1.460
    if (f === 'regMes') { const l = (GP.reg.meses || []).filter(m => m !== t.value); if (t.checked) l.push(t.value); GP.reg.meses = l; GP.reg.mesAbierto = true; }   // v1.445
    else if (f === 'regPid') { GP.reg.pid = t.value; GP.reg.rep = null; if (/^f:/.test(GP.reg.verRep || '')) GP.reg.verRep = 'ultimo'; } else if (f === 'regVerRep') GP.reg.verRep = t.value; else if (f === 'dashCol') GP.dash.col = t.value; else if (f === 'alPid') GP.alert.pid = t.value; else if (f === 'acuPid') GP.acu.pid = t.value; else if (f === 'acuLado') GP.acu.lado = t.value;
    else if (f === 'infPor') GP.inf.porProyecto = t.checked; else if (f === 'infSolo') GP.inf.soloAlerta = t.checked;
    else if (f === 'incVer') GP.incEv = { ver: t.value === 'todas' ? 'todas' : 'abiertas', ant: null, imp: null, carga: null, mas: false };
    if (f !== 'regQ') gpPinta();
    return;
  }
  const mv = t.getAttribute && t.getAttribute('data-gpmueve');
  if (mv && t.value) { gpMueveProyecto(mv, t.value); return; }
  const pp = t.getAttribute && t.getAttribute('data-gpp');
  if (pp) {
    const [pid, campo, tipo] = pp.split('|'), prev = Object.assign({ plazos: {}, plazosPsc: {} }, (GP.D && GP.D.proys[pid]) || {});
    const item = Object.assign({}, prev, { plazos: Object.assign({}, prev.plazos || {}), plazosPsc: Object.assign({}, prev.plazosPsc || {}) });
    if (campo === 'plazo' || campo === 'plazoPsc') { const o = campo === 'plazoPsc' ? item.plazosPsc : item.plazos; if (t.value === '') delete o[tipo]; else o[tipo] = Number(t.value); }   // v1.439: + los del PSC
    else item[campo] = t.value;
    delete item.cuando; delete item.quien;
    gpGuarda([{ clase: 'p', id: pid, item }]).then(() => gpPinta()).catch(x => gpAvisoVentana(x.message, true));
  }
}
function gpEntrada(e) {
  const t = e.target;
  if (t.id === 'gpImpProbar' || (t.getAttribute && t.getAttribute('data-gpimp'))) { gpImpactoPrueba(); return; }   // v1.438
  if (t.getAttribute && /^cd(Q|Ruta)$/.test(t.getAttribute('data-gpf') || '')) { if (typeof cdEntrada === 'function') cdEntrada(t); return; }   // v1.440; v1.442: + la ruta de las carpetas
  if (t.getAttribute && t.getAttribute('data-gpf') === 'regQ') {
    GP.reg.q = t.value; clearTimeout(GP.qT);
    GP.qT = setTimeout(() => { gpPinta(); const i = document.querySelector('#gpCuerpo [data-gpf="regQ"]'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 350);
  }
}
/* arrastrar y soltar (los dos tableros) */
function gpArrastra(e) { const c = e.target.closest && e.target.closest('[data-gpdrag]'); if (!c) return; e.dataTransfer.setData('text/plain', c.getAttribute('data-gpdrag')); e.dataTransfer.effectAllowed = 'move'; }
function gpSobre(e) { const col = e.target.closest && e.target.closest('[data-gpcol]'); if (!col) return; e.preventDefault(); col.classList.add('sobre'); }
function gpSale(e) { const col = e.target.closest && e.target.closest('[data-gpcol]'); if (col && !col.contains(e.relatedTarget)) col.classList.remove('sobre'); }
function gpSuelta(e) {
  const col = e.target.closest && e.target.closest('[data-gpcol]'); if (!col) return;
  e.preventDefault(); col.classList.remove('sobre');
  const [clase, id] = String(e.dataTransfer.getData('text/plain') || '').split('|'), [cc, destino] = col.getAttribute('data-gpcol').split('|');
  if (!id || clase !== cc) return;
  gpSoltarEn(clase, id, destino);
}
async function gpSoltarEn(clase, id, destino) {
  if (clase === 'p') return gpMueveProyecto(id, destino);
  const C = gpCalcula(), a = C.D.acuerdos.find(x => x.id === id); if (!a || a.estado === destino) return;
  const it = Object.assign({}, a, { estado: destino }); delete it.id; delete it.cuando; delete it.quien;
  if (destino === 'Hecho' && !it.hecho) it.hecho = C.hoy;
  try { await gpGuarda([{ clase: 'a', id, item: it }]); gpPinta(); } catch (x) { gpAvisoVentana(x.message, true); }
}
async function gpExporta(nombre, cab, filas) {
  try {
    const XL = await poXlsx(), wb = XL.utils.book_new();
    XL.utils.book_append_sheet(wb, XL.utils.aoa_to_sheet([cab].concat(filas.map(f => f.map(v => (v == null ? '' : v))))), 'Datos');
    XL.writeFile(wb, nombre + '.xlsx');
  } catch (e) { gpAvisoVentana('No se pudo exportar: ' + e.message, true); }
}

/* el boton de la barra de arriba (lo muestra portal.js para el administrador y los miembros) */
if (typeof document !== 'undefined') { const b = document.getElementById('pGestion'); if (b) b.onclick = gpAbre; }

if (typeof module !== 'undefined' && module.exports) module.exports = { GP_DASH_DIM, GP_DASH_REP_COLS, GP_DASH_UF, gpDashPizza, gpDashPrioridad, gpDashUFAuto, gpDashUF, gpDashOrg, gpDashTrim, gpDashSemanaTxt, gpDashDatos, gpDashGraficos, gpDashFilaRep, gpLibroDash, gpDashClic, gpDashEje,   // v1.454
  gpLeeLibro, gpCtosDe, gpDcMixto, gpDcPidsEcc, gpDcLado, gpDcAmbosHtml, gpAvDashF, gpAvDash, gpAvDashClic, GP_DC_SUPER, GP_DC_RESUMEN, gpCandidatosCrudos, GP_LECTOR,   // v1.455
  GP_TIPOS, GP_UMBRALES, GP_FASES, GP_IND, GP_CONTRATISTA, GP_VERIFICA, gpTipoAconex, gpTipoAconexNorm, gpAsuntoBase, gpEmparejaRespuestas, gpEmparejaHilos, gpEstadoAconex, gpEstadoCorreo, gpProyectoDeContrato, GP_ACONEX_NO_CONTRACTUAL, gpNorm, gpDias, gpSuma, gpSemana, gpCfg, gpDocDe, gpPlazoTipo, gpReloj,
  gpPersonas, gpAninSet, gpIndicadores, gpPortafolio, gpAcuerdoEstado, gpBandeja, gpAlertas, gpFoto, gpFotoAnterior, gpTendencia, gpDetectaColumnas, gpFechaDe, gpTipoDeTexto, gpLadoDe,
  gpCandidatos, gpFilasDeHoja, gpProyectoDeSala, gpInformeHtml,
  GP_DC_COLS, GP_DC_CAMPOS, GP_ESTATUS, gpFechaDC, gpMesDe, gpMesTxt, gpMesDeTxt, gpEstatusDC, gpDcContexto, gpFilaDC, gpFilaNEC, gpPivote, gpLibroDC, gpContratoDe,   // v1.445
  gpArchDe, gpArmaCargas, gpCargasVista, gpIdTiempo, GP_ORIG_CARGA,   // v1.446
  GP_DOCK_PESTS, gpRegistroDe,   // v1.447
  gpLocHuella, gpLocEsExcel, gpLocEstructura, gpLocEstado, gpOrigCarga,   // v1.449
  gpFechaReporte, gpFechaLocal, gpLoteUnico, gpReportesDeFilas, gpLocEsTiempo, gpRepN, gpEvReportes, gpEvColumnas, gpEvSeries, gpEvSet, gpEvTxt, gpEvFiltroActivo, gpJuntaPlan, GP_EV_EST,   // v1.450
  gpEtiquetaAsunto, gpOpPalabras, gpExId, gpOtroProyecto, gpOtroCambios,   // v1.451
  gpRepPorProyecto, gpRepVista, gpRepFechas, GP_ESCRIBE };   // v1.452
