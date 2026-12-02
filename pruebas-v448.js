/*
 * BATERIA v1.448 — «ESTADO DE INCIDENCIAS» CON SUS GRAFICOS ARRIBA, «CREADO POR» EN BARRAS (OXAPAMPA), «GRAFICOS COMPLEMENTARIOS» AL FINAL
 * Y «ACONEX Y FLUJOS DE REVISION» CON MESES, BUSCAR, LAS DONAS DEL REPORTE Y CELDAS QUE ELIGEN.
 *
 * Erick (6/11/2026): los graficos de flujos e incidencias van antes de los acumulados, dentro de «Estado de incidencias y documentos», que se
 * llama «Estado de incidencias»; «Graficos complementarios» al final, despues de «Aconex y flujos de revision»; solo en Oxapampa, «Creado por»
 * como barras verticales entre esos graficos; en «Aconex y flujos de revision», antes de la tabla, «Estado de revision» y «Estado de revision
 * de los flujos», y «Meses» y «Buscar» como en el registro; en todo lo de Aconex, elegir un elemento de las tablas; todo dinamico entre si.
 * Se prueba (proyectos, personas y correos inventados):
 *   1. lo puro: «Creado por» en columnas (una por persona, apilada por estado, las cuentas de la tabla, lo elegido resaltado);
 *   2. en un navegador, con el servidor real: la barra en su orden nuevo; «Estado de incidencias» con los graficos arriba de los acumulados,
 *      «Creado por» (sus clics filtran todo, tambien el acumulado nuevo y la tabla de archivos) y las tablas al final; otro proyecto sin
 *      «Creado por»; en «Aconex y flujos de revision»: las dos donas (sin nada elegido, los archivos del proyecto; con algo, los de esos
 *      flujos; un estado de archivo elige los flujos), «Meses», «Buscar» (sin tildes) y las celdas de la tabla (un correo, un estatus);
 *      en «Registro ACONEX», las celdas de la tabla (estatus, un correo) filtran el registro; sin errores de JavaScript.
 */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process'), http = require('http'), vm = require('vm');
let fallos = 0;
const ok = (c, m) => { if (c) console.log('  OK  ' + m); else { console.log('FALLO ' + m); fallos++; } };
const srv = fs.readFileSync('server.js', 'utf8'), po = fs.readFileSync('public/js/portal.js', 'utf8'), gp = fs.readFileSync('public/js/gestion-portafolio.js', 'utf8'), html = fs.readFileSync('public/portal.html', 'utf8');
const { declaracion } = require('./reporte-forma');
const SALIDA = fs.existsSync('/mnt/user-data/outputs') ? '/mnt/user-data/outputs' : os.tmpdir();

console.log('--- 0. Donde esta cada cosa ---');
ok(po.includes("['2', 'Estado de incidencias'], ['4', 'Estado de flujos de revision']") && po.includes("PO_CAJETINES.filter(([n]) => n !== '5').map(btC).join('') + (esPort ? '' : poSubPests(p)) + PO_CAJETINES.filter(([n]) => n === '5').map(btC).join('')") &&
   po.includes("const RANURAS = [['graf', true, '', '']") && po.includes('function poColumnasPersonas(inc, Fi, dim, titulo) {') && po.includes("(PO.pestana === 'pb' && poOxapampa(p) ? poColumnasPersonas(inc, Fi, 'creado por', 'Creado por') : '')"),
   'el portal: «Estado de incidencias», «Graficos complementarios» al final, la ranura de los graficos arriba y «Creado por» en barras (Oxapampa)');
ok(po.includes('function poAxfEstado(pid) {') && po.includes('function poAxfEnlaza(p) {') && po.includes("{ id: 'px-g:estado de revisión', sel: sG('estado de revisión') }") && po.includes('<td class="pAxC') &&
   gp.includes("ref: (z) => !S.ref || txt(z.dc[3]) === S.ref") && gp.includes("el('gp-pve', dc[11], S.estatus === dc[11],") && gp.includes("if (/^gpc-/.test(id || '')) id = id.slice(4);"),
   '«Aconex y flujos de revision» (meses, buscar, las donas, las celdas) y las celdas del registro');
ok(/<script src="js\/portal\.js\?v=545"><\/script>/.test(html) && /js\/gestion-portafolio\.js\?v=545/.test(html), 'token de cache 545');

console.log('--- 1. Lo puro ---');
{
  const C = { console, Math, JSON, Map, Set, Number, String, Object, Array, RegExp };
  vm.createContext(C);
  vm.runInContext(['escP', 'fmt', 'poCab', 'poFiltra', 'poSelTiene', 'PO_ORDEN_EST', 'poOrdenEstados', 'poColorEstado', 'PO_COLOR_INC', 'poColorIncidencia', 'poColumnasPersonas'].map(n => declaracion(po, n)).join('\n') + '\n;this.__f = poColumnasPersonas;', C);
  const inc = [['Ana', 'Abierto'], ['Ana', 'Cerrado'], ['Ana', 'Cerrado'], ['Beto', 'Borrador'], ['Beto', 'Cerrado'], ['Carla', 'Abierto']].map(([o, e], i) => ({ 'creado por': o, estado: e, cr: i % 2 ? 'Leve' : 'Grave' }));
  const h0 = C.__f(inc, {}, 'creado por', 'Creado por');
  const rect = (h) => [...h.matchAll(/<rect [^>]*data-graf2="px-i:estado"[^>]*>/g)].map(m => m[0]);
  const op = (h) => rect(h).filter(r => /opacity="0\.25"/.test(r)).length;
  ok(/Creado por · 3 · 6 incidencias/.test(h0) && rect(h0).length === 6 - 1 && /data-k="Ana" data-graf2="px-i:estado" data-k2="Cerrado"/.test(h0) && /<title>Ana · Cerrado: 2 /.test(h0) && op(h0) === 0 && /grid-column:1\/-1/.test(h0),
     '«Creado por» en columnas: una por persona (Ana 3, Beto 2, Carla 1), apilada por estado de Forma (5 tramos), con su cuenta, a todo el ancho');
  const h1 = C.__f(inc, { 'creado por': 'Ana', estado: ['Cerrado'], cr: 'Grave' }, 'creado por', 'Creado por');
  ok(/Creado por · 2 · 3 incidencias/.test(h1) && op(h1) === rect(h1).length - 1,
     '   con algo elegido: sigue los demas filtros (criticidad: 3 incidencias de 2 personas) y resalta la persona y el estado elegidos (el resto, atenuado)');
}

(async () => {
  console.log('--- 2. El servidor real y el tablero en un navegador ---');
  const datos = fs.mkdtempSync(path.join(os.tmpdir(), 'v448-')), puerto = 44600 + Math.floor(Math.random() * 400);
  fs.mkdirSync(path.join(datos, 'portal-forma'), { recursive: true }); fs.mkdirSync(path.join(datos, 'gestion'), { recursive: true });
  const proys = [{ id: 'b.p1', nombre: '100099-HOSPITAL DE OXAPAMPA', hub: 'b.h' }, { id: 'b.p2', nombre: '100022-HOSPITAL MODELO', hub: 'b.h' }];
  fs.writeFileSync(path.join(datos, 'portal-proyectos.json'), JSON.stringify({ proyectos: proys.map(p => ({ id: p.id, nombre: p.nombre, hub: p.hub, nube: 'ANIN' })), fecha: '2026-11-05' }));
  const HOY = '2026-11-05', T = {}, EST = ['Abierto', 'Borrador', 'Pendiente', 'Cerrado', 'En revisión', 'Cerrado', 'Completada', 'Cerrado'];
  const PERS = ['Ana Ríos', 'Beto Paz', 'Carla Soto', 'Darío Luna', 'Elsa Vera'], QUIEN = [0, 0, 1, 0, 2, 1, 3, 0, 4, 1];
  const NOMBRES_FL = ['CCom-000102_Informe mensual', 'EACom-000105_Cronograma', 'RFI-000300 Detalle de muros', 'Planos de arquitectura', 'CCom-000102_Levantamiento'];
  const EDOC = ['Aprobado', 'Rechazado', 'En revision', ''];
  for (let pi = 0; pi < 2; pi++) {
    const filas = [], incid = [], flujos = [], revs = [], N = pi ? 24 : 36;
    for (let n = 0; n < N; n++) {
      const nom = 'DOC-' + (n + pi * 100) + '.pdf', ruta = (n % 3 ? '01 ESTUDIO' : '02 PLANOS') + '/SUB' + (n % 4), fl = n < 10 ? (n % 5) + 1 : 0;   // (10 archivos en los 5 flujos)
      filas.push({ nombre: nom, ruta, nivel1: ruta.split('/')[0], nivel2: ruta.split('/')[1], nivel3: '', desc: '', estado: EDOC[n % 4], flujo: fl ? 'Flujo ' + fl : '', flujoId: fl ? '#' + fl : '',
        fPrim: '2026-0' + (1 + n % 8) + '-1' + (n % 9) + 'T10:00:00Z', fUlt: '2026-09-0' + (1 + n % 8) + 'T10:00:00Z', quien: n % 3 ? 'Ana' : 'Beto', quienUlt: 'Ana', version: 1, nVer: 1, peso: 1000, k: 'K' + pi + '_' + n, p: 0 });
      const e = EST[n % EST.length], cerr = e === 'Cerrado', f = '2026-' + String(6 + (n % 4)).padStart(2, '0') + '-' + String(3 + (n * 5) % 24).padStart(2, '0');
      incid.push({ p: 0, e, v: n % 5 ? 'En plazo' : 'Vencida', c: 'Plantilla ' + (n % 2 ? 'A' : 'B'), t: 'Revisores - ANIN', o: PERS[QUIEN[n % 10]], a: 'Consultor', f, n: n + 1, ti: 'Inc ' + (n + 1), d: 'desc ' + (n % 5),
        cr: ['Crítica', 'Moderada', 'Leve'][n % 3], im: '', ri: '', di: '', fv: '', fc: cerr ? '2026-10-' + String(1 + n % 20).padStart(2, '0') : '', fu: '2026-10-25', du: '', doc: nom });
    }
    for (let s = 1; s <= 5; s++) {
      const n = pi ? 'Flujo general ' + s : NOMBRES_FL[s - 1], e = ['Aprobado', 'En revisión', 'Aprobado', 'Rechazado', 'En revisión'][s - 1];
      flujos.push({ p: 0, e, w: 'WF_BIM', f: '2026-05-0' + s, v: 'En plazo', n, s });
      revs.push({ p: 0, s, e, n, creado: '2026-05-0' + s, fin: s % 2 ? '2026-06-0' + s : '', quien: s % 2 ? 'Ana' : '', arch: 1, ap: s % 2, re: s === 4 ? 1 : 0, ronda: s === 4 ? 2 : 1 });
    }
    T[proys[pi].id] = { incid, filas };
    fs.writeFileSync(path.join(datos, 'portal-forma', proys[pi].id + '.json'), JSON.stringify({ DF: { filas, proys: [proys[pi]], revs, conEstado: true }, incid, flujos, hoy: HOY, fecha: HOY + 'T15:00:00Z', quien: 'Erick', hub: 'b.h',
      archivos: filas.length, incidencias: incid.length, chinchetas: true, estadosForma: true, completitud: { completo: true } }));
  }
  const T0 = Date.now() - 86400000, reg = {}, com = (k, pid, ref, asunto, tipoA, de, cto, resp, fecha, vence) => { reg['r:rv448' + k] = { pid, tipo: 'com', ref, asunto, aconexTipo: tipoA, de, contrato: cto, responde: resp, fecha, vence, origen: 'excel', por: 'Erick', cuando: T0, quien: 'Erick' }; };
  com(1, 'b.p1', 'CSN-PS-CCom-000102', 'OX - Remisión del informe mensual', '(PSC) Comunicación del Consultor', 'Consultor', 'PSC', 'ANIN', '2026-10-20', '2026-11-20');
  com(2, 'b.p1', 'ANIN1-PS-EACom-000105', 'OX - Solicitud de corrección del cronograma', '(PSC) Comunicación del Agente del Empleador', 'ANIN', 'PSC', 'Consultor', '2026-10-22', '2026-10-30');
  com(3, 'b.p1', 'CSN-PS-REWN-000104', 'OX - Respuesta a la alerta temprana 03', '(PSC) Respuesta a Notificación de Alerta Temprana', 'Consultor', 'PSC', 'ANIN', '2026-09-28', '2026-11-28');
  com(4, 'b.p2', 'CDS-EC-CCom-000201', 'HM - Consulta sobre acabados', '(ECC) Comunicación del Contratista', 'Contratista', 'ECC', 'ANIN', '2026-10-15', '2026-11-15');
  reg['r:rv4482'].respondido = '2026-10-27';
  fs.writeFileSync(path.join(datos, 'gestion', 'gestion-portafolio.json'), JSON.stringify(reg));
  // ---- lo esperado, calculado aparte ----
  const X = {}, inc1 = T['b.p1'].incid, filas1 = T['b.p1'].filas;
  { const per = {}; for (const x of inc1) per[x.o] = (per[x.o] || 0) + 1; X.pers = Object.keys(per).length; X.top = Object.entries(per).sort((a, b) => b[1] - a[1])[0][0];
    X.topAb = inc1.filter(x => x.o === X.top && x.e === 'Abierto').length; X.topN = per[X.top]; X.topCe = inc1.filter(x => x.o === X.top && x.e === 'Cerrado').length; X.inc = inc1.length; }
  { const c = {}; for (const d of filas1) { const e = d.estado || 'Sin revision'; c[e] = (c[e] || 0) + 1; } X.docs = filas1.length; X.docsEst = c;
    const enFl = (s) => filas1.filter(d => d.flujoId === '#' + s);
    X.flRech = [1, 2, 3, 4, 5].filter(s => enFl(s).some(d => d.estado === 'Rechazado'));
    X.docs102 = {}; for (const d of enFl(1).concat(enFl(5))) { const e = d.estado || 'Sin revision'; X.docs102[e] = (X.docs102[e] || 0) + 1; } }
  // las filas del cruce: flujo 1 y 5 con el correo 102, flujo 2 con el 105, flujos 3 y 4 sin correo, el correo 104 sin flujo
  const FIL = [{ s: 1, ref: 'CSN-PS-CCom-000102', mes: '2026-10' }, { s: 2, ref: 'ANIN1-PS-EACom-000105', mes: '2026-10' }, { s: 3, ref: '', mes: '2026-05' }, { s: 4, ref: '', mes: '2026-05' }, { s: 5, ref: 'CSN-PS-CCom-000102', mes: '2026-10' }, { s: 0, ref: 'CSN-PS-REWN-000104', mes: '2026-09' }];
  X.rowsRech = FIL.filter(f => X.flRech.includes(f.s)).length; X.rowsMayo = FIL.filter(f => f.mes === '2026-05').length;
  const env = Object.assign({}, process.env, { PORT: String(puerto), DATOS_DIR: datos, HORA_CIERRE: '24', HORA_APERTURA: '0', ADMIN_USER: 'admin', ADMIN_PASS: 'clave-de-prueba', APS_API_BASE: 'http://127.0.0.1:1', PRUEBA_SESION: '1',
    SESSION_SECRET: 'secreto-de-sesion-de-prueba-v448' });
  delete env.GH_TOKEN; delete env.GH_REPO; delete env.VISOR_ACCESO;
  const envoltorio = path.join(process.cwd(), '_srv-prueba-v448.js');
  fs.writeFileSync(envoltorio, srv.replace("const API_BASE = 'https://developer.api.autodesk.com';", "const API_BASE = process.env.APS_API_BASE || 'https://developer.api.autodesk.com';"));
  const pr = cp.spawn(process.execPath, [envoltorio], { env, cwd: process.cwd() }); let log = ''; pr.stdout.on('data', t => { log += t; }); pr.stderr.on('data', t => { log += t; });
  const pide = (r) => new Promise((resv) => { const q = http.request({ host: '127.0.0.1', port: puerto, path: r, timeout: 4000 }, (x) => { x.resume(); x.on('end', () => resv(x.statusCode)); }); q.on('error', () => resv(0)); q.on('timeout', () => { q.destroy(); resv(0); }); q.end(); });
  let listo = false; for (let i = 0; i < 80 && !listo; i++) { await new Promise(r => setTimeout(r, 500)); listo = (await pide('/acceso')) === 200; }
  ok(listo, 'el servidor arranca');
  fs.writeFileSync(path.join(datos, 'conf.json'), JSON.stringify({ B: 'http://127.0.0.1:' + puerto, SAL: SALIDA, TOP: X.top }));
  fs.writeFileSync(path.join(datos, 'v.py'), String.raw`from playwright.sync_api import sync_playwright
import json,sys
C=json.load(open(sys.argv[1])); B=C["B"]; SAL=C["SAL"]
R={"err":[]}
Q=r"""(()=>{const t=(e)=>((e||{}).textContent||'').replace(/\s+/g,' ').trim(); const vis=(e)=>!!e && !!(e.offsetWidth||e.offsetHeight||e.getClientRects().length);
 const ac2=document.querySelector('#pAcumDosCaja svg'); const lab=ac2?[...ac2.querySelectorAll('text')].map(x=>x.textContent).find(x=>/sin resolver/.test(x))||'':'';
 const sl=(k)=>document.querySelector("#pPortRep > [data-slot='"+k+"']"); const top=(e)=>e?Math.round(e.getBoundingClientRect().top+scrollY):-1;
 const dona=(id)=>{const c=document.querySelector("[data-caja='"+id+"']"); if(!c) return null; return {tit:t(c.querySelector('h2 span')), tot:t([...c.querySelectorAll('svg text')].pop()), ley:[...c.querySelectorAll('svg g[data-k]')].map(g=>g.getAttribute('data-k')+':'+t(g.querySelector('text')).replace(/^.*· /,''))};};
 const tAx=[...document.querySelectorAll('#pAconexCasa table.gpT')].find(x=>/No\. de correo/.test(t(x.querySelector('tr'))));
 return {subs:[...document.querySelectorAll('#pFormaVivo .pCajBtns button[data-caj], #pFormaVivo .pCajBtns button[data-pest]')].filter(vis).map(b=>t(b)+(b.classList.contains('on')?'*':'')),
  pestana:PO.pestana, filtros:JSON.stringify(PO.filtros||{}),
  slots:[...document.querySelectorAll('#pPortRep > [data-slot]')].filter(vis).map(s=>s.getAttribute('data-slot')),
  grafSlot:[...document.querySelectorAll("#pPortRep > [data-slot='graf'] .caja h2 span")].filter(vis).map(h=>t(h)),
  tablas:[...document.querySelectorAll('#pTabGraf .caja h2')].filter(vis).map(h=>t(h).replace('⤢','').trim().replace(/ \(\d[^)]*\)$/,'')),
  tops:[top(sl('graf')), top(sl('acum')), top(sl('acum2')), top(sl('estado')), top(sl('archivos')), top([...document.querySelectorAll('#pTabGraf .caja')].find(vis))],
  acum2:lab, kpis:[...document.querySelectorAll('#pTabCont .kpi')].map(k=>k.innerText.replace(/\s+/g,' ').trim()),
  cp:(()=>{const c=document.querySelector("#pPortRep [data-caja='px-i:creado por']"); if(!c) return null; const sv=c.querySelector('svg'); return {cols:[...sv.querySelectorAll('g[data-graf="px-i:creado por"]')].map(g=>g.getAttribute('data-k')), tramos:sv.querySelectorAll('rect[data-graf2]').length, atenuados:sv.querySelectorAll('rect[data-graf2][opacity]').length, ancho:Math.round(sv.getBoundingClientRect().width), w:+sv.getAttribute('width')};})(),
  archFilas:document.querySelectorAll('#pPortRep #dfBiTabla tbody tr').length,
  barra:(()=>{const b=document.querySelector('#pTabGraf .pAxfBar'); return b?{vis:vis(b), mes:t(b.querySelector('summary')), q:(b.querySelector('#pAxfQ')||{}).value, debajo:top(b)>top(document.querySelector('#pFormaVivo .pCajBtns'))}:null;})(),
  axf:document.querySelectorAll('#pTabGraf table.pAxf tr').length-1, axfIds:[...document.querySelectorAll('#pTabGraf table.pAxf tr')].slice(1).map(r=>t(r.children[0])+'|'+t(r.children[7])),
  axfOn:[...document.querySelectorAll('#pTabGraf table.pAxf td.pAxC.on')].length, axfCel:document.querySelectorAll('#pTabGraf table.pAxf td.pAxC').length,
  dDoc:dona('px-g:estado de revisión'), dFl:dona('px-g:estado de revisión de los flujos'),
  cajasAxf:[...document.querySelectorAll('#pTabGraf .graf > .caja h2 span')].filter(vis).map(h=>t(h)),
  gpFilas:tAx?tAx.querySelectorAll('tr').length-1:-1, gpRefs:tAx?[...tAx.querySelectorAll('tr')].slice(1).map(r=>t(r.children[3])):[], gpCel:tAx?tAx.querySelectorAll('.gpCel').length:0, gpOn:tAx?tAx.querySelectorAll('.gpCel.on').length:0,
  gpChip:t(document.querySelector('#pAconexCasa .gpChip'))}})()"""
LISTO="typeof PO_FORMA!=='undefined' && PO_FORMA.pid==='__portafolio' && PO_FORMA.estado==='listo' && PO.portCarga && PO.portCarga.hechos===PO.portCarga.total"
def espera(pg, ms=1500):
  pg.wait_for_timeout(ms)
def proyecto(pg, pk):
  pg.click(".pCard[data-pk='"+pk+"']"); espera(pg, 1500); pg.click("#pPortVer")
  pg.wait_for_function("PO.sel==='"+pk+"' && PO_FORMA.pid==='"+pk+"' && PO_FORMA.estado==='listo' && !!document.querySelector('#pFormaVivo .pCajBtns [data-caj]')", timeout=60000); espera(pg, 1500)
def cap(pg, nombre):
  try: pg.screenshot(path=SAL+"/"+nombre, full_page=True)
  except Exception as e: R["cap"]=R.get("cap","")+nombre+": "+str(e)
with sync_playwright() as p:
  b=p.chromium.launch()
  ctx=b.new_context(viewport={"width":1600,"height":1100})
  ctx.request.post(B+"/api/acceso/admin", data={"usuario":"admin","clave":"clave-de-prueba"})
  ctx.request.post(B+"/api/__prueba/sesion-autodesk", data={"token":"tk-a","nombre":"Erick","portal":True})
  pg=ctx.new_page(); pg.on("pageerror", lambda x: R["err"].append("admin: "+str(x)[:300]))
  pg.goto(B+"/portal.html"); pg.wait_for_function(LISTO, timeout=90000); espera(pg, 1200)
  proyecto(pg, "b.p1"); R["ini"]=pg.evaluate(Q)
  # «Estado de incidencias»
  pg.click("#pFormaVivo .pCajBtns [data-caj='2']"); pg.wait_for_function("!!document.querySelector(\"#pPortRep > [data-slot='graf'] [data-caja='px-i:creado por']\") && !!document.querySelector('#pPortRep #pAcumDosCaja')", timeout=30000); espera(pg)
  R["pb"]=pg.evaluate(Q)
  pg.evaluate("poIzq(true)"); espera(pg, 600); cap(pg, "v1.448-estado-incidencias.png")
  # «Creado por»: un tramo (la persona con mas incidencias, «Abierto»), luego su nombre
  pg.evaluate("(k)=>document.querySelector(\"#pPortRep [data-caja='px-i:creado por'] rect[data-k='\"+k+\"'][data-k2='Abierto']\").dispatchEvent(new MouseEvent('click',{bubbles:true}))", C["TOP"]); espera(pg); R["cpTramo"]=pg.evaluate(Q)
  pg.click("#pQuitarFiltros"); espera(pg)
  pg.evaluate("(k)=>document.querySelector(\"#pPortRep [data-caja='px-i:creado por'] g[data-graf='px-i:creado por'][data-k='\"+k+\"']\").dispatchEvent(new MouseEvent('click',{bubbles:true}))", C["TOP"]); espera(pg); R["cpNom"]=pg.evaluate(Q)
  pg.click("#pPortRep [data-caja='px-i:creado por'] button.zoom"); espera(pg, 800)
  R["cpZoom"]=pg.evaluate("[document.getElementById('pZoom').style.display, document.querySelectorAll('#pZoomCuerpo rect[data-graf2]').length]")
  pg.evaluate("poZoomCierra()"); pg.click("#pQuitarFiltros"); espera(pg)
  # «Aconex y flujos de revision»
  pg.click("#pFormaVivo .pCajBtns [data-pest='axf']"); pg.wait_for_function("!!document.querySelector('#pTabGraf table.pAxf')", timeout=30000); espera(pg); R["g"]=pg.evaluate(Q)
  cap(pg, "v1.448-aconex-y-flujos.png")
  pg.click("[data-caja='px-g:estado de revisión'] svg g[data-k='Rechazado']"); espera(pg); R["gRech"]=pg.evaluate(Q)
  pg.click("#pQuitarFiltros"); espera(pg)
  pg.click("#pTabGraf table.pAxf td.pAxC[data-graf='px-g:correo'][data-k='CSN-PS-CCom-000102']"); espera(pg); R["gCorreo"]=pg.evaluate(Q)
  pg.click("#pTabGraf table.pAxf td.pAxC[data-graf='px-g:correo'][data-k='CSN-PS-CCom-000102']"); espera(pg); R["gCorreo2"]=pg.evaluate(Q)
  pg.click("#pTabGraf table.pAxf td.pAxC[data-graf='px-g:estatus Aconex'][data-k='Respondido']"); espera(pg); R["gEst"]=pg.evaluate(Q)
  pg.click("#pQuitarFiltros"); espera(pg)
  pg.click("#pTabGraf .pAxMes summary"); espera(pg, 400)
  pg.click("#pTabGraf input[data-axfmes='2026-05']"); espera(pg); R["gMes"]=pg.evaluate(Q)
  R["gMesAbierto"]=pg.evaluate("!!document.querySelector('#pTabGraf details.pAxMes[open]')")
  pg.click("#pTabGraf [data-axf='quita']"); espera(pg)
  pg.fill("#pTabGraf #pAxfQ", "remision"); espera(pg, 1500); R["gQ"]=pg.evaluate(Q)
  R["gQfoco"]=pg.evaluate("document.activeElement && document.activeElement.id")
  pg.click("#pQuitarFiltros"); espera(pg); R["gLimpio"]=pg.evaluate(Q)
  # «Aconex» → «Registro ACONEX»: las celdas de la tabla
  pg.click("#pTabCont .pests [data-pest='ax']"); pg.wait_for_function("!!document.querySelector('#pAconexCasa #gpVentana.gpDock table.gpT')", timeout=30000); espera(pg); R["ax"]=pg.evaluate(Q)
  pg.click("#pAconexCasa table.gpT .gpCel[data-graf='gpc-gp-pve'][data-k='Respondido']"); espera(pg); R["axEst"]=pg.evaluate(Q)
  pg.click("#pAconexCasa table.gpT .gpCel[data-graf='gpc-gp-pve'][data-k='Respondido']"); espera(pg); R["axEst2"]=pg.evaluate(Q)
  pg.click("#pAconexCasa table.gpT .gpCel[data-graf='gpc-gp-dref'][data-k='CSN-PS-REWN-000104']"); espera(pg); R["axRef"]=pg.evaluate(Q)
  pg.click("#pAconexCasa [data-gpa='regQuita']"); espera(pg); R["axQuita"]=pg.evaluate(Q)
  # otro proyecto: sin «Creado por» en barras
  pg.click("#pPortVolver"); espera(pg, 2500)
  proyecto(pg, "b.p2"); pg.click("#pFormaVivo .pCajBtns [data-caj='2']"); pg.wait_for_function("!!document.querySelector(\"#pPortRep > [data-slot='graf'] [data-caja='px-i:cr']\")", timeout=30000); espera(pg); R["p2"]=pg.evaluate(Q)
  b.close()
print(json.dumps(R))
`);
  const salida = await new Promise((resv) => { const pp = cp.spawn('python3', [path.join(datos, 'v.py'), path.join(datos, 'conf.json')]); let so = '', se = ''; pp.stdout.on('data', t => { so += t; }); pp.stderr.on('data', t => { se += t; }); pp.on('close', () => resv({ so, se })); });
  let B = null; try { B = JSON.parse(salida.so.trim().split('\n').pop()); } catch (e) { B = null; }
  pr.kill(); try { fs.unlinkSync(envoltorio); } catch (e) {}
  if (B && process.env.V448_DEPURA) fs.writeFileSync(process.env.V448_DEPURA, JSON.stringify({ B, X }, null, 1));
  if (!B) { ok(false, 'el tablero se abrio en el navegador'); console.log(salida.se.slice(-3000), log.slice(-1500)); }
  else {
    ok(!B.err.length, 'sin errores de JavaScript' + (B.err.length ? ': ' + B.err.join(' | ') : ''));
    const sinOn = (l) => l.map(x => x.replace(/\*$/, ''));
    ok(sinOn(B.ini.subs).join('|') === 'Estimacion de avance|Estado de incidencias|Estado de flujos de revision|Detalle de incidencias|Aconex y flujos de revisión|Graficos complementarios',
       'la barra: «Estado de incidencias» (antes «… y documentos») y «Graficos complementarios» al final, despues de «Aconex y flujos de revisión»');
    const pb = B.pb, t = pb.tops;
    const siete = ['Estado de flujos de trabajo', 'Vencimientos de revisiones', 'Estado de incidencias', 'Vencimientos de incidencias', 'Criticidad de las incidencias', 'Plantilla de incidencia (subtipo)', 'Tipo (especialidad) de incidencia'];
    ok(pb.slots.join('|') === 'graf|acum|acum2|estado|flujos|archivos' && t[0] < t[1] && t[1] < t[2] && t[2] < t[3] && t[3] < t[4] && t[4] < t[5] && pb.grafSlot.slice(0, 7).join('|') === siete.join('|') &&
       pb.tablas.join('|') === 'Detalle de las incidencias|Descripcion de las incidencias',
       '«Estado de incidencias»: primero los graficos de flujos e incidencias, luego el acumulado, el de abiertas y cerradas, las donas, la tabla de archivos y al final las dos tablas');
    ok(pb.grafSlot[7] === 'Creado por · ' + X.pers + ' · ' + X.inc + ' incidencias' && pb.cp && pb.cp.cols.length === X.pers && pb.cp.cols[0] === X.top && pb.cp.atenuados === 0 && pb.cp.ancho === pb.cp.w,
       '   (Oxapampa) «Creado por» en barras verticales entre esos graficos: ' + X.pers + ' personas, ' + pb.cp.tramos + ' tramos por estado, la de mas incidencias primero, a su tamaño (' + pb.cp.ancho + ' px)');
    const ct = B.cpTramo, lab = (a, c) => a + ' abiertas · ' + c + ' cerradas · ' + (a - c) + ' sin resolver';
    ok(ct.filtros === JSON.stringify({ 'i:creado por': X.top, 'i:estado': 'Abierto' }) && ct.kpis.includes(X.topAb + ' incidencias (de ' + X.inc + ')') && ct.acum2.endsWith(lab(X.topN, X.topCe)) && ct.archFilas < pb.archFilas && ct.cp.atenuados > 0,
       '   clic en un tramo («' + X.top + '» · Abierto): ' + X.topAb + ' incidencias; el acumulado de abiertas y cerradas con las suyas (' + lab(X.topN, X.topCe) + '), la tabla de archivos (' + ct.archFilas + ') y el resto atenuado');
    ok(B.cpNom.filtros === JSON.stringify({ 'i:creado por': X.top }) && B.cpNom.kpis.includes(X.topN + ' incidencias (de ' + X.inc + ')') && B.cpZoom[0] === 'flex' && B.cpZoom[1] === pb.cp.tramos,
       '   clic en un nombre: solo esa persona (' + X.topN + '); se ve en grande con sus tramos');
    ok(B.p2.cp === null && B.p2.grafSlot.length === 7 && B.p2.slots[0] === 'graf', 'otro proyecto: sus 7 graficos arriba, sin «Creado por» en barras (solo Oxapampa)');
    const g = B.g;
    ok(g.barra && g.barra.vis && g.barra.debajo && g.barra.mes === 'Meses: todos ▾' && g.cajasAxf.slice(5).join('|') === 'Estado de revisión (archivos del proyecto)|Estado de revisión de los flujos' &&
       g.dDoc.tot === String(X.docs) && g.dDoc.ley.length === Object.keys(X.docsEst).length && g.dDoc.ley.every(l => String(X.docsEst[l.split(':')[0]]) === l.split(':')[1].split(' ')[0]) && g.dFl.tot === '5' && g.axf === 6 && g.axfCel > 30,
       '«Aconex y flujos de revisión»: «Meses» y «Buscar» debajo de la barra; antes de la tabla, «Estado de revisión» (los ' + X.docs + ' archivos del proyecto) y «Estado de revisión de los flujos» (5); las celdas de la tabla eligen');
    ok(B.gRech.axf === X.rowsRech && B.gRech.dFl.tot === String(X.flRech.length) && B.gRech.dDoc.tot === String(X.docs) && B.gRech.filtros === '{"g:estado de revisión":"Rechazado"}' && B.gRech.kpis[0].startsWith(X.flRech.length + ' flujos'),
       '   clic en «Rechazado» (archivos): los flujos con algun archivo rechazado (' + X.flRech.join(', ') + '): ' + X.rowsRech + ' filas, la dona de flujos y los KPI con ellos');
    const gc = B.gCorreo;
    ok(gc.axf === 2 && gc.axfIds.join() === '5|CSN-PS-CCom-000102,1|CSN-PS-CCom-000102' && gc.axfOn === 2 && gc.filtros === '{"g:correo":"CSN-PS-CCom-000102"}' && gc.dFl.tot === '2' &&
       JSON.stringify(Object.fromEntries(gc.dDoc.ley.map(l => [l.split(':')[0], +l.split(':')[1].split(' ')[0]]))) === JSON.stringify(X.docs102) && /archivos de esos flujos/.test(gc.dDoc.tit) && B.gCorreo2.axf === 6,
       '   clic en un No. de correo de la tabla: sus 2 flujos (marcados); las donas con los archivos de esos flujos (' + JSON.stringify(X.docs102) + '); otro clic lo suelta');
    ok(B.gEst.axf === 1 && B.gEst.axfIds.join() === '2|ANIN1-PS-EACom-000105' && B.gEst.dFl.tot === '1', '   clic en un estatus de la tabla («Respondido»): 1 fila; los graficos lo siguen');
    ok(B.gMes.axf === X.rowsMayo && B.gMes.barra.mes === 'Meses: may-2026 ▾' && B.gMesAbierto && B.gQ.axf === 2 && B.gQ.barra.q === 'remision' && B.gQfoco === 'pAxfQ' && B.gLimpio.axf === 6 && B.gLimpio.barra.q === '',
       '   «Meses» (por la fecha del correo; sin correo, la del flujo): mayo → ' + X.rowsMayo + ' filas, la lista sigue abierta; «Buscar» sin tildes («remision»): 2 filas, sin perder el cursor; «Quitar filtros» lo suelta todo');
    ok(B.ax.gpFilas === 3 && B.ax.gpCel > 15 && B.axEst.gpFilas === 1 && B.axEst.gpRefs.join() === 'ANIN1-PS-EACom-000105' && B.axEst.gpOn >= 1 && /estatus Respondido/.test(B.axEst.gpChip) && B.axEst2.gpFilas === 3 &&
       B.axRef.gpFilas === 1 && B.axRef.gpRefs.join() === 'CSN-PS-REWN-000104' && /correo CSN-PS-REWN-000104/.test(B.axRef.gpChip) && B.axQuita.gpFilas === 3,
       '«Registro ACONEX»: las celdas de la tabla eligen (estatus «Respondido» → 1; otro clic lo suelta; un No. de correo → ese correo); «Quitar» vuelve a todo');
    ok(!B.cap && ['estado-incidencias', 'aconex-y-flujos'].every(n => fs.existsSync(path.join(SALIDA, 'v1.448-' + n + '.png'))), 'capturas: v1.448-*.png' + (B.cap ? ' (' + B.cap + ')' : ''));
  }
  fs.rmSync(datos, { recursive: true, force: true });
  if (fallos) { console.log('\n== ' + fallos + ' FALLOS =='); process.exit(1); }
  console.log('\n== v1.448 EN ORDEN ==');
})().catch(e => { console.log('FALLO (excepcion): ' + (e && e.stack || e)); process.exit(1); });
