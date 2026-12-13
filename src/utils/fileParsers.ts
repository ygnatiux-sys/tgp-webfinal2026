/**
 * src/utils/fileParsers.ts
 * Destilador de archivos geohistóricos en el navegador (Cliente) para TGP Bento Graph v4:
 * - Soporta .KMZ (ZIP con doc.kml), .KML (XML geográfico), .CSV y .GeoJSON / .JSON
 * - Normaliza puntos a un formato limpio ultraligero: { name, lat, lng, description, period, region, tags }
 * - Calcula estadísticas instantáneas (totalPoints, boundingBox, sampleTags) para guardar en la Bodega TGP
 *   o aplicar un Filtro Francotirador antes de enviar al Room del backend.
 */

import JSZip from 'jszip';
import * as toGeoJSON from '@tmcw/togeojson';
import Papa from 'papaparse';

export interface CleanGeoPoint {
  name: string;
  lat: number;
  lng: number;
  description?: string;
  period?: string;
  region?: string;
  tags?: string[];
}

export interface ParsedDatasetResult {
  fileName: string;
  sourceType: 'kmz' | 'kml' | 'csv' | 'geojson';
  points: CleanGeoPoint[];
  totalPoints: number;
  bbox: {
    minLat: number;
    maxLat: number;
    minLng: number;
    maxLng: number;
  };
  sampleTags: string[];
}

function stripHtmlTags(raw: string): string {
  if (!raw) return '';
  return raw
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 420);
}

function computeDatasetMeta(
  fileName: string,
  sourceType: 'kmz' | 'kml' | 'csv' | 'geojson',
  points: CleanGeoPoint[]
): ParsedDatasetResult {
  if (points.length === 0) {
    return {
      fileName,
      sourceType,
      points: [],
      totalPoints: 0,
      bbox: { minLat: 0, maxLat: 0, minLng: 0, maxLng: 0 },
      sampleTags: []
    };
  }

  let minLat = 90;
  let maxLat = -90;
  let minLng = 180;
  let maxLng = -180;
  const tagCounts = new Map<string, number>();

  for (const p of points) {
    if (p.lat < minLat) minLat = p.lat;
    if (p.lat > maxLat) maxLat = p.lat;
    if (p.lng < minLng) minLng = p.lng;
    if (p.lng > maxLng) maxLng = p.lng;
    for (const t of p.tags || []) {
      if (t) tagCounts.set(t, (tagCounts.get(t) || 0) + 1);
    }
  }

  const sampleTags = Array.from(tagCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 12)
    .map(([k]) => k);

  return {
    fileName,
    sourceType,
    points,
    totalPoints: points.length,
    bbox: {
      minLat: Number(minLat.toFixed(4)),
      maxLat: Number(maxLat.toFixed(4)),
      minLng: Number(minLng.toFixed(4)),
      maxLng: Number(maxLng.toFixed(4))
    },
    sampleTags
  };
}

function extractPointsFromGeoJSON(fc: any): CleanGeoPoint[] {
  const features = Array.isArray(fc?.features) ? fc.features : [];
  const points: CleanGeoPoint[] = [];

  for (const feat of features) {
    const geom = feat?.geometry;
    if (!geom) continue;

    let lng: number | null = null;
    let lat: number | null = null;

    if (geom.type === 'Point' && Array.isArray(geom.coordinates)) {
      lng = Number(geom.coordinates[0]);
      lat = Number(geom.coordinates[1]);
    } else if (
      (geom.type === 'LineString' || geom.type === 'MultiPoint') &&
      Array.isArray(geom.coordinates?.[0])
    ) {
      lng = Number(geom.coordinates[0][0]);
      lat = Number(geom.coordinates[0][1]);
    } else if (geom.type === 'Polygon' && Array.isArray(geom.coordinates?.[0]?.[0])) {
      lng = Number(geom.coordinates[0][0][0]);
      lat = Number(geom.coordinates[0][0][1]);
    }

    if (
      lat === null ||
      lng === null ||
      Number.isNaN(lat) ||
      Number.isNaN(lng) ||
      Math.abs(lat) > 90 ||
      Math.abs(lng) > 180
    ) {
      continue;
    }

    const props = feat.properties || {};
    const name = String(
      props.name || props.title || props.Name || props.TITLE || props.label || props.site || ''
    ).trim();
    if (!name) continue;

    const rawDesc = String(
      props.description || props.desc || props.Description || props.notes || props.summary || ''
    );
    const period = String(
      props.period || props.epoch || props.era || props.timePeriodsKeys || props.date || ''
    ).trim();
    const region = String(props.region || props.country || props.area || props.folder || '').trim();

    const tags: string[] = [];
    if (period) tags.push(period);
    if (region) tags.push(region);
    if (props.featureTypes) tags.push(String(props.featureTypes));
    if (Array.isArray(props.tags)) {
      for (const t of props.tags) tags.push(String(t));
    }

    points.push({
      name,
      lat: Number(lat.toFixed(5)),
      lng: Number(lng.toFixed(5)),
      description: stripHtmlTags(rawDesc),
      period: period || undefined,
      region: region || undefined,
      tags: tags.filter(Boolean).slice(0, 6)
    });
  }

  return points;
}

function parseKmlStringToPoints(kmlText: string): CleanGeoPoint[] {
  const parser = new DOMParser();
  const xmlDoc = parser.parseFromString(kmlText, 'text/xml');
  const geojson = toGeoJSON.kml(xmlDoc);
  return extractPointsFromGeoJSON(geojson);
}

function parseCsvStringToPoints(csvText: string): CleanGeoPoint[] {
  const parsed = Papa.parse<Record<string, any>>(csvText, {
    header: true,
    skipEmptyLines: true,
    dynamicTyping: true
  });

  const rows = parsed.data || [];
  const points: CleanGeoPoint[] = [];

  for (const row of rows) {
    const keys = Object.keys(row);
    const findCol = (patterns: RegExp[]) => {
      for (const pat of patterns) {
        const k = keys.find((col) => pat.test(col.trim()));
        if (k && row[k] !== undefined && row[k] !== null && String(row[k]).trim() !== '') {
          return row[k];
        }
      }
      return null;
    };

    const rawLat = findCol([/^(lat|latitude|reprlat|y|coord_lat|latitud)$/i, /lat/i]);
    const rawLng = findCol([/^(lng|lon|long|longitude|reprlong|x|coord_lon|longitud)$/i, /(lon|lng)/i]);
    const lat = Number(rawLat);
    const lng = Number(rawLng);

    if (Number.isNaN(lat) || Number.isNaN(lng) || (lat === 0 && lng === 0) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
      continue;
    }

    const nameVal = findCol([/^(name|title|label|site|nombre|place|city|toponimo)$/i, /(name|title|site)/i]);
    const name = String(nameVal || '').trim();
    if (!name) continue;

    const descVal = findCol([/^(description|desc|summary|notes|resumen|bio|context)$/i]);
    const periodVal = findCol([/^(period|epoch|era|timeperiods|timeperiodskeys|date|epoca|periodo)$/i]);
    const regionVal = findCol([/^(region|country|area|culture|pais|estado)$/i]);
    const tagsVal = findCol([/^(tags|category|type|featuretypes|temas|tipo)$/i]);

    const tags: string[] = [];
    if (periodVal) tags.push(String(periodVal).trim());
    if (regionVal) tags.push(String(regionVal).trim());
    if (tagsVal) {
      String(tagsVal)
        .split(/[,;|/]+/)
        .map((s) => s.trim())
        .filter(Boolean)
        .forEach((t) => tags.push(t));
    }

    points.push({
      name,
      lat: Number(lat.toFixed(5)),
      lng: Number(lng.toFixed(5)),
      description: stripHtmlTags(String(descVal || '')),
      period: periodVal ? String(periodVal).trim() : undefined,
      region: regionVal ? String(regionVal).trim() : undefined,
      tags: Array.from(new Set(tags)).slice(0, 6)
    });
  }

  return points;
}

/**
 * Parsea cualquier archivo .kmz, .kml, .csv o .geojson/.json en el cliente.
 */
export async function parseGeohistoricalFile(file: File): Promise<ParsedDatasetResult> {
  const lower = file.name.toLowerCase();

  if (lower.endsWith('.kmz')) {
    const buf = await file.arrayBuffer();
    const zip = await JSZip.loadAsync(buf);
    let allPoints: CleanGeoPoint[] = [];
    const kmlFiles = Object.keys(zip.files).filter((k) => k.toLowerCase().endsWith('.kml'));

    for (const kmlName of kmlFiles) {
      const kmlText = await zip.files[kmlName].async('string');
      const pts = parseKmlStringToPoints(kmlText);
      allPoints = allPoints.concat(pts);
    }
    return computeDatasetMeta(file.name, 'kmz', allPoints);
  }

  if (lower.endsWith('.kml')) {
    const text = await file.text();
    const points = parseKmlStringToPoints(text);
    return computeDatasetMeta(file.name, 'kml', points);
  }

  if (lower.endsWith('.geojson') || lower.endsWith('.json')) {
    const text = await file.text();
    const parsed = JSON.parse(text);
    const points = Array.isArray(parsed)
      ? (parsed as CleanGeoPoint[]).filter((p) => typeof p.lat === 'number' && typeof p.lng === 'number')
      : extractPointsFromGeoJSON(parsed);
    return computeDatasetMeta(file.name, 'geojson', points);
  }

  // Por defecto: CSV / TSV
  const text = await file.text();
  const points = parseCsvStringToPoints(text);
  return computeDatasetMeta(file.name, 'csv', points);
}

/**
 * Pre-filtra en el cliente un dataset grande (ej. 10.000 puntos) usando el texto del
 * Filtro Francotirador para enviar al Worker un lote candidato compacto (máx ~80 puntos).
 */
export function prefilterPointsForSniper(
  points: CleanGeoPoint[],
  sniperPrompt: string,
  maxCandidates = 75
): CleanGeoPoint[] {
  if (points.length <= maxCandidates) return points;
  const rawTokens = (sniperPrompt || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 3 && !['solo', 'para', 'con', 'los', 'las', 'del', 'una', 'por', 'max', 'nodos', 'sitios', 'extraer'].includes(w));

  if (rawTokens.length === 0) {
    return points.slice(0, maxCandidates);
  }

  const scored = points.map((p) => {
    const haystack = `${p.name} ${p.description || ''} ${p.period || ''} ${p.region || ''} ${(p.tags || []).join(' ')}`
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');

    let score = 0;
    for (const tk of rawTokens) {
      if (haystack.includes(tk)) score += 3;
      if (p.name.toLowerCase().includes(tk)) score += 5;
    }
    return { p, score };
  });

  scored.sort((a, b) => b.score - a.score);
  const matched = scored.filter((x) => x.score > 0).map((x) => x.p);
  if (matched.length >= 5) {
    return matched.slice(0, maxCandidates);
  }
  return points.slice(0, maxCandidates);
}

