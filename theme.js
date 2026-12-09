(() => {
  const root = document.documentElement;
  const systemTheme = window.matchMedia('(prefers-color-scheme: dark)');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const preferenceKey = 'portfolio-theme';

  try {
    const saved = localStorage.getItem(preferenceKey);
    if (saved === 'light' || saved === 'dark') root.dataset.theme = saved;
  } catch {
    // The theme switch still works when local storage is unavailable.
  }

  document.addEventListener('DOMContentLoaded', () => {
    const button = document.querySelector('.theme-toggle');
    const themeColor = document.querySelector('meta[name="theme-color"]');
    const header = document.querySelector('.site-header');
    const isDark = () => root.dataset.theme ? root.dataset.theme === 'dark' : systemTheme.matches;

    function updateSwitch() {
      const dark = isDark();
      button.setAttribute('aria-pressed', String(dark));
      button.title = dark ? 'Switch to day mode' : 'Switch to night mode';
      themeColor.content = getComputedStyle(header).backgroundColor;
    }

    function applyTheme() {
      root.dataset.theme = isDark() ? 'light' : 'dark';
      updateSwitch();
      try {
        localStorage.setItem(preferenceKey, root.dataset.theme);
      } catch {
        // The selection remains in effect for this page.
      }
    }

    button.addEventListener('click', () => {
      if (reducedMotion.matches || typeof document.startViewTransition !== 'function') {
        applyTheme();
        return;
      }
      const bounds = button.getBoundingClientRect();
      root.style.setProperty('--theme-origin', `${bounds.x + bounds.width / 2}px ${bounds.y + bounds.height / 2}px`);
      document.startViewTransition(applyTheme);
    });

    systemTheme.addEventListener('change', updateSwitch);
    updateSwitch();
    button.hidden = false;
  });
})();
