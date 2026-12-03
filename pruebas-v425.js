/*
 * PRUEBAS v1.425 — Los botones del Visor GIS eligen directo de Forma; LandXML y puntos; MOVIMIENTO DE TIERRAS por
 * progresivas (corte, relleno, excedente, curva masa, tramos) y MATERIALES (afirmado, cuneta de concreto...).
 *
 * El caso de control (pruebas-datos/tierras, armado con otro programa: Python): una carretera de 830 m (recta, clotoide de
 * 40 m, curva de 200 m de radio, clotoide, recta) desde la 1+000, con rasante y curva vertical; el terreno es una funcion
 * conocida (DEM de 2 m, TIN de 10 m, 888 puntos sueltos); el diseno es la subrasante con bombeo, taludes de corte 1:1 y de
 * relleno 1.5:1 hasta el terreno. Lo ESPERADO se calculo alla con otro metodo (cada seccion muestreada cada 5 mm sobre la
 * geometria exacta del eje); aqui se compara contra el visor real con el Autodesk de mentira (el modelo trae la subrasante,
 * el afirmado, la cuneta y el eje como mallas y lineas de verdad).
 *
 *   node pruebas-v425.js            (SIN_NAVEGADOR_V425=1: solo lo puro)
 */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process'), http = require('http');
let fallos = 0;
const ok = (c, m) => { if (c) console.log('  OK  ' + m); else { console.log('FALLO ' + m); fallos++; } };
const leer = (f) => fs.readFileSync(f, 'utf8');
const DATOS = path.join(__dirname, 'pruebas-datos', 'tierras');
const SALIDA = fs.existsSync('/mnt/user-data/outputs') ? '/mnt/user-data/outputs' : os.tmpdir();
const E = JSON.parse(leer(path.join(DATOS, 'esperado.json')));
const f2 = (v) => (Math.round(v * 100) / 100).toFixed(2);

const html = leer('public/index.html'), vg = leer('public/js/visor-gis.js'), mod = leer('public/js/modulos.js'), inu = leer('public/js/interfaz-nueva.js'), app = leer('public/js/app.js');
const gf = leer('public/js/gis-forma.js'), mt = leer('public/js/movimiento-tierras.js');

console.log('--- 0. Donde esta cada cosa ---');
ok(['landxml', 'tierras-motor', 'gis-forma', 'movimiento-tierras'].every(n => html.includes('<script src="js/' + n + '.js?v=547"></script>')) &&
   html.indexOf('js/visor-gis.js?v=547') < html.indexOf('js/landxml.js?v=547'), 'index.html carga landxml.js, tierras-motor.js, gis-forma.js y movimiento-tierras.js (despues del Visor GIS)');
ok(fs.existsSync('public/vendor/delaunator.min.js') && /ISC License/.test(leer('public/vendor/delaunator-LICENSE.txt')) && vg.includes("cargaLib('delaunator', 'vendor/delaunator.min.js?v=' + VER_LIB)"),
   'Delaunator (TIN con puntos) en el visor, con su licencia (ISC), y se baja solo al usarlo');
ok(['vgAddTif', 'vgAddGdb', 'vgAddZip', 'vgAddCapas', 'vgAddXml', 'vgAddForma', 'vgTierras'].every(id => vg.includes("id=\"" + id + "\"")) &&
   vg.includes("q('vgAddTif').onclick = elige('tif', tifEquipo);") && vg.includes("q('vgAddGdb').onclick = elige('gdb', gdbEquipo);") && vg.includes("q('vgAddZip').onclick = elige('zip', zipEquipo);") &&
   vg.includes("q('vgAddCapas').onclick = elige('capas', capasEquipo);") && vg.includes("q('vgAddXml').onclick = elige('landxml', xmlEquipo);") && vg.includes("q('vgAddForma').onclick = elige('todo', null);"),
   'Visor GIS: Raster .tif, Geodatabase .gdb, .gdb en .zip, Capas y el nuevo LandXML / puntos eligen PRIMERO de Forma (el equipo, en la misma ventana); boton "Movimiento de tierras"');
ok(gf.includes('W.gfElige = gfElige;') && gf.includes("anadeGis(f2, v.ruta || '', hermanos || []);") && gf.includes('await abreGisFile(g);') && gf.includes('await VG.abreGdbDeForma(items, proyecto(), nombre, bajaArchivo);') &&
   gf.includes('await cargaGisDeDocs({ id: f.id, name: f.name }, project, hermanos || []);') && gf.includes("await busRecorre(null, '/', {}, ") && gf.includes('IDX.filas'),
   'la eleccion en Forma usa lo que el visor ya tiene (Archivos GIS, abreGdbDeForma, cargaGisDeDocs, el indice y el recorrido del buscador)');
ok(mod.includes('function anadeGis(f, ruta, hermanos) {') && mod.includes('VG.agregaRasterForma(g, g.hermanos || navMod.items)') && mod.includes('(g.hermanos || navMod.items).find(x => x.type === \'file\' &&'),
   'modulos.js: un archivo elegido desde el Visor GIS lleva su carpeta (el .ovr y el .dbf/.prj de SU carpeta)');
ok(inu.includes("['Analisis desde modelos', 'Movimiento de tierras', 'in-tierras', 'izq']") && inu.includes("'in-tierras': 'mtAlterna'") && inu.includes("['in-tierras', 'tierras']") && inu.includes("m === 'in-tierras' ? '&#9968;'"),
   'interfaz nueva: "Movimiento de tierras" en la barra izquierda (aparece una vez y encendido; no para visitantes)');
ok(app.includes("if (typeof mtAlNuevoFederado === 'function') mtAlNuevoFederado();") && app.includes('if (saved.tierras) session.tierras = saved.tierras;'), 'app.js: una federacion nueva limpia el calculo; la configuracion vuelve con la sesion');

(async () => {
  console.log('--- 1. Lo puro ---');
  const L = require('./public/js/landxml.js'), T = require('./public/js/tierras-motor.js');
  // LandXML de superficies reales (Blender/Civil): cuantos puntos y caras, contra la cuenta de sus etiquetas
  {
    const lx = path.join(__dirname, 'pruebas-datos', 'tierras', 'superficie-pies.xml');
    const t = leer(lx), r = L.lee(t), s = r.superficies[0];
    const nP = (t.match(/<P\b/g) || []).length, nF = (t.match(/<F\b/g) || []).length;
    ok(r.unidad.lineal === 'ussurveyfoot' && s.nPts === nP && s.nCaras === nF && Math.abs(s.pts[0] - 835199.3388061523 * 1200 / 3937) < 1e-6 && Math.abs(s.pts[1] - 1068179.3388061523 * 1200 / 3937) < 1e-6,
       'una superficie en pies (US Survey Foot): ' + s.nPts + ' puntos y ' + s.nCaras + ' caras, en METROS y en orden Este-Norte (LandXML escribe Norte-Este)');
  }
  const xml = L.lee(leer(path.join(DATOS, 'carretera.xml')));
  const ej = xml.ejes[0], p = ej.polilinea, k = p.length - 3;
  ok(ej.nombre === 'Eje Carretera Prueba' && ej.staStart === 1000 && Math.abs(ej.largo - 830) < 1e-6 && Math.abs(p[k + 2] - 1830) < 1e-6 && Math.hypot(p[k] - E.fin_eje[0], p[k + 1] - E.fin_eje[1]) < 1e-3 &&
     ej.elementos.map(x => x.tipo).join() === 'recta,espiral,curva,espiral,recta' && xml.avisos.length === 0,
     'el eje de Civil 3D (recta, clotoide, arco, clotoide, recta): 830,000 m desde la 1+000, y termina donde debe (' + (Math.hypot(p[k] - E.fin_eje[0], p[k + 1] - E.fin_eje[1]) * 1000).toFixed(3) + ' mm)');
  const ras = ej.perfiles.find(f => f.tipo === 'rasante');
  ok(ras && E.rasante.every(([s, z]) => Math.abs(L.cotaPerfil(ras, s) - z) < 1e-6) && ej.perfiles.some(f => f.tipo === 'terreno'), 'la rasante (PVI y curva vertical parabolica) da la cota exacta en cada progresiva; y el perfil del terreno');
  ok(xml.superficies.map(s => s.nombre + ':' + s.nPts + '/' + s.nCaras).join() === 'Terreno existente:5673/11040,Corredor - Subrasante:2080/3320' && xml.puntos.length === 2, 'las dos superficies (terreno y corredor) y los puntos de control');
  // CSV
  {
    const c1 = L.csvPuntos(leer(path.join(DATOS, 'puntos-topo.csv')));
    const c2 = L.csvPuntos('Punto;Este;Norte;Cota;Codigo\n1;627100,5;9286100,25;45,10;TN\n2;627110;9286120;46;BZ\n');
    const c3 = L.csvPuntos('627100 9286100 45.1\n627110 9286120 46\n');
    ok(c1.formato === 'PNEZD' && c1.puntos.length === 888 && c1.puntos[0].n > 9e6 && c1.puntos[0].e < 1e6 && c2.puntos[0].e === 627100.5 && c2.puntos[0].z === 45.1 && c2.puntos[1].desc === 'BZ' && c3.formato === 'ENZ' && c3.puntos[1].z === 46,
       'puntos CSV: PNEZD de Civil 3D (sin cabecera: el norte por su tamano), con cabecera y coma decimal (Este;Norte;Cota), y ENZ');
  }
  // progresivas
  ok(T.progresiva(12340.5) === '12+340.50' && T.leeProgresiva('12+340.50') === 12340.5 && T.leeProgresiva('1+000') === 1000 && T.progresiva(999.999) === '1+000.00', 'progresivas: 12+340.50 <-> 12340.5 (y el redondeo a la siguiente)');
  // caso analitico (recta): terreno inclinado 10%, plataforma de 10 m, taludes 1:1 y 1.5:1
  {
    const eje = T.crearEje([[0, 0], [0, 200]], 0), dl = 50 / 9, dr = -5 / 0.85, zd = (o) => o > 5 ? 100 + (o - 5) : o < -5 ? 100 + (o + 5) / 1.5 : 100;
    const V = [], Tt = []; for (let i = 0; i < 21; i++) for (const o of [dr, -5, 5, dl]) V.push(o, i * 10, zd(o));
    for (let i = 0; i < 20; i++) for (let k = 0; k < 3; k++) { const a = i * 4 + k, b = a + 1, c = a + 4, d = c + 1; Tt.push(a, b, c, b, d, c); }
    const R = T.crearTriangulos(Float64Array.from(V), Uint32Array.from(Tt)), tmp = [];
    const pe = T.puntoEn(eje, 100), tg = T.tangenteEn(eje, 100), o = T.muestras(30, 30, 0.5, T.quiebres(R, pe.e, pe.n, tg.tn, -tg.te, -30, 30));
    const a = T.areasEntrePerfiles(o, o.map(v => 100 + 0.1 * v), o.map(v => { const c = T.cotasEn(R, pe.e + tg.tn * v, pe.n - tg.te * v, tmp); return c.length ? c[c.length - 1] : NaN; }));
    const corteA = 1.25 + (5 * (dl - 5) - 0.45 * (dl * dl - 25)), F = (x) => (x * x / 2 + 5 * x) / 1.5 - 0.05 * x * x, rellA = 1.25 + F(-5) - F(dr);
    ok(Math.abs(a.corte - corteA) < 1e-9 && Math.abs(a.relleno - rellA) < 1e-9, 'una seccion calculada a mano (terreno al 10%, plataforma de 10 m, taludes 1:1 y 1,5:1): corte ' + a.corte.toFixed(6) + ' = ' + corteA.toFixed(6) + ', relleno ' + a.relleno.toFixed(6) + ' = ' + rellA.toFixed(6));
    const secs = T.progresivas(0, 200, 20).map(s => ({ s, corte: a.corte, relleno: a.relleno })); T.volumenes(secs, {});
    const B = T.balance(secs, 0, 200, { contraccion: 0.9, esponjamiento: 1.25, aprovechable: 80 });
    const util = B.corte * 0.8 * 0.9;
    ok(Math.abs(B.corte - corteA * 200) < 1e-6 && Math.abs(B.compensado - Math.min(B.relleno, util)) < 1e-9 && Math.abs(B.excedente - (B.corte - B.compensado / 0.9)) < 1e-9 && Math.abs(B.aDme - B.excedente * 1.25) < 1e-9 && Math.abs(B.prestamo - (B.relleno - B.compensado) / 0.9) < 1e-9 &&
       Math.abs(T.integra(secs, 'corte', 30, 70) - corteA * 40) < 1e-9, 'el balance con los factores del estudio de suelos (contraccion 0,90, esponjamiento 1,25, 80% aprovechable) y un rango que corta secciones por la mitad');
  }
  // la carretera de control, en Node: terreno TIN y diseno TIN de LandXML contra lo calculado en Python
  const eje = T.crearEje(ej.polilinea, NaN), e0 = Math.round(eje.e[0]), n0 = Math.round(eje.n[0]), filtro = T.filtroFranja(eje, e0, n0, 50);
  const sup = (n) => { const s = xml.superficies.find(v => v.nombre === n); return T.crearTriangulos(T.aLocal(s.pts, e0, n0), s.caras, { filtro }); };
  const RT = sup('Terreno existente'), RD = sup('Corredor - Subrasante'), tmp = [], top = (R, x, y) => { const c = T.cotasEn(R, x, y, tmp); return c.length ? c[c.length - 1] : NaN; };
  const ss = T.progresivas(eje.staIni, eje.staFin, 20), secsN = [];
  for (const s of ss) {
    const pe = T.puntoEn(eje, s), tg = T.tangenteEn(eje, s), rx = tg.tn, ry = -tg.te, px = pe.e - e0, py = pe.n - n0;
    const q = T.quiebres(RD, px, py, rx, ry, -30, 30); T.quiebres(RT, px, py, rx, ry, -30, 30, q); const o = T.muestras(30, 30, 0.5, q);
    const a = T.areasEntrePerfiles(o, o.map(v => top(RT, px + rx * v, py + ry * v)), o.map(v => top(RD, px + rx * v, py + ry * v)));
    secsN.push({ s, corte: a.corte, relleno: a.relleno });
  }
  T.volumenes(secsN, {});
  const comp = (secs, ref, tolAbs, tolRel) => {
    let peor = 0, donde = null;
    secs.forEach((s, i) => { for (const c of ['corte', 'relleno']) { const d = Math.abs(s[c] - ref[c][i]), lim = Math.max(tolAbs, tolRel * ref[c][i]); if (d / lim > peor) { peor = d / lim; donde = [s.s, c, s[c], ref[c][i]]; } } });
    return { peor, donde };
  };
  const vRef = (ref, c) => { let v = 0; for (let i = 1; i < E.stas.length; i++) v += (ref[c][i] + ref[c][i - 1]) / 2 * (E.stas[i] - E.stas[i - 1]); return v; };
  {
    const cN = comp(secsN, E.tin, 0.05, 0.005), u = secsN[secsN.length - 1];
    ok(ss.length === E.stas.length && cN.peor <= 1 && Math.abs(u.acCorte - vRef(E.tin, 'corte')) / vRef(E.tin, 'corte') < 0.001 && Math.abs(u.acRelleno - vRef(E.tin, 'relleno')) / vRef(E.tin, 'relleno') < 0.001,
       'las ' + ss.length + ' secciones de la carretera de control (TIN contra TIN) coinciden con Python (la peor: ' + (cN.donde ? T.progresiva(cN.donde[0]) + ' ' + cN.donde[1] + ' ' + f2(cN.donde[2]) + ' / ' + f2(cN.donde[3]) : '-') +
       '); corte ' + f2(u.acCorte) + ' / ' + f2(vRef(E.tin, 'corte')) + ' m3, relleno ' + f2(u.acRelleno) + ' / ' + f2(vRef(E.tin, 'relleno')) + ' m3');
  }
  // el TIN de puntos (Delaunator, como en el navegador) contra el de Python (scipy)
  {
    global.Delaunator = require('./public/vendor/delaunator.min.js');
    const c = L.csvPuntos(leer(path.join(DATOS, 'puntos-topo.csv'))), t = T.tinDePuntos(c.puntos.map(q => [q.e, q.n, q.z]));
    ok(t.caras.length / 3 === 1738 && t.descartados === 20 && Math.abs(t.maxLado - 137.18207909280318) < 1e-6, 'TIN de 888 puntos sueltos: ' + (t.caras.length / 3) + ' triangulos (los de mas de ' + t.maxLado.toFixed(1) + ' m, fuera: zonas sin levantamiento)');
  }
  // volumen de un solido cerrado (divergencia)
  {
    const m = JSON.parse(leer(path.join(DATOS, 'modelo.json')));
    const vol = (n) => m.elementos.filter(x => x.props[0][1] === n).reduce((s, x) => s + Math.abs(T.volumenCerrado(Float64Array.from(x.malla.pos), Uint32Array.from(x.malla.idx))), 0);
    ok(Math.abs(vol('C-AFIRMADO') - E.vol_modelo_afirmado) < 1e-6 && Math.abs(vol('C-CUNETA') - E.vol_modelo_cuneta) < 1e-6, 'volumen de los solidos del modelo (afirmado ' + f2(vol('C-AFIRMADO')) + ' m3, cuneta ' + f2(vol('C-CUNETA')) + ' m3), igual que en Python');
  }
  // triangulos ENORMES (los que cierran la envolvente de un TIN, de kilometros) junto a los normales: el indice no se dispara
  {
    const V = [], I = [], n = 201;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) V.push(i, j, 10 + 0.01 * i + 0.02 * j);
    for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) { const a = j * n + i; I.push(a, a + 1, a + n + 1, a, a + n + 1, a + n); }
    const b0 = V.length / 3; for (let k = 0; k < 50; k++) { V.push(-20000, -5000 - k, 0, 20000, -5000 - k + 0.5, 0, 0, -4000 - k, 0); I.push(b0 + 3 * k, b0 + 3 * k + 1, b0 + 3 * k + 2); }
    const t0 = Date.now(), R = T.crearTriangulos(Float64Array.from(V), Uint32Array.from(I)), ms = Date.now() - t0, tmpG = [];
    let bien = 0; for (let q = 0; q < 20000; q++) { const x = (q * 7.31) % 200, y = (q * 3.17) % 200, c = T.cotasEn(R, x, y, tmpG); if (c.length === 1 && Math.abs(c[0] - (10 + 0.01 * x + 0.02 * y)) < 1e-9) bien++; }
    const reg = R.niveles.reduce((s, N) => s + N.lista.length, 0);
    ok(ms < 3000 && bien === 20000 && T.cotasEn(R, 0, -4500, tmpG).length === 1 && reg < 400000, 'un TIN de 80.000 triangulos con 50 astillas de 40 km: indice en ' + ms + ' ms (' + R.niveles.length + ' niveles, ' + reg + ' registros), 20.000 cotas exactas y la astilla tambien se encuentra');
  }
  // capas que se TOCAN en un mismo grupo (sub-base, base, afirmado): comparten su cara y el espesor tiene que sumarlas todas
  {
    const caja = (x0, x1, y0, y1, z0, z1, inv) => { const p = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]];
      const f = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]], o = [];
      for (const t of f) for (const k of (inv ? [t[0], t[2], t[1]] : t)) o.push(...p[k]); return o; };
    const S = [].concat(caja(0, 10, 0, 10, 0, 0.15), caja(0, 10, 0, 10, 0.15, 0.35), caja(0, 10, 0, 10, 0.35, 0.60, true));
    const orient = new Int8Array(36).fill(1); orient.fill(-1, 24);
    const e1 = (R, x, y) => { const sg = [], c = T.cotasEn(R, x, y, [], sg); return T.espesor(c, sg); };
    const Ra = T.crearTriangulos(Float64Array.from(S), null, { orient });
    const Rb = T.crearTriangulos(Float64Array.from([].concat(caja(0, 10, 0, 10, 0, 0.15, true), caja(0, 10, 0, 10, 0.15, 0.35, true), caja(0, 10, 0, 10, 0.35, 0.60, true))), null);
    const Rc = T.crearTriangulos(Float64Array.from([].concat(caja(0, 10, 0, 10, 0, 0.15), caja(10, 20, 0, 10, 0, 0.15))), null);
    const viejo = T.espesor(T.cotasEn(Ra, 3.3, 4.4, []));
    ok(Math.abs(e1(Ra, 3.3, 4.4) - 0.60) < 1e-9 && Math.abs(e1(Ra, 5, 5) - 0.60) < 1e-9 && Math.abs(e1(Rb, 3.3, 4.4) - 0.60) < 1e-9 && Math.abs(e1(Rc, 10, 5) - 0.15) < 1e-9 && Math.abs(e1(Rc, 4, 4) - 0.15) < 1e-9,
       'tres capas que se tocan (0,15 + 0,20 + 0,25 m, una en espejo): espesor 0,60 m (por pares salia ' + viejo.toFixed(2) + '); todas al reves, 0,60; dos lado a lado, en su junta, 0,15');
  }
  // curva vertical ASIMETRICA (UnsymParaCurve: entrada 30 m, salida 90 m)
  {
    const A = { tipo: 'rasante', pvis: [[0, 100, 0], [200, 104, 120, 30, 90], [400, 100, 0]] }, c = (s) => L.cotaPerfil(A, s), d = (s, h = 1e-4) => (c(s + h) - c(s - h)) / (2 * h);
    const S = { tipo: 'rasante', pvis: [[0, 100, 0], [200, 104, 80], [400, 100, 0]] };
    ok(Math.abs(c(170) - 103.4) < 1e-9 && Math.abs(c(290) - 102.2) < 1e-9 && Math.abs(d(199.999) - d(200.001)) < 1e-5 && Math.abs(c(200) - (104 + 30 * 90 * -0.04 / 240)) < 1e-9 && Math.abs(L.cotaPerfil(S, 200) - (104 - 0.04 * 80 / 8)) < 1e-9,
       'curva vertical asimetrica (30 m de entrada, 90 de salida): tangente en sus extremos, la misma pendiente bajo el PVI y su flecha ' + (c(200) - 104).toFixed(3) + ' m; la simetrica como antes');
  }
  // el papel de una superficie por su nombre (lo de diseno primero: "Terreno final" no es el terreno natural)
  {
    const i = vg.indexOf('function rolPorNombre'), j = vg.indexOf('\n  }', i) + 4, rol = new Function(vg.slice(i, j) + ';return rolPorNombre;')();
    const casos = { 'Terreno existente': 'terreno', 'EG': 'terreno', 'Existing Ground': 'terreno', 'TN levantamiento': 'terreno', 'Topografia': 'terreno', 'Terreno Final': 'diseno', 'Finished Ground': 'diseno',
      'Corredor - Terreno': 'diseno', 'Corredor - Subrasante': 'diseno', 'Rasante': 'diseno', 'Demolicion': 'otra', 'Volumen corte-relleno': 'otra', 'Superficie 1': 'otra' };
    const mal = Object.keys(casos).filter(n => rol(n) !== casos[n]);
    ok(!mal.length, 'el papel por el nombre: terreno (Terreno existente, EG, TN...), diseno (Terreno Final, Finished Ground, Corredor - Terreno...), otra (Demolicion, Volumen...)' + (mal.length ? ' -- MAL: ' + mal.map(n => n + '=' + rol(n)).join(', ') : ''));
  }

  if (process.env.SIN_NAVEGADOR_V425) { console.log('(sin navegador)'); return fin(); }
  console.log('--- 2. El visor real en un navegador (Forma de mentira) ---');
  const { VISOR_FALSO, threeMin, b64 } = require('./pruebas-datos/autodesk-de-mentira');
  const tres = threeMin(); if (!tres) { console.log('FALTA three.js r71 para la biblioteca de mentira'); fallos++; return fin(); }
  const aps = http.createServer((req, res) => { res.writeHead(404, { 'Content-Type': 'application/json' }); res.end('{"errors":[{"detail":"no existe en el APS de mentira"}]}'); });
  await new Promise(r0 => aps.listen(0, '127.0.0.1', r0));
  const datos = fs.mkdtempSync(path.join(os.tmpdir(), 'v425-')), puerto = 43800 + Math.floor(Math.random() * 90), B = 'http://127.0.0.1:' + puerto;
  const env = Object.assign({}, process.env, { PORT: String(puerto), DATOS_DIR: datos, HORA_CIERRE: '24', HORA_APERTURA: '0', ADMIN_USER: 'admin', ADMIN_PASS: 'clave-de-prueba', PRUEBA_SESION: '1',
    APS_API_BASE: 'http://127.0.0.1:' + aps.address().port, LMV_VERSION: '7.99' });
  for (const k of ['GH_TOKEN', 'GH_REPO', 'DATOS_CLAVE', 'VISOR_ACCESO', 'GEMINI_API_KEY', 'GROQ_API_KEY', 'ANTHROPIC_API_KEY']) delete env[k];
  const envoltorio = path.join(process.cwd(), '_srv-prueba-v425.js');
  fs.writeFileSync(envoltorio, leer('server.js').replace("const API_BASE = 'https://developer.api.autodesk.com';", "const API_BASE = process.env.APS_API_BASE || 'https://developer.api.autodesk.com';"));
  const proc = cp.spawn(process.execPath, [envoltorio], { env, cwd: process.cwd() }); let log = ''; proc.stdout.on('data', t => { log += t; }); proc.stderr.on('data', t => { log += t; });
  const pide = (r) => new Promise((resv) => { const q = http.request({ host: '127.0.0.1', port: puerto, path: r, method: 'GET', timeout: 5000 }, (x) => { x.resume(); x.on('end', () => resv(x.statusCode)); }); q.on('error', () => resv(0)); q.on('timeout', () => { q.destroy(); resv(0); }); q.end(); });
  let listo = false; for (let i = 0; i < 80 && !listo; i++) { await new Promise(r0 => setTimeout(r0, 400)); listo = (await pide('/acceso')) === 200; }
  ok(listo, 'el servidor arranca'); if (!listo) { console.log(log.slice(-1500)); proc.kill(); aps.close(); return fin(); }
  try {
    const libRuta = path.join(datos, 'viewer3D.min.js'); fs.writeFileSync(libRuta, tres + '\n;\n' + VISOR_FALSO);
    const modelo = JSON.parse(leer(path.join(DATOS, 'modelo.json')));
    const opc = { utm: { x: E.E0, y: E.N0, z: 0 }, eventosCamara: true, proyecta: true, descargaAlCargar: true, edificio: true, dibujaTodos: true, seleccion: true,
                  modelosPrueba: [{ clave: 'vf.CARR', nombre: '600003-CARRETERA-PRUEBA.dwg', elementos: modelo.elementos }] };
    const doc = { id: 'urn:adsk.wipprod:dm.lineage:CARR', name: '600003-CARRETERA-PRUEBA.dwg', urn: b64('urn:adsk.wipprod:fs.file:vf.CARR?version=1'), project: '600003-CARRETERA PRUEBA', proj: 'b.p1' };
    const ses = JSON.stringify({ project: '600003-CARRETERA PRUEBA', docs: [doc], nav: { hub: 'b.h1', project: 'b.p1', projectName: '600003-CARRETERA PRUEBA' }, modoFed: 'gis', modoFedPropio: 'gis' });
    // la geodatabase de prueba (la de la v1.424) como carpeta .gdb en Forma
    const gdbDir = fs.mkdtempSync(path.join(os.tmpdir(), 'v425-gdb-'));
    cp.spawnSync('python3', ['-I', '-c', 'import zipfile,sys\nzipfile.ZipFile(sys.argv[1]).extractall(sys.argv[2])', path.join(__dirname, 'pruebas-datos', 'gis', 'proyecto-prueba.gdb.zip'), gdbDir]);
    const gdb = path.join(gdbDir, 'proyecto-prueba.gdb');
    fs.writeFileSync(path.join(datos, 'cronograma.xml'), '<?xml version="1.0"?><Project xmlns="http://schemas.microsoft.com/project"><Name>Cronograma</Name></Project>');
    fs.writeFileSync(path.join(datos, 'conf.json'), JSON.stringify({ B, LIB: libRuta, OPC: opc, SES: ses, SAL: SALIDA, D: DATOS, GDB: gdb, CRON: path.join(datos, 'cronograma.xml'), ZIP: path.join(__dirname, 'pruebas-datos', 'gis', 'curvas.gdb.zip'), XLSX: path.join(datos, 'tierras.xlsx') }));
    fs.writeFileSync(path.join(datos, 'v.py'), String.raw`from playwright.sync_api import sync_playwright
import json, sys, os, time, re
from urllib.parse import urlparse, parse_qs
C = json.load(open(sys.argv[1])); B = C["B"]; LIB = open(C["LIB"]).read(); D = C["D"]; SAL = C["SAL"]
R = {"err": [], "dialogos": [], "pedidos": {"archivo": [], "raster": 0, "contenidos": []}}
# ---- Forma de mentira: carpetas del proyecto ----
def arch(id_, nombre, ruta):
    return {"id": id_, "type": "file", "name": nombre, "ext": nombre.split('.')[-1].lower(), "desc": "", "mod": "2026-10-20T10:00:00Z", "modPor": "Erick", "vers": 1, "urn": None, "storageSize": os.path.getsize(ruta), "_ruta": ruta}
def carp(id_, nombre): return {"id": id_, "type": "folder", "name": nombre, "desc": "", "ext": "", "urn": None, "vers": 0}
CARP = {
  "": [carp("f-topo", "01_TOPOGRAFIA"), carp("f-dis", "02_DISENO"), carp("f-gis", "03_GIS")],
  "f-topo": [arch("i-dem", "dem-carretera.tif", os.path.join(D, "dem-carretera.tif")), arch("i-csv", "puntos-topo.csv", os.path.join(D, "puntos-topo.csv")), arch("i-pdf", "leeme.pdf", C["CRON"])],
  "f-dis": [arch("i-xml", "carretera.xml", os.path.join(D, "carretera.xml")), arch("i-cron", "cronograma.xml", C["CRON"]), arch("i-dwg", "600003-CARRETERA-PRUEBA.dwg", C["CRON"])],
  "f-gis": [carp("f-gdb", "trazo.gdb"), arch("i-zip", "curvas.gdb.zip", C["ZIP"]), arch("i-gj", "eje-carretera.geojson", os.path.join(D, "eje-carretera.geojson")), arch("i-json", "eje-copia.json", os.path.join(D, "eje-carretera.geojson"))],
  "f-gdb": [arch("g-" + n, n, os.path.join(C["GDB"], n)) for n in sorted(os.listdir(C["GDB"]))],
}
POR_ID = {}
for l in CARP.values():
    for it in l:
        if it["type"] == "file": POR_ID[it["id"]] = it["_ruta"]
def limpio(l): return [{k: v for k, v in it.items() if k != "_ruta"} for it in l]
def contenidos(rt):
    q = parse_qs(urlparse(rt.request.url).query); f = (q.get("folder") or [""])[0]
    R["pedidos"]["contenidos"].append(f)
    rt.fulfill(status=200, content_type="application/json", body=json.dumps(limpio(CARP.get(f, []))))
def archivo(rt):
    q = parse_qs(urlparse(rt.request.url).query); i = (q.get("item") or [""])[0]
    R["pedidos"]["archivo"].append(i)
    if i not in POR_ID: return rt.fulfill(status=404, content_type="application/json", body='{"error":"no"}')
    rt.fulfill(status=200, content_type="application/octet-stream", body=open(POR_ID[i], "rb").read())
def raster(rt):
    q = parse_qs(urlparse(rt.request.url).query); i = (q.get("item") or [""])[0]
    R["pedidos"]["raster"] += 1
    buf = open(POR_ID[i], "rb").read(); m = re.match(r"bytes=(\d+)-(\d+)", rt.request.headers.get("range", ""))
    a, b = (int(m.group(1)), min(int(m.group(2)), len(buf) - 1)) if m else (0, len(buf) - 1)
    rt.fulfill(status=206, headers={"Content-Range": "bytes %d-%d/%d" % (a, b, len(buf)), "Content-Type": "image/tiff", "X-Version-Forma": "urn:adsk.wipprod:fs.file:vf.DEM?version=1"}, body=buf[a:b + 1])
def espera(pg, js, ms):
    t0 = time.time()
    while time.time() - t0 < ms / 1000.0:
        try:
            if pg.evaluate(js): return round(time.time() - t0, 2)
        except Exception: pass
        pg.wait_for_timeout(150)
    return None
def raiz(pg):
    # (la ventana se abre en la ultima carpeta usada: se vuelve a la raiz por la ruta de arriba)
    espera(pg, "() => { const w = document.getElementById('gfWin'); return w && !w.classList.contains('hidden') && document.querySelector('#gfRuta a[data-i=\"0\"]'); }", 10000)
    pg.click('#gfRuta a[data-i="0"]')
    return espera(pg, "() => document.querySelector('#gfLista [data-carp]')", 10000)
def secs(pg): return pg.evaluate("() => MovTierras.res ? { secs: MovTierras.res.secs.map(s => [s.s, s.corte, s.relleno]), T: MovTierras.res.T, D: MovTierras.res.D, eje: MovTierras.res.nombreEje, avisos: MovTierras.res.avisos, acC: MovTierras.res.secs[MovTierras.res.secs.length - 1].acCorte, acR: MovTierras.res.secs[MovTierras.res.secs.length - 1].acRelleno } : null")
def calcula(pg, etiqueta):
    pg.evaluate("() => { MovTierras.res = null; }")
    pg.click("#mtCalcular")
    t = espera(pg, "() => MovTierras.res && !MovTierras.corriendo", 120000)
    R["t_" + etiqueta] = t
    R[etiqueta] = secs(pg)
    R["estado_" + etiqueta] = pg.evaluate("() => document.getElementById('mtEstado').textContent")
with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={"width": 1600, "height": 950}, accept_downloads=True)
    ctx.add_init_script("window.__visorFalsoOpciones = " + json.dumps(C["OPC"]) + ";")
    ctx.route("**/lmv/**", lambda rt: rt.fulfill(status=200, content_type=("text/css" if rt.request.url.endswith(".css") else "application/javascript"), body=("" if rt.request.url.endswith(".css") else LIB)))
    ctx.route("https://cdnjs.cloudflare.com/**", lambda rt: rt.fulfill(status=200, content_type="application/javascript", body="/* sin red */"))
    ctx.route("**/api/contenido/**", lambda rt: rt.fulfill(status=200, content_type="application/json", body='{"fichas":{}}'))
    ctx.route("**/api/indice/**", lambda rt: rt.fulfill(status=200, content_type="application/json", body='{"hay":false}'))
    ctx.route("**/api/habla", lambda rt: rt.fulfill(status=200, content_type="application/json", body='{"audio":"","mime":"audio/wav"}'))
    ctx.route("**/api/hubs/*/projects/*/contents**", contenidos)
    ctx.route("**/api/archivo?**", archivo)
    ctx.route("**/api/gis/raster?**", raster)
    ctx.route("https://server.arcgisonline.com/**", lambda rt: rt.fulfill(status=404, body=""))
    ctx.route("**/api/tile/**", lambda rt: rt.fulfill(status=404, body=""))
    ctx.request.post(B + "/api/acceso/admin", data={"usuario": "admin", "clave": "clave-de-prueba"})
    ctx.request.post(B + "/api/__prueba/sesion-autodesk", data={"token": "tk-a", "nombre": "Erick"})
    pg = ctx.new_page(); pg.on("pageerror", lambda x: R["err"].append(str(x)[:300]))
    def dialogo(d):
        R["dialogos"].append(d.message[:200]); d.accept()
    pg.on("dialog", dialogo)
    try:
        pg.goto(B + "/acceso"); pg.evaluate("s => localStorage.setItem('visor_session', s)", C["SES"])
        pg.goto(B + "/?interfaz=nueva")
        R["t0"] = espera(pg, "() => typeof models !== 'undefined' && models.length === 1 && typeof indiceEnMarcha !== 'undefined' && !indiceEnMarcha && document.getElementById('busy').classList.contains('hidden') && props.byParam.has('Capa')", 90000)
        pg.wait_for_timeout(800)
        R["indice"] = pg.evaluate("() => ({ capa: props.byParam.has('Capa') ? [...props.byParam.get('Capa').keys()] : null, nav: nav.project, barra: !!document.querySelector('#modulos .mod[data-m=\"in-tierras\"]') })")
        pg.click('#modulos .mod[data-m="in-gis"]'); pg.wait_for_timeout(500)
        # ===== 1) LandXML / puntos: de Forma (02_DISENO), con un XML que no es LandXML =====
        pg.click("#vgAddXml"); espera(pg, "() => { const w = document.getElementById('gfWin'); return w && !w.classList.contains('hidden') && document.querySelector('#gfLista [data-carp]'); }", 10000)
        R["gf_raiz"] = pg.evaluate("() => ({ tit: document.getElementById('gfTit').textContent, proy: document.getElementById('gfProy').textContent, carpetas: [...document.querySelectorAll('#gfLista [data-carp]')].map(e => e.getAttribute('data-n')), equipo: !document.getElementById('gfEquipo').classList.contains('hidden'), flota: !!document.querySelector('#gfWin [data-arrastre]'), redim: getComputedStyle(document.getElementById('gfWin')).resize })")
        pg.click('#gfLista [data-carp="f-dis"]'); espera(pg, "() => document.querySelector('#gfLista [data-sel=\"i-xml\"]')", 10000)
        R["gf_dis"] = pg.evaluate("() => ({ filas: [...document.querySelectorAll('#gfLista .gfF')].map(e => e.innerText.replace(/\\s+/g, ' ').trim()), info: document.getElementById('gfInfo').textContent, ruta: document.getElementById('gfRuta').innerText })")
        pg.screenshot(path=os.path.join(SAL, "v1.425-elegir-de-forma.png"))
        pg.check('#gfLista [data-sel="i-xml"]'); pg.check('#gfLista [data-sel="i-cron"]'); pg.click("#gfAgregar")
        R["xml_t"] = espera(pg, "() => VG.superficies.length === 2 && VG.ejes.length === 1 && !GisForma.ocupado", 30000)
        R["xml"] = pg.evaluate("() => ({ sup: VG.superficies.map(s => [s.nombre, s.rol, s.nPts, s.nCaras, s.origen.tipo, s.origen.item]), ejes: VG.ejes.map(e => [e.nombre, e.staStart, Math.round(e.largo * 1000) / 1000]), capas: GIS.capas.map(c => c.nombre), estado: document.getElementById('gfEstado').textContent, arbol: document.getElementById('vgArbol').innerText.slice(0, 900) })")
        # (el mismo LandXML otra vez: no se duplica, y se dice por que)
        pg.click("#vgAddXml"); espera(pg, "() => document.querySelector('#gfLista [data-sel=\"i-xml\"]')", 10000)
        pg.check('#gfLista [data-sel="i-xml"]'); pg.click("#gfAgregar")
        espera(pg, "() => !GisForma.ocupado && /ya esta en el Visor GIS/.test(document.getElementById('gfEstado').textContent)", 15000)
        R["xml_dup"] = pg.evaluate("() => ({ sup: VG.superficies.length, ejes: VG.ejes.length, capas: GIS.capas.filter(c => /^Eje: /.test(c.nombre)).length, estado: document.getElementById('gfEstado').textContent })")
        # ===== 2) Raster .tif: el DEM de 01_TOPOGRAFIA (se lee por partes) =====
        pg.click("#vgAddTif"); raiz(pg)
        pg.click('#gfLista [data-carp="f-topo"]'); espera(pg, "() => document.querySelector('#gfLista [data-sel=\"i-dem\"]')", 10000)
        R["gf_topo_tif"] = pg.evaluate("() => [...document.querySelectorAll('#gfLista [data-sel]')].map(e => e.getAttribute('data-sel'))")
        pg.check('#gfLista [data-sel="i-dem"]'); pg.click("#gfAgregar")
        R["dem_t"] = espera(pg, "() => VG.rasters.length === 1 && !GisForma.ocupado", 60000)
        R["dem"] = pg.evaluate("() => VG.rasters.map(r => [r.nombre, r.rol, r.crs.nombre, r.ancho, r.alto, r.origen.tipo, r.origen.item])")
        # ===== 3) Capas: buscando en TODO el proyecto (sin indice: recorre las carpetas) =====
        pg.click("#vgAddCapas"); raiz(pg)
        pg.check("#gfTodo"); espera(pg, "() => GisForma.res && document.querySelectorAll('#gfLista [data-sel]').length > 0", 30000)
        R["busca"] = pg.evaluate("() => ({ filas: [...document.querySelectorAll('#gfLista [data-sel]')].map(e => e.getAttribute('data-sel')), info: document.getElementById('gfInfo').textContent })")
        pg.check('#gfLista [data-sel="i-csv"]'); pg.check('#gfLista [data-sel="i-gj"]'); pg.check('#gfLista [data-sel="i-json"]'); pg.click("#gfAgregar")
        R["capas_t"] = espera(pg, "() => GIS.capas.some(c => /puntos-topo/.test(c.nombre)) && GIS.capas.some(c => /eje-carretera/.test(c.nombre)) && GIS.capas.some(c => /eje-copia/.test(c.nombre)) && !GisForma.ocupado", 30000)
        R["capas"] = pg.evaluate("() => GIS.capas.map(c => [c.nombre, c.sistema, c.geos.length, !!c.conZ])")
        # ===== 4) Geodatabase: la carpeta trazo.gdb (boton en la fila de la carpeta) =====
        n0 = pg.evaluate("() => GIS.capas.length")
        pg.click("#vgAddGdb"); raiz(pg)
        pg.click('#gfLista [data-carp="f-gis"]'); espera(pg, "() => document.querySelector('#gfLista [data-gdb=\"f-gdb\"]')", 10000)
        R["gf_gis_gdb"] = pg.evaluate("() => ({ gdb: [...document.querySelectorAll('#gfLista [data-gdb]')].map(e => e.getAttribute('data-gdbn')), sel: [...document.querySelectorAll('#gfLista [data-sel]')].length })")
        pg.click('#gfLista [data-gdb="f-gdb"]')
        R["gdb_t"] = espera(pg, "() => /en el Visor GIS/.test(document.getElementById('gfEstado').textContent)", 30000)
        R["gdb"] = pg.evaluate("n => ({ nuevas: GIS.capas.slice(n).map(c => [c.nombre, c.grupo]), estado: document.getElementById('gfEstado').textContent })", n0)
        # ===== 5) .gdb en .zip =====
        n1 = pg.evaluate("() => GIS.capas.length")
        pg.click("#vgAddZip"); raiz(pg)
        pg.click('#gfLista [data-carp="f-gis"]'); espera(pg, "() => document.querySelector('#gfLista [data-sel=\"i-zip\"]')", 10000)
        R["gf_gis_zip"] = pg.evaluate("() => [...document.querySelectorAll('#gfLista [data-sel]')].map(e => e.getAttribute('data-sel'))")
        pg.check('#gfLista [data-sel="i-zip"]'); pg.click("#gfAgregar")
        R["zip_t"] = espera(pg, "n => GIS.capas.length > n && !GisForma.ocupado", 30000)
        R["zip"] = pg.evaluate("n => GIS.capas.slice(n).map(c => [c.nombre, c.grupo])", n1)
        # ===== 6) Desde Forma: todo lo GIS de 03_GIS =====
        pg.click("#vgAddForma"); raiz(pg)
        pg.click('#gfLista [data-carp="f-gis"]'); espera(pg, "() => document.querySelector('#gfLista [data-sel=\"i-gj\"]')", 10000)
        R["gf_todo"] = pg.evaluate("() => ({ sel: [...document.querySelectorAll('#gfLista [data-sel]')].map(e => e.getAttribute('data-sel')), gdb: [...document.querySelectorAll('#gfLista [data-gdb]')].length, tit: document.getElementById('gfTit').textContent })")
        pg.click("#gfCerrar")
        # ===== la superficie de diseno en el 3D; la de terreno pasa a "otra" para medir con el DEM =====
        pg.evaluate("() => { const i = VG.superficies.findIndex(s => s.nombre === 'Corredor - Subrasante'); document.querySelector('[data-sup3d=\"' + i + '\"]').click(); }")
        pg.evaluate("() => { const i = VG.superficies.findIndex(s => s.nombre === 'Terreno existente'); const s = document.querySelector('[data-suprol=\"' + i + '\"]'); s.value = 'otra'; s.dispatchEvent(new Event('change')); }")
        R["sup3d"] = pg.evaluate("() => VG.superficies.map(s => [s.nombre, s.rol, !!s.malla, s.malla ? s.malla.geometry.attributes.position.array.length / 3 : 0])")
        # ===== 7) MOVIMIENTO DE TIERRAS =====
        if pg.evaluate("() => !!document.querySelector('#modulos .mod[data-m=\"in-tierras\"]')"): pg.click('#modulos .mod[data-m="in-tierras"]')
        else: pg.click("#vgTierras")
        espera(pg, "() => { const w = document.getElementById('mtWin'); return w && !w.classList.contains('hidden') && document.getElementById('mtEje').options.length > 1; }", 10000)
        R["mt_win"] = pg.evaluate("() => ({ ejes: [...document.getElementById('mtEje').options].map(o => o.value), flota: !!document.querySelector('#mtWin [data-arrastre]'), redim: getComputedStyle(document.getElementById('mtWin')).resize, max: !!document.getElementById('mtMax') })")
        pg.select_option("#mtEje", "lx:Eje Carretera Prueba"); pg.wait_for_timeout(300)
        R["mt_staini"] = pg.input_value("#mtStaIni")
        pg.select_option("#mtTerTipo", "suelo"); pg.select_option("#mtDisTipo", "sup"); pg.wait_for_timeout(200)
        pg.select_option("#mtDisSup", "Corredor - Subrasante")
        for k, v in [("#mtInt", "20"), ("#mtIzq", "30"), ("#mtDer", "30"), ("#mtDx", "0.5")]: pg.fill(k, v)
        pg.click("#mtTramoMas"); pg.click("#mtTramoMas")
        pg.fill('[data-tn="0"]', "T1"); pg.fill('[data-td="0"]', "1+000"); pg.fill('[data-th="0"]', "1+400")
        pg.fill('[data-tn="1"]', "T2"); pg.fill('[data-td="1"]', "1+400"); pg.fill('[data-th="1"]', "1+830")
        # (terreno y diseno los dos "lo seleccionado en el 3D": no se calcula, y se dice por que)
        pg.select_option("#mtTerTipo", "seleccion"); pg.select_option("#mtDisTipo", "seleccion"); pg.wait_for_timeout(200); pg.click("#mtCalcular"); pg.wait_for_timeout(300)
        R["mismos"] = pg.evaluate("() => ({ res: !!MovTierras.res, corriendo: MovTierras.corriendo, estado: document.getElementById('mtEstado').textContent })")
        pg.select_option("#mtTerTipo", "suelo"); pg.select_option("#mtDisTipo", "sup"); pg.wait_for_timeout(200); pg.select_option("#mtDisSup", "Corredor - Subrasante")
        calcula(pg, "c_dem")
        R["cards"] = pg.evaluate("() => [...document.querySelectorAll('#mtRes .mtCard')].map(c => c.innerText.replace(/\\s+/g, ' '))")
        R["tramosT"] = pg.evaluate("() => [...document.querySelectorAll('.mtTramoT tbody tr')].map(t => t.innerText.replace(/\\s+/g, ' '))")
        R["bal_js"] = pg.evaluate("() => [TierrasMotor.balance(MovTierras.res.secs, 1000, 1400, MovTierras.res.cfg), TierrasMotor.balance(MovTierras.res.secs, 1400, 1830, MovTierras.res.cfg)].map(b => [b.corte, b.relleno])")
        # (agrandar la ventana: los graficos crecen con ella)
        g0 = pg.evaluate("() => document.querySelector('#mtGraf svg').getBoundingClientRect().width")
        pg.click("#mtMax"); pg.wait_for_timeout(400)
        g1 = pg.evaluate("() => document.querySelector('#mtGraf svg').getBoundingClientRect().width")
        R["agranda"] = [g0, g1]
        # clic en el grafico: elige la seccion; arrastre: suma un rango
        bx = pg.evaluate("() => { const r = document.getElementById('mtCapa').getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; }")
        by0 = bx[1]
        pg.mouse.click(bx[0] + bx[2] * 0.5, bx[1] + bx[3] * 0.3); pg.wait_for_timeout(300)
        R["clic"] = pg.evaluate("() => ({ sel: MovTierras.sel, s: MovTierras.res.secs[MovTierras.sel].s, tit: document.getElementById('mtSecTit').textContent, fila: (document.querySelector('#mtTabla tr.on') || {}).innerText || '' })")
        bx = pg.evaluate("() => { const r = document.getElementById('mtCapa').getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; }")
        R["clic_quieto"] = abs(bx[1] - by0) < 1
        pg.mouse.move(bx[0] + bx[2] * 0.2, bx[1] + bx[3] * 0.5); pg.mouse.down(); pg.mouse.move(bx[0] + bx[2] * 0.45, bx[1] + bx[3] * 0.5, steps=8); pg.mouse.up(); pg.wait_for_timeout(400)
        R["rango"] = pg.evaluate("() => ({ rango: MovTierras.rango, cards: [...document.querySelectorAll('#mtRes .mtCard .mtCardV')].map(c => c.textContent), esperado: MovTierras.rango ? TierrasMotor.balance(MovTierras.res.secs, MovTierras.rango[0], MovTierras.rango[1], MovTierras.res.cfg) : null, tit: (document.querySelector('#mtRes .mtTit') || {}).textContent })")
        pg.screenshot(path=os.path.join(SAL, "v1.425-movimiento-tierras.png"))
        pg.click('[data-tr="T2"]'); pg.wait_for_timeout(300)
        R["filtroT2"] = pg.evaluate("() => ({ filas: document.querySelectorAll('#mtTabla tbody tr').length, tit: document.querySelector('#mtRes .mtTit').textContent })")
        pg.click('[data-tr=""]'); pg.wait_for_timeout(200)
        pg.click("#mtSig"); pg.wait_for_timeout(150)
        R["sig"] = pg.evaluate("() => MovTierras.sel")
        pg.click("#mtIr3D"); pg.wait_for_timeout(200)
        pg.check("#mtCorte3D"); pg.wait_for_timeout(200)
        R["corte3d"] = pg.evaluate("() => ({ puesto: MovTierras.cortePuesto })")
        pg.uncheck("#mtCorte3D"); pg.wait_for_timeout(150)
        R["corte3d_no"] = pg.evaluate("() => MovTierras.cortePuesto")
        pg.click("#mtMax"); pg.wait_for_timeout(300)
        # ===== 8) materiales: afirmado y cuneta (elementos del modelo por "Capa") y el relleno entre dos superficies =====
        pg.select_option("#mtMatParam", "Capa"); pg.wait_for_timeout(300)
        pg.check('#mtMatVals input[value="C-AFIRMADO"]'); pg.check('#mtMatVals input[value="C-CUNETA"]')
        pg.select_option("#mtEntreA", "Corredor - Subrasante"); pg.select_option("#mtEntreB", "Terreno existente")
        pg.click("#mtMatCalc")
        R["mat_t"] = espera(pg, "() => MovTierras.mat.res && !MovTierras.corriendo", 60000)
        R["mat"] = pg.evaluate("() => MovTierras.mat.res ? MovTierras.mat.res.map(g => ({ n: g.nombre, total: g.total, modelo: g.volModelo || 0, tramos: g.porTramo.map(t => [t.nombre, t.v]), sinMalla: g.sinMalla || 0 })) : null")
        R["mat_tabla"] = pg.evaluate("() => [...document.querySelectorAll('.mtMat tbody tr')].map(t => t.innerText.replace(/\\s+/g, ' '))")
        # ===== 9) Excel =====
        with pg.expect_download() as dl: pg.click("#mtExcel")
        dl.value.save_as(C["XLSX"]); R["xlsx"] = os.path.getsize(C["XLSX"])
        # ===== 10) otras fuentes: TIN de LandXML, TIN de puntos, el modelo como diseno, el eje de una capa y el del modelo =====
        pg.select_option("#mtTerTipo", "sup"); pg.wait_for_timeout(200); pg.select_option("#mtTerSup", "Terreno existente")
        calcula(pg, "c_tin")
        pg.select_option("#mtTerTipo", "tin"); pg.wait_for_timeout(200)
        pg.evaluate("() => { const i = [...document.querySelectorAll('#mtTerCapas input')].find(x => /puntos-topo/.test(x.value)); if (i) i.checked = true; }")
        calcula(pg, "c_csv")
        pg.select_option("#mtTerTipo", "sup"); pg.wait_for_timeout(200); pg.select_option("#mtTerSup", "Terreno existente")
        pg.select_option("#mtDisTipo", "modelo"); pg.wait_for_timeout(200); pg.select_option("#mtDisParam", "Capa"); pg.wait_for_timeout(200)
        pg.check('#mtDisVals input[value="C-SUBRASANTE"]'); pg.check('input[name="mtCara"][value="sup"]')
        calcula(pg, "c_mod")
        pg.select_option("#mtDisTipo", "sup"); pg.wait_for_timeout(200); pg.select_option("#mtDisSup", "Corredor - Subrasante")
        clave = pg.evaluate("() => [...document.getElementById('mtEje').options].map(o => o.value).find(v => /^capa:eje-carretera/.test(v) && /#-1$/.test(v))")
        R["clave_capa"] = clave
        pg.select_option("#mtEje", clave); pg.wait_for_timeout(200); pg.fill("#mtStaIni", "1+000")
        calcula(pg, "c_ejecapa")
        pg.evaluate("() => { const t = models[0].getInstanceTree(); let id = null; t.enumNodeChildren(t.getRootId(), (x) => { if (/^Eje Carretera Prueba/.test(t.getNodeName(x))) id = x; }, true); viewer.select([id], models[0]); }")
        pg.select_option("#mtEje", "modelo"); pg.wait_for_timeout(300); pg.fill("#mtStaIni", "1+000")
        calcula(pg, "c_ejemod")
        # factores
        pg.select_option("#mtEje", "lx:Eje Carretera Prueba"); pg.wait_for_timeout(200)
        pg.evaluate("() => { document.querySelector('#mtCfg details:nth-of-type(5)').open = true; }")
        pg.fill("#mtFc", "1.1"); calcula(pg, "c_fac_inv"); pg.fill("#mtFc", "0.9"); pg.fill("#mtFe", "1.25"); pg.fill("#mtFa", "80")
        calcula(pg, "c_fac")
        R["fac"] = pg.evaluate("() => { const b = TierrasMotor.balance(MovTierras.res.secs, MovTierras.res.desde, MovTierras.res.hasta, MovTierras.res.cfg); return { b, cards: [...document.querySelectorAll('#mtRes .mtCard .mtCardV')].map(c => c.textContent) }; }")
        R["sesion"] = pg.evaluate("() => JSON.parse(localStorage.getItem('visor_session') || '{}').tierras || null")
        # ===== 11) volver a entrar: el LandXML de Forma vuelve solo; la configuracion, tambien =====
        pg.reload()
        espera(pg, "() => typeof models !== 'undefined' && models.length === 1 && !indiceEnMarcha && document.getElementById('busy').classList.contains('hidden')", 90000)
        R["vuelve_t"] = espera(pg, "() => VG.superficies.length === 2 && VG.ejes.length === 1 && VG.rasters.length === 1", 60000)
        R["vuelve"] = pg.evaluate("() => ({ sup: VG.superficies.map(s => [s.nombre, s.rol, !!s.malla]), ejes: VG.ejes.map(e => e.nombre) })")
        pg.evaluate("() => mtAlterna()"); pg.wait_for_timeout(500)
        R["vuelve_cfg"] = pg.evaluate("() => ({ eje: document.getElementById('mtEje').value, fc: document.getElementById('mtFc').value, tramos: MovTierras.cfg.tramos.map(t => t.nombre + ':' + t.desde + '-' + t.hasta) })")
        pg.evaluate("() => { const w = document.getElementById('mtWin'); w.classList.add('hidden'); vgAlterna(); }"); pg.wait_for_timeout(400)
        # (el suelo GIS con el DEM de Forma, sin mapa base: el corredor sobre su terreno y el eje encima)
        pg.select_option("#vgBase", "no"); pg.click("#vgActivar")
        pg.evaluate("() => { const r = document.getElementById('vgOpac'); r.value = 70; r.dispatchEvent(new Event('input')); }")
        espera(pg, "() => VG.activo && VG.SUELO.visibles > 0 && VG.SUELO.cola.length === 0 && VG.SUELO.enCurso === 0", 90000)
        pg.evaluate("() => viewer.navigation.setView(new THREE.Vector3(-120, -180, 260), new THREE.Vector3(180, 330, 55))"); pg.wait_for_timeout(2500)
        espera(pg, "() => VG.SUELO.cola.length === 0 && VG.SUELO.enCurso === 0", 60000); pg.wait_for_timeout(800)
        R["suelo3d"] = pg.evaluate("() => ({ vis: VG.SUELO.visibles, activo: VG.activo })")
        pg.screenshot(path=os.path.join(SAL, "v1.425-landxml-3d.png"))
        # (la superficie de terreno LandXML vuelve a ser "Terreno natural": el suelo 3D se rehace con ella donde la hay, con el DEM fuera)
        dem = pg.evaluate("() => { const sp = VG.superficies.find(s => s.nombre === 'Terreno existente'); let n = 0, d = 0; for (const t of VG.SUELO.tiles.values()) { if (t.estado !== 'listo' || !t.pts) continue; const c = VG.cotasSup(sp, t.pts); for (let k = 0; k < c.length; k++) if (isFinite(c[k])) { n++; d = Math.max(d, Math.abs(t.h[k] - c[k])); } } return { n, d }; }")
        pg.evaluate("() => { const i = VG.superficies.findIndex(s => s.nombre === 'Terreno existente'); const s = document.querySelector('[data-suprol=\"' + i + '\"]'); s.value = 'terreno'; s.dispatchEvent(new Event('change')); }")
        pg.wait_for_timeout(500); espera(pg, "() => VG.SUELO.visibles > 0 && VG.SUELO.cola.length === 0 && VG.SUELO.enCurso === 0", 60000); pg.wait_for_timeout(500)
        R["suelo_lx"] = pg.evaluate("() => { const sp = VG.superficies.find(s => s.nombre === 'Terreno existente'); let n = 0, d = 0, fuera = 0; for (const t of VG.SUELO.tiles.values()) { if (t.estado !== 'listo' || !t.pts) continue; const c = VG.cotasSup(sp, t.pts); for (let k = 0; k < c.length; k++) { if (isFinite(c[k])) { n++; d = Math.max(d, Math.abs(t.h[k] - c[k])); } else if (isFinite(t.h[k])) fuera++; } } return { n, d, fuera, rol: sp.rol }; }")
        R["suelo_dem"] = dem
    except Exception as x:
        R["excepcion"] = str(x)[:800]
    b.close()
print(json.dumps(R))
`);
    const salida = await new Promise((resv) => { const pp2 = cp.spawn('python3', [path.join(datos, 'v.py'), path.join(datos, 'conf.json')]); let so = '', se = ''; pp2.stdout.on('data', t => { so += t; }); pp2.stderr.on('data', t => { se += t; }); pp2.on('close', () => resv({ so, se })); });
    let R = null; try { R = JSON.parse(salida.so.trim().split('\n').pop()); } catch (e) { console.log('NO SALIO JSON:', salida.so.slice(-1500), salida.se.slice(-3000)); fallos++; }
    if (R) { try { fs.writeFileSync(path.join(os.tmpdir(), 'v425-resultado.json'), JSON.stringify(R)); } catch (e) {} revisa(R); }
  } finally { proc.kill(); aps.close(); try { fs.unlinkSync(envoltorio); } catch (e) {} }
  fin();

  function revisa(R) {
    if (R.excepcion) console.log('  (excepcion en el navegador: ' + R.excepcion + ')');
    const nuevos = () => {
      ok(R.xml_dup && R.xml_dup.sup === 2 && R.xml_dup.ejes === 1 && R.xml_dup.capas === 1 && /ya esta en el Visor GIS/.test(R.xml_dup.estado),
         'el mismo LandXML otra vez no se duplica (siguen 2 superficies y 1 eje) y se dice por que: ' + (R.xml_dup ? R.xml_dup.estado.slice(0, 140) : '-'));
      ok(R.mismos && !R.mismos.res && !R.mismos.corriendo && /son lo mismo/.test(R.mismos.estado), 'terreno y diseno los dos "lo seleccionado en el 3D": no se calcula (daria 0) y se dice: ' + (R.mismos ? R.mismos.estado.slice(0, 120) : '-'));
      ok(R.c_fac_inv && R.c_fac_inv.avisos.some(a => /contraccion 1[.,]10 \(mayor que 1\)/.test(a)), 'una contraccion mayor que 1 (el factor de compactacion al reves) se avisa en los datos usados');
      ok(R.suelo_dem && R.suelo_lx && R.suelo_lx.rol === 'terreno' && R.suelo_lx.n > 50 && R.suelo_lx.d < 1e-3 && R.suelo_dem.d > 0.05,
         'el suelo 3D sigue a la superficie de terreno LandXML (manda sobre el DEM): ' + (R.suelo_lx ? R.suelo_lx.n + ' puntos de teselas a ' + (R.suelo_lx.d * 1000).toFixed(2) + ' mm de ella (con el DEM estaban a ' + (R.suelo_dem.d * 100).toFixed(0) + ' cm)' : '-'));
    };
    ok(R.t0 != null && R.indice && (R.indice.capa || []).includes('C-SUBRASANTE') && R.indice.nav === 'b.p1', 'el modelo de la carretera (DWG con subrasante, afirmado, cuneta y eje) carga e indexa su "Capa"; el proyecto de Forma esta abierto');
    ok(R.gf_raiz && R.gf_raiz.carpetas.join() === '01_TOPOGRAFIA,02_DISENO,03_GIS' && /LandXML/.test(R.gf_raiz.tit) && /CARRETERA PRUEBA/.test(R.gf_raiz.proy) && R.gf_raiz.equipo && R.gf_raiz.flota && R.gf_raiz.redim === 'both',
       '"LandXML / puntos" abre las carpetas del proyecto en Forma (con "Desde este equipo..." a mano); la ventana se mueve y se agranda');
    ok(R.gf_dis && R.gf_dis.filas.length === 2 && R.gf_dis.filas.some(t => /carretera\.xml/.test(t)) && R.gf_dis.filas.some(t => /cronograma\.xml/.test(t)) && !R.gf_dis.filas.some(t => /\.dwg/.test(t)) && /de otro tipo/.test(R.gf_dis.info),
       '   en 02_DISENO solo se ofrecen los .xml (el DWG no): ' + (R.gf_dis ? R.gf_dis.filas.join(' | ') : '-'));
    ok(R.xml_t != null && R.xml.sup.length === 2 && R.xml.sup.every(s => s[4] === 'forma' && s[5] === 'i-xml') && R.xml.sup.find(s => s[0] === 'Terreno existente')[1] === 'terreno' && R.xml.sup.find(s => s[0] === 'Corredor - Subrasante')[1] === 'diseno' &&
       R.xml.ejes[0][0] === 'Eje Carretera Prueba' && R.xml.ejes[0][1] === 1000 && Math.abs(R.xml.ejes[0][2] - 830) < 1e-3 && R.xml.capas.includes('Eje: Eje Carretera Prueba') && /cronograma\.xml: no es un LandXML/.test(R.xml.estado),
       'el LandXML de Forma entra al Visor GIS: terreno (terreno natural), corredor (diseno), el eje con su 1+000 como capa; el cronograma.xml se rechaza con su motivo');
    ok(R.dem_t != null && R.gf_topo_tif.join() === 'i-dem' && R.dem.length === 1 && R.dem[0][1] === 'terreno' && /17S/.test(R.dem[0][2]) && R.dem[0][5] === 'forma' && R.pedidos.raster > 0 && !R.pedidos.archivo.includes('i-dem'),
       '"Raster .tif": el DEM de 01_TOPOGRAFIA (solo el .tif se ofrece; ni el CSV ni el PDF) se lee POR PARTES de Forma (' + R.pedidos.raster + ' pedidos, sin bajarlo entero)');
    ok(R.capas_t != null && R.busca.filas.includes('i-csv') && R.busca.filas.includes('i-gj') && !R.busca.filas.includes('i-dem') && /todo el proyecto/.test(R.busca.info) &&
       R.capas.some(c => /puntos-topo/.test(c[0]) && c[2] === 888 && c[3]) && R.capas.some(c => /eje-carretera/.test(c[0]) && c[2] === 1) && R.capas.some(c => c[0] === 'eje-copia.json (Docs)' && c[2] === 1),
       '"Capas", buscando en TODO el proyecto: el CSV de puntos (888 con cota) y el eje en GeoJSON (.geojson y un .json), de carpetas distintas, en un solo paso');
    ok(R.gdb_t != null && R.gf_gis_gdb.gdb.includes('trazo.gdb') && R.gf_gis_gdb.sel === 0 && R.gdb.nuevas.length >= 4 && R.gdb.nuevas.every(c => /trazo\.gdb/.test(c[1])),
       '"Geodatabase .gdb": la carpeta trazo.gdb de Forma se abre desde su fila (' + (R.gdb ? R.gdb.nuevas.length : 0) + ' capas)');
    ok(R.zip_t != null && R.gf_gis_zip.join() === 'i-zip' && R.zip.length >= 1, '".gdb en .zip": el .zip de Forma (' + (R.zip ? R.zip.map(c => c[0]).join(', ') : '-') + ')');
    ok(R.gf_todo && R.gf_todo.sel.includes('i-zip') && R.gf_todo.sel.includes('i-gj') && R.gf_todo.gdb === 1, '"Desde Forma": todo lo GIS de la carpeta (zip, geojson y la .gdb) en la misma ventana');
    ok(R.sup3d && R.sup3d.find(s => s[0] === 'Corredor - Subrasante')[2] && R.sup3d.find(s => s[0] === 'Corredor - Subrasante')[3] === 2080 && R.sup3d.find(s => s[0] === 'Terreno existente')[1] === 'otra',
       'una superficie LandXML se dibuja en el 3D (sus 2.080 puntos); su papel se cambia en el arbol');
    ok(R.indice.barra && R.mt_win && R.mt_win.ejes.includes('lx:Eje Carretera Prueba') && R.mt_win.ejes.includes('modelo') && R.mt_win.flota && R.mt_win.redim === 'both' && R.mt_win.max && R.mt_staini === '1+000.00',
       'Movimiento de tierras: en la barra izquierda; ejes de LandXML, de capas y del modelo; la progresiva inicial sale del LandXML; se mueve, se agranda y se maximiza');
    const cmp = (lbl, ref, tolA, tolR, tolT) => {
      const r = R[lbl]; if (!r) return { okk: false, txt: 'sin resultado (' + (R['estado_' + lbl] || '') + ')' };
      let peor = 0, donde = null;
      r.secs.forEach((s, i) => { for (const [k, c] of [[1, 'corte'], [2, 'relleno']]) { const d = Math.abs(s[k] - ref[c][i]), lim = Math.max(tolA, tolR * ref[c][i]); if (d / lim > peor) { peor = d / lim; donde = [s[0], c, s[k], ref[c][i]]; } } });
      const vc = vRef(ref, 'corte'), vr = vRef(ref, 'relleno');
      const okk = r.secs.length === E.stas.length && r.secs.every((s, i) => Math.abs(s[0] - E.stas[i]) < 0.01) && peor <= 1 && Math.abs(r.acC - vc) / vc < tolT && Math.abs(r.acR - vr) / vr < tolT;
      return { okk, txt: r.secs.length + ' secciones; peor ' + (donde ? donde[1] + ' en ' + donde[0] + ': ' + f2(donde[2]) + ' / ' + f2(donde[3]) : '-') + '; corte ' + f2(r.acC) + ' / ' + f2(vc) + ' m3, relleno ' + f2(r.acR) + ' / ' + f2(vr) + ' m3' };
    };
    const c1 = cmp('c_dem', E.dem, 0.15, 0.01, 0.003);
    ok(c1.okk && /suelo del Visor GIS/.test(R.c_dem.T) && /1 DEM/.test(R.c_dem.T) && /Corredor - Subrasante/.test(R.c_dem.D), 'TERRENO = DEM .tif de Forma, DISENO = superficie LandXML, eje LandXML: contra Python — ' + c1.txt);
    const B1 = R.bal_js;
    ok(R.tramosT.length === 2 && /^T1 1\+000\.00 1\+400\.00/.test(R.tramosT[0]) && /^T2 1\+400\.00 1\+830\.00/.test(R.tramosT[1]) && Math.abs(B1[0][0] + B1[1][0] - R.c_dem.acC) < 0.01 && Math.abs(B1[0][1] + B1[1][1] - R.c_dem.acR) < 0.01 && R.cards.length === 6,
       '   balance por tramo (T1 + T2 = el total) y las seis tarjetas: ' + R.cards.slice(0, 2).join(' · '));
    ok(R.agranda && R.agranda[1] > R.agranda[0] * 1.2, '   al agrandar la ventana el grafico crece con ella (' + Math.round(R.agranda[0]) + ' -> ' + Math.round(R.agranda[1]) + ' px)');
    ok(R.clic && R.clic.sel > 0 && R.clic_quieto && R.clic.tit.indexOf(R.clic.fila.split(/\s+/)[0]) >= 0 && R.rango && R.rango.rango && R.rango.esperado && R.rango.cards[0].replace(/[^\d]/g, '') === String(Math.round(R.rango.esperado.corte)).replace(/[^\d]/g, ''),
       '   clic en el grafico: se ve esa seccion y su fila; arrastrar: suma el rango (' + (R.rango && R.rango.rango ? R.rango.rango.map(v => v.toFixed(1)).join(' a ') : '-') + ', corte ' + (R.rango ? R.rango.cards[0] : '-') + ')');
    ok(R.filtroT2 && /T2/.test(R.filtroT2.tit) && R.filtroT2.filas === 23 && R.sig > 0 && R.corte3d && R.corte3d.puesto === true && R.corte3d_no === false, '   el filtro por tramo (T2: 23 secciones), seccion siguiente, y el corte 3D en la seccion (se pone y se quita)');
    const mat = R.mat || [], af = mat.find(g => g.n === 'C-AFIRMADO'), cu = mat.find(g => g.n === 'C-CUNETA'), en = mat.find(g => /^Entre/.test(g.n));
    ok(af && Math.abs(af.total - 1.8 * 830) / (1.8 * 830) < 0.002 && Math.abs(af.modelo - E.vol_modelo_afirmado) < 0.01 && Math.abs(af.tramos[0][1] - 1.8 * 400) < 1.5 && Math.abs(af.tramos[1][1] - 1.8 * 430) < 1.5,
       'MATERIALES: afirmado (0,25 x 7,20 m) por secciones ' + (af ? f2(af.total) : '-') + ' m3 (esperado 1.494,00), solidos del modelo ' + (af ? f2(af.modelo) : '-') + ' m3; T1 ' + (af ? f2(af.tramos[0][1]) : '-') + ', T2 ' + (af ? f2(af.tramos[1][1]) : '-'));
    const difCu = cu ? (cu.total - cu.modelo) / cu.modelo * 100 : NaN;
    ok(cu && Math.abs(cu.total - 0.12 * 830) / (0.12 * 830) < 0.003 && Math.abs(cu.modelo - E.vol_modelo_cuneta) < 0.01 && difCu < 0 && difCu > -0.6 && R.mat_tabla.some(t => /C-CUNETA/.test(t) && /-0[,.]\d%/.test(t)),
       '   cuneta de concreto (0,30 x 0,40 m, por el borde exterior de la curva): ' + (cu ? f2(cu.total) : '-') + ' m3 por secciones contra ' + (cu ? f2(cu.modelo) : '-') + ' m3 del modelo (' + difCu.toFixed(2) + '%: las secciones no miden lo que la curva alarga el borde exterior; la tabla lo muestra)');
    const vrTin = R.c_tin ? R.c_tin.acR : NaN;
    ok(en && Math.abs(en.total - vrTin) / vrTin < 0.002, '   la capa ENTRE dos superficies (subrasante sobre terreno) da el relleno: ' + (en ? f2(en.total) : '-') + ' m3 = ' + f2(vrTin) + ' m3');
    ok(R.xlsx > 4000, '   Excel exportado (' + R.xlsx + ' bytes)');
    const c2 = cmp('c_tin', E.tin, 0.05, 0.005, 0.001); ok(c2.okk && /Terreno existente/.test(R.c_tin.T), 'TERRENO = superficie LandXML: ' + c2.txt);
    const c3 = cmp('c_csv', E.csv, 0.15, 0.01, 0.003); ok(c3.okk && /TIN de 888 puntos/.test(R.c_csv.T), 'TERRENO = TIN de 888 puntos del CSV de Forma (Delaunator): ' + c3.txt);
    const c4 = cmp('c_mod', E.tin, 0.05, 0.005, 0.001); ok(c4.okk && /elemento\(s\) del modelo/.test(R.c_mod.D) && /cara superior/.test(R.c_mod.D), 'DISENO = elementos del modelo (Capa = C-SUBRASANTE, cara superior): ' + c4.txt);
    const c5 = cmp('c_ejecapa', E.tin, 0.1, 0.01, 0.002); ok(R.clave_capa && c5.okk, 'EJE = la linea del GeoJSON de Forma (progresiva inicial 1+000 a mano): ' + c5.txt);
    const c6 = cmp('c_ejemod', E.tin, 0.1, 0.01, 0.002); ok(c6.okk && R.c_ejemod.eje === 'linea del modelo', 'EJE = la linea del modelo seleccionada en el 3D (el alineamiento del DWG): ' + c6.txt);
    const fac = R.fac && R.fac.b;
    ok(fac && Math.abs(fac.compensado - Math.min(fac.relleno, fac.corte * 0.8 * 0.9)) < 1e-6 && Math.abs(fac.aDme - fac.excedente * 1.25) < 1e-6 && R.fac.cards[3].replace(/[^\d]/g, '') === String(Math.round(fac.excedente)),
       'con los factores (0,90 / 1,25 / 80%): compensado ' + (fac ? f2(fac.compensado) : '-') + ', excedente ' + (fac ? f2(fac.excedente) : '-') + ', a DME ' + (fac ? f2(fac.aDme) : '-') + ', prestamo ' + (fac ? f2(fac.prestamo) : '-') + ' m3');
    ok(R.sesion && R.sesion.cfg && R.sesion.cfg.tramos.length === 2 && R.vuelve_t != null && R.vuelve.sup.length === 2 && R.vuelve.sup.find(s => s[0] === 'Corredor - Subrasante')[2] && R.vuelve.sup.find(s => s[0] === 'Terreno existente')[1] === 'otra' &&
       R.vuelve_cfg && R.vuelve_cfg.eje === 'lx:Eje Carretera Prueba' && R.vuelve_cfg.fc === '0.9' && R.vuelve_cfg.tramos.join() === 'T1:1+000-1+400,T2:1+400-1+830',
       'al volver a entrar: el LandXML de Forma vuelve solo (con el papel y el 3D de cada superficie) y Movimiento de tierras recuerda eje, factores y tramos');
    nuevos();
    ok(R.err.length === 0, 'sin errores de JavaScript' + (R.err.length ? ': ' + R.err.join(' | ') : ''));
    ok(R.dialogos.length === 0, 'sin ventanas de alerta' + (R.dialogos.length ? ': ' + R.dialogos.join(' | ') : ''));
    console.log('  (capturas: ' + ['v1.425-elegir-de-forma.png', 'v1.425-movimiento-tierras.png', 'v1.425-landxml-3d.png'].map(f => path.join(SALIDA, f)).join(', ') + ')');
  }
  function fin() { console.log(fallos ? '\n' + fallos + ' FALLO(S)' : '\nTODO OK'); process.exit(fallos ? 1 : 0); }
})();
