/*
 * Row validation (REQUIREMENT.md §2.3).
 * Input: raw rows (arrays of cell values), starting at sheet row 1, no header.
 * Output: valid question rows + reported invalid rows. Never changes or infers data.
 */
(function (App) {
  'use strict';

  // [Japanese column, Vietnamese column] for the three distractor pairs: C/D, E/F, G/H.
  const DISTRACTOR_PAIRS = [[2, 3], [4, 5], [6, 7]];

  const isBlank = (v) => v === undefined || v === null || String(v).trim() === '';
  const letter = (index) => String.fromCharCode(65 + index);

  function hasDuplicates(values) {
    const trimmed = values.map((v) => v.trim());
    return new Set(trimmed).size < trimmed.length;
  }

  /**
   * @param {Array<Array<*>>} rawRows  rawRows[0] is sheet row 1.
   * @param {string} sheetKey
   */
  function validateRows(rawRows, sheetKey) {
    const cfg = App.Config;
    const columnCount = cfg.COLUMN_COUNT;
    const result = { nonEmptyRows: 0, validRows: [], invalidRows: [], warnings: [] };

    rawRows.forEach((raw, index) => {
      const rowNumber = index + 1;
      const row = Array.isArray(raw) ? raw : [];

      // Original text is kept exactly as read (no trimming, no normalising).
      const cells = [];
      for (let c = 0; c < columnCount; c++) {
        const v = row[c];
        cells.push(v === undefined || v === null ? '' : String(v));
      }

      const hasExtraData = row.slice(columnCount).some((v) => !isBlank(v));
      if (cells.every(isBlank) && !hasExtraData) return; // completely empty row: removed

      result.nonEmptyRows++;
      const problems = [];

      if (isBlank(cells[0])) problems.push('A (main Japanese vocabulary) is empty');
      if (isBlank(cells[1])) problems.push('B (main Vietnamese meaning) is empty');

      DISTRACTOR_PAIRS.forEach(([jp, vi]) => {
        const hasJp = !isBlank(cells[jp]);
        const hasVi = !isBlank(cells[vi]);
        if (hasJp && hasVi) return;
        const pair = `${letter(jp)}/${letter(vi)}`;
        if (!hasJp && !hasVi) {
          problems.push(`distractor pair ${pair} is empty (four choices are required)`);
        } else if (!hasVi) {
          problems.push(`${letter(vi)} is empty but ${letter(jp)} has a value (incomplete pair ${pair})`);
        } else {
          problems.push(`${letter(jp)} is empty but ${letter(vi)} has a value (incomplete pair ${pair})`);
        }
      });

      if (hasExtraData && cfg.REJECT_EXTRA_COLUMNS) {
        problems.push('has data beyond column H (exactly eight columns are expected)');
      }

      if (problems.length > 0) {
        result.invalidRows.push({ rowNumber, problems, reason: problems.join('; ') });
        return;
      }

      result.validRows.push({ id: `${sheetKey}:${rowNumber}`, sheetKey, rowNumber, cells });

      // Warnings only: the row stays a valid question.
      if (hasDuplicates([cells[1], cells[3], cells[5], cells[7]])) {
        result.warnings.push({ rowNumber, message: 'two or more Vietnamese answers (B, D, F, H) are identical' });
      }
      if (hasDuplicates([cells[0], cells[2], cells[4], cells[6]])) {
        result.warnings.push({ rowNumber, message: 'two or more Japanese values (A, C, E, G) are identical' });
      }
    });

    return result;
  }

  App.SheetValidator = { validateRows };
})(window.VocabApp);
