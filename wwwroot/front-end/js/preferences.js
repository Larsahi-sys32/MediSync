/* ========================================
   ACCESSIBILITY PREFERENCES
   Text size, dark mode, reduce animations.
   Saved in localStorage and applied on load.
   Include this file on every page so the
   choice carries across the whole app.
======================================== */

(function () {
  const KEY = "medisync-preferences";
  const defaults = { fontSize: "medium", dark: false, reduceMotion: false };

  function load() {
    try {
      return Object.assign({}, defaults, JSON.parse(localStorage.getItem(KEY)));
    } catch (error) {
      return Object.assign({}, defaults);
    }
  }

  function save(prefs) {
    try {
      localStorage.setItem(KEY, JSON.stringify(prefs));
    } catch (error) { /* storage unavailable */ }
  }

  function apply(prefs) {
    document.documentElement.dataset.fontSize = prefs.fontSize;
    document.documentElement.dataset.reduceMotion = String(prefs.reduceMotion);
    // global.css nests .dark inside :root, so it must sit on a descendant
    document.body.classList.toggle("dark", prefs.dark);
  }

  const prefs = load();

  document.addEventListener("DOMContentLoaded", () => {
    apply(prefs);

    const sizeRadios = document.querySelectorAll('input[name="three-way"]');
    const darkToggle = document.querySelector('input[aria-label="Dark Mode"]');
    const motionToggle = document.querySelector('input[aria-label="Reduce Animations"]');

    sizeRadios.forEach(radio => {
      radio.checked = radio.value === prefs.fontSize;
      radio.addEventListener("change", () => {
        if (!radio.checked) return;
        prefs.fontSize = radio.value;
        save(prefs);
        apply(prefs);
      });
    });

    if (darkToggle) {
      darkToggle.checked = prefs.dark;
      darkToggle.addEventListener("change", () => {
        prefs.dark = darkToggle.checked;
        save(prefs);
        apply(prefs);
      });
    }

    if (motionToggle) {
      motionToggle.checked = prefs.reduceMotion;
      motionToggle.addEventListener("change", () => {
        prefs.reduceMotion = motionToggle.checked;
        save(prefs);
        apply(prefs);
      });
    }
  });
})();
