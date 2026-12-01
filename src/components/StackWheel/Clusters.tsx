'use client';

import { hierarchy, pack, type HierarchyCircularNode } from 'd3-hierarchy';
import {
    STACK_CLUSTERS,
    type StackArea,
    type StackCluster,
} from '@/data/portfolio/stack';
import type { Dictionary } from '@/types/dictionary';
import type { Active } from './index';
import styles from './StackWheel.module.css';

/*
 * The stack packed into bubbles by work span: each work span is a bubble
 * holding its technologies, Platform Engineering holds its four sub-spans,
 * and the spans with no technology sit together as their own small bubbles.
 * Bubble size follows how many technologies it holds.
 */

const SIZE = 1000;

interface Datum {
    key: string;
    kind: 'root' | StackCluster['kind'] | 'tech';
    children?: Datum[];
}

function toDatum(c: StackCluster): Datum {
    return {
        key: c.key,
        kind: c.kind,
        children: [
            ...(c.techs ?? []).map((t) => ({ key: t, kind: 'tech' as const })),
            ...(c.children ?? []).map(toDatum),
        ],
    };
}

// The data is static, so the packing is computed once.
const ROOT = pack<Datum>()
    .size([SIZE, SIZE])
    // Room inside each cluster for its label above its contents.
    .padding((n) => (n.depth === 0 ? 18 : 22))(
    hierarchy<Datum>({
        key: 'root',
        kind: 'root',
        children: STACK_CLUSTERS.map(toDatum),
    })
        .sum((d) => (d.kind === 'tech' || d.kind === 'practice' ? 1 : 0))
        .sort((a, b) => (b.value ?? 0) - (a.value ?? 0)),
);
const NODES = ROOT.descendants().filter((n) => n.depth > 0);
const BUBBLES = NODES.filter(
    (n) => n.data.kind === 'span' || n.data.kind === 'group',
);
const LEAVES = NODES.filter(
    (n) => n.data.kind === 'tech' || n.data.kind === 'practice',
);

/* A label as at most three short lines. */
function wrap(text: string, max: number): string[] {
    const lines: string[] = [];
    for (const word of text.split(' ')) {
        const cur = lines[lines.length - 1];
        if (cur !== undefined && (cur + ' ' + word).length <= max)
            lines[lines.length - 1] = cur + ' ' + word;
        else lines.push(word);
    }
    return lines.length <= 3 ? lines : [...lines.slice(0, 2), `${lines[2]}…`];
}

interface Props {
    dict: Dictionary;
    areaOf: (tech: string) => StackArea;
    litTechs: Set<string> | null;
    clusterLabel: (key: string) => string;
    hoverProps: (next: NonNullable<Active>) => {
        onMouseEnter: () => void;
        onMouseLeave: () => void;
    };
    onPin: (next: NonNullable<Active>) => void;
}

export default function Clusters({
    dict,
    areaOf,
    litTechs,
    clusterLabel,
    hoverProps,
    onPin,
}: Props) {
    // A cluster takes the area most of its technologies share; one with no
    // technology (Leadership & delivery) takes the accent.
    const clusterArea = (n: HierarchyCircularNode<Datum>) => {
        const counts = new Map<string, number>();
        for (const l of n.leaves())
            if (l.data.kind === 'tech') {
                const a = areaOf(l.data.key);
                counts.set(a, (counts.get(a) ?? 0) + 1);
            }
        return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'leadership';
    };

    const lit = (n: HierarchyCircularNode<Datum>) =>
        !litTechs ||
        n
            .leaves()
            .some((l) => l.data.kind === 'tech' && litTechs.has(l.data.key));

    return (
        <svg
            className={styles.wheel}
            viewBox={`0 0 ${SIZE} ${SIZE}`}
            role="img"
            aria-label={`${dict.skills.workSpans}: ${STACK_CLUSTERS.map((c) =>
                clusterLabel(c.key),
            ).join(', ')}`}
        >
            {/* Clusters first, so their technologies draw on top */}
            {BUBBLES.map((n) => {
                const next = { kind: 'cluster', key: n.data.key } as const;
                const top = n.depth === 1;
                return (
                    <g
                        key={n.data.key}
                        className={styles.cluster}
                        data-area={clusterArea(n)}
                        data-lit={lit(n)}
                        data-top={top}
                        {...hoverProps(next)}
                        onClick={() => onPin(next)}
                    >
                        <circle
                            cx={n.x}
                            cy={n.y}
                            r={n.r}
                            className={styles.clusterBubble}
                        />
                    </g>
                );
            })}

            {LEAVES.map((n) => {
                const isTech = n.data.kind === 'tech';
                const label = isTech ? n.data.key : clusterLabel(n.data.key);
                const lines = wrap(label, 11);
                const size = Math.min(15, n.r * 0.42);
                const next = isTech
                    ? ({ kind: 'tech', name: n.data.key } as const)
                    : ({ kind: 'practice', key: n.data.key } as const);
                return (
                    <g
                        key={n.data.key}
                        className={styles.leaf}
                        data-kind={n.data.kind}
                        data-area={isTech ? areaOf(n.data.key) : undefined}
                        data-lit={
                            !litTechs || (isTech && litTechs.has(n.data.key))
                        }
                        {...hoverProps(next)}
                        onClick={() => onPin(next)}
                    >
                        <circle
                            cx={n.x}
                            cy={n.y}
                            r={n.r}
                            className={styles.leafBubble}
                        />
                        <text
                            x={n.x}
                            y={n.y - ((lines.length - 1) * size * 1.15) / 2}
                            textAnchor="middle"
                            dominantBaseline="central"
                            className={styles.leafLabel}
                            style={{ fontSize: size }}
                        >
                            {lines.map((line, k) => (
                                <tspan
                                    key={k}
                                    x={n.x}
                                    dy={k === 0 ? 0 : size * 1.15}
                                >
                                    {line}
                                </tspan>
                            ))}
                        </text>
                    </g>
                );
            })}

            {/* Cluster names last, so no bubble covers them */}
            {BUBBLES.map((n) => (
                <text
                    key={n.data.key}
                    x={n.x}
                    y={n.y - n.r + (n.depth === 1 ? 20 : 16)}
                    textAnchor="middle"
                    className={styles.clusterLabel}
                    data-top={n.depth === 1}
                    data-lit={lit(n)}
                >
                    {clusterLabel(n.data.key)}
                </text>
            ))}
        </svg>
    );
}
