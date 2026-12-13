/**
 * src/lib/geoCoordinates.ts
 * TGP Graph Engine v3 — Diccionario de geolocalización histórica 1:1, satélites anti-colisión (Force-Geo)
 * y generador de curvas geodésicas para TGP Bento Hubs.
 */

export type LatLngTuple = [number, number];

export interface ResolvedCityLocation {
  cityName: string;
  anchorCoords: LatLngTuple;
}

// Diccionario de Centros Históricos e Intelectuales del Mundo Antiguo, Medieval y Moderno
export const HISTORICAL_CITIES: Record<string, { displayName: string; coords: LatLngTuple }> = {
  // Península Ibérica (Escuela de Toledo, Córdoba, etc.)
  'toledo': { displayName: 'Toledo', coords: [39.8628, -4.0273] },
  'cordoba': { displayName: 'Córdoba', coords: [37.8882, -4.7794] },
  'sevilla': { displayName: 'Sevilla', coords: [37.3891, -5.9845] },
  'salamanca': { displayName: 'Salamanca', coords: [40.9701, -5.6635] },
  'granada': { displayName: 'Granada', coords: [37.1773, -3.5986] },
  'madrid': { displayName: 'Madrid', coords: [40.4168, -3.7038] },
  'lisboa': { displayName: 'Lisboa', coords: [38.7223, -9.1393] },
  'coimbra': { displayName: 'Coímbra', coords: [40.2033, -8.4103] },

  // Italia y Sicilia (Corte de Federico II en Palermo, Roma, Nápoles, Pisa, Florencia)
  'palermo': { displayName: 'Palermo', coords: [38.1157, 13.3615] },
  'sicilia': { displayName: 'Palermo (Sicilia)', coords: [38.1157, 13.3615] },
  'pisa': { displayName: 'Pisa', coords: [43.7228, 10.4017] },
  'roma': { displayName: 'Roma', coords: [41.8986, 12.4768] },
  'rome': { displayName: 'Roma', coords: [41.8986, 12.4768] },
  'florencia': { displayName: 'Florencia', coords: [43.7696, 11.2558] },
  'firenze': { displayName: 'Florencia', coords: [43.7696, 11.2558] },
  'venecia': { displayName: 'Venecia', coords: [45.4408, 12.3155] },
  'venice': { displayName: 'Venecia', coords: [45.4408, 12.3155] },
  'napoles': { displayName: 'Nápoles', coords: [40.8518, 14.2681] },
  'napoli': { displayName: 'Nápoles', coords: [40.8518, 14.2681] },
  'stilo': { displayName: 'Stilo (Calabria)', coords: [38.4800, 16.4670] },
  'calabria': { displayName: 'Stilo (Calabria)', coords: [38.4800, 16.4670] },
  'padua': { displayName: 'Padua', coords: [45.4064, 11.8768] },
  'bolonia': { displayName: 'Bolonia', coords: [44.4949, 11.3426] },
  'milan': { displayName: 'Milán', coords: [45.4642, 9.1900] },
  'salerno': { displayName: 'Salerno', coords: [40.6824, 14.7681] },

  // Islas Británicas y Francia
  'cambridge': { displayName: 'Cambridge', coords: [52.2053, 0.1218] },
  'oxford': { displayName: 'Oxford', coords: [51.7520, -1.2577] },
  'londres': { displayName: 'Londres', coords: [51.5074, -0.1278] },
  'london': { displayName: 'Londres', coords: [51.5074, -0.1278] },
  'woolsthorpe': { displayName: 'Woolsthorpe', coords: [52.8080, -0.6270] },
  'edimburgo': { displayName: 'Edimburgo', coords: [55.9533, -3.1883] },
  'dublin': { displayName: 'Dublín', coords: [53.3498, -6.2603] },
  'paris': { displayName: 'París', coords: [48.8566, 2.3522] },

  // Europa Central, Alemania, Prusia (Königsberg de Kant) y Países Bajos
  'konigsberg': { displayName: 'Königsberg', coords: [54.7104, 20.4522] },
  'kaliningrado': { displayName: 'Königsberg', coords: [54.7104, 20.4522] },
  'hannover': { displayName: 'Hannover', coords: [52.3759, 9.7320] },
  'leipzig': { displayName: 'Leipzig', coords: [51.3397, 12.3731] },
  'geisa': { displayName: 'Geisa / Fulda', coords: [50.7139, 9.9525] },
  'fulda': { displayName: 'Fulda', coords: [50.5528, 9.6756] },
  'frankfurt': { displayName: 'Fráncfort', coords: [50.1109, 8.6821] },
  'nuremberg': { displayName: 'Núremberg', coords: [49.4521, 11.0767] },
  'berlin': { displayName: 'Berlín', coords: [52.5200, 13.4050] },
  'viena': { displayName: 'Viena', coords: [48.2082, 16.3738] },
  'praga': { displayName: 'Praga', coords: [50.0755, 14.4378] },
  'prague': { displayName: 'Praga', coords: [50.0755, 14.4378] },
  'amsterdam': { displayName: 'Ámsterdam', coords: [52.3676, 4.9041] },
  'leiden': { displayName: 'Leiden', coords: [52.1601, 4.4970] },
  'la haya': { displayName: 'La Haya', coords: [52.0705, 4.3007] },
  'rotterdam': { displayName: 'Róterdam', coords: [51.9244, 4.4777] },
  'basilea': { displayName: 'Basilea', coords: [47.5596, 7.5886] },
  'basel': { displayName: 'Basilea', coords: [47.5596, 7.5886] },
  'ginebra': { displayName: 'Ginebra', coords: [46.2044, 6.1432] },
  'zurich': { displayName: 'Zúrich', coords: [47.3769, 8.5417] },
  'torun': { displayName: 'Toruń', coords: [53.0138, 18.5984] },
  'cracovia': { displayName: 'Cracovia', coords: [50.0647, 19.9450] },

  // Mediterráneo Oriental y Mundo Islámico
  'atenas': { displayName: 'Atenas', coords: [37.9838, 23.7275] },
  'alejandria': { displayName: 'Alejandría', coords: [31.2001, 29.9187] },
  'constantinopla': { displayName: 'Constantinopla', coords: [41.0082, 28.9784] },
  'bagdad': { displayName: 'Bagdad', coords: [33.3152, 44.3661] },
  'damasco': { displayName: 'Damasco', coords: [33.5138, 36.2765] },
  'el cairo': { displayName: 'El Cairo', coords: [30.0444, 31.2357] },
  'jerusalen': { displayName: 'Jerusalén', coords: [31.7683, 35.2137] },
  'isfahan': { displayName: 'Isfahán', coords: [32.6546, 51.6680] },
  'samarcanda': { displayName: 'Samarcanda', coords: [39.6542, 66.9597] },
  'bujara': { displayName: 'Bujará', coords: [39.7747, 64.4286] },

  // Mesoamérica y Civilización Maya (1:1 Georreferenciado)
  'mayapan': { displayName: 'Mayapán', coords: [20.6294, -89.4606] },
  'chichen itza': { displayName: 'Chichén Itzá', coords: [20.6843, -88.5678] },
  'chichen': { displayName: 'Chichén Itzá', coords: [20.6843, -88.5678] },
  'uxmal': { displayName: 'Uxmal', coords: [20.3594, -89.7714] },
  'tulum': { displayName: 'Tulum (Zamá)', coords: [20.2149, -87.4289] },
  'zama': { displayName: 'Tulum (Zamá)', coords: [20.2149, -87.4289] },
  'izamal': { displayName: 'Izamal', coords: [20.9333, -89.0167] },
  'coba': { displayName: 'Cobá', coords: [20.4947, -87.7361] },
  'dzibilchaltun': { displayName: 'Dzibilchaltún', coords: [21.0911, -89.5969] },
  'tikal': { displayName: 'Tikal', coords: [17.2220, -89.6237] },
  'mutul': { displayName: 'Tikal (Mutul)', coords: [17.2220, -89.6237] },
  'calakmul': { displayName: 'Calakmul', coords: [18.1053, -89.8108] },
  'kaanul': { displayName: 'Calakmul (Kaanu’l)', coords: [18.1053, -89.8108] },
  'palenque': { displayName: 'Palenque', coords: [17.4838, -92.0460] },
  'lakamha': { displayName: 'Palenque (Lakamha’)', coords: [17.4838, -92.0460] },
  'yaxchilan': { displayName: 'Yaxchilán', coords: [16.8997, -90.9639] },
  'piedras negras': { displayName: 'Piedras Negras', coords: [17.1667, -91.2625] },
  'yokib': { displayName: 'Piedras Negras (Yo’ki’b)', coords: [17.1667, -91.2625] },
  'caracol': { displayName: 'Caracol', coords: [16.7639, -89.1175] },
  'oxwitza': { displayName: 'Caracol (Oxwitza’)', coords: [16.7639, -89.1175] },
  'copan': { displayName: 'Copán', coords: [14.8400, -89.1406] },
  'oxwitik': { displayName: 'Copán (Oxwitik)', coords: [14.8400, -89.1406] },
  'quirigua': { displayName: 'Quiriguá', coords: [15.2678, -89.0436] },
  'yucatan': { displayName: 'Península de Yucatán', coords: [20.6500, -89.1000] },
  'peten': { displayName: 'Cuenca del Petén', coords: [16.9500, -89.9000] },
  'chiapas': { displayName: 'Tierras Altas de Chiapas', coords: [16.7500, -92.6500] },
  'usumacinta': { displayName: 'Cuenca del Usumacinta', coords: [17.0000, -91.1000] },
  'mesoamerica': { displayName: 'Mesoamérica Maya', coords: [19.2000, -89.5000] },

  // Estaciones Globales de la Tesis "Hacia la Civilización Madre" (1462-1882)
  'viterbo': { displayName: 'Viterbo', coords: [42.4207, 12.1077] },
  'santo domingo': { displayName: 'Santo Domingo', coords: [18.4861, -69.9312] },
  'lima': { displayName: 'Lima', coords: [-12.0464, -77.0428] },
  'ciudad de mexico': { displayName: 'Ciudad de México', coords: [19.4326, -99.1332] },
  'mexico': { displayName: 'Ciudad de México', coords: [19.4326, -99.1332] },
  'upsala': { displayName: 'Upsala', coords: [59.8586, 17.6389] },
  'uppsala': { displayName: 'Upsala', coords: [59.8586, 17.6389] },
  'quebec': { displayName: 'Quebec', coords: [46.8139, -71.2080] },
  'calcuta': { displayName: 'Calcuta', coords: [22.5726, 88.3639] },
  'kolkata': { displayName: 'Calcuta', coords: [22.5726, 88.3639] },
  'heidelberg': { displayName: 'Heidelberg', coords: [49.3988, 8.6724] },
  'nueva york': { displayName: 'Nueva York', coords: [40.7128, -74.0060] },
  'new york': { displayName: 'Nueva York', coords: [40.7128, -74.0060] }
};

// Mapeo directo de figuras históricas y hubs a su ciudad histórica primordial
export const INTELLECTUAL_CENTERS: Record<string, { cityName: string; coords: LatLngTuple }> = {
  // Siglo XIII: Toledo y Palermo
  'alfonso x': { cityName: 'Toledo', coords: [39.8628, -4.0273] },
  'yehuda ben moshe': { cityName: 'Toledo', coords: [39.8628, -4.0273] },
  'gerardo de cremona': { cityName: 'Toledo', coords: [39.8628, -4.0273] },
  'escuela de traductores de toledo': { cityName: 'Toledo', coords: [39.8628, -4.0273] },
  'federico ii': { cityName: 'Palermo', coords: [38.1157, 13.3615] },
  'corte de federico ii': { cityName: 'Palermo', coords: [38.1157, 13.3615] },
  'michael scot': { cityName: 'Palermo', coords: [38.1157, 13.3615] },
  'fibonacci': { cityName: 'Pisa', coords: [43.7228, 10.4017] },
  'leonardo de pisa': { cityName: 'Pisa', coords: [43.7228, 10.4017] },

  // Siglos XVI-XVIII: Hermetismo, Revolución Científica e Ilustración
  'athanasius kircher': { cityName: 'Roma', coords: [41.8986, 12.4768] },
  'giordano bruno': { cityName: 'Roma', coords: [41.8986, 12.4768] },
  'tommaso campanella': { cityName: 'Nápoles', coords: [40.8518, 14.2681] },
  'isaac newton': { cityName: 'Cambridge', coords: [52.2053, 0.1218] },
  'robert boyle': { cityName: 'Londres', coords: [51.5074, -0.1278] },
  'francis bacon': { cityName: 'Londres', coords: [51.5074, -0.1278] },
  'john dee': { cityName: 'Londres', coords: [51.5074, -0.1278] },
  'robert fludd': { cityName: 'Londres', coords: [51.5074, -0.1278] },
  'john locke': { cityName: 'Oxford', coords: [51.7520, -1.2577] },
  'gottfried wilhelm leibniz': { cityName: 'Hannover', coords: [52.3759, 9.7320] },
  'leibniz': { cityName: 'Hannover', coords: [52.3759, 9.7320] },
  'immanuel kant': { cityName: 'Königsberg', coords: [54.7104, 20.4522] },
  'kant': { cityName: 'Königsberg', coords: [54.7104, 20.4522] },
  'rene descartes': { cityName: 'París', coords: [48.8566, 2.3522] },
  'descartes': { cityName: 'París', coords: [48.8566, 2.3522] },
  'baruch spinoza': { cityName: 'Ámsterdam', coords: [52.3676, 4.9041] },
  'spinoza': { cityName: 'Ámsterdam', coords: [52.3676, 4.9041] },
  'marsilio ficino': { cityName: 'Florencia', coords: [43.7696, 11.2558] },
  'pico della mirandola': { cityName: 'Florencia', coords: [43.7696, 11.2558] },
  'galileo galilei': { cityName: 'Florencia', coords: [43.7696, 11.2558] },
  'johannes kepler': { cityName: 'Praga', coords: [50.0755, 14.4378] },
  'nicolas copernico': { cityName: 'Toruń', coords: [53.0138, 18.5984] },
  'averroes': { cityName: 'Córdoba', coords: [37.8882, -4.7794] },
  'avicena': { cityName: 'Bujará', coords: [39.7747, 64.4286] },
  'maimonides': { cityName: 'El Cairo', coords: [30.0444, 31.2357] },
  'hermetismo': { cityName: 'Roma', coords: [41.8986, 12.4768] },
  'revolucion cientifica': { cityName: 'Cambridge', coords: [52.2053, 0.1218] },
  'utopias': { cityName: 'Nápoles', coords: [40.8518, 14.2681] },

  // Civilización Maya y Mesoamérica (1:1 Georreferenciado)
  'liga de mayapan': { cityName: 'Mayapán', coords: [20.6294, -89.4606] },
  'postclasico maya': { cityName: 'Mayapán', coords: [20.6294, -89.4606] },
  'posclasico maya': { cityName: 'Mayapán', coords: [20.6294, -89.4606] },
  'ciudades mayas': { cityName: 'Mayapán', coords: [20.6294, -89.4606] },
  'ciudades del postclasico': { cityName: 'Mayapán', coords: [20.6294, -89.4606] },
  'ciudades del posclasico': { cityName: 'Mayapán', coords: [20.6294, -89.4606] },
  'clasico maya': { cityName: 'Tikal', coords: [17.2220, -89.6237] },
  'guerra de las estrellas': { cityName: 'Tikal', coords: [17.2220, -89.6237] },
  'pakal': { cityName: 'Palenque', coords: [17.4838, -92.0460] },
  'kinich janaab pakal': { cityName: 'Palenque', coords: [17.4838, -92.0460] },
  'ah xupan xiu': { cityName: 'Uxmal', coords: [20.3594, -89.7714] }
};

function normalizeStr(text: string): string {
  return (text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

function hashString(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    hash |= 0;
  }
  return Math.abs(hash);
}

/**
 * Resuelve la ciudad histórica exacta y su coordenada ancla 1:1 (sin jitter aleatorio).
 */
export function resolveCityAnchor(node: {
  id?: string;
  label: string;
  city_name?: string | null;
  lat?: number | null;
  lng?: number | null;
  region?: string | null;
  metadata_json?: string;
  type?: string;
}): ResolvedCityLocation {
  // 1. Coordenadas y ciudad explícitas en la fila de D1 (v3)
  if (typeof node.lat === 'number' && typeof node.lng === 'number' && !Number.isNaN(node.lat) && !Number.isNaN(node.lng)) {
    const cityLabel = node.city_name || node.region?.split('/')[0]?.trim() || node.label;
    // Si la ciudad está en el diccionario, unificar el punto de anclaje de la ciudad para agrupar satélites
    const normCity = normalizeStr(cityLabel);
    if (HISTORICAL_CITIES[normCity]) {
      return {
        cityName: HISTORICAL_CITIES[normCity].displayName,
        anchorCoords: HISTORICAL_CITIES[normCity].coords
      };
    }
    return {
      cityName: cityLabel,
      anchorCoords: [node.lat, node.lng]
    };
  }

  // 2. Ciudad explícita sin lat/lng
  if (node.city_name) {
    const normCity = normalizeStr(node.city_name);
    if (HISTORICAL_CITIES[normCity]) {
      return {
        cityName: HISTORICAL_CITIES[normCity].displayName,
        anchorCoords: HISTORICAL_CITIES[normCity].coords
      };
    }
  }

  // 3. Coordenadas en metadata_json
  if (node.metadata_json) {
    try {
      const meta = JSON.parse(node.metadata_json);
      if (typeof meta.lat === 'number' && typeof meta.lng === 'number') {
        return {
          cityName: meta.city || node.city_name || node.region || node.label,
          anchorCoords: [meta.lat, meta.lng]
        };
      }
      if (meta.city && typeof meta.city === 'string') {
        const normCity = normalizeStr(meta.city);
        if (HISTORICAL_CITIES[normCity]) {
          return {
            cityName: HISTORICAL_CITIES[normCity].displayName,
            anchorCoords: HISTORICAL_CITIES[normCity].coords
          };
        }
      }
    } catch {}
  }

  // 4. Coincidencia en INTELLECTUAL_CENTERS por nombre de pensador o hub
  const normLabel = normalizeStr(node.label);
  for (const [key, info] of Object.entries(INTELLECTUAL_CENTERS)) {
    if (normLabel.includes(key) || key.includes(normLabel)) {
      return {
        cityName: info.cityName,
        anchorCoords: info.coords
      };
    }
  }

  // 5. Coincidencia por región o etiqueta contra HISTORICAL_CITIES
  const searchPool = `${normLabel} ${normalizeStr(node.region || '')}`;
  for (const [cityKey, info] of Object.entries(HISTORICAL_CITIES)) {
    if (searchPool.includes(cityKey)) {
      return {
        cityName: info.displayName,
        anchorCoords: info.coords
      };
    }
  }

  // 5b. Fallback Mesoamérica / Civilización Maya si el nodo o región contiene términos mayas
  if (/maya|yucat|peten|mesoam|posclasic|postclasic|chiap|guatemal|usumacint|mexic|cocom|tutul|kaanul|mutul|lakamha|oxwitik|tikal|calakmul|palenque|uxmal|chichen/.test(searchPool)) {
    const seed = hashString(node.id || node.label);
    const baseLat = 18.5 + ((seed % 1000) / 1000) * 2.5;
    const baseLng = -90.5 + (((seed >> 3) % 1000) / 1000) * 2.0;
    return {
      cityName: node.region || 'Península de Yucatán (Mesoamérica)',
      anchorCoords: [parseFloat(baseLat.toFixed(4)), parseFloat(baseLng.toFixed(4))]
    };
  }

  // 6. Fallback determinista en Europa Mediterránea (solo para temática europea/clásica)
  const seed = hashString(node.id || node.label);
  const baseLat = 39.0 + ((seed % 1000) / 1000) * 11.0;
  const baseLng = -3.0 + (((seed >> 3) % 1000) / 1000) * 18.0;
  return {
    cityName: node.region || 'Europa',
    anchorCoords: [parseFloat(baseLat.toFixed(4)), parseFloat(baseLng.toFixed(4))]
  };
}

/**
 * Compatibilidad heredada: devuelve LatLngTuple para cualquier nodo.
 */
export function resolveNodeCoordinates(node: {
  id?: string;
  label: string;
  city_name?: string | null;
  lat?: number | null;
  lng?: number | null;
  region?: string | null;
  metadata_json?: string;
  type?: string;
}): LatLngTuple {
  return resolveCityAnchor(node).anchorCoords;
}

/**
 * Calcula posiciones orbitales anti-colisión (Force-Geo Satellites) para los pensadores
 * que comparten la misma ciudad histórica (ej. Alfonso X, Yehuda ben Moshe y Gerardo de Cremona en Toledo).
 * Devuelve tanto los anclajes de ciudad (1 a 1) como la coordenada satélite de cada pensador.
 */
export function computeCitySatelliteLayout<T extends {
  id: string;
  label: string;
  city_name?: string | null;
  lat?: number | null;
  lng?: number | null;
  region?: string | null;
  metadata_json?: string;
}>(nodes: T[]): {
  cityAnchors: Array<{
    cityKey: string;
    cityName: string;
    coords: LatLngTuple;
    memberIds: string[];
    memberLabels: string[];
  }>;
  nodePositions: Map<string, {
    satelliteCoords: LatLngTuple;
    cityAnchorCoords: LatLngTuple;
    cityName: string;
    isMultiThinkerCity: boolean;
  }>;
} {
  const cityGroups = new Map<
    string,
    {
      cityName: string;
      anchorCoords: LatLngTuple;
      members: T[];
    }
  >();

  for (const node of nodes) {
    const resolved = resolveCityAnchor(node);
    const key = normalizeStr(resolved.cityName);
    const existing = cityGroups.get(key);
    if (existing) {
      existing.members.push(node);
    } else {
      cityGroups.set(key, {
        cityName: resolved.cityName,
        anchorCoords: resolved.anchorCoords,
        members: [node]
      });
    }
  }

  // Determinar la dispersión geográfica global del subconjunto para calibrar el radio orbital
  const allAnchors = Array.from(cityGroups.values()).map((g) => g.anchorCoords);
  let latSpan = 0;
  let lngSpan = 0;
  if (allAnchors.length > 1) {
    const lats = allAnchors.map((c) => c[0]);
    const lngs = allAnchors.map((c) => c[1]);
    latSpan = Math.max(...lats) - Math.min(...lats);
    lngSpan = Math.max(...lngs) - Math.min(...lngs);
  }
  const maxSpan = Math.max(latSpan, lngSpan);
  // Si estamos haciendo zoom a una sola ciudad o región pequeña (ej. Toledo o Palermo),
  // usamos un radio orbital fino (0.045° ~ 4.5km) para nivel urbano; si es continental, usamos 0.55°
  const baseRadius = maxSpan < 1.5 ? 0.042 : maxSpan < 6 ? 0.18 : 0.52;

  const cityAnchors: Array<{
    cityKey: string;
    cityName: string;
    coords: LatLngTuple;
    memberIds: string[];
    memberLabels: string[];
  }> = [];

  const nodePositions = new Map<
    string,
    {
      satelliteCoords: LatLngTuple;
      cityAnchorCoords: LatLngTuple;
      cityName: string;
      isMultiThinkerCity: boolean;
    }
  >();

  for (const [cityKey, group] of cityGroups.entries()) {
    const count = group.members.length;
    cityAnchors.push({
      cityKey,
      cityName: group.cityName,
      coords: group.anchorCoords,
      memberIds: group.members.map((m) => m.id),
      memberLabels: group.members.map((m) => m.label)
    });

    if (count === 1) {
      const m = group.members[0];
      // Desplazamiento mínimo para que el medallón quede justo al lado del pin de su ciudad
      const singleOffsetLat = group.anchorCoords[0] + baseRadius * 0.35;
      const singleOffsetLng = group.anchorCoords[1] + baseRadius * 0.45;
      nodePositions.set(m.id, {
        satelliteCoords: [
          parseFloat(singleOffsetLat.toFixed(4)),
          parseFloat(singleOffsetLng.toFixed(4))
        ],
        cityAnchorCoords: group.anchorCoords,
        cityName: group.cityName,
        isMultiThinkerCity: false
      });
    } else {
      // Anillo Satélite Force-Geo equidistante alrededor del centro histórico de la ciudad
      const ringRadius = baseRadius * (1 + Math.min(count, 6) * 0.12);
      // Corrección por coseno de latitud para que el círculo sea visualmente redondo en proyección Mercator
      const cosLat = Math.max(0.45, Math.cos((group.anchorCoords[0] * Math.PI) / 180));

      group.members.forEach((m, idx) => {
        const angle = (2 * Math.PI * idx) / count - Math.PI / 4;
        const satLat = group.anchorCoords[0] + Math.sin(angle) * ringRadius;
        const satLng = group.anchorCoords[1] + (Math.cos(angle) * ringRadius) / cosLat;

        nodePositions.set(m.id, {
          satelliteCoords: [
            parseFloat(satLat.toFixed(4)),
            parseFloat(satLng.toFixed(4))
          ],
          cityAnchorCoords: group.anchorCoords,
          cityName: group.cityName,
          isMultiThinkerCity: true
        });
      });
    }
  }

  return { cityAnchors, nodePositions };
}

/**
 * Genera una curva geodésica Bézier cuadrática entre dos coordenadas para Leaflet polyline.
 */
export function generateCurvedPath(
  start: LatLngTuple,
  end: LatLngTuple,
  curvature = 0.22,
  numPoints = 25
): LatLngTuple[] {
  const [lat1, lng1] = start;
  const [lat2, lng2] = end;

  const midLat = (lat1 + lat2) / 2;
  const midLng = (lng1 + lng2) / 2;

  const dLat = lat2 - lat1;
  const dLng = lng2 - lng1;
  const dist = Math.sqrt(dLat * dLat + dLng * dLng);

  if (dist < 0.005) {
    return [start, end];
  }

  let perpLat = -dLng / dist;
  let perpLng = dLat / dist;

  if (perpLat < 0) {
    perpLat = -perpLat;
    perpLng = -perpLng;
  }

  const arcHeight = Math.max(dist * curvature, Math.min(dist * 0.35, 0.45));
  const ctrlLat = midLat + perpLat * arcHeight;
  const ctrlLng = midLng + perpLng * arcHeight;

  const points: LatLngTuple[] = [];
  for (let i = 0; i <= numPoints; i++) {
    const t = i / numPoints;
    const invT = 1 - t;
    const lat = invT * invT * lat1 + 2 * invT * t * ctrlLat + t * t * lat2;
    const lng = invT * invT * lng1 + 2 * invT * t * ctrlLng + t * t * lng2;
    points.push([parseFloat(lat.toFixed(4)), parseFloat(lng.toFixed(4))]);
  }

  return points;
}
