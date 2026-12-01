'use client';

import type { Dictionary } from '@/types/dictionary';
import StackWheel from '@/components/StackWheel';
import styles from './FeaturedWork.module.css';

interface Props {
    dict: Dictionary;
}

export default function FeaturedWork({ dict }: Props) {
    return (
        <section id="featured-work" className={styles.section}>
            <div className="section-container">
                <p className={styles.label}>{dict.featuredWork.label}</p>
                <h2 className={styles.heading}>{dict.featuredWork.heading}</h2>
                <p className={styles.subtitle}>{dict.featuredWork.subtitle}</p>

                <StackWheel dict={dict} />
            </div>
        </section>
    );
}
