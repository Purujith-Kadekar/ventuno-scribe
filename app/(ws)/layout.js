import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import * as store from '../../lib/store';
import Shell from '../../components/Shell';
const A = require('../../lib/auth');

export const dynamic = 'force-dynamic';

const short = (d) => (d ? d.slice(5).replace('-', '/') : '');

export default async function WorkspaceLayout({ children }) {
  const token = cookies().get(A.COOKIE)?.value;
  if (!A.verifySession(process.env.SESSION_SECRET, token)) redirect('/login');
  const [blog, voice] = await Promise.all([store.listPages('blog', 200), store.listPages('voice', 300)]);
  return (
    <Shell
      blog={blog.map((p) => ({ id: p.id, title: p.title, short: short(p.date), published: p.blog.status === 'published' }))}
      voice={voice.map((p) => ({ id: p.id, title: p.title, short: short(p.date), published: false }))}
      plannerUrl={process.env.PLANNER_URL || ''}
    >{children}</Shell>
  );
}
