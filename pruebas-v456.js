/*
 * BATERIA v1.456 — EL GRAFICO 1 DEL «DASHBOARD DEO» COMO EL DE OBRAS: UNA TORTA CON LAS PARTES MENORES SEPARADAS (COMO UNA REBANADA DE PIZZA).
 *
 * Erick (9/11/2026): «Me gusta la forma de ese gráfico, como si fuera una rebanada de pizza, la podemos replicar tal cual en el dashboard DEO?»
 * Se prueba (proyecto, comunicaciones, personas y numeros inventados):
 *   1. lo puro: la torta empieza a las 12 y va en el sentido del reloj; la parte mayor queda en su sitio y las menores separadas; la etiqueta
 *      «Estado; n; %» dentro de cada parte (en blanco); la parte chica que no tiene donde poner su etiqueta lleva su numero en la leyenda; una
 *      sola parte es el circulo entero; lo elegido resalta; sombra y leyenda a la derecha;
 *   2. en un navegador, con el servidor real: el grafico 1 del tablero es la torta (el 6 sigue siendo la dona de Obras); un clic en una parte,
 *      en su etiqueta o en la leyenda filtra todo (otro clic lo suelta); en grande tambien filtra; el HTML exportado la lleva; sin errores.
 */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process'), http = require('http'), vm = require('vm');
let fallos = 0;
const ok = (c, m) => { if (c) console.log('  OK  ' + m); else { console.log('FALLO ' + m); fallos++; } };
const gp = fs.readFileSync('public/js/gestion-portafolio.js', 'utf8'), html = fs.readFileSync('public/portal.html', 'utf8');
const SALIDA = fs.existsSync('/mnt/user-data/outputs') ? '/mnt/user-data/outputs' : os.tmpdir();
global.poBarras = () => ''; global.poCab = (t, cj) => '<h2><span>' + t + '</span><button data-zoom="' + cj + '">⤢</button></h2>'; global.poDona = (m, t) => '<div class="caja">' + t + '</div>';
vm.runInThisContext(require('./reporte-forma').fuentesComunes(['PORTADA_CAT', 'PORTADA_GLIFO', 'portadaTitulo', 'portadaCategoria', 'portadaNombre']));
const M = require('./public/js/gestion-portafolio.js'), X = require('./public/vendor/xlsx.full.min.js');

console.log('--- 0. Donde esta ---');
ok(gp.includes('function gpDashPizza(g, F) {') && gp.includes("G.push({ n: 1, tipo: 'pizza', dim: 'es', tit: '1. ESTADO GENERAL DE COMUNICACIONES'") && gp.includes("G.push({ n: 6, tipo: 'dona', dim: 'pi'") &&
   gp.includes("g.tipo === 'pizza' ? gpDashPizza(g, F)"), 'el gráfico 1 del «Dashboard DEO» es la torta; el 6 («por nivel de prioridad») sigue siendo la dona, como en el de Obras');
ok(/js\/gestion-portafolio\.js\?v=548/.test(html), 'token de cache 548');

console.log('--- 1. Lo puro ---');
const torta = (m, sel) => M.gpDashPizza({ n: 1, dim: 'es', tit: '1. ESTADO GENERAL DE COMUNICACIONES', filas: Object.entries(m).map(([k, t]) => ({ k, t })) }, { es: sel || null });
const partes = (h) => [...h.matchAll(/<path class="s" d="([^"]+)" fill="([^"]+)"([^>]*?)data-k="([^"]+)"/g)].map(x => ({ d: x[1], fill: x[2], op: /opacity="0.25"/.test(x[3]), k: x[4] }));
const etiq = (h) => [...h.matchAll(/<text [^>]*?(fill="#fff"|class="gt")[^>]*data-k="([^"]+)"[^>]*><tspan[^>]*>([^<]*)<\/tspan><tspan[^>]*>([^<]*)<\/tspan>/g)].map(x => ({ k: x[2], dentro: x[1] === 'fill="#fff"', t: x[3] + ' ' + x[4] }));
const ley = (h) => [...h.matchAll(/<rect x="216"[^>]*\/><text x="230"[^>]*>(.*?)<\/text>/g)].map(x => x[1].replace(/<[^>]+>/g, ' ').trim());
{
  const h = torta({ Vencido: 10, Pendiente: 48 }), P = partes(h), E = etiq(h);
  const ini = (d) => d.split(' ').slice(1, 3).map(Number), ve = P.find(p => p.k === 'Vencido'), pe = P.find(p => p.k === 'Pendiente');
  ok(/<svg class="gpPizza" viewBox="0 0 330 196" style="max-width:330px">/.test(h) && /<filter id="gpPzSom1"[^>]*><feDropShadow /.test(h) && /<g filter="url\(#gpPzSom1\)">/.test(h) && P.length === 2 &&
     ve.fill === '#c00000' && pe.fill === '#ed7d31' && P[0].k === 'Vencido',
     'una torta (no una dona) con su sombra, en el orden de los estados (Vencido primero) y con sus colores (rojo y naranja, como en Obras)');
  const [vx, vy] = ini(ve.d), [px, py] = ini(pe.d), ve1 = ve.d.split(' L ')[1].split(' ').slice(0, 2).map(Number);
  ok(px === 122 && py === 98 && vx > 122 && vy < 98 && Math.round(Math.hypot(vx - 122, vy - 98)) === 8 && Math.abs(ve1[0] - vx) < 0.01 && ve1[1] < vy,
     'la parte mayor (Pendiente) queda en su sitio y la menor (Vencido) va separada, como una rebanada de pizza; empieza a las 12 y va en el sentido del reloj');
  ok(E.length === 2 && E.every(e => e.dentro) && E.find(e => e.k === 'Vencido').t === 'Vencido; 10; 17%' && E.find(e => e.k === 'Pendiente').t === 'Pendiente; 48; 83%' && ley(h).join() === 'Vencido,Pendiente',
     'en cada parte, «Estado; n; %» en blanco (Vencido; 10; 17% · Pendiente; 48; 83%); la leyenda a la derecha');
  ok(/data-graf="gpd-es" data-k="Vencido" style="cursor:pointer"><title>Vencido: 10 \(17%\)<\/title><\/path>/.test(h) && (h.match(/data-graf="gpd-es"/g) || []).length === 6 && /data-caja="gpd-c1"/.test(h) && /data-zoom="gpd-c1"/.test(h),
     '   cada parte, su etiqueta y su leyenda filtran con un clic (data-graf), con su detalle al pasar el ratón; se agranda (⤢)');
}
{
  const h = torta({ Vencido: 10, Pendiente: 48 }, ['Vencido']), P = partes(h);
  ok(!P.find(p => p.k === 'Vencido').op && P.find(p => p.k === 'Pendiente').op && /<g data-graf="gpd-es" data-k="Pendiente" style="cursor:pointer" opacity="0.35">/.test(h), 'lo elegido resalta (Vencido); lo demás, apagado');
  const h1 = torta({ Vencido: 362 }), P1 = partes(h1);
  ok(P1.length === 1 && /^M 190\.00 98\.00 A 68 68 0 1 1 54\.00 98\.00 A 68 68 0 1 1 190\.00 98\.00 Z$/.test(P1[0].d) && etiq(h1)[0].t === 'Vencido; 362; 100%', 'una sola parte: el círculo entero, con «Vencido; 362; 100%»');
  const h5 = torta({ Vencido: 40, Pendiente: 300, Respondido: 12, Cerrado: 5, '(sin estado)': 3 }), E5 = etiq(h5);
  ok(partes(h5).length === 5 && E5.map(e => e.k).join() === 'Vencido,Pendiente' && ley(h5).join('|') === 'Vencido|Pendiente|Respondido 12; 3%|Cerrado 5; 1%|(sin estado) 3; 1%',
     'las partes muy chicas que no tienen dónde poner su etiqueta (sin pisarse) llevan su número en la leyenda, debajo de su nombre');
  ok(/<div class="vacio">Sin datos<\/div>/.test(torta({})), 'sin datos: «Sin datos»');
}

(async () => {
  console.log('--- 2. En un navegador ---');
  const datos = fs.mkdtempSync(path.join(os.tmpdir(), 'v456-')), puerto = 47500 + Math.floor(Math.random() * 300);
  fs.mkdirSync(path.join(datos, 'portal-forma'), { recursive: true }); fs.mkdirSync(path.join(datos, 'gestion'), { recursive: true });
  const PRO = [{ id: 'b.p1', nombre: '100088-HOSPITAL MODELO' }], HOY = new Date().toISOString().slice(0, 10);
  fs.writeFileSync(path.join(datos, 'portal-proyectos.json'), JSON.stringify({ proyectos: PRO.map(p => ({ id: p.id, nombre: p.nombre, hub: 'b.h', nube: 'ANIN' })) }));
  for (const p of PRO) fs.writeFileSync(path.join(datos, 'portal-forma', p.id + '.json'), JSON.stringify({ DF: { filas: [{ nombre: 'D.pdf', ruta: 'A', nivel1: 'A', nivel2: '', nivel3: '', desc: '', estado: 'Aprobado', flujo: '', flujoId: '', fPrim: HOY + 'T10:00:00Z', fUlt: HOY + 'T10:00:00Z', quien: 'Ana', quienUlt: 'Ana', version: 1, peso: 1, k: 'K', p: 0 }], proys: [{ id: p.id, nombre: p.nombre }], revs: [], conEstado: true }, incid: [], flujos: [], hoy: HOY, fecha: HOY + 'T08:00:00Z', quien: 'Erick', hub: 'b.h', archivos: 1, incidencias: 0, completitud: { completo: true } }));
  fs.writeFileSync(path.join(datos, 'gestion', 'gestion-portafolio.json'), JSON.stringify({}));
  // el reporte del document control de mentira: 6 comunicaciones del contratista, 2 vencidas y 4 pendientes
  const ANIN = 'AUTORIDAD NACIONAL DE INFRAESTRUCTURA', ECCn = '40.100 Contratista Principal Salud Hospital Modelo';
  const fila = (ref, est) => ['', ECCn, '(ECC) Comunicación del Contratista', ref, 'DEO - HOSPITAL MODELO - Consulta ' + ref.slice(-3), '07-nov-2026', '08-nov-2026', 'Ana Ríos', ANIN, 'Luis Mora', ANIN, est];
  const wb = X.utils.book_new(); X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet([M.GP_DC_COLS.slice()].concat(['V', 'P', 'P', 'P', 'P', 'V'].map((e, i) => fila('HM-EC-CCom-00030' + (i + 1), e === 'V' ? 'Vencido' : 'Pendiente')))), 'DATA');
  const DIR = path.join(datos, 'arch'), NOMBRE = 'REPORTE_COM_HOSPITAL_MODELO-12112026.xlsx'; fs.mkdirSync(DIR); fs.writeFileSync(path.join(DIR, NOMBRE), X.write(wb, { type: 'buffer', bookType: 'xlsx' }));
  const BASE = 'http://127.0.0.1:' + puerto;
  const env = Object.assign({}, process.env, { PORT: String(puerto), DATOS_DIR: datos, HORA_CIERRE: '24', HORA_APERTURA: '0', ADMIN_USER: 'admin', ADMIN_PASS: 'clave-de-prueba', APS_API_BASE: 'http://127.0.0.1:1', PRUEBA_SESION: '1',
    SESSION_SECRET: 'secreto-de-sesion-de-prueba-v456' });
  delete env.GH_TOKEN; delete env.GH_REPO; delete env.VISOR_ACCESO;
  const srv = fs.readFileSync('server.js', 'utf8'), envoltorio = path.join(process.cwd(), '_srv-prueba-v456.js');
  fs.writeFileSync(envoltorio, srv.replace("const API_BASE = 'https://developer.api.autodesk.com';", "const API_BASE = process.env.APS_API_BASE || 'https://developer.api.autodesk.com';"));
  const pr = cp.spawn(process.execPath, [envoltorio], { env, cwd: process.cwd() }); let log = ''; pr.stdout.on('data', t => { log += t; }); pr.stderr.on('data', t => { log += t; });
  const pide = (r) => new Promise((resv) => { const q = http.request({ host: '127.0.0.1', port: puerto, path: r, timeout: 4000 }, (x) => { x.resume(); x.on('end', () => resv(x.statusCode)); }); q.on('error', () => resv(0)); q.on('timeout', () => { q.destroy(); resv(0); }); q.end(); });
  let listo = false; for (let i = 0; i < 80 && !listo; i++) { await new Promise(r => setTimeout(r, 500)); listo = (await pide('/acceso')) === 200; }
  ok(listo, 'el servidor arranca');
  fs.writeFileSync(path.join(datos, 'conf.json'), JSON.stringify({ B: BASE, SAL: SALIDA, DIR, NOMBRE }));
  fs.writeFileSync(path.join(datos, 'v.py'), String.raw`from playwright.sync_api import sync_playwright
import json,sys,os
C=json.load(open(sys.argv[1])); B=C["B"]; SAL=C["SAL"]; DIR=C["DIR"]
R={"err":[]}
def esp(pg, js, t=20000): pg.wait_for_function(js, timeout=t)
def ev(pg, js): pg.evaluate(js); pg.wait_for_timeout(450)
EST=r"""(()=>{const c=document.querySelector('#gpCuerpo'); const t=c.querySelector("[data-caja='gpd-c1']"); return {n:+c.querySelector('.gpDashKpi b').innerText, kt:c.querySelector('.gpDashKpi .t').innerText,
  pizza:!!t.querySelector('svg.gpPizza'), sombra:!!t.querySelector('svg.gpPizza filter feDropShadow'), partes:[...t.querySelectorAll('path.s')].map(p=>p.getAttribute('data-k')+(p.getAttribute('opacity')?'~':'')),
  etiq:[...t.querySelectorAll('text[fill="#fff"]')].map(x=>x.textContent.replace(/(\d+%).*$/,'$1')), dona6:!!document.querySelector("#gpCuerpo [data-caja='gpd-c6'] svg.dona"),
  w:Math.round(t.querySelector('svg').getBoundingClientRect().width), es:JSON.stringify((GP.dash.f||{}).es||[])}})()"""
CLIC=lambda sel: "document.querySelector(\"%s\").dispatchEvent(new MouseEvent('click',{bubbles:true}))" % sel
with sync_playwright() as p:
  b=p.chromium.launch()
  ctx=b.new_context(viewport={"width":1600,"height":1000}, accept_downloads=True, device_scale_factor=2)
  ctx.request.post(B+"/api/acceso/admin", data={"usuario":"admin","clave":"clave-de-prueba"})
  ctx.request.post(B+"/api/__prueba/sesion-autodesk", data={"token":"tk-a","nombre":"Erick","portal":True})
  pg=ctx.new_page(); pg.on("pageerror", lambda x: R["err"].append("admin: "+str(x)[:300]))
  pg.goto(B+"/portal.html")
  esp(pg, "typeof gpAbre==='function' && PO.rolLeido===true && PO.portCarga && PO.portCarga.hechos===1", 60000)
  pg.click("#pGestion"); pg.wait_for_selector("#gpPests [data-gpt='registro']", timeout=30000); pg.click("#gpPests [data-gpt='registro']"); pg.wait_for_timeout(500)
  with pg.expect_file_chooser() as fc:
    pg.click("[data-gpa='regImporta']")
  fc.value.set_files(os.path.join(DIR, C["NOMBRE"])); pg.wait_for_selector(".gpModal #gpImpCnt", timeout=15000); pg.wait_for_timeout(300)
  pg.click(".gpModal .gpMp .gpPrim"); esp(pg, "!document.querySelector('.gpModal')", 30000); pg.wait_for_timeout(600)
  pg.evaluate("GP.pest='dash'; gpPinta()"); pg.wait_for_selector("#gpCuerpo .gpDash", timeout=20000); pg.wait_for_timeout(500)
  R["d0"]=pg.evaluate(EST)
  try:
    pg.locator("#gpCuerpo [data-caja='gpd-c1']").screenshot(path=SAL+"/v1.456-torta-estado-general.png")
  except Exception as e:
    R["cap"]=str(e)
  # un clic en la parte «Pendiente» la suma; un clic en su etiqueta la suelta; un clic en la leyenda «Vencido» la suelta (todo el registro)
  ev(pg, CLIC("#gpCuerpo [data-caja='gpd-c1'] path[data-k='Pendiente']")); R["d1"]=pg.evaluate(EST)
  ev(pg, CLIC("#gpCuerpo [data-caja='gpd-c1'] text[data-k='Pendiente']")); R["d2"]=pg.evaluate(EST)
  ev(pg, CLIC("#gpCuerpo [data-caja='gpd-c1'] g[data-k='Vencido']")); R["d3"]=pg.evaluate(EST)
  ev(pg, CLIC("#gpCuerpo [data-gpa='dashQuita']")); R["d4"]=pg.evaluate(EST)
  # en grande, tambien filtra
  pg.click("#gpCuerpo [data-zoom='gpd-c1']"); pg.wait_for_selector("#gpZoom svg.gpPizza", timeout=8000); pg.wait_for_timeout(300)
  R["z0"]={"w":pg.evaluate("Math.round(document.querySelector('#gpZoom svg.gpPizza').getBoundingClientRect().width)"), "t":pg.evaluate("document.querySelector('#gpZoom .gpCab b').innerText")}
  ev(pg, CLIC("#gpZoom path[data-k='Pendiente']")); R["z1"]={"n":pg.evaluate("+document.querySelector('#gpCuerpo .gpDashKpi b').innerText"), "apag":pg.evaluate("[...document.querySelectorAll('#gpZoom path.s')].filter(p=>p.getAttribute('opacity')).length")}
  pg.evaluate("document.querySelectorAll('#gpZoom').forEach(m=>m.remove()); GP.zoom=null"); ev(pg, CLIC("#gpCuerpo [data-gpa='dashQuita']"))
  # el HTML exportado la lleva
  with pg.expect_download() as d:
    pg.click("#gpCuerpo [data-gpa='dashHtml']")
  ruta=os.path.join(DIR, "dash.html"); d.value.save_as(ruta); t=open(ruta, encoding="utf-8").read()
  R["html"]={"pizza":'class="gpPizza"' in t, "sombra":"feDropShadow" in t, "etiq":"Vencido;" in t}
  b.close()
print(json.dumps(R))
`);
  const salida = await new Promise((resv) => { const pp = cp.spawn('python3', [path.join(datos, 'v.py'), path.join(datos, 'conf.json')]); let so = '', se = ''; pp.stdout.on('data', t => { so += t; }); pp.stderr.on('data', t => { se += t; }); pp.on('close', () => resv({ so, se })); });
  let B = null; try { B = JSON.parse(salida.so.trim().split('\n').pop()); } catch (e) { B = null; }
  pr.kill(); try { fs.unlinkSync(envoltorio); } catch (e) {}
  if (B && process.env.V456_DEPURA) fs.writeFileSync(process.env.V456_DEPURA, JSON.stringify(B, null, 1));
  if (!B) { ok(false, 'el portal se abrio en el navegador'); console.log(salida.se.slice(-3000), log.slice(-1500)); }
  else {
    ok(!B.err.length, 'sin errores de JavaScript' + (B.err.length ? ': ' + B.err.join(' | ') : ''));
    const d0 = B.d0;
    ok(d0.pizza && d0.sombra && d0.partes.join() === 'Vencido,Pendiente~' && d0.etiq.join('|') === 'Vencido;2; 33%|Pendiente;4; 67%' && d0.n === 2 && d0.dona6 && d0.w >= 250 && d0.w <= 330,
       'en el «Dashboard DEO», el gráfico 1 es la torta con su sombra: «Vencido; 2; 33%» separada y «Pendiente; 4; 67%» (apagada: el tablero empieza en las vencidas); el 6 sigue siendo la dona (' + d0.w + ' px)');
    ok(B.d1.es === '["Vencido","Pendiente"]' && B.d1.n === 6 && B.d1.partes.join() === 'Vencido,Pendiente' && B.d2.es === '["Vencido"]' && B.d2.n === 2 && B.d3.es === '[]' && B.d3.n === 6 && B.d4.n === 2,
       'un clic en una parte filtra todo (Pendiente: 6), en su etiqueta la suelta (2), en la leyenda también (Vencido: todo, 6); «Quitar filtros» vuelve a las vencidas (2)');
    ok(B.z0.w > 500 && /ESTADO GENERAL/i.test(B.z0.t) && B.z1.n === 6 && B.z1.apag === 0, '   en grande (⤢) se ve a todo lo ancho (' + B.z0.w + ' px) y un clic también filtra');
    ok(B.html.pizza && B.html.sombra && B.html.etiq, 'el HTML exportado del tablero lleva la torta, con su sombra y sus etiquetas');
    ok(!B.cap && fs.existsSync(path.join(SALIDA, 'v1.456-torta-estado-general.png')), 'captura: v1.456-torta-estado-general.png');
  }
  fs.rmSync(datos, { recursive: true, force: true });
  if (fallos) { console.log('\n== ' + fallos + ' FALLOS =='); process.exit(1); }
  console.log('\n== v1.456 EN ORDEN ==');
})().catch(e => { console.log('FALLO (excepcion): ' + (e && e.stack || e)); process.exit(1); });
