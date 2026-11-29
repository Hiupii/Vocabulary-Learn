/*
 * Data access layer.
 *  - loadFromFile(file)            -> .xlsx upload (SheetJS, loaded lazily)
 *  - loadFromGoogleSheets(url)     -> public Google Sheet, read via the gviz CSV endpoint
 * Both return the same "dataset" shape, built by assembleDataset().
 * The "Ví dụ" sheet is never read.
 */
(function (App) {
  'use strict';

  const Cfg = App.Config;
  const SENTINEL_SHEET_NAME = '__vocab_quiz_missing_sheet__';

  class DataSourceError extends Error {
    constructor(code, message) {
      super(message);
      this.name = 'DataSourceError';
      this.code = code;
    }
  }

  const normalizeName = (s) => String(s).normalize('NFC');

  /* ------------------------------------------------------------------ *
   * Dataset assembly (shared)
   * perSheet[key] = { rows: Array<Array>|null, error: string|null }
   * ------------------------------------------------------------------ */
  function assembleDataset(sourceType, sourceLabel, perSheet) {
    const sheets = {};

    Cfg.VOCAB_SHEETS.forEach((def) => {
      const info = perSheet[def.key] || { rows: null, error: 'Sheet was not loaded.' };
      const entry = {
        key: def.key,
        sheetName: def.sheetName,
        label: def.label,
        loaded: false,
        error: info.error || null,
        nonEmptyRows: 0,
        validRows: [],
        invalidRows: [],
        warnings: []
      };

      if (info.rows) {
        const checked = App.SheetValidator.validateRows(info.rows, def.key);
        entry.loaded = true;
        entry.nonEmptyRows = checked.nonEmptyRows;
        entry.validRows = checked.validRows;
        entry.invalidRows = checked.invalidRows;
        entry.warnings = checked.warnings;
        if (checked.nonEmptyRows === 0) entry.error = 'Sheet contains no data.';
      }

      sheets[def.key] = entry;
    });

    return { sourceType, sourceLabel, loadedAt: new Date(), sheets };
  }

  /* ------------------------------------------------------------------ *
   * .xlsx
   * ------------------------------------------------------------------ */
  let xlsxPromise = null;

  function loadScript(url) {
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = url;
      script.async = true;
      script.onload = () => resolve();
      script.onerror = () => {
        script.remove();
        reject(new Error('script load failed'));
      };
      document.head.appendChild(script);
    });
  }

  function ensureXlsxLibrary() {
    if (window.XLSX) return Promise.resolve(window.XLSX);
    if (!xlsxPromise) {
      xlsxPromise = (async () => {
        for (const url of Cfg.XLSX_LIBRARY_URLS) {
          try {
            await loadScript(url);
            if (window.XLSX) return window.XLSX;
          } catch (err) {
            /* try next source */
          }
        }
        throw new DataSourceError(
          'LIB_MISSING',
          'Could not load the Excel reader library (SheetJS). Check your internet connection, ' +
            'or place xlsx.full.min.js in js/vendor/.'
        );
      })().catch((err) => {
        xlsxPromise = null;
        throw err;
      });
    }
    return xlsxPromise;
  }

  // Read from A1 regardless of where the used range starts; keep blank rows so row numbers stay true.
  function worksheetToRows(XLSX, worksheet) {
    const ref = worksheet['!ref'];
    if (!ref) return [];
    const used = XLSX.utils.decode_range(ref);
    const fromA1 = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: used.e.r, c: used.e.c } });
    return XLSX.utils.sheet_to_json(worksheet, {
      header: 1,
      range: fromA1,
      raw: false,
      defval: '',
      blankrows: true
    });
  }

  async function loadFromFile(file) {
    if (!file) throw new DataSourceError('NO_FILE', 'No file selected.');
    if (!/\.xlsx$/i.test(file.name)) {
      throw new DataSourceError('BAD_FORMAT', 'Invalid file format. Please choose an Excel .xlsx file.');
    }

    const buffer = await file.arrayBuffer();
    const head = new Uint8Array(buffer.slice(0, 2));
    if (head[0] !== 0x50 || head[1] !== 0x4b) {
      // .xlsx files are ZIP containers and always start with "PK".
      throw new DataSourceError('BAD_FORMAT', 'This file is not a valid .xlsx workbook.');
    }

    const XLSX = await ensureXlsxLibrary();

    let workbook;
    try {
      workbook = XLSX.read(buffer, { type: 'array' });
    } catch (err) {
      throw new DataSourceError('BAD_FORMAT', 'The .xlsx file could not be read. It may be corrupted.');
    }

    // Sheet names must match exactly; only Unicode normalisation (NFC/NFD) is tolerated.
    const nameMap = new Map();
    workbook.SheetNames.forEach((name) => {
      const key = normalizeName(name);
      if (!nameMap.has(key)) nameMap.set(key, name);
    });

    const perSheet = {};
    Cfg.VOCAB_SHEETS.forEach((def) => {
      const actualName = nameMap.get(normalizeName(def.sheetName));
      if (actualName === undefined) {
        perSheet[def.key] = { rows: null, error: `Sheet "${def.sheetName}" was not found in the workbook.` };
      } else {
        perSheet[def.key] = { rows: worksheetToRows(XLSX, workbook.Sheets[actualName]), error: null };
      }
    });

    return assembleDataset('xlsx', file.name, perSheet);
  }

  /* ------------------------------------------------------------------ *
   * Google Sheets
   * ------------------------------------------------------------------ */
  function parseSpreadsheetId(rawUrl) {
    const text = String(rawUrl || '').trim();
    if (!text) throw new DataSourceError('BAD_URL', 'Please enter a Google Sheets URL.');

    let url;
    try {
      url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
    } catch (err) {
      throw new DataSourceError('BAD_URL', 'Invalid URL. Paste the full Google Sheets link.');
    }

    if (url.hostname !== 'docs.google.com') {
      throw new DataSourceError('BAD_URL', 'Invalid URL. It must be a docs.google.com Google Sheets link.');
    }
    if (/\/spreadsheets\/d\/e\//.test(url.pathname)) {
      throw new DataSourceError(
        'BAD_URL',
        'This is a "Publish to web" link. Use the normal sharing link (…/spreadsheets/d/<ID>/edit) instead.'
      );
    }
    const match = url.pathname.match(/\/spreadsheets\/d\/([A-Za-z0-9_-]+)/);
    if (!match) {
      throw new DataSourceError('BAD_URL', 'Invalid URL. No spreadsheet ID was found in the link.');
    }
    return match[1];
  }

  // Minimal RFC 4180 CSV parser. Keeps every character of every field.
  function parseCsv(input) {
    let text = String(input);
    if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);

    const rows = [];
    let row = [];
    let field = '';
    let inQuotes = false;

    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (inQuotes) {
        if (ch === '"') {
          if (text[i + 1] === '"') {
            field += '"';
            i++;
          } else {
            inQuotes = false;
          }
        } else {
          field += ch;
        }
      } else if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(field);
        field = '';
      } else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && text[i + 1] === '\n') i++;
        row.push(field);
        rows.push(row);
        row = [];
        field = '';
      } else {
        field += ch;
      }
    }
    if (field !== '' || row.length > 0) {
      row.push(field);
      rows.push(row);
    }
    return rows;
  }

  // Returns { status: 'ok'|'missing'|'denied'|'network'|'timeout', text? }. Never throws.
  async function fetchSheetCsv(spreadsheetId, sheetName, signal) {
    const url =
      `https://docs.google.com/spreadsheets/d/${encodeURIComponent(spreadsheetId)}/gviz/tq` +
      `?tqx=out:csv&headers=0&sheet=${encodeURIComponent(sheetName)}`;
    try {
      const response = await fetch(url, { signal, credentials: 'omit', cache: 'no-store' });
      if (response.status === 400) return { status: 'missing' };
      if ([401, 403, 404].includes(response.status)) return { status: 'denied' };
      if (!response.ok) return { status: 'network' };
      const text = await response.text();
      // A login / error page instead of CSV means the sheet is not publicly readable.
      if (/^\s*<(!doctype|html)\b/i.test(text)) return { status: 'denied' };
      return { status: 'ok', text };
    } catch (err) {
      return { status: err && err.name === 'AbortError' ? 'timeout' : 'network' };
    }
  }

  function fatalErrorFor(status) {
    switch (status) {
      case 'timeout':
        return new DataSourceError('TIMEOUT', 'Google Sheets did not respond in time. Try again.');
      case 'denied':
        return new DataSourceError(
          'NO_ACCESS',
          'Access denied. Share the sheet as "Anyone with the link" → Viewer, then load it again.'
        );
      default:
        return new DataSourceError(
          'NETWORK',
          'Could not reach the sheet. Check your internet connection and make sure it is shared as ' +
            '"Anyone with the link" → Viewer.'
        );
    }
  }

  async function loadFromGoogleSheets(rawUrl) {
    const spreadsheetId = parseSpreadsheetId(rawUrl);
    const defs = Cfg.VOCAB_SHEETS;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), Cfg.FETCH_TIMEOUT_MS);

    let sentinel;
    let results;
    try {
      [sentinel, ...results] = await Promise.all([
        fetchSheetCsv(spreadsheetId, SENTINEL_SHEET_NAME, controller.signal),
        ...defs.map((def) => fetchSheetCsv(spreadsheetId, def.sheetName, controller.signal))
      ]);
    } finally {
      clearTimeout(timer);
    }

    // Every request failed for a reason other than "sheet not found": connection / permission problem.
    const hardFailures = results.filter((r) => r.status !== 'ok' && r.status !== 'missing');
    if (hardFailures.length === results.length) throw fatalErrorFor(hardFailures[0].status);

    // Google may answer an unknown sheet name with the default (first) sheet instead of an error.
    // If several requested sheets return exactly what a non-existent name returns, they cannot be trusted.
    const ambiguous = new Set();
    if (sentinel.status === 'ok') {
      const sameAsDefault = defs.filter((def, i) => results[i].status === 'ok' && results[i].text === sentinel.text);
      if (sameAsDefault.length >= 2) sameAsDefault.forEach((def) => ambiguous.add(def.key));
    }

    const perSheet = {};
    defs.forEach((def, i) => {
      const result = results[i];
      if (ambiguous.has(def.key)) {
        perSheet[def.key] = {
          rows: null,
          error: `Could not confirm that sheet "${def.sheetName}" exists (Google returned its default sheet instead).`
        };
      } else if (result.status === 'ok') {
        perSheet[def.key] = { rows: parseCsv(result.text), error: null };
      } else if (result.status === 'missing') {
        perSheet[def.key] = { rows: null, error: `Sheet "${def.sheetName}" was not found.` };
      } else {
        perSheet[def.key] = { rows: null, error: `Sheet "${def.sheetName}" could not be loaded (${result.status}).` };
      }
    });

    return assembleDataset('gsheet', 'Google Sheets', perSheet);
  }

  /* ------------------------------------------------------------------ *
   * data.txt – hardcoded source file
   * Reads the first non-comment, non-empty line from data.txt located
   * next to index.html. The line is treated as either:
   *   • A Google Sheets URL (starts with http/https and contains docs.google.com)
   *   • A relative path to an .xlsx file
   * ------------------------------------------------------------------ */
  async function loadFromDataFile() {
    let text;
    try {
      const response = await fetch('data.txt', { cache: 'no-store' });
      if (!response.ok) throw new DataSourceError('DATA_FILE', 'Could not read data.txt (' + response.status + ').');
      text = await response.text();
    } catch (err) {
      if (err instanceof DataSourceError) throw err;
      throw new DataSourceError('DATA_FILE', 'Could not fetch data.txt. Make sure it exists next to index.html.');
    }

    // Parse: skip blank lines and lines starting with #
    const line = text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .find((l) => l.length > 0 && !l.startsWith('#'));

    if (!line) {
      throw new DataSourceError(
        'DATA_FILE',
        'data.txt contains no usable entry. Add a Google Sheets URL or an .xlsx path (not starting with #).'
      );
    }

    // Determine source type
    if (/^https?:\/\//i.test(line)) {
      return loadFromGoogleSheets(line);
    }

    // Treat as a relative URL to an .xlsx file
    let fileResponse;
    try {
      fileResponse = await fetch(line, { cache: 'no-store' });
      if (!fileResponse.ok) throw new Error('HTTP ' + fileResponse.status);
    } catch (err) {
      throw new DataSourceError('DATA_FILE', 'Could not load the .xlsx file "' + line + '" listed in data.txt: ' + err.message);
    }

    const buffer = await fileResponse.arrayBuffer();
    const head = new Uint8Array(buffer.slice(0, 2));
    if (head[0] !== 0x50 || head[1] !== 0x4b) {
      throw new DataSourceError('BAD_FORMAT', '"' + line + '" is not a valid .xlsx workbook.');
    }

    const XLSX = await ensureXlsxLibrary();
    let workbook;
    try {
      workbook = XLSX.read(buffer, { type: 'array' });
    } catch (err) {
      throw new DataSourceError('BAD_FORMAT', 'The .xlsx file "' + line + '" could not be read. It may be corrupted.');
    }

    const nameMap = new Map();
    workbook.SheetNames.forEach((name) => {
      const key = normalizeName(name);
      if (!nameMap.has(key)) nameMap.set(key, name);
    });

    const perSheet = {};
    Cfg.VOCAB_SHEETS.forEach((def) => {
      const actualName = nameMap.get(normalizeName(def.sheetName));
      if (actualName === undefined) {
        perSheet[def.key] = { rows: null, error: 'Sheet "' + def.sheetName + '" was not found in the workbook.' };
      } else {
        perSheet[def.key] = { rows: worksheetToRows(XLSX, workbook.Sheets[actualName]), error: null };
      }
    });

    return assembleDataset('xlsx', line, perSheet);
  }

  App.DataSource = { loadFromFile, loadFromGoogleSheets, loadFromDataFile, parseCsv, parseSpreadsheetId, DataSourceError };
})(window.VocabApp);
