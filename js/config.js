/*
 * Central configuration.
 * No DOM access and no network access in this file.
 */
window.VocabApp = window.VocabApp || {};

(function (App) {
  'use strict';

  App.Config = Object.freeze({
    /* ---- Workbook structure (REQUIREMENT.md §2) ---- */
    COLUMN_COUNT: 8,
    // Rows with data beyond column H are reported as invalid (exactly eight columns).
    REJECT_EXTRA_COLUMNS: true,

    // Exactly these sheet names are read. Each sheet has no header row.
    VOCAB_SHEETS: Object.freeze([
      Object.freeze({ key: 'noun', sheetName: 'Danh từ', label: 'Nouns' }),
      Object.freeze({ key: 'adjective', sheetName: 'Tính từ', label: 'Adjectives' }),
      Object.freeze({ key: 'adverb', sheetName: 'Phó từ', label: 'Adverbs' }),
      Object.freeze({ key: 'verb', sheetName: 'Động từ', label: 'Verbs' }),
      Object.freeze({ key: 'verbCompound', sheetName: 'Danh động từ', label: 'Noun/verb compounds' })
    ]),

    // "Ví dụ" (Examples) is intentionally never read and never part of "All".
    EXAMPLE_SHEET_NAME: 'Ví dụ',

    ALL_CATEGORY: Object.freeze({ key: 'all', label: 'All' }),

    /* ---- Quiz directions (REQUIREMENT.md §4 and §8) ----
     * Column indexes are zero-based: A=0, B=1, C=2 ... H=7.
     * Only directions with enabled:true can be started.
     */
    DEFAULT_DIRECTION: 'JA_TO_VI',
    DIRECTIONS: Object.freeze({
      JA_TO_VI: Object.freeze({
        id: 'JA_TO_VI',
        enabled: true,
        promptCol: 0, // A
        answerCol: 1, // B
        distractorCols: Object.freeze([3, 5, 7]), // D, F, H
        promptLang: 'ja',
        answerLang: 'vi'
      }),
      // Future mode: NOT enabled. Same-row Japanese/Vietnamese relationship is kept.
      VI_TO_JA: Object.freeze({
        id: 'VI_TO_JA',
        enabled: false,
        promptCol: 1, // B
        answerCol: 0, // A
        distractorCols: Object.freeze([2, 4, 6]), // C, E, G
        promptLang: 'vi',
        answerLang: 'ja'
      })
    }),

    /* ---- Misc ---- */
    STORAGE_KEY_SHEET_URL: 'vocabQuiz.lastGoogleSheetsUrl',
    FETCH_TIMEOUT_MS: 20000,
    MAX_ISSUES_SHOWN: 200,

    // SheetJS is loaded lazily, only when an .xlsx file is chosen. Tried in order.
    XLSX_LIBRARY_URLS: Object.freeze([
      'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js',
      'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js',
      'js/vendor/xlsx.full.min.js'
    ])
  });
})(window.VocabApp);
