'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import type { Dictionary } from '@/types/dictionary';
import styles from './ShowMore.module.css';

/*
 * Two ways to keep a long list short. Both return `pageKey` and
 * `animationClass`: put the key on the list and add the class, so the list
 * eases in each time its contents change.
 */

/** Collapse: the first `limit` items, "Show more" reveals the rest. */
export function useShowMore<T>(items: readonly T[], limit: number) {
    const [expanded, setExpanded] = useState(false);
    const [changed, setChanged] = useState(false);
    const hasMore = items.length > limit;
    return {
        visible: expanded || !hasMore ? items : items.slice(0, limit),
        hidden: hasMore ? items.length - limit : 0,
        hasMore,
        expanded,
        toggle: () => {
            setChanged(true);
            setExpanded((v) => !v);
        },
        pageKey: expanded ? 1 : 0,
        animationClass: changed ? styles.reveal : '',
    };
}

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';

function subscribeReducedMotion(onChange: () => void) {
    const query = window.matchMedia(REDUCED_MOTION);
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
}

/**
 * Pager: one set of `size` items at a time, stepped with arrows. With
 * `autoplayMs` it also advances by itself and loops, like a slideshow:
 * paused while the pointer or focus is inside (`holdProps`), stopped for good
 * once the reader steps it themselves, and never started for readers who
 * prefer reduced motion. A pause/play control is always offered.
 */
export function usePager<T>(
    items: readonly T[],
    size: number,
    autoplayMs?: number,
) {
    const [page, setPage] = useState(0);
    const [direction, setDirection] = useState<'next' | 'prev' | null>(null);
    const [playing, setPlaying] = useState(true);
    const [held, setHeld] = useState(false);
    const reducedMotion = useSyncExternalStore(
        subscribeReducedMotion,
        () => window.matchMedia(REDUCED_MOTION).matches,
        () => true, // server: render without autoplay
    );
    const pages = Math.max(1, Math.ceil(items.length / size));
    const autoplay = Boolean(autoplayMs) && !reducedMotion && pages > 1;

    useEffect(() => {
        if (!autoplay || !playing || held) return;
        const id = window.setInterval(() => {
            setDirection('next');
            setPage((p) => (p + 1) % pages);
        }, autoplayMs);
        return () => window.clearInterval(id);
    }, [autoplay, playing, held, pages, autoplayMs]);

    return {
        visible: items.slice(page * size, page * size + size),
        page,
        pages,
        next: () => {
            setPlaying(false);
            setDirection('next');
            setPage((p) => Math.min(pages - 1, p + 1));
        },
        prev: () => {
            setPlaying(false);
            setDirection('prev');
            setPage((p) => Math.max(0, p - 1));
        },
        autoplay,
        playing: autoplay && playing,
        togglePlay: () => {
            setHeld(false);
            setPlaying((v) => !v);
        },
        holdProps: {
            onMouseEnter: () => setHeld(true),
            onMouseLeave: () => setHeld(false),
            onFocus: () => setHeld(true),
            onBlur: (e: React.FocusEvent<HTMLElement>) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node))
                    setHeld(false);
            },
        },
        pageKey: page,
        animationClass:
            direction === 'next'
                ? styles.fromRight
                : direction === 'prev'
                  ? styles.fromLeft
                  : '',
    };
}

export function ShowMoreButton({
    list,
    controls,
    dict,
    className,
}: {
    list: ReturnType<typeof useShowMore>;
    controls?: string;
    dict: Dictionary;
    /** Extra styling, e.g. to sit as the last chip in a row of chips */
    className?: string;
}) {
    if (!list.hasMore) return null;
    return (
        <button
            type="button"
            className={className ? `${styles.button} ${className}` : styles.button}
            onClick={list.toggle}
            aria-expanded={list.expanded}
            aria-controls={controls}
        >
            {list.expanded
                ? dict.common.showLess
                : `${dict.common.showMore} (+${list.hidden})`}
            <span
                className={styles.chevron}
                data-expanded={list.expanded}
                aria-hidden="true"
            >
                ▾
            </span>
        </button>
    );
}

export function PagerControls({
    pager,
    controls,
    dict,
}: {
    pager: ReturnType<typeof usePager>;
    controls?: string;
    dict: Dictionary;
}) {
    if (pager.pages < 2) return null;
    return (
        <div className={styles.pager}>
            <button
                type="button"
                className={styles.arrow}
                onClick={pager.prev}
                disabled={pager.page === 0}
                aria-controls={controls}
                aria-label={dict.common.previous}
            >
                <span className="material-symbols-outlined">chevron_left</span>
            </button>
            <span
                className={styles.count}
                aria-live={pager.playing ? 'off' : 'polite'}
            >
                {pager.page + 1} / {pager.pages}
            </span>
            <button
                type="button"
                className={styles.arrow}
                onClick={pager.next}
                disabled={pager.page === pager.pages - 1}
                aria-controls={controls}
                aria-label={dict.common.next}
            >
                <span className="material-symbols-outlined">chevron_right</span>
            </button>
            {pager.autoplay && (
                <button
                    type="button"
                    className={styles.arrow}
                    onClick={pager.togglePlay}
                    aria-label={
                        pager.playing ? dict.common.pause : dict.common.play
                    }
                >
                    <span className="material-symbols-outlined">
                        {pager.playing ? 'pause' : 'play_arrow'}
                    </span>
                </button>
            )}
        </div>
    );
}
