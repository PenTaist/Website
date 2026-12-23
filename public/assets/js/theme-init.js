(() => {
  const root = document.documentElement;
  let theme = 'dark';
  try {
    theme = localStorage.getItem('theme') === 'light' ? 'light' : 'dark';
  } catch {}
  root.dataset.theme = theme;
  root.classList.add('js');
})();
