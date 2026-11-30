/*
 * FORMATOS DE LOS PROTOCOLOS DE CALIDAD (v0.36.0). Una cabecera y un pie comunes (los pone quien lo usa: partida, ubicación, plano, equipos,
 * firmas) y un CUERPO por familia de registro, descrito aquí como datos: listas de verificación (C / NC / NA), tablas de medición con su
 * cálculo y su tolerancia, y campos sueltos. Cada formato sabe calcular su resultado: CONFORME solo si todo lo que se mide cumple lo exigido.
 *
 * Sirve igual en el navegador (página de conformidades, visor) y en las pruebas: deja todo en CDE_FORMATOS.
 *   lista · de(id) · sugiere(descripción) · form(id, datos, editable) · lee(contenedor) · calcula(id, datos) · html(id, datos)
 */
(function (raiz) {
  'use strict';
  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const N = (v) => { if (v == null || String(v).trim() === '') return null; const n = Number(String(v).replace(',', '.')); return Number.isFinite(n) ? n : null; };
  const r = (v, d) => v == null || !Number.isFinite(v) ? '' : (Math.round(v * Math.pow(10, d)) / Math.pow(10, d)).toFixed(d);
  const chk = (titulo, items) => ({ tipo: 'check', titulo, items });

  /* ---- cálculos de las tablas: reciben la fila y los parámetros del formato; devuelven columnas calculadas y si cumple (true/false/null = sin datos) ---- */
  const CALC = {
    /** Control topográfico: diferencia campo − diseño, en milímetros, contra la tolerancia en planta y en cota. */
    topo(f, p) { const v = ['eD', 'nD', 'zD', 'eC', 'nC', 'zC'].map((k) => N(f[k])); if (v.slice(0, 2).concat(v.slice(3, 5)).some((x) => x == null)) return { c: {}, ok: null };
      const dE = (v[3] - v[0]) * 1000, dN = (v[4] - v[1]) * 1000, dZ = v[2] != null && v[5] != null ? (v[5] - v[2]) * 1000 : null, tp = N(p.tolPlanta), tz = N(p.tolCota);
      const okP = tp == null ? null : Math.abs(dE) <= tp + 1e-6 && Math.abs(dN) <= tp + 1e-6, okZ = dZ == null || tz == null ? null : Math.abs(dZ) <= tz + 1e-6;
      return { c: { dE: r(dE, 0), dN: r(dN, 0), dZ: dZ == null ? '' : r(dZ, 0) }, ok: okP === false || okZ === false ? false : (okP == null && okZ == null ? null : true) }; },
    /** Densidad de campo por cono de arena (ASTM D1556): volumen del hueco con la arena, corrección por grava y % de compactación contra lo exigido. */
    cono(f, p) { const pn = N(f.pesoNeto), pa = N(f.arenaHueco), da = N(f.densArena), pg = N(f.pesoGrava) || 0, vg = N(f.volGrava) || 0, w = N(f.humedad), dm = N(f.dmax); if ([pn, pa, da, w, dm].some((x) => x == null) || !da || !dm) return { c: {}, ok: null };
      const vh = pa / da, vs = vh - vg, dh = (pn - pg) / vs, ds = dh / (1 + w / 100), comp = ds / dm * 100, ex = N(p.exigido);
      return { c: { volHueco: r(vh, 0), densHum: r(dh, 3), densSeca: r(ds, 3), comp: r(comp, 1) }, ok: ex == null ? null : comp >= ex - 1e-9 }; },
    /** Densidad de campo por reemplazo por agua (ASTM D5030): volumen del hoyo con el agua usada y % de compactación contra lo exigido. */
    agua(f, p) { const a1 = N(f.aguaAnillo), a2 = N(f.aguaTotal), dw = N(f.densAgua) || 1, ph = N(f.pesoHumedo), w = N(f.humedad), dm = N(f.dmax); if ([a1, a2, ph, w, dm].some((x) => x == null) || !dm) return { c: {}, ok: null };
      const vol = (a2 - a1) / dw, dh = ph / vol, ds = dh / (1 + w / 100), comp = ds / dm * 100, ex = N(p.exigido);
      return { c: { volHoyo: r(vol, 0), densHum: r(dh, 3), densSeca: r(ds, 3), comp: r(comp, 1) }, ok: ex == null ? null : comp >= ex - 1e-9 }; },
    /** Volumen eliminado por viaje: ancho × largo × alto de la tolva por el número de viajes. */
    viajes(f) { const a = N(f.ancho), l = N(f.largo), h = N(f.alto), n = N(f.viajes); if ([a, l, h, n].some((x) => x == null)) return { c: {}, ok: null }; return { c: { m3v: r(a * l * h, 2), sub: r(a * l * h * n, 2) }, ok: null, suma: a * l * h * n }; }
  };
  const tDens = (id, calc, cols, norma) => ({ tipo: 'tabla', id, titulo: 'Puntos de ensayo · ' + norma, calc, cols: cols.concat([{ k: 'densHum', t: 'Dens. húmeda (g/cm³)', calc: 1 }, { k: 'densSeca', t: 'Dens. seca (g/cm³)', calc: 1 }, { k: 'comp', t: '% compactación', calc: 1 }]), minimo: 1 });
  const COMUN_DENS = [{ k: 'punto', t: 'Punto / capa', tipo: 'text' }, { k: 'ubic', t: 'Ubicación (coord. o PK)', tipo: 'text' }];

  const F = [
    { id: 'insp-excavacion', familia: 'Inspección', nombre: 'Excavación, calzadura y eliminación de material', claves: ['excav', 'zanja', 'corte', 'eliminaci'], secciones: [chk('Verificación', ['Vigencia de planos y datos topográficos', 'Operatividad y calibración de los equipos topográficos', 'Comprobación de puntos topográficos', 'Operatividad de equipos y vehículos de movimiento de tierras', 'Ubicación del trazo, medidas y profundidad de corte', 'Nivel de excavación del terreno', 'Taludes estables y conforme a planos', 'Sin presencia de agua', 'Limpieza y señalización del área de trabajo'])] },
    { id: 'insp-fundacion', familia: 'Inspección', nombre: 'Liberación de fundación', claves: ['fundaci', 'subrasante', 'fondo de'], secciones: [chk('Características del proceso a controlar', ['Revisión de planos y especificaciones técnicas', 'Trazo y niveles de excavación aprobados', 'Señalización en el área de trabajo', 'Permisos de trabajo firmados', 'Equipos de excavación adecuados para la actividad', 'Conformación de talud según planos', 'El talud es estable', 'Niveles de excavación de acuerdo a plano', 'Fondo de excavación nivelado y apisonado', 'Sin aguas superficiales', 'Topografía final aprobada', 'Sin interferencia de tuberías o instalaciones existentes'])] },
    { id: 'insp-relleno', familia: 'Inspección', nombre: 'Relleno y compactación (inspección)', claves: ['relleno', 'compacta', 'afirmado', 'reconformaci', 'terrapl'], secciones: [chk('Verificación', ['Revisión de planos y especificaciones', 'Autorización de relleno', 'Preparación de la superficie', 'Material de relleno aprobado', 'Preparación y espesor de la capa conforme a tolerancias', 'Control de humedad', 'Método de compactación adecuado', 'Ensayos completos y resultados aceptables', 'Taludes de relleno conforme a planos', 'Superficie final aceptable', 'Control topográfico de niveles']), { tipo: 'campos', titulo: 'Capa', campos: [{ k: 'capa', t: 'N° de capa', tipo: 'text' }, { k: 'espesor', t: 'Espesor de capa (m)', tipo: 'number' }, { k: 'material', t: 'Procedencia del material', tipo: 'text' }] }] },
    { id: 'insp-demolicion', familia: 'Inspección', nombre: 'Demolición y retiro', claves: ['demolic', 'retiro', 'desmontaje', 'asbesto'], secciones: [chk('Verificación', ['Documentación previa (permisos, licencias)', 'Condiciones climatológicas adecuadas', 'Comprobación de servicios afectados', 'Orden, forma de ejecución y medios a emplear', 'Control de la carga y transporte a botadero autorizado', 'Limpieza final de la zona']), { tipo: 'campos', titulo: 'Cantidad', campos: [{ k: 'volumen', t: 'Volumen de material retirado (m³)', tipo: 'number' }] }] },
    { id: 'insp-instalaciones', familia: 'Inspección', nombre: 'Instalaciones embebidas (tuberías y cajas)', claves: ['tuber', 'salida', 'caja de', 'ducto', 'pvc', 'cable', 'tee', 'codo', 'yee'], secciones: [chk('Verificación', ['Tuberías según plano (diámetro, material y recorrido)', 'Cajas y salidas en posición y cantidad', 'Uniones y empalmes correctos', 'Fijación y recubrimiento adecuados', 'Tuberías protegidas y taponadas antes del vaciado', 'Prueba realizada (hidráulica o de continuidad) cuando aplica']), { tipo: 'campos', titulo: 'Cantidades', campos: [{ k: 'salidas', t: 'Salidas o puntos instalados (und)', tipo: 'number' }, { k: 'longitud', t: 'Longitud instalada (m)', tipo: 'number' }] }] },
    { id: 'insp-general', familia: 'Inspección', nombre: 'Inspección general de la partida', claves: [], secciones: [chk('Verificación', ['Planos y especificaciones vigentes', 'Materiales aprobados', 'Ubicación, medidas y niveles conforme a planos', 'Proceso constructivo conforme al procedimiento', 'Acabado y limpieza del área'])] },
    { id: 'topografia', familia: 'Control topográfico', nombre: 'Control topográfico (trazo, replanteo y niveles)', claves: ['topogr', 'trazo', 'replanteo', 'nivelaci'], params: [{ k: 'tolPlanta', t: 'Tolerancia en planta (± mm)', def: 10 }, { k: 'tolCota', t: 'Tolerancia en cota (± mm)', def: 10 }, { k: 'sistema', t: 'Sistema de coordenadas', tipo: 'text', def: 'UTM WGS84' }, { k: 'bm', t: 'BM o punto de control de referencia', tipo: 'text' }],
      secciones: [{ tipo: 'tabla', id: 'puntos', titulo: 'Coordenadas de diseño y de campo', calc: 'topo', minimo: 4, cols: [{ k: 'punto', t: 'Punto', tipo: 'text' }, { k: 'eD', t: 'Este diseño' }, { k: 'nD', t: 'Norte diseño' }, { k: 'zD', t: 'Cota diseño' }, { k: 'eC', t: 'Este campo' }, { k: 'nC', t: 'Norte campo' }, { k: 'zC', t: 'Cota campo' }, { k: 'dE', t: 'ΔE (mm)', calc: 1 }, { k: 'dN', t: 'ΔN (mm)', calc: 1 }, { k: 'dZ', t: 'ΔZ (mm)', calc: 1 }] }] },
    { id: 'densidad-cono', familia: 'Ensayo de campo', nombre: 'Densidad de campo · cono de arena', claves: [], params: [{ k: 'exigido', t: '% de compactación exigido', def: 95 }, { k: 'proctor', t: 'Ensayo de referencia (Proctor / cantera)', tipo: 'text' }],
      secciones: [tDens('ensayos', 'cono', COMUN_DENS.concat([{ k: 'pesoNeto', t: 'Peso del material extraído (g)' }, { k: 'arenaHueco', t: 'Peso de la arena en el hueco (g)' }, { k: 'densArena', t: 'Densidad de la arena (g/cm³)' }, { k: 'pesoGrava', t: 'Peso de la grava (g)' }, { k: 'volGrava', t: 'Volumen de la grava (cm³)' }, { k: 'humedad', t: 'Humedad (%)' }, { k: 'dmax', t: 'Densidad máx. seca (g/cm³)' }, { k: 'volHueco', t: 'Vol. del hueco (cm³)', calc: 1 }]), 'ASTM D1556')] },
    { id: 'densidad-agua', familia: 'Ensayo de campo', nombre: 'Densidad de campo · reemplazo por agua', claves: [], params: [{ k: 'exigido', t: '% de compactación exigido', def: 95 }, { k: 'proctor', t: 'Ensayo de referencia (test fill / cantera)', tipo: 'text' }],
      secciones: [tDens('ensayos', 'agua', COMUN_DENS.concat([{ k: 'aguaAnillo', t: 'Agua para llenar el anillo (g)' }, { k: 'aguaTotal', t: 'Agua para llenar anillo + hoyo (g)' }, { k: 'densAgua', t: 'Densidad del agua (g/ml)' }, { k: 'pesoHumedo', t: 'Peso húmedo extraído del hoyo (g)' }, { k: 'humedad', t: 'Humedad (%)' }, { k: 'dmax', t: 'Densidad máx. seca (g/cm³)' }, { k: 'volHoyo', t: 'Vol. del hoyo (cm³)', calc: 1 }]), 'ASTM D5030')] },
    { id: 'prevaciado', familia: 'Concreto', nombre: 'Pre-vaciado y colocación de concreto', claves: ['concreto', 'vaciado', 'solado', 'zapata', 'columna', 'viga', 'losa', 'muro de', 'pedestal', 'ciment', 'acero', 'encofrado'],
      params: [{ k: 'fc', t: "Diseño de mezcla f'c (kg/cm²)" }, { k: 'slumpMin', t: 'Asentamiento mínimo (pulg)' }, { k: 'slumpMax', t: 'Asentamiento máximo (pulg)' }],
      secciones: [chk('Acero de refuerzo', ['Grado y diámetros según plano', 'Empalmes y traslapes', 'Separación y cantidad', 'Recubrimiento y separadores', 'Limpieza del acero', 'Amarre y sujeción']), chk('Encofrado', ['Ubicación y ejes (coordenadas)', 'Dimensiones y elevación', 'Nivelado y aplomado', 'Arriostramiento y estanqueidad', 'Limpieza y desmoldante']), chk('Embebidos e insertos', ['Tuberías y conductos', 'Pernos y placas de anclaje', 'Juntas y water stop']),
        { tipo: 'campos', titulo: 'Vaciado de concreto', campos: [{ k: 'volumen', t: 'Volumen vaciado (m³)', tipo: 'number' }, { k: 'slump', t: 'Asentamiento medido (pulg)', tipo: 'number' }, { k: 'temp', t: 'Temperatura del concreto (°C)', tipo: 'number' }, { k: 'probetas', t: 'Probetas tomadas (und)', tipo: 'number' }, { k: 'inicio', t: 'Hora de inicio', tipo: 'time' }, { k: 'fin', t: 'Hora de fin', tipo: 'time' }, { k: 'proveedor', t: 'Proveedor / guía de remisión', tipo: 'text' }] }],
      extra(d) { const s = N((d.campos || {}).slump), a = N((d.params || {}).slumpMin), b = N((d.params || {}).slumpMax); if (s == null || (a == null && b == null)) return null; const ok = (a == null || s >= a - 1e-9) && (b == null || s <= b + 1e-9); return { ok, texto: 'Asentamiento medido ' + s + '" · exigido ' + (a == null ? '' : a + '"') + (a != null && b != null ? ' a ' : '') + (b == null ? '' : b + '"') }; } },
    { id: 'postvaciado', familia: 'Concreto', nombre: 'Post-vaciado y desencofrado', claves: ['desencofr', 'curado', 'post'], secciones: [chk('Verificación', ['Desencofrado en el plazo especificado', 'Superficie sin cangrejeras ni segregación', 'Sin fisuras', 'Dimensiones y alineamiento conforme a planos', 'Curado aplicado según especificación', 'Reparaciones ejecutadas y aceptadas']), { tipo: 'campos', titulo: 'Curado', campos: [{ k: 'metodo', t: 'Método de curado', tipo: 'text' }, { k: 'dias', t: 'Días de curado', tipo: 'number' }] }] },
    { id: 'cantidades', familia: 'Cantidades', nombre: 'Volumen de eliminación de material', claves: [], secciones: [{ tipo: 'tabla', id: 'viajes', titulo: 'Viajes', calc: 'viajes', minimo: 3, total: 'sub', cols: [{ k: 'fecha', t: 'Fecha', tipo: 'date' }, { k: 'desc', t: 'Descripción', tipo: 'text' }, { k: 'placa', t: 'Placa', tipo: 'text' }, { k: 'ancho', t: 'Ancho (m)' }, { k: 'largo', t: 'Largo (m)' }, { k: 'alto', t: 'Alto (m)' }, { k: 'viajes', t: 'N° viajes' }, { k: 'm3v', t: 'm³ / volquete', calc: 1 }, { k: 'sub', t: 'Subtotal (m³)', calc: 1 }] }] }
  ];
  const de = (id) => F.find((f) => f.id === id) || null;
  const sinT = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  /** El formato que más se parece a la descripción de la partida (por palabras clave); si ninguno, la inspección general. */
  function sugiere(desc) { const d = sinT(desc); let mejor = null, mp = 0; for (const f of F) { let p = 0; (f.claves || []).forEach((c, i) => { if (d.includes(c)) p += 10 - Math.min(i, 5); }); if (p > mp) { mp = p; mejor = f; } } return (mejor || de('insp-general')).id; }

  /** El resultado del registro. { res: 'C' | 'NC' | '', nc: [motivos], pend: n sin llenar, calc: { idTabla: [{ c, ok }] }, totales: { idTabla: n } } */
  function calcula(id, d) { const f = de(id), o = { res: '', nc: [], pend: 0, calc: {}, totales: {} }; if (!f) return o; d = d || {}; const p = Object.assign({}, ...(f.params || []).map((x) => ({ [x.k]: x.def })), d.params || {}); let algo = false;
    f.secciones.forEach((s, si) => {
      if (s.tipo === 'check') s.items.forEach((it, i) => { const v = ((d.check || {})[si] || [])[i] || ''; if (v === 'NC') o.nc.push(it); if (v) algo = true; else o.pend++; });
      if (s.tipo === 'tabla') { const filas = (d.tablas || {})[s.id] || [], C = CALC[s.calc]; let suma = 0; o.calc[s.id] = filas.map((fila, i) => { const x = C(fila, p); if (x.ok === false) o.nc.push(s.titulo + ' · fila ' + (fila.punto || i + 1) + ' fuera de lo exigido'); if (x.ok != null || x.suma != null) algo = true; if (x.suma) suma += x.suma; return x; }); if (s.total) o.totales[s.id] = suma; }
      if (s.tipo === 'campos' && s.campos.some((c) => String((d.campos || {})[c.k] || '').trim())) algo = true;
    });
    if (f.extra) { const x = f.extra(Object.assign({}, d, { params: p })); if (x) { algo = true; o.extra = x; if (!x.ok) o.nc.push(x.texto); } }
    o.res = o.nc.length ? 'NC' : (algo && !o.pend ? 'C' : ''); return o; }

  const inp = (name, v, tipo, ed, extra) => '<input name="' + name + '" type="' + (tipo === 'text' || tipo === 'date' || tipo === 'time' ? tipo : 'text') + '"' + (tipo && tipo !== 'number' ? '' : ' inputmode="decimal"') + ' value="' + esc(v == null ? '' : v) + '"' + (ed ? '' : ' disabled') + (extra || '') + '>';
  /** El formulario del cuerpo del formato. Los nombres de los campos llevan su lugar («t.puntos.0.eD»), y lee() lo arma de vuelta. */
  function form(id, d, ed) { const f = de(id); if (!f) return ''; d = d || {}; let h = '';
    if (f.params) h += '<div class="pf-sec"><b>Lo exigido</b><div class="pf-campos">' + f.params.map((x) => '<label><span>' + esc(x.t) + '</span>' + inp('p.' + x.k, (d.params || {})[x.k] != null ? d.params[x.k] : (x.def != null ? x.def : ''), x.tipo || 'number', ed) + '</label>').join('') + '</div></div>';
    f.secciones.forEach((s, si) => {
      if (s.tipo === 'check') h += '<div class="pf-sec"><b>' + esc(s.titulo) + '</b><table class="pf-chk"><tr><th>Ítem</th><th>C</th><th>NC</th><th>NA</th><th>Comentario</th></tr>' + s.items.map((it, i) => { const v = ((d.check || {})[si] || [])[i] || ''; return '<tr><td>' + esc(it) + '</td>' + ['C', 'NC', 'NA'].map((k) => '<td class="pf-r"><input type="radio" name="c.' + si + '.' + i + '" value="' + k + '"' + (v === k ? ' checked' : '') + (ed ? '' : ' disabled') + ' aria-label="' + k + '"></td>').join('') + '<td>' + inp('n.' + si + '.' + i, ((d.notas || {})[si] || [])[i], 'text', ed) + '</td></tr>'; }).join('') + '</table></div>';
      if (s.tipo === 'tabla') { const filas = ((d.tablas || {})[s.id] || []).slice(), n = Math.max(s.minimo || 1, filas.length + (ed ? 1 : 0));
        h += '<div class="pf-sec"><b>' + esc(s.titulo) + '</b><div class="pf-scroll"><table class="pf-tab" data-tabla="' + s.id + '"><tr>' + s.cols.map((c) => '<th>' + esc(c.t) + '</th>').join('') + '<th>¿Cumple?</th></tr>' + Array.from({ length: n }, (_, i) => '<tr>' + s.cols.map((c) => '<td>' + (c.calc ? '<output data-calc="' + s.id + '.' + i + '.' + c.k + '"></output>' : inp('t.' + s.id + '.' + i + '.' + c.k, (filas[i] || {})[c.k], c.tipo || 'number', ed)) + '</td>').join('') + '<td><output data-ok="' + s.id + '.' + i + '"></output></td></tr>').join('') + '</table></div>' + (s.total ? '<p class="pf-total">Total: <output data-total="' + s.id + '"></output> m³</p>' : '') + (ed ? '<p class="pf-nota">Al llenar la última fila y guardar aparece una fila más.</p>' : '') + '</div>'; }
      if (s.tipo === 'campos') h += '<div class="pf-sec"><b>' + esc(s.titulo) + '</b><div class="pf-campos">' + s.campos.map((c) => '<label><span>' + esc(c.t) + '</span>' + inp('k.' + c.k, (d.campos || {})[c.k], c.tipo, ed) + '</label>').join('') + '</div></div>';
    });
    return h + '<div class="pf-res" data-res="1"></div>'; }
  /** Lee el formulario del contenedor y devuelve los datos del cuerpo. */
  function lee(cont) { const d = { params: {}, check: {}, notas: {}, tablas: {}, campos: {} };
    cont.querySelectorAll('input[name]').forEach((i) => { const x = i.name.split('.'), v = i.value;
      if (x[0] === 'p') { if (String(v).trim() !== '') d.params[x[1]] = v; }
      else if (x[0] === 'c') { if (i.checked) { (d.check[x[1]] = d.check[x[1]] || [])[+x[2]] = v; } }
      else if (x[0] === 'n') { if (String(v).trim()) (d.notas[x[1]] = d.notas[x[1]] || [])[+x[2]] = v; }
      else if (x[0] === 't') { const T = d.tablas[x[1]] = d.tablas[x[1]] || []; T[+x[2]] = T[+x[2]] || {}; if (String(v).trim() !== '') T[+x[2]][x[3]] = v; }
      else if (x[0] === 'k') { if (String(v).trim() !== '') d.campos[x[1]] = v; } });
    for (const k of Object.keys(d.tablas)) d.tablas[k] = d.tablas[k].filter((f) => f && Object.keys(f).length);
    for (const k of ['check', 'notas']) for (const s of Object.keys(d[k])) d[k][s] = Array.from(d[k][s], (v) => v || '');
    return d; }
  const TXT = { C: 'CONFORME', NC: 'NO CONFORME', '': 'En proceso' };
  /** Pone en el formulario los valores calculados, el «¿cumple?» de cada fila y el resultado. Devuelve el cálculo. */
  function refresca(cont, id) { const d = lee(cont), o = calcula(id, d), f = de(id); if (!f) return o;
    /* las filas que lee() quitó por vacías no se corresponden con las de pantalla: se recalcula fila a fila con lo que hay en cada una */
    f.secciones.forEach((s) => { if (s.tipo !== 'tabla') return; const p = Object.assign({}, ...(f.params || []).map((x) => ({ [x.k]: x.def })), d.params); let suma = 0;
      cont.querySelectorAll('[data-ok^="' + s.id + '."]').forEach((out) => { const i = out.dataset.ok.split('.')[1], fila = {}; cont.querySelectorAll('input[name^="t.' + s.id + '.' + i + '."]').forEach((x) => { fila[x.name.split('.')[3]] = x.value; }); const x = CALC[s.calc](fila, p); if (x.suma) suma += x.suma;
        s.cols.filter((c) => c.calc).forEach((c) => { const el = cont.querySelector('[data-calc="' + s.id + '.' + i + '.' + c.k + '"]'); if (el) el.textContent = x.c[c.k] || ''; });
        out.textContent = x.ok == null ? '' : (x.ok ? 'Sí' : 'NO'); out.className = x.ok === false ? 'pf-nc' : 'pf-c'; });
      const t = cont.querySelector('[data-total="' + s.id + '"]'); if (t) t.textContent = r(suma, 2); });
    const R = cont.querySelector('[data-res]'); if (R) { R.className = 'pf-res ' + (o.res === 'NC' ? 'pf-nc' : o.res === 'C' ? 'pf-c' : ''); R.innerHTML = '<b>Resultado del registro: ' + TXT[o.res] + '</b>' + (o.extra ? '<div>' + esc(o.extra.texto) + '</div>' : '') + (o.nc.length ? '<ul>' + o.nc.slice(0, 12).map((x) => '<li>' + esc(x) + '</li>').join('') + '</ul>' : '') + (o.res === '' && o.pend ? '<div>Faltan ' + o.pend + ' ítem(s) por marcar.</div>' : ''); }
    return o; }
  /** El cuerpo ya llenado, como texto fijo (para imprimir el protocolo y armar el dossier). */
  function html(id, d) { const f = de(id); if (!f) return ''; d = d || {}; const o = calcula(id, d), p = Object.assign({}, ...(f.params || []).map((x) => ({ [x.k]: x.def })), d.params || {}); let h = '';
    if (f.params) h += '<table>' + f.params.map((x) => '<tr><th>' + esc(x.t) + '</th><td>' + esc(p[x.k] == null ? '—' : p[x.k]) + '</td></tr>').join('') + '</table>';
    f.secciones.forEach((s, si) => {
      if (s.tipo === 'check') h += '<h3>' + esc(s.titulo) + '</h3><table class="chk"><tr><th>Ítem</th><th>Resultado</th><th>Comentario</th></tr>' + s.items.map((it, i) => { const v = ((d.check || {})[si] || [])[i] || ''; return '<tr><td>' + esc(it) + '</td><td class="' + (v === 'NC' ? 'nc' : '') + '">' + (v || '—') + '</td><td>' + esc(((d.notas || {})[si] || [])[i] || '') + '</td></tr>'; }).join('') + '</table>';
      if (s.tipo === 'tabla') { const filas = (d.tablas || {})[s.id] || []; h += '<h3>' + esc(s.titulo) + '</h3><table class="med"><tr>' + s.cols.map((c) => '<th>' + esc(c.t) + '</th>').join('') + '<th>¿Cumple?</th></tr>' + (filas.length ? filas.map((fila, i) => { const x = (o.calc[s.id] || [])[i] || { c: {} }; return '<tr>' + s.cols.map((c) => '<td>' + esc(c.calc ? (x.c[c.k] || '') : (fila[c.k] || '')) + '</td>').join('') + '<td class="' + (x.ok === false ? 'nc' : '') + '">' + (x.ok == null ? '' : x.ok ? 'Sí' : 'NO') + '</td></tr>'; }).join('') : '<tr><td colspan="' + (s.cols.length + 1) + '">Sin mediciones registradas.</td></tr>') + '</table>' + (s.total ? '<p><b>Total: ' + r(o.totales[s.id] || 0, 2) + ' m³</b></p>' : ''); }
      if (s.tipo === 'campos') h += '<h3>' + esc(s.titulo) + '</h3><table>' + s.campos.map((c) => '<tr><th>' + esc(c.t) + '</th><td>' + esc((d.campos || {})[c.k] || '—') + '</td></tr>').join('') + '</table>';
    });
    return h + '<p class="res ' + (o.res === 'NC' ? 'nc' : '') + '"><b>Resultado del registro: ' + TXT[o.res] + '</b>' + (o.extra ? ' · ' + esc(o.extra.texto) : '') + (o.nc.length ? ' · ' + esc(o.nc.slice(0, 8).join('; ')) : '') + '</p>'; }

  const ROLES = [['subcontratista', 'Subcontratista'], ['contratista', 'Contratista (calidad)'], ['supervision', 'Supervisión'], ['anin', 'ANIN']];
  /** El estado de un certificado de calibración a una fecha (AAAA-MM-DD): 'vigente', 'vencido' o 'sin-fecha'. */
  const estadoEquipo = (eq, fecha) => !eq || !eq.vence ? 'sin-fecha' : (String(fecha || '') > eq.vence ? 'vencido' : 'vigente');
  raiz.CDE_FORMATOS = { lista: F.map((f) => ({ id: f.id, nombre: f.nombre, familia: f.familia })), de, sugiere, calcula, form, lee, refresca, html, ROLES, TXT, estadoEquipo, CALC };
})(typeof window !== 'undefined' ? window : globalThis);
