# Bloques de Enlace Reutilizables — Ecosistema TGP → Grafo

Pegá cualquiera de estos bloques al pie de un ensayo en `thegreatpuzzleproject.com`, `alternative.thegreatpuzzleproject.com`, `ediciones.` o `hemeroteca` para derivar lectores directamente hacia su **Sala** correspondiente en `grafo.thegreatpuzzleproject.com` (sin redirecciones 301/302; enlace editorial normal).

---

## 1. Versión Markdown (para archivos `.md` en Astro)

### Sala 1 · Transmisión del Saber y Hermetismo
```markdown
> **Explorar esta genealogía en TGP Grafo**  
> Recorré la constelación completa de traductores, obras y puentes documentados entre Toledo, Palermo y el Hermetismo Barroco.  
> [Abrir Sala: Transmisión del Saber y Hermetismo →](https://grafo.thegreatpuzzleproject.com/sala/transmision-y-hermetismo)
```

### Sala 2 · Civilizaciones y Territorios Antiguos
```markdown
> **Explorar esta genealogía en TGP Grafo**  
> Consultá el mapa relacional de centros ceremoniales, ligas políticas y rutas territoriales antiguas.  
> [Abrir Sala: Civilizaciones y Territorios Antiguos →](https://grafo.thegreatpuzzleproject.com/sala/civilizaciones-y-territorios)
```

### Sala 3 · Genealogías Alternativas e Historia del Mito (ideal para `alternative.`)
```markdown
> **Explorar esta genealogía en TGP Grafo**  
> Seguí la red de autores, fuentes y debates desde Babel y la Atlántida (1462–1882) hasta el catastrofismo del siglo XX.  
> [Abrir Sala: Genealogías Alternativas e Historia del Mito →](https://grafo.thegreatpuzzleproject.com/sala/genealogias-heterodoxas)
```

---

## 2. Versión HTML sobria (paleta Warm Obsidian / Dark Academia, 0 JS)

Reemplazá únicamente el `href`, el título de la Sala y el subtítulo:

```html
<aside style="margin:2rem 0;padding:1.25rem 1.5rem;border-radius:14px;background:#1B1C20;border:1px solid rgba(223,190,130,0.28);color:#E6E1D6;font-family:system-ui,sans-serif;">
  <div style="font-size:11px;letter-spacing:0.16em;text-transform:uppercase;color:#DFBE82;margin-bottom:6px;font-family:monospace;">
    TGP Grafo · Genealogía Interactiva
  </div>
  <div style="font-size:1.1rem;font-weight:600;color:#F2EDE4;margin-bottom:6px;">
    Explorar esta genealogía en el Grafo
  </div>
  <p style="font-size:0.9rem;color:#ABA69B;margin:0 0 12px;line-height:1.5;">
    Consultá los autores, fuentes primarias y puentes históricos de esta constelación en su Sala dedicada.
  </p>
  <a href="https://grafo.thegreatpuzzleproject.com/sala/genealogias-heterodoxas"
     style="display:inline-block;padding:8px 16px;border-radius:999px;background:#DFBE82;color:#141518;font-size:0.85rem;font-weight:600;text-decoration:none;">
    Abrir Sala en TGP Grafo →
  </a>
</aside>
```
