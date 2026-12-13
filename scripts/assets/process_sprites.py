#!/usr/bin/env python3
"""
process_sprites.py
==================
Procesador de hojas de expresión para Bichonautas Gastronómicos.

Layout calibrado para las hojas de personajes (1024x558 px):
  - Mitad Izquierda (x: 0..375, y: 20..535):
      Cuerpo completo del personaje. Se extrae, se elimina fondo blanco
      con rembg y se ajusta a su bounding box transparente.
  - Mitad Derecha (Grilla 3×2 con bordes y etiquetas):
      Col 0: x in [389, 588]
      Col 1: x in [589, 788]
      Col 2: x in [789, 988]
      Fila 0: y in [76, 251]  (Expresiones 0, 1, 2)
      Fila 1: y in [306, 484] (Expresiones 3, 4, 5)

Salida por cada personaje en public/game/characters/{id}/:
  - {id}-full.png           ← Cuerpo completo transparente
  - {id}-expressions.png    ← Sprite sheet 3×2 (720×480 px, celdas de 240×240)
  - {id}-expr-{idx}-{key}.png ← 6 expresiones individuales transparentes
  - manifest.json           ← Coordenadas y metadatos para Phaser 3
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

try:
    from PIL import Image
except ImportError:
    sys.exit("❌ Pillow no encontrado. Ejecutá: pip install -r scripts/assets/requirements.txt")

try:
    from rembg import new_session, remove as rembg_remove
except ImportError:
    sys.exit("❌ rembg no encontrado. Ejecutá: pip install 'rembg[cpu]'")

# ---------------------------------------------------------------------------
# Configuración por personaje
# ---------------------------------------------------------------------------
CHARACTER_CONFIG: dict[str, dict] = {
    "llama": {
        "expressions": [
            ("alegria",  "Alegría"),
            ("sorpresa", "Sorpresa"),
            ("duda",     "Duda"),
            ("risa",     "Risa"),
            ("susto",    "Susto"),
            ("enojo",    "Enojo"),
        ]
    },
    "carpincho": {
        "expressions": [
            ("alegria",  "Alegría"),
            ("sorpresa", "Sorpresa"),
            ("duda",     "Duda"),
            ("risa",     "Risa"),
            ("susto",    "Susto"),
            ("enojo",    "Enojo"),
        ]
    },
    "quirquincho": {
        "expressions": [
            ("alegria",  "Alegría"),
            ("sorpresa", "Sorpresa"),
            ("duda",     "Duda"),
            ("risa",     "Risa"),
            ("susto",    "Susto"),
            ("enojo",    "Enojo"),
        ]
    },
    "ballena": {
        "expressions": [
            ("alegria",    "Alegría Radiante"),
            ("euforia",    "Euforia Saltarina"),
            ("entusiasmo", "Entusiasmo Curioso"),
            ("risa",       "Risa Contagiosa"),
            ("bienvenida", "Bienvenida Calurosa"),
            ("carinoso",   "Cariñoso (Abrazo)"),
        ]
    },
    "pinguino": {
        "expressions": [
            ("alegria",  "Alegría (Nerviosa)"),
            ("sorpresa", "Sorpresa (Inesperada)"),
            ("duda",     "Duda (Preocupada)"),
            ("risa",     "Risa Frenética"),
            ("susto",    "Susto (Pánico)"),
            ("enojo",    "Enojo (Frustrado)"),
        ]
    },
    "tucan": {
        "expressions": [
            ("alegria",  "Alegría Maniaca"),
            ("euforia",  "Euforia Histérica"),
            ("duda",     "Duda Inquieta"),
            ("risa",     "Risa Compulsiva"),
            ("susto",    "Susto Paranoico"),
            ("enojo",    "Enojo Impulsivo"),
        ]
    },
}

CELL_BOXES = [
    # Fila 0
    (389, 76, 588, 251),   # Col 0
    (589, 76, 788, 251),   # Col 1
    (789, 76, 988, 251),   # Col 2
    # Fila 1
    (389, 306, 588, 484),  # Col 0
    (589, 306, 788, 484),  # Col 1
    (789, 306, 988, 484),  # Col 2
]

EXPR_SIZE = 240
GRID_COLS = 3
GRID_ROWS = 2

REPO_ROOT = Path(__file__).resolve().parent.parent.parent
INPUT_DIR = REPO_ROOT / "scripts" / "assets" / "input"
OUTPUT_BASE = REPO_ROOT / "public" / "game" / "characters"


def crop_to_content(img: Image.Image, padding: int = 4) -> Image.Image:
    """Recorta la imagen a su bounding box alpha no vacío con un margen."""
    bbox = img.getbbox()
    if not bbox:
        return img
    left, top, right, bottom = bbox
    left = max(0, left - padding)
    top = max(0, top - padding)
    right = min(img.width, right + padding)
    bottom = min(img.height, bottom + padding)
    return img.crop((left, top, right, bottom))


def fit_in_square(img: Image.Image, size: int) -> Image.Image:
    """Escala proporcionalmente y centra la imagen en un lienzo cuadrado transparente."""
    w, h = img.size
    ratio = min((size - 16) / w, (size - 16) / h)
    new_w = max(1, int(w * ratio))
    new_h = max(1, int(h * ratio))

    resized = img.resize((new_w, new_h), Image.LANCZOS)
    canvas = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    offset_x = (size - new_w) // 2
    offset_y = (size - new_h) // 2
    canvas.paste(resized, (offset_x, offset_y), resized)
    return canvas


def process_character(character_id: str, session) -> None:
    print(f"\n{'='*60}")
    print(f"🦙 Procesando personaje: {character_id.upper()}")
    print(f"{'='*60}")

    source_path = INPUT_DIR / f"{character_id}_expresiones.jpg"
    if not source_path.exists():
        candidates = list(INPUT_DIR.glob(f"{character_id}*"))
        if not candidates:
            print(f"⚠️  No se encontró {source_path.name}")
            return
        source_path = candidates[0]

    print(f"📂 Archivo fuente: {source_path.name}")
    raw_img = Image.open(source_path).convert("RGB")

    out_dir = OUTPUT_BASE / character_id
    out_dir.mkdir(parents=True, exist_ok=True)

    # 1. Cuerpo completo (mitad izquierda)
    print("  [1/3] Extrayendo y segmentando cuerpo completo...")
    left_crop = raw_img.crop((0, 20, 375, 535))
    left_no_bg = rembg_remove(left_crop.convert("RGBA"), session=session)
    left_trimmed = crop_to_content(left_no_bg, padding=8)
    full_body_filename = f"{character_id}-full.png"
    left_trimmed.save(out_dir / full_body_filename, "PNG")
    print(f"        ✓ Guardado: {full_body_filename} ({left_trimmed.size[0]}x{left_trimmed.size[1]}px)")

    # 2. Expresiones faciales individuales (3x2)
    print("  [2/3] Extrayendo 6 expresiones calibradas...")
    config = CHARACTER_CONFIG[character_id]
    expressions = config["expressions"]
    frames = []

    sheet_w = GRID_COLS * EXPR_SIZE
    sheet_h = GRID_ROWS * EXPR_SIZE
    sprite_sheet = Image.new("RGBA", (sheet_w, sheet_h), (0, 0, 0, 0))

    for idx, (key, label) in enumerate(expressions):
        box = CELL_BOXES[idx]
        cell_raw = raw_img.crop(box)
        cell_no_bg = rembg_remove(cell_raw.convert("RGBA"), session=session)
        cell_fitted = fit_in_square(cell_no_bg, EXPR_SIZE)

        single_filename = f"{character_id}-expr-{idx}-{key}.png"
        cell_fitted.save(out_dir / single_filename, "PNG")

        col = idx % GRID_COLS
        row = idx // GRID_COLS
        sheet_x = col * EXPR_SIZE
        sheet_y = row * EXPR_SIZE
        sprite_sheet.paste(cell_fitted, (sheet_x, sheet_y), cell_fitted)

        frames.append({
            "index": idx,
            "key": key,
            "label": label,
            "x": sheet_x,
            "y": sheet_y,
            "width": EXPR_SIZE,
            "height": EXPR_SIZE,
            "file": single_filename,
        })
        print(f"        ✓ Expresión {idx}: {label} ({key}) → {single_filename}")

    # 3. Sprite Sheet consolidado
    print("  [3/3] Guardando Sprite Sheet y manifest.json...")
    sheet_filename = f"{character_id}-expressions.png"
    sprite_sheet.save(out_dir / sheet_filename, "PNG")
    print(f"        ✓ Sprite sheet: {sheet_filename} ({sheet_w}x{sheet_h}px)")

    manifest = {
        "character": character_id,
        "spriteSheet": f"/game/characters/{character_id}/{sheet_filename}",
        "spriteFull": f"/game/characters/{character_id}/{full_body_filename}",
        "frameWidth": EXPR_SIZE,
        "frameHeight": EXPR_SIZE,
        "frames": frames,
    }
    with open(out_dir / "manifest.json", "w", encoding="utf-8") as f:
        json.dump(manifest, f, ensure_ascii=False, indent=2)
    print(f"        ✓ Manifest generado: manifest.json")


def main() -> None:
    parser = argparse.ArgumentParser(description="Procesa sprites de Bichonautas")
    parser.add_argument("--character", choices=list(CHARACTER_CONFIG.keys()), help="Personaje específico")
    args = parser.parse_args()

    print("🧠 Inicializando sesión de segmentación ONNX...")
    session = new_session("bria-rmbg")

    characters = [args.character] if args.character else list(CHARACTER_CONFIG.keys())
    for char_id in characters:
        process_character(char_id, session)

    print("\n🎉 Todos los personajes fueron procesados con éxito.")


if __name__ == "__main__":
    main()
