/*
 * EL EXTRACTOR COMPARTIDO CON EL VISOR, EN EL NAVEGADOR (v0.36.3). Para los modelos grandes el índice lo arma el navegador de quien abre el
 * modelo, como en el visor (exporta-indice.js): ahí está la memoria que el servidor de 512 MB no tiene. Para que las cifras sean EXACTAMENTE las
 * mismas que cuando lo arma el servidor, el navegador usa los MISMOS archivos de compartido-visor/ (extractor-modelos.js con su Resumen, los
 * clasificadores del visor y sus nombres de parámetro), servidos tal cual dentro de un envoltorio CommonJS: no hay copia que mantener; cuando
 * herramientas/actualiza-clasificadores.js los actualiza, el navegador recibe lo mismo.
 * Lo que solo existe en Node se sustituye por lo mínimo: `vm` (las funciones del visor se evalúan en su propio ámbito), `process.env` vacío y
 * los módulos de disco y SQLite como objetos vacíos (el navegador no llega a usarlos: lee las propiedades del visualizador de Autodesk).
 */
'use strict';
const fs = require('fs'), path = require('path');
const DIR = path.join(__dirname, '..', 'compartido-visor');
const MODULOS = ['recorre', 'clasificadores-visor', 'reporte-forma', 'extractor-modelos'];
/* vm.runInContext(código, C): evalúa el código con las variables de C a la vista, deja en C lo que el código declara y devuelve su última
   expresión si termina en «;NOMBRE;» (así lo usa el extractor con CANON). */
const VM_NAVEGADOR = `{
  createContext: function (C) { return C; },
  runInContext: function (code, C) {
    var nombres = [], rx = /^(?:function\\s*\\*?\\s*|const\\s+|let\\s+|var\\s+|class\\s+)([A-Za-z_$][\\w$]*)/gm, m;
    while ((m = rx.exec(code))) if (nombres.indexOf(m[1]) < 0) nombres.push(m[1]);
    var ult = /;\\s*([A-Za-z_$][\\w$]*)\\s*;\\s*$/.exec(code), claves = Object.keys(C);
    var cola = nombres.map(function (n) { return 'try{__C[' + JSON.stringify(n) + ']=' + n + '}catch(__e){}'; }).join(';');
    var f = Function.apply(null, ['__C'].concat(claves, [code + '\\n;' + cola + '\\n;return ' + (ult ? ult[1] : 'undefined') + ';']));
    return f.apply(null, [C].concat(claves.map(function (k) { return C[k]; })));
  }
}`;
let CACHE = null;
/** El texto del script (y su firma, para la caché del navegador). */
function paquete() {
  const partes = MODULOS.map((n) => { const r = path.join(DIR, n + '.js'); return { n, t: fs.readFileSync(r, 'utf8'), m: fs.statSync(r).mtimeMs }; });
  const firma = partes.map(p => p.n + ':' + p.t.length + ':' + Math.round(p.m)).join('|');
  if (CACHE && CACHE.firma === firma) return CACHE;
  const txt = '/* compartido-visor para el navegador (generado por lib/compartido-navegador.js; no editar) */\n(function (G) {\n' +
    '  var process = { env: {}, version: "navegador" };\n  var VM = ' + VM_NAVEGADOR + ';\n  var MODS = {}, HECHOS = {};\n' +
    '  function req(n) { if (n === "vm") return VM; var k = String(n).replace(/^\\.\\//, "").replace(/\\.js$/, ""); var f = MODS[k]; if (!f) return {}; if (!HECHOS[k]) { var m = { exports: {} }; HECHOS[k] = m; f(m, m.exports, req, process); } return HECHOS[k].exports; }\n' +
    partes.map(p => '  MODS[' + JSON.stringify(p.n) + '] = function (module, exports, require, process) {\n' + p.t + '\n};\n').join('') +
    '  G.CDE_EXTRACTOR = req("./extractor-modelos");\n})(typeof window !== "undefined" ? window : globalThis);\n';
  CACHE = { firma, txt, etag: '"cv-' + require('crypto').createHash('sha1').update(txt).digest('hex').slice(0, 16) + '"' };
  return CACHE;
}
/** GET /js/compartido-visor.js */
function ruta(app) {
  app.get('/js/compartido-visor.js', (req, res) => {
    try { const p = paquete(); res.set('Content-Type', 'application/javascript; charset=utf-8'); res.set('ETag', p.etag); res.set('Cache-Control', 'no-cache');
      if (req.get('if-none-match') === p.etag) return res.status(304).end(); res.send(p.txt); }
    catch (e) { res.status(500).type('text/plain').send('// ' + String(e.message || e)); }
  });
}
module.exports = { paquete, ruta };
