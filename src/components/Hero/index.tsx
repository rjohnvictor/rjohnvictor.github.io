'use client';

import { useRef } from 'react';
import { PERSONAL } from '@/data/portfolio/personal';
import { STATS } from '@/data/portfolio/impact';
import { YEARS_EXPERIENCE } from '@/data/portfolio/career';
import type { Dictionary } from '@/types/dictionary';
import { AboutAside } from '@/components/About';
import styles from './Hero.module.css';

interface Props {
    dict: Dictionary;
}

export default function Hero({ dict }: Props) {
    const dotRef = useRef<HTMLDivElement>(null);
    return <HeroProfessional dict={dict} dotRef={dotRef} />;
}

function HeroProfessional({
    dict,
    dotRef,
}: Props & { dotRef: React.RefObject<HTMLDivElement | null> }) {
    return (
        <section id="hero" className={styles.professionalSection}>
            <div
                ref={dotRef}
                className={styles.professionalGlowOverlay}
                onMouseMove={(e) => {
                    if (!dotRef.current) return;
                    const x = (e.clientX / window.innerWidth) * 100;
                    const y = (e.clientY / window.innerHeight) * 100;
                    dotRef.current.style.background = `radial-gradient(600px circle at ${x}% ${y}%, rgba(var(--accent-rgb),0.06), transparent 60%)`;
                }}
            />

            <div className={`section-container ${styles.professionalContent}`}>
                <div className={styles.introGrid}>
                <div className={styles.professionalInner}>
                    <p className={styles.professionalGreeting}>
                        {dict.hero.greeting}
                    </p>

                    <h1 className={styles.professionalName}>{PERSONAL.name}</h1>

                    <h2 className={styles.professionalTitle}>
                        {dict.hero.profileTitle}
                    </h2>
                    <p className={styles.professionalPillars}>
                        {dict.hero.pillars}
                    </p>

                    <p className={styles.professionalSummary}>
                        {dict.hero.summary.replace(
                            '{years}',
                            String(YEARS_EXPERIENCE),
                        )}
                    </p>

                    <div className={styles.professionalCtas}>
                        <a
                            href="#featured-work"
                            className={styles.professionalCtaPrimary}
                        >
                            {dict.hero.viewProjects}
                        </a>
                        <a
                            href="#contact"
                            className={styles.professionalCtaSecondary}
                        >
                            {dict.hero.getInTouch}
                        </a>
                    </div>

                    <div className={`hero-stats ${styles.professionalStats}`}>
                        {STATS.map((stat) => (
                            <div key={stat.labelKey}>
                                <p className={styles.professionalStatValue}>
                                    {stat.value}
                                </p>
                                <p className={styles.professionalStatLabel}>
                                    {dict.hero.stats[stat.labelKey]}
                                </p>
                            </div>
                        ))}
                    </div>
                </div>

                <AboutAside dict={dict} />
                </div>
            </div>

            <ScrollIndicator label={dict.hero.scroll} />
        </section>
    );
}

/* ─── Shared scroll indicator ─────────────────────────────── */
function ScrollIndicator({ label }: { label: string }) {
    return (
        <div className={styles.scrollIndicator}>
            <span className={styles.scrollIndicatorLabel}>{label}</span>
            <div className={styles.scrollIndicatorLine} />
        </div>
    );
}
