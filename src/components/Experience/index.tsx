'use client';

import type { Dictionary } from '@/types/dictionary';
import Journey from '@/components/Journey';
import styles from './Experience.module.css';

interface Props {
    dict: Dictionary;
}

export default function Experience({ dict }: Props) {
    return (
        <section id="experience" className={styles.section}>
            <div className="section-container">
                <SectionHeader dict={dict} />

                <Journey dict={dict} />
            </div>
        </section>
    );
}

/* ─── Shared section header ───────────────────────────────── */
function SectionHeader({ dict }: Props) {
    return (
        <>
            <p className={styles.sectionLabel}>{dict.experience.label}</p>
            <h2 className={styles.sectionHeading}>{dict.experience.heading}</h2>
        </>
    );
}
