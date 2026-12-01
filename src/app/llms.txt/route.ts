import { CAREER_START, yearsSince } from '@/data/portfolio/career';

// Rendered on every request, so the years of experience are always current.
export const dynamic = 'force-dynamic';

export function GET() {
    // Computed per request: YEARS_EXPERIENCE is fixed when its module loads
    const years = yearsSince(CAREER_START);
    const body = `# R John Victor Portfolio

> Solutions Engineer portfolio focused on full-stack, platform, cloud, and real-time systems engineering.

R John Victor is a Solutions Engineer with ${years}+ years of experience building enterprise software, cloud-native platforms, and scalable full-stack applications.

## Primary Pages

- [Home](https://www.rjohnvictor.com/): Canonical root
- [Home (English)](https://www.rjohnvictor.com/en): Main localized entry point
- [Home (Hindi)](https://www.rjohnvictor.com/hi): Hindi localized entry point
- [Home (Tamil)](https://www.rjohnvictor.com/ta): Tamil localized entry point

## Navigation Anchors (EN)

- [About](https://www.rjohnvictor.com/en#about): Background and quick facts
- [Experience](https://www.rjohnvictor.com/en#experience): Career journey from school to Solutions Engineer, education included
- [Featured Work](https://www.rjohnvictor.com/en#featured-work): Flagship projects and the technology stack by project and by work span
- [Achievements](https://www.rjohnvictor.com/en#achievements): Impact delivered, from challenge to outcome
- [Technical Contributions](https://www.rjohnvictor.com/en#technical-contributions): Engineering/platform contributions
- [Philosophy](https://www.rjohnvictor.com/en#philosophy): Principles and approach
- [Contact](https://www.rjohnvictor.com/en#contact): Contact and profile links

## Structured Resources

- [sitemap.xml](https://www.rjohnvictor.com/sitemap.xml): Crawlable URL inventory
- [robots.txt](https://www.rjohnvictor.com/robots.txt): Crawl directives
- [manifest.webmanifest](https://www.rjohnvictor.com/manifest.webmanifest): PWA metadata

## Contact

- [Email](mailto:johnvictor2406@gmail.com): Direct contact
- [GitHub](https://github.com/rjohnvictor): Source and engineering profile
- [LinkedIn](https://www.linkedin.com/in/r-john-victor-295a6382): Professional profile

## Optional

- [Apple Icon](https://www.rjohnvictor.com/apple-icon.png): Touch icon asset
- [Site Icon](https://www.rjohnvictor.com/icon.png): PNG icon asset
`;
    return new Response(body, {
        headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
}
