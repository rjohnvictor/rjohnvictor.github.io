'use client';

import { PLATFORM_CONTRIBUTIONS } from '@/data/portfolio/contributions';
import type { Dictionary } from '@/types/dictionary';
import { useShowMore, ShowMoreButton } from '@/components/ShowMore';
import styles from './TechnicalContributions.module.css';

interface Props {
    dict: Dictionary;
}

export default function TechnicalContributions({ dict }: Props) {
    return (
        <section id="technical-contributions" className={styles.section}>
            <div className="section-container">
                <p className={styles.label}>
                    {dict.technicalContributions.label}
                </p>
                <h2 className={styles.heading}>
                    {dict.technicalContributions.heading}
                </h2>
                <p className={styles.subtitle}>
                    {dict.technicalContributions.subtitle}
                </p>

                <div className={styles.grid}>
                    {PLATFORM_CONTRIBUTIONS.map((group) => (
                        <GroupCard key={group.id} id={group.id} dict={dict} />
                    ))}
                </div>
            </div>
        </section>
    );
}

function GroupCard({
    id,
    dict,
}: Props & { id: (typeof PLATFORM_CONTRIBUTIONS)[number]['id'] }) {
    const group = dict.technicalContributions.groups[id];
    const items = useShowMore(group.items, 3);
    const listId = `contributions-${id}`;

    return (
        <article className={styles.groupCard}>
            <h3 className={styles.groupTitle}>{group.title}</h3>
            <ul
                id={listId}
                key={items.pageKey}
                className={`${styles.list} ${items.animationClass}`}
            >
                {items.visible.map((item) => (
                    <li key={item} className={styles.item}>
                        <span className={styles.dot}>◆</span>
                        <span>{item}</span>
                    </li>
                ))}
            </ul>
            <ShowMoreButton
                    list={items}
                    controls={listId}
                    dict={dict}
                />
        </article>
    );
}
