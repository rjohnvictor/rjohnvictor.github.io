import type { MetadataRoute } from 'next';
import { PERSONAL } from '@/data/portfolio/personal';
import { YEARS_EXPERIENCE } from '@/data/portfolio/career';

export default function manifest(): MetadataRoute.Manifest {
    return {
        name: 'R John Victor',
        short_name: PERSONAL.shortName,
        description:
            `R John Victor is a Solutions Engineer with ${YEARS_EXPERIENCE}+ years of experience building enterprise software, cloud-native platforms, and scalable full-stack applications using React, Next.js, NestJS, Go, AWS, Kubernetes, and TypeScript.`,
        start_url: '/',
        display: 'standalone',
        background_color: '#0b0f19',
        theme_color: '#0b0f19',
        icons: [
            {
                src: '/icon-192.png',
                sizes: '192x192',
                type: 'image/png',
                purpose: 'any',
            },
            {
                src: '/icon.png',
                sizes: '512x512',
                type: 'image/png',
                purpose: 'any',
            },
            {
                src: '/apple-icon.png',
                sizes: '180x180',
                type: 'image/png',
            },
        ],
    };
}
