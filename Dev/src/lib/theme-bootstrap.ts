// Shared by the server layout (inline <script>) and the client ThemeProvider.
// No 'use client' here on purpose: server components must receive the plain string.

export const THEME_STORAGE_KEY = 'fcc-theme';

/**
 * Inline bootstrap run before hydration (see app/layout.tsx) so the first paint already has the
 * right colour scheme. Reads localStorage only; the database copy is a fallback fetched later.
 */
export const THEME_BOOTSTRAP_SCRIPT = `(function(){try{var t=localStorage.getItem('${THEME_STORAGE_KEY}');if(t!=='light'&&t!=='dark'){t='dark';}document.documentElement.setAttribute('data-theme',t);document.documentElement.style.colorScheme=t;}catch(e){document.documentElement.setAttribute('data-theme','dark');}})();`;
