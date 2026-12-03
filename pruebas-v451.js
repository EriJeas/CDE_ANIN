/*
 * BATERIA v1.451 — LAS COMUNICACIONES DE OTRO PROYECTO (EXCLUIDAS DE LOS CONTEOS) Y EL AVANCE DE LAS COMUNICACIONES.
 *
 * Erick (7/11/2026), sobre las comunicaciones de otro proyecto que un reporte del document control trae con el contrato equivocado: «si son
 * errores de otro proyecto van a afectar al conteo del proyecto que se quiera evaluar, esta exclusión que también actualice los gráficos» y
 * «hay otra gráfica que permita ver el avance y evolución de las comunicaciones? por experiencia pocos entienden ese tipo de gráfico».
 * Se prueba (comunicaciones, personas, numeros y proyectos inventados):
 *   1. lo puro: el proyecto que nombra el asunto («DEO - X - …», sin «Re:» ni «RECHAZADO:»; no lo que no es un proyecto); la forma propia
 *      de cada proyecto y las que nombran otro (conocido por el portal, o no); el documento con lo decidido (las excluidas fuera de todo,
 *      pero no se vuelven a agregar al importar); la evolucion sin las excluidas; lo que elige el avance; el servidor (guarda, limpia, solo
 *      el autor o el administrador lo deshace);
 *   2. en un navegador, con el servidor real: el aviso; la ventana (movible y de tamaño libre) con las de otro proyecto, marcadas, y su
 *      Excel; excluirlas actualiza la tabla, los graficos, la evolucion y el avance; volver a incluir y «son de este proyecto»; excluir a
 *      mano desde el formulario; el avance (los numeros que eligen, la frase del ritmo, las dos lineas acumuladas, se agranda y en grande
 *      tambien filtra); dentro de un proyecto tambien esta; sin errores.
 */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process'), http = require('http');
let fallos = 0;
const ok = (c, m) => { if (c) console.log('  OK  ' + m); else { console.log('FALLO ' + m); fallos++; } };
const srv = fs.readFileSync('server.js', 'utf8'), gp = fs.readFileSync('public/js/gestion-portafolio.js', 'utf8'), gs = fs.readFileSync('gestion-servidor.js', 'utf8'), html = fs.readFileSync('public/portal.html', 'utf8');
const SALIDA = fs.existsSync('/mnt/user-data/outputs') ? '/mnt/user-data/outputs' : os.tmpdir();
global.poBarras = () => ''; global.poCab = () => '';
const M = require('./public/js/gestion-portafolio.js'), GS = require('./gestion-servidor.js'), X = require('./public/vendor/xlsx.full.min.js');

console.log('--- 0. Donde esta cada cosa ---');
ok(gp.includes("h += '<div class=\"gpGraf\">' + gpAvanceHtml(V, S) + gpEvolucionHtml(V, S) + gpRepVeHtml(C, V, S) + poBarras(") && gp.includes("poCab('Avance de las comunicaciones del document control'"),
   'el avance va primero en los graficos del registro, antes de la evolucion, a todo lo ancho');
ok(gp.includes('<button data-gpa="regOtro"') && gp.includes('regOtro: () => gpOtroVentana(C),') && gp.includes("'Excluir: es de otro proyecto'") && gs.includes("if (clase === 'ex') {"),
   'el aviso y la ventana de las de otro proyecto, excluir a mano en el formulario y lo decidido en el servidor');
ok(/js\/gestion-portafolio\.js\?v=548/.test(html), 'token de cache 548');

console.log('--- 1. Lo puro ---');
{
  const E = M.gpEtiquetaAsunto;
  ok(E('DEO - OBRA DEL SUR - Plan de inspección').tag === 'OBRA DEL SUR' && E('DEO - OBRA DEL SUR - x').w.join() === 'sur' && E('DEO - OBRA DEL SUR - x').u === 'deo' &&
     E('Re: RV: DEO - CANAL DEL VALLE - Acta').tag === 'CANAL DEL VALLE' && E('RECHAZADO: DEO - HOSPITAL MODELO-REGISTRO').tag === 'HOSPITAL MODELO' && E('DEO - HOSPITAL MODELO -NOTIFICACIÓN DE ALERTA').tag === 'HOSPITAL MODELO' &&
     E('DEO - INFORME SEMANAL SEMANA N°011 2026 - x') === null && E('DEO - SOLICITUD DE AMPLIACIÓN - x') === null && E('HM - Consulta sobre acabados') === null && E('Informe semanal de calidad N°11') === null,
     'el proyecto que nombra el asunto al inicio («DEO - X - …», sin «Re:», «RV:», «RECHAZADO:»; con o sin espacio antes del guion); no lo que no es un proyecto (informes, solicitudes, numeros)');
  ok(M.gpOpPalabras('30.226-HOSPITAL LA CALETA').join() === 'caleta' && M.gpOpPalabras('100099-OBRA DEL SUR').join() === 'sur', '   las palabras propias del nombre de un proyecto del portal (sin el codigo ni las palabras generales)');
  const r = (id, pid, ref, asunto) => ({ id, pid, ref, asunto, tipo: 'com', estadoAconex: 'Pendiente' });
  const reg = [1, 2, 3, 4, 5, 6].map(i => r('r' + i, 'b.p1', 'HM-' + i, 'DEO - HOSPITAL MODELO - Consulta ' + i)).concat([r('r7', 'b.p1', 'HM-7', 'DEO - OBRA DEL SUR - Plan de inspección y pruebas'),
    r('r8', 'b.p1', 'HM-8', 'Re: DEO - OBRA DEL SUR - Ficha de ventiladores'), r('r9', 'b.p1', 'HM-9', 'DEO - CANAL DEL VALLE - Acta de coordinación'), r('r10', 'b.p1', 'HM-10', 'DEO - INFORME SEMANAL N°3 - avance'),
    r('r11', 'b.p1', 'HM-11', 'GG - Fachada principal'), r('r20', 'b.p3', 'OX-1', 'DEO - OBRA DEL SUR - otra'), r('r21', 'b.p3', 'OX-2', 'Consulta sin etiqueta')]);
  const lista = [{ pid: 'b.p1', nombre: '100022-HOSPITAL MODELO' }, { pid: 'b.p2', nombre: '100099-OBRA DEL SUR' }, { pid: 'b.p3', nombre: '100088-HOSPITAL DE OXAPAMPA' }];
  const O = M.gpOtroProyecto({ registro: reg }, lista);
  ok(O.map(x => x.r.ref + '=' + x.tag + '>' + (x.otro || '?')).join(' ') === 'HM-7=OBRA DEL SUR>b.p2 HM-8=OBRA DEL SUR>b.p2 HM-9=CANAL DEL VALLE>?' && O.every(x => x.propio === 'HOSPITAL MODELO' && x.k === 'b.p1|' + x.r.ref.toLowerCase()),
     'las de otro proyecto: las que nombran «OBRA DEL SUR» (un proyecto del portal) y «CANAL DEL VALLE» (no está en el portal) en un proyecto cuyas comunicaciones dicen «HOSPITAL MODELO»');
  ok(!O.some(x => ['HM-10', 'HM-11', 'OX-1', 'OX-2'].includes(x.r.ref)),
     '   no: un informe semanal, lo que empieza con otra unidad («GG - …»), ni un proyecto sin una forma propia de nombrar sus comunicaciones (no se juzga)');
  // el documento con lo decidido
  const doc = {}; for (const x of reg) doc['r:' + x.id] = Object.assign({}, x, { id: undefined });
  doc['ex:' + M.gpExId('b.p1', 'HM-7')] = { pid: 'b.p1', ref: 'HM-7', estado: 'excluida', proyecto: 'OBRA DEL SUR', otro: 'b.p2' };
  doc['ex:' + M.gpExId('b.p1', 'HM-9')] = { pid: 'b.p1', ref: 'hm-9', estado: 'propia' };
  const Dd = M.gpDocDe(doc);
  ok(Dd.registro.length === 12 && Dd.registroTodo.length === 13 && Dd.excluidos.map(x => x.ref).join() === 'HM-7' && Dd.excluidas.size === 2 && Dd.excluidas.get('b.p1|hm-9').estado === 'propia' && M.gpExId('b.p1', 'HM-7') === M.gpExId('b.p1', ' hm-7 '),
     'lo decidido: la excluida sale del registro (y de todo lo que se calcula con él); «de este proyecto» no; registroTodo las conserva');
  const O2 = M.gpOtroProyecto(Dd, lista);
  ok(O2.find(x => x.r.ref === 'HM-7').ex.estado === 'excluida' && O2.find(x => x.r.ref === 'HM-9').ex.estado === 'propia' && !O2.find(x => x.r.ref === 'HM-8').ex, '   y cada una con lo decidido (excluida, de este proyecto o por revisar)');
  const c = M.gpCandidatos([{ ref: 'HM-7', asunto: 'DEO - OBRA DEL SUR - Plan', tipo: '(ECC) Comunicación del Contratista', estadoAconex: 'Pendiente', fecha: '2026-10-01' }], 'b.p1', Dd, new Set(), 'excel');
  ok(c[0].dup && c[0].reg && c[0].reg.ref === 'HM-7', '   al importar de nuevo, la excluida sigue siendo «ya está en el registro» (no se vuelve a agregar)');
  const Dv = Object.assign({}, Dd, { cargas: { c1: { t: 1, archivo: 'a', archivoId: 'loc.a', reporte: { fecha: '2026-10-02', g: [['b.p1', 'Pendiente', 'T', ['HM-1', 'HM-7'], 'ECC'], ['b.p1', 'Vencido', 'T', ['HM-3', 'HM-9'], 'ECC']] } },
    c2: { t: 1, archivo: 'b', archivoId: 'loc.b', reporte: { fecha: '2026-10-09', g: [['b.p1', 'Pendiente', 'T', ['HM-4'], 'ECC'], ['b.p1', 'Vencido', 'T', ['HM-3', 'HM-7'], 'ECC'], ['b.p1', 'Respondido', 'T', ['HM-5'], 'ECC']] } } } });
  const EV = M.gpEvColumnas(Dv, 'b.p1'), SER = M.gpEvSeries(EV, 'abiertas', 'estado');
  ok(EV.cols.map(x => [...x.items.keys()].join('+')).join(' ') === 'b.p1|hm-1+b.p1|hm-3+b.p1|hm-9 b.p1|hm-4+b.p1|hm-3+b.p1|hm-5', 'la evolucion (y el avance) sin las excluidas');
  const set = (rp) => [...M.gpEvSet(EV, rp, SER)].sort().join();
  ok(set({ key: 'f:2026-10-09', ab: true }) === 'b.p1|hm-3,b.p1|hm-4' && set({ key: 'f:2026-10-09', e: 'Vencido' }) === 'b.p1|hm-3' && set({ key: 'f:2026-10-09' }) === 'b.p1|hm-3,b.p1|hm-4' &&
     M.gpEvTxt({ key: 'f:2026-10-09', e: 'Vencido' }) === 'vencidas · reporte del 09-oct-2026' && M.gpEvTxt({ key: 'f:2026-10-09', ab: true }) === 'abiertas · reporte del 09-oct-2026',
     '   lo que elige el avance: las abiertas de un reporte (aunque cuente «todo»), sus vencidas; en palabras');
  const ch = M.gpOtroCambios([{ r: reg[6], tag: 'OBRA DEL SUR', otro: 'b.p2', ex: null }, { r: reg[8], tag: 'X', ex: { id: 'xq' } }], 'excluida'), ch2 = M.gpOtroCambios([{ r: reg[8], ex: { id: 'xq' } }, { r: reg[7], ex: null }], '');
  ok(ch[0].clase === 'ex' && ch[0].id === M.gpExId('b.p1', 'HM-7') && ch[0].item.estado === 'excluida' && ch[0].item.otro === 'b.p2' && ch[1].id === 'xq' && ch2.length === 1 && ch2[0].item.borrado === true,
     '   los cambios para el servidor: excluir (un id estable por proyecto y numero) y volver a incluir (borrar lo decidido)');
  // el servidor
  const lim = GS.gsLimpia('ex', { pid: 'b.p1', ref: 'HM-7', estado: 'raro', proyecto: 'OBRA DEL SUR'.repeat(20), otro: 'b.p2', asunto: 'x' });
  ok(lim && lim.estado === 'excluida' && lim.proyecto.length === 120 && GS.gsLimpia('ex', { pid: 'b.p1' }) === null && GS.gsLimpia('ex', { pid: 'b.p1', ref: 'HM-9', estado: 'propia' }).estado === 'propia',
     'el servidor: lo decidido se guarda limpio (excluida o de este proyecto); sin proyecto o sin número, no');
  const sd = {}, ad = { admin: true, quien: 'Admin' }, er = { admin: false, quien: 'Erick' }, ot = { admin: false, quien: 'Otra persona' };
  const a1 = GS.gsAplica(sd, 'ex', 'xA', { pid: 'b.p1', ref: 'HM-7' }, er, 5), b1 = GS.gsAplica(sd, 'ex', 'xA', { borrado: true }, ot, 6), b2 = GS.gsAplica(sd, 'ex', 'xA', { borrado: true }, ad, 7);
  ok(a1.ok && a1.item.por === 'Erick' && b1.error === 'solo-autor' && b2.ok && sd['ex:xA'].borrado && GS.gsPublico({ 'ex:xB': { pid: 'b.p1', ref: 'Z', estado: 'excluida' } })['ex:xB'],
     '   la guarda un miembro; la deshace quien la decidió o el administrador; se entrega al navegador');
}

(async () => {
  console.log('--- 2. En un navegador ---');
  const datos = fs.mkdtempSync(path.join(os.tmpdir(), 'v451-')), puerto = 49000 + Math.floor(Math.random() * 400);
  fs.mkdirSync(path.join(datos, 'portal-forma'), { recursive: true }); fs.mkdirSync(path.join(datos, 'gestion'), { recursive: true });
  const PRO = [{ id: 'b.p1', nombre: '100022-HOSPITAL MODELO' }, { id: 'b.p2', nombre: '100099-OBRA DEL SUR' }];
  fs.writeFileSync(path.join(datos, 'portal-proyectos.json'), JSON.stringify({ proyectos: PRO.map(p => ({ id: p.id, nombre: p.nombre, hub: 'b.h', nube: 'ANIN' })) }));
  const HOY = new Date().toISOString().slice(0, 10);
  for (const p of PRO) { const filas = []; for (let i = 0; i < 4; i++) filas.push({ nombre: 'DOC-' + i + '.pdf', ruta: 'Proyecto/Doc', estado: 'Aprobado', flujoId: '', fPrim: M.gpSuma(HOY, -40 + i) + 'T10:00:00Z', fUlt: M.gpSuma(HOY, -5) + 'T10:00:00Z', quien: 'X', p: 0 });
    fs.writeFileSync(path.join(datos, 'portal-forma', p.id + '.json'), JSON.stringify({ DF: { filas, revs: [], proys: [{ id: p.id, nombre: p.nombre, hub: 'b.h' }], conEstado: true }, incid: [], flujos: [], hoy: HOY, fecha: HOY + 'T08:00:00Z', quien: 'Erick', hub: 'b.h', archivos: 4, incidencias: 0, completitud: { completo: true } })); }
  const CDS = 'CONSTRUCTORA DEL SUR S.A.', CON = 'CONSORCIO SUPERVISOR VALLE';
  const rec = (i, asunto, est, o) => Object.assign({ pid: 'b.p1', tipo: 'com', ref: 'HM-EC-CCom-0000' + String(i).padStart(2, '0'), asunto, de: 'Contratista', contrato: 'ECC', responde: 'ANIN', fecha: '2026-09-' + String(10 + i).padStart(2, '0'),
    vence: '2026-10-' + String(10 + i).padStart(2, '0'), estadoAconex: est, origen: 'excel', deNombre: 'Juan Pérez', deOrg: CDS, ctoNombre: '40.100 Contratista Principal Hospital Modelo', por: 'Erick', cuando: 1000 + i }, o || {});
  const doc = {
    'r:r1': rec(1, 'DEO - HOSPITAL MODELO - Consulta sobre acabados', 'Respondido'), 'r:r2': rec(2, 'DEO - HOSPITAL MODELO - Consulta sobre veredas', 'Pendiente'),
    'r:r3': rec(3, 'DEO - HOSPITAL MODELO - Evento por interferencias', 'Vencido'), 'r:r4': rec(4, 'DEO - HOSPITAL MODELO - Consulta sobre luminarias', 'Pendiente'),
    'r:r5': rec(5, 'DEO - HOSPITAL MODELO - Remisión de muestras', 'Respondido'), 'r:r6': rec(6, 'DEO - HOSPITAL MODELO - Consulta sobre ascensores', 'Pendiente'),
    'r:r7': rec(7, 'DEO - OBRA DEL SUR - Plan de inspección y pruebas', 'Vencido', { deOrg: CON }), 'r:r8': rec(8, 'Re: DEO - OBRA DEL SUR - Ficha de ventiladores', 'Pendiente', { deOrg: CON }),
    'r:r9': rec(9, 'DEO - CANAL DEL VALLE - Acta de coordinación', 'N/A', { deOrg: CON }), 'r:r10': rec(10, 'DEO - INFORME SEMANAL N°3 - avance de obra', 'Respondido'),
    'ca:caR1': { t: 2000, origen: 'excel', archivo: 'REPORTE_COM_HM-02102026.xlsx', archivoId: 'loc.0000000000000001', agregados: [], actualizados: [], ctos: [], pids: ['b.p1'], por: 'Erick', cuando: 2000,
      reporte: { fecha: '2026-10-02', filas: 5, g: [['b.p1', 'Pendiente', '(ECC) Comunicación del Contratista', ['HM-EC-CCom-000001', 'HM-EC-CCom-000002', 'HM-EC-CCom-000007'], 'ECC'], ['b.p1', 'Vencido', '(ECC) Comunicación del Contratista', ['HM-EC-CCom-000003', 'HM-EC-CCom-000009'], 'ECC']] } },
    'ca:caR2': { t: 2001, origen: 'excel', archivo: 'REPORTE_COM_HM-09102026.xlsx', archivoId: 'loc.0000000000000002', agregados: [], actualizados: [], ctos: [], pids: ['b.p1'], por: 'Erick', cuando: 2001,
      reporte: { fecha: '2026-10-09', filas: 5, g: [['b.p1', 'Pendiente', '(ECC) Comunicación del Contratista', ['HM-EC-CCom-000002', 'HM-EC-CCom-000004', 'HM-EC-CCom-000008'], 'ECC'], ['b.p1', 'Vencido', '(ECC) Comunicación del Contratista', ['HM-EC-CCom-000003', 'HM-EC-CCom-000007'], 'ECC']] } } };
  fs.writeFileSync(path.join(datos, 'gestion', 'gestion-portafolio.json'), JSON.stringify(doc));
  const BASE = 'http://127.0.0.1:' + puerto;
  const env = Object.assign({}, process.env, { PORT: String(puerto), DATOS_DIR: datos, HORA_CIERRE: '24', HORA_APERTURA: '0', ADMIN_USER: 'admin', ADMIN_PASS: 'clave-de-prueba', APS_API_BASE: 'http://127.0.0.1:1', PRUEBA_SESION: '1',
    SESSION_SECRET: 'secreto-de-sesion-de-prueba-v451' });
  delete env.GH_TOKEN; delete env.GH_REPO; delete env.VISOR_ACCESO;
  const envoltorio = path.join(process.cwd(), '_srv-prueba-v451.js');
  fs.writeFileSync(envoltorio, srv.replace("const API_BASE = 'https://developer.api.autodesk.com';", "const API_BASE = process.env.APS_API_BASE || 'https://developer.api.autodesk.com';"));
  const pr = cp.spawn(process.execPath, [envoltorio], { env, cwd: process.cwd() }); let log = ''; pr.stdout.on('data', t => { log += t; }); pr.stderr.on('data', t => { log += t; });
  const pide = (r) => new Promise((resv) => { const q = http.request({ host: '127.0.0.1', port: puerto, path: r, timeout: 4000 }, (x) => { x.resume(); x.on('end', () => resv(x.statusCode)); }); q.on('error', () => resv(0)); q.on('timeout', () => { q.destroy(); resv(0); }); q.end(); });
  let listo = false; for (let i = 0; i < 80 && !listo; i++) { await new Promise(r => setTimeout(r, 500)); listo = (await pide('/acceso')) === 200; }
  ok(listo, 'el servidor arranca');
  const XLS = path.join(datos, 'otro.xlsx');
  fs.writeFileSync(path.join(datos, 'conf.json'), JSON.stringify({ B: BASE, SAL: SALIDA, XLS }));
  fs.writeFileSync(path.join(datos, 'v.py'), String.raw`from playwright.sync_api import sync_playwright
import json,sys
C=json.load(open(sys.argv[1])); B=C["B"]; SAL=C["SAL"]
R={"err":[]}
def esp(pg, js, t=20000): pg.wait_for_function(js, timeout=t)
def clic(pg, sel):
  pg.click(sel); pg.wait_for_timeout(350)
AV=r"""(()=>{const c=document.querySelector('#gpCuerpo .gpAvance'); if(!c) return null; const k=[...c.querySelectorAll('.gpKpi')].map(x=>({t:x.querySelector('span').innerText, n:+x.querySelector('b').innerText, s:x.innerText.replace(/\s+/g,' '), on:x.classList.contains('on')}));
 return {k, ritmo:(c.querySelector('.gpAvRitmo')||{}).innerText||'', fin:[...c.querySelectorAll('svg text')].map(t=>t.textContent).filter(t=>/Llegaron:|Atendidas:|siguen abiertas|al inicio/.test(t)), pts:c.querySelectorAll('g[data-graf="gp-ava"][data-i="entra"]').length}})()"""
EVO=r"""(()=>{const c=document.querySelector('#gpCuerpo .gpEvo'); if(!c) return null; const o={}; for(const r of c.querySelectorAll('rect[data-graf="gp-evs"]')){ const k=r.getAttribute('data-k'); o[k]=(o[k]||0)+(+r.querySelector('title').textContent.replace(/ \(clic.*$/,'').split(': ').pop()); } return o})()"""
TABLA=r"""(()=>{const ts=[...document.querySelectorAll('#gpCuerpo table.gpT')]; const t=ts[ts.length-1]; const refs=t?[...t.querySelectorAll('tr')].slice(1).map(r=>(r.children[3]||{}).innerText||'').map(s=>s.trim()).filter(Boolean):[];
 const re=document.querySelector('#gpCuerpo [data-caja="gp-re"]'); return {refs, chip:[...document.querySelectorAll('#gpCuerpo .gpChip')].map(c=>c.innerText.replace(/\s+/g,' ')).join(' | '), aviso:(document.querySelector('#gpCuerpo .gpOtroAv')||{}).innerText||'',
  sumRe:re?[...re.querySelectorAll('g[data-graf] title')].map(x=>+x.textContent.split(': ').pop()).reduce((a,b)=>a+b,0):-1}})()"""
VENT=r"""(()=>{const w=document.getElementById('gpOtroVent'); if(!w) return null; return {sub:w.querySelector('.gpCab .gpSub').innerText, ver:w.querySelector('[data-gpov="ver"]').value, ops:[...w.querySelectorAll('[data-gpov="ver"] option')].map(o=>o.textContent),
 filas:[...w.querySelectorAll('table.gpT tr')].slice(1).map(r=>[...r.children].map(c=>c.innerText.replace(/\s+/g,' ').trim())), marc:[...w.querySelectorAll('input[data-gpovx]:not([data-gpovx="*"])')].map(i=>i.checked), msg:(w.querySelector('.gpAviso')||{}).innerText||'', hint:(w.querySelector('.gpHint')||{}).innerText||'', resize:getComputedStyle(w).resize}})()"""
with sync_playwright() as p:
  b=p.chromium.launch()
  ctx=b.new_context(viewport={"width":1600,"height":1000}, accept_downloads=True)
  ctx.request.post(B+"/api/acceso/admin", data={"usuario":"admin","clave":"clave-de-prueba"})
  ctx.request.post(B+"/api/__prueba/sesion-autodesk", data={"token":"tk-a","nombre":"Erick","portal":True})
  pg=ctx.new_page(); pg.on("pageerror", lambda x: R["err"].append(str(x)[:300]))
  pg.goto(B+"/portal.html")
  esp(pg, "typeof gpAbre==='function' && PO.rolLeido===true && PO.portCarga && PO.portCarga.hechos===2", 60000)
  pg.click("#pGestion"); pg.wait_for_selector("#gpVentana table.gpT", timeout=30000)
  pg.click("[data-gpt='registro']"); pg.wait_for_timeout(400); pg.evaluate("GP.reg.verRep='todo'; gpPinta()")   # (v1.452: todo el registro, como antes)
  pg.select_option("#gpCuerpo [data-gpf='regPid']", "b.p1"); pg.wait_for_timeout(500)
  R["t0"]=pg.evaluate(TABLA); R["av0"]=pg.evaluate(AV); R["evo0"]=pg.evaluate(EVO)
  try:
    pg.locator("#gpCuerpo .gpAvance").screenshot(path=SAL+"/v1.451-avance-de-las-comunicaciones.png")
  except Exception as e:
    R["cap1"]=str(e)
  # la ventana de las de otro proyecto
  clic(pg, "#gpCuerpo .gpOtroAv [data-gpa='regOtro']")
  R["v0"]=pg.evaluate(VENT)
  try:
    pg.locator("#gpOtroVent").screenshot(path=SAL+"/v1.451-comunicaciones-de-otro-proyecto.png")
  except Exception as e:
    R["cap2"]=str(e)
  with pg.expect_download() as d:
    pg.click("#gpOtroVent [data-gpov='excel']")
  R["xlsNombre"]=d.value.suggested_filename; d.value.save_as(C["XLS"])
  clic(pg, "#gpOtroVent [data-gpov='excluir']"); pg.wait_for_timeout(500)
  R["v1"]=pg.evaluate(VENT); R["t1"]=pg.evaluate(TABLA); R["av1"]=pg.evaluate(AV); R["evo1"]=pg.evaluate(EVO)
  R["ex1"]=pg.evaluate("Object.entries(GP.doc).filter(([k,v])=>/^ex:/.test(k)&&v&&!v.borrado).map(([k,v])=>v.ref+':'+v.estado+':'+v.proyecto+':'+(v.otro||'')+':'+v.por).sort()")
  # volver a incluir una (la del canal) y dejarla como de este proyecto
  pg.select_option("#gpOtroVent [data-gpov='ver']", "excluidas"); pg.wait_for_timeout(300)
  pg.click("#gpOtroVent input[data-gpovx='*']"); pg.wait_for_timeout(200); pg.click("#gpOtroVent input[data-gpovx='*']"); pg.wait_for_timeout(200)
  pg.click("#gpOtroVent input[data-gpovx='b.p1|hm-ec-ccom-000009']"); pg.wait_for_timeout(200)
  clic(pg, "#gpOtroVent [data-gpov='revisar']"); pg.wait_for_timeout(400)
  R["v2"]=pg.evaluate(VENT); R["t2"]=pg.evaluate(TABLA)
  pg.select_option("#gpOtroVent [data-gpov='ver']", "revisar"); pg.wait_for_timeout(300)
  clic(pg, "#gpOtroVent [data-gpov='propia']"); pg.wait_for_timeout(400)
  R["v3"]=pg.evaluate(VENT); R["t3"]=pg.evaluate(TABLA)
  pg.click("#gpOtroVent [data-gpm='x']"); pg.wait_for_timeout(200)
  # excluir a mano desde el formulario (una que no nombra otro proyecto)
  pg.click("[data-gpa='regEdita|r6']"); pg.wait_for_selector(".gpModal #gpF_ref", timeout=5000)
  R["formBot"]=pg.evaluate("[...document.querySelectorAll('.gpModal .gpMp button')].map(b=>b.innerText)")
  pg.click(".gpModal .gpMp button:has-text('Excluir: es de otro proyecto')"); esp(pg, "!document.querySelector('.gpModal')", 10000); pg.wait_for_timeout(400)
  R["t4"]=pg.evaluate(TABLA)
  clic(pg, "#gpCuerpo .gpChip [data-gpa='regOtro']")
  pg.select_option("#gpOtroVent [data-gpov='ver']", "excluidas"); pg.wait_for_timeout(300)
  R["v4"]=pg.evaluate(VENT)
  pg.click("#gpOtroVent [data-gpm='x']"); pg.wait_for_timeout(200)
  # el avance: los numeros eligen
  clic(pg, "#gpCuerpo .gpAvance .gpKpi[data-i='Vencido']")
  R["t5"]=pg.evaluate(TABLA); R["av5"]=pg.evaluate(AV)
  clic(pg, "#gpCuerpo .gpAvance .gpKpi[data-i='Vencido']")
  clic(pg, "#gpCuerpo .gpAvance .gpKpi[data-i='entra']")
  R["t6"]=pg.evaluate(TABLA)
  clic(pg, "#gpCuerpo [data-gpa='regQuita']")
  # un punto de la linea de las atendidas
  clic(pg, "#gpCuerpo .gpAvance g[data-graf='gp-ava'][data-i='sale'][data-k='f:2026-10-09']")
  R["t7"]=pg.evaluate(TABLA)
  clic(pg, "#gpCuerpo [data-gpa='regQuita']")
  # se agranda y en grande tambien filtra
  clic(pg, "#gpCuerpo [data-zoom='gp-av']")
  R["zoom"]=pg.evaluate("(()=>{const z=document.getElementById('gpZoom'); return z?{t:z.querySelector('.gpCab b').innerText, k:z.querySelectorAll('.gpKpi').length, resize:getComputedStyle(z).resize}:null})()")
  clic(pg, "#gpZoom .gpKpi[data-i='ab']")
  R["zoomT"]=pg.evaluate(TABLA)
  pg.click("#gpZoom [data-gpm='x']"); pg.wait_for_timeout(200)
  clic(pg, "#gpCuerpo [data-gpa='regQuita']")
  pg.evaluate("gpCierra()"); pg.wait_for_timeout(300)
  # dentro de un proyecto: «Aconex» → «Registro ACONEX»
  pg.click(".pCard[data-pk='b.p1']"); pg.wait_for_timeout(1200); pg.click("#pPortVer")
  esp(pg, "PO.sel==='b.p1' && !!document.querySelector('#pTabCont .pests [data-pest=\"ax\"]')", 60000); pg.wait_for_timeout(800)
  pg.click("#pTabCont .pests [data-pest='ax']"); pg.wait_for_selector("#pAconexCasa #gpVentana.gpDock table.gpT", timeout=30000); pg.wait_for_timeout(500)
  R["dock"]=pg.evaluate("(()=>{const c=document.querySelector('#pAconexCasa .gpAvance'); return c?[...c.querySelectorAll('.gpKpi b')].map(b=>+b.innerText):null})()")
  b.close()
print(json.dumps(R))
`);
  const salida = await new Promise((resv) => { const pp = cp.spawn('python3', [path.join(datos, 'v.py'), path.join(datos, 'conf.json')]); let so = '', se = ''; pp.stdout.on('data', t => { so += t; }); pp.stderr.on('data', t => { se += t; }); pp.on('close', () => resv({ so, se })); });
  let B = null; try { B = JSON.parse(salida.so.trim().split('\n').pop()); } catch (e) { B = null; }
  pr.kill(); try { fs.unlinkSync(envoltorio); } catch (e) {}
  if (B && process.env.V451_DEPURA) fs.writeFileSync(process.env.V451_DEPURA, JSON.stringify(B, null, 1));
  if (!B) { ok(false, 'el registro se abrio en el navegador'); console.log(salida.se.slice(-3000), log.slice(-1500)); }
  else {
    const R7 = 'HM-EC-CCom-000007', R8 = 'HM-EC-CCom-000008', R9 = 'HM-EC-CCom-000009';
    ok(!B.err.length, 'sin errores de JavaScript' + (B.err.length ? ': ' + B.err.join(' | ') : ''));
    ok(/3 comunicación\(es\) parecen de otro proyecto: su asunto nombra «OBRA DEL SUR» \(2\), «CANAL DEL VALLE» \(1\), y las de este proyecto dicen «HOSPITAL MODELO»/.test(B.t0.aviso) && B.t0.refs.length === 10,
       'el aviso: 3 comunicaciones parecen de otro proyecto (nombran «OBRA DEL SUR» y «CANAL DEL VALLE»; las del proyecto dicen «HOSPITAL MODELO»); mientras tanto cuentan (10 en la tabla)');
    const k0 = B.av0.k;
    ok(k0.map(x => x.n).join() === '5,2,2,2' && /igual que en el anterior/.test(k0[0].s) && /En el último reporte llegaron 2 y se atendieron 2: se atiende casi lo mismo que llega/.test(B.av0.ritmo) && B.av0.fin.join('|') === 'Llegaron: 7|Atendidas: 2|↕ 5 siguen abiertas|5 al inicio' &&
       B.evo0['f:2026-10-02'] === 5 && B.evo0['f:2026-10-09'] === 5,
       'el avance antes de excluir: 5 abiertas, 2 vencidas, llegaron 2, se atendieron 2; las dos líneas (7 llegaron, 2 atendidas, 5 siguen abiertas, 5 al inicio)');
    const v0 = B.v0;
    ok(v0 && v0.filas.length === 3 && v0.marc.every(Boolean) && v0.ops.join('|') === 'Por revisar (3)|Excluidas (0)|De este proyecto (0)|Todas (3)' && v0.resize !== 'none' &&
       /es de 100099-OBRA DEL SUR/.test(v0.filas.find(f => f[1] === R7)[4]) && /«DEO - OBRA DEL SUR - …» en un proyecto cuyas comunicaciones dicen «DEO - HOSPITAL MODELO - …»/.test(v0.hint),
       'la ventana (se mueve y se agranda): las 3, marcadas; «OBRA DEL SUR» es de ese proyecto del portal');
    ok(/^COMUNICACIONES_DE_OTRO_PROYECTO_100022-HOSPITAL-MODELO_\d{8}\.xlsx$/.test(B.xlsNombre || ''), '   «Exportar a Excel»: la lista para pedir la corrección en Aconex (' + B.xlsNombre + ')');
    const t1 = B.t1, k1 = B.av1.k;
    ok(!t1.aviso && /3 excluida\(s\) por ser de otro proyecto/.test(t1.chip) && t1.refs.length === 7 && ![R7, R8, R9].some(r => t1.refs.includes(r)) && t1.sumRe === 7 && /3 comunicación\(es\) excluida\(s\)/.test(B.v1.msg),
       'excluirlas: la tabla y los demás gráficos sin ellas (7), el aviso se va y queda «3 excluida(s)»');
    ok(k1.map(x => x.n).join() === '3,1,1,1' && B.evo1['f:2026-10-02'] === 3 && B.evo1['f:2026-10-09'] === 3 && B.av1.fin.join('|') === 'Llegaron: 4|Atendidas: 1|↕ 3 siguen abiertas|3 al inicio',
       '   la evolución y el avance también: 3 abiertas, 1 vencida, llegó 1, se atendió 1');
    ok(B.ex1.join() === [R7 + ':excluida:OBRA DEL SUR:b.p2:Erick', R8 + ':excluida:OBRA DEL SUR:b.p2:Erick', R9 + ':excluida:CANAL DEL VALLE::Erick'].join(), '   se guarda en el servidor: cada una con el proyecto que nombra y quién la excluyó');
    ok(B.t2.refs.includes(R9) && B.t2.refs.length === 8 && /1 comunicación\(es\) parecen de otro proyecto/.test(B.t2.aviso) && /2 excluida\(s\)/.test(B.t2.chip), 'volver a incluir (la del canal): vuelve a contar y queda por revisar');
    ok(!B.t3.aviso && B.t3.refs.includes(R9) && B.v3.ops.join('|') === 'Por revisar (0)|Excluidas (2)|De este proyecto (1)|Todas (3)', '   «Son de este proyecto»: cuenta y ya no se propone');
    ok(B.formBot.includes('Excluir: es de otro proyecto') && !B.t4.refs.includes('HM-EC-CCom-000006') && /3 excluida\(s\)/.test(B.t4.chip) && B.v4.filas.some(f => f[1] === 'HM-EC-CCom-000006' && /excluida a mano/.test(f[4])),
       'excluir a mano desde el formulario de un registro: sale de los conteos y aparece en la ventana como «excluida a mano»');
    ok(B.t5.refs.join() === 'HM-EC-CCom-000003' && /evolución: vencidas · reporte del 09-oct-2026/.test(B.t5.chip) && B.av5.k[1].on, 'el avance: clic en «Vencidas»: la tabla y los gráficos con las vencidas del último reporte');
    ok(B.t6.refs.join() === 'HM-EC-CCom-000004' && /abiertas que entraron · reporte del 09-oct-2026/.test(B.t6.chip), '   en «Llegaron»: las que llegaron');
    ok(B.t7.refs.slice().sort().join() === 'HM-EC-CCom-000001,' + R9 && /abiertas que salieron · reporte del 09-oct-2026/.test(B.t7.chip), '   en un punto de la línea de las atendidas: las que se atendieron en ese reporte (también la del canal, que quedó como de este proyecto)');
    ok(B.zoom && /Avance de las comunicaciones del document control/.test(B.zoom.t) && B.zoom.k === 4 && B.zoom.resize !== 'none' && B.zoomT.refs.slice().sort().join() === 'HM-EC-CCom-000002,HM-EC-CCom-000003,HM-EC-CCom-000004',
       'se agranda (ventana que se mueve y cambia de tamaño) y en grande también filtra (las abiertas del último reporte)');
    ok(Array.isArray(B.dock) && B.dock.join() === '3,1,1,2', 'dentro de un proyecto («Aconex» → «Registro ACONEX») el avance también está, sin las excluidas');
    ok(!B.cap1 && !B.cap2 && fs.existsSync(path.join(SALIDA, 'v1.451-avance-de-las-comunicaciones.png')) && fs.existsSync(path.join(SALIDA, 'v1.451-comunicaciones-de-otro-proyecto.png')), 'capturas: v1.451-avance-de-las-comunicaciones.png y v1.451-comunicaciones-de-otro-proyecto.png');
    // el Excel exportado
    let filasX = []; try { const wb = X.read(fs.readFileSync(XLS)); filasX = X.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1 }); } catch (e) { filasX = []; }
    ok(filasX.length === 4 && filasX[0].join('|') === 'No. de correo|Asunto|Contrato en Aconex|De|De organización|Para|Para organización|Enviado|Estado en Aconex|El asunto nombra|Proyecto en el registro|Situación' &&
       filasX.slice(1).map(f => f[0] + '>' + f[9]).sort().join() === [R7 + '>OBRA DEL SUR', R8 + '>OBRA DEL SUR', R9 + '>CANAL DEL VALLE'].join() && filasX.slice(1).every(f => f[11] === 'Por revisar' && f[2] === '40.100 Contratista Principal Hospital Modelo'),
       '   el Excel: número, asunto, contrato con que se envió, quién, el proyecto que nombra y su situación');
  }
  fs.rmSync(datos, { recursive: true, force: true });
  if (fallos) { console.log('\n== ' + fallos + ' FALLOS =='); process.exit(1); }
  console.log('\n== v1.451 EN ORDEN ==');
})().catch(e => { console.log('FALLO (excepcion): ' + (e && e.stack || e)); process.exit(1); });
