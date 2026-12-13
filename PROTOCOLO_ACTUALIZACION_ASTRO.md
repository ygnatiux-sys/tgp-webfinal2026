# PROTOCOLO MAESTRO: ACTUALIZACIÓN SEGURA DE ASTRO Y DEPENDENCIAS

> **DIRECTIVA PARA EL AGENTE DE IA (Antigravity / Gemini / Claude):**
> Cada vez que el usuario consulte o solicite actualizar Astro, dependencias o paquetes por terminal:
> 1. Consulta este documento como referencia obligatoria.
> 2. Presenta siempre el procedimiento estructurado en las **4 Etapas Seguras** (nunca ejecutes ni recomiendes actualizar directamente sobre `main`).
> 3. Enfatiza la verificación de compilación (`npm run build`) en la rama de aislamiento antes de cualquier fusión.

---

## 🧭 FILOSOFÍA: TOLERANCIA CERO A REGRESIONES EN PRODUCCIÓN

En un ecosistema con integraciones híbridas (Astro + Cloudflare Pages + Svelte + React + Keystatic + Tailwind), actualizar dependencias a ciegas puede romper los tipos generados o los adaptadores de SSR/Edge.

Por tanto, toda actualización se ejecuta bajo el principio de **Aislamiento en Rama y Validación de Build**.

---

## ⚡ COMANDOS POR ETAPAS (LISTOS PARA TERMINAL POWERSHELL)

### Pre-Chequeo: Verificar qué paquetes tienen actualización
Antes de tocar nada, comprueba qué versiones están disponibles:
```powershell
npm outdated astro @astrojs/cloudflare @astrojs/mdx @astrojs/react @astrojs/svelte @astrojs/check
```

---

### ETAPA 1: Crear y Cambiar a Rama de Aislamiento
Aísla el entorno de trabajo para que tu rama `main` siga 100% protegida y operativa:
```powershell
git checkout -b test/astro-upgrade
```

---

### ETAPA 2: Aplicar la Actualización

#### Opción A (Recomendada: Asistente interactivo oficial):
```powershell
npx @astrojs/upgrade
```

#### Opción B (Manual para paquetes específicos del ecosistema):
```powershell
npm install astro@latest @astrojs/cloudflare@latest @astrojs/mdx@latest @astrojs/react@latest @astrojs/svelte@latest @astrojs/check@latest
```

---

### ETAPA 3: La Prueba de Fuego (Build & Salud)
Verifica que las 86 páginas y todos los endpoints de la web compilen sin un solo error:
```powershell
# 1. Compilación estricta de producción
npm run build

# 2. Diagnóstico de salud y triple blindaje
node scripts/doctor.mjs
```

* **Criterio de Aprobación:**  
  La salida debe finalizar con `[build] Complete!` y código de salida `0`.  
  Si aparece algún error de TypeScript o de SSR, no se avanza a la Etapa 4.

---

### ETAPA 4: Fusión Segura a Main y Despliegue
Si y solo si la Etapa 3 fue exitosa:
```powershell
# 1. Guardar el commit con las versiones en la rama de prueba
git add package.json package-lock.json
git commit -m "chore(deps): upgrade Astro ecosystem"

# 2. Volver a main y fusionar (Fast-forward)
git checkout main
git merge test/astro-upgrade

# 3. Eliminar la rama de prueba ya fusionada
git branch -d test/astro-upgrade

# 4. Sincronizar y desplegar a Cloudflare Pages
npm run sync
```

---

## 🚨 PROTOCOLO DE ABORTO (ROLLBACK INMEDIATO)
Si durante la **Etapa 3** la compilación falla (`npm run build` da error):

1. **Descarta la rama de prueba al instante:**
   ```powershell
   git checkout main
   git branch -D test/astro-upgrade
   ```
2. **Restaura tus paquetes limpios:**
   ```powershell
   npm install
   ```
3. Tu proyecto y tu producción en Cloudflare permanecen **100% intactos y a salvo**.

