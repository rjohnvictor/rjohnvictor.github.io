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
    window.dispatchEvent(
        new CustomEvent('themechange', { detail: { theme: next } }),
    );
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

/** The RJV logo, acting as the morning/evening switch. */
export function RjvThemeToggle({ className }: { className?: string }) {
    const theme = useRjvTheme();
    const [switching, setSwitching] = useState(false);
    useClockTheme();

    const toggle = useCallback((event: React.MouseEvent<HTMLButtonElement>) => {
        const rect = event.currentTarget.getBoundingClientRect();
        switchThemeWithReveal(getRjvTheme() === 'dark' ? 'light' : 'dark', {
            x: rect.left + rect.width / 2,
            y: rect.top + rect.height / 2,
        });
        setSwitching(true);
        window.setTimeout(() => setSwitching(false), 1000);
    }, []);

    const next = theme === 'dark' ? 'morning' : 'evening';
    return (
        <button
            type="button"
            role="switch"
            aria-checked={theme === 'dark'}
            aria-label={`Switch to ${next} theme`}
            title={`Switch to ${next} theme`}
            className={`logo-toggle${switching ? ' switching' : ''}${className ? ` ${className}` : ''}`}
            onClick={toggle}
        >
            <LogoArt />
        </button>
    );
}
