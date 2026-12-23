/**
 * src/data/puzzleHubsBackdrops.ts
 * Catálogo de fondos ambientales a color (5 imágenes WebP en Cloudflare R2 por cada Hub Temático).
 * Generado con ficha de uso quirúrgico y licencias verificadas (Wikimedia Commons -> R2 tgp-storage).
 * Manifiesto completo: src/data/fichas-uso-quirurgico-hubs-bg.json
 * Copia en R2: https://storage.thegreatpuzzleproject.com/vault-media/hubs-bg/manifest-uso-quirurgico.json
 */

export interface HubBackdropImage {
  id: string;
  url: string;
  r2_key: string;
  titulo: string;
  autor: string;
  licencia: string;
  source_page_url: string;
}

export interface HubBackdropSet {
  slug: string;
  titulo: string;
  acento: string;
  images: HubBackdropImage[];
}

export const PUZZLE_HUBS_BACKDROPS: Record<string, HubBackdropSet> = {
  "tango": {
    "slug": "tango",
    "titulo": "Tango: Matriz Porteña y Vanguardia",
    "acento": "#d4af37",
    "images": [
      {
        "id": "tango-bg-01",
        "url": "https://storage.thegreatpuzzleproject.com/vault-media/hubs-bg/tango/01-tango-porteno.webp",
        "r2_key": "vault-media/hubs-bg/tango/01-tango-porteno.webp",
        "titulo": "Tango Porteño",
        "autor": "Manticora87",
        "licencia": "CC BY-SA 4.0",
        "source_page_url": "https://commons.wikimedia.org/wiki/File%3ATango_Porte%C3%B1o.jpg"
      },
      {
        "id": "tango-bg-02",
        "url": "https://storage.thegreatpuzzleproject.com/vault-media/hubs-bg/tango/02-bandoneon-curved.webp",
        "r2_key": "vault-media/hubs-bg/tango/02-bandoneon-curved.webp",
        "titulo": "Bandoneon-curved",
        "autor": "Autor no especificado (Wikimedia Commons)",
        "licencia": "CC BY-SA 2.5",
        "source_page_url": "https://commons.wikimedia.org/wiki/File%3ABandoneon-curved.jpg"
      },
      {
        "id": "tango-bg-03",
        "url": "https://storage.thegreatpuzzleproject.com/vault-media/hubs-bg/tango/03-cafe-tortoni-01.webp",
        "r2_key": "vault-media/hubs-bg/tango/03-cafe-tortoni-01.webp",
        "titulo": "Café Tortoni 01",
        "autor": "Bernard Gagnon",
        "licencia": "CC BY-SA 4.0",
        "source_page_url": "https://commons.wikimedia.org/wiki/File%3ACaf%C3%A9_Tortoni_01.jpg"
      },
      {
        "id": "tango-bg-04",
        "url": "https://storage.thegreatpuzzleproject.com/vault-media/hubs-bg/tango/04-couples-dancing-tango-milonga-at-the-confite.webp",
        "r2_key": "vault-media/hubs-bg/tango/04-couples-dancing-tango-milonga-at-the-confite.webp",
        "titulo": "Couples dancing tango - Milonga at the Confiteria Ideal (4728933003)",
        "autor": "Jorge Láscar from Australia",
        "licencia": "CC BY 2.0",
        "source_page_url": "https://commons.wikimedia.org/wiki/File%3ACouples_dancing_tango_-_Milonga_at_the_Confiteria_Ideal_(4728933003).jpg"
      },
      {
        "id": "tango-bg-05",
        "url": "https://storage.thegreatpuzzleproject.com/vault-media/hubs-bg/tango/05-el-caminito2-buenos-aires-argentina.webp",
        "r2_key": "vault-media/hubs-bg/tango/05-el-caminito2-buenos-aires-argentina.webp",
        "titulo": "El caminito2 - Buenos Aires - Argentina",
        "autor": "Diego Delso",
        "licencia": "CC BY-SA 3.0",
        "source_page_url": "https://commons.wikimedia.org/wiki/File%3AEl_caminito2_-_Buenos_Aires_-_Argentina.jpg"
      }
    ]
  },
  "arqueosemiotica-material": {
    "slug": "arqueosemiotica-material",
    "titulo": "Arqueosemiótica Material: Sitios y Artefactos",
    "acento": "#c89b54",
    "images": [
      {
        "id": "arqueosemiotica-material-bg-01",
        "url": "https://storage.thegreatpuzzleproject.com/vault-media/hubs-bg/arqueosemiotica-material/01-gobekli-tepe-urfa.webp",
        "r2_key": "vault-media/hubs-bg/arqueosemiotica-material/01-gobekli-tepe-urfa.webp",
        "titulo": "Göbekli Tepe, Urfa",
        "autor": "Teomancimit",
        "licencia": "CC BY-SA 3.0",
        "source_page_url": "https://commons.wikimedia.org/wiki/File%3AG%C3%B6bekli_Tepe%2C_Urfa.jpg"
      },
      {
        "id": "arqueosemiotica-material-bg-02",
        "url": "https://storage.thegreatpuzzleproject.com/vault-media/hubs-bg/arqueosemiotica-material/02-lebanon-baalbek-temple-of-bacchus-2.webp",
        "r2_key": "vault-media/hubs-bg/arqueosemiotica-material/02-lebanon-baalbek-temple-of-bacchus-2.webp",
        "titulo": "Lebanon, Baalbek, Temple of Bacchus 2",
        "autor": "Vyacheslav Argenberg",
        "licencia": "CC BY 4.0",
        "source_page_url": "https://commons.wikimedia.org/wiki/File%3ALebanon%2C_Baalbek%2C_Temple_of_Bacchus_2.jpg"
      },
      {
        "id": "arqueosemiotica-material-bg-03",
        "url": "https://storage.thegreatpuzzleproject.com/vault-media/hubs-bg/arqueosemiotica-material/03-saqsaywaman-section-of-megalithic-walls.webp",
        "r2_key": "vault-media/hubs-bg/arqueosemiotica-material/03-saqsaywaman-section-of-megalithic-walls.webp",
        "titulo": "Saqsaywaman, Section of Megalithic Walls",
        "autor": "Steve FUNG",
        "licencia": "CC BY-SA 4.0",
        "source_page_url": "https://commons.wikimedia.org/wiki/File%3ASaqsaywaman%2C_Section_of_Megalithic_Walls.jpg"
      },
      {
        "id": "arqueosemiotica-material-bg-04",
        "url": "https://storage.thegreatpuzzleproject.com/vault-media/hubs-bg/arqueosemiotica-material/04-john-constable-stonehenge-at-sunset-google-a.webp",
        "r2_key": "vault-media/hubs-bg/arqueosemiotica-material/04-john-constable-stonehenge-at-sunset-google-a.webp",
        "titulo": "John Constable - Stonehenge at Sunset - Google Art Project",
        "autor": "John Constable",
        "licencia": "Public domain",
        "source_page_url": "https://commons.wikimedia.org/wiki/File%3AJohn_Constable_-_Stonehenge_at_Sunset_-_Google_Art_Project.jpg"
      },
      {
        "id": "arqueosemiotica-material-bg-05",
        "url": "https://storage.thegreatpuzzleproject.com/vault-media/hubs-bg/arqueosemiotica-material/05-machu-picchu-peru-2015-07-30-dd-43.webp",
        "r2_key": "vault-media/hubs-bg/arqueosemiotica-material/05-machu-picchu-peru-2015-07-30-dd-43.webp",
        "titulo": "Machu Picchu, Perú, 2015-07-30, DD 43",
        "autor": "Diego Delso",
        "licencia": "CC BY-SA 4.0",
        "source_page_url": "https://commons.wikimedia.org/wiki/File%3AMachu_Picchu%2C_Per%C3%BA%2C_2015-07-30%2C_DD_43.JPG"
      }
    ]
  },
  "erotica-oriente-occidente": {
    "slug": "erotica-oriente-occidente",
    "titulo": "Erótica: Historia del Erotismo en Oriente y Occidente",
    "acento": "#c97b63",
    "images": [
      {
        "id": "erotica-oriente-occidente-bg-01",
        "url": "https://storage.thegreatpuzzleproject.com/vault-media/hubs-bg/erotica-oriente-occidente/01-kiyonaga-bathhouse-women-2.webp",
        "r2_key": "vault-media/hubs-bg/erotica-oriente-occidente/01-kiyonaga-bathhouse-women-2.webp",
        "titulo": "Kiyonaga bathhouse women-2",
        "autor": "Torii Kiyonaga, 1752–1815 derivative work: Torsodog ( talk )",
        "licencia": "Public domain",
        "source_page_url": "https://commons.wikimedia.org/wiki/File%3AKiyonaga_bathhouse_women-2.jpg"
      },
      {
        "id": "erotica-oriente-occidente-bg-02",
        "url": "https://storage.thegreatpuzzleproject.com/vault-media/hubs-bg/erotica-oriente-occidente/02-khajuraho-india-chitragupta-temple-sculpture.webp",
        "r2_key": "vault-media/hubs-bg/erotica-oriente-occidente/02-khajuraho-india-chitragupta-temple-sculpture.webp",
        "titulo": "Khajuraho India, Chitragupta Temple, Sculpture 01",
        "autor": "Rajenver",
        "licencia": "CC BY-SA 3.0",
        "source_page_url": "https://commons.wikimedia.org/wiki/File%3AKhajuraho_India%2C_Chitragupta_Temple%2C_Sculpture_01.JPG"
      },
      {
        "id": "erotica-oriente-occidente-bg-03",
        "url": "https://storage.thegreatpuzzleproject.com/vault-media/hubs-bg/erotica-oriente-occidente/03-sculptures-in-the-ellora-caves-2.webp",
        "r2_key": "vault-media/hubs-bg/erotica-oriente-occidente/03-sculptures-in-the-ellora-caves-2.webp",
        "titulo": "Sculptures in the Ellora Caves 2",
        "autor": "Dudva",
        "licencia": "CC0",
        "source_page_url": "https://commons.wikimedia.org/wiki/File%3ASculptures_in_the_Ellora_Caves_2.jpg"
      },
      {
        "id": "erotica-oriente-occidente-bg-04",
        "url": "https://storage.thegreatpuzzleproject.com/vault-media/hubs-bg/erotica-oriente-occidente/04-paint-loss-on-a-mural-in-the-ajanta-caves.webp",
        "r2_key": "vault-media/hubs-bg/erotica-oriente-occidente/04-paint-loss-on-a-mural-in-the-ajanta-caves.webp",
        "titulo": "Paint loss on a mural in the Ajanta Caves",
        "autor": "Waterkeeper India",
        "licencia": "CC BY 2.0",
        "source_page_url": "https://commons.wikimedia.org/wiki/File%3APaint_loss_on_a_mural_in_the_Ajanta_Caves.jpg"
      },
      {
        "id": "erotica-oriente-occidente-bg-05",
        "url": "https://storage.thegreatpuzzleproject.com/vault-media/hubs-bg/erotica-oriente-occidente/05-khajuraho-dulhadeo-2010.webp",
        "r2_key": "vault-media/hubs-bg/erotica-oriente-occidente/05-khajuraho-dulhadeo-2010.webp",
        "titulo": "Khajuraho Dulhadeo 2010",
        "autor": "Marcin Białek",
        "licencia": "CC BY-SA 4.0",
        "source_page_url": "https://commons.wikimedia.org/wiki/File%3AKhajuraho_Dulhadeo_2010.jpg"
      }
    ]
  },
  "gnosticismo": {
    "slug": "gnosticismo",
    "titulo": "Gnosticismo y Saberes Ocultos",
    "acento": "#9c7fd1",
    "images": [
      {
        "id": "gnosticismo-bg-01",
        "url": "https://storage.thegreatpuzzleproject.com/vault-media/hubs-bg/gnosticismo/01-manuscrito-copto-ezequiel.webp",
        "r2_key": "vault-media/hubs-bg/gnosticismo/01-manuscrito-copto-ezequiel.webp",
        "titulo": "Manuscrito copto (Ezequiel)",
        "autor": "Unknown author Unknown author",
        "licencia": "Public domain",
        "source_page_url": "https://commons.wikimedia.org/wiki/File%3AManuscrito_copto_(Ezequiel).jpg"
      },
      {
        "id": "gnosticismo-bg-02",
        "url": "https://storage.thegreatpuzzleproject.com/vault-media/hubs-bg/gnosticismo/02-gold-tint-ravenna-basilica-of-sant-apollinar.webp",
        "r2_key": "vault-media/hubs-bg/gnosticismo/02-gold-tint-ravenna-basilica-of-sant-apollinar.webp",
        "titulo": "Gold Tint - Ravenna Basilica of Sant'Apollinare Nuovo mosaic",
        "autor": "Username.Ruge",
        "licencia": "CC BY-SA 4.0",
        "source_page_url": "https://commons.wikimedia.org/wiki/File%3AGold_Tint_-_Ravenna_Basilica_of_Sant'Apollinare_Nuovo_mosaic.png"
      },
      {
        "id": "gnosticismo-bg-03",
        "url": "https://storage.thegreatpuzzleproject.com/vault-media/hubs-bg/gnosticismo/03-medieval-corpus-christi-procession-from-a-ma.webp",
        "r2_key": "vault-media/hubs-bg/gnosticismo/03-medieval-corpus-christi-procession-from-a-ma.webp",
        "titulo": "Medieval Corpus Christi Procession from a manuscript in the Bibliothèque Municipale of Besançon",
        "autor": "Master of the Rouen Echevinage",
        "licencia": "Public domain",
        "source_page_url": "https://commons.wikimedia.org/wiki/File%3AMedieval_Corpus_Christi_Procession_from_a_manuscript_in_the_Biblioth%C3%A8que_Municipale_of_Besan%C3%A7on.jpg"
      },
      {
        "id": "gnosticismo-bg-04",
        "url": "https://storage.thegreatpuzzleproject.com/vault-media/hubs-bg/gnosticismo/04-edwin-smith-papyrus-v2.webp",
        "r2_key": "vault-media/hubs-bg/gnosticismo/04-edwin-smith-papyrus-v2.webp",
        "titulo": "Edwin Smith Papyrus v2",
        "autor": "Jeff Dahl",
        "licencia": "Public domain",
        "source_page_url": "https://commons.wikimedia.org/wiki/File%3AEdwin_Smith_Papyrus_v2.jpg"
      },
      {
        "id": "gnosticismo-bg-05",
        "url": "https://storage.thegreatpuzzleproject.com/vault-media/hubs-bg/gnosticismo/05-medieval-and-early-printed-books-at-kb-2.webp",
        "r2_key": "vault-media/hubs-bg/gnosticismo/05-medieval-and-early-printed-books-at-kb-2.webp",
        "titulo": "Medieval and early printed books at KB 2",
        "autor": "AtrociousWalnut",
        "licencia": "CC BY-SA 4.0",
        "source_page_url": "https://commons.wikimedia.org/wiki/File%3AMedieval_and_early_printed_books_at_KB_2.jpg"
      }
    ]
  },
  "historia-argentina-1880-1910": {
    "slug": "historia-argentina-1880-1910",
    "titulo": "Historia Argentina (1880–1910): Orden, Prensa y Cultura",
    "acento": "#7ca7c7",
    "images": [
      {
        "id": "historia-argentina-1880-1910-bg-01",
        "url": "https://storage.thegreatpuzzleproject.com/vault-media/hubs-bg/historia-argentina-1880-1910/01-teatro-colon-buenos-aires-01.webp",
        "r2_key": "vault-media/hubs-bg/historia-argentina-1880-1910/01-teatro-colon-buenos-aires-01.webp",
        "titulo": "Teatro Colón, Buenos Aires 01",
        "autor": "Bernard Gagnon",
        "licencia": "CC BY-SA 4.0",
        "source_page_url": "https://commons.wikimedia.org/wiki/File%3ATeatro_Col%C3%B3n%2C_Buenos_Aires_01.jpg"
      },
      {
        "id": "historia-argentina-1880-1910-bg-02",
        "url": "https://storage.thegreatpuzzleproject.com/vault-media/hubs-bg/historia-argentina-1880-1910/02-2019-buenos-aires-palacio-del-congreso-de-la.webp",
        "r2_key": "vault-media/hubs-bg/historia-argentina-1880-1910/02-2019-buenos-aires-palacio-del-congreso-de-la.webp",
        "titulo": "2019 Buenos Aires - Palacio del Congreso de la Nación Argentina",
        "autor": "Felipe Restrepo Acosta",
        "licencia": "CC BY-SA 4.0",
        "source_page_url": "https://commons.wikimedia.org/wiki/File%3A2019_Buenos_Aires_-_Palacio_del_Congreso_de_la_Naci%C3%B3n_Argentina.jpg"
      },
      {
        "id": "historia-argentina-1880-1910-bg-03",
        "url": "https://storage.thegreatpuzzleproject.com/vault-media/hubs-bg/historia-argentina-1880-1910/03-buenos-aires-subte-retiro-3.webp",
        "r2_key": "vault-media/hubs-bg/historia-argentina-1880-1910/03-buenos-aires-subte-retiro-3.webp",
        "titulo": "Buenos Aires - Subte - Retiro 3",
        "autor": "Galio 01:58, 4 December 2007 (UTC)",
        "licencia": "CC BY-SA 4.0",
        "source_page_url": "https://commons.wikimedia.org/wiki/File%3ABuenos_Aires_-_Subte_-_Retiro_3.jpg"
      },
      {
        "id": "historia-argentina-1880-1910-bg-04",
        "url": "https://storage.thegreatpuzzleproject.com/vault-media/hubs-bg/historia-argentina-1880-1910/04-plaza-de-mayo-y-avenida-hipolito-yrigoyen.webp",
        "r2_key": "vault-media/hubs-bg/historia-argentina-1880-1910/04-plaza-de-mayo-y-avenida-hipolito-yrigoyen.webp",
        "titulo": "Plaza de Mayo y Avenida Hipólito Yrigoyen",
        "autor": "The Cosmonaut",
        "licencia": "CC BY-SA 2.5 ca",
        "source_page_url": "https://commons.wikimedia.org/wiki/File%3APlaza_de_Mayo_y_Avenida_Hip%C3%B3lito_Yrigoyen.jpg"
      },
      {
        "id": "historia-argentina-1880-1910-bg-05",
        "url": "https://storage.thegreatpuzzleproject.com/vault-media/hubs-bg/historia-argentina-1880-1910/05-cabildo-de-buenos-aires-back1.webp",
        "r2_key": "vault-media/hubs-bg/historia-argentina-1880-1910/05-cabildo-de-buenos-aires-back1.webp",
        "titulo": "Cabildo de Buenos Aires - back1",
        "autor": "The Cosmonaut",
        "licencia": "CC BY-SA 2.5 ca",
        "source_page_url": "https://commons.wikimedia.org/wiki/File%3ACabildo_de_Buenos_Aires_-_back1.jpg"
      }
    ]
  },
  "pie-linguistica-global": {
    "slug": "pie-linguistica-global",
    "titulo": "PIE: Lingüística Global y Lenguas Indoeuropeas",
    "acento": "#6ea898",
    "images": [
      {
        "id": "pie-linguistica-global-bg-01",
        "url": "https://storage.thegreatpuzzleproject.com/vault-media/hubs-bg/pie-linguistica-global/01-pie-linguistica-global-backdrop-01.webp",
        "r2_key": "vault-media/hubs-bg/pie-linguistica-global/01-pie-linguistica-global-backdrop-01.webp",
        "titulo": "کتیبه داریوش ( بیستون(",
        "autor": "Korosh.091",
        "licencia": "CC BY-SA 4.0",
        "source_page_url": "https://commons.wikimedia.org/wiki/File%3A%DA%A9%D8%AA%DB%8C%D8%A8%D9%87_%D8%AF%D8%A7%D8%B1%DB%8C%D9%88%D8%B4_(_%D8%A8%DB%8C%D8%B3%D8%AA%D9%88%D9%86(.jpg"
      },
      {
        "id": "pie-linguistica-global-bg-02",
        "url": "https://storage.thegreatpuzzleproject.com/vault-media/hubs-bg/pie-linguistica-global/02-proto-cuneiform-tablet-oim-a12259.webp",
        "r2_key": "vault-media/hubs-bg/pie-linguistica-global/02-proto-cuneiform-tablet-oim-a12259.webp",
        "titulo": "Proto cuneiform tablet OIM A12259",
        "autor": "Original: Daderot Derivative work : Zunkir",
        "licencia": "CC BY-SA 4.0",
        "source_page_url": "https://commons.wikimedia.org/wiki/File%3AProto_cuneiform_tablet_OIM_A12259.jpg"
      },
      {
        "id": "pie-linguistica-global-bg-03",
        "url": "https://storage.thegreatpuzzleproject.com/vault-media/hubs-bg/pie-linguistica-global/03-astana-steppe-7748.webp",
        "r2_key": "vault-media/hubs-bg/pie-linguistica-global/03-astana-steppe-7748.webp",
        "titulo": "Astana-steppe-7748",
        "autor": "Vmenkov",
        "licencia": "CC BY-SA 3.0",
        "source_page_url": "https://commons.wikimedia.org/wiki/File%3AAstana-steppe-7748.jpg"
      },
      {
        "id": "pie-linguistica-global-bg-04",
        "url": "https://storage.thegreatpuzzleproject.com/vault-media/hubs-bg/pie-linguistica-global/04-a-palm-leaf-sanskrit-manuscript-in-brahmi-sc.webp",
        "r2_key": "vault-media/hubs-bg/pie-linguistica-global/04-a-palm-leaf-sanskrit-manuscript-in-brahmi-sc.webp",
        "titulo": "A palm leaf Sanskrit manuscript in Brahmi script from Miran China",
        "autor": "Unknown",
        "licencia": "Public domain",
        "source_page_url": "https://commons.wikimedia.org/wiki/File%3AA_palm_leaf_Sanskrit_manuscript_in_Brahmi_script_from_Miran_China.jpg"
      },
      {
        "id": "pie-linguistica-global-bg-05",
        "url": "https://storage.thegreatpuzzleproject.com/vault-media/hubs-bg/pie-linguistica-global/05-mongolian-steppes-6228096139.webp",
        "r2_key": "vault-media/hubs-bg/pie-linguistica-global/05-mongolian-steppes-6228096139.webp",
        "titulo": "Mongolian Steppes (6228096139)",
        "autor": "Francisco Anzola",
        "licencia": "CC BY 2.0",
        "source_page_url": "https://commons.wikimedia.org/wiki/File%3AMongolian_Steppes_(6228096139).jpg"
      }
    ]
  }
};

const SALA_OR_HINT_MAP: Array<[RegExp, string]> = [
  [/transmision|hermet|gnost|ocult|barroc|alquim|toledo/, 'gnosticismo'],
  [/civilizac|territor|arqueo|megalit|cantera|gobekli|baalbek|inca|tiwanaku/, 'arqueosemiotica-material'],
  [/genealog|heterodox|pie|ling|indoeurop|atlant|difusion|mito/, 'pie-linguistica-global'],
  [/argentin|1880|1910|generacion|prensa|buenos-aires/, 'historia-argentina-1880-1910'],
  [/erotic|oriente|deseo|tantra/, 'erotica-oriente-occidente'],
  [/tango|piazzolla|gardel|milonga/, 'tango']
];

export function resolveBackdropKey(slugOrHint?: string | null): string {
  const clean = String(slugOrHint || '').trim().toLowerCase();
  if (clean && PUZZLE_HUBS_BACKDROPS[clean]) return clean;
  for (const [re, target] of SALA_OR_HINT_MAP) {
    if (re.test(clean)) return target;
  }
  return 'arqueosemiotica-material';
}

export function getHubBackdropSet(slug: string): HubBackdropSet {
  const key = resolveBackdropKey(slug);
  return PUZZLE_HUBS_BACKDROPS[key] || PUZZLE_HUBS_BACKDROPS.tango;
}
