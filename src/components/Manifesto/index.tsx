'use client';

import type { Dictionary } from '@/types/dictionary';
import styles from './Manifesto.module.css';

interface Props {
    dict: Dictionary;
}

const PILLARS = (d: Dictionary['manifesto']) => [
    { key: 'resilience', title: d.resilience, body: d.resilienceBody },
    { key: 'journey', title: d.journey, body: d.journeyBody },
    { key: 'vision', title: d.vision, body: d.visionBody },
];

export default function Manifesto({ dict }: Props) {
    const d = dict.manifesto;
    const pillars = PILLARS(d);

    return (
        <section id="manifesto" className={styles.section}>
            <div className="section-container">
                <p className={styles.label}>{d.label}</p>
                <h2 className={styles.heading}>{d.heading}</h2>

                <div className={styles.grid}>
                    {pillars.map((p, i) => (
                        <div key={p.key}>
                            <span className={styles.index}>0{i + 1}</span>
                            <h3 className={styles.pillarTitle}>{p.title}</h3>
                            <p className={styles.pillarBody}>{p.body}</p>
                        </div>
                    ))}
                </div>
            </div>
        </section>
    );
}
