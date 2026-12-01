/*
 * RESUMEN AUTOMATICO DE CADA ARCHIVO CARGADO (lo pidio Erick: "de que trata, ideas principales, objetivo y conclusiones").
 *   1) Se extrae el TEXTO del archivo sin librerias externas: PDF (flujos FlateDecode + operadores Tj/TJ; si el PDF usa fuentes
 *      CID sin texto legible, se dice), DOCX/XLSX/PPTX (ZIP + XML), TXT/MD/CSV/JSON. RVT/DWG/IFC/NWD no tienen texto: el resumen
 *      sale de los metadatos (nombre, campos de la nomenclatura, tamano, indice del visor si existe).
 *      Si el lector propio no saca texto de un PDF (fuentes CID, codificaciones raras), se recurre a pdf.js, el MISMO que ya usa el
 *      visor de marcas en el navegador (public/vendor/pdf.min.js), cargado en Node: sin dependencias nuevas.
 *   2) Si hay clave de IA (ANTHROPIC_API_KEY o IA_CLAVE en cde.env; modelo IA_MODELO), Claude redacta el resumen en JSON.
 *      Sin clave: un resumen "por texto" (primeras ideas, frases con objetivo/conclusion) para que algo haya siempre.
 *   3) Se guarda en versiones.resumen y se muestra en la ficha, en la columna Descripcion y en el informe de transmision.
 * Corre en segundo plano (cola de uno en uno) para no retrasar la carga. POST .../versiones/:vid/resumen lo rehace a mano.
 */
'use strict';
const zlib = require('zlib');
const { q, ahora, json, audita } = require('./bd');

const MAX_TEXTO = 60000;

// ---------- ZIP minimo (docx/xlsx/pptx): directorio central + inflateRaw ----------
function entradasZip(buf) {
  const out = [];
  let eocd = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06])); if (eocd < 0) return out;
  const n = buf.readUInt16LE(eocd + 10), cdOff = buf.readUInt32LE(eocd + 16);
  let p = cdOff;
  for (let i = 0; i < n && p + 46 <= buf.length; i++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) break;
    const metodo = buf.readUInt16LE(p + 10), comp = buf.readUInt32LE(p + 20), nLen = buf.readUInt16LE(p + 28), eLen = buf.readUInt16LE(p + 30), cLen = buf.readUInt16LE(p + 32), off = buf.readUInt32LE(p + 42);
    const nombre = buf.toString('utf8', p + 46, p + 46 + nLen);
    out.push({ nombre, metodo, comp, off }); p += 46 + nLen + eLen + cLen;
  }
  return out;
}
function leeZip(buf, e) {
  const p = e.off; if (buf.readUInt32LE(p) !== 0x04034b50) return null;
  const nLen = buf.readUInt16LE(p + 26), eLen = buf.readUInt16LE(p + 28), ini = p + 30 + nLen + eLen, datos = buf.subarray(ini, ini + e.comp);
  try { return e.metodo === 8 ? zlib.inflateRawSync(datos) : e.metodo === 0 ? datos : null; } catch (err) { return null; }
}
const sinXml = (x) => String(x || '').replace(/<w:p[ >]/g, '\n<w:p ').replace(/<\/a:p>|<\/p>/g, '\n').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#(\d+);/g, (m, d) => String.fromCharCode(+d)).replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim();
function textoOffice(buf, ext) {
  const ents = entradasZip(buf), partes = [];
  const toma = (re) => ents.filter(e => re.test(e.nombre)).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es', { numeric: true }));
  if (ext === 'docx') for (const e of toma(/^word\/(document|footnotes|endnotes)\.xml$/)) { const b = leeZip(buf, e); if (b) partes.push(sinXml(b.toString('utf8'))); }
  else if (ext === 'pptx') for (const e of toma(/^ppt\/slides\/slide\d+\.xml$/)) { const b = leeZip(buf, e); if (b) partes.push(sinXml(b.toString('utf8'))); }
  else if (ext === 'xlsx' || ext === 'xlsm') {
    const ss = toma(/^xl\/sharedStrings\.xml$/)[0]; let cadenas = [];
    if (ss) { const b = leeZip(buf, ss); if (b) cadenas = [...b.toString('utf8').matchAll(/<si>([\s\S]*?)<\/si>/g)].map(m => sinXml(m[1])); }
    partes.push(cadenas.slice(0, 4000).join(' · '));
    for (const e of toma(/^xl\/worksheets\/sheet\d+\.xml$/).slice(0, 6)) { const b = leeZip(buf, e); if (!b) continue; const nums = [...b.toString('utf8').matchAll(/<v>([^<]{1,30})<\/v>/g)].slice(0, 300).map(m => m[1]); if (nums.length) partes.push('Valores: ' + nums.join(', ')); }
  }
  return partes.join('\n').slice(0, MAX_TEXTO);
}

// ---------- PDF: flujos inflados + operadores de texto ----------
function textoPdf(buf) {
  const s = buf.toString('latin1'); const partes = []; let total = 0, flujos = 0, ilegibles = 0;
  const re = /stream\r?\n/g; let m;
  while ((m = re.exec(s)) && total < MAX_TEXTO) {
    const ini = m.index + m[0].length, fin = s.indexOf('endstream', ini); if (fin < 0) break;
    const cab = s.slice(Math.max(0, m.index - 400), m.index);
    if (!/FlateDecode/.test(cab) || /\/Subtype\s*\/Image|\/XObject|\/FontFile|\/ObjStm|\/XRef/.test(cab)) { re.lastIndex = fin; continue; }
    let txt = ''; try { txt = zlib.inflateSync(buf.subarray(ini, fin)).toString('latin1'); } catch (e) { try { txt = zlib.inflateSync(buf.subarray(ini, fin - 2)).toString('latin1'); } catch (e2) { re.lastIndex = fin; continue; } }
    if (!/\b(Tj|TJ)\b/.test(txt)) { re.lastIndex = fin; continue; }
    flujos++;
    const trozos = [];
    for (const t of txt.matchAll(/\[((?:[^\]\\]|\\.)*)\]\s*TJ|\(((?:[^)\\]|\\.)*)\)\s*Tj|<([0-9A-Fa-f]+)>\s*Tj|\b(Td|TD|T\*|ET)\b/g)) {
      if (t[4] !== undefined) { trozos.push(' '); continue; }
      if (t[1] !== undefined) { const cad = [...t[1].matchAll(/\(((?:[^)\\]|\\.)*)\)|(-?\d+\.?\d*)/g)].map(x => x[1] !== undefined ? desPdf(x[1]) : (+x[2] < -200 ? ' ' : '')).join(''); trozos.push(cad); }
      else if (t[2] !== undefined) trozos.push(desPdf(t[2]));
      else if (t[3] !== undefined) { ilegibles++; }
    }
    const linea = trozos.join('').replace(/\s+/g, ' ').trim();
    if (linea) { partes.push(linea); total += linea.length; }
    re.lastIndex = fin;
  }
  let texto = partes.join('\n').slice(0, MAX_TEXTO);
  const legible = texto.replace(/[^A-Za-zÁÉÍÓÚÑáéíóúñ ]/g, '').length / Math.max(1, texto.length);
  if (texto.length < 40 || legible < 0.5) return { texto: '', nota: flujos ? 'El PDF lleva el texto con fuentes codificadas (CID) o es un escaneo: no se pudo leer el contenido; el resumen sale del nombre y de la ficha.' : 'El PDF no tiene texto extraible (escaneo o solo graficos).' };
  return { texto, nota: ilegibles ? 'Parte del texto del PDF va en fuentes codificadas y no se pudo leer.' : '' };
}
function desPdf(s) { return s.replace(/\\\(/g, '(').replace(/\\\)/g, ')').replace(/\\n/g, ' ').replace(/\\r/g, '').replace(/\\t/g, ' ').replace(/\\(\d{3})/g, (m, o) => String.fromCharCode(parseInt(o, 8))).replace(/\\\\/g, '\\'); }

/** Texto plano de una version segun su extension. { texto, nota, tipo } */
function extraeTexto(buf, archivo) {
  const ext = String(archivo || '').split('.').pop().toLowerCase();
  if (['txt', 'md', 'csv', 'json', 'xml', 'html', 'htm', 'log', 'ifc'].includes(ext)) { let t = buf.toString('utf8').slice(0, MAX_TEXTO); if (ext === 'html' || ext === 'htm' || ext === 'xml') t = sinXml(t); if (ext === 'ifc') t = t.split('\n').filter(l => /^(FILE_DESCRIPTION|FILE_NAME|#\d+= ?IFCPROJECT|#\d+= ?IFCBUILDING\b|#\d+= ?IFCSITE)/.test(l)).join('\n').slice(0, 4000); return { texto: t, nota: '', tipo: 'texto' }; }
  if (['docx', 'pptx', 'xlsx', 'xlsm'].includes(ext)) { const t = textoOffice(buf, ext); return { texto: t, nota: t ? '' : 'No se pudo leer el contenido del archivo Office.', tipo: 'office' }; }
  if (ext === 'pdf') return Object.assign(textoPdf(buf), { tipo: 'pdf' });
  return { texto: '', nota: 'Archivo binario (' + ext.toUpperCase() + '): sin texto que leer; el resumen sale del nombre, los campos ISO 19650 y el indice del modelo si existe.', tipo: 'binario' };
}

/** Segundo intento para PDF: pdf.js (el del visor) corriendo en Node. Devuelve '' si tampoco hay texto (PDF escaneado, p. ej.). */
let PDFJS = null;
async function textoPdfJs(buf) {
  try {
    if (!PDFJS) { for (const k of ['DOMMatrix', 'Path2D', 'ImageData']) if (!globalThis[k]) globalThis[k] = class {}; PDFJS = require('../public/vendor/pdf.min.js'); PDFJS.GlobalWorkerOptions.workerSrc = require('path').resolve(__dirname, '../public/vendor/pdf.worker.min.js'); }
    const doc = await PDFJS.getDocument({ data: new Uint8Array(buf), isEvalSupported: false, disableFontFace: true, verbosity: 0 }).promise;
    let t = '';
    for (let i = 1; i <= doc.numPages && t.length < MAX_TEXTO; i++) { const pg = await doc.getPage(i); const c = await pg.getTextContent(); t += c.items.map(x => x.str).join(' ').replace(/\s+/g, ' ').trim() + '\n'; }
    try { await doc.destroy(); } catch (e) {}
    return t.replace(/[\x00-\x08]/g, '').trim();
  } catch (e) { return ''; }
}

// ---------- resumen "por texto" (sin IA) ----------
function resumenPorTexto(texto, ctx) {
  const frases = texto.replace(/\s+/g, ' ').split(/(?<=[.!?])\s+(?=[A-ZÁÉÍÓÚÑ0-9])/).map(f => f.trim()).filter(f => f.length > 40 && f.length < 400);
  const busca = (re, n) => frases.filter(f => re.test(f)).slice(0, n);
  const objetivo = busca(/\b(objetivo|finalidad|prop[oó]sito|tiene por objeto|el presente|se busca)\b/i, 2);
  const conclus = busca(/\b(conclusi[oó]n|se concluye|en conclusi[oó]n|recomendaci[oó]n|se recomienda|resultado)\b/i, 3);
  const ideas = frases.filter(f => !objetivo.includes(f) && !conclus.includes(f)).slice(0, 5);
  const titulo = (texto.split('\n').map(l => l.trim()).find(l => l.length > 12 && l.length < 140) || '');
  return { descripcion: (titulo ? titulo + '. ' : '') + (frases[0] || '').slice(0, 300), ideas: ideas.map(f => f.slice(0, 220)), objetivo: objetivo.join(' ').slice(0, 400) || (ctx.esModelo ? 'Modelo BIM: ' + ctx.descripcionTecnica : ''), conclusiones: conclus.join(' ').slice(0, 500) || '', fuente: 'texto' };
}

// ---------- IA (resumen con un modelo de lenguaje) ----------
async function resumenIA(texto, ctx, env, fetchFn) {
  const clave = (env.ANTHROPIC_API_KEY || env.IA_CLAVE || '').trim(); if (!clave) return null;
  const modelo = (env.IA_MODELO || 'claude-sonnet-4-6').trim();
  // v0.24.3 · ficha de análisis: se lee el documento de principio a fin (con marcas [pág. N]); si es muy largo, el inicio y el final
  const T = String(texto || '(sin texto extraible)'), TOPE = 150000, recortado = T.length > TOPE, cuerpo = recortado ? T.slice(0, 110000) + '\n\n[… parte central omitida por extensión …]\n\n' + T.slice(-40000) : T;
  const A = ctx.analisis, hechos = A ? '\nPortada: ' + JSON.stringify(A.portada) + '\nComprobaciones automáticas ya hechas (no las repitas; úsalas de contexto): ' + A.hallazgos.filter(h => h.nivel !== 'ok').map(h => h.titulo + ' — ' + h.detalle).join(' | ').slice(0, 2500) : '';
  const prompt = 'Eres el revisor documental del CDE de la Autoridad Nacional de Infraestructura (ANIN, Peru). Analiza el documento de un proyecto de infraestructura, leyendolo de principio a fin. Responde SOLO con un JSON con las claves: ' +
    'descripcion (2-3 frases: de que trata), objetivo (1-2 frases), alcance (1-2 frases: que cubre y que no), ideas (lista de 4 a 8 ideas principales, frases cortas), conclusiones (2-4 frases; si no las enuncia, dilo y resume su cierre), ' +
    'inconsistencias (lista de objetos {texto, paginas}: contradicciones internas, cifras o cantidades que no cuadran entre secciones, nombres o codigos que cambian, secciones anunciadas en el indice que no estan, datos de otro proyecto; texto de 1-2 frases concretas citando los valores; paginas = lista de numeros segun las marcas [pág. N]; lista vacia si no encuentras ninguna), ' +
    'fechas_clave (lista de hasta 8 objetos {fecha, que}: hitos, plazos y fechas relevantes), pendientes (lista de hasta 6 frases: lo que el documento deja abierto, por definir o condicionado). ' +
    'Escribe en espanol. No inventes: cada inconsistencia debe poder comprobarse en el texto; si dudas, no la pongas. Si el texto es escaso, dilo.\n\nArchivo: ' + ctx.archivo + '\nTipo: ' + ctx.tipo + (ctx.campos ? '\nCampos del nombre: ' + ctx.campos : '') + (ctx.descripcionTecnica ? '\nDatos tecnicos: ' + ctx.descripcionTecnica : '') + (ctx.nota ? '\nNota: ' + ctx.nota : '') + hechos + '\n\nTEXTO:\n' + cuerpo;
  const r = await (fetchFn || fetch)('https://api.anthropic.com/v1/messages', { method: 'POST', headers: { 'x-api-key': clave, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' }, body: JSON.stringify({ model: modelo, max_tokens: 2500, messages: [{ role: 'user', content: prompt }] }) });
  const j = await r.json().catch(() => null);
  if (!r.ok) throw new Error('La IA respondio ' + r.status + ': ' + String((j && j.error && j.error.message) || '').slice(0, 200));
  const txt = ((j && j.content) || []).filter(x => x.type === 'text').map(x => x.text).join('\n');
  const m = /\{[\s\S]*\}/.exec(txt); if (!m) throw new Error('La IA no devolvio JSON.');
  const o = JSON.parse(m[0]), lista = (x) => (Array.isArray(x) ? x : x ? [x] : []);
  return { descripcion: String(o.descripcion || '').slice(0, 1200), ideas: lista(o.ideas).map(x => String(x).slice(0, 300)).slice(0, 8), objetivo: String(o.objetivo || '').slice(0, 800), conclusiones: String(o.conclusiones || '').slice(0, 1200),
    alcance: String(o.alcance || '').slice(0, 800), inconsistencias: lista(o.inconsistencias).map(x => typeof x === 'string' ? { texto: x.slice(0, 500), paginas: [] } : { texto: String((x && x.texto) || '').slice(0, 500), paginas: lista(x && x.paginas).map(Number).filter(n => n > 0).slice(0, 12) }).filter(x => x.texto).slice(0, 12),
    fechasClave: lista(o.fechas_clave).map(x => ({ fecha: String((x && x.fecha) || '').slice(0, 40), que: String((x && x.que) || '').slice(0, 240) })).filter(x => x.fecha || x.que).slice(0, 8), pendientes: lista(o.pendientes).map(x => String(x).slice(0, 300)).slice(0, 6),
    lecturaParcial: recortado, fuente: 'ia', modelo };
}

function monta(app, ctx) {
  const { requiereSesion, requiereRol, almacen, express } = ctx, env = ctx.env || process.env;
  const J = express.json({ limit: '1mb' });
  const cola = []; let corriendo = false;
  const guarda = (vid, r) => q.corre('UPDATE versiones SET resumen = ? WHERE id = ?', JSON.stringify(Object.assign({ fecha: ahora() }, r)), vid);
  // v0.36.5 · leer y analizar un PDF u Office grande ocupa memoria (medido: un PDF de 40 MB lleva el proceso a ~266 MB; uno de 22 MB y 171
  // páginas, a ~244 MB). Desde 5 MB, el análisis espera su turno en el carril de trabajos pesados (lib/memoria.js) y solo lee el archivo si
  // cabe en lo que queda libre (se estima 10 veces su tamaño, el peor caso medido); si no cabe, el resumen sale del nombre y sus campos.
  const MEM = require('./memoria'), PESADO = 5 * 1048576, FACTOR = Number(env.RESUMEN_FACTOR_MEMORIA) || 10;
  async function genera(pid, cid, vid, opc) {
    const v0 = q.uno('SELECT v.tamano, v.archivo FROM versiones v WHERE v.id = ?', vid); if (!v0) return null;
    const ext0 = String(v0.archivo || '').split('.').pop().toLowerCase(), esModelo0 = ['ifc', 'rvt', 'nwd', 'nwc', 'nwf', 'rfa', 'dwg', 'dgn'].includes(ext0);
    const docAparte = require('./aparte').usar() && ['pdf', 'docx', 'pptx', 'xlsx', 'xlsm'].includes(ext0);
    const libera = !esModelo0 && (v0.tamano >= PESADO || docAparte) ? await MEM.turno('Resumen · ' + v0.archivo, { maxEsperaMs: opc && opc.manual ? 60000 : 0 }) : null;
    try { return await generaYa(pid, cid, vid); } finally { if (libera) libera(); }
  }
  async function generaYa(pid, cid, vid) {
    const v = q.uno('SELECT v.*, c.nombre AS contenedor, c.tipo AS tipoc, c.campos FROM versiones v JOIN contenedores c ON c.id = v.contenedor_id WHERE v.id = ?', vid); if (!v) return null;
    guarda(vid, { estado: 'generando' });
    const extV = String(v.archivo || '').split('.').pop().toLowerCase(), esModelo3d = ['ifc', 'rvt', 'nwd', 'nwc', 'nwf', 'rfa', 'dwg', 'dgn'].includes(extV);
    // v0.36.5 · en el servidor (Linux con tope), un PDF u Office se lee en un proceso aparte con límite de memoria (lib/aparte.js): el tamaño
    // del archivo no anticipa la memoria (un PDF de 2,4 MB pidió +681 MB). Si no cabe, el resumen sale del nombre y sus campos.
    const APARTE = require('./aparte'), enAparte = APARTE.usar() && !esModelo3d && ['pdf', 'docx', 'pptx', 'xlsx', 'xlsm'].includes(extV) && v.tamano <= 80 * 1024 * 1024 && almacen.existe(v.ruta_almacen);
    let lect = null, lectErr = null;
    if (enAparte) { try { const pr0 = q.uno('SELECT codigo FROM proyectos WHERE id = ?', pid) || {}; lect = await APARTE.ejecuta('resumen', { ruta: almacen.rutaAbsoluta(v.ruta_almacen), archivo: v.archivo, codigo: v.contenedor, proyecto: pr0.codigo, nombres: q.todos("SELECT nombre FROM contenedores WHERE proyecto_id = ? AND borrado = ''", pid).map(x => x.nombre) }); } catch (e) { lectErr = e; } }
    const cabe = enAparte ? !!lect : !(MEM.hayTope() && v.tamano >= PESADO && Math.round(v.tamano / 1048576) * FACTOR > MEM.libreMb());
    let buf = null; try { if (!enAparte && !esModelo3d && cabe && almacen.existe(v.ruta_almacen) && v.tamano <= 80 * 1024 * 1024) buf = require('fs').readFileSync(almacen.rutaAbsoluta(v.ruta_almacen)); } catch (e) {}
    // un modelo no se resume por su texto (el IFC es codigo STEP): se describe con su cabecera y con lo que trae su indice
    let cabecera = '';
    if (extV === 'ifc') { try { const fd = require('fs').openSync(almacen.rutaAbsoluta(v.ruta_almacen), 'r'), b = Buffer.alloc(6000); require('fs').readSync(fd, b, 0, 6000, 0); require('fs').closeSync(fd); const h = b.toString('latin1'); const esq = (/FILE_SCHEMA\s*\(\s*\(\s*'([^']+)'/.exec(h) || [])[1] || ''; const fn = (/FILE_NAME\s*\(([\s\S]*?)\);/.exec(h) || [])[1] || '', cads = [...fn.matchAll(/'([^']*)'/g)].map(m => m[1]), app = cads.length >= 2 ? cads[cads.length - 2] : ''; /* originating_system: la penultima cadena */ cabecera = [esq, app ? 'exportado desde ' + app : ''].filter(Boolean).join(', '); } catch (e) {} }
    const ex = esModelo3d ? { texto: '', nota: '', tipo: 'modelo' } : lect ? lect.ex : lectErr ? { texto: '', nota: lectErr.memoria ? 'El documento necesita más memoria de la que tiene libre el servidor para leerlo (límite ' + lectErr.limiteMb + ' MB): el resumen sale del nombre y sus campos. «Generar resumen» lo intenta otra vez.' : 'No se pudo leer el documento (' + String(lectErr.message || '').slice(0, 160) + ').', tipo: 'binario' } : buf ? extraeTexto(buf, v.archivo) : { texto: '', nota: !cabe ? 'Archivo grande para la memoria libre del servidor en este momento (' + Math.round(v.tamano / 1048576) + ' MB): el resumen sale del nombre y sus campos. «Generar resumen» lo intenta otra vez.' : 'Archivo demasiado grande o no disponible para leer.', tipo: 'binario' };
    if (buf && ex.tipo === 'pdf' && !ex.texto) { const t = await textoPdfJs(buf); if (t) { ex.texto = t; ex.nota = ''; } }
    const idx = q.uno('SELECT resumen FROM indices_modelo WHERE version_id = ?', vid), res = idx ? json(idx.resumen, {}) : null;
    const campos = Object.entries(json(v.campos, {})).map(([k, x]) => k + '=' + x).join(', ');
    const lista = (x) => (Array.isArray(x) ? x : Object.entries(x || {}));   // [[nombre, n], ...]
    const tecnica = res && res.elementos ? 'modelo BIM con ' + Number(res.elementos).toLocaleString('es-PE') + ' elementos' + (res.niveles && lista(res.niveles).length ? ' en ' + lista(res.niveles).length + ' nivel(es) (' + lista(res.niveles).slice(0, 8).map(x => x[0]).join(', ') + ')' : '') + (res.categorias ? '; categorías principales: ' + lista(res.categorias).slice(0, 10).map(x => x[0] + ' (' + Number(x[1]).toLocaleString('es-PE') + ')').join(', ') : '') : '';
    // v0.24.3 · análisis del contenido de principio a fin (encabezados, fechas, códigos, citas, comentarios): lib/analisis.js
    let analisis = lect ? lect.analisis : null, textoIA = ex.texto;
    if (analisis && analisis.textoPorPagina) { textoIA = analisis.textoPorPagina; if (!ex.texto) { ex.texto = analisis.textoPorPagina; ex.nota = ''; } delete analisis.textoPorPagina; }   // como abajo, con lo leído aparte
    if (buf && ['pdf', 'docx'].includes(extV)) { try { const pr = q.uno('SELECT codigo FROM proyectos WHERE id = ?', pid) || {}; analisis = await require('./analisis').analiza(buf, v.archivo, { codigo: v.contenedor, proyecto: pr.codigo, texto: ex.texto, existe: (cod) => !!q.uno("SELECT 1 FROM contenedores WHERE proyecto_id = ? AND nombre = ? AND borrado = ''", pid, cod) }); if (analisis && analisis.textoPorPagina) { textoIA = analisis.textoPorPagina; if (!ex.texto) { ex.texto = analisis.textoPorPagina; ex.nota = ''; } delete analisis.textoPorPagina; } } catch (e) { analisis = null; } }
    const c = { archivo: v.archivo, tipo: v.tipoc, campos, nota: ex.nota, descripcionTecnica: tecnica, esModelo: v.tipoc === 'modelo', analisis };
    let r = null, error = '';
    try { r = await resumenIA(textoIA, c, env, ctx.fetch); } catch (e) { error = e.message; }
    // sin IA: el extracto sale del cuerpo del documento, sin el cajetín que se repite en cada página, sin el índice ni el cuadro de revisiones
    const cuerpoTxt = analisis && !analisis.sinPaginas ? textoIA.split('\n').filter(l => !/^\[pág\. \d+\]$|\.{6,}|…{3,}|PRESIDENCIA DEL CONSEJO|AUTORIDAD NACIONAL DE INFRAESTRUCTURA|^\s*(CONTRATO|REGI[OÓ]N|Revisi[oó]n|Emisi[oó]n|P[aá]gina)\s*:?|Emitido para|^\s*R\d{2}\b|REV\.? ?N|ELAB\. ?POR/i.test(l) && l.trim().length > 3).join(' ') : ex.texto;
    // sin IA, la ficha sale de la ESTRUCTURA del propio documento: su introducción, su objetivo, su alcance, sus secciones y sus conclusiones
    const E = analisis && analisis.estructura;
    if (!r && E && (E.objetivo || E.introduccion || E.secciones.length >= 5)) {
      const pg = (x) => x ? ' (pág. ' + x.pagina + ')' : '', tit = (analisis.portada && analisis.portada.titulo) || '';
      r = { descripcion: (tit ? tit + '. ' : '') + (E.introduccion ? E.introduccion.texto : E.objetivo ? E.objetivo.texto : ''), objetivo: E.objetivo ? E.objetivo.texto + pg(E.objetivo) : '', alcance: E.alcance ? E.alcance.texto + pg(E.alcance) : '',
        ideas: E.secciones.filter(x => x.nivel === 1).slice(0, 24).map(x => x.num + '. ' + x.titulo + ' (pág. ' + x.pagina + ')'), conclusiones: E.conclusiones.map(x => '«' + x.seccion + '»' + pg(x) + ': ' + x.texto).join('\n').slice(0, 2400), fuente: 'estructura' };
      r.nota = ex.nota + (error ? ' IA no disponible: ' + error : '');
    }
    if (!r) { r = ex.texto ? resumenPorTexto(cuerpoTxt || ex.texto, c) : { descripcion: (c.esModelo || esModelo3d ? 'Modelo BIM ' : 'Archivo ') + v.archivo + (cabecera ? ' (' + cabecera + ')' : '') + (campos ? ' (' + campos + ')' : '') + (tecnica ? ': ' + tecnica : '') + '.', ideas: res && res.familias ? lista(res.familias).slice(0, 6).map(x => x[0] + ': ' + Number(x[1]).toLocaleString('es-PE') + ' elemento(s)') : [], objetivo: '', conclusiones: '', fuente: 'ficha' }; r.nota = ex.nota + (error ? ' IA no disponible: ' + error : ''); }
    else if (r.nota === undefined) r.nota = ex.nota;
    if (analisis) r.analisis = analisis;
    r.estado = 'listo'; r.caracteres = ex.texto.length; guarda(vid, r);
    try { q.corre('UPDATE versiones SET texto = ? WHERE id = ?', String(ex.texto || '').slice(0, 400000), vid); } catch (e) {}   // v0.6.2: el texto queda para la busqueda en el contenido
    audita('sistema', 'version.resumen', pid, v.contenedor, { version: v.n, fuente: r.fuente, caracteres: ex.texto.length });
    return r;
  }
  async function bombea() { if (corriendo) return; corriendo = true; while (cola.length) { const x = cola.shift(); try { await genera(x.pid, x.cid, x.vid); } catch (e) { try { guarda(x.vid, { estado: 'error', nota: e.message }); } catch (e2) {} } } corriendo = false; }
  const encola = (pid, cid, vid) => { if (env.RESUMEN_AUTOMATICO === '0') return; cola.push({ pid, cid, vid }); setTimeout(bombea, 50); };
  app.get('/api/proyectos/:pid/versiones/:vid/resumen', requiereSesion, requiereRol('lector'), (req, res) => {
    const v = q.uno('SELECT v.resumen, v.n, v.archivo FROM versiones v JOIN contenedores c ON c.id = v.contenedor_id WHERE v.id = ? AND c.proyecto_id = ?', req.params.vid, req.pid); if (!v) return res.status(404).json({ error: 'no-existe' });
    res.json({ resumen: json(v.resumen, {}), n: v.n, archivo: v.archivo, ia: !!(env.ANTHROPIC_API_KEY || env.IA_CLAVE) });
  });
  app.post('/api/proyectos/:pid/versiones/:vid/resumen', requiereSesion, requiereRol('autor'), J, async (req, res) => {
    const v = q.uno('SELECT v.id, c.id AS cid FROM versiones v JOIN contenedores c ON c.id = v.contenedor_id WHERE v.id = ? AND c.proyecto_id = ?', req.params.vid, req.pid); if (!v) return res.status(404).json({ error: 'no-existe' });
    try { const r = await genera(req.pid, v.cid, v.id, { manual: true }); res.json({ ok: true, resumen: r }); } catch (e) { res.status(500).json({ error: 'resumen', mensaje: e.message }); }
  });
  ctx.resumenes = { encola, genera };
  return ctx.resumenes;
}

module.exports = { monta, extraeTexto, textoPdfJs, resumenPorTexto, resumenIA, entradasZip, leeZip, textoPdf };
