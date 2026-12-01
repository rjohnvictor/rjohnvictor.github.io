import { getDictionary } from './dictionaries';
import Navbar from '@/components/Navbar';
import Hero from '@/components/Hero';
import About from '@/components/About';
import Experience from '@/components/Experience';
import Achievements from '@/components/Achievements';
import FeaturedWork from '@/components/FeaturedWork';
import TechnicalContributions from '@/components/TechnicalContributions';
import Manifesto from '@/components/Manifesto';
import Philosophy from '@/components/Philosophy';
import Contact from '@/components/Contact';
import Footer from '@/components/Footer';
import ScrollNavigator from '@/components/ScrollNavigator';

// Rebuilt daily, so computed values such as years of experience stay current.
export const revalidate = 86400;

export default async function LocalePage({
    params,
}: {
    params: Promise<{ locale: string }>;
}) {
    const { locale } = await params;
    const dict = await getDictionary(locale);

    return (
        <>
            <Navbar dict={dict} locale={locale} />
            <main>
                <Hero dict={dict} />
                <About dict={dict} />
                <Experience dict={dict} />
                <FeaturedWork dict={dict} />
                <Achievements dict={dict} />
                <TechnicalContributions dict={dict} />
                <Manifesto dict={dict} />
                <Philosophy dict={dict} />
                <Contact dict={dict} />
            </main>
            <ScrollNavigator />
            <Footer dict={dict} />
        </>
    );
}
