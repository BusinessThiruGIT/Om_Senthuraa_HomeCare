import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Track your order', robots: { index: true, follow: true } };
export default function Layout({ children }: { children: React.ReactNode }) { return children; }

