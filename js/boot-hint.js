/* ==========================================================================
   js/boot-hint.js — Evita parpadeo visual de portada al recargar sesión activa
   (Script externo sin código inline para mantener CSP script-src 'self' estricto)
   ========================================================================== */
(function () {
  try {
    if (window.localStorage.getItem('secop_session_hint') === '1') {
      document.documentElement.setAttribute('data-auth-pending', 'true');
    }
  } catch (_) {
    // noop en navegación privada estricta
  }
})();
