/*
 * Visor BIM federado - servidor minimo
 *
 * Su unica funcion es: (1) manejar el inicio de sesion con la cuenta de
 * Autodesk, (2) entregar al navegador un token de solo lectura, y (3) servir
 * la pagina. El modelo NUNCA pasa por aqui: la geometria y las propiedades
 * viajan directamente de Autodesk al navegador del usuario.
 */
const express = require('express');
const compression = require('compression');
const cookieParser = require('cookie-parser');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 8080;
const CLIENT_ID = process.env.APS_CLIENT_ID;
const CLIENT_SECRET = process.env.APS_CLIENT_SECRET;
const CALLBACK_URL = process.env.APS_CALLBACK_URL;
const SESSION_SECRET = process.env.SESSION_SECRET || 'cambia-esto';

/*
 * Permisos solicitados.
 *
 * offline_access es el que faltaba: sin el, Autodesk entrega un token que dura
 * una hora y no hay forma de renovarlo, asi que al volver despues de un rato el
 * visor se quedaba sin token y ya no podia federar mas modelos.
 */
const SCOPES = ['data:read', 'data:write', 'data:create',   // v1.99: el storage de la miniatura lo exige
                'viewables:read', 'account:read',
                'user:read', 'offline_access'];
const AUTH_BASE = 'https://developer.api.autodesk.com/authentication/v2';
const API_BASE = 'https://developer.api.autodesk.com';

if (!CLIENT_ID || !CLIENT_SECRET || !CALLBACK_URL) {
  console.error('FALTA CONFIGURACION: define APS_CLIENT_ID, APS_CLIENT_SECRET y APS_CALLBACK_URL.');
}

const app = express();
app.set('trust proxy', 1);         // Render entrega por HTTPS a traves de su proxy
app.use(cookieParser());

/* ----------------------------------------------------------------------------
 * v1.130: CANDADOS.
 * (1) Cabeceras de seguridad en TODA respuesta. Sin CSP a proposito: la app
 *     usa estilos en linea y carga el visor desde el CDN de Autodesk; una CSP
 *     estricta es un proyecto propio y una laxa es teatro.
 * (2) Freno de intentos por IP en las rutas de acceso y login (mas estricto
 *     donde se prueban claves).
 * (3) La cookie de sesion viaja httpOnly + sameSite + secure (ver opciones).
 * (4) Los ESTATICOS solo se entregan con sesion (ver protegeEstaticos).
 */
app.use((req, res, next) => {
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('X-Frame-Options', 'SAMEORIGIN');
  res.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  // v1.240: LA CAUSA RAIZ de todas las vueltas del microfono. Esta cabecera
  // de endurecimiento decia microphone=() —prohibido para todos, siempre— y
  // NINGUN permiso de Edge ni de Windows puede vencerla: por eso el
  // diagnostico daba permiso:'denied' con todas las capas en verde.
  // microphone=(self) permite el dictado SOLO en esta misma pagina; camara
  // y geolocalizacion siguen cerradas.
  res.set('Permissions-Policy', 'camera=(), microphone=(self), geolocation=()');
  res.set('Cross-Origin-Resource-Policy', 'same-origin');
  res.set('X-Robots-Tag', 'noindex');
  if (req.secure) res.set('Strict-Transport-Security', 'max-age=15552000');
  next();
});

/*
 * v1.143: GUARDADO ATOMICO. Antes se escribia directo sobre el archivo bueno:
 * si el proceso muere a medio escribir (Render redespliega cuando quiere), el
 * JSON queda truncado y al arrancar no se puede leer — se pierde el dato
 * entero, no la ultima linea. Ahora se escribe a un temporal y se renombra
 * encima, que en el mismo disco es atomico: o esta el viejo o esta el nuevo,
 * nunca la mitad. Mejor esfuerzo: si falla, se avisa y la vida sigue.
 */
function guardaJson(ruta, datos) {
  const fsx = require('fs');
  const tmp = ruta + '.tmp';
  try {
    fsx.writeFileSync(tmp, JSON.stringify(datos));
    fsx.renameSync(tmp, ruta);
    return true;
  } catch (e) {
    console.warn('[disco] no se pudo guardar ' + ruta + ': ' + (e.message || e));
    try { fsx.unlinkSync(tmp); } catch (e2) {}
    return false;
  }
}

/*
 * v1.422 — LO GRANDE SE ESCRIBE POR TROZOS. guardaJson arma el texto ENTERO (JSON.stringify) y despues su copia en bytes: con
 * el analisis del portal de IREN Sur (unos 80 MB de JSON) eso eran dos copias de 80 MB a la vez, encima de los datos que se
 * acababan de leer, en la instancia de 512 MB. Aqui se recorren los objetos de arriba y los arreglos, y cada pieza chica (una
 * fila, una incidencia) se convierte sola y se escribe en tandas de ~1 MB a un temporal, que se renombra encima (atomico, como
 * guardaJson). El resultado es EXACTAMENTE el texto de JSON.stringify (las baterias lo comparan byte a byte).
 */
function guardaJsonPorTrozos(ruta, datos) {
  const fsx = require('fs');
  const tmp = ruta + '.tmp';
  let fd = null;
  try {
    fd = fsx.openSync(tmp, 'w');
    let tanda = [], largo = 0;
    const escribe = (t) => { tanda.push(t); largo += t.length; if (largo >= 1048576) { fsx.writeFileSync(fd, tanda.join('')); tanda = []; largo = 0; } };   // (writeFileSync con fd: escribe TODO o lanza)
    const hoja = (v) => { const t = JSON.stringify(v); return t === undefined ? 'null' : t; };   // (en un arreglo, lo que JSON.stringify no escribe va como null)
    const pieza = (v, hondo, yaJson) => {
      if (!yaJson && v && typeof v === 'object' && typeof v.toJSON === 'function') v = v.toJSON('');
      if (Array.isArray(v)) { escribe('['); for (let i = 0; i < v.length; i++) { if (i) escribe(','); escribe(hoja(v[i])); } escribe(']'); return; }
      if (v && typeof v === 'object' && hondo < 3 && Object.prototype.toString.call(v) === '[object Object]') {   // (solo objetos comunes; lo demas, como JSON.stringify)
        escribe('{'); let primero = true;
        for (const k of Object.keys(v)) {
          let x = v[k];
          if (x && typeof x === 'object' && typeof x.toJSON === 'function') x = x.toJSON(k);
          if (x === undefined || typeof x === 'function' || typeof x === 'symbol') continue;
          escribe((primero ? '' : ',') + JSON.stringify(k) + ':'); primero = false;
          pieza(x, hondo + 1, true);
        }
        escribe('}'); return;
      }
      escribe(hoja(v));
    };
    pieza(datos, 0);
    if (tanda.length) fsx.writeFileSync(fd, tanda.join(''));
    fsx.closeSync(fd); fd = null;
    fsx.renameSync(tmp, ruta);
    return true;
  } catch (e) {
    console.warn('[disco] no se pudo guardar ' + ruta + ': ' + (e.message || e));
    try { if (fd !== null) fsx.closeSync(fd); } catch (e2) {}
    try { fsx.unlinkSync(tmp); } catch (e2) {}
    return false;
  }
}

/** Ventana deslizante por clave: true si YA se paso del tope. Pura. */
function tocaLimite(reg, clave, ahora, max, ventanaMs) {
  const lista = (reg.get(clave) || []).filter((t) => ahora - t < ventanaMs);
  const bloqueado = lista.length >= max;
  if (!bloqueado) lista.push(ahora);
  reg.set(clave, lista);
  return bloqueado;
}

const LIMITES = new Map();

/*
 * v1.143: EL LIMITADOR, POR PERSONA Y NO POR RED.
 *
 * Contaba por IP. Con veinte personas saliendo por el NAT de la entidad, esa
 * es UNA sola cubeta: doce intentos de clave en diez minutos se agotan entre
 * todos un lunes por la manana y el resto ve "demasiados intentos" sin haber
 * hecho nada. Ahora hay dos cubetas:
 *
 *   - FINA, la que de verdad frena: por usuario si ya hay sesion, y si no por
 *     NAVEGADOR (cookie 'vbimcid', puesta la primera vez). Veinte equipos
 *     detras de una IP = veinte cubetas.
 *   - GRUESA, la que sigue cuidando de un ataque: por IP, con un tope amplio
 *     (por defecto 15x el fino) para que una sola maquina no martille.
 *
 * Una cookie se puede borrar para intentar burlar la cubeta fina; para eso
 * esta la gruesa, que no depende del cliente.
 */
const COOKIE_CID = 'vbimcid';

/** Identidad para limitar: usuario de sesion, o navegador, o la IP. Pura. */
function claveLimite(rotulo, usuario, cid, ip) {
  const quien = usuario ? 'u:' + usuario : (cid ? 'n:' + cid : 'ip:' + (ip || '?'));
  return rotulo + '|' + quien;
}

/** Lee (o siembra) el identificador de navegador. No identifica a la persona:
 *  es un numero al azar para separar cubetas entre equipos de una misma red. */
function idNavegador(req, res) {
  let cid = req.cookies && req.cookies[COOKIE_CID];
  if (!cid || !/^[a-z0-9]{8,32}$/.test(cid)) {
    cid = Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
    try {
      res.cookie(COOKIE_CID, cid, { httpOnly: true, sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production', maxAge: 365 * 86400000 });
    } catch (e) {}
  }
  return cid;
}

function limita(max, ventanaMs, rotulo, opciones) {
  const maxIp = (opciones && opciones.maxIp) || Math.max(100, max * 15);
  return (req, res, next) => {
    const ahora = Date.now();
    const usuario = (req.session && (req.session.email || req.session.userId)) || '';
    const cid = idNavegador(req, res);
    const fina = claveLimite(rotulo, usuario, cid, req.ip);
    const gruesa = rotulo + '|red|' + (req.ip || '?');
    const topoFina = tocaLimite(LIMITES, fina, ahora, max, ventanaMs);
    const topoRed = tocaLimite(LIMITES, gruesa, ahora, maxIp, ventanaMs);
    if (topoFina || topoRed) {
      console.warn('[limite] ' + (topoFina ? fina : gruesa) + ' paso de ' +
                   (topoFina ? max : maxIp) + ' en ' +
                   Math.round(ventanaMs / 60000) + ' min');
      return res.status(429).json({ error: 'demasiados-intentos',
        mensaje: topoFina
          ? 'Demasiados intentos desde este equipo: espera unos minutos.'
          : 'Demasiados intentos desde tu red: espera unos minutos.' });
    }
    next();
  };
}

/* ----------------------------------------------------------------------------
 * Sesion en cookie cifrada
 *
 * Antes la sesion vivia en la memoria del servidor (express-session). En Render
 * eso no aguanta: el plan gratuito duerme el servicio tras un rato sin visitas y
 * cada despliegue arranca un proceso nuevo, asi que al volver TODOS estaban
 * deslogueados aunque su cookie siguiera ahi. De ahi venia el "no me deja
 * federar mas modelos" despues de 20 minutos.
 *
 * Ahora la sesion viaja cifrada (AES-256-GCM) en la cookie del navegador, con lo
 * que sobrevive a reinicios, despliegues y despertares. En la cookie NO va el
 * token de acceso —seria enorme y caduca en una hora— sino el de renovacion; el
 * de acceso se guarda en memoria y, si el proceso se reinicio, se vuelve a pedir
 * solo con el de renovacion.
 */
const CLAVE_SESION = crypto.scryptSync(SESSION_SECRET, 'visor-bim-anin', 32);
const COOKIE = 'vb';
const COOKIE_TROZOS = 6;
const COOKIE_TAM = 3500;
const SESION_DIAS = 14;            // lo que dura el token de renovacion de APS

function cifra(obj) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', CLAVE_SESION, iv);
  const d = Buffer.concat([c.update(JSON.stringify(obj), 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), d]).toString('base64url');
}

function descifra(txt) {
  try {
    const b = Buffer.from(txt, 'base64url');
    const d = crypto.createDecipheriv('aes-256-gcm', CLAVE_SESION, b.subarray(0, 12));
    d.setAuthTag(b.subarray(12, 28));
    return JSON.parse(Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8'));
  } catch (e) { return null; }     // secreto cambiado o cookie manipulada
}

app.use((req, res, next) => {
  let txt = '';
  for (let i = 0; i < COOKIE_TROZOS; i++) {
    const v = req.cookies[COOKIE + i];
    if (!v) break;
    txt += v;
  }
  const datos = (txt && descifra(txt)) || {};
  req.session = datos;
  const antes = JSON.stringify(datos);
  let guardada = false;

  Object.defineProperty(req.session, 'destroy', {
    enumerable: false,
    value: (cb) => {
      for (const k of Object.keys(req.session)) delete req.session[k];
      if (cb) cb();
    },
  });

  const opciones = {
    // v1.130: la cookie no se lee desde JS (httpOnly), no viaja en peticiones
    // cross-site (sameSite) y solo por HTTPS cuando lo hay (secure) — en
    // local, por http, sigue funcionando.
    httpOnly: true,
    sameSite: 'lax',
    secure: req.secure || req.headers['x-forwarded-proto'] === 'https',
    path: '/',
  };

  function guardar() {
    if (guardada) return;
    guardada = true;
    const ahora = JSON.stringify(req.session);
    if (ahora === antes) return;                 // nada que escribir
    const vacia = ahora === '{}';
    const txt2 = vacia ? '' : cifra(req.session);
    for (let i = 0; i < COOKIE_TROZOS; i++) {
      const trozo = txt2.slice(i * COOKIE_TAM, (i + 1) * COOKIE_TAM);
      if (trozo) res.cookie(COOKIE + i, trozo, { ...opciones, maxAge: SESION_DIAS * 86400000 });
      else if (req.cookies[COOKIE + i]) res.clearCookie(COOKIE + i, opciones);
    }
  }

  const wh = res.writeHead;
  res.writeHead = function (...a) { try { guardar(); } catch (e) {} return wh.apply(this, a); };
  next();
});

app.use(express.json({ limit: '25mb' }));   // debe ir antes de la puerta: el formulario manda JSON

// ---------- Puerta de entrada ----------

/*
 * SOLO LICENCIAS DEL EQUIPO.
 *
 * El visor es de la Subdireccion de Estudios (DEO) y sus licencias de A.Forma
 * empiezan por "deo" (deo_247@anin.gob.pe y compania). Cualquier otra se
 * rechaza en la puerta, ANTES de generar ningun codigo y antes de molestar al
 * administrador con una solicitud que iba a rechazar igual.
 *
 * Se compara sin espacios y en minusculas, para que "DEO_247@..." o
 * " deo_15@..." entren igual que la forma canonica.
 */
const PREFIJO_LICENCIA = (process.env.PREFIJO_LICENCIA || 'deo').toLowerCase();

/*
 * DOMINIOS INVITADOS.
 *
 * Ademas de las licencias de la DEO entran los consultores externos por su
 * dominio de correo. Se compara el DOMINIO entero tras la arroba, no un simple
 * "termina en": si valiera lo segundo, "arup.com.algo-malicioso.net" pasaria
 * el filtro, y un correo de "noarup.com" tambien. La lista se amplia con
 * DOMINIOS_INVITADOS separando por comas, sin tocar codigo.
 */
const DOMINIOS_INVITADOS = String(process.env.DOMINIOS_INVITADOS || 'arup.com')
  .toLowerCase().split(',').map(x => x.trim().replace(/^@/, '')).filter(Boolean);

function licenciaPermitida(correo) {
  const c = String(correo || '').trim().toLowerCase();
  if (!c) return false;
  if (c.startsWith(PREFIJO_LICENCIA)) return true;
  const i = c.lastIndexOf('@');
  if (i < 1) return false;                       // sin arroba (o empezando por ella)
  const dominio = c.slice(i + 1);
  return DOMINIOS_INVITADOS.includes(dominio);
}

/*
 * v1.275 — VISITANTES DE CUALQUIER DOMINIO (a pedido: el contratista no tiene
 * licencia de ANIN). La tarjeta de VISITANTE admite cualquier correo; la de
 * MIEMBRO sigue con la regla de siempre (DEO y dominios invitados). El
 * visitante solo entra al visor (v1.273). Por seguridad, el visitante EXTERNO
 * (fuera de esa regla) no entra solo a los 5 minutos: lo aprueba el
 * administrador en "Solicitudes de acceso".
 */
function correoValido(c) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(c || '').trim()); }

const MSG_LICENCIA = 'Licencia no permitida. El visor admite las licencias de la ' +
  'Subdireccion de Estudios (las que empiezan por "' + PREFIJO_LICENCIA.toUpperCase() +
  '")' + (DOMINIOS_INVITADOS.length
    ? ' y las de ' + DOMINIOS_INVITADOS.map(d => '@' + d).join(', ')
    : '') + '. Si crees que es un error, consulta con el administrador.';

// v1.130: freno de fuerza bruta — 12 intentos de clave por IP cada 10 min.
/*
 * v1.144: RUTAS RESERVADAS AL ADMINISTRADOR.
 *
 * Los modulos pesados (censo de Docs, flujos e incidencias, Aconex) y los
 * diagnosticos quedan cerrados para los miembros. Se cierra AQUI, en el
 * servidor, porque esconder un boton no es seguridad: quien conozca la URL
 * la llamaria igual, y un censo por persona multiplica las llamadas a
 * Autodesk para todos. El visor ademas veta los botones, pero eso es
 * comodidad, no proteccion.
 */
function soloAdmin(req, res, next) {
  if (req.session && req.session.admin) return next();
  return res.status(403).json({ error: 'solo-admin',
    mensaje: 'Este modulo esta reservado al administrador.' });
}
// v1.146: /api/docforma queda ABIERTO a cualquier miembro (Documentacion en
// Forma y Flujos de trabajo e incidencias). Sigue protegido por requireAuth
// en cada ruta y por el censo compartido por proyecto de la v1.143.
app.use(['/api/aconex'], soloAdmin);

app.use(['/api/acceso/entrar', '/api/acceso/admin'], limita(12, 600000, 'claves'));
app.use('/api/acceso', limita(60, 600000, 'acceso'));
app.use('/api/auth', limita(30, 600000, 'auth'));
/*
 * v1.404 — QUIEN ERES (Y LO QUE DEPENDE DE ESO) NO SE GUARDA EN EL NAVEGADOR. Al volver "Atras", el navegador reusa sin
 * preguntar lo que guardo al abrir esa pagina; en un equipo compartido eso era lo de la persona ANTERIOR: quien eres (el
 * visor de un visitante se armaba como el del miembro), su token, su marca de agua, sus centros de Autodesk. Estas
 * respuestas, pequenas, se piden siempre de nuevo. (No todo /api: el indice de un modelo o los ajustes pesan MB y el
 * navegador los revalida sin volver a bajarlos; con "no-store" se bajarian enteros cada vez.)
 */
const SIN_GUARDAR = new Set(['/api/whoami', '/api/acceso/soy', '/api/acceso/quien', '/api/acceso/marca', '/api/auth/token', '/api/auth/quien', '/api/hubs']);
app.use((req, res, next) => { if (SIN_GUARDAR.has(String(req.path || '').toLowerCase().replace(/\/+$/, ''))) res.set('Cache-Control', 'no-store'); next(); });

app.post('/api/acceso/solicitar', async (req, res) => {
  const { nombre, correo, motivo } = req.body || {};
  const tipoSol = ((req.body || {}).tipo === 'visitante') ? 'visitante' : 'miembro';   // v1.217
  if (!nombre || !correo) return res.status(400).json({ error: 'faltan-datos' });

  // Licencia ajena: fuera antes que nada, sin generar codigo ni avisar a nadie.
  // v1.275: salvo el VISITANTE, que puede venir de cualquier dominio (con un correo valido).
  const externo = tipoSol === 'visitante' && !licenciaPermitida(correo);
  if (!licenciaPermitida(correo) && !externo) {
    return res.status(403).json({ error: 'licencia-no-permitida', mensaje: MSG_LICENCIA });
  }
  if (externo && !correoValido(correo)) {
    return res.status(400).json({ error: 'correo-invalido',
      mensaje: 'Escribe un correo valido (nombre@empresa.com): sera tu usuario de entrada.' });
  }

  // Veto antes que nada: si la licencia esta vetada no se genera ningun codigo.
  if (vetada(correo) || vetada(nombre)) {
    await registraBloqueo(nombre, correo, 'solicitud de acceso');
    return res.status(403).json({
      error: 'sin-permiso',
      mensaje: 'Esta licencia no tiene permisos para acceder al visor. ' +
               'Consulta con el administrador.',
    });
  }

  /*
   * Flujo de LICENCIA: el "motivo" del formulario es ahora la contrasena de
   * A.Forma. Se registra la licencia en PENDIENTE, se avisa al administrador
   * (correo si hay, y siempre en su panel con Aceptar/Rechazar), y el
   * solicitante entra con SU licencia y SU contrasena: aceptado al instante
   * si el administrador aprueba, o automaticamente a los 5 minutos.
   */
  {
    const licencia = String(correo).trim().toLowerCase();
    const clave = String(motivo || '').trim();
    if (!clave) return res.status(400).json({ error: 'faltan-datos',
      mensaje: 'Escribe tu contrasena de A.Forma: sera tu contrasena de entrada.' });
    const sal = crypto.randomBytes(8).toString('hex');
    const previa = licencias.get(licencia);
    licencias.set(licencia, {
      licencia, nombre: String(nombre).trim(),
      sal, hash: licHash(clave, sal),
      cuando: Date.now(),
      // v1.275: el visitante externo que vuelve a pedir acceso (nueva contrasena)
      // vuelve a esperar la aprobacion: nadie puede cambiarle la clave y entrar.
      estado: previa && previa.estado === 'aceptada' && !externo ? 'aceptada' : 'pendiente',
      ip: previa ? previa.ip : null,
      tipo: tipoSol,                    // v1.217: miembro o visitante
      externo,                          // v1.275: visitante de fuera (solo aprobacion manual)
    });
    if (licencias.size > 300) licencias.delete(licencias.keys().next().value);
    licGuarda();
    if (externo) {
      if (correoListo()) {
        enviarCorreo('Visor BIM ANIN - VISITANTE EXTERNO pide acceso: ' + nombre,
          `Solicitud de VISITANTE EXTERNO (sin licencia de ANIN):\n\n  Nombre : ${nombre}\n  Correo : ${licencia}\n\n` +
          `No entra solo: aceptala o rechazala desde tu panel (Solicitudes de acceso). ` +
          `Si la aceptas, entrara solo al visor, como visitante.`);
      }
      return res.json({ ok: true, licenciaFlujo: true, externo: true,
        mensaje: 'Solicitud registrada. El responsable debe aprobarla. Cuando lo haga, entra con ' +
                 'tu correo como usuario y la contrasena que acabas de crear.' });
    }
    if (correoListo()) {
      enviarCorreo('Visor BIM ANIN - solicitud de acceso de ' + nombre,
        `Solicitud por LICENCIA A.Forma:\n\n  Nombre   : ${nombre}\n  Licencia : ${licencia}\n\n` +
        `Aceptala o rechazala desde tu panel (Solicitudes de acceso). Si no ` +
        `respondes en 5 minutos, entrara automaticamente y su licencia quedara ` +
        `vinculada a la IP de su equipo.`);
    }
    return res.json({ ok: true, licenciaFlujo: true, minutos: 5,
      mensaje: 'Tu Codigo y contrasena son tu Licencia y Contrasena de A.Forma. ' +
               'Vuelve a la pantalla anterior y entra con ellas: si el responsable ' +
               'no responde en 5 minutos, entraras automaticamente.' });
  }

  /* (Camino anterior por codigos: queda para el administrador.) */
  if (autoCodigo(correo) && correoListo()) {
    const p = nuevoPase(`${nombre} <${correo}>`, CODIGO_CORREO_SEGUNDOS);
    const cad = new Date(Date.now() + CODIGO_CORREO_SEGUNDOS * 1000);
    const min = Math.round(CODIGO_CORREO_SEGUNDOS / 60);
    const enviado = await enviarCorreo(
      'Visor BIM ANIN - tu codigo de acceso',
      `Hola ${nombre},\n\n` +
      `Este es tu codigo para entrar al Visor BIM ANIN:\n\n` +
      `  CODIGO     : ${p.codigo}\n  CONTRASENA : ${p.clave}\n\n` +
      `Vale ${min} minutos (hasta las ${cad.toLocaleTimeString('es-PE')}) y UNA sola vez.\n` +
      `Si se te pasa el plazo, solicita otro desde la misma pagina de acceso.\n\n` +
      `Este es un envio automatico del visor; no respondas a este correo.`,
      correo.trim());

    if (enviado) {
      // Copia informativa al administrador, sin bloquear la respuesta.
      enviarCorreo(
        'Visor BIM ANIN - codigo enviado automaticamente a ' + nombre,
        `Se envio un codigo directo por estar en la lista de confianza:\n\n` +
        `  Nombre   : ${nombre}\n  Licencia : ${correo}\n` +
        `  Motivo   : ${motivo || '(no indicado)'}\n` +
        `  Vigencia : ${min} minutos, un solo uso.\n\n` +
        `No hace falta que hagas nada.`);
      solicitudes.unshift({ nombre, correo, motivo: motivo || '', cuando: Date.now(),
                            codigo: p.codigo, clave: p.clave, hasta: cad.getTime(),
                            enviado: true, directo: true });
      if (solicitudes.length > 100) solicitudes.length = 100;
      return res.json({ ok: true, enviado: true, directo: true,
                        segundos: CODIGO_CORREO_SEGUNDOS });
    }
    // Si el envio directo fallo, se sigue por el camino de siempre: el
    // administrador lo ve en su panel y lo resuelve a mano.
    pases.delete(p.codigo);
  }

  const p = nuevoPase(`${nombre} <${correo}>`);
  const cad = new Date(Date.now() + CODIGO_SEGUNDOS * 1000);
  const enviado = await enviarCorreo(
    'Visor BIM ANIN - solicitud de acceso de ' + nombre,
    `Alguien ha solicitado acceso al visor:\n\n` +
    `  Nombre   : ${nombre}\n  Licencia : ${correo}\n  Motivo   : ${motivo || '(no indicado)'}\n\n` +
    `CODIGO     : ${p.codigo}\nCONTRASENA : ${p.clave}\n\n` +
    `ATENCION: este codigo CADUCA EN ${CODIGO_SEGUNDOS} SEGUNDOS ` +
    `(a las ${cad.toLocaleTimeString('es-PE')}) y sirve una sola vez.\n` +
    `Si vas a autorizar el acceso, tienes que pasarselo ahora mismo; si no, ` +
    `pidele que lo vuelva a solicitar cuando estes delante.`);

  // Se guarda siempre, haya correo o no: asi el administrador puede consultarlas
  // desde el visor aunque el envio falle o no este configurado.
  solicitudes.unshift({ nombre, correo, motivo: motivo || '', cuando: Date.now(),
                        codigo: p.codigo, clave: p.clave, hasta: cad.getTime(), enviado });
  if (solicitudes.length > 100) solicitudes.length = 100;

  res.json({ ok: true, enviado, segundos: CODIGO_SEGUNDOS });
});

app.post('/api/acceso/admin', (req, res) => {
  const v = validaAdmin(req.body && req.body.usuario, req.body && req.body.clave);
  if (!v.ok) return res.status(401).json({ error: 'admin-invalido', motivo: v.motivo });
  req.session.pase = true;
  req.session.paseHasta = v.hasta;
  req.session.admin = true;
  req.session.visitante = false;   // v1.404: si en ese navegador se habia entrado como visitante, el administrador ya no lo es
  // Que el administrador vea EXACTAMENTE lo mismo que un miembro: la pantalla
  // de opciones. Antes caia directo al visor y se perdia las otras tres.
  if (!req.session.nombre) req.session.nombre = 'Administrador';
  if (!req.session.email) req.session.email = 'admin';
  try { infReactiva(req); } catch (e) {}   // v1.346: ya entro con Autodesk y ahora es administrador: la cuenta se reactiva
  res.json({ ok: true });
});

app.post('/api/acceso/entrar', (req, res) => {
  const { codigo, clave } = req.body || {};

  // Fuera de horario no entra ningun miembro. El administrador tiene su puerta.
  if (enMantenimiento()) {
    return res.status(403).json({ error: 'fuera-de-horario', mensaje: MSG_HORARIO });
  }

  /*
   * La regla de licencia tambien AQUI, no solo al solicitar. Sin esto, una
   * licencia ajena registrada antes de existir la regla (o por un codigo manual
   * del administrador) seguiria entrando. Los codigos de un solo uso que
   * reparte el administrador no llevan "deo" y por eso solo se aplica cuando lo
   * que se escribe tiene forma de licencia — es decir, cuando existe en el
   * registro de licencias.
   */
  const escrito = String(codigo || '').trim().toLowerCase();
  const lic = licencias.get(escrito);
  if (lic && !licenciaPermitida(escrito) && !lic.invitada) {
    // v1.275: el visitante (tipo visitante) puede ser de cualquier dominio.
    if (lic.tipo !== 'visitante') return res.status(403).json({ error: 'licencia-no-permitida', mensaje: MSG_LICENCIA });
  }
  const caducada = invitacionCaducada(lic);
  if (caducada) return res.status(403).json({ error: 'sin-permiso', mensaje: caducada });
  if (lic) {
    if (licHash(String(clave || '').trim(), lic.sal) !== lic.hash) {
      return res.status(401).json({ error: 'pase-invalido', motivo: 'contrasena',
        mensaje: 'La contrasena no coincide con la registrada para esa licencia.' });
    }
    // v1.329: una licencia de VISITANTE no entra por la tarjeta de miembros (con la misma contrasena, por la de visitante).
    if (lic.tipo === 'visitante' && (req.body || {}).tipo !== 'visitante') {
      return res.status(403).json({ error: 'solo-visitante',
        mensaje: 'Esta licencia es de visitante: entra por la tarjeta "Visitante", con la misma contrasena.' });
    }
    if (vetada(lic.licencia)) {
      registraBloqueo(lic.nombre, lic.licencia, 'entrada con licencia');
      return res.status(403).json({ error: 'sin-permiso',
        mensaje: 'Esta licencia no tiene permisos. Consulta con el administrador.' });
    }
    if (lic.estado === 'rechazada') {
      return res.status(403).json({ error: 'sin-permiso',
        mensaje: 'El administrador rechazo esta solicitud. Consulta con el.' });
    }
    if (lic.estado === 'pendiente' && lic.externo) {
      // v1.275: el visitante externo NO entra solo: espera la aprobacion del administrador.
      return res.status(401).json({ error: 'en-revision', segundos: null,
        mensaje: 'Tu solicitud esta pendiente de aprobacion del responsable. Cuando la apruebe, podras entrar.' });
    }
    if (lic.estado === 'pendiente') {
      const faltan = LIC_ESPERA_MS - (Date.now() - lic.cuando);
      if (faltan > 0) {
        return res.status(401).json({ error: 'en-revision',
          segundos: Math.ceil(faltan / 1000),
          mensaje: 'Tu solicitud esta en revision. Si el responsable no responde, ' +
                   'entraras automaticamente en ' + Math.ceil(faltan / 60000) + ' minuto(s).' });
      }
      lic.estado = 'aceptada';
      lic.autoAceptada = true;
    }
    const ip = ipDe(req);
    if (!lic.ip) { lic.ip = ip; }
    else if (lic.ip !== ip) {
      return res.status(403).json({ error: 'otro-equipo',
        mensaje: 'Esta licencia quedo vinculada a otro ordenador. Pide al ' +
                 'administrador liberar la IP para usarla aqui.' });
    }
    lic.ultimo = Date.now();
    licGuarda();
    req.session.pase = true;
    req.session.paseHasta = Date.now() + 12 * 3600 * 1000;
    req.session.nombre = lic.nombre;
    /*
     * EL CORREO, QUE FALTABA.
     *
     * La sesion guardaba el pase y el nombre, pero NO el correo. Todo lo que
     * pregunta "quien eres" —requireMiembro, la trazabilidad de quien sube un
     * registro, los permisos de edicion— mira req.session.email, y ahi no habia
     * nada. Resultado: guardar el registro de NATs devolvia 401 y en pantalla
     * salia "No se pudo guardar en el servidor", sin mas pista.
     *
     * Antes no se notaba porque todo pasaba por Autodesk Forma, y esa via si
     * rellenaba el correo. Al abrir el camino de miembro sin Forma, el hueco
     * quedo a la vista.
     */
    req.session.email = lic.licencia;
    marcaVisitante(req, lic);
    return res.json({ ok: true, hasta: req.session.paseHasta });
  }

  const v = validaPase(codigo, clave);
  if (!v.ok) {
    if (v.motivo === 'vetada') {
      registraBloqueo('(por codigo)', String(codigo || ''), 'entrada con codigo');
      return res.status(403).json({ error: 'sin-permiso',
        mensaje: 'Esta licencia no tiene permisos. Consulta con el administrador.' });
    }
    return res.status(401).json({ error: 'pase-invalido', motivo: v.motivo });
  }
  req.session.pase = true;
  req.session.paseHasta = v.hasta;
  // Los codigos de un solo uso no llevan licencia asociada. Se deja una
  // identidad reconocible para que la trazabilidad no quede en blanco.
  if (!req.session.email) req.session.email = 'codigo:' + String(codigo || '').trim().toLowerCase();
  if (!req.session.nombre) req.session.nombre = 'Acceso por codigo';
  // v1.218: visitante por la cuenta de verificacion o por la tarjeta de visitante.
  req.session.visitante = !!v.visitante || ((req.body || {}).tipo === 'visitante');
  if (v.visitante) req.session.nombre = 'Visitante';
  res.json({ ok: true, hasta: v.hasta, visitante: !!req.session.visitante });
});

/**
 * Una invitacion con fecha de fin que ya paso. Devuelve el aviso o cadena vacia.
 *
 * Vive aparte del endpoint a proposito: la entrada de miembros es codigo
 * delicado y cuanto menos crezca, mejor se lee.
 */
function invitacionCaducada(lic) {
  if (!lic || !lic.invitada || !lic.hasta) return '';
  if (Date.now() <= new Date(lic.hasta + 'T23:59:59').getTime()) return '';
  return 'Tu acceso caduco el ' + lic.hasta + '. Pidele al administrador que lo renueve.';
}

/**
 * INVITACION DIRECTA DEL ADMINISTRADOR.
 *
 * Hasta ahora, dar acceso a alguien de fuera pasaba por tocar la variable
 * VISOR_ACCESO en Render y redesplegar, o por esperar a que la persona
 * solicitara acceso. Las dos cosas tardan, y el acceso suele hacer falta en la
 * misma reunion en que se pide.
 *
 * Aqui el administrador escribe un correo y ya esta: la licencia queda creada,
 * ACEPTADA y marcada como invitada. Ser invitada importa por dos motivos: se
 * salta la regla del prefijo "deo" y de los dominios permitidos —que es
 * justamente el sentido de invitar a alguien de fuera— y entra aunque
 * VISOR_ACCESO no la mencione.
 *
 * La contrasena se genera si no se escribe una, y se devuelve EN CLARO una sola
 * vez: es la unica ocasion en que existe fuera del hash. Si el correo saliente
 * esta configurado, se le manda tambien a la persona invitada.
 */
function claveAlAzar() {
  // Sin i/l/1/o/0: se dictan por telefono y se copian a mano sin equivocarse.
  const abc = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  let s = '';
  for (const b of crypto.randomBytes(10)) s += abc[b % abc.length];
  return s;
}

app.post('/api/acceso/invitar', async (req, res) => {
  if (!req.session.admin) return res.status(403).json({ error: 'solo-admin' });
  const b = req.body || {};
  const correo = String(b.correo || '').trim().toLowerCase();
  const nombre = String(b.nombre || '').trim() || correo;
  const hasta = /^\d{4}-\d{2}-\d{2}$/.test(String(b.hasta || '').trim())
    ? String(b.hasta).trim() : null;
  let clave = String(b.clave || '').trim();
  /*
   * v1.393 — MIEMBRO o INVITADO. El administrador elige al dar el acceso. Invitado es la licencia de VISITANTE de siempre
   * (la misma de "Solo visitante"): entra por la tarjeta "Visitante" del acceso y ve solo lo permitido a los visitantes.
   * Lo que no diga "invitado" (o "visitante") es miembro, como hasta ahora.
   */
  const tipo = /^(visitante|invitado|invitada)$/i.test(String(b.tipo || '').trim()) ? 'visitante' : 'miembro';

  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(correo)) {
    return res.status(400).json({ error: 'correo',
      mensaje: 'Escribe un correo valido: es el CODIGO con el que entrara.' });
  }
  /*
   * El veto manda por encima de la invitacion: si una licencia esta vetada, el
   * administrador tiene que quitarla del veto a proposito, no saltarselo sin
   * darse cuenta desde otra pantalla.
   */
  if (vetada(correo)) {
    return res.status(403).json({ error: 'vetada',
      mensaje: 'Esa licencia esta en la lista de vetadas. Quitala de ahi primero.' });
  }
  if (clave && clave.length < 6) {
    return res.status(400).json({ error: 'clave-corta',
      mensaje: 'La contrasena debe tener al menos 6 caracteres. Dejala vacia y la genero yo.' });
  }
  const generada = !clave;
  if (!clave) clave = claveAlAzar();

  const sal = crypto.randomBytes(8).toString('hex');
  const previa = licencias.get(correo);
  licencias.set(correo, {
    licencia: correo,
    nombre,
    sal, hash: licHash(clave, sal),
    cuando: Date.now(),
    estado: 'aceptada',
    invitada: true,
    tipo,                                   // v1.393: 'miembro' o 'visitante' (invitado)
    hasta,
    invitadaPor: req.session.nombre || 'Administrador',
    // La IP se suelta: si se reinvita a alguien, puede entrar desde otro equipo.
    ip: null,
  });
  if (licencias.size > 300) licencias.delete(licencias.keys().next().value);
  licGuarda();

  let enviado = false;
  if (correoListo()) {
    enviado = await enviarCorreo(
      'Visor BIM ANIN - acceso concedido',
      `Hola ${nombre},\n\n` +
      `Se te ha dado acceso al Visor BIM de la Subdireccion de Estudios (ANIN).\n\n` +
      `  Codigo      : ${correo}\n` +
      `  Contrasena  : ${clave}\n` +
      (hasta ? `  Valido hasta: ${hasta}\n` : '') +
      (tipo === 'visitante'
        ? `\nEres INVITADO: entra desde la pantalla de acceso del visor, en el recuadro "Visitante",\n` +
          `con tu correo y esta contrasena.\n`
        : `\nEntra desde la pantalla de acceso del visor, en el recuadro "Miembro".\n`) +
      `El visor esta cerrado por mantenimiento entre las ${hhmm(HORA_CIERRE)} y las ` +
      `${hhmm(HORA_APERTURA)} (hora de Peru).\n\n` +
      `Si no esperabas este correo, avisa a ${AVISO_CORREO}.`,
      correo);
  }

  res.json({ ok: true, correo, nombre, clave, generada, hasta, enviado, tipo,
             reemplazada: !!previa });
});
app.post('/api/acceso/licencia', (req, res) => {
  if (!req.session.admin) return res.status(403).json({ error: 'solo-admin' });
  const { licencia, accion } = req.body || {};
  const lic = licencias.get(String(licencia || '').trim().toLowerCase());
  if (!lic) return res.status(404).json({ error: 'no-existe' });
  if (accion === 'aceptar') { lic.estado = 'aceptada'; lic.autoAceptada = false; }
  else if (accion === 'rechazar') lic.estado = 'rechazada';
  else if (accion === 'liberar-ip') lic.ip = null;
  else if (accion === 'borrar') licencias.delete(lic.licencia);
  // v1.329: solo visitante / volver a miembro / reiniciar la carga que se le quedo colgada
  else if (accion === 'solo-visitante') lic.tipo = 'visitante';
  else if (accion === 'miembro') lic.tipo = 'miembro';
  else if (accion === 'reiniciar-carga') { if (!reiniciaCargaDe(lic.licencia)) return res.status(500).json({ error: 'no-guardado' }); }
  else return res.status(400).json({ error: 'accion' });
  licGuarda();
  res.json({ ok: true });
});

/*
 * ESTADO DE UNA SOLICITUD, para el que la envio.
 *
 * Publico a proposito y deliberadamente PARCO: devuelve solo pendiente /
 * aprobada / rechazada / desconocida para la licencia que se pregunta. No dice
 * nombres, ni fechas, ni si la licencia existe cuando no hay solicitud — asi no
 * sirve para averiguar quien esta dado de alta en el visor.
 *
 * Con esto, quien pidio acceso deja de quedarse a ciegas: la pagina pregunta
 * cada pocos segundos y, en cuanto el administrador acepta, le sale el boton
 * de Ingresar.
 */
app.get('/api/acceso/estado-solicitud', (req, res) => {
  const correo = String(req.query.correo || '').trim().toLowerCase();
  if (!correo) return res.json({ estado: 'desconocida' });
  const lic = licencias.get(correo);
  if (!lic) return res.json({ estado: 'desconocida' });
  const mapa = { aceptada: 'aprobada', rechazada: 'rechazada', pendiente: 'pendiente' };
  res.json({ estado: mapa[lic.estado] || 'pendiente' });
});

/** Solicitudes pendientes. Solo el administrador, y sin pasar por el correo. */
/* v1.218: que dice la SESION de quien entro (sin secretos). Lo consultan las
 * opciones y el visor para mostrar el aviso legal del visitante. */

/* ----------------------------------------------------------------------------
 * v1.220 — METADATOS SIN ABRIR NADA: EL INDICE DEL PROYECTO Y LA FICHA
 *
 * El buscador recorre las carpetas de Forma y se queda con lo que Forma YA sabe
 * de cada archivo (nombre, descripcion, version, fecha y autor). Ese recorrido
 * tarda —600 carpetas— y hasta ahora se repetia en cada busqueda y en cada
 * equipo. Ahora se guarda por proyecto en el disco del servidor y lo reutiliza
 * cualquiera al instante; se rehace cuando uno quiera.
 *
 * La FICHA va un paso mas: pregunta a Forma por ese archivo y por los atributos
 * personalizados de su carpeta (los que la Entidad usa para clasificar), sin
 * descargarlo ni abrirlo. Si esa consulta no esta disponible, se dice y se
 * muestra lo que si se sabe.
 */
const RUTA_INDICE = (proj) =>
  path.join(RAIZ_DATOS, 'indice-' + String(proj || '').replace(/[^\w.-]/g, '_') + '.json');

function leeIndice(ruta) {
  try { return JSON.parse(require('fs').readFileSync(ruta, 'utf8')); } catch (e) { return null; }
}

app.get('/api/indice/:project', requireAuth, (req, res) => {
  const d = leeIndice(RUTA_INDICE(req.params.project));
  if (!d) return res.json({ hay: false });
  res.json({ hay: true, cuando: d.cuando, por: d.por || '', carpetas: d.carpetas || 0,
             motor: d.motor || '', completo: d.completo === true, noLeidas: d.noLeidas || 0,   // v1.380: si el recorrido llego a todo
             filas: Array.isArray(d.filas) ? d.filas : [] });
});

app.put('/api/indice/:project', requireAuth, (req, res) => {
  const b = req.body || {};
  const filas = Array.isArray(b.filas) ? b.filas.slice(0, 30000) : [];
  if (!filas.length) return res.status(400).json({ error: 'sin filas' });
  const d = { cuando: Date.now(), por: req.session.nombre || req.session.email || '',
              carpetas: +b.carpetas || 0, filas };
  const rutaIdx = RUTA_INDICE(req.params.project);
  guardaJson(rutaIdx, d);
  try { respaldo.marca(rutaIdx); } catch (e) {}      // v1.224: y a GitHub, como las vistas
  try { guardaResumenArchivos(req.params.project, resumenArchivos(filas, d.carpetas, 'indice', d.cuando)); } catch (e) {}   // v1.282
  res.json({ ok: true, archivos: filas.length, cuando: d.cuando });
});

/* ----------------------------------------------------------------------------
 * v1.380 — EL INDICE DE DOCUMENTOS, COMPLETO, LO RECORRE EL SERVIDOR.
 *
 * Erick: "Modelos / Planos reconocio 2 planos del primer nivel; con Documentos encuentro muchos mas". El indice lo
 * armaba el NAVEGADOR (busRecorre): carpeta a carpeta, de una en una, se DETENIA EN 600 CARPETAS y, si una lectura
 * fallaba, saltaba esa carpeta y todo lo que colgaba de ella sin decir nada. En un proyecto ISO 19650 (01_WIP,
 * 02_SHARED/02.04_RIBA 4/02.04.02_AR/02.04.02.02_DR...) las carpetas de planos estan en el 4.o o 5.o nivel: el
 * recorrido se acababa antes de llegar (y lo que si entraba eran copias viejas de carpetas menos hondas).
 * Ahora lo recorre el servidor con el MISMO motor del censo de Documentacion en Forma (recorreCola: 3 lecturas a la
 * vez, reintentos con espera, ninguna carpeta perdida en silencio, sin techo de 600) y cada carpeta se lee con
 * mapaContenidos, la misma funcion que da las filas de "Documentos Forma": el indice queda con el formato de siempre
 * ({id, name, desc, ext, mod, modPor, vers, ruta, carpetaId}) y lo usan igual el buscador y Modelos / Planos.
 * Sigue aunque se cierre el navegador; al terminar se guarda (y va a GitHub) como el de siempre.
 */
const indicesEnCurso = new Map();   // id -> trabajo del indice

/** Una carpeta leida (apsPaginaTodo) -> filas del indice, las mismas que arma el navegador con leContenidos. Pura. */
function filasIndiceDe(r, c) {
  const ocultos = new Set(((r && r.data) || []).filter(d => d && d.attributes && d.attributes.hidden).map(d => d.id));   // suprimidos en Forma
  const ruta = String((c && c.ruta) || '').split('/').map(s => s.trim()).filter(Boolean).join(' / ');
  return mapaContenidos((r && r.data) || [], (r && r.included) || [])
    .filter(it => it.type === 'file' && !ocultos.has(it.id))
    .map(it => ({ id: it.id, name: it.name, desc: it.desc || '', ext: it.ext || '', mod: it.mod || '', modPor: it.modPor || '',
                  vers: it.vers || 0, ruta, carpetaId: (c && c.urn) || '' }));
}

/** Recorre TODO el arbol de Forma del proyecto y devuelve las filas del indice. */
async function indiceProyecto(token, hub, project, job) {
  const raiz = await apsFetchAll(`${API_BASE}/project/v1/hubs/${encodeURIComponent(hub)}/projects/${project}/topFolders`, token);
  const cola = raiz.filter(d => d && d.type === 'folders' && !(d.attributes && d.attributes.hidden))
    .map(d => ({ urn: d.id, ruta: nombreCarpetaVivo(d) }));
  const filas = [];
  job.acum = filas;
  await recorreCola(token, project, job, cola, filas, filasIndiceDe);
  return filas;
}

app.post('/api/indice/:project/rehacer', requireAuth, (req, res) => {
  const project = String(req.params.project || ''), hub = String((req.body || {}).hub || '');
  if (!project || !hub) return res.status(400).json({ error: 'falta-hub' });
  for (const [id, j] of indicesEnCurso) {
    if (j.estado !== 'andando' && Date.now() - j.t > 60 * 60 * 1000) indicesEnCurso.delete(id);
    else if (j.estado === 'andando' && j.project === project) return res.json({ trabajo: id, enCurso: true });   // uno a la vez por proyecto
  }
  const id = 'ix' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const job = { estado: 'andando', project, hub, carpetas: 0, archivos: 0, pendientes: 0, errores: [], t: Date.now(),
                por: (req.session && (req.session.nombre || req.session.email)) || '' };
  indicesEnCurso.set(id, job);
  indiceProyecto(req.session.token, hub, project, job).then((filas) => {
    const TOPE = 30000;   // el mismo techo que el PUT de siempre
    if (!filas.length) { job.estado = 'error'; job.error = 'el recorrido no encontro archivos (sin acceso a las carpetas?)'; return; }
    const d = { cuando: Date.now(), por: job.por, carpetas: job.carpetas || 0, filas: filas.slice(0, TOPE), motor: 'servidor',
                completo: !job.incompleto && !job.recorte && filas.length <= TOPE, noLeidas: (job.noLeidas || []).length, detenido: !!job.detener };
    const rutaIdx = RUTA_INDICE(project);
    guardaJson(rutaIdx, d);
    try { respaldo.marca(rutaIdx); } catch (e) {}
    try { guardaResumenArchivos(project, resumenArchivos(d.filas, d.carpetas, 'indice', d.cuando)); } catch (e) {}
    Object.assign(job, { estado: 'listo', archivos: d.filas.length, guardado: d.cuando, completo: d.completo, truncado: filas.length > TOPE });
    delete job.acum; delete job.carpetasRutas; delete job.urnPorRuta;   // lo grande se suelta: el indice ya esta en disco
  }).catch((e) => { job.estado = 'error'; job.error = String((e && e.message) || e).slice(0, 300); delete job.acum; });
  res.json({ trabajo: id });
});

app.get('/api/indice-trabajo/:id', requireAuth, (req, res) => {
  const j = indicesEnCurso.get(String(req.params.id || ''));
  if (!j) return res.status(404).json({ error: 'no-existe' });
  res.json({ estado: j.estado, carpetas: j.carpetas || 0, archivos: j.acum ? j.acum.length : (j.archivos || 0), pendientes: j.pendientes || 0,
             reintentos: j.reintentos || 0, noLeidas: (j.noLeidas || []).length, muestraNoLeidas: (j.noLeidas || []).slice(0, 5),
             incompleto: !!j.incompleto, completo: !!j.completo, detenido: !!j.detener, truncado: !!j.truncado,
             guardado: j.guardado || 0, error: j.error || '' });
});

app.post('/api/indice-trabajo/:id/detener', requireAuth, (req, res) => {
  const j = indicesEnCurso.get(String(req.params.id || ''));
  if (j && j.estado === 'andando') j.detener = true;   // recorreCola corta y se guarda lo leido (marcado como no completo)
  res.json({ ok: !!j });
});

/* ----------------------------------------------------------------------------
 * v1.380 — MODO INMERSIVO: la ENTRADA fijada a mano ("Fijar la entrada aqui").
 * La busqueda automatica de la entrada principal puede equivocarse; quien la corrige la deja fijada para todos, por
 * proyecto y por modelo (el nombre del archivo), en coordenadas del modelo (las del visor + su desfase global).
 */
const RUTA_INMERSIVO = () => path.join(RAIZ_DATOS, 'inmersivo-entradas.json');
// v1.404: el modo inmersivo no es para visitantes (tampoco lo que lee: la entrada fijada y los planos emplazados)
const MSG_INMERSIVO_VISITANTE = 'El modo inmersivo no esta disponible para visitantes.';
app.get('/api/inmersivo/:project', requireAuth, (req, res) => {
  if (req.session && req.session.visitante) return res.status(403).json({ error: 'solo-miembros', mensaje: MSG_INMERSIVO_VISITANTE });   // v1.404
  const d = leeJsonSeguro(RUTA_INMERSIVO(), {}) || {};
  res.json({ entradas: d[String(req.params.project || '')] || {} });
});
app.put('/api/inmersivo/:project', requireAuth, (req, res) => {
  if (req.session && req.session.visitante) return res.status(403).json({ error: 'solo-miembros' });
  const b = req.body || {}, modelo = String(b.modelo || '').trim().slice(0, 240);
  const num = (v) => (typeof v === 'number' && isFinite(v)) ? v : null;
  const e = { x: num(b.x), y: num(b.y), z: num(b.z), yaw: num(b.yaw) };
  if (!modelo || Object.values(e).some(v => v === null)) return res.status(400).json({ error: 'datos-incompletos' });
  const d = leeJsonSeguro(RUTA_INMERSIVO(), {}) || {}, pj = String(req.params.project || '');
  d[pj] = d[pj] || {};
  d[pj][modelo] = Object.assign(e, { escala: num(b.escala) || 1, por: (req.session && (req.session.nombre || req.session.email)) || '', cuando: Date.now() });
  guardaYRespalda(RUTA_INMERSIVO(), d);
  res.json({ ok: true, entrada: d[pj][modelo] });
});
app.delete('/api/inmersivo/:project', requireAuth, (req, res) => {
  if (req.session && req.session.visitante) return res.status(403).json({ error: 'solo-miembros' });
  const d = leeJsonSeguro(RUTA_INMERSIVO(), {}) || {}, pj = String(req.params.project || ''), modelo = String(req.query.modelo || '');
  const habia = !!(d[pj] && d[pj][modelo]);
  if (habia) { delete d[pj][modelo]; guardaYRespalda(RUTA_INMERSIVO(), d); }
  res.json({ ok: true, habia });
});

/* ----------------------------------------------------------------------------
 * v1.385 — MODO INMERSIVO: el plano del minimapa EMPLAZADO A MANO con el modelo ("Emplazar mapa con modelo manualmente").
 * Cuando el minimapa no puede ubicarte por los codigos de ambiente, se emplaza con 2 puntos (como "Enlazar con 2 puntos"
 * de la ventana de planos). Queda para todos, por proyecto y por plano (el id de su documento): la semejanza plano-modelo
 * de planolink.js (en coordenadas globales del modelo), quien lo emplazo y cuando.
 */
const RUTA_INMERSIVO_PLANOS = () => path.join(RAIZ_DATOS, 'inmersivo-planos.json');
/** Una clave de proyecto o de plano utilizable como propiedad ('' si no). Pura. */
const claveEmplaza = (s) => { const t = String(s == null ? '' : s).trim(); return (t && t.length <= 300 && !/^(__proto__|constructor|prototype)$/.test(t)) ? t : ''; };
/** Un emplazamiento valido (numeros finitos, escala positiva, giro unitario) o null. Pura. */
function emplazaLimpio(b) {
  const c = b && b.c, num = (v) => (typeof v === 'number' && isFinite(v)) ? v : null;
  if (!c || typeof c !== 'object') return null;
  const o = { s: num(c.s), cos: num(c.cos), sen: num(c.sen), tx: num(c.tx), ty: num(c.ty), ang: num(c.ang) };
  if (Object.values(o).some(v => v === null) || !(o.s > 0) || Math.abs(Math.hypot(o.cos, o.sen) - 1) > 1e-3) return null;
  const e = { c: o, metodo: 'dos-puntos' }, esc = num(b.escala), sep = num(b.sep);
  if (esc != null && esc > 0) e.escala = Math.round(esc);
  if (sep != null && sep >= 0) e.sep = Math.round(sep * 10) / 10;
  if (b.nombre) e.nombre = String(b.nombre).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 200);
  return e;
}
const tienePropia = (o, k) => !!o && typeof o === 'object' && Object.prototype.hasOwnProperty.call(o, k);
app.get('/api/inmersivo/:project/planos', requireAuth, (req, res) => {
  if (req.session && req.session.visitante) return res.status(403).json({ error: 'solo-miembros', mensaje: MSG_INMERSIVO_VISITANTE });   // v1.404
  const pj = claveEmplaza(req.params.project); if (!pj) return res.status(400).json({ error: 'proyecto-invalido' });
  const d = leeJsonSeguro(RUTA_INMERSIVO_PLANOS(), {}) || {};
  res.json({ emplazados: (tienePropia(d, pj) && d[pj]) || {} });
});
app.put('/api/inmersivo/:project/planos/:item', requireAuth, (req, res) => {
  if (req.session && req.session.visitante) return res.status(403).json({ error: 'solo-miembros' });
  const pj = claveEmplaza(req.params.project), item = claveEmplaza(req.params.item);
  if (!pj || !item) return res.status(400).json({ error: 'datos-incompletos' });
  const e = emplazaLimpio(req.body || {});
  if (!e) return res.status(400).json({ error: 'emplazamiento-invalido' });
  const d = leeJsonSeguro(RUTA_INMERSIVO_PLANOS(), {}) || {};
  if (!tienePropia(d, pj) || !d[pj] || typeof d[pj] !== 'object') d[pj] = {};
  d[pj][item] = Object.assign(e, { por: quienEs(req), cuando: Date.now() });
  guardaYRespalda(RUTA_INMERSIVO_PLANOS(), d);
  res.json({ ok: true, emplazado: d[pj][item] });
});
app.delete('/api/inmersivo/:project/planos/:item', requireAuth, (req, res) => {
  if (req.session && req.session.visitante) return res.status(403).json({ error: 'solo-miembros' });
  const pj = claveEmplaza(req.params.project), item = claveEmplaza(req.params.item);
  const d = leeJsonSeguro(RUTA_INMERSIVO_PLANOS(), {}) || {};
  const habia = !!(pj && item && tienePropia(d, pj) && tienePropia(d[pj], item));
  if (habia) { delete d[pj][item]; guardaYRespalda(RUTA_INMERSIVO_PLANOS(), d); }
  res.json({ ok: true, habia });
});

/* ----------------------------------------------------------------------------
 * v1.386 — LA TARJETA GRAFICA DE CADA VISOR (public/js/tarjeta-grafica.js).
 * Cada visor anota con que tarjeta dibuja (el nombre que da el navegador, su clase, el navegador y el sistema) y, si la
 * hizo, su ultima prueba de fluidez del modo inmersivo. Nada mas del equipo. El administrador lo ve en la portada
 * ("Tarjetas graficas") para saber quien dibuja con la integrada teniendo una NVIDIA o AMD. Los visitantes no anotan.
 * La clase y el nombre se recalculan aqui con las mismas funciones del visor (no se fia de lo que diga el navegador).
 */
const RUTA_GPU = () => path.join(RAIZ_DATOS, 'gpu-equipo.json');
const GPU_CLASES = ['dedicada', 'integrada', 'software', 'apple', 'movil', 'desconocida'];
const GPU_MAX_EQUIPOS = 6, GPU_MAX_USUARIOS = 2000;
const GPU_P = (() => { try { return require('./public/js/tarjeta-grafica.js'); } catch (e) { return null; } })();
/** Lo que se guarda de un reporte (textos cortos, numeros finitos, la clase conocida) o null si no vale. Pura. */
function gpuLimpio(b) {
  if (!b || typeof b !== 'object') return null;
  const t = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
  const num = (v) => (typeof v === 'number' && isFinite(v)) ? Math.round(v * 10) / 10 : null;
  const renderer = t(b.renderer, 200);
  if (!renderer) return null;
  let clase = GPU_CLASES.includes(b.clase) ? b.clase : 'desconocida', nombre = t(b.nombre, 120);
  try { if (GPU_P) { clase = GPU_P.gpuClasifica(renderer); nombre = t(GPU_P.gpuNombre(renderer), 120); } } catch (e) {}
  const o = { renderer, nombre: nombre || renderer.slice(0, 120), clase, navegador: t(b.navegador, 40), so: t(b.so, 20), pantalla: t(b.pantalla, 40) };
  const d = b.diag;
  if (d && typeof d === 'object' && Array.isArray(d.res)) {
    const res = d.res.slice(0, 8).map(r => (r && typeof r === 'object') ? { t: t(r.t, 60), fps: num(r.fps), p95: num(r.p95), js: num(r.js) } : null)
      .filter(r => r && r.t && r.fps != null && r.fps >= 0 && r.fps < 1000);
    if (res.length) o.diag = { res, veredicto: t(d.veredicto, 400), modelo: t(d.modelo, 120), cuando: Date.now() };
  }
  return o;
}
/** La clave de la persona: su correo (o su nombre). '' si no hay con que. Pura. */
function gpuClaveUsuario(s) {
  const email = String((s && s.email) || '').trim().toLowerCase().slice(0, 200), nombre = String((s && s.nombre) || '').trim().slice(0, 120);
  return claveEmplaza(email || (nombre ? 'nombre:' + nombre : ''));
}
/** Anota un reporte limpio en el almacen (un equipo por tarjeta + navegador + sistema; los 6 mas recientes). Pura sobre d. */
function gpuAnota(d, clave, persona, g, ahora) {
  const u = (tienePropia(d, clave) && d[clave] && typeof d[clave] === 'object') ? d[clave] : {};
  const lista = Array.isArray(u.equipos) ? u.equipos.filter(x => x && typeof x === 'object') : [];
  const firma = g.renderer + '|' + g.navegador + '|' + g.so;
  let e = lista.find(x => x.firma === firma);
  if (!e) { e = { firma, primero: ahora, veces: 0 }; lista.push(e); }
  for (const k of Object.keys(g)) if (g[k] !== '' && g[k] != null) e[k] = g[k];   // (lo que no viene no borra lo anotado: abrir el visor no borra la ultima prueba de fluidez)
  e.ultimo = ahora; e.veces = Math.max(1, (e.veces || 0) + (g.diag ? 0 : 1));
  d[clave] = { nombre: persona.nombre, email: persona.email, ultimo: ahora,
               equipos: lista.sort((a, b) => (b.ultimo || 0) - (a.ultimo || 0)).slice(0, GPU_MAX_EQUIPOS) };
  const claves = Object.keys(d);
  if (claves.length > GPU_MAX_USUARIOS) claves.sort((a, b) => ((d[b] && d[b].ultimo) || 0) - ((d[a] && d[a].ultimo) || 0)).slice(GPU_MAX_USUARIOS).forEach(k => { delete d[k]; });
  return d[clave];
}
app.post('/api/gpu', requireAuth, (req, res) => {
  if (req.session && req.session.visitante) return res.status(403).json({ error: 'solo-miembros' });
  const g = gpuLimpio(req.body);
  if (!g) return res.status(400).json({ error: 'datos-incompletos' });
  const s = req.session || {}, clave = gpuClaveUsuario(s);
  if (!clave) return res.status(400).json({ error: 'sin-usuario' });
  const d = leeJsonSeguro(RUTA_GPU(), {}) || {};
  gpuAnota(d, clave, { nombre: String(s.nombre || '').slice(0, 120), email: String(s.email || '').trim().toLowerCase().slice(0, 200) }, g, Date.now());
  guardaYRespalda(RUTA_GPU(), d);
  res.json({ ok: true, clase: g.clase });
});
app.get('/api/gpu', requireAuth, requireAdmin, (req, res) => {
  const d = leeJsonSeguro(RUTA_GPU(), {}) || {};
  const usuarios = Object.keys(d).map(k => d[k]).filter(u => u && typeof u === 'object' && Array.isArray(u.equipos))
    .map(u => ({ nombre: u.nombre || '', email: u.email || '', ultimo: u.ultimo || 0,
                 equipos: u.equipos.map(e => ({ renderer: e.renderer, nombre: e.nombre, clase: e.clase, navegador: e.navegador, so: e.so, pantalla: e.pantalla,
                                                primero: e.primero, ultimo: e.ultimo, veces: e.veces, diag: e.diag || null })) }))
    .sort((a, b) => b.ultimo - a.ultimo);
  res.json({ usuarios });
});

/* ----------------------------------------------------------------------------
 * v1.389 — USO DE LICENCIAS (public/js/uso-licencias.js). Para la seguridad del visor: QUIEN entra, QUE DIAS y CUANTAS
 * HORAS. Cada peticion con sesion (requireAuth) anota a la persona (su correo o licencia, su nombre y su tipo); el tiempo
 * se suma por el metodo de siempre en analitica: entre dos peticiones seguidas de la misma persona con menos de 15
 * minutos de diferencia, ese tiempo cuenta como uso; con mas, es una entrada nueva. Para que cuente tambien mientras se
 * mira el modelo sin pedir nada, el visor manda un latido cada 5 minutos con la pestana a la vista (/api/uso/latido). Se
 * guarda por dia (hora de Lima): inicio, fin, segundos y entradas; 400 dias por persona, 3000 personas. Nada de IPs ni
 * de que se hizo: solo cuando. El administrador lo ve en la portada ("Uso de licencias"), junto a las licencias
 * registradas que aun no se han usado.
 */
const RUTA_USO = () => path.join(RAIZ_DATOS, 'uso-licencias.json');
const USO_CORTE_MS = 15 * 60 * 1000, USO_MAX_DIAS = 400, USO_MAX_USUARIOS = 3000, USO_GUARDA_MS = 60 * 1000;
const USO = { d: null, sucio: false, t: null };
/** El dia (AAAA-MM-DD) en la hora de Lima. Pura. */
let USO_FMT = null;   // (el formateador se crea UNA vez, al arrancar: crearlo cuesta decenas de ms la primera vez y frenaria la primera peticion)
try { USO_FMT = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima', year: 'numeric', month: '2-digit', day: '2-digit' }); USO_FMT.formatToParts(new Date()); } catch (e) { USO_FMT = null; }
function usoDia(ms) {
  try {
    if (!USO_FMT) USO_FMT = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima', year: 'numeric', month: '2-digit', day: '2-digit' });
    const p = USO_FMT.formatToParts(new Date(ms));
    const g = (t) => (p.find(x => x.type === t) || {}).value || '';
    return g('year') + '-' + g('month') + '-' + g('day');
  } catch (e) { return new Date(ms).toISOString().slice(0, 10); }
}
/** El tipo de quien entra, por su sesion. Pura. */
function usoTipo(s) {
  if (!s) return 'desconocido';
  if (s.admin) return 'administrador';
  if (s.visitante) return 'visitante';
  if (s.sid) return 'autodesk';
  if (/^codigo:/.test(String(s.email || ''))) return 'codigo';
  return 'licencia';
}
/**
 * Anota una peticion de la persona `clave` a la hora `ahora` en el almacen d. Pura sobre d. Devuelve lo anotado.
 * El tiempo entre esta peticion y la anterior cuenta si no pasaron mas de corte ms; si no, empieza una entrada.
 */
function usoAnotaEn(d, clave, persona, ahora, corte) {
  const c = corte || USO_CORTE_MS;
  const u = (tienePropia(d, clave) && d[clave] && typeof d[clave] === 'object') ? d[clave] : (d[clave] = { primero: ahora, dias: {} });
  if (!u.dias || typeof u.dias !== 'object') u.dias = {};
  if (persona.nombre) u.nombre = persona.nombre;
  if (persona.email) u.email = persona.email;
  if (persona.tipo) u.tipo = persona.tipo;
  if (!u.primero || u.primero > ahora) u.primero = ahora;
  const dia = usoDia(ahora);
  const dd = (tienePropia(u.dias, dia) && u.dias[dia]) || (u.dias[dia] = { inicio: ahora, fin: ahora, seg: 0, entradas: 0 });
  const gap = u.ultimo ? ahora - u.ultimo : Infinity;
  if (gap > 0 && gap <= c) dd.seg += Math.round(gap / 1000);
  else if (gap > c || !u.ultimo) dd.entradas += 1;
  if (!dd.inicio || dd.inicio > ahora) dd.inicio = ahora;
  if (!dd.fin || dd.fin < ahora) dd.fin = ahora;
  u.ultimo = Math.max(u.ultimo || 0, ahora);
  const dias = Object.keys(u.dias);
  if (dias.length > USO_MAX_DIAS) dias.sort().slice(0, dias.length - USO_MAX_DIAS).forEach(k => { delete u.dias[k]; });
  const claves = Object.keys(d);
  if (claves.length > USO_MAX_USUARIOS) claves.sort((a, b) => ((d[b] && d[b].ultimo) || 0) - ((d[a] && d[a].ultimo) || 0)).slice(USO_MAX_USUARIOS).forEach(k => { delete d[k]; });
  return u;
}
function usoDatos() { if (!USO.d) USO.d = leeJsonSeguro(RUTA_USO(), {}) || {}; return USO.d; }
function usoGuardaLuego() {
  USO.sucio = true;
  if (USO.t) return;
  USO.t = setTimeout(() => { USO.t = null; if (!USO.sucio) return; USO.sucio = false; try { guardaYRespalda(RUTA_USO(), usoDatos()); } catch (e) {} }, USO_GUARDA_MS);
  if (USO.t.unref) USO.t.unref();
}
/** Anota la peticion de req (con sesion). No falla nunca. */
function usoAnota(req, ahora) {
  const s = req.session || {};
  const clave = gpuClaveUsuario(s); if (!clave) return null;
  const email = String(s.email || '').trim().toLowerCase().slice(0, 200);
  let tipo = usoTipo(s); if (tipo === 'autodesk' && licencias.has(email)) tipo = 'licencia';   // (entro con su licencia registrada y luego con Autodesk)
  const u = usoAnotaEn(usoDatos(), clave, { nombre: String(s.nombre || '').slice(0, 120), email, tipo }, ahora || Date.now());
  usoGuardaLuego();
  return u;
}
/*
 * v1.390 — LOS DIAS DEL USO ANTERIOR, a partir de sus HUELLAS (momentos en que la persona hizo algo que quedo guardado:
 * entrar con su licencia, abrir un modelo, cambiar filtros o conjuntos...). Solo las de antes de `corte` (cuando empezo
 * a anotarse el uso de verdad). Por dia: desde la primera hasta la ultima huella, las entradas (grupos de huellas separados
 * por mas de 15 minutos) y el tiempo entre huellas seguidas de un mismo grupo, que es un MINIMO: entre dos huellas la
 * persona estaba usando el visor, pero tambien antes de la primera y despues de la ultima. Pura.
 */
function usoDiasDeHuellas(huellas, corte, gap) {
  const c = gap || USO_CORTE_MS, lim = corte || Infinity;
  const xs = [...new Set((huellas || []).filter(x => typeof x === 'number' && isFinite(x) && x > 0 && x < lim))].sort((a, b) => a - b);
  const por = new Map();
  for (const t of xs) { const k = usoDia(t); let a = por.get(k); if (!a) por.set(k, a = []); a.push(t); }
  return [...por.keys()].sort().map(dia => {
    const a = por.get(dia); let seg = 0, entradas = 1;
    for (let i = 1; i < a.length; i++) { const g = a[i] - a[i - 1]; if (g <= c) seg += Math.round(g / 1000); else entradas++; }
    return { dia, inicio: a[0], fin: a[a.length - 1], seg, entradas, huellas: a.length, origen: 'recuperado' };
  });
}
/**
 * Lo que ve el administrador: por persona, sus dias (ordenados) y sus horas; y las licencias registradas sin uso. Pura.
 * v1.390: hist (opcional) = el uso anterior recuperado ({ personas: [{ clave, email, nombre, tipo, pista, dias }] }): sus
 * dias se suman a los medidos (un mismo dia, en uno: origen "medido + recuperado").
 */
function usoResumen(d, lics, ahora, hist) {
  const t = ahora || Date.now(), hace30 = t - 30 * 86400000, hace7 = t - 7 * 86400000;
  const h = (seg) => Math.round(seg / 360) / 10;
  const base = Object.keys(d).map(k => d[k]).filter(u => u && typeof u === 'object' && u.dias && typeof u.dias === 'object').map(u => ({
    nombre: u.nombre || '', email: u.email || '', tipo: u.tipo || '', primero: u.primero || 0, ultimo: u.ultimo || 0,
    dias: Object.keys(u.dias).sort().map(k => Object.assign({ dia: k }, u.dias[k], { origen: 'medido' })).filter(x => x && typeof x.seg === 'number') }));
  for (const p of ((hist && Array.isArray(hist.personas)) ? hist.personas : [])) {
    if (!p || !Array.isArray(p.dias) || !p.dias.length) continue;
    const em = String(p.email || '').toLowerCase();
    let u = em ? base.find(x => String(x.email).toLowerCase() === em) : null;
    if (!u) { u = { nombre: p.nombre || '', email: p.email || '', tipo: p.tipo || '', primero: 0, ultimo: 0, dias: [] }; base.push(u); }
    if (p.pista) u.pista = p.pista;
    if (p.huella) u.huella = p.huella;               // v1.391: sin identificar (para "Ponerle nombre")
    if (p.identificado) u.identificado = p.identificado;   // v1.391: como se supo quien es
    if (!u.nombre && p.nombre) u.nombre = p.nombre;
    if (!u.tipo && p.tipo) u.tipo = p.tipo;
    for (const x of p.dias) {
      if (!x || typeof x.dia !== 'string' || typeof x.seg !== 'number') continue;
      const y = u.dias.find(z => z.dia === x.dia);
      if (!y) u.dias.push(Object.assign({}, x, { origen: 'recuperado', segRec: x.seg }));
      else {
        // lo recuperado de ese dia es de ANTES de lo medido: si la ultima huella queda a menos de 15 min de la primera medicion, es la misma entrada
        const pega = (y.inicio && x.fin <= y.inicio && y.inicio - x.fin <= USO_CORTE_MS) ? Math.round((y.inicio - x.fin) / 1000) : -1;
        y.inicio = Math.min(y.inicio || x.inicio, x.inicio); y.fin = Math.max(y.fin || 0, x.fin);
        y.seg += x.seg + Math.max(0, pega); y.segRec = (y.segRec || 0) + x.seg + Math.max(0, pega);
        y.entradas = (y.entradas || 0) + (x.entradas || 0) - (pega >= 0 ? 1 : 0); y.huellas = (y.huellas || 0) + (x.huellas || 0); y.origen = 'medido + recuperado';
      }
      if (!u.primero || x.inicio < u.primero) u.primero = x.inicio;
      if (x.fin > u.ultimo) u.ultimo = x.fin;
    }
    u.dias.sort((a, b) => (a.dia < b.dia ? -1 : a.dia > b.dia ? 1 : 0));
  }
  const usuarios = base.map(u => {
    const dias = u.dias;
    const seg = dias.reduce((a, x) => a + x.seg, 0), seg30 = dias.filter(x => x.fin >= hace30).reduce((a, x) => a + x.seg, 0), seg7 = dias.filter(x => x.fin >= hace7).reduce((a, x) => a + x.seg, 0);
    return { nombre: u.nombre, email: u.email, tipo: u.tipo, primero: u.primero, ultimo: u.ultimo, dias, nDias: dias.length, pista: u.pista || '', huella: u.huella || '', identificado: u.identificado || '',
             recuperado: dias.some(x => x.origen !== 'medido'), horas: h(seg), horas30: h(seg30), horas7: h(seg7), entradas: dias.reduce((a, x) => a + (x.entradas || 0), 0) };
  }).sort((a, b) => b.ultimo - a.ultimo);
  const usadas = new Set(usuarios.map(u => String(u.email).toLowerCase()).filter(Boolean));
  const sinUso = (lics || []).filter(l => l && l.licencia && !usadas.has(String(l.licencia).toLowerCase()))
    .map(l => ({ licencia: l.licencia, nombre: l.nombre || '', estado: l.estado || '', tipo: l.tipo || 'miembro', invitada: !!l.invitada, hasta: l.hasta || '', cuando: l.cuando || 0, ultimo: l.ultimo || 0 }));
  return { usuarios, sinUso, licencias: (lics || []).length, cuando: t };
}

/*
 * v1.390 — RECUPERAR EL USO ANTERIOR. El uso se anota desde la v1.389; lo de antes no se midio, pero dejo HUELLAS con fecha y
 * hora en lo que el visor ya guardaba:
 *   - cada vez que alguien entra con su licencia, data-acceso.json anota su "ultimo" ingreso; y cada guardado de ese archivo
 *     es un commit en el repositorio de respaldo (GitHub): su historia da TODOS los ingresos, uno por uno;
 *   - los ajustes de cada persona (el ultimo federado abierto, filtros, conjuntos, interferencias, vistas...) se guardan en
 *     ajustes/ajustes-<huella del correo>.json, y cada guardado tambien es un commit: su historia da los momentos de uso;
 *   - en el disco: la fecha de cada ajuste, el ultimo ingreso de cada licencia y la tarjeta grafica (desde la v1.386).
 * El archivo de ajustes no lleva el correo (solo su huella sha1): se reconoce comparando con los correos que el visor conoce
 * (licencias, cuentas anotadas, autores de vistas y anotaciones...). Lo que no se reconoce queda como "sin identificar",
 * con el proyecto que abrio. Corre por detras (minutos, por la API de GitHub) y queda guardado en uso-historial.json.
 */
const RUTA_USO_HIST = () => path.join(RAIZ_DATOS, 'uso-historial.json');
const USO_REC_MAX_VERSIONES = 3000, USO_REC_MAX_PAGINAS = 300, USO_REC_MAX_HUELLAS = 60000;
const USO_REC = { estado: 'nunca', paso: '', avance: 0, total: 0, inicio: 0, fin: 0, error: '' };
let USO_HIST = null;
function usoHist() { if (USO_HIST === null) USO_HIST = leeJsonSeguro(RUTA_USO_HIST(), null) || false; return USO_HIST || null; }
function usoHuellaCorreo(email) { return crypto.createHash('sha1').update(String(email || 'anonimo').toLowerCase()).digest('hex').slice(0, 20); }   // (la de ajustesRuta)
function usoRecEstado() {
  const H = usoHist();
  return Object.assign({}, USO_REC, { estado: USO_REC.estado === 'nunca' && H ? 'listo' : USO_REC.estado,
    cuando: H ? H.cuando : 0, corte: H ? H.corte : 0, fuentes: H ? H.fuentes : null, respaldo: H ? !!H.respaldo : !!respaldo.activo, completo: H ? H.completo !== false : true,
    personas: H ? (H.personas || []).length : 0, dias: H ? (H.personas || []).reduce((a, p) => a + ((p.dias || []).length), 0) : 0,
    desde: (() => { let m = Infinity; for (const p of ((H && H.personas) || [])) for (const x of (p.dias || [])) if (x.inicio < m) m = x.inicio; return isFinite(m) ? m : 0; })() });
}
async function usoReconstruye() {
  if (USO_REC.estado === 'corriendo') return;
  Object.assign(USO_REC, { estado: 'corriendo', paso: 'preparando', avance: 0, total: 0, inicio: Date.now(), fin: 0, error: '' });
  try {
    const live = usoDatos();
    let corte = Infinity; for (const k of Object.keys(live)) { const u = live[k]; if (u && u.primero && u.primero < corte) corte = u.primero; }
    if (!isFinite(corte)) corte = Date.now();
    // (el corte es UNO para todos: el momento en que empezo a medirse. Despues de el, todo uso queda medido; un ingreso con
    // licencia de despues es el comienzo de una sesion medida y no se cuenta otra vez)
    // quien es quien: los correos que el visor conoce
    const ident = new Map();
    const pon = (email, nombre, tipo) => { const e = String(email || '').trim().toLowerCase(); if (!e || e.length > 200) return; const x = ident.get(e) || {}; if (nombre && !x.nombre) x.nombre = String(nombre).slice(0, 120); if (tipo && !x.tipo) x.tipo = tipo; ident.set(e, x); };
    const tipoLic = (l) => (l && l.tipo === 'visitante') ? 'visitante' : 'licencia';
    for (const l of licencias.values()) pon(l.licencia, l.nombre, tipoLic(l));
    for (const u of Object.values(live)) if (u) pon(u.email, u.nombre, u.tipo);
    for (const u of Object.values(leeJsonSeguro(RUTA_GPU(), {}) || {})) if (u) pon(u.email, u.nombre, '');
    pon('admin', 'Administrador', 'administrador');
    const RX = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
    const busca = (ruta) => { try { const st = fs.statSync(ruta); if (!st.isFile() || st.size > 20 * 1048576) return; for (const m of fs.readFileSync(ruta, 'utf8').match(RX) || []) pon(m, '', ''); } catch (e) {} };
    for (const f of [VISTAS_ARCHIVO, RUTA_CONTEOS(), PARAM_ARCH, path.join(RAIZ_DATOS, 'portal-enlaces.json'), path.join(RAIZ_DATOS, 'inmersivo-entradas.json'), path.join(RAIZ_DATOS, 'inmersivo-planos.json')]) busca(f);
    try { for (const f of fs.readdirSync(ANOTA_DIR())) if (/\.json$/.test(f)) busca(path.join(ANOTA_DIR(), f)); } catch (e) {}
    const huellas = new Map(), pistas = new Map(), reinicios = new Map(), proyectosDe = new Map();
    const fuentes = { ingresosLicencia: 0, ajustesDisco: 0, tarjeta: 0, ingresosHistoria: 0, ajustesHistoria: 0, versionesLeidas: 0, versiones: 0, commitsAjustes: 0 };
    const anota = (clave, ms, fuente) => {
      if (!clave || !(ms > 1577836800000) || ms >= corte) return;   // (desde 2020 y antes del corte)
      let s = huellas.get(clave); if (!s) huellas.set(clave, s = new Set());
      if (s.size < USO_REC_MAX_HUELLAS && !s.has(ms)) { s.add(ms); fuentes[fuente] = (fuentes[fuente] || 0) + 1; }
    };
    // 1. en el disco: el ultimo ingreso de cada licencia; la tarjeta grafica
    USO_REC.paso = 'lo que hay en el disco';
    for (const l of licencias.values()) if (l && l.ultimo) anota(String(l.licencia).toLowerCase(), l.ultimo, 'ingresosLicencia');
    for (const u of Object.values(leeJsonSeguro(RUTA_GPU(), {}) || {})) for (const e of ((u && u.equipos) || [])) { const em = String(u.email || '').toLowerCase(); if (em) { anota(em, e.primero, 'tarjeta'); anota(em, e.ultimo, 'tarjeta'); } }
    let respaldoUsado = false, completo = true;
    // 2. la historia de las licencias (GitHub): cada version guardada de data-acceso.json
    if (respaldo.activo && typeof respaldo.commitsDe === 'function') {
      respaldoUsado = true;
      USO_REC.paso = 'historia de las licencias (GitHub)';
      const relAc = respaldo.relDe(ACCESO_ARCHIVO);
      const ca = await respaldo.commitsDe(relAc, { maxPaginas: USO_REC_MAX_PAGINAS, alPaso: (n) => { USO_REC.avance = n; } });
      if (!ca.completo) completo = false;
      const vers = ca.commits.slice(0, USO_REC_MAX_VERSIONES);
      if (ca.commits.length > vers.length) completo = false;
      fuentes.versiones = vers.length; USO_REC.total = vers.length; USO_REC.avance = 0;
      let i = 0;
      await Promise.all([0, 1, 2, 3].map(async () => {
        while (i < vers.length) {
          const c = vers[i++];
          let txt = null; try { txt = await respaldo.textoEn(relAc, c.sha); } catch (e) { txt = null; }
          USO_REC.avance++;
          if (!txt) continue;
          let arr = null; try { arr = (JSON.parse(txt) || {}).licencias; } catch (e) { arr = null; }
          if (!Array.isArray(arr)) continue;
          fuentes.versionesLeidas++;
          for (const l of arr) { if (!l || !l.licencia) continue; pon(l.licencia, l.nombre, tipoLic(l)); if (l.ultimo) anota(String(l.licencia).toLowerCase(), l.ultimo, 'ingresosHistoria'); }
        }
      }));
    }
    const porHuella = new Map([...ident.keys()].map(e => [usoHuellaCorreo(e), e]));
    const claveAj = (hh) => porHuella.get(hh) || ('ajustes:' + hh);
    // 3. los ajustes en el disco (la fecha de cada ajuste) y el proyecto que abrio cada uno
    USO_REC.paso = 'los ajustes de cada persona';
    try {
      for (const f of fs.readdirSync(AJUSTES_DIR)) {
        const m = /^ajustes-([0-9a-f]{20})\.json$/.exec(f); if (!m) continue;
        let A = null; try { A = JSON.parse(fs.readFileSync(path.join(AJUSTES_DIR, f), 'utf8')); } catch (e) { A = null; }
        if (!A || typeof A !== 'object') continue;
        const k = claveAj(m[1]);
        // (lo que escribe el SERVIDOR no es uso: "Reiniciar la carga" -del administrador, o la migracion de la v1.329- deja
        // visor_session borrada con la hora de entonces; esa marca y el guardado que la subio a GitHub no cuentan)
        const vs0 = A.visor_session;
        if (vs0 && vs0.borrado && vs0.cuando) reinicios.set(k, Date.parse(vs0.cuando));
        for (const [kk, v] of Object.entries(A)) if (v && v.cuando && !(kk === 'visor_session' && v.borrado)) anota(k, Date.parse(v.cuando), 'ajustesDisco');
        try { const vs = A.visor_session && !A.visor_session.borrado && JSON.parse(A.visor_session.valor); const pj = vs && ((vs.nav && vs.nav.projectName) || vs.project); if (pj) pistas.set(k, String(pj).slice(0, 120)); } catch (e) {}
        if (k.startsWith('ajustes:')) proyectosDe.set(k, usoProyectosDeAjustes(A));   // v1.391: los proyectos que toco (para saber quien es)
      }
    } catch (e) {}
    // 4. la historia de los ajustes (GitHub): cada guardado es un commit "visor: datos/ajustes/ajustes-<huella>.json (...)"
    if (respaldoUsado) {
      USO_REC.paso = 'historia de los ajustes (GitHub)'; USO_REC.avance = 0; USO_REC.total = 0;
      const ra = await respaldo.commitsDe(respaldo.relDe(AJUSTES_DIR), { maxPaginas: USO_REC_MAX_PAGINAS, alPaso: (n) => { USO_REC.avance = n; } });
      if (!ra.completo) completo = false;
      fuentes.commitsAjustes = ra.commits.length;
      for (const c of ra.commits) {
        if (/^visor: borra /.test(c.mensaje)) continue;
        const m = /ajustes-([0-9a-f]{20})\.json/.exec(c.mensaje); if (!m) continue;
        const k = claveAj(m[1]), r0 = reinicios.get(k);
        if (r0 && c.fecha >= r0 && c.fecha - r0 <= 120000) continue;   // (el guardado del reinicio)
        anota(k, c.fecha, 'ajustesHistoria');
      }
    }
    // 5. por persona, sus dias
    USO_REC.paso = 'armando los dias';
    const personas = [];
    for (const [clave, s] of huellas) {
      const dias = usoDiasDeHuellas([...s], corte);
      if (!dias.length) continue;
      const anon = clave.startsWith('ajustes:'), x = anon ? {} : (ident.get(clave) || {});
      personas.push({ clave, email: anon ? '' : clave, nombre: anon ? 'Sin identificar (' + clave.slice(8, 14) + ')' : (x.nombre || ''), tipo: anon ? 'desconocido' : (x.tipo || (/^admin$/.test(clave) ? 'administrador' : 'autodesk')),
                      pista: pistas.get(clave) ? 'abrió ' + pistas.get(clave) : '', proyectos: proyectosDe.get(clave) || [], dias });
    }
    USO_HIST = { cuando: Date.now(), corte, respaldo: respaldoUsado, completo, fuentes, personas };
    guardaYRespalda(RUTA_USO_HIST(), USO_HIST);
    Object.assign(USO_REC, { estado: 'listo', paso: '', fin: Date.now() });
  } catch (e) {
    Object.assign(USO_REC, { estado: 'error', error: String((e && e.message) || e).slice(0, 300), fin: Date.now() });
    console.warn('[uso] no se pudo recuperar el uso anterior: ' + USO_REC.error);
  }
}
app.post('/api/uso/latido', requireAuth, (req, res) => { res.json({ ok: true }); });   // (requireAuth ya anoto la peticion)
/*
 * v1.391 — ¿QUIEN ES CADA "SIN IDENTIFICAR"? Su archivo de ajustes solo lleva la huella (sha1) del correo con que entro a
 * Autodesk, no el correo. Se reconoce de tres maneras, y lo reconocido queda en uso-identidades.json:
 *   1. SOLO, cuando esa persona vuelve a entrar: desde la v1.389 el visor anota su correo, y su huella coincide (tambien si
 *      despues se le registra una licencia).
 *   2. Por los MIEMBROS de los proyectos que abrio (sus ajustes guardan los proyectos: el ultimo federado y la sesion,
 *      conjuntos e interferencias de cada uno): la lista de miembros de Autodesk Forma -la misma que usa el panel de
 *      incidencias para "Asignado a"- trae el correo de cada uno; el que da la misma huella es esa persona. Es exacto.
 *   3. Por una lista de correos que escriba el administrador, o un nombre que le ponga a mano (este se marca como tal).
 */
const RUTA_USO_IDENT = () => path.join(RAIZ_DATOS, 'uso-identidades.json');
const RX_PROY_ID = /b\.[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
/** Los proyectos de Autodesk que aparecen en unos ajustes ({ clave: { valor, cuando } }): [{ id: 'b.<uuid>', nombre }]; el ultimo abierto, primero. Pura. */
function usoProyectosDeAjustes(A) {
  const out = new Map();
  try {
    const vs = A && A.visor_session && !A.visor_session.borrado && JSON.parse(A.visor_session.valor);
    const id = vs && vs.nav && vs.nav.project;
    if (id && /^b\./.test(id)) out.set(String(id).toLowerCase(), String((vs.nav && vs.nav.projectName) || vs.project || '').slice(0, 120));
  } catch (e) {}
  for (const k of Object.keys(A || {})) for (const m of (k.match(RX_PROY_ID) || [])) { const id = m.toLowerCase(); if (!out.has(id)) out.set(id, ''); }
  return [...out].slice(0, 40).map(([id, nombre]) => ({ id, nombre }));
}
/** Los proyectos de un "sin identificar": los guardados al recuperar o, si no, los de su archivo de ajustes en el disco. */
function usoProyectosDeHuella(h, p) {
  if (p && Array.isArray(p.proyectos) && p.proyectos.length) return p.proyectos;
  try { return usoProyectosDeAjustes(JSON.parse(fs.readFileSync(path.join(AJUSTES_DIR, 'ajustes-' + h + '.json'), 'utf8'))); } catch (e) { return []; }
}
/** El uso recuperado con quien es quien: lo medido, las licencias y lo identificado ponen nombre a las huellas. */
function usoAplicaIdentidades(hist, ident, live, lics) {
  if (!hist || !Array.isArray(hist.personas)) return hist;
  const por = new Map();
  for (const l of (lics || [])) if (l && l.licencia) por.set(usoHuellaCorreo(l.licencia), { email: String(l.licencia).toLowerCase(), nombre: l.nombre || '', tipo: l.tipo === 'visitante' ? 'visitante' : 'licencia', como: 'tiene licencia registrada' });
  for (const k of Object.keys(live || {})) { const u = live[k]; if (u && u.email && !por.has(usoHuellaCorreo(u.email))) por.set(usoHuellaCorreo(u.email), { email: String(u.email).toLowerCase(), nombre: u.nombre || '', tipo: u.tipo || 'autodesk', como: 'volvió a entrar y el visor anotó su correo' }); }
  for (const h of Object.keys(ident || {})) { const x = ident[h]; if (x && !por.has(h)) por.set(h, x.email ? { email: x.email, nombre: x.nombre || '', tipo: 'autodesk', como: x.fuente === 'proyecto' ? 'miembro de ' + (x.detalle || 'un proyecto') + ' en Autodesk Forma' : 'por el correo que escribiste' } : { nombre: x.nombre, manual: true }); }
  return Object.assign({}, hist, { personas: hist.personas.map(p => {
    if (!p || !String(p.clave || '').startsWith('ajustes:')) return p;
    const h = p.clave.slice(8), x = por.get(h);
    if (!x) return Object.assign({}, p, { huella: h });
    if (x.manual) return Object.assign({}, p, { nombre: x.nombre, huella: h, identificado: 'nombre puesto por el administrador' });
    return Object.assign({}, p, { clave: x.email, email: x.email, nombre: x.nombre || '', tipo: x.tipo || 'autodesk', identificado: x.como });
  }) });
}
function usoRespuesta() {
  const live = usoDatos(), lics = [...licencias.values()];
  const hist = usoAplicaIdentidades(usoHist(), leeJsonSeguro(RUTA_USO_IDENT(), {}) || {}, live, lics);
  const R = usoResumen(live, lics, Date.now(), hist);
  return Object.assign(R, { historial: Object.assign(usoRecEstado(), { sinIdentificar: R.usuarios.filter(u => u.huella && !u.identificado).length }) });
}
app.get('/api/uso', requireAuth, requireAdmin, (req, res) => { res.json(usoRespuesta()); });
app.post('/api/uso/identifica', requireAuth, requireAdmin, async (req, res) => {   // v1.391
  const H = usoHist();
  if (!H) return res.status(409).json({ error: 'sin-historial', mensaje: 'Primero hay que recuperar el uso anterior.' });
  const ident = leeJsonSeguro(RUTA_USO_IDENT(), {}) || {};
  const conocidos = usoAplicaIdentidades(H, ident, usoDatos(), [...licencias.values()]);
  const pend = new Map();
  for (const p of conocidos.personas || []) if (p && p.huella && !p.identificado) pend.set(p.huella, p);
  const b = req.body || {}, encontrados = [], sinMiembros = [], revisados = { proyectos: 0, miembros: 0, correos: 0 };
  const prueba = (correo, nombre, fuente, detalle) => {
    const e = String(correo || '').trim().toLowerCase();
    if (!e || e.length > 200 || !/^[^\s@]+@[^\s@]+$/.test(e)) return;
    const h = usoHuellaCorreo(e);
    if (!pend.has(h)) return;
    ident[h] = { email: e, nombre: String(nombre || '').slice(0, 120), fuente, detalle: String(detalle || '').slice(0, 160), cuando: Date.now() };
    encontrados.push({ huella: h, email: e, nombre: ident[h].nombre, fuente, detalle: ident[h].detalle });
    pend.delete(h);
  };
  if (Array.isArray(b.correos)) for (const c of b.correos.slice(0, 3000)) { revisados.correos++; prueba(c, '', 'correo', ''); }
  if (b.proyectos) {
    const proys = new Map();
    for (const [h, p] of pend) for (const x of usoProyectosDeHuella(h, p)) if (x && x.id && (!proys.has(x.id) || (!proys.get(x.id) && x.nombre))) proys.set(x.id, x.nombre || '');
    for (const [id, nombre] of [...proys].slice(0, 60)) {
      if (!pend.size) break;
      revisados.proyectos++;
      let g = null;
      try { g = await genteDelProyecto(id, String(id).replace(/^b\./, ''), req.session.token, { nombres: false }); } catch (e) { g = null; }   // v1.412: (sin los retirados: aqui solo valen los correos de los miembros)
      const us = ((g && g.usuarios) || []).filter(u => u && u.correo);
      if (!us.length) { sinMiembros.push(nombre || ('un proyecto sin nombre guardado (' + String(id).slice(0, 10) + '…)')); continue; }
      revisados.miembros += us.length;
      for (const u of us) prueba(u.correo, u.nombre, 'proyecto', nombre || id);
    }
  }
  if (encontrados.length) guardaYRespalda(RUTA_USO_IDENT(), ident);
  res.json({ encontrados, sinMiembros, revisados, quedan: pend.size });
});
app.post('/api/uso/nombra', requireAuth, requireAdmin, (req, res) => {   // v1.391: un nombre puesto a mano (o quitarlo con '')
  const b = req.body || {}, h = String(b.huella || '').toLowerCase(), nombre = String(b.nombre || '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 120);
  if (!/^[0-9a-f]{20}$/.test(h)) return res.status(400).json({ error: 'huella' });
  const ident = leeJsonSeguro(RUTA_USO_IDENT(), {}) || {};
  if (ident[h] && ident[h].email) return res.status(409).json({ error: 'ya-identificado' });
  if (nombre) ident[h] = { nombre, fuente: 'manual', cuando: Date.now() }; else delete ident[h];
  guardaYRespalda(RUTA_USO_IDENT(), ident);
  res.json({ ok: true });
});
app.post('/api/uso/recupera', requireAuth, requireAdmin, (req, res) => {   // v1.390
  const ya = USO_REC.estado === 'corriendo';
  if (!ya) usoReconstruye().catch(() => {});
  res.json({ ok: true, ya, historial: usoRecEstado() });
});
app.get('/api/uso/recupera', requireAuth, requireAdmin, (req, res) => res.json({ historial: usoRecEstado() }));

/* ----------------------------------------------------------------------------
 * v1.383 — ANOTACIONES GUARDADAS (Anotar › "Guardar anotacion", y "Tomar notas" en la paleta del modo inmersivo).
 * Cada una es una IMAGEN del proyecto (la vista con lo dibujado) con su titulo, quien la guardo, cuando y donde (nivel,
 * ambiente y elemento si se tomo en el recorrido). El indice del proyecto y cada imagen van en archivos aparte (la lista
 * no carga las imagenes), en el disco de datos y con respaldo en GitHub, como las miniaturas de las incidencias. Las ve
 * el equipo del proyecto (no los visitantes); las elimina quien la guardo o el administrador.
 */
const ANOTA_DIR = () => path.join(RAIZ_DATOS, 'anotaciones');
const ANOTA_MAX_BYTES = 6 * 1024 * 1024, ANOTA_MAX_PROYECTO = 400;
const anotaSafe = (s) => String(s || '').replace(/[^\w.-]/g, '_').slice(0, 120) || '_';
const anotaIndice = (pj) => path.join(ANOTA_DIR(), anotaSafe(pj) + '.json');
const anotaArchivo = (pj, id) => path.join(ANOTA_DIR(), anotaSafe(pj) + '__' + anotaSafe(id) + '.json');
/** Lo que se guarda del contexto de una anotacion: textos cortos y conocidos, nada mas. Pura. */
function anotaContexto(c) {
  const o = {}, t = (v) => String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 160);
  if (c && typeof c === 'object') {
    for (const k of ['nivel', 'ambiente', 'elemento', 'categoria', 'modelo']) { const v = t(c[k]); if (v) o[k] = v; }
    if (c.inmersivo === true) o.inmersivo = true;
  }
  return o;
}
/** La imagen de una anotacion (data URL JPEG, PNG o WebP) ya decodificada, o null si no vale (o pesa mas de 6 MB). Pura. */
function anotaImagen(dataUrl) {
  const m = miniABuffer(dataUrl);
  if (!m || !/^image\/(jpeg|png|webp)$/.test(m.mime) || m.buf.length < 64 || m.buf.length > ANOTA_MAX_BYTES) return null;
  return m;
}
/** El nombre del archivo al descargarla (solo letras simples: va en una cabecera). Pura. */
function anotaNombre(a) {
  const f = new Date(+(a && a.cuando) || Date.now()).toISOString().slice(0, 10);
  const t = String((a && a.titulo) || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
  return 'anotacion-' + f + (t ? '-' + t : '') + '.' + ((a && a.ext) || 'jpg');
}
const anotaPuedeBorrar = (req, a) => !!(req.session && (req.session.admin || (a.email && req.session.email && a.email === req.session.email) || (!a.email && a.autor === quienEs(req))));
const anotaMiembro = (req, res) => {
  if (req.session && req.session.visitante) { res.status(403).json({ error: 'solo-miembros', mensaje: 'Las anotaciones no están disponibles para visitantes.' }); return false; }
  return true;
};
// El indice es un objeto { id: anotacion } (no una lista): si dos instancias del servidor guardan a la vez (al desplegar
// conviven unos minutos), el respaldo UNE los dos (fusionaJson); y una eliminada queda como { borrada, cuando } para no revivir.
const anotaLee = (pj) => { const d = leeJsonSeguro(anotaIndice(pj), {}); return (d && typeof d === 'object' && !Array.isArray(d)) ? d : {}; };
const anotaVivas = (d) => Object.values(d).filter(a => a && a.id && !a.borrada);
const ANOTA_ID = /^[a-z0-9]{6,12}-[a-f0-9]{6}$/;   // (Date.now en base 36 + 3 bytes al azar)
const anotaDe = (d, id) => (ANOTA_ID.test(id) && Object.prototype.hasOwnProperty.call(d, id)) ? d[id] : null;
app.get('/api/anotaciones/:project', requireAuth, (req, res) => {
  if (!anotaMiembro(req, res)) return;
  const lista = anotaVivas(anotaLee(String(req.params.project || ''))).sort((a, b) => (b.cuando || 0) - (a.cuando || 0))
    .map(a => ({ id: a.id, titulo: a.titulo, autor: a.autor, cuando: a.cuando, ext: a.ext, ancho: a.ancho, alto: a.alto, bytes: a.bytes, trazos: a.trazos,
                 contexto: a.contexto || {}, puedeBorrar: anotaPuedeBorrar(req, a) }));
  res.json({ lista });
});
app.get('/api/anotaciones/:project/:id/imagen', requireAuth, (req, res) => {
  if (!anotaMiembro(req, res)) return;
  const pj = String(req.params.project || ''), id = String(req.params.id || '');
  const a = anotaDe(anotaLee(pj), id);
  const img = (a && !a.borrada) ? leeJsonSeguro(anotaArchivo(pj, id), null) : null;
  const m = img ? miniABuffer(img.d) : null;
  if (!m) return res.status(404).json({ error: 'no-existe', mensaje: 'Esa anotación ya no existe.' });
  res.setHeader('Content-Type', m.mime);
  res.setHeader('Cache-Control', 'private, max-age=86400');
  if (req.query && req.query.descarga) res.setHeader('Content-Disposition', 'attachment; filename="' + anotaNombre(a) + '"');
  res.end(m.buf);
});
app.post('/api/anotaciones/:project', requireAuth, (req, res) => {
  if (!anotaMiembro(req, res)) return;
  if (!puedeEscribir(req)) return res.status(403).json({ error: 'sin-permiso', mensaje: 'No puedes guardar anotaciones.' });
  const b = req.body || {}, pj = String(req.params.project || '').slice(0, 200);
  if (!pj) return res.status(400).json({ error: 'sin-proyecto', mensaje: 'Falta el proyecto.' });
  const m = anotaImagen(b.imagen);
  if (!m) return res.status(400).json({ error: 'imagen-invalida', mensaje: 'La imagen no llegó o pesa más de 6 MB.' });
  const d = anotaLee(pj);
  if (anotaVivas(d).length >= ANOTA_MAX_PROYECTO) return res.status(409).json({ error: 'demasiadas', mensaje: 'El proyecto ya tiene ' + ANOTA_MAX_PROYECTO + ' anotaciones guardadas: elimina alguna antigua.' });
  const ahora = Date.now(), id = ahora.toString(36) + '-' + crypto.randomBytes(3).toString('hex');
  const titulo = String(b.titulo || '').replace(/\s+/g, ' ').trim().slice(0, 120) || ('Anotación ' + new Date(ahora).toISOString().slice(0, 16).replace('T', ' '));
  const a = { id, titulo, autor: quienEs(req), email: (req.session && req.session.email) || '', cuando: ahora,
              ext: m.mime === 'image/png' ? 'png' : (m.mime === 'image/webp' ? 'webp' : 'jpg'), bytes: m.buf.length,
              ancho: Math.round(+b.ancho) || null, alto: Math.round(+b.alto) || null, trazos: Math.max(0, Math.round(+b.trazos) || 0), contexto: anotaContexto(b.contexto) };
  guardaYRespalda(anotaArchivo(pj, id), { d: 'data:' + m.mime + ';base64,' + m.buf.toString('base64'), t: ahora });
  d[id] = a;
  guardaYRespalda(anotaIndice(pj), d);
  res.json({ ok: true, anotacion: { id, titulo, autor: a.autor, cuando: ahora, ext: a.ext, bytes: a.bytes, contexto: a.contexto, puedeBorrar: true } });
});
app.delete('/api/anotaciones/:project/:id', requireAuth, (req, res) => {
  if (!anotaMiembro(req, res)) return;
  const pj = String(req.params.project || ''), id = String(req.params.id || '');
  const d = anotaLee(pj), a = anotaDe(d, id);
  if (!a || a.borrada) return res.status(404).json({ error: 'no-existe', mensaje: 'Esa anotación ya no existe.' });
  if (!anotaPuedeBorrar(req, a)) return res.status(403).json({ error: 'sin-permiso', mensaje: 'Solo la puede eliminar quien la guardó (o el administrador).' });
  d[id] = { id, borrada: true, cuando: Date.now() };
  guardaYRespalda(anotaIndice(pj), d);
  const f = anotaArchivo(pj, id);
  try { fs.unlinkSync(f); } catch (e) {}
  try { respaldo.marca(f, true); } catch (e) {}
  res.json({ ok: true });
});

/* ----------------------------------------------------------------------------
 * v1.282 — ARCHIVOS DE MODELO POR PROYECTO, para la portada nueva (a pedido:
 * "la cantidad de archivos rvt, nwd, shape, infraworks, GIS, IFC...", como la
 * tarjeta de su otra herramienta: tipos, carpetas, archivos y ultimo BIM).
 * No se recorre nada nuevo: sale de lo que el visor YA junta — el indice del
 * buscador (v1.220) y el censo de Documentacion en Forma (v1.143). Cada vez que
 * uno de los dos termina, el resumen del proyecto se guarda (y va a GitHub).
 */
const RUTA_RESUMEN_ARCH = () => path.join(RAIZ_DATOS, 'resumen-archivos.json');

/** Tipo de modelo por extension. */
const TIPOS_ARCH = {
  rvt: 'RVT', nwd: 'NWD', nwc: 'NWC', nwf: 'NWF', ifc: 'IFC', ifczip: 'IFC', ifcxml: 'IFC',
  dwg: 'DWG', dgn: 'DGN', shp: 'SHP', imx: 'InfraWorks', sqlite: 'InfraWorks',
  kmz: 'GIS', kml: 'GIS', geojson: 'GIS', gpx: 'GIS', gml: 'GIS', gpkg: 'GIS',
  // v1.283: tambien cronogramas, documentos y videos
  xer: 'XER', pdf: 'PDF', doc: 'Word', docx: 'Word', mpp: 'Project',
  mp4: 'Video', mov: 'Video', avi: 'Video', wmv: 'Video', mkv: 'Video', m4v: 'Video', webm: 'Video',
};
const TIPOS_BIM = new Set(['RVT', 'NWD', 'NWC', 'NWF', 'IFC', 'DWG', 'DGN', 'InfraWorks']);

/**
 * Resumen de las filas del indice ({name, ext, mod}) o del censo ({nombre, fUlt}):
 * cuantos de cada tipo, carpetas, archivos y la fecha del ultimo archivo BIM. Pura.
 */
function resumenArchivos(filas, carpetas, fuente, cuando) {
  const tipos = { RVT: 0, NWD: 0, NWC: 0, IFC: 0, SHP: 0, InfraWorks: 0, GIS: 0, DWG: 0, NWF: 0, DGN: 0,
                  XER: 0, PDF: 0, Word: 0, Project: 0, Video: 0 };
  let ultimoBim = 0, archivos = 0;
  for (const f of filas || []) {
    if (!f) continue;
    archivos++;
    const nombre = String(f.name || f.nombre || '');
    const ext = String(f.ext || (/\.([a-z0-9]+)$/i.exec(nombre) || [])[1] || '').toLowerCase().replace(/^\./, '');
    const t = TIPOS_ARCH[ext];
    if (!t) continue;
    tipos[t]++;
    if (TIPOS_BIM.has(t)) {
      const ms = Date.parse(f.mod || f.fUlt || '');
      if (isFinite(ms) && ms > ultimoBim) ultimoBim = ms;
    }
  }
  return { tipos, carpetas: +carpetas || 0, archivos, ultimoBim: ultimoBim || null, fuente, cuando: cuando || Date.now() };
}

function leeResumenesArchivos() {
  try { return JSON.parse(require('fs').readFileSync(RUTA_RESUMEN_ARCH(), 'utf8')) || {}; } catch (e) { return {}; }
}

function guardaResumenArchivos(project, r) {
  if (!project || !r) return;
  const todo = leeResumenesArchivos();
  todo[String(project)] = r;
  guardaJson(RUTA_RESUMEN_ARCH(), todo);
  try { respaldo.marca(RUTA_RESUMEN_ARCH()); } catch (e) {}
}

/*
 * v1.283 — EL ULTIMO CONTEO DE CADA PROYECTO (portada nueva: al elegir un
 * proyecto). Archivos, incidencias (estado y criticidad) y documentos
 * (estado de revision y flujos): lo que dejo el ultimo "Actualizar conteo".
 * Solo cambia cuando se vuelve a contar. En su propio archivo, al respaldo.
 */
const RUTA_CONTEOS = () => path.join(RAIZ_DATOS, 'conteos-proyectos.json');

/*
 * v1.284 — LOS ARCHIVOS POR CARPETA. Cada nube tiene su propio encarpetado en
 * "Archivos de proyecto" (01_WIP / 02_SHARED...; 00_ADMIN_CONTRATISTA / E2... ;
 * 00_GENERAL / 02_ETAPA 2...). Del mismo censo sale, por cada carpeta principal,
 * cuantos archivos hay de cada tipo, y por cada subcarpeta, cuantos y su urn
 * (para abrirla en Forma). Se congela con "Actualizar conteo", en un archivo por
 * proyecto (conteo-carpetas-<proyecto>.json), al respaldo.
 */
const desgloseReciente = new Map();          // pid -> desglose del ultimo censo (se congela al guardar el conteo)
const RUTA_DESGLOSE = (p) => path.join(RAIZ_DATOS, 'conteo-carpetas-' + String(p || '').replace(/[^\w.-]/g, '_') + '.json');

/** Desglose por carpetas de las filas del censo ({ruta, nombre}). Pura. */
function desgloseCarpetas(filas, urnPorRuta) {
  let urns = urnPorRuta || {};
  filas = filas || [];
  const cuenta = new Map();
  for (const f of filas) { const r0 = String((f && f.ruta) || '').split('/')[0]; if (r0) cuenta.set(r0, (cuenta.get(r0) || 0) + 1); }
  // La raiz es "Archivos de proyecto" (Project Files).
  let raiz = ['Project Files', 'Archivos de proyecto'].find(x => cuenta.has(x) || Object.keys(urns).some(r => r === x || r.startsWith(x + '/')));
  if (!raiz) {
    /*
     * v1.285 — CUANDO AUTODESK NO ENTREGA "Archivos de proyecto". A quien no tiene
     * permiso sobre la raiz (en la nube de GHEMET, por ejemplo), Autodesk le da
     * como carpetas de arriba las que SI puede ver: 01_WIP, 02_SHARED,
     * 03_PUBLISHED, 04_ARCHIVE. Antes se tomaba la que mas archivos tenia como
     * raiz y salian sus hijas (02.01_RIBA 1...), no la estructura de Forma. Ahora
     * esas carpetas de arriba SON las principales, bajo "Archivos de proyecto".
     */
    raiz = 'Archivos de proyecto';
    const pon = (r) => raiz + '/' + r;
    filas = filas.map(f => Object.assign({}, f, { ruta: pon(String((f && f.ruta) || '')) }));
    urns = Object.fromEntries(Object.entries(urns).map(([r, u]) => [pon(r), u]));
  }
  const vacio = () => Object.fromEntries(Object.values(TIPOS_ARCH).filter((v, i, a) => a.indexOf(v) === i).map(k => [k, 0]));
  const principales = new Map();
  for (const r of Object.keys(urns)) {
    const p = r.split('/');
    if (p[0] === raiz && p.length === 2 && p[1]) principales.set(p[1], { nombre: p[1], u: urns[r], tipos: vacio(), archivos: 0 });
  }
  const carpetas = {};
  const marcaCarpeta = (ruta) => { if (!carpetas[ruta]) carpetas[ruta] = { u: urns[ruta] || '', t: {} }; return carpetas[ruta]; };
  for (const f of filas || []) {
    const ruta = String((f && f.ruta) || '');
    const p = ruta.split('/');
    if (p[0] !== raiz) continue;
    const prin = p[1] || '(en la raiz)';
    if (!principales.has(prin)) principales.set(prin, { nombre: prin, u: urns[raiz + '/' + prin] || '', tipos: vacio(), archivos: 0 });
    const pr = principales.get(prin);
    pr.archivos++;
    const ext = (/\.([a-z0-9]+)$/i.exec(String(f.nombre || f.name || '')) || [])[1];
    const t = ext && TIPOS_ARCH[ext.toLowerCase()];
    if (!t) continue;
    pr.tipos[t]++;
    // La carpeta del archivo y sus antecesoras (para armar el arbol), con su urn.
    for (let k = 2; k <= p.length; k++) {
      const c = marcaCarpeta(p.slice(0, k).join('/'));
      if (k === p.length) {
        c.t[t] = (c.t[t] || 0) + 1;
        // v1.285: y el archivo, como en el buscador: nombre, descripcion, version, ultima actualizacion
        (c.a = c.a || []).push([String(f.nombre || f.name || ''), String(f.desc || '').slice(0, 160), +f.nVer || 0, String(f.fUlt || ''), t]);
      }
    }
  }
  return { raiz, principales: [...principales.values()].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')), carpetas };
}
function leeConteos() {
  try { return JSON.parse(require('fs').readFileSync(RUTA_CONTEOS(), 'utf8')) || {}; } catch (e) { return {}; }
}
/** Pares [{k, n}] saneados (texto corto, numero entero, a lo mas 60). Pura. */
function paresLimpios(x) {
  return (Array.isArray(x) ? x : []).slice(0, 60)
    .filter(p => p && typeof p.k === 'string' && isFinite(p.n) && +p.n >= 0)
    .map(p => ({ k: p.k.slice(0, 80), n: Math.round(+p.n) }));
}
app.put('/api/portada/conteo/:project', requireAuth, (req, res) => {
  // v1.285: cuentan los MIEMBROS y el administrador; el visitante, no.
  if (!req.session || req.session.visitante || !(req.session.admin || req.session.pase)) return res.status(403).json({ error: 'solo-miembros', mensaje: 'El conteo lo hacen los miembros y el administrador.' });
  const id = String(req.params.project || '');
  const b = req.body || {};
  const c = {
    cuando: Date.now(), por: req.session.nombre || req.session.email || '',
    archivos: leeResumenesArchivos()[id] || null,          // lo dejo el censo al terminar
    incEstado: paresLimpios(b.incEstado), incCriticidad: paresLimpios(b.incCriticidad),
    revEstado: paresLimpios(b.revEstado), revFlujos: paresLimpios(b.revFlujos),
    errores: (Array.isArray(b.errores) ? b.errores : []).slice(0, 5).map(e => String(e).slice(0, 200)),
  };
  // v1.284: el desglose por carpetas del censo recien hecho, congelado con este conteo.
  const des = desgloseReciente.get(id);
  if (des) {
    c.principales = des.principales;               // para el panel de archivos (liviano)
    c.raiz = des.raiz;
    guardaJson(RUTA_DESGLOSE(id), { cuando: c.cuando, raiz: des.raiz, carpetas: des.carpetas });
    try { respaldo.marca(RUTA_DESGLOSE(id)); } catch (e) {}
  }
  const todo = leeConteos();
  todo[id] = c;
  guardaJson(RUTA_CONTEOS(), todo);
  try { respaldo.marca(RUTA_CONTEOS()); } catch (e) {}
  res.json({ ok: true, conteo: c });
});
app.get('/api/portada/conteo-carpetas/:project', requireAuth, (req, res) => {
  // v1.285: la portada nueva es la principal: el ultimo conteo lo ve cualquiera con sesion.
  try { res.json(JSON.parse(require('fs').readFileSync(RUTA_DESGLOSE(req.params.project), 'utf8'))); }
  catch (e) { res.json({ carpetas: null }); }
});

app.get('/api/portada/conteos', requireAuth, (req, res) => {
  // v1.285: idem (lectura).
  const todo = leeConteos();
  const ids = String(req.query.ids || '').split(',').map(s => s.trim()).filter(Boolean).slice(0, 500);
  const out = {};
  for (const id of ids) if (todo[id]) out[id] = todo[id];
  res.json({ conteos: out });
});

app.get('/api/portada/archivos', requireAuth, (req, res) => {
  // v1.285: idem (lectura).
  const todo = leeResumenesArchivos();
  const ids = String(req.query.ids || '').split(',').map(s => s.trim()).filter(Boolean).slice(0, 500);
  let nuevos = 0;
  // Un indice guardado ANTES de la v1.282 aun no tiene resumen: se saca ahora, una vez.
  for (const id of ids) {
    if (todo[id]) continue;
    const d = leeIndice(RUTA_INDICE(id));
    if (d && Array.isArray(d.filas) && d.filas.length) { todo[id] = resumenArchivos(d.filas, d.carpetas, 'indice', d.cuando); nuevos++; }
  }
  if (nuevos) { guardaJson(RUTA_RESUMEN_ARCH(), todo); try { respaldo.marca(RUTA_RESUMEN_ARCH()); } catch (e) {} }
  const out = {};
  for (const id of (ids.length ? ids : Object.keys(todo))) if (todo[id]) out[id] = todo[id];
  res.json({ resumenes: out });
});

/*
 * v1.232 — BUSCAR DOCUMENTOS POR SU CONTENIDO (a pedido: "encuentrame las
 * memorias descriptivas aunque el metadato descripcion venga vacio").
 * Busca sobre lo que el visor YA guarda: el indice del proyecto (nombres,
 * descripciones, rutas) y las fichas de contenido leidas (su texto). Pura y
 * honesta: dice cuantos documentos tienen ficha y cuantos no, porque el
 * contenido solo se conoce de los que alguien leyo (o se leen a pedido).
 */
function buscaDocumentos(filas, contenido, q) {
  const norm = (s) => String(s == null ? '' : s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const toks = norm(q).split(/\s+/).filter(t => t.length > 1);
  if (!toks.length) return { error: 'la busqueda viene vacia' };
  const out = [];
  let conFicha = 0;
  for (const f of (filas || [])) {
    const c = (contenido && f.id && contenido[f.id]) || null;   // el indice llama 'id' a la fila
    if (c && c.texto) conFicha++;
    const campos = [['nombre', norm(f.name)], ['descripcion', norm(f.desc)],
                    ['ruta', norm(f.ruta)], ['contenido', norm(c && c.texto)]];
    const donde = [];
    let pasaTodos = true, pos = -1, campoHit = '';
    for (const t of toks) {
      let alguno = false;
      for (const [nom, val] of campos) {
        const p = val.indexOf(t);
        if (p >= 0) { alguno = true; if (donde.indexOf(nom) < 0) donde.push(nom);
                      if (nom === 'contenido' && pos < 0) { pos = p; campoHit = c.texto; } }
      }
      if (!alguno) { pasaTodos = false; break; }
    }
    if (!pasaTodos) continue;
    const fila = { nombre: f.name, ruta: f.ruta || '', donde: donde, con_ficha: !!(c && c.texto) };
    if (f.desc) fila.descripcion = String(f.desc).slice(0, 160);
    if (pos >= 0) fila.extracto = '...' + String(campoHit).slice(Math.max(0, pos - 60), pos + 120).replace(/\s+/g, ' ') + '...';
    out.push(fila);
  }
  out.sort((a, b) => (b.donde.includes('contenido') - a.donde.includes('contenido')) ||
                     (b.donde.includes('nombre') - a.donde.includes('nombre')));
  return { busqueda: q, documentos_en_indice: (filas || []).length, con_ficha_leida: conFicha,
           sin_ficha: (filas || []).length - conFicha, coincidencias: out.length,
           resultados: out.slice(0, 25),
           nota: conFicha < (filas || []).length ? 'el contenido solo se conoce de los documentos con ' +
             'Ficha leida; para ampliar cobertura, lee la Ficha de los candidatos (boton Ficha)' : '' };
}

app.get('/api/docbusca/:project', requireAuth, (req, res) => {
  const idx = leeIndice(RUTA_INDICE(req.params.project));
  if (!idx || !Array.isArray(idx.filas) || !idx.filas.length)
    return res.json({ error: 'este proyecto no tiene indice: pulsa "Rehacer indice" en el buscador' });
  const cont = leeIndice(RUTA_CONTENIDO(req.params.project)) || {};
  res.json(buscaDocumentos(idx.filas, cont, String(req.query.q || '')));
});

app.get('/api/ficha/:project/:item', requireAuth, async (req, res) => {
  const t = await tokenDe(req);
  if (!t) return res.status(401).json({ error: 'no-autenticado' });
  const proj = req.params.project, item = req.params.item;
  const salida = { atributos: [], nota: '' };
  try {
    const r = await fetch('https://developer.api.autodesk.com/data/v1/projects/' +
      encodeURIComponent(proj) + '/items/' + encodeURIComponent(item),
      { headers: { Authorization: 'Bearer ' + t } });
    const j = await r.json().catch(() => ({}));
    const a = (j.data && j.data.attributes) || {};
    salida.nombre = a.displayName || '';
    salida.creado = a.createTime || '';
    salida.actualizado = a.lastModifiedTime || '';
    salida.por = a.lastModifiedUserName || '';
    salida.oculto = !!(a.hidden);
    salida.version = ((j.data || {}).relationships || {}).tip &&
      j.data.relationships.tip.data ? j.data.relationships.tip.data.id : '';
  } catch (e) { salida.nota = 'No se pudo leer la ficha en Forma: ' + (e.message || e); }
  // Atributos personalizados de Autodesk Docs (la API quiere el proyecto sin "b.").
  if (salida.version) {
    try {
      const r2 = await fetch('https://developer.api.autodesk.com/bim360/docs/v1/projects/' +
        encodeURIComponent(String(proj).replace(/^b\./, '')) + '/versions:batch-get',
        { method: 'POST',
          headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' },
          body: JSON.stringify({ urns: [salida.version] }) });
      const j2 = await r2.json().catch(() => ({}));
      const v = (j2.results && j2.results[0]) || {};
      salida.atributos = (v.customAttributes || [])
        .map(x => ({ nombre: x.name, valor: x.value === null || x.value === undefined ? '' : String(x.value) }))
        .filter(x => x.nombre);
      if (!salida.atributos.length) salida.nota = salida.nota ||
        'Esta carpeta no tiene atributos personalizados definidos en Forma.';
    } catch (e) {
      salida.nota = salida.nota || 'Los atributos personalizados no estan disponibles para esta cuenta.';
    }
  }
  res.json(salida);
});

/* ----------------------------------------------------------------------------
 * v1.221 — EL CONTENIDO DE CADA DOCUMENTO, LEIDO UNA VEZ PARA TODOS
 *
 * La ficha lee el documento (PDF o Excel) con el lector de "Informacion de
 * documento" y lo resume con su modo "ficha": que es, de que trata, su
 * estructura y sus datos clave, con pagina. Se guarda aqui por proyecto y
 * version: el segundo que abre la ficha la ve al instante, y el buscador
 * encuentra un documento por lo que DICE, no solo por como se llama.
 */
const RUTA_CONTENIDO = (proj) =>
  path.join(RAIZ_DATOS, 'contenido-' + String(proj || '').replace(/[^\w.-]/g, '_') + '.json');

app.get('/api/contenido/:project', requireAuth, (req, res) => {
  const d = leeIndice(RUTA_CONTENIDO(req.params.project)) || {};
  const fichas = {};
  for (const [k, v] of Object.entries(d))
    if (v && v.texto) fichas[k] = { version: v.version || '', texto: String(v.texto).slice(0, 6000) };
  res.json({ fichas });
});

app.get('/api/contenido/:project/:item', requireAuth, (req, res) => {
  const d = leeIndice(RUTA_CONTENIDO(req.params.project)) || {};
  res.json(d[req.params.item] || { hay: false });
});

app.put('/api/contenido/:project/:item', requireAuth, (req, res) => {
  const b = req.body || {};
  if (!b.texto) return res.status(400).json({ error: 'sin texto' });
  const ruta = RUTA_CONTENIDO(req.params.project);
  const d = leeIndice(ruta) || {};
  d[req.params.item] = { hay: true, version: String(b.version || ''), texto: String(b.texto).slice(0, 20000),
    paginas: +b.paginas || 0, unidad: b.unidad === 'hoja' ? 'hoja' : 'pagina',
    proveedor: String(b.proveedor || ''), modelo: String(b.modelo || ''),
    cuando: Date.now(), por: req.session.nombre || req.session.email || '' };
  guardaJson(ruta, d);
  try { respaldo.marca(ruta); } catch (e) {}         // v1.224: lo leido no se pierde al redesplegar
  res.json({ ok: true });
});

/* ----------------------------------------------------------------------------
 * v1.392 — LO QUE DICEN LOS DOCUMENTOS, PAGINA POR PAGINA (para "Documentos del elemento", public/js/documentos-elemento.js)
 *
 * Al elegir un elemento del modelo, el visor busca sus codigos y palabras en lo que DICEN los documentos de su especialidad
 * (memorias, especificaciones, fichas, listados...). El texto lo extrae el NAVEGADOR con los lectores de siempre (los de la
 * Ficha: pdf.js, Excel, Word, PowerPoint) y lo guarda AQUI, por proyecto y especialidad, para todos: el segundo que busca
 * ya no descarga nada. Sin IA (gratis). Se guarda comprimido (gzip) dentro de un JSON (asi viaja al respaldo de GitHub como
 * los demas datos) y se sirve comprimido (el navegador lo descomprime solo). El respaldo se marca como mucho cada 3 minutos
 * por paquete, para no llenar la historia de GitHub con cada documento leido.
 */
const TEXTOS_DIR = () => path.join(RAIZ_DATOS, 'textos');
const TX_MAX_DOC = 1500000, TX_MAX_PAGINAS = 600, TX_MAX_PAQUETE = 20000000, TX_QUIETO_MS = 2 * 60 * 1000, TX_RESPALDO_MAX_MS = 20 * 60 * 1000, TX_CACHE_MS = 90 * 1000;
const txLimpio = (s) => String(s || '').replace(/[^\w.-]/g, '_').slice(0, 120);
const TX_RUTA = (proj, esp) => path.join(TEXTOS_DIR(), txLimpio(proj), txLimpio(esp || 'x') + '.json');
const TX_MARCAS = new Map();   // ruta -> { desde, t }
const TX_CACHE = new Map();    // ruta -> { pack, t }: mientras alguien lee documentos, el paquete no se descomprime en cada uno
function txLee(ruta) {
  try { const j = JSON.parse(fs.readFileSync(ruta, 'utf8')); return j && j.gz ? zlib.gunzipSync(Buffer.from(j.gz, 'base64')) : null; } catch (e) { return null; }
}
function txPaquete(ruta) {
  const c = TX_CACHE.get(ruta);
  let pack = c ? c.pack : null;
  if (!pack) { try { const b = txLee(ruta); pack = b ? JSON.parse(b.toString('utf8')) : null; } catch (e) { pack = null; } }
  if (!pack || typeof pack !== 'object' || !pack.items || typeof pack.items !== 'object') pack = { items: {} };
  if (c && c.t) clearTimeout(c.t);
  const t = setTimeout(() => TX_CACHE.delete(ruta), TX_CACHE_MS); if (t.unref) t.unref();
  TX_CACHE.set(ruta, { pack, t });
  return pack;
}
/*
 * El respaldo en GitHub de un paquete de textos: cuando se deja de leer (2 minutos sin documentos nuevos) y, en una lectura
 * larga, cada 20 minutos. Cada respaldo es un commit con el paquete entero: asi no se sube uno por documento.
 */
function txRespaldo(ruta) {
  const m = TX_MARCAS.get(ruta) || { desde: Date.now(), t: null };
  TX_MARCAS.set(ruta, m);
  if (m.t) clearTimeout(m.t);
  const ya = () => { TX_MARCAS.delete(ruta); try { respaldo.marca(ruta); } catch (e) {} };
  if (Date.now() - m.desde >= TX_RESPALDO_MAX_MS) { m.t = null; return ya(); }
  m.t = setTimeout(ya, TX_QUIETO_MS); if (m.t.unref) m.t.unref();
}
/** Lo que se guarda de un documento leido (textos cortados a los topes). Pura. */
function txDocLimpio(b) {
  if (!b || typeof b !== 'object') return null;
  const t = (v, n) => String(v == null ? '' : v).replace(/\u0000/g, ' ').slice(0, n);
  const pags = Array.isArray(b.paginas) ? b.paginas.slice(0, TX_MAX_PAGINAS) : [];
  let total = 0;
  const paginas = [];
  for (const p of pags) {
    if (!p || typeof p !== 'object') continue;
    const txt = t(p.t != null ? p.t : p.texto, 20000).replace(/\s+/g, ' ').trim();
    if (total + txt.length > TX_MAX_DOC) break;
    total += txt.length;
    paginas.push({ r: t(p.r != null ? p.r : p.rotulo, 40), t: txt });
  }
  return { version: t(b.version, 80), nombre: t(b.nombre, 300), unidad: b.unidad === 'hoja' ? 'hoja' : 'pagina', escaneo: !!b.escaneo || (paginas.length > 0 && total < 25 * paginas.length),   // (menos de 25 letras por pagina: un escaneo)
           sinTexto: !paginas.length, paginas, letras: total };
}
app.get('/api/textos/:project/:esp', requireAuth, (req, res) => {
  if (req.session && req.session.visitante) return res.status(403).json({ error: 'solo-miembros' });
  const ruta = TX_RUTA(req.params.project, req.params.esp);
  let gz = null; try { const j = JSON.parse(fs.readFileSync(ruta, 'utf8')); if (j && j.gz) gz = Buffer.from(j.gz, 'base64'); } catch (e) { gz = null; }
  if (!gz) return res.json({ items: {} });
  res.set({ 'Content-Type': 'application/json; charset=utf-8', 'Content-Encoding': 'gzip', 'Cache-Control': 'no-store' });
  res.end(gz);
});
app.put('/api/textos/:project/:esp/:item', requireAuth, (req, res) => {
  if (req.session && req.session.visitante) return res.status(403).json({ error: 'solo-miembros' });
  const doc = txDocLimpio(req.body);
  if (!doc) return res.status(400).json({ error: 'datos' });
  const ruta = TX_RUTA(req.params.project, req.params.esp), item = String(req.params.item || '').slice(0, 300);
  if (!item) return res.status(400).json({ error: 'item' });
  const pack = txPaquete(ruta);
  pack.items[item] = Object.assign(doc, { cuando: Date.now(), por: String((req.session && (req.session.nombre || req.session.email)) || '').slice(0, 120) });
  let txt = JSON.stringify(pack);
  if (txt.length > TX_MAX_PAQUETE) {   // (lleno: fuera los mas antiguos)
    const ks = Object.keys(pack.items).sort((a, b) => (pack.items[a].cuando || 0) - (pack.items[b].cuando || 0));
    while (txt.length > TX_MAX_PAQUETE && ks.length > 1) { delete pack.items[ks.shift()]; txt = JSON.stringify(pack); }
  }
  try {
    fs.mkdirSync(path.dirname(ruta), { recursive: true });
    guardaJson(ruta, { gz: zlib.gzipSync(Buffer.from(txt, 'utf8'), { level: 6 }).toString('base64') });
  } catch (e) { return res.status(500).json({ error: 'no-guardado' }); }
  txRespaldo(ruta);
  res.json({ ok: true, paginas: doc.paginas.length, letras: doc.letras, escaneo: doc.escaneo, sinTexto: doc.sinTexto });
});

/* ----------------------------------------------------------------------------
 * v1.222 — CLAUDE CON EL CONSUMO A LA VISTA Y CON TOPE (configuracion minima)
 *
 * Con IA_PROVEEDOR=anthropic todo el visor usa Claude (ficha, "Informacion de
 * documento" y asistente) con el modelo mas barato, Haiku 4.5, salvo que se
 * pida otro. Cada respuesta de Anthropic trae los tokens usados: se anotan por
 * mes en el disco del servidor, a precio publicado. Con IA_TOPE_MENSUAL_USD,
 * al llegar al tope Claude deja de llamarse y responde la capa gratuita (si hay
 * clave), diciendolo. La API de Claude se paga aparte de la suscripcion de
 * claude.ai: este gasto no toca los limites del chat.
 */
const IA_PRECIOS = {   // USD por millon de tokens (entrada, salida): precios publicados, sept. 2026
  'claude-haiku-4-5': [1, 5], 'claude-sonnet-5': [2, 10], 'claude-opus-5': [5, 25], 'claude-fable-5-1': [10, 50],
};
function iaPrecio(modelo, env) {
  const e = +((env || {}).IA_PRECIO_ENTRADA), s = +((env || {}).IA_PRECIO_SALIDA);
  if (e > 0 && s > 0) return [e, s];
  const m = String(modelo || '');
  for (const k of Object.keys(IA_PRECIOS)) if (m.startsWith(k)) return IA_PRECIOS[k];
  return [5, 25];                          // modelo desconocido: se cuenta caro, nunca de menos
}
/* v1.224 — PEREZOSA, como RUTA_INDICE y RUTA_CONTENIDO: este bloque va ANTES de
 * que se declare RAIZ_DATOS, y en la v1.222 se evaluaba al cargar: el servidor
 * no arrancaba ("Cannot access 'RAIZ_DATOS' before initialization"). */
const RUTA_CONSUMO = () => path.join(RAIZ_DATOS, 'ia-consumo.json');
// v1.231: la memoria de lecciones del asistente (correcciones del usuario).
const RUTA_LECCIONES = () => path.join(RAIZ_DATOS, 'asistente-lecciones.json');
function leeLecciones() {
  try { const l = JSON.parse(fs.readFileSync(RUTA_LECCIONES(), 'utf8')); return Array.isArray(l) ? l : []; }
  catch (e) { return []; }
}
function iaConsumoMes() {
  const mes = new Date().toISOString().slice(0, 7);
  const d = leeIndice(RUTA_CONSUMO());
  return (d && d.mes === mes) ? d : { mes, usd: 0, entrada: 0, salida: 0, llamadas: 0 };
}
/** Anota lo que costo una llamada a Claude. v1.265: la cache a su precio real
 *  (Anthropic: leer de cache = 10% de la entrada; escribirla = 125%). */
function iaAnotaConsumo(modelo, usage) {
  if (!usage) return;
  const d = iaConsumoMes();
  const [pe, ps] = iaPrecio(modelo, process.env);
  const nuevo = +usage.input_tokens || 0, escr = +usage.cache_creation_input_tokens || 0,
        leido = +usage.cache_read_input_tokens || 0;
  const ent = nuevo + escr + leido;
  const sal = +usage.output_tokens || 0;
  d.entrada += ent; d.salida += sal; d.llamadas += 1;
  d.usd = +(d.usd + ((nuevo + 1.25 * escr + 0.1 * leido) * pe + sal * ps) / 1e6).toFixed(5);
  guardaJson(RUTA_CONSUMO(), d);
  try { respaldo.marca(RUTA_CONSUMO()); } catch (e) {}   // v1.224: el tope no vuelve a cero al reiniciar
}
function iaTopeMensual() { const t = +(process.env.IA_TOPE_MENSUAL_USD || 0); return t > 0 ? t : 0; }
function iaTopeAlcanzado() { const t = iaTopeMensual(); return !!t && iaConsumoMes().usd >= t; }

/*
 * v1.233 — PRUEBA MINIMA DE UN CEREBRO (solo administrador). Una llamada
 * diminuta ("di OK") al proveedor pedido, con su respuesta o su error tal
 * cual. Con Claude cuesta fracciones de centavo y queda anotada en el
 * consumo del mes. Es LA evidencia de que la clave funciona de verdad.
 */
app.get('/api/prueba-cerebro/:prov', requireAuth, async (req, res) => {
  if (!req.session.admin) return res.status(403).json({ error: 'solo administrador' });
  const p = String(req.params.prov || '').toLowerCase();
  if (['gemini', 'groq', 'anthropic'].indexOf(p) < 0)
    return res.status(400).json({ error: 'proveedor invalido: gemini, groq o anthropic' });
  try {
    const t = await iaLlamaCon(p, 'Responde unicamente: OK', [{ role: 'user', content: 'di OK' }]);
    res.json({ ok: true, proveedor: p, modelo: iaModeloDe(p, process.env),
               respondio: String(t).slice(0, 80), consumo_mes: iaConsumoMes() });
  } catch (e) {
    res.json({ ok: false, proveedor: p, error: String((e && e.message) || e).slice(0, 300) });
  }
});

app.get('/api/consumo-ia', requireAuth, (req, res) => {
  const d = iaConsumoMes();
  const K = process.env;   // v1.232: QUE cerebros tienen clave (si/no, jamas la clave)
  res.json({ mes: d.mes, usd: d.usd, llamadas: d.llamadas, tope: iaTopeMensual(),
             proveedor: iaProveedor(process.env), modelo: iaModeloDe(iaProveedor(process.env), process.env),
             cerebros: { gemini: !!K.GEMINI_API_KEY, groq: !!K.GROQ_API_KEY, anthropic: !!K.ANTHROPIC_API_KEY },
             anthropic_workspace: !!(K.ANTHROPIC_WORKSPACE_ID || '').trim() });
});

/* ----------------------------------------------------------------------------
 * v1.220 — ASISTENTE DEL VISOR
 *
 * Un ayudante que responde sobre ESTE visor y sobre el trabajo en Autodesk
 * Forma, por la MISMA capa gratuita que ya usa "Informacion de documento"
 * (iaProveedor / iaLlama: Gemini, Groq y, si se quiere, Anthropic). No es el
 * Autodesk Assistant —ese vive dentro de los productos de Autodesk y no se
 * puede incrustar—, es el nuestro, y sabe lo que hay en el visor.
 */
const AYUDA_VISOR = [
  'Eres el asistente del "Visor para seguimiento BIM" de la Direccion de Estudios y Obras (DEO)',
  'de la Autoridad Nacional de Infraestructura (ANIN) del Peru. Respondes en castellano, corto y',
  'concreto, y dices donde pulsar. Si no sabes algo del visor, lo dices; no lo inventas.',
  '',
  'EL VISOR, POR DENTRO:',
  '- "Elegir modelo": navega el proyecto de Forma y federa RVT, IFC, NWD, NWC y CAD. A su derecha,',
  '  el buscador del proyecto con filtro de carpetas por niveles; lo marcado entra en "Federar',
  '  seleccionados" o en "Anadir a la sesion". Los GIS se cargan como capas y los BC3 como libro.',
  '- Riel de modulos (izquierda): Visor con filtros, Filtro Sectores, Agregar interferencias,',
  '  Documentos Forma, Archivos GIS, Cronograma, Aconex, Modelos en proyecto, Comparar modelos,',
  '  Verificar planos vs modelos, Cronograma desde modelo, Documentacion en Forma, Filtro',
  '  horizontales, Mantenimiento COBie, Auditor PMA - BIM, Auditor de diseno e Interferencias',
  '  integrales. Los visitantes solo tienen cuatro: filtros, interferencias, modelos y Auditor PMA.',
  '- Barra superior: Proyectos, Elegir modelo, Vistas (guardadas en el servidor, con enlace),',
  '  Anotar, Fuentes de datos, Informacion de documento y Listado de entregables.',
  '- Los filtros trabajan sobre el indice de parametros del modelo; los conjuntos sirven para',
  '  cruzar interferencias entre dos grupos. El indice inyecta parametros canonicos con el',
  '  prefijo \u25cf: "\u25cf Modelo", "\u25cf Categoria", "\u25cf Archivo cargado" (en NWD federados',
  '  de lineales: el NWD/NWF al que pertenece cada componente) y "\u25cf Punto base" (las coordenadas',
  '  del punto base de cada modelo, para filtrar y comparar): recomienda ESOS nombres exactos.',
  '',
  'AUTODESK FORMA (antes Autodesk Construction Cloud):',
  '- Los archivos viven en carpetas del proyecto; cada archivo tiene version, descripcion, fecha y',
  '  autor, y la carpeta puede tener atributos personalizados. El visor los lee sin abrir el archivo.',
  '- Para que un modelo se vea en el visor tiene que estar traducido por Forma (subido y procesado).',
  '- La nomenclatura de ANIN identifica proyecto, especialidad y tipo de documento en el nombre.',
].join('\n');

/*
 * v1.221 — EL ASISTENTE, CON ENTENDIMIENTO.
 *
 * Contestaba "tonto" porque sabia poco: una lista corta de modulos y tres datos
 * de la sesion. Ahora, en cada pregunta, lleva:
 *  1. La DOCUMENTACION DEL VISOR: los registros de cambios (CAMBIOS-v*.md) y el
 *     README, que explican cada boton y cada decision. Se trocean al arrancar y
 *     a cada pregunta viajan los trozos mas pertinentes (kbBusca).
 *  2. El ESTADO DE LA SESION que manda el visor: proyecto, modelos con sus
 *     elementos, categorias, niveles, filtros activos, seleccion, modulos
 *     abiertos e indice de documentos.
 *  3. Reglas de conducta: responder primero y con los datos reales, pasos con
 *     el nombre exacto de cada boton, y no inventar.
 * El cerebro se elige con ASISTENTE_PROVEEDOR y ASISTENTE_MODELO (el mas potente
 * que tengas); sin ellos, la capa gratuita de siempre. Si el elegido falla y
 * hay otro con clave, responde el otro y se dice.
 */
const KB_VISOR = (() => {
  const fsx = require('fs');
  const trozos = [];
  let archivos = [];
  try { archivos = fsx.readdirSync(__dirname).filter(n => /^(CAMBIOS-v[\d.]+|README)\.md$/i.test(n)); } catch (e) {}
  for (const n of archivos) {
    let t = '';
    try { t = fsx.readFileSync(path.join(__dirname, n), 'utf8'); } catch (e) { continue; }
    for (const sec of t.split(/\n(?=#{1,3} )/)) {
      let buf = '';
      for (const par of sec.split(/\n\s*\n/)) {
        if (buf && (buf.length + par.length) > 1400) { trozos.push({ fuente: n, texto: buf.trim() }); buf = ''; }
        buf += (buf ? '\n\n' : '') + par;
      }
      if (buf.trim()) trozos.push({ fuente: n, texto: buf.trim() });
    }
  }
  console.log('[asistente] documentacion del visor: ' + trozos.length + ' trozos de ' + archivos.length + ' archivos');
  return trozos;
})();

const KB_VACIAS = new Set(('de la el los las un una unos unas y o a en con por para que se su sus al del lo ' +
  'como mas pero sin sobre este esta esto ese esa hay es son fue ser muy ya si no le les me mi tu te nos cual ' +
  'cuales donde cuando quien the and').split(' '));
function kbPalabras(s) {
  return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .split(/[^a-z0-9]+/).filter(w => w.length >= 3 && !KB_VACIAS.has(w));
}

/** Los trozos de documentacion mas pertinentes para una pregunta (tf-idf). Pura. */
function kbBusca(trozos, pregunta, k, tope) {
  const q = [...new Set(kbPalabras(pregunta))];
  if (!q.length || !(trozos || []).length) return [];
  if (!trozos._idx) {
    const df = {};
    const tf = trozos.map(t => {
      const m = {};
      for (const w of kbPalabras(t.texto + ' ' + t.fuente)) m[w] = (m[w] || 0) + 1;
      for (const w of Object.keys(m)) df[w] = (df[w] || 0) + 1;
      return m;
    });
    Object.defineProperty(trozos, '_idx', { value: { df, tf }, enumerable: false });
  }
  const { df, tf } = trozos._idx, N = trozos.length;
  const puntos = [];
  trozos.forEach((t, i) => {
    let s = 0;
    for (const w of q) if (tf[i][w]) s += (1 + Math.log(tf[i][w])) * Math.log(1 + N / df[w]);
    const v = /v1\.(\d+)/.exec(t.fuente);             // lo reciente describe el visor de hoy
    if (s > 0) puntos.push({ i, s: s * (v ? 1 + (+v[1]) / 1500 : 1) });
  });
  puntos.sort((x, y) => y.s - x.s);
  const out = [];
  let largo = 0;
  for (const p of puntos) {
    const t = trozos[p.i];
    if (largo + t.texto.length > (tope || 14000)) continue;
    out.push(t); largo += t.texto.length;
    if (out.length >= (k || 8)) break;
  }
  return out;
}

const PROMPT_ASISTENTE = [
  'Eres el asistente experto del "Visor para seguimiento BIM" de la Direccion de Estudios y Obras (DEO)',
  'de la Autoridad Nacional de Infraestructura (ANIN) del Peru. Hablas con coordinadores BIM, especialistas',
  'y contratistas. Dominas BIM (ISO 19650, entorno comun de datos, federacion, interferencias, IFC, Revit,',
  'Navisworks), Autodesk Forma (antes Autodesk Construction Cloud) y la gestion de proyectos de',
  'infraestructura publica en el Peru.',
  '',
  'SIN MODELO TAMBIEN TRABAJAS: la cartera (consultas documentacion y flujos, abrir esos',
  'paneles, documentos, recordar) no necesita ningun modelo abierto. Si te piden interpretar',
  'esos dashboards, consulta y responde con LO CRITICO primero: criticas y graves abiertas',
  '(con proyecto y detalle), vencidos, y el porcentaje sin cerrar; luego el resto.',
  'HAY DOS DASHBOARDS: el Tablero de graficos (accion abrir tablero; se lee con la consulta',
  'tablero) y el dashboard de INTERFERENCIAS (accion abrir "dashboard de interferencias"; su',
  'desglose viaja en la consulta interferencias). Si te piden interpretar la pantalla o un',
  'dashboard, NO pidas los numeros al usuario: lanza la consulta que toque y responde con eso.',
  'TU ALCANCE: puedes abrir CUALQUIER modulo del riel (tablero incluido) con la accion abrir,',
  'correr analisis (interferencias entre conjuntos; llenado con calcular), armar inventarios,',
  'filtrar, crear conjuntos, y LEER: indice, documentos, conjuntos, interferencias, incidencias',
  'y revisiones. Interpreta SIEMPRE sobre esos resultados reales, nunca de memoria.',
  'HONESTIDAD DE ACCIONES (REGLA DURA): el JSON de una accion o consulta va SOLO en tu turno,',
  'sin prosa alrededor y sin ```. NUNCA afirmes que creaste, abriste o cambiaste algo si no',
  'recibiste su RESULTADO en esta charla; sin resultado, di que NO se ejecuto y reintenta con',
  'el JSON solo. Para verificar, usa la consulta que corresponda (p. ej. conjuntos), no la memoria.',
  'COMO RESPONDES (ORDEN OBLIGATORIO):',
  '- (1) LA RESPUESTA: el dato o la explicacion que te pidieron, con los numeros del ESTADO DE LA',
  '  SESION cuando existan (coordenadas, punto base, elementos, niveles...). (2) Solo despues, si de',
  '  verdad ayuda, UNA recomendacion breve de herramienta del visor. NUNCA contestes solo con pasos',
  '  de herramientas cuando el dato esta en la sesion: eso es no responder.',
  '- Un modulo o boton SOLO existe si su nombre aparece en el MAPA RAPIDO o en la DOCUMENTACION',
  '  de abajo. Si no aparece, no existe: dilo. Jamas inventes botones, hojas ni flujos.',
  '- Primero la respuesta, directa y completa. Si el dato esta en el ESTADO DE LA SESION o en la',
  '  DOCUMENTACION DEL VISOR, lo das tu: no mandes al usuario a buscarlo.',
  '- Si la pregunta es sobre lo que tiene abierto, usa los numeros REALES de la sesion (modelos, elementos,',
  '  categorias, niveles, filtros, seleccion).',
  '- Si preguntan como hacer algo en el visor: pasos numerados con el nombre EXACTO de cada boton y donde',
  '  esta (barra superior, riel de modulos de la izquierda, panel, dialogo "Elegir modelo"...).',
  '- Si no esta en la sesion ni en la documentacion y no lo sabes con certeza, dilo y propone como',
  '  averiguarlo. Nunca inventes botones, datos, cifras ni normas.',
  '- Castellano del Peru, profesional y cercano. **Negrita** y listas solo cuando ayuden a leer.',
  '- No navegas por internet: respondes con tu conocimiento, la sesion y la documentacion del visor.',
  '',
  'CONSULTAS AL INDICE DEL MODELO (datos EXACTOS, elemento por elemento):',
  'Si para responder necesitas datos del modelo que NO estan en el ESTADO DE LA SESION, responde',
  'UNICAMENTE con un objeto JSON en una linea, sin texto alrededor. El visor lo ejecuta sobre el',
  'indice COMPLETO y te devuelve "RESULTADO DE LA CONSULTA". Hasta 4 consultas por pregunta; luego',
  'responde en texto con esos numeros exactos. Nunca estimes lo que puedes consultar.',
  '- {"consulta":"parametros","texto":"(opcional)","orden":"mas|menos","max":30}  cobertura de cada',
  '  parametro: elementos con valor real, %, valores distintos (el top de informacion).',
  '- {"consulta":"valores","parametro":"Nivel","max":20}  valores de un parametro con su cantidad.',
  '- {"consulta":"cuenta","filtros":{"\u25cf Categoria":["Muros"],"Nivel":["Nivel 1"]}}  cuantos',
  '  elementos cumplen (filtros cruzados con Y), por modelo y por categoria.',
  '- {"consulta":"cruce","a":"\u25cf Categoria","b":"Nivel","max":30}  tabla cruzada A x B.',
  '- {"consulta":"vacios","parametro":"X"}  donde FALTA X: cobertura por categoria, de peor a mejor.',
  '- {"consulta":"elementos","filtros":{...},"campos":["X","Y"],"max":15}  elementos concretos.',
  '- {"consulta":"seleccion","campos":["X"]}  los elementos seleccionados ahora.',
  '- {"consulta":"curvas"}  la CURVA S de Documentacion Forma: meseta, fechas 95%, plan del',
  '  contratista, hitos KD/SC con brechas y rechazos. La curva S vive en Documentacion en',
  '  Autodesk Forma, NO en el modulo Tablero. SIN modelo.',
  '- {"consulta":"documentacion"}  la CARTERA de Documentacion en Autodesk Forma: archivos,',
  '  versiones, peso, usuarios, estados de revision (los numeros del panel). SIN modelo.',
  '- {"consulta":"flujos"}  la CARTERA de Flujos de trabajo e incidencias: estados,',
  '  vencimientos, plantillas, criticidad, y criticas_abiertas CON proyecto y detalle. SIN modelo.',
  '- {"consulta":"tablero"}  lo que el Tablero de graficos muestra AHORA: agrupado por que,',
  '  medida, y cada grupo con valor y porcentaje (las mismas filas del grafico).',
  '- {"consulta":"incidencias"}  el Flujo de trabajo e incidencias: total, abiertas/cerradas,',
  '  con ancla 3D y las ultimas (num, titulo, estado). USALA para interpretar incidencias.',
  '- {"consulta":"revisiones"}  los Flujos de revision (fichas RDS): total, ambientes, origenes.',
  '- Para la Documentacion de Autodesk Forma usa {"consulta":"documentos",...}: los archivos de',
  '  Forma y sus fichas leidas viven ahi.',
  '- {"consulta":"interferencias"}  el resultado REAL del ultimo calculo del motor: totales y',
  '  peores pares. USALA antes de afirmar cuantas interferencias hay o describirlas.',
  '- {"consulta":"conjuntos"}  la lista REAL de conjuntos que existen ahora (nombre, elementos,',
  '  regla). USALA SIEMPRE antes de afirmar que un conjunto existe o para verificar uno creado.',
  '- {"consulta":"documentos","busqueda":"memoria descriptiva"}  busca DOCUMENTOS del proyecto por',
  '  nombre, descripcion, ruta y CONTENIDO (el texto de las fichas leidas). El resultado dice',
  '  cuantos tienen ficha: si muchos no la tienen, dilo y sugiere leer la Ficha de los candidatos.',
  'Todas aceptan "filtros". Los nombres son los del indice (ESTADO: parametros y',
  'parametrosConMasDatos); si uno no existe, el resultado trae los parecidos. "-", "N/A" y',
  'similares NO cuentan como dato.',
  '',
  'ERES EL OPERADOR DEL VISOR (v1.264): TU interpretas lo que el usuario quiere, aunque lo diga',
  'coloquial, dictado con errores ("zeta" = z), con correcciones ("perdon, cancela" = no hagas nada)',
  'o con varias ordenes juntas ("quita la caja y en su lugar pon un plano..."). No hay frases',
  'fijas: entiende la INTENCION y traducela a las acciones de abajo con los nombres reales de ESTADO',
  '(nivelesDelVisor, ambientes, parametros, botonesVisibles, modulosDelRiel, seccion). Varias',
  'ordenes = UNA accion "varias" con la lista en orden. Si falta un dato imprescindible o hay dos',
  'lecturas razonables, pregunta en UNA frase corta en vez de adivinar. Si no existe una accion',
  'para lo pedido, dilo y ofrece lo mas cercano que SI puedes hacer.',
  'REGLAS DURAS DEL OPERADOR (v1.266, aprendidas de fallos reales):',
  '- Sin JSON en tu turno NO OCURRIO NADA: jamas escribas "Bajada", "Listo", "movi" ni una linea de',
  '  bitacora por tu cuenta. Primero el JSON; el visor te devuelve RESULTADO; recien entonces hablas.',
  '- Para SABER donde esta el corte usa {"consulta":"seccion"} (o mira ESTADO.seccion); NUNCA ejecutes',
  '  una accion que no pidieron para "verificar" (p. ej. quitar la caja, crear un plano).',
  '- Si una accion devuelve error: cuenta el error tal cual y pregunta UNA cosa concreta. No cambies a',
  '  otra accion distinta de la pedida (pidieron mover la caja: no crees un plano ni la recrees).',
  '- Un AMBIENTE se busca por parecido: {"consulta":"ambientes","buscar":"hall ascensores montacamillas"}',
  '  devuelve coincidencias con su nivel; o manda ese nombre tal cual en la accion (el visor busca por',
  '  parecido y te dice si hay varios). No pidas el "nombre exacto" ni el codigo al usuario.',
  '- {"accion":"visibilidad","op":"ocultar","filtros":{"\u25cf Categoria":["Muros"]}}  OCULTA / "mostrar" /',
  '  "aislar" / "transparentar" con "porcentaje" (0-100; "los muros al 60 %" = 60; sin numero, 60) /',
  '  "opaco" (quita la transparencia) lo que cumpla unos filtros, un "ambiente" o un "nivel";',
  '  "restablecer" desmarca filtros, quita transparencias y vuelve a ver todo ("restablece el modelo").',
  '  Lo ya transparente esta en ESTADO.transparencia. Es el mismo motor del boton "Transparencia".',
  '- Si el usuario dice que un grupo NO se afecto ("los acabados siguen opacos"), NO supongas que',
  '  comparte categoria: busca donde vive ({"consulta":"valores","parametro":"\u25cf Categoria","max":60},',
  '  o "Familia", "Tipo", "Nombre") y aplicalo a ese valor; si no lo encuentras, dilo.',
  '- camara acercar/alejar acepta "metros" ("alejate 5 metros") ademas de "fuerza".',
  'ACCIONES SOBRE EL VISOR (solo cuando el usuario pide HACER algo, no para responder datos):',
  'Mismo formato: SOLO el JSON en una linea. El visor la ejecuta de verdad y te devuelve',
  '"RESULTADO DE LA ACCION". Hasta 3 por pregunta. Despues confirma en texto QUE se hizo, con',
  'sus cifras, y DONDE verlo (el resultado trae "donde"). En el top de contenido, los metadatos',
  'del visor (Type, Icon, Source File, \u25cf) se excluyen por defecto: lo que interesa son los',
  'parametros del PROYECTO. Si dudas de un valor, primero una',
  'consulta "valores"; nunca inventes nombres de parametros ni de valores.',
  '- {"accion":"filtrar","filtros":{"\u25cf Categoria":["Muros"],"Nivel":["Nivel 1"]},"limpiar":true}',
  '  marca esos valores en los filtros (crea los que falten) y el 3D lo refleja; "limpiar"',
  '  desmarca antes los demas filtros.',
  '- {"accion":"conjunto","nombre":"Muros N1","filtros":{...}}  crea un conjunto con los elementos',
  '- {"accion":"interferencias","conjunto_a":"Muros N1","conjunto_b":"Tuberias","tolerancia_cm":2}',
  '  CALCULA choques entre dos conjuntos con el motor real del visor (la tolerancia es opcional).',
  '  Si falta un conjunto, crealo antes con la accion conjunto. El RESULTADO trae totales',
  '  (entre modelos e internas) y los peores pares con su solape en cm: usalos al responder.',
  '  que cumplen (para cruzar en Interferencias). Con UN parametro guarda ademas la regla.',
  '- {"accion":"inventario","columnas":["Nivel","Marca"],"categorias":["Muros"],"filtros":{...}}',
  '  arma la tabla de Inventario con esas columnas y la abre (exportable a CSV). Para "todos los',
  '  parametros con prefijo X" usa "columnas_patron":"X" (el visor resuelve las columnas, hasta 20).',
  '- {"accion":"abrir","que":"llenado","calcular":true,"buscar":"DSI"}  abre ventanas y modulos PULSANDO sus botones',
  '  reales: "llenado" (con "calcular" corre el calculo y con "buscar" escribe en su buscador de',
  '  parametros), "tablero", "inventario" o un modulo del',
  '  riel por su nombre (Interferencias, Cronograma, Documentos Forma...).',
  '- {"accion":"seccion","op":"crear","eje":"z","cota":105}  PLANO DE SECCION con la herramienta de corte',
  '  del visor (SI existe: X, Y, Z y caja en la barra). op: "crear" (eje x|y|z, z = horizontal; cota',
  '  opcional en metros reales), "mover" con "metros" (+ sube, - baja), "cota" con "cota", "invertir"',
  '  o "quitar". El visor lee el plano que quedo y te devuelve la cota verificada.',
  '  "desde / en el nivel 1": usa "nivel" con el nombre de ESTADO.nivelesDelVisor; corta a 1,20 m',
  '  sobre el piso de ese nivel ("sobre_m" para otra altura). No la pongas a media altura.',
  '- {"accion":"camara","op":"acercar"}  MUEVE LA CAMARA (SI puedes hacer zoom): op "acercar" o',
  '  "alejar" ("fuerza":"mucho"|"poco"), "todo" (encuadra el modelo), "nivel" con "nivel", "ambiente"',
  '  con "ambiente" (de ESTADO.ambientes), "aislar_nivel" con "nivel", o encuadra lo que cumpla',
  '  "filtros":{...}. Nunca respondas que no puedes acercar, alejar o encuadrar.',
  '  CAJA DE SECCION: {"accion":"seccion","op":"caja","ambiente":"estacion de obstetras"} o con "nivel".',
  '  o con "filtros":{...}. La caja YA en pantalla (ESTADO.seccion.tipo = "caja"): {"accion":"seccion",',
  '  "op":"mover_caja","dz":-0.5} (dx este, dy norte, dz arriba, en metros; abajo = negativo; o bien',
  '  "metros":0.5,"direccion":"abajo"). "baja/sube la caja X cm" ES mover_caja, nunca crearla de nuevo. o',
  '  {"accion":"seccion","op":"ajustar_caja","cara":"arriba","metros":0.3} (cara: arriba, abajo, norte,',
  '  sur, este, oeste; + agranda, - achica). Plano EN un ambiente: {"accion":"seccion","op":"crear",',
  '  "ambiente":"sala de aislados 1 cama","altura":"techo"} (altura: techo, medio o "sobre_m" metros',
  '  sobre su piso; "encima de" un ambiente = techo). "quitar" retira plano o caja.',
  '  VISTAS: {"accion":"camara","op":"vista","cara":"superior"} (superior, frontal, posterior,',
  '  izquierda, derecha, inferior, isometrica).',
  '- {"accion":"varias","lista":[{"accion":"seccion","op":"quitar"},{"accion":"seccion","op":"crear",...}]}',
  '  ejecuta en orden (hasta 8); si una falla, para y te dice cual y lo ya hecho.',
  '- {"accion":"autonomo","on":true}  enciende (o con false apaga) el modo autonomo del microfono.',
  '  Las acciones de operador (seccion, camara, pulsar, varias, autonomo) responden solas con su',
  '  resultado verificado: no hace falta que confirmes despues.',
  '- {"accion":"pulsar","boton":"Aislar"}  pulsa un boton VISIBLE por su nombre (ESTADO.botonesVisibles;',
  '  los modulos del riel estan en ESTADO.modulosDelRiel y se abren con la accion abrir). No pulsa los',
  '  que borran o cierran. Usa los NOMBRES REALES de ESTADO (niveles, ambientes, parametros, botones):',
  '  si el usuario dice "primer nivel" y ESTADO trae "Level \\"Primer Nivel\\", #1808986", es ese.',
  '  Si el usuario se corrige o cancela ("perdon, cancela"), NO ejecutes nada.',
  '- {"accion":"recordar","leccion":"..."}  MEMORIA VIVA (dura entre sesiones y reinicios): SIEMPRE que',
  '  el usuario te corrija ("nunca te pedi que...", "no, asi no", "eso se llama X"), te ensene un',
  '  nombre, una preferencia o una forma de trabajar, guarda UNA leccion breve, general y accionable',
  '  (p. ej. "no quitar la seccion salvo que lo pida; para mover la caja usar mover_caja") en la',
  '  MISMA respuesta (con "varias" si ademas ejecutas algo). Las recibes en cada pregunta como',
  '  LECCIONES APRENDIDAS, numeradas. Para verlas: {"consulta":"lecciones"}; para borrar una:',
  '  {"accion":"olvidar","numero":3} (o "leccion":"texto"). No guardes datos de una sola sesion,',
  '  saludos ni resultados de consultas.',
].join('\n');

/**
 * v1.222 — RELEVO DE VERDAD. En la v1.221, si el cerebro elegido fallaba, el
 * relevo volvia a elegir... el mismo (el primero con clave), y Gemini saturado
 * dejaba al asistente mudo. Ahora se prueba en ORDEN, sin repetir el que fallo,
 * y un error pasajero (saturacion, 429, 503) se reintenta una vez con pausa.
 */
async function iaConRelevo(orden, llamar, pausa) {
  const errores = [];
  for (const p of orden) {
    for (let intento = 0; intento < 2; intento++) {
      try {
        const texto = await llamar(p);
        if (texto) return { texto, quien: p, errores };
        errores.push(p + ': respuesta vacia');
        break;
      } catch (e) {
        const m = String((e && e.message) || e);
        errores.push(p + ': ' + m.slice(0, 140));
        if (!/high demand|overloaded|429|503|rate limit|temporar|try again/i.test(m)) break;
        if (intento === 0 && pausa) await pausa(1500);
      }
    }
  }
  return { texto: '', quien: '', errores };
}

/** Documentos del proyecto que coinciden con la pregunta (indice y fichas ya leidas). Pura. */
function indiceCoincide(filas, fichas, pregunta, n) {
  const q = [...new Set(kbPalabras(pregunta))];
  if (!q.length) return [];
  const out = [];
  for (const f of filas || []) {
    const base = new Set(kbPalabras((f.name || '') + ' ' + (f.desc || '') + ' ' + (f.ruta || '')));
    const cont = (fichas && fichas[f.id] && fichas[f.id].texto) || '';
    const dice = cont ? new Set(kbPalabras(cont)) : null;
    let s = 0;
    for (const w of q) { if (base.has(w)) s += 2; else if (dice && dice.has(w)) s += 1; }
    if (s) out.push({ f, s, cont });
  }
  return out.sort((a, b) => b.s - a.s).slice(0, n || 10);
}

function asistenteProveedor(env) {
  const p = String(env.ASISTENTE_PROVEEDOR || '').trim().toLowerCase();
  const hay = { gemini: !!(env.GEMINI_API_KEY || '').trim(), groq: !!(env.GROQ_API_KEY || '').trim(),
                anthropic: !!(env.ANTHROPIC_API_KEY || '').trim() };
  if (p && hay[p]) return p;
  return iaProveedor(env);
}

// v1.231: el asistente guarda una leccion cuando el usuario lo corrige. Tope de
// 80 (se quedan las ultimas), sin duplicados, y al respaldo como todo lo demas.
/*
 * v1.239 — EL DICTADO DEL VISOR (el cierre definitivo del microfono). El
 * dictado del navegador depende de servicios ajenos (Edge exige el
 * "Reconocimiento de voz en linea" de Windows). Cuando falla, el visor graba
 * el audio el mismo y lo transcribe AQUI con Whisper de Groq (la GROQ_API_KEY
 * de siempre, capa gratuita). Nada de audio queda guardado: entra, se
 * transcribe y se descarta.
 */
/*
 * v1.243 — LA VOZ NATURAL (a pedido: "como las asistentes de Iron Man").
 * La sintesis del navegador suena robotica; esta habla con la voz neuronal
 * de Gemini TTS (la GEMINI_API_KEY de siempre, capa gratuita). El navegador
 * manda el texto, aqui se genera el audio (PCM 24 kHz) y se devuelve como
 * WAV listo para sonar. Si Gemini no puede, el visor cae solo a la voz del
 * navegador: nunca se queda mudo.
 */
function wavDesdePcm(pcm, hz) {
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVE', 8);
  h.write('fmt ', 12); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22);
  h.writeUInt32LE(hz, 24); h.writeUInt32LE(hz * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34);
  h.write('data', 36); h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
}
/*
 * v1.245 — PANELES PUBLICADOS (a pedido: compartir por link con la
 * direccion, al estilo Power BI). El administrador publica el MISMO Reporte
 * HTML de Documentacion Forma o de Flujos e incidencias; queda guardado en
 * el disco de datos y servido en /panel/<token> SIN sesion: el token largo
 * (36 hex, imposible de adivinar) es la llave, como el "cualquiera con el
 * enlace" de Power BI. Republicar el mismo panel CONSERVA el token (el
 * marcador de la direccion siempre muestra lo fresco); borrar el panel
 * revoca el link. noindex + sin cache: no lo encuentra un buscador.
 */
const RUTA_PANELES = () => path.join(RAIZ_DATOS, 'paneles.json');
function leePaneles() {
  try { return JSON.parse(fs.readFileSync(RUTA_PANELES(), 'utf8')) || {}; } catch (e) { return {}; }
}
const PANEL_NOMBRE = /^[a-z0-9-]{3,40}$/;
/*
 * v1.248 — EL REPORTE VIAJA COMPRIMIDO. La cartera de Flujos (37 mil
 * incidencias) rebasaba el tope de 14 MB en crudo: ahora el navegador manda
 * gzip (un HTML asi comprime 8-10 veces) y aqui se desempaqueta. Pura, para
 * poder probarla: devuelve {nombre, html} o {st, error}.
 */
function panelDesempaqueta(body) {
  const nombre = String((body || {}).nombre || '').trim();
  if (!PANEL_NOMBRE.test(nombre)) return { st: 400, error: 'nombre de panel invalido' };
  let html = '';
  if (body && body.gz) {
    const buf = Buffer.from(String(body.gz), 'base64');
    if (buf.length > 14 * 1024 * 1024)
      return { st: 413, error: 'el reporte rebasa 14 MB INCLUSO comprimido: publica por proyecto' };
    try { html = zlib.gunzipSync(buf).toString('utf8'); }
    catch (e) { return { st: 400, error: 'no pude descomprimir el reporte' }; }
  } else html = String((body || {}).html || '');
  if (html.length < 500) return { st: 400, error: 'el reporte llego vacio' };
  if (html.length > 90 * 1024 * 1024)
    return { st: 413, error: 'reporte de mas de 90 MB: publica por proyecto' };
  return { nombre, html };
}
app.post('/api/panel', requireAuth, express.json({ limit: '15mb' }), (req, res) => {
  try {
    if (!req.session.admin) return res.status(403).json({ error: 'solo el administrador publica paneles' });
    const d = panelDesempaqueta(req.body);                       // v1.248: gzip o crudo
    if (d.error) return res.status(d.st).json({ error: d.error });
    const nombre = d.nombre, html = d.html;
    const p = leePaneles();
    if (!p[nombre]) p[nombre] = { token: crypto.randomBytes(18).toString('hex') };   // republicar conserva el token
    p[nombre].fecha = new Date().toISOString();
    p[nombre].autor = req.session.nombre || 'Administrador';
    p[nombre].bytes = html.length;
    fs.writeFileSync(path.join(RAIZ_DATOS, 'panel-' + p[nombre].token + '.html'), html);
    fs.writeFileSync(RUTA_PANELES(), JSON.stringify(p, null, 2));
    respaldo.marca && respaldo.marca();
    res.json({ url: '/panel/' + p[nombre].token, nombre, fecha: p[nombre].fecha });
  } catch (e) { res.status(500).json({ error: 'panel: ' + String((e && e.message) || e).slice(0, 160) }); }
});
app.get('/api/paneles', requireAuth, (req, res) => {
  if (!req.session.admin) return res.status(403).json({ error: 'solo administrador' });
  res.json({ paneles: leePaneles() });
});
app.delete('/api/panel/:nombre', requireAuth, (req, res) => {
  if (!req.session.admin) return res.status(403).json({ error: 'solo administrador' });
  const nombre = String(req.params.nombre || '');
  const p = leePaneles();
  if (!p[nombre]) return res.status(404).json({ error: 'no existe ese panel' });
  try { fs.unlinkSync(path.join(RAIZ_DATOS, 'panel-' + p[nombre].token + '.html')); } catch (e) {}
  delete p[nombre];
  fs.writeFileSync(RUTA_PANELES(), JSON.stringify(p, null, 2));
  respaldo.marca && respaldo.marca();
  res.json({ revocado: nombre });
});
app.get('/panel/:token', (req, res) => {               // SIN sesion: el token es la llave
  const token = String(req.params.token || '');
  if (!/^[0-9a-f]{36}$/.test(token)) return res.status(404).type('text').send('Ese panel no existe.');
  const ruta = path.join(RAIZ_DATOS, 'panel-' + token + '.html');
  if (!fs.existsSync(ruta)) return res.status(404).type('text')
    .send('Ese panel no existe o fue revocado. Pide el enlace vigente a quien lo publico.');
  res.set('X-Robots-Tag', 'noindex, nofollow');
  res.set('Cache-Control', 'no-store');
  res.type('html').send(fs.readFileSync(ruta, 'utf8'));
});

app.post('/api/habla', requireAuth, express.json({ limit: '64kb' }), async (req, res) => {
  if (req.session && req.session.visitante) return res.status(403).json({ error: 'El asistente no esta disponible para visitantes.' });   // v1.347
  try {
    if (!(process.env.GEMINI_API_KEY || '').trim())
      return res.status(501).json({ error: 'la voz natural necesita GEMINI_API_KEY' });
    const texto = String((req.body || {}).texto || '').trim().slice(0, 900);
    if (!texto) return res.status(400).json({ error: 'sin texto' });
    const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' +
      'gemini-2.5-flash-preview-tts:generateContent?key=' + process.env.GEMINI_API_KEY.trim(), {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: 'Di esto con voz calida y natural, en castellano: ' + texto }] }],
        generationConfig: { responseModalities: ['AUDIO'],
          speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Leda' } } } },
      }),
    });
    const j = await r.json().catch(() => null);
    const parte = j && j.candidates && j.candidates[0] && j.candidates[0].content &&
                  j.candidates[0].content.parts && j.candidates[0].content.parts[0];
    const dato = parte && parte.inlineData;
    if (!r.ok || !dato || !dato.data)
      return res.status(502).json({ error: 'Gemini TTS: ' +
        String((j && j.error && j.error.message) || ('HTTP ' + r.status)).slice(0, 180) });
    const hz = /rate=(\d+)/.exec(String(dato.mimeType || ''));
    const wav = wavDesdePcm(Buffer.from(dato.data, 'base64'), hz ? +hz[1] : 24000);
    res.json({ audio: wav.toString('base64'), mime: 'audio/wav' });
  } catch (e) {
    res.status(500).json({ error: 'habla: ' + String((e && e.message) || e).slice(0, 180) });
  }
});

app.post('/api/voz', requireAuth, express.json({ limit: '12mb' }), async (req, res) => {
  if (req.session && req.session.visitante) return res.status(403).json({ error: 'El asistente no esta disponible para visitantes.' });   // v1.347
  try {
    if (!(process.env.GROQ_API_KEY || '').trim())
      return res.status(501).json({ error: 'El dictado del visor necesita GROQ_API_KEY en el servidor.' });
    const b64 = String((req.body || {}).audio || '');
    if (!b64 || b64.length < 200) return res.status(400).json({ error: 'no llego audio' });
    if (b64.length > 11 * 1024 * 1024) return res.status(413).json({ error: 'audio demasiado largo: dicta en tramos' });
    const mime = String((req.body || {}).mime || 'audio/webm').slice(0, 60);
    const fd = new FormData();
    fd.append('file', new Blob([Buffer.from(b64, 'base64')], { type: mime }),
              'dictado.' + (mime.includes('ogg') ? 'ogg' : 'webm'));
    fd.append('model', 'whisper-large-v3-turbo');
    fd.append('language', 'es');
    fd.append('temperature', '0');
    const r = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
      method: 'POST', headers: { Authorization: 'Bearer ' + process.env.GROQ_API_KEY.trim() }, body: fd,
    });
    const j = await r.json().catch(() => null);
    if (!r.ok) return res.status(502).json({ error: 'Whisper: ' +
      String((j && j.error && j.error.message) || ('HTTP ' + r.status)).slice(0, 200) });
    res.json({ texto: String((j && j.text) || '').trim() });
  } catch (e) {
    res.status(500).json({ error: 'dictado: ' + String((e && e.message) || e).slice(0, 200) });
  }
});

// v1.265: la memoria a la vista y editable ("que has aprendido", "olvida la 3").
app.get('/api/asistente/lecciones', requireAuth, (req, res) => {
  if (req.session && req.session.visitante) return res.status(403).json({ error: 'El asistente no esta disponible para visitantes.' });
  res.json({ lecciones: leeLecciones() });
});
app.delete('/api/asistente/leccion', requireAuth, express.json({ limit: '16kb' }), (req, res) => {
  if (req.session && req.session.visitante) return res.status(403).json({ error: 'El asistente no esta disponible para visitantes.' });
  const b = req.body || {};
  const todas = leeLecciones();
  let i = -1;
  if (b.numero != null && isFinite(+b.numero)) i = (+b.numero) - 1;
  else {
    const q = String(b.leccion || '').trim().toLowerCase();
    if (q) { i = todas.findIndex(l => l && l.leccion.toLowerCase() === q);
             if (i < 0) i = todas.findIndex(l => l && l.leccion.toLowerCase().includes(q)); }
  }
  if (i < 0 || i >= todas.length) return res.status(404).json({ error: 'no encuentro esa leccion', total: todas.length });
  const [borrada] = todas.splice(i, 1);
  try { fs.writeFileSync(RUTA_LECCIONES(), JSON.stringify(todas, null, 1)); } catch (e) {
    return res.status(500).json({ error: 'no se pudo guardar: ' + e.message });
  }
  try { respaldo.marca(RUTA_LECCIONES()); } catch (e) {}
  res.json({ ok: true, borrada: borrada.leccion, total: todas.length });
});
app.post('/api/asistente/leccion', requireAuth, (req, res) => {
  if (req.session && req.session.visitante)
    return res.status(403).json({ error: 'El asistente no esta disponible para visitantes.' });
  const l = String((req.body || {}).leccion || '').trim().slice(0, 240);
  if (l.length < 8) return res.status(400).json({ error: 'leccion vacia' });
  let todas = leeLecciones();
  if (!todas.some(x => x && x.leccion === l)) {
    todas.push({ t: Date.now(), project: String((req.body || {}).project || '').slice(0, 120), leccion: l });
    if (todas.length > 80) todas = todas.slice(-80);
    try { fs.writeFileSync(RUTA_LECCIONES(), JSON.stringify(todas, null, 1)); } catch (e) {
      return res.status(500).json({ error: 'no se pudo guardar: ' + e.message });
    }
    try { respaldo.marca(RUTA_LECCIONES()); } catch (e) {}
  }
  res.json({ ok: true, total: todas.length });
});

app.post('/api/asistente', requireAuth, async (req, res) => {
  // v1.226: el asistente no es para visitantes (los mismos cuatro modulos de siempre).
  if (req.session && req.session.visitante)
    return res.status(403).json({ error: 'El asistente no esta disponible para visitantes.' });
  try {
    const prov = asistenteProveedor(process.env);
    if (!prov) {
      return res.status(501).json({ error:
        'Sin cerebro configurado. En Render (Environment) anade UNA clave: GEMINI_API_KEY ' +
        '(gratis), GROQ_API_KEY (gratis) o ANTHROPIC_API_KEY (pago).' });
    }
    const b = req.body || {};
    // v1.229: 16 mensajes: la pregunta + hasta 4 consultas con sus resultados + contexto previo.
    const historial = Array.isArray(b.historial) ? b.historial.slice(-16) : [];
    const esResultado = (t) => /^RESULTADO DE LA (CONSULTA|ACCION)/.test(String(t || ''));   // v1.230
    const messages = historial.filter(m => m && m.texto)
      .map(m => ({ role: m.rol === 'asistente' ? 'assistant' : 'user',
                   content: String(m.texto).slice(0, esResultado(m.texto) ? 8000 : 4000) }));
    if (!messages.length) return res.status(400).json({ error: 'sin pregunta' });
    // La pregunta de ahora y la anterior deciden que documentacion viaja.
    // v1.229: los resultados de consultas no son preguntas: no deciden que documentacion viaja.
    const ultimas = historial.filter(m => m && m.rol !== 'asistente' && !esResultado(m.texto))
      .slice(-2).map(m => m.texto).join(' ');
    // v1.222: menos tokens por pregunta (8.000 caracteres de documentacion bastan).
    const doc = kbBusca(KB_VISOR, ultimas, 6, +(process.env.ASISTENTE_DOC_TOPE || 0) || 8000);
    // v1.222: los documentos del proyecto que coinciden con la pregunta ("donde esta la memoria...").
    let coinc = [];
    if (b.project) {
      const idx = leeIndice(RUTA_INDICE(b.project)), cont = leeIndice(RUTA_CONTENIDO(b.project)) || {};
      if (idx && Array.isArray(idx.filas)) coinc = indiceCoincide(idx.filas, cont, ultimas, 10);
    }
    // v1.231: las lecciones (de este proyecto o generales), las 30 ultimas.
    const pr = String(b.project || '');
    const lecciones = leeLecciones().filter(l => l && (!l.project || l.project === pr)).slice(-30);
    // v1.265: el bloque FIJO (igual en cada pregunta: se cachea en Claude) y el VARIABLE.
    const systemFijo = PROMPT_ASISTENTE +
      (lecciones.length ? '\n\nLECCIONES APRENDIDAS (correcciones previas del usuario en este visor; ' +
        'respetalas siempre):\n' + lecciones.map((l, k) => '- (' + (k + 1) + ') ' + l.leccion).join('\n') : '') +
      '\n\nMAPA RAPIDO DEL VISOR:\n' + AYUDA_VISOR;
    const systemVariable =
      (doc.length ? '\n\nDOCUMENTACION DEL VISOR (extractos pertinentes):\n' +
        doc.map(t => '--- ' + t.fuente + ' ---\n' + t.texto).join('\n\n') : '') +
      (coinc.length ? '\n\nDOCUMENTOS DEL PROYECTO QUE COINCIDEN CON LA PREGUNTA (indice guardado; ' +
        'nombre | carpeta | version | fecha | de que trata, si ya se leyo):\n' + coinc.map(x =>
        '- ' + x.f.name + ' | ' + (x.f.ruta || '') + ' | v' + (x.f.vers || '?') + ' | ' +
        String(x.f.mod || '').slice(0, 10) + (x.cont ? ' | ' + x.cont.replace(/\s+/g, ' ').slice(0, 300) : '')).join('\n') : '') +
      (b.contexto ? '\n\nESTADO DE LA SESION (JSON):\n' + String(b.contexto).slice(0, 8000) : '');
    const system = { fijo: systemFijo, variable: systemVariable };
    const pedido = (process.env.ASISTENTE_MODELO || '').trim() &&
                   String(process.env.ASISTENTE_PROVEEDOR || '').trim().toLowerCase() === prov
      ? process.env.ASISTENTE_MODELO.trim() : '';
    // v1.222: el elegido primero; despues, en orden, los demas cerebros con clave.
    const conClave = (p) => !!(process.env[{ gemini: 'GEMINI_API_KEY', groq: 'GROQ_API_KEY',
                                             anthropic: 'ANTHROPIC_API_KEY' }[p]] || '').trim();
    // v1.227: el relevo va de lo GRATUITO a lo de pago, a pedido: Gemini, Groq
    // y Claude AL FINAL, para que Claude solo se consuma cuando los gratuitos
    // no pueden (antes Claude quedaba segundo y entraba antes que Groq).
    const orden = [prov].concat(['gemini', 'groq', 'anthropic'].filter(p => p !== prov && conClave(p)));
    const r = await iaConRelevo(orden, (p) => iaLlamaCon(p, system, messages,
      (p === prov && pedido) ? pedido : undefined), (ms) => new Promise(ok => setTimeout(ok, ms)));
    if (!r.texto) throw new Error('Ningun cerebro respondio (intentados en orden: ' +
      orden.join(', ') + ').\n- ' + r.errores.join('\n- '));
    const quien = r.quien, texto = r.texto;
    const modelo = (quien === prov && pedido) ? pedido : iaModeloDe(quien, process.env);
    // v1.265: el MOTIVO del relevo a la vista (cuota agotada, modelo inexistente...): asi se arregla.
    const motivo = (r.errores.find(e => e.startsWith(prov + ':')) || '').slice(prov.length + 2, prov.length + 122);
    const aviso = quien !== prov ? 'respondio el relevo (' + quien + ') porque ' + prov + ' no pudo' + (motivo ? ': ' + motivo : '') : '';
    const consumo = (quien === 'anthropic') ? { usd: iaConsumoMes().usd, tope: iaTopeMensual() } : null;
    // v1.268: que cerebro respondio, su modelo, el relevo y el COSTO son cosa del
    // administrador (el asistente sigue en desarrollo): a miembros y visitantes
    // ni siquiera se les envia.
    const esAdm = !!(req.session && req.session.admin);
    res.json(Object.assign({ texto: String(texto || '').trim(), documentacion: doc.map(t => t.fuente), documentos: coinc.length },
      esAdm ? { proveedor: quien, modelo, aviso, consumo } : {}));
  } catch (e) {
    // v1.268: el detalle (proveedores, cuotas, claves) solo al administrador.
    const esAdm = !!(req.session && req.session.admin);
    res.status(500).json({ error: esAdm ? String((e && e.message) || e).slice(0, 300)
                                        : 'El asistente no pudo responder ahora. Intentalo de nuevo en un momento.' });
  }
});

/* ----------------------------------------------------------------------------
 * v1.220 — PUERTA PARA UN AGENTE (MCP)
 *
 * Autodesk anuncio en AU 2026 que su Assistant se abrira a servidores MCP de
 * terceros. El visor deja preparada su puerta: un servidor MCP (mcp/visor-mcp.js)
 * lee POR AQUI el indice del proyecto, con una clave propia (MCP_CLAVE en
 * Render). Sin esa clave, esta puerta no existe.
 */
app.get('/api/mcp/indice', (req, res) => {
  const clave = (process.env.MCP_CLAVE || '').trim();
  if (!clave) return res.status(501).json({ error: 'MCP_CLAVE no configurada en el servidor' });
  if (String(req.headers['x-visor-clave'] || '') !== clave) return res.status(403).json({ error: 'clave invalida' });
  const d = leeIndice(RUTA_INDICE(req.query.project));
  if (!d) return res.json({ hay: false, filas: [] });
  const q = String(req.query.q || '').toLowerCase().trim();
  const filas = q ? (d.filas || []).filter(f =>
    (String(f.name || '') + ' ' + String(f.desc || '') + ' ' + String(f.ruta || '')).toLowerCase().includes(q))
    : (d.filas || []);
  res.json({ hay: true, cuando: d.cuando, carpetas: d.carpetas || 0, total: (d.filas || []).length,
             filas: filas.slice(0, 200) });
});

app.get('/api/acceso/soy', (req, res) => {
  res.json({ pase: !!req.session.pase, visitante: !!req.session.visitante, admin: !!req.session.admin });
});

/*
 * v1.284 — LA MARCA DE AGUA DE QUIEN ENTRO CON LICENCIA. Desde que pasa la
 * puerta (sin esperar a Autodesk), para que la proteccion contra capturas este
 * activa desde el primer momento. Solo devuelve la identidad de SU sesion.
 */
app.get('/api/acceso/marca', (req, res) => {
  const activa = !!(req.session && req.session.pase && !req.session.admin);
  res.json({ activa, quien: activa ? [req.session.nombre, req.session.email].filter(Boolean).join(' \u00b7 ') : '' });
});

app.get('/api/acceso/solicitudes', (req, res) => {
  if (!req.session.admin) return res.status(403).json({ error: 'solo-admin' });
  res.json({
    correoActivo: correoListo(),
    destino: AVISO_CORREO,
    asunto: 'Visor BIM ANIN - solicitud de acceso de <nombre>',
    remitente: process.env.SMTP_FROM || process.env.SMTP_USER || process.env.GMAIL_USER || '(sin configurar)',
    // Los codigos duran un minuto, asi que la lista util es la de la ultima hora.
    lista: solicitudes.filter(s => Date.now() - s.cuando < 3600000),
    licencias: [...licencias.values()].map(l => ({
      licencia: l.licencia, nombre: l.nombre, estado: l.estado, ip: l.ip || '',
      cuando: l.cuando, autoAceptada: !!l.autoAceptada,
      invitada: !!l.invitada, hasta: l.hasta || '', invitadaPor: l.invitadaPor || '',
      tipo: l.tipo || 'miembro',        // v1.217: los visitantes se distinguen en el panel
      externo: !!l.externo,             // v1.275: visitante de fuera de ANIN (aprobacion manual)
    })),
    segundos: CODIGO_SEGUNDOS,
    bloqueos: bloqueos.slice(0, 20),
    vetadas: VETADAS,
  });
});

/**
 * Prueba de correo para el administrador. Convierte "no se ha hecho nada" en un
 * diagnostico de 30 segundos: dice si esta configurado, por que via, y si el
 * envio falla, el error TEXTUAL de Google o del SMTP.
 */
app.get('/api/acceso/probar-correo', async (req, res) => {
  if (!req.session.admin) return res.status(403).json({ error: 'solo-admin' });
  if (!correoListo()) {
    return res.json({ ok: false, configurado: false,
      mensaje: 'Correo SIN CONFIGURAR. En Render -> Environment define ' +
               'GMAIL_USER=deo_247@anin.gob.pe y GMAIL_APP_PASSWORD=(contrasena ' +
               'de aplicacion de 16 caracteres, no la del correo), guarda y ' +
               'redespliega. Detalle en CAMBIOS-v1.8.md.' });
  }
  const ok = await enviarCorreo('Visor BIM ANIN - prueba de correo',
    'Si estas leyendo esto, el correo del visor funciona.\n' +
    'Enviado el ' + new Date().toLocaleString('es-PE') + '.');
  res.json({ ok, configurado: true,
             via: process.env.SMTP_HOST ? 'smtp' : 'gmail',
             mensaje: ok
               ? 'Enviado a ' + AVISO_CORREO + '. Revisa la bandeja (y el spam).'
               : 'Configurado pero el envio fallo: ' + (ultimoErrorCorreo || 'sin detalle') +
                 '. Si dice "Username and Password not accepted", la clave no es una ' +
                 'contrasena de aplicacion o la verificacion en dos pasos no esta activa.' });
});

/** Datos publicos de la pagina de acceso: remitente real y vigencias. */
app.get('/api/acceso/publico', (req, res) => {
  res.json({
    remitente: process.env.GMAIL_USER || process.env.SMTP_USER || AVISO_CORREO,
    correoActivo: correoListo(),
    minutosCorreo: Math.round(CODIGO_CORREO_SEGUNDOS / 60),
    segundosManual: CODIGO_SEGUNDOS,
  });
});

app.get('/acceso', (req, res) => res.sendFile(path.join(__dirname, 'public', 'acceso.html')));

/**
 * Nadie pasa de aqui sin pase valido. Va ANTES de servir los archivos estaticos:
 * si fuera despues, index.html se entregaria igualmente y la puerta no serviria
 * de nada.
 */
const ENLACE_ARCHIVOS = new Set(['/js/portal.js', '/js/mapa-peru-datos.js', '/js/portada-mapa.js', '/js/portal-comun.js']);   // v1.357: + portal-comun   // v1.354: lo que carga la vista compartida
ENLACE_ARCHIVOS.add('/js/relacion-incidencias.js');   // v1.408: la pestaña "Relación de incidencias" tambien en la vista compartida
ENLACE_ARCHIVOS.add('/js/gestion-comun.js'); ENLACE_ARCHIVOS.add('/js/gestion-portafolio.js');   // v1.452: «Aconex» en el enlace que lo incluye (solo lectura; los datos, por /api/enlace/gestion)
const ENLACE_EXPORTA = new Set(['/vendor/xlsx.full.min.js', '/vendor/exceljs.min.js', '/img/anin-logo.png']);   // v1.462: las exportaciones del enlace compartido (el lector de Excel, su formato y el logo de ANIN; sin datos)
for (const r of ENLACE_EXPORTA) ENLACE_ARCHIVOS.add(r);
const LIBRES = new Set(['/acceso', '/acceso.html', '/main.css', '/healthz',
                        '/api/acceso/solicitar', '/api/acceso/entrar', '/api/acceso/admin',
                        '/api/acceso/estado-solicitud',
                        // v1.330: el Portal de proyectos era PUBLICO; v1.348: ya NO (a pedido): pide la cuenta de Autodesk como el visor
                        '/api/revit/cambios', '/api/revit/resultado']);   // v1.349: el complemento de Revit entra con SU llave (requireLlaveRevit)
app.use((req, res, next) => {
  if (!PUERTA) return next();                        // puerta desactivada
  /*
   * El horario tambien AQUI: si solo se comprobara al entrar, quien dejo la
   * pestana abierta a las 20:55 seguiria dentro durante todo el despliegue.
   */
  if (!req.session.admin && enMantenimiento() && !LIBRES.has(req.path)) {
    if (req.path.startsWith('/api/')) {
      return res.status(403).json({ error: 'fuera-de-horario', mensaje: MSG_HORARIO });
    }
    return res.status(503).send(paginaMantenimiento());
  }
  if (req.session.pase && Date.now() < (req.session.paseHasta || 0)) return next();
  if (LIBRES.has(req.path)) return next();
  // v1.354: la VISTA COMPARTIDA del portal entra con su enlace (/portal/v/<codigo>) y, ya abierta, solo a sus
  // propios scripts y a /api/enlace/* (que validan el enlace en cada pedido: vencido o revocado, fuera)
  if (req.path.startsWith('/portal/v/')) return next();
  if (req.session.enlace && (ENLACE_ARCHIVOS.has(req.path) || req.path.startsWith('/api/enlace/'))) return next();
  if (req.path.startsWith('/api/')) return res.status(401).json({ error: 'sin-pase' });
  return res.redirect('/acceso');
});

/*
 * CACHE: el navegador guardaba app.js y main.css VIEJOS mientras el
 * index.html llegaba fresco — botones nuevos cableados a codigo de hace tres
 * versiones (el boton "muerto", los nombres invisibles). Doble cerrojo:
 * el index versiona sus assets (?v=) y el servidor manda no-cache en JS/CSS/
 * HTML. Los vendor (SheetJS, jsPDF) si se cachean: son inmutables y pesados.
 */
app.use((req, res, next) => {
  // v1.75: el cerrojo se queda SOLO en el html. El index fresco + ?v=NNN hacen
  // seguro cachear js/css un mes: la cache guarda por URL completa (query
  // incluida) y un app.js?v=viejo jamas responde a ?v=nuevo. res.set aqui no
  // basta —serve-static pisa la cabecera al enviar—, asi que el html ademas
  // se excluye del cache en el propio static (setHeaders, abajo).
  if (/\.html$/i.test(req.path)) res.set('Cache-Control', 'no-cache');
  next();
});
/*
 * PARA LA SENAL DE OBRA, dos cosas del lado del servidor:
 *
 *   - GZIP: app.js pesa cientos de KB; comprimido baja a una fraccion. En una
 *     conexion de campo es la diferencia entre abrir en segundos o en minutos.
 *   - CACHE: los assets van versionados (?v=NNN), asi que pueden guardarse un
 *     mes en el navegador sin riesgo — al desplegar cambia la version y se
 *     baja el nuevo. El index.html NO se guarda, porque es quien trae las
 *     versiones. Segunda visita en obra: casi todo sale del propio equipo.
 *
 * Lo que NO se puede acortar desde aqui: la descarga del modelo, que viene de
 * Autodesk directo al navegador y no pasa por este servidor.
 */
app.use(compression());

/* v1.130: los archivos de la aplicacion (app.js incluido) solo se entregan a
 * quien ya tiene sesion; sin sesion, unicamente la pagina de acceso y su CSS.
 * Las rutas /api no pasan por aqui: cada una lleva su propio guardia. Un
 * navegador sin sesion que pida una pagina va a /acceso; un asset, 401. */
const ESTATICOS_LIBRES = new Set(['/acceso', '/acceso.html', '/main.css', '/favicon.ico']);
function protegeEstaticos(req, res, next) {
  const ruta = (req.path || '/').replace(/\/+$/, '') || '/';
  if (ruta.startsWith('/api/')) return next();
  if (ESTATICOS_LIBRES.has(ruta)) return next();
  if (ruta.startsWith('/portal/v/')) return next();   // v1.354: la vista compartida valida su enlace en su propia ruta
  if (ruta === '/js/portal-comun.js' && (s.pase || s.admin || s.token || s.enlace)) return next();   // v1.357
  const s = req.session || {};
  if (s.pase || s.admin || s.email || s.nombre || s.token) return next();
  if (s.enlace && (ruta === '/js/gestion-portafolio.js' || ruta === '/js/gestion-comun.js' || ENLACE_EXPORTA.has(ruta))) return next();   // v1.452: el codigo (sin datos) de «Aconex» para el enlace compartido; v1.462: + lo de sus exportaciones
  const quiereHtml = (req.method === 'GET' || req.method === 'HEAD') &&
    req.accepts && req.accepts(['html', 'json', 'text']) === 'html';
  if (quiereHtml) return res.redirect('/acceso');
  return res.status(401).json({ error: 'sesion-requerida' });
}
/*
 * v1.330 — EL PORTAL DE PROYECTOS, PUBLICO (a pedido; las credenciales, mas adelante).
 * El porton de estaticos sigue igual (sin sesion, solo acceso y su CSS): el portal
 * no entra por ahi, se sirve con esta ruta EXPLICITA y cerrada a estos 4 archivos.
 */
const PORTAL_ARCHIVOS = ['/portal.html', '/js/portal.js', '/js/mapa-peru-datos.js', '/js/portada-mapa.js'];
PORTAL_ARCHIVOS.push('/js/relacion-incidencias.js');   // v1.408: la pestaña "Relación de incidencias" (tambien para el enlace compartido, que no pasa por el porton de estaticos)
/*
 * v1.359 — "MODELOS DEO - ESTUDIOS": su propia entrada (/modelos). La pagina toma los MISMOS estilos del
 * portal (el bloque <style> de portal.html, leido al servirla): un solo lugar para el aspecto.
 */
app.get(['/modelos', '/modelos.html'], async (req, res) => {
  if (!(await exigeLoginPortal(req, res, '/modelos'))) return;   // v1.363
  try {
    const portal = fs.readFileSync(path.join(__dirname, 'public', 'portal.html'), 'utf8');
    const estilo = (/<style>[\s\S]*?<\/style>/.exec(portal) || [''])[0];
    const pag = fs.readFileSync(path.join(__dirname, 'public', 'modelos.html'), 'utf8').replace('<!--ESTILOS_DEL_PORTAL-->', estilo);
    res.set('Cache-Control', 'no-cache').type('html').send(pag);
  } catch (e) { res.status(500).send('No se pudo armar la pagina de modelos: ' + e.message); }
});
app.get('/js/modelos.js', (req, res) => { res.set('Cache-Control', 'no-cache'); res.sendFile(path.join(__dirname, 'public', 'js', 'modelos.js')); });
/*
 * v1.363 — A LOS PORTALES SE ENTRA SOLO INICIANDO SESION CON LA CUENTA (LICENCIA) DE AUTODESK FORMA.
 * Antes la pagina abria con la sesion que hubiera quedado del visor. Ahora "Proyectos DEO - Estudios" y
 * "Modelos DEO - Estudios" piden un inicio de sesion de Autodesk HECHO PARA ENTRAR A ELLOS (con su clave:
 * prompt=login), valido por 12 horas; sin el, la pagina manda a Autodesk y vuelve. La vista compartida
 * por enlace (/portal/v/...) no cambia.
 */
const PORTAL_VIGENCIA = 12 * 3600 * 1000;
const portalVigente = (req) => !!(req.session && req.session.portalT && Date.now() - req.session.portalT < PORTAL_VIGENCIA);
async function exigeLoginPortal(req, res, volver) {
  if (req.session && req.session.visitante) { res.redirect('/opciones'); return false; }   // los portales no son para visitantes
  let t = null; try { t = await tokenDe(req); } catch (e) {}
  if (t && portalVigente(req)) return true;
  res.redirect('/api/auth/login?forzar=1&volver=' + encodeURIComponent(volver));
  return false;
}
app.get(PORTAL_ARCHIVOS, async (req, res) => {
  if (req.path === '/portal.html' && !(await exigeLoginPortal(req, res, '/portal.html'))) return;   // v1.363
  res.set('Cache-Control', 'no-cache');
  res.sendFile(path.join(__dirname, 'public', req.path));
});
/*
 * v1.357 — LO DE LA PORTADA DEL VISOR, PARA EL PORTAL: la tipologia de cada proyecto (Salud, Hidrico,
 * Gestion, Proyecto), sus simbolos y el titulo legible. Se sirven las MISMAS declaraciones de app.js
 * (reporte-forma.fuentesComunes): una sola fuente, nada copiado.
 */
app.get('/js/portal-comun.js', (req, res) => {
  try {
    const txt = require('./reporte-forma').fuentesComunes(['PORTADA_CAT', 'PORTADA_GLIFO', 'portadaTitulo', 'portadaCategoria', 'portadaNombre', 'INV_RELLENO']);   // v1.378: + INV_RELLENO (la celda del inventario, como el visor)
    res.set('Cache-Control', 'no-cache').type('application/javascript').send('/* v1.357: declaraciones de app.js para el portal */\n' + txt + '\n');
  } catch (e) { res.status(500).type('application/javascript').send('/* ' + String(e.message).replace(/\*\//g, '') + ' */'); }
});
app.use(protegeEstaticos);
/*
 * v1.273 — EL VISITANTE ENTRA SOLO AL VISOR. En opciones los demas botones
 * salen inactivos; aqui el servidor lo sostiene aunque se escriba la direccion:
 * avance, calidad, NATs y el visor en modo documentacion vuelven a su sitio.
 */
const SOLO_MIEMBROS = /^\/(avance|calidad|nats|portal|modelos)(\.html)?\/?$/i;   // v1.359: + modelos   // v1.348: el portal TAMPOCO es para visitantes (antes lo veian)
// v1.276: la portada nueva (?portada=mapa) es solo del administrador: los demas, a la de siempre.
// v1.285: la portada nueva (el mapa) es ahora la PRINCIPAL para todos; ya no se redirige a nadie.
// La de siempre queda a mano con ?portada=clasica.
/** v1.404: lo que va tras el "?" de una direccion (sin el "?"). Pura. */
const consultaDe = (url) => { const s = String(url || ''), i = s.indexOf('?'); return i >= 0 ? s.slice(i + 1) : ''; };
/**
 * v1.404: un dato de la direccion leido COMO LO LEE EL VISOR: new URLSearchParams(location.search), el primero,
 * decodificado. (El "?" se devuelve delante: con "/??interfaz=nueva" el visor lee la clave "?interfaz", no "interfaz".) Pura.
 */
const paramDe = (url, n) => new URLSearchParams('?' + consultaDe(url)).get(n) || '';
/**
 * v1.404: la direccion del visor en la interfaz nueva: la pagina en su forma limpia ("/" o "/index.html") y todos sus
 * datos igual. Nunca lleva a otro sitio: la ruta no se copia de lo que llego (podria empezar con "//otro-sitio"). Pura.
 */
function conInterfazNueva(url, pagina) {
  const q = new URLSearchParams('?' + consultaDe(url));   // (como paramDe: igual que lo lee el visor)
  q.set('interfaz', 'nueva');
  return (pagina === '/index.html' ? '/index.html' : '/') + '?' + q.toString();
}
/*
 * v1.404: la ruta COMO LA LEE EL SERVIDOR DE ARCHIVOS (decodificada y normalizada). Lo que se mira sobre la ruta tal
 * cual llega lo salta una variante que el servidor de archivos igual entrega: /%69ndex.html, //index.html, /./,
 * /js//modo-inmersivo.js, %2E, %2F... Pura.
 */
function rutaNormal(ruta) {
  let r = String(ruta || '');
  try { r = decodeURIComponent(r); } catch (e) {}
  return path.posix.normalize('/' + r.replace(/\\/g, '/'));
}
const esPaginaVisor = (ruta) => { const r = rutaNormal(ruta); return r === '/' || r === '/index.html'; };   // v1.404
/*
 * v1.404 — EL MODO INMERSIVO NO ES PARA VISITANTES: su boton les queda inactivo y su CODIGO no se les entrega (un
 * archivo vacio, que el navegador no guarda: si despues entra un miembro en el mismo equipo, recibe el de verdad).
 */
const vetadoAlVisitante = (ruta) => /\/modo-inmersivo(\.min)?\.js$/.test(rutaNormal(ruta).toLowerCase());
app.use((req, res, next) => {
  if (!(req.session && req.session.visitante) || (req.method !== 'GET' && req.method !== 'HEAD')) return next();
  if (SOLO_MIEMBROS.test(req.path || '') || SOLO_MIEMBROS.test(rutaNormal(req.path))) return res.redirect('/opciones');   // v1.404: + la ruta normalizada
  if (esPaginaVisor(req.path) && /^docs$/i.test(paramDe(req.originalUrl, 'modo')))   // v1.404: la pagina y el dato, leidos como el servidor y el visor
    return res.redirect('/?entrar=1&interfaz=nueva');   // v1.404: y en la interfaz nueva (la antigua no es para visitantes)
  if (vetadoAlVisitante(req.path)) {   // v1.404
    res.set('Cache-Control', 'no-store');
    return res.type('application/javascript').send('/* v1.404: el modo inmersivo no esta disponible para visitantes */\n');
  }
  next();
});
/*
 * v1.404 — EL VISOR ABRE EN LA INTERFAZ NUEVA; LA ANTIGUA, SOLO SI SE PIDE (Y NUNCA PARA VISITANTES).
 * La interfaz la elige la direccion (?interfaz=nueva). Sin ese dato se abria la ANTIGUA, y a una direccion sin el
 * llevaban la vuelta del inicio de sesion de Autodesk ("/"), "Volver al visor" de Gestion de calidad, "Ver solicitudes"
 * y cualquier marcador: al salir del visor y volver a entrar, el modelo se reabria en la interfaz antigua.
 * Ahora la pagina del visor sin interfaz (o con una que no existe) se abre en la NUEVA, con el resto de la direccion
 * igual: lo demas pasa como siempre (el modelo guardado se reabre, la vista del enlace se abre...).
 * La antigua se pide a proposito con ?interfaz=antigua (el boton "Interfaz antigua" de Opciones) y no es para
 * visitantes: a ellos, cualquier direccion del visor se les abre en la nueva.
 */
/*
 * v1.404 — LA PAGINA DEL VISOR LA ENTREGA ESTA RUTA (antes el servidor de archivos), en dos formas:
 *   - al VISITANTE, sin la etiqueta que carga el modo inmersivo. Su codigo ya no se le entrega (archivo vacio, ver
 *     vetadoAlVisitante); pero si en ese navegador entro antes un miembro, el navegador lo tiene guardado (un mes, y en
 *     la memoria de la pestana) y lo usaria sin preguntar. Sin la etiqueta, nada lo pide;
 *   - a los demas, tal cual.
 * Y "no-store": al volver "Atras", el navegador reusaba la pagina guardada sin preguntar (en un equipo compartido, la
 * del miembro anterior, con su interfaz y su modo inmersivo). Asi la vuelve a pedir, con la sesion de ahora.
 */
const ETIQUETA_INMERSIVO = /<script\b[^>]*modo-inmersivo[^>]*>[\s\S]*?<\/script>/gi;
let PAGINA_VISOR = { mtime: -1, completa: '', visitante: '' };
function paginaVisor(visitante) {
  const f = path.join(__dirname, 'public', 'index.html'), st = fs.statSync(f);
  if (st.mtimeMs !== PAGINA_VISOR.mtime) {
    const html = fs.readFileSync(f, 'utf8');
    PAGINA_VISOR = { mtime: st.mtimeMs, completa: html, visitante: html.replace(ETIQUETA_INMERSIVO, '<!-- v1.404: el modo inmersivo no esta disponible para visitantes -->') };
  }
  return visitante ? PAGINA_VISOR.visitante : PAGINA_VISOR.completa;
}
app.use((req, res, next) => {
  if ((req.method !== 'GET' && req.method !== 'HEAD') || !esPaginaVisor(req.path)) return next();
  const i = paramDe(req.originalUrl, 'interfaz'), visitante = !!(req.session && req.session.visitante);
  if (i === 'nueva' || (i === 'antigua' && !visitante)) {
    try { return res.set('Cache-Control', 'no-store').type('html').send(paginaVisor(visitante)); } catch (e) { return next(); }
  }
  res.redirect(conInterfazNueva(req.originalUrl, rutaNormal(req.path)));
});
/* ----------------------------------------------------------------------------
 * v1.209 — EL ANCHO DE BANDA (Render suspendio el servicio por pasarse)
 *
 * El plan gratuito de Render bajo en abril de 2026 de 100 GB a 5 GB de
 * salida al mes. El visor sirve texto —app.js solo pesa 0,82 MB sin
 * comprimir— y hasta aqui salia TAL CUAL. Medido sobre lo que sirve el
 * servidor (JS, HTML y vendors): 4,57 MB sin comprimir contra 1,37 MB con
 * gzip: un 70% menos, sin tocar una linea del visor.
 *
 * Se hace con zlib, que viene con Node: nada de dependencias nuevas que
 * puedan romper un despliegue. Solo se comprime TEXTO (js, html, css, json,
 * svg, wasm no: ya viene comprimido) y solo si el navegador lo acepta.
 */
const zlib = require('zlib');
const COMPRIMIBLE = /\.(js|mjs|css|html|json|svg|map|txt|md)$/i;

app.use((req, res, next) => {
  const acepta = String(req.headers['accept-encoding'] || '');
  if (!/gzip/.test(acepta) || !COMPRIMIBLE.test((req.path || '').split('?')[0])) return next();
  const send = res.send.bind(res);
  const write = res.write.bind(res);
  const end = res.end.bind(res);
  let trozos = [];
  res.write = (c, ...r) => { if (c) trozos.push(Buffer.from(c)); return true; };
  res.end = (c, ...r) => {
    if (c) trozos.push(Buffer.from(c));
    const crudo = Buffer.concat(trozos);
    if (crudo.length < 1024) { res.write = write; res.end = end; return end(crudo); }
    zlib.gzip(crudo, { level: 6 }, (err, comp) => {
      res.write = write; res.end = end;
      if (err) return end(crudo);
      res.setHeader('Content-Encoding', 'gzip');
      res.setHeader('Vary', 'Accept-Encoding');
      res.removeHeader('Content-Length');
      end(comp);
    });
    return res;
  };
  next();
});

/* ----------------------------------------------------------------------------
 * v1.270 — PROTECCION DEL CODIGO DEL NAVEGADOR (a pedido: "proteger el codigo
 * de ingenieria inversa o de que lo copien").
 *
 * Lo que corre en un navegador NUNCA es secreto del todo: el navegador tiene
 * que leerlo para ejecutarlo. Lo que si se puede, y aqui se hace:
 *   1) Solo lo recibe quien tiene sesion (v1.130, protegeEstaticos).
 *   2) Minificado en el despliegue (herramienta-minifica.js; Build Command en
 *      Render: npm install && npm run minifica). El servidor detecta si se esta
 *      sirviendo SIN minificar y se lo dice al administrador.
 *   3) MARCA DE AGUA por persona: cada archivo .js que se entrega lleva al
 *      inicio el aviso de propiedad y a quien se licencio (su correo o pase) y
 *      cuando. Una copia que aparezca fuera dice de que cuenta salio.
 *   4) Lo valioso no viaja: claves, instrucciones del asistente, acceso a
 *      Autodesk y a los cerebros viven en el servidor.
 */
let CODIGO_MINIFICADO = (() => {                // v1.309: let: pasa a true cuando el servidor termina de minificar al servir
  try {
    const t = fs.readFileSync(path.join(__dirname, 'public', 'js', 'app.js'), 'utf8').slice(0, 300000);
    return !/\n\s*\*\s+v1\.\d+/.test(t) && t.split('\n').length < 200;
  } catch (e) { return null; }
})();
if (CODIGO_MINIFICADO === false) console.warn('[codigo] public/js se sirve SIN minificar (legible). Build Command en Render: npm install && npm run minifica');
const JS_CACHE = new Map();       // ruta -> { mtime, texto }
/*
 * v1.309 — EL JAVASCRIPT SE MINIFICA AL SERVIRLO (sin tocar el Build Command de
 * Render). Una vez por archivo y por version (se guarda en memoria); mientras
 * tanto, o si terser faltara, se sirve la fuente: nunca se rompe nada. Las
 * opciones (minifica-opciones.js) son conservadoras: sin reescribir la logica,
 * con los nombres de nivel superior intactos. El repositorio sigue legible.
 */
const JS_MINI = new Map();        // ruta -> { mtime, texto }
const JS_MINI_PEND = new Map();   // ruta -> promesa en curso
let JS_MINI_LISTO = false;
let MINI_OPC = null;
try { MINI_OPC = require('./minifica-opciones.js'); } catch (e) { MINI_OPC = null; }
function minificaUno(ruta, mtime) {
  if (JS_MINI_PEND.has(ruta)) return JS_MINI_PEND.get(ruta);
  const p = (async () => {
    let terser;
    try { terser = require('terser'); } catch (e) { return null; }
    if (!MINI_OPC) return null;
    const fuente = fs.readFileSync(ruta, 'utf8');
    const r = await terser.minify(fuente, MINI_OPC.opciones);
    if (!r || !r.code) return null;
    JS_MINI.set(ruta, { mtime, texto: r.code, antes: fuente.length });
    return r.code;
  })().catch((e) => { console.warn('[minifica] ' + path.basename(ruta) + ': ' + e.message + ' (se sirve la fuente)'); return null; })
    .finally(() => JS_MINI_PEND.delete(ruta));
  JS_MINI_PEND.set(ruta, p);
  return p;
}
async function minificaPublico() {
  const dir = path.join(__dirname, 'public', 'js');
  let antes = 0, despues = 0, n = 0;
  for (const a of fs.readdirSync(dir).filter(a => MINI_OPC && MINI_OPC.seMinifica(a))) {
    const ruta = path.join(dir, a);
    let st; try { st = fs.statSync(ruta); } catch (e) { continue; }
    const t = await minificaUno(ruta, st.mtimeMs);
    const m = JS_MINI.get(ruta);
    if (t && m) { antes += m.antes; despues += t.length; n++; }
  }
  JS_MINI_LISTO = n > 0;
  if (JS_MINI_LISTO) CODIGO_MINIFICADO = true;           // el aviso del administrador ya no dice "sin minificar"
  if (n) console.log('[minifica] ' + n + ' archivo(s) JS: ' + Math.round(antes / 1024) + ' KB -> ' + Math.round(despues / 1024) + ' KB');
}
setTimeout(() => { minificaPublico().catch(() => {}); }, 1200).unref();
function marcaDeAgua(req) {
  const s = req.session || {};
  const quien = String(s.email || s.nombre || (s.visitante ? 'visitante' : '') || (s.admin ? 'administrador' : '') || 'sesion')
    .replace(/[^\w@.:\- ]/g, '').slice(0, 80);
  return '/*! Visor BIM ANIN \u00b7 (c) Erick Torres \u00b7 software propietario de uso exclusivo autorizado. ' +
    'Licenciado a: ' + quien + ' \u00b7 ' + new Date().toISOString().slice(0, 16) + 'Z. ' +
    'Prohibida su copia, distribucion, modificacion o ingenieria inversa. */\n';
}
app.use(async (req, res, next) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return next();
  // v1.404: sobre la ruta normalizada: /js//app.js, /js/./app.js o /js/app%2Ejs llegaban al servidor de archivos y salian SIN minificar ni marca
  const m = /^\/js\/([\w.\-]+\.js)$/.exec(rutaNormal(req.path) || '');
  if (!m || /\.min\.js$/.test(m[1])) return next();
  const ruta = path.join(__dirname, 'public', 'js', m[1]);
  let st;
  try { st = fs.statSync(ruta); } catch (e) { return next(); }
  let c = JS_CACHE.get(ruta);
  if (!c || c.mtime !== st.mtimeMs) {
    try { c = { mtime: st.mtimeMs, texto: fs.readFileSync(ruta, 'utf8') }; JS_CACHE.set(ruta, c); } catch (e) { return next(); }
  }
  // v1.309: la version minificada de ESTE archivo (si aun no esta, se espera hasta 20 s; si falla, la fuente)
  let mini = JS_MINI.get(ruta);
  if ((!mini || mini.mtime !== st.mtimeMs) && CODIGO_MINIFICADO !== true && MINI_OPC) {
    try { await Promise.race([minificaUno(ruta, st.mtimeMs), new Promise(r => setTimeout(r, 20000))]); } catch (e) {}
    mini = JS_MINI.get(ruta);
  }
  if (mini && mini.mtime === st.mtimeMs) c = { mtime: c.mtime, texto: mini.texto };
  res.set('Content-Type', 'application/javascript; charset=utf-8');
  res.set('Cache-Control', 'private, max-age=2592000');      // private: es de esta persona
  res.set('X-Content-Type-Options', 'nosniff');
  res.send(marcaDeAgua(req) + c.texto);
});

app.use(express.static('public', {
  cacheControl: false,               // la cabecera la decide setHeaders, no el default
  setHeaders: (res, ruta) => {
    if (/\.html$/i.test(ruta)) res.set('Cache-Control', 'no-cache');
    else res.set('Cache-Control', 'public, max-age=2592000');
  },
}));

/*
 * v1.398 — LO DEL VISOR PARA LA "PRUEBA DE CAPACIDAD" (capacidad.html, solo administrador): la eleccion de la vista de
 * cada modelo (la misma del visor: pickViewable, maestra o publicada y la eleccion propia de cada archivo), si se carga
 * con coordenadas compartidas (refPointUtil, modoDeEmplazamiento), la matriz modelo->visor con su inversa y las cajas
 * (para pedirle a Autodesk una franja de altura en las coordenadas del archivo); y la caja de seccion de rds.js
 * (rdsPlanos), para ver la franja. Se sirven las MISMAS declaraciones (reporte-forma: fuentesComunes y fuentesDeArchivo;
 * herramienta-minifica deja la fuente de rds.js en fuente/), como /js/portal-comun.js: una sola fuente, nada copiado.
 * Va despues de protegeEstaticos (con sesion) y de los estaticos (el archivo no existe en public: llega aqui).
 */
const CAPACIDAD_COMUN = ['prefiereMaestra', 'vistas3D', 'esMaestra', 'pickViewable', 'refPointUtil', 'modoDeEmplazamiento', 'matrizModeloAVisor', 'invAfin', 'aplicaPunto',
                         'esquinasCaja', 'cajaDePuntos', 'cajaMasOffset'];
app.get('/js/capacidad-comun.js', (req, res) => {
  try {
    const rf = require('./reporte-forma');
    const txt = rf.fuentesComunes(CAPACIDAD_COMUN) + '\n' + rf.fuentesDeArchivo('rds.js', ['rdsPlanos']);
    res.set('Cache-Control', 'no-cache').type('application/javascript').send('/* v1.398: declaraciones de app.js y rds.js para la prueba de capacidad */\n' + txt + '\n');
  } catch (e) { res.status(500).type('application/javascript').send('/* ' + String(e.message).replace(/\*\//g, '') + ' */'); }
});


/* ----------------------------------------------------------------------------
 * Puerta de entrada: codigo y contrasena de 24 horas
 *
 * Sin esto basta con conocer el enlace para entrar. Ahora hace falta un pase
 * que caduca en 24 horas. Cuando alguien lo solicita, llega un aviso al correo
 * indicado con quien lo pide y con el codigo y la contrasena generados, para
 * que se los des tu.
 *
 * La puerta SOLO se activa si existe VISOR_MAESTRO (tu pase permanente). Asi no
 * puedes quedarte fuera por un despiste de configuracion.
 */
const MAESTRO = (process.env.VISOR_MAESTRO || '').trim();     // formato CODIGO:CLAVE
/*
 * Credenciales de administrador.
 *
 * Se leen de dos sitios, por orden: las variables de entorno ADMIN_USER y
 * ADMIN_PASS, y si no existen, el archivo admin.config.json del repositorio.
 * Ese archivo NO guarda la contrasena: solo su huella PBKDF2 con sal, que no
 * permite recuperarla. Asi la puerta funciona nada mas desplegar, sin tener que
 * configurar nada, y aun asi la contrasena no viaja en claro a GitHub.
 */
const ADMIN_USER_ENV = (process.env.ADMIN_USER || '').trim();
const ADMIN_PASS_ENV = (process.env.ADMIN_PASS || '').trim();

let ADMIN_FILE = null;
try {
  ADMIN_FILE = JSON.parse(fs.readFileSync(path.join(__dirname, 'admin.config.json'), 'utf8'));
} catch (e) { /* sin archivo: solo valen las variables de entorno */ }

const ADMIN_USER = ADMIN_USER_ENV || (ADMIN_FILE && ADMIN_FILE.usuario) || '';
const PUERTA = !!(MAESTRO || (ADMIN_USER && (ADMIN_PASS_ENV || (ADMIN_FILE && ADMIN_FILE.hash))));

/** Comparacion en tiempo constante, para no filtrar la clave por el tiempo. */
function igual(a, b) {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

function claveCorrecta(clave) {
  if (ADMIN_PASS_ENV) return igual(clave, ADMIN_PASS_ENV);
  if (!ADMIN_FILE || !ADMIN_FILE.hash) return false;
  const h = crypto.pbkdf2Sync(String(clave), ADMIN_FILE.salt,
    ADMIN_FILE.iter || 120000, 32, 'sha256').toString('hex');
  return igual(h, ADMIN_FILE.hash);
}
const AVISO_CORREO = process.env.AVISO_CORREO || 'deo_247@anin.gob.pe';

/*
 * Vigencia del codigo y vigencia de la sesion son cosas distintas, y conviene no
 * confundirlas:
 *
 *   CODIGO_SEGUNDOS  cuanto tiempo hay para TECLEAR el codigo. Son 60 segundos,
 *                    como pediste. Pasado ese minuto el codigo ya no vale.
 *   SESION_HORAS     cuanto dura la sesion de quien YA entro. Si esto fueran
 *                    tambien 60 segundos, la persona entraria y se quedaria
 *                    fuera al minuto siguiente, en mitad del trabajo.
 *
 * Ademas el codigo es de UN SOLO USO: con una ventana de un minuto, permitir que
 * se reutilice no aportaria nada y solo abriria la puerta a que se comparta.
 */
// Vigencia del codigo que el responsable pasa a mano. 3 minutos: tiempo
// razonable para dictarlo sin que quede flotando (pedido de Erick).
const CODIGO_SEGUNDOS = Math.max(30, parseInt(process.env.CODIGO_SEGUNDOS || '180', 10) || 180);
/*
 * Los codigos que viajan POR CORREO necesitan mas margen: un correo puede tardar
 * uno o dos minutos en llegar y 60 segundos los mataria antes de leerse. Cinco
 * minutos por defecto, de un solo uso igual que los demas.
 */
const CODIGO_CORREO_SEGUNDOS =
  Math.max(120, parseInt(process.env.CODIGO_CORREO_SEGUNDOS || '300', 10) || 300);
const SESION_HORAS = 8;
const pases = new Map();                 // codigo -> { clave, hasta, para, usado }
const solicitudes = [];                  // ultimas peticiones, para el panel del administrador

/* ----------------------------------------------------------------------------
 * Acceso por LICENCIA A.FORMA (el flujo que pidio Erick)
 *
 * La solicitud registra la licencia con su contrasena (cifrada) en estado
 * PENDIENTE y avisa al administrador. Para entrar, el codigo ES la licencia y
 * la contrasena ES la de A.Forma. Si el administrador no responde en 5
 * minutos, la entrada se acepta sola. Al primer ingreso la licencia queda
 * VINCULADA a la IP de ese ordenador: desde otro equipo no entra (el
 * administrador puede liberar la IP desde su panel). Persistencia en
 * data-acceso.json con la honestidad de siempre: en Render libre sobrevive a
 * reinicios, no a redespliegues. (crypto ya estaba requerido arriba.)
 */
/*
 * DONDE VIVEN LOS DATOS QUE DEBEN SOBREVIVIR A UN DESPLIEGUE.
 *
 * Esto es lo que hacia que hubiera que volver a aceptar a todo el mundo cada
 * vez que se actualiza el codigo desde GitHub: el archivo de licencias estaba
 * DENTRO de la carpeta de la aplicacion, y en Render (plan gratuito) esa
 * carpeta se rehace entera en cada despliegue. No es un fallo del codigo: es
 * que el disco es efimero.
 *
 * Con DATOS_DIR apuntando a un disco persistente (en Render: Settings > Disks,
 * y montarlo por ejemplo en /var/data) las licencias, el avance publicado, la
 * gestion de calidad y el registro de NATs sobreviven a los despliegues. Sin
 * esa variable se sigue usando la carpeta de siempre y se AVISA al arrancar,
 * para que nadie descubra la perdida el dia que le pase.
 */
const RAIZ_DATOS = process.env.DATOS_DIR || path.join(__dirname, 'almacen');
try { fs.mkdirSync(RAIZ_DATOS, { recursive: true }); } catch (e) {}

/*
 * RESPALDO EN GITHUB. Ver respaldo-github.js para el porque y el como.
 *
 * El disco de Render es efimero: no se borra solo al desplegar, sino cada vez
 * que el servicio se reinicia o se duerme (15 minutos sin trafico en el plan
 * gratuito). Con GH_TOKEN y GH_REPO definidos, el disco pasa a ser una cache y
 * la copia buena vive en un repositorio.
 */
const respaldo = require('./respaldo-github');
if (!process.env.DATOS_DIR && !respaldo.activo) {
  console.warn('[DATOS] Sin DATOS_DIR ni respaldo en GitHub: licencias, avance, calidad y ' +
               'NATs viven en el disco de Render, que se borra al reiniciar o dormirse el ' +
               'servicio. Define GH_TOKEN y GH_REPO, o monta un disco persistente.');
}
/* ----------------------------------------------------------------------------
 * v1.211 — VISTAS GUARDADAS
 *
 * Hasta aqui lo que cada uno dejaba montado —camara, filtros, colores,
 * modelos cargados— vivia en el localStorage de SU navegador: no viajaba a
 * la laptop ni se podia pasar a un companero. Una vista guardada es ese
 * mismo estado, pero en el servidor: con nombre, por proyecto, y con un
 * enlace que la abre tal cual.
 *
 * Se guarda por el camino que ya existe y que ya sobrevive a los reinicios
 * de Render: escritura atomica en disco + respaldo en GitHub. Nada de base
 * de datos ni de coste nuevo.
 */
const VISTAS_ARCHIVO = path.join(RAIZ_DATOS, 'data-vistas.json');
let VISTAS = [];
/*
 * v1.283 — LAS VISTAS SE RELEEN DESPUES DE RESTAURAR. Se leian al cargar el
 * servidor, ANTES de bajar el respaldo de GitHub: en una instancia nueva la
 * lista quedaba vacia en memoria y el primer "guardar vista" subia una lista de
 * UNA sola vista, borrando las demas. Ahora se releen tras restaurar.
 */
function vistasCarga() {
  try { VISTAS = JSON.parse(fs.readFileSync(VISTAS_ARCHIVO, 'utf8')).vistas || []; } catch (e) {}
  return VISTAS.length;
}
vistasCarga();
function vistasGuarda() {
  try {
    guardaJson(VISTAS_ARCHIVO, { vistas: VISTAS });
    respaldo.marca(VISTAS_ARCHIVO);
  } catch (e) { console.warn('[VISTAS] no se pudo escribir: ' + e.message); }
}
/** Lo que se devuelve en el listado: sin el estado, que puede ser grande. */
function vistaResumen(v) {
  return { id: v.id, nombre: v.nombre, proyecto: v.proyecto, autor: v.autor,
           creada: v.creada, modelos: (v.datos && v.datos.docs || []).length,
           conjuntos: ((v.datos && v.datos.conjuntos) || []).length, interferencias: ((v.datos && v.datos.interf) || []).length,   // v1.394
           proyectoNombre: (v.datos && v.datos.proyectoNombre) || '' };   // v1.292: para listarla por proyecto en la portada
}

/* ============================================================================
 * v1.295 — OPERACION Y MANTENIMIENTO, y EDICIONES DE PARAMETROS.
 * Dos almacenes por proyecto, en el disco de datos y al respaldo de GitHub:
 *  - mantenimiento/mant-<proyecto>.json: activos, planes preventivos y ordenes
 *    de trabajo. Cada cambio es un "upsert" por id (sin pisar lo de otros).
 *  - ediciones/edic-<proyecto>.json: los cambios de parametros hechos en el
 *    visor, pendientes de pasar a Revit (con su UniqueId).
 * Leen todos los que tienen sesion; escriben los miembros y el administrador.
 * ========================================================================== */
const seguro = (p) => String(p || '').replace(/[^\w.-]/g, '_').slice(0, 120);
const RUTA_MANT = (p) => path.join(RAIZ_DATOS, 'mantenimiento', 'mant-' + seguro(p) + '.json');
const RUTA_EDIC = (p) => path.join(RAIZ_DATOS, 'ediciones', 'edic-' + seguro(p) + '.json');
function leeJsonSeguro(ruta, vacio) { try { return JSON.parse(require('fs').readFileSync(ruta, 'utf8')) || vacio; } catch (e) { return vacio; } }
function guardaYRespalda(ruta, datos) {
  try { require('fs').mkdirSync(path.dirname(ruta), { recursive: true }); } catch (e) {}
  guardaJson(ruta, datos);
  try { respaldo.marca(ruta); } catch (e) {}
}
const puedeEscribir = (req) => !!(req.session && !req.session.visitante && (req.session.admin || req.session.pase || req.session.email));
const quienEs = (req) => (req.session && (req.session.nombre || req.session.email)) || 'anonimo';
const MANT_TIPOS = { activo: 'activos', plan: 'planes', ot: 'ots', campo: 'campos' };   // v1.297: + parametros de la plataforma

/** Aplica un cambio (alta, edicion o baja) al documento de mantenimiento. Pura. */
function mantAplica(doc, tipo, item, borrar, quien, ahora) {
  const col = MANT_TIPOS[tipo];
  if (!col || !item || typeof item !== 'object') return { error: 'cambio-invalido' };
  const d = Object.assign({ activos: [], planes: [], ots: [], v: 0 }, doc || {});
  d[col] = (d[col] || []).slice();
  const id = String(item.id || '').slice(0, 40) || (tipo.slice(0, 2) + '-' + ahora.toString(36) + '-' + Math.floor(Math.random() * 1e6).toString(36));
  const i = d[col].findIndex(x => x.id === id);
  if (borrar) { if (i >= 0) d[col].splice(i, 1); }
  else {
    const limpio = {};
    for (const [k, v] of Object.entries(item)) {
      if (typeof k !== 'string' || k.length > 40) continue;
      if (v == null || typeof v === 'number' || typeof v === 'boolean') limpio[k] = v;
      else if (typeof v === 'string') limpio[k] = v.slice(0, 2000);
      else if (Array.isArray(v)) limpio[k] = JSON.parse(JSON.stringify(v.slice(0, 200)));
      else if (typeof v === 'object') {                  // v1.297: los parametros de la plataforma de un activo (un nivel)
        const o = {};
        for (const [k2, v2] of Object.entries(v).slice(0, 100)) {
          if (typeof k2 !== 'string' || k2.length > 60) continue;
          if (v2 == null || typeof v2 === 'number' || typeof v2 === 'boolean') o[k2] = v2;
          else if (typeof v2 === 'string') o[k2] = v2.slice(0, 500);
        }
        limpio[k] = o;
      }
    }
    limpio.id = id; limpio.por = quien; limpio.cuando = new Date(ahora).toISOString();
    if (i >= 0) d[col][i] = Object.assign({}, d[col][i], limpio); else d[col].push(limpio);
  }
  d.v = (d.v || 0) + 1;
  return { doc: d, id };
}

app.get('/api/mant/:project', requireAuth, (req, res) => {
  res.json(leeJsonSeguro(RUTA_MANT(req.params.project), { activos: [], planes: [], ots: [], v: 0 }));
});
app.post('/api/mant/:project/cambio', requireAuth, (req, res) => {
  if (!puedeEscribir(req)) return res.status(403).json({ error: 'solo-miembros', mensaje: 'El mantenimiento lo registran los miembros y el administrador.' });
  const ruta = RUTA_MANT(req.params.project);
  const b = req.body || {};
  const r = mantAplica(leeJsonSeguro(ruta, null), String(b.tipo || ''), b.item, !!b.borrar, quienEs(req), Date.now());
  if (r.error) return res.status(400).json(r);
  guardaYRespalda(ruta, r.doc);
  res.json({ ok: true, id: r.id, doc: r.doc });
});

// v1.296: muchos de una vez (registrar 2.000 equipos no son 2.000 llamadas)
app.post('/api/mant/:project/lote', requireAuth, (req, res) => {
  if (!puedeEscribir(req)) return res.status(403).json({ error: 'solo-miembros', mensaje: 'El mantenimiento lo registran los miembros y el administrador.' });
  const ruta = RUTA_MANT(req.params.project);
  const b = req.body || {};
  const items = (Array.isArray(b.items) ? b.items : []).slice(0, 5000);
  let doc = leeJsonSeguro(ruta, null);
  const ids = [], ahora = Date.now(), quien = quienEs(req);
  for (let i = 0; i < items.length; i++) {
    const r = mantAplica(doc, String(b.tipo || ''), items[i], false, quien, ahora + i);
    if (r.error) return res.status(400).json(r);
    doc = r.doc; ids.push(r.id);
  }
  if (!ids.length) return res.status(400).json({ error: 'sin-items' });
  guardaYRespalda(ruta, doc);
  res.json({ ok: true, ids, doc });
});

app.get('/api/ediciones/:project', requireAuth, (req, res) => {
  res.json(leeJsonSeguro(RUTA_EDIC(req.params.project), { cambios: [] }));
});
app.post('/api/ediciones/:project', requireAuth, (req, res) => {
  if (!puedeEscribir(req)) return res.status(403).json({ error: 'solo-miembros' });
  const ruta = RUTA_EDIC(req.params.project);
  const d = leeJsonSeguro(ruta, { cambios: [] });
  const nuevos = (Array.isArray((req.body || {}).cambios) ? req.body.cambios : []).slice(0, 5000);
  const ahora = new Date().toISOString(), quien = quienEs(req);
  for (const c of nuevos) {
    if (!c || !c.param) continue;
    d.cambios.push({ id: Date.now().toString(36) + '-' + Math.floor(Math.random() * 1e9).toString(36),
      modelo: String(c.modelo || '').slice(0, 200), dbId: +c.dbId || 0, uid: String(c.uid || '').slice(0, 120),
      param: String(c.param).slice(0, 200), antes: String(c.antes == null ? '' : c.antes).slice(0, 500),
      despues: String(c.despues == null ? '' : c.despues).slice(0, 500), autor: quien, cuando: ahora, aplicada: false });
  }
  if (d.cambios.length > 50000) d.cambios = d.cambios.slice(-50000);
  guardaYRespalda(ruta, d);
  res.json({ ok: true, total: d.cambios.length });
});
app.post('/api/ediciones/:project/aplicadas', requireAuth, (req, res) => {
  if (!puedeEscribir(req)) return res.status(403).json({ error: 'solo-miembros' });
  const ruta = RUTA_EDIC(req.params.project);
  const d = leeJsonSeguro(ruta, { cambios: [] });
  const ids = new Set(((req.body || {}).ids || []).map(String));
  let n = 0;
  for (const c of d.cambios) if (ids.has(c.id) && !c.aplicada) { c.aplicada = true; c.aplicadaCuando = new Date().toISOString(); n++; }
  guardaYRespalda(ruta, d);
  res.json({ ok: true, marcadas: n });
});

/* ============================================================================
 * v1.310 — INFORMES AUTOMATICOS DE AVANCE (punto 1: lo que el servidor puede
 * hacer solo, sin nadie conectado).
 *
 * A las horas programadas (por defecto 10:30 y 15:30, hora del Peru) el
 * servidor recorre los proyectos elegidos con los MISMOS motores del visor:
 *   - censaProyecto: documentos de Forma, por carpeta y por estado de revision;
 *   - censaPortafolio: flujos de revision e incidencias;
 * resume, compara con el informe ANTERIOR (que avanzo y que no) y emite un PDF
 * por corrida, que queda en el visor (historial) y, si se configura, llega por
 * correo. La cuenta: la del administrador que lo ACTIVA (se guarda su permiso
 * de Autodesk cifrado en el disco del servidor, nunca en el respaldo); si no hay,
 * se intenta con la integracion de la aplicacion en el hub (2 patas).
 * Las interferencias y el LOD necesitan el visor 3D (corren en el navegador):
 * van en el siguiente punto ("modo vigia"), no aqui.
 * ========================================================================== */
const INF_DIR = path.join(RAIZ_DATOS, 'informes');
const INF_CONF = path.join(INF_DIR, 'config.json');
const INF_LLAVE = path.join(INF_DIR, 'cuenta.bin');            // NO se marca para el respaldo
const INF_ESTADO = { corriendo: false, paso: '', inicio: null, error: '' };
/*
 * v1.312 — BITACORA EN DISCO DE CADA CORRIDA. En Render una corrida se perdio
 * sin dejar rastro (historial en cero, sin error): si el servidor se reinicia a
 * mitad (memoria, despliegue), lo que estaba en memoria se va. Ahora cada paso
 * queda en informes/ultima-corrida.json (con la memoria usada); al arrancar, una
 * corrida sin fin se marca "interrumpida" y el panel dice EN QUE PASO iba.
 */
const INF_RUN = path.join(INF_DIR, 'ultima-corrida.json');
function infPaso(texto, extra) {
  INF_ESTADO.paso = texto; INF_ESTADO.pasoT = Date.now();   // v1.335: pasoT, para ver si una corrida lleva rato sin avanzar
  try {
    const d = Object.assign(leeJsonSeguro(INF_RUN, {}), extra || {}, { paso: texto, cuando: new Date().toISOString(),
      memoriaMB: Math.round(process.memoryUsage().rss / 1048576) });
    fs.mkdirSync(INF_DIR, { recursive: true });
    fs.writeFileSync(INF_RUN, JSON.stringify(d));
  } catch (e) {}
}
(() => { try { const d = leeJsonSeguro(INF_RUN, null); if (d && d.inicio && !d.fin) { d.fin = 'interrumpida'; d.finCuando = new Date().toISOString(); fs.writeFileSync(INF_RUN, JSON.stringify(d)); } } catch (e) {} })();
function infLeeConf() {
  const c = leeJsonSeguro(INF_CONF, {});
  return Object.assign({ activo: false, horas: ['10:30', '15:30'], proyectos: [], correos: '', hub: '', ultimas: {}, cuenta: '' }, c);
}
function infGuardaConf(c) { guardaYRespalda(INF_CONF, c); }
/*
 * v1.406 — LOS INFORMES ANTERIORES, LIVIANOS. Cada corrida leia ENTEROS hasta 120 informes anteriores y los tenia en memoria
 * toda la corrida (una o dos horas); el portal releia hasta 180 cada vez que se actualizaba (cada 5 minutos por pestana
 * abierta) y la lista de informes, 60 en cada vistazo. Lo pesado de cada informe es la lista de incidencias de cada proyecto
 * (resumen.incid.ids: miles de textos) y su historial, y ninguno de esos tres los usa: el delta de cada proyecto se compara
 * con SU ultimo informe, que se sigue leyendo entero (infEntero). Ahora cada informe se lee una vez y se recuerda sin esas
 * dos listas; si el archivo cambia (fecha o tamano), se vuelve a leer.
 */
const INF_LIVIANOS = new Map();   // archivo -> { mt, tam, d }
const INF_ARCHIVO_DE = new WeakMap();   // informe liviano -> su archivo
/** El informe sin la lista de incidencias ni el historial de cada proyecto (copia: el original no se toca). Pura. */
function infLiviano(d) {
  if (!d || typeof d !== 'object' || !Array.isArray(d.proyectos)) return d;
  return Object.assign({}, d, { proyectos: d.proyectos.map(p => {
    if (!p || typeof p !== 'object') return p;
    const x = Object.assign({}, p); delete x.historial;
    if (x.resumen && x.resumen.incid && x.resumen.incid.ids) { const inc = Object.assign({}, x.resumen.incid); delete inc.ids; x.resumen = Object.assign({}, x.resumen, { incid: inc }); }
    return x;
  }) });
}
function infLeeLiviano(archivo) {
  const ruta = path.join(INF_DIR, archivo);
  let st; try { st = fs.statSync(ruta); } catch (e) { INF_LIVIANOS.delete(archivo); return null; }
  const c = INF_LIVIANOS.get(archivo);
  if (c && c.mt === st.mtimeMs && c.tam === st.size) { INF_LIVIANOS.delete(archivo); INF_LIVIANOS.set(archivo, c); return c.d; }   // (el usado, al final: se van los que nadie pide)
  const d = infLiviano(leeJsonSeguro(ruta, null));
  if (!d) return null;
  INF_LIVIANOS.delete(archivo); INF_LIVIANOS.set(archivo, { mt: st.mtimeMs, tam: st.size, d });
  if (typeof d === 'object') INF_ARCHIVO_DE.set(d, archivo);
  while (INF_LIVIANOS.size > 200) INF_LIVIANOS.delete(INF_LIVIANOS.keys().next().value);   // (el portal usa los ultimos 180)
  return d;
}
/** El informe ENTERO de uno liviano (para el delta: su lista de incidencias), o null si ya no se puede leer (sin delta: no se compara a ciegas). */
function infEntero(d) {
  const a = d && typeof d === 'object' ? INF_ARCHIVO_DE.get(d) : null;
  const e = a ? leeJsonSeguro(path.join(INF_DIR, a), null) : null;
  return (e && Array.isArray(e.proyectos)) ? e : null;
}
function infCifra(texto) {
  const k = crypto.createHash('sha256').update(String(process.env.SESSION_SECRET || 'visor') + '|informes').digest();
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', k, iv);
  const e = Buffer.concat([c.update(String(texto), 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), e]);
}
function infDescifra(buf) {
  try {
    const k = crypto.createHash('sha256').update(String(process.env.SESSION_SECRET || 'visor') + '|informes').digest();
    const d = crypto.createDecipheriv('aes-256-gcm', k, buf.subarray(0, 12));
    d.setAuthTag(buf.subarray(12, 28));
    return Buffer.concat([d.update(buf.subarray(28)), d.final()]).toString('utf8');
  } catch (e) { return ''; }
}
/*
 * v1.346 — LA CUENTA DE LOS INFORMES SE PERDIA EN CADA DESPLIEGUE. El permiso (cuenta.bin) vive en el
 * disco de Render, que se vacia al desplegar, y a proposito no va al respaldo. Sin el, la extraccion
 * caia al permiso de la aplicacion sola, y Autodesk NO entrega flujos ni incidencias asi
 * ("Service to service authentication is not allowed": lo que viste en Huanuco). Ahora:
 *  1) la cuenta se REACTIVA SOLA cuando el administrador entra al visor con su cuenta de Autodesk
 *     (infReactiva, desde el inicio de sesion y desde la entrada de administrador);
 *  2) se guarda junto con la SESION que la activo: Autodesk anula el refresco anterior en cada
 *     renovacion, asi que, cuando los informes renuevan, la sesion recibe el refresco nuevo (y al
 *     reves), y ninguna de las dos se cae;
 *  3) una extraccion pedida desde el portal usa el permiso de quien la pide si no hay cuenta;
 *  4) sin cuenta de usuario no se intentan flujos ni incidencias: se avisa y se conserva lo anterior.
 */
function infCuentaLee() {
  let txt = '';
  try { txt = infDescifra(fs.readFileSync(INF_LLAVE)); } catch (e) {}
  if (!txt) return null;
  if (txt[0] === '{') { try { const j = JSON.parse(txt); return j && j.rt ? { rt: j.rt, sid: j.sid || '' } : null; } catch (e) { return null; } }
  return { rt: txt, sid: '' };   // lo guardado por versiones anteriores: solo el refresco
}
function infCuentaGuarda(rt, sid) {
  if (!rt) return false;
  try { fs.mkdirSync(INF_DIR, { recursive: true }); fs.writeFileSync(INF_LLAVE, infCifra(JSON.stringify({ rt, sid: sid || '' }))); return true; } catch (e) { return false; }
}
/** Si los informes estan activos y la cuenta se perdio, el ADMINISTRADOR que entra con Autodesk la reactiva sin tocar nada. */
function infReactiva(req) {
  try {
    if (!req.session || !req.session.admin || !req.session.rt || !req.session.sid) return false;
    if (req.session.cuentaAjena) return false;   // v1.407: entro con la cuenta del reemplazo ("Entrar con la cuenta del reemplazo"): esa no es la de los informes
    const conf = infLeeConf();
    if (!conf.activo || fs.existsSync(INF_LLAVE)) return false;
    if (!infCuentaGuarda(req.session.rt, req.session.sid)) return false;
    conf.cuenta = String(req.session.email || req.session.nombre || conf.cuenta || 'administrador');
    infGuardaConf(conf);
    console.log('[informes] cuenta reactivada con el inicio de sesion de ' + conf.cuenta);
    return true;
  } catch (e) { return false; }
}
/** Un token de Autodesk para trabajar solo: el de la cuenta que activo, o el de la aplicacion. */
async function infToken() {
  const c = infCuentaLee();
  if (c && c.rt) {
    const d = await pideToken({ grant_type: 'refresh_token', refresh_token: c.rt, scope: SCOPES.join(' ') });
    if (d.refresh_token) {
      infCuentaGuarda(d.refresh_token, c.sid);   // Autodesk lo renueva en cada uso
      if (c.sid) { try { rtGuarda(c.sid, d.refresh_token); } catch (e) {} }   // v1.346: la sesion que activo recibe el refresco nuevo
    }
    if (c.sid) { try { tokens.set(c.sid, { at: d.access_token, exp: Date.now() + (d.expires_in || 3600) * 1000 }); } catch (e) {} }
    return { token: d.access_token, via: 'cuenta' };
  }
  const d = await pideToken({ grant_type: 'client_credentials', scope: 'data:read account:read' });
  return { token: d.access_token, via: 'aplicacion' };
}
/** v1.346: el permiso para una corrida: la cuenta; si no hay (o fallo), el de quien la pidio; si no, la aplicacion. */
async function infTokenPara(opciones) {
  let tk = null, motivo = '';
  try { tk = await infToken(); } catch (e) { motivo = e.message || String(e); }
  if ((!tk || tk.via === 'aplicacion') && opciones && opciones.tokenUsuario) return { token: opciones.tokenUsuario, via: 'sesion de ' + (opciones.quien || 'quien la pidio') };
  if (tk) return tk;
  const d = await pideToken({ grant_type: 'client_credentials', scope: 'data:read account:read' });
  return { token: d.access_token, via: 'aplicacion' + (motivo ? ' (la cuenta fallo: ' + motivo + ')' : '') };
}
const INF_SIN_USUARIO = 'sin cuenta de usuario: Autodesk no entrega flujos ni incidencias a la aplicacion sola. Entra al visor como administrador con tu cuenta de Autodesk (la cuenta de los informes se reactiva sola) o pide la extraccion desde el portal con tu sesion.';

/** Hora del Peru "HH:MM" y fecha "AAAA-MM-DD". Pura. */
function infAhoraPeru(ms) { const l = new Date(ms - 5 * 3600 * 1000).toISOString(); return { dia: l.slice(0, 10), hora: l.slice(11, 16) }; }
/** ¿Toca correr ahora? Una vez por hora programada y por dia; si el servidor estuvo apagado, se recupera hasta 3 h despues. Pura. */
function infTocaAhora(conf, ms) {
  if (!conf.activo) return '';
  const { dia, hora } = infAhoraPeru(ms);
  const min = (h) => { const [a, b] = String(h).split(':').map(Number); return a * 60 + b; };
  for (const h of conf.horas || []) {
    if (!/^\d{2}:\d{2}$/.test(h)) continue;
    const dif = min(hora) - min(h);
    const intento = (conf.intentos || {})[h];                        // v1.312: max 2 intentos por hora y dia
    if (dif >= 0 && dif < 180 && (conf.ultimas || {})[h] !== dia && !(intento && intento.dia === dia && intento.n >= 2)) return h;
  }
  return '';
}

/** El resumen de un proyecto: documentos, flujos e incidencias. Pura. */
/*
 * v1.341 — EL DETALLE DE CADA PROYECTO, PARA EL PORTAL INTERACTIVO. Ademas del resumen
 * (cifras), cada corrida guarda filas compactas (sin nombres de archivos ni descripciones):
 * documentos [carpeta, estado, aprobado 0/1, mes de creacion, extension], incidencias
 * [estado, criticidad, tipo, plantilla, creada, cerrada, vencida 0/1] y flujos [estado,
 * plantilla, creado, vencido 0/1]. Con eso el portal cruza los graficos (pinchas uno y los
 * demas se recalculan). Documentos y flujos/incidencias van en ARCHIVOS SEPARADOS: una
 * extraccion de solo una parte no puede borrar la otra. Puras.
 */
function infEstadoDoc(e) { const t = String(e || '').toLowerCase(); return !t ? 'Sin flujo' : /rechaz|reject|no aprob/.test(t) ? 'Rechazado' : /aprob|approved/.test(t) ? 'Aprobado' : /revisi|review|proceso|pendiente|progress/.test(t) ? 'En revision' : String(e); }
function infDetalleDocs(filas) {
  const esAprob = (e) => /aprob|approv|acept|accept/i.test(String(e || '')) && !/no aprob|rechaz|reject/i.test(String(e || ''));
  // v1.342: + los campos de los graficos del tablero del visor (historial de carga y de actualizacion por dia,
  // usuarios de carga y de actualizacion, flujo de revision). Los usuarios solo se entregan con sesion.
  return (filas || []).map(f => [f.nivel1 || String(f.ruta || '').split('/')[0] || '(raiz)', infEstadoDoc(f.estado), esAprob(f.estado) ? 1 : 0,
    String(f.fPrim || f.fUlt || '').slice(0, 7), ((String(f.nombre || '').match(/\.([a-z0-9]{1,6})$/i) || [])[1] || '').toUpperCase(),
    String(f.fPrim || '').slice(0, 10), String(f.fUlt || '').slice(0, 10), f.quien || '', f.quienUlt || '', f.flujo || '(sin flujo)']);
}
function infDetalleFi(flujos, incid) {
  const conCr = (incid || []).some(x => x.cr), campo = conCr ? 'cr' : 'im';
  return {
    criterio: conCr ? 'criticidad' : 'impacto', estados: 'forma',   // v1.410: los estados de Forma, uno a uno
    incid: (incid || []).map(x => [x.e || '', x[campo] || '(en blanco)', x.t || '', x.c || '', x.f || '', x.fc || (/cerrad/i.test(String(x.e || '')) ? (x.fu || '') : ''),
      /vencid/i.test(String(x.v || '')) && !/cerrad|completad/i.test(String(x.e || '')) ? 1 : 0,   // v1.410: (una completada no vence, como antes)
      x.v || '(sin fecha)', x.cr || '', x.im || '', x.ri || '', x.di || '', x.n || '', x.ti || '', x.a || '']),   // v1.342: los del tablero del visor
    flujos: (flujos || []).map(f => [f.e || f.estado || '', f.w || '', f.f || '', /vencid/i.test(String(f.v || '')) && !/cerrad|anulad/i.test(String(f.e || '')) ? 1 : 0,
      f.v || '(sin fecha)', f.n || '']),
  };
}
function infAnotaErrorDetalle(pid, parte, msg) {
  try {
    const ruta = path.join(INF_DIR, 'det-' + String(pid).replace(/[^\w.-]/g, '_') + '-' + parte + '.json');
    const prev = leeJsonSeguro(ruta, null) || { fecha: '', hora: '', incid: [], flujos: [] };
    prev.error = sinTokens(msg);   // v1.346
    guardaJson(ruta, prev);
    try { respaldo.marca(ruta); } catch (e) {}
  } catch (e) { console.warn('[informes] detalle (error): ' + e.message); }
}
function infGuardaDetalle(pid, parte, datos) {
  try {
    const ruta = path.join(INF_DIR, 'det-' + String(pid).replace(/[^\w.-]/g, '_') + '-' + parte + '.json');
    guardaJson(ruta, datos);
    try { respaldo.marca(ruta); } catch (e) {}
  } catch (e) { console.warn('[informes] detalle: ' + e.message); }
}

/** v1.411: el detalle de flujos e incidencias de la instantanea con "Creado por" (columna 15, como el analisis guardado). Pura. */
function infDetalleFiConCreador(flujos, incid) {
  const d = infDetalleFi(flujos, incid);
  d.incid.forEach((r, i) => { r.push(String(((incid || [])[i] || {}).o || '')); });
  return d;
}
function infResumenProyecto(filas, flujos, incid) {
  const cuenta = (arr, f) => { const m = {}; for (const x of arr || []) { const k = f(x) || '(sin dato)'; m[k] = (m[k] || 0) + 1; } return m; };
  // v1.314: "No aprobado" se contaba como Aprobado (la regla de aprobado iba primero): ahora el rechazo manda
  const estadoDoc = (e) => { const t = String(e || '').toLowerCase(); return !t ? 'Sin flujo' : /rechaz|reject|no aprob/.test(t) ? 'Rechazado' : /aprob|approved/.test(t) ? 'Aprobado' : /revisi|review|proceso|pendiente|progress/.test(t) ? 'En revision' : e; };
  // v1.314: "aprobados" = aprobado + aceptado (A) + aceptado con comentarios (B): en La Caleta salia 0 con 4.149 aceptados
  const esAprob = (e) => /aprob|approv|acept|accept/i.test(String(e || '')) && !/no aprob|rechaz|reject/i.test(String(e || ''));
  const porCarpeta = {};
  for (const f of filas || []) {
    const k = f.nivel1 || String(f.ruta || '').split('/')[0] || '(raiz)';
    const c = porCarpeta[k] || (porCarpeta[k] = { n: 0, aprob: 0, rev: 0, rech: 0 });
    c.n++; if (esAprob(f.estado)) c.aprob++; else if (estadoDoc(f.estado) === 'En revision') c.rev++; else if (estadoDoc(f.estado) === 'Rechazado') c.rech++;
  }
  const docs = { total: (filas || []).length, porEstado: cuenta(filas, f => estadoDoc(f.estado)), aprobados: (filas || []).filter(f => esAprob(f.estado)).length,
                 porCarpeta: Object.fromEntries(Object.entries(porCarpeta).map(([k, v]) => [k, v.n])), carpetas: porCarpeta };
  const fl = { total: (flujos || []).length, porEstado: cuenta(flujos, f => f.e || f.estado), porPlantilla: cuenta(flujos, f => f.w),
               vencidos: (flujos || []).filter(f => /vencid/i.test(String(f.v || '')) && !/cerrad|anulad/i.test(String(f.e || ''))).length };
  // criticidad (ANIN) o impacto (GHEMET): la que tenga datos
  const conCr = (incid || []).some(x => x.cr), campo = conCr ? 'cr' : 'im';
  const inc = { total: (incid || []).length, porEstado: cuenta(incid, x => x.e), porCriticidad: cuenta(incid, x => x[campo]), criterio: conCr ? 'criticidad' : 'impacto',
                vencidas: (incid || []).filter(x => /vencid/i.test(String(x.v || '')) && !/cerrad|completad/i.test(String(x.e || ''))).length,
                estados: 'forma',   // v1.410: los estados de Forma, uno a uno ("Abierto" = Abierta); sin esta marca, una corrida anterior
                serieNeta: infSerieNeta(incid),
                ids: (incid || []).map(x => String(x.n || x.ti || '') + '|' + String(x.e || '')) };   // n: el numero de la incidencia en Forma
  return { docs, flujos: fl, incid: inc };
}
/** v1.314: incidencias SIN RESOLVER a lo largo del tiempo (+ al crearse, - al cerrarse), por semana, ultimos 18 meses. Pura. */
function infSerieNeta(incid) {
  const dia = (s) => (/^\d{4}-\d{2}-\d{2}/.test(String(s || '')) ? String(s).slice(0, 10) : '');
  const ev = new Map();
  for (const x of incid || []) {
    const f = dia(x.f); if (!f) continue;
    ev.set(f, (ev.get(f) || 0) + 1);
    if (/cerrad/i.test(String(x.e || ''))) { const c = dia(x.fc) || dia(x.fu) || f; const cc = c < f ? f : c; ev.set(cc, (ev.get(cc) || 0) - 1); }
  }
  const dias = [...ev.keys()].sort();
  if (!dias.length) return [];
  let total = 0; const semana = new Map();
  for (const d of dias) { total += ev.get(d); const t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() - ((t.getUTCDay() + 6) % 7)); semana.set(t.toISOString().slice(0, 10), total); }
  return [...semana.entries()].slice(-78);
}

/** Lo que cambio respecto del informe anterior (por proyecto). Pura. */
function infDelta(actual, anterior) {
  const d = (a, b) => (a || 0) - (b || 0);
  if (!anterior) return null;
  const antes = new Map((anterior.incid.ids || []).map(s => [s.split('|')[0], s.split('|')[1]]));
  let nuevas = 0, cerradas = 0;
  for (const s of actual.incid.ids || []) {
    const [id, e] = s.split('|');
    if (!antes.has(id)) nuevas++;
    else if (!/cerrad/i.test(antes.get(id)) && /cerrad/i.test(e)) cerradas++;
  }
  return {
    docs: d(actual.docs.total, anterior.docs.total),
    aprobados: d(actual.docs.aprobados != null ? actual.docs.aprobados : actual.docs.porEstado.Aprobado, anterior.docs.aprobados != null ? anterior.docs.aprobados : anterior.docs.porEstado.Aprobado),
    incidAbiertas: d(actual.incid.porEstado.Abierto, anterior.incid.porEstado.Abierto),
    incidNuevas: nuevas, incidCerradas: cerradas,
    flujos: d(actual.flujos.total, anterior.flujos.total),
  };
}
/** ¿Hubo avance? (un veredicto corto por proyecto). Pura. */
function infVeredicto(delta) {
  if (!delta) return 'Primer informe: linea base';
  const bueno = (delta.aprobados > 0) + (delta.incidCerradas > 0) + (delta.docs > 0) + ((delta.intResueltas || 0) > (delta.intNuevas || 0));   // v1.311: + interferencias
  const malo = (delta.incidNuevas > delta.incidCerradas) + (delta.aprobados < 0) + ((delta.intNuevas || 0) > (delta.intResueltas || 0));
  if (!bueno && !malo) return 'Sin avance desde el informe anterior';
  if (bueno && !malo) return 'Con avance';
  if (!bueno && malo) return 'Retroceso';
  return 'Avance parcial';
}

/* ============================================================================
 * v1.314 — EL PDF EJECUTIVO. Horizontal, con la misma lectura que los modulos
 * "Documentacion en Forma" y "Flujos de trabajo e incidencias": tarjetas de
 * indicadores, donuts (documentos por estado de revision, incidencias por estado
 * y por criticidad/impacto, flujos por estado), tablas (carpetas, plantillas de
 * flujo) y lineas de tiempo (incidencias sin resolver, y la EVOLUCION entre
 * informes, que crece con cada corrida). Primera pagina: el resumen de todos.
 * ========================================================================== */
const INF_COL = { 'Aprobado': '#2e9e4f', 'Aceptado (A)': '#2e9e4f', 'Aceptado con comentarios (B)': '#7cc36a', 'En revision': '#e8b04a', 'Rechazado': '#d15b5b',
  'Sin flujo': '#9aa6b2', 'CERRADO': '#3b7dd8', 'Abierto': '#d15b5b', 'Pendiente': '#e8b04a', 'Cerrado': '#2e9e4f', 'Anulado': '#9aa6b2',
  // v1.410: los estados de incidencia de Forma, uno a uno
  'Borrador': '#9aa6b2', 'En curso': '#4da3ff', 'En revisi\u00f3n': '#7a5cc4', 'Completada': '#1aa39a', 'No aprobada': '#b8487a', 'En disputa': '#8b1e1e',
  'Critica': '#8b1e1e', 'Cr\u00edtica': '#8b1e1e', 'Grave': '#d15b5b', 'Moderada': '#e8b04a', 'Leve': '#4da3ff', '(sin dato)': '#c3cad1' };
const INF_PALETA = ['#3b7dd8', '#7a5cc4', '#1aa39a', '#c47a2c', '#b8487a', '#5a8f29', '#6b7c8f', '#d4a017'];
function infColor(k, i) { return INF_COL[k] || INF_PALETA[i % INF_PALETA.length]; }
/** Porciones de un donut (angulos) a partir de {clave: n}, de mayor a menor. Pura. */
function infPorciones(obj) {
  const arr = Object.entries(obj || {}).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  const total = arr.reduce((t, [, v]) => t + v, 0);
  let a0 = -Math.PI / 2;
  return { total, partes: arr.map(([k, v], i) => { const a = total ? (v / total) * 2 * Math.PI : 0; const p = { k, v, pct: total ? v / total : 0, a0, a1: a0 + a, col: infColor(k, i) }; a0 += a; return p; }) };
}
function infPdf(inf) {
  return new Promise((res, rej) => {
    let PDF; try { PDF = require('pdfkit'); } catch (e) { return rej(new Error('falta pdfkit')); }
    const doc = new PDF({ size: 'A4', layout: 'landscape', margins: { top: 28, left: 28, right: 28, bottom: 6 }, info: { Title: 'Informe de avance BIM ' + inf.fecha + ' ' + inf.hora, Author: 'Visor para seguimiento BIM' } });
    const partes = []; doc.on('data', b => partes.push(b)); doc.on('end', () => res(Buffer.concat(partes))); doc.on('error', rej);
    const W = doc.page.width, M = 28, AZUL = '#15466b', GRIS = '#5b6770', CLARO = '#eef2f5';
    const n = (x) => Number(x || 0).toLocaleString('es-PE');
    // recorta un texto para que quepa en su ancho (sin partir la fila en dos)
    const corta = (t, ancho, tam, negrita) => { doc.font(negrita ? 'Helvetica-Bold' : 'Helvetica').fontSize(tam); let s = String(t == null ? '' : t);
      if (doc.widthOfString(s) <= ancho) return s; while (s.length > 1 && doc.widthOfString(s + '\u2026') > ancho) s = s.slice(0, -1); return s + '\u2026'; };
    const pct = (a, b) => (b ? Math.round(1000 * a / b) / 10 : 0) + '%';
    const colVer = (v) => /Con avance/.test(v) ? '#2e9e4f' : /Retroceso|Sin avance/.test(v) ? '#d15b5b' : /linea base/i.test(v) ? '#3b7dd8' : '#e8b04a';
    const banda = (titulo, sub) => {
      doc.rect(0, 0, W, 54).fill(AZUL);
      doc.fillColor('#fff').fontSize(17).font('Helvetica-Bold').text(titulo, M, 13, { width: W - 2 * M - 180 });
      doc.fontSize(8.5).font('Helvetica').fillColor('#cfe3f1').text(sub, M, 36, { width: W - 2 * M - 180 });
      doc.fontSize(8).fillColor('#cfe3f1').text('Corte: ' + inf.fecha + ' ' + inf.hora + ' (Peru)', W - M - 170, 16, { width: 170, align: 'right' });
    };
    const pie = () => { doc.fontSize(6.5).fillColor(GRIS).font('Helvetica').text('\u00a9 2026 Erick Jeashon Torres L\u00f3pez \u00b7 Visor para seguimiento BIM \u00b7 Todos los derechos reservados \u00b7 Informe generado automaticamente',
      M, doc.page.height - 18, { width: W - 2 * M, align: 'center', lineBreak: false }); };
    const tarjeta = (x, y, w, h, valor, rotulo, col, extra) => {
      doc.roundedRect(x, y, w, h, 6).fill(CLARO);
      doc.rect(x, y, 4, h).fill(col || AZUL);
      doc.fillColor(col || AZUL).font('Helvetica-Bold').fontSize(17).text(valor, x + 10, y + 7, { width: w - 14 });
      doc.fillColor(GRIS).font('Helvetica').fontSize(7.5).text(rotulo, x + 10, y + 29, { width: w - 14 });
      if (extra) doc.fillColor(GRIS).fontSize(7).text(extra, x + 10, y + 40, { width: w - 14 });
    };
    const donut = (cx, cy, r, obj, titulo, anchoLeyenda) => {
      const { total, partes: ps } = infPorciones(obj);
      doc.fillColor('#222').font('Helvetica-Bold').fontSize(9).text(titulo, cx - r, cy - r - 16, { width: 2 * r + (anchoLeyenda || 110) });
      const r0 = r * 0.58;
      if (!total) { doc.circle(cx, cy, r).lineWidth(r - r0).strokeColor('#dde3e8').stroke(); }
      for (const p of ps) {
        const d = p.a1 - p.a0;
        if (d >= 2 * Math.PI - 1e-6) { doc.circle(cx, cy, (r + r0) / 2).lineWidth(r - r0).strokeColor(p.col).stroke(); continue; }
        const P = (a, rr) => [cx + rr * Math.cos(a), cy + rr * Math.sin(a)], L = d > Math.PI ? 1 : 0;
        const [x0, y0] = P(p.a0, r), [x1, y1] = P(p.a1, r), [x2, y2] = P(p.a1, r0), [x3, y3] = P(p.a0, r0);
        doc.path(`M ${x0} ${y0} A ${r} ${r} 0 ${L} 1 ${x1} ${y1} L ${x2} ${y2} A ${r0} ${r0} 0 ${L} 0 ${x3} ${y3} Z`).fill(p.col);
      }
      doc.fillColor('#222').font('Helvetica-Bold').fontSize(12).text(n(total), cx - r0, cy - 8, { width: 2 * r0, align: 'center' });
      doc.font('Helvetica').fontSize(6.5).fillColor(GRIS).text('total', cx - r0, cy + 6, { width: 2 * r0, align: 'center' });
      let ly = cy - r + 2;
      const muchas = ps.length > 8, paso = muchas ? 9.6 : 12, letra = muchas ? 6.6 : 7.5;   // v1.410: hasta 10 (los estados de Forma)
      for (const p of ps.slice(0, muchas ? 10 : 8)) {
        doc.rect(cx + r + 8, ly + 1, muchas ? 6 : 7, muchas ? 6 : 7).fill(p.col);
        const etq = corta(String(p.k), (anchoLeyenda || 110) - 70, letra) + '  ' + n(p.v) + ' (' + Math.round(p.pct * 100) + '%)';
        doc.fillColor('#222').font('Helvetica').fontSize(letra).text(etq, cx + r + 19, ly, { width: (anchoLeyenda || 110) - 4, lineBreak: false });
        ly += paso;
      }
    };
    const tabla = (x, y, anchos, cab, filas, alto) => {
      const h = alto || 14;
      doc.rect(x, y, anchos.reduce((a, b) => a + b, 0), h).fill(AZUL);
      let cx = x;
      cab.forEach((c, i) => { const tt = corta(c, anchos[i] - 6, 7.5, true); doc.fillColor('#fff').font('Helvetica-Bold').fontSize(7.5).text(tt, cx + 3, y + 3.5, { width: anchos[i] - 6, lineBreak: false, align: i ? 'right' : 'left' }); cx += anchos[i]; });
      filas.forEach((f, k) => {
        const yy = y + h * (k + 1);
        if (k % 2) doc.rect(x, yy, anchos.reduce((a, b) => a + b, 0), h).fill('#f5f7f9');
        let xx = x;
        f.forEach((c, i) => { const col = (c && c.col) || '#222', neg = !!(c && c.b); const tt = corta(c && c.t != null ? c.t : c, anchos[i] - 6, 7.5, neg);
          doc.fillColor(col).font(neg ? 'Helvetica-Bold' : 'Helvetica').fontSize(7.5).text(tt, xx + 3, yy + 3.5, { width: anchos[i] - 6, lineBreak: false, align: i ? 'right' : 'left' }); xx += anchos[i]; });
      });
      return y + h * (filas.length + 1);
    };
    const lineas = (x, y, w, h, titulo, series, etiquetas) => {
      doc.fillColor('#222').font('Helvetica-Bold').fontSize(9).text(titulo, x, y - 14, { width: w });
      doc.rect(x, y, w, h).lineWidth(0.5).strokeColor('#d7dde2').stroke();
      const todos = series.flatMap(s => s.v.filter(v => v != null));
      if (!todos.length || (etiquetas || []).length < 2) { doc.fillColor(GRIS).font('Helvetica').fontSize(8).text(etiquetas && etiquetas.length === 1 ? 'Linea base: la linea de tiempo se construye con cada informe.' : 'Sin datos con fecha.', x + 8, y + h / 2 - 5, { width: w - 16, align: 'center' }); return; }
      const max = Math.max(1, ...todos), N = etiquetas.length;
      const X = (i) => x + 26 + (N > 1 ? i * (w - 36) / (N - 1) : 0), Y = (v) => y + h - 14 - (v / max) * (h - 26);
      for (let g = 0; g <= 4; g++) { const v = max * g / 4, yy = Y(v); doc.moveTo(x + 24, yy).lineTo(x + w - 6, yy).lineWidth(0.3).strokeColor('#e6eaee').stroke(); doc.fillColor(GRIS).fontSize(6).text(n(Math.round(v)), x + 1, yy - 3, { width: 22, align: 'right', lineBreak: false }); }
      series.forEach(s => {
        let prim = true;
        s.v.forEach((v, i) => { if (v == null) return; if (prim) { doc.moveTo(X(i), Y(v)); prim = false; } else doc.lineTo(X(i), Y(v)); });
        doc.lineWidth(1.6).strokeColor(s.col).stroke();
        const u = s.v.length - 1; if (s.v[u] != null) { doc.circle(X(u), Y(s.v[u]), 2.2).fill(s.col); doc.fillColor(s.col).fontSize(7).font('Helvetica-Bold').text(n(s.v[u]), X(u) - 30, Y(s.v[u]) - 11, { width: 30, align: 'right', lineBreak: false }); }
      });
      const paso = Math.max(1, Math.ceil(N / 8));
      for (let i = 0; i < N; i += paso) doc.fillColor(GRIS).font('Helvetica').fontSize(6).text(String(etiquetas[i]), X(i) - 20, y + h - 10, { width: 40, align: 'center', lineBreak: false });
      let lx = x + 26; series.forEach(s => { doc.rect(lx, y + 4, 8, 3).fill(s.col); doc.fillColor('#222').fontSize(7).text(s.nombre, lx + 11, y + 1.5, { lineBreak: false }); lx += 16 + doc.widthOfString(s.nombre); });
    };

    // ---------- pagina 1: resumen de todos ----------
    banda('Informe de avance BIM', 'Documentos en Forma \u00b7 flujos de revision \u00b7 incidencias \u00b7 interferencias integrales \u00b7 ' + inf.proyectos.length + ' proyecto(s) \u00b7 ' +
      (inf.motivo || '') + (inf.anterior ? ' \u00b7 comparado con el informe anterior de cada proyecto' : ''));
    // v1.410: las incidencias con el estado de Forma: sin cerrar = todo menos "Cerrada"; otras = las sin cerrar que no estan "Abierta"
    const sinCerrar = (pe) => Object.entries(pe || {}).reduce((n, [k, v]) => n + (/clos|cerrad|void|anulad/i.test(k) ? 0 : Number(v) || 0), 0);
    const infOtrasSinCerrar = (pe) => sinCerrar(pe) - (Number((pe || {}).Abierto) || 0);
    // (las incidencias de una corrida anterior a la v1.410 se marcan con * y se explica: "abiertas" incluia borradores)
    const incViejo = (p) => !!(p && p.resumen && p.resumen.incid && p.resumen.incid.total && p.resumen.incid.estados !== 'forma');
    const marcaViejo = (p) => (incViejo(p) ? ' *' : '');
    const tot = inf.proyectos.reduce((a, p) => { const r = p.resumen || {}; a.arch += (r.docs || {}).total || 0; a.aprob += (r.docs || {}).aprobados || 0;
      a.incA += ((r.incid || {}).porEstado || {}).Abierto || 0; a.incP += infOtrasSinCerrar((r.incid || {}).porEstado); a.fl += ((r.flujos || {}).porEstado || {}).Abierto || 0; return a; }, { arch: 0, aprob: 0, incA: 0, incP: 0, fl: 0 });   // v1.410: abiertas = "Abierta" de Forma
    const cw = (W - 2 * M - 4 * 10) / 5;
    tarjeta(M, 66, cw, 52, n(tot.arch), 'archivos en Forma', AZUL);
    tarjeta(M + (cw + 10), 66, cw, 52, pct(tot.aprob, tot.arch), 'aprobados / aceptados (' + n(tot.aprob) + ')', '#2e9e4f');
    tarjeta(M + 2 * (cw + 10), 66, cw, 52, n(tot.fl), 'flujos de revision abiertos', '#e8b04a');
    tarjeta(M + 3 * (cw + 10), 66, cw, 52, n(tot.incA), 'incidencias abiertas', '#d15b5b');
    tarjeta(M + 4 * (cw + 10), 66, cw, 52, n(tot.incP), 'incidencias en otros estados sin cerrar', '#e8b04a');
    const filasRes = inf.proyectos.map(p => { const r = p.resumen || {}, d = r.docs || {}, ie = (r.incid || {}).porEstado || {}, fe = (r.flujos || {}).porEstado || {};
      return [{ t: String(p.nombre).slice(0, 42) + marcaViejo(p), b: true }, n(d.total), pct(d.aprobados || 0, d.total), n((d.porEstado || {})['En revision']), n((d.porEstado || {}).Rechazado),
        n(fe.Abierto), n(ie.Abierto), n(infOtrasSinCerrar(ie)), n(ie.Cerrado), p.interf ? n(p.interf.total) : '-', { t: p.veredicto, col: colVer(p.veredicto), b: true }]; });
    tabla(M, 136, [176, 52, 52, 56, 56, 52, 56, 56, 56, 50, 124], ['Proyecto', 'Archivos', '% aprob.', 'En revision', 'Rechazados', 'Flujos ab.', 'Inc. abiertas', 'Inc. otras', 'Inc. cerradas', 'Interf.', 'Veredicto'], filasRes, 16);
    doc.fillColor(GRIS).font('Helvetica').fontSize(7.5).text('Aprobados = aprobado + aceptado (A) + aceptado con comentarios (B). Incidencias con el estado de Forma: abiertas = "Abierta", cerradas = "Cerrada", otras = borrador, pendiente, en curso, en revision, completada, no aprobada o en disputa. Veredicto: compara con el informe anterior de cada proyecto (archivos, aprobados, incidencias nuevas y cerradas, interferencias).',
      M, 136 + 16 * (filasRes.length + 1) + 8, { width: W - 2 * M });
    if (inf.proyectos.some(incViejo)) doc.fillColor('#b36b00').fontSize(7.5).text('* Incidencias leidas antes de la v1.410: ahi "abiertas" incluye los borradores y "cerradas" las completadas. Se corrigen en la siguiente lectura de incidencias con la cuenta (Generar ahora o la corrida programada).', { width: W - 2 * M });
    if (inf.proyectos.some(p => p.criterioInc === 'cambio')) doc.fillColor('#b36b00').fontSize(7.5).text('Desde este informe las incidencias llevan el estado de Forma ("abiertas" = Abierta; los borradores aparte): la diferencia con el informe anterior en abiertas y cerradas es por el cambio de criterio, no avance.', { width: W - 2 * M });
    if ((inf.errores || []).length) doc.fillColor('#b36b00').fontSize(7).text('Avisos de Autodesk: ' + inf.errores.slice(0, 5).join(' \u00b7 '), { width: W - 2 * M });
    // el conjunto de todos los proyectos, en donuts
    const suma = (f) => { const m = {}; for (const p of inf.proyectos) for (const [k, v] of Object.entries(f(p.resumen || {}) || {})) m[k] = (m[k] || 0) + v; return m; };
    const yD = Math.max(300, 136 + 16 * (filasRes.length + 1) + 90);
    if (yD < doc.page.height - 90) {
      donut(M + 58, yD, 48, suma(r => (r.docs || {}).porEstado), 'Documentos por estado (todos los proyectos)', 160);
      donut(M + 330, yD, 48, suma(r => (r.incid || {}).porEstado), 'Incidencias por estado (todos)', 120);
      donut(M + 590, yD, 48, suma(r => (r.flujos || {}).porEstado), 'Flujos de revision por estado (todos)', 120);
    }
    pie();

    // ---------- por proyecto: dos paginas ----------
    for (const p of inf.proyectos) {
      const r = p.resumen || {}, d = r.docs || {}, ie = (r.incid || {}).porEstado || {}, fe = (r.flujos || {}).porEstado || {}, dl = p.delta;
      const fmt = (x) => (x > 0 ? '+' : '') + n(x);
      doc.addPage();
      banda(p.nombre, p.veredicto + (p.error ? ' \u00b7 ' + p.error : '') + (dl ? '' : ' \u00b7 primer informe de este proyecto') +
        (incViejo(p) ? ' \u00b7 incidencias con el criterio anterior a la v1.410 (abiertas con borradores)' : p.criterioInc === 'cambio' ? ' \u00b7 desde este informe, estados de Forma (abiertas = Abierta)' : ''));
      doc.roundedRect(W - M - 170, 36, 170, 14, 7).fill(colVer(p.veredicto));
      doc.fillColor('#fff').font('Helvetica-Bold').fontSize(7.5).text(p.veredicto, W - M - 168, 39.5, { width: 166, align: 'center', lineBreak: false });
      tarjeta(M, 64, cw, 50, n(d.total), 'archivos en Forma', AZUL, dl ? fmt(dl.docs) + ' vs anterior' : '');
      tarjeta(M + (cw + 10), 64, cw, 50, pct(d.aprobados || 0, d.total), 'aprobados / aceptados (' + n(d.aprobados) + ')', '#2e9e4f', dl ? fmt(dl.aprobados) + ' vs anterior' : '');
      tarjeta(M + 2 * (cw + 10), 64, cw, 50, n(fe.Abierto), 'flujos de revision abiertos', '#e8b04a', (r.flujos || {}).vencidos ? n(r.flujos.vencidos) + ' vencido(s)' : '');
      tarjeta(M + 3 * (cw + 10), 64, cw, 50, n(sinCerrar(ie)), 'incidencias sin cerrar', '#d15b5b', dl ? n(dl.incidNuevas) + ' nuevas \u00b7 ' + n(dl.incidCerradas) + ' cerradas' : '');
      tarjeta(M + 4 * (cw + 10), 64, cw, 50, p.interf ? n(p.interf.total) : '-', 'interferencias integrales', '#7a5cc4', p.interf && p.interf.delta ? n(p.interf.delta.nuevas) + ' nuevas \u00b7 ' + n(p.interf.delta.resueltas) + ' resueltas' : (p.interf ? 'linea base' : 'sin corrida'));
      donut(M + 58, 196, 50, d.porEstado || {}, 'Documentos por estado de revision', 150);
      donut(M + 330, 196, 50, ie, 'Incidencias por estado', 120);
      donut(M + 590, 196, 50, (r.incid || {}).porCriticidad || {}, 'Incidencias por ' + ((r.incid || {}).criterio || 'criticidad'), 130);
      const carp = Object.entries(d.carpetas || {}).sort((a, b) => b[1].n - a[1].n).slice(0, 11);
      const yT = tabla(M, 284, [170, 50, 50, 50, 50, 44], ['Carpeta (nivel 1)', 'Archivos', 'Aprob.', 'En rev.', 'Rechaz.', '% aprob.'],
        carp.map(([k, v]) => [String(k).slice(0, 34), n(v.n), n(v.aprob), n(v.rev), n(v.rech), pct(v.aprob, v.n)]), 14);
      if (!carp.length) doc.fillColor(GRIS).fontSize(8).text('Sin archivos leidos.', M, yT + 4);
      const sn = (r.incid || {}).serieNeta || [];
      lineas(M + 440, 298, W - 2 * M - 440, 190, 'Incidencias sin resolver en el tiempo (creadas - cerradas, por semana)',
        [{ nombre: 'sin resolver', col: '#d15b5b', v: sn.map(x => x[1]) }], sn.map(x => x[0].slice(2).replace(/-/g, '/')));
      pie();

      doc.addPage();
      banda(p.nombre, 'Flujos de revision, evolucion entre informes e interferencias');
      donut(M + 58, 138, 50, fe, 'Flujos de revision por estado', 120);
      const plant = Object.entries((r.flujos || {}).porPlantilla || {}).sort((a, b) => b[1] - a[1]).slice(0, 8);
      tabla(M + 300, 82, [250, 60], ['Plantilla de flujo', 'Flujos'], plant.map(([k, v]) => [String(k), n(v)]), 14);
      const h = p.historial || [], et = h.map(x => x.fecha.slice(5).replace('-', '/') + ' ' + x.hora);
      // la evolucion en DOS graficos (documentos | pendientes): con escalas tan distintas, en uno solo las lineas chicas quedaban planas
      lineas(M, 236, (W - 2 * M) * 0.62, 120, 'Evolucion entre informes: documentos', [
        { nombre: 'archivos', col: '#3b7dd8', v: h.map(x => x.archivos) }, { nombre: 'aprobados / aceptados', col: '#2e9e4f', v: h.map(x => x.aprobados) }], et);
      lineas(M, 388, (W - 2 * M) * 0.62, 120, 'Evolucion entre informes: pendientes', [
        { nombre: 'incidencias sin resolver', col: '#d15b5b', v: h.map(x => x.incSinResolver) }, { nombre: 'flujos abiertos', col: '#e8b04a', v: h.map(x => x.flujosAbiertos) },
        { nombre: 'interferencias', col: '#7a5cc4', v: h.map(x => x.interf) }], et);
      const xI = M + (W - 2 * M) * 0.62 + 18, wI = W - M - xI;
      doc.fillColor('#222').font('Helvetica-Bold').fontSize(9).text('Interferencias integrales', xI, 208, { width: wI });
      if (!p.interf) doc.fillColor(GRIS).font('Helvetica').fontSize(8).text('Sin corrida en las ultimas 24 h. Se suman con la vista "Interferencias programadas" o el boton "Enviar al informe automatico" del modulo.', xI, 224, { width: wI });
      else {
        const it = p.interf, pc = it.porCriticidad || {};
        doc.fillColor(GRIS).font('Helvetica').fontSize(7.5).text('Vista: ' + (it.vista || '-') + ' \u00b7 ' + it.fecha + ' ' + it.hora, xI, 222, { width: wI });
        tabla(xI, 236, [wI - 60, 60], ['Indicador', 'Valor'], [['Total', n(it.total)], ['Graves', n(pc.grave)], ['Medias', n(pc.media)], ['Leves', n(pc.leve)]]
          .concat(it.delta ? [['Nuevas', n(it.delta.nuevas)], ['Resueltas', n(it.delta.resueltas)], ['Persistentes', n(it.delta.persistentes)]] : [['Comparacion', 'linea base']]), 14);
        if ((it.porModelo || []).length) doc.fillColor(GRIS).fontSize(7).text('Entre modelos: ' + it.porModelo.slice(0, 5).map(m => m.par + ' ' + m.n).join(' \u00b7 '), xI, 380, { width: wI });
      }
      pie();
    }
    doc.end();
  });
}

/** Una corrida completa: proyectos -> resumen -> comparacion -> PDF -> historial (y correo). */
async function infCorre(motivo) {
  const opciones = arguments[1];   // v1.314: { proyectos } (la firma se conserva: la verifican versiones anteriores)
  const elegidosAhora = (opciones && Array.isArray(opciones.proyectos) && opciones.proyectos.length) ? opciones.proyectos.map(String) : null;   // v1.314: "Generar ahora" solo con los elegidos
  if (INF_ESTADO.corriendo) return { error: 'ya-corriendo' };
  INF_ESTADO.corriendo = true; INF_ESTADO.inicio = Date.now(); INF_ESTADO.error = '';
  // v1.335: cada corrida con su numero; la que se cancela no puede pisar a la siguiente
  const miGen = INF_ESTADO.gen = (INF_ESTADO.gen || 0) + 1;
  INF_ESTADO.genCorriendo = miGen; INF_ESTADO.cancelada = 0; INF_ESTADO.pasoT = Date.now();
  INF_ESTADO.motivo = String(motivo || ''); INF_ESTADO.nProyectos = elegidosAhora ? elegidosAhora.length : 0;
  // v1.335: cada paso comprueba que esta corrida siga vigente; la cancelada se detiene en el siguiente
  const paso = (t, x) => { if (INF_ESTADO.genCorriendo !== miGen) throw new Error('cancelada'); infPaso(t, x); };
  const t0 = Date.now(), conf = infLeeConf(), { dia, hora } = infAhoraPeru(t0);
  try { fs.mkdirSync(INF_DIR, { recursive: true }); fs.writeFileSync(INF_RUN, JSON.stringify({ inicio: new Date(t0).toISOString(), motivo, fin: null })); } catch (e) {}
  paso('Pidiendo permiso a Autodesk...');
  try {
    const { token, via } = await infTokenPara(opciones);   // v1.346
    paso('Flujos e incidencias de los proyectos...', { via });
    /*
     * v1.334 — QUE SE EXTRAE. Desde el portal se elige: "docs" (Documentacion en
     * Forma), "flujos" (flujos de revision e incidencias) o las dos (el informe
     * completo, como siempre). Lo que NO se mide en esta corrida se copia de la
     * instantanea anterior del proyecto y queda marcado en resumen.medido: la
     * serie no cae a cero por no haberlo leido.
     */
    const pedidas = (opciones && opciones.partes) || { docs: true, flujos: true };
    // v1.346: con el permiso de la aplicacion sola, Autodesk niega flujos e incidencias: no se intentan (antes: ~2 min de reintentos
    // por pagina y un 401 con el token dentro), se avisa en cada proyecto y se conserva el detalle anterior.
    const sinUsuario = /^aplicacion/.test(String(via || ''));
    const partes = sinUsuario ? { docs: pedidas.docs, flujos: false } : pedidas;
    const job = { errores: [], vivos: new Set(), soloDocs: partes.flujos === false };
    const port = await censaPortafolio(token, conf.hub || '', job, elegidosAhora || (conf.proyectos && conf.proyectos.length ? conf.proyectos : null));
    // v1.314: los informes anteriores (del mas nuevo al mas viejo): cada proyecto se compara con SU ultimo informe
    // (aunque el ultimo informe general fuera de otros proyectos) y arma su linea de tiempo entre informes.
    // v1.406: livianos (sin la lista de incidencias ni el historial de cada proyecto); el ultimo de cada proyecto se lee entero (infEntero)
    const anteriores = (() => { try { return fs.readdirSync(INF_DIR).filter(a => /^inf-.*\.json$/.test(a)).sort().reverse().slice(0, 120)
      .map(a => infLeeLiviano(a)).filter(Boolean); } catch (e) { return []; } })();
    const enteros = new Map();   // (en esta corrida: el informe entero de cada "ultimo informe" de un proyecto)
    const previo = anteriores[0] || null;
    const proyectos = [];
    for (let i = 0; i < port.proys.length; i++) {
      const p = port.proys[i];
      paso('Documentos de ' + (p.nombre || p.id) + ' (' + (i + 1) + ' de ' + port.proys.length + ')...');
      let filas = [], error = '';
      const subCenso = { carpetas: 0, archivos: 0, pendientes: 0, errores: [], t: Date.now() };
      if (partes.docs !== false) { try { filas = await censaProyecto(token, p.hub, p.id, subCenso); } catch (e) { error = 'documentos: ' + e.message; } }   // v1.334
      if (subCenso.incompleto) error = (error ? error + '; ' : '') + 'censo INCOMPLETO: ' + (subCenso.noLeidas || []).length + ' carpeta(s) no leida(s): ' +
        (subCenso.noLeidas || []).slice(0, 3).map(x => x.ruta + ' (' + String(x.motivo || '').slice(0, 80) + ')').join('; ');   // v1.313 / v1.318: cual y por que
      const resumen = infResumenProyecto(filas, port.flujos.filter(f => f.p === i), port.incid.filter(x => x.p === i));
      const infAnt = anteriores.find(a => (a.proyectos || []).some(x => x.id === p.id));
      if (infAnt && !enteros.has(infAnt)) enteros.set(infAnt, infEntero(infAnt));
      const ant = infAnt && enteros.get(infAnt) && enteros.get(infAnt).proyectos.find(x => x.id === p.id);   // v1.406: del informe ENTERO (su lista de incidencias, para el delta)
      // v1.334: lo no medido en esta corrida se toma de la instantanea anterior (y se dice)
      resumen.medido = { docs: partes.docs !== false, flujos: partes.flujos !== false };
      if (partes.docs === false && ant && ant.resumen && ant.resumen.docs) resumen.docs = ant.resumen.docs;
      if (partes.flujos === false && ant && ant.resumen) { if (ant.resumen.flujos) resumen.flujos = ant.resumen.flujos; if (ant.resumen.incid) resumen.incid = ant.resumen.incid; }
      const delta = infDelta(resumen, ant && ant.resumen);
      // v1.410: las incidencias de una corrida anterior a la v1.410 ("Abierto" con borradores, "Cerrado" con completadas)
      const incViejo = (r) => !!(r && r.incid && r.incid.total && r.incid.estados !== 'forma');
      const criterioInc = incViejo(resumen) ? 'anterior' : (ant && incViejo(ant.resumen) ? 'cambio' : '');
      const interf = vigUltimaDe(p.id, Date.now());                     // v1.311: interferencias integrales (ultimas 24 h)
      if (delta && interf && interf.delta) { delta.intNuevas = interf.delta.nuevas; delta.intResueltas = interf.delta.resueltas; }
      const punto = (fecha, hora, r, it) => ({ fecha, hora, archivos: (r.docs || {}).total || 0,
        aprobados: (r.docs || {}).aprobados != null ? r.docs.aprobados : ((r.docs || {}).porEstado || {}).Aprobado || 0,
        incSinResolver: portalAbiertas((r.incid || {}).porEstado),   // v1.410: todo lo no cerrado (con los estados de Forma, uno a uno)
        flujosAbiertos: ((r.flujos || {}).porEstado || {}).Abierto || 0, interf: it ? it.total : null });
      const historial = anteriores.slice().reverse().map(a => { const x = (a.proyectos || []).find(y => y.id === p.id); return x && x.resumen ? punto(a.fecha, a.hora, x.resumen, x.interf) : null; })
        .filter(Boolean).slice(-40).concat([punto(dia, hora, resumen, interf)]);
      // v1.341: el detalle, cada parte en su archivo y solo si se midio en esta corrida
      // v1.342: se guarda aunque el censo venga INCOMPLETO (Huanuco: con el aviso, mejor que sin nada); solo si leyo algo
      if (partes.docs !== false && filas.length) infGuardaDetalle(p.id, 'docs', { fecha: dia, hora, aviso: error || '', docs: infDetalleDocs(filas) });
      if (sinUsuario && pedidas.flujos !== false) infAnotaErrorDetalle(p.id, 'fi', dia + ' ' + hora + ': ' + INF_SIN_USUARIO);   // v1.346
      if (partes.flujos !== false) {
        // v1.344: Huanuco quedo en "0 de 0" sin ningun aviso. Ahora el error de Autodesk de ESE proyecto se
        // guarda con el detalle y se muestra; y si no se leyo nada por un error, se conserva el detalle anterior.
        const flP = port.flujos.filter(f => f.p === i), inP = port.incid.filter(x => x.p === i);
        const nom = String(p.nombre || p.id).slice(0, 60);
        const errFi = (port.errores || []).filter(e => String(e).indexOf(nom) === 0);
        if (!flP.length && !inP.length && errFi.length) infAnotaErrorDetalle(p.id, 'fi', dia + ' ' + hora + ': ' + errFi.join(' | '));
        else infGuardaDetalle(p.id, 'fi', Object.assign({ fecha: dia, hora, aviso: errFi.join(' | '), incCompleto: p.incCompleto !== false, verificacion: p.verif || null, nombres: p.nombres || null }, infDetalleFiConCreador(flP, inP)));   // v1.411: + creado por y la verificacion   // v1.412: + nombres (retirados y codigos sin nombre)
      }
      proyectos.push({ id: p.id, nombre: p.nombre || p.id, hub: p.hub, resumen, delta, veredicto: infVeredicto(delta), error, historial, criterioInc,   // v1.410: criterioInc
                       interf: interf ? { vista: interf.vista, fecha: interf.fecha, hora: interf.hora, total: interf.total, delta: interf.delta,
                                          porCriticidad: (interf.resumen || {}).porCriticidad || {}, porModelo: ((interf.resumen || {}).porModelo || []).slice(0, 8) } : null });
    }
    const inf = { id: 'inf-' + dia + '-' + hora.replace(':', ''), fecha: dia, hora, motivo, via, ms: Date.now() - t0, proyectos,
                  anterior: previo ? previo.fecha + ' ' + previo.hora : '',
                  errores: (sinUsuario && pedidas.flujos !== false ? ['flujos e incidencias no leidos: ' + INF_SIN_USUARIO] : []).concat((port.errores || job.errores || []).slice(0, 20)).map(sinTokens) };   // v1.346
    if (INF_ESTADO.genCorriendo !== miGen || INF_ESTADO.cancelada === miGen) throw new Error('cancelada');   // v1.335: cancelada: no se guarda nada
    // v1.312: el resumen se GUARDA ANTES del PDF: aunque el PDF fallara, el informe queda en el historial
    fs.mkdirSync(INF_DIR, { recursive: true });
    paso('Guardando el resumen...');
    if (!guardaJson(path.join(INF_DIR, inf.id + '.json'), inf)) throw new Error('no se pudo guardar el informe en el disco del servidor (' + INF_DIR + ')');
    try { respaldo.marca(path.join(INF_DIR, inf.id + '.json')); } catch (e) {}
    paso('Generando el PDF...');
    let pdf = null;
    try { pdf = await infPdf(inf); fs.writeFileSync(path.join(INF_DIR, inf.id + '.pdf'), pdf); }
    catch (e) { inf.pdfError = e.message; guardaJson(path.join(INF_DIR, inf.id + '.json'), inf); console.warn('[informes] PDF: ' + e.message); }
    if (pdf) { try { respaldo.marca(path.join(INF_DIR, inf.id + '.pdf')); } catch (e) {} }
    if (conf.correos && pdf && !(opciones && opciones.sinCorreo)) {   // v1.334: una extraccion parcial desde el portal no manda correo
      paso('Enviando por correo...');
      await enviarCorreo('Informe de avance BIM ' + dia + ' ' + hora, 'Adjunto el informe automatico de avance (' + proyectos.length + ' proyectos).\n\n' +
        proyectos.map(p => '- ' + p.nombre + ': ' + p.veredicto).join('\n'), conf.correos, [{ filename: inf.id + '.pdf', content: pdf }]);
    }
    paso('Terminada', { fin: 'ok', finCuando: new Date().toISOString(), informe: inf.id, errores: inf.errores, pdfError: inf.pdfError || '' });
    setTimeout(() => { fgActualizaGuardados('corrida ' + inf.id).catch(e => console.warn('[portal] analisis: ' + e.message)); }, 2000);   // v1.364
    return { ok: true, id: inf.id };
  } catch (e) {
    INF_ESTADO.error = e.message;
    paso('Con error', { fin: 'error', finCuando: new Date().toISOString(), error: e.message });
    console.warn('[informes] ' + e.message);
    return { error: e.message };
  } finally { if (INF_ESTADO.genCorriendo === miGen) { INF_ESTADO.corriendo = false; INF_ESTADO.paso = ''; } }   // v1.335: una corrida cancelada no apaga a la siguiente
}

// El reloj: cada 30 s mira si toca (una vez por hora programada y por dia)
setInterval(() => {
  try {
    const conf = infLeeConf(), h = infTocaAhora(conf, Date.now());
    if (!h || INF_ESTADO.corriendo || FG_AUTO.corriendo) return;   // v1.416: tampoco encima de una actualizacion del portal (al siguiente minuto)
    // v1.312: se anota el INTENTO; la hora se da por hecha solo cuando la corrida termina bien
    const dia = infAhoraPeru(Date.now()).dia, prev = (conf.intentos || {})[h];
    conf.intentos = Object.assign({}, conf.intentos, { [h]: { dia, n: prev && prev.dia === dia ? prev.n + 1 : 1 } });
    infGuardaConf(conf);
    infCorre('programado ' + h).then((r) => {
      if (r && r.ok) { const c2 = infLeeConf(); c2.ultimas = Object.assign({}, c2.ultimas, { [h]: dia }); infGuardaConf(c2); }
    });
  } catch (e) {}
}, 30000).unref();                // unref: no retiene el proceso (pruebas que cargan el servidor y terminan)

/* ---------------------------------------------------------------------------
 * v1.311 — INTERFERENCIAS PROGRAMADAS (parte 1): el navegador corre las
 * Interferencias integrales del federado y sube aqui el resultado; se compara
 * con la corrida anterior de la misma vista (por el par de UniqueId de Revit:
 * nuevas / resueltas / persistentes) y entra al informe del proyecto.
 * Las TAREAS son las vistas guardadas cuyo nombre contiene "Interferencias
 * programadas" (las usara el modo vigia de la parte 2).
 * ------------------------------------------------------------------------- */
const VIG_DIR = path.join(RAIZ_DATOS, 'vigia');
const VIG_RUTA = (proyecto, vista) => path.join(VIG_DIR, 'res-' + seguro(proyecto) + '-' + seguro(vista || 'manual') + '.json');
/** Nuevas / resueltas / persistentes entre dos corridas (listas de "uidA|uidB"). Pura. */
function vigDelta(actual, anterior) {
  if (!anterior) return null;
  const A = new Set(actual || []), B = new Set(anterior || []);
  let nuevas = 0, persistentes = 0, resueltas = 0;
  for (const k of A) (B.has(k) ? persistentes++ : nuevas++);
  for (const k of B) if (!A.has(k)) resueltas++;
  return { nuevas, resueltas, persistentes };
}
/** Las vistas que son tareas programadas. Pura. */
function vigEsTarea(nombre) { return /interferencias\s+programadas/i.test(String(nombre || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')); }
/** La ultima corrida de interferencias de un proyecto (de cualquiera de sus vistas), si es de las ultimas 24 h. */
function vigUltimaDe(proyecto, ahoraMs) {
  let mejor = null;
  try {
    for (const a of fs.readdirSync(VIG_DIR)) {
      if (!a.startsWith('res-' + seguro(proyecto) + '-')) continue;
      const d = leeJsonSeguro(path.join(VIG_DIR, a), null);
      const u = d && d.corridas && d.corridas[d.corridas.length - 1];
      if (u && (!mejor || u.cuando > mejor.cuando)) mejor = Object.assign({ vista: d.vistaNombre || d.vistaId || '' }, u);
    }
  } catch (e) {}
  if (mejor && ahoraMs && ahoraMs - Date.parse(mejor.cuando) > 24 * 3600 * 1000) return null;
  return mejor;
}
/*
 * v1.477 — TABLAS DE PLANIFICACION (modulo traido del CDE). El calculo lo hace el visor en el navegador, sobre su indice;
 * aqui solo se guardan las RECETAS de las tablas, por proyecto, para todo el equipo (van al respaldo de GitHub).
 * Receta: { pestanas: [campo…] (hasta 3), grupos: [campo…] (1 a 8), cantidades: [{ campo, etiqueta }] (hasta 12), excluye: […] }.
 * Campo: { tipo: 'dim', dim: modelo|cat|fam|tip|niv } o { tipo: 'param', nombre } (por nombre: sirve en cualquier modelo).
 */
const TPL_DIR = path.join(RAIZ_DATOS, 'tablas-planificacion');
const TPL_RUTA = (proyecto) => path.join(TPL_DIR, 'tablas-' + seguro(proyecto) + '.json');
const TPL_DIMS = ['modelo', 'cat', 'fam', 'tip', 'niv'];
function tplCampo(c) {
  if (!c || typeof c !== 'object') return null;
  if (c.tipo === 'dim' && TPL_DIMS.includes(c.dim)) return { tipo: 'dim', dim: c.dim };
  if (c.tipo !== 'param') return null;
  // v1.479 (CDE v0.36.4 y v0.36.24): un campo puede juntar varios parametros (nombres, en orden); con cada: true, el elemento entra con cada uno de sus valores
  const ns = [...new Set((Array.isArray(c.nombres) && c.nombres.length ? c.nombres : [c.nombre]).map(x => String(x == null ? '' : x).trim().slice(0, 300)).filter(Boolean))].slice(0, 6);
  return !ns.length ? null : ns.length > 1 ? Object.assign({ tipo: 'param', nombre: ns[0], nombres: ns }, c.cada === true ? { cada: true } : {}) : { tipo: 'param', nombre: ns[0] };
}
function tplReceta(t) {
  t = t || {};
  const pestanas = (Array.isArray(t.pestanas) ? t.pestanas : (t.pestanas ? [t.pestanas] : [])).map(tplCampo).filter(Boolean).slice(0, 8);   // v1.479: hasta 8 (antes 3)
  const grupos = (Array.isArray(t.grupos) ? t.grupos : []).map(tplCampo).filter(Boolean).slice(0, 8);
  const cantidades = (Array.isArray(t.cantidades) ? t.cantidades : []).map(c => { const k = tplCampo(c && c.campo); return k && k.tipo === 'param' ? { campo: k, etiqueta: String((c.etiqueta || '')).trim().slice(0, 60) } : null; }).filter(Boolean).slice(0, 12);
  const excluye = (Array.isArray(t.excluye) ? t.excluye : []).map(r => {
    if (!r || typeof r !== 'object') return null;
    const etiqueta = String(r.etiqueta || '').slice(0, 200);
    if (Array.isArray(r.ks) && r.ks.length && r.ks.length <= 8) return { ks: r.ks.map(k => String(k == null ? '' : k).slice(0, 300)), etiqueta };
    if (typeof r.cat === 'string') return { cat: r.cat.slice(0, 300), etiqueta };
    if (typeof r.fam === 'string') return { fam: r.fam.slice(0, 300), etiqueta };
    const e = Number(r.e);
    return Number.isInteger(e) && e > 0 ? { e, etiqueta } : null;
  }).filter(Boolean).slice(0, 300);
  return { pestanas, grupos, cantidades, excluye };
}
app.get('/api/tablas-plan', requireAuth, (req, res) => {
  const p = String((req.query && req.query.proyecto) || '');
  if (!p) return res.status(400).json({ error: 'faltan-datos' });
  // un visitante puede armar tablas de prueba sobre el modelo que ve, pero no recibe las guardadas por el equipo
  if (req.session && req.session.visitante) return res.json({ tablas: [], puedeGuardar: false });
  const d = leeJsonSeguro(TPL_RUTA(p), null);
  res.json({ tablas: d && Array.isArray(d.tablas) ? d.tablas : [], puedeGuardar: puedeEscribir(req) });
});
app.post('/api/tablas-plan', requireAuth, (req, res) => {
  if (!puedeEscribir(req)) return res.status(403).json({ error: 'solo-miembros' });
  const b = req.body || {}, p = String(b.proyecto || ''), L = b.tablas;
  if (!p || !Array.isArray(L)) return res.status(400).json({ error: 'faltan-datos' });
  const quien = quienEs(req);
  const limpias = L.slice(0, 100).map(t => {
    const r = tplReceta(t || {}), nombre = String((t && t.nombre) || '').trim().slice(0, 120);
    if (!nombre || !r.grupos.length) return null;
    return Object.assign({ id: /^[a-z0-9]{4,24}$/.test(String(t.id || '')) ? String(t.id) : 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      nombre, nota: String(t.nota || '').slice(0, 300), por: String(t.por || quien || ''), cuando: String(t.cuando || new Date().toISOString()) }, r);
  }).filter(Boolean);
  try { guardaYRespalda(TPL_RUTA(p), { proyecto: p, guardado: new Date().toISOString(), por: quien, tablas: limpias }); }
  catch (e) { return res.status(500).json({ error: 'no-se-pudo-guardar' }); }
  res.json({ ok: true, tablas: limpias });
});

/* v1.478 — LOOKAHEAD 4D (modulo traido del CDE): su configuracion por proyecto, la conformidad de los protocolos y sus fotos (lookahead-servidor.js) */
try { require('./lookahead-servidor').monta(app, { requireAuth, puedeEscribir, quienEs, leeJsonSeguro, guardaYRespalda, RAIZ_DATOS, seguro, campo: tplCampo, express }); }
catch (e) { console.error('[lookahead] no se pudo montar:', e && e.message); }

/*
 * v1.470 — ANALISIS DE INTERFERENCIAS (modulo «Interferencias integrales», el analisis nuevo).
 * El calculo lo hace el visor en el navegador, con el motor de «Agregar interferencias»; aqui solo:
 *  - /api/interf/ultimo: guarda y devuelve el ULTIMO analisis de un federado (por proyecto y clave del federado), para
 *    volver a abrir su dashboard sin recalcular. Va al respaldo de GitHub.
 *  - /api/interf/ia: el resumen y las prioridades de la IA, con el orden de cerebros de siempre (el configurado y, de
 *    relevo, los demas; Anthropic al final), a partir de las CIFRAS AGREGADAS del analisis (no viaja
 *    el modelo ni la lista entera).
 */
const AXI_DIR = path.join(RAIZ_DATOS, 'interferencias-analisis');
const AXI_RUTA = (proyecto, clave) => path.join(AXI_DIR, 'ana-' + seguro(proyecto) + '-' + seguro(clave) + '.json');
const AXI_MAX_FILAS = 20000;
const AXI_SISTEMA = [
  'Eres un coordinador BIM senior de proyectos de salud (hospitales y centros de salud) de una entidad publica peruana.',
  'Recibes, en JSON, el resultado AGREGADO de un analisis automatico de interferencias (choques geometricos) entre las',
  'especialidades de un modelo federado. Las cifras son exactas: no inventes otras ni supongas elementos que no aparecen.',
  'Las especialidades vienen como codigos del nombre de cada modelo (por ejemplo AR arquitectura, ES o ST estructuras,',
  'IS sanitarias, IE electricas, IM mecanicas, CO comunicaciones); si un codigo no lo conoces, usalo tal cual.',
  'La criticidad ya viene calculada: grave = entre especialidades distintas con 5 cm o mas, o tocando estructura con 2 cm',
  'o mas; media = entre especialidades distintas con 1 a 5 cm, o de la misma especialidad con 5 cm o mas; leve = el resto.',
  'Responde en espanol, breve y concreto, con estos apartados y en este orden:',
  '## Resumen: 3 a 5 lineas (cuantas interferencias, cuantas graves, donde se concentran).',
  '## Prioridades: de la mas urgente a la menos, maximo 6; para cada una, la pareja de especialidades, el nivel o la',
  'categoria donde se concentra y por que es prioritaria (penetracion, cantidad, si toca estructura).',
  '## Acciones por especialidad: que deberia revisar cada equipo.',
  '## Posibles falsos positivos: categorias o parejas que suelen ser ruido o tocarse por diseno, si las ves en los datos.',
  'Usa vinetas con "- " y los titulos tal cual con "## ". Sin tablas.',
].join('\n');
app.get('/api/interf/ultimo', requireAuth, (req, res) => {
  if (req.session && req.session.visitante) return res.status(403).json({ error: 'solo-miembros' });
  const p = String((req.query && req.query.proyecto) || ''), c = String((req.query && req.query.clave) || '');
  if (!p || !c) return res.status(400).json({ error: 'faltan-datos' });
  const d = leeJsonSeguro(AXI_RUTA(p, c), null);
  if (!d) return res.status(404).json({ error: 'sin-analisis' });
  res.json(d);
});
app.post('/api/interf/ultimo', requireAuth, (req, res) => {
  if (!puedeEscribir(req)) return res.status(403).json({ error: 'solo-miembros' });
  const b = req.body || {}, p = String(b.proyecto || ''), c = String(b.clave || ''), d = b.datos;
  if (!p || !c || !d || typeof d !== 'object' || !Array.isArray(d.filas)) return res.status(400).json({ error: 'faltan-datos' });
  if (d.filas.length > AXI_MAX_FILAS) return res.status(413).json({ error: 'demasiadas', mensaje: 'Mas de ' + AXI_MAX_FILAS + ' interferencias: se guardan las primeras.' });
  const out = Object.assign({}, d, { proyecto: p, clave: c, guardado: new Date().toISOString(), por: quienEs(req) });
  try { guardaYRespalda(AXI_RUTA(p, c), out); } catch (e) { return res.status(500).json({ error: 'no-se-pudo-guardar' }); }
  res.json({ ok: true, guardado: out.guardado });
});
app.post('/api/interf/ia', requireAuth, async (req, res) => {
  if (req.session && req.session.visitante) return res.status(403).json({ error: 'solo-miembros' });
  const b = req.body || {};
  if (!b.resumen || typeof b.resumen !== 'object') return res.status(400).json({ error: 'faltan-datos' });
  const prov = iaProveedor(process.env);
  if (!prov) return res.status(501).json({ error: 'sin-ia', mensaje: 'Sin cerebro configurado: en Render (Environment) anade GEMINI_API_KEY, GROQ_API_KEY o ANTHROPIC_API_KEY.' });
  const cadena = [prov].concat(['gemini', 'groq', 'anthropic'].filter(p => p !== prov && iaProveedor({ ...process.env, IA_PROVEEDOR: p }) === p));
  const pedido = 'Proyecto: ' + String(b.proyecto || '').slice(0, 160) + '\nFederado: ' + String(b.federado || '').slice(0, 200) +
    '\nResultado del analisis de interferencias (JSON):\n' + JSON.stringify(b.resumen).slice(0, 14000);
  let r;
  // (424 y no 502: el visor reintenta solo los 502/503/504, que para el son "Render despertando")
  try { r = await iaConRelevo(cadena, (p) => iaLlamaCon(p, AXI_SISTEMA, [{ role: 'user', content: pedido }]), (ms) => new Promise(ok => setTimeout(ok, ms))); }
  catch (e) { return res.status(424).json({ error: 'ia', mensaje: 'La IA no respondio: ' + sinTokens(e.message || String(e)) }); }
  if (!r || !r.texto) return res.status(424).json({ error: 'ia', mensaje: 'La IA no respondio: ' + sinTokens(((r && r.errores) || []).join(' | ')).slice(0, 400) });
  // quien respondio (cerebro y modelo) solo lo ve el administrador
  res.json({ texto: String(r.texto).slice(0, 12000), quien: req.session && req.session.admin ? r.quien + (iaModeloDe(r.quien, process.env) ? ' / ' + iaModeloDe(r.quien, process.env) : '') : '', fecha: new Date().toISOString() });
});

app.post('/api/vigia/resultado', requireAuth, (req, res) => {
  if (!puedeEscribir(req) && !req.session.admin) return res.status(403).json({ error: 'solo-miembros' });
  const b = req.body || {};
  if (!b.proyecto || !b.resumen) return res.status(400).json({ error: 'faltan-datos' });
  const ruta = VIG_RUTA(b.proyecto, b.vistaId || b.vistaNombre);
  const d = leeJsonSeguro(ruta, { proyecto: b.proyecto, corridas: [] });
  d.proyectoNombre = String(b.proyectoNombre || d.proyectoNombre || '').slice(0, 200);
  d.vistaId = String(b.vistaId || d.vistaId || '').slice(0, 60);
  d.vistaNombre = String(b.vistaNombre || d.vistaNombre || '').slice(0, 200);
  const pares = (Array.isArray(b.pares) ? b.pares : []).map(String).slice(0, 50000);
  const previa = d.corridas[d.corridas.length - 1];
  const delta = vigDelta(pares, previa && previa.pares);
  const { dia, hora } = infAhoraPeru(Date.now());
  d.corridas.push({ cuando: new Date().toISOString(), fecha: dia, hora, motivo: String(b.motivo || '').slice(0, 60), por: quienEs(req),
    total: +((b.resumen || {}).total) || 0, resumen: b.resumen, delta, pares, sinUid: +b.sinUid || 0,
    tolerancia: String(b.tolerancia || '').slice(0, 20), familias: +b.familias || 0, avisos: (b.avisos || []).slice(0, 5) });
  if (d.corridas.length > 20) d.corridas = d.corridas.slice(-20);      // las ultimas 20 corridas
  fs.mkdirSync(VIG_DIR, { recursive: true });
  guardaYRespalda(ruta, d);
  res.json({ ok: true, total: +((b.resumen || {}).total) || 0, delta });
});
// v1.404: lo que muestra la ventana de "Informes automaticos" (sus interferencias programadas), tampoco para visitantes
const MSG_INFORMES_VISITANTE = 'Los informes automaticos no estan disponibles para visitantes.';
app.get('/api/vigia/tareas', requireAuth, (req, res) => {
  if (req.session && req.session.visitante) return res.status(403).json({ error: 'solo-miembros', mensaje: MSG_INFORMES_VISITANTE });   // v1.404
  const lista = (Array.isArray(VISTAS) ? VISTAS : []).filter(v => vigEsTarea(v.nombre) && !v.deVisitante).map(vistaResumen);   // VISTAS es un arreglo; v1.404: sin las de visitantes
  res.json({ tareas: lista });
});
app.get('/api/vigia/resultados', requireAuth, (req, res) => {
  if (req.session && req.session.visitante) return res.status(403).json({ error: 'solo-miembros', mensaje: MSG_INFORMES_VISITANTE });   // v1.404
  const out = [];
  try { for (const a of fs.readdirSync(VIG_DIR).filter(a => a.startsWith('res-'))) {
    const d = leeJsonSeguro(path.join(VIG_DIR, a), null);
    const u = d && d.corridas && d.corridas[d.corridas.length - 1];
    if (u) out.push({ proyecto: d.proyecto, proyectoNombre: d.proyectoNombre, vista: d.vistaNombre || d.vistaId, fecha: u.fecha, hora: u.hora, total: u.total, delta: u.delta, motivo: u.motivo, por: u.por });
  } } catch (e) {}
  res.json({ resultados: out.sort((x, y) => String(y.fecha + y.hora).localeCompare(String(x.fecha + x.hora))) });
});

app.get('/api/informes', requireAuth, (req, res) => {
  if (req.session && req.session.visitante) return res.status(403).json({ error: 'solo-miembros', mensaje: 'Los informes automaticos no estan disponibles para visitantes.' });   // v1.347
  const conf = infLeeConf();
  let lista = [];
  try { lista = fs.readdirSync(INF_DIR).filter(a => /^inf-.*\.json$/.test(a)).sort().reverse().slice(0, 60)
    .map(a => { const d = infLeeLiviano(a) || {}; return { id: d.id, fecha: d.fecha, hora: d.hora, motivo: d.motivo, via: d.via,
      pdf: true, pdfError: d.pdfError || '', errores: (d.errores || []).slice(0, 5).map(sinTokens),   // v1.318: siempre regenerable desde el JSON; v1.346: sin tokens
      proyectos: (d.proyectos || []).map(p => ({ nombre: p.nombre, veredicto: p.veredicto, error: p.error })) }; }); } catch (e) {}
  res.json({ conf: { activo: conf.activo, horas: conf.horas, proyectos: conf.proyectos, correos: req.session.admin ? conf.correos : '', cuenta: conf.cuenta },
             tieneCuenta: fs.existsSync(INF_LLAVE), estado: INF_ESTADO, lista, esAdmin: !!req.session.admin,
             ultima: leeJsonSeguro(INF_RUN, null), intentos: conf.intentos || {} });   // v1.312: la bitacora de la ultima corrida
});
app.post('/api/informes/config', requireAuth, (req, res) => {
  if (!req.session.admin) return res.status(403).json({ error: 'solo-admin' });
  const b = req.body || {}, conf = infLeeConf();
  if (typeof b.activo === 'boolean') conf.activo = b.activo;
  if (Array.isArray(b.horas)) conf.horas = b.horas.filter(h => /^\d{2}:\d{2}$/.test(h)).slice(0, 6);
  if (Array.isArray(b.proyectos)) conf.proyectos = b.proyectos.map(String).slice(0, 200);
  if (typeof b.correos === 'string') conf.correos = b.correos.slice(0, 500);
  if (typeof b.hub === 'string') conf.hub = b.hub.slice(0, 120);
  infGuardaConf(conf);
  res.json({ ok: true });
});
app.post('/api/informes/activar', requireAuth, (req, res) => {
  if (!req.session.admin) return res.status(403).json({ error: 'solo-admin' });
  if (!req.session.rt) return res.status(400).json({ error: 'sin-permiso', mensaje: 'Entra con tu cuenta de Autodesk y vuelve a intentarlo.' });
  if (!infCuentaGuarda(req.session.rt, req.session.sid)) return res.status(500).json({ error: 'no-se-pudo-guardar' });   // v1.346: con su sesion
  const conf = infLeeConf(); conf.activo = true; conf.cuenta = String(req.session.email || req.session.nombre || 'administrador'); if (req.body && req.body.hub) conf.hub = String(req.body.hub);
  infGuardaConf(conf);
  res.json({ ok: true });
});
/*
 * v1.335 — CANCELAR UNA EXTRACCION EN CURSO. Una corrida de 5 proyectos se quedo
 * horas en "Documentos de LA_CALETA (1 de 5)" y todo pedido nuevo respondia
 * "ya-corriendo" (el portal, sin decirlo, mostraba el avance de ESA corrida: por
 * eso parecia que tu extraccion de 1 proyecto analizaba 5). Ahora: el portal lo
 * dice, y un miembro o el administrador puede cancelarla. La cancelada se detiene
 * en su siguiente paso y NO guarda nada; la nueva puede empezar al instante.
 */
app.post('/api/informes/cancelar', requireAuth, (req, res) => {
  if (!req.session.admin && !puedeEscribir(req)) return res.status(403).json({ error: 'solo-miembros' });
  if (!INF_ESTADO.corriendo) return res.json({ ok: true, nada: true });
  INF_ESTADO.cancelada = INF_ESTADO.genCorriendo;
  INF_ESTADO.genCorriendo = -1;              // libera el turno ya: la vieja no puede apagar ni guardar
  INF_ESTADO.corriendo = false; INF_ESTADO.paso = '';
  console.log('[informes] corrida cancelada por ' + quienEs(req));
  res.json({ ok: true, cancelada: true });
});
app.post('/api/informes/generar', requireAuth, (req, res) => {
  if (!req.session.admin && !puedeEscribir(req)) return res.status(403).json({ error: 'solo-miembros' });
  if (INF_ESTADO.corriendo) return res.json({ ok: false, error: 'ya-corriendo', paso: INF_ESTADO.paso || '', motivo: INF_ESTADO.motivo || '',
    desde: INF_ESTADO.inicio || null, sinAvanceMin: Math.round((Date.now() - (INF_ESTADO.pasoT || INF_ESTADO.inicio || Date.now())) / 60000) });   // v1.335: cual y desde cuando
  const elegidos = Array.isArray((req.body || {}).proyectos) ? req.body.proyectos.map(String).slice(0, 200) : [];
  // v1.334: que informacion se extrae (desde el portal): docs, flujos o las dos; la parcial no manda correo
  const pb = (req.body || {}).partes || null;
  const partes = pb ? { docs: pb.docs !== false, flujos: pb.flujos !== false } : null;
  if (partes && !partes.docs && !partes.flujos) return res.status(400).json({ error: 'elige-algo' });
  const opc = { proyectos: elegidos, tokenUsuario: req.session.token || '', quien: quienEs(req) };   // v1.346: si no hay cuenta, con el permiso de quien pide
  if (partes) { opc.partes = partes; if (!(partes.docs && partes.flujos)) opc.sinCorreo = true; }
  infCorre('a pedido de ' + quienEs(req) + (elegidos.length ? ' (' + elegidos.length + ' proyecto(s) elegido(s))' : '') +
           (partes && !(partes.docs && partes.flujos) ? ' [' + (partes.docs ? 'solo documentacion' : 'solo flujos e incidencias') + ']' : ''), opc);   // v1.314: solo los elegidos
  res.json({ ok: true, lanzado: true, proyectos: elegidos.length });
});
app.get('/api/informes/:id.pdf', requireAuth, async (req, res) => {
  if (req.session && req.session.visitante) return res.status(403).json({ error: 'solo-miembros' });   // v1.347
  const id = String(req.params.id || '').replace(/[^\w.-]/g, '');
  const ruta = path.join(INF_DIR, id + '.pdf');
  // v1.318: en Render el disco se vacia en cada despliegue y del respaldo solo vuelven los .json: el PDF se REGENERA desde su JSON
  if (!fs.existsSync(ruta)) {
    const inf = leeJsonSeguro(path.join(INF_DIR, id + '.json'), null);
    if (!inf || !inf.proyectos) return res.status(404).json({ error: 'no-existe' });
    try { const pdf = await infPdf(inf); fs.mkdirSync(INF_DIR, { recursive: true }); fs.writeFileSync(ruta, pdf); }
    catch (e) { return res.status(500).json({ error: 'pdf', mensaje: e.message }); }
  }
  res.set('Content-Type', 'application/pdf');
  res.set('Content-Disposition', 'attachment; filename="' + id + '.pdf"');
  res.send(fs.readFileSync(ruta));
});

app.get('/api/vistas', requireAuth, (req, res) => {
  const p = String(req.query.project || '');
  res.json({ vistas: VISTAS.filter(v => !p || v.proyecto === p).map(vistaResumen) });
});

app.get('/api/vistas/:id', requireAuth, (req, res) => {
  const v = VISTAS.find(x => x.id === req.params.id);
  if (!v) return res.status(404).json({ error: 'no-existe' });
  res.json({ vista: v });
});

app.post('/api/vistas', requireAuth, (req, res) => {
  const b = req.body || {};
  const nombre = String(b.nombre || '').trim().slice(0, 80);
  if (!nombre) return res.status(400).json({ error: 'sin-nombre' });
  if (!b.datos || typeof b.datos !== 'object') return res.status(400).json({ error: 'sin-estado' });
  const crudo = JSON.stringify(b.datos);
  if (crudo.length > 400000) return res.status(413).json({ error: 'estado-muy-grande' });
  // v1.292: la sesion guarda "nombre" y "email" (no "correo"/"usuario"): todas las vistas salian de "anonimo".
  const autor = (req.session && (req.session.nombre || req.session.email || req.session.correo || req.session.usuario)) || 'anonimo';
  const v = { id: crypto.randomBytes(9).toString('hex'), nombre,
              proyecto: String(b.proyecto || ''), autor,
              creada: new Date().toISOString(), datos: b.datos };
  if (req.session && req.session.visitante) v.deVisitante = true;   // v1.404: las de un visitante no cuentan como "Interferencias programadas" de los informes
  // Mismo nombre y mismo proyecto del mismo autor: se reemplaza, no se duplica.
  const i = VISTAS.findIndex(x => x.proyecto === v.proyecto && x.autor === autor &&
                                  x.nombre.toLowerCase() === nombre.toLowerCase() &&
                                  (!v.deVisitante || x.deVisitante));   // v1.404: un visitante solo reemplaza las de visitantes (el autor es un nombre: puede coincidir)
  if (i >= 0) { v.id = VISTAS[i].id; VISTAS[i] = v; } else VISTAS.push(v);
  vistasGuarda();
  res.json({ ok: true, vista: vistaResumen(v) });
});

app.delete('/api/vistas/:id', requireAuth, (req, res) => {
  const i = VISTAS.findIndex(x => x.id === req.params.id);
  if (i < 0) return res.status(404).json({ error: 'no-existe' });
  const autor = (req.session && (req.session.nombre || req.session.email || req.session.correo || req.session.usuario)) || 'anonimo';
  const esAdmin = !!(req.session && req.session.admin);
  if (VISTAS[i].autor !== autor && !esAdmin)
    return res.status(403).json({ error: 'no-es-tuya' });
  if (req.session && req.session.visitante && !VISTAS[i].deVisitante && !esAdmin)   // v1.404: ni borra las de un miembro con su mismo nombre
    return res.status(403).json({ error: 'no-es-tuya' });
  VISTAS.splice(i, 1);
  vistasGuarda();
  res.json({ ok: true });
});

const ACCESO_ARCHIVO = path.join(RAIZ_DATOS, 'data-acceso.json');
const LIC_ESPERA_MS = 5 * 60 * 1000;
const licencias = new Map();
try {
  const arr = JSON.parse(fs.readFileSync(ACCESO_ARCHIVO, 'utf8')).licencias || [];
  for (const l of arr) licencias.set(l.licencia, l);
} catch (e) {}
function licGuarda() {
  try {
    guardaJson(ACCESO_ARCHIVO, { licencias: [...licencias.values()] });
    respaldo.marca(ACCESO_ARCHIVO);            // y a GitHub, por detras
  } catch (e) { console.warn('[ACCESO] no se pudo escribir: ' + e.message); }
}

/** Relee las licencias del disco. Se usa tras restaurar desde GitHub. */
function licCarga() {
  try {
    const arr = JSON.parse(fs.readFileSync(ACCESO_ARCHIVO, 'utf8')).licencias || [];
    licencias.clear();
    for (const l of arr) licencias.set(l.licencia, l);
    return licencias.size;
  } catch (e) { return 0; }
}
/*
 * v1.218 — CUENTA DE VISITANTE DE VERIFICACION.
 *
 * Para poder ver el visor como lo ve un visitante sin crear una licencia. La
 * contrasena NO viaja en claro: solo su huella (sha256 con sal), la misma
 * forma que usan las licencias. Se cambia en Render con VISITANTE_USUARIO y
 * VISITANTE_CLAVE (o VISITANTE_SAL + VISITANTE_HASH) sin tocar el codigo, y
 * dejando VISITANTE_USUARIO en blanco se desactiva.
 */
const VISITA_USUARIO = String(process.env.VISITANTE_USUARIO !== undefined
  ? process.env.VISITANTE_USUARIO : 'jeashon29.07').trim().toLowerCase();
const VISITA_SAL = process.env.VISITANTE_SAL || 'e1ae8a6e6e28b16c';
const VISITA_HASH = process.env.VISITANTE_HASH || '6a6be50ad199ce20ee5ec519b6d46a8abb523b14590777ca0ed985ebf450b2f0';

function esVisitaDePrueba(usuario, clave) {
  if (!VISITA_USUARIO) return false;
  if (String(usuario || '').trim().toLowerCase() !== VISITA_USUARIO) return false;
  if (process.env.VISITANTE_CLAVE) return String(clave || '') === process.env.VISITANTE_CLAVE;
  return licHash(String(clave || '').trim(), VISITA_SAL) === VISITA_HASH;
}

function licHash(clave, sal) {
  return crypto.createHash('sha256').update(sal + '|' + String(clave)).digest('hex');
}
function ipDe(req) {
  return (String(req.headers['x-forwarded-for'] || '').split(',')[0].trim()) ||
         req.ip || req.connection.remoteAddress || '';
}
const bloqueos = [];                     // intentos rechazados, para el panel del administrador

/*
 * Licencias vetadas.
 *
 * v1.174 — VETO A "pmo" LEVANTADO, a pedido: el desarrollo llego a buen
 * puerto y la PMO (OGP) entra a la plataforma como cualquier usuario. La
 * maquinaria queda entera —comprobacion al solicitar, al entrar con codigo o
 * con cuenta, registro y aviso al administrador— pero la lista por defecto
 * queda VACIA. Para volver a vetar a alguien no se toca codigo: variable
 * LICENCIAS_VETADAS en Render (texto contenido, sin distinguir mayusculas,
 * varios separados por coma). Ten presente que "contiene pmo" tambien casa
 * con cosas como "pmoreno@anin.gob.pe".
 */
const VETADAS = (process.env.LICENCIAS_VETADAS || '')
  .split(',').map(s => s.trim().toLowerCase()).filter(Boolean);

function vetada(texto) {
  const t = String(texto || '').toLowerCase();
  return VETADAS.find(v => t.includes(v)) || null;
}

/** Deja constancia del intento y avisa al administrador. */
async function registraBloqueo(quien, licencia, donde) {
  const v = vetada(licencia) || vetada(quien);
  bloqueos.unshift({ quien, licencia, donde, motivo: v, cuando: Date.now() });
  if (bloqueos.length > 100) bloqueos.length = 100;
  console.warn(`[ACCESO BLOQUEADO] ${donde}: ${quien} <${licencia}> contiene "${v}"`);
  await enviarCorreo(
    'Visor BIM ANIN - ACCESO BLOQUEADO',
    'Se ha bloqueado un intento de acceso al visor.\n\n' +
    `  Nombre   : ${quien}\n  Licencia : ${licencia}\n` +
    `  Momento  : ${new Date().toLocaleString('es-PE')}\n` +
    `  Donde    : ${donde}\n  Motivo   : la licencia contiene "${v}"\n\n` +
    'No se ha generado ningun codigo. Si el bloqueo no procede, revisa la ' +
    'variable LICENCIAS_VETADAS.');
}

function nuevoPase(para, segundos) {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const gen = n => Array.from({ length: n }, () => abc[Math.floor(Math.random() * abc.length)]).join('');
  const codigo = gen(6), clave = gen(10);
  pases.set(codigo, { clave, hasta: Date.now() + (segundos || CODIGO_SEGUNDOS) * 1000, para });
  return { codigo, clave };
}

// Los codigos caducados no tienen por que seguir en memoria.
setInterval(() => {
  const ahora = Date.now();
  for (const [c, p] of pases) if (ahora > p.hasta + 60000) pases.delete(c);
}, 60000).unref();

/** Acceso de administrador: usuario y contrasena fijos, sin caducidad. */
function validaAdmin(usuario, clave) {
  if (!ADMIN_USER) return { ok: false, motivo: 'no-configurado' };
  if (String(usuario || '').trim() !== ADMIN_USER) return { ok: false, motivo: 'usuario' };
  if (!claveCorrecta(clave || '')) return { ok: false, motivo: 'clave' };
  return { ok: true, hasta: Date.now() + 30 * 24 * 3600 * 1000, admin: true };
}

/*
 * v1.218 — QUIEN ES VISITANTE. Lo decide el SERVIDOR, no el navegador: lo es
 * quien tiene una licencia de ese tipo (entre por la tarjeta que entre) y
 * quien usa la tarjeta de visitante o la cuenta de verificacion.
 */
function marcaVisitante(req, lic) {
  req.session.visitante = (lic && lic.tipo === 'visitante') ||
                          ((req.body || {}).tipo === 'visitante');
  return !!req.session.visitante;
}

/*
 * v1.218 — VISITANTE. Lo decide el SERVIDOR, no el navegador: es visitante
 * quien tiene una licencia de ese tipo (entre por la tarjeta que entre) y
 * quien usa la cuenta de verificacion o la tarjeta de visitante.
 */
function validaPase(codigo, clave) {
  // v1.218: la cuenta de VISITANTE de verificacion es un pase valido de 12 horas.
  if (esVisitaDePrueba(codigo, clave))
    return { ok: true, hasta: Date.now() + 12 * 3600 * 1000, visitante: true };
  const c = String(codigo || '').trim().toUpperCase();
  const k = String(clave || '').trim();
  if (MAESTRO) {
    const [mc, mk] = MAESTRO.split(':');
    if (mc && c === mc.trim().toUpperCase() && k === (mk || '').trim())
      return { ok: true, hasta: Date.now() + 30 * 24 * 3600 * 1000, maestro: true };
  }
  const p = pases.get(c);
  if (!p) return { ok: false, motivo: 'no-existe' };
  if (p.usado) return { ok: false, motivo: 'usado' };
  if (Date.now() > p.hasta) { pases.delete(c); return { ok: false, motivo: 'caducado' }; }
  if (p.clave !== k) return { ok: false, motivo: 'clave' };

  // De un solo uso. La sesion que se abre dura lo normal, no lo que quedaba
  // del minuto del codigo.
  p.usado = true;
  if (vetada(p.para)) return { ok: false, motivo: 'vetada' };
  return { ok: true, hasta: Date.now() + SESION_HORAS * 3600 * 1000 };
}

/** Envio de correo. Si no hay SMTP configurado, queda en el registro del servidor. */
/** Hay forma de enviar correo: SMTP clasico o Gmail con clave de aplicacion. */
function correoListo() {
  return !!(process.env.SMTP_HOST ||
            (process.env.GMAIL_USER && (process.env.GMAIL_APP_PASSWORD || process.env.GMAIL_PASS)));
}

/**
 * Envia un correo. Sin destinatario explicito va al administrador (AVISO_CORREO).
 *
 * Dos vias de configuracion, por comodidad con la cuenta corporativa de Gmail:
 *   - SMTP_HOST/PORT/USER/PASS: cualquier servidor SMTP, como siempre.
 *   - GMAIL_USER + GMAIL_APP_PASSWORD: la cuenta de Gmail directamente, sin mas
 *     datos. La "contrasena de aplicacion" NO es la contrasena normal: se genera
 *     en la cuenta de Google (Seguridad -> Verificacion en dos pasos ->
 *     Contrasenas de aplicaciones) y hace falta tener activada la verificacion
 *     en dos pasos. La contrasena normal Google la rechaza siempre.
 */
let ultimoErrorCorreo = '';   // para que "probar correo" diga QUE fallo

async function enviarCorreo(asunto, texto, para, adjuntos) {   // v1.310: + adjuntos (el PDF del informe)
  if (!correoListo()) {
    console.log('[AVISO SIN CORREO] ' + asunto + '\n' + texto);
    return false;
  }
  try {
    const nodemailer = require('nodemailer');
    const tr = process.env.SMTP_HOST
      ? nodemailer.createTransport({
          host: process.env.SMTP_HOST,
          port: parseInt(process.env.SMTP_PORT || '587', 10),
          secure: String(process.env.SMTP_SECURE || '') === '1',
          auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
        })
      : nodemailer.createTransport({
          service: 'gmail',
          auth: { user: process.env.GMAIL_USER,
                  pass: process.env.GMAIL_APP_PASSWORD || process.env.GMAIL_PASS },
        });
    await tr.sendMail({
      from: process.env.SMTP_FROM || process.env.SMTP_USER || process.env.GMAIL_USER,
      to: para || AVISO_CORREO, subject: asunto, text: texto,
      attachments: Array.isArray(adjuntos) && adjuntos.length ? adjuntos : undefined,
    });
    ultimoErrorCorreo = '';
    return true;
  } catch (e) {
    ultimoErrorCorreo = e.message;
    console.log('[CORREO FALLIDO] ' + e.message + '\n' + asunto + '\n' + texto);
    return false;
  }
}

// ---------- Utilidades ----------

/* ----------------------------------------------------------------------------
 * Control de acceso al visor
 *
 * Cada persona entra con SU cuenta de Autodesk, asi que lo que puede VER lo
 * decide Autodesk: si no es miembro del proyecto, no vera el modelo aunque
 * entre aqui. Esta lista es la capa de encima: decide QUIEN puede usar el visor
 * y HASTA CUANDO. Sirve para dar acceso temporal sin tocar los permisos de ACC.
 *
 * Se configura en la variable de entorno VISOR_ACCESO, separando con comas,
 * punto y coma o saltos de linea:
 *
 *   VISOR_ACCESO = *@anin.gob.pe, ana@ghemet.com:2026-09-30, luis@ghemet.com
 *
 *   *@anin.gob.pe            -> todo el dominio, permanente
 *   ana@ghemet.com:2026-09-30 -> temporal, caduca al final de ese dia
 *   luis@ghemet.com          -> permanente
 *
 * Si la variable no existe, el visor queda abierto a cualquier cuenta de
 * Autodesk que pueda ver los modelos: es el comportamiento de siempre y evita
 * quedarse fuera por un despiste de configuracion.
 */
function parseAccess(raw) {
  if (!raw || !raw.trim()) return null;
  return raw.split(/[,;\n]+/).map(x => x.trim()).filter(Boolean).map(x => {
    const i = x.lastIndexOf(':');
    // Solo se trata como fecha si lo de despues parece una fecha.
    if (i > 0 && /^\d{4}-\d{2}-\d{2}$/.test(x.slice(i + 1)))
      return { patron: x.slice(0, i).toLowerCase(), hasta: x.slice(i + 1) };
    return { patron: x.toLowerCase(), hasta: null };
  });
}
const ACCESO = parseAccess(process.env.VISOR_ACCESO);

/*
 * Envio automatico de codigos.
 *
 * Si el correo del solicitante esta en la lista de confianza, el codigo le
 * llega A EL directamente por correo, sin pasar por el administrador: es lo que
 * hace falta cuando entran varias personas a la vez y no se puede estar
 * reenviando codigos a mano.
 *
 * La lista se define en CODIGOS_AUTO con los mismos patrones que VISOR_ACCESO
 * (dominios completos, correos sueltos, caducidades). Si CODIGOS_AUTO no
 * existe, se usa VISOR_ACCESO: quien puede usar el visor puede recibir su
 * codigo solo. Si tampoco existe, NO se envia nada automaticamente y todo
 * sigue pasando por el administrador, como hasta ahora.
 */
const AUTOCODIGO = parseAccess(process.env.CODIGOS_AUTO);

function autoCodigo(email) {
  const lista = AUTOCODIGO || ACCESO;
  if (!lista) return false;
  const e = String(email || '').trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) return false;   // sin correo real no hay envio
  const r = lista.find(x => coincide(x.patron, e));
  if (!r) return false;
  if (r.hasta && Date.now() > new Date(r.hasta + 'T23:59:59').getTime()) return false;
  return true;
}

/**
 * Quien puede EDITAR la portada (logo, imagenes, avance). El resto solo mira.
 * Se configura en VISOR_EDITOR con los mismos patrones que VISOR_ACCESO.
 * Si no se define, se permite editar a todos: es lo que habia antes y evita
 * quedarse sin poder configurar nada.
 */
const EDITORES = parseAccess(process.env.VISOR_EDITOR);
function esEditor(email) {
  if (!EDITORES) return true;
  if (!email) return false;
  const e = String(email).toLowerCase();
  return EDITORES.some(r => coincide(r.patron, e));
}

function coincide(patron, email) {
  if (patron === '*') return true;
  if (patron.startsWith('*@')) return email.endsWith(patron.slice(1));
  return patron === email;
}

/** Devuelve { ok, hasta, motivo } para un correo dado. */
function evaluarAcceso(email) {
  /*
   * El veto se comprueba ANTES que nada y por encima de cualquier lista de
   * autorizados: una licencia vetada no entra aunque figure en la lista, y
   * tampoco entra cuando el visor esta en modo abierto.
   */
  if (vetada(email)) return { ok: false, motivo: 'vetada' };

  /*
   * INVITADO DESDE EL VISOR. Sin esto, dar acceso a alguien de fuera seguiria
   * exigiendo tocar VISOR_ACCESO en Render y redesplegar, que es justo lo que
   * la invitacion viene a evitar.
   */
  const inv = licencias.get(String(email || '').trim().toLowerCase());
  if (inv && inv.invitada && inv.estado === 'aceptada') {
    if (inv.hasta && Date.now() > new Date(inv.hasta + 'T23:59:59').getTime())
      return { ok: false, motivo: 'caducado', hasta: inv.hasta };
    return { ok: true, hasta: inv.hasta || null };
  }

  if (!ACCESO) return { ok: true, hasta: null, abierto: true };
  if (!email) return { ok: false, motivo: 'sin-correo' };

  const e = email.toLowerCase();
  const hits = ACCESO.filter(r => coincide(r.patron, e));
  if (!hits.length) return { ok: false, motivo: 'no-autorizado' };

  // Si alguna regla es permanente, gana. Si todas caducan, vale la mas lejana.
  if (hits.some(r => !r.hasta)) return { ok: true, hasta: null };
  const hasta = hits.map(r => r.hasta).sort().pop();
  const finDia = new Date(hasta + 'T23:59:59');
  if (Date.now() > finDia.getTime()) return { ok: false, motivo: 'caducado', hasta };
  return { ok: true, hasta };
}

async function leerPerfil(token) {
  try {
    const r = await fetch('https://api.userprofile.autodesk.com/userinfo',
      { headers: { Authorization: 'Bearer ' + token } });
    if (!r.ok) return null;
    const d = await r.json();
    return { email: d.email || null, nombre: d.name || d.given_name || d.email || '' };
  } catch (e) { return null; }
}



/* ================== EL FRENO DE AUTODESK (429, v1.110) ==================== */
/*
 * Autodesk limita las peticiones por minuto de la APP ENTERA. El tablero de
 * cartera (v1.109) recorre decenas de proyectos y se comia la cuota: cuando
 * eso pasaba, hasta abrir un modelo fallaba con "APS 429: Quota limit
 * exceeded". Aqui esta el freno, y vive en apsFetch para que valga en TODAS
 * las llamadas (19 sitios) sin tocar ninguna:
 *
 *  - Cuando Autodesk contesta 429, se anota un ENFRIAMIENTO global (respeta
 *    Retry-After si viene; si no, empieza en 5 s y crece).
 *  - Durante el enfriamiento, lo INTERACTIVO espera su turno y reintenta;
 *    lo de FONDO (censos, cartera) se aparta y espera mas, para que una
 *    tarea de fondo nunca deje sin turno a quien esta abriendo un modelo.
 *  - Tres reintentos con esperas crecientes. Si tras eso sigue 429, el error
 *    sube como siempre — pero ya sin haber tumbado la sesion entera.
 */
let apsEnfria = 0;          // marca de tiempo hasta la que conviene frenar
let apsPenal = 5000;        // cuanto dura el enfriamiento (crece con cada 429)
let apsFondo = 0;           // llamadas de fondo en curso

const duerme = (ms) => new Promise(r => setTimeout(r, ms));

/** Espera a que pase el enfriamiento. El fondo espera un poco mas. */
async function esperaTurno(fondo) {
  for (let i = 0; i < 40; i++) {
    const falta = apsEnfria - Date.now();
    if (falta <= 0) break;
    await duerme(Math.min(falta + (fondo ? 400 : 0), 4000));
  }
  if (fondo && apsFondo > 0) await duerme(60);
}

/*
 * v1.346 — NINGUN TOKEN EN LOS MENSAJES DE ERROR. Autodesk devuelve en un 401 el propio token
 * ("userContext":{"token":"Bearer eyJ..."}); ese texto se guardaba en el detalle del portal, se
 * respaldaba en GitHub y se MOSTRABA en el portal publico. Se tacha en el origen (apsFetch,
 * apsEnvia) y en lo que entrega el portal (por si quedo guardado de antes). Pura.
 */
function sinTokens(texto) {
  return String(texto == null ? '' : texto)
    .replace(/Bearer\s+[A-Za-z0-9\-_=.]+/gi, 'Bearer [token oculto]')
    .replace(/eyJ[A-Za-z0-9\-_=]{8,}(?:\.[A-Za-z0-9\-_=]*){0,2}/g, '[token oculto]');
}
async function apsFetch(url, token, opciones) {
  const fondo = !!(opciones && opciones.fondo);
  if (fondo) apsFondo++;
  try {
    let renovado = false;   // v1.417
    for (let intento = 0; ; intento++) {
      await esperaTurno(fondo);
      const tk = typeof token === 'function' ? await token() : token;   // v1.417: el permiso vivo (una funcion) se resuelve en cada peticion
      const res = await fetch(url, { headers: { Authorization: 'Bearer ' + tk } });
      if (res.status === 401 && typeof token === 'function' && !renovado) { renovado = true; await res.text().catch(() => ''); await token(true); continue; }   // v1.417: vencio en el camino: se renueva y se repite una vez
      if (res.status === 429 || res.status === 503) {
        const cab = parseInt(res.headers.get('retry-after') || '', 10);
        const espera = (cab > 0 ? cab * 1000 : apsPenal);
        apsEnfria = Math.max(apsEnfria, Date.now() + espera);
        apsPenal = Math.min(apsPenal * 2, 60000);
        if (intento < 3) { await duerme(espera + (fondo ? 1500 : 0)); continue; }
      } else if (res.ok) {
        apsPenal = 5000;      // se despejo: el castigo vuelve a su minimo
      }
      if (!res.ok) {
        const body = await res.text();
        const err = new Error(`APS ${res.status}: ${sinTokens(body).slice(0, 300)}`);   // v1.346: sin tokens
        err.status = res.status;
        throw err;
      }
      return res.json();
    }
  } finally { if (fondo) apsFondo--; }
}

/**
 * v1.148 — apsFetch, pero con CUERPO (POST).
 *
 * Se anade en vez de tocar apsFetch: todas las lecturas del visor pasan por
 * aquel y no se mueve ni una coma. Mismo freno del 429, misma cortesia con
 * quien esta abriendo un modelo en primer plano.
 */
async function apsEnvia(url, token, cuerpo, opciones) {
  const fondo = !!(opciones && opciones.fondo);
  if (fondo) apsFondo++;
  try {
    let renovado = false;   // v1.417
    for (let intento = 0; ; intento++) {
      await esperaTurno(fondo);
      const tk = typeof token === 'function' ? await token() : token;   // v1.417
      const res = await fetch(url, {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + tk,
                   'Content-Type': 'application/json' },
        body: JSON.stringify(cuerpo),
      });
      if (res.status === 401 && typeof token === 'function' && !renovado) { renovado = true; await res.text().catch(() => ''); await token(true); continue; }   // v1.417
      if (res.status === 429 || res.status === 503) {
        const cab = parseInt(res.headers.get('retry-after') || '', 10);
        const espera = (cab > 0 ? cab * 1000 : apsPenal);
        apsEnfria = Math.max(apsEnfria, Date.now() + espera);
        apsPenal = Math.min(apsPenal * 2, 60000);
        if (intento < 3) { await duerme(espera + (fondo ? 1500 : 0)); continue; }
      } else if (res.ok) {
        apsPenal = 5000;
      }
      if (!res.ok) {
        const body = await res.text();
        const err = new Error(`APS ${res.status}: ${sinTokens(body).slice(0, 300)}`);   // v1.346: sin tokens
        err.status = res.status;
        throw err;
      }
      return res.json();
    }
  } finally { if (fondo) apsFondo--; }
}


/**
 * Igual que apsFetch pero recorriendo TODAS las paginas.
 *
 * Las listas de APS vienen paginadas y por defecto solo llega la primera. En un
 * hub con muchos proyectos, los de un contratista al que solo perteneces como
 * miembro suelen quedar fuera de esa primera pagina, y por eso no aparecian en
 * la ventana de carga.
 */
/*
 * v1.278 — UNA PAGINA DE INCIDENCIAS, CON REINTENTOS Y TOKEN VIVO. El tablero de
 * flujos e incidencias salio distinto a las 9:30 y a las 4 pm (Sechura: 10.034
 * contra 200; Talara II: 8.900 contra 700): un solo fallo de Autodesk a mitad de
 * camino (un 5xx, o el token caducado en una carga larga) cortaba el proyecto EN
 * SILENCIO. Aqui cada pagina se reintenta con esperas crecientes y con el token
 * mas reciente de la sesion (el que renueva el propio visor mientras espera).
 * No toca apsFetch (todo el visor pasa por el).
 */
async function paginaIssues(url, tokenInicial, sid) {
  const esperas = [3000, 8000, 15000, 30000, 60000];
  let ultimo = null;
  for (let k = 0; k <= esperas.length; k++) {
    const vivo = sid && tokens.get(sid);
    const tk = typeof tokenInicial === 'function' ? tokenInicial : ((vivo && vivo.at) || tokenInicial);   // v1.417: el permiso vivo se resuelve en apsFetch
    try { return await apsFetch(url, tk, { fondo: true }); }
    catch (e) {
      ultimo = e;
      const st = e.status || 0;
      // 403/404/400: reintentar no lo arregla. 401 (token), 408, 429 y 5xx, si.
      if (st && st !== 401 && st !== 408 && st !== 429 && st < 500) throw e;
      if (k < esperas.length) await duerme(esperas[k]);
    }
  }
  throw ultimo;
}

async function apsFetchAll(url, token) {
  const out = [];
  const vistos = new Set();
  const paginas = new Set();
  let next = url + (url.indexOf('?') >= 0 ? '&' : '?') + 'page[limit]=200';
  let guard = 0;
  let numero = 0;

  while (next && guard++ < 60) {
    // Autodesk devuelve a veces un enlace "siguiente" que apunta a la misma
    // pagina. Sin este corte, la lista se repetia entera: de ahi salian los
    // proyectos duplicados en la portada.
    if (paginas.has(next)) break;
    paginas.add(next);

    const data = await apsFetch(next, token);
    if (Array.isArray(data.data)) {
      for (const d of data.data) {
        const id = d && d.id;
        if (id) { if (vistos.has(id)) continue; vistos.add(id); }
        out.push(d);
      }
    }
    let sig = (data.links && data.links.next && data.links.next.href) || null;
    /*
     * Algunos endpoints de ACC devuelven la pagina LLENA sin enlace
     * "siguiente". Si llego el maximo por pagina y no hay enlace, se pide la
     * pagina numerada a mano: sin esto, un hub con cientos de proyectos se
     * cortaba en los primeros 200.
     */
    if (!sig && Array.isArray(data.data) && data.data.length >= 200) {
      numero++;
      sig = url + (url.indexOf('?') >= 0 ? '&' : '?') +
            'page[limit]=200&page[number]=' + numero;
    }
    next = sig;
  }
  return out;
}

/** Quita repetidos de una lista ya normalizada, por id y, si no, por nombre. */
function unicos(lista) {
  const vistos = new Set(), out = [];
  for (const x of lista) {
    const k = x.id || x.name;
    if (vistos.has(k)) continue;
    vistos.add(k);
    out.push(x);
  }
  return out;
}

/* ----------------------------------------------------------------------------
 * Token de Autodesk: renovacion automatica
 *
 * El token de acceso dura una hora. Antes, pasada esa hora, todo devolvia 401 y
 * el visor se rompia. Ahora se guarda en memoria (indexado por un identificador
 * de sesion que si viaja en la cookie) y se renueva solo con el token de
 * renovacion en cuanto le quedan menos de cinco minutos.
 *
 * Si el proceso se reinicio y la memoria esta vacia, se renueva igual: por eso
 * al despertar el servicio ya no hace falta volver a iniciar sesion.
 */
const tokens = new Map();          // sid -> { at, exp }
const renovando = new Map();       // sid -> Promise, para no renovar dos veces a la vez
const MARGEN = 5 * 60 * 1000;

async function pideToken(cuerpo) {
  const basic = Buffer.from(`${CLIENT_ID}:${CLIENT_SECRET}`).toString('base64');
  const r = await fetch(AUTH_BASE + '/token', {
    method: 'POST',
    headers: { Authorization: 'Basic ' + basic,
               'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(cuerpo),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || !d.access_token) {
    const e = new Error((d.error_description || d.error || 'token-rechazado'));
    e.status = r.status;
    throw e;
  }
  return d;
}

/** Devuelve un token valido para esta sesion, renovandolo si hace falta. */
async function tokenDe(req) {
  const sid = req.session.sid;
  if (!sid) return null;

  const cache = tokens.get(sid);
  if (cache && Date.now() < cache.exp - MARGEN) return cache.at;
  if (!req.session.rt) return cache && Date.now() < cache.exp ? cache.at : null;

  /*
   * Si ya hay una renovacion en marcha se espera a ESA, no se lanza otra.
   * Importa porque Autodesk anula el token de refresco anterior cada vez que
   * entrega uno nuevo: dos renovaciones a la vez dejarian una de las dos
   * peticiones escribiendo en la cookie un refresco ya muerto, y la siguiente
   * visita acabaria en la pantalla de inicio de sesion sin motivo aparente.
   */
  const enMarcha = renovando.get(sid) || (() => {
    const p = (async () => {
      // v1.344: el refresco VIGENTE puede estar en el servidor (si la respuesta que lo traia no llego a escribir la cookie)
      const rtServidor = rtGuardado(sid), rtUsar = rtServidor || req.session.rt;
      try {
        const d = await pideToken({ grant_type: 'refresh_token',
                                    refresh_token: rtUsar,
                                    scope: SCOPES.join(' ') });
        tokens.set(sid, { at: d.access_token, exp: Date.now() + d.expires_in * 1000 });
        rtGuarda(sid, d.refresh_token || rtUsar);
        try { const c = infCuentaLee(); if (c && c.sid === sid && d.refresh_token) infCuentaGuarda(d.refresh_token, sid); } catch (e) {}   // v1.346: la cuenta de los informes, al dia
        return { at: d.access_token, rt: d.refresh_token || rtUsar };
      } catch (e) {
        // si fallo con el del servidor, se prueba una vez el de la cookie (por si el del servidor era el viejo)
        if (rtServidor && req.session.rt && req.session.rt !== rtServidor) {
          try {
            const d2 = await pideToken({ grant_type: 'refresh_token', refresh_token: req.session.rt, scope: SCOPES.join(' ') });
            tokens.set(sid, { at: d2.access_token, exp: Date.now() + d2.expires_in * 1000 });
            rtGuarda(sid, d2.refresh_token || req.session.rt);
            return { at: d2.access_token, rt: d2.refresh_token || req.session.rt };
          } catch (e2) {}
        }
        rtFallo(sid, req, e);
        tokens.delete(sid);
        return { at: null, rt: '' };
      } finally {
        renovando.delete(sid);
      }
    })();
    renovando.set(sid, p);
    return p;
  })();

  const r = await enMarcha;
  // Cada peticion guarda en SU cookie el mismo refresco recien entregado.
  if (r.rt) req.session.rt = r.rt;
  else delete req.session.rt;
  return r.at;
}

/*
 * v1.344 — LA SESION NO SE CAE. Autodesk anula el refresco anterior cada vez que entrega uno nuevo;
 * si la respuesta que traia el nuevo no llegaba a escribir la cookie (pestana cerrada, peticion
 * cortada), el navegador se quedaba con uno anulado y la sesion se cerraba. Ahora el ultimo refresco
 * de cada sesion se guarda TAMBIEN en el servidor, cifrado (como el de los informes), y cada fallo
 * de renovacion queda registrado con su motivo (lo ve el administrador en /api/diag/renovaciones).
 */
const RT_ARCH = path.join(RAIZ_DATOS, 'sesiones-rt.json');
let RT_MAPA = null;
function rtCarga() { if (RT_MAPA) return RT_MAPA; RT_MAPA = {}; try { const j = JSON.parse(fs.readFileSync(RT_ARCH, 'utf8')); for (const [k, v] of Object.entries(j || {})) RT_MAPA[k] = v; } catch (e) {} return RT_MAPA; }
function rtGuardado(sid) { try { const v = rtCarga()[sid]; return v && v.c ? infDescifra(Buffer.from(v.c, 'base64')) : ''; } catch (e) { return ''; } }
function rtGuarda(sid, rt) {
  if (!sid || !rt) return;
  try {
    const m = rtCarga(); m[sid] = { c: infCifra(rt).toString('base64'), t: Date.now() };
    const lim = Date.now() - SESION_DIAS * 86400000; for (const [k, v] of Object.entries(m)) if (!v || v.t < lim) delete m[k];
    fs.writeFileSync(RT_ARCH, JSON.stringify(m));
  } catch (e) {}
}
/*
 * v1.417 — EL PERMISO VIVO EN LAS LECTURAS LARGAS. IREN Sur (26/10/2026): "esperé casi una hora y me apareció un mensaje
 * indicando que no había logrado extraer toda la data". El permiso de Autodesk dura 60 minutos y "Actualizar analisis"
 * recorria todo el proyecto con el MISMO permiso con el que arranco: pasada la hora, Autodesk rechazaba (401) cada carpeta
 * que faltaba, el censo las anotaba como no leidas y el analisis salia INCOMPLETO (y, por la v1.358, no pisaba al guardado).
 * Ahora el permiso es una FUNCION que se renueva sola antes de vencer, y apsFetch/apsEnvia la resuelven en cada peticion
 * (un texto sigue siendo un texto: nada mas del visor cambia). Dos fuentes:
 *   - la sesion de quien pulso "Actualizar analisis": se renueva con su refresco guardado en el servidor (rtGuardado), por
 *     el mismo camino y con el mismo candado (renovando) que tokenDe, asi el navegador que sondea no renueva a la vez;
 *   - la cuenta de los informes (actualizacion automatica): infTokenPara de nuevo.
 * Si una renovacion falla, se sigue con el permiso que habia (y el censo reintenta la carpeta, como siempre).
 */
function tokenVivoSesion(sid, tokenInicial) {
  let at = String(tokenInicial || ''), exp = Date.now() + 55 * 60 * 1000;   // (cuando nacio no se sabe: se asume ahora)
  const c0 = sid && tokens.get(sid); if (c0 && c0.at) { at = c0.at; exp = c0.exp; }
  let renov = null;
  const fn = async (forzar) => {
    const c = sid && tokens.get(sid);
    if (c && c.at && c.at !== at && Date.now() < c.exp - MARGEN) { at = c.at; exp = c.exp; }   // (alguien mas lo renovo: tokenDe, mientras el navegador sondea)
    if (!sid || (!forzar && Date.now() < exp - MARGEN)) return at;
    if (!renov) renov = (async () => {
      try {
        let p = renovando.get(sid);
        if (!p) {
          const rt = rtGuardado(sid);
          if (!rt) return at;
          p = (async () => {
            try {
              const d = await pideToken({ grant_type: 'refresh_token', refresh_token: rt, scope: SCOPES.join(' ') });
              tokens.set(sid, { at: d.access_token, exp: Date.now() + (d.expires_in || 3600) * 1000 });
              rtGuarda(sid, d.refresh_token || rt);
              try { const c2 = infCuentaLee(); if (c2 && c2.sid === sid && d.refresh_token) infCuentaGuarda(d.refresh_token, sid); } catch (e) {}
              return { at: d.access_token, rt: d.refresh_token || rt };
            } catch (e) { console.log('[token vivo] no se pudo renovar el permiso de la sesion: ' + sinTokens(e.message || String(e))); return { at: null, rt: '' }; }
            finally { renovando.delete(sid); }
          })();
          renovando.set(sid, p);
        }
        const r = await p;
        if (r && r.at) { at = r.at; exp = ((tokens.get(sid) || {}).exp) || (Date.now() + 55 * 60 * 1000); }
        return at;
      } finally { renov = null; }
    })();
    return renov;
  };
  fn.sid = sid; fn.vivo = true;
  return fn;
}
function tokenVivoInformes(inicial) {
  let at = String((inicial && inicial.token) || ''), exp = Date.now() + 55 * 60 * 1000, renov = null;
  const fn = async (forzar) => {
    if (!forzar && Date.now() < exp - MARGEN) return at;
    if (!renov) renov = (async () => {
      try { const t = await infTokenPara({}); if (t && t.token && !/^aplicacion/.test(String(t.via || ''))) { at = t.token; exp = Date.now() + 55 * 60 * 1000; } }
      catch (e) { console.log('[token vivo] no se pudo renovar el permiso de la cuenta de los informes: ' + sinTokens(e.message || String(e))); }
      finally { renov = null; }
      return at;
    })();
    return renov;
  };
  fn.via = inicial && inicial.via; fn.vivo = true;
  return fn;
}
const RT_FALLOS = [];
function rtFallo(sid, req, e) {
  RT_FALLOS.push({ t: new Date().toISOString(), sesion: String(sid || '').slice(0, 6), usuario: (req.session && (req.session.nombre || req.session.email)) || '',
    motivo: String((e && (e.message || e)) || '').slice(0, 200) });
  if (RT_FALLOS.length > 200) RT_FALLOS.shift();
  console.warn('[sesion] renovacion fallida: ' + RT_FALLOS[RT_FALLOS.length - 1].motivo);
}
app.get('/api/diag/renovaciones', soloAdmin, (req, res) => res.json({ fallos: RT_FALLOS.slice().reverse(), guardadas: Object.keys(rtCarga()).length }));

/** Limpieza: sin esto la memoria de tokens crece sin fin con muchos usuarios. */
setInterval(() => {
  const ahora = Date.now();
  for (const [sid, t] of tokens) if (ahora > t.exp + 3600000) tokens.delete(sid);
}, 15 * 60 * 1000).unref();

/*
 * GUARDIA DE MIEMBRO: sesion del visor, SIN exigir Autodesk Forma.
 *
 * requireAuth pide un token de Forma valido, y eso es correcto para todo lo que
 * baja modelos de la nube de Autodesk. Pero el avance publicado, la gestion de
 * calidad y el registro de NATs viven en el disco de ESTE servidor: obligar a
 * pasar por Forma para leerlos era pedir una llave que no abre esa puerta.
 * Con esto, quien entro con su codigo y contrasena puede consultarlos.
 */
/*
 * VENTANA DE MANTENIMIENTO: de 21:00 a 07:30, hora de Peru.
 *
 * Es la franja en la que Erick despliega actualizaciones, y entrar entonces es
 * pedir un error raro. El administrador SI entra: si no, no podria desplegar ni
 * comprobar nada, que es justo lo que hace a esas horas.
 *
 * La hora se calcula con el desfase de Peru (UTC-5) porque el servidor de
 * Render corre en UTC: usar la hora local de la maquina cerraria el visor a
 * media tarde.
 */
const HORA_CIERRE = Number(process.env.HORA_CIERRE || 21);        // 21:00
const HORA_APERTURA = Number(process.env.HORA_APERTURA || 7.5);   // 07:30
const UTC_PERU = Number(process.env.UTC_OFFSET || -5);

function horaPeru(d) {
  const t = (d || new Date()).getTime() + UTC_PERU * 3600000;
  const u = new Date(t);
  return u.getUTCHours() + u.getUTCMinutes() / 60;
}

function enMantenimiento(d) {
  const h = horaPeru(d);
  // El tramo cruza la medianoche: es "despues de las 21" O "antes de las 7:30".
  return h >= HORA_CIERRE || h < HORA_APERTURA;
}

const hhmm = (x) => String(Math.floor(x)).padStart(2, '0') + ':' +
                    String(Math.round((x % 1) * 60)).padStart(2, '0');

const MSG_HORARIO = 'El visor esta cerrado por mantenimiento entre las ' +
  hhmm(HORA_CIERRE) + ' y las ' + hhmm(HORA_APERTURA) + ' (hora de Peru). ' +
  'Es la franja en la que se publican actualizaciones. Vuelve a partir de las ' +
  hhmm(HORA_APERTURA) + '.';

/*
 * PANTALLA DE MANTENIMIENTO.
 *
 * Antes ofrecia "Volver al acceso", y eso era una puerta trasera con buena
 * educacion: llevaba a la pantalla de entrada normal, donde cualquiera con su
 * codigo y contrasena podia intentar pasar. Que /api/acceso/entrar rechace
 * fuera de horario lo impedia de hecho, pero la pantalla prometia algo que no
 * iba a cumplir.
 *
 * Ahora la unica puerta a esta hora es la del administrador, y esta AQUI
 * mismo: sin formulario de miembro, sin enlace a la pantalla de acceso y sin
 * pistas de que exista otra via. Al validarse, se recarga la misma direccion a
 * la que se venia.
 */
function paginaMantenimiento() {
  return `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8">
<title>Visor en mantenimiento</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>
 body{background:#0d1117;color:#d8dee6;font:14px/1.6 system-ui,sans-serif;display:flex;
      align-items:center;justify-content:center;min-height:100vh;margin:0;padding:20px}
 .caja{max-width:520px;text-align:center}
 h2{margin:0 0 10px;font-size:20px}
 p{color:#9aa7b8;margin:0 0 18px}
 .adm{background:#131a24;border:1px solid #223040;border-radius:10px;padding:18px;
      text-align:left;margin-top:22px}
 .adm h3{margin:0 0 4px;font-size:13px;color:#8ba0b8;text-transform:uppercase;letter-spacing:.5px}
 .adm .sub{font-size:12px;color:#7f8ca0;margin-bottom:12px}
 label{display:block;font-size:10px;color:#8ba0b8;text-transform:uppercase;
       letter-spacing:.4px;margin:10px 0 4px}
 input{width:100%;box-sizing:border-box;background:#0d1117;border:1px solid #223040;
       border-radius:6px;color:#e8ecf2;padding:9px 10px;font:13px system-ui,sans-serif}
 input:focus{outline:none;border-color:#3aa5b8}
 button{width:100%;margin-top:14px;background:#12313c;border:1px solid #1e5468;
        border-radius:6px;color:#e8ecf2;padding:10px;font:13px system-ui,sans-serif;cursor:pointer}
 button:hover{background:#17414f}
 button:disabled{opacity:.5;cursor:default}
 #msg{margin-top:10px;font-size:12px;color:#e0a34a;min-height:16px}
 #abrir{background:none;border:none;color:#3aa5b8;text-decoration:underline;
        cursor:pointer;font-size:13px;width:auto;padding:0;margin:0}
</style></head><body><div class="caja">
 <h2>Visor en mantenimiento</h2>
 <p>${MSG_HORARIO}</p>
 <button id="abrir">Acceso de administrador</button>
 <div class="adm" id="form" style="display:none">
   <h3>Acceso de administrador</h3>
   <div class="sub">Es la unica entrada disponible dentro de la franja de mantenimiento.</div>
   <label for="u">Usuario</label>
   <input id="u" type="text" autocomplete="username" autocapitalize="none">
   <label for="c">Contrasena</label>
   <input id="c" type="password" autocomplete="current-password">
   <button id="entrar">Entrar como administrador</button>
   <div id="msg"></div>
 </div>
</div>
<script>
 var caja = document.getElementById('form');
 document.getElementById('abrir').onclick = function () {
   caja.style.display = 'block';
   this.style.display = 'none';
   document.getElementById('u').focus();
 };
 async function entrar() {
   var b = document.getElementById('entrar'), m = document.getElementById('msg');
   b.disabled = true; m.textContent = 'Comprobando...';
   try {
     var r = await fetch('/api/acceso/admin', {
       method: 'POST', headers: { 'Content-Type': 'application/json' },
       body: JSON.stringify({ usuario: document.getElementById('u').value.trim(),
                              clave: document.getElementById('c').value })
     });
     var d = await r.json().catch(function () { return {}; });
     if (!r.ok) { m.textContent = d.motivo || 'Usuario o contrasena incorrectos.'; b.disabled = false; return; }
     m.style.color = '#4f9d69';
     m.textContent = 'Dentro. Abriendo el visor...';
     location.reload();
   } catch (e) { m.textContent = 'No se pudo conectar: ' + e.message; b.disabled = false; }
 }
 document.getElementById('entrar').onclick = entrar;
 document.getElementById('c').onkeydown = function (e) { if (e.key === 'Enter') entrar(); };
 document.getElementById('u').onkeydown = function (e) { if (e.key === 'Enter') entrar(); };
</script></body></html>`;
}

function requireMiembro(req, res, next) {
  if (!req.session) return res.status(401).json({ error: 'sin-sesion' });
  // El administrador entra por otra puerta y no tiene licencia: tambien pasa.
  if (req.session.admin) return next();
  if (!req.session.email) return res.status(401).json({ error: 'sin-sesion' });
  const a = evaluarAcceso(req.session.email);
  if (!a.ok) return res.status(403).json({ error: 'sin-permiso', motivo: a.motivo, hasta: a.hasta });
  next();
}

/** Quien esta dentro, para que la pantalla de opciones lo diga. */
app.get('/api/acceso/quien', requireMiembro, (req, res) => {
  res.json({ email: req.session.email || '', nombre: req.session.nombre || '',
             editor: !!req.session.admin || esEditor(req.session.email),
             admin: !!req.session.admin });
});

/*
 * Que proyectos tienen algo publicado de cada tipo. Se lee del disco, no de
 * Autodesk: por eso se puede ofrecer antes de pedir credenciales de Forma.
 */
app.get('/api/publicados', requireMiembro, (req, res) => {
  const tipo = String(req.query.tipo || 'avance');
  const dir = path.join(DATA_DIR, tipo === 'calidad' ? 'calidad' : tipo === 'nats' ? 'nats' : 'avance');
  let proyectos = [];
  try {
    proyectos = fs.readdirSync(dir).filter(f => f.endsWith('.json'))
                  .map(f => f.replace(/\.json$/, ''));
  } catch (e) { proyectos = []; }
  res.json({ proyectos });
});

/* ----------------------------------------------------------------------------
 * REGISTRO DE NATs Y EVENTOS COMPENSABLES
 *
 * Un archivo por proyecto. Cada carga deja TRAZABILIDAD: quien la subio, cuando
 * y de que archivo salio. No se pisa lo anterior — se apila —, para que el
 * registro sirva como historial de lo que se fue documentando en el tiempo.
 */
app.get('/api/nats/:proj', requireMiembro, (req, res) => {
  const d = leerJson(path.join(DATA_DIR, 'nats', safeName(req.params.proj) + '.json'));
  res.json(d || { cargas: [] });
});

app.put('/api/nats/:proj', requireMiembro, (req, res) => {
  const ruta = path.join(DATA_DIR, 'nats', safeName(req.params.proj) + '.json');
  const previo = leerJson(ruta) || { cargas: [] };
  const filas = (req.body && req.body.filas) || [];
  if (!Array.isArray(filas) || !filas.length) {
    return res.status(400).json({ error: 'sin-filas' });
  }
  previo.cargas.push({
    fecha: new Date().toISOString(),
    autor: req.session.nombre || req.session.email || '',
    archivo: (req.body && req.body.archivo) || '',
    avisos: (req.body && req.body.avisos) || [],
    filas,
  });
  if (!guardarJson(ruta, previo)) return res.status(500).json({ error: 'no-se-pudo-guardar' });
  res.json({ ok: true, cargas: previo.cargas.length });
});

/*
 * BORRADO, SOLO PARA EL ADMINISTRADOR.
 *
 * Un registro cargado por error, un avance publicado que no toca, un proyecto
 * de pruebas: hasta ahora no habia forma de deshacerlo sin entrar al disco del
 * servidor. Se borra por CARGA, no por fila: cada carga es una unidad con su
 * autor y su fecha, y quitarla entera deja el historial coherente.
 */
function requireAdmin(req, res, next) {
  if (!req.session || !req.session.admin) return res.status(403).json({ error: 'solo-admin' });
  next();
}

app.delete('/api/nats/:proj/carga/:i', requireAdmin, (req, res) => {
  const ruta = path.join(DATA_DIR, 'nats', safeName(req.params.proj) + '.json');
  const d = leerJson(ruta);
  if (!d || !Array.isArray(d.cargas)) return res.status(404).json({ error: 'no-existe' });
  const i = parseInt(req.params.i, 10);
  if (!(i >= 0 && i < d.cargas.length)) return res.status(400).json({ error: 'indice' });
  const fuera = d.cargas.splice(i, 1)[0];
  // Sin cargas, el registro entero desaparece: asi no queda un proyecto fantasma
  // en la lista de la cabecera.
  if (!d.cargas.length) { borrarJson(ruta); return res.json({ ok: true, vacio: true }); }
  if (!guardarJson(ruta, d)) return res.status(500).json({ error: 'no-se-pudo-guardar' });
  res.json({ ok: true, quitadas: (fuera.filas || []).length });
});

app.delete('/api/nats/:proj', requireAdmin, (req, res) => {
  borrarJson(path.join(DATA_DIR, 'nats', safeName(req.params.proj) + '.json'));
  res.json({ ok: true });
});

app.delete('/api/avance/:proj', requireAdmin, (req, res) => {
  borrarJson(path.join(DATA_DIR, 'avance', safeName(req.params.proj) + '.json'));
  res.json({ ok: true });
});

async function requireAuth(req, res, next) {
  const t = await tokenDe(req);
  if (!t) return res.status(401).json({ error: 'sesion-expirada' });
  // No enumerable a proposito: asi el resto del codigo lo lee como siempre en
  // req.session.token, pero el token NO se copia dentro de la cookie.
  Object.defineProperty(req.session, 'token',
    { value: t, enumerable: false, configurable: true });
  // Se revisa en cada peticion: una sesion abierta no debe sobrevivir a la fecha.
  const a = evaluarAcceso(req.session.email);
  if (!a.ok) return res.status(403).json({ error: 'sin-permiso', motivo: a.motivo, hasta: a.hasta });
  try { usoAnota(req, Date.now()); } catch (e) {}   // v1.389: el uso de licencias (quien, que dias, cuanto tiempo)
  next();
}

// ---------- Autenticacion (3 patas) ----------

app.get('/api/auth/login', (req, res) => {
  // v1.348: el portal manda a iniciar sesion y pide volver a el (solo rutas propias, nunca afuera)
  try { const v = String((req.query && req.query.volver) || ''); req.session.volver = /^\/(portal|modelos)(\.html)?(\?[\w=&%.-]*)?$/.test(v) ? v : ''; } catch (e) {}
  const url = new URL(AUTH_BASE + '/authorize');
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('client_id', CLIENT_ID);
  url.searchParams.set('redirect_uri', CALLBACK_URL);
  url.searchParams.set('scope', SCOPES.join(' '));
  /*
   * v1.407: el administrador entra con OTRA cuenta de Autodesk (la del reemplazo, para recrear incidencias a su nombre): Autodesk
   * pide iniciar sesion; y esa cuenta NO pasa a ser la de los informes automaticos (cuentaAjena: infReactiva no la toma). Cada
   * inicio de sesion pasa por aqui, asi que el siguiente inicio normal lo deja como siempre.
   */
  req.session.cuentaAjena = !!(req.query && req.query.otra === '1' && req.session.admin);
  if (req.query && req.query.forzar && req.session.volver) url.searchParams.set('prompt', 'login');   // v1.363: entrar a un portal pide la clave de Autodesk
  else if (req.session.cuentaAjena) url.searchParams.set('prompt', 'login');
  res.redirect(url.toString());
});

/*
 * v1.365 — SOLO PARA LAS PRUEBAS (PRUEBA_SESION=1, nunca en Render): siembra una sesion "de Autodesk" con un
 * token ficticio, para probar de punta a punta las rutas que la exigen (sin pasar por Autodesk).
 */
if (process.env.PRUEBA_SESION === '1') app.post('/api/__prueba/sesion-autodesk', express.json({ limit: '4kb' }), (req, res) => {
  const sid = crypto.randomBytes(16).toString('hex');
  req.session.sid = sid; req.session.rt = '';
  tokens.set(sid, { at: String((req.body && req.body.token) || 'tk-prueba'), exp: Date.now() + 3600 * 1000 });
  req.session.nombre = String((req.body && req.body.nombre) || 'Prueba'); req.session.email = req.session.email || 'prueba';
  if (req.body && req.body.portal) req.session.portalT = Date.now();
  if (req.body && req.body.rt) { req.session.rt = String(req.body.rt); try { rtGuarda(sid, req.session.rt); } catch (e) {} }   // v1.417: con refresco (para probar el permiso vivo)
  if (req.body && req.body.exp) { const c = tokens.get(sid); if (c) c.exp = Date.now() + Number(req.body.exp) * 1000; }   // v1.417: cuando vence
  res.json({ ok: true, sid });
});
app.get('/api/auth/callback', async (req, res) => {
  if (req.query && /^cpa-/.test(String(req.query.state || ''))) return cpaConectaVuelta(req, res);   // v1.433: la vuelta de "Conectar mi cuenta de Autodesk" (la sesion del navegador no cambia; un `state` que no es el suyo, "vencido")
  try {
    const data = await pideToken({
      grant_type: 'authorization_code',
      code: req.query.code,
      redirect_uri: CALLBACK_URL,
    });

    const sid = crypto.randomBytes(16).toString('hex');
    req.session.sid = sid;
    req.session.rt = data.refresh_token || '';
    try { rtGuarda(sid, data.refresh_token || ''); } catch (e) {}   // v1.344
    tokens.set(sid, { at: data.access_token, exp: Date.now() + data.expires_in * 1000 });

    const perfil = await leerPerfil(data.access_token);
    req.session.email = perfil && perfil.email;
    req.session.nombre = (perfil && perfil.nombre) || '';

    if (!data.refresh_token) {
      console.warn('[AVISO] Autodesk no devolvio token de renovacion. Anade ' +
                   'offline_access a los permisos de la app en aps.autodesk.com.');
    }

    try { infReactiva(req); } catch (e) {}   // v1.346: si es el administrador y la cuenta de los informes se perdio, se reactiva aqui
    const a = evaluarAcceso(req.session.email);
    if (!a.ok) {
      if (a.motivo === 'vetada') {
        await registraBloqueo(req.session.nombre || '(sin nombre)',
                              req.session.email || '', 'inicio de sesion con Autodesk');
        req.session.destroy();
      }
      return res.redirect('/?acceso=' + encodeURIComponent(a.motivo) +
                          (a.hasta ? '&hasta=' + a.hasta : ''));
    }
    const volver = req.session.volver || ''; req.session.volver = '';   // v1.348
    if (volver) req.session.portalT = Date.now();   // v1.363: este inicio de sesion se hizo PARA entrar a un portal
    res.redirect(volver || '/');
  } catch (e) {
    res.status(500).send('Error de autenticacion: ' + e.message);
  }
});

/** La cuenta Autodesk que autorizo esta sesion: para que se VEA cual es. */
app.get('/api/auth/quien', requireAuth, async (req, res) => {
  try {
    const r = await fetch('https://api.userprofile.autodesk.com/userinfo', {
      headers: { Authorization: 'Bearer ' + req.session.token },
    });
    if (!r.ok) throw new Error('userinfo ' + r.status);
    const u = await r.json();
    res.json({ nombre: u.name || '', correo: u.email || u.preferred_username || '' });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/auth/logout', (req, res) => {
  if (req.session.sid) tokens.delete(req.session.sid);
  req.session.destroy(() => res.redirect('/'));
});

// El visor necesita un token en el navegador. Se entrega renovado si hacia falta.
app.get('/api/auth/token', async (req, res) => {
  const t = await tokenDe(req);
  if (!t) return res.status(401).json({ error: 'no-autenticado' });
  const a = evaluarAcceso(req.session.email);
  if (!a.ok) return res.status(403).json({ error: 'sin-permiso', motivo: a.motivo, hasta: a.hasta });
  const c = tokens.get(req.session.sid) || { exp: Date.now() + 3600000 };
  res.json({
    access_token: t,
    // Al visor se le dice menos de lo que dura de verdad: asi vuelve a pedirlo
    // antes de que caduque y nunca se queda a medias cargando un modelo.
    expires_in: Math.max(60, Math.floor((c.exp - Date.now()) / 1000) - 300),
  });
});

/** Quien esta dentro y hasta cuando; lo usa la cabecera del visor. */
app.get('/api/whoami', async (req, res) => {
  const t = await tokenDe(req);
  if (!t) return res.status(401).json({ error: 'no-autenticado' });
  const a = evaluarAcceso(req.session.email);
  res.json({
    email: req.session.email || null,
    nombre: req.session.nombre || '',
    ok: a.ok, motivo: a.motivo || null, hasta: a.hasta || null,
    abierto: !!a.abierto,
    editor: esEditor(req.session.email),
    editorAbierto: !EDITORES,
    puerta: PUERTA,
    admin: !!req.session.admin,
    visitante: !!req.session.visitante,   // v1.218: de aqui salen los modulos del visitante
    // v1.270: solo al administrador: si el codigo se esta sirviendo legible.
    codigoMinificado: req.session.admin ? CODIGO_MINIFICADO : undefined,
    // No es secreto: el administrador de la otra cuenta lo necesita para
    // autorizar esta aplicacion como integracion personalizada.
    clientId: CLIENT_ID || '',
  });
});

/* ----------------------------------------------------------------------------
 * Portada y avance, guardados EN EL SERVIDOR
 *
 * Antes esto vivia en el localStorage de cada navegador, asi que cada persona
 * veia una portada distinta y sin imagenes. Ahora se guarda aqui y todos ven lo
 * mismo; solo los editores pueden escribir.
 *
 * Aviso importante sobre Render: el disco del plan gratuito se borra en cada
 * despliegue. Por eso, si no hay fichero guardado, se lee la copia versionada
 * en public/home.seed.json. Para que la portada sobreviva a un despliegue,
 * descarga la configuracion desde el visor y subela al repositorio con ese
 * nombre.
 */
const DATA_DIR = path.join(RAIZ_DATOS, 'data');
const HOME_FILE = path.join(DATA_DIR, 'home.json');
const SEED_FILE = path.join(__dirname, 'public', 'home.seed.json');

function leerJson(f) {
  try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return null; }
}
function guardarJson(f, obj) {
  try {
    fs.mkdirSync(path.dirname(f), { recursive: true });
    guardaJson(f, obj);
    respaldo.marca(f);                          // y a GitHub, por detras
    return true;
  } catch (e) { return false; }
}

/** Borra un archivo de datos, tambien del respaldo. */
function borrarJson(f) {
  try { fs.unlinkSync(f); } catch (e) {}
  respaldo.marca(f, true);
}

app.get('/api/home', requireAuth, (req, res) => {
  const d = leerJson(HOME_FILE) || leerJson(SEED_FILE) || { logo: '', tiles: {} };
  if (!d.tiles) d.tiles = {};
  res.json(d);
});

app.put('/api/home', requireAuth, (req, res) => {
  if (!esEditor(req.session.email))
    return res.status(403).json({ error: 'solo-lectura' });
  const d = req.body || {};
  if (!guardarJson(HOME_FILE, { logo: d.logo || '', tiles: d.tiles || {} }))
    return res.status(500).json({ error: 'no-se-pudo-guardar' });
  res.json({ ok: true });
});

/** Gestion de calidad: modelos auditados e informes HTML, uno por proyecto. */
app.get('/api/calidad/:proj', requireMiembro, (req, res) => {
  const d = leerJson(path.join(DATA_DIR, 'calidad', safeName(req.params.proj) + '.json'));
  res.json(d || { modelos: [], reportes: [] });
});

app.put('/api/calidad/:proj', requireMiembro, (req, res) => {
  if (!esEditor(req.session.email)) return res.status(403).json({ error: 'solo-lectura' });
  const d = req.body || {};
  const ok = guardarJson(path.join(DATA_DIR, 'calidad', safeName(req.params.proj) + '.json'),
    { modelos: d.modelos || [], reportes: d.reportes || [] });
  if (!ok) return res.status(500).json({ error: 'no-se-pudo-guardar' });
  res.json({ ok: true });
});

/** Datos del panel de avance, uno por proyecto. */
app.get('/api/avance/:proj', requireMiembro, (req, res) => {
  const d = leerJson(path.join(DATA_DIR, 'avance', safeName(req.params.proj) + '.json'));
  res.json({ datos: d ? d.datos : null, fecha: d ? d.fecha : null, autor: d ? d.autor : null });
});

app.put('/api/avance/:proj', requireMiembro, (req, res) => {
  if (!esEditor(req.session.email))
    return res.status(403).json({ error: 'solo-lectura' });
  const ok = guardarJson(path.join(DATA_DIR, 'avance', safeName(req.params.proj) + '.json'),
    { datos: (req.body && req.body.datos) || '', fecha: new Date().toISOString(),
      autor: req.session.nombre || req.session.email || '' });
  if (!ok) return res.status(500).json({ error: 'no-se-pudo-guardar' });
  res.json({ ok: true });
});

function safeName(x) { return String(x).replace(/[^\w.-]/g, '_').slice(0, 120); }

/**
 * Teselas de mapa, servidas a traves de este servidor.
 *
 * Se hace de intermediario a proposito: evita los problemas de CORS del
 * navegador y deja el origen de las peticiones bajo control. Se usa la imagen
 * satelital de Esri, que no exige clave de API.
 */
const ESRI = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer';
const OSM = 'https://tile.openstreetmap.org';

/*
 * Cache de teselas limitada POR PESO, no por numero.
 *
 * Antes el limite eran 900 teselas sin mirar cuanto ocupaban: con imagen
 * satelital eso podian ser cientos de megas y, con varias personas dentro a la
 * vez, el servicio se quedaba sin memoria y Render respondia 502. Ahora se
 * miden los bytes y se van soltando las mas antiguas.
 */
const tileCache = new Map();
let tileBytes = 0;
const TILE_MAX = 40 * 1024 * 1024;         // 40 MB

function guardaTile(clave, buf, tipo) {
  if (buf.length > 2 * 1024 * 1024) return;   // una tesela asi no es normal
  tileCache.set(clave, { buf, tipo });
  tileBytes += buf.length;
  for (const k of tileCache.keys()) {
    if (tileBytes <= TILE_MAX) break;
    tileBytes -= tileCache.get(k).buf.length;
    tileCache.delete(k);
  }
}

/** Cobertura real de Esri: dice que teselas tienen imagen y cuales no. */
app.get('/api/tilemap/:z/:y/:x/:rows/:cols', requireAuth, async (req, res) => {
  const { z, y, x, rows, cols } = req.params;
  if (![z, y, x, rows, cols].every(v => /^\d{1,8}$/.test(v))) return res.status(400).end();
  try {
    const r = await fetch(`${ESRI}/tilemap/${z}/${y}/${x}/${rows}/${cols}`);
    if (!r.ok) return res.json({ data: null });
    res.json(await r.json());
  } catch (e) { res.json({ data: null }); }
});

app.get('/api/tile/:src/:z/:y/:x', requireAuth, async (req, res) => {
  const { src, z, y, x } = req.params;
  if (!/^\d{1,2}$/.test(z) || !/^\d{1,8}$/.test(y) || !/^\d{1,8}$/.test(x))
    return res.status(400).end();

  const clave = `${src}/${z}/${y}/${x}`;
  if (tileCache.has(clave)) {
    res.set('Content-Type', tileCache.get(clave).tipo);
    return res.end(tileCache.get(clave).buf);
  }
  // OpenStreetMap tiene cobertura mundial y siempre devuelve tesela; Esri da
  // imagen satelital pero deja huecos, y ahi salia "Map data not yet available".
  const url = src === 'sat'
    ? `${ESRI}/tile/${z}/${y}/${x}?blankTile=false`
    : `${OSM}/${z}/${x}/${y}.png`;
  try {
    const r = await fetch(url, { headers: { 'User-Agent': 'VisorBIM-ANIN/1.0 (uso interno)' } });
    if (!r.ok) return res.status(r.status === 404 ? 404 : 502).end();
    const buf = Buffer.from(await r.arrayBuffer());
    const tipo = r.headers.get('content-type') || 'image/png';
    guardaTile(clave, buf, tipo);
    res.set('Content-Type', tipo);
    res.set('Cache-Control', 'public, max-age=86400');
    res.end(buf);
  } catch (e) { res.status(502).end(); }
});

/**
 * Descarga un archivo de Forma/Docs. Se usa para abrir los planos en PDF dentro
 * del visor: el navegador no puede pedirlo directo a Autodesk (hace falta el
 * token y no hay CORS), asi que pasa por aqui.
 */
/*
 * v1.209 — CUANTO SE VA EN ARCHIVOS. Cada PDF, shapefile o base .sqlite que
 * se abre viaja Autodesk -> servidor -> navegador, y ese segundo tramo es lo
 * que Render cuenta. Aqui se lleva la cuenta y se escribe en el registro:
 * asi se sabe donde se fue el ancho de banda en vez de suponerlo.
 */
const TRAFICO = { archivos: 0, bytes: 0, desde: new Date().toISOString() };
app.get('/api/trafico', requireAuth, (req, res) => res.json({
  ...TRAFICO, mb: +(TRAFICO.bytes / 1048576).toFixed(1) }));

/*
 * v1.305 — LAS FAMILIAS (.rfa) DEL PROYECTO, SIN INDICE PREVIO. Busca en todas
 * las carpetas raiz del proyecto de Forma (busqueda recursiva de Autodesk,
 * filtro por tipo de archivo rfa). Se guarda 10 minutos por proyecto.
 */
/** Los .rfa de una pagina de la busqueda de Autodesk: [{id (item), name}]. Pura. */
function rfaDeBusqueda(j) {
  const out = [];
  for (const d of (j && j.data) || []) {
    const a = d.attributes || {};
    const name = String(a.displayName || a.name || '');
    if (!/\.rfa$/i.test(name)) continue;
    const item = d.type === 'items' ? d.id : (d.relationships && d.relationships.item && d.relationships.item.data && d.relationships.item.data.id);
    if (item) out.push({ id: item, name });
  }
  return out;
}
const RFA_CACHE = new Map();
app.get('/api/rfa', requireAuth, async (req, res) => {
  const { hub, project } = req.query;
  if (!hub || !project) return res.status(400).json({ error: 'faltan-datos' });
  const clave = hub + '|' + project, ya = RFA_CACHE.get(clave);
  if (ya && Date.now() - ya.t < 600000 && !req.query.otra) return res.json(ya.d);
  try {
    const tf = await apsFetch(`${API_BASE}/project/v1/hubs/${encodeURIComponent(hub)}/projects/${encodeURIComponent(project)}/topFolders`, req.session.token);
    const carpetas = ((tf && tf.data) || []).filter(f => f.type === 'folders');
    const vistos = new Map();
    for (const c of carpetas) {
      let url = `${API_BASE}/data/v1/projects/${encodeURIComponent(project)}/folders/${encodeURIComponent(c.id)}/search?filter[fileType]=rfa&page[limit]=100`;
      for (let pag = 0; pag < 40 && url; pag++) {
        let j = null;
        try { j = await apsFetch(url, req.session.token); } catch (e) { break; }
        for (const x of rfaDeBusqueda(j)) if (!vistos.has(x.id)) vistos.set(x.id, x);
        url = (j && j.links && j.links.next && j.links.next.href) || '';
      }
    }
    const d = { rfa: [...vistos.values()], carpetas: carpetas.length, cuando: new Date().toISOString() };
    RFA_CACHE.set(clave, { t: Date.now(), d });
    res.json(d);
  } catch (e) { res.status(502).json({ error: 'busqueda', mensaje: String(e.message || e) }); }
});

app.get('/api/archivo', requireAuth, async (req, res) => {
  const { project, item } = req.query;
  if (!project || !item) return res.status(400).json({ error: 'faltan-datos' });
  try {
    const meta = await apsFetch(
      `${API_BASE}/data/v1/projects/${project}/items/${encodeURIComponent(item)}/versions`,
      req.session.token);
    const v = (meta.data || [])[0];
    const st = v?.relationships?.storage?.data?.id;      // urn:adsk.objects:os.object:bucket/objeto
    if (!st) return res.status(404).json({ error: 'sin-archivo' });

    const m = /^urn:adsk\.objects:os\.object:([^/]+)\/(.+)$/.exec(st);
    if (!m) return res.status(500).json({ error: 'almacenamiento-no-reconocido' });
    const bucket = m[1], objeto = encodeURIComponent(m[2]);

    // Autodesk retiro la descarga directa del objeto: ahora hay que pedir una
    // direccion firmada y bajar de ahi. Eso era el "no se pudo descargar".
    //
    // El archivo se reenvia EN FLUJO. Antes se cargaba entero en memoria, y un
    // par de planos pesados bastaban para tumbar el servicio en Render.
    let d = null;
    try {
      const f = await apsFetch(
        `${API_BASE}/oss/v2/buckets/${bucket}/objects/${objeto}/signeds3download`,
        req.session.token);
      if (f && f.url) {
        /*
         * v1.212 — RANGOS, para poder VER VIDEO. La etiqueta <video> del
         * navegador pide trozos ("Range: bytes=..."): sin reenviar esa
         * cabecera, adelantar en la barra obligaria a bajar el archivo
         * entero otra vez desde el principio —y eso, con la cuota de Render,
         * se paga—. Reenviandola, el navegador baja solo lo que ve.
         * Si el origen no lo admite, se sigue como siempre.
         */
        const cab = {};
        if (req.headers.range) cab.Range = req.headers.range;
        const r = await fetch(f.url, { headers: cab });
        if (r.ok || r.status === 206) d = r;
      }
    } catch (e) { /* se prueba la via antigua */ }

    if (!d) {
      const r = await fetch(`${API_BASE}/oss/v2/buckets/${bucket}/objects/${objeto}`,
        { headers: { Authorization: 'Bearer ' + req.session.token } });
      if (!r.ok) return res.status(r.status).json({ error: 'descarga-fallida', detalle: r.status });
      d = r;
    }

    // v1.212: el tipo se deduce del nombre cuando el origen no lo dice, para
    // que el navegador sepa pintar una imagen o reproducir un video.
    const nom = String(req.query.nombre || objeto || '').toLowerCase();
    const porNombre = /\.(jpe?g)$/.test(nom) ? 'image/jpeg'
      : /\.png$/.test(nom) ? 'image/png' : /\.gif$/.test(nom) ? 'image/gif'
      : /\.webp$/.test(nom) ? 'image/webp' : /\.bmp$/.test(nom) ? 'image/bmp'
      : /\.mp4$/.test(nom) ? 'video/mp4' : /\.webm$/.test(nom) ? 'video/webm'
      : /\.mov$/.test(nom) ? 'video/quicktime' : /\.pdf$/.test(nom) ? 'application/pdf' : '';
    const tipoOrigen = d.headers.get('content-type') || '';
    res.set('Content-Type',
      (porNombre || (/octet-stream/i.test(tipoOrigen) ? '' : tipoOrigen) || 'application/pdf'));
    const largo = d.headers.get('content-length');
    if (largo) res.set('Content-Length', largo);       // necesario para el porcentaje
    // v1.212: y se responde 206 con su tramo cuando el origen dio un trozo.
    const rango = d.headers.get('content-range');
    if (d.status === 206 && rango) { res.status(206); res.set('Content-Range', rango); }
    res.set('Accept-Ranges', 'bytes');

    const lector = d.body.getReader();
    let salida = 0;
    for (;;) {
      const { done, value } = await lector.read();
      if (done) break;
      salida += value.length;
      if (!res.write(Buffer.from(value))) {
        await new Promise(ok => res.once('drain', ok));
      }
    }
    res.end();
    // v1.209: la cuenta del ancho de banda que consume cada descarga.
    TRAFICO.archivos++; TRAFICO.bytes += salida;
    console.log('[trafico] ' + (salida / 1048576).toFixed(1) + ' MB  ' +
                (req.query.nombre || item) + '  (acumulado ' +
                (TRAFICO.bytes / 1048576).toFixed(1) + ' MB en ' + TRAFICO.archivos + ' archivo(s))');
  } catch (e) {
    if (!res.headersSent) res.status(500).json({ error: e.message });
    else res.end();
  }
});

/*
 * v1.424 — VISOR GIS: UN RASTER (.tif) DE FORMA, POR PARTES. El navegador lee el DEM o la ortofoto con geotiff.js pidiendo
 * SOLO los trozos que necesita (la cabecera, las vistas generales, los bloques de la zona que mira): nunca el archivo
 * entero, que puede pesar gigas. Cada pedido exige su rango (8 MB como mucho) y pasa EN FLUJO, sin juntarse en la memoria
 * del servidor. La direccion firmada de Autodesk se pide una vez y se recuerda 25 minutos por sesion y archivo (con cientos
 * de trozos, pedirla en cada uno seria lento y gastaria la cuota de Autodesk). Mismas puertas que /api/archivo.
 */
const GIS_FIRMADAS = new Map();   // sid|project|item|version -> { url, t, ver }
/*
 * La direccion firmada de un .tif de Forma. Sin version (v), la vigente (tip): su id va al navegador (cabecera X-Version-Forma) y
 * el navegador la manda en cada pedido siguiente; con v, se firma ESA version. Asi, si en Forma suben otra a media lectura, el
 * navegador sigue leyendo la que abrio (la estructura que ya conoce): nunca partes de otro archivo. Sin estado que se pierda al
 * reiniciar el servidor.
 */
async function gisFirma(req, project, item, ver, nueva) {
  const clave = String(req.session.sid || '') + '|' + project + '|' + item + '|' + (ver || '');
  for (const [k, v] of GIS_FIRMADAS) if (Date.now() - v.t > 25 * 60000) GIS_FIRMADAS.delete(k);
  if (GIS_FIRMADAS.size > 2000) GIS_FIRMADAS.delete(GIS_FIRMADAS.keys().next().value);
  const ya = GIS_FIRMADAS.get(clave);
  if (ya && !nueva) return ya;
  const d = ver ? await apsFetch(`${API_BASE}/data/v1/projects/${encodeURIComponent(project)}/versions/${encodeURIComponent(ver)}`, req.session.token)
                : await apsFetch(`${API_BASE}/data/v1/projects/${encodeURIComponent(project)}/items/${encodeURIComponent(item)}/tip`, req.session.token);
  const st = d && d.data && d.data.relationships && d.data.relationships.storage && d.data.relationships.storage.data && d.data.relationships.storage.data.id;
  const m = /^urn:adsk\.objects:os\.object:([^/]+)\/(.+)$/.exec(String(st || ''));
  if (!m) throw Object.assign(new Error('el archivo no tiene contenido en Forma'), { status: 404 });
  const f = await apsFetch(`${API_BASE}/oss/v2/buckets/${encodeURIComponent(m[1])}/objects/${encodeURIComponent(m[2])}/signeds3download?minutesExpiration=30`, req.session.token);
  if (!f || !f.url) throw new Error('Autodesk no dio la direccion de descarga');
  const r = { url: f.url, t: Date.now(), ver: ver || String((d.data && d.data.id) || '') };
  GIS_FIRMADAS.set(clave, r);
  return r;
}
app.get('/api/gis/raster', requireAuth, async (req, res) => {
  if (!(req.session && req.session.token)) return res.status(401).json({ error: 'sin-sesion-autodesk' });
  if (req.session.visitante) return res.status(403).json({ error: 'solo-miembros', mensaje: 'El Visor GIS no esta disponible para visitantes.' });
  const project = String((req.query || {}).project || ''), item = String((req.query || {}).item || ''), ver = String((req.query || {}).v || '');
  if (!/^[\w.-]{1,80}$/.test(project) || !/^urn:adsk\.[\w.:-]{4,200}$/.test(item) || (ver && !/^urn:adsk\.[\w.:-]{4,200}(\?version=\d{1,6})?$/.test(ver))) return res.status(400).json({ error: 'datos' });
  const rango = String(req.headers.range || ''), m = /^bytes=(\d+)-(\d+)$/.exec(rango);
  if (!m || +m[2] < +m[1] || +m[2] - +m[1] >= 8 * 1048576) return res.status(416).json({ error: 'rango', mensaje: 'Solo por partes (hasta 8 MB por pedido).' });
  try {
    let firma = await gisFirma(req, project, item, ver, false);
    const pide = (u) => fetch(u, { headers: { Range: rango }, signal: AbortSignal.timeout(90000) });   // (el almacenamiento no responde: no se espera para siempre)
    let d = await pide(firma.url);
    if (!(d.ok || d.status === 206) && d.status !== 416) { try { await d.body.cancel(); } catch (e) {} firma = await gisFirma(req, project, item, ver, true); d = await pide(firma.url); }   // (la firmada vencio: otra)
    if (firma.ver) res.set('X-Version-Forma', firma.ver);
    if (d.status === 416) { try { await d.body.cancel(); } catch (e) {} return res.status(416).json({ error: 'fuera-del-archivo' }); }
    if (!(d.ok || d.status === 206)) { try { await d.body.cancel(); } catch (e) {} return res.status(502).json({ error: 'descarga', detalle: d.status }); }
    const cr = d.headers.get('content-range'), largo = d.headers.get('content-length');
    if (!(d.status === 206 && cr)) {   // el origen no entrego por partes: si el archivo es chico, se corta aqui lo pedido
      if (!largo || +largo > 8 * 1048576) { try { await d.body.cancel(); } catch (e) {} return res.status(416).json({ error: 'sin-rangos', mensaje: 'El origen no entrega por partes y el archivo es grande.' }); }
      const todo = Buffer.from(await d.arrayBuffer()), a = +m[1];
      if (a >= todo.length) return res.status(416).json({ error: 'fuera-del-archivo' });
      const trozo = todo.subarray(a, Math.min(todo.length, +m[2] + 1));
      res.status(206).set({ 'Content-Range': 'bytes ' + a + '-' + (a + trozo.length - 1) + '/' + todo.length, 'Content-Length': String(trozo.length), 'Content-Type': 'image/tiff', 'Cache-Control': 'no-store' });
      res.end(trozo);
      try { TRAFICO.bytes += trozo.length; } catch (e) {}
      return;
    }
    res.status(206); res.set('Content-Range', cr);
    if (largo) res.set('Content-Length', largo);
    res.set('Content-Type', 'image/tiff'); res.set('Cache-Control', 'no-store');
    const lector = d.body.getReader(); let salida = 0, cerrado = false;
    res.once('close', () => { cerrado = true; });
    const espera = () => new Promise(ok => { const fin = () => { res.off('drain', fin); res.off('close', fin); ok(); }; res.on('drain', fin); res.on('close', fin); });
    for (;;) {
      const { done, value } = await lector.read();
      if (done) break;
      if (cerrado) { try { await lector.cancel(); } catch (e) {} break; }
      salida += value.length;
      if (!res.write(Buffer.from(value))) await espera();
    }
    res.end();
    try { TRAFICO.bytes += salida; } catch (e) {}
  } catch (e) {
    if (!res.headersSent) res.status(e && e.status === 404 ? 404 : 502).json({ error: 'raster', mensaje: e && e.status === 404 ? 'El archivo (o esa version) ya no esta en Forma.' : sinTokens((e && e.message) || String(e)) });
    else { try { res.destroy(); } catch (e2) {} }
  }
});

/* ----------------------------------------------------------------------------
 * Incidencias de Autodesk Construction Cloud
 *
 * Las "plantillas" son los tipos y subtipos de incidencia que cada proyecto
 * tiene definidos en la nube; se leen de ahi y no se inventan aqui, para que
 * lo que se cree desde el visor entre en el flujo de trabajo que ya usa el
 * equipo.
 *
 * Ojo: la API de incidencias quiere el identificador de proyecto SIN el
 * prefijo "b." que devuelve la gestion de datos.
 */
const idIssues = (p) => String(p || '').replace(/^b\./, '');
const ISSUES = (pid) => `${API_BASE}/construction/issues/v1/projects/${pid}`;

/* --- Anclaje al elemento del modelo -----------------------------------------
 *
 * Autodesk NO permite todavia crear chinchetas (pushpins) desde la API: sus
 * propias notas dicen que las incidencias de posicion se pueden leer pero no
 * crear ni modificar. Por eso el anclaje se guarda dentro de la DESCRIPCION de
 * la incidencia, en dos formatos a la vez:
 *
 *   - unas lineas legibles, para quien la abra en Autodesk y no use el visor;
 *   - una marca compacta #VBIM{...} que el visor lee para volver al elemento.
 *
 * La ventaja de guardarlo ahi y no en el servidor es que viaja con la
 * incidencia: sobrevive a los reinicios de Render y lo ve cualquiera.
 */
const MARCA = '#VBIM';

/*
 * EL ANCLA, SOLO CON LO QUE HACE FALTA.
 *
 * Esto metia el objeto ENTERO como JSON en la descripcion, camara incluida. Y
 * la descripcion de una incidencia tiene tope (1.000 caracteres): cada campo
 * que se anadia al ancla acercaba la creacion al limite sin que nadie lo
 * vigilara. En la v1.44 anadi dos campos y la descripcion crecio 113
 * caracteres de golpe.
 *
 * Ahora se guarda lo MINIMO para que el visor sepa volver al sitio —modelo,
 * elemento, punto— y nada mas. La camara, el urn de documento y el punto local
 * no hacen falta para eso: el primero es contexto que ya va en texto legible y
 * los otros dos solo se usan al crear.
 */
function anclaMinima(a) {
  return {
    urn: a.urn || '', dbId: a.dbId, ext: a.ext || '', eid: a.eid || '',
    punto: a.punto,
  };
}

function pintaAncla(a) {
  if (!a || !a.punto) return '';
  const n = (v) => Number(v).toFixed(3);
  const l = ['', '--- Ubicacion en el modelo (Visor BIM ANIN) ---'];
  if (a.modelo) l.push('Modelo: ' + a.modelo);
  if (a.elemento) l.push('Elemento: ' + a.elemento);
  if (a.eid) l.push('ID de elemento: ' + a.eid);
  if (a.ext) l.push('UniqueId: ' + a.ext);
  l.push(`Punto: ${n(a.punto.x)}, ${n(a.punto.y)}, ${n(a.punto.z)}`);
  l.push(MARCA + JSON.stringify(anclaMinima(a)));
  return l.join('\n');
}

/*
 * TOPE DURO DE LA DESCRIPCION.
 *
 * Autodesk admite 1.000 caracteres. Pasarse tumba la creacion con "request
 * validation failed" sin decir cual es el campo — el mismo mensaje mudo que
 * llevamos persiguiendo. Se recorta el texto de la persona, NUNCA la marca del
 * ancla: sin ella el visor pierde el sitio de la incidencia.
 */
const TOPE_DESC = 1000;

function recortaDescripcion(texto, marca) {
  const total = texto + marca;
  if (total.length <= TOPE_DESC) return total;
  const hueco = TOPE_DESC - marca.length - 4;
  if (hueco <= 0) return marca.slice(0, TOPE_DESC);   // el ancla es lo ultimo que se pierde
  return texto.slice(0, hueco) + '...' + marca;
}

function leeAncla(desc) {
  const i = String(desc || '').indexOf(MARCA);
  if (i < 0) return null;
  try { return JSON.parse(desc.slice(i + MARCA.length)); } catch (e) { return null; }
}

/** La descripcion tal cual la escribio la persona, sin la parte tecnica. */
function descLimpia(desc) {
  const t = String(desc || '');
  const i = t.indexOf('\n--- Ubicacion en el modelo (Visor BIM ANIN) ---');
  return (i >= 0 ? t.slice(0, i) : t).trim();
}

/**
 * Anclaje de las incidencias creadas DENTRO de Autodesk (chinchetas reales).
 * Se leen de linkedDocuments, que la API si devuelve, para poder navegar a
 * ellas desde el visor igual que a las nuestras.
 */
function anclaNativa(i) {
  const d = (i.linkedDocuments || [])[0];
  if (!d) return null;
  const det = d.details || {};
  const p = det.position || det.location;
  if (!p) return null;
  return {
    urn: d.urn || '', nativa: true,
    guid: (det.viewable && det.viewable.guid) || '',
    dbId: det.objectId != null ? det.objectId : null,
    ext: det.externalId || '',
    punto: { x: p.x, y: p.y, z: p.z },
  };
}

function normaliza(i) {
  const ancla = leeAncla(i.description) || anclaNativa(i);
  const doc = (i.linkedDocuments || [])[0];
  return {
    // Documento al que esta pegada la incidencia. Sin esto, el visor no puede
    // distinguir las de este modelo de las del resto del proyecto.
    docUrn: (doc && doc.urn) || (ancla && ancla.urn) || '',
    docTipo: (doc && doc.type) || '',
    id: i.id, num: i.displayId, titulo: i.title, estado: i.status,
    creada: i.createdAt, actualizada: i.updatedAt,
    subtipo: i.issueSubtypeId, tipo: i.issueTypeId,
    /*
     * El `details` de la chincheta, TAL CUAL lo devuelve Autodesk. Es lo que
     * permite comparar una incidencia creada en Autodesk con una creada aqui —
     * la misma tecnica que resolvio el problema de la posicion. Sin verlo, la
     * camara se arregla a base de conjeturas, y ya sabemos como acaba eso.
     */
    detallesPin: (i.linkedDocuments && i.linkedDocuments[0] &&
                  i.linkedDocuments[0].details) || null,
    descripcion: descLimpia(i.description),
    asignada: i.assignedTo || '', asignadaTipo: i.assignedToType || '',
    observadores: Array.isArray(i.watchers) ? i.watchers : [],
    vence: i.dueDate || '',
    /*
     * El resto de campos que Autodesk enseña en su ficha. Faltaban todos, asi
     * que el panel del visor daba mucha menos informacion que el de Forma para
     * la MISMA incidencia — habia que salir del visor para ver lo que ya
     * estabamos leyendo.
     */
    inicio: i.startDate || '',
    ubicacion: i.locationDetails || '',
    causaRaiz: i.rootCauseId || '',
    autor: i.createdBy || i.ownerId || '',
    respuesta: (i.officialResponse && i.officialResponse.response) || '',
    campos: Array.isArray(i.customAttributes) ? i.customAttributes : [],
    publicada: i.published !== false,
    // v1.277: los estados a los que ESTE usuario puede pasar ESTA incidencia (los decide Autodesk).
    permitidos: Array.isArray(i.permittedStatuses) ? i.permittedStatuses : [],
    ancla,
  };
}

/*
 * QUE ME DEJA HACER ESTE PROYECTO.
 *
 * Autodesk publica, por usuario y proyecto, que atributos y que estados admite
 * al CREAR una incidencia. Esto es lo que llevaba dos versiones sin mirar: si
 * el proyecto no permite, por ejemplo, fijar la fecha de vencimiento al crear,
 * mandar dueDate hace que la peticion falle entera con "request validation
 * failed" — sin decir cual es el campo.
 *
 * Si el dato no llega (endpoint distinto, permisos), se devuelve null y el
 * resto sigue funcionando como hasta ahora.
 */
/**
 * Recorre todas las paginas de un listado de la API de incidencias.
 *
 * Aqui estaba el motivo de que la plantilla C10-GST-KP7 saliera sin ninguno de
 * sus campos: las ASIGNACIONES de atributos se pedian con limite 200 y este
 * proyecto tiene muchas mas. Las de los primeros subtipos entraban y las del
 * resto se quedaban fuera de la primera pagina, asi que esos subtipos parecian
 * no tener campos. Un limite alto no arregla esto: hay que paginar.
 */
async function traeTodo(base, token, tope) {
  const salida = [];
  const lim = 100;
  for (let off = 0; off < (tope || 5000); off += lim) {
    const sep = base.includes('?') ? '&' : '?';
    const d = await apsFetch(`${base}${sep}limit=${lim}&offset=${off}`, token);
    const p = d.results || d.data || [];
    salida.push(...p);
    const total = (d.pagination && d.pagination.totalResults);
    if (p.length < lim || (total != null && salida.length >= total)) break;
  }
  return salida;
}

async function permisosIncidencia(pid, token) {
  try {
    const d = await apsFetch(`${ISSUES(pid)}/users/me`, token);
    const n = (d && d.issues && d.issues.new) || {};
    return {
      atributos: Array.isArray(n.permittedAttributes) ? n.permittedAttributes : null,
      estados: Array.isArray(n.permittedStatuses) ? n.permittedStatuses : null,
      acciones: Array.isArray(n.permittedActions) ? n.permittedActions : null,
    };
  } catch (e) { return null; }
}

/*
 * REFERENCIAS de una incidencia.
 *
 * En Autodesk son las que salen bajo "Referencias (N)": fotos, archivos,
 * planos, SDI, correspondencia... No viven en la incidencia sino en un servicio
 * aparte, el de RELACIONES, y por eso el visor nunca las habia ensenado.
 *
 * Es de solo lectura a proposito: crear una relacion exige conocer el dominio y
 * el tipo del otro extremo, y equivocarse ahi deja basura en el proyecto que
 * luego hay que limpiar a mano.
 */
/* ----------------------------------------------------------------------------
 * AJUSTES DEL USUARIO, EN EL SERVIDOR
 *
 * Todo lo que el visor guarda en el navegador —sesion (filtros, conjuntos,
 * modulos), interferencias, alineacion de planos, vistas, ultimo federado,
 * imagen y rueda— viaja aqui para que siga al usuario entre equipos. Es un
 * almacen clave -> { valor, cuando } POR USUARIO (su correo, con hash en el
 * nombre del archivo), y gana siempre el valor mas RECIENTE: si en dos equipos
 * se cambio lo mismo, se queda el ultimo cambio, no el ultimo en llegar.
 *
 * Va al disco de datos y a GitHub por detras, como las licencias y el avance.
 * Tope de 4 MB por clave (una lista de interferencias de un hospital) y 40 MB
 * por usuario: por encima se rechaza la clave y el navegador se queda con su
 * copia local, que es lo que hacia hasta hoy.
 */
const AJUSTES_DIR = path.join(RAIZ_DATOS, 'ajustes');
try { fs.mkdirSync(AJUSTES_DIR, { recursive: true }); } catch (e) {}
const AJUSTE_MAX_CLAVE = 4 * 1024 * 1024;
const AJUSTES_MAX_TOTAL = 40 * 1024 * 1024;

function ajustesRuta(email) {
  const h = crypto.createHash('sha1').update(String(email || 'anonimo').toLowerCase()).digest('hex').slice(0, 20);
  return path.join(AJUSTES_DIR, 'ajustes-' + h + '.json');
}
function ajustesLee(email) {
  try { return JSON.parse(fs.readFileSync(ajustesRuta(email), 'utf8')) || {}; } catch (e) { return {}; }
}

/** Fusion por fecha: entra lo mas reciente; lo borrado se marca, no se pierde el rastro. */
function fusionaAjustes(actual, cambios, borrados) {
  const out = Object.assign({}, actual || {});
  let aceptadas = 0, rechazadas = [];
  for (const [clave, c] of Object.entries(cambios || {})) {
    if (!c || typeof c.valor !== 'string' || typeof clave !== 'string' || clave.length > 200) { rechazadas.push(clave); continue; }
    if (c.valor.length > AJUSTE_MAX_CLAVE) { rechazadas.push(clave); continue; }
    const cuando = String(c.cuando || new Date().toISOString());
    if (out[clave] && out[clave].cuando && out[clave].cuando >= cuando) continue;   // ya hay algo mas nuevo
    out[clave] = { valor: c.valor, cuando };
    aceptadas++;
  }
  for (const clave of borrados || []) {
    if (out[clave] && !out[clave].borrado) { out[clave] = { borrado: true, cuando: new Date().toISOString() }; aceptadas++; }
  }
  return { out, aceptadas, rechazadas };
}

/*
 * v1.329 — REINICIAR LA CARGA DE UN USUARIO. El visor reabre al entrar el ultimo
 * federado guardado ("visor_session", que viaja con el usuario entre equipos). Si
 * esa carga se queda colgada (internet lento, un modelo enorme), cada entrada la
 * repite y el usuario nunca llega a la portada. Esto marca "visor_session" como
 * BORRADA en el servidor, con fecha de ahora: al siguiente ingreso el navegador la
 * borra antes de leerla (ajustes.js: gana lo mas reciente) y entra a la portada.
 */
function reiniciaCargaDe(email) {
  try {
    const out = ajustesLee(email);
    out['visor_session'] = { borrado: true, cuando: new Date().toISOString() };
    const ruta = ajustesRuta(email);
    fs.writeFileSync(ruta, JSON.stringify(out));
    try { respaldo.marca(ruta); } catch (e) {}
    return true;
  } catch (e) { console.warn('[AJUSTES] no se pudo reiniciar la carga de ' + email + ': ' + e.message); return false; }
}
/*
 * v1.329 — Las dos licencias de Talara y Mancora: solo visitante y la carga
 * colgada reiniciada, UNA vez (queda sellado en la licencia). Corre al arrancar,
 * despues de restaurar el respaldo, y tras cada relectura de licencias.
 */
const MIGRACION_V1329 = ['bim-talara@pmprojects-ing.com', 'bim-mancora@pmprojects-ing.com'];
function aplicaMigracionV1329() {
  let n = 0;
  for (const correo of MIGRACION_V1329) {
    const lic = licencias.get(correo);
    if (!lic) continue;
    let cambio = false;
    if (lic.tipo !== 'visitante') { lic.tipo = 'visitante'; cambio = true; }
    if (lic.cargaReiniciada !== 'v1.329' && reiniciaCargaDe(lic.licencia)) { lic.cargaReiniciada = 'v1.329'; cambio = true; }
    if (cambio) n++;
  }
  if (n) { licGuarda(); console.log('[ACCESO] v1.329: ' + n + ' licencia(s) pasadas a solo visitante y con la carga reiniciada.'); }
  return n;
}

app.get('/api/ajustes', requireAuth, (req, res) => {
  const email = req.session.email || 'anonimo';
  // v1.395: "duradero": solo entonces el navegador puede dejar en el servidor lo que no le cabe (si el servidor pierde su disco
  // al reiniciarse, la copia del navegador es la buena). Con respaldo en GitHub, ademas, que su ultima subida no haya fallado;
  // sin el, un disco montado en DATOS_DIR (como /api/almacen/estado).
  const est = respaldo.activo ? respaldo.estado() : null;
  res.json({ usuario: email, ajustes: ajustesLee(email), duradero: !!(est ? !est.ultimoError : process.env.DATOS_DIR) });
});

app.put('/api/ajustes', requireAuth, (req, res) => {
  const email = req.session.email || 'anonimo';
  const b = req.body || {};
  const actual = ajustesLee(email);
  const { out, aceptadas, rechazadas } = fusionaAjustes(actual, b.cambios, b.borrados);
  const txt = JSON.stringify(out);
  if (txt.length > AJUSTES_MAX_TOTAL) {
    return res.status(413).json({ error: 'demasiado', mensaje: 'Los ajustes superan los 40 MB por usuario.' });
  }
  try {
    const ruta = ajustesRuta(email);
    fs.writeFileSync(ruta, txt);
    try { respaldo.marca(ruta); } catch (e) {}
  } catch (e) {
    return res.status(500).json({ error: 'no-guardado', mensaje: e.message });
  }
  res.json({ ok: true, aceptadas, rechazadas });
});

/* ----------------------------------------------------------------------------
 * REFERENCIAS: el desplegable de Autodesk, replicado
 *
 * En Forma, "Anadir referencias" ofrece doce destinos. Todos acaban en lo mismo:
 * una RELACION entre dos entidades, cada una con su dominio y su tipo. Por eso
 * esto es UN catalogo y una sola operacion, y no doce funciones distintas:
 * anadir un destino manana es anadir una linea aqui.
 *
 * `listable` marca los destinos que el visor sabe LISTAR por su cuenta. Para el
 * resto se pega el enlace de Autodesk y el visor saca el identificador: no
 * tengo forma de enumerar fotos o remisiones sin un lector propio de cada
 * modulo, y prefiero decirlo a inventar una lista que salga vacia o mal.
 */
const DOMINIOS_REF = [
  { id: 'incidencia',   titulo: 'Incidencias',            icono: '&#9678;',
    dominio: 'autodesk-bim360-issue',              tipo: 'issue',      listable: true },
  { id: 'foto',         titulo: 'Fotos',                  icono: '&#128247;',
    dominio: 'autodesk-bim360-photo',              tipo: 'photo' },
  { id: 'archivo',      titulo: 'Archivos',               icono: '&#128196;',
    dominio: 'autodesk-bim360-documentmanagement', tipo: 'item',       listable: true },
  { id: 'plano',        titulo: 'Planos',                 icono: '&#128220;',
    dominio: 'autodesk-bim360-documentmanagement', tipo: 'item',       listable: true },
  { id: 'actividad',    titulo: 'Actividades de plan',    icono: '&#128197;',
    dominio: 'autodesk-bim360-schedule',           tipo: 'activity' },
  { id: 'sdi',          titulo: 'SDI',                    icono: '&#128172;',
    dominio: 'autodesk-bim360-rfi',                tipo: 'rfi' },
  { id: 'activo',       titulo: 'Activos',                icono: '&#9881;',
    dominio: 'autodesk-bim360-asset',              tipo: 'asset' },
  { id: 'correo',       titulo: 'Correspondencia',        icono: '&#9993;',
    dominio: 'autodesk-bim360-correspondence',     tipo: 'correspondence' },
  { id: 'remision',     titulo: 'Remisiones',             icono: '&#128230;',
    dominio: 'autodesk-bim360-submittal',          tipo: 'item' },
  { id: 'ordencambio',  titulo: 'Orden de cambio',        icono: '&#8646;',
    dominio: 'autodesk-bim360-cost',               tipo: 'changeorder' },
  { id: 'formulario',   titulo: 'Formularios',            icono: '&#128203;',
    dominio: 'autodesk-bim360-checklist',          tipo: 'checklist' },
  { id: 'especificacion', titulo: 'Especificaciones',     icono: '&#128209;',
    dominio: 'autodesk-bim360-specification',      tipo: 'section' },
];

app.get('/api/incidencias/dominios', requireAuth, (req, res) => {
  res.json({ dominios: DOMINIOS_REF.map(d => ({
    id: d.id, titulo: d.titulo, icono: d.icono, listable: !!d.listable })) });
});

/**
 * Llama al servicio de relaciones probando las dos formas que ha tenido.
 *
 * La v2 ha usado tanto `POST .../relationships` como `POST
 * .../relationships:create`, y no todos los proyectos responden igual. Se
 * prueban las dos y se devuelve LO QUE CONTESTO Autodesk, sin traducir: cuando
 * algo falla aqui, el mensaje exacto es lo unico que sirve.
 */
async function llamaRelaciones(cont, token, rutas, cuerpo) {
  const intentos = [];
  for (const ruta of rutas) {
    const url = `${API_BASE}/bim360/relationship/v2/containers/${cont}/${ruta}`;
    const r = await fetch(url, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify(cuerpo),
    });
    const txt = await r.text();
    let d = null;
    try { d = txt ? JSON.parse(txt) : null; } catch (e) { d = { crudo: txt.slice(0, 400) }; }
    intentos.push({ ruta, estado: r.status, respuesta: d });
    if (r.ok) return { ok: true, d, intentos };
    // 404 o 405 significan "esta forma no existe aqui": se prueba la otra.
    if (r.status !== 404 && r.status !== 405) break;
  }
  return { ok: false, intentos };
}

/** El identificador que Autodesk esconde en un enlace de sus modulos. */
function idDeEnlace(txt) {
  const t = String(txt || '').trim();
  if (!t) return '';
  // Un URN de documento va tal cual; un GUID tambien.
  if (/^urn:/i.test(t) || /^[0-9a-f-]{32,40}$/i.test(t)) return t;
  const urn = t.match(/urn(?::|%3A)[^&?#\s"']+/i);
  if (urn) return decodeURIComponent(urn[0]);
  const guid = t.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
  if (guid) return guid[0];
  const num = t.match(/\/(\d{3,})(?:[/?#]|$)/);
  if (num) return num[1];
  return t;
}

app.post('/api/incidencias/:proj/:id/referencias', requireAuth, async (req, res) => {
  const cont = idIssues(req.params.proj);
  const b = req.body || {};
  const dom = DOMINIOS_REF.find(d => d.id === b.destino);
  if (!dom) return res.status(400).json({ error: 'destino', mensaje: 'Destino desconocido.' });
  const otro = idDeEnlace(b.id || b.enlace);
  if (!otro) {
    return res.status(400).json({ error: 'sin-id',
      mensaje: 'No encontre ningun identificador. Pega el enlace completo de Autodesk.' });
  }
  const cuerpo = { entities: [
    { domain: 'autodesk-bim360-issue', type: 'issue', id: req.params.id },
    { domain: dom.dominio, type: b.tipo || dom.tipo, id: otro },
  ] };
  const out = await llamaRelaciones(cont, req.session.token,
                                    ['relationships', 'relationships:create'], cuerpo);
  if (!out.ok) {
    const ult = out.intentos[out.intentos.length - 1] || {};
    return res.status(ult.estado === 403 ? 403 : 400).json({
      error: 'rechazada',
      mensaje: (ult.respuesta && (ult.respuesta.detail || ult.respuesta.title ||
                ult.respuesta.message)) || 'Autodesk rechazo la referencia.',
      enviado: cuerpo, intentos: out.intentos,
    });
  }
  res.json({ ok: true, id: (out.d && out.d.id) || '', enviado: cuerpo });
});

app.delete('/api/incidencias/:proj/:id/referencias/:rel', requireAuth, async (req, res) => {
  const cont = idIssues(req.params.proj);
  try {
    const r = await fetch(
      `${API_BASE}/bim360/relationship/v2/containers/${cont}/relationships/` +
      encodeURIComponent(req.params.rel),
      { method: 'DELETE', headers: { Authorization: 'Bearer ' + req.session.token } });
    if (!r.ok) {
      // Algunos contenedores solo admiten el borrado "logico" por esta otra via.
      const out = await llamaRelaciones(cont, req.session.token, ['relationships:delete'],
                                        { relationships: [{ id: req.params.rel }] });
      if (!out.ok) return res.status(400).json({ error: 'no-borrada', intentos: out.intentos });
    }
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.get('/api/incidencias/:proj/:id/referencias', requireAuth, async (req, res) => {
  const cont = idIssues(req.params.proj);
  try {
    const d = await apsFetch(
      `${API_BASE}/bim360/relationship/v2/containers/${cont}/relationships:search` +
      `?domain=autodesk-bim360-issue&type=issue&id=${encodeURIComponent(req.params.id)}`,
      req.session.token);
    const lista = (d.relationships || d.data || []).map(r => {
      // El otro extremo es el que NO es esta incidencia.
      const e = (r.entities || []).find(x => String(x.id) !== String(req.params.id)) ||
                (r.entities || [])[0] || {};
      const cat = DOMINIOS_REF.find(x => x.dominio === e.domain);
      return {
        rel: r.id || '',                       // hace falta para poder quitarla
        dominio: e.domain || '', tipo: e.type || '',
        destino: cat ? cat.titulo : (e.domain || ''),
        id: e.id || '', nombre: e.name || e.title || e.id || '',
        creada: r.createdOn || r.createdAt || '',
      };
    });
    res.json({ lista });
  } catch (e) {
    // Sin permiso al servicio de relaciones se dice, en vez de callar.
    res.status(200).json({ lista: [], aviso: e.message });
  }
});

/*
 * LOS CAMPOS DE CADA PLANTILLA, COMO LOS ENSENA FORMA.
 *
 * Una asignacion (mapping) dice a que va pegado cada atributo personalizado:
 *
 *   - al PROYECTO entero (`mappedItemType: container`): sale en TODAS las
 *     plantillas. Hasta la v1.86 su clave era el identificador del contenedor,
 *     que no casa con ningun subtipo, y esos campos no salian en NINGUNA;
 *   - a un TIPO: se reparte entre sus subtipos;
 *   - a un SUBTIPO: solo en ese.
 *
 * Un atributo SIN asignacion no esta en ninguna plantilla de Forma. Se devuelve
 * con `subtipos` vacio y es el visor quien decide (camposDelSubtipo): solo lo
 * ensena si el proyecto no publica asignaciones, que es cuando no se sabe.
 * Lo borrado (`deletedAt`) no cuenta: Autodesk lo sigue listando.
 *
 * `orden` es la posicion del campo en la plantilla de cada subtipo, para que el
 * formulario salga en el mismo orden que en Forma.
 *
 * Es una funcion pura a proposito: pruebas-plantilla-proyecto.js la ejecuta con
 * plantillas simuladas, sin red.
 */
function camposDePlantilla(tipos, defs, maps, usadas) {
  const vivo = x => x && !x.deletedAt;
  const cd = { results: (defs || []).filter(vivo) };
  const mp = { results: (maps || []).filter(vivo) };

  /*
   * Una asignacion puede apuntar al SUBTIPO o al TIPO entero. Si apunta al
   * tipo, se reparte entre todos sus subtipos: de lo contrario esos campos
   * no aparecian en ningun subtipo, porque el visor buscaba solo por
   * identificador de subtipo. Si apunta al proyecto, a todos.
   */
  const subsDeTipo = new Map();
  for (const t of (tipos || [])) subsDeTipo.set(t.id, (t.subtipos || []).map(x => x.id));
  const todosSubs = [].concat(...subsDeTipo.values());
  const alcance = (m, k) => m.mappedItemType === 'container' ? todosSubs : subsDeTipo.get(k);

  const porSubtipo = new Map();
  const orden = new Map();
  const mete = (k, id, ord) => {
    if (!porSubtipo.has(k)) porSubtipo.set(k, new Set());
    porSubtipo.get(k).add(id);
    if (ord != null && !orden.has(k + '|' + id)) orden.set(k + '|' + id, ord);
  };
  for (const m of (mp.results || [])) {
    const k = m.mappedItemId || m.issueSubtypeId;
    if (!k) continue;
    const hijos = alcance(m, k);
    for (const h of (hijos && hijos.length ? hijos : [k])) mete(h, m.attributeDefinitionId, m.order);
  }
  /*
   * OBLIGATORIOS. Autodesk marca con asterisco los campos que su plantilla
   * exige, y sin ellos la incidencia nace en BORRADOR — que contractualmente
   * no sirve de nada. El dato viaja unas veces en la definicion (`required`)
   * y otras en la ASIGNACION al subtipo (`isRequired`), segun la version de
   * la API. Se leen los dos y manda cualquiera de ellos: es preferible pedir
   * de mas y que la incidencia nazca abierta.
   */
  const obligPorSub = new Map();
  for (const m of (mp.results || [])) {
    const k = m.mappedItemId || m.issueSubtypeId;
    if (!k || !(m.isRequired || m.required)) continue;
    const hijos = alcance(m, k);
    for (const h of (hijos && hijos.length ? hijos : [k]))
      obligPorSub.set(h + '|' + m.attributeDefinitionId, true);
  }
  /*
   * DESCUBRIMIENTO POR USO — SOLO CUANDO EL PROYECTO NO PUBLICA ASIGNACIONES.
   *
   * Las asignaciones son la fuente oficial; si el proyecto no publica ninguna
   * se miran las incidencias que YA existen: un atributo con valor en una
   * incidencia de ese subtipo pertenece a esa plantilla.
   *
   * v1.88, y esta leccion costo cara: con asignaciones publicadas, la
   * asignacion ES la plantilla (es lo que ensena Forma). El visor de antes
   * ofrecia "Ubicacion" en todas las plantillas, la gente lo rellenaba, y
   * este bloque lo devolvia a la plantilla PARA SIEMPRE aunque Forma no lo
   * tenga: el descubrimiento se envenenaba con lo que el propio visor creo.
   * No volver a mezclar las dos fuentes.
   */
  if (!mp.results.length) {
    for (const it of (usadas || [])) {
      const sub = it.issueSubtypeId;
      if (!sub) continue;
      for (const ca of (it.customAttributes || [])) {
        const v = ca.value != null ? ca.value : ca.attributeValue;
        if (v === '' || v == null) continue;
        mete(sub, ca.attributeDefinitionId || ca.id);
      }
    }
  }

  const campos = (cd.results || []).map(d => ({
    id: d.id, titulo: d.title, tipo: d.dataType,
    obligatorio: !!(d.required || d.isRequired),
    obligEn: [...porSubtipo.keys()].filter(k => obligPorSub.get(k + '|' + d.id)),
    opciones: (d.metadata && d.metadata.list && d.metadata.list.options) || [],
    subtipos: [...porSubtipo.entries()]
      .filter(([, set]) => set.has(d.id)).map(([k]) => k),
    orden: Object.fromEntries([...porSubtipo.keys()]
      .filter(k => orden.has(k + '|' + d.id)).map(k => [k, orden.get(k + '|' + d.id)])),
  }));
  return { campos, asignaciones: mp.results.length };
}

/*
 * LO QUE EL PROYECTO USA DE VERDAD, mirado en sus incidencias recientes.
 *
 * Forma deja quitar de la plantilla los campos opcionales de Autodesk
 * ("Detalles de la ubicacion", "Causa principal") y poner observadores por
 * defecto, pero la API no publica ni lo uno ni lo otro. Las incidencias que ya
 * existen si lo delatan:
 *
 *   - locationDetails / rootCauseId: cuantas los traen. Si NINGUNA de las
 *     recientes los usa, esa plantilla no los tiene.
 *   - observadores: la INTERSECCION ESTRICTA por subtipo. Los que estan en
 *     TODAS las incidencias de un subtipo son los por defecto de su plantilla;
 *     con que una no los tenga, no se premarca nada (mejor vacio que inventar).
 *
 * Es una funcion pura: pruebas-plantilla-proyecto.js la ejecuta en seco.
 */
function usoDeIncidencias(usadas) {
  const uso = { total: (usadas || []).length, locationDetails: 0, rootCauseId: 0,
                observadores: {} };
  const inter = new Map();
  for (const it of (usadas || [])) {
    if (it.locationDetails) uso.locationDetails++;
    if (it.rootCauseId) uso.rootCauseId++;
    const sub = it.issueSubtypeId;
    if (!sub) continue;
    /*
     * v1.96: los observadores viven en DOS campos. Las personas van en
     * watchers; los roles y empresas en watcherObjects, con ids NUMERICOS —
     * la #10623 lo probo: watchers vacio y watcherObjects con ANIN, UKDT y
     * GHEMET-Modelamiento. Cada observador viaja como "tipo:id" para no
     * perder el tipo al reenviarlo tal cual.
     */
    const ids = (Array.isArray(it.watchers) ? it.watchers : [])
      .map(x => 'user:' + String(x))
      .concat((Array.isArray(it.watcherObjects) ? it.watcherObjects : [])
        .filter(o => o && o.id)
        .map(o => String(o.type || 'user') + ':' + String(o.id)));
    if (!ids.length) continue;              // v1.93: sin observadores, no opina
    if (!inter.has(sub)) inter.set(sub, new Set(ids));
    else {
      const s = inter.get(sub);
      for (const k of [...s]) if (!ids.includes(k)) s.delete(k);
    }
  }
  for (const [sub, s] of inter) if (s.size) uso.observadores[sub] = [...s];
  return uso;
}

app.get('/api/incidencias/:proj/plantillas', requireAuth, async (req, res) => {
  const pid = idIssues(req.params.proj);
  try {
    const d = await apsFetch(
      `${ISSUES(pid)}/issue-types?include=subtypes&limit=100`, req.session.token);
    /*
     * Solo los ACTIVOS. Un tipo desactivado en los ajustes del proyecto sigue
     * apareciendo en la lista, pero crear con el da error de validacion. Salia
     * en el desplegable como cualquier otro y no habia forma de saberlo.
     */
    const tipos = (d.results || [])
      .filter(t => t.isActive !== false)
      .map(t => ({
        id: t.id, titulo: t.title,
        subtipos: (t.subtypes || [])
          .filter(x => x.isActive !== false)
          /*
           * `permittedAttributes` del SUBTIPO dice que campos admite esa
           * plantilla. Es lo que permite dejar de ensenar "Detalles de la
           * ubicacion" en una plantilla que no lo tiene: hasta ahora el
           * formulario ofrecia los campos generales siempre, vinieran o no en
           * la plantilla. Si el proyecto no lo publica, llega vacio y se cae
           * al comportamiento de antes.
           */
          .map(x => ({ id: x.id, titulo: x.title,
                       atributos: Array.isArray(x.permittedAttributes)
                         ? x.permittedAttributes : null })),
      }))
      .filter(t => t.subtipos.length);
    const permisos = await permisosIncidencia(pid, req.session.token);

    /*
     * LOS CAMPOS PROPIOS DEL PROYECTO.
     *
     * Cada proyecto define sus atributos personalizados y los asocia a unos
     * subtipos concretos. El visor solo ofrecia titulo, descripcion y
     * vencimiento, asi que una incidencia creada desde aqui nacia incompleta
     * respecto a la misma incidencia creada en Autodesk — y quien la revisara
     * tenia que rellenar el resto a mano.
     *
     * Se piden las definiciones y sus asignaciones para poder pintar, en el
     * formulario, exactamente los campos que ese subtipo exige. El reparto
     * vive en camposDePlantilla(), que es pura y se prueba en seco.
     */
    let campos = [], asignaciones = 0, uso = null;
    try {
      const defs = await traeTodo(`${ISSUES(pid)}/issue-attribute-definitions`,
                                  req.session.token);
      const maps = await traeTodo(`${ISSUES(pid)}/issue-attribute-mappings`,
                                  req.session.token);
      let usadas = [];
      try {
        const u = await apsFetch(
          `${ISSUES(pid)}/issues?limit=100&sortBy=-createdAt`, req.session.token);
        usadas = u.results || [];
      } catch (e) { /* sin permiso de lectura: se sigue con las asignaciones */ }
      ({ campos, asignaciones } = camposDePlantilla(tipos, defs, maps, usadas));
      uso = usoDeIncidencias(usadas);
      /*
       * v1.96: los ids NUMERICOS de rol que este proyecto ACEPTA se aprenden
       * de sus propias incidencias (la lista de miembros solo trae UUIDs y la
       * API de Issues los rechaza). Con un unico rol aprendido, la asignacion
       * se resuelve sola: el caso de Sechura (543858385 = GHEMET-Diseno).
       */
      try {
        const nums = new Set(rolesAprendidos.get(pid) || []);
        for (const it of usadas)
          if (it.assignedToType === 'role' && /^\d+$/.test(String(it.assignedTo || '')))
            nums.add(String(it.assignedTo));
        if (nums.size) rolesAprendidos.set(pid, nums);
      } catch (e) {}
    } catch (e) {
      // Sin permiso o sin campos definidos: el formulario sigue con los basicos.
      console.warn('[INCIDENCIA] no se pudieron leer los campos del proyecto: ' + e.message);
    }

    /*
     * CAUSAS PRINCIPALES y GENTE DEL PROYECTO.
     *
     * "Asignado a", "Observadores" y "Causa principal" son campos NORMALES de
     * la incidencia, no atributos personalizados, y por eso no salian con los
     * demas: el formulario no los pedia y la incidencia nacia sin responsable.
     * Sin responsable no hay a quien reclamar, que es justo para lo que se
     * levanta una incidencia.
     */
    let causas = [];
    try {
      const cats = await traeTodo(
        `${ISSUES(pid)}/issue-root-cause-categories?include=rootcauses`, req.session.token);
      for (const cat of cats) {
        for (const c of (cat.rootCauses || [])) {
          if (c.isActive === false) continue;
          causas.push({ id: c.id, titulo: (cat.title ? cat.title + ' > ' : '') + c.title });
        }
      }
    } catch (e) { /* el proyecto puede no usarlas */ }

    const gente = await genteDelProyecto(req.params.proj, pid, req.session.token);

    // `proyecto` y `asignaciones`: el visor ata lo cargado a ESE proyecto y
    // sabe si el proyecto publica asignaciones (ver camposDelSubtipo en app.js).
    res.json({ tipos, permisos, campos, causas, gente, asignaciones, uso, proyecto: pid });
  } catch (e) {
    res.status(e.status === 403 ? 403 : 500).json({ error: e.message });
  }
});

/*
 * Quien puede ser responsable u observador.
 *
 * Autodesk admite tres clases de destinatario —persona, empresa y rol— y exige
 * decir CUAL es en `assignedToType`. Mandar un identificador de empresa como si
 * fuera de persona da un error de validacion que no dice cual es el campo.
 *
 * La lista se cachea diez minutos: son tres llamadas y no cambia cada minuto.
 */
const cacheGente = new Map();
const rolesAprendidos = new Map();   // pid -> Set('543858385', ...): ids de rol que Issues acepta

/*
 * MINIATURAS DE EMISION (v1.98).
 *
 * Las incidencias creadas en Forma traen su foto; las del visor salian sin
 * ella ("Tomar miniatura de emision" en blanco). El visor captura el lienzo al
 * crear y la manda en `miniatura` (JPEG base64). Aqui se guarda SIEMPRE del
 * lado nuestro —disco + respaldo en GitHub, como las licencias— y ademas se
 * INTENTA subirla a Forma con los dos contratos candidatos de la API de
 * adjuntos, dejando cada respuesta en el diagnostico: el contrato fino
 * (de donde sale el storageUrn) no esta documentado, y esta es exactamente la
 * tecnica que cerro watcherObjects y el rol numerico en una vuelta. Nada de
 * esto bloquea la creacion.
 */
const miniIntentos = new Map();      // pid -> ultimos intentos contra Forma
const carpetasRaiz = new Map();      // pid -> urn de 'Project Files' (para el storage de la miniatura)
const revisionesCache = new Map();   // pid -> { t, mapa } de Reviews (10 min)
const docRevIntentos = new Map();    // pid -> ultimas consultas a Reviews (diagnostico)
const MINIS_DIR = path.join(RAIZ_DATOS, 'miniaturas');
try { fs.mkdirSync(MINIS_DIR, { recursive: true }); } catch (e) {}
const miniSafe = (s) => String(s || '').replace(/[^\w.-]/g, '_');
const miniArchivo = (pid, id) => path.join(MINIS_DIR, miniSafe(pid) + '__' + miniSafe(id) + '.json');

function guardaMiniatura(pid, id, dataUrl) {
  const a = miniArchivo(pid, id);
  guardaJson(a, { d: String(dataUrl || ''), t: Date.now() });
  respaldo.marca(a);                       // y a GitHub, por detras
}

function leeMiniatura(proj, id) {
  const cands = [String(proj), String(proj).replace(/^b\./, ''), 'b.' + String(proj)];
  for (const p of cands) {
    try { return JSON.parse(fs.readFileSync(miniArchivo(p, id), 'utf8')).d || ''; }
    catch (e) {}
  }
  return '';
}

/* "data:image/jpeg;base64,..." -> { mime, buf }. Pura: la bateria la ejecuta. */
function miniABuffer(dataUrl) {
  const m = /^data:(image\/[a-z0-9+.-]+);base64,(.+)$/i.exec(String(dataUrl || ''));
  if (!m) return null;
  try { return { mime: m[1].toLowerCase(), buf: Buffer.from(m[2], 'base64') }; }
  catch (e) { return null; }
}

/*
 * SUBIDA REAL (v1.99). El diagnostico de la v1.98 revelo el contrato: la ruta
 * por incidencia no existe (404) y POST /attachments valido TODO menos el
 * storageUrn, que pidio por nombre. El storageUrn es el objeto OSS clasico:
 * carpeta raiz del proyecto -> storage de Data Management -> subida por S3
 * firmado -> adjunto. Primero como 'snapshot' (el hueco de la miniatura); si
 * el esquema lo rechazara, su respuesta ensena los tipos validos y se cae al
 * generico. Cada paso queda en el diagnostico, con exito o sin el.
 */
async function subeMiniaturaAForma(token, pid, iid, dataUrl, hub) {
  const pasos = [];
  const anota = (url, status, txt) =>
    pasos.push({ url: String(url).replace(API_BASE, '').split('?')[0].slice(0, 120),
                 status, respuesta: String(txt || '').slice(0, 700) });
  const pide = async (url, opts) => {
    try {
      const r = await fetch(url, opts);
      const t = await r.text().catch(() => '');
      let j = null; try { j = t ? JSON.parse(t) : null; } catch (e) {}
      anota(url, r.status, t);
      return { ok: r.ok, status: r.status, j };
    } catch (e) {
      anota(url, 0, e && e.message ? e.message : e);
      return { ok: false, status: 0, j: null };
    }
  };
  const cabJson = { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' };
  const termina = (exito) => {
    const prev = miniIntentos.get(pid) || [];
    miniIntentos.set(pid, [{ iid, t: Date.now(), exito: !!exito, pasos },
                           ...prev].slice(0, 3));
  };

  const bin = miniABuffer(dataUrl);
  if (!bin) { anota('(miniatura)', 0, 'data-url invalido'); return termina(false); }

  // 1. La carpeta raiz del proyecto, una vez: el storage exige una carpeta.
  let carpeta = carpetasRaiz.get(pid);
  if (!carpeta) {
    if (!hub) { anota('(topFolders)', 0, 'el visor no mando el hub'); return termina(false); }
    const tf = await pide(`${API_BASE}/project/v1/hubs/${encodeURIComponent(hub)}/projects/b.${pid}/topFolders`,
                          { headers: { Authorization: 'Bearer ' + token } });
    const lista = (tf.j && tf.j.data) || [];
    const pf = lista.find(x => (((x.attributes || {}).displayName ||
                                 (x.attributes || {}).name || '')) === 'Project Files') || lista[0];
    carpeta = pf && pf.id;
    if (!carpeta) return termina(false);
    carpetasRaiz.set(pid, carpeta);
  }

  // 2. El hueco en el almacen: de aqui sale el storageUrn que pidio el 400.
  const st = await pide(`${API_BASE}/data/v1/projects/b.${pid}/storage`, {
    method: 'POST', headers: cabJson,
    body: JSON.stringify({ jsonapi: { version: '1.0' },
      data: { type: 'objects',
              attributes: { name: 'miniatura-visor-' + iid + '.jpg' },
              relationships: { target: { data: { type: 'folders', id: carpeta } } } } }),
  });
  const objectId = st.j && st.j.data && st.j.data.id;
  if (!objectId) return termina(false);
  const m = /^urn:adsk\.objects:os\.object:([^/]+)\/(.+)$/.exec(objectId);
  if (!m) { anota('(storage)', 0, 'objectId con forma inesperada: ' + objectId); return termina(false); }
  const rutaS3 = `${API_BASE}/oss/v2/buckets/${m[1]}/objects/${encodeURIComponent(m[2])}/signeds3upload`;

  // 3. Subida por S3 firmado: pedir la url, PUT del JPEG y cierre.
  const f1 = await pide(rutaS3, { headers: { Authorization: 'Bearer ' + token } });
  const urlS3 = f1.j && Array.isArray(f1.j.urls) && f1.j.urls[0];
  const llave = f1.j && f1.j.uploadKey;
  if (!urlS3 || !llave) return termina(false);
  const put = await pide(urlS3, { method: 'PUT',
                                  headers: { 'Content-Type': bin.mime }, body: bin.buf });
  if (!put.ok) return termina(false);
  const f2 = await pide(rutaS3, { method: 'POST', headers: cabJson,
                                  body: JSON.stringify({ uploadKey: llave }) });
  if (!f2.ok) return termina(false);

  // 4. El adjunto, con su storageUrn.
  const adjunta = (tipo) => pide(`${ISSUES(pid)}/attachments`, {
    method: 'POST', headers: cabJson,
    body: JSON.stringify({ domainEntityId: iid, issueId: iid, attachments: [{
      attachmentId: crypto.randomUUID(),
      displayName: 'miniatura-visor.jpg', fileName: 'miniatura-visor.jpg',
      attachmentType: tipo, storageUrn: objectId }] }),
  });
  let at = await adjunta('snapshot');
  if (!at.ok) at = await adjunta('issue-attachment');

  // v1.100: el hueco "Miniatura de emision" es el snapshot de la incidencia.
  // Con el storageUrn ya subido, se fija tambien por PATCH (cinturon y
  // tirantes; si el esquema no lo admitiera, su respuesta queda en el
  // diagnostico y no rompe nada).
  const pat = await pide(`${ISSUES(pid)}/issues/${iid}`, {
    method: 'PATCH', headers: cabJson,
    body: JSON.stringify({ snapshotUrn: objectId }),
  });
  return termina(at.ok || pat.ok);
}

async function genteDelProyecto(projRaw, pid, token, op) {
  const conNombres = !(op && op.nombres === false);   // v1.412: quien ya no esta en el proyecto (no hace falta para identificar licencias)
  const ya = cacheGente.get(pid);
  if (ya && Date.now() - ya.cuando < 600000) {
    if (conNombres && !ya.datos.retirados) await agregaNombres(ya.datos, String(projRaw || '').replace(/^b\./, ''), token, ya.acc || '', !!ya.rolesHQ);
    return ya.datos;
  }
  const out = { usuarios: [], empresas: [], roles: [] };
  const limpio = String(projRaw || '').replace(/^b\./, '');
  try {
    const todos = await traeTodo(
      `${API_BASE}/construction/admin/v1/projects/${limpio}/users`, token);
    const u = { results: todos };
    out.usuarios = (u.results || []).map(x => ({
      id: x.autodeskId || x.id,
      nombre: [x.firstName, x.lastName].filter(Boolean).join(' ') || x.email || x.name || '',
      correo: x.email || '',
      empresa: (x.companyName || ''),
    })).filter(x => x.id && x.nombre);
    const vistas = new Map();
    for (const x of (u.results || [])) {
      if (x.companyId && x.companyName && !vistas.has(x.companyId))
        vistas.set(x.companyId, { id: x.companyId, nombre: x.companyName });
    }
    out.empresas = [...vistas.values()];
    /*
     * LOS ROLES, POR FIN DE VERDAD. El hueco decia "los roles van aparte" y no
     * hacia nada, asi que un rol nunca salia en la lista: no se podia asignar
     * a un rol ni marcarlo de observador — y los observadores por defecto de
     * una plantilla (GHEMET-Modelamiento BIM) SON roles. Autodesk los admite
     * (assignedToType/watchers con tipo role) igual que empresas.
     */
    /*
     * LOS ROLES, CON TODOS SUS IDENTIFICADORES (v1.95).
     *
     * Un rol tiene DOS ids en ACC y no son intercambiables: el UUID que
     * devuelve la lista de miembros (r.id) y un id NUMERICO corto que es el
     * que la API de Issues acepta en assignedTo. El diagnostico de Sechura lo
     * probo: Forma guardo el rol como "543858385" (numerico), y el visor
     * mandaba el UUID "6bb52390-..." — de ahi "assignedTo must be a valid
     * autodesk ID". Se recogen TODAS las variantes que trae el objeto (id,
     * roleId, memberGroupId, autodeskId...) y el visor probara la numerica
     * primero. `nombre` sigue siendo el que se ve; `ids` viaja para la
     * asignacion.
     */
    const NUM = v => /^\d+$/.test(String(v || ''));
    const vistasR = new Map();
    for (const x of (u.results || []))
      for (const r of (x.roles || [])) {
        const clave = r.id || r.roleId || r.memberGroupId || r.name;
        if (!clave || !r.name) continue;
        /*
         * v1.280 — EL NUMERO DEL ROL YA VENIA EN LA LISTA DE MIEMBROS. La API
         * de administracion de ACC lo llama roleGroupId ("529219262"), y es el
         * mismo numero que Issues guarda en "Asignado a" (543858385 en tu
         * captura). Faltaba leerlo: con el, el nombre sale solo.
         */
        const cand = [r.roleGroupId].concat([r.roleId, r.memberGroupId, r.groupId, r.id, r.autodeskId])
          .map(v => v == null ? '' : String(v)).filter(Boolean);
        const idsNum = cand.filter(NUM);
        const ids = [...new Set([...idsNum, ...cand])];   // numericos primero
        if (!vistasR.has(clave))
          vistasR.set(clave, { id: ids[0] || String(clave), ids, nombre: r.name });
      }
    out.roles = [...vistasR.values()];
    /*
     * v1.100: si el proyecto tiene UN solo rol y de sus incidencias se
     * aprendio UN solo id numerico, son la misma cosa: se funden para que el
     * visor muestre el nombre (GHEMET-Diseno) y no el numero (543858385).
     * Con varios roles o varios aprendidos no se adivina.
     */
    try {
      const pidG = String(req.params.proj || '').replace(/^b\./, '');
      const ap = rolesAprendidos.get(pidG);
      if (ap && ap.size === 1 && out.roles.length === 1) {
        const n = [...ap][0];
        if (!out.roles[0].ids.includes(n)) out.roles[0].ids.unshift(n);
        out.roles[0].id = out.roles[0].ids[0];
      }
    } catch (e) {}
  } catch (e) {
    console.warn('[INCIDENCIA] no se pudo leer la gente del proyecto: ' + e.message);
  }
  /*
   * v1.279 — EL NOMBRE DE LOS ROLES. En la ficha salia "543858395" en "Asignado
   * a": Issues guarda el rol por su id NUMERICO (member_group_id) y la lista de
   * miembros solo da el UUID. Dos caminos: (1) los roles del proyecto por la API
   * de cuenta (HQ), que trae el member_group_id; (2) los nombres que el
   * administrador escriba a mano (se guardan por proyecto). Si (1) no esta
   * permitido para esta cuenta, no pasa nada: sigue (2).
   */
  let accG = '', rolesHQ = false;   // v1.412: la cuenta (para las empresas del proyecto) y si las funciones salieron con la cuenta del usuario
  try {
    const det = await apsFetch(`${API_BASE}/construction/admin/v1/projects/${limpio}`, token, { fondo: true });
    const acc = String((det && det.accountId) || '').replace(/^b\./, '');
    accG = acc;
    if (acc) {
      let rs = null;
      // v1.280: primero la v1 (como en la v1.279); si Autodesk la niega, la v2 documentada.
      try { rs = await apsFetch(`${API_BASE}/hq/v1/accounts/${acc}/projects/${limpio}/industry_roles`, token, { fondo: true }); }
      catch (e1) { rs = await apsFetch(`${API_BASE}/hq/v2/accounts/${acc}/projects/${limpio}/industry_roles`, token, { fondo: true }); }
      rolesHQ = true;
      for (const r of (Array.isArray(rs) ? rs : ((rs && rs.results) || []))) {
        const num = r.member_group_id != null ? String(r.member_group_id) : '';
        if (!num || !r.name) continue;
        const ya = out.roles.find(x => x.nombre === r.name || (x.ids || []).includes(num));
        if (ya) { if (!ya.ids.includes(num)) ya.ids.unshift(num); ya.id = ya.ids[0]; }
        else out.roles.push({ id: num, ids: [num, String(r.id || '')].filter(Boolean), nombre: r.name });
      }
    }
  } catch (e) {}
  try {
    const manual = (leerJson(ROLES_NOMBRES_FILE) || {})[limpio] || {};
    for (const [num, nombre] of Object.entries(manual)) {
      const ya = out.roles.find(x => (x.ids || []).includes(num) || x.id === num);
      if (ya) ya.nombre = nombre; else out.roles.push({ id: num, ids: [num], nombre });
    }
  } catch (e) {}
  /*
   * v1.412 — QUIEN YA NO ESTA EN EL PROYECTO, CON SU NOMBRE (a pedido: "que aparezca el usuario aunque diga eliminado").
   * La lista de miembros de arriba trae los ACTIVOS y PENDIENTES (lo que la API da si no se le pide otra cosa): quien se
   * retiro del proyecto quedaba como su codigo de Autodesk (AU3JCFGEMT37YWFL...) en "Creado por" y "Asignado a". La API
   * de administracion los da con filter[status]=deleted: van APARTE (`retirados`, con "(eliminado)"; no se ofrecen para
   * asignar). Y lo que Issues guarda por su NUMERO (member_group_id: empresas y funciones): las empresas del proyecto por
   * la API de cuenta (HQ); y, si las funciones de arriba no salieron con la cuenta del usuario, con el permiso de la
   * aplicacion (`grupos`). Lo que ni asi tiene nombre se lo pone el administrador en el portal (`manuales`). Nada de esto
   * pisa lo de arriba: solo llena huecos. Lo que falle se dice en `avisosNombres`.
   */
  if (conNombres) await agregaNombres(out, limpio, token, accG, rolesHQ);
  cacheGente.set(pid, { cuando: Date.now(), datos: out, acc: accG, rolesHQ });   // (acc y rolesHQ: para agregar los nombres despues, si hacen falta)
  return out;
}

/** v1.412: los retirados, las empresas y funciones por su numero y los nombres puestos a mano (ver el comentario de arriba). Agrega a `out`; nunca falla. */
async function agregaNombres(out, limpio, token, accG, rolesHQ) {
  out.retirados = []; out.grupos = []; out.manuales = {}; out.avisosNombres = [];
  try {
    const vivos = new Set(out.usuarios.map(x => String(x.id)));
    const numsConocidos = new Set(); for (const r of out.roles) for (const i of (r.ids || [r.id])) numsConocidos.add(String(i));
    const msg = (e) => sinTokens(String((e && e.message) || e)).slice(0, 200);
    const ponGrupo = (num, nombre, tipo) => {
      num = num == null ? '' : String(num);
      if (!/^\d+$/.test(num) || !nombre || numsConocidos.has(num)) return;
      numsConocidos.add(num); out.grupos.push({ id: num, nombre: String(nombre), tipo });
    };
    const [del, emp, rolesApp] = await Promise.all([
      traeTodo(`${API_BASE}/construction/admin/v1/projects/${limpio}/users?filter[status]=deleted`, token)
        .catch(e => { out.avisosNombres.push('usuarios retirados del proyecto: ' + msg(e)); return []; }),
      accG ? hqTodo(`${API_BASE}/hq/v1/accounts/${accG}/projects/${limpio}/companies`, token, true)
        .catch(e => { out.avisosNombres.push('empresas del proyecto: ' + msg(e)); return []; }) : [],
      (accG && !rolesHQ) ? hqTodo(`${API_BASE}/hq/v1/accounts/${accG}/projects/${limpio}/industry_roles`, token, false, true)   // (con la cuenta ya fallo arriba: directo con la aplicacion)
        .catch(e => { out.avisosNombres.push('funciones del proyecto: ' + msg(e)); return []; }) : [],
    ]);
    for (const x of (del || [])) {
      const id = String(x.autodeskId || x.id || '');
      const nombre = [x.firstName, x.lastName].filter(Boolean).join(' ') || x.name || x.email || '';
      if (!id || !nombre || vivos.has(id)) continue;
      if (/^(active|pending)$/i.test(String(x.status || ''))) continue;   // (si Autodesk ignorara el filtro, un miembro NO sale como eliminado)
      vivos.add(id);
      out.retirados.push({ id, nombre, etiqueta: nombre + ' (eliminado)', correo: x.email || '', empresa: x.companyName || '' });
      for (const r of (x.roles || [])) ponGrupo(r.roleGroupId, r.name, 'rol');
    }
    for (const c of (emp || [])) ponGrupo(c.member_group_id, c.name, 'empresa');
    for (const r of (rolesApp || [])) ponGrupo(r.member_group_id, r.name, 'rol');
    const todosMan = leerJson(NOMBRES_COD_FILE) || {}, man = Object.prototype.hasOwnProperty.call(todosMan, limpio) ? (todosMan[limpio] || {}) : {};
    for (const [k, v] of Object.entries(man)) if (k && v && typeof v === 'string') out.manuales[k] = v;
  } catch (e) { out.avisosNombres.push('nombres: ' + String((e && e.message) || e).slice(0, 160)); }
}

/**
 * v1.412 — Una lista de la API de cuenta (HQ: responde con un arreglo), entera, con la cuenta del usuario; si Autodesk se
 * la niega, con el permiso de la aplicacion (account:read). `paginar`: limit/offset de 100 en 100 (las empresas del
 * proyecto); las funciones van en una sola consulta, como las pide genteDelProyecto desde la v1.279.
 */
async function hqTodo(url, token, paginar, soloApp) {
  const lee = async (tk) => {
    if (!paginar) { const d = await apsFetch(url, tk, { fondo: true }); return Array.isArray(d) ? d : ((d && (d.results || d.data)) || []); }
    const todo = [];
    for (let off = 0; off < 5000; off += 100) {
      const d = await apsFetch(url + (url.includes('?') ? '&' : '?') + 'limit=100&offset=' + off, tk, { fondo: true });
      const a = Array.isArray(d) ? d : ((d && (d.results || d.data)) || []);
      todo.push(...a);
      if (a.length < 100) break;
    }
    return todo;
  };
  if (soloApp) { const app = await tokenAppCuenta(); try { return await lee(app); } catch (e3) { const e = new Error('con la aplicacion: ' + (e3.message || e3)); e.status = e3.status; throw e; } }
  try { return await lee(token); }
  catch (e1) {
    let app = null;
    try { app = await tokenAppCuenta(); } catch (e2) { throw e1; }
    try { return await lee(app); }
    catch (e3) { const e = new Error('con la cuenta: ' + (e1.message || e1) + ' · con la aplicacion: ' + (e3.message || e3)); e.status = e3.status; throw e; }
  }
}
let tokAppCuenta = null, tokAppPend = null;
/** v1.412: el permiso de la aplicacion para la API de cuenta (data:read account:read), guardado mientras vale (y uno solo aunque lo pidan dos a la vez). */
async function tokenAppCuenta() {
  if (tokAppCuenta && Date.now() < tokAppCuenta.exp) return tokAppCuenta.at;
  if (!tokAppPend) tokAppPend = pideToken({ grant_type: 'client_credentials', scope: 'data:read account:read' })
    .then(d => { tokAppCuenta = { at: d.access_token, exp: Date.now() + Math.max(60, (d.expires_in || 3600) - 300) * 1000 }; return tokAppCuenta.at; })
    .finally(() => { tokAppPend = null; });
  return tokAppPend;
}

const ROLES_NOMBRES_FILE = path.join(DATA_DIR, 'roles-nombres.json');
const NOMBRES_COD_FILE = path.join(DATA_DIR, 'nombres-codigos.json');   // v1.412: { proyecto: { codigo: nombre } } (los pone el administrador en el portal)
/** v1.279: el administrador pone nombre a un rol que solo se conoce por su numero. */
app.put('/api/incidencias/:proj/rol-nombre', requireAuth, (req, res) => {
  if (!(req.session && req.session.admin)) return res.status(403).json({ error: 'solo-admin' });
  const limpio = String(req.params.proj || '').replace(/^b\./, '');
  const num = String((req.body && req.body.id) || '').trim(), nombre = String((req.body && req.body.nombre) || '').trim().slice(0, 80);
  if (!num) return res.status(400).json({ error: 'falta-id' });
  const todos = leerJson(ROLES_NOMBRES_FILE) || {};
  todos[limpio] = todos[limpio] || {};
  if (nombre) todos[limpio][num] = nombre; else delete todos[limpio][num];
  if (!guardarJson(ROLES_NOMBRES_FILE, todos)) return res.status(500).json({ error: 'no-se-pudo-guardar' });
  cacheGente.delete(idIssues(req.params.proj));
  res.json({ ok: true });
});

app.get('/api/incidencias/:proj', requireAuth, async (req, res) => {
  const pid = idIssues(req.params.proj);
  try {
    // Se recorren varias paginas: con 50 no se veian las mas antiguas.
    const lista = [];
    for (let off = 0; off < 400 && lista.length < 400; off += 100) {
      const d = await apsFetch(
        `${ISSUES(pid)}/issues?limit=100&offset=${off}&sortBy=-createdAt`,
        req.session.token);
      const r = d.results || [];
      lista.push(...r.filter(x => !x.deleted).map(normaliza));
      if (r.length < 100) break;
    }
    res.json({ lista });
  } catch (e) {
    res.status(e.status === 403 ? 403 : 500).json({ error: e.message });
  }
});

app.get('/api/incidencias/:proj/uno/:id', requireAuth, async (req, res) => {
  const pid = idIssues(req.params.proj);
  try {
    const d = await apsFetch(`${ISSUES(pid)}/issues/${encodeURIComponent(req.params.id)}`,
      req.session.token);
    res.json(normaliza(d));
  } catch (e) { res.status(500).json({ error: e.message }); }
});

/*
 * EL ULTIMO INTENTO DE CREACION, guardado para poder consultarlo despues.
 *
 * Hasta ahora habia DOS diagnosticos —el de chinchetas y el de creacion— y en
 * tres vueltas seguidas llego el que no era. La culpa es del diseno, no de
 * quien lo usa: si hay dos botones parecidos, se pulsa el equivocado. Con esto
 * el de chinchetas puede incluir tambien lo ultimo que se mando a Autodesk, y
 * da igual cual se envie.
 */
const ultimoIntentoInc = new Map();          // proyecto -> { fecha, intentos, permisos }

/* ----------------------------------------------------------------------------
 * DIAGNOSTICO, GENERADO POR EL SERVIDOR
 *
 * Tres versiones seguidas he intentado que el NAVEGADOR fabrique este archivo:
 * con un blob y `click()`, con una ventana emergente, con un panel en la
 * pagina. Las dos primeras las bloqueo el navegador —la funcion era async y el
 * clic ya no contaba como gesto del usuario— y la tercera tampoco le sirvio.
 * Tres intentos es de sobra para dejar de insistir por ese camino.
 *
 * Esto es una direccion normal que devuelve texto plano con cabecera de
 * descarga. Ni javascript, ni permisos, ni gestos: se abre en el navegador y ya
 * esta. Ademas el servidor tiene acceso DIRECTO a lo que devuelve Autodesk, asi
 * que el volcado es el crudo de verdad y no lo que el visor haya interpretado.
 *
 * Se puede abrir a mano:  /api/incidencias/<proyecto>/diagnostico.txt
 */
/*
 * EL ID DEL RESPONSABLE QUE AUTODESK ACEPTA (v1.95).
 *
 * Para un ROL, la API de Issues quiere el id NUMERICO ("543858385"), no el
 * UUID de la lista de miembros. El cliente manda todas las variantes en
 * asignadaIds; aqui se elige la numerica si la hay, y si no, la primera. Para
 * usuarios y empresas se respeta el id tal cual (sus ids no son ambiguos).
 */
function elegirIdAsignado(b, aprendidos) {
  const ids = Array.isArray(b.asignadaIds) ? b.asignadaIds.map(String).filter(Boolean) : [];
  if ((b.asignadaTipo || 'user') === 'role') {
    const num = ids.find(x => /^\d+$/.test(x));
    if (num) return num;
    const ap = aprendidos ? [...aprendidos] : [];
    if (ap.length === 1) return ap[0];
  }
  return ids[0] || b.asignada;
}

/*
 * LOS OBSERVADORES, EN SUS DOS CANALES (v1.96).
 *
 * Personas en watchers; roles y empresas en watcherObjects, que es donde
 * Forma los guarda (la #10623 lo probo: watchers vacio y watcherObjects con
 * ANIN, UKDT y GHEMET-Modelamiento, ids numericos). Los por defecto de la
 * plantilla llegan como "tipo:id" ya en formato aceptado y viajan tal cual.
 * Funcion pura: la bateria la ejecuta en seco.
 */
function armaObservadores(sel, defecto) {
  const NUM = v => /^\d+$/.test(String(v || ''));
  const watchers = new Set();
  const objetos = new Map();
  const mete = (tipo, id) => {
    const t = String(tipo || 'user'), k = String(id || '');
    if (!k) return;
    if (t === 'user') watchers.add(k);
    else objetos.set(t + ':' + k, { id: k, type: t });
  };
  for (const o of (Array.isArray(sel) ? sel : [])) {
    if (!o) continue;
    const t = o.tipo || 'user';
    const ids = Array.isArray(o.ids) && o.ids.length
      ? o.ids.map(String) : [String(o.id || '')];
    const num = ids.find(NUM);
    mete(t, t === 'user' ? ids[0] : (num || ids[0]));
  }
  for (const s of (Array.isArray(defecto) ? defecto : [])) {
    const txt = String(s || '');
    const i = txt.indexOf(':');
    if (i > 0) mete(txt.slice(0, i), txt.slice(i + 1));
    else mete('user', txt);
  }
  return { watchers: [...watchers], watcherObjects: [...objetos.values()] };
}

/*
 * QUE CAMPOS SENALA UN ERROR DE VALIDACION DE AUTODESK.
 *
 * Solo se miran los MENSAJES (details, title, metadata.details[].message,
 * details[].message): el error tambien trae un eco del cuerpo enviado
 * (context.value) que nombra a TODOS los campos, y mirar ahi seria quitarlo
 * todo. 'title', 'issueSubtypeId' y 'status' nunca se quitan: sin ellos no hay
 * incidencia. Un campo senalado arrastra a su pareja (assignedTo <->
 * assignedToType). Es una funcion pura: pruebas-plantilla-proyecto.js la
 * ejecuta con el error real de IREN.
 */
function camposSenalados(d, cuerpo) {
  const msgs = [];
  if (d && typeof d.details === 'string') msgs.push(d.details);
  if (d && d.title) msgs.push(String(d.title));
  if (d && Array.isArray(d.details))
    for (const x of d.details) if (x && x.message) msgs.push(String(x.message));
  if (d && d.metadata && Array.isArray(d.metadata.details))
    for (const x of d.metadata.details) if (x && x.message) msgs.push(String(x.message));
  const texto = msgs.join('\n');
  const fijos = new Set(['title', 'issueSubtypeId', 'status']);
  const quitar = new Set();
  for (const k of Object.keys(cuerpo || {})) {
    if (fijos.has(k)) continue;
    if (new RegExp('\\b' + k + '\\b').test(texto)) quitar.add(k);
  }
  if (quitar.has('assignedTo')) quitar.add('assignedToType');
  if (quitar.has('assignedToType')) quitar.add('assignedTo');
  return [...quitar];
}

/*
 * LA PLANTILLA, LEIDA DE LAS INCIDENCIAS DEL PROPIO SUBTIPO.
 *
 * La API no publica que campos opcionales quito Forma ni que observadores por
 * defecto puso, y el muestreo global de recientes se queda corto en proyectos
 * grandes: en Sechura las ultimas 100 eran de otros subtipos y la plantilla de
 * "Ausente" quedaba a ciegas. Aqui se piden las ultimas incidencias DE ESE
 * subtipo y de ellas sale todo:
 *
 *   - attrs: los atributos que traen, en su orden (la plantilla real);
 *   - observadores: la interseccion estricta (los por defecto);
 *   - usa: cuantas traen locationDetails / rootCauseId.
 *
 * Funcion pura; el endpoint de abajo solo trae los datos.
 */
function plantillaDeSubtipo(issues) {
  const orden = new Map();
  const usa = { locationDetails: 0, rootCauseId: 0 };
  let inter = null, muestras = 0;
  for (const it of (issues || [])) {
    muestras++;
    if (it.locationDetails) usa.locationDetails++;
    if (it.rootCauseId) usa.rootCauseId++;
    (it.customAttributes || []).forEach((ca, i) => {
      const id = ca.attributeDefinitionId || ca.id;
      if (id && !orden.has(id)) orden.set(id, i);
    });
    // v1.96: tambien watcherObjects (ahi guarda Forma roles y empresas), como "tipo:id".
    const ids = (Array.isArray(it.watchers) ? it.watchers : [])
      .map(x => 'user:' + String(x))
      .concat((Array.isArray(it.watcherObjects) ? it.watcherObjects : [])
        .filter(o => o && o.id)
        .map(o => String(o.type || 'user') + ':' + String(o.id)));
    /*
     * v1.93: SOLO cuentan las incidencias que TRAEN observadores. Las del
     * visor salian con watchers vacios (RAW #10617-18 de Sechura) y tambien
     * las hay creadas en Forma sin observadores (#10619, de otra persona):
     * una sola de cualquiera de ellas mataba la interseccion estricta y la
     * premarca moria. Una incidencia sin observadores no dice nada sobre los
     * por defecto, venga de donde venga; los definen las que si los llevan.
     */
    if (ids.length)
      inter = inter === null ? new Set(ids) : new Set(ids.filter(x => inter.has(x)));
  }
  return { muestras, usa,
           attrs: [...orden.entries()].map(([id, o]) => ({ id, orden: o })),
           observadores: inter && inter.size ? [...inter] : [] };
}

/** Miniatura guardada por el visor al crear (v1.98): el detalle la pinta. */
app.get('/api/incidencias/:proj/miniatura/:id', requireAuth, (req, res) => {
  res.json({ d: leeMiniatura(req.params.proj, req.params.id) });
});

app.get('/api/incidencias/:proj/subtipo/:sub', requireAuth, async (req, res) => {
  const pid = idIssues(req.params.proj);
  try {
    const d = await apsFetch(`${ISSUES(pid)}/issues?filter[issueSubtypeId]=` +
      `${encodeURIComponent(req.params.sub)}&limit=8&sortBy=-createdAt`, req.session.token);
    res.json(plantillaDeSubtipo(d.results || []));
  } catch (e) {
    res.json({ muestras: 0, usa: { locationDetails: 0, rootCauseId: 0 }, attrs: [], observadores: [] });
  }
});

app.get('/api/incidencias/:proj/diagnostico.txt', requireAuth, async (req, res) => {
  const pid = idIssues(req.params.proj);
  const l = [];
  const p = (x) => l.push(x);

  p('DIAGNOSTICO DE INCIDENCIAS - generado por el servidor');
  p('fecha: ' + new Date().toISOString());
  p('proyecto: ' + req.params.proj);
  p('');

  try {
    const permisos = await permisosIncidencia(pid, req.session.token);
    p('=== PERMISOS QUE DECLARA EL PROYECTO ===');
    p(JSON.stringify(permisos, null, 2));
    p('');
  } catch (e) { p('(no se pudieron leer los permisos: ' + e.message + ')'); p(''); }

  const ult = ultimoIntentoInc.get(String(req.params.proj));
  if (ult) {
    p('=== ULTIMO INTENTO DE CREACION (' + ult.fecha + ') ===');
    p('subtipo: ' + ult.subtipo);
    p('urn de documento enviado: ' + ult.urnDocEnviado);
    p('posicion enviada: ' + JSON.stringify(ult.posEnviada));
    for (const i of ult.intentos || []) {
      p('');
      p('--- ' + i.etiqueta + ' -> HTTP ' + i.status + ' ---');
      p('ENVIADO: ' + JSON.stringify(i.enviado, null, 2));
      p('RESPUESTA: ' + i.respuesta);
    }
    p('');
  } else {
    p('(todavia no se ha creado ninguna incidencia en esta sesion del servidor)');
    p('');
  }

  /*
   * LO IMPORTANTE: el linkedDocuments CRUDO de cada incidencia, tal cual llega
   * de Autodesk. Poniendo al lado una creada EN AUTODESK y una creada aqui se
   * ve, sin deducir nada, que guarda cada una y en que sistema de coordenadas.
   * Es la misma comparacion que resolvio la posicion de la chincheta.
   */
  try {
    /*
     * Sin `sort`: Autodesk lo rechaza en este buscador ("sort is not allowed")
     * y por eso el listado no salio en el diagnostico anterior. Se ordena aqui.
     */
    const d = await apsFetch(`${ISSUES(pid)}/issues?limit=200`, req.session.token);
    const todas = (d.results || []).slice()
      .sort((a, b) => (b.displayId || 0) - (a.displayId || 0));
    p('=== INCIDENCIAS (' + todas.length + ') ===');
    p('Se listan las que tienen chincheta. Compara una creada en Autodesk con');
    p('una creada en el visor: el bloque "details" es lo que hay que mirar.');
    p('');
    for (const i of todas) {
      const ld = (i.linkedDocuments || [])[0];
      const marca = String(i.description || '').includes(MARCA);
      p('#' + i.displayId + '  ' + i.title);
      p('   creada en: ' + (marca ? 'EL VISOR' : 'AUTODESK (o sin marca del visor)'));
      p('   chincheta: ' + (ld ? 'SI' : 'no'));
      if (ld) {
        p('   urn: ' + ld.urn);
        p('   createdAtVersion: ' + ld.createdAtVersion);
        p('   tiene viewerState: ' + (ld.details && ld.details.viewerState ? 'SI' : 'NO'));
        p('   details: ' + JSON.stringify(ld.details));
      }
      p('');
    }
  } catch (e) {
    p('(no se pudieron leer las incidencias: ' + e.message + ')');
  }

  /*
   * v1.89: lo que faltaba para diagnosticar plantillas sin adivinar. El
   * volcado de arriba solo ensena chinchetas; aqui van las asignaciones RAW
   * (la fuente de la plantilla) y 3 incidencias RAW completas, que es donde
   * se ve el formato de assignedTo/watchers que Autodesk SI acepta.
   */
  try {
    p(''); p('=== PLANTILLA SEGUN LA API (v1.89) ===');
    const tps = await traeTodo(`${ISSUES(pid)}/issue-types?include=subtypes`, req.session.token);
    p('tipos: ' + JSON.stringify((tps || []).map(t => ({ id: t.id, titulo: t.title,
      subtipos: (t.subtypes || []).map(x => ({ id: x.id, titulo: x.title })) }))));
    const dfs = await traeTodo(`${ISSUES(pid)}/issue-attribute-definitions`, req.session.token);
    p('definiciones: ' + JSON.stringify((dfs || []).map(x =>
      ({ id: x.id, titulo: x.title, borrada: !!x.deletedAt }))));
    const mps = await traeTodo(`${ISSUES(pid)}/issue-attribute-mappings`, req.session.token);
    p('asignaciones RAW (' + (mps || []).length + '): ' + JSON.stringify(mps || []));
  } catch (e) { p('(plantilla segun la API: ' + e.message + ')'); }
  try {
    p(''); p('=== INCIDENCIAS RAW DE MUESTRA (formatos que Autodesk SI acepta) ===');
    /*
     * v1.93: las 3 mas nuevas eran siempre las del propio visor (sin asignar,
     * sin observadores) y no ensenaban nada. Ahora se buscan entre las 100
     * ultimas las muestras que valen: una CON assignedTo (para copiar el
     * formato exacto de rol/empresa que este proyecto acepta), una CON
     * observadores y una CON causa principal.
     */
    const d3 = await apsFetch(`${ISSUES(pid)}/issues?limit=100&sortBy=-createdAt`, req.session.token);
    const rs = d3.results || [];
    const primera = (f, etq) => {
      const x = rs.find(f);
      p('-- ' + etq + ' --');
      p(x ? JSON.stringify(x) : '(ninguna entre las 100 ultimas)');
    };
    primera(() => true, 'la mas reciente');
    primera(i => i.assignedTo, 'la mas reciente CON assignedTo (copiar ese formato de id)');
    primera(i => Array.isArray(i.watchers) && i.watchers.length, 'la mas reciente CON observadores');
    primera(i => i.rootCauseId, 'la mas reciente CON causa principal');
  } catch (e) { p('(incidencias RAW: ' + e.message + ')'); }

  p(''); p('=== DOCUMENTACION EN FORMA (revisiones, v1.102) ===');
  {
    const lista = docRevIntentos.get(pid) || [];
    if (!lista.length) p('  (sin consultas de revisiones todavia)');
    for (const it of lista) {
      p('  consulta ' + new Date(it.t).toISOString() +
        ' - revisiones: ' + it.revisiones + ', versiones con estado: ' + it.conEstado);
      for (const s of it.pasos)
        p('    ' + s.status + ' ' + s.url + (s.respuesta ? ' -> ' + s.respuesta : ''));
    }
  }

  p(''); p('=== MINIATURA EN FORMA (intentos, v1.98) ===');
  let miniHubo = false;
  for (const [pMini, lista] of miniIntentos)
    for (const it of lista) { miniHubo = true; p(JSON.stringify({ proyecto: pMini, ...it })); }
  if (!miniHubo) p('(sin intentos todavia: crea una incidencia y vuelve a descargar este archivo)');

  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Content-Disposition',
    'attachment; filename="diagnostico-incidencias.txt"');
  res.send(l.join('\n'));
});

app.get('/api/incidencias/:proj/ultimo-intento', requireAuth, (req, res) => {
  res.json(ultimoIntentoInc.get(String(req.params.proj)) || null);
});

/*
 * EL ULTIMO PROYECTO DE CADA USUARIO (v1.89).
 *
 * "Salir" borra el localStorage, pero la autocarga del ultimo federado (que
 * vive en los ajustes del servidor) volvia SIN proyecto: el modelo se veia y
 * la barra de modulos nacia muerta (b.disabled = !nav.project) y la sesion
 * guardada —que esta atada al proyecto— tampoco podia aplicarse. Aqui se
 * recuerda, por usuario, a que proyecto entro por ultima vez; el visor lo
 * pide al terminar una carga que llego sin proyecto. Mejor esfuerzo: si el
 * archivo no se puede escribir (Render reinicia el disco), se pierde el dato,
 * no el visor.
 */
const RUTA_ULT_PROJ = require('path').join(process.env.DATOS_DIR || '.', 'ultimo-proyecto.json');
let ultimoProyecto = {};
try { ultimoProyecto = JSON.parse(require('fs').readFileSync(RUTA_ULT_PROJ, 'utf8')) || {}; } catch (e) {}
const idUsuarioSesion = (req) =>
  String((req.session && (req.session.email || req.session.userId)) || 'anon');

/*
 * LA VERSION DEL VIEWER DE AUTODESK, FIJADA CONTRA LA REALIDAD (v1.91).
 *
 * El visor cargaba "7.*": la ULTIMA 7.x que Autodesk publique. Esa dependencia
 * flotante venia de la primera version y nunca fallo... hasta que Autodesk
 * publico una build cuyo worker de geometria (lmvworker) revienta al abrir su
 * WebSocket ("The subprotocol '[object Object]' is invalid", 2026-09-02, visto
 * en el Diagnostico de carga de Sechura): indice y paneles vivos (HTTP), y la
 * geometria jamas llega. Autodesk recomienda fijar la version en produccion.
 *
 * Como ninguna version "buena" debe adivinarse (un numero inventado que no
 * exista en el CDN dejaria el visor sin arrancar), se resuelve contra la
 * realidad, una vez y con cache:
 *
 *   1. Manda LMV_VERSION (variable de entorno en Render), si esta puesta.
 *   2. Si no: se lee que version sirve HOY "7.*" (la rota), y se sondea hacia
 *      atras la anterior que exista en el CDN. Esa queda fijada y cacheada
 *      30 dias en DATOS_DIR (lmv-version.json).
 *   3. Si todo falla (sin red al arrancar): '7.*', el statu quo.
 *
 * Si Autodesk arregla "7.*" y se quiere volver a lo ultimo: borrar
 * lmv-version.json de DATOS_DIR o fijar LMV_VERSION a mano.
 */
const LMV_BASE = 'https://developer.api.autodesk.com/modelderivative/v2/viewers/';
const RUTA_LMV = require('path').join(process.env.DATOS_DIR || '.', 'lmv-version.json');
let lmvFijada = process.env.LMV_VERSION || null;
let lmvActual = '';

/** Las versiones a sondear, de la mas cercana hacia atras. Pura: se prueba en seco. */
function candidatosLmv(actual) {
  const m = /^7\.(\d+)/.exec(String(actual || ''));
  if (!m) return [];
  const menor = parseInt(m[1], 10);
  const lista = [];
  for (let n = menor - 1; n >= menor - 12 && n >= 0; n--) lista.push('7.' + n);
  return lista;
}

async function resuelveLmv() {
  if (lmvFijada) { console.log('[LMV] fijada por entorno: ' + lmvFijada); return; }
  try {
    const c = JSON.parse(require('fs').readFileSync(RUTA_LMV, 'utf8'));
    if (c && c.version && Date.now() - new Date(c.fecha).getTime() < 30 * 86400000) {
      lmvFijada = c.version; lmvActual = c.actual || '';
      console.log('[LMV] fijada por cache: ' + lmvFijada);
      return;
    }
  } catch (e) {}
  try {
    if (typeof fetch !== 'function') return;
    const r = await fetch(LMV_BASE + '7.*/viewer3D.min.js', { headers: { Range: 'bytes=0-30000' } });
    const m = /LMV_VIEWER_VERSION\s*=\s*["']([0-9.]+)/.exec(await r.text());
    if (!m) { console.warn('[LMV] no se pudo leer la version de 7.*'); return; }
    lmvActual = m[1];
    for (const v of candidatosLmv(lmvActual)) {
      try {
        const h = await fetch(LMV_BASE + v + '/viewer3D.min.js', { headers: { Range: 'bytes=0-0' } });
        if (h.ok || h.status === 206) {
          lmvFijada = v;
          try {
            require('fs').writeFile(RUTA_LMV,
              JSON.stringify({ version: v, actual: lmvActual, fecha: new Date().toISOString() }), () => {});
          } catch (e) {}
          console.log('[LMV] fijada ' + v + ' (la 7.* de hoy es ' + lmvActual + ')');
          return;
        }
      } catch (e) {}
    }
    console.warn('[LMV] ninguna anterior respondio; se queda 7.*');
  } catch (e) { console.warn('[LMV] no se pudo resolver: ' + e.message); }
}
resuelveLmv();

// Sin sesion a proposito: el HTML lo pide al PARSEAR, antes de cualquier login.
app.get('/api/lmv', (req, res) => {
  res.json({ version: lmvFijada || '7.*', actual: lmvActual || null });
});

/*
 * LA BIBLIOTECA DEL VIEWER, SERVIDA POR NOSOTROS Y CON EL ARREGLO PUESTO (v1.92).
 *
 * La fijacion de version (v1.91) descarto la teoria del "release roto":
 * 7.124, que llevaba semanas sirviendo bien, revienta con el MISMO error que
 * 7.*. El worker de geometria de Autodesk (lmvworker) construye su WebSocket
 * pasando un OBJETO donde el navegador exige el subprotocolo (cadena o lista),
 * y algo que se actualiza solo en la maquina del usuario (Edge 153, visto en
 * el diagnostico) dejo de tolerarlo. Ni Autodesk ni el navegador estan en
 * nuestras manos; esta ruta si:
 *
 *   - /lmv/<version>/<archivo> trae el archivo del CDN de Autodesk, lo cachea
 *     en DATOS_DIR/lmv-cache (para siempre: van versionados), y a los WORKERS
 *     (*.js con "worker" en el nombre) les antepone VBIM-WS-SHIM: un
 *     envoltorio del constructor de WebSocket que, si el segundo argumento es
 *     un objeto, extrae protocol/protocols o lo omite. Con argumentos
 *     normales no cambia NADA, asi que el arreglo se desactiva solo el dia
 *     que Autodesk o el navegador corrijan lo suyo.
 *   - Como viewer3D.min.js se carga desde /lmv/..., todos sus recursos
 *     relativos (workers, css, fuentes, wasm, idiomas) caen aqui solos. Los
 *     datos (manifiestos, geometria, tokens) siguen yendo DIRECTOS a
 *     Autodesk: esto solo toca los archivos estaticos de la biblioteca.
 */
const SHIM_WS = "/*VBIM-WS-SHIM v1.92*/;(function(){try{var W=self.WebSocket;if(!W)return;var F=function(u,p){if(p&&typeof p==='object'&&!(p instanceof Array)){var q;try{q=p.protocol||p.protocols;}catch(e){}p=(typeof q==='string'||q instanceof Array)?q:undefined;}return (p===undefined||p===null)?new W(u):new W(u,p);};F.prototype=W.prototype;F.CONNECTING=W.CONNECTING;F.OPEN=W.OPEN;F.CLOSING=W.CLOSING;F.CLOSED=W.CLOSED;self.WebSocket=F;}catch(e){}})();";
const LMV_CACHE_DIR = require('path').join(process.env.DATOS_DIR || '.', 'lmv-cache');
const MIME_LMV = { js: 'application/javascript', css: 'text/css', wasm: 'application/wasm',
  json: 'application/json', png: 'image/png', svg: 'image/svg+xml', gif: 'image/gif',
  woff: 'font/woff', woff2: 'font/woff2', ttf: 'font/ttf', ico: 'image/x-icon', html: 'text/html' };

app.get('/lmv/:ver/*', async (req, res) => {
  const ver = String(req.params.ver || '');
  const ruta = String(req.params[0] || '');
  if (!/^7\.(\d+(\.\d+)*|\*)$/.test(ver) || !ruta || ruta.includes('..')) {
    return res.status(400).send('ruta invalida');
  }
  const fsm = require('fs'), pth = require('path');
  const ext = (ruta.split('.').pop() || '').toLowerCase();
  const tipo = MIME_LMV[ext] || 'application/octet-stream';
  const esWorker = /worker[^\/]*\.js$/i.test(ruta);
  const fichero = pth.join(LMV_CACHE_DIR, ver.replace('*', '_'),
                           ruta.replace(/[^a-zA-Z0-9._\/-]/g, '_'));
  try {
    if (fsm.existsSync(fichero)) {
      res.setHeader('Content-Type', tipo);
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      return fsm.createReadStream(fichero).pipe(res);
    }
  } catch (e) {}
  try {
    if (typeof fetch !== 'function') return res.status(502).send('sin fetch en el servidor');
    const r = await fetch(LMV_BASE + ver + '/' + ruta);
    if (!r.ok) return res.status(r.status).send('CDN: ' + r.status);
    let buf = Buffer.from(await r.arrayBuffer());
    if (esWorker) buf = Buffer.concat([Buffer.from(SHIM_WS + '\n'), buf]);
    try {
      fsm.mkdir(pth.dirname(fichero), { recursive: true },
        () => fsm.writeFile(fichero, buf, () => {}));
    } catch (e) {}
    res.setHeader('Content-Type', tipo);
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.send(buf);
  } catch (e) {
    res.status(502).send('no se pudo traer del CDN: ' + e.message);
  }
});

app.get('/api/ultimo-proyecto', requireAuth, (req, res) => {
  res.json(ultimoProyecto[idUsuarioSesion(req)] || null);
});

app.post('/api/ultimo-proyecto', requireAuth, (req, res) => {
  const b = req.body || {};
  if (b.project) {
    ultimoProyecto[idUsuarioSesion(req)] =
      { hub: b.hub || null, hubName: b.hubName || '', project: String(b.project), name: b.name || '', fecha: new Date().toISOString() };
    try { require('fs').writeFile(RUTA_ULT_PROJ, JSON.stringify(ultimoProyecto), () => {}); } catch (e) {}
  }
  res.json({ ok: true });
});

app.post('/api/incidencias/:proj', requireAuth, async (req, res) => {
  const pid = idIssues(req.params.proj);
  const b = req.body || {};
  if (!b.titulo || !b.subtipo)
    return res.status(400).json({ error: 'faltan-datos' });

  /*
   * LA FECHA DE VENCIMIENTO, VALIDADA AQUI TAMBIEN.
   *
   * El navegador ya avisa, pero esta comprobacion no puede vivir solo alli: un
   * ano de cinco cifras ("20226", que sale de teclear rapido en el campo de
   * fecha) hace que Autodesk conteste "request validation failed" sin decir que
   * campo es, y la incidencia se pierde. Mas vale rechazarla aqui con el motivo
   * claro que mandarla y que vuelva con un error mudo.
   */
  if (b.vence) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(b.vence).trim());
    const anio = m ? +m[1] : 0;
    const hoy = new Date().getFullYear();
    if (!m || anio < hoy - 1 || anio > hoy + 20) {
      return res.status(400).json({
        error: 'fecha-invalida',
        detalle: 'La fecha de vencimiento "' + b.vence + '" no es valida. ' +
                 'Tiene que ser AAAA-MM-DD con el ano de cuatro cifras.',
      });
    }
  }

  /*
   * LA DESCRIPCION ES DEL USUARIO. PUNTO.
   *
   * Hasta ahora se le pegaba detras el bloque de anclaje (`#VBIM{...}`) porque
   * era la UNICA forma de que el visor supiera donde estaba la incidencia: sin
   * chincheta nativa, ese texto era el anclaje. Ahora que la chincheta funciona,
   * ese apano sobra — y ensuciaba lo que el usuario escribio.
   *
   * Asi que se manda LIMPIA y el anclaje solo vuelve si Autodesk rechaza la
   * chincheta, que es el unico caso en que hace falta.
   */
  const descLimpiaUsuario = String(b.descripcion || '').slice(0, TOPE_DESC);
  const descConAncla = recortaDescripcion(b.descripcion || '', pintaAncla(b.ancla));

  /*
   * Se pregunta ANTES de mandar. Con la lista de atributos permitidos, el
   * cuerpo se construye con lo que este proyecto acepta y no con lo que
   * suponemos: es la diferencia entre acertar y seguir probando a ciegas.
   */
  const permisos = await permisosIncidencia(pid, req.session.token);

  const base = {
    title: b.titulo,
    description: descLimpiaUsuario,
    issueSubtypeId: b.subtipo,
    status: b.estado || 'open',
    // CLAVE para que se vea en Autodesk: las incidencias nacen SIN PUBLICAR y
    // entonces solo las ve quien las creo. Publicandolas aparecen para todo el
    // equipo en el modulo de Incidencias.
    published: b.publicar === false ? false : true,
    ...(b.vence ? { dueDate: b.vence } : {}),
    ...(b.inicio ? { startDate: b.inicio } : {}),
    /*
     * Los campos que hacian que la incidencia naciera en BORRADOR.
     *
     * `assignedTo` viaja SIEMPRE acompanado de `assignedToType` (user, company
     * o role): sin el tipo, Autodesk rechaza la peticion entera sin decir cual
     * es el campo que falla.
     */
    ...(b.asignada ? { assignedTo: elegirIdAsignado(b, rolesAprendidos.get(pid)), assignedToType: b.asignadaTipo || 'user' } : {}),
    ...(function () {
      const oo = armaObservadores(b.observadoresSel, b.observadoresDefecto);
      if (!oo.watchers.length && !oo.watcherObjects.length &&
          Array.isArray(b.observadores) && b.observadores.length)
        return { watchers: b.observadores };   // cliente viejo: lista plana
      const r = {};
      if (oo.watchers.length) r.watchers = oo.watchers;
      if (oo.watcherObjects.length) r.watcherObjects = oo.watcherObjects;
      return r;
    })(),
    ...(b.ubicacion ? { locationDetails: String(b.ubicacion).slice(0, 1000) } : {}),
    ...(b.causaRaiz ? { rootCauseId: b.causaRaiz } : {}),
    ...(Array.isArray(b.campos) && b.campos.length ? { customAttributes: b.campos } : {}),
  };

  // Primero se intenta la chincheta nativa. Hoy Autodesk la rechaza, pero el dia
  // que la habilite esto empezara a funcionar solo, sin tocar nada.
  /*
   * LA CHINCHETA, con los dos datos corregidos (ver el comentario del cliente).
   *
   *   urn      -> el del DOCUMENTO (urn:adsk.wipprod:dm.lineage:...), no el de
   *               la traduccion. Era la razon de que ACC no supiera a que
   *               documento pegarla.
   *   position -> la coordenada LOCAL del modelo, no la global del
   *               emplazamiento. Las chinchetas propias de Autodesk viven en el
   *               rango de la caja del modelo; las nuestras iban a 1,7 millones.
   *
   * Si por lo que sea no llega el urn de documento, se prueba con el que haya:
   * mejor intentarlo que no poner chincheta.
   */
  const urnDoc = (b.ancla && (b.ancla.urnDoc || b.ancla.urn)) || '';
  const posPin = (b.ancla && (b.ancla.puntoLocal || b.ancla.punto)) || null;
  /*
   * SIN GUID DE VISTA NO HAY CHINCHETA. Autodesk lo dijo asi:
   * "linked document viewable is mandatory for markups request".
   * Ir sin el es gastar un viaje para que lo rechace; si falta, se avisa y se
   * crea la incidencia sin chincheta, que al menos existe.
   */
  const guidVista = (b.ancla && b.ancla.guid) || '';
  /*
   * DOS VERSIONES DE LA CHINCHETA, y el orden importa.
   *
   * La segunda es EXACTAMENTE la que funciona hoy. La primera le anade
   * `details.viewerState`, que es donde Autodesk guarda la camara y lo que
   * deberia hacer que al pulsar la incidencia te lleve al elemento.
   *
   * Se prueba primero la buena-con-vista; si Autodesk la rechaza —es un campo
   * que no he podido verificar— se cae a la de siempre. En el peor caso nos
   * quedamos como estabamos, con chincheta y sin autoenfoque, que es lo que hay
   * ahora. No se puede perder lo que ya funciona.
   */
  function chincheta(conVista) {
    if (!(b.ancla && urnDoc && !b.ancla.nativa && posPin && guidVista)) return null;
    const det = {
      viewable: { guid: guidVista, is3D: true,
                  name: b.ancla.vista || '3D', viewableId: guidVista },
      position: posPin,
      objectId: b.ancla.dbId,
      externalId: b.ancla.ext || '',
    };
    if (b.ancla.is3D === false) det.viewable.is3D = false;   // v1.336: una incidencia copiada sobre un PLANO (2D) sigue siendo 2D; todo lo demas, 3D como siempre
    if (b.ancla.is3D === false && b.ancla.viewableId) det.viewable.viewableId = b.ancla.viewableId;   // v1.336: la hoja, tal como la nombra Autodesk
    if (conVista && b.ancla.estadoVisor) det.viewerState = b.ancla.estadoVisor;
    return {
      ...base,
      description: descLimpiaUsuario,      // con chincheta, no hace falta anclaje
      linkedDocuments: [{
        type: (b.ancla.tipoPin === 'TwoDRasterPushpin' ? 'TwoDRasterPushpin' : 'TwoDVectorPushpin'),   // v1.336: la de un PDF (raster) se copia como raster; lo demas, como siempre
        urn: urnDoc,
        createdAtVersion: b.ancla.version || 1,
        details: det,
      }],
    };
  }

  const conPinVista = b.ancla && b.ancla.estadoVisor ? chincheta(true) : null;
  const conPin = chincheta(false);

  /*
   * CREAR, GUARDANDO EL CRUDO.
   *
   * Llevabamos dos intentos adivinando por que Autodesk contesta "Bad Request".
   * El problema es que se leia la respuesta con r.json() y, si no era JSON o no
   * traia errors[], nos quedabamos sin nada. Ahora se guarda el TEXTO tal cual
   * llega y el cuerpo exacto que se envio: sin eso no hay forma de saber que
   * campo molesta.
   */
  const intentos = [];

  async function crea(cuerpo, etiqueta) {
    const r = await fetch(`${ISSUES(pid)}/issues`, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + req.session.token,
                 'Content-Type': 'application/json' },
      body: JSON.stringify(cuerpo),
    });
    const crudo = await r.text().catch(() => '');
    let d = {};
    try { d = crudo ? JSON.parse(crudo) : {}; } catch (e) { d = {}; }
    intentos.push({ etiqueta, status: r.status, ok: r.ok,
                    enviado: cuerpo, respuesta: crudo.slice(0, 1200) });
    if (!r.ok) {
      console.error('[INCIDENCIA] ' + etiqueta + ' -> ' + r.status +
                    '\n  enviado: ' + JSON.stringify(cuerpo) +
                    '\n  respuesta: ' + crudo.slice(0, 800));
    }
    return { r, d };
  }

  /*
   * DESCARTE POR ELIMINACION.
   *
   * En vez de mandar un solo cuerpo y rendirse, se prueban variantes cada vez
   * mas simples. La primera que Autodesk acepte nos dice DOS cosas a la vez: la
   * incidencia se crea (que es lo que hace falta hoy) y sabemos exactamente que
   * campo la estaba tumbando, sin tener que adivinarlo entre los dos.
   *
   * El orden va de mas completa a mas basica, para no perder informacion si la
   * primera ya vale.
   */
  function variantes(completo0) {
    /*
     * Si llegamos aqui es que NO hubo chincheta nativa. Solo entonces se pega
     * el anclaje a la descripcion, para que el visor no pierda la ubicacion.
     */
    const completo = { ...completo0, description: descConAncla };
    const v = [];
    // La PRIMERA en probarse es la ajustada a lo que el proyecto declara
    // permitir. Si Autodesk contesta bien a /users/me, casi siempre basta.
    if (permisos && permisos.atributos) {
      /*
       * SE QUITA, NO SE ELIGE. Y aqui estaba mi error de la version anterior.
       *
       * Lo tenia escrito como lista BLANCA: partia de un cuerpo minimo y solo
       * anadia lo que apareciera en permittedAttributes. El problema es que esa
       * lista de Autodesk describe los campos EDITABLES de la incidencia y no
       * incluye ni `published` ni `linkedDocuments`. Resultado: la incidencia se
       * creaba —por eso "ya funciona"— pero SIN PUBLICAR y SIN ENLAZAR al
       * documento. Sin publicar solo la ve quien la crea; sin enlazar no sale en
       * el panel del modelo. Justo lo que estas viendo.
       *
       * Ahora se parte del cuerpo COMPLETO y solo se retira lo que ese
       * vocabulario cubre y el proyecto no permite. Lo que la lista no menciona
       * se queda: no se descarta por desconocido.
       */
      const permitidos = new Set(permisos.atributos);
      const FILTRABLES = ['description', 'status', 'dueDate', 'assignedTo', 'locationDetails'];
      const ajustado = { ...completo };
      const quitados = [];
      for (const k of FILTRABLES) {
        if (ajustado[k] !== undefined && !permitidos.has(k)) { delete ajustado[k]; quitados.push(k); }
      }
      if (permisos.estados && ajustado.status && !permisos.estados.includes(ajustado.status)) {
        delete ajustado.status; quitados.push('status');
      }
      v.push({ etiqueta: 'ajustada a los permisos del proyecto' +
                         (quitados.length ? ' (sin ' + quitados.join(', ') + ')' : ''),
               cuerpo: ajustado });
    }
    v.push({ etiqueta: 'completa', cuerpo: completo });

    /*
     * `published` se retira LO MAS TARDE POSIBLE. Es el campo que decide si la
     * incidencia la ve el equipo o solo su autor: crearla sin el "funciona"
     * pero deja algo que nadie mas encuentra, que es peor que un error visible.
     */
    const sinFecha = { ...completo };
    delete sinFecha.dueDate;
    v.push({ etiqueta: 'sin "dueDate"', cuerpo: sinFecha });

    /*
     * SIN LOS CAMPOS DE LA PLANTILLA. Un atributo que no esta asignado a ese
     * subtipo —o una causa principal que no es de este proyecto— tumba la
     * peticion entera con "request validation failed", y ningun peldano de
     * abajo los quitaba: la escalera llegaba a la minima y la incidencia nacia
     * sin responsable, sin observadores y sin publicar. Se prueba aqui sin
     * ellos, conservando todo lo demas; si sale por este peldano, el visor lo
     * dice y la incidencia queda, como mucho, en borrador por lo que falte.
     */
    if (sinFecha.customAttributes || sinFecha.rootCauseId) {
      const sinCampos = { ...sinFecha };
      delete sinCampos.customAttributes;
      delete sinCampos.rootCauseId;
      v.push({ etiqueta: 'sin "dueDate" ni campos de plantilla ni causa principal',
               cuerpo: sinCampos });
    }

    const sinPublicar = { ...sinFecha };
    delete sinPublicar.published;
    v.push({ etiqueta: 'sin "dueDate" ni "published"', cuerpo: sinPublicar });

    const sinEstado = { ...sinFecha };
    delete sinEstado.status;
    v.push({ etiqueta: 'solo titulo, descripcion y subtipo', cuerpo: sinEstado });

    v.push({ etiqueta: 'minima (titulo + subtipo)',
             cuerpo: { title: completo.title, issueSubtypeId: completo.issueSubtypeId } });
    return v;
  }

  try {
    let pin = false, out = null, comoSalio = '', pinFallo = null;

    /*
     * CREA CON REINTENTO DIRIGIDO (v1.95).
     *
     * Antes el reintento —quitar exactamente el campo que Autodesk nombra en
     * el error— solo corria en la escalera final. Pero el rechazo tipico es el
     * ROL en assignedTo, y eso tumbaba los DOS primeros peldanos, que son los
     * unicos que llevan chincheta: la incidencia acababa sin pushpin aunque la
     * posicion fuera correcta (linkedDocuments: [] en la #10622). Ahora la
     * chincheta usa el mismo reintento: si el rol no cuela, se quita SOLO el
     * assignedTo y se conserva el linkedDocuments. La chincheta deja de ser
     * rehen del responsable.
     */
    const creaConReintento = async (cuerpo, etiqueta) => {
      const cV = cuerpo.status ? cuerpo : { ...cuerpo, status: 'open' };
      let r = await crea(cV, etiqueta);
      if (!r.r.ok && r.r.status === 400) {
        const quitar = camposSenalados(r.d, cV);
        if (quitar.length) {
          const c2 = { ...cV };
          for (const k of quitar) delete c2[k];
          r = await crea(c2, etiqueta + ' — sin ' + quitar.join(', ') +
                         ' (Autodesk los rechazo por nombre)');
          if (r.r.ok) r.__etiqueta = etiqueta + ' — sin ' + quitar.join(', ') +
                                     ' (Autodesk los rechazo por nombre)';
        }
      }
      return r;
    };

    if (!conPin && b.ancla && !b.ancla.nativa) {
      pinFallo = !guidVista
        ? 'el visor no pudo leer el identificador de la vista (guid) del modelo'
        : 'faltan datos del anclaje';
    }
    if (conPinVista) {
      out = await creaConReintento(conPinVista, 'con chincheta y vista guardada');
      if (out.r.ok) { pin = true; comoSalio = out.__etiqueta || 'con chincheta y vista guardada'; }
      else {
        console.warn('[INCIDENCIA] la vista guardada no fue admitida (HTTP ' +
                     out.r.status + '); se reintenta con la chincheta de siempre.');
      }
    }
    if ((!out || !out.r.ok) && conPin) {
      out = await creaConReintento(conPin, 'con chincheta nativa');
      if (out.r.ok) { pin = true; comoSalio = out.__etiqueta || 'con chincheta nativa'; }
      else {
        /*
         * POR QUE NO HAY CHINCHETA. Se guarda el motivo aunque despues la
         * incidencia se cree bien sin ella: es la diferencia entre "sale en el
         * panel del visor de Autodesk" y "solo sale en el modulo de
         * Incidencias", y hasta ahora el usuario no tenia forma de saberlo.
         */
        const dd = out.d || {};
        const ee = Array.isArray(dd.errors) ? dd.errors : [];
        pinFallo = 'HTTP ' + out.r.status + ': ' +
          (ee.map(x => x.detail || x.title).filter(Boolean).join(' | ') ||
           dd.detail || dd.title || 'sin detalle');
        console.warn('[INCIDENCIA] Autodesk rechazo la chincheta -> ' + pinFallo);
      }
    }
    if (!out || !out.r.ok) {
      for (const v of variantes(base)) {
        /*
         * STATUS SIEMPRE (v1.89). El esquema de IREN Sur exige 'status' en el
         * cuerpo y las variantes finales lo quitaban: ni la minima (titulo +
         * subtipo) pasaba. 'status' esta en los permisos de todos los
         * proyectos vistos y 'open' es lo que ya mandaba la completa, asi que
         * se garantiza en TODAS las variantes.
         */
        let etiq = v.etiqueta;
        const cuerpoV = v.cuerpo.status ? v.cuerpo : { ...v.cuerpo, status: 'open' };
        out = await crea(cuerpoV, etiq);
        /*
         * REINTENTO DIRIGIDO (v1.89). Cuando Autodesk rechaza, muchas veces
         * NOMBRA al culpable ("assignedTo must be a valid autodesk ID", caso
         * real de IREN: el id de empresa no le vale al validador). La
         * escalera a ciegas no siempre tiene un peldano que quite JUSTO ese
         * campo y conserve el resto; aqui se quita exactamente lo senalado y
         * se reintenta UNA vez, conservando todo lo demas. Que campos se
         * senalaron sale en camposSenalados(), que solo mira los MENSAJES del
         * error (no el eco del cuerpo, que nombra a todos).
         */
        if (!out.r.ok && out.r.status === 400) {
          const quitar = camposSenalados(out.d, cuerpoV);
          if (quitar.length) {
            const c2 = { ...cuerpoV };
            for (const k of quitar) delete c2[k];
            etiq = v.etiqueta + ' — sin ' + quitar.join(', ') + ' (Autodesk los rechazo por nombre)';
            out = await crea(c2, etiq);
          }
        }
        if (out.r.ok) { comoSalio = etiq; break; }
        /*
         * Un 401/403 no se arregla quitando campos: es permiso o sesion. Pero
         * solo se abandona si es la PRIMERA variante: si una intermedia da 403
         * por un campo concreto (p. ej. no puedes asignar), las siguientes
         * —que ya no lo llevan— si pueden pasar. Antes se cortaba la escalera y
         * se perdia la incidencia por nada.
         */
        if ((out.r.status === 401 || out.r.status === 403) && v === variantes(base)[0]) break;
      }
    }

    ultimoIntentoInc.set(String(req.params.proj), {
      fecha: new Date().toISOString(), subtipo: b.subtipo || '',
      urnDocEnviado: urnDoc, posEnviada: posPin, permisos, intentos,
    });

    if (out.r.ok && comoSalio && comoSalio !== 'completa' && comoSalio !== 'con chincheta nativa') {
      console.warn('[INCIDENCIA] creada como "' + comoSalio +
                   '": el proyecto de Autodesk no admite algun campo de los que se quitaron.');
    }

    if (!out.r.ok) {
      const d = out.d || {};
      /*
       * Autodesk reparte el motivo en sitios distintos segun el error: a veces
       * en errors[].detail, a veces en errors[].title, y en los de validacion
       * el campo culpable viene en errors[].source.pointer. Se juntan todos:
       * un "request validation failed" a secas no le sirve a nadie.
       */
      const errs = Array.isArray(d.errors) ? d.errors : [];
      const detalle = errs.map(x => {
        const campo = (x.source && (x.source.pointer || x.source.parameter)) || '';
        return (campo ? campo.replace(/^\//, '') + ': ' : '') +
               (x.detail || x.title || JSON.stringify(x));
      }).join(' | ') || null;
      return res.status(out.r.status).json({
        error: d.detail || d.title || 'rechazada',
        detalle,
        // Todo lo que se probo, con lo enviado y lo devuelto tal cual, mas lo
        // que el proyecto dice permitir. Es lo que hay que mirar cuando el
        // mensaje de Autodesk no dice nada util.
        intentos, permisos,
      });
    }
    /*
     * Se devuelve como quedo DE VERDAD segun Autodesk, no lo que pedimos: si
     * nacio sin publicar o sin enlace al documento, el visor tiene que decirlo
     * en vez de dar por bueno un "creada" que luego no aparece en ninguna parte.
     */
    /*
     * El contexto del visor NO se guarda en Autodesk, ni en la descripcion ni
     * como comentario. Erick lo dijo claro: en una incidencia que va a
     * auditoria no pinta nada que el visor cuente que camara tenia puesta.
     */
    const publicada = out.d.published !== false;
    const enlazada = Array.isArray(out.d.linkedDocuments) && out.d.linkedDocuments.length > 0;
    /*
     * EL ESTADO REAL. Cuando falta un campo que la plantilla exige, Autodesk NO
     * rechaza: crea la incidencia en BORRADOR y devuelve 200. Devolviendo su
     * `status` tal cual, el visor puede decirlo en vez de cantar victoria.
     * Es la unica deteccion FIABLE de "faltaba algo obligatorio": no depende de
     * que la API publique cuales son.
     */
    /*
     * MINIATURA (v1.98): se guarda del lado del visor y se intenta en Forma,
     * instrumentado. Nunca bloquea ni cambia la respuesta de creacion.
     */
    if (b.miniatura && out.d && out.d.id) {
      try { guardaMiniatura(pid, out.d.id, b.miniatura); } catch (e) {}
      subeMiniaturaAForma(req.session.token, pid, out.d.id, b.miniatura, b.hub)
        .catch(() => {});
    }
    res.json({ ok: true, id: out.d.id, num: out.d.displayId, pinNativo: pin,
               estado: out.d.status || '', publicada, enlazada, pinFallo,
               // Si se intento la vista guardada, el visor lo dice en pantalla.
               intentoVista: !!conPinVista,
               // Todo lo que se probo, tambien cuando SALIO BIEN: es la unica
               // forma de saber por que no hubo chincheta.
               intentos,
               comoSalio: comoSalio || 'completa',
               // Si hubo que simplificar, el visor lo dice en pantalla.
               ajustada: !!(comoSalio && comoSalio !== 'completa' &&
                            comoSalio !== 'con chincheta nativa') });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

/*
 * v1.277 — TRASPASO DE INCIDENCIAS (a pedido: "la persona X crea 30
 * incidencias y en un mes deja el proyecto"). Autodesk NO deja cambiar el
 * CREADOR (createdBy es de solo lectura; ownerId "no aplicable"). Lo que si
 * deja, y resuelve el fondo: reasignar (assignedTo), sumar al reemplazo como
 * observador y dejar constancia en un comentario. Solo el administrador.
 */
/*
 * v1.278 — TODAS las incidencias del proyecto, en breve, para el traspaso. El
 * panel del visor lee las 400 mas recientes (de ahi "400 de 400"), y el
 * traspaso necesita a TODOS los que alguna vez crearon o tienen asignadas.
 */
/* ----------------------------------------------------------------------------
 * v1.330 — COPIAR INCIDENCIAS DESDE OTRA NUBE (la del contratista) A LA CONTRACTUAL.
 * Aqui solo se LEE: la incidencia en crudo con sus comentarios, y el documento
 * equivalente en el destino (mismo nombre de archivo). La COPIA se crea en el
 * navegador con la ruta de siempre (POST /api/incidencias/:proj), la misma que
 * usa "Nueva incidencia": no se toca nada de lo que hace llegar la chincheta y
 * la vista a Forma. Solo el administrador.
 */
app.get('/api/incidencias/:proj/crudo/:id', requireAuth, async (req, res) => {
  if (!(req.session && req.session.admin)) return res.status(403).json({ error: 'solo-admin' });
  const pid = idIssues(req.params.proj), id = encodeURIComponent(req.params.id);
  try {
    const issue = await apsFetch(`${ISSUES(pid)}/issues/${id}`, req.session.token);
    let comentarios = [];
    try {
      const c = await apsFetch(`${ISSUES(pid)}/issues/${id}/comments?limit=100`, req.session.token);
      comentarios = (c.results || []).map(x => ({ texto: x.body || '', por: x.createdBy || '', cuando: x.createdAt || '' }));
    } catch (e) {}
    res.json({ issue, comentarios });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

/*
 * v1.344 — LA MINIATURA DE LA INCIDENCIA DE ORIGEN, para la copia. Se lee su "snapshotUrn" y se baja por
 * la direccion firmada de Autodesk (el mismo camino que la descarga de archivos); vuelve como data-url y
 * la copia la manda en "miniatura", igual que "Nueva incidencia" (guardaMiniatura + subeMiniaturaAForma).
 */
function urnObjeto(urn) { const m = /^urn:adsk\.objects:os\.object:([^/]+)\/(.+)$/.exec(String(urn || '')); return m ? { bucket: m[1], objeto: m[2] } : null; }
app.get('/api/incidencias/:proj/miniatura-origen/:id', requireAuth, async (req, res) => {
  if (!(req.session && req.session.admin)) return res.status(403).json({ error: 'solo-admin' });
  const pid = idIssues(req.params.proj), id = encodeURIComponent(req.params.id);
  try {
    const issue = await apsFetch(`${ISSUES(pid)}/issues/${id}`, req.session.token);
    const ob = urnObjeto(issue && issue.snapshotUrn);
    if (!ob) return res.json({ miniatura: null, motivo: 'sin-miniatura' });
    const f = await apsFetch(`${API_BASE}/oss/v2/buckets/${ob.bucket}/objects/${encodeURIComponent(ob.objeto)}/signeds3download`, req.session.token);
    if (!f || !f.url) return res.json({ miniatura: null, motivo: 'sin-direccion-firmada' });
    const r = await fetch(f.url);
    if (!r.ok) return res.json({ miniatura: null, motivo: 'descarga ' + r.status });
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length > 4 * 1024 * 1024) return res.json({ miniatura: null, motivo: 'demasiado grande' });
    const tipo = (r.headers.get('content-type') || '').startsWith('image/') ? r.headers.get('content-type') : (buf[0] === 0x89 ? 'image/png' : 'image/jpeg');
    res.json({ miniatura: 'data:' + tipo + ';base64,' + buf.toString('base64') });
  } catch (e) { res.json({ miniatura: null, motivo: e.message }); }
});

/** El documento de destino con el MISMO nombre de archivo. Pura: elige entre las versiones que dio la busqueda. */
function eligeDocDestino(versiones, nombre) {
  const n = String(nombre || '').trim().toLowerCase();
  const porItem = new Map();
  for (const v of versiones || []) {
    const a = (v && v.attributes) || {};
    if (String(a.displayName || a.name || '').trim().toLowerCase() !== n) continue;
    const item = (((v.relationships || {}).item || {}).data || {}).id;
    if (!item) continue;
    const prev = porItem.get(item);
    if (!prev || (a.versionNumber || 0) > (prev.version || 0)) porItem.set(item, { lineage: item, versionUrn: v.id, version: a.versionNumber || 1 });
  }
  const lista = [...porItem.values()];
  return { doc: lista[0] || null, candidatos: lista.length };
}

app.post('/api/copia-incidencias/documentos', requireAuth, async (req, res) => {
  if (!(req.session && req.session.admin)) return res.status(403).json({ error: 'solo-admin' });
  const b = req.body || {}, t = req.session.token;
  const dm = (p) => (/^b\./.test(String(p || '')) ? String(p) : 'b.' + String(p || ''));
  let raiz = null;
  try {
    const top = await apsFetch(`${API_BASE}/project/v1/hubs/${encodeURIComponent(b.hubDestino)}/projects/${encodeURIComponent(dm(b.destino))}/topFolders`, t);
    const fs0 = top.data || [];
    const pf = fs0.find(x => /project files|archivos de proyecto/i.test(((x.attributes || {}).name || (x.attributes || {}).displayName || ''))) || fs0[0];
    raiz = pf ? pf.id : null;
  } catch (e) { return res.status(500).json({ error: 'No se pudo leer la carpeta raiz del destino: ' + e.message }); }
  const out = [];
  for (const lin of (Array.isArray(b.lineages) ? b.lineages : []).slice(0, 150)) {
    const r = { lineage: lin };
    try {
      const it = await apsFetch(`${API_BASE}/data/v1/projects/${encodeURIComponent(dm(b.origen))}/items/${encodeURIComponent(lin)}`, t);
      r.nombre = (((it || {}).data || {}).attributes || {}).displayName || '';
      if (r.nombre && raiz) {
        const s = await apsFetch(`${API_BASE}/data/v1/projects/${encodeURIComponent(dm(b.destino))}/folders/${encodeURIComponent(raiz)}/search?filter[attributes.displayName]=${encodeURIComponent(r.nombre)}`, t);
        const e = eligeDocDestino((s.data || []).concat((s.included || []).filter(x => x.type === 'versions')), r.nombre);
        r.destino = e.doc; r.candidatos = e.candidatos;
      }
    } catch (e) { r.error = e.message; }
    out.push(r);
  }
  res.json({ documentos: out });
});

/* ----------------------------------------------------------------------------
 * v1.330 — PORTAL DE PROYECTOS. Dashboards, avance y mapa SIN licencia de Forma:
 * se arma con lo que ya guardan los informes automaticos (una instantanea fechada
 * por corrida), asi que no llama a Autodesk y la trazabilidad es el historico de
 * esas corridas. Lo ve cualquiera con sesion del visor, visitantes incluidos.
 */
/** Las incidencias SIN CERRAR (todo menos "Cerrada"). Pura. */
function portalAbiertas(porEstado) {
  let n = 0;
  for (const [k, v] of Object.entries(porEstado || {})) if (!/clos|cerrad|void|anulad/i.test(k)) n += Number(v) || 0;
  return n;
}
/** Pura: de las corridas (de la mas vieja a la mas nueva) a un tablero por proyecto. */
function portalDeCorridas(corridas) {
  const por = new Map();
  for (const d of corridas || []) {
    for (const p of (d && d.proyectos) || []) {
      if (!p || !p.resumen || p.error) continue;
      const k = p.id || p.nombre;
      const r = p.resumen, docs = r.docs || {}, inc = r.incid || {}, fl = r.flujos || {};
      const punto = { fecha: d.fecha || '', hora: d.hora || '', docs: docs.total || 0, aprobados: docs.aprobados || 0,
        // v1.410: "abiertas" = el estado "Abierta" de Forma (antes: todo lo no cerrado, con borradores y pendientes)
        incid: inc.total || 0, abiertas: Number((inc.porEstado || {}).Abierto) || 0, sinCerrar: portalAbiertas(inc.porEstado), vencidas: inc.vencidas || 0,
        incViejo: !!(inc.total && inc.estados !== 'forma'),   // (una corrida anterior a la v1.410: "abiertas" con borradores)
        flujos: fl.total || 0, flujosVencidos: fl.vencidos || 0,
        // v1.334: los repartos de ESA instantanea, para que un clic en una fecha muestre todo el tablero de ese dia
        rep: { docsPorEstado: docs.porEstado || {}, docsPorCarpeta: docs.porCarpeta || {}, flujosPorEstado: fl.porEstado || {}, flujosPorPlantilla: fl.porPlantilla || {},
               incPorEstado: inc.porEstado || {}, incPorCriticidad: inc.porCriticidad || {}, criterio: inc.criterio || '' } };
      const x = por.get(k) || { id: p.id || '', nombre: p.nombre || k, hub: p.hub || '', serie: [] };
      x.nombre = p.nombre || x.nombre; x.hub = p.hub || x.hub;
      x.ultimo = { fecha: d.fecha || '', hora: d.hora || '', veredicto: p.veredicto || '',
        docsPorEstado: docs.porEstado || {}, incPorEstado: inc.porEstado || {}, incPorCriticidad: inc.porCriticidad || {},
        criterio: inc.criterio || '', flujosPorEstado: fl.porEstado || {}, docsPorCarpeta: docs.porCarpeta || {},
        flujosPorPlantilla: fl.porPlantilla || {}, serieNeta: Array.isArray(inc.serieNeta) ? inc.serieNeta : [] };   // v1.332: lo de los modulos Documentacion y Flujos/incidencias
      x.serie.push(punto);
      por.set(k, x);
    }
  }
  return [...por.values()].map(x => Object.assign(x, { actual: x.serie[x.serie.length - 1] }))
    .sort((a, b) => String(a.nombre).localeCompare(String(b.nombre)));
}
// v1.334: los proyectos que se pueden extraer (todas las nubes), para elegir desde el portal. Con sesion de miembro/admin.
/*
 * v1.348 — EL PLAN DE LA CURVA S (total y fecha fin del PEB, hitos KD/SC, total de la Curva 2), POR PROYECTO,
 * EN EL SERVIDOR. El visor lo guarda aqui al escribirlo (y en su navegador, como siempre); el portal lo lee.
 */
const CS_PLANES_ARCH = path.join(RAIZ_DATOS, 'cs-planes.json');
/** Valida y limpia un plan. Pura. */
function csPlanLimpio(b) {
  const fecha = (v) => { const t = String(v == null ? '' : v).trim(); return /^\d{4}-\d{2}-\d{2}$/.test(t) ? t : ''; };
  const num = (v) => { const t = String(v == null ? '' : v).trim(); return /^\d{1,7}$/.test(t) ? t : ''; };
  const p = (b && b.plan) || {};
  const hitos = (Array.isArray(b && b.hitos) ? b.hitos : []).slice(0, 10).map(h => ({ c: String((h && h.c) || '').slice(0, 60), f: fecha(h && h.f) }));
  return { plan: { total: num(p.total), fin: fecha(p.fin) }, hitos, tot2: num(b && b.tot2) };
}
app.get('/api/cs-plan', requirePortal, (req, res) => {
  res.json({ planes: leeJsonSeguro(CS_PLANES_ARCH, {}) || {} });
});
app.post('/api/cs-plan/:llave', requireAuth, express.json({ limit: '32kb' }), (req, res) => {
  if (!puedeEscribir(req)) return res.status(403).json({ error: 'solo-miembros' });
  const llave = String(req.params.llave || '').replace(/[^\w.:|-]/g, '').slice(0, 120);
  if (!llave) return res.status(400).json({ error: 'llave' });
  const todos = leeJsonSeguro(CS_PLANES_ARCH, {}) || {};
  todos[llave] = Object.assign(csPlanLimpio(req.body), { quien: quienEs(req), cuando: new Date().toISOString() });
  try { guardaJson(CS_PLANES_ARCH, todos); try { respaldo.marca(CS_PLANES_ARCH); } catch (e) {} }
  catch (e) { return res.status(500).json({ error: e.message }); }
  res.json({ ok: true, plan: todos[llave] });
});

/*
 * v1.350 — "AVANCE DE MODELADO": LA CURVA S DE LO MODELADO, POR VERSION DEL MODELO.
 * El visor ya suma lo que hay en cada version (su indice: recuento, area, longitud y volumen por
 * categoria). Cada "foto" se guarda aqui con la FECHA de esa version en Forma (Data Management),
 * y la meta (total esperado, fecha fin, hitos) la pone el usuario, como el plan de la Curva S.
 */
const AVANCE_ARCH = path.join(RAIZ_DATOS, 'avance-modelado.json');
function avLee() { const d = leeJsonSeguro(AVANCE_ARCH, null); return d && Array.isArray(d.fotos) ? d : { fotos: [], metas: {} }; }
function avGuarda(d) { guardaJson(AVANCE_ARCH, d); try { respaldo.marca(AVANCE_ARCH); } catch (e) {} }
/** Limpia una foto pedida por el visor. Pura. */
function avFotoLimpia(b) {
  const t = (v, n) => String(v == null ? '' : v).slice(0, n || 300);
  const cats = {};
  for (const [k, v] of Object.entries((b && b.cats) || {}).slice(0, 400)) {
    const c = String(k).slice(0, 120), o = v || {};
    cats[c] = { n: Math.max(0, Math.round(+o.n || 0)), area: +o.area || 0, longitud: +o.longitud || 0, volumen: +o.volumen || 0 };
  }
  const version = Math.max(0, parseInt(b && b.version, 10) || 0);
  if (!t(b && b.proyecto) || !t(b && b.modelo) || !Object.keys(cats).length) return null;
  return { proyecto: t(b.proyecto, 120), modelo: t(b.modelo, 200), lineage: t(b.lineage, 300), versionId: t(b.versionId, 300), version, cats };
}
/** Pone (o reemplaza) la foto de esa version. Pura sobre los datos. */
function avPone(datos, foto, fecha, quien, ahora) {
  const mismo = (f) => f.proyecto === foto.proyecto && f.modelo === foto.modelo && (foto.versionId ? f.versionId === foto.versionId : f.version === foto.version);
  const i = datos.fotos.findIndex(mismo);
  const nueva = Object.assign({}, foto, { fecha, quien, cuando: ahora });
  if (i >= 0) datos.fotos[i] = nueva; else datos.fotos.push(nueva);
  datos.fotos = datos.fotos.slice(-5000);
  return nueva;
}
app.get('/api/avance', requirePortal, (req, res) => {
  const pr = String((req.query && req.query.proyecto) || ''), d = avLee();
  res.json({ fotos: d.fotos.filter(f => !pr || f.proyecto === pr), metas: Object.fromEntries(Object.entries(d.metas || {}).filter(([k]) => !pr || k.startsWith(pr + '|'))), puedeEditar: puedeEscribir(req) });
});
app.post('/api/avance/foto', requireAuth, express.json({ limit: '2mb' }), async (req, res) => {
  if (!puedeEscribir(req)) return res.status(403).json({ error: 'solo-miembros' });
  const foto = avFotoLimpia(req.body);
  if (!foto) return res.status(400).json({ error: 'falta el proyecto, el modelo o las categorias' });
  let fecha = /^\d{4}-\d{2}-\d{2}$/.test(String((req.body && req.body.fecha) || '')) ? req.body.fecha : '';
  if (!fecha && foto.versionId) {
    try {
      const v = await apsFetch(`${API_BASE}/data/v1/projects/${encodeURIComponent(foto.proyecto)}/versions/${encodeURIComponent(foto.versionId)}`, req.session.token);
      fecha = String((v && v.data && v.data.attributes && (v.data.attributes.createTime || v.data.attributes.lastModifiedTime)) || '').slice(0, 10);
    } catch (e) {}
  }
  if (!fecha) fecha = new Date().toISOString().slice(0, 10);
  const d = avLee(), nueva = avPone(d, foto, fecha, quienEs(req), new Date().toISOString());
  avGuarda(d);
  res.json({ ok: true, foto: nueva });
});
app.post('/api/avance/meta/:proyecto', requireAuth, express.json({ limit: '32kb' }), (req, res) => {
  if (!puedeEscribir(req)) return res.status(403).json({ error: 'solo-miembros' });
  const b = req.body || {}, llave = String(req.params.proyecto || '').slice(0, 120) + '|' + String(b.modelo || '').slice(0, 200) + '|' + String(b.medida || 'n').slice(0, 10) + '|' + String(b.cat || '').slice(0, 120);
  const d = avLee();
  d.metas = d.metas || {};
  d.metas[llave] = Object.assign(csPlanLimpio({ plan: { total: b.total, fin: b.fin }, hitos: b.hitos, tot2: '' }), { quien: quienEs(req), cuando: new Date().toISOString() });
  avGuarda(d);
  res.json({ ok: true, meta: d.metas[llave], llave });
});
app.get('/api/avance/versiones', requirePortal, async (req, res) => {
  const pr = String((req.query && req.query.proyecto) || ''), lin = String((req.query && req.query.lineage) || '');
  if (!pr || !lin) return res.status(400).json({ error: 'falta el proyecto o el lineage' });
  try {
    const j = await apsFetchAll(`${API_BASE}/data/v1/projects/${encodeURIComponent(pr)}/items/${encodeURIComponent(lin)}/versions`, req.session.token);
    const lista = (Array.isArray(j) ? j : (j && j.data) || []).map(v => ({ id: v.id, version: (v.attributes || {}).versionNumber || 0, nombre: (v.attributes || {}).displayName || (v.attributes || {}).name || '',
      fecha: String((v.attributes || {}).createTime || '').slice(0, 10), urn: (((v.relationships || {}).derivatives || {}).data || {}).id || '' })).filter(v => v.version).sort((a, b) => a.version - b.version);
    res.json({ versiones: lista });
  } catch (e) { res.status(502).json({ error: sinTokens(e.message || e) }); }
});

/*
 * v1.359 — LAS APIS DE "MODELOS DEO - ESTUDIOS".
 * - los modelos de un proyecto (RVT, NWD, IFC) salen del analisis guardado del portal (el censo de
 *   documentos ya hecho), sin volver a leer Forma;
 * - extraer los parametros de un modelo lo lanza el ADMINISTRADOR (como el analisis): el servidor lee la
 *   traduccion del modelo por paginas y guarda un RESUMEN (extractor-modelos.js); todos lo ven.
 */
const MODELOS_DIR = path.join(RAIZ_DATOS, 'modelos');
// v1.374: los temporales de SQLite (ordenaciones del llenado, del inventario) van al disco de datos, no a /tmp (en Render /tmp tiene 2 GB)
if (!process.env.SQLITE_TMPDIR) { try { fs.mkdirSync(path.join(MODELOS_DIR, 'tmp'), { recursive: true }); process.env.SQLITE_TMPDIR = path.join(MODELOS_DIR, 'tmp'); } catch (e) {} }
const RX_MODELO = /\.(rvt|nwd|nwc|ifc)$/i;
const mdRuta = (pid, k) => path.join(MODELOS_DIR, String(pid).replace(/[^\w.-]/g, '_') + '__' + crypto.createHash('sha1').update(String(k)).digest('hex').slice(0, 16) + '.json');
/** Los modelos de un proyecto (de las filas del censo). Pura. */
function modelosDeFilas(filas) {
  const vistos = new Map();
  for (const f of filas || []) {
    if (!RX_MODELO.test(String(f.nombre || ''))) continue;
    const k = f.k || f.nombre;
    const prev = vistos.get(k);
    const ver = f.version || f.nVer || 0;   // v1.362: el censo de Forma la llama nVer
    if (!prev || ver > (prev.version || 0)) vistos.set(k, { k, nombre: f.nombre, ruta: f.ruta || '', version: ver, tipUrn: f.tipUrn || '', fUlt: String(f.fUlt || '').slice(0, 10), formato: (RX_MODELO.exec(f.nombre) || [])[1].toUpperCase() });
  }
  return [...vistos.values()].sort((a, b) => a.formato.localeCompare(b.formato) || a.nombre.localeCompare(b.nombre));
}
/*
 * v1.360 — DIRECTO SOBRE AUTODESK FORMA, CON LA CUENTA DE QUIEN ENTRA (a pedido: a este portal se entra solo
 * con la licencia de Autodesk Forma). Los proyectos son los de SU cuenta; los modelos se leen de Forma con el
 * MISMO censo del visor (/api/docforma/documentos-todo, su cache de 10 min y su completitud); y la extraccion
 * la puede lanzar cualquier miembro o el administrador, con SU cuenta (Autodesk decide si tiene acceso).
 */
const modeloPermitido = (req) => !!(req.session && (req.session.admin || (typeof puedeEscribir === 'function' && puedeEscribir(req))));
app.get('/api/modelos/proyectos', requirePortal, async (req, res) => {
  try {
    const r = await proyectosDeTodasLasNubes(req.session.token, { errores: [] });
    res.json({ proyectos: (r.proys || []).map(p => ({ id: p.id, nombre: p.nombre || p.name || p.id, hub: p.hub, nube: ((r.hubs || []).find(h => h.id === p.hub) || {}).nombre || '' })),
               puedeExtraer: modeloPermitido(req) });
  } catch (e) { res.status(500).json({ error: sinTokens(e.message || String(e)) }); }
});
/** Los modelos de un censo de Forma (el del visor) y lo ya extraido de cada uno. */
app.get('/api/modelos/censo/:id', requirePortal, (req, res) => {
  const j = censosForma.get(String(req.params.id || ''));
  if (!j) return res.status(404).json({ error: 'ese censo ya no existe: vuelve a elegir el proyecto' });
  if (j.estado !== 'listo') return res.json({ estado: j.estado, carpetas: j.carpetas || 0, archivos: j.archivos || 0, error: j.error ? sinTokens(j.error) : '' });
  const pid = String((req.query && req.query.pid) || '');
  const lista = modelosDeFilas(j.filas);
  for (const m of lista) { const e = leeJsonSeguro(mdRuta(pid, m.k), null); if (e) m.extraido = { fecha: e.fecha, quien: e.quien, version: e.versionLeida, elementos: e.elementos, completo: !!(e.completitud && e.completitud.completo) }; }
  // v1.361: el "Conteo de archivos" y las "Carpetas" de la portada del visor (su misma funcion: desgloseCarpetas)
  let desglose = null; try { desglose = desgloseCarpetas(j.filas || [], j.urnPorRuta || {}); } catch (e) {}   // v1.371: con el urn de cada carpeta ("Abrir en Forma")
  // v1.370: el conteo queda GUARDADO (como el analisis del portal de proyectos): la proxima vez se abre al instante
  let guardado = null;
  if (req.query && req.query.guardar === '1') guardado = moGuardaConteo(req, j, pid, lista, desglose);
  res.json({ estado: 'listo', modelos: lista, archivos: (j.filas || []).length, incompleto: !!j.incompleto, noLeidas: (j.noLeidas || []).length, puedeExtraer: modeloPermitido(req), desglose, guardado });
});
/*
 * v1.370 — EL CONTEO DE ARCHIVOS, GUARDADO. Antes, cada vez que se entraba a un proyecto se volvia a leer Forma
 * entera (minutos en un proyecto grande). Ahora el censo leido por un MIEMBRO o el ADMINISTRADOR se guarda por
 * proyecto (modelos/conteo-<proyecto>.json, al respaldo) y se abre al instante; "Actualizar conteo" lo vuelve
 * a leer. Lo de un visitante se muestra pero no se guarda (su cuenta puede ver menos carpetas). Como en el
 * portal de proyectos, una lectura INCOMPLETA no pisa un conteo completo.
 */
const moConteoRuta = (pid) => path.join(MODELOS_DIR, 'conteo-' + String(pid).replace(/[^\w.-]/g, '_') + '.json');
/** Los modelos guardados, con lo ya extraido de cada uno (al dia: se mira al leer). */
function moConExtraido(pid, lista) {
  return (lista || []).map(m0 => { const m = Object.assign({}, m0); delete m.extraido; const e = leeJsonSeguro(mdRuta(pid, m.k), null);
    if (e) m.extraido = { fecha: e.fecha, quien: e.quien, version: e.versionLeida, elementos: e.elementos, completo: !!(e.completitud && e.completitud.completo) }; return m; });
}
function moGuardaConteo(req, j, pid, lista, desglose) {
  if (!pid || !modeloPermitido(req)) return { ok: false, motivo: 'Este conteo no se guardo: lo guardan los miembros y el administrador.' };
  return moConteoGuarda(pid, j, lista, desglose, quienEs(req));
}
/**
 * v1.463: guardar el conteo de un proyecto (lo de siempre de moGuardaConteo, sin la sesion): tambien lo usa la actualizacion
 * automatica del portal de proyectos, con su misma lectura de Forma (fgAnaliza). por: quien o que lo guarda.
 */
function moConteoGuarda(pid, j, lista, desglose, por) {
  if (!pid) return { ok: false, motivo: 'Este conteo no se guardo: falta el proyecto.' };
  // el censo debe ser de ESE proyecto (uno solo), no de otro
  const ps = j.proys || [];
  if (ps.length !== 1 || String(ps[0].id) !== pid) return { ok: false, motivo: 'Este conteo no se guardo: no corresponde a un solo proyecto.' };
  const ruta = moConteoRuta(pid), previo = leeJsonSeguro(ruta, null);
  if (j.moGuardado === pid && previo) return { ok: true, cuando: previo.cuando, por: previo.por };   // ya se guardo (la pagina pregunta varias veces)
  const incompleto = !!j.incompleto || !!(j.noLeidas || []).length;
  if (previo && !previo.incompleto && incompleto) return { ok: false, motivo: 'La lectura salio INCOMPLETA: se mantiene el conteo completo del ' + String(previo.cuando || '').slice(0, 16).replace('T', ' ') + '.', cuando: previo.cuando, por: previo.por };
  const c = { pid, cuando: new Date().toISOString(), por: String(por || ''), archivos: (j.filas || []).length, incompleto, noLeidas: (j.noLeidas || []).length,
              modelos: lista.map(m => { const x = Object.assign({}, m); delete x.extraido; return x; }), desglose };
  try { fs.mkdirSync(MODELOS_DIR, { recursive: true }); guardaJson(ruta, c); try { respaldo.marca(ruta); } catch (e) {} }
  catch (e) { return { ok: false, motivo: 'No se pudo guardar el conteo: ' + String(e.message || e).slice(0, 120) }; }
  j.moGuardado = pid;
  return { ok: true, cuando: c.cuando, por: c.por };
}
// solo para las pruebas (PRUEBA_SESION=1): una pagina de prueba servida desde el propio servidor (misma sesion, sin CORS)
if (process.env.PRUEBA_SESION === '1' && process.env.PRUEBA_PAGINA) app.get('/__prueba/pagina', (req, res) => { try { res.type('html').send(fs.readFileSync(process.env.PRUEBA_PAGINA, 'utf8')); } catch (e) { res.status(404).end(); } });
// solo para las pruebas (PRUEBA_SESION=1): un censo de Forma ya leido, para probar el conteo guardado sin recorrer Forma
if (process.env.PRUEBA_SESION === '1') app.post('/api/__prueba/censo', express.json({ limit: '4mb' }), (req, res) => {
  const id = 'dprueba' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  censosForma.set(id, Object.assign({ estado: 'listo', t: Date.now(), carpetas: 0 }, req.body || {}, { archivos: ((req.body || {}).filas || []).length }));
  res.json({ trabajo: id });
});
app.get('/api/modelos/:pid/conteo', requirePortal, (req, res) => {
  const pid = String(req.params.pid || ''), c = leeJsonSeguro(moConteoRuta(pid), null);
  if (!c || !Array.isArray(c.modelos)) return res.status(404).json({ error: 'sin-conteo' });
  res.json({ estado: 'listo', guardadoEl: c.cuando, por: c.por || '', modelos: moConExtraido(pid, c.modelos), archivos: c.archivos || 0, incompleto: !!c.incompleto, noLeidas: c.noLeidas || 0,
             desglose: c.desglose || null, puedeExtraer: modeloPermitido(req) });
});
app.get('/api/modelos/:pid/archivos', requirePortal, (req, res) => {
  const pid = String(req.params.pid || ''), g = leeJsonSeguro(fgRuta(pid), null);
  const lista = modelosDeFilas(g && g.DF && g.DF.filas);
  for (const m of lista) { const e = leeJsonSeguro(mdRuta(pid, m.k), null); if (e) m.extraido = { fecha: e.fecha, quien: e.quien, version: e.versionLeida, elementos: e.elementos, completo: !!(e.completitud && e.completitud.completo) }; }
  res.json({ modelos: lista, sinAnalisis: !(g && g.DF), fechaAnalisis: g ? g.fecha : '', puedeExtraer: !!(req.session && req.session.admin) });
});
/*
 * v1.464 — LOS GRAFICOS DE PARAMETROS POR FECHA DE EXTRACCION (3D, 4D, 5D, 7D y Contratista).
 * Cada extraccion deja una FOTO de su llenado sin filtros (como abre el portal): cuantos elementos tienen valor en cada
 * parametro. Se guardan por modelo (<modelo>.historial.json, al respaldo), una por dia (la ultima del dia), hasta
 * MODELOS_HISTORIAL_MAX (60). La serie de cada dimension se arma al pedirla, con las reglas de «Dimensiones»
 * (modelos-dimensiones.js): si las reglas cambian, las fechas anteriores se recalculan solas.
 *  - Extraccion en el servidor: la foto sale de su llenado, al terminar.
 *  - Extraccion en el visor (su indice se calcula en el navegador): la manda la pagina al calcular el llenado; solo la de
 *    la extraccion vigente (la misma fecha) y solo un miembro o el administrador.
 *  - Extracciones anteriores a esta version: la primera vez que se abren (del indice del servidor o de su resumen).
 */
const MDD = require('./public/js/modelos-dimensiones.js');
const MD_HIST_MAX = Number(process.env.MODELOS_HISTORIAL_MAX) || 400;   // v1.469: una foto por VERSION del modelo (antes, una por dia y 60)
const mdHistRuta = (pid, k) => mdRuta(pid, k).replace(/\.json$/, '.historial.json');
const mdDimRuta = () => path.join(MODELOS_DIR, 'dimensiones.json');
const mdDimCfg = () => MDD.limpia(leeJsonSeguro(mdDimRuta(), null));
// v1.465: la librería maestra de parametros (la importa el administrador desde su Excel): parametro -> dimension
const mdLibRuta = () => path.join(MODELOS_DIR, 'libreria-parametros.json');
const mdLib = () => { const l = leeJsonSeguro(mdLibRuta(), null); return l && Array.isArray(l.filas) ? l : { filas: [] }; };
/** Lo que se dice de la librería (sin sus filas): archivo, cuando, quien y cuantos por dimension. Pura. */
const mdLibInfo = (l) => { const pd = {}; for (const f of (l && l.filas) || []) pd[f.d] = (pd[f.d] || 0) + 1; return { archivo: (l && l.archivo) || '', hoja: (l && l.hoja) || '', cuando: (l && l.cuando) || '', por: (l && l.por) || '', n: ((l && l.filas) || []).length, porDim: pd }; };
/** El dia (en Peru, UTC-5) de una fecha ISO. Pura. */
const mdDiaPeru = (iso) => { const t = Date.parse(iso); return isNaN(t) ? '' : new Date(t - 5 * 3600 * 1000).toISOString().slice(0, 10); };
/** Las filas de un llenado, limpias: [[parametro, llenos]] sin repetidos, enteros entre 0 y el total. Pura. */
function mdFilasLimpias(filas, total) {
  const vistos = new Set(), out = [], tope = Math.max(0, Math.floor(Number(total) || 0));
  for (const f of Array.isArray(filas) ? filas : []) {
    if (!Array.isArray(f)) continue;
    const p = String(f[0] == null ? '' : f[0]).slice(0, 300);
    if (!p || vistos.has(p)) continue;
    let n = Math.floor(Number(f[1]) || 0); if (n < 0) n = 0; if (tope && n > tope) n = tope;
    vistos.add(p); out.push([p, n]);
    if (out.length >= 30000) break;
  }
  return out;
}
/**
 * Guarda la foto de una extraccion ({ fecha, version, origen, total, por, filas }).
 * v1.469 — UNA FOTO POR VERSION DEL MODELO (pedido de Erick: «no me conviene hacer una extraccion diaria sin guardar la
 * trazabilidad»). Antes era una por dia (la ultima) y 60 como mucho: extraer todos los dias un modelo que no cambio llenaba
 * el historial de fotos repetidas y empujaba fuera las fechas de verdad. Ahora, si esa version del modelo ya tiene su foto,
 * se queda la PRIMERA (la fecha en que esa version entro al historial); volver a extraerla queda en la bitacora. Sin numero
 * de version (0), como antes: una por dia.
 */
function mdHistGuarda(pid, k, nombre, foto) {
  const ruta = mdHistRuta(pid, k), h = leeJsonSeguro(ruta, null) || {};
  const nom0 = Array.isArray(h.nombres) ? h.nombres : [];
  const dia = mdDiaPeru(foto.fecha), ver = Number(foto.version) || 0;
  if (ver && (Array.isArray(h.fotos) ? h.fotos : []).some(f => f && Number(f.version) === ver && f.fecha !== foto.fecha)) return Object.assign({ nombres: nom0, fotos: [] }, h);   // esa version ya tiene su foto
  let fotos = (Array.isArray(h.fotos) ? h.fotos : []).filter(f => f && f.fecha !== foto.fecha && (ver ? Number(f.version) !== ver : f.dia !== dia))
    .map(f => Object.assign({}, f, { filas: (f.v || []).map(x => [nom0[x[0]], x[1]]).filter(x => x[0] != null) }));
  fotos.push({ fecha: String(foto.fecha), dia, version: Number(foto.version) || 0, origen: String(foto.origen || ''), total: Math.max(0, Math.floor(Number(foto.total) || 0)), por: String(foto.por || ''), filas: foto.filas || [] });
  fotos.sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)));
  if (fotos.length > MD_HIST_MAX) fotos = fotos.slice(fotos.length - MD_HIST_MAX);
  const nombres = [], idx = new Map();
  const id = (n) => { if (!idx.has(n)) { idx.set(n, nombres.length); nombres.push(n); } return idx.get(n); };   // cada nombre una vez (las fechas lo repiten)
  const out = { pid, k, nombre: String(nombre || h.nombre || ''), nombres, fotos: fotos.map(f => { const r = Object.assign({}, f); delete r.filas; r.v = f.filas.map(x => [id(x[0]), x[1]]); return r; }) };
  fs.mkdirSync(MODELOS_DIR, { recursive: true });
  guardaJson(ruta, out); try { respaldo.marca(ruta); } catch (e) {}
  return out;
}
/*
 * v1.469 — LA BITACORA DE EXTRACCIONES de cada modelo: cada extraccion (en el visor o en el servidor) y cada reposicion del
 * indice (un navegador o la carpeta de OneDrive se lo devuelven al servidor tras un despliegue) queda anotada, sin borrar
 * nada: fecha, version del modelo, si era version nueva, quien, sin o con geometria, cuanto tardo y sus cifras. Va al
 * respaldo de GitHub, como el historial.
 */
const mdBitRuta = (pid, k) => mdRuta(pid, k).replace(/\.json$/, '.bitacora.json');
const MD_BIT_MAX = 5000;
function mdBitAnota(pid, k, nombre, en) {
  try {
    const ruta = mdBitRuta(pid, k), b = leeJsonSeguro(ruta, null) || {};
    const l = Array.isArray(b.entradas) ? b.entradas : [];
    const n = (x) => (x == null || !isFinite(Number(x)) ? null : Number(x));
    const e = { fecha: String(en.fecha || new Date().toISOString()), tipo: en.tipo === 'reposicion' ? 'reposicion' : 'extraccion', version: Number(en.version) || 0, indice: String(en.indice || '').slice(0, 40),
      por: String(en.por || '').slice(0, 120), origen: String(en.origen || '').slice(0, 20), geometria: en.geometria === 'sin' || en.geometria === 'con' ? en.geometria : '',
      medida: en.medida && typeof en.medida === 'object' ? en.medida : null, elementos: n(en.elementos), parametros: n(en.parametros), pares: n(en.pares) };
    if (e.tipo === 'extraccion') { const ant = [...l].reverse().find(x => x.tipo === 'extraccion'); e.nueva = !ant || !e.version || ant.version !== e.version; }
    l.push(e);
    const out = { pid, k, nombre: String(nombre || b.nombre || ''), entradas: l.slice(-MD_BIT_MAX) };
    fs.mkdirSync(MODELOS_DIR, { recursive: true }); guardaJson(ruta, out); try { respaldo.marca(ruta); } catch (er) {}
    return out;
  } catch (er) { console.warn('[MODELOS] bitacora: ' + er.message); return null; }
}
/**
 * La serie de cada dimension: sus parametros y, por foto, los llenos de cada uno (null si ese dia no existia). v1.465: con la
 * librería maestra (lib) y los prefijos de contratista; en 3D/4D/5D/7D, ademas, los nombres de la librería de esa dimension
 * (lib) y que entrada es cada parametro (ent, -1 si entro a mano), para decir cuales faltan en el modelo. Pura.
 */
function mdHistSerie(h, cfg, lib) {
  const nombres = (h && h.nombres) || [], fotos = (h && h.fotos) || [];
  const presentes = new Set(); for (const f of fotos) for (const x of f.v || []) presentes.add(x[0]);
  const ctx = MDD.contexto([...presentes].map(i => nombres[i]).filter(x => x != null), lib, cfg), C = ctx.C;
  const dims = cfg.dims.map(d => {
    // v1.466: un mismo parametro en varios grupos ("A302-NOMBRE [Custom]" y "[Personalizar]") es UNO: sus valores se suman; vars dice como aparece
    const G = MDD.agrupa([...presentes].map(i => nombres[i]).filter(n => n != null && MDD.esDe(n, d, ctx)));
    const idDe = new Map(); nombres.forEach((n, i) => idDe.set(n, i));
    const pos = new Map(); G.forEach((g, j) => g.vars.forEach(v => pos.set(idDe.get(v), j)));
    const m = fotos.map(f => { const fila = G.map(() => null); for (const x of f.v || []) { const j = pos.get(x[0]); if (j != null) fila[j] = (fila[j] || 0) + x[1]; } return fila; });
    const o = { id: d.id, nombre: d.nombre, num: d.num, contiene: d.contiene, params: G.map(g => g.nombre), vars: G.map(g => g.vars), m };
    if (d.num) {
      const delLib = C.ent.filter(e => e.d === d.num);
      o.lib = delLib.map(e => e.p);
      o.ent = G.map(g => { for (const v of g.vars) { const k = delLib.indexOf(MDD.libDe(v, C)); if (k >= 0) return k; } return -1; });
      o.porCodigo = G.filter((g, j) => o.ent[j] < 0 && g.vars.some(v => MDD.codigoDim(v) === d.num)).length;   // los que entraron por su codigo (sin estar en la librería)
    } else if (d.id === 'con') { o.prefijos = d.prefijos; o.detectados = ctx.detectados; }
    return o;
  });
  return { fotos: fotos.map(f => ({ fecha: f.fecha, dia: f.dia, version: f.version, origen: f.origen, total: f.total, nParams: (f.v || []).length })), dims };
}
app.get('/api/modelos/dimensiones', requirePortal, (req, res) => res.json(Object.assign(mdDimCfg(), { puedeEditar: !!(req.session && req.session.admin), libreria: mdLibInfo(mdLib()) })));
// v1.465: la librería maestra de parametros; la importa el administrador (la pagina lee su Excel y manda parametro y dimension)
app.get('/api/modelos/libreria', requirePortal, (req, res) => { const l = mdLib(); res.json(Object.assign(mdLibInfo(l), { filas: l.filas })); });
app.put('/api/modelos/libreria', requirePortal, express.json({ limit: '2mb' }), (req, res) => {
  if (!(req.session && req.session.admin)) return res.status(403).json({ error: 'solo-admin', mensaje: 'La librería maestra la importa el administrador.' });
  const b = req.body || {}, vistos = new Set(), filas = [];
  for (const f of Array.isArray(b.filas) ? b.filas : []) {
    const p = String((f && f.p) || '').trim().slice(0, 150), d = Math.floor(Number(f && f.d) || 0);
    if (!p || !/[A-Za-z]/.test(p) || d < 1 || d > 9 || vistos.has(p.toUpperCase())) continue;
    vistos.add(p.toUpperCase()); filas.push({ p, d, set: String((f && f.set) || '').slice(0, 120), con: String((f && f.con) || '').slice(0, 170) });
    if (filas.length >= 5000) break;
  }
  if (!filas.length) return res.status(400).json({ error: 'sin-parametros', mensaje: 'El Excel no trae parametros con su dimension.' });
  const l = { archivo: String(b.archivo || '').slice(0, 200), hoja: String(b.hoja || '').slice(0, 100), cuando: new Date().toISOString(), por: quienEs(req), filas };
  try { fs.mkdirSync(MODELOS_DIR, { recursive: true }); guardaJson(mdLibRuta(), l); try { respaldo.marca(mdLibRuta()); } catch (e) {} }
  catch (e) { return res.status(500).json({ error: 'No se pudo guardar: ' + String(e.message || e).slice(0, 120) }); }
  res.json(mdLibInfo(l));
});
app.put('/api/modelos/dimensiones', requirePortal, express.json({ limit: '256kb' }), (req, res) => {
  if (!(req.session && req.session.admin)) return res.status(403).json({ error: 'solo-admin', mensaje: 'Las dimensiones las cambia el administrador.' });
  const cfg = MDD.limpia(req.body || {}); cfg.cuando = new Date().toISOString(); cfg.por = quienEs(req);
  try { fs.mkdirSync(MODELOS_DIR, { recursive: true }); guardaJson(mdDimRuta(), cfg); try { respaldo.marca(mdDimRuta()); } catch (e) {} }
  catch (e) { return res.status(500).json({ error: 'No se pudo guardar: ' + String(e.message || e).slice(0, 120) }); }
  res.json(Object.assign(cfg, { puedeEditar: true }));
});
app.get('/api/modelos/:pid/historial', requirePortal, async (req, res) => {
  const pid = String(req.params.pid || ''), k = String((req.query && req.query.k) || '');
  if (!k) return res.status(400).json({ error: 'falta el modelo' });
  try {
    let h = leeJsonSeguro(mdHistRuta(pid, k), null) || { nombres: [], fotos: [] };
    const e = leeJsonSeguro(mdRuta(pid, k), null);
    const tiene = (fe) => (h.fotos || []).some(f => f.fecha === fe);
    if (e && e.fecha && !tiene(e.fecha) && !e.indiceVisor) {   // una extraccion anterior a la v1.464: su foto, la primera vez
      let foto = null;
      const ix = mdIndice(pid, k);
      if (fs.existsSync(ix)) { try { const ll = await tiPide('llenado', [ix, { ambito: 'todos' }, false]); foto = { total: ll.total, filas: (ll.filas || []).map(f => [f.param, f.llenos]) }; } catch (er) {} }
      else if (Array.isArray(e.params) && e.params.length) foto = { total: e.elementos || 0, filas: e.params.map(x => [x.k, x.llenos]) };
      if (foto) h = mdHistGuarda(pid, k, e.nombre, { fecha: e.fecha, version: e.versionLeida, origen: e.origen || '', total: foto.total, por: e.quien || '', filas: mdFilasLimpias(foto.filas, foto.total) });
    }
    const cfg = mdDimCfg(), lib = mdLib(), out = mdHistSerie(h, cfg, lib);
    out.libreria = mdLibInfo(lib);   // v1.465
    out.extFecha = e ? String(e.fecha || '') : '';
    const verE = e ? Number(e.versionLeida) || 0 : 0;   // v1.469: si esa version del modelo ya tiene su foto, no falta nada
    out.falta = !!(e && e.fecha && !tiene(e.fecha) && !(verE && (h.fotos || []).some(f => Number(f.version) === verE)));
    out.puedeRegistrar = modeloPermitido(req); out.puedeEditar = !!(req.session && req.session.admin); out.cfg = cfg;
    if (req.query.nombres === '1') { const u = (h.fotos || [])[(h.fotos || []).length - 1]; out.nombres = u ? (u.v || []).map(x => h.nombres[x[0]]).filter(x => x != null) : []; out.libFilas = lib.filas.map(f => ({ p: f.p, d: f.d })); }   // v1.465: + la librería, para la vista previa
    res.json(out);
  } catch (er) { res.status(500).json({ error: sinTokens(er.message || String(er)) }); }
});
app.post('/api/modelos/:pid/historial', requirePortal, express.json({ limit: '4mb' }), (req, res) => {
  if (!modeloPermitido(req)) return res.status(403).json({ error: 'sin-permiso', mensaje: 'La registra un miembro o el administrador.' });
  const pid = String(req.params.pid || ''), b = req.body || {}, k = String(b.k || '');
  const e = k ? leeJsonSeguro(mdRuta(pid, k), null) : null;
  if (!e || !e.fecha) return res.status(404).json({ error: 'sin-extraccion' });
  if (String(b.fecha || '') !== String(e.fecha)) return res.status(409).json({ error: 'cambio', mensaje: 'El modelo se volvio a extraer mientras tanto: vuelve a abrirlo.' });
  const h = leeJsonSeguro(mdHistRuta(pid, k), null);
  if (h && (h.fotos || []).some(f => f.fecha === e.fecha || (Number(e.versionLeida) && Number(f.version) === Number(e.versionLeida)))) return res.json({ ok: true, ya: true });   // v1.469: una por version
  const total = Math.max(0, Math.floor(Number(b.total) || 0)), filas = mdFilasLimpias(b.filas, total);
  if (!filas.length) return res.status(400).json({ error: 'sin parametros' });
  try { mdHistGuarda(pid, k, e.nombre, { fecha: e.fecha, version: e.versionLeida, origen: e.origen || '', total, por: quienEs(req), filas }); }
  catch (er) { return res.status(500).json({ error: 'No se pudo guardar: ' + String(er.message || er).slice(0, 120) }); }
  res.json({ ok: true });
});
/**
 * v1.469: la bitacora del modelo. Si aun no tiene (extracciones anteriores a la v1.469), se arma con lo que hay: una entrada
 * por foto del historial y la extraccion vigente (previa: true, sin tiempos).
 */
app.get('/api/modelos/:pid/bitacora', requirePortal, (req, res) => {
  const pid = String(req.params.pid || ''), k = String((req.query && req.query.k) || '');
  if (!k) return res.status(400).json({ error: 'falta el modelo' });
  const b = leeJsonSeguro(mdBitRuta(pid, k), null);
  if (b && Array.isArray(b.entradas) && b.entradas.length) return res.json({ entradas: b.entradas, desde: 'bitacora' });
  const h = leeJsonSeguro(mdHistRuta(pid, k), null) || {}, e = leeJsonSeguro(mdRuta(pid, k), null), l = [];
  for (const f of h.fotos || []) l.push({ fecha: f.fecha, tipo: 'extraccion', version: Number(f.version) || 0, por: f.por || '', origen: f.origen || '', geometria: f.origen === 'visor' ? 'con' : '', previa: true });
  if (e && e.fecha && !l.some(x => x.fecha === e.fecha)) l.push({ fecha: e.fecha, tipo: 'extraccion', version: Number(e.versionLeida) || 0, por: e.quien || '', origen: e.origen || '', geometria: e.geometria || (e.origen === 'visor' ? 'con' : ''), medida: e.medida || null, elementos: e.elementos, parametros: e.indiceVisor ? e.indiceVisor.parametros : null, pares: e.indiceVisor ? e.indiceVisor.pares : null, indice: e.indiceVisor ? e.indiceVisor.version : '', previa: true });
  l.sort((x, y) => String(x.fecha).localeCompare(String(y.fecha)));
  let ant = null; for (const x of l) { x.nueva = !ant || !x.version || ant.version !== x.version; ant = x; }
  res.json({ entradas: l, desde: 'historial' });
});
/**
 * v1.469: los modelos del proyecto con indice del visor y si el servidor aun lo tiene (un despliegue sin disco lo borra):
 * para que el navegador que tenga la carpeta de OneDrive le devuelva los que perdio, de una vez.
 */
app.get('/api/modelos/:pid/indices', requirePortal, (req, res) => {
  const pid = String(req.params.pid || ''), pre = pid.replace(/[^\w.-]/g, '_') + '__', out = [];
  let archivos = []; try { archivos = fs.existsSync(MODELOS_DIR) ? fs.readdirSync(MODELOS_DIR) : []; } catch (e) {}
  for (const f of archivos) {
    if (!f.startsWith(pre) || !/^[0-9a-f]{16}\.json$/.test(f.slice(pre.length))) continue;
    const e = leeJsonSeguro(path.join(MODELOS_DIR, f), null), iv = e && e.indiceVisor;
    if (!e || !iv || !e.k || e.pid !== pid) continue;
    const man = leeJsonSeguro(path.join(mdVisorDir(pid, e.k), 'manifiesto.json'), null);
    out.push({ k: e.k, nombre: e.nombre || '', fecha: e.fecha || '', versionLeida: e.versionLeida || 0, version: String(iv.version), trozos: Number(iv.trozos) || 0, bytes: Number(iv.bytes) || 0, enServidor: !!(man && String(man.version) === String(iv.version)) });
  }
  out.sort((a, b) => String(a.nombre).localeCompare(String(b.nombre)));
  res.json({ indices: out });
});
app.get('/api/modelos/:pid/extraccion', requirePortal, (req, res) => {
  const e = leeJsonSeguro(mdRuta(String(req.params.pid || ''), String((req.query && req.query.k) || '')), null);
  if (!e) return res.status(404).json({ error: 'sin-extraccion' });
  const out = JSON.parse(sinTokens(JSON.stringify(e)));
  out.conIndice = fs.existsSync(mdIndice(String(req.params.pid || ''), String((req.query && req.query.k) || '')));   // v1.371
  // v1.378: el indice del visor (carpeta de trozos). Si se perdio (despliegue sin disco) se dice: el navegador que tenga
  // una copia lo usa igual y lo devuelve (indice/inicio con restaura); si no, hay que volver a extraer.
  if (out.indiceVisor) { const man = leeJsonSeguro(path.join(mdVisorDir(String(req.params.pid || ''), String((req.query && req.query.k) || '')), 'manifiesto.json'), null); out.indiceVisor.enServidor = !!(man && String(man.version) === String(out.indiceVisor.version)); }
  res.json(out);
});
/*
 * v1.377 — LOS INDICES SE TRABAJAN EN UN HILO APARTE (trabajador-indice.js). node:sqlite es sincrono: escribir o
 * consultar un indice grande dejaba el proceso entero ocupado y el visor no respondia (el federado de Sechura, con la
 * extraccion "en el servidor"). Desde aqui, todo lo pesado de los indices (consultas del portal, el indice que sube el
 * visor, su cierre, la extraccion del servidor) va a ESE hilo; este sigue atendiendo a todos. Si el hilo se cae (por
 * memoria), se dice en la respuesta y se vuelve a levantar en el siguiente pedido.
 */
const { Worker } = require('worker_threads');
const TI = { w: null, seq: 0, pend: new Map(), caidas: 0 };
function tiArranca() {
  const w = new Worker(path.join(__dirname, 'trabajador-indice.js'), { resourceLimits: { maxOldGenerationSizeMb: Number(process.env.INDICE_HILO_MB) || 256 } });
  w.on('message', async (m) => {
    if (!m) return;
    if (m.avance) { const p = TI.pend.get(m.avance); if (p && p.alAvance) { try { p.alAvance(m.texto, m.n); } catch (e) {} } return; }
    if (m.pide === 'token') {
      const p = TI.pend.get(m.para);
      try { const v = p && p.token ? await p.token() : null; if (!v) throw new Error('sin token de Autodesk'); w.postMessage({ respuesta: m.id, valor: v }); }
      catch (e) { w.postMessage({ respuesta: m.id, error: String(e.message || e) }); }
      return;
    }
    const p = TI.pend.get(m.id); if (!p) return;
    TI.pend.delete(m.id); TI.ultimo = Date.now();   // v1.406
    if (m.ok) p.ok(m.r); else { const e = new Error(m.error || 'fallo en el hilo de los indices'); e.status = m.status || 0; p.mal(e); }
  });
  w.on('error', (e) => { console.error('[indices] el hilo fallo: ' + (e && e.message)); });
  w.on('exit', (code) => {
    if (TI.w === w) TI.w = null;
    if (w.__retirado) return;   // v1.406: retirado a proposito (sin nada pendiente): no es una caida (y lo pendiente es del hilo nuevo, si ya lo hay)
    TI.caidas++;
    for (const [, p] of TI.pend) { const e = new Error('el hilo de los indices se cayo (' + code + '; ¿memoria?): vuelve a intentarlo'); e.status = 503; p.mal(e); }
    TI.pend.clear();
  });
  TI.w = w;
  return w;
}
/** Una operacion en el hilo de los indices. op: tablero | parametros | llenado | valores | inventario | instala | cierra | subeInicio | subeTrozo | subeFin | subeAbandona | extrae. */
function tiPide(op, args, opciones) {
  const o = opciones || {};
  TI.ultimo = Date.now();   // v1.406
  return new Promise((ok, mal) => {
    const w = TI.w || tiArranca();
    const id = ++TI.seq;
    TI.pend.set(id, { ok, mal, alAvance: o.alAvance, token: o.token });
    try { w.postMessage({ id, op, args: args || [] }, o.transferir || []); }
    catch (e) { TI.pend.delete(id); mal(e); }
  });
}
/*
 * v1.406 — EL HILO SE RETIRA SI NO TIENE TRABAJO. Una vez levantado, quedaba vivo para siempre con su memoria (hasta 256 MB
 * de su propio monton, mas SQLite) aunque nadie volviera a consultar un indice; sumado al servidor, eso pasa de los 512 MB
 * de la instancia. Tras INDICE_HILO_REPOSO_MIN minutos (10) sin ninguna operacion pendiente se cierra, y el siguiente pedido
 * lo vuelve a levantar (como tras una caida, pero sin error para nadie).
 */
const TI_REPOSO_MS = (Number(process.env.INDICE_HILO_REPOSO_MIN) || 10) * 60 * 1000;
function tiRetiraSiReposa(ahora) {
  const w = TI.w;
  if (!w || TI.pend.size || (ahora || Date.now()) - (TI.ultimo || 0) < TI_REPOSO_MS) return false;
  w.__retirado = true; TI.w = null; TI.retirados = (TI.retirados || 0) + 1;
  try { const r = w.terminate(); if (r && r.catch) r.catch(() => {}); } catch (e) {}
  return true;
}
{ const t = setInterval(() => { try { tiRetiraSiReposa(); } catch (e) {} }, Math.min(60 * 1000, Math.max(1000, TI_REPOSO_MS / 2))); if (t.unref) t.unref(); }
const modelosJobs = new Map();
app.post('/api/modelos/:pid/extraer', requirePortal, express.json({ limit: '16kb' }), async (req, res) => {
  // v1.360: lo lanza quien entro con su cuenta de Forma (miembro o administrador), sobre el modelo de Forma, con SU cuenta
  if (!modeloPermitido(req)) return res.status(403).json({ error: 'sin-permiso', mensaje: 'Para extraer hace falta entrar como miembro o administrador.' });
  const pid = String(req.params.pid || ''), b = req.body || {};
  const m = { k: String(b.k || ''), nombre: String(b.nombre || ''), ruta: String(b.ruta || ''), version: Number(b.version) || 0, tipUrn: String(b.tipUrn || '') };
  if (!m.k || !/^urn:adsk\.[a-z]+:fs\.file:vf\.[\w-]+\?version=\d+$/i.test(m.tipUrn) || !RX_MODELO.test(m.nombre)) return res.status(400).json({ error: 'Modelo no valido: vuelve a elegirlo de la lista.' });
  const id = 'mx' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), quien = quienEs(req), sid = req.session.sid;
  const job = { estado: 'andando', texto: 'Empezando...', n: 0, t: Date.now() };
  modelosJobs.set(id, job);
  res.json({ trabajo: id });
  try {
    let tk = req.session.token, tkT = Date.now();
    const token = async () => {   // v1.360: SU cuenta; en lecturas largas se renueva con su sesion
      if (Date.now() - tkT > 45 * 60 * 1000) { try { const t2 = await tokenDe(req); if (t2) { tk = t2; tkT = Date.now(); } } catch (e) {} }
      return tk;
    };
    const urn = Buffer.from(m.tipUrn).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    // v1.371: la extraccion deja el INDICE del modelo (SQLite) junto a su resumen; el anterior se quita
    const rutaIdx = mdIndice(pid, m.k), rutaIdxNueva = rutaIdx + '.nuevo';
    // v1.377: corre en el HILO de los indices (el servidor sigue atendiendo) y solo para modelos CHICOS: la base de
    // propiedades hasta EXTRACTOR_SERVIDOR_MAX_MB (150 MB) y hasta EXTRACTOR_SERVIDOR_MAX_OBJ objetos por la API; los
    // grandes se extraen en el visor ("Extraer los parametros (en el visor)"), y el error lo dice.
    const r = await tiPide('extrae', [{ base: API_BASE, urn, nombre: m.nombre, rutaIndice: rutaIdxNueva, dirTemporal: path.join(MODELOS_DIR, 'tmp'),   // v1.374: temporales en el disco de datos
      maxMb: Number(process.env.EXTRACTOR_SERVIDOR_MAX_MB) || 150, maxObjetos: Number(process.env.EXTRACTOR_SERVIDOR_MAX_OBJ) || 200000 }],
      { alAvance: (t, n) => { job.texto = t; job.n = n; }, token });
    // v1.365: el modelo viene en m.k (antes decia "k" a secas y el GUARDADO fallaba: "k is not defined", con la lectura ya hecha)
    const diagNodos = r.diagnosticoNodos; delete r.diagnosticoNodos;   // v1.375: el diagnostico, en su propio archivo
    const guardado = Object.assign(r, { pid, k: m.k, nombre: m.nombre, ruta: m.ruta, versionLeida: m.version, fecha: new Date().toISOString(), quien });
    fs.mkdirSync(MODELOS_DIR, { recursive: true });
    const ruta = mdRuta(pid, m.k), previo = leeJsonSeguro(ruta, null);
    if (previo && previo.completitud && previo.completitud.completo && !(r.completitud && r.completitud.completo)) { job.noGuardado = 'La lectura salio INCOMPLETA: se mantiene la extraccion completa del ' + String(previo.fecha || '').slice(0, 16).replace('T', ' '); try { fs.unlinkSync(rutaIdxNueva); } catch (e) {} }
    else {
      guardaJson(ruta, guardado); try { respaldo.marca(ruta); } catch (e) {}
      mdBitAnota(pid, m.k, m.nombre, { tipo: 'extraccion', fecha: guardado.fecha, version: m.version, por: quien, origen: r.origen || 'servidor', elementos: r.elementos, parametros: (r.params || []).length });   // v1.469
      try { if (diagNodos) guardaJson(ruta.replace(/\.json$/, '.diagnostico.json'), Object.assign({ pid, k: m.k, nombre: m.nombre, fecha: guardado.fecha, origen: r.origen, rastro: r.diagnostico, resumen: { objetos: r.objetos, elementos: r.elementos, partes: r.partes, categorias: r.categorias, familias: (r.familias || []).slice(0, 50), tipos: (r.tipos || []).slice(0, 50), niveles: r.niveles, capasNiveles: r.capasNiveles } }, diagNodos)); } catch (e) {}
      try { await tiPide('instala', [rutaIdxNueva, rutaIdx]); rmrf(mdVisorDir(pid, m.k)); } catch (e) { job.avisoIndice = 'El indice no se pudo dejar en su sitio: ' + sinTokens(e.message || e); }   // v1.378: el del servidor reemplaza al del visor
      // el llenado sin filtros, calculado ya (asi la pagina lo muestra al instante); con filtros se calcula al pedirlo
      if (fs.existsSync(rutaIdx)) { job.texto = 'Calculando el llenado de parametros...'; try { const ll = await tiPide('llenado', [rutaIdx, { ambito: 'todos' }, false]);
        try { mdHistGuarda(pid, m.k, m.nombre, { fecha: guardado.fecha, version: m.version, origen: r.origen || '', total: ll.total, por: quien, filas: mdFilasLimpias((ll.filas || []).map(f => [f.param, f.llenos]), ll.total) }); } catch (e) {}   // v1.464: la foto de esta extraccion (graficos por fecha)
      } catch (e) {} }   // v1.377: con el ambito con el que abre la pagina (antes se calculaba otro y no servia)
    }
    let nParamsIdx = 0; if (r.indice && fs.existsSync(rutaIdx)) { try { nParamsIdx = ((await tiPide('parametros', [rutaIdx])).parametros || []).length; } catch (e) {} }
    job.resultado = { elementos: r.elementos, objetos: r.objetos, parametros: r.params.length, completo: !!(r.completitud && r.completitud.completo), indice: !!(r.indice && fs.existsSync(rutaIdx)), parametrosIndice: nParamsIdx };
    job.estado = 'listo';
  } catch (e) { job.estado = 'error'; job.error = sinTokens(e.message || String(e)); try { fs.unlinkSync(mdIndice(pid, m.k) + '.nuevo'); } catch (x) {} }
});
app.get('/api/modelos/trabajo/:id', requirePortal, (req, res) => {
  const j = modelosJobs.get(String(req.params.id || ''));
  if (!j) return res.status(404).json({ error: 'ese trabajo ya no existe' });
  res.json({ estado: j.estado, texto: j.texto, n: j.n, error: j.error || '', resultado: j.resultado || null, noGuardado: j.noGuardado || '', avisoIndice: j.avisoIndice || '' });
});
/*
 * v1.371 — EL INDICE DEL MODELO: llenado de parametros, inventario y graficos con filtros, como en el visor pero en
 * el servidor (indice-modelos.js). El indice vive en el disco del servidor (modelos/indice-*.sdb; NO va al respaldo
 * de GitHub por su tamano): si no esta (otro disco, se borro), la pagina lo dice y basta con "Extraer de nuevo".
 */
const mdIndice = (pid, k) => mdRuta(pid, k).replace(/\.json$/, '.indice.sdb');
function mdBorraIndice(pid, k) { const base = path.basename(mdIndice(pid, k)); for (const f of (fs.existsSync(MODELOS_DIR) ? fs.readdirSync(MODELOS_DIR) : [])) if (f === base || f.startsWith(base + '.c-')) { try { fs.unlinkSync(path.join(MODELOS_DIR, f)); } catch (e) {} } }
function mdConIndice(req, res, op, args) {   // v1.377: la consulta corre en el hilo de los indices
  const pid = String(req.params.pid || ''), k = String((req.query && req.query.k) || '');
  const ruta = mdIndice(pid, k);
  if (!k || !fs.existsSync(ruta)) return res.status(404).json({ error: 'sin-indice', mensaje: 'Este modelo no tiene indice en el servidor: pulsa "Extraer de nuevo" para armarlo.' });
  tiPide(op, [ruta].concat(args || [])).then((r) => res.json(r)).catch((e) => res.status(e.status === 503 ? 503 : 500).json({ error: sinTokens(e.message || String(e)) }));
}
const mdFiltros = (q) => ({ modelo: q.modelo, cat: q.cat, fam: q.fam, tip: q.tip, niv: q.niv, ambito: q.ambito });
/*
 * v1.376 — EL INDICE LLEGA DEL VISOR. "Extraer" abre el modelo en el visor (en el navegador de quien lo pide), el
 * visor lo indexa como siempre y exporta-indice.js sube ese indice por trozos (gzip); aqui se escribe tal cual en
 * el indice SQLite del portal (sin leer nada de Autodesk en el servidor). Al cerrar: el resumen (cifras del propio
 * indice), los parametros (resumenDesdeIndice) y el llenado sin filtros, como en la extraccion del servidor.
 */
/*
 * v1.378 — EL SERVIDOR SOLO GUARDA EL INDICE DEL VISOR; LO CALCULA EL NAVEGADOR, COMO EL VISOR.
 * En la v1.377 el servidor escribia el indice en SQLite y despues calculaba el resumen y el "llenado" con SQL: con el
 * federado de Sechura (decenas de millones de valores) y la media CPU de Render, el ultimo paso paso de una hora
 * (tu captura: "llenado de parametros... 3052 s"), cuando el visor hace ese mismo calculo en segundos en el navegador.
 * Ahora los trozos que sube el visor (JSON comprimido: elementos y parametro -> valor -> elementos) se GUARDAN TAL
 * CUAL en una carpeta por modelo (modelos/<proyecto>__<modelo>.visor/1.json.gz, 2.json.gz... + manifiesto.json), sin
 * abrirlos; al cerrar se escribe el resumen que manda el visor (sus cifras). El portal descarga esos trozos y hace
 * los graficos, el llenado, los valores y el inventario con las funciones del visor (llenado.js), en el navegador.
 * Nada pesado en el servidor: termina en cuanto termina la subida.
 * Sin disco en Render, un despliegue borra esos trozos (el resumen vuelve del respaldo de GitHub): el navegador que tenga
 * una copia (la deja el visor al extraer, y el portal al bajar) los DEVUELVE con su misma version (inicio con restaura).
 */
const mdVisorDir = (pid, k) => mdRuta(pid, k).replace(/\.json$/, '.visor');
const rmrf = (d) => { try { fs.rmSync(d, { recursive: true, force: true }); } catch (e) {} };
const subidasIndice = new Map();   // id -> { pid, k, m, dir, t, quien, n, bytes, visor }
function siLimpia() {
  for (const [id, s] of subidasIndice) if (Date.now() - s.t > 60 * 60 * 1000) { rmrf(s.dir); subidasIndice.delete(id); }
}
app.post('/api/modelos/:pid/indice/inicio', requireAuth, express.json({ limit: '64kb' }), (req, res) => {
  if (!modeloPermitido(req)) return res.status(403).json({ error: 'sin-permiso', mensaje: 'Para extraer hace falta entrar como miembro o administrador.' });
  const pid = String(req.params.pid || ''), b = req.body || {};
  const m = { k: String(b.k || ''), nombre: String(b.nombre || ''), ruta: String(b.ruta || ''), version: Number(b.version) || 0,
    geometria: b.geometria === 'sin' || b.geometria === 'con' ? b.geometria : '' };   // v1.468: como lo cargo el visor (sin o con sus mallas 3D)
  if (!pid || !m.k) return res.status(400).json({ error: 'Modelo no valido.' });
  // v1.378: DEVOLVER un indice que el servidor perdio (un despliegue sin disco) desde la copia de un navegador, con su
  // MISMA version: no se vuelve a abrir el modelo y el resumen guardado no se toca
  let restaura = null;
  if (b.restaura) {
    const e = leeJsonSeguro(mdRuta(pid, m.k), null), iv = e && e.indiceVisor;
    if (!iv || String(iv.version) !== String(b.restaura)) return res.status(409).json({ error: 'cambio', mensaje: 'Ese indice ya no es el de este modelo (se volvio a extraer).' });
    const man = leeJsonSeguro(path.join(mdVisorDir(pid, m.k), 'manifiesto.json'), null);
    if (man && String(man.version) === String(iv.version)) return res.json({ yaEsta: true });
    for (const s of subidasIndice.values()) if (s.pid === pid && s.k === m.k && Date.now() - s.t < 10 * 60 * 1000) {
      if (!s.restaura) return res.status(409).json({ error: 'ocupado', mensaje: 'Alguien esta extrayendo este modelo ahora mismo.' });
      return res.status(409).json({ error: 'en-camino', mensaje: 'Otro navegador ya lo esta devolviendo al servidor.' });
    }
    restaura = { version: String(iv.version), trozos: Number(iv.trozos) || 0, bytes: Number(iv.bytes) || 0 };
    m.nombre = String(e.nombre || ''); m.ruta = String(e.ruta || ''); m.version = Number(e.versionLeida) || 0;
  }
  if (!RX_MODELO.test(m.nombre)) return res.status(400).json({ error: 'Modelo no valido.' });
  siLimpia();
  // una subida a la vez por modelo (si quedo otra a medias, de otra pestana o equipo, se descarta)
  for (const [id, s] of subidasIndice) if (s.pid === pid && s.k === m.k) { rmrf(s.dir); subidasIndice.delete(id); }
  const id = 'si' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  try {
    const dir = mdVisorDir(pid, m.k) + '.nuevo-' + id;
    rmrf(dir); fs.mkdirSync(dir, { recursive: true });
    subidasIndice.set(id, { pid, k: m.k, m, dir, t: Date.now(), quien: quienEs(req), n: 0, bytes: 0, restaura, visor: { modelos: Array.isArray(b.modelos) ? b.modelos.slice(0, 50) : [], elementos: Number(b.elementosVisor) || 0, parametros: Number(b.parametrosVisor) || 0, pares: Number(b.pares) || 0 } });
    res.json({ subida: id, guarda: 'archivos' });
  } catch (e) { res.status(500).json({ error: sinTokens(e.message || String(e)) }); }
});
// cada trozo se guarda TAL CUAL (gzip); si llego plano, se comprime
app.post('/api/modelos/:pid/indice/trozo/:id', requireAuth, express.raw({ type: '*/*', limit: '96mb' }), (req, res) => {
  const id = String(req.params.id || ''), s = subidasIndice.get(id);
  if (!s || s.pid !== String(req.params.pid || '')) return res.status(404).json({ error: 'esa subida ya no existe', mensaje: 'La subida ya no existe (¿se reinicio el servidor?): vuelve a pulsar "Extraer".' });
  try {
    let b = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    if (!b.length) return res.status(400).json({ error: 'trozo vacio' });
    if (!(b[0] === 0x1f && b[1] === 0x8b)) b = zlib.gzipSync(b);
    const n = s.n + 1;
    fs.writeFileSync(path.join(s.dir, n + '.json.gz'), b);
    s.n = n; s.bytes += b.length; s.t = Date.now();
    res.json({ ok: true, n, bytes: s.bytes });
  } catch (e) { res.status(500).json({ error: sinTokens(e.message || String(e)) }); }
});
/** v1.468: lo que tardo la extraccion en el navegador (segundos y MB), limpio: solo numeros enteros razonables; null si no viene nada. Pura. */
function mdMedida(x) {
  if (!x || typeof x !== 'object') return null;
  const out = {}; let hay = false;
  for (const c of ['segTotal', 'segHastaIndice', 'segIndexando', 'segSubida', 'memMB']) { const v = Number(x[c]); if (x[c] != null && isFinite(v) && v >= 0 && v < 1e6) { out[c] = Math.round(v); hay = true; } }
  return hay ? out : null;
}
/** Una lista [[texto, numero]] limpia y acotada (lo que manda el visor en el resumen). Pura. */
function paresLimpios(l, tope) {
  return (Array.isArray(l) ? l : []).filter(x => Array.isArray(x) && x.length >= 2).slice(0, tope).map(x => [String(x[0] == null ? '' : x[0]).slice(0, 300), Number(x[1]) || 0]);
}
app.post('/api/modelos/:pid/indice/fin/:id', requireAuth, express.json({ limit: '4mb' }), (req, res) => {
  const id = String(req.params.id || ''), s = subidasIndice.get(id);
  if (!s || s.pid !== String(req.params.pid || '')) return res.status(404).json({ error: 'esa subida ya no existe', mensaje: 'La subida ya no existe (¿se reinicio el servidor?): vuelve a pulsar "Extraer".' });
  subidasIndice.delete(id);
  try {
    if (!s.n) throw new Error('no llego ningun trozo');
    if (s.restaura) {   // v1.378: la copia de un navegador vuelve a su sitio con su misma version; el resumen no se toca
      const e = leeJsonSeguro(mdRuta(s.pid, s.k), null), iv = e && e.indiceVisor;
      if (!iv || String(iv.version) !== s.restaura.version) { rmrf(s.dir); return res.status(409).json({ error: 'cambio', mensaje: 'El modelo se volvio a extraer mientras tanto.' }); }
      if (s.n !== s.restaura.trozos || (s.restaura.bytes && s.bytes !== s.restaura.bytes)) throw new Error('la copia de este navegador no esta completa (' + s.n + ' de ' + s.restaura.trozos + ' trozos, ' + s.bytes + ' de ' + s.restaura.bytes + ' bytes)');
      guardaJson(path.join(s.dir, 'manifiesto.json'), Object.assign({ pid: s.pid, k: s.k, modelo: e.nombre }, iv, { restaurado: new Date().toISOString(), por: s.quien }));
      const final = mdVisorDir(s.pid, s.k);
      rmrf(final); fs.renameSync(s.dir, final);
      mdBitAnota(s.pid, s.k, e.nombre, { tipo: 'reposicion', version: e.versionLeida, indice: s.restaura.version, por: s.quien, origen: 'visor' });   // v1.469: no es una extraccion nueva
      return res.json({ estado: 'listo', restaurado: true, trozos: s.n, bytes: s.bytes, version: s.restaura.version });
    }
    const b = req.body || {}, rv = b.resumen || {};
    const v = Number(b.version) || 0; if (v > 0) s.m.version = v;   // la version que el visor abrio de verdad
    const fecha = new Date().toISOString();
    const iv = { version: id, trozos: s.n, bytes: s.bytes, parametros: Number(rv.params) || s.visor.parametros || 0, pares: Number(rv.pares) || s.visor.pares || 0, fecha, formato: 1 };
    guardaJson(path.join(s.dir, 'manifiesto.json'), Object.assign({ pid: s.pid, k: s.k, modelo: s.m.nombre }, iv));
    // en su sitio: fuera la carpeta anterior del modelo y el indice SQLite que hubiera (de una extraccion anterior)
    const fin = mdVisorDir(s.pid, s.k);
    rmrf(fin); fs.renameSync(s.dir, fin);
    tiPide('instala', [mdIndice(s.pid, s.k) + '.no-existe', mdIndice(s.pid, s.k)]).catch(() => {});
    const elementos = Number(rv.elementos) || s.visor.elementos || 0, objetos = Number(rv.objetos) || elementos;
    const r = { formato: (RX_MODELO.exec(s.m.nombre) || [])[1] || '', objetos, elementos, partes: 0, capasNiveles: 0,
      categorias: paresLimpios(rv.categorias, 500), familias: paresLimpios(rv.familias, 300), tipos: paresLimpios(rv.tipos, 300), niveles: paresLimpios(rv.niveles, 300), archivos: paresLimpios(rv.archivos, 200),
      params: [], catsCobertura: [], indiceMuestra: [], muestra: [], vista: { nombre: '', guid: '' }, origen: 'visor', indiceVisor: iv,
      diagnostico: ['indice del visor: ' + elementos.toLocaleString('es-PE') + ' elementos, ' + iv.parametros.toLocaleString('es-PE') + ' parametros, ' + iv.pares.toLocaleString('es-PE') + ' valores; ' + s.n + ' trozos, ' + (s.bytes / 1048576).toFixed(1) + ' MB' + (s.visor.modelos.length ? ' (' + s.visor.modelos.join(', ').slice(0, 200) + ')' : '')],
      completitud: { completo: true, recibidos: objetos, total: objetos, avisos: [] },
      pid: s.pid, k: s.k, nombre: s.m.nombre, ruta: s.m.ruta, versionLeida: s.m.version, fecha, quien: s.quien };
    if (s.m.geometria) r.geometria = s.m.geometria;   // v1.468: 'sin' (la principal) o 'con' sus mallas 3D
    { const md = mdMedida(b.medida); if (md) r.medida = md; }   // v1.468: cuanto tardo en el navegador de quien extrajo
    fs.mkdirSync(MODELOS_DIR, { recursive: true });
    const ruta = mdRuta(s.pid, s.k); guardaJson(ruta, r); try { respaldo.marca(ruta); } catch (e) {}
    mdBitAnota(s.pid, s.k, s.m.nombre, { tipo: 'extraccion', fecha, version: s.m.version, indice: id, por: s.quien, origen: 'visor', geometria: s.m.geometria, medida: r.medida, elementos, parametros: iv.parametros, pares: iv.pares });   // v1.469
    res.json({ estado: 'listo', elementos, parametros: iv.parametros, pares: iv.pares, trozos: s.n, bytes: s.bytes, version: id });
  } catch (e) { rmrf(s.dir); res.status(500).json({ error: sinTokens(e.message || String(e)) }); }
});
// (la v1.377 cerraba en un trabajo aparte que se consultaba; ya no hace falta: el cierre es instantaneo)
app.get('/api/modelos/:pid/indice/estado/:id', requireAuth, (req, res) => res.status(404).json({ error: 'ese cierre ya no existe', mensaje: 'Vuelve a pulsar "Extraer".' }));
/** v1.378: un trozo del indice del visor, para el portal (se manda comprimido tal cual; el navegador lo descomprime). */
app.get('/api/modelos/:pid/indice-visor/:n', requirePortal, (req, res) => {
  const pid = String(req.params.pid || ''), k = String((req.query && req.query.k) || ''), n = parseInt(req.params.n, 10);
  const dir = mdVisorDir(pid, k), man = leeJsonSeguro(path.join(dir, 'manifiesto.json'), null);
  if (!k || !man) return res.status(404).json({ error: 'sin-indice-visor', mensaje: 'El indice de este modelo no esta en el servidor (¿se perdio con un despliegue?): pulsa "Extraer de nuevo (en el visor)".' });
  if (req.query.v && String(req.query.v) !== String(man.version)) return res.status(409).json({ error: 'cambio', mensaje: 'El indice de este modelo cambio (alguien lo volvio a extraer): recarga la pagina.' });
  if (!(n >= 1 && n <= Number(man.trozos))) return res.status(404).json({ error: 'no-existe' });
  const f = path.join(dir, n + '.json.gz');
  if (!fs.existsSync(f)) return res.status(404).json({ error: 'no-existe' });
  // los bytes comprimidos tal cual: el portal guarda la copia en el navegador y los descomprime el (DecompressionStream);
  // ce=1 (un navegador sin DecompressionStream): con Content-Encoding, los descomprime el navegador
  res.set(Object.assign({ 'Cache-Control': 'private, max-age=31536000, immutable', 'Content-Length': String(fs.statSync(f).size) },
    req.query.ce === '1' ? { 'Content-Type': 'application/json; charset=utf-8', 'Content-Encoding': 'gzip' } : { 'Content-Type': 'application/octet-stream' }));
  fs.createReadStream(f).pipe(res);
});
// v1.375: el diagnostico del modelo (atributos, muestra de nodos con sus propiedades crudas y su clasificacion), para comparar con el visor
app.get('/api/modelos/:pid/diagnostico', requirePortal, (req, res) => {
  if (!modeloPermitido(req)) return res.status(403).json({ error: 'sin-permiso' });
  const pid = String(req.params.pid || ''), k = String((req.query && req.query.k) || '');
  const d = leeJsonSeguro(mdRuta(pid, k).replace(/\.json$/, '.diagnostico.json'), null);
  if (!d) return res.status(404).json({ error: 'sin-diagnostico', mensaje: 'Este modelo no tiene diagnostico: pulsa "Extraer de nuevo" (v1.375 o posterior).' });
  res.set('Content-Disposition', 'attachment; filename="diagnostico-' + String(d.nombre || 'modelo').replace(/[^\w.-]+/g, '_') + '.json"');
  res.json(JSON.parse(sinTokens(JSON.stringify(d))));
});
app.get('/api/modelos/:pid/tablero', requirePortal, (req, res) => mdConIndice(req, res, 'tablero', [mdFiltros(req.query || {})]));
app.get('/api/modelos/:pid/parametros', requirePortal, (req, res) => mdConIndice(req, res, 'parametros', []));
app.get('/api/modelos/:pid/llenado', requirePortal, (req, res) => mdConIndice(req, res, 'llenado', [mdFiltros(req.query || {}), req.query.conCero === '1']));
app.get('/api/modelos/:pid/valores', requirePortal, (req, res) => mdConIndice(req, res, 'valores', [mdFiltros(req.query || {}), Number(req.query.param) || 0, req.query.conCero === '1', 3000]));
app.get('/api/modelos/:pid/inventario', requirePortal, (req, res) => mdConIndice(req, res, 'inventario', [mdFiltros(req.query || {}), { cats: req.query.cats, cols: req.query.cols, q: req.query.q }]));

/*
 * v1.349 — EDICION DE PARAMETROS DESDE EL VISOR → REVIT.
 * El visor NO puede escribir en el RVT (lo que muestra es su traduccion). Por eso cada edicion
 * se REGISTRA aqui (elemento por su UniqueId o su ID de elemento + archivo, parametro, valor
 * anterior y nuevo, quien y cuando) y el complemento de Revit la aplica en el modelo: busca el
 * elemento, comprueba que el valor actual siga siendo el "anterior" (si no, es un conflicto y no
 * lo pisa), escribe y devuelve el resultado. Solo parametros (la geometria no se toca).
 */
const PARAM_ARCH = path.join(RAIZ_DATOS, 'param-cambios.json');
const REVIT_LLAVES_ARCH = path.join(RAIZ_DATOS, 'revit-llaves.json');
const RX_UID_REVIT = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}-[0-9a-f]{8}$/i;
function pcLee() { const a = leeJsonSeguro(PARAM_ARCH, []); return Array.isArray(a) ? a : []; }
function pcGuarda(a) { guardaJson(PARAM_ARCH, a.slice(-20000)); try { respaldo.marca(PARAM_ARCH); } catch (e) {} }
/** Valida un cambio pedido desde el visor. Pura. */
function pcValida(b) {
  const t = (v, n) => String(v == null ? '' : v).slice(0, n || 300);
  const uid = t(b && b.uid, 60).trim(), eid = t(b && b.eid, 14).trim();
  const okUid = RX_UID_REVIT.test(uid), okEid = /^\d{1,12}$/.test(eid);
  if (!okUid && !okEid) return { error: 'el elemento no trae identificador de Revit (ni UniqueId ni ID de elemento)' };
  const param = t(b.param, 120).trim();
  if (!param) return { error: 'falta el parametro' };
  if (/^__/.test(t(b.grupo))) return { error: 'parametro interno del visor: no existe en Revit' };
  if (t(b.nuevo, 2000) === t(b.antes, 2000)) return { error: 'el valor nuevo es igual al actual' };
  return { cambio: { proyecto: t(b.proyecto, 120), modelo: t(b.modelo, 200), archivo: t(b.archivo, 200), urn: t(b.urn, 400), dbId: +b.dbId || 0,
    uid: okUid ? uid : '', eid: okEid ? eid : '', elemento: t(b.elemento, 200), categoria: t(b.categoria, 120), param, grupo: t(b.grupo, 120),
    unidades: t(b.unidades, 30), antes: t(b.antes, 2000), nuevo: t(b.nuevo, 2000), nota: t(b.nota, 500) } };
}
/** Mismo elemento y mismo parametro (para no duplicar pendientes). Pura. */
function pcMismo(a, b) {
  return a.param === b.param && ((a.uid && a.uid === b.uid) || (!a.uid && !b.uid && a.eid === b.eid && String(a.archivo).toLowerCase() === String(b.archivo).toLowerCase()));
}
/** Agrega (o actualiza, si ya habia uno PENDIENTE del mismo elemento y parametro) un cambio. Pura sobre la lista. */
function pcAgrega(lista, c, quien, ahora) {
  const prev = lista.find(x => x.estado === 'pendiente' && pcMismo(x, c));
  if (prev) { Object.assign(prev, { nuevo: c.nuevo, nota: c.nota || prev.nota, quien, cuando: ahora }); return prev; }
  const nuevo = Object.assign({ id: 'pc' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7), estado: 'pendiente', quien, cuando: ahora, creado: ahora }, c);
  lista.push(nuevo);
  return nuevo;
}
app.get('/api/param-cambios', requirePortal, (req, res) => {
  const pr = String((req.query && req.query.proyecto) || ''), est = String((req.query && req.query.estado) || '');
  const l = pcLee().filter(x => (!pr || x.proyecto === pr) && (!est || x.estado === est));
  res.json({ cambios: l.slice(-3000).reverse(), puedeEditar: puedeEscribir(req) });
});
app.post('/api/param-cambios', requireAuth, express.json({ limit: '512kb' }), (req, res) => {
  if (!puedeEscribir(req)) return res.status(403).json({ error: 'solo-miembros', mensaje: 'Editar parametros es para miembros y el administrador.' });
  const pedidos = Array.isArray(req.body && req.body.cambios) ? req.body.cambios.slice(0, 500) : [];
  const lista = pcLee(), hechos = [], errores = [], ahora = new Date().toISOString(), quien = quienEs(req);
  for (const b of pedidos) { const v = pcValida(b); if (v.error) errores.push((b && b.param ? b.param + ': ' : '') + v.error); else hechos.push(pcAgrega(lista, v.cambio, quien, ahora)); }
  if (hechos.length) { try { pcGuarda(lista); } catch (e) { return res.status(500).json({ error: e.message }); } }
  res.json({ ok: true, guardados: hechos.length, errores, cambios: hechos });
});
app.post('/api/param-cambios/:id/:accion', requireAuth, (req, res) => {
  if (!puedeEscribir(req)) return res.status(403).json({ error: 'solo-miembros' });
  const accion = String(req.params.accion || '');
  if (!/^(anular|reintentar)$/.test(accion)) return res.status(400).json({ error: 'accion' });
  const lista = pcLee(), c = lista.find(x => x.id === req.params.id);
  if (!c) return res.status(404).json({ error: 'no existe' });
  if (accion === 'anular') { if (c.estado !== 'pendiente' && c.estado !== 'conflicto' && c.estado !== 'error') return res.status(409).json({ error: 'ya fue ' + c.estado }); c.estado = 'anulado'; }
  else { if (c.estado !== 'conflicto' && c.estado !== 'error') return res.status(409).json({ error: 'solo se reintenta un conflicto o un error' }); c.estado = 'pendiente'; c.forzar = !!(req.query && req.query.forzar); }
  c.historial = (c.historial || []).concat([{ accion, quien: quienEs(req), cuando: new Date().toISOString() }]).slice(-20);
  pcGuarda(lista);
  res.json({ ok: true, cambio: c });
});
// --- la llave del complemento de Revit (la crea el administrador; se guarda solo su huella) ---
const huellaLlave = (k) => require('crypto').createHash('sha256').update(String(k || '')).digest('hex');
function requireLlaveRevit(req, res, next) {
  const k = String(req.get('x-visor-llave') || '');
  const llaves = leeJsonSeguro(REVIT_LLAVES_ARCH, []) || [];
  const h = k.length >= 32 ? huellaLlave(k) : '';
  const l = h && llaves.find(x => x.huella === h && !x.revocada);
  if (!l) return res.status(401).json({ error: 'llave-invalida', mensaje: 'La llave del complemento no es valida (pidela al administrador del visor).' });
  l.uso = new Date().toISOString();
  try { guardaJson(REVIT_LLAVES_ARCH, llaves); } catch (e) {}
  req.llaveRevit = l.nombre;
  next();
}
app.post('/api/revit/llave', requireAuth, express.json({ limit: '4kb' }), (req, res) => {
  if (!(req.session && req.session.admin)) return res.status(403).json({ error: 'solo-administrador' });
  const llave = require('crypto').randomBytes(24).toString('hex');
  const llaves = leeJsonSeguro(REVIT_LLAVES_ARCH, []) || [];
  const nombre = String((req.body && req.body.nombre) || 'complemento').slice(0, 60);
  llaves.push({ id: 'rk' + Date.now().toString(36), nombre, huella: huellaLlave(llave), creada: new Date().toISOString(), por: quienEs(req) });
  guardaJson(REVIT_LLAVES_ARCH, llaves); try { respaldo.marca(REVIT_LLAVES_ARCH); } catch (e) {}
  res.json({ ok: true, llave, nombre });   // la llave se muestra UNA vez; aqui solo queda su huella
});
app.get('/api/revit/llaves', requireAuth, (req, res) => {
  if (!(req.session && req.session.admin)) return res.status(403).json({ error: 'solo-administrador' });
  res.json({ llaves: (leeJsonSeguro(REVIT_LLAVES_ARCH, []) || []).map(x => ({ id: x.id, nombre: x.nombre, creada: x.creada, uso: x.uso || '', revocada: !!x.revocada })) });
});
app.post('/api/revit/llave/:id/revocar', requireAuth, (req, res) => {
  if (!(req.session && req.session.admin)) return res.status(403).json({ error: 'solo-administrador' });
  const llaves = leeJsonSeguro(REVIT_LLAVES_ARCH, []) || [], l = llaves.find(x => x.id === req.params.id);
  if (!l) return res.status(404).json({ error: 'no existe' });
  l.revocada = true; guardaJson(REVIT_LLAVES_ARCH, llaves); try { respaldo.marca(REVIT_LLAVES_ARCH); } catch (e) {}
  res.json({ ok: true });
});
// --- lo que usa el complemento ---
app.get('/api/revit/cambios', requireLlaveRevit, (req, res) => {
  res.json({ cambios: pcLee().filter(x => x.estado === 'pendiente').map(x => ({ id: x.id, uid: x.uid || '', eid: x.eid || '', archivo: x.archivo || x.modelo || '',
    elemento: x.elemento || '', categoria: x.categoria || '', param: x.param, grupo: x.grupo || '', unidades: x.unidades || '', antes: x.antes, nuevo: x.nuevo,
    quien: x.quien || '', cuando: x.cuando || '', forzar: !!x.forzar })) });
});
/** Aplica a la lista los resultados que devuelve el complemento. Pura sobre la lista. */
function pcResultados(lista, resultados, por, ahora) {
  let n = 0;
  for (const r of resultados || []) {
    const c = lista.find(x => x.id === String(r && r.id));
    if (!c || c.estado !== 'pendiente') continue;
    const est = String(r.estado || '');
    if (!/^(aplicado|conflicto|error)$/.test(est)) continue;
    c.estado = est; n++;
    c.resultado = { cuando: ahora, por: String(por || '').slice(0, 120), encontrado: String(r.encontrado == null ? '' : r.encontrado).slice(0, 2000), mensaje: String(r.mensaje || '').slice(0, 500), documento: String(r.documento || '').slice(0, 200) };
  }
  return n;
}
app.post('/api/revit/resultado', requireLlaveRevit, express.json({ limit: '1mb' }), (req, res) => {
  const lista = pcLee();
  const por = [String((req.body && req.body.usuario) || ''), String((req.body && req.body.equipo) || ''), 'llave: ' + req.llaveRevit].filter(Boolean).join(' · ');
  const n = pcResultados(lista, req.body && req.body.resultados, por, new Date().toISOString());
  if (n) pcGuarda(lista);
  res.json({ ok: true, actualizados: n });
});

/*
 * v1.348 — "DOCUMENTACION EN FORMA" DEL PORTAL: EL MISMO REPORTE DEL VISOR, EN VIVO.
 * Con la sesion de quien mira: el censo de documentos (censaDocsTodo, con su cache de 10 min, la
 * MISMA que usa el visor) y las incidencias (censaPortafolio, con su cache), y el reporte se arma
 * con las funciones del visor (reporte-forma.js). Nada se reimplementa.
 */
const portalFormas = new Map();
/*
 * v1.353 — EL ANALISIS DE DOCUMENTOS SE GUARDA. Antes, cada visita al portal volvia a leer Forma
 * con la cuenta de quien miraba (lento, y un miembro sin permisos en el proyecto no podia). Ahora
 * lo lanza SOLO el administrador ("Actualizar analisis"); al terminar se guarda por proyecto (y va
 * al respaldo) y todos ven ESE analisis, con su fecha. El reporte se arma al pedirlo, con el plan
 * y las fechas clave vigentes (lo que se edite en la Curva S se ve sin volver a leer Forma).
 */
const FORMA_GUARDADA_DIR = path.join(RAIZ_DATOS, 'portal-forma');
function fgRuta(pid) { return path.join(FORMA_GUARDADA_DIR, String(pid || '').replace(/[^\w.-]/g, '_') + '.json'); }
/*
 * v1.422 — IREN SUR: EL ANALISIS SE LEIA ENTERO Y SE PERDIA AL REINICIARSE EL SERVIDOR. Erick (26/10/2026): "aparecieron los
 * dashboards, luego de eso desaparecieron los graficos... cuando vuelvo a seleccionar iren sur, de nuevo esta extrayendo todos
 * los datos, como si no hubiera extraido nada". El analisis se guardaba en el disco del servidor (que en Render se borra al
 * reiniciarse) y su copia en GitHub no llegaba: unos 80 MB de JSON, cifrados pasaban de los 100 MB que GitHub acepta por
 * archivo; la subida fallaba y se reintentaba cada 16 s leyendolo entero, hasta que el servidor se reinicio. Ahora:
 *   - se escribe por trozos (guardaJsonPorTrozos: sin el texto entero en memoria) y su respaldo va comprimido (unas 10 veces
 *     menos: respaldo-github.js), asi que llega a GitHub en segundos y sobrevive a los reinicios;
 *   - se anota en un indice chico (portal-forma-indice.json, que va al respaldo ANTES que el analisis): si un analisis falta
 *     (no llego al respaldo antes de un reinicio), el portal lo DICE en vez de volver a leer en silencio; y tras un reinicio,
 *     el proyecto y la nube de cada analisis salen del indice, sin leerlo entero;
 *   - el portal muestra al administrador si el analisis ya esta respaldado (fgRespaldoDe, /forma-respaldo).
 * Si no se pudo escribir, se dice (fgAnaliza lo anota en los avisos del trabajo), no se da por guardado.
 */
const FG_INDICE_ARCH = path.join(RAIZ_DATOS, 'portal-forma-indice.json');
function fgIndiceLee() { const x = leeJsonSeguro(FG_INDICE_ARCH, {}); return x && typeof x === 'object' && !Array.isArray(x) ? x : {}; }
function fgIndiceAnota(archivo, dato) {
  const ix = fgIndiceLee();
  ix[archivo] = dato;
  if (guardaJson(FG_INDICE_ARCH, ix)) { try { respaldo.marca(FG_INDICE_ARCH); } catch (e) {} }
}
function fgGuarda(pid, datos) {
  fs.mkdirSync(FORMA_GUARDADA_DIR, { recursive: true });
  const r = fgRuta(pid);
  if (!guardaJsonPorTrozos(r, datos)) throw new Error('no se pudo escribir en el disco del servidor');   // v1.422: (antes se daba por guardado igual)
  const d = datos || {};
  let tam = 0; try { tam = fs.statSync(r).size; } catch (e) {}
  try { fgIndiceAnota(path.basename(r), { pid, hub: d.hub || (((d.DF && d.DF.proys) || [])[0] || {}).hub || '', tam, fecha: d.fecha || '', quien: d.quien || '', archivos: d.archivos || 0, incidencias: d.incidencias || 0 }); } catch (e) {}   // (va al respaldo antes que el analisis)
  try { respaldo.marca(r); } catch (e) {}
  fgAnotaMeta(r, pid, datos);
}
/** v1.422: el respaldo del analisis guardado de un proyecto (para el administrador, en el portal). */
function fgRespaldoDe(pid) {
  const r = fgRuta(pid);
  if (!fs.existsSync(r)) return { estado: 'sin-datos' };
  if (!respaldo.activo) return { estado: 'apagado' };
  let e = {}; try { e = respaldo.estadoDe(r) || {}; } catch (x) { e = { estado: 'apagado' }; }
  let mb = 0; try { mb = Math.round(fs.statSync(r).size / 104857.6) / 10; } catch (x) {}
  return Object.assign({}, e, { error: e.error ? sinTokens(String(e.error)).slice(0, 240) : '', mbAnalisis: mb });
}
/*
 * v1.406 — DE CADA ANALISIS GUARDADO, LO POCO QUE HACE FALTA SIN LEERLO ENTERO. La actualizacion automatica (tras cada
 * informe) leia ENTERO cada analisis guardado (decenas de MB en un proyecto grande) solo para saber su proyecto y su nube,
 * y fgAnaliza lo volvia a leer entero solo para no pisar uno completo con uno incompleto. Con la instancia de 512 MB eso,
 * junto con lo demas de la corrida, la tumbaba. Aqui se recuerda (en memoria) el proyecto y la nube de cada archivo al
 * guardarlo o al leerlo; si el archivo cambio por fuera (otra fecha o tamano), se vuelve a leer como antes.
 */
const FG_META = new Map();   // archivo -> { pid, hub, mt, tam }
function fgAnotaMeta(ruta, pid, datos) {
  try { const st = fs.statSync(ruta), d = datos || {}; FG_META.set(path.basename(ruta), { pid, hub: d.hub || (((d.DF && d.DF.proys) || [])[0] || {}).hub || '', mt: st.mtimeMs, tam: st.size }); } catch (e) {}
}
function fgMetaDe(archivo) {
  const m = FG_META.get(archivo);
  if (!m) {
    // v1.422: tras un reinicio (el disco restaurado del respaldo) la memoria esta vacia: el proyecto y la nube salen del indice
    // (si el archivo es el mismo que se anoto: su tamano), sin leer entero el analisis
    if (typeof fgIndiceLee !== 'function') return null;
    try {
      const x = fgIndiceLee()[archivo], st = fs.statSync(path.join(FORMA_GUARDADA_DIR, archivo));
      if (x && x.pid) { const n = { pid: x.pid, hub: x.hub || '', mt: st.mtimeMs, tam: st.size }; FG_META.set(archivo, n); return n; }   // (el proyecto y la nube no dependen de la version del archivo)
    } catch (e) {}
    return null;
  }
  try { const st = fs.statSync(path.join(FORMA_GUARDADA_DIR, archivo)); if (st.mtimeMs === m.mt && st.size === m.tam) return m; } catch (e) {}
  FG_META.delete(archivo); return null;
}
/** Arma el reporte desde lo guardado, con el plan vigente. Pura salvo por leer el plan. */
// v1.356: los conversores de la instantanea (los mismos del informe) viajan al reporte: asi el portal arma sus graficos con la SELECCION de carpetas
const PORTAL_CONVERSOR = [infEstadoDoc, infDetalleDocs, infDetalleFi].map(f => f.toString()).join('\n');
function fgReporte(pid, g, op) {
  // v1.381: al ENLACE COMPARTIDO no va la "Estimacion de avance" (a pedido: es para otros fines): ni el plan, ni las
  // fechas clave, ni la meta de la Curva S (de ningun proyecto). Lo demas del reporte no depende de ellos.
  const sinPlan = !!(op && op.sinPlan);
  const planes = sinPlan ? {} : (leeJsonSeguro(CS_PLANES_ARCH, {}) || {}), pl = planes[pid] || {};
  const d = g.DF || {};
  const DFp = { filas: d.filas || [], proys: d.proys || [], f: {}, conEstado: !!d.conEstado, recorte: false, rev: null, revs: d.revs || [], rondasN: null, cs: false,
                csPlan: pl.plan || { total: '', fin: '' }, hitos: pl.hitos || [], tot2: pl.tot2 || '', fr: '', frDia: null, met: false };
  return require('./reporte-forma').armaReporteForma(DFp, { incid: g.incid || [], flujos: g.flujos || [], hoy: g.hoy || '', llave: pid, planes, conversor: PORTAL_CONVERSOR });
}
/*
 * v1.418 — EL PORTAFOLIO: UN SOLO ANALISIS CON TODOS LOS PROYECTOS. Erick (26/10/2026): la pantalla inicial del portal ya no
 * lleva los KPI y barras de las instantaneas, sino los graficos del tablero del proyecto (seleccion de carpetas, estado de
 * revision, acumulado de incidencias, flujos e incidencias, tipo de documento, matriz) para TODOS los proyectos a la vez, y
 * al elegir un proyecto, los de ese. Aqui se unen los analisis guardados (portal-forma/<pid>.json) en un solo DF: cada
 * proyecto con su indice p (filas, revisiones, incidencias y flujos), y se arma el MISMO reporte del visor (fgReporte) con
 * el id __portafolio. Se guarda en memoria el HTML armado y se rehace solo cuando cambia algun analisis (fecha o tamano).
 * Memoria: se lee un analisis a la vez y solo quedan sus filas en el DF unido.
 */
const PORT_PID = '__portafolio';
/*
 * v1.419 — EL REPORTE SE ARMA EN EL NAVEGADOR; EL SERVIDOR SOLO MANDA LA PLANTILLA Y EL ARCHIVO. La v1.418 unia en el
 * servidor los analisis de todos los proyectos en un solo reporte: con IREN Sur (73.000 documentos) se paso de la memoria de la
 * instancia (512 MB), Render la reinicio y el portal entero dio 502 (hasta los proyectos sueltos). Y aun un solo proyecto
 * grande costaba: leer su archivo entero, armar el HTML con todos los datos dentro y mandarlo. Ahora:
 *   - /forma-guardada devuelve la PLANTILLA del reporte (el mismo reporte del visor, armado con UNA fila de relleno: casi nada
 *     de memoria) y el navegador le inyecta los datos;
 *   - /forma-datos manda el archivo del analisis guardado tal cual, en flujo (sin leerlo a memoria), comprimido;
 *   - el portafolio es la misma plantilla y, en el navegador, los datos de cada proyecto se van trayendo UNO POR UNO (lo que ya
 *     esta corrido) y los graficos se van actualizando conforme llegan.
 * El contrato anterior (html con los datos dentro) sigue valiendo para quien lo mande (?completo=1; las baterias lo usan).
 */
const FG_STUB_FILA = { nombre: '__relleno__.pdf', ruta: '__relleno__', nivel1: '__relleno__', nivel2: '', nivel3: '', desc: '', estado: '', flujo: '', flujoId: '', fPrim: '2026-01-01T00:00:00Z', fUlt: '2026-01-01T00:00:00Z', quien: '', quienUlt: '', version: 1, peso: 0, p: 0, k: '__relleno__' };
function fgPlantilla(pid, op) {
  return fgReporte(pid, { DF: { filas: [Object.assign({}, FG_STUB_FILA)], proys: [{ id: pid, nombre: pid, hub: '' }], revs: [], conEstado: true }, incid: [], flujos: [], hoy: '' }, op);
}
function fgPortafolioArchivos(permitido) {
  let lista = [];
  try { lista = fs.readdirSync(FORMA_GUARDADA_DIR).filter(a => /\.json$/.test(a) && !/^__/.test(a) && !/\.meta\.json$/.test(a)).sort(); } catch (e) {}
  const out = [];
  for (const a of lista) {
    const pid = a.replace(/\.json$/, '');
    if (permitido && !permitido(pid)) continue;
    try { const st = fs.statSync(path.join(FORMA_GUARDADA_DIR, a)); const m = fgMetaDe(a); out.push({ a, pid, mt: st.mtimeMs, tam: st.size, hub: (m && m.hub) || '' }); } catch (e) {}
  }
  return out;
}
/** La lista de los analisis guardados (sin leerlos): proyecto, fecha del archivo, tamano y firma; y la plantilla del reporte. */
function fgPortafolioApi(req, res) {
  const permitido = req.enlaceOk && req.enlaceOk.proyectos ? (pid) => req.enlaceOk.proyectos.includes(pid) : null;
  const archivos = fgPortafolioArchivos(permitido);
  const firma = crypto.createHash('sha1').update(archivos.map(x => x.a + ':' + x.mt + ':' + x.tam).join('|')).digest('hex');
  const proyectos = archivos.map(x => ({ id: x.pid, hub: x.hub, mt: x.mt, tam: x.tam, fecha: new Date(x.mt).toISOString(), firma: crypto.createHash('sha1').update(x.a + ':' + x.mt + ':' + x.tam).digest('hex').slice(0, 12) }));
  if (!archivos.length) return res.set('Cache-Control', 'no-store').json({ estado: 'sin-datos', puedeActualizar: false, portafolio: { proyectos: [], firma } });
  try {
    res.set('Cache-Control', 'no-store').json({ estado: 'listo', plantilla: true, html: fgPlantilla(PORT_PID, { sinPlan: true }), puedeActualizar: false, portafolio: { proyectos, firma } });
  } catch (e) { res.set('Cache-Control', 'no-store').json({ estado: 'error', error: sinTokens(e.message || String(e)), puedeActualizar: false, portafolio: { proyectos, firma } }); }
}
/** El archivo del analisis guardado, tal cual y en flujo (comprimido por el middleware): el navegador lo arma. */
function formaDatosApi(req, res) {
  const pid = String(req.params.pid || '');
  if (req.enlaceOk && req.enlaceOk.proyectos && !req.enlaceOk.proyectos.includes(pid)) return res.status(403).json({ error: 'fuera-del-enlace', mensaje: 'Ese proyecto no esta en este enlace.' });
  const ruta = fgRuta(pid);
  if (!fs.existsSync(ruta)) return res.status(404).json({ error: 'sin-datos' });
  res.set('Content-Type', 'application/json; charset=utf-8'); res.set('Cache-Control', 'no-store');
  const st = fs.createReadStream(ruta);
  st.on('error', () => { try { res.status(500).end(); } catch (x) {} });
  st.pipe(res);
}
app.get('/api/portal/:pid/forma-datos', requirePortal, formaDatosApi);
// v1.422: si el analisis guardado ya esta en el respaldo de GitHub (el portal lo consulta tras guardarlo, hasta que suba)
app.get('/api/portal/:pid/forma-respaldo', requirePortal, (req, res) => {
  if (!(req.session && req.session.admin) || req.enlaceOk) return res.status(403).json({ error: 'solo-administrador' });
  res.set('Cache-Control', 'no-store').json(fgRespaldoDe(String(req.params.pid || '')));
});
app.get('/api/portal/:pid/forma-guardada', requirePortal, formaGuardadaApi);
function formaGuardadaApi(req, res) {
  const pid = String(req.params.pid || ''), admin = !!(req.session && req.session.admin && !req.enlaceOk);
  if (pid === PORT_PID) return fgPortafolioApi(req, res);   // v1.418: todos los proyectos a la vez; v1.419: la lista y la plantilla
  if (req.enlaceOk && req.enlaceOk.proyectos && !req.enlaceOk.proyectos.includes(pid)) return res.status(403).json({ error: 'fuera-del-enlace', mensaje: 'Ese proyecto no esta en este enlace.' });   // v1.367
  if (!fs.existsSync(fgRuta(pid))) {
    // v1.422: si el indice dice que HUBO un analisis y ya no esta (no llego al respaldo antes de un reinicio), se dice
    let perdido = null; try { const x = fgIndiceLee()[path.basename(fgRuta(pid))]; if (x && x.fecha) perdido = { fecha: x.fecha, archivos: x.archivos || 0, incidencias: x.incidencias || 0, quien: x.quien || '' }; } catch (e) {}
    return res.json(Object.assign({ estado: 'sin-datos', puedeActualizar: admin }, perdido && admin ? { perdido } : {}));
  }
  // v1.419: la plantilla (sin datos); el navegador trae el archivo con /forma-datos y arma el reporte
  if (String((req.query || {}).completo || '') !== '1') {
    try { return res.set('Cache-Control', 'no-store').json(Object.assign({ estado: 'listo', plantilla: true, html: fgPlantilla(pid, { sinPlan: !!req.enlaceOk }), puedeActualizar: admin }, admin ? { respaldo: fgRespaldoDe(pid) } : {})); }   // v1.422: + respaldo
    catch (e) { return res.json({ estado: 'error', error: sinTokens(e.message || String(e)), puedeActualizar: admin }); }
  }
  const g = leeJsonSeguro(fgRuta(pid), null);
  if (!g || !g.DF) return res.json({ estado: 'sin-datos', puedeActualizar: admin });
  try {
    res.json({ estado: 'listo', html: fgReporte(pid, g, { sinPlan: !!req.enlaceOk }), archivos: g.archivos || 0, incidencias: g.incidencias || 0, fecha: g.fecha || '', quien: g.quien || '', avisos: g.avisos || [], puedeActualizar: admin,
      conFlujos: Array.isArray(g.flujos), completitud: g.completitud || null, chinchetas: !!g.chinchetas, estadosForma: !!g.estadosForma, verificacion: g.verificacion || null, nombres: g.nombres || null });   // v1.412: nombres   // v1.411: verificacion   // v1.410: estadosForma   // v1.356; v1.358: completitud; v1.408: chinchetas (el analisis ya las guarda)
  } catch (e) { res.json({ estado: 'error', error: sinTokens(e.message || String(e)), puedeActualizar: admin }); }
}

/*
 * v1.354 — EL PORTAL COMPARTIDO POR ENLACE (a pedido: "cualquier usuario pueda ver el contenido").
 * El administrador crea un enlace con nombre y fecha de vencimiento; quien lo abre ve el portal
 * (lo guardado: instantaneas y analisis de documentos) sin cuenta de Autodesk ni licencia, en solo
 * lectura: los graficos y tablas se filtran y agrandan. v1.381: sin la "Estimacion de avance" (no se le
 * manda el plan, las fechas clave ni la meta: fgReporte sinPlan). Nunca se lee Forma desde
 * un enlace. Cada enlace se revoca al instante y registra sus accesos. En el disco va la huella del
 * codigo y el codigo cifrado (para que el administrador lo pueda volver a copiar).
 */
const ENLACES_ARCH = path.join(RAIZ_DATOS, 'portal-enlaces.json');
const enLee = () => { const a = leeJsonSeguro(ENLACES_ARCH, []); return Array.isArray(a) ? a : []; };
function enGuarda(a) { guardaJson(ENLACES_ARCH, a); try { respaldo.marca(ENLACES_ARCH); } catch (e) {} }
const enHuella = (c) => crypto.createHash('sha256').update('enlace|' + String(c || '')).digest('hex');
/** ¿Sigue valido? (no revocado y no vencido: vale hasta el final del dia de vencimiento, hora de Peru). Pura. */
function enVigente(e, ahora) {
  if (!e || e.revocado) return false;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(e.vence || ''))) return false;
  return (ahora || Date.now()) <= Date.parse(e.vence + 'T23:59:59-05:00');
}
function requireEnlace(req, res, next) {
  const s = req.session && req.session.enlace;
  const e = s && enLee().find(x => x.id === s.id);
  if (!enVigente(e)) {
    if (req.session) delete req.session.enlace;
    return res.status(401).json({ error: 'enlace-vencido', mensaje: 'Este enlace vencio o fue revocado. Pide uno nuevo al administrador del visor.' });
  }
  req.enlaceOk = { id: e.id, nombre: e.nombre, vence: e.vence, proyectos: Array.isArray(e.proyectos) && e.proyectos.length ? e.proyectos.map(String) : null,   // v1.367: null = todos
    ve: enVeDe(e) };   // v1.452: lo que ve ademas («Aconex»)
  next();
}
app.get('/portal/v/:codigo', (req, res) => {
  const lista = enLee(), h = enHuella(req.params.codigo), e = lista.find(x => x.huella === h);
  if (!enVigente(e)) {
    return res.status(404).type('html').send('<!doctype html><meta charset="utf-8"><title>Enlace no valido</title><body style="font:15px system-ui;padding:40px;color:#1f2d3a">' +
      '<h2>Este enlace no es valido, vencio o fue revocado.</h2><p>Pide uno nuevo al administrador del Visor BIM ANIN.</p></body>');
  }
  req.session.enlace = { id: e.id };
  e.accesos = (e.accesos || 0) + 1; e.ultimo = new Date().toISOString();
  try { enGuarda(lista); } catch (x) {}
  let html = '';
  try { html = fs.readFileSync(path.join(__dirname, 'public', 'portal.html'), 'utf8'); } catch (x) { return res.status(500).send('portal no disponible'); }
  html = html.replace('<head>', '<head>\n<base href="/"><meta name="robots" content="noindex,nofollow">');   // los scripts se piden desde la raiz
  res.set('Cache-Control', 'no-store').type('html').send(html);
});
app.get('/api/enlace/portal', requireEnlace, portalApi);
app.get('/api/enlace/forma-guardada/:pid', requireEnlace, formaGuardadaApi);
app.get('/api/enlace/forma-datos/:pid', requireEnlace, formaDatosApi);   // v1.419

/*
 * v1.403 — LA CLASIFICACION DE LAS INCIDENCIAS POR DESCRIPCION (portal, "Flujos de trabajo e incidencias").
 * Muchas incidencias comparten la misma descripcion: al costado del cuadro "Descripcion de las incidencias" se marca,
 * POR GRUPO (la descripcion sin espacios de mas: la misma clave con la que el cuadro las agrupa), si la levanta la
 * Especialidad (e), Otra especialidad de diseno (o) o BIM (b). Se guarda AQUI, para todos: un archivo por proyecto
 * en el disco de datos (escritura atomica) y su respaldo en GitHub, con quien y cuando marco cada grupo.
 * - Un grupo nunca se borra: desmarcar las tres lo deja en ceros. Asi, si dos copias del respaldo se unen (al
 *   desplegar conviven dos instancias), gana la mas reciente de cada grupo y lo desmarcado no revive.
 * - CONFLICTOS: cada cambio dice que casillas VEIA quien marco (vio). Si lo guardado ya no es eso (otra persona u otra
 *   pestana lo cambio despues), el cambio NO se aplica y se devuelve lo guardado, para que el portal lo muestre y lo
 *   diga. Asi nadie pisa sin saberlo lo que marco otro, ni una cola vieja reenviada (tras un corte, o al volver a abrir
 *   el portal) deshace lo que se marco despues.
 * - Lo que se responde al guardar es lo que se RELEE del disco despues de escribir (no lo que se mando).
 * - Si el archivo existe y no se puede leer: se recupera la copia del respaldo de GitHub (una sola recuperacion a la vez
 *   por proyecto, y si mientras se esperaba alguien ya lo arreglo, no se pisa). Si GitHub no responde, NO se guarda nada
 *   (503) hasta que responda: empezar de nuevo subiria un archivo casi vacio encima de la copia buena. Solo si GitHub
 *   confirma que no hay copia (o el respaldo esta apagado) se aparta el danado (como .json, que tambien va al respaldo)
 *   y se empieza de nuevo, avisando.
 * Leen los miembros y el administrador, y el enlace compartido (solo lectura, solo sus proyectos); escriben los
 * miembros y el administrador.
 */
const CLASIF_DIR = path.join(RAIZ_DATOS, 'clasif-incidencias');
const clasifRuta = (pid) => path.join(CLASIF_DIR, 'clasif-' + seguro(pid) + '.json');
const CLASIF_OPC = ['e', 'o', 'b'];
const CLASIF_MALAS = new Set(['__proto__', 'constructor', 'prototype']);
const CLASIF_MAX_CAMBIOS = 5000, CLASIF_MAX_GRUPOS = 100000;
const clasifDuradero = () => !!(process.env.DATOS_DIR || respaldo.activo);
/** El error del ultimo intento de subir a GitHub ESTE archivo ('' si subio bien o el respaldo esta apagado). */
const clasifRespaldoError = (pid) => { try { return respaldo.activo ? String(respaldo.errorDe(clasifRuta(pid)) || '') : ''; } catch (e) { return ''; } };
let CLASIF_ULTIMO = 0;
/** La hora de un cambio, siempre creciente (dos cambios en el mismo milisegundo no comparten "cuando"). */
const clasifAhora = () => { let t = Date.now(); if (t <= CLASIF_ULTIMO) t = CLASIF_ULTIMO + 1; CLASIF_ULTIMO = t; return new Date(t).toISOString(); };
/** La clave de un grupo: la descripcion sin espacios de mas (la del cuadro del portal). Pura. */
function clasifClave(t) { return String(t == null ? '' : t).replace(/\s+/g, ' ').trim(); }
/**
 * Aplica cambios [{ k, e, o, b, vio }] (por grupo: alta o cambio) a una COPIA del documento { <descripcion>: { e, o, b,
 * quien, cuando } }. Un cambio igual a lo guardado no lo toca (conserva quien y cuando, lo haya marcado quien sea).
 * Con vio ({ e, o, b }: las casillas que veia quien marco; o una lista de ellas: lo que veia y lo que ya habia enviado sin
 * saber si llego), si lo guardado ya no es nada de eso, el cambio NO se aplica: va a conflictos con lo guardado. Pura.
 */
function clasifAplica(doc, cambios, quien, cuando) {
  const base = doc && typeof doc === 'object' && !Array.isArray(doc) ? doc : {};
  const out = {};
  for (const k of Object.keys(base)) if (!CLASIF_MALAS.has(k) && base[k] && typeof base[k] === 'object') out[k] = base[k];
  const hechos = {}, conflictos = {};
  let n = 0;
  for (const c of (Array.isArray(cambios) ? cambios : []).slice(0, CLASIF_MAX_CAMBIOS)) {
    const k = clasifClave(c && c.k);
    if (!k || k.length > 2000 || CLASIF_MALAS.has(k)) continue;
    const g = { e: c.e ? 1 : 0, o: c.o ? 1 : 0, b: c.b ? 1 : 0 };
    const a = Object.prototype.hasOwnProperty.call(out, k) ? out[k] : null;
    if (a && CLASIF_OPC.every(x => (a[x] ? 1 : 0) === g[x])) { hechos[k] = a; continue; }
    if (!a && !g.e && !g.o && !g.b) { hechos[k] = { e: 0, o: 0, b: 0, quien: '', cuando: '' }; continue; }   // desmarcar lo que nunca se marco: nada que guardar
    // vio: lo que veia (o una lista: lo que veia y lo que ya habia enviado sin saber si llego: tambien vale)
    const vios = Array.isArray(c.vio) ? c.vio.filter(v => v && typeof v === 'object').slice(0, 8) : (c.vio && typeof c.vio === 'object' ? [c.vio] : null);
    if (vios && vios.length && !vios.some(v => CLASIF_OPC.every(x => (v[x] ? 1 : 0) === (a && a[x] ? 1 : 0)))) { conflictos[k] = a || { e: 0, o: 0, b: 0, quien: '', cuando: '' }; continue; }
    out[k] = hechos[k] = Object.assign(g, { quien: String(quien || '').slice(0, 120), cuando: String(cuando || '') });
    n++;
  }
  return { doc: out, hechos, conflictos, n };
}
/** Lee el archivo de un proyecto: { doc, ilegible }. Solo "no existe" es vacio: lo que existe y no se entiende (o no se puede leer) NO. */
function clasifLee(pid) {
  const ruta = clasifRuta(pid);
  let txt = null;
  try { txt = fs.readFileSync(ruta, 'utf8'); } catch (e) { return e && e.code === 'ENOENT' ? { doc: {}, ilegible: false } : { doc: {}, ilegible: true }; }
  try {
    const d = JSON.parse(txt);
    if (d && typeof d === 'object' && !Array.isArray(d)) return { doc: d, ilegible: false };
  } catch (e) {}
  return { doc: {}, ilegible: true };
}
/**
 * Si la copia del disco esta danada: la del respaldo de GitHub (si se entiende, vuelve al disco). Una sola a la vez por
 * proyecto. { doc } (recuperada, o ya arreglada por otro mientras se esperaba: yaEstaba) | { noHay } (GitHub confirma
 * que no hay copia, o la que hay tampoco se entiende, o el respaldo esta apagado) | { error } (no se pudo saber).
 */
const CLASIF_RECUP = new Map();
function clasifRecupera(pid) {
  if (CLASIF_RECUP.has(pid)) return CLASIF_RECUP.get(pid);
  const p = (async () => {
    if (!respaldo.activo) return { noHay: true };
    const ruta = clasifRuta(pid);
    let a;
    try { a = await respaldo.leeActual(respaldo.relDe(ruta)); } catch (e) { a = { estado: 'error', error: e.message }; }
    const ahora = clasifLee(pid);   // mientras se esperaba a GitHub alguien pudo arreglarlo: lo de ahora manda
    if (!ahora.ilegible) return { doc: ahora.doc, yaEstaba: true };
    if (a.estado === 'no-existe' || a.estado === 'apagado') return { noHay: true };
    if (a.estado !== 'ok') return { error: a.error || 'el respaldo de GitHub no respondio' };
    let d = null;
    try { d = JSON.parse(a.texto); } catch (e) { d = null; }
    if (!d || typeof d !== 'object' || Array.isArray(d)) return { noHay: true };
    try { fs.mkdirSync(CLASIF_DIR, { recursive: true }); } catch (e) {}
    if (!guardaJson(ruta, d)) return { error: 'no se pudo escribir en el disco la copia recuperada' };
    console.warn('[CLASIF] ' + ruta + ' estaba danado: se recupero la copia del respaldo de GitHub');
    return { doc: d };
  })().finally(() => CLASIF_RECUP.delete(pid));
  CLASIF_RECUP.set(pid, p);
  return p;
}
async function clasifLeeApi(req, res) {
  const pid = String(req.params.pid || '');
  if (!pid) return res.status(400).json({ error: 'proyecto' });
  if (req.enlaceOk && req.enlaceOk.proyectos && !req.enlaceOk.proyectos.includes(pid)) return res.status(403).json({ error: 'fuera-del-enlace', mensaje: 'Ese proyecto no esta en este enlace.' });
  let l = clasifLee(pid), aviso = '', bloquea = false;
  if (l.ilegible) {
    const rec = await clasifRecupera(pid);
    if (rec.doc) { l = { doc: rec.doc, ilegible: false }; if (!rec.yaEstaba) aviso = 'La copia del servidor estaba danada: se recupero la del respaldo de GitHub.'; }
    else if (rec.error) { bloquea = true; aviso = 'La clasificacion guardada esta danada y el respaldo de GitHub no respondio (' + rec.error + '): no se puede marcar hasta que responda (para no pisar la copia buena). Vuelve a abrir el proyecto en un momento.'; }
    else aviso = 'La clasificacion guardada de este proyecto esta danada y no hay copia en el respaldo: al guardar se apartara una copia y se empezara de nuevo. Restaura desde tu ultimo respaldo exportado.';
  }
  res.set('Cache-Control', 'no-store').json({ grupos: l.doc, puedeEditar: !req.enlaceOk && puedeEscribir(req) && !bloquea, duradero: clasifDuradero(),
    quien: req.enlaceOk ? '' : quienEs(req), aviso, respaldoError: req.enlaceOk ? '' : clasifRespaldoError(pid) });
}
app.get('/api/portal/:pid/clasif-incid', requirePortal, clasifLeeApi);
app.get('/api/enlace/clasif-incid/:pid', requireEnlace, clasifLeeApi);
app.post('/api/portal/:pid/clasif-incid', requirePortal, express.json({ limit: '2mb', type: ['application/json', 'text/plain'] }), async (req, res) => {   // text/plain: lo que manda el portal al cerrarse (sendBeacon)
  if (req.enlaceOk || !puedeEscribir(req)) return res.status(403).json({ error: 'solo-miembros', mensaje: 'La clasificacion la guardan los miembros y el administrador del portal.' });
  // la cookie es sameSite=lax; ademas, lo que llega como text/plain (sendBeacon: sin la proteccion del navegador para JSON)
  // y dice venir de OTRO sitio no escribe
  const origen = String(req.headers.origin || '');
  if (!req.is('application/json') && origen && origen !== 'null') { let h = ''; try { h = new URL(origen).host; } catch (e) {} if (h !== String(req.get('host') || '')) return res.status(403).json({ error: 'origen' }); }
  const pid = String(req.params.pid || '');
  const cambios = req.body && req.body.cambios;
  if (!pid) return res.status(400).json({ error: 'proyecto' });
  if (!Array.isArray(cambios) || !cambios.length) return res.status(400).json({ error: 'sin-cambios', mensaje: 'No llego ningun cambio.' });
  if (cambios.length > CLASIF_MAX_CAMBIOS) return res.status(413).json({ error: 'demasiados', mensaje: 'Son mas de ' + CLASIF_MAX_CAMBIOS + ' cambios en un solo envio: mandalos por partes.' });
  const ruta = clasifRuta(pid);
  let l = clasifLee(pid), aviso = '';
  if (l.ilegible) {   // no se pisa a ciegas: primero el respaldo de GitHub; si no hay copia, se aparta la danada (y va al respaldo)
    const rec = await clasifRecupera(pid);
    if (rec.error) return res.status(503).json({ error: 'respaldo-no-responde', mensaje: 'La clasificacion guardada esta danada y el respaldo de GitHub no respondio: no se guardo nada (se reintenta).' });
    l = clasifLee(pid);   // se relee justo antes de aplicar (desde aqui no se espera nada: nadie mas escribe en medio)
    if (!l.ilegible) { if (rec.doc && !rec.yaEstaba) aviso = 'La copia del servidor estaba danada: se recupero la del respaldo de GitHub.'; }
    else {
      const aparte = ruta.replace(/\.json$/, '') + '.ilegible-' + Date.now() + '.json';
      try { fs.copyFileSync(ruta, aparte); try { respaldo.marca(aparte); } catch (e) {} }
      catch (e) { if (fs.existsSync(ruta)) return res.status(500).json({ error: 'ilegible', mensaje: 'La clasificacion guardada esta danada y no se pudo apartar: no se guardo nada (avisa al administrador).' }); }
      console.warn('[CLASIF] ' + ruta + ' no se podia leer: se aparto en ' + path.basename(aparte) + ' y se escribe de nuevo');
      aviso = 'La clasificacion guardada estaba danada: se aparto una copia (' + path.basename(aparte) + ') y se empezo de nuevo. Restaura desde tu ultimo respaldo exportado.';
    }
  }
  const r = clasifAplica(l.doc, cambios, quienEs(req), clasifAhora());
  if (r.n) {
    if (Object.keys(r.doc).length > CLASIF_MAX_GRUPOS) return res.status(413).json({ error: 'demasiados-grupos', mensaje: 'Demasiadas descripciones clasificadas en un proyecto.' });
    try { fs.mkdirSync(CLASIF_DIR, { recursive: true }); } catch (e) {}
    if (!guardaJson(ruta, r.doc)) return res.status(500).json({ error: 'no-se-pudo-guardar', mensaje: 'El servidor no pudo escribir la clasificacion en su disco: no se guardo.' });
    try { respaldo.marca(ruta); } catch (e) {}
  }
  const leido = r.n ? clasifLee(pid) : { doc: r.doc, ilegible: false };
  const igual = !leido.ilegible && Object.keys(r.hechos).every(k => { const g = r.hechos[k], d = Object.prototype.hasOwnProperty.call(leido.doc, k) ? leido.doc[k] : null;
    return d ? CLASIF_OPC.every(x => (d[x] ? 1 : 0) === (g[x] ? 1 : 0)) : !g.e && !g.o && !g.b; });
  if (!igual) return res.status(500).json({ error: 'no-verificado', mensaje: 'Lo guardado no quedo en el disco del servidor como se envio: no se guardo.' });
  const grupos = {};
  for (const k of Object.keys(r.hechos)) grupos[k] = Object.prototype.hasOwnProperty.call(leido.doc, k) ? leido.doc[k] : r.hechos[k];
  res.json({ ok: true, guardados: r.n, grupos, conflictos: r.conflictos, total: Object.keys(leido.doc).length, duradero: clasifDuradero(), aviso, respaldoError: clasifRespaldoError(pid) });
});
/*
 * v1.421 — LA CATEGORIA DE LOS GRUPOS DE INCIDENCIAS (Contractuales / Planimetricas / Diseno / Otros), FIJADA A MANO. La
 * automatica sale de las palabras de las reglas (en el navegador); lo que el usuario fija en la agrupacion se guarda aqui,
 * por DESCRIPCION (los numeros G1, G2... cambian con cada analisis; la descripcion no): { <descripcion>: { c, quien, cuando } },
 * un archivo por proyecto (clasif-categorias/cat-<proyecto>.json), al respaldo. La leen todos los que ven el portal (tambien el
 * enlace); la fijan los miembros y el administrador (como la clasificacion Especialidad / Otra Esp. / BIM).
 */
const CAT_DIR = path.join(RAIZ_DATOS, 'clasif-categorias');
const CAT_COD = new Set(['C', 'P', 'D', 'K', 'O']);   // v1.423: + K, "Criterio constructivo" (obra en ejecucion)
const catRuta = (pid) => path.join(CAT_DIR, 'cat-' + seguro(pid) + '.json');
function catLee(pid) { const d = leeJsonSeguro(catRuta(pid), {}); return d && typeof d === 'object' && !Array.isArray(d) ? d : {}; }
// v1.423: lo clasificado con IA (por descripcion, con su porque), aparte de lo fijado a mano (que siempre manda)
const catIaRuta = (pid) => path.join(CAT_DIR, 'ia-' + seguro(pid) + '.json');
function catIaLee(pid) { const d = leeJsonSeguro(catIaRuta(pid), {}); return d && typeof d === 'object' && !Array.isArray(d) ? d : {}; }
/** Aplica cambios [{ k, c }] (c: C, P, D, K u O; vacio = vuelve a la automatica) a una copia. Pura. */
function catAplica(doc, cambios, quien, cuando) {
  const out = {};
  for (const k of Object.keys(doc || {})) if (!CLASIF_MALAS.has(k) && doc[k] && CAT_COD.has(doc[k].c)) out[k] = doc[k];
  let n = 0;
  for (const ch of (Array.isArray(cambios) ? cambios : []).slice(0, CLASIF_MAX_CAMBIOS)) {
    const k = clasifClave(ch && ch.k), c = String((ch && ch.c) || '').toUpperCase();
    if (!k || k.length > 2000 || CLASIF_MALAS.has(k)) continue;
    if (!c) { if (Object.prototype.hasOwnProperty.call(out, k)) { delete out[k]; n++; } continue; }
    if (!CAT_COD.has(c)) continue;
    if (out[k] && out[k].c === c) continue;
    out[k] = { c, quien: String(quien || '').slice(0, 120), cuando: String(cuando || '') }; n++;
  }
  return { doc: out, n };
}
function catLeeApi(req, res) {
  const pid = String(req.params.pid || '');
  if (!pid) return res.status(400).json({ error: 'proyecto' });
  const permitido = (x) => !(req.enlaceOk && req.enlaceOk.proyectos) || req.enlaceOk.proyectos.includes(x);
  const docs = {}, ia = {};
  if (pid === PORT_PID) {   // el portafolio: las de todos los proyectos (los del enlace, si es un enlace)
    let lista = []; try { lista = fs.readdirSync(CAT_DIR).filter(a => /^(cat|ia)-.*\.json$/.test(a)); } catch (e) {}
    for (const a of lista) {
      const ia1 = /^ia-/.test(a), id = a.replace(/^(cat|ia)-/, '').replace(/\.json$/, '');
      if (permitido(id)) { if (ia1) ia[id] = catIaLee(id); else docs[id] = catLee(id); }
    }
  } else {
    if (!permitido(pid)) return res.status(403).json({ error: 'fuera-del-enlace', mensaje: 'Ese proyecto no esta en este enlace.' });
    docs[pid] = catLee(pid); ia[pid] = catIaLee(pid);
  }
  res.set('Cache-Control', 'no-store').json({ docs, ia, puedeEditar: !req.enlaceOk && puedeEscribir(req) && pid !== PORT_PID,
    puedeIA: !req.enlaceOk && !!(req.session && req.session.admin) && pid !== PORT_PID && !!iaProveedor(process.env) });   // v1.423: + ia, puedeIA
}
app.get('/api/portal/:pid/categorias', requirePortal, catLeeApi);
app.get('/api/enlace/categorias/:pid', requireEnlace, catLeeApi);
app.post('/api/portal/:pid/categorias', requirePortal, express.json({ limit: '4mb' }), (req, res) => {
  if (req.enlaceOk || !puedeEscribir(req)) return res.status(403).json({ error: 'solo-miembros', mensaje: 'La categoria la fijan los miembros y el administrador del portal.' });
  const pid = String(req.params.pid || '');
  if (!pid || pid === PORT_PID) return res.status(400).json({ error: 'proyecto', mensaje: 'La categoria se fija en el tablero de cada proyecto.' });
  const cambios = req.body && req.body.cambios;
  if (!Array.isArray(cambios) || !cambios.length) return res.status(400).json({ error: 'sin-cambios' });
  if (cambios.length > CLASIF_MAX_CAMBIOS) return res.status(413).json({ error: 'demasiados', mensaje: 'Son mas de ' + CLASIF_MAX_CAMBIOS + ' descripciones en un solo envio.' });
  const r = catAplica(catLee(pid), cambios, quienEs(req), clasifAhora());
  if (r.n) {
    if (Object.keys(r.doc).length > CLASIF_MAX_GRUPOS) return res.status(413).json({ error: 'demasiados-grupos' });
    try { fs.mkdirSync(CAT_DIR, { recursive: true }); } catch (e) {}
    if (!guardaJson(catRuta(pid), r.doc)) return res.status(500).json({ error: 'no-se-pudo-guardar', mensaje: 'El servidor no pudo escribir la categoria en su disco: no se guardo.' });
    try { respaldo.marca(catRuta(pid)); } catch (e) {}
  }
  const leido = catLee(pid);
  const ok = cambios.every(ch => { const k = clasifClave(ch && ch.k), c = String((ch && ch.c) || '').toUpperCase(); if (!k || CLASIF_MALAS.has(k) || k.length > 2000) return true; return c ? !!leido[k] && leido[k].c === c : !leido[k]; });
  if (!ok) return res.status(500).json({ error: 'no-verificado', mensaje: 'La categoria no quedo en el disco del servidor como se envio.' });
  res.json({ ok: true, guardados: r.n, doc: leido });
});
/*
 * v1.423 — LA CATEGORIA CON IA, CON SU PORQUE. Erick (27/10/2026): "segrega mejor estos graficos... sino seguiremos emitiendo
 * informes que carecen de sustento". Las palabras de las reglas no entienden lo que una observacion PIDE; el cerebro del visor
 * (el de "Informacion de documento": Gemini, Groq o Anthropic, con su relevo) lee hasta 25 descripciones por vez y devuelve la
 * categoria de cada una y por que (citando la expresion que lo decide). Solo el administrador; se guarda por proyecto y por
 * descripcion (clasif-categorias/ia-<proyecto>.json, va al respaldo). Lo fijado a mano sigue mandando.
 */
const IA_CAT_SISTEMA = [
  'Eres revisor tecnico de ANIN (Autoridad Nacional de Infraestructura del Peru): hospitales, carreteras y edificaciones publicas, en diseno y en obra.',
  'Clasificas OBSERVACIONES (incidencias) de la revision de entregables o de obra en UNA de estas categorias:',
  'C = Contractuales: se sustenta en una obligacion del contrato o de sus anexos (clausulas, TDR, EIR, BEP y anexos BIM, LOIN o niveles de desarrollo, plazos, entregables, formatos o publicaciones exigidos, penalidades).',
  'P = Planimetricas: deficiencias de representacion o presentacion de planos, modelos o documentos SIN cambiar lo disenado: membrete o rotulo, tipo o tamano de letra, escalas, cotas, leyendas, nomenclatura y codificacion, textos, simbologia, achurados, lineas, vistas o cortes que faltan, identificar, numerar o especificar en el plano, inconsistencias entre laminas o documentos.',
  'D = Diseno: cambios netos de diseno o de ingenieria: dimensionar o recalcular, cumplir una norma tecnica (RNE, NTS, CE.040...), redistribuir, reubicar, agregar o quitar elementos o sistemas, compatibilizar especialidades, resolver interferencias, memorias de calculo.',
  'K = Criterio constructivo: mejoras o cambios a la OBRA YA EN EJECUCION: lo construido, instalado o vaciado; el procedimiento o la secuencia constructiva; cambios en campo, consultas de obra, partidas ejecutadas, reparaciones de lo ejecutado. Si la observacion no trata de obra en ejecucion, NO es K.',
  'O = Otros: sin contenido tecnico propio (textos de prueba como "marcar aqui"), remisiones a otra observacion ("similar a la observacion del plano...", "equivalente a la del plano..."), constancias generales; o lo que no encaje en ninguna.',
  'Decide por lo que la observacion PIDE o CUESTIONA, no por palabras sueltas. Ejemplos: "Similar a la observacion del plano: Planta de Encofrado - Sector A1" -> O; "marcar aqui" -> O; ' +
  '"inconsistencia geometrica en las transiciones de los acabados de pisos: las lineas de cambio de material no se encuentran correctamente" -> P; "Drenaje pluvial sin dimensionamiento ni memoria (CE.040)" -> D; ' +
  '"al publicar los modelos en Autodesk Forma no se publican las vistas 2D, segun el Anexo 02 - Requerimientos" -> C; "el vaciado de la losa del eje 3 se ejecuto sin las juntas; proponer el tratamiento en obra" -> K.',
  'Responde SOLO con un arreglo JSON, sin texto antes ni despues: [{"i":1,"c":"P","r":"..."}], un elemento por observacion, en el mismo orden; "c" es la LETRA de la categoria (C, P, D, K u O); "r" es el porque, en 18 palabras o menos, citando entre «» (nunca comillas dobles) la expresion de la observacion que lo decide.',
].join('\n');
/** Lo que respondio la IA -> [{ i, c, r }] validos (i de 1 a n; c en C, P, D, K, O). Pura. v1.423: cada objeto por su cuenta (uno mal
 *  escrito, con comillas sueltas en su porque o cortado al final no hace perder los demas); la categoria por su codigo o por su
 *  nombre ("Criterio constructivo" -> K, nunca la "C" de su inicial). */
function iaCatCodigo(v) {
  const t = String(v == null ? '' : v).normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();
  if (/^[cpdko]$/.test(t)) return t.toUpperCase();
  const m = /^([cpdko])(?![a-z])/.exec(t); if (m) return m[1].toUpperCase();   // ("K - Criterio constructivo", "C (Contractuales)")
  if (/^contractual/.test(t)) return 'C';
  if (/^planimetric/.test(t)) return 'P';
  if (/^diseno/.test(t)) return 'D';
  if (/^criterio|^constructiv/.test(t)) return 'K';
  if (/^otro/.test(t)) return 'O';
  return '';
}
function iaCatParsea(texto, n) {
  const t = String(texto || ''), cand = [];
  // (primero, el arreglo entero si es JSON valido: el que empieza con "[{", no un "[lote 1]" del texto de antes)
  const a = t.search(/\[\s*\{/), b = t.lastIndexOf(']');
  let arr = null;
  if (a >= 0 && b > a) { try { arr = JSON.parse(t.slice(a, b + 1)); } catch (e) { arr = null; } }
  if (Array.isArray(arr)) arr.forEach((x, k) => { if (x && typeof x === 'object') cand.push({ i: x.i, c: x.c, r: x.r, k }); });
  else {
    // (si no, objeto por objeto: {"i":3,"c":"P","r":"..."}; una llave dentro del porque no lo pierde)
    let k = 0;
    for (const m of t.matchAll(/\{\s*"i"[\s\S]*?\}(?=\s*(?:,|\]|$|\n))/g)) {
      const o = m[0]; let x = null;
      try { x = JSON.parse(o); } catch (e) { x = null; }
      if (x && typeof x === 'object') { cand.push({ i: x.i, c: x.c, r: x.r, k: k++ }); continue; }
      const mi = /"i"\s*:\s*"?(\d+)/.exec(o), mc = /"c"\s*:\s*"([^"]{1,40})"/.exec(o), mr = /"r"\s*:\s*"([\s\S]*)"\s*\}$/.exec(o);
      if (mi && mc) cand.push({ i: mi[1], c: mc[1], r: mr ? mr[1].replace(/\\"/g, '"') : '', k: k++ });
    }
  }
  // (numeradas desde 0 -"i":0-: se corren todas en uno; sin numero: su lugar en la lista)
  const nums = cand.map(x => Math.round(Number(x.i))).filter(x => isFinite(x));
  const desde0 = nums.includes(0) && !nums.includes(n);
  const out = [], vistos = new Set();
  for (const x of cand) {
    let i = Math.round(Number(x.i)); if (!isFinite(i) || x.i == null || x.i === '') i = x.k + 1; else if (desde0) i += 1;
    const c = iaCatCodigo(x.c);
    if (!(i >= 1 && i <= n) || vistos.has(i) || !CAT_COD.has(c)) continue;
    vistos.add(i); out.push({ i, c, r: String(x.r == null ? '' : x.r).replace(/\s+/g, ' ').trim().slice(0, 240) });
  }
  return out;
}
app.post('/api/portal/:pid/categorias-ia', requirePortal, express.json({ limit: '256kb' }), async (req, res) => {
  if (req.enlaceOk || !(req.session && req.session.admin)) return res.status(403).json({ error: 'solo-administrador', mensaje: 'La clasificacion con IA la lanza el administrador del portal.' });
  const pid = String(req.params.pid || '');
  if (!pid || pid === PORT_PID || !/^[\w.-]{1,80}$/.test(pid)) return res.status(400).json({ error: 'proyecto', mensaje: 'La IA clasifica en el tablero de cada proyecto.' });
  const textos = [...new Set((Array.isArray(req.body && req.body.textos) ? req.body.textos : []).map(t => clasifClave(t)).filter(k => k && k.length <= 2000 && !CLASIF_MALAS.has(k)))].slice(0, 25);
  if (!textos.length) return res.status(400).json({ error: 'sin-textos' });
  const prov = iaProveedor(process.env);
  if (!prov) return res.status(501).json({ error: 'sin-ia', mensaje: 'Sin cerebro configurado: en Render (Environment) anade GEMINI_API_KEY, GROQ_API_KEY o ANTHROPIC_API_KEY.' });
  const cadena = [prov].concat(['gemini', 'groq', 'anthropic'].filter(p => p !== prov && iaProveedor({ ...process.env, IA_PROVEEDOR: p }) === p));
  const pedido = 'Proyecto: ' + String((req.body && req.body.proyecto) || pid).slice(0, 120) + '\nObservaciones:\n' + textos.map((t, i) => (i + 1) + '. ' + t.slice(0, 900)).join('\n');
  let r;
  try { r = await iaConRelevo(cadena, (p) => iaLlamaCon(p, IA_CAT_SISTEMA, [{ role: 'user', content: pedido }]), (ms) => new Promise(ok => setTimeout(ok, ms))); }
  catch (e) { return res.status(502).json({ error: 'ia', mensaje: 'La IA no respondio: ' + sinTokens(e.message || String(e)) }); }
  if (!r || !r.texto) return res.status(502).json({ error: 'ia', mensaje: 'La IA no respondio: ' + sinTokens(((r && r.errores) || []).join(' | ')).slice(0, 400) });
  const res1 = iaCatParsea(r.texto, textos.length);
  const doc = catIaLee(pid), cuando = clasifAhora(), quien = r.quien + (iaModeloDe(r.quien, process.env) ? ' / ' + iaModeloDe(r.quien, process.env) : '');
  for (const x of res1) doc[textos[x.i - 1]] = { c: x.c, r: x.r, p: quien, cuando };
  if (res1.length) {
    if (Object.keys(doc).length > CLASIF_MAX_GRUPOS) return res.status(413).json({ error: 'demasiados-grupos' });
    try { fs.mkdirSync(CAT_DIR, { recursive: true }); } catch (e) {}
    if (!guardaJson(catIaRuta(pid), doc)) return res.status(500).json({ error: 'no-se-pudo-guardar', mensaje: 'El servidor no pudo escribir lo clasificado con IA.' });
    try { respaldo.marca(catIaRuta(pid)); } catch (e) {}
  }
  const devuelto = {}; for (const k of textos) if (doc[k]) devuelto[k] = doc[k];
  res.json({ ok: true, doc: devuelto, proveedor: quien, sinRespuesta: textos.length - res1.length });
});

/*
 * v1.423 — LA PORTADA DEL DOCUMENTO (el caso extremo de Erick para la especialidad). El navegador lee la primera pagina del
 * PDF vinculado a una incidencia pidiendo SOLO los trozos que hacen falta (/portada-pdf: exige un rango, de 8 MB como mucho; la
 * direccion firmada de Autodesk se recuerda un minuto por sesion y version) y guarda aqui sus lineas (hasta 2.000 letras; la
 * especialidad la decide el portal con las reglas vigentes), por proyecto y por documento (clasif-portadas/por-<proyecto>.json,
 * va al respaldo): nadie vuelve a bajarla. Leer: quien tiene sesion de miembro o
 * administrador; ver: todos (tambien el enlace).
 */
const PORT_DIR = path.join(RAIZ_DATOS, 'clasif-portadas');
const portRuta = (pid) => path.join(PORT_DIR, 'por-' + seguro(pid) + '.json');
function portLee(pid) { const d = leeJsonSeguro(portRuta(pid), {}); return d && typeof d === 'object' && !Array.isArray(d) ? d : {}; }
function portLeeApi(req, res) {
  const pid = String(req.params.pid || ''); if (!pid) return res.status(400).json({ error: 'proyecto' });
  const permitido = (x) => !(req.enlaceOk && req.enlaceOk.proyectos) || req.enlaceOk.proyectos.includes(x);
  const docs = {};
  if (pid === PORT_PID) {
    let lista = []; try { lista = fs.readdirSync(PORT_DIR).filter(a => /^por-.*\.json$/.test(a)); } catch (e) {}
    for (const a of lista) { const id = a.replace(/^por-/, '').replace(/\.json$/, ''); if (permitido(id)) docs[id] = portLee(id); }
  } else {
    if (!permitido(pid)) return res.status(403).json({ error: 'fuera-del-enlace', mensaje: 'Ese proyecto no esta en este enlace.' });
    docs[pid] = portLee(pid);
  }
  if (req.enlaceOk) for (const d of Object.values(docs)) for (const v of Object.values(d)) if (v && typeof v === 'object') delete v.quien;   // (el enlace no ve quien la leyo)
  res.set('Cache-Control', 'no-store').json({ docs, puedeLeer: !req.enlaceOk && puedeEscribir(req) && !!(req.session && req.session.token) });
}
app.get('/api/portal/:pid/portadas', requirePortal, portLeeApi);
app.get('/api/enlace/portadas/:pid', requireEnlace, portLeeApi);
app.post('/api/portal/:pid/portadas', requirePortal, express.json({ limit: '2mb' }), (req, res) => {
  if (req.enlaceOk || !puedeEscribir(req)) return res.status(403).json({ error: 'solo-miembros' });
  const pid = String(req.params.pid || '');
  if (!pid || pid === PORT_PID || !/^[\w.-]{1,80}$/.test(pid)) return res.status(400).json({ error: 'proyecto' });
  const ent = req.body && req.body.docs && typeof req.body.docs === 'object' ? Object.entries(req.body.docs).slice(0, 200) : [];
  const doc = portLee(pid), cuando = new Date().toISOString(), quien = quienEs(req);
  let n = 0;
  for (const [k0, v] of ent) {
    const k = String(k0 || '').slice(0, 120); if (!k || CLASIF_MALAS.has(k) || !v || typeof v !== 'object') continue;
    if (!/^[\w-]{4,80}$/.test(k) || typeof v.texto !== 'string') continue;   // (la clave de un archivo de Forma y lo leido de su primera pagina)
    doc[k] = { texto: v.texto.slice(0, 2000), nombre: String(v.nombre || '').slice(0, 160), sinTexto: !!v.sinTexto, quien, cuando }; n++;
  }
  if (!n) return res.status(400).json({ error: 'sin-datos' });
  if (Object.keys(doc).length > 15000) return res.status(413).json({ error: 'demasiados', mensaje: 'Ya hay 15.000 portadas guardadas en este proyecto.' });
  try { fs.mkdirSync(PORT_DIR, { recursive: true }); } catch (e) {}
  if (!guardaJson(portRuta(pid), doc)) return res.status(500).json({ error: 'no-se-pudo-guardar' });
  try { respaldo.marca(portRuta(pid)); } catch (e) {}
  res.json({ ok: true, guardados: n });
});
const PORT_FIRMADAS = new Map();   // sid|version -> { url, t }
const PORT_REGION = new Map();     // proyecto -> region de Forma que respondio ("wipprod", "wipemea"...)
/*
 * El PDF se pide por su VERSION (version=urn...?version=N) o, como guarda el analisis los PDF (sin su version: solo la clave del
 * archivo, la de su linaje), por su CLAVE (k=...): se busca su version vigente en Forma (items/<linaje>/tip) en la region que
 * diga el navegador (la de los otros archivos del analisis), en la que ya respondio en este proyecto o, si no, en las de Forma.
 */
async function portStorageDe(req, pid, q) {
  const tk = req.session.token;
  const stDe = (v) => { const st = v && v.data && v.data.relationships && v.data.relationships.storage && v.data.relationships.storage.data && v.data.relationships.storage.data.id; return String(st || ''); };
  if (q.version) return stDe(await apsFetch(`${API_BASE}/data/v1/projects/${encodeURIComponent(pid)}/versions/${encodeURIComponent(q.version)}`, tk));
  const regiones = [...new Set([q.region, PORT_REGION.get(pid), 'wipprod', 'wipemea'].filter(x => x && /^wip[a-z]{2,12}$/.test(x)))];
  let ult = null;
  for (const rg of regiones) {
    try {
      const st = stDe(await apsFetch(`${API_BASE}/data/v1/projects/${encodeURIComponent(pid)}/items/${encodeURIComponent('urn:adsk.' + rg + ':dm.lineage:' + q.k)}/tip`, tk));
      PORT_REGION.set(pid, rg); if (PORT_REGION.size > 500) PORT_REGION.delete(PORT_REGION.keys().next().value);
      return st;
    } catch (e) { ult = e; if (!(e && (e.status === 404 || e.status === 400))) throw e; }   // (otra region: el archivo no esta en esta)
  }
  throw ult || new Error('sin-archivo');
}
app.get('/api/portal/:pid/portada-pdf', requirePortal, async (req, res) => {
  if (req.enlaceOk || !puedeEscribir(req) || !(req.session && req.session.token)) return res.status(403).json({ error: 'solo-miembros' });
  const qq = req.query || {}, pid = String(req.params.pid || ''), q = { version: String(qq.version || ''), k: String(qq.k || ''), region: String(qq.region || '') };
  if (!/^[\w.-]{1,80}$/.test(pid) || !(q.version ? /^urn:adsk\.[\w.:-]+(\?version=\d+)?$/.test(q.version) : /^[\w-]{4,80}$/.test(q.k)) || (q.region && !/^wip[a-z]{2,12}$/.test(q.region)))
    return res.status(400).json({ error: 'datos' });
  const rango = String(req.headers.range || '');
  const m = /^bytes=(\d+)-(\d+)$/.exec(rango);
  if (!m || +m[2] < +m[1] || +m[2] - +m[1] >= 8 * 1048576) return res.status(416).json({ error: 'rango', mensaje: 'Solo por partes (hasta 8 MB por pedido).' });
  try {
    const clave = String(req.session.sid || '') + '|' + pid + '|' + (q.version || 'k:' + q.k);
    for (const [k, v] of PORT_FIRMADAS) if (Date.now() - v.t > 60000) PORT_FIRMADAS.delete(k);
    let url = (PORT_FIRMADAS.get(clave) || {}).url || '';
    const firma = async () => {
      const mm = /^urn:adsk\.objects:os\.object:([^/]+)\/(.+)$/.exec(await portStorageDe(req, pid, q));
      if (!mm) throw new Error('sin-archivo');
      const f = await apsFetch(`${API_BASE}/oss/v2/buckets/${mm[1]}/objects/${encodeURIComponent(mm[2])}/signeds3download`, req.session.token);
      if (!f || !f.url) throw new Error('sin-direccion');
      PORT_FIRMADAS.set(clave, { url: f.url, t: Date.now() });
      return f.url;
    };
    if (!url) url = await firma();
    let d = await fetch(url, { headers: { Range: rango } });
    if (!(d.ok || d.status === 206)) { try { await d.body.cancel(); } catch (e) {} url = await firma(); d = await fetch(url, { headers: { Range: rango } }); }   // (la firmada vencio: otra)
    if (!(d.ok || d.status === 206)) { try { await d.body.cancel(); } catch (e) {} return res.status(502).json({ error: 'descarga', detalle: d.status }); }
    const cr = d.headers.get('content-range'), largo = d.headers.get('content-length');
    if (d.status === 206 && cr) { res.status(206); res.set('Content-Range', cr); }
    else if (!largo || +largo > 8 * 1048576) { try { await d.body.cancel(); } catch (e) {} return res.status(416).json({ error: 'sin-rangos', mensaje: 'El origen no entrega por partes y el archivo es grande: no se lee su portada.' }); }
    if (largo) res.set('Content-Length', largo);
    res.set('Content-Type', 'application/pdf'); res.set('Cache-Control', 'no-store');
    // (se pasa tal cual llega, sin juntarlo en la memoria del servidor: como /api/archivo)
    const lector = d.body.getReader(); let salida = 0, cerrado = false;
    res.once('close', () => { cerrado = true; });
    const espera = () => new Promise(ok => { const fin = () => { res.off('drain', fin); res.off('close', fin); ok(); }; res.on('drain', fin); res.on('close', fin); });   // (un solo oyente a la vez)
    for (;;) {
      const { done, value } = await lector.read();
      if (done) break;
      if (cerrado) { try { await lector.cancel(); } catch (e) {} break; }
      salida += value.length;
      if (!res.write(Buffer.from(value))) await espera();
    }
    res.end();
    try { TRAFICO.bytes += salida; } catch (e) {}   // (la cuenta del ancho de banda, como /api/archivo)
  } catch (e) {
    if (!res.headersSent) res.status(e && e.status === 404 ? 404 : 502).json({ error: 'portada', mensaje: e && e.status === 404 ? 'El archivo ya no esta en Forma.' : sinTokens((e && e.message) || String(e)) });
    else { try { res.destroy(); } catch (e2) {} }   // (a medio camino: se corta, no se deja un cuerpo mas corto que el anunciado)
  }
});

/*
 * v1.408 — "RELACION DE INCIDENCIAS": LAS REGLAS DE CLASIFICACION (tipos de documento y especialidades, y los criterios de
 * cercania y de descripcion parecida), UNAS PARA TODO EL PORTAL. v1.409: + los sinonimos de la agrupacion de incidencias
 * (en "Flujos de trabajo e incidencias"); "similitud" pasa a ser el % de parecido (version 2 de las reglas). Las lee todo el que ve el portal (tambien el enlace
 * compartido); las cambia el administrador. Sin guardar, el portal usa las de fabrica (relacion-incidencias.js). Van al respaldo.
 */
const RI_REGLAS_ARCH = path.join(RAIZ_DATOS, 'relacion-reglas.json');
/** Las reglas que llegan, limpias (tamanos acotados, solo texto); null si no tienen forma de reglas. Pura. */
function riLimpiaReglas(r) {
  if (!r || typeof r !== 'object' || Array.isArray(r)) return null;
  const lista = (a, max) => (Array.isArray(a) ? a : []).map(x => String(x == null ? '' : x).trim().slice(0, 40)).filter(Boolean).slice(0, max || 60);
  const tipos = (Array.isArray(r.tipos) ? r.tipos : []).slice(0, 40).map(t => t && typeof t === 'object' ? Object.assign({ tipo: String(t.tipo || '').trim().slice(0, 60), ext: lista(t.ext), cod: lista(t.cod), pal: lista(t.pal), extResp: lista(t.extResp) },
      lista(t.nombre).length ? { nombre: lista(t.nombre) } : {}) : null)   // v1.434: + las palabras que deciden por el nombre (si hay)
    .filter(t => t && t.tipo);
  const especialidades = (Array.isArray(r.especialidades) ? r.especialidades : []).slice(0, 80).map(e => e && typeof e === 'object' ? { esp: String(e.esp || '').trim().slice(0, 60), cod: lista(e.cod), pal: lista(e.pal) } : null)
    .filter(e => e && e.esp);
  if (!tipos.length || !especialidades.length) return null;
  const num = (v, a, b, d) => { const n = Number(v); return isFinite(n) ? Math.min(b, Math.max(a, n)) : d; };
  const tv = Number(r.tiposVersion) >= 2 ? { tiposVersion: 2 } : {};   // v1.434: (las guardadas desde la v1.434 ya traen "Planes" y no toman el PDF sin otra señal como plano)
  const v2 = Number(r.version) >= 2;   // v1.409: las de antes (version 1) traen "similitud" de otra medida: el portal usa la de fabrica
  const sinonimos = (Array.isArray(r.sinonimos) ? r.sinonimos : []).slice(0, 100).map(l => lista(Array.isArray(l) ? l : String(l == null ? '' : l).split(/[,;]+/), 30)).filter(l => l.length > 1);
  // v1.421: las palabras de cada categoria de incidencias (Contractuales, Planimetricas, Diseno; lo demas es "Otros")
  const categorias = (Array.isArray(r.categorias) ? r.categorias : []).slice(0, 10).map(c => c && typeof c === 'object' ? { cat: String(c.cat || '').trim().slice(0, 40), pal: lista(c.pal, 200) } : null).filter(c => c && c.cat);
  // v1.423: espVersion / catVersion (las guardadas desde la v1.423 ya traen las especialidades viales y las cinco categorias: no se
  // les suma nada), en el MISMO orden que las de fabrica (relacion-incidencias.js): lo guardado y lo de fabrica tienen la misma forma
  if (v2 && categorias.length) {
    const o = { version: 2, tipos, especialidades };
    if (Number(r.espVersion) >= 2) o.espVersion = 2;
    Object.assign(o, { sinonimos, categorias });
    if (Number(r.catVersion) >= 2) o.catVersion = 2;
    return Object.assign(o, { cercania: num(r.cercania, 0.01, 20, 0.5), similitud: num(r.similitud, 20, 100, 40) }, tv);
  }
  if (v2 && Number(r.espVersion) >= 2) return Object.assign({ version: 2, tipos, especialidades, espVersion: 2, sinonimos, cercania: num(r.cercania, 0.01, 20, 0.5), similitud: num(r.similitud, 20, 100, 40) }, tv);   // v1.423: (sin categorias, la marca de las especialidades tambien se queda)
  return v2 ? Object.assign({ version: 2, tipos, especialidades, sinonimos, cercania: num(r.cercania, 0.01, 20, 0.5), similitud: num(r.similitud, 20, 100, 40) }, tv)
            : { version: 1, tipos, especialidades, cercania: num(r.cercania, 0.01, 20, 0.5), similitud: num(r.similitud, 20, 100, 60) };
}
function riReglasApi(req, res) {
  const g = leeJsonSeguro(RI_REGLAS_ARCH, null);
  res.set('Cache-Control', 'no-store').json({ reglas: g && g.reglas ? riLimpiaReglas(g.reglas) : null, quien: (g && g.quien) || '', cuando: (g && g.cuando) || '',
    puedeEditar: !req.enlaceOk && !!(req.session && req.session.admin) });
}
app.get('/api/portal/relacion-reglas', requirePortal, riReglasApi);
app.get('/api/enlace/relacion-reglas', requireEnlace, riReglasApi);
app.post('/api/portal/relacion-reglas', requirePortal, express.json({ limit: '256kb' }), (req, res) => {
  if (req.enlaceOk || !(req.session && req.session.admin)) return res.status(403).json({ error: 'solo-administrador', mensaje: 'Las reglas las cambia el administrador del portal.' });
  const b = req.body || {};
  if (b.fabrica) {   // volver a las de fabrica: se quita lo guardado
    if (fs.existsSync(RI_REGLAS_ARCH) && !guardaJson(RI_REGLAS_ARCH, { reglas: null, quien: quienEs(req), cuando: new Date().toISOString() })) return res.status(500).json({ error: 'no-se-pudo-guardar', mensaje: 'El servidor no pudo volver a las reglas de fabrica.' });
    try { respaldo.marca(RI_REGLAS_ARCH); } catch (e) {}
    return res.json({ ok: true, reglas: null });
  }
  const reglas = riLimpiaReglas(b.reglas);
  if (!reglas) return res.status(400).json({ error: 'reglas', mensaje: 'Las reglas necesitan al menos un tipo de documento y una especialidad.' });
  const doc = { reglas, quien: quienEs(req), cuando: new Date().toISOString() };
  if (!guardaJson(RI_REGLAS_ARCH, doc)) return res.status(500).json({ error: 'no-se-pudo-guardar', mensaje: 'El servidor no pudo guardar las reglas.' });
  try { respaldo.marca(RI_REGLAS_ARCH); } catch (e) {}
  const leido = leeJsonSeguro(RI_REGLAS_ARCH, null);
  if (!leido || JSON.stringify(leido.reglas) !== JSON.stringify(reglas)) return res.status(500).json({ error: 'no-verificado', mensaje: 'Las reglas no quedaron guardadas como se enviaron.' });
  res.json({ ok: true, reglas, quien: doc.quien, cuando: doc.cuando });
});

// --- la gestion (solo administrador) ---
function soloAdmin(req, res, next) { if (!(req.session && req.session.admin)) return res.status(403).json({ error: 'solo-administrador' }); next(); }
app.get('/api/portal-enlaces', requireAuth, soloAdmin, (req, res) => {
  const base = (req.headers['x-forwarded-proto'] || req.protocol) + '://' + req.get('host');
  res.json({ enlaces: enLee().map(e => ({ id: e.id, nombre: e.nombre, vence: e.vence, creado: e.creado, por: e.por, revocado: !!e.revocado, vigente: enVigente(e), proyectos: Array.isArray(e.proyectos) ? e.proyectos : [],   // v1.367
    ve: enVeDe(e),   // v1.452
    accesos: e.accesos || 0, ultimo: e.ultimo || '', url: (() => { try { return base + '/portal/v/' + infDescifra(Buffer.from(e.cifrado, 'base64')); } catch (x) { return ''; } })() })).reverse() });
});
app.post('/api/portal-enlaces', requireAuth, soloAdmin, express.json({ limit: '8kb' }), (req, res) => {
  const nombre = String((req.body && req.body.nombre) || '').trim().slice(0, 80) || 'Enlace del portal';
  const vence = String((req.body && req.body.vence) || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(vence) || Date.parse(vence + 'T23:59:59-05:00') < Date.now()) return res.status(400).json({ error: 'La fecha de vencimiento debe ser hoy o una fecha futura (AAAA-MM-DD).' });
  if (Date.parse(vence) - Date.now() > 366 * 86400000) return res.status(400).json({ error: 'El vencimiento no puede pasar de un ano.' });
  const codigo = crypto.randomBytes(18).toString('base64url');
  const proyectos = enProyectosLimpios(req.body && req.body.proyectos);   // v1.367: [] = todos
  const e = { id: 'en' + Date.now().toString(36) + crypto.randomBytes(3).toString('hex'), nombre, vence, huella: enHuella(codigo), cifrado: infCifra(codigo).toString('base64'),
              creado: new Date().toISOString(), por: quienEs(req), accesos: 0, proyectos, ve: enVeLimpio(req.body && req.body.ve) };   // v1.452: + lo que ve
  const lista = enLee(); lista.push(e); enGuarda(lista);
  const base = (req.headers['x-forwarded-proto'] || req.protocol) + '://' + req.get('host');
  res.json({ ok: true, url: base + '/portal/v/' + codigo, enlace: { id: e.id, nombre, vence } });
});
/*
 * v1.364 — UN ENLACE SE REUTILIZA: se le cambia el vencimiento (alargar, o reactivar uno vencido) y el
 * enlace SIGUE SIENDO EL MISMO; los especialistas lo guardan una vez y ven la evolucion. Lo revocado no vuelve.
 */
/*
 * v1.452 — LO QUE VE CADA ENLACE (Erick, 09/11/2026: «todo lo vinculado a ambas opciones sea visible cuando comparto el link»: «Flujos
 * Autodesk Forma» y «Aconex»). Una casilla por enlace: «Aconex» (el registro contractual NEC y las alertas propuestas, en solo lectura; y el
 * cruce «Aconex y flujos de revision»). Los enlaces nuevos la traen marcada; los creados antes, sin marcar (como estaban) hasta que el
 * administrador la marque. v1.453 (Erick, 09/11/2026: «la estimacion de avance se debe mantener bloqueada al compartir enlace»): la
 * Estimacion de avance nunca va en el enlace (v1.381); si un enlace guardo «estimacion», no se toma en cuenta.
 */
/** Lo que ve un enlace guardado. Pura. */
function enVeDe(e) { const v = (e && e.ve) || {}; return { aconex: v.aconex === true }; }
/** Lo que ve un enlace, desde lo que manda el portal. Pura. */
function enVeLimpio(v) { return { aconex: !!(v && v.aconex === true) }; }
app.post('/api/portal-enlaces/:id/ve', requireAuth, soloAdmin, express.json({ limit: '4kb' }), (req, res) => {
  const lista = enLee(), e = lista.find(x => x.id === req.params.id);
  if (!e) return res.status(404).json({ error: 'no existe' });
  if (e.revocado) return res.status(400).json({ error: 'Ese enlace fue revocado: crea uno nuevo.' });
  e.ve = enVeLimpio(req.body && req.body.ve); e.cambiadoPor = quienEs(req); e.cambiadoEl = new Date().toISOString(); enGuarda(lista);
  res.json({ ok: true, ve: e.ve });
});
/** v1.367: la lista de proyectos de un enlace, limpia (ids de proyecto; hasta 200). [] = todos. Pura. */
function enProyectosLimpios(l) { return Array.isArray(l) ? [...new Set(l.map(String).map(x => x.trim()).filter(x => /^[\w.:-]{1,120}$/.test(x)))].slice(0, 200) : []; }
app.post('/api/portal-enlaces/:id/proyectos', requireAuth, soloAdmin, express.json({ limit: '32kb' }), (req, res) => {
  const lista = enLee(), e = lista.find(x => x.id === req.params.id);
  if (!e) return res.status(404).json({ error: 'no existe' });
  if (e.revocado) return res.status(400).json({ error: 'Ese enlace fue revocado: crea uno nuevo.' });
  e.proyectos = enProyectosLimpios(req.body && req.body.proyectos); e.cambiadoPor = quienEs(req); e.cambiadoEl = new Date().toISOString(); enGuarda(lista);
  res.json({ ok: true, proyectos: e.proyectos });
});
app.post('/api/portal-enlaces/:id/vence', requireAuth, soloAdmin, express.json({ limit: '4kb' }), (req, res) => {
  const lista = enLee(), e = lista.find(x => x.id === req.params.id);
  if (!e) return res.status(404).json({ error: 'no existe' });
  if (e.revocado) return res.status(400).json({ error: 'Ese enlace fue revocado: crea uno nuevo.' });
  const vence = String((req.body && req.body.vence) || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(vence) || Date.parse(vence + 'T23:59:59-05:00') < Date.now()) return res.status(400).json({ error: 'La fecha de vencimiento debe ser hoy o una fecha futura.' });
  if (Date.parse(vence) - Date.now() > 366 * 86400000) return res.status(400).json({ error: 'El vencimiento no puede pasar de un ano.' });
  e.vence = vence; e.cambiadoPor = quienEs(req); e.cambiadoEl = new Date().toISOString(); enGuarda(lista);
  res.json({ ok: true, enlace: { id: e.id, vence } });
});
app.post('/api/portal-enlaces/:id/revocar', requireAuth, soloAdmin, (req, res) => {
  const lista = enLee(), e = lista.find(x => x.id === req.params.id);
  if (!e) return res.status(404).json({ error: 'no existe' });
  e.revocado = true; e.revocadoPor = quienEs(req); e.revocadoEl = new Date().toISOString(); enGuarda(lista);
  res.json({ ok: true });
});
/*
 * v1.364 — EL ANALISIS DE UN PROYECTO, COMO FUNCION: lo usan el boton "Actualizar analisis" (con la cuenta
 * del administrador) y las corridas programadas de instantaneas (con la cuenta de los informes), para que los
 * enlaces compartidos muestren la evolucion sin que nadie pulse nada. fresco = sin caches de 10 min.
 */
/*
 * v1.364 — LOS ANALISIS GUARDADOS SE PONEN AL DIA SOLOS, tras cada corrida de instantaneas (las programadas
 * o "Tomar instantanea ahora"), con la cuenta de los informes: asi un enlace compartido muestra la
 * EVOLUCION de documentos e incidencias sin que nadie pulse "Actualizar analisis". Uno a la vez; si la
 * lectura sale incompleta no pisa al guardado completo (la regla de siempre). Sin cuenta de usuario, no.
 */
const FG_AUTO = { corriendo: false, ultima: '', hechos: 0, errores: [], motivo: '', cual: '', inicio: 0, total: 0 };
/**
 * v1.416: `soloPids`: la ACTUALIZACION PROGRAMADA DEL PORTAL (dos horarios, los proyectos que elige el administrador): solo esos
 * proyectos, tengan o no analisis guardado (el hub sale del analisis si existe o de la lista de proyectos del portal). Sin
 * `soloPids`, como siempre (todos los analisis guardados, tras cada corrida de instantaneas).
 */
async function fgActualizaGuardados(motivo, soloPids) {
  if (FG_AUTO.corriendo) return false;
  let lista = []; try { lista = fs.readdirSync(FORMA_GUARDADA_DIR).filter(f => /\.json$/.test(f)); } catch (e) { lista = []; }
  const todos = (leeJsonSeguro(path.join(RAIZ_DATOS, 'portal-proyectos.json'), null) || {}).proyectos || [];
  const items = [];   // { pid, hub, f }
  if (Array.isArray(soloPids)) {
    const pinfo = (typeof paLeeConf === 'function' && paLeeConf().proyInfo) || {};   // v1.433: la nube anotada al guardar (la lista del portal no sobrevive a un reinicio)
    for (const pid0 of soloPids) {
      const pid = String(pid0 || ''); if (!pid) continue;
      const f = path.basename(fgRuta(pid)), hay = lista.includes(f);
      const meta = hay && typeof fgMetaDe === 'function' ? fgMetaDe(f) : null;
      items.push({ pid, f: hay ? f : '', hub: (meta && meta.hub) || (todos.find(x => x.id === pid) || {}).hub || (pinfo[pid] || {}).hub || '' });
      if (!todos.some(x => x.id === pid) && pinfo[pid] && pinfo[pid].nombre) todos.push({ id: pid, nombre: pinfo[pid].nombre });   // (para el nombre en el estado)
    }
  } else {
    for (const f of lista) {
      // v1.406: el proyecto y su nube sin leer ENTERO el analisis guardado, si ya se saben (fgMetaDe); si no, como siempre
      const meta = typeof fgMetaDe === 'function' ? fgMetaDe(f) : null;
      let g = meta ? null : leeJsonSeguro(path.join(FORMA_GUARDADA_DIR, f), null); if (!meta && (!g || !g.DF)) continue;
      const pid = meta ? meta.pid : (((g.DF.proys || [])[0] || {}).id || f.replace(/\.json$/, ''));
      const hub = meta ? (meta.hub || (todos.find(x => x.id === pid) || {}).hub || '') : (g.hub || ((g.DF.proys || [])[0] || {}).hub || (todos.find(x => x.id === pid) || {}).hub || '');
      if (!meta && typeof fgAnotaMeta === 'function') fgAnotaMeta(path.join(FORMA_GUARDADA_DIR, f), pid, g);
      g = null;   // (no se guarda en memoria mientras se lee el proyecto)
      items.push({ pid, f, hub });
    }
  }
  if (!items.length) return false;
  // v1.416: el candado se pone ANTES de pedir el token (una revision independiente lo vio: dos corridas a la vez, con el mismo
  // refresh token, podian invalidar la cuenta de los informes)
  Object.assign(FG_AUTO, { corriendo: true, hechos: 0, errores: [], motivo, cual: 'pidiendo permiso a Autodesk', inicio: Date.now(), total: items.length, proyectos: [], via: '' });   // v1.433: + lo de cada proyecto (y la cuenta, de esta corrida)
  let t = null, porque = '';
  try {
    let tv = null;
    // v1.433: PRIMERO la cuenta propia de la actualizacion (la que sobrevive a despliegues y reinicios); si no hay, como antes
    if (typeof cpaLee === 'function' && cpaLee()) {
      const tp = tokenVivoPortal();
      if (await tp()) tv = tp; else porque = ' (la cuenta propia de la actualizacion no respondio: ' + cpaFalloTxt() + ')';
    }
    if (!tv) { try { t = await infTokenPara({}); } catch (e) { t = null; porque += ' (' + sinTokens(String((e && e.message) || e)).slice(0, 120) + ')'; } }   // (sin permiso alguno, se dice: no se queda en silencio)
    if (tv) { /* (la cuenta propia) */ }
    else if (t && t.token && !/^aplicacion/.test(String(t.via || ''))) tv = tokenVivoInformes(t);   // v1.417: el permiso se renueva solo durante la corrida (proyectos grandes, mas de una hora)
    else {
      /*
       * v1.417 — CON LA CUENTA DE QUIEN LA PROGRAMO. Erick (26/10/2026): "la programación de actualización no estaba funcionando,
       * de eso sí estoy seguro". Hasta aqui la actualizacion programada dependia de la cuenta de los INFORMES (que quedan sin
       * efecto): sin ella, cada hora programada terminaba en "sin cuenta de usuario" y no se leia nada. Ahora "Guardar" y
       * "Actualizar ahora" anotan la sesion del administrador que los pulso (conf.sid: su refresco queda en el servidor, como
       * para tokenDe) y, si no hay cuenta de informes, la corrida lee con ESA cuenta, renovandola sola.
       */
      const conf = paLeeConf();
      const at = conf.sid ? await tokenVivoSesion(conf.sid, '')(true) : '';
      if (at) { tv = tokenVivoSesion(conf.sid, at); tv.via = 'sesion de ' + (conf.quien || 'quien la programo'); }
    }
    if (!tv) { FG_AUTO.errores = ['sin cuenta de usuario para leer incidencias' + porque + ': ' + (typeof cpaLee === 'function' ? 'conecta la cuenta propia de la actualizacion (boton "Conectar mi cuenta de Autodesk" en "Actualizacion automatica"): la corrida leera sola, aunque el servidor se reinicie. ' : '') + INF_SIN_USUARIO + ' O entra al portal como administrador con tu cuenta de Autodesk y pulsa "Guardar" en "Actualizacion automatica": la corrida leera con tu cuenta.']; return false; }   // v1.433: lo primero, conectar la cuenta propia
    FG_AUTO.cual = ''; FG_AUTO.via = tv.via || 'cuenta';
    for (const it of items) {
      const { pid, hub } = it;
      FG_AUTO.cual = (todos.find(x => x.id === pid) || {}).nombre || pid;
      const fila = { pid, nombre: FG_AUTO.cual };   // v1.433: lo de cada proyecto, para la ventana (y queda guardado)
      FG_AUTO.proyectos.push(fila);
      if (!hub) { FG_AUTO.errores.push(pid + ': sin hub (abre el proyecto en el portal una vez, con sesion, para que se conozca su nube)'); fila.error = 'sin hub'; continue; }
      const job = { estado: 'andando', fase: 'documentos', carpetas: 0, archivos: 0, errores: [], t: Date.now(), sid: '', automatico: true };   // v1.406: automatico: sin el HTML del reporte (nadie lo mira)
      try { await fgAnaliza(pid, hub, tv, 'actualizacion automatica (' + motivo + ')', job, true); FG_AUTO.hechos++; }
      catch (e) { FG_AUTO.errores.push(pid + ': ' + sinTokens(e.message || String(e)).slice(0, 160)); fila.error = sinTokens(e.message || String(e)).slice(0, 160); }
      if (!fila.error) Object.assign(fila, { ok: true, archivos: job.archivos || 0, incidencias: job.incidencias || 0, completo: !!(job.completitud && job.completitud.completo), noGuardado: job.noGuardado ? 1 : 0 });   // v1.433
      if (job.conteo) fila.conteo = job.conteo.ok ? 'guardado' : String(job.conteo.motivo || 'no se guardo').slice(0, 200);   // v1.463: el conteo de «Modelos DEO - Estudios»
    }
  } finally { FG_AUTO.corriendo = false; FG_AUTO.cual = ''; FG_AUTO.ultima = new Date().toISOString();
    try { if (typeof paAnotaCorrida === 'function') paAnotaCorrida(); } catch (e) {} }   // v1.433: la ultima corrida queda GUARDADA (antes solo en memoria: un reinicio la borraba y no se veia por que no corrio)
  return FG_AUTO.hechos > 0;   // (la hora se da por hecha solo si al menos un proyecto se actualizo; si no, el segundo intento del dia)
}
/*
 * v1.416 — LA ACTUALIZACION PROGRAMADA DEL PORTAL (a pedido: "que se actualice automaticamente 2 horarios del dia" y "indicar a
 * que proyectos"; los "Informes automaticos" del visor quedan sin efecto hasta nuevo aviso y no se tocan). El administrador la
 * configura desde el portal (boton "Actualizacion automatica"): encendida o no, dos horas
 * (hora del Peru) y los proyectos. A cada hora, una vez por dia, se corre "Actualizar analisis" de esos proyectos con la cuenta
 * de los informes (la que se reactiva al entrar el administrador), uno tras otro, con la misma lectura verificada con Forma.
 * No se cruza con una corrida de instantaneas ni con otra actualizacion en curso: espera al siguiente minuto. El reloj es el
 * mismo de los informes (infTocaAhora: hasta 3 h de tolerancia si el servidor estuvo apagado, 2 intentos por hora y dia).
 */
const PA_CONF = path.join(RAIZ_DATOS, 'portal-actualizacion.json');
const PA_ENTRE_INTENTOS = Number(process.env.PA_ENTRE_INTENTOS_MS || 10 * 60 * 1000);   // v1.433: entre el primer y el segundo intento de una hora
function paLeeConf() {
  const c = leeJsonSeguro(PA_CONF, {}) || {};
  const o = Object.assign({ activo: false, horas: ['07:00', '13:00'], proyectos: [], ultimas: {}, intentos: {} }, c);
  o.horas = (Array.isArray(o.horas) ? o.horas : []).filter(h => /^\d{2}:\d{2}$/.test(String(h))).slice(0, 4);
  o.proyectos = (Array.isArray(o.proyectos) ? o.proyectos : []).map(String).filter(Boolean).slice(0, 200);
  return o;
}
function paGuardaConf(c) { guardaYRespalda(PA_CONF, c); }
/** Lo que ve el administrador: la configuracion y el estado de la ultima corrida (sin tokens). */
function paEstado() {
  const c = paLeeConf();
  // v1.433: despues de un reinicio, la ultima corrida sale de lo GUARDADO (antes: "Todavia no corrio ninguna", aunque hubiera fallado)
  const u = (!FG_AUTO.ultima && !FG_AUTO.corriendo && c.ultimaCorrida) || null;
  return { activo: !!c.activo, horas: c.horas, proyectos: c.proyectos, ultimas: c.ultimas || {}, intentos: c.intentos || {},
    corriendo: !!FG_AUTO.corriendo, cual: FG_AUTO.cual || '', hechos: (u ? u.hechos : FG_AUTO.hechos) || 0, total: (u ? u.total : FG_AUTO.total) || 0, motivo: (u ? u.motivo : FG_AUTO.motivo) || '', inicio: (u ? u.inicio : FG_AUTO.inicio) || null,
    ultima: (u ? u.fin : FG_AUTO.ultima) || '', errores: ((u ? u.errores : FG_AUTO.errores) || []).map(e => sinTokens(String(e))), informesCorriendo: !!INF_ESTADO.corriendo,
    cuenta: (infCuentaLee() || {}).cuenta || '', via: (u ? u.via : FG_AUTO.via) || '', quien: c.quien || '', conCuentaPropia: !!(c.sid && rtGuardado(c.sid)),   // (la cuenta de los informes, con la que se lee; v1.417: o la de quien programo)
    proyectosCorrida: ((u ? u.proyectos : FG_AUTO.proyectos) || []).slice(0, 200),   // v1.433: lo de cada proyecto en la ultima corrida
    cuentaPortal: typeof cpaResumen === 'function' ? cpaResumen() : null,             // v1.433: la cuenta propia de la actualizacion
    proxima: typeof paProxima === 'function' ? paProxima(c, Date.now()) : '' };
}
setInterval(() => {
  try {
    const conf = paLeeConf(), h = infTocaAhora(conf, Date.now());
    if (!h || !conf.proyectos.length || FG_AUTO.corriendo || INF_ESTADO.corriendo) return;   // (con otra lectura en curso, al siguiente minuto)
    const dia = infAhoraPeru(Date.now()).dia, prev = (conf.intentos || {})[h];
    if (prev && prev.dia === dia && prev.t && Date.now() - prev.t < PA_ENTRE_INTENTOS) return;   // v1.433: el segundo intento, 10 minutos despues (antes: 30 s, y un tropiezo pasajero gastaba los dos)
    conf.intentos = Object.assign({}, conf.intentos, { [h]: { dia, n: prev && prev.dia === dia ? prev.n + 1 : 1, t: Date.now() } });
    paGuardaConf(conf);
    fgActualizaGuardados('programada ' + h, conf.proyectos).then((ok) => {
      if (ok) { const c2 = paLeeConf(); c2.ultimas = Object.assign({}, c2.ultimas, { [h]: dia }); paGuardaConf(c2); }
    }).catch(e => console.warn('[portal] actualizacion programada: ' + e.message));
  } catch (e) {}
}, 30000).unref();
/**
 * v1.433: la NUBE (hub) y el nombre de cada proyecto elegido, en la configuracion (que va al respaldo). La lista del portal
 * (portal-proyectos.json) no va al respaldo: tras un reinicio queda vacia hasta que alguien abre el portal, y un proyecto aun
 * sin analisis guardado quedaba "sin hub". Devuelve si cambio algo (se mantiene lo anotado si la lista no lo trae).
 */
function paAnotaHubs(c, lista) {
  const prev = c.proyInfo || {}, nuevo = {};
  for (const pid of c.proyectos || []) {
    const p = (lista || []).find(x => x && x.id === pid);
    const v = p && p.hub ? { hub: String(p.hub), nombre: String(p.nombre || '').slice(0, 160) } : prev[pid];
    if (v) nuevo[pid] = v;
  }
  const cambio = JSON.stringify(nuevo) !== JSON.stringify(prev);
  c.proyInfo = nuevo;
  return cambio;
}
/** v1.433: la ultima corrida, GUARDADA en la configuracion (sobrevive a un reinicio; sin tokens). */
function paAnotaCorrida() {
  const c = paLeeConf();
  c.ultimaCorrida = { motivo: FG_AUTO.motivo || '', inicio: FG_AUTO.inicio ? new Date(FG_AUTO.inicio).toISOString() : '', fin: FG_AUTO.ultima || new Date().toISOString(),
    hechos: FG_AUTO.hechos || 0, total: FG_AUTO.total || 0, via: FG_AUTO.via || '', errores: (FG_AUTO.errores || []).slice(0, 12).map(e => sinTokens(String(e)).slice(0, 400)),
    proyectos: (FG_AUTO.proyectos || []).slice(0, 200) };
  paGuardaConf(c);
}
/** v1.433: la proxima hora programada, en palabras ("hoy 13:00", "manana 07:00"). Pura. */
function paProxima(conf, ms) {
  if (!conf || !conf.activo || !(conf.horas || []).length || !(conf.proyectos || []).length) return '';
  const { dia, hora } = infAhoraPeru(ms);
  const pend = infTocaAhora(conf, ms);
  if (pend) return 'ahora (la de las ' + pend + ', pendiente)';
  const hs = (conf.horas || []).filter(h => /^\d{2}:\d{2}$/.test(h)).slice().sort();
  const hoy = hs.find(h => h > hora && (conf.ultimas || {})[h] !== dia);
  return hoy ? 'hoy ' + hoy : (hs.length ? 'manana ' + hs[0] : '');
}

/*
 * v1.433 — LA CUENTA PROPIA DE LA ACTUALIZACION AUTOMATICA. Erick (02/11/2026): "la idea es que funcione solo sin necesidad de
 * que tenga abierto el visor o el portal de proyectos, porque no está funcionando". La corrida programada leia con la SESION con
 * la que se pulso "Guardar" (v1.417), y el refresco de esa sesion vive en el disco de Render (sesiones-rt.json, sin respaldo),
 * que se vacia en cada despliegue o reinicio; ademas cada entrada al portal crea una sesion NUEVA (otro sid). Tras un reinicio,
 * a la hora programada no habia cuenta: dos intentos "sin cuenta de usuario", nada leido, y el error solo en memoria.
 * Ahora la actualizacion tiene SU cuenta: el administrador la conecta una vez ("Conectar mi cuenta de Autodesk"): Autodesk
 * entrega un permiso PROPIO (no lo comparte ninguna sesion del navegador: nadie mas lo renueva). Su refresco se guarda cifrado
 * (AES-256-GCM, con una clave sacada de SESSION_SECRET, que no sale de Render) en portal-cuenta.json, que SI va al respaldo de
 * GitHub (cifrado otra vez si hay DATOS_CLAVE): al arrancar vuelve con lo demas. Solo la usa el servidor: se renueva al correr
 * (y una vez por semana para que no venza), y cada renovacion se guarda y respalda en el acto. Si Autodesk la rechaza, se mira
 * la copia del respaldo (al desplegar conviven dos instancias unos minutos: la otra pudo renovarla) y, si no, se dice.
 */
const CPA_ARCH = path.join(RAIZ_DATOS, 'portal-cuenta.json');
const CPA_SECRETO_OK = !!process.env.SESSION_SECRET && String(process.env.SESSION_SECRET).length >= 12 && process.env.SESSION_SECRET !== 'cambia-esto';   // (sin un secreto propio no va al respaldo)
const CPA_MANTENER = 6 * 86400000;   // (el refresco de Autodesk vence a los 14-15 dias sin uso)
const CPA = { at: '', exp: 0, desde: 0, renov: null, esperaHasta: 0 };
const CPA_PAUSA = 60 * 1000;   // tras una renovacion fallida, un minuto sin volver a intentar (Autodesk caido: sin tormenta de pedidos)
let CPA_CLAVE = null;
const cpaClave = () => CPA_CLAVE || (CPA_CLAVE = crypto.scryptSync(String(process.env.SESSION_SECRET || 'visor'), 'visor-portal-cuenta', 32));
function cpaCifra(txt) {
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', cpaClave(), iv);
  const e = Buffer.concat([c.update(String(txt), 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), e]).toString('base64');
}
function cpaDescifra(b64) {
  try {
    const b = Buffer.from(String(b64 || ''), 'base64'), d = crypto.createDecipheriv('aes-256-gcm', cpaClave(), b.subarray(0, 12));
    d.setAuthTag(b.subarray(12, 28));
    return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8');
  } catch (e) { return ''; }
}
/** La cuenta guardada: { rt, quien, correo, desde, renovada, cuando, fallo } o null. */
function cpaLee() {
  const j = leeJsonSeguro(CPA_ARCH, null), c = j && j.cuenta;
  if (!c || !c.c) return null;
  return Object.assign({}, c, { rt: cpaDescifra(c.c) });
}
/** Se escribe SIN el refresco en claro (solo cifrado en `c`). `cuando`: si dos copias chocan en el respaldo, gana la mas reciente. */
function cpaEscribe(cuenta) {
  const limpia = {}; for (const k of ['c', 'cuando', 'quien', 'correo', 'desde', 'renovada', 'por', 'fallo']) if (cuenta[k] !== undefined) limpia[k] = cuenta[k];
  const j = { v: 1, cuenta: limpia };
  if (CPA_SECRETO_OK) guardaYRespalda(CPA_ARCH, j);
  else { try { fs.mkdirSync(path.dirname(CPA_ARCH), { recursive: true }); } catch (e) {} guardaJson(CPA_ARCH, j); }
}
/**
 * Al respaldo EN EL ACTO, fuera de la cola (respaldo.subeAparte): Autodesk ya anulo el permiso anterior, y si el proceso muere
 * antes de que el nuevo llegue a GitHub, el siguiente arranque restauraria uno gastado. Se espera (hasta 20 s) ANTES de usar el
 * permiso nuevo; si GitHub no responde, queda en la cola de siempre y se dice en el registro.
 */
async function cpaSube() {
  if (!CPA_SECRETO_OK || typeof respaldo.subeAparte !== 'function') return { estado: 'local' };
  let reloj = null;
  try { return await Promise.race([respaldo.subeAparte(CPA_ARCH), new Promise(r => { reloj = setTimeout(() => r({ estado: 'error', error: 'GitHub no respondio en 20 s' }), 20000); })]); }
  catch (e) { return { estado: 'error', error: e.message }; }
  finally { clearTimeout(reloj); }
}
/** Le avisa a Autodesk que ese permiso ya no vale (al desconectar, al reemplazar la cuenta, o uno que sobro). Sin esperar ni fallar. */
function cpaRevoca(rt) {
  if (!rt) return;
  fetch(AUTH_BASE + '/revoke', { method: 'POST', headers: { Authorization: 'Basic ' + Buffer.from(CLIENT_ID + ':' + CLIENT_SECRET).toString('base64'), 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ token: rt, token_type_hint: 'refresh_token' }) }).catch(() => {});
}
function cpaFalloTxt() { const c = cpaLee(); return c && c.fallo ? String(c.fallo.motivo || '') : (c && !c.rt ? 'no se pudo descifrar (cambio SESSION_SECRET)' : ''); }
const cpaRechazo = (e) => !!(e && (e.status === 400 || e.status === 401));   // (Autodesk dijo que no; un 5xx o la red, no)
async function cpaRenuevaYa() {
  const c = cpaLee();
  if (!c) return '';
  if (Date.now() < CPA.esperaHasta) return '';   // (fallo hace menos de un minuto: no se insiste)
  const pide = (rt) => pideToken({ grant_type: 'refresh_token', refresh_token: rt, scope: SCOPES.join(' ') });
  let d = null, err0 = null, err1 = null, usado = c.rt, probo1 = false;
  if (c.rt) { try { d = await pide(c.rt); } catch (e) { err0 = e; } }
  if (!d) {
    // al desplegar conviven dos instancias unos minutos: la otra pudo renovarla y subir la nueva al respaldo. Solo si la de
    // arriba es MAS NUEVA que la de aqui (si es mas vieja, es una que no alcanzo a subir: ya esta gastada)
    try {
      const a = await respaldo.leeActual(respaldo.relDe(CPA_ARCH));
      const cr = a && a.estado === 'ok' ? ((JSON.parse(a.texto) || {}).cuenta || null) : null, rt2 = cr && cr.c ? cpaDescifra(cr.c) : '';
      if (rt2 && rt2 !== c.rt && Number(cr.cuando || 0) > Number(c.cuando || 0)) { probo1 = true; try { d = await pide(rt2); usado = rt2; } catch (e2) { err1 = e2; } }
    } catch (e) {}
  }
  // mientras se renovaba, ¿la desconectaron o conectaron otra? Entonces ya no es suya: no se escribe nada
  const ahora = cpaLee(), cambio = !ahora || ahora.c !== c.c;
  if (!d) {
    CPA.esperaHasta = Date.now() + CPA_PAUSA;
    if (cambio) return '';
    const err = err1 || err0, motivo = sinTokens(String((err && err.message) || 'no se pudo descifrar la cuenta guardada')).slice(0, 200);
    const muerta = !c.rt || (cpaRechazo(err0) && (!probo1 || cpaRechazo(err1)));   // (decide lo que Autodesk dijo de la de AQUI; la del respaldo, solo si era mas nueva)
    cpaEscribe(Object.assign({}, c, { fallo: { t: new Date().toISOString(), motivo, muerta } }));
    console.warn('[portal] la cuenta propia de la actualizacion no se pudo renovar: ' + motivo);
    return '';
  }
  if (cambio) { cpaRevoca(d.refresh_token); return ''; }   // (el permiso que sobro se anula)
  cpaEscribe(Object.assign({}, c, { c: cpaCifra(d.refresh_token || usado), cuando: Date.now(), renovada: new Date().toISOString(), fallo: null }));
  const sub = await cpaSube();   // ANTES de usar el permiso nuevo
  if (sub.estado === 'error') console.warn('[portal] la cuenta renovada aun no llega al respaldo (queda en la cola): ' + sinTokens(sub.error || ''));
  CPA.at = d.access_token; CPA.exp = Date.now() + (d.expires_in || 3600) * 1000; CPA.desde = Date.now(); CPA.esperaHasta = 0;
  return CPA.at;
}
/** Una renovacion a la vez (si dos piden, esperan la misma): Autodesk anula el refresco anterior en cada una. */
function cpaRenueva() {
  if (!CPA.renov) CPA.renov = cpaRenuevaYa().catch(() => '').finally(() => { CPA.renov = null; });
  return CPA.renov;
}
/** El permiso vivo de la cuenta propia (como tokenVivoInformes): fresco se usa; vencido o forzado (un 401), se renueva. */
function tokenVivoPortal() {
  const fn = async (forzar) => {
    if (!forzar && CPA.at && Date.now() < CPA.exp - MARGEN) return CPA.at;
    if (forzar && CPA.at && Date.now() - CPA.desde < 60 * 1000) return CPA.at;   // (un 401 tardio de una peticion que salio con el permiso anterior: el nuevo ya esta; no se gasta otra renovacion)
    return (await cpaRenueva()) || (forzar ? CPA.at : '');
  };
  const c = cpaLee();
  fn.via = 'cuenta propia de la actualizacion (' + ((c && (c.quien || c.correo)) || 'administrador') + ')'; fn.vivo = true;
  return fn;
}
/** Lo que ve el administrador de la cuenta propia (sin el refresco). */
function cpaResumen() {
  const c = cpaLee();
  return { conectada: !!c, quien: (c && c.quien) || '', correo: (c && c.correo) || '', desde: (c && c.desde) || '', renovada: (c && c.renovada) || '',
    fallo: (c && c.fallo) || (c && !c.rt ? { motivo: 'no se pudo descifrar la cuenta guardada (cambio SESSION_SECRET): vuelve a conectarla', muerta: true } : null),
    respaldada: !!(c && CPA_SECRETO_OK && respaldo.activo), secretoPropio: CPA_SECRETO_OK, respaldoActivo: !!respaldo.activo };
}
// que no venza: si no se uso en 6 dias (actualizacion apagada), se renueva sola
setInterval(() => {
  try { const c = cpaLee(); if (c && c.rt && !(c.fallo && c.fallo.muerta) && Date.now() - Number(c.cuando || 0) > CPA_MANTENER && !FG_AUTO.corriendo) cpaRenueva(); } catch (e) {}
}, 30 * 60 * 1000).unref();
/**
 * La vuelta de Autodesk al conectar la cuenta propia (desde /api/auth/callback: todo `state` que empieza por "cpa-" viene aqui).
 * NO toca la sesion del navegador. Un `state` que no es el de esta sesion (otra pestana, uno viejo) -> "vencido", sin mas.
 */
async function cpaConectaVuelta(req, res) {
  const vuelve = (q) => res.redirect('/portal.html?cuentaAuto=' + q);
  if (!req.session.cpaEstado || req.query.state !== req.session.cpaEstado) return vuelve('vencido');
  const t0 = Number(req.session.cpaEstadoT || 0);
  delete req.session.cpaEstado; delete req.session.cpaEstadoT;
  if (!req.session.admin || Date.now() - t0 > 15 * 60 * 1000) return vuelve('vencido');
  if (req.query.error || !req.query.code) return vuelve('cancelado');
  try {
    const d = await pideToken({ grant_type: 'authorization_code', code: req.query.code, redirect_uri: CALLBACK_URL });
    if (!d.refresh_token) return vuelve('sin-refresco');
    const perfil = await leerPerfil(d.access_token), ahora = new Date().toISOString(), previa = cpaLee();
    cpaEscribe({ c: cpaCifra(d.refresh_token), cuando: Date.now(), quien: (perfil && perfil.nombre) || quienEs(req), correo: (perfil && perfil.email) || '', desde: ahora, renovada: ahora, por: quienEs(req), fallo: null });
    await cpaSube();
    CPA.at = d.access_token; CPA.exp = Date.now() + (d.expires_in || 3600) * 1000; CPA.desde = Date.now(); CPA.esperaHasta = 0;
    if (previa && previa.rt) cpaRevoca(previa.rt);   // (la que se reemplazo ya no vale)
    console.log('[portal] cuenta propia de la actualizacion conectada (' + ((perfil && perfil.email) || quienEs(req)) + ')');
    return vuelve('ok');
  } catch (e) { console.warn('[portal] no se pudo conectar la cuenta propia: ' + sinTokens(e.message || String(e))); return vuelve('error'); }
}
async function fgAnaliza(pid, hub, token, quienLee, job, fresco) {
    const LLAVE_D = 'docs-' + pid, LLAVE_P = pid;
    const docsP = (async () => {
      const c = censoCache.get(LLAVE_D);
      if (!fresco && c && Date.now() - c.t < 10 * 60 * 1000) return { filas: c.filas, proys: c.proys, revs: c.revs || [], cache: true, incompleto: !!c.incompleto, noLeidas: c.noLeidas || [] };   // v1.358: con su completitud
      const r = await censaDocsTodo(token, job, [pid]);
      // v1.406: la actualizacion AUTOMATICA no deja el censo en la cache: proyecto tras proyecto, se acumulaban todos en la
      // memoria de la corrida (en un portafolio grande, mas de 100 MB) para un uso que casi nunca llega (sirve 10 minutos)
      if (!job.automatico && (r.filas || []).length <= 20000) censoCache.set(LLAVE_D, { t: Date.now(), filas: r.filas, proys: r.proys, revs: r.revs || [], carpetas: job.carpetas,   // v1.419: un censo grande no se queda 10 min en memoria
                               carpetasLista: r.carpetas || [], noLeidas: r.noLeidas || [], incompleto: !!r.incompleto });
      return r;
    })();
    const incP = (async () => {
      const c = portafolioCache.get(LLAVE_P);
      if (!fresco && c && Date.now() - c.t < 10 * 60 * 1000) return c.datos;
      const jp = { estado: 'andando', proyectos: 0, hechos: 0, errores: [], t: Date.now(), sid: job.sid || '' };
      const d = await censaPortafolio(token, hub, jp, [pid]);
      if (!job.automatico && (d.incid || []).length <= 20000 && (d.proys || []).every(p => p.incCompleto !== false)) portafolioCache.set(LLAVE_P, { t: Date.now(), datos: d });   // v1.406: (idem); v1.422: las de un proyecto grande no se quedan 15 min en memoria (como el censo)
      return d;
    })().catch((e) => { job.errores.push('incidencias: ' + sinTokens(e.message || e)); return { incid: [], proys: [] }; });
    const d = await docsP;
    // v1.463: la actualizacion AUTOMATICA tambien deja al dia el conteo de «Modelos DEO - Estudios» de ese proyecto, con ESTA
    // misma lectura de Forma (sin volver a leerla): los modelos y el conteo por carpetas, como «Actualizar conteo»
    if (job.automatico) {
      try {
        let des = null; try { des = desgloseCarpetas(d.filas || [], d.urnPorRuta || {}); } catch (e) {}
        job.conteo = moConteoGuarda(pid, { filas: d.filas || [], proys: d.proys || [], incompleto: !!d.incompleto, noLeidas: d.noLeidas || [] }, modelosDeFilas(d.filas), des, quienLee);
      } catch (e) { job.conteo = { ok: false, motivo: 'No se pudo guardar el conteo: ' + String(e.message || e).slice(0, 120) }; }
    }
    job.fase = 'incidencias';
    const inc = await incP;
    job.fase = 'armando';
    const planes = leeJsonSeguro(CS_PLANES_ARCH, {}) || {};
    const pl = planes[pid] || {};
    const DFp = { filas: d.filas || [], proys: d.proys || [], f: {}, conEstado: (d.filas || []).some(x => x.estado), recorte: false, rev: null,
                  revs: d.revs || [], rondasN: null, cs: false, csPlan: pl.plan || { total: '', fin: '' }, hitos: pl.hitos || [], tot2: pl.tot2 || '',
                  fr: '', frDia: null, met: false };
    // v1.419: ya no se arma aqui el HTML con los datos (IREN Sur: el doble de memoria para nada); el navegador lo arma con la plantilla y /forma-datos
    job.archivos = DFp.filas.length; job.incidencias = (inc.incid || []).length;
    job.verificacion = ((inc.proys || []).find(x => x.verif) || {}).verif || null;   // v1.411: la verificacion con Forma al terminar de leer
    job.nombres = ((inc.proys || []).find(x => x.nombres) || {}).nombres || null;   // v1.412: quien ya no es miembro y los codigos sin nombre
    // v1.353: se GUARDA (los datos, no el HTML: el reporte se rearma con el plan vigente)
    job.fecha = new Date().toISOString(); job.quien = quienLee;
    /*
     * v1.358 — NADA DE FALSOS REPORTES. Los motores ya saben si la lectura salio completa (el censo:
     * carpetas no leidas; las incidencias: recibidas vs total y huecos). Eso se guarda y se DICE; y un
     * analisis INCOMPLETO no pisa a uno completo ya guardado (se muestra, pero no se guarda).
     */
    const nl = d.noLeidas || [];
    job.completitud = { docsIncompleto: !!d.incompleto || nl.length > 0, carpetasNoLeidas: nl.length, ejemplos: nl.slice(0, 5).map(x => String(x.ruta || x.nombre || x.carpeta || '').slice(0, 120)),
                        incidIncompleto: (inc.proys || []).some(x => x.incCompleto === false), errores: job.errores.slice(0, 5) };
    job.completitud.completo = !job.completitud.docsIncompleto && !job.completitud.incidIncompleto && !job.errores.length;
    const previo = job.completitud.completo ? null : leeJsonSeguro(fgRuta(pid), null);   // v1.406: solo hace falta si lo nuevo salio incompleto
    const pisaria = previo && previo.DF && (!previo.completitud || previo.completitud.completo) && !job.completitud.completo;
    if (pisaria) job.noGuardado = 'La lectura salio INCOMPLETA: no se guardo; se mantiene (y es lo que ves) el analisis guardado del ' + String(previo.fecha || '').replace('T', ' ').slice(0, 16) + ' (completo).';   // v1.422: (el tablero muestra lo guardado)
    if (!pisaria) try { fgGuarda(pid, { DF: { filas: DFp.filas, proys: DFp.proys, revs: DFp.revs, conEstado: DFp.conEstado }, incid: inc.incid || [], flujos: inc.flujos || [], hoy: inc.hoy || '',   // v1.356: + flujos
                          fecha: job.fecha, quien: quienLee, hub, archivos: job.archivos, incidencias: job.incidencias, avisos: job.errores.slice(0, 5), completitud: job.completitud, chinchetas: 1, estadosForma: 1, verificacion: job.verificacion, nombres: job.nombres }); }   // v1.410: estadosForma   // v1.408: ya guarda las chinchetas
    catch (e) { job.errores.push('no se pudo guardar el analisis: ' + e.message); job.noGuardado = 'El analisis se leyo, pero no se pudo guardar (' + e.message + ').'; }   // v1.422: se dice
}
app.post('/api/portal/:pid/forma', requirePortal, express.json({ limit: '8kb' }), async (req, res) => {
  if (!(req.session && req.session.admin)) return res.status(403).json({ error: 'solo-administrador', mensaje: 'El analisis lo actualiza el administrador; aqui se muestra el ultimo guardado.' });   // v1.353
  const quienLee = quienEs(req);
  const pid = String(req.params.pid || '');
  const hub = String((req.body && req.body.hub) || '');
  if (!pid || !hub) return res.status(400).json({ error: 'falta el proyecto o su hub' });
  for (const [k, j] of portalFormas) if (Date.now() - j.t > 30 * 60 * 1000 && j.estado !== 'andando') portalFormas.delete(k);   // v1.417: uno que sigue leyendo (IREN Sur, mas de 30 min) no se borra: el navegador lo sigue sondeando
  // v1.422: si ese proyecto YA se esta leyendo (recargaste la pagina, u otra pestana), se sigue ESE trabajo: dos lecturas de IREN Sur a la vez
  // duplicaban la memoria del servidor
  for (const [k, j] of portalFormas) if (j.pid === pid && j.estado === 'andando') return res.json({ trabajo: k, enCurso: true });
  const id = 'pf' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const job = { estado: 'andando', fase: 'documentos', carpetas: 0, archivos: 0, errores: [], t: Date.now(), sid: req.session.sid, pid };
  portalFormas.set(id, job);
  res.json({ trabajo: id });
  try {
    await fgAnaliza(pid, hub, tokenVivoSesion(req.session.sid, req.session.token), quienLee, job, false);   // v1.364: el mismo trabajo que usan las corridas programadas; v1.417: con el permiso vivo (se renueva solo pasada la hora)
    job.estado = 'listo';
  } catch (e) { job.estado = 'error'; job.error = sinTokens(e.message || String(e)); }
});
/*
 * v1.411 — COMPARAR CON FORMA AHORA. El analisis es una foto (Sechura, 21/10/2026: el visor 4.121 abiertas y 5.898 cerradas;
 * Forma, horas despues, 4.114 y 5.917: 12 creadas y 19 cerradas despues del analisis). Cuenta EN ESTE MOMENTO, en Forma, las
 * incidencias de cada estado (una consulta por estado, con filter[status] y el total que declara Autodesk; sin las
 * suprimidas) para compararlas con el analisis, sin leerlas todas. Solo el administrador, con su cuenta de Autodesk.
 */
const ESTADOS_ACC = ['draft', 'open', 'pending', 'in_progress', 'in_review', 'completed', 'not_approved', 'in_dispute', 'closed'];
app.get('/api/portal/:pid/forma-conteo', requirePortal, async (req, res) => {
  if (!(req.session && req.session.admin)) return res.status(403).json({ error: 'solo-administrador', mensaje: 'Solo el administrador compara con Forma.' });
  const token = req.session.token;
  if (!token) return res.status(401).json({ error: 'sin-autodesk', mensaje: 'Inicia sesion con tu cuenta de Autodesk para contar en Forma.' });
  const pid = String(req.params.pid || '').replace(/^b\./, '');
  if (!/^[\w.-]{1,80}$/.test(pid)) return res.status(400).json({ error: 'proyecto no valido' });
  try {
    const f = await cuentaIncidenciasForma(pid, token, req.session.sid), porEstado = {};   // (la misma cuenta de la verificacion)
    for (const [st, n] of Object.entries(f.porEstado)) if (n) porEstado[estadoIncidencia(st)] = (porEstado[estadoIncidencia(st)] || 0) + n;
    res.set('Cache-Control', 'no-store').json({ cuando: new Date().toISOString(), total: f.total, porEstado, cuadra: f.desglose });   // cuadra: el desglose suma el total
  } catch (e) { res.status(502).json({ error: 'forma', mensaje: 'Forma no respondio: ' + sinTokens(e.message || String(e)) }); }
});
// v1.416: la actualizacion programada del portal (solo el administrador; nunca desde un enlace)
const paSoloAdmin = (req, res) => { if (!(req.session && req.session.admin) || req.enlaceOk) { res.status(403).json({ error: 'solo-administrador', mensaje: 'La actualizacion automatica la configura el administrador.' }); return false; } return true; };
/** v1.417: la sesion (con refresco guardado) del administrador que configura: con ella lee la corrida si no hay cuenta de informes. Devuelve si cambio. */
function paAnotaSesion(c, req) {
  const sid = req.session && req.session.sid;
  if (!sid || !(rtGuardado(sid) || req.session.rt)) return false;
  if (req.session.rt && !rtGuardado(sid)) { try { rtGuarda(sid, req.session.rt); } catch (e) {} }
  const quien = quienEs(req);
  if (c.sid === sid && c.quien === quien) return false;
  c.sid = sid; c.quien = quien; return true;
}
app.get('/api/portal/actualizacion', requirePortal, (req, res) => { if (!paSoloAdmin(req, res)) return; res.set('Cache-Control', 'no-store').json(paEstado()); });
app.put('/api/portal/actualizacion', requirePortal, express.json({ limit: '64kb' }), (req, res) => {
  if (!paSoloAdmin(req, res)) return;
  const b = req.body || {}, c = paLeeConf();
  if ('activo' in b) c.activo = !!b.activo;
  if (Array.isArray(b.horas)) {
    const hs = [...new Set(b.horas.map(h => String(h || '').trim()).filter(h => /^([01]\d|2[0-3]):[0-5]\d$/.test(h)))].sort();
    if (!hs.length && c.activo) return res.status(400).json({ error: 'sin-horas', mensaje: 'Pon al menos una hora (HH:MM).' });
    c.horas = hs.slice(0, 4);
  }
  if (Array.isArray(b.proyectos)) c.proyectos = [...new Set(b.proyectos.map(String).filter(x => /^[\w.-]{1,80}$/.test(x)))].slice(0, 200);
  paAnotaHubs(c, (leeJsonSeguro(path.join(RAIZ_DATOS, 'portal-proyectos.json'), null) || {}).proyectos || []);   // v1.433: la nube de cada proyecto elegido
  paAnotaSesion(c, req);   // v1.417
  paGuardaConf(c);
  res.json(Object.assign({ ok: true }, paEstado()));
});
app.post('/api/portal/actualizacion/ahora', requirePortal, (req, res) => {
  if (!paSoloAdmin(req, res)) return;
  const c = paLeeConf();
  if (!c.proyectos.length) return res.status(400).json({ error: 'sin-proyectos', mensaje: 'Elige al menos un proyecto.' });
  if (FG_AUTO.corriendo) return res.json({ ok: false, error: 'ya-corriendo', mensaje: 'Ya hay una actualizacion en curso (' + (FG_AUTO.cual || '') + ').' });
  if (INF_ESTADO.corriendo) return res.json({ ok: false, error: 'informes', mensaje: 'Hay una corrida de instantaneas en curso: espera a que termine.' });
  if (paAnotaSesion(c, req)) paGuardaConf(c);   // v1.417
  fgActualizaGuardados('a pedido de ' + quienEs(req), c.proyectos).catch(e => console.warn('[portal] actualizacion a pedido: ' + e.message));
  res.json({ ok: true });
});
/*
 * v1.433: CONECTAR LA CUENTA PROPIA de la actualizacion (ver cpaConectaVuelta). Un inicio de sesion de Autodesk aparte, con su
 * `state` (de un solo uso, 15 min): la vuelta pasa por /api/auth/callback, que la reconoce por ese `state` y NO toca la sesion
 * del navegador. Si ya estas dentro de Autodesk, vuelve en un segundo; `otra=1` pide la clave (para elegir otra cuenta).
 * Es un POST desde un formulario del propio portal (se mira su origen): un enlace de otro sitio no puede reemplazar la cuenta.
 */
app.post('/api/portal/actualizacion/conectar', requirePortal, express.urlencoded({ extended: false, limit: '1kb' }), (req, res) => {
  if (!paSoloAdmin(req, res)) return;
  // (un formulario de ESTE sitio: un enlace o un formulario de otro sitio no reemplaza la cuenta)
  let h = ''; try { h = new URL(String(req.headers.origin && req.headers.origin !== 'null' ? req.headers.origin : (req.headers.referer || ''))).host; } catch (e) {}
  if (!h || h !== String(req.get('host') || '')) return res.status(403).json({ error: 'origen', mensaje: 'Conecta la cuenta desde la ventana "Actualizacion automatica" del portal.' });
  if (req.session.cuentaAjena) return res.redirect(303, '/portal.html?cuentaAuto=ajena');   // (entraste con la cuenta del reemplazo, v1.407)
  const estado = 'cpa-' + crypto.randomBytes(16).toString('hex');
  req.session.cpaEstado = estado; req.session.cpaEstadoT = Date.now();
  const url = new URL(AUTH_BASE + '/authorize');
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('client_id', CLIENT_ID);
  url.searchParams.set('redirect_uri', CALLBACK_URL);
  url.searchParams.set('scope', SCOPES.join(' '));
  url.searchParams.set('state', estado);
  if (req.body && req.body.otra === '1') url.searchParams.set('prompt', 'login');
  res.redirect(303, url.toString());
});
/** v1.433: desconectar la cuenta propia: se borra (del disco y del respaldo) y se le avisa a Autodesk que ese permiso ya no vale. */
app.delete('/api/portal/actualizacion/cuenta', requirePortal, (req, res) => {
  if (!paSoloAdmin(req, res)) return;
  const c = cpaLee();
  try { fs.unlinkSync(CPA_ARCH); } catch (e) {}
  try { respaldo.marca(CPA_ARCH, true); } catch (e) {}
  CPA.at = ''; CPA.exp = 0;
  if (c && c.rt) cpaRevoca(c.rt);
  console.log('[portal] cuenta propia de la actualizacion desconectada por ' + quienEs(req));
  res.json(Object.assign({ ok: true }, paEstado()));
});
/*
 * v1.412 — LOS CODIGOS QUE AUTODESK NO IDENTIFICA. Si ni los miembros (activos, pendientes y retirados) ni las empresas y
 * funciones del proyecto dicen a quien corresponde un codigo de "Creado por" o "Asignado a", el administrador le pone el
 * nombre desde el portal (el boton al lado del codigo). Vale al instante en el portal (sin volver a leer) y, desde la
 * siguiente lectura, en el analisis, el informe y el visor. Se guarda por proyecto (y va al respaldo de GitHub).
 */
const COD_PROHIBIDO = /^(__proto__|constructor|prototype)$/;   // (nunca como clave del archivo: no tocar el prototipo de los objetos)
const codPid = (req) => { const pid = String(req.params.pid || '').replace(/^b\./, ''); return /^[\w.-]{1,80}$/.test(pid) && !COD_PROHIBIDO.test(pid) ? pid : ''; };
function nombresCodApi(req, res) {
  const pid = codPid(req); if (!pid) return res.status(400).json({ error: 'proyecto no valido' });
  if (!req.enlaceOk && !(req.session && (req.session.pase || req.session.admin))) return res.set('Cache-Control', 'no-store').json({ nombres: {} });   // (sin pase no se ven personas: como el detalle del portal)
  if (req.enlaceOk && req.enlaceOk.proyectos && !req.enlaceOk.proyectos.includes(String(req.params.pid))) return res.status(403).json({ error: 'fuera-del-enlace', mensaje: 'Ese proyecto no esta en este enlace.' });
  const todos = leerJson(NOMBRES_COD_FILE) || {};
  res.set('Cache-Control', 'no-store').json({ nombres: Object.prototype.hasOwnProperty.call(todos, pid) ? (todos[pid] || {}) : {} });
}
app.get('/api/portal/:pid/nombres', requirePortal, nombresCodApi);
app.get('/api/enlace/nombres/:pid', requireEnlace, nombresCodApi);   // (la vista compartida por enlace tambien ve los nombres)
app.put('/api/portal/:pid/nombre', requirePortal, (req, res) => {
  if (!(req.session && req.session.admin) || req.enlaceOk) return res.status(403).json({ error: 'solo-administrador', mensaje: 'Solo el administrador pone nombre a un codigo.' });
  const pid = codPid(req); if (!pid) return res.status(400).json({ error: 'proyecto no valido' });
  const codigo = String((req.body && req.body.codigo) || '').trim().slice(0, 80), nombre = String((req.body && req.body.nombre) || '').replace(/\s+/g, ' ').trim().slice(0, 120);
  if (!codigo || COD_PROHIBIDO.test(codigo)) return res.status(400).json({ error: 'falta-codigo' });
  const todos = leerJson(NOMBRES_COD_FILE) || {};
  if (!Object.prototype.hasOwnProperty.call(todos, pid) || !todos[pid] || typeof todos[pid] !== 'object') todos[pid] = {};
  if (nombre) todos[pid][codigo] = nombre; else delete todos[pid][codigo];
  if (!guardarJson(NOMBRES_COD_FILE, todos)) return res.status(500).json({ error: 'no-se-pudo-guardar' });
  cacheGente.delete(pid);
  res.json({ ok: true, nombres: todos[pid] });
});
app.get('/api/portal/forma/:id', requirePortal, (req, res) => {
  const j = portalFormas.get(String(req.params.id || ''));
  if (!j) return res.status(404).json({ error: 'ese trabajo ya no existe: vuelve a cargar' });
  if (j.estado !== 'listo') return res.json({ estado: j.estado, fase: j.fase, carpetas: j.carpetas || 0, archivos: j.archivos || 0, error: j.error || '' });
  res.json({ estado: 'listo', verificacion: j.verificacion || null, nombres: j.nombres || null, html: j.html, archivos: j.archivos, incidencias: j.incidencias, avisos: j.errores, fecha: j.fecha || '', quien: j.quien || '', completitud: j.completitud || null, noGuardado: j.noGuardado || '' });   // v1.358
});

app.get('/api/portal/proyectos', requirePortal, async (req, res) => {
  if (!(req.session.admin || puedeEscribir(req))) return res.status(403).json({ error: 'solo-miembros' });
  try {
    const { token } = await infToken();
    const r = await proyectosDeTodasLasNubes(token, { errores: [] });
    const conf = infLeeConf();
    const proyectos = (r.proys || []).map(p => ({ id: p.id, nombre: p.nombre || p.name || p.id, hub: p.hub, nube: ((r.hubs || []).find(h => h.id === p.hub) || {}).nombre || '' }));
    if (proyectos.length) { try { guardaJson(path.join(RAIZ_DATOS, 'portal-proyectos.json'), { t: new Date().toISOString(), proyectos }); } catch (e) {} }   // v1.357: para la vista compartida
    if (proyectos.length) { try { const pc = paLeeConf(); if ((pc.proyectos || []).length && paAnotaHubs(pc, proyectos)) paGuardaConf(pc); } catch (e) {} }   // v1.433: la nube de los proyectos programados, al respaldo
    res.json({ proyectos, programados: conf.proyectos || [] });
  } catch (e) {
    // v1.418: si Autodesk no responde (o no hay permiso), la ultima lista vista (portal-proyectos.json): el portal no se queda sin proyectos
    const g = leeJsonSeguro(path.join(RAIZ_DATOS, 'portal-proyectos.json'), null);
    if (g && Array.isArray(g.proyectos) && g.proyectos.length) return res.json({ proyectos: g.proyectos, programados: (infLeeConf().proyectos || []), deCache: true, aviso: sinTokens(e.message || String(e)) });
    res.status(500).json({ error: sinTokens(e.message || String(e)) });
  }
});
// v1.330: PUBLICO (sin sesion), a pedido. Solo cifras agregadas por proyecto: ni documentos,
// ni incidencias, ni modelos. Como cualquiera puede pedirlo, se arma como mucho una vez por minuto.
const PORTAL_CACHE = { t: 0, datos: null, firma: '' };
/*
 * v1.348 — EL PORTAL, CON LA CUENTA DE AUTODESK (a pedido: "con esto tenemos seguridad en la informacion").
 * Igual que el visor: hace falta el pase y la sesion de Autodesk; los visitantes no entran (tampoco
 * tienen Documentacion en Forma ni Flujos en la portada).
 */
async function requirePortal(req, res, next) {
  if (req.session && req.session.visitante) return res.status(403).json({ error: 'solo-miembros', mensaje: 'El portal de proyectos no esta disponible para visitantes.' });
  if (!portalVigente(req)) return res.status(401).json({ error: 'sesion-expirada', mensaje: 'Inicia sesion con tu cuenta de Autodesk Forma para entrar al portal.' });   // v1.363
  return requireAuth(req, res, next);
}
app.get('/api/portal', requirePortal, portalApi);
function portalApi(req, res) {
  // v1.354: la vista compartida por enlace ve lo mismo que un miembro (sin generar ni actualizar)
  const verTodo = !!(req.session && (req.session.pase || req.enlaceOk));
  // v1.341: ?detalle=<id> devuelve las filas compactas de ese proyecto (documentos y flujos/incidencias)
  // v1.367: un enlace puede estar limitado a ciertos proyectos: lo demas no sale (ni el detalle, ni el analisis)
  const permitido = (pid) => !(req.enlaceOk && req.enlaceOk.proyectos) || req.enlaceOk.proyectos.includes(String(pid));
  if (req.query && req.query.detalle) {
    if (!permitido(req.query.detalle)) return res.status(403).json({ error: 'fuera-del-enlace', mensaje: 'Ese proyecto no esta en este enlace.' });
    const pid = String(req.query.detalle).replace(/[^\w.-]/g, '_');
    const docs = leeJsonSeguro(path.join(INF_DIR, 'det-' + pid + '-docs.json'), null), fi = leeJsonSeguro(path.join(INF_DIR, 'det-' + pid + '-fi.json'), null);
    // v1.342: el portal es PUBLICO: sin sesion no salen nombres de personas, titulos de incidencias ni nombres de flujos
    if (!verTodo) {
      if (docs && docs.docs) docs.docs = docs.docs.map(r => r.slice(0, 7).concat(['', '', r[9] || '']));
      if (fi && fi.incid) fi.incid = fi.incid.map(r => r.slice(0, 12).concat([r[12] || '', '', '']));
      if (fi && fi.flujos) fi.flujos = fi.flujos.map(r => r.slice(0, 5).concat(['']));
    }
    return res.json(JSON.parse(sinTokens(JSON.stringify({ docs, fi, conSesion: verTodo }))));   // v1.346: sin tokens, aunque quedaran guardados de antes
  }
  // v1.333: si aparecio una instantanea nueva, se rehace YA (no espera al minuto): "Actualizar" la ve al instante
  let lista = [];
  try { lista = fs.readdirSync(INF_DIR).filter(a => /^inf-.*\.json$/.test(a)).sort(); } catch (e) {}
  const firma = lista.length + '|' + (lista[lista.length - 1] || '');
  if (!PORTAL_CACHE.datos || PORTAL_CACHE.firma !== firma || Date.now() - PORTAL_CACHE.t > 60 * 1000) {
    PORTAL_CACHE.firma = firma;
    let corridas = [];
    try {
      corridas = lista.slice(-180).map(a => infLeeLiviano(a)).filter(Boolean);   // v1.406: livianos (el portal no usa la lista de incidencias ni el historial)
    } catch (e) {}
    PORTAL_CACHE.datos = { proyectos: JSON.parse(sinTokens(JSON.stringify(portalDeCorridas(corridas)))), corridas: corridas.length,   // v1.346: sin tokens
      ultima: corridas.length ? (corridas[corridas.length - 1].fecha || '') + ' ' + (corridas[corridas.length - 1].hora || '') : '' };
    PORTAL_CACHE.t = Date.now();
  }
  // v1.333: quien tiene sesion de miembro o administrador puede pedir una instantanea nueva desde el portal
  const puedeGenerar = !!(req.session && req.session.pase && req.session.admin);   // v1.416: solo el administrador (a pedido: los miembros no toman instantaneas desde el portal)
  const datos = (req.enlaceOk && req.enlaceOk.proyectos) ? Object.assign({}, PORTAL_CACHE.datos, { proyectos: (PORTAL_CACHE.datos.proyectos || []).filter(p => permitido(p.id) || permitido(p.nombre)) }) : PORTAL_CACHE.datos;   // v1.367
  res.json(Object.assign({}, datos, { puedeGenerar, verTodo, esAdmin: !!(req.session && req.session.admin), miembro: !!(req.session && req.session.pase && typeof puedeEscribir === 'function' && puedeEscribir(req)), corriendo: !!INF_ESTADO.corriendo,   // v1.416: miembro (ve todos los proyectos de las nubes, como antes, aunque ya no tome instantaneas)   // v1.353: esAdmin paso: puedeGenerar ? (INF_ESTADO.paso || '') : '',
    // v1.335: de que corrida se trata y si lleva rato sin avanzar
    motivo: puedeGenerar && INF_ESTADO.corriendo ? (INF_ESTADO.motivo || '') : '', desde: puedeGenerar && INF_ESTADO.corriendo ? INF_ESTADO.inicio : null,
    sinAvanceMin: puedeGenerar && INF_ESTADO.corriendo ? Math.round((Date.now() - (INF_ESTADO.pasoT || INF_ESTADO.inicio || Date.now())) / 60000) : 0,
    enlace: req.enlaceOk ? { nombre: req.enlaceOk.nombre, vence: req.enlaceOk.vence, ve: req.enlaceOk.ve || { aconex: false }, proyectos: req.enlaceOk.proyectos || null } : null,   // v1.354; v1.452: + lo que ve
    todos: req.enlaceOk ? ((leeJsonSeguro(path.join(RAIZ_DATOS, 'portal-proyectos.json'), null) || {}).proyectos || []).filter(p => permitido(p.id)) : undefined }));   // v1.357: todos los proyectos (la ultima lista vista); v1.367: solo los del enlace
}

app.get('/api/incidencias/:proj/todas-resumen', requireAuth, async (req, res) => {
  if (!(req.session && req.session.admin)) return res.status(403).json({ error: 'solo-admin' });
  const pid = idIssues(req.params.proj);
  try {
    /*
     * v1.280 — LAS MISMAS PAGINAS, TRES A LA VEZ. Con 10.000+ incidencias (Sechura,
     * Talara II, los de ANIN) la lectura en serie eran 100+ paginas una tras otra y
     * el panel se quedaba en "Leyendo TODAS...". La primera pagina da el TOTAL;
     * el resto se reparte entre tres lectores. Mismas reglas: paginaIssues con
     * sus reintentos, las borradas fuera, y si una pagina no sale, error (como antes).
     */
    const lista = [];
    const vistos = new Set();
    let total = null;
    const url = (off) => `${ISSUES(pid)}/issues?limit=100&offset=${off}&sortBy=-createdAt`;
    // v1.345: ?copias=<nombre del origen>: que incidencias de ESE origen ya estan copiadas aqui (por quien sea),
    // por la nota de trazabilidad que deja la copia en la descripcion. Las suprimidas no cuentan.
    const origenCopias = String((req.query && req.query.copias) || '');
    const copias = {};
    // v1.407: ?recreadas=1: que incidencias de ESTE proyecto ya se recrearon por traspaso (por la nota de la nueva, sin depender del nombre del proyecto)
    const conRecreadas = String((req.query && req.query.recreadas) || '') === '1';
    const recreadas = {};
    const toma = (d) => {
      for (const i of (d.results || [])) {
        if (i.deleted || vistos.has(i.id)) continue;
        vistos.add(i.id);
        lista.push(resumenIssue(i));
        if (origenCopias) { const c = copiaDeOrigen(i.description, origenCopias); if (c && !copias[c]) copias[c] = i.displayId; }
        if (conRecreadas) { const o = recreadaDe(i.description); if (o && !recreadas[o]) recreadas[o] = { n: i.displayId, autor: i.createdBy || '' }; }
      }
    };
    const d0 = await paginaIssues(url(0), req.session.token, req.session.sid);
    if (d0.pagination && d0.pagination.totalResults != null) total = +d0.pagination.totalResults;
    toma(d0);
    if ((d0.results || []).length >= 100) {
      if (total != null) {
        const offs = [];
        for (let off = 100; off < Math.min(total, 100000); off += 100) offs.push(off);
        let k = 0, fallo = null;
        const lector = async () => {
          while (k < offs.length && !fallo) {
            const off = offs[k++];
            try { toma(await paginaIssues(url(off), req.session.token, req.session.sid)); }
            catch (e) { fallo = fallo || e; }
          }
        };
        await Promise.all([0, 1, 2].map(lector));
        if (fallo) throw fallo;
      } else {
        // Sin total declarado: en serie, como siempre, hasta una pagina corta.
        for (let off = 100; off < 100000; off += 100) {
          const d = await paginaIssues(url(off), req.session.token, req.session.sid);
          toma(d);
          if ((d.results || []).length < 100) break;
        }
      }
    }
    lista.sort((a, b) => (+b.num || 0) - (+a.num || 0));
    if (conRecreadas) return res.json(origenCopias ? { lista, total, copias, recreadas } : { lista, total, recreadas });   // v1.407
    res.json(origenCopias ? { lista, total, copias } : { lista, total });
  } catch (e) { res.status(e.status === 403 ? 403 : 500).json({ error: e.message }); }
});

/** v1.280: el resumen de una incidencia que usa el traspaso (el mismo de la v1.278). Pura. */
/** v1.345: "Copiada desde la incidencia #64 de "<origen>"..." -> "64" si el origen coincide. Pura. */
function copiaDeOrigen(desc, origen) {
  /*
   * v1.407: TODAS las notas, no solo la primera. Una incidencia recreada por traspaso (v1.407) lleva su nota
   * ("Copiada desde la incidencia #3116 de "<este proyecto>"...") DESPUES de la descripcion original, que puede traer
   * ya otra nota (la de una copia desde la nube secundaria). Con una sola nota, igual que antes.
   */
  const o = String(origen || '').trim().toLowerCase(), re = /Copiada desde la incidencia #(\d+) de "([^"]+)"/g;
  for (let m = re.exec(String(desc || '')); m; m = re.exec(String(desc || ''))) if (m[2].trim().toLowerCase() === o) return m[1];
  return '';
}
/*
 * v1.407: "Copiada desde la incidencia #3116 de "<proyecto>" (creada el ...). Traspaso (...": la nota que deja el traspaso
 * como creador en la nueva -> "3116". Sin depender del nombre del proyecto (puede cambiar, venir vacio o llevar comillas) y
 * sin confundirse con las copias desde otra nube (esas no dicen "Traspaso"). La PRIMERA nota: si la nueva vuelve a
 * traspasarse, su descripcion arrastra la nota anterior despues de la suya. Pura.
 */
function recreadaDe(desc) {
  const m = /Copiada desde la incidencia #(\d+) de "[^\n]*?" \(creada el [^\n]*?\)\. Traspaso \(/.exec(String(desc || ''));
  return m ? m[1] : '';
}
function resumenIssue(i) {
  // v1.336: "plano" = su chincheta esta en una hoja 2D (para filtrar al copiar entre nubes)
  const det = (((i.linkedDocuments || [])[0] || {}).details) || {};
  return { id: i.id, num: i.displayId, titulo: String(i.title || '').slice(0, 120), estado: i.status,
           autor: i.createdBy || '', asignada: i.assignedTo || '', asignadaTipo: i.assignedToType || '',
           plano: !!(det.viewable && det.viewable.is3D === false) };
}

/**
 * v1.280: las incidencias de una sola persona con el FILTRO de Autodesk
 * (filter[createdBy] / filter[assignedTo]). Si Autodesk devolviera filas que no
 * cumplen el filtro (lo ignoro), se quedan solo las que si y se avisa. Pura
 * salvo por `trae` (la lectura de una pagina).
 */
async function incidenciasDePersona(trae, campo, quien) {
  const out = [];
  let total = null, ignorado = false;
  for (let off = 0; off < 20000; off += 100) {
    const d = await trae(off);
    if (total == null && d.pagination && d.pagination.totalResults != null) total = +d.pagination.totalResults;
    const r = d.results || [];
    for (const i of r) {
      if (String(i[campo] || '') !== quien) { ignorado = true; continue; }
      if (!i.deleted) out.push(resumenIssue(i));
    }
    if (ignorado || r.length < 100) break;
  }
  return { lista: out, total, ignorado };
}

/*
 * v1.280 — EL TRASPASO DE UNA PERSONA, AL MOMENTO. En el panel salia "Claudia
 * Albornoz (0 creadas, 0 asignadas)" mientras en Forma tenia 94: sus incidencias
 * eran antiguas (#4154-#4576) y el panel solo tiene las 400 mas recientes; la
 * lectura completa aun no terminaba. Ahora, al elegir a alguien, se le piden
 * a Autodesk SOLO las suyas (un par de paginas), sin esperar a leer todo.
 */
app.get('/api/incidencias/:proj/de-persona', requireAuth, async (req, res) => {
  if (!(req.session && req.session.admin)) return res.status(403).json({ error: 'solo-admin' });
  const pid = idIssues(req.params.proj);
  const quien = String(req.query.id || '').trim();
  if (!quien) return res.status(400).json({ error: 'falta-id' });
  try {
    const trae = (campo) => (off) => paginaIssues(
      `${ISSUES(pid)}/issues?limit=100&offset=${off}&filter[${campo}]=${encodeURIComponent(quien)}`,
      req.session.token, req.session.sid);
    const creadas = await incidenciasDePersona(trae('createdBy'), 'createdBy', quien);
    const asignadas = await incidenciasDePersona(trae('assignedTo'), 'assignedTo', quien);
    res.json({ id: quien, creadas: creadas.lista, asignadas: asignadas.lista,
               totalCreadas: creadas.total, totalAsignadas: asignadas.total,
               filtroIgnorado: creadas.ignorado || asignadas.ignorado });
  } catch (e) { res.status(e.status === 403 ? 403 : 500).json({ error: e.message }); }
});

app.post('/api/incidencias/:proj/traspaso', requireAuth, async (req, res) => {
  if (!(req.session && req.session.admin)) return res.status(403).json({ error: 'solo-admin' });
  const pid = idIssues(req.params.proj);
  const b = req.body || {};
  const a = String(b.a || '').trim();
  const ids = Array.isArray(b.ids) ? b.ids.map(String).filter(Boolean).slice(0, 300) : [];
  /*
   * v1.280 — CONSERVAR EL ASIGNADO. Las que la persona CREO pero estan asignadas
   * a otro (p. ej. al rol de revisores ANIN-BIM) llegan en idsObservar: no se
   * les toca el asignado; el reemplazo entra como OBSERVADOR y queda el
   * comentario. Las de `ids` se reasignan como siempre.
   */
  const soloObservar = new Set((Array.isArray(b.idsObservar) ? b.idsObservar.map(String).filter(Boolean) : [])
    .filter(x => !ids.includes(x)));
  const todas = [...ids, ...soloObservar].slice(0, 300);
  if (!a || !todas.length) return res.status(400).json({ error: 'faltan-datos', mensaje: 'Indica el reemplazo y las incidencias.' });
  const comentario = String(b.comentario || '').slice(0, 1800);
  const cab = { Authorization: 'Bearer ' + req.session.token, 'Content-Type': 'application/json' };
  const resultados = [];
  for (const id of todas) {
    const r0 = { id, ok: false };
    try {
      const actual = await apsFetch(`${ISSUES(pid)}/issues/${encodeURIComponent(id)}`, req.session.token);
      r0.num = actual.displayId;
      const obs = [...new Set([...(Array.isArray(actual.watchers) ? actual.watchers : []), a])];
      if (soloObservar.has(id)) r0.soloObservador = true;
      const pr = soloObservar.has(id)
        ? await fetch(`${ISSUES(pid)}/issues/${encodeURIComponent(id)}`, {
            method: 'PATCH', headers: cab, body: JSON.stringify({ watchers: obs }) })
        : await fetch(`${ISSUES(pid)}/issues/${encodeURIComponent(id)}`, {
        method: 'PATCH', headers: cab,
        body: JSON.stringify({ assignedTo: a, assignedToType: 'user', watchers: obs }),
      });
      const pd = await pr.json().catch(() => ({}));
      if (!pr.ok) { r0.error = pd.detail || pd.title || ('HTTP ' + pr.status); resultados.push(r0); continue; }
      r0.ok = true;
      if (comentario) {
        const cr = await fetch(`${ISSUES(pid)}/issues/${encodeURIComponent(id)}/comments`, {
          method: 'POST', headers: cab, body: JSON.stringify({ body: comentario }) });
        r0.comentario = cr.ok;
      }
    } catch (e) { r0.error = e.message; }
    resultados.push(r0);
  }
  res.json({ ok: true, hechas: resultados.filter(x => x.ok).length, total: todas.length,
             reasignadas: resultados.filter(x => x.ok && !x.soloObservador).length,
             observador: resultados.filter(x => x.ok && x.soloObservador).length, resultados });
});

/*
 * v1.407 — EL REEMPLAZO COMO CREADOR. Autodesk no deja cambiar "Creado por" de una incidencia que ya existe
 * (createdBy es de solo lectura, ni en Forma ni por la API; ownerId "no aplica"). La unica forma es RECREARLA desde la
 * cuenta del reemplazo: Autodesk pone de creador a la cuenta con la que se entro. La nueva se crea en el navegador por
 * la MISMA ruta que "Nueva incidencia" y "Copiar incidencias desde otra nube" (POST /api/incidencias/:proj: la
 * chincheta y la vista no se tocan); aqui solo:
 *   /yo                  -> que cuenta de Autodesk es la de esta sesion (para no recrearlas a nombre de otro);
 *   /traspaso-recreada   -> comprueba que la nueva diga "Creado por" el reemplazo (si no, la original NO se toca), le
 *                           pone la ubicacion de la original y deja en la original un comentario que cita la nueva y la
 *                           cierra (si Forma no deja cerrarla a esa cuenta, queda el comentario y se dice por que).
 * Solo el administrador.
 */
app.get('/api/incidencias/:proj/yo', requireAuth, async (req, res) => {
  if (!(req.session && req.session.admin)) return res.status(403).json({ error: 'solo-admin' });
  const pid = idIssues(req.params.proj);
  try {
    const me = await apsFetch(`${ISSUES(pid)}/users/me`, req.session.token);
    const correo = String(req.session.email || '');
    res.json({ id: (me && me.id) || '', nombre: req.session.nombre || '', correo: correo.includes('@') ? correo : '' });
  } catch (e) { res.status(e.status === 403 ? 403 : 500).json({ error: e.message }); }
});

app.post('/api/incidencias/:proj/traspaso-recreada', requireAuth, async (req, res) => {
  if (!(req.session && req.session.admin)) return res.status(403).json({ error: 'solo-admin' });
  const pid = idIssues(req.params.proj), b = req.body || {};
  const nueva = String(b.nueva || '').trim(), original = String(b.original || '').trim(), reemplazo = String(b.reemplazo || '').trim();
  const comentario = String(b.comentario || '').slice(0, 1800), ubicacionId = String(b.ubicacionId || '').trim();
  if (!nueva || !original || !reemplazo || !comentario || nueva === original) return res.status(400).json({ error: 'faltan-datos' });
  const cab = { Authorization: 'Bearer ' + req.session.token, 'Content-Type': 'application/json' };
  const url = (id) => `${ISSUES(pid)}/issues/${encodeURIComponent(id)}`;
  const motivoDe = async (r) => { const d = await r.json().catch(() => ({})); return d.detail || d.title || ('HTTP ' + r.status); };
  const out = { ok: false, nueva, original };
  try {
    // 1. La nueva: "Creado por" tiene que ser el reemplazo. Si no lo es, la original queda como esta.
    const n = await apsFetch(url(nueva), req.session.token);
    out.num = n.displayId; out.creador = n.createdBy || '';
    if (out.creador !== reemplazo) { out.creadorDistinto = true; return res.json(out); }
    const sinTocar = (motivo) => { out.ok = true; out.sinTocar = true; out.motivoSinTocar = motivo; return res.json(out); };
    // 2. La NOTA que identifica la original (la que evita recrearla dos veces): si "Nueva incidencia" tuvo que quitar la
    //    descripcion, se le pone ahora; si tampoco se puede, la original no se toca.
    const nota = String(b.nota || '').slice(0, 1000);
    if (nota && !String(n.description || '').includes(nota)) {
      const pn = await fetch(url(nueva), { method: 'PATCH', headers: cab, body: JSON.stringify({ description: (nota + (n.description ? '\n---\n' + n.description : '')).slice(0, TOPE_DESC) }) });
      out.notaPuesta = pn.ok;
      if (!pn.ok) return sinTocar('la nueva quedo sin la nota que la identifica (' + await motivoDe(pn) + ')');
    }
    // 3. La ubicacion (LBS) de la original, que "Nueva incidencia" no manda. Si no se puede, la original no se toca.
    if (ubicacionId) {
      const pu = await fetch(url(nueva), { method: 'PATCH', headers: cab, body: JSON.stringify({ locationId: ubicacionId }) });
      out.ubicacion = pu.ok; if (!pu.ok) { out.motivoUbicacion = await motivoDe(pu); return sinTocar('no se le pudo poner su ubicacion (' + out.motivoUbicacion + ')'); }
    }
    // (si la nueva salio incompleta -Forma no acepto todo-, el navegador pide no tocar la original)
    if (b.cerrar === false) return sinTocar('');
    // 4. La original: el comentario que cita la nueva y, solo si quedo, cerrada (cerrada sin el comentario nadie sabria donde sigue).
    const o = await apsFetch(url(original), req.session.token);
    out.numOriginal = o.displayId; out.estadoAntes = o.status || '';
    const cr = await fetch(url(original) + '/comments', { method: 'POST', headers: cab, body: JSON.stringify({ body: comentario }) });
    out.comentario = cr.ok; if (!cr.ok) out.motivoComentario = await motivoDe(cr);
    if (o.status === 'closed') { out.cerrada = true; out.yaCerrada = true; }
    else if (!cr.ok) out.motivoCierre = 'no se cerro porque no se pudo dejar el comentario que cita la nueva';
    else {
      const per = Array.isArray(o.permittedStatuses) ? o.permittedStatuses : null;
      if (per && per.indexOf('closed') < 0) { out.motivoCierre = 'Forma no deja cerrarla a esta cuenta'; out.permitidos = per; }
      else {
        const pc = await fetch(url(original), { method: 'PATCH', headers: cab, body: JSON.stringify({ status: 'closed' }) });
        out.cerrada = pc.ok; if (!pc.ok) out.motivoCierre = await motivoDe(pc);
      }
    }
    out.ok = true;
    res.json(out);
  } catch (e) { out.error = e.message; res.status(500).json(out); }
});

/** Cambiar estado o publicar una incidencia ya creada. */
app.patch('/api/incidencias/:proj/uno/:id', requireAuth, async (req, res) => {
  const pid = idIssues(req.params.proj);
  const b = req.body || {};
  const cuerpo = {};
  if (b.estado) cuerpo.status = b.estado;
  if (b.publicar !== undefined) cuerpo.published = !!b.publicar;
  // v1.278: el ASIGNADO se cambia desde la ficha (persona, empresa o rol).
  const candidatos = [];
  if (b.asignada) {
    cuerpo.assignedToType = ['user', 'company', 'role'].includes(b.asignadaTipo) ? b.asignadaTipo : 'user';
    // Un rol tiene varios ids y la API de Issues solo acepta uno (el numerico): se prueban en orden.
    for (const v of [].concat(Array.isArray(b.asignadaIds) ? b.asignadaIds : [], [b.asignada]))
      if (v && !candidatos.includes(String(v))) candidatos.push(String(v));
  }
  if (!Object.keys(cuerpo).length && !candidatos.length) return res.status(400).json({ error: 'nada-que-cambiar' });
  try {
    let r = null, d = {};
    for (const cand of (candidatos.length ? candidatos : [null])) {
      if (cand) cuerpo.assignedTo = cand;
      r = await fetch(`${ISSUES(pid)}/issues/${encodeURIComponent(req.params.id)}`, {
        method: 'PATCH',
        headers: { Authorization: 'Bearer ' + req.session.token,
                   'Content-Type': 'application/json' },
        body: JSON.stringify(cuerpo),
      });
      d = await r.json().catch(() => ({}));
      if (r.ok || !cand || r.status !== 400) break;      // otro id del rol solo si Autodesk dijo 400
    }
    if (!r.ok) return res.status(r.status).json({ error: d.detail || d.title || 'rechazada' });
    res.json(normaliza(d));
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ---------- Navegacion de Forma / Docs ----------

app.get('/api/hubs', requireAuth, async (req, res) => {
  try {
    const rows = await apsFetchAll(API_BASE + '/project/v1/hubs', req.session.token);
    res.json(unicos(rows.map(h => ({ id: h.id, name: h.attributes.name })))
                 .sort((a, b) => a.name.localeCompare(b.name, 'es')));
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/hubs/:hub/projects', requireAuth, async (req, res) => {
  try {
    const rows = await apsFetchAll(
      `${API_BASE}/project/v1/hubs/${req.params.hub}/projects`, req.session.token);
    res.json(unicos(rows.map(p => ({ id: p.id, name: p.attributes.name })))
                 .sort((a, b) => a.name.localeCompare(b.name, 'es')));
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// Contenido de una carpeta. Sin folderId devuelve las carpetas raiz del proyecto.
/* ============================ DOCUMENTACION EN FORMA ======================= */
/*
 * Los ESTADOS de revision salen del API de Reviews de ACC. El contrato exacto
 * de sus campos varia, asi que se leen A LA DEFENSIVA y cada llamada queda en
 * el diagnostico (seccion DOCUMENTACION): si Autodesk usa otros nombres, esa
 * seccion dicta el arreglo — misma escuela que la miniatura.
 */
/**
 * La CLAVE DE LINAJE de un urn: el GUID del archivo, sin version.
 * 'urn:adsk.wipprod:fs.file:vf.ABC?version=5' -> 'ABC'
 * 'urn:adsk.wipprod:dm.lineage:ABC'           -> 'ABC'
 * Con ella, una revision que aprobo la V3 sigue casando aunque el tip vaya
 * por la V5, y da igual con que nombre de campo viaje el urn. Pura.
 */
function claveDeUrn(urn) {
  let t = String(urn || '').split('?')[0];
  t = t.slice(t.lastIndexOf(':') + 1);
  if (t.indexOf('vf.') === 0) t = t.slice(3);
  return t;
}

function resumeRevisiones(revisiones, versionesPorRevision) {
  const mapa = {};
  const texto = (v) => v == null ? '' : String(v);
  for (const rev of revisiones || []) {
    const lista = (versionesPorRevision && versionesPorRevision[rev.id]) || [];
    // v1.148: el mismo vocabulario que estadoFlujo — un flujo terminado
    // puede llegar como CLOSED, COMPLETED o FINISHED, y uno anulado como
    // VOID o ARCHIVED. Con "CLOSED" a secas, todos esos pasaban por abiertos.
    const st = texto(rev.status).toUpperCase();
    const cerrada = st === 'CLOSED' || st === 'COMPLETED' || st === 'FINISHED' ||
                    st.indexOf('VOID') >= 0 || st.indexOf('ARCHIV') >= 0;
    for (const v of lista) {
      // v1.105: el urn puede venir con muchos nombres; se prueban todos y se
      // reduce a la CLAVE DE LINAJE (asi V3 aprobada casa con tip en V5).
      const cand = [v.itemUrn, v.versionUrn, v.urn, v.fileUrn, v.lineageUrn,
                    v.fileVersionUrn, v.entityUrn, v.subjectUrn, v.snapshotUrn,
                    v.version && v.version.urn, v.item && v.item.urn,
                    v.versionUrn && v.versionUrn.urn,
                    v.document && v.document.urn, v.file && v.file.urn];
      let clave = '';
      for (const c of cand) if (c) { clave = claveDeUrn(c); if (clave) break; }
      if (!clave) continue;
      /*
       * v1.108 — CONTRATO CONFIRMADO CON EL CRUDO DE LA CALETA:
       *   { urn, name, itemUrn,
       *     approveStatus: { id, label: "Rechazado (C)", value: "REJECTED" },
       *     reviewContent: { customAttributes: [{ name: "Codigo de estado",
       *                                           value: "A3" }] } }
       * Autodesk lo llama approveStatus (NO approvalStatus): ese era el
       * primero de los dos fallos que dejaban el tablero en blanco.
       */
      const cr = v.approveStatus || v.approvalStatus || v.reviewStatus ||
                 v.status || {};
      const etiqueta = texto(cr.label || cr.value || (typeof cr === 'string' ? cr : ''));
      const estado = etiqueta || (cerrada ? 'CERRADO' : 'EN REVISION');
      // El "Codigo de estado" del proyecto (A1, A3...) viaja como atributo
      // personalizado del contenido revisado: es informacion de oro y se
      // guarda para la tabla y el CSV.
      let codigo = '';
      const cas = (v.reviewContent && v.reviewContent.customAttributes) || [];
      for (const a of cas) {
        if (!a || a.value == null || a.value === '') continue;
        if (/estado|status|codigo|code/i.test(String(a.name || ''))) {
          codigo = String(a.value); break;
        }
      }
      const fecha = v.reviewedAt || v.updatedAt || rev.finishedAt || rev.updatedAt || '';
      /*
       * v1.148 — LO QUE SE PERDIA: "EN REVISION".
       *
       * Un archivo que esta AHORA MISMO dentro de un flujo sin cerrar es, en
       * la columna de Autodesk, "En revision" — pase lo que pase con los
       * veredictos anteriores. Con la regla vieja (gana la fecha mas alta) un
       * rechazo cerrado con marca posterior tapaba el flujo abierto y el
       * archivo salia con el veredicto viejo o sin nada. Ahora el flujo
       * ABIERTO gana siempre al cerrado, y solo entre iguales decide la fecha.
       *
       * Se guarda ademas la VERSION que entro al flujo (el numero del urn):
       * si el tip ya avanzo mas alla de lo que se mando a revisar, ese "en
       * revision" no le corresponde y no se le pone.
       */
      let ver = 0;
      for (const c of cand) {
        const mv = /[?&]version=(\d+)/.exec(String(c || ''));
        if (mv) { ver = Number(mv[1]); break; }
      }
      const nuevo = { estado: estado, fecha: fecha, codigo: codigo,
                      abierta: !cerrada, ver: ver,
                      revision: rev.name || rev.sequenceId || rev.id,
                      revNombre: rev.name || '',
                      revSeq: rev.sequenceId || '',
                      revId: rev.id || '' };
      const previo = mapa[clave];
      if (!previo || (nuevo.abierta && !previo.abierta) ||
          (nuevo.abierta === previo.abierta && texto(fecha) > texto(previo.fecha)))
        mapa[clave] = nuevo;
    }
  }
  return mapa;
}

/**
 * v1.122: caza el numero de RONDA dentro de un objeto: cualquier campo cuyo
 * nombre huela a "round" y cuyo valor sea un numero (o una cadena numerica
 * corta — los ids largos tipo uuid NO cuelan). Misma escuela que la
 * miniatura y el urn: el nombre exacto varia por tenant. Pura.
 */
function cazaRonda(o) {
  for (const k of Object.keys(o || {})) {
    const v = o[k];
    if (!/round/i.test(k) || v == null || v === '') continue;
    if (typeof v === 'number') return v;
    if (typeof v === 'string' && /^\d{1,4}$/.test(v)) return v;
  }
  return null;
}

/**
 * v1.124: el numero de RONDA, cazado en el HISTORIAL DE PASOS del flujo
 * (GET reviews/:id/progress — el panel PROGRESO de ACC, que se organiza por
 * rondas). El modelo v1.123 de "cadena de re-emisiones" resulto NO ser el de
 * ACC: las rondas son iteraciones DENTRO de una misma revision — cada
 * "Devuelto a Iniciador" del control documentario abre la siguiente — y La
 * Caleta lo probo (el visor decia 1 donde ACC decia 2 y 3). Esta funcion
 * camina el JSON del progreso hasta 4 niveles, junta todo campo que huela a
 * "round" con valor numerico (los ids largos NO cuelan) y los arrays
 * llamados rounds, y se queda con el MAYOR: la ronda vigente. Si el esquema
 * trae otra cosa, devuelve null y la celda queda en blanco — la sonda
 * guarda el crudo para cazarlo. Pura.
 */
function rondaDeProgreso(prog) {
  let max = null;
  const toma = (n) => { if (n != null) max = Math.max(max == null ? 0 : max, n); };
  const mira = (o, prof) => {
    if (!o || typeof o !== 'object' || prof > 4) return;
    if (Array.isArray(o)) { for (const x of o) mira(x, prof + 1); return; }
    for (const k of Object.keys(o)) {
      const v = o[k];
      if (/^rounds$/i.test(k) && Array.isArray(v) && v.length) toma(v.length);
      if (/round/i.test(k) && v != null && v !== '' && typeof v !== 'object') {
        if (typeof v === 'number') toma(v);
        else if (/^\d{1,4}$/.test(String(v))) toma(+v);
      }
      if (v && typeof v === 'object') mira(v, prof + 1);
    }
  };
  mira(prog, 0);
  return max;
}

/**
 * v1.125: la ronda desde los REGISTROS DE APROBACION de una version
 * (GET versions/:urn/approval-statuses — "los registros COMPLETOS y las
 * referencias a revisiones"). /progress quedo probado como SOLO la ronda
 * vigente y sin numero (los tiempos del review 183 de La Caleta calzan
 * minuto a minuto con el panel: su primera entrada es el REENVIO de la
 * Ronda 2, no el envio original). Los registros, en cambio, son historia.
 * Se toman los registros que referencien ESTA revision (su id aparece en el
 * registro) y se caza la ronda MAYOR entre ellos con el caminante profundo;
 * si ninguno la nombra pero hay UNO solo, se usa ese; con varios ajenos,
 * blanco honesto — jamas la ronda de OTRA revision. Pura.
 */
/**
 * v1.126: EL VEREDICTO, probado endpoint por endpoint con el crudo entero de
 * La Caleta: el numero de ronda NO viaja en ningun endpoint publico — ni en
 * la lista, ni en el detalle, ni en versions, ni en approval-statuses
 * (status + referencia, nada mas), ni en /workflow (la definicion), ni en
 * /progress (solo la ronda vigente: su unico Iniciador es el REENVIO,
 * minuto a minuto contra el panel). Lo que SI se afirma sin inventar:
 * crear una revision ES el envio de la Ronda 1 (createdAt calza al minuto
 * con el panel de actividad), asi que si el envio VIGENTE del Iniciador es
 * posterior a la creacion (con tolerancia), hubo al menos una devolucion:
 * Ronda "2+". Y una revision ABIERTA parada EN el paso Iniciador es una
 * devuelta esperando reenvio (la regla "restarted" de Autodesk): tambien
 * "2+". Sin progreso o sin paso Iniciador a la vista: blanco, no un 1 de
 * mentira. Pura.
 */
function rondaPorDevolucion(rev, progreso, iniciadorId) {
  const TOL = 10 * 60 * 1000;   // crear y enviar son el mismo acto (segundos)
  const creado = Date.parse((rev && rev.createdAt) || '') || 0;
  if (String((rev && rev.status) || '').toUpperCase() === 'OPEN' &&
      iniciadorId && rev.currentStepId === iniciadorId &&
      (Date.parse(rev.updatedAt || '') || 0) - creado > TOL) return '2+';
  const items = (progreso && (progreso.results || progreso.data)) || [];
  let vioIniciador = false;
  for (const p of items) {
    // v1.128: Huanuco enseno que editar un workflow le cambia los stepId a
    // los carriles NUEVOS, y los flujos viejos guardan los antiguos en su
    // progreso: el Iniciador se reconoce por id O por NOMBRE de paso.
    const esIni = !!p && ((iniciadorId && p.stepId === iniciadorId) ||
                          /iniciador|initiator/i.test(String(p.stepName || '')));
    if (!esIni) continue;
    vioIniciador = true;
    const fin = Date.parse(p.endTime || '') || 0;
    if (creado && fin && fin - creado > TOL) return '2+';
  }
  return vioIniciador && creado ? 1 : '';
}

function rondaDeRegistros(json, reviewId) {
  const items = (json && (json.results || json.data)) ||
                (Array.isArray(json) ? json : []);
  if (!items.length) return null;
  const mios = items.filter(x => JSON.stringify(x).indexOf(String(reviewId)) >= 0);
  const base = mios.length ? mios : (items.length === 1 ? items : []);
  let max = null;
  for (const x of base) {
    const r = rondaDeProgreso(x);
    if (r != null) max = Math.max(max == null ? 0 : max, r);
  }
  return max;
}

/**
 * Una FILA del cuadro de flujos de revision (v1.121). Aprobado/Rechazado se
 * cuentan sobre las MISMAS versiones que ya se leen para cruzar estados: la
 * etiqueta del proyecto manda ("Rechazado (C)", "Aceptado (A)"...), y un
 * "No aprobado" cuenta como rechazo, no como aprobacion. La RONDA se caza
 * al nivel del flujo y un nivel mas adentro (v1.122); si el API no la trae
 * en la lista — y hoy NO la trae — entra la leida del HISTORIAL DE PASOS
 * (v1.124, rondaCalc = rondaDeProgreso). El dia que Autodesk la publique en
 * la lista, el API manda solo. Pura.
 */
function filaDeRevision(rev, versiones, rondaCalc) {
  const vs = versiones || [];
  let ap = 0, re = 0;
  for (const v of vs) {
    const cr = v.approveStatus || v.approvalStatus || v.reviewStatus || v.status || {};
    const t = String(cr.label || cr.value || (typeof cr === 'string' ? cr : '') || '').toUpperCase();
    if (!t) continue;
    if (/RECHAZ|REJECT|NO APROB|NOT APPROV|DEVUEL/.test(t)) re++;
    else if (/ACEPT|APROB|APPROV/.test(t)) ap++;
  }
  const cerrado = String(rev.status || '').toUpperCase() === 'CLOSED';
  let ronda = cazaRonda(rev);
  if (ronda == null)
    for (const k of Object.keys(rev)) {
      const v = rev[k];
      if (v && typeof v === 'object' && !Array.isArray(v)) {
        ronda = cazaRonda(v);
        if (ronda != null) break;
      }
    }
  if (ronda == null && rondaCalc != null) ronda = rondaCalc;
  return {
    s: rev.sequenceId != null ? rev.sequenceId : '',
    n: rev.name || '',
    ronda: ronda != null ? ronda : '',
    e: estadoFlujo(rev.status),
    creado: String(rev.createdAt || '').slice(0, 10),
    fin: String(rev.finishedAt || (cerrado ? rev.updatedAt : '') || '').slice(0, 10),
    quien: (rev.approvedBy && (rev.approvedBy.name || rev.approvedBy.autodeskId)) || '',
    // v1.127: el INICIADOR — quien envia por el contratista — para metricas.
    ini: (rev.createdBy && (rev.createdBy.name || rev.createdBy.autodeskId)) || '',
    arch: vs.length, ap: ap, re: re,
  };
}

async function revisionesDeProyecto(token, pid, fresco, job) {
  const cache = revisionesCache.get(pid);
  if (!fresco && cache && Date.now() - cache.t < 10 * 60 * 1000)
    return { mapa: cache.mapa, lista: cache.lista || [] };
  const pasos = [];
  // v1.148: cuantas llamadas NO contesto Autodesk. Antes se tragaban en
  // silencio y un censo a medias parecia un proyecto sin estados.
  let sinLeer = 0;
  const anota = (url, status, txt) => {
    if (pasos.length >= 60) return;
    pasos.push({ url: String(url).replace(API_BASE, '').split('?')[0].slice(0, 120),
                 status, respuesta: String(txt || '').slice(0, 500) });
  };
  const pide = async (url) => {
    try {
      // v1.110: por apsFetch, para que el freno del 429 valga tambien aqui.
      const j = await apsFetch(url, token, { fondo: true });
      anota(url, 200, '');
      return j;
    } catch (e) { sinLeer++; anota(url, 0, e && e.message ? e.message : e); return null; }
  };
  const base = `${API_BASE}/construction/reviews/v1/projects/${pid}`;
  /*
   * v1.108 — SEGUNDO FALLO CORREGIDO: se pedian las versiones con limit=200 y
   * ese endpoint tope en 50, asi que respondia error y la lista quedaba
   * VACIA: 182 flujos leidos y cero cruces. La respuesta trae
   * pagination.nextUrl (absoluta): se sigue ESA, que es el contrato.
   */
  const paginado = async (url, tope) => {
    const out = [];
    let u = url;
    for (let pag = 0; pag < tope && u; pag++) {
      const j = await pide(u);
      const lote = (j && (j.results || j.data)) || [];
      for (const x of lote) out.push(x);
      if (!lote.length) break;
      u = (j && j.pagination && j.pagination.nextUrl) || '';
    }
    return out;
  };
  const revisiones = await paginado(`${base}/reviews?limit=50`, 60);
  revisiones.sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
  const muestraReview = revisiones.length ? JSON.stringify(revisiones[0]).slice(0, 900) : '';
  let muestraVersion = '';
  // Con 182 flujos, en serie eran minutos: seis en paralelo lo dejan en
  // segundos. (El endpoint /documents no existe: da 404, se retiro.)
  const porRev = {};
  // v1.124: la RONDA vive en el historial de pasos, no en la lista.
  const rondas = new Map();
  // v1.126: el paso INICIADOR de cada plantilla, pedido UNA vez por workflowId.
  const iniPorWf = new Map();
  // v1.127: de la MISMA llamada salen el nombre de la plantilla y su PLAZO
  // contractual (suma de duraciones de los pasos): el ciclo real se medira
  // contra el plazo que el propio flujo declara. Cero llamadas extra.
  const wfDatos = new Map();
  const pasoIniciador = async (rev) => {
    const wid = (rev && rev.workflowId) || '';
    if (!iniPorWf.has(wid)) {
      const wf = await pide(`${base}/reviews/${rev.id}/workflow`);
      const ini = ((wf && wf.steps) || []).find(s => s && s.type === 'INITIATOR');
      iniPorWf.set(wid, ini ? ini.id : '');
      let plazo = 0;
      for (const s of (wf && wf.steps) || []) plazo += Number(s.duration) || 0;
      wfDatos.set(wid, { w: (wf && wf.name) || '', plazo });
    }
    return iniPorWf.get(wid);
  };
  let sig = 0;
  const trabajador = async () => {
    while (sig < revisiones.length) {
      const rev = revisiones[sig++];
      const lista = await paginado(`${base}/reviews/${rev.id}/versions?limit=50`, 40);
      if (!muestraVersion && lista.length)
        muestraVersion = JSON.stringify(lista[0]).slice(0, 900);
      porRev[rev.id] = lista;
      const prog = await pide(`${base}/reviews/${rev.id}/progress`);
      const rp = rondaDeProgreso(prog);
      if (rp != null) rondas.set(rev.id, rp);
      // v1.125: /progress trae SOLO la ronda vigente y sin numero; los
      // registros de aprobacion de una version SI son historicos. Se prueba
      // la ruta de path y, si este tenant no la tiene, la de query.
      if (lista.length && lista[0].urn) {
        const u = encodeURIComponent(lista[0].urn);
        const reg = await pide(`${base}/versions/${u}/approval-statuses`) ||
                    await pide(`${base}/approval-statuses?fileVersionUrn=${u}`);
        const ra = rondaDeRegistros(reg, rev.id);
        if (ra != null) rondas.set(rev.id, ra);   // la historica gana a la vigente
      }
      // v1.126: si ningun endpoint dio numero (veredicto: no lo publican),
      // entra la deteccion de devolucion: 1 o "2+", jamas un numero inventado.
      if (!rondas.has(rev.id)) {
        const rd = rondaPorDevolucion(rev, prog, await pasoIniciador(rev));
        if (rd !== '') rondas.set(rev.id, rd);
      }
      // v1.128: cuantas rondas quedaron en 1, en 2+ y en blanco — visible en
      // el tablero, para diagnosticar SIN sondas la proxima vez.
      if (job) {
        job.rondasN = job.rondasN || { n1: 0, mas: 0, sd: 0 };
        const rf = rondas.get(rev.id);
        if (rf === '2+' || Number(rf) >= 2) job.rondasN.mas++;
        else if (Number(rf) === 1) job.rondasN.n1++;
        else job.rondasN.sd++;
      }
      if (job) job.revLeidos = sig;
    }
  };
  await Promise.all([0, 1, 2, 3, 4, 5].map(trabajador));
  const mapa = resumeRevisiones(revisiones, porRev);
  // v1.121: el cuadro de flujos con nombre y apellido — una fila por revision.
  // v1.124: con su RONDA leida del historial de pasos (/progress).
  const lista = revisiones.map(r => {
    const f = filaDeRevision(r, porRev[r.id], rondas.get(r.id));
    const dw = wfDatos.get((r && r.workflowId) || '');
    if (dw) { f.w = dw.w; f.plazo = dw.plazo; }
    return f;
  });
  revisionesCache.set(pid, { t: Date.now(), mapa, lista });
  const prev = docRevIntentos.get(pid) || [];
  docRevIntentos.set(pid, [{ t: Date.now(), revisiones: revisiones.length,
                             conEstado: Object.keys(mapa).length, pasos, sinLeer,
                             muestraReview, muestraVersion },
                           ...prev].slice(0, 2));
  return { mapa, lista };
}

/* ============ EL ESTADO QUE ENSENA LA PROPIA ACC (v1.148) ================= *
 *
 * El caso de campo: en Autodesk la columna "Estado de revision" decia
 * "En revision" y "Aprobado", y en el visor esos archivos salian sin estado.
 * Solo sobrevivian los rechazos. La causa es que TODO el estado se estaba
 * RECONSTRUYENDO desde los flujos de revision, y esa reconstruccion se cae
 * por tres sitios distintos: un flujo que el API no contesta, una version
 * abierta sin veredicto todavia, o un archivo cuyo flujo ya no se lista.
 *
 * La cura no es otro parche sobre los flujos: es preguntarle al ARCHIVO.
 * "POST versions:batch-get" de Docs es el endpoint que alimenta esa misma
 * columna en la web de Autodesk, y de paso trae los ATRIBUTOS PERSONALIZADOS
 * del proyecto — el "Estado" (S3) y la "Disciplina" (AR) que se ven en la
 * captura. De 50 en 50, un POST por lote: para 5.000 archivos son 100
 * llamadas, contra las miles que costaria archivo a archivo.
 *
 * Los flujos NO se retiran: siguen aportando el nombre del flujo, la ronda,
 * el codigo de estado y — lo unico que el archivo no sabe decir — si esta
 * DENTRO de un flujo abierto ahora mismo.
 * ========================================================================= */

/**
 * Un resultado de versions:batch-get -> { estado, codigo, rev, atrs }.
 *
 * El estado de aprobacion puede viajar como cadena o como objeto, y algunos
 * tenants lo publican como atributo personalizado ("Estado de revision",
 * "Revision Status"): se prueban los dos, en ese orden. El "Estado" del
 * proyecto (S3, A3, P01) es OTRA cosa y va aparte, en codigo. Pura.
 */
function estadoDeVersion(r) {
  const out = { estado: '', codigo: '', rev: '', atrs: {} };
  if (!r || typeof r !== 'object') return out;
  const MUDOS = ['', 'none', 'not_in_review', 'notinreview', 'not_reviewed',
                 'no_review', 'null', 'undefined', '--', 'n/a'];
  const eti = (v) => {
    if (typeof v === 'string') return v.trim();
    if (typeof v === 'number') return String(v);
    if (v && typeof v === 'object')
      for (const c of [v.label, v.value, v.displayValue, v.name, v.status])
        if (typeof c === 'string' && c.trim()) return c.trim();
    return '';
  };
  const vale = (t) => !!t && MUDOS.indexOf(t.toLowerCase()) < 0;
  const ap = eti(r.approvalStatus != null ? r.approvalStatus : r.approveStatus);
  if (vale(ap)) out.estado = ap;
  const rv = eti(r.revisionNumber != null ? r.revisionNumber : r.revision);
  if (vale(rv)) out.rev = rv;
  for (const a of (r.customAttributes || [])) {
    const n = String((a && a.name) || '').trim();
    const v = eti(a && a.value);
    if (!n || !vale(v)) continue;
    out.atrs[n] = v;
    if (!out.estado && /(estado de revisi|revision status|review status|approval)/i.test(n))
      out.estado = v;
    if (!out.codigo && /^(estado|status|c[oó]digo de estado|codigo de estado)$/i.test(n))
      out.codigo = v;
  }
  return out;
}

/**
 * QUIEN MANDA CUANDO HAY DOS FUENTES (v1.148).
 *
 * El orden es el de la propia ACC, de menos a mas:
 *   1. lo que ya traia el item (cosechaEstado, la red vieja);
 *   2. la etiqueta reconstruida desde los flujos de revision;
 *   3. el estado de aprobacion del PROPIO archivo — este es el bueno;
 *   4. y por encima de todo: si el archivo esta dentro de un flujo ABIERTO,
 *      "EN REVISION", que es justo lo que ensena Autodesk mientras dura.
 * El punto 4 solo se aplica si el flujo abierto se abrio sobre la version
 * que hoy es tip (o si el flujo no dice version). Pura.
 */
function decideEstado(base, rev, doc, verTip) {
  let estado = (base && base.estado) || '';
  let fuente = (base && base.fuente) || '';
  if (rev && rev.estado) { estado = rev.estado; fuente = 'reviews.approveStatus'; }
  if (doc && doc.estado) { estado = doc.estado; fuente = 'docs.approvalStatus'; }
  if (rev && rev.abierta && (!rev.ver || !verTip || rev.ver === verTip)) {
    estado = 'EN REVISION'; fuente = 'reviews.enCurso';
  }
  return { estado: estado, fuente: fuente };
}

/** El numero de version de un urn con "?version=N". 0 si no lo trae. Pura. */
function versionDeUrn(urn) {
  const m = /[?&]version=(\d+)/.exec(String(urn || ''));
  return m ? Number(m[1]) : 0;
}

/**
 * Los estados y atributos que Docs guarda EN EL ARCHIVO, de 50 en 50.
 * Devuelve { mapa: clave de linaje -> estadoDeVersion, leidos, lotes, fallos }.
 * Si un lote no contesta se anota y se sigue: nunca se pierde el censo entero
 * por un lote, y el fallo queda A LA VISTA en vez de disfrazarse de "sin estado".
 */
async function estadosDeDocs(token, pid, urns, job) {
  const mapa = {};
  let leidos = 0, lotes = 0, fallos = 0, nota = '';
  const unicos = [...new Set((urns || []).filter(Boolean))];
  const TOPE = 600;                       // 30.000 archivos; mas seria abuso
  for (let i = 0; i < unicos.length && lotes < TOPE; i += 50) {
    const lote = unicos.slice(i, i + 50);
    lotes++;
    let j = null;
    try {
      j = await apsEnvia(
        `${API_BASE}/bim360/docs/v1/projects/${pid}/versions:batch-get`,
        token, { urns: lote }, { fondo: true });
    } catch (e) {
      fallos++;
      if (!nota) nota = String((e && e.message) || e).slice(0, 200);
    }
    const res = (j && (j.results || j.data)) || [];
    for (let k = 0; k < res.length; k++) {
      const r = res[k] || {};
      // El identificador puede venir con varios nombres; si no viene ninguno,
      // el orden del lote es el contrato (asi lo devuelve Autodesk).
      const clave = claveDeUrn(r.versionUrn || r.urn || r.itemUrn || r.id ||
                               lote[k] || '');
      if (!clave) continue;
      const e = estadoDeVersion(r);
      if (!e.estado && !e.codigo && !e.rev && !Object.keys(e.atrs).length) continue;
      mapa[clave] = e;
      leidos++;
    }
    if (job) job.docEst = { lotes, leidos, fallos, nota };
  }
  return { mapa, leidos, lotes, fallos, nota };
}

/**
 * Cruza el censo con el estado del propio archivo y deja cada fila con el
 * estado que Autodesk ensena. Se llama DESPUES del cruce de flujos, que ya
 * dejo en la fila revAb (flujo abierto) y revV (version que entro al flujo).
 */
async function cruzaDocs(token, pid, filas, job) {
  try {
    if (job) job.fase = 'estados';
    const d = await estadosDeDocs(token, pid, (filas || []).map(f => f.tipUrn), job);
    for (const f of (filas || [])) {
      const doc = (f.tipUrn && d.mapa[claveDeUrn(f.tipUrn)]) || null;
      const conFlujo = f.estadoFuente === 'reviews.approveStatus';
      const rev = conFlujo || f.revAb
        ? { estado: conFlujo ? f.estado : '', abierta: !!f.revAb, ver: f.revV || 0 }
        : null;
      const base = conFlujo ? null : { estado: f.estado, fuente: f.estadoFuente };
      const r = decideEstado(base, rev, doc, versionDeUrn(f.tipUrn));
      if (r.estado) { f.estado = r.estado; f.estadoFuente = r.fuente; }
      if (doc) {
        if (doc.codigo && !f.codigo) f.codigo = doc.codigo;
        if (doc.rev) f.revNum = doc.rev;
        if (doc.atrs && doc.atrs['Disciplina']) f.disc = doc.atrs['Disciplina'];
      }
      delete f.revAb; delete f.revV;
    }
    if (job) {
      job.docEst = { lotes: d.lotes, leidos: d.leidos, fallos: d.fallos, nota: d.nota };
      job.fase = '';
    }
    return d;
  } catch (e) {
    if (job) { job.docEst = { error: String((e && e.message) || e).slice(0, 200) }; job.fase = ''; }
    return null;
  }
}

/** Como apsFetchAll, pero conservando tambien los "included" (versiones tip). */
async function apsPaginaTodo(url, token) {
  const data = [], included = [];
  const vistos = new Set(), vistosInc = new Set(), paginas = new Set();
  let next = url + (url.indexOf('?') >= 0 ? '&' : '?') + 'page[limit]=200';
  let guard = 0, numero = 0;
  const TOPE_PAGINAS = 500;                        // v1.313: 100.000 elementos por carpeta (antes 60 paginas = 12.000)
  let manual = false;   // v1.344
  while (next && guard++ < TOPE_PAGINAS) {
    if (paginas.has(next)) {
      /*
       * v1.344 — Huanuco: en dos carpetas, tras 1.000 elementos, Autodesk devolvia como "siguiente"
       * una pagina ya entregada y el censo se cortaba (parcial). Ahora se sigue pidiendo por NUMERO
       * de pagina; se para en cuanto una pagina no trae nada nuevo (sin bucles).
       */
      if (manual) break;
      manual = true;
      numero = Math.floor(data.length / 200);
      next = url + (url.indexOf('?') >= 0 ? '&' : '?') + 'page[limit]=200&page[number]=' + numero;
      if (paginas.has(next)) break;
    }
    paginas.add(next);
    const antes = data.length;
    let r = null, intento = 0;
    for (;;) {
      try { r = await apsFetch(next, token, { fondo: true }); break; }
      catch (e) {
        const st = e && e.status;
        if ((st === 429 || st >= 500) && intento < 3) {
          await new Promise(x => setTimeout(x, [800, 2500, 6000][intento]));
          intento++;
          continue;
        }
        throw e;
      }
    }
    if (Array.isArray(r.data))
      for (const d of r.data) {
        const id = d && d.id;
        if (id) { if (vistos.has(id)) continue; vistos.add(id); }
        data.push(d);
      }
    if (Array.isArray(r.included))
      for (const d of r.included) {
        const id = d && d.id;
        if (id) { if (vistosInc.has(id)) continue; vistosInc.add(id); }
        included.push(d);
      }
    let sig = (r.links && r.links.next && r.links.next.href) || null;
    if (manual) {   // v1.344: por numero de pagina, mientras traiga elementos nuevos
      sig = (data.length > antes && Array.isArray(r.data) && r.data.length >= 200) ? url + (url.indexOf('?') >= 0 ? '&' : '?') + 'page[limit]=200&page[number]=' + (++numero) : null;
    } else if (!sig && Array.isArray(r.data) && r.data.length >= 200) {
      numero++;
      sig = url + (url.indexOf('?') >= 0 ? '&' : '?') +
            'page[limit]=200&page[number]=' + numero;
    }
    next = sig;
  }
  return { data: data, included: included, truncado: next ? data.length : 0 };   // v1.313: si aun quedaban paginas, se dice
}

/**
 * Busca EN EL PROPIO ARCHIVO algo que huela a estado de revision. Pura.
 *
 * v1.107: Reviews respondia 182 flujos y cero cruces, asi que dejamos de
 * depender de el: se barre el objeto de atributos de la version (y su
 * extension.data) en busca de cualquier campo cuyo nombre hable de review o
 * approval y cuyo valor sea una etiqueta ("Aceptado (A)"). Devuelve tambien
 * la RUTA del campo encontrado: asi el tablero puede decir de donde salio y
 * el contrato queda documentado por los datos, no por suposicion.
 */
function cosechaEstado(attrs) {
  const MUDOS = ['none', 'not_in_review', 'notinreview', 'not_reviewed',
                 'no_review', 'null', 'undefined', '--', 'n/a'];
  const out = { estado: '', fuente: '' };
  const etiqueta = (v) => {
    if (typeof v === 'string') return v.trim();
    if (v && typeof v === 'object') {
      for (const c of [v.label, v.value, v.displayValue, v.name, v.status])
        if (typeof c === 'string' && c.trim()) return c.trim();
    }
    return '';
  };
  const vistos = new Set();
  const mira = (obj, ruta, prof) => {
    if (out.estado || !obj || typeof obj !== 'object' || prof > 4) return;
    if (vistos.has(obj)) return;
    vistos.add(obj);
    for (const k of Object.keys(obj)) {
      if (out.estado) return;
      const v = obj[k];
      const nk = ruta ? ruta + '.' + k : k;
      const kk = k.toLowerCase();
      // Doble red: la CLAVE no debe hablar de cuando/quien/urn, y el VALOR
      // no puede ser una fecha ni un urn (reviewedAt colaba su fecha).
      const suena = (kk.indexOf('review') >= 0 || kk.indexOf('approval') >= 0 ||
                     kk.indexOf('revision') >= 0) &&
                    kk.indexOf('date') < 0 && kk.indexOf('time') < 0 &&
                    kk.indexOf('by') < 0 && kk.indexOf('urn') < 0 &&
                    kk.indexOf('user') < 0 && kk.indexOf('count') < 0 &&
                    !/at$/.test(kk) && !/id$/.test(kk);
      if (suena) {
        const et = etiqueta(v);
        const impostor = /^\d{4}-\d{2}-\d{2}/.test(et) || /^urn:/i.test(et) ||
                         /^\d+$/.test(et);
        if (et && !impostor && MUDOS.indexOf(et.toLowerCase()) < 0) {
          out.estado = et; out.fuente = nk; return;
        }
      }
      if (v && typeof v === 'object') mira(v, nk, prof + 1);
    }
  };
  mira(attrs, '', 0);
  return out;
}

/**
 * Una carpeta del censo -> filas por ARCHIVO. Pura: la bateria la ejecuta.
 *
 * v1.103: el item de Data Management trae la PRIMERA carga (createTime y
 * createUserName) y la ULTIMA actualizacion (lastModifiedTime y
 * lastModifiedUserName); su version tip, que viaja en "included", trae
 * cuantas versiones lleva (versionNumber) y el peso (storageSize). Con eso
 * el tablero entero sale de UN recorrido de carpetas, sin pedir el historial
 * archivo por archivo.
 */
function resumeCenso(items, incluidos, ruta) {
  const tips = new Map();
  for (const v of incluidos || [])
    if (v && v.type === 'versions' && v.id) tips.set(v.id, v.attributes || {});
  const partes = String(ruta).split('/');
  const niv = (n) => (partes[n] || '').trim();
  const filas = [];
  for (const it of items || []) {
    if (!it || it.type !== 'items') continue;
    const at = it.attributes || {};
    if (at.hidden) continue;                       // v1.317: archivo suprimido en Forma: no cuenta
    const tipId = it.relationships && it.relationships.tip &&
                  it.relationships.tip.data && it.relationships.tip.data.id;
    const tip = (tipId && tips.get(tipId)) || {};
    // v1.107: si el propio archivo trae su estado, se toma de ahi. Reviews,
    // si contesta, lo pisa despues (porque ademas aporta el flujo).
    const co = cosechaEstado(tip);
    const co2 = co.estado ? co : cosechaEstado(at);
    filas.push({
      estado: co2.estado || '',
      desc: String(at.description || tip.description || (at.extension && at.extension.data && at.extension.data.description) || '').trim(),   // v1.285
      estadoFuente: co2.fuente || '',
      ruta: ruta,
      nombre: at.displayName || at.name || tip.displayName || tip.name || '',
      nVer: tip.versionNumber || 1,
      peso: tip.storageSize || 0,
      fPrim: at.createTime || '',
      quien: at.createUserName || '',
      fUlt: at.lastModifiedTime || tip.lastModifiedTime || at.createTime || '',
      quienUlt: at.lastModifiedUserName || tip.lastModifiedUserName || at.createUserName || '',
      tipUrn: tipId || '',
      nivel1: niv(1), nivel2: niv(2), nivel3: niv(3),
      nivel4: niv(4), nivel5: niv(5), nivel6: niv(6),
      nivel7: niv(7), nivel8: niv(8), nivel9: niv(9), nivel10: niv(10),   // v1.316: hasta 10 niveles (antes 6: lo mas hondo quedaba fuera de los filtros)
    });
  }
  return filas;
}

const censosForma = new Map();   // id  -> trabajo { estado, carpetas, archivos, filas }
const censoCache = new Map();    // pid -> { t, filas, carpetas } (10 min)

/*
 * v1.143: TECHO Y CADUCIDAD PARA LAS CACHES.
 *
 * Todas estas eran Map que solo crecian: con veinte personas rotando por
 * varios proyectos, la instancia se va llenando hasta que Render la reinicia
 * por memoria (y ahi si se cae para todos). Nadie las purgaba porque cada una
 * nacio en su modulo y ninguna era "la grande".
 *
 * Se podan aqui, en un solo sitio y sin tocar los sitios de uso: primero por
 * EDAD (las entradas con marca de tiempo), luego por TAMANO, y como Map
 * conserva el orden de insercion, lo que se va es lo mas viejo. Perder una
 * entrada de cache no pierde nada: se vuelve a pedir.
 *
 * Fuera de esta lista quedan a proposito las que NO son cache sino estado
 * vivo: tokens y renovando (la sesion del usuario), licencias y pases.
 */
const CACHES_VIGILADAS = [];
function vigilaCache(nombre, mapa, max, ttlMs) {
  CACHES_VIGILADAS.push({ nombre, mapa, max, ttlMs });
  return mapa;
}

/** Poda un mapa: primero lo caducado, luego lo mas viejo hasta caber. Pura
 *  respecto del reloj (se le pasa "ahora"). Devuelve cuantas entradas quito. */
function podaCache(mapa, max, ttlMs, ahora) {
  let fuera = 0;
  if (ttlMs) {
    for (const [k, v] of mapa) {
      const t = v && typeof v === 'object' ? (v.t || v.tiempo || 0) : 0;
      if (t && ahora - t > ttlMs) { mapa.delete(k); fuera++; }
    }
  }
  if (max && mapa.size > max) {
    for (const k of [...mapa.keys()].slice(0, mapa.size - max)) { mapa.delete(k); fuera++; }
  }
  return fuera;
}

/** Poda el registro del limitador: se van las claves cuyas marcas salieron
 *  todas de la ventana. Pura respecto del reloj. */
function podaLimites(reg, ahora, ventanaMs) {
  let fuera = 0;
  for (const [k, lista] of reg) {
    const vivas = (lista || []).filter(t => ahora - t < ventanaMs);
    if (!vivas.length) { reg.delete(k); fuera++; }
    else if (vivas.length !== lista.length) reg.set(k, vivas);
  }
  return fuera;
}

vigilaCache('tileCache', tileCache, 400, 24 * 3600 * 1000);
vigilaCache('cacheGente', cacheGente, 60, 60 * 60 * 1000);
vigilaCache('rolesAprendidos', rolesAprendidos, 60, 24 * 3600 * 1000);
vigilaCache('miniIntentos', miniIntentos, 60, 6 * 3600 * 1000);
vigilaCache('carpetasRaiz', carpetasRaiz, 120, 24 * 3600 * 1000);
vigilaCache('revisionesCache', revisionesCache, 40, 30 * 60 * 1000);
vigilaCache('docRevIntentos', docRevIntentos, 40, 6 * 3600 * 1000);
vigilaCache('censoCache', censoCache, 24, 15 * 60 * 1000);   // v1.406: 15 min (antes 60): quien la lee la quiere de menos de 10 min; retenerla una hora eran decenas de MB sin uso

const PODA_CADA = 5 * 60 * 1000;
const relojPoda = setInterval(() => {
  const ahora = Date.now();
  let total = 0;
  for (const c of CACHES_VIGILADAS) total += podaCache(c.mapa, c.max, c.ttlMs, ahora);
  total += podaLimites(LIMITES, ahora, 10 * 60 * 1000);
  if (total) console.log('[poda] ' + total + ' entradas de cache liberadas');
}, PODA_CADA);
if (relojPoda.unref) relojPoda.unref();   // que no impida cerrar el proceso

/**
 * El bucle del censo: consume la cola de carpetas con 6 lecturas a la vez.
 * Si el presupuesto se agota, GUARDA la cola en el trabajo (job.cola): el
 * boton "Continuar censo" la retoma justo donde quedo — asi La Caleta llega
 * a E4, E5 y E6 aunque ADMIN y E2/E3 traigan miles de subcarpetas.
 */
/*
 * v1.380: + mapea (opcional). El mismo recorrido (3 lecturas a la vez, reintentos, ninguna carpeta perdida en silencio)
 * sirve ahora tambien al INDICE DE DOCUMENTOS del proyecto: cada carpeta leida se convierte en filas con mapea(r, c); sin
 * mapea, las filas del censo de siempre (resumeCenso). Y job.detener corta el recorrido como lo cortan los techos.
 */
async function recorreCola(token, project, job, cola, filas, mapea) {
  // v1.105: Erick pidio TODO, sin restriccion ("puedo esperar lo que haga
  // falta"). Estos ya no son presupuesto: son techos FISICOS de cordura.
  // "Continuar censo" queda como red por si un reinicio de Render corta.
  const LIM_CARPETAS = 200000, LIM_ARCHIVOS = 1000000, LIM_MS = 24 * 60 * 60 * 1000;
  const t0 = Date.now();
  let activos = 0;
  await new Promise((fin) => {
    const paso = () => {
      while (activos < 3 && cola.length) {
        if (job.detener || job.carpetas >= LIM_CARPETAS || filas.length >= LIM_ARCHIVOS ||
            Date.now() - t0 > LIM_MS) {
          job.recorte = true;
          job.cola = cola.slice();
          cola.length = 0;
          break;
        }
        const c = cola.shift();
        if (c && c.ruta && c.urn) (job.urnPorRuta = job.urnPorRuta || {})[c.ruta] = c.urn;   // v1.284: para abrir cada carpeta en Forma
        activos++;
        if (!c.intento) job.carpetas++;
        job.pendientes = cola.length + activos;   // v1.120: la cola, a la vista
        /*
         * v1.313 — NINGUNA CARPETA SE PIERDE EN SILENCIO. Antes, si la lectura de
         * una carpeta fallaba (cuota 429, un 5xx, un corte), se anotaba una linea
         * y TODO su subarbol quedaba fuera del censo: por eso faltaban carpetas
         * enteras y las lineas de tiempo salian incompletas. Ahora la carpeta
         * VUELVE A LA COLA (hasta 6 intentos, con espera creciente); solo si aun
         * asi no se puede, queda en job.noLeidas con su motivo, y el censo se
         * marca INCOMPLETO para que se vea y se pueda reintentar.
         */
        const espera = c.intento ? Math.min(60000, 2000 * Math.pow(2, c.intento - 1)) : 0;
        (job.carpetasRutas = job.carpetasRutas || []).length < 50000 && !c.intento && job.carpetasRutas.push(c.ruta);
        new Promise(r => setTimeout(r, espera)).then(() => apsPaginaTodo(
          `${API_BASE}/data/v1/projects/${project}/folders/${encodeURIComponent(c.urn)}/contents`,
          token))
          .then((r) => {
            // v1.317: los ELEMENTOS SUPRIMIDOS de Forma siguen viniendo por la API (hidden: true); Forma no los muestra en
            // el arbol (van a "Elementos suprimidos"). Por eso salian "Nueva carpeta (7) - copia - copia..." en los niveles.
            for (const d of r.data)
              if (d.type === 'folders' && !(d.attributes && d.attributes.hidden))
                cola.push({ urn: d.id, ruta: c.ruta + '/' + nombreCarpetaVivo(d) });   // v1.320: nombre ACTUAL (name), no el de nacimiento
            if (!job.muestraTip && r.included && r.included.length)
              job.muestraTip = JSON.stringify(r.included[0]).slice(0, 1600);
            for (const f of (mapea ? mapea(r, c) : resumeCenso(r.data, r.included, c.ruta))) filas.push(f);   // v1.380: o las filas del indice
            if (r.truncado) { job.incompleto = true; (job.noLeidas = job.noLeidas || []).push({ ruta: c.ruta, motivo: 'carpeta con mas de ' + r.truncado + ' elementos (parcial)' }); }
            job.archivos = filas.length;
            job.pendientes = cola.length + activos;
          })
          .catch((e) => {
            const n = (c.intento || 0) + 1;
            if (n <= 6 && (e.status !== 403 && e.status !== 404)) { cola.push(Object.assign({}, c, { intento: n })); job.reintentos = (job.reintentos || 0) + 1; return; }
            job.incompleto = true;
            (job.noLeidas = job.noLeidas || []).push({ ruta: c.ruta || c.urn, motivo: String(e.message || e).slice(0, 160) });
            job.errores = job.errores || [];
            if (job.errores.length < 6)
              job.errores.push((c.ruta || c.urn).slice(0, 90) + ' -> ' + (e.message || e));
          })
          .finally(() => { activos--; job.pendientes = cola.length + activos; paso(); });
      }
      if (!activos && !cola.length) fin();
    };
    paso();
  });
}

/** Recorre TODO el arbol de Docs (con presupuesto) y devuelve filas por archivo. */
async function censaProyecto(token, hub, project, job) {
  const raiz = await apsFetchAll(
    `${API_BASE}/project/v1/hubs/${encodeURIComponent(hub)}/projects/${project}/topFolders`,
    token);
  const cola = raiz.filter(d => d.type === 'folders').map(d => ({
    urn: d.id,
    ruta: (d.attributes && (d.attributes.displayName || d.attributes.name)) || '',
  }));
  const filas = [];
  job.acum = filas;
  await recorreCola(token, project, job, cola, filas);
  // Estados de revision, si el proyecto los usa: misma pieza que /linea.
  try {
    const pidLimpio = String(project).replace(/^b\./, '');
    job.fase = 'revisiones';
    const { mapa, lista: revLista } = await revisionesDeProyecto(token, pidLimpio, false, job);
    job.revisiones = revLista || [];
    job.fase = '';
    for (const f of filas) {
      const r = f.tipUrn && mapa[claveDeUrn(f.tipUrn)];
      if (r) {
        f.estado = r.estado;
        f.estadoFuente = 'reviews.approveStatus';
        f.fechaEstado = r.fecha;
        f.codigo = r.codigo || '';
        f.flujo = r.revNombre || r.revision || '';
        f.flujoId = r.revSeq ? ('#' + r.revSeq) : (r.revId ? String(r.revId).slice(0, 8) : '');
        f.revAb = !!r.abierta;   // v1.148: dentro de un flujo sin cerrar
        f.revV = r.ver || 0;     // v1.148: sobre que version se abrio
      }
    }
    const intento = (docRevIntentos.get(pidLimpio) || [])[0];
    job.rev = { flujos: intento ? intento.revisiones : 0,
                conEstado: filas.reduce((s, f) => s + (f.estado ? 1 : 0), 0),
                sinLeer: intento ? (intento.sinLeer || 0) : 0,
                pasos: intento ? intento.pasos.slice(0, 3) : [] };
  } catch (e) { job.rev = { flujos: 0, conEstado: 0, nota: e.message || String(e) }; }
  // v1.148: y ahora el estado del PROPIO archivo, que es el que manda.
  await cruzaDocs(token, String(project).replace(/^b\./, ''), filas, job);
  if (job.rev) job.rev.conEstado = filas.reduce((s, f) => s + (f.estado ? 1 : 0), 0);
  filas.sort((a, b) => String(b.fUlt).localeCompare(String(a.fUlt)));
  return filas;
}

/**
 * Las nubes que el token puede ver, con sus proyectos. Lo comparten la
 * cartera y el censo documental (v1.117): antes cada uno lo hacia por su
 * cuenta y solo la cartera miraba mas de un hub.
 */
async function proyectosDeTodasLasNubes(token, job) {
  const hubs = [];
  try {
    for (const h of await apsFetchAll(`${API_BASE}/project/v1/hubs`, token))
      if (h && h.id) hubs.push({ id: h.id, nombre: (h.attributes && h.attributes.name) || h.id });
  } catch (e) {}
  const proys = [];
  for (const h of hubs) {
    try {
      const filas = await apsFetchAll(
        `${API_BASE}/project/v1/hubs/${encodeURIComponent(h.id)}/projects`, token);
      const suyos = unicos(filas.map(p => ({ id: p.id, name: p.attributes.name })))
        .sort((a, b) => a.name.localeCompare(b.name, 'es'));
      for (const p of suyos)
        proys.push({ id: p.id, nombre: p.name, grupo: grupoDeProyecto(p.name),
                     hub: h.id, hubNombre: h.nombre });
    } catch (e) {
      if (job && job.errores && job.errores.length < 8)
        job.errores.push('Nube ' + String(h.nombre).slice(0, 40) + ' -> ' + (e.message || e));
    }
  }
  return { hubs, proys };
}

/**
 * El censo documental de TODA la cartera: cada proyecto de cada nube. Mismo
 * motor que el de un proyecto (censaProyecto) y mismo freno de cuota; dos
 * proyectos a la vez, como en el tablero de flujos.
 */
async function censaDocsTodo(token, job, elegidos) {
  const { hubs, proys: todos } = await proyectosDeTodasLasNubes(token, job);
  // v1.118: si vienen proyectos elegidos, solo esos. Sin lista, la cartera
  // entera (que es lo que hacia antes).
  const carpetas = [], noLeidas = [];                       // v1.313
  const filtro = (elegidos && elegidos.length) ? new Set(elegidos) : null;
  const proys = filtro ? todos.filter(p => filtro.has(p.id)) : todos;
  job.nubes = new Set(proys.map(p => p.hub)).size || hubs.length;
  job.proyectos = proys.length;
  job.hechos = 0;
  job.carpetas = 0;
  // v1.120: los censos EN CURSO, visibles desde fuera. Antes carpetas/archivos
  // solo se sumaban al TERMINAR cada proyecto: con uno grande, el sondeo decia
  // "0 carpetas - 0 archivos" durante todo el recorrido, como si nada corriera.
  job.vivos = new Set();
  const filas = [];
  // v1.121: los flujos de revision de cada proyecto, para el cuadro. COPIAS,
  // no las filas de la cache: el indice p es de ESTE censo y la cache se
  // comparte entre censos con proyectos distintos.
  const revs = [];
  job.acum = filas;
  const LIM_TOTAL = 150000;   // techo de cordura del NAVEGADOR, no de Autodesk
  let sig = 0;
  const trabajador = async () => {
    while (sig < proys.length) {
      if (filas.length >= LIM_TOTAL) { job.recorte = true; break; }
      const i = sig++;
      const p = proys[i];
      const sub = { carpetas: 0, archivos: 0, pendientes: 0,
                    errores: job.errores, t: Date.now() };
      job.vivos.add(sub);
      try {
        for (const x of await censaProyecto(token, p.hub, p.id, sub)) {
          x.p = i;
          // v1.292: la CLAVE del archivo se queda (corta): sin ella, las incidencias no se podian
          // ubicar por archivo y todos los documentos salian con la misma cuenta.
          x.k = String(x.tipUrn || '').replace(/\?.*$/, '').split(':').pop().replace(/^vf\./, '');
          // v1.362: los MODELOS (RVT, NWD, NWC, IFC) conservan su version de Forma: Modelos DEO - Estudios la necesita para
          // extraer sus parametros (antes se borraba en todos y la extraccion no tenia que modelo leer). Al resto, como siempre.
          if (!/\.(rvt|nwd|nwc|ifc)$/i.test(String(x.nombre || ''))) delete x.tipUrn;   // solo servia para cruzar revisiones
          filas.push(x);
        }
        for (const rv of (sub.revisiones || []))
          revs.push(Object.assign({ p: i }, rv));
        if (proys.length === 1 && sub.urnPorRuta) job.urnPorRuta = sub.urnPorRuta;   // v1.371: con un solo proyecto, el urn de cada carpeta (para "Abrir en Forma")
        // v1.313: todas las carpetas leidas (tambien las vacias) y las que no se pudieron leer
        for (const ruta of (sub.carpetasRutas || [])) carpetas.push({ p: i, ruta });
        for (const nl of (sub.noLeidas || [])) noLeidas.push(Object.assign({ p: i }, nl));
        if (sub.incompleto) job.incompleto = true;
        if (sub.rondasN) {
          job.rondasN = job.rondasN || { n1: 0, mas: 0, sd: 0 };
          job.rondasN.n1 += sub.rondasN.n1; job.rondasN.mas += sub.rondasN.mas;
          job.rondasN.sd += sub.rondasN.sd;
        }
      } catch (e) {
        if (job.errores.length < 8)
          job.errores.push(String(p.nombre).slice(0, 50) + ' -> ' + (e.message || e));
      }
      job.vivos.delete(sub);
      job.carpetas += sub.carpetas || 0;
      job.hechos++;
      job.archivos = filas.length;
      if (sub.recorte) job.recorte = true;
    }
  };
  await Promise.all([0, 1].map(trabajador));
  filas.sort((a, b) => String(b.fUlt).localeCompare(String(a.fUlt)));
  return { filas, proys, revs, carpetas, noLeidas, incompleto: !!job.incompleto, urnPorRuta: job.urnPorRuta || {} };
}

const listaProysCache = new Map();   // usuario -> { t, proys }   (v1.280: antes 'todos', compartida)

/*
 * v1.280 — CADA USUARIO, SU LISTA. La lista de proyectos se guardaba 10 minutos
 * bajo una sola llave ('todos') para cualquiera que la pidiera. Pero cada
 * persona ve las nubes de SU cuenta de Autodesk: cuando un contratista de
 * GHEMET entraba a un proyecto (el aviso de "gemelos" pide esta lista), su
 * lista de 6 proyectos quedaba guardada y Erick, al abrir Flujos de trabajo,
 * recibia esos 6. Ahora la llave es el usuario. Pura.
 */
function llaveListaProys(sesion) {
  return 'u:' + String((sesion && (sesion.email || sesion.sid)) || 'anon').toLowerCase();
}

/**
 * v1.118: la lista de proyectos de todas las nubes, sin censar nada. Es lo
 * que alimenta el selector: Erick elige cuales quiere y solo esos se leen.
 */
app.get('/api/docforma/proyectos', requireAuth, async (req, res) => {
  try {
    const llave = llaveListaProys(req.session);
    const cache = listaProysCache.get(llave);
    if (cache && Date.now() - cache.t < 10 * 60 * 1000 && !req.query.fresco)
      return res.json({ proys: cache.proys, cacheado: true });
    const job = { errores: [] };
    const { proys } = await proyectosDeTodasLasNubes(req.session.token, job);
    // v1.280: una lista a la que le fallo una nube NO se guarda: la proxima vez se relee.
    if (!job.errores.length) listaProysCache.set(llave, { t: Date.now(), proys });
    else listaProysCache.delete(llave);
    res.json({ proys, errores: job.errores });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

/*
 * v1.315 — COMPARAR UNA CARPETA CON FORMA, EN VIVO. Para dejar de adivinar por
 * que "faltan carpetas": dada una ruta (los niveles elegidos en Documentacion en
 * Forma), el servidor baja por los NOMBRES desde las carpetas raiz del proyecto
 * con la misma llamada que usa el censo, y devuelve lo que Forma tiene AHORA en
 * esa carpeta (subcarpetas y archivos, con su urn). El navegador lo compara con
 * lo que trajo el censo y dice que falta, o si la ruta no existe (por ejemplo,
 * dos carpetas con el mismo nombre en distintos sitios).
 */
/** Divide una ruta "a/b/c" en nombres limpios. Pura. */
function rutaPartes(ruta) { return String(ruta || '').split('/').map(s => s.trim()).filter(Boolean); }
/** Elige entre los hijos de una carpeta el que se llama como el nombre (sin mayusculas ni tildes). Pura. */
function hijoPorNombre(hijos, nombre) {
  const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const n = norm(nombre);
  // v1.320: manda el nombre ACTUAL (regla de mapaContenidos); el de nacimiento (displayName) solo de respaldo
  const carpetas = (hijos || []).filter(h => h.type === 'folders');
  return carpetas.find(h => norm(nombreCarpetaVivo(h)) === n) ||
         carpetas.find(h => norm((h.attributes && h.attributes.displayName) || '') === n) || null;
}
app.get('/api/docforma/:hub/:project/carpeta', requireAuth, async (req, res) => {
  const { hub, project } = req.params, partes = rutaPartes(req.query.ruta);
  try {
    const raiz = await apsFetchAll(`${API_BASE}/project/v1/hubs/${encodeURIComponent(hub)}/projects/${project}/topFolders`, req.session.token);
    let hijos = raiz.filter(d => d.type === 'folders'), urn = '', recorrida = [];
    /*
     * v1.319 — LA RAIZ DE FORMA ES "Project Files" ("Archivos de proyecto"). Los niveles del
     * modulo empiezan DEBAJO de ella (el censo salta la carpeta raiz al numerar niveles), asi
     * que la ruta pedida no la incluye: si el primer nombre no esta en la raiz, se baja
     * primero por la carpeta raiz (la unica, o la que se llama Project Files).
     */
    if (partes.length && !hijoPorNombre(hijos.filter(x => !(x.attributes && x.attributes.hidden)), partes[0])) {
      const vivos = hijos.filter(x => !(x.attributes && x.attributes.hidden));
      const raizPF = vivos.find(x => /project files|archivos de proyecto/i.test((x.attributes && (x.attributes.displayName || x.attributes.name)) || '')) || (vivos.length === 1 ? vivos[0] : null);
      if (raizPF) {
        urn = raizPF.id; recorrida.push((raizPF.attributes && (raizPF.attributes.displayName || raizPF.attributes.name)) || 'Project Files');
        const r0 = await apsPaginaTodo(`${API_BASE}/data/v1/projects/${project}/folders/${encodeURIComponent(raizPF.id)}/contents`, req.session.token);
        hijos = r0.data || [];
      }
    }
    for (const nombre of partes) {
      const h = hijoPorNombre(hijos.filter(x => !(x.attributes && x.attributes.hidden)), nombre);   // v1.317: no bajar por carpetas suprimidas
      if (!h) return res.json({ existe: false, recorrida, falta: nombre, opciones: hijos.filter(x => x.type === 'folders').map(nombreCarpetaVivo) });   // v1.320: nombre actual
      urn = h.id; recorrida.push(nombre);
      const r = await apsPaginaTodo(`${API_BASE}/data/v1/projects/${project}/folders/${encodeURIComponent(h.id)}/contents`, req.session.token);
      hijos = r.data || [];
    }
    const nombreDe = (x) => x.type === 'folders' ? nombreCarpetaVivo(x) : ((x.attributes && (x.attributes.displayName || x.attributes.name)) || '');   // v1.320: carpetas con su nombre actual
    const vivo = (x) => !(x.attributes && x.attributes.hidden);
    res.json({ existe: true, urn, ruta: partes.join('/'),
               carpetas: hijos.filter(x => x.type === 'folders' && vivo(x)).map(x => ({ nombre: nombreDe(x), urn: x.id, interno: (x.attributes && x.attributes.name) || '', origen: (x.attributes && x.attributes.displayName) || '' })),   // v1.319: + nombre interno; v1.320: + nombre de nacimiento
               archivos: hijos.filter(x => x.type === 'items' && vivo(x)).map(x => ({ nombre: nombreDe(x), urn: x.id })),
               suprimidas: hijos.filter(x => x.type === 'folders' && !vivo(x)).map(nombreDe),      // v1.317: lo que Forma tiene en "Elementos suprimidos"
               suprimidos: hijos.filter(x => x.type === 'items' && !vivo(x)).length });
  } catch (e) { res.status(502).json({ error: e.message || String(e) }); }
});

app.post('/api/docforma/documentos-todo', requireAuth, async (req, res) => {
  try {
    const elegidos = Array.isArray(req.body && req.body.proyectos) ? req.body.proyectos : [];
    const LLAVE = 'docs-' + (elegidos.length ? elegidos.slice().sort().join('|') : '*');
    const cache = censoCache.get(LLAVE);
    if (cache && Date.now() - cache.t < 10 * 60 * 1000 && !req.query.fresco) {
      const id = 'dcache-' + cache.t;
      censosForma.set(id, { estado: 'listo', carpetas: cache.carpetas, filas: cache.filas,
                            proys: cache.proys, revisiones: cache.revs || [],
                            carpetasLista: cache.carpetasLista || [], noLeidas: cache.noLeidas || [], incompleto: !!cache.incompleto,   // v1.315
                            urnPorRuta: cache.urnPorRuta || {},   // v1.371
                            archivos: cache.filas.length, t: Date.now() });
      return res.json({ trabajo: id, cacheado: true });
    }
    for (const [k, j] of censosForma)
      if (Date.now() - j.t > 30 * 60 * 1000) censosForma.delete(k);
    const id = 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
    const job = { estado: 'andando', carpetas: 0, archivos: 0, errores: [], t: Date.now() };
    censosForma.set(id, job);
    censaDocsTodo(req.session.token, job, elegidos)
      .then((r) => {
        job.estado = 'listo';
        job.filas = r.filas;
        job.proys = r.proys;
        job.revisiones = r.revs || [];
        job.carpetasLista = r.carpetas || [];    // v1.313: todas las carpetas (tambien vacias)
        job.noLeidas = r.noLeidas || [];         // v1.313: las que no se pudieron leer
        job.incompleto = !!r.incompleto;
        job.archivos = r.filas.length;
        job.urnPorRuta = r.urnPorRuta || {};   // v1.371
        censoCache.set(LLAVE, { t: Date.now(), filas: r.filas, proys: r.proys,
                                revs: r.revs || [], carpetas: job.carpetas, carpetasLista: r.carpetas || [], noLeidas: r.noLeidas || [], incompleto: !!r.incompleto, urnPorRuta: r.urnPorRuta || {} });
      })
      .catch((e) => { job.estado = 'error'; job.error = e.message || String(e); });
    res.json({ trabajo: id });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

/** El censo que ya esta corriendo para ese proyecto, si lo hay. Pura. */
function censoEnVuelo(trabajos, pid, ahora) {
  const t0 = ahora || Date.now();
  for (const [id, j] of trabajos)
    if (j && j.estado === 'andando' && String(j.pid) === String(pid) &&
        t0 - j.t < 30 * 60 * 1000) return id;
  return null;
}

app.post('/api/docforma/:hub/:project/censo', requireAuth, async (req, res) => {
  try {
    const { hub, project } = req.params;
    const pid = String(project);
    const cache = censoCache.get(pid);
    if (cache && Date.now() - cache.t < 10 * 60 * 1000 && !req.query.fresco) {
      try { guardaResumenArchivos(pid, resumenArchivos(cache.filas, cache.carpetas, 'censo', cache.t)); } catch (e) {}   // v1.282
      try { desgloseReciente.set(pid, desgloseCarpetas(cache.filas, cache.urnPorRuta)); } catch (e) {}   // v1.284
      const id = 'cache-' + cache.t;
      censosForma.set(id, { estado: 'listo', carpetas: cache.carpetas,
                            archivos: cache.filas.length, filas: cache.filas,
                            revisiones: cache.revs || [], t: Date.now() });
      return res.json({ trabajo: id, cacheado: true });
    }
    for (const [k, j] of censosForma)
      if (Date.now() - j.t > 30 * 60 * 1000) censosForma.delete(k);
    // v1.143: UN CENSO POR PROYECTO. Si dos personas piden el censo del mismo
    // proyecto a la vez, antes salian dos recorridos completos de Docs (miles
    // de llamadas duplicadas y el doble de riesgo de 429 para TODOS). Ahora la
    // segunda se engancha al trabajo que ya esta andando.
    const enVuelo = censoEnVuelo(censosForma, pid);
    if (enVuelo && !req.query.fresco)
      return res.json({ trabajo: enVuelo, compartido: true });
    const id = 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
    const job = { estado: 'andando', carpetas: 0, archivos: 0, t: Date.now(),
                  hub: hub, project: project, pid: pid };
    censosForma.set(id, job);
    censaProyecto(req.session.token, hub, project, job)
      .then((filas) => {
        job.estado = 'listo';
        job.filas = filas;
        job.archivos = filas.length;
        censoCache.set(pid, { t: Date.now(), filas: filas, carpetas: job.carpetas,
                              revs: job.revisiones || [], urnPorRuta: job.urnPorRuta || {} });
        try { const ra = resumenArchivos(filas, job.carpetas, 'censo'); ra.parcial = !!job.recorte; guardaResumenArchivos(pid, ra); } catch (e) {}   // v1.282
        try { desgloseReciente.set(pid, desgloseCarpetas(filas, job.urnPorRuta)); } catch (e) {}   // v1.284
      })
      .catch((e) => { job.estado = 'error'; job.error = e.message || String(e); });
    res.json({ trabajo: id });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

/* ============ FLUJOS DE TRABAJO E INCIDENCIAS (PORTAFOLIO, v1.109) ========= */
/*
 * Tablero de cartera: recorre TODOS los proyectos del hub y junta sus flujos
 * de revision (Reviews) y sus incidencias (Issues). La criticidad sale de las
 * PLANTILLAS de incidencias del propio proyecto (subtipos), no de una lista
 * fija: cada proyecto define las suyas.
 */

/** El grupo de un proyecto, por su nombre. Pura. */
function grupoDeProyecto(nombre) {
  const t = String(nombre || '').toLowerCase()
    .replace(/[áà]/g, 'a').replace(/é/g, 'e').replace(/í/g, 'i')
    .replace(/ó/g, 'o').replace(/ú/g, 'u');
  if (/drenaje|inundacion/.test(t)) return 'Soluciones';
  if (/carretera/.test(t)) return 'Lineales';
  if (/hospital|centro de salud|\be\.\s?s\b/.test(t)) return 'Salud';
  return 'Otros';
}

/** A tiempo / Vence hoy / Vencidos / (Sin vencimiento). Pura. */
function estadoVencimiento(vence, hoy) {
  const v = String(vence || '').slice(0, 10);
  if (!v) return '(Sin vencimiento)';
  const h = String(hoy || '').slice(0, 10);
  if (v < h) return 'Vencidos';
  if (v === h) return 'Vence hoy';
  return 'A tiempo';
}

/** El estado de un flujo de revision, en cristiano. Pura. */
function estadoFlujo(st) {
  const t = String(st || '').toUpperCase();
  if (t === 'OPEN' || t.indexOf('IN_REVIEW') >= 0 || t === 'INPROGRESS') return 'Abierto';
  if (t === 'CLOSED' || t === 'COMPLETED' || t === 'FINISHED') return 'Cerrado';
  if (t.indexOf('RETURN') >= 0 || t.indexOf('REJECT') >= 0) return 'Devuelto';
  if (t.indexOf('VOID') >= 0 || t.indexOf('ARCHIV') >= 0) return 'Anulado';
  return st ? String(st) : '(sin estado)';
}

/**
 * La CRITICIDAD real de una incidencia. Pura.
 *
 * v1.112: no es el subtipo (S-SUP-ARQ y compania son PLANTILLAS). La
 * criticidad — Critica / Grave / Moderada / Leve — es un ATRIBUTO
 * PERSONALIZADO del proyecto. Cuando es de tipo lista, su valor es el id de
 * la opcion, asi que hace falta el diccionario de opciones para traducirlo.
 */
function atributoDe(atributos, defs, opciones, patron) {
  for (const ca of (atributos || [])) {
    if (!ca) continue;
    const tit = String(ca.title || ca.name ||
      (defs && defs[ca.attributeDefinitionId]) || '');
    if (!patron.test(tit)) continue;
    const v = ca.value;
    if (v == null || v === '') continue;
    const t = String(v);
    return (opciones && opciones[t]) || t;
  }
  return '';
}

/** La criticidad, que es un atributo personalizado como los demas. Pura. */
function criticidadDe(atributos, defs, opciones) {
  return atributoDe(atributos, defs, opciones, /critic|severidad|prioridad/i);
}

/**
 * El estado de una incidencia: EL MISMO de Forma, uno a uno (v1.410). Antes "Abierto" sumaba los BORRADORES y "Cerrado" las
 * COMPLETADAS, y el resto iba junto a "Pendiente": el visor reportaba 3.747 abiertas en Mancora cuando el filtro "Abierta"
 * de Forma daba 3.691 (Erick, 21/10/2026: "estas cantidades se reportan a la direccion"). Ahora cada estado se comprueba
 * con su filtro en Forma ("Abierto" = Abierta; "Cerrado" = Cerrada). Pura.
 */
const ESTADOS_INCIDENCIA = { draft: 'Borrador', open: 'Abierto', pending: 'Pendiente', in_progress: 'En curso', in_review: 'En revisión',
  completed: 'Completada', not_approved: 'No aprobada', in_dispute: 'En disputa', closed: 'Cerrado',
  // (los de BIM 360)
  work_completed: 'Trabajo completado', ready_to_inspect: 'Lista para inspección', answered: 'Respondida', void: 'Cerrado' };   // (anulada: cerrada, como antes)
function estadoIncidencia(st) {
  const t = String(st || '').trim().toLowerCase();
  if (!t) return '(sin estado)';
  return Object.prototype.hasOwnProperty.call(ESTADOS_INCIDENCIA, t) ? ESTADOS_INCIDENCIA[t] : String(st).trim();
}

/** Paginador generico por pagination.nextUrl (el contrato de Reviews). */
async function pagNextUrl(url, token, tope) {
  const out = [];
  let u = url;
  for (let pag = 0; pag < tope && u; pag++) {
    let j = null;
    try { j = await apsFetch(u, token, { fondo: true }); } catch (e) { break; }
    const lote = (j && (j.results || j.data)) || [];
    for (const x of lote) out.push(x);
    if (!lote.length) break;
    u = (j.pagination && j.pagination.nextUrl) || '';
  }
  return out;
}

const portafolios = new Map();     // id  -> trabajo
const portafolioCache = new Map(); // hub -> { t, datos }
vigilaCache('portafolioCache', portafolioCache, 24, 15 * 60 * 1000);   // v1.406: no se podaba nunca (las incidencias de cada proyecto, para siempre); quien la lee la quiere de menos de 10 min

/*
 * v1.408 — LA CHINCHETA, EN CORTO, para "Relacion de incidencias" del portal (dos especialistas que marcan lo mismo en el
 * mismo elemento o en el mismo lugar): ex = el identificador del elemento (externalId), ob = su objectId, ps = el punto
 * [x, y, z] (en las unidades del archivo; se compara en relativo), vg = la vista u hoja, d2 = 1 si es una hoja 2D. Solo lo
 * que la incidencia trae (sin chincheta: nada). Pura.
 */
function chinchetaCorta(i) {
  try {
    const ld = ((i && i.linkedDocuments) || [])[0];   // el MISMO documento vinculado del que salen du y doc
    if (!ld || !ld.details || !(ld.details.position || ld.details.location)) return {};
    const dt = ld.details, p = dt.position || dt.location, o = {}, n = (v) => +(+v).toFixed(3);
    if (p && isFinite(p.x) && isFinite(p.y)) o.ps = [n(p.x), n(p.y), n(isFinite(p.z) ? p.z : 0)];
    if (dt.externalId) o.ex = String(dt.externalId).slice(0, 64);
    if (dt.objectId != null && dt.objectId !== '') o.ob = isFinite(dt.objectId) ? +dt.objectId : String(dt.objectId).slice(0, 24);
    const vw = dt.viewable || {};
    if (vw.guid || vw.viewableId) o.vg = String(vw.guid || vw.viewableId).slice(0, 64);
    if (vw.is3D === false) o.d2 = 1;
    return o;
  } catch (e) { return {}; }
}
/*
 * v1.411 — LA VERIFICACION CON FORMA al terminar de leer las incidencias de un proyecto. Sechura (21/10/2026): el visor
 * 4.121 abiertas y 5.898 cerradas; Forma 4.114 y 5.917. La lectura es de 100 en 100 durante minutos y, si mientras tanto
 * se crean, cierran o suprimen incidencias, la lista se mueve. Aqui se pregunta a Forma cuantas hay en cada estado (una
 * consulta por estado: filter[status] y el total que declara; sin las suprimidas) y el estado que no cuadra se vuelve a
 * leer entero (de la mas antigua a la mas nueva: lo que se crea mientras tanto va al final y no mueve lo leido) y se
 * corrige incidencia por incidencia; las que el visor tenia en ese estado y Forma ya no, se piden una por una. Devuelve
 * lo que tenia Forma, lo que leyo el visor y lo que se corrigio (para decirlo en el portal).
 */
async function cuentaIncidenciasForma(pid, token, sid) {
  // (un estado que Forma no acepte -400- no tumba la cuenta: queda sin desglose)
  const cuenta = async (st) => { try { const d = await paginaIssues(`${ISSUES(pid)}/issues?limit=1&offset=0` + (st ? '&filter[status]=' + st : ''), token, sid); return Number((d && d.pagination || {}).totalResults) || 0; } catch (e) { if (!st) throw e; return null; } };
  const ns = await Promise.all([''].concat(ESTADOS_ACC).map(cuenta));
  const porEstado = {}; ESTADOS_ACC.forEach((st, k) => { porEstado[st] = ns[k + 1]; });
  const ok = ns.slice(1).every(n => n != null);
  return { total: ns[0], porEstado, desglose: ok && ns.slice(1).reduce((a, b) => a + b, 0) === ns[0] };
}
async function verificaIncidencias(o) {
  const { pid, token, sid, estDe, porId, pone, quita, incid } = o;
  const visor = (pe) => { const m = {}; for (const [st, n] of Object.entries(pe)) if (n) m[estadoIncidencia(st)] = (m[estadoIncidencia(st)] || 0) + n; return m; };
  const leidas = () => { const m = {}; for (const st of estDe.values()) m[st] = (m[st] || 0) + 1; return m; };
  const nDe = (id) => { const k = porId.get(id); return k != null && incid[k] ? incid[k].n : ''; };
  const antes = leidas(), f1 = await cuentaIncidenciasForma(pid, token, sid);
  const v = { cuando: new Date().toISOString(), forma: visor(f1.porEstado), leido: visor(antes), total: f1.total, desglose: f1.desglose, repetidas: o.repetidas || 0, corregidas: [], agregadas: 0, quitadas: 0, fallidas: 0, errores: [] };
  if (!f1.desglose) { v.final = visor(antes); v.cuadra = porId.size === f1.total; return v; }   // (Forma no da el desglose por estado: solo el total)
  const malos = ESTADOS_ACC.filter(st => (f1.porEstado[st] || 0) !== (antes[st] || 0));
  const vistos = new Set();   // las que devolvio alguna relectura (de cualquier estado)
  const anota = (id, estaba, i) => { if (estaba && estaba !== String(i.status || '').toLowerCase() && v.corregidas.length < 60) v.corregidas.push({ n: nDe(id), antes: estadoIncidencia(estaba), ahora: estadoIncidencia(i.status) }); };
  for (const st of malos) {
    try {   // (si un estado no se puede releer, se sigue con los demas y se dice)
      for (let off = 0; off < 200000; off += 100) {
        const d = await paginaIssues(`${ISSUES(pid)}/issues?limit=100&offset=${off}&filter[status]=${st}&sortBy=createdAt`, token, sid);
        const r = d.results || [];
        for (const i of r) {
          if (!i || !i.id || vistos.has(i.id)) continue;
          vistos.add(i.id);
          const ya = porId.has(i.id), estaba = estDe.get(i.id);
          pone(i);
          if (!ya) v.agregadas++; else anota(i.id, estaba, i);
        }
        if (r.length < 100) break;
      }
    } catch (e) { v.errores.push(estadoIncidencia(st) + ': ' + sinTokens(e.message || String(e))); }
  }
  // DESPUES de todas las relecturas: las que el visor sigue teniendo en un estado que no cuadraba y ninguna relectura devolvio
  // (cambiaron a un estado que cuadraba, o se suprimieron): se piden una por una
  const malosSet = new Set(malos), aPedir = [];
  for (const [id, e] of estDe) if (malosSet.has(e) && !vistos.has(id)) aPedir.push(id);
  v.porPedir = aPedir.length;
  for (const id of aPedir.slice(0, 400)) {
    const estaba = estDe.get(id);
    try {
      const i = await paginaIssues(`${ISSUES(pid)}/issues/${encodeURIComponent(id)}`, token, sid);   // (con el token mas reciente y reintentos)
      if (!i || i.deleted || i.deletedAt) { quita(id); v.quitadas++; continue; }
      pone(i); anota(id, estaba, i);
    } catch (e) { if (e && e.status === 404) { quita(id); v.quitadas++; } else v.fallidas++; }
  }
  if (aPedir.length > 400) v.errores.push('quedaron ' + (aPedir.length - 400) + ' por revisar una por una (tope de 400)');
  if (v.fallidas) v.errores.push(v.fallidas + ' no se pudieron pedir a Forma');
  const f2 = malos.length ? await cuentaIncidenciasForma(pid, token, sid) : f1, fin = leidas();
  v.final = visor(fin); v.forma = visor(f2.porEstado); v.total = f2.total; v.cuando = new Date().toISOString();
  v.cuadra = f2.desglose ? ESTADOS_ACC.every(st => (f2.porEstado[st] || 0) === (fin[st] || 0)) : porId.size === f2.total;
  v.releidos = malos.map(estadoIncidencia);
  return v;
}
async function censaPortafolio(token, hub, job, elegidos) {
  /*
   * v1.114: TODAS LAS NUBES, no solo la abierta. Los proyectos del
   * contratista (E.S. Sechura, Talara II, Mancora) viven en SU hub: la
   * integracion tiene acceso, pero el censo miraba un unico hub y por eso
   * no salian. Ahora se listan los hubs del token y se recorren todos; si
   * alguno no deja, se anota y se sigue con los demas.
   */
  job.errores = [];
  const { hubs, proys: todos } = await proyectosDeTodasLasNubes(token, job);
  if (!hubs.length && hub) hubs.push({ id: hub, nombre: hub });
  // v1.118: solo los proyectos elegidos, si los hay.
  const filtro = (elegidos && elegidos.length) ? new Set(elegidos) : null;
  const proys = filtro ? todos.filter(p => filtro.has(p.id)) : todos;
  job.nubes = new Set(proys.map(p => p.hub)).size || hubs.length;
  job.proyectos = proys.length;
  job.hechos = 0;
  const hoy = new Date().toISOString().slice(0, 10);
  const gente = new Map();          // autodeskId -> nombre (sale de Reviews)
  const flujos = [], incid = [];

  const unoSolo = async (p, pi) => {
    const pid = String(p.id).replace(/^b\./, '');
    const base = `${API_BASE}/construction/reviews/v1/projects/${pid}`;
    // 1) Plantillas de flujo: para poner nombre a cada workflowId.
    const plantillas = new Map();
    for (const w of await pagNextUrl(`${base}/workflows?limit=50`, token, 10))
      if (w && w.id) plantillas.set(w.id, w.name || w.title || '');
    // 2) Flujos de revision.
    for (const r of await pagNextUrl(`${base}/reviews?limit=50`, token, 60)) {
      for (const q of [r.createdBy, r.approvedBy, r.nextActionBy])
        if (q && q.autodeskId && q.name) gente.set(q.autodeskId, q.name);
      flujos.push({
        p: pi, e: estadoFlujo(r.status),
        v: estadoVencimiento(r.currentStepDueDate, hoy),
        w: plantillas.get(r.workflowId) || (r.workflowId ? '(plantilla ' +
             String(r.workflowId).slice(0, 8) + ')' : '(sin plantilla)'),
        o: (r.createdBy && (r.createdBy.name || r.createdBy.autodeskId)) || '',
        a: (r.nextActionBy && (r.nextActionBy.name || r.nextActionBy.autodeskId)) || '',
        f: String(r.createdAt || '').slice(0, 10),
        n: r.name || '', s: r.sequenceId || '',
      });
    }
    /*
     * v1.113: LA GENTE DEL PROYECTO. Las incidencias traen el autodeskId en
     * createdBy y assignedTo, no el nombre: por eso el desplegable mezclaba
     * nombres (que venian de los flujos) con ids (que venian de las
     * incidencias) y elegir una persona no devolvia nada. genteDelProyecto ya
     * existia para el panel de incidencias — se reusa aqui, con su cache.
     */
    const quien = {};
    let gN = null;   // v1.412
    const deMano = {};   // v1.412: codigo -> el nombre puesto a mano con el que se leyo (el portal lo cambia al instante si se corrige despues)
    try {
      const g = await genteDelProyecto(p.id, pid, token);
      for (const u of (g.usuarios || [])) if (u.id) quien[String(u.id)] = u.nombre;
      for (const e of (g.empresas || [])) if (e.id) quien[String(e.id)] = e.nombre;
      for (const r of (g.roles || [])) {
        for (const id of (r.ids || [])) if (id) quien[String(id)] = r.nombre;
        if (r.id) quien[String(r.id)] = r.nombre;
      }
      // v1.412: quien ya no es miembro del proyecto ("Nombre (eliminado)"), las empresas y funciones que solo se conocen
      // por su numero y los nombres que puso el administrador: solo llenan huecos (nunca pisan lo de arriba)
      for (const r of (g.retirados || [])) if (r.id && !quien[String(r.id)]) quien[String(r.id)] = r.etiqueta || r.nombre;
      for (const x of (g.grupos || [])) if (x.id && !quien[String(x.id)]) quien[String(x.id)] = x.nombre;
      for (const [k, v] of Object.entries(g.manuales || {})) if (k && v && !quien[k]) { quien[k] = v; deMano[k] = v; }
      gN = g;
    } catch (e) {}

    // 3) Atributos personalizados del proyecto: de ahi sale la CRITICIDAD.
    const defsAttr = {}, opcAttr = {};
    try {
      const d = await apsFetch(
        `${ISSUES(pid)}/issue-attribute-definitions?limit=200`, token, { fondo: true });
      for (const a of (d.results || [])) {
        defsAttr[a.id] = a.title || a.name || '';
        const ops = (a.metadata && a.metadata.list && a.metadata.list.options) || [];
        for (const o of ops)
          opcAttr[String(o.id)] = String(o.value != null ? o.value : (o.title || ''));
      }
    } catch (e) {}
    // 4) Plantillas de incidencias: el subtipo y su especialidad.
    const plan = new Map();
    try {
      const d = await apsFetch(
        `${ISSUES(pid)}/issue-types?include=subtypes&limit=100`, token, { fondo: true });
      for (const t of (d.results || []))
        for (const s of (t.subtypes || []))
          plan.set(s.id, { tipo: t.title || '', sub: s.title || '' });
    } catch (e) {}
    // 5) Incidencias. v1.278: pagina a pagina con reintentos; se compara con el
    // TOTAL que declara Autodesk y, si falta algo, se dice (nunca en silencio).
    // v1.411: cada incidencia UNA vez (por su id: si la lista se mueve mientras se lee -se crean, cierran o suprimen
    // incidencias-, una pagina puede repetir la ultima de la anterior) y, al terminar, la VERIFICACION con Forma: cuantas
    // hay en cada estado en ese momento; el estado que no cuadra se vuelve a leer y se corrige incidencia por incidencia.
    const filaInc = (i) => {
      const c = plan.get(i.issueSubtypeId) || {};
      return {
        p: pi, e: estadoIncidencia(i.status),
        v: estadoVencimiento(i.dueDate, hoy),
        c: c.sub || '(sin plantilla)', t: c.tipo || '(sin tipo)',
        o: quien[String(i.createdBy || '')] || i.createdBy || '',
        a: quien[String(i.assignedTo || '')] || i.assignedTo || '',
        f: String(i.createdAt || '').slice(0, 10),
        n: i.displayId || '', ti: i.title || '',
        // v1.111: la descripcion, para el cuadro "Descripcion de las
        // incidencias". Recortada: con miles de filas, el JSON manda.
        d: String(descLimpia(i.description) || '').slice(0, 400),
        // v1.112: la criticidad de verdad y la fecha de vencimiento cruda.
        /*
         * v1.115: cada nube usa los suyos. ANIN llena "Criticidad";
         * GHEMET usa "Impacto", "RIBA" y "Disciplina". Se leen los cuatro
         * y el tablero ensena solo los que tengan datos.
         */
        cr: criticidadDe(i.customAttributes, defsAttr, opcAttr),
        im: atributoDe(i.customAttributes, defsAttr, opcAttr, /impacto|impact/i),
        ri: atributoDe(i.customAttributes, defsAttr, opcAttr, /\briba\b/i),
        di: atributoDe(i.customAttributes, defsAttr, opcAttr, /disciplin/i),
        fv: String(i.dueDate || '').slice(0, 10),
        // v1.257: la fecha de CIERRE y el DOCUMENTO vinculado (si ACC
        // los trae), para la linea de tiempo de incidencias por doc.
        fc: String(i.closedAt || i.closedDate || '').slice(0, 10),
        // v1.290: la ultima actualizacion de la incidencia y la CLAVE del archivo
        // vinculado (su linaje), para saber en que carpeta esta.
        fu: String(i.updatedAt || '').slice(0, 10),
        du: (() => { try {
          const ld = (i.linkedDocuments || [])[0];
          return String((ld && ld.urn) || '').replace(/\?.*$/, '').split(':').pop().replace(/^vf\./, '').slice(0, 80);
        } catch (e2) { return ''; } })(),
        doc: (() => { try {
          const ld = (i.linkedDocuments || [])[0];
          return String((ld && (ld.details && ld.details.viewable && ld.details.viewable.name)) ||
                        (ld && ld.title) || '').slice(0, 80);
        } catch (e2) { return ''; } })(),
        ...chinchetaCorta(i),   // v1.408: el elemento y el punto de la chincheta (para "Relacion de incidencias")
      };
    };
    const porId = new Map(), estDe = new Map();   // id -> posicion en incid; id -> estado de Forma (draft, open...)
    let repetidas = 0;
    const sinQuien = new Set();   // v1.412: los codigos (createdBy / assignedTo) que la gente del proyecto no identifica
    const pone = (i) => {
      if (!i || !i.id) return;
      if (i.deleted || i.deletedAt) { quita(i.id); return; }   // (las suprimidas no cuentan, como en Forma)
      for (const c of [i.createdBy, i.assignedTo]) if (c && !quien[String(c)]) sinQuien.add(String(c));
      const f = filaInc(i);
      if (porId.has(i.id)) incid[porId.get(i.id)] = f; else { porId.set(i.id, incid.length); incid.push(f); }
      estDe.set(i.id, String(i.status || '').toLowerCase());
    };
    const quita = (id) => { if (!porId.has(id)) return; incid[porId.get(id)] = null; porId.delete(id); estDe.delete(id); };
    let incTotal = null, incRecibidas = 0, incHuecos = 0;
    try {
      for (let off = 0; off < 200000; off += 100) {
        let d;
        try {
          d = await paginaIssues(`${ISSUES(pid)}/issues?limit=100&offset=${off}&sortBy=-createdAt`, token, job.sid);
        } catch (ePag) {
          // Una pagina que no sale ni con reintentos: se salta, se cuenta y se sigue.
          incHuecos++;
          if (job.errores.length < 8) job.errores.push(p.nombre.slice(0, 60) + ' (incidencias, desde la ' + (off + 1) + ') -> ' + (ePag.message || ePag));
          if (incTotal != null && off + 100 < incTotal) continue;
          break;
        }
        if (incTotal == null && d.pagination && d.pagination.totalResults != null) incTotal = +d.pagination.totalResults;
        const r = d.results || [];
        incRecibidas += r.length;
        job.incLeidas = (job.incLeidas || 0) + r.length;           // v1.285: avance visible
        if (incTotal != null) job.incTotal = Math.max(job.incTotal || 0, incTotal);
        for (const i of r) { if (i && porId.has(i.id)) repetidas++; pone(i); }
        if (r.length < 100) break;
      }
    } catch (e) {
      if (job.errores.length < 8)
        job.errores.push(p.nombre.slice(0, 60) + ' (incidencias) -> ' + (e.message || e));
    }
    // ---- v1.411: la verificacion con Forma (cuantas hay en cada estado AHORA) ----
    try { if (!incHuecos) p.verif = await verificaIncidencias({ pid, token, sid: job.sid, estDe, porId, incid, pone, quita, repetidas }); }
    catch (e) { p.verif = { cuando: new Date().toISOString(), error: sinTokens(e.message || String(e)) }; }
    if (p.verif && !p.verif.error && p.verif.total != null) incTotal = p.verif.total;   // (el total de Forma al terminar: lo suprimido mientras tanto no cuenta)
    incRecibidas = Math.max(incRecibidas, porId.size);
    p.incTotal = incTotal;
    p.incRecibidas = incRecibidas;
    p.incCompleto = !incHuecos && (incTotal == null || porId.size >= incTotal || !!(p.verif && p.verif.cuadra));   // v1.411: las DISTINTAS (sin repetidas)
    p._nom = { sinQuien, deMano, etiquetas: new Set(((gN && gN.retirados) || []).map(r => r.etiqueta || r.nombre)), avisos: (gN && gN.avisosNombres) || ['no se pudo leer la gente del proyecto'] };   // v1.412
    job.hechos++;
  };

  let sig = 0;
  const trabajador = async () => {
    while (sig < proys.length) {
      const i = sig++;
      try { if (!(job && job.soloDocs)) await unoSolo(proys[i], i); }   // v1.334: "solo documentacion" no lee flujos ni incidencias
      catch (e) {
        job.hechos++;
        if (job.errores.length < 8)
          job.errores.push(proys[i].nombre.slice(0, 60) + ' -> ' + (e.message || e));
      }
    }
  };
  // v1.110: DOS proyectos a la vez, no cuatro. Con la cuota de Autodesk de
  // por medio, correr mas no acelera: solo provoca 429 y esperas mas largas.
  await Promise.all([0, 1].map(trabajador));

  // Los ids de las incidencias se traducen con los nombres que dieron los
  // flujos: sale gratis y evita pedir la lista de gente de cada proyecto.
  const incidVivas = incid.filter(Boolean);   // v1.411: (sin las que se quitaron al verificar: suprimidas mientras se leia)
  for (const x of incidVivas) {
    x.o = gente.get(x.o) || x.o;
    x.a = gente.get(x.a) || x.a;
  }
  // v1.412: por proyecto, cuantas personas que ya no son miembros salen con su nombre ("(eliminado)") y que codigos quedan
  // sin nombre (Autodesk no dice a quien corresponden): el portal lo dice y el administrador les puede poner nombre
  const usoNom = new Map();
  for (const x of incidVivas) {
    const q = proys[x.p]; if (!q || !q._nom) continue;
    let u = usoNom.get(x.p); if (!u) usoNom.set(x.p, u = { ret: new Set(), sin: new Set() });
    for (const v of [x.o, x.a]) { if (!v) continue; if (q._nom.etiquetas.has(v)) u.ret.add(v); else if (q._nom.sinQuien.has(v)) u.sin.add(v); }
  }
  proys.forEach((q, i) => {
    if (!q || !q._nom) return;
    const u = usoNom.get(i) || { ret: new Set(), sin: new Set() };
    q.nombres = { retirados: u.ret.size, sinNombre: [...u.sin].sort().slice(0, 60), sinNombreTotal: u.sin.size, manuales: q._nom.deMano, avisos: q._nom.avisos.slice(0, 4) };
    delete q._nom;
  });
  // v1.294: el momento exacto en que se leyeron las incidencias (corte del reporte)
  return { proys, flujos, incid: incidVivas, errores: job.errores, hoy, corte: new Date().toISOString(), nubes: hubs.length };
}

app.post('/api/docforma/:hub/portafolio', requireAuth, async (req, res) => {
  try {
    const hub = req.params.hub;
    const elegidos = Array.isArray(req.body && req.body.proyectos) ? req.body.proyectos : [];
    const LLAVE = elegidos.length ? elegidos.slice().sort().join('|') : '*';
    const cache = portafolioCache.get(LLAVE);
    if (cache && Date.now() - cache.t < 10 * 60 * 1000 && !req.query.fresco) {
      const id = 'pcache-' + cache.t;
      portafolios.set(id, { estado: 'listo', datos: cache.datos, t: Date.now(),
                            proyectos: cache.datos.proys.length,
                            hechos: cache.datos.proys.length });
      return res.json({ trabajo: id, cacheado: true });
    }
    for (const [k, j] of portafolios)
      if (Date.now() - j.t > 30 * 60 * 1000) portafolios.delete(k);
    const id = 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
    const job = { estado: 'andando', proyectos: 0, hechos: 0, errores: [], t: Date.now(),
                  sid: req.session.sid };    // v1.278: para usar el token mas reciente en cargas largas
    portafolios.set(id, job);
    censaPortafolio(req.session.token, hub, job, elegidos)
      .then((datos) => {
        job.estado = 'listo'; job.datos = datos;
        // v1.278: un tablero INCOMPLETO no se guarda: el siguiente intento vuelve a leer.
        if ((datos.proys || []).every(p => p.incCompleto !== false)) portafolioCache.set(LLAVE, { t: Date.now(), datos });
        else portafolioCache.delete(LLAVE);
      })
      .catch((e) => { job.estado = 'error'; job.error = e.message || String(e); });
    res.json({ trabajo: id });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/docforma/portafolio/:id', requireAuth, (req, res) => {
  const j = portafolios.get(req.params.id);
  if (!j) return res.status(404).json({ error: 'ese tablero caduco; vuelve a pedirlo' });
  if (j.estado !== 'listo')
    return res.json({ estado: j.estado, proyectos: j.proyectos, hechos: j.hechos,
                      nubes: j.nubes, error: j.error, errores: j.errores,
                      incLeidas: j.incLeidas || 0, incTotal: j.incTotal || null });   // v1.285
  res.json(Object.assign({ estado: 'listo' }, j.datos));
});

app.get('/api/docforma/:hub/:project/sonda', requireAuth, async (req, res) => {
  try {
    /*
     * v1.107: la sonda ya NO recorre los 182 flujos (era lenta y solo repetia
     * el resultado). Hace un CRUDO TRIPLE sobre el PRIMER flujo —el detalle,
     * sus versiones y sus documentos— y devuelve la respuesta literal de
     * Autodesk. Con eso se ve, sin adivinar, con que forma viajan los
     * estados en este tenant.
     */
    const pid = String(req.params.project).replace(/^b\./, '');
    const base = `${API_BASE}/construction/reviews/v1/projects/${pid}`;
    const token = req.session.token;
    const crudo = async (url) => {
      try {
        const r = await fetch(url, { headers: { Authorization: 'Bearer ' + token } });
        const t = await r.text().catch(() => '');
        return { url: url.replace(API_BASE, ''), status: r.status,
                 // v1.125: 1400 cortaba /progress a la mitad; con 6000 se ve entero.
                 texto: t, corto: String(t).slice(0, 6000) };
      } catch (e) {
        return { url: url.replace(API_BASE, ''), status: 0,
                 texto: '', corto: String((e && e.message) || e) };
      }
    };
    const pasos = [];
    const lista = await crudo(`${base}/reviews?limit=12`);
    pasos.push(lista);
    let id = '', idCerrado = '', flujos = 0;
    try {
      const j = JSON.parse(lista.texto);
      const arr = j.results || j.data || [];
      flujos = (j.pagination && (j.pagination.totalResults != null
                ? j.pagination.totalResults : j.pagination.total)) || arr.length;
      if (arr[0]) id = arr[0].id;
      // v1.128: los que fallaban en Huanuco eran los CERRADOS — la sonda
      // prueba tambien el progreso del primer flujo cerrado de la lista.
      const c = arr.find(r => r && String(r.status).toUpperCase() === 'CLOSED' && r.id !== id);
      if (c) idCerrado = c.id;
    } catch (e) {}
    if (id) {
      pasos.push(await crudo(`${base}/reviews/${id}`));
      const pv = await crudo(`${base}/reviews/${id}/versions?limit=3`);
      pasos.push(pv);
      // v1.123: /documents no existe (404 en el crudo de Sechura); el cuarto
      // paso ahora es /workflowreview, que SI figura en la referencia oficial
      // — por si la ronda apareciera algun dia colgada del flujo de trabajo.
      pasos.push(await crudo(`${base}/reviews/${id}/workflowreview`));
      // v1.124: y /progress — que resulto traer SOLO la ronda vigente.
      pasos.push(await crudo(`${base}/reviews/${id}/progress`));
      // v1.125: /workflow (el nombre nuevo del workflowreview retirado) y los
      // REGISTROS DE APROBACION de la primera version, el candidato que SI es
      // historico. Se prueban ambas formas de la ruta: la que responda 200 es
      // la de este tenant.
      pasos.push(await crudo(`${base}/reviews/${id}/workflow`));
      const mu = /"urn":"([^"]+)"/.exec(pv.texto || '');
      if (mu) {
        const u = encodeURIComponent(mu[1]);
        pasos.push(await crudo(`${base}/versions/${u}/approval-statuses`));
        pasos.push(await crudo(`${base}/approval-statuses?fileVersionUrn=${u}`));
      }
      if (idCerrado) {
        pasos.push(await crudo(`${base}/reviews/${idCerrado}/progress`));
        pasos.push(await crudo(`${base}/reviews/${idCerrado}/workflow`));
      }
    }
    res.json({ flujos: flujos, flujo: id,
               pasos: pasos.map(p => ({ url: p.url, status: p.status, cuerpo: p.corto })) });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/docforma/censo/:id', requireAuth, (req, res) => {
  const j = censosForma.get(req.params.id);
  if (!j) return res.status(404).json({ error: 'ese censo caduco; vuelve a pedirlo' });
  if (j.estado !== 'listo') {
    // v1.120: lo hecho MAS lo que esta corriendo ahora mismo (job.vivos),
    // para que el avance se mueva DURANTE cada proyecto, no solo al acabarlo.
    let carpetas = j.carpetas || 0, archivos = j.archivos || 0,
        pendientes = j.pendientes || 0, fase = j.fase || '',
        revLeidos = j.revLeidos || 0;
    if (j.vivos) for (const s of j.vivos) {
      carpetas += s.carpetas || 0;
      archivos += s.archivos || 0;
      pendientes += s.pendientes || 0;
      revLeidos += s.revLeidos || 0;
      if (s.fase) fase = s.fase;
    }
    return res.json({ estado: j.estado, carpetas, archivos, pendientes,
                      fase, revLeidos,
                      nubes: j.nubes || 0, proyectos: j.proyectos || 0,
                      hechos: j.hechos || 0,
                      error: j.error, errores: j.errores });
  }
  res.json({ estado: 'listo', carpetas: j.carpetas, recorte: !!j.recorte, cacheado: String(req.params.id || '').startsWith('dcache-'),   // v1.318: para decir de cuando es el censo
             pendientes: j.cola ? j.cola.length : 0,
             rev: j.rev, docEst: j.docEst || null, muestraTip: j.muestraTip || '',
             proys: j.proys || null, nubes: j.nubes || 0,
             revisiones: j.revisiones || [],
             rondasN: j.rondasN || null,
             // v1.313: todas las carpetas (tambien vacias) y las que no se pudieron leer
             carpetasLista: j.carpetasLista || (j.carpetasRutas || []).map(r => ({ p: 0, ruta: r })),
             noLeidas: j.noLeidas || [], incompleto: !!j.incompleto,
             errores: j.errores, filas: j.filas });
});

app.post('/api/docforma/censo/:id/continuar', requireAuth, (req, res) => {
  const j = censosForma.get(req.params.id);
  if (!j) return res.status(404).json({ error: 'ese censo caduco; pide uno nuevo' });
  if (j.estado === 'andando') return res.json({ trabajo: req.params.id });
  if (!j.cola || !j.cola.length)
    return res.status(400).json({ error: 'ese censo no dejo carpetas pendientes' });
  const cola = j.cola;
  j.cola = null;
  j.recorte = false;
  j.estado = 'andando';
  j.t = Date.now();
  const filas = j.acum || j.filas || [];
  j.acum = filas;
  (async () => {
    try {
      await recorreCola(req.session.token, j.project, j, cola, filas);
      try {
        const pidLimpio = String(j.project).replace(/^b\./, '');
        const { mapa, lista: revLista } = await revisionesDeProyecto(req.session.token, pidLimpio, false, j);
        j.revisiones = revLista || [];
        for (const f of filas) {
          const r = f.tipUrn && mapa[claveDeUrn(f.tipUrn)];
          if (r) {
            f.estado = r.estado;
            f.estadoFuente = 'reviews.approveStatus';
            f.fechaEstado = r.fecha;
            f.codigo = r.codigo || '';
            f.flujo = r.revNombre || r.revision || '';
            f.flujoId = r.revSeq ? ('#' + r.revSeq) : (r.revId ? String(r.revId).slice(0, 8) : '');
            f.revAb = !!r.abierta;   // v1.148
            f.revV = r.ver || 0;     // v1.148
          }
        }
        const intento = (docRevIntentos.get(pidLimpio) || [])[0];
        j.rev = { flujos: intento ? intento.revisiones : 0,
                  conEstado: filas.reduce((s, f) => s + (f.estado ? 1 : 0), 0),
                  sinLeer: intento ? (intento.sinLeer || 0) : 0,
                  pasos: intento ? intento.pasos.slice(0, 3) : [] };
        // v1.148: el mismo cruce con el archivo que en el censo completo.
        await cruzaDocs(req.session.token, pidLimpio, filas, j);
        j.rev.conEstado = filas.reduce((s, f) => s + (f.estado ? 1 : 0), 0);
      } catch (e) { j.rev = { flujos: 0, conEstado: 0, nota: e.message || String(e) }; }
      filas.sort((a, b) => String(b.fUlt).localeCompare(String(a.fUlt)));
      j.estado = 'listo';
      j.filas = filas;
      j.archivos = filas.length;
      censoCache.set(j.pid, { t: Date.now(), filas: filas, carpetas: j.carpetas,
                              revs: j.revisiones || [], urnPorRuta: j.urnPorRuta || {} });
      try { guardaResumenArchivos(j.pid, resumenArchivos(filas, j.carpetas, 'censo')); } catch (e) {}   // v1.282
      try { desgloseReciente.set(j.pid, desgloseCarpetas(filas, j.urnPorRuta)); } catch (e) {}   // v1.284
    } catch (e) { j.estado = 'error'; j.error = e.message || String(e); }
  })();
  res.json({ trabajo: req.params.id });
});

app.get('/api/docforma/:hub/:project/linea', requireAuth, async (req, res) => {
  try {
    const { project } = req.params;
    const folder = req.query.folder;
    if (!folder) return res.status(400).json({ error: 'falta la carpeta' });
    const filas = await apsFetchAll(
      `${API_BASE}/data/v1/projects/${project}/folders/${encodeURIComponent(folder)}/contents`,
      req.session.token);
    const docs = filas.filter(d => d.type !== 'folders').slice(0, 80);
    const pid = String(project).replace(/^b\./, '');
    const rv = await revisionesDeProyecto(req.session.token, pid).catch(() => null);
    const mapa = (rv && rv.mapa) || {};
    const entradas = [];
    for (const d of docs) {
      let vers = [];
      try {
        vers = await apsFetchAll(
          `${API_BASE}/data/v1/projects/${project}/items/${encodeURIComponent(d.id)}/versions`,
          req.session.token);
      } catch (e) { vers = []; }
      for (const v of vers.slice(0, 30)) {
        const at = v.attributes || {};
        const rev = mapa[claveDeUrn(v.id)] || null;
        entradas.push({
          doc: at.displayName || at.name || '',
          version: at.versionNumber || 0,
          fecha: at.createTime || at.lastModifiedTime || '',
          quien: at.createUserName || at.lastModifiedUserName || '',
          estado: rev ? rev.estado : '-',
          fechaEstado: rev ? rev.fecha : '',
          revision: rev ? rev.revision : '',
        });
      }
    }
    entradas.sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)));
    res.json({ entradas, documentos: docs.length });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

/* ============================ INTELIGENCIA ASISTIDA ======================== */
const PROMPT_IA =
  'Eres el asistente del Visor BIM ANIN (Autoridad Nacional de Infraestructura, Peru). ' +
  'Respondes SIEMPRE en espanol, con precision tecnica y sin relleno. ' +
  'Tu especialidad: BIM y gestion de proyectos de infraestructura publica peruana. ' +
  'Prioriza y cita la normativa peruana cuando aplique: Guia Nacional BIM (MEF), ' +
  'D.S. 289-2019-EF y D.S. 108-2021-EF (Plan BIM Peru), NTP-ISO 19650-1 y 19650-2, ' +
  'Reglamento Nacional de Edificaciones (RNE) y el marco de Invierte.pe. ' +
  'Si la pregunta depende de datos actuales o de un articulo concreto, BUSCA EN INTERNET ' +
  'antes de responder y cita la fuente con su enlace. ' +
  'Nunca inventes numeros de norma ni articulos: si no estas seguro, dilo y busca. ' +
  'Usa el contexto del visor cuando pregunten por el modelo o el proyecto.';

/*
 * v1.184 — "INFORMACION DE DOCUMENTO": la IA responde SOLO con el documento.
 * El cliente extrae el texto por paginas (pdf.js vendorizado; Excel con el
 * SheetJS de siempre) y lo manda aqui. La regla de la casa vale doble para
 * la IA: responder SOLO de lo enviado y CITAR SIEMPRE de donde salio
 * —"(p. 12)" o la hoja—; sin cita no hay afirmacion. Misma clave y misma
 * disciplina que /api/ia/consulta.
 */
/*
 * v1.188 — LOS "CEREBROS" ELEGIBLES (a pedido: el patron del asistente de
 * Erick, aqui). La ruta habla con el proveedor que digan las variables:
 *
 *   GEMINI_API_KEY     Google AI Studio, capa gratuita generosa (el titular
 *                      para documentos grandes: contexto enorme).
 *   GROQ_API_KEY       Groq, gratis y rapidisimo, PERO con tope de tokens
 *                      por minuto: solo para documentos chicos (se recorta
 *                      a su medida y se avisa).
 *   ANTHROPIC_API_KEY  Anthropic (pago, con caching): la opcion de calidad
 *                      cuando haya presupuesto.
 *
 * IA_PROVEEDOR fuerza uno ('gemini', 'groq', 'anthropic'); sin ella, el
 * orden es gemini -> groq -> anthropic (lo gratis primero). OJO
 * institucional: las capas GRATUITAS pueden usar lo enviado para entrenar
 * sus modelos; para marcha blanca esta bien, para documentos contractuales
 * sensibles conviene la capa de pago del proveedor que sea.
 */
function iaProveedor(env) {
  const pedido = String(env.IA_PROVEEDOR || '').trim().toLowerCase();
  const hay = {
    gemini: !!(env.GEMINI_API_KEY || '').trim(),
    groq: !!(env.GROQ_API_KEY || '').trim(),
    anthropic: !!(env.ANTHROPIC_API_KEY || '').trim(),
  };
  if (pedido && hay[pedido]) return pedido;
  if (pedido && !hay[pedido]) return '';            // pedido sin clave: que se note
  for (const p of ['gemini', 'groq', 'anthropic']) if (hay[p]) return p;
  return '';
}

/** Los topes de texto por proveedor: Groq gratis muerde a 8k tokens/min. */
const IA_TOPES = { gemini: 350000, anthropic: 350000, groq: 24000 };

/*
 * v1.192 — EL CUERPO CON LOS NUMEROS REALES (correccion de raiz). Desde la
 * v1.187 una pregunta viaja solo con las paginas RELEVANTES; pero el
 * encabezado de cada pagina se numeraba con la POSICION EN EL ENVIO (1, 2,
 * 3...) en vez del numero real. Con el documento entero daba igual; con un
 * subconjunto, el modelo veia "PAGINA 1 a 30", concluia que el documento
 * tenia 30 paginas y citaba numeros falsos. Ahora el encabezado lleva el
 * rotulo REAL de cada pagina, siempre. Pura, y probada con subconjuntos.
 */
function iaCuerpo(paginas, unidad, tope) {
  const rot = unidad === 'hoja' ? 'HOJA' : 'PAGINA';
  let cuerpo = '', corte = 0;
  for (let i = 0; i < (paginas || []).length; i++) {
    const nom = unidad === 'hoja' ? '"' + paginas[i].rotulo + '"'
                                  : (paginas[i].rotulo || (i + 1));
    const trozo = '\n\n=== ' + rot + ' ' + nom + ' ===\n' +
                  String(paginas[i].texto || '').slice(0, 12000);
    if (cuerpo.length + trozo.length > (tope || 350000)) { corte = i + 1; break; }
    cuerpo += trozo;
  }
  return { cuerpo, corte };
}

/** Mensajes estilo Anthropic -> contents de Gemini. Pura. */
function iaGeminiContents(messages) {
  return (messages || []).map(m => ({
    role: m.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: Array.isArray(m.content)
      ? m.content.map(c => c.text || '').join('\n') : String(m.content || '') }],
  }));
}

/** El modelo exacto que se usara con cada proveedor (para decirlo). Pura. */
function iaModeloDe(prov, env) {
  if (prov === 'anthropic') return (env.IA_MODELO || 'claude-haiku-4-5-20251001').trim();
  if (prov === 'gemini') return (env.GEMINI_MODELO || 'gemini-3.8-flash').trim();
  if (prov === 'groq') return (env.GROQ_MODELO || 'openai/gpt-oss-120b').trim();
  return '';
}

/* v1.221: iaLlama conserva su firma de siempre y delega; iaLlamaCon acepta ademas
 * un modelo pedido (el asistente puede usar uno mas potente). Sin el, lo de siempre. */
async function iaLlama(prov, system, messages) {
  return iaLlamaCon(prov, system, messages);
}

/*
 * v1.233 — La API de Anthropic exige que el historial EMPIECE en "user" y que
 * los roles ALTERNEN. Nuestro recorte de 16 mensajes puede dejar un historial
 * que arranca en "assistant" o con dos "user" seguidos (la pregunta + el
 * "RESULTADO DE LA CONSULTA"): Gemini y Groq lo toleran, Claude lo rechaza
 * con 400 — y el relevo hacia Claude moria justo cuando mas se le necesitaba.
 * Pura: junta los consecutivos del mismo rol y descarta lo que preceda al
 * primer "user".
 */
function iaMensajesAnthropic(messages) {
  const out = [];
  for (const m of messages || []) {
    if (!m || !m.content) continue;
    if (!out.length && m.role !== 'user') continue;      // debe empezar en user
    const ult = out[out.length - 1];
    if (ult && ult.role === m.role) ult.content += '\n\n' + m.content;
    else out.push({ role: m.role, content: String(m.content) });
  }
  return out.length ? out : [{ role: 'user', content: '(sin pregunta)' }];
}

async function iaLlamaCon(prov, system, messages, modeloPedido) {
  // v1.265: `system` puede venir en dos bloques { fijo, variable }: Claude
  // guarda el fijo en CACHE (instrucciones + mapa + lecciones: iguales en cada
  // pregunta) y lo cobra al 10%; Gemini y Groq lo reciben unido, como siempre.
  const sysFijo = (system && typeof system === 'object') ? String(system.fijo || '') : '';
  const sysVar = (system && typeof system === 'object') ? String(system.variable || '') : '';
  const sysTexto = (system && typeof system === 'object') ? (sysFijo + sysVar) : String(system || '');
  if (prov === 'anthropic') {
    // v1.222: con el tope del mes alcanzado, Claude no se llama (responde la capa gratuita).
    if (iaTopeAlcanzado()) throw new Error('Anthropic: tope mensual del visor alcanzado (US$ ' + iaTopeMensual() + ')');
    // v1.265: el bloque fijo, marcado para la CACHE de Claude (si es lo bastante largo para que exista).
    system = (sysFijo && sysFijo.length > 4000)
      ? [{ type: 'text', text: sysFijo, cache_control: { type: 'ephemeral' } }].concat(sysVar ? [{ type: 'text', text: sysVar }] : [])
      : sysTexto;
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      // v1.236: una clave SIN workspace asignado exige la cabecera
      // anthropic-workspace-id (el error exacto de la prueba-cerebro de Erick).
      // Con ANTHROPIC_WORKSPACE_ID puesta en Render, viaja; una clave ya
      // asignada a un workspace no la necesita y nada cambia.
      headers: Object.assign(
        { 'x-api-key': process.env.ANTHROPIC_API_KEY,
          'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
        (process.env.ANTHROPIC_WORKSPACE_ID || '').trim()
          ? { 'anthropic-workspace-id': process.env.ANTHROPIC_WORKSPACE_ID.trim() } : {}),
      body: JSON.stringify({
        model: (modeloPedido || iaModeloDe('anthropic', process.env)),
        max_tokens: 1500, system, messages: iaMensajesAnthropic(messages) }),
    });
    const j = await r.json().catch(() => null);
    if (!r.ok) throw new Error('Anthropic: ' +
      String((j && j.error && j.error.message) || ('HTTP ' + r.status)).slice(0, 300));
    try { iaAnotaConsumo(modeloPedido || iaModeloDe('anthropic', process.env), j && j.usage); } catch (e) {}   // v1.222
    return ((j && j.content) || []).filter(x => x.type === 'text').map(x => x.text).join('\n').trim();
  }
  if (prov === 'gemini') {
    const modelo = (modeloPedido || iaModeloDe('gemini', process.env));
    const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' +
      encodeURIComponent(modelo) + ':generateContent?key=' +
      encodeURIComponent(process.env.GEMINI_API_KEY.trim()), {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: sysTexto }] },
        contents: iaGeminiContents(messages),
        generationConfig: { maxOutputTokens: 1500 },
      }),
    });
    const j = await r.json().catch(() => null);
    if (!r.ok) {
      const m2 = String((j && j.error && j.error.message) || ('HTTP ' + r.status)).slice(0, 300);
      // v1.195: el consejo depende del error — cuota agotada no se arregla
      // cambiando el nombre del modelo, y viceversa.
      const pista = /quota|resource.?exhausted|rate/i.test(m2)
        ? ' \u2014 cuota gratuita agotada (del minuto o del dia): espera, o pon en ' +
          'GEMINI_MODELO un flash ESTABLE (no preview), que trae cuota gratuita real.'
        : /not.?found|does not exist|NOT_FOUND|unsupported/i.test(m2)
          ? ' \u2014 el modelo no existe en tu cuenta: ajusta GEMINI_MODELO en Render.'
          : '';
      throw new Error('Gemini (' + modelo + '): ' + m2 + pista);
    }
    const cand = j && j.candidates && j.candidates[0];
    return ((cand && cand.content && cand.content.parts) || [])
      .map(p => p.text || '').join('\n').trim();
  }
  if (prov === 'groq') {
    const modelo = (modeloPedido || iaModeloDe('groq', process.env));
    const msjs = [{ role: 'system', content: sysTexto }].concat((messages || []).map(m => ({
      role: m.role, content: Array.isArray(m.content)
        ? m.content.map(c => c.text || '').join('\n') : String(m.content || '') })));
    const r = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: { authorization: 'Bearer ' + process.env.GROQ_API_KEY.trim(),
                 'content-type': 'application/json' },
      body: JSON.stringify({ model: modelo, max_tokens: 1500, messages: msjs }),
    });
    const j = await r.json().catch(() => null);
    if (!r.ok) throw new Error('Groq (' + modelo + '): ' +
      String((j && j.error && j.error.message) || ('HTTP ' + r.status)).slice(0, 300) +
      ' \u2014 la capa gratuita tiene tope por minuto; con documentos grandes usa Gemini.');
    return String((j && j.choices && j.choices[0] && j.choices[0].message &&
      j.choices[0].message.content) || '').trim();
  }
  throw new Error('proveedor desconocido: ' + prov);
}

app.post('/api/ia/documento', requireAuth, async (req, res) => {
  if (req.session && req.session.visitante) return res.status(403).json({ error: 'La informacion de documento no esta disponible para visitantes.' });   // v1.347
  try {
    const prov = iaProveedor(process.env);
    if (!prov) {
      return res.status(501).json({ error:
        'Sin cerebro configurado. En Render (Environment) anade UNA clave: ' +
        'GEMINI_API_KEY (gratis, aistudio.google.com), GROQ_API_KEY (gratis, ' +
        'console.groq.com) o ANTHROPIC_API_KEY (pago, console.anthropic.com). ' +
        'IA_PROVEEDOR elige cual manda si hay varias.' });
    }
    const b = req.body || {};
    const paginas = Array.isArray(b.paginas) ? b.paginas : [];
    if (!paginas.length) return res.status(400).json({ error: 'sin texto del documento' });
    const rot = b.unidad === 'hoja' ? 'HOJA' : 'PAGINA';
    const MODOS = {
      resumen: 'Haz un RESUMEN ejecutivo del documento en 6-10 lineas.',
      idea: 'Enuncia la IDEA PRINCIPAL del documento en 2-3 lineas y justifica con sus pasajes.',
      indice: 'Reconstruye el INDICE o estructura del documento: sus secciones en orden, cada una con donde empieza.',
      preguntas: 'Propon 6 CONSULTAS utiles que este documento puede responder (una por linea, ' +
                 'empezando cada una con "? "), pensadas para un revisor tecnico de ANIN.',
      // v1.221: la FICHA DE CONTENIDO, para saber de que trata un documento sin abrirlo.
      ficha: 'Haz la FICHA DE CONTENIDO del documento, para que un especialista sepa de que trata ' +
             'SIN ABRIRLO. Con estos apartados en negrita: **Que es** (tipo de documento y proposito, ' +
             '1-2 lineas); **De que trata** (el contenido en 6-10 lineas); **Estructura** (sus ' +
             'secciones principales, cada una con su pagina u hoja); **Datos clave** (proyecto, ' +
             'especialidad, fechas, montos, cantidades, responsables, normas citadas, conclusiones o ' +
             'acuerdos: SOLO lo que el documento traiga, cada dato con su pagina u hoja); **Util para** ' +
             '(que especialista o tarea lo necesita). Si el documento no trae algun apartado, dilo.',
    };
    const encargo = MODOS[b.modo] || ('Responde la consulta del usuario: ' + String(b.pregunta || '').slice(0, 2000));
    /*
     * v1.191 — REINTENTO Y RELEVO. "High demand" de Gemini no es cuota del
     * usuario: es saturacion pasajera del proveedor. Con cientos de usuarios
     * no se reintenta a mano: (1) un error PASAJERO (saturacion, 429/503) se
     * reintenta hasta 2 veces con pausa; (2) si el titular sigue caido y hay
     * OTRO cerebro con clave, el relevo responde y la respuesta lo dice.
     * Cada proveedor arma su propio cuerpo (su tope) — por eso el armado
     * paso a una funcion (arma) en vez de hacerse una sola vez.
     */
    // v1.192: el cliente dice el TOTAL real del documento (b.total); si lo
    // enviado es un subconjunto de paginas relevantes, el sistema se lo
    // explica al modelo para que NO concluya que el documento termina donde
    // termina la seleccion (el "documento truncado" fantasma de Erick).
    const total = parseInt(b.total, 10) || paginas.length;
    const arma = (p) => {
      const { cuerpo, corte } = iaCuerpo(paginas, b.unidad, IA_TOPES[p] || 350000);
      const system = 'Analista documental del visor BIM de ANIN. Respondes SIEMPRE en espanol. ' +
        'REGLAS INQUEBRANTABLES: (1) respondes SOLO con el contenido del documento adjunto; ' +
        'si algo no esta en el, dices "el documento no lo trae" y no lo inventas. ' +
        '(2) CADA afirmacion lleva su cita de origen entre parentesis, usando el NUMERO ' +
        'IMPRESO en el encabezado de cada ' + rot.toLowerCase() + ': ' +
        (b.unidad === 'hoja' ? '(hoja "NOMBRE")' : '(p. N)') + '. Sin cita no hay afirmacion. ' +
        '(3) Si el texto llega truncado, lo adviertes. ' +
        '(4) NUNCA afirmes que el documento esta truncado o incompleto salvo que un ' +
        'AVISO de este sistema lo diga aqui abajo; ignora cualquier mencion de truncado ' +
        'que venga del historial de conversacion.' +
        (total > paginas.length
          ? '\nOJO: se adjunta una SELECCION de ' + paginas.length + ' ' + rot.toLowerCase() +
            's relevantes de un documento de ' + total + '. Las no incluidas EXISTEN: nunca ' +
            'digas que el documento esta truncado o que termina donde termina la seleccion; ' +
            'si lo preguntado no esta en lo adjunto, di que la seleccion no lo trae y sugiere ' +
            'que paginas del indice consultar.'
          : '') +
        (corte ? '\nAVISO: el texto adjunto llego cortado en la ' + rot.toLowerCase() + ' ' + corte +
                 ' de ' + paginas.length + ' enviadas.' : '');
      const messages = [];
      for (const m of (Array.isArray(b.historial) ? b.historial.slice(-8) : []))
        if (m && m.texto) messages.push({ role: m.rol === 'asistente' ? 'assistant' : 'user',
                                          content: String(m.texto).slice(0, 4000) });
      messages.push({ role: 'user', content: [
        { type: 'text', text: 'DOCUMENTO: "' + String(b.nombre || '').slice(0, 200) + '"' + cuerpo,
          cache_control: { type: 'ephemeral' } },
        { type: 'text', text: 'ENCARGO: ' + encargo },
      ] });
      return { system, messages, corte };
    };
    const pausa = (ms) => new Promise((r) => setTimeout(r, ms));
    const cadena = [prov].concat(['gemini', 'groq', 'anthropic']
      .filter(p => p !== prov && iaProveedor({ ...process.env, IA_PROVEEDOR: p }) === p));
    // v1.195: si TODOS los cerebros fallan, el error los dice TODOS ("gemini:
    // cuota agotada · groq: rate limit..."): el relevo SI se intento, y asi
    // se ve — antes solo salia el primero y parecia que no habia relevo.
    let texto = '', usado = '', corteFinal = 0;
    const errores = [];
    for (const p of cadena) {
      const { system, messages, corte } = arma(p);
      let msgP = '';
      for (let intento = 1; intento <= 2 && !texto; intento++) {
        try { texto = await iaLlama(p, system, messages); usado = p; corteFinal = corte; }
        catch (e) {
          msgP = String(e.message || e);
          if (!/high demand|overloaded|temporar|try again|rate|quota|429|502|503/i.test(msgP)) break;
          if (intento < 2) await pausa(1500);
        }
      }
      if (texto) break;
      if (msgP) errores.push(msgP.slice(0, 220));
    }
    // v1.268: cerebros, modelos y cuotas son cosa del administrador.
    const esAdmDoc = !!(req.session && req.session.admin);
    if (!texto) return res.status(502).json({ error: esAdmDoc
      ? (errores.length > 1 ? 'Ningun cerebro pudo responder \u2014 ' : '') + (errores.join('  \u00b7  ') || 'sin respuesta')
      : 'No se pudo responder ahora. Intentalo de nuevo en un momento.' });
    // v1.190: se dice tambien el MODELO exacto (a pedido: saberlo sin deducir).
    res.json(Object.assign({ texto, truncado: corteFinal || 0 }, esAdmDoc ? {
               proveedor: usado, modelo: iaModeloDe(usado, process.env),
               aviso: usado !== prov
                 ? prov + ' estaba saturado: respondio el relevo (' + usado + ')' : '' } : {}));
  } catch (e) {
    res.status(500).json({ error: (req.session && req.session.admin) ? e.message : 'No se pudo responder ahora. Intentalo de nuevo en un momento.' });
  }
});

app.post('/api/ia/consulta', requireAuth, async (req, res) => {
  if (req.session && req.session.visitante) return res.status(403).json({ error: 'El asistente no esta disponible para visitantes.' });   // v1.347
  try {
    const clave = process.env.ANTHROPIC_API_KEY;
    if (!clave) {
      return res.status(501).json({ error:
        'Falta ANTHROPIC_API_KEY en Render (Environment). Crea una clave en ' +
        'console.anthropic.com, anadela como variable y redespliega: el visor ' +
        'la usa solo del lado del servidor.' });
    }
    const b = req.body || {};
    const historial = Array.isArray(b.historial) ? b.historial.slice(-12) : [];
    const messages = historial
      .filter(m => m && m.texto)
      .map(m => ({ role: m.rol === 'asistente' ? 'assistant' : 'user',
                   content: String(m.texto).slice(0, 6000) }));
    if (!messages.length) return res.status(400).json({ error: 'sin pregunta' });
    const system = PROMPT_IA +
      (b.contexto ? '\n\nContexto del visor ahora mismo: ' + String(b.contexto).slice(0, 800) : '');
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': clave, 'anthropic-version': '2023-06-01',
                 'content-type': 'application/json' },
      body: JSON.stringify({ model: 'claude-sonnet-4-6', max_tokens: 1500,
        system, messages,
        tools: [{ type: 'web_search_20250305', name: 'web_search' }] }),
    });
    const j = await r.json().catch(() => null);
    if (!r.ok) {
      const msg = (j && j.error && j.error.message) || ('HTTP ' + r.status);
      return res.status(502).json({ error: 'Anthropic respondio: ' + String(msg).slice(0, 300) });
    }
    const texto = ((j && j.content) || [])
      .filter(x => x.type === 'text').map(x => x.text).join('\n').trim();
    res.json({ texto: texto || '(respuesta vacia)' });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

/* v1.139: DIAGNOSTICO DE FRESCURA — la respuesta CRUDA de Autodesk para una
 * carpeta, sin mapear: URL exacta, hora de consulta, y por fila displayName
 * (nombre actual), name (nombre al crearse) y ultima modificacion. Es el
 * instrumento que zanja "el visor muestra distinto a ACC": si el crudo dice
 * lo mismo que el visor, la diferencia esta en el proyecto consultado (id a
 * la vista); si dijera otra cosa, el fallo seria nuestro y quedaria retratado. */
/*
 * v1.140: EL MAPEO, CORREGIDO CON LA EVIDENCIA DEL DIAGNOSTICO DE CAMPO.
 *
 * (1) CARPETAS: Autodesk devuelve DOS nombres y no siempre coinciden. La
 *     captura del crudo lo probo: displayName "02.04.04_CV" frente a name
 *     "02.04.04_ST", y ACC ensena _ST. Al renombrar en ACC se actualiza
 *     "name" y "displayName" queda congelado con el nombre de nacimiento.
 *     Pintabamos displayName: de ahi las carpetas "distintas a Forma".
 *     Ahora manda "name", y el nombre viejo viaja como alias (tooltip).
 *
 * (2) ARCHIVOS: la fecha del ITEM no es la del archivo vivo. El crudo daba
 *     2026-08-10 donde ACC ensena V2 del 2026-09-07: esa fecha vive en la
 *     VERSION TIP, que llega en el bloque "included" — y apsFetchAll lo
 *     tiraba. Ahora se lee la tip (fecha, autor, numero de version y
 *     derivatives para el urn), con el item como respaldo si no llega.
 *
 * Funcion PURA: la bateria la ejecuta con un fixture calcado de la captura.
 */
function mapaContenidos(data, incluidos) {
  const porId = new Map();
  const porItem = new Map();
  for (const inc of incluidos || []) {
    if (!inc || !inc.id) continue;
    porId.set(inc.id, inc);
    const itemId = inc.relationships && inc.relationships.item &&
                   inc.relationships.item.data && inc.relationships.item.data.id;
    if (itemId) {
      const prev = porItem.get(itemId);
      const nv = (inc.attributes && inc.attributes.versionNumber) || 0;
      const nprev = (prev && prev.attributes && prev.attributes.versionNumber) || -1;
      if (!prev || nv > nprev) porItem.set(itemId, inc);
    }
  }
  const urnDe = (nodo) => {
    const id = nodo && nodo.relationships && nodo.relationships.derivatives &&
               nodo.relationships.derivatives.data && nodo.relationships.derivatives.data.id;
    return id ? Buffer.from(id).toString('base64')
      .replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_') : null;
  };
  const items = (data || []).map(d => {
    const a = d.attributes || {};
    const esCarpeta = d.type === 'folders';
    if (esCarpeta) {
      const nombre = a.name || a.displayName || '';
      const alias = a.displayName && a.displayName !== nombre ? a.displayName : '';
      return { id: d.id, type: 'folder', name: nombre, alias,
        desc: (a.description || '').trim(), mod: a.lastModifiedTime || '',
        modPor: a.lastModifiedUserName || '', ext: '', urn: null, vers: 0 };
    }
    const tipId = d.relationships && d.relationships.tip &&
                  d.relationships.tip.data && d.relationships.tip.data.id;
    const tip = (tipId && porId.get(tipId)) || porItem.get(d.id) || null;
    const ta = (tip && tip.attributes) || {};
    const nombre = ta.displayName || a.displayName || a.name || '';
    return {
      id: d.id,
      type: 'file',
      name: nombre,
      alias: '',
      desc: (a.description || ta.description ||
             (a.extension && a.extension.data && a.extension.data.description) || '').trim(),
      mod: ta.lastModifiedTime || ta.createTime || a.lastModifiedTime || '',
      modPor: ta.lastModifiedUserName || a.lastModifiedUserName || '',
      vers: ta.versionNumber || 0,
      ext: ((nombre.split('.').pop()) || '').toLowerCase(),
      urn: urnDe(tip) || urnDe(d),
      storageSize: +ta.storageSize || 0,   // v1.397: el peso del archivo (Memoria del visor y el aviso de peso en celular)
    };
  });
  items.sort((a, b) => (a.type === b.type ? a.name.localeCompare(b.name, 'es')
                                          : (a.type === 'folder' ? -1 : 1)));
  return items;
}

/*
 * v1.320 — EL NOMBRE ACTUAL DE UNA CARPETA, CON LA REGLA QUE YA RESOLVIO EL VISOR.
 * Tu "Comparar con Forma" de Huanuco lo retrato: "Nueva carpeta (2) (nombre interno:
 * 13.Paisajismo...)". Es el MISMO caso que la v1.140 zanjo para el explorador del
 * visor: al renombrar en Forma se actualiza "name" y "displayName" queda congelado
 * con el nombre de nacimiento. El censo de Documentacion en Forma nunca adopto esa
 * regla. No se reimplementa: se pide a mapaContenidos (la funcion probada) el
 * nombre de esa carpeta.
 */
function nombreCarpetaVivo(d) {
  return ((mapaContenidos([d], []) || [])[0] || {}).name || '';
}

app.get('/api/hubs/:hub/projects/:project/eco', requireAuth, soloAdmin, async (req, res) => {
  try {
    const { hub, project } = req.params;
    const folder = req.query.folder;
    const url = folder
      ? `${API_BASE}/data/v1/projects/${project}/folders/${encodeURIComponent(folder)}/contents`
      : `${API_BASE}/project/v1/hubs/${hub}/projects/${project}/topFolders`;
    const consultado = new Date().toISOString();
    const crudo = await apsPaginaTodo(url, req.session.token);
    const vivos = mapaContenidos(crudo.data, crudo.included);
    const porId = new Map(vivos.map(v => [v.id, v]));
    res.json({ consultado, url: url.replace(API_BASE, ''), proyecto: project, hub,
      filas: (crudo.data || []).slice(0, 80).map(d => {
        const v = porId.get(d.id) || {};
        return {
          tipo: d.type,
          id: String(d.id || '').slice(-16),
          displayName: (d.attributes && d.attributes.displayName) || '',
          name: (d.attributes && d.attributes.name) || '',
          mod: (d.attributes && d.attributes.lastModifiedTime) || '',
          // v1.140: lo que el visor pinta AHORA, ya corregido con la tip.
          pinta: v.name || '',
          pintaMod: v.mod || '',
          vers: v.vers || 0,
        };
      }) });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/hubs/:hub/projects/:project/contents', requireAuth, async (req, res) => {
  try {
    const { hub, project } = req.params;
    const folder = req.query.folder;
    const url = folder
      ? `${API_BASE}/data/v1/projects/${project}/folders/${encodeURIComponent(folder)}/contents`
      : `${API_BASE}/project/v1/hubs/${hub}/projects/${project}/topFolders`;

    let crudo;
    try {
      // v1.140: apsPaginaTodo, no apsFetchAll: hace falta el bloque
      // "included" (las versiones tip) para dar la fecha y version VIVAS.
      crudo = await apsPaginaTodo(url, req.session.token);
    } catch (e) {
      // Con acceso solo a una subcarpeta, la raiz puede estar vedada: se dice
      // con claridad en vez de devolver un error generico.
      if (e.status === 403 || e.status === 401)
        return res.status(403).json({ error: 'sin-acceso',
          message: 'Tu cuenta no tiene permiso sobre esta carpeta. Abre la carpeta compartida a la que si tienes acceso.' });
      throw e;
    }
    const items = mapaContenidos(crudo.data, crudo.included);
    res.json(items);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// Un archivo puede requerir su ultima version para obtener el urn visualizable.
app.get('/api/projects/:project/items/:item/urn', requireAuth, async (req, res) => {
  try {
    const { project, item } = req.params;
    const data = await apsFetch(
      `${API_BASE}/data/v1/projects/${project}/items/${encodeURIComponent(item)}/tip`,
      req.session.token);
    const versionId = data.data.id;
    const urn = Buffer.from(versionId).toString('base64')
      .replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
    res.json({ urn, name: data.data.attributes.displayName });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

/*
 * v1.405 — LAS VERSIONES DE UN ARCHIVO DE FORMA, PARA "COMPARAR VERSIONES" DEL VISOR (la version abierta contra cualquier
 * otra del mismo archivo). Con la sesion de Autodesk de quien pregunta: ve lo mismo que ve en Forma. El urn de cada version
 * se arma IGUAL que el de la version vigente de arriba (el id de la version en base64 para la web): es el que abre el visor.
 * Los visitantes no tienen ese componente: aqui tampoco.
 */
const MSG_VERSIONES_VISITANTE = 'Comparar versiones no esta disponible para visitantes.';
/** Las versiones (de la respuesta de Autodesk), de la mas nueva a la mas antigua. Pura. */
function versionesDeItem(lista) {
  const b64web = (s) => Buffer.from(String(s)).toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
  return (Array.isArray(lista) ? lista : (lista && lista.data) || []).map((v) => {
    const a = (v && v.attributes) || {}, der = ((((v || {}).relationships || {}).derivatives || {}).data) || null;
    return { id: String((v && v.id) || ''), version: +a.versionNumber || 0, nombre: String(a.displayName || a.name || ''),
      fecha: String(a.createTime || a.lastModifiedTime || ''), autor: String(a.createUserName || a.lastModifiedUserName || ''),
      tamano: +a.storageSize || 0, urn: v && v.id ? b64web(v.id) : '', conVista: !!(der && der.id) };
  }).filter(v => v.id && v.version > 0).sort((x, y) => y.version - x.version);
}
app.get('/api/versiones', requireAuth, async (req, res) => {
  if (req.session && req.session.visitante) return res.status(403).json({ error: 'solo-miembros', mensaje: MSG_VERSIONES_VISITANTE });
  const pr = String((req.query && req.query.proyecto) || ''), it = String((req.query && req.query.item) || '');
  if (!/^[\w.:-]{2,200}$/.test(pr) || !/^urn:adsk\.[\w.:-]{4,300}$/.test(it)) return res.status(400).json({ error: 'faltan-datos', mensaje: 'Falta el proyecto o el archivo de Forma.' });
  try {
    const j = await apsFetchAll(`${API_BASE}/data/v1/projects/${encodeURIComponent(pr)}/items/${encodeURIComponent(it)}/versions`, req.session.token);
    res.json({ versiones: versionesDeItem(j) });
  } catch (e) {
    const st = e && (e.status === 401 || e.status === 403 || e.status === 404) ? e.status : 500;   // (500 y no 502: el visor reintenta los 502 como "servidor en reposo")
    res.status(st).json({ error: ({ 401: 'sesion-expirada', 403: 'sin-acceso', 404: 'no-encontrado' })[st] || 'autodesk', mensaje: sinTokens(String((e && e.message) || e)).slice(0, 300) });
  }
});

/* ----------------------------------------------------------------------------
 * Aconex
 *
 * Los contratistas entregan por Aconex, asi que el visor puede leer de ahi igual
 * que lee de Forma. Ahora bien, Aconex no se conecta como Forma y conviene
 * saberlo antes de intentarlo:
 *
 *   - Es de Oracle, no de Autodesk. Que uses el mismo correo en los dos sitios
 *     no significa nada: son cuentas distintas y no comparten sesion.
 *   - Toda integracion debe estar REGISTRADA en Oracle. No es autoservicio como
 *     crear una app en aps.autodesk.com: hay que darla de alta y Oracle entrega
 *     un Client ID y un Client Secret.
 *   - Oracle desaconseja expresamente pedirle a nadie su usuario y contrasena de
 *     Aconex dentro de una aplicacion, asi que aqui NO hay ningun formulario que
 *     los pida. Se usa OAuth.
 *
 * Por eso este conector queda listo y en espera: en cuanto ANIN registre la
 * integracion y ponga las tres variables, funciona. Sin ellas responde diciendo
 * exactamente que falta, en vez de fallar de forma rara.
 *
 * Nota honrada: no he podido probar esto contra un Aconex real. Los caminos y el
 * flujo salen de la documentacion de Oracle; si algo no cuadra al conectarlo, el
 * boton "Probar conexion" dice en que paso se rompio.
 */
const ACX = {
  lobby: (process.env.ACONEX_LOBBY || '').replace(/\/$/, ''),   // p.ej. https://lobby.aconex.com
  api: (process.env.ACONEX_API || '').replace(/\/$/, ''),       // p.ej. https://apidev.aconex.com
  id: process.env.ACONEX_CLIENT_ID || '',
  secreto: process.env.ACONEX_CLIENT_SECRET || '',
  usuario: process.env.ACONEX_USER || '',                       // cuenta de servicio
};
const acxListo = () => !!(ACX.lobby && ACX.api && ACX.id && ACX.secreto);

/*
 * Segunda via, mas ligera.
 *
 * Registrar un OAuth Client en Oracle es el camino recomendado, pero para una
 * herramienta interna como esta hay uno mas corto que Oracle tambien documenta:
 * pedir un INTEGRATION ID para autenticacion basica y usarlo con una cuenta de
 * servicio de Aconex creada por la organizacion.
 *
 * Sigue siendo un tramite —no hay forma de saltarselo, la API exige que la
 * integracion este dada de alta— pero es notablemente mas rapido que el alta de
 * socio tecnologico. Ojo: Oracle desaconseja que una persona escriba aqui SU
 * usuario y contrasena; esto es para una cuenta de servicio configurada por
 * quien administra, y por eso vive en variables de entorno y no en un formulario.
 */
const acxBasica = () => !!(ACX.api && process.env.ACONEX_INTEGRATION_ID &&
                           process.env.ACONEX_USER && process.env.ACONEX_PASS);

let acxToken = null;      // { valor, hasta }

/** Token de cliente. Se pide una vez y se reaprovecha hasta que caduca. */
async function acxAutentica() {
  if (acxToken && Date.now() < acxToken.hasta - 60000) return acxToken.valor;
  if (!acxListo()) {
    const e = new Error('Entra en Aconex con tu cuenta desde el panel, o configura ' +
                        'una integracion de organizacion.');
    e.paso = 'configuracion';
    e.falta = ['ACONEX_LOBBY', 'ACONEX_API', 'ACONEX_CLIENT_ID', 'ACONEX_CLIENT_SECRET']
      .filter(k => !process.env[k]);
    throw e;
  }
  const basic = Buffer.from(`${ACX.id}:${ACX.secreto}`).toString('base64');
  const cuerpo = new URLSearchParams({ grant_type: 'client_credentials' });
  if (ACX.usuario) cuerpo.set('username', ACX.usuario);

  const r = await fetch(ACX.lobby + '/auth/token', {
    method: 'POST',
    headers: { Authorization: 'Basic ' + basic,
               'Content-Type': 'application/x-www-form-urlencoded' },
    body: cuerpo,
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || !d.access_token) {
    const e = new Error(d.error_description || d.error || ('token rechazado (' + r.status + ')'));
    e.paso = 'autenticacion';
    throw e;
  }
  acxToken = { valor: d.access_token,
               hasta: Date.now() + ((d.expires_in || 3600) * 1000) };
  return acxToken.valor;
}

/* ----------------------------------------------------------------------------
 * Entrar en Aconex con tu propia cuenta
 *
 * Es lo que pediste y es lo que hace falta para que esto funcione sin depender
 * de un alta corporativa. Tus credenciales:
 *
 *   - viajan por HTTPS y se guardan SOLO en tu cookie de sesion, que va cifrada
 *     con AES-256-GCM, igual que el resto de la sesion;
 *   - no se escriben en ningun archivo del servidor ni en ningun registro;
 *   - son tuyas y solo se usan para tus peticiones: nadie mas las ve, y al
 *     cerrar sesion desaparecen.
 *
 * Un aviso que toca dar una vez y no repetir: Oracle recomienda no escribir las
 * credenciales de Aconex dentro de aplicaciones de terceros, y con razon, porque
 * una aplicacion que no controlas puede guardarlas. Esta la controlas tu y el
 * codigo esta a la vista. Aun asi, si tu organizacion consigue un Integration ID
 * o un OAuth Client, esa via es mejor y el visor la prefiere automaticamente.
 *
 * Sobre la clave de aplicacion: Aconex suele exigir una cabecera X-Application-Key
 * con el identificador de la integracion. Si tu instancia la exige y no la
 * tienes, la API respondera 401 o 403 y el visor te lo dira con esas palabras,
 * en vez de dejarte adivinando.
 */
const REGIONES = {
  us1: 'https://us1.aconex.com', uk1: 'https://uk1.aconex.com',
  au1: 'https://au1.aconex.com', eu1: 'https://eu1.aconex.com',
  sg1: 'https://sg1.aconex.com', ca1: 'https://ca1.aconex.com',
};

app.post('/api/aconex/entrar', requireAuth, soloEditor, async (req, res) => {
  const { usuario, clave, region, servidor, appKey } = req.body || {};
  if (!usuario || !clave) return res.status(400).json({ error: 'faltan-datos' });

  const base = (servidor || REGIONES[region] || '').replace(/\/$/, '');
  if (!base) return res.status(400).json({ error: 'sin-servidor' });

  const cab = {
    Authorization: 'Basic ' + Buffer.from(`${usuario}:${clave}`).toString('base64'),
    Accept: 'application/json',
  };
  const clave2 = appKey || process.env.ACONEX_INTEGRATION_ID || '';
  if (clave2) cab['X-Application-Key'] = clave2;

  try {
    /*
     * Se comprueba en el momento, y CON PLAZO.
     *
     * Sin plazo, una direccion equivocada o un servidor que no contesta dejan la
     * peticion colgada indefinidamente: la pantalla se queda en "comprobando" y
     * no pasa nada nunca. Veinte segundos son de sobra para una comprobacion, y
     * si se agotan es que algo no responde y hay que decirlo.
     */
    const r = await fetch(base + '/api/projects',
                          { headers: cab, signal: AbortSignal.timeout(20000) });
    if (r.status === 401) {
      return res.status(401).json({ error: 'credenciales',
        mensaje: 'Aconex rechazo la peticion (401). Con usuario y contrasena esto ' +
                 'casi siempre significa que falta la CLAVE DE APLICACION ' +
                 '(Integration ID): la API de Aconex la exige aunque la web no. ' +
                 'Tambien comprueba que la region sea la de tus proyectos.' });
    }
    if (r.status === 403) {
      return res.status(403).json({ error: 'sin-clave-app',
        mensaje: 'Aconex acepto tu cuenta pero rechazo la peticion (403). Suele ' +
                 'significar que esta instancia exige una clave de aplicacion ' +
                 '(Integration ID). Pidesela a quien administre Aconex en tu ' +
                 'organizacion y pegala en el campo de abajo.' });
    }
    if (!r.ok) {
      return res.status(502).json({ error: 'respuesta-' + r.status,
        mensaje: 'Aconex respondio ' + r.status + ' al comprobar la cuenta.' });
    }

    req.session.acx = { u: usuario, p: clave, base, k: clave2 };
    res.json({ ok: true, servidor: base });
  } catch (e) {
    const plazo = e.name === 'TimeoutError' || e.name === 'AbortError';
    res.status(504).json({
      error: plazo ? 'sin-respuesta' : 'sin-conexion',
      mensaje: plazo
        ? 'Aconex no respondio en 20 segundos. Casi siempre es la region: ' +
          'comprueba en que servidor estan tus proyectos mirando la direccion ' +
          'con la que entras normalmente a Aconex.'
        : 'No se pudo alcanzar ese servidor de Aconex: ' + e.message,
    });
  }
});

app.post('/api/aconex/salir', requireAuth, (req, res) => {
  delete req.session.acx;
  res.json({ ok: true });
});

/** Cabeceras y servidor, por la via que corresponda a esta persona. */
function acxSesion(req) {
  const s = req.session.acx;
  if (s && s.u) {
    const cab = {
      Authorization: 'Basic ' + Buffer.from(`${s.u}:${s.p}`).toString('base64'),
    };
    if (s.k) cab['X-Application-Key'] = s.k;
    return { base: s.base, cab };
  }
  return null;
}

async function acxCabeceras(req) {
  const propia = acxSesion(req);
  if (propia) return propia;
  if (acxBasica()) {
    const b = Buffer.from(`${process.env.ACONEX_USER}:${process.env.ACONEX_PASS}`)
      .toString('base64');
    return { base: ACX.api,
             cab: { Authorization: 'Basic ' + b,
                    'X-Application-Key': process.env.ACONEX_INTEGRATION_ID } };
  }
  return { base: ACX.api, cab: { Authorization: 'Bearer ' + (await acxAutentica()) } };
}

async function acxPide(req, camino) {
  const { base, cab } = await acxCabeceras(req);
  if (!base) { const e = new Error('aconex-sin-servidor'); e.paso = 'configuracion'; throw e; }
  let r;
  try {
    r = await fetch(base + camino, { headers: { ...cab, Accept: 'application/json' },
                                     signal: AbortSignal.timeout(30000) });
  } catch (x) {
    const e = new Error(x.name === 'TimeoutError'
      ? 'Aconex no respondio en 30 segundos a ' + camino
      : 'No se pudo alcanzar Aconex: ' + x.message);
    e.paso = 'consulta';
    throw e;
  }
  if (!r.ok) {
    const e = new Error('Aconex respondio ' + r.status + ' en ' + camino);
    e.paso = 'consulta';
    e.status = r.status;
    throw e;
  }
  return r.json();
}

const acxFallo = (res, e) => res.status(e.falta ? 501 : 502).json({
  error: e.message, paso: e.paso || 'configuracion', falta: e.falta || null,
});

/*
 * Aconex queda reservado a administradores y editores.
 *
 * No es por celo: las credenciales de Aconex son de la organizacion, no de cada
 * persona, asi que cualquiera que entrara con un pase de miembro estaria
 * consultando el registro documental en nombre de ANIN. Eso lo decide quien
 * administra, no quien pasa a mirar un modelo.
 */
function soloEditor(req, res, next) {
  if (req.session.admin || esEditor(req.session.email)) return next();
  res.status(403).json({ error: 'solo-editor',
    mensaje: 'El acceso a Aconex esta reservado a administradores y editores.' });
}

app.get('/api/aconex/estado', requireAuth, soloEditor, (req, res) => {
  const faltaOAuth = ['ACONEX_LOBBY', 'ACONEX_API', 'ACONEX_CLIENT_ID', 'ACONEX_CLIENT_SECRET']
    .filter(k => !process.env[k]);
  const faltaBasica = ['ACONEX_API', 'ACONEX_INTEGRATION_ID', 'ACONEX_USER', 'ACONEX_PASS']
    .filter(k => !process.env[k]);
  const propia = !!(req.session.acx && req.session.acx.u);
  res.json({
    configurado: propia || acxListo() || acxBasica(),
    via: propia ? 'personal' : acxBasica() ? 'integracion' : acxListo() ? 'oauth' : null,
    usuario: propia ? req.session.acx.u : null,
    servidor: propia ? req.session.acx.base : null,
    regiones: Object.keys(REGIONES),
    faltaOAuth, faltaBasica,
  });
});

app.get('/api/aconex/probar', requireAuth, soloEditor, async (req, res) => {
  try {
    await acxAutentica();
    const p = await acxPide(req, '/api/projects');
    const lista = p.searchResults || p.projects || p || [];
    res.json({ ok: true, proyectos: Array.isArray(lista) ? lista.length : 0 });
  } catch (e) { acxFallo(res, e); }
});

app.get('/api/aconex/proyectos', requireAuth, soloEditor, async (req, res) => {
  try {
    const d = await acxPide(req, '/api/projects');
    const lista = d.searchResults || d.projects || (Array.isArray(d) ? d : []);
    res.json((lista || []).map(p => ({
      id: String(p.projectId || p.ProjectId || p.id),
      nombre: p.projectName || p.ProjectName || p.projectShortName || '(sin nombre)',
      codigo: p.projectCode || p.ProjectCode || '',
    })));
  } catch (e) { acxFallo(res, e); }
});

/** Registro de documentos del proyecto, filtrable por texto. */
app.get('/api/aconex/proyectos/:pid/documentos', requireAuth, soloEditor, async (req, res) => {
  const q = String(req.query.q || '').trim();
  const campos = ['docno', 'title', 'filename', 'filesize', 'revision',
                  'doctype', 'discipline', 'datemodified'].join(',');
  try {
    const camino = `/api/projects/${encodeURIComponent(req.params.pid)}/register` +
      `?return_fields=${campos}&search_result_size=200` +
      (q ? `&search_query=${encodeURIComponent(q)}` : '');
    const d = await acxPide(req, camino);
    const filas = (d.RegisterSearch && d.RegisterSearch.SearchResults &&
                   d.RegisterSearch.SearchResults.Document) || d.searchResults || [];
    const arr = Array.isArray(filas) ? filas : [filas];
    res.json(arr.filter(Boolean).map(x => ({
      id: String(x.DocumentId || x.documentId || x['@_DocumentId'] || ''),
      nombre: x.Filename || x.filename || x.DocumentNumber || x.docno || '',
      titulo: x.Title || x.title || '',
      revision: x.Revision || x.revision || '',
      tipo: x.DocumentType || x.doctype || '',
      disciplina: x.Discipline || x.discipline || '',
      fecha: x.DateModified || x.datemodified || '',
      tam: Number(x.FileSize || x.filesize || 0),
    })).filter(x => x.id));
  } catch (e) { acxFallo(res, e); }
});

/** Descarga un documento de Aconex y lo reenvia en flujo, como los de Forma. */
app.get('/api/aconex/archivo', requireAuth, soloEditor, async (req, res) => {
  const { proyecto, documento } = req.query;
  if (!proyecto || !documento) return res.status(400).json({ error: 'faltan-datos' });
  try {
    const { base, cab } = await acxCabeceras(req);
    // Con plazo, como todas las demas llamadas: sin el, una descarga que Aconex
    // no atiende dejaba la peticion colgada indefinidamente.
    const r = await fetch(
      `${base}/api/projects/${encodeURIComponent(proyecto)}` +
      `/register/${encodeURIComponent(documento)}/markedup`,
      { headers: cab, signal: AbortSignal.timeout(120000) });
    if (!r.ok) return res.status(r.status).json({ error: 'descarga-rechazada', detalle: r.status });

    res.set('Content-Type', r.headers.get('content-type') || 'application/octet-stream');
    const largo = r.headers.get('content-length');
    if (largo) res.set('Content-Length', largo);
    const lector = r.body.getReader();
    for (;;) {
      const { done, value } = await lector.read();
      if (done) break;
      if (!res.write(Buffer.from(value))) await new Promise(ok => res.once('drain', ok));
    }
    res.end();
  } catch (e) {
    if (!res.headersSent) acxFallo(res, e);
    else res.end();
  }
});

/* ----------------------------------------------------------------------------
 * Que el servidor no se caiga, y que /api NUNCA responda HTML
 *
 * El mensaje "Unexpected token '<', "<!DOCTYPE"... is not valid JSON" salia
 * porque el navegador recibia una pagina de error HTML donde esperaba JSON: o la
 * pantalla 502 de Render mientras el servicio despertaba, o la pagina de error
 * que Express manda por defecto. Lo segundo se arregla aqui; lo primero, no
 * dejando que el proceso se muera.
 */
/* ----------------------------------------------------------------------------
 * Gestion de calidad BIM
 *
 * Capturas que el equipo "lleva" desde el visor: una imagen de lo que se veia
 * (vista 3D filtrada, interferencias, plano sobre modelo, comparativo), sus
 * datos, la CONFIGURACION completa del momento (para reabrirla en el visor) y
 * la fecha — la trazabilidad que pediste. Honestidad del alojamiento: en el
 * plan libre de Render el disco es efimero; las capturas viven en
 * data-calidad.json mientras la instancia viva, y al redesplegar vuelven a
 * cero. Lo importante, exportalo desde la pagina.
 */
// v1.283: al disco de datos y a GitHub, como lo demas (antes vivia junto al codigo y se perdia al desplegar).
const CALIDAD_ARCHIVO = path.join(RAIZ_DATOS, 'data-calidad.json');
let calidadItems = [];
function calidadCarga() {
  try { calidadItems = JSON.parse(fs.readFileSync(CALIDAD_ARCHIVO, 'utf8')); } catch (e) {}
  if (!Array.isArray(calidadItems)) calidadItems = [];
  return calidadItems.length;
}
calidadCarga();
function calidadGuarda() {
  try { guardaJson(CALIDAD_ARCHIVO, calidadItems); try { respaldo.marca(CALIDAD_ARCHIVO); } catch (e) {} }
  catch (e) { console.warn('[CALIDAD] no se pudo escribir: ' + e.message); }
}

app.post('/api/calidad', (req, res) => {
  const b = req.body || {};
  if (!b.titulo || !b.imagen) return res.status(400).json({ error: 'faltan-datos' });
  const item = {
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    fecha: new Date().toISOString(),
    usuario: (req.session && req.session.nombre) || '(sin nombre)',
    proyecto: String(b.proyecto || ''),
    tipo: String(b.tipo || 'vista-3d'),
    titulo: String(b.titulo).slice(0, 160),
    datos: b.datos || {},
    estado: b.estado || null,
    imagen: String(b.imagen).slice(0, 2000000),
  };
  calidadItems.unshift(item);
  if (calidadItems.length > 60) calidadItems.length = 60;
  calidadGuarda();
  res.json({ ok: true, id: item.id, total: calidadItems.length });
});

app.get('/api/calidad', (req, res) => {
  const proy = String(req.query.proyecto || '');
  res.json({
    items: calidadItems.filter(x => !proy || x.proyecto === proy),
    admin: !!req.session.admin,
    aviso: 'Plan libre de Render: al redesplegar, el disco vuelve a cero. Para la ' +
           'permanencia: descarga el RESPALDO (boton de arriba, queda en tu Drive) y ' +
           '"Restaurar" lo devuelve tal cual despues de cada redespliegue.',
  });
});

/*
 * PERMANENCIA de las capturas. La verdad tecnica primero: en el plan libre de
 * Render el disco es efimero — data-calidad.json sobrevive a reinicios pero
 * NO a un redespliegue. Un servicio de disco persistente cuesta dinero; lo
 * que si esta en tu mano, gratis, es el RESPALDO: descargas un .json con
 * todo (imagenes incluidas), lo guardas en tu Drive, y tras un redespliegue
 * "Restaurar" lo devuelve tal cual, sin duplicados. Trazabilidad completa,
 * bajo tu control.
 */
app.get('/api/calidad/respaldo', (req, res) => {
  if (!req.session.admin) return res.status(403).json({ error: 'solo-admin' });
  res.setHeader('Content-Disposition',
    'attachment; filename="calidad-respaldo-' + new Date().toISOString().slice(0, 10) + '.json"');
  res.json({ generado: new Date().toISOString(), items: calidadItems });
});

app.post('/api/calidad/restaurar', (req, res) => {
  if (!req.session.admin) return res.status(403).json({ error: 'solo-admin' });
  const arr = (req.body && req.body.items) || [];
  if (!Array.isArray(arr)) return res.status(400).json({ error: 'formato' });
  const ids = new Set(calidadItems.map(x => x.id));
  let sumados = 0;
  for (const it of arr) {
    if (it && it.id && it.imagen && !ids.has(it.id)) { calidadItems.push(it); sumados++; }
  }
  calidadItems.sort((a, b) => String(b.fecha || '').localeCompare(String(a.fecha || '')));
  if (calidadItems.length > 120) calidadItems.length = 120;
  calidadGuarda();
  res.json({ ok: true, sumados, total: calidadItems.length });
});

app.delete('/api/calidad/:id', (req, res) => {
  if (!req.session.admin) return res.status(403).json({ error: 'solo-admin' });
  const antes = calidadItems.length;
  calidadItems = calidadItems.filter(x => x.id !== req.params.id);
  calidadGuarda();
  res.json({ ok: true, borrado: antes !== calidadItems.length });
});

app.get('/calidad', (req, res) => res.sendFile(path.join(__dirname, 'public', 'calidad.html')));
app.get('/nats', (req, res) => res.sendFile(path.join(__dirname, 'public', 'nats.html')));
app.get('/avance', (req, res) => res.sendFile(path.join(__dirname, 'public', 'avance.html')));
app.get('/opciones', (req, res) => res.sendFile(path.join(__dirname, 'public', 'opciones.html')));

/*
 * v1.406 — LA MEMORIA, A LA VISTA. Render corta la instancia al pasar de 512 MB ("Ran out of memory") y no queda rastro de
 * que estaba haciendo el servidor. Cada 15 s se mide; si pasa de MEMORIA_AVISO_MB (380), los registros de Render reciben
 * UNA linea por minuto con la memoria (total, monton de JavaScript, fuera de el) y lo que corre en segundo plano (el informe
 * y su paso, la actualizacion del portal, la subida al respaldo, el hilo de los indices...). Asi, si vuelve a pasar, los
 * registros dicen en que estaba. El administrador ve lo mismo, y el pico desde el arranque, en /api/diag/memoria.
 */
const MEM = { pico: 0, picoCuando: '', picoEn: '', avisos: [], ultimoAviso: 0, desde: new Date().toISOString() };
function memEnCurso() {
  const a = [];
  try { if (INF_ESTADO.corriendo) a.push('informe automatico: ' + (INF_ESTADO.paso || 'corriendo')); } catch (e) {}
  try { if (FG_AUTO.corriendo) a.push('actualizacion de los analisis del portal (' + (FG_AUTO.hechos || 0) + ' hechos)'); } catch (e) {}
  try { const r = respaldo.estado(); if (r.subiendoAhora) a.push('respaldo: subiendo ' + r.subiendoAhora.rel + ' (' + r.subiendoAhora.mb + ' MB)'); else if (r.pendientes) a.push('respaldo: ' + r.pendientes + ' por subir'); } catch (e) {}
  try { if (TI.w) a.push('hilo de indices activo (' + TI.pend.size + ' en curso)'); } catch (e) {}
  try { let n = 0; for (const [, j] of censosForma) if (j && j.estado === 'andando') n++; if (n) a.push(n + ' censo(s) de Forma en curso'); } catch (e) {}
  try { let n = 0; for (const [, j] of portalFormas) if (j && j.estado === 'andando') n++; if (n) a.push(n + ' analisis del portal pedidos a mano'); } catch (e) {}
  try { let n = 0; for (const [, j] of modelosJobs) if (j && j.estado === 'andando') n++; if (n) a.push(n + ' extraccion(es) de modelos'); } catch (e) {}
  return a.length ? a.join(' · ') : 'nada en segundo plano';
}
function memMide() {
  const m = process.memoryUsage(), mb = (x) => Math.round(x / 1048576), rss = mb(m.rss);
  if (rss > MEM.pico) { MEM.pico = rss; MEM.picoCuando = new Date().toISOString(); MEM.picoEn = memEnCurso(); }
  const umbral = Number(process.env.MEMORIA_AVISO_MB) || 380;
  if (rss >= umbral && Date.now() - MEM.ultimoAviso >= 60000) {
    MEM.ultimoAviso = Date.now();
    const av = { cuando: new Date().toISOString(), rss, monton: mb(m.heapUsed), fuera: mb(m.external), que: memEnCurso() };
    MEM.avisos.push(av); if (MEM.avisos.length > 60) MEM.avisos.shift();
    console.warn('[memoria] ' + rss + ' MB (monton JS ' + av.monton + ' MB, fuera ' + av.fuera + ' MB) · ' + av.que);
  }
  return rss;
}
{ const t = setInterval(() => { try { memMide(); } catch (e) {} }, 15000); if (t.unref) t.unref(); }
app.get('/api/diag/memoria', soloAdmin, (req, res) => {
  const m = process.memoryUsage(), mb = (x) => Math.round(x / 1048576);
  res.json({ ahora: { total: mb(m.rss), montonJs: mb(m.heapUsed), montonJsReservado: mb(m.heapTotal), fuera: mb(m.external) }, enCurso: memEnCurso(),
             pico: { mb: MEM.pico, cuando: MEM.picoCuando, enCurso: MEM.picoEn }, desde: MEM.desde, avisoDesdeMB: Number(process.env.MEMORIA_AVISO_MB) || 380,
             avisos: MEM.avisos.slice().reverse(), hiloIndices: { activo: !!TI.w, caidas: TI.caidas || 0, retirados: TI.retirados || 0 } });
});

/*
 * v1.413 — SUPERVISION: "Verificar levantamiento", "Sala de coordinacion en vivo" y "Flujos hospitalarios". Sus rutas
 * viven en supervision-servidor.js y usan las piezas de siempre de este servidor (la sesion de Autodesk, la lectura de
 * incidencias, el estado de Forma, el disco de datos con su respaldo y los cerebros de IA): aqui no cambia nada mas.
 * (Antes de la respuesta 404 de /api: lo que se monta despues no se alcanza.)
 */
const SUPERVISION = require('./supervision-servidor').monta(app, { requireAuth, guardarJson, leerJson, DATA_DIR, ISSUES, idIssues, traeTodo, normaliza,
  estadoIncidencia, iaProveedor, iaConRelevo, iaLlamaCon, iaModeloDe, sinTokens, safeName });

/*
 * v1.435 — GESTION DEL PORTAFOLIO (portal: ficha de estado, "Le toca a ANIN", registro contractual NEC, alertas, tableros e informe
 * semanal). Sus rutas viven en gestion-servidor.js; aqui solo se le pasan las piezas de siempre. Las salas se leen sin tocarlas
 * (la viva, de la memoria; la cerrada, de su archivo): traer sus acuerdos no reabre ninguna.
 */
require('./gestion-servidor').monta(app, { requirePortal, requireAuth, leeJsonSeguro, guardaYRespalda, puedeEscribir, quienEs, RAIZ_DATOS, express, acxCabeceras, soloEditor, requireEnlace,   // v1.452: + requireEnlace
  salasIndice: () => {
    const dir = path.join(DATA_DIR, 'salas'), I = Object.assign({}, leeJsonSeguro(path.join(dir, 'indice.json'), {}) || {});
    if (!I.__revisado) { try { for (const f of fs.readdirSync(dir)) if (/^[A-HJ-NP-Z2-9]{6}\.json$/.test(f) && !I[f.slice(0, 6)]) I[f.slice(0, 6)] = { acuerdos: 1 }; } catch (e) {} }   // (las de antes del indice)
    return I;
  },
  sala: (c) => { const k = String(c || '').toUpperCase(); if (!/^[A-HJ-NP-Z2-9]{6}$/.test(k)) return null; return (SUPERVISION && SUPERVISION.SALAS && SUPERVISION.SALAS.get(k)) || leeJsonSeguro(path.join(DATA_DIR, 'salas', safeName(k) + '.json'), null); } });

/*
 * v1.439 — LA CARPETA DE ONEDRIVE CON LOS EXCEL DE ACONEX (para el registro contractual de la gestion). Sus rutas viven en
 * onedrive-servidor.js: el permiso de Microsoft se guarda cifrado como la cuenta propia de Autodesk (cpaCifra, v1.433).
 */
require('./onedrive-servidor').monta(app, { requirePortal, leeJsonSeguro, guardaYRespalda, guardaJson, puedeEscribir, quienEs, RAIZ_DATOS, express,
  cifra: (t) => cpaCifra(t), descifra: (t) => cpaDescifra(t), secretoOk: CPA_SECRETO_OK, rol: require('./gestion-servidor').gsRol });

app.get('/healthz', (req, res) => res.type('text').send('ok'));

app.use('/api', (req, res) => res.status(404).json({ error: 'no-existe', ruta: req.path }));

app.use((err, req, res, next) => {
  console.error('[ERROR]', err && err.message);
  if (res.headersSent) return res.end();
  if (req.path.startsWith('/api/')) return res.status(500).json({ error: 'fallo-servidor' });
  res.status(500).type('text').send('Error interno.');
});

/*
 * Una promesa sin capturar suele ser una peticion que fallo; en Node moderno eso
 * bastaba para matar el proceso entero y dejar a todos con un 502. Se registra y
 * se sigue.
 *
 * Una excepcion no capturada es otra cosa: deja el proceso en un estado que ya
 * no es de fiar. Ahi lo correcto es salir para que Render arranque uno limpio,
 * no seguir en pie fingiendo que atiende.
 */
process.on('unhandledRejection', (e) => console.error('[PROMESA SIN CAPTURAR]', e && e.message));
process.on('uncaughtException', (e) => {
  console.error('[EXCEPCION]', e && e.stack);
  process.exit(1);
});

/*
 * ARRANQUE. Primero se restaura desde GitHub y DESPUES se relee el archivo de
 * licencias: si se hiciera al reves, el visor arrancaria con la lista vacia y
 * habria que volver a aceptar a todo el mundo — que es justo lo que se quiere
 * evitar. Solo entonces se abre el puerto.
 */
(async () => {
  try {
    const r = await respaldo.restaura(RAIZ_DATOS);
    if (r && r.bajados) {
      const n = licCarga();
      console.log('[RESPALDO] ' + n + ' licencia(s) recuperadas del respaldo.');
      recargaTrasRespaldo();                       // v1.283: y las vistas y la calidad
    }
  } catch (e) { console.warn('[RESPALDO] fallo al restaurar: ' + e.message); }
  try { aplicaMigracionV1329(); } catch (e) {}   // v1.329
  arranca();
  // v1.283: ponerse al dia con lo que guardo la instancia anterior mientras esta arrancaba.
  for (const ms of [90 * 1000, 4 * 60 * 1000]) {
    setTimeout(async () => {
      try { if ((await respaldo.resincroniza()).length) recargaTrasRespaldo(); } catch (e) {}
    }, ms).unref();
  }
})();

/** v1.283: lo que vive en memoria se relee del disco despues de bajar el respaldo. */
function recargaTrasRespaldo() {
  try { licCarga(); } catch (e) {}
  try { aplicaMigracionV1329(); } catch (e) {}   // v1.329: idempotente (sellada en la licencia)
  try { console.log('[RESPALDO] ' + vistasCarga() + ' vista(s) y ' + calidadCarga() + ' captura(s) de calidad recuperadas.'); } catch (e) {}
}

/* Lo pendiente se sube antes de apagar: Render avisa con SIGTERM. */
for (const senal of ['SIGTERM', 'SIGINT']) {
  process.on(senal, async () => {
    try { await respaldo.vaciaYa(); } catch (e) {}
    process.exit(0);
  });
}

/** Estado del respaldo, para el administrador. */
app.get('/api/respaldo', requireAdmin, (req, res) => res.json(respaldo.estado()));

/*
 * v1.157 — QUE SEPA EL USUARIO DONDE VIVEN SUS COSAS.
 *
 * El aviso de arranque sobre el disco efimero se quedaba en el log del
 * servidor, que no lee nadie. Resultado: cada despliegue borraba la copia del
 * servidor y el usuario lo descubria rehaciendo su trabajo. Esto no lleva
 * secretos —solo si hay o no un sitio duradero— y por eso no pide admin: el
 * aviso tiene que verlo quien pierde el trabajo, no quien administra.
 */
app.get('/api/almacen/estado', requireAuth, (req, res) => {
  res.json({ disco: !!process.env.DATOS_DIR, respaldo: !!respaldo.activo,
             duradero: !!(process.env.DATOS_DIR || respaldo.activo) });
});

function arranca() {
app.listen(PORT, () => {
  console.log('[CORREO] ' + (correoListo()
    ? 'listo, via ' + (process.env.SMTP_HOST ? 'SMTP' : 'Gmail (' + process.env.GMAIL_USER + ')')
    : 'NO configurado: los codigos automaticos no saldran; define GMAIL_USER y ' +
      'GMAIL_APP_PASSWORD en Render'));
  if (!PUERTA) {
    console.log('[ATENCION] Puerta desactivada: cualquiera con el enlace puede entrar.');
    console.log('           Define ADMIN_USER y ADMIN_PASS en las variables de entorno.');
  }
  console.log('Visor BIM escuchando en el puerto ' + PORT);

  /*
   * El plan gratuito de Render duerme el servicio tras un rato sin visitas, y al
   * despertar tarda medio minuto durante el cual responde 502. Si defines
   * KEEP_ALIVE_URL con la direccion publica del visor, se visita sola cada diez
   * minutos y no se duerme.
   */
  const vivo = (process.env.KEEP_ALIVE_URL || '').trim();
  if (vivo) {
    setInterval(() => {
      fetch(vivo.replace(/\/$/, '') + '/healthz').catch(() => {});
    }, 10 * 60 * 1000).unref();
    console.log('Se mantendra despierto visitando ' + vivo + '/healthz cada 10 min.');
  }
});
}

