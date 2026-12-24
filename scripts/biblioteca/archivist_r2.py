#!/usr/bin/env python3
"""
TGP Atlas Archivist — Biblioteca de Fuentes Primarias en Cloudflare R2
======================================================================
Flujo en 2 fases:
  Fase 1 (catalog): Consulta Wikidata (SPARQL), Wikisource (MediaWiki API) y
                    Project Gutenberg (Gutendex API) -> genera `catalogo_propuesto.json`
                    con el campo "aprobar": true/false para revisión manual.
  Fase 2 (ingest) : Lee únicamente entradas con "aprobar": true, descarga el HTML
                    íntegro sin fragmentar (preservando notas y diálogos), genera un
                    único Markdown (.md) con frontmatter YAML y notas al pie al final,
                    y sube ambos archivos a Cloudflare R2 vía boto3 (idempotente).

Rutas en R2:
  biblioteca/{slug}/originales/{obra_slug}-{idioma}.html
  biblioteca/{slug}/md/{obra_slug}-{idioma}.md
"""

from __future__ import annotations

import argparse
import datetime as dt
import json
import logging
import os
import re
import sys
import time
import unicodedata
from pathlib import Path
from typing import Any
from urllib.parse import quote

import boto3
import requests
from botocore.exceptions import ClientError
from bs4 import BeautifulSoup
from dotenv import load_dotenv
from markdownify import markdownify as md

USER_AGENT = "TGP-Atlas-Archivist/1.0 (https://atlas.thegreatpuzzleproject.com; contact@thegreatpuzzleproject.com)"
REQUEST_DELAY_SEC = 1.5
WIKIDATA_SPARQL = "https://query.wikidata.org/sparql"
GUTENDEX_API = "https://gutendex.com/books/"
DEFAULT_WIKISOURCE_LANGS = ("it", "el", "en", "es", "fr", "la")

logger = logging.getLogger("tgp_archivist")


def setup_logging(log_file: Path) -> None:
    log_file.parent.mkdir(parents=True, exist_ok=True)
    logger.setLevel(logging.INFO)
    logger.handlers.clear()
    fmt = logging.Formatter("[%(asctime)s] %(levelname)s: %(message)s", "%Y-%m-%d %H:%M:%S")

    ch = logging.StreamHandler(sys.stdout)
    ch.setFormatter(fmt)
    logger.addHandler(ch)

    fh = logging.FileHandler(log_file, encoding="utf-8")
    fh.setFormatter(fmt)
    logger.addHandler(fh)


def slugify(text: str) -> str:
    norm = unicodedata.normalize("NFKD", str(text or "")).encode("ascii", "ignore").decode("ascii")
    norm = norm.lower()
    norm = re.sub(r"[^a-z0-9]+", "-", norm).strip("-")
    return norm[:80] or "obra"


def polite_get(session: requests.Session, url: str, params: dict[str, Any] | None = None, timeout: int = 30) -> requests.Response:
    time.sleep(REQUEST_DELAY_SEC)
    resp = session.get(url, params=params, timeout=timeout)
    resp.raise_for_status()
    return resp


# ─────────────────────────────────────────────────────────────────────────────
# FASE 1: CATÁLOGO (Wikidata SPARQL + Wikisource MediaWiki + Gutendex)
# ─────────────────────────────────────────────────────────────────────────────

def query_wikidata_sitelinks(session: requests.Session, wikidata_id: str) -> list[dict[str, Any]]:
    """Obtiene sitelinks de Wikisource del autor y de sus obras notables (P800 / P50)."""
    if not wikidata_id or not re.match(r"^Q\d+$", wikidata_id.strip().upper()):
        return []
    qid = wikidata_id.strip().upper()
    sparql = f"""
    SELECT DISTINCT ?work ?workLabel ?year ?article ?lang WHERE {{
      {{
        ?work wdt:P50 wd:{qid} .
      }} UNION {{
        wd:{qid} wdt:P800 ?work .
      }}
      OPTIONAL {{ ?work wdt:P577 ?date . BIND(YEAR(?date) AS ?year) }}
      ?article schema:about ?work ;
               schema:isPartOf ?wiki ;
               schema:inLanguage ?lang .
      FILTER(CONTAINS(STR(?wiki), "wikisource.org"))
      FILTER(?lang IN ("it","en","es","fr","el","grc","la"))
      SERVICE wikibase:label {{ bd:serviceParam wikibase:language "es,en,it,fr,el,la". }}
    }}
    LIMIT 25
    """
    items: list[dict[str, Any]] = []
    try:
        r = polite_get(
            session,
            WIKIDATA_SPARQL,
            params={"query": sparql, "format": "json"},
            timeout=35,
        )
        bindings = r.json().get("results", {}).get("bindings", [])
        for b in bindings:
            title = b.get("workLabel", {}).get("value", "")
            lang = b.get("lang", {}).get("value", "und")
            article_url = b.get("article", {}).get("value", "")
            year_val = b.get("year", {}).get("value")
            if not article_url or not title:
                continue
            items.append({
                "titulo": title,
                "obra_slug": slugify(title),
                "idioma": lang,
                "fuente": "wikisource",
                "url_origen": article_url,
                "url_descarga_html": article_url,
                "anio_edicion": int(year_val) if year_val and str(year_val).lstrip("-").isdigit() else None,
                "aprobar": False,
                "notas_revision": "Hallado vía Wikidata SPARQL (revisar antes de aprobar)",
            })
    except Exception as exc:
        logger.warning("Wikidata SPARQL falló para %s: %s", qid, exc)
    return items


def query_wikisource_search(session: requests.Session, author_name: str, langs: tuple[str, ...] = DEFAULT_WIKISOURCE_LANGS) -> list[dict[str, Any]]:
    """Consulta la API de MediaWiki de Wikisource para hallar obras HTML en dominio público."""
    results: list[dict[str, Any]] = []
    for lang in langs:
        api_url = f"https://{lang}.wikisource.org/w/api.php"
        try:
            r = polite_get(
                session,
                api_url,
                params={
                    "action": "query",
                    "list": "search",
                    "srsearch": author_name,
                    "srnamespace": 0,
                    "srlimit": 5,
                    "format": "json",
                },
                timeout=25,
            )
            hits = r.json().get("query", {}).get("search", [])
            for h in hits:
                page_title = h.get("title", "").strip()
                if not page_title:
                    continue
                # Descartar subpáginas de índice/discusión/escaneo crudo
                if "/" in page_title or page_title.lower().startswith(("indice:", "index:", "page:")):
                    continue
                encoded = quote(page_title.replace(" ", "_"))
                html_url = f"https://{lang}.wikisource.org/api/rest_v1/page/html/{encoded}"
                web_url = f"https://{lang}.wikisource.org/wiki/{encoded}"
                results.append({
                    "titulo": page_title,
                    "obra_slug": slugify(page_title),
                    "idioma": lang,
                    "fuente": "wikisource",
                    "url_origen": web_url,
                    "url_descarga_html": html_url,
                    "anio_edicion": None,
                    "aprobar": False,
                    "notas_revision": f"Búsqueda directa {lang}.wikisource.org",
                })
        except Exception as exc:
            logger.warning("Wikisource (%s) falló para '%s': %s", lang, author_name, exc)
    return results


def query_gutendex(session: requests.Session, author_name: str) -> list[dict[str, Any]]:
    """Consulta Project Gutenberg (vía Gutendex API) priorizando HTML limpio sin OCR sucio."""
    results: list[dict[str, Any]] = []
    try:
        r = polite_get(session, GUTENDEX_API, params={"search": author_name}, timeout=30)
        books = r.json().get("results", [])[:12]
        for book in books:
            formats = book.get("formats", {}) or {}
            html_url = (
                formats.get("text/html")
                or formats.get("text/html; charset=utf-8")
                or formats.get("text/html; charset=iso-8859-1")
            )
            if not html_url:
                continue
            langs = book.get("languages") or ["und"]
            title = book.get("title", "").strip()
            gutenberg_id = book.get("id")
            results.append({
                "titulo": title,
                "obra_slug": slugify(title),
                "idioma": langs[0],
                "fuente": "gutenberg",
                "url_origen": f"https://www.gutenberg.org/ebooks/{gutenberg_id}",
                "url_descarga_html": html_url,
                "anio_edicion": None,
                "aprobar": False,
                "notas_revision": f"Project Gutenberg #{gutenberg_id}",
            })
    except Exception as exc:
        logger.warning("Gutendex falló para '%s': %s", author_name, exc)
    return results


def run_catalog_phase(authors_file: Path, output_file: Path, session: requests.Session) -> None:
    authors = json.loads(authors_file.read_text(encoding="utf-8"))
    catalog: list[dict[str, Any]] = []
    seen_keys: set[tuple[str, str, str]] = set()

    for author in authors:
        slug = author["slug"].strip()
        name = author["nombre"].strip()
        qid = (author.get("wikidata_id") or "").strip().upper()
        logger.info("═══ Fase 1 (Catálogo): %s (%s) ═══", name, qid or "sin QID")

        found: list[dict[str, Any]] = []
        found.extend(query_wikidata_sitelinks(session, qid))
        found.extend(query_gutendex(session, name))
        found.extend(query_wikisource_search(session, name))

        added = 0
        for item in found:
            dedup_key = (slug, item["fuente"], item["url_descarga_html"])
            if dedup_key in seen_keys:
                continue
            seen_keys.add(dedup_key)
            catalog.append({
                "autor": name,
                "slug": slug,
                "wikidata_id": qid or None,
                **item,
            })
            added += 1
        logger.info("  -> %d obras candidatas agregadas para %s", added, slug)

    output_file.parent.mkdir(parents=True, exist_ok=True)
    output_file.write_text(json.dumps(catalog, ensure_ascii=False, indent=2), encoding="utf-8")
    logger.info("✓ Catálogo generado en %s (%d entradas totales). Revisá y poné 'aprobar': true en las que quieras ingestar.", output_file, len(catalog))


# ─────────────────────────────────────────────────────────────────────────────
# FASE 2: DESCARGA ÍNTEGRA, CONVERSIÓN A MARKDOWN Y SUBIDA A CLOUDFLARE R2
# ─────────────────────────────────────────────────────────────────────────────

def convert_html_to_full_markdown(raw_html: str, entry: dict[str, Any]) -> str:
    """Convierte HTML completo a un único Markdown sin fragmentar, preservando notas al pie."""
    soup = BeautifulSoup(raw_html, "html.parser")

    # Eliminar únicamente ruido de interfaz (no se recorta contenido ni notas)
    for tag in soup.select("script, style, nav, .mw-editsection, .noprint, #pg-header, #pg-footer"):
        tag.decompose()

    # Extraer notas al pie de Wikisource/HTML clásico para preservarlas al final
    footnotes: list[str] = []
    for ol in soup.select("ol.references, .footnotes, section[role='doc-endnotes']"):
        for idx, li in enumerate(ol.find_all("li"), start=1):
            note_text = re.sub(r"\s+", " ", li.get_text(" ", strip=True)).strip()
            if note_text:
                footnotes.append(f"[^{idx}]: {note_text}")
        ol.decompose()

    body = soup.body if soup.body else soup
    body_md = md(str(body), heading_style="ATX", strip=["img"]).strip()
    body_md = re.sub(r"\n{3,}", "\n\n", body_md)

    if footnotes:
        body_md += "\n\n---\n\n## Notas al pie\n\n" + "\n\n".join(footnotes) + "\n"

    today = dt.date.today().isoformat()
    titulo_esc = str(entry["titulo"]).replace('"', '\\"')
    autor_esc = str(entry["autor"]).replace('"', '\\"')
    frontmatter = (
        "---\n"
        f'autor: "{autor_esc}"\n'
        f'slug: "{entry["slug"]}"\n'
        f'wikidata_id: "{entry.get("wikidata_id") or ""}"\n'
        f'titulo: "{titulo_esc}"\n'
        f'idioma: "{entry["idioma"]}"\n'
        f'fuente: "{entry["fuente"]}"\n'
        f'url_origen: "{entry["url_origen"]}"\n'
        f'fecha_descarga: "{today}"\n'
        'estado: "sin_fragmentar"\n'
        "---\n\n"
    )
    return frontmatter + body_md + "\n"


def build_r2_client():
    endpoint = os.getenv("R2_ENDPOINT", "").strip()
    access_key = os.getenv("R2_ACCESS_KEY_ID", "").strip()
    secret_key = os.getenv("R2_SECRET_ACCESS_KEY", "").strip()
    bucket = os.getenv("R2_BUCKET", "").strip()
    if not all([endpoint, access_key, secret_key, bucket]):
        raise RuntimeError(
            "Faltan variables en .env: R2_ENDPOINT, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET."
        )
    s3 = boto3.client(
        "s3",
        endpoint_url=endpoint,
        aws_access_key_id=access_key,
        aws_secret_access_key=secret_key,
        region_name="auto",
    )
    return s3, bucket


def r2_key_exists(s3_client, bucket: str, key: str) -> bool:
    try:
        s3_client.head_object(Bucket=bucket, Key=key)
        return True
    except ClientError as exc:
        code = exc.response.get("Error", {}).get("Code", "")
        if code in ("404", "NoSuchKey", "NotFound"):
            return False
        raise


def run_ingest_phase(
    catalog_file: Path,
    local_out_dir: Path,
    session: requests.Session,
    dry_run: bool,
    force: bool,
) -> None:
    load_dotenv()
    entries = json.loads(catalog_file.read_text(encoding="utf-8"))
    approved = [e for e in entries if e.get("aprobar") is True]
    logger.info("═══ Fase 2 (Ingesta): %d aprobadas de %d en catálogo (dry_run=%s, force=%s) ═══", len(approved), len(entries), dry_run, force)

    if not approved:
        logger.info("No hay entradas con 'aprobar': true. Editá %s y reintentá.", catalog_file)
        return

    s3_client, bucket = (None, "") if dry_run else build_r2_client()
    ok_count = 0
    skip_count = 0
    err_count = 0

    for entry in approved:
        slug = entry["slug"]
        obra_slug = entry.get("obra_slug") or slugify(entry["titulo"])
        idioma = entry.get("idioma") or "und"
        url = entry.get("url_descarga_html") or entry.get("url_origen")

        r2_html_key = f"biblioteca/{slug}/originales/{obra_slug}-{idioma}.html"
        r2_md_key = f"biblioteca/{slug}/md/{obra_slug}-{idioma}.md"

        try:
            if not dry_run and not force:
                if r2_key_exists(s3_client, bucket, r2_html_key) and r2_key_exists(s3_client, bucket, r2_md_key):
                    logger.info("↷ Omitido (ya existe en R2): %s", r2_md_key)
                    skip_count += 1
                    continue

            logger.info("↓ Descargando HTML íntegro: %s (%s)", entry["titulo"], url)
            resp = polite_get(session, url, timeout=45)
            resp.encoding = resp.apparent_encoding or "utf-8"
            raw_html = resp.text

            markdown_full = convert_html_to_full_markdown(raw_html, entry)

            # Respaldo local (siempre en dry-run; útil para inspección)
            local_html = local_out_dir / slug / "originales" / f"{obra_slug}-{idioma}.html"
            local_md = local_out_dir / slug / "md" / f"{obra_slug}-{idioma}.md"
            local_html.parent.mkdir(parents=True, exist_ok=True)
            local_md.parent.mkdir(parents=True, exist_ok=True)
            local_html.write_text(raw_html, encoding="utf-8")
            local_md.write_text(markdown_full, encoding="utf-8")

            if dry_run:
                logger.info("  [DRY-RUN] Guardado local: %s (%d KB) | %s (%d KB)",
                            local_html, len(raw_html.encode("utf-8")) // 1024,
                            local_md, len(markdown_full.encode("utf-8")) // 1024)
            else:
                s3_client.put_object(
                    Bucket=bucket,
                    Key=r2_html_key,
                    Body=raw_html.encode("utf-8"),
                    ContentType="text/html; charset=utf-8",
                )
                s3_client.put_object(
                    Bucket=bucket,
                    Key=r2_md_key,
                    Body=markdown_full.encode("utf-8"),
                    ContentType="text/markdown; charset=utf-8",
                )
                logger.info("  ✓ Subido a R2: %s y %s", r2_html_key, r2_md_key)
            ok_count += 1
        except Exception as exc:
            logger.error("  ✗ Error procesando '%s' (%s): %s", entry.get("titulo"), url, exc)
            err_count += 1

    logger.info("═══ Resumen Fase 2: %d éxitos · %d omitidos · %d errores ═══", ok_count, skip_count, err_count)


def main() -> None:
    parser = argparse.ArgumentParser(description="TGP Atlas Archivist — Biblioteca Primaria en Cloudflare R2")
    parser.add_argument("--phase", choices=["catalog", "ingest"], required=True, help="Fase a ejecutar: catalog | ingest")
    parser.add_argument("--authors", type=Path, default=Path("autores_piloto.json"), help="JSON de autores (Fase 1)")
    parser.add_argument("--catalog", type=Path, default=Path("catalogo_propuesto.json"), help="Ruta del catálogo propuesto")
    parser.add_argument("--local-out", type=Path, default=Path("out_biblioteca"), help="Carpeta local de respaldo / dry-run")
    parser.add_argument("--log", type=Path, default=Path("archivist.log"), help="Archivo de log")
    parser.add_argument("--dry-run", action="store_true", help="Prueba local sin subir nada a R2")
    parser.add_argument("--force", action="store_true", help="Sobrescribir archivos aunque ya existan en R2")
    args = parser.parse_args()

    setup_logging(args.log)
    session = requests.Session()
    session.headers.update({"User-Agent": USER_AGENT})

    if args.phase == "catalog":
        run_catalog_phase(args.authors, args.catalog, session)
    else:
        run_ingest_phase(args.catalog, args.local_out, session, dry_run=args.dry_run, force=args.force)


if __name__ == "__main__":
    main()
