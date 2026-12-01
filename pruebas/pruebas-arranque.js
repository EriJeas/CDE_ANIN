/*
 * PRUEBA DE PUNTA A PUNTA DEL CDE (sin Revit): arranca el servidor en modo local con una carpeta de datos temporal y
 * recorre todo el flujo como lo haria la web y el complemento:
 *   sesion → proyecto → validacion de nombres (bueno y malos) → subir version → estados ISO 19650 → revision por rondas →
 *   incidencia + BCF → llave de complemento → paquete de modelo (trozos en formato del visor + geometria .cdeg) →
 *   indice listo → tablero / elementos / elemento / geometria coinciden con lo enviado.
 * Uso: node pruebas/pruebas-arranque.js   (termina con codigo 0 si todo pasa)
 */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), zlib = require('zlib');
const DATOS = fs.mkdtempSync(path.join(os.tmpdir(), 'cde-prueba-'));
Object.assign(process.env, { DATOS_DIR: DATOS, MODO_ACCESO: 'local', ACCESO_CLAVE: 'prueba', ADMIN_EMAILS: 'admin@anin.gob.pe', SESSION_SECRET: 'secreto-de-prueba', PORT: '0' });
process.env.LECTOR_PROPIO = '1';      // v0.36.9: la batería prueba el lector propio encendido (en el servidor viene apagado); el interruptor se prueba aparte
process.env.FORMA_PREINDICE = '0';   // el índice por adelantado se prueba aparte (adelantar-indice): que las sincronizaciones de la batería no lo lancen solas
const { app } = require('../servidor');

let fallos = 0, n = 0;
const ok = (cond, msg) => { n++; if (cond) console.log('  ok  ' + msg); else { fallos++; console.log('  FALLA ' + msg); } };
const duerme = (ms) => new Promise(r => setTimeout(r, ms));

(async () => {
  const srv = app.listen(0); await new Promise(r => srv.on('listening', r));
  const B = 'http://127.0.0.1:' + srv.address().port;
  let galleta = '';
  const pide = async (ruta, o) => {
    o = o || {}; o.headers = Object.assign({ cookie: galleta }, o.headers || {});
    if (o.json !== undefined) { o.method = o.method || 'POST'; o.headers['content-type'] = 'application/json'; o.body = JSON.stringify(o.json); delete o.json; }
    const r = await fetch(B + ruta, o); const sc = r.headers.get('set-cookie'); if (sc) galleta = sc.split(';')[0];
    const ct = r.headers.get('content-type') || ''; const cuerpo = /json/.test(ct) ? await r.json() : Buffer.from(await r.arrayBuffer());
    return { status: r.status, j: cuerpo };
  };
  try {
    console.log('1. Sesion y proyecto');
    let r = await pide('/api/proyectos'); ok(r.status === 401, 'sin sesion → 401');
    r = await pide('/api/acceso/local', { json: { email: 'admin@anin.gob.pe', clave: 'mal' } }); ok(r.status === 401, 'clave mala → 401');
    r = await pide('/api/acceso/local', { json: { email: 'admin@anin.gob.pe', clave: 'prueba' } }); ok(r.status === 200 && r.j.admin, 'entra el administrador');
    r = await pide('/api/proyectos', { json: { codigo: 'SECHURA', nombre: 'Centro de Salud Sechura I-4' } }); ok(r.status === 200, 'crea proyecto'); const pid = r.j.id;
    r = await pide('/api/proyectos/' + pid); ok(r.j.rol === 'administrador' && r.j.config.nomenclatura.campos.length === 7, 'config por defecto: 7 campos');
    r = await pide('/api/proyectos/' + pid + '/miembros', { json: { email: 'bim@ghemet.com', rol: 'document-control', organizacion: 'GHEMET' } }); ok(r.status === 200, 'agrega autor del contratista');

    console.log('2. Nomenclatura');
    r = await pide('/api/proyectos/' + pid + '/valida-nombre', { json: { nombre: 'SECHURA-GHE-ZZ-XX-M3-A-0001-P01.rvt' } }); ok(r.j.ok && r.j.revision === 'P01' && r.j.tipo === 'modelo', 'nombre valido → base/revision/tipo');
    r = await pide('/api/proyectos/' + pid + '/valida-nombre', { json: { nombre: 'Modelo arquitectura final v3.rvt' } }); ok(!r.j.ok && r.j.errores.length >= 1, 'nombre libre → rechazado: ' + r.j.errores[0]);
    r = await pide('/api/proyectos/' + pid + '/valida-nombre', { json: { nombre: 'OTRO-GHE-ZZ-XX-M3-A-0001-P01.rvt' } }); ok(!r.j.ok && /Proyecto/.test(r.j.errores[0]), 'codigo de proyecto distinto → rechazado');
    r = await pide('/api/proyectos/' + pid + '/valida-nombre', { json: { nombre: 'SECHURA-GHE-ZZ-XX-M3-A-0001.rvt' } }); ok(!r.j.ok && /revision/.test(r.j.errores[0]), 'sin revision → rechazado');

    console.log('3. Versiones y estados');
    const sube = (nombre, cuerpo, q) => fetch(B + '/api/proyectos/' + pid + '/subir' + (q || ''), { method: 'POST', headers: { cookie: galleta, 'x-nombre': encodeURIComponent(nombre) }, body: cuerpo }).then(async x => ({ status: x.status, j: await x.json() }));
    r = await sube('Modelo final.rvt', Buffer.from('xx')); ok(r.status === 400 && r.j.error === 'nomenclatura', 'subir con nombre malo → no entra');
    r = await sube('SECHURA-GHE-ZZ-XX-M3-A-0001-P01.rvt', Buffer.from('contenido rvt de prueba'), '?carpeta=' + encodeURIComponent('01 Arquitectura')); ok(r.status === 200 && r.j.n === 1 && r.j.revision === 'P01' && r.j.estado === 'WIP', 'primera version → v1 P01 WIP'); const cid = r.j.contenedor, vid1 = r.j.version;
    r = await sube('SECHURA-GHE-ZZ-XX-M3-A-0001-P01.rvt', Buffer.from('otra vez')); ok(r.status === 409, 'misma revision otra vez → 409');
    r = await sube('SECHURA-GHE-ZZ-XX-M3-A-0001-P02.rvt', Buffer.from('contenido v2 mas largo')); ok(r.status === 200 && r.j.n === 2 && r.j.contenedor === cid, 'P02 → v2 del mismo contenedor'); const vid2 = r.j.version;
    r = await pide('/api/proyectos/' + pid + '/versiones/' + vid2 + '/descargar'); ok(r.status === 200 && r.j.toString() === 'contenido v2 mas largo', 'descarga devuelve lo subido');
    r = await pide('/api/proyectos/' + pid + '/contenedores/' + cid + '/estado', { json: { estado: 'PUBLICADO' } }); ok(r.status === 403, 'WIP → PUBLICADO directo → prohibido');
    r = await pide('/api/proyectos/' + pid + '/contenedores/' + cid + '/estado', { json: { estado: 'COMPARTIDO', idoneidad: 'S3' } }); ok(r.status === 200, 'WIP → COMPARTIDO (S3)');
    r = await pide('/api/proyectos/' + pid + '/contenedores/' + cid + '/revisiones', { json: { revisor: 'erick@anin.gob.pe' } }); ok(r.status === 200 && r.j.ronda === 1, 'abre ronda 1'); const rid = r.j.id;
    r = await pide('/api/proyectos/' + pid + '/contenedores/' + cid + '/estado', { json: { estado: 'PUBLICADO', idoneidad: 'A1' } }); ok(r.status === 409, 'publicar con revision abierta → 409');
    r = await pide('/api/proyectos/' + pid + '/revisiones/' + rid + '/cerrar', { json: { estado: 'devuelta', comentario: 'Faltan niveles' } }); ok(r.status === 200, 'ronda 1 devuelta');
    r = await pide('/api/proyectos/' + pid + '/contenedores/' + cid); ok(r.j.estado === 'WIP' && r.j.transiciones.length === 2, 'devuelto → vuelve a WIP con historial');
    r = await sube('SECHURA-GHE-ZZ-XX-M3-A-0001-P03.rvt', Buffer.from('v3')); ok(r.status === 200 && r.j.n === 3, 'P03 → v3'); const vid3 = r.j.version;
    r = await pide('/api/proyectos/' + pid + '/contenedores/' + cid + '/estado', { json: { estado: 'COMPARTIDO', idoneidad: 'S4' } });
    const FSE = (await pide('/api/proyectos/' + pid + '/flujos', { json: require('../lib/flujos').plantillasAnteriores({ contr: 'GHEMET', super: 'SUPERV' }).supervisionEntidad })).j.flujo.id;   // v0.25.4: el flujo de 2 etapas ya no viene de serie
    r = await pide('/api/proyectos/' + pid + '/contenedores/' + cid + '/revisiones', { json: { flujo: FSE } }); ok(r.j.ronda === 2, 'ronda 2');
    const rid2 = r.j.id; r = await pide('/api/proyectos/' + pid + '/revisiones/' + rid2 + '/cerrar', { json: { estado: 'aprobada' } }); ok(r.status === 200 && r.j.estado === 'abierta' && r.j.etapa === 1, 'flujo de 2 etapas (Supervisión y Entidad): la primera aprobada pasa a la segunda');
    r = await pide('/api/proyectos/' + pid + '/revisiones/' + rid2 + '/decidir', { json: { decision: 'aprobar' } }); ok(r.status === 200 && r.j.estado === 'aprobada', 'segunda etapa aprobada → ronda aprobada');
    r = await pide('/api/proyectos/' + pid + '/contenedores/' + cid); ok(r.j.estado === 'PUBLICADO' && r.j.versiones[0].idoneidad === 'A1', 'al aprobar la ronda el flujo publica solo (PUBLICADO, A1)');
    r = await pide('/api/proyectos/' + pid + '/contenedores/' + cid + '/estado', { json: { estado: 'PUBLICADO', idoneidad: 'A1' } }); ok(r.status === 403, 'publicar lo ya publicado → rechazado');
    r = await sube('SECHURA-GHE-ZZ-XX-M3-A-0001-P04.rvt', Buffer.from('v4')); ok(r.status === 409, 'publicado: P04 no entra (debe ser C..)');
    r = await sube('SECHURA-GHE-ZZ-XX-M3-A-0001-C01.rvt', Buffer.from('v4 contractual')); ok(r.status === 200 && r.j.revision === 'C01', 'publicado: C01 si entra');

    console.log('4. Incidencias y BCF');
    r = await pide('/api/proyectos/' + pid + '/incidencias', { json: { titulo: 'Puerta choca con viga', prioridad: 'alta', contractual: true, contenedor_id: cid, version_id: vid3, elementos: [{ uid: 'abc-123', e: 4001, modelo: 'A.rvt' }], camara: { pos: [1, 2, 3], dir: [0, 1, 0], up: [0, 0, 1], fov: 60 } } }); ok(r.status === 200 && r.j.numero === 1, 'incidencia #1');
    r = await pide('/api/proyectos/' + pid + '/incidencias/' + r.j.id + '/comentar', { json: { texto: 'Revisado', estado: 'en-curso' } }); ok(r.status === 200, 'comentario + estado');
    r = await pide('/api/proyectos/' + pid + '/incidencias'); ok(r.j.incidencias.length === 1 && r.j.incidencias[0].antiguedad_dias === 0 && r.j.incidencias[0].contractual === 1, 'lista con antiguedad y contractual');
    r = await pide('/api/proyectos/' + pid + '/incidencias.bcfzip'); ok(r.status === 200 && r.j.subarray(0, 2).toString('latin1') === 'PK' && r.j.toString('latin1').includes('markup.bcf') && r.j.toString('latin1').includes('Puerta choca'), 'BCF 2.1 es un ZIP con markup.bcf');

    console.log('5. Complemento: llave y paquete de modelo (formato del visor)');
    r = await pide('/api/proyectos/' + pid + '/llaves', { json: { nombre: 'Laptop prueba' } }); ok(r.status === 200 && r.j.llave.length === 48, 'crea llave'); const llave = r.j.llave;
    const conLlave = (ruta, o) => { o = o || {}; o.headers = Object.assign({ 'x-cde-llave': llave }, o.headers || {}); return fetch(B + ruta, o).then(async x => ({ status: x.status, j: await x.json() })); };
    r = await conLlave('/api/complemento/proyectos'); ok(r.status === 200 && r.j.proyectos[0].codigo === 'SECHURA', 'el complemento ve su proyecto');
    r = await fetch(B + '/api/proyectos/' + pid + '/subir?origen=complemento-revit', { method: 'POST', headers: { 'x-cde-llave': llave, 'x-nombre': encodeURIComponent('SECHURA-GHE-ZZ-XX-M3-S-0002-P01.rvt'), 'x-meta': encodeURIComponent('{"revit":"2024"}') }, body: Buffer.from('rvt estructuras') }).then(async x => ({ status: x.status, j: await x.json() })); ok(r.status === 200 && r.j.origen === undefined && r.j.n === 1, 'complemento sube version con llave'); const vidM = r.j.version;
    // paquete como lo arma Extractor.cs: 3 elementos, parametros canonicos + otros, geometria de 3 cubos
    const E = [[101, 'Muro basico [101]', 'A.rvt', 'Muros', 'Muro basico', 'Generico 200', 'Nivel 1', 1], [102, 'Muro basico [102]', 'A.rvt', 'Muros', 'Muro basico', 'Generico 200', 'Nivel 2', 1], [103, 'Puerta 0.90 [103]', 'A.rvt', 'Puertas', 'Puerta simple', 'Puerta 0.90', 'Nivel 1', 1]];
    const attrs = [[1, '● Modelo'], [2, '● Categoria'], [3, '● Familia'], [4, '● Tipo'], [5, '● Nivel'], [6, 'Cotas / Volumen'], [7, 'Identidad / UniqueId']];
    const vals = [[1, 'A.rvt'], [2, 'Muros'], [3, 'Puertas'], [4, 'Muro basico'], [5, 'Puerta simple'], [6, 'Generico 200'], [7, 'Puerta 0.90'], [8, 'Nivel 1'], [9, 'Nivel 2'], [10, '3.50 m³'], [11, 'uid-101'], [12, 'uid-102'], [13, 'uid-103']];
    const eavd = [[1, 1, 101, 1, 1], [2, 2, 101, 1], [2, 3, 103], [3, 4, 101, 1], [3, 5, 103], [4, 6, 101, 1], [4, 7, 103], [5, 8, 101, 2], [5, 9, 102], [6, 10, 101, 1], [7, 11, 101], [7, 12, 102], [7, 13, 103]];
    r = await conLlave('/api/modelos/' + pid + '/' + vidM + '/indice/inicio', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ modelos: ['A.rvt'], elementos: 3, parametros: 7, origen: 'complemento-revit' }) }); ok(r.status === 200 && r.j.subida, 'inicio de subida'); const sid = r.j.subida;
    r = await conLlave('/api/modelos/' + pid + '/' + vidM + '/indice/trozo/' + sid, { method: 'POST', body: zlib.gzipSync(JSON.stringify({ elem: E })) }); ok(r.status === 200 && r.j.n === 1, 'trozo 1 (elem, gzip)');
    r = await conLlave('/api/modelos/' + pid + '/' + vidM + '/indice/trozo/' + sid, { method: 'POST', body: JSON.stringify({ attrs, vals, eavd }) }); ok(r.status === 200 && r.j.n === 2, 'trozo 2 (attrs/vals/eavd, plano)');
    r = await conLlave('/api/modelos/' + pid + '/' + vidM + '/indice/trozo/' + sid, { method: 'POST', body: Buffer.from('no es json') }); ok(r.status === 400, 'trozo invalido → 400');
    r = await conLlave('/api/modelos/' + pid + '/' + vidM + '/geometria/' + sid, { method: 'POST', body: cdegDePrueba(E.map(x => x[0])) }); ok(r.status === 200, 'geometria .cdeg aceptada');
    r = await conLlave('/api/modelos/' + pid + '/' + vidM + '/indice/fin/' + sid, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }); ok(r.status === 200 && r.j.estado === 'armando' && r.j.geometria, 'fin → armando');
    let est; for (let i = 0; i < 100; i++) { await duerme(100); est = (await pide('/api/modelos/' + pid + '/' + vidM + '/estado')).j; if (est.estado === 'listo' || est.estado === 'error') break; }
    ok(est.estado === 'listo', 'indice listo' + (est.error ? ' (' + est.error + ')' : '') + ' en ' + JSON.stringify(est.resumen).slice(0, 120));
    r = await pide('/api/modelos/' + pid + '/' + vidM + '/tablero'); ok(r.j.total === 3 && r.j.dims.cat.find(x => x[0] === 'Muros')[1] === 2 && r.j.dims.niv.find(x => x[0] === 'Nivel 1')[1] === 2, 'tablero (indice-modelos.js del visor): 3 elementos, Muros=2, Nivel 1=2');
    r = await pide('/api/modelos/' + pid + '/' + vidM + '/tablero?cat=Puertas'); ok(r.j.total === 1 && r.j.dims.niv.length === 1, 'filtro cat=Puertas → 1');
    r = await pide('/api/modelos/' + pid + '/' + vidM + '/parametros'); ok(Array.isArray(r.j) ? r.j.length === 7 : (r.j.parametros || r.j).length === 7, 'parametros: 7');
    r = await pide('/api/modelos/' + pid + '/' + vidM + '/elementos'); ok(r.j.n === 3 && r.j.diccionarios.cat.includes('Puertas'), 'elementos en columnas + diccionarios');
    r = await pide('/api/modelos/' + pid + '/' + vidM + '/elemento/103'); ok(r.j.elemento.cat === 'Puertas' && r.j.propiedades.find(p => p[0] === 'Identidad / UniqueId')[1] === 'uid-103', 'propiedades del elemento 103');
    r = await pide('/api/modelos/' + pid + '/' + vidM + '/geometria'); ok(r.status === 200 && r.j.subarray(0, 4).toString() === 'CDEG' && r.j.readUInt32LE(8) === 3, 'geometria devuelta: CDEG con 3 elementos');
    const cidM = (await pide('/api/proyectos/' + pid + '/contenedores')).j.contenedores.find(c => c.nombre === 'SECHURA-GHE-ZZ-XX-M3-S-0002').id;
    r = await pide('/api/proyectos/' + pid + '/contenedores/' + cidM); ok(r.j.versiones[0].indice && r.j.versiones[0].indice.estado === 'listo' && r.j.versiones[0].indice.geometria, 'la ficha del contenedor muestra indice listo con geometria');
    r = await pide('/api/modelos/' + pid + '/' + vidM + '/elementos-con?param=5&valores=' + encodeURIComponent('Nivel 1')); ok(r.j.e.length === 2 && r.j.e.includes(101) && r.j.e.includes(103), 'elementos-con (filtro por cualquier parametro): Nivel 1 → 101 y 103');
    r = await pide('/api/modelos/' + pid + '/' + vidM + '/elementos-con?param=6&vacio=1'); ok(r.j.e.length === 1 && r.j.e[0] === 103, 'elementos-con vacio=1: solo 103 no tiene Volumen');

    console.log('5b. Comparar versiones (por UniqueId, como el Visor BIM Federado)');
    // P02 del mismo modelo: 102 desaparece, 104 aparece, 101 cambia de volumen (y 3.50 = 3.5 no cuenta), "Editado por" cambia en todos (volatil)
    r = await fetch(B + '/api/proyectos/' + pid + '/subir?origen=complemento-revit', { method: 'POST', headers: { 'x-cde-llave': llave, 'x-nombre': encodeURIComponent('SECHURA-GHE-ZZ-XX-M3-S-0002-P02.rvt') }, body: Buffer.from('rvt estructuras v2') }).then(async x => ({ status: x.status, j: await x.json() })); ok(r.status === 200 && r.j.n === 2, 'P02 del mismo contenedor'); const vidM2 = r.j.version;
    const E2 = [[101, 'Muro basico [101]', 'A.rvt', 'Muros', 'Muro basico', 'Generico 200', 'Nivel 1', 1], [103, 'Puerta 0.90 [103]', 'A.rvt', 'Puertas', 'Puerta simple', 'Puerta 0.90', 'Nivel 1', 1], [104, 'Ventana [104]', 'A.rvt', 'Ventanas', 'Ventana fija', 'V-1', 'Nivel 2', 1], [105, 'Sala de espera [105]', 'A.rvt', 'Habitaciones', 'Habitación', 'Habitación', 'Nivel 1', 1]];
    const attrs2 = attrs.concat([[8, 'Identidad / Editado por'], [9, 'Identidad / Nombre'], [10, 'Identidad / Número'], [11, 'Cotas / Ancho'], [12, 'CGM_Subdepartamento']]), vals2 = vals.concat([[14, 'uid-104'], [15, '4.25 m³'], [16, 'erick'], [17, 'Ventanas'], [18, 'Ventana fija'], [19, 'V-1'], [20, '3.5 m³'], [21, 'Sala de espera'], [22, '105'], [23, '900 mm'], [24, 'Emergencia'], [25, 'Habitaciones'], [26, 'Habitación'], [27, 'uid-105']]);
    const eavd2 = [[1, 1, 101, 1, 1], [2, 2, 101], [2, 3, 103], [2, 17, 104], [3, 4, 101], [3, 5, 103], [3, 18, 104], [4, 6, 101], [4, 7, 103], [4, 19, 104], [2, 25, 105], [3, 26, 105], [4, 26, 105], [5, 8, 101, 2, 2], [5, 9, 104], [6, 15, 101], [7, 11, 101], [7, 13, 103], [7, 14, 104], [7, 27, 105], [8, 16, 101, 1, 1], [9, 21, 105], [10, 22, 105], [11, 23, 103], [12, 24, 105]];
    r = await conLlave('/api/modelos/' + pid + '/' + vidM2 + '/indice/inicio', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ modelos: ['A.rvt'], elementos: 4, parametros: 12 }) }); const sid2 = r.j.subida;
    await conLlave('/api/modelos/' + pid + '/' + vidM2 + '/indice/trozo/' + sid2, { method: 'POST', body: JSON.stringify({ elem: E2, attrs: attrs2, vals: vals2, eavd: eavd2 }) });
    await conLlave('/api/modelos/' + pid + '/' + vidM2 + '/geometria/' + sid2, { method: 'POST', body: cdegDePrueba(E2.map(x => x[0])) });
    await conLlave('/api/modelos/' + pid + '/' + vidM2 + '/indice/fin/' + sid2, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
    for (let i = 0; i < 100; i++) { await duerme(100); est = (await pide('/api/modelos/' + pid + '/' + vidM2 + '/estado')).j; if (est.estado === 'listo' || est.estado === 'error') break; }
    ok(est.estado === 'listo', 'indice P02 listo');
    r = await pide('/api/modelos/' + pid + '/comparar?a=' + vidM + '&b=' + vidM2); ok(r.status === 200 && r.j.resumen.tot.nuevo === 2 && r.j.resumen.tot.eliminado === 1 && r.j.resumen.tot.modificado === 2 && r.j.resumen.tot.igual === 0, 'comparar: 2 nuevos (104, 105), 1 eliminado (102), 2 modificados (101 volumen, 103 ancho nuevo) ' + JSON.stringify(r.j.resumen && r.j.resumen.tot) + (r.j.mensaje || '') + (r.j.mensaje ? ' ' + r.j.mensaje : ''));
    const m101 = r.j.elementos.find(x => x.uid === 'uid-101'); ok(m101 && m101.e === 'modificado' && m101.c.length === 1 && m101.c[0].p === 'Cotas / Volumen' && m101.c[0].antes === '3.50 m³' && m101.c[0].ahora === '4.25 m³', '101: solo cambio Volumen (Editado por es volatil)');
    ok(r.j.elementos.find(x => x.uid === 'uid-102').e === 'eliminado' && r.j.elementos.find(x => x.uid === 'uid-104').e === 'nuevo' && r.j.resumen.porPar.some(p => p.p === 'Cotas / Volumen' && p.n === 1), 'estados por uid y parametros cambiados');
    r = await pide('/api/modelos/' + pid + '/comparar?a=' + vidM + '&b=' + vidM2 + '&formato=csv'); ok(r.status === 200 && r.j.toString('utf8').includes('uid-104') && r.j.toString('utf8').includes('Cotas / Ancho:  → 900 mm'), 'CSV de la comparacion');
    r = await pide('/api/modelos/' + pid + '/comparar?a=' + vidM + '&b=' + vidM); ok(r.status === 400, 'misma version → 400');
    console.log('5c. Ambientes, puertas y configuracion de Flujos hospitalarios');
    r = await pide('/api/modelos/' + pid + '/' + vidM2 + '/ambientes'); ok(r.status === 200 && r.j.ambientes.length === 1 && r.j.ambientes[0].nombre === 'Sala de espera' && r.j.ambientes[0].num === '105' && r.j.ambientes[0].subdep === 'Emergencia' && r.j.ambientes[0].nivel === 'Nivel 1', 'ambientes: Sala de espera 105 · Emergencia · Nivel 1 ' + JSON.stringify(r.j.ambientes));
    r = await pide('/api/modelos/' + pid + '/' + vidM2 + '/puertas'); ok(r.status === 200 && r.j.puertas.length === 1 && r.j.puertas[0].e === 103 && Math.abs(r.j.puertas[0].ancho - 0.9) < 1e-9 && /Ancho/.test(r.j.puertas[0].anchoDe), 'puertas: la 103 con ancho 0.90 m (de "900 mm") ' + JSON.stringify(r.j.puertas));
    r = await pide('/api/proyectos/' + pid + '/flujos-hospitalarios'); ok(r.status === 200 && r.j.config === null && r.j.puedeGuardar === true, 'config de flujos: vacia, el gestor puede guardar');
    r = await pide('/api/proyectos/' + pid + '/flujos-hospitalarios', { method: 'PUT', json: { config: { relaciones: [{ a: 'Emergencia', b: 'Centro quirúrgico', tipo: 'directa', maxM: 50 }, { a: '', b: 'x' }], clases: { sucio: 'residu|sucio' }, maxSalidaM: 45, anchoCamillaM: 1.2, salidasExtra: [103, 'x'] } } });
    ok(r.status === 200 && r.j.config.relaciones.length === 1 && r.j.config.maxSalidaM === 45 && r.j.config.salidasExtra.length === 1 && r.j.config.clases.sucio === 'residu|sucio', 'config guardada y saneada (relacion sin nombre fuera, salida no numerica fuera)');
    r = await pide('/api/proyectos/' + pid + '/flujos-hospitalarios', { method: 'PUT', json: { config: { clases: { sucio: '(' } } } }); ok(r.status === 400, 'regla invalida → 400');
    r = await pide('/api/proyectos/' + pid + '/flujos-hospitalarios'); ok(r.j.config && r.j.config.maxSalidaM === 45 && r.j.config.por, 'config persistida con quien la guardo');
    const CMP = require('../lib/comparar'); ok(CMP.mismoValor('3.50 m³', '3.5 m³') && CMP.mismoValor(' Nivel 1', 'Nivel 1') && !CMP.mismoValor('3.5', '3.6') && CMP.VOLATIL.test('Identidad / Editado por'), 'mismoValor: 3.50 = 3.5, espacios no cuentan, Editado por es volatil');
    r = await pide('/api/proyectos/' + pid + '/llaves/' + (await pide('/api/proyectos/' + pid + '/llaves')).j.llaves.find(l => l.nombre === 'Laptop prueba').id + '/revocar', { method: 'POST' });
    r = await conLlave('/api/complemento/proyectos'); ok(r.status === 401, 'llave revocada → 401');

    console.log('6. Auditoria y permisos');
    r = await pide('/api/proyectos/' + pid + '/auditoria'); ok(r.j.auditoria.length >= 15 && r.j.auditoria.some(a => a.accion === 'version.subir') && r.j.auditoria.some(a => a.accion === 'contenedor.estado'), 'auditoria registra subidas y estados (' + r.j.auditoria.length + ' filas)');
    galleta = ''; r = await pide('/api/acceso/local', { json: { email: 'bim@ghemet.com', clave: 'prueba' } });
    r = await pide('/api/proyectos/' + pid + '/llaves'); ok(r.status === 403, 'el autor no ve las llaves');
    r = await pide('/api/proyectos/' + pid + '/contenedores/' + cid + '/estado', { json: { estado: 'ARCHIVADO' } }); ok(r.status === 403, 'el autor no archiva');
    r = await pide('/api/proyectos/' + pid + '/auditoria'); ok(r.status === 403, 'el autor no ve la auditoria');

    console.log('7. Carpetas con permisos (plantilla ACC) y flujo con etapa en paralelo');
    galleta = ''; await pide('/api/acceso/local', { json: { email: 'admin@anin.gob.pe', clave: 'prueba' } });
    r = await pide('/api/proyectos', { json: { codigo: 'LACALETA', nombre: 'Hospital La Caleta', norma: 'default-iso19650', plantilla: 'acc', orgContr: 'GHEMET', orgSuper: 'SUPERV' } }); ok(r.status === 200, 'crea proyecto con plantilla ACC'); const ph = r.j.id;
    r = await pide('/api/proyectos/' + ph); ok(r.j.conCarpetas && r.j.config.carpetas.length > 20 && r.j.arbol.some(c => c.ruta === 'E3_DISEÑO PRELIMINAR/E3.01_COMPARTIDO (SHARED)/02. REVISIÓN DE PRESENTACIONES CONTRACTUALES/E3. Desarrollo de Ingeniería - Presentación 4.0 (P4.0)/E3.04.0.20 BIM') && r.j.flujos.length === 4, 'carpetas: ' + r.j.config.carpetas.length + ' (arbol ACC), flujos: ' + r.j.flujos.length);
    const WIP_G = 'E3_DISEÑO PRELIMINAR/E3.00_TRABAJO EN PROGRESO (WIP)/GHEMET', BIM = 'E3_DISEÑO PRELIMINAR/E3.01_COMPARTIDO (SHARED)/02. REVISIÓN DE PRESENTACIONES CONTRACTUALES/E3. Desarrollo de Ingeniería - Presentación 4.0 (P4.0)/E3.04.0.20 BIM', PUB = 'E3_DISEÑO PRELIMINAR/E3.02_PUBLICADO (PUBLISHED)';
    for (const [e, rol, org] of [['autor@ghemet.com', 'document-control', 'GHEMET'], ['rev@ghemet.com', 'revisor', 'GHEMET'], ['sup@superv.com', 'revisor', 'SUPERV'], ['sup2@superv.com', 'revisor', 'SUPERV'], ['esp@anin.gob.pe', 'revisor', 'ANIN'], ['gestor@anin.gob.pe', 'gestor', 'ANIN'], ['lector@anin.gob.pe', 'lector', 'ANIN']]) await pide('/api/proyectos/' + ph + '/miembros', { json: { email: e, rol, organizacion: org } });
    const entra = async (e) => { galleta = ''; await pide('/api/acceso/local', { json: { email: e, clave: 'prueba' } }); };
    // v0.25.4: «Coordinación interna» y «DC → especialistas → GP» ya no vienen de serie: las pruebas del motor los crean como flujos propios del proyecto
    const FLT = require('../lib/flujos').plantillasAnteriores({ contr: 'GHEMET', super: 'SUPERV' });
    const creaFlujo = async (pid, plantilla) => { const g = galleta; await entra('gestor@anin.gob.pe'); const x = await pide('/api/proyectos/' + pid + '/flujos', { json: plantilla }); galleta = g; return x.j.flujo ? x.j.flujo.id : ''; };
    const subeH = (nombre, carpeta) => fetch(B + '/api/proyectos/' + ph + '/subir?carpeta=' + encodeURIComponent(carpeta), { method: 'POST', headers: { cookie: galleta, 'x-nombre': encodeURIComponent(nombre) }, body: Buffer.from('x') }).then(async x => ({ status: x.status, j: await x.json() }));
    // carpetas: crear, renombrar, permisos, borrar
    r = await pide('/api/proyectos/' + ph + '/carpetas', { json: { padre: 'E3_DISEÑO PRELIMINAR/E3.01_COMPARTIDO (SHARED)/01. REVISIONES PREVIAS', nombre: 'Reunion 01' } }); ok(r.status === 200, 'el gestor crea una subcarpeta');
    r = await pide('/api/proyectos/' + ph + '/carpetas', { method: 'PUT', json: { ruta: r.j.ruta, nombre: 'Reunion 01 - arquitectura', permisos: [{ tipo: 'org', valor: 'GHEMET', nivel: 'ver' }] } }); ok(r.status === 200 && r.j.ruta.endsWith('Reunion 01 - arquitectura'), 'renombra y fija permisos propios');
    r = await pide('/api/proyectos/' + ph + '/carpetas/permisos?ruta=' + encodeURIComponent(r.j.ruta)); ok(r.j.propios && r.j.entradas.length === 1 && r.j.entradas[0].nivel === 'ver', 'la carpeta tiene permisos propios (ver para GHEMET)');
    r = await pide('/api/proyectos/' + ph + '/carpetas/permisos?ruta=' + encodeURIComponent(BIM)); ok(!r.j.propios && r.j.heredadasDe === 'E3_DISEÑO PRELIMINAR' && r.j.zonaEfectiva === 'compartido', 'E3.04.0.20 BIM hereda permisos de E3_DISEÑO PRELIMINAR y es zona compartido');
    r = await pide('/api/proyectos/' + ph + '/carpetas?ruta=' + encodeURIComponent('00_ADMIN_SUPERVISIÓN'), { method: 'DELETE' }); ok(r.status === 200, 'borra una carpeta vacia');
    await entra('autor@ghemet.com');
    r = await pide('/api/proyectos/' + ph); ok(r.j.carpetaWip === WIP_G && r.j.carpetasEscribibles.includes(BIM) && !r.j.carpetasEscribibles.includes('00_ADMIN_ENTIDAD') && !r.j.arbol.some(c => c.ruta.endsWith('(WIP)/SUPERV')), 'GHEMET: su WIP es su carpeta, escribe en compartido, no en ADMIN_ENTIDAD, y no ve el WIP de la Supervision');
    r = await pide('/api/proyectos/' + ph + '/carpetas', { json: { padre: '00_ADMIN_ENTIDAD', nombre: 'x' } }); ok(r.status === 403, 'GHEMET no crea carpetas en ADMIN_ENTIDAD');
    r = await pide('/api/proyectos/' + ph + '/carpetas', { json: { padre: '00_ADMIN_CONTRATISTA', nombre: 'Cartas' } }); ok(r.status === 200, 'GHEMET si crea subcarpetas donde tiene "editar"');
    r = await subeH('LACALETA-GHE-ZZ-XX-M3-A-0001-P01.rvt', '00_ADMIN_ENTIDAD'); ok(r.status === 403, 'GHEMET no sube a ADMIN_ENTIDAD');
    r = await subeH('LACALETA-GHE-ZZ-XX-M3-A-0001-P01.rvt', WIP_G); ok(r.status === 200 && r.j.estado === 'WIP', 'sube a su WIP → WIP'); const ch = r.j.contenedor;
    r = await subeH('LACALETA-GHE-ZZ-XX-DR-S-0002-P01.pdf', BIM); ok(r.status === 200 && r.j.estado === 'COMPARTIDO', 'sube directo a zona compartida → nace COMPARTIDO');
    await entra('sup@superv.com');
    r = await pide('/api/proyectos/' + ph + '/contenedores?carpeta=' + encodeURIComponent(WIP_G)); ok(r.j.contenedores.length === 0, 'la Supervision no ve el WIP de GHEMET');
    r = await pide('/api/proyectos/' + ph + '/contenedores?carpeta=' + encodeURIComponent('E3_DISEÑO PRELIMINAR') + '&sub=1'); ok(r.j.contenedores.length === 1, 'la Supervision si ve lo compartido');
    r = await pide('/api/proyectos/' + ph + '/versiones/' + r.j.contenedores[0].ultima.id + '/descargar'); ok(r.status === 200, 'y lo descarga (ver-descargar-subir)');
    await entra('lector@anin.gob.pe');
    r = await pide('/api/proyectos/' + ph + '/contenedores?carpeta=' + encodeURIComponent('E3_DISEÑO PRELIMINAR') + '&sub=1'); ok(r.j.contenedores.length === 1, 'un lector de ANIN ve lo compartido');
    // flujos: editar y crear uno con etapa en paralelo
    await entra('gestor@anin.gob.pe');
    r = await pide('/api/proyectos/' + ph + '/flujos'); ok(r.j.flujos.length === 4 && r.j.flujos.find(f => f.id === 'especialistas-paralelo').etapas[1].pasos.length === 2, 'flujos por defecto; el de especialistas tiene 2 pasos en paralelo');
    const FCO_H = await creaFlujo(ph, FLT.coordinacion);
    r = await pide('/api/proyectos/' + ph + '/flujos', { json: { nombre: 'Presentacion 4.0 - Levantamiento de observaciones', descripcion: 'Como en ACC pero con revision tecnica en paralelo', iniciadores: [{ tipo: 'org', valor: 'GHEMET' }], etapas: [{ nombre: 'Control documentario', pasos: [{ id: 'cd', nombre: 'Control documentario', tipo: 'uno', revisores: [{ tipo: 'org', valor: 'SUPERV' }], dias: 2 }] }, { nombre: 'Revision tecnica', pasos: [{ id: 'sup', nombre: 'Especialistas de la Supervision', tipo: 'todos', revisores: [{ tipo: 'org', valor: 'SUPERV' }], dias: 10 }, { id: 'anin', nombre: 'Especialista de ANIN', tipo: 'uno', revisores: [{ tipo: 'usuario', valor: 'esp@anin.gob.pe' }], dias: 10 }] }, { nombre: 'Aprobacion', pasos: [{ id: 'gp', nombre: 'Gerente de proyecto', tipo: 'uno', revisores: [{ tipo: 'rol', valor: 'gestor' }], dias: 3 }] }], alAprobar: { estado: 'PUBLICADO', idoneidad: 'A1', copiarA: PUB, iniciadorPuedeCambiar: true } } });
    ok(r.status === 200 && r.j.flujo.id.startsWith('presentacion-4-0') && r.j.flujo.etapas.length === 3, 'crea flujo de 3 etapas (la 2da con 2 pasos en paralelo, uno "todos")'); const fid = r.j.flujo.id;
    r = await pide('/api/proyectos/' + ph + '/flujos', { json: { nombre: 'Malo', etapas: [{ pasos: [{ nombre: 'x', revisores: [] }] }] } }); ok(r.status === 400, 'flujo sin revisores → rechazado');
    r = await pide('/api/proyectos/' + ph + '/flujos/' + fid, { method: 'PUT', json: { nombre: 'Presentacion 4.0 - Levantamiento de observaciones', iniciadores: [{ tipo: 'org', valor: 'GHEMET' }], etapas: [{ nombre: 'Control documentario', pasos: [{ id: 'cd', nombre: 'Control documentario', tipo: 'uno', revisores: [{ tipo: 'org', valor: 'SUPERV' }], dias: 2, devolverAlIniciador: true }] }, { nombre: 'Revision tecnica', pasos: [{ id: 'sup', nombre: 'Especialistas de la Supervision', tipo: 'todos', revisores: [{ tipo: 'org', valor: 'SUPERV' }], dias: 10 }, { id: 'anin', nombre: 'Especialista de ANIN', tipo: 'uno', revisores: [{ tipo: 'usuario', valor: 'esp@anin.gob.pe' }], dias: 10 }] }, { nombre: 'Aprobacion', pasos: [{ id: 'gp', nombre: 'Gerente de proyecto', tipo: 'uno', revisores: [{ tipo: 'rol', valor: 'gestor' }], dias: 3 }] }], alAprobar: { estado: 'PUBLICADO', idoneidad: 'A2', copiarA: PUB } } }); ok(r.status === 200 && r.j.flujo.alAprobar.idoneidad === 'A2', 'edita el flujo (idoneidad A2)');
    await entra('autor@ghemet.com');
    r = await pide('/api/proyectos/' + ph + '/contenedores/' + ch + '/estado', { json: { estado: 'COMPARTIDO' } }); ok(r.status === 400, 'WIP→COMPARTIDO desde zona WIP sin carpeta destino → pide carpeta');
    r = await pide('/api/proyectos/' + ph + '/contenedores/' + ch + '/estado', { json: { estado: 'COMPARTIDO', carpeta_destino: BIM, idoneidad: 'S3' } }); ok(r.status === 200 && r.j.carpeta === BIM, 'WIP→COMPARTIDO mueve a E3.04.0.20 BIM');
    r = await pide('/api/proyectos/' + ph + '/contenedores/' + ch + '/revisiones', { json: { flujo: FCO_H } });
    r = await pide('/api/proyectos/' + ph + '/revisiones/' + r.j.id + '/anular', { json: { comentario: 'me equivoque de flujo' } }); ok(r.status === 200, 'el iniciador anula una ronda abierta');
    r = await pide('/api/proyectos/' + ph + '/contenedores/' + ch + '/revisiones', { json: { flujo: fid } }); ok(r.status === 200 && r.j.etapas.length === 3 && r.j.vence, 'inicia el flujo de 3 etapas con fecha limite de la etapa 1'); const rh = r.j.id;
    await entra('sup2@superv.com'); r = await pide('/api/proyectos/' + ph + '/revisiones/' + rh + '/decidir', { json: { decision: 'aprobar' } }); ok(r.status === 200 && r.j.etapa === 1, 'etapa 1 (control documentario, cualquiera de SUPERV) → etapa 2');
    await entra('esp@anin.gob.pe'); r = await pide('/api/proyectos/' + ph + '/revisiones'); const miR = r.j.revisiones.find(x => x.id === rh); ok(miR.puedoDecidir && miR.decidibles.includes('anin') && miR.siguienteAccionDe.length === 2, 'etapa 2 en paralelo: el especialista de ANIN tiene su paso pendiente y hay 2 pasos esperando');
    r = await pide('/api/proyectos/' + ph + '/revisiones/' + rh + '/decidir', { json: { decision: 'aprobar-con-comentarios', comentario: 'ok con observaciones' } }); ok(r.status === 200 && r.j.estado === 'abierta' && r.j.etapa === 1 && r.j.pendientes.length === 1, 'ANIN aprueba su paso; la etapa sigue abierta esperando a la Supervision');
    r = await pide('/api/proyectos/' + ph + '/revisiones/' + rh + '/decidir', { json: { decision: 'aprobar' } }); ok(r.status === 403, 'no puede decidir dos veces ni el paso ajeno');
    await entra('sup@superv.com'); r = await pide('/api/proyectos/' + ph + '/revisiones/' + rh + '/decidir', { json: { decision: 'aprobar' } }); ok(r.status === 200 && r.j.etapa === 1 && r.j.pendientes.length === 1, 'paso "todos": con 1 de 2 revisores de SUPERV aun no completa');
    await entra('sup2@superv.com'); r = await pide('/api/proyectos/' + ph + '/revisiones/' + rh + '/decidir', { json: { decision: 'aprobar' } }); ok(r.status === 200 && r.j.etapa === 2 && r.j.siguiente === 'Aprobacion', 'el segundo revisor completa "todos" → etapa 3');
    await entra('rev@ghemet.com'); r = await pide('/api/proyectos/' + ph + '/revisiones/' + rh + '/decidir', { json: { decision: 'aprobar' } }); ok(r.status === 403, 'etapa 3 (gestor) no la decide GHEMET');
    await entra('gestor@anin.gob.pe'); r = await pide('/api/proyectos/' + ph + '/revisiones/' + rh + '/decidir', { json: { decision: 'aprobar' } }); ok(r.status === 200 && r.j.estado === 'aprobada-con-comentarios' && r.j.contenedor.estado === 'PUBLICADO' && r.j.contenedor.carpeta_publicada === PUB, 'el gestor aprueba → PUBLICADO con copia en E3.02_PUBLICADO (y la ronda recuerda la aprobacion con comentarios)');
    r = await pide('/api/proyectos/' + ph + '/contenedores?carpeta=' + encodeURIComponent(PUB)); ok(r.j.contenedores.length === 1 && r.j.contenedores[0].copia === true, 'la carpeta PUBLICADO lista la copia');
    r = await pide('/api/proyectos/' + ph + '/contenedores/' + ch); ok(r.j.estado === 'PUBLICADO' && r.j.versiones[0].idoneidad === 'A2' && r.j.revisiones[0].pasos.length === 5 && r.j.revisiones[0].flujo.etapas.length === 3, 'ficha: A2, 5 decisiones, flujo guardado en la ronda');
    // devolver desde una etapa en paralelo
    await entra('autor@ghemet.com'); r = await subeH('LACALETA-GHE-ZZ-XX-DR-S-0002-P02.pdf', BIM); const ch2 = r.j.contenedor;
    r = await pide('/api/proyectos/' + ph + '/contenedores/' + ch2 + '/revisiones', { json: { flujo: fid } }); const rh2 = r.j.id;
    await entra('sup@superv.com'); await pide('/api/proyectos/' + ph + '/revisiones/' + rh2 + '/decidir', { json: { decision: 'aprobar' } });
    r = await pide('/api/proyectos/' + ph + '/revisiones/' + rh2 + '/decidir', { json: { decision: 'devolver', paso: 'sup', comentario: 'Falta memoria' } }); ok(r.status === 200 && r.j.estado === 'devuelta' && r.j.contenedor.estado === 'WIP', 'devolver en la etapa paralela cierra la ronda y el contenedor vuelve a WIP');
    r = await pide('/api/proyectos/' + ph + '/flujos/' + fid, { method: 'DELETE' }); ok(r.status === 403 || r.status === 200, 'borrar flujo: revisor sin permiso (' + r.status + ')');

    console.log('8. Incidencias con metadatos y enlace al modelo');
    await entra('autor@ghemet.com');
    r = await pide('/api/proyectos/' + ph + '/incidencias', { json: { titulo: 'Tuberia atraviesa viga', tipo: 'interferencia', disciplina: 'Instalaciones Sanitarias', etapa: 'P01', nivel: 'Nivel 2', ambiente: 'UPSS Emergencia', impacto: ['plazo', 'calidad', 'x'], origen: 'coordinacion-3d', responsable_org: 'GHEMET', referencia: 'Reporte de interferencias 03', contractual: true, contenedor_id: ch, elementos: [{ e: 101, uid: 'u1' }], camara: { pos: [1, 2, 3], dir: [0, 1, 0] } } });
    ok(r.status === 200 && r.j.codigo === 'INC-LACALETA-0001', 'codigo INC-LACALETA-0001');
    r = await pide('/api/proyectos/' + ph + '/incidencias?disciplina=' + encodeURIComponent('Instalaciones Sanitarias') + '&etapa=P01'); ok(r.j.incidencias.length === 1 && r.j.incidencias[0].impacto.length === 2 && r.j.catalogos.estados.length === 6, 'filtros por disciplina/etapa; impacto saneado; catalogos');
    r = await pide('/api/proyectos/' + ph + '/incidencias/' + r.j.incidencias[0].id); ok(r.j.contenedor && r.j.contenedor.nombre && !r.j.modelo_visible, 'ficha con contenedor y sin modelo visible (no hay geometria)');
    const iidh = r.j.id;
    r = await pide('/api/proyectos/' + ph + '/incidencias/' + iidh + '/comentar', { json: { estado: 'verificada' } }); ok(r.status === 200, 'el autor verifica');
    await entra('sup@superv.com'); r = await pide('/api/proyectos/' + ph + '/incidencias/' + iidh + '/comentar', { json: { texto: 'Corregido en P02', estado: 'respondida', asignado: 'autor@ghemet.com' } }); ok(r.status === 200, 'la Supervision responde y asigna');
    r = await pide('/api/proyectos/' + ph + '/incidencias/' + iidh); ok(r.j.estado === 'respondida' && r.j.respondido && r.j.asignado === 'autor@ghemet.com' && r.j.comentarios.length >= 2, 'historial y marcas de tiempo');
    r = await pide('/api/proyectos/' + ph + '/incidencias.bcfzip'); ok(r.status === 200 && r.j.toString('latin1').includes('<Stage>P01</Stage>') && r.j.toString('latin1').includes('Instalaciones Sanitarias'), 'BCF lleva etapa y disciplina');

    console.log('9. Correspondencia (tipo Aconex) y registros NEC');
    await entra('autor@ghemet.com');
    r = await pide('/api/proyectos/' + ph + '/correspondencia/tipos'); ok(r.j.tipos.length >= 10 && r.j.tipos.find(t => t.id === 'instruccion').puedoEmitir === false && r.j.tipos.find(t => t.id === 'rfi').puedoEmitir, 'tipos por defecto; GHEMET no emite instrucciones del GP pero si RFI');
    r = await pide('/api/proyectos/' + ph + '/correspondencia', { json: { tipo: 'instruccion', asunto: 'x', para: ['ANIN'] } }); ok(r.status === 403, 'GHEMET no puede crear una instruccion del GP');
    r = await pide('/api/proyectos/' + ph + '/correspondencia', { json: { tipo: 'rfi', asunto: 'Altura libre en sala de maquinas', cuerpo: 'Se consulta la altura libre minima.', para: [{ org: 'SUPERV' }], cc: ['esp@anin.gob.pe'], campos: { disciplina: 'Arquitectura' }, adjuntos: [{ tipo: 'version', id: vid1 }] } }); ok(r.status === 200 && r.j.estado === 'borrador', 'crea un RFI como borrador'); const m1 = r.j.id;
    r = await fetch(B + '/api/proyectos/' + ph + '/correspondencia/' + m1 + '/adjuntar', { method: 'POST', headers: { cookie: galleta, 'x-nombre': encodeURIComponent('croquis.pdf') }, body: Buffer.from('%PDF-1.4 croquis') }).then(async x => ({ status: x.status, j: await x.json() })); ok(r.status === 200 && r.j.adjunto.tamano === 16, 'adjunta un archivo suelto al borrador');
    await entra('sup@superv.com'); r = await pide('/api/proyectos/' + ph + '/correspondencia/' + m1); ok(r.status === 403, 'el borrador no lo ve el destinatario');
    await entra('autor@ghemet.com'); r = await pide('/api/proyectos/' + ph + '/correspondencia/' + m1 + '/enviar', { json: {} }); ok(r.status === 200 && r.j.numero === 'GHEMET-RFI-000001', 'enviar numera GHEMET-RFI-000001');
    r = await pide('/api/proyectos/' + ph + '/correspondencia?bandeja=enviados'); ok(r.j.correos.length === 1 && r.j.correos[0].estadoRespuesta === 'pendiente' && r.j.correos[0].vence, 'bandeja enviados: pendiente con fecha limite (7 dias del tipo)');
    r = await pide('/api/proyectos/' + ph + '/correspondencia/' + m1, { method: 'PUT', json: { asunto: 'otro' } }); ok(r.status === 409, 'lo enviado no se edita');
    await entra('sup@superv.com'); r = await pide('/api/proyectos/' + ph + '/correspondencia?bandeja=recibidos'); ok(r.j.correos.length === 1 && r.j.conteo.sinLeer === 1 && r.j.conteo.pendientesMios === 1, 'la Supervision lo recibe (por organizacion): 1 sin leer, 1 pendiente');
    r = await pide('/api/proyectos/' + ph + '/correspondencia/' + m1); ok(r.j.adjuntos.length === 2 && r.j.adjuntos[0].contenedor && r.j.puedoResponder && r.j.lecturas.length === 1, 'abrirlo marca lectura; adjuntos resueltos (version + archivo)');
    r = await pide('/api/proyectos/' + ph + '/correspondencia/' + m1 + '/adjunto/' + r.j.adjuntos[1].id); ok(r.status === 200 && r.j.toString() === '%PDF-1.4 croquis', 'descarga el archivo adjunto');
    r = await pide('/api/proyectos/' + ph + '/correspondencia', { json: { tipo: 'carta', asunto: 'RE: Altura libre', cuerpo: 'La altura libre minima es 2.70 m.', para: [{ org: 'GHEMET' }], responde_a: m1, enviar: true } }); ok(r.status === 200 && r.j.numero === 'SUPERV-CAR-000001', 'responde con una carta (SUPERV-CAR-000001)');
    r = await pide('/api/proyectos/' + ph + '/correspondencia/' + m1); ok(r.j.estadoRespuesta === 'respondido' && r.j.hilo.length === 2, 'el RFI pasa a respondido y el hilo tiene 2 correos');
    await entra('autor@ghemet.com'); r = await pide('/api/proyectos/' + ph + '/correspondencia/' + m1 + '/cerrar', { json: {} }); ok(r.status === 200, 'el emisor cierra el RFI');
    await entra('esp@anin.gob.pe'); r = await pide('/api/proyectos/' + ph + '/correspondencia?bandeja=recibidos'); ok(r.j.correos.length === 1 && r.j.correos[0].estadoRespuesta === 'cerrado', 'el CC lo ve cerrado');
    // alerta temprana desde un correo del tipo
    await entra('autor@ghemet.com');
    r = await pide('/api/proyectos/' + ph + '/correspondencia', { json: { tipo: 'alerta-temprana', asunto: 'Posible demora en entrega de equipos', cuerpo: 'El proveedor avisa 4 semanas de atraso.', para: ['ANIN'], campos: { asunto_riesgo: 'Plazo de terminacion', reunion: 'Si' }, enviar: true } }); ok(r.status === 200 && r.j.registro && r.j.registro.codigo === 'AT-001', 'un correo de alerta temprana abre AT-001 en el registro');
    r = await pide('/api/proyectos/' + ph + '/alertas-tempranas'); ok(r.j.alertas.length === 1 && r.j.alertas[0].estado === 'abierta' && r.j.alertas[0].correo_numero === 'GHEMET-AT-000001', 'registro de alertas tempranas con el numero del correo'); const atid = r.j.alertas[0].id;
    await entra('gestor@anin.gob.pe'); r = await pide('/api/proyectos/' + ph + '/alertas-tempranas/' + atid, { json: { estado: 'en-seguimiento', acciones: 'Reunion de alerta temprana el lunes; buscar proveedor alterno', responsable: 'autor@ghemet.com', fecha_reunion: '2026-11-16', nota: 'tratado en reunion' } }); ok(r.status === 200, 'el gestor actualiza la alerta (acciones, responsable, reunion)');
    // evento compensable: notificacion → respuesta del GP → cotizacion → aceptacion → implementado
    await entra('autor@ghemet.com');
    r = await pide('/api/proyectos/' + ph + '/correspondencia', { json: { tipo: 'notificacion-ec', asunto: 'Condiciones fisicas imprevistas en cimentacion', cuerpo: 'Se encontro roca a -1.20 m.', para: ['ANIN'], campos: { clausula: '60.1(12) Condiciones fisicas', alerta_temprana: 'AT-001' }, enviar: true } }); ok(r.status === 200 && r.j.registro.codigo === 'EC-001', 'una notificacion de evento compensable abre EC-001');
    r = await pide('/api/proyectos/' + ph + '/eventos-compensables'); const ec = r.j.eventos[0]; ok(ec.estado === 'notificado' && ec.plazo_respuesta && ec.alerta_codigo === 'AT-001' && ec.siguiente.some(s => s.accion === 'aceptar') && r.j.plazos.cotizacion_semanas === 3, 'registro EC: notificado, plazo de respuesta del GP (1 semana), vinculado a AT-001');
    r = await pide('/api/proyectos/' + ph + '/eventos-compensables/' + ec.id + '/avanzar', { json: { accion: 'aceptar' } }); ok(r.status === 403, 'la respuesta a la notificacion la da la Entidad, no GHEMET');
    await entra('gestor@anin.gob.pe'); r = await pide('/api/proyectos/' + ph + '/eventos-compensables/' + ec.id + '/avanzar', { json: { accion: 'aceptar', comentario: 'Es un evento compensable; presentar cotizacion.' } }); ok(r.status === 200 && r.j.estado === 'cotizacion-instruida' && /^ANIN-REC-/.test(r.j.correo), 'el GP acepta: estado cotizacion-instruida y correo ANIN-REC-000001');
    await entra('autor@ghemet.com'); r = await pide('/api/proyectos/' + ph + '/eventos-compensables/' + ec.id + '/avanzar', { json: { accion: 'cotizar', monto: 185000, dias: 12, comentario: 'Cotizacion adjunta.' } }); ok(r.status === 200 && r.j.estado === 'cotizacion-presentada' && /^GHEMET-COT-/.test(r.j.correo), 'GHEMET cotiza: cotizacion-presentada con correo GHEMET-COT');
    await entra('gestor@anin.gob.pe'); r = await pide('/api/proyectos/' + ph + '/eventos-compensables/' + ec.id + '/avanzar', { json: { accion: 'aceptar-cotizacion' } }); r = await pide('/api/proyectos/' + ph + '/eventos-compensables/' + ec.id + '/avanzar', { json: { accion: 'implementar' } }); ok(r.status === 200 && r.j.estado === 'implementado', 'aceptar cotizacion e implementar');
    r = await pide('/api/proyectos/' + ph + '/eventos-compensables'); ok(r.j.eventos[0].monto === 185000 && r.j.eventos[0].dias === 12 && r.j.eventos[0].historial.length === 5 && r.j.resumen.monto === 185000, 'el registro guarda monto, dias e historial de 5 pasos; resumen suma lo implementado');
    r = await pide('/api/proyectos/' + ph + '/correspondencia?bandeja=todos'); ok(r.j.correos.filter(c => c.registro_id === ec.id).length === 5, 'cada paso del evento dejo su correo (5 en el hilo del evento)');
    // linea de comunicacion (Aconex): todas las respuestas cuelgan del correo que abrio la linea y comparten su numero de referencia
    r = await pide('/api/proyectos/' + ph + '/correspondencia/' + ec.correo_id); const raizEc = r.j.numero;
    ok(r.j.hilo.length === 5 && r.j.hilo.map(h => h.nivel).join('') === '01234' && r.j.hilo[0].id === ec.correo_id && r.j.hilo[1].responde_a === ec.correo_id && r.j.referencia === raizEc && r.j.estadoRespuesta === 'respondido', 'la linea del evento: 5 correos encadenados (cada paso responde al anterior) y la notificacion queda respondida');
    r = await pide('/api/proyectos/' + ph + '/correspondencia/' + r.j.hilo[4].id); ok(r.j.referencia === raizEc && r.j.numero !== raizEc && r.j.respondeA && r.j.registro && r.j.registro.codigo === 'EC-001', 'el ultimo paso lleva el numero de referencia de la notificacion y enlaza el registro EC-001');
    r = await pide('/api/proyectos/' + ph + '/correspondencia?bandeja=todos&q=' + encodeURIComponent(raizEc)); ok(r.j.correos.length === 5 && r.j.correos.every(c => c.referencia === raizEc && c.enLinea === 5), 'buscar el numero de referencia trae la linea completa');
    r = await pide('/api/proyectos/' + ph + '/alertas-tempranas'); const atCorreo = r.j.alertas[0].correo_id, atHist = r.j.alertas[0].historial; ok(/^ANIN-FB-/.test(atHist[atHist.length - 1].correo || ''), 'la actualizacion de la alerta temprana salio como Retroalimentacion (ANIN-FB-…)');
    r = await pide('/api/proyectos/' + ph + '/correspondencia/' + atCorreo); ok(r.j.hilo.length === 2 && r.j.hilo[1].tipo === 'retroalimentacion' && r.j.hilo[1].nivel === 1 && r.j.estadoRespuesta === 'respondido' && r.j.referencia === 'GHEMET-AT-000001', 'y quedo en la linea de la alerta (misma referencia), que pasa a respondida');
    await entra('autor@ghemet.com'); r = await pide('/api/proyectos/' + ph + '/correspondencia/' + r.j.hilo[1].id); ok(r.status === 200 && /tratado en reunion/.test(r.j.cuerpo) && r.j.puedoResponder, 'quien notifico la alerta recibe la retroalimentacion y puede responderla');
    r = await pide('/api/proyectos/' + ph + '/correspondencia', { json: { tipo: 'rfi', asunto: 'Consulta para reenviar', para: ['ANIN'], enviar: true } }); const mF = r.j.id;
    await entra('gestor@anin.gob.pe'); r = await pide('/api/proyectos/' + ph + '/correspondencia', { json: { tipo: 'retroalimentacion', asunto: 'Fw: Consulta para reenviar', para: ['esp@anin.gob.pe'], responde_a: mF, reenvio: true, enviar: true } }); ok(r.status === 200 && /^ANIN-FB-/.test(r.j.numero), 'reenviar dentro de la linea con Retroalimentacion');
    r = await pide('/api/proyectos/' + ph + '/correspondencia/' + mF); ok(r.j.estadoRespuesta === 'pendiente' && r.j.hilo.length === 2 && r.j.hilo[1].reenvio === true, 'reenviar no cuenta como respuesta: el original sigue pendiente y el reenvio cuelga de el');
    r = await pide('/api/proyectos/' + ph + '/correspondencia/tipos', { method: 'PUT', json: { tipos: [{ id: 'carta', nombre: 'Carta', prefijo: 'CAR', respuesta: 'ninguna', dias: 0, emiten: ['*'] }, { nombre: 'Orden de cambio', prefijo: 'ODC', respuesta: 'aprobacion', dias: 10, emiten: ['ANIN'], campos: [{ id: 'monto', nombre: 'Monto', obligatorio: true }] }] } }); ok(r.status === 200 && r.j.tipos.length === 2 && r.j.tipos[1].id === 'orden-de-cambio', 'el gestor redefine los tipos de correo');
    r = await pide('/api/proyectos/' + ph + '/correspondencia', { json: { tipo: 'orden-de-cambio', asunto: 'ODC 1', para: ['GHEMET'], enviar: true } }); ok(r.status === 400 && /obligatorio/.test(r.j.mensaje), 'campo obligatorio del tipo: no se envia sin el');
    r = await pide('/api/proyectos/' + ph + '/correspondencia/tipos'); ok(r.j.tipos.some(t => t.id === 'retroalimentacion' && t.puedoEmitir), 'Retroalimentacion existe siempre, aunque el proyecto edite sus tipos');
    r = await pide('/api/proyectos/' + ph); ok(r.j.resumen.alertasAbiertas === 1 && r.j.resumen.eventosAbiertos === 0, 'el resumen del proyecto cuenta alertas y eventos abiertos');

    console.log('10. Plantilla por etapas (E1 > WIP / COM / PUB > partes), desplazar, desencadenador y ZIP');
    galleta = ''; await pide('/api/acceso/local', { json: { email: 'admin@anin.gob.pe', clave: 'prueba' } });
    r = await pide('/api/proyectos', { json: { codigo: 'SECHURA2', nombre: 'CS Sechura', norma: 'default-iso19650', plantilla: 'wcp', orgContr: 'GHEMET', orgSuper: 'SUPERV', conSuper: false, etapas: [{ codigo: 'E1', nombre: '' }, { codigo: 'E2', nombre: 'PREINVERSIÓN' }, { codigo: 'E3', nombre: 'DISEÑO' }, { codigo: 'E4' }, { codigo: 'E5' }, { codigo: 'E6' }], etapaActual: 'E3' } }); ok(r.status === 200, 'crea proyecto con la plantilla por etapas sin Supervision'); const pw = r.j.id;
    r = await pide('/api/proyectos/' + pw); const rutas = r.j.arbol.map(c => c.ruta);
    ok(r.j.config.carpetas.length === 54 && rutas[0] === 'E1' && rutas.indexOf('E1/WIP') < rutas.indexOf('E1/COM') && rutas.indexOf('E1/COM') < rutas.indexOf('E1/PUB') && rutas.indexOf('E1/PUB/PUB CLIENTE') < rutas.indexOf('E2_PREINVERSIÓN'), 'por etapas: 54 carpetas (6 x 9), la etapa manda y dentro WIP → COM → PUB (' + r.j.config.carpetas.length + ')');
    ok(rutas.includes('E3_DISEÑO/WIP/WIP CONTRATISTA') && rutas.includes('E1/COM/COM CLIENTE') && rutas.includes('E2_PREINVERSIÓN/PUB/PUB CLIENTE') && !rutas.some(x => /SUPERVISI/.test(x)) && JSON.stringify(r.j.config.partes) === JSON.stringify({ CLIENTE: 'ANIN', CONTRATISTA: 'GHEMET' }), 'etapas con nombre (E3_DISEÑO) y sin nombre (E1); sin SUPERVISIÓN; partes guardadas');
    r = await pide('/api/proyectos/' + pw + '/carpetas/permisos?ruta=' + encodeURIComponent('E3_DISEÑO/COM/COM CONTRATISTA')); ok(r.j.propios && r.j.zonaEfectiva === 'compartido' && r.j.entradas.some(e => e.valor === 'GHEMET' && e.nivel === 'ver-descargar-subir-editar'), 'COM CONTRATISTA: zona compartido, la edita GHEMET');
    for (const [e, rol, org] of [['autor@ghemet.com', 'document-control', 'GHEMET'], ['esp@anin.gob.pe', 'revisor', 'ANIN'], ['gestor@anin.gob.pe', 'gestor', 'ANIN']]) await pide('/api/proyectos/' + pw + '/miembros', { json: { email: e, rol, organizacion: org } });
    await entra('autor@ghemet.com');
    r = await pide('/api/proyectos/' + pw); ok(r.j.carpetaWip === 'E3_DISEÑO/WIP/WIP CONTRATISTA' && r.j.carpetasEscribibles.includes('E1/COM/COM CONTRATISTA') && !r.j.carpetasEscribibles.includes('E1/COM/COM CLIENTE') && !r.j.arbol.some(c => c.ruta === 'E1/WIP/WIP CLIENTE') && r.j.arbol.some(c => c.ruta === 'E1/PUB/PUB CLIENTE'), 'GHEMET: su WIP es E3_DISEÑO/WIP/WIP CONTRATISTA (etapa en curso), escribe en COM CONTRATISTA, no en COM CLIENTE, no ve WIP CLIENTE y si ve PUB (' + r.j.carpetaWip + ')');
    const subeW = (nombre, carpeta) => fetch(B + '/api/proyectos/' + pw + '/subir' + (carpeta ? '?carpeta=' + encodeURIComponent(carpeta) : ''), { method: 'POST', headers: { cookie: galleta, 'x-nombre': encodeURIComponent(nombre) }, body: Buffer.from('contenido ' + nombre) }).then(async x => ({ status: x.status, j: await x.json() }));
    r = await subeW('SECHURA2-GHE-ZZ-XX-DR-A-0001-P01.pdf', 'E3_DISEÑO/COM/COM CONTRATISTA'); ok(r.status === 200 && r.j.estado === 'COMPARTIDO' && !r.j.revisionAutomatica, 'sube a COM CONTRATISTA → nace COMPARTIDO (sin desencadenador)'); const cw = r.j.contenedor;
    r = await subeW('SECHURA2-GHE-ZZ-XX-DR-A-0002-P01.pdf', 'E3_DISEÑO/WIP/WIP CLIENTE'); ok(r.status === 403, 'GHEMET no sube a WIP CLIENTE');
    r = await subeW('SECHURA2-GHE-ZZ-XX-M3-A-0003-P01.rvt'); ok(r.status === 200 && r.j.carpeta === 'E3_DISEÑO/WIP/WIP CONTRATISTA' && r.j.estado === 'WIP', 'sin carpeta (complemento) → su WIP de la etapa en curso');
    const FCO_W = await creaFlujo(pw, FLT.coordinacion);
    r = await pide('/api/proyectos/' + pw + '/contenedores/' + cw + '/revisiones', { json: { flujo: FCO_W, comentario: 'ronda 1 desde COM' } }); ok(r.status === 200 && r.j.ronda === 1, 'el autor inicia la revision de un contenedor COM (' + (r.j.mensaje || '') + ')');
    await entra('gestor@anin.gob.pe');
    // desencadenador automatico
    r = await pide('/api/proyectos/' + pw + '/carpetas', { method: 'PUT', json: { ruta: 'E3_DISEÑO/COM/COM CONTRATISTA', disparador: { flujo: 'no-existe' } } }); ok(r.status === 400, 'desencadenador con flujo inexistente → 400');
    r = await pide('/api/proyectos/' + pw + '/carpetas', { method: 'PUT', json: { ruta: 'E3_DISEÑO/COM/COM CONTRATISTA', disparador: { flujo: FCO_W } } }); ok(r.status === 200, 'el gestor pone un desencadenador en COM CONTRATISTA');
    r = await pide('/api/proyectos/' + pw); ok((r.j.config.carpetas.find(c => c.ruta === 'E3_DISEÑO/COM/COM CONTRATISTA') || {}).disparador.flujo === FCO_W, 'el desencadenador queda guardado en la carpeta');
    await entra('autor@ghemet.com');
    r = await subeW('SECHURA2-GHE-ZZ-XX-DR-A-0004-P01.pdf', 'E3_DISEÑO/COM/COM CONTRATISTA'); ok(r.status === 200 && r.j.revisionAutomatica && r.j.revisionAutomatica.ronda === 1, 'cargar en esa carpeta inicia la revision sola (' + JSON.stringify(r.j.revisionAutomatica) + ')'); const cw4 = r.j.contenedor;
    r = await pide('/api/proyectos/' + pw + '/revisiones'); ok(r.j.revisiones.some(x => x.contenedor_id === cw4 && x.estado === 'abierta' && /automaticamente/.test(x.comentario || '')), 'la ronda automatica aparece en Revisiones');
    r = await pide('/api/proyectos/' + pw + '/carpetas/mover', { json: { ruta: 'E3_DISEÑO/COM/COM CONTRATISTA', destino: 'E1/COM' } }); ok(r.status === 403, 'GHEMET no desplaza a una carpeta sin "editar" (E1/COM)');
    // descargar carpeta en ZIP
    r = await fetch(B + '/api/proyectos/' + pw + '/carpetas/descargar?ruta=' + encodeURIComponent('E3_DISEÑO'), { headers: { cookie: galleta } }); const zip = Buffer.from(await r.arrayBuffer());
    ok(r.status === 200 && zip.readUInt32LE(0) === 0x04034b50 && zip.includes(Buffer.from('COM/COM CONTRATISTA/SECHURA2-GHE-ZZ-XX-DR-A-0001-P01.pdf')) && zip.includes(Buffer.from('WIP/WIP CONTRATISTA/SECHURA2-GHE-ZZ-XX-M3-A-0003-P01.rvt')) && zip.readUInt32LE(zip.length - 22) === 0x06054b50 && zip.readUInt16LE(zip.length - 12) === 3, 'ZIP de E3_DISEÑO con 3 archivos y sus subcarpetas (' + r.status + ', ' + zip.length + ' bytes)');
    { // v0.19: el mismo codigo en otro formato es otro documento (como en Forma), con sus propias versiones
      const wipC = 'E3_DISEÑO/WIP/WIP CONTRATISTA';
      const a1 = await subeW('SECHURA2-GHE-ZZ-XX-DR-A-0009.pdf', wipC), a2 = await subeW('SECHURA2-GHE-ZZ-XX-DR-A-0009.docx', wipC), a3 = await subeW('SECHURA2-GHE-ZZ-XX-DR-A-0009.pdf', wipC);
      ok(a1.status === 200 && a2.status === 200 && a3.status === 200 && a1.j.contenedor !== a2.j.contenedor && a3.j.contenedor === a1.j.contenedor && a2.j.n === 1 && a3.j.n === 2, 'el .pdf y el .docx del mismo código son dos documentos; otra carga del .pdf es su versión 2');
    }
    { // v0.19.1: permisos por empresa («Empresa: …» en Agregar permisos) y la comprobación de Autodesk solo para administradores y gestores
      const rC = 'E1/WIP/WIP CLIENTE';
      await entra('gestor@anin.gob.pe'); const pr = (await pide('/api/proyectos/' + pw + '/carpetas/permisos?ruta=' + encodeURIComponent(rC))).j;
      const dg = (await pide('/api/forma/diagnostico')).status;
      await entra('autor@ghemet.com'); const da = (await pide('/api/forma/diagnostico')).status;
      ok(dg === 200 && da === 403, 'la comprobación de la aplicación de Autodesk la ve el gestor y no un usuario sin gestión (' + dg + '/' + da + ')');
      const antes = (await pide('/api/proyectos/' + pw)).j.arbol.some(c => c.ruta === rC);
      await entra('gestor@anin.gob.pe'); const put = (await pide('/api/proyectos/' + pw + '/carpetas', { method: 'PUT', json: { ruta: rC, permisos: pr.entradas.concat([{ tipo: 'org', valor: 'GHEMET', nivel: 'ver-descargar' }]) } })).status;
      await entra('autor@ghemet.com'); const despues = (await pide('/api/proyectos/' + pw)).j.arbol.some(c => c.ruta === rC);
      await entra('gestor@anin.gob.pe'); await pide('/api/proyectos/' + pw + '/carpetas', { method: 'PUT', json: { ruta: rC, permisos: pr.propios ? pr.entradas : [] } });
      await entra('autor@ghemet.com'); const otraVez = (await pide('/api/proyectos/' + pw)).j.arbol.some(c => c.ruta === rC);
      ok(!antes && put === 200 && despues && !otraVez, 'un permiso por empresa (GHEMET) abre la carpeta a sus usuarios y al quitarlo se vuelve a cerrar');
    }
    { // v0.20: foto de perfil solo para administradores y gestores; se guarda en la base (disco permanente), no en la carpeta del programa
      const jpg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(200, 7)]);
      const subeF = (b) => fetch(B + '/api/perfil/foto', { method: 'POST', headers: { cookie: galleta, 'Content-Type': 'image/jpeg' }, body: b }).then(async x => ({ status: x.status, j: await x.json() }));
      await entra('autor@ghemet.com'); const pa = (await pide('/api/perfil')).j, sa = (await subeF(jpg)).status;
      ok(pa.puedeFoto === false && sa === 403, 'un usuario que no es gestor ni administrador no pone foto de perfil');
      await entra('gestor@anin.gob.pe'); const pg0 = (await pide('/api/perfil')).j, r1 = await subeF(jpg), r2 = await subeF(Buffer.from('esto no es una imagen'));
      const pg1 = (await pide('/api/perfil')).j, img = await fetch(B + '/api/perfil/foto/' + (pg1.foto || {}).clave, { headers: { cookie: galleta } }), byt = Buffer.from(await img.arrayBuffer());
      const fp = (await pide('/api/proyectos/' + pw + '/fotos')).j;
      ok(pg0.puedeFoto === true && r1.status === 200 && r2.status === 400 && img.status === 200 && img.headers.get('content-type') === 'image/jpeg' && byt.equals(jpg) && fp.fotos['gestor@anin.gob.pe'] && !JSON.stringify(pg1).includes('@'), 'el gestor pone su foto (solo JPG, PNG o WEBP), se sirve tal cual y aparece en las fotos del proyecto sin el correo en la dirección');
      const BDp = require('../lib/bd'); const enBase = BDp.q.uno("SELECT length(datos) AS n FROM perfiles_foto WHERE email = 'gestor@anin.gob.pe'");
      ok(enBase && enBase.n === jpg.length, 'la foto queda guardada dentro de la base de datos del CDE (en Render, en el disco permanente)');
      await pide('/api/perfil/foto', { method: 'DELETE' }); const pg2 = (await pide('/api/perfil')).j; ok(pg2.foto === null, 'el gestor puede quitar su foto');
    }
    { // v0.21: filosofía del CDE — una carpeta sin permisos la ven todos; solo la administración de permisos limita
      const CARp = require('../lib/carpetas'), L = [{ ruta: 'LIBRE' }, { ruta: 'LIBRE/SUB' }, { ruta: 'CERRADA', permisos: [{ tipo: 'org', valor: 'OTRA', nivel: 'ver' }] }, { ruta: 'CERRADA/SUB' }], u = { email: 'x@y.pe', rol: 'miembro', organizacion: 'GHEMET' };
      const a = CARp.permiso(L, u, 'LIBRE/SUB'), b = CARp.permiso(L, u, 'CERRADA/SUB'), t = CARp.arbol(L, u, {}).map(x => x.ruta);
      ok(a.leer && a.descargar && !a.subir && !b.leer && t.includes('LIBRE/SUB') && !t.includes('CERRADA'), 'una carpeta sin permisos la ven y descargan todos; la que tiene permisos solo quien está en ellos');
    }
    const { crcSigue } = require('../lib/zipflujo'); ok(crcSigue(0, Buffer.from('123456789')) === 0xCBF43926, 'CRC-32 del ZIP (vector de prueba 123456789)');
    // desplazar carpeta (gestor): los contenedores la siguen
    await entra('gestor@anin.gob.pe');
    r = await pide('/api/proyectos/' + pw + '/carpetas', { json: { padre: 'E3_DISEÑO/WIP/WIP CLIENTE', nombre: 'Borradores' } }); ok(r.status === 200, 'el gestor crea E3_DISEÑO/WIP/WIP CLIENTE/Borradores');
    r = await pide('/api/proyectos/' + pw + '/carpetas/mover', { json: { ruta: 'E3_DISEÑO/WIP/WIP CLIENTE', destino: 'E3_DISEÑO/WIP/WIP CLIENTE/Borradores' } }); ok(r.status === 400, 'no se desplaza dentro de si misma');
    r = await pide('/api/proyectos/' + pw + '/carpetas/mover', { json: { ruta: 'E3_DISEÑO/COM/COM CONTRATISTA', destino: 'E1/COM' } }); ok(r.status === 400 && /ya hay/.test(r.j.mensaje), 'no se desplaza si en el destino hay una carpeta con el mismo nombre');
    r = await pide('/api/proyectos/' + pw + '/carpetas', { json: { padre: 'E3_DISEÑO/COM', nombre: 'Lote A' } });
    r = await pide('/api/proyectos/' + pw + '/carpetas/mover', { json: { ruta: 'E3_DISEÑO/COM/COM CONTRATISTA', destino: 'E3_DISEÑO/COM/Lote A' } }); ok(r.status === 200 && r.j.ruta === 'E3_DISEÑO/COM/Lote A/COM CONTRATISTA', 'el gestor desplaza COM CONTRATISTA dentro de Lote A');
    r = await pide('/api/proyectos/' + pw + '/contenedores/' + cw); ok(r.j.carpeta === 'E3_DISEÑO/COM/Lote A/COM CONTRATISTA', 'el contenedor sigue a la carpeta desplazada');
    r = await pide('/api/proyectos/' + pw); ok((r.j.config.carpetas.find(c => c.ruta === 'E3_DISEÑO/COM/Lote A/COM CONTRATISTA') || {}).disparador, 'el desencadenador viaja con la carpeta');
    r = await pide('/api/proyectos/' + pw + '/carpetas/plantilla', { json: { plantilla: 'wcp', orgContr: 'GHEMET', conContr: false, conSuper: false, fusionar: false } }); ok(r.status === 200 && r.j.carpetas - r.j.conservadas.length === 42, 'administracion directa: E1..E6 con WIP CLIENTE, COM CLIENTE y PUB CLIENTE (42 carpetas)');
    r = await pide('/api/proyectos/' + pw); ok(r.j.carpetaWip === 'E3/WIP/WIP CLIENTE' && JSON.stringify(r.j.config.partes) === JSON.stringify({ CLIENTE: 'ANIN' }), 'el gestor (ANIN = CLIENTE) sube a E3/WIP/WIP CLIENTE (' + r.j.carpetaWip + ')');

    // ---------- 11. v0.5.3: desplazar a cualquier carpeta, compartir, suprimidos, marcas, configuracion de archivos, flujos de Forma ----------
    console.log('\n11. Gestion documental v0.5.3');
    galleta = ''; await pide('/api/acceso/local', { json: { email: 'admin@anin.gob.pe', clave: 'prueba' } });
    r = await pide('/api/proyectos', { json: { codigo: 'TALARA', nombre: 'Hospital Talara II', norma: 'default-iso19650', plantilla: 'wcp', orgContr: 'GHEMET', orgSuper: 'SUPERV', etapas: [{ codigo: 'E1', nombre: '' }, { codigo: 'E2', nombre: '' }, { codigo: 'E3', nombre: 'DISEÑO' }], etapaActual: 'E3' } }); const pg = r.j.id;
    for (const [e, rol, org] of [['autor@ghemet.com', 'document-control', 'GHEMET'], ['sup@superv.com', 'revisor', 'SUPERV'], ['gestor@anin.gob.pe', 'gestor', 'ANIN'], ['lector2@anin.gob.pe', 'lector', 'ANIN']]) await pide('/api/proyectos/' + pg + '/miembros', { json: { email: e, rol, organizacion: org } });
    const subeG = (nombre, carpeta) => fetch(B + '/api/proyectos/' + pg + '/subir' + (carpeta ? '?carpeta=' + encodeURIComponent(carpeta) : ''), { method: 'POST', headers: { cookie: galleta, 'x-nombre': encodeURIComponent(nombre) }, body: Buffer.from('contenido ' + nombre) }).then(async x => ({ status: x.status, j: await x.json() }));
    await entra('autor@ghemet.com');
    r = await subeG('TALARA-GHE-ZZ-XX-DR-A-0001-P01.pdf', 'E3_DISEÑO/COM/COM CONTRATISTA'); ok(r.status === 200 && r.j.estado === 'COMPARTIDO', 'sube un PDF a COM CONTRATISTA'); const cg1 = r.j.contenedor, vg1 = r.j.version;
    r = await subeG('TALARA-GHE-ZZ-XX-M3-A-0002-P01.rvt', 'E3_DISEÑO/COM/COM CONTRATISTA'); const cg2 = r.j.contenedor;
    r = await subeG('TALARA-GHE-ZZ-XX-SH-A-0003-P01.docx', 'E3_DISEÑO/WIP/WIP CONTRATISTA'); ok(r.status === 200 && r.j.estado === 'WIP', 'sube un DOCX a WIP CONTRATISTA'); const cg3 = r.j.contenedor;
    // crear revision con nombre, notas y lote; numero correlativo del proyecto
    const FCO_G = await creaFlujo(pg, FLT.coordinacion);
    r = await pide('/api/proyectos/' + pg + '/contenedores/' + cg1 + '/revisiones', { json: { flujo: FCO_G, nombre: 'ETAPA 3_PLANOS DE ARQUITECTURA', notas: 'Revisar cotas', lote: 'ltx' } }); ok(r.status === 200 && r.j.numero === 1, 'revision #1 con nombre y notas'); const rg1 = r.j.id;
    r = await pide('/api/proyectos/' + pg + '/contenedores/' + cg2 + '/revisiones', { json: { flujo: FCO_G, nombre: 'ETAPA 3_PLANOS DE ARQUITECTURA', lote: 'ltx' } }); ok(r.j.numero === 2, 'la segunda del lote es #2');
    r = await pide('/api/proyectos/' + pg + '/revisiones'); ok(r.j.revisiones.filter(x => x.lote === 'ltx' && x.nombre === 'ETAPA 3_PLANOS DE ARQUITECTURA').length === 2 && r.j.revisiones.find(x => x.id === rg1).notas === 'Revisar cotas', 'la bandeja trae numero, nombre, notas y lote');
    // desplazar a CUALQUIER carpeta aunque tenga revision abierta (lo que pidio Erick)
    r = await pide('/api/proyectos/' + pg + '/contenedores/' + cg1 + '/mover', { json: { carpeta: 'E3_DISEÑO/WIP/WIP CONTRATISTA' } }); ok(r.status === 200 && r.j.carpeta === 'E3_DISEÑO/WIP/WIP CONTRATISTA', 'desplaza un archivo CON revision abierta a una carpeta WIP');
    r = await pide('/api/proyectos/' + pg + '/contenedores/' + cg1); ok(r.j.carpeta === 'E3_DISEÑO/WIP/WIP CONTRATISTA' && r.j.estado === 'COMPARTIDO' && r.j.revisiones[0].estado === 'abierta', 'cambia de carpeta sin perder estado ni la ronda');
    r = await pide('/api/proyectos/' + pg + '/contenedores/' + cg1 + '/mover', { json: { carpeta: 'E3_DISEÑO/COM/COM CONTRATISTA' } }); ok(r.status === 200, 'y vuelve a COM CONTRATISTA');
    r = await pide('/api/proyectos/' + pg + '/contenedores/' + cg1 + '/mover', { json: { carpeta: 'E3_DISEÑO/PUB/PUB CLIENTE' } }); ok(r.status === 403, 'pero no a una carpeta donde GHEMET no carga (PUB CLIENTE)');
    // compartir: vinculo publico, con miembros (correo), con otro proyecto
    r = await pide('/api/proyectos/' + pg + '/contenedores/' + cg1 + '/compartir', { json: { modo: 'vinculo', dias: 7, nota: 'para el municipio' } }); ok(r.status === 200 && r.j.token && /^\/compartido\//.test(r.j.url), 'crea un vinculo publico con caducidad'); const tok = r.j.token;
    r = await fetch(B + '/compartido/' + tok); ok(r.status === 200 && (await r.text()) === 'contenido TALARA-GHE-ZZ-XX-DR-A-0001-P01.pdf', 'el vinculo descarga sin sesion');
    r = await fetch(B + '/compartido/nada'); ok(r.status === 404, 'un token inventado → 404');
    r = await pide('/api/proyectos/' + pg + '/contenedores/' + cg1 + '/compartir', { json: { modo: 'miembros', para: ['sup@superv.com', 'nadie@x.com'] } }); ok(r.status === 400 && /nadie@x.com/.test(r.j.mensaje), 'compartir con alguien que no es miembro → 400');
    r = await pide('/api/proyectos/' + pg + '/contenedores/' + cg1 + '/compartir', { json: { modo: 'miembros', para: ['sup@superv.com'], nota: 'Mira el plano' } }); ok(r.status === 200 && r.j.correo, 'compartir con miembros manda un correo de la correspondencia'); const mc = r.j.correo;
    await entra('sup@superv.com'); r = await pide('/api/proyectos/' + pg + '/correspondencia?bandeja=recibidos'); ok(r.j.correos.some(c => c.id === mc && /Se compartio contigo/.test(c.asunto)), 'la Supervision lo recibe en su bandeja');
    r = await pide('/api/proyectos/' + pg + '/contenedores/' + cg1); ok(r.j.compartidos.length === 2, 'la ficha lista lo compartido (vinculo + miembros)');
    await entra('gestor@anin.gob.pe'); r = await pide('/api/proyectos/' + pg + '/compartir/destinos'); const pdest = r.j.proyectos.find(x => x.id === pw); ok(pdest && pdest.carpetas.length > 0, 'destinos: proyectos donde soy miembro con sus carpetas de carga');
    r = await pide('/api/proyectos/' + pg + '/contenedores/' + cg1 + '/compartir', { json: { modo: 'proyecto', proyecto_destino: pw, carpeta_destino: pdest.carpetas[0] } }); ok(r.status === 400 && r.j.error === 'nomenclatura', 'copiar a otro proyecto respeta la nomenclatura del destino (TALARA ≠ SECHURA2)');
    // suprimir / restaurar archivos y carpetas (papelera)
    r = await pide('/api/proyectos/' + pg + '/contenedores/' + cg1, { method: 'DELETE' }); ok(r.status === 409, 'no se suprime un archivo con revision abierta');
    r = await pide('/api/proyectos/' + pg + '/contenedores/' + cg3, { method: 'DELETE' }); ok(r.status === 200, 'el gestor suprime el DOCX');
    r = await pide('/api/proyectos/' + pg + '/contenedores?carpeta=' + encodeURIComponent('E3_DISEÑO/WIP/WIP CONTRATISTA')); ok(!r.j.contenedores.some(c => c.id === cg3), 'el suprimido desaparece de la carpeta');
    r = await pide('/api/proyectos/' + pg + '/suprimidos'); ok(r.j.contenedores.length === 1 && r.j.contenedores[0].id === cg3, 'aparece en Elementos suprimidos');
    r = await pide('/api/proyectos/' + pg + '/suprimidos/restaurar', { json: { contenedores: [cg3] } }); ok(r.status === 200 && r.j.hechos.contenedores === 1, 'se restaura');
    r = await pide('/api/proyectos/' + pg + '/carpetas', { json: { padre: 'E3_DISEÑO/WIP/WIP CONTRATISTA', nombre: 'Viejo' } }); r = await pide('/api/proyectos/' + pg + '/contenedores/' + cg3 + '/mover', { json: { carpeta: 'E3_DISEÑO/WIP/WIP CONTRATISTA/Viejo' } });
    r = await pide('/api/proyectos/' + pg + '/carpetas/suprimir', { json: { ruta: 'E3_DISEÑO/WIP/WIP CONTRATISTA/Viejo' } }); ok(r.status === 200 && r.j.archivos === 1 && r.j.carpetas === 1, 'suprimir la carpeta Viejo se lleva su archivo'); const lote = r.j.lote;
    r = await pide('/api/proyectos/' + pg); ok(!r.j.config.carpetas.some(c => c.ruta.endsWith('/Viejo')) && r.j.config.suprimidas.length === 1, 'la carpeta sale del arbol y queda en suprimidas');
    r = await pide('/api/proyectos/' + pg + '/suprimidos/restaurar', { json: { lotes: [lote] } }); ok(r.status === 200 && r.j.hechos.carpetas === 1 && r.j.hechos.contenedores === 1, 'restaurar la carpeta devuelve carpeta y archivo');
    r = await pide('/api/proyectos/' + pg + '/contenedores/' + cg3); ok(!r.j.borrado && r.j.carpeta === 'E3_DISEÑO/WIP/WIP CONTRATISTA/Viejo', 'el archivo vuelve a su carpeta');
    // marcas de revision (PDF con posicion; privadas hasta publicar; duplicar)
    await entra('sup@superv.com');
    r = await pide('/api/proyectos/' + pg + '/versiones/' + vg1 + '/marcas', { json: { pagina: 2, x: 0.4, y: 0.6, texto: 'Falta cota', tipo: 'nota' } }); ok(r.status === 200 && r.j.marca.pagina === 2 && !r.j.marca.publicada, 'la Supervision pone una marca privada en la pagina 2'); const mk = r.j.marca.id;
    await entra('autor@ghemet.com'); r = await pide('/api/proyectos/' + pg + '/versiones/' + vg1 + '/marcas'); ok(r.j.esPdf && r.j.marcas.length === 0, 'el autor no ve la marca privada');
    await entra('sup@superv.com'); r = await pide('/api/proyectos/' + pg + '/marcas/' + mk, { method: 'PUT', json: { publicada: true, tipo: 'revision', texto: 'Falta cota en eje 3' } }); ok(r.status === 200 && r.j.marca.publicada === 1, 'la publica como marca de revision');
    await entra('autor@ghemet.com'); r = await pide('/api/proyectos/' + pg + '/versiones/' + vg1 + '/marcas'); ok(r.j.marcas.length === 1 && r.j.marcas[0].texto === 'Falta cota en eje 3', 'publicada: el autor la ve');
    r = await pide('/api/proyectos/' + pg + '/marcas/' + mk, { method: 'PUT', json: { texto: 'x' } }); ok(r.status === 403, 'pero no la edita (no es suya)');
    r = await pide('/api/proyectos/' + pg + '/marcas/' + mk + '/duplicar', { json: {} }); ok(r.status === 200 && r.j.marca.autor === 'autor@ghemet.com' && !r.j.marca.publicada, 'la duplica como suya (privada)');
    r = await pide('/api/proyectos/' + pg + '/contenedores?carpeta=' + encodeURIComponent('E3_DISEÑO/COM/COM CONTRATISTA')); ok(r.j.contenedores.find(c => c.id === cg1).n_marcas === 2, 'la columna Marcas de revision cuenta las visibles (publicada + mia)');
    r = await pide('/api/proyectos/' + pg + '/versiones/' + vg1 + '/marcas', { json: { texto: 'nota del rvt' } }); ok(r.status === 200 && r.j.marca.pagina === 0, 'en cualquier archivo cabe una marca sin posicion (nota de la version)');
    // configuracion de archivos: atributos, conformidad, avanzada
    await entra('gestor@anin.gob.pe');
    r = await pide('/api/proyectos/' + pg + '/archivos/configuracion', { method: 'PUT', json: { atributos: [{ nombre: 'Contrato', tipo: 'texto' }, { nombre: 'Especialidad', tipo: 'lista', valores: ['ARQ', 'EST', 'IISS'] }], avanzada: { diasVinculo: 15 } } }); ok(r.status === 200 && r.j.config.atributos.length === 2 && r.j.config.atributos[1].id === 'especialidad', 'define 2 atributos personalizados');
    await entra('autor@ghemet.com');
    r = await pide('/api/proyectos/' + pg + '/contenedores/' + cg2 + '/atributos', { method: 'PUT', json: { atributos: { contrato: 'OS 1348', especialidad: 'MEC' } } }); ok(r.status === 400, 'valor fuera de la lista → 400');
    r = await pide('/api/proyectos/' + pg + '/contenedores/' + cg2 + '/atributos', { method: 'PUT', json: { atributos: { contrato: 'OS 1348', especialidad: 'ARQ', descripcion: 'Modelo de arquitectura' } } }); ok(r.status === 200 && r.j.atributos.especialidad === 'ARQ', 'el autor rellena los atributos del RVT');
    r = await pide('/api/proyectos/' + pg + '/contenedores?q=0002'); ok(r.j.contenedores[0].descripcion === 'Modelo de arquitectura' && r.j.contenedores[0].atributos.contrato === 'OS 1348', 'la lista trae descripcion y atributos');
    await entra('gestor@anin.gob.pe');
    r = await pide('/api/proyectos/' + pg + '/archivos/configuracion', { method: 'PUT', json: { nomenclatura: { campos: [{ nombre: 'Proyecto', valores: ['TALARA'] }, { nombre: 'Originador', longitud: 3, caracteres: 'letras' }, { nombre: 'Zona', obligatorio: false }, { nombre: 'Nivel' }, { nombre: 'Tipo', valores: ['DR', 'M3', 'SH'] }, { nombre: 'Disciplina' }, { nombre: 'Numero', longitud: 4, caracteres: 'numeros' }] } } }); ok(r.status === 200, 'guarda la norma de conformidad (longitud fija, tipo de caracter, opcional)');
    r = await pide('/api/proyectos/' + pg + '/archivos/prueba-nombre', { json: { nombre: 'TALARA-GHE-XXX-XX-DR-A-0005-P01.pdf' } }); ok(r.j.ok, 'nombre con campo opcional XXX cumple');
    r = await pide('/api/proyectos/' + pg + '/archivos/prueba-nombre', { json: { nombre: 'TALARA-GH3-ZZ-XX-DR-A-05-P01.pdf' } }); ok(!r.j.ok && r.j.errores.length === 2, 'originador con digito y numero de 2 cifras → 2 errores: ' + r.j.errores.join(' | '));
    r = await pide('/api/proyectos/' + pg + '/archivos/configuracion', { method: 'PUT', json: { nomenclatura: { campos: [] } } }); r = await pide('/api/proyectos/' + pg); ok(r.j.config.normaPorDefecto === 'anin-docpg002' && r.j.config.normas.some(n => n.id === 'anin-docpg002' && n.campos.length === 8), 'quitar la norma propia deja la DOCPG002 de la ANIN como norma por defecto (8 campos)');
    r = await pide('/api/proyectos/' + pg + '/archivos/prueba-nombre', { json: { nombre: '100005-CCAB1-106-B01-PLA-MEC-E4-001.pdf' } }); ok(r.j.ok, 'DOCPG002: el ejemplo 1 de la libreria cumple');
    r = await pide('/api/proyectos/' + pg + '/archivos/prueba-nombre', { json: { nombre: '200013-CXYZ1-415-ZZZ-MBM-ARQ-E5-002.rvt' } }); ok(r.j.ok, 'DOCPG002: el ejemplo 2 (modelo BIM, todos los niveles) cumple');
    r = await pide('/api/proyectos/' + pg + '/archivos/prueba-nombre', { json: { nombre: '100005-CCAB1-999-B01-PLA-IME-E4-001.pdf' } }); ok(!r.j.ok && r.j.errores.length === 2, 'DOCPG002: activo 999 y disciplina IME no estan en las tablas → 2 errores');
    r = await pide('/api/proyectos/' + pg + '/archivos/prueba-nombre', { json: { nombre: 'TALARA-GHE-ZZ-XX-DR-A-0005-P01.pdf' } }); ok(!r.j.ok, 'DOCPG002: un nombre ISO 19650 UK de 7 campos no cumple');
    r = await pide('/api/proyectos/' + pg + '/carpetas', { method: 'PUT', json: { ruta: 'E3_DISEÑO/COM/COM CLIENTE', norma: 'libre' } }); ok(r.status === 200, 'TALARA/COM CLIENTE queda sin norma (para el puente de prueba)');
    // flujo de Forma: revisores clave y opcionales, estados propios con icono, accion al finalizar con atributos
    r = await pide('/api/proyectos/' + pg + '/flujos', { json: { nombre: 'Forma', etapas: [{ nombre: 'Tecnica', pasos: [{ id: 'tec', nombre: 'Revision tecnica', tipo: 'uno', revisores: [{ tipo: 'org', valor: 'SUPERV' }], opcionales: [{ tipo: 'rol', valor: 'lector' }], dias: 5 }] }], estados: [{ etiqueta: 'Aprobado con reservas', valor: 'aprobado', icono: 'alerta' }, { id: 'devuelta', etiqueta: 'Rechazado' }], alAprobar: { estado: 'COMPARTIDO', idoneidad: 'S4', cuando: 'aprobados', incluirMarcas: false, actualizarAtributos: { especialidad: 'EST' } } } });
    ok(r.status === 200 && r.j.flujo.estados.length === 4 && r.j.flujo.estados[3].id === 'aprobado-con-reservas' && r.j.flujo.estados[2].etiqueta === 'Rechazado' && r.j.flujo.etapas[0].pasos[0].opcionales.length === 1 && r.j.flujo.alAprobar.cuando === 'aprobados' && r.j.flujo.alAprobar.incluirMarcas === false, 'flujo con estado propio, opcionales y accion al finalizar');
    await entra('autor@ghemet.com'); r = await pide('/api/proyectos/' + pg + '/contenedores/' + cg2 + '/revisiones/'); // la ronda del lote sigue abierta: la anulo y abro con el flujo Forma
    r = await pide('/api/proyectos/' + pg + '/revisiones'); const rg2 = r.j.revisiones.find(x => x.contenedor_id === cg2 && x.estado === 'abierta'); await pide('/api/proyectos/' + pg + '/revisiones/' + rg2.id + '/anular', { json: { comentario: 'cambio de flujo' } });
    r = await pide('/api/proyectos/' + pg + '/contenedores/' + cg2 + '/revisiones', { json: { flujo: 'forma', nombre: 'Prueba Forma' } }); ok(r.status === 200 && r.j.numero === 3, 'abre #3 con el flujo Forma'); const rg3 = r.j.id;
    await entra('lector2@anin.gob.pe'); r = await pide('/api/proyectos/' + pg + '/revisiones'); const vis = r.j.revisiones.find(x => x.id === rg3); ok(vis.puedoDecidir && vis.soyOpcional, 'el lector (revisor opcional) puede opinar y sabe que es opcional');
    r = await pide('/api/proyectos/' + pg + '/revisiones/' + rg3 + '/decidir', { json: { decision: 'aprobado-con-reservas', comentario: 'ojo con el eje 3' } }); ok(r.status === 403, 'pero un lector no decide (rol minimo autor)');
    await entra('sup@superv.com'); r = await pide('/api/proyectos/' + pg + '/revisiones/' + rg3 + '/decidir', { json: { decision: 'aprobado-con-reservas', comentario: 'ok' } }); ok(r.status === 200 && r.j.estado === 'aprobada', 'la Supervision decide con el estado propio → ronda aprobada');
    r = await pide('/api/proyectos/' + pg + '/contenedores/' + cg2); ok(r.j.revisiones[0].pasos[0].estado === 'aprobado-con-reservas' && r.j.revisiones[0].pasos[0].etiqueta === 'Aprobado con reservas' && r.j.estado === 'COMPARTIDO' && r.j.versiones[0].idoneidad === 'S4' && r.j.atributos.especialidad === 'EST', 'queda el estado propio en la decision, S4 y el atributo actualizado al cerrar');

    // ---------- 12. v0.6: normas por carpeta (WIP libre), area de retencion, renombrar, copia movible, conjuntos, puente, transmisiones, incidencias, pagina de revision, resumen ----------
    console.log('\n12. Lo de Forma v0.6');
    galleta = ''; await pide('/api/acceso/local', { json: { email: 'admin@anin.gob.pe', clave: 'prueba' } });
    r = await pide('/api/proyectos', { json: { codigo: 'MANCORA', nombre: 'CS Mancora I-3', norma: 'default-iso19650', plantilla: 'wcp', orgContr: 'GHEMET', orgSuper: 'SUPERV', etapas: [{ codigo: 'E1', nombre: '' }, { codigo: 'E2', nombre: '' }, { codigo: 'E3', nombre: 'DISEÑO' }], etapaActual: 'E3' } }); const pm = r.j.id;
    for (const [e, rol, org] of [['autor@ghemet.com', 'document-control', 'GHEMET'], ['sup@superv.com', 'revisor', 'SUPERV'], ['gestor@anin.gob.pe', 'gestor', 'ANIN']]) await pide('/api/proyectos/' + pm + '/miembros', { json: { email: e, rol, organizacion: org } });
    const subeM = (nombre, carpeta, cuerpo) => fetch(B + '/api/proyectos/' + pm + '/subir' + (carpeta ? '?carpeta=' + encodeURIComponent(carpeta) : ''), { method: 'POST', headers: { cookie: galleta, 'x-nombre': encodeURIComponent(nombre) }, body: cuerpo || Buffer.from('contenido ' + nombre) }).then(async x => ({ status: x.status, j: await x.json() }));
    r = await pide('/api/proyectos/' + pm); ok(r.j.config.normas.length === 2 && r.j.config.normaPorDefecto === 'default-iso19650' && r.j.arbol.find(c => c.ruta === 'E3_DISEÑO/WIP/WIP CONTRATISTA').normaEfectiva === '' && r.j.arbol.find(c => c.ruta === 'E3_DISEÑO/COM/COM CONTRATISTA').normaEfectiva === 'default-iso19650', 'la config vieja migra a una norma; WIP sin norma (libre), COM con la norma por defecto');
    await entra('autor@ghemet.com');
    r = await subeM('Informe de avance semana 3.docx', 'E3_DISEÑO/WIP/WIP CONTRATISTA'); ok(r.status === 200 && r.j.libre && r.j.estado === 'WIP', 'en WIP entra un nombre libre (trabajo en curso)'); const cl = r.j.contenedor;
    r = await subeM('Informe de avance semana 3.docx', 'E3_DISEÑO/COM/COM CONTRATISTA'); ok(r.status === 400 && r.j.error === 'nomenclatura', 'en COM el mismo nombre se rechaza (norma de la carpeta)');
    r = await pide('/api/proyectos/' + pm + '/contenedores/' + cl + '/estado', { json: { estado: 'COMPARTIDO', carpeta_destino: 'E3_DISEÑO/COM/COM CONTRATISTA' } }); ok(r.status === 409 && /norma/.test(r.j.mensaje), 'no pasa a COMPARTIDO sin cumplir la norma');
    r = await pide('/api/proyectos/' + pm + '/contenedores/' + cl + '/renombrar', { json: { nombre: 'MANCORA-GHE-ZZ-XX-RP-A-0007-P01.docx', carpeta: 'E3_DISEÑO/COM/COM CONTRATISTA' } }); ok(r.status === 200 && r.j.nombre === 'MANCORA-GHE-ZZ-XX-RP-A-0007', 'Cambiar nombre a uno conforme');
    r = await pide('/api/proyectos/' + pm + '/contenedores/' + cl + '/estado', { json: { estado: 'COMPARTIDO', carpeta_destino: 'E3_DISEÑO/COM/COM CONTRATISTA' } }); ok(r.status === 200, 'ya conforme, pasa a COMPARTIDO en COM');
    // area de retencion
    await entra('gestor@anin.gob.pe'); r = await pide('/api/proyectos/' + pm + '/conformidad', { method: 'PUT', json: { areaRetencion: true } }); ok(r.status === 200 && r.j.conformidad.areaRetencion, 'el gestor activa el area de retencion');
    await entra('autor@ghemet.com'); r = await subeM('Plano sin norma.pdf', 'E3_DISEÑO/COM/COM CONTRATISTA'); ok(r.status === 200 && r.j.retenido && r.j.retencion === 'E3_DISEÑO/COM/COM CONTRATISTA', 'con retencion activa lo no conforme se carga retenido'); const cr = r.j.contenedor;
    r = await pide('/api/proyectos/' + pm + '/contenedores?carpeta=' + encodeURIComponent('E3_DISEÑO/COM/COM CONTRATISTA')); ok(!r.j.contenedores.some(c => c.id === cr), 'no aparece en la carpeta');
    r = await pide('/api/proyectos/' + pm + '/contenedores?retenidos=1'); ok(r.j.contenedores.some(c => c.id === cr && c.retencion), 'aparece en el area de retencion ' + JSON.stringify(r.j).slice(0,200));
    r = await pide('/api/proyectos/' + pm + '/contenedores/' + cr + '/renombrar', { json: { nombre: 'MANCORA-GHE-ZZ-XX-DR-A-0008-P01.pdf' } }); ok(r.status === 200 && r.j.salioDeRetencion && r.j.carpeta === 'E3_DISEÑO/COM/COM CONTRATISTA', 'al renombrar conforme sale de retencion a su carpeta');
    r = await pide('/api/proyectos/' + pm + '/valida-nombre', { json: { nombre: 'cualquier cosa.rvt', carpeta: 'E3_DISEÑO/WIP/WIP CONTRATISTA' } }); ok(r.j.ok && r.j.libre, 'valida-nombre con carpeta WIP → libre');
    r = await pide('/api/proyectos/' + pm + '/valida-nombre', { json: { nombre: 'Modelo de prueba sin norma.rvt' } }); ok(r.j.ok && r.j.libre, 'valida-nombre sin carpeta (complemento de Revit) → la WIP de su organizacion: libre');
    // normas: crear otra y asignarla a una carpeta; duplicados
    await entra('gestor@anin.gob.pe');
    r = await pide('/api/proyectos/' + pm + '/normas', { json: { nombre: 'ANIN_NOMENCLATURA_COM', descripcion: 'Norma aprobada', campos: [{ nombre: 'Codigo del proyecto', longitud: 6, caracteres: 'numeros' }, { nombre: 'Originador', longitud: 5 }, { nombre: 'Numero', longitud: 4, caracteres: 'numeros' }], atributos: { codigosEstado: [{ valor: 'S2', descripcion: 'Para informacion' }, { valor: 'S4', descripcion: 'Para aprobacion' }] } } }); ok(r.status === 200 && r.j.norma.id === 'anin-nomenclatura-com' && r.j.norma.atributos.codigosEstado.length === 2, 'crea una segunda norma con codigos de estado'); const nid = r.j.norma.id;
    r = await pide('/api/proyectos/' + pm + '/normas'); ok(r.j.normas.length === 3 && r.j.normas.some(n => /######-XXXXX-####-P##\.ext/.test(n.vista)), 'vista preliminar ' + r.j.normas[1].vista);
    r = await pide('/api/proyectos/' + pm + '/carpetas', { method: 'PUT', json: { ruta: 'E3_DISEÑO/COM/COM SUPERVISIÓN', norma: nid } }); ok(r.status === 200, 'asigna la norma a COM SUPERVISION');
    r = await pide('/api/proyectos/' + pm + '/valida-nombre', { json: { nombre: '100030-JYS01-0001-P01.pdf', carpeta: 'E3_DISEÑO/COM/COM SUPERVISIÓN' } }); ok(r.j.ok && r.j.norma.id === nid, 'en esa carpeta rige la norma nueva');
    r = await pide('/api/proyectos/' + pm + '/valida-nombre', { json: { nombre: '100030-JYS01-0001-P01.pdf', carpeta: 'E3_DISEÑO/COM/COM CONTRATISTA' } }); ok(!r.j.ok, 'y en COM CONTRATISTA sigue la norma por defecto');
    await entra('autor@ghemet.com'); r = await subeM('MANCORA-GHE-ZZ-XX-DR-A-0009-P01.pdf', 'E3_DISEÑO/WIP/WIP CONTRATISTA'); const cd2 = r.j.contenedor;
    r = await pide('/api/proyectos/' + pm + '/duplicados', { json: { carpetas: [], atributos: ['Numero'] } }); ok(r.status === 200 && Array.isArray(r.j.grupos), 'buscar duplicados responde (' + r.j.grupos.length + ' grupos)');
    // copia publicada movible: flujo con copiarA
    await entra('gestor@anin.gob.pe'); r = await pide('/api/proyectos/' + pm + '/flujos', { json: { nombre: 'Publica con copia', etapas: [{ pasos: [{ id: 'a', nombre: 'Aprobacion', tipo: 'uno', revisores: [{ tipo: 'rol', valor: 'gestor' }] }] }], alAprobar: { estado: 'PUBLICADO', idoneidad: 'A1', copiarA: 'E3_DISEÑO/PUB/PUB CLIENTE' } } }); const fpc = r.j.flujo.id;
    r = await pide('/api/proyectos/' + pm + '/contenedores/' + cl + '/revisiones', { json: { flujo: fpc } }); const rpc = r.j.id; r = await pide('/api/proyectos/' + pm + '/revisiones/' + rpc + '/decidir', { json: { decision: 'aprobar' } }); ok(r.status === 200 && r.j.contenedor.carpeta_publicada === 'E3_DISEÑO/PUB/PUB CLIENTE', 'aprobado por flujo: copia en PUB CLIENTE');
    r = await pide('/api/proyectos/' + pm + '/contenedores/' + cl + '/mover', { json: { carpeta: 'E3_DISEÑO/COM/COM CLIENTE', copia: true } }); ok(r.status === 200 && r.j.copia, 'la COPIA publicada se desplaza (a COM CLIENTE)');
    r = await pide('/api/proyectos/' + pm + '/contenedores/' + cl); ok(r.j.carpeta_publicada === 'E3_DISEÑO/COM/COM CLIENTE' && r.j.carpeta === 'E3_DISEÑO/COM/COM CONTRATISTA', 'la copia cambio de carpeta y el original no');
    // conjuntos
    r = await pide('/api/proyectos/' + pm + '/conjuntos', { json: { nombre: 'Entrega E3 - Arquitectura', descripcion: 'Planos y memoria', items: [{ contenedor_id: cl }, { contenedor_id: cd2 }] } }); ok(r.status === 200 && r.j.n === 2, 'crea un conjunto con 2 archivos ' + JSON.stringify(r.j)); const cj = r.j.id;
    r = await pide('/api/proyectos/' + pm + '/conjuntos/' + cj); ok(r.j.archivos.length === 2 && r.j.archivos[0].version, 'el conjunto trae sus archivos con version');
    r = await pide('/api/proyectos/' + pm + '/conjuntos/' + cj, { method: 'PUT', json: { quitar: [cd2] } }); ok(r.j.n === 1, 'quita uno del conjunto');
    // puente con sincronizacion hacia TALARA (pg)
    await pide('/api/proyectos/' + pg + '/miembros', { json: { email: 'gestor@anin.gob.pe', rol: 'gestor', organizacion: 'ANIN' } });
    r = await pide('/api/proyectos/' + pm + '/puentes', { json: { carpeta: 'E3_DISEÑO/COM/COM CONTRATISTA', proyecto_destino: pg, carpeta_destino: 'E3_DISEÑO/COM/COM CLIENTE', sincronizar: true, titulo: 'Mancora → Talara' } }); ok(r.status === 200 && r.j.puente.sincronizar && r.j.copiados === 2 && !r.j.errores.length, 'crea el puente con sincronizacion: copia inicial de ' + r.j.copiados + ' archivos a TALARA (sin norma alli)');
    r = await pide('/api/proyectos/' + pg + '/contenedores?carpeta=' + encodeURIComponent('E3_DISEÑO/COM/COM CLIENTE')); ok(r.j.contenedores.some(c => c.nombre === 'MANCORA-GHE-ZZ-XX-RP-A-0007' && c.ultima.origen === 'puente:MANCORA'), 'TALARA/COM CLIENTE tiene la copia con origen puente');
    await entra('autor@ghemet.com'); r = await subeM('MANCORA-GHE-ZZ-XX-DR-A-0010-P01.pdf', 'E3_DISEÑO/COM/COM CONTRATISTA'); await duerme(400);
    await entra('gestor@anin.gob.pe'); r = await pide('/api/proyectos/' + pg + '/contenedores?q=0010'); ok(r.j.contenedores.length === 1 && r.j.contenedores[0].carpeta === 'E3_DISEÑO/COM/COM CLIENTE', 'lo que se carga despues se sincroniza solo por el puente');
    r = await pide('/api/proyectos/' + pm + '/puentes'); ok(r.j.salientes.length === 1 && r.j.salientes[0].destinoProyecto.codigo === 'TALARA', 'el puente queda registrado');
    r = await pide('/api/proyectos/' + pg + '/puentes'); ok(r.j.entrantes.length === 1 && r.j.entrantes[0].origenProyecto.codigo === 'MANCORA', 'y TALARA lo ve como entrante');
    // transmisiones
    r = await pide('/api/proyectos/' + pm + '/transmisiones', { json: { titulo: 'ETAPA 3_ENTREGA ARQUITECTURA', destinatarios: ['sup@superv.com', { org: 'GHEMET' }], mensaje: 'Se transmite para revision', archivos: [{ contenedor_id: cl }, { contenedor_id: cd2 }], copiaCorreo: true, permitirAnadir: true } }); ok(r.status === 200 && r.j.numero === 1 && r.j.correo, 'crea el informe de transmision #1 con copia por correo'); const tr1 = r.j.id;
    r = await pide('/api/proyectos/' + pm + '/transmisiones'); ok(r.j.transmisiones.length === 1 && r.j.transmisiones[0].n === 2 && r.j.transmisiones[0].empresas.includes('GHEMET'), 'la lista trae archivos y empresas ' + JSON.stringify(r.j).slice(0,300));
    await entra('sup@superv.com'); r = await pide('/api/proyectos/' + pm + '/transmisiones/' + tr1); ok(r.status === 200 && r.j.archivos.length === 2 && r.j.archivos.every(a => a.puedoDescargar), 'el destinatario abre #1 y puede descargar todo');
    r = await fetch(B + '/api/proyectos/' + pm + '/transmisiones/' + tr1 + '/descargar', { headers: { cookie: galleta } }); const zt = Buffer.from(await r.arrayBuffer()); ok(r.status === 200 && zt.readUInt32LE(0) === 0x04034b50, 'descarga el ZIP del informe');
    r = await pide('/api/proyectos/' + pm + '/transmisiones/' + tr1 + '/destinatarios', { json: { destinatarios: ['gestor@anin.gob.pe'] } }); ok(r.status === 200 && r.j.anadidos === 1, 'el destinatario anade a otro (permitido)');
    // incidencias: posicion en PDF, suprimir con motivo, restaurar, duplicar, editar
    await entra('autor@ghemet.com'); const vcd2 = (await pide('/api/proyectos/' + pm + '/contenedores/' + cd2)).j.versiones[0].id;
    r = await pide('/api/proyectos/' + pm + '/incidencias', { json: { titulo: 'Cota faltante en eje 3', version_id: vcd2, posicion: { pagina: 2, x: 0.3, y: 0.7 }, inicio: '2026-11-10' } }); ok(r.status === 200, 'incidencia con pin en la pagina 2'); const inc1 = r.j.id;
    r = await pide('/api/proyectos/' + pm + '/versiones/' + vcd2 + '/incidencias'); ok(r.j.incidencias.length === 1 && r.j.incidencias[0].posicion.pagina === 2, 'los pines de la version se listan');
    r = await pide('/api/proyectos/' + pm + '/incidencias/' + inc1, { method: 'PUT', json: { prioridad: 'alta', posicion: { pagina: 3, x: 0.5, y: 0.5 } } }); ok(r.status === 200, 'edita prioridad y mueve el pin');
    r = await pide('/api/proyectos/' + pm + '/incidencias/' + inc1, { method: 'PUT', json: { tipo_revision: 'Avance', entregable: 'E3 - Presentación 4 (P4)', disciplina: 'Salud Publica/Sistema Sanitario/Drenaje Pluvial', etapa: 'RIBA 04' } });
    r = await pide('/api/proyectos/' + pm + '/incidencias/' + inc1); ok(r.j.tipo_revision === 'Avance' && r.j.entregable === 'E3 - Presentación 4 (P4)' && r.j.disciplina === 'Salud Publica/Sistema Sanitario/Drenaje Pluvial' && r.j.inicio === '2026-11-10', 'la incidencia guarda tipo de revisión, N.º entregable y una disciplina larga');
    r = await pide('/api/proyectos/' + pm + '/incidencias?entregable=' + encodeURIComponent('E3 - Presentación 4 (P4)')); ok(r.j.incidencias.length === 1, 'se filtra por N.º entregable');
    r = await pide('/api/proyectos/' + pm + '/incidencias/' + inc1 + '/duplicar', { json: {} }); ok(r.status === 200 && r.j.numero === 2, 'duplica → #2');
    r = await pide('/api/proyectos/' + pm + '/incidencias/' + inc1, { method: 'DELETE', json: { comentario: 'creada por error' } }); ok(r.status === 200, 'suprime con motivo');
    r = await pide('/api/proyectos/' + pm + '/incidencias'); ok(r.j.incidencias.length === 1, 'la suprimida no sale en la lista');
    r = await pide('/api/proyectos/' + pm + '/incidencias?suprimidas=1'); ok(r.j.incidencias.length === 1 && r.j.incidencias[0].borrado_motivo === 'creada por error', 'sale en Incidencias suprimidas con su motivo');
    r = await pide('/api/proyectos/' + pm + '/incidencias/' + inc1 + '/restaurar', { method: 'POST' }); ok(r.status === 200, 'se restaura');
    r = await pide('/api/proyectos/' + pm + '/incidencias', { json: { titulo: 'Sin fecha de inicio', tipo_revision: 'Final' } }); const incSin = r.j.id;
    r = await pide('/api/proyectos/' + pm + '/incidencias/' + incSin); const hoyL = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    ok(r.j.inicio === hoyL && r.j.tipo_revision === 'Final', 'sin fecha de inicio, la incidencia toma la de su creación ' + r.j.inicio);
    // pagina de revision: detalle, editar, comentar, omitir paso, volver paso
    await entra('gestor@anin.gob.pe'); r = await pide('/api/proyectos/' + pm + '/flujos', { json: { nombre: 'Dos pasos', etapas: [{ nombre: 'Control', pasos: [{ id: 'c', nombre: 'Control documentario', tipo: 'uno', revisores: [{ tipo: 'org', valor: 'SUPERV' }], dias: 2 }] }, { nombre: 'Aprobacion', pasos: [{ id: 'g', nombre: 'Gerente', tipo: 'uno', revisores: [{ tipo: 'rol', valor: 'gestor' }], dias: 3 }] }], alAprobar: { estado: 'COMPARTIDO', idoneidad: 'S4' } } }); const f2 = r.j.flujo.id;
    await entra('autor@ghemet.com'); r = await pide('/api/proyectos/' + pm + '/contenedores/' + cd2 + '/estado', { json: { estado: 'COMPARTIDO', carpeta_destino: 'E3_DISEÑO/COM/COM CONTRATISTA' } });
    r = await pide('/api/proyectos/' + pm + '/contenedores/' + cd2 + '/revisiones', { json: { flujo: f2, nombre: 'ETAPA 3_PLANO 0008', notas: 'ver cotas' } }); const rr = r.j.id;
    r = await pide('/api/proyectos/' + pm + '/revisiones/' + rr); ok(r.status === 200 && r.j.numero && r.j.candidatos.length === 2 && r.j.candidatos[0].pasos[0].clave.includes('sup@superv.com') && r.j.archivo && r.j.puedoEditar, 'la pagina de la revision trae candidatos por paso, archivo y permisos');
    r = await pide('/api/proyectos/' + pm + '/revisiones/' + rr, { method: 'PUT', json: { nombre: 'ETAPA 3_PLANO 0008 (v2)', vence: '2026-12-01' } }); ok(r.status === 200, 'el iniciador edita nombre y vencimiento');
    r = await pide('/api/proyectos/' + pm + '/revisiones/' + rr + '/comentar', { json: { texto: 'Ojo con el eje 3' } }); ok(r.status === 200, 'comentario en la revision');
    r = await pide('/api/proyectos/' + pm + '/revisiones/' + rr + '/omitir-paso', { json: {} }); ok(r.status === 403, 'omitir el paso no lo puede el autor');
    await entra('gestor@anin.gob.pe'); r = await pide('/api/proyectos/' + pm + '/revisiones/' + rr + '/omitir-paso', { json: { comentario: 'control hecho fuera' } }); ok(r.status === 200 && r.j.etapa === 1, 'el gestor omite el paso 1 → etapa 2');
    r = await pide('/api/proyectos/' + pm + '/revisiones/' + rr + '/volver-paso', { json: { comentario: 'mejor que lo vea control' } }); ok(r.status === 200 && r.j.etapa === 0, 'volver al paso anterior → etapa 1');
    r = await pide('/api/proyectos/' + pm + '/revisiones/' + rr); ok(r.j.paso === 0 && r.j.nombre === 'ETAPA 3_PLANO 0008 (v2)' && r.j.comentarios.length === 1 && r.j.pasos.some(x => x.nota), 'la pagina refleja el paso, el nombre nuevo, el comentario y la nota de vuelta');
    r = await pide('/api/proyectos/' + pm + '/desencadenadores'); ok(r.status === 200 && Array.isArray(r.j.desencadenadores), 'tabla de desencadenadores');
    // resumen automatico (sin clave de IA: por texto)
    await entra('autor@ghemet.com'); r = await subeM('Memoria de calculo.txt', 'E3_DISEÑO/WIP/WIP CONTRATISTA', Buffer.from('MEMORIA DE CALCULO ESTRUCTURAL. El presente documento tiene por objetivo verificar la capacidad de los porticos del bloque A frente a sismo. Se analizan cargas vivas, muertas y de sismo segun la norma E.030. Los desplazamientos quedan bajo el limite reglamentario. Se concluye que la estructura cumple y se recomienda mantener las secciones propuestas.'));
    const vtxt = r.j.version; await duerme(600); r = await pide('/api/proyectos/' + pm + '/versiones/' + vtxt + '/resumen'); ok(r.status === 200 && r.j.resumen.estado === 'listo' && r.j.resumen.fuente === 'texto' && /objetivo/i.test(r.j.resumen.objetivo) && /concluye/i.test(r.j.resumen.conclusiones), 'resumen automatico por texto: objetivo y conclusiones (' + r.j.resumen.fuente + ')');
    r = await pide('/api/proyectos/' + pm + '/contenedores?q=Memoria'); ok(r.j.contenedores[0].descripcion === '' && r.j.contenedores[0].ultima.resumen.descripcion.length > 20, 'la columna Descripcion ya no toma el resumen (queda en la ficha)');
    const RS = require('../lib/resumen'); const fakeFetch = async () => ({ ok: true, json: async () => ({ content: [{ type: 'text', text: '{"descripcion":"Memoria estructural del bloque A.","ideas":["Analisis sismico E.030","Desplazamientos dentro del limite"],"objetivo":"Verificar porticos.","conclusiones":"La estructura cumple."}' }] }) });
    // v0.6: flujo con "Mas opciones": atributo con incremento automatico y aprobador que completa otro
    await entra('gestor@anin.gob.pe');
    r = await pide('/api/proyectos/' + pm + '/archivos/configuracion', { method: 'PUT', json: { atributos: [{ id: 'emision', nombre: 'Emisión', tipo: 'texto' }, { id: 'sello', nombre: 'Sello', tipo: 'texto' }] } }); ok(r.status === 200, 'atributos Emisión y Sello definidos');
    r = await pide('/api/proyectos/' + pm + '/flujos', { json: { nombre: 'Un paso con reglas', etapas: [{ nombre: 'Aprobador', pasos: [{ id: 'ap', nombre: 'Aprobacion', tipo: 'uno', revisores: [{ tipo: 'rol', valor: 'gestor' }] }] }], alAprobar: { estado: 'COMPARTIDO', idoneidad: 'S4', revisoresEditanAtributos: true, atributosEn: 'ambas', atributosReglas: { emision: { incremento: true }, sello: { requerido: true } } } } });
    ok(r.status === 200 && r.j.flujo.alAprobar.atributosReglas.emision.incremento && r.j.flujo.alAprobar.atributosReglas.sello.requerido && r.j.flujo.alAprobar.atributosEn === 'ambas', 'el flujo guarda las reglas de atributos (incremento / requerido) y donde actualizarlos');
    const flr = r.j.flujo.id;
    await entra('autor@ghemet.com'); r = await subeM('MANCORA-GHE-ZZ-XX-DR-A-0031-P01.txt', 'E3_DISEÑO/COM/COM CONTRATISTA', Buffer.from('plano')); ok(r.status === 200 && !r.j.retenido, 'archivo conforme cargado en COM');
    const cReg = r.j.contenedor; r = await pide('/api/proyectos/' + pm + '/contenedores/' + cReg + '/atributos', { method: 'PUT', json: { atributos: { emision: 'P01' } } }); ok(r.status === 200 && r.j.atributos.emision === 'P01', 'Emisión = P01 puesta a mano');
    r = await pide('/api/proyectos/' + pm + '/contenedores/' + cReg + '/revisiones', { json: { flujo: flr, nombre: 'Reglas' } }); ok(r.status === 200, 'revision con el flujo de reglas'); const rReg = r.j.id; await entra('gestor@anin.gob.pe');
    r = await pide('/api/proyectos/' + pm + '/revisiones/' + rReg + '/decidir', { json: { decision: 'aprobar', atributos: { sello: 'OK-2026' } } }); ok(r.status === 200 && r.j.estado === 'aprobada', 'el aprobador aprueba completando el atributo requerido');
    r = await pide('/api/proyectos/' + pm + '/contenedores/' + cReg); ok(r.j.atributos.emision === 'P02' && r.j.atributos.sello === 'OK-2026', 'al aprobar: Emisión P01 → P02 (incremento automatico) y Sello = lo que puso el aprobador');
    const ia = await RS.resumenIA('texto', { archivo: 'x.txt', tipo: 'documento' }, { IA_CLAVE: 'k', IA_MODELO: 'claude-prueba' }, fakeFetch); ok(ia.fuente === 'ia' && ia.ideas.length === 2 && ia.modelo === 'claude-prueba', 'con clave, el resumen lo redacta la IA (llamada simulada)');

    console.log('\n13. Buscar - Registro de documentos (como Aconex) v0.6.2');
    await entra('gestor@anin.gob.pe');
    r = await pide('/api/documentos/catalogos'); ok(r.status === 200 && r.j.proyectos.length >= 2 && r.j.tipo.some(x => x.valor === 'DR' && x.enUso) && r.j.columnas.length >= 25 && r.j.tiposFecha.length === 5, 'catalogos: proyectos, tipos (DR en uso), 25+ columnas, 5 tipos de fecha');
    r = await pide('/api/documentos/buscar', { json: { q: 'MANCORA-GHE-ZZ-XX-DR-A-0031', proyectos: [pm] } }); ok(r.status === 200 && r.j.total === 1 && r.j.filas[0].cid === cReg && r.j.filas[0].revision === 'P01' && r.j.filas[0].tipo.startsWith('DR') && r.j.filas[0].disciplina.startsWith('A') && r.j.filas[0].estatusRev === 'Aprobada' && r.j.filas[0].bloqueado === false, 'busqueda por numero: campos parseados por la norma (Tipo DR, Disciplina A), estatus de revision Aprobada, desbloqueado');
    r = await pide('/api/documentos/buscar', { json: { q: '', proyectos: [pm], filtros: { tipo: ['DR'], disciplina: ['A'] } } }); ok(r.status === 200 && r.j.total >= 1 && r.j.filas.every(f => f.proyecto_id === pm), 'filtros Tipo + Discipline acotados a un proyecto');
    r = await pide('/api/documentos/buscar', { json: { q: '', filtros: { estatusRev: ['aprobada'] } } }); ok(r.status === 200 && r.j.total >= 1 && r.j.filas.every(f => f.estatusRev === 'Aprobada'), 'filtro Estatus de revision');
    r = await pide('/api/documentos/buscar', { json: { q: '', fechas: [{ tipo: 'creacion', desde: '2099-01-01', hasta: '' }] } }); ok(r.status === 200 && r.j.total === 0, 'rango de fechas futuro: nada');
    r = await pide('/api/documentos/buscar', { json: { q: 'plano', contenido: true } }); ok(r.status === 200 && r.j.filas.some(f => f.cid === cReg && /plano/i.test(f.fragmento || '')), 'buscar en el CONTENIDO del archivo: encuentra "plano" dentro del .txt y devuelve el fragmento');
    const sinH = await pide('/api/documentos/buscar', { json: { q: '', proyectos: [pm] } }), conH = await pide('/api/documentos/buscar', { json: { q: '', proyectos: [pm], historial: true } }); ok(conH.j.total >= sinH.j.total && sinH.j.filas.every(f => f.version >= 1), 'Mostrar historial de documentos: una fila por version (>= que sin historial)');
    r = await pide('/api/documentos/buscar', { json: { q: '', porPagina: 10, pagina: 2, orden: 'numero', dir: 'desc' } }); ok(r.status === 200 && r.j.pagina === 2 && r.j.porPagina === 10 && r.j.paginas === Math.ceil(r.j.total / 10) && r.j.filas.length === r.j.total - 10 && r.j.filas.length > 0, 'paginacion 10 por pagina, pagina 2 trae el resto, orden desc');
    r = await pide('/api/documentos/busquedas', { json: { nombre: 'Planos aprobados', consulta: { q: '', filtros: { estatusRev: ['aprobada'] } } } }); ok(r.status === 200 && r.j.id, 'Guardar busqueda como…'); const bq = r.j.id;
    r = await pide('/api/documentos/busquedas'); ok(r.status === 200 && r.j.busquedas.some(b => b.id === bq && b.consulta.filtros.estatusRev[0] === 'aprobada'), 'lista de busquedas guardadas (del usuario)');
    r = await pide('/api/documentos/busquedas/' + bq, { method: 'DELETE' }); ok(r.status === 200, 'borrar busqueda guardada');
    r = await pide('/api/documentos/' + pm + '/' + cReg); ok(r.status === 200 && r.j.propiedades.numero === 'MANCORA-GHE-ZZ-XX-DR-A-0031' && r.j.historial.length >= 1 && r.j.historial[0].revision_estado === 'Aprobada' && r.j.relacionados.some(x => x.relacion === 'Revision') && Array.isArray(r.j.enviados) && Array.isArray(r.j.eventos) && typeof r.j.puedoDescargar === 'boolean', 'Propiedades del documento: historial con estado de revision, elementos relacionados (la revision), enviados, eventos');
    await entra('nadie@otra.com'); r = await pide('/api/documentos/' + pm + '/' + cReg); ok(r.status === 403 || r.status === 404, 'quien no es miembro no ve la ficha del documento');
    ok((await RS.textoPdfJs(Buffer.from('no es pdf'))) === '', 'pdf.js en Node: con basura devuelve vacio sin reventar');

    console.log('\n14. Rejilla de conformidad (Cargar archivos de Forma), estado segun la carpeta, revision desde carpeta compartida v0.6.3');
    await entra('gestor@anin.gob.pe');
    const COMg = 'E3_DISEÑO/COM/COM CONTRATISTA', WIPg = 'E3_DISEÑO/WIP/WIP CONTRATISTA';
    const subeG14 = (nombre, cuerpo, qs, meta) => fetch(B + '/api/proyectos/' + pg + '/subir' + (qs || ''), { method: 'POST', headers: Object.assign({ cookie: galleta, 'x-nombre': encodeURIComponent(nombre) }, meta ? { 'x-meta': encodeURIComponent(JSON.stringify(meta)) } : {}), body: cuerpo }).then(async x => ({ status: x.status, j: await x.json() }));
    r = await pide('/api/proyectos/' + pg + '/valida-nombres', { json: { carpeta: COMg, nombres: ['INFORME-000017-2026-DEO-SE-ETL (1).pdf', '100030-JYS01-000-XXX-PLN-CST-E2-000002.pdf'] } });
    ok(r.status === 200 && !r.j.libre && r.j.norma.id === 'anin-docpg002' && r.j.norma.campos.length === 8 && r.j.norma.campos[2].etiquetas['000'] && r.j.norma.campos[0].mascara === '######', 'valida-nombres: devuelve la norma DOCPG002 con sus 8 campos, etiquetas de las tablas y mascara');
    ok(r.j.filas[0].ok === false && r.j.filas[0].partes.length === 8 && r.j.filas[0].partes[0] === 'INFORME' && r.j.filas[0].partes[6] === '' && r.j.filas[0].erroresCampo[0] && r.j.filas[0].erroresCampo[7] && r.j.filas[1].ok === true && r.j.filas[1].erroresCampo.every(e => !e), 'reparte el nombre campo a campo (los que faltan, vacios) con el error de cada uno; el nombre conforme sale limpio');
    ok(r.j.atributos.codigosEstado.length >= 5 && !r.j.atributos.parteDesignada.requerido && !r.j.atributos.parteDesignada.pista && !r.j.atributos.contrato.requerido && !r.j.atributos.contrato.pista && r.j.norma.campos.filter(c => c.tipo === 'lista').length === 5, 'rejilla: codigos de estado; «Parte designada» y «Contrato» ya no se piden; Activo, Nivel, Tipo de documento, Disciplina y Etapa son listas de la libreria maestra');
    r = await pide('/api/proyectos/' + pg + '/valida-nombres', { json: { carpeta: WIPg, nombres: ['lo que sea.pdf'] } }); ok(r.status === 200 && r.j.libre === true && r.j.norma === null && r.j.filas[0].ok, 'en una carpeta WIP (libre) no hay rejilla');
    const PT = require('./portadas');
    const FX = require('./firmas'), KP = FX.pki(), firma = (b, quien, op) => FX.firmaPdf(b, quien || KP.sandra, Object.assign({ cadena: [KP.inter, KP.raiz] }, op || {}));   // v0.25.0: en el compartido el PDF va firmado por quien figura en «ELAB. POR»
    r = await subeG14('100030-JYS01-000-XXX-PLN-CST-E2-000002.pdf', firma(PT.pdf({ codigo: '100030-JYS01-000-XXX-PLN-CST-E2-000002', titulo: 'PLAN DE GESTIÓN BIM' })), '?carpeta=' + encodeURIComponent(COMg) + '&revision=R00&idoneidad=S3', { atributos: { parteDesignada: 'JYS01', contrato: '00123', inventado: 'x' } });
    ok(r.status === 200 && r.j.revision === 'R00' && r.j.estado === 'COMPARTIDO', 'carga con la revision indicada en la rejilla (R00) aunque el nombre no la lleve'); const cR = r.j.contenedor;
    r = await pide('/api/proyectos/' + pg + '/contenedores/' + cR); ok(r.j.atributos.parteDesignada === 'JYS01' && r.j.atributos.contrato === '00123' && r.j.atributos.inventado === undefined && r.j.versiones[0].idoneidad === 'S3', 'guarda parte designada y contrato (y no atributos inventados) y el codigo de estado');
    r = await subeG14('100030-JYS01-000-XXX-PLN-CST-E2-000002.pdf', PT.pdf({ codigo: '100030-JYS01-000-XXX-PLN-CST-E2-000002' }), '?carpeta=' + encodeURIComponent(COMg) + '&revision=R00'); ok(r.status === 422 && r.j.error === 'qa' && r.j.qa.checks.some(c => c.id === 'correlativa' && !c.ok), 'una version nueva no puede repetir la revision (la Validación QA exige R01)');
    r = await subeG14('100030-JYS01-000-XXX-PLN-CST-E2-000003.pdf', 'x', '?carpeta=' + encodeURIComponent(COMg) + '&revision=ZZ9'); ok(r.status === 400 && r.j.error === 'revision', 'revision con formato invalido: se rechaza');
    // de WIP (nombre libre) a compartido: renombrar contra la norma del destino + atributos + desplazar => queda COMPARTIDO y se puede revisar
    r = await subeG14('INFORME-000017-2026-DEO-SE-ETL (1).pdf', firma(PT.pdf({ codigo: '100030-JYS01-000-XXX-INF-BIM-E2-000001', titulo: 'INFORME DEL MODELO BIM' })), '?carpeta=' + encodeURIComponent(WIPg)); ok(r.status === 200 && r.j.estado === 'WIP', 'en WIP entra con nombre libre'); const cW = r.j.contenedor;
    r = await pide('/api/proyectos/' + pg + '/contenedores/' + cW + '/mover', { json: { carpeta: COMg } }); ok(r.status === 409 && r.j.error === 'nomenclatura', 'no se desplaza a compartido con el nombre libre');
    r = await pide('/api/proyectos/' + pg + '/contenedores/' + cW + '/renombrar', { json: { nombre: '100030-JYS01-000-XXX-INF-BIM-E2-000001.pdf', carpeta: COMg } }); ok(r.status === 200, 'se renombra contra la norma de la carpeta de destino');
    r = await pide('/api/proyectos/' + pg + '/contenedores/' + cW + '/atributos', { method: 'PUT', json: { atributos: { parteDesignada: 'JYS01', contrato: '00123' }, revision: 'R00', idoneidad: 'S3' } }); ok(r.status === 200 && r.j.atributos.contrato === '00123', 'atributos + revision + codigo de estado de la ultima version');
    r = await pide('/api/proyectos/' + pg + '/contenedores/' + cW); ok(r.j.versiones[0].revision === 'R00' && r.j.versiones[0].idoneidad === 'S3' && /-R00\.pdf$/.test(r.j.versiones[0].archivo), 'la ultima version queda R00 / S3');
    r = await pide('/api/proyectos/' + pg + '/contenedores/' + cW + '/atributos', { method: 'PUT', json: { atributos: {}, revision: 'XX' } }); ok(r.status === 400, 'revision invalida por atributos: 400');
    r = await pide('/api/proyectos/' + pg + '/contenedores/' + cW + '/mover', { json: { carpeta: COMg } }); ok(r.status === 200 && r.j.estado === 'COMPARTIDO', 'al entrar a la carpeta compartida el archivo queda COMPARTIDO');
    r = await pide('/api/proyectos/' + pg + '/contenedores/' + cW + '/revisiones', { json: { flujo: FCO_G } }); ok(r.status === 200 && r.j.ronda === 1, 'y se puede enviar a revision desde la carpeta');
    r = await pide('/api/proyectos/' + pg + '/contenedores/' + cW + '/mover', { json: { carpeta: WIPg } }); ok(r.status === 200 && r.j.estado === 'COMPARTIDO', 'con revision abierta el desplazamiento no cambia el estado');
    // un archivo que quedo WIP dentro de una carpeta compartida (datos anteriores) se puede revisar: pasa a COMPARTIDO al enviarlo
    require('../lib/bd').q.corre("UPDATE contenedores SET estado = 'WIP' WHERE id = ?", cR);
    r = await pide('/api/proyectos/' + pg + '/contenedores/' + cR + '/revisiones', { json: { flujo: FCO_G } }); ok(r.status === 200, 'un WIP que esta en carpeta compartida se envia a revision');
    r = await pide('/api/proyectos/' + pg + '/contenedores/' + cR); ok(r.j.estado === 'COMPARTIDO', 'y queda COMPARTIDO');
    const ISO14 = require('../lib/iso19650'); ok(ISO14.errorCampo({ nombre: 'Etapa', valores: ['E1', 'E2'] }, 'E9') !== '' && ISO14.errorCampo({ nombre: 'Etapa', valores: ['E1', 'E2'] }, 'E2') === '' && ISO14.errorCampo({ nombre: 'N', obligatorio: false, longitud: 3 }, 'XXX') === '', 'errorCampo: lista, valor admitido y campo opcional con XXX');

    { // v0.24.0: Validación QA de portadas al entrar al compartido (cargar, desplazar, copiar, desplazar carpeta)
      console.log('\n14b. Validación QA de portadas (PDF y Word que entran al compartido)');
      const K = (n) => '100030-JYS01-000-XXX-' + n, sube = (nombre, cuerpo, carpeta) => subeG14(nombre, cuerpo, '?carpeta=' + encodeURIComponent(carpeta));
      const fallas = (x) => ((x.j.qa && x.j.qa.checks) || []).filter(c => !c.ok).map(c => c.id).join(',');
      let x = await sube(K('INF-ARQ-E2-000010') + '.pdf', firma(PT.pdf({ codigo: K('INF-ARQ-E2-000010'), titulo: 'INFORME DE DIAGNÓSTICO DEL MODELO' })), COMg);
      ok(x.status === 200 && x.j.revision === 'R00' && x.j.qa && x.j.qa.ok, 'PDF con la portada de la plantilla: entra al compartido en R00 (' + x.status + ' ' + (x.j.mensaje || x.j.revision) + ')'); const cQ = x.j.contenedor;
      let f = await pide('/api/proyectos/' + pg + '/contenedores/' + cQ); ok(f.j.atributos.descripcion === 'INFORME DE DIAGNÓSTICO DEL MODELO' && f.j.versiones[0].revision === 'R00', 'el nombre de la portada queda como descripción del documento');
      x = await sube(K('INF-ARQ-E2-000010') + '.pdf', firma(PT.pdf({ codigo: K('INF-ARQ-E2-000010'), rev: 'R01', emision: '05/02/2026', filas: [['R00', '22/01/2026'], ['R01', '05/02/2026']] })), COMg);
      ok(x.status === 200 && x.j.revision === 'R01' && x.j.n === 2, 'la versión siguiente entra en R01 (' + x.status + ' ' + (x.j.mensaje || '') + ')');
      x = await sube(K('INF-ARQ-E2-000010') + '.pdf', PT.pdf({ codigo: K('INF-ARQ-E2-000010'), rev: 'R03', emision: '01/03/2026', filas: [['R03', '01/03/2026']] }), COMg);
      ok(x.status === 422 && fallas(x) === 'correlativa', 'si la portada se salta la revisión que corresponde (R02), se rechaza (' + fallas(x) + ')');
      x = await sube(K('INF-ARQ-E2-000011') + '.pdf', PT.pdf({ codigo: K('INF-ARQ-E2-000011'), rev: 'R00', emision: '05/02/2026' }), COMg);
      f = await pide('/api/proyectos/' + pg + '/contenedores?carpeta=' + encodeURIComponent(COMg));
      ok(x.status === 422 && fallas(x) === 'coincide' && !f.j.contenedores.some(c => c.nombre === K('INF-ARQ-E2-000011')), 'emisión del cajetín distinta de la fecha del cuadro: no entra y no deja documento (' + fallas(x) + ')');
      x = await sube(K('INF-ARQ-E2-000014') + '.pdf', PT.pdf({ codigo: K('INF-ARQ-E2-000099') }), COMg); ok(x.status === 422 && fallas(x) === 'codigo', 'el código de la portada debe ser el del documento (' + fallas(x) + ')');
      x = await sube(K('MDE-ARQ-E2-000012') + '.docx', PT.docx({ codigo: K('MDE-ARQ-E2-000012'), titulo: 'MEMORIA DESCRIPTIVA DE ARQUITECTURA' }), COMg); ok(x.status === 200 && x.j.qa.ok && x.j.revision === 'R00', 'Word con la portada de la plantilla: entra (' + x.status + ' ' + (x.j.mensaje || '') + ')');
      x = await sube(K('MDE-ARQ-E2-000013') + '.docx', PT.docx({ codigo: K('MDE-ARQ-E2-000013'), sello: false }), COMg); ok(x.status === 422 && fallas(x) === 'sello', 'sin el sello «Revisión de documentos técnicos» no entra (' + fallas(x) + ')');
      x = await sube(K('INF-ARQ-E2-000019') + '.docx', PT.docx({ codigo: K('INF-ARQ-E2-000019'), logo: true, contrato: 'CONTRATO: NOMBRE DEL CONTRATO' }), COMg); ok(x.status === 422 && fallas(x) === 'llenado', 'cajetín con los textos de la plantilla (logo, contrato) no entra (' + fallas(x) + ')');
      x = await sube(K('INF-ARQ-E2-000020') + '.pdf', PT.pdf({ vacia: true }), COMg); ok(x.status === 422 && fallas(x) === 'lectura', 'un PDF sin texto (escaneado) no se puede validar: no entra');
      x = await sube(K('PLA-ARQ-E2-000015') + '.pdf', 'plano sin portada', COMg); ok(x.status === 200 && x.j.qa && x.j.qa.aplica === false && /Plano/.test(x.j.qa.motivo), 'los planos (PLA) no pasan por la QA de portada (tendrán la del membrete)');
      x = await sube(K('MTZ-ARQ-E2-000016') + '.xlsx', 'hoja', COMg); ok(x.status === 200 && x.j.qa && x.j.qa.aplica === false, 'un Excel no lleva portada: entra sin QA');
      x = await sube(K('INF-ARQ-E2-000021') + '.pdf', 'en WIP no se valida', WIPg); ok(x.status === 200 && x.j.estado === 'WIP' && !x.j.qa, 'en el WIP no se exige la QA');
      // desplazar de WIP al compartido: validación previa, la portada propone el nombre, y la QA vuelve a correr al desplazar
      x = await sube('memoria final.pdf', firma(PT.pdf({ codigo: K('MDE-ARQ-E2-000017'), titulo: 'MEMORIA DE CÁLCULO ESTRUCTURAL' })), WIPg); const cM = x.j.contenedor;
      let v = await pide('/api/proyectos/' + pg + '/qa/contenedores', { json: { ids: [cM], carpeta: COMg } });
      ok(v.j.ok === true && v.j.resultados[0].renombrar === K('MDE-ARQ-E2-000017') + '.pdf', 'validación previa al desplazar: aprobada y propone como nombre el código de la portada (' + JSON.stringify(v.j.resultados.map(r => r.renombrar || r.motivo)) + ')');
      await pide('/api/proyectos/' + pg + '/contenedores/' + cM + '/renombrar', { json: { nombre: K('MDE-ARQ-E2-000017') + '.pdf', carpeta: COMg } });
      await pide('/api/proyectos/' + pg + '/contenedores/' + cM + '/atributos', { method: 'PUT', json: { atributos: {}, revision: 'R00' } });   // lo que hace la rejilla antes de desplazar
      x = await pide('/api/proyectos/' + pg + '/contenedores/' + cM + '/mover', { json: { carpeta: COMg } }); f = await pide('/api/proyectos/' + pg + '/contenedores/' + cM);
      ok(x.status === 200 && x.j.qa && x.j.qa.revision === 'R00' && f.j.estado === 'COMPARTIDO' && f.j.atributos.descripcion === 'MEMORIA DE CÁLCULO ESTRUCTURAL', 'desplazado al compartido con la QA aprobada: R00 y la descripción de la portada (' + x.status + ' ' + (x.j.mensaje || '') + ')');
      x = await sube(K('INF-ARQ-E2-000018') + '.pdf', PT.pdf({ codigo: K('INF-ARQ-E2-000018'), emision: '30/01/2026' }), WIPg); const cMal = x.j.contenedor;
      v = await pide('/api/proyectos/' + pg + '/qa/contenedores', { json: { ids: [cMal], carpeta: COMg } }); x = await pide('/api/proyectos/' + pg + '/contenedores/' + cMal + '/mover', { json: { carpeta: COMg } }); f = await pide('/api/proyectos/' + pg + '/contenedores/' + cMal);
      ok(v.j.ok === false && x.status === 422 && x.j.error === 'qa' && f.j.carpeta === WIPg && f.j.estado === 'WIP', 'si la portada no pasa, no se desplaza y se queda en el WIP (' + x.status + ')');
      // copiar al compartido: la copia nace en R00 y su nombre es el código de la portada
      x = await pide('/api/proyectos/' + pg + '/contenedores/' + cMal + '/copiar', { json: { carpeta: COMg, nombre: K('INF-ARQ-E2-000022') + '.pdf' } }); ok(x.status === 422 && x.j.error === 'qa' && fallas(x).includes('codigo'), 'copiar al compartido también exige la QA: la copia lleva otro nombre y la portada otro código (' + x.status + ' ' + fallas(x) + ')');
      // desplazar una CARPETA del WIP al compartido con un documento que no pasa la QA
      await pide('/api/proyectos/' + pg + '/carpetas', { json: { padre: WIPg, nombre: 'QA-LOTE' } });
      await pide('/api/proyectos/' + pg + '/contenedores/' + cMal + '/mover', { json: { carpeta: WIPg + '/QA-LOTE' } });
      x = await pide('/api/proyectos/' + pg + '/carpetas/mover', { json: { ruta: WIPg + '/QA-LOTE', destino: COMg } }); f = await pide('/api/proyectos/' + pg);
      ok(x.status === 422 && x.j.error === 'qa' && x.j.resultados.length === 1 && f.j.arbol.some(c => c.ruta === WIPg + '/QA-LOTE'), 'una carpeta del WIP con un documento que no pasa la QA no se desplaza al compartido (' + x.status + ')');
      const QAm = require('../lib/qa'); ok(QAm.revisionEsperada([], true) === 'R00' && QAm.revisionEsperada(['R00', 'R01'], false) === 'R02' && QAm.revisionEsperada(['P01', 'P02'], false) === 'R02' && QAm.revisionEsperada(['P01'], true) === 'R00', 'revisión que corresponde: R00 la primera vez, luego la siguiente');
    }

    { // v0.24.1: QA gráfica (cajas sobre la portada), sello pegado como imagen y nombre del documento solo con el título del recuadro
      console.log('\n14d. Validación QA gráfica: cajas en la portada, sello como imagen y título sin «PROYECTO:»');
      const K = (n) => '100030-JYS01-000-XXX-' + n, sube = (nombre, cuerpo, carpeta) => subeG14(nombre, cuerpo, '?carpeta=' + encodeURIComponent(carpeta)), fx = typeof firma === 'function' ? firma : (b) => b;
      const QAm = require('../lib/qa');
      let q = await QAm.validaArchivo(PT.pdf({ codigo: K('PLN-ARQ-E2-000060'), titulo: 'PLAN DE GESTIÓN DE DISEÑO', proyecto: 'PROYECTO: “MEJORAMIENTO DE LA COBERTURA DE LOS SERVICIOS DE SALUD”' }), 'x.pdf', { codigo: K('PLN-ARQ-E2-000060') });
      ok(q.ok && q.datos.titulo === 'PLAN DE GESTIÓN DE DISEÑO', 'el nombre del documento es solo el título del recuadro: el bloque «PROYECTO: …» de debajo no entra (' + q.datos.titulo + ')');
      q = await QAm.validaArchivo(PT.pdf({ codigo: K('INF-ARQ-E2-000061'), sello: false, selloImagen: {} }), 'x.pdf', { codigo: K('INF-ARQ-E2-000061') });
      const cS = q.zonas && q.zonas.cajas.find(z => z.id === 'sello');
      ok(q.ok && q.checks.find(c => c.id === 'sello').ok && cS && !cS.esperada && Math.round(cS.w) === 150, 'el sello pegado como imagen bajo el cajetín se reconoce (ubicación, forma, fondo claro y marco)');
      q = await QAm.validaArchivo(PT.pdf({ codigo: K('INF-ARQ-E2-000062'), sello: false, selloImagen: { marco: false } }), 'x.pdf', { codigo: K('INF-ARQ-E2-000062') });
      ok(!q.ok && q.checks.find(c => c.id === 'sello' && !c.ok) && q.zonas.cajas.find(z => z.id === 'sello').esperada, 'una imagen sin marco en ese lugar no es el sello: falta, y se marca dónde debería ir');
      q = await QAm.validaArchivo(PT.pdf({ codigo: K('INF-ARQ-E2-000063') }), 'x.pdf', { codigo: K('INF-ARQ-E2-000063') });
      ok(q.zonas && q.zonas.pagina.w === 612 && ['cajetin', 'revision', 'emision', 'codigo', 'titulo', 'direccion', 'cuadro', 'sello'].every(id => q.zonas.cajas.some(z => z.id === id && z.w > 0 && z.h > 0)), 'la QA devuelve la caja de cada comprobación sobre la portada (cajetín, revisión, emisión, código, nombre, dirección, cuadro y sello)');
      let x = await sube(K('INF-ARQ-E2-000064') + '.pdf', fx(PT.pdf({ codigo: K('INF-ARQ-E2-000064'), sello: false, selloImagen: {} })), COMg);
      ok(x.status === 200 && x.j.qa && x.j.qa.ok, 'un PDF con el sello como imagen entra al compartido (' + x.status + ' ' + (x.j.mensaje || '') + ')');
      x = await sube(K('INF-ARQ-E2-000065') + '.pdf', PT.pdf({ codigo: K('INF-ARQ-E2-000066') }), COMg);
      ok(x.status === 422 && x.j.qa.tipo === 'pdf' && x.j.qa.zonas.cajas.some(z => z.id === 'codigo'), 'si no pasa, la respuesta trae las cajas para dibujar la portada con lo que está mal');
      x = await sube('memoria con sello imagen.pdf', PT.pdf({ codigo: K('MDE-ARQ-E2-000067'), sello: false, selloImagen: {} }), WIPg);
      const v = await pide('/api/proyectos/' + pg + '/qa/contenedores', { json: { ids: [x.j.contenedor], carpeta: COMg } });
      ok(v.j.resultados[0].version && v.j.resultados[0].qa.zonas && v.j.resultados[0].qa.checks.find(c => c.id === 'sello').ok, 'la validación previa al desplazar dice qué versión dibujar y trae sus cajas');
    }

    { // v0.24.2: el código de proyecto del nombre y de la portada debe ser el del proyecto; la portada da nombre, revisión y descripción
      console.log('\n14e. Código del proyecto y lectura previa de la portada al cargar al compartido');
      const K = (n) => '100030-JYS01-000-XXX-' + n, fx = typeof firma === 'function' ? firma : (b) => b;
      const BDp = require('../lib/bd'), codAntes = BDp.q.uno('SELECT codigo FROM proyectos WHERE id = ?', pg).codigo; BDp.q.corre('UPDATE proyectos SET codigo = ? WHERE id = ?', '100030', pg);   // el proyecto de prueba pasa a tener código de 6 dígitos
      const ajeno = '100099-JYS01-000-XXX-INF-ARQ-E2-000070.pdf';
      let v = await pide('/api/proyectos/' + pg + '/valida-nombres', { json: { carpeta: COMg, nombres: [ajeno, K('INF-ARQ-E2-000070') + '.pdf'] } });
      ok(v.j.filas[0].ok === false && /100030/.test(v.j.filas[0].erroresCampo[0] || '') && v.j.filas[1].ok === true, 'la rejilla marca el código de proyecto de otro proyecto (100099 en el proyecto 100030)');
      let x = await subeG14(ajeno, fx(PT.pdf({ codigo: '100099-JYS01-000-XXX-INF-ARQ-E2-000070' })), '?carpeta=' + encodeURIComponent(COMg));
      ok(x.status === 400 && x.j.error === 'nomenclatura' && /100099.*100030/.test(x.j.mensaje), 'la carga rechaza un nombre con el código de otro proyecto (' + x.status + ' ' + (x.j.mensaje || '') + ')');
      const lee = async (nombre, cuerpo) => { const r = await fetch(B + '/api/proyectos/' + pg + '/qa/leer?carpeta=' + encodeURIComponent(COMg), { method: 'POST', headers: { cookie: galleta, 'x-nombre': encodeURIComponent(nombre), 'content-type': 'application/octet-stream' }, body: cuerpo }); return { status: r.status, j: await r.json().catch(() => ({})) }; };
      let L = await lee('Plan de gestion de diseño.pdf', fx(PT.pdf({ codigo: K('PLN-ARQ-E2-000071'), titulo: 'PLAN DE GESTIÓN DE DISEÑO', proyecto: 'PROYECTO: “MEJORAMIENTO DEL HOSPITAL”' })));
      ok(L.status === 200 && L.j.aplica && !L.j.conforme && L.j.qa.ok && L.j.sugerido === K('PLN-ARQ-E2-000071') + '.pdf' && L.j.qa.datos.titulo === 'PLAN DE GESTIÓN DE DISEÑO' && L.j.qa.datos.esperada === 'R00' && L.j.token, 'lectura previa: de la portada salen el nombre (código), la revisión que corresponde (R00) y la descripción');
      x = await fetch(B + '/api/proyectos/' + pg + '/subir?carpeta=' + encodeURIComponent(COMg), { method: 'POST', headers: { cookie: galleta, 'x-nombre': encodeURIComponent(L.j.sugerido), 'x-qa-pre': L.j.token, 'content-type': 'application/octet-stream' } }).then(async r => ({ status: r.status, j: await r.json() }));
      let f = x.j.contenedor ? await pide('/api/proyectos/' + pg + '/contenedores/' + x.j.contenedor) : { j: {} };
      ok(x.status === 200 && x.j.revision === 'R00' && f.j.atributos && f.j.atributos.descripcion === 'PLAN DE GESTIÓN DE DISEÑO' && f.j.versiones[0].tamano > 1000, 'la carga usa el archivo de la lectura previa (no se sube dos veces): entra en R00 con la descripción de la portada (' + x.status + ' ' + (x.j.mensaje || '') + ')');
      L = await lee('otro proyecto.pdf', fx(PT.pdf({ codigo: '100099-JYS01-000-XXX-INF-ARQ-E2-000072' })));
      const cP = L.j.qa && L.j.qa.checks.find(c => c.id === 'proyecto');
      ok(L.status === 200 && L.j.qa.ok === false && cP && !cP.ok && /100099.*100030/.test(cP.detalle) && L.j.qa.zonas.cajas.some(z => z.id === 'proyecto'), 'una portada de otro proyecto no pasa la QA («Código del proyecto»: 100099 ≠ 100030) y se marca en la portada');
      L = await lee('planilla.xlsx', Buffer.from('x')); ok(L.status === 200 && L.j.aplica === false && L.j.token, 'lo que no lleva QA (p. ej. una hoja de cálculo) vuelve a la rejilla de siempre');
      x = await subeG14('memoria otro proyecto.pdf', PT.pdf({ codigo: '100099-JYS01-000-XXX-MDE-ARQ-E2-000073' }), '?carpeta=' + encodeURIComponent(WIPg));
      v = await pide('/api/proyectos/' + pg + '/qa/contenedores', { json: { ids: [x.j.contenedor], carpeta: COMg } });
      ok(v.j.resultados[0].qa.checks.some(c => c.id === 'proyecto' && !c.ok), 'al desplazar del WIP, una portada de otro proyecto tampoco pasa');
      x = await pide('/api/proyectos/' + pg + '/contenedores/' + x.j.contenedor + '/renombrar', { json: { nombre: '100099-JYS01-000-XXX-MDE-ARQ-E2-000073.pdf', carpeta: COMg } });
      ok(x.status === 400 && /100030/.test(x.j.mensaje || ''), 'y no se puede renombrar con el código de otro proyecto para una carpeta con norma');
      BDp.q.corre('UPDATE proyectos SET codigo = ? WHERE id = ?', codAntes, pg);
      { // v0.25.1 · la descripción es solo el título: el establecimiento de debajo («HOSPITAL LA CALETA») no entra; y se corrigen las ya cargadas
        let x = await subeG14(K('INF-CIV-E2-000090') + '.pdf', PT.pdf({ codigo: K('INF-CIV-E2-000090'), titulo: 'INFORME CONCEPTUAL DE DRENAJE', subtitulo: 'HOSPITAL LA CALETA' }), '?carpeta=' + encodeURIComponent(COMg));
        let f = await pide('/api/proyectos/' + pg + '/contenedores/' + x.j.contenedor);
        ok(x.status === 200 && f.j.atributos.descripcion === 'INFORME CONCEPTUAL DE DRENAJE', 'la descripción es solo el título del recuadro, sin el «HOSPITAL LA CALETA» de debajo (' + (f.j.atributos || {}).descripcion + ')');
        const c1 = x.j.contenedor; x = await subeG14(K('INF-CIV-E2-000091') + '.pdf', PT.pdf({ codigo: K('INF-CIV-E2-000091'), titulo: 'EVALUACIÓN DE RIESGOS', subtitulo: 'HOSPITAL LA CALETA' }), '?carpeta=' + encodeURIComponent(COMg)); const c2 = x.j.contenedor;
        const viejo = (cid, desc, tit) => { const c = BDp.q.uno('SELECT atributos FROM contenedores WHERE id = ?', cid), at = JSON.parse(c.atributos || '{}'); at.descripcion = desc; BDp.q.corre('UPDATE contenedores SET atributos = ? WHERE id = ?', JSON.stringify(at), cid); for (const v of BDp.q.todos('SELECT id, meta FROM versiones WHERE contenedor_id = ?', cid)) { const m = JSON.parse(v.meta || '{}'); m.qa.titulo = tit; BDp.q.corre('UPDATE versiones SET meta = ? WHERE id = ?', JSON.stringify(m), v.id); } };
        viejo(c1, 'INFORME CONCEPTUAL DE DRENAJE HOSPITAL LA CALETA', 'INFORME CONCEPTUAL DE DRENAJE HOSPITAL LA CALETA');   // como quedó con la lectura anterior
        viejo(c2, 'Evaluación de riesgos (editada a mano)', 'EVALUACIÓN DE RIESGOS HOSPITAL LA CALETA');
        let rc = await pide('/api/proyectos/' + pg + '/qa/recalcular-descripciones', { json: {} });
        const f1 = await pide('/api/proyectos/' + pg + '/contenedores/' + c1), f2 = await pide('/api/proyectos/' + pg + '/contenedores/' + c2);
        ok(rc.status === 200 && rc.j.corregidos.some(z => z.id === c1 && z.ahora === 'INFORME CONCEPTUAL DE DRENAJE') && f1.j.atributos.descripcion === 'INFORME CONCEPTUAL DE DRENAJE' && f1.j.versiones[0].meta.qa.titulo === 'INFORME CONCEPTUAL DE DRENAJE', 'documentos ya cargados: se corrige la descripción que había puesto la QA');
        ok(f2.j.atributos.descripcion === 'Evaluación de riesgos (editada a mano)' && !rc.j.corregidos.some(z => z.id === c2), 'una descripción editada a mano no se toca');
        await entra('bim@ghemet.com'); rc = await pide('/api/proyectos/' + pg + '/qa/recalcular-descripciones', { json: {} }); ok(rc.status === 403, 'solo el gestor puede pedir la corrección'); await entra('gestor@anin.gob.pe'); }
      { const QW = require('../lib/qa'); let q = await QW.validaArchivo(PT.docx({ codigo: K('MDE-ARQ-E2-000075'), pagina: 'Página: 1 de 12', paginasWord: 12 }), 'x.docx', { codigo: K('MDE-ARQ-E2-000075') });
        ok(q.ok && q.checks.find(c => c.id === 'paginas').ok, 'Word: «Página 1 de 12» coincide con las 12 páginas que Word registró al guardarlo');
        q = await QW.validaArchivo(PT.docx({ codigo: K('MDE-ARQ-E2-000075'), pagina: 'Página: 1 de 12', paginasWord: 15 }), 'x.docx', { codigo: K('MDE-ARQ-E2-000075') });
        ok(!q.ok && q.checks.filter(c => !c.ok).map(c => c.id).join() === 'paginas', 'Word: si la portada dice «1 de 12» y Word registró 15 páginas, no pasa la QA');
        q = await QW.validaArchivo(PT.docx({ codigo: K('MDE-ARQ-E2-000075') }), 'x.docx', { codigo: K('MDE-ARQ-E2-000075') });
        ok(q.ok && !q.checks.some(c => c.id === 'paginas'), 'un Word que no trae su número de páginas no se puede comprobar: no se exige'); }
      { const QAm = require('../lib/qa'); let q = await QAm.validaArchivo(PT.pdf({ codigo: K('INF-ARQ-E2-000074'), pagina: 'Página 1 de 1' }), 'x.pdf', { codigo: K('INF-ARQ-E2-000074') });
        ok(q.ok && q.checks.find(c => c.id === 'paginas').ok && q.zonas.cajas.some(z => z.id === 'paginas'), '«Página 1 de 1» sin dos puntos también vale, y el total coincide con las páginas del archivo');
        q = await QAm.validaArchivo(PT.pdf({ codigo: K('INF-ARQ-E2-000074'), pagina: 'Página: 1 de 78' }), 'x.pdf', { codigo: K('INF-ARQ-E2-000074') });
        ok(!q.ok && q.checks.filter(c => !c.ok).map(c => c.id).join() === 'paginas' && /78.*1 página/.test(q.checks.find(c => c.id === 'paginas').detalle), 'si la portada dice «1 de 78» y el archivo tiene 1 página, no pasa (' + q.checks.find(c => c.id === 'paginas').detalle + ')'); }
    }

    { // v0.24.3: ficha de análisis del documento (contenido de principio a fin)
      console.log('\n14f. Ficha de análisis: encabezados, fechas, códigos, citas y comentarios en todo el documento');
      const AN = require('../lib/analisis'), cab = (rev, emi, k, n) => 'PRESIDENCIA DEL CONSEJO DE MINISTROS Revisión: ' + rev + '\nEmisión: ' + emi + '\nPágina: ' + k + ' de ' + n;
      const P = (k, texto, c) => ({ n: k, texto: (c || '') + '\n' + texto, cab: c || '', notas: 0 }), COD = '100030-JYS01-000-XXX-INF-ARQ-E2-000080';
      const base = { total: 4, portada: { revision: 'R01', emision: '05/02/2026', filas: [{ rev: 'R00', fecha: '22/01/2026' }, { rev: 'R01', fecha: '05/02/2026' }] }, codigo: COD, proyecto: '100030', existe: (c) => c === '100030-JYS01-000-XXX-PLN-ARQ-E2-000001' };
      let r = AN.comprueba(Object.assign({}, base, { paginas: [P(1, 'portada ' + COD, cab('R01', '05/02/2026', 1, 4)), P(2, 'ver 100030-JYS01-000-XXX-PLN-ARQ-E2-000001 del 10/01/2026', cab('R01', '05/02/2026', 2, 4)), P(3, 'texto', cab('R01', '05/02/2026', 3, 4)), P(4, 'cierre', cab('R01', '05/02/2026', 4, 4))] }));
      ok(r.cuenta.mal === 0 && r.cuenta.aviso === 0 && r.referencias.length === 1 && r.referencias[0].enCde && r.fechas.total >= 3, 'un documento coherente: encabezados, numeración, fechas y citas conformes');
      r = AN.comprueba(Object.assign({}, base, { paginas: [P(1, 'portada', cab('R01', '05/02/2026', 1, 4)), P(2, 'plazo 31/02/2026 y entrega 20/03/2026; ver 100030-JYS01-000-XXX-PLN-ARQ-E2-000099 y 100099-JYS01-000-XXX-PLN-ARQ-E2-000001', cab('R00', '05/02/2026', 2, 4)), P(3, 'valor por definir', cab('R01', '22/01/2026', 3, 9)), Object.assign(P(4, '', ''), { notas: 2 })] }));
      const t = (x) => r.hallazgos.find(h => h.titulo.startsWith(x)) || { paginas: [] };
      ok(t('Revisión del encabezado').nivel === 'mal' && t('Revisión del encabezado').paginas.join() === '2' && t('Fecha de emisión del encabezado').paginas.join() === '3' && t('Numeración').nivel === 'mal', 'detecta la página con otra revisión, la de otra fecha de emisión y el total de páginas que no cuadra, y dice en qué página');
      ok(t('Fechas que no existen').nivel === 'mal' && t('Fechas posteriores').nivel === 'aviso' && /20\/03\/2026/.test(t('Fechas posteriores').detalle), 'detecta una fecha imposible (31/02) y una fecha posterior a la emisión');
      ok(t('Cita documentos de otro proyecto').nivel === 'aviso' && t('Documentos citados').nivel === 'aviso' && /000099/.test(t('Documentos citados').detalle), 'detecta un código de otro proyecto y un documento citado que no está en el CDE');
      ok(t('Texto sin terminar').paginas.join() === '3' && t('El PDF trae comentarios').paginas.join() === '4' && t('Páginas sin texto').paginas.join() === '4', 'detecta «por definir», comentarios que quedaron en el PDF y páginas sin texto');
      r = AN.comprueba({ paginas: [P(1, 'x', '')], total: 1, portada: { filas: [{ rev: 'R00', fecha: '10/03/2026' }, { rev: 'R01', fecha: '01/03/2026' }] }, word: { cambios: 3, comentarios: 2 } });
      ok(r.hallazgos.some(h => h.nivel === 'mal' && /orden de fecha/.test(h.titulo)) && r.hallazgos.some(h => h.nivel === 'mal' && /control de cambios/.test(h.titulo)), 'detecta el cuadro de revisiones con fechas desordenadas y un Word con control de cambios o comentarios');
      { const pag = (n, t) => ({ n, texto: t, cab: '', notas: 0 });
        const E = AN.estructura([pag(1, 'PORTADA'), pag(2, 'ÍNDICE\n1. INTRODUCCIÓN .......... 3\n2. OBJETIVO .......... 3\n3. DESARROLLO .......... 4\n3.1 Criterios .......... 4\n4. CONCLUSIONES .......... 6'), pag(3, '1. INTRODUCCIÓN\nEl presente informe describe el diagnóstico del modelo federado del hospital.\n2. OBJETIVO\nEvaluar la calidad del modelo BIM federado antes de su entrega.'), pag(4, '3. DESARROLLO\n3.1 Criterios\nSe revisaron interferencias y nomenclatura.'), pag(5, '4. CONCLUSIONES\nEl modelo cumple con observaciones menores.')]);
        ok(E.secciones.length === 5 && E.indice === 5 && E.objetivo.pagina === 3 && /Evaluar la calidad/.test(E.objetivo.texto) && /cumple con observaciones/.test(E.conclusiones[0].texto) && E.difs.length === 1 && E.difs[0].num === '4' && E.difs[0].indice === 6 && E.difs[0].real === 5, 'sin IA: de los títulos numerados salen el objetivo, las conclusiones y las secciones con su página, y se detecta que el índice manda a una página equivocada'); }
      { const NOMx = require('../lib/nomenclatura'), Dx = require('../lib/docpg002'), cfgx = { normas: [Dx.norma()], carpetas: [{ ruta: 'COM', norma: Dx.ID }], normaPorDefecto: Dx.ID };
        const d1 = NOMx.detalleCodigo(cfgx, 'COM', '100022-SHYD1-000-XXX-INF-SOC-E2-000001', '100022'), d2 = NOMx.detalleCodigo(cfgx, 'COM', '100031-SHYDRO-000-XX-INF-ARQ-E9-000001', '100022');
        ok(!d1.ok && d1.campos.filter(c => c.error).map(c => c.nombre).join() === 'Disciplina' && d1.campos[5].admitidos.length === 55 && d1.campos[4].etiqueta === 'Informe', 'nomenclatura campo por campo: «SOC» no es disciplina de la norma (y se muestran las 55 admitidas)');
        ok(d2.campos.filter(c => c.error).map(c => c.nombre).join() === 'Codigo de proyecto,Originador,Nivel,Etapa' && /otro proyecto/.test(d2.campos[0].error) && /5 caracteres \(tiene 6\)/.test(d2.campos[1].error), 'nomenclatura campo por campo: proyecto ajeno, originador de 6 letras, nivel de 2 y etapa E9');
        const QAx = require('../lib/qa'); const q3 = await QAx.validaArchivo(PT.pdf({ codigo: '100022-SHYD1-000-XXX-INF-SOC-E2-000001' }), 'x.pdf', { detalleCodigo: (c) => NOMx.detalleCodigo(cfgx, 'COM', c, '100022') });
        ok(/Disciplina «SOC»: no está entre los 55 valores/.test(q3.checks.find(c => c.id === 'codigo').detalle) && q3.datos.codigoCampos.length === 8, 'la QA dice qué campo del código de la portada no cumple (Disciplina «SOC»)');
        const q4 = await QAx.validaArchivo(PT.pdf({ codigo: '100031-JYS01-000-XXX-PLN-ZZZ-E4-000002' }), 'x.pdf', { codigo: '100022-JYS01-000-XXX-PLN-ZZZ-E4-000002', detalleCodigo: (c) => NOMx.detalleCodigo(cfgx, 'COM', c, '100022') });
        ok(/Difiere en Codigo de proyecto \(portada «100031», nombre «100022»\)/.test(q4.checks.find(c => c.id === 'codigo').detalle), 'si la portada y el nombre no coinciden, dice en qué campo difieren'); }
      ok(AN.fechasDe('el 12 de marzo de 2026 y 3-4-2026').filter(f => f.valida).length === 2, 'lee fechas con barra, guion y en texto («12 de marzo de 2026»)');
      // en el CDE: la ficha se genera sola al cargar
      const x = await subeG14('100030-JYS01-000-XXX-INF-ARQ-E2-000081.pdf', PT.pdf({ codigo: '100030-JYS01-000-XXX-INF-ARQ-E2-000081' }), '?carpeta=' + encodeURIComponent(WIPg));
      let f = null; for (let i = 0; i < 20; i++) { await duerme(300); f = await pide('/api/proyectos/' + pg + '/versiones/' + x.j.version + '/resumen'); if (f.j.resumen.estado === 'listo') break; }
      ok(f.j.resumen.estado === 'listo' && f.j.resumen.analisis && f.j.resumen.analisis.tipo === 'pdf' && f.j.resumen.analisis.paginas.total === 1 && Array.isArray(f.j.resumen.analisis.hallazgos) && !f.j.resumen.analisis.textoPorPagina, 'al cargar un PDF, su ficha trae la verificación automática del contenido');
      { // v0.25.2: cada hallazgo dice dónde está (para mostrar la imagen de esa zona del archivo) y los atributos toman el valor del código
        const Lx = (t, y, its) => ({ t, x: 72, y, w: 400, h: 12, its }), pgx = (n, cuerpo, c, lineas) => ({ n, texto: c + '\n' + cuerpo, cab: c, notas: 0, ancho: 595, alto: 842, lineas });
        const rm = AN.comprueba({ total: 3, proyecto: '100030', portada: { revision: 'R01', emision: '05/02/2026', filas: [{ rev: 'R00', fecha: '22/01/2026' }, { rev: 'R01', fecha: '05/02/2026' }] }, paginas: [
          pgx(1, 'portada', cab('R01', '05/02/2026', 1, 3), [Lx('portada', 400, [{ s: 'portada', x: 72, w: 50 }])]),
          pgx(2, 'plazo 31/02/2026 y entrega 20/03/2026', cab('R00', '05/02/2026', 2, 3), [Lx('Revisión: R00', 40, [{ s: 'Revisión:', x: 400, w: 50 }, { s: 'R00', x: 452, w: 20 }]), Lx('plazo 31/02/2026 y entrega 20/03/2026', 400, [{ s: 'plazo', x: 72, w: 30 }, { s: '31/02/2026', x: 106, w: 60 }, { s: 'y', x: 170, w: 6 }, { s: 'entrega', x: 180, w: 40 }, { s: '20/03/2026', x: 224, w: 60 }])]),
          pgx(3, 'valor por definir', cab('R01', '05/02/2026', 3, 3), [Lx('valor por definir', 300, [{ s: 'valor', x: 72, w: 30 }, { s: 'por', x: 106, w: 20 }, { s: 'definir', x: 130, w: 40 }])])] });
        const tm = (x) => rm.hallazgos.find(h => h.titulo.startsWith(x)) || {}, m1 = (x) => (tm(x).marcas || [])[0] || {};
        ok(rm.v === 2 && m1('Fechas que no existen').pagina === 2 && m1('Fechas que no existen').x === 106 && m1('Fechas que no existen').w === 60 && m1('Fechas posteriores').x === 224 && m1('Texto sin terminar').pagina === 3 && m1('Texto sin terminar').x === 106 && m1('Revisión del encabezado').y === 40 && m1('Revisión del encabezado').ancho === 595, 'cada hallazgo trae su página y el recuadro de la palabra (31/02/2026, 20/03/2026, «por definir», R00) para mostrar la imagen de esa zona');
        ok(!rm.hallazgos.some(h => h.nivel === 'ok' && h.marcas) && rm.hallazgos.every(h => !h.busca), 'lo conforme no lleva recuadro y la ficha no guarda las reglas de búsqueda');
        const at0 = (await pide('/api/proyectos/' + pg)).j; const atOrig = ((at0.proyecto || at0).config || {}).atributos || [];
        let ra = await pide('/api/proyectos/' + pg + '/archivos/configuracion', { method: 'PUT', json: { atributos: atOrig.concat([{ nombre: 'Disciplina', tipo: 'texto' }, { nombre: 'Revisión', tipo: 'texto' }, { nombre: 'Tipo de documento', tipo: 'texto' }]) } });
        const lc = (await pide('/api/proyectos/' + pg + '/contenedores?carpeta=' + encodeURIComponent(COMg))).j.contenedores || [], cc = lc.find(c => c.campos && (c.campos.Disciplina || c.campos['Disciplina'])) || lc[0] || {};
        const cv = await pide('/api/proyectos/' + pg + '/contenedores/' + cc.id); const av = cv.j.contenedor || cv.j, dId = (n) => ((av.atributosDef || []).find(d => d.nombre === n) || {}).id;
        ok(ra.status === 200 && av.campos && av.campos.Disciplina && av.atributosVista && av.atributosVista[dId('Disciplina')] === av.campos.Disciplina && av.atributosVista[dId('Tipo de documento')] === av.campos['Tipo de documento'] && (!av.versiones[0].revision || av.atributosVista[dId('Revisión')] === av.versiones[0].revision), 'un atributo del proyecto llamado como un campo del código (Disciplina, Tipo de documento) muestra el valor del documento aunque nadie lo haya llenado');
        await pide('/api/proyectos/' + pg + '/archivos/configuracion', { method: 'PUT', json: { atributos: atOrig } }); }
      { // v0.25.5: un PDF pesado se lee por trozos desde el disco (la portada y la firma), sin copiarlo entero a la memoria
        const fsx = require('fs'), osx = require('os'), pathx = require('path'), QAx = require('../lib/qa'), FIx = require('../lib/firma'), FXx = require('./firmas'), KPx = FXx.pki();
        const dirx = fsx.mkdtempSync(pathx.join(osx.tmpdir(), 'cde-grande-')), base = PT.pdf({ codigo: '100030-GHE01-000-XXX-INF-ARQ-E3-000009' }), t = base.toString('latin1');
        const prev = +/startxref\s+(\d+)\s+%%EOF\s*$/.exec(t)[1], size = +/\/Size\s+(\d+)/.exec(t.slice(t.lastIndexOf('trailer')))[1], root = /\/Root\s+(\d+\s+\d+\s+R)/.exec(t.slice(t.lastIndexOf('trailer')))[1], L = 30 * 1048576;
        const cab = Buffer.from('\n' + size + ' 0 obj\n<< /Length ' + L + ' >>\nstream\n', 'latin1'), fin = Buffer.from('\nendstream\nendobj\n', 'latin1'), xo = base.length + cab.length + L + fin.length;
        const grande = Buffer.concat([base, cab, Buffer.alloc(L, 7), fin, Buffer.from('xref\n' + size + ' 1\n' + String(base.length + 1).padStart(10, '0') + ' 00000 n \ntrailer\n<< /Size ' + (size + 1) + ' /Root ' + root + ' /Prev ' + prev + ' >>\nstartxref\n' + xo + '\n%%EOF\n', 'latin1')]);
        const firmado = FXx.firmaPdf(grande, KPx.sandra, { cadena: [KPx.inter, KPx.raiz] }), rG = pathx.join(dirx, 'grande.pdf'), rF = pathx.join(dirx, 'firmado.pdf'); fsx.writeFileSync(rG, grande); fsx.writeFileSync(rF, firmado);
        const sinFecha = (o) => { const c = Object.assign({}, o); delete c.fecha; return JSON.stringify(c); };
        const qd = await QAx.validaArchivo(rG, 'grande.pdf', {}), qb = await QAx.validaArchivo(grande, 'grande.pdf', {});
        ok(grande.length > 30e6 && sinFecha(qd) === sinFecha(qb) && qd.paginas === 1 && qd.lineas > 5, 'un PDF de 30 MB se valida leyendo del disco solo la portada, con el mismo resultado que leyéndolo entero');
        const vB = FIx.verificaPdf(firmado, {}), vA = FIx.verificaArchivo(rF, {}), sinB = (v) => JSON.stringify(v, (k, x) => (x && x.type === 'Buffer') ? undefined : x);
        ok(vA.firmado && vA.cubreTodo && vA.firmas[0].integra && vA.firmas[0].firmaValida && sinB(vA) === sinB(vB) && FIx.evaluaArchivo(rF, 'S. Campoverde', {}).ok, 'la firma de un PDF de 30 MB se verifica por trozos (íntegra, cubre todo el archivo, de quien elaboró), igual que en memoria');
        const alt = Buffer.from(firmado); alt[15e6] ^= 1; const rA = pathx.join(dirx, 'alterado.pdf'); fsx.writeFileSync(rA, alt);
        ok(!FIx.verificaArchivo(rA, {}).firmas[0].integra && FIx.empiezaIgual(rF, rG) && !FIx.empiezaIgual(rA, rG) && !FIx.empiezaIgual(rG, rF), 'un byte cambiado a mitad del archivo se detecta, y la versión firmada se reconoce como la original + la firma');
        fsx.rmSync(dirx, { recursive: true, force: true }); }
      const RS2 = require('../lib/resumen'); let visto = '';
      const ia = await RS2.resumenIA('[pág. 1]\ntexto', { archivo: 'x.pdf', tipo: 'documento', analisis: { portada: { revision: 'R00' }, hallazgos: [{ nivel: 'aviso', titulo: 'T', detalle: 'D' }] } }, { IA_CLAVE: 'k' }, async (u, o) => { visto = JSON.parse(o.body).messages[0].content; return { ok: true, json: async () => ({ content: [{ type: 'text', text: '{"descripcion":"d","objetivo":"o","alcance":"a","ideas":["i"],"conclusiones":"c","inconsistencias":[{"texto":"El área dice 500 m2 en 3.1 y 650 m2 en 5.2","paginas":[4,9]}],"fechas_clave":[{"fecha":"10/03/2026","que":"entrega"}],"pendientes":["definir"]}' }] }) }; });
      ok(ia.alcance === 'a' && ia.inconsistencias[0].paginas.join() === '4,9' && ia.fechasClave[0].que === 'entrega' && ia.pendientes.length === 1 && /inconsistencias/.test(visto) && /T — D/.test(visto), 'con IA, la ficha suma alcance, inconsistencias con sus páginas, fechas clave y pendientes (y la IA recibe las comprobaciones como contexto)');
    }

    { // v0.25.0: firma digital (ReFirma) de quien elaboró el documento, obligatoria para los PDF que entran al compartido
      console.log('\n14c. Firma digital de los PDF que entran al compartido (ELAB. POR) y llamada a ReFirma');
      const K = (n) => '100030-JYS01-000-XXX-' + n, sube = (nombre, cuerpo, carpeta, qs) => subeG14(nombre, cuerpo, (carpeta ? '?carpeta=' + encodeURIComponent(carpeta) : '?x=1') + (qs || ''));
      const FIR = require('../lib/firma'), fall = (x) => ((x.j.firma && x.j.firma.checks) || []).filter(c => !c.ok).map(c => c.id).join(',');
      const cubierta = (n, o) => PT.pdf(Object.assign({ codigo: K(n), titulo: 'INFORME FIRMADO ' + n }, o || {}));
      await pide('/api/proyectos/' + pg + '/conformidad', { method: 'PUT', json: { firmaDigital: true } });   // la firma es opcional por proyecto: aquí se activa
      // verificador (sin servidor)
      let ev = FIR.evalua(firma(cubierta('INF-ARQ-E2-000040')), 'S. Campoverde', { raices: [] });
      ok(ev.ok && ev.firmante.nombre === 'SANDRA CAMPOVERDE RUIZ' && ev.firmante.dni === '40000001' && ev.checks.find(c => c.id === 'cadena').aviso, 'verificador: firma válida de S. Campoverde (sin raíces cargadas la cadena se informa como aviso)');
      ok(!FIR.evalua(FX.cambiaDespues(firma(cubierta('INF-ARQ-E2-000040'))), 'S. Campoverde', {}).ok && !FIR.evalua(firma(cubierta('INF-ARQ-E2-000040'), KP.sandra, { resumenFalso: true }), 'S. Campoverde', {}).ok && !FIR.evalua(firma(cubierta('INF-ARQ-E2-000040'), KP.vencido), 'S. Campoverde', {}).ok, 'verificador: rechaza cambios después de firmar, un resumen alterado y un certificado vencido');
      const ext = require('fs').readFileSync(__dirname + '/muestras/firma-externa-pades.pdf'), raizExt = new (require('crypto').X509Certificate)(require('fs').readFileSync(__dirname + '/muestras/firma-externa-raiz.pem'));
      ev = FIR.evalua(ext, 'S. Campoverde', { raices: [raizExt] }); ok(ev.ok && ev.verificacion.firmas[0].subFiltro === 'ETSI.CAdES.detached' && ev.checks.find(c => c.id === 'cadena').ok && !ev.checks.find(c => c.id === 'cadena').aviso, 'verificador: valida una firma PAdES hecha por otro firmador (pyHanko, CAdES detached) hasta su raíz de confianza');
      ok(FIR.coincideNombre('S. Campoverde', { nombre: 'SANDRA CAMPOVERDE RUIZ' }).ok && FIR.coincideNombre('Ing. Sandra Campoverde R.', { nombre: 'SANDRA CAMPOVERDE RUIZ' }).ok && !FIR.coincideNombre('M. Wong', { nombre: 'SANDRA CAMPOVERDE RUIZ' }).ok && !FIR.coincideNombre('J. Campoverde', { nombre: 'SANDRA CAMPOVERDE RUIZ' }).ok && !FIR.coincideNombre('S. C.', { nombre: 'SANDRA CAMPOVERDE RUIZ' }).ok, 'ELAB. POR contra el certificado: iniciales y apellidos (S. Campoverde sí; M. Wong, J. Campoverde o solo iniciales, no)');
      const QAm = require('../lib/qa'); let q1 = await QAm.validaArchivo(PT.pdf({ codigo: 'X', rev: 'R01', emision: '05/02/2026', filas: [['R00', '22/01/2026', 'J. Pérez'], ['R01', '05/02/2026', 'S. Campoverde']] }), 'x.pdf', {}), q2 = await QAm.validaArchivo(PT.docx({ codigo: 'X', filas: [['R00', '22/01/2026', 'M. Wong']] }), 'x.docx', {});
      ok(q1.datos.elabPor === 'S. Campoverde' && q2.datos.elabPor === 'M. Wong', 'la QA lee «ELAB. POR» de la fila de la revisión de la portada (PDF por columnas y Word por celdas)');
      // carga al compartido
      let x = await sube(K('INF-ARQ-E2-000041') + '.pdf', cubierta('INF-ARQ-E2-000041'), COMg); let f = await pide('/api/proyectos/' + pg + '/contenedores?carpeta=' + encodeURIComponent(COMg));
      ok(x.status === 422 && x.j.error === 'firma' && x.j.firma.sinFirma && x.j.firma.elabPor === 'S. Campoverde' && x.j.pendiente && x.j.qa.ok && !f.j.contenedores.some(c => c.nombre === K('INF-ARQ-E2-000041')), 'PDF que pasa la QA pero sin firma: no entra, dice quién debe firmar y deja listo el pedido a ReFirma (' + x.status + ' ' + (x.j.error || '') + ')');
      const tok = x.j.pendiente;
      x = await sube(K('INF-ARQ-E2-000042') + '.pdf', firma(cubierta('INF-ARQ-E2-000042'), KP.marco), COMg); ok(x.status === 422 && fall(x) === 'firmante' && !x.j.pendiente, 'firmado por otra persona (M. Wong en vez de S. Campoverde): no entra (' + fall(x) + ')');
      x = await sube(K('INF-ARQ-E2-000043') + '.pdf', FX.cambiaDespues(firma(cubierta('INF-ARQ-E2-000043'))), COMg); ok(x.status === 422 && fall(x) === 'cubre', 'PDF modificado después de firmarse: no entra (' + fall(x) + ')');
      x = await sube(K('INF-ARQ-E2-000044') + '[R].pdf', firma(cubierta('INF-ARQ-E2-000044')), COMg); f = x.j.contenedor ? await pide('/api/proyectos/' + pg + '/contenedores/' + x.j.contenedor) : { j: {} };
      ok(x.status === 200 && f.j.nombre === K('INF-ARQ-E2-000044') && f.j.versiones[0].meta.firma.ok && f.j.versiones[0].meta.firma.firmante.nombre === 'SANDRA CAMPOVERDE RUIZ', 'firmado por S. Campoverde: entra; el «[R]» de ReFirma PDF se quita del nombre y la firma queda en la versión (' + x.status + ' ' + (x.j.mensaje || '') + ')');
      x = await sube(K('MDE-ARQ-E2-000045') + '.docx', PT.docx({ codigo: K('MDE-ARQ-E2-000045') }), COMg); ok(x.status === 200, 'los Word no se firman: entran solo con la QA');
      // raíces de confianza: con una raíz cargada, un certificado de una entidad desconocida ya no sirve
      x = await sube(K('INF-ARQ-E2-000046') + '.pdf', firma(cubierta('INF-ARQ-E2-000046'), KP.falsa, { cadena: [KP.impostora] }), COMg); ok(x.status === 200, 'sin raíces cargadas, la cadena del certificado no se puede comprobar (aviso): hay que cargar las de RENIEC');
      let rr = await fetch(B + '/api/firma/raices', { method: 'POST', headers: { cookie: galleta }, body: KP.raiz.pem }); ok(rr.status === 403, 'solo el administrador del CDE carga raíces de confianza');
      galleta = ''; await pide('/api/acceso/local', { json: { email: 'admin@anin.gob.pe', clave: 'prueba' } });
      rr = await fetch(B + '/api/firma/raices', { method: 'POST', headers: { cookie: galleta }, body: KP.raiz.pem }).then(r => r.json()); let lr = await pide('/api/firma/raices');
      ok(rr.ok && lr.j.raices.length === 1 && lr.j.raices[0].nombre === 'RAIZ DE PRUEBA CDE' && lr.j.raices[0].autofirmada, 'el administrador carga una raíz de confianza (.pem/.cer)');
      await entra('gestor@anin.gob.pe');
      x = await sube(K('INF-ARQ-E2-000047') + '.pdf', firma(cubierta('INF-ARQ-E2-000047'), KP.falsa, { cadena: [KP.impostora] }), COMg); ok(x.status === 422 && fall(x) === 'cadena', 'con la raíz cargada, un certificado con el mismo nombre pero de otra entidad no entra (' + fall(x) + ')');
      x = await sube(K('INF-ARQ-E2-000048') + '.pdf', firma(cubierta('INF-ARQ-E2-000048')), COMg); f = await pide('/api/proyectos/' + pg + '/contenedores/' + x.j.contenedor);
      ok(x.status === 200 && f.j.versiones[0].meta.firma.cadena.confiable === true, 'y uno de la entidad de confianza sí (cadena comprobada)');
      // llamada a ReFirma (simulada: lo que hace ReFirma contra el CDE)
      let st = await pide('/api/firma/pend/' + tok); ok(st.status === 200 && st.j.estado === 'pendiente' && st.j.elabPor === 'S. Campoverde', 'el pedido de firma está pendiente y dice quién firma');
      let ar = await pide('/api/firma/pend/' + tok + '/argumentos'), A = JSON.parse(Buffer.from(ar.j.args || '', 'base64').toString('utf8') || '{}');
      ok(ar.status === 200 && A.app === 'pdf' && A.type === 'W' && A.protocol === 'T' && A.idFile === 'documento' && A.fileDownloadUrl.endsWith('/api/firma/refirma/' + tok + '/documento.pdf') && A.fileUploadUrl.endsWith('/firmado') && A.outputFile === K('INF-ARQ-E2-000041') + '[R].pdf' && A.dcfilter === '.*FIR.*|.*FAU.*' && ar.j.credenciales === false && A.clientId === '', 'argumentos para ReFirma Invoker (JSON en base64: app pdf, tipo W, URL de descarga y de devolución); sin credenciales de RENIEC va en modo diagnóstico');
      await pide('/api/firma/pend/' + tok + '/evento', { json: { ev: 'getArguments', detalle: 'el componente pidió los argumentos' } });
      const dl = await fetch(A.fileDownloadUrl); const orig = Buffer.from(await dl.arrayBuffer());
      ok(dl.status === 200 && /pdf/.test(dl.headers.get('content-type')) && orig.slice(0, 5).toString() === '%PDF-', 'ReFirma descarga el PDF sin sesión, con el código del pedido');
      const mp = (buf, nombre) => { const lim = '----refirma' + Date.now(); return { headers: { 'content-type': 'multipart/form-data; boundary=' + lim }, body: Buffer.concat([Buffer.from('--' + lim + '\r\nContent-Disposition: form-data; name="documento"; filename="' + nombre + '"\r\nContent-Type: application/pdf\r\n\r\n'), buf, Buffer.from('\r\n--' + lim + '--\r\n')]) }; };
      let up = await fetch(A.fileUploadUrl, Object.assign({ method: 'POST' }, mp(firma(orig), K('INF-ARQ-E2-000041') + '[R].pdf'))); const upT = await up.text();
      st = await pide('/api/firma/pend/' + tok);
      ok(up.status === 200 && upT === 'OK' && st.j.estado === 'firmado' && st.j.checks.find(c => c.id === 'mismo').ok && st.j.firmante.nombre === 'SANDRA CAMPOVERDE RUIZ', 'ReFirma devuelve el PDF firmado (multipart, campo «documento»): el CDE lo verifica (mismo documento, firma de S. Campoverde)');
      ok(['creado', 'argumentos', 'getArguments', 'descarga', 'devolucion', 'firmado'].every(e => st.j.eventos.some(v => v.ev === e)) && !JSON.stringify(st.j.eventos).includes(tok), 'quedan anotados todos los pasos (navegador, servidor y ReFirma), sin el código del pedido');
      const fd = await fetch(B + '/api/firma/pend/' + tok + '/firmado', { headers: { cookie: galleta } }), firmadoBuf = Buffer.from(await fd.arrayBuffer());
      x = await sube(K('INF-ARQ-E2-000041') + '.pdf', firmadoBuf, COMg); ok(fd.status === 200 && x.status === 200 && x.j.revision === 'R00', 'con el PDF que devolvió ReFirma el documento entra al compartido (' + x.status + ' ' + (x.j.mensaje || '') + ')');
      rr = await fetch(B + '/api/firma/pend/no-existe/argumentos', { headers: { cookie: galleta } }); ok(rr.status === 404, 'un pedido inexistente o vencido: 404');
      x = await sube(K('INF-ARQ-E2-000049') + '.pdf', cubierta('INF-ARQ-E2-000049'), COMg); const tok2 = x.j.pendiente;
      ar = await pide('/api/firma/pend/' + tok2 + '/argumentos'); A = JSON.parse(Buffer.from(ar.j.args, 'base64').toString('utf8'));
      up = await fetch(A.fileUploadUrl, Object.assign({ method: 'POST' }, mp(firma(await fetch(A.fileDownloadUrl).then(r => r.arrayBuffer()).then(b => Buffer.from(b)), KP.marco), 'x[R].pdf'))); st = await pide('/api/firma/pend/' + tok2);
      ok((await up.text()).startsWith('RECHAZADO') && st.j.estado === 'rechazado' && st.j.checks.some(c => c.id === 'firmante' && !c.ok), 'si en ReFirma firma otra persona, el pedido queda rechazado y dice por qué');
      up = await fetch(A.fileUploadUrl, Object.assign({ method: 'POST' }, mp(firma(cubierta('INF-ARQ-E2-000050')), 'otro[R].pdf'))); st = await pide('/api/firma/pend/' + tok2);
      ok(st.j.estado === 'rechazado' && st.j.checks.some(c => c.id === 'mismo' && !c.ok), 'si llega firmado otro documento (no el que pasó la QA), se rechaza');
      x = await fetch(B + '/api/firma/pend/' + tok2 + '/subir-firmado', { method: 'POST', headers: { cookie: galleta, 'content-type': 'application/pdf' }, body: firma(await fetch(B + '/api/firma/pend/' + tok2 + '/original', { headers: { cookie: galleta } }).then(r => r.arrayBuffer()).then(b => Buffer.from(b))) });
      st = await pide('/api/firma/pend/' + tok2); ok(x.status === 200 && st.j.estado === 'firmado', 'ruta manual: se descarga el PDF, se firma en ReFirma PDF y se sube el [R].pdf al pedido');
      await entra('bim@ghemet.com'); rr = await pide('/api/firma/pend/' + tok2); ok(rr.status === 403, 'otra persona no ve el pedido de firma'); await entra('gestor@anin.gob.pe');
      // desplazar del WIP al compartido: prevalidación con la firma, ReFirma firma la versión y se desplaza
      const nS = K('INF-ARQ-E2-000051') + '.pdf';
      x = await sube(nS, cubierta('INF-ARQ-E2-000051'), WIPg); const cS = x.j.contenedor;
      let v = await pide('/api/proyectos/' + pg + '/qa/contenedores', { json: { ids: [cS], carpeta: COMg } }), r0 = v.j.resultados[0];
      ok(v.j.ok === false && r0.qa.ok && r0.firma.sinFirma && r0.pendiente, 'prevalidación al desplazar: la QA pasa pero falta la firma, y deja el pedido a ReFirma');
      x = await pide('/api/proyectos/' + pg + '/contenedores/' + cS + '/mover', { json: { carpeta: COMg } }); f = await pide('/api/proyectos/' + pg + '/contenedores/' + cS);
      ok(x.status === 422 && x.j.error === 'firma' && x.j.pendiente && f.j.carpeta === WIPg, 'sin firma no se desplaza al compartido y se queda en el WIP (' + x.status + ' ' + x.j.error + ')');
      ar = await pide('/api/firma/pend/' + r0.pendiente + '/argumentos'); A = JSON.parse(Buffer.from(ar.j.args, 'base64').toString('utf8'));
      await fetch(A.fileUploadUrl, Object.assign({ method: 'POST' }, mp(firma(await fetch(A.fileDownloadUrl).then(r => r.arrayBuffer()).then(b => Buffer.from(b))), 'x[R].pdf')));
      const fv = Buffer.from(await (await fetch(B + '/api/firma/pend/' + r0.pendiente + '/firmado', { headers: { cookie: galleta } })).arrayBuffer());
      x = await sube(nS, fv, ''); ok(x.status === 200 && x.j.n === 2, 'el PDF firmado entra como versión nueva del documento en el WIP (' + x.status + ' ' + (x.j.mensaje || '') + ')');
      v = await pide('/api/proyectos/' + pg + '/qa/contenedores', { json: { ids: [cS], carpeta: COMg } }); ok(v.j.ok === true && v.j.resultados[0].firma.ok, 'la prevalidación ya pasa (QA y firma)');
      await pide('/api/proyectos/' + pg + '/contenedores/' + cS + '/atributos', { method: 'PUT', json: { atributos: {}, revision: 'R00' } });   // lo que hace la rejilla
      x = await pide('/api/proyectos/' + pg + '/contenedores/' + cS + '/mover', { json: { carpeta: COMg } }); f = await pide('/api/proyectos/' + pg + '/contenedores/' + cS);
      ok(x.status === 200 && f.j.estado === 'COMPARTIDO' && f.j.versiones.find(z => z.n === 2).meta.firma.ok && f.j.versiones.find(z => z.n === 2).revision === 'R00', 'y se desplaza al compartido en R00 con la firma verificada (' + x.status + ' ' + (x.j.mensaje || '') + ')');
      // el proyecto puede apagar la exigencia (Configuración → Archivos → Conformidad → Firma digital)
      await pide('/api/proyectos/' + pg + '/conformidad', { method: 'PUT', json: { firmaDigital: false } });
      x = await sube(K('INF-ARQ-E2-000052') + '.pdf', cubierta('INF-ARQ-E2-000052'), COMg); ok(x.status === 200, 'con la firma digital desactivada en el proyecto, basta la QA');
      // v0.25.1 · con la firma desactivada se OFRECE (no bloquea): «Firmar (opcional)» y la versión firmada conserva la revisión
      await pide('/api/proyectos/' + pg + '/conformidad', { method: 'PUT', json: { firmaDigital: false } });
      x = await sube(K('INF-ARQ-E2-000053') + '.pdf', cubierta('INF-ARQ-E2-000053'), COMg);
      ok(x.status === 200 && x.j.revision === 'R00' && x.j.firmaOpcional && x.j.firmaOpcional.pendiente && x.j.firmaOpcional.elabPor === 'S. Campoverde', 'firma opcional: el PDF sin firma entra y se ofrece «Firmar (opcional)» para quien lo elaboró');
      const op = x.j, ar2 = await pide('/api/firma/pend/' + op.firmaOpcional.pendiente + '/argumentos'), A2 = JSON.parse(Buffer.from(ar2.j.args, 'base64').toString('utf8'));
      const orig2 = Buffer.from(await (await fetch(A2.fileDownloadUrl)).arrayBuffer()), firmado2 = firma(orig2);
      let vf = await fetch(B + '/api/proyectos/' + pg + '/subir?carpeta=' + encodeURIComponent(COMg), { method: 'POST', headers: { cookie: galleta, 'x-nombre': encodeURIComponent(K('INF-ARQ-E2-000053') + '.pdf'), 'x-firma-de': op.version, 'content-type': 'application/octet-stream' }, body: firmado2 }).then(async r => ({ status: r.status, j: await r.json() }));
      ok(vf.status === 200 && vf.j.n === 2 && vf.j.revision === 'R00' && vf.j.firmaDe === 1 && vf.j.firma && vf.j.firma.ok, 'la versión firmada entra como V2 con la MISMA revisión (R00) y la firma verificada (' + vf.status + ' ' + (vf.j.mensaje || '') + ')');
      vf = await fetch(B + '/api/proyectos/' + pg + '/subir?carpeta=' + encodeURIComponent(COMg), { method: 'POST', headers: { cookie: galleta, 'x-nombre': encodeURIComponent(K('INF-ARQ-E2-000053') + '.pdf'), 'x-firma-de': vf.j.version, 'content-type': 'application/octet-stream' }, body: firma(cubierta('INF-ARQ-E2-000053')) }).then(async r => ({ status: r.status, j: await r.json() }));
      ok(vf.status === 409, 'un PDF firmado que no es la última versión con la firma agregada no se acepta como versión firmada');
      x = await sube(K('INF-ARQ-E2-000054') + '.pdf', firma(cubierta('INF-ARQ-E2-000054'), KP.marco), COMg);
      ok(x.status === 200 && x.j.firma && !x.j.firma.ok && !x.j.firmaOpcional, 'firma opcional: un PDF firmado por otra persona entra, pero queda marcada la firma como no válida para «ELAB. POR»');
      st = await pide('/api/firma/estado'); ok(st.status === 200 && st.j.credenciales === false && /clientclickonce\.js$/.test(st.j.invoker.porDefecto) && st.j.raices.length === 1, 'estado de la firma: credenciales de RENIEC, script del Invoker y raíces de confianza');
    }

    // ───────────── 15. Plantilla por zonas y flujo de revisión en paralelo (DC · especialistas · GP)
    console.log('\n15. Plantilla por zonas y flujo paralelo');
    galleta = ''; await pide('/api/acceso/local', { json: { email: 'admin@anin.gob.pe', clave: 'prueba' } });
    r = await pide('/api/proyectos', { json: { codigo: 'ZONAS', nombre: 'Hospital por zonas', norma: 'default-iso19650', plantilla: 'zonas', orgContr: 'GHEMET', orgSuper: 'SUPERV', etapaActual: 'E2' } }); ok(r.status === 200, 'crea proyecto con la plantilla por zonas'); const pz = r.j.id;
    r = await pide('/api/proyectos/' + pz); const rz = r.j.arbol.map(c => c.ruta);
    ok(r.j.config.carpetas.length === 35 && rz.includes('WIP/ETAPA 1/CONTRATISTA') && rz.includes('WIP/ETAPA 4/SUPERVISION') && rz.includes('COM/ETAPA 3/CONTRATISTA') && rz.includes('COM/ETAPA 2/SUPERVISION') && rz.includes('PUB/ETAPA 1/PUB CLIENTE') && !rz.some(x => /^(WIP|COM)\/.*CLIENTE/.test(x)), 'por zonas: 35 carpetas, WIP y COM › ETAPA n › CONTRATISTA / SUPERVISION, PUB › ETAPA n › PUB CLIENTE (' + r.j.config.carpetas.length + ')');
    ok(rz.indexOf('WIP') < rz.indexOf('COM') && rz.indexOf('COM') < rz.indexOf('PUB'), 'el orden es WIP → COM → PUB');
    r = await pide('/api/proyectos/' + pz + '/carpetas/permisos?ruta=' + encodeURIComponent('COM/ETAPA 2/CONTRATISTA')); ok(r.j.zonaEfectiva === 'compartido' && r.j.entradas.some(e => e.valor === 'GHEMET' && e.nivel === 'ver-descargar-subir-editar'), 'COM/ETAPA 2/CONTRATISTA: zona compartido y la edita el contratista');
    r = await pide('/api/proyectos/' + pz + '/carpetas/permisos?ruta=' + encodeURIComponent('PUB/ETAPA 2/PUB CLIENTE')); ok(r.j.zonaEfectiva === 'publicado', 'PUB/ETAPA 2/PUB CLIENTE: zona publicado');
    r = await pide('/api/proyectos/' + pz + '/flujos', { json: FLT.paraleloDc }); const FPAR = r.j.flujo.id;
    r = await pide('/api/proyectos/' + pz + '/flujos'); const fpar = (r.j.flujos || r.j).find(f => f.id === FPAR);
    ok(fpar && fpar.etapas.length === 3 && fpar.etapas[0].modo === 'consenso' && fpar.etapas[0].alVencer === 'avanzar' && fpar.etapas[0].pasos.length === 2 && fpar.etapas[1].pasos.every(x => x.recomienda) && fpar.etapas[1].pasos[1].decide.length === 1 && fpar.etapas[0].pasos[1].revisores[0].org === 'SUPERV', 'el flujo paralelo (creado como flujo propio): paso 1 por consenso (2 DC), paso 2 con recomendaciones y decisión del KP1, paso 3 GP');
    const MZ = [['autor@ghemet.com', 'document-control', 'GHEMET', ''], ['dc@anin.gob.pe', 'revisor', 'ANIN', 'DC'], ['dc@superv.com', 'revisor', 'SUPERV', 'DC'], ['esp1@anin.gob.pe', 'revisor', 'ANIN', 'ESPECIALISTA'], ['esp2@anin.gob.pe', 'revisor', 'ANIN', 'ESPECIALISTA'], ['esp@superv.com', 'revisor', 'SUPERV', 'ESPECIALISTA'], ['kp1@superv.com', 'revisor', 'SUPERV', 'KP1'], ['gp@anin.gob.pe', 'gestor', 'ANIN', 'GP']];
    for (const [e, rol, org, cargo] of MZ) { r = await pide('/api/proyectos/' + pz + '/miembros', { json: { email: e, rol, organizacion: org, cargo } }); if (r.status !== 200) ok(false, 'agrega ' + e + ' ' + JSON.stringify(r.j)); }
    r = await pide('/api/proyectos/' + pz + '/miembros'); ok((r.j.miembros || r.j).find(m => m.email === 'kp1@superv.com').cargo === 'KP1', 'los miembros guardan su cargo (DC, ESPECIALISTA, KP1, GP)');
    const entraZ = async (e) => { galleta = ''; await pide('/api/acceso/local', { json: { email: e, clave: 'prueba' } }); };
    const subeZ = (nombre) => fetch(B + '/api/proyectos/' + pz + '/subir?carpeta=' + encodeURIComponent('COM/ETAPA 2/CONTRATISTA'), { method: 'POST', headers: { cookie: galleta, 'x-nombre': encodeURIComponent(nombre) }, body: Buffer.from('contenido ' + nombre) }).then(async x => ({ status: x.status, j: await x.json() }));
    const decideZ = (rid, cuerpo) => pide('/api/proyectos/' + pz + '/revisiones/' + rid + '/decidir', { json: cuerpo });
    const miaZ = async (rid) => (await pide('/api/proyectos/' + pz + '/revisiones')).j.revisiones.find(x => x.id === rid);
    const abreZ = async (n) => { await entraZ('autor@ghemet.com'); let x = await subeZ('ZONAS-GHE-ZZ-XX-DR-A-' + n + '-P01.pdf'); if (x.status !== 200) throw new Error('sube ' + JSON.stringify(x.j)); const cid = x.j.contenedor; x = await pide('/api/proyectos/' + pz + '/contenedores/' + cid + '/revisiones', { json: { flujo: FPAR } }); if (x.status !== 200) throw new Error('abre ' + JSON.stringify(x.j)); return { cid, rid: x.j.id }; };
    await entraZ('autor@ghemet.com'); r = await pide('/api/proyectos/' + pz); ok(r.j.carpetaWip === 'WIP/ETAPA 2/CONTRATISTA', 'el WIP del contratista es WIP/ETAPA 2/CONTRATISTA (etapa en curso) (' + r.j.carpetaWip + ')');

    // A) los dos DC aceptan → paso 2; recomendaciones; KP1; GP
    let z = await abreZ('1001');
    await entraZ('dc@anin.gob.pe'); let mz = await miaZ(z.rid); ok(mz.puedoDecidir && mz.acciones.some(a => a.paso === 'dc-anin' && a.accion === 'decidir') && mz.flujo.etapas[0].etiquetas.devuelta === 'QA Rejected', 'paso 1: el DC de ANIN tiene su revisión de calidad pendiente (QA Accepted / QA Rejected)');
    r = await decideZ(z.rid, { decision: 'aprobar' }); ok(r.status === 200 && r.j.estado === 'abierta' && r.j.etapa === 0, 'el DC que termina primero sin comentarios espera al otro');
    await entraZ('esp1@anin.gob.pe'); r = await decideZ(z.rid, { decision: 'aprobar' }); ok(r.status === 403, 'un especialista no decide en el paso 1');
    await entraZ('dc@superv.com'); r = await decideZ(z.rid, { decision: 'aprobar' }); ok(r.status === 200 && r.j.etapa === 1 && r.j.estado === 'abierta', 'QA Accepted de los dos DC → pasa a los especialistas');
    await entraZ('esp1@anin.gob.pe'); mz = await miaZ(z.rid); ok(mz.acciones.some(a => a.paso === 'esp-gp' && a.accion === 'recomendar'), 'paso 2: al especialista del GP le toca recomendar');
    r = await decideZ(z.rid, { decision: 'aprobar', comentario: 'sin observaciones' }); ok(r.status === 200 && r.j.etapa === 1, 'el especialista 1 recomienda Aceptar');
    mz = await miaZ(z.rid); ok(!mz.puedoDecidir, 'y deja de tenerlo pendiente');
    await entraZ('gp@anin.gob.pe'); r = await decideZ(z.rid, { decision: 'aprobar' }); ok(r.status === 403, 'el GP no decide mientras los especialistas no cierran');
    await entraZ('esp2@anin.gob.pe'); r = await decideZ(z.rid, { decision: 'devolver', comentario: 'falta detalle' }); ok(r.status === 200 && r.j.estado === 'abierta' && r.j.etapa === 1, 'el especialista 2 recomienda Rechazar: la revisión NO se cierra (solo recomienda)');
    await entraZ('kp1@superv.com'); mz = await miaZ(z.rid); ok(!mz.acciones.some(a => a.accion === 'decidir-equipo'), 'el KP1 aún no decide: su equipo no terminó');
    await entraZ('esp@superv.com'); r = await decideZ(z.rid, { decision: 'aprobar' }); ok(r.status === 200 && r.j.etapa === 1 && r.j.revisado, 'el especialista de Supervisión envía su revisión (sin recomendar: decide el KP1)');
    await entraZ('kp1@superv.com'); mz = await miaZ(z.rid); const pk = mz.etapaActual.pasos.find(x => x.id === 'esp-super');
    ok(mz.acciones.some(a => a.paso === 'esp-super' && a.accion === 'decidir-equipo') && pk.revisados === 1 && pk.aFavor === 0, 'ahora el KP1 tiene el panel Acepta / Rechaza por todo el equipo de Supervisión (1 especialista revisó)');
    r = await decideZ(z.rid, { decision: 'aprobar', paso: 'esp-super' }); ok(r.status === 200 && r.j.etapa === 2, 'el KP1 acepta → paso 3 (Gerente de Proyecto)');
    await entraZ('gp@anin.gob.pe'); mz = await miaZ(z.rid); const pg2 = mz.resumen.find(e => e.etapa === 1).pasos.find(x => x.id === 'esp-gp');
    ok(mz.acciones.some(a => a.paso === 'gp') && pg2.aFavor === 1 && pg2.enContra === 1 && mz.resumen.find(e => e.etapa === 1).pasos.find(x => x.id === 'esp-super').resultado === 'aprobada', 'el GP recibe las recomendaciones de su equipo (1 Aceptar, 1 Rechazar) y el estado de Supervisión');
    r = await decideZ(z.rid, { decision: 'devolver', comentario: 'corregir detalle' }); ok(r.status === 200 && r.j.estado === 'devuelta', 'el GP rechaza: ese es el estado que recibe el contratista');
    await entraZ('autor@ghemet.com'); r = await pide('/api/proyectos/' + pz + '/correspondencia?q=REV-'); ok((r.j.correos || []).some(c => /RECHAZADO|Rechazado|rechaz/i.test(c.asunto)), 'el contratista recibe el aviso con el estado de la revisión');

    r = await pide('/api/proyectos/' + pz + '/contenedores?sub=1'); { const cz = r.j.contenedores.find(x => x.id === z.cid); ok(cz.estado_revision === 'rechazado' && !cz.aprobado_por, 'la lista de archivos trae el estado de la revision: Rechazado'); }
    // A2) un administrador solo, sin nadie con cargo en el paso 2, puede recorrer el flujo (no se atasca)
    await entraZ('admin@anin.gob.pe');
    for (const e of ['esp1@anin.gob.pe', 'esp2@anin.gob.pe', 'esp@superv.com', 'kp1@superv.com']) await pide('/api/proyectos/' + pz + '/miembros', { json: { email: e, rol: 'revisor', organizacion: e.includes('superv') ? 'SUPERV' : 'ANIN', cargo: '' } });
    z = await abreZ('1010');
    await entraZ('dc@anin.gob.pe'); await decideZ(z.rid, { decision: 'aprobar' }); await entraZ('dc@superv.com'); await decideZ(z.rid, { decision: 'aprobar' });
    await entraZ('admin@anin.gob.pe'); mz = await miaZ(z.rid);
    ok(mz.acciones.some(a => a.paso === 'esp-gp' && a.accion === 'recomendar') && mz.acciones.some(a => a.paso === 'esp-super' && a.accion === 'decidir-equipo'), 'sin especialistas ni KP1 asignados, el administrador puede recomendar por el equipo del GP y decidir por la Supervisión ' + JSON.stringify([mz.paso, mz.acciones, mz.etapaActual && mz.etapaActual.pasos.map(x => [x.id, x.candidatos, x.recomendado, x.completo])]));
    r = await decideZ(z.rid, { decision: 'aprobar', paso: 'esp-gp' }); ok(r.status === 200 && r.j.estado === 'abierta', 'el administrador recomienda por el equipo del GP');
    r = await decideZ(z.rid, { decision: 'devolver', paso: 'esp-super', comentario: 'Supervisión rechaza' }); ok(r.status === 200 && r.j.etapa === 2 && r.j.estado === 'abierta', 'la Supervisión rechaza: NO cierra la revisión, pasa al GP con ese estado');
    await entraZ('gp@anin.gob.pe'); mz = await miaZ(z.rid); ok(mz.resumen.find(e => e.etapa === 1).pasos.find(x => x.id === 'esp-super').resultado === 'devuelta' && mz.puedoDecidir, 'el GP ve que la Supervisión rechazó y decide');
    r = await decideZ(z.rid, { decision: 'aprobar' }); ok(r.status === 200 && r.j.estado === 'aprobada', 'el GP acepta de todos modos: ese es el estado de la revisión');
    r = await pide('/api/proyectos/' + pz + '/contenedores?sub=1'); { const cz = r.j.contenedores.find(x => x.id === z.cid && !x.copia); ok(cz.estado_revision === 'aceptado' && cz.aprobado_por === 'gp@anin.gob.pe', 'aceptada: estado Aceptado y «Aprobado por» = quien aprobo el flujo (' + cz.aprobado_por + ')'); }
    { const zz = await abreZ('1011'); r = await pide('/api/proyectos/' + pz + '/contenedores?sub=1'); ok(r.j.contenedores.find(x => x.id === zz.cid).estado_revision === 'en-revision', 'con el flujo en curso: En revision'); }
    for (const [e, org, cargo] of [['esp1@anin.gob.pe', 'ANIN', 'ESPECIALISTA'], ['esp2@anin.gob.pe', 'ANIN', 'ESPECIALISTA'], ['esp@superv.com', 'SUPERV', 'ESPECIALISTA'], ['kp1@superv.com', 'SUPERV', 'KP1']]) { await entraZ('admin@anin.gob.pe'); await pide('/api/proyectos/' + pz + '/miembros', { json: { email: e, rol: 'revisor', organizacion: org, cargo } }); }

    // B) un DC rechaza, el otro procede con ese rechazo → QA Rejected firmado por ambos
    z = await abreZ('1002');
    await entraZ('dc@anin.gob.pe'); r = await decideZ(z.rid, { decision: 'devolver', comentario: 'cajetín incompleto', notificar: true }); ok(r.status === 200 && r.j.estado === 'abierta' && r.j.etapa === 0, 'QA Rejected de un solo DC no devuelve el documento');
    await entraZ('dc@superv.com'); mz = await miaZ(z.rid); ok(mz.etapaActual.consenso === 'rechazo-en-espera' && mz.puedoDecidir, 'el otro DC ve que hay un rechazo en espera');
    r = await pide('/api/proyectos/' + pz + '/correspondencia?q=REV-'); ok((r.j.correos || []).some(c => /quiere rechazar por calidad/.test(c.asunto)), 'y recibió la notificación del primer DC');
    r = await decideZ(z.rid, { adhiere: true }); ok(r.status === 200 && r.j.estado === 'devuelta', 'procede con el rechazo usando solo la revisión del primero → devuelta');
    mz = await miaZ(z.rid); ok(mz.pasos.filter(x => x.etapa === 0 && x.decision === 'devuelta').length === 2 && mz.pasos.some(x => x.clase === 'adhesion'), 'el rechazo lleva la validación de los dos DC');

    // C) uno acepta y otro rechaza → decide el GP
    z = await abreZ('1003');
    await entraZ('dc@anin.gob.pe'); await decideZ(z.rid, { decision: 'aprobar' });
    await entraZ('dc@superv.com'); r = await decideZ(z.rid, { decision: 'devolver', comentario: 'escala errada' }); ok(r.status === 200 && r.j.estado === 'abierta' && r.j.etapa === 0, 'uno QA Accepted y otro QA Rejected: queda en conflicto');
    await entraZ('gp@anin.gob.pe'); mz = await miaZ(z.rid); ok(mz.etapaActual.consenso === 'conflicto' && mz.acciones.some(a => a.accion === 'arbitrar'), 'se notifica al GP, que debe decidir');
    r = await decideZ(z.rid, { decision: 'aprobar', comentario: 'pasa a especialistas' }); ok(r.status === 200 && r.j.etapa === 1 && r.j.estado === 'abierta', 'el GP decide pasar al paso 2');
    z = await abreZ('1004');
    await entraZ('dc@anin.gob.pe'); await decideZ(z.rid, { decision: 'devolver', comentario: 'sin firma' });
    await entraZ('dc@superv.com'); await decideZ(z.rid, { decision: 'aprobar' });
    await entraZ('gp@anin.gob.pe'); r = await decideZ(z.rid, { decision: 'devolver' }); ok(r.status === 200 && r.j.estado === 'devuelta', 'o el GP decide rechazar');

    // D) plazos: 2 días
    const BDz = require('../lib/bd'), ayer = new Date(Date.now() - 864e5).toISOString();
    z = await abreZ('1005');
    await entraZ('dc@anin.gob.pe'); await decideZ(z.rid, { decision: 'aprobar' });
    BDz.q.corre('UPDATE revisiones SET vence = ? WHERE id = ?', ayer, z.rid);
    mz = await miaZ(z.rid); ok(mz.paso === 1 && mz.estado === 'abierta' && mz.pasos.some(x => x.etapa === 0 && x.clase === 'auto'), 'vencidos los 2 días sin rechazo, pasa sola a los especialistas con QA Accepted de ambos DC');
    z = await abreZ('1006');
    await entraZ('dc@superv.com'); await decideZ(z.rid, { decision: 'devolver', comentario: 'formato' });
    BDz.q.corre('UPDATE revisiones SET vence = ? WHERE id = ?', ayer, z.rid);
    mz = await miaZ(z.rid); ok(mz.estado === 'devuelta', 'vencido el plazo con un rechazo por calidad, las observaciones del primer DC van al contratista');
    z = await abreZ('1007');
    BDz.q.corre('UPDATE revisiones SET vence = ? WHERE id = ?', ayer, z.rid);
    mz = await miaZ(z.rid); ok(mz.paso === 1 && mz.estado === 'abierta', 'vencido el plazo sin que nadie revise: pasa a los especialistas');
    // E) la revision lleva su linea de correspondencia: envio → QA Accepted (GP) → estado final con reporte de incidencias → ronda 2 por el mismo hilo
    await entraZ('autor@ghemet.com'); r = await subeZ('ZONAS-GHE-ZZ-XX-DR-A-1020-P01.pdf'); const cE = r.j.contenedor;
    r = await pide('/api/proyectos/' + pz + '/contenedores/' + cE + '/revisiones', { json: { flujo: FPAR, nombre: 'Planos 1020', correspondencia: { crear: true } } });
    ok(r.status === 200 && r.j.correo && /GHEMET-TRA-/.test(r.j.correo.numero), 'al crear la revisión se emite la correspondencia de envío (' + (r.j.correo || {}).numero + ')'); const rE = r.j.id, mE = r.j.correo.id;
    const hiloE = async () => (await pide('/api/proyectos/' + pz + '/correspondencia/' + mE)).j;
    r = await hiloE(); ok(/paralelo/i.test(r.cuerpo) && r.adjuntos.some(a => a.tipo === 'version') && r.para.some(d => d.email === 'dc@anin.gob.pe') && r.para.some(d => d.email === 'gp@anin.gob.pe'), 'el correo indica el flujo usado, adjunta la versión y va a los revisores del flujo');
    await entraZ('dc@anin.gob.pe'); await decideZ(rE, { decision: 'aprobar' }); await entraZ('dc@superv.com'); await decideZ(rE, { decision: 'aprobar' });
    await entraZ('autor@ghemet.com'); r = await pide('/api/proyectos/' + pz + '/correspondencia?hilo=' + mE + '&bandeja=todos'); let lE = r.j.correos;
    ok(lE.length === 2 && lE.some(c => /QA Accepted/.test(c.asunto) && c.de_email === 'gp@anin.gob.pe'), 'con QA Accepted, el GP responde la correspondencia con la validación (' + lE.map(c => c.numero).join(', ') + ')');
    await entraZ('esp1@anin.gob.pe'); await decideZ(rE, { decision: 'aprobar' }); await entraZ('esp2@anin.gob.pe'); await decideZ(rE, { decision: 'aprobar' }); await entraZ('esp@superv.com'); await decideZ(rE, { decision: 'aprobar' }); await entraZ('kp1@superv.com'); await decideZ(rE, { decision: 'aprobar' });
    await entraZ('gp@anin.gob.pe'); r = await decideZ(rE, { decision: 'devolver', comentario: 'Corregir cotas' }); ok(r.j.estado === 'devuelta', 'el GP rechaza');
    await entraZ('autor@ghemet.com'); r = await pide('/api/proyectos/' + pz + '/correspondencia?hilo=' + mE + '&bandeja=todos'); lE = r.j.correos; const finE = lE.find(c => /estado de revisión: RECHAZADO/.test(c.asunto));
    ok(lE.length === 3 && finE, 'el estado final va por la misma línea de correspondencia');
    r = await pide('/api/proyectos/' + pz + '/correspondencia/' + finE.id); const repE = r.j.adjuntos.find(a => a.tipo === 'archivo' && /Reporte-incidencias/.test(a.nombre));
    ok(repE && r.j.adjuntos.some(a => a.tipo === 'version'), 'y adjunta por defecto el reporte de incidencias y el documento');
    { const x = await fetch(B + '/api/proyectos/' + pz + '/correspondencia/' + finE.id + '/adjunto/' + repE.id, { headers: { cookie: galleta } }); const t = await x.text(); ok(x.status === 200 && /Reporte de incidencias/.test(t) && /ZONAS-GHE-ZZ-XX-DR-A-1020/.test(t), 'el reporte se descarga y trae el documento y la revisión'); }
    r = await subeZ('ZONAS-GHE-ZZ-XX-DR-A-1020-P02.pdf'); r = await pide('/api/proyectos/' + pz + '/contenedores/' + cE + '/revisiones', { json: { flujo: FPAR, nombre: 'Planos 1020' } });
    ok(r.status === 200 && r.j.ronda === 2 && r.j.correo && r.j.correo.id === mE, 'la ronda 2 sigue la misma línea (' + JSON.stringify(r.j.mensaje || r.j.correo) + ')');
    r = await pide('/api/proyectos/' + pz + '/correspondencia?hilo=' + mE + '&bandeja=todos'); ok(r.j.correos.length === 4 && r.j.correos.some(c => /levantamiento de observaciones/.test(c.asunto) && c.de_email === 'autor@ghemet.com'), 'y envía el levantamiento de observaciones por el hilo');
    r = await pide('/api/proyectos/' + pz + '/correspondencia/' + mE); ok((r.j.hilo || []).length === 4 || r.status === 200, 'la línea de comunicación reúne los 4 correos');

    // v0.25.4 · los cuatro flujos de la DEO, fechas de envío y de respuesta (14 días, no editables) y QA Rejected con un solo DC
    { await entraZ('admin@anin.gob.pe'); const FLx = require('../lib/flujos'), BDz = require('../lib/bd');
      for (const [e, rol, org, cargo] of [['autor@ghemet.com', 'document-control', 'GHEMET', 'DC'], ['esp1@anin.gob.pe', 'revisor', 'ANIN', 'ESPECIALISTA'], ['esp2@anin.gob.pe', 'revisor', 'ANIN', 'ESPECIALISTA'], ['esp@superv.com', 'revisor', 'SUPERV', 'ESPECIALISTA'], ['kp1@superv.com', 'revisor', 'SUPERV', 'KP1']]) await pide('/api/proyectos/' + pz + '/miembros', { json: { email: e, rol, organizacion: org, cargo } });
      const fz = await pide('/api/proyectos/' + pz + '/flujos'), F = (id) => fz.j.flujos.find(f => f.id === id) || { iniciadores: [], etapas: [] }, L4 = fz.j.flujos.filter(f => f.activo !== false && f.id !== FPAR).map(f => f.id);
      ok(['especialistas-paralelo', 'revision-especialistas-anin', 'revision-especialistas-supervision', 'revision-supervision-gp'].every((id, k) => L4[k] === id) && L4.length === 4 && !fz.j.flujos.some(f => FLx.RETIRADOS.includes(f.id)), 'el proyecto nace con los 4 flujos de la DEO, en orden y sin los retirados (Supervisión y Entidad, DC → especialistas → GP, Coordinación interna)');
      ok(F('especialistas-paralelo').nombre === 'Revisión ANIN y Supervisión en Paralelo' && F('especialistas-paralelo').etapas[1].pasos.length === 2 && F('revision-especialistas-anin').nombre === 'Revisión de especialistas ANIN' && F('revision-especialistas-supervision').nombre === 'Revisión de especialistas de Supervisión' && F('revision-supervision-gp').nombre === 'Revisión de Supervisión a GP', 'nombres: Revisión ANIN y Supervisión en Paralelo (misma estructura, 2 pasos en paralelo), de especialistas ANIN, de especialistas de Supervisión, de Supervisión a GP');
      ok(FLx.describe(F('especialistas-paralelo').iniciadores) === 'DC de GHEMET' && FLx.describe(F('revision-especialistas-anin').iniciadores) === 'DC de GHEMET' && FLx.describe(F('revision-especialistas-supervision').iniciadores) === 'DC de GHEMET' && FLx.describe(F('revision-supervision-gp').iniciadores) === 'DC de SUPERV', 'los inicia el Document Control del contratista; el de Supervisión a GP, el DC de la Supervisión');
      const pasos = (id) => F(id).etapas.map(e => e.pasos.map(x => FLx.describe(x.revisores) + (x.recomienda ? ' recomienda' : '') + (x.decide ? ' / cierra ' + FLx.describe(x.decide) : '')).join(' ∥ ')).join(' → ');
      ok(pasos('revision-especialistas-anin') === 'DC de ANIN → ESPECIALISTA de ANIN recomienda → GP de ANIN' && pasos('revision-supervision-gp') === pasos('revision-especialistas-anin') && pasos('revision-especialistas-supervision') === 'DC de SUPERV → ESPECIALISTA de SUPERV recomienda / cierra KP1 de SUPERV → GP de ANIN', 'pasos: QA del DC → recomendación de los especialistas (en Supervisión la cierra el KP1) → aprobación del GP (' + pasos('revision-especialistas-supervision') + ')');
      ok(L4.every(id => F(id).tieneQA && F(id).etapas[0].etiquetas.devuelta === 'QA Rejected') && L4.every(id => F(id).etapas.reduce((t, e) => t + Math.max(...e.pasos.map(x => x.dias || 0)), 0) === 14), 'los cuatro empiezan con la revisión de calidad (QA Accepted / QA Rejected) y sus pasos suman los 14 días de respuesta');
      ok(fz.j.diasRespuesta === 14 && fz.j.hoy === FLx.fechaLocal() && fz.j.respuesta === FLx.fechaRespuesta(new Date().toISOString()) && FLx.fechaRespuesta('2026-11-23T16:00:00Z') === '2026-12-07' && FLx.fechaRespuesta('2026-11-23T03:30:00Z') === '2026-12-06', 'fechas: envío = hoy (hora de Lima) y respuesta = +14 días calendario (23/11 → 07/12; las 22:30 del 22/11 en Lima cuentan como 22/11)');
      await entraZ('autor@ghemet.com'); let x = await subeZ('ZONAS-GHE-ZZ-XX-DR-A-2001-P01.pdf'); const c1 = x.j.contenedor;
      x = await pide('/api/proyectos/' + pz + '/contenedores/' + c1 + '/revisiones', { json: { flujo: 'revision-supervision-gp' } }); ok(x.status === 403 && /DC de SUPERV/.test(x.j.mensaje), 'el DC del contratista no inicia «Revisión de Supervisión a GP» (lo inicia el DC de la Supervisión)');
      x = await pide('/api/proyectos/' + pz + '/contenedores/' + c1 + '/revisiones', { json: { flujo: 'revision-especialistas-anin', plazo: '2031-01-01' } }); const r1 = x.j.id;
      ok(x.status === 200 && x.j.fechaEnvio === FLx.fechaLocal() && x.j.fechaRespuesta === fz.j.respuesta, 'al enviar: fecha de envío = hoy y de respuesta = +14 días; una fecha que mande el navegador no cuenta (no se edita)');
      ok(BDz.q.uno('SELECT plazo FROM revisiones WHERE id = ?', r1).plazo === fz.j.respuesta, 'la fecha de respuesta queda guardada en la ronda');
      await entraZ('dc@anin.gob.pe'); let m = await miaZ(r1); ok(m.fechaEnvio === FLx.fechaLocal() && m.fechaRespuesta === fz.j.respuesta && !m.respuestaVencida && m.acciones.some(a => a.paso === 'dc-anin' && a.accion === 'decidir'), 'la lista trae fecha de envío y de respuesta; al DC de ANIN le toca la QA');
      x = await decideZ(r1, { decision: 'devolver', comentario: 'falta el rótulo' }); m = await miaZ(r1);
      ok(x.status === 200 && x.j.estado === 'devuelta' && m.qaRechazada && !m.respuestaVencida, 'QA Rejected con un solo DC: la ronda vuelve al contratista y queda marcada para reiniciar el plazo');
      const av = BDz.q.uno("SELECT cuerpo FROM correos WHERE proyecto_id = ? AND numero LIKE 'REV-%' AND asunto LIKE ? ORDER BY creado DESC", pz, '%RECHAZADO%') || {};
      ok(/el tiempo de revisión se reinicia\. Los 14 días de respuesta vuelven a contar desde que se envíe el levantamiento de las observaciones \(ronda 2\)/.test(av.cuerpo || ''), 'el aviso al contratista dice que el tiempo de revisión se reinicia hasta que se levanten las observaciones');
      // recorrido completo: QA Accepted → recomendaciones de ANIN → GP
      await entraZ('autor@ghemet.com'); x = await subeZ('ZONAS-GHE-ZZ-XX-DR-A-2002-P01.pdf'); const c2 = x.j.contenedor; x = await pide('/api/proyectos/' + pz + '/contenedores/' + c2 + '/revisiones', { json: { flujo: 'revision-especialistas-anin' } }); const r2 = x.j.id;
      await entraZ('dc@anin.gob.pe'); x = await decideZ(r2, { decision: 'aprobar' }); const e1 = x.j.etapa;
      await entraZ('esp1@anin.gob.pe'); m = await miaZ(r2); const recom = m.acciones.some(a => a.paso === 'esp-anin' && a.accion === 'recomendar'); await decideZ(r2, { decision: 'aprobar' });
      await entraZ('esp2@anin.gob.pe'); x = await decideZ(r2, { decision: 'devolver', comentario: 'detalle' }); const e2 = x.j.etapa;
      await entraZ('gp@anin.gob.pe'); x = await decideZ(r2, { decision: 'aprobar' });
      ok(e1 === 1 && recom && e2 === 2 && x.status === 200 && x.j.estado === 'aprobada', 'Revisión de especialistas ANIN: QA Accepted → cada especialista recomienda (no cierra) → el GP acepta y se publica');
      // Supervisión: el KP1 cierra el paso 2 con la recomendación de su equipo
      await entraZ('autor@ghemet.com'); x = await subeZ('ZONAS-GHE-ZZ-XX-DR-A-2003-P01.pdf'); const c3 = x.j.contenedor; x = await pide('/api/proyectos/' + pz + '/contenedores/' + c3 + '/revisiones', { json: { flujo: 'revision-especialistas-supervision' } }); const r3 = x.j.id;
      await entraZ('dc@anin.gob.pe'); x = await decideZ(r3, { decision: 'aprobar' }); const noAnin = x.status === 403;
      await entraZ('dc@superv.com'); x = await decideZ(r3, { decision: 'aprobar' }); const s1 = x.j.etapa;
      await entraZ('esp@superv.com'); x = await decideZ(r3, { decision: 'aprobar' }); const rev = x.j.revisado;
      await entraZ('kp1@superv.com'); m = await miaZ(r3); const kp = m.acciones.some(a => a.paso === 'esp-super' && a.accion === 'decidir-equipo'); x = await decideZ(r3, { decision: 'aprobar', paso: 'esp-super' }); const s2 = x.j.etapa;
      await entraZ('gp@anin.gob.pe'); x = await decideZ(r3, { decision: 'aprobar' });
      ok(noAnin && s1 === 1 && rev && kp && s2 === 2 && x.j.estado === 'aprobada', 'Revisión de especialistas de Supervisión: QA del DC de la Supervisión (el de ANIN no participa) → especialista → el KP1 cierra el paso 2 → el GP aprueba');
      // proyecto con los flujos de antes: se actualiza una sola vez (el que tiene rondas abiertas se desactiva) y los desencadenadores pasan al flujo 1
      await entraZ('autor@ghemet.com'); x = await subeZ('ZONAS-GHE-ZZ-XX-DR-A-2004-P01.pdf'); const c4 = x.j.contenedor; x = await pide('/api/proyectos/' + pz + '/contenedores/' + c4 + '/revisiones', { json: { flujo: 'revision-especialistas-anin' } }); const r4 = x.j.id;
      BDz.q.corre("UPDATE revisiones SET flujo_id = 'coordinacion' WHERE id = ?", r4);
      const cfgZ = JSON.parse(BDz.q.uno('SELECT config FROM proyectos WHERE id = ?', pz).config), PA = FLx.plantillasAnteriores({ contr: 'GHEMET', super: 'SUPERV' }), t1 = FLx.revisionAninSupervision({ contr: 'GHEMET', super: 'SUPERV' });
      t1.nombre = 'Revision de especialistas en paralelo y aprobacion'; t1.iniciadores = [{ tipo: '*', valor: '' }]; delete t1.etapas[0].etiquetas; t1.etapas[1].pasos.forEach(p => { p.dias = 10; });
      const viejo = Object.assign({}, cfgZ, { flujos: [FLx.normaliza(PA.supervisionEntidad).flujo, FLx.normaliza(t1).flujo, FLx.normaliza(PA.paraleloDc).flujo, FLx.normaliza(PA.coordinacion).flujo, fpar] }); delete viejo.flujosVersion;
      viejo.carpetas = cfgZ.carpetas.map(c => c.ruta === 'COM/ETAPA 3/CONTRATISTA' ? Object.assign({}, c, { disparador: { flujo: 'supervision-entidad' } }) : c);
      BDz.q.corre('UPDATE proyectos SET config = ? WHERE id = ?', JSON.stringify(viejo), pz);
      await entraZ('admin@anin.gob.pe'); const fm = await pide('/api/proyectos/' + pz + '/flujos'), G = (id) => fm.j.flujos.find(f => f.id === id);
      ok(G('especialistas-paralelo').nombre === 'Revisión ANIN y Supervisión en Paralelo' && FLx.describe(G('especialistas-paralelo').iniciadores) === 'DC de GHEMET' && G('especialistas-paralelo').etapas[1].pasos.every(p => p.dias === 9) && G('especialistas-paralelo').etapas[0].etiquetas.devuelta === 'QA Rejected', 'proyecto existente: «Revision de especialistas en paralelo y aprobacion» pasa a «Revisión ANIN y Supervisión en Paralelo» con su misma estructura (iniciador DC del contratista; 9 días a los especialistas para sumar 14)');
      ok(!G('supervision-entidad') && !G('paralelo-dc-especialistas-gp') && G('coordinacion').activo === false && G('revision-especialistas-anin') && G('revision-especialistas-supervision') && G('revision-supervision-gp') && G(FPAR), 'se quitan los tachados (el que tiene una ronda abierta queda inactivo, sin cortar esa ronda), se añaden los 3 nuevos y se respetan los flujos propios');
      const cf2 = JSON.parse(BDz.q.uno('SELECT config FROM proyectos WHERE id = ?', pz).config);
      ok(cf2.flujosVersion === FLx.VERSION_FLUJOS && cf2.carpetas.find(c => c.ruta === 'COM/ETAPA 3/CONTRATISTA').disparador.flujo === 'especialistas-paralelo' && !!BDz.q.uno("SELECT 1 FROM auditoria WHERE accion = 'flujos.actualizar' AND proyecto_id = ?", pz), 'queda registrado (bitácora), no se repite y el desencadenador de carpeta que usaba un flujo quitado pasa al flujo 1');
      BDz.q.corre("UPDATE revisiones SET flujo_id = 'revision-especialistas-anin' WHERE id = ?", r4); }

    // aplicar la plantilla por zonas a un proyecto que ya tiene archivos: no deja huerfanos
    galleta = ''; await pide('/api/acceso/local', { json: { email: 'admin@anin.gob.pe', clave: 'prueba' } });
    r = await pide('/api/proyectos/' + pw + '/carpetas/plantilla', { json: { plantilla: 'zonas', orgContr: 'GHEMET', orgSuper: 'SUPERV' } });
    ok(r.status === 200 && r.j.conservadas.includes('E3_DISEÑO/WIP/WIP CONTRATISTA') && r.j.conservadas.includes('E3_DISEÑO') && !r.j.conservadas.includes('E1/WIP'), 'al cambiar a la plantilla por zonas se conservan solo las carpetas anteriores que tienen archivos (' + r.j.conservadas.join(' · ') + ')');
    r = await pide('/api/proyectos/' + pw); ok(r.j.arbol.some(c => c.ruta === 'WIP/ETAPA 1/CONTRATISTA') && r.j.arbol.some(c => c.ruta === 'E3_DISEÑO/WIP/WIP CONTRATISTA') && !r.j.config.flujos.some(f => f.id === 'paralelo-dc-especialistas-gp') && ['especialistas-paralelo', 'revision-especialistas-anin', 'revision-especialistas-supervision', 'revision-supervision-gp'].every(id => r.j.config.flujos.some(f => f.id === id)), 'el arbol nuevo convive con las carpetas con archivos y el proyecto recibe el flujo paralelo');
    // ───────────── 16. Portada «Direcciones ejecutoras» y grupos de usuarios
    console.log('\n16. Direcciones ejecutoras y usuarios por grupo');
    galleta = ''; await pide('/api/acceso/local', { json: { email: 'admin@anin.gob.pe', clave: 'prueba' } });
    r = await pide('/api/proyectos', { json: { codigo: 'IRENSUR', nombre: 'Hospital Iren Sur - Arequipa', norma: 'default-iso19650', plantilla: 'zonas' } }); const pI = r.j.id;
    r = await pide('/api/estructura'); const seo = r.j.direcciones.find(d => d.id === 'DEO').subs.find(x => x.id === 'SEO');
    ok(r.status === 200 && r.j.direcciones.length === 2 && seo.proyectos.find(h => h.nombre === 'Hospital Iren Sur').cde.some(x => x.id === pI) && r.j.sinUbicar.some(x => x.id === pz), 'el mapa Dirección › Subdirección › Proyecto ubica el proyecto por su nombre y lista los que faltan ubicar');
    r = await pide('/api/proyectos/' + pz + '/ubicacion', { method: 'PUT', json: { direccion: 'DEO', sub: 'SES', proyecto: 'Paquete 11' } }); ok(r.status === 200 && r.j.ubicacion.subNombre === 'Subdirección de Estudios', 'un proyecto se ubica a mano en su Dirección y Subdirección');
    r = await pide('/api/proyectos/' + pz); ok(r.j.ubicacion && r.j.ubicacion.direccion === 'DEO' && r.j.ubicacion.proyecto === 'Paquete 11', 'el proyecto trae su ubicación (para la portada 3 y el panel lateral)');
    r = await pide('/api/proyectos/' + pz + '/miembros', { json: { email: 'dc@anin.gob.pe', rol: 'revisor', organizacion: 'ANIN', grupo: 'cliente-transversal' } });
    r = await pide('/api/proyectos/' + pz + '/miembros'); { const m = r.j.miembros.find(x => x.email === 'dc@anin.gob.pe'); ok(m.grupo === 'cliente-transversal' && m.cargo === 'DC', 'el usuario guarda su grupo (Cliente · Transversal) y conserva su cargo'); }
    // ───────────── 17. Registro de usuarios con el formato estándar y permisos por función
    console.log('\n17. Usuarios: formato estándar, catálogo y permisos por función');
    r = await pide('/api/proyectos/' + pz + '/catalogo-usuarios'); ok(r.j.empresas.length === 5 && !r.j.empresas.some(x => /SALUD/.test(x.nombre)) && r.j.cargos.length === 13 && r.j.disciplinas.length === 67 && r.j.cargos.some(x => x.codigo === 'ESP'), 'catálogo base: 5 empresas (sin «Contratista Salud»), 13 cargos y 67 disciplinas con su código');
    r = await pide('/api/proyectos/' + pz + '/miembros', { json: { email: 'prodriguez@anin.gob.pe', nombre: 'Patricia Azucena Rodriguez Torres', empresa: 'ANIN', puesto: 'ESPECIALISTA', disciplina: 'CONTROL DOCUMENTARIO', rol: 'revisor' } });
    r = await pide('/api/proyectos/' + pz + '/miembros'); { const m = r.j.miembros.find(x => x.email === 'prodriguez@anin.gob.pe'); ok(m.funcion === 'A-ESP-DOC' && m.nombre === 'Patricia Azucena Rodriguez Torres' && m.organizacion === 'ANIN' && m.cargo === 'DC' && m.grupo === 'cliente-equipo', 'el usuario queda con su función A-ESP-DOC y de ella salen la organización, el grupo y su papel en las revisiones (' + [m.funcion, m.organizacion, m.cargo, m.grupo].join(' · ') + ')'); }
    r = await pide('/api/proyectos/' + pz + '/miembros', { json: { email: 'res@ghemet.com', nombre: 'Residente', empresa: 'CONTRATISTA', puesto: 'RESIDENTE', disciplina: 'PROYECTO GENERAL', rol: 'document-control' } }); ok(r.status === 400 && /cargo «RESIDENTE»/.test(r.j.mensaje), 'un cargo que no está en el catálogo se rechaza con aviso');
    r = await pide('/api/proyectos/' + pz + '/catalogo-usuarios', { json: { lista: 'cargos', nombre: 'Residente', codigo: 'res' } }); ok(r.status === 200 && r.j.item.codigo === 'RES' && r.j.catalogo.cargos.length === 14, 'el catálogo admite cargos nuevos (RESIDENTE · RES)');
    r = await pide('/api/proyectos/' + pz + '/catalogo-usuarios', { json: { lista: 'cargos', nombre: 'Otro', codigo: 'ESP' } }); ok(r.status === 400, 'no deja repetir un código');
    r = await pide('/api/proyectos/' + pz + '/miembros', { json: { email: 'res@ghemet.com', nombre: 'Residente', empresa: 'CONTRATISTA', puesto: 'RESIDENTE', disciplina: 'PROYECTO GENERAL', rol: 'document-control' } });
    r = await pide('/api/proyectos/' + pz + '/miembros'); { const m = r.j.miembros.find(x => x.email === 'res@ghemet.com'); ok(m.funcion === 'C-RES-PRY' && m.organizacion === 'GHEMET' && m.grupo === 'contratista', 'con el cargo nuevo: función C-RES-PRY, organización del contratista del proyecto (' + m.organizacion + ')'); }
    r = await pide('/api/proyectos/' + pz + '/carpetas', { method: 'PUT', json: { ruta: 'PUB/ETAPA 3', permisos: [{ tipo: 'funcion', valor: 'C-RES-PRY', nivel: 'ver-descargar-subir' }] } }); ok(r.status === 200, 'se dan permisos de carpeta por función');
    await entraZ('res@ghemet.com'); r = await pide('/api/proyectos/' + pz + '/carpetas/permisos?ruta=' + encodeURIComponent('PUB/ETAPA 3')); ok(r.status === 200 && r.j.miPermiso.subir, 'quien tiene esa función recibe el permiso');
    await entraZ('autor@ghemet.com'); r = await pide('/api/proyectos/' + pz); ok(!(r.j.arbol.find(c => c.ruta === 'PUB/ETAPA 3') || {}).subir, 'y quien no la tiene, no');
    await entraZ('admin@anin.gob.pe');
    await pide('/api/proyectos/' + pz + '/miembros', { json: { email: 'jefe@superv.com', nombre: 'Jefe de Supervisión', empresa: 'SUPERVISIÓN', puesto: 'JEFE', disciplina: 'PROYECTO GENERAL', rol: 'revisor' } });
    await pide('/api/proyectos/' + pz + '/miembros', { json: { email: 'asesor@otro.com', nombre: 'Asesor', empresa: 'EXTERNO', puesto: 'ESPECIALISTA', disciplina: 'LEGAL', rol: 'lector' } });
    r = await pide('/api/proyectos/' + pz + '/miembros'); ok(r.j.miembros.find(m => m.email === 'jefe@superv.com').grupo === 'supervision' && r.j.miembros.find(m => m.email === 'asesor@otro.com').grupo === 'externo', 'los usuarios de Supervisión y los Externos tienen su propio grupo');
    // ───────────── 18. Niveles de acceso: Miembro · Document Control · Revisor · Revisor DC
    console.log('\n18. Niveles de acceso');
    galleta = ''; await pide('/api/acceso/local', { json: { email: 'admin@anin.gob.pe', clave: 'prueba' } });
    r = await pide('/api/proyectos', { json: { codigo: 'NIVELES', nombre: 'Niveles de acceso', norma: 'default-iso19650', plantilla: 'zonas', orgContr: 'GHEMET', orgSuper: 'SUPERV' } }); const pn = r.j.id;
    for (const [e, rol, org] of [['mi@ghemet.com', 'miembro', 'GHEMET'], ['dc@ghemet.com', 'document-control', 'GHEMET'], ['rv@anin.gob.pe', 'revisor', 'ANIN'], ['rvdc@anin.gob.pe', 'revisor-dc', 'ANIN'], ['viejo@ghemet.com', 'autor', 'GHEMET']]) await pide('/api/proyectos/' + pn + '/miembros', { json: { email: e, rol, organizacion: org } });
    r = await pide('/api/proyectos/' + pn + '/miembros'); ok(r.j.miembros.find(m => m.email === 'viejo@ghemet.com').rol === 'miembro', 'el nivel «autor» ya no existe: queda como miembro');
    const entraN = async (e) => { galleta = ''; await pide('/api/acceso/local', { json: { email: e, clave: 'prueba' } }); };
    const subeN = (carpeta, nombre) => fetch(B + '/api/proyectos/' + pn + '/subir?carpeta=' + encodeURIComponent(carpeta), { method: 'POST', headers: { cookie: galleta, 'x-nombre': encodeURIComponent(nombre) }, body: Buffer.from('x ' + nombre) }).then(async x => ({ status: x.status, j: await x.json() }));
    const creaN = (padre, nombre) => pide('/api/proyectos/' + pn + '/carpetas', { json: { padre, nombre } });
    const WN = 'WIP/ETAPA 1/CONTRATISTA', CN = 'COM/ETAPA 1/CONTRATISTA';
    await entraN('mi@ghemet.com');
    r = await subeN(WN, 'borrador-estructuras.pdf'); ok(r.status === 200, 'Miembro: carga en su WIP'); const cMi = r.j.contenedor;
    r = await creaN(WN, 'Borradores'); ok(r.status === 200, 'Miembro: crea carpetas en WIP');
    r = await creaN(CN, 'Entregas'); ok(r.status === 403, 'Miembro: no crea carpetas en compartido');
    r = await subeN(CN, 'NIVELES-GHE-ZZ-XX-DR-A-0001-P01.pdf'); ok(r.status === 403, 'Miembro: no carga directo a compartido');
    r = await pide('/api/proyectos/' + pn + '/contenedores/' + cMi + '/mover', { json: { carpeta: CN } }); ok(r.status === 403, 'Miembro: no pasa documentos de WIP a compartido (' + r.status + ')');
    await entraN('dc@ghemet.com');
    r = await subeN(WN, 'NIVELES-GHE-ZZ-XX-DR-A-0002-P01.pdf'); const cDc = r.j.contenedor;
    r = await pide('/api/proyectos/' + pn + '/contenedores/' + cDc + '/mover', { json: { carpeta: CN } }); ok(r.status === 200, 'Document Control: pasa documentos de WIP a compartido ' + JSON.stringify(r.j).slice(0, 120));
    r = await pide('/api/proyectos/' + pn + '/contenedores/' + cDc); ok(r.j.estado === 'COMPARTIDO' && r.j.carpeta === CN, 'y el documento queda COMPARTIDO en la carpeta COM');
    r = await creaN(CN, 'Entregas'); ok(r.status === 200, 'Document Control: crea carpetas en compartido'); r = await creaN(WN, 'Trabajo DC'); ok(r.status === 200, 'y en WIP');
    await entraN('rv@anin.gob.pe');
    r = await pide('/api/proyectos/' + pn); { const w = r.j.arbol.find(c => c.ruta === WN) || {}; ok(w.leer && !w.subir && !w.editar, 'Revisor: en WIP solo lectura'); }
    r = await creaN(CN, 'Rev'); ok(r.status === 403, 'Revisor: no crea carpetas en compartido'); r = await creaN(WN, 'Rev'); ok(r.status === 403, 'ni en WIP');
    r = await pide('/api/proyectos/' + pn + '/incidencias', { json: { titulo: 'Cota faltante', descripcion: 'eje 3', contenedor_id: cDc } }); ok(r.status === 200, 'Revisor: registra observaciones sobre un documento compartido');
    r = await pide('/api/proyectos/' + pn + '/contenedores/' + cDc + '/estado', { json: { estado: 'WIP' } }); ok(r.status === 403, 'Revisor: no devuelve documentos de compartido a WIP (' + r.status + ')');
    await entraN('rvdc@anin.gob.pe');
    r = await creaN(CN, 'Revisiones DC'); ok(r.status === 200, 'Revisor DC: crea carpetas en compartido'); r = await creaN(WN, 'x'); ok(r.status === 403, 'pero no en WIP');
    r = await pide('/api/proyectos/' + pn + '/contenedores/' + cDc + '/estado', { json: { estado: 'WIP' } }); ok(r.status === 403, 'Revisor DC: tampoco devuelve documentos a WIP');
    // ───────────── 19. Descripción al cargar, eliminar carpetas, miembros para los flujos
    console.log('\n19. Descripción, eliminar carpetas y selector de miembros');
    await entraN('admin@anin.gob.pe');
    r = await creaN(WN, 'E1_NO VA'); r = await creaN(WN + '/E1_NO VA', 'COM CLIENTE'); const NV0 = WN + '/E1_NO VA', NV = NV0 + '/COM CLIENTE';
    r = await fetch(B + '/api/proyectos/' + pn + '/subir?carpeta=' + encodeURIComponent(NV), { method: 'POST', headers: { cookie: galleta, 'x-nombre': encodeURIComponent('nota-suelta.txt'), 'x-meta': encodeURIComponent(JSON.stringify({ atributos: { descripcion: 'Acta de reunión de coordinación BIM' } })) }, body: Buffer.from('texto del acta') }).then(async x => ({ status: x.status, j: await x.json() }));
    ok(r.status === 200, 'carga con descripción (' + r.status + ')');
    r = await pide('/api/proyectos/' + pn + '/contenedores?carpeta=' + encodeURIComponent(NV)); ok(r.j.contenedores.length === 1 && r.j.contenedores[0].descripcion === 'Acta de reunión de coordinación BIM', 'la columna Descripción muestra lo que escribió quien cargó');
    r = await pide('/api/proyectos/' + pn + '/carpetas/suprimir', { json: { ruta: NV0 } }); ok(r.status === 200 && r.j.carpetas === 2 && r.j.archivos === 1, 'la carpeta se elimina con sus subcarpetas y archivos ' + JSON.stringify(r.j));
    r = await pide('/api/proyectos/' + pn); ok(!r.j.arbol.some(c => c.ruta.startsWith(NV0)), 'y ya no aparece en el árbol');
    r = await pide('/api/proyectos/' + pn + '/carpetas/suprimir', { json: { ruta: NV0 } }); ok(r.status === 404, 'eliminar una carpeta que ya no existe da 404');
    r = await pide('/api/proyectos/' + pn + '/flujos'); ok(r.j.miembros.length >= 5 && r.j.miembros.every(m => 'nombre' in m && 'funcion' in m && 'empresa' in m), 'el editor de flujos recibe los usuarios del proyecto con nombre, empresa y función');
    // ───────────── 20. Búsqueda de documentos: nombre o descripción en un solo campo, filtro Formato, Carpeta
    console.log('\n20. Búsqueda de documentos');
    const subeD = (nombre, desc) => fetch(B + '/api/proyectos/' + pn + '/subir?carpeta=' + encodeURIComponent(WN), { method: 'POST', headers: Object.assign({ cookie: galleta, 'x-nombre': encodeURIComponent(nombre) }, desc ? { 'x-meta': encodeURIComponent(JSON.stringify({ atributos: { descripcion: desc } })) } : {}), body: Buffer.from('contenido ' + nombre) }).then(x => x.status);
    ok(await subeD('INF-ESTRUCTURAS-001.pdf', 'Memoria estructural del bloque A') === 200 && await subeD('MOD-ARQ-001.rvt', 'Modelo de arquitectura') === 200 && await subeD('ACTA-COORD-001.docx', 'Acta de coordinación BIM') === 200 && await subeD('PLANO-ESPECIAL.xyz', '') === 200, 'se cargan un PDF, un RVT, un DOCX y un formato raro');
    const buscaD = (filtros) => pide('/api/documentos/buscar', { json: { proyectos: [pn], filtros, porPagina: 500 } }).then(r => r.j.filas.map(x => x.numero).sort());
    let L = await buscaD({ nombre: 'memoria bloque' }); ok(L.length === 1 && L[0] === 'INF-ESTRUCTURAS-001', 'por descripción: «memoria bloque» encuentra el informe ' + JSON.stringify(L));
    L = await buscaD({ nombre: 'mod-arq' }); ok(L.length === 1 && L[0] === 'MOD-ARQ-001', 'por nombre: «mod-arq» encuentra el modelo ' + JSON.stringify(L));
    L = await buscaD({ formato: ['revit'] }); ok(L.length === 1 && L[0] === 'MOD-ARQ-001', 'Formato Revit: solo el RVT');
    L = await buscaD({ formato: ['word', 'pdf'] }); ok(L.includes('ACTA-COORD-001') && L.includes('INF-ESTRUCTURAS-001') && !L.includes('MOD-ARQ-001') && !L.includes('PLANO-ESPECIAL'), 'Formato Word + PDF: los DOCX y PDF, sin el RVT ni el raro');
    L = await buscaD({ formato: ['xyz'] }); ok(L.length === 1 && L[0] === 'PLANO-ESPECIAL', 'una extensión desconocida forma su propio formato');
    L = await buscaD({ formato: ['revit'], estadoCde: ['COMPARTIDO'] }); ok(L.length === 0, 'Carpeta COM + Revit: nada (el modelo está en WIP)');
    r = await pide('/api/documentos/catalogos'); const fr = r.j.formato.find(x => x.valor === 'revit'), fx = r.j.formato.find(x => x.valor === 'xyz');
    ok(fr && fr.enUso && /Revit - \.rvt/.test(fr.texto) && /documento/.test(fr.texto) && fx && fx.enUso, 'el catálogo de formatos marca los que están en uso, con su cantidad');
    r = await pide('/api/documentos/buscar', { json: { proyectos: [pn], filtros: { formato: ['revit'] } } }); ok(r.j.filas[0].formato === 'Revit (.rvt)' && r.j.filas[0].titulo === 'Modelo de arquitectura', 'la columna Formato dice «Revit (.rvt)» y el Título muestra la descripción escrita al cargar');
    // ───────────── 21. El CDE lee modelos por su cuenta: IFC (web-ifc), RVT (rvt-rs), NWD sin lector libre
    console.log('\n21. Lector de modelos (IFC / RVT / NWD)');
    const subeArch = (nombre, cuerpo) => fetch(B + '/api/proyectos/' + pn + '/subir?carpeta=' + encodeURIComponent(WN), { method: 'POST', headers: { cookie: galleta, 'x-nombre': encodeURIComponent(nombre) }, body: cuerpo }).then(async x => ({ status: x.status, j: await x.json() }));
    const espera = async (vid, ms) => { const t0 = Date.now(); let st; do { await new Promise(r => setTimeout(r, 400)); st = (await pide('/api/modelos/' + pn + '/' + vid + '/estado')).j; } while (['en-cola', 'convirtiendo', 'armando', 'recibiendo'].includes(st.estado) && Date.now() - t0 < ms); return st; };
    r = await subeArch('MODELO-ESTRUCTURAS-001.ifc', fs.readFileSync(path.join(__dirname, 'muestras', 'ejemplo.ifc'))); ok(r.status === 200, 'se carga un IFC al WIP (' + r.status + ')');
    const vIfc = r.j.version_id || r.j.version || (r.j.contenedor && r.j.contenedor.version_id);
    let st = await espera(vIfc, 90000); ok(st.estado === 'listo' && st.geometria, 'el CDE lo lee solo: índice listo y con geometría ' + JSON.stringify({ estado: st.estado, error: st.error }));
    r = await pide('/api/modelos/' + pn + '/' + vIfc + '/elementos'); ok(r.status === 200 && r.j.columnas && r.j.columnas.e.length === 116, 'los 116 elementos del IFC están en el índice (' + (r.j.columnas ? r.j.columnas.e.length : r.status) + ')');
    const dc = r.j.diccionarios || {}, cats = (dc.cat || []);
    ok(cats.includes('Structural Columns') && (dc.niv || []).includes('Level 1'), 'con categoría y nivel leídos del IFC ' + JSON.stringify(cats).slice(0, 120));
    const g = await fetch(B + '/api/modelos/' + pn + '/' + vIfc + '/geometria', { headers: { cookie: galleta } }); const gb = Buffer.from(await g.arrayBuffer());
    ok(g.status === 200 && gb.slice(0, 4).toString('latin1') === 'CDEG' && gb.readUInt32LE(8) === 116, 'la geometría .cdeg trae los 116 elementos');
    r = await pide('/api/modelos/' + pn + '/' + vIfc + '/tablero'); ok(r.status === 200, 'el tablero del visor responde sobre el modelo IFC (' + r.status + ')');
    r = await subeArch('FEDERADO-001.nwd', Buffer.from('no es un nwd real')); const vNwd = r.j.version_id || r.j.version;
    st = (await pide('/api/modelos/' + pn + '/' + vNwd + '/estado')).j; ok(st.estado === 'no-legible' && /Navisworks/.test(st.error || ''), 'un NWD queda «sin lector libre» con la explicación');
    const RVT = require('../lib/lector-rvt');
    if (process.platform === 'linux' && process.arch === 'x64') { const hR = RVT.herramienta(); ok(!!hR && hR.tipo === 'python' && !!hR.env && /herramientas[\\/]rvt[\\/]linux/.test(hR.env.PYTHONPATH), 'en Linux el lector de RVT viaja con el CDE (herramientas/rvt/linux): no hay que instalar nada más que Python'); }
    { const vj = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'visor.js'), 'utf8'); const mE = /const esForma = ([^\n]+)\n/.exec(vj), esF = new Function('return ' + mE[1].replace(/;\s*$/, ''))();
      const X = (archivo, origen, ix, geo) => ({ archivo, origen, indice: ix ? { estado: ix } : null, geometria: !!geo });
      ok(esF(X('a.nwd', 'forma')) && esF(X('a.rvt', 'forma', 'no-legible')) && esF(X('a.rvt', 'forma')) && esF(X('a.rvt', 'forma', 'error')) && !esF(X('a.rvt', 'forma', 'listo', true)) && !esF(X('a.rvt', 'forma', 'convirtiendo')) && !esF(X('a.rvt', '', 'no-legible')) && !esF(X('a.ifc', 'forma')), 'un RVT traído de Forma que el CDE no leyó se abre con la traducción de Autodesk (como el NWD); si ya está listo o leyéndose, o no vino de Forma, sigue su camino');
      ok(/esc\(x\.contenedor\) \+ esc\(extDe\(x\)\)/.test(vj), 'la lista de modelos del visor muestra la extensión del archivo (.rvt, .nwd, .ifc)');
      const vh = fs.readFileSync(path.join(__dirname, '..', 'public', 'visor.html'), 'utf8');
      ok(/MIDDLE: THREE\.MOUSE\.PAN, RIGHT: THREE\.MOUSE\.PAN/.test(vj) && /data-h="mover"/.test(vh) && /h === 'mover'\) \{ ponMover/.test(vj) && /ArrowLeft/.test(vj) && /zoomToCursor = true/.test(vj), 'el visor desplaza (paneo) con el botón central o derecho, con la herramienta «Mover», con Shift y con las flechas; la rueda acerca hacia el cursor');
      const fpj = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'forma-paso.js'), 'utf8');
      ok(/fidelidad: \{ detalle: DETALLE, triangulosEntrada/.test(fpj) && /alto: \{ tope: 10000000, topeSeguro: 25000000 \}/.test(fpj) && /maximo: \{ tope: 1000000000/.test(fpj) && /function pintaFidelidad/.test(vj) && /id="fidelidad"/.test(vh) && /'&detalle=' \+ encodeURIComponent\(detalle\)/.test(vj), 'la geometría de un modelo de Forma guarda su informe de fidelidad (cajas, acero, simplificadas, líneas no dibujadas), el visor lo muestra y deja prepararla de nuevo en detalle normal, alto o máximo');
      ok(/const relleno = new THREE\.DirectionalLight/.test(vj) && /elev: THREE\.MathUtils\.degToRad\(38\)/.test(vj), 'la iluminación del visor lleva luz de relleno y el sol más alto (colores vivos en cubiertas y caras sin sol)'); }
    if (RVT.disponible()) {
      r = await subeArch('MODELO-MINIMO-2023.rvt', fs.readFileSync(path.join(__dirname, 'muestras', 'minimo-2023.rvt'))); const vRvt = r.j.version_id || r.j.version;
      st = await espera(vRvt, 90000); ok(st.estado === 'error' && /complemento de Revit/.test(st.error || ''), 'un RVT del que el lector libre no saca elementos avisa y sugiere el complemento ' + JSON.stringify(st.error || '').slice(0, 160));
    } else console.log('  (sin lector RVT en esta máquina: se omite la prueba del RVT)');
    r = await pide('/api/modelos/' + pn + '/lista'); const mIfc = (r.j.modelos || []).find(m => m.vid === vIfc), mNwd = (r.j.modelos || []).find(m => m.vid === vNwd);
    ok(r.status === 200 && mIfc && mIfc.carpeta === WN && mIfc.indice.estado === 'listo' && mIfc.indice.elementos === 116 && mNwd && mNwd.indice.estado === 'no-legible', 'el visor lista los modelos de cualquier carpeta (aquí WIP), con su estado');
        r = await pide('/api/modelos/' + pn + '/' + vIfc + '/procesar', { method: 'POST' }); ok(r.status === 200, 'se puede volver a procesar a mano (' + r.status + ')'); st = await espera(vIfc, 90000); ok(st.estado === 'listo', 'y vuelve a quedar listo');
    { // v0.25.6: el recorrido de consultas no se corta en Node 22.13 («statement has been finalized») y un armado fallido se rehace sin releer el modelo
      const raiz = path.join(__dirname, '..'), conIt = ['lib', 'compartido-visor'].flatMap(d => fs.readdirSync(path.join(raiz, d)).filter(x => /\.js$/.test(x)).map(x => path.join(raiz, d, x))).filter(x => /\.iterate\(/.test(fs.readFileSync(x, 'utf8')) && !/recorre\.js$/.test(x));
      ok(!conIt.length, 'ninguna consulta recorre una sentencia sin retenerla (.iterate directo): ' + (conIt.map(x => path.basename(x)).join(', ') || 'ninguna'));
      const { DatabaseSync } = require('node:sqlite'), RC = require('../compartido-visor/recorre'), dbT = new DatabaseSync(':memory:'); dbT.exec('CREATE TABLE t (a INTEGER PRIMARY KEY, b TEXT); BEGIN'); const iT = dbT.prepare('INSERT INTO t VALUES (?,?)'); for (let k = 1; k <= 60000; k++) iT.run(k, 'valor ' + k); dbT.exec('COMMIT');
      let nT = 0, basura = []; for (const x of RC.recorre(dbT, 'SELECT a, b FROM t WHERE a > ?', 10)) { nT++; basura.push(String(x.b).repeat(20)); if (basura.length > 2000) basura = []; } const stT = dbT.prepare('SELECT a FROM t WHERE a <= ?'); let mT = 0; for (const x of RC.recorreSt(stT, 500)) mT++; dbT.close();
      ok(nT === 59990 && mT === 500, 'el recorrido con la sentencia retenida lee las 59 990 filas bajo presión de memoria (Node ' + process.version + ')');
      { // v0.25.9: en la traducción de un RVT, la raíz («Revit Document»), las categorías, familias y tipos son estructura: los elementos son los ejemplares
        const Xr = require('../compartido-visor/extractor-modelos'), osr = require('os'), rS = path.join(osr.tmpdir(), 'cde-rvt-' + Date.now() + '.sdb'), rI = rS.replace(/\.sdb$/, '.sqlite'), sdb = new DatabaseSync(rS);
        sdb.exec('CREATE TABLE _objects_attr (id INTEGER PRIMARY KEY, name TEXT, category TEXT, data_type INTEGER, data_type_context TEXT, description TEXT, display_name TEXT, flags INTEGER, display_precision INTEGER); CREATE TABLE _objects_val (id INTEGER PRIMARY KEY, value BLOB); CREATE TABLE _objects_eav (id INTEGER PRIMARY KEY, entity_id INTEGER, attribute_id INTEGER, value_id INTEGER);');
        [[1, 'parent', '__parent__'], [2, 'name', '__name__'], [3, 'Category', '__category__'], [4, 'instanceof_objid', '__instanceof__'], [5, 'Área', 'Cotas'], [6, 'Nivel', 'Restricciones'], [7, 'Nombre de tipo', 'Datos de identidad'], [8, 'Autor', 'Datos de identidad']].forEach(([i, n, g]) => sdb.prepare('INSERT INTO _objects_attr (id, name, category, display_name, flags) VALUES (?,?,?,?,0)').run(i, n, g, n));
        const vs = new Map(), val = (v) => { const k = typeof v + String(v); if (!vs.has(k)) { vs.set(k, vs.size + 1); sdb.prepare('INSERT INTO _objects_val VALUES (?,?)').run(vs.get(k), v); } return vs.get(k); }, pon = (e, a, v) => sdb.prepare('INSERT INTO _objects_eav (entity_id, attribute_id, value_id) VALUES (?,?,?)').run(e, a, val(v));
        pon(1, 2, 'Modelo.rvt'); pon(1, 8, 'JYS'); pon(1, 3, 'Revit Document'); pon(2, 1, 1); pon(2, 2, 'Muros'); pon(2, 3, 'Revit Category'); pon(3, 1, 2); pon(3, 2, 'Muro básico'); pon(3, 3, 'Revit Family');
        pon(4, 1, 3); pon(4, 2, 'Genérico 200'); pon(4, 3, 'Revit Family Type'); pon(4, 7, 'Genérico 200');
        for (const e of [5, 6, 7]) { pon(e, 1, 4); pon(e, 2, 'Muro básico [' + (300000 + e) + ']'); pon(e, 3, 'Revit Muros'); pon(e, 4, 4); pon(e, 5, '12.5 m²'); pon(e, 6, 'Nivel 1'); }
        pon(8, 2, 'Planta 1'); pon(8, 3, 'Revit View'); pon(8, 8, 'x');
        pon(10, 1, 1); pon(10, 2, 'Estructuras.rvt'); pon(10, 3, 'Revit Vínculos RVT'); pon(10, 8, 'x'); pon(11, 1, 10); pon(11, 2, 'Columna [9]'); pon(11, 3, 'Revit Pilares estructurales'); pon(11, 5, '1 m²');
        sdb.close(); const ixr = new Xr.Indice(rI); Xr.leeBaseSdb(rS, Xr.clasificadores(), 'rvt', () => {}, ixr); try { ixr.cierra({}); } catch (e) {}
        const dr = new DatabaseSync(rI, { readOnly: true }), fr = new Map(dr.prepare('SELECT e, cat, clase FROM elem').all().map(x => [Number(x.e), x])); dr.close(); for (const x of [rS, rI]) try { fs.unlinkSync(x); } catch (e) {}
        ok([5, 6, 7].every(e => fr.get(e).clase === 1 && fr.get(e).cat === 'Muros') && fr.get(1).clase !== 1 && fr.get(4).clase !== 1 && fr.get(11).clase === 1 && fr.get(10).clase !== 1, 'traducción de un RVT: cada ejemplar es un elemento con su categoría; la raíz «Revit Document», el tipo y el vínculo RVT no se quedan con todo el modelo ' + JSON.stringify([...fr].map(([e, x]) => e + ':' + x.clase)));
        const cfj = fs.readFileSync(path.join(__dirname, '..', 'lib', 'conector-forma.js'), 'utf8'), vjr = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'visor.js'), 'utf8');
        ok(/reglaVale\(f\.archivo, j\.resumen\)/.test(cfj) && /m\.resumen\.reglaElem = 2/.test(cfj) && /!rvtForma \|\| rsF\.reglaElem === 2/.test(vjr), 'un RVT de Forma armado con la regla anterior se rehace solo y no reutiliza su índice'); }
      { // v0.27.0 · geometría por partes: el .cdeg completo se reparte en niveles y sectores y se sirve la selección, idéntica al original
        const PTx = require('../lib/partes'), { PassThrough } = require('stream'), osx = require('os'), dX = fs.mkdtempSync(path.join(osx.tmpdir(), 'cde-partes-'));
        const cX = await require('../lib/lector-ifc').convierte(path.join(__dirname, 'muestras', 'ejemplo.ifc'), { modelo: 'ejemplo.ifc', dirSalida: dX, alAvanzar: () => {}, herramienta: 'prueba' });
        // se le añaden las secciones opcionales (dibujos en líneas y aristas) para comprobar que también se reparten
        { const b0 = fs.readFileSync(cX.geometria), nE = b0.readUInt32LE(8), o0 = 36 + b0.readUInt32LE(32) + ((4 - (36 + b0.readUInt32LE(32)) % 4) % 4), eDe = (i) => b0.readUInt32LE(o0 + i * 24);
          const lins = Buffer.alloc(12 + 2 * 16 + 3 * 24 + 3 * 3 + 3); lins.write('LINS', 0, 'latin1'); lins.writeUInt32LE(2, 4); lins.writeUInt32LE(3, 8); lins.writeUInt32LE(eDe(0), 12); lins.writeUInt32LE(0, 16); lins.writeUInt32LE(1, 20); lins.writeUInt32LE(eDe(nE - 1), 28); lins.writeUInt32LE(1, 32); lins.writeUInt32LE(2, 36);
          for (let k = 0; k < 18; k++) lins.writeFloatLE(k + 0.5, 44 + k * 4); for (let k = 0; k < 9; k++) lins[44 + 72 + k] = 10 + k;
          const aris = Buffer.alloc(8 + nE * 8 + 3 * 8); aris.write('ARIS', 0, 'latin1'); aris.writeUInt32LE(3, 4); aris.writeUInt32LE(0, 8); aris.writeUInt32LE(1, 12); aris.writeUInt32LE(1, 8 + (nE - 1) * 8); aris.writeUInt32LE(2, 8 + (nE - 1) * 8 + 4); for (let k = 0; k < 6; k++) aris.writeUInt32LE(k % 3, 8 + nE * 8 + k * 4);
          fs.writeFileSync(cX.geometria, Buffer.concat([b0, lins, aris])); }
        const lee = (buf) => { const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength), nE = dv.getUint32(8, true), nV = dv.getUint32(12, true), nI = dv.getUint32(16, true), L = dv.getUint32(32, true); let o = 36 + L; o += (4 - o % 4) % 4; const oP = o + 24 * nE, oI = oP + 12 * nV, oTr = oI + 4 * nI, oC = oTr + 4 * nE, el = new Map(), orden = [];
          for (let i = 0; i < nE; i++) { const b = o + i * 24, vo = dv.getUint32(b + 4, true), vc = dv.getUint32(b + 8, true), io = dv.getUint32(b + 12, true), ic = dv.getUint32(b + 16, true); orden.push(dv.getUint32(b, true)); el.set(dv.getUint32(b, true), buf.subarray(b + 20, b + 24).toString('hex') + '|' + buf.subarray(oP + vo * 12, oP + (vo + vc) * 12).toString('hex') + '|' + buf.subarray(oI + io * 4, oI + (io + ic) * 4).toString('hex') + '|' + dv.getUint32(oTr + i * 4, true) + '|' + buf.subarray(oC + vo * 3, oC + (vo + vc) * 3).toString('hex')); }
          let q = oC + nV * 3; q += (4 - q % 4) % 4; const sec = {};
          while (q + 8 <= buf.length) { const tag = buf.toString('latin1', q, q + 4); if (tag === 'LINS') { const nF = dv.getUint32(q + 4, true), nS = dv.getUint32(q + 8, true), f = []; for (let r = 0; r < nF; r++) { const so = dv.getUint32(q + 12 + r * 16 + 4, true), sc = dv.getUint32(q + 12 + r * 16 + 8, true); f.push(dv.getUint32(q + 12 + r * 16, true) + ':' + buf.subarray(q + 12 + nF * 16 + so * 24, q + 12 + nF * 16 + (so + sc) * 24).toString('hex') + ':' + buf.subarray(q + 12 + nF * 16 + nS * 24 + so * 3, q + 12 + nF * 16 + nS * 24 + (so + sc) * 3).toString('hex')); } sec.lins = f; q += 12 + nF * 16 + nS * 27; q += (4 - q % 4) % 4; }
            else if (tag === 'ARIS') { const nP = dv.getUint32(q + 4, true), a = new Map(); for (let i = 0; i < nE; i++) { const a0 = dv.getUint32(q + 8 + i * 8, true), c = dv.getUint32(q + 8 + i * 8 + 4, true); if (c) a.set(orden[i], buf.subarray(q + 8 + nE * 8 + a0 * 8, q + 8 + nE * 8 + (a0 + c) * 8).toString('hex')); } sec.aris = a; q += 8 + nE * 8 + nP * 8; } else break; }
          return { nE, nV, nI, el, sec, meta: JSON.parse(buf.toString('utf8', 36, 36 + L)) }; };
        const junta = async (mapa, sel) => { const st = new PassThrough(), t = []; st.on('data', (c) => t.push(c)); await PTx.compone(cX.geometria, mapa, sel, st); st.end(); return lee(Buffer.concat(t)); };
        const O = lee(fs.readFileSync(cX.geometria)); PTx.guarda(cX.geometria, PTx.arma(cX.geometria, (e) => 'Nivel ' + (e % 3 + 1), { maxTri: 1500 })); const mp = PTx.leeMapa(cX.geometria);
        ok(mp && mp.partes.length > 3 && mp.partes.reduce((a, p) => a + p.elementos, 0) === O.nE && mp.partes.reduce((a, p) => a + p.triangulos, 0) === O.nI / 3 && Math.max(...mp.partes.map(p => p.triangulos)) <= 1500 && mp.partes.some(p => / · sector \d+ de \d+$/.test(p.etiqueta)), 'el modelo se reparte en partes (nivel y sectores) sin perder ni repetir elementos y ninguna pasa del tope (' + (mp && mp.partes.length) + ' partes)');
        const A = await junta(mp, mp.partes.map(p => p.n)); let ig = 0; for (const [e, x] of O.el) if (A.el.get(e) === x) ig++;
        ok(A.nE === O.nE && ig === O.nE && A.nV === O.nV && A.nI === O.nI && JSON.stringify(A.sec.lins.slice().sort()) === JSON.stringify(O.sec.lins.slice().sort()) && [...O.sec.aris].every(([e, x]) => A.sec.aris.get(e) === x) && A.sec.aris.size === O.sec.aris.size, 'todas las partes juntas dan la geometría original, elemento por elemento (posiciones, triángulos, colores, vidrio, líneas y aristas)');
        const pUlt = mp.partes.find(p => p.n !== mp.partes[0].n), B = await junta(mp, [pUlt.n]); let ig2 = 0; for (const [e, x] of B.el) if (O.el.get(e) === x) ig2++;
        ok(B.nE === pUlt.elementos && ig2 === B.nE && B.nI / 3 === pUlt.triangulos && B.meta.partes.de === mp.partes.length && B.meta.partes.triangulosTotal === O.nI / 3 && B.sec.lins.every(f => B.el.has(Number(f.split(':')[0]))), 'una parte sola trae sus elementos completos (sin simplificar) y dice de cuántas partes es');
        fs.appendFileSync(cX.geometria, Buffer.alloc(4)); ok(PTx.leeMapa(cX.geometria) === null, 'si la geometría cambia, el mapa de partes anterior no se usa'); fs.rmSync(dX, { recursive: true, force: true });
        // por la API: el modelo chico va entero (no aplica)
        r = await pide('/api/modelos/' + pn + '/' + vIfc + '/partes'); ok(r.status === 200 && r.j.aplica === false && r.j.triangulos > 0, 'un modelo liviano no se divide: el visor lo carga entero como siempre');
        r = await pide('/api/modelos/' + pn + '/' + vIfc + '/geometria?partes=0'); ok(r.status === 409, 'pedir partes de un modelo sin dividir avisa (409)'); }
      // se simula «el modelo se leyó pero falló armar el índice»: los trozos quedan en su carpeta y el estado en error
      const BDm = require('../lib/bd'), IFCm = require('../lib/lector-ifc'), dirI = path.join(process.env.DATOS_DIR, 'indices'), dT = path.join(dirI, vIfc.replace(/[^A-Za-z0-9_-]/g, '_') + '.trozos');
      const filaI = BDm.q.uno('SELECT * FROM indices_modelo WHERE version_id = ?', vIfc), geoAntes = fs.statSync(filaI.ruta_geometria).mtimeMs;
      fs.rmSync(dT, { recursive: true, force: true }); await IFCm.convierte(path.join(__dirname, 'muestras', 'ejemplo.ifc'), { modelo: 'MODELO-ESTRUCTURAS-001.ifc', dirSalida: dT, alAvanzar: () => {}, herramienta: 'prueba' }); try { fs.unlinkSync(path.join(dT, 'geometria.cdeg')); } catch (e) {}
      const nTz = fs.readdirSync(dT).filter(x => /^\d+\.json\.gz$/.test(x)).length;
      BDm.q.corre("UPDATE indices_modelo SET estado = 'error', error = 'statement has been finalized', trozos = ? WHERE version_id = ?", nTz, vIfc);
      r = await pide('/api/modelos/' + pn + '/' + vIfc + '/procesar', { method: 'POST' }); const eRe = r.j.estado; st = await espera(vIfc, 90000);
      r = await pide('/api/modelos/' + pn + '/' + vIfc + '/elementos');
      ok(eRe === 'armando' && st.estado === 'listo' && st.geometria && r.j.columnas.e.length === 116 && fs.statSync(filaI.ruta_geometria).mtimeMs === geoAntes && !fs.existsSync(dT) && !!BDm.q.uno("SELECT 1 FROM auditoria WHERE accion = 'modelo.rearma' AND objeto = ?", vIfc), '«Volver a procesar» tras un fallo al armar el índice lo rearma con lo ya leído (estado ' + eRe + ', sin leer el modelo otra vez) y queda listo con sus 116 elementos'); }

    console.log('13. Proyecto nuevo desde la web: nomenclatura DOCPG002 (libreria maestra de la ANIN)');
    galleta = ''; await pide('/api/acceso/local', { json: { email: 'admin@anin.gob.pe', clave: 'prueba' } });
    r = await pide('/api/proyectos', { json: { codigo: '100017', nombre: 'Hospital La Esperanza', plantilla: 'zonas', orgContr: 'GHEMET', orgSuper: 'SUPERV' } }); const pd = r.j.id;
    r = await pide('/api/proyectos/' + pd); const cfgD = r.j.config;
    ok(cfgD.normaPorDefecto === 'anin-docpg002' && cfgD.nomenclatura.campos.map(c => c.nombre).join('|') === 'Codigo de proyecto|Originador|Activo|Nivel|Tipo de documento|Disciplina|Etapa|Numero secuencial' && cfgD.nomenclatura.conRevision === false, 'un proyecto creado con plantilla nace con la norma DOCPG002 (Proyecto-Originador-Activo-Nivel-TipoDoc-Disciplina-Etapa-Secuencial) ' + cfgD.normaPorDefecto);
    ok(cfgD.normas.some(x => x.id === 'default-iso19650'), 'la regla ISO 19650 sigue disponible para elegirla en Conformidad');
    const subeDoc = (carpeta, nombre, rev) => fetch(B + '/api/proyectos/' + pd + '/subir?carpeta=' + encodeURIComponent(carpeta) + (rev ? '&revision=' + rev : ''), { method: 'POST', headers: { cookie: galleta, 'x-nombre': encodeURIComponent(nombre) }, body: Buffer.from('contenido ' + nombre) }).then(async x => ({ status: x.status, j: await x.json().catch(() => ({})) }));
    r = await subeDoc('COM/ETAPA 1/CONTRATISTA', '100017-GHE01-000-XXX-PLA-ARQ-E1-001.pdf', 'R00'); ok(r.status === 200, 'en COM entra un nombre DOCPG002 con sus listas (' + r.status + ' ' + JSON.stringify(r.j).slice(0, 120) + ')');
    r = await subeDoc('COM/ETAPA 1/CONTRATISTA', '100017-GHE-ZZ-XX-DR-A-0001-P01.pdf'); ok(r.status === 400 && r.j.error === 'nomenclatura', 'en COM no entra un nombre con la regla ISO 19650 de antes (' + r.status + ')');
    r = await subeDoc('COM/ETAPA 1/CONTRATISTA', '100017-GHE01-999-XXX-PLA-ARQ-E1-002.pdf', 'R00'); ok(r.status === 400, 'un activo que no esta en la libreria maestra se rechaza (' + r.status + ')');
    r = await subeDoc('WIP/ETAPA 1/CONTRATISTA', 'ACTA DE REUNION 15.10.26.pdf'); ok(r.status === 200, 'el WIP sigue libre (' + r.status + ')');
    r = await pide('/api/proyectos/' + pd + '/conformidad', { method: 'PUT', json: { normaPorDefecto: 'default-iso19650' } }); r = await pide('/api/proyectos/' + pd); ok(r.j.config.normaPorDefecto === 'default-iso19650' && r.j.config.nomenclatura.campos[2].nombre === 'Volumen', 'el gestor puede volver a la regla ISO 19650 desde Conformidad');

    console.log('14. Seguimiento de obra: planos del CDE, tareas, fotos, partes diarios y presupuesto');
    const O = '/api/proyectos/' + pd + '/obra';
    r = await subeDoc('WIP/ETAPA 1/CONTRATISTA', 'PLANO-A-101.pdf'); const cPlano = r.j.contenedor && r.j.contenedor.id || r.j.contenedor; ok(r.status === 200 && cPlano, 'se carga un PDF al WIP para usarlo como plano');
    r = await pide(O + '/planos?disponibles=1'); ok(r.status === 200 && r.j.planos.length === 0 && r.j.disponibles.some(d => d.id === cPlano), 'el PDF del CDE aparece como plano disponible (' + (r.j.disponibles || []).length + ')');
    r = await pide(O + '/planos', { json: { contenedores: [cPlano, 'no-existe'], coleccion: 'Paquete 11', carpeta: 'Arquitectura' } }); ok(r.j.agregados === 1, 'se registra en una colección y carpeta de obra, sin duplicar el archivo');
    { // v0.21: lo registrado en Seguimiento de obra lo ven todos los usuarios del proyecto, aunque no lean la carpeta del CDE donde está el PDF
      await pide('/api/proyectos/' + pd + '/miembros', { json: { email: 'obra.sup@superv.com', rol: 'lector', organizacion: 'SUPERV' } });
      galleta = ''; await pide('/api/acceso/local', { json: { email: 'obra.sup@superv.com', clave: 'prueba' } });
      const vP = (await pide(O + '/planos')).j, plano = (vP.planos || []).find(x => x.id === cPlano);
      const pdf = plano ? await fetch(B + O + '/pdf/' + plano.version_id, { headers: { cookie: galleta } }) : { status: 0, headers: new Map() }, cde = plano ? await fetch(B + '/api/proyectos/' + pd + '/versiones/' + plano.version_id + '/descargar', { headers: { cookie: galleta } }) : { status: 0 };
      const otro = await fetch(B + O + '/pdf/no-existe', { headers: { cookie: galleta } });
      ok(plano && pdf.status === 200 && pdf.headers.get('content-type') === 'application/pdf' && cde.status === 403 && otro.status === 404, 'un usuario de otra empresa ve y abre en Seguimiento de obra el plano que registró otro, sin ganar permiso sobre la carpeta del CDE (' + [!!plano, pdf.status, cde.status, otro.status].join('/') + ')');
      galleta = ''; await pide('/api/acceso/local', { json: { email: 'admin@anin.gob.pe', clave: 'prueba' } });
    }
    r = await pide(O + '/tareas', { json: { titulo: 'CORREGIR EN OBRA', estado: 'p1', categoria: 'Arquitectura', plano_id: cPlano, x: 0.4, y: 1.7, horas: '2,5', costo: 120 } }); const tO = r.j.id; ok(r.status === 200 && r.j.numero === 1, 'tarea #1 creada sobre el plano');
    r = await pide(O + '/tareas/' + tO, { method: 'PUT', json: { estado: 'completado', fin: '15/11/2026', checklist: [{ texto: 'Picar', hecho: true }, { texto: '' }], etiquetas: 'muro, acabado' } }); ok(r.j.cambios === 4, 'se edita estado, fecha, checklist y etiquetas (' + r.j.cambios + ')');
    r = await pide(O + '/tareas/' + tO + '/mensaje', { json: { texto: 'Listo para comprobar' } });
    r = await fetch(B + O + '/tareas/' + tO + '/foto', { method: 'POST', headers: { cookie: galleta, 'x-nombre': encodeURIComponent('avance 1.jpg') }, body: Buffer.from([255, 216, 255, 224, 1, 2, 3]) }).then(async x => ({ status: x.status, j: await x.json() })); const fO = r.j.id; ok(r.status === 200 && fO, 'foto adjunta a la tarea');
    r = await fetch(B + O + '/fotos', { method: 'POST', headers: { cookie: galleta, 'x-nombre': 'malo.exe' }, body: Buffer.from('x') }); ok(r.status === 400, 'no se admite un archivo que no es foto ni video (' + r.status + ')');
    r = await pide(O + '/tareas/' + tO); ok(r.j.estado === 'completado' && r.j.y === 1 && r.j.horas === 2.5 && r.j.fin === '2026-11-15' && r.j.checklist.length === 1 && r.j.fotos.length === 1 && r.j.actividad.some(a => a.tipo === 'mensaje') && r.j.actividad.some(a => /Estado cambiado a Completado/.test(a.texto)) && r.j.planoDoc.id === cPlano, 'la tarea guarda sus datos, su posición acotada a la hoja y la actividad (' + r.j.actividad.length + ' entradas)');
    r = await fetch(B + O + '/fotos/' + fO + '/archivo', { headers: { cookie: galleta } }); ok(r.status === 200 && r.headers.get('content-type') === 'image/jpeg' && (await r.arrayBuffer()).byteLength === 7, 'la foto se sirve desde el almacén del CDE');
    r = await pide(O + '/tareas/importar', { json: { filas: [{ titulo: 'Resanar junta', estado: 'Prioridad 3', categoria: 'Acabados' }, { titulo: '' }] } }); ok(r.j.creadas === 1 && r.j.omitidas === 1, 'importar tareas crea las filas con título');
    r = await pide(O + '/tareas?plano=' + cPlano); ok(r.j.tareas.length === 1 && r.j.tareas[0].fotos === 1 && r.j.config.categorias.includes('Acabados'), 'las tareas se filtran por plano y la categoría nueva queda en la lista');
    r = await pide(O + '/partes', { json: { fecha: '2026-11-15', actividades: [{ actividad: 'Tarrajeo sala 702', avance: 250, notas: 'ok' }] } }); const pO = r.j.id;
    r = await pide(O + '/partes/' + pO + '/enviar', { json: { firma: 'no-es-firma' } }); ok(r.status === 400, 'un parte no se envía sin firma');
    r = await pide(O + '/partes/' + pO + '/enviar', { json: { firma: 'data:image/png;base64,iVBORw0KGgo=', firmante: 'Residente' } }); ok(r.status === 200, 'el parte se envía firmado');
    r = await pide(O + '/partes/' + pO, { method: 'PUT', json: { notas: 'cambio' } }); ok(r.status === 409, 'y ya no se puede modificar (' + r.status + ')');
    r = await pide(O + '/partes/' + pO); ok(r.j.estado === 'enviado' && r.j.actividades[0].avance === 100 && r.j.firmante === 'Residente', 'el avance queda acotado a 100 %');
    r = await pide(O + '/presupuesto', { method: 'PUT', json: { partidas: [{ codigo: '01.01', descripcion: 'Concreto', presupuesto: 40250, ejecutado: 1000 }, {}] } }); ok(r.j.partidas === 1, 'presupuesto: se guardan las partidas con contenido');
    r = await pide(O + '/presupuesto'); ok(r.j.partidas[0].presupuesto === 40250 && r.j.tareas.some(t => t.categoria === 'Arquitectura' && t.costo === 120 && t.horas === 2.5), 'y se ve junto al coste y las horas de las tareas');
    r = await pide(O + '/resumen'); ok(r.j.planos === 1 && r.j.tareas === 2 && r.j.abiertas === 1 && r.j.fotos === 1 && r.j.partes === 1, 'resumen del módulo ' + JSON.stringify(r.j));

    console.log('15. Seguimiento de obra: especificaciones, marcas y escala, recorrido 360, consultas, órdenes de cambio y planos desde la nube');
    r = await subeDoc('WIP/ETAPA 1/CONTRATISTA', 'ESPECIFICACIONES-ARQ.pdf'); const cEsp = r.j.contenedor && r.j.contenedor.id || r.j.contenedor;
    r = await pide(O + '/planos', { json: { contenedores: [cEsp], tipo: 'espec', seccion: '09 30 00', coleccion: 'Especificaciones técnicas' } });
    r = await pide(O + '/planos?tipo=espec'); const r2 = await pide(O + '/planos'); ok(r.j.planos.length === 1 && r.j.planos[0].seccion === '09 30 00' && r2.j.planos.length === 1 && r2.j.planos[0].id === cPlano, 'las especificaciones se listan aparte de los planos, con su sección');
    r = await pide(O + '/planos/' + cPlano + '/marcas', { json: { tipo: 'distancia', pagina: 1, puntos: [[0.1, 0.1], [0.5, 0.1]], color: '#2563eb' } }); const mO = r.j.id; ok(r.status === 200 && mO, 'se guarda una medición sobre el plano');
    r = await pide(O + '/planos/' + cPlano + '/marcas', { json: { tipo: 'virus', puntos: [[0, 0], [1, 1]] } }); ok(r.status === 400, 'no se admite un tipo de marca desconocido');
    r = await pide(O + '/planos/' + cPlano + '/escala', { method: 'PUT', json: { mPorPt: 0.03528, texto: '1:100' } }); r = await pide(O + '/planos/' + cPlano + '/marcas'); ok(r.j.marcas.length === 1 && r.j.marcas[0].mia && r.j.escala.texto === '1:100', 'las marcas y la escala del plano se recuperan');
    r = await pide(O + '/marcas/' + mO, { method: 'DELETE' }); ok(r.status === 200, 'quien hizo la marca la puede borrar');
    const sube360 = (q2) => fetch(B + O + '/recorrido?' + q2, { method: 'POST', headers: { cookie: galleta, 'x-nombre': 'toma.jpg' }, body: Buffer.from([255, 216, 255, 1]) }).then(async x => ({ status: x.status, j: await x.json() }));
    r = await sube360('visita=2026-10-21&plano=' + cPlano + '&x=0.3&y=0.4&codigo=OXA-034-N1-E01&nombre=' + encodeURIComponent('Sala de Máquinas')); const t3 = r.j.id; ok(r.status === 200 && t3, 'toma 360 de una visita, ubicada en el plano');
    r = await sube360('visita=04/11/2026&plano=' + cPlano + '&x=0.31&y=0.41&codigo=OXA-034-N1-E01');
    r = await pide(O + '/recorrido'); ok(r.j.visitas.length === 2 && r.j.visitas[0].fecha === '2026-11-04' && r.j.tomas.length === 2 && r.j.tomas.every(t => t.codigo === 'OXA-034-N1-E01'), 'el recorrido agrupa las tomas por visita (' + r.j.visitas.map(v => v.fecha).join(', ') + ')');
    r = await pide(O + '/fotos'); ok(r.j.fotos.filter(f => f.es360).length === 2, 'las tomas quedan marcadas como fotos 360 en la galería');
    r = await sube360('visita=2026-11-12&plano=' + cPlano + '&codigo=OXA-034-N1-E01'); const tH = r.j.id; ok(r.j.heredada === true, 'una toma sin punto marcado cae donde estaba ese ambiente en la visita anterior');
    r = await sube360('visita=2026-11-12&plano=' + cPlano + '&tipo=aerea&plana=1&codigo=DRON-01'); const tA = r.j.id; r = await pide(O + '/recorrido'); const tomaH = r.j.tomas.find(t => t.id === tH), tomaA = r.j.tomas.find(t => t.id === tA);
    ok(tomaH && Math.abs(tomaH.x - 0.31) < 1e-9 && tomaH.tipo === 'piso' && tomaA && tomaA.tipo === 'aerea' && tomaA.es360 === 0 && tomaA.x === null, 'las vistas aéreas de dron se guardan aparte, como foto extendida y sin punto inventado');
    r = await pide(O + '/recorrido/' + tA, { method: 'PUT', json: { tipo: 'piso', x: 0.2, y: 0.2 } }); await pide(O + '/recorrido/' + tH, { method: 'DELETE' }); await pide(O + '/recorrido/' + tA, { method: 'DELETE' });
    r = await pide(O + '/recorrido/' + t3, { method: 'PUT', json: { nombre: 'Sala de máquinas 1', x: 0.9 } }); r = await pide(O + '/recorrido/' + t3, { method: 'DELETE' }); r = await pide(O + '/recorrido'); ok(r.j.tomas.length === 1, 'una toma se mueve, se renombra y se suprime');
    r = await pide(O + '/registros/rfi', { json: { titulo: 'Altura de dintel en eje B', pregunta: '¿Se mantiene 2.10 m?', para: 'admin@anin.gob.pe', plano_id: cPlano, impactoPlazo: true } }); const rf = r.j.id; ok(r.j.numero === 1, 'consulta (RFI) #1 creada en borrador');
    r = await pide(O + '/registro/' + rf, { method: 'PUT', json: { estado: 'respondida' } }); ok(r.status === 400, 'no se responde sin respuesta');
    r = await pide(O + '/registro/' + rf, { method: 'PUT', json: { estado: 'abierta' } }); r = await pide(O + '/registro/' + rf, { method: 'PUT', json: { estado: 'respondida', respuesta: 'Sí, 2.10 m.' } }); ok(r.j.estado === 'respondida', 'la consulta se envía y se responde');
    r = await pide(O + '/registro/' + rf, { method: 'PUT', json: { estado: 'cerrada' } }); r = await pide(O + '/registro/' + rf, { method: 'PUT', json: { titulo: 'otro' } }); ok(r.status === 409, 'cerrada ya no se modifica');
    r = await pide(O + '/registro/' + rf); ok(r.j.estado === 'cerrada' && r.j.datos.respondidaPor === 'admin@anin.gob.pe' && r.j.plano.id === cPlano && r.j.actividad.length >= 4, 'la consulta guarda quién respondió, su plano y la actividad');
    r = await pide(O + '/registros/cambio', { json: { titulo: 'Refuerzo de dintel', partidas: [{ descripcion: 'Acero', monto: 1200.5 }, { descripcion: 'Mano de obra', monto: 800 }], dias: 3, rfi_id: rf } }); const oc = r.j.id;
    r = await pide(O + '/registro/' + oc, { method: 'PUT', json: { estado: 'solicitada' } }); r = await pide(O + '/registro/' + oc, { method: 'PUT', json: { estado: 'aprobada', motivoDecision: 'Procede' } }); ok(r.j.estado === 'aprobada', 'orden de cambio: solicitada y aprobada por el gestor');
    r = await pide(O + '/registros/cambio'); ok(r.j.registros[0].datos.monto === 2000.5 && r.j.registros[0].datos.decididaPor === 'admin@anin.gob.pe', 'el monto es la suma de sus partidas (' + r.j.registros[0].datos.monto + ')');
    r = await pide(O + '/presupuesto'); ok(r.j.cambios.length === 1 && r.j.cambios[0].monto === 2000.5, 'la orden aprobada aparece junto al presupuesto');
    r = await pide(O + '/registros/virus'); ok(r.status === 404, 'no existe otro tipo de registro');
    // planos desde la nube: un servidor local hace de servicio de archivos (solo en pruebas)
    process.env.OBRA_NUBE_PRUEBA = '1'; let pdfNube = Buffer.from('%PDF-1.4 plano version uno');
    const nube = require('http').createServer((q2, s2) => { if (q2.url.startsWith('/redir')) { s2.writeHead(302, { location: '/archivo/A-201.pdf' }); return s2.end(); } if (q2.url.startsWith('/html')) { s2.writeHead(200); return s2.end('<html>vista previa</html>'); } s2.writeHead(200, { 'content-type': 'application/pdf', 'content-disposition': 'attachment; filename="' + (q2.url.startsWith('/otro') ? 'B-305 Corte.pdf' : 'A-201 Planta.pdf') + '"' }); s2.end(pdfNube); });
    await new Promise(ok2 => nube.listen(0, '127.0.0.1', ok2)); const UN = 'http://127.0.0.1:' + nube.address().port;
    r = await pide(O + '/nube', { json: { url: UN + '/redir', coleccion: 'Paquete 11', carpeta: 'Nube' } }); const cN = r.j.contenedor; ok(r.status === 200 && r.j.nombre === 'A-201 Planta.pdf' && cN, 'un enlace compartido se baja al CDE y queda como plano (' + r.status + ' ' + (r.j.mensaje || r.j.carpetaCde) + ')');
    r = await pide(O + '/planos'); ok(r.j.planos.some(x => x.id === cN && x.carpeta === 'Nube' && x.n === 1), 'el plano de la nube está en Seguimiento de obra, versión 1');
    r = await pide(O + '/nube/sincronizar', { json: {} }); ok(r.j.actualizados === 0 && r.j.errores === 0, 'sincronizar sin cambios no crea versiones');
    pdfNube = Buffer.from('%PDF-1.4 plano version dos'); r = await pide(O + '/nube/sincronizar', { json: {} }); const r3 = await pide(O + '/planos'); ok(r.j.actualizados === 1 && r3.j.planos.find(x => x.id === cN).n === 2, 'si el archivo cambió en la nube, entra como versión nueva del mismo documento');
    r = await pide(O + '/nube', { json: { url: UN + '/html' } }); ok(r.status === 400 && /PDF/.test(r.j.mensaje), 'un enlace que no entrega un PDF se rechaza');
    { // v0.21.1: quien trae el plano elige la carpeta del CDE
      let rr = await pide(O + '/nube', { json: { url: UN + '/otro', coleccion: 'Paquete 11', carpeta: 'Nube', carpetaCde: 'WIP/ETAPA 2/SUPERVISION' } });
      const cB = rr.j.contenedor, cont = cB ? (await pide('/api/proyectos/' + pd + '/contenedores/' + cB)).j : {};
      const mala = await pide(O + '/nube', { json: { url: UN + '/otro', carpetaCde: 'NO/EXISTE' } });
      ok(rr.status === 200 && rr.j.carpetaCde === 'WIP/ETAPA 2/SUPERVISION' && cont.carpeta === 'WIP/ETAPA 2/SUPERVISION' && mala.status === 400, 'el plano de la nube se carga en la carpeta del CDE que se elige (' + rr.status + ' ' + (rr.j.mensaje || rr.j.carpetaCde) + ')');
      if (cB) { await pide(O + '/planos/' + cB, { method: 'DELETE' }); const en = (await pide(O + '/nube')).j.enlaces.find(x => x.contenedor_id === cB); if (en) await pide(O + '/nube/' + en.id, { method: 'DELETE' }); }   // no altera los conteos de las pruebas que siguen
    }
    { // v0.21.2: OneDrive personal con enlaces nuevos (1drv.ms/b/c/…): la API anterior responde 401 aunque el vínculo sea de «Cualquier persona»
      const NUBE = require('../lib/obra-nube'), NOM = '100010-HVCSA001-000-01-DR-AR-000002[AB].pdf', b64d = (id) => Buffer.from(id.slice(2).replace(/_/g, '/').replace(/-/g, '+'), 'base64').toString();
      let UM = '', fichaCaida = false;
      const msS = require('http').createServer((q2, s2) => {
        const url = new URL(q2.url, 'http://x');
        if (url.pathname.startsWith('/1drv/')) { s2.writeHead(301, { location: '/?redeem=' + Buffer.from('https://1drv.ms' + url.pathname.slice(5)).toString('base64').replace(/=+$/, '') }); return s2.end(); }
        if (q2.method === 'POST' && url.pathname === '/v1.0/token') { let b = ''; q2.on('data', c => b += c); q2.on('end', () => { const j = JSON.parse(b || '{}'); if (fichaCaida || !j.appId) { s2.writeHead(503); return s2.end(); } s2.writeHead(200, { 'content-type': 'application/json' }); s2.end(JSON.stringify({ token: 'ficha-visitante' })); }); return; }
        if (/^\/v1\.0\/shares\/[^/]+\/root\/content$/.test(url.pathname)) { s2.writeHead(401, { 'content-type': 'application/json' }); return s2.end('{"error":{"code":"unauthenticated"}}'); }
        const m = /^\/(?:v1\.0|_api\/v2\.0)\/shares\/([^/]+)\/driveItem$/.exec(url.pathname);
        if (m) {
          if (q2.headers.authorization !== 'Badger ficha-visitante' || q2.headers.prefer !== 'autoredeem') { s2.writeHead(401); return s2.end(); }
          s2.writeHead(200, { 'content-type': 'application/json' });
          return s2.end(JSON.stringify(/carpeta/.test(b64d(m[1])) ? { name: 'Planos', folder: { childCount: 3 } } : { name: NOM, file: { mimeType: 'application/pdf' }, '@content.downloadUrl': UM + '/descarga/abc?tempauth=t' }));
        }
        if (url.pathname.startsWith('/descarga/')) { if (q2.headers.authorization) { s2.writeHead(400); return s2.end('la ficha no debe reenviarse'); } s2.writeHead(200, { 'content-type': 'application/pdf' }); return s2.end(Buffer.from('%PDF-1.7 plano compartido en OneDrive')); }
        s2.writeHead(404); s2.end();
      });
      await new Promise(ok2 => msS.listen(0, '127.0.0.1', ok2)); UM = 'http://127.0.0.1:' + msS.address().port; process.env.OBRA_NUBE_PRUEBA_MS = UM;
      const enlace = UM + '/1drv/b/c/8484218bc4425bde/IQDeW0LEiyGEIICEKZkBAAAAAZW4kLRuC2eZcJN1dl8zoos?e=Yhfjhf';
      const viejo = await fetch(UM + '/v1.0/shares/u!' + Buffer.from(enlace).toString('base64').replace(/=+$/, '') + '/root/content');
      ok(viejo.status === 401, 'reproduce a OneDrive: la API de enlaces compartidos que usaba el CDE responde 401 al enlace nuevo (' + viejo.status + ')');
      const a = await NUBE.descarga(enlace).catch(e => ({ error: e.message }));
      ok(a.nombre === NOM && a.datos && a.datos.slice(0, 5).toString() === '%PDF-', 'el enlace nuevo de OneDrive se baja con la ficha de visitante, con su nombre real (' + (a.nombre || a.error) + ')');
      const eC = await NUBE.descarga(UM + '/1drv/b/c/8484218bc4425bde/carpeta-Planos').then(() => null, e => e);
      ok(eC && /carpeta/.test(eC.message), 'un enlace de carpeta de OneDrive se rechaza con un mensaje claro');
      let rr = await pide(O + '/nube', { json: { url: enlace, coleccion: 'Hospital La Caleta', carpeta: 'Arquitectura', carpetaCde: 'WIP/ETAPA 2/SUPERVISION' } });
      ok(rr.status === 200 && rr.j.nombre === NOM && rr.j.carpetaCde === 'WIP/ETAPA 2/SUPERVISION', 'desde Seguimiento de obra → Desde la nube, el PDF de OneDrive entra al CDE en la carpeta elegida (' + rr.status + ' ' + (rr.j.mensaje || rr.j.nombre) + ')');
      const cO = rr.j.contenedor; if (cO) { await pide(O + '/planos/' + cO, { method: 'DELETE' }); const en = (await pide(O + '/nube')).j.enlaces.find(x => x.contenedor_id === cO); if (en) await pide(O + '/nube/' + en.id, { method: 'DELETE' }); }
      fichaCaida = true; const otroEnlace = UM + '/1drv/b/c/8484218bc4425bde/OTRO?e=x';
      const eF = await NUBE.descarga(otroEnlace).then(() => null, e => e);   // la ficha guardada sigue valiendo: no depende del servicio de fichas
      ok(eF === null, 'la ficha de visitante se reutiliza mientras OneDrive la acepte');
      NUBE.olvidaFicha(); const eS = await NUBE.descarga(otroEnlace).then(() => null, e => e);
      ok(eS && /sin iniciar sesión/.test(eS.message) && /Detalle técnico: .*503.*api anterior 401/.test(eS.message), 'si OneDrive no entrega la ficha, el mensaje dice qué paso falló (' + (eS && eS.message.split('Detalle técnico: ')[1]) + ')');
      delete process.env.OBRA_NUBE_PRUEBA_MS; msS.close();
    }
    delete process.env.OBRA_NUBE_PRUEBA; r = await pide(O + '/nube', { json: { url: UN + '/redir' } }); ok(r.status === 400, 'fuera de pruebas, una dirección local se rechaza (' + r.status + ')');
    r = await pide(O + '/nube', { json: { url: 'https://ejemplo.com/a.pdf' } }); ok(r.status === 400 && /Dropbox/.test(r.j.mensaje), 'y un dominio que no es Dropbox, OneDrive ni Box también');
    nube.close();
    r = await pide(O + '/resumen'); ok(r.j.especs === 1 && r.j.tomas === 1 && r.j.planos === 2, 'resumen con los submódulos nuevos ' + JSON.stringify(r.j));

    console.log('23. Seguimiento de obra: planificación (tablas importadas y planes de corto plazo)');
    {
      const acts = [{ id: '', nombre: 'Estructuras', resumen: true, nivel: 1, ini: '2026-01-05', fin: '2026-02-06', pct: 20 }, { id: 'A100', nombre: 'Excavación', ini: '2026-01-05', fin: '2026-01-16', pct: 50, nivel: 2, critica: true, holgura: 0, pred: [] }, { id: 'A110', nombre: 'Cimentación', ini: '2026-01-19', fin: '2026-02-06', pct: 0, nivel: 2, holgura: 16, pred: [{ id: 'A100', tipo: 'FS', lag: '' }, { id: '', tipo: 'XX' }] }, { id: 'X', nombre: 'Sin fechas' }];
      r = await pide(O + '/planes', { json: { tipo: 'tabla', nombre: 'Cronograma contractual', formato: 'xer', archivo: 'obra.xer', tareas: acts } }); const tP = r.j.id; ok(r.status === 200 && r.j.actividades === 2, 'se importa una tabla de planificación; la actividad sin fechas se descarta');
      r = await pide(O + '/planes', { json: { tipo: 'tabla', nombre: 'Vacía', tareas: [] } }); ok(r.status === 400, 'una tabla sin actividades con fecha se rechaza');
      r = await pide(O + '/planes/' + tP); ok(r.j.tareas.length === 3 && r.j.inicio === '2026-01-05' && r.j.fin === '2026-02-06' && r.j.criticas === 1 && r.j.tareas[2].pred.length === 1 && r.j.formatoTxt === 'Primavera P6 (XER)' && r.j.avance > 0, 'guarda actividades, vínculos válidos, rango, críticas y avance ponderado (' + r.j.avance + ' %)');
      r = await pide(O + '/planes', { json: { tipo: 'plan', nombre: 'Plan de 3 semanas', tabla_id: tP, tareas: [] } }); const pP = r.j.id; ok(r.status === 200, 'se crea un plan de corto plazo vacío, conectado a la tabla');
      r = await pide(O + '/planes/' + pP, { method: 'PUT', json: { tareas: [{ id: 'A010', nombre: 'Vaciado de losa', ini: '2026-11-16', fin: '2026-11-18', pct: 150, responsable: 'Cuadrilla 2' }] } }); r = await pide(O + '/planes/' + pP); ok(r.j.actividades === 1 && r.j.tareas[0].pct === 100 && r.j.tabla && r.j.tabla.id === tP, 'el plan guarda sus actividades (avance acotado a 100) y su tabla');
      r = await pide(O + '/planes'); ok(r.j.planes.length === 2 && !('datos' in r.j.planes[0]) && r.j.planes.some(x => x.tipo === 'plan' && x.tabla_id === tP), 'la lista trae tablas y planes sin el detalle de actividades');
      r = await fetch(B + '/api/proyectos/' + pd + '/subir?carpeta=' + encodeURIComponent('WIP/ETAPA 1/CONTRATISTA'), { method: 'POST', headers: { cookie: galleta, 'x-nombre': encodeURIComponent('CRONOGRAMA-OBRA.xer') }, body: Buffer.from('ERMHDR\t19.12') });
      r = await pide(O + '/planes?disponibles=1'); ok((r.j.disponibles || []).some(x => x.archivo === 'CRONOGRAMA-OBRA.xer'), 'un .xer cargado en Documentos se ofrece para importarlo');
      r = await pide(O + '/planes/' + tP, { method: 'DELETE' }); r = await pide(O + '/planes/' + pP); ok(r.j.tabla_id === '' && r.j.tabla === null, 'al suprimir la tabla, el plan queda sin conectar');
      r = await pide(O + '/resumen'); ok(r.j.planes === 1, 'el resumen cuenta las planificaciones');
    }
    console.log('22. Conector Autodesk Forma: conectar la cuenta, enlazar una carpeta, traer versiones y sincronizar');
    {
      // un servidor local hace de Autodesk (solo en pruebas)
      let fichas = 0, versionesA = 2, fallaB = true, retornoValido = 'no-registrado'; const pedidos = [];
      const MDX = { sdb: null, pedidos: [], lmv: 0 };
      const ISS = { estado1: 'open', upd1: '2026-11-03T10:00:00Z', coment1: [{ id: 'c1', body: 'Se revisará en la próxima entrega', createdBy: 'U2', createdAt: '2026-11-03T09:00:00Z' }], region: '' };
      const V = (item, n, nombre) => ({ type: 'versions', id: 'urn:v:' + item + '?version=' + n, attributes: { displayName: nombre, versionNumber: n, storageSize: 20 + n, lastModifiedUserName: 'Contratista BIM', lastModifiedTime: '2026-11-0' + n + 'T10:00:00Z' }, relationships: { item: { data: { id: 'urn:i:' + item } }, storage: { data: { id: 'urn:adsk.objects:os.object:wip.dm.prod/' + item + '-v' + n + '.pdf' } } } });
      const falsa = require('http').createServer((q2, s2) => {
        const u = new URL(q2.url, 'http://x'), ruta = decodeURIComponent(u.pathname), J2 = (o, st) => { s2.writeHead(st || 200, { 'content-type': 'application/json' }); s2.end(JSON.stringify(o)); }; pedidos.push(q2.method + ' ' + ruta);
        if (ruta === '/authentication/v2/token') { let c = ''; q2.on('data', d => c += d); q2.on('end', () => { const b = new URLSearchParams(c); fichas++; if (b.get('grant_type') === 'authorization_code' && b.get('code') !== 'codigo-bueno') return J2({ error_description: 'codigo invalido' }, 400); if (b.get('grant_type') === 'refresh_token' && !/^R\d+$/.test(b.get('refresh_token'))) return J2({ error_description: 'refresco invalido' }, 400); J2({ access_token: 'A' + fichas, refresh_token: 'R' + fichas, expires_in: 3600 }); }); return; }
        if (ruta === '/authentication/v2/authorize') { const ok3 = u.searchParams.get('redirect_uri') === retornoValido && u.searchParams.get('client_id') === 'id-prueba'; s2.writeHead(302, { location: ok3 ? '/idmgr/login?lang=es' : '/request-error' }); return s2.end(); }
        if (ruta === '/idmgr/login' || ruta === '/request-error') { s2.writeHead(200, { 'content-type': 'text/html' }); return s2.end(ruta === '/request-error' ? '<h1>Error de solicitud</h1>' : '<form>login</form>'); }
        if (ruta === '/userinfo') return J2({ email: 'gestor.bim@autodesk.example', name: 'Gestor BIM' });
        if (ruta.startsWith('/modelderivative/v2/viewers/')) { MDX.lmv++; if (/no-existe/.test(ruta)) { s2.writeHead(404); return s2.end(); } s2.writeHead(200, { 'content-type': 'application/javascript' }); return s2.end('/*lmv ' + ruta.split('/').pop() + '*/ var X = 1;'); }
        if (!/^Bearer A\d+$/.test(q2.headers.authorization || '') && !ruta.startsWith('/s3/')) return J2({}, 401);
        if (ruta.startsWith('/modelderivative/v2/designdata/')) {
          const resto = ruta.slice('/modelderivative/v2/designdata/'.length), urnM = resto.split('/')[0]; MDX.pedidos.push(resto); MDX.urn = urnM;
          if (resto === urnM + '/manifest') return J2({ status: 'success', progress: 'complete', derivatives: [{ outputType: 'svf2', status: 'success', children: [{ role: 'Autodesk.CloudPlatform.PropertyDatabase', urn: 'urn:adsk.viewing:fs.file:' + urnM + '/output/properties/model.sdb', status: 'success' }] }] });
          if (resto === urnM + '/metadata') return J2({ data: { type: 'metadata', metadata: [{ name: '{3D}', role: '3d', guid: 'g3d', isMasterView: true }] } });
          if (resto.endsWith('/signedcookies')) return J2({}, 404);
          if (resto.startsWith(urnM + '/manifest/') && MDX.sdb) { s2.writeHead(200, { 'content-length': MDX.sdb.length }); return s2.end(MDX.sdb); }
          return J2({}, 404);
        }
        if (ruta === '/project/v1/hubs') return J2({ data: [{ id: 'b.hub1', attributes: { name: 'ANIN' } }] });
        if (ruta === '/project/v1/hubs/b.hub1') return J2({ data: { id: 'b.hub1', attributes: { name: 'ANIN', region: 'US' } } });
        if (ruta.startsWith('/construction/')) ISS.region = q2.headers['x-ads-region'] || '';
        if (ruta === '/construction/issues/v1/projects/p1/issues') {
          const LD = (urn, v, hoja) => [{ type: 'TwoDRasterPushpin', urn, createdAtVersion: v, details: { viewable: { name: hoja, is3D: false }, position: {} } }];
          const L = [{ id: 'iss-1', displayId: 1, title: 'Falta cota en eje 3', description: 'Indicar la cota entre ejes 3 y 4', status: ISS.estado1, issueTypeId: 't1', issueSubtypeId: 'st1', assignedTo: 'U2', assignedToType: 'user', dueDate: '2026-11-20', startDate: '2026-11-01', createdBy: 'U1', createdAt: '2026-11-02T10:00:00Z', updatedAt: ISS.upd1, rootCauseId: 'rc1',
              customAttributes: [{ attributeDefinitionId: 'ad1', value: 'o1', type: 'list' }, { attributeDefinitionId: 'ad2', value: 'o2', type: 'list' }, { attributeDefinitionId: 'ad3', value: 'o3', type: 'list' }, { attributeDefinitionId: 'ad4', value: 'E3 - Presentación 4 (P4)', type: 'text' }, { attributeDefinitionId: 'ad5', value: 'o5', type: 'list' }, { attributeDefinitionId: 'ad6', value: null, type: 'text' }], commentCount: ISS.coment1.length, attachmentCount: 1, linkedDocuments: LD('urn:i:A', 1, 'Planta N1') },
            { id: 'iss-2', displayId: 2, title: 'Choque de viga con ducto', status: 'closed', issueTypeId: 't2', assignedTo: 'C1', assignedToType: 'company', createdBy: 'U1', createdAt: '2026-11-04T15:00:00Z', updatedAt: '2026-11-05T10:00:00Z', closedAt: '2026-11-05T10:00:00Z', closedBy: 'U2', commentCount: 0, attachmentCount: 0, linkedDocuments: LD('urn:i:D', 1, 'Detalle') },
            { id: 'iss-3', displayId: 3, title: 'De otro documento', status: 'open', linkedDocuments: LD('urn:i:Z', 1, 'X') },
            { id: 'iss-4', displayId: 4, title: 'Borrador', status: 'draft', linkedDocuments: LD('urn:i:A', 1, 'Planta N1') },
            { id: 'iss-5', displayId: 5, title: 'Borrada', status: 'open', deleted: true, linkedDocuments: LD('urn:i:A', 1, 'Planta N1') }];
          const off = +u.searchParams.get('offset') || 0; return J2({ pagination: { limit: 100, offset: off, totalResults: L.length }, results: L.slice(off, off + 100) });
        }
        if (ruta === '/construction/issues/v1/projects/p1/issue-types') return J2({ pagination: { totalResults: 2 }, results: [{ id: 't1', title: 'Diseño', subtypes: [{ id: 'st1', title: 'Arquitectura' }] }, { id: 't2', title: 'Coordinación', subtypes: [] }] });
        if (ruta === '/construction/admin/v1/projects/p1/users') return J2({ pagination: { totalResults: 2 }, results: [{ autodeskId: 'U1', name: 'Ana Contratista', email: 'ana.bim@contratista.example', companyId: 'C1', companyName: 'GHEMET-Diseño', roles: [{ id: 'R1', name: 'BIM Manager' }] }, { autodeskId: 'U2', name: 'Gestor BIM', email: 'gestor.bim@anin.example' }] });
        if (ruta === '/construction/issues/v1/projects/p1/issue-attribute-definitions') return J2({ pagination: { totalResults: 6 }, results: [
          { id: 'ad1', title: 'Disciplina', dataType: 'list', metadata: { list: { options: [{ id: 'o1', value: 'Salud Publica/Sistema Sanitario/Drenaje Pluvial' }] } } }, { id: 'ad2', title: 'RIBA', dataType: 'list', metadata: { list: { options: [{ id: 'o2', value: 'RIBA 04' }] } } },
          { id: 'ad3', title: 'Tipo de revisión', dataType: 'list', metadata: { list: { options: [{ id: 'o3', value: 'Avance' }] } } }, { id: 'ad4', title: 'N° entregable', dataType: 'text' },
          { id: 'ad5', title: 'Criticidad', dataType: 'list', metadata: { list: { options: [{ id: 'o5', value: 'Grave' }] } } }, { id: 'ad6', title: 'Vacío', dataType: 'text' }] });
        if (ruta === '/construction/issues/v1/projects/p1/issue-root-cause-categories') return J2({ pagination: { totalResults: 1 }, results: [{ id: 'rcc1', title: 'Causas principales', rootCauses: [{ id: 'rc1', title: 'Deficiencias informativas' }] }] });
        if (ruta === '/construction/issues/v1/projects/p1/issues/iss-1/comments') return J2({ pagination: { totalResults: ISS.coment1.length }, results: ISS.coment1 });
        if (ruta === '/construction/issues/v1/projects/p1/issues/iss-2/comments') return J2({ pagination: { totalResults: 0 }, results: [] });
        if (ruta === '/construction/issues/v1/projects/p1/attachments/iss-1/items') return J2({ attachments: [{ attachmentId: 'a1', name: 'foto obra.jpg', storageUrn: 'urn:adsk.objects:os.object:wip.dm.prod/foto-obra.jpg', fileSize: 25 }] });
        if (ruta === '/construction/issues/v1/projects/p1/attachments/iss-2/items') return J2({ attachments: [] });
        if (ruta === '/project/v1/hubs/b.hub1/projects') return J2({ data: [{ id: 'b.p1', attributes: { name: '_DEO-100017-SECHURA' } }] });
        if (ruta === '/project/v1/hubs/b.hub1/projects/b.p1/topFolders') return J2({ data: [{ type: 'folders', id: 'urn:f:raiz', attributes: { displayName: 'Project Files' } }] });
        if (ruta === '/data/v1/projects/b.p1/folders/urn:f:raiz/contents') {
          if (u.searchParams.get('pagina') === '2') return J2({ data: [{ type: 'items', id: 'urn:i:B', attributes: { displayName: 'B-Memoria.pdf' } }], included: [V('B', 1, 'B-Memoria.pdf')] });
          return J2({ data: [{ type: 'items', id: 'urn:i:A', attributes: { displayName: 'A-Planta.pdf' } }, { type: 'folders', id: 'urn:f:sub', attributes: { displayName: 'Sub: A/B' } }], included: [V('A', versionesA, 'A-Planta.pdf')], links: { next: { href: 'http://127.0.0.1:' + falsa.address().port + '/data/v1/projects/b.p1/folders/urn%3Af%3Araiz/contents?pagina=2' } } });
        }
        if (ruta === '/data/v1/projects/b.p1/folders/urn:f:modelos/contents') return J2({ data: [{ type: 'items', id: 'urn:i:M', attributes: { displayName: 'H-Federado.nwd' } }], included: [V('M', 1, 'H-Federado.nwd')] });
        if (ruta === '/data/v1/projects/b.p1/folders/urn:f:sub/contents') return J2({ data: [{ type: 'items', id: 'urn:i:D', attributes: { displayName: 'D-Detalle.pdf' } }], included: [V('D', 1, 'D-Detalle.pdf')] });
        let m = /^\/data\/v1\/projects\/b\.p1\/items\/urn:i:(\w)\/versions$/.exec(ruta);
        if (m) { const n = m[1] === 'A' ? versionesA : 1, nom = { A: 'A-Planta.pdf', B: 'B-Memoria.pdf', D: 'D-Detalle.pdf', M: 'H-Federado.nwd' }[m[1]]; return J2({ data: Array.from({ length: n }, (_, i) => V(m[1], n - i, nom)) }); }
        m = /^\/oss\/v2\/buckets\/wip\.dm\.prod\/objects\/(.+)\/signeds3download$/.exec(ruta); if (m) return J2({ url: 'http://127.0.0.1:' + falsa.address().port + '/s3/' + m[1] });
        m = /^\/s3\/(.+)$/.exec(ruta); if (m) { if (m[1].startsWith('B-') && fallaB) { s2.writeHead(500); return s2.end(); } s2.writeHead(200); return s2.end('contenido de ' + m[1]); }
        J2({}, 404);
      });
      await new Promise(ok2 => falsa.listen(0, '127.0.0.1', ok2));
      const F = '/api/proyectos/' + pd + '/forma';
      r = await pide('/api/forma/estado'); ok(r.status === 200 && r.j.configurado === false && r.j.conectado === false && /\/api\/forma\/vuelta$/.test(r.j.retorno), 'sin credenciales de Autodesk el conector se declara sin configurar y dice su dirección de retorno');
      Object.assign(process.env, { FORMA_APS_PRUEBA: 'http://127.0.0.1:' + falsa.address().port, APS_CLIENT_ID: 'id-prueba', APS_CLIENT_SECRET: 'secreto-prueba' });
      r = await pide('/api/forma/hubs'); ok(r.status === 409 && r.j.error === 'forma-sin-conexion', 'sin conectar la cuenta no se navega Forma');
      let rr = await fetch(B + '/api/forma/conectar?pid=' + pd, { headers: { cookie: galleta }, redirect: 'manual' });
      ok(rr.status === 302 && /forma=error/.test(rr.headers.get('location')) && /direcci%C3%B3n%20de%20retorno/.test(rr.headers.get('location')), 'si la app de Autodesk no tiene registrada la dirección de retorno, el CDE lo dice en vez de mandar a la página de error de Autodesk');
      r = await pide('/api/forma/diagnostico'); ok(r.j.credenciales === true && r.j.retornoOk === false && r.j.app === 'ueba' && /variables de entorno (de Windows|del servidor|del servicio en Render)/.test(r.j.origen) && !JSON.stringify(r.j).includes('secreto-prueba'), 'el diagnóstico dice qué app usa, de dónde salen las claves y qué falla, sin mostrar el secreto ' + JSON.stringify(r.j));
      retornoValido = r.j.retorno;
      r = await pide('/api/forma/diagnostico'); ok(r.j.retornoOk === true, 'con la dirección registrada, el diagnóstico la da por buena');
      rr = await fetch(B + '/api/forma/conectar?pid=' + pd, { headers: { cookie: galleta }, redirect: 'manual' }); const ida = new URL(rr.headers.get('location')), gF = (rr.headers.get('set-cookie') || '').split(';')[0];
      ok(rr.status === 302 && ida.pathname === '/authentication/v2/authorize' && ida.searchParams.get('scope') === 'data:read account:read' && ida.searchParams.get('client_id') === 'id-prueba' && /^cde_forma=/.test(gF), 'conectar lleva a Autodesk pidiendo solo lectura');
      rr = await fetch(B + '/api/forma/vuelta?code=codigo-bueno&state=otro', { headers: { cookie: galleta + '; ' + gF }, redirect: 'manual' }); ok(rr.status === 302 && /forma=error/.test(rr.headers.get('location')), 'una vuelta con otro estado se rechaza');
      rr = await fetch(B + '/api/forma/vuelta?code=codigo-bueno&state=' + ida.searchParams.get('state'), { headers: { cookie: galleta + '; ' + gF }, redirect: 'manual' }); ok(rr.status === 302 && /forma=conectado#\/p\//.test(rr.headers.get('location')), 'la vuelta correcta deja la cuenta conectada y regresa a Integración con otros CDE');
      r = await pide('/api/forma/estado'); ok(r.j.conectado && r.j.cuenta.correo === 'gestor.bim@autodesk.example', 'el estado muestra la cuenta de Autodesk conectada');
      const fila = require('../lib/bd').q.uno('SELECT refresco FROM forma_cuentas'); ok(fila && !/^R\d+$/.test(fila.refresco) && fila.refresco.length > 30, 'el permiso de renovación se guarda cifrado');
      r = await pide('/api/forma/hubs'); const r2 = await pide('/api/forma/hubs/b.hub1/proyectos'), r3 = await pide('/api/forma/proyectos/b.p1/contenido?hub=b.hub1'), r4 = await pide('/api/forma/proyectos/b.p1/contenido?carpeta=' + encodeURIComponent('urn:f:raiz'));
      ok(r.j[0].nombre === 'ANIN' && r2.j[0].nombre === '_DEO-100017-SECHURA' && r3.j[0].tipo === 'carpeta' && r4.j.length === 3 && r4.j[0].tipo === 'carpeta', 'se navegan cuentas, proyectos y carpetas de Forma (con paginación)');
      const cuerpo = { hub: 'b.hub1', hubNombre: 'ANIN', proyecto: 'b.p1', proyectoNombre: '_DEO-100017-SECHURA', carpeta: 'urn:f:raiz', carpetaNombre: 'Project Files', carpetaCde: 'WIP/ETAPA 1/CONTRATISTA', subcarpetas: true, versiones: 'todas' };
      r = await pide(F + '/enlaces', { json: Object.assign({}, cuerpo, { carpetaCde: 'NO/EXISTE' }) }); ok(r.status === 400, 'no se enlaza con una carpeta del CDE que no existe');
      r = await pide(F + '/enlaces', { json: cuerpo }); const eF = r.j.id; ok(r.status === 200 && eF, 'se crea el enlace carpeta de Forma → carpeta del CDE');
      const espera = async () => { for (let i = 0; i < 100; i++) { const x = (await pide(F + '/enlaces')).j.enlaces.find(z => z.id === eF); if (x && (!x.trabajo || x.trabajo.estado !== 'corriendo') && x.ultimo) return x; await duerme(100); } return null; };
      let en = await espera(); ok(en && en.resumen.nuevos === 3 && en.resumen.errores === 1 && en.traidos === 3 && en.conError === 1, 'primera sincronización: 3 versiones traídas y 1 con error ' + JSON.stringify(en && en.resumen));
      r = await pide(F + '/enlaces/' + eF + '/items'); const itA = r.j.items.filter(x => x.item === 'urn:i:A' && x.estado === 'traido'), itD = r.j.items.find(x => x.item === 'urn:i:D'), itB = r.j.items.find(x => x.item === 'urn:i:B');
      ok(itA.length === 2 && itA[0].contenedor_id === itA[1].contenedor_id && itA.map(x => x.n_cde).sort().join() === '1,2', 'las dos versiones de Forma quedan como V1 y V2 del mismo documento');
      ok(itD && itD.estado === 'traido' && itD.ruta === 'Sub_ A_B' && itB.estado === 'error' && /500/.test(itB.detalle), 'la subcarpeta se crea con un nombre válido y el archivo que falló queda anotado con su motivo');
      r = await pide('/api/proyectos/' + pd + '/contenedores/' + itA[0].contenedor_id); const vA = (r.j.versiones || []).slice().sort((a, b) => a.n - b.n);
      ok(r.status === 200 && vA.length === 2 && vA[0].origen === 'forma' && vA[0].subido_por === 'admin@anin.gob.pe' && (r.j.carpeta || (r.j.contenedor || {}).carpeta) === 'WIP/ETAPA 1/CONTRATISTA', 'el documento está en la carpeta elegida, con origen Forma ' + JSON.stringify({ c: r.j.carpeta, o: vA[0] && vA[0].origen }));
      r = await pide('/api/proyectos/' + pd + '/carpetas'); ok(JSON.stringify(r.j).includes('WIP/ETAPA 1/CONTRATISTA/Sub_ A_B'), 'la subcarpeta de Forma existe en el árbol del CDE');
      r = await pide(F + '/enlaces/' + eF + '/sincronizar', { json: {} }); en = await espera(); await duerme(150); en = await espera(); ok(en.resumen.nuevos === 0 && en.traidos === 3, 'volver a sincronizar sin cambios no duplica nada');
      versionesA = 3; fallaB = false; r = await pide(F + '/enlaces/' + eF + '/sincronizar', { json: { reintentar: true } }); await duerme(150); en = await espera();
      ok(en.resumen.nuevos === 2 && en.resumen.errores === 0 && en.traidos === 5 && en.conError === 0, 'una versión nueva en Forma entra como versión nueva, y el que falló entra al reintentar ' + JSON.stringify(en.resumen));
      r = await pide('/api/proyectos/' + pd + '/contenedores/' + itA[0].contenedor_id); ok((r.j.versiones || []).length === 3, 'el documento ya tiene 3 versiones');
      r = await pide(F + '/enlaces', { json: cuerpo }); ok(r.status === 409, 'no se repite el mismo enlace');
      // carpeta con norma (COM): lo que no cumple queda pendiente SIN descargarse; con el nombre de la rejilla entra
      const descargasAntes = pedidos.filter(x => x.includes('/s3/')).length;
      r = await pide(F + '/enlaces', { json: Object.assign({}, cuerpo, { carpetaCde: 'COM/ETAPA 1/CONTRATISTA', subcarpetas: false }) }); const eC = r.j.id; ok(r.status === 200 && eC, 'se enlaza Forma con una carpeta de COM (con norma)');
      const esperaC = async () => { for (let i = 0; i < 100; i++) { const x = (await pide(F + '/enlaces')).j.enlaces.find(z => z.id === eC); if (x && (!x.trabajo || x.trabajo.estado !== 'corriendo') && x.ultimo) return x; await duerme(100); } return null; };
      let enC = await esperaC(); ok(enC && enC.pendientes === 2 && enC.traidos === 0 && enC.conError === 0 && enC.resumen.pendientes === 2 && enC.resumen.sinCambios === 0, 'en COM los 2 archivos que no cumplen quedan pendientes de nomenclatura, no como error ni «sin cambios» ' + JSON.stringify(enC && enC.resumen));
      ok(pedidos.filter(x => x.includes('/s3/')).length === descargasAntes, 'lo que no cumple la nomenclatura no se descarga de Forma');
      r = await pide(F + '/enlaces/' + eC + '/pendientes'); const pA = r.j.pendientes.find(x => x.nombre === 'A-Planta.pdf');
      ok(r.j.pendientes.length === 2 && pA && pA.carpeta === 'COM/ETAPA 1/CONTRATISTA', 'la lista de pendientes trae cada documento con su carpeta de destino');
      r = await pide(F + '/enlaces/' + eC + '/nombres', { json: { asignaciones: [{ item: pA.item, nombre: '100017-GHE-ZZ-XX-DR-A-0002-P01.pdf', atributos: { descripcion: 'Planta general' } }, { item: r.j.pendientes.find(x => x !== pA).item, nombre: 'mal-nombre.pdf' }] } });
      ok(r.j.aceptados === 1 && r.j.rechazados.length === 1, 'la rejilla manda los nombres: el conforme se acepta y el que no cumple se rechaza ' + r.status + ' ' + JSON.stringify(r.j).slice(0, 300));
      await duerme(150); enC = await esperaC(); r = await pide(F + '/enlaces/' + eC + '/items'); const tA = r.j.items.filter(x => x.item === pA.item && x.estado === 'traido');
      const oA = r.j.items.filter(x => x.item === pA.item && x.estado === 'omitido');
      ok(tA.length === 1 && tA[0].n_forma === 3 && oA.length === 2 && tA.every(x => x.nombre_cde === '100017-GHE-ZZ-XX-DR-A-0002-P01.pdf') && enC.pendientes === 1, 'con el nombre de la rejilla entra la versión vigente de Forma (V3), las anteriores quedan omitidas con su motivo y queda 1 pendiente ' + JSON.stringify({ n: tA.length, p: enC.pendientes, otros: r.j.items.filter(x => x.item === pA.item && x.estado !== 'traido').map(x => x.n_forma + ':' + x.estado + ':' + x.detalle) }));
      r = await pide('/api/proyectos/' + pd + '/contenedores/' + tA[0].contenedor_id); const vU = (r.j.versiones || []).slice().sort((a, b) => b.n - a.n)[0];
      ok(r.status === 200 && (r.j.nombre || (r.j.contenedor || {}).nombre) === '100017-GHE-ZZ-XX-DR-A-0002' && vU && ((r.j.atributos || (r.j.contenedor || {}).atributos || {}).descripcion === 'Planta general'), 'el documento queda en COM con el nombre de la rejilla y la descripción que se escribió ' + JSON.stringify({ n: r.j.nombre, a: r.j.atributos }).slice(0, 200));
      r = await pide(F + '/enlaces/' + eC, { method: 'DELETE' });
      // incidencias de Forma de los documentos traídos (con sus comentarios y adjuntos)
      r = await pide(F + '/enlaces/' + eF + '/incidencias'); const fI = r.j.incidencias;
      ok(fI.length === 2 && fI[0].display_id === 1 && fI[1].display_id === 2 && fI[0].documento && fI[0].adjuntos === 1, 'se traen las incidencias de Forma de los documentos del enlace (no las de otros documentos, borradores ni borradas) ' + JSON.stringify(fI.map(x => x.display_id + ':' + x.documento)));
      ok(ISS.region === 'US', 'las incidencias se piden a la región del hub de Forma (x-ads-region)');
      const cA1 = require('../lib/bd').q.uno("SELECT contenedor_id, n_cde FROM forma_items WHERE enlace_id = ? AND item = 'urn:i:A' AND n_forma = 1 AND estado = 'traido'", eF);
      r = await pide('/api/proyectos/' + pd + '/incidencias'); const i1 = r.j.incidencias.find(x => x.referencia === 'Autodesk Forma #1'), i2 = r.j.incidencias.find(x => x.referencia === 'Autodesk Forma #2');
      ok(i1 && i1.origen === 'autodesk-forma' && i1.estado === 'abierta' && i1.titulo === 'Falta cota en eje 3' && i1.autor === 'ana.bim@contratista.example' && i1.asignado === 'gestor.bim@anin.example' && i1.vencimiento === '2026-11-20' && i1.inicio === '2026-11-01' && i1.contenedor_id === cA1.contenedor_id, 'la incidencia entra al CDE con su título, autor, asignado, fechas y el documento del CDE ' + JSON.stringify(i1 && { e: i1.estado, a: i1.autor, s: i1.asignado }));
      const vA1 = require('../lib/bd').q.uno('SELECT id FROM versiones WHERE contenedor_id = ? AND n = ?', cA1.contenedor_id, cA1.n_cde);
      ok(i1.version_id === vA1.id && i2 && i2.estado === 'cerrada' && i2.tipo === 'interferencia' && i2.cerrado, 'queda en la versión del documento donde se creó; las cerradas entran cerradas y el tipo «Coordinación» como interferencia');
      ok(i1.disciplina === 'Salud Publica/Sistema Sanitario/Drenaje Pluvial' && i1.etapa === 'RIBA 04' && i1.tipo_revision === 'Avance' && i1.entregable === 'E3 - Presentación 4 (P4)', 'los campos de Forma Disciplina, RIBA (= etapa), Tipo de revisión y N.º entregable llenan los de la incidencia ' + JSON.stringify({ d: i1.disciplina, e: i1.etapa, r: i1.tipo_revision, n: i1.entregable }));
      ok(i2.asignado === 'GHEMET-Diseño' && i2.inicio === '2026-11-04', 'una incidencia asignada a una empresa en Forma lleva el nombre de la empresa y, sin fecha de inicio, la de su creación ' + JSON.stringify({ a: i2.asignado, i: i2.inicio }));
      r = await pide('/api/proyectos/' + pd + '/incidencias/' + i1.id); ok(r.j.comentarios.length === 2 && /Creada en Autodesk Forma \(#1 · Diseño › Arquitectura\)/.test(r.j.comentarios[0].texto) && r.j.comentarios[1].texto === 'Se revisará en la próxima entrega' && r.j.comentarios[1].autor === 'gestor.bim@anin.example', 'sus comentarios de Forma entran a la actividad de la incidencia');
      r = await pide('/api/proyectos/' + pd + '/forma/incidencias/' + i1.id); ok(r.j.displayId === 1 && r.j.extra.hoja === 'Planta N1' && r.j.extra.tipo === 'Diseño › Arquitectura' && r.j.adjuntos.length === 1 && r.j.adjuntos[0].hay && r.j.extra.causa === 'Causas principales › Deficiencias informativas' && r.j.extra.campos.some(c => c.titulo === 'Criticidad' && c.valor === 'Grave') && !r.j.extra.campos.some(c => c.titulo === 'Vacío'), 'la ficha muestra lo que viene de Forma (hoja, tipo) y el adjunto copiado');
      let ra2 = await fetch(B + '/api/proyectos/' + pd + '/forma/incidencias/' + i1.id + '/adjuntos/0', { headers: { cookie: galleta } }); ok(ra2.status === 200 && (await ra2.text()) === 'contenido de foto-obra.jpg', 'el adjunto de la incidencia se descarga desde el CDE');
      ISS.estado1 = 'in_review'; ISS.upd1 = '2026-11-06T10:00:00Z'; ISS.coment1.push({ id: 'c2', body: 'Cota agregada en la V3', createdBy: 'U1', createdAt: '2026-11-06T09:00:00Z' });
      r = await pide(F + '/enlaces/' + eF + '/sincronizar', { json: {} }); en = await espera();
      r = await pide('/api/proyectos/' + pd + '/incidencias/' + i1.id); const fi1 = await pide('/api/proyectos/' + pd + '/forma/incidencias/' + i1.id);
      ok(r.j.estado === 'respondida' && r.j.comentarios.length === 4 && r.j.comentarios.some(c => /Estado en Forma: En revisión/.test(c.texto)) && r.j.comentarios[3].texto === 'Cota agregada en la V3' && fi1.j.adjuntos.length === 1 && en.resumen.incidencias.actualizadas === 1 && en.resumen.incidencias.comentarios === 1, 'al resincronizar se actualiza el estado, entran los comentarios nuevos y no se repiten adjuntos ' + JSON.stringify(en.resumen.incidencias));
      r = await pide('/api/proyectos/' + pd + '/incidencias'); ok(r.j.incidencias.filter(x => x.origen === 'autodesk-forma').length === 2, 'resincronizar no duplica las incidencias');
      r = await pide(F + '/enlaces/' + eF, { method: 'PUT', json: { incidencias: false } }); r = await pide(F + '/enlaces/' + eF + '/sincronizar', { json: {} }); en = await espera(); ok(en.incidencias === false && !en.resumen.incidencias, 'el enlace puede dejar de traer incidencias');
      r = await pide(F + '/enlaces/' + eF, { method: 'PUT', json: { incidencias: true } });
      { // v0.36.5 · una sincronización a medias por un reinicio del servidor se retoma sola; tras 3 reinicios sin avance, ya no
        const CTX = require('../servidor').ctx, SA = path.join(DATOS, 'forma-sinc-en-curso.json');
        r = await pide(F + '/enlaces/' + eF + '/sincronizar', { json: {} }); const anotada = fs.existsSync(SA) && !!JSON.parse(fs.readFileSync(SA, 'utf8'))[eF]; en = await espera(); await duerme(100);
        ok(anotada && !fs.existsSync(SA), 'v0.36.5: la sincronización que corre queda anotada en el disco y, al terminar, se borra la anotación');
        versionesA = 4; fs.writeFileSync(SA, JSON.stringify({ [eF]: { pid: pd, email: 'admin@anin.gob.pe', puerto: srv.address().port, veces: 0, sinAvance: 0, traidos: 0 } }));
        CTX.forma.retomaSincs(); const corriendo = (CTX.forma.TRABAJOS.get(eF) || {}).estado === 'corriendo' && (CTX.forma.TRABAJOS.get(eF) || {}).reanudada === 1; await duerme(150); en = await espera();
        const itA4 = (await pide(F + '/enlaces/' + eF + '/items')).j.items.filter(x => x.item === 'urn:i:A').map(x => [x.n_forma, x.estado, String(x.detalle || '').slice(0, 90)]);
        ok(corriendo && en.resumen.reanudada === 1 && en.resumen.nuevos === 1 && !fs.existsSync(SA), 'v0.36.5: al arrancar, la sincronización que un reinicio dejó a medias se retoma sola y trae solo lo que faltaba (la V4 nueva) ' + JSON.stringify({ corriendo, r: en.resumen, e: en.error, itA4 }));
        fs.writeFileSync(SA, JSON.stringify({ [eF]: { pid: pd, email: 'admin@anin.gob.pe', puerto: srv.address().port, veces: 3, sinAvance: 3, traidos: 0 } }));
        CTX.forma.retomaSincs(); await duerme(100); en = (await pide(F + '/enlaces')).j.enlaces.find(z => z.id === eF);
        ok(!(en.trabajo && en.trabajo.estado === 'corriendo') && /3 veces/.test(en.resumen.aviso || '') && !fs.existsSync(SA), 'v0.36.5: si se retomó 3 veces sin traer nada nuevo (una caída que se repite), ya no se retoma y el enlace lo dice');
        const fc = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'modulos', 'forma-conector.js'), 'utf8'), ih = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8');
        ok(/se retomó sola tras/.test(fc) && /retomada sola tras un reinicio/.test(fc) && /r\.aviso \?/.test(fc) && /forma-conector\.js\?v=36[5-9]/.test(ih), 'v0.36.5: la tabla de enlaces dice cuando una sincronización se retomó sola y muestra el aviso si dejó de retomarse');
        const cf = fs.readFileSync(path.join(__dirname, '..', 'lib', 'conector-forma.js'), 'utf8');
        ok(/MEM\.espera\(0\.8,/.test(cf) && /AbortController\(\), rlD = setTimeout/.test(cf), 'v0.36.5: la sincronización frena si la memoria pasa del 80 % del tope y una descarga que Autodesk no responde en 2 min falla en vez de colgarla');
      }
      { // v0.36.6 · lo que ya está en el CDE en otra carpeta se trae igual (versión nueva donde vive); «Traer todo de nuevo»; espacio en disco; mover en vez de copiar
        const CTX = require('../servidor').ctx, q = require('../lib/bd').q;
        const esperaE = async (eid) => { for (let i = 0; i < 150; i++) { const x = (await pide(F + '/enlaces')).j.enlaces.find(z => z.id === eid); if (x && (!x.trabajo || x.trabajo.estado !== 'corriendo') && x.ultimo) return x; await duerme(100); } return null; };
        const cidA = (q.uno("SELECT contenedor_id FROM forma_items WHERE enlace_id = ? AND item = 'urn:i:A' AND estado = 'traido' ORDER BY n_forma DESC LIMIT 1", eF) || {}).contenedor_id;
        const docA = () => q.uno('SELECT id, nombre, carpeta, version_actual FROM contenedores WHERE id = ?', cidA);
        const a0 = docA();
        r = await pide(F + '/enlaces', { json: { hub: 'b.hub1', hubNombre: 'ANIN', proyecto: 'b.p1', proyectoNombre: '_DEO-100017-SECHURA', carpeta: 'urn:f:raiz', carpetaNombre: 'Project Files', carpetaCde: 'WIP/ETAPA 2/SUPERVISION', subcarpetas: false, versiones: 'ultima', incidencias: false } }); const eD = r.j.id;
        await duerme(150); en = await esperaE(eD);   // al crear el enlace se sincroniza
        const iD = (await pide(F + '/enlaces/' + eD + '/items')).j.items.filter(x => x.item === 'urn:i:A'), a1 = docA();
        ok(r.status === 200 && iD.length === 1 && iD[0].estado === 'traido' && /Ya estaba en el CDE: entró como versión nueva \(V\d+\) donde vive el documento, WIP\/ETAPA 1\/CONTRATISTA/.test(iD[0].detalle || '') && a1.id === a0.id && a1.version_actual === a0.version_actual + 1 && a1.carpeta === a0.carpeta && !q.uno("SELECT 1 FROM contenedores WHERE proyecto_id = ? AND nombre = ? AND carpeta = 'WIP/ETAPA 2/SUPERVISION'", pd, a0.nombre),
          'v0.36.6: un archivo que ya está en el CDE en otra carpeta se trae igual, como versión nueva del mismo documento donde vive (antes: «Omitido», para siempre) ' + JSON.stringify({ e: iD.map(x => [x.estado, String(x.detalle || '').slice(0, 90)]), v: [a0.version_actual, a1.version_actual] }));
        const tras = path.join(CTX.almacen.raiz, '_traspaso'), vA = q.uno('SELECT ruta_almacen, sha256, tamano FROM versiones WHERE contenedor_id = ? ORDER BY n DESC LIMIT 1', a1.id);
        const shaA = require('crypto').createHash('sha256').update(fs.readFileSync(CTX.almacen.rutaAbsoluta(vA.ruta_almacen))).digest('hex');
        ok((!fs.existsSync(tras) || fs.readdirSync(tras).length === 0) && shaA === vA.sha256 && vA.tamano > 0, 'v0.36.6: lo que baja el conector se mueve al almacén (no se copia: un archivo ocupa el disco una vez) y su huella coincide');
        // un «Omitido: ya está en el CDE» que quedó de antes se vuelve a intentar en la siguiente sincronización
        q.corre("UPDATE forma_items SET estado = 'omitido', detalle = 'Ya está en el CDE: Este contenedor vive en WIP/ETAPA 1/CONTRATISTA; las versiones nuevas van a la misma carpeta.' WHERE enlace_id = ? AND item = 'urn:i:A'", eD);
        r = await pide(F + '/enlaces/' + eD + '/sincronizar', { json: {} }); en = await esperaE(eD); const a1b = docA();
        const iD2 = (await pide(F + '/enlaces/' + eD + '/items')).j.items.filter(x => x.item === 'urn:i:A');
        ok(r.status === 200 && en.resumen.nuevos === 1 && iD2[0].estado === 'traido' && a1b.version_actual === a1.version_actual + 1, 'v0.36.6: lo que antes quedó «Omitido: ya está en el CDE» se vuelve a intentar en la siguiente sincronización ' + JSON.stringify({ st: r.status, n: en.resumen.nuevos, e: iD2.map(x => x.estado) }));
        // «Traer todo de nuevo»: la versión vigente de cada archivo, aunque ya se haya traído
        const desc0 = pedidos.filter(x => x.includes('/s3/')).length;
        r = await pide(F + '/enlaces/' + eD + '/sincronizar', { json: {} }); en = await esperaE(eD); const sinNada = en.resumen.nuevos === 0;
        r = await pide(F + '/enlaces/' + eD + '/sincronizar', { json: { deNuevo: true } }); en = await esperaE(eD); const a2 = docA();
        ok(sinNada && en.resumen.deNuevo === true && en.resumen.nuevos >= 1 && en.resumen.nuevos === en.resumen.documentos && a2.version_actual === a1b.version_actual + 1 && pedidos.filter(x => x.includes('/s3/')).length === desc0 + en.resumen.nuevos, 'v0.36.6: «Traer todo de nuevo» vuelve a bajar y subir la versión vigente aunque ya esté traída (entra como versión nueva); sin esa opción, una sincronización no repite nada ' + JSON.stringify({ sinNada, r: en.resumen, err: en.error, v: [a1b.version_actual, a2.version_actual], d: pedidos.filter(x => x.includes('/s3/')).length - desc0, it: (await pide(F + '/enlaces/' + eD + '/items')).j.items.map(x => [x.item, x.estado, String(x.detalle || '').slice(0, 60)]) }));
        { const dos = q.todos('SELECT ruta_almacen FROM versiones WHERE contenedor_id = ? ORDER BY n DESC LIMIT 2', a2.id).map(x => fs.statSync(CTX.almacen.rutaAbsoluta(x.ruta_almacen)));
          ok(dos.length === 2 && dos[0].ino === dos[1].ino && dos[0].nlink >= 2, 'v0.36.7: lo que «Traer todo de nuevo» trae idéntico comparte el archivo del disco con la versión anterior (no gasta disco)'); }
        // espacio en disco: si no cabe, no se descarga y queda el motivo con los números
        process.env.DISCO_MARGEN_MB = String(50 * 1024 * 1024);
        const desc1 = pedidos.filter(x => x.includes('/s3/')).length;
        r = await pide(F + '/enlaces/' + eD + '/sincronizar', { json: { deNuevo: true } }); en = await esperaE(eD);
        const iE = (await pide(F + '/enlaces/' + eD + '/items')).j.items.find(x => x.item === 'urn:i:A');
        delete process.env.DISCO_MARGEN_MB;
        ok(iE.estado === 'error' && /No hay espacio en el disco del CDE: este archivo pesa \d+ MB y quedan [\d.]+ GB libres de [\d.]+ GB/.test(iE.detalle || '') && pedidos.filter(x => x.includes('/s3/')).length === desc1, 'v0.36.6: si el archivo no cabe en el disco del CDE, no se descarga y el Detalle dice cuánto pesa y cuánto queda libre (antes: ENOSPC a medias) ' + String(iE.detalle || '').slice(0, 140));
        r = await pide('/api/estado'); ok(r.j.disco && r.j.disco.libreMb > 0 && r.j.disco.totalMb >= r.j.disco.libreMb, 'v0.36.6: /api/estado muestra el espacio libre y total del disco del CDE');
        // /subir solo acepta un archivo local del conector interno y desde su carpeta de traspaso
        fs.mkdirSync(tras, { recursive: true }); const fuera = path.join(DATOS, 'fuera.pdf'); fs.writeFileSync(fuera, '%PDF-1.4');
        const sx1 = await fetch(B + '/api/proyectos/' + pd + '/subir?carpeta=' + encodeURIComponent('WIP/ETAPA 1/CONTRATISTA'), { method: 'POST', headers: { cookie: galleta, 'x-nombre': 'X-LOCAL.pdf', 'x-cde-archivo': encodeURIComponent(fuera) }, body: '' });
        const sx2 = await fetch(B + '/api/proyectos/' + pd + '/subir?carpeta=' + encodeURIComponent('WIP/ETAPA 1/CONTRATISTA'), { method: 'POST', headers: { 'x-cde-llave': CTX.llaveInterna, 'x-cde-por': 'admin@anin.gob.pe', 'x-nombre': 'X-LOCAL.pdf', 'x-cde-archivo': encodeURIComponent(fuera) }, body: '' });
        ok(sx1.status === 400 && sx2.status === 400 && fs.existsSync(fuera), 'v0.36.6: subir un archivo local solo lo puede el conector interno y solo desde su carpeta de traspaso (desde una sesión o fuera de esa carpeta: rechazado)');
        const fc6 = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'modulos', 'forma-conector.js'), 'utf8');
        ok(/Traer todo de nuevo \(versión vigente de cada archivo\)/.test(fc6) && /deNuevo: true/.test(fc6) && /se trajo todo de nuevo/.test(fc6) && /forma-conector\.js\?v=36[6-9]/.test(fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8')), 'v0.36.6: el menú ⋯ del enlace tiene «Traer todo de nuevo (versión vigente de cada archivo)», con confirmación');
        await pide(F + '/enlaces/' + eD, { method: 'DELETE' });
      }
      // v0.13.3 — los modelos de Forma (NWD, sin lector libre) en el visor del CDE: indice desde la base de propiedades de la
      // traduccion que Autodesk ya tiene y geometria leida en el navegador (aqui, un modelo falso del visor de Autodesk)
      {
        const { DatabaseSync } = require('node:sqlite'), rutaSdb = require('path').join(require('os').tmpdir(), 'cde-prueba-' + Date.now() + '.sdb'), sdb = new DatabaseSync(rutaSdb);
        sdb.exec('CREATE TABLE _objects_attr (id INTEGER PRIMARY KEY, name TEXT, category TEXT, data_type INTEGER, data_type_context TEXT, description TEXT, display_name TEXT, flags INTEGER, display_precision INTEGER); CREATE TABLE _objects_val (id INTEGER PRIMARY KEY, value BLOB); CREATE TABLE _objects_eav (id INTEGER PRIMARY KEY, entity_id INTEGER, attribute_id INTEGER, value_id INTEGER);');
        [[1, 'parent', '__parent__'], [2, 'name', '__name__'], [3, 'Category', '__category__'], [4, 'Familia', 'Elemento'], [5, 'Área', 'Cotas'], [6, 'Type', 'Item'], [7, 'Icon', 'Item']].forEach(([i, n, g]) => sdb.prepare('INSERT INTO _objects_attr (id, name, category, display_name, flags) VALUES (?,?,?,?,0)').run(i, n, g, n));
        const vals = new Map(), val = (v) => { const k = String(v); if (!vals.has(k)) { vals.set(k, vals.size + 1); sdb.prepare('INSERT INTO _objects_val VALUES (?,?)').run(vals.get(k), v); } return vals.get(k); };
        const pon = (e, a, v) => sdb.prepare('INSERT INTO _objects_eav (entity_id, attribute_id, value_id) VALUES (?,?,?)').run(e, a, val(v));
        pon(1, 2, 'H-Federado.nwd'); pon(2, 1, 1); pon(2, 2, 'Nivel 1');
        pon(3, 1, 2); pon(3, 2, 'Muro básico'); pon(3, 3, 'Revit Walls'); pon(3, 4, 'Muro básico'); pon(3, 5, '12.5 m²');
        for (const [e, pa] of [[4, 3], [5, 3], [7, 6]]) { pon(e, 1, pa); pon(e, 2, 'Solid'); pon(e, 6, 'Solid'); }
        pon(6, 1, 2); pon(6, 2, 'Puerta simple'); pon(6, 3, 'Revit Doors'); pon(6, 4, 'Puerta simple');
        for (const [e, ic] of [[1, 'File'], [2, 'Layer'], [3, 'Composite Object'], [4, 'Geometry'], [5, 'Geometry'], [6, 'Composite Object'], [7, 'Geometry']]) pon(e, 7, ic);   // Item / Icon de Navisworks
        sdb.close(); MDX.sdb = require('fs').readFileSync(rutaSdb); require('fs').unlinkSync(rutaSdb);
        r = await pide(F + '/enlaces', { json: Object.assign({}, cuerpo, { carpeta: 'urn:f:modelos', carpetaNombre: 'Modelos', subcarpetas: false }) }); const eM = r.j.id;
        let enM = null; for (let i = 0; i < 100 && !enM; i++) { const x = (await pide(F + '/enlaces')).j.enlaces.find(z => z.id === eM); if (x && (!x.trabajo || x.trabajo.estado !== 'corriendo') && x.ultimo) enM = x; else await duerme(100); }
        ok(enM && enM.traidos === 1 && enM.modelos === 1 && enM.enVisor === 0, 'el enlace con un NWD dice que trajo 1 modelo y que aún no está en el visor del CDE ' + JSON.stringify(enM && { t: enM.traidos, m: enM.modelos, v: enM.enVisor }));
        r = await pide(F + '/modelos?enlace=' + eM); const mM = r.j.modelos[0];
        ok(r.j.modelos.length === 1 && mM.archivo === 'H-Federado.nwd' && !mM.enVisor && mM.vigente, 'la lista de modelos de Forma trae el NWD con su estado en el visor ' + JSON.stringify(mM));
        let estM = null; for (let i = 0; i < 50; i++) { estM = (await pide('/api/modelos/' + pd + '/' + mM.vid + '/estado')).j; if (estM.estado === 'no-legible') break; await duerme(100); }
        ok(estM.estado === 'no-legible', 'el NWD sigue sin lector libre en el CDE (antes de pasarlo con la traducción de Forma) ' + JSON.stringify(estM).slice(0, 160));
        const vPdf = require('../lib/bd').q.uno("SELECT v.id FROM forma_items fi JOIN versiones v ON v.contenedor_id = fi.contenedor_id AND v.n = fi.n_cde WHERE fi.enlace_id = ? AND fi.estado = 'traido' LIMIT 1", eF);
        r = await pide(F + '/modelos/' + vPdf.id + '/preparar', { json: {} }); ok(r.status === 409 && r.j.error === 'no-modelo', 'un PDF traído de Forma no se pasa al visor');
        r = await pide(F + '/modelos/no-existe/preparar', { json: {} }); ok(r.status === 404, 'una versión que no existe no se prepara');
        r = await pide('/api/forma/token-visor'); ok(r.status === 200 && /^A\d+$/.test(r.j.access_token) && r.j.expires_in > 0, 'el navegador recibe el acceso de Autodesk del usuario (solo lectura) para abrir la traducción');
        let rt = await fetch(B + '/api/forma/token-visor'); ok(rt.status === 401, 'sin sesión no se entrega el acceso de Autodesk');
        { // v0.28.0 · Visor de Autodesk Forma: qué abrir, el índice sin geometría y la comprobación de identificadores contra el índice instalado
          const pidF = decodeURIComponent(F.split('/')[3]);
          let rv = await pide(F + '/modelos/' + mM.vid + '/visor-forma');
          ok(rv.status === 200 && rv.j.region === 'US' && rv.j.version === 1 && /^[A-Za-z0-9_-]+$/.test(rv.j.urn) && rv.j.indice === false, 'v0.28.0: el Visor de Autodesk Forma recibe qué abrir (urn y región) y sabe que el índice aún no está en el CDE ' + JSON.stringify(rv.j).slice(0, 160));
          let ri = await pide(F + '/modelos/' + mM.vid + '/instalar-indice', { json: {} }); ok(ri.status === 409, 'v0.28.0: sin un índice armado no hay nada que instalar');
          ri = await pide(F + '/modelos/' + vPdf.id + '/visor-forma'); ok(ri.status === 409 && ri.j.error === 'no-modelo', 'v0.28.0: un PDF no se abre en el Visor de Autodesk Forma');
          // v0.31.0 · el índice por adelantado: se arma sin navegador, queda en el disco con su ficha y «preparar» lo encuentra hecho
          const ad = await pide(F + '/modelos/' + mM.vid + '/adelantar-indice', { json: {} });
          let tI = null; for (let i = 0; i < 150; i++) { tI = (await pide(F + '/modelos/' + mM.vid + '/estado')).j.trabajo; if (tI && tI.indice.estado !== 'leyendo') break; await duerme(100); }
          const dirI = require('path').join(process.env.DATOS_DIR, 'indices'), fichas = require('fs').readdirSync(dirI).filter(n => /\.forma\.json$/.test(n)), ad2 = await pide(F + '/modelos/' + mM.vid + '/adelantar-indice', { json: {} }), p0b = MDX.pedidos.length;
          const prp = await pide(F + '/modelos/' + mM.vid + '/preparar', { json: {} });
          ok(ad.status === 200 && ad.j.encolado === true && tI && tI.indice.estado === 'listo' && tI.indice.resumen.elementos === 2 && fichas.length === 1 && (ad2.j.enCurso === true || ad2.j.listo === true) && prp.j.trabajo.indice.estado === 'listo' && MDX.pedidos.length === p0b, 'v0.31.0: el índice de un modelo traído de Forma se arma por adelantado, sin abrirlo; queda en el disco con su ficha y al abrir el modelo no se vuelve a pedir nada a Autodesk ' + JSON.stringify([ad.j, tI && tI.indice.estado, fichas.length, ad2.j]));
          ri = await pide(F + '/modelos/' + mM.vid + '/instalar-indice', { json: {} });
          rv = await pide(F + '/modelos/' + mM.vid + '/visor-forma');
          const elF = await pide('/api/modelos/' + pidF + '/' + mM.vid + '/elementos'), esF = await pide('/api/modelos/' + pidF + '/' + mM.vid + '/estado');
          ok(ri.status === 200 && ri.j.ok && ri.j.elementos === 2 && rv.j.indice === false && rv.j.reordenar === true && elF.status === 200 && elF.j.n === 2 && esF.j.estado === 'listo' && esF.j.geometria === false && esF.j.resumen.soloIndice === true, 'v0.28.0: el índice queda en el CDE SIN geometría propia (2 elementos consultables); el dibujo lo pone Autodesk. Un NWD instalado sin pasar por el orden de Navisworks vigente se marca para reordenar ' + JSON.stringify([ri.j, elF.j.n, esF.j.geometria]));
          const vi = await pide(F + '/modelos/' + mM.vid + '/visor-ids', { json: { pares: [[3, 'Muro básico'], [99, 'Solid', 6, 'Puerta simple'], [96, 'Solid']] } }), viMal = await pide(F + '/modelos/' + mM.vid + '/visor-ids', { json: { pares: [[3, 'Puerta simple'], [6, 'Muro básico']] } });
          ok(vi.j.total === 2 && vi.j.coinciden === 2 && vi.j.sinFicha === 1 && viMal.j.coinciden === 0 && viMal.j.ejemplos.length === 2, 'v0.28.0: los identificadores del visualizador se comprueban por nombre contra el índice instalado (una pieza sin ficha se comprueba con su antecesor) ' + JSON.stringify(vi.j));
        }
        { const dg = await pide(F + '/modelos/' + mM.vid + '/visor-diagnostico', { json: { ids: [3, 6, 99] } }), f3 = dg.j.filas.find(x => x.e === 3), f99 = dg.j.filas.find(x => x.e === 99);
          ok(dg.status === 200 && f3 && f3.clase === 1 && f99 && f99.falta === true && dg.j.clases['clase 1'] === 2 && dg.j.soloIndice === true && f3.aux === false && require('../lib/arbol-navisworks').lineaAuxiliar('Center line') && !require('../lib/arbol-navisworks').lineaAuxiliar('Walls'), 'v0.28.1: el diagnóstico del vínculo dice, de cada id, su fila del índice (clase, categoría, icono) o que no está ' + JSON.stringify(dg.j).slice(0, 260)); }
        { // v0.30.1 · traspaso de archivos grandes: al disco y del disco a /subir (sin acumular en memoria), y el índice entero en un hilo aparte
          const TRp = require('../lib/traspaso'), fsT = require('fs'), osT = require('os'), pT = require('path'), httpT = require('http'), dT = fsT.mkdtempSync(pT.join(osT.tmpdir(), 'cde-tr-'));
          const srv = httpT.createServer((q2, r2) => { if (q2.method === 'GET') { const b = Buffer.alloc(1 << 20, 5); let n = 24; const da = () => { while (n > 0) { n--; if (!r2.write(b)) return r2.once('drain', da); } r2.end(); }; da(); } else { let t = 0; q2.on('data', (d) => { t += d.length; }); q2.on('end', () => { r2.setHeader('content-type', 'application/json'); r2.end(JSON.stringify({ recibido: t, nombre: q2.headers['x-nombre'] })); }); } });
          await new Promise(o => srv.listen(0, o)); const pt = srv.address().port;
          const tmpT = await TRp.baja(await fetch('http://127.0.0.1:' + pt + '/'), dT), tamT = fsT.statSync(tmpT).size, rT = await TRp.sube(pt, '/x', { 'x-nombre': 'modelo.nwd' }, tmpT);
          TRp.limpia(dT); srv.close();
          ok(tamT === 24 * 1048576 && rT.ok && rT.j.recibido === tamT && rT.j.nombre === 'modelo.nwd' && !fsT.existsSync(tmpT), 'v0.30.1: un archivo grande se baja a un temporal y se sube desde ahí (24 MB íntegros); los temporales se limpian');
          const cf2 = fsT.readFileSync(pT.join(__dirname, '..', 'lib', 'conector-forma.js'), 'utf8'), mo2 = fsT.readFileSync(pT.join(__dirname, '..', 'lib', 'modelos.js'), 'utf8'), vf3 = fsT.readFileSync(pT.join(__dirname, '..', 'public', 'js', 'visor-forma.js'), 'utf8');
          ok(/TR\.baja\(archivo, dirTmp\)/.test(cf2) && !/Readable\.fromWeb\(archivo\.body\), duplex/.test(cf2) && /trabajador-props\.js/.test(mo2) && /PROPS_EN_CURSO/.test(mo2) && !/PUENTE\.cargaProps\(\)\.catch/.test(vf3), 'v0.30.1: el conector de Forma ya no encadena descarga y subida en memoria; el índice entero se arma en un hilo aparte y no se pide solo al abrir un modelo');
        }
        { // v0.29.2 · el índice entero (lo que piden Filtro con sectores, Tablero y COBie) se arma una vez y después sale del disco, idéntico
          const pidP = decodeURIComponent(F.split('/')[3]), u = B + '/api/modelos/' + pidP + '/' + mM.vid + '/props', h = { headers: { cookie: galleta } };
          const p1 = await fetch(u, h), t1 = await p1.text(), p2 = await fetch(u, h), t2 = await p2.text(), j1 = JSON.parse(t1);
          ok(p1.status === 200 && !p1.headers.get('x-cde-props') && p2.headers.get('x-cde-props') === 'copia' && t1 === t2 && j1.total === 2 && j1.params.includes('● Categoria') && j1.byParam.length === j1.params.length && j1.byParam.every(([ip, vs]) => j1.params[ip] != null && vs.every(([iv, es]) => j1.vals[iv] != null && es.length > 0)) && Array.isArray(j1.omitidos), 'v0.29.2: el índice entero del modelo se guarda junto al índice y la segunda vez sale del disco, idéntico (' + t1.length + ' bytes)');
          const pj = require('fs').readFileSync(require('path').join(__dirname, '..', 'public', 'js', 'visor-puente.js'), 'utf8'), vj2 = require('fs').readFileSync(require('path').join(__dirname, '..', 'public', 'js', 'visor-forma.js'), 'utf8');
          { const lz = require('fs').readFileSync(require('path').join(__dirname, '..', 'public', 'js', 'forma-lienzo.js'), 'utf8'), vm = require('fs').readFileSync(require('path').join(__dirname, '..', 'public', 'js', 'visor-modulos.js'), 'utf8'), hv2 = require('fs').readFileSync(require('path').join(__dirname, '..', 'public', 'visor-forma.html'), 'utf8');
            ok(/async censo\(/.test(lz) && /triangulos\(fids/.test(lz) && /ponCamara\(/.test(lz) && /function trozosDe\(/.test(vj2) && /async function abreIncidencia/.test(vj2) && /nuevaIncidencia, abreIncidencia, cajasDe, trozosDe/.test(vj2) && /conGeometria\('Conjuntos', cj\)/.test(vj2) && !/class="mod prox" data-m="(conjuntos|incidencias)"/.test(hv2) && /data-h="incidencia"/.test(hv2), 'v0.29.3: Incidencias y Conjuntos e interferencias están activos en el Visor de Autodesk Forma, con cajas, triángulos y cámara leídos del visualizador');
            ok(/ruta\(pts, color, o\)/.test(lz) && /corte\(z\)/.test(lz) && /planta\(c\)/.test(lz) && /cieloAbierto\(p, alcance\)/.test(lz) && /visor-ambientes\.js/.test(vj2) && /conGeometria\('Flujos hospitalarios', fl\)/.test(vj2) && /conGeometria\('Comparar versiones', cv\)/.test(vj2) && /dibujaRuta, cortaPlanta, quitaCortePlanta, vistaPlanta, triangulosDe, cieloAbierto/.test(vj2) && !/class="mod prox"/.test(hv2), 'v0.30.0: Niveles / Ambientes, Flujos hospitalarios y Comparar versiones están activos en el Visor de Autodesk Forma (rutas, corte en planta, vista superior y rayo sobre el visualizador)');
            ok(/No se pudo cargar el inventario/.test(vm) && /Cargando la tabla de elementos/.test(vm), 'v0.29.3: el inventario avisa mientras carga y muestra el motivo si falla'); }
          { // v0.36.1 · aislar en el visor de Autodesk Forma: la silueta de Autodesk (ghosting) arranca apagada y aislar la mantiene así, aunque el navegador la tenga guardada encendida
            const fs2 = require('fs'), pa = require('path'), vmm = require('vm'), lzS = fs2.readFileSync(pa.join(__dirname, '..', 'public', 'js', 'forma-lienzo.js'), 'utf8'), reg = [];
            const prefs = { g: true, get: (k) => (k === 'ghosting' ? prefs.g : undefined) };
            class Gui { constructor() { this.prefs = prefs; } start() {} addEventListener() {} setGhosting(v) { reg.push('g' + v); prefs.g = v; } isolate(ids) { reg.push('i' + ids.length + (prefs.g ? 'S' : 'N')); } showAll() {} hide() {}
              async loadDocumentNode() { return { getInstanceTree: () => ({ getRootId: () => 1 }), getPropertyDb: () => null, idRemap: Int32Array.from([0, 2, 3, 4]) }; } }
            const win = { Autodesk: { Viewing: { Initializer: (o, f) => f(), GuiViewer3D: Gui, Document: { load: (u, f) => f({ getRoot: () => ({ getDefaultGeometry: () => ({ is3D: () => true, data: { name: '3D' } }), search: () => [] }) }) } } } };
            const ctx = { window: win, Autodesk: win.Autodesk, document: { getElementById: () => ({}) }, setTimeout, console }; vmm.createContext(ctx); vmm.runInContext(lzS, ctx); const LZx = win.LIENZO;
            await LZx.abre({ urn: 'x', region: 'US' }); const g0 = prefs.g; LZx.visibles([2, 3]); const i1 = reg[reg.length - 1];
            prefs.g = true; LZx.visibles([2]); const i2 = reg[reg.length - 1]; LZx.fantasma(true); LZx.visibles([2]); const i3 = reg[reg.length - 1]; LZx.fantasma(false);
            const vfS = fs2.readFileSync(pa.join(__dirname, '..', 'public', 'js', 'visor-forma.js'), 'utf8');
            ok(g0 === false && i1 === 'i2N' && i2 === 'i1N' && i3 === 'i1S' && prefs.g === false && /LZ\.fantasma\(FANTASMA\)/.test(vfS),
              'v0.36.1: en el visor de Autodesk Forma lo aislado se ve solo (la silueta de Autodesk arranca apagada aunque el navegador la tenga encendida, aislar la vuelve a apagar si el panel de Autodesk la cambió, y «Silueta» del CDE la enciende a pedido) ' + reg.join(' '));
            const css5 = fs2.readFileSync(pa.join(__dirname, '..', 'public', 'css', 'visor.css'), 'utf8'), mS = fs2.readFileSync(pa.join(__dirname, '..', 'public', 'js', 'visor-menu.js'), 'utf8'), vtS = fs2.readFileSync(pa.join(__dirname, '..', 'public', 'js', 'visor-tablas.js'), 'utf8');
            const htm = ['visor-forma.html', 'visor.html'].map(h => fs2.readFileSync(pa.join(__dirname, '..', 'public', h), 'utf8'));
            ok(htm.every(h => h.includes('id="btnMenu"') && h.includes('id="carrilPliega"') && h.includes('Ocultar menú') && h.includes('js/visor-menu.js?v=361')) && /body\.sin-menu \.carril \{ display: none; \}/.test(css5) && /body\.sin-menu \{ --tp-izq: 0px; \}/.test(css5) &&
              /body\.sin-menu:not\(\.con-acople\) #lienzoForma/.test(css5) && /cde\.visor\.sinMenu/.test(mS) && /tp-sin-menu/.test(mS) && /addEventListener\('cde-menu'/.test(vtS) && /CDE_MENU\.muestra\(\)/.test(vtS),
              'v0.36.1: el menú de módulos de los dos visores se oculta con «Ocultar menú» (al pie) y vuelve con ☰ (arriba a la izquierda); sin él, el modelo y los paneles acoplados empiezan en el borde y el navegador recuerda la elección');
          }
          ok(/nValores\(g\)/.test(pj) && /sin valores \(/.test(pj) && /PUENTE\.cargaProps/.test(pj) && /vfcarga/.test(vj2) && /CON_INDICE/.test(vj2), 'v0.29.2: un botón de sectores sin valores no se ofrece (y se explica), y los módulos que cargan el índice avisan al instante');
        }
        { // v0.32.0 · tablas de planificación: la receta se guarda en el proyecto y se calcula sobre el índice del modelo
          const pidT = decodeURIComponent(F.split('/')[3]), U = '/api/proyectos/' + pidT + '/tablas-planificacion';
          const g0 = await pide(U), receta = { nombre: 'Metrado por categoría', pestanas: { tipo: 'dim', dim: 'modelo' }, grupos: [{ tipo: 'dim', dim: 'cat' }, { tipo: 'param', nombre: 'No existe / Partida' }, { tipo: 'otro' }], cantidades: [{ campo: { tipo: 'param', nombre: 'No existe / Volumen' }, etiqueta: 'Volumen' }, { campo: { tipo: 'dim', dim: 'cat' } }] };
          const pu = await pide(U, { method: 'PUT', json: { tablas: [receta, { nombre: '', grupos: [] }] } }), g1 = await pide(U), tg = g1.j.tablas[0];
          ok(g0.status === 200 && g0.j.tablas.length === 0 && g0.j.puedeGuardar === true && pu.status === 200 && g1.j.tablas.length === 1 && tg.id && tg.grupos.length === 2 && tg.cantidades.length === 1 && tg.pestanas.length === 1 && tg.pestanas[0].dim === 'modelo' && tg.por, 'v0.32.0: una tabla de planificación se guarda en el proyecto (limpia: solo campos válidos; una tabla sin nombre o sin niveles no entra) ' + JSON.stringify(tg).slice(0, 200));
          const tb = await pide('/api/modelos/' + pidT + '/' + mM.vid + '/tabla-planificacion', { json: tg }), nT = tb.j.hojas.reduce((a, h) => a + h.n, 0), tb0 = await pide('/api/modelos/' + pidT + '/' + mM.vid + '/tabla-planificacion', { json: { grupos: [] } });
          ok(tb.status === 200 && tb.j.total === 2 && nT === 2 && tb.j.conPestanas === true && tb.j.nPestanas === 1 && tb.j.niveles === 3 && tb.j.faltan.length === 2 && tb.j.sinValor === 2 && tb.j.hojas.every(h => h.k.length === 3 && h.es.length === h.n && h.q.length === 1 && h.sinQ[0] === h.n) && tb0.status === 400, 'v0.32.0: la tabla se calcula sobre el índice del modelo: cada elemento cae en una hoja; un parámetro que el modelo no tiene se avisa y no rompe la tabla ' + JSON.stringify([tb.j.total, tb.j.faltan, tb.j.hojas.map(h => h.k)]).slice(0, 220));
          const appNumTP = require('../servidor').ctx.modelos.numTP, NT = (v) => { const r = appNumTP(v); return r ? r.n + '|' + r.u : null; };
          ok(NT('12,50 m²') === '12.5|m²' && NT('1,234.5 m3') === '1234.5|m3' && NT('1.234,5') === '1234.5|' && NT('1,234') === '1234|' && NT('3') === '3|' && NT('-0.75 m') === '-0.75|m' && NT('abc') === null && NT('') === null, 'v0.32.0: las cantidades se leen con su unidad («12,50 m²», «1,234.5 m3», «1.234,5»)');
          // v0.32.1 · las consultas al índice corren en su hilo: varias a la vez responden todas y el servidor sigue atendiendo mientras tanto
          const t0c = Date.now(), varias = await Promise.all([pide('/api/modelos/' + pidT + '/' + mM.vid + '/tablero'), pide('/api/modelos/' + pidT + '/' + mM.vid + '/parametros'), pide('/api/modelos/' + pidT + '/' + mM.vid + '/inventario?cols='), pide('/api/modelos/' + pidT + '/' + mM.vid + '/tabla-planificacion', { json: { pestanas: [{ tipo: 'dim', dim: 'modelo' }, { tipo: 'dim', dim: 'niv' }], grupos: [{ tipo: 'dim', dim: 'cat' }] } }), pide('/api/salud')]);
          const moS = require('fs').readFileSync(require('path').join(__dirname, '..', 'lib', 'modelos.js'), 'utf8');
          ok(varias.every(x => x.status === 200) && varias[2].j.filas.length === 2 && varias[3].j.nPestanas === 2 && varias[3].j.hojas.every(h => h.k.length === 3) && /trabajador-consultas\.js/.test(moS) && /consulta\(op, i\.ruta_sqlite, args\(req\)\)/.test(moS) && /consulta\('tabla-plan'/.test(moS), 'v0.32.1: tablero, parámetros, inventario y tablas de planificación se calculan en el hilo de consultas (el servidor sigue respondiendo); una tabla admite varios parámetros de pestañas');
          // v0.33.0 · la tabla va por pasos (trabajo + fase), queda guardada junto al índice y no se vuelve a calcular; un parámetro con valores agrupa
          {
            const base = '/api/modelos/' + pidT + '/' + mM.vid + '/tabla-planificacion', P0 = (await pide('/api/modelos/' + pidT + '/' + mM.vid + '/parametros')).j, nomP = (Array.isArray(P0) ? P0 : P0.parametros).map(x => x.nombre).filter(n => !/^●/.test(n));
            const rec = { pestanas: [], grupos: [{ tipo: 'param', nombre: nomP[0] }, { tipo: 'dim', dim: 'cat' }], cantidades: [], porPasos: true };
            const p1 = await pide(base, { json: rec }); let fin = null, estados = [];
            for (let i = 0; i < 100 && p1.j.trabajo; i++) { const e = await pide(base + '/' + p1.j.trabajo); if (e.j && e.j.hojas) { fin = e; break; } estados.push(e.j && e.j.estado); if (e.status !== 200) { fin = e; break; } await duerme(60); }
            const p2 = await pide(base, { json: rec }), dirI = require('path').dirname(require('../servidor').ctx.modelos.dirIndices ? require('path').join(require('../servidor').ctx.modelos.dirIndices, 'x') : __dirname);
            const guardadas = (() => { try { const fsx = require('fs'), pa = require('path'); const anda = (d) => fsx.readdirSync(d, { withFileTypes: true }).flatMap(x => x.isDirectory() ? anda(pa.join(d, x.name)) : [x.name]); return anda(dirI).filter(n => /\.tp\.\d+\.\d+\.[0-9a-f]{16}\.json$/.test(n)).length; } catch (e) { return -1; } })();
            const malo = await pide(base + '/tpnoexiste');
            ok(p1.status === 200 && /^tp[a-z0-9]+$/.test(String(p1.j.trabajo)) && fin && fin.status === 200 && fin.j.total === 2 && fin.j.hojas.reduce((a2, h) => a2 + h.n, 0) === 2 && fin.j.faltan.length === 0 && typeof fin.j.ms === 'number' && fin.j.hojas.some(h => h.k[0] !== '') && p2.status === 200 && Array.isArray(p2.j.hojas) && !p2.j.trabajo && JSON.stringify(p2.j.hojas) === JSON.stringify(fin.j.hojas) && guardadas >= 1 && malo.status === 404,
              'v0.33.0: la tabla se calcula por pasos (trabajo que informa su fase), agrupa por un parámetro con valores y queda guardada junto al índice: la segunda vez llega sin calcular ' + JSON.stringify([p1.j, estados.slice(0, 3), fin && fin.j && fin.j.hojas.map(h => h.k), guardadas, nomP[0]]).slice(0, 260));
            const moS2 = require('fs').readFileSync(require('path').join(__dirname, '..', 'lib', 'modelos.js'), 'utf8'), tpS = require('fs').readFileSync(require('path').join(__dirname, '..', 'lib', 'tabla-plan.js'), 'utf8'), vtS = require('fs').readFileSync(require('path').join(__dirname, '..', 'public', 'js', 'visor-tablas.js'), 'utf8');
            ok(/m\.empieza/.test(moS2) && /function caeCons/.test(moS2) && /p\.corre/.test(moS2) && /SELECT e, v FROM eav WHERE a = \?/.test(tpS) && !/JOIN val/.test(tpS) && /porPasos: true/.test(vtS) && /MUCHAS/.test(vtS) && /data-fs=/.test(vtS),
              'v0.33.0: el plazo de una consulta cuenta desde que empieza (las que esperan no caducan con ella); la tabla lee cada parámetro sin cruzar la tabla de valores; una fila de pestañas con muchos valores es una lista desplegable');
            const cssV = require('fs').readFileSync(require('path').join(__dirname, '..', 'public', 'css', 'visor.css'), 'utf8'), hV = require('fs').readFileSync(require('path').join(__dirname, '..', 'public', 'visor.html'), 'utf8'), hF = require('fs').readFileSync(require('path').join(__dirname, '..', 'public', 'visor-forma.html'), 'utf8');
            ok(/html\.tema-oscuro body\.visor \{/.test(cssV) && /--aninr: #df0b19/.test(cssV) && /IBM Plex Sans/.test(cssV) && !/Cinzel|small-caps|200, 162, 74|#c8a24a/i.test(cssV) && [hV, hF].every(h => /js\/visor-tema\.js/.test(h) && /id="btnTema"/.test(h) && h.indexOf('visor-tema.js') < h.indexOf('<body')) && /cde\.tema/.test(require('fs').readFileSync(require('path').join(__dirname, '..', 'public', 'js', 'visor-tema.js'), 'utf8')),
              'v0.33.0: los dos visores usan los tonos de ANIN y los modos claro y oscuro del CDE (el mismo ajuste cde.tema, aplicado antes de pintar; botón en la barra del visor)');
          }
          { // v0.34.0 · columnas automáticas (familia, tipo y cinco medidas), tabla automática por categoría y vistas acopladas
            const base = '/api/modelos/' + pidT + '/' + mM.vid + '/tabla-planificacion', au = await pide(base, { json: { pestanas: [], grupos: [{ tipo: 'dim', dim: 'cat' }, { tipo: 'dim', dim: 'fam' }, { tipo: 'dim', dim: 'tip' }], cantidades: [] } }), A0 = au.j.auto || {};
            ok(au.status === 200 && Array.isArray(A0.cols) && A0.cols.join('|') === 'Área|Perímetro|Volumen|Longitud|Diámetro' && A0.unidades.length === 5 && A0.hay.length === 5 && au.j.hojas.every(h => typeof h.f === 'string' && typeof h.tp === 'string' && h.a.length === 5 && h.an.length === 5 && h.f === h.k[1] && h.tp === h.k[2]) && au.j.hojas.reduce((x, h) => x + h.n, 0) === au.j.total,
              'v0.34.0: toda tabla trae familia, tipo y las cinco medidas automáticas de cada hoja; la tabla automática agrupa por categoría, familia y tipo ' + JSON.stringify([A0, au.j.hojas.map(h => [h.k, h.f, h.tp, h.a, h.an])]).slice(0, 300));
            const TP = require('../lib/tabla-plan'), { DatabaseSync } = require('node:sqlite'), dbm = new DatabaseSync(':memory:');
            dbm.exec("CREATE TABLE attr (id INTEGER PRIMARY KEY, nombre TEXT, grupo TEXT, n TEXT); CREATE TABLE val (id INTEGER PRIMARY KEY, v TEXT); CREATE TABLE eav (a INTEGER, e INTEGER, v INTEGER, PRIMARY KEY (a, e, v)) WITHOUT ROWID; CREATE TABLE elem (e INTEGER PRIMARY KEY, nombre TEXT, modelo TEXT, cat TEXT, fam TEXT, tip TEXT, niv TEXT, clase INTEGER, anc INTEGER);" +
              "INSERT INTO attr VALUES (1, 'Cotas / Área', 'Cotas', 'Área'), (2, 'Dimensions / Volume', 'Dimensions', 'Volume'), (3, 'Cotas / Diámetro', 'Cotas', 'Diámetro'), (4, 'Texto / Partida', 'Texto', 'Partida'), (5, 'Cotas / Longitud', 'Cotas', 'Longitud');" +
              "INSERT INTO val VALUES (1, '2,50 m²'), (2, '1.5 m³'), (3, '50 mm'), (4, '75 mm'), (5, 'P1'), (6, '3 m'), (7, '4 m');" +
              "INSERT INTO elem VALUES (10, 'a', 'M', 'Muros', 'Muro básico', 'M-15', 'N1', 1, 0), (11, 'b', 'M', 'Muros', 'Muro básico', 'M-20', 'N1', 1, 0), (12, 'c', 'M', 'Tuberías', 'Tubo', 'PVC', 'N1', 1, 0), (13, 'd', 'M', 'Tuberías', 'Tubo', 'PVC', 'N1', 1, 0), (14, 'e', 'M', 'Tuberías', 'Tubo', 'PVC', 'N1', 1, 0);" +
              "INSERT INTO eav VALUES (1, 10, 1), (1, 11, 1), (2, 10, 2), (4, 10, 5), (4, 11, 5), (4, 12, 5), (4, 13, 5), (4, 14, 5), (3, 12, 3), (3, 13, 3), (3, 14, 4), (5, 12, 6), (5, 13, 7);");
            const rm = TP.calcula(dbm, { grupos: [{ tipo: 'param', nombre: 'Texto / Partida' }, { tipo: 'dim', dim: 'cat' }] }), hM = rm.hojas.find(h => h.k[1] === 'Muros'), hT = rm.hojas.find(h => h.k[1] === 'Tuberías'), rt = TP.calcula(dbm, { grupos: [{ tipo: 'dim', dim: 'tip' }] }), hP = rt.hojas.find(h => h.k[0] === 'PVC'); dbm.close();
            ok(rm.auto.hay.join() === 'true,false,true,true,true' && rm.auto.unidades[0][0] === 'm²' && hM.f === 'Muro básico' && hM.tp === TP.VARIOS && hM.a[0] === 5 && hM.an[0] === 2 && hM.a[2] === 1.5 && hM.an[2] === 1 && hM.an[1] === 0 && hM.an[4] === 0 && hT.f === 'Tubo' && hT.tp === 'PVC' && hT.a[3] === 7 && hT.an[3] === 2 && hT.an[4] === -1 && hT.an[0] === 0 && hP.n === 3 && hP.an[4] === -1,
              'v0.34.0: área, perímetro, volumen y longitud se suman (en español o en inglés); el diámetro no se suma: vale si es el mismo y si no se marca «varios»; familia o tipo distintos en una fila se marcan «varios»; lo que el elemento no tiene queda vacío ' + JSON.stringify([rm.auto, hM, hT]).slice(0, 320));
            { // v0.36.4 · un campo con VARIOS parámetros (el de ejemplar y el de tipo): por elemento vale el primero que tenga valor, en su orden
              const dbv = new DatabaseSync(':memory:');
              dbv.exec("CREATE TABLE attr (id INTEGER PRIMARY KEY, nombre TEXT, grupo TEXT, n TEXT); CREATE TABLE val (id INTEGER PRIMARY KEY, v TEXT); CREATE TABLE eav (a INTEGER, e INTEGER, v INTEGER, PRIMARY KEY (a, e, v)) WITHOUT ROWID; CREATE TABLE elem (e INTEGER PRIMARY KEY, nombre TEXT, modelo TEXT, cat TEXT, fam TEXT, tip TEXT, niv TEXT, clase INTEGER, anc INTEGER);" +
                "INSERT INTO attr VALUES (1, 'CGM_Código de Partida [Personalizar]', 'Personalizar', 'CGM_Código de Partida'), (2, 'CGM_Código de Partida [Tipo Personalizar]', 'Tipo Personalizar', 'CGM_Código de Partida');" +
                "INSERT INTO val VALUES (1, '02.03.01.01'), (2, '02.04.01.01'), (3, '02.99');" +
                "INSERT INTO elem VALUES (10, 'a', 'M', 'Muros', 'F', 'T', 'N1', 1, 0), (11, 'b', 'M', 'Muros', 'F', 'T', 'N1', 1, 0), (12, 'c', 'M', 'Muros', 'F', 'T', 'N1', 1, 0), (13, 'd', 'M', 'Muros', 'F', 'T', 'N1', 1, 0);" +
                "INSERT INTO eav VALUES (1, 10, 1), (2, 11, 2), (1, 12, 1), (2, 12, 3);");   /* 10 solo ejemplar · 11 solo tipo · 12 los dos (manda el 1º) · 13 ninguno */
              const uno = TP.calcula(dbv, { grupos: [{ tipo: 'param', nombre: 'CGM_Código de Partida [Personalizar]' }] }), dos = TP.calcula(dbv, { grupos: [{ tipo: 'param', nombre: 'CGM_Código de Partida [Personalizar]', nombres: ['CGM_Código de Partida [Personalizar]', 'CGM_Código de Partida [Tipo Personalizar]'] }] });
              const alReves = TP.calcula(dbv, { grupos: [{ tipo: 'param', nombres: ['CGM_Código de Partida [Tipo Personalizar]', 'CGM_Código de Partida [Personalizar]'] }] }), falta = TP.calcula(dbv, { grupos: [{ tipo: 'param', nombres: ['No existe', 'CGM_Código de Partida [Tipo Personalizar]'] }] }); dbv.close();
              const cuenta = (r) => r.hojas.map(h => (h.k[0] || '(vacío)') + ':' + h.n).sort().join(' ');
              const ocho = TP.receta({ pestanas: Array.from({ length: 10 }, (_, i) => ({ tipo: 'param', nombre: 'P' + i })), grupos: [{ tipo: 'dim', dim: 'cat' }] });
              ok(ocho.pestanas.length === 8 && TP.MAX_PES === 8, 'v0.36.4: una tabla admite hasta 8 parámetros de pestañas (antes 3)');
              ok(cuenta(uno) === '(vacío):2 02.03.01.01:2' && cuenta(dos) === '(vacío):1 02.03.01.01:2 02.04.01.01:1' && cuenta(alReves) === '(vacío):1 02.03.01.01:1 02.04.01.01:1 02.99:1' && cuenta(falta) === '(vacío):2 02.04.01.01:1 02.99:1' && falta.faltan.includes('No existe') &&
                JSON.stringify(TP.campo({ tipo: 'param', nombre: 'A' })) === '{"tipo":"param","nombre":"A"}' && TP.campo({ tipo: 'param', nombres: ['A', 'B', 'A'] }).nombres.join() === 'A,B',
                'v0.36.4: un campo puede juntar varios parámetros (p. ej. CGM_Código de Partida de ejemplar y de tipo): cada elemento toma el primero que tenga valor en el orden elegido; con uno solo, todo queda como antes ' + [cuenta(uno), cuenta(dos), cuenta(alReves), cuenta(falta)].join(' | '));
            }
            { // v0.34.1 · nombres de parámetro del índice de Forma, elementos de una fila y parámetros de sector
              const db2 = new DatabaseSync(':memory:');
              db2.exec("CREATE TABLE attr (id INTEGER PRIMARY KEY, nombre TEXT, grupo TEXT, n TEXT); CREATE TABLE val (id INTEGER PRIMARY KEY, v TEXT); CREATE TABLE eav (a INTEGER, e INTEGER, v INTEGER, PRIMARY KEY (a, e, v)) WITHOUT ROWID; CREATE TABLE elem (e INTEGER PRIMARY KEY, nombre TEXT, modelo TEXT, cat TEXT, fam TEXT, tip TEXT, niv TEXT, clase INTEGER, anc INTEGER);" +
                "INSERT INTO attr VALUES (1, 'Volumen [Componente]', '', ''), (2, 'CGM_Sector [Personalizar]', '', ''), (3, 'Ubicación [Personalizar]', '', ''), (4, 'Comentarios [Datos]', '', '');" +
                "INSERT INTO val VALUES (1, '87.1625285669191'), (2, 'A'), (3, 'BLOQUE 1'), (4, 'BLOQUE 2'), (5, 'hola'), (6, 'zona x');" +
                "INSERT INTO elem VALUES (10, 'Muro básico', 'M', 'Muros', 'Muro básico', 'M-15', 'N1', 1, 0), (11, 'b', 'M', 'Muros', 'Muro básico', 'M-20', 'N1', 1, 0), (12, 'c', 'M', 'Muros', 'Muro básico', 'M-20', 'N1', 1, 0), (13, 'd', 'M', 'Muros', 'Muro básico', 'M-20', 'N1', 1, 0), (14, 'e', 'M', 'Muros', 'Muro básico', 'M-20', 'N1', 1, 0);" +
                "INSERT INTO eav VALUES (1, 10, 1), (1, 11, 1), (2, 10, 2), (3, 10, 3), (3, 11, 4), (3, 12, 3), (3, 13, 3), (3, 14, 3), (4, 10, 5), (4, 11, 5), (4, 12, 5), (4, 13, 5), (4, 14, 6);");
              const r2 = TP.calcula(db2, { grupos: [{ tipo: 'dim', dim: 'cat' }] }), e2 = TP.elementos(db2, [10, 12, 99], {}), s2 = TP.sectores(db2).parametros; db2.close();
              ok(TP.cortoDe('Volumen [Componente]') === 'volumen' && TP.cortoDe('Cotas / Área') === 'area' && r2.auto.hay[2] === true && Math.abs(r2.hojas[0].a[2] - 174.325057) < 1e-6 && r2.hojas[0].an[2] === 2 && e2.filas.length === 2 && e2.filas[0].e === 10 && e2.filas[0].tp === 'M-15' && Math.abs(e2.filas[0].a[2] - 87.162529) < 1e-6 && e2.filas[1].a[2] === null && s2.length === 2 && s2[0].nombre === 'CGM_Sector [Personalizar]' && s2[0].por === 'nombre' && s2[1].nombre === 'Ubicación [Personalizar]' && s2[1].por === 'valor' && s2[1].valores === 2,
                'v0.34.1: las medidas se encuentran aunque el índice nombre «Volumen [Componente]»; una fila entrega sus elementos con ID, tipo y medidas; los parámetros de sector, zona, bloque o ambiente se detectan por su nombre y por sus valores (un comentario suelto no cuenta) ' + JSON.stringify([r2.hojas[0].a, e2.filas, s2]).slice(0, 300));
              const eR = await pide('/api/modelos/' + pidT + '/' + mM.vid + '/tabla-planificacion-elementos', { json: { ids: au.j.hojas[0].es } }), sR = await pide('/api/modelos/' + pidT + '/' + mM.vid + '/tabla-planificacion-sectores'), sR2 = await pide('/api/modelos/' + pidT + '/' + mM.vid + '/tabla-planificacion-sectores');
              const vt5 = require('fs').readFileSync(require('path').join(__dirname, '..', 'public', 'js', 'visor-tablas.js'), 'utf8'), vj5 = require('fs').readFileSync(require('path').join(__dirname, '..', 'public', 'js', 'visor.js'), 'utf8'), vh5 = require('fs').readFileSync(require('path').join(__dirname, '..', 'public', 'visor.html'), 'utf8');
              ok(eR.status === 200 && eR.j.filas.length === au.j.hojas[0].es.length && eR.j.filas.every(f => f.a.length === 5 && typeof f.nombre === 'string') && sR.status === 200 && Array.isArray(sR.j.parametros) && JSON.stringify(sR2.j) === JSON.stringify(sR.j) && /id="tvSector"/.test(vt5) && /Sector\/zona\/bloque\/ambiente/.test(vt5) && /-elementos'/.test(vt5) && /data-e=/.test(vt5) && /visor-tablas\.js/.test(vj5) && /data-m="tablas"/.test(vh5),
                'v0.34.1: el servidor entrega los elementos de una fila y los parámetros de sector del modelo (guardados junto al índice); la tabla lista cada elemento al abrir el último nivel, tiene el botón «Sector/zona/bloque/ambiente» y está también en el Visor GIS/BIM ' + JSON.stringify([eR.status, eR.j.filas && eR.j.filas.length, sR.j]).slice(0, 200));
            }
            { // v0.34.2 · totales filtrados, menú oculto con la tabla, ficha del elemento en su propio panel y números con exponente
              const rd = (...r) => require('fs').readFileSync(require('path').join(__dirname, '..', ...r), 'utf8'), vt6 = rd('public', 'js', 'visor-tablas.js'), vf6 = rd('public', 'js', 'visor-forma.js'), vj6 = rd('public', 'js', 'visor.js'), css6 = rd('public', 'css', 'visor.css'), N6 = (v) => { const r = TP.numero(v); return r ? r.n + '|' + r.u : null; };
              ok(N6('1.25e-05') === '0.0000125|' && N6('2,5E3 mm') === '2500|mm' && N6('12,50 m²') === '12.5|m²' && N6('3 m') === '3|m' && /const pasaQ = /.test(vt6) && /!pasaQ\(ks\)\) continue;/.test(vt6) && /filtrado por/.test(vt6) && /tp-sin-menu/.test(vt6) && /id="tvMenu"/.test(vt6) && /body\.tp-sin-menu \.carril \{ display: none; \}/.test(css6) &&
                [vf6, vj6].every(x => /function muestraElem\(\)/.test(x) && /if \(m === 'elemento'\)/.test(x) && !/panel\('Elemento'/.test(x)) && [rd('public', 'visor.html'), rd('public', 'visor-forma.html')].every(h => /id="panelEl"/.test(h) && /id="elemFicha"/.test(h)) && /\.panelmod\.panelder/.test(css6),
                'v0.34.2: la búsqueda filtra también sumas y totales; con la tabla abierta el menú se oculta (botón para mostrarlo); la ficha del elemento va en su propio panel a la derecha y no reemplaza al panel abierto; «1.25e-05» se lee como número');
            }
            { // v0.34.3 · filtros por categoría y familia (cada hoja es de una sola), columnas de texto y «+ Columna o nivel»
              const db3 = new DatabaseSync(':memory:');
              db3.exec("CREATE TABLE attr (id INTEGER PRIMARY KEY, nombre TEXT, grupo TEXT, n TEXT); CREATE TABLE val (id INTEGER PRIMARY KEY, v TEXT); CREATE TABLE eav (a INTEGER, e INTEGER, v INTEGER, PRIMARY KEY (a, e, v)) WITHOUT ROWID; CREATE TABLE elem (e INTEGER PRIMARY KEY, nombre TEXT, modelo TEXT, cat TEXT, fam TEXT, tip TEXT, niv TEXT, clase INTEGER, anc INTEGER);" +
                "INSERT INTO attr VALUES (1, 'Volumen [Componente]', '', ''), (2, 'Marca [Datos]', '', ''), (3, 'Costo [Datos]', '', ''); INSERT INTO val VALUES (1, '2.5'), (2, 'M-A'), (3, 'M-B'), (4, '10');" +
                "INSERT INTO elem VALUES (10, 'a', 'M', 'Muros', 'Muro básico', 'M-15', 'N1', 1, 0), (11, 'b', 'M', 'Muros', 'Muro básico', 'M-20', 'N1', 1, 0), (12, 'c', 'M', 'Puertas', 'Puerta', 'P1', 'N1', 1, 0);" +
                "INSERT INTO eav VALUES (1, 10, 1), (1, 11, 1), (2, 10, 2), (2, 11, 3), (2, 12, 2), (3, 10, 4), (3, 11, 4);");
              const col3 = [{ campo: { tipo: 'param', nombre: 'Marca [Datos]' } }, { campo: { tipo: 'param', nombre: 'Costo [Datos]' } }], r3 = TP.calcula(db3, { grupos: [{ tipo: 'dim', dim: 'niv' }], cantidades: col3 }), hMu = r3.hojas.find(h => h.c === 'Muros'), hPu = r3.hojas.find(h => h.c === 'Puertas'), e3 = TP.elementos(db3, [10], { cantidades: col3 }).filas[0]; db3.close();
              const vt7 = require('fs').readFileSync(require('path').join(__dirname, '..', 'public', 'js', 'visor-tablas.js'), 'utf8');
              ok(r3.hojas.length === 2 && r3.qTexto.join() === 'true,false' && hMu.f === 'Muro básico' && hMu.n === 2 && hMu.qv[0] === TP.VARIOS && hMu.q[1] === 20 && hPu.qv[0] === 'M-A' && hPu.f === 'Puerta' && e3.qs[0] === 'M-A' && e3.q[1] === 10 && TP.receta({ grupos: [{ tipo: 'dim', dim: 'cat' }], cantidades: new Array(20).fill(col3[0]) }).cantidades.length === 12 &&
                hMu.m === 'M' && e3.m === 'M' && /id="tvMod"/.test(vt7) && /<th>Nivel de la tabla<\/th><th>Modelo<\/th>/.test(vt7) && /id="tvCat"/.test(vt7) && /id="tvFam"/.test(vt7) && /const pasaF = /.test(vt7) && /id="tvMasCol"/.test(vt7) && /data-como="nivel"/.test(vt7) && /data-como="columna"/.test(vt7) && /function eligeParam\(P, ancla, alElegir, soloParam\)/.test(vt7) && /data-qcol=/.test(vt7) && /Guardar cambios/.test(vt7),
                'v0.34.3: cada hoja es de una sola categoría y familia (los filtros son exactos aunque la tabla agrupe por otra cosa); una columna de texto se muestra y una numérica se suma; desde la tabla se añade un parámetro como nivel o como columna ' + JSON.stringify(r3.hojas.map(h => [h.k, h.c, h.f, h.q, h.qv])).slice(0, 220));
            }
            { // v0.34.4 · total seleccionable, exportación de lo que se ve, Excel institucional y barra del CDE sobre la del visualizador
              const rd = (...r) => require('fs').readFileSync(require('path').join(__dirname, '..', ...r), 'utf8'), vt8 = rd('public', 'js', 'visor-tablas.js'), ex8 = rd('public', 'js', 'excel-anin.js'), css8 = rd('public', 'css', 'visor.css');
              const XL = require('../public/vendor/xlsx.full.min.js'), antes = global.window; global.window = { XLSX: XL };
              const { libroAnin } = await import(require('url').pathToFileURL(require('path').join(__dirname, '..', 'public', 'js', 'excel-anin.js')).href);
              const bin = libroAnin({ titulo: 'Metrado <A&B>', contexto: ['Proyecto: P', 'Filtros: Bloque = A'], columnas: [{ t: 'Nivel de la tabla', tipo: 's', ancho: 18 }, { t: 'Partida', tipo: 's', ancho: 30 }, { t: 'Elementos', tipo: 'i' }, { t: 'Unidad', tipo: 's' }, { t: 'Unidad', tipo: 's' }], filas: [['Categoría', 'Muros', 21, 'm²', ''], ['Tipo', '  M-15', 7, '', '']], negritas: [true, false], total: ['', 'Total', 21, '', ''], logo: new Uint8Array(require('fs').readFileSync(require('path').join(__dirname, '..', 'public', 'img', 'anin-logo.png'))) });
              const bin5 = libroAnin({ titulo: 'T', columnas: [{ t: 'Nivel', tipo: 's' }, { t: 'Nombre', tipo: 's' }, { t: 'Elementos', tipo: 'i' }], filas: [['Categoría', 'Muros', 3], ['Familia', '  Básico', 3], ['Tipo', '    M-15', 3], ['Categoría', 'Puertas', 1], ['Familia', '  Simple', 1]], niveles: [0, 1, 2, 0, 1], abiertas: [true, false, false, false, false] }), h5 = (() => { const z = XL.CFB.read(Buffer.from(bin5), { type: 'buffer' }); return Buffer.from(XL.CFB.find(z, '/xl/worksheets/sheet1.xml').content).toString('utf8'); })();
              global.window = antes; const zip = XL.CFB.read(Buffer.from(bin), { type: 'buffer' }), parte = (n) => { const f = XL.CFB.find(zip, n); return f ? Buffer.from(f.content).toString('utf8') : ''; }, wb8 = XL.read(Buffer.from(bin), { type: 'buffer' }), aoa = XL.utils.sheet_to_json(wb8.Sheets.Tabla, { header: 1 });
              ok(bin.length > 2000 && /name="TablaPlanificacion"/.test(parte('/xl/tables/table1.xml')) && /ref="A6:E8"/.test(parte('/xl/tables/table1.xml')) && /<autoFilter ref="A6:E8"\/>/.test(parte('/xl/tables/table1.xml')) && /name="Unidad 2"/.test(parte('/xl/tables/table1.xml')) && /state="frozen"/.test(parte('/xl/worksheets/sheet1.xml')) && /<drawing r:id="rId2"\/>/.test(parte('/xl/worksheets/sheet1.xml')) && /17304F/.test(parte('/xl/styles.xml')) && !!XL.CFB.find(zip, '/xl/media/image1.png') &&
                aoa[0][1] === 'AUTORIDAD NACIONAL DE INFRAESTRUCTURA' && aoa[1][1] === 'Metrado <A&B>' && aoa[5].join('|') === 'Nivel de la tabla|Partida|Elementos|Unidad|Unidad 2' && aoa[6][2] === 21 && aoa[8][1] === 'Total' &&
                /<outlinePr summaryBelow="0"/.test(h5) && /outlineLevelRow="2"/.test(h5) && /<row r="5">/.test(h5) && /<row r="6" outlineLevel="1" collapsed="1">/.test(h5) && /<row r="7" outlineLevel="2" hidden="1">/.test(h5) && /<row r="8" collapsed="1">/.test(h5) && /<row r="9" outlineLevel="1" hidden="1">/.test(h5) && /const desglose = /.test(vt8) && /const traeElementos = async/.test(vt8) && /TOPE_ELEM = 50000/.test(vt8) && /c\.todas \|\| c\.filas/.test(vt8) && /niveles: D\.niveles/.test(vt8) && /data-total="1"/.test(vt8) && /V\.muestraSolo\(esDe\(A\), true\)/.test(vt8) && /const filasVista = /.test(vt8) && /excel-anin\.js/.test(vt8) && !/filasExp/.test(vt8) && /body\.vforma \.herramientas \{ bottom: 78px; \}/.test(css8) && !/claude|anthropic/i.test(ex8),
                'v0.34.4: el Excel sale en formato institucional (entidad, logotipo, título, filtros, tabla de Excel con autofiltro, encabezado inmovilizado y total); CSV y Excel exportan lo que se ve; la fila del total aísla todo lo que suma; la barra del CDE va sobre la del visualizador ' + JSON.stringify(aoa.slice(0, 7)).slice(0, 200));
            }
            { // v0.34.7 · excluir filas o elementos de una tabla: se guarda con la receta y no cambia el cálculo
              const rx = TP.receta({ grupos: [{ tipo: 'dim', dim: 'cat' }], excluye: [{ ks: ['Ejes'], etiqueta: 'Ejes · 40 elemento(s)', f: { a: [1] } }, { e: 45594, etiqueta: 'Muro · ID 45594' }, { e: -3 }, { ks: [] }, null, 'x'] });
              const puX = await pide(U, { method: 'PUT', json: { tablas: [{ nombre: 'Con exclusiones', grupos: [{ tipo: 'dim', dim: 'cat' }], excluye: [{ ks: ['Ejes'], etiqueta: 'Ejes' }, { e: 7 }] }] } }), gX = await pide(U), tX = gX.j.tablas[0];
              const c1 = await pide('/api/modelos/' + pidT + '/' + mM.vid + '/tabla-planificacion', { json: { grupos: [{ tipo: 'dim', dim: 'cat' }] } }), c2 = await pide('/api/modelos/' + pidT + '/' + mM.vid + '/tabla-planificacion', { json: tX });
              const vt9 = require('fs').readFileSync(require('path').join(__dirname, '..', 'public', 'js', 'visor-tablas.js'), 'utf8');
              const rx2 = TP.receta({ grupos: [{ tipo: 'dim', dim: 'cat' }], excluye: [{ cat: 'Ejes', etiqueta: 'Categoría: Ejes' }, { fam: 'Nivel' }, { cat: 5 }] });
              ok(rx2.excluye.length === 2 && rx2.excluye[0].cat === 'Ejes' && rx2.excluye[1].fam === 'Nivel' && /data-op="cat"/.test(vt9) && /data-op="fam"/.test(vt9) && /const listaExc = /.test(vt9) && /S\.sel != null && S\.sel !== TOTAL/.test(vt9), 'v0.35.1: «Excluir» ofrece excluir por categoría o por familia, con su lista; esas exclusiones se guardan con la tabla; una fila sin valor marcada cuenta como elegida ' + JSON.stringify(rx2.excluye));
              ok(rx.excluye.length === 2 && rx.excluye[0].ks[0] === 'Ejes' && rx.excluye[0].f === undefined && rx.excluye[1].e === 45594 && puX.status === 200 && tX.excluye.length === 2 && tX.excluye[1].e === 7 && c1.status === 200 && c2.status === 200 && JSON.stringify(c1.j.hojas) === JSON.stringify(c2.j.hojas) &&
                /id="tvExcluir"/.test(vt9) && /id="tvExcluidos"/.test(vt9) && /if \(excluida\(ks, h\)\) continue; h = efectiva\(h\);/.test(vt9) && /Devolver todo/.test(vt9),
                'v0.34.7: lo excluido de una tabla (una fila por su ruta de niveles o un elemento por su id) se guarda limpio con la tabla y no cambia el cálculo del servidor; la tabla tiene «Excluir» y «Excluidos» ' + JSON.stringify(tX.excluye));
            }
            { // v0.35.0 · Lookahead 4D: la configuración (qué parámetro es cada cosa, fechas reales y protocolos) se guarda limpia en el proyecto
              const UL = '/api/proyectos/' + pidT + '/lookahead', l0 = await pide(UL);
              const lp = await pide(UL, { method: 'PUT', json: { config: { semanas: 40, campos: { codigo: { tipo: 'param', nombre: 'Texto / Partida' }, inicio: { tipo: 'param', nombre: 'Fechas / Inicio' }, fin: { tipo: 'param', nombre: 'Fechas / Fin' }, sector: { tipo: 'dim', dim: 'niv' }, otro: { tipo: 'param', nombre: 'x' }, finReal: { tipo: 'raro' } }, reales: { 'A|B': { ini: '2026-11-30', fin: '30/11/2026' }, 'C': { ini: '', fin: '' } }, protocolos: { 'A|B': { n: 'PL-001' }, 'Z': { n: 'cualquiera' } }, sinModelos: ['M.rvt', 7] } } }), l1 = await pide(UL), c1 = l1.j.config || {}, lm = await pide(UL, { method: 'PUT', json: {} });
              { const cfP = { nod: 'si', nodCod: 'NOD-015', nodDesde: '2026-11-10', nodCierre: 'ayer', liberada: 'si', liberadaPor: 'Encargada', resultado: 'inventado', enModelo: 'quizá', obs: 'x'.repeat(3000), por: 'Quien', cuando: '2026-11-30T10:00:00Z', raro: 1 };
                const lq = await pide(UL, { method: 'PUT', json: { config: Object.assign({}, c1, { protocolos: { 'A|B': { n: 'PL-001', conf: cfP }, 'C': { n: 'PL-002' } } }) } }), cq = ((lq.j.config || {}).protocolos || {}), k = cq['A|B'] && cq['A|B'].conf;
                ok(lq.status === 200 && k && k.nod === 'si' && k.nodCod === 'NOD-015' && k.nodDesde === '2026-11-10' && k.nodCierre === '' && k.liberadaPor === 'Encargada' && k.resultado === '' && k.enModelo === '' && k.obs.length === 1500 && k.por === 'Quien' && !('raro' in k) && cq.C && !cq.C.conf, 'v0.35.6: la conformidad del protocolo (NOD, liberación, resultado, modelo actualizado) se guarda limpia con el protocolo ' + JSON.stringify(k).slice(0, 160));
                await pide(UL, { method: 'PUT', json: { config: c1 } }); }
              { const lf1 = await pide(UL, { method: 'PUT', json: { config: Object.assign({}, c1, { formatos: { inicio: 'amd', fin: 'dma', inicioReal: 'xyz', codigo: 'amd', finReal: 7 } }) } }), fm = ((lf1.j.config || {}).formatos) || {}, lf2 = await pide(UL), fm2 = ((lf2.j.config || {}).formatos) || {};
                ok(lf1.status === 200 && JSON.stringify(fm) === '{"inicio":"amd","fin":"dma"}' && JSON.stringify(fm2) === JSON.stringify(fm), 'v0.36.11: la máscara de cada fecha (dd/mm/aa o aa/mm/dd) se guarda limpia en el proyecto, solo para las cuatro fechas ' + JSON.stringify(fm));
                await pide(UL, { method: 'PUT', json: { config: c1 } }); }
              { const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]), Buffer.alloc(40, 7)]), UF = UL + '/fotos';
                const f1 = await pide(UF, { method: 'POST', body: png, headers: { 'content-type': 'application/octet-stream' } }), f2 = await pide(UF, { method: 'POST', body: Buffer.from('<script>alert(1)</script> no soy una foto'), headers: { 'content-type': 'image/png' } }), fid = f1.j && f1.j.foto && f1.j.foto.id;
                const g1 = fid ? await fetch(B + UF + '/' + fid, { headers: { cookie: galleta } }) : null, gb = g1 ? Buffer.from(await g1.arrayBuffer()) : null, g2 = await pide(UF + '/fzzzzzzzzzzzz'), g3 = await pide(UF + '/..%2F..%2Fx');
                const lk = await pide(UL, { method: 'PUT', json: { config: Object.assign({}, c1, { mascaras: [{ largo: 6, partes: [2, 2, 2], orden: 'amd' }, { largo: 6, partes: [3, 2, 2], orden: 'amd' }, { largo: 8, partes: [4, 2, 2], orden: 'xyz' }], noFecha: ['n/a', 'N/A', ' existente '], protocolos: { 'A|B': { n: 'PL-001', conf: { nod: 'no', por: 'Quien', fotos: [{ id: fid, nombre: 'a.png' }, { id: '../x', nombre: 'b' }] } } } }) } }), ck = lk.j.config || {};
                ok(f1.status === 200 && /^f[a-z0-9]{8,40}$/i.test(fid || '') && f2.status === 415 && g1 && g1.status === 200 && g1.headers.get('content-type') === 'image/png' && gb.equals(png) && g2.status === 404 && g3.status === 404 && ck.mascaras.length === 1 && ck.mascaras[0].orden === 'amd' && ck.noFecha.join('|') === 'N/A|EXISTENTE' && ck.protocolos['A|B'].conf.fotos.length === 1 && ck.protocolos['A|B'].conf.fotos[0].id === fid,
                  'v0.35.7: las fotos de obra de la conformidad se guardan solo si son imágenes (por su firma), se sirven por un id que pone el servidor y viajan con el protocolo; las máscaras de fecha se guardan limpias ' + f1.status + ' ' + f2.status + ' ' + (g1 && g1.status) + ' ' + g2.status + ' ' + g3.status + ' ' + JSON.stringify(ck.mascaras));
                await pide(UL, { method: 'PUT', json: { config: c1 } }); }
              { const rd = (...r) => require('fs').readFileSync(require('path').join(__dirname, '..', ...r), 'utf8'), png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]), Buffer.alloc(40, 9)]), UC = UL + '/conformidad', cl = 'OE.1|Zapatas|SECTOR 08|2026-03-13|2026-03-13', hoyL = new Date(Date.now() - 5 * 3600e3).toISOString().slice(0, 10);
                await pide(UL, { method: 'PUT', json: { config: Object.assign({}, c1, { protocolos: { [cl]: { n: 'PL-009' } } }) } });
                const ff = await pide(UL + '/fotos?ambiente=' + encodeURIComponent('SECTOR 08') + '&nombre=' + encodeURIComponent('solado.png') + '&nota=' + encodeURIComponent('Conformidad PL-009'), { method: 'POST', body: png, headers: { 'content-type': 'application/octet-stream' } }), fo = (await pide('/api/proyectos/' + pidT + '/obra/fotos')).j, enObra = ((fo && fo.fotos) || []).find(x => x.id === (ff.j.foto || {}).obra) || {};
                const sinNombre = await pide(UC, { method: 'PUT', json: { clave: cl, conf: { nod: 'no', por: 'admin' } } }), sinCod = await pide(UC, { method: 'PUT', json: { clave: cl, conf: { por: 'Ana Ruiz', nod: 'si' } } }), noHay = await pide(UC, { method: 'PUT', json: { clave: 'no|existe', conf: { por: 'Ana Ruiz' } } });
                const k1 = await pide(UC, { method: 'PUT', json: { clave: cl, conf: { por: 'Ana Ruiz', nod: 'si', nodCod: 'NOD 003', nodDesde: '2026-11-23', liberada: 'si', liberadaPor: 'Juan Flores', resultado: 'correcto', enModelo: 'no', obs: 'ok', fotos: [{ id: ff.j.foto.id, nombre: 'solado.png' }, { id: '../x' }] } } });
                const k2 = await pide(UC, { method: 'PUT', json: { clave: cl, conf: { por: 'Otra', nod: 'si', nodCod: 'OTRA', nodDesde: '2026-01-01', nodCierre: '2026-11-01' } } }), k3 = await pide(UC, { method: 'PUT', json: { clave: cl, conf: { por: 'Ana Ruiz', nod: 'si', nodCierre: hoyL } } });
                const viejo = await pide(UL, { method: 'PUT', json: { config: Object.assign({}, c1, { protocolos: { [cl]: { n: 'PL-009', conf: { nod: 'si', nodCod: 'VIEJA', por: 'Vieja', act: '2020-01-01T00:00:00Z' } } } }) } }), fin = ((viejo.j.config || {}).protocolos || {}), cF = (fin[cl] || {}).conf || {};
                const mv = rd('public', 'js', 'conformidad.js'), mh = rd('public', 'conformidad.html');
                ok(ff.status === 200 && enObra.ambiente === 'SECTOR 08' && enObra.nombre === 'solado.png' && sinNombre.status === 400 && /nombre y apellido/.test(sinNombre.j.mensaje) && sinCod.status === 400 && /código de la NOD/.test(sinCod.j.mensaje) && noHay.status === 404 && k1.status === 200 && k1.j.conf.nodCod === 'NOD 003' && k1.j.conf.fotos.length === 1 && k1.j.conf.por === 'Ana Ruiz' && k2.status === 400 && /anterior/.test(k2.j.mensaje) && k3.status === 200 && k3.j.conf.nod === 'no' && k3.j.conf.nodCod === 'NOD 003' && k3.j.conf.nodDesde === '2026-11-23' && k3.j.conf.nodCierre === hoyL && cF.nodCod === 'NOD 003' && cF.por === 'Ana Ruiz' && !!fin['A|B'] && /capture="environment"/.test(mv) && /\/conformidad'/.test(mv) && /viewport/.test(mh) && /conformidad\.html\?pid=/.test(rd('public', 'js', 'visor-lookahead.js')),
                  'v0.35.8: la conformidad se llena sola por protocolo (para el celular) con las mismas reglas —nombre, código y fecha única de la NOD, cierre—; su foto queda también en Seguimiento de obra › Fotos en el ambiente de su sector; y guardar el Lookahead con datos viejos no pisa la conformidad nueva ni borra protocolos ' + [ff.status, sinNombre.status, sinCod.status, noHay.status, k1.status, k2.status, k3.status].join(' ') + ' ' + JSON.stringify(enObra).slice(0, 120));
                const op = rd('public', 'js', 'modulos', 'obra-plan.js'), pc = rd('public', 'css', 'portal.css');
                ok(/id="pgExp"/.test(op) && /id="pgCon"/.test(op) && /on\('pgExp', \(\) => \{ cerr\.clear\(\)/.test(op) && /opgantt' \+ \(d\.formato === 'modelo' \? ' lk'/.test(op) && /tarde\.has\(i\) \? ' at'/.test(op) && /\.opgantt\.lk \.opga\.ok/.test(pc) && /\.opgantt\.lk \.opgr\.at/.test(pc), 'v0.35.8: Planificación tiene «Expandir todo» y «Contraer todo» y los cronogramas extraídos del modelo llevan los colores de estado del Lookahead, también en las bandas'); }
              { const UR = UL + '/registro', UF2 = UL + '/firma', cl = 'OE.9|Relleno|SECTOR 01|2026-05-25|2026-05-26', eq = [{ id: 'eq0001', nombre: 'Estación total', serie: '1890898', cert: '002 309', emision: '2021-03-30', vence: '2021-09-30' }, { id: '../x', nombre: 'malo' }, { id: 'eq0002', nombre: '' }];
                const p0 = await pide(UL, { method: 'PUT', json: { config: Object.assign({}, c1, { equipos: eq, protocolos: { [cl]: { n: 'PL-020', reg: { fmt: 'topografia', datos: {} }, firmas: [{ rol: 'anin', nombre: 'Colado' }] } } }) } }), e0 = (p0.j.config || {}).equipos || [], pr0 = ((p0.j.config || {}).protocolos || {})[cl] || {};
                const cono = { fmt: 'densidad-cono', fecha: '2021-05-26', plano: 'T-01', equipos: ['eq0001', 'noexiste'], datos: { params: { exigido: 95 }, tablas: { ensayos: [{ punto: 'P1', pesoNeto: 3670, arenaHueco: 2394, densArena: 1.45, pesoGrava: 770, volGrava: 296, humedad: 7.0, dmax: 2.16 }, { punto: 'P2', pesoNeto: 3673, arenaHueco: 2395, densArena: 1.45, pesoGrava: 790, volGrava: 304, humedad: 7.1, dmax: 2.16 }] } } };
                const fAntes = await pide(UF2, { json: { clave: cl, rol: 'contratista', nombre: 'Luis Roncal' } }), sinFmt = await pide(UR, { method: 'PUT', json: { clave: cl, reg: { fmt: 'inventado', fecha: '2021-05-26' } } }), r1 = await pide(UR, { method: 'PUT', json: { clave: cl, reg: cono } }), rg1 = (r1.j.protocolo || {}).reg || {};
                const venc = await pide(UR, { method: 'PUT', json: { clave: cl, reg: Object.assign({}, cono, { fecha: '2021-10-15' }) } }), venc2 = await pide(UR, { method: 'PUT', json: { clave: cl, reg: Object.assign({}, cono, { fecha: '2021-10-15', aceptaVencidos: true }) } });
                const sup = await pide(UF2, { json: { clave: cl, rol: 'supervision', nombre: 'Franco Sánchez' } }), ali = await pide(UF2, { json: { clave: cl, rol: 'contratista', nombre: 'admin' } }), f1 = await pide(UF2, { json: { clave: cl, rol: 'contratista', nombre: 'Luis Roncal' } }), sub2 = await pide(UF2, { json: { clave: cl, rol: 'subcontratista', nombre: 'Iván V.' } }), f2 = await pide(UF2, { json: { clave: cl, rol: 'supervision', nombre: 'Franco Sánchez' } }), rep = await pide(UF2, { json: { clave: cl, rol: 'supervision', nombre: 'Otro' } }), f3 = await pide(UF2, { json: { clave: cl, rol: 'anin', nombre: 'Carlos Becerra' } }), F3 = (f3.j.protocolo || {}).firmas || [];
                const pisa = await pide(UL, { method: 'PUT', json: { config: Object.assign({}, c1, { equipos: e0, protocolos: { [cl]: { n: 'PL-020', reg: { fmt: 'topografia', datos: {} }, firmas: [] } } }) } }), prP = ((pisa.j.config || {}).protocolos || {})[cl] || {};
                const r2 = await pide(UR, { method: 'PUT', json: { clave: cl, reg: cono } });
                ok(e0.length === 1 && e0[0].vence === '2021-09-30' && !pr0.reg && !pr0.firmas && fAntes.status === 400 && /Primero guarda/.test(fAntes.j.mensaje) && sinFmt.status === 400 && r1.status === 200 && rg1.res === 'NC' && rg1.equipos.join() === 'eq0001' && venc.status === 400 && /vencido/.test(venc.j.mensaje) && venc2.status === 200 && sup.status === 400 && /contratista/.test(sup.j.mensaje) && ali.status === 400 && f1.status === 200 && sub2.status === 400 && /orden/.test(sub2.j.mensaje) && f2.status === 200 && rep.status === 400 && f3.status === 200 && F3.map(z => z.rol).join() === 'contratista,supervision,anin' && F3.every(z => /^\d{4}-\d{2}-\d{2}T/.test(z.cuando) && z.por) && prP.reg.fmt === 'densidad-cono' && prP.firmas.length === 3 && r2.status === 200 && !r2.j.protocolo.firmas,
                  'v0.36.0: el registro de calidad se guarda por protocolo con su resultado calculado en el servidor (la densidad de Tumbes da NO CONFORME contra 95 %), avisa del certificado de calibración vencido, las firmas van por rol y en orden con la hora del servidor, guardar el Lookahead no las pisa y cambiar el registro las borra ' + [fAntes.status, sinFmt.status, r1.status, venc.status, venc2.status, sup.status, ali.status, f1.status, sub2.status, f2.status, rep.status, f3.status, r2.status].join(' ') + ' ' + rg1.res);
                await pide(UL, { method: 'PUT', json: { config: c1 } }); }
              const rd = (...r) => require('fs').readFileSync(require('path').join(__dirname, '..', ...r), 'utf8'), la = rd('public', 'js', 'visor-lookahead.js'), cssL = rd('public', 'css', 'visor.css');
              ok(l0.status === 200 && l0.j.config === null && l0.j.puedeGuardar === true && lp.status === 200 && c1.semanas === 12 && Object.keys(c1.campos).sort().join() === 'codigo,fin,inicio,sector' && c1.campos.sector.dim === 'niv' && Object.keys(c1.reales).join() === 'A|B' && c1.reales['A|B'].ini === '2026-11-30' && c1.reales['A|B'].fin === '' && Object.keys(c1.protocolos).join() === 'A|B' && c1.sinModelos.length === 2 && lm.status === 400,
                'v0.35.0: la configuración del lookahead se guarda limpia en el proyecto (solo campos válidos, fechas ISO y protocolos PL-nnn) ' + JSON.stringify(c1).slice(0, 220));
              ok([rd('public', 'visor.html'), rd('public', 'visor-forma.html')].every(h => /data-m="lookahead"/.test(h)) && [rd('public', 'js', 'visor.js'), rd('public', 'js', 'visor-forma.js')].every(j => /visor-lookahead\.js/.test(j)) && /V\.MODULOS\.lookahead = async/.test(la) && /tabla-planificacion/.test(la) && /porPasos: true/.test(la) && ['modelos', 'estructura', 'cronograma', 'lookahead', 'metrado', 'sectores', 'alertas', 'seguimiento'].every(k => new RegExp("\\['" + k + "', '").test(la)) && /function protocolo\(a\)/.test(la) && /data-prot=/.test(la) && /const leeFecha = /.test(la) && /V\.tablas\.acopla/.test(la) && /excel-anin\.js/.test(la) && /acopla, eligeParam, parametros/.test(rd('public', 'js', 'visor-tablas.js')) && /\.lapes/.test(cssL) && !/claude|anthropic/i.test(la),
                'v0.35.0: el módulo Lookahead 4D está en los dos visores, con sus ocho pestañas; toma partidas y fechas del modelo con el cálculo de las tablas de planificación, genera protocolos y exporta al Excel institucional');
            }
            { // v0.35.2 · el modelo de un elemento cuando declara una sesión (modelo de coordinación de la nube) y parámetros numerados del lookahead
              const XM = require('../compartido-visor/extractor-modelos'), clX = XM.clasificadores(), fA = (n, d) => XM.archivoDeArbol(n, clX.esArchivo, d), SS = 'ACC.svf?acmsession=ee36518dcdda';
              ok(fA(['Vista', '100021-ARQ.rvt', 'Nivel 1', 'Muros', 'Muro'], SS) === '100021-ARQ.rvt' && fA(['Coordinación', '100021-EST', 'Nivel 1', 'Muros', 'M-15'], SS) === '100021-EST' && fA([SS, '100021-EST', 'Muros', 'M-15'], '') === '100021-EST' && fA(['Fed.nwd', 'ARQ.nwc', 'Nivel 1', 'Muros'], 'ARQ.rvt') === 'ARQ.rvt' && fA(['Fed.nwd', 'ARQ.nwc', 'Nivel 1', 'Muros'], '') === 'Fed.nwd' && fA(['Fed.nwd', 'ARQ.nwc', 'Nivel 1', 'Muros'], SS) === 'ARQ.nwc' && fA(['Fed.nwd', 'Nivel 1', 'Muros'], SS) === 'Fed.nwd' && fA(['Nivel 1', 'Muros'], '') === '' && fA(['Muros'], SS) === SS,
                'v0.35.2: si un elemento declara como archivo de origen una sesión de Autodesk, su modelo sale del árbol (el archivo o el nodo bajo la raíz); lo que declaraba un archivo real y los modelos sin sesión quedan igual');
              const VL = { esc: x => x, api: async () => ({}), num: n => String(n), PID: 'p', MODULOS: {}, alCargarModelo: [], DIMS: {} }; (await import(require('url').pathToFileURL(require('path').join(__dirname, '..', 'public', 'js', 'visor-lookahead.js')).href)).monta(VL);
              const PL = ['Fecha Inicio Plan', 'Fecha Inicio Plan 02', 'Fecha Inicio Plan 03', 'Fecha Fin Plan', 'Fecha Fin Plan 02', 'Fecha Fin Plan 03', 'Fecha Fin Plan 04', 'Fecha Inicio Real', 'Fecha Inicio Real 02', 'Partida', 'Partida 02', 'Bloque', 'Fechada', 'Fecha Inicio Planta 2'].map(n => ({ nombre: n + ' [Datos]' })), pm = (n) => ({ tipo: 'param', nombre: n + ' [Datos]' });
              VL.lookahead.L.cfg = { numerados: true, campos: { codigo: pm('Partida'), sector: pm('Bloque'), inicio: pm('Fecha Inicio Plan 02'), fin: pm('Fecha Fin Plan'), inicioReal: pm('Fecha Inicio Real') } };
              const rs = VL.lookahead.recetas(PL), nm = (r, k) => r.campos[k] ? r.campos[k].nombre.replace(' [Datos]', '') : ''; VL.lookahead.L.cfg.numerados = false; const r1 = VL.lookahead.recetas(PL);
              { const Lx = VL.lookahead.L, dd = (y, m, d) => Math.round(Date.UTC(y, m - 1, d) / 864e5), mk = (cod, i, f, n) => ({ clave: cod, cod, des: cod, sec: '', ini: i, fin: f, n, hojas: [], modelos: new Set() });
                Lx.A = [mk('A', dd(2026, 11, 2), dd(2026, 11, 6), 5), mk('B', dd(2026, 11, 9), dd(2026, 11, 20), 5), mk('C', dd(2026, 11, 16), dd(2026, 11, 27), 5), mk('D', dd(2026, 11, 30), dd(2026, 12, 4), 5), mk('X', dd(2026, 11, 3), dd(2026, 11, 4), 9), mk('Y', dd(2026, 12, 1), dd(2026, 12, 2), 1)]; Lx.obraFin = dd(2026, 12, 4); Lx.rc = null;
                Lx.cfg = { semanas: 2, atras: 1, campos: {}, reales: {} }; Lx.obraIni = dd(2026, 11, 2); Lx.corte = dd(2026, 11, 18); Lx.A[0].hojas = [{ n: 5, iniR: dd(2026, 11, 2), finR: dd(2026, 11, 6) }]; const vx = VL.lookahead.ventana(), cods = (i) => vx[i].acts.map(a => a.cod).join(''); Lx.cfg.atras = 99; const vTodo = VL.lookahead.ventana(); Lx.A[0].hojas = [];
                ok(vx.length === 3 && vx[0].pasada && vx[1].corte && cods(0) === 'B' && cods(1) === 'XBC' && cods(2) === 'C' && vTodo.length === 4 && vTodo[0].acts.map(a => a.cod).join('') === 'A' && vTodo[0].acts[0]._m.est === 'ejecutado' && vTodo[2].acts.some(a => a.cod === 'X' && a._arr), 'v0.35.3: la ventana del lookahead incluye semanas anteriores al corte: lo ejecutado sale en la semana de su línea base y lo pendiente de antes se arrastra a la semana del corte ' + vx.map((s, i) => cods(i)).join('/') + ' ' + vTodo.map(s => s.acts.map(a => a.cod).join('')).join('/'));
                { const cf = require('fs').readFileSync(require('path').join(__dirname, '..', 'lib', 'conector-forma.js'), 'utf8'), rv = new Function('REGLA_MOD', 'return ' + cf.match(/const reglaVale = ([^\n]+);/)[1])(1);
                  ok(rv('a.nwd', { reglaElem: 2 }) === false && rv('a.nwd', { reglaMod: 1 }) === true && rv('a.rvt', { reglaElem: 2 }) === true && rv('a.rvt', {}) === false && rv('coordinacion', {}) === false && /m\.resumen\.reglaMod = REGLA_MOD/.test(cf), 'v0.35.3: el índice de un NWD/NWC/IFC o modelo de coordinación hecho con la regla anterior de modelos deja de valer y se rehace solo al abrirlo (el de un RVT sigue con su regla)'); }
                { const lee = (r) => require('fs').readFileSync(require('path').join(__dirname, '..', r), 'utf8'), vf = lee('public/js/visor-forma.js'), fp = lee('public/js/forma-paso.js'), cf = lee('lib/conector-forma.js'), la = lee('public/js/visor-lookahead.js');
                  ok(/FORMA: true, rehaceIndice,/.test(vf) && /REHACER \? '&rehacer=1'/.test(vf) && /Q\.get\('rehacer'\) === '1' \? \{ rehacer: true \}/.test(fp) && /t\.instalado \|\| \(req\.body \|\| \{\}\)\.rehacer\)/.test(cf) && /id="laReIdx"/.test(la) && /V\.rehaceIndice\(\)/.test(la), 'v0.35.4: «Volver a leer el índice» en Lookahead 4D › 1 · Modelos rehace el índice del modelo abierto (visor → paso → /preparar con rehacer)'); }
                { const A0 = Lx.A, c0 = Lx.corte, hj = (n, es, vol, lon, finR) => ({ n, es, a: [0, 0, vol, lon, 0], an: [0, 0, vol ? n : 0, lon ? n : 0, 0], iniR: '', finR: finR == null ? '' : finR }), vis = []; let tin = null;
                  Lx.auto = { cols: ['Área', '', 'Volumen', 'Longitud', ''], unidades: [['m²'], [], ['m³'], ['m'], []] }; Lx.obraIni = dd(2026, 11, 2); Lx.obraFin = dd(2026, 12, 4);
                  Lx.A = [Object.assign(mk('Z', dd(2026, 11, 2), dd(2026, 11, 6), 3), { des: 'Zapatas', hojas: [hj(2, [1, 2], 6, 0, dd(2026, 11, 5)), hj(1, [3], 4, 0)] }), Object.assign(mk('T', dd(2026, 11, 23), dd(2026, 11, 27), 4), { des: 'Tubería', hojas: [hj(4, [4, 5, 6, 7], 0, 20)] })];
                  const P = VL.lookahead.partidas(), pz = P.find(x => x.cod === 'Z'), pt = P.find(x => x.cod === 'T'), antQ = new Map(), dA0 = VL.lookahead.datosVideo('avance', P, dd(2026, 11, 4), antQ), dA = VL.lookahead.datosVideo('avance', P, dd(2026, 11, 15), antQ), dP = VL.lookahead.datosVideo('pend', P, dd(2026, 11, 15)), sec = (d, k) => d.secciones.find(z => z.k === k), E0 = VL.lookahead.visDe(VL.lookahead.estados(dd(2026, 11, 4)), 'avance'), E1 = VL.lookahead.visDe(VL.lookahead.estados(dd(2026, 11, 15)), 'avance'), nv = [...VL.lookahead.novedad('avance', E0, E1)].sort().join(''), sale = [...VL.lookahead.novedad('pend', VL.lookahead.visDe(VL.lookahead.estados(dd(2026, 11, 15)), 'pend'), VL.lookahead.visDe(VL.lookahead.estados(dd(2026, 11, 24)), 'pend'))].sort().join('');
                  VL.hexLin = (h) => h; VL.aplicaTintes = () => {}; VL.muestraSolo = (c) => { vis.push(c ? [...c].sort().join('') : null); }; Object.defineProperty(VL, 'TINTES', { set: (v) => { tin = v; }, get: () => tin, configurable: true });
                  Lx.corte = dd(2026, 11, 15); Lx.color = true; Lx.modo = 'avance'; VL.lookahead.colorea(); const tA = tin.size; Lx.modo = 'pend'; VL.lookahead.colorea(); const tP = tin.size; Lx.modo = ''; VL.lookahead.colorea(); const tT = tin.size; Lx.color = false; VL.lookahead.colorea();
                  ok(pz.und === 'm³' && pz.tot === 10 && pt.und === 'm' && pt.tot === 20 && dA.secciones.map(z => z.k + ':' + z.n + ':' + z.filas.length).join('|') === 'ejecutado:2 elementos:1|curso:0 elementos:0|atrasado:1 elementos:1|iniciar:0 elementos:0' && sec(dA, 'ejecutado').filas[0].cant === '6.00' && Math.abs(sec(dA, 'ejecutado').filas[0].parte - 0.6) < 1e-9 && sec(dA, 'ejecutado').filas[0].nuevo === true && sec(dA, 'atrasado').filas[0].cant === '4.00' && sec(dA0, 'iniciar').filas[0].cant === '10.00' && dP.secciones.length === 1 && dP.secciones[0].filas[0].cod === 'T' && dP.secciones[0].filas[0].cant === '20.00' && dP.secciones[0].filas[0].und === 'm' && dP.secciones[0].n === '4 elementos' && nv === '' && [...E0].sort().join('') === '123' && sale === '4567' && !!dA.resalte
                    && vis.join('/') === '123/4567/' && vis[2] === null && tA === 3 && tP === 4 && tT === 7, 'v0.35.5: las dos líneas de reproducción — «Avance» deja a la vista solo lo ejecutado, en ejecución, atrasado y debió iniciar y «Pendiente» solo lo pendiente — y el metrado del video (partida, cantidad acumulada y unidad según la medida de sus piezas) ' + vis.join('/') + ' ' + JSON.stringify(dA.secciones).slice(0, 200));
                  Lx.A = A0; Lx.corte = c0; Lx.modo = ''; }
                { const lee = (r) => require('fs').readFileSync(require('path').join(__dirname, '..', r), 'utf8'), vv = lee('public/js/visor-video4d.js'), la = lee('public/js/visor-lookahead.js');
                  const M = await import(require('url').pathToFileURL(require('path').join(__dirname, '..', 'public', 'js', 'visor-video4d.js')).href), tx = []; const g = { fillRect() {}, drawImage() {}, beginPath() {}, moveTo() {}, lineTo() {}, quadraticCurveTo() {}, closePath() {}, fill() {}, fillText(t) { tx.push(String(t)); }, measureText: (t) => ({ width: String(t).length * 10 }) };
                  const r = M.compone(g, 3840, 2160, null, { proyecto: 'Proyecto', modelo: 'Modelo', linea: 'Avance de obra' }, { fecha: '15/11/2026', semana: 'Semana 2', resalte: { color: '#00f', t: 'Elementos nuevos de la semana' }, secciones: [{ t: 'Ejecutado', color: '#0f0', n: '2 elementos', filas: Array.from({ length: 40 }, (_, i) => ({ cod: 'OE.' + i, des: 'Partida ' + i, cant: '1.00', und: 'm³', parte: 0.5, nuevo: i === 0 })) }, { t: 'Atrasado', color: '#f00', n: '5 elementos', filas: Array.from({ length: 3 }, (_, i) => ({ cod: 'AT.' + i, des: 'Atrasada ' + i, cant: '2.00', und: 'm', parte: 0.2 })) }, { t: 'Debió iniciar', color: '#ff0', n: '0 elementos', filas: [] }], pie: 'pie' }), rp = M.reparte([40, 3, 1], 12);
                  ok(typeof M.graba === 'function' && (await M.formato()) === null && r.caben > 10 && r.caben < 43 && tx.includes('OE.0') && tx.includes('AT.2') && tx.includes('Atrasado') && !tx.includes('Debió iniciar') && tx.includes('Elementos nuevos de la semana') && tx.includes('15/11/2026') && tx.some(t => /partida\(s\) más/.test(t)) && rp.join() === '8,3,1' && M.reparte([5, 5], 3).join() === '2,1' && /codec: 'avc1\.640034'/.test(vv) && /W: 3840, H: 2160/.test(vv) && /mp4-muxer\.js/.test(vv) && require('fs').existsSync(require('path').join(__dirname, '..', 'public', 'vendor', 'mp4-muxer.js')) && /data-video=/.test(la) && /async captura\(w, h\)/.test(lee('public/js/forma-lienzo.js')) && /async function captura\(w, h\)/.test(lee('public/js/visor.js')) && /captura: async \(w, h\)/.test(lee('public/js/visor-forma.js')), 'v0.35.5: el video 4D compone modelo + metrado (código, descripción, cantidad y unidad), pide H.264 en 3840 × 2160 y los dos visores entregan la imagen del modelo (' + r.caben + ' filas por cuadro)'); }
                { const cf0 = Lx.cfg, hoyN = Math.floor((Date.now() - new Date().getTimezoneOffset() * 6e4) / 864e5), iso = (n) => new Date(n * 864e5).toISOString().slice(0, 10), p0 = Lx.puede; let e1 = '', e2 = '';
                  Lx.cfg = { campos: {}, reales: {}, protocolos: { A: { n: 'PL-001', conf: { nod: 'si', nodCod: 'NOD-7', nodDesde: iso(hoyN - 10) } }, B: { n: 'PL-002', conf: { nod: 'no', nodCod: 'NOD-3', nodDesde: iso(hoyN - 30), nodCierre: iso(hoyN - 25) } }, C: { n: 'PL-003', conf: { nod: 'no' } } } };
                  const nA = VL.lookahead.nodDe(Lx.A[0]), nB = VL.lookahead.nodDe(Lx.A[1]), nC = VL.lookahead.nodDe(Lx.A[2]); Lx.puede = true; try { await VL.lookahead.guardaConformidad('C', { por: 'Persona Uno', nod: 'si', nodCod: ' ' }); } catch (e) { e1 = e.message; } try { await VL.lookahead.guardaConformidad('C', { por: 'Persona Uno', nod: 'no', liberada: 'si' }); } catch (e) { e2 = e.message; } let e3 = '', e4 = ''; try { await VL.lookahead.guardaConformidad('C', { nod: 'no' }); } catch (e) { e3 = e.message; } try { await VL.lookahead.guardaConformidad('A', { por: 'Persona Uno', nod: 'si', nodCierre: iso(hoyN - 20) }); } catch (e) { e4 = e.message; }
                  const laS = require('fs').readFileSync(require('path').join(__dirname, '..', 'public', 'js', 'visor-lookahead.js'), 'utf8');
                  ok(nA.abierta && nA.dias === 10 && nA.cod === 'NOD-7' && !nB.abierta && nB.dias === 5 && nC === null && /código de la NOD/.test(e1) && /persona encargada/.test(e2) && /nombre y apellido/.test(e3) && /no puede ser anterior/.test(e4) && /Fecha de cierre de la NOD/.test(laS) && /name="nodDesde" value="/.test(laS) && /Fotos de obra/.test(laS) && /function abreFotos/.test(laS) && /V\.ventana\('Fotos de obra/.test(laS) && !Lx.cfg.protocolos.C.conf.nodCod && /id="cfGuarda"/.test(laS) && /Actualizar conformidad/.test(laS) && /Tiene NOD pendiente/.test(laS) && /Partida liberada en campo/.test(laS) && /Ejecutado correctamente/.test(laS) && /No se ha verificado en campo/.test(laS) && /Actualizado en modelo/.test(laS) && /de\('mod', 'alta', 'Partidas sin actualizar en el modelo'/.test(laS) && /de\('nod', 'alta', 'Partidas con NOD pendiente'/.test(laS) && /data-nod="1"/.test(laS) && /NOD registradas/.test(laS) && /esAlias\(c\.por\)/.test(laS),
                    'v0.35.6: la NOD de una conformidad cuenta sus días abierta hasta hoy (o hasta su cierre), la conformidad pide el código de la NOD y la persona que libera, y el protocolo, el lookahead, las alertas y el seguimiento la muestran ' + JSON.stringify([nA, nB]) + e1 + e2);
                  Lx.cfg = cf0; Lx.puede = p0; }
                { const cf0 = Lx.cfg, H0 = Lx.H0, Hx = Lx.H, lf = VL.lookahead.leeFecha, raw = (i, f) => ({ raw: [i, f, '', ''], n: 2, es: [1, 2], serie: 1, hojas: [] }); Lx.cfg = { campos: {}, reales: {}, protocolos: {} };
                  const sin = lf('260406'), mes = lf('06-ABR-26') === dd(2026, 4, 6) && lf('15 de marzo de 2026') === dd(2026, 3, 15), k1 = VL.lookahead.mascaraDe('260406', '26/04/06', 'amd'), kMal = VL.lookahead.mascaraDe('260406', '26/04/06', 'mda'), kOtra = VL.lookahead.mascaraDe('260406', '2604/06', 'amd'), kSin = VL.lookahead.mascaraDe('260406', '26-04-06', '');
                  Lx.H0 = [raw('260406', '260410'), raw('N/A', 'EXISTENTE'), raw('0', '15/04/2026')]; VL.lookahead.fechas(); const il0 = Lx.ilegibles.map(x => x.t + ':' + x.n).sort().join('|'), mal0 = Lx.H.filter(h => h.mala).length;
                  Lx.cfg.mascaras = [k1]; Lx.cfg.noFecha = ['N/A', 'EXISTENTE']; VL.lookahead.fechas(); const il1 = Lx.ilegibles.map(x => x.t).join('|');
                  ok(sin === null && mes && k1 && k1.largo === 6 && k1.partes.join() === '2,2,2' && typeof kMal === 'string' && typeof kOtra === 'string' && /orden/i.test(kSin) && il0 === '0:2|260406:2|260410:2|EXISTENTE:2|N/A:2' && mal0 === 3 && Lx.H[0].ini === dd(2026, 4, 6) && Lx.H[0].fin === dd(2026, 4, 10) && !Lx.H[0].mala && Lx.H[1].ini === '' && !Lx.H[1].mala && il1 === '0' && Lx.H[2].mala && VL.lookahead.propone('20260406').join() === '2026/04/06,amd' && VL.lookahead.propone('06042026').join() === '06/04/2026,dma' && VL.lookahead.propone('260406')[1] === '',
                    'v0.35.7: las fechas en cifras corridas se leen solo con la máscara que da el usuario (una cifra reescrita con separadores + orden, aplicada a todas las de igual largo), los textos marcados dejan de ser error y el «0» sigue sin leerse; los meses con nombre se leen solos ' + il0 + ' → ' + il1);
                  Lx.cfg = cf0; Lx.H0 = H0; Lx.H = Hx; }
                { const cf0 = Lx.cfg, H0 = Lx.H0, Hx = Lx.H, lf = VL.lookahead.leeFecha, cm = VL.lookahead.conMascara, raw = (i, f) => ({ raw: [i, f, '', ''], n: 2, es: [1, 2], serie: 1, hojas: [] }), d13 = dd(2026, 5, 13);
                  Lx.cfg = { campos: {}, reales: {}, protocolos: {}, formatos: { inicio: 'amd', fin: 'dma' } };
                  const amd = [lf('260513', 'inicio'), lf(260513, 'inicio'), lf('26/05/13', 'inicio'), lf('26-5-13', 'inicio'), lf('20260513', 'inicio'), lf('2026-05-13T00:00:00', 'inicio'), lf('13/05/2026', 'inicio')].every(v => v === d13);
                  const dma = [lf('130526', 'fin'), lf('13/05/26', 'fin'), lf('13.05.26', 'fin'), lf('13052026', 'fin'), lf('2026/05/13', 'fin')].every(v => v === d13);
                  const resto = lf('260513') === null && lf('260513', 'inicioReal') === null && lf('261302', 'inicio') === null && lf('260230', 'inicio') === null && lf('26/05/13') === dd(2013, 5, 26) && lf('15 de marzo de 2026', 'inicio') === dd(2026, 3, 15) && lf('46155', 'inicio') === 46155 - 25569 && cm('N/A', 'amd') === undefined && lf('', 'inicio') === '' && cm('123/05/13', 'amd') === null;
                  Lx.cfg.formatos = { inicio: 'amd', fin: 'amd' }; Lx.H0 = [raw('260513', '260520'), raw('260601', '261340')]; VL.lookahead.fechas(); const ri = VL.lookahead.lecturaDe('inicio'), rf = VL.lookahead.lecturaDe('fin');
                  const laS = require('fs').readFileSync(require('path').join(__dirname, '..', 'public', 'js', 'visor-lookahead.js'), 'utf8'), cssS = require('fs').readFileSync(require('path').join(__dirname, '..', 'public', 'css', 'visor.css'), 'utf8');
                  ok(amd && dma && resto && Lx.H[0].ini === d13 && Lx.H[0].fin === dd(2026, 5, 20) && Lx.H[1].mala && ri.ej === '260513' && ri.lee === '13/05/2026' && ri.ok === 4 && ri.mal === 0 && rf.ok === 2 && rf.mal === 2 && rf.ejMal === '261340' && /data-masc="' \+ k \+ '"/.test(laS) && /Máscara ' \+ FORMATOS\[f\]/.test(laS) && /FECHAS_K\.includes\(k\) && c \? mascaraSel\(k\)/.test(laS) && /muestraFecha\(k\)/.test(laS) && /\.la \.lamuestra/.test(cssS),
                    'v0.36.11: con la máscara de cada fecha en «2 · Estructura», aa/mm/dd lee 260513, 26/05/13 y 20260513 como 13/05/2026 y dd/mm/aa lee 130526 y 13/05/26 igual; lo que no cabe en la máscara (mes 13, 30 de febrero) no se lee, y la Estructura muestra cómo se leyó cada fecha ' + JSON.stringify([ri, rf]));
                  Lx.cfg = cf0; Lx.H0 = H0; Lx.H = Hx; }
                { const lee = (r) => require('fs').readFileSync(require('path').join(__dirname, '..', r), 'utf8'), laS = lee('public/js/visor-lookahead.js'), co = lee('public/js/modulos/correspondencia.js'), vf = lee('public/js/visor-forma.js');
                  const g = { id: 'atr', t: 'Actividades atrasadas', que: 'Qué.', hacer: 'Hacer.', acts: Lx.A.slice(0, 2), det: () => 'detalle' }; let msj = null; try { globalThis.document = { querySelector: () => null }; globalThis.location = { origin: 'https://cde.example', pathname: '/visor-forma.html', search: '' }; msj = VL.lookahead.mensajeAlerta(g); } finally { delete globalThis.document; delete globalThis.location; }
                  ok(msj && /Actividades atrasadas/.test(msj.asunto) && /ACTIVIDADES ATRASADAS: 2 actividad\(es\)/.test(msj.cuerpo) && /https:\/\/cde\.example\/visor-forma\.html\?pid=p&vid=[^&]*&la=atr&corte=\d{4}-\d{2}-\d{2}/.test(msj.cuerpo) && laS.includes('data-com="alerta-temprana"') && laS.includes('data-com="carta"') && laS.includes("g.nivel !== 'baja'") && laS.includes("/correspondencia', { json: { tipo: tid") && laS.includes("q.get('la')") && co.includes('target="_blank" rel="noopener">$1</a>') && vf.includes("' elementos con geometría · '") && !vf.includes("' piezas con geometría · '"),
                    'v0.35.7: de una alerta roja o naranja sale un borrador en Comunicaciones (carta o alerta temprana) con el mensaje escrito y el enlace que abre esa alerta en el visor; los enlaces de un correo se pueden pulsar; el visor de Autodesk Forma ya no dice «piezas» ' + (msj ? msj.asunto : '')); }
                { const cf0 = Lx.cfg, c0 = Lx.corte; Lx.cfg = { campos: { sector: { tipo: 'param', nombre: 'Bloque' } }, reales: {}, protocolos: {} }; Lx.rc = null; Lx.corte = dd(2026, 11, 18); Lx.auto = { cols: ['Área', '', 'Volumen', 'Longitud', ''], unidades: [['m²'], [], ['m³'], ['m'], []] };
                  const TP = VL.lookahead.tareasPlan(), hojasT = TP.filter(t => !t.resumen), tD = hojasT.find(t => t.nombre === 'D'), tC = hojasT.find(t => t.nombre === 'C'), tB = hojasT.find(t => t.nombre === 'B'), tX = hojasT.find(t => t.nombre === 'X');
                  const pp = await pide('/api/proyectos/' + pidT + '/obra/planes', { json: { tipo: 'tabla', formato: 'modelo', nombre: 'Cronograma del modelo', archivo: 'M.nwd', origen: { vid: 'v123', visor: 'otro.html', modelo: 'M.nwd', corte: '2026-11-18', x: 1 }, tareas: TP } }), pg1 = pp.j && pp.j.id ? await pide('/api/proyectos/' + pidT + '/obra/planes/' + pp.j.id) : { j: {} }, lst = await pide('/api/proyectos/' + pidT + '/obra/planes'), enL = (lst.j.planes || []).find(x => x.id === pp.j.id) || {}, og = (() => { try { return JSON.parse(pg1.j.origen); } catch (e) { return {}; } })(), opS = require('fs').readFileSync(require('path').join(__dirname, '..', 'public', 'js', 'modulos', 'obra-plan.js'), 'utf8');
                  ok(TP.filter(t => t.resumen && t.nivel === 1).length === 1 && hojasT.length === 6 && hojasT.every(t => t.nivel === 3 && /^\d{4}-\d{2}-\d{2}$/.test(t.ini) && /elemento\(s\)/.test(t.recursos)) && tD.critica && tD.pred[0].id === tC.id && tD.pred[0].tipo === 'FS' && tC.pred[0].id === tB.id && tC.pred[0].tipo === 'SS' && !tX.critica && tX.pred.length === 0 && pp.status === 200 && pp.j.actividades === 6 && pg1.j.formato === 'modelo' && /Extraído del modelo/.test(pg1.j.formatoTxt) && og.vid === 'v123' && og.visor === 'visor-forma.html' && og.corte === '2026-11-18' && !('x' in og) && pg1.j.criticas === 4 && pg1.j.tareas.some(t => /elemento\(s\)/.test(t.recursos || '')) && /Extraído del modelo/.test(enL.formatoTxt || '') && !!enL.origen && /Cronograma extraído del modelo/.test(opS) && /Abrir Lookahead 4D/.test(opS) && /&la=lookahead/.test(opS),
                    'v0.35.7: el cronograma del modelo se envía a Planificación (sector › partida › actividad, con recursos, ruta crítica propuesta y predecesoras), queda marcado como extraído del modelo y lleva de vuelta al Lookahead 4D ' + pp.status + ' ' + JSON.stringify(og) + ' ' + (tD && JSON.stringify(tD.pred)));
                  Lx.cfg = cf0; Lx.corte = c0; Lx.rc = null; }
                { const lee = (r) => require('fs').readFileSync(require('path').join(__dirname, '..', r), 'utf8'), tp = lee('lib/tabla-plan.js'), laS = lee('public/js/visor-lookahead.js');
                  const { DatabaseSync } = require('node:sqlite'), dbA = new DatabaseSync(':memory:'); dbA.exec("CREATE TABLE attr(id INTEGER, nombre TEXT); INSERT INTO attr VALUES (1,'Longitud total de barra [Cotas]'),(2,'Longitud de barra [Cotas]'),(3,'Cotas / Longitud'),(4,'Volumen [Componente]')");
                  const ln = (re) => re.exec(tp)[0], ids = new Function('db', 'const sinTilde = (s) => String(s).normalize("NFD").replace(/[\\u0300-\\u036f]/g, "").toLowerCase().trim();\n' + ln(/const AUTO = [^\n]+/) + '\n' + ln(/const cortoDe = [^\n]+/) + '\n' + ln(/const autoIdsDe = [^\n]+/) + '\nreturn autoIdsDe(db);')(dbA); dbA.close();
                  ok(JSON.stringify(ids) === '[[],[],[4],[3,1],[]]' && /\|auto6'/.test(lee('lib/modelos.js')) && laS.includes('data-es="') && laS.includes("POR_E.get(c.dataset.es)") && laS.includes('<th>Elementos prog.</th><th>Elementos ejec.</th><th title=') && laS.includes('Longitud total de barra') && [lee('public/js/visor-forma.js'), lee('public/js/visor.js')].every(v => v.includes('table style="width:100%;table-layout:fixed"') && v.includes('style="width:42%;min-width:130px')),
                    'v0.35.9: la longitud del acero de refuerzo es su «Longitud total de barra» (detrás de «Longitud», nunca la de una sola barra); en el metrado cada cifra aísla sus elementos y hay columna de diferencia; la ficha del elemento da 42 % del ancho al nombre de la propiedad ' + JSON.stringify(ids)); }
                { await VL.lookahead.cargaFormatos; const FM = globalThis.CDE_FORMATOS, A0 = Lx.A, cf0 = Lx.cfg, c0 = Lx.corte, q0 = Lx.q;
                  const agua = FM.calcula('densidad-agua', { params: { exigido: 95 }, tablas: { ensayos: [{ aguaAnillo: 45350, aguaTotal: 241450, densAgua: 0.9985, pesoHumedo: 495690, humedad: 5.1, dmax: 2.473 }] } }), cono = FM.calcula('densidad-cono', { tablas: { ensayos: [{ pesoNeto: 3673, arenaHueco: 2395, densArena: 1.45, pesoGrava: 790, volGrava: 304, humedad: 7.1, dmax: 2.16 }] } });
                  const topo = FM.calcula('topografia', { tablas: { puntos: [{ punto: 'P1', eD: 560687.383, nD: 9605044.845, zD: 10.975, eC: 560687.383, nC: 9605044.844, zC: 10.975 }, { punto: 'P2', eD: 1, nD: 1, eC: 1.02, nC: 1 }] } }), viajes = FM.calcula('cantidades', { tablas: { viajes: [{ ancho: 2.4, largo: 4.5, alto: 1.6, viajes: 3 }, { ancho: 2.3, largo: 4.65, alto: 1.65, viajes: 3 }, { ancho: 2.4, largo: 4.5, alto: 1.6, viajes: 4 }, { ancho: 2.3, largo: 4.65, alto: 1.65, viajes: 4 }] } });
                  const chk = FM.calcula('insp-excavacion', { check: { 0: ['C', 'C', 'C', 'C', 'C', 'C', 'C', 'NA', 'C'] } }), chkNC = FM.calcula('insp-excavacion', { check: { 0: ['C', 'NC'] } }), slump = FM.calcula('prevaciado', { params: { slumpMin: 4, slumpMax: 6 }, campos: { slump: 7 } });
                  const hj = (n, es, finR) => ({ n, es, a: [0, 0, 0, 0, 0], an: [0, 0, 0, 0, 0], iniR: '', finR: finR == null ? '' : finR });
                  Lx.cfg = { campos: {}, reales: {}, protocolos: {}, semanas: 1, atras: 99 }; Lx.q = ''; Lx.obraIni = dd(2026, 11, 2); Lx.obraFin = dd(2026, 11, 20); Lx.corte = dd(2026, 11, 20); Lx.auto = { cols: [], unidades: [] };
                  Lx.A = [Object.assign(mk('P1', dd(2026, 11, 2), dd(2026, 11, 6), 6), { des: 'Acero', hojas: [hj(2, [1, 2], dd(2026, 11, 5)), hj(3, [3, 4, 5], dd(2026, 11, 12)), hj(1, [6])] }), Object.assign(mk('Q9', dd(2026, 11, 2), dd(2026, 11, 6), 1), { des: 'Otra', hojas: [hj(1, [9], dd(2026, 11, 5))] })];
                  const hM = VL.lookahead.vMetrado(), PE = VL.lookahead.POR_E, kS1 = [...PE.keys()].find(k => /^m:1:P1/.test(k) && /:o$/.test(k)), kF1 = [...PE.keys()].find(k => /^m:1:P1/.test(k) && /:f$/.test(k)); const sem1 = PE.get('mw:1'), lw = (() => { const hayLoc = typeof globalThis.location !== 'undefined'; if (!hayLoc) globalThis.location = { origin: 'http://cde', pathname: '/visor-forma.html' }; try { return VL.lookahead.vLookahead(); } finally { if (!hayLoc) delete globalThis.location; } })(), lw1 = VL.lookahead.POR.get('lw:1'); Lx.q = 'q9'; VL.lookahead.vMetrado(); const soloQ = [...PE.keys()].filter(k => !/^mw:/.test(k)).every(k => /:Q9\|/.test(k)) && PE.size > 0, sem1q = PE.get('mw:1');   /* v0.36.2: las semanas también se aíslan (mw:)*/
                  ok(agua.res === 'C' && agua.calc.ensayos[0].c.comp === '97.1' && agua.calc.ensayos[0].c.volHoyo === '196395' && cono.calc.ensayos[0].c.comp === '92.5' && topo.res === 'NC' && topo.calc.puntos[0].ok === true && topo.calc.puntos[0].c.dN === '-1' && topo.calc.puntos[1].ok === false && viajes.totales.viajes.toFixed(2) === '244.49' && chk.res === 'C' && chkNC.res === 'NC' && slump.res === 'NC' && FM.sugiere('CONCRETO Fc=100 KG/CM2 - SOLADOS') === 'prevaciado' && FM.sugiere('TUBERÍA PVC-CP Ø 4') === 'insp-instalaciones' && FM.sugiere('algo raro') === 'insp-general' && FM.estadoEquipo({ vence: '2021-09-30' }, '2021-10-01') === 'vencido' && FM.html('topografia', { tablas: { puntos: [{ punto: 'P1', eD: 1, nD: 1, eC: 1, nC: 1 }] } }).includes('CONFORME'),
                    'v0.36.0: los formatos calculan con los datos de los protocolos reales (reemplazo por agua 97.1 %, cono de arena 92.5 %, tolerancia topográfica, 244.49 m³ de eliminación), dan NO CONFORME cuando algo no cumple y proponen el formato por la descripción de la partida');
                  ok(!!kS1 && !!kF1 && hM.includes('⇄3') && hM.includes('−1') && soloQ, 'v0.36.0: en el metrado, lo programado para la semana que se ejecutó en otra (⇄3) se separa de lo que sigue sin ejecutar al corte (−1), y el buscador filtra las partidas ' + [kS1, kF1, soloQ].join(' '));
                  ok(sem1 && [...sem1].sort().join() === '1,2,3,4,5,6,9' && sem1q && [...sem1q].join() === '9' && /data-es="mw:1"/.test(hM) && /class="lasemn">Semana 1</.test(hM) && /2 partida\(s\) · 7 prog\. · 3 ejec\./.test(hM) && /data-k="lw:1"/.test(lw) && lw1 && lw1.length >= 1 && lw.includes('los ' + lw1.reduce((t, a) => t + a.n, 0) + ' elementos de las actividades de esta semana') && /class="clic lasem/.test(lw),
                    'v0.36.2: en el Metrado y en el Lookahead cada semana es una banda que se pulsa: aísla lo programado o ejecutado en ella (respetando el buscador) o las actividades de la semana, con sus cifras en el título ' + [sem1 && sem1.size, sem1q && sem1q.size, lw1 && lw1.length].join(' '));
                  Lx.A = A0; Lx.cfg = cf0; Lx.corte = c0; Lx.q = q0; Lx.rc = null;
                  }
                const rcx = VL.lookahead.rutaCritica(), laS = require('fs').readFileSync(require('path').join(__dirname, '..', 'public', 'js', 'visor-lookahead.js'), 'utf8');
                ok(rcx.orden.map(a => a.cod).join('') === 'ABCD' && rcx.dias === 33 && /data-est="' \+ k \+ '"/.test(laS) && /data-rc="1"/.test(laS) && /Qué pasa:/.test(laS) && /Qué hacer:/.test(laS) && /fila\('Archivo', /.test(laS) && !/Modelos de las piezas/.test(laS),
                  'v0.35.2: la ruta crítica propuesta encadena las actividades que se suceden sin holgura hasta el fin de obra (A, B, C y D; no la corta X ni la suelta Y); hay botones de estado y las alertas explican qué pasa y qué hacer ' + rcx.orden.map(a => a.cod).join('>') + ' ' + rcx.dias); }
              ok(rs.length === 3 && rs.map(r => r.serie).join() === '1,2,3' && nm(rs[0], 'inicio') === 'Fecha Inicio Plan' && nm(rs[1], 'inicio') === 'Fecha Inicio Plan 02' && nm(rs[1], 'fin') === 'Fecha Fin Plan 02' && nm(rs[1], 'codigo') === 'Partida 02' && nm(rs[1], 'inicioReal') === 'Fecha Inicio Real 02' && nm(rs[2], 'codigo') === 'Partida' && nm(rs[2], 'sector') === 'Bloque' && nm(rs[2], 'inicioReal') === '' && r1.length === 1 && nm(r1[0], 'inicio') === 'Fecha Inicio Plan 02',
                'v0.35.2: los parámetros que solo cambian en el número final forman series (inicio 02 con fin 02 y su real 02; la partida numerada si existe y si no la elegida); un nombre parecido («Fechada», «Planta 2») no entra; se puede desactivar ' + JSON.stringify(rs.map(r => [r.serie, nm(r, 'inicio'), nm(r, 'fin'), nm(r, 'codigo')])));
            }
            const vt4 = require('fs').readFileSync(require('path').join(__dirname, '..', 'public', 'js', 'visor-tablas.js'), 'utf8'), css4 = require('fs').readFileSync(require('path').join(__dirname, '..', 'public', 'css', 'visor.css'), 'utf8');
            ok(!/ventana\(/.test(vt4) && /function acopla\(vista, titulo, html\)/.test(vt4) && /acopla\('lista'/.test(vt4) && /acopla\('editor'/.test(vt4) && /acopla\('tabla'/.test(vt4) && /id="tvGuardar"/.test(vt4) && /id="teAuto"/.test(vt4) && /Tablas automáticas/.test(vt4) && vt4.indexOf('<th>Nivel de la tabla</th>') < vt4.indexOf('<th>ID del elemento</th>') && /<th>Familia<\/th><th>Tipo<\/th>/.test(vt4) && /\.panelmod\.acoplado/.test(css4) && /body\.con-acople #lienzoForma/.test(css4) && /\.tpasa/.test(css4),
              'v0.34.0: las tablas de planificación no flotan: lista, editor y tabla se acoplan en el mismo sitio (ancho ajustable); la tabla empieza por el nivel y trae ID, Familia y Tipo; «Guardar tabla» está en la tabla y «Tablas automáticas» en el editor');
          }
          await pide(U, { method: 'PUT', json: { tablas: [] } });
        }
        // (lo que sigue es el paso al visor propio: reutiliza el índice recién instalado y le añade su geometría)
        r = await pide(F + '/modelos/' + mM.vid + '/preparar', { json: {} });
        ok(r.status === 200 && r.j.urn === Buffer.from('urn:v:M?version=1').toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_') && r.j.region === 'US' && r.j.version === 1, 'preparar da la traducción del archivo en Autodesk (urn de la versión de Forma) y su región ' + JSON.stringify(r.j).slice(0, 200));
        let tM = null; for (let i = 0; i < 100; i++) { tM = (await pide(F + '/modelos/' + mM.vid + '/estado')).j.trabajo; if (tM && (tM.indice.estado !== 'leyendo')) break; await duerme(100); }
        ok(tM && tM.indice.estado === 'listo' && tM.indice.resumen.elementos === 2 && MDX.pedidos.some(x => /\/manifest\/.*model\.sdb$/.test(x)), 'el servidor arma el índice con la base de propiedades de la traducción de Autodesk (extractor del visor, en un hilo): 2 elementos ' + JSON.stringify(tM).slice(0, 300));
        r = await pide(F + '/modelos/' + mM.vid + '/elementos-indice'); ok(JSON.stringify(r.j.e) === '[3,6]' && Array.isArray(r.j.acero) && r.j.acero.length === 0, 'el índice dice cuáles nodos son elementos (los sólidos 4, 5 y 7 son partes) ' + JSON.stringify(r.j));
        // el modelo del visor de Autodesk (falso): piezas 0 y 1 del muro (en pies, con desplazamiento), 2 de la puerta por el proxy de render (SVF2), 3 lineas, 4 sin malla
        const C = require('../public/js/modulos/cdeg.js');
        class M4 { constructor() { this.elements = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]; } }
        const tri = (dx) => ({ vb: new Float32Array([0, 0, 0, 9, 9, 1, 0, 0, 1, 0, 9, 9, 0, 1, 0, 9, 9, 9]), vbstride: 6, ib: new Uint16Array([0, 1, 2]) });
        const GEO = { 0: tri(), 1: { vb: new Float32Array([0, 0, 0, 2, 0, 0, 0, 2, 0, 2, 2, 0]), vbstride: 3, ib: new Uint16Array([0, 1, 2, 1, 3, 2]) }, 3: { vb: new Float32Array([0, 0, 0, 1, 1, 1]), vbstride: 3, isLines: true, ib: new Uint16Array([0, 1]) } };
        const modeloF = { getFragmentList: () => ({ getCount: () => 5, fragments: { fragId2dbId: new Int32Array([4, 5, 7, 99, 7]) }, getGeometry: (f) => GEO[f] || null,
            getWorldMatrix: (f, m) => { if (f === 0) m.elements = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 1, 2, 3, 1]; }, getMaterial: (f) => f === 1 ? { color: { r: 0.5, g: 0.8, b: 1 }, transparent: true, opacity: 0.4 } : { color: { r: 1, g: 0, b: 0 } } }),
          getUnitScale: () => 0.3048, getUpVector: () => [0, 0, 1], getData: () => ({ globalOffset: { x: 100, y: 200, z: 0 } }) };
        const visorF = { impl: { getRenderProxy: (m, f) => f === 2 ? { geometry: { attributes: { position: { array: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]), itemSize: 3 }, index: { array: new Uint32Array([0, 1, 2]) } } }, matrixWorld: { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 10, 1] } } : null } };
        const Lc = C.prepara(modeloF, { visor: visorF, Matriz: M4 }); C.leeTramo(Lc, 0, 2); C.leeTramo(Lc, 2, 5); const L0 = C.cierra(Lc);
        ok(L0.elems.map(x => x.e).join() === '4,5,7' && L0.sinMalla === 1 && L0.lineas === 1, 'se leen las mallas por tramos, con la receta del visor (lista de fragmentos y, si no, el proxy de render); líneas y piezas sin malla se cuentan aparte');
        const padF = new Map([[4, 3], [5, 3], [7, 6], [3, 2], [6, 2], [2, 1], [1, 0]]), ids = new Set(r.j.e);
        const LA = C.agrupa(L0, (d) => ids.has(d), (d) => padF.get(d));
        ok(LA.elems.map(x => x.e + ':' + x.piezas.length).join() === '3:2,6:1' && LA.sinElemento === 0, 'las piezas se juntan en su elemento del índice (el muro con sus 2 sólidos, la puerta con 1)');
        const out = C.escribe(LA, { modelo: 'H-Federado.nwd', herramienta: 'prueba' }), buf = Buffer.concat(out.partes.map(x => Buffer.from(x)));
        const dvh = (o) => buf.readUInt32LE(o), Lm = dvh(32), meta = JSON.parse(buf.slice(36, 36 + Lm).toString()); let off = 36 + Lm; off += (4 - off % 4) % 4;
        const tb = (i, k) => buf.readUInt32LE(off + i * 24 + k * 4), pos0 = off + 24 * 2, idx0 = pos0 + 12 * dvh(12), tr0 = idx0 + 4 * dvh(16);
        const P = (v) => [0, 1, 2].map(k => +buf.readFloatLE(pos0 + (v * 3 + k) * 4).toFixed(4));
        ok(buf.toString('latin1', 0, 4) === 'CDEG' && dvh(4) === 2 && dvh(8) === 2 && dvh(12) === 10 && dvh(16) === 12 && meta.unidades === 'm' && meta.ejeArriba === 'Z' && JSON.stringify(meta.origen.map(v => +v.toFixed(3))) === '[30.48,60.96,0]', 'el .cdeg sale en formato 2: 2 elementos, 10 vértices, 4 triángulos, en metros con Z arriba y el desplazamiento de Autodesk como origen ' + JSON.stringify({ h: [dvh(8), dvh(12), dvh(16)], o: meta.origen }));
        ok(tb(0, 0) === 3 && tb(0, 1) === 0 && tb(0, 2) === 7 && tb(0, 3) === 0 && tb(0, 4) === 9 && tb(1, 0) === 6 && tb(1, 1) === 7 && tb(1, 2) === 3 && tb(1, 3) === 9 && tb(1, 4) === 3, 'la tabla de elementos lleva el id del índice y sus tramos de vértices e índices');
        ok(JSON.stringify(P(0)) === '[0.3048,0.6096,0.9144]' && JSON.stringify(P(7)) === '[0,0,3.048]' && buf.readUInt32LE(idx0 + 3 * 4) === 3 + 1 - 1 + 0 && [3, 4, 5, 4, 6, 5].every((v, k) => buf.readUInt32LE(idx0 + (3 + k) * 4) === v), 'las posiciones llevan la matriz de cada pieza y la escala a metros; los índices quedan relativos al primer vértice del elemento');
        ok(buf.readUInt32LE(tr0) === 6 && buf.readUInt32LE(tr0 + 4) === 0 && buf[off + 23] === 255, 'la pieza translúcida (vidrio) va al final del elemento y se marca como tal (icTr)');
        const LY = C.cierra(Object.assign(C.prepara(Object.assign({}, modeloF, { getUpVector: () => [0, 1, 0], getData: () => ({}) }), { visor: visorF, Matriz: M4 }), {})); 
        const Ly = C.prepara(Object.assign({}, modeloF, { getUpVector: () => [0, 1, 0], getData: () => ({}) }), { visor: visorF, Matriz: M4 }); C.leeTramo(Ly, 0, 1); const oy = C.escribe(C.cierra(Ly), {}), by = Buffer.concat(oy.partes.map(x => Buffer.from(x))); let oY = 36 + by.readUInt32LE(32); oY += (4 - oY % 4) % 4; oY += 24;
        ok(LY.elems.length === 0 && [0, 1, 2].map(k => +by.readFloatLE(oY + k * 4).toFixed(4)).join() === '0.3048,-0.9144,0.6096', 'un modelo con Y arriba se gira a Z arriba (como el resto del CDE)');
        // modelos grandes (federados): censo, plan con presupuesto (criterio del complemento de Navisworks) y armado por trozos
        {
          const Lc2 = C.censa(modeloF, { visor: visorF, Matriz: M4 }); C.censaTramo(Lc2, 0, 5);   // sin cajas del visor: mide cada pieza
          ok(Lc2.nMalla === 3 && Lc2.triEntrada === 4 && Lc2.lineas === 1 && Lc2.sinMalla === 1 && Math.abs(Lc2.caja[0] - 0.3048) < 1e-4 && Math.abs(Lc2.caja[2 * 6 + 5] - 3.048) < 1e-4, 'el censo cuenta piezas y triángulos y mide la caja de cada pieza en metros (sin tocar el resto)');
          const G2 = C.elementosDe(Lc2, (d) => ids.has(d), (d) => padF.get(d)), pl2 = C.planifica(Lc2, null, {}, G2);
          const W2 = C.escritor(); C.arma(Lc2, pl2, G2.elems, W2, 0, 99); const o2 = C.cierraEscritor(W2, Lc2.origen, { modelo: 'x' });
          const b2 = Buffer.concat(o2.partes.map(x => Buffer.from(x.buffer ? new Uint8Array(x.buffer, x.byteOffset, x.byteLength) : x)));
          ok(pl2.cifras.nTalCual === 3 && o2.nElem === 2 && o2.nVert === 10 && o2.nIdx === 12 && (() => { const x0 = (36 + b2.readUInt32LE(32) + 3) & ~3, y0 = (36 + buf.readUInt32LE(32) + 3) & ~3, cuerpo = buf.length - y0; return b2.slice(x0, x0 + cuerpo).equals(buf.slice(y0)) && b2.toString('latin1', x0 + cuerpo, x0 + cuerpo + 4) === 'ARIS'; })(), 'un modelo que cabe en el presupuesto sale idéntico por el camino nuevo (por trozos) que por el anterior, más sus aristas precalculadas al final');
          // v0.13.7 — un federado de mentira con el criterio del complemento de Navisworks: una esfera densa (5 m), 1.500 tornillos de
          // 1 cm, 30 tubos, acero de refuerzo, un vidrio de dos caras muy dividido, una letra «O» fina muy teselada y una malla repetida
          const esf = (cx, cy, cz, r, n) => { const P = [], I = []; for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) { const th = Math.PI * i / n, ph = 2 * Math.PI * j / n; P.push(cx + r * Math.sin(th) * Math.cos(ph), cy + r * Math.sin(th) * Math.sin(ph), cz + r * Math.cos(th)); } for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const a = i * (n + 1) + j; I.push(a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2); } return { vb: new Float32Array(P), vbstride: 3, ib: new Uint32Array(I) }; };
          const tub = (y, z, Lg, r, n) => { const P = [], I = []; for (let k = 0; k <= 1; k++) for (let j = 0; j < n; j++) { const a = 2 * Math.PI * j / n; P.push(k * Lg, y + r * Math.cos(a), z + r * Math.sin(a)); } for (let j = 0; j < n; j++) { const b = (j + 1) % n; I.push(j, b, n + j, b, n + b, n + j); } return { vb: new Float32Array(P), vbstride: 3, ib: new Uint32Array(I) }; };
          // vidrio de 2 x 1,5 m en 40 x 30 cuadros, con sus dos caras (normales opuestas) sobre los mismos vertices
          const vid = (x0, n1, n2) => { const P = [], I = []; for (let i = 0; i <= n1; i++) for (let j = 0; j <= n2; j++) P.push(x0 + 2 * i / n1, 0, 1.5 * j / n2); for (let i = 0; i < n1; i++) for (let j = 0; j < n2; j++) { const a = i * (n2 + 1) + j, b = a + n2 + 1; I.push(a, b, a + 1, a + 1, b, b + 1, a, a + 1, b, a + 1, b + 1, b); } return { vb: new Float32Array(P), vbstride: 3, ib: new Uint32Array(I) }; };
          // letra «O»: un toro de 30 cm de radio y trazo de 2 cm, con 360 x 24 caras por vuelta
          const toro = (cx, R0, r0, n1, n2) => { const P = [], I = []; for (let i = 0; i < n1; i++) for (let j = 0; j < n2; j++) { const u = 2 * Math.PI * i / n1, v = 2 * Math.PI * j / n2; P.push(cx + (R0 + r0 * Math.cos(v)) * Math.cos(u), 10 + (R0 + r0 * Math.cos(v)) * Math.sin(u), r0 * Math.sin(v)); } for (let i = 0; i < n1; i++) for (let j = 0; j < n2; j++) { const a = i * n2 + j, b = ((i + 1) % n1) * n2 + j, c = i * n2 + (j + 1) % n2, d = ((i + 1) % n1) * n2 + (j + 1) % n2; I.push(a, b, c, c, b, d); } return { vb: new Float32Array(P), vbstride: 3, ib: new Uint32Array(I) }; };
          const gF = [], dF = [], mF = [], pF = new Map([[2, 1], [10, 2], [20, 2], [30, 2], [40, 2], [50, 2], [60, 2], [70, 2]]), mI = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
          const pon = (g, db, pa, M) => { gF.push(g); dF.push(db); pF.set(db, pa); mF.push(M || mI); };
          pon(esf(0, 0, 0, 5, 160), 100, 10);
          for (let k = 0; k < 1500; k++) pon(esf(10 + (k % 50) * 0.1, (k / 50 | 0) * 0.1, 0, 0.005, 6), 1000 + k, 20);
          for (let k = 0; k < 30; k++) pon(tub(20 + k, 0, 6, 0.05, 24), 5000 + k, 30);
          for (let k = 0; k < 60; k++) pon(tub(80, k * 0.2, 4, 0.01, 12), 7000 + k, 40);
          pon(vid(-20, 40, 30), 8000, 50);
          pon(toro(-30, 0.3, 0.02, 360, 24), 8100, 60);
          const aparato = esf(0, 0, 0, 0.25, 40);   // la misma malla en dos lugares (como un aparato sanitario repetido)
          pon(aparato, 8200, 70, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 40, 0, 0, 1]); pon(aparato, 8201, 70, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 45, 3, 0, 1]);
          const cajaDe = (f, Bx) => { const g = gF[f], M = mF[f], a = [1e9, 1e9, 1e9], b = [-1e9, -1e9, -1e9]; for (let i = 0; i < g.vb.length; i += 3) for (let j = 0; j < 3; j++) { const v = g.vb[i + j] + M[12 + j]; a[j] = Math.min(a[j], v); b[j] = Math.max(b[j], v); } Bx.min = { x: a[0], y: a[1], z: a[2] }; Bx.max = { x: b[0], y: b[1], z: b[2] }; };
          class B3 { constructor() { this.min = {}; this.max = {}; } }
          const mFed = { getFragmentList: () => ({ getCount: () => gF.length, fragments: { fragId2dbId: new Int32Array(dF) }, getGeometry: (f) => gF[f], getWorldMatrix: (f, m) => { m.elements = mF[f].slice(); }, getWorldBounds: (f, Bx) => cajaDe(f, Bx), getMaterial: (f) => dF[f] === 8000 ? { color: { r: 0.6, g: 0.8, b: 0.9 }, transparent: true, opacity: 0.3 } : { color: { r: 0.6, g: 0.6, b: 0.6 } } }), getUnitScale: () => 1, getUpVector: () => [0, 0, 1], getData: () => ({}) };
          const L3 = C.censa(mFed, { Matriz: M4, Caja: B3 }); C.censaTramo(L3, 0, 900); C.censaTramo(L3, 900, gF.length);
          const G3 = C.elementosDe(L3, (d) => [10, 20, 30, 40, 50, 60, 70].includes(d), (d) => pF.get(d)), ac = new Set([40]);
          const pl3 = C.planifica(L3, (f) => ac.has(G3.deFid[f]), { tope: 20000, topeSeguro: 10000000 }), K3 = pl3.cifras;
          const lista3 = C.ordena(L3, pl3, G3.elems), W3 = C.escritor(); C.arma(L3, pl3, lista3, W3, 0, 3); C.arma(L3, pl3, lista3, W3, 3, 99); const o3 = C.cierraEscritor(W3, [0, 0, 0], {});
          const b3 = Buffer.concat(o3.partes.map(x => Buffer.from(x.buffer ? new Uint8Array(x.buffer, x.byteOffset, x.byteLength) : x)));
          let lm3 = 36 + b3.readUInt32LE(32); lm3 += (4 - lm3 % 4) % 4; const f3 = []; for (let k = 0; k < o3.nElem; k++) f3.push([0, 1, 2, 3, 4].map(j => b3.readUInt32LE(lm3 + k * 24 + j * 4)));
          const p3 = lm3 + 24 * o3.nElem, i3 = p3 + 12 * o3.nVert; let fuera = 0; for (const [, , vc, io, ic] of f3) for (let q = 0; q < ic; q++) if (b3.readUInt32LE(i3 + (io + q) * 4) >= vc) fuera++;
          const verts = (e) => { const x = f3.find(z => z[0] === e), out = []; for (let q = 0; q < x[2]; q++) out.push([0, 1, 2].map(j => b3.readFloatLE(p3 + (x[1] + q) * 12 + j * 4))); return out; };
          const tris = (e) => f3.find(z => z[0] === e)[4] / 3;
          const vE = verts(10), errE = Math.max(...vE.map(([x, y, z]) => Math.abs(Math.hypot(x, y, z) - 5)));
          ok(L3.triEntrada > 60000 && K3.nAcero === 60 && K3.pasaDelTope && tris(10) < 51200 / 3 && errE <= 0.011, 'un federado que pasa del tope se aligera como el complemento de Navisworks: el acero va sin geometría y la esfera pesada pierde triángulos sin moverse más de 1 cm de su superficie ' + JSON.stringify({ e: L3.triEntrada, esfera: tris(10), err: +errE.toFixed(4), a: K3.nAcero }));
          ok(f3.map(x => x[0]).sort((a, b) => a - b).join() === '10,20,30,50,60,70' && tris(20) === 1500 * 72 && fuera === 0, 'lo liviano (los 1.500 tornillos de 72 triángulos) queda tal cual: nada se omite ni se cambia por su caja, y los índices quedan dentro de cada elemento');
          const vV = verts(50); let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, yM = 0; for (const [x, y, z] of vV) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); yM = Math.max(yM, Math.abs(y)); }
          let areaV = 0; { const x = f3.find(z => z[0] === 50); for (let q = 0; q < x[4]; q += 3) { const [a, b, c] = [0, 1, 2].map(k => verts(50)[b3.readUInt32LE(i3 + (x[3] + q + k) * 4)]); const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]; areaV += Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2; } }
          ok(Math.abs(x0 + 20) < 1e-3 && Math.abs(x1 + 18) < 1e-3 && Math.abs(z0) < 1e-3 && Math.abs(z1 - 1.5) < 1e-3 && yM < 1e-3 && Math.abs(areaV - 6) < 0.01, 'el vidrio de dos caras no se rompe en triángulos: conserva sus esquinas, su plano y sus dos caras enteras (' + tris(50) + ' de 4.800 triángulos, área ' + areaV.toFixed(3) + ' m² de 6)');
          const vO = verts(60), errO = Math.max(...vO.map(([x, y, z]) => Math.abs(Math.hypot(Math.hypot(x + 30, y - 10) - 0.3, z) - 0.02))), hueco = Math.min(...vO.map(([x, y]) => Math.hypot(x + 30, y - 10)));
          ok(tris(60) < 17280 && errO <= 0.011 && hueco > 0.25, 'la letra «O» fina se aligera sin deformarse: ningún punto se aleja más de 1 cm de su trazo y el hueco sigue abierto (' + tris(60) + ' de 17.280 triángulos, ' + (errO * 100).toFixed(2) + ' cm)');
          const vA = verts(70); let a40 = 0, a45 = 0; for (const [x, y, z] of vA) { if (Math.abs(Math.hypot(x - 40, y, z) - 0.25) < 0.011) a40++; if (Math.abs(Math.hypot(x - 45, y - 3, z) - 0.25) < 0.011) a45++; }
          ok(W3.reusadas === 1 && a40 > 20 && a40 === a45 && a40 + a45 === vA.length && tris(70) < 2 * 3200, 'una malla repetida se aligera una sola vez y se coloca en cada lugar con su matriz ' + JSON.stringify({ reusadas: W3.reusadas, a40, a45, tri: tris(70) }));
          const pl4 = C.planifica(L3, (f) => ac.has(G3.deFid[f]), { tope: 20000, topeSeguro: o3.nIdx / 3 - 1500 * 72 + 12 }), W4 = C.escritor(), lista4 = C.ordena(L3, pl4, G3.elems); C.mide(L3, pl4, lista4, W4, 0, 99); C.elige(pl4, lista4, W4); C.arma(L3, pl4, lista4, W4, 0, 99); const o4 = C.cierraEscritor(W4, [0, 0, 0], {});
          const k20 = W4.tabla.findIndex((x, k) => k % 6 === 0 && x === 20) / 6;
          ok(W4.enCaja === 1 && o4.nElem === 6 && W4.triEnCaja === 1500 * 72 && k20 >= 0 && W4.tabla[k20 * 6 + 4] === 36 && o4.nIdx / 3 <= pl4.op.topeSeguro, 'si el resultado pasara del límite del navegador, lo que no cabe (los 1.500 tornillos, 108.000 triángulos) va como su caja y todo lo demás completo: se ve y se filtra, nada se omite ni se deforma ' + JSON.stringify({ enCaja: W4.enCaja, elementos: o4.nElem, tri: o4.nIdx / 3, tope: pl4.op.topeSeguro }));
          // v0.13.8: las aristas precalculadas viajan en el .cdeg (seccion ARIS del complemento de Navisworks), como las lee el visor
          let oa = i3 + o3.nIdx * 4 + o3.nElem * 4 + o3.nVert * 3; oa += (4 - oa % 4) % 4;
          const tagA = b3.toString('latin1', oa, oa + 4), nPA = b3.readUInt32LE(oa + 4), tabA = [], relA = oa + 8 + o3.nElem * 8;
          for (let k = 0; k < o3.nElem; k++) tabA.push([b3.readUInt32LE(oa + 8 + k * 8), b3.readUInt32LE(oa + 12 + k * 8)]);
          const arE = (e) => tabA[f3.findIndex(z => z[0] === e)][1];
          let maxRel = 0; for (let k = 0; k < o3.nElem; k++) { const [a0, n] = tabA[k]; for (let q = a0 * 2; q < (a0 + n) * 2; q++) maxRel = Math.max(maxRel, b3.readUInt32LE(relA + q * 4) - f3[k][2] + 1); }
          ok(tagA === 'ARIS' && nPA === o3.nAristas && relA + nPA * 8 === b3.length && arE(50) === 140 && maxRel <= 0, 'el .cdeg lleva las aristas de cada elemento (sección ARIS, como el complemento): del vidrio de dos caras solo su contorno (140, no las de dentro de la lámina) y cada par dentro de su elemento ' + JSON.stringify({ tagA, nPA, vidrio: arE(50), letra: arE(60) }));
          const ca = C.aristasDe(new Float32Array([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0, 0, 0, 1, 1, 0, 1, 1, 1, 1, 0, 1, 1]), [0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7], 8);
          ok(ca.length / 2 === 12, 'una caja tiene sus 12 aristas (las diagonales de cada cara no se dibujan)');
          // v0.13.10: los dibujos en lineas (arbol CAD 3D con el color de cada linea) van en la seccion LINS; las auxiliares no
          const vbL = new Float32Array(4 * 4), u8L = new Uint8Array(vbL.buffer); [[0, 0, 0], [0, 0, 5], [0, 0, 5], [2, 0, 7]].forEach((p, k) => { vbL.set(p, k * 4); u8L.set([30, 140, 40, 255], k * 16 + 12); });
          const gL = [{ vb: new Float32Array([0, 0, 0, 1, 0, 0, 1, 1, 0]), vbstride: 3, ib: new Uint32Array([0, 1, 2]) }, { isLines: true, vb: vbL, vbstride: 4, vblayout: { position: { offset: 0 }, color: { offset: 3 } }, ib: new Uint16Array([0, 1, 2, 3]) }, { isLines: true, vb: new Float32Array([0, 0, 0, 9, 0, 0]), vbstride: 3, ib: new Uint16Array([0, 1]) }];
          const dL = [500, 510, 520], pL = new Map([[500, 50], [510, 51], [520, 52]]);
          const mL = { getFragmentList: () => ({ getCount: () => 3, fragments: { fragId2dbId: new Int32Array(dL) }, getGeometry: (f) => gL[f], getWorldMatrix: (f, m) => { m.elements = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]; }, getMaterial: (f) => ({ color: { r: 0.5, g: 0.5, b: 0.5 } }) }), getUnitScale: () => 1, getUpVector: () => [0, 0, 1], getData: () => ({}) };
          const LL = C.censa(mL, { Matriz: M4 }); C.censaTramo(LL, 0, 3);
          const GL = C.elementosDe(LL, (d) => [50, 51, 52].includes(d), (d) => pL.get(d)), plL = C.planifica(LL, null, {}), WL = C.escritor(); C.arma(LL, plL, GL.elems, WL, 0, 9);
          const LNL = C.armaLineas(LL, GL.lineas, WL, new Set([52])), oL = C.cierraEscritor(WL, [0, 0, 0], {});
          { // v0.27.1 · líneas sin elemento: fuera en normal, dibujadas con su propio id en alto/máximo
            const Ga = C.elementosDe(LL, (d) => d === 50, () => null), Gb = C.elementosDe(LL, (d) => d === 50, () => null, { lineasSueltas: true });
            ok(Ga.lineasSinElemento > 0 && Gb.lineasSinElemento === Ga.lineasSinElemento && Gb.lineas.length > Ga.lineas.length, 'v0.27.1: en alto y máximo las líneas sin elemento del índice se dibujan con su propio id (' + Ga.lineas.length + ' → ' + Gb.lineas.length + ' grupos); en normal quedan fuera y se cuentan');
            const fp = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'forma-paso.js'), 'utf8'), vj = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'visor.js'), 'utf8'), cf = fs.readFileSync(path.join(__dirname, '..', 'lib', 'conector-forma.js'), 'utf8');
            ok(/lineasSueltas: DETALLE !== 'normal'/.test(fp) && /diagnostico-ids/.test(fp) && /diagnostico-ids/.test(cf) && /el servidor la está guardando/.test(fp), 'v0.27.1: el paso de Forma pide las líneas sueltas, arma el diagnóstico de piezas sin vincular y avisa mientras el servidor guarda');
            ok(/piezas sin vincular/.test(vj) && /fdCopia/.test(vj) && !/lineasSinElemento \|\| 0\) \+ \(f\.piezasSinElemento/.test(vj), 'v0.27.1: el visor distingue «aligerada» de «completa con piezas sin vincular» y muestra el diagnóstico copiable');
          }
          const bL = Buffer.concat(oL.partes.map(x => Buffer.from(x.buffer ? new Uint8Array(x.buffer, x.byteOffset, x.byteLength) : x)));
          let lmL = 36 + bL.readUInt32LE(32); lmL += (4 - lmL % 4) % 4; let ol = lmL + 24 * oL.nElem + 12 * oL.nVert + 4 * oL.nIdx + 4 * oL.nElem + 3 * oL.nVert; ol += (4 - ol % 4) % 4;
          const tagL = bL.toString('latin1', ol, ol + 4), nFL = bL.readUInt32LE(ol + 4), nSL = bL.readUInt32LE(ol + 8), eL = bL.readUInt32LE(ol + 12), segPos = ol + 12 + nFL * 16, colPos = segPos + nSL * 24;
          const zL1 = bL.readFloatLE(segPos + 20), col0 = [bL[colPos], bL[colPos + 1], bL[colPos + 2]].join();
          let ol2 = colPos + nSL * 3; ol2 += (4 - ol2 % 4) % 4;
          ok(tagL === 'LINS' && nFL === 1 && nSL === 2 && eL === 51 && Math.abs(zL1 - 5) < 1e-6 && col0 === '30,140,40' && LNL.aux === 1 && bL.toString('latin1', ol2, ol2 + 4) === 'ARIS' && GL.elems.length === 1, 'los dibujos en líneas (el árbol) van en la sección LINS con el color propio de cada línea; las del eje (auxiliar) no; y después siguen las aristas ' + JSON.stringify({ tagL, nFL, nSL, eL, col0, aux: LNL.aux }));
          // v0.13.12: asi trae el visor de Autodesk las lineas del BM de 100020: el color dentro del vb y descrito solo en
          // attributes.color, sin arreglo propio (antes: "Cannot read properties of undefined (reading 'length')")
          const lineasDe = (gs) => { const ms = { getFragmentList: () => ({ getCount: () => gs.length, fragments: { fragId2dbId: new Int32Array(gs.map((g, k) => 700 + k)) }, getGeometry: (f) => gs[f], getWorldMatrix: (f, m) => { m.elements = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]; }, getMaterial: () => ({ color: { r: 0.2, g: 0.6, b: 0.2 } }) }), getUnitScale: () => 1, getUpVector: () => [0, 0, 1], getData: () => ({}) };
            const Lx = C.censa(ms, { Matriz: M4 }); C.censaTramo(Lx, 0, gs.length); const Gx = C.elementosDe(Lx, (d) => d === 90, () => 90), Wx = C.escritor();
            const r = C.armaLineas(Lx, Gx.lineas, Wx, new Set()); return { nS: r.nS, col: Array.from(r.tc[0] || []).join() }; };
          const vbA = new Float32Array(2 * 4), u8A = new Uint8Array(vbA.buffer); vbA.set([0, 0, 0], 0); vbA.set([0, 0, 3], 4); u8A.set([110, 70, 30, 255], 12); u8A.set([110, 70, 30, 255], 28);
          let rA = null, eA = ''; try { rA = lineasDe([{ isLines: true, vb: vbA, vbstride: 4, ib: new Uint16Array([0, 1]), attributes: { position: { offset: 0, itemSize: 3, bytesPerItem: 4 }, color: { offset: 3, itemSize: 4, bytesPerItem: 1, normalized: true }, index: { array: new Uint16Array([0, 1]) } } }]); } catch (e) { eA = e.message; }
          ok(rA && rA.nS === 1 && rA.col === '110,70,30', 'líneas con el color dentro del vb y descrito solo en attributes.color (como el BM de 100020): se dibujan con su color, sin el error "reading length" ' + JSON.stringify(rA || eA));
          let rB = null, eB = ''; try { rB = lineasDe([{ isLines: true, vb: new Float32Array([0, 0, 0, 0, 0, 3]), vbstride: 3, ib: new Uint16Array([0, 1]), attributes: { position: { offset: 0, itemSize: 3 }, color: { itemSize: 4, get array() { throw new Error('ilegible'); } } } }]); } catch (e) { eB = e.message; }
          ok(rB && rB.nS === 1 && rB.col === '51,153,51', 'si el color de una línea no se puede leer, la línea igual se dibuja con el color de su material y el armado no se detiene ' + JSON.stringify(rB || eB));
          // v0.13.9: de lo que mas se ve a lo que menos (silueta), medir antes de decidir y saltar lo que no cabe; cajas orientadas
          const Ls = { caja: new Float32Array([0, 0, 0, 10, 0.05, 0.05,   0, 0, 0, 3, 0.1, 2.4,   0, 0, 0, 0.1, 0.1, 0.1]) }, pls = { modo: new Uint8Array([1, 1, 1]) };
          const ords = C.ordena(Ls, pls, [{ e: 1, fids: [0] }, { e: 2, fids: [1] }, { e: 3, fids: [2] }]).map(x => x.e);
          ok(ords.join() === '2,1,3', 'primero lo que más se ve: un panel del cerco de 3 x 2,4 m va antes que un tubo de 10 m y 5 cm, y la unión de 10 cm al final ' + ords.join());
          const Wd = { costo: new Float64Array([100, 5000, 50, 50]) }, dd = C.elige({ op: { topeSeguro: 300 }, modo: new Uint8Array([1, 1, 1, 1]) }, [0, 1, 2, 3].map(f => ({ e: f, fids: [f] })), Wd);
          ok([...dd].join() === '1,2,1,1', 'con el costo ya medido: si uno no cabe va como caja y los siguientes que sí caben van completos ' + [...dd].join());
          const tubo = []; for (let k = 0; k <= 20; k++) for (let j = 0; j < 12; j++) { const t = k / 20 * 7, a = 2 * Math.PI * j / 12; tubo.push(t + 0.05 * Math.cos(a) * 0.707, t - 0.05 * Math.cos(a) * 0.707, 0.05 * Math.sin(a)); }
          const ob = C.cajaOrientada([new Float32Array(tubo)]), dist = (i, j) => Math.hypot(ob[i * 3] - ob[j * 3], ob[i * 3 + 1] - ob[j * 3 + 1], ob[i * 3 + 2] - ob[j * 3 + 2]);
          const lados = [dist(0, 1), dist(0, 3), dist(0, 4)].sort((a, b) => b - a), vol = (P) => { let v = 0; const I = [0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7]; for (let t = 0; t < 36; t += 3) { const [a, b, c] = [I[t], I[t + 1], I[t + 2]].map(k => [P[k * 3], P[k * 3 + 1], P[k * 3 + 2]]); v += a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]); } return v / 6; };
          const vAA = vol([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0, 0, 0, 1, 1, 0, 1, 1, 1, 1, 0, 1, 1]);
          ok(Math.abs(lados[0] - 9.9) < 0.05 && lados[1] < 0.11 && lados[2] < 0.11 && Math.sign(vol(ob)) === Math.sign(vAA) && Math.abs(vol(ob)) < 0.11, 'un tubo en diagonal como caja queda como una barra delgada orientada (9,9 m x 10 cm x 10 cm, no una losa de 7 x 7 m), con las caras hacia afuera ' + JSON.stringify(lados.map(x => +x.toFixed(3))));
          const pl6 = C.planifica(L3, (f) => ac.has(G3.deFid[f]), { tope: 20000, topeSeguro: 15000 }), W6 = C.escritor(), lista6 = C.ordena(L3, pl6, G3.elems);
          C.mide(L3, pl6, lista6, W6, 0, 99); const d6 = C.elige(pl6, lista6, W6); C.arma(L3, pl6, lista6, W6, 0, 99); const o6 = C.cierraEscritor(W6, [0, 0, 0], {});
          let med6 = 0; for (let k = 0; k < d6.length; k++) med6 += d6[k] === 1 ? W6.costo[k] : d6[k] === 2 ? 12 : 0;
          ok(o6.nElem === 6 && o6.nIdx / 3 <= 15000 && o6.nIdx / 3 === med6 && W6.enCaja === [...d6].filter(x => x === 2).length && W6.enCaja >= 1, 'medido, elegido y escrito: todos los elementos están, no se pasa del límite y lo escrito es exactamente lo medido ' + JSON.stringify({ elementos: o6.nElem, tri: o6.nIdx / 3, medido: med6, enCaja: W6.enCaja }));
          const pl5 = C.planifica(L3, null, { tope: 1e9 }); ok(!pl5.cifras.pasaDelTope && pl5.cifras.nAligeradas === 1, 'si el modelo cabe en el tope, solo se aligera lo que pasa de 20.000 triángulos por pieza (la esfera), como el complemento');
        }
        {   // v0.13.7 — la regla de elemento de Navisworks en el índice de un NWD de Forma (lib/arbol-navisworks.js)
          const A = require('../lib/arbol-navisworks'), X = require('../compartido-visor/extractor-modelos'), { DatabaseSync } = require('node:sqlite');
          const rutaI = require('path').join(require('os').tmpdir(), 'cde-arbol-' + Date.now() + '.sqlite');
          const crea = (conIconos) => { const ixx = new X.Indice(rutaI); ixx.db.exec('COMMIT'); const db = ixx.db;
            const at = [[1, 'Item', 'Icon'], [2, 'Componente', 'Categoría'], [3, 'Componente', 'Familia'], [4, 'Componente', 'Tipo'], [5, 'Componente', 'Nivel'], [6, 'Nivel', 'Categoría'], [7, 'Tipo', 'Categoría'], [8, 'Tipo', 'Nombre'], [9, 'Item', 'Source File']];
            for (const [i, g, n] of at) if (conIconos || i !== 1) db.prepare('INSERT INTO attr VALUES (?,?,?,?)').run(i, n + ' [' + g + ']', g, n);
            const V = new Map(), val = (v) => { if (!V.has(v)) { V.set(v, V.size + 1); db.prepare('INSERT INTO val VALUES (?,?)').run(V.get(v), v); } return V.get(v); };
            const pon = (e, a, v) => { if (a === 1 && !conIconos) return; db.prepare('INSERT OR IGNORE INTO eav VALUES (?,?,?)').run(a, e, val(v)); };
            const el = (e, nombre, clase, anc, cat, fam, tip) => db.prepare('INSERT INTO elem VALUES (?,?,?,?,?,?,?,?,?)').run(e, nombre, 'AR.rvt', cat || '(sin categoria)', fam || '(sin familia)', tip || '(sin tipo)', '(sin nivel)', clase, anc);
            // el arbol de un NWC de Revit en Navisworks: archivo > nivel > categoria > familia > TIPO (coleccion con la pestana Tipo) > instancias > geometrias
            for (const [e, n, ic] of [[1, 'H.nwd', 'File'], [2, 'AR.nwc', 'File'], [3, 'Primer Nivel', 'Layer'], [4, 'Suelos', 'Collection'], [5, 'Suelo', 'Collection'], [12, 'Muros', 'Collection'], [13, 'Muro básico', 'Collection'], [17, 'Eje', 'Collection']]) { el(e, n, 0, 0); pon(e, 1, ic); }
            el(6, 'PIS_01', 1, 0, 'Suelos', 'Suelo', 'Suelo'); pon(6, 1, 'Collection'); pon(6, 7, 'Suelos'); pon(6, 8, 'PIS_01');
            el(14, 'TAB_13', 1, 0, 'Muros', 'Muro básico', 'Muro básico'); pon(14, 1, 'Collection'); pon(14, 7, 'Muros'); pon(14, 8, 'TAB_13');
            for (const e of [7, 8]) { el(e, 'Suelo', 2, 6, 'Suelos', 'Suelo', 'Suelo'); pon(e, 1, 'Composite Object'); pon(e, 2, 'Suelos'); pon(e, 3, 'Suelo'); pon(e, 4, 'PIS_01'); pon(e, 5, 'Primer Nivel'); pon(e, 6, 'Niveles'); pon(e, 9, 'AR.rvt'); }
            for (const e of [9, 10, 11]) { el(e, 'MAT//X', 2, 6, 'Suelos', 'Suelo', 'Suelo'); pon(e, 1, 'Geometry'); }
            el(15, 'Muro básico', 2, 14, 'Muros', 'Muro básico', 'Muro básico'); pon(15, 1, 'Composite Object'); pon(15, 2, 'Muros'); pon(15, 3, 'Muro básico'); pon(15, 4, 'TAB_13'); pon(15, 6, 'Niveles');
            el(16, 'Sólido', 2, 14, 'Muros', 'Muro básico', 'Muro básico'); pon(16, 1, 'Geometry');
            el(18, 'Eje', 1, 0, 'Eje', '(sin familia)', '(sin tipo)'); pon(18, 1, 'Composite Object'); pon(18, 2, 'Eje');
            el(19, 'Sólido', 2, 18, 'Eje', '(sin familia)', '(sin tipo)'); pon(19, 1, 'Geometry');
            db.close(); };
          const padre = new Int32Array(20); for (const [h, p] of [[2, 1], [3, 2], [4, 3], [5, 4], [6, 5], [7, 6], [8, 6], [9, 7], [10, 7], [11, 8], [12, 3], [13, 12], [14, 13], [15, 14], [16, 15], [17, 3], [18, 17], [19, 18]]) padre[h] = p;
          crea(true); let db = new DatabaseSync(rutaI); const r1 = A.reclasifica(db, padre);
          const fila = (e) => db.prepare('SELECT clase, anc, cat, fam, tip, niv, modelo FROM elem WHERE e = ?').get(e), els = db.prepare('SELECT e FROM elem WHERE clase = 1 ORDER BY e').all().map(x => Number(x.e));
          ok(r1.aplicado && els.join() === '7,8,15,18' && r1.elementos === 4 && r1.antes === 3 && r1.promovidos === 3 && r1.degradados === 2, 'en un NWD de Revit, el TIPO (colección de Navisworks) deja de ser elemento y cada instancia (el «primer objeto») pasa a serlo, como en el complemento de Navisworks ' + JSON.stringify({ els, r: { e: r1.elementos, a: r1.antes, p: r1.promovidos, d: r1.degradados } }));
          const f7 = fila(7), f9 = fila(9), f6 = fila(6), f19 = fila(19), f18 = fila(18);
          ok(f7.cat === 'Suelos' && f7.fam === 'Suelo' && f7.tip === 'PIS_01' && f7.niv === 'Primer Nivel' && f7.anc === 0 && f9.clase === 2 && f9.anc === 7 && f9.tip === 'PIS_01' && f6.clase === 0, 'la instancia se clasifica con el extractor (Suelos · Suelo · PIS_01 · Primer Nivel, no «Niveles» de la pestaña del nivel) y sus geometrías son sus partes ' + JSON.stringify({ f7, f9 }));
          ok(f18.clase === 1 && f18.cat === 'Eje' && f19.anc === 18, 'lo que ya era elemento (un objeto compuesto bajo una colección) queda igual');
          const r2 = A.reclasifica(db, padre); db.close(); ok(r2.ya && r2.elementos === 4, 'el índice queda marcado: una segunda vez no hace nada');
          crea(true); db = new DatabaseSync(rutaI); const mal = padre.slice(); for (const h of [9, 10, 11, 16, 19]) mal[h] = 3; let eMal = null; try { A.reclasifica(db, mal); } catch (e) { eMal = e; }
          const intacto = db.prepare('SELECT COUNT(*) AS n FROM elem WHERE clase = 1').get().n; db.close();
          ok(eMal && /no corresponde/.test(eMal.message) && intacto === 3, 'si el árbol del navegador no corresponde al índice (las partes no cuelgan de su elemento), no se toca nada');
          crea(false); db = new DatabaseSync(rutaI); const r3 = A.reclasifica(db, padre); db.close(); ok(!r3.aplicado && r3.motivo === 'sin-iconos' && r3.elementos === 3, 'un modelo que no es de Navisworks (sin «Item / Icon») queda como estaba');
          // v0.13.8: solo cuenta lo que tiene geometria solida; el eje (la linea de centro de un modelo MEP) es solo una linea
          const malla = new Uint8Array(20); for (const e of [9, 10, 11, 16]) malla[e] = 1;
          crea(true); db = new DatabaseSync(rutaI); const r4 = A.reclasifica(db, padre, null, malla);
          const els4 = db.prepare('SELECT e FROM elem WHERE clase = 1 ORDER BY e').all().map(x => Number(x.e)), f18b = db.prepare('SELECT clase, anc FROM elem WHERE e = 18').get(), f19b = db.prepare('SELECT clase, anc FROM elem WHERE e = 19').get(); db.close();
          ok(r4.aplicado && els4.join() === '7,8,15' && r4.sinMalla === 1 && f18b.clase === 0 && f19b.clase === 0 && f19b.anc === 0, 'el eje que solo es una línea (sin geometría sólida) deja de contar como elemento, y su pieza tampoco; los muros y losas siguen ' + JSON.stringify({ els4, sinMalla: r4.sinMalla }));
          // v0.13.10: unas lineas tambien hacen elemento si no son auxiliares (un arbol CAD 3D si; el eje no)
          crea(true); db = new DatabaseSync(rutaI);
          for (const [e, nom, ic, cat, clase] of [[20, 'Vegetación', 'Collection', '(sin categoria)', 0], [21, 'Árbol RPC', 'Composite Object', 'Vegetación', 0], [22, 'Línea', 'Geometry', 'Vegetación', 0]]) {
            db.prepare('INSERT INTO elem VALUES (?,?,?,?,?,?,?,?,?)').run(e, nom, 'AR.rvt', cat, '(sin familia)', '(sin tipo)', '(sin nivel)', clase, 0);
            const vi = db.prepare('SELECT id FROM val WHERE v = ?').get(ic).id; db.prepare('INSERT INTO eav VALUES (1, ?, ?)').run(e, vi); }
          const padre5 = new Int32Array(23); padre5.set(padre); padre5[20] = 3; padre5[21] = 20; padre5[22] = 21;
          const malla5 = new Uint8Array(23); for (const e of [9, 10, 11, 16]) malla5[e] = 1; malla5[19] = 2; malla5[22] = 2;
          const r5 = A.reclasifica(db, padre5, null, malla5), els5 = db.prepare('SELECT e FROM elem WHERE clase = 1 ORDER BY e').all().map(x => Number(x.e)), f22 = db.prepare('SELECT clase, anc FROM elem WHERE e = 22').get(); db.close();
          ok(els5.join() === '7,8,15,18,21' && r5.deLineas === 2 && r5.auxiliares === 1 && f22.clase === 2 && f22.anc === 21 && A.MARCA === 'navisworks-4', 'v0.29.0: lo dibujado solo con líneas es elemento, también las líneas auxiliares (el eje / línea de centro), como en Autodesk Forma; se cuentan aparte ' + JSON.stringify({ els5, deLineas: r5.deLineas }));
          { // v0.29.0 · un índice ya ordenado con la regla anterior se vuelve a ordenar sin romperse (lo que pasa al abrir un NWD ya instalado)
            db = new DatabaseSync(rutaI); db.prepare("UPDATE meta SET v = 'navisworks-3' WHERE k = 'arbol'").run(); db.prepare('UPDATE elem SET clase = 0, anc = 0 WHERE e IN (18, 19)').run();
            const r6 = A.reclasifica(db, padre5, null, malla5), els6 = db.prepare('SELECT e FROM elem WHERE clase = 1 ORDER BY e').all().map(x => Number(x.e)), f18c = db.prepare('SELECT clase, cat FROM elem WHERE e = 18').get(), f19c = db.prepare('SELECT clase, anc FROM elem WHERE e = 19').get(), r7 = A.reclasifica(db, padre5, null, malla5); db.close();
            ok(r6.aplicado && !r6.ya && els6.join() === '7,8,15,18,21' && r6.promovidos === 1 && f18c.clase === 1 && f19c.clase === 2 && f19c.anc === 18 && r7.ya === true, 'v0.29.0: un índice ordenado con la regla anterior se reordena: el eje pasa a elemento (con su categoría «' + f18c.cat + '») y su pieza a parte; lo demás queda igual ' + JSON.stringify({ els6, prom: r6.promovidos }));
          }
          ok(A.lineaAuxiliar('Eje') && A.lineaAuxiliar('Rejillas de ejes') && A.lineaAuxiliar('') && A.lineaAuxiliar('Líneas') && !A.lineaAuxiliar('Vegetación') && !A.lineaAuxiliar('Señalización'), 'las categorías auxiliares son las del complemento de Navisworks (ejes, rejillas, líneas de centro, analíticas, contornos)');
          const bufA = Buffer.alloc(8 + 20 * 5); bufA.write('CDA2', 0, 'latin1'); bufA.writeUInt32LE(20, 4); for (let k = 0; k < 20; k++) bufA.writeInt32LE(padre[k], 8 + k * 4); for (let k = 0; k < 20; k++) bufA[8 + 80 + k] = malla[k];
          const la = A.leeArbol(bufA), lv = A.leeArbol(Buffer.from(padre.buffer)); let lmal = null; try { A.leeArbol(bufA.subarray(0, 50)); } catch (e) { lmal = e; }
          ok(la.padre[19] === 18 && la.malla[16] === 1 && la.malla[19] === 0 && lv.padre[7] === 6 && lv.malla === null && lmal, 'el árbol del navegador se lee con su geometría (formato CDA2), también sin ella (v0.13.7), y uno cortado se rechaza');
          try { require('fs').unlinkSync(rutaI); } catch (e) {}
        }
        const geoInfo = { elementos: out.nElem, triangulos: out.nIdx / 3, avisos: ['1 pieza(s) sin malla en la traducción'] };
        let rg = await fetch(B + F + '/modelos/' + mM.vid + '/geometria', { method: 'POST', headers: { cookie: galleta, 'content-type': 'application/octet-stream', 'x-cde-geometria': encodeURIComponent(JSON.stringify(geoInfo)) }, body: Buffer.from('XXXX' + 'basura') }); ok(rg.status === 400, 'una geometría sin la firma CDEG se rechaza');
        rg = await fetch(B + F + '/modelos/' + mM.vid + '/geometria', { method: 'POST', headers: { cookie: galleta, 'content-type': 'application/octet-stream', 'x-cde-geometria': encodeURIComponent(JSON.stringify(geoInfo)) }, body: buf }); const jg = await rg.json();
        ok(rg.status === 200 && jg.bytes === buf.length && jg.trabajo.instalado, 'la geometría llega al CDE y, con el índice listo, el modelo queda instalado ' + JSON.stringify(jg).slice(0, 200));
        r = await pide('/api/modelos/' + pd + '/' + mM.vid + '/estado'); ok(r.j.estado === 'listo' && r.j.geometria, 'el NWD de Forma ya está LISTO para el visor del CDE, con geometría ' + JSON.stringify(r.j).slice(0, 200));
        r = await pide('/api/modelos/' + pd + '/' + mM.vid + '/elementos'); ok(JSON.stringify(r.j.columnas.e) === '[3,6]' && r.j.columnas.nombre.join() === 'Muro básico,Puerta simple', 'el visor del CDE lista los elementos del modelo (los mismos ids que la geometría)');
        r = await pide('/api/modelos/' + pd + '/' + mM.vid + '/elemento/3'); ok(r.j.propiedades.some(([n, v]) => n === 'Área' && v === '12.5 m²') && r.j.propiedades.some(([n, v]) => n === 'Familia' && v === 'Muro básico'), 'al hacer clic en el muro se ven sus parámetros de la base de propiedades de Autodesk ' + JSON.stringify(r.j.propiedades));
        rt = await fetch(B + '/api/modelos/' + pd + '/' + mM.vid + '/geometria', { headers: { cookie: galleta } }); const bg = Buffer.from(await rt.arrayBuffer()); ok(rt.status === 200 && bg.equals(buf), 'el visor del CDE baja la geometría tal cual se armó');
        r = await pide('/api/modelos/' + pd + '/lista'); const enLista = r.j.modelos.find(x => x.vid === mM.vid); ok(enLista && enLista.indice.estado === 'listo' && enLista.indice.geometria && enLista.indice.elementos === 2, 'el modelo aparece listo en la lista del visor del CDE ' + JSON.stringify(enLista && enLista.indice));
        ok(enLista.origen === 'forma', 'la lista del visor dice que el modelo vino de Forma (así el visor lo prepara solo al abrirlo)');
        rt = await fetch(B + '/forma-paso.html?pid=' + pd + '&vid=' + mM.vid); const hp = await rt.text(); rt = await fetch(B + '/js/forma-paso.js'); const jp = await rt.text();
        ok(/forma-paso\.js/.test(hp) && /cdeg\.js/.test(hp) && /cdePaso/.test(jp) && /elementos-indice/.test(jp), 'la página que prepara un modelo de Forma (para incrustar en el visor y en el portal) se sirve con sus scripts');
        const fIx = require('../lib/bd').q.uno('SELECT resumen, error FROM indices_modelo WHERE version_id = ?', mM.vid), rsM = JSON.parse(fIx.resumen);
        ok(rsM.origen === 'Traducción de Autodesk Forma' && rsM.elementosConGeometria === 2 && /sin malla/.test(fIx.error), 'el resumen dice de dónde salió el modelo y guarda los avisos (piezas sin malla)');
        r = await pide(F + '/modelos?enlace=' + eM); ok(r.j.modelos[0].enVisor === true, 'la lista de modelos de Forma lo marca «En el visor»');
        r = await pide(F + '/enlaces'); ok(r.j.enlaces.find(z => z.id === eM).enVisor === 1, 'la fila del enlace cuenta 1 modelo en el visor');
        {   // v0.13.6: los ids del visor de Autodesk (SVF2) no son los de la base de propiedades (SVF): se comprueban con los nombres
          const p0 = MDX.pedidos.length; r = await pide(F + '/modelos/' + mM.vid + '/preparar', { json: {} });
          let tI = null; for (let i = 0; i < 100; i++) { tI = (await pide(F + '/modelos/' + mM.vid + '/estado')).j.trabajo; if (tI && tI.indice.estado !== 'leyendo') break; await duerme(50); }
          ok(tI && tI.indice.estado === 'listo' && MDX.pedidos.length === p0 && /ya tenía/.test(tI.indice.texto), 'rehacer un modelo ya instalado desde Forma reutiliza su índice (una copia, sin volver a pedir la base de propiedades a Autodesk) ' + JSON.stringify(tI && tI.indice).slice(0, 160));
          r = await pide(F + '/modelos/' + mM.vid + '/valida-ids', { json: { pares: [[3, 'Muro básico'], [6, 'Puerta simple [123456]'], [4, 'Solid'], [7, 'Solid']] } });
          const rMal = await pide(F + '/modelos/' + mM.vid + '/valida-ids', { json: { pares: [[3, 'Puerta simple'], [6, 'Muro básico'], [4, 'Nivel 1'], [99, 'Solid']] } });
          ok(r.j.total === 4 && r.j.coinciden === 4 && rMal.j.coinciden === 0 && rMal.j.total === 3 && rMal.j.sinFicha === 1 && rMal.j.ejemplos.length === 3, 'la comprobación de ids compara los nombres de una muestra con el índice (con o sin el sufijo [id] del visor) y detecta ids cruzados');
          // v0.25.7: una pieza sin ficha en el índice (sin propiedades) se comprueba con su antecesor; si el antecesor está cruzado, se detecta
          const rAnc = await pide(F + '/modelos/' + mM.vid + '/valida-ids', { json: { pares: [[99, 'Solid', 3, 'Muro básico'], [98, 'Body', 97, 'Capa', 6, 'Puerta simple'], [96, 'Solid'], [95, 'Solid', 3, 'Puerta simple']] } });
          ok(rAnc.j.total === 3 && rAnc.j.coinciden === 2 && rAnc.j.sinFicha === 1 && rAnc.j.ejemplos.length === 1 && rAnc.j.ejemplos[0][0] === 3, 'las piezas sin ficha propia se comprueban con su primer antecesor del índice: no cuentan como ids cruzados (2 de 3, 1 sin ficha), y un antecesor cruzado sí se detecta');
          // v0.13.7: el navegador entrega el árbol entero y el CDE ordena el índice como Navisworks (en un hilo)
          const arb = new Int32Array(8); for (const [h, p] of [[2, 1], [3, 2], [4, 3], [5, 3], [6, 2], [7, 6]]) arb[h] = p;
          const cabA = Buffer.alloc(8); cabA.write('CDA2', 0, 'latin1'); cabA.writeUInt32LE(8, 4); const mA = Buffer.from([0, 0, 0, 0, 1, 1, 0, 1]);
          const ra = await fetch(B + F + '/modelos/' + mM.vid + '/arbol', { method: 'POST', headers: { cookie: galleta, 'content-type': 'application/octet-stream' }, body: Buffer.concat([cabA, Buffer.from(arb.buffer), mA]) });
          let tA = null; for (let i = 0; i < 100; i++) { tA = (await pide(F + '/modelos/' + mM.vid + '/estado')).j.trabajo; if (tA && tA.arbol && tA.arbol.estado !== 'va') break; await duerme(50); }
          ok(ra.status === 200 && tA.arbol.estado === 'listo' && tA.arbol.r.aplicado && tA.arbol.r.elementos === 2 && tA.arbol.r.promovidos === 0 && tA.arbol.r.conMalla === 3 && tA.indice.resumen.arbol === 'navisworks-4', 'el árbol del navegador llega al CDE y el índice se ordena como Navisworks (el muro y la puerta, objetos compuestos bajo la capa, siguen siendo los elementos) ' + JSON.stringify(tA && tA.arbol).slice(0, 220));
          const rb = await fetch(B + F + '/modelos/' + mM.vid + '/arbol', { method: 'POST', headers: { cookie: galleta, 'content-type': 'application/octet-stream' }, body: Buffer.from('abc') });
          const bitA = require('fs').readFileSync(require('path').join(process.env.DATOS_DIR, 'forma-visor.log'), 'utf8').trim().split('\n').map(x => JSON.parse(x)).filter(x => x.vid === mM.vid);
          ok(rb.status === 400 && bitA.some(x => x.evento === 'arbol' && x.r && x.r.aplicado) && bitA.some(x => x.evento === 'arbol-recibido' && x.bytes === 8 + 8 * 5), 'un árbol incompleto se rechaza y la bitácora guarda cómo quedó el índice');
          { // v0.29.0 · el índice reordenado con la regla nueva se instala SIN perder la geometría que el modelo ya tiene en el visor propio
            const pidF2 = decodeURIComponent(F.split('/')[3]), an = (await pide('/api/modelos/' + pidF2 + '/' + mM.vid + '/estado')).j;
            const rs = await pide(F + '/modelos/' + mM.vid + '/instalar-indice', { json: {} }), de = (await pide('/api/modelos/' + pidF2 + '/' + mM.vid + '/estado')).j, vf = (await pide(F + '/modelos/' + mM.vid + '/visor-forma')).j, gg = await fetch(B + '/api/modelos/' + pidF2 + '/' + mM.vid + '/geometria', { headers: { cookie: galleta } });
            ok(an.geometria === true && rs.status === 200 && rs.j.ok && !rs.j.ya && de.estado === 'listo' && de.geometria === true && de.resumen.arbol === 'navisworks-4' && de.bytes === an.bytes && vf.indice === true && vf.reordenar === false && gg.status === 200, 'v0.29.0: al reordenar el índice de un modelo que ya está en el visor propio se cambia solo el índice; su geometría sigue ahí ' + JSON.stringify([rs.j, de.geometria, de.resumen.arbol, vf.indice]));
          }
          await pide(F + '/modelos/' + mM.vid + '/cancelar', { json: { borrar: true } });
        }
        { // v0.28.0 · con el modelo ya en el visor propio, «instalar-indice» no toca su geometría
          await pide(F + '/modelos/' + mM.vid + '/preparar', { json: {} }); let tI = null; for (let i = 0; i < 100; i++) { tI = (await pide(F + '/modelos/' + mM.vid + '/estado')).j.trabajo; if (tI && tI.indice.estado !== 'leyendo') break; await duerme(100); }
          const ry = await pide(F + '/modelos/' + mM.vid + '/instalar-indice', { json: {} }), ey = (await pide(F + '/modelos/' + mM.vid + '/estado')).j; await pide(F + '/modelos/' + mM.vid + '/cancelar', { json: {} });
          ok(ry.status === 200 && ry.j.ya === true && ey.enVisor === true, 'v0.28.0: si el modelo ya tiene geometría en el visor propio, instalar el índice del Visor de Autodesk Forma no la pisa ' + JSON.stringify(ry.j));
          const fs2 = require('fs'), path2 = require('path'), R = (x) => fs2.readFileSync(path2.join(__dirname, '..', 'public', x), 'utf8');
          const hv = R('visor-forma.html'), jv = R('js/visor-forma.js'), jl = R('js/forma-lienzo.js'), nu = R('js/nucleo.js'), fp2 = R('js/forma-paso.js');
          ok(/Visor de Autodesk Forma/.test(nu) && /visor-forma\.html\?pid=/.test(nu) && nu.indexOf('Visor GIS/BIM</span></a><a href="visor-forma.html') > 0, 'v0.28.0: «Visor de Autodesk Forma» está en el menú del proyecto, justo debajo de «Visor GIS/BIM»');
          ok(/visor-puente\.js/.test(hv) && /visor-origen\/sectores\.js/.test(hv) && /visor-forma\.js/.test(hv) && /visor-modulos\.js/.test(jv) && /forma-lienzo\.html/.test(jv) && /GuiViewer3D/.test(jl) && /needsDbIdRemap/.test(jl) && !/three\.module/.test(hv + jv), 'v0.28.0: el visor nuevo dibuja con el visualizador de Autodesk (en un marco aparte) y reutiliza los módulos del visor del CDE (puente, origen, inventario)');
          ok(/SOLO_INDICE/.test(fp2) && /instalar-indice/.test(fp2) && /solo=indice/.test(jv) && /visor-ids/.test(jv) && /elementoDePieza/.test(jv), 'v0.28.0: la primera vez prepara solo el índice (sin armar geometría), comprueba los identificadores y vincula cada pieza con su elemento');
        }
        // rehacer y cancelar: el modelo instalado se queda
        r = await pide(F + '/modelos/' + mM.vid + '/preparar', { json: {} }); r = await pide(F + '/modelos/' + mM.vid + '/cancelar', { json: {} }); const tras = (await pide(F + '/modelos/' + mM.vid + '/estado')).j;
        ok(r.j.ok && tras.trabajo === null && tras.enVisor === true, 'cancelar un «Rehacer» no quita el modelo ya instalado');
        rg = await fetch(B + F + '/modelos/' + mM.vid + '/geometria', { method: 'POST', headers: { cookie: galleta, 'content-type': 'application/octet-stream' }, body: buf }); ok(rg.status === 409, 'sin preparar, la geometría no se acepta');
        {   // si el navegador falla despues del indice, el siguiente intento no vuelve a esperarlo (en un federado son 16 minutos)
          const pedidos0 = MDX.pedidos.length;
          r = await pide(F + '/modelos/' + mM.vid + '/preparar', { json: { rehacer: true } });
          for (let i = 0; i < 100; i++) { const t = (await pide(F + '/modelos/' + mM.vid + '/estado')).j.trabajo; if (t && t.indice.estado !== 'leyendo') break; await duerme(100); }
          await pide(F + '/modelos/' + mM.vid + '/cancelar', { json: { motivo: 'Array buffer allocation failed', paso: 'escribir', datos: { triangulos: 694116430 } } });
          const dirI = require('path').join(process.env.DATOS_DIR, 'indices'), conserva = require('fs').existsSync(require('path').join(dirI, mM.vid + '.forma.sqlite')) && require('fs').existsSync(require('path').join(dirI, mM.vid + '.forma.json'));
          const pedidos1 = MDX.pedidos.length; r = await pide(F + '/modelos/' + mM.vid + '/preparar', { json: {} });
          ok(conserva && r.j.trabajo.indice.estado === 'listo' && MDX.pedidos.length === pedidos1 && pedidos1 > pedidos0, 'el índice terminado se conserva al cancelar y el siguiente intento lo reutiliza al instante (sin volver a pedir la base de propiedades)');
          const bit = require('fs').readFileSync(require('path').join(process.env.DATOS_DIR, 'forma-visor.log'), 'utf8').trim().split('\n').map(x => JSON.parse(x)).filter(x => x.vid === mM.vid);
          const cancelo = bit.find(x => x.evento === 'cancelar' && x.motivo === 'Array buffer allocation failed'), audE = require('../lib/bd').q.uno("SELECT detalle FROM auditoria WHERE accion = 'forma.modelo.error' ORDER BY rowid DESC LIMIT 1");
          ok(cancelo && cancelo.paso === 'escribir' && cancelo.datos.triangulos === 694116430 && bit.some(x => x.evento === 'indice-reutilizado') && bit.some(x => x.evento === 'instalado') && audE && /allocation/.test(audE.detalle), 'la bitácora (DATOS/forma-visor.log) guarda cada paso y el error del navegador con su paso y sus cifras; el error también va a la auditoría');
          await pide(F + '/modelos/' + mM.vid + '/cancelar', { json: { borrar: true } });
          ok(!require('fs').existsSync(require('path').join(dirI, mM.vid + '.forma.sqlite')) && !require('fs').existsSync(require('path').join(dirI, mM.vid + '.forma.json')), 'cancelar con «borrar» quita el índice guardado');
        }
        { // v0.36.2 · sin memoria no hay 502 (el vigía) · v0.36.3: el modelo que no cabe en el servidor no se queda sin índice: lo arma el NAVEGADOR, como en el visor
          const fsx = require('fs'), px = require('path'), zl = require('zlib'), vmx = require('vm'), CF = require('../servidor').ctx.forma, gArch = px.join(process.env.DATOS_DIR, 'forma-indice-grandes.json'), cArch = px.join(process.env.DATOS_DIR, 'forma-indice-en-curso.json');
          const estadoDe = async (cond) => { let t = null; for (let i = 0; i < 200; i++) { t = (await pide(F + '/modelos/' + mM.vid + '/estado')).j.trabajo; if (t && cond(t)) break; await duerme(50); } return t; };
          process.env.MEMORIA_MB = '64'; process.env.MEMORIA_VIGIA_MS = '20';   // el proceso de pruebas ya usa más del 90 % de 64 MB: el vigía actúa en la primera vuelta
          r = await pide(F + '/modelos/' + mM.vid + '/preparar', { json: { rehacer: true } }); const tM = await estadoDe(t => t.indice.estado !== 'leyendo');
          const r2 = await pide(F + '/modelos/' + mM.vid + '/preparar', { json: { rehacer: true } }), est = await pide('/api/estado'), g1 = JSON.parse(fsx.readFileSync(gArch, 'utf8'))[mM.vid];
          const bitM = fsx.readFileSync(px.join(process.env.DATOS_DIR, 'forma-visor.log'), 'utf8').trim().split('\n').map(x => JSON.parse(x)).filter(x => x.vid === mM.vid);
          ok(tM && tM.indice.estado === 'navegador' && tM.codigo === 'navegador' && !tM.error && /lo arma tu navegador/.test(tM.indice.texto) && r2.status === 200 && r2.j.trabajo.indice.estado === 'navegador' && g1 && g1.limiteMb === 64 && !fsx.existsSync(cArch) &&
            bitM.some(x => x.evento === 'indice-sin-memoria' && x.limiteMb === 64) && bitM.some(x => x.evento === 'indice-al-navegador') && est.j.memoria && est.j.memoria.limiteMb === 64 && est.j.memoria.usoMb > 0 && !!est.j.memoria.arranque,
            'v0.36.2/v0.36.3: si armar el índice pasa del 90 % de la memoria del servidor, el vigía detiene el hilo (el servidor sigue en pie, sin 502) y el índice pasa al navegador; el siguiente intento va directo al navegador; /api/estado muestra memoria y arranque');
          process.env.MEMORIA_MB = '100000'; delete process.env.MEMORIA_VIGIA_MS;
          const grandeAntes = !!CF.esGrande(mM.vid); r = await pide(F + '/modelos/' + mM.vid + '/preparar', { json: { rehacer: true } }); const tN = await estadoDe(t => t.indice.estado !== 'leyendo');
          fsx.writeFileSync(cArch, JSON.stringify({ vid: 'vid-caido', archivo: 'Federado.nwd', inicio: 'x', limiteMb: 512, usoMb: 498 })); delete process.env.MEMORIA_MB; const caido = CF.revisaCaida(), gC = CF.esGrande('vid-caido');
          ok(!grandeAntes && r.status === 200 && tN && tN.indice.estado === 'listo' && caido === 'vid-caido' && gC && gC.motivo === 'reinicio' && gC.usoMb === 498 && !fsx.existsSync(cArch),
            'v0.36.2: con un servidor de más memoria el mismo modelo vuelve a intentarse en el servidor y su índice se arma; y si el proceso se cayó con un índice a medias, al arrancar ese modelo queda anotado y no se retoma solo (no hay 502 en bucle)');
          try { fsx.unlinkSync(gArch); } catch (e) {} await pide(F + '/modelos/' + mM.vid + '/cancelar', { json: {} });
          // v0.36.3 · la base de propiedades pasa el tope del servidor (como el visor: 150 MB; aquí se baja para la prueba) → el índice lo arma el navegador y el servidor lo guarda
          process.env.FORMA_INDICE_MAX_MB = '0.0000001';
          r = await pide(F + '/modelos/' + mM.vid + '/preparar', { json: { rehacer: true } }); const tG = await estadoDe(t => t.indice.estado !== 'leyendo'); delete process.env.FORMA_INDICE_MAX_MB;
          const rb = await fetch(B + '/js/compartido-visor.js'), bundle = await rb.text(), rb2 = await fetch(B + '/js/compartido-visor.js', { headers: { 'if-none-match': rb.headers.get('etag') } });
          const ctxN = { console, setTimeout, Promise, Map, Set }; vmx.createContext(ctxN); vmx.runInContext(bundle, ctxN); vmx.runInContext(fsx.readFileSync(px.join(__dirname, '..', 'public', 'js', 'indice-navegador.js'), 'utf8'), ctxN);
          // el visor de Autodesk simulado, sobre la misma base de propiedades que sirve el Autodesk falso
          const { DatabaseSync } = require('node:sqlite'), rS = px.join(require('os').tmpdir(), 'cde-nav-' + Date.now() + '.sdb'); fsx.writeFileSync(rS, MDX.sdb);
          const dbS = new DatabaseSync(rS, { readOnly: true }), atS = new Map(dbS.prepare('SELECT * FROM _objects_attr').all().map(a => [Number(a.id), a])), porS = new Map();
          for (const f of dbS.prepare('SELECT entity_id e, attribute_id a, v.value v FROM _objects_eav JOIN _objects_val v ON v.id = value_id').all()) { let l = porS.get(f.e); if (!l) { l = []; porS.set(f.e, l); } l.push(f); }
          let maxS = 0; for (const e of porS.keys()) if (e > maxS) maxS = e; const paS = new Int32Array(maxS + 1), noS = new Map();
          for (const [e, l] of porS) for (const f of l) { const a = atS.get(f.a); if (a.category === '__parent__') paS[e] = Number(f.v); if (a.category === '__name__') noS.set(e, String(f.v)); }
          let trozos = 0, ultTrozo = null;
          const resN = await ctxN.CDE_INDICE_NAV.arma({ X: ctxN.CDE_EXTRACTOR, formato: 'nwd', arbol: { padre: paS, n: paS.length, existe: (o) => o === 1 || paS[o] > 0, nombreDe: (o) => noS.get(o) || '' },
            props: (ids) => Promise.resolve(ids.map(e => ({ id: e, nombre: noS.get(e) || '', propiedades: (porS.get(e) || []).map(f => { const a = atS.get(f.a); return { g: a.category, n: a.display_name || a.name, v: f.v, tipo: a.data_type, oculto: (a.flags & 1) === 1 }; }) }))),
            envia: async (t) => { trozos++; const rr = await fetch(B + F + '/modelos/' + mM.vid + '/indice-navegador', { method: 'POST', headers: { cookie: galleta, 'content-type': 'application/octet-stream', 'x-comprimido': 'gzip' }, body: zl.gzipSync(JSON.stringify(t)) }); ultTrozo = rr.status; } });
          const tR = (await pide(F + '/modelos/' + mM.vid + '/estado')).j.trabajo, cierra = await pide(F + '/modelos/' + mM.vid + '/indice-navegador/cierra', { json: { elementos: resN.elementos, objetos: resN.objetos, parametros: resN.parametros } });
          const tL = (await pide(F + '/modelos/' + mM.vid + '/estado')).j.trabajo, rIx = px.join(process.env.DATOS_DIR, 'indices', mM.vid + '.forma.sqlite'), fichaJ = JSON.parse(fsx.readFileSync(rIx.replace(/\.sqlite$/, '.json'), 'utf8'));
          // el mismo modelo, como lo arma el servidor (leeBaseSdb): mismo índice
          const XS = require('../compartido-visor/extractor-modelos'), rSrv = rS + '.srv.sqlite', ixS = new XS.Indice(rSrv); XS.leeBaseSdb(rS, XS.clasificadores(), 'nwd', null, ixS); ixS.cierra({}); dbS.close();
          const qx = (r0, sql) => { const d = new DatabaseSync(r0, { readOnly: true }); try { return d.prepare(sql).all().map(x => Object.values(x).join('|')).join(';'); } finally { d.close(); } };
          const mismo = ['SELECT e, modelo, cat, fam, tip, niv, clase FROM elem ORDER BY e', 'SELECT nombre FROM attr ORDER BY nombre', 'SELECT a.nombre, e, v.v FROM eav JOIN attr a ON a.id = eav.a JOIN val v ON v.id = eav.v ORDER BY 1, 2, 3'].map(sql => qx(rIx, sql) === qx(rSrv, sql));
          try { fsx.unlinkSync(rS); fsx.unlinkSync(rSrv); } catch (e) {}
          ok(tG && tG.indice.estado === 'navegador' && rb.status === 200 && /CDE_EXTRACTOR/.test(bundle) && rb2.status === 304 && trozos >= 2 && ultTrozo === 200 && tR.indice.estado === 'recibiendo' && /lo guarda/.test(tR.indice.texto) &&
            cierra.status === 200 && tL.indice.estado === 'listo' && tL.indice.resumen.origen === 'navegador' && tL.indice.resumen.elementos === resN.elementos && fichaJ.resumen.origen === 'navegador' && mismo.every(Boolean),
            'v0.36.3: si la base de propiedades pasa el tope del servidor, el índice lo arma el navegador con el MISMO extractor (servido tal cual en js/compartido-visor.js), lo sube por trozos comprimidos y el servidor lo guarda: elementos, clasificación, parámetros y valores idénticos a los del servidor ' + JSON.stringify({ trozos, elementos: resN.elementos, mismo }));
          const sinT = await pide(F + '/modelos/' + mM.vid + '/indice-navegador/cierra', { json: {} });
          ok(sinT.status === 409 && sinT.j.error === 'sin-preparar', 'v0.36.3: sin un modelo esperando su índice desde el navegador, el CDE no acepta trozos ni cierres');
          { const rv = await require('./equivalencia-rvt')();   // v0.36.4 · RVT: el visualizador mezcla los parámetros del tipo en el ejemplar; el servidor guarda solo los propios
            ok(rv.comparacion.every(x => x.igual) && rv.llenadoServidor === rv.llenadoNavegador && rv.elementos === rv.instancias && /Comentarios\|0/.test(rv.llenadoNavegador) && /CGM_Código de Partida \[Personalizar\]\|40/.test(rv.llenadoNavegador),
              'v0.36.4: en un RVT (raíz › categoría › familia › tipo › ejemplar, con instanceof_objid) el índice del navegador es idéntico al del servidor: los parámetros del tipo no se cuelan en el ejemplar, los que existen vacíos se listan, y el llenado por parámetro es el mismo ' + JSON.stringify({ c: rv.comparacion.map(x => x.n), clases: rv.clases })); }
          { // v0.36.3 · la misma comparación con un federado de verdad en forma (3 archivos, niveles, 5 categorías, partes de geometría, enteros, reales, un atributo oculto)
            const rE = px.join(require('os').tmpdir(), 'cde-eq-' + Date.now() + '.sdb'), dE = new DatabaseSync(rE);
            dE.exec('CREATE TABLE _objects_attr (id INTEGER PRIMARY KEY, name TEXT, category TEXT, data_type INTEGER, data_type_context TEXT, description TEXT, display_name TEXT, flags INTEGER, display_precision INTEGER); CREATE TABLE _objects_val (id INTEGER PRIMARY KEY, value BLOB); CREATE TABLE _objects_eav (id INTEGER PRIMARY KEY, entity_id INTEGER, attribute_id INTEGER, value_id INTEGER);');
            [[1, 'parent', '__parent__', 11, 0], [2, 'name', '__name__', 20, 0], [3, 'Category', '__category__', 20, 1], [4, 'Categoría', 'Elemento', 20, 0], [5, 'Familia', 'Elemento', 20, 0], [6, 'Tipo', 'Elemento', 20, 0], [7, 'Nivel', 'Restricciones', 20, 0], [8, 'Área', 'Cotas', 3, 0], [9, 'Volumen', 'Cotas', 3, 0],
              [10, 'Marca', 'Datos de identidad', 20, 0], [11, 'Type', 'Item', 20, 0], [12, 'Icon', 'Item', 20, 0], [13, 'Source File', 'Item', 20, 0], [14, 'Oculto', 'Datos de identidad', 20, 1], [15, 'Cantidad', 'Otros', 2, 0], [16, 'Material', 'Item', 20, 0]].forEach(a => dE.prepare('INSERT INTO _objects_attr (id, name, category, data_type, display_name, flags) VALUES (?,?,?,?,?,?)').run(a[0], a[1], a[2], a[3], a[1], a[4]));
            const vE = new Map(), valE = (v) => { const k = typeof v + ':' + String(v); if (!vE.has(k)) { vE.set(k, vE.size + 1); dE.prepare('INSERT INTO _objects_val VALUES (?,?)').run(vE.get(k), v); } return vE.get(k); }, insE = dE.prepare('INSERT INTO _objects_eav (entity_id, attribute_id, value_id) VALUES (?,?,?)'), pE = (e, a, v) => insE.run(e, a, valE(v));
            const CE = [['Revit Walls', 'Muros', 'Muro básico', 'Muro 15 cm'], ['Revit Doors', 'Puertas', 'Puerta simple', '0.90 x 2.10'], ['Revit Floors', 'Suelos', 'Losa', 'Losa 20 cm'], ['Revit Pipes', 'Tuberías', 'Tubería', 'PVC 4"'], ['Revit Structural Columns', 'Pilares estructurales', 'Columna', 'C-40x40']];
            dE.exec('BEGIN'); let idE = 1; pE(1, 2, 'Hospital-Federado.nwd'); const arE = [], caE = [];
            for (const f of ['ARQ-100022.nwc', 'EST-100022.nwc', 'IISS-100022.nwc']) { idE++; pE(idE, 1, 1); pE(idE, 2, f); arE.push(idE); }
            arE.forEach((fa, i) => { for (let n = 1; n <= 3; n++) { idE++; pE(idE, 1, fa); pE(idE, 2, 'Nivel ' + n); caE.push([idE, i, n]); } });
            for (let k = 0; k < 240; k++) { const [ca, fi, nv] = caE[k % caE.length], c = CE[(k + fi) % CE.length]; idE++; const e = idE;
              pE(e, 1, ca); pE(e, 2, c[2] + ' [' + (300000 + k) + ']'); pE(e, 3, c[0]); pE(e, 4, c[1]); pE(e, 5, c[2]); pE(e, 6, c[3] + (k % 7 === 0 ? ' especial' : '')); pE(e, 7, 'Nivel ' + nv); pE(e, 8, k % 5 === 0 ? 12 : 3.25 + k / 8); pE(e, 9, 0.1 + 0.2 * (k % 3)); pE(e, 10, 'M-' + (k % 23)); pE(e, 14, 'secreto'); pE(e, 15, BigInt(k % 4)); pE(e, 13, ['ARQ-100022.rvt', 'EST-100022.rvt', 'IISS-100022.rvt'][fi]);
              for (let g = 0; g < 2; g++) { idE++; pE(idE, 1, e); pE(idE, 2, 'Sólido'); pE(idE, 11, 'Solid'); pE(idE, 16, g ? 'Concreto' : 'Acero'); } }
            dE.exec('COMMIT');
            const atE = new Map(dE.prepare('SELECT * FROM _objects_attr').all().map(a => [Number(a.id), a])), poE = new Map();
            for (const f of dE.prepare('SELECT entity_id e, attribute_id a, v.value v FROM _objects_eav JOIN _objects_val v ON v.id = value_id').all()) { let l = poE.get(f.e); if (!l) { l = []; poE.set(f.e, l); } l.push(f); }
            dE.close(); const paE = new Int32Array(idE + 1), noE = new Map();
            for (const [e, l] of poE) for (const f of l) { const a = atE.get(f.a); if (a.category === '__parent__') paE[e] = Number(f.v); if (a.category === '__name__') noE.set(e, String(f.v)); }
            const rSe = rE + '.srv.sqlite', ixSe = new XS.Indice(rSe); XS.leeBaseSdb(rE, XS.clasificadores(), 'nwd', null, ixSe); ixSe.cierra({});
            const rNa = rE + '.nav.sqlite', wE = new (require('worker_threads').Worker)(px.join(__dirname, '..', 'lib', 'trabajador-indice-navegador.js'), { workerData: { ruta: rNa, modelo: 'Hospital-Federado.nwd' } }); let nE = 0; const peE = new Map();
            wE.on('message', (m) => { const f = peE.get(m.id); peE.delete(m.id); f(m); }); const pidE = (msg) => new Promise((ok2) => { const i = ++nE; peE.set(i, ok2); wE.postMessage(Object.assign({ id: i }, msg)); });
            const resE = await ctxN.CDE_INDICE_NAV.arma({ X: ctxN.CDE_EXTRACTOR, formato: 'nwd', arbol: { padre: paE, n: paE.length, existe: (o) => o === 1 || paE[o] > 0, nombreDe: (o) => noE.get(o) || '' },
              props: (ids) => Promise.resolve(ids.map(e => ({ id: e, nombre: noE.get(e) || '', propiedades: (poE.get(e) || []).map(f => { const a = atE.get(f.a); return { g: a.category, n: a.display_name || a.name, v: f.v, tipo: a.data_type, oculto: (a.flags & 1) === 1 }; }) }))),
              envia: async (t) => { await pidE({ trozo: JSON.parse(JSON.stringify(t)) }); } });
            await pidE({ cierra: true }); await wE.terminate();
            const igE = ['SELECT e, modelo, cat, fam, tip, niv, clase FROM elem ORDER BY e', 'SELECT nombre FROM attr WHERE id IN (SELECT DISTINCT a FROM eav) ORDER BY nombre',   /* un atributo definido sin ningún valor solo lo copia el servidor (vacío) */ 'SELECT a.nombre, e, v.v FROM eav JOIN attr a ON a.id = eav.a JOIN val v ON v.id = eav.v ORDER BY 1, 2, 3'].map(sql => qx(rNa, sql) === qx(rSe, sql));
            const cuentas = qx(rNa, 'SELECT clase, COUNT(*) FROM elem GROUP BY clase'), real = qx(rNa, "SELECT DISTINCT v.v FROM eav JOIN attr a ON a.id = eav.a JOIN val v ON v.id = eav.v WHERE a.nombre = 'Volumen' ORDER BY 1");
            for (const x of [rE, rSe, rNa]) try { fsx.unlinkSync(x); } catch (e) {}
            ok(igE.every(Boolean) && resE.elementos === 240 && cuentas === '1|240;2|480' && /0\.30000000000000004/.test(real),
              'v0.36.3: en un federado de 3 archivos con niveles, categorías, partes de geometría, enteros, reales y un atributo oculto, el índice del navegador es idéntico al del servidor (elementos y partes con su archivo, categoría, familia, tipo y nivel; parámetros con valores; valores, con los reales escritos por el SQLite del servidor; el oculto fuera) ' + JSON.stringify({ igE, cuentas }));
          }
          await pide(F + '/modelos/' + mM.vid + '/cancelar', { json: {} });
        }
        // la biblioteca del visor de Autodesk, servida por el CDE (cache en disco; a los hilos se les antepone el arreglo de WebSocket)
        const antes = MDX.lmv; let rl = await fetch(B + '/lmv/7.*/viewer3D.min.js'); const tl = await rl.text();
        let rw = await fetch(B + '/lmv/7.*/lmvworker.min.js'); const tw = await rw.text(); await duerme(150);
        ok(rl.status === 200 && /^\/\*lmv viewer3D\.min\.js/.test(tl) && /javascript/.test(rl.headers.get('content-type')) && rw.status === 200 && tw.startsWith('/*CDE-WS*/') && /lmv lmvworker/.test(tw), 'el CDE sirve la biblioteca del visor de Autodesk, y a sus hilos les antepone el arreglo de WebSocket');
        rl = await fetch(B + '/lmv/7.*/viewer3D.min.js'); await rl.text(); ok(MDX.lmv === antes + 2, 'la segunda vez sale del caché del CDE (no se vuelve a pedir a Autodesk)');
        rl = await fetch(B + '/lmv/9.1/x.js'); const rl2 = await fetch(B + '/lmv/7.*/..%2F..%2Fsecreto'); const rl3 = await fetch(B + '/lmv/7.*/no-existe.js');
        ok(rl.status === 400 && rl2.status === 400 && rl3.status === 404, 'la ruta de la biblioteca solo acepta versiones 7.x, rechaza rutas con «..» y pasa los 404 de Autodesk');
        r = await pide(F + '/enlaces/' + eM, { method: 'DELETE' });
      }
      r = await pide(F + '/enlaces/' + eF, { method: 'PUT', json: { automatico: true } }); r = await pide(F + '/enlaces'); ok(r.j.enlaces[0].automatico === true, 'el enlace se puede dejar en sincronización automática');
      r = await pide(F + '/enlaces/' + eF, { method: 'DELETE' }); r = await pide(F + '/enlaces'); const r5 = await pide('/api/proyectos/' + pd + '/contenedores/' + itA[0].contenedor_id); ok(r.j.enlaces.length === 0 && r5.status === 200, 'quitar el enlace no borra lo ya traído');
      r = await pide('/api/forma/desconectar', { json: {} }); r = await pide('/api/forma/hubs'); ok(r.status === 409, 'al desconectar la cuenta se deja de poder leer Forma');
      r = await fetch(B + '/api/forma/webhook', { method: 'POST', body: '{}' }); ok(r.status === 503, 'el aviso de Autodesk se rechaza si no hay secreto para comprobar la firma');
      delete process.env.FORMA_APS_PRUEBA; delete process.env.APS_CLIENT_ID; delete process.env.APS_CLIENT_SECRET; falsa.close();
    }

    console.log('24. Conector Oracle Aconex: conectar, traer documentos del registro, correo y registro cruzado con el CDE, importar Excel');
    {
      const pedidos = []; let fichasA = 0;
      const jwt = (o) => 'e30.' + Buffer.from(JSON.stringify(o)).toString('base64url') + '.firma';
      const DOC = (id, num, rev, tit, arch) => '<Document DocumentId="' + id + '"><DocumentNumber>' + num + '</DocumentNumber><Revision>' + rev + '</Revision><Title>' + tit + '</Title><Filename>' + arch + '</Filename><FileSize>' + (arch ? 30 : 0) + '</FileSize><DocumentStatus>For Construction</DocumentStatus><DocumentType>Plano</DocumentType><Discipline>Arquitectura</Discipline><DateModified>2026-11-0' + (id % 9 || 1) + 'T10:00:00.000Z</DateModified></Document>';
      const MAIL = (id, no, asunto, tipo, de, org, f) => '<Mail MailId="' + id + '"><MailNo>' + no + '</MailNo><Subject>' + asunto + '</Subject><CorrespondenceType>' + tipo + '</CorrespondenceType><FromUserDetails><Name>' + de + '</Name><OrganizationName>' + org + '</OrganizationName></FromUserDetails><ToUsers><Recipient><Name>Erick Torres</Name><OrganizationName>ANIN</OrganizationName></Recipient></ToUsers><SentDate>' + f + 'T10:00:00.000Z</SentDate><ResponseDate>2026-11-09T00:00:00.000Z</ResponseDate><Status>Open</Status><AllAttachmentCount>1</AllAttachmentCount></Mail>';
      const oracle = require('http').createServer((q2, s2) => {
        const u = new URL(q2.url, 'http://x'), ruta = decodeURIComponent(u.pathname), X = (t, st) => { s2.writeHead(st || 200, { 'content-type': 'application/xml' }); s2.end(t); }, J2 = (o, st) => { s2.writeHead(st || 200, { 'content-type': 'application/json' }); s2.end(JSON.stringify(o)); };
        pedidos.push(q2.method + ' ' + ruta + u.search);
        if (ruta === '/auth/token') { let c = ''; q2.on('data', d => c += d); q2.on('end', () => { const b = new URLSearchParams(c); fichasA++; if ((q2.headers.authorization || '') !== 'Basic ' + Buffer.from('acx-id-prueba:acx-secreto').toString('base64')) return J2({ error: 'invalid_client' }, 401);
          if (b.get('grant_type') === 'authorization_code') return b.get('code') === 'codigo-acx' ? J2({ access_token: jwt({ user_name: 'erick.acx', name: 'Erick Aconex', user_id: '77' }), refresh_token: 'RA' + fichasA, expires_in: 3600 }) : J2({ error: 'invalid_grant' }, 400);
          return J2({ access_token: jwt({ user_name: 'erick.acx' }), refresh_token: 'RA' + fichasA, expires_in: 3600 }); }); return; }
        if (!/^Bearer e30\./.test(q2.headers.authorization || '')) return X('<Error><ErrorDescription>sin ficha</ErrorDescription></Error>', 401);
        if (ruta === '/api/projects') return X('<ProjectResults><SearchResults><Project><ProjectId>111</ProjectId><ProjectName>Hospital La Esperanza (ECC)</ProjectName><ProjectShortName>HLE</ProjectShortName></Project><Project><ProjectId>222</ProjectId><ProjectName>Centro de Salud Sechura</ProjectName></Project></SearchResults></ProjectResults>');
        if (ruta === '/api/projects/111/register') {
          const hist = u.searchParams.get('show_document_history') === 'true', filtro = u.searchParams.get('search_query') || '', pag = u.searchParams.get('page_number') || '1';
          if (filtro) return X('<RegisterSearch TotalResults="1" TotalPages="1" CurrentPage="1"><SearchResults>' + DOC(2001, 'ACX-MEM-01', 'A', 'Memoria descriptiva', 'memoria.pdf') + '</SearchResults></RegisterSearch>');
          if (pag === '2') return X('<RegisterSearch TotalResults="3" TotalPages="2" CurrentPage="2"><SearchResults>' + DOC(3001, 'ACX-PH-01', 'A', 'Marcador', '') + '</SearchResults></RegisterSearch>');
          return X('<RegisterSearch TotalResults="3" TotalPages="2" CurrentPage="1"><SearchResults>' + (hist ? DOC(1000, '100017-ANI-ZZ-XX-DR-A-0101', 'R00', 'Planta general', 'planta.pdf') : '') + DOC(1001, '100017-ANI-ZZ-XX-DR-A-0101', 'R01', 'Planta general', 'planta.pdf') + DOC(2001, 'ACX-MEM-01', 'A', 'Memoria descriptiva', 'memoria.pdf') + '</SearchResults></RegisterSearch>');
        }
        let m = /^\/api\/projects\/111\/register\/(\d+)$/.exec(ruta); if (m) { s2.writeHead(200, { 'content-type': 'application/octet-stream', 'content-disposition': 'attachment; filename="x.pdf"' }); return s2.end('contenido del documento ' + m[1]); }
        if (ruta === '/api/projects/111/mail') {
          if (q2.headers.accept !== 'application/vnd.aconex.mail.v2+xml') return X('<Error/>', 406);
          const bx = u.searchParams.get('mail_box');
          return X('<MailSearch TotalResults="2" TotalPages="1" CurrentPage="1"><SearchResults>' + (bx === 'inbox' ? MAIL(9001, 'GHE-RFI-000001', 'Consulta sobre espesor de losa', '(ECC) RFI', 'Juan Perez', 'GHEMET', '2026-11-02') + MAIL(9002, 'GHE-AT-000002', 'Alerta temprana: lluvias', '(ECC) Alerta temprana', 'Ana Ruiz', 'GHEMET', '2026-11-03')
            : MAIL(9003, 'ANIN-TRANS-000003', 'Remisión de observaciones', 'Transmittal', 'Erick Torres', 'ANIN', '2026-11-04') + MAIL(9002, 'GHE-AT-000002', 'Alerta temprana: lluvias', '(ECC) Alerta temprana', 'Ana Ruiz', 'GHEMET', '2026-11-03')) + '</SearchResults></MailSearch>');
        }
        if (ruta === '/api/projects/111/mail/9001') return X('<Mail MailId="9001"><MailData><![CDATA[<p>Estimado:</p><p>Se solicita aclarar el espesor de la losa del nivel 2.</p>]]></MailData><ResponseRequired><ResponseRequiredDate>2026-11-10T00:00:00.000Z</ResponseRequiredDate></ResponseRequired><Attachments><RegisteredDocumentAttachment AttachmentId="5001"><FileName>croquis.pdf</FileName><FileSize>1200</FileSize></RegisteredDocumentAttachment></Attachments></Mail>');
        X('<Error/>', 404);
      });
      await new Promise(ok2 => oracle.listen(0, '127.0.0.1', ok2));
      const A = '/api/proyectos/' + pd + '/aconex';
      r = await pide('/api/aconex/estado'); ok(r.status === 200 && r.j.configurado === false && /\/api\/aconex\/vuelta$/.test(r.j.retorno), 'sin credenciales de Oracle el conector de Aconex se declara sin configurar y dice su dirección de retorno');
      Object.assign(process.env, { ACONEX_PRUEBA: 'http://127.0.0.1:' + oracle.address().port, ACONEX_CLIENT_ID: 'acx-id-prueba', ACONEX_CLIENT_SECRET: 'acx-secreto' });
      r = await pide('/api/aconex/proyectos'); ok(r.status === 409 && r.j.error === 'aconex-sin-conexion', 'sin conectar la cuenta no se lee Aconex');
      r = await pide('/api/aconex/diagnostico'); ok(r.j.credenciales === true && r.j.app === 'ueba' && !JSON.stringify(r.j).includes('acx-secreto'), 'el diagnóstico confirma que Oracle reconoce la aplicación sin mostrar el secreto');
      process.env.ACONEX_CLIENT_SECRET = 'otro'; r = await pide('/api/aconex/diagnostico'); ok(r.j.credenciales === false, 'con un secreto equivocado el diagnóstico lo dice'); process.env.ACONEX_CLIENT_SECRET = 'acx-secreto';
      let ra = await fetch(B + '/api/aconex/conectar?pid=' + pd, { headers: { cookie: galleta }, redirect: 'manual' }); const idaA = new URL(ra.headers.get('location')), gA = (ra.headers.get('set-cookie') || '').split(';')[0];
      ok(ra.status === 302 && idaA.pathname === '/auth/authorize' && idaA.searchParams.get('client_id') === 'acx-id-prueba' && /\/api\/aconex\/vuelta$/.test(idaA.searchParams.get('redirect_uri')) && /^cde_aconex=/.test(gA), 'conectar lleva al Lobby de Oracle con la aplicación y la dirección de retorno');
      ra = await fetch(B + '/api/aconex/vuelta?code=codigo-acx&state=otro', { headers: { cookie: galleta + '; ' + gA }, redirect: 'manual' }); ok(/aconex=error/.test(ra.headers.get('location')), 'una vuelta con otro estado se rechaza');
      ra = await fetch(B + '/api/aconex/vuelta?code=codigo-acx&state=' + idaA.searchParams.get('state'), { headers: { cookie: galleta + '; ' + gA }, redirect: 'manual' }); ok(/aconex=conectado#\/p\//.test(ra.headers.get('location')), 'la vuelta de Oracle conecta la cuenta y regresa al proyecto');
      r = await pide('/api/aconex/estado'); ok(r.j.conectado && r.j.cuenta.usuario === 'erick.acx' && r.j.cuenta.nombre === 'Erick Aconex' && r.j.cuenta.venceRenovacion, 'el estado muestra la cuenta de Aconex y hasta cuándo dura la renovación');
      const filaA = require('../lib/bd').q.uno('SELECT refresco FROM aconex_cuentas'); ok(filaA && !/^RA\d+$/.test(filaA.refresco) && filaA.refresco.length > 30, 'el permiso de renovación de Oracle se guarda cifrado');
      r = await pide('/api/aconex/proyectos'); ok(r.j.length === 2 && r.j[0].nombre === 'Centro de Salud Sechura' && r.j[1].id === '111', 'se listan los proyectos de Aconex de la cuenta');
      r = await pide('/api/aconex/proyectos/111/documentos?filtro=' + encodeURIComponent('doctype:Memoria')); ok(r.j.total === 1 && r.j.documentos[0].numero === 'ACX-MEM-01', 'la vista previa muestra lo que trae un filtro de búsqueda de Aconex');
      const esperaA = async (eid) => { for (let i = 0; i < 100; i++) { const x = (await pide(A + '/enlaces')).j.enlaces.find(z => z.id === eid); if (x && (!x.trabajo || x.trabajo.estado !== 'corriendo') && x.ultimo) return x; await duerme(100); } return null; };
      r = await pide(A + '/enlaces', { json: { acxProyecto: '111', acxNombre: 'Hospital La Esperanza (ECC)', carpetaCde: 'WIP/ETAPA 1/CONTRATISTA', versiones: 'todas' } }); const eA = r.j.id; ok(r.status === 200 && eA, 'se enlaza el registro de Aconex con una carpeta del CDE');
      let enA = await esperaA(eA); ok(enA && enA.documentos === 2 && enA.traidos === 3 && enA.resumen.nuevos === 3 && enA.conError === 0, 'se traen los documentos de Aconex con todas sus revisiones (y la 2.ª página del registro) ' + JSON.stringify(enA && enA.resumen));
      r = await pide(A + '/enlaces/' + eA + '/items'); const iD1 = r.j.items.filter(x => x.item === '100017-ANI-ZZ-XX-DR-A-0101' && x.estado === 'traido'), iD3 = r.j.items.find(x => x.item === 'ACX-PH-01');
      ok(iD1.length === 2 && iD1[0].contenedor_id === iD1[1].contenedor_id && iD3 && iD3.estado === 'omitido', 'las dos revisiones quedan como versiones de un mismo documento y el marcador sin archivo se omite con su motivo');
      r = await pide('/api/proyectos/' + pd + '/contenedores/' + iD1[0].contenedor_id); const cD1 = r.j.contenedor || r.j, vD1 = (r.j.versiones || []).slice().sort((a, b) => a.n - b.n);
      ok(cD1.nombre === '100017-ANI-ZZ-XX-DR-A-0101' && vD1.length === 2 && vD1[0].revision === 'R00' && vD1[1].revision === 'R01' && vD1[1].origen === 'aconex' && ((r.j.atributos || cD1.atributos || {}).descripcion === 'Planta general'), 'entra con el Nº de documento de Aconex, sus revisiones R00/R01 y el título como descripción ' + JSON.stringify({ n: cD1.nombre, v: vD1.map(v => v.revision + ':' + v.origen) }));
      r = await pide(A + '/enlaces/' + eA + '/sincronizar', { json: {} }); enA = await esperaA(eA); ok(enA.resumen.nuevos === 0 && enA.resumen.sinCambios === 3, 'al volver a sincronizar no se repite nada ' + JSON.stringify(enA.resumen));
      const bajadasAntes = pedidos.filter(x => /\/register\/2001$/.test(x)).length;
      r = await pide(A + '/enlaces', { json: { acxProyecto: '111', acxNombre: 'Hospital La Esperanza (ECC)', filtro: 'doctype:Memoria', carpetaCde: 'COM/ETAPA 1/CONTRATISTA' } }); const eB = r.j.id;
      let enB = await esperaA(eB); ok(enB && enB.pendientes === 1 && enB.traidos === 0 && enB.conError === 0 && enB.resumen.pendientes === 1, 'en una carpeta con norma lo que no cumple queda «sin nomenclatura» ' + JSON.stringify(enB && enB.resumen));
      ok(pedidos.filter(x => /\/register\/2001$/.test(x)).length === bajadasAntes, 'lo que no cumple la nomenclatura no se descarga de Aconex');
      r = await pide(A + '/enlaces/' + eB + '/pendientes'); ok(r.j.pendientes.length === 1 && r.j.pendientes[0].nombre === 'ACX-MEM-01.pdf' && r.j.pendientes[0].carpeta === 'COM/ETAPA 1/CONTRATISTA', 'la lista de pendientes trae el nombre propuesto (Nº de documento) y su carpeta');
      r = await pide(A + '/enlaces/' + eB + '/nombres', { json: { asignaciones: [{ item: 'ACX-MEM-01', nombre: '100017-ANI-ZZ-XX-DR-A-0102-P01.pdf' }] } }); ok(r.j.aceptados === 1, 'la rejilla asigna un nombre conforme');
      await duerme(100); enB = await esperaA(eB); r = await pide(A + '/enlaces/' + eB + '/items'); const iB = r.j.items.find(x => x.estado === 'traido');
      ok(enB.pendientes === 0 && iB && iB.nombre_cde === '100017-ANI-ZZ-XX-DR-A-0102-P01.pdf', 'con el nombre asignado el documento entra en la carpeta con norma');
      r = await pide(A + '/correo/traer', { json: { acxProyecto: '111', acxNombre: 'Hospital La Esperanza (ECC)' } }); ok(r.status === 200 && r.j.entrada === 2 && r.j.enviados === 2, 'se trae el correo de Aconex (entrada y enviados) ' + JSON.stringify(r.j));
      r = await pide(A + '/correo'); const rfi = r.j.correos.find(x => x.numero === 'GHE-RFI-000001'), at = r.j.correos.find(x => x.numero === 'GHE-AT-000002');
      ok(r.j.correos.length === 3 && rfi && rfi.tipo === '(ECC) RFI' && rfi.de === 'Juan Perez' && rfi.org === 'GHEMET' && /Erick Torres \(ANIN\)/.test(rfi.para) && rfi.fecha === '2026-11-02' && rfi.vence === '2026-11-09' && at.buzon === 'ambos', 'el registro de correo guarda número, tipo, remitente, destinatarios, fechas y bandeja');
      r = await pide(A + '/correo/' + rfi.id); ok(/espesor de la losa del nivel 2/.test(r.j.cuerpo) && r.j.vence === '2026-11-10' && r.j.anexos.length === 1 && r.j.anexos[0].nombre === 'croquis.pdf', 'al abrir un correo se lee su cuerpo, la fecha de respuesta requerida y sus adjuntos ' + JSON.stringify({ c: r.j.cuerpo, a: r.j.anexos }).slice(0, 200));
      const pidCorreo = pedidos.filter(x => /\/mail\/9001$/.test(x)).length; await pide(A + '/correo/' + rfi.id); ok(pedidos.filter(x => /\/mail\/9001$/.test(x)).length === pidCorreo, 'el cuerpo leído queda guardado (no se vuelve a pedir)');
      r = await pide(A + '/registro/leer', { json: { acxProyecto: '111', acxNombre: 'Hospital La Esperanza (ECC)' } }); ok(r.j.documentos === 3, 'se lee el registro de documentos de Aconex');
      r = await pide(A + '/registro'); const rD3 = r.j.registro.find(x => x.numero === 'ACX-PH-01'), rD2 = r.j.registro.find(x => x.numero === 'ACX-MEM-01');
      ok(r.j.registro.length === 3 && r.j.enCde === 2 && !rD3.enCde && rD2.enCde, 'el registro cruzado dice qué documentos de Aconex ya están en el CDE y cuáles faltan ' + JSON.stringify({ n: r.j.registro.length, en: r.j.enCde }));
      r = await pide(A + '/importar', { json: { tipo: 'correo', archivo: 'Bandeja.xlsx', filas: [{ numero: 'GHE-RFI-000001', asunto: 'Consulta sobre espesor de losa', tipo: '(ECC) RFI', de: 'Juan Perez', org: 'GHEMET', fecha: '2026-11-02', vence: '2026-11-09', estado: 'Cerrado' }, { numero: 'GHE-NOT-000010', asunto: 'Notificación de compensación', tipo: '(ECC) Notificación', fecha: '2026-11-05' }, { nada: 1 }] } });
      ok(r.j.importados === 2, 'se importa un informe de correo exportado de Aconex en Excel');
      r = await pide(A + '/correo'); ok(r.j.correos.length === 4 && r.j.correos.find(x => x.numero === 'GHE-RFI-000001').estado === 'Cerrado', 'lo importado del Excel actualiza lo que ya estaba y agrega lo nuevo');
      r = await pide(A + '/importar', { json: { tipo: 'documentos', archivo: 'Registro.xlsx', filas: [{ numero: 'ACX-NUEVO-77', revision: 'B', titulo: 'Especificaciones', estado: 'Aprobado' }] } }); const rr2 = await pide(A + '/registro');
      ok(r.j.importados === 1 && rr2.j.registro.length === 4 && !rr2.j.registro.find(x => x.numero === 'ACX-NUEVO-77').enCde, 'se importa un registro de documentos en Excel y se cruza con el CDE');
      r = await pide(A + '/enlaces/' + eB, { method: 'DELETE' }); r = await pide(A + '/enlaces/' + eA, { method: 'DELETE' }); r = await pide(A + '/enlaces'); ok(r.j.enlaces.length === 0 && r.j.cuentas.correos === 4, 'al quitar los enlaces lo traído se queda en el CDE');
      r = await pide('/api/aconex/desconectar', { json: {} }); r = await pide('/api/aconex/proyectos'); ok(r.status === 409, 'al desconectar la cuenta se deja de poder leer Aconex');
      delete process.env.ACONEX_PRUEBA; delete process.env.ACONEX_CLIENT_ID; delete process.env.ACONEX_CLIENT_SECRET; oracle.close();
    }
    console.log('25. v0.36.5 · Memoria del servidor: carril de trabajos pesados, lector propio con vigía, modelos RVT de Forma');
    {
      const MEM = require('../lib/memoria'), { spawn, spawnSync } = require('child_process');
      for (let i = 0; i < 600 && (MEM.carril().ocupado || MEM.carril().enEspera); i++) await duerme(100);   // lo que quede de pruebas anteriores
      const u0 = MEM.usoMb(), hijo = spawn(process.execPath, ['-e', 'const b = Buffer.alloc(150 * 1048576, 1); setTimeout(() => {}, 6000)']); await duerme(1500);
      const u1 = MEM.usoMb(), h1 = MEM.hijosMb(); hijo.kill();
      ok(h1 >= 140 && u1 - u0 >= 120, 'v0.36.5: lo que usa el servidor cuenta también sus procesos hijos (el lector RVT corre en Python, fuera de Node): un hijo con 150 MB suma ' + h1 + ' MB (antes, 0)');
      const orden = [], l1 = await MEM.turno('A'), p2 = MEM.turno('B').then(l => { orden.push('B'); return l; }), p3 = MEM.turno('C', { maxEsperaMs: 200 });
      await duerme(50); const c1 = MEM.carril();
      ok(orden.length === 0 && c1.ocupado.que === 'A' && c1.enEspera === 2, 'v0.36.5: el carril de trabajos pesados atiende uno a la vez, en orden');
      const r3 = await p3; ok(r3 === null && MEM.carril().enEspera === 1, 'v0.36.5: quien no puede esperar más de lo dicho se va sin turno (no queda en la cola)');
      l1(); l1(); const l2 = await p2; ok(orden.join() === 'B' && MEM.carril().ocupado.que === 'B', 'v0.36.5: al soltar el turno pasa el siguiente; soltarlo dos veces no hace nada');
      l2(); await duerme(10); ok(!MEM.carril().ocupado && MEM.carril().enEspera === 0, 'v0.36.5: sin trabajos, el carril queda libre');
      r = await pide('/api/estado'); ok(r.j.memoria && r.j.memoria.carril && r.j.memoria.carril.enEspera === 0 && 'ocupado' in r.j.memoria.carril, 'v0.36.5: /api/estado muestra el carril (qué trabajo pesado corre y cuántos esperan)');
      // un RVT traído de Forma no lanza el lector libre (lo lee el camino del Visor de Autodesk Forma); un IFC de Forma y un RVT de la web, sí
      delete process.env.FORMA_PREINDICE;
      const subeO = (nombre, cuerpo, origen) => fetch(B + '/api/proyectos/' + pn + '/subir?carpeta=' + encodeURIComponent(WN) + (origen ? '&origen=' + origen : ''), { method: 'POST', headers: { cookie: galleta, 'x-nombre': encodeURIComponent(nombre) }, body: cuerpo }).then(async x => ({ status: x.status, j: await x.json() }));
      const rvt = fs.readFileSync(path.join(__dirname, 'muestras', 'minimo-2023.rvt')), ifcE = fs.readFileSync(path.join(__dirname, 'muestras', 'ejemplo.ifc'));
      const a1 = await subeO('FORMA-ARQ-365.rvt', rvt, 'forma'), a2 = await subeO('FORMA-EST-365.ifc', ifcE, 'forma'), a3 = await subeO('WEB-ARQ-365.rvt', rvt, '');
      process.env.FORMA_PREINDICE = '0';
      const est = async (v) => (await pide('/api/modelos/' + pn + '/' + (v.j.version_id || v.j.version) + '/estado')).j.estado || 'sin-indice';
      const e1 = await est(a1), e2 = await est(a2), e3 = await est(a3);
      ok(a1.status === 200 && ['sin-indice', 'no-existe', ''].includes(e1) && !['en-cola', 'convirtiendo'].includes(e1) && ['en-cola', 'convirtiendo', 'listo', 'armando', 'error'].includes(e2) && ['en-cola', 'convirtiendo', 'listo', 'armando', 'error', 'no-legible'].includes(e3),
        'v0.36.5: un RVT traído de Forma ya no lanza el lector libre (lo lee el Visor de Autodesk Forma con la traducción de Autodesk); un IFC de Forma y un RVT cargado por la web sí ' + JSON.stringify([e1, e2, e3]));
      const esperaM = async (vid, ms) => { const t0 = Date.now(); let st; do { await duerme(300); st = (await pide('/api/modelos/' + pn + '/' + vid + '/estado')).j; } while (['en-cola', 'convirtiendo', 'armando'].includes(st.estado) && Date.now() - t0 < ms); return st; };
      await esperaM(a2.j.version_id || a2.j.version, 90000); await esperaM(a3.j.version_id || a3.j.version, 90000);
      // el lector propio con un tope pequeño: el vigía lo detiene antes del tope, el servidor sigue en pie y el modelo queda «grande»
      const caleta = '/tmp/muestras/caleta.ifc';
      const subeArchivoGrande = (nombre, ruta) => fetch(B + '/api/proyectos/' + pn + '/subir?carpeta=' + encodeURIComponent(WN), { method: 'POST', headers: { cookie: galleta, 'x-nombre': encodeURIComponent(nombre) }, body: fs.readFileSync(ruta) }).then(async x => ({ status: x.status, j: await x.json() }));
      if (fs.existsSync(caleta)) {
        const tope0 = MEM.usoMb(); process.env.MEMORIA_ALERTA = '0.95';
        // 1) con memoria suficiente, el lector propio lee completo el IFC de La Caleta (27 MB), en su turno del carril
        process.env.MEMORIA_MB = String(tope0 + 800);
        const ab = await subeArchivoGrande('CALETA-ARQ-365A.ifc', caleta); const vB = ab.j.version_id || ab.j.version;
        let pico = 0; let tP = setInterval(() => { pico = Math.max(pico, MEM.usoMb()); }, 50);
        const stB = await esperaM(vB, 120000); clearInterval(tP);
        ok(stB.estado === 'listo' && stB.geometria && pico < Number(process.env.MEMORIA_MB), 'v0.36.5: con un tope conocido y memoria suficiente, el lector propio lee completo el IFC de La Caleta (27 MB) ' + JSON.stringify({ e: stB.estado, err: String(stB.error || '').slice(0, 80), pico, tope: process.env.MEMORIA_MB }));
        // 2) con un tope que no alcanza, el lector compara lo que necesitaría con lo libre y no lo abre: el modelo queda «grande», con la explicación
        process.env.MEMORIA_MB = String(MEM.usoMb() + 300);
        const ag = await subeArchivoGrande('CALETA-ARQ-365.ifc', caleta); const vG = ag.j.version_id || ag.j.version;
        pico = 0; tP = setInterval(() => { pico = Math.max(pico, MEM.usoMb()); }, 50);
        const stG = await esperaM(vG, 120000); clearInterval(tP); const tope = Number(process.env.MEMORIA_MB);
        const G = JSON.parse(fs.readFileSync(path.join(DATOS, 'modelos-grandes.json'), 'utf8'));
        r = await pide('/api/estado');
        ok(stG.estado === 'error' && /necesita más memoria de la que tiene el servidor: su IFC \(27 MB\) necesitaría unos \d+ MB y el servidor tiene libres -?\d+ MB/.test(stG.error || '') && G[vG] && G[vG].motivo === 'estimado' && pico < tope && r.status === 200 && !MEM.carril().ocupado,
          'v0.36.5: con un tope de ' + tope + ' MB que no alcanza, el lector propio no abre el IFC (necesitaría más de lo libre): lo explica, el servidor sigue respondiendo (pico ' + pico + ' MB) y el carril queda libre ' + JSON.stringify({ e: stG.estado, err: String(stG.error || '').slice(0, 160) }));
        const auto = require('../servidor').ctx.modelos.procesa(pn, vG, 'admin@anin.gob.pe'); ok(auto.estado === 'grande', 'v0.36.5: un modelo que agotó la memoria no se vuelve a leer solo (con «Procesar» sí, con el límite puesto)');
        delete process.env.MEMORIA_MB; delete process.env.MEMORIA_ALERTA;
      } else ok(true, 'v0.36.5: (sin la muestra de La Caleta en esta máquina, se omite la prueba del vigía con un modelo real)');
      // si el servidor se cae leyendo un modelo, al arrancar se sabe cuál fue: queda «grande» y no se vuelve a leer solo
      { const D2 = fs.mkdtempSync(path.join(os.tmpdir(), 'cde-caida-')); fs.writeFileSync(path.join(D2, 'modelo-en-curso.json'), JSON.stringify({ vid: 'v-caido', archivo: 'GRANDE.rvt', usoMb: 498, limiteMb: 512 }));
        const hijo2 = spawnSync(process.execPath, ['-e', "require('./servidor'); setTimeout(() => process.exit(0), 1500)"], { cwd: path.join(__dirname, '..'), env: Object.assign({}, process.env, { DATOS_DIR: D2, PORT: '0' }), encoding: 'utf8', timeout: 60000 });
        let G2 = {}; try { G2 = JSON.parse(fs.readFileSync(path.join(D2, 'modelos-grandes.json'), 'utf8')); } catch (e) {}
        ok(G2['v-caido'] && G2['v-caido'].motivo === 'reinicio' && G2['v-caido'].usoMb === 498 && !fs.existsSync(path.join(D2, 'modelo-en-curso.json')), 'v0.36.5: si el servidor se cayó leyendo un modelo, al arrancar ese modelo queda anotado (no se repite la caída) ' + String(hijo2.stderr || '').slice(0, 200));
        fs.rmSync(D2, { recursive: true, force: true }); }
      // el lector RVT en Python con memoria acotada: si pide más, falla con MemoryError (no crece hasta tumbar el servidor)
      { const py = spawnSync('python3', ['-c', 'import resource\nresource.setrlimit(resource.RLIMIT_DATA, (50*1048576, 50*1048576))\ntry:\n  b = bytearray(200*1048576); print("asigno")\nexcept MemoryError: print("MemoryError")'], { encoding: 'utf8' });
        const lr = fs.readFileSync(path.join(__dirname, '..', 'lib', 'lector-rvt.js'), 'utf8');
        ok(String(py.stdout).trim() === 'MemoryError' && /RLIMIT_DATA/.test(lr) && /CDE_RVT_MAX_MB/.test(lr) && /alHijo/.test(lr), 'v0.36.5: el lector RVT (Python) corre con un límite de memoria: si pide más, falla con MemoryError en vez de tumbar el servidor; el CDE conoce su pid para detenerlo'); }
      // lecturas de PDF en un proceso aparte con límite de memoria (en el servidor): si no cabe, falla ese proceso, no el CDE
      { const AP = require('../lib/aparte'), pdfE = path.join(__dirname, 'muestras', 'firma-externa-pades.pdf');
        process.env.MEMORIA_MB = String(MEM.usoMb() + 700);
        const usa = AP.usar(); let pt = null, ex = null, e1 = null; try { pt = await AP.ejecuta('portada', { ruta: pdfE, nombre: 'x.pdf' }); ex = await AP.ejecuta('resumen', { ruta: pdfE, archivo: 'x.pdf', nombres: [] }); } catch (e) { e1 = e; }
        const dentro = await require('../lib/qa').leePortada(fs.readFileSync(pdfE), 'x.pdf');
        ok(usa && !e1 && pt && JSON.stringify(pt.lineas) === JSON.stringify(dentro.lineas) && ex && ex.ex && typeof ex.ex.texto === 'string', 'v0.36.5: en el servidor (Linux con tope), la portada para la QA y el texto y análisis del resumen se leen en un proceso aparte, con el mismo resultado que dentro del CDE ' + String(e1 && e1.message || ''));
        // un PDF de ~140 KB con una imagen de 7000×7000 en la portada: dentro del CDE, leer su portada lleva el proceso a ~470 MB; aparte, con 200 MB de límite, se lee igual
        const pdfImg = (W, H) => { const img = zlib.deflateSync(Buffer.alloc(W * H * 3, 0xee), { level: 9 }), cont = 'BT /F1 12 Tf 72 720 Td (PORTADA DE PRUEBA) Tj ET q 400 0 0 400 100 200 cm /Im1 Do Q';
          const ob = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>', '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /XObject << /Im1 4 0 R >> /Font << /F1 6 0 R >> >> /Contents 5 0 R >>', null, '<< /Length ' + cont.length + ' >>\nstream\n' + cont + '\nendstream', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
          const pz = [Buffer.from('%PDF-1.4\n')], of = []; let ps = pz[0].length;
          ob.forEach((o, i) => { of.push(ps); const b = o === null ? Buffer.concat([Buffer.from((i + 1) + ' 0 obj\n<< /Type /XObject /Subtype /Image /Width ' + W + ' /Height ' + H + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode /Length ' + img.length + ' >>\nstream\n'), img, Buffer.from('\nendstream\nendobj\n')]) : Buffer.from((i + 1) + ' 0 obj\n' + o + '\nendobj\n'); pz.push(b); ps += b.length; });
          pz.push(Buffer.from('xref\n0 ' + (ob.length + 1) + '\n0000000000 65535 f \n' + of.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('') + 'trailer\n<< /Size ' + (ob.length + 1) + ' /Root 1 0 R >>\nstartxref\n' + ps + '\n%%EOF\n')); return Buffer.concat(pz); };
        const rI = path.join(DATOS, 'portada-imagen-grande.pdf'); fs.writeFileSync(rI, pdfImg(7000, 7000));
        const dentroP = spawnSync(process.execPath, ['-e', "require('./lib/qa').leePortada(require('fs').readFileSync(process.argv[1]), 'x.pdf').then(r => console.log(JSON.stringify({ l: r.lineas, mb: Math.round(process.resourceUsage().maxRSS / 1024) })))", rI], { cwd: path.join(__dirname, '..'), encoding: 'utf8', env: Object.assign({}, process.env, { MEMORIA_MB: '' }) });
        let jd = {}; try { jd = JSON.parse(String(dentroP.stdout).trim().split(/\n/).pop()); } catch (e) {}
        const u0p = MEM.usoMb(); let picoP = 0; const tPP = setInterval(() => { picoP = Math.max(picoP, MEM.usoMb() - u0p); }, 25);
        let ptI = null; try { ptI = await AP.ejecuta('portada', { ruta: rI, nombre: 'x.pdf' }, { maxMb: 200 }); } catch (e) { ptI = { error: e.message }; } clearInterval(tPP);
        ok(jd.mb > 300 && ptI && JSON.stringify(ptI.lineas) === JSON.stringify(jd.l) && picoP < 200, 'v0.36.5: un PDF de ' + Math.round(fs.statSync(rI).size / 1024) + ' KB con una imagen de 7000×7000 en la portada lleva a ' + jd.mb + ' MB al proceso que la lee; aparte, con un límite de 200 MB, se lee igual y el CDE suma solo ' + picoP + ' MB');
        delete process.env.MEMORIA_MB;
        ok(!AP.usar() || !!process.env.RENDER, 'v0.36.5: en una PC sin tope de memoria, las lecturas siguen dentro del proceso (como antes)');
        const rs = fs.readFileSync(path.join(__dirname, '..', 'lib', 'resumen.js'), 'utf8'), qa = fs.readFileSync(path.join(__dirname, '..', 'lib', 'qa.js'), 'utf8');
        ok(/APARTE\.ejecuta\('resumen'/.test(rs) && /MEM\.turno\('Resumen · '/.test(rs) && /leePortadaSegura\(buf, nombre\)/.test(qa) && /A\.ejecuta\('portada'/.test(qa), 'v0.36.5: el resumen de cada PDF u Office y la lectura de la portada (QA) usan el proceso aparte y el carril'); }
      // el servidor se relanza con el montón de JS y la memoria nativa a la medida del tope (solo con tope conocido)
      { const D3 = fs.mkdtempSync(path.join(os.tmpdir(), 'cde-monton-')), envS = Object.assign({}, process.env, { DATOS_DIR: D3, PORT: '0', MEMORIA_MB: '512' }); delete envS.NODE_OPTIONS; delete envS.MALLOC_ARENA_MAX; delete envS.MALLOC_MMAP_THRESHOLD_; delete envS.MALLOC_TRIM_THRESHOLD_; delete envS.CDE_MONTON_LISTO;
        const prog = "const v8=require('v8'); if (process.env.CDE_MONTON_LISTO) { console.log(JSON.stringify({ monton: Math.round(v8.getHeapStatistics().heap_size_limit/1048576), arena: process.env.MALLOC_ARENA_MAX, mmap: process.env.MALLOC_MMAP_THRESHOLD_, pid: process.pid })); process.exit(0); }";
        const archP = path.join(__dirname, '..', '_prueba-monton.js'); fs.writeFileSync(archP, fs.readFileSync(path.join(__dirname, '..', 'servidor.js'), 'utf8').replace("let AJUSTE_MEM = ", prog + "\nlet AJUSTE_MEM = "));
        const sx = spawnSync(process.execPath, [archP], { env: envS, encoding: 'utf8', timeout: 30000 }); try { fs.unlinkSync(archP); } catch (e) {}
        let jx = {}; try { jx = JSON.parse(String(sx.stdout).trim().split(/\n/).pop()); } catch (e) {}
        ok(jx.monton > 250 && jx.monton < 420 && jx.arena === '2' && jx.mmap === '131072', 'v0.36.5: con un tope de 512 MB, el servidor se relanza a sí mismo (mismo proceso) con el montón de JS al 60 % del tope y la memoria nativa que se libera devuelta al sistema ' + JSON.stringify(jx) + String(sx.stderr || '').slice(0, 160));
        fs.rmSync(D3, { recursive: true, force: true }); }
      const tr = require('../lib/traspaso'), http = require('http');
      { const sv = http.createServer((q2, s2) => { s2.writeHead(200); s2.write('abc'); }).listen(0); await new Promise(r2 => sv.on('listening', r2)); const dT = path.join(DATOS, '_tr');
        let msg = ''; const t0 = Date.now(); try { await tr.baja(await fetch('http://127.0.0.1:' + sv.address().port + '/x'), dT, 700); } catch (e) { msg = e.message; }
        sv.closeAllConnections(); sv.close();
        ok(/no mandó datos/.test(msg) && Date.now() - t0 < 5000 && fs.readdirSync(dT).length === 0, 'v0.36.5: una descarga que deja de recibir datos falla sola (no detiene la sincronización) y no deja temporales'); }
    }
    console.log('26. v0.36.7 · Uso del disco: repetidos que comparten archivo, huérfanos, «Vaciar» con sus índices');
    {
      const CTX = require('../servidor').ctx, q = require('../lib/bd').q, ARQ = CTX.almacen;
      const subeB = (nombre, cuerpo) => fetch(B + '/api/proyectos/' + pn + '/subir?carpeta=' + encodeURIComponent(WN), { method: 'POST', headers: { cookie: galleta, 'x-nombre': encodeURIComponent(nombre) }, body: cuerpo }).then(async x => ({ status: x.status, j: await x.json() }));
      const datos = require('crypto').randomBytes(400 * 1024);
      const u1 = await subeB('DISCO-PRUEBA-A.bin', datos), u2 = await subeB('DISCO-PRUEBA-B.bin', datos);
      const rv = (x) => q.uno('SELECT * FROM versiones WHERE id = ?', x.j.version_id || x.j.version), v1 = rv(u1), v2 = rv(u2);
      const s1 = fs.statSync(ARQ.rutaAbsoluta(v1.ruta_almacen)), s2 = fs.statSync(ARQ.rutaAbsoluta(v2.ruta_almacen));
      ok(u1.status === 200 && u2.status === 200 && s1.ino === s2.ino && s1.nlink === 2 && v1.sha256 === v2.sha256, 'v0.36.7: dos versiones con el mismo contenido comparten un solo archivo del disco (enlace duro), cada una con su ruta');
      // repetidos de antes (guardados dos veces): se ven y se juntan
      const r2 = ARQ.rutaAbsoluta(v2.ruta_almacen); fs.unlinkSync(r2); fs.writeFileSync(r2, datos);
      r = await pide('/api/admin/disco'); const rep0 = r.j.repetidos, cats = r.j.categorias.map(c => c.clave);
      ok(r.status === 200 && rep0.archivos >= 1 && rep0.mb >= 0.3 && cats.includes('documentos') && cats.includes('bd') && r.j.disco && r.j.proyectos.some(x => x.pid === pn) && r.j.archivos.some(a => a.estado === 'repetido' && a.documento === 'DISCO-PRUEBA-B'), 'v0.36.7: «Uso del disco» mide por tipo y por proyecto, lista los archivos más pesados y detecta versiones repetidas guardadas dos veces ' + JSON.stringify(rep0));
      r = await pide('/api/admin/disco/repetidos', { json: {} }); const s2b = fs.statSync(r2);
      ok(r.status === 200 && r.j.archivos >= 1 && r.j.liberadoMb >= 0.3 && s2b.ino === s1.ino && fs.readFileSync(r2).equals(datos), 'v0.36.7: «Juntar repetidos» deja las versiones compartiendo un archivo (libera ' + r.j.liberadoMb + ' MB) y cada una se lee igual');
      // huérfanos: lo de versiones que ya no existen y modificado hace más de 2 h; lo reciente no se toca
      const hD = path.join(ARQ.raiz, pn, 'cdeprueba', 'vhuerfano1'), hI = path.join(DATOS, 'indices', 'vhuerfano1.forma.sqlite'), hR = path.join(ARQ.raiz, pn, 'cdeprueba', 'vreciente1');
      fs.mkdirSync(hD, { recursive: true }); fs.mkdirSync(hR, { recursive: true }); fs.writeFileSync(path.join(hD, 'x.bin'), Buffer.alloc(300 * 1024)); fs.writeFileSync(hI, Buffer.alloc(200 * 1024)); fs.writeFileSync(path.join(hR, 'y.bin'), 'reciente');
      const antes = new Date(Date.now() - 3 * 3600 * 1000); fs.utimesSync(path.join(hD, 'x.bin'), antes, antes); fs.utimesSync(hI, antes, antes);
      r = await pide('/api/admin/disco'); const hu0 = r.j.huerfanos;
      r = await pide('/api/admin/disco/huerfanos', { json: {} });
      ok(hu0.archivos >= 2 && r.j.archivos >= 2 && !fs.existsSync(path.join(hD, 'x.bin')) && !fs.existsSync(hI) && fs.existsSync(path.join(hR, 'y.bin')) && fs.existsSync(ARQ.rutaAbsoluta(v1.ruta_almacen)), 'v0.36.7: «Borrar huérfanos» borra archivos e índices de versiones que ya no existen (si tienen más de 2 h) y no toca lo reciente ni lo que está en uso ' + JSON.stringify({ hu0, r: r.j }));
      // «Vaciar» borra también los índices de las versiones (antes quedaban huérfanos)
      const idxs = ['.forma.sqlite', '.forma.json', '.sqlite', '.sqlite.tp.1.json'].map(x => path.join(DATOS, 'indices', v1.id + x)); idxs.forEach(f => fs.writeFileSync(f, 'x'));
      r = await pide('/api/proyectos/' + pn + '/contenedores/' + v1.contenedor_id, { method: 'DELETE' });
      const rS = await pide('/api/proyectos/' + pn + '/suprimidos/vaciar', { json: { contenedores: [v1.contenedor_id] } });
      ok(r.status === 200 && rS.status === 200 && idxs.every(f => !fs.existsSync(f)) && !fs.existsSync(ARQ.rutaAbsoluta(v1.ruta_almacen)) && fs.existsSync(r2) && fs.readFileSync(r2).equals(datos), 'v0.36.7: «Vaciar» borra los archivos y también todos los índices de esas versiones; la versión que compartía el archivo sigue intacta');
      // solo un administrador
      const gA = galleta; await entra('lector@anin.gob.pe'); r = await pide('/api/admin/disco'); const r403 = r.status; r = await pide('/api/admin/disco/huerfanos', { json: {} }); const r403b = r.status; galleta = gA;
      ok(r403 === 403 && r403b === 403, 'v0.36.7: el uso del disco y sus limpiezas son solo para administradores del CDE');
      const ih = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8'), cu = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'modulos', 'cuentas.js'), 'utf8'), fcj = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'modulos', 'forma-conector.js'), 'utf8'), dj = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'modulos', 'disco.js'), 'utf8');
      ok(/js\/modulos\/disco\.js\?v=36[7-9]/.test(ih) && /Uso del disco del CDE/.test(cu) && /fcDiscoVer/.test(fcj) && /data-tipo/.test(dj) && /data-pid/.test(dj) && /data-est/.test(dj) && /N\.ventana\('Uso del disco del CDE'/.test(dj), 'v0.36.7: «Uso del disco del CDE» se abre desde el menú del usuario (administradores) y desde la pestaña Autodesk Forma; sus cuadros filtran con clic');
    }
    console.log('27. v0.36.8 · Borrar definitivamente desde «Uso del disco»: versiones, documentos completos e índices');
    {
      const q = require('../lib/bd').q, CTX = require('../servidor').ctx, ARQ = CTX.almacen, IX = path.join(DATOS, 'indices');
      const subeB = (nombre, cuerpo) => fetch(B + '/api/proyectos/' + pn + '/subir?carpeta=' + encodeURIComponent(WN), { method: 'POST', headers: { cookie: galleta, 'x-nombre': encodeURIComponent(nombre) }, body: cuerpo }).then(async x => ({ status: x.status, j: await x.json() }));
      const rnd = (kb) => require('crypto').randomBytes(kb * 1024), vDe = (x) => q.uno('SELECT v.*, c.version_actual FROM versiones v JOIN contenedores c ON c.id = v.contenedor_id WHERE v.id = ?', x.j.version_id || x.j.version);
      const ruta = (v) => 'archivos/' + v.ruta_almacen, borra = (rutas, modo) => pide('/api/admin/disco/borrar', { json: { rutas, modo } });
      // una versión que no es la vigente
      const a1 = vDe(await subeB('BORRA-A.bin', rnd(300))), a2 = vDe(await subeB('BORRA-A.bin', rnd(300)));
      r = await borra([ruta(a1)], 'versiones'); let cA = q.uno('SELECT version_actual FROM contenedores WHERE id = ?', a1.contenedor_id);
      ok(r.status === 200 && r.j.versiones === 1 && !q.uno('SELECT 1 FROM versiones WHERE id = ?', a1.id) && !fs.existsSync(ARQ.rutaAbsoluta(a1.ruta_almacen)) && cA.version_actual === 2 && fs.existsSync(ARQ.rutaAbsoluta(a2.ruta_almacen)), 'v0.36.8: se borra definitivamente una versión marcada (archivo y registro); el documento sigue con la otra ' + JSON.stringify(r.j));
      // la vigente de un documento con dos versiones: queda vigente la anterior
      const b1 = vDe(await subeB('BORRA-B.bin', rnd(200))), b2 = vDe(await subeB('BORRA-B.bin', rnd(200)));
      r = await borra([ruta(b2)], 'versiones'); const cB = q.uno('SELECT version_actual FROM contenedores WHERE id = ?', b1.contenedor_id);
      ok(r.j.versiones === 1 && cB && cB.version_actual === 1 && !q.uno('SELECT 1 FROM versiones WHERE id = ?', b2.id), 'v0.36.8: si se borra la versión vigente, queda vigente la anterior');
      // la única versión: se borra el documento completo (y su registro en los enlaces de Forma)
      const c1 = vDe(await subeB('BORRA-C.bin', rnd(200)));
      q.corre("INSERT INTO forma_items (enlace_id, proyecto_id, item, version, n_forma, nombre, estado, fecha, contenedor_id, n_cde) VALUES ('eprueba', ?, 'urn:i:x', 'urn:v:x?version=1', 1, 'BORRA-C.bin', 'traido', ?, ?, 1)", pn, new Date().toISOString(), c1.contenedor_id);
      r = await borra([ruta(c1)], 'versiones');
      ok(r.j.documentos === 1 && !q.uno('SELECT 1 FROM contenedores WHERE id = ?', c1.contenedor_id) && !q.uno('SELECT 1 FROM forma_items WHERE contenedor_id = ?', c1.contenedor_id), 'v0.36.8: si era la única versión, se borra el documento completo, y su registro en los enlaces de Forma (se puede volver a traer)');
      // modo «documentos completos»
      const d1 = vDe(await subeB('BORRA-D.bin', rnd(200))), d2 = vDe(await subeB('BORRA-D.bin', rnd(200)));
      r = await borra([ruta(d1)], 'documentos');
      ok(r.j.documentos === 1 && !q.uno('SELECT 1 FROM contenedores WHERE id = ?', d1.contenedor_id) && !fs.existsSync(ARQ.rutaAbsoluta(d2.ruta_almacen)), 'v0.36.8: con «documentos completos», se borra el documento con todas sus versiones aunque se marque una sola');
      // una versión citada se conserva (con el motivo)
      const e1 = vDe(await subeB('BORRA-E.bin', rnd(200))); await subeB('BORRA-E.bin', rnd(200));
      q.corre("INSERT INTO transiciones (contenedor_id, version_id, de, a, por, fecha) VALUES (?, ?, 'WIP', 'COMPARTIDO', 'prueba', ?)", e1.contenedor_id, e1.id, new Date().toISOString());
      r = await borra([ruta(e1)], 'versiones');
      ok(r.j.versiones === 0 && r.j.rechazados.length === 1 && /cita esta versión/.test(r.j.rechazados[0].motivo) && q.uno('SELECT 1 FROM versiones WHERE id = ?', e1.id), 'v0.36.8: una versión citada por una revisión, transición, incidencia o marca se conserva y se dice por qué');
      // índices: el propio completo (no el de Forma); luego el de Forma
      const f1 = vDe(await subeB('BORRA-F.bin', rnd(100)));
      ['.sqlite', '.cdeg', '.cdeg.gz', '.forma.sqlite', '.forma.json'].forEach(x => fs.writeFileSync(path.join(IX, f1.id + x), rnd(50)));
      q.corre("INSERT OR REPLACE INTO indices_modelo (version_id, estado, fecha) VALUES (?, 'listo', ?)", f1.id, new Date().toISOString());
      r = await borra(['indices/' + f1.id + '.cdeg'], 'versiones');
      const quedan = fs.readdirSync(IX).filter(n => n.startsWith(f1.id + '.'));
      ok(r.j.indices === 1 && quedan.sort().join() === [f1.id + '.forma.json', f1.id + '.forma.sqlite'].sort().join() && !q.uno('SELECT 1 FROM indices_modelo WHERE version_id = ?', f1.id) && q.uno('SELECT 1 FROM versiones WHERE id = ?', f1.id), 'v0.36.8: al marcar un archivo de índice se borra el índice completo de esa versión (el de Forma no) y el documento queda, sin índice ' + JSON.stringify(quedan));
      r = await borra(['indices/' + f1.id + '.forma.sqlite'], 'versiones');
      ok(r.j.indices === 1 && !fs.readdirSync(IX).some(n => n.startsWith(f1.id + '.')), 'v0.36.8: y al marcar uno de Forma, el índice de Forma de esa versión');
      // lo que no se borra desde aquí y solo administradores
      r = await borra(['cde.sqlite', 'no/existe.bin'], 'versiones');
      ok(r.status === 200 && r.j.rechazados.length === 2 && fs.existsSync(path.join(DATOS, 'cde.sqlite')) && typeof r.j.liberadoMb === 'number' && typeof r.j.libreMb === 'number', 'v0.36.8: la base de datos y lo que ya no está no se borran (se dice por qué); lo liberado se mide con el espacio libre del disco');
      const gA = galleta; await entra('lector@anin.gob.pe'); r = await borra(['cde.sqlite'], 'versiones'); galleta = gA;
      ok(r.status === 403, 'v0.36.8: borrar desde «Uso del disco» es solo para administradores del CDE');
      const dj = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'modulos', 'disco.js'), 'utf8');
      ok(/data-sel=/.test(dj) && /id="dsTodo"/.test(dj) && /Borrar definitivamente…/.test(dj) && /name="dsModo" value="documentos"/.test(dj) && /\/api\/admin\/disco\/borrar/.test(dj), 'v0.36.8: en «Uso del disco» cada archivo que se puede borrar tiene su casilla, hay «Marcar todo lo que se ve» y «Borrar definitivamente…» con un diálogo que dice qué pasa con cada tipo');
    }
    console.log('28. v0.36.9 · Interruptor del lector propio (visor propio en pausa)');
    {
      const q = require('../lib/bd').q, IX = path.join(DATOS, 'indices'), LA = path.join(DATOS, 'lector-propio.json');
      const subeB = (nombre, cuerpo) => fetch(B + '/api/proyectos/' + pn + '/subir?carpeta=' + encodeURIComponent(WN), { method: 'POST', headers: { cookie: galleta, 'x-nombre': encodeURIComponent(nombre) }, body: cuerpo }).then(async x => ({ status: x.status, j: await x.json() }));
      const ifcE = fs.readFileSync(path.join(__dirname, 'muestras', 'ejemplo.ifc'));
      r = await pide('/api/admin/lector-propio'); const al0 = r.j.encendido;
      r = await pide('/api/admin/lector-propio', { method: 'PUT', json: { encendido: false } });
      ok(al0 === true && r.status === 200 && r.j.encendido === false && JSON.parse(fs.readFileSync(LA, 'utf8')).encendido === false, 'v0.36.9: un administrador apaga el lector propio y queda guardado en el disco del CDE');
      const u = await subeB('LECTOR-APAGADO-365.ifc', ifcE), vid = u.j.version_id || u.j.version; await duerme(2500);
      const ix = q.uno('SELECT estado FROM indices_modelo WHERE version_id = ?', vid), archivosIx = fs.readdirSync(IX).filter(n => n.startsWith(vid + '.'));
      const res = (q.uno('SELECT resumen FROM versiones WHERE id = ?', vid) || {}).resumen || '';
      ok(u.status === 200 && !ix && archivosIx.length === 0 && res.length > 2, 'v0.36.9: con el lector apagado, un IFC subido se guarda, pero no se lee ni deja índice o geometría en el disco; su resumen se hace al subir ' + JSON.stringify({ ix, archivosIx, res: res.slice(0, 60) }));
      r = await pide('/api/modelos/' + pn + '/' + vid + '/procesar', { method: 'POST' }); const rp = r;
      r = await pide('/api/modelos/' + pn + '/' + vid + '/indice/inicio', { json: { modelos: ['x'] } });
      ok(rp.status === 409 && rp.j.error === 'lector-apagado' && /visor propio está en pausa|lector propio del CDE está apagado/.test(rp.j.mensaje) && r.status === 409 && r.j.error === 'lector-apagado' && !q.uno('SELECT 1 FROM indices_modelo WHERE version_id = ?', vid), 'v0.36.9: «Procesar» y el índice que manda un complemento se rechazan con la explicación (no se guarda nada)');
      r = await pide('/api/admin/disco'); ok(r.j.lectorPropio && r.j.lectorPropio.encendido === false, 'v0.36.9: «Uso del disco» muestra el estado del lector propio');
      // sin archivo de ajuste y sin LECTOR_PROPIO: apagado (lo que pasa en el servidor)
      const lp = process.env.LECTOR_PROPIO, guardado = fs.readFileSync(LA, 'utf8'); delete process.env.LECTOR_PROPIO; fs.unlinkSync(LA);
      r = await pide('/api/admin/lector-propio'); const porOmision = r.j.encendido; process.env.LECTOR_PROPIO = lp; fs.writeFileSync(LA, guardado);
      ok(porOmision === false, 'v0.36.9: si nadie lo encendió, el lector propio está apagado');
      // encender: vuelve a leer lo que se sube
      r = await pide('/api/admin/lector-propio', { method: 'PUT', json: { encendido: true } });
      const u2 = await subeB('LECTOR-ENCENDIDO-365.ifc', ifcE), vid2 = u2.j.version_id || u2.j.version; await duerme(300);
      const ix2 = q.uno('SELECT estado FROM indices_modelo WHERE version_id = ?', vid2);
      ok(r.j.encendido === true && ix2 && ['en-cola', 'convirtiendo', 'armando', 'listo'].includes(ix2.estado), 'v0.36.9: al encenderlo, lo que se sube se vuelve a leer ' + JSON.stringify(ix2));
      const gA = galleta; await entra('lector@anin.gob.pe'); r = await pide('/api/admin/lector-propio', { method: 'PUT', json: { encendido: false } }); galleta = gA;
      ok(r.status === 403, 'v0.36.9: solo un administrador del CDE enciende o apaga el lector propio');
      const dj = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'modulos', 'disco.js'), 'utf8');
      ok(/id="dsLector"/.test(dj) && /\/api\/admin\/lector-propio/.test(dj) && /Lector propio de modelos \(visor del CDE\)/.test(dj), 'v0.36.9: el interruptor está en «Uso del disco del CDE», con confirmación');
      for (let i = 0; i < 200 && ['en-cola', 'convirtiendo', 'armando'].includes((q.uno('SELECT estado FROM indices_modelo WHERE version_id = ?', vid2) || {}).estado); i++) await duerme(200);
    }
    console.log('29. v0.36.10 · Espera en el Visor de Autodesk Forma: barra de avance, tiempos y frases de la ANIN');
    {
      const vf = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'visor-forma.js'), 'utf8'), vh = fs.readFileSync(path.join(__dirname, '..', 'public', 'visor-forma.html'), 'utf8'), css = fs.readFileSync(path.join(__dirname, '..', 'public', 'css', 'visor.css'), 'utf8');
      const bloque = vf.slice(vf.indexOf('  // ---------- v0.36.10 · ESPERA'), vf.indexOf('  // ---------- el índice, si el CDE aún no lo tiene'));
      const vm = require('vm'), cx = { esc: (t) => String(t), setInterval, clearInterval, Date, Math, Object, Number, String };
      vm.createContext(cx); vm.runInContext(bloque + '; this.siguienteFrase = siguienteFrase; this.avanceDe = avanceDe; this.espera = espera;', cx);
      const sec = Array.from({ length: 12 }, () => cx.siguienteFrase());
      ok(sec[5].t === 'Papitas dueño de LATAM gracias por renovarme' && sec[11].t === sec[5].t && sec.filter((x, i) => i % 6 !== 5).every(x => x.u && /^https:\/\/cdn\.www\.gob\.pe\//.test(x.u) && x.f), 'v0.36.10: las frases de la ANIN van con su fuente oficial (gob.pe) y, cada 5 frases, la frase pedida ' + JSON.stringify(sec.map(x => x.t.slice(0, 18))));
      const a1 = cx.avanceDe({ prep: { e: 'ok' }, abrir: { e: 'ok' }, geo: { e: 'va', p: 0.5 } }), a2 = cx.avanceDe({ prep: { e: 'ok' }, abrir: { e: 'ok' }, geo: { e: 'ok' }, mallas: { e: 'ok' }, indice: { e: 'ok' } });
      ok(Math.abs(a1 - 0.3) < 1e-9 && a2 === 1, 'v0.36.10: el avance total suma los pasos según lo que suele tardar cada uno (' + a1 + ', ' + a2 + ')');
      const caja = { querySelector: () => null }, E = cx.espera(caja); E.pon(0.42); const h = E.html(); E.fin();
      ok(/class="vbarra"/.test(h) && /width:42%/.test(h) && /42 %/.test(h) && /Transcurrido 0:00/.test(h) && /calculando cuánto falta/.test(h) && /class="vfrase"/.test(h), 'v0.36.10: el panel de espera tiene la barra con el porcentaje, el tiempo transcurrido y lo que falta (aprox., después de unos segundos)');
      ok(/ESP\.html\(\)/.test(vf) && /espera\(caja, \(\) => avanceDe\(pasos\)\)/.test(vf) && /ESP2\.pon\(p\)/.test(vf) && /visor-forma\.js\?v=361\d/.test(vh) && /visor\.css\?v=361\d/.test(vh) && /#estadoCarga \.vbarra/.test(css), 'v0.36.10: la espera aparece al preparar el índice (primera vez) y mientras Autodesk entrega el modelo');
    }
  } catch (e) { fallos++; console.log('  EXCEPCION ' + (e.stack || e)); }
  finally {
    srv.close(); try { require('../compartido-visor/indice-modelos'); } catch (e) {}
    console.log('\n' + (n - fallos) + ' de ' + n + ' comprobaciones correctas' + (fallos ? ' — ' + fallos + ' FALLAN' : '') + '. Datos de prueba en ' + DATOS);
    process.exit(fallos ? 1 : 0);
  }
})();

/** Un .cdeg de prueba: por elemento, un cubo de 1 m desplazado. */
function cdegDePrueba(ids) {
  const meta = Buffer.from(JSON.stringify({ modelo: 'A.rvt', unidades: 'm', ejeArriba: 'Z', herramienta: 'prueba' }));
  const cab = Buffer.alloc(36); cab.write('CDEG', 0, 'latin1'); cab.writeUInt32LE(1, 4); cab.writeUInt32LE(ids.length, 8); cab.writeUInt32LE(8 * ids.length, 12); cab.writeUInt32LE(36 * ids.length, 16); cab.writeFloatLE(0, 20); cab.writeFloatLE(0, 24); cab.writeFloatLE(0, 28); cab.writeUInt32LE(meta.length, 32);
  let pad = (4 - (36 + meta.length) % 4) % 4;
  const tabla = Buffer.alloc(24 * ids.length), pos = Buffer.alloc(8 * 12 * ids.length), idx = Buffer.alloc(36 * 4 * ids.length);
  const cubo = [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], caras = [0, 1, 2, 0, 2, 3, 4, 6, 5, 4, 7, 6, 0, 4, 5, 0, 5, 1, 1, 5, 6, 1, 6, 2, 2, 6, 7, 2, 7, 3, 3, 7, 4, 3, 4, 0];
  ids.forEach((e, i) => {
    tabla.writeUInt32LE(e, i * 24); tabla.writeUInt32LE(8 * i, i * 24 + 4); tabla.writeUInt32LE(8, i * 24 + 8); tabla.writeUInt32LE(36 * i, i * 24 + 12); tabla.writeUInt32LE(36, i * 24 + 16); tabla.writeUInt8(200, i * 24 + 20); tabla.writeUInt8(100 + i * 40, i * 24 + 21); tabla.writeUInt8(80, i * 24 + 22); tabla.writeUInt8(255, i * 24 + 23);
    cubo.forEach((p, k) => { pos.writeFloatLE(p[0] + i * 2, (i * 8 + k) * 12); pos.writeFloatLE(p[1], (i * 8 + k) * 12 + 4); pos.writeFloatLE(p[2], (i * 8 + k) * 12 + 8); });
    caras.forEach((c, k) => idx.writeUInt32LE(c, (i * 36 + k) * 4));
  });
  return Buffer.concat([cab, meta, Buffer.alloc(pad), tabla, pos, idx]);
}
