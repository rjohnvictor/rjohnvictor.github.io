/*
 * Morning (light) / evening (dark) theme, shared by the no-flash init script
 * and the React toggle. A visitor's click is saved under STORAGE_KEY; until
 * then the theme follows the clock: morning 06:00–18:00, evening otherwise.
 */

export type Theme = 'light' | 'dark';

export const STORAGE_KEY = 'rjv-theme';
export const MORNING_START_HOUR = 6;
export const EVENING_START_HOUR = 18;
// Tab icon per theme: the sun logo by morning, the crescent moon by night.
// Browsers pick among all icon links by their sizes (not just the last), so
// every icon link is pointed at the theme's logo, plus our own link last.
// (apple-touch-icon is a different rel and keeps the static icon.)
export const TAB_ICON_ID = 'rjv-tab-icon';
export const TAB_ICON: Record<Theme, string> = {
    light: '/theme-icons/rjv-tab-day.png',
    dark: '/theme-icons/rjv-tab-night.png',
};

export const THEME_COLOR: Record<Theme, string> = {
    light: '#0f0d1e',
    dark: '#080c10',
};

// Inlined in <head> (after the theme-color meta) so the theme is set before first paint.
export const themeInitScript = `(function(){var d=document.documentElement,t;try{t=localStorage.getItem('${STORAGE_KEY}')}catch(e){}if(t!=='dark'&&t!=='light'){var h=new Date().getHours();t=(h>=${MORNING_START_HOUR}&&h<${EVENING_START_HOUR})?'light':'dark'}d.setAttribute('data-theme',t);var m=document.querySelector('meta[name="theme-color"]');if(m)m.setAttribute('content',t==='dark'?'${THEME_COLOR.dark}':'${THEME_COLOR.light}');var setIcon=function(){var h=t==='dark'?'${TAB_ICON.dark}':'${TAB_ICON.light}';var l=document.getElementById('${TAB_ICON_ID}');if(!l){l=document.createElement('link');l.id='${TAB_ICON_ID}';l.rel='icon';}document.head.appendChild(l);document.querySelectorAll('link[rel~="icon"]').forEach(function(x){x.type='image/png';x.href=h})};if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',setIcon);else setIcon()})();`;
