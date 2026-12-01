import { EXPERIENCE } from './experience';

const MONTHS = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
];

// The first day of the career: the start of the first role ("Nov 2017 - …").
const [startMonth, startYear] = EXPERIENCE[0].period.split(' - ')[0].split(' ');
export const CAREER_START = new Date(
    Number(startYear),
    Math.max(0, MONTHS.indexOf(startMonth)),
    1,
);

/** Whole years from `start` to `now`; it ticks over on each anniversary. */
export function yearsSince(start: Date, now: Date = new Date()): number {
    let years = now.getFullYear() - start.getFullYear();
    if (
        now.getMonth() < start.getMonth() ||
        (now.getMonth() === start.getMonth() && now.getDate() < start.getDate())
    )
        years -= 1;
    return years;
}

/** Years of experience, counted from CAREER_START when this module loads. */
export const YEARS_EXPERIENCE = yearsSince(CAREER_START);
