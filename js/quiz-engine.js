/*
 * Quiz logic. Pure JavaScript: no DOM, no network, no storage.
 * All four choices of a question come from the same row.
 */
(function (App) {
  'use strict';

  // Fisher-Yates shuffle, returns a new array.
  function shuffle(items, rng) {
    const random = rng || Math.random;
    const a = items.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  // "All" = the five vocabulary sheets only ("Ví dụ" is never loaded).
  function collectQuestions(dataset, categoryKey) {
    const cfg = App.Config;
    if (!dataset) return [];
    if (categoryKey === cfg.ALL_CATEGORY.key) {
      return cfg.VOCAB_SHEETS.flatMap((def) => dataset.sheets[def.key].validRows);
    }
    const sheet = dataset.sheets[categoryKey];
    return sheet ? sheet.validRows.slice() : [];
  }

  class QuizSession {
    /**
     * @param {Array} rows          valid rows from the data layer
     * @param {string} directionId  key of Config.DIRECTIONS
     * @param {Function} rng        optional random source (for tests)
     */
    constructor(rows, directionId, rng) {
      const direction = App.Config.DIRECTIONS[directionId || App.Config.DEFAULT_DIRECTION];
      if (!direction || !direction.enabled) throw new Error('Quiz direction is not available.');
      if (!rows || rows.length === 0) throw new Error('No questions available.');

      this.direction = direction;
      this._rows = rows.slice();
      this._rng = rng || Math.random;
      this._queue = [];
      this._round = 0;
      this._positionInRound = 0;
      this._current = null;
      this._answered = false;
      this._stats = { total: 0, correct: 0, incorrect: 0 };
    }

    get round() { return this._round; }
    get positionInRound() { return this._positionInRound; }
    get roundSize() { return this._rows.length; }

    /** Returns the next question; starts a new shuffled round automatically when the last one is used up. */
    nextQuestion() {
      if (this._current && !this._answered) return this._current;

      if (this._queue.length === 0) {
        this._queue = shuffle(this._rows, this._rng);
        this._round += 1;
        this._positionInRound = 0;
      }

      const row = this._queue.pop();
      this._positionInRound += 1;

      const d = this.direction;
      const choices = shuffle(
        [{ text: row.cells[d.answerCol], isCorrect: true }].concat(
          d.distractorCols.map((col) => ({ text: row.cells[col], isCorrect: false }))
        ),
        this._rng
      );

      this._current = {
        id: row.id,
        prompt: row.cells[d.promptCol],
        choices,
        correctIndex: choices.findIndex((c) => c.isCorrect)
      };
      this._answered = false;
      return this._current;
    }

    /** Returns { correct, selectedIndex, correctIndex } or null if the answer is not accepted. */
    submitAnswer(index) {
      if (!this._current || this._answered) return null;
      if (!Number.isInteger(index) || index < 0 || index >= this._current.choices.length) return null;

      this._answered = true;
      const correct = index === this._current.correctIndex;
      this._stats.total += 1;
      if (correct) this._stats.correct += 1;
      else this._stats.incorrect += 1;

      return { correct, selectedIndex: index, correctIndex: this._current.correctIndex };
    }

    getStats() {
      const s = this._stats;
      return {
        total: s.total,
        correct: s.correct,
        incorrect: s.incorrect,
        accuracy: s.total > 0 ? (s.correct / s.total) * 100 : null
      };
    }
  }

  App.QuizEngine = { QuizSession, collectQuestions, shuffle };
})(window.VocabApp);
