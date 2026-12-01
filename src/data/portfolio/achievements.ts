export const ACHIEVEMENT_IDS = [
    'deliveryScale',
    'dashboardPrograms',
    'widgetArchitecture',
    'segmentTracking',
    'rabbitmqOnboarding',
    'fullstackOwnership',
    'onboardingApis',
    'cicdMigration',
    'gitopsAdoption',
    'securityMigrations',
];

// The impact board's columns, in order, and which achievement sits in each.
// Every achievement appears exactly once; move one by moving its id.
export const IMPACT_STAGES = [
    {
        id: 'challenge',
        items: ['securityMigrations', 'cicdMigration', 'rabbitmqOnboarding'],
    },
    {
        id: 'build',
        items: ['widgetArchitecture', 'segmentTracking', 'onboardingApis'],
    },
    { id: 'scale', items: ['gitopsAdoption', 'dashboardPrograms'] },
    { id: 'outcome', items: ['deliveryScale', 'fullstackOwnership'] },
] as const satisfies readonly {
    id: string;
    items: readonly (typeof ACHIEVEMENT_IDS)[number][];
}[];

// Which theme of the impact subtitle each achievement belongs to.
export const ACHIEVEMENT_THEMES = {
    securityMigrations: 'platform',
    cicdMigration: 'platform',
    gitopsAdoption: 'platform',
    rabbitmqOnboarding: 'architecture',
    widgetArchitecture: 'architecture',
    segmentTracking: 'architecture',
    onboardingApis: 'delivery',
    dashboardPrograms: 'delivery',
    deliveryScale: 'delivery',
    fullstackOwnership: 'leadership',
} as const satisfies Record<
    (typeof ACHIEVEMENT_IDS)[number],
    'architecture' | 'delivery' | 'platform' | 'leadership'
>;

export const IMPACT_THEMES = [
    'architecture',
    'delivery',
    'platform',
    'leadership',
] as const;
