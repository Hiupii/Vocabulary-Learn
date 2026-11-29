/*
 * UI layer. Only DOM work lives here: no data parsing, no quiz rules.
 * All text from the workbook is written with textContent (never innerHTML).
 */
(function (App) {
  'use strict';

  const Cfg = App.Config;
  const els = {};
  let handlers = {};

  const STAT_FIELDS = [
    { field: 'total', label: 'Total answers' },
    { field: 'correct', label: 'Correct answers' },
    { field: 'incorrect', label: 'Incorrect answers' },
    { field: 'accuracy', label: 'Accuracy' }
  ];

  const CHOICE_KEYS = ['A', 'B', 'C', 'D'];

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  /* ---------- statistics ---------- */
  function buildStats(container) {
    container.replaceChildren();
    STAT_FIELDS.forEach(({ field, label }) => {
      const box = el('div', 'stat');
      box.appendChild(el('span', 'stat-label', label));
      const value = el('span', 'stat-value', '0');
      value.dataset.field = field;
      box.appendChild(value);
      container.appendChild(box);
    });
  }

  function formatAccuracy(accuracy) {
    if (accuracy === null || accuracy === undefined) return '—';
    return `${accuracy.toFixed(1).replace(/\.0$/, '')}%`;
  }

  function renderStats(container, stats) {
    STAT_FIELDS.forEach(({ field }) => {
      const node = container.querySelector(`[data-field="${field}"]`);
      node.textContent = field === 'accuracy' ? formatAccuracy(stats.accuracy) : String(stats[field]);
    });
  }

  /* ---------- categories ---------- */
  function buildCategories() {
    const options = Cfg.VOCAB_SHEETS.map((d) => ({ key: d.key, label: d.label })).concat([Cfg.ALL_CATEGORY]);
    els.categories.replaceChildren();
    options.forEach((option) => {
      const label = el('label', 'pill');
      const input = document.createElement('input');
      input.type = 'radio';
      input.name = 'category';
      input.value = option.key;
      input.disabled = true;
      label.appendChild(input);
      label.appendChild(el('span', null, option.label));
      els.categories.appendChild(label);
    });
  }

  /* ---------- public API ---------- */
  const UI = {
    init(h) {
      handlers = h;
      [
        'screen-main', 'screen-quiz', 'screen-result', 'url-form', 'sheet-url', 'btn-load-url', 'file-xlsx',
        'status', 'counts', 'issues', 'issues-summary', 'issues-list', 'categories', 'btn-start',
        'btn-exit', 'round-info', 'live-stats', 'prompt', 'choices', 'feedback', 'feedback-text',
        'btn-continue', 'final-stats', 'btn-back', 'dlg-exit', 'btn-exit-cancel', 'btn-exit-confirm'
      ].forEach((id) => { els[id] = document.getElementById(id); });

      buildStats(els['live-stats']);
      buildStats(els['final-stats']);
      buildCategories();

      els['url-form'].addEventListener('submit', (e) => {
        e.preventDefault();
        handlers.onLoadUrl(els['sheet-url'].value);
      });
      els['file-xlsx'].addEventListener('change', () => {
        const file = els['file-xlsx'].files[0];
        if (!file) return;
        handlers.onFile(file);
        els['file-xlsx'].value = ''; // allows choosing the same file again to reload it
      });
      els.categories.addEventListener('change', (e) => {
        if (e.target && e.target.name === 'category') handlers.onCategoryChange(e.target.value);
      });
      els['btn-start'].addEventListener('click', () => handlers.onStart());
      els.choices.addEventListener('click', (e) => {
        const button = e.target.closest('.choice');
        if (!button || button.disabled) return;
        handlers.onChoice(Number(button.dataset.index));
      });
      els['btn-continue'].addEventListener('click', () => handlers.onContinue());
      els['btn-exit'].addEventListener('click', () => handlers.onExit());
      els['btn-exit-cancel'].addEventListener('click', () => handlers.onExitCancel());
      els['btn-exit-confirm'].addEventListener('click', () => handlers.onExitConfirm());
      els['btn-back'].addEventListener('click', () => handlers.onBack());
    },

    showScreen(name) {
      els['screen-main'].hidden = name !== 'main';
      els['screen-quiz'].hidden = name !== 'quiz';
      els['screen-result'].hidden = name !== 'result';
      window.scrollTo(0, 0);
    },

    /* ----- main screen ----- */
    getUrlInput() { return els['sheet-url'].value; },
    setUrlInput(value) { els['sheet-url'].value = value; },

    setStatus(state, message) {
      els.status.dataset.state = state;
      els.status.textContent = message;
    },

    setBusy(isBusy) {
      els['btn-load-url'].disabled = isBusy;
      els['file-xlsx'].disabled = isBusy;
      els['sheet-url'].disabled = isBusy;
      els.status.setAttribute('aria-busy', String(isBusy));
    },

    renderCounts(dataset) {
      els.counts.replaceChildren();
      Cfg.VOCAB_SHEETS.forEach((def) => {
        const li = el('li', 'count-item');
        li.appendChild(el('span', 'count-label', def.label));
        li.appendChild(el('span', 'count-sheet', def.sheetName));

        const sheet = dataset ? dataset.sheets[def.key] : null;
        const notes = [];
        let value = '—';
        if (sheet) {
          value = String(sheet.validRows.length);
          if (!sheet.loaded) notes.push('not loaded');
          if (sheet.invalidRows.length > 0) notes.push(`${sheet.invalidRows.length} invalid row(s)`);
          if (sheet.loaded && sheet.error) notes.push(sheet.error.toLowerCase().replace(/\.$/, ''));
        }
        li.appendChild(el('span', 'count-note', notes.join(' · ')));
        li.appendChild(el('span', 'count-value', value));
        els.counts.appendChild(li);
      });
    },

    renderIssues(dataset) {
      const items = [];
      let errors = 0;
      let warnings = 0;

      if (dataset) {
        Cfg.VOCAB_SHEETS.forEach((def) => {
          const sheet = dataset.sheets[def.key];
          if (sheet.error) {
            errors++;
            items.push({ kind: 'error', text: `[${sheet.sheetName}] ${sheet.error}` });
          }
          sheet.invalidRows.forEach((row) => {
            errors++;
            items.push({ kind: 'error', text: `[${sheet.sheetName}] Row ${row.rowNumber}: ${row.reason}` });
          });
          sheet.warnings.forEach((w) => {
            warnings++;
            items.push({ kind: 'warning', text: `[${sheet.sheetName}] Row ${w.rowNumber}: ${w.message}` });
          });
        });
      }

      els.issues.hidden = items.length === 0;
      els['issues-list'].replaceChildren();
      if (items.length === 0) return;

      const parts = [];
      if (errors) parts.push(`${errors} error${errors === 1 ? '' : 's'}`);
      if (warnings) parts.push(`${warnings} warning${warnings === 1 ? '' : 's'}`);
      els['issues-summary'].textContent = `Data issues: ${parts.join(', ')}`;

      items.slice(0, Cfg.MAX_ISSUES_SHOWN).forEach((item) => {
        els['issues-list'].appendChild(el('li', item.kind === 'error' ? 'is-error' : 'is-warning', item.text));
      });
      if (items.length > Cfg.MAX_ISSUES_SHOWN) {
        els['issues-list'].appendChild(el('li', null, `…and ${items.length - Cfg.MAX_ISSUES_SHOWN} more.`));
      }
    },

    updateCategories(counts, hasData, selected) {
      els.categories.querySelectorAll('input[name="category"]').forEach((input) => {
        const available = hasData && (counts[input.value] || 0) > 0;
        input.disabled = !available;
        input.checked = available && selected === input.value;
      });
    },

    setStartEnabled(enabled) { els['btn-start'].disabled = !enabled; },

    /* ----- quiz screen ----- */
    renderQuestion(question, info) {
      els.prompt.textContent = question.prompt;
      els.prompt.lang = info.promptLang;

      els.choices.replaceChildren();
      question.choices.forEach((choice, index) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'choice';
        button.dataset.index = String(index);
        button.appendChild(el('span', 'choice-key', CHOICE_KEYS[index]));
        const text = el('span', 'choice-text', choice.text);
        text.lang = info.answerLang;
        button.appendChild(text);
        els.choices.appendChild(button);
      });

      els['round-info'].textContent = `Round ${info.round} · ${info.position}/${info.total}`;
      els.feedback.hidden = true;
      els['feedback-text'].textContent = '';
      els['feedback-text'].removeAttribute('data-result');

      const first = els.choices.firstElementChild;
      if (first) first.focus({ preventScroll: true });
    },

    showAnswerResult(result) {
      const buttons = Array.from(els.choices.children);
      buttons.forEach((b) => { b.disabled = true; });
      buttons[result.correctIndex].classList.add('is-correct');
      if (!result.correct) buttons[result.selectedIndex].classList.add('is-incorrect');

      els['feedback-text'].textContent = result.correct ? 'CORRECT' : 'INCORRECT';
      els['feedback-text'].dataset.result = result.correct ? 'correct' : 'incorrect';
      els.feedback.hidden = false;
      els['btn-continue'].focus();
    },

    renderLiveStats(stats) { renderStats(els['live-stats'], stats); },
    renderFinalStats(stats) { renderStats(els['final-stats'], stats); },

    openExitDialog() {
      const dialog = els['dlg-exit'];
      if (typeof dialog.showModal === 'function') dialog.showModal();
      else dialog.setAttribute('open', '');
    },

    closeExitDialog() {
      const dialog = els['dlg-exit'];
      if (typeof dialog.close === 'function') dialog.close();
      else dialog.removeAttribute('open');
    }
  };

  App.UI = UI;
})(window.VocabApp);
