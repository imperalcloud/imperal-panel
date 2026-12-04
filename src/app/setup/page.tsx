import { redirect } from 'next/navigation';
import { getSession } from '@/lib/session';
import { getAllExtensions, getUserExtensions } from '@/lib/registry';
import SetupClient from './SetupClient';

export const dynamic = 'force-dynamic';

export default async function SetupPage() {
  const session = await getSession();
  if (!session) redirect('/login');

  const [all, active] = await Promise.all([
    getAllExtensions(),
    getUserExtensions(session.numeric_id),
  ]);

  // If user already has extensions, skip setup
  if (active.length > 0) redirect('/assistant');

  const activeIds = new Set(active.map((e: any) => e.extension_id));
  const extensions = all.map((e: any) => ({ ...e, active: activeIds.has(e.id) }));

  return (
    <div className="min-h-screen bg-app text-body flex flex-col items-center justify-center px-4 py-10">
      <div className="w-full max-w-2xl">
        {/* Header */}
        <div className="text-center mb-10">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-blue-600 mb-5 text-3xl">⚡</div>
          <h1 className="text-3xl font-bold mb-2">Welcome to Imperal</h1>
          <p className="text-gray-400">Set up your AI workspace, choose the extensions you need to get started.</p>
        </div>

        <SetupClient extensions={extensions} userId={session.user_id} />
      </div>
    </div>
  );
}
