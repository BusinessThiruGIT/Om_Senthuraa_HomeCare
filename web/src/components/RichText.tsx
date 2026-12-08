import { paragraphs } from '@/lib/format';

/** Renders admin-entered plain text safely as paragraphs (line breaks kept, no HTML injection). */
export default function RichText({ text, className = '' }: { text: string; className?: string }) {
  return (
    <div className={`prose-plain ${className}`}>
      {paragraphs(text).map((p, i) => <p key={i} className="whitespace-pre-line">{p}</p>)}
    </div>
  );
}
