// Colour themes. Admin Settings mein chunta hai, website aur dashboard dono par lagta hai.
(function () {
  const THEMES = {
    royal:   { name: 'Royal Navy',   bg: '#070b16', bg2: '#0b1120', surface: '#0f172a', surface2: '#16203a', line: '#1c2742', line2: '#2a3a5e', text: '#eceef4', text2: '#b4b9c8', muted: '#838a9d', accent: '#e0b45c', accent2: '#f1cc82', ink: '#1a1305' },
    gold:    { name: 'Black & Gold', bg: '#0b0c0e', bg2: '#101114', surface: '#15161a', surface2: '#1c1d22', line: '#25272d', line2: '#33353d', text: '#ececee', text2: '#b6b7be', muted: '#868791', accent: '#c9a45e', accent2: '#dcbb7a', ink: '#17130a' },
    emerald: { name: 'Emerald',      bg: '#060f0c', bg2: '#0a1612', surface: '#0e1d18', surface2: '#14281f', line: '#1b3329', line2: '#27493b', text: '#ebf2ef', text2: '#b3c4bc', muted: '#7f948b', accent: '#3fd49a', accent2: '#7be8bc', ink: '#04150e' },
    ocean:   { name: 'Ocean Blue',   bg: '#060d14', bg2: '#0a1520', surface: '#0e1c2b', surface2: '#142840', line: '#1a3350', line2: '#264a73', text: '#ebf1f8', text2: '#b3c2d4', muted: '#7f93aa', accent: '#4aa8ff', accent2: '#8ac7ff', ink: '#04101c' },
    crimson: { name: 'Crimson',      bg: '#0f0809', bg2: '#160c0e', surface: '#1d1013', surface2: '#291619', line: '#35191e', line2: '#4f262d', text: '#f5ecec', text2: '#c9b3b5', muted: '#9a8083', accent: '#ef5b5b', accent2: '#ff8e8e', ink: '#1a0505' },
    violet:  { name: 'Violet',       bg: '#0b0813', bg2: '#110c1d', surface: '#171027', surface2: '#211738', line: '#2a1d47', line2: '#3d2b66', text: '#efecf7', text2: '#bcb4d2', muted: '#8a81a6', accent: '#a98bff', accent2: '#c8b4ff', ink: '#0e0722' },
    rose:    { name: 'Rose',         bg: '#12080e', bg2: '#190c14', surface: '#210f1b', surface2: '#2e1526', line: '#3a1a31', line2: '#552849', text: '#f6ecf1', text2: '#cdb3c3', muted: '#9c8092', accent: '#f472b6', accent2: '#f9a8d4', ink: '#1c0612' },
  };
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)).join(',');
  function apply(name) {
    const key = THEMES[name] ? name : 'royal', t = THEMES[key], s = document.documentElement.style;
    const map = { '--bg': t.bg, '--bg-2': t.bg2, '--surface': t.surface, '--surface-2': t.surface2, '--line': t.line, '--line-2': t.line2, '--text': t.text, '--text-2': t.text2, '--muted': t.muted, '--accent': t.accent, '--accent-2': t.accent2, '--accent-ink': t.ink, '--accent-rgb': rgb(t.accent) };
    for (const k in map) s.setProperty(k, map[k]);
    try { localStorage.setItem('salon_theme', key); } catch (e) {}
    const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = t.bg;
    return key;
  }
  let saved = null; try { saved = localStorage.getItem('salon_theme'); } catch (e) {}
  apply(saved);                      // pichhli baar wala colour turant, jhalak na aaye
  window.SalonTheme = { THEMES, apply };
})();
