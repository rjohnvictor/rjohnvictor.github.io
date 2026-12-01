// Which skill area each featured-project technology belongs to, for the
// stack map in Featured Work. Area keys are SKILLS category keys, so their
// labels come from the dictionary. Databases and APIs fold into backend:
// the map can only keep three hues apart (plus grey), see StackWheel.
export type StackArea = 'frontend' | 'backend' | 'cloudDevops' | 'interests';

export const STACK_AREAS: StackArea[] = [
    'frontend',
    'backend',
    'cloudDevops',
    'interests',
];

export const TECH_AREA: Record<string, StackArea> = {
    'React': 'frontend',
    'Next.js': 'frontend',
    'Angular': 'frontend',
    'TypeScript': 'frontend',
    'D3.js': 'frontend',
    'Highcharts': 'frontend',
    'ExcelJS': 'frontend',
    'Dashboard': 'frontend',
    'Node.js': 'backend',
    'NestJS': 'backend',
    'REST APIs': 'backend',
    'MongoDB': 'backend',
    'Server-Sent Events (SSE)': 'backend',
    'Integrations': 'backend',
    'AWS': 'cloudDevops',
    'Docker': 'cloudDevops',
    'Kubernetes': 'cloudDevops',
    'GitHub Actions': 'cloudDevops',
    'ArgoCD': 'cloudDevops',
    'Helm': 'cloudDevops',
    'Kustomize': 'cloudDevops',
    'Leiden': 'interests',
    'Graph Algorithms': 'interests',
    'LLM Vision': 'interests',
    'MCP': 'interests',
    'Web Crawlers': 'interests',
};

// The work spans as clusters of the stack, the single source for the stack
// map's work-span filters and its bubble view. Every technology sits in
// exactly one cluster, so the bubbles pack without overlap; a span's
// technologies include those of its sub-clusters.
//   kind 'span'     a work span (label: dict.skills.spanItems[key])
//   kind 'group'    not a work span (label: dict.featuredWork[key])
//   kind 'practice' a work span with no technology, drawn as its own bubble
export interface StackCluster {
    key: string;
    kind: 'span' | 'group' | 'practice';
    techs?: string[];
    children?: StackCluster[];
}

export const STACK_CLUSTERS: StackCluster[] = [
    {
        key: 'platformEngineering',
        kind: 'span',
        techs: ['Platform Engineering'],
        children: [
            {
                key: 'kubernetes',
                kind: 'span',
                techs: ['Kubernetes', 'Helm', 'Kustomize'],
            },
            { key: 'gitOps', kind: 'span', techs: ['ArgoCD'] },
            { key: 'cicd', kind: 'span', techs: ['GitHub Actions', 'CI/CD'] },
            {
                key: 'devOps',
                kind: 'span',
                techs: ['Docker', 'Terraform', 'Linux', 'AWS'],
            },
        ],
    },
    {
        key: 'solutionArchitecture',
        kind: 'span',
        techs: [
            'Node.js',
            'NestJS',
            'Express',
            'Golang',
            'Python',
            'REST APIs',
            'Server-Sent Events (SSE)',
            'Integrations',
            'Distributed Systems',
            'MongoDB',
            'PostgreSQL',
            'MySQL',
        ],
    },
    {
        key: 'uxui',
        kind: 'span',
        techs: [
            'React',
            'Next.js',
            'Angular',
            'TypeScript',
            'JavaScript',
            'HTML5',
            'CSS3',
            'MUI',
            'NgRx',
            'Redux',
            'Zustand',
            'TanStack Query',
            'D3.js',
            'Highcharts',
            'ExcelJS',
            'Dashboard',
        ],
    },
    { key: 'security', kind: 'span', techs: ['OIDC', 'Auth & Authorization'] },
    {
        key: 'clusterAi',
        kind: 'group',
        techs: [
            'AI / LLMs',
            'MCP',
            'RAG',
            'LangChain',
            'LLM Vision',
            'Web Crawlers',
            'Leiden',
            'Graph Algorithms',
        ],
    },
    {
        key: 'clusterLeadership',
        kind: 'group',
        children: [
            { key: 'technicalLeadership', kind: 'practice' },
            { key: 'mentoring', kind: 'practice' },
            { key: 'hiring', kind: 'practice' },
            { key: 'productOwnership', kind: 'practice' },
            { key: 'fullSdlc', kind: 'practice' },
            { key: 'customerFacingProducts', kind: 'practice' },
        ],
    },
];

/* Every technology under a cluster, its sub-clusters included. */
export function clusterTechs(cluster: StackCluster): string[] {
    return [
        ...(cluster.techs ?? []),
        ...(cluster.children ?? []).flatMap(clusterTechs),
    ];
}

/* Cluster key (work span or group) → its technologies, where it has any. */
export const SPAN_TECH: Partial<Record<string, string[]>> = Object.fromEntries(
    (function walk(list: StackCluster[]): [string, string[]][] {
        return list.flatMap((c) => [
            ...(c.kind !== 'practice'
                ? [[c.key, clusterTechs(c)] as [string, string[]]]
                : []),
            ...walk(c.children ?? []),
        ]);
    })(STACK_CLUSTERS),
);
