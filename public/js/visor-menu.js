/*
 * MENÚ DE MÓDULOS PLEGABLE (v0.36.1) · visor GIS/BIM y visor de Autodesk Forma.
 * «⇤ Ocultar menú», al pie del menú de la izquierda, lo oculta para dar ese ancho al modelo y a los paneles acoplados (Lookahead 4D,
 * Tablas de planificación); «☰», a la izquierda de la barra superior, lo muestra u oculta. El navegador recuerda la elección.
 * Usa la misma regla que ya oculta el menú con una tabla abierta (body.tp-sin-menu): aquí es body.sin-menu, para que cerrar la tabla
 * no vuelva a mostrar un menú que el usuario ocultó. Mostrar el menú desde aquí quita las dos.
 */
(function () {
  'use strict';
  const CLAVE = 'cde.visor.sinMenu', B = document.body;
  const carril = () => document.getElementById('carril');
  const oculto = () => B.classList.contains('sin-menu') || B.classList.contains('tp-sin-menu');
  /** El panel acoplado se pega al borde derecho del menú (--tp-izq, que escribe visor-tablas.js): al mostrarlo de nuevo se recalcula. */
  function reacopla() {
    const raiz = document.documentElement; if (!raiz.style.getPropertyValue('--tp-izq')) return;
    const c = carril(); raiz.style.setProperty('--tp-izq', (c && !oculto() ? Math.round(c.getBoundingClientRect().right) : 0) + 'px');
  }
  function pinta() {
    const b = document.getElementById('btnMenu'); if (!b) return;
    const o = oculto(); b.classList.toggle('activo', !o); b.title = o ? 'Mostrar el menú de módulos' : 'Ocultar el menú de módulos'; b.setAttribute('aria-expanded', String(!o));
  }
  function pon(ocultar, guardar) {
    B.classList.toggle('sin-menu', !!ocultar); if (!ocultar) B.classList.remove('tp-sin-menu');
    if (guardar !== false) try { localStorage.setItem(CLAVE, ocultar ? '1' : ''); } catch (e) {}
    reacopla(); pinta();
    try { window.dispatchEvent(new CustomEvent('cde-menu', { detail: { visible: !ocultar } })); } catch (e) {}
    try { window.dispatchEvent(new Event('resize')); } catch (e) {}   // el visualizador de Autodesk y el lienzo propio se reajustan al nuevo ancho
  }
  window.CDE_MENU = { oculto, muestra: () => pon(false), oculta: () => pon(true), alterna: () => pon(!oculto()) };
  const bp = document.getElementById('carrilPliega'); if (bp) bp.addEventListener('click', () => pon(true));
  const bm = document.getElementById('btnMenu'); if (bm) bm.addEventListener('click', () => pon(!oculto()));
  let guardado = ''; try { guardado = localStorage.getItem(CLAVE) || ''; } catch (e) {}
  if (guardado === '1') pon(true, false); else pinta();
  // si otra parte del visor oculta o muestra el menú (la tabla de planificación), el botón ☰ lo refleja
  try { new MutationObserver(pinta).observe(B, { attributes: true, attributeFilter: ['class'] }); } catch (e) {}
})();
