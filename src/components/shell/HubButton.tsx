'use client';

import Link from 'next/link';
import AssistantAvatar from '@/components/AssistantAvatar';
import Tooltip from '@/components/chat/Tooltip';

/**
 * The Hub button: the top-left corner, and the way home.
 *
 * WHY IT IS HERE AND NOT IN THE RAIL
 * ----------------------------------
 * Every desktop OS puts one fixed thing in the top-left corner, and it is
 * always the way back to the start. Ours used to put a launcher there and
 * keep the Hub as a tile partway down the rail -- so the corner opened a
 * window of apps, and "home" was a small round avatar the user had to hunt
 * for among their pinned tiles.
 *
 * The two have now swapped, each to the place its metaphor already lives:
 * apps at the FOOT of the rail (Windows' Start), home in the CORNER.
 *
 * WHY IT LOOKS LIKE A CHAT BUBBLE: the Hub is a conversation, not a page. A
 * bubble says that before anyone reads the tooltip -- and the assistant's own
 * avatar sits inside it, so a branded deployment shows ITS assistant in the
 * corner rather than a generic glyph.
 *
 * GEOMETRY: exactly one rail wide (--imp-sidebar-width) and the full height
 * of the bar, flush into the corner -- the negative margins cancel the bar's
 * own padding. That is the same rule the Start button follows at the other
 * end of the rail, so the left column is bounded, top and bottom, by two
 * blocks of identical width. On mobile there is no rail to be square to, so
 * the block collapses to a normal round tap target.
 */

interface Props {
  /** True while the user is actually in the Hub. */
  active: boolean;
  /** The assistant's display name -- the tooltip and the alt text. */
  name: string;
  /** The assistant's avatar, when one is configured. */
  avatar: string;
}

export default function HubButton({ active, name, avatar }: Props) {
  const label = name || 'Webbee';

  return (
    <Tooltip text={`${label}  ·  Hub`} side="bottom">
      <Link
        prefetch={false}
        href="/assistant"
        aria-label={`${label} — Hub`}
        aria-current={active ? 'page' : undefined}
        data-testid="hub-button"
        className={`group relative flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-colors duration-150 md:-ml-4 md:mr-3 md:h-12 md:w-[var(--imp-sidebar-width)] md:rounded-none focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--imp-color-primary)] ${
          active
            ? 'bg-[var(--imp-color-surface-2)]'
            : 'bg-transparent hover:bg-[var(--imp-color-surface-2)]'
        }`}
      >
        {/* The bubble. A rounded square with one squared-off corner reads as a
            speech bubble at 28px, where a drawn tail would turn to mush.
            The avatar is the only colour in this corner now, so the bubble
            around it is a neutral surface rather than a second brand block. */}
        <span
          className="relative flex h-7 w-7 items-center justify-center overflow-hidden rounded-[0.7rem] rounded-bl-[0.2rem] bg-[var(--imp-color-surface-3)] ring-1 ring-[var(--imp-color-border-subtle)] transition-transform duration-200 group-hover:scale-105 group-active:scale-95"
          aria-hidden
        >
          <AssistantAvatar src={avatar} name={label} size={28} rounded="none" />
        </span>

        {/* Where-am-I marker: a short bar along the bottom edge, in the same
            language the rail's tiles use. Present only when active, so the
            corner is never decorated for no reason. */}
        {/* Where-am-I marker: a short bar along the bottom edge, in the same
            language the rail's tiles use. It is PRIMARY-coloured, not white:
            the corner is a neutral surface now, so a white bar would vanish
            into it. This is the one place brand colour is spent up here, and
            only while you are actually in the Hub. */}
        {active && (
          <span
            className="absolute inset-x-2 md:inset-x-3 bottom-0 h-[2px] rounded-t-full bg-primary"
            aria-hidden
          />
        )}
      </Link>
    </Tooltip>
  );
}
