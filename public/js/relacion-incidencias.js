/*
 * v1.409 — TIPO DE DOCUMENTO Y AGRUPACION DE INCIDENCIAS, dentro de "FLUJOS DE TRABAJO E INCIDENCIAS" del portal.
 *
 * Lo que pidio Erick: un analisis de las incidencias que Forma no trae.
 *   v1.408 (20/10/2026): una pestaña "Relación de incidencias" en "Estimacion de avance y estado de documentos".
 *   v1.409 (20/10/2026), al verla con Sechura:
 *     - PARTE I (tipo de documento -> especialidades) le agrada; fuera las barras "por especialidad (a quien impacta)" y
 *       "(quien la levanta)": "es subjetivo que desde el portal se indica quien debe levantarlo". La matriz, sin "a quien
 *       impacta": solo las especialidades con su cantidad de incidencias;
 *     - fuera las cajas de los pares de especialidades y de las razones de cada relacion (imagen 4, tachadas);
 *     - la PARTE II es otra: "del universo de incidencias agrupemos aquellas que son iguales y/o similares": el especialista
 *       1 usa una descripcion y el 2 otra, pero hablan del mismo problema o de problemas relacionados (de 500 incidencias,
 *       100 pueden mostrar un problema especifico): una tabla DESCRIPCION DE INCIDENCIA | ESPECIALIDAD 1 ... N (las que
 *       las colocaron), para mapear y empaquetar las incidencias;
 *     - todo dentro de "Flujos de trabajo e incidencias" (ya no hay pestaña aparte), y dinamico con TODOS sus graficos y
 *       tablas.
 * Como queda:
 *   - cada incidencia del tablero lleva tres dimensiones mas, con los mismos filtros del tablero (PO.filtros 'i:...'):
 *     "tipo de documento", "especialidad" y "grupo de incidencias". Un clic en cualquier grafico de la pestaña (los de
 *     antes y estos) filtra todo; otro clic lo quita;
 *   - ESPECIALIDAD (una sola, objetiva): la del TITULO de la incidencia ("ANIN-Arquitectura": quien la coloco); si el
 *     titulo no la dice, el campo Disciplina; si tampoco, la del documento (codigo de su carpeta o de su nombre);
 *   - TIPO DE DOCUMENTO: solo (extension, codigos del nombre y de las carpetas, palabras) con REGLAS EDITABLES;
 *   - GRUPOS: iguales o parecidas por la descripcion (raices, sinonimos, TF-IDF; grupos por PROMEDIO de parecido, que no
 *     encadenan temas) y, en el mismo documento, el mismo elemento o chinchetas muy cercanas (riAgrupa).
 * Los datos: los del reporte (el analisis guardado: la seleccion de carpetas, el archivo de cada incidencia con la funcion
 * del visor -window.__repUbica- y su chincheta, desde la v1.408); sin el analisis, solo con la descripcion, y se dice.
 * Donde: portal -> un proyecto -> "Flujos de trabajo e incidencias" -> debajo de sus graficos.
 */

/* =========================== las reglas de fabrica =========================== */
/*
 * v1.423: lo que la v1.423 SUMA a las reglas (Erick, 27/10/2026: en la matriz salian "Canteras", "EMS", "% Pasa"... "eso debe
 * corresponder a una especialidad"; y "segrega mejor" las categorias). Es lo unico que se suma a unas reglas guardadas antes
 * (riEspsAlDia, riCatsAlDia): lo que el administrador quito o movio no vuelve. Las reglas de fabrica son las de antes + esto.
 * Las especialidades nuevas van DESPUES de las de antes: con la regla de siempre (gana la primera de la lista), un texto que ya
 * tenia especialidad la conserva; solo una frase que CONTIENE la palabra ganadora la desplaza ("seguridad vial" a "seguridad",
 * "mecanica de suelos" a "mecanic").
 */
const RI_SUMA_423 = {
  especialidades: [
    { esp: 'Topografía', cod: [], pal: ['levantamiento topografico', 'altimetr', 'georreferenc'], soloSiExiste: true },
    { esp: 'Geotecnia', cod: ['EMS', 'GEOT'], pal: ['geolog', 'calicata', 'estabilidad de talud', 'capacidad portante'], soloSiExiste: true },
    { esp: 'Hidrología e hidráulica', cod: ['HID'], pal: ['hidrolog', 'estudio hidraulico', 'modelamiento hidraulico', 'obras de drenaje', 'drenaje vial', 'drenaje transversal', 'drenaje longitudinal', 'cuenca', 'socavacion', 'caudal de diseno'] },
    { esp: 'Tráfico', cod: ['TRF'], pal: ['trafico', 'conteo vehicular', 'imda', 'transito vehicular'] },
    { esp: 'Canteras y fuentes de agua', cod: ['CFA'], pal: ['cantera', 'fuentes de agua', 'fuente de agua', 'deposito de material excedente', 'botadero'] },
    { esp: 'Suelos y pavimentos', cod: ['PAV'], pal: ['pavimento', 'suelos y pavimentos', 'subrasante', 'base granular', 'sub base', 'cbr', 'granulometr', '% pasa', 'carpeta asfaltica', 'asfalt'] },
    { esp: 'Trazo y diseño vial', cod: ['TRZ', 'DGV'], pal: ['trazo y diseno vial', 'diseno geometrico', 'diseno vial', 'peralte', 'alineamiento horizontal', 'alineamiento vertical'] },
    { esp: 'Señalización y seguridad vial', cod: ['SSV'], pal: ['seguridad vial', 'senalizacion vial', 'senalizacion horizontal', 'senalizacion vertical', 'guardavia', 'demarcacion vial', 'dispositivos de control'] },
    { esp: 'Puentes y obras de arte', cod: ['PTE'], pal: ['puente', 'ponton', 'obras de arte', 'alcantarillas', 'alcantarilla tmc'] },
    { esp: 'Afectaciones prediales', cod: ['PAP'], pal: ['afectacion predial', 'afectaciones prediales', 'predial', 'expropiac', 'dl 1192', 'd.l. 1192', 'decreto legislativo 1192', 'liberacion de predios', 'saneamiento fisico legal'] },
    { esp: 'Arqueología', cod: ['ARQL', 'CIRA'], pal: ['arqueolog', 'cira'] },
    { esp: 'Gestión de riesgos', cod: ['GRD'], pal: ['gestion de riesgo', 'gestion del riesgo'] },
  ],
  categorias: [
    { cat: 'Contractuales', pal: ['requerimientos de informacion', 'requerimientos de diseno', 'nivel de desarrollo', 'nivel de detalle', 'nivel de informacion', 'autodesk forma', 'aconex',
      'publicar', 'publicacion', 'publicad', 'entorno de datos comun', 'iso 19650', 'obligacion', 'segun lo establecido', 'segun el anexo', 'bases del', 'expediente tecnico aprobado'] },
    { cat: 'Planimétricas', pal: ['numerar', 'numerad', 'numeracion', 'codific', 'identificar', 'identifique', 'especificar', 'especifique', 'materialidad', 'indicar en', 'dibuj', 'representa',
      'inconsisten', 'incongruen', 'no coincide', 'discrepan', 'contradic', 'cuadro de', 'vistas', 'cortes', 'elevaciones', 'titulo del plano', 'denominacion', 'mismo nombre', 'no se visualiza',
      'no se visualizan', 'lineas de cambio', 'lineas simples'] },
    { cat: 'Diseño', pal: ['memoria de calculo', 'dimensionar', 'recalcul', 'no cumple', 'cumplir con', 'reglamento nacional', 'ce.0', 'em.0', 'is.0', 'e.0', 'coordinacion espacial', 'instalar',
      'modificar el diseno', 'seccion de', 'refuerzo', 'acero de', 'cimentacion', 'estructural', 'actualizar la especificacion', 'modificar la especificacion', 'cambiar la especificacion', 'recorrido'] },
    { cat: 'Criterio constructivo', pal: ['ejecutad', 'se ejecuto', 'obra en ejecucion', 'en ejecucion', 'durante la ejecucion', 'proceso constructivo', 'procedimiento constructivo',
      'secuencia constructiva', 'metodo constructivo', 'criterio constructivo', 'cuaderno de obra', 'asiento del cuaderno', 'residente de obra', 'supervision de obra', 'supervisor de obra',
      'frente de trabajo', 'se vacio', 'ya vaciad', 'fue vaciad', 'vaciado en obra', 'desencofr', 'picado', 'resane', 'replanteo', 'as built', 'adicional de obra', 'deductivo', 'mayores metrados', 'valorizacion', 'rfi',
      'consulta de obra', 'prueba hidraulica', 'protocolo de', 'se instalo', 'se coloco', 'se construyo', 'ya instalad', 'ya construid', 'ya colocad', 'instalado en obra', 'avance de obra',
      'contratista ejecutor', 'mejora constructiva', 'alternativa constructiva', 'constructabilidad', 'constructibilidad'] },
    { cat: 'Otros', pal: ['similar a la observacion', 'similar a lo observado', 'equivalente a la', 'igual a la observacion', 'igual que la observacion', 'idem', 'ver observacion',
      'misma observacion', 'observacion anterior', 'marcar aqui', 'se deja constancia', 'de acuerdo al levantamiento de las', 'levantamiento de las presentes',
      'levantamiento de observaciones', 'sin comentarios'] },
  ],
};
/**
 * v1.423: unas listas { esp|cat, cod?, pal } + lo que suma RI_SUMA_423 (lo que falte, por nombre y por palabra). Pura.
 * base (al poner al dia unas reglas guardadas: las de fabrica de antes): lo que el administrador QUITO de ellas no vuelve, ni por una
 * palabra nueva que lo cubre ("codific" no se suma si quito "codificacion"); y una que el suma solo a las que existen (Topografia,
 * Geotecnia) no se crea si el la borro o la renombro.
 */
function riSuma(lista, suma, clave, base) {
  const out = lista.map(e => Object.assign({}, e, e.cod ? { cod: e.cod.slice() } : {}, { pal: (e.pal || []).slice() }));
  for (const f of suma) {
    const e = out.find(x => riNorm(x[clave]) === riNorm(f[clave]));
    if (!e) { if (f.soloSiExiste) continue; const n = Object.assign({}, f, f.cod ? { cod: f.cod.slice() } : {}, { pal: f.pal.slice() }); delete n.soloSiExiste; out.push(n); continue; }
    const b = base ? base.find(x => riNorm(x[clave]) === riNorm(f[clave])) : null;
    const quito = b ? (b.pal || []).map(riNorm).filter(w => !e.pal.some(x => riNorm(x) === w)) : [];
    const quitoCod = b ? (b.cod || []).map(riNorm).filter(c => !(e.cod || []).some(x => riNorm(x) === c)) : [];
    if (f.cod) { e.cod = e.cod || []; for (const c of f.cod) if (!e.cod.some(x => riNorm(x) === riNorm(c)) && !quitoCod.includes(riNorm(c))) e.cod.push(c); }
    for (const w of f.pal) { const nw = riNorm(w); if (!e.pal.some(x => riNorm(x) === nw) && !quito.some(q => q.startsWith(nw) || nw.startsWith(q))) e.pal.push(w); }
  }
  return out;
}
// Las especialidades de fabrica de la v1.422 (antes de las viales) y las categorias de la v1.421: la base de las de fabrica y, al poner al
// dia unas reglas guardadas, la referencia de lo que el administrador quito (riSuma).
const RI_ESP_422 = [
  { esp: 'Arquitectura', cod: ['AR', 'ARQ'], pal: ['arquitect'] },
  { esp: 'Estructuras', cod: ['ES', 'EST'], pal: ['estructur'] },
  { esp: 'Instalaciones sanitarias', cod: ['IS', 'IISS', 'SAN'], pal: ['sanitari', 'iiss', 'agua potable', 'desague', 'drenaje pluvial'] },
  { esp: 'Instalaciones eléctricas', cod: ['IE', 'IIEE', 'ELE'], pal: ['electric', 'iiee'] },
  { esp: 'Instalaciones mecánicas', cod: ['IM', 'IIMM', 'MEC', 'HVAC'], pal: ['mecanic', 'iimm', 'climatizacion', 'hvac', 'aire acondicionado', 'ventilacion'] },
  { esp: 'Comunicaciones', cod: ['IC', 'COM', 'TIC', 'TEL'], pal: ['comunicacion', 'telecomunicacion', 'cableado estructurado', 'tic'] },
  { esp: 'Gases medicinales', cod: ['GM', 'GAS'], pal: ['gases', 'gas medicinal'] },
  { esp: 'Seguridad y evacuación', cod: ['SEG', 'SCI', 'ACI', 'EVA'], pal: ['seguridad', 'evacuacion', 'incendio', 'senaletica'] },
  { esp: 'Equipamiento', cod: ['EQ', 'EQP'], pal: ['equipamiento', 'equipo medico', 'equipos medicos', 'mobiliario'] },
  { esp: 'BIM', cod: ['BIM'], pal: ['bim', 'coordinacion bim'] },
  { esp: 'Topografía', cod: ['TOP'], pal: ['topograf'] },
  { esp: 'Geotecnia', cod: ['GEO'], pal: ['geotecn', 'mecanica de suelos'] },
  { esp: 'Costos y presupuestos', cod: ['COS'], pal: ['costo', 'presupuesto', 'metrado'] },
  { esp: 'Impacto ambiental', cod: ['AMB'], pal: ['ambiental'] },
  { esp: 'Planificación', cod: ['PLN'], pal: ['planificacion', 'cronograma', 'programacion'] },
];
const RI_CAT_421 = [
  { cat: 'Contractuales', pal: ['contrato', 'contractual', 'contratante', 'clausula', 'seccion s', 'vol. 2', 'volumen 2', 'anexo', 'eir', 'bep', 'loin', 'terminos de referencia', 'tdr',
    'penalidad', 'multa', 'plazo', 'ajuste de programa', 'incumpl', 'no procedera', 'exige', 'establece expresamente', 'vinculante', 'en cumplimiento', 'requisitos de intercambio'] },
  { cat: 'Planimétricas', pal: ['membrete', 'rotulo', 'cajetin', 'tipo de letra', 'tipografia', 'tamano de letra', 'tamano de texto', 'escala', 'leyenda', 'cota', 'acot', 'nomenclatura',
    'expresion grafica', 'grafic', 'simbolog', 'achurado', 'layer', 'norte', 'ortograf', 'texto', 'etiqueta', 'legib', 'identificar los elementos', 'diferenci', 'codificacion', 'lamina', 'formato'] },
  { cat: 'Diseño', pal: ['diseno', 'disenar', 'redisen', 'dimensionamiento', 'redimension', 'calculo', 'calcular', 'reubic', 'redistrib', 'distribucion', 'adicionar', 'agregar', 'incorporar',
    'ampliar', 'junta', 'red de', 'tuberia', 'caudal', 'presion', 'ventilacion', 'iluminacion', 'carga', 'capacidad', 'pendiente', 'diametro', 'sistema de', 'ambiente', 'nts', 'rne',
    'norma tecnica', 'interferencia', 'compatibiliz'] },
];
// Los codigos que suma la v1.423: se buscan DESPUES de las palabras (riEspDeTexto, riEspDoc)
const RI_COD_423 = new Set(RI_SUMA_423.especialidades.flatMap(e => e.cod || []).map(c => String(c).toUpperCase()));
const RI_REGLAS_BASE = {
  version: 2,
  // En orden: gana la primera que coincida. Evidencia, de mas a menos fuerte: extension, codigo (del nombre y despues de las
  // carpetas), palabra (nombre, descripcion o carpeta) y, al final, la extension de respaldo (v1.434: un PDF sin otra señal ya NO es plano).
  tipos: [
    { tipo: 'Modelos', ext: ['rvt', 'nwd', 'nwc', 'nwf', 'ifc', 'dgn'], cod: ['M3', 'M2', 'MOD', 'MBM', 'CM'], pal: ['modelo', 'federado'], extResp: [] },
    { tipo: 'Cronograma', ext: ['mpp', 'xer'], cod: ['CRO', 'CRN', 'PG'], pal: ['cronograma', 'programacion de obra', 'diagrama de gantt', 'gantt'], extResp: [] },
    { tipo: 'Memorias', ext: [], cod: ['MD', 'MC', 'MEM'], pal: ['memoria'], extResp: [] },
    { tipo: 'Informes', ext: [], cod: ['RP', 'IN', 'INF'], pal: ['informe', 'reporte'], extResp: ['doc', 'docx'] },
    { tipo: 'Especificaciones técnicas', ext: [], cod: ['SP', 'ET', 'EETT', 'ESP'], pal: ['especificacion'], extResp: [] },
    { tipo: 'Metrados y presupuesto', ext: [], cod: ['MT', 'MET', 'BQ', 'PPTO'], pal: ['metrado', 'presupuesto'], extResp: [] },
    // v1.434 (Erick, 02/11/2026, Otuzco: "me indicas planos, pero son planes en su mayoria... no ha ingresado ningun plano"): los PLANES
    // (de trabajo, de manejo ambiental, de ejecucion BIM...) eran "Planos" (por el codigo PL/PLA, que tambien se usa para planos, o por ser
    // PDF). "plan" va entre comillas: la palabra ENTERA (no encuentra "plano", "planta" ni "planificacion"). `nombre`: las palabras que, en el
    // NOMBRE o la descripcion del documento, deciden ANTES que los codigos (si las de un solo tipo coinciden).
    { tipo: 'Planes', ext: [], cod: ['BEP', 'PEB'], pal: ['"plan"', '"planes"'], extResp: [], nombre: ['"plan"', '"planes"'] },
    // v1.434: un PDF SIN ninguna otra señal ya no se da por plano (en Otuzco, los planes y estudios en PDF salian "Planos"): queda en "Otros",
    // y la lista "Lo que las reglas no reconocieron" lo nombra para agregarle su codigo o su palabra. Los .dwf/.dwfx (formatos de plano), si.
    { tipo: 'Planos', ext: ['dwg', 'dxf'], cod: ['DR', 'PL', 'PLA', 'LAM'], pal: ['plano', 'lamina'], extResp: ['dwf', 'dwfx'], nombre: ['plano', 'lamina'] },
  ],
  // Codigos: exactos (en el titulo corto, la Disciplina, el nombre del archivo o sus carpetas -"02.04.02_AR"-). Palabras: al
  // comienzo de una palabra, sin tildes ni mayusculas.
  // v1.423: + las de obras viales e infraestructura, al final (RI_SUMA_423)
  especialidades: riSuma(RI_ESP_422, RI_SUMA_423.especialidades, 'esp'),
  espVersion: 2,   // v1.423: (unas reglas guardadas antes no traen las de obras viales: se suman solas)
  // Sinonimos para la agrupacion: una linea por grupo de palabras que, en una incidencia, dicen lo mismo
  sinonimos: [
    ['interferencia', 'choque', 'colision', 'cruce', 'cruza', 'conflicto', 'superposicion', 'traslape'],
    ['rotulo', 'membrete', 'cajetin'],
    ['cota', 'acotar', 'acota', 'dimension', 'dimensiones', 'medida'],
    ['fuga', 'filtracion', 'goteo'],
    ['compatibilizacion', 'compatibilizar', 'coordinacion', 'coordinar'],
    ['pasillo', 'corredor', 'circulacion'],
    ['tuberia', 'tubo'],
    ['luminaria', 'lampara'],
    ['climatizacion', 'hvac'],
  ],
  // v1.421: las CATEGORIAS de las incidencias (de un grupo). v1.423 (Erick, 27/10/2026: "segrega mejor"): cinco, con
  // "Criterio constructivo" (obra en ejecucion) y "Otros" con sus propias frases (remisiones a otra observacion, textos sin
  // contenido). Cada palabra o frase suma tantos puntos como palabras tiene (hasta 3: lo especifico pesa mas); gana la que
  // mas suma; a igualdad: Contractuales, Criterio constructivo, Planimetricas, Diseno. "Otros" gana si suma tanto como la mejor.
  // Sin ninguna: "Otros". Al comienzo de una palabra, sin tildes ni mayusculas.
  // (las de la v1.421 + RI_SUMA_423)
  categorias: riSuma(RI_CAT_421, RI_SUMA_423.categorias, 'cat'),
  catVersion: 2,   // v1.423: (unas reglas guardadas antes traen tres categorias: se suman las nuevas y sus palabras)
  cercania: 0.5,    // chinchetas "en el mismo lugar": a menos de este % del tamaño de la zona con chinchetas de esa vista u hoja
  similitud: 40,    // descripciones parecidas: a partir de este % de parecido (coseno de sus raices pesadas por lo raras que son)
  tiposVersion: 2,   // v1.434: (unas reglas guardadas antes no traen "Planes" ni las palabras del nombre: se suman solas, riTiposAlDia)
};
const RI_SIN = { tipo: '(sin archivo ubicado)', esp: '(sin especialidad)' };
const RI_RAZONES = { descripcion: 'Descripción igual o parecida', elemento: 'Mismo elemento', lugar: 'Chinchetas cercanas' };
const RI_DIM = { tipo: 'tipo de documento', esp: 'especialidad', grupo: 'grupo de incidencias', cat: 'categoría' };   // (las dimensiones del tablero; v1.421: + categoria)
// v1.421: las cuatro categorias (en este orden), su codigo guardado y su color (el mismo en el grafico, la tabla y los chips)
// v1.423: + "Criterio constructivo" (codigo K): las observaciones de la obra en ejecucion (Yungay, IREN Sur)
const RI_CATS = ['Contractuales', 'Planimétricas', 'Diseño', 'Criterio constructivo', 'Otros'];
const RI_CAT_COD = { Contractuales: 'C', 'Planimétricas': 'P', 'Diseño': 'D', 'Criterio constructivo': 'K', Otros: 'O' }, RI_COD_CAT = { C: 'Contractuales', P: 'Planimétricas', D: 'Diseño', K: 'Criterio constructivo', O: 'Otros' };
const RI_CAT_COLOR = { Contractuales: '#4f8fe6', 'Planimétricas': '#e8b04a', 'Diseño': '#9a7be0', 'Criterio constructivo': '#d9653f', Otros: '#7d8b98' };
const RI_CAT_DESEMPATE = ['Contractuales', 'Criterio constructivo', 'Planimétricas', 'Diseño'];   // v1.423: a igualdad de puntos

/* =========================== lo puro: textos =========================== */
function riSinTildes(s) { return String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, ''); }
function riNorm(s) { return riSinTildes(s).toLowerCase().replace(/\s+/g, ' ').trim(); }
function riEsc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function riExt(n) { const m = /\.([a-z0-9]{1,6})$/i.exec(String(n || '').trim()); return m ? m[1].toLowerCase() : ''; }
function riSinExt(n) { return String(n || '').replace(/\.[a-z0-9]{1,6}$/i, ''); }
/** Los codigos (en mayusculas, sin tildes) de un texto: lo que separan guiones, puntos, guiones bajos, espacios... Pura. */
function riCodigosDe(s) { const out = new Set(); for (const t of riSinTildes(s).toUpperCase().split(/[^A-Z0-9]+/)) if (t) out.add(t); return out; }
function riRe(p) {
  const s = String(p == null ? '' : p).trim(), entera = /^".+"$/.test(s);   // v1.434: "plan" entre comillas: la palabra entera
  return new RegExp('(^|[^a-z0-9])' + riNorm(riSinComillas(s)).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + (entera ? '(?![a-z0-9])' : ''));
}
/** v1.434: una palabra de las reglas sin sus comillas ("plan" -> plan). Pura. */
function riSinComillas(p) { const s = String(p == null ? '' : p).trim(); return /^".+"$/.test(s) ? s.slice(1, -1) : s; }
function riCapital(s) { const t = String(s || '').trim().replace(/\s+/g, ' '); return t ? t.charAt(0).toUpperCase() + t.slice(1) : ''; }

/** Las reglas listas para usar (expresiones compiladas, sinonimos). Unas reglas guardadas antes de la v1.409 (version 1)
 *  traen otro "similitud" (era otra medida): se usa el de fabrica. Pura. */
function riPrepara(reglas) {
  const r = reglas && Array.isArray(reglas.tipos) && reglas.tipos.length ? reglas : RI_REGLAS_BASE;
  const up = (a) => new Set((a || []).map(x => riSinTildes(x).toUpperCase().trim()).filter(Boolean));
  const lo = (a) => new Set((a || []).map(x => String(x || '').toLowerCase().replace(/^\./, '').trim()).filter(Boolean));
  const v2 = +r.version >= 2;
  return {
    fuente: r,
    tipos: riTiposAlDia(r).map(t => ({ tipo: t.tipo, ext: lo(t.ext), cod: up(t.cod), pal: (t.pal || []).filter(Boolean).map(riRe), extResp: lo(t.extResp), nombre: (t.nombre || []).filter(Boolean).map(riRe) })),   // v1.434: al dia, + nombre
    // v1.423: los codigos de siempre (cod) y los que suma la v1.423 (codN: van DESPUES de las palabras, para no cambiar lo que ya se
    // clasificaba: "SE-TRF-01" de la carpeta IE sigue en electricas); y cada palabra normalizada (una frase que la contiene, la desplaza)
    esps: riEspsAlDia(r).map(e => { const c = up(e.cod); return { esp: e.esp, cod: new Set([...c].filter(x => !RI_COD_423.has(x))), codN: new Set([...c].filter(x => RI_COD_423.has(x))),
      pal: (e.pal || []).filter(Boolean).map(p => ({ re: riRe(p), w: riNorm(riSinComillas(p)) })) }; }),   // v1.434: (sin las comillas de una palabra entera)
    sinonimos: riMapaSinonimos(Array.isArray(r.sinonimos) ? r.sinonimos : (v2 ? [] : RI_REGLAS_BASE.sinonimos)),
    cats: riCatsPrepara(riCatsAlDia(r)),   // v1.421; v1.423: al dia
    cercania: isFinite(+r.cercania) && +r.cercania > 0 ? Math.min(20, Math.max(0.01, +r.cercania)) : RI_REGLAS_BASE.cercania,
    similitud: v2 && isFinite(+r.similitud) && +r.similitud > 0 ? Math.min(100, Math.max(20, +r.similitud)) : RI_REGLAS_BASE.similitud,
  };
}

/**
 * v1.423: las especialidades de unas reglas, al dia. Unas guardadas antes de la v1.423 (sin espVersion) no traen las de obras
 * viales: se suman (las que falten por nombre) y, a las que ya estaban, sus codigos y palabras nuevos. Lo que el administrador
 * escribio no se quita. Pura.
 */
function riEspsAlDia(r) {
  const g = Array.isArray(r && r.especialidades) && r.especialidades.length ? r.especialidades : RI_REGLAS_BASE.especialidades;
  if (g === RI_REGLAS_BASE.especialidades || +(r && r.espVersion) >= 2) return g;
  return riSuma(g.map(e => ({ esp: e.esp, cod: (e.cod || []).slice(), pal: (e.pal || []).slice() })), RI_SUMA_423.especialidades, 'esp', RI_ESP_422);   // (solo lo que suma la v1.423)
}
/**
 * v1.434: los tipos de documento de unas reglas, al dia. Unas guardadas antes de la v1.434 (sin tiposVersion) no traen "Planes" ni las
 * palabras que deciden por el nombre: "Planes" entra justo antes de "Planos" (si no hay ya un tipo con ese nombre), "Planos" recibe sus
 * palabras del nombre (si no tiene) y deja de tomar el PDF sin otra señal. Lo demas que escribio el administrador no se toca. Pura.
 */
function riTiposAlDia(r) {
  const g = r && Array.isArray(r.tipos) && r.tipos.length ? r.tipos : RI_REGLAS_BASE.tipos;
  if (g === RI_REGLAS_BASE.tipos || +(r && r.tiposVersion) >= 2) return g;
  const out = g.map(t => Object.assign({}, t));
  const fab = (n) => RI_REGLAS_BASE.tipos.find(t => t.tipo === n);
  const iPlanos = out.findIndex(t => riNorm(t.tipo) === 'planos');
  if (iPlanos >= 0 && !(out[iPlanos].nombre || []).length) out[iPlanos].nombre = fab('Planos').nombre.slice();
  if (iPlanos >= 0) out[iPlanos].extResp = (out[iPlanos].extResp || []).filter(e => String(e).toLowerCase().replace(/^\./, '') !== 'pdf');   // (un PDF sin otra señal ya no es plano)
  if (!out.some(t => riNorm(t.tipo) === 'planes')) { const f = fab('Planes'), n = Object.assign({}, f, { cod: f.cod.slice(), pal: f.pal.slice(), nombre: f.nombre.slice() }); if (iPlanos >= 0) out.splice(iPlanos, 0, n); else out.push(n); }
  return out;
}
/** v1.423: las categorias de unas reglas, al dia (como riEspsAlDia: las de antes de la v1.423 suman SOLO lo de RI_SUMA_423). Pura. */
function riCatsAlDia(r) {
  const g = Array.isArray(r && r.categorias) && r.categorias.length ? r.categorias : null;
  if (!g) return RI_REGLAS_BASE.categorias;
  if (+(r && r.catVersion) >= 2) return g;
  return riSuma(g.map(c => ({ cat: c.cat, pal: (c.pal || []).slice() })), RI_SUMA_423.categorias, 'cat', RI_CAT_421);
}
/** v1.421: las categorias de las reglas, compiladas (solo las conocidas, en el orden de RI_CATS). v1.423: con "Otros" (sus frases)
 *  y el peso de cada palabra o frase (cuantas palabras tiene, hasta 3). Pura. */
function riCatsPrepara(lista) {
  const por = Object.create(null); for (const c of lista || []) if (c && RI_CATS.includes(c.cat)) por[c.cat] = c;
  return RI_CATS.map(k => ({ cat: k, pal: ((por[k] || {}).pal || []).filter(Boolean).map(w => {
    const n = riNorm(riSinComillas(w)), tok = n.split(' ').filter(Boolean);   // v1.434: (sin las comillas de una palabra entera)
    // (una frase que termina en una letra suelta, como "seccion s", es un codigo: "Seccion S360"; la letra va seguida de un numero y no suma peso)
    const re = /\s[a-z]$/.test(n) ? new RegExp(riRe(w).source + '(?=\\d)') : riRe(w);
    return { w: String(w).trim(), n, re, peso: Math.max(1, Math.min(3, tok.filter(t => t.length > 1).length)) };
  }) }));
}
/**
 * v1.423: la categoria AUTOMATICA de un texto, con su sustento: { cat, pal (las palabras o frases que la deciden), pts }. Cada
 * palabra o frase que aparece suma su peso; gana la que mas suma (a igualdad: RI_CAT_DESEMPATE). "Otros" (remisiones a otra
 * observacion, textos sin contenido como "marcar aqui") gana si suma tanto como la mejor. Sin ninguna coincidencia, "Otros". Pura.
 */
function riCatDetalle(t, P) {
  const n = riNorm(t); if (!n) return { cat: 'Otros', pal: [], pts: 0 };
  const pts = Object.create(null), pal = Object.create(null);
  for (const c of (P && P.cats) || []) {
    // (cada tramo del texto suma una sola vez: "ver observacion anterior" no cuenta "ver observacion" y "observacion anterior"; manda la de mas peso)
    const hall = [];
    for (let i = 0; i < c.pal.length; i++) { const p = c.pal[i]; if (!n.includes(p.n)) continue; const m = p.re.exec(n); if (m) { const a = m.index + (m[1] || '').length; hall.push({ p, i, a, b: a + p.n.length }); } }   // (includes: el atajo rapido)
    let k = 0; const usados = [];
    if (hall.length > 1) hall.sort((x, y) => y.p.peso - x.p.peso || (y.b - y.a) - (x.b - x.a) || x.i - y.i);
    for (const h of hall) { if (usados.some(u => h.a < u.b && u.a < h.b)) continue; usados.push(h); k += h.p.peso; }
    if (usados.length > 1) usados.sort((x, y) => x.i - y.i);
    pts[c.cat] = k; pal[c.cat] = usados.map(h => h.p.w);
  }
  let mejor = '', max = 0;
  for (const k of RI_CAT_DESEMPATE) if ((pts[k] || 0) > max) { max = pts[k]; mejor = k; }
  if ((pts.Otros || 0) > 0 && pts.Otros >= max) return { cat: 'Otros', pal: pal.Otros, pts: pts.Otros };
  return mejor ? { cat: mejor, pal: pal[mejor], pts: max } : { cat: 'Otros', pal: [], pts: 0 };
}
/** v1.421: la categoria AUTOMATICA de un texto (v1.423: la de riCatDetalle). Pura. */
function riCatDeTexto(t, P) { return riCatDetalle(t, P).cat; }
/** v1.421: la categoria automatica de un grupo: la mas frecuente entre sus incidencias sin contar "Otros" (a igualdad, la primera
 *  de la lista); si todas son "Otros", "Otros". Pura. */
function riCatMayoria(lista) {
  const n = Object.create(null); for (const c of lista) if (c && c !== 'Otros') n[c] = (n[c] || 0) + 1;
  let mejor = 'Otros', max = 0; for (const c of RI_CATS) if ((n[c] || 0) > max) { max = n[c]; mejor = c; }
  return mejor;
}
/** v1.421: la clave de una descripcion (la misma del servidor, clasifClave). Pura. */
function riCatClave(t) { return String(t == null ? '' : t).replace(/\s+/g, ' ').trim(); }

/* =========================== lo puro: clasificar =========================== */
/** El tipo de documento de un archivo del reporte ({ nombre, desc, ruta }): { tipo, por }. Pura. */
function riTipoDoc(fila, P) {
  if (!fila) return { tipo: RI_SIN.tipo, por: '' };
  const ext = riExt(fila.nombre), capas = riCapas(fila);
  const txt = riNorm([riSinExt(fila.nombre), fila.desc || '', String(fila.ruta || '').replace(/[/_]/g, ' ')].join(' '));
  for (const t of P.tipos) if (ext && t.ext.has(ext)) return { tipo: t.tipo, por: 'extension .' + ext };
  // v1.434: lo que dice el NOMBRE (o la descripcion) del propio documento decide antes que los codigos: "Plan de trabajo" es un plan aunque
  // su codigo sea PL o PLA. Solo si coinciden las palabras de UN tipo ("Plano del plan de desvios": de dos, se sigue como siempre).
  { const nom = riNorm([riSinExt(fila.nombre), fila.desc || ''].join(' ')), dec = (P.tipos || []).filter(t => (t.nombre || []).some(re => re.test(nom)));
    if (dec.length === 1) return { tipo: dec[0].tipo, por: 'nombre' }; }
  for (const cods of capas) for (const t of P.tipos) for (const c of t.cod) if (cods.has(c)) return { tipo: t.tipo, por: 'codigo ' + c };
  for (const t of P.tipos) for (const re of t.pal) if (re.test(txt)) return { tipo: t.tipo, por: 'palabra' };
  for (const t of P.tipos) if (ext && t.extResp.has(ext)) return { tipo: t.tipo, por: 'respaldo .' + ext };
  return { tipo: 'Otros', por: '' };
}
/** Los codigos de un archivo por capas: los de su nombre y despues los de cada carpeta, de la mas honda a la mas alta. Pura. */
function riCapas(fila) { return [riCodigosDe(riSinExt(fila.nombre))].concat(String(fila.ruta || '').split('/').filter(Boolean).reverse().map(riCodigosDe)); }
/** Un texto corto (3 palabras o menos): ahi un codigo ("ES", "IE") es un codigo y no una palabra suelta ("si es muro"). Pura. */
function riCorto(s) { return String(s || '').trim().split(/\s+/).length <= 3; }
/** La especialidad que nombra un texto (titulo, Disciplina, carpeta): '' si ninguna regla la reconoce. conCodigos=false:
 *  solo por palabras (un texto largo). Pura. */
function riEspDeTexto(t, P, conCodigos) {
  const s = String(t || '').trim(); if (!s) return '';
  const n = riNorm(s);
  const cods = conCodigos !== false ? riCodigosDe(s) : null;
  if (cods) for (const e of P.esps) for (const c of e.cod) if (cods.has(c)) return e.esp;
  const w = riEspPorPalabras(n, P); if (w || !cods) return w;
  for (const e of P.esps) for (const c of e.codN || []) if (cods.has(c)) return e.esp;   // v1.423: los codigos nuevos, al final
  return '';
}
/** La especialidad por las PALABRAS de un texto ya normalizado: la primera de la lista que coincide (como siempre). v1.423: salvo
 *  que otra coincida con una frase que CONTIENE la palabra ganadora ("seguridad vial" desplaza a "seguridad", "mecanica de suelos"
 *  a "mecanic", "cableado estructurado" a "estructur"): la mas especifica. Pura. */
function riEspPorPalabras(n, P) {
  let mejor = '', w = '', reW = null;
  for (const e of P.esps) for (const p of e.pal) {
    if (mejor && !(p.w.length > w.length && p.w.includes(w) && reW.test(p.w))) continue;   // (la contiene al comienzo de una palabra: "tic" no esta en "senaletica")
    if (p.re.test(n)) { mejor = e.esp; w = p.w; reW = p.re; }
  }
  return mejor;
}
/** La especialidad de un documento: por los codigos de su nombre y, si no, de sus carpetas (de la mas honda a la mas
 *  alta) y, si no, por las palabras. Pura. */
function riEspDoc(fila, P) {
  if (!fila) return '';
  const capas = riCapas(fila);
  for (const cods of capas) for (const e of P.esps) for (const c of e.cod) if (cods.has(c)) return e.esp;
  const w = riEspPorPalabras(riNorm([String(fila.ruta || '').replace(/[/_]/g, ' '), riSinExt(fila.nombre), fila.desc || ''].join(' ')), P); if (w) return w;
  for (const cods of capas) for (const e of P.esps) for (const c of e.codN || []) if (cods.has(c)) return e.esp;   // v1.423: los codigos nuevos, al final
  return '';
}
/** La especialidad que dice el TITULO ("ANIN-Ingenieria Seguridad Ante Incendio" -> Seguridad y evacuacion; "ARQ-023 ..." ->
 *  Arquitectura). sinRegla: "ANIN-<algo que ninguna regla reconoce>" (se usa tal cual). Pura. */
function riEspAutor(titulo, P) {
  const t = String(titulo || '').trim(); if (!t) return { esp: '', crudo: '' };
  const m = /^\s*([A-Za-z]{2,12})\s*-\s*(.+)$/.exec(t);
  if (m) {
    const resto = m[2].trim();
    const e = riEspDeTexto(m[1], P) || riEspDeTexto(resto, P, riCorto(resto));
    if (e) return { esp: e, crudo: resto };
    return { esp: riCapital(resto.slice(0, 40)), crudo: resto, sinRegla: true };
  }
  return { esp: riEspDeTexto(t, P, riCorto(t)), crudo: t };
}
/**
 * La ESPECIALIDAD de una incidencia (una sola, la que la coloco): la del titulo; si el titulo no la dice, el campo Disciplina.
 * v1.423 (Erick, 27/10/2026: en la matriz salian "EMS", "Planos", "% Pasa"... "eso debe corresponder a una especialidad"): un
 * valor del titulo o de la Disciplina que NINGUNA regla reconoce ya no se usa tal cual (noRec lo guarda, para decirlo); se toma
 * la del DOCUMENTO (los codigos de su nombre y sus carpetas, o sus palabras) y, si tampoco, la de su PORTADA (portada(fila):
 * lo leido de la primera pagina, guardado para todos). Si nada la dice: "(sin especialidad)". Pura.
 */
function riEspecialidad(x, fila, P, portada) {
  const au = riEspAutor(x.ti, P);
  if (au.esp && !au.sinRegla) return { esp: au.esp, por: 'título' };
  const di = String(x.di || '').trim(), diOk = !!di && di !== '(en blanco)';
  const eDi = diOk ? riEspDeTexto(di, P, riCorto(di)) : '';
  if (eDi) return { esp: eDi, por: 'disciplina' };
  const noRec = [au.sinRegla ? riCapital(String(au.crudo || '').slice(0, 40)) : '', diOk ? riCapital(di.slice(0, 40)) : ''].filter(Boolean);
  const ed = riEspDoc(fila, P);
  if (ed) return { esp: ed, por: 'documento', noRec };
  const pt = fila && typeof portada === 'function' ? riPortadaEsp(portada(fila), P) : null;
  if (pt && pt.esp) return { esp: pt.esp, por: 'portada del documento', linea: String(pt.linea || ''), noRec };
  return { esp: RI_SIN.esp, por: '', noRec, portadaLeida: !!pt };
}
/** v1.423: la especialidad de una portada guardada ({ texto: lo leido de su primera pagina }), con las reglas VIGENTES (si cambian, se
 *  vuelve a decidir; lo leido no se vuelve a bajar). Se recuerda por portada y reglas. -> { esp, linea } o null (no se leyo). Pura. */
const RI_PORT_ESP = typeof WeakMap === 'function' ? new WeakMap() : null;
function riPortadaEsp(pt, P) {
  if (!pt || typeof pt !== 'object') return null;
  if (typeof pt.texto !== 'string') return { esp: String(pt.esp || ''), linea: String(pt.linea || '') };
  const m = RI_PORT_ESP && RI_PORT_ESP.get(pt); if (m && m.P === P) return m.r;
  const r = riEspDePortada(pt.texto, P);
  if (RI_PORT_ESP) RI_PORT_ESP.set(pt, { P, r });
  return r;
}
/** v1.423: lo que se guarda de una portada: sus lineas (lo rotulado primero: "ESPECIALIDAD: ...", y la que le sigue), hasta 2.000
 *  letras. Pura. */
function riPortadaRecorta(texto) {
  const lineas = String(texto || '').split(/\n+/).map(l => l.replace(/\s+/g, ' ').trim().slice(0, 120)).filter(l => /[a-zA-ZÀ-ÿ]{2}/.test(l));
  const rot = /^(especialidad|disciplina|estudio|volumen\s+[ivxlc\d]+)\b/i, pri = new Set();
  lineas.forEach((l, i) => { if (rot.test(riSinTildes(l))) { pri.add(i); if (i + 1 < lineas.length) pri.add(i + 1); } });
  const orden = [...pri].sort((a, b) => a - b).concat(lineas.map((_, i) => i).filter(i => !pri.has(i)));
  let out = '';
  for (const i of orden) { const l = lineas[i]; if (out.length + l.length + 1 > 2000) break; out += (out ? '\n' : '') + l; }
  return out;
}
/** v1.423: la clave de un archivo del reporte (la del visor: dfClaveFila): su linaje o la de su version. Pura. */
function riClaveDoc(f) { return (f && (f.k || String(f.tipUrn || '').replace(/\?.*$/, '').split(':').pop().replace(/^vf\./, ''))) || ''; }
/**
 * v1.423: la especialidad que dice la PORTADA de un documento (el texto de su primera pagina): primero lo rotulado
 * ("ESPECIALIDAD: ...", "DISCIPLINA: ...", "ESTUDIO DE ...", "VOLUMEN ... - ..."), despues la especialidad que mas se repite
 * (dos veces o mas, y mas que la segunda). -> { esp, linea } (linea: lo que la decide) o { esp: '' }. Pura.
 */
function riEspDePortada(texto, P) {
  const lineas = String(texto || '').split(/\n+/).map(l => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const rot = /^(especialidad|disciplina|estudio de|estudio|volumen\s+[ivxlc\d]+)\b\s*[:.\-–—]?\s*(.{3,})?$/i;   // (sin valor: el rotulo solo en su linea y el valor en la siguiente; un valor largo se corta a 90)
  for (let i = 0; i < lineas.length; i++) {
    const m = rot.exec(riSinTildes(lineas[i]));
    if (!m) continue;
    const resto = (m[2] || (lineas[i + 1] || '')).slice(0, 90);
    const e = riEspDeTexto(resto, P, riCorto(resto)) || riEspDeTexto(m[0], P, false);
    if (e) return { esp: e, linea: lineas[i].slice(0, 120) };
  }
  const n = Object.create(null), donde = Object.create(null);
  for (const l of lineas) { const e = riEspDeTexto(l, P, riCorto(l)); if (e) { n[e] = (n[e] || 0) + 1; if (!donde[e]) donde[e] = l.slice(0, 120); } }
  const orden = Object.keys(n).sort((a, b) => n[b] - n[a]);
  if (orden.length && n[orden[0]] >= 2 && (orden.length === 1 || n[orden[0]] > n[orden[1]])) return { esp: orden[0], linea: donde[orden[0]] };
  return { esp: '', linea: '' };
}
/**
 * Cada incidencia con lo que hace falta: su archivo (fila del reporte), su tipo de documento, su especialidad y su
 * documento (clave, para el lugar). ubica: Map(incidencia -> fila), la del visor. Pura.
 */
function riClasifica(incs, ubica, P, portada) {
  return (incs || []).map((x, i) => {
    let fila = ubica && ubica.get ? ubica.get(x) || null : null;
    if (!fila && riExt(x.doc)) fila = { nombre: x.doc, ruta: '', desc: '' };   // sin el archivo en el reporte, por el nombre del documento vinculado
    const td = riTipoDoc(fila, P), es = riEspecialidad(x, fila, P, portada);
    return { i, x, fila, tipo: td.tipo, tipoPor: td.por, esp: es.esp, espPor: es.por, espLinea: es.linea || '', espNoRec: es.noRec || [], portadaLeida: !!es.portadaLeida, k: x.du ? 'u:' + x.du : (x.doc ? 'n:' + riNorm(x.doc) : '') };   // v1.423
  });
}

/* =========================== lo puro: el texto de las descripciones =========================== */
// Palabras que no dicen de QUE trata una incidencia (articulos, preposiciones, las formulas "se observa que...", "se solicita
// al consultor...", los verbos de pedido, "incluir el detalle de..."). Lo demas pesa segun lo raro que es en el proyecto (TF-IDF).
const RI_VACIAS = new Set(('a al ante bajo con contra de del desde durante e el en entre hacia hasta la las le les lo los mediante o para por ' +
  'pues que se segun si sin sobre su sus tras u un una unas uno unos y ya no ni es son esta estan este esta estos estas esto eso ese esa esos esas ' +
  'aquel dicho dicha dichos dichas cual cuales cuando donde como muy mas menos tambien ademas asi pero sino aun solo debe deben deberia deberan ' +
  'sera seran ser fue han ha hay haber tiene tienen tener cada otro otra otros otras mismo misma mismos mismas todo toda todos todas puede pueden ' +
  'favor revisar revise revisarse corregir corrija corregirse verificar verifique verificarse indicar indique indica indicarse incluir incluya ' +
  'considerar considere precisar precise aclarar aclare solicita solicitar solicito solicitamos sirvase subsanar subsane levantar levante ' +
  'observa observar observado observacion observaciones aprecia apreciar evidencia evidenciar visualiza visualizar nota notar muestra mostrar ' +
  'consultor contratista proyectista especialista incidencia incidencias documento respecto acuerdo caso parte lugar forma manera referencia ' +
  'presenta presentar realizar hacer hace existe existen vez veces falta faltan faltante faltantes faltaria omite omision agregar anadir completar ' +
  'complementar actualizar modificar cambiar colocar considera considerado considerada incompleto incompleta incompletos correcto correcta ' +
  'adecuado adecuada debido necesario necesaria requiere tomar cuenta detalle detalles detallar detallado detallada').split(' '));
// Terminaciones que se quitan para quedarse con la raiz (sin tildes, de la mas larga a la mas corta): "aislamiento" y
// "aislado" -> "aisl"; "acustica" y "acustico" -> "acustic"; "instalaciones" -> "instal". Siempre deja 4 letras o mas.
const RI_SUFIJOS = ['amientos', 'imientos', 'aciones', 'iciones', 'uciones', 'amiento', 'imiento', 'acion', 'icion', 'ucion', 'idades', 'mente', 'idad',
  'ables', 'ibles', 'able', 'ible', 'istas', 'ista', 'ados', 'idos', 'adas', 'idas', 'ando', 'iendo', 'ante', 'ente', 'icos', 'icas', 'ales',
  'ado', 'ido', 'ada', 'ida', 'ico', 'ica', 'al', 'ar', 'er', 'ir', 'an', 'en', 'os', 'as', 'o', 'a', 'e'];
/** La raiz de una palabra (sin tildes, en minusculas). Pura. */
function riRaiz(w) {
  let s = String(w || '');
  if (s.length > 4 && s.endsWith('es') && !/[aeiou]es$/.test(s)) s = s.slice(0, -2);
  else if (s.length > 3 && s.endsWith('s') && !s.endsWith('ss')) s = s.slice(0, -1);
  for (let vuelta = 0; vuelta < 2; vuelta++) {   // dos pasadas: "termicamente" -> "termica" -> "term" (como "termico")
    const f = RI_SUFIJOS.find(x => s.length - x.length >= 4 && s.endsWith(x)); if (!f) break; s = s.slice(0, -f.length);
  }
  return s;
}
/** Sinonimos: una linea por grupo de palabras que dicen lo mismo ("fuga, filtracion, goteo"): cada raiz -> una sola raiz
 *  del grupo. Dos lineas con una palabra en comun ("fuga, filtracion" y "filtracion, goteo") son un solo grupo. Pura. */
function riMapaSinonimos(lineas) {
  const m = new Map();
  for (const l of lineas || []) {
    const ws = (Array.isArray(l) ? l : String(l || '').split(/[,;]+/)).map(x => riSinTildes(x).toLowerCase().trim()).filter(x => /^[a-z0-9]+$/.test(x));
    if (ws.length < 2) continue;
    const rs = ws.map(riRaiz);
    let c = rs[0]; for (const r of rs) if (m.has(r)) { c = m.get(r); break; }
    for (const r of rs) { const v = m.get(r); if (v != null && v !== c) for (const [k, x] of m) if (x === v) m.set(k, c); m.set(r, c); }
  }
  return m;
}
/** Las raices que cuentan de una descripcion (con los codigos juntos: "P-12" -> "p12"; sin palabras vacias). Pura. */
function riRaices(s, sin) {
  const t = riNorm(s).replace(/\b([a-z]{1,3})[-.]?(\d{1,4}[a-z]?)\b/g, '$1$2');
  const out = [];
  for (const w of t.split(/[^a-z0-9]+/)) {
    if (!w || RI_VACIAS.has(w)) continue;
    const dig = /\d/.test(w);
    if (dig ? (w.length < 2 || /^\d{1}$/.test(w)) : w.length < 3) continue;
    let r = dig ? w : riRaiz(w);
    if (sin && sin.has(r)) r = sin.get(r);
    out.push(r);
  }
  return out;
}

/* =========================== lo puro: agrupar las iguales o parecidas =========================== */
const RI_MIN_PINES = 4;     // con menos chinchetas en una vista la escala (el tamano de la zona con chinchetas) no dice nada
const RI_TOPE = 300;        // comparaciones por chincheta (asi nunca se congela)
const RI_COMUN = 0.3;       // una raiz que esta en mas del 30 % de las descripciones no sirve para BUSCAR parecidas (si para comparar)...
const RI_LISTA = 2000;      // ...ni una que esta en mas de 2.000 descripciones distintas (asi nunca se congela con miles de plantillas)
const RI_UNICA = 0.5;       // una palabra que sale en UNA sola incidencia pesa la mitad: aleja (habla de otra cosa), pero no tanto
const RI_VECINAS = 30;      // las parecidas que se guardan de cada descripcion (las mas parecidas)
const RI_PISO = 0.5;        // ...desde la mitad de "similitud" (para que el promedio de un grupo sea justo)
const RI_PROMEDIO = 0.8;    // dos grupos se juntan si EN PROMEDIO se parecen el 80 % de "similitud" (un grupo empieza con dos >= "similitud")
const RI_ADOPTA = 0.85;     // una suelta se suma al grupo a cuyo CONJUNTO se parece (centro de gravedad) desde el 85 % de "similitud"
/** Los parecidos de un conjunto de vectores: para cada uno, sus vecinos (coseno >= piso y al menos dos raices en comun) y
 *  el parecido con cada uno, del mas parecido al menos, hasta "tope". Las candidatas salen de un indice invertido (sin
 *  comparar todas contra todas) y las raices demasiado comunes (en mas de maxLista) no se recorren para BUSCAR, pero si
 *  cuentan en el parecido de las candidatas: el coseno es exacto. Pura. */
function riParecidos(vec, piso, maxLista, tope) {
  const n = vec.length, post = new Map();
  vec.forEach((v, i) => { if (v) for (let k = 0; k < v.t.length; k++) { let l = post.get(v.t[k]); if (!l) post.set(v.t[k], l = { i: [], w: [] }); l.i.push(i); l.w.push(v.w[k]); } });
  // las raices demasiado comunes de cada vector (pocas): se suman despues, solo a las candidatas
  const comunes = vec.map(v => { let m = null; if (v) for (let k = 0; k < v.t.length; k++) if (post.get(v.t[k]).i.length > maxLista) (m || (m = new Map())).set(v.t[k], v.w[k]); return m; });
  const acc = new Float64Array(n), cnt = new Int32Array(n), toc = [], J = new Array(n), S = new Array(n);
  for (let i = 0; i < n; i++) {
    const v = vec[i]; J[i] = []; S[i] = []; if (!v) continue;
    for (let k = 0; k < v.t.length; k++) {
      const l = post.get(v.t[k]); if (l.i.length > maxLista) continue;
      const wi = v.w[k];
      for (let q = 0; q < l.i.length; q++) { const j = l.i[q]; if (j === i) continue; if (cnt[j] === 0) toc.push(j); acc[j] += wi * l.w[q]; cnt[j]++; }
    }
    const ci = comunes[i];
    if (ci) for (let q = 0; q < toc.length; q++) { const j = toc[q], cj = comunes[j]; if (!cj) continue; for (const [t, w] of ci) { const wj = cj.get(t); if (wj !== undefined) { acc[j] += w * wj; cnt[j]++; } } }
    let l = [];
    for (let q = 0; q < toc.length; q++) { const j = toc[q]; if (acc[j] >= piso && cnt[j] >= 2) l.push(j); }
    if (l.length > tope) {   // (solo las "tope" mas parecidas: el corte con un orden numerico, sin ordenar todas)
      const vs = new Float64Array(l.length); for (let q = 0; q < l.length; q++) vs[q] = acc[l[q]];
      vs.sort(); const corte = vs[l.length - tope]; l = l.filter(j => acc[j] >= corte);
    }
    l.sort((a, b) => acc[b] - acc[a] || a - b); if (l.length > tope) l.length = tope;
    J[i] = l; const sv = new Array(l.length); for (let q = 0; q < l.length; q++) sv[q] = acc[l[q]]; S[i] = sv;
    for (const j of toc) { acc[j] = 0; cnt[j] = 0; }
    toc.length = 0;
  }
  return { j: J, s: S };
}
/** Un monticulo (el mayor arriba) de [valor, a, b, versionA, versionB]. */
function riMonticulo() {
  const v = [], a = [], b = [], va = [], vb = [];
  const cambia = (x, y) => { let t = v[x]; v[x] = v[y]; v[y] = t; t = a[x]; a[x] = a[y]; a[y] = t; t = b[x]; b[x] = b[y]; b[y] = t; t = va[x]; va[x] = va[y]; va[y] = t; t = vb[x]; vb[x] = vb[y]; vb[y] = t; };
  const sube = (k) => { while (k > 0) { const p = (k - 1) >> 1; if (v[p] >= v[k]) break; cambia(p, k); k = p; } };
  const baja = (k) => { const n = v.length; for (;;) { const l = 2 * k + 1, r = l + 1; let m = k; if (l < n && v[l] > v[m]) m = l; if (r < n && v[r] > v[m]) m = r; if (m === k) break; cambia(m, k); k = m; } };
  return {
    get size() { return v.length; },
    push(x, p, q, vp, vq) { v.push(x); a.push(p); b.push(q); va.push(vp); vb.push(vq); sube(v.length - 1); },
    pop() { const o = { v: v[0], a: a[0], b: b[0], va: va[0], vb: vb[0] }; const n = v.length - 1; if (n > 0) { v[0] = v[n]; a[0] = a[n]; b[0] = b[n]; va[0] = va[n]; vb[0] = vb[n]; } v.pop(); a.pop(); b.pop(); va.pop(); vb.pop(); if (n > 0) baja(0); return o; },
  };
}
/**
 * Grupos por PROMEDIO de parecido (UPGMA): un grupo empieza con dos descripciones parecidas (>= sim) y despues se juntan
 * primero los dos grupos que mas se parecen EN PROMEDIO (todas contra todas, pesadas por cuantas iguales hay; un par que no
 * es vecino cuenta 0) mientras ese promedio llegue a "umbral". El promedio no encadena: una que se parece a una sola del
 * grupo no arrastra lo suyo. Devuelve el grupo (la raiz) de cada una. Pura.
 */
function riPromedios(ar, peso, sim, umbral) {
  const F = peso.length, W = Float64Array.from(peso), vivo = new Uint8Array(F).fill(1), ver = new Int32Array(F), padre = new Int32Array(F), nb = new Array(F);
  for (let i = 0; i < F; i++) { nb[i] = new Map(); padre[i] = i; }
  const H = riMonticulo();
  for (let i = 0; i < F; i++) { const L = ar.j[i], S = ar.s[i]; for (let q = 0; q < L.length; q++) { const j = L[q]; if (nb[i].has(j)) continue; nb[i].set(j, S[q] * peso[i] * peso[j]); nb[j].set(i, S[q] * peso[i] * peso[j]); if (S[q] >= sim) H.push(S[q], i, j, 0, 0); } }
  while (H.size) {
    const e = H.pop(); if (!vivo[e.a] || !vivo[e.b] || ver[e.a] !== e.va || ver[e.b] !== e.vb) continue;
    let a = e.a, b = e.b; if (nb[a].size < nb[b].size) { const t = a; a = b; b = t; }
    const na = nb[a];
    for (const [x, v] of nb[b]) { if (x === a) continue; na.set(x, (na.get(x) || 0) + v); nb[x].delete(b); }
    na.delete(b); nb[b] = null; vivo[b] = 0; padre[b] = a; W[a] += W[b]; ver[a]++;
    const wa = W[a], va = ver[a];
    for (const [x, v] of na) { nb[x].set(a, v); const p = v / (wa * W[x]); if (p >= umbral) H.push(p, a, x, va, ver[x]); }
  }
  const de = new Int32Array(F); for (let i = 0; i < F; i++) { let r = i; while (padre[r] !== r) r = padre[r]; de[i] = r; }
  return { de };
}
/** Un vector normalizado (raices ordenadas y sus pesos) desde un mapa raiz -> peso. Pura. */
function riVector(m) {
  const e = [...m.entries()];
  let nn = 0; for (const [, p] of e) nn += p * p; nn = Math.sqrt(nn) || 1;
  return { t: e.map(x => x[0]), w: e.map(x => x[1] / nn) };
}
/**
 * Agrupa las incidencias que hablan de LO MISMO, aunque cada especialista lo escriba a su manera:
 *  1) por la DESCRIPCION: cada una es un vector de raices (sin tildes, plurales ni terminaciones; con los sinonimos de las
 *     reglas) pesadas por lo raras que son en el proyecto (TF-IDF; los numeros y codigos pesan poco: "P-12" y "P-13" son el
 *     mismo problema en dos puertas). Las iguales van juntas de una vez. Un grupo empieza con dos parecidas (coseno >=
 *     "similitud" %) y crece juntando primero lo que mas se parece EN PROMEDIO a todo el grupo (RI_PROMEDIO de
 *     "similitud"): lo mismo dicho de varias maneras, sin encadenar temas que no tienen que ver (una que se parece a una
 *     sola del grupo no arrastra lo suyo). Al final, una suelta que se parece al CONJUNTO de un grupo (a su centro de
 *     gravedad, RI_ADOPTA de "similitud") se suma a ese grupo;
 *  2) por el LUGAR, en el mismo documento: el mismo elemento del modelo o chinchetas muy cercanas ("cercania" % de la zona
 *     con chinchetas de esa vista, si tiene RI_MIN_PINES o mas). El mismo elemento suma a un grupo las sueltas de ese
 *     elemento y las chinchetas cercanas suman las sueltas de ese sitio, pero nunca juntan dos grupos de temas distintos
 *     (un grupo por la descripcion o por el mismo elemento).
 * Un grupo tiene 2 incidencias o mas (de una o de varias especialidades). cls: lo de riClasifica. Pura.
 */
function riAgrupa(cls, P) {
  const n = cls.length, sim = P.similitud / 100;
  const padre = new Int32Array(n), conTema = new Uint8Array(n), razon = cls.map(() => new Set());
  for (let i = 0; i < n; i++) padre[i] = i;
  const raiz = (a) => { while (padre[a] !== a) { padre[a] = padre[padre[a]]; a = padre[a]; } return a; };
  const junta = (a, b) => { const ra = raiz(a), rb = raiz(b); if (ra === rb) return true; if (conTema[ra] && conTema[rb]) return false; padre[ra] = rb; conTema[rb] = conTema[ra] | conTema[rb]; return true; };
  // ---- 1) la descripcion. Un codigo o numero que sale en UNA sola incidencia ("P-1234") no cuenta (nombra un caso, no el
  //      problema) y una palabra que sale en una sola pesa RI_UNICA: no separa tanto a dos que dicen lo mismo ----
  const crudas = cls.map(c => riRaices(c.x.d || '', P.sinonimos));
  const df0 = new Map(); crudas.forEach(r => { for (const w of new Set(r)) df0.set(w, (df0.get(w) || 0) + 1); });
  // primero las IGUALES (las mismas raices compartidas): van juntas de una vez
  const firmaDe = new Map(), firmas = [], idx = new Int32Array(n).fill(-1);
  crudas.forEach((r0, i) => {
    const r = r0.filter(w => df0.get(w) > 1 || !/\d/.test(w)); if (new Set(r).size < 2) return;   // (un codigo o numero que sale una sola vez nombra un caso, no el problema)
    const f = [...new Set(r)].sort().join(' ');
    let k = firmaDe.get(f); if (k == null) { k = firmas.length; firmaDe.set(f, k); firmas.push({ r, m: [] }); }
    firmas[k].m.push(i); idx[i] = k;
  });
  const F = firmas.length, df = new Map(), Nd = Math.max(1, firmas.reduce((a, f) => a + f.m.length, 0));
  firmas.forEach(f => { for (const w of new Set(f.r)) df.set(w, (df.get(w) || 0) + f.m.length); });
  const vec = firmas.map(f => {
    const tf = new Map(); for (const w of f.r) tf.set(w, (tf.get(w) || 0) + 1);
    const m = new Map(); for (const [w, c] of tf) m.set(w, (1 + Math.log(c)) * Math.log(1 + Nd / df.get(w)) * (df.get(w) > 1 ? 1 : RI_UNICA));
    return riVector(m);
  });
  // ---- las parecidas: grupos por promedio de parecido y, despues, las sueltas que se parecen al CONJUNTO de un grupo ----
  const maxLista = Math.min(RI_LISTA, Math.max(50, Math.round(Nd * RI_COMUN)));
  const peso = firmas.map(f => f.m.length);
  const ar = riParecidos(vec, sim * RI_PISO, maxLista, RI_VECINAS);
  const T = riPromedios(ar, peso, sim, sim * RI_PROMEDIO);
  const nF = new Map(); for (let f = 0; f < F; f++) nF.set(T.de[f], (nF.get(T.de[f]) || 0) + 1);
  // el centro de gravedad de cada grupo de dos firmas o mas (solo los que hacen falta)
  const cgs = new Map(), miembrosDe = new Map();
  for (let f = 0; f < F; f++) { const t = T.de[f]; if (nF.get(t) < 2) continue; let l = miembrosDe.get(t); if (!l) miembrosDe.set(t, l = []); l.push(f); }
  const cgDe = (t) => { let c = cgs.get(t); if (c) return c; const m = new Map(); for (const k of miembrosDe.get(t)) { const v = vec[k]; for (let q = 0; q < v.t.length; q++) m.set(v.t[q], (m.get(v.t[q]) || 0) + v.w[q] * peso[k]); } const r = riVector(m); c = new Map(r.t.map((x, q) => [x, r.w[q]])); cgs.set(t, c); return c; };
  const de = Int32Array.from(T.de);
  for (let f = 0; f < F; f++) {
    if (nF.get(T.de[f]) > 1) continue;
    const cand = new Set(); for (const j of ar.j[f]) { const t = T.de[j]; if (nF.get(t) > 1) cand.add(t); }
    let mejor = -1, mv = sim * RI_ADOPTA; const v = vec[f];
    for (const t of cand) { const c = cgDe(t); let s = 0; for (let q = 0; q < v.t.length; q++) { const w = c.get(v.t[q]); if (w) s += w * v.w[q]; } if (s >= mv) { mv = s; mejor = t; } }
    if (mejor >= 0) de[f] = mejor;
  }
  const wDe = new Map(); for (let f = 0; f < F; f++) wDe.set(de[f], (wDe.get(de[f]) || 0) + peso[f]);
  const temaDe = new Int32Array(F).fill(-1);
  for (let f = 0; f < F; f++) if (wDe.get(de[f]) > 1) temaDe[f] = de[f];
  const repTema = new Map();
  firmas.forEach((f, k) => {
    const t = temaDe[k]; if (t < 0) return;
    let r = repTema.get(t); if (r == null) { repTema.set(t, f.m[0]); r = f.m[0]; }
    for (const i of f.m) { conTema[raiz(i)] = 1; conTema[i] = 1; }
  });
  firmas.forEach((f, k) => { const t = temaDe[k]; if (t < 0) return; const r = repTema.get(t); for (const i of f.m) { padre[raiz(i)] = raiz(r); razon[i].add('descripcion'); } });
  // la descripcion que representa cada grupo: la que mas se parece a todas las del grupo
  const centro = new Map();
  for (let f = 0; f < F; f++) {
    const t = temaDe[f]; if (t < 0) continue;
    let w = peso[f] - 1; const L = ar.j[f], S = ar.s[f]; for (let q = 0; q < L.length; q++) if (temaDe[L[q]] === t) w += S[q] * peso[L[q]];
    w = w * 1000 + peso[f];
    const c = centro.get(t); if (!c || w > c.w) centro.set(t, { w, i: firmas[f].m[0] });
  }
  // ---- 2) el lugar, en el mismo documento (suma sueltas a un grupo; no junta dos temas) ----
  const porDoc = new Map();
  cls.forEach((c, i) => { if (!c.k) return; let l = porDoc.get(c.k); if (!l) porDoc.set(c.k, l = []); l.push(i); });
  const ok2 = (p) => Array.isArray(p) && p.length >= 2 && isFinite(+p[0]) && isFinite(+p[1]);
  const dist = (p, q) => Math.hypot((+p[0] || 0) - (+q[0] || 0), (+p[1] || 0) - (+q[1] || 0), (+p[2] || 0) - (+q[2] || 0));
  const cerca = P.cercania / 100, une = (a, b, r) => { if (junta(a, b)) { razon[a].add(r); razon[b].add(r); } };
  for (const L of porDoc.values()) {
    if (L.length < 2) continue;
    const porEl = new Map();
    for (const i of L) { const x = cls[i].x, el = x.ex ? 'e:' + x.ex : (x.ob != null && x.ob !== '' ? 'o:' + x.ob + '|' + (x.vg || '') : ''); if (!el) continue; let g = porEl.get(el); if (!g) porEl.set(el, g = []); g.push(i); }
    for (const g of porEl.values()) if (g.length > 1) { for (let q = 1; q < g.length; q++) une(g[q], g[0], 'elemento'); conTema[raiz(g[0])] = 1; }   // (el mismo elemento ya es un tema: las chinchetas cercanas no lo juntan con otro)
    const porVista = new Map();
    for (const i of L) { const x = cls[i].x; if (!ok2(x.ps)) continue; const v = (x.vg || '') + '|' + (x.d2 ? 2 : 3); let g = porVista.get(v); if (!g) porVista.set(v, g = []); g.push(i); }
    for (const [vista, g] of porVista) {
      if (g.length < RI_MIN_PINES) continue;
      // la zona con chinchetas: del 2 % al 98 % en cada eje (una chincheta suelta muy lejos no agranda la escala)
      const mn = [0, 1, 2].map(d => g.reduce((m, i) => Math.min(m, +cls[i].x.ps[d] || 0), Infinity));
      const diag = Math.hypot(...[0, 1, 2].map(d => { const v = g.map(i => +cls[i].x.ps[d] || 0).sort((a, b) => a - b); return v[Math.ceil(0.98 * (v.length - 1))] - v[Math.floor(0.02 * (v.length - 1))]; }));
      const umbral = diag * cerca;
      if (!(umbral > 0)) {   // casi todas en el mismo punto (la zona no mide nada): solo se juntan las que estan EXACTAMENTE ahi
        const igual = new Map();
        for (const i of g) { const p = cls[i].x.ps, k = [0, 1, 2].map(d => +p[d] || 0).join(','), r = igual.get(k); if (r == null) igual.set(k, i); else une(i, r, 'lugar'); }
        continue;
      }
      // rejilla de celdas de umbral/raiz(3): las de una misma celda estan cerca entre si; entre vecinas, hasta RI_TOPE comparaciones
      const s = umbral / Math.sqrt(3), celdas = new Map(), clave = (c) => c[0] + ',' + c[1] + ',' + c[2], plano = vista.endsWith('|2');
      for (const i of g) { const p = cls[i].x.ps, c = [0, 1, 2].map(d => Math.floor(((+p[d] || 0) - mn[d]) / s)); const k = clave(c); let e = celdas.get(k); if (!e) celdas.set(k, e = { c, m: [] }); e.m.push(i); }
      const cuenta = new Map();
      for (const e of celdas.values()) {
        for (let q = 1; q < e.m.length; q++) une(e.m[q], e.m[0], 'lugar');
        const dz = plano ? 0 : 2;
        for (let x = -2; x <= 2; x++) for (let y = -2; y <= 2; y++) for (let z = -dz; z <= dz; z++) {
          if (x < 0 || (x === 0 && (y < 0 || (y === 0 && z <= 0)))) continue;
          const v = celdas.get(clave([e.c[0] + x, e.c[1] + y, e.c[2] + z])); if (!v) continue;
          for (const i of e.m) { if ((cuenta.get(i) || 0) >= RI_TOPE) continue; const p = cls[i].x.ps;
            for (const j of v.m) { cuenta.set(i, (cuenta.get(i) || 0) + 1); if (dist(p, cls[j].x.ps) <= umbral) une(i, j, 'lugar'); if ((cuenta.get(i) || 0) >= RI_TOPE) break; } }
        }
      }
    }
  }
  // ---- los grupos ----
  const porRaiz = new Map();
  for (let i = 0; i < n; i++) { const r = raiz(i); let g = porRaiz.get(r); if (!g) porRaiz.set(r, g = []); g.push(i); }
  const grupos = [];
  for (const m of porRaiz.values()) {
    if (m.length < 2) continue;
    const razones = new Set(); m.forEach(i => razon[i].forEach(r => razones.add(r)));
    const cuenta = (f) => { const o = Object.create(null); for (const i of m) { const v = f(cls[i]); o[v] = (o[v] || 0) + 1; } return o; };
    const t = idx[m.find(i => idx[i] >= 0 && temaDe[idx[i]] >= 0) ?? -1];
    const c = t != null && t >= 0 ? centro.get(temaDe[t]) : null;
    const rep = c && m.includes(c.i) ? c.i : (m.find(i => String(cls[i].x.d || '').trim()) ?? m[0]);
    const orden = m.slice().sort((a, b) => (+cls[a].x.n || 0) - (+cls[b].x.n || 0));
    grupos.push({ miembros: orden, rep, desc: String(cls[rep].x.d || cls[rep].x.ti || '').trim().replace(/\s+/g, ' '), razones: Object.keys(RI_RAZONES).filter(r => razones.has(r)),
      esp: cuenta(x => x.esp), tipo: cuenta(x => x.tipo), docs: new Set(m.map(i => cls[i].k || ('#' + i))).size });
  }
  grupos.sort((a, b) => b.miembros.length - a.miembros.length || Object.keys(b.esp).length - Object.keys(a.esp).length || (+cls[a.rep].x.n || 0) - (+cls[b.rep].x.n || 0));
  grupos.forEach((g, k) => { g.id = k + 1; g.clave = 'G' + g.id + ' · ' + (g.desc.length > 70 ? g.desc.slice(0, 69) + '…' : g.desc); for (const i of g.miembros) cls[i].grupo = g.id; });
  return { grupos, conChincheta: cls.filter(c => ok2(c.x.ps) || c.x.ex || (c.x.ob != null && c.x.ob !== '')).length };
}

/* =========================== lo puro: todo junto, contar, reglas como texto, Excel =========================== */
/** Todo el analisis de una seleccion de incidencias: clasificacion y grupos. Pura. */
function riAnaliza(incs, ubica, reglas, portada) {   // v1.423: portada(fila): lo leido de la portada del documento
  const P = riPrepara(reglas);
  const cls = riClasifica(incs, ubica, P, portada);
  const G = riAgrupa(cls, P);
  // v1.421: la categoria automatica (por las palabras de las reglas) de cada incidencia y de cada grupo; v1.423: con su sustento
  const memo = new Map();
  for (const c of cls) { const t = String((c.x && (c.x.d || c.x.ti)) || ''); let k = memo.get(t); if (k === undefined) { k = riCatDetalle(t, P); memo.set(t, k); } c.catAuto = k.cat; c.catPal = k.pal; }
  const porG = new Map(); for (const c of cls) if (c.grupo) { let l = porG.get(c.grupo); if (!l) porG.set(c.grupo, l = []); l.push(c.catAuto); }
  for (const g of G.grupos) {
    g.catAuto = riCatMayoria(porG.get(g.id) || []);
    const r = cls[g.rep];   // (el sustento: las palabras de la que representa al grupo si es de esa categoria; si no, las de la primera que lo sea)
    const c = r && r.catAuto === g.catAuto ? r : g.miembros.map(i => cls[i]).find(x => x.catAuto === g.catAuto);
    g.catPal = c ? c.catPal || [] : [];
  }
  return { P, cls, grupos: G.grupos, conChincheta: G.conChincheta };
}
/** Cuantas filas hay de cada valor de un campo (sin prototipo: un tipo llamado "constructor" es un tipo mas). Pura. */
function riCuenta(filas, campo) { const o = Object.create(null); for (const f of filas) { const k = f[campo] == null || f[campo] === '' ? '(sin dato)' : f[campo]; o[k] = (o[k] || 0) + 1; } return o; }
/** Matriz filas x columnas de unas filas del tablero: { filas, cols, m, totF, totC, total } (sin prototipo: un nombre
 *  como "__proto__" es un nombre mas). Pura. */
function riMatriz(filas, campoF, campoC) {
  const m = Object.create(null), totF = Object.create(null), totC = Object.create(null);
  for (const c of filas) { const a = c[campoF], b = c[campoC]; if (a == null || b == null) continue; (m[a] = m[a] || Object.create(null))[b] = (m[a][b] || 0) + 1; totF[a] = (totF[a] || 0) + 1; totC[b] = (totC[b] || 0) + 1; }
  const ord = (o) => Object.keys(o).sort((a, b) => o[b] - o[a] || a.localeCompare(b, 'es'));
  return { filas: ord(totF), cols: ord(totC), m, totF, totC, total: Object.values(totF).reduce((a, b) => a + b, 0) };
}
/** Las filas del tablero con todos los filtros salvo los de `salvo` (dimensiones). Pura. */
function riSinFiltros(filas, F, salvo) {
  const act = Object.entries(F || {}).filter(([k, v]) => v != null && v !== '' && !(salvo || []).includes(k));
  const n = (x) => String(x == null ? '' : x).replace(/\s+/g, ' ').trim();   // (como poFiltra del portal)
  return act.length ? filas.filter(f => act.every(([k, v]) => Array.isArray(v) ? v.some(u => n(f[k]) === n(u)) : n(f[k]) === n(v))) : filas;   // v1.418: listas (varios estados)
}
/** Reglas <-> texto editable, una por linea. Puras. */
function riTiposATexto(tipos) { return (tipos || []).map(t => [t.tipo, (t.ext || []).join(', '), (t.cod || []).join(', '), (t.pal || []).join(', '), (t.extResp || []).join(', ')].concat((t.nombre || []).length ? [(t.nombre || []).join(', ')] : []).join(' | ')).join('\n'); }   // v1.434: + las palabras del nombre (sexta columna, si hay)
function riEspsATexto(esps) { return (esps || []).map(e => [e.esp, (e.cod || []).join(', '), (e.pal || []).join(', ')].join(' | ')).join('\n'); }
function riSinATexto(sin) { return (sin || []).map(l => (Array.isArray(l) ? l : [l]).join(', ')).join('\n'); }
function riLista(s) { return String(s || '').split(/[,;]+/).map(x => x.trim()).filter(Boolean); }
function riTextoATipos(txt) { return String(txt || '').split('\n').map(l => l.split('|').map(x => x.trim())).filter(p => p[0]).map(p => Object.assign({ tipo: p[0], ext: riLista(p[1]), cod: riLista(p[2]), pal: riLista(p[3]), extResp: riLista(p[4]) }, riLista(p[5]).length ? { nombre: riLista(p[5]) } : {})); }   // v1.434: + nombre (si hay)
function riTextoAEsps(txt) { return String(txt || '').split('\n').map(l => l.split('|').map(x => x.trim())).filter(p => p[0]).map(p => ({ esp: p[0], cod: riLista(p[1]), pal: riLista(p[2]) })); }
function riCatsATexto(cats) { return (cats || []).filter(c => c && RI_CATS.includes(c.cat)).map(c => [c.cat, (c.pal || []).join(', ')].join(' | ')).join('\n'); }   // v1.421; v1.423: tambien "Otros" (sus frases)
function riTextoACats(txt) { const o = Object.create(null); for (const l of String(txt || '').split('\n')) { const p = l.split('|').map(x => x.trim()); const k = RI_CATS.find(c => riNorm(c) === riNorm(p[0])); if (k) o[k] = { cat: k, pal: riLista(p[1]) }; } return RI_CATS.filter(k => o[k]).map(k => o[k]); }
function riTextoASin(txt) { return String(txt || '').split('\n').map(riLista).filter(l => l.length > 1); }
/**
 * Las hojas del Excel (listas de filas) con las incidencias que dejan los filtros (idx: sus posiciones en A.cls). Excel no
 * acepta mas de 32.767 caracteres por celda: lo largo se corta. Pura.
 */
function riHojas(A, idx, meta) {
  const cls = A.cls, vis = (idx || cls.map((c, i) => i)).map(i => cls[i]).filter(Boolean), m0 = meta || [];
  const corta = (f) => f.map(r => r.map(v => (typeof v === 'string' && v.length > 32000 ? v.slice(0, 32000) + '…' : v)));
  const M = riMatriz(vis, 'tipo', 'esp');
  const mat = [['Tipo \\ Especialidad'].concat(M.cols, ['Total'])].concat(M.filas.map(r => [r].concat(M.cols.map(c => (M.m[r] || {})[c] || 0), [M.totF[r]])), [['Total'].concat(M.cols.map(c => M.totC[c]), [M.total])]);
  // la agrupacion: una fila por grupo (con lo que dejan los filtros) y una columna por especialidad
  const porG = new Map();
  for (const c of vis) if (c.grupo) { let g = porG.get(c.grupo); if (!g) porG.set(c.grupo, g = { n: 0, esp: Object.create(null), nums: [] }); g.n++; g.esp[c.esp] = (g.esp[c.esp] || 0) + 1; g.nums.push('#' + c.x.n); }
  const gs = [...porG.entries()].sort((a, b) => b[1].n - a[1].n || a[0] - b[0]);
  const tot = Object.create(null); for (const [, g] of gs) for (const [e, k] of Object.entries(g.esp)) tot[e] = (tot[e] || 0) + k;
  const cols = Object.keys(tot).sort((a, b) => tot[b] - tot[a] || a.localeCompare(b, 'es'));
  const FUENTE = { mano: 'fijada a mano', ia: 'IA', reglas: 'reglas (palabras)' };   // v1.423: de donde sale la categoria y por que
  const agr = [['Grupo', 'Descripción de incidencia (la que representa al grupo)', 'Categoría', 'De dónde sale la categoría', 'Por qué'].concat(cols, ['Total', 'Documentos', 'Relación', 'N.º de las incidencias'])]   // v1.421: + categoria
    .concat(gs.map(([id, g]) => { const G = A.grupos[id - 1]; return ['G' + id, G.desc, G.cat || G.catAuto || '', FUENTE[G.catFuente] || 'reglas (palabras)', G.catPor || ''].concat(cols.map(e => g.esp[e] || 0), [g.n, G.docs, G.razones.map(r => RI_RAZONES[r]).join(', '), g.nums.join(' ')]); }));
  const inc = [['N.º', 'Título', 'Creado por', 'Especialidad', 'De dónde sale la especialidad', 'Valor del título o la Disciplina que no es especialidad', 'Tipo de documento', 'Por qué ese tipo', 'Documento', 'Carpeta', 'Estado', 'Creado el', 'Grupo', 'Categoría', 'Descripción']]
    .concat(vis.map(c => [c.x.n, c.x.ti || '', c.x.o || '', c.esp, c.espPor + (c.espLinea ? ' («' + c.espLinea + '»)' : ''), (c.espNoRec || []).join(' · '), c.tipo, c.tipoPor, (c.fila && c.fila.nombre) || c.x.doc || '', (c.fila && c.fila.ruta) || '', c.x.e || '', c.x.f || '', c.grupo ? 'G' + c.grupo : '', c.cat || c.catAuto || '', String(c.x.d || '')]));
  const R = A.P.fuente;
  const reglas = [['Tipo de documento', 'Extensiones', 'Códigos', 'Palabras', 'Extensiones de respaldo', 'Palabras que deciden por el nombre']].concat(riTiposAlDia(R).map(t => [t.tipo, (t.ext || []).join(', '), (t.cod || []).join(', '), (t.pal || []).join(', '), (t.extResp || []).join(', '), (t.nombre || []).join(', ')]),   // v1.434
    [[], ['Especialidad', 'Códigos', 'Palabras']], riEspsAlDia(R).map(e => [e.esp, (e.cod || []).join(', '), (e.pal || []).join(', ')]),   // v1.423: al dia
    [[], ['Categoría', 'Palabras o frases']], riCatsAlDia(R).map(c => [c.cat, (c.pal || []).join(', ')]),   // v1.421; v1.423: las cinco, al dia
    [[], ['Sinónimos (palabras que dicen lo mismo)']], (Array.isArray(R.sinonimos) ? R.sinonimos : +R.version >= 2 ? [] : RI_REGLAS_BASE.sinonimos).map(l => [(Array.isArray(l) ? l : [l]).join(', ')]),   // (los que se usaron: unas reglas de antes, los de fabrica)
    [[], ['Chinchetas cercanas (% de la zona)', A.P.cercania], ['Descripciones parecidas (% de parecido)', A.P.similitud]]);
  return { 'Tipo x especialidad': m0.concat(mat), 'Agrupación': m0.concat(corta(agr)), Incidencias: m0.concat(corta(inc)), Reglas: reglas };
}

/* =========================== en "Flujos de trabajo e incidencias" (navegador) =========================== */
const RI = { reglas: null, guardadas: null, quien: '', cuando: '', puedeEditar: false, cargando: false, cargadas: false, error: '', probando: false,
  reglasVer: 0, borrador: null, aviso: '', avisoTop: '', reglasAbiertas: false, firma: '', calculando: '', A: null, fallo: '', ver: 30, q: '',
  abiertos: new Set(), estadoFn: null, montaje: 0, ultimo: null, tq: null };
function riEnlace() { return typeof PO_ENLACE !== 'undefined' && !!PO_ENLACE; }
/*
 * v1.421 — LA CATEGORIA FIJADA A MANO (Contractuales / Planimetricas / Diseno / Otros). Se guarda en el servidor por descripcion
 * y por proyecto (/api/portal/<proyecto>/categorias); en el portafolio se leen las de todos los proyectos (cada incidencia, la de
 * su proyecto). La final de un grupo: la fijada a mano en sus descripciones (la mas frecuente) o, si ninguna, la automatica.
 */
const RI_CATM = { docs: Object.create(null), ia: Object.create(null), clave: '', cargando: '', puedeEditar: false, puedeIA: false, error: '', guardando: false, iaCorre: null, iaAviso: '' };   // v1.423: + ia
function riCatClaveVista() { return typeof PO_FORMA !== 'undefined' && PO_FORMA && PO_FORMA.pid === '__portafolio' ? '__portafolio' : (typeof PO !== 'undefined' ? String(PO.sel || '') : ''); }
async function riCatCarga(clave) {
  if (!clave || RI_CATM.cargando === clave) return;
  RI_CATM.cargando = clave;
  try {
    const r = await fetch(riEnlace() ? '/api/enlace/categorias/' + encodeURIComponent(clave) : '/api/portal/' + encodeURIComponent(clave) + '/categorias', { credentials: 'include', cache: 'no-store' });
    const j = await r.json(); if (!r.ok) throw new Error(j.mensaje || j.error || ('HTTP ' + r.status));
    if (RI_CATM.cargando !== clave) return;
    RI_CATM.docs = Object.assign(Object.create(null), j.docs || {}); RI_CATM.ia = Object.assign(Object.create(null), j.ia || {});   // v1.423: + lo clasificado con IA
    RI_CATM.puedeEditar = !!j.puedeEditar && !riEnlace(); RI_CATM.puedeIA = !!j.puedeIA && !riEnlace(); RI_CATM.error = '';
  } catch (e) { if (RI_CATM.cargando !== clave) return; RI_CATM.docs = Object.create(null); RI_CATM.ia = Object.create(null); RI_CATM.puedeEditar = false; RI_CATM.puedeIA = false; RI_CATM.error = 'No se pudieron leer las categorías fijadas a mano ni las de la IA (' + e.message + '): se ven las automáticas.'; }
  RI_CATM.clave = clave; RI_CATM.cargando = '';
  riRefresca();
}
/** El proyecto de una incidencia (en el portafolio, el suyo; en un proyecto, el elegido). */
function riCatProyecto(c) {
  if (typeof PO_FORMA !== 'undefined' && PO_FORMA && PO_FORMA.pid === '__portafolio') { const pr = (((PO_FORMA.datos || {}).DF || {}).proys || [])[c && c.x ? c.x.p : -1]; return pr ? String(pr.id || '') : ''; }
  return typeof PO !== 'undefined' ? String(PO.sel || '') : '';
}
/** La categoria fijada a mano para la descripcion de una incidencia (o ''). */
function riCatManual(c) {
  const d = RI_CATM.docs[riCatProyecto(c)]; if (!d) return '';
  const g = d[riCatClave(c && c.x ? (c.x.d || c.x.ti) : '')];
  return g && RI_COD_CAT[g.c] ? RI_COD_CAT[g.c] : '';
}
/** v1.423: lo clasificado con IA para la descripcion de una incidencia ({ c, r, p } o null). */
function riCatIA(c) {
  const d = RI_CATM.ia[riCatProyecto(c)]; if (!d) return null;
  const g = d[riCatClave(c && c.x ? (c.x.d || c.x.ti) : '')];
  return g && RI_COD_CAT[g.c] ? { cat: RI_COD_CAT[g.c], r: String(g.r || ''), p: String(g.p || '') } : null;
}
/**
 * La categoria FINAL de cada incidencia y de cada grupo (pone c.cat, g.cat, g.catMano) y la dimension del tablero en las filas.
 * v1.423: manda lo fijado a mano; despues lo clasificado con IA (la descripcion que representa al grupo o, si no, la mas
 * frecuente entre las de sus incidencias); despues las reglas. Cada grupo dice de donde sale (g.catFuente) y por que (g.catPor).
 */
function riCatAplica(A, inc) {
  const clave = riCatClaveVista();
  if (clave && RI_CATM.clave !== clave && RI_CATM.cargando !== clave) riCatCarga(clave);
  const mano = new Map(), ia = new Map();
  for (const c of A.cls) {
    c.catMano = riCatManual(c); c.catIA = riCatIA(c);
    if (c.grupo && c.catMano) { let l = mano.get(c.grupo); if (!l) mano.set(c.grupo, l = []); l.push(c.catMano); }
    if (c.grupo && c.catIA) { let l = ia.get(c.grupo); if (!l) ia.set(c.grupo, l = []); l.push(c.catIA.cat); }
  }
  // (lo fijado a mano: la mas frecuente entre sus descripciones, contando "Otros" como una eleccion mas; a igualdad, la primera de la lista)
  const mayor = (l) => { const n = Object.create(null); for (const c of l) n[c] = (n[c] || 0) + 1; let m = '', k = 0; for (const c of RI_CATS) if ((n[c] || 0) > k) { k = n[c]; m = c; } return m; };
  for (const g of A.grupos) {
    const l = mano.get(g.id); g.catMano = l ? mayor(l) : '';
    const rep = A.cls[g.rep], li = ia.get(g.id);
    let gia = rep && rep.catIA ? rep.catIA : null;
    if (!gia && li) { const m = mayor(li), c2 = g.miembros.map(i => A.cls[i]).find(x => x.catIA && x.catIA.cat === m); gia = { cat: m, r: c2 ? c2.catIA.r : '', p: c2 ? c2.catIA.p : '' }; }
    g.catIA = gia;
    if (g.catMano) { g.cat = g.catMano; g.catFuente = 'mano'; g.catPor = 'fijada a mano'; }
    else if (g.catIA) { g.cat = g.catIA.cat; g.catFuente = 'ia'; g.catPor = g.catIA.r; }
    else { g.cat = g.catAuto || 'Otros'; g.catFuente = 'reglas'; g.catPor = (g.catPal || []).length ? 'palabras: ' + g.catPal.slice(0, 6).map(w => '«' + w + '»').join(', ') : 'ninguna palabra de las reglas'; }
  }
  for (const c of A.cls) c.cat = c.grupo ? A.grupos[c.grupo - 1].cat : (c.catMano || (c.catIA && c.catIA.cat) || c.catAuto || 'Otros');
  for (const x of inc) { const c = A.cls[x.__ri]; if (c) x[RI_DIM.cat] = c.cat; }
}
/**
 * v1.423 — CLASIFICAR CON IA (el administrador, en el tablero de un proyecto). Erick (27/10/2026): "segrega mejor... sino
 * seguiremos emitiendo informes que carecen de sustento". Las palabras de las reglas no entienden lo que una observacion pide:
 * la IA del visor (el mismo cerebro de "Informacion de documento") lee la descripcion que representa a cada grupo y devuelve su
 * categoria y POR QUE (citando la expresion que lo decide). Se manda de a 12 (primero los grupos, despues las incidencias sueltas), se guarda en el servidor (para todos) y se ve
 * conforme llega. Lo fijado a mano no se manda (manda igual). todo=true: tambien los ya clasificados con IA.
 */
async function riCatIAClasifica(todo) {
  const A = RI.A; if (!A || RI_CATM.iaCorre) return;
  const pid = typeof PO !== 'undefined' ? String(PO.sel || '') : '';
  if (!pid || riCatClaveVista() === '__portafolio') { RI_CATM.iaAviso = 'La IA clasifica en el tablero de cada proyecto ("Ver gráficos de proyecto").'; return riRefresca(); }
  const { lista, largas } = riCatIAPendientes(A, pid, todo);
  const nota = largas ? ' ' + fmtRI(largas) + ' descripción(es) de más de 2.000 letras no se mandan (quedan con las reglas o a mano).' : '';
  if (!lista.length) { RI_CATM.iaAviso = 'No hay descripciones por clasificar con IA (los grupos fijados a mano no se mandan).' + nota; return riRefresca(); }
  const L = RI_CATM.iaCorre = { n: lista.length, hechos: 0, ia: 0, parar: false, corto: false, fallas: [], proveedor: '', pid, ac: null };
  RI_CATM.iaAviso = ''; riRefresca();
  const LOTE = 12;   // (de a 12: la respuesta cabe holgada en lo que el cerebro devuelve por vez)
  for (let i = 0; i < lista.length && !L.parar; i += LOTE) {
    if ((typeof PO !== 'undefined' ? String(PO.sel || '') : '') !== pid) { L.parar = true; L.fallas.push('se cambió de proyecto'); break; }   // (la corrida es de SU proyecto)
    const lote = lista.slice(i, i + LOTE);
    const ac = L.ac = typeof AbortController === 'function' ? new AbortController() : null, t = setTimeout(() => { if (ac) ac.abort(); }, 120000);
    let alto = false;
    try {
      const r = await fetch('/api/portal/' + encodeURIComponent(pid) + '/categorias-ia', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, signal: ac ? ac.signal : undefined,
        body: JSON.stringify({ textos: lote, proyecto: ((typeof PO !== 'undefined' && (PO.proyectos || []).find(x => x.id === pid)) || {}).nombre || pid }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { alto = [401, 403, 413, 501].includes(r.status); throw new Error(j.mensaje || j.error || ('HTTP ' + r.status)); }   // (sin permiso, sin cerebro o lleno: no tiene caso seguir)
      RI_CATM.ia[pid] = Object.assign(RI_CATM.ia[pid] || Object.create(null), j.doc || {});
      L.proveedor = j.proveedor || L.proveedor; L.ia += Object.keys(j.doc || {}).length; L.hechos += lote.length;   // (solo cuenta lo que llego)
      if ((j.sinRespuesta || 0) > 0) L.fallas.push(j.sinRespuesta + ' sin respuesta de la IA en un lote (quedan pendientes: se pueden volver a mandar)');
    } catch (e) {
      const m = e && e.name === 'AbortError' ? (L.parar ? 'detenida' : 'la IA no respondió en 2 minutos') : ((e && e.message) || String(e));
      if (!L.parar) L.fallas.push(m);
      if (alto || /tope/i.test(m)) { L.corto = true; break; }
    } finally { clearTimeout(t); L.ac = null; }
    riRefresca();
  }
  RI_CATM.iaCorre = null;
  const enEste = (typeof PO !== 'undefined' ? String(PO.sel || '') : '') === pid;
  RI_CATM.iaAviso = (L.parar ? 'Clasificación con IA detenida' : L.corto ? 'Clasificación con IA interrumpida' : 'Clasificación con IA terminada') + (enEste ? '' : ' (en el proyecto anterior)') + ': ' +
    fmtRI(L.ia) + ' de ' + fmtRI(L.n) + ' descripción(es) clasificada(s)' + (L.proveedor ? ' (' + L.proveedor + ')' : '') + '.' +
    (L.fallas.length ? ' Avisos: ' + L.fallas.slice(0, 3).join(' | ') : ' Queda guardado para todos; lo fijado a mano sigue mandando.') + nota;
  riRefresca();
}
/** v1.423: lo que falta clasificar con IA en un proyecto: la descripcion que representa a cada grupo (primero) y la de cada incidencia
 *  suelta, sin las fijadas a mano ni (salvo todo=true) las ya clasificadas ni las de mas de 2.000 letras. -> { lista, nG, nS, largas }. */
function riCatIAPendientes(A, pid, todo) {
  const ya = (RI_CATM.ia && RI_CATM.ia[pid]) || {}, vistas = new Set(), lista = []; let nG = 0, nS = 0, largas = 0;
  const suma = (t, grupo) => { if (!t || vistas.has(t)) return; vistas.add(t); if (!todo && ya[t]) return; if (t.length > 2000) { largas++; return; } lista.push(t); if (grupo) nG++; else nS++; };   // (el servidor no guarda mas de 2.000 letras)
  for (const g of (A && A.grupos) || []) if (!g.catMano) suma(riCatClave(g.desc), true);
  for (const c of (A && A.cls) || []) if (!c.grupo && !c.catMano) suma(riCatClave(c.x ? (c.x.d || c.x.ti) : ''), false);
  return { lista, nG, nS, largas };
}
/** Fija (o devuelve a la automatica: cat '') la categoria de un grupo: se guarda en TODAS las descripciones de sus incidencias. */
async function riCatGuarda(gid, cat) {
  const A = RI.A; if (!A || RI_CATM.guardando) return;
  const pid = typeof PO !== 'undefined' ? String(PO.sel || '') : '';
  if (!pid || riCatClaveVista() === '__portafolio') { RI.avisoTop = 'La categoría se fija en el tablero de cada proyecto ("Ver gráficos de proyecto").'; return riRefresca(); }
  const claves = [...new Set(A.cls.filter(c => c.grupo === gid).map(c => riCatClave(c.x.d || c.x.ti)).filter(Boolean))];
  if (!claves.length) return;
  const cod = cat ? RI_CAT_COD[cat] || '' : '';
  RI_CATM.guardando = true; RI.avisoTop = 'Guardando la categoría de G' + gid + '...'; riRefresca();
  try {
    const r = await fetch('/api/portal/' + encodeURIComponent(pid) + '/categorias', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ cambios: claves.map(k => ({ k, c: cod })) }) });
    const j = await r.json(); if (!r.ok) throw new Error(j.mensaje || j.error || ('HTTP ' + r.status));
    RI_CATM.docs[pid] = j.doc || {}; RI.avisoTop = 'G' + gid + ': ' + (cat ? 'categoría fijada en «' + cat + '»' : 'vuelve a la categoría automática') + ' (guardado para todos).';
  } catch (e) { RI.avisoTop = 'No se guardó la categoría de G' + gid + ': ' + e.message; }
  RI_CATM.guardando = false; riRefresca();
}
/** El dibujo "Incidencias sin resolver por categoria": el grafico acumulado del visor (abiertas + otras sin cerrar - cerradas), uno por categoria.
 *  v1.423: cinco categorias; cada grafico se agranda solo (⤢: data-caja ri-cat-<codigo>); de donde sale cada categoria
 *  (a mano, IA, reglas) y el boton "Clasificar con IA" (el administrador, en el tablero de un proyecto). */
function riCatHtml(A, inc, F) {
  const D = RI_DIM, base = riSinFiltros(inc, F, [D.cat]), sel = F[D.cat] == null ? null : (Array.isArray(F[D.cat]) ? F[D.cat].map(String) : [String(F[D.cat])]);
  const N = typeof window !== 'undefined' ? window.__repNeto : null;
  const raw = (x) => { const c = A.cls[x.__ri], o = (c && c.x) || {}; return { e: x.estado != null ? x.estado : o.e, f: x.f || o.f, fc: x.fc || o.fc, fu: o.fu, du: o.du, v: o.v }; };
  const por = Object.create(null); for (const k of RI_CATS) por[k] = [];
  for (const x of base) { const k = x[D.cat] || 'Otros'; (por[k] || por.Otros).push(raw(x)); }
  const corteIso = typeof PO_FORMA !== 'undefined' && PO_FORMA ? PO_FORMA.fecha || '' : '';
  const corte = N && N.corte ? N.corte({ corte: corteIso, hoy: RI.hoyFi || '' }) : null;
  const nG = A.grupos.length, nMano = A.grupos.filter(g => g.catFuente === 'mano').length, nIA = A.grupos.filter(g => g.catFuente === 'ia').length;
  const sueltas = A.cls.filter(c => !c.grupo), sMano = sueltas.filter(c => c.catMano).length, sIA = sueltas.filter(c => !c.catMano && c.catIA).length;   // v1.423: + las sueltas
  let h = '<div class="hint riNota">Cada fecha suma las incidencias creadas ese día (abiertas y las otras sin cerrar: borrador, pendiente, en revisión...) y resta las cerradas ese día: la línea es lo que queda SIN resolver de cada categoría. ' +
    'De ' + fmtRI(nG) + ' grupo(s): <b>' + fmtRI(nMano) + '</b> fijados a mano, <b>' + fmtRI(nIA) + '</b> clasificados con IA y <b>' + fmtRI(nG - nMano - nIA) + '</b> por las palabras de «Reglas de clasificación» (el porqué de cada uno, al pasar sobre su categoría en la agrupación). ' +
    (sueltas.length ? 'De ' + fmtRI(sueltas.length) + ' incidencia(s) suelta(s) (sin grupo): <b>' + fmtRI(sIA) + '</b> con IA' + (sMano ? ', <b>' + fmtRI(sMano) + '</b> a mano' : '') + ' y <b>' + fmtRI(sueltas.length - sIA - sMano) + '</b> por las reglas. ' : '') +
    '<b>Criterio constructivo</b>: mejoras o cambios a la obra ya en ejecución. Clic en una categoría: filtra todo el tablero; ⤢ en cada gráfico: lo agranda.</div>';
  if (RI_CATM.error) h += '<div class="chip">' + riEsc(RI_CATM.error) + '</div>';
  const enProyecto = riCatClaveVista() !== '__portafolio' && !riEnlace();
  if (RI_CATM.iaCorre) {
    const L = RI_CATM.iaCorre;
    h += '<div class="chip riIA">Clasificando con IA: ' + fmtRI(L.hechos) + ' de ' + fmtRI(L.n) + ' descripción(es) mandadas... <button data-ri-accion="ia-parar">Detener</button></div>';
  } else if (RI_CATM.puedeIA && enProyecto) {
    const pid = typeof PO !== 'undefined' ? String(PO.sel || '') : '', ya = RI_CATM.ia[pid] || {}, pe = riCatIAPendientes(A, pid, false);
    const que = [pe.nG ? fmtRI(pe.nG) + ' grupo(s)' : '', pe.nS ? fmtRI(pe.nS) + ' incidencia(s) suelta(s)' : ''].filter(Boolean).join(' y ');
    h += '<div class="riBotones riIA">' + (pe.lista.length ? '<button data-ri-accion="ia" title="La IA del visor lee la descripción que representa a cada grupo (y la de cada incidencia suelta) y dice su categoría y por qué (se guarda para todos; lo fijado a mano sigue mandando). Se manda de a 12.">Clasificar con IA los ' + que + ' pendientes</button>' : '') +
      (Object.keys(ya).length ? '<button data-ri-accion="ia-todo" title="Vuelve a mandar a la IA todo lo no fijado a mano">Volver a clasificar todo con IA</button>' : '') + '</div>';
  }
  if (RI_CATM.iaAviso) h += '<div class="chip">' + riEsc(RI_CATM.iaAviso) + '</div>';
  h += '<div class="riCatRes">' + RI_CATS.map(k => {
    const l = por[k], sin = l.filter(x => x.e !== 'Cerrado').length, on = !sel || sel.includes(k);
    return '<span class="riCatChip' + (sel && sel.includes(k) ? ' on' : '') + '" data-graf="' + riG(D.cat) + '" data-k="' + riEsc(k) + '" style="' + (on ? '' : 'opacity:.4;') + 'border-left:6px solid ' + RI_CAT_COLOR[k] + '" title="Clic: solo ' + riEsc(k) + ' (otro clic la quita; se pueden elegir varias)">' +
      '<b>' + riEsc(k) + '</b><span>' + fmtRI(l.length) + ' incidencia(s) · <b>' + fmtRI(sin) + '</b> sin resolver</span></span>';
  }).join('') + '</div>';
  if (!N) return h + '<div class="vacio">El gráfico aparece con el análisis guardado del proyecto (el administrador lo arma con «Actualizar análisis»).</div>';
  h += '<div class="riCatGrid">' + RI_CATS.map(k => {
    const l = por[k], on = !sel || sel.includes(k), id = 'ri-cat-' + RI_CAT_COD[k];
    let sv = '';
    try { sv = l.length ? N.svg(N.serie(l, corte ? corte.dia : ''), '', corte ? corte.dia : '', { corte, ultAct: N.ultima ? N.ultima(l) : '' }) : '<div class="vacio">Sin incidencias de esta categoría con estos filtros.</div>'; }
    catch (e) { sv = '<div class="vacio">No se pudo dibujar: ' + riEsc(e.message) + '</div>'; }
    return '<div class="riCatPanel" data-caja="' + id + '" style="' + (on ? '' : 'opacity:.4;') + 'border-top:3px solid ' + RI_CAT_COLOR[k] + '"><h2 class="riCatTit"><span data-graf="' + riG(D.cat) + '" data-k="' + riEsc(k) + '" title="Clic: solo ' + riEsc(k) + '"><i style="background:' + RI_CAT_COLOR[k] + '"></i>' + riEsc(k) +
      ' · ' + fmtRI(l.length) + ' incidencia(s)</span><button class="zoom" data-zoom="' + id + '" title="Ver en grande">⤢</button></h2>' +
      (corte ? '<div class="hint riCatNota">' + (N.nota ? N.nota(corte, N.ultima ? N.ultima(l) : '') : '') + '</div>' : '') + '<div style="overflow-x:auto">' + sv + '</div></div>';
  }).join('') + '</div>';
  return h;
}
/*
 * v1.423 — LA PORTADA DEL DOCUMENTO (el caso extremo de Erick: "el nombre del documento... se encuentra en la portada del
 * documento"). Para las incidencias cuya especialidad no sale del titulo, la Disciplina ni el documento (codigos y palabras de su
 * nombre y sus carpetas), se lee la PRIMERA PAGINA del PDF vinculado: solo los trozos que hacen falta (por rangos, con el lector
 * de PDF del visor), nunca el archivo entero. Lo leido se guarda en el servidor por proyecto (para todos: nadie vuelve a leerlo).
 */
const RI_PORT = { docs: Object.create(null), clave: '', cargando: '', ver: 0, puedeLeer: false, leyendo: null, aviso: '' };
// (un PDF de mas de esto no se lee: su texto obliga a bajar casi todo el archivo -un plano: su dibujo-, y pasa por el servidor)
const RI_PORT_MAX = 20 * 1048576;
/** v1.423: los documentos por leer, separados: los que se leen y los de mas de RI_PORT_MAX (por su peso en Forma). Pura. */
function riPortDivide(lista, max) {
  const tope = max || RI_PORT_MAX, leer = [], grandes = [];
  for (const d of lista || []) (+((d.fila || {}).peso) > tope ? grandes : leer).push(d);
  return { leer, grandes, mb: Math.round(leer.reduce((a, d) => a + (+((d.fila || {}).peso) || 0), 0) / 1048576) };
}
async function riPortCarga(clave) {
  if (!clave || RI_PORT.cargando === clave) return;
  RI_PORT.cargando = clave;
  const firma = (d) => { let n = 0, u = ''; for (const k in d) { n++; const c = String((d[k] || {}).cuando || ''); if (c > u) u = c; } return n + '|' + u; };
  const antes = RI_PORT.clave === clave ? firma(RI_PORT.docs) : '0|';
  try {
    const r = await fetch(riEnlace() ? '/api/enlace/portadas/' + encodeURIComponent(clave) : '/api/portal/' + encodeURIComponent(clave) + '/portadas', { credentials: 'include', cache: 'no-store' });
    const j = await r.json(); if (!r.ok) throw new Error(j.mensaje || j.error || ('HTTP ' + r.status));
    if (RI_PORT.cargando !== clave) return;
    RI_PORT.docs = Object.create(null); for (const d of Object.values(j.docs || {})) Object.assign(RI_PORT.docs, d || {});
    RI_PORT.puedeLeer = !!j.puedeLeer && !riEnlace();
  } catch (e) {
    if (RI_PORT.cargando !== clave) return;
    // (no se pudieron leer: se queda lo que habia de ese proyecto y se vuelve a pedir en un minuto, al redibujar)
    if (RI_PORT.clave !== clave) { RI_PORT.docs = Object.create(null); RI_PORT.puedeLeer = false; }
    RI_PORT.cargando = ''; RI_PORT.reintento = { clave, t: Date.now() + 60000 }; RI_PORT.clave = '';
    if (firma(RI_PORT.docs) !== antes) RI_PORT.ver++;
    return riRefresca();
  }
  RI_PORT.clave = clave; RI_PORT.cargando = ''; RI_PORT.reintento = null;
  if (firma(RI_PORT.docs) !== antes) RI_PORT.ver++;   // (solo si cambio lo leido: si no, el analisis no se rehace)
  riRefresca();
}
/** Lo leido de la portada de un archivo del reporte ({ texto } o null). */
function riPortadaDe(fila) { const k = riClaveDoc(fila); return k && RI_PORT.docs[k] ? RI_PORT.docs[k] : null; }
/** Los documentos (PDF del reporte) de las incidencias que siguen sin especialidad y cuya portada aun no se leyo: [{ k, fila, pid, n }].
 *  (Por la clave del archivo: el analisis guardado no conserva la version de Forma de los PDF; el servidor la busca.) */
function riPortPendientes(A) {
  const m = new Map();
  for (const c of (A && A.cls) || []) {
    if (c.esp !== RI_SIN.esp || !c.fila || riExt(c.fila.nombre) !== 'pdf') continue;
    const k = riClaveDoc(c.fila); if (!k || !/^[\w-]{4,80}$/.test(k) || RI_PORT.docs[k]) continue;
    const pid = riCatProyecto(c); if (!pid) continue;
    const e = m.get(k); if (e) e.n++; else m.set(k, { k, fila: c.fila, pid, n: 1 });
  }
  return [...m.values()].sort((a, b) => b.n - a.n);
}
/** El lector de PDF del visor (vendor/pdf.min.js), cargado al primer uso. */
function riPdfjs() {
  const W = typeof window !== 'undefined' ? window : {};
  const listo = () => { const L = W.pdfjsLib; if (L && L.GlobalWorkerOptions && !L.GlobalWorkerOptions.workerSrc) L.GlobalWorkerOptions.workerSrc = 'vendor/pdf.worker.min.js?v=545'; return L; };
  if (W.pdfjsLib) return Promise.resolve(listo());
  if (RI_PORT.cargaPdf) return RI_PORT.cargaPdf;
  RI_PORT.cargaPdf = new Promise((ok, mal) => { const sc = document.createElement('script'); sc.src = 'vendor/pdf.min.js?v=545'; sc.onload = () => ok(listo()); sc.onerror = () => { RI_PORT.cargaPdf = null; mal(new Error('no se pudo cargar el lector de PDF')); }; document.head.appendChild(sc); });
  return RI_PORT.cargaPdf;
}
/** v1.423: la direccion de un PDF del reporte para /portada-pdf: su version, si el analisis la trae; si no, su clave (el servidor busca
 *  la vigente) y la region de Forma de los otros archivos del analisis. Pura. */
function riPortadaUrl(pid, fila, region) {
  const b = '/api/portal/' + encodeURIComponent(pid) + '/portada-pdf?';
  if (fila && /^urn:adsk\.[\w.:-]+\?version=\d+$/.test(String(fila.tipUrn || ''))) return b + 'version=' + encodeURIComponent(fila.tipUrn);
  return b + 'k=' + encodeURIComponent(riClaveDoc(fila)) + (region ? '&region=' + encodeURIComponent(region) : '');
}
/** v1.423: la region de Forma de un analisis (la de cualquier archivo que conserve su version: "wipprod", "wipemea"...) o ''. Pura. */
function riRegionDe(A) {
  for (const c of (A && A.cls) || []) { const m = /^urn:adsk\.(wip[a-z]+):/.exec(String((c.fila || {}).tipUrn || '')); if (m) return m[1]; }
  return '';
}
const RI_PORT_TROZO = 4 * 1048576;   // (cada pedido al servidor, 4 MB como mucho: el lector pide de una vez trozos contiguos)
/** El texto de la primera pagina de un PDF del proyecto, pidiendo solo los trozos que hacen falta. Un pedido que falla corta la
 *  lectura enseguida (no se espera al minuto); al terminar (bien, mal o detenida: corte), se cancela lo que siga bajando y el lector
 *  se cierra (su trabajador incluido). corte: un AbortController de quien lee (el boton "Detener"). */
async function riPortadaTexto(pid, fila, region, corte) {
  const L = await riPdfjs();
  const url = riPortadaUrl(pid, fila, region);
  const AC = typeof AbortController === 'function' ? AbortController : null, ac = AC ? new AC() : null;   // (todo lo de este documento)
  const sigue = () => { if ((ac && ac.signal.aborted) || (corte && corte.signal.aborted)) throw new Error('detenida'); };
  const alCortar = () => { if (ac) ac.abort(); }; if (corte) corte.signal.addEventListener('abort', alCortar);
  const trozo = async (ini, fin) => {
    sigue();
    let vencio = false; const t = setTimeout(() => { vencio = true; if (ac) ac.abort(); }, 45000);
    try {
      const r = await fetch(url, { credentials: 'include', headers: { Range: 'bytes=' + ini + '-' + fin }, signal: ac ? ac.signal : undefined });
      if (!r.ok) { const j = await r.json().catch(() => ({})); throw new Error(j.mensaje || j.error || ('HTTP ' + r.status)); }
      return { r, b: new Uint8Array(await r.arrayBuffer()) };
    } catch (e) { throw (e && e.name === 'AbortError') ? new Error(vencio ? 'el servidor no respondio a tiempo' : 'detenida') : e; }
    finally { clearTimeout(t); }
  };
  let tarea = null, falla = null;
  const corta = new Promise((_, mal) => { falla = mal; }); corta.catch(() => {});
  if (ac) ac.signal.addEventListener('abort', () => falla(new Error('detenida')));
  const tope = (p, ms) => Promise.race([p, corta, new Promise((_, mal) => setTimeout(() => mal(new Error('el PDF no respondio a tiempo')), ms))]);
  try {
    const t0 = await trozo(0, 65535);
    const m = /\/(\d+)\s*$/.exec(t0.r.headers.get('Content-Range') || ''), total = m ? +m[1] : t0.b.length;
    if (total > RI_PORT_MAX) throw new Error('muy grande (' + Math.round(total / 1048576) + ' MB): no se lee');
    if (t0.r.status !== 206 || t0.b.length >= total) tarea = L.getDocument({ data: t0.b });
    else {
      const tr = new L.PDFDataRangeTransport(total, t0.b);
      tr.abort = () => { if (ac) ac.abort(); };   // (el lector lo llama al cerrarse: lo que siga bajando se cancela)
      tr.requestDataRange = (ini, fin) => {
        // (de a RI_PORT_TROZO, y se entrega entero: el lector espera el tramo que pidio en una sola entrega)
        (async () => {
          const partes = []; let n = 0;
          for (let a = ini; a < fin; a += RI_PORT_TROZO) { const x = await trozo(a, Math.min(fin, a + RI_PORT_TROZO) - 1); partes.push(x.b); n += x.b.length; }
          sigue();
          const todo = partes.length === 1 ? partes[0] : new Uint8Array(n); if (partes.length > 1) { let o = 0; for (const p of partes) { todo.set(p, o); o += p.length; } }
          tr.onDataRange(ini, todo);
        })().catch(e => falla(e));
      };
      tarea = L.getDocument({ range: tr, disableAutoFetch: true, disableStream: true, rangeChunkSize: 65536 });
    }
    const doc = await tope(tarea.promise, 60000);
    const pg = await tope(doc.getPage(1), 60000);
    const tc = await tope(pg.getTextContent(), 60000);
    return (tc.items || []).map(it => String(it.str || '') + (it.hasEOL ? '\n' : ' ')).join('').replace(/[ \t]+\n/g, '\n');
  } finally {
    if (ac) ac.abort();   // (nada de este documento sigue bajando despues)
    if (corte) corte.signal.removeEventListener('abort', alCortar);
    if (tarea) { try { Promise.resolve(tarea.destroy()).catch(() => {}); } catch (e) {} }
  }
}
/** Lee las portadas pendientes (una a una) y guarda lo leido (sus lineas, no la especialidad: esa se decide con las reglas vigentes)
 *  en el servidor, de a 10 por proyecto. El tablero se rehace al terminar (no a cada rato: no se pierden los grupos abiertos). */
async function riPortadasLee() {
  const A = RI.A; if (!A || RI_PORT.leyendo) return;
  const lista = riPortDivide(riPortPendientes(A)).leer, region = riRegionDe(A), clave0 = RI_PORT.clave;
  if (!lista.length) { RI_PORT.aviso = 'No hay portadas por leer (los PDF de más de ' + Math.round(RI_PORT_MAX / 1048576) + ' MB no se leen).'; return riRefresca(); }
  const L = RI_PORT.leyendo = { n: lista.length, i: 0, actual: '', parar: false, fallas: [], halladas: 0, sinTexto: 0, leidas: 0, corte: typeof AbortController === 'function' ? new AbortController() : null };
  const porGuardar = new Map();   // pid -> { k: {...} }
  const guarda = async (pid) => {
    const docs = porGuardar.get(pid); if (!docs || !Object.keys(docs).length) return;
    porGuardar.set(pid, {});
    try {
      const r = await fetch('/api/portal/' + encodeURIComponent(pid) + '/portadas', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ docs }) });
      const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.mensaje || j.error || ('HTTP ' + r.status));
    } catch (e) { L.fallas.push('no se guardó en el servidor: ' + e.message); }
  };
  riRefresca();
  for (const d of lista) {
    if (L.parar) break;
    if (RI_PORT.clave !== clave0) { L.parar = true; break; }   // (se cambio de proyecto: se detiene)
    L.i++; L.actual = d.fila.nombre; riPortadaPinta();
    let res;
    try {
      const txt = await riPortadaTexto(d.pid, d.fila, region, L.corte);
      const letras = txt.replace(/\s+/g, '').length;
      res = { texto: riPortadaRecorta(txt), nombre: String(d.fila.nombre || '').slice(0, 160), sinTexto: letras < 20, cuando: new Date().toISOString() };
      L.leidas++; if (riEspDePortada(res.texto, A.P).esp) L.halladas++; else if (res.sinTexto) L.sinTexto++;
    } catch (e) { if (L.parar) break; L.fallas.push(d.fila.nombre + ': ' + ((e && e.message) || e)); continue; }
    if (RI_PORT.clave !== clave0) { L.parar = true; break; }
    RI_PORT.docs[d.k] = res;
    const g = porGuardar.get(d.pid) || {}; g[d.k] = res; porGuardar.set(d.pid, g);
    if (Object.keys(g).length >= 10) await guarda(d.pid);
  }
  for (const pid of porGuardar.keys()) await guarda(pid);
  RI_PORT.leyendo = null; if (L.leidas) RI_PORT.ver++;
  RI_PORT.aviso = (L.parar ? 'Lectura de portadas detenida' : 'Portadas leídas') + ': ' + fmtRI(L.i) + ' de ' + fmtRI(L.n) + ' documento(s); en ' + fmtRI(L.halladas) + ' se encontró la especialidad' +
    (L.sinTexto ? '; ' + fmtRI(L.sinTexto) + ' sin texto (escaneados)' : '') + (L.fallas.length ? '. No se pudieron leer ' + fmtRI(L.fallas.length) + ': ' + L.fallas.slice(0, 3).join(' | ') : '') + '. Queda guardado para todos.';
  riRefresca();
}
/** El avance de la lectura de portadas, sin redibujar todo el tablero. */
function riPortadaPinta() {
  const L = RI_PORT.leyendo, el = typeof document !== 'undefined' && document.getElementById('riPortAvance');
  if (el && L) el.textContent = 'Leyendo portadas: ' + fmtRI(L.i) + ' de ' + fmtRI(L.n) + ' — ' + L.actual;
}
function riRefresca() { if (typeof poTablero === 'function') poTablero(); }
async function riCargaReglas() {
  if (RI.cargando || RI.cargadas) return;
  RI.cargando = true;
  try {
    const r = await fetch(riEnlace() ? '/api/enlace/relacion-reglas' : '/api/portal/relacion-reglas', { credentials: 'include', cache: 'no-store' });
    const j = await r.json();
    if (!r.ok) throw new Error(j.mensaje || j.error || ('HTTP ' + r.status));
    RI.guardadas = j.reglas || null; RI.reglas = j.reglas || null; RI.quien = j.quien || ''; RI.cuando = j.cuando || ''; RI.puedeEditar = !!j.puedeEditar; RI.error = '';
  } catch (e) { RI.error = 'No se pudieron leer las reglas guardadas (' + e.message + '): se usan las de fábrica.'; RI.reglas = null; }
  RI.cargando = false; RI.cargadas = true; RI.firma = '';
  riRefresca();
}
function riReglasVigentes() { return RI.reglas || RI_REGLAS_BASE; }

/**
 * Lo llama el portal al armar "Flujos de trabajo e incidencias" (poTableroPestana), con sus filas de incidencias (inc):
 * a cada una le pone su "tipo de documento", "especialidad" y "grupo de incidencias" (dimensiones del tablero, con sus
 * mismos filtros). El analisis se calcula UNA vez por seleccion y reglas, en segundo plano (con miles de incidencias tarda
 * un momento); mientras, se dice. det.fi.incObj: las incidencias completas del analisis guardado (alineadas con inc).
 */
function riFi(det, inc) {
  if (!RI.cargadas) { riCargaReglas(); return { estado: 'reglas', n: inc.length }; }
  const fi = (det && det.fi) || {}, objs0 = Array.isArray(fi.incObj) && fi.incObj.length === inc.length ? fi.incObj : null;
  const fn = typeof window !== 'undefined' && typeof window.__repEstado === 'function' ? window.__repEstado : null;
  if (fn !== RI.estadoFn) { RI.estadoFn = fn; RI.montaje++; }   // otro reporte (otro proyecto, o "Actualizar analisis")
  const P0 = typeof PO !== 'undefined' ? PO : {};
  // (con la fecha de la extraccion y una huella de las filas: la relectura de cada 5 minutos puede traer otras descripciones o estados)
  { const cl = riCatClaveVista(), re = RI_PORT.reintento; if (cl && RI_PORT.clave !== cl && RI_PORT.cargando !== cl && !(re && re.clave === cl && Date.now() < re.t)) riPortCarga(cl); }   // v1.423: lo leido de las portadas
  const firma = [RI.montaje, P0.sel, inc.length, objs0 ? 'o' : 's', RI.reglasVer, P0.repFirma || '', fi.fecha || '', fi.hora || '', riHuella(inc), RI_PORT.ver].join('|');
  if (firma !== RI.firma) {
    if (RI.calculando !== firma) {
      RI.calculando = firma;
      try { const el = document.getElementById('riFi'); RI.alto = el ? el.offsetHeight : 0; } catch (e) { RI.alto = 0; }   // (mientras calcula, el mismo alto: la pagina no salta)
      const objs = objs0 || inc.map(x => ({ n: x.n, ti: x.ti, d: x.desc, di: x.di, o: x.o, e: x.estado, f: x.f }));
      setTimeout(() => {
        if (RI.calculando !== firma) return;
        try {
          let ub = null;
          try { ub = objs0 && typeof window.__repUbica === 'function' ? window.__repUbica(objs) : null; } catch (e) { ub = null; }
          RI.A = riAnaliza(objs, ub, riReglasVigentes(), riPortadaDe); RI.A.conDocs = !!objs0; RI.fallo = '';   // v1.423: + la portada
        } catch (e) { RI.A = null; RI.fallo = (e && e.message) || String(e); }
        RI.firma = firma; RI.calculando = ''; RI.ver = 30; RI.abiertos = new Set();
        // un filtro por un grupo, un tipo o una especialidad que ya no existe (otras reglas u otra seleccion) se quita
        try {
          const F = P0.filtros || {}, A = RI.A, hay = { tipo: new Set(), esp: new Set(), grupo: new Set() };
          if (A) { for (const c of A.cls) { hay.tipo.add(String(c.tipo)); hay.esp.add(String(c.esp)); } for (const g of A.grupos) hay.grupo.add(g.clave); hay.grupo.add('(sin grupo)'); }
          for (const k of ['tipo', 'esp', 'grupo']) { const v = F['i:' + RI_DIM[k]]; if (v != null && !hay[k].has(String(v))) delete F['i:' + RI_DIM[k]]; }
        } catch (e) {}
        riRefresca();
      }, 30);
    }
    return { estado: 'calculando', n: inc.length };
  }
  if (!RI.A) return { estado: 'error', n: inc.length };
  const A = RI.A;
  inc.forEach((x, i) => { const c = A.cls[i]; if (!c) return; x[RI_DIM.tipo] = c.tipo; x[RI_DIM.esp] = c.esp; x[RI_DIM.grupo] = c.grupo ? A.grupos[c.grupo - 1].clave : '(sin grupo)'; x.__ri = i; });
  RI.hoyFi = String(fi.fecha || '').slice(0, 10);   // v1.421: el dia de la lectura (corte del grafico por categoria)
  try { riCatAplica(A, inc); } catch (e) { for (const x of inc) x[RI_DIM.cat] = 'Otros'; }   // v1.421: la categoria de cada incidencia (la de su grupo)
  return { estado: 'listo', A, n: inc.length };
}

/** Una huella corta de las filas de incidencias (N.º, titulo, descripcion, estado, Disciplina): si cambia, se recalcula. Pura. */
function riHuella(inc) {
  let h = 2166136261;
  const pon = (v) => { const t = v == null ? '' : String(v); for (let k = 0; k < t.length; k++) { h ^= t.charCodeAt(k); h = Math.imul(h, 16777619); } h ^= 31; h = Math.imul(h, 16777619); };
  for (const x of inc || []) { pon(x.n); pon(x.ti); pon(x.desc); pon(x.estado); pon(x.di); }
  return (h >>> 0).toString(36);
}
/** Los filtros 'i:' del tablero con los que se filtra: mientras el analisis no esta listo, sin los de sus dimensiones (las
 *  filas aun no las traen y el tablero quedaria vacio); vuelven solos al terminar. */
function riFiltrosListos(Fi, est) {
  if (!est || est.estado === 'listo') return Fi;
  const o = Object.assign({}, Fi); for (const d of Object.values(RI_DIM)) delete o[d]; return o;
}

/* ---- el dibujo (las cajas del tablero: .caja con data-caja y su boton "ver en grande"; los clics con data-graf) ---- */
const fmtRI = (n) => Number(n || 0).toLocaleString('es-PE');
const riG = (d) => 'px-i:' + d;   // el id de un grafico del tablero para una dimension (filtro 'i:<dimension>')
function riCajaHtml(id, titulo, cuerpo, ancha) {
  return '<div class="caja riCaja' + (ancha ? ' riAncha' : '') + '" data-caja="' + riEsc(id) + '"><h2><span>' + titulo + '</span><button class="zoom" data-zoom="' + riEsc(id) + '" title="Ver en grande">⤢</button></h2>' + cuerpo + '</div>';
}
/** "Tipo de documento -> especialidades": cada tipo con su total y sus especialidades (clic: filtra). */
function riArbolHtml(filas, F) {
  const M = riMatriz(filas, RI_DIM.tipo, RI_DIM.esp), sT = F[RI_DIM.tipo], sE = F[RI_DIM.esp];
  if (!M.filas.length) return '<div class="vacio">Sin datos</div>';
  return '<div class="riArbol">' + M.filas.map(t => {
    const esp = Object.entries(M.m[t] || {}).sort((a, b) => b[1] - a[1]);
    return '<div class="riFila"><div class="riNodo' + (String(sT) === t ? ' on' : '') + '" data-graf="' + riG(RI_DIM.tipo) + '" data-k="' + riEsc(t) + '" title="Clic: solo este tipo de documento"><b>' + riEsc(t) + '</b><span>' + fmtRI(M.totF[t]) + '</span></div>' +
      '<div class="riFlecha">→</div><div class="riHojas">' + esp.slice(0, 10).map(([e, n]) => '<span class="riChip' + (String(sT) === t && String(sE) === e ? ' on' : '') + '" data-graf="' + riG(RI_DIM.tipo) + '" data-k="' + riEsc(t) + '" data-graf2="' + riG(RI_DIM.esp) + '" data-k2="' + riEsc(e) + '" title="' + riEsc(t + ' → ' + e + ': ' + fmtRI(n)) + '">' + riEsc(e) + ' <b>' + fmtRI(n) + '</b></span>').join('') +
      (esp.length > 10 ? '<span class="hint">y ' + (esp.length - 10) + ' más</span>' : '') + '</div></div>';
  }).join('') + '</div>';
}
/** v1.412: de estas dimensiones, las que se eligieron en ESTA caja (`caja`: su data-caja; el portal anota donde se eligio cada filtro). */
function riPropias(caja, dims) {
  const o = typeof PO !== 'undefined' && PO && PO.filtroOrigen ? PO.filtroOrigen : {};
  return dims.filter(d => o['i:' + d] === caja);
}
/** v1.434: el "por que" de un tipo, en palabras (lo que devuelve riTipoDoc en `por`). Pura. */
function riPorQueTxt(por) {
  const p = String(por || '');
  if (!p) return 'ninguna señal (ni extensión, ni nombre, ni código, ni palabra)';
  if (p === 'nombre') return 'lo dice el nombre o la descripción del documento';
  if (p === 'palabra') return 'una palabra del nombre, la descripción o la carpeta';
  if (/^extension /.test(p)) return 'la extensión ' + p.slice(10);
  if (/^codigo /.test(p)) return 'el código ' + p.slice(7) + ' (del nombre o de una carpeta)';
  if (/^respaldo /.test(p)) return 'solo la extensión ' + p.slice(9) + ' (sin otra señal)';
  return p;
}
/** v1.434: de unas filas del tablero, por tipo: cuantas incidencias por cada "por que" y sus documentos. -> { tipo: { por: { n, docs: { nombre: n } } } }. */
function riPorQueTipos(filas) {
  const o = Object.create(null), cls = (RI.A && RI.A.cls) || [];
  for (const x of filas || []) {
    const c = cls[x.__ri]; if (!c) continue;
    const t = c.tipo, p = c.tipoPor || '', d = (c.fila && c.fila.nombre) || c.x.doc || '';
    const a = (o[t] = o[t] || Object.create(null)), b = (a[p] = a[p] || { n: 0, docs: Object.create(null) });
    b.n++; if (d) b.docs[d] = (b.docs[d] || 0) + 1;
  }
  return o;
}
function riPorQueTitulo(tipo, porT) {
  const l = Object.entries(porT || {}).sort((a, b) => b[1].n - a[1].n).map(([p, b]) => fmtRI(b.n) + ' por ' + riPorQueTxt(p));
  return tipo + (l.length ? ' — de dónde sale: ' + l.join('; ') : '');
}
/**
 * v1.434 — POR QUE CADA TIPO DE DOCUMENTO (Erick, 02/11/2026, Otuzco: "me indicas planos, pero son planes... no he verificado si es el caso de
 * todos"). Por tipo y por señal (extension, nombre, codigo, palabra), cuantas incidencias y sus documentos (los 8 con mas incidencias): para
 * verificar de un vistazo que un "Plano" lo es y, si no, saber que codigo o palabra lo hizo plano (y corregirlo en las reglas).
 */
function riPorQueHtml(filas) {
  const porQ = riPorQueTipos(filas), tipos = Object.keys(porQ).sort((a, b) => riSumaN(porQ[b]) - riSumaN(porQ[a]) || a.localeCompare(b, 'es'));
  if (!tipos.length) return '';
  const filasH = [];
  for (const t of tipos) for (const [p, b] of Object.entries(porQ[t]).sort((x, y) => y[1].n - x[1].n)) {
    const docs = Object.entries(b.docs).sort((x, y) => y[1] - x[1]), mas = docs.length > 8 ? ' y ' + fmtRI(docs.length - 8) + ' más' : '';
    filasH.push('<tr><td>' + riEsc(t) + '</td><td>' + riEsc(riPorQueTxt(p)) + '</td><td class="riTot">' + fmtRI(b.n) + '</td><td>' + docs.slice(0, 8).map(([d, n]) => riEsc(d) + ' <span class="hint">(' + fmtRI(n) + ')</span>').join('<br>') + riEsc(mas) + '</td></tr>');
  }
  return '<details class="riPorQueD" id="riPorQue"><summary>Por qué cada tipo de documento (de dónde sale: extensión, nombre, código o palabra)</summary>' +
    '<div class="hint">Si un documento no es del tipo que dice, agrega o cambia su código o su palabra en «Reglas de clasificación». Entre paréntesis, sus incidencias.</div>' +
    '<div class="riScroll"><table class="tabla"><tr><th>Tipo</th><th>Por qué</th><th>Incidencias</th><th>Documentos</th></tr>' + filasH.join('') + '</table></div></details>';
}
function riSumaN(porT) { let n = 0; for (const b of Object.values(porT || {})) n += b.n; return n; }
/** Matriz tipo de documento x especialidad (una celda filtra por las dos; la fila o la columna, por la suya). */
function riMatrizHtml(filas, F) {
  const M = riMatriz(filas, RI_DIM.tipo, RI_DIM.esp), sT = F[RI_DIM.tipo] != null ? String(F[RI_DIM.tipo]) : '', sE = F[RI_DIM.esp] != null ? String(F[RI_DIM.esp]) : '';
  const porQ = riPorQueTipos(filas);   // v1.434: de donde sale cada tipo (al pasar el raton por su fila)
  if (!M.filas.length) return '<div class="vacio">Sin datos</div>';
  const max = Math.max(1, ...M.filas.map(f => Math.max(0, ...M.cols.map(c => (M.m[f] || {})[c] || 0))));
  const celda = (f, c) => {
    const v = (M.m[f] || {})[c] || 0, a = v ? 0.1 + 0.75 * v / max : 0, on = (sT === f && (!sE || sE === c)) || (!sT && sE === c);
    return '<td' + (v ? ' data-graf="' + riG(RI_DIM.tipo) + '" data-k="' + riEsc(f) + '" data-graf2="' + riG(RI_DIM.esp) + '" data-k2="' + riEsc(c) + '"' : '') + ' title="' + riEsc(f + ' × ' + c + ': ' + fmtRI(v)) + '" class="' + (on ? 'on' : '') + '" style="background:' + (v ? 'rgba(44,196,214,' + a.toFixed(2) + ')' : 'transparent') + (v ? ';cursor:pointer' : '') + '">' + (v ? fmtRI(v) : '') + '</td>';
  };
  return '<div class="riScroll"><table class="tabla riMat"><tr><th>Tipo \\ Especialidad</th>' +
    M.cols.map(c => '<th class="riVert' + (sE === c ? ' on' : '') + '" data-graf="' + riG(RI_DIM.esp) + '" data-k="' + riEsc(c) + '" title="' + riEsc(c) + '"><span>' + riEsc(String(c).slice(0, 34)) + '</span></th>').join('') + '<th>Total</th></tr>' +
    M.filas.map(f => '<tr><th class="riFilaT' + (sT === f ? ' on' : '') + '" data-graf="' + riG(RI_DIM.tipo) + '" data-k="' + riEsc(f) + '" title="' + riEsc(riPorQueTitulo(f, porQ[f])) + '">' + riEsc(f) + '</th>' + M.cols.map(c => celda(f, c)).join('') + '<td class="riTot">' + fmtRI(M.totF[f]) + '</td></tr>').join('') +
    '<tr><th>Total</th>' + M.cols.map(c => '<td class="riTot" data-graf="' + riG(RI_DIM.esp) + '" data-k="' + riEsc(c) + '">' + fmtRI(M.totC[c]) + '</td>').join('') + '<td class="riTot"><b>' + fmtRI(M.total) + '</b></td></tr></table></div>';
}
/**
 * La AGRUPACION (como la imagen de Erick): una fila por grupo de incidencias iguales o parecidas, con su descripcion y una
 * columna por especialidad (cuantas incidencias del grupo coloco cada una). Los grupos se ven todos aunque se elija uno
 * (se resalta); un clic en la descripcion filtra el tablero por el grupo; en una celda, por el grupo y la especialidad.
 */
function riGruposHtml(A, inc, F, salvo) {   // v1.412: salvo, las dimensiones que se ven completas (las elegidas en ella misma)
  const D = RI_DIM, base = riSinFiltros(inc, F, salvo || [D.grupo, D.esp]);
  const porG = new Map();
  for (const x of base) { const c = A.cls[x.__ri]; if (!c || !c.grupo) continue; let g = porG.get(c.grupo); if (!g) porG.set(c.grupo, g = { n: 0, esp: Object.create(null), m: [] }); g.n++; g.esp[c.esp] = (g.esp[c.esp] || 0) + 1; g.m.push(x.__ri); }
  let filas = [...porG.entries()].map(([id, v]) => ({ g: A.grupos[id - 1], v })).sort((a, b) => b.v.n - a.v.n || a.g.id - b.g.id);
  const q = riNorm(RI.q);
  if (q) filas = filas.filter(f => riNorm([f.g.desc, 'G' + f.g.id, Object.keys(f.v.esp).join(' '), f.v.m.map(i => A.cls[i].x.n).join(' ')].join(' ')).includes(q));
  const tot = Object.create(null); for (const f of filas) for (const [e, k] of Object.entries(f.v.esp)) tot[e] = (tot[e] || 0) + k;
  const cols = Object.keys(tot).sort((a, b) => tot[b] - tot[a] || a.localeCompare(b, 'es'));
  const sG = F[D.grupo] != null ? String(F[D.grupo]) : '', sE = F[D.esp] != null ? String(F[D.esp]) : '';
  const nAgr = filas.reduce((a, f) => a + f.v.n, 0), max = Math.max(1, ...filas.map(f => Math.max(0, ...Object.values(f.v.esp))));
  let h = '<div class="riBusca"><input type="search" data-ri-q="1" placeholder="Buscar en los grupos (descripción, especialidad o N.º)..." value="' + riEsc(RI.q) + '"><span class="hint">' +
    fmtRI(filas.length) + ' grupo(s) con ' + fmtRI(nAgr) + ' de ' + fmtRI(base.length) + ' incidencia(s)</span></div>';
  if (!filas.length) return h + '<div class="vacio">Ningún grupo con estos filtros.</div>';
  const vis = filas.slice(0, RI.ver), nc = cols.length + 5;   // v1.421: + Categoria
  const puedeCat = RI_CATM.puedeEditar && !riEnlace() && riCatClaveVista() !== '__portafolio' && !RI_CATM.guardando;   // v1.421
  h += '<div class="riScroll riScrollG"><table class="tabla riGr"><tr><th>N.º</th><th class="riDescCab">Descripción de incidencia</th><th title="Automática por las palabras de las reglas; elige una para fijarla a mano (se guarda para todos)">Categoría</th>' +
    cols.map(e => '<th class="riVert' + (sE === e ? ' on' : '') + '" data-graf="' + riG(D.esp) + '" data-k="' + riEsc(e) + '" title="' + riEsc(e) + ': ' + fmtRI(tot[e]) + '"><span>' + riEsc(String(e).slice(0, 34)) + '</span></th>').join('') + '<th>Total</th></tr>';
  for (const f of vis) {
    const g = f.g, on = sG === g.clave, abierto = RI.abiertos.has(g.id);
    h += '<tr class="' + (on ? 'on' : '') + '"><td class="riNum"><button class="riAbre" data-ri-abre="' + g.id + '" title="' + (abierto ? 'Ocultar' : 'Ver') + ' sus incidencias">' + (abierto ? '▾' : '▸') + '</button>G' + g.id + '</td>' +
      '<td class="riDesc" data-graf="' + riG(D.grupo) + '" data-k="' + riEsc(g.clave) + '" title="' + riEsc(g.desc + ' · ' + g.razones.map(r => RI_RAZONES[r]).join(', ') + ' · ' + g.docs + ' documento(s) · clic: filtra todo por este grupo') + '">' + riEsc(g.desc.length > 220 ? g.desc.slice(0, 219) + '…' : g.desc) + '</td>' +
      riCatCelda(g, puedeCat) +   // v1.421
      cols.map(e => { const v = f.v.esp[e] || 0, a = v ? 0.12 + 0.7 * v / max : 0; return '<td class="riCel' + (on && sE === e ? ' on' : '') + '"' + (v ? ' data-graf="' + riG(D.grupo) + '" data-k="' + riEsc(g.clave) + '" data-graf2="' + riG(D.esp) + '" data-k2="' + riEsc(e) + '" title="' + riEsc('G' + g.id + ' · ' + e + ': ' + fmtRI(v)) + '" style="cursor:pointer;background:rgba(44,196,214,' + a.toFixed(2) + ')"' : '') + '>' + (v ? fmtRI(v) : '') + '</td>'; }).join('') +
      '<td class="riTot" data-graf="' + riG(D.grupo) + '" data-k="' + riEsc(g.clave) + '">' + fmtRI(f.v.n) + '</td></tr>';
    if (abierto) {
      const m = f.v.m.slice().sort((a, b) => (+A.cls[a].x.n || 0) - (+A.cls[b].x.n || 0));
      h += '<tr class="riMiembros"><td colspan="' + nc + '"><table class="tabla"><tr><th>N.º</th><th>Especialidad</th><th>Tipo de documento</th><th>Documento</th><th>Estado</th><th>Descripción</th></tr>' +
        m.slice(0, 200).map(i => { const c = A.cls[i]; return '<tr data-inc-n="' + riEsc(c.x.n) + '" style="cursor:pointer" title="Clic: verla en el cuadro de descripciones"><td>#' + riEsc(c.x.n) + '</td><td>' + riEsc(c.esp) + '</td><td>' + riEsc(c.tipo) + '</td><td>' + riEsc((c.fila && c.fila.nombre) || c.x.doc || '') + '</td><td>' + riEsc(c.x.e || '') + '</td><td>' + riEsc(String(c.x.d || '').slice(0, 240)) + '</td></tr>'; }).join('') +
        (m.length > 200 ? '<tr><td colspan="6" class="hint">Las primeras 200 de ' + fmtRI(m.length) + ' (todas en el Excel).</td></tr>' : '') + '</table></td></tr>';
    }
  }
  h += '<tr><th></th><th>Total</th><th></th>' + cols.map(e => '<td class="riTot" data-graf="' + riG(D.esp) + '" data-k="' + riEsc(e) + '">' + fmtRI(tot[e]) + '</td>').join('') + '<td class="riTot"><b>' + fmtRI(nAgr) + '</b></td></tr></table></div>';
  if (filas.length > RI.ver) h += '<button data-ri-accion="mas">Mostrar ' + Math.min(30, filas.length - RI.ver) + ' grupos más (quedan ' + fmtRI(filas.length - RI.ver) + ')</button>';
  return h;
}
/** v1.421: la celda de la categoria de un grupo: un selector (automatica o fijada a mano) con su color. */
function riCatCelda(g, puede) {
  // v1.423: la automatica es la de la IA si la clasifico (con su porque) y, si no, la de las reglas (con sus palabras)
  const fija = g.catMano || '', col = RI_CAT_COLOR[g.cat] || '#7d8b98';
  const auto = g.catIA ? g.catIA.cat : (g.catAuto || 'Otros'), fuente = g.catIA ? 'IA' : 'Auto';
  const porque = g.catIA ? 'IA' + (g.catIA.p ? ' (' + g.catIA.p + ')' : '') + ': ' + (g.catIA.r || 'sin explicación') : 'Reglas: ' + ((g.catPal || []).length ? 'palabras ' + g.catPal.slice(0, 6).map(w => '«' + w + '»').join(', ') : 'ninguna palabra de las reglas (queda en Otros)');
  const ops = '<option value=""' + (fija ? '' : ' selected') + '>' + fuente + ' · ' + riEsc(auto) + '</option>' + RI_CATS.map(k => '<option value="' + riEsc(k) + '"' + (fija === k ? ' selected' : '') + '>' + riEsc(k) + '</option>').join('');
  const tit = (fija ? 'Fijada a mano: ' + fija + ' (elige «' + fuente + '» para volver a la automática). ' : '') + (fija ? 'La automática sería ' + auto + ' — ' : auto + ' — ') + porque + (!fija && puede ? ' (elige otra para fijarla)' : '');
  return '<td class="riCatCel"><span class="riCatDot" style="background:' + col + '"></span><select data-ri-cat="' + g.id + '"' + (puede ? '' : ' disabled') + ' title="' + riEsc(tit) + '"' + (fija ? ' class="mano"' : g.catIA ? ' class="ia"' : '') + '>' + ops + '</select>' +
    '<span class="riPorque" title="' + riEsc(tit) + '">' + (g.catIA && !fija ? 'IA' : '?') + '</span></td>';
}
/** Lo que se agrega a "Flujos de trabajo e incidencias" (debajo de sus graficos): est, lo que devolvio riFi. */
function riFiHtml(est, inc, F) {
  F = F || {};
  let h = '<div id="riFi"><style>' + riCss() + '</style>';
  const titulo = '<h3 class="riSec">Incidencias según tipo de documento y agrupación de incidencias iguales o similares</h3>';
  if (!est || est.estado !== 'listo') {
    const msg = est && est.estado === 'calculando' ? 'Calculando el tipo de documento, la especialidad y la agrupación de ' + fmtRI(est.n) + ' incidencia(s)...'
      : est && est.estado === 'reglas' ? 'Leyendo las reglas de clasificación...' : 'No se pudo armar el análisis: ' + riEsc(RI.fallo || 'sin detalle');
    // (con el alto de antes, y las cajas vacias para que "ver en grande" siga abierta y se llene al terminar)
    const ids = [['ri-arbol', 'Tipo de documento → especialidades'], [riG(RI_DIM.tipo), 'Incidencias por tipo de documento'], ['ri-matriz', 'Matriz: tipo de documento × especialidad'], ['ri-cat', 'Incidencias sin resolver por categoría'], ['ri-grupos', 'Agrupación de incidencias iguales o similares']];
    const alto = est && est.estado === 'calculando' && RI.alto > 0 ? ' style="min-height:' + Math.round(RI.alto) + 'px"' : '';
    return h.replace('<div id="riFi">', '<div id="riFi"' + alto + '>') + titulo + '<div class="vacio" id="riCalculando">' + msg + '</div>' +
      ids.map(([id, t]) => '<div class="caja" data-caja="' + riEsc(id) + '" hidden><h2><span>' + t + '</span></h2><div class="vacio">' + msg + '</div></div>').join('') + '</div>';
  }
  const A = est.A, D = RI_DIM;
  const vis = riSinFiltros(inc, F, []);
  RI.ultimo = { idx: vis.map(x => x.__ri) };
  const reglasTxt = RI.probando ? 'reglas de prueba (sin guardar)' : RI.guardadas ? 'reglas guardadas' + (RI.quien ? ' por ' + riEsc(RI.quien) : '') + (RI.cuando ? ' el ' + new Date(RI.cuando).toLocaleDateString('es-PE') : '') : 'reglas de fábrica';
  h += '<div class="riCab">' + titulo + '<div class="riBotones">' + (riEnlace() ? '' : '<button data-ri-accion="excel" title="Tipo x especialidad, la agrupación, las incidencias y las reglas, con lo que dejan los filtros">Exportar a Excel</button>') +
    '<button data-ri-accion="reglas">Reglas de clasificación</button></div></div>' +
    '<div class="hint riNota"><b>Especialidad</b>: la del título de la incidencia (quien la colocó); si el título no la dice, la Disciplina; si tampoco, la del documento (los códigos y palabras de su nombre y sus carpetas) y, en último caso, la de su portada. Un valor que no es una especialidad («Corrección», «Planos», «General»...) no se usa. ' + reglasTxt + '.</div>';
  if (RI.error) h += '<div class="chip">' + riEsc(RI.error) + '</div>';
  if (RI.avisoTop) h += '<div class="chip">' + riEsc(RI.avisoTop) + '</div>';
  if (!A.conDocs) h += '<div class="chip">Sin el análisis guardado del proyecto no se sabe el documento de cada incidencia: el tipo de documento queda «' + riEsc(RI_SIN.tipo) + '» y se agrupa solo por la descripción. El administrador lo arma con «Actualizar análisis».</div>';
  // ---- PARTE I ----
  h += '<div class="graf riGraf">' +
    riCajaHtml('ri-arbol', 'Tipo de documento → especialidades', riArbolHtml(riSinFiltros(inc, F, [D.tipo]), F)) +
    (typeof poBarras === 'function' ? poBarras(riCuenta(riSinFiltros(inc, F, [D.tipo]), D.tipo), 'Incidencias por tipo de documento', null, { id: riG(D.tipo), sel: F[D.tipo] == null ? null : String(F[D.tipo]), todas: true }) : '') +
    '</div>';
  // v1.412: la matriz sigue TODOS los filtros del tablero, tambien el tipo de documento y la especialidad elegidos en OTRO
  // grafico (las barras por tipo, el arbol, la agrupacion); solo lo elegido en ella misma la deja completa, con lo elegido marcado
  const sM = riPropias('ri-matriz', [D.tipo, D.esp]), Fm = Object.create(null); for (const d of sM) if (F[d] != null) Fm[d] = F[d];
  h += riCajaHtml('ri-matriz', 'Matriz: tipo de documento × especialidad', riMatrizHtml(riSinFiltros(inc, F, sM), Fm), true);
  h += riPorQueHtml(vis);   // v1.434: por que cada tipo (con sus documentos)
  // v1.423: la portada de los documentos de las incidencias que siguen sin especialidad (el caso extremo)
  {
    const dv = riPortDivide(riPortPendientes(A)), pend = dv.leer, nSin = vis.filter(x => { const c = A.cls[x.__ri]; return c && c.esp === RI_SIN.esp; }).length;
    const nPort = vis.filter(x => { const c = A.cls[x.__ri]; return c && c.espPor === 'portada del documento'; }).length;
    if (RI_PORT.leyendo) h += '<div class="chip riPort"><span id="riPortAvance">Leyendo portadas: ' + fmtRI(RI_PORT.leyendo.i) + ' de ' + fmtRI(RI_PORT.leyendo.n) + ' — ' + riEsc(RI_PORT.leyendo.actual) + '</span> <button data-ri-accion="portadas-parar">Detener</button></div>';
    else if (nSin || nPort) h += '<div class="hint riNota riPort">' + fmtRI(nSin) + ' incidencia(s) siguen «' + riEsc(RI_SIN.esp) + '»' + (nPort ? ' · ' + fmtRI(nPort) + ' tomaron la especialidad de la portada de su documento' : '') + '.' +
      (pend.length && RI_PORT.puedeLeer ? ' <button data-ri-accion="portadas" title="Lee la primera página de cada PDF pidiéndolo por partes y busca su especialidad; queda guardado para todos. Puede bajar hasta ' + fmtRI(dv.mb) + ' MB en total (lo que el PDF obligue a leer).">Leer la portada de ' + fmtRI(pend.length) + ' documento(s)</button>' : pend.length ? ' (' + fmtRI(pend.length) + ' documento(s) con portada por leer: lo hace un miembro o el administrador con su sesión).' : '') +
      (dv.grandes.length ? ' ' + fmtRI(dv.grandes.length) + ' PDF de más de ' + Math.round(RI_PORT_MAX / 1048576) + ' MB no se leen (su especialidad se agrega en «Reglas de clasificación» o en el nombre del documento).' : '') + '</div>';
    if (RI_PORT.aviso && !RI_PORT.leyendo) h += '<div class="chip">' + riEsc(RI_PORT.aviso) + '</div>';
  }
  const sinTipo = Object.create(null), noRec = Object.create(null);
  for (const x of vis) { const c = A.cls[x.__ri]; if (!c) continue; if (c.tipo === 'Otros' && c.fila) sinTipo[c.fila.nombre] = (sinTipo[c.fila.nombre] || 0) + 1; for (const v of c.espNoRec || []) { const e = noRec[v] || (noRec[v] = { n: 0, a: Object.create(null) }); e.n++; e.a[c.esp] = (e.a[c.esp] || 0) + 1; } }
  const sT = Object.entries(sinTipo).sort((a, b) => b[1] - a[1]), sE = Object.entries(noRec).sort((a, b) => b[1].n - a[1].n);
  if (sT.length || sE.length) h += '<details class="riDiag"><summary>Lo que las reglas no reconocieron (' + fmtRI(sT.length) + ' documento(s) en "Otros" · ' + fmtRI(sE.length) + ' valor(es) del título o la Disciplina que no son una especialidad)</summary><div class="riDosCol">' +
    (sT.length ? '<div><div class="hint">Documentos que quedaron en "Otros" (agrega su código o una palabra a un tipo):</div><table class="tabla">' + sT.slice(0, 40).map(([k, n]) => '<tr><td>' + riEsc(k) + '</td><td>' + fmtRI(n) + '</td></tr>').join('') + '</table></div>' : '') +
    (sE.length ? '<div><div class="hint">Valores del título o de la Disciplina que ninguna especialidad de las reglas reconoce: no se usan; esas incidencias toman la especialidad de su documento (o de su portada). Si alguno SÍ es una especialidad, agrégalo en «Reglas de clasificación».</div><table class="tabla"><tr><th>Valor</th><th>Incidencias</th><th>Quedaron en</th></tr>' +
      sE.slice(0, 60).map(([k, e]) => '<tr><td>' + riEsc(k) + '</td><td>' + fmtRI(e.n) + '</td><td>' + riEsc(Object.entries(e.a).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([q, n]) => q + ' ' + fmtRI(n)).join(' · ')) + '</td></tr>').join('') + '</table></div>' : '') +
    '</div></details>';
  // ---- PARTE II ----
  const conMarca = typeof PO_FORMA !== 'undefined' && PO_FORMA && PO_FORMA.chinchetas === true;
  const notaPin = A.conDocs && !A.conChincheta ? '<div class="chip">' + (conMarca ? 'Ninguna incidencia de esta selección tiene chincheta: se agrupan por la descripción.' :
    'Este análisis no trae las chinchetas (el elemento y el punto se guardan desde la v1.408): por ahora se agrupan solo por la descripción. Para sumar el <b>mismo elemento</b> y las <b>chinchetas cercanas</b>, el administrador debe pulsar <b>«Actualizar análisis»</b>.') + '</div>' : '';
  try { h += riCajaHtml('ri-cat', 'Incidencias sin resolver por categoría (abiertas + otras sin cerrar − cerradas, por fecha)', riCatHtml(A, inc, F), true); }   // v1.421
  catch (e) { h += '<div class="vacio">No se pudo armar el gráfico por categoría: ' + riEsc(e.message) + '</div>'; }
  h += notaPin + riCajaHtml('ri-grupos', 'Agrupación de incidencias iguales o similares (por la descripción y, en el mismo documento, por el mismo elemento o chinchetas cercanas)', riGruposHtml(A, inc, F, riPropias('ri-grupos', [D.grupo, D.esp])), true);   // v1.412: igual que la matriz
  // ---- las reglas ----
  const R = riReglasVigentes(), puede = RI.puedeEditar && !riEnlace(), B = RI.borrador || {};
  const val = (id, v) => riEsc(B[id] != null ? B[id] : v);   // lo que se esta escribiendo (sin probar) no se pierde al redibujar
  h += '<details class="riReglas" id="riReglas"' + (RI.reglasAbiertas ? ' open' : '') + '><summary>Reglas de clasificación · ' + reglasTxt + '</summary>' +
    '<div class="hint">Tipos de documento, uno por línea: <b>Tipo | extensiones | códigos | palabras | extensiones de respaldo | palabras que deciden por el nombre</b>. Gana el primero que coincida, en este orden de señales: extensión; las <b>palabras que deciden por el nombre</b>, si en el nombre o la descripción del documento aparecen las de un solo tipo (por ejemplo, «Plan de trabajo» es un plan aunque su código sea PL); código (primero del nombre y después de las carpetas, de la más honda a la más alta, p. ej. 02.04.02.02_DR); palabra (nombre, descripción o carpeta) y la extensión de respaldo. Dentro de cada campo, separa con comas (hasta 40 caracteres cada una). Una palabra entre comillas se busca entera: <b>"plan"</b> no encuentra «plano», «planta» ni «planificación».</div>' +
    '<textarea id="riTxtTipos" rows="8" spellcheck="false">' + val('riTxtTipos', riTiposATexto(riTiposAlDia(R))) + '</textarea>' +   // v1.434: al dia
    '<div class="hint">Especialidades, una por línea: <b>Especialidad | códigos | palabras</b>. Se buscan en el título de la incidencia, en su Disciplina y en la carpeta o el nombre del documento.</div>' +
    '<textarea id="riTxtEsp" rows="8" spellcheck="false">' + val('riTxtEsp', riEspsATexto(riEspsAlDia(R))) + '</textarea>' +   // v1.423: al dia
    '<div class="hint">Sinónimos para la agrupación, una línea por grupo de palabras que dicen lo mismo (p. ej. <b>fuga, filtración, goteo</b>).</div>' +
    '<textarea id="riTxtSin" rows="5" spellcheck="false">' + val('riTxtSin', riSinATexto(Array.isArray(R.sinonimos) ? R.sinonimos : RI_REGLAS_BASE.sinonimos)) + '</textarea>' +
    '<div class="hint">Categorías de los grupos de incidencias, una por línea: <b>Categoría | palabras o frases</b> (Contractuales, Planimétricas, Diseño, Criterio constructivo y Otros). Cada palabra o frase que aparece en la descripción suma tantos puntos como palabras tiene (hasta 3: lo específico pesa más); gana la que más suma (a igualdad: Contractuales, Criterio constructivo, Planimétricas, Diseño). <b>Otros</b> lleva las remisiones a otra observación y los textos sin contenido, y gana si suma tanto como la mejor; sin ninguna coincidencia, también es Otros. Lo clasificado con IA manda sobre esto, y lo fijado a mano, sobre todo.</div>' +
    '<textarea id="riTxtCat" rows="6" spellcheck="false">' + val('riTxtCat', riCatsATexto(riCatsAlDia(R))) + '</textarea>' +   // v1.421; v1.423: al dia, con las cinco
    '<div class="riCrit"><label title="Con menos de ' + RI_MIN_PINES + ' chinchetas en una vista u hoja no se mide la cercanía (la zona sale de ellas)">Chinchetas cercanas: a menos del <input id="riCerca" type="number" min="0.01" max="20" step="0.1" value="' + val('riCerca', R.cercania) + '"> % del tamaño de la zona con chinchetas</label>' +
    '<label title="Un grupo empieza con dos descripciones parecidas desde este % y suma las que se parecen, en promedio, a todo el grupo. Más bajo: grupos más grandes (problemas relacionados); más alto: solo descripciones casi iguales">Descripciones parecidas: desde <input id="riSim" type="number" min="20" max="100" step="5" value="' + val('riSim', +R.version >= 2 ? R.similitud : RI_REGLAS_BASE.similitud) + '"> % de parecido</label></div>' +
    '<div class="riBotones"><button data-ri-accion="probar">Probar sin guardar</button>' + (puede ? '<button data-ri-accion="guardar">Guardar para todos</button><button data-ri-accion="fabrica">Volver a las de fábrica</button>' : '') +
    (RI.probando ? '<button data-ri-accion="descartar">Descartar la prueba</button>' : '') + '<span class="hint" id="riMsg">' + riEsc(RI.aviso || (puede ? '' : 'Las reglas las guarda el administrador; puedes probar otras sin guardar.')) + '</span></div></details>';
  return h + '</div>';
}
function riCss() { const c = riCss0(); return c + c.replace(/#riFi /g, '#pZoomCuerpo '); }   // tambien en "ver en grande"
function riCss0() {
  return '#riFi{margin-top:16px}#riFi .riCab{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap}#riFi .riSec{margin:6px 0;font-size:14px}' +
    '#riFi .riBotones{display:flex;gap:6px;flex-wrap:wrap;align-items:center}#riFi .riNota{color:var(--suave);font-size:12px;margin:2px 0 8px}#riFi .chip{display:block;margin:6px 0}' +
    '#riFi .riGraf{margin-bottom:14px}#riFi .riAncha{margin:0 0 14px}' +
    '#riFi .riArbol .riFila{display:grid;grid-template-columns:minmax(140px,200px) 22px 1fr;align-items:center;gap:6px;margin:6px 0}' +
    '#riFi .riNodo{border:1px solid var(--borde);border-radius:6px;padding:7px 10px;display:flex;justify-content:space-between;gap:8px;cursor:pointer}#riFi .riFlecha{text-align:center;color:var(--suave)}' +
    '#riFi .riChip{display:inline-block;border:1px solid var(--borde);border-radius:12px;padding:1px 8px;margin:0 4px 4px 0;font-size:11px;cursor:pointer}#riFi .riChip.on,#riFi .riNodo.on{outline:2px solid var(--acento,#2cc4d6)}' +
    '#riFi .riScroll{overflow:auto;max-height:560px}#riFi .riScrollG{max-height:none}#riFi table.riMat,#riFi table.riGr{width:auto;min-width:420px}' +
    '#riFi th.riVert{writing-mode:vertical-rl;transform:rotate(180deg);white-space:nowrap;max-height:170px;padding:4px 2px;cursor:pointer;vertical-align:bottom}#riFi th.riVert.on,#riFi th.riFilaT.on{color:var(--acento,#2cc4d6)}' +
    '#riFi th.riFilaT{cursor:pointer;white-space:nowrap}#riFi td.riTot{text-align:center;font-weight:600;cursor:pointer}#riFi table.riMat td{text-align:center}#riFi table.riMat td.on,#riFi td.riCel.on{outline:2px solid var(--acento,#2cc4d6)}' +
    '#riFi table.riGr td.riCel{text-align:center;min-width:26px}#riFi table.riGr td.riDesc{cursor:pointer;min-width:280px;max-width:520px}#riFi table.riGr tr.on > td{background:rgba(232,176,74,.14)}' +
    '#riFi td.riNum{white-space:nowrap}#riFi .riAbre{padding:0 5px;margin-right:4px;font-size:11px}#riFi tr.riMiembros > td{padding:6px 10px 10px 30px}#riFi tr.riMiembros table{font-size:11px}' +
    '#riFi .riBusca{display:flex;gap:8px;align-items:center;margin:4px 0 8px}#riFi .riBusca input{flex:1;max-width:520px}' +
    '#riFi .riDiag{margin:0 0 14px}#riFi .riPorQueD{margin:0 0 14px}#riFi .riDosCol{display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:12px}' +
    '#riFi .riReglas{margin:6px 0 10px}#riFi .riReglas textarea{width:100%;box-sizing:border-box;font:12px/1.4 ui-monospace,Consolas,monospace;margin:4px 0 8px}' +
    '#riFi .riCrit{display:flex;gap:14px;flex-wrap:wrap;margin:4px 0 8px}#riFi .riCrit input{width:70px}' +
    // v1.421: el grafico por categoria y la columna de la agrupacion
    '#riFi .riCatRes{display:flex;gap:8px;flex-wrap:wrap;margin:6px 0 10px}#riFi .riCatChip{display:flex;flex-direction:column;gap:2px;border:1px solid var(--borde);border-radius:8px;padding:6px 10px;cursor:pointer;min-width:170px}' +
    '#riFi .riCatChip span{font-size:11.5px;color:var(--suave)}#riFi .riCatChip.on{outline:2px solid var(--acento,#2cc4d6)}' +
    '#riFi .riCatGrid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(720px,100%),1fr));gap:10px}#riFi .riCatPanel{border:1px solid var(--borde);border-radius:10px;padding:8px 10px;min-width:0}' +
    '#riFi .riCatPanel h2.riCatTit{display:flex;align-items:center;gap:8px;font-size:13px;font-weight:700;text-transform:none;letter-spacing:0;color:var(--texto);margin:0 0 2px}#riFi .riCatPanel h2.riCatTit > span{flex:1;display:flex;align-items:center;gap:8px;cursor:pointer}' +
    '#riFi .riCatTit i{display:inline-block;width:12px;height:12px;border-radius:3px}#riFi .riCatNota{font-size:11px!important;margin:0 0 4px}' +   // v1.423: cada grafico con su titulo y su ⤢
    '#riFi .riPorque{display:inline-block;margin-left:5px;min-width:16px;padding:0 3px;border:1px solid var(--borde);border-radius:8px;font-size:10px;line-height:14px;text-align:center;color:var(--suave);cursor:help}#riFi td.riCatCel select.ia{font-style:italic}' +
    '#riFi .riIA{margin:4px 0 8px}#riFi .riPort{margin:6px 0 12px}' +
    '#riFi td.riCatCel{white-space:nowrap}#riFi td.riCatCel select{font-size:11.5px;padding:2px 4px;max-width:150px}#riFi td.riCatCel select.mano{font-weight:700}#riFi .riCatDot{display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:5px;vertical-align:middle}';
}

/* ---- lo que se toca en estas cajas (delegado: vale tambien en la ventana "ver en grande"); los graficos (data-graf, y
 *      data-graf2 en las celdas) los atiende el portal como todos los del tablero ---- */
function riDentro(t) { return t && t.closest && (t.closest('#riFi') || t.closest('#pZoom')); }
function riClic(ev) {
  const t = ev.target && ev.target.closest && ev.target.closest('[data-ri-accion],[data-ri-abre]');
  if (!t || !riDentro(t)) return;
  if (t.hasAttribute('data-ri-abre')) { const id = +t.getAttribute('data-ri-abre'); if (RI.abiertos.has(id)) RI.abiertos.delete(id); else RI.abiertos.add(id); return riRefresca(); }
  return riAccion(t.getAttribute('data-ri-accion'));
}
function riCambio(ev) {   // v1.421: el selector de categoria de un grupo
  const t = ev.target; if (!t || !t.hasAttribute || !t.hasAttribute('data-ri-cat') || !riDentro(t)) return;
  riCatGuarda(+t.getAttribute('data-ri-cat'), t.value);
}
function riEntrada(ev) {
  const t = ev.target; if (!riDentro(t)) return;
  if (t.hasAttribute && t.hasAttribute('data-ri-q')) {
    RI.q = t.value; clearTimeout(RI.tq); const enZoom = !!t.closest('#pZoom');
    RI.tq = setTimeout(() => { const pos = t.selectionStart; RI.ver = 30; riRefresca();
      // la ventana grande se vuelve a copiar al redibujar: ahi se devuelve el cursor
      setTimeout(() => { const n = document.querySelector((enZoom ? '#pZoomCuerpo' : '#riFi') + ' [data-ri-q]'); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (e) {} } }, enZoom ? 80 : 0); }, 300);
    return;
  }
  if (t.closest('#riReglas') && /^ri(TxtTipos|TxtEsp|TxtSin|TxtCat|Cerca|Sim)$/.test(t.id || '')) (RI.borrador = RI.borrador || {})[t.id] = t.value;
}
function riReglasDelEditor() {
  const g = (id) => (document.getElementById(id) || {}).value;
  return { version: 2, espVersion: 2, catVersion: 2, tiposVersion: 2, tipos: riTextoATipos(g('riTxtTipos')), especialidades: riTextoAEsps(g('riTxtEsp')), sinonimos: riTextoASin(g('riTxtSin')), categorias: riTextoACats(g('riTxtCat')),   // v1.421; v1.423: al dia
    cercania: +g('riCerca') || RI_REGLAS_BASE.cercania, similitud: +g('riSim') || RI_REGLAS_BASE.similitud };
}
async function riAccion(a) {
  if (a === 'mas') { RI.ver += 30; return riRefresca(); }
  // v1.423: la IA y las portadas
  if (a === 'ia') return riCatIAClasifica(false);
  if (a === 'ia-todo') { if (!confirm('¿Volver a clasificar con IA todos los grupos no fijados a mano? Reemplaza lo que la IA dijo antes.')) return; return riCatIAClasifica(true); }
  if (a === 'ia-parar') { if (RI_CATM.iaCorre) { RI_CATM.iaCorre.parar = true; try { if (RI_CATM.iaCorre.ac) RI_CATM.iaCorre.ac.abort(); } catch (e) {} } return; }   // (corta tambien el pedido en curso)
  if (a === 'portadas') return riPortadasLee();
  if (a === 'portadas-parar') { if (RI_PORT.leyendo) { RI_PORT.leyendo.parar = true; try { if (RI_PORT.leyendo.corte) RI_PORT.leyendo.corte.abort(); } catch (e) {} } return; }   // (corta tambien lo que esta bajando)
  if (a === 'reglas') { RI.reglasAbiertas = true; const d = document.getElementById('riReglas'); if (d) { d.open = true; d.scrollIntoView({ behavior: 'smooth', block: 'start' }); } return; }
  if (a === 'excel') return riExcel();
  if (a === 'probar' || a === 'guardar') {
    const r = riReglasDelEditor();
    if (!r.tipos.length || !r.especialidades.length) { RI.aviso = 'Hace falta al menos un tipo de documento y una especialidad.'; return riRefresca(); }
    RI.reglasAbiertas = true;
    if (a === 'probar') { RI.reglas = r; RI.probando = true; RI.borrador = null; RI.aviso = 'Probando estas reglas (no se guardaron).'; RI.reglasVer++; return riRefresca(); }
    try {
      const res = await fetch('/api/portal/relacion-reglas', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ reglas: r }) });
      const j = await res.json();
      if (!res.ok) throw new Error(j.mensaje || j.error || ('HTTP ' + res.status));
      RI.guardadas = j.reglas; RI.reglas = j.reglas; RI.quien = j.quien || ''; RI.cuando = j.cuando || ''; RI.probando = false; RI.borrador = null; RI.aviso = 'Guardadas para todos.';
    } catch (e) { RI.aviso = 'No se guardaron: ' + e.message; }   // (lo escrito queda en el editor)
    RI.reglasVer++; return riRefresca();
  }
  if (a === 'fabrica') {
    if (!confirm('¿Volver a las reglas de fábrica para todos? Se pierden las guardadas.')) return;
    try {
      const res = await fetch('/api/portal/relacion-reglas', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ fabrica: true }) });
      const j = await res.json(); if (!res.ok) throw new Error(j.mensaje || j.error || ('HTTP ' + res.status));
      RI.guardadas = null; RI.reglas = null; RI.quien = ''; RI.cuando = ''; RI.probando = false; RI.borrador = null; RI.aviso = 'Volvieron las de fábrica.';
    } catch (e) { RI.aviso = 'No se pudo: ' + e.message; }
    RI.reglasVer++; return riRefresca();
  }
  if (a === 'descartar') { RI.reglas = RI.guardadas; RI.probando = false; RI.borrador = null; RI.aviso = 'Se descartó la prueba.'; RI.reglasVer++; return riRefresca(); }
}
async function riExcel() {
  if (!RI.A) return;
  try { RI.avisoTop = ''; await riExcel0(); }
  catch (e) { RI.avisoTop = 'No se pudo exportar a Excel: ' + ((e && e.message) || e); riRefresca(); }
}
async function riExcel0() {
  const p = typeof PO !== 'undefined' ? (PO.proyectos || []).find(x => x.id === PO.sel || x.nombre === PO.sel) : null;
  const nombre = (p && (p.nombre || p.id)) || 'proyecto';
  const F = typeof PO !== 'undefined' ? Object.entries(PO.filtros || {}).filter(([, v]) => v != null && v !== '') : [];
  const meta = [['Proyecto', nombre], ['Alcance', 'La selección de carpetas del reporte' + (F.length ? ' · filtros: ' + F.map(([k, v]) => k.split(':')[1] + ' = ' + v).join('; ') : ' · sin filtros')], ['Exportado', new Date().toLocaleString('es-PE')], []];
  const hojas = riHojas(RI.A, RI.ultimo && RI.ultimo.idx, meta);
  const z = (n) => String(n).padStart(2, '0'), d = new Date(), hoy = d.getFullYear() + '-' + z(d.getMonth() + 1) + '-' + z(d.getDate());
  const cod = riSinTildes(nombre).replace(/[^\w.-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 50) || 'proyecto';
  let X = null;
  try { X = typeof poXlsx === 'function' ? await poXlsx() : null; } catch (e) { X = null; }
  if (!X) {   // sin el lector de Excel: la agrupacion en CSV
    const csv = hojas['Agrupación'].map(r => r.map(v => { const t = String(v == null ? '' : v); return '"' + (/^[=+\-@]/.test(t) ? "'" : '') + t.replace(/"/g, '""') + '"'; }).join(';')).join('\r\n');   // (un texto que empieza con = + - @ no es una formula)
    if (typeof poBaja === 'function') poBaja('agrupacion-incidencias-' + cod + '-' + hoy + '.csv', '﻿' + csv, 'text/csv;charset=utf-8');
    return;
  }
  const wb = X.utils.book_new();
  for (const [n, aoa] of Object.entries(hojas)) { const ws = X.utils.aoa_to_sheet(aoa); ws['!cols'] = (aoa[aoa.length - 1] || []).map(() => ({ wch: 18 })); X.utils.book_append_sheet(wb, ws, n.slice(0, 31)); }
  X.writeFile(wb, 'agrupacion-incidencias-' + cod + '-' + hoy + '.xlsx');
}

if (typeof document !== 'undefined' && !window.__riEnganchado) {
  window.__riEnganchado = true;
  document.addEventListener('click', riClic, true);
  document.addEventListener('input', riEntrada);
  document.addEventListener('change', riCambio);   // v1.421
  document.addEventListener('toggle', (ev) => { if (ev.target && ev.target.id === 'riReglas') RI.reglasAbiertas = ev.target.open; }, true);
}
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { riPortDivide, RI_PORT_MAX, RI_CAT_COLOR, RI_CAT_DESEMPATE, riCatDetalle, riEspsAlDia, riCatsAlDia, riEspPorPalabras, riClaveDoc, riEspDePortada,   // v1.423
    RI_SUMA_423, riSuma, riPortadaEsp, riPortadaRecorta, riPortadaUrl, riRegionDe, riPortPendientes, RI_PORT, RI, RI_CATM, riCatIAClasifica, riCatIAPendientes,
    RI_REGLAS_BASE, RI_SIN, RI_RAZONES, RI_DIM, RI_CATS, RI_CAT_COD, riCatsPrepara, riCatDeTexto, riCatMayoria, riCatClave, riCatsATexto, riTextoACats, riNorm, riExt, riCodigosDe, riPrepara, riTipoDoc, riEspDeTexto, riEspDoc, riEspAutor, riEspecialidad, riClasifica,
    riRaiz, riRaices, riMapaSinonimos, riParecidos, riPromedios, riAgrupa, riHuella, riFiltrosListos, riCuenta, riAnaliza, riMatriz, riSinFiltros, riTiposATexto, riTiposAlDia, riSinComillas, riEspsATexto, riSinATexto, riTextoATipos, riTextoAEsps, riTextoASin,
    riHojas, riArbolHtml, riMatrizHtml, riPorQueHtml, riPorQueTxt, riPorQueTipos, riGruposHtml, riFiHtml, riPropias };
}
