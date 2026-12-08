import type { Metadata } from 'next';
import AboutClient from './AboutClient';

export const metadata: Metadata = { title: 'About us', alternates: { canonical: '/about/' } };
export default function AboutPage() { return <AboutClient />; }
