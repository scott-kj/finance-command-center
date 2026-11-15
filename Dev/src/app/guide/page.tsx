import * as fs from 'fs';
import { marked } from 'marked';
import Link from 'next/link';
import { userGuidePath } from '@/server/paths';

export const dynamic = 'force-dynamic';

/**
 * /guide — renders docs/USER_GUIDE.md (or the Thai edition with ?lang=th)
 * inside the app. Reached from Help → User guide in the desktop menu.
 */
export default async function GuidePage({ searchParams }: { searchParams: Promise<{ lang?: string }> }) {
  const { lang } = await searchParams;
  const th = lang === 'th';
  const file = userGuidePath(th ? 'th' : 'en');
  const markdown = file ? fs.readFileSync(file, 'utf8') : `# User guide\n\nThe guide file (docs/USER_GUIDE${th ? '.th' : ''}.md) is not bundled with this build.`;
  const html = await marked.parse(markdown, { gfm: true });
  return (
    <main className="guide-shell">
      <nav className="guide-nav">
        <Link href="/" className="btn btn-sm">← Back to app</Link>
        <span className="guide-nav-spacer" />
        <Link href="/guide" className={`btn btn-sm${th ? '' : ' btn-primary'}`}>English</Link>
        <Link href="/guide?lang=th" className={`btn btn-sm${th ? ' btn-primary' : ''}`} lang="th">ภาษาไทย</Link>
      </nav>
      <article className="guide-article" lang={th ? 'th' : 'en'} dangerouslySetInnerHTML={{ __html: html }} />
    </main>
  );
}
