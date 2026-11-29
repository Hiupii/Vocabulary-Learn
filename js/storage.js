/*
 * Persistent storage (localStorage). Fails silently if storage is unavailable
 * (e.g. private mode), so the app keeps working without persistence.
 */
(function (App) {
  'use strict';

  const KEY = App.Config.STORAGE_KEY_SHEET_URL;

  App.Storage = {
    getSheetUrl() {
      try {
        return window.localStorage.getItem(KEY) || '';
      } catch (err) {
        return '';
      }
    },

    setSheetUrl(url) {
      try {
        window.localStorage.setItem(KEY, url);
        return true;
      } catch (err) {
        return false;
      }
    }
  };
})(window.VocabApp);
