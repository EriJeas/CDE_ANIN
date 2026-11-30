/*
 * EL MODO CLARO U OSCURO DE LOS VISORES (v0.33.0): el mismo ajuste que el del CDE (botón de la luna de su barra superior; cada navegador
 * lo recuerda en `cde.tema`). Se carga en la cabecera, antes de pintar, para que el visor no parpadee al abrir. El botón del visor
 * (#btnTema, en su barra superior) cambia el modo aquí y en el CDE; si se cambia en otra pestaña del CDE, el visor lo sigue.
 */
(function () {
  const lee = () => { try { const t = localStorage.getItem('cde.tema'); if (t) return t === 'oscuro' ? 'oscuro' : 'claro'; if (localStorage.getItem('cde.usuTema') === 'oscuro') return 'oscuro'; } catch (e) {} return 'claro'; };
  const oyentes = [];
  const pon = (t, guarda) => {
    t = t === 'oscuro' ? 'oscuro' : 'claro';
    document.documentElement.classList.toggle('tema-oscuro', t === 'oscuro');
    if (guarda) try { localStorage.setItem('cde.tema', t); } catch (e) {}
    const b = document.getElementById('btnTema'); if (b) { b.textContent = t === 'oscuro' ? '☀' : '☾'; b.title = t === 'oscuro' ? 'Cambiar a modo claro (también cambia en el CDE)' : 'Cambiar a modo oscuro (también cambia en el CDE)'; }
    for (const f of oyentes) try { f(t); } catch (e) {}
  };
  window.VTEMA = { lee, pon, alCambiar: (f) => { oyentes.push(f); } };
  pon(lee(), false);
  document.addEventListener('DOMContentLoaded', () => { const b = document.getElementById('btnTema'); if (b) b.onclick = () => pon(lee() === 'oscuro' ? 'claro' : 'oscuro', true); pon(lee(), false); });
  window.addEventListener('storage', (e) => { if (e.key === 'cde.tema') pon(lee(), false); });
})();
