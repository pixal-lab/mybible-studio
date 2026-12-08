export type BibleTestament = 'OT' | 'NT' | 'DC';

export interface BibleBookSpec {
  readonly bookNumber: number;
  readonly isProtocanonical: boolean;
  readonly testament: BibleTestament;
  readonly color: string;
  readonly shortNameEs: string;
  readonly longNameEs: string;
  readonly shortNameEn: string;
  readonly longNameEn: string;
  readonly aliases: readonly string[];
}

interface RawBookEntry {
  bookNumber: number;
  isProtocanonical: boolean;
  testament: BibleTestament;
  color: string;
  shortNameEs: string;
  longNameEs: string;
  shortNameEn: string;
  longNameEn: string;
  extraAliases?: readonly string[];
}

const RAW_BOOKS: readonly RawBookEntry[] = [
  // Pentateuch (OT)
  { bookNumber: 10, isProtocanonical: true, testament: 'OT', color: '#ccccff', shortNameEs: 'Gn', longNameEs: 'Génesis', shortNameEn: 'Gen', longNameEn: 'Genesis', extraAliases: ['ge', 'gen'] },
  { bookNumber: 20, isProtocanonical: true, testament: 'OT', color: '#ccccff', shortNameEs: 'Éx', longNameEs: 'Éxodo', shortNameEn: 'Exo', longNameEn: 'Exodus', extraAliases: ['ex', 'exod'] },
  { bookNumber: 30, isProtocanonical: true, testament: 'OT', color: '#ccccff', shortNameEs: 'Lv', longNameEs: 'Levítico', shortNameEn: 'Lev', longNameEn: 'Leviticus', extraAliases: ['le', 'lv'] },
  { bookNumber: 40, isProtocanonical: true, testament: 'OT', color: '#ccccff', shortNameEs: 'Nm', longNameEs: 'Números', shortNameEn: 'Num', longNameEn: 'Numbers', extraAliases: ['nu', 'nm'] },
  { bookNumber: 50, isProtocanonical: true, testament: 'OT', color: '#ccccff', shortNameEs: 'Dt', longNameEs: 'Deuteronomio', shortNameEn: 'Deu', longNameEn: 'Deuteronomy', extraAliases: ['deut', 'dt'] },

  // Historical (OT)
  { bookNumber: 60, isProtocanonical: true, testament: 'OT', color: '#ffcc99', shortNameEs: 'Jos', longNameEs: 'Josué', shortNameEn: 'Josh', longNameEn: 'Joshua' },
  { bookNumber: 70, isProtocanonical: true, testament: 'OT', color: '#ffcc99', shortNameEs: 'Jue', longNameEs: 'Jueces', shortNameEn: 'Judg', longNameEn: 'Judges', extraAliases: ['jue', 'jdg'] },
  { bookNumber: 80, isProtocanonical: true, testament: 'OT', color: '#ffcc99', shortNameEs: 'Rt', longNameEs: 'Rut', shortNameEn: 'Ruth', longNameEn: 'Ruth', extraAliases: ['ru'] },
  { bookNumber: 90, isProtocanonical: true, testament: 'OT', color: '#ffcc99', shortNameEs: '1S', longNameEs: '1 Samuel', shortNameEn: '1Sam', longNameEn: '1 Samuel', extraAliases: ['1s', '1sam', '1sa'] },
  { bookNumber: 100, isProtocanonical: true, testament: 'OT', color: '#ffcc99', shortNameEs: '2S', longNameEs: '2 Samuel', shortNameEn: '2Sam', longNameEn: '2 Samuel', extraAliases: ['2s', '2sam', '2sa'] },
  { bookNumber: 110, isProtocanonical: true, testament: 'OT', color: '#ffcc99', shortNameEs: '1R', longNameEs: '1 Reyes', shortNameEn: '1Kin', longNameEn: '1 Kings', extraAliases: ['1r', '1re', '1rey', '1ki', '1kgs'] },
  { bookNumber: 120, isProtocanonical: true, testament: 'OT', color: '#ffcc99', shortNameEs: '2R', longNameEs: '2 Reyes', shortNameEn: '2Kin', longNameEn: '2 Kings', extraAliases: ['2r', '2re', '2rey', '2ki', '2kgs'] },
  { bookNumber: 130, isProtocanonical: true, testament: 'OT', color: '#ffcc99', shortNameEs: '1Cr', longNameEs: '1 Crónicas', shortNameEn: '1Chr', longNameEn: '1 Chronicles', extraAliases: ['1cr', '1cro', '1ch'] },
  { bookNumber: 140, isProtocanonical: true, testament: 'OT', color: '#ffcc99', shortNameEs: '2Cr', longNameEs: '2 Crónicas', shortNameEn: '2Chr', longNameEn: '2 Chronicles', extraAliases: ['2cr', '2cro', '2ch'] },
  { bookNumber: 145, isProtocanonical: false, testament: 'DC', color: '#66ff99', shortNameEs: 'OrMan', longNameEs: 'Oración de Manasés', shortNameEn: 'PrMan', longNameEn: 'Prayer of Manasseh' },
  { bookNumber: 150, isProtocanonical: true, testament: 'OT', color: '#ffcc99', shortNameEs: 'Esd', longNameEs: 'Esdras', shortNameEn: 'Ezr', longNameEn: 'Ezra', extraAliases: ['ezra'] },
  { bookNumber: 160, isProtocanonical: true, testament: 'OT', color: '#ffcc99', shortNameEs: 'Neh', longNameEs: 'Nehemías', shortNameEn: 'Neh', longNameEn: 'Nehemiah', extraAliases: ['ne'] },
  { bookNumber: 165, isProtocanonical: false, testament: 'DC', color: '#ffcc99', shortNameEs: '1Esd', longNameEs: '1 Esdras (Griego)', shortNameEn: '1Esd', longNameEn: '1 Esdras' },
  { bookNumber: 170, isProtocanonical: false, testament: 'DC', color: '#ffcc99', shortNameEs: 'Tob', longNameEs: 'Tobías', shortNameEn: 'Tob', longNameEn: 'Tobit' },
  { bookNumber: 180, isProtocanonical: false, testament: 'DC', color: '#ffcc99', shortNameEs: 'Jdt', longNameEs: 'Judit', shortNameEn: 'Jdt', longNameEn: 'Judith' },
  { bookNumber: 190, isProtocanonical: true, testament: 'OT', color: '#ffcc99', shortNameEs: 'Est', longNameEs: 'Ester', shortNameEn: 'Esth', longNameEn: 'Esther', extraAliases: ['est'] },
  { bookNumber: 192, isProtocanonical: false, testament: 'DC', color: '#c0c0c0', shortNameEs: 'EstGr', longNameEs: 'Adiciones a Ester', shortNameEn: 'EsthGr', longNameEn: 'Additions to Esther' },

  // Poetic / Wisdom (OT)
  { bookNumber: 220, isProtocanonical: true, testament: 'OT', color: '#66ff99', shortNameEs: 'Job', longNameEs: 'Job', shortNameEn: 'Job', longNameEn: 'Job' },
  { bookNumber: 230, isProtocanonical: true, testament: 'OT', color: '#66ff99', shortNameEs: 'Sal', longNameEs: 'Salmos', shortNameEn: 'Ps', longNameEn: 'Psalms', extraAliases: ['salm', 'psa', 'psalm'] },
  { bookNumber: 240, isProtocanonical: true, testament: 'OT', color: '#66ff99', shortNameEs: 'Pr', longNameEs: 'Proverbios', shortNameEn: 'Prov', longNameEn: 'Proverbs', extraAliases: ['pro', 'prov', 'pr'] },
  { bookNumber: 250, isProtocanonical: true, testament: 'OT', color: '#66ff99', shortNameEs: 'Ec', longNameEs: 'Eclesiastés', shortNameEn: 'Eccl', longNameEn: 'Ecclesiastes', extraAliases: ['ec', 'ecl', 'ecc'] },
  { bookNumber: 260, isProtocanonical: true, testament: 'OT', color: '#66ff99', shortNameEs: 'Cnt', longNameEs: 'Cantares', shortNameEn: 'Song', longNameEn: 'Song of Solomon', extraAliases: ['cant', 'ct', 'sos', 'canticos', 'cantar de los cantares'] },
  { bookNumber: 270, isProtocanonical: false, testament: 'DC', color: '#66ff99', shortNameEs: 'Sab', longNameEs: 'Sabiduría', shortNameEn: 'Wis', longNameEn: 'Wisdom of Solomon' },
  { bookNumber: 280, isProtocanonical: false, testament: 'DC', color: '#66ff99', shortNameEs: 'Sir', longNameEs: 'Eclesiástico (Sirácida)', shortNameEn: 'Sir', longNameEn: 'Sirach' },

  // Major Prophets (OT)
  { bookNumber: 290, isProtocanonical: true, testament: 'OT', color: '#ff9fb4', shortNameEs: 'Is', longNameEs: 'Isaías', shortNameEn: 'Isa', longNameEn: 'Isaiah', extraAliases: ['is'] },
  { bookNumber: 300, isProtocanonical: true, testament: 'OT', color: '#ff9fb4', shortNameEs: 'Jer', longNameEs: 'Jeremías', shortNameEn: 'Jer', longNameEn: 'Jeremiah' },
  { bookNumber: 305, isProtocanonical: false, testament: 'DC', color: '#c0c0c0', shortNameEs: 'OrAz', longNameEs: 'Oración de Azarías', shortNameEn: 'PrAz', longNameEn: 'Prayer of Azariah' },
  { bookNumber: 310, isProtocanonical: true, testament: 'OT', color: '#ff9fb4', shortNameEs: 'Lm', longNameEs: 'Lamentaciones', shortNameEn: 'Lam', longNameEn: 'Lamentations', extraAliases: ['lm', 'lam'] },
  { bookNumber: 315, isProtocanonical: false, testament: 'DC', color: '#ff9fb4', shortNameEs: 'CtaJer', longNameEs: 'Carta de Jeremías', shortNameEn: 'EpJer', longNameEn: 'Letter of Jeremiah' },
  { bookNumber: 320, isProtocanonical: false, testament: 'DC', color: '#ff9fb4', shortNameEs: 'Bar', longNameEs: 'Baruc', shortNameEn: 'Bar', longNameEn: 'Baruch' },
  { bookNumber: 323, isProtocanonical: false, testament: 'DC', color: '#c0c0c0', shortNameEs: 'Cant3J', longNameEs: 'Cántico de los Tres Jóvenes', shortNameEn: 'Sg3', longNameEn: 'Song of the Three Young Men' },
  { bookNumber: 325, isProtocanonical: false, testament: 'DC', color: '#c0c0c0', shortNameEs: 'Sus', longNameEs: 'Susana', shortNameEn: 'Sus', longNameEn: 'Susanna' },
  { bookNumber: 330, isProtocanonical: true, testament: 'OT', color: '#ff9fb4', shortNameEs: 'Ez', longNameEs: 'Ezequiel', shortNameEn: 'Ezek', longNameEn: 'Ezekiel', extraAliases: ['ez', 'eze'] },
  { bookNumber: 340, isProtocanonical: true, testament: 'OT', color: '#ff9fb4', shortNameEs: 'Dn', longNameEs: 'Daniel', shortNameEn: 'Dan', longNameEn: 'Daniel', extraAliases: ['dn'] },
  { bookNumber: 345, isProtocanonical: false, testament: 'DC', color: '#c0c0c0', shortNameEs: 'Bel', longNameEs: 'Bel y el Dragón', shortNameEn: 'Bel', longNameEn: 'Bel and the Dragon' },

  // Minor Prophets (OT)
  { bookNumber: 350, isProtocanonical: true, testament: 'OT', color: '#ffff99', shortNameEs: 'Os', longNameEs: 'Oseas', shortNameEn: 'Hos', longNameEn: 'Hosea', extraAliases: ['os'] },
  { bookNumber: 360, isProtocanonical: true, testament: 'OT', color: '#ffff99', shortNameEs: 'Jl', longNameEs: 'Joel', shortNameEn: 'Joel', longNameEn: 'Joel', extraAliases: ['jl'] },
  { bookNumber: 370, isProtocanonical: true, testament: 'OT', color: '#ffff99', shortNameEs: 'Am', longNameEs: 'Amós', shortNameEn: 'Am', longNameEn: 'Amos', extraAliases: ['amo'] },
  { bookNumber: 380, isProtocanonical: true, testament: 'OT', color: '#ffff99', shortNameEs: 'Abd', longNameEs: 'Abdías', shortNameEn: 'Oba', longNameEn: 'Obadiah', extraAliases: ['ob', 'obad'] },
  { bookNumber: 390, isProtocanonical: true, testament: 'OT', color: '#ffff99', shortNameEs: 'Jon', longNameEs: 'Jonás', shortNameEn: 'Jona', longNameEn: 'Jonah', extraAliases: ['jonah'] },
  { bookNumber: 400, isProtocanonical: true, testament: 'OT', color: '#ffff99', shortNameEs: 'Mi', longNameEs: 'Miqueas', shortNameEn: 'Mic', longNameEn: 'Micah', extraAliases: ['miq', 'mi'] },
  { bookNumber: 410, isProtocanonical: true, testament: 'OT', color: '#ffff99', shortNameEs: 'Nah', longNameEs: 'Nahúm', shortNameEn: 'Nah', longNameEn: 'Nahum', extraAliases: ['na'] },
  { bookNumber: 420, isProtocanonical: true, testament: 'OT', color: '#ffff99', shortNameEs: 'Hab', longNameEs: 'Habacuc', shortNameEn: 'Hab', longNameEn: 'Habakkuk' },
  { bookNumber: 430, isProtocanonical: true, testament: 'OT', color: '#ffff99', shortNameEs: 'Sof', longNameEs: 'Sofonías', shortNameEn: 'Zeph', longNameEn: 'Zephaniah', extraAliases: ['zep'] },
  { bookNumber: 440, isProtocanonical: true, testament: 'OT', color: '#ffff99', shortNameEs: 'Hag', longNameEs: 'Hageo', shortNameEn: 'Hag', longNameEn: 'Haggai' },
  { bookNumber: 450, isProtocanonical: true, testament: 'OT', color: '#ffff99', shortNameEs: 'Zac', longNameEs: 'Zacarías', shortNameEn: 'Zech', longNameEn: 'Zechariah', extraAliases: ['zec'] },
  { bookNumber: 460, isProtocanonical: true, testament: 'OT', color: '#ffff99', shortNameEs: 'Mal', longNameEs: 'Malaquías', shortNameEn: 'Mal', longNameEn: 'Malachi' },

  // Maccabees / Deuterocanonical additions
  { bookNumber: 462, isProtocanonical: false, testament: 'DC', color: '#d3d3d3', shortNameEs: '1Mac', longNameEs: '1 Macabeos', shortNameEn: '1Mac', longNameEn: '1 Maccabees' },
  { bookNumber: 464, isProtocanonical: false, testament: 'DC', color: '#d3d3d3', shortNameEs: '2Mac', longNameEs: '2 Macabeos', shortNameEn: '2Mac', longNameEn: '2 Maccabees' },
  { bookNumber: 466, isProtocanonical: false, testament: 'DC', color: '#d3d3d3', shortNameEs: '3Mac', longNameEs: '3 Macabeos', shortNameEn: '3Mac', longNameEn: '3 Maccabees' },
  { bookNumber: 467, isProtocanonical: false, testament: 'DC', color: '#d3d3d3', shortNameEs: '4Mac', longNameEs: '4 Macabeos', shortNameEn: '4Mac', longNameEn: '4 Maccabees' },
  { bookNumber: 468, isProtocanonical: false, testament: 'DC', color: '#d3d3d3', shortNameEs: '2Esd', longNameEs: '2 Esdras (4 Esdras)', shortNameEn: '2Esd', longNameEn: '2 Esdras' },

  // Gospels & Acts (NT)
  { bookNumber: 470, isProtocanonical: true, testament: 'NT', color: '#ff6600', shortNameEs: 'Mt', longNameEs: 'Mateo', shortNameEn: 'Mat', longNameEn: 'Matthew', extraAliases: ['mt', 'matt'] },
  { bookNumber: 480, isProtocanonical: true, testament: 'NT', color: '#ff6600', shortNameEs: 'Mr', longNameEs: 'Marcos', shortNameEn: 'Mar', longNameEn: 'Mark', extraAliases: ['mc', 'mr', 'mk'] },
  { bookNumber: 490, isProtocanonical: true, testament: 'NT', color: '#ff6600', shortNameEs: 'Lc', longNameEs: 'Lucas', shortNameEn: 'Luk', longNameEn: 'Luke', extraAliases: ['lc', 'lk'] },
  { bookNumber: 500, isProtocanonical: true, testament: 'NT', color: '#ff6600', shortNameEs: 'Jn', longNameEs: 'Juan', shortNameEn: 'John', longNameEn: 'John', extraAliases: ['jn', 'jhn'] },
  { bookNumber: 510, isProtocanonical: true, testament: 'NT', color: '#00ffff', shortNameEs: 'Hch', longNameEs: 'Hechos', shortNameEn: 'Acts', longNameEn: 'Acts', extraAliases: ['hch', 'hech', 'act'] },

  // Pauline Epistles (NT)
  { bookNumber: 520, isProtocanonical: true, testament: 'NT', color: '#ffff00', shortNameEs: 'Ro', longNameEs: 'Romanos', shortNameEn: 'Rom', longNameEn: 'Romans', extraAliases: ['ro', 'rm'] },
  { bookNumber: 530, isProtocanonical: true, testament: 'NT', color: '#ffff00', shortNameEs: '1Co', longNameEs: '1 Corintios', shortNameEn: '1Cor', longNameEn: '1 Corinthians', extraAliases: ['1co', '1cor'] },
  { bookNumber: 540, isProtocanonical: true, testament: 'NT', color: '#ffff00', shortNameEs: '2Co', longNameEs: '2 Corintios', shortNameEn: '2Cor', longNameEn: '2 Corinthians', extraAliases: ['2co', '2cor'] },
  { bookNumber: 550, isProtocanonical: true, testament: 'NT', color: '#ffff00', shortNameEs: 'Gá', longNameEs: 'Gálatas', shortNameEn: 'Gal', longNameEn: 'Galatians', extraAliases: ['ga', 'gal'] },
  { bookNumber: 560, isProtocanonical: true, testament: 'NT', color: '#ffff00', shortNameEs: 'Ef', longNameEs: 'Efesios', shortNameEn: 'Eph', longNameEn: 'Ephesians', extraAliases: ['ef'] },
  { bookNumber: 570, isProtocanonical: true, testament: 'NT', color: '#ffff00', shortNameEs: 'Fil', longNameEs: 'Filipenses', shortNameEn: 'Phil', longNameEn: 'Philippians', extraAliases: ['flp', 'php'] },
  { bookNumber: 580, isProtocanonical: true, testament: 'NT', color: '#ffff00', shortNameEs: 'Col', longNameEs: 'Colosenses', shortNameEn: 'Col', longNameEn: 'Colossians' },
  { bookNumber: 590, isProtocanonical: true, testament: 'NT', color: '#ffff00', shortNameEs: '1Ts', longNameEs: '1 Tesalonicenses', shortNameEn: '1Ths', longNameEn: '1 Thessalonians', extraAliases: ['1ts', '1tes', '1th', '1thess'] },
  { bookNumber: 600, isProtocanonical: true, testament: 'NT', color: '#ffff00', shortNameEs: '2Ts', longNameEs: '2 Tesalonicenses', shortNameEn: '2Ths', longNameEn: '2 Thessalonians', extraAliases: ['2ts', '2tes', '2th', '2thess'] },
  { bookNumber: 610, isProtocanonical: true, testament: 'NT', color: '#ffff00', shortNameEs: '1Ti', longNameEs: '1 Timoteo', shortNameEn: '1Tim', longNameEn: '1 Timothy', extraAliases: ['1ti', '1tm'] },
  { bookNumber: 620, isProtocanonical: true, testament: 'NT', color: '#ffff00', shortNameEs: '2Ti', longNameEs: '2 Timoteo', shortNameEn: '2Tim', longNameEn: '2 Timothy', extraAliases: ['2ti', '2tm'] },
  { bookNumber: 630, isProtocanonical: true, testament: 'NT', color: '#ffff00', shortNameEs: 'Tit', longNameEs: 'Tito', shortNameEn: 'Tit', longNameEn: 'Titus', extraAliases: ['ti'] },
  { bookNumber: 640, isProtocanonical: true, testament: 'NT', color: '#ffff00', shortNameEs: 'Flm', longNameEs: 'Filemón', shortNameEn: 'Phlm', longNameEn: 'Philemon', extraAliases: ['flm', 'phm'] },
  { bookNumber: 650, isProtocanonical: true, testament: 'NT', color: '#ffff00', shortNameEs: 'He', longNameEs: 'Hebreos', shortNameEn: 'Heb', longNameEn: 'Hebrews', extraAliases: ['he', 'heb'] },

  // General Epistles & Revelation (NT)
  { bookNumber: 660, isProtocanonical: true, testament: 'NT', color: '#00ff00', shortNameEs: 'Stg', longNameEs: 'Santiago', shortNameEn: 'Jam', longNameEn: 'James', extraAliases: ['stg', 'jas'] },
  { bookNumber: 670, isProtocanonical: true, testament: 'NT', color: '#00ff00', shortNameEs: '1P', longNameEs: '1 Pedro', shortNameEn: '1Pet', longNameEn: '1 Peter', extraAliases: ['1p', '1pe', '1pt'] },
  { bookNumber: 680, isProtocanonical: true, testament: 'NT', color: '#00ff00', shortNameEs: '2P', longNameEs: '2 Pedro', shortNameEn: '2Pet', longNameEn: '2 Peter', extraAliases: ['2p', '2pe', '2pt'] },
  { bookNumber: 690, isProtocanonical: true, testament: 'NT', color: '#00ff00', shortNameEs: '1Jn', longNameEs: '1 Juan', shortNameEn: '1Jn', longNameEn: '1 John', extraAliases: ['1jn', '1jo'] },
  { bookNumber: 700, isProtocanonical: true, testament: 'NT', color: '#00ff00', shortNameEs: '2Jn', longNameEs: '2 Juan', shortNameEn: '2Jn', longNameEn: '2 John', extraAliases: ['2jn', '2jo'] },
  { bookNumber: 710, isProtocanonical: true, testament: 'NT', color: '#00ff00', shortNameEs: '3Jn', longNameEs: '3 Juan', shortNameEn: '3Jn', longNameEn: '3 John', extraAliases: ['3jn', '3jo'] },
  { bookNumber: 720, isProtocanonical: true, testament: 'NT', color: '#00ff00', shortNameEs: 'Jud', longNameEs: 'Judas', shortNameEn: 'Jud', longNameEn: 'Jude', extraAliases: ['jude'] },
  { bookNumber: 730, isProtocanonical: true, testament: 'NT', color: '#ff7c80', shortNameEs: 'Ap', longNameEs: 'Apocalipsis', shortNameEn: 'Rev', longNameEn: 'Revelation', extraAliases: ['ap', 'apoc'] },
  { bookNumber: 780, isProtocanonical: false, testament: 'DC', color: '#00ff00', shortNameEs: 'Laod', longNameEs: 'Epístola a los Laodicenses', shortNameEn: 'Lao', longNameEn: 'To the Laodiceans' },
];

export function normalizeBookToken(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[.\s_-]+/g, '')
    .trim();
}

export const ALL_BIBLE_BOOKS: readonly BibleBookSpec[] = RAW_BOOKS.map((entry) => {
  const aliasSet = new Set<string>([
    normalizeBookToken(entry.shortNameEs),
    normalizeBookToken(entry.longNameEs),
    normalizeBookToken(entry.shortNameEn),
    normalizeBookToken(entry.longNameEn),
    ...(entry.extraAliases ?? []).map(normalizeBookToken),
  ]);
  return {
    bookNumber: entry.bookNumber,
    isProtocanonical: entry.isProtocanonical,
    testament: entry.testament,
    color: entry.color,
    shortNameEs: entry.shortNameEs,
    longNameEs: entry.longNameEs,
    shortNameEn: entry.shortNameEn,
    longNameEn: entry.longNameEn,
    aliases: Array.from(aliasSet).filter(Boolean),
  };
});

export const PROTOCANONICAL_BOOKS: readonly BibleBookSpec[] = ALL_BIBLE_BOOKS.filter(
  (b) => b.isProtocanonical,
);

export const DEUTEROCANONICAL_BOOKS: readonly BibleBookSpec[] = ALL_BIBLE_BOOKS.filter(
  (b) => !b.isProtocanonical,
);

const BOOK_BY_NUMBER = new Map<number, BibleBookSpec>(
  ALL_BIBLE_BOOKS.map((book) => [book.bookNumber, book]),
);

const BOOK_BY_ALIAS = new Map<string, BibleBookSpec>();
for (const book of ALL_BIBLE_BOOKS) {
  for (const alias of book.aliases) {
    if (!BOOK_BY_ALIAS.has(alias)) {
      BOOK_BY_ALIAS.set(alias, book);
    }
  }
}

export function getBookByNumber(bookNumber: number): BibleBookSpec | undefined {
  return BOOK_BY_NUMBER.get(bookNumber);
}

export function isValidBookNumber(bookNumber: number): boolean {
  return BOOK_BY_NUMBER.has(bookNumber);
}

export function getBookName(
  bookNumber: number,
  lang: 'es' | 'en',
  short = false,
): string {
  const book = BOOK_BY_NUMBER.get(bookNumber);
  if (!book) return `#${bookNumber}`;
  if (lang === 'en') {
    return short ? book.shortNameEn : book.longNameEn;
  }
  return short ? book.shortNameEs : book.longNameEs;
}

export function findBookByText(query: string): BibleBookSpec | undefined {
  const token = normalizeBookToken(query);
  if (!token) return undefined;
  const exact = BOOK_BY_ALIAS.get(token);
  if (exact) return exact;

  // Fallback prefix match when query is at least 3 chars
  if (token.length >= 3) {
    for (const book of ALL_BIBLE_BOOKS) {
      if (book.aliases.some((alias) => alias.startsWith(token))) {
        return book;
      }
    }
  }
  return undefined;
}
