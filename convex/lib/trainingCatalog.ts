import type { MuscleId } from "./muscles";

export type CatalogTrainingItem = {
  name: string;
  muscle: MuscleId;
  reps: string;
  note?: string;
  catalogKey?: string;
};

export type CatalogTrainingBlock = {
  title: string;
  sets: string;
  format?: string;
  workSec?: number;
  restSec?: number;
  prepareSec?: number;
  items: CatalogTrainingItem[];
};

export type CatalogTraining = {
  catalogKey: string;
  title: string;
  note: string;
  blocks: CatalogTrainingBlock[];
};

function item(name: string, muscle: MuscleId, reps: string, catalogKey?: string, note = ""): CatalogTrainingItem {
  return { name, muscle, reps, note, ...(catalogKey ? { catalogKey } : {}) };
}

export const starterTrainings: CatalogTraining[] = [
  {
    catalogKey: "front-lever",
    title: "Front lever",
    note: "Aktywacja, progresje i wsparcie do front levera.",
    blocks: [
      {
        title: "Aktywacja i wzmocnienie core",
        sets: "3",
        items: [
          item("Hollow body", "brzuch", "30-40 sek.", "hollow"),
          item("Dragon flag", "brzuch", "5-10", "dragon-flag"),
          item("Tuck front lever", "plecy", "15-20 sek.", "tuck-fl"),
          item("Unoszenie do front levera", "plecy", "6-8", "fl-raises"),
        ],
      },
      {
        title: "Progresje front lever",
        sets: "3",
        items: [
          item("Przyciąganie w tuck front lever", "plecy", "5-8", "tuck-fl-pulls"),
          item("Advanced tuck front lever", "plecy", "10-15 sek.", "advanced-tuck-fl"),
          item("Front lever na jednej nodze", "plecy", "8-12 sek. na stronę", "one-leg-fl"),
          item("Straddle front lever", "plecy", "5-10 sek.", "straddle-fl"),
          item("Negatywy front levera", "plecy", "4-6", "fl-negatyw"),
        ],
      },
      {
        title: "Wzmocnienie pleców i ramion",
        sets: "",
        items: [
          item("Podciąganie szerokim nachwytem", "plecy", "4×8-12", "podciaganie-szerokie"),
          item("Australijskie podciąganie", "plecy", "3×12-15", "australijskie"),
          item("Przyciąganie do twarzy gumą", "plecy", "3×15-20", "face-pulls"),
          item("Przyciąganie kolan w zwisie", "brzuch", "3×12", "kolana-zwis"),
        ],
      },
      {
        title: "AMRAP",
        sets: "12",
        format: "AMRAP",
        items: [
          item("Unoszenie do front levera", "plecy", "5", "fl-raises"),
          item("Przyciąganie w tuck front lever", "plecy", "10", "tuck-fl-pulls"),
          item("Hollow body rocks", "brzuch", "15", "hollow-rocks"),
        ],
      },
    ],
  },
  {
    catalogKey: "muscle-up",
    title: "Muscle-up",
    note: "Siła podciągania, przejście nad drążkiem i false grip.",
    blocks: [
      {
        title: "Siła podciągania",
        sets: "4",
        items: [
          item("Podciąganie nachwytem", "plecy", "8-12", "podciaganie-nachwyt"),
          item("Podciąganie eksplozywne", "plecy", "5-8", "podciaganie-eksplozywne"),
          item("Podciąganie z obciążeniem", "plecy", "4-6", "podciaganie-obciazenie"),
          item("Australijskie podciąganie", "plecy", "3×12-15", "australijskie"),
        ],
      },
      {
        title: "Eksplozywność i przejście",
        sets: "",
        items: [
          item("Podciąganie eksplozywne", "plecy", "4×5-8", "podciaganie-eksplozywne"),
          item("Wymyk", "caleCialo", "3×5-8", "wymyk"),
          item("Dipy eksplozywne", "triceps", "4×10-15", "dipy-eksplozywne"),
          item("Dipy na drążku", "triceps", "3×8-12", "dipy-drazek"),
        ],
      },
      {
        title: "False grip i przejście",
        sets: "3",
        items: [
          item("False grip", "przedramiona", "20-30 sek.", "false-grip"),
          item("Przyciąganie kolan do drążka", "brzuch", "8-12", "kolana-drazek"),
          item("Podciągnięcie z wolnym opuszczaniem", "plecy", "6-8", "podciaganie-zatrzymanie"),
        ],
      },
      {
        title: "AMRAP",
        sets: "12",
        format: "AMRAP",
        items: [
          item("Podciąganie eksplozywne", "plecy", "5", "podciaganie-eksplozywne"),
          item("Dipy na drążku", "triceps", "10", "dipy-drazek"),
          item("Unoszenie nóg w zwisie", "brzuch", "15", "unoszenie-nog"),
        ],
      },
    ],
  },
  {
    catalogKey: "flaga",
    title: "Flaga",
    note: "Barki, chwyt, core i progresje do human flag.",
    blocks: [
      {
        title: "Siła barków i uchwytu",
        sets: "",
        items: [
          item("Pike push-up", "barki", "4×10-15", "pike-pushup"),
          item("Wzruszenia barków w staniu na rękach", "barki", "3×12", "shrugs-hs"),
          item("Podciąganie szerokim nachwytem", "plecy", "4×8-12", "podciaganie-szerokie"),
          item("Zwis na jednej ręce", "przedramiona", "3×20 sek. na rękę", "zwis-jedna"),
          item("Podciąganie na boki", "plecy", "3×6 na stronę", "pullup-boki"),
        ],
      },
      {
        title: "Siła core i stabilizacja",
        sets: "3",
        items: [
          item("Wycieraczki w zwisie", "brzuch", "10-15 na stronę", "windshield"),
          item("Dragon flag", "brzuch", "5-8", "dragon-flag"),
          item("Deska bokiem", "brzuch", "30 sek. na stronę", "deska-bokiem"),
          item("Hollow body", "brzuch", "30-45 sek.", "hollow"),
          item("Obroty bioder w zwisie", "brzuch", "10-12", "obroty-bioder"),
        ],
      },
      {
        title: "Progresje do flagi",
        sets: "3",
        items: [
          item("Deska bokiem w skosie", "brzuch", "20-30 sek.", "flaga-skos"),
          item("Negatyw flagi", "brzuch", "5 sek.", "flaga-negatyw"),
          item("Tuck flaga", "brzuch", "10 sek.", "flaga-tuck"),
          item("Wejścia do flagi", "caleCialo", "4×5 prób", "flaga-wejscie"),
        ],
      },
    ],
  },
  {
    catalogKey: "handstand",
    title: "Stanie na rękach",
    note: "Barki, nadgarstki, balans i core pod handstand.",
    blocks: [
      {
        title: "Wzmocnienie barków i nadgarstków",
        sets: "",
        items: [
          item("Pike push-up", "barki", "4×10-15", "pike-pushup"),
          item("Stanie na rękach przy ścianie", "barki", "3×30-45 sek.", "hs-sciana"),
          item("Pompki pike na podwyższeniu", "barki", "3×8-12", "pike-podwyzszenie"),
          item("Dotykanie barków w hollow", "barki", "3×12-15 na stronę", "taps-hollow"),
          item("Przygotowanie nadgarstków", "przedramiona", "3×15", "nadgarstki"),
        ],
      },
      {
        title: "Kontrola i balans",
        sets: "",
        items: [
          item("Wspinaczka po ścianie", "barki", "4×5-6", "wspinaczka-sciana"),
          item("Wejścia do stania na rękach", "barki", "3×5-10 prób", "hs-wejscie"),
          item("Wzruszenia barków w staniu na rękach", "barki", "3×12-15", "shrugs-hs"),
          item("Negatywy stania na rękach", "barki", "3×6-8", "hs-negatyw"),
        ],
      },
      {
        title: "Core i stabilizacja",
        sets: "3",
        items: [
          item("Hollow body", "brzuch", "30 sek.", "hollow"),
          item("Deska", "brzuch", "45 sek.", "deska"),
          item("V-sit", "brzuch", "20-30 sek.", "v-sit"),
          item("L-sit", "brzuch", "15 sek.", "l-sit"),
        ],
      },
      {
        title: "AMRAP",
        sets: "12",
        format: "AMRAP",
        items: [
          item("Wspinaczka po ścianie", "barki", "5", "wspinaczka-sciana"),
          item("Pike push-up", "barki", "10", "pike-pushup"),
          item("Dotykanie barków w hollow", "barki", "15", "taps-hollow"),
        ],
      },
    ],
  },
  {
    catalogKey: "brzuch",
    title: "Brzuch",
    note: "Siła, stabilizacja i dynamika core.",
    blocks: [
      {
        title: "Siła i kontrola",
        sets: "3",
        items: [
          item("Dragon flag", "brzuch", "5-10", "dragon-flag"),
          item("L-sit", "brzuch", "15-30 sek.", "l-sit"),
          item("Nogi do drążka", "brzuch", "8-12", "toes-to-bar"),
          item("Hollow body", "brzuch", "30-45 sek.", "hollow"),
          item("Wycieraczki w zwisie", "brzuch", "10-15 na stronę", "windshield"),
        ],
      },
      {
        title: "Stabilizacja i wytrzymałość",
        sets: "3",
        items: [
          item("Deska", "brzuch", "45-60 sek.", "deska"),
          item("Deska bokiem", "brzuch", "30 sek. na stronę", "deska-bokiem"),
          item("Rollout na kółku", "brzuch", "8-12", "ab-wheel"),
          item("Unoszenie nóg w zwisie", "brzuch", "12-15", "unoszenie-nog"),
          item("Superman", "brzuch", "30-45 sek.", "superman"),
        ],
      },
      {
        title: "Eksplozywność i dynamika",
        sets: "3",
        items: [
          item("Przyciąganie kolan w zwisie", "brzuch", "12-15", "kolana-zwis"),
          item("V-ups", "brzuch", "12-15", "v-ups"),
          item("Wspinaczka górska", "caleCialo", "30 sek.", "wspinaczka-gorska"),
          item("Spięcia rowerowe", "brzuch", "20 na stronę", "spiecia-rower"),
          item("Hollow body rocks", "brzuch", "15-20", "hollow-rocks"),
        ],
      },
      {
        title: "AMRAP",
        sets: "12",
        format: "AMRAP",
        items: [
          item("Dragon flag", "brzuch", "5", "dragon-flag"),
          item("Nogi do drążka", "brzuch", "10", "toes-to-bar"),
          item("Hollow body rocks", "brzuch", "15", "hollow-rocks"),
        ],
      },
    ],
  },
  {
    catalogKey: "planche-mup",
    title: "Muscle-up + planche",
    note: "Połączenie przejścia muscle-up z wychyleniem i pseudo planche.",
    blocks: [
      {
        title: "Muscle-up",
        sets: "",
        items: [
          item("Muscle-up", "caleCialo", "4×3-5", "muscle-up"),
          item("Podciąganie eksplozywne", "plecy", "3×5", "podciaganie-eksplozywne"),
          item("Wymyk", "caleCialo", "3×5", "wymyk"),
          item("Dipy na poręczach", "triceps", "3×8-12", "dipy"),
        ],
      },
      {
        title: "Planche",
        sets: "3",
        items: [
          item("Wychylenie w planche", "barki", "8-12 sek.", "planche-wychylenie"),
          item("Pseudo planche", "klatka", "5-8", "pseudo-planche"),
          item("Tuck planche", "barki", "8-12 sek.", "planche-tuck"),
          item("Chodzenie w planche", "barki", "4-6 kroków", "planche-chodzenie"),
        ],
      },
      {
        title: "Wsparcie",
        sets: "3",
        items: [
          item("Dragon flag", "brzuch", "5-8", "dragon-flag"),
          item("Hollow body rocks", "brzuch", "15", "hollow-rocks"),
          item("False grip", "przedramiona", "20 sek.", "false-grip"),
        ],
      },
    ],
  },
  {
    catalogKey: "kalistenika-gora",
    title: "Kalistenika – siła górnej partii",
    note: "Dzień 1 z planu kalisteniki.",
    blocks: [
      {
        title: "Góra",
        sets: "",
        items: [
          item("Pompka w staniu na rękach", "barki", "4×6", "pompka-handstand"),
          item("Podciąganie nachwytem", "plecy", "4×10", "podciaganie-nachwyt"),
          item("Dipy na poręczach", "triceps", "4×12", "dipy"),
          item("Pompki łucznicze", "klatka", "3×10", "pompki-lucznicze"),
          item("Australijskie podciąganie", "plecy", "3×12", "australijskie"),
          item("Deska", "brzuch", "3×30 sek.", "deska"),
        ],
      },
    ],
  },
  {
    catalogKey: "kalistenika-dol",
    title: "Kalistenika – siła dolnej partii",
    note: "Dzień 2 z planu kalisteniki.",
    blocks: [
      {
        title: "Dół",
        sets: "",
        items: [
          item("Pistol squat", "czworoglowe", "4×8 na nogę", "pistol"),
          item("Przysiad bułgarski", "czworoglowe", "3×12", "przysiad-bulgarski"),
          item("Skoki na podwyższenie", "czworoglowe", "4×10"),
          item("Nordic curl", "dwuglowe", "3×6", "nordic"),
          item("Wspięcia na jednej nodze", "lydki", "4×15", "wspiecia-jednonoz"),
          item("L-sit", "brzuch", "3×20 sek.", "l-sit"),
        ],
      },
    ],
  },
  {
    catalogKey: "kalistenika-mobilnosc",
    title: "Kalistenika – mobilność i wydolność",
    note: "Dzień 3 z planu kalisteniki.",
    blocks: [
      {
        title: "Mobilność",
        sets: "",
        items: [
          item("Bear crawl", "caleCialo", "5 min", "bear-crawl"),
          item("Burpee", "caleCialo", "3×15", "burpee"),
          item("Superman", "brzuch", "3×30 sek.", "superman"),
        ],
      },
    ],
  },
  {
    catalogKey: "kalistenika-hipertrofia",
    title: "Kalistenika – hipertrofia górnej partii",
    note: "Dzień 4 z planu kalisteniki.",
    blocks: [
      {
        title: "Hipertrofia",
        sets: "",
        items: [
          item("Muscle-up", "caleCialo", "4×5", "muscle-up"),
          item("Pseudo planche", "klatka", "4×8", "pseudo-planche"),
          item("Podciąganie podchwytem", "biceps", "3×12", "podciaganie-podchwyt"),
          item("Dipy na poręczach", "triceps", "4×10", "dipy"),
          item("Pompki wąskie", "triceps", "3×15", "pompki-waskie"),
          item("Hollow body", "brzuch", "3×30 sek.", "hollow"),
        ],
      },
    ],
  },
  {
    catalogKey: "kalistenika-dynamika",
    title: "Kalistenika – wytrzymałość i dynamika",
    note: "Dzień 5 z planu kalisteniki.",
    blocks: [
      {
        title: "Dynamika",
        sets: "",
        items: [
          item("Podciąganie eksplozywne", "plecy", "3×8", "podciaganie-eksplozywne"),
          item("Wspinaczka po ścianie", "barki", "4×10", "wspinaczka-sciana"),
          item("Burpee", "caleCialo", "3×12", "burpee"),
          item("Podskoki na palcach", "lydki", "3×20 sek. na stronę", "podskoki-palce"),
          item("Dragon flag", "brzuch", "3×8", "dragon-flag"),
        ],
      },
    ],
  },
];
