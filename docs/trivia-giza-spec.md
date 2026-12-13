# Ficha Técnica y Validación Editorial: TGP Culture & Heritage Trivia (Piloto Pirámides de Guiza)

> **Estado:** Fase 1 Validada (Excel Maestro + CSV + Esquema Zod + Activos SVG + Script GCS)  
> **Mazo ID:** `giza-plateau-pilot`  
> **Ruta objetivo en Digitables / Scriptorium:** `/digitables/giza-trivia/`

---

## 1. Reglas de Juego y Tabla de Puntajes

| Modo | Nombre Técnico | Mecánica Visual | Puntaje Base (Intento 1) | Puntaje (Intento 2) | Descuento por Pistas |
|---|---|---|---|---|---|
| **Modo 1** | `identify` | Fotografía IMAX 1:1 completa con paneo Ken Burns sutil | **300 PTS** | **150 PTS** | Pista 1: -50 pts · Pista 2: -50 pts |
| **Modo 2** | `reveal_detail` | Recorte de alta tensión (`2.8x` en `focalPoint`) que abre zoom a `1.8x` y `1.25x` con cada pista | **300 PTS** (sin pistas) · **200 PTS** (1 pista) · **100 PTS** (2 pistas) | **50% del escalón activo** (mín. 50 PTS) | Pista 1: baja a 200 pts (`1.8x`) · Pista 2: baja a 100 pts (`1.25x`) |

### Rangos Desbloqueables (sobre 1.800 PTS máximos del mazo de 6 cartas)

- **0 – 699 PTS (< 40%):** *Viajero del Nilo (Observador del Desierto)*
- **700 – 1.299 PTS (40% – 72%):** *Topógrafo de Guiza (Agrimensor Real)*
- **1.300 – 1.800 PTS (> 72%):** *Egiptólogo de Campo (Maestro del Piramidión)*

---

## 2. Registro de Licencias Wikimedia Commons y Rigor Histórico

| # | ID Carta | Modo | Monumento / Detalle | Foco (`x, y`) & Zoom | Crédito & Archivo Wikimedia | Licencia |
|---|---|---|---|---|---|---|
| **01** | `giza-01-khufu` | `identify` | **Horizonte Oriental de la Meseta** | `(50%, 42%)` · `[1x, 1x, 1x]` | Nina · Wikimedia Commons (Kheops-Pyramid.jpg) | `CC BY 2.5` |
| **02** | `giza-02-khafre` | `identify` | **El Guardián del Eje Procesional** | `(52%, 38%)` · `[1x, 1x, 1x]` | Daniel Mayer · Wikimedia Commons (Giza_Plateau_-_Great_Sphinx_with_Pyramid_of_Khafre_in_background.JPG) | `CC BY-SA 4.0` |
| **03** | `giza-03-menkaure` | `identify` | **La Tríada Meridional y las Pirámides de las Reinas** | `(50%, 48%)` · `[1x, 1x, 1x]` | Vyacheslav Argenberg · Wikimedia Commons (Cairo,_Gizeh,_Pyramid_of_Menkaure,_Egypt,_Oct_2005.jpg) | `CC BY-SA 2.5` |
| **04** | `giza-04-khafre-apex` | `reveal_detail` | **Revelación de Cumbre · El Manto de Tura** | `(50%, 26%)` · `[2.8x, 1.8x, 1.25x]` | MusikAnimal · Wikimedia Commons (Pyramid_of_Khafre_Giza_Egypt_in_2015_2.jpg) | `CC BY-SA 3.0` |
| **05** | `giza-05-menkaure-breach` | `reveal_detail` | **Revelación de Aparejo · La Cicatriz del Sultán** | `(49%, 55%)` · `[2.8x, 1.8x, 1.25x]` | kallerna · Wikimedia Commons (Menkaure's pyramid.jpg) | `CC BY-SA 3.0` |
| **06** | `giza-06-osireion-bonus` | `reveal_detail` | **Carta Trampa Megalítica · Arquitrabes Ciclópeos** | `(48%, 46%)` · `[2.8x, 1.8x, 1.25x]` | No machine-readable author provided. RsAzevedo assumed (based on copyright claims). · Wikimedia Commons (Osireion at Abydos.jpg) | `CC BY-SA 3.0` |

---

## 3. Checklist de QA y Pipeline de Datos

- [x] **Separación Datos / UI:** Las cartas viven en `data/trivia/giza-trivia-master.xlsx` (y espejo `.csv`).
- [x] **Compilador Zod:** `node scripts/build-trivia-deck.mjs` valida tipos, URLs, rangos de coordenadas `0..100` y emite `src/data/trivia/giza-deck.json`.
- [x] **Activos Vectoriales Propios:** `public/trivia/svg/giza-silhouette.svg`, `attempt-token.svg`, `rank-badge.svg` y `focal-marker.svg`.
- [x] **Sincronización Cloud Storage:** `scripts/sync-trivia-gcloud.ps1` con verificación de `gcloud auth list` y modo `-DryRun` por defecto.
