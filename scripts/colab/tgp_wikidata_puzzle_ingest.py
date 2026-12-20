"""
tgp_wikidata_puzzle_ingest.py
Script listo para Google Colab o terminal local para enriquecer Puzzles de TGP desde Wikidata.

Reglas de seguridad:
  - Por defecto corre en modo simulacro (--dry-run): consulta Wikidata en vivo, arma el payload
    validado 6x12 con fuente obligatoria y lo imprime sin escribir en Cloudflare D1.
  - Con --send, lee COLAB_INGEST_TOKEN desde google.colab.userdata o variable de entorno
    (NUNCA en texto plano) y lo envía a POST /api/v1/colab-ingest, entrando siempre a Aduana
    (nodos: 'auto_soma_pending', aristas: 'pendiente').
"""

import argparse
import json
import os
import sys
import urllib.parse
import urllib.request

WIKIDATA_API = "https://www.wikidata.org/w/api.php"
USER_AGENT = "TGP-Colab-Ingest/1.0 (https://thegreatpuzzleproject.com)"
DEFAULT_ENDPOINT = "https://tgp-webfinal2026.pages.dev/api/v1/colab-ingest"

# Muestra piloto verificable para Folclore Argentino (sin QIDs inventados: se resuelven en vivo)
SAMPLE_FOLCLORE_SEED = {
    "puzzle_slug": "folclore",
    "entities": [
        {"query": "Atahualpa Yupanqui", "type": "autor", "subtipo_entidad": "persona", "epoch": "Siglo XX"},
        {"query": "Mercedes Sosa", "type": "autor", "subtipo_entidad": "persona", "epoch": "Siglo XX"},
        {"query": "Festival de Cosquín", "type": "acontecimiento", "subtipo_entidad": "institucion", "epoch": "Siglo XX"},
    ],
    "relations": [
        {
            "source_query": "Mercedes Sosa",
            "target_query": "Atahualpa Yupanqui",
            "relation_type": "DERIVA_DE",
            "sub_arista": "genealogia_o_influencia",
            "relation_label": "Retoma e interpreta el repertorio criollo y social de Atahualpa Yupanqui",
            "nivel_certeza": "verificado",
            "anio_inicio": "1962",
            "fuente": "Sergio Pujol, Historia del baile / Canciones argentinas (2004)",
            "nota_breve": "Consagración en Cosquín 1965 interpretando repertorio fundacional.",
        },
        {
            "source_query": "Mercedes Sosa",
            "target_query": "Festival de Cosquín",
            "relation_type": "SITUADO_EN",
            "sub_arista": "marco_espacio_tiempo",
            "relation_label": "Irrumpe en la escena nacional en la edición de 1965 presentada por Jorge Cafrune",
            "nivel_certeza": "verificado",
            "anio_inicio": "1965",
            "fuente": "Fabián Matus, Mercedes Sosa: La Negra (2016)",
            "nota_breve": "Hito del Nuevo Cancionero en la Plaza Próspero Molina.",
        },
    ],
}


def wikidata_search_entity(query: str, lang: str = "es") -> dict | None:
    params = urllib.parse.urlencode(
        {"action": "wbsearchentities", "search": query, "language": lang, "limit": 1, "format": "json"}
    )
    req = urllib.request.Request(f"{WIKIDATA_API}?{params}", headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=15) as resp:
        data = json.loads(resp.read().decode("utf-8"))
    hits = data.get("search") or []
    if not hits:
        return None
    hit = hits[0]
    return {
        "wikidata_qid": hit["id"],
        "label": hit.get("label") or query,
        "summary": hit.get("description") or "",
    }


def build_payload_from_wikidata(spec: dict) -> dict:
    resolved_nodes = []
    qid_by_query = {}

    for item in spec["entities"]:
        wd = wikidata_search_entity(item["query"])
        if not wd:
            raise RuntimeError(f"No se encontró QID en Wikidata para: {item['query']}")
        qid_by_query[item["query"]] = wd["wikidata_qid"]
        resolved_nodes.append(
            {
                "label": wd["label"],
                "type": item["type"],
                "subtipo_entidad": item["subtipo_entidad"],
                "wikidata_qid": wd["wikidata_qid"],
                "summary": wd["summary"],
                "epoch": item.get("epoch"),
            }
        )

    resolved_edges = []
    for rel in spec["relations"]:
        resolved_edges.append(
            {
                "source_qid": qid_by_query[rel["source_query"]],
                "target_qid": qid_by_query[rel["target_query"]],
                "relation_type": rel["relation_type"],
                "sub_arista": rel["sub_arista"],
                "relation_label": rel["relation_label"],
                "nivel_certeza": rel.get("nivel_certeza", "verificado"),
                "anio_inicio": rel.get("anio_inicio"),
                "fuente": rel["fuente"],
                "nota_breve": rel.get("nota_breve"),
            }
        )

    return {
        "puzzle_slug": spec["puzzle_slug"],
        "nodes": resolved_nodes,
        "edges": resolved_edges,
    }


def get_ingest_token() -> str:
    token = os.environ.get("COLAB_INGEST_TOKEN", "").strip()
    if token:
        return token
    try:
        from google.colab import userdata  # type: ignore
        return (userdata.get("COLAB_INGEST_TOKEN") or "").strip()
    except Exception:
        return ""


def main() -> int:
    parser = argparse.ArgumentParser(description="Ingesta TGP Puzzles desde Wikidata hacia Cloudflare D1")
    parser.add_argument("--send", action="store_true", help="Enviar POST real a la Aduana (sin esto corre en --dry-run)")
    parser.add_argument("--endpoint", default=DEFAULT_ENDPOINT, help="URL del endpoint /api/v1/colab-ingest")
    args = parser.parse_args()

    payload = build_payload_from_wikidata(SAMPLE_FOLCLORE_SEED)

    if not args.send:
        print(json.dumps({"mode": "DRY-RUN (0 escrituras en D1)", "payload": payload}, ensure_ascii=False, indent=2))
        return 0

    token = get_ingest_token()
    if not token:
        print("ERROR: falta COLAB_INGEST_TOKEN en env o Secrets de Colab.", file=sys.stderr)
        return 1

    req = urllib.request.Request(
        args.endpoint,
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Content-Type": "application/json",
            "Authorization": f"Bearer {token}",
            "User-Agent": USER_AGENT,
        },
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=20) as resp:
        print(resp.read().decode("utf-8"))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
