/*
 * LIBRO DE EXCEL EN FORMATO INSTITUCIONAL (v0.34.4). La librería de Excel del CDE escribe datos pero no formato (colores, negritas, tablas);
 * este módulo arma el .xlsx completo: cabecera con el logotipo y el nombre de la entidad, título, datos de contexto, filtros aplicados y los
 * datos como TABLA de Excel (con sus botones de filtro), fila de totales y encabezado inmovilizado. Usa solo el empaquetador ZIP de esa librería.
 *
 *   libroAnin({ titulo, contexto: [texto…], columnas: [{ t, tipo: 's'|'n'|'i', ancho }], filas: [[…]], negritas: [bool…], total: […]|null, hoja, logo: Uint8Array|null,
 *               niveles: [0…7] (v0.34.5: esquema de filas, con los botones + y − de Excel), abiertas: [bool…] (si la fila muestra sus hijas) })
 *   → Uint8Array con el archivo.
 */
const AZUL = '17304F', ROJO = 'DF0B19';
const xml = (v) => String(v == null ? '' : v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const letra = (i) => { let s = ''; i++; while (i > 0) { const r = (i - 1) % 26; s = String.fromCharCode(65 + r) + s; i = Math.floor((i - 1) / 26); } return s; };
const texto = (ref, v, s) => '<c r="' + ref + '" s="' + s + '" t="inlineStr"><is><t xml:space="preserve">' + xml(v) + '</t></is></c>';
const numero = (ref, v, s) => '<c r="' + ref + '" s="' + s + '"><v>' + (Math.round(Number(v) * 1e6) / 1e6) + '</v></c>';
const vacia = (ref, s) => '<c r="' + ref + '" s="' + s + '"/>';
/** Ancho y alto de un PNG (de su cabecera). */
const medidaPng = (b) => { try { if (b[0] !== 0x89 || b[1] !== 0x50) return null; const d = new DataView(b.buffer, b.byteOffset, b.byteLength); return { w: d.getUint32(16), h: d.getUint32(20) }; } catch (e) { return null; } };

const ESTILOS = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
  '<fonts count="6"><font><sz val="10"/><color rgb="FF1F2937"/><name val="Calibri"/><family val="2"/></font>' +
  '<font><b/><sz val="12"/><color rgb="FFFFFFFF"/><name val="Calibri"/><family val="2"/></font>' +
  '<font><b/><sz val="14"/><color rgb="FF' + AZUL + '"/><name val="Calibri"/><family val="2"/></font>' +
  '<font><sz val="9"/><color rgb="FF5B6777"/><name val="Calibri"/><family val="2"/></font>' +
  '<font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Calibri"/><family val="2"/></font>' +
  '<font><b/><sz val="10"/><color rgb="FF' + AZUL + '"/><name val="Calibri"/><family val="2"/></font></fonts>' +
  '<fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>' +
  '<fill><patternFill patternType="solid"><fgColor rgb="FF' + AZUL + '"/><bgColor indexed="64"/></patternFill></fill>' +
  '<fill><patternFill patternType="solid"><fgColor rgb="FFE9EEF4"/><bgColor indexed="64"/></patternFill></fill></fills>' +
  '<borders count="3"><border><left/><right/><top/><bottom/><diagonal/></border>' +
  '<border><left/><right/><top/><bottom style="thin"><color rgb="FFD0D7E0"/></bottom><diagonal/></border>' +
  '<border><left/><right/><top style="medium"><color rgb="FF' + ROJO + '"/></top><bottom/><diagonal/></border></borders>' +
  '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
  '<cellXfs count="14">' +
  '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +                                                                                   /* 0 normal */
  '<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center" indent="1"/></xf>' +   /* 1 franja de la entidad */
  '<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment vertical="center" indent="1"/></xf>' +                 /* 2 título */
  '<xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment vertical="center" indent="1"/></xf>' +                 /* 3 contexto */
  '<xf numFmtId="0" fontId="4" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>' + /* 4 encabezado */
  '<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="top"/></xf>' +                             /* 5 texto */
  '<xf numFmtId="4" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment vertical="top"/></xf>' +       /* 6 número con decimales */
  '<xf numFmtId="3" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment vertical="top"/></xf>' +       /* 7 entero */
  '<xf numFmtId="0" fontId="5" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment vertical="top"/></xf>' +               /* 8 texto en negrita */
  '<xf numFmtId="4" fontId="5" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment vertical="top"/></xf>' +  /* 9 número en negrita */
  '<xf numFmtId="3" fontId="5" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment vertical="top"/></xf>' +  /* 10 entero en negrita */
  '<xf numFmtId="0" fontId="5" fillId="3" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1"/>' +                                       /* 11 total, texto */
  '<xf numFmtId="4" fontId="5" fillId="3" borderId="2" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"/>' +                 /* 12 total, número */
  '<xf numFmtId="3" fontId="5" fillId="3" borderId="2" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"/>' +                 /* 13 total, entero */
  '</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles><dxfs count="0"/><tableStyles count="0" defaultTableStyle="TableStyleLight1" defaultPivotStyle="PivotStyleLight16"/></styleSheet>';

export function libroAnin(o) {
  const X = window.XLSX; if (!X || !X.CFB) throw new Error('La librería de Excel no cargó; usa CSV.');
  const cols = o.columnas, nC = cols.length, ult = letra(nC - 1), contexto = (o.contexto || []).filter(Boolean).slice(0, 4), hoja = String(o.hoja || 'Tabla').replace(/[\\/?*[\]:]/g, ' ').slice(0, 31) || 'Tabla';
  /* los encabezados de una tabla de Excel no pueden repetirse ni ir vacíos */
  const vistos = new Map(), cab = cols.map((c, i) => { let t = String(c.t || '').trim() || 'Columna ' + (i + 1); const n = (vistos.get(t.toLowerCase()) || 0) + 1; vistos.set(t.toLowerCase(), n); return n > 1 ? t + ' ' + n : t; });
  const filaCab = 3 + contexto.length + 1, filas = o.filas.length ? o.filas : [cols.map(() => '')], f0 = filaCab + 1, fN = filaCab + filas.length, logo = o.logo && medidaPng(o.logo) ? o.logo : null;
  const celda = (ref, v, col, negrita) => { if (v === '' || v == null) return vacia(ref, negrita ? 8 : 5); if (col.tipo !== 's' && typeof v === 'number' && Number.isFinite(v)) return numero(ref, v, col.tipo === 'i' ? (negrita ? 10 : 7) : (negrita ? 9 : 6)); return texto(ref, v, negrita ? 8 : 5); };
  let r = '';
  r += '<row r="1" ht="30" customHeight="1">' + vacia('A1', 0) + texto('B1', 'AUTORIDAD NACIONAL DE INFRAESTRUCTURA', 1) + cols.slice(2).map((c, i) => vacia(letra(i + 2) + '1', 1)).join('') + '</row>';
  r += '<row r="2" ht="26" customHeight="1">' + vacia('A2', 0) + texto('B2', o.titulo || 'Tabla de planificación', 2) + '</row>';
  contexto.forEach((t, i) => { r += '<row r="' + (3 + i) + '" ht="15" customHeight="1">' + (i === 0 ? vacia('A3', 0) + texto('B3', t, 3) : texto('A' + (3 + i), t, 3)) + '</row>'; });
  r += '<row r="' + filaCab + '" ht="30" customHeight="1">' + cab.map((t, i) => texto(letra(i) + filaCab, t, 4)).join('') + '</row>';
  /* esquema: cada fila lleva su nivel; una fila queda oculta si alguna de sus antecesoras está cerrada, y la cerrada lleva la marca que pinta el + */
  const NV = Array.isArray(o.niveles) && o.niveles.length === filas.length ? o.niveles.map(n => Math.max(0, Math.min(7, n | 0))) : null, AB = o.abiertas || [], pila = []; let maxNv = 0;
  filas.forEach((f, k) => { const n = f0 + k, neg = !!(o.negritas && o.negritas[k]); let attr = '';
    if (NV) { const nv = NV[k]; pila.length = nv; const oculta = pila.some(a => !a), tieneHijas = k + 1 < filas.length && NV[k + 1] > nv; pila[nv] = !!AB[k]; if (nv > maxNv) maxNv = nv; attr = (nv ? ' outlineLevel="' + nv + '"' : '') + (oculta ? ' hidden="1"' : '') + (tieneHijas && !AB[k] ? ' collapsed="1"' : ''); }
    r += '<row r="' + n + '"' + attr + '>' + cols.map((c, i) => celda(letra(i) + n, f[i], c, neg)).join('') + '</row>'; });
  if (o.total) { const n = fN + 1; r += '<row r="' + n + '" ht="18" customHeight="1">' + cols.map((c, i) => { const v = o.total[i], ref = letra(i) + n; return v === '' || v == null ? vacia(ref, 11) : (typeof v === 'number' && c.tipo !== 's' ? numero(ref, v, c.tipo === 'i' ? 13 : 12) : texto(ref, v, 11)); }).join('') + '</row>'; }
  const combina = ['B1:' + ult + '1', 'B2:' + ult + '2'].concat(contexto.map((t, i) => (i === 0 ? 'B3' : 'A' + (3 + i)) + ':' + ult + (3 + i))).filter(() => nC > 2);
  const hojaXml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
    (NV ? '<sheetPr><outlinePr summaryBelow="0" summaryRight="0"/></sheetPr>' : '') + '<sheetViews><sheetView workbookViewId="0" showGridLines="0"><pane ySplit="' + filaCab + '" topLeftCell="A' + f0 + '" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A' + f0 + '" sqref="A' + f0 + '"/></sheetView></sheetViews>' +
    '<sheetFormatPr defaultRowHeight="14.25"' + (NV && maxNv ? ' outlineLevelRow="' + maxNv + '"' : '') + '/><cols>' + cols.map((c, i) => '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + Math.max(6, Math.min(70, c.ancho || 14)) + '" customWidth="1"/>').join('') + '</cols>' +
    '<sheetData>' + r + '</sheetData>' + (combina.length ? '<mergeCells count="' + combina.length + '">' + combina.map(m => '<mergeCell ref="' + m + '"/>').join('') + '</mergeCells>' : '') +
    '<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup orientation="landscape" fitToHeight="0"/>' + (logo ? '<drawing r:id="rId2"/>' : '') + '<tableParts count="1"><tablePart r:id="rId1"/></tableParts></worksheet>';
  const tabla = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><table xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" id="1" name="TablaPlanificacion" displayName="TablaPlanificacion" ref="A' + filaCab + ':' + ult + fN + '" totalsRowShown="0">' +
    '<autoFilter ref="A' + filaCab + ':' + ult + fN + '"/><tableColumns count="' + nC + '">' + cab.map((t, i) => '<tableColumn id="' + (i + 1) + '" name="' + xml(t) + '"/>').join('') + '</tableColumns><tableStyleInfo showFirstColumn="0" showLastColumn="0" showRowStripes="0" showColumnStripes="0"/></table>';
  const P = X.CFB.utils.cfb_new(), mete = (ruta, cont) => X.CFB.utils.cfb_add(P, ruta, typeof cont === 'string' ? new TextEncoder().encode(cont) : cont);
  const CAB = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  mete('/[Content_Types].xml', CAB + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' + (logo ? '<Default Extension="png" ContentType="image/png"/>' : '') +
    '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
    '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/xl/tables/table1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.table+xml"/>' +
    (logo ? '<Override PartName="/xl/drawings/drawing1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>' : '') + '</Types>');
  mete('/_rels/.rels', CAB + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>');
  mete('/xl/workbook.xml', CAB + '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView/></bookViews><sheets><sheet name="' + xml(hoja) + '" sheetId="1" r:id="rId1"/></sheets></workbook>');
  mete('/xl/_rels/workbook.xml.rels', CAB + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>');
  mete('/xl/styles.xml', ESTILOS);
  mete('/xl/worksheets/sheet1.xml', hojaXml);
  mete('/xl/worksheets/_rels/sheet1.xml.rels', CAB + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/table" Target="../tables/table1.xml"/>' + (logo ? '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/drawing1.xml"/>' : '') + '</Relationships>');
  mete('/xl/tables/table1.xml', tabla);
  if (logo) {
    /* el logotipo va sobre la primera columna, en las tres primeras filas (unos 70 px de alto), sin deformarse */
    const m = medidaPng(logo), anchoCol = Math.round((Math.max(6, cols[0].ancho || 14) * 7 + 5)), alto0 = 62, esc = Math.min(alto0 / m.h, (anchoCol - 26) / m.w), cx = Math.round(m.w * esc * 9525), cy = Math.round(m.h * esc * 9525);
    mete('/xl/drawings/drawing1.xml', CAB + '<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><xdr:oneCellAnchor><xdr:from><xdr:col>0</xdr:col><xdr:colOff>57150</xdr:colOff><xdr:row>0</xdr:row><xdr:rowOff>57150</xdr:rowOff></xdr:from><xdr:ext cx="' + cx + '" cy="' + cy + '"/>' +
      '<xdr:pic><xdr:nvPicPr><xdr:cNvPr id="2" name="Logotipo" descr="Logotipo de la entidad"/><xdr:cNvPicPr><a:picLocks noChangeAspect="1"/></xdr:cNvPicPr></xdr:nvPicPr><xdr:blipFill><a:blip xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r:embed="rId1"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill>' +
      '<xdr:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="' + cx + '" cy="' + cy + '"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic><xdr:clientData/></xdr:oneCellAnchor></xdr:wsDr>');
    mete('/xl/drawings/_rels/drawing1.xml.rels', CAB + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/image1.png"/></Relationships>');
    mete('/xl/media/image1.png', logo);
  }
  const b = X.CFB.write(P, { fileType: 'zip', type: 'array' });
  return b instanceof Uint8Array ? b : new Uint8Array(b);
}
