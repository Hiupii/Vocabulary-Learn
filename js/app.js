/*
 * Controller: connects the data layer, quiz logic and UI.
 * The loaded dataset is cached in memory and is not reloaded between questions.
 */
(function (App) {
  'use strict';

  const Cfg = App.Config;
  const UI = App.UI;
  const DS = App.DataSource;
  const Engine = App.QuizEngine;
  const Store = App.Storage;

  const state = {
    dataset: null,
    category: null,
    session: null,
    loading: false
  };

  /* ---------- helpers ---------- */
  function computeCounts(dataset) {
    const counts = {};
    let total = 0;
    Cfg.VOCAB_SHEETS.forEach((def) => {
      const n = dataset ? dataset.sheets[def.key].validRows.length : 0;
      counts[def.key] = n;
      total += n;
    });
    counts[Cfg.ALL_CATEGORY.key] = total;
    return counts;
  }

  function canStart(counts) {
    return !!state.dataset && counts[Cfg.ALL_CATEGORY.key] > 0 && !!state.category && counts[state.category] > 0;
  }

  function refreshMain() {
    const counts = computeCounts(state.dataset);
    if (state.category && counts[state.category] === 0) state.category = null;

    UI.renderCounts(state.dataset);
    UI.renderIssues(state.dataset);
    UI.updateCategories(counts, !!state.dataset, state.category);
    UI.setStartEnabled(!state.loading && canStart(counts));
  }

  function reportStatus(dataset, counts) {
    const sheets = Object.values(dataset.sheets);
    const total = counts[Cfg.ALL_CATEGORY.key];
    const sheetsWithQuestions = sheets.filter((s) => s.validRows.length > 0).length;
    const hasProblems = sheets.some((s) => s.error || s.invalidRows.length > 0);

    if (total === 0) {
      UI.setStatus('error', `Loaded "${dataset.sourceLabel}", but no valid vocabulary rows were found. See the data issues below.`);
    } else if (hasProblems) {
      UI.setStatus(
        'warning',
        `Connected to ${dataset.sourceLabel}. ${total} valid questions from ${sheetsWithQuestions} of ` +
          `${sheets.length} vocabulary sheets. Some data was skipped; see the data issues below.`
      );
    } else {
      UI.setStatus('success', `Connected to ${dataset.sourceLabel}. ${total} valid questions from ${sheets.length} vocabulary sheets.`);
    }
  }

  async function loadData(loader, options) {
    if (state.loading) return;
    state.loading = true;
    UI.setBusy(true);
    UI.setStatus('loading', 'Loading data…');
    refreshMain();

    try {
      const dataset = await loader();
      state.dataset = dataset;
      const counts = computeCounts(dataset);
      reportStatus(dataset, counts);
      // Remember the Google Sheets URL only after a successful load with usable data.
      if (options && options.rememberUrl && counts[Cfg.ALL_CATEGORY.key] > 0) {
        Store.setSheetUrl(options.rememberUrl);
      }
    } catch (err) {
      state.dataset = null;
      const message = err instanceof DS.DataSourceError ? err.message : `Unexpected error: ${err && err.message}`;
      UI.setStatus('error', message);
    } finally {
      state.loading = false;
      UI.setBusy(false);
      refreshMain();
    }
  }

  /* ---------- quiz flow ---------- */
  function showNextQuestion() {
    const session = state.session;
    const question = session.nextQuestion();
    UI.renderQuestion(question, {
      round: session.round,
      position: session.positionInRound,
      total: session.roundSize,
      promptLang: session.direction.promptLang,
      answerLang: session.direction.answerLang
    });
    UI.renderLiveStats(session.getStats());
  }

  function startQuiz() {
    const counts = computeCounts(state.dataset);
    if (!canStart(counts)) return;

    const rows = Engine.collectQuestions(state.dataset, state.category);
    state.session = new Engine.QuizSession(rows, Cfg.DEFAULT_DIRECTION);
    UI.showScreen('quiz');
    showNextQuestion();
  }

  function init() {
    UI.init({
      onLoadUrl(url) {
        const trimmed = url.trim();
        loadData(() => DS.loadFromGoogleSheets(trimmed), { rememberUrl: trimmed });
      },
      onFile(file) {
        loadData(() => DS.loadFromFile(file));
      },
      onCategoryChange(key) {
        state.category = key;
        refreshMain();
      },
      onStart: startQuiz,
      onChoice(index) {
        if (!state.session) return;
        const result = state.session.submitAnswer(index);
        if (!result) return;
        UI.showAnswerResult(result);
        UI.renderLiveStats(state.session.getStats());
      },
      onContinue() {
        if (state.session) showNextQuestion();
      },
      onExit() {
        UI.openExitDialog();
      },
      onExitCancel() {
        UI.closeExitDialog();
      },
      onExitConfirm() {
        UI.closeExitDialog();
        if (state.session) UI.renderFinalStats(state.session.getStats());
        state.session = null;
        UI.showScreen('result');
      },
      onBack() {
        UI.showScreen('main');
        refreshMain();
      }
    });

    UI.setStatus('idle', 'Not connected. Enter a Google Sheets URL or choose an .xlsx file.');
    refreshMain();

    // Reuse the saved Google Sheets URL so it does not have to be typed again.
    const saved = Store.getSheetUrl();
    if (saved) {
      UI.setUrlInput(saved);
      loadData(() => DS.loadFromGoogleSheets(saved), { rememberUrl: saved });
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})(window.VocabApp);
