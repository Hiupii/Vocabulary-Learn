/*
 * Row validation (REQUIREMENT.md §2.3).
 * Input: raw rows (arrays of cell values), starting at sheet row 1, no header.
 * Output: valid question rows + reported invalid rows. Never changes or infers data.
 *
 * Extended behaviour (hardcoded-data mode):
 *   If a distractor pair is incomplete or missing, the validator tries to fill it
 *   with a randomly chosen row from the same sheet instead of rejecting the row.
 *   The filler is taken from the pool of rows that themselves pass validation.
 *   A warning is recorded each time a filler is used.
 *   Column A/B being empty still rejects the row outright.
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
   * Pick a random integer in [0, n).
   */
  function randInt(n) {
    return Math.floor(Math.random() * n);
  }

  /**
   * Build a simple pool of fully-valid rows (A/B + all three distractor pairs present)
   * from the raw rows, so we can borrow distractors from them.
   * Returns an array of 8-element cell arrays.
   */
  function buildDistractorPool(rawRows, columnCount) {
    const pool = [];
    rawRows.forEach((raw) => {
      const row = Array.isArray(raw) ? raw : [];
      const cells = [];
      for (let c = 0; c < columnCount; c++) {
        const v = row[c];
        cells.push(v === undefined || v === null ? '' : String(v));
      }
      if (cells.every((v) => isBlank(v))) return; // skip fully empty rows
      // Require A, B and all three distractor pairs to be in the pool.
      if (isBlank(cells[0]) || isBlank(cells[1])) return;
      const allPairsOk = DISTRACTOR_PAIRS.every(([jp, vi]) => !isBlank(cells[jp]) && !isBlank(cells[vi]));
      if (allPairsOk) pool.push(cells);
    });
    return pool;
  }

  /**
   * @param {Array<Array<*>>} rawRows  rawRows[0] is sheet row 1.
   * @param {string} sheetKey
   */
  function validateRows(rawRows, sheetKey) {
    const cfg = App.Config;
    const columnCount = cfg.COLUMN_COUNT;
    const result = { nonEmptyRows: 0, validRows: [], invalidRows: [], warnings: [] };

    // Build a pool of fully-valid rows so we can fill missing distractors.
    const pool = buildDistractorPool(rawRows, columnCount);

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

      // A and B are always required; nothing can fix these.
      if (isBlank(cells[0])) problems.push('A (main Japanese vocabulary) is empty');
      if (isBlank(cells[1])) problems.push('B (main Vietnamese meaning) is empty');

      if (hasExtraData && cfg.REJECT_EXTRA_COLUMNS) {
        problems.push('has data beyond column H (exactly eight columns are expected)');
      }

      // Hard problems (A/B missing, extra columns): reject the row entirely.
      if (problems.length > 0) {
        result.invalidRows.push({ rowNumber, problems, reason: problems.join('; ') });
        return;
      }

      // --- Try to fill incomplete distractor pairs from the pool ---
      // Work on a mutable copy so we don't mutate the original data.
      const filledCells = cells.slice();
      let filledAny = false;

      DISTRACTOR_PAIRS.forEach(([jp, vi]) => {
        const hasJp = !isBlank(filledCells[jp]);
        const hasVi = !isBlank(filledCells[vi]);
        if (hasJp && hasVi) return; // pair is fine

        if (pool.length === 0) {
          // No pool available; fall back to recording a hard problem.
          const pair = `${letter(jp)}/${letter(vi)}`;
          problems.push(`distractor pair ${pair} is missing and no pool rows are available to fill it`);
          return;
        }

        // Pick a random row from the pool that is different from the current row
        // (best-effort — if the pool only contains this row, we still use it).
        let donor = pool[randInt(pool.length)];
        // Try a few times to get a different row (avoid self-reference).
        for (let attempt = 0; attempt < 5; attempt++) {
          const candidate = pool[randInt(pool.length)];
          if (candidate[0] !== filledCells[0]) { donor = candidate; break; }
        }

        filledCells[jp] = donor[0]; // Japanese from column A of the donor
        filledCells[vi] = donor[1]; // Vietnamese from column B of the donor
        filledAny = true;

        const pair = `${letter(jp)}/${letter(vi)}`;
        result.warnings.push({
          rowNumber,
          message: `distractor pair ${pair} was missing; filled with a random word from the same sheet (${filledCells[jp]})`
        });
      });

      // If any hard problems remain after fill attempts, reject the row.
      if (problems.length > 0) {
        result.invalidRows.push({ rowNumber, problems, reason: problems.join('; ') });
        return;
      }

      result.validRows.push({ id: `${sheetKey}:${rowNumber}`, sheetKey, rowNumber, cells: filledCells, filledDistractors: filledAny });

      // Warnings only: the row stays a valid question.
      if (hasDuplicates([filledCells[1], filledCells[3], filledCells[5], filledCells[7]])) {
        result.warnings.push({ rowNumber, message: 'two or more Vietnamese answers (B, D, F, H) are identical' });
      }
      if (hasDuplicates([filledCells[0], filledCells[2], filledCells[4], filledCells[6]])) {
        result.warnings.push({ rowNumber, message: 'two or more Japanese values (A, C, E, G) are identical' });
      }
    });

    return result;
  }

  App.SheetValidator = { validateRows };
})(window.VocabApp);
