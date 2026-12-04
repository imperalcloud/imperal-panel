'use client';

import PageChatMount from '@/components/chat/PageChatMount';

// The loading boundary for EVERY workspace room.
//
// Two jobs, and the second is the one people actually feel:
//
// 1. It is what you see the instant a workspace link is clicked. The group
//    fallback renders an empty mount div, which is indistinguishable from
//    "nothing happened" -- so the click looks lost and gets clicked again.
//    A room-shaped placeholder says: your click landed, this is arriving.
//
// 2. It is what makes PREFETCH work at all. Next prefetches a dynamic route
//    only as far as its nearest loading boundary; with no boundary here every
//    workspace link was un-prefetchable and paid a full server round-trip on
//    click. This file is what lets the router have the shell ready before the
//    pointer even lands.
//
// PageChatMount must stay: it holds the chat portal target during the
// transition, otherwise ChatClient flashes from the page centre to the rail
// and back on every navigation.
//
// Semantic tokens only (bg-raised / border-hair). A placeholder painted with a
// raw palette shade is legible in one theme and invisible in the other --
// which would recreate, in the light theme, the exact "I clicked and nothing
// happened" this file exists to fix.

function Bar({ w }: { w: string }) {
  return <div className="h-3 rounded bg-raised animate-pulse" style={{ width: w }} />;
}

export default function WorkspaceLoading() {
  return (
    <div className="relative h-full overflow-hidden p-6">
      <div className="flex h-full flex-col">
        {/* header — same rhythm as the real room */}
        <div className="mb-3 flex items-baseline gap-3 px-1">
          <div className="h-5 w-28 rounded bg-raised animate-pulse" />
          <div className="hidden h-3 w-52 rounded bg-raised animate-pulse sm:block" />
        </div>

        {/* two panes: list + reading pane, matching every workspace room */}
        <div className="flex min-h-0 flex-1 gap-4">
          <aside className="hidden w-72 shrink-0 flex-col gap-px overflow-hidden rounded-lg border border-hair sm:flex">
            {[0, 1, 2, 3, 4, 5, 6].map((i) => (
              <div key={i} className="flex flex-col gap-2 px-3 py-2.5">
                <Bar w={i % 3 === 0 ? '72%' : i % 3 === 1 ? '58%' : '84%'} />
                <div className="h-2 w-16 rounded bg-raised animate-pulse opacity-60" />
              </div>
            ))}
          </aside>

          <section className="flex min-w-0 flex-1 flex-col gap-3 rounded-lg border border-hair p-4">
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={i} className="flex flex-col gap-2">
                <div className="h-2.5 w-24 rounded bg-raised animate-pulse opacity-60" />
                <Bar w={i % 2 ? '64%' : '88%'} />
              </div>
            ))}
          </section>
        </div>
      </div>

      {/* keeps the chat portal mounted during the transition */}
      <PageChatMount className="pointer-events-none absolute inset-0 opacity-0" />
    </div>
  );
}
