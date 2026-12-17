(() => {
  const root = document.documentElement;
  const storageKey = "tpsschool-theme";
  const metaTheme = document.querySelector('meta[name="theme-color"]');

  function readTheme() {
    try {
      return localStorage.getItem(storageKey) === "light" ? "light" : "dark";
    } catch (_) {
      return root.dataset.theme === "light" ? "light" : "dark";
    }
  }

  function applyTheme(theme, persist = false) {
    const nextTheme = theme === "light" ? "light" : "dark";
    root.dataset.theme = nextTheme;
    if (metaTheme) metaTheme.setAttribute("content", nextTheme === "light" ? "#edf4fb" : "#071426");

    document.querySelectorAll("[data-theme-toggle]").forEach(button => {
      const isDark = nextTheme === "dark";
      const icon = button.querySelector(".theme-toggle-icon");
      const label = button.querySelector(".theme-toggle-label");
      if (icon) icon.textContent = isDark ? "☼" : "☾";
      if (label) label.textContent = isDark ? "Light mode" : "Dark mode";
      button.setAttribute("aria-label", isDark ? "Switch to light mode" : "Switch to dark mode");
      button.setAttribute("title", isDark ? "Switch to light mode" : "Switch to dark mode");
      button.setAttribute("aria-pressed", String(!isDark));
    });

    if (persist) {
      try { localStorage.setItem(storageKey, nextTheme); }
      catch (_) {}
    }
  }

  applyTheme(readTheme());
  document.addEventListener("click", event => {
    const button = event.target.closest("[data-theme-toggle]");
    if (!button) return;
    applyTheme(root.dataset.theme === "dark" ? "light" : "dark", true);
  });
  const soundButton = document.getElementById("siteSoundToggle");
  if (soundButton) {
    const siteSound = new Audio("./assets/AUD-20261217-WA0015.mp3");
    siteSound.preload = "none";
    soundButton.addEventListener("click", () => {
      siteSound.pause();
      siteSound.currentTime = 0;
      siteSound.play().catch(() => {});
    });
  }
})();