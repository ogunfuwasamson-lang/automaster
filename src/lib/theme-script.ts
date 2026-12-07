// the theme key and the script that runs in <head> before the first paint (inlined by app/layout). In its own module,
// with no React, so the middleware can allow it in the script policy by its hash (lib/csp).
export const THEME_KEY = "am-theme";

// the library's French, Spanish, Portuguese and Arabic pages (/fr, /es, /pt, /ar): the document says their language,
// not English, so screen readers use the right voice and browsers don't offer to translate a page that already is
// (review P4). The root layout is shared and static, so this is set here rather than per request; the text direction
// stays on the page's own content (components/library/local), so the English navigation isn't flipped
export const PAGE_LANGS = ["fr", "es", "pt", "ar"] as const;

export const THEME_SCRIPT = `(function(){try{var t=localStorage.getItem("${THEME_KEY}")||"system";var d=t==="dark"||(t==="system"&&matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.dataset.theme=d?"dark":"light";}catch(e){document.documentElement.dataset.theme="light";}try{var m=location.pathname.match(/^\\/(${PAGE_LANGS.join("|")})(\\/|$)/);if(m)document.documentElement.lang=m[1];}catch(e){}})();`;
