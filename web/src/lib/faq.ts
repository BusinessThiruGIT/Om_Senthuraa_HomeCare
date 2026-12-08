/** FAQ content format: a "Q: question" line followed by "A: answer" (answer may continue on later lines). */
export function parseFaq(body: string): { q: string; a: string }[] {
  const out: { q: string; a: string }[] = [];
  let cur: { q: string; a: string } | null = null;
  for (const raw of String(body || '').split(/\r?\n/)) {
    const line = raw.trim();
    if (/^Q:/i.test(line)) { if (cur && cur.a) out.push(cur); cur = { q: line.slice(2).trim(), a: '' }; }
    else if (/^A:/i.test(line) && cur) cur.a = line.slice(2).trim();
    else if (line && cur && cur.a) cur.a += '\n' + line;
  }
  if (cur && cur.a) out.push(cur);
  return out;
}
