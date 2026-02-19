# COLLICO-6 — Parque Collico (Valdivia) · Mapa Oficial de Senderos

Proyecto estático listo para **GitHub Pages**.

## Qué incluye
- Mapa interactivo (MapLibre) con senderos y puntos de interés.
- Popups con **Distancia**, **Dificultad** y **Direccionalidad** (si está disponible en datos).
- SEO técnico: `meta` tags, Open Graph, Twitter Cards, `schema.org` (Park + WebSite), `robots.txt` y `sitemap.xml`.
- Imagen OG local: `assets/og-parque-collico-1200x630.png`.

## Datos
Los senderos se cargan desde `data/collico.js`.

Propiedades soportadas por sendero:
- `name`, `dist_km`, `difficulty`
- `direction`: `unidirectional` | `bidirectional` (opcional)
- `specialty`: texto libre (opcional)

> Si `direction` o `specialty` vienen como `null`, el UI mostrará “—” o simplemente no lo mostrará, según corresponda.

## Publicación
1. Crea un repo en GitHub llamado **COLLICO-6** (o el nombre que uses).
2. Sube el contenido de esta carpeta a la raíz del repo.
3. Activa GitHub Pages: **Settings → Pages → Deploy from a branch → main / root**.

## URL
Actualiza la URL canónica en `index.html` si cambias el path del repo:
`<link rel="canonical" href="...">`
