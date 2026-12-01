'use client';

import { useEffect, useRef, useState } from 'react';
import { EDUCATION } from '@/data/portfolio/education';
import { EXPERIENCE } from '@/data/portfolio/experience';
import { FEATURED_PROJECTS } from '@/data/portfolio/projects';
import { TECH_AREA } from '@/data/portfolio/stack';
import type { Dictionary } from '@/types/dictionary';
import { usePager, PagerControls } from '@/components/ShowMore';
import styles from './Journey.module.css';

/*
 * The path from school to the current role, in two views of one state.
 *   Clock: a dial of years, 1999 at twelve o'clock round to today. Each
 *     milestone sits at its real start date with a band for how long it
 *     lasted (education on the outer lane, career on the inner, since they
 *     overlap), and the hand ticks to the one selected; at the present it
 *     points at today.
 *   Ring: four phase arcs, clockwise from the top, filling up to where you
 *     are, with each phase's icon on the outer track.
 * Either is a slider: arrow keys, the ◀ ▶ buttons or a click move along it.
 * Milestones are evenly spaced (ordinal), one step each: spaced by time,
 * the short early roles would crowd together beside thirteen years of school.
 */

type Phase = 'school' | 'university' | 'earlyCareer' | 'solutions';

interface Milestone {
    name: string;
    detail: string;
    period: string;
    phase: Phase;
    grade?: string;
    notes?: string[];
}

const PHASES: Phase[] = ['school', 'university', 'earlyCareer', 'solutions'];
const PHASE_ICON: Record<Phase, string> = {
    school: 'backpack',
    university: 'school',
    earlyCareer: 'work',
    solutions: 'workspace_premium',
};

const SIZE = 800;
const C = SIZE / 2;
const DEG = Math.PI / 180;
// Clock: a dial of years
const R_FACE = 360; // the dial's edge
const R_TICK = 345; // outer end of every year tick
const R_LABEL = 306; // the five-year labels, inside the ticks
const R_MARK = 280; // where milestone markers sit
const R_LANE_EDU = 256; // band lane for education
const R_LANE_WORK = 232; // band lane for career
const FIRST_YEAR = 1999;
const DIAL_SPAN = 345; // degrees from the first year to today
const MONTHS: Record<string, number> = {
    Jan: 0, Feb: 1, Mar: 2, Apr: 3, May: 4, Jun: 5,
    Jul: 6, Aug: 7, Sep: 8, Oct: 9, Nov: 10, Dec: 11,
};
// Ring
const R_TRACK = 352; // outer track the milestones sit on
const R_ARC = 300; // thick phase ring
const R_GUIDE = 240; // inner guide with direction arrows
const R_CORE = 178; // inner echo of each milestone
const START = -75; // the journey starts just right of 12 o'clock…
const SPAN = 330; // …and ends just left of it
const AUTOPLAY_STEP_MS = 1400; // per milestone: about 15 s from school to now

/* Rounded to 1/100 of a unit: the server's and the browser's Math.cos and
   Math.sin can differ in the last digit, and the markup must match exactly
   for hydration. A hundredth of a viewBox unit is far below a pixel. */
const round2 = (n: number) => Math.round(n * 100) / 100;

function polar(r: number, angle: number) {
    return {
        x: round2(C + r * Math.cos(angle * DEG)),
        y: round2(C + r * Math.sin(angle * DEG)),
    };
}

/* A date as a fractional year: "Jun 2006" → 2006.42, "2006" → 2006. */
function toYear(part: string, today: number): number {
    const p = part.trim();
    if (/present/i.test(p) || !/\d{4}/.test(p)) return today;
    const [a, b] = p.split(/\s+/);
    return b ? Number(b) + (MONTHS[a] ?? 0) / 12 : Number(a);
}

function yearsOf(period: string, today: number) {
    const [from, to = 'Present'] = period.split(' - ');
    return { start: toYear(from, today), end: toYear(to, today) };
}

function arcPath(r: number, from: number, to: number) {
    const a = polar(r, from);
    const b = polar(r, to);
    const large = to - from > 180 ? 1 : 0;
    return `M ${a.x} ${a.y} A ${r} ${r} 0 ${large} 1 ${b.x} ${b.y}`;
}

function milestones(dict: Dictionary): Milestone[] {
    // Education is stored newest first; the journey runs oldest first.
    const schooling = [...EDUCATION].reverse().map((edu, i, all) => {
        const item = dict.education.items[edu.id];
        return {
            name: edu.institution,
            detail: item.degree,
            period: edu.period,
            phase: (i < all.length - 2 ? 'school' : 'university') as Phase,
            grade: item.grade,
            notes: item.notes,
        };
    });

    const job = EXPERIENCE[0];
    const meltwater = dict.experience.items.meltwater;
    const roles = (meltwater.progression ?? '')
        .split('->')
        .map((r) => r.trim())
        .filter(Boolean);
    const career = roles.map((role, i) => {
        const isNow = i === roles.length - 1;
        return {
            // The progression ends in a short form ("Level 4"); the present
            // gets its full title.
            name: isNow ? meltwater.role : role,
            detail: job.company,
            period: job.rolePeriods[i] ?? '',
            phase: (i < 3 ? 'earlyCareer' : 'solutions') as Phase,
        };
    });

    return [...schooling, ...career];
}

export default function Journey({ dict }: { dict: Dictionary }) {
    const steps = milestones(dict);
    const last = steps.length - 1;
    const ringStep = SPAN / last;
    const angleOf = (i: number) => START + i * ringStep; // on the ring

    const [view, setView] = useState<'ring' | 'clock'>('ring');
    const [active, setActive] = useState(0);
    const [now, setNow] = useState<Date | null>(null);
    const [shown, setShown] = useState(0); // the ring's gliding marker, in steps
    const shownRef = useRef(0);
    const [touched, setTouched] = useState(false);
    const [focusPhase, setFocusPhase] = useState<Phase | null>(null);
    const ref = useRef<HTMLElement>(null);
    const stageRef = useRef<HTMLDivElement>(null);

    // First time the ring is on screen: travel 1999 → now, then hand over.
    useEffect(() => {
        const el = ref.current;
        if (!el) return;
        const reduced = window.matchMedia(
            '(prefers-reduced-motion: reduce)',
        ).matches;
        let timer = 0;
        const io = new IntersectionObserver(
            ([entry]) => {
                if (!entry.isIntersecting) return;
                io.disconnect();
                // Phones start on the latest role: the history autoplay is
                // usually scrolled past before it reaches today
                const phone = window.matchMedia('(max-width: 767px)').matches;
                if (reduced || phone) {
                    setActive(last);
                    return;
                }
                let i = 0;
                timer = window.setInterval(() => {
                    i += 1;
                    setActive((cur) => (cur === i - 1 ? i : cur));
                    if (i >= last) window.clearInterval(timer);
                }, AUTOPLAY_STEP_MS);
            },
            { threshold: 0.4 },
        );
        io.observe(el);
        return () => {
            io.disconnect();
            window.clearInterval(timer);
        };
    }, [last]);

    // Today, read on the client once: it is where the year dial ends.
    useEffect(() => {
        const id = window.setTimeout(() => setNow(new Date()), 0);
        return () => window.clearTimeout(id);
    }, []);

    // On the ring, glide the progress marker toward the active milestone.
    useEffect(() => {
        const reduced = window.matchMedia(
            '(prefers-reduced-motion: reduce)',
        ).matches;
        let raf = 0;
        const tick = () => {
            const cur = shownRef.current;
            const next =
                reduced || Math.abs(active - cur) < 0.01
                    ? active
                    : cur + (active - cur) * 0.18;
            shownRef.current = next;
            setShown(next);
            if (next !== active) raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
        return () => cancelAnimationFrame(raf);
    }, [active]);

    const go = (i: number) => {
        setTouched(true);
        setActive(Math.max(0, Math.min(last, i)));
    };

    // A click or tap jumps to the milestone at that angle.
    const travelTo = (clientX: number, clientY: number) => {
        const box = stageRef.current?.getBoundingClientRect();
        if (!box) return;
        const scale = SIZE / box.width;
        const dx = (clientX - box.left) * scale - C;
        const dy = (clientY - box.top) * scale - C;
        if (Math.hypot(dx, dy) < 90) return; // the centre has no direction
        const angle = Math.atan2(dy, dx) / DEG;
        if (view === 'clock') {
            // The milestone whose marker is nearest the click
            const fromTwelve = (angle + 90 + 360) % 360;
            const near = markAngles.reduce(
                (best, a, i) =>
                    Math.abs(a - fromTwelve) < Math.abs(markAngles[best] - fromTwelve)
                        ? i
                        : best,
                0,
            );
            go(near);
            return;
        }
        const rel = (angle - START + 720) % 360;
        const gap = 360 - SPAN;
        if (rel > SPAN) go(rel > SPAN + gap / 2 ? 0 : last);
        else go(Math.round(rel / ringStep));
    };

    // Slider keys: arrows step, Home/End jump to the ends.
    const onKeyDown = (e: React.KeyboardEvent) => {
        const next: Record<string, number> = {
            ArrowRight: active + 1,
            ArrowDown: active + 1,
            ArrowLeft: active - 1,
            ArrowUp: active - 1,
            Home: 0,
            End: last,
        };
        if (!(e.key in next)) return;
        e.preventDefault();
        go(next[e.key]);
    };

    const current = steps[active];

    // The year dial: degrees clockwise from twelve for a fractional year.
    const today = now
        ? now.getFullYear() + (now.getMonth() + now.getDate() / 31) / 12
        : FIRST_YEAR + 27.9;
    const yearAngle = (y: number) =>
        ((y - FIRST_YEAR) / (today - FIRST_YEAR)) * DIAL_SPAN;
    const spans = steps.map((s) => yearsOf(s.period, today));
    const markAngles = spans.map((sp, i) =>
        yearAngle(i === last ? today : sp.start),
    );
    const handAngle = markAngles[active];
    const lang =
        typeof document === 'undefined' ? 'en' : document.documentElement.lang;
    const since = (() => {
        const join = yearsOf(EXPERIENCE[0].period, today).start;
        const months = Math.max(0, Math.round((today - join) * 12));
        const unit = (n: number, u: 'year' | 'month') =>
            new Intl.NumberFormat(lang, {
                style: 'unit',
                unit: u,
                unitDisplay: 'long',
            }).format(n);
        return `${unit(Math.floor(months / 12), 'year')} ${unit(months % 12, 'month')}`;
    })();

    const marker = polar(R_ARC, angleOf(shown));
    const isFirstOfPhase = (i: number) =>
        i === 0 || steps[i - 1].phase !== steps[i].phase;
    const phaseOf = (i: number) => steps[Math.round(i)].phase;
    const hand = (deg: number, wrap = false) => ({
        transform: `rotate(${deg}deg)`,
        ...(wrap ? { transition: 'none' } : {}),
    });

    return (
        <figure
            ref={ref}
            className={styles.figure}
            data-phase={current.phase}
            data-focus-phase={focusPhase ?? undefined}
        >
            <div className={styles.header}>
                <figcaption className={styles.title}>
                    {dict.journey.title}
                </figcaption>
                <div className={styles.views}>
                    {(
                        [
                            ['ring', dict.journey.viewRing],
                            ['clock', dict.journey.viewClock],
                        ] as const
                    ).map(([id, label]) => (
                        <button
                            key={id}
                            type="button"
                            className={styles.viewButton}
                            aria-pressed={view === id}
                            onClick={() => setView(id)}
                        >
                            {label}
                        </button>
                    ))}
                </div>
            </div>

            <div className={styles.body}>
                <div className={styles.ringColumn}>
                    <div
                        ref={stageRef}
                        className={styles.stage}
                        role="slider"
                        tabIndex={0}
                        aria-label={dict.journey.title}
                        aria-valuemin={1}
                        aria-valuemax={steps.length}
                        aria-valuenow={active + 1}
                        aria-valuetext={`${dict.journey.phases[current.phase]}: ${current.name}`}
                        onKeyDown={onKeyDown}
                        onPointerDown={(e) => travelTo(e.clientX, e.clientY)}
                    >
                        {view === 'ring' ? (
                            <>
                                <svg
                                    className={styles.ring}
                                    viewBox={`0 0 ${SIZE} ${SIZE}`}
                                    aria-hidden="true"
                                >
                                    <circle cx={C} cy={C} r={R_TRACK} className={styles.track} />
                                    <circle cx={C} cy={C} r={R_GUIDE} className={styles.guide} />

                                    {steps.map((s, i) => {
                                        const a = polar(R_GUIDE, angleOf(i));
                                        const b = polar(R_TRACK, angleOf(i));
                                        const p = polar(R_CORE, angleOf(i));
                                        return (
                                            <g key={i} data-phase={s.phase}>
                                                <line
                                                    x1={a.x}
                                                    y1={a.y}
                                                    x2={b.x}
                                                    y2={b.y}
                                                    className={styles.spoke}
                                                    data-on={i === active}
                                                />
                                                <circle
                                                    cx={p.x}
                                                    cy={p.y}
                                                    r={i === active ? 9 : 6}
                                                    className={styles.echo}
                                                    data-passed={i <= active}
                                                />
                                            </g>
                                        );
                                    })}

                                    {/* Phase ring: dim ahead, lit up to where you are */}
                                    {PHASES.map((phase) => {
                                        const idx = steps.flatMap((s, i) =>
                                            s.phase === phase ? [i] : [],
                                        );
                                        const first = idx[0];
                                        const lastIdx = idx[idx.length - 1];
                                        const from =
                                            first === 0
                                                ? angleOf(0) - 6
                                                : angleOf(first) - ringStep / 2 + 1.5;
                                        const to =
                                            lastIdx === last
                                                ? angleOf(last) + 6
                                                : angleOf(lastIdx) + ringStep / 2 - 1.5;
                                        const reach = Math.min(to, angleOf(shown));
                                        const mid = (from + to) / 2;
                                        const tip = polar(R_GUIDE, mid);
                                        return (
                                            <g key={phase} data-phase={phase}>
                                                <path
                                                    d={arcPath(R_ARC, from, to)}
                                                    className={styles.arcBase}
                                                />
                                                {reach > from + 0.5 && (
                                                    <path
                                                        d={arcPath(R_ARC, from, reach)}
                                                        className={styles.arc}
                                                    />
                                                )}
                                                <path
                                                    d="M -9 -11 L 11 0 L -9 11 Z"
                                                    className={styles.arrow}
                                                    data-passed={angleOf(shown) >= mid}
                                                    transform={`translate(${tip.x} ${tip.y}) rotate(${mid + 90})`}
                                                />
                                            </g>
                                        );
                                    })}

                                    {/* The traveller */}
                                    <g data-phase={phaseOf(shown)}>
                                        <circle cx={marker.x} cy={marker.y} r={22} className={styles.halo} />
                                        <circle cx={marker.x} cy={marker.y} r={9} className={styles.traveller} />
                                    </g>

                                    {/* Milestones on the outer track */}
                                    {steps.map((s, i) => {
                                        const p = polar(R_TRACK, angleOf(i));
                                        const icon =
                                            i === last || isFirstOfPhase(i)
                                                ? PHASE_ICON[s.phase]
                                                : null;
                                        return (
                                            <g
                                                key={i}
                                                className={styles.node}
                                                data-phase={s.phase}
                                                data-on={i === active}
                                                data-passed={i <= active}
                                            >
                                                {icon ? (
                                                    <>
                                                        <circle cx={p.x} cy={p.y} r={22} className={styles.badge} />
                                                        <text
                                                            x={p.x}
                                                            y={p.y}
                                                            className={styles.icon}
                                                            textAnchor="middle"
                                                            dominantBaseline="central"
                                                        >
                                                            {icon}
                                                        </text>
                                                    </>
                                                ) : (
                                                    <circle cx={p.x} cy={p.y} r={9} className={styles.dot} />
                                                )}
                                            </g>
                                        );
                                    })}
                                </svg>

                                {/* Centre: where you are */}
                                <div className={styles.center}>
                                    <p className={styles.phase}>
                                        {dict.journey.phases[current.phase]}
                                    </p>
                                    <p className={styles.name}>{current.name}</p>
                                    {current.period ? (
                                        <p className={styles.period}>{current.period}</p>
                                    ) : null}
                                </div>
                            </>
                        ) : (
                            <svg
                                className={styles.ring}
                                viewBox={`0 0 ${SIZE} ${SIZE}`}
                                aria-hidden="true"
                            >
                                <circle cx={C} cy={C} r={R_FACE} className={styles.face} />

                                {/* A tick for every year; long and labelled every five */}
                                {Array.from(
                                    { length: Math.floor(today) - FIRST_YEAR + 1 },
                                    (_, k) => FIRST_YEAR + k,
                                ).map((y) => {
                                    const major = y % 5 === 0;
                                    const a = polar(R_TICK - (major ? 22 : 10), yearAngle(y) - 90);
                                    const b = polar(R_TICK, yearAngle(y) - 90);
                                    const l = polar(R_LABEL, yearAngle(y) - 90);
                                    return (
                                        <g key={y}>
                                            <line
                                                x1={a.x}
                                                y1={a.y}
                                                x2={b.x}
                                                y2={b.y}
                                                className={major ? styles.yearTickMajor : styles.yearTick}
                                            />
                                            {major && (
                                                <text
                                                    x={l.x}
                                                    y={l.y}
                                                    textAnchor="middle"
                                                    dominantBaseline="central"
                                                    className={styles.yearLabel}
                                                >
                                                    {y}
                                                </text>
                                            )}
                                        </g>
                                    );
                                })}

                                {/* How long each milestone lasted, on its lane */}
                                {steps.map((s, i) => {
                                    const r = s.phase === 'school' || s.phase === 'university'
                                        ? R_LANE_EDU
                                        : R_LANE_WORK;
                                    const from = yearAngle(spans[i].start) - 90;
                                    const to = Math.max(from + 1.2, yearAngle(spans[i].end) - 90 - 0.6);
                                    return (
                                        <path
                                            key={i}
                                            d={arcPath(r, from, to)}
                                            className={styles.band}
                                            data-phase={s.phase}
                                            data-on={i === active}
                                            data-passed={i <= active}
                                        />
                                    );
                                })}

                                {/* Milestone markers at their start dates */}
                                {steps.map((s, i) => {
                                    const m = polar(R_MARK, markAngles[i] - 90);
                                    return (
                                        <circle
                                            key={i}
                                            cx={m.x}
                                            cy={m.y}
                                            r={i === active ? 11 : 6}
                                            className={styles.mark}
                                            data-phase={s.phase}
                                            data-passed={i <= active}
                                            data-today={i === last}
                                        />
                                    );
                                })}

                                {/* The hand, ticking from date to date */}
                                <g
                                    className={styles.hand}
                                    data-phase={current.phase}
                                    style={hand(handAngle)}
                                >
                                    <line
                                        x1={C}
                                        y1={C + 36}
                                        x2={C}
                                        y2={C - 214}
                                        className={styles.journeyHand}
                                    />
                                </g>
                                <circle
                                    cx={C}
                                    cy={C}
                                    r={11}
                                    className={styles.hub}
                                    data-phase={current.phase}
                                />

                                {/* The year in focus, large; then the span, or today's tenure */}
                                <text x={C} y={C + 84} textAnchor="middle" className={styles.readoutYear}>
                                    {active === last && now
                                        ? now.getFullYear()
                                        : Math.floor(spans[active].start)}
                                </text>
                                <text x={C} y={C + 122} textAnchor="middle" className={styles.readout}>
                                    {active === last ? dict.journey.today : current.period}
                                </text>
                                {active === last && (
                                    <text x={C} y={C + 150} textAnchor="middle" className={styles.readoutSmall}>
                                        {`${since} ${dict.journey.atCompany.replace('{company}', EXPERIENCE[0].company)}`}
                                    </text>
                                )}
                            </svg>
                        )}
                    </div>

                    <div className={styles.controls}>
                        <button
                            type="button"
                            className={styles.navButton}
                            aria-label={dict.journey.prev}
                            disabled={active === 0}
                            onClick={() => go(active - 1)}
                        >
                            <span className="material-symbols-outlined">
                                chevron_left
                            </span>
                        </button>
                        <ol className={styles.steps}>
                            {steps.map((s, i) => (
                                <li key={i}>
                                    <button
                                        type="button"
                                        tabIndex={-1}
                                        className={styles.stepButton}
                                        data-phase={s.phase}
                                        data-passed={i <= active}
                                        aria-current={
                                            i === active ? 'step' : undefined
                                        }
                                        aria-label={[
                                            dict.journey.phases[s.phase],
                                            s.name,
                                            s.period,
                                        ]
                                            .filter(Boolean)
                                            .join(', ')}
                                        onClick={() => go(i)}
                                    />
                                </li>
                            ))}
                        </ol>
                        {/* Phones: "12 / 12" in place of the dots (the
                            slider already announces the position) */}
                        <span className={styles.counter} aria-hidden="true">
                            {active + 1} / {steps.length}
                        </span>
                        <button
                            type="button"
                            className={styles.navButton}
                            aria-label={dict.journey.next}
                            disabled={active === last}
                            onClick={() => go(active + 1)}
                        >
                            <span className="material-symbols-outlined">
                                chevron_right
                            </span>
                        </button>
                    </div>
                    <p className={styles.hint}>
                        {touched ? '' : dict.journey.hint}
                    </p>

                    {/* Pointing at a phase picks out its milestones */}
                    <ul className={styles.legend}>
                        {PHASES.map((phase) => (
                            <li key={phase}>
                                <button
                                    type="button"
                                    className={styles.legendItem}
                                    data-phase={phase}
                                    onMouseEnter={() => setFocusPhase(phase)}
                                    onMouseLeave={() => setFocusPhase(null)}
                                    onFocus={() => setFocusPhase(phase)}
                                    onBlur={() => setFocusPhase(null)}
                                    onClick={() =>
                                        go(steps.findIndex((m) => m.phase === phase))
                                    }
                                >
                                    <span className={styles.swatch} />
                                    {dict.journey.phases[phase]}
                                </button>
                            </li>
                        ))}
                    </ul>
                </div>

                <DetailPanel
                    key={active}
                    milestone={current}
                    isNow={active === last}
                    dict={dict}
                />
            </div>
        </figure>
    );
}

/* What happened at the milestone; at the present, the work itself. */
/* Ask the stack map (Featured Work) to trace a project, or let go with null. */
function traceOnMap(id: string | null) {
    window.dispatchEvent(new CustomEvent('stack-trace', { detail: { id } }));
}

function DetailPanel({
    milestone,
    isNow,
    dict,
}: {
    milestone: Milestone;
    isNow: boolean;
    dict: Dictionary;
}) {
    // At the present, the work is the flagship projects, one per page.
    // …advancing by itself every 6 s until the reader takes over.
    const projects = usePager(isNow ? FEATURED_PROJECTS : [], 1, 6000);
    const shownProject = isNow ? projects.visible[0]?.id : undefined;
    // Phones keep the latest role's projects folded away until asked for
    // (desktop always shows them; the toggle is hidden there)
    const [expanded, setExpanded] = useState(false);

    // Keep the stack map in step: it traces whichever project is showing,
    // and lets go when the journey moves off the present.
    useEffect(() => {
        if (!shownProject) return;
        traceOnMap(shownProject);
        return () => traceOnMap(null);
    }, [shownProject]);

    return (
        <section
            className={styles.panel}
            data-expanded={expanded}
            aria-live={projects.playing ? 'off' : 'polite'}
            {...projects.holdProps}
        >
            <p className={styles.phase}>
                {dict.journey.phases[milestone.phase]}
            </p>
            <h3 className={styles.panelName}>{milestone.name}</h3>
            <p className={styles.panelDetail}>
                {milestone.detail}
                {milestone.period ? ` · ${milestone.period}` : ''}
            </p>

            {milestone.grade ? (
                <p className={styles.grade}>{milestone.grade}</p>
            ) : null}
            {milestone.notes?.length ? (
                <ul className={styles.notes}>
                    {milestone.notes.map((note) => (
                        <li key={note} className={styles.note}>
                            {note}
                        </li>
                    ))}
                </ul>
            ) : null}

            {isNow ? (
                <>
                    <button
                        type="button"
                        className={styles.nowToggle}
                        aria-expanded={expanded}
                        aria-controls="journey-now"
                        onClick={() => setExpanded((v) => !v)}
                    >
                        {expanded
                            ? dict.common.showLess
                            : `${dict.common.showMore}: ${dict.featuredWork.label} (${FEATURED_PROJECTS.length})`}
                        <span aria-hidden="true" data-expanded={expanded}>
                            ▾
                        </span>
                    </button>
                    <p className={styles.nowHeading}>
                        {dict.featuredWork.label}
                    </p>
                    <div
                        id="journey-now"
                        key={projects.pageKey}
                        className={projects.animationClass}
                    >
                        {projects.visible.map((project) => (
                            <ProjectPage
                                key={project.id}
                                project={project}
                                dict={dict}
                            />
                        ))}
                    </div>
                    <PagerControls
                        pager={projects}
                        controls="journey-now"
                        dict={dict}
                    />
                </>
            ) : null}
        </section>
    );
}

/* One flagship project: what it is, what it did, what it is built with. */
function ProjectPage({
    project,
    dict,
}: {
    project: (typeof FEATURED_PROJECTS)[number];
    dict: Dictionary;
}) {
    const p = dict.featuredWork.projects[project.id];
    const duration = 'duration' in project ? project.duration : undefined;

    // The stack map lives in Featured Work, right below; take the reader there.
    const trace = () => {
        traceOnMap(project.id);
        document
            .getElementById('featured-work')
            ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };

    return (
        <article className={styles.project}>
            <p className={styles.projectMeta}>
                {p.category}
                {p.status ? ` · ${p.status}` : ''}
                {duration ? ` · ${duration}` : ''}
            </p>
            <h4 className={styles.projectTitle}>{p.title}</h4>
            <ul className={styles.work}>
                {p.impact.slice(0, 2).map((point) => (
                    <li key={point} className={styles.workItem}>
                        {point}
                    </li>
                ))}
            </ul>
            <ul className={styles.chips}>
                {project.technologies.map((tech) => (
                    <li
                        key={tech}
                        className={styles.chip}
                        data-area={TECH_AREA[tech] ?? 'interests'}
                    >
                        {tech}
                    </li>
                ))}
            </ul>
            <button type="button" className={styles.trace} onClick={trace}>
                {dict.journey.traceLink}
                <span aria-hidden="true">→</span>
            </button>
        </article>
    );
}
