/*
 * BATERIA v1.422 — EL ANALISIS DE UN PROYECTO GRANDE (IREN SUR) SE GUARDA, LLEGA AL RESPALDO Y SOBREVIVE A LOS REINICIOS.
 *
 * Erick (26/10/2026): "en teoria habian cargado todos los datos... aparecieron los dashboards, luego de eso desaparecieron los
 * graficos, recargue la pagina... y cuando vuelvo a seleccionar iren sur, de nuevo esta extrayendo todos los datos, como si no
 * hubiera extraido nada". El disco del servidor en Render se borra al reiniciarse; la copia buena es el respaldo de GitHub, y el
 * analisis de IREN Sur (73.000 documentos, unos 80 MB de JSON) no llegaba: cifrado pasaba de los 100 MB que GitHub acepta por
 * archivo. Se prueba, con un analisis sintetico del tamano de IREN Sur y un GitHub de mentira que, como el de verdad, rechaza
 * los archivos de mas de 100 MiB:
 *   1. el analisis se escribe por trozos: el mismo texto que JSON.stringify, byte a byte, con mucha menos memoria;
 *   2. el respaldo: lo de antes (sin comprimir) no llega a GitHub y se reintenta sin pausa; ahora va comprimido, sube en una
 *      sola peticion y se restaura identico (con y sin clave, por trozos y entero); lo ya respaldado sin comprimir se sigue
 *      restaurando; un choque 409 de un archivo grande no se fusiona; un archivo grande que falla espera cada vez mas; el
 *      estado de cada archivo (pendiente, subiendo, respaldado, error); lo que GitHub no aceptaria no se manda;
 *   3. el servidor real, de punta a punta: guardar el analisis, verlo respaldado, matar el servidor (como un reinicio de Render),
 *      arrancar otro con el disco VACIO y encontrar el analisis entero (sin volver a leer Forma). Y lo de antes: el analisis no
 *      llega al respaldo, al reiniciarse falta, y ahora el portal lo DICE;
 *   4. en el navegador: el proyecto con su aviso "Respaldado en GitHub", sin volver a leer Forma; un fallo pasajero del servidor
 *      (502) ya no borra el tablero; y el aviso del analisis que se perdio.
 * Opcional: BASE_ANTERIOR=<carpeta de la v1.421> repite la parte 3 con el servidor de la v1.421 (para comparar).
 */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process'), http = require('http'), crypto = require('crypto');
let fallos = 0;
const ok = (c, m) => { if (c) console.log('  OK  ' + m); else { console.log('FALLO ' + m); fallos++; } };
const leer = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');
const srv = leer('server.js'), rgh = leer('respaldo-github.js'), po = leer('public/js/portal.js'), html = leer('public/portal.html'), idx = leer('public/index.html');
const RGH = path.join(__dirname, 'respaldo-github.js');
const SALIDA = fs.existsSync('/mnt/user-data/outputs') ? '/mnt/user-data/outputs' : os.tmpdir();
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'v422-'));
const MIB = 1048576, mb = (n) => Math.round(n / MIB * 10) / 10;

/* El analisis sintetico "IREN Sur": 73.000 documentos y 40.000 incidencias, con los campos del censo y de las incidencias reales. */
const GENERA = String.raw`
let rnd = 12345; const az = (n) => { rnd = (rnd * 1103515245 + 12345) & 0x7fffffff; return rnd % n; };
const pal = 'revisar corregir plano membrete cota detalle tuberia red agua desague estructura losa viga columna muro especialidad arquitectura instalaciones electricas sanitarias mecanicas metrado presupuesto cronograma memoria descriptiva calculo diseno compatibilizacion interferencia modelo bim nivel escala leyenda rotulo tipo letra anexo contrato clausula seccion volumen eir bep loin'.split(' ');
const frase = (n) => Array.from({ length: n }, () => pal[az(pal.length)]).join(' ');
const especs = ['ARQ', 'EST', 'IISS', 'IIEE', 'IIMM', 'COM', 'SEG', 'EQU'], gente = ['Ana Ruiz Torres', 'Luis Paz Salas', 'Carla Rojas', 'Jorge Quispe Huaman'];
function arma(N, NI) {
  const filas = [], incid = [], flujos = [], revs = [];
  for (let i = 0; i < N; i++) {
    const e = especs[i % especs.length], n1 = '0' + (1 + i % 5) + ' ESTUDIO DEFINITIVO', n2 = '0' + (1 + i % 9) + ' ' + e, n3 = 'SUB-' + (i % 37), n4 = 'ENTREGA ' + (1 + i % 6);
    filas.push({ estado: ['Aprobado', 'Rechazado', 'En revision', '', 'Aprobado con comentarios'][i % 5], desc: i % 4 ? '' : frase(6), estadoFuente: i % 2 ? 'revision' : 'atributo',
      ruta: 'Project Files/' + n1 + '/' + n2 + '/' + n3 + '/' + n4, nombre: 'IREN-SUR-' + e + '-PL-' + String(i).padStart(6, '0') + (i % 3 ? '.pdf' : i % 2 ? '.dwg' : '.rvt'), nVer: 1 + i % 4, peso: 100000 + az(9000000),
      fPrim: '2025-0' + (1 + i % 9) + '-1' + (i % 9) + 'T1' + (i % 9) + ':2' + (i % 6) + ':00.0000000Z', quien: gente[i % 4], fUlt: '2026-0' + (1 + i % 9) + '-2' + (i % 8) + 'T0' + (i % 9) + ':1' + (i % 6) + ':00.0000000Z', quienUlt: gente[(i + 1) % 4],
      tipUrn: 'urn:adsk.wipprod:fs.file:vf.' + (i * 7919).toString(36).padStart(22, 'Q') + '?version=' + (1 + i % 4), nivel1: n1, nivel2: n2, nivel3: n3, nivel4: n4, nivel5: '', nivel6: '', nivel7: '', nivel8: '', nivel9: '', nivel10: '',
      flujo: i % 2 ? 'WF_REVISION_ANIN_' + (i % 7) : '', flujoId: i % 2 ? '#' + (1000 + i % 900) : '', p: 0, k: 'urn:adsk.wipprod:dm.lineage:' + (i * 104729).toString(36).padStart(22, 'Z') });
    if (i % 2) revs.push({ p: 0, s: 1000 + i % 900, estado: ['Cerrado', 'Abierto', 'En curso'][i % 3], e: ['Cerrado', 'Abierto', 'En curso'][i % 3], n: 'Revision ' + (1000 + i % 900), w: 'WF_REVISION_ANIN_' + (i % 7), k: filas[i].k, r: ['Aprobado', 'Rechazado'][i % 2], f: '2026-05-0' + (1 + i % 9) });
  }
  for (let n = 0; n < NI; n++) incid.push({ p: 0, e: ['Abierto', 'Cerrado', 'Borrador', 'Cerrado', 'Pendiente', 'En revision'][n % 6], v: n % 5 ? 'En plazo' : 'Vencida', c: 'Comentario: ' + frase(4 + n % 12), t: 'Revisores - ANIN', o: gente[n % 3], a: ['GHEMET', 'CONSORCIO IREN', 'ANIN'][n % 3],
    f: '2026-0' + (1 + n % 9) + '-1' + (n % 9), n: 1 + n, ti: 'Observacion ' + (1 + n) + ': ' + frase(3), d: frase(10 + n % 40), cr: n % 3 ? '' : '2026-0' + (1 + n % 9) + '-2' + (n % 8), im: ['Nivel Alto', 'Nivel Medio', 'Nivel Bajo'][n % 3], ri: 'RIBA 0' + (2 + n % 3),
    di: ['Arquitectura', 'Estructuras', 'Instalaciones Sanitarias', 'Instalaciones Electricas'][n % 4], fv: '', fc: n % 2 ? '2026-09-0' + (1 + n % 9) : '', fu: '2026-09-1' + (n % 9), du: '', doc: filas[n % N].nombre });
  for (let n = 0; n < 900; n++) flujos.push({ p: 0, e: n % 4 ? 'Cerrado' : 'Abierto', w: 'WF_REVISION_ANIN_' + (n % 7), f: '2026-05-01', v: 'En plazo', n: 'Revision ' + (1000 + n), s: 1000 + n });
  return { DF: { filas, proys: [{ id: 'b.iren', nombre: '_DEO-100021-IREN_SUR', hub: 'b.hub' }], revs, conEstado: true }, incid, flujos, hoy: '2026-10-26', fecha: '2026-10-26T20:10:00.000Z', quien: 'Erick', hub: 'b.hub',
    archivos: filas.length, incidencias: incid.length, avisos: [], completitud: { completo: true }, chinchetas: 1, estadosForma: 1, verificacion: null, nombres: null };
}`;
const GEN = path.join(TMP, 'genera.js');
fs.writeFileSync(GEN, GENERA + '\nmodule.exports = { arma };\nif (require.main === module) require("fs").writeFileSync(process.argv[2], JSON.stringify(arma(+process.argv[3], +process.argv[4])));\n');
const IREN = path.join(TMP, 'iren.json');
cp.execFileSync(process.execPath, [GEN, IREN, '73000', '40000']);
const TAM_IREN = fs.statSync(IREN).size;

/* Un proceso aparte (la memoria se mide en el: VmHWM, el pico de memoria del proceso). Devuelve la ultima linea JSON que imprime. */
const HWM = "const hwm = () => +/VmHWM:\\s+(\\d+)/.exec(require('fs').readFileSync('/proc/self/status', 'utf8'))[1] / 1024;";
const hijo = (codigo, env, args) => new Promise((resv) => {
  const f = path.join(TMP, 'hijo-' + Math.random().toString(36).slice(2) + '.js'); fs.writeFileSync(f, codigo);
  cp.execFile(process.execPath, (args || []).concat([f]), { env: Object.assign({}, process.env, { NODE_OPTIONS: '', GH_TOKEN: 'tk', GH_REPO: 'erick/datos', GH_API: GH, GH_RETARDO_MS: '30', GH_CARPETA: 'datos' }, env), timeout: 240000, maxBuffer: 16 * MIB },
    (err, so, se) => { let r = null; try { r = JSON.parse(String(so).trim().split('\n').pop()); } catch (e) { r = { error: String(se || (err && err.message) || so).slice(-1500) }; } resv(r); });
});

/* El GitHub de mentira: guarda lo que recibe y lo devuelve como GitHub; como el de verdad, rechaza los archivos de mas de 100 MiB. */
const repo = new Map();   // ruta -> { content (base64, tal cual llego), sha }
const ghLog = [];         // { metodo, ruta, cl, tam (del archivo en el repo), cuando }
let ghModo = {};
const LIMITE_GH = 100 * MIB;
const gh = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]), ruta = u.replace(/^.*\/contents\//, '');
  const j = (x, c) => { res.writeHead(c || 200, { 'Content-Type': 'application/json' }); res.end(typeof x === 'string' ? x : JSON.stringify(x)); };
  const cl = Number(req.headers['content-length'] || -1);
  if (req.method === 'PUT' && cl > LIMITE_GH * 4 / 3 + 4096) {   // (mas de 100 MiB de archivo: se rechaza sin guardarlo en memoria)
    ghLog.push({ metodo: 'PUT', ruta, cl, tam: Math.round(cl * 3 / 4), cuando: Date.now(), rechazado: true });
    req.resume(); return req.on('end', () => j({ message: 'this exceeds GitHub\'s file size limit of 100.00 MB' }, 422));
  }
  const t = []; req.on('data', d => t.push(d));
  req.on('end', () => {
    const cuerpo = Buffer.concat(t);
    if (/\/git\/trees\//.test(u)) return repo.size && !ghModo.sinArbol ? j({ tree: [...repo].map(([r, x]) => ({ path: r, type: 'blob', sha: x.sha, size: Math.floor(x.content.length * 3 / 4) - (x.content.endsWith('==') ? 2 : x.content.endsWith('=') ? 1 : 0) })) }) : j({ message: 'Not Found' }, 404);
    if (req.method === 'PUT') {
      ghLog.push({ metodo: 'PUT', ruta, cl, cuando: Date.now() });
      if (ghModo.falla === ruta) return j({ message: 'Server Error (de mentira)' }, 500);
      if (ghModo.choque === ruta && !ghModo.chocado) { ghModo.chocado = true; return j({ message: 'sha no coincide' }, 409); }
      let b = null; try { b = JSON.parse(cuerpo.toString('utf8')); } catch (e) {}
      if (!b || typeof b.content !== 'string') return j({ message: 'cuerpo no valido' }, 400);
      const sha = crypto.createHash('sha1').update(b.content).digest('hex'); repo.set(ruta, { content: b.content, sha });
      ghLog[ghLog.length - 1].tam = Math.floor(b.content.length * 3 / 4);
      const responde = () => j({ content: { sha } });
      return ghModo.lento ? setTimeout(responde, ghModo.lento) : responde();
    }
    const m = /\/git\/blobs\/(\w+)$/.exec(u);
    if (m) { for (const [, x] of repo) if (x.sha === m[1]) { if (/raw/.test(req.headers.accept || '')) { res.writeHead(200, { 'Content-Type': 'application/vnd.github.raw' }); return res.end(Buffer.from(x.content, 'base64')); }
      return j('{"sha":"' + x.sha + '","encoding":"base64","content":"' + x.content.replace(/(.{60})/g, '$1\\n') + '"}'); } return j({ message: 'Not Found' }, 404); }
    if (repo.has(ruta)) { const x = repo.get(ruta), tam = Math.floor(x.content.length * 3 / 4); return j({ sha: ghModo.shaArriba || x.sha, size: tam, encoding: tam > MIB ? 'none' : 'base64', content: tam > MIB ? '' : x.content.replace(/(.{60})/g, '$1\n') }); }
    return j({ message: 'Not Found' }, 404);
  });
});
let GH = '';
const colgado = http.createServer(() => {});   // un Autodesk que no responde: la lectura se queda "andando"

console.log('--- 0. Donde esta cada cosa ---');
ok(srv.includes('function guardaJsonPorTrozos(ruta, datos) {') && srv.includes("if (!guardaJsonPorTrozos(r, datos)) throw new Error('no se pudo escribir en el disco del servidor');") &&
   srv.includes('function fgIndiceAnota(archivo, dato) {') && srv.includes("const FG_INDICE_ARCH = path.join(RAIZ_DATOS, 'portal-forma-indice.json');") && srv.indexOf('fgIndiceAnota(path.basename(r)') < srv.indexOf('try { respaldo.marca(r); } catch (e) {}\n  fgAnotaMeta(r, pid, datos);'),
   'el servidor: el analisis se escribe por trozos (guardaJsonPorTrozos) y se anota en el indice ANTES de marcarlo para el respaldo');
ok(srv.includes('function fgRespaldoDe(pid) {') && srv.includes("app.get('/api/portal/:pid/forma-respaldo', requirePortal, (req, res) => {") && srv.includes('admin ? { respaldo: fgRespaldoDe(pid) } : {}') && srv.includes('perdido && admin ? { perdido } : {}') &&
   srv.includes("if (x && x.pid) { const n = { pid: x.pid, hub: x.hub || '', mt: st.mtimeMs, tam: st.size }; FG_META.set(archivo, n); return n; }") &&
   srv.includes("for (const [k, j] of portalFormas) if (j.pid === pid && j.estado === 'andando') return res.json({ trabajo: k, enCurso: true });") &&
   srv.includes('(d.incid || []).length <= 20000 && (d.proys || []).every(p => p.incCompleto !== false)) portafolioCache.set(LLAVE_P,'),
   '   el estado del respaldo del analisis (/forma-respaldo y en /forma-guardada), el analisis perdido, el proyecto y la nube del indice tras un reinicio; un proyecto que ya se esta leyendo no se lee dos veces a la vez; las incidencias de un proyecto grande no se quedan en la cache');
ok(rgh.includes('const COMPRIME_DESDE = Number(process.env.GH_COMPRIME_DESDE) || 2 * 1048576;') && rgh.includes('function leeParaSubirComprimido(rutaLocal, comprobar) {') && rgh.includes('async function descomprimeSiHace(ruta) {') &&
   rgh.includes('function abre(bruto) {') && !rgh.includes("descifra(Buffer.from(String(b64)") && rgh.includes('function estadoDe(rutaLocal) {') && rgh.includes('async function vacia(forzar) {') && rgh.includes('await vacia(true);') &&
   rgh.includes("return trasSubir(rutaLocal, info, reintento, url, r, null, crudo);"),
   'respaldo-github.js: de 2 MB para arriba sube comprimido; lo que baja se descomprime (por trozos y entero); estadoDe; la espera de los grandes que fallan; el choque 409 se decide por el tamano del archivo (no el comprimido)');
ok(po.includes('function poAvisoConexion(texto) {') && po.includes("PO.cargadoUnaVez = true; poAvisoConexion('');") && !po.includes("} catch (e) { $p('pTablero').innerHTML = '<div class=\"caja vacio\">No se pudo leer el portal: ' + escP(e.message) + '</div>'; return; }") &&
   po.includes('function poRespaldoPinta(pid, r) {') && po.includes('function poFormaPerdidoHtml(x) {') && po.includes("poFormaCarga(p, j.perdido ? poFormaPerdidoHtml(j.perdido) : '')") && po.includes("if (j && j.estado === 'sin-datos' && recien0 && !esPort) {"),
   'el portal: un fallo pasajero ya no borra el tablero (aviso y reintento al minuto); el aviso del respaldo; el aviso del analisis perdido; y no se vuelve a leer en bucle');
ok(/<script src="js\/portal\.js\?v=548"><\/script>/.test(html) && /\?v=548/.test(idx) && !/\?v=488/.test(idx + html) && html.includes('#pAvisoConexion {') && html.includes('.chip.pResp-ok'), 'token de cache 489 y los estilos de los avisos');

(async () => {
  await new Promise(r => gh.listen(0, '127.0.0.1', r));
  GH = 'http://127.0.0.1:' + gh.address().port;
  await new Promise(r => colgado.listen(0, '127.0.0.1', r));

  console.log('--- 1. El analisis se escribe por trozos ---');
  {
    const i = srv.indexOf('function guardaJsonPorTrozos('), k = srv.indexOf('\n}\n', i) + 3;
    const guardaJsonPorTrozos = new Function('require', 'console', srv.slice(i, k) + '\nreturn guardaJsonPorTrozos;')(require, { warn() {} });
    const casos = [{}, [], { a: undefined, b: () => 1, c: Symbol('x'), d: null, e: NaN, f: Infinity, g: -0, h: [undefined, () => 1, Symbol('y'), NaN] },
      { fecha: new Date('2026-10-26T20:10:00Z'), arr: [new Date(0), { x: new Date(1) }], s: new String('caja'), n: new Number(3), b: new Boolean(false), m: new Map([[1, 2]]) },
      { 'clave "rara"\n': 'valor     \ud800 sola, 😀, ñandú ●', 10: 'num', 2: 'dos', z: { y: { x: { w: { v: [1, [2, [3, { u: undefined }]]] } } } } },
      { DF: { filas: Array.from({ length: 5000 }, (_, n) => ({ n, s: 'fila ' + n + ' "q" \\ ñ', u: n % 3 ? undefined : 1, f: n % 2 ? null : 1.5e-7 })), proys: [{ id: 'b.p' }] }, incid: [1, 'dos', null, [3]], toJ: { toJSON() { return 'propio'; } } },
      'texto suelto', 42, null, [[[]]]];
    let malos = 0;
    casos.forEach((c, n) => { const f = path.join(TMP, 'eq' + n + '.json'); const r = guardaJsonPorTrozos(f, c); if (!r || fs.readFileSync(f, 'utf8') !== JSON.stringify(c)) malos++; });
    const igualIren = guardaJsonPorTrozos(path.join(TMP, 'iren-trozos.json'), JSON.parse(fs.readFileSync(IREN, 'utf8'))) && fs.readFileSync(path.join(TMP, 'iren-trozos.json')).equals(fs.readFileSync(IREN));
    try { fs.unlinkSync(path.join(TMP, 'iren-trozos.json')); } catch (e) {}
    ok(!malos && igualIren, 'el texto es EXACTAMENTE el de JSON.stringify: ' + casos.length + ' casos raros (undefined, funciones, fechas, toJSON, cajas, claves numericas y con comillas, surrogates) y el analisis de IREN Sur (' + mb(TAM_IREN) + ' MB), byte a byte');
    const mide = (como) => hijo(HWM + `
const fs = require('fs'); const g = require(${JSON.stringify(GEN)}).arma(73000, 40000);
const fuente = fs.readFileSync(${JSON.stringify(path.join(__dirname, 'server.js'))}, 'utf8');
const sacar = (n) => { const i = fuente.indexOf('function ' + n + '('), k = fuente.indexOf('\\n}\\n', i) + 3; return new Function('require', 'console', fuente.slice(i, k) + '\\nreturn ' + n + ';')(require, console); };
const f = sacar(${JSON.stringify(como)});
global.gc(); const a = hwm(); const t = Date.now(); f(${JSON.stringify(path.join(TMP, 'mide-'))} + ${JSON.stringify(como)} + '.json', g);
console.log(JSON.stringify({ sube: Math.round(hwm() - a), ms: Date.now() - t }));`, {}, ['--expose-gc']);
    const mViejo = await mide('guardaJson'), mNuevo = await mide('guardaJsonPorTrozos');
    ok(mNuevo && mViejo && mNuevo.sube != null && mViejo.sube != null && mNuevo.sube < 90 && mViejo.sube > 2 * mNuevo.sube + 40,
       'la memoria al guardar el analisis de IREN Sur: por trozos sube ' + (mNuevo && mNuevo.sube) + ' MB (' + (mNuevo && mNuevo.ms) + ' ms); con guardaJson (el texto entero y su copia), ' + (mViejo && mViejo.sube) + ' MB');
  }

  console.log('--- 2. El respaldo de un archivo grande ---');
  const raiz = path.join(TMP, 'datos'); fs.mkdirSync(path.join(raiz, 'portal-forma'), { recursive: true });
  const IREN_D = path.join(raiz, 'portal-forma', 'b.iren.json'); fs.copyFileSync(IREN, IREN_D);
  const REL = 'datos/portal-forma/b.iren.json';
  const putsDe = (r) => ghLog.filter(x => x.metodo === 'PUT' && x.ruta === r);
  // lo de ANTES (v1.421): sin comprimir, sin tope y reintentando cada 4 x GH_RETARDO_MS; el proceso "se cae" a los 6 s
  const antes = { GH_COMPRIME_DESDE: '1e15', GH_TOPE_ARCHIVO: '1e15', GH_ESPERA_MAX_MS: '1' };
  const subeY = (espera, extra) => HWM + `const R = require(${JSON.stringify(RGH)});
(async () => { await R.restaura(${JSON.stringify(raiz)}); await new Promise(r => setTimeout(r, 200)); const a = hwm(); const t0 = Date.now(); R.marca(${JSON.stringify(IREN_D)});
  ${espera}
  const e = R.estado(); console.log(JSON.stringify({ sube: Math.round(hwm() - a), ms: Date.now() - t0, subidas: e.subidas, fallos: e.fallos, error: e.ultimoError, estadoDe: R.estadoDe(${JSON.stringify(IREN_D)}) ${extra || ''} })); process.exit(0); })();`;
  repo.clear(); ghLog.length = 0;
  const rA = await hijo(subeY('await new Promise(r => setTimeout(r, 6000));'), Object.assign({ DATOS_CLAVE: 'clave-de-datos' }, antes));
  const pA = putsDe(REL);
  ok(rA && !repo.has(REL) && pA.length >= 3 && pA.every(x => x.rechazado) && /100/.test(rA.error || '') && rA.estadoDe && /^(error|subiendo)$/.test(rA.estadoDe.estado) && /100/.test(rA.estadoDe.error || ''),
     'ANTES (v1.421): el analisis de IREN Sur (' + mb(TAM_IREN) + ' MB) cifrado ocupa ' + (pA[0] ? mb(pA[0].tam) : '?') + ' MB: GitHub lo rechaza (mas de 100 MiB), y en 6 s se intento ' + pA.length + ' veces (' + (rA && rA.sube) + ' MB de memoria); nunca llega al respaldo');
  repo.clear(); ghLog.length = 0;
  const rN = await hijo(subeY('await R.vaciaYa(120000);'), { DATOS_CLAVE: 'clave-de-datos' });
  const pN = putsDe(REL), enRepo = repo.has(REL) ? Math.floor(repo.get(REL).content.length * 3 / 4) : 0;
  ok(rN && rN.subidas >= 1 && pN.length === 1 && enRepo > 0 && enRepo < 15 * MIB && rN.estadoDe && rN.estadoDe.estado === 'ok' && rN.sube < 60,
     'AHORA: sube comprimido en UNA peticion: ' + mb(TAM_IREN) + ' MB -> ' + mb(enRepo) + ' MB en el repositorio (cifrado), en ' + (rN && rN.ms) + ' ms y con ' + (rN && rN.sube) + ' MB de memoria; queda "respaldado" (estadoDe: ok)');
  const sobre = enRepo ? Buffer.from(repo.get(REL).content, 'base64').toString('latin1', 0, 64) : '';
  ok(/^\{"sello":"visor-anin-aes256gcm-1","sal":"/.test(sobre), '   el sobre cifrado es el de siempre (el mismo sello y formato: se lee con la clave de siempre)');
  const restaura = (destino, env) => hijo(HWM + `const R = require(${JSON.stringify(RGH)}); (async () => { await new Promise(r => setTimeout(r, 200)); const a = hwm(); const r = await R.restaura(${JSON.stringify(destino)}); console.log(JSON.stringify({ sube: Math.round(hwm() - a), r, e: R.estado().ultimoError, est: R.estadoDe(require('path').join(${JSON.stringify(destino)}, 'portal-forma', 'b.iren.json')) })); })();`, env);
  const igualA = (d) => { try { return fs.readFileSync(path.join(d, 'portal-forma', 'b.iren.json')).equals(fs.readFileSync(IREN)); } catch (e) { return false; } };
  const d1 = path.join(TMP, 'r1'), d2 = path.join(TMP, 'r2');
  const r1 = await restaura(d1, { DATOS_CLAVE: 'clave-de-datos' }), r2 = await restaura(d2, { DATOS_CLAVE: 'clave-de-datos', GH_BAJADA_ENTERA_MAX: '1e15', GH_COMPRIME_RUTAS: '^ninguna-ruta$' });   // (r2: el camino entero, el de respaldo si falla el de trozos)
  ok(r1 && r1.r && r1.r.bajados === 1 && igualA(d1) && r1.est.estado === 'ok' && r1.sube < 60 && r2 && r2.r && r2.r.bajados === 1 && igualA(d2) && !fs.readdirSync(path.join(d1, 'portal-forma')).some(f => /bajando|claro/.test(f)),
     '   y se RESTAURA identico al arrancar (disco vacio): por trozos (' + (r1 && r1.sube) + ' MB de memoria, sin temporales) y entero (' + (r2 && r2.sube) + ' MB); queda "respaldado"');
  const rK = await restaura(path.join(TMP, 'r3'), { DATOS_CLAVE: 'otra-clave' });
  ok(rK && rK.r && rK.r.bajados === 0 && /authenticate/i.test(rK.e || '') && !fs.existsSync(path.join(TMP, 'r3', 'portal-forma', 'b.iren.json')), '   con la clave equivocada no se escribe nada (GCM lo detecta, como siempre)');
  // sin clave: comprimido en claro (empieza como gzip)
  repo.clear(); ghLog.length = 0;
  const rS = await hijo(subeY('await R.vaciaYa(120000);'), { DATOS_CLAVE: '' });
  const crudoS = repo.has(REL) ? Buffer.from(repo.get(REL).content, 'base64') : null;
  const d4 = path.join(TMP, 'r4'), d5 = path.join(TMP, 'r5');
  const r4 = await restaura(d4, { DATOS_CLAVE: '' }), r5 = await restaura(d5, { DATOS_CLAVE: '', GH_BAJADA_ENTERA_MAX: '1e15', GH_COMPRIME_RUTAS: '^ninguna-ruta$' });
  ok(rS && rS.subidas >= 1 && crudoS && crudoS[0] === 0x1f && crudoS[1] === 0x8b && crudoS.length < 15 * MIB && igualA(d4) && igualA(d5),
     '   sin DATOS_CLAVE: va comprimido en claro (' + (crudoS ? mb(crudoS.length) : '?') + ' MB) y se restaura identico, por trozos y entero');
  // lo respaldado ANTES (sin comprimir, con y sin clave, chico y grande) se sigue restaurando con esta version
  {
    let bien = 0, total = 0;
    const medio = path.join(raiz, 'medio.json'), chico = path.join(raiz, 'chico.json');
    fs.writeFileSync(medio, JSON.stringify(require(GEN).arma(15000, 3000))); fs.writeFileSync(chico, JSON.stringify({ a: 'chico ñ' }));
    for (const clave of ['clave-de-datos', '']) {
      repo.clear();
      await hijo(`const R = require(${JSON.stringify(RGH)}); (async () => { await R.restaura(${JSON.stringify(raiz)}); R.marca(${JSON.stringify(medio)}); R.marca(${JSON.stringify(chico)}); await R.vaciaYa(60000); console.log('{}'); })();`, Object.assign({ DATOS_CLAVE: clave }, antes));
      const viejoSinGz = [...repo.values()].every(x => { const b = Buffer.from(x.content, 'base64'); return !(b[0] === 0x1f && b[1] === 0x8b); });
      for (const baja of ['65536', '1e15']) {
        const d = path.join(TMP, 'compat-' + (clave ? 'c' : 's') + baja); await hijo(`const R = require(${JSON.stringify(RGH)}); (async () => { console.log(JSON.stringify(await R.restaura(${JSON.stringify(d)}))); })();`, { DATOS_CLAVE: clave, GH_BAJADA_ENTERA_MAX: baja });
        for (const f of ['medio.json', 'chico.json']) { total++; try { if (viejoSinGz && fs.readFileSync(path.join(d, f)).equals(fs.readFileSync(path.join(raiz, f)))) bien++; } catch (e) {} }
      }
    }
    ok(bien === total, '   lo que ya esta en el respaldo SIN comprimir (subido por la v1.421: con y sin clave, chico y de ' + mb(fs.statSync(medio).size) + ' MB) se restaura identico con esta version (' + bien + ' de ' + total + ')');
    // solo los analisis del portal van comprimidos: lo demas (licencias, ajustes, indices...) queda como siempre (una version anterior lo sigue leyendo)
    const medioPF = path.join(raiz, 'portal-forma', 'medio.json'); fs.copyFileSync(medio, medioPF);
    repo.clear();
    await hijo(`const R = require(${JSON.stringify(RGH)}); (async () => { await R.restaura(${JSON.stringify(raiz)}); R.marca(${JSON.stringify(medio)}); R.marca(${JSON.stringify(medioPF)}); await R.vaciaYa(60000); console.log('{}'); })();`, { DATOS_CLAVE: '' });
    const gzDe = (r) => { const x = repo.get(r); if (!x) return null; const b = Buffer.from(x.content, 'base64'); return b[0] === 0x1f && b[1] === 0x8b; };
    ok(gzDe('datos/medio.json') === false && Buffer.from(repo.get('datos/medio.json').content, 'base64').equals(fs.readFileSync(medio)) && gzDe('datos/portal-forma/medio.json') === true,
       '   solo los analisis del portal (portal-forma/) van comprimidos: otro archivo de ' + mb(fs.statSync(medio).size) + ' MB (ajustes, indices...) queda en el repositorio EXACTAMENTE como antes (una version anterior lo sigue leyendo)');
    // textoEn / leeActual / el camino de siempre (bajaTexto) leen lo comprimido
    repo.clear();
    await hijo(`const R = require(${JSON.stringify(RGH)}); (async () => { await R.restaura(${JSON.stringify(raiz)}); R.marca(${JSON.stringify(medioPF)}); await R.vaciaYa(60000); console.log('{}'); })();`, { DATOS_CLAVE: 'clave-de-datos' });
    const lt = await hijo(`const R = require(${JSON.stringify(RGH)}); (async () => { await R.restaura(${JSON.stringify(path.join(TMP, 'lt'))}); const a = await R.leeActual('datos/portal-forma/medio.json'); const t = await R.textoEn('datos/portal-forma/medio.json', 'main');
      const txt = require('fs').readFileSync(${JSON.stringify(medio)}, 'utf8'); console.log(JSON.stringify({ a: a.estado === 'ok' && a.texto === txt, t: t === txt })); })();`, { DATOS_CLAVE: 'clave-de-datos' });
    ok(lt && lt.a && lt.t && gzDe('datos/portal-forma/medio.json') === false, '   leeActual y textoEn (la reparacion y la historia del respaldo) leen el analisis comprimido (y cifrado) como el de siempre');
  }
  // un choque 409 con un analisis grande: no se baja ni se fusiona (se decide por el tamano del archivo, no por el comprimido)
  repo.clear(); ghLog.length = 0; repo.set(REL, { content: Buffer.from('{"viejo":1}').toString('base64'), sha: 'sha-viejo' });
  ghModo = { choque: REL, shaArriba: 'sha-de-arriba', sinArbol: true };
  const rC = await hijo(subeY('await R.vaciaYa(120000);', ', fusiones: e.fusiones'), { DATOS_CLAVE: 'clave-de-datos' });
  ok(rC && rC.subidas >= 1 && rC.fusiones === 0 && putsDe(REL).length === 2 && rC.sube < 90, '   un choque 409 con el analisis grande: no se baja ni se fusiona (eso tumbaba la memoria): se reintenta con el sha de arriba (' + (rC && rC.sube) + ' MB)');
  ghModo = {};
  // un archivo grande que falla siempre: antes se reintentaba sin pausa; ahora espera cada vez mas (y guardarlo de nuevo lo intenta enseguida)
  {
    const g3 = path.join(raiz, 'portal-forma', 'b.g3.json'); fs.writeFileSync(g3, JSON.stringify(require(GEN).arma(12000, 2000)));
    const REL3 = 'datos/portal-forma/b.g3.json';
    const codigo = `const R = require(${JSON.stringify(RGH)});
(async () => { await R.restaura(${JSON.stringify(raiz)}); R.marca(${JSON.stringify(g3)}); await new Promise(r => setTimeout(r, 4000)); const e1 = R.estadoDe(${JSON.stringify(g3)}); const est = R.estado();
  console.log(JSON.stringify({ e1, falta: e1.reintento ? e1.reintento - Date.now() : null, fallidos: est.fallidos })); process.exit(0); })();`;
    repo.clear(); ghLog.length = 0; ghModo = { falla: REL3 };
    const vA = await hijo(codigo, Object.assign({ DATOS_CLAVE: 'clave-de-datos' }, antes)); const nA = putsDe(REL3).length;
    ghLog.length = 0;
    const vN = await hijo(codigo, { DATOS_CLAVE: 'clave-de-datos' }); const nN = putsDe(REL3).length;
    ghModo = {};
    ok(vN && vN.e1 && vN.e1.estado === 'error' && vN.falta > 0 && /500/.test(vN.e1.error) && nN <= 6 && nA >= 2 * nN && vN.fallidos[0].rel === REL3,
       'un archivo grande que GitHub no acepta: en 4 s, antes ' + nA + ' intentos (leerlo y mandarlo entero cada vez), ahora ' + nN + ' (espera cada vez mas, hasta 15 min); su estado dice el error y el proximo intento');
    // guardar de nuevo: enseguida
    repo.clear(); ghLog.length = 0;
    const vM = await hijo(`const R = require(${JSON.stringify(RGH)}); (async () => { await R.restaura(${JSON.stringify(raiz)}); R.marca(${JSON.stringify(g3)});
      await new Promise(r => setTimeout(r, 300)); const p = R.estadoDe(${JSON.stringify(g3)}).estado; await R.vaciaYa(60000); console.log(JSON.stringify({ p, f: R.estadoDe(${JSON.stringify(g3)}).estado })); })();`, { DATOS_CLAVE: 'clave-de-datos', GH_RETARDO_MS: '2000' });
    ok(vM && vM.p === 'pendiente' && vM.f === 'ok' && repo.has(REL3), '   el estado de un archivo: "pendiente" al guardarlo, "ok" (respaldado) al subir');
    // "subiendo" mientras GitHub responde
    repo.clear(); ghLog.length = 0; ghModo = { lento: 1500 };
    const vS = await hijo(`const R = require(${JSON.stringify(RGH)}); (async () => { await R.restaura(${JSON.stringify(raiz)}); R.marca(${JSON.stringify(g3)});
      await new Promise(r => setTimeout(r, 900)); const s = R.estadoDe(${JSON.stringify(g3)}); await R.vaciaYa(60000); console.log(JSON.stringify({ s })); })();`, { DATOS_CLAVE: 'clave-de-datos' });
    ghModo = {};
    ok(vS && vS.s && vS.s.estado === 'subiendo' && vS.s.mb > 0 && vS.s.mbArchivo > vS.s.mb, '   y "subiendo" mientras sube (' + (vS && vS.s && vS.s.mb) + ' MB comprimido de ' + (vS && vS.s && vS.s.mbArchivo) + ' MB)');
    // lo que GitHub no aceptaria (aqui, con el tope en 1 MB): no se manda, y el error lo dice
    repo.clear(); ghLog.length = 0;
    const vT = await hijo(`const R = require(${JSON.stringify(RGH)}); (async () => { await R.restaura(${JSON.stringify(raiz)}); R.marca(${JSON.stringify(g3)}); const t0 = Date.now(); await R.vaciaYa(20000); console.log(JSON.stringify({ e: R.estadoDe(${JSON.stringify(g3)}), ms: Date.now() - t0 })); })();`, { DATOS_CLAVE: 'clave-de-datos', GH_TOPE_ARCHIVO: '1000000' });
    ok(vT && vT.e && vT.e.estado === 'error' && /demasiado grande para el respaldo de GitHub: [\d.]+ MB ya comprimido/.test(vT.e.error) && !putsDe(REL3).length && vT.ms < 2500, '   lo que GitHub no aceptaria no se manda (ni se reintenta hasta volver a guardarlo; el apagado no lo espera: ' + (vT && vT.ms) + ' ms): "' + (vT && vT.e && vT.e.error) + '"');
    // al apagar, los archivos chicos (licencias, avance...) suben ANTES que un analisis grande; un error viejo no se muestra como el de ahora
    repo.clear(); ghLog.length = 0; ghModo = { falla: REL3 };
    const chico2 = path.join(raiz, 'licencias-x.json'); fs.writeFileSync(chico2, JSON.stringify({ aceptadas: ['ana@anin.gob.pe'] }));
    const vO = await hijo(`const R = require(${JSON.stringify(RGH)}); (async () => { await R.restaura(${JSON.stringify(raiz)}); R.marca(${JSON.stringify(g3)});
      for (let i = 0; i < 250 && R.estadoDe(${JSON.stringify(g3)}).estado !== 'error'; i++) await new Promise(r => setTimeout(r, 20));
      const e1 = R.estadoDe(${JSON.stringify(g3)}).estado; R.marca(${JSON.stringify(g3)}); const e2 = R.estadoDe(${JSON.stringify(g3)}).estado; R.marca(${JSON.stringify(chico2)}); await R.vaciaYa(20000); console.log(JSON.stringify({ e1, e2 })); })();`, { DATOS_CLAVE: 'clave-de-datos', GH_RETARDO_MS: '30' });
    ghModo = {};
    const orden = ghLog.filter(x => x.metodo === 'PUT').map(x => x.ruta), iChico = orden.lastIndexOf('datos/licencias-x.json'), iUlt = orden.lastIndexOf(REL3);
    ok(vO && vO.e1 === 'error' && vO.e2 === 'pendiente' && iChico >= 0 && iChico < iUlt, '   al apagar, lo chico (licencias-x.json) sube antes que el analisis grande que se estaba reintentando; y al volver a guardar, el estado pasa de "error" a "pendiente"');
  }

  console.log('--- 3. El servidor real: guardar, reiniciar con el disco vacio, y el analisis sigue ahi ---');
  const corre = async (nombre, base, dir, env) => {
    const fuente = fs.readFileSync(path.join(base, 'server.js'), 'utf8');
    const ruta = "if (process.env.PRUEBA_SESION === '1') app.post('/api/__prueba/fg-guarda', express.json({ limit: '1kb' }), (req, res) => { try { const d = JSON.parse(fs.readFileSync(process.env.PRUEBA_ANALISIS, 'utf8')); fgGuarda(String(req.body.pid), d); res.json({ ok: true }); } catch (e) { res.status(500).json({ error: e.message }); } });\n";
    const envoltorio = path.join(base, '_srv-prueba-v422-' + nombre + '.js');
    fs.writeFileSync(envoltorio, fuente.replace("const API_BASE = 'https://developer.api.autodesk.com';", "const API_BASE = process.env.APS_API_BASE || 'https://developer.api.autodesk.com';").replace("app.get('/healthz',", ruta + "app.get('/healthz',"));
    const puerto = 43100 + Math.floor(Math.random() * 800);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'portal-proyectos.json'), JSON.stringify({ proyectos: [{ id: 'b.iren', nombre: '_DEO-100021-IREN_SUR', hub: 'b.hub', nube: 'ANIN' }] }));
    const e = Object.assign({}, process.env, { PORT: String(puerto), DATOS_DIR: dir, HORA_CIERRE: '24', HORA_APERTURA: '0', ADMIN_USER: 'admin', ADMIN_PASS: 'clave-de-prueba', APS_API_BASE: 'http://127.0.0.1:1', PRUEBA_SESION: '1', SESSION_SECRET: 'secreto-de-prueba-v422',
      GH_TOKEN: 'tk', GH_REPO: 'erick/datos', GH_API: GH, GH_CARPETA: 'datos', DATOS_CLAVE: 'clave-de-datos', PRUEBA_ANALISIS: IREN, NODE_OPTIONS: '' }, env || {});
    delete e.VISOR_ACCESO;
    const pr = cp.spawn(process.execPath, [envoltorio], { env: e, cwd: base }); let log = ''; pr.stdout.on('data', t => { log += t; }); pr.stderr.on('data', t => { log += t; });
    const pide = (r, metodo, cuerpo, cookie, crudo) => new Promise((resv) => { const q = http.request({ host: '127.0.0.1', port: puerto, path: r, method: metodo || 'GET', timeout: 120000, headers: Object.assign({ 'Content-Type': 'application/json' }, cookie ? { Cookie: cookie } : {}) },
      (x) => { const partes = []; x.on('data', t => { partes.push(t); }); x.on('end', () => { const b = Buffer.concat(partes); let j = null; if (!crudo) { try { j = JSON.parse(b.toString('utf8')); } catch (er) {} } resv({ status: x.statusCode, j, cuerpo: crudo ? b : null, cookie: (x.headers['set-cookie'] || []).map(c => c.split(';')[0]).join('; ') }); }); });
      q.on('error', () => resv({ status: 0 })); q.on('timeout', () => { q.destroy(); resv({ status: 0 }); }); q.end(cuerpo ? JSON.stringify(cuerpo) : undefined); });
    let listo = false; for (let n = 0; n < 120 && !listo; n++) { await new Promise(r => setTimeout(r, 500)); listo = (await pide('/acceso')).status === 200; }
    let ck = (await pide('/api/acceso/admin', 'POST', { usuario: 'admin', clave: 'clave-de-prueba' })).cookie;
    const s = await pide('/api/__prueba/sesion-autodesk', 'POST', { token: 'tk-a', nombre: 'Erick', portal: true }, ck); if (s.cookie) ck = s.cookie;
    const hwm = () => { try { return Math.round(+/VmHWM:\s+(\d+)/.exec(fs.readFileSync('/proc/' + pr.pid + '/status', 'utf8'))[1] / 1024); } catch (er) { return -1; } };
    const rss = () => { try { return Math.round(+/VmRSS:\s+(\d+)/.exec(fs.readFileSync('/proc/' + pr.pid + '/status', 'utf8'))[1] / 1024); } catch (er) { return -1; } };
    return { listo, pide, ck, pr, puerto, hwm, rss, log: () => log, cierra: (senal) => new Promise((r) => { pr.once('exit', () => { try { fs.unlinkSync(envoltorio); } catch (er) {} r(); }); pr.kill(senal || 'SIGKILL'); }) };
  };
  const espera = async (A, hasta, ms) => { const t0 = Date.now(); let x = null; while (Date.now() - t0 < ms) { x = await A.pide('/api/portal/b.iren/forma-respaldo', 'GET', null, A.ck); if (x.j && hasta(x.j)) break; await new Promise(r => setTimeout(r, 500)); } return { j: x && x.j, ms: Date.now() - t0 }; };
  const escenario = async (nombre, base, env) => {
    repo.clear(); ghLog.length = 0;
    const dA = path.join(TMP, nombre + '-a'), dB = path.join(TMP, nombre + '-b');
    const A = await corre(nombre + 'a', base, dA, env);
    const r0 = A.rss();
    const g = await A.pide('/api/__prueba/fg-guarda', 'POST', { pid: 'b.iren' }, A.ck);
    const e = await espera(A, (j) => j.estado === 'ok' || (j.estado === 'error' && Date.now() > 0), 60000);
    await new Promise(r => setTimeout(r, env && env.GH_COMPRIME_DESDE ? 5000 : 500));   // (lo de antes: que alcance a reintentar)
    const res = { listo: A.listo, guardo: g.status === 200, respaldo: e.j, ms: e.ms, rssAntes: r0, pico: A.hwm(), enRepo: repo.has('datos/portal-forma/b.iren.json'), indice: repo.has('datos/portal-forma-indice.json'), puts: ghLog.filter(x => x.metodo === 'PUT' && /b\.iren/.test(x.ruta)).length };
    await A.cierra('SIGKILL');   // (como Render: el proceso muere; el disco se pierde)
    fs.rmSync(dA, { recursive: true, force: true });
    const B = await corre(nombre + 'b', base, dB, env);
    res.tras = await B.pide('/api/portal/b.iren/forma-guardada', 'GET', null, B.ck);
    if (res.tras.j && res.tras.j.estado === 'listo') {
      const d = await B.pide('/api/portal/b.iren/forma-datos', 'GET', null, B.ck, true);
      res.identico = d.status === 200 && d.cuerpo && d.cuerpo.equals(fs.readFileSync(IREN));
      const pf = await B.pide('/api/portal/__portafolio/forma-guardada', 'GET', null, B.ck);
      res.port = pf.j && pf.j.portafolio && pf.j.portafolio.proyectos;
    }
    return { res, B };
  };
  const { res: ant, B: antB } = await escenario('antes', __dirname, { GH_COMPRIME_DESDE: '1e15', GH_TOPE_ARCHIVO: '1e15', GH_ESPERA_MAX_MS: '1' });
  if (!(ant.listo && ant.guardo && ant.respaldo && /^(error|subiendo)$/.test(ant.respaldo.estado) && ant.respaldo.error)) console.log(JSON.stringify(Object.assign({}, ant, { tras: ant.tras && ant.tras.j })).slice(0, 900));
  ok(ant.listo && ant.guardo && ant.respaldo && /^(error|subiendo)$/.test(ant.respaldo.estado) && /100/.test(ant.respaldo.error || '') && !ant.enRepo && ant.indice && ant.puts >= 2 && ant.tras.j && ant.tras.j.estado === 'sin-datos',
     'ANTES (sin comprimir, como la v1.421): el analisis se guarda pero NO llega al respaldo (' + ant.puts + ' subidas rechazadas; pico de memoria del servidor ' + ant.pico + ' MB: "' + String(ant.respaldo && ant.respaldo.error || '').slice(0, 70) + '"); el servidor se reinicia con el disco vacio y el analisis FALTA (por eso se volvia a leer de Forma)');
  ok(ant.tras.j && ant.tras.j.perdido && ant.tras.j.perdido.archivos === 73000 && ant.tras.j.perdido.incidencias === 40000 && ant.tras.j.perdido.fecha === '2026-10-26T20:10:00.000Z',
     '   y ahora el portal lo DICE: el indice (chico, respaldado antes que el analisis) sabe que hubo uno del 26/10 20:10 con 73.000 archivos y 40.000 incidencias');
  const { res: aho, B: ahoB } = await escenario('ahora', __dirname, { APS_API_BASE: 'http://127.0.0.1:' + colgado.address().port });
  if (!(aho.listo && aho.guardo && aho.respaldo && aho.respaldo.estado === 'ok' && aho.enRepo && aho.puts === 1)) console.log(JSON.stringify(Object.assign({}, aho, { tras: aho.tras && aho.tras.j && aho.tras.j.estado })).slice(0, 900));
  ok(aho.listo && aho.guardo && aho.respaldo && aho.respaldo.estado === 'ok' && aho.enRepo && aho.puts === 1 && aho.pico < ant.pico,
     'AHORA: el analisis de IREN Sur (' + mb(TAM_IREN) + ' MB) queda "respaldado" en ' + (aho.ms / 1000).toFixed(1) + ' s, en una sola subida; pico de memoria del servidor ' + aho.pico + ' MB (con ' + aho.rssAntes + ' MB al empezar; incluye leer el analisis de prueba)');
  ok(aho.tras.j && aho.tras.j.estado === 'listo' && aho.tras.j.plantilla && aho.tras.j.respaldo && aho.tras.j.respaldo.estado === 'ok' && aho.identico,
     '   el servidor muere, arranca otro con el disco VACIO: el analisis esta entero (los ' + mb(TAM_IREN) + ' MB, byte a byte) y respaldado; no hay que volver a leer Forma');
  ok(Array.isArray(aho.port) && aho.port.length === 1 && aho.port[0].id === 'b.iren' && aho.port[0].hub === 'b.hub', '   y la pantalla inicial lo lista con su nube (sacada del indice, sin leer entero el analisis)');
  {
    const f1 = await ahoB.pide('/api/portal/b.iren/forma', 'POST', { hub: 'b.hub' }, ahoB.ck), f2 = await ahoB.pide('/api/portal/b.iren/forma', 'POST', { hub: 'b.hub' }, ahoB.ck);
    const e2 = await ahoB.pide('/api/portal/forma/' + encodeURIComponent((f2.j || {}).trabajo || 'x'), 'GET', null, ahoB.ck);
    ok(f1.j && f1.j.trabajo && f2.j && f2.j.trabajo === f1.j.trabajo && f2.j.enCurso === true && e2.j && e2.j.estado === 'andando',
       '"Actualizar analisis" de un proyecto que YA se esta leyendo (recargar la pagina, otra pestana): se sigue esa misma lectura, no se lanza otra a la vez (dos lecturas de IREN Sur duplicaban la memoria)');
  }
  if (process.env.BASE_ANTERIOR) {
    const { res: v421, B: v421B } = await escenario('v421', process.env.BASE_ANTERIOR, {});
    await v421B.cierra('SIGKILL');
    ok(v421.listo && v421.guardo && !v421.enRepo && v421.puts >= 2 && v421.tras.j && v421.tras.j.estado === 'sin-datos',
       '(comparacion) el servidor de la v1.421 en el mismo caso: ' + v421.puts + ' subidas rechazadas, pico de ' + v421.pico + ' MB, y tras el reinicio el analisis FALTA (' + (v421.tras.j && v421.tras.j.estado) + ')');
  }

  console.log('--- 4. En el navegador ---');
  fs.writeFileSync(path.join(TMP, 'conf.json'), JSON.stringify({ B: 'http://127.0.0.1:' + ahoB.puerto, A: 'http://127.0.0.1:' + antB.puerto, SAL: SALIDA }));
  fs.writeFileSync(path.join(TMP, 'v.py'), String.raw`from playwright.sync_api import sync_playwright
import json,sys
C=json.load(open(sys.argv[1])); B=C["B"]; A=C["A"]; SAL=C["SAL"]
R={"err":[],"posts":[]}
Q="""(()=>({f:[PO_FORMA.pid,PO_FORMA.estado], hint:((document.querySelector('#pFormaVivo .hint')||{}).textContent||'').slice(0,240), resp:(document.getElementById('pFormaResp')||{}).textContent||'', respClase:(document.getElementById('pFormaResp')||{}).className||'',
  svgs:document.querySelectorAll('#pRep svg').length, aviso:(document.getElementById('pAvisoConexion')||{}).textContent||'', tablero:((document.getElementById('pTablero')||{}).innerText||'').length, cab:((document.getElementById('pFormaVivo')||{}).innerText||'').slice(0,700)}))()"""
def entra(base):
  ctx=b.new_context(viewport={"width":1600,"height":1000})
  ctx.request.post(base+"/api/acceso/admin", data={"usuario":"admin","clave":"clave-de-prueba"})
  ctx.request.post(base+"/api/__prueba/sesion-autodesk", data={"token":"tk-a","nombre":"Erick","portal":True})
  pg=ctx.new_page(); pg.on("pageerror", lambda x: R["err"].append(str(x)[:300]))
  pg.on("request", lambda q: R["posts"].append(q.url) if q.method=="POST" and q.url.endswith("/forma") else None)
  pg.goto(base+"/portal.html"); pg.wait_for_function("typeof PO!=='undefined' && PO.rolLeido && PO.proyectos.some(p=>p.id==='b.iren')", timeout=90000)
  return ctx, pg
with sync_playwright() as p:
  b=p.chromium.launch()
  ctx,pg=entra(B)
  pg.evaluate("poEligeProyecto({id:'b.iren'})")
  pg.wait_for_function("PO_FORMA.pid==='b.iren' && PO_FORMA.estado==='listo' && !!document.getElementById('pFormaResp') && /Respaldado/.test(document.getElementById('pFormaResp').textContent)", timeout=240000); pg.wait_for_timeout(1500)
  R["proy"]=pg.evaluate(Q)
  try:
    el=pg.query_selector("#pFormaVivo"); bb=el.bounding_box()
    pg.screenshot(path=SAL+"/v1.422-analisis-respaldado.png", clip={"x":bb["x"],"y":bb["y"],"width":min(bb["width"],1200),"height":150})
  except Exception as e:
    R["cap"]=str(e)
  # un fallo pasajero (Render reiniciandose: 502) en el refresco: el tablero se queda y sale el aviso; al volver, el aviso se va
  pg.route("**/api/portal", lambda route: route.fulfill(status=502, content_type="text/html", body="<html><body>Bad Gateway</body></html>"))
  pg.evaluate("poCarga()"); pg.wait_for_function("!!document.getElementById('pAvisoConexion')", timeout=30000); pg.wait_for_timeout(500)
  R["caido"]=pg.evaluate(Q)
  try:
    pg.screenshot(path=SAL+"/v1.422-aviso-de-conexion.png", clip={"x":1000,"y":860,"width":600,"height":140})
  except Exception as e:
    R["cap2"]=str(e)
  pg.unroute("**/api/portal")
  pg.evaluate("poCarga()"); pg.wait_for_function("!document.getElementById('pAvisoConexion')", timeout=60000); pg.wait_for_timeout(800)
  R["vuelve"]=pg.evaluate(Q)
  # el portal responde pero el detalle del proyecto falla (502): no se guarda como "sin detalle" ni se vacian los graficos
  n0=pg.evaluate("[document.querySelectorAll('#pTabGraf .caja').length, document.querySelectorAll('#pRep svg').length]")
  pg.route("**/api/portal?detalle=**", lambda route: route.fulfill(status=502, content_type="text/html", body="<html>Bad Gateway</html>"))
  pg.evaluate("poCarga()"); pg.wait_for_function("!!(PO.detFallo && PO.detFallo['b.iren'])", timeout=30000); pg.wait_for_timeout(1500)
  R["det"]={"antes":n0, "despues":pg.evaluate("[document.querySelectorAll('#pTabGraf .caja').length, document.querySelectorAll('#pRep svg').length]"), "cacheado":pg.evaluate("!!PO_DET['b.iren']")}
  pg.unroute("**/api/portal?detalle=**")
  ctx.close()
  # el analisis que se perdio: el portal lo dice (y vuelve a leer de Forma)
  ctx,pg=entra(A)
  pg.evaluate("poEligeProyecto({id:'b.iren'})")
  pg.wait_for_function("PO_FORMA.pid==='b.iren' && /ya no esta/.test((document.getElementById('pFormaVivo')||{}).innerText||'')", timeout=90000); pg.wait_for_timeout(1500)
  R["perdido"]=pg.evaluate(Q)
  try:
    el=pg.query_selector("#pFormaVivo"); bb=el.bounding_box()
    pg.screenshot(path=SAL+"/v1.422-analisis-perdido.png", clip={"x":bb["x"],"y":bb["y"],"width":min(bb["width"],1200),"height":130})
  except Exception as e:
    R["cap3"]=str(e)
  b.close()
print(json.dumps(R))
`);
  const salida = await new Promise((resv) => { const pp = cp.spawn('python3', [path.join(TMP, 'v.py'), path.join(TMP, 'conf.json')]); let so = '', se = ''; pp.stdout.on('data', t => { so += t; }); pp.stderr.on('data', t => { se += t; }); pp.on('close', () => resv({ so, se })); });
  let N = null; try { N = JSON.parse(salida.so.trim().split('\n').pop()); } catch (e) { N = null; }
  const picoB = ahoB.hwm();
  await ahoB.cierra('SIGTERM'); await antB.cierra('SIGKILL');
  if (!N) { ok(false, 'el portal se abrio en el navegador'); console.log(salida.se.slice(-3000)); }
  else {
    ok(!N.err.length, 'sin errores de JavaScript' + (N.err.length ? ': ' + N.err.join(' | ') : ''));
    const posts = (base) => N.posts.filter(u => u.indexOf(base) === 0 && /b\.iren\/forma$/.test(u)).length;
    ok(N.proy.f[1] === 'listo' && /73,000 archivo\(s\)|73\.000 archivo\(s\)/.test(N.proy.hint) && /Respaldado en GitHub/.test(N.proy.resp) && /pResp-ok/.test(N.proy.respClase) && N.proy.svgs > 5 && posts('http://127.0.0.1:' + ahoB.puerto) === 0,
       'IREN Sur tras el reinicio: el tablero con sus 73.000 archivos, sin volver a leer Forma, y junto a su fecha "' + N.proy.resp + '" (' + N.proy.hint.slice(0, 90) + '...)');
    ok(N.caido.aviso && /No se pudo actualizar el portal: el servidor respondio HTTP 502/.test(N.caido.aviso) && N.caido.svgs === N.proy.svgs && N.caido.f[1] === 'listo' && N.caido.tablero > 1000,
       'un fallo pasajero del servidor (502, como cuando Render reinicia): el tablero NO se borra (' + N.caido.svgs + ' graficos siguen) y sale el aviso: "' + N.caido.aviso.slice(0, 110) + '..."');
    ok(!N.vuelve.aviso && N.vuelve.svgs === N.proy.svgs, '   al volver el servidor, el aviso se va y todo sigue igual');
    ok(N.det && N.det.antes.join() === N.det.despues.join() && !N.det.cacheado, '   y si lo que falla es el detalle del proyecto (502): no se guarda como "sin detalle" y los graficos se quedan (' + (N.det && N.det.despues.join(' / ')) + ')');
    ok(/ya no esta: el servidor se reinicio antes de que llegara al respaldo de GitHub/.test(N.perdido.cab) && /26\/10\/2026/.test(N.perdido.cab) && /73,000 archivos|73\.000 archivos/.test(N.perdido.cab) && posts('http://127.0.0.1:' + antB.puerto) === 1,
       'el analisis que se perdio (lo de antes): el portal lo dice y vuelve a leer de Forma una vez: "' + (N.perdido.cab.match(/El analisis guardado[^\n]*/) || [''])[0].slice(0, 160) + '"');
    ok(!N.cap && !N.cap2 && !N.cap3 && fs.existsSync(path.join(SALIDA, 'v1.422-analisis-respaldado.png')), 'capturas: v1.422-analisis-respaldado.png, v1.422-aviso-de-conexion.png, v1.422-analisis-perdido.png');
  }
  gh.close(); colgado.close(); try { colgado.closeAllConnections(); } catch (e) {}
  try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {}
  if (fallos) { console.log('\n== ' + fallos + ' FALLOS =='); process.exit(1); }
  console.log('\n== v1.422 EN ORDEN ==');
})().catch(e => { console.log('FALLO (excepcion): ' + (e && e.stack || e)); try { gh.close(); } catch (x) {} process.exit(1); });
