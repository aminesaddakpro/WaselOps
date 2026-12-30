export const THEME_KEY = "waselops-theme";

/** Applied before the first paint so a dark dashboard never flashes white. Public pages stay light. */
export const THEME_SCRIPT = `try{if(localStorage.getItem("${THEME_KEY}")==="dark"&&/^\\/dashboard(\\/|$)/.test(location.pathname))document.documentElement.classList.add("dark")}catch(e){}`;
