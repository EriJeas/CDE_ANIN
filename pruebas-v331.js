/*
 * BATERIA v1.331 — EL PORTAL EN COLORES CLAROS (el visor sigue oscuro).
 * Mira la paleta de portal.html, que no quede ningun color del tema oscuro en
 * el portal, y corre poEscala y poBarras REALES: la ultima fecha llega al borde
 * derecho del grafico y los nombres largos se recortan con puntos suspensivos.
 */
const fs = require('fs'), vm = require('vm');
let fallos = 0;
const ok = (c, m) => { if (c) console.log('  OK  ' + m); else { console.log('FALLO ' + m); fallos++; } };
const html = fs.readFileSync('public/portal.html', 'utf8'), po = fs.readFileSync('public/js/portal.js', 'utf8');
const index = fs.readFileSync('public/index.html', 'utf8');
ok(/--fondo:#f3f6f9; --caja:#ffffff;/.test(html) && /--texto:#1f2d3a;/.test(html), 'fondo claro (#f3f6f9), cajas blancas y texto oscuro');
ok(!/#0b0f13|#11181f|#22303b|#dfe7ee|#8fa1b0|#0f2129|#0d141a/i.test(html + po), 'ningun color del tema oscuro VIEJO queda en el portal (el modo oscuro de la v1.334 usa su propia paleta)');
ok(html.includes('js/portal.js?v=547') && !/js\/app\.js/.test(html), 'el portal pide su propio script nuevo; no carga el visor');
ok(!index.includes('portal.js') && !index.includes('portal.html'), 'el visor (index.html) no carga nada del portal: su tema oscuro no cambia');
const C = { Math, String, Number, Object };
vm.createContext(C);
const ini = po.indexOf('const escP'); const fin = po.indexOf('\n', po.indexOf('const pct')) + 1;
vm.runInContext(po.slice(ini, fin) + '\n' + po.slice(po.indexOf('function poEscala('), po.indexOf('\n}\n', po.indexOf('function poEscala(')) + 2) + '\n' +
  po.slice(po.indexOf('function poBarras('), po.indexOf('\n}\n', po.indexOf('function poBarras(')) + 2) + '\n' +
  po.slice(po.indexOf('function poCab('), po.indexOf('\n}\n', po.indexOf('function poCab(')) + 2), C);   // v1.334: la cabecera con "ver en grande"
const pts = vm.runInContext('poEscala([10, 20, 30, 40], 520, 200, 26, 80)', C);
ok(pts.length === 4 && Math.abs(pts[3][0] - (520 - 26)) < 1e-9 && Math.abs(pts[0][0] - 26) < 1e-9, 'la primera fecha al borde izquierdo y la ULTIMA al derecho');
ok(Math.abs(pts[3][1] - (200 - 26 - (40 / 80) * (200 - 52))) < 1e-9, 'con la escala comun de todas las lineas del grafico');
const b = vm.runInContext("poBarras({ '100030 - HOSPITAL REGIONAL LA ESPERANZA (HUANUCO)': 58, 'Corto': 3 }, 'X')", C);
ok(/100030 - HOSPITAL REGIONAL\u2026/.test(b) && />Corto</.test(b), 'los nombres largos se recortan con puntos suspensivos; los cortos, enteros');
ok(/class="gt"/.test(b) && /class="gs"/.test(b) && /svg \.gs \{ fill:var\(--suave\); \} svg \.gt \{ fill:var\(--texto\); \}/.test(html), 'el texto de las barras toma los colores del tema (v1.334: claro u oscuro)');
if (fallos) { console.log('\n== ' + fallos + ' FALLOS =='); process.exit(1); }
console.log('\n== v1.331 EN ORDEN ==');
