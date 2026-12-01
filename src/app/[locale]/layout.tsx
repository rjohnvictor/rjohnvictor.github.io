import type { Metadata } from 'next';
import { Geist, Geist_Mono, Roboto } from 'next/font/google';
import localFont from 'next/font/local';
import '../globals.css';
import '@/components/rjv-theme/rjv-theme.css';
import { THEME_COLOR, themeInitScript } from '@/components/rjv-theme/theme-init';
import DeferredVisualEffects from '@/components/DeferredVisualEffects';
import { Analytics } from '@vercel/analytics/next';
import { SpeedInsights } from '@vercel/speed-insights/next';
import { YEARS_EXPERIENCE } from '@/data/portfolio/career';

const geistSans = Geist({ variable: '--font-geist-sans', subsets: ['latin'] });
const geistMono = Geist_Mono({
    variable: '--font-geist-mono',
    subsets: ['latin'],
});
const roboto = Roboto({
    variable: '--font-roboto',
    subsets: ['latin'],
    weight: ['300', '400', '500', '700'],
});
const materialSymbols = localFont({
    src: '../../../public/fonts/MaterialSymbolsOutlined.ttf',
    variable: '--font-material-symbols',
    display: 'swap',
    preload: true,
});

const BASE_URL = 'https://www.rjohnvictor.com';

const BRAND_NAME = 'R John Victor';
const SEO_TITLE =
    'R John Victor | Solutions Engineer | Full Stack, Cloud & Platform, AI';
const DESCRIPTION =
    `R John Victor is a Solutions Engineer with ${YEARS_EXPERIENCE}+ years of experience designing and delivering enterprise software end to end: full-stack applications, cloud-native platforms, and AI integration, using React, Next.js, NestJS, Go, AWS, Kubernetes, and TypeScript.`;
const SOCIAL_IMAGE_PATH = '/opengraph-image';
const SOCIAL_IMAGE_FALLBACK_PATH = '/og-fallback.png';
const SOCIAL_IMAGE_URL = `${BASE_URL}${SOCIAL_IMAGE_PATH}`;
const SOCIAL_IMAGE_FALLBACK_URL = `${BASE_URL}${SOCIAL_IMAGE_FALLBACK_PATH}`;
const SOCIAL_IMAGE_ALT =
    'R John Victor - Solutions Engineer: Full Stack, Cloud & Platform, AI';

export async function generateStaticParams() {
    return [{ locale: 'en' }, { locale: 'hi' }, { locale: 'ta' }];
}

export async function generateMetadata({
    params,
}: {
    params: Promise<{ locale: string }>;
}): Promise<Metadata> {
    await params;
    const canonicalLocale = 'en';

    return {
        metadataBase: new URL(BASE_URL),
        title: {
            default: SEO_TITLE,
            template: `%s | ${BRAND_NAME}`,
        },
        applicationName: BRAND_NAME,
        description: DESCRIPTION,
        icons: {
            icon: [
                { url: '/favicon.ico', sizes: 'any' },
                { url: '/icon.png', type: 'image/png', sizes: '512x512' },
                { url: '/icon-192.png', type: 'image/png', sizes: '192x192' },
            ],
            shortcut: ['/favicon.ico'],
            apple: [
                {
                    url: '/apple-icon.png',
                    sizes: '180x180',
                    type: 'image/png',
                },
            ],
        },
        manifest: '/manifest.webmanifest',
        keywords: [
            'Full Stack Engineer',
            'React',
            'Next.js',
            'Node.js',
            'TypeScript',
            'AWS',
            'Kubernetes',
            'NestJS',
            'Go',
            'Golang',
            'Software Engineer',
            'India',
            'Bangalore',
            'Web Developer',
            'Cloud Engineer',
        ],
        authors: [{ name: 'R John Victor', url: BASE_URL }],
        creator: 'R John Victor',
        robots: {
            index: true,
            follow: true,
            googleBot: {
                'index': true,
                'follow': true,
                'max-image-preview': 'large',
                'max-snippet': -1,
            },
        },
        openGraph: {
            title: SEO_TITLE,
            description: DESCRIPTION,
            url: `${BASE_URL}/${canonicalLocale}`,
            siteName: BRAND_NAME,
            locale: 'en_US',
            type: 'website',
            images: [
                {
                    url: SOCIAL_IMAGE_FALLBACK_URL,
                    width: 512,
                    height: 512,
                    alt: SOCIAL_IMAGE_ALT,
                },
                {
                    url: SOCIAL_IMAGE_URL,
                    width: 1200,
                    height: 630,
                    alt: SOCIAL_IMAGE_ALT,
                },
            ],
        },
        twitter: {
            card: 'summary_large_image',
            title: SEO_TITLE,
            description: DESCRIPTION,
            site: '@rjohnvictor',
            creator: '@rjohnvictor',
            images: [SOCIAL_IMAGE_FALLBACK_URL, SOCIAL_IMAGE_URL],
        },
        category: 'technology',
        other: {
            'og:image:alt': SOCIAL_IMAGE_ALT,
            'og:image:secure_url': SOCIAL_IMAGE_FALLBACK_URL,
            'og:image:type': 'image/png',
            'og:image:width': '512',
            'og:image:height': '512',
            'twitter:image:alt': SOCIAL_IMAGE_ALT,
            'twitter:domain': 'rjohnvictor.com',
            'apple-mobile-web-app-capable': 'yes',
            'apple-mobile-web-app-status-bar-style': 'black-translucent',
        },
        alternates: {
            canonical: `${BASE_URL}/${canonicalLocale}`,
            languages: {
                en: `${BASE_URL}/en`,
                hi: `${BASE_URL}/hi`,
                ta: `${BASE_URL}/ta`,
            },
        },
    };
}

export default async function LocaleLayout({
    children,
    params,
}: {
    children: React.ReactNode;
    params: Promise<{ locale: string }>;
}) {
    const { locale } = await params;
    const supportedLocales = new Set(['en', 'hi', 'ta']);
    const lang = supportedLocales.has(locale) ? locale : 'en';

    return (
        <html
            lang={lang}
            className={`${geistSans.variable} ${geistMono.variable} ${roboto.variable} ${materialSymbols.variable} h-full`}
            suppressHydrationWarning
        >
            <head>
                {/* Theme before first paint: the script reads this meta, so it comes first */}
                <meta
                    name="theme-color"
                    content={THEME_COLOR.dark}
                    // The init script below rewrites this before hydration
                    suppressHydrationWarning
                />
                <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
                <meta
                    name="google-site-verification"
                    content="MxXAQCIeZFRhVIkCUqasbQ8GGaNNErFrLdM9LCVoc2s"
                />
                {/* JSON-LD structured data — Person schema */}
                <script
                    type="application/ld+json"
                    dangerouslySetInnerHTML={{
                        __html: JSON.stringify({
                            '@context': 'https://schema.org',
                            '@type': 'Person',
                            'name': 'R John Victor',
                            'url': BASE_URL,
                            'jobTitle': 'Solutions Engineer',
                            'description': DESCRIPTION,
                            'knowsAbout': [
                                'React',
                                'Next.js',
                                'Angular',
                                'TypeScript',
                                'Node.js',
                                'NestJS',
                                'Go',
                                'AWS',
                                'Kubernetes',
                                'Docker',
                                'PostgreSQL',
                            ],
                            'address': {
                                '@type': 'PostalAddress',
                                'addressLocality': 'Bangalore',
                                'addressCountry': 'IN',
                            },
                            'sameAs': [
                                'https://github.com/rjohnvictor',
                                'https://linkedin.com/in/rjohnvictor',
                            ],
                        }),
                    }}
                />
            </head>
            <body className="min-h-full flex flex-col">
                <DeferredVisualEffects />
                {children}
                <Analytics />
                <SpeedInsights />
            </body>
        </html>
    );
}
