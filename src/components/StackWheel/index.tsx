'use client';

import {
    useEffect,
    useId,
    useMemo,
    useRef,
    useState,
    useSyncExternalStore,
} from 'react';
import { FEATURED_PROJECTS } from '@/data/portfolio/projects';
import { SKILLS, WORK_SPAN_KEYS } from '@/data/portfolio/skills';
import {
    SPAN_TECH,
    STACK_AREAS,
    TECH_AREA,
    type StackArea,
} from '@/data/portfolio/stack';
import { createPortal } from 'react-dom';
import type { Dictionary } from '@/types/dictionary';
import Clusters from './Clusters';
import { ShowMoreButton, useShowMore } from '@/components/ShowMore';
import styles from './StackWheel.module.css';

/*
 * Featured projects on an inner ring, every technology on an outer ring,
 * one curve per "project uses technology". Pointing at either end traces
 * the other; pointing at a legend entry shows that area's nodes. Skills no
 * featured project uses still sit on the ring, unlinked, so the whole stack
 * is here. Area colour is never alone: every node carries its name.
 */

const SIZE = 1000;
const C = SIZE / 2;
// Wide enough for 8 project boxes to sit apart on the inner ring
const R_PROJECT = 198;
const R_TECH = 285;
// Phones hide the wheel's labels (see the CSS), so the view crops to the
// rings and dots and they fill the card
const COMPACT_HALF = R_TECH + 35;
const COMPACT_VIEWBOX = `${C - COMPACT_HALF} ${C - COMPACT_HALF} ${COMPACT_HALF * 2} ${COMPACT_HALF * 2}`;
const COMPACT_QUERY = '(max-width: 900px)';

function subscribeCompact(onChange: () => void) {
    const mq = window.matchMedia(COMPACT_QUERY);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
}

function useCompactWheel(): boolean {
    return useSyncExternalStore(
        subscribeCompact,
        () => window.matchMedia(COMPACT_QUERY).matches,
        () => false,
    );
}
const DEG = Math.PI / 180;
const LINE = 19; // label line height, viewBox units

export type Active =
    | { kind: 'project'; id: string }
    | { kind: 'tech'; name: string }
    | { kind: 'area'; area: StackArea }
    | { kind: 'cluster'; key: string } // a work span or group of the stack
    | { kind: 'practice'; key: string } // a work span with no technology
    | null;

// Skill categories fold into the map's four areas (three hues and grey).
const CATEGORY_AREA: Record<string, StackArea> = {
    frontend: 'frontend',
    backend: 'backend',
    databases: 'backend',
    stateApis: 'backend',
    cloudDevops: 'cloudDevops',
    interests: 'interests',
};

// Skill names that the project data spells differently.
const ALIAS: Record<string, string> = { 'AWS Services': 'AWS' };

interface TechNode {
    name: string;
    area: StackArea;
    angle: number;
    projects: string[];
}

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

/* Circular mean of angles in degrees, so 350° and 10° average to 0°. */
function circularMean(angles: number[]) {
    const x = angles.reduce((s, a) => s + Math.cos(a * DEG), 0);
    const y = angles.reduce((s, a) => s + Math.sin(a * DEG), 0);
    return Math.atan2(y, x) / DEG;
}

function layout() {
    const projects = FEATURED_PROJECTS.map((p, i) => ({
        id: p.id,
        angle: -90 + (360 / FEATURED_PROJECTS.length) * i,
        technologies: p.technologies,
    }));
    const angleOf = new Map(projects.map((p) => [p.id, p.angle]));

    const users = new Map<string, string[]>();
    for (const p of projects)
        for (const t of p.technologies)
            users.set(t, [...(users.get(t) ?? []), p.id]);

    // Each used technology sits nearest the projects that use it
    // (barycentre), which keeps the curves short and mostly uncrossed.
    const ordered: { name: string; ids: string[] }[] = [...users]
        .map(([name, ids]) => ({
            name,
            ids,
            target:
                (circularMean(ids.map((id) => angleOf.get(id)!)) + 450) % 360,
        }))
        .sort((a, b) => a.target - b.target || a.name.localeCompare(b.name));
    const offset =
        (circularMean(
            users.get(ordered[0].name)!.map((id) => angleOf.get(id)!),
        ) +
            450) %
        360;

    // Every other skill joins the ring right after the last used technology
    // of its own area, so each area stays together.
    const areaOf = (name: string) =>
        TECH_AREA[name] ??
        CATEGORY_AREA[
            SKILLS.find((g) => g.items.some((i) => (ALIAS[i] ?? i) === name))
                ?.categoryKey ?? 'interests'
        ];
    for (const group of SKILLS) {
        for (const item of group.items) {
            const name = ALIAS[item] ?? item;
            if (ordered.some((t) => t.name === name)) continue;
            const area = CATEGORY_AREA[group.categoryKey];
            let at = ordered.length;
            for (let i = ordered.length - 1; i >= 0; i--)
                if (areaOf(ordered[i].name) === area) {
                    at = i + 1;
                    break;
                }
            ordered.splice(at, 0, { name, ids: [] });
        }
    }

    const step = 360 / ordered.length;
    const techs: TechNode[] = ordered.map((t, i) => ({
        name: t.name,
        area: areaOf(t.name),
        angle: round2(offset - 90 + i * step),
        projects: t.ids,
    }));
    return { projects, techs };
}

// The data is static, so the layout is computed once.
const LAYOUT = layout();

/* A project's title as at most two short lines for its label on the wheel. */
function wrapTitle(title: string, max = 14): string[] {
    const lines: string[] = [];
    for (const word of title.split(' ')) {
        const cur = lines[lines.length - 1];
        if (cur !== undefined && (cur + ' ' + word).length <= max)
            lines[lines.length - 1] = cur + ' ' + word;
        else lines.push(word);
    }
    if (lines.length <= 2) return lines;
    return [lines[0], `${lines[1]}…`];
}

function linkPath(from: number, to: number) {
    const a = polar(R_PROJECT, from); // starts under the project's label
    const b = polar(R_TECH - 8, to);
    const ctrl = polar((R_PROJECT + R_TECH) * 0.42, circularMean([from, to]));
    return `M ${a.x} ${a.y} Q ${ctrl.x} ${ctrl.y} ${b.x} ${b.y}`;
}

export default function StackWheel({ dict }: { dict: Dictionary }) {
    const { projects, techs } = LAYOUT;
    const compact = useCompactWheel();
    const [hover, setHover] = useState<Active>(null);
    const [pinned, setPinned] = useState<Active>(null);
    const active = hover ?? pinned;
    const projectListRef = useRef<HTMLOListElement>(null);
    const activeProjectId = active?.kind === 'project' ? active.id : null;

    // Phones: the project row scrolls sideways, so bring the highlighted
    // project's chip into view. Only the row moves, never the page.
    useEffect(() => {
        const list = projectListRef.current;
        if (!compact || !list || !activeProjectId) return;
        const chip = list.querySelector<HTMLElement>(
            `[data-project="${activeProjectId}"]`,
        );
        if (!chip) return;
        const listBox = list.getBoundingClientRect();
        const chipBox = chip.getBoundingClientRect();
        const reduce = window.matchMedia(
            '(prefers-reduced-motion: reduce)',
        ).matches;
        list.scrollTo({
            left:
                list.scrollLeft +
                (chipBox.left - listBox.left) -
                (listBox.width - chipBox.width) / 2,
            behavior: reduce ? 'auto' : 'smooth',
        });
    }, [compact, activeProjectId]);
    const [view, setView] = useState<'projects' | 'spans'>('projects');

    const titleOf = (id: string) =>
        dict.featuredWork.projects[
            id as keyof typeof dict.featuredWork.projects
        ].title;

    // Backend also holds databases and APIs; its label says so.
    const labels = dict.skills.categoryLabels;
    const areaLabel = (area: StackArea) =>
        area === 'backend'
            ? [labels.backend, labels.databases, labels.stateApis].join(' · ')
            : labels[area];

    // A work span's own label, or a group's (AI & data, Leadership).
    const clusterLabel = (key: string) =>
        dict.skills.spanItems[key as keyof typeof dict.skills.spanItems] ??
        dict.featuredWork[key as 'clusterAi' | 'clusterLeadership'];

    const lit = useMemo(() => {
        if (!active || active.kind === 'practice') return null;
        if (active.kind === 'project') {
            const p = projects.find((x) => x.id === active.id)!;
            return {
                projects: new Set([p.id]),
                techs: new Set(p.technologies),
            };
        }
        if (active.kind === 'cluster') {
            const names = new Set(SPAN_TECH[active.key] ?? []);
            const inSpan = techs.filter((t) => names.has(t.name));
            return {
                projects: new Set(inSpan.flatMap((t) => t.projects)),
                techs: names,
            };
        }
        if (active.kind === 'area') {
            const inArea = techs.filter((t) => t.area === active.area);
            return {
                projects: new Set(inArea.flatMap((t) => t.projects)),
                techs: new Set(inArea.map((t) => t.name)),
            };
        }
        const t = techs.find((x) => x.name === active.name)!;
        return { projects: new Set(t.projects), techs: new Set([t.name]) };
    }, [active, projects, techs]);

    // Phones: long chip lists start collapsed. A traced project's
    // technologies move to the front, so they show while collapsed.
    const tagOrder = useMemo(
        () =>
            compact && lit
                ? [
                      ...techs.filter((t) => lit.techs.has(t.name)),
                      ...techs.filter((t) => !lit.techs.has(t.name)),
                  ]
                : techs,
        [compact, lit, techs],
    );
    const spanList = useShowMore(WORK_SPAN_KEYS, 8);
    const tagList = useShowMore(tagOrder, 12);
    const visibleSpans = compact ? spanList.visible : WORK_SPAN_KEYS;
    const visibleTags = compact ? tagList.visible : tagOrder;
    const spansId = useId();
    const tagsId = useId();

    // A link is lit when it touches the active node.
    const linkLit = (projectId: string, tech: string) =>
        !lit ||
        (active?.kind === 'project'
            ? lit.projects.has(projectId)
            : lit.techs.has(tech));

    const caption = (() => {
        if (!active) return dict.featuredWork.chartHint;
        if (active.kind === 'project') {
            const p = projects.find((x) => x.id === active.id)!;
            return `${titleOf(p.id)} · ${p.technologies.join(', ')}`;
        }
        if (active.kind === 'cluster') {
            return `${clusterLabel(active.key)} · ${(SPAN_TECH[active.key] ?? []).join(', ')}`;
        }
        if (active.kind === 'practice') return clusterLabel(active.key);
        if (active.kind === 'area') {
            return `${areaLabel(active.area)} · ${techs
                .filter((t) => t.area === active.area)
                .map((t) => t.name)
                .join(', ')}`;
        }
        const t = techs.find((x) => x.name === active.name)!;
        return t.projects.length
            ? `${t.name} · ${t.projects.map((id) => titleOf(id)).join(', ')}`
            : t.name;
    })();

    // The journey keeps the map in step with the project it is showing.
    useEffect(() => {
        const onTrace = (e: Event) => {
            const id = (e as CustomEvent<{ id: string | null }>).detail?.id;
            setPinned(id ? { kind: 'project', id } : null);
        };
        window.addEventListener('stack-trace', onTrace);
        return () => window.removeEventListener('stack-trace', onTrace);
    }, []);

    // Phones: "Explore full network" opens the labelled wheel full-screen,
    // pannable. Escape closes it; the page behind is locked meanwhile.
    const [fullOpen, setFullOpen] = useState(false);
    const fullOpenerRef = useRef<HTMLButtonElement>(null);
    const fullScrollRef = useRef<HTMLDivElement>(null);
    const fullCloseRef = useRef<HTMLButtonElement>(null);
    useEffect(() => {
        if (!fullOpen) return;
        const root = document.documentElement;
        const previous = root.style.overflow;
        root.style.overflow = 'hidden';
        const scroller = fullScrollRef.current;
        if (scroller) {
            // Start centred on the wheel
            scroller.scrollLeft = (scroller.scrollWidth - scroller.clientWidth) / 2;
            scroller.scrollTop = (scroller.scrollHeight - scroller.clientHeight) / 2;
        }
        fullCloseRef.current?.focus();
        const opener = fullOpenerRef.current;
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setFullOpen(false);
        };
        document.addEventListener('keydown', onKey);
        return () => {
            document.removeEventListener('keydown', onKey);
            root.style.overflow = previous;
            opener?.focus();
        };
    }, [fullOpen]);

    const clearSelection = () => {
        setPinned(null);
        setHover(null);
    };

    const togglePin = (next: NonNullable<Active>) =>
        setPinned((cur) =>
            cur && JSON.stringify(cur) === JSON.stringify(next) ? null : next,
        );

    const hoverProps = (next: NonNullable<Active>) => ({
        onMouseEnter: () => setHover(next),
        onMouseLeave: () => setHover(null),
    });

    // The project–technology wheel. `full`: the labelled version, used by
    // the phones' "Explore full network" view
    const wheelSvg = (full: boolean) => (
                    <svg
                        className={full ? `${styles.wheel} ${styles.wheelFull}` : styles.wheel}
                        data-active={lit ? 'true' : 'false'}
                        viewBox={compact && !full ? COMPACT_VIEWBOX : `0 0 ${SIZE} ${SIZE}`}
                        role="img"
                        aria-label={`${dict.featuredWork.chartTitle}: ${projects
                            .map(
                                (p) =>
                                    `${titleOf(p.id)}: ${p.technologies.join(', ')}`,
                            )
                            .join('; ')}`}
                    >
                        <circle cx={C} cy={C} r={R_TECH} className={styles.orbit} />
                        <circle
                            cx={C}
                            cy={C}
                            r={R_PROJECT}
                            className={styles.orbit}
                        />
    
                        {/* Links */}
                        <g data-active={!!lit}>
                            {techs.flatMap((t) =>
                                t.projects.map((id) => {
                                    const p = projects.find((x) => x.id === id)!;
                                    return (
                                        <path
                                            key={`${id}-${t.name}`}
                                            d={linkPath(p.angle, t.angle)}
                                            className={styles.link}
                                            data-area={t.area}
                                            data-lit={linkLit(id, t.name)}
                                        />
                                    );
                                }),
                            )}
                        </g>
    
                        {/* Technologies */}
                        {techs.map((t) => {
                            const dot = polar(R_TECH, t.angle);
                            const label = polar(R_TECH + 18, t.angle);
                            const flip = Math.cos(t.angle * DEG) < 0;
                            return (
                                <g
                                    key={t.name}
                                    className={styles.tech}
                                    data-lit={!lit || lit.techs.has(t.name)}
                                    {...hoverProps({ kind: 'tech', name: t.name })}
                                    onClick={() =>
                                        togglePin({ kind: 'tech', name: t.name })
                                    }
                                >
                                    <circle
                                        cx={dot.x}
                                        cy={dot.y}
                                        r={t.projects.length ? 5 + t.projects.length * 2.5 : 4}
                                        className={styles.techDot}
                                        data-area={t.area}
                                        data-used={t.projects.length > 0}
                                    />
                                    <text
                                        x={label.x}
                                        y={label.y}
                                        className={styles.techLabel}
                                        textAnchor={flip ? 'end' : 'start'}
                                        dominantBaseline="middle"
                                        transform={`rotate(${flip ? t.angle + 180 : t.angle} ${label.x} ${label.y})`}
                                    >
                                        {t.name}
                                    </text>
                                </g>
                            );
                        })}
    
                        {/* Projects: click pins the project's trace */}
                        {projects.map((p) => {
                            const n = polar(R_PROJECT, p.angle);
                            const lines = wrapTitle(titleOf(p.id));
                            const w =
                                Math.max(...lines.map((l) => l.length)) * 9 + 28;
                            const h = lines.length * LINE + 18;
                            return (
                                <g
                                    key={p.id}
                                    className={styles.project}
                                    data-lit={!lit || lit.projects.has(p.id)}
                                    {...hoverProps({ kind: 'project', id: p.id })}
                                    onClick={() =>
                                        togglePin({ kind: 'project', id: p.id })
                                    }
                                >
                                    <title>{titleOf(p.id)}</title>
                                    <rect
                                        x={n.x - w / 2}
                                        y={n.y - h / 2}
                                        width={w}
                                        height={h}
                                        rx={12}
                                        className={styles.projectDot}
                                    />
                                    {/* Phones: a marker in place of the box */}
                                    <circle
                                        cx={n.x}
                                        cy={n.y}
                                        r={18}
                                        className={styles.projectPin}
                                    />
                                    <text
                                        x={n.x}
                                        y={n.y - ((lines.length - 1) * LINE) / 2}
                                        className={styles.projectLabel}
                                        textAnchor="middle"
                                        dominantBaseline="central"
                                    >
                                        {lines.map((line, k) => (
                                            <tspan
                                                key={k}
                                                x={n.x}
                                                dy={k === 0 ? 0 : LINE}
                                            >
                                                {line}
                                            </tspan>
                                        ))}
                                    </text>
                                </g>
                            );
                        })}
                    </svg>
    );

    return (
        <figure className={styles.figure}>
            <div className={styles.header}>
                <figcaption className={styles.title}>
                    {dict.featuredWork.chartTitle}
                </figcaption>
                {/* Two views of one stack: by project, or by work span */}
                <div className={styles.views}>
                    {(
                        [
                            ['projects', dict.featuredWork.viewProjects],
                            ['spans', dict.skills.workSpans],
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

            <div className={styles.layout}>
                <div className={styles.side}>
                {/* Project list: the keyboard and touch way in */}
                <ol ref={projectListRef} className={styles.projectList}>
                    {projects.map((p) => {
                        const next = { kind: 'project', id: p.id } as const;
                        return (
                            <li key={p.id}>
                                <button
                                    type="button"
                                    className={styles.projectButton}
                                    data-project={p.id}
                                    data-lit={!lit || lit.projects.has(p.id)}
                                    aria-pressed={
                                        pinned?.kind === 'project' &&
                                        pinned.id === p.id
                                    }
                                    {...hoverProps(next)}
                                    onFocus={() => setHover(next)}
                                    onBlur={() => setHover(null)}
                                    onClick={() => togglePin(next)}
                                >
                                    {titleOf(p.id)}
                                </button>
                            </li>
                        );
                    })}
                </ol>

                {/* What the work spans beyond any one stack */}
                <p className={styles.sideLabel}>{dict.skills.workSpans}</p>
                <ul
                    id={spansId}
                    className={`${styles.spans} ${compact ? spanList.animationClass : ''}`}
                >
                    {visibleSpans.map((key) => {
                        const label = dict.skills.spanItems[key];
                        // Technical spans light their technologies.
                        if (!SPAN_TECH[key])
                            return (
                                <li key={key} className={styles.span}>
                                    {label}
                                </li>
                            );
                        const next = { kind: 'cluster', key } as const;
                        return (
                            <li key={key}>
                                <button
                                    type="button"
                                    className={`${styles.span} ${styles.spanButton}`}
                                    data-lit={
                                        active?.kind !== 'cluster' ||
                                        active.key === key
                                    }
                                    aria-pressed={
                                        pinned?.kind === 'cluster' &&
                                        pinned.key === key
                                    }
                                    {...hoverProps(next)}
                                    onFocus={() => setHover(next)}
                                    onBlur={() => setHover(null)}
                                    onClick={() => togglePin(next)}
                                >
                                    {label}
                                </button>
                            </li>
                        );
                    })}
                    {compact && spanList.hasMore && (
                        <li>
                            <ShowMoreButton
                                list={spanList}
                                controls={spansId}
                                dict={dict}
                                className={styles.moreChip}
                            />
                        </li>
                    )}
                </ul>
                </div>

                {view === 'spans' ? (
                    <Clusters
                        dict={dict}
                        areaOf={(name) =>
                            techs.find((t) => t.name === name)?.area ??
                            'interests'
                        }
                        litTechs={lit?.techs ?? null}
                        clusterLabel={clusterLabel}
                        hoverProps={hoverProps}
                        onPin={togglePin}
                    />
                ) : (
                    wheelSvg(false)
                )}

                {/* Small screens: the same tracing, as tags */}
                <ul
                    id={tagsId}
                    className={`${styles.tagCloud} ${compact ? tagList.animationClass : ''}`}
                >
                    {visibleTags.map((t) => (
                        <li key={t.name}>
                            <button
                                type="button"
                                className={styles.tag}
                                data-lit={!lit || lit.techs.has(t.name)}
                                aria-pressed={
                                    pinned?.kind === 'tech' &&
                                    pinned.name === t.name
                                }
                                onClick={() =>
                                    togglePin({ kind: 'tech', name: t.name })
                                }
                            >
                                <span
                                    className={styles.swatch}
                                    data-area={t.area}
                                />
                                {t.name}
                            </button>
                        </li>
                    ))}
                    {compact && tagList.hasMore && (
                        <li>
                            <ShowMoreButton
                                list={tagList}
                                controls={tagsId}
                                dict={dict}
                                className={styles.moreChip}
                            />
                        </li>
                    )}
                </ul>
            </div>

            {compact ? (
                <div className={styles.selection} aria-live="polite">
                    {active?.kind === 'project' ? (
                        (() => {
                            const info = dict.featuredWork.projects[active.id];
                            return (
                                <>
                                    <p className={styles.selectionMeta}>
                                        {[info.category, info.status]
                                            .filter(Boolean)
                                            .join(' · ')}
                                    </p>
                                    <h3 className={styles.selectionTitle}>
                                        {info.title}
                                    </h3>
                                    {info.impact[0] && (
                                        <p className={styles.selectionText}>
                                            {info.impact[0]}
                                        </p>
                                    )}
                                </>
                            );
                        })()
                    ) : active?.kind === 'tech' ? (
                        (() => {
                            const t = techs.find((x) => x.name === active.name)!;
                            return (
                                <>
                                    <p className={styles.selectionMeta}>
                                        <span
                                            className={styles.swatch}
                                            data-area={t.area}
                                        />
                                        {areaLabel(t.area)}
                                    </p>
                                    <h3 className={styles.selectionTitle}>
                                        {t.name}
                                    </h3>
                                    {t.projects.length > 0 && (
                                        <>
                                            <p className={styles.selectionText}>
                                                {dict.featuredWork.usedIn}
                                            </p>
                                            <ul className={styles.usedIn}>
                                                {t.projects.map((id) => (
                                                    <li key={id}>
                                                        <button
                                                            type="button"
                                                            className={styles.usedInButton}
                                                            onClick={() => {
                                                                setHover(null);
                                                                setPinned({
                                                                    kind: 'project',
                                                                    id,
                                                                });
                                                            }}
                                                        >
                                                            {titleOf(id)}
                                                        </button>
                                                    </li>
                                                ))}
                                            </ul>
                                        </>
                                    )}
                                </>
                            );
                        })()
                    ) : active ? (
                        <p className={styles.selectionText}>{caption}</p>
                    ) : (
                        <p className={styles.selectionHint}>
                            {dict.featuredWork.chartHintTouch}
                        </p>
                    )}
                    <div className={styles.selectionActions}>
                        {active && (
                            <button
                                type="button"
                                className={styles.selectionAction}
                                onClick={clearSelection}
                            >
                                {dict.featuredWork.clearSelection}
                            </button>
                        )}
                        {view !== 'spans' && (
                            <button
                                ref={fullOpenerRef}
                                type="button"
                                className={styles.selectionAction}
                                onClick={() => setFullOpen(true)}
                            >
                                {dict.featuredWork.exploreFullNetwork}
                            </button>
                        )}
                    </div>
                </div>
            ) : (
                <p className={styles.caption} aria-live="polite">
                    {caption}
                </p>
            )}

            {fullOpen &&
                createPortal(
                    <div
                        className={styles.fullOverlay}
                        role="dialog"
                        aria-modal="true"
                        aria-label={dict.featuredWork.chartTitle}
                    >
                        <div className={styles.fullHeader}>
                            <p className={styles.title}>
                                {dict.featuredWork.chartTitle}
                            </p>
                            <button
                                ref={fullCloseRef}
                                type="button"
                                className={styles.selectionAction}
                                onClick={() => setFullOpen(false)}
                            >
                                {dict.featuredWork.closeFullNetwork}
                            </button>
                        </div>
                        <div ref={fullScrollRef} className={styles.fullScroller}>
                            {wheelSvg(true)}
                        </div>
                        <p className={styles.fullCaption} aria-live="polite">
                            {active ? caption : dict.featuredWork.chartHintTouch}
                        </p>
                    </div>,
                    document.body,
                )}

            {/* Pointing at an area lights its nodes on the ring */}
            <ul className={styles.legend}>
                {STACK_AREAS.map((area) => {
                    const next = { kind: 'area', area } as const;
                    return (
                        <li key={area}>
                            <button
                                type="button"
                                className={styles.legendItem}
                                data-lit={
                                    active?.kind !== 'area' ||
                                    active.area === area
                                }
                                {...hoverProps(next)}
                                onFocus={() => setHover(next)}
                                onBlur={() => setHover(null)}
                                onClick={() => togglePin(next)}
                            >
                                <span
                                    className={styles.swatch}
                                    data-area={area}
                                />
                                {areaLabel(area)}
                            </button>
                        </li>
                    );
                })}
            </ul>
        </figure>
    );
}
