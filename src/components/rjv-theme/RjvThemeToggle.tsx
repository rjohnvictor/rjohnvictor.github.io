'use client';

import {
    memo,
    useCallback,
    useEffect,
    useState,
    useSyncExternalStore,
} from 'react';
import { RJV_LOGO_SVG } from './rjv-logo-svg';
import {
    EVENING_START_HOUR,
    MORNING_START_HOUR,
    STORAGE_KEY,
    TAB_ICON,
    TAB_ICON_ID,
    THEME_COLOR,
    type Theme,
} from './theme-init';

export type { Theme };

const AUTO_CHECK_MS = 60_000;

export function getRjvTheme(): Theme {
    return document.documentElement.getAttribute('data-theme') === 'light'
        ? 'light'
        : 'dark';
}

function applyTheme(next: Theme) {
    if (getRjvTheme() === next) return;
    document.documentElement.setAttribute('data-theme', next);
    document
        .querySelector('meta[name="theme-color"]')
        ?.setAttribute('content', THEME_COLOR[next]);
    setTabIcon(next);
    window.dispatchEvent(
        new CustomEvent('themechange', { detail: { theme: next } }),
    );
}

/* Point every tab icon link at the theme's logo (see TAB_ICON in
   theme-init): browsers choose among them by size, not just the last */
function setTabIcon(theme: Theme) {
    let link = document.getElementById(TAB_ICON_ID) as HTMLLinkElement | null;
    if (!link) {
        link = document.createElement('link');
        link.id = TAB_ICON_ID;
        link.rel = 'icon';
    }
    if (document.head.lastElementChild !== link) document.head.appendChild(link);
    document
        .querySelectorAll<HTMLLinkElement>('link[rel~="icon"]')
        .forEach((icon) => {
            icon.type = 'image/png';
            icon.href = TAB_ICON[theme];
        });
}

/*
 * Next.js streams its metadata icon links in after the inline init script
 * has run, so keep re-pointing any icon link that arrives later (first load,
 * language switch). Links already on the theme's icon are left alone, so
 * this never reacts to its own changes.
 */
function useThemedTabIcon() {
    useEffect(() => {
        setTabIcon(getRjvTheme());
        const observer = new MutationObserver((mutations) => {
            const themed = TAB_ICON[getRjvTheme()];
            const stale = mutations.some((m) =>
                [...m.addedNodes].some(
                    (n) =>
                        n instanceof HTMLLinkElement &&
                        n.relList.contains('icon') &&
                        n.getAttribute('href') !== themed,
                ),
            );
            if (stale) setTabIcon(getRjvTheme());
        });
        observer.observe(document.head, { childList: true });
        return () => observer.disconnect();
    }, []);
}

/** Set and remember the visitor's choice (stops following the clock). */
export function setRjvTheme(next: Theme) {
    try {
        localStorage.setItem(STORAGE_KEY, next);
    } catch {
        /* storage unavailable: the choice lasts for this page view */
    }
    applyTheme(next);
}

function hasSavedChoice(): boolean {
    try {
        const saved = localStorage.getItem(STORAGE_KEY);
        return saved === 'light' || saved === 'dark';
    } catch {
        return false;
    }
}

function themeForClock(date = new Date()): Theme {
    const h = date.getHours();
    return h >= MORNING_START_HOUR && h < EVENING_START_HOUR ? 'light' : 'dark';
}

function subscribe(onChange: () => void) {
    window.addEventListener('themechange', onChange);
    return () => window.removeEventListener('themechange', onChange);
}

/** The current theme; components re-render when it changes. */
export function useRjvTheme(): Theme {
    // The server can't know the visitor's clock or saved choice; evening is
    // the site's base look, and React re-reads the real value after hydration.
    return useSyncExternalStore(subscribe, getRjvTheme, () => 'dark');
}

/** Until the visitor picks a theme, switch at 06:00 and 18:00 while the page is open. */
function useClockTheme() {
    useEffect(() => {
        const sync = () => {
            if (!hasSavedChoice()) applyTheme(themeForClock());
        };
        const id = window.setInterval(sync, AUTO_CHECK_MS);
        document.addEventListener('visibilitychange', sync);
        return () => {
            window.clearInterval(id);
            document.removeEventListener('visibilitychange', sync);
        };
    }, []);
}

const REVEAL_MS = 650;

/*
 * Switch with a sunrise/sunset reveal: the new theme spreads in a circle
 * from the logo. Falls back to the plain colour fade without the View
 * Transitions API, and to an instant switch for reduced motion.
 */
function switchThemeWithReveal(next: Theme, origin: { x: number; y: number }) {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce || typeof document.startViewTransition !== 'function') {
        setRjvTheme(next);
        return;
    }
    const root = document.documentElement;
    const { x, y } = origin;
    const radius = Math.hypot(
        Math.max(x, window.innerWidth - x),
        Math.max(y, window.innerHeight - y),
    );
    root.classList.add('theme-revealing');
    const transition = document.startViewTransition(() => setRjvTheme(next));
    transition.ready
        .then(() => {
            root.animate(
                {
                    clipPath: [
                        `circle(0px at ${x}px ${y}px)`,
                        `circle(${radius}px at ${x}px ${y}px)`,
                    ],
                },
                {
                    duration: REVEAL_MS,
                    // Ease-out: visibly moving from the first frame
                    easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
                    pseudoElement: '::view-transition-new(root)',
                },
            );
        })
        .catch(() => {
            /* transition skipped: the theme is already applied */
        });
    transition.finished.finally(() => root.classList.remove('theme-revealing'));
}

/*
 * The logo drawing, mounted once and never re-rendered. Its sun, moon and sky
 * move by CSS transitions as data-theme changes; if React re-applied the
 * markup (it did, on every render of the toggle), the animating SVG would be
 * swapped for a fresh copy already at its end position, and the sun would
 * jump instead of travel.
 */
const LOGO_HTML = { __html: RJV_LOGO_SVG };
const LogoArt = memo(function LogoArt() {
    return (
        <span
            aria-hidden="true"
            style={{ display: 'block', lineHeight: 0 }}
            dangerouslySetInnerHTML={LOGO_HTML}
        />
    );
});

const HINT_SEEN_KEY = 'rjv-theme-hint-seen';
const HINT_DELAY_MS = 1500;
const HINT_SHOW_MS = 9000;

export interface ThemeHintText {
    toMorning: string;
    toEvening: string;
    dismiss: string;
}

function hintAlreadyHandled(): boolean {
    try {
        return localStorage.getItem(HINT_SEEN_KEY) === '1' || hasSavedChoice();
    } catch {
        return true;
    }
}

function rememberHintSeen() {
    try {
        localStorage.setItem(HINT_SEEN_KEY, '1');
    } catch {
        /* storage unavailable: the hint may show again next visit */
    }
}

/*
 * First visit only: a pulse around the logo and a small bubble saying the
 * logo switches the theme. Gone once the visitor uses it, dismisses it, or
 * after a few seconds; never shown to someone who already chose a theme.
 */
function useFirstVisitHint(enabled: boolean) {
    const [show, setShow] = useState(false);
    useEffect(() => {
        if (!enabled || hintAlreadyHandled()) return;
        const showId = window.setTimeout(() => setShow(true), HINT_DELAY_MS);
        const hideId = window.setTimeout(() => {
            setShow(false);
            rememberHintSeen();
        }, HINT_DELAY_MS + HINT_SHOW_MS);
        return () => {
            window.clearTimeout(showId);
            window.clearTimeout(hideId);
        };
    }, [enabled]);
    const dismiss = useCallback(() => {
        setShow(false);
        rememberHintSeen();
    }, []);
    return { show, dismiss };
}

/** The RJV logo, acting as the morning/evening switch. */
export function RjvThemeToggle({
    className,
    hint,
}: {
    className?: string;
    /** First-visit hint text (localised); no hint without it */
    hint?: ThemeHintText;
}) {
    const theme = useRjvTheme();
    const [switching, setSwitching] = useState(false);
    const firstVisit = useFirstVisitHint(Boolean(hint));
    useClockTheme();
    useThemedTabIcon();

    const toggle = useCallback(
        (event: React.MouseEvent<HTMLButtonElement>) => {
            const rect = event.currentTarget.getBoundingClientRect();
            switchThemeWithReveal(getRjvTheme() === 'dark' ? 'light' : 'dark', {
                x: rect.left + rect.width / 2,
                y: rect.top + rect.height / 2,
            });
            firstVisit.dismiss();
            setSwitching(true);
            window.setTimeout(() => setSwitching(false), 1000);
        },
        [firstVisit],
    );

    const next = theme === 'dark' ? 'morning' : 'evening';
    const showHint = Boolean(hint) && firstVisit.show;
    return (
        <span className="logo-toggle-wrap">
            <button
                type="button"
                role="switch"
                aria-checked={theme === 'dark'}
                aria-label={`Switch to ${next} theme`}
                title={`Switch to ${next} theme`}
                aria-describedby={showHint ? 'rjv-theme-hint' : undefined}
                className={`logo-toggle${switching ? ' switching' : ''}${showHint ? ' hinting' : ''}${className ? ` ${className}` : ''}`}
                onClick={toggle}
            >
                <LogoArt />
            </button>
            {showHint && hint && (
                <span id="rjv-theme-hint" className="logo-hint" role="status">
                    <span className="logo-hint-text">
                        {theme === 'dark' ? hint.toMorning : hint.toEvening}
                    </span>
                    <button
                        type="button"
                        className="logo-hint-close"
                        aria-label={hint.dismiss}
                        onClick={firstVisit.dismiss}
                    >
                        ×
                    </button>
                </span>
            )}
        </span>
    );
}
