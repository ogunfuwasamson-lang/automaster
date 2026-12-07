// the theme key and the script that sets light or dark before the first paint (inlined in <head> by app/layout). In
// its own module, with no React, so the middleware can allow it in the script policy by its hash (lib/csp)
export const THEME_KEY = "am-theme";

export const THEME_SCRIPT = `(function(){try{var t=localStorage.getItem("${THEME_KEY}")||"system";var d=t==="dark"||(t==="system"&&matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.dataset.theme=d?"dark":"light";}catch(e){document.documentElement.dataset.theme="light";}})();`;
