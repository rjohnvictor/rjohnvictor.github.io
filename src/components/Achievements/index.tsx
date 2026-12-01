'use client';

import { useEffect, useRef, useState } from 'react';
import {
    ACHIEVEMENT_THEMES,
    IMPACT_STAGES,
    IMPACT_THEMES,
} from '@/data/portfolio/achievements';
import type { Dictionary } from '@/types/dictionary';
import styles from './Achievements.module.css';

const STAGE_ICON = {
    challenge: 'flag',
    build: 'construction',
    scale: 'trending_up',
    outcome: 'emoji_events',
} as const;

type Theme = (typeof IMPACT_THEMES)[number];

interface Props {
    dict: Dictionary;
}

/*
 * Impact as a kanban board: Challenge → Build → Scale → Outcome. Each
 * achievement sits in one column (IMPACT_STAGES); the cards slide in column
 * by column, left to right, the first time the board is on screen.
 */
export default function Achievements({ dict }: Props) {
    const boardRef = useRef<HTMLOListElement>(null);
    const [shown, setShown] = useState(false);
    // A theme picked out above the board: pointed at, or pinned by a click.
    const [hoverTheme, setHoverTheme] = useState<Theme | null>(null);
    const [pinnedTheme, setPinnedTheme] = useState<Theme | null>(null);
    const theme = hoverTheme ?? pinnedTheme;

    useEffect(() => {
        const el = boardRef.current;
        if (!el) return;
        const io = new IntersectionObserver(
            ([entry]) => {
                if (!entry.isIntersecting) return;
                setShown(true);
                io.disconnect();
            },
            { threshold: 0.2 },
        );
        io.observe(el);
        return () => io.disconnect();
    }, []);

    // Cards enter in reading order across the whole board.
    const delays = new Map<string, number>();
    IMPACT_STAGES.flatMap((s) => s.items).forEach((id, i) =>
        delays.set(id, i * 70),
    );

    return (
        <section id="achievements" className={styles.section}>
            <div className="section-container">
                <p className={styles.label}>{dict.achievements.label}</p>
                <h2 className={styles.heading}>{dict.achievements.heading}</h2>
                <p className={styles.subtitle}>{dict.achievements.subtitle}</p>

                {/* The subtitle's four themes: pointing at one picks out its cards */}
                <ul className={styles.themes}>
                    {IMPACT_THEMES.map((t) => (
                        <li key={t}>
                            <button
                                type="button"
                                className={styles.theme}
                                data-theme={t}
                                aria-pressed={pinnedTheme === t}
                                onMouseEnter={() => setHoverTheme(t)}
                                onMouseLeave={() => setHoverTheme(null)}
                                onFocus={() => setHoverTheme(t)}
                                onBlur={() => setHoverTheme(null)}
                                onClick={() =>
                                    setPinnedTheme((cur) =>
                                        cur === t ? null : t,
                                    )
                                }
                            >
                                {dict.achievements.themes[t]}
                                <span className={styles.themeCount}>
                                    {
                                        Object.values(
                                            ACHIEVEMENT_THEMES,
                                        ).filter((v) => v === t).length
                                    }
                                </span>
                            </button>
                        </li>
                    ))}
                </ul>

                <ol ref={boardRef} className={styles.board} data-shown={shown}>
                    {IMPACT_STAGES.map((stage) => (
                        <li key={stage.id} className={styles.column}>
                            <header className={styles.columnHead}>
                                <span
                                    className={`material-symbols-outlined ${styles.step}`}
                                    aria-hidden="true"
                                >
                                    {STAGE_ICON[stage.id]}
                                </span>
                                <h3 className={styles.stage}>
                                    {dict.achievements.stages[stage.id]}
                                </h3>
                                <span className={styles.count}>
                                    {stage.items.length}
                                </span>
                            </header>
                            <ul className={styles.cards}>
                                {stage.items.map((id) => (
                                    <li
                                        key={id}
                                        className={styles.card}
                                        data-dim={
                                            !!theme &&
                                            ACHIEVEMENT_THEMES[id] !== theme
                                        }
                                        style={{
                                            transitionDelay: `${delays.get(id)}ms`,
                                        }}
                                    >
                                        <span className={styles.tag}>
                                            {
                                                dict.achievements.themes[
                                                    ACHIEVEMENT_THEMES[id]
                                                ]
                                            }
                                        </span>
                                        <p className={styles.text}>
                                            {dict.achievements.items[id]}
                                        </p>
                                    </li>
                                ))}
                            </ul>
                        </li>
                    ))}
                </ol>
            </div>
        </section>
    );
}
