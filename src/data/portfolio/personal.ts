import { YEARS_EXPERIENCE } from './career';

export const PERSONAL = {
    name: 'R John Victor',
    // The profile card's name slot: the hero already shows the full name
    shortName: 'RJV',
    profileImage: 'https://avatars.githubusercontent.com/rjohnvictor?v=5',
    location: 'India',
    locationMapQuery: 'India',
    yearsExperience: YEARS_EXPERIENCE,
    openTo: {
        enabled: false,
        roleKeys: [
            'seniorSoftwareEngineer',
            'staffEngineer',
            'platformEngineer',
            'solutionsEngineer',
        ],
    },
    email: 'johnvictor2406@gmail.com',
    github: 'https://github.com/rjohnvictor',
    linkedin: 'https://www.linkedin.com/in/r-john-victor-295a6382',
    profileCard: {
        backHeadingKey: 'profileData',
        roleKey: 'solutionsFullStackPlatform',
        frontTitleKey: 'solutionsEngineerL4',
        hobbyKeys: ['watchCollection', 'photography', 'watchAnime', 'gymming'],
        flipHintKey: 'hoverCardToFlip',
    },
};
