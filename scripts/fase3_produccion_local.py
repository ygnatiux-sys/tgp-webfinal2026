#!/usr/bin/env python3
"""
scripts/fase3_produccion_local.py
Producción local de Fase 3 del Catálogo de Libros PDF de The Great Puzzle Project (TGP).

Características:
- Lista cerrada: procesa ÚNICAMENTE los ítems con `ya_ingestado: false` de `scripts/colab/corpus_activo_final.json`.
- Doble candado contra `scripts/colab/blocklist_privados.json` (por book_hash y ruta normalizada).
- NO toca `bento_nodes`, `bento_edges`, NO escanea GCS a ciegas ni procesa `fuera_de_corpus`.
- Reutiliza Turso (`titulo_canonico`, `autor`, `anio_publicacion`, `resumen_2_lineas`, `temas_clave`, `vector_extract(emb)` 768d).
- Llama a `gemini-2.5-flash` solo para faltantes y facetas `009` + `0017` (criterio no-debunker).
- Portadas WebP 400px en R2 (`tgp-storage` -> `portadas-libros/{book_hash}.webp`): pág. 1 -> 2 -> 3 -> Wikimedia -> requiere_portada_manual.
- Paralelo de 5 hilos (`ThreadPoolExecutor`), lotes de 25 hacia D1 + Vectorize vía Cloudflare API REST.
- Checkpoint en `scripts/colab/avance_fase3.txt`, errores en `scripts/colab/errores_fase3.json` y log en `scripts/colab/fase3_log.txt`.
- Frena limpio ante HTTP 401 (token vencido) sin perder avance.
"""

import argparse
import io
import json
import os
import re
import sys
import threading
import time
import unicodedata
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime
from pathlib import Path

import boto3
import fitz  # PyMuPDF
import requests
from google import genai
from google.cloud import storage
from google.genai import types
from PIL import Image, ImageChops, ImageStat

# Garantizar salida UTF-8 en consola Windows
if hasattr(sys.stdout, "reconfigure"):
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass

REPO_ROOT = Path(__file__).resolve().parent.parent
COLAB_DIR = REPO_ROOT / "scripts" / "colab"
ARCHIVO_CORPUS = COLAB_DIR / "corpus_activo_final.json"
ARCHIVO_BLOCKLIST = COLAB_DIR / "blocklist_privados.json"
ARCHIVO_AVANCE = COLAB_DIR / "avance_fase3.txt"
ARCHIVO_ERRORES = COLAB_DIR / "errores_fase3.json"
ARCHIVO_LOG = COLAB_DIR / "fase3_log.txt"

GCS_PROJECT_ID = "the-great-puzzle-project-2025"
GCS_BUCKET_IOWA = "tgp-ideas-storage-2025"
CF_D1_DATABASE_ID = "aa01ee43-5c7a-4039-9c44-aa131e240b78"
CF_VECTORIZE_INDEX = "tgp-grafo-salas-nodos"
R2_URL_PUBLICA = "https://storage.thegreatpuzzleproject.com"

DOMINIOS_009 = {
    "mundo-antiguo-y-profundo",
    "sistemas-de-sentido-y-creencia",
    "poder-archivo-y-epistemologia",
    "artes-musica-y-sensibilidad",
    "ciencia-tecnica-y-soportes",
    "anomalias-y-fronteras",
}
ESTATUTOS_VALIDOS = {
    "consenso_documentado",
    "hipotesis_en_disputa",
    "refutado_con_archivo",
    "anomalia_abierta",
    "alternativo_esoterico",
}
SOPORTES_VALIDOS = {
    "fuente_primaria",
    "bibliografia_academica",
    "texto_heterodoxo",
}
CAPAS_VALIDAS = {"archivo_historico", "canon_tgp"}
FUNCIONES_VALIDAS = {
    "evidencia_historica",
    "corpus_ideas_alternativo",
    "marco_cultural_literario",
}
CATEGORIAS_VALIDAS = {
    "historia",
    "filosofia",
    "religion_y_mitologia",
    "ciencia_y_cultura",
    "esoterismo",
    "astrologia",
    "arqueologia_alternativa",
}

PROMPT_SISTEMA = """Sos un catalogador bibliográfico riguroso de The Great Puzzle Project (TGP).
Clasificá por el TIPO Y RIGOR REAL DEL DOCUMENTO, NO por palabras sueltas del título.
Devolvé ÚNICAMENTE JSON válido:
{
  "autor": "Nombre o 'Anónimo'",
  "anio": 1900 o null,
  "categoria": "UNA de: historia | filosofia | religion_y_mitologia | ciencia_y_cultura | esoterismo | astrologia | arqueologia_alternativa",
  "dominio": "UNO de: mundo-antiguo-y-profundo | sistemas-de-sentido-y-creencia | poder-archivo-y-epistemologia | artes-musica-y-sensibilidad | ciencia-tecnica-y-soportes | anomalias-y-fronteras",
  "epoca_o_cultura": "texto breve",
  "tesis_breve": "máximo 2 oraciones",
  "estatuto_epistemico": "UNO de: consenso_documentado | hipotesis_en_disputa | refutado_con_archivo | anomalia_abierta | alternativo_esoterico",
  "soporte_evidencia": "UNO de: fuente_primaria | bibliografia_academica | texto_heterodoxo",
  "capa_editorial": "UNO de: archivo_historico | canon_tgp",
  "funcion_en_tesis": "UNO de: evidencia_historica | corpus_ideas_alternativo | marco_cultural_literario"
}
Reglas estrictas:
1. Papers académicos, historia, filosofía, clásicos religiosos y ensayos culturales van en capa_editorial="archivo_historico".
2. Literatura, ficción y ensayo cultural -> capa_editorial="archivo_historico", funcion_en_tesis="marco_cultural_literario".
3. canon_tgp NO es debunker: es el corpus heterodoxo/esotérico/alternativo avalado como objeto de Historia de las Ideas -> capa_editorial="canon_tgp", funcion_en_tesis="corpus_ideas_alternativo", soporte_evidencia="texto_heterodoxo", estatuto_epistemico="alternativo_esoterico"."""

LOG_LOCK = threading.Lock()


class AuthExpiredError(RuntimeError):
    """Error 401 indicando que el token OAuth de Cloudflare/Wrangler venció."""


def log_msg(msg: str):
    ts = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    line = f"[{ts}] {msg}"
    with LOG_LOCK:
        print(line, flush=True)
        with open(ARCHIVO_LOG, "a", encoding="utf-8") as f:
            f.write(line + "\n")


def load_kv(p: Path) -> dict:
    out = {}
    if not p.exists():
        return out
    for raw in p.read_text(encoding="utf-8-sig", errors="replace").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        out[k.strip()] = v.strip().strip('"').strip("'")
    return out


def cargar_credenciales_locales() -> dict:
    env = {}
    # Cargar desde archivos locales ya configurados (sin pedir claves nuevas)
    for cand in (
        REPO_ROOT / ".env",
        REPO_ROOT / ".dev.vars",
        Path(r"c:\Users\ygnat\tgp-hemeroteca\.env"),
        Path(r"c:\Users\ygnat\tgp-hemeroteca\workers\tgp-scriptorium\.dev.vars"),
    ):
        env.update(load_kv(cand))
    for k, v in os.environ.items():
        if v and k not in env:
            env[k] = v

    wrangler_cfg = Path(r"C:\Users\ygnat\AppData\Roaming\xdg.config\.wrangler\config\default.toml")
    cf_token = env.get("CLOUDFLARE_API_TOKEN") or env.get("CF_API_TOKEN")
    if not cf_token and wrangler_cfg.exists():
        for line in wrangler_cfg.read_text(encoding="utf-8", errors="ignore").splitlines():
            if line.strip().startswith("oauth_token"):
                cf_token = line.split("=", 1)[1].strip().strip('"').strip("'")
                break

    if not cf_token:
        raise RuntimeError("No se encontró token de Cloudflare (ni CF_API_TOKEN ni wrangler oauth_token).")

    for req_key in ("TURSO_DATABASE_URL", "TURSO_AUTH_TOKEN", "GEMINI_API_KEY", "R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY"):
        if not env.get(req_key):
            raise RuntimeError(f"Falta credencial local requerida: {req_key}")

    env["CF_TOKEN_RESOLVED"] = cf_token
    return env


def norm_path(s: str) -> str:
    s = (s or "").strip().replace("\\", "/")
    s = re.sub(r"^/+", "", s)
    s = re.sub(r"/+", "/", s)
    s = unicodedata.normalize("NFKD", s)
    s = "".join(ch for ch in s if not unicodedata.combining(ch))
    return re.sub(r"\s+", " ", s).strip().lower()


def es_blanca(img: Image.Image) -> bool:
    return ImageStat.Stat(img.convert("L")).stddev[0] < 8.5


def autocrop_blanco(img: Image.Image) -> Image.Image:
    """Recorte suave de márgenes blancos grandes conservando portadillas y primeras páginas."""
    bg = Image.new("RGB", img.size, (255, 255, 255))
    diff = ImageChops.difference(img.convert("RGB"), bg)
    bbox = ImageChops.add(diff, diff, 2.0, -20).getbbox()
    if bbox and (bbox[2] - bbox[0]) > img.width * 0.35 and (bbox[3] - bbox[1]) > img.height * 0.35:
        return img.crop(bbox)
    return img


def to_webp(img: Image.Image, max_w: int = 400, q: int = 80) -> bytes:
    rgb = autocrop_blanco(img.convert("RGB"))
    if rgb.width > max_w:
        rgb = rgb.resize((max_w, max(1, int(rgb.height * max_w / rgb.width))), Image.Resampling.LANCZOS)
    buf = io.BytesIO()
    rgb.save(buf, format="WEBP", quality=q)
    return buf.getvalue()


def extraer_portada_pdf(pdf_bytes: bytes):
    doc = fitz.open(stream=pdf_bytes, filetype="pdf")
    try:
        for idx in range(min(3, len(doc))):
            pix = doc[idx].get_pixmap(dpi=130)
            img = Image.open(io.BytesIO(pix.tobytes("png"))).convert("RGB")
            if not es_blanca(img):
                return to_webp(img), f"pdf_p{idx + 1}"
    finally:
        doc.close()
    return None, None


def buscar_wikimedia_webp(query: str):
    try:
        r = requests.get(
            "https://commons.wikimedia.org/w/api.php",
            params={
                "action": "query",
                "generator": "search",
                "gsrnamespace": 6,
                "gsrsearch": query,
                "gsrlimit": 5,
                "prop": "imageinfo",
                "iiprop": "url|mime|extmetadata",
                "iiurlwidth": 600,
                "format": "json",
            },
            headers={"User-Agent": "TheGreatPuzzleProject/1.0 (Catalogo Fase 3)"},
            timeout=15,
        )
        if r.status_code != 200:
            return None
        for p in r.json().get("query", {}).get("pages", {}).values():
            info = p.get("imageinfo", [{}])[0]
            if (info.get("mime") or "").lower() not in ("image/jpeg", "image/png", "image/webp"):
                continue
            u = info.get("thumburl") or info.get("url")
            if not u:
                continue
            ir = requests.get(u, headers={"User-Agent": "TheGreatPuzzleProject/1.0"}, timeout=20)
            if ir.status_code != 200:
                continue
            img = Image.open(io.BytesIO(ir.content)).convert("RGB")
            if img.width < 200:
                continue
            ext = info.get("extmetadata", {})
            artist = re.sub(r"<[^>]+>", "", (ext.get("Artist", {}) or {}).get("value", "")).strip()
            lic = (ext.get("LicenseShortName", {}) or {}).get("value", "Wikimedia Commons").strip()
            credito = f"{artist[:60]} | {lic}" if artist else f"Wikimedia Commons | {lic}"
            return to_webp(img), credito, info.get("descriptionurl") or u
    except Exception:
        pass
    return None


def parse_anio(v):
    if not v:
        return None
    m = re.search(r"\b(1\d{3}|20\d{2})\b", str(v))
    return int(m.group(1)) if m else None


def sql_lit(v):
    if v is None:
        return "NULL"
    if isinstance(v, (int, float)):
        return str(v)
    return "'" + str(v).replace("'", "''") + "'"


def main():
    parser = argparse.ArgumentParser(description="Fase 3 producción local Catálogo de Libros TGP")
    parser.add_argument("--limite", type=int, default=None, help="Límite de libros pendientes a procesar en esta corrida")
    parser.add_argument("--workers", type=int, default=5, help="Cantidad de hilos paralelos (default: 5)")
    parser.add_argument("--batch-size", type=int, default=25, help="Tamaño de lote para D1 y Vectorize (default: 25)")
    args = parser.parse_args()

    t_start = time.time()
    assert ARCHIVO_CORPUS.exists(), f"Falta {ARCHIVO_CORPUS}"
    assert ARCHIVO_BLOCKLIST.exists(), f"Falta {ARCHIVO_BLOCKLIST}"

    env = cargar_credenciales_locales()
    turso_endpoint = env["TURSO_DATABASE_URL"].strip().replace("libsql://", "https://").rstrip("/") + "/v2/pipeline"
    turso_token = env["TURSO_AUTH_TOKEN"]
    cf_account_id = env["R2_ACCOUNT_ID"]
    cf_token = env["CF_TOKEN_RESOLVED"]
    r2_bucket = env.get("R2_BUCKET_NAME", "tgp-storage")

    blocklist = json.loads(ARCHIVO_BLOCKLIST.read_text(encoding="utf-8"))
    blocked_hashes = {x["book_hash"] for x in blocklist if x.get("book_hash")}
    blocked_rutas = {norm_path(x.get("archivo_origen", "")) for x in blocklist if x.get("archivo_origen")}

    procesados = set()
    if ARCHIVO_AVANCE.exists():
        procesados = {ln.strip() for ln in ARCHIVO_AVANCE.read_text(encoding="utf-8").splitlines() if ln.strip()}

    errores_previos = []
    if ARCHIVO_ERRORES.exists():
        try:
            errores_previos = json.loads(ARCHIVO_ERRORES.read_text(encoding="utf-8"))
            if not isinstance(errores_previos, list):
                errores_previos = []
        except Exception:
            errores_previos = []

    corpus = json.loads(ARCHIVO_CORPUS.read_text(encoding="utf-8"))
    pendientes = [
        x
        for x in corpus
        if not x.get("ya_ingestado")
        and x["book_hash"] not in procesados
        and x["book_hash"] not in blocked_hashes
        and norm_path(x.get("archivo_origen", "")) not in blocked_rutas
    ]
    if args.limite is not None and args.limite > 0:
        pendientes = pendientes[: args.limite]

    log_msg(
        f"INICIO FASE 3 LOCAL | Corpus: {len(corpus)} | Blocklist: {len(blocked_hashes)} | "
        f"Ya completados: {len(procesados)} | Pendientes esta corrida: {len(pendientes)} | "
        f"Workers: {args.workers} | Lote: {args.batch_size}"
    )
    if not pendientes:
        log_msg("FIN: No quedan libros pendientes por procesar.")
        return

    gcs_client = storage.Client(project=GCS_PROJECT_ID)
    gcs_bucket = gcs_client.bucket(GCS_BUCKET_IOWA)
    s3_r2 = boto3.client(
        "s3",
        endpoint_url=f"https://{cf_account_id}.r2.cloudflarestorage.com",
        aws_access_key_id=env["R2_ACCESS_KEY_ID"],
        aws_secret_access_key=env["R2_SECRET_ACCESS_KEY"],
        region_name="auto",
    )
    gemini_client = genai.Client(api_key=env["GEMINI_API_KEY"])

    def turso_query(sql: str, q_args=None) -> list:
        stmt = {"sql": sql}
        if q_args:
            stmt["args"] = q_args
        for intento in range(4):
            try:
                r = requests.post(
                    turso_endpoint,
                    headers={"Authorization": f"Bearer {turso_token}", "Content-Type": "application/json"},
                    json={"requests": [{"type": "execute", "stmt": stmt}, {"type": "close"}]},
                    timeout=45,
                )
                if r.status_code in (429, 502, 503, 504):
                    raise requests.HTTPError(f"HTTP {r.status_code}", response=r)
                r.raise_for_status()
                res = r.json()["results"][0]
                if res.get("type") == "error":
                    raise RuntimeError(res["error"])
                inner = res["response"]["result"]
                cols = [c["name"] for c in inner["cols"]]
                return [
                    {
                        c: (row[i].get("value") if isinstance(row[i], dict) and row[i].get("type") != "null" else None)
                        for i, c in enumerate(cols)
                    }
                    for row in inner["rows"]
                ]
            except Exception:
                if intento == 3:
                    raise
                time.sleep(2 * (intento + 1))
        return []

    def procesar_un_libro(item: dict) -> dict:
        bh = item["book_hash"]
        ruta_item = item.get("archivo_origen", "")
        if bh in blocked_hashes or norm_path(ruta_item) in blocked_rutas:
            raise RuntimeError(f"Bloqueado por blocklist_privados: {bh}")

        rows = turso_query(
            """SELECT book_hash, archivo_origen, titulo_canonico, autor, anio_publicacion,
                      epoca_estudiada, temas_clave, resumen_2_lineas, corpus_estatuto,
                      vector_extract(emb) AS emb_json
               FROM libros WHERE book_hash = ? LIMIT 1""",
            [{"type": "text", "value": bh}],
        )
        if not rows:
            raise RuntimeError(f"No encontrado en Turso: {bh}")
        reg = rows[0]
        if not reg.get("emb_json"):
            raise RuntimeError(f"Sin embedding 768d en Turso: {bh}")

        archivo_gcs = reg.get("archivo_origen") or ruta_item
        if norm_path(archivo_gcs) in blocked_rutas:
            raise RuntimeError(f"Ruta Turso bloqueada por blocklist_privados: {bh}")

        pdf_bytes = gcs_bucket.blob(archivo_gcs).download_as_bytes()
        doc = fitz.open(stream=pdf_bytes, filetype="pdf")
        try:
            texto = "\n".join(doc[i].get_text("text") for i in range(min(5, len(doc)))).strip()
        finally:
            doc.close()

        # Gemini 2.5 Flash con backoff ante 429/503
        meta = None
        for intento in range(5):
            try:
                resp = gemini_client.models.generate_content(
                    model="gemini-2.5-flash",
                    contents=[
                        f"Metadatos Turso: {json.dumps({k: reg.get(k) for k in ('titulo_canonico','autor','anio_publicacion','resumen_2_lineas','temas_clave','corpus_estatuto')}, ensure_ascii=False)}",
                        f"Extracto PDF:\n{texto[:3500]}",
                    ],
                    config=types.GenerateContentConfig(
                        system_instruction=PROMPT_SISTEMA,
                        response_mime_type="application/json",
                        temperature=0.1,
                    ),
                )
                meta = json.loads(resp.text)
                break
            except Exception as e:
                err_s = str(e)
                if intento == 4:
                    raise
                if "429" in err_s or "503" in err_s or "RESOURCE_EXHAUSTED" in err_s or "UNAVAILABLE" in err_s:
                    time.sleep(4 * (intento + 1))
                else:
                    time.sleep(2 * (intento + 1))

        titulo = reg.get("titulo_canonico") or item.get("titulo_canonico") or Path(archivo_gcs).stem
        autor_turso = (reg.get("autor") or "").strip()
        autor = autor_turso if autor_turso and autor_turso.lower() != "desconocido" else (meta.get("autor") or "Anónimo")
        anio = parse_anio(reg.get("anio_publicacion")) or parse_anio(meta.get("anio"))
        tesis = (reg.get("resumen_2_lineas") or "").strip() or (meta.get("tesis_breve") or "").strip()

        categoria = meta.get("categoria", "historia")
        if categoria not in CATEGORIAS_VALIDAS:
            categoria = "historia"

        dominio = meta.get("dominio", "sistemas-de-sentido-y-creencia")
        if dominio not in DOMINIOS_009:
            dominio = "sistemas-de-sentido-y-creencia"

        capa = meta.get("capa_editorial", "archivo_historico")
        if capa not in CAPAS_VALIDAS:
            capa = "archivo_historico"

        funcion = meta.get("funcion_en_tesis", "evidencia_historica")
        if funcion not in FUNCIONES_VALIDAS:
            funcion = "evidencia_historica"

        estatuto = meta.get("estatuto_epistemico", "consenso_documentado")
        if estatuto not in ESTATUTOS_VALIDOS:
            estatuto = "consenso_documentado"

        soporte = meta.get("soporte_evidencia", "bibliografia_academica")
        if soporte not in SOPORTES_VALIDOS:
            soporte = "bibliografia_academica"

        # Reglas estrictas 009 + 0017 (criterio no-debunker)
        if capa == "canon_tgp":
            funcion = "corpus_ideas_alternativo"
            soporte = "texto_heterodoxo"
            estatuto = "alternativo_esoterico"
        elif funcion == "marco_cultural_literario":
            capa = "archivo_historico"

        # Portada WebP en R2: pág 1 -> 2 -> 3 -> Wikimedia -> requiere_portada_manual
        wb, p_orig = extraer_portada_pdf(pdf_bytes)
        p_cred, p_url = "Portada PDF", ""
        r2_url = f"{R2_URL_PUBLICA}/portadas-libros/{bh}.webp"
        if not wb:
            wk = buscar_wikimedia_webp(f"{titulo} {autor or ''}")
            if wk:
                wb, p_cred, p_url = wk
                p_orig = "wikimedia_webp"
            else:
                p_orig = "requiere_portada_manual"
                p_cred = ""
                r2_url = ""
        if wb:
            s3_r2.put_object(
                Bucket=r2_bucket,
                Key=f"portadas-libros/{bh}.webp",
                Body=wb,
                ContentType="image/webp",
                CacheControl="public, max-age=31536000",
            )

        vec = [float(x) for x in json.loads(reg["emb_json"])]
        if len(vec) != 768:
            raise RuntimeError(f"Dimensión de embedding inesperada ({len(vec)} != 768) para {bh}")

        return {
            "d1": {
                "book_hash": bh,
                "archivo_iowa": archivo_gcs,
                "titulo": titulo,
                "autor": autor,
                "anio": anio,
                "categoria": categoria,
                "dominio": dominio,
                "epoca_o_cultura": reg.get("epoca_estudiada") or meta.get("epoca_o_cultura"),
                "tesis_breve": tesis,
                "temas_clave": reg.get("temas_clave"),
                "url_portada_r2": r2_url,
                "portada_origen": p_orig,
                "portada_credito": p_cred,
                "portada_url_origen": p_url,
                "estatuto_epistemico": estatuto,
                "soporte_evidencia": soporte,
                "capa_editorial": capa,
                "funcion_en_tesis": funcion,
                "corpus_estatuto_turso": reg.get("corpus_estatuto"),
            },
            "vec": {
                "id": f"book:{bh}",
                "values": vec,
                "metadata": {
                    "kind": "book",
                    "tipo": "libro",
                    "libro_id": bh,
                    "titulo": titulo[:120],
                    "autor": (autor or "")[:80],
                    "categoria": categoria,
                    "dominio": dominio,
                    "estatuto": estatuto,
                    "capa_editorial": capa,
                },
            },
        }

    def enviar_lote_cloudflare(lote_ok: list):
        if not lote_ok:
            return
        sql_batch = "\n".join(
            "INSERT OR REPLACE INTO catalogo_libros ("
            "book_hash, match_turso, archivo_iowa, titulo, autor, anio, categoria, dominio, "
            "epoca_o_cultura, tesis_breve, temas_clave, url_portada_r2, portada_origen, "
            "portada_credito, portada_url_origen, origen_fuente, estatuto_epistemico, "
            "soporte_evidencia, capa_editorial, estado_curatorial, funcion_en_tesis, "
            "corpus_estatuto_turso, vector_origen"
            f") VALUES ({', '.join([sql_lit(r['d1']['book_hash']), '1', sql_lit(r['d1']['archivo_iowa']), sql_lit(r['d1']['titulo']), sql_lit(r['d1']['autor']), sql_lit(r['d1']['anio']), sql_lit(r['d1']['categoria']), sql_lit(r['d1']['dominio']), sql_lit(r['d1']['epoca_o_cultura']), sql_lit(r['d1']['tesis_breve']), sql_lit(r['d1']['temas_clave']), sql_lit(r['d1']['url_portada_r2']), sql_lit(r['d1']['portada_origen']), sql_lit(r['d1']['portada_credito']), sql_lit(r['d1']['portada_url_origen']), sql_lit('biblioteca_pdf'), sql_lit(r['d1']['estatuto_epistemico']), sql_lit(r['d1']['soporte_evidencia']), sql_lit(r['d1']['capa_editorial']), sql_lit('corpus_activo'), sql_lit(r['d1']['funcion_en_tesis']), sql_lit(r['d1']['corpus_estatuto_turso']), sql_lit('turso_emb_768d')])});"
            for r in lote_ok
        )

        headers_json = {"Authorization": f"Bearer {cf_token}", "Content-Type": "application/json"}
        headers_ndjson = {"Authorization": f"Bearer {cf_token}", "Content-Type": "application/x-ndjson"}
        ndjson = "\n".join(json.dumps(r["vec"], ensure_ascii=False) for r in lote_ok).encode("utf-8")

        for intento in range(5):
            rd1 = requests.post(
                f"https://api.cloudflare.com/client/v4/accounts/{cf_account_id}/d1/database/{CF_D1_DATABASE_ID}/query",
                headers=headers_json,
                json={"sql": sql_batch},
                timeout=60,
            )
            if rd1.status_code == 401:
                raise AuthExpiredError("HTTP 401 en Cloudflare D1 (token OAuth de wrangler vencido). Corré `npx wrangler whoami` y retomá.")
            if rd1.status_code in (429, 502, 503, 504):
                if intento == 4:
                    rd1.raise_for_status()
                time.sleep(4 * (intento + 1))
                continue
            rd1.raise_for_status()
            d1_body = rd1.json()
            if not d1_body.get("success", False):
                raise RuntimeError(f"D1 API error: {d1_body.get('errors')}")

            rvec = requests.post(
                f"https://api.cloudflare.com/client/v4/accounts/{cf_account_id}/vectorize/v2/indexes/{CF_VECTORIZE_INDEX}/upsert",
                headers=headers_ndjson,
                data=ndjson,
                timeout=60,
            )
            if rvec.status_code == 401:
                raise AuthExpiredError("HTTP 401 en Cloudflare Vectorize (token OAuth de wrangler vencido). Corré `npx wrangler whoami` y retomá.")
            if rvec.status_code in (429, 502, 503, 504):
                if intento == 4:
                    rvec.raise_for_status()
                time.sleep(4 * (intento + 1))
                continue
            rvec.raise_for_status()
            vec_body = rvec.json()
            if not vec_body.get("success", False):
                raise RuntimeError(f"Vectorize API error: {vec_body.get('errors')}")
            break

        with open(ARCHIVO_AVANCE, "a", encoding="utf-8") as f:
            for r in lote_ok:
                f.write(r["d1"]["book_hash"] + "\n")

    errores_corrida = []
    total_ok = 0

    try:
        for start in range(0, len(pendientes), args.batch_size):
            tanda = pendientes[start : start + args.batch_size]
            lote_ok = []
            with ThreadPoolExecutor(max_workers=args.workers) as ex:
                fut_map = {ex.submit(procesar_un_libro, it): it for it in tanda}
                for fut in as_completed(fut_map):
                    it = fut_map[fut]
                    try:
                        lote_ok.append(fut.result())
                    except Exception as e:
                        err_entry = {
                            "timestamp": datetime.now().isoformat(timespec="seconds"),
                            "book_hash": it["book_hash"],
                            "archivo": it.get("archivo_origen", ""),
                            "error": str(e),
                        }
                        errores_corrida.append(err_entry)
                        log_msg(f"ERROR libro {it['book_hash']}: {e}")

            enviar_lote_cloudflare(lote_ok)
            total_ok += len(lote_ok)
            if errores_corrida:
                ARCHIVO_ERRORES.write_text(
                    json.dumps(errores_previos + errores_corrida, ensure_ascii=False, indent=2),
                    encoding="utf-8",
                )
            log_msg(
                f"Tanda {start + 1}-{start + len(tanda)}/{len(pendientes)} | "
                f"OK tanda: {len(lote_ok)} | OK corrida: {total_ok} | Errores corrida: {len(errores_corrida)}"
            )
    except AuthExpiredError as auth_err:
        err_entry = {
            "timestamp": datetime.now().isoformat(timespec="seconds"),
            "book_hash": "AUTH_401",
            "archivo": "",
            "error": str(auth_err),
        }
        errores_corrida.append(err_entry)
        ARCHIVO_ERRORES.write_text(
            json.dumps(errores_previos + errores_corrida, ensure_ascii=False, indent=2),
            encoding="utf-8",
        )
        log_msg(f"FRENO LIMPIO 401: {auth_err}")
        sys.exit(2)

    if errores_corrida or not ARCHIVO_ERRORES.exists():
        ARCHIVO_ERRORES.write_text(
            json.dumps(errores_previos + errores_corrida, ensure_ascii=False, indent=2),
            encoding="utf-8",
        )

    elapsed = round(time.time() - t_start, 1)
    log_msg(
        f"FASE 3 CORRIDA FINALIZADA en {elapsed}s | OK: {total_ok} | Errores: {len(errores_corrida)} | "
        f"Total acumulado en avance_fase3.txt: {len(procesados) + total_ok}"
    )


if __name__ == "__main__":
    main()
