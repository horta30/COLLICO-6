/**
 * PARQUE COLLICO — MAPA OFICIAL
 * Motor: GitHub Pages · iframe-ready
 * Navegación: tap en mapa → popup
 * Base: topográfico (OpenTopoMap)
 * Idiomas: ES / EN
 * v1.0 · Feb 2026
 */

(() => {
  'use strict';

  // ── BASE MAP STYLE (FAST + RELIABLE) ─────────────────────
  // Raster tiles keep the bundle light and avoid heavy style JSON.
  // CARTO basemaps are fast and usually more reliable than community tile servers.
  const BASE_STYLE = {
    version: 8,
    sources: {
      base: {
        type: 'raster',
        tiles: ['https://basemaps.cartocdn.com/light_all/{z}/{x}/{y}.png'],
        tileSize: 256,
        maxzoom: 19,
        attribution: '© OpenStreetMap contributors, © CARTO',
      },
    },
    layers: [{ id: 'base', type: 'raster', source: 'base' }],
  };

  // ── i18n ─────────────────────────────────────────────────
  const I18N = {
    es: {
      tapHint: 'Toca un sendero para ver detalles',
      distance: 'Distancia',
      difficulty: 'Dificultad',
      direction: 'Direccionalidad',
      unidirectional: 'Unidireccional',
      bidirectional: 'Bidireccional',
      specialty: 'Actividad',
      unknown: '—',
      easy: 'Fácil',
      media: 'Media',
      dificil: 'Difícil',
      focusTrail: 'Ver ruta',
      howToGet: 'Cómo llegar',
      safetyTitle: 'Seguridad',
      safetyNotice: 'Panel informativo. En emergencia real llama al 131.',
      locationLabel: 'Mi ubicación',
      shareLoc: 'Compartir ubicación GPS',
      emergencyLabel: 'Emergencias Chile',
      meetupLabel: 'Puntos de encuentro',
      locGetting: 'Obteniendo ubicación…',
      locCopied: '✓ Enlace copiado',
      locError: 'No se pudo obtener ubicación',
    },
    en: {
      tapHint: 'Tap a trail to see details',
      distance: 'Distance',
      difficulty: 'Difficulty',
      direction: 'Direction',
      unidirectional: 'One-way',
      bidirectional: 'Two-way',
      specialty: 'Activity',
      unknown: '—',
      easy: 'Easy',
      media: 'Moderate',
      dificil: 'Hard',
      focusTrail: 'View trail',
      howToGet: 'Get directions',
      safetyTitle: 'Safety',
      safetyNotice: 'Informational panel. In a real emergency call 131.',
      locationLabel: 'My location',
      shareLoc: 'Share GPS location',
      emergencyLabel: 'Chile emergencies',
      meetupLabel: 'Meeting points',
      locGetting: 'Getting location…',
      locCopied: '✓ Link copied',
      locError: 'Could not get location',
    },
  };

  // ── STATE ────────────────────────────────────────────────
  let map = null;
  let lang = 'es';
  let activeTrail = null;
  let userMarker = null;
  let tapHintTimer = null;
  let loadWatchdog = null;

  // ── HELPERS ──────────────────────────────────────────────
  const $ = id => document.getElementById(id);
  const t = key => (I18N[lang] || I18N.es)[key] || key;

  // ── GLOBAL FAIL-SAFES ────────────────────────────────────
  // If something breaks (CDN blocked, data issue, etc.), never trap the user on the loader.
  window.addEventListener('error', (ev) => {
    console.warn('Unhandled error:', ev?.error || ev?.message);
    fadeLoader(true);
    showMapError('Ocurrió un error cargando el mapa. Intenta recargar.');
  });
  window.addEventListener('unhandledrejection', (ev) => {
    console.warn('Unhandled rejection:', ev?.reason);
    fadeLoader(true);
    showMapError('Ocurrió un error cargando el mapa. Intenta recargar.');
  });

  // ── BOOT ─────────────────────────────────────────────────
  document.addEventListener('DOMContentLoaded', () => {
    // Always hide the loader quickly to keep UX snappy.
    // The map will continue rendering behind it.
    setTimeout(() => fadeLoader(true), 1400);

    initMap();
    initButtons();
    initSafety();
    startLoadWatchdog();
  });

  // ── MAP ──────────────────────────────────────────────────
  function initMap() {
    if (!window.maplibregl) {
      console.error('MapLibre not loaded');
      showMapError('No se pudo cargar el motor del mapa (MapLibre). Revisa tu conexión o intenta recargar.');
      return;
    }
    const { park } = COLLICO_DATA;

    map = new maplibregl.Map({
      container: 'map',
      style: BASE_STYLE,
      center: park.center,
      zoom: park.zoom,
      maxBounds: [
        [park.bounds[0][0] - 0.08, park.bounds[0][1] - 0.08],
        [park.bounds[1][0] + 0.08, park.bounds[1][1] + 0.08],
      ],
      attributionControl: false,
      logoPosition: 'bottom-right',
    });

    map.on('load', onLoad);
    map.on('error', e => console.warn('Map error:', e));
  }

  function onLoad() {
    stopLoadWatchdog();
    addTrails();
    addPoiMarkers();
    showTapHint();
    // If load fired, we can safely ensure the loader is gone.
    fadeLoader(true);
  }

  // ── TRAILS ───────────────────────────────────────────────
  function addTrails() {
    COLLICO_DATA.trails.forEach(trail => {
      const src = `src-${trail.id}`;
      const lyr = `lyr-${trail.id}`;
      const lyrBg = `lyr-${trail.id}-bg`;

      map.addSource(src, {
        type: 'geojson',
        data: {
          type: 'Feature',
          properties: { id: trail.id },
          geometry: { type: 'LineString', coordinates: trail.coordinates },
        },
      });

      // Wide hit area (transparent, for easier tapping)
      map.addLayer({
        id: `${lyr}-hit`,
        type: 'line',
        source: src,
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: { 'line-color': trail.color, 'line-width': 20, 'line-opacity': 0 },
      });

      // Glow/shadow (offset, blur)
      map.addLayer({
        id: lyrBg,
        type: 'line',
        source: src,
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: {
          'line-color': trail.color,
          'line-width': 6,
          'line-opacity': 0.25,
          'line-blur': 4,
        },
      });

      // Main line
      map.addLayer({
        id: lyr,
        type: 'line',
        source: src,
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: {
          'line-color': trail.color,
          'line-width': 3,
          'line-opacity': 0.9,
        },
      });

      // Tap handlers (hit area + main line)
      [`${lyr}-hit`, lyr].forEach(layerId => {
        map.on('click', layerId, e => {
          e.preventDefault();
          selectTrail(trail.id);
        });
        map.on('touchend', layerId, e => {
          e.preventDefault();
          selectTrail(trail.id);
        });
        map.on('mouseenter', layerId, () => { map.getCanvas().style.cursor = 'pointer'; });
        map.on('mouseleave', layerId, () => { map.getCanvas().style.cursor = ''; });
      });
    });

    // Click on map (not trail) → close popup
    map.on('click', e => {
      const features = map.queryRenderedFeatures(e.point, {
        layers: COLLICO_DATA.trails.map(t => `lyr-${t.id}`),
      });
      if (features.length === 0) closePopup();
    });
  }

  // ── POI MARKERS ──────────────────────────────────────────
  function addPoiMarkers() {
    const icons = { mirador: '🏔', cruce: '✕', infraestructura: '🏕', pin: '📍' };

    COLLICO_DATA.pois.forEach(poi => {
      const el = document.createElement('div');
      el.style.cssText = [
        'width:22px', 'height:22px', 'border-radius:50%',
        'background:rgba(245,240,232,0.9)', 'border:1.5px solid rgba(0,0,0,0.2)',
        'display:flex', 'align-items:center', 'justify-content:center',
        'font-size:11px', 'cursor:default',
        'box-shadow:0 2px 6px rgba(0,0,0,0.15)',
        'transition:transform 0.15s',
      ].join(';');
      el.textContent = icons[poi.type] || '•';
      el.title = poi.name;

      if (poi.type === 'cruce') {
        el.style.fontSize = '9px';
        el.style.fontWeight = '700';
        el.style.color = '#555';
        el.style.letterSpacing = '0';
        el.style.cursor = 'pointer';
        el.addEventListener('click', () => showMeetupPopup(poi));
      }

      new maplibregl.Marker({ element: el })
        .setLngLat(poi.coordinates)
        .addTo(map);
    });
  }

  function showMeetupPopup(poi) {
    new maplibregl.Popup({ closeButton: true, offset: 14 })
      .setLngLat(poi.coordinates)
      .setHTML(`<div style="font-family:'DM Sans',sans-serif;font-size:13px;font-weight:600">${poi.name}</div>`)
      .addTo(map);
  }

  // ── TRAIL SELECTION ───────────────────────────────────────
  function selectTrail(trailId) {
    const trail = COLLICO_DATA.trails.find(t => t.id === trailId);
    if (!trail) return;

    hideTapHint();

    // Highlight selected, dim others
    COLLICO_DATA.trails.forEach(tr => {
      const isActive = tr.id === trailId;
      map.setPaintProperty(`lyr-${tr.id}`, 'line-opacity', isActive ? 1 : 0.25);
      map.setPaintProperty(`lyr-${tr.id}`, 'line-width', isActive ? 4.5 : 2.5);
      map.setPaintProperty(`lyr-${tr.id}-bg`, 'line-opacity', isActive ? 0.4 : 0.1);
    });

    activeTrail = trailId;
    showPopup(trail);
  }

  function deselectTrail() {
    COLLICO_DATA.trails.forEach(tr => {
      map.setPaintProperty(`lyr-${tr.id}`, 'line-opacity', 0.9);
      map.setPaintProperty(`lyr-${tr.id}`, 'line-width', 3);
      map.setPaintProperty(`lyr-${tr.id}-bg`, 'line-opacity', 0.25);
    });
    activeTrail = null;
  }

  // ── POPUP ────────────────────────────────────────────────
  function showPopup(trail) {
    const popup = $('trail-popup');
    const content = $('popup-content');

    const diffClass = trail.difficulty === 'facil' ? 'easy' : trail.difficulty === 'dificil' ? 'dificil' : 'media';
    const diffLabel = t(trail.difficulty) || t('media');
    const distLabel = trail.dist_km >= 1
      ? `${trail.dist_km.toFixed(1)} km`
      : `${Math.round(trail.dist_km * 1000)} m`;

    const trailStart =
    const dirLabel = trail.direction ? t(trail.direction) : t('unknown');
    const specLabel = trail.specialty ? String(trail.specialty) : '';
    const trailStart = trail.coordinates[0];
    const mapsUrl = `https://www.google.com/maps/dir/?api=1&destination=${trailStart[1]},${trailStart[0]}&travelmode=driving`;

    content.innerHTML = `
      <div class="popup-color-bar" style="background:${trail.color}"></div>
      <div class="popup-name">${trail.name}</div>${specLabel ? `<div class="popup-meta">${t("specialty")}: ${specLabel}</div>` : ""}
      <div class="popup-stats">
        <div class="popup-stat">
          <div class="popup-stat-val">${distLabel}</div>
          <div class="popup-stat-lbl">${t('distance')}</div>
        </div>
        <div class="popup-stat">
          <div class="popup-stat-val ${diffClass}">${diffLabel}</div>
          <div class="popup-stat-lbl">${t('difficulty')}</div>
        </div>
        <div class="popup-stat">
          <div class="popup-stat-val">${dirLabel}</div>
          <div class="popup-stat-lbl">${t("direction")}</div>
        </div>
      </div>
      <div class="popup-actions">
        <button class="popup-btn primary" onclick="window.collicoApp.fitTrail()">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/>
          </svg>
          ${t('focusTrail')}
        </button>
        <a class="popup-btn" href="${mapsUrl}" target="_blank" rel="noopener">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <polygon points="3 11 22 2 13 21 11 13 3 11"/>
          </svg>
          ${t('howToGet')}
        </a>
      </div>
    `;

    popup.classList.remove('hidden');
  }

  function closePopup() {
    $('trail-popup').classList.add('hidden');
    deselectTrail();
    showTapHint();
  }

  // ── TAP HINT ─────────────────────────────────────────────
  function showTapHint() {
    const hint = $('tap-hint') || createTapHint();
    hint.textContent = t('tapHint');
    hint.classList.remove('hidden');
    // Auto-hide after 5s
    clearTimeout(tapHintTimer);
    tapHintTimer = setTimeout(() => hint.classList.add('hidden'), 5000);
  }

  function hideTapHint() {
    clearTimeout(tapHintTimer);
    const hint = $('tap-hint');
    if (hint) hint.classList.add('hidden');
  }

  function createTapHint() {
    const el = document.createElement('div');
    el.id = 'tap-hint';
    el.className = 'tap-hint';
    document.body.appendChild(el);
    return el;
  }

  // ── FIT TRAIL ─────────────────────────────────────────────
  function fitTrail(trailId) {
    const id = trailId || activeTrail;
    const trail = COLLICO_DATA.trails.find(t => t.id === id);
    if (!trail) return;

    const lngs = trail.coordinates.map(c => c[0]);
    const lats = trail.coordinates.map(c => c[1]);

    map.fitBounds(
      [[Math.min(...lngs), Math.min(...lats)], [Math.max(...lngs), Math.max(...lats)]],
      { padding: { top: 60, bottom: 200, left: 24, right: 24 }, duration: 700, maxZoom: 16 }
    );
  }

  // ── LOADER ───────────────────────────────────────────────

  function startLoadWatchdog() {
    stopLoadWatchdog();
    // If the map hasn't become usable within a reasonable time,
    // show a gentle banner — without blocking the experience.
    loadWatchdog = setTimeout(() => {
      fadeLoader(true);
      showMapError('El mapa está tardando demasiado en cargar. Verifica tu conexión y vuelve a intentar.');
    }, 6500);
  }

  function stopLoadWatchdog() {
    if (loadWatchdog) {
      clearTimeout(loadWatchdog);
      loadWatchdog = null;
    }
  }

  function showMapError(message) {
    // Creates (or updates) a small banner without blocking the map.
    let banner = document.getElementById('map-error');
    if (!banner) {
      banner = document.createElement('div');
      banner.id = 'map-error';
      banner.style.cssText = [
        'position:fixed', 'left:14px', 'right:14px', 'bottom:14px',
        'z-index:950', 'padding:12px 12px', 'border-radius:14px',
        'background:rgba(14,18,14,0.88)', 'color:#fff',
        'font-family:DM Sans,system-ui,sans-serif', 'font-size:13px',
        'box-shadow:0 10px 30px rgba(0,0,0,0.25)',
        'backdrop-filter: blur(6px)',
        'display:flex', 'gap:10px', 'align-items:center', 'justify-content:space-between'
      ].join(';');

      const msg = document.createElement('div');
      msg.id = 'map-error-msg';
      msg.style.cssText = 'line-height:1.25;';

      const actions = document.createElement('div');
      actions.style.cssText = 'display:flex;gap:8px;flex-shrink:0;';

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = 'Recargar';
      btn.style.cssText = [
        'border:0', 'border-radius:12px', 'padding:8px 10px',
        'background:#2dc653', 'color:#061207', 'font-weight:800',
        'cursor:pointer'
      ].join(';');
      btn.addEventListener('click', () => location.reload());

      const close = document.createElement('button');
      close.type = 'button';
      close.textContent = '×';
      close.setAttribute('aria-label','Cerrar');
      close.style.cssText = [
        'border:0', 'border-radius:12px', 'padding:8px 10px',
        'background:rgba(255,255,255,0.12)', 'color:#fff',
        'font-weight:900', 'cursor:pointer'
      ].join(';');
      close.addEventListener('click', () => banner.remove());

      actions.appendChild(btn);
      actions.appendChild(close);

      banner.appendChild(msg);
      banner.appendChild(actions);
      document.body.appendChild(banner);
    }
    const msgEl = document.getElementById('map-error-msg');
    if (msgEl) msgEl.textContent = message;
  }
  function fadeLoader(immediate = false) {
    const loader = $('loader');
    if (!loader) return;
    const delay = immediate ? 0 : 500;
    setTimeout(() => {
      loader.classList.add('out');
      setTimeout(() => loader.remove(), 600);
    }, delay);
  }

  // ── BUTTONS ──────────────────────────────────────────────
  function initButtons() {
    // Language toggle
    $('lang-btn').addEventListener('click', () => {
      lang = lang === 'es' ? 'en' : 'es';
      $('lang-label').textContent = lang.toUpperCase();
      updateTexts();
      // Refresh popup if open
      if (activeTrail) {
        const trail = COLLICO_DATA.trails.find(t => t.id === activeTrail);
        if (trail) showPopup(trail);
      }
    });

    // Location
    $('location-btn').addEventListener('click', requestLocation);

    // Safety
    $('safety-btn').addEventListener('click', openSafety);
    $('safety-close').addEventListener('click', closeSafety);
    $('overlay').addEventListener('click', closeSafety);

    // Popup close
    $('popup-close').addEventListener('click', closePopup);
  }

  function updateTexts() {
    const el = id => document.getElementById(id);
    el('txt-safety-title') && (el('txt-safety-title').textContent = t('safetyTitle'));
    el('txt-safety-notice') && (el('txt-safety-notice').textContent = t('safetyNotice'));
    el('txt-location-label') && (el('txt-location-label').textContent = t('locationLabel'));
    el('txt-share-loc') && (el('txt-share-loc').textContent = t('shareLoc'));
    el('txt-emergency-label') && (el('txt-emergency-label').textContent = t('emergencyLabel'));
    el('txt-meetup-label') && (el('txt-meetup-label').textContent = t('meetupLabel'));
    const hint = $('tap-hint');
    if (hint && !hint.classList.contains('hidden')) hint.textContent = t('tapHint');
  }

  // ── LOCATION ─────────────────────────────────────────────
  function requestLocation() {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(pos => {
      const lnglat = [pos.coords.longitude, pos.coords.latitude];
      if (userMarker) userMarker.remove();
      const el = document.createElement('div');
      el.style.cssText = [
        'width:14px','height:14px','border-radius:50%',
        'background:#1d7bff','border:2.5px solid white',
        'box-shadow:0 0 0 4px rgba(29,123,255,0.25)',
      ].join(';');
      userMarker = new maplibregl.Marker({ element: el })
        .setLngLat(lnglat)
        .addTo(map);
      map.flyTo({ center: lnglat, zoom: 15, duration: 700 });
    });
  }

  // ── SAFETY ───────────────────────────────────────────────
  function initSafety() {
    // Meetup points (cruces from POIs)
    const list = $('meetup-list');
    const meetups = COLLICO_DATA.pois.filter(p => p.type === 'cruce');
    if (meetups.length > 0) {
      meetups.forEach(poi => {
        const item = document.createElement('div');
        item.className = 'meetup-item';
        item.innerHTML = `<div class="meetup-dot"></div><span>${poi.name}</span>`;
        item.addEventListener('click', () => {
          map.flyTo({ center: poi.coordinates, zoom: 16, duration: 600 });
          closeSafety();
        });
        list.appendChild(item);
      });
    } else {
      $('meetup-block').style.display = 'none';
    }

    // Share location
    $('share-location-btn').addEventListener('click', () => {
      const status = $('location-status');
      if (!navigator.geolocation) { status.textContent = t('locError'); return; }
      status.textContent = t('locGetting');
      navigator.geolocation.getCurrentPosition(pos => {
        const url = `https://maps.google.com/?q=${pos.coords.latitude},${pos.coords.longitude}`;
        const msg = `📍 ${url}`;
        if (navigator.share) {
          navigator.share({ title: 'Parque Collico — Mi ubicación', text: msg, url });
        } else {
          navigator.clipboard.writeText(url).then(() => {
            status.textContent = t('locCopied');
            setTimeout(() => { status.textContent = ''; }, 3000);
          });
        }
      }, () => { status.textContent = t('locError'); });
    });
  }

  function openSafety() {
    $('safety-panel').classList.add('open');
    $('overlay').classList.remove('hidden');
  }

  function closeSafety() {
    $('safety-panel').classList.remove('open');
    $('overlay').classList.add('hidden');
  }

  // ── PUBLIC API (accessible from Lovable parent via postMessage or iframe) ──
  window.collicoApp = {
    fitTrail: (id) => fitTrail(id),
    selectTrail: (id) => { selectTrail(id); fitTrail(id); },
    setLang: (l) => { lang = l; $('lang-label').textContent = l.toUpperCase(); updateTexts(); },
    getTrails: () => COLLICO_DATA.trails.map(t => ({ id: t.id, name: t.name, dist_km: t.dist_km })),
  };

  // Listen for messages from Lovable parent frame
  window.addEventListener('message', e => {
    const { action, payload } = e.data || {};
    if (!action) return;
    if (action === 'selectTrail' && payload) window.collicoApp.selectTrail(payload);
    if (action === 'setLang' && payload) window.collicoApp.setLang(payload);
    if (action === 'fitBounds') map && map.fitBounds(COLLICO_DATA.park.bounds, { padding: 40, duration: 800 });
  });

})();