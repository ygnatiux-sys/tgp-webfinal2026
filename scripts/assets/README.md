# Bichonautas — Procesador de Sprites

Script de procesamiento de las hojas de expresión de los personajes Bichonautas.

## Prerequisitos

```bash
pip install -r requirements.txt
```

> **Nota:** `rembg` requiere descarga del modelo (~170 MB en la primera ejecución). Asegurate de tener conexión.

## Uso

### 1. Colocar las imágenes fuente

Guardá cada imagen en `scripts/assets/input/` con el siguiente formato de nombre:

```
{id}_expresiones.jpg   (o .png)
```

Donde `{id}` es uno de: `llama`, `carpincho`, `quirquincho`, `ballena`, `pinguino`, `tucan`.

**Ejemplo:**
```
scripts/assets/input/
  llama_expresiones.jpg
  carpincho_expresiones.jpg
  quirquincho_expresiones.jpg
  ballena_expresiones.jpg
  pinguino_expresiones.jpg
  tucan_expresiones.jpg
```

### 2. Ejecutar el script

```bash
python scripts/assets/process_sprites.py
```

O para procesar solo un personaje:
```bash
python scripts/assets/process_sprites.py --character llama
```

### 3. Resultados

El script genera en `public/game/characters/{id}/`:
```
{id}-full.png           ← Cuerpo completo (mitad izquierda), fondo removido
{id}-expressions.png    ← Hoja de 3×2 con las 6 expresiones, fondos removidos
{id}-expr-0-alegria.png ← Expresiones individuales (una por archivo)
{id}-expr-1-sorpresa.png
{id}-expr-2-duda.png
{id}-expr-3-risa.png
{id}-expr-4-susto.png
{id}-expr-5-enojo.png
manifest.json           ← Mapa de coordenadas para Phaser
```

### Estructura del manifest.json

```json
{
  "character": "llama",
  "spriteSheet": "/game/characters/llama/llama-expressions.png",
  "frameWidth": 240,
  "frameHeight": 240,
  "frames": [
    { "index": 0, "key": "alegria",  "label": "Alegría",   "x": 0,   "y": 0 },
    { "index": 1, "key": "sorpresa", "label": "Sorpresa",  "x": 240, "y": 0 },
    { "index": 2, "key": "duda",     "label": "Duda",      "x": 480, "y": 0 },
    { "index": 3, "key": "risa",     "label": "Risa",      "x": 0,   "y": 240 },
    { "index": 4, "key": "susto",    "label": "Susto",     "x": 240, "y": 240 },
    { "index": 5, "key": "enojo",    "label": "Enojo",     "x": 480, "y": 240 }
  ]
}
```

## Notas de las imágenes fuente

Cada imagen tiene el layout:
- **Mitad izquierda (~50%):** cuerpo completo del personaje
- **Mitad derecha (~50%):** grilla 3 columnas × 2 filas de expresiones faciales

El script detecta el punto de corte buscando el margen de espacio negativo entre las dos mitades.

## ⚠️ No ejecutar hasta tener las imágenes fuente

Este script **no se ejecuta automáticamente**. Requiere que coloques los archivos fuente en `scripts/assets/input/` primero.
