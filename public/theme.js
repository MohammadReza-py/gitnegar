(function () {
  try {
    var saved = localStorage.getItem('gitnegar.theme');
    if (saved === 'light' || saved === 'dark') {
      document.documentElement.dataset.theme = saved;
    }
  } catch (error) {
    /* storage unavailable */
  }
})();
