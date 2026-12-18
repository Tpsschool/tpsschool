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
    const soundFiles = [
      "./assets/AUD-20261217-WA0015.mp3",
      "./assets/" + encodeURIComponent("vidssave.com Manjil ko bhula kar jiya to kya jiya sasta motivational speech 128KBPS.mp3"),
      "./assets/" + encodeURIComponent("vidssave.com Jo Pani se Nahata hai woh libaas badalata hai #ytshorts #shorts #motivation #technodm 256KBPS.mp3")
    ];
    const sounds = soundFiles.map(src => {
      const audio = new Audio(src);
      audio.preload = "none";
      return audio;
    });
    let nextSoundIndex = 0;
    let activeSound = null;

    sounds[1].addEventListener("timeupdate", () => {
      if (sounds[1].currentTime >= 18) {
        sounds[1].pause();
        sounds[1].currentTime = 0;
      }
    });

    soundButton.addEventListener("click", () => {
      if (activeSound) {
        activeSound.pause();
        activeSound.currentTime = 0;
      }
      activeSound = sounds[nextSoundIndex];
      nextSoundIndex = (nextSoundIndex + 1) % sounds.length;
      activeSound.currentTime = 0;
      activeSound.play().catch(() => {});
    });
  }
})();