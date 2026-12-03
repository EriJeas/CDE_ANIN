/*
 * BATERIA v1.457 — «EN LOS DOS CONTRATOS»: CUALES SON LAS COMUNICACIONES QUE EL DOCUMENT CONTROL PONE EN LAS DOS HOJAS (DEL CONTRATISTA Y DE LA
 * SUPERVISION), Y POR QUE LAS TABLAS SUMAN MAS QUE LAS COMUNICACIONES DISTINTAS.
 *
 * Erick (9/11/2026): «si agrégalo, para saber cuales son las supuestas repetidas». Se prueba (proyectos, comunicaciones, personas y numeros
 * inventados):
 *   1. lo puro: la tabla «En los dos contratos» (por tipo y estatus), la cuenta «Contratista X + supervisión Y − en los dos Z = N
 *      comunicaciones distintas» y el boton «Ver cuáles (Z)»; lo elegido resalta;
 *   2. en un navegador, con el servidor real: la tabla junto al resumen; «Ver cuáles» deja en la tabla de abajo solo esas (y el Excel), otro
 *      clic lo suelta; una celda filtra a ese tipo y estatus; en grande tambien filtra; sin errores.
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

// el reporte del document control de mentira: la hoja del contratista, la de la supervision, el resumen y una hoja oculta
const CAB = M.GP_DC_COLS.slice(), ECCn = '40.100 Contratista Principal Salud Hospital Modelo', PSCn = '50.300 Consultor de Servicios Profesionales Supervisión Salud Hospital Modelo';
const ANIN = 'AUTORIDAD NACIONAL DE INFRAESTRUCTURA', CDS = 'CONSTRUCTORA DEL SUR S.A.', SUP = 'SUPERVISORA DEL NORTE S.A.', CAS = 'CONSULTORA ANDINA S.A.C.';
const PSC2n = '60.500 Consultor de Servicios Profesionales Diseño Centro de Salud Norte';
const fila = (psc, ecc, tipo, ref, para, est) => [psc ? PSCn : '', ecc ? ECCn : '', tipo, ref, 'DEO - HOSPITAL MODELO - Consulta ' + ref.slice(-3), '07-nov-2026', '08-nov-2026', 'Ana Ríos', ANIN, 'Luis Mora', para, est];
const R1 = fila(false, true, '(ECC) Comunicación del Contratista', 'HM-EC-CCom-000101', ANIN, 'Pendiente'), R2 = fila(true, true, 'Retroalimentación', 'ANIN-FB-000102', ANIN, 'Vencido');
const R3 = fila(true, true, 'Retroalimentación', 'ANIN-FB-000103', CDS, 'Pendiente'), R4 = fila(false, true, '(ECC) Solicitud de Extensión al Plazo de Respuesta', 'HM-EC-EXT-000104', ANIN, 'Vencido');
const S1 = fila(true, false, '(PSC) Comunicación del Agente del Empleador', 'ANIN-PS-SMC-000105', SUP, 'Vencido'), S2 = fila(true, false, '(PSC) Comunicación del Agente del Empleador', 'ANIN-PS-SMC-000106', ANIN, 'Pendiente');
const libro = () => {
  const wb = X.utils.book_new();
  X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet([CAB, R1, R2, R3, R4]), 'DATA CONT');
  X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet([CAB, R2, R3, S1, S2]), 'Super');
  X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet([[], ['', 'POR ORGANIZACIÓN', 'Etiquetas de columna'], ['', 'Etiquetas de fila', 'Pendiente', 'Vencido', 'Total general']]), 'RESUMEN');
  X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet([CAB, fila(false, true, '(ECC) Comunicación del Contratista', 'HM-EC-CCom-000999', ANIN, 'Pendiente')]), 'No va');
  wb.Workbook = { Sheets: [{ Hidden: 0 }, { Hidden: 0 }, { Hidden: 0 }, { Hidden: 1 }] };
  return X.write(wb, { type: 'buffer', bookType: 'xlsx' });
};
const NOMBRE = 'REPORTE_COM_HOSPITAL_MODELO-12112026.xlsx';

console.log('--- 0. Donde esta ---');
ok(gp.includes('function gpDcAmbosHtml(V, S) {') && gp.includes('P.ambos = (z) => !S.ambos || (z.lado.c && z.lado.s);') && gp.includes("else if (id === 'gp-pva') {") && gp.includes("(mixto ? gpDcAmbosHtml(V, S) : '')") &&
   gp.includes("S.ambos ? 'en los dos contratos' : ''") && gp.includes('regQuita: () => { Object.assign(GP.reg, { estado: null, tipo: null, cto: null, lado: null, ambos: null,'),
   'la tabla «En los dos contratos» en el resumen del registro (a la derecha de «Supervisión»), su filtro, su clic y «Quitar filtros»');
ok(/js\/gestion-portafolio\.js\?v=547/.test(html), 'token de cache 547');

console.log('--- 1. Lo puro ---');
{
  // 6 comunicaciones: 2 solo del contratista, 2 solo de la supervision y 2 en los dos (la retroalimentacion)
  const z = (tipo, est, c, s) => ({ dc: ['', '', tipo, '', '', '', '', '', '', '', '', est], lado: { c, s } });
  const Z = [z('(ECC) Comunicación del Contratista', 'Pendiente', true, false), z('(ECC) Solicitud de Extensión al Plazo de Respuesta', 'Vencido', true, false), z('Retroalimentación', 'Vencido', true, true),
    z('Retroalimentación', 'Pendiente', true, true), z('(PSC) Comunicación del Agente del Empleador', 'Vencido', false, true), z('(PSC) Comunicación del Agente del Empleador', 'Pendiente', false, true)];
  const V = { salvo: () => Z }, h = M.gpDcAmbosHtml(V, {});
  ok(/^<div class="caja" data-caja="gp-pva"><h2><span>En los dos contratos<\/span><button data-zoom="gp-pva">/.test(h) && /data-k="Retroalimentación">Retroalimentación<\/td>/.test(h) &&
     /data-k="Retroalimentación" data-i="Pendiente">1<\/td>/.test(h) && /data-k="Retroalimentación" data-i="Vencido">1<\/td>/.test(h) && /<th>Total general<\/th><th class="gpN">1<\/th><th class="gpN">1<\/th><th class="gpN">2<\/th>/.test(h) &&
     !/Comunicación del Contratista|Agente del Empleador/.test(h),
     'la tabla «En los dos contratos»: por tipo (Retroalimentación) y estatus (Pendiente 1, Vencido 1; total 2), como las del document control; sin las de un solo contrato');
  ok(/Contratista <b>4<\/b> \+ supervisión <b>4<\/b> − en los dos <b>2<\/b> = <b>6<\/b> comunicaciones distintas\./.test(h) && /<button type="button" class="" data-graf="gp-pva" data-k="" title="Clic: la tabla de abajo muestra solo estas">Ver cuáles \(2\)<\/button>/.test(h) && /<\/div><\/div>$/.test(h),
     'debajo, la cuenta que explica las tablas: «Contratista 4 + supervisión 4 − en los dos 2 = 6 comunicaciones distintas», y el botón «Ver cuáles (2)»');
  const h1 = M.gpDcAmbosHtml(V, { ambos: true }), h2 = M.gpDcAmbosHtml(V, { ambos: true, tipoA: 'Retroalimentación', estatus: 'Vencido' });
  ok(/class="on" data-graf="gp-pva" data-k="" title="Clic: soltar">Ver todas<\/button>/.test(h1) && /<td class="gpC gpN on" data-graf="gp-pva" data-k="Retroalimentación" data-i="Vencido">1<\/td>/.test(h2) && !/Ver todas/.test(h2),
     'lo elegido resalta: «Ver todas» (para soltar) o la celda elegida');
  ok(!/Ver cuáles/.test(M.gpDcAmbosHtml({ salvo: () => Z.filter(x => !(x.lado.c && x.lado.s)) }, {})), '   sin ninguna en los dos contratos, sin botón');
}

(async () => {
  console.log('--- 2. En un navegador ---');
  const datos = fs.mkdtempSync(path.join(os.tmpdir(), 'v457-')), puerto = 47800 + Math.floor(Math.random() * 300);
  fs.mkdirSync(path.join(datos, 'portal-forma'), { recursive: true }); fs.mkdirSync(path.join(datos, 'gestion'), { recursive: true });
  const PRO = [{ id: 'b.p1', nombre: '100088-HOSPITAL MODELO' }, { id: 'b.p2', nombre: '600099-CENTRO DE SALUD NORTE' }];   // (el segundo: solo con PSC, el consultor que diseña)
  fs.writeFileSync(path.join(datos, 'portal-proyectos.json'), JSON.stringify({ proyectos: PRO.map(p => ({ id: p.id, nombre: p.nombre, hub: 'b.h', nube: 'ANIN' })) }));
  const HOY = new Date().toISOString().slice(0, 10);
  for (const p of PRO) fs.writeFileSync(path.join(datos, 'portal-forma', p.id + '.json'), JSON.stringify({ DF: { filas: [{ nombre: 'D.pdf', ruta: 'A', nivel1: 'A', nivel2: '', nivel3: '', desc: '', estado: 'Aprobado', flujo: '', flujoId: '', fPrim: HOY + 'T10:00:00Z', fUlt: HOY + 'T10:00:00Z', quien: 'Ana', quienUlt: 'Ana', version: 1, peso: 1, k: 'K', p: 0 }], proys: [{ id: p.id, nombre: p.nombre }], revs: [], conEstado: true }, incid: [], flujos: [], hoy: HOY, fecha: HOY + 'T08:00:00Z', quien: 'Erick', hub: 'b.h', archivos: 1, incidencias: 0, completitud: { completo: true } }));
  // lo que ya estaba: dos comunicaciones importadas antes, solo con el contrato del contratista (la retroalimentacion sin la supervision)
  const viejo = (ref, tipo, est) => ({ pid: 'b.p1', tipo: tipo === 'Retroalimentación' ? 'otro' : 'com', ref, asunto: 'DEO - HOSPITAL MODELO - Consulta ' + ref.slice(-3), de: 'ANIN', contrato: 'ECC', responde: 'ANIN', fecha: '2026-11-07', vence: '2026-11-08',
    estadoAconex: est, origen: 'excel', aconexTipo: tipo, ctoNombre: ECCn, deNombre: 'Ana Ríos', deOrg: ANIN, para: 'Luis Mora', paraOrg: ANIN, por: 'Erick', cuando: 100 });
  // y un proyecto que solo tiene PSC (el consultor que diseña): su PSC es el contrato principal, no la supervision
  const dise = (ref, para, est, vence) => ({ pid: 'b.p2', tipo: 'com', ref, asunto: 'DEO - CENTRO DE SALUD NORTE - Consulta ' + ref.slice(-3), de: 'ANIN', contrato: 'PSC', responde: 'ANIN', fecha: '2026-11-07', vence,
    estadoAconex: est, origen: 'excel', aconexTipo: '(PSC) Comunicación del Consultor', ctoNombre: PSC2n, deNombre: 'Rosa Vega', deOrg: CAS, para: 'Luis Mora', paraOrg: para, por: 'Erick', cuando: 100 });
  fs.writeFileSync(path.join(datos, 'gestion', 'gestion-portafolio.json'), JSON.stringify({ 'r:v1': viejo('HM-EC-CCom-000101', '(ECC) Comunicación del Contratista', 'Pendiente'), 'r:v2': viejo('ANIN-FB-000102', 'Retroalimentación', 'Vencido'),
    'r:q1': dise('CSN-PS-CCom-000201', ANIN, 'Pendiente', new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10)), 'r:q2': dise('CSN-PS-CCom-000202', CAS, 'Vencido', '2026-11-08') }));   // (sin reporte: su estatus, a la fecha)
  const DIR = path.join(datos, 'arch'); fs.mkdirSync(DIR); fs.writeFileSync(path.join(DIR, NOMBRE), libro());
  const BASE = 'http://127.0.0.1:' + puerto;
  const env = Object.assign({}, process.env, { PORT: String(puerto), DATOS_DIR: datos, HORA_CIERRE: '24', HORA_APERTURA: '0', ADMIN_USER: 'admin', ADMIN_PASS: 'clave-de-prueba', APS_API_BASE: 'http://127.0.0.1:1', PRUEBA_SESION: '1',
    SESSION_SECRET: 'secreto-de-sesion-de-prueba-v457' });
  delete env.GH_TOKEN; delete env.GH_REPO; delete env.VISOR_ACCESO;
  const srv = fs.readFileSync('server.js', 'utf8'), envoltorio = path.join(process.cwd(), '_srv-prueba-v457.js');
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
def ev(pg, js): pg.evaluate(js); pg.wait_for_timeout(500)
CAJA=r"""(()=>{const c=document.querySelector("#gpCuerpo [data-caja='gp-pva']"); if(!c) return null; const rows=[...c.querySelectorAll('tr')]; const tot=rows.pop();
  return {t:c.querySelector('h2 span').textContent, filas:rows.slice(1).map(r=>[...r.children].map(x=>x.innerText).join('|')), tot:[...tot.children].map(x=>x.innerText).join('/'),
    cuenta:(c.querySelector('.gpPvaCuenta')||{}).innerText||'', boton:(c.querySelector('.gpPvaCuenta button')||{}).innerText||'', on:!!c.querySelector('.gpPvaCuenta button.on'),
    cajas:[...document.querySelectorAll('#gpCuerpo .gpPvs .caja h2 span')].map(x=>x.textContent)}})()"""
TABLA="[...[...document.querySelectorAll('#gpCuerpo table.gpT')].pop().querySelectorAll('tr')].slice(1).map(r=>r.children[3].innerText.trim()).sort().join()"
EST="({ambos:GP.reg.ambos||null, tipoA:GP.reg.tipoA||null, estatus:GP.reg.estatus||null})"
CLIC=lambda sel: "document.querySelector(\"%s\").dispatchEvent(new MouseEvent('click',{bubbles:true}))" % sel
with sync_playwright() as p:
  b=p.chromium.launch()
  ctx=b.new_context(viewport={"width":1600,"height":1000}, accept_downloads=True, device_scale_factor=2)
  ctx.request.post(B+"/api/acceso/admin", data={"usuario":"admin","clave":"clave-de-prueba"})
  ctx.request.post(B+"/api/__prueba/sesion-autodesk", data={"token":"tk-a","nombre":"Erick","portal":True})
  pg=ctx.new_page(); pg.on("pageerror", lambda x: R["err"].append("admin: "+str(x)[:300]))
  pg.goto(B+"/portal.html")
  esp(pg, "typeof gpAbre==='function' && PO.rolLeido===true && PO.portCarga && PO.portCarga.hechos===2", 60000)
  pg.click("#pGestion"); pg.wait_for_selector("#gpPests [data-gpt='registro']", timeout=30000); pg.click("#gpPests [data-gpt='registro']"); pg.wait_for_timeout(500)
  with pg.expect_file_chooser() as fc:
    pg.click("[data-gpa='regImporta']")
  fc.value.set_files(os.path.join(DIR, C["NOMBRE"])); pg.wait_for_selector(".gpModal #gpImpCnt", timeout=15000); pg.wait_for_timeout(300)
  pg.click(".gpModal .gpMp .gpPrim"); esp(pg, "!document.querySelector('.gpModal')", 30000); pg.wait_for_timeout(700)
  pg.evaluate("GP.reg.verRep='ultimo'; GP.reg.pid=''; gpPinta()"); pg.wait_for_timeout(500)
  R["c0"]=pg.evaluate(CAJA); R["t0"]=pg.evaluate(TABLA)
  try:
    pg.locator("#gpCuerpo .gpPvs").screenshot(path=SAL+"/v1.457-en-los-dos-contratos.png")
  except Exception as e:
    R["cap"]=str(e)
  # «Ver cuáles»: la tabla de abajo, solo las que van en los dos; el Excel tambien; otro clic lo suelta
  ev(pg, CLIC("#gpCuerpo [data-caja='gp-pva'] .gpPvaCuenta button")); R["c1"]=pg.evaluate(CAJA); R["t1"]=pg.evaluate(TABLA); R["e1"]=pg.evaluate(EST)
  R["chip"]=pg.evaluate("document.querySelector('#gpCuerpo').innerText.indexOf('en los dos contratos')>=0")
  with pg.expect_download() as d:
    pg.click("#gpCuerpo [data-gpa='regExcel']")
  ruta=os.path.join(DIR, "reg.xlsx"); d.value.save_as(ruta); R["xls"]=ruta
  ev(pg, CLIC("#gpCuerpo [data-caja='gp-pva'] .gpPvaCuenta button")); R["t2"]=pg.evaluate(TABLA); R["e2"]=pg.evaluate(EST)
  # una celda: ese tipo y estatus; otro clic lo suelta
  ev(pg, CLIC("#gpCuerpo td[data-graf='gp-pva'][data-k='Retroalimentación'][data-i='Vencido']")); R["t3"]=pg.evaluate(TABLA); R["e3"]=pg.evaluate(EST)
  ev(pg, CLIC("#gpCuerpo td[data-graf='gp-pva'][data-k='Retroalimentación'][data-i='Vencido']")); R["t4"]=pg.evaluate(TABLA); R["e4"]=pg.evaluate(EST)
  # en grande, tambien filtra
  pg.click("#gpCuerpo [data-zoom='gp-pva']"); pg.wait_for_selector("#gpZoom .gpPvaCuenta button", timeout=8000); pg.wait_for_timeout(300)
  ev(pg, CLIC("#gpZoom .gpPvaCuenta button")); R["z1"]={"t":pg.evaluate(TABLA), "e":pg.evaluate(EST)}
  pg.evaluate("document.querySelectorAll('#gpZoom').forEach(m=>m.remove()); GP.zoom=null")
  ev(pg, CLIC("#gpCuerpo [data-gpa='regQuita']")); R["e5"]=pg.evaluate(EST)
  b.close()
print(json.dumps(R))
`);
  const salida = await new Promise((resv) => { const pp = cp.spawn('python3', [path.join(datos, 'v.py'), path.join(datos, 'conf.json')]); let so = '', se = ''; pp.stdout.on('data', t => { so += t; }); pp.stderr.on('data', t => { se += t; }); pp.on('close', () => resv({ so, se })); });
  let B = null; try { B = JSON.parse(salida.so.trim().split('\n').pop()); } catch (e) { B = null; }
  pr.kill(); try { fs.unlinkSync(envoltorio); } catch (e) {}
  if (B && process.env.V457_DEPURA) fs.writeFileSync(process.env.V457_DEPURA, JSON.stringify(B, null, 1));
  if (!B) { ok(false, 'el portal se abrio en el navegador'); console.log(salida.se.slice(-3000), log.slice(-1500)); }
  else {
    const TODAS = 'ANIN-FB-000102,ANIN-FB-000103,ANIN-PS-SMC-000105,ANIN-PS-SMC-000106,CSN-PS-CCom-000201,CSN-PS-CCom-000202,HM-EC-CCom-000101,HM-EC-EXT-000104';
    ok(!B.err.length, 'sin errores de JavaScript' + (B.err.length ? ': ' + B.err.join(' | ') : ''));
    const c = B.c0 || {};
    ok(c.cajas && c.cajas.slice(0, 5).join() === 'Por organización,Supervisión,Por tipo,Por responsable,En los dos contratos' && c.filas.join() === 'Retroalimentación|1|1|2' && c.tot === 'Total general/1/1/2' &&
       /Contratista 6 \+ supervisión 4 − en los dos 2 = 8 comunicaciones distintas\./.test(c.cuenta) && c.boton === 'Ver cuáles (2)' && !c.on && B.t0 === TODAS,
       'el resumen con «En los dos contratos» (a la derecha de «Supervisión»): la retroalimentación (1 pendiente y 1 vencida) y «Contratista 6 + supervisión 4 − en los dos 2 = 8 comunicaciones distintas»');
    let xr = null; try { const wb = X.read(fs.readFileSync(B.xls)); xr = wb.SheetNames.filter(n => n !== 'Portada').slice(0, 2).join() + ':' + X.utils.sheet_to_json(wb.Sheets['DATA CONT'], { header: 1 }).length + '/' + X.utils.sheet_to_json(wb.Sheets.Super, { header: 1 }).length; } catch (e) {}
    ok(B.t1 === 'ANIN-FB-000102,ANIN-FB-000103' && B.e1.ambos === true && !B.e1.tipoA && B.c1.boton === 'Ver todas' && B.c1.on && B.chip && xr === 'DATA CONT,Super:3/3' && B.t2 === TODAS && !B.e2.ambos,
       '«Ver cuáles»: la tabla de abajo muestra solo esas 2 (y el Excel: «DATA CONT» y «Super» con las mismas 2); el botón dice «Ver todas» y otro clic lo suelta (8)');
    ok(B.t3 === 'ANIN-FB-000102' && B.e3.ambos === true && B.e3.tipoA === 'Retroalimentación' && B.e3.estatus === 'Vencido' && B.t4 === TODAS && !B.e4.ambos && !B.e4.tipoA && !B.e4.estatus,
       'una celda (Retroalimentación, Vencido) filtra a esa (1); otro clic lo suelta (8)');
    ok(B.z1.t === 'ANIN-FB-000102,ANIN-FB-000103' && B.z1.e.ambos === true && !B.e5.ambos, '   en grande (⤢) también filtra; «Quitar filtros» lo suelta');
    ok(!B.cap && fs.existsSync(path.join(SALIDA, 'v1.457-en-los-dos-contratos.png')), 'captura: v1.457-en-los-dos-contratos.png');
  }
  fs.rmSync(datos, { recursive: true, force: true });
  if (fallos) { console.log('\n== ' + fallos + ' FALLOS =='); process.exit(1); }
  console.log('\n== v1.457 EN ORDEN ==');
})().catch(e => { console.log('FALLO (excepcion): ' + (e && e.stack || e)); process.exit(1); });
