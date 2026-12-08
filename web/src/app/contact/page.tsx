import type { Metadata } from 'next';
import ContactClient from './ContactClient';

export const metadata: Metadata = { title: 'Contact us', alternates: { canonical: '/contact/' } };
export default function ContactPage() { return <ContactClient />; }
