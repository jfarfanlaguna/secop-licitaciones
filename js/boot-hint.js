/* ==========================================================================
   js/boot-hint.js — Evita parpadeo visual de portada al recargar sesión activa
   (Script externo sin código inline para mantener CSP script-src 'self' estricto)
   - Incluye fail-safe de 5000 ms para retirar data-auth-pending si Firebase no responde
     y despachar 'auth-boot-timeout' para que app.js muestre la portada y su vista previa.
   ========================================================================== */
(function () {
  try {
    if (window.localStorage.getItem('secop_session_hint') === '1') {
      document.documentElement.setAttribute('data-auth-pending', 'true');
      window.setTimeout(function () {
        if (document.documentElement.getAttribute('data-auth-pending') === 'true') {
          document.documentElement.removeAttribute('data-auth-pending');
          window.dispatchEvent(new Event('auth-boot-timeout'));
        }
      }, 5000);
    }
  } catch (_) {
    // noop en navegación privada estricta
  }
})();
