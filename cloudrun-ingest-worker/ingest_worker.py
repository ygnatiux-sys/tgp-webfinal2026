"""
cloudrun-ingest-worker/ingest_worker.py
TGP Data Lake V6 — Worker Autónomo de Ingesta Geohistórica en Streaming (Google Cloud Run -> Cloudflare R2 + D1)

Características de Ingeniería:
1. Descarga en streaming hacia `/tmp` (soporta .kml, .kmz, .csv, .csv.gz, .geojson, .json).
2. Parseo determinista en streaming:
   - Purga exclusivamente la grasa sintáctica (tags HTML, <Style>, <StyleMap>, geometrías redundantes).
   - Preserva el 100% de la riqueza toponímica/etimológica (`native_and_attested_names`), taxonomías (`native_tags`),
     rangos cronológicos (`min_year`, `max_year`, `time_periods`) e identificadores cruzados (`external_uris`).
   - Especialización para Glottolog (lenguas, familias, click-consonants) y D-PLACE (sociedades y etnias mundiales).
3. Geohash nativo (precisión 5) calculado para cada registro para acelerar consultas espaciales en D3/Leaflet.
4. Límite estricto de seguridad para cuota D1 Free: MAX_ROWS_PER_JOB = 2500 registros por corrida.
5. Tabla de control `ingest_runs` para registro de auditoría y reanudación por cursores/checkpoints.
6. Subida directa a Cloudflare R2 vía `boto3`:
   - Respaldo maestro limpio en `/datasets/clean/{source_dataset}.jsonl`.
   - Fichas profundas (>2 KB) en `/entities/{source_dataset}/{safe_id}.json`.
7. Endpoint `/query-bbox` para lectura geoespacial ligera acotada (LIMIT 200).
"""

import csv
import gzip
import io
import json
import os
import re
import time
import zipfile
from typing import Any, Dict, Iterator, List, Optional, Tuple

import boto3
from botocore.config import Config as BotoConfig
from bs4 import BeautifulSoup
from fastapi import FastAPI, Header, HTTPException, Query
from lxml import etree
from pydantic import BaseModel, Field
import httpx

app = FastAPI(
    title="TGP Data Lake Ingest Worker (Cloud Run)",
    version="6.0.0",
    description="Streaming ETL Worker para Glottolog, D-PLACE, Pleiades, ToposText, MayaGIS y Wikidata -> Cloudflare R2 + D1 FTS5",
)

# Variables de entorno esperadas en Cloud Run
MANAGER_CLAVE = os.environ.get("MANAGER_CLAVE", os.environ.get("VAULT_PIN", os.environ.get("INGEST_AUTH_TOKEN", "")))
WORKER_AUTH_TOKEN = MANAGER_CLAVE
CF_ACCOUNT_ID = os.environ.get("CF_ACCOUNT_ID", "")
CF_API_TOKEN = os.environ.get("CF_API_TOKEN", "")
CF_D1_DATABASE_ID = os.environ.get("CF_D1_DATABASE_ID", "aa01ee43-5c7a-4039-9c44-aa131e240b78")

R2_ACCESS_KEY_ID = os.environ.get("R2_ACCESS_KEY_ID", "")
R2_SECRET_ACCESS_KEY = os.environ.get("R2_SECRET_ACCESS_KEY", "")
R2_BUCKET_NAME = os.environ.get("R2_BUCKET_NAME", "tgp-storage")

DEEP_PAYLOAD_THRESHOLD_BYTES = 2048
MAX_ROWS_PER_JOB = 2500

CLICK_FAMILIES = {"khoe1240", "tuuu1241", "kxaa1236", "hadz1240", "sand1273"}
CLICK_SYMBOLS = {"!", "|", "ǂ", "ǁ"}


class IngestRequest(BaseModel):
    dataset_url: str = Field(..., description="URL directa del archivo .kml, .kmz, .csv, .csv.gz o .geojson")
    source_dataset: str = Field("glottolog", description="Identificador: glottolog, dplace, pleiades, topostext, mayagis, wikidata")
    phase: Optional[str] = Field("F3", description="Fase de ingesta del Atlas TGP (F0, F1, F2, F3, F4)")
    format_hint: Optional[str] = Field(None, description="kml, kmz, csv, gz, geojson (autodetectado si se omite)")
    start_offset: int = Field(0, ge=0, description="Índice inicial para reanudación por checkpoints")
    max_records: int = Field(2500, ge=1, le=2500, description="Máximo estricto de registros (tope 2500 para cuota D1 Free)")
    d1_batch_size: int = Field(50, ge=10, le=100, description="Filas por sentencia INSERT en la API HTTP de D1")
    webhook_url: Optional[str] = Field(None, description="Webhook opcional para notificar fin de ingesta")
    confirm_cost: bool = Field(
        False,
        description="Guardrail FinOps: Debe ser True para ejecutar la acción real. Si es False, simula y devuelve el badge de advertencia con el desglose de costos.",
    )


def encode_geohash(lat: float, lng: float, precision: int = 5) -> str:
    """Codifica coordenadas lat/lng en un Geohash de base32 estándar."""
    base32 = "0123456789bcdefghjkmnpqrstuvwxyz"
    lat_interval = [-90.0, 90.0]
    lng_interval = [-180.0, 180.0]
    geohash = []
    bits = [16, 8, 4, 2, 1]
    bit = 0
    ch = 0
    even = True
    while len(geohash) < precision:
        if even:
            mid = (lng_interval[0] + lng_interval[1]) / 2.0
            if lng > mid:
                ch |= bits[bit]
                lng_interval[0] = mid
            else:
                lng_interval[1] = mid
        else:
            mid = (lat_interval[0] + lat_interval[1]) / 2.0
            if lat > mid:
                ch |= bits[bit]
                lat_interval[0] = mid
            else:
                lat_interval[1] = mid
        even = not even
        if bit < 4:
            bit += 1
        else:
            geohash.append(base32[ch])
            bit = 0
            ch = 0
    return "".join(geohash)


def clean_html_preserve_semantics(raw_html: str) -> Tuple[str, List[str]]:
    """
    Elimina exclusivamente etiquetas HTML/estilos vacíos conservando el 100% del texto,
    y extrae todos los hipervínculos (<a href="...">) como URIs de fuentes primarias.
    """
    if not raw_html:
        return "", []
    extracted_links: List[str] = []
    if "<" in raw_html and ">" in raw_html:
        soup = BeautifulSoup(raw_html, "html.parser")
        for a_tag in soup.find_all("a", href=True):
            href = a_tag["href"].strip()
            if href and not href.startswith("javascript:"):
                extracted_links.append(href)
        for bad in soup(["script", "style"]):
            bad.decompose()
        text = soup.get_text(separator=" ", strip=True)
    else:
        text = raw_html.strip()

    text = re.sub(r"\s+", " ", text).strip()
    return text, extracted_links


def make_safe_id(source: str, raw_id: str, fallback_name: str, idx: int) -> str:
    clean_raw = re.sub(r"[^a-zA-Z0-9_.:-]+", "-", str(raw_id or "").strip()).strip("-")
    if not clean_raw:
        clean_raw = re.sub(r"[^a-zA-Z0-9]+", "-", fallback_name.lower()).strip("-")[:48] or f"item-{idx}"
    if clean_raw.startswith(f"{source}:"):
        return clean_raw
    return f"{source}:{clean_raw}"


def parse_year_safe(val: Any) -> Optional[int]:
    if val is None or val == "":
        return None
    try:
        return int(float(str(val).strip()))
    except Exception:
        m = re.search(r"(-?\d{1,5})", str(val))
        return int(m.group(1)) if m else None


def stream_parse_kml(file_path: str, source_dataset: str) -> Iterator[Dict[str, Any]]:
    context = etree.iterparse(file_path, events=("end",), recover=True, huge_tree=True)
    idx = 0

    for _, elem in context:
        tag_local = etree.QName(elem).localname if isinstance(elem.tag, str) else ""
        if tag_local != "Placemark":
            continue

        idx += 1
        name_val = ""
        desc_raw = ""
        raw_id = elem.get("id") or ""
        coords_raw = ""
        ext_props: Dict[str, Any] = {}

        for child in elem.iter():
            c_local = etree.QName(child).localname if isinstance(child.tag, str) else ""
            if c_local == "name" and not name_val and child.text:
                name_val = child.text.strip()
            elif c_local == "description" and child.text:
                desc_raw = child.text
            elif c_local == "coordinates" and child.text and not coords_raw:
                coords_raw = child.text.strip()
            elif c_local in ("Data", "SimpleData"):
                k = child.get("name") or child.get("key") or ""
                v = "".join(child.itertext()).strip()
                if k and v:
                    ext_props[k] = v

        elem.clear()
        while elem.getprevious() is not None:
            del elem.getparent()[0]

        if not coords_raw:
            continue

        first_tuple = coords_raw.split()[0].split(",")
        if len(first_tuple) < 2:
            continue
        try:
            lng = float(first_tuple[0])
            lat = float(first_tuple[1])
        except ValueError:
            continue

        clean_desc, links = clean_html_preserve_semantics(desc_raw)

        native_names: List[str] = []
        if name_val:
            native_names.append(name_val)
            for pm in re.findall(r"\(([^)]+)\)", name_val):
                if pm not in native_names:
                    native_names.append(pm)

        for k_name in ("native_name", "attested_names", "ancient_name", "greek_name", "maya_name", "alt_names", "title"):
            if k_name in ext_props and ext_props[k_name] not in native_names:
                native_names.append(ext_props[k_name])

        native_tags: List[str] = []
        for k_tag in ("type", "featureTypes", "feature_type", "category", "period", "culture"):
            if k_tag in ext_props:
                for t in re.split(r"[,;|]", str(ext_props[k_tag])):
                    t_clean = t.strip()
                    if t_clean and t_clean not in native_tags:
                        native_tags.append(t_clean)

        min_year = parse_year_safe(ext_props.get("minDate") or ext_props.get("min_year") or ext_props.get("start_year"))
        max_year = parse_year_safe(ext_props.get("maxDate") or ext_props.get("max_year") or ext_props.get("end_year"))

        external_uris: Dict[str, Any] = {}
        if links:
            external_uris["ExtractedLinks"] = links
        for k_uri in ("uri", "pleiades_id", "wikidata", "topostext_id", "url"):
            if k_uri in ext_props:
                external_uris[k_uri] = ext_props[k_uri]

        entity_id = make_safe_id(source_dataset, raw_id or ext_props.get("id", ""), name_val, idx)

        yield {
            "id": entity_id,
            "canonical_name": name_val or entity_id,
            "native_and_attested_names": native_names,
            "entity_type": native_tags[0] if native_tags else "settlement",
            "category": "ARCHAEOLOGICAL_SITE",
            "native_tags": native_tags,
            "lat": round(lat, 6),
            "lng": round(lng, 6),
            "geohash": encode_geohash(lat, lng, 5),
            "coord_precision": ext_props.get("locationPrecision", "exact"),
            "min_year": min_year,
            "max_year": max_year,
            "time_periods": [ext_props["timePeriodsKeys"]] if "timePeriodsKeys" in ext_props else [],
            "external_uris": external_uris,
            "summary_clean": clean_desc,
            "source_dataset": source_dataset,
            "wikidata_qid": ext_props.get("wikidata", ""),
            "glottocode": "",
            "language_family": "",
            "country_code": "",
            "license": "Open Access",
            "source_url": "",
            "raw_extended_data": ext_props,
        }


def stream_parse_csv(file_path: str, source_dataset: str) -> Iterator[Dict[str, Any]]:
    """
    Parser CSV en streaming para Glottolog, D-PLACE, Pleiades y fuentes arqueológicas.
    """
    with open(file_path, mode="r", encoding="utf-8", errors="replace", newline="") as f:
        reader = csv.DictReader(f)
        for idx, row in enumerate(reader, start=1):
            # 1. Caso Glottolog CLDF (languages.csv)
            if source_dataset == "glottolog":
                lat_raw = row.get("Latitude")
                lng_raw = row.get("Longitude")
                if not lat_raw or not lng_raw:
                    continue
                try:
                    lat = float(lat_raw)
                    lng = float(lng_raw)
                except ValueError:
                    continue

                level = (row.get("Level") or "language").lower().strip()
                if level not in ("family", "language"):
                    continue

                name = (row.get("Name") or f"Language {idx}").strip()
                glottocode = (row.get("Glottocode") or row.get("ID") or "").strip()
                family_id = (row.get("Family_ID") or "").strip()
                macroarea = (row.get("Macroarea") or "").strip()
                countries = (row.get("Countries") or "").strip()
                iso = (row.get("ISO639P3code") or "").strip()
                is_isolate = row.get("Is_Isolate", "").lower() in ("true", "1")

                tags = ["LANGUAGE", f"level:{level}"]
                if macroarea:
                    tags.append(macroarea)
                if family_id:
                    tags.append(f"family:{family_id}")
                if is_isolate:
                    tags.append("language-isolate")

                has_clicks = (
                    glottocode in CLICK_FAMILIES
                    or family_id in CLICK_FAMILIES
                    or any(sym in name for sym in CLICK_SYMBOLS)
                )
                if has_clicks:
                    tags.extend(["click-consonants", "khoisan-stock"])

                entity_id = f"glottolog:{glottocode}" if glottocode else f"glottolog:lang-{idx}"
                desc = f"Lengua/Familia histórica {name} ({macroarea}). Clasificación Glottolog: {family_id or 'Aislada'}."

                ext_uris = {
                    "glottolog": f"https://glottolog.org/resource/languoid/id/{glottocode}",
                }
                if iso:
                    ext_uris["iso639_3"] = iso

                yield {
                    "id": entity_id,
                    "canonical_name": name,
                    "native_and_attested_names": [name],
                    "entity_type": level,
                    "category": "LANGUAGE",
                    "native_tags": tags,
                    "lat": round(lat, 6),
                    "lng": round(lng, 6),
                    "geohash": encode_geohash(lat, lng, 5),
                    "coord_precision": "approximate",
                    "min_year": None,
                    "max_year": None,
                    "time_periods": [macroarea] if macroarea else [],
                    "external_uris": ext_uris,
                    "summary_clean": desc,
                    "source_dataset": "glottolog",
                    "wikidata_qid": "",
                    "glottocode": glottocode,
                    "language_family": family_id,
                    "country_code": countries,
                    "license": "CC-BY-4.0",
                    "source_url": f"https://glottolog.org/resource/languoid/id/{glottocode}",
                    "raw_extended_data": row,
                }
                continue

            # 2. Caso D-PLACE (societies.csv)
            if source_dataset == "dplace":
                lat_raw = row.get("Lat") or row.get("origLat")
                lng_raw = row.get("Long") or row.get("origLong")
                if not lat_raw or not lng_raw:
                    continue
                try:
                    lat = float(lat_raw)
                    lng = float(lng_raw)
                except ValueError:
                    continue

                soc_id = (row.get("id") or row.get("xd_id") or f"soc-{idx}").strip()
                name = (row.get("pref_name_for_society") or f"Society {soc_id}").strip()
                alt_names_raw = row.get("alt_names_by_society") or ""
                native_names = [name]
                for part in re.split(r"[,;|\"]", alt_names_raw):
                    p_clean = part.strip()
                    if p_clean and p_clean not in native_names:
                        native_names.append(p_clean)

                glottocode = (row.get("glottocode") or "").strip()
                focal_year = parse_year_safe(row.get("main_focal_year"))
                hraf_id = (row.get("HRAF_name_ID") or "").strip()
                hraf_link = (row.get("HRAF_link") or "").strip()

                tags = ["SOCIETY", "ethnographic-atlas"]
                if hraf_id:
                    tags.append(f"hraf:{hraf_id}")

                if any(sym in name for sym in CLICK_SYMBOLS) or any(any(sym in alt for sym in CLICK_SYMBOLS) for alt in native_names):
                    tags.extend(["click-consonants", "khoisan-stock", "forager-society"])

                ext_uris = {}
                if hraf_link:
                    ext_uris["hraf"] = hraf_link
                if glottocode:
                    ext_uris["glottolog"] = f"https://glottolog.org/resource/languoid/id/{glottocode}"

                entity_id = f"dplace:{soc_id}"
                desc = f"Sociedad / etnia histórica {name}. Registro etnográfico D-PLACE (Año focal: {focal_year or 's/d'})."

                yield {
                    "id": entity_id,
                    "canonical_name": name,
                    "native_and_attested_names": native_names,
                    "entity_type": "society",
                    "category": "SOCIETY",
                    "native_tags": tags,
                    "lat": round(lat, 6),
                    "lng": round(lng, 6),
                    "geohash": encode_geohash(lat, lng, 5),
                    "coord_precision": "exact",
                    "min_year": focal_year,
                    "max_year": focal_year,
                    "time_periods": [str(focal_year)] if focal_year else [],
                    "external_uris": ext_uris,
                    "summary_clean": desc,
                    "source_dataset": "dplace",
                    "wikidata_qid": "",
                    "glottocode": glottocode,
                    "language_family": "",
                    "country_code": "",
                    "license": "CC-BY-4.0",
                    "source_url": f"https://d-place.org/societies/{soc_id}",
                    "raw_extended_data": row,
                }
                continue

            # 3. CSV Genérico (Pleiades, ToposText, MayaGIS)
            lat_raw = row.get("reprLat") or row.get("lat") or row.get("latitude") or row.get("LAT") or row.get("y")
            lng_raw = row.get("reprLong") or row.get("lng") or row.get("lon") or row.get("longitude") or row.get("LONG") or row.get("x")
            if not lat_raw or not lng_raw:
                continue
            try:
                lat = float(lat_raw)
                lng = float(lng_raw)
            except ValueError:
                continue

            title = (row.get("title") or row.get("name") or row.get("canonical_name") or row.get("Name") or f"Site {idx}").strip()
            raw_id = row.get("id") or row.get("pid") or row.get("qid") or ""

            native_names: List[str] = [title]
            for nk in ("hasConnectionsWith", "names", "attested_names", "native_name", "ancient_name", "alt_names"):
                val = row.get(nk)
                if val:
                    for part in re.split(r"[,;|]", val):
                        p_clean = part.strip()
                        if p_clean and p_clean not in native_names:
                            native_names.append(p_clean)

            native_tags: List[str] = []
            for tk in ("featureTypes", "feature_type", "type", "tags", "category"):
                val = row.get(tk)
                if val:
                    for part in re.split(r"[,;|]", val):
                        t_clean = part.strip()
                        if t_clean and t_clean not in native_tags:
                            native_tags.append(t_clean)

            time_periods: List[str] = []
            for pk in ("timePeriodsKeys", "timePeriods", "period", "era"):
                val = row.get(pk)
                if val:
                    for part in re.split(r"[,;|]", val):
                        p_clean = part.strip()
                        if p_clean and p_clean not in time_periods:
                            time_periods.append(p_clean)

            clean_desc, links = clean_html_preserve_semantics(row.get("description") or row.get("summary") or row.get("notes") or "")

            external_uris: Dict[str, Any] = {}
            if row.get("uri"):
                external_uris["uri"] = row["uri"]
            if row.get("path"):
                external_uris["pleiades"] = f"https://pleiades.stoa.org{row['path']}"
            if row.get("wikidata"):
                external_uris["wikidata"] = row["wikidata"]
            if links:
                external_uris["links"] = links

            entity_id = make_safe_id(source_dataset, raw_id, title, idx)

            yield {
                "id": entity_id,
                "canonical_name": title,
                "native_and_attested_names": native_names,
                "entity_type": native_tags[0] if native_tags else "settlement",
                "category": "ARCHAEOLOGICAL_SITE",
                "native_tags": native_tags,
                "lat": round(lat, 6),
                "lng": round(lng, 6),
                "geohash": encode_geohash(lat, lng, 5),
                "coord_precision": row.get("locationPrecision") or "exact",
                "min_year": parse_year_safe(row.get("minDate") or row.get("min_year")),
                "max_year": parse_year_safe(row.get("maxDate") or row.get("max_year")),
                "time_periods": time_periods,
                "external_uris": external_uris,
                "summary_clean": clean_desc,
                "source_dataset": source_dataset,
                "wikidata_qid": str(row.get("wikidata") or ""),
                "glottocode": "",
                "language_family": "",
                "country_code": "",
                "license": "CC-BY-3.0",
                "source_url": f"https://pleiades.stoa.org/places/{raw_id}" if source_dataset == "pleiades" else "",
                "raw_extended_data": row,
            }


def stream_parse_geojson(file_path: str, source_dataset: str) -> Iterator[Dict[str, Any]]:
    with open(file_path, mode="r", encoding="utf-8", errors="replace") as f:
        data = json.load(f)

    features = data.get("features", []) if isinstance(data, dict) else []
    for idx, feat in enumerate(features, start=1):
        geom = feat.get("geometry") or {}
        coords = geom.get("coordinates") or []
        g_type = geom.get("type", "")

        lng, lat = None, None
        if g_type == "Point" and len(coords) >= 2:
            lng, lat = float(coords[0]), float(coords[1])
        elif g_type in ("Polygon", "MultiLineString") and coords and coords[0] and len(coords[0][0]) >= 2:
            lng, lat = float(coords[0][0][0]), float(coords[0][0][1])

        if lat is None or lng is None:
            continue

        props = feat.get("properties") or {}
        title = (props.get("name") or props.get("title") or props.get("toponym") or f"Feature {idx}").strip()
        raw_id = feat.get("id") or props.get("id") or props.get("pleiades_id") or ""

        native_names = [title]
        for nk in ("ancient_name", "greek_name", "native_name", "alt_names", "attested"):
            if props.get(nk) and str(props[nk]) not in native_names:
                native_names.append(str(props[nk]))

        native_tags = []
        for tk in ("type", "featureTypes", "category", "tags"):
            v = props.get(tk)
            if isinstance(v, list):
                native_tags.extend([str(x) for x in v if x])
            elif v:
                native_tags.extend([x.strip() for x in str(v).split(",") if x.strip()])

        clean_desc, links = clean_html_preserve_semantics(
            str(props.get("description") or props.get("summary") or props.get("text") or "")
        )

        external_uris: Dict[str, Any] = {}
        for uk in ("uri", "url", "pleiades", "topostext", "wikidata"):
            if props.get(uk):
                external_uris[uk] = props[uk]
        if links:
            external_uris["links"] = links

        entity_id = make_safe_id(source_dataset, str(raw_id), title, idx)

        yield {
            "id": entity_id,
            "canonical_name": title,
            "native_and_attested_names": native_names,
            "entity_type": native_tags[0] if native_tags else "settlement",
            "category": "ARCHAEOLOGICAL_SITE",
            "native_tags": native_tags,
            "lat": round(lat, 6),
            "lng": round(lng, 6),
            "geohash": encode_geohash(lat, lng, 5),
            "coord_precision": props.get("precision", "exact"),
            "min_year": parse_year_safe(props.get("minDate") or props.get("min_year") or props.get("start_date")),
            "max_year": parse_year_safe(props.get("maxDate") or props.get("max_year") or props.get("end_date")),
            "time_periods": [str(props["period"])] if props.get("period") else [],
            "external_uris": external_uris,
            "summary_clean": clean_desc,
            "source_dataset": source_dataset,
            "wikidata_qid": str(props.get("wikidata") or ""),
            "glottocode": "",
            "language_family": "",
            "country_code": "",
            "license": "Open Access",
            "source_url": "",
            "raw_extended_data": props,
        }


def stream_parse_sparql_json(file_path: str, source_dataset: str) -> Iterator[Dict[str, Any]]:
    with open(file_path, mode="r", encoding="utf-8", errors="replace") as f:
        data = json.load(f)

    bindings = data.get("results", {}).get("bindings", [])
    seen_ids = set()
    for idx, b in enumerate(bindings, start=1):
        item_uri = b.get("item", {}).get("value", "")
        qid = item_uri.split("/")[-1] if item_uri else f"item-{idx}"
        label = b.get("itemLabel", {}).get("value", "").strip()
        if not label or re.match(r"^Q\d+$", label):
            continue

        coord_wkt = b.get("coord", {}).get("value", "")
        m = re.search(r"Point\(([-\d.]+)\s+([-\d.]+)\)", coord_wkt, re.IGNORECASE)
        if not m:
            continue
        lng, lat = float(m.group(1)), float(m.group(2))

        pleiades_id = b.get("pleiades", {}).get("value", "").strip()
        topostext_id = b.get("topostext", {}).get("value", "").strip()
        raw_id = pleiades_id or qid
        entity_id = make_safe_id(source_dataset, raw_id, label, idx)
        if entity_id in seen_ids:
            continue
        seen_ids.add(entity_id)

        native_names = [label]
        for nk in ("nativeLabel", "ancientName", "greekLabel", "altLabel"):
            val = b.get(nk, {}).get("value", "").strip()
            if val and val not in native_names:
                native_names.append(val)

        type_label = b.get("typeLabel", {}).get("value", "").strip()
        culture_label = b.get("cultureLabel", {}).get("value", "").strip()
        native_tags = [t for t in (type_label, culture_label, source_dataset) if t]

        desc = b.get("itemDescription", {}).get("value", "").strip()
        inception = parse_year_safe(b.get("inception", {}).get("value", "")[:5] if b.get("inception") else None)
        dissolved = parse_year_safe(b.get("dissolved", {}).get("value", "")[:5] if b.get("dissolved") else None)

        external_uris: Dict[str, Any] = {"wikidata": qid}
        if pleiades_id:
            external_uris["pleiades"] = f"https://pleiades.stoa.org/places/{pleiades_id}"
        if topostext_id:
            external_uris["topostext"] = f"https://topostext.org/place/{topostext_id}"
        if b.get("img", {}).get("value"):
            external_uris["image"] = b["img"]["value"]

        yield {
            "id": entity_id,
            "canonical_name": label,
            "native_and_attested_names": native_names,
            "entity_type": type_label or "archaeological-site",
            "category": "ARCHAEOLOGICAL_SITE",
            "native_tags": native_tags,
            "lat": round(lat, 6),
            "lng": round(lng, 6),
            "geohash": encode_geohash(lat, lng, 5),
            "coord_precision": "exact",
            "min_year": inception,
            "max_year": dissolved,
            "time_periods": [culture_label] if culture_label else [],
            "external_uris": external_uris,
            "summary_clean": desc or f"{label} ({', '.join(native_names)}).",
            "source_dataset": source_dataset,
            "wikidata_qid": qid,
            "glottocode": "",
            "language_family": "",
            "country_code": "",
            "license": "CC0",
            "source_url": f"https://www.wikidata.org/wiki/{qid}",
            "raw_extended_data": b,
        }


def sql_literal(val: Any) -> str:
    if val is None:
        return "NULL"
    if isinstance(val, (int, float)):
        return str(val)
    s = str(val).replace("'", "''")
    return f"'{s}'"


def build_d1_batch_insert_sql(rows: List[Dict[str, Any]]) -> str:
    values_clauses: List[str] = []
    for r in rows:
        lat = r["lat"]
        lng = r["lng"]
        gh = r.get("geohash") or encode_geohash(lat, lng, 5)
        cat = r.get("category") or "SITE"
        qid = r.get("wikidata_qid", "")
        glottocode = r.get("glottocode", "")
        lang_fam = r.get("language_family", "")
        country_code = r.get("country_code", "")
        license_str = r.get("license", "Open Access")
        source_url = r.get("source_url", "")

        clause = (
            "("
            f"{sql_literal(r['id'])}, "
            f"{sql_literal(r['canonical_name'])}, "
            f"{sql_literal(json.dumps(r['native_and_attested_names'], ensure_ascii=False))}, "
            f"{sql_literal(r['entity_type'])}, "
            f"{sql_literal(json.dumps(r['native_tags'], ensure_ascii=False))}, "
            f"{sql_literal(lat)}, "
            f"{sql_literal(lng)}, "
            f"{sql_literal(r['coord_precision'])}, "
            f"{sql_literal(r['min_year'])}, "
            f"{sql_literal(r['max_year'])}, "
            f"{sql_literal(json.dumps(r['time_periods'], ensure_ascii=False))}, "
            f"{sql_literal(json.dumps(r['external_uris'], ensure_ascii=False))}, "
            f"{sql_literal(r['summary_clean'])}, "
            f"{sql_literal(r['source_dataset'])}, "
            f"{sql_literal(1 if r.get('has_deep_payload') else 0)}, "
            f"{sql_literal(r.get('r2_payload_key', ''))}, "
            f"{sql_literal(cat)}, "
            f"{sql_literal(gh)}, "
            f"{sql_literal(qid)}, "
            f"{sql_literal(glottocode)}, "
            f"{sql_literal(lang_fam)}, "
            f"{sql_literal(country_code)}, "
            f"{sql_literal(license_str)}, "
            f"{sql_literal(source_url)}"
            ")"
        )
        values_clauses.append(clause)

    return (
        "INSERT OR REPLACE INTO historical_entities ("
        "id, canonical_name, native_and_attested_names, entity_type, native_tags, "
        "lat, lng, coord_precision, min_year, max_year, time_periods, external_uris, "
        "summary_clean, source_dataset, has_deep_payload, r2_payload_key, "
        "category, geohash, wikidata_qid, glottocode, language_family, country_code, license, source_url"
        ") VALUES " + ",\n".join(values_clauses) + ";"
    )


async def execute_d1_sql_direct(client: httpx.AsyncClient, sql: str) -> None:
    """Ejecuta una sentencia SQL en D1 (usada para control de auditoría en ingest_runs)."""
    if CF_ACCOUNT_ID and CF_API_TOKEN:
        url = f"https://api.cloudflare.com/client/v4/accounts/{CF_ACCOUNT_ID}/d1/database/{CF_D1_DATABASE_ID}/query"
        headers = {"Authorization": f"Bearer {CF_API_TOKEN}", "Content-Type": "application/json"}
        try:
            resp = await client.post(url, headers=headers, json={"sql": sql}, timeout=35.0)
            if resp.status_code == 200 and resp.json().get("success"):
                return
        except Exception:
            pass

    edge_url = os.environ.get(
        "TGP_DATALAKE_EDGE_URL",
        "https://grafo.thegreatpuzzleproject.com/api/bento-graph/rooms/datalake-search",
    )
    pin = WORKER_AUTH_TOKEN
    if pin:
        try:
            await client.post(
                edge_url,
                headers={"Authorization": f"Bearer {pin}", "Content-Type": "application/json"},
                json={"action": "raw_query", "sql": sql, "pin": pin},
                timeout=35.0,
            )
        except Exception:
            pass


async def commit_d1_batch_with_retry(
    client: httpx.AsyncClient, rows: List[Dict[str, Any]], max_retries: int = 4
) -> None:
    sql = build_d1_batch_insert_sql(rows)

    if CF_ACCOUNT_ID and CF_API_TOKEN:
        url = f"https://api.cloudflare.com/client/v4/accounts/{CF_ACCOUNT_ID}/d1/database/{CF_D1_DATABASE_ID}/query"
        headers = {
            "Authorization": f"Bearer {CF_API_TOKEN}",
            "Content-Type": "application/json",
        }
        try:
            resp = await client.post(url, headers=headers, json={"sql": sql}, timeout=35.0)
            if resp.status_code == 200 and resp.json().get("success"):
                return
        except Exception:
            pass

    edge_url = os.environ.get(
        "TGP_DATALAKE_EDGE_URL",
        "https://grafo.thegreatpuzzleproject.com/api/bento-graph/rooms/datalake-search",
    )
    pin = WORKER_AUTH_TOKEN
    if not pin:
        raise RuntimeError("No se configuró VAULT_PIN / INGEST_AUTH_TOKEN en el entorno del worker")

    for attempt in range(1, max_retries + 1):
        resp = await client.post(
            edge_url,
            headers={"Authorization": f"Bearer {pin}", "Content-Type": "application/json"},
            json={"action": "bulk_upsert", "pin": pin, "rows": rows},
            timeout=45.0,
        )
        if resp.status_code == 200 and resp.json().get("ok"):
            return
        if attempt < max_retries:
            await time_sleep_async(1.5 * (2 ** (attempt - 1)))
            continue
        raise RuntimeError(f"D1 Edge Upsert HTTP {resp.status_code}: {resp.text[:300]}")


async def time_sleep_async(seconds: float) -> None:
    import asyncio
    await asyncio.sleep(seconds)


def get_r2_s3_client():
    if not (CF_ACCOUNT_ID and R2_ACCESS_KEY_ID and R2_SECRET_ACCESS_KEY):
        return None
    return boto3.client(
        "s3",
        endpoint_url=f"https://{CF_ACCOUNT_ID}.r2.cloudflarestorage.com",
        aws_access_key_id=R2_ACCESS_KEY_ID,
        aws_secret_access_key=R2_SECRET_ACCESS_KEY,
        region_name="auto",
        config=BotoConfig(signature_version="s3v4"),
    )


@app.get("/health")
async def health():
    return {
        "ok": True,
        "service": "tgp-datalake-ingest-worker",
        "version": "6.0.0",
        "max_rows_per_job": MAX_ROWS_PER_JOB,
        "d1_free_quota_safe": True
    }


@app.get("/query-bbox")
async def query_bbox(
    min_lat: float = Query(...),
    max_lat: float = Query(...),
    min_lng: float = Query(...),
    max_lng: float = Query(...),
    category: Optional[str] = Query(None),
    limit: int = Query(200, ge=1, le=200),
):
    """
    Consulta geoespacial ligera acotada (LIMIT <= 200) para visualización sin saturar D1 Free.
    """
    where_parts = [f"lat >= {min_lat} AND lat <= {max_lat} AND lng >= {min_lng} AND lng <= {max_lng}"]
    if category:
        where_parts.append(f"category = {sql_literal(category)}")

    sql = (
        f"SELECT id, canonical_name, category, entity_type, lat, lng, geohash, "
        f"min_year, max_year, summary_clean, source_dataset, license, source_url "
        f"FROM historical_entities WHERE {' AND '.join(where_parts)} LIMIT {limit};"
    )

    if CF_ACCOUNT_ID and CF_API_TOKEN:
        url = f"https://api.cloudflare.com/client/v4/accounts/{CF_ACCOUNT_ID}/d1/database/{CF_D1_DATABASE_ID}/query"
        headers = {"Authorization": f"Bearer {CF_API_TOKEN}", "Content-Type": "application/json"}
        async with httpx.AsyncClient(timeout=15.0) as cl:
            r = await cl.post(url, headers=headers, json={"sql": sql})
            if r.status_code == 200:
                data = r.json()
                results = data.get("result", [{}])[0].get("results", [])
                return {"ok": True, "count": len(results), "entities": results}

    return {"ok": False, "error": "Credenciales D1 REST requeridas"}


@app.post("/ingest")
async def ingest_dataset(
    req: IngestRequest,
    authorization: Optional[str] = Header(None),
    x_manager_clave: Optional[str] = Header(None, alias="X-Manager-Clave"),
    x_vault_pin: Optional[str] = Header(None, alias="X-Vault-Pin"),
):
    # 1. AUTENTICACIÓN MULTICAPA ESTRICTA (Zero Trust / X-Manager-Clave / Bearer Token)
    provided_key = None
    if authorization and authorization.startswith("Bearer "):
        provided_key = authorization.split("Bearer ", 1)[1].strip()
    elif x_manager_clave:
        provided_key = x_manager_clave.strip()
    elif x_vault_pin:
        provided_key = x_vault_pin.strip()

    valid_keys = {k for k in [MANAGER_CLAVE, WORKER_AUTH_TOKEN] if k}
    if not valid_keys or not provided_key or provided_key not in valid_keys:
        raise HTTPException(
            status_code=401,
            detail="No autorizado: Se requiere cabecera 'X-Manager-Clave' válida o 'Authorization: Bearer <pin>'."
        )

    # 2. GUARDRAIL FINOPS: ESTIMACIÓN Y CONFIRMACIÓN OBLIGATORIA
    if not req.confirm_cost:
        effective_est_records = min(req.max_records, MAX_ROWS_PER_JOB)
        est_seconds = max(20, int(effective_est_records * 0.04))
        # Rate Cloud Run (2 vCPU + 2 GiB): 2*$0.00002400 + 2*$0.00000250 = $0.00005300 / seg
        est_cost_cloudrun = round(est_seconds * 0.000053, 5)
        return {
            "ok": False,
            "status": "AWAITING_CONFIRMATION",
            "badge": "⚠️ ATENCIÓN: SERVICIO CRÍTICO CON GASTOS DE GENERACIÓN",
            "alert": "El servicio está protegido contra ejecuciones accidentales o consumos no planificados.",
            "cost_breakdown": {
                "records_to_process": effective_est_records,
                "estimated_runtime_seconds": est_seconds,
                "estimated_cloud_run_cost_usd": f"${est_cost_cloudrun:.5f} USD",
                "idle_burn_rate_when_done": "$0.00 USD/día (CPU Throttling activo)",
                "cloudflare_d1_writes": f"~{effective_est_records} filas (dentro de cuota Free)",
                "cloudflare_r2_storage": "Master .jsonl + entidades profundas (Free Tier)",
            },
            "prompt": "¿Está seguro de realizar la acción de ingesta? Para autorizar la ejecución real, reenvíe la petición incluyendo 'confirm_cost': true en el cuerpo JSON.",
        }

    # Seguridad estricta D1 Free: cap a 2500 registros
    effective_max = min(req.max_records, MAX_ROWS_PER_JOB)

    t0 = time.time()
    run_id = f"run_{req.source_dataset}_{int(t0)}"
    tmp_download = f"/tmp/raw_{req.source_dataset}_{int(t0)}"
    tmp_jsonl = f"/tmp/clean_{req.source_dataset}_{int(t0)}.jsonl"

    async with httpx.AsyncClient() as d1_http:
        start_sql = (
            f"INSERT INTO ingest_runs (run_id, phase, source_dataset, start_offset, status, started_at) "
            f"VALUES ({sql_literal(run_id)}, {sql_literal(req.phase or 'F3')}, {sql_literal(req.source_dataset)}, "
            f"{req.start_offset}, 'IN_PROGRESS', CURRENT_TIMESTAMP);"
        )
        await execute_d1_sql_direct(d1_http, start_sql)

    # 1. Descarga en streaming hacia /tmp
    req_headers = {
        "User-Agent": "TGP-DataLake-Worker/6.0 (https://thegreatpuzzleproject.com; contact@thegreatpuzzleproject.com)",
        "Accept": "application/sparql-results+json, application/json, text/csv, application/vnd.google-earth.kml+xml, */*",
    }
    async with httpx.AsyncClient(follow_redirects=True, timeout=180.0, headers=req_headers) as http_client:
        async with http_client.stream("GET", req.dataset_url) as r:
            r.raise_for_status()
            with open(tmp_download, "wb") as f_out:
                async for chunk in r.aiter_bytes(chunk_size=65536):
                    f_out.write(chunk)

    raw_bytes_size = os.path.getsize(tmp_download)

    # 2. Detectar formato y descomprimir (.KMZ, .ZIP o .GZ)
    ext = (req.format_hint or req.dataset_url.split("?")[0].split(".")[-1]).lower()
    if "query.wikidata.org/sparql" in req.dataset_url:
        ext = "sparql"
    parse_target_path = tmp_download

    # Soporte .gz (Pleiades .csv.gz)
    if ext == "gz" or tmp_download.endswith(".gz") or req.dataset_url.endswith(".gz"):
        decompressed_path = f"/tmp/extracted_{int(t0)}_{os.path.basename(tmp_download).replace('.gz', '')}"
        with gzip.open(tmp_download, "rb") as gz_in, open(decompressed_path, "wb") as f_out:
            while True:
                buf = gz_in.read(1024 * 1024)
                if not buf:
                    break
                f_out.write(buf)
        parse_target_path = decompressed_path
        ext = parse_target_path.split(".")[-1].lower()

    elif ext in ("kmz", "zip") or zipfile.is_zipfile(tmp_download):
        with zipfile.ZipFile(tmp_download, "r") as zf:
            kml_candidates = [n for n in zf.namelist() if n.lower().endswith((".kml", ".csv", ".geojson", ".json"))]
            if not kml_candidates:
                raise HTTPException(status_code=400, detail="El archivo comprimido no contiene .kml, .csv ni .geojson")
            chosen = kml_candidates[0]
            ext = chosen.split(".")[-1].lower()
            parse_target_path = f"/tmp/extracted_{os.path.basename(chosen)}"
            with zf.open(chosen) as zf_in, open(parse_target_path, "wb") as f_ext:
                f_ext.write(zf_in.read())

    if ext == "kml":
        record_iter = stream_parse_kml(parse_target_path, req.source_dataset)
    elif ext == "csv":
        record_iter = stream_parse_csv(parse_target_path, req.source_dataset)
    elif ext == "sparql":
        record_iter = stream_parse_sparql_json(parse_target_path, req.source_dataset)
    else:
        record_iter = stream_parse_geojson(parse_target_path, req.source_dataset)

    s3_client = get_r2_s3_client()
    processed_count = 0
    deep_payload_count = 0
    d1_batches_sent = 0
    current_d1_batch: List[Dict[str, Any]] = []

    try:
        async with httpx.AsyncClient() as d1_http:
            with open(tmp_jsonl, "w", encoding="utf-8") as jsonl_out:
                for idx, rec in enumerate(record_iter):
                    if idx < req.start_offset:
                        continue
                    if processed_count >= effective_max:
                        break

                    raw_payload_str = json.dumps(rec, ensure_ascii=False)
                    safe_slug = re.sub(r"[^a-zA-Z0-9_-]+", "_", rec["id"])

                    # Si supera 2 KB, guardamos el payload profundo individual en R2
                    if len(raw_payload_str.encode("utf-8")) > DEEP_PAYLOAD_THRESHOLD_BYTES:
                        r2_key = f"entities/{req.source_dataset}/{safe_slug}.json"
                        rec["has_deep_payload"] = True
                        rec["r2_payload_key"] = r2_key
                        deep_payload_count += 1
                        if s3_client:
                            s3_client.put_object(
                                Bucket=R2_BUCKET_NAME,
                                Key=r2_key,
                                Body=raw_payload_str.encode("utf-8"),
                                ContentType="application/json",
                            )
                    else:
                        rec["has_deep_payload"] = False
                        rec["r2_payload_key"] = ""

                    jsonl_out.write(raw_payload_str + "\n")
                    processed_count += 1
                    current_d1_batch.append(rec)

                    if len(current_d1_batch) >= req.d1_batch_size:
                        await commit_d1_batch_with_retry(d1_http, current_d1_batch)
                        d1_batches_sent += 1
                        current_d1_batch.clear()

                if current_d1_batch:
                    await commit_d1_batch_with_retry(d1_http, current_d1_batch)
                    d1_batches_sent += 1
                    current_d1_batch.clear()

        clean_jsonl_size = os.path.getsize(tmp_jsonl) if os.path.exists(tmp_jsonl) else 0
        master_r2_key = f"datasets/clean/{req.source_dataset}.jsonl"

        # 3. Subir el .jsonl maestro limpio a R2
        if s3_client and processed_count > 0 and os.path.exists(tmp_jsonl):
            s3_client.upload_file(
                tmp_jsonl,
                R2_BUCKET_NAME,
                master_r2_key,
                ExtraArgs={"ContentType": "application/x-ndjson"},
            )

        elapsed_sec = round(time.time() - t0, 2)
        metrics = {
            "ok": True,
            "run_id": run_id,
            "phase": req.phase or "F3",
            "source_dataset": req.source_dataset,
            "dataset_url": req.dataset_url,
            "records_processed": processed_count,
            "deep_payloads_uploaded_to_r2": deep_payload_count,
            "d1_batches_committed": d1_batches_sent,
            "raw_input_bytes": raw_bytes_size,
            "clean_jsonl_bytes": clean_jsonl_size,
            "r2_master_jsonl_key": master_r2_key,
            "elapsed_seconds": elapsed_sec,
            "start_offset": req.start_offset,
            "next_checkpoint_offset": req.start_offset + processed_count,
            "d1_free_quota_preserved": True
        }

        # Actualizar ingest_runs como COMPLETED
        async with httpx.AsyncClient() as d1_http:
            metrics_esc = json.dumps(metrics, ensure_ascii=False).replace("'", "''")
            finish_sql = (
                f"UPDATE ingest_runs SET "
                f"next_offset = {req.start_offset + processed_count}, "
                f"rows_processed = {processed_count}, "
                f"status = 'COMPLETED', "
                f"finished_at = CURRENT_TIMESTAMP, "
                f"metrics_json = '{metrics_esc}' "
                f"WHERE run_id = '{run_id}';"
            )
            await execute_d1_sql_direct(d1_http, finish_sql)

        if req.webhook_url:
            try:
                async with httpx.AsyncClient(timeout=10.0) as wh_client:
                    await wh_client.post(req.webhook_url, json=metrics)
            except Exception:
                pass

        return metrics

    except Exception as exc:
        async with httpx.AsyncClient() as d1_http:
            err_msg = str(exc).replace("'", "''")[:400]
            fail_sql = (
                f"UPDATE ingest_runs SET "
                f"status = 'FAILED', "
                f"finished_at = CURRENT_TIMESTAMP, "
                f"error_msg = '{err_msg}' "
                f"WHERE run_id = '{run_id}';"
            )
            await execute_d1_sql_direct(d1_http, fail_sql)
        raise exc

    finally:
        for p in (tmp_download, tmp_jsonl, parse_target_path):
            try:
                if os.path.exists(p):
                    os.remove(p)
            except Exception:
                pass
