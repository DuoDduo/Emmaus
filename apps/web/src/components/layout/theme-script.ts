/** localStorage key for the member's light/dark choice. */
export const THEME_STORAGE_KEY = "emmaus-theme";

/**
 * Inline script for <head>. It applies the saved theme before the page paints,
 * so a dark-mode member never sees a flash of the light theme.
 */
export const themeScript = [
  "try{",
  `var t=localStorage.getItem("${THEME_STORAGE_KEY}");`,
  "if(t)document.documentElement.dataset.theme=t",
  "}catch(e){}",
].join("");
