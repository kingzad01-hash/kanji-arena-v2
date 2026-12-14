import { KanjiEntry, KanjiStatus } from '../types/game';
import { resolveStepFromBookAndLesson } from '../data/kanjiData';

export interface ImportColumnSpec {
  header: string;
  aliases: string;
  required: boolean;
  description: string;
  example: string;
}

export const IMPORT_COLUMN_GUIDE: ImportColumnSpec[] = [
  {
    header: 'word',
    aliases: 'word / 単語 / kosakata',
    required: true,
    description: 'Kata atau gabungan Kanji yang ditampilkan sebagai soal.',
    example: '学校',
  },
  {
    header: 'wordReading',
    aliases: 'wordReading / 読み / baca',
    required: true,
    description: 'Cara baca Hiragana atau Katakana yang menjadi kunci jawaban.',
    example: 'がっこう',
  },
  {
    header: 'kanji',
    aliases: 'kanji / 漢字',
    required: false,
    description: 'Karakter Kanji utama (otomatis ambil huruf pertama word jika kosong).',
    example: '学',
  },
  {
    header: 'kanjiReading',
    aliases: 'kanjiReading / 読み方',
    required: false,
    description: 'Petunjuk bacaan onyomi/kunyomi Kanji (opsional).',
    example: 'ガク / まな',
  },
  {
    header: 'step',
    aliases: 'step / Step',
    required: false,
    description: 'Tingkat kesulitan soal angka 2 sampai 15 (default dihitung otomatis).',
    example: '2',
  },
  {
    header: 'status',
    aliases: 'status / 初出・再出',
    required: false,
    description: 'Isi 初出 (baru) atau 再出 (ulang).',
    example: '初出',
  },
  {
    header: 'lesson',
    aliases: 'lesson / 課',
    required: false,
    description: 'Nomor pelajaran/bab (angka mulai dari 1).',
    example: '3',
  },
];

const TEMPLATE_SAMPLE_ROWS = [
  {
    kanji: '山',
    kanjiReading: 'サン / やま',
    word: '富士山',
    wordReading: 'ふじさん',
    step: 2,
    status: '初出',
    lesson: 1,
  },
  {
    kanji: '川',
    kanjiReading: 'セン / かわ',
    word: '川',
    wordReading: 'かわ',
    step: 2,
    status: '初出',
    lesson: 1,
  },
  {
    kanji: '学',
    kanjiReading: 'ガク / まな',
    word: '学校',
    wordReading: 'がっこう',
    step: 3,
    status: '初出',
    lesson: 3,
  },
  {
    kanji: '先',
    kanjiReading: 'セン / さき',
    word: '先生',
    wordReading: 'せんせい',
    step: 3,
    status: '再出',
    lesson: 4,
  },
  {
    kanji: '電',
    kanjiReading: 'デン',
    word: '電車',
    wordReading: 'でんしゃ',
    step: 4,
    status: '初出',
    lesson: 6,
  },
  {
    kanji: '読',
    kanjiReading: 'ドク / よ',
    word: '読書',
    wordReading: 'どくしょ',
    step: 5,
    status: '初出',
    lesson: 8,
  },
];

export async function downloadKanjiTemplateXlsx(): Promise<void> {
  const XLSX = await import('xlsx');
  const worksheet = XLSX.utils.json_to_sheet(TEMPLATE_SAMPLE_ROWS, {
    header: ['kanji', 'kanjiReading', 'word', 'wordReading', 'step', 'status', 'lesson'],
  });
  worksheet['!cols'] = [
    { wch: 10 },
    { wch: 16 },
    { wch: 14 },
    { wch: 16 },
    { wch: 8 },
    { wch: 10 },
    { wch: 8 },
  ];
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Template_Soal_Kanji');
  XLSX.writeFile(workbook, 'template_soal_kanji_arena.xlsx');
}

export function downloadKanjiTemplateCsv(): void {
  const headers = ['kanji', 'kanjiReading', 'word', 'wordReading', 'step', 'status', 'lesson'];
  const lines = [
    headers.join(','),
    ...TEMPLATE_SAMPLE_ROWS.map((row) =>
      [
        row.kanji,
        row.kanjiReading,
        row.word,
        row.wordReading,
        row.step,
        row.status,
        row.lesson,
      ]
        .map((cell) => `"${String(cell).replace(/"/g, '""')}"`)
        .join(',')
    ),
  ];
  // Include UTF-8 BOM so Microsoft Excel preserves Japanese characters
  const blob = new Blob(['\uFEFF' + lines.join('\n')], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'template_soal_kanji_arena.csv';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export async function parseKanjiSpreadsheet(file: File): Promise<KanjiEntry[]> {
  const XLSX = await import('xlsx');
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    throw new Error('File spreadsheet tidak memiliki lembar kerja (sheet).');
  }

  const sheet = workbook.Sheets[firstSheetName];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });

  if (!rows || rows.length === 0) {
    throw new Error('Spreadsheet kosong. Pastikan ada baris data Kanji.');
  }

  const entries: KanjiEntry[] = [];
  let autoId = 1;

  for (const row of rows) {
    const getField = (keys: string[]): string => {
      for (const k of keys) {
        if (row[k] !== undefined && String(row[k]).trim() !== '') {
          return String(row[k]).trim();
        }
      }
      return '';
    };

    const kanji = getField(['漢字', 'kanji', 'Kanji']);
    const kanjiReading = getField(['読み方', 'kanjiReading', 'KanjiReading', 'onyomi_kunyomi']) || '-';
    const word = getField(['単語', 'word', 'Word', 'kosakata']) || kanji;
    let wordReading = getField(['読み', 'wordReading', 'WordReading', 'reading', 'baca']);

    if (!word || !wordReading) continue;

    // Repair edge case if reading accidentally mirrors kanji word
    if (word === '入口' && wordReading === '入口') {
      wordReading = 'いりぐち';
    }

    const rawStatus = getField(['初出・再出', 'status', 'Status']);
    const status: KanjiStatus = rawStatus === '再出' ? '再出' : '初出';

    const rawLesson = Math.max(1, Math.round(Number(getField(['課', 'lesson', 'Lesson'])) || 1));
    const rawStep = Number(getField(['step', 'Step', 'STEP']));
    const rawBook = getField(['冊', 'book', 'Book', 'levelCode', 'Level']);

    const step =
      rawStep >= 2 && rawStep <= 15
        ? Math.round(rawStep)
        : resolveStepFromBookAndLesson(rawBook || 'A1', rawLesson);

    entries.push({
      id: autoId++,
      kanji: (kanji || word.charAt(0)).slice(0, 12),
      kanjiReading: kanjiReading.slice(0, 40),
      word: word.slice(0, 32),
      wordReading: wordReading.slice(0, 40),
      status,
      step: Math.max(2, Math.min(15, step)),
      lesson: rawLesson,
    });
  }

  if (entries.length < 4) {
    throw new Error(
      'Minimal dibutuhkan 4 baris kosakata valid (kolom wajib: word / 単語 dan wordReading / 読み) untuk bermain.'
    );
  }

  if (entries.length > 1500) {
    throw new Error(
      `Ditemukan ${entries.length} baris. Maksimal 1.500 kosakata per unggahan agar sinkronisasi server tetap cepat.`
    );
  }

  return entries;
}
