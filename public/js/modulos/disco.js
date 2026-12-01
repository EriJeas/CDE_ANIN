/* USO DEL DISCO DEL CDE (v0.36.7, administradores): qué ocupa el disco del servidor, por tipo, por proyecto y archivo por archivo;
 * desde v0.36.8 se marcan archivos de la lista y se borran definitivamente. Y dos limpiezas que no tocan nada en uso: borrar huérfanos (archivos e índices de versiones que ya no existen) y juntar repetidos
 * (versiones con el mismo contenido pasan a compartir un solo archivo del disco). Se abre desde el menú del usuario › «Uso del disco del CDE»
 * y desde Integración con otros CDE › Autodesk Forma (línea «Disco del CDE»). Cuadros dinámicos: un clic en un tipo, un proyecto o un estado
 * filtra la lista de archivos; la ventana se mueve, se ensancha y se amplía como las demás. */
(function () {
  const N = CDE.N, { esc, api } = N;
  const gb = (mb) => mb >= 1024 ? (mb / 1024).toFixed(2) + ' GB' : (Math.round(mb * 10) / 10) + ' MB';
  const COL = { documentos: '#2e7d9a', suprimidos: '#b54708', idxmodelos: '#6b4fa0', idxforma: '#3f6fd8', huerfanos: '#c0392b', temporales: '#8a8f98', bd: '#2f8f5b', adjuntos: '#a07a2c', correo: '#7a5c99', otros: '#5d6b7c' };
  const CORTO = { documentos: 'Documento', suprimidos: 'Suprimido', idxmodelos: 'Índice de modelo', idxforma: 'Índice de Forma', huerfanos: 'Huérfano', temporales: 'Temporal', bd: 'Base de datos', adjuntos: 'Adjunto de incidencia', correo: 'Correo', otros: 'Otros' };
  const EST = { 'en-uso': 'En uso', suprimido: 'En «Elementos suprimidos»', huerfano: 'Huérfano', repetido: 'Repetido (se puede juntar)', juntado: 'Compartido con otra versión', temporal: 'Temporal' };

  N.usoDisco = async function () {
    const v = N.ventana('Uso del disco del CDE', '<div class="pista">Midiendo el disco…</div>', { ancho: 1080, alto: 720 });
    const F = { tipo: '', pid: '', estado: '' };
    const sel = new Set();   // v0.36.8: rutas marcadas para borrar
    const BORRABLE = (a) => a.estado === 'huerfano' || a.estado === 'temporal' || ['documentos', 'suprimidos', 'idxmodelos', 'idxforma'].includes(a.tipo);
    let d = null, avisoBorrado = '';
    const carga = async () => { v.innerHTML = '<div class="pista">Midiendo el disco…</div>'; try { d = await api('/api/admin/disco?max=1500'); } catch (e) { v.innerHTML = '<div class="aviso mal">' + esc(e.message) + '</div>'; return; } const hay = new Set(d.archivos.map(a => a.ruta)); [...sel].forEach(r => { if (!hay.has(r)) sel.delete(r); }); pinta(); };
    const pinta = () => {
      const dsc = d.disco || { libreMb: 0, totalMb: 0 }, usado = Math.max(0, dsc.totalMb - dsc.libreMb), tot = dsc.totalMb || 1;
      const barra = d.categorias.filter(c => c.mb > 0).map(c => '<span class="dsseg' + (F.tipo === c.clave ? ' sel' : '') + '" data-tipo="' + esc(c.clave) + '" title="' + esc(c.nombre) + ': ' + gb(c.mb) + '" style="width:' + Math.max(0.4, c.mb / tot * 100) + '%;background:' + (COL[c.clave] || '#5d6b7c') + '"></span>').join('');
      const filas = d.archivos.filter(a => (!F.tipo || a.tipo === F.tipo) && (!F.pid || a.pid === F.pid) && (!F.estado || a.estado === F.estado));
      const nEst = (k) => d.archivos.filter(a => (!F.tipo || a.tipo === F.tipo) && (!F.pid || a.pid === F.pid) && a.estado === k).length;
      v.innerHTML =
        '<div class="dscab"><div class="crece"><b>Disco del CDE: ' + gb(usado) + ' usados de ' + gb(dsc.totalMb) + ' · <span style="color:' + (dsc.libreMb < 2048 ? 'var(--rojo)' : 'var(--verde)') + '">' + gb(dsc.libreMb) + ' libres</span></b>' +
        '<div class="pista">Medido ' + new Date(d.fecha).toLocaleString() + ' en ' + d.segundos + ' s. Lo del CDE suma ' + gb(d.cdeMb) + '; el resto del disco lo usa el sistema.</div></div>' +
        '<button class="mini" id="dsAct">Actualizar</button>' +
        '<button class="mini" id="dsRep"' + (d.repetidos.archivos ? '' : ' disabled') + ' title="Versiones con el mismo contenido pasan a compartir un solo archivo del disco">Juntar repetidos · libera ' + gb(d.repetidos.mb) + '</button>' +
        '<button class="mini" id="dsHue"' + (d.huerfanos.archivos ? '' : ' disabled') + ' title="Archivos e índices de versiones que ya no existen en el CDE">Borrar huérfanos · libera ' + gb(d.huerfanos.mb) + '</button></div>' +
        (d.lectorPropio ? '<div class="dslector"><b style="white-space:nowrap">Lector propio de modelos (visor del CDE): ' + (d.lectorPropio.encendido ? '<span style="color:var(--verde)">encendido</span>' : '<span style="color:var(--rojo)">apagado</span>') + '</b><span class="pista crece">' +
          (d.lectorPropio.encendido ? 'Cada IFC o RVT que se sube se lee y se guarda su índice y su geometría para el visor propio (pide memoria y disco), y se aceptan los índices de los complementos.' : 'Los modelos que se suben se guardan, pero el CDE no los lee ni guarda su índice y su geometría para el visor propio, ni acepta los de los complementos. El Visor de Autodesk Forma no depende de esto.') +
          (d.lectorPropio.fecha ? ' Cambiado el ' + new Date(d.lectorPropio.fecha).toLocaleString() + '.' : '') + '</span><button class="mini" id="dsLector">' + (d.lectorPropio.encendido ? 'Apagar' : 'Encender') + '</button></div>' : '') +
        '<div class="dsbarra">' + barra + '<span class="dsseg libre" style="width:' + (dsc.libreMb / tot * 100) + '%" title="Libre: ' + gb(dsc.libreMb) + '"></span></div>' +
        '<div class="dsgrid"><div class="acctabla dsbloque"><table><thead><tr><th>Tipo</th><th class="num">Ocupa</th><th class="num">Archivos</th></tr></thead><tbody>' +
        d.categorias.map(c => '<tr class="acfila' + (F.tipo === c.clave ? ' sel' : '') + '" data-tipo="' + esc(c.clave) + '"><td><i class="dspunto" style="background:' + (COL[c.clave] || '#5d6b7c') + '"></i>' + esc(c.nombre) + '</td><td class="num">' + gb(c.mb) + '</td><td class="num">' + c.archivos + '</td></tr>').join('') +
        '</tbody></table></div><div class="acctabla dsbloque"><table><thead><tr><th>Proyecto</th><th class="num">Documentos</th><th class="num">Suprimidos</th><th class="num">Índices</th><th class="num">Huérfanos</th><th class="num">Total</th></tr></thead><tbody>' +
        d.proyectos.map(x => '<tr class="acfila' + (F.pid === x.pid ? ' sel' : '') + '" data-pid="' + esc(x.pid) + '"><td><b>' + esc(x.codigo || '') + '</b> <span class="pista">' + esc(x.nombre) + '</span></td><td class="num">' + gb(x.documentosMb) + '</td><td class="num">' + gb(x.suprimidosMb) + '</td><td class="num">' + gb(x.indicesMb) + '</td><td class="num">' + gb(x.huerfanosMb) + '</td><td class="num"><b>' + gb(x.totalMb) + '</b></td></tr>').join('') +
        '</tbody></table></div></div>' +
        '<div class="fila" style="gap:6px;align-items:center;margin:8px 0 6px;flex-wrap:wrap"><b class="crece" style="white-space:nowrap">Archivos más pesados' + (F.tipo || F.pid || F.estado ? ' · filtrados' : '') + ' (' + filas.length + ')</b>' +
        [['', 'Todos']].concat(Object.entries(EST)).map(([k, t]) => '<button class="mini' + (F.estado === k ? ' primario' : '') + '" data-est="' + k + '">' + esc(t) + (k ? ' ' + nEst(k) : '') + '</button>').join('') +
        (F.tipo || F.pid || F.estado ? '<button class="mini" id="dsLimpia">Quitar filtros</button>' : '') + '</div>' +
        (avisoBorrado ? '<div class="fcpend" style="margin-bottom:6px">' + avisoBorrado + '</div>' : '') +
        '<div class="dsacc"><label class="pista"><input type="checkbox" id="dsTodo"' + (filas.filter(BORRABLE).length && filas.filter(BORRABLE).every(a => sel.has(a.ruta)) ? ' checked' : '') + '> Marcar todo lo que se ve</label><span class="crece pista">' + (sel.size ? '<b>' + sel.size + ' marcado(s)</b> · unos ' + gb(d.archivos.filter(a => sel.has(a.ruta)).reduce((t, a) => t + (a.cuentaMb || 0), 0)) + ' (un archivo compartido entre versiones se libera al borrar todas)' : 'Marca los archivos que quieras borrar definitivamente.') + '</span>' +
        (sel.size ? '<button class="mini" id="dsDes">Desmarcar</button><button class="mini peligro" id="dsBor">Borrar definitivamente…</button>' : '') + '</div>' +
        '<div class="acctabla dslista" style="max-height:calc(100% - 370px);min-height:160px;overflow:auto"><table><thead><tr><th class="chk"></th><th>Documento · archivo</th><th>Proyecto</th><th>Carpeta</th><th class="num">Versión</th><th>Tipo</th><th>Estado</th><th class="num">Tamaño</th></tr></thead><tbody>' +
        (filas.length ? filas.map(a => '<tr' + (sel.has(a.ruta) ? ' class="dsmarca"' : '') + '><td class="chk">' + (BORRABLE(a) ? '<input type="checkbox" data-sel="' + esc(a.ruta) + '"' + (sel.has(a.ruta) ? ' checked' : '') + ' title="Marcar para borrar">' : '') + '</td><td>' + (a.documento ? '<b>' + esc(a.documento) + '</b><div class="pista mono">' + esc(a.archivo) + '</div>' : '<span class="mono">' + esc(a.ruta) + '</span>') + '</td><td>' + esc(a.proyecto) + '</td><td class="pista">' + esc(a.carpeta) + '</td><td class="num">' + (a.version != null ? 'V' + a.version : '') + '</td><td title="' + esc(a.tipoNombre) + '">' + esc(CORTO[a.tipo] || a.tipoNombre) + '</td><td>' + esc(EST[a.estado] || a.estado) + '</td><td class="num">' + gb(a.mb) + (a.cuentaMb === 0 && a.mb > 0 ? '<div class="pista">ya contado</div>' : '') + '</td></tr>').join('') : '<tr><td colspan="8" class="pista">No hay archivos con ese filtro.</td></tr>') +
        '</tbody></table></div>' +
        '<div class="pista" style="margin-top:6px">Para liberar lo de pruebas: en <b>Documentos de proyecto</b> suprime los documentos y luego, en <b>Elementos suprimidos</b>, usa <b>Vaciar</b> (lo hace el gestor): borra sus archivos y sus índices. Un archivo compartido entre versiones repetidas solo se libera cuando se borran todas.</div>';
      v.querySelectorAll('[data-tipo]').forEach(e => e.onclick = () => { F.tipo = F.tipo === e.dataset.tipo ? '' : e.dataset.tipo; pinta(); });
      v.querySelectorAll('[data-pid]').forEach(e => e.onclick = () => { F.pid = F.pid === e.dataset.pid ? '' : e.dataset.pid; pinta(); });
      v.querySelectorAll('[data-est]').forEach(e => e.onclick = () => { F.estado = e.dataset.est; pinta(); });
      const lim = v.querySelector('#dsLimpia'); if (lim) lim.onclick = () => { F.tipo = ''; F.pid = ''; F.estado = ''; pinta(); };
      v.querySelectorAll('[data-sel]').forEach(c => c.onchange = () => { if (c.checked) sel.add(c.dataset.sel); else sel.delete(c.dataset.sel); const y = v.querySelector('.dslista').scrollTop; pinta(); v.querySelector('.dslista').scrollTop = y; });
      const todo = v.querySelector('#dsTodo'); if (todo) todo.onchange = () => { filas.filter(BORRABLE).forEach(a => { if (todo.checked) sel.add(a.ruta); else sel.delete(a.ruta); }); pinta(); };
      const des = v.querySelector('#dsDes'); if (des) des.onclick = () => { sel.clear(); pinta(); };
      const bor = v.querySelector('#dsBor'); if (bor) bor.onclick = () => borra();
      v.querySelector('#dsAct').onclick = carga;
      const lec = v.querySelector('#dsLector'); if (lec) lec.onclick = async () => {   // v0.36.9
        const enc = !d.lectorPropio.encendido;
        if (!(await N.confirma(enc ? '¿Encender el lector propio?' : '¿Apagar el lector propio?', enc ? 'Desde ahora, cada IFC o RVT que se suba se leerá y se guardará su índice y su geometría para el visor propio (pide memoria y disco). Lo ya subido no se lee solo: usa «Procesar» en cada modelo.' : 'Desde ahora, los modelos que se suban se guardan, pero el CDE no los lee ni guarda su índice y su geometría para el visor propio. Lo ya guardado no se borra: puedes borrarlo aquí mismo (tipo «Índices y geometría de modelos»).', enc ? 'Encender' : 'Apagar'))) return;
        try { await api('/api/admin/lector-propio', { method: 'PUT', json: { encendido: enc } }); N.toast('Lector propio ' + (enc ? 'encendido' : 'apagado') + '.'); } catch (e) { N.toast(esc(e.message), 'mal'); } carga();
      };
      v.querySelector('#dsRep').onclick = async () => {
        if (!(await N.confirma('¿Juntar las versiones repetidas?', d.repetidos.archivos + ' archivo(s) tienen exactamente el mismo contenido que otra versión. Pasan a compartir un solo archivo del disco (libera ' + gb(d.repetidos.mb) + '). Cada versión sigue con su archivo y se puede descargar igual.', 'Juntar'))) return;
        try { const r = await api('/api/admin/disco/repetidos', { json: {} }); N.toast('Se juntaron ' + r.archivos + ' archivo(s): se liberaron ' + gb(r.liberadoMb) + '.', 'bien'); } catch (e) { N.toast(esc(e.message), 'mal'); } carga();
      };
      v.querySelector('#dsHue').onclick = async () => {
        if (!(await N.confirma('¿Borrar los huérfanos?', d.huerfanos.archivos + ' archivo(s) e índices pertenecen a versiones que ya no existen en el CDE (libera ' + gb(d.huerfanos.mb) + '). No se puede deshacer.', 'Borrar huérfanos'))) return;
        try { const r = await api('/api/admin/disco/huerfanos', { json: {} }); N.toast('Se borraron ' + r.archivos + ' huérfano(s): se liberaron ' + gb(r.liberadoMb) + '.', 'bien'); } catch (e) { N.toast(esc(e.message), 'mal'); } carga();
      };
    };
    // v0.36.8 · borrar definitivamente lo marcado (con un diálogo que dice qué pasa con cada tipo)
    const borra = () => {
      const L = d.archivos.filter(a => sel.has(a.ruta)), docs = L.filter(a => a.tipo === 'documentos' || a.tipo === 'suprimidos'), idx = L.filter(a => a.tipo === 'idxmodelos' || a.tipo === 'idxforma'), sueltos = L.filter(a => a.estado === 'huerfano' || a.estado === 'temporal');
      const mb = L.reduce((t, a) => t + (a.cuentaMb || 0), 0);
      const w = N.ventana('Borrar definitivamente', '<p><b>' + L.length + ' archivo(s) marcados</b> (unos ' + gb(mb) + '). <b>No se puede deshacer.</b></p>' +
        (docs.length ? '<div class="dsopc"><b>' + docs.length + ' archivo(s) de documentos.</b> ¿Qué se borra?' +
          '<label><input type="radio" name="dsModo" value="versiones" checked> Solo esas versiones. Si es la única versión del documento, se borra el documento; si es la vigente, queda vigente la anterior. Una versión citada por una revisión, transición, incidencia o marca se conserva.</label>' +
          '<label><input type="radio" name="dsModo" value="documentos"> Los documentos completos, con todas sus versiones (como «Vaciar» en Elementos suprimidos).</label></div>' : '') +
        (idx.length ? '<div class="dsopc"><b>' + idx.length + ' archivo(s) de índices.</b> Se borra el índice completo de esa versión y el documento queda sin índice. Un índice del lector propio se rehace con «Procesar» (IFC o RVT); uno de Forma, al abrir el modelo en el Visor de Autodesk Forma; el de un modelo publicado con el complemento de Revit o Navisworks solo vuelve publicándolo de nuevo.</div>' : '') +
        (sueltos.length ? '<div class="dsopc"><b>' + sueltos.length + ' huérfano(s) o temporal(es).</b> Se borra el archivo.</div>' : '') +
        '<div class="pista">Lo que se trajo de Forma y se borra aquí se puede volver a traer: su registro en el enlace también se quita.</div>' +
        '<div class="fila" style="justify-content:flex-end;gap:8px;margin-top:12px"><button class="enlace" id="dbNo">Cancelar</button><button class="peligro" id="dbSi">Borrar definitivamente</button></div>', { ancho: 620, alto: 460 });
      const cierra = () => { const x = w.closest('.ventana'); if (x) x.remove(); };
      w.querySelector('#dbNo').onclick = cierra;
      w.querySelector('#dbSi').onclick = async (ev) => {
        ev.target.disabled = true; const modo = (w.querySelector('input[name="dsModo"]:checked') || {}).value || 'versiones';
        try {
          const r = await api('/api/admin/disco/borrar', { json: { rutas: L.map(a => a.ruta), modo } }); cierra(); sel.clear();
          avisoBorrado = 'Se borró: ' + [r.documentos ? r.documentos + ' documento(s) completo(s)' : '', r.versiones ? r.versiones + ' versión(es)' : '', r.indices ? r.indices + ' índice(s)' : '', r.archivos ? r.archivos + ' archivo(s)' : ''].filter(Boolean).join(', ') + '. Se liberaron <b>' + gb(r.liberadoMb) + '</b>; quedan ' + gb(r.libreMb) + ' libres.' +
            (r.rechazados && r.rechazados.length ? '<br>No se borró (' + r.rechazados.length + '): ' + r.rechazados.slice(0, 8).map(x => esc(x.motivo)).join(' · ') + (r.rechazados.length > 8 ? ' …' : '') : '');
          N.toast('Se liberaron ' + gb(r.liberadoMb) + '.');
        } catch (e) { ev.target.disabled = false; N.toast(esc(e.message), 'mal'); return; }
        carga();
      };
    };
    carga();
  };
})();
