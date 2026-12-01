/*
 * Morning (light) / evening (dark) theme, shared by the no-flash init script
 * and the React toggle. A visitor's click is saved under STORAGE_KEY; until
 * then the theme follows the clock: morning 06:00–18:00, evening otherwise.
 */

export type Theme = 'light' | 'dark';

export const STORAGE_KEY = 'rjv-theme';
export const MORNING_START_HOUR = 6;
export const EVENING_START_HOUR = 18;
export const THEME_COLOR: Record<Theme, string> = {
    light: '#0f0d1e',
    dark: '#080c10',
};

// Inlined in <head> (after the theme-color meta) so the theme is set before first paint.
export const themeInitScript = `(function(){var d=document.documentElement,t;try{t=localStorage.getItem('${STORAGE_KEY}')}catch(e){}if(t!=='dark'&&t!=='light'){var h=new Date().getHours();t=(h>=${MORNING_START_HOUR}&&h<${EVENING_START_HOUR})?'light':'dark'}d.setAttribute('data-theme',t);var m=document.querySelector('meta[name="theme-color"]');if(m)m.setAttribute('content',t==='dark'?'${THEME_COLOR.dark}':'${THEME_COLOR.light}')})();`;
