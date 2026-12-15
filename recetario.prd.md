# PRD — Family Cookbook Web App (Recetario Web Familiar)

**Versión:** 1.0  
**Fecha:** 2026-12-15  
**Autor:** Jose Antonio Pio Gil (con asistencia de Gemini)  
**Estado:** Borrador listo para revisión  

---

## 1. Resumen Ejecutivo y Objetivo

Construir una aplicación web estática **mobile-first** e instalable (**PWA con soporte offline**) alojada en **GitHub Pages**, diseñada para que la esposa de Jose consulte, planifique compras y cocine las recetas familiares desde el móvil con una estética cálida de **libro de cocina familiar**.

El catálogo inicial proviene de los **229 archivos PDF** almacenados en Google Drive (`Archive/Incoming/Recetas`, incluyendo la subcarpeta `2016/`), que serán auditados, filtrados (excluyendo contenido no culinario), separados cuando un PDF contenga múltiples recetas, traducidos íntegramente al **inglés**, normalizados a **4 raciones**, estructurados en **archivos JSON individuales** con un **`index.json` maestro**, y dotados obligatoriamente de **una fotografía por receta**.

---

## 2. Usuario Objetivo y Casos de Uso

- **Usuaria principal:** Esposa de Jose, consultando principalmente desde el smartphone (en casa, en el supermercado sin cobertura y en la cocina con las manos ocupadas).
- **Administrador de contenido:** Jose, manteniendo el repositorio local en GitHub y publicando nuevas recetas vía `git push`.

### Casos de uso clave
1. **Decidir qué cocinar (Search Mode):** Buscar rápidamente por nombre de plato o por ingredientes disponibles en la nevera, filtrando por tiempo, dieta o favoritos.
2. **Comprar ingredientes (Supermarket Mode):** Ver solo los ingredientes necesarios (de una o varias recetas seleccionadas), escalados al número de comensales, con casillas de verificación que funcionen offline en el supermercado.
3. **Cocinar paso a paso (Cooking Mode):** Seguir los pasos con tipografía grande, pantalla siempre encendida (Wake Lock) y control de progreso sin tener que desbloquear el móvil continuamente.

---

## 3. Alcance del Producto

### Incluido en MVP (v1.0)
- **Web estática en GitHub Pages** (HTML/CSS/JS moderno, sin backend ni base de datos externa).
- **Interfaz y contenido 100% en inglés** (recetas traducidas desde alemán, español, danés e inglés; metadatos conservan título e idioma originales).
- **Estética "Family Cookbook":** Diseño cálido y editorial (paleta papel/crema, tipografía serif para títulos y sans-serif legible para ingredientes/pasos, fotos protagonistas, botones táctiles amplios, modo oscuro opcional).
- **3 Modos Principales de Navegación:**
  1. **Search Mode** (Búsqueda por nombre o ingredientes + filtros).
  2. **Supermarket Mode** (Lista de ingredientes / compra interactiva).
  3. **Cooking Mode** (Pasos de preparación optimizados para cocinar).
- **Escalador dinámico de raciones:** Base fija en `4` personas, escalable en vivo (1 a 12 personas) recalculando cantidades automáticamente.
- **Interactividad 100% en navegador (`localStorage` / `IndexedDB`):**
  - Favoritos.
  - Notas personales por receta (ej. *"less salt"*, *"kids loved it"*).
  - Lista de la compra persistente (agregando 1 o varias recetas).
  - Exportar / importar respaldo de datos personales en JSON (para no perder notas/favoritos al cambiar de móvil).
- **PWA instalable + Offline completo:** `manifest.json` + Service Worker con caché de la app, `index.json`, recetas JSON e imágenes optimizadas.
- **Privacidad ligera (GitHub Pages público):**
  - `robots.txt` (`Disallow: /`) y `<meta name="robots" content="noindex, nofollow">`.
  - Pantalla de **PIN simple en cliente** (PIN configurable en el repo; una vez introducido, se recuerda en `localStorage` del dispositivo).
- **Pipeline de datos inicial (229 PDFs):**
  - Conversión a JSON en inglés, normalizados a 4 raciones.
  - Generación de `index.json` ligero para búsqueda instantánea.
  - Extracción/recorte de fotos de tarjetas Marley Spoon; búsqueda web o generación IA (Gemini) para recetas sin foto.
  - Reporte de exclusiones (`excluded_files.json`) y reporte de revisión manual (`needs_review`).
- **Flujo local de mantenimiento:** Script local para añadir nuevas recetas (JSON + foto) y regenerar `index.json` antes de publicar en GitHub Pages.

### Fuera de alcance (v1.0)
- Backend, base de datos en la nube o sincronización multi-dispositivo automática de favoritos/notas.
- Autenticación real con Google / OAuth (se opta por PIN en cliente + `noindex`).
- Editor de recetas integrado en la web móvil (las nuevas recetas se añaden en el proyecto local).
- Contenido no culinario (ej. recetas de perfumes o manuales generales).

---

## 4. Auditoría de Datos de Entrada (`Archive/Incoming/Recetas`)

**Volumen detectado:** 229 archivos PDF (220 en raíz + 9 en `2016/`).

| Categoría detectada | Ejemplos | Regla de procesamiento |
| :--- | :--- | :--- |
| **Tarjetas Marley Spoon (DE)** | `DE_OCR_*`, `MarleySpon_Recipe_*`, `Kartoffel-Brokkoli-Gemüse.pdf` | Traducir al inglés, normalizar a 4 personas (si el PDF trae pág. 4p y pág. 2p, usar la de 4p), extraer/recortar foto del plato, conservar nutrición y alérgenos. |
| **Cuadernillos multirreceta (EN)** | `EN_OCR_1_N2023-02-27_231839.pdf` (La Villa Mysore), `ShambhaviMahamudraProgramme-Allrecipes.pdf` | Separar cada receta en un archivo JSON independiente (`slug.json`), normalizar a 4 raciones, obtener/generar foto para cada plato. |
| **Recetas sueltas (EN/DE/DA)** | `Recipe_Cheese_cake.pdf`, `Kombucha_recipe.pdf`, `MarleySpoon_Frugtig_karrykylling.pdf` | Traducir al inglés, normalizar a 4 raciones, extraer o conseguir/generar foto. |
| **Escaneos cruzados / incompletos** | `Koreanisches Bibimbap mit Rinderhack und Spinat.pdf` (pág. 1 Bibimbap, pág. 2 receta de calabaza/remolacha) | Extraer lo recuperable, marcar `needs_review: true` y detallar el problema en `review_notes` para corrección manual. |
| **No-comida / manuales** | `20220825_Perfume Recipe Clean01 JP.pdf`, `GreeSeeds_Manual_de_germinados.pdf` | **Excluir** del recetario y registrar en `excluded_files.json` con motivo. |

---

## 5. Arquitectura de Datos y Esquemas JSON

### 5.1 Estructura propuesta del repositorio GitHub

```text
family-cookbook/
├── index.html                  # App shell (PWA)
├── manifest.json               # PWA manifest (nombre, iconos, theme_color)
├── sw.js                       # Service Worker (offline cache)
├── robots.txt                  # Disallow: /
├── config.json                 # Título del recetario, PIN, ajustes UI
├── assets/
│   ├── css/                    # Estilos Family Cookbook (light/dark)
│   ├── js/                     # Lógica modular (search, supermarket, cook, storage, pin)
│   └── icons/                  # Iconos PWA (192x192, 512x512, apple-touch-icon)
├── data/
│   ├── index.json              # Índice maestro ligero para búsqueda y filtros
│   ├── excluded_files.json     # Log de PDFs excluidos (no-comida)
│   └── recipes/
│       ├── <slug>.json         # 1 archivo JSON por receta
│       └── ...
├── images/
│   └── recipes/
│       ├── <slug>.webp         # Foto principal optimizada (ej. 1200px ancho, <150 KB)
│       └── thumbs/
│           └── <slug>.webp     # Miniatura para tarjetas/búsqueda (ej. 400px, <35 KB)
└── scripts/
    └── build_index.py          # Script local para validar JSONs y regenerar data/index.json
```

### 5.2 Esquema de receta individual (`data/recipes/<slug>.json`)

```json
{
  "id": "korean-style-vegan-bulgogi-with-sushi-rice",
  "slug": "korean-style-vegan-bulgogi-with-sushi-rice",
  "title": "Korean-Style Vegan Bulgogi with Sushi Rice & Carrot-Pear Salad",
  "original_title": "Veganes Feuerfleisch koreanische Art mit Sushireis und Karotten-Birnen-Salat",
  "source_language": "de",
  "source_file": "DE_OCR_1_12024-05-10_095028.pdf",
  "source_type": "marley_spoon",
  "description": "Sweet and spicy plant-based strips served over fluffy sushi rice with a crisp carrot-pear slaw.",
  "servings": 4,
  "prep_time_min": 15,
  "cook_time_min": 15,
  "total_time_min": 30,
  "difficulty": "easy",
  "category": "main",
  "cuisine": "Korean",
  "tags": ["vegan", "quick", "rice", "asian"],
  "allergens": ["gluten", "soy", "sesame", "sulfites"],
  "image": {
    "url": "images/recipes/korean-style-vegan-bulgogi-with-sushi-rice.webp",
    "thumb_url": "images/recipes/thumbs/korean-style-vegan-bulgogi-with-sushi-rice.webp",
    "source": "extracted_from_pdf"
  },
  "equipment": [
    "Medium pot with lid",
    "Large frying pan",
    "Grater",
    "Strainer"
  ],
  "ingredients": [
    {
      "name": "sushi rice",
      "quantity": 400,
      "unit": "g",
      "preparation": "rinsed",
      "aisle": "pantry",
      "optional": false,
      "pantry_staple": false
    },
    {
      "name": "carrots",
      "quantity": 2,
      "unit": "pcs",
      "preparation": "finely grated",
      "aisle": "produce",
      "optional": false,
      "pantry_staple": false
    }
  ],
  "steps": [
    {
      "step_number": 1,
      "title": "Make the salad",
      "instruction": "Bring 800 ml of lightly salted water to a boil in a medium pot. Dissolve a generous pinch of sugar and salt in 2 tbsp light vinegar. Grate the carrots and pears, toss with the vinegar, and let sit.",
      "timer_min": null
    }
  ],
  "nutrition_per_serving": {
    "kcal": 860,
    "protein_g": 32.2,
    "carbs_g": 121.4,
    "fat_g": 25.6,
    "fiber_g": 8.4,
    "salt_g": 5.8
  },
  "tips": [],
  "needs_review": false,
  "review_notes": ""
}
```

> **Valores permitidos en `image.source`:** `"extracted_from_pdf"` | `"web_search"` | `"ai_generated"` | `"user_photo"`.  
> **Valores normalizados en `aisle` (para Modo Supermercado):** `"produce"`, `"protein"`, `"dairy"`, `"bakery"`, `"pantry"`, `"spices"`, `"frozen"`, `"other"`.

### 5.3 Esquema del índice maestro (`data/index.json`)

Archivo ligero (<150 KB para ~230+ recetas) cargado al abrir la app para habilitar búsqueda instantánea offline sin descargar todos los JSON individuales:

```json
{
  "generated_at": "2026-12-15T12:00:00Z",
  "recipe_count": 230,
  "recipes": [
    {
      "id": "korean-style-vegan-bulgogi-with-sushi-rice",
      "slug": "korean-style-vegan-bulgogi-with-sushi-rice",
      "title": "Korean-Style Vegan Bulgogi with Sushi Rice & Carrot-Pear Salad",
      "original_title": "Veganes Feuerfleisch koreanische Art...",
      "thumb_url": "images/recipes/thumbs/korean-style-vegan-bulgogi-with-sushi-rice.webp",
      "category": "main",
      "cuisine": "Korean",
      "total_time_min": 30,
      "servings": 4,
      "tags": ["vegan", "quick", "rice", "asian"],
      "allergens": ["gluten", "soy", "sesame", "sulfites"],
      "ingredient_names": ["sushi rice", "carrots", "pears", "bell pepper", "vegan beef strips", "spring onions", "soy sauce"],
      "needs_review": false
    }
  ]
}
```

---

## 6. Especificación Funcional — Experiencia Móvil (UX)

### 6.1 Navegación Principal (Bottom Tab Bar en móvil)
Barra fija inferior con 3 pestañas principales + acceso rápido a Favoritos:
1. **Search** (*Modo Búsqueda*)
2. **Supermarket** (*Modo Supermercado*, con badge del número de ítems pendientes)
3. **Cook** (*Modo Cocina*, abre la receta activa o la última cocinada)

### 6.2 Modo Búsqueda (`Search Mode`)
- **Barra de búsqueda instantánea** que busca simultáneamente por **nombre de receta** (título en inglés y título original) y por **ingredientes** (ej. escribir `salmon, spinach` filtra recetas que contengan ambos).
- **Chips de filtro combinables:**
  - Categoría (`Main`, `Soup`, `Salad`, `Dessert`, `Bread & Baking`, `Ferments & Drinks`, `Side`).
  - Tiempo (`≤ 20 min`, `≤ 30 min`, `≤ 45 min`).
  - Dieta (`Vegetarian`, `Vegan`, `Gluten-Free`, etc.).
  - Alérgenos (excluir alérgenos seleccionados).
  - Solo Favoritos (`♥`).
- **Tarjetas visuales:** Foto protagonista, título, tiempo total, etiquetas clave e icono de favorito.

### 6.3 Vista de Receta (Hub)
Al tocar una receta desde Search:
- Foto hero, título, descripción, tiempo, raciones (selector `− 4 +`), etiquetas, alérgenos y nutrición colapsable.
- **2 CTAs prominentes:**
  - `Add to Supermarket List` (o `Open Supermarket Mode`).
  - `Start Cooking Mode`.
- Sección de **Personal Notes** (caja editable guardada automáticamente en `localStorage`).

### 6.4 Modo Supermercado (`Supermarket Mode`)
- Vista optimizada para usar **con una sola mano caminando por el supermercado** (incluso sin internet).
- Permite:
  - Ver los ingredientes de la receta actual **o** una **lista agregada de varias recetas** elegidas para la semana.
  - **Escalado de raciones** por receta (recalculando cantidades al instante).
  - **Agrupación por pasillo (`aisle`)** (`Produce`, `Protein`, `Dairy`, `Pantry`, `Spices`, etc.).
  - Separación visual de básicos de despensa (`pantry_staple`: sal, pimienta, aceite de oliva) con toggle *"Hide pantry staples"*.
  - Casillas grandes para tachar lo ya metido en el carrito + botón `Clear checked` / `Clear list`.

### 6.5 Modo Cocina (`Cooking Mode`)
- Interfaz libre de distracciones diseñada para leer a distancia de brazo en la encimera:
  - **Screen Wake Lock API** activado automáticamente (`navigator.wakeLock.request('screen')`) con indicador visual para evitar que el móvil se apague.
  - **Tipografía grande** (ajustable `A− / A+`) y alto contraste.
  - **Pasos numerados interactivos:** tocar un paso lo marca como completado y resalta el siguiente; opción de vista "todos los pasos" o "paso a paso" (swipe/botones Anterior-Siguiente).
  - **Drawer deslizable de Ingredientes** accesible en 1 toque sin perder el paso actual (ya escalados a las raciones elegidas).
  - **Temporizador integrado** en pasos que indiquen `timer_min` (ej. *"Bake 12 min"* → botón `Start 12:00 timer` con aviso sonoro/vibración).

---

## 7. Requisitos No Funcionales

| Área | Requisito |
| :--- | :--- |
| **Rendimiento** | Carga inicial < 1.5s en 4G; `index.json` < 200 KB; fotos en WebP con `loading="lazy"`. |
| **PWA y Offline** | Instalable en iOS (Safari *Add to Home Screen*) y Android (Chrome). Service Worker con estrategia *Cache First* para assets/imágenes y *Stale-While-Revalidate* para `index.json` y recetas. |
| **Privacidad** | `robots.txt` (`Disallow: /`), `<meta name="robots" content="noindex, nofollow">`, y pantalla de PIN numérico simple (4–6 dígitos) definido en `config.json` y recordado en `localStorage`. |
| **Compatibilidad** | Mobile-first (iOS Safari 16+, Chrome Android moderno) y responsive en tablet/desktop. |
| **Mantenibilidad** | Zero-build o build mínimo estático; añadir una receta local solo requiere crear `data/recipes/<slug>.json`, colocar su imagen en `images/recipes/`, ejecutar `python3 scripts/build_index.py` y hacer `git push`. |

---

## 8. Estrategia de Fotos ("Cada receta con foto")

1. **Prioridad 1 — Extracción desde PDF:** En todas las tarjetas Marley Spoon y PDFs ilustrados, extraer la imagen principal del plato (página 1), recortar márgenes/texto si aplica y convertir a WebP (`1200px` + miniatura `400px`).
2. **Prioridad 2 — Búsqueda web:** Para recetas sin foto embebida, localizar una fotografía libre de uso/representativa del plato y descargarla localmente al repositorio (sin hotlinks externos que rompan el modo offline).
3. **Prioridad 3 — Generación IA (Gemini):** Si no se encuentra foto adecuada, generar una fotografía gastronómica natural y coherente con la estética del libro de cocina familiar (`image.source: "ai_generated"`).

---

## 9. Fases de Ejecución y Criterios de Aceptación

### Fase 1 — Ingesta, Conversión a JSON e Índice (Siguiente paso)
- Auditar y clasificar los 229 PDFs de `Archive/Incoming/Recetas`.
- Excluir no-comida (`excluded_files.json`).
- Separar cuadernillos multirreceta, traducir todo al inglés y normalizar a 4 raciones.
- Marcar escaneos cruzados/incompletos con `needs_review: true`.
- Extraer/conseguir/generar foto para cada receta.
- Generar `data/recipes/*.json` + `data/index.json`.

### Fase 2 — Desarrollo de la Web Estática (PWA)
- Implementar app shell, PIN gate, `robots.txt`/`noindex`, estética Family Cookbook.
- Implementar los 3 modos (**Search**, **Supermarket**, **Cook**), escalador de raciones, favoritos, notas y exportación/importación de `localStorage`.
- Configurar PWA (`manifest.json` + Service Worker offline).

### Fase 3 — Despliegue y Validación en Móvil
- Subir a repositorio GitHub y activar GitHub Pages.
- Verificar instalación en móvil (iOS/Android), funcionamiento offline en modo avión, Wake Lock en Cocina y revisión de recetas marcadas con `needs_review: true`.

### Criterios de aceptación (DoD)
- [ ] 100% de los 229 PDFs contabilizados (convertidos en `data/recipes/` o listados en `excluded_files.json`).
- [ ] 100% de las recetas en inglés, normalizadas a `servings: 4` y con foto local válida (0 imágenes rotas).
- [ ] `data/index.json` generado y validado contra esquema.
- [ ] Los 3 modos (Search, Supermarket, Cook) funcionan offline en móvil tras instalar la PWA.
- [ ] PIN gate activo y `robots.txt` / `noindex` presentes.
