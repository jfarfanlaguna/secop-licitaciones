# Contexto y Reglas del Proyecto: SECOP Radar Pro

Este proyecto es una aplicación web estática alojada en GitHub Pages (`index.html`).

## Reglas obligatorias al modificar código
1. **Arquitectura:** Mantener toda la aplicación autocontenida en un solo archivo `index.html` (HTML5 + CSS + JavaScript vanilla sin frameworks ni bundlers) para que funcione directamente en GitHub Pages.
2. **Fuente de datos:** Conservar la conexión directa a la API SODA de Datos Abiertos Colombia (`https://www.datos.gov.co/resource/p6dx-8zbt.json`) usando únicamente las columnas verificadas del esquema.
3. **Filtros críticos que NO se deben eliminar:**
   - Modo `SOLO_OFERTABLES` por defecto (excluyendo siempre `Contratación directa` y `Régimen especial`).
   - Selector de departamentos de Colombia y selector dinámico de municipios (que también permita búsqueda libre sin elegir departamento).
   - Filtro por código UNSPSC (`codigo_principal_de_categoria`) y botones rápidos predefinidos.
4. **Persistencia:** Mantener intacta la estructura de `localStorage` bajo la clave `secop_radar_saved_v1` para no perder los procesos guardados ni las notas de seguimiento.
5. **Enlaces directos:** Conservar `rel="noreferrer noopener" referrerpolicy="no-referrer"` en los enlaces hacia `community.secop.gov.co`.
