'use client';

interface Props {
  date: string; // ISO string
  timezone: string;
}

function formatDayLabel(isoDate: string, tz: string): string {
  try {
    const d = new Date(isoDate);
    const now = new Date();
    const fmt = (dt: Date) => new Intl.DateTimeFormat('en-US', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(dt);
    const msgDay = fmt(d);
    const today = fmt(now);

    if (msgDay === today) return 'Today';

    const yesterday = new Date(now);
    yesterday.setDate(yesterday.getDate() - 1);
    if (msgDay === fmt(yesterday)) return 'Yesterday';

    return new Intl.DateTimeFormat('en-US', { timeZone: tz, month: 'long', day: 'numeric' }).format(d);
  } catch {
    return '';
  }
}

export default function DayDivider({ date, timezone }: Props) {
  const label = formatDayLabel(date, timezone);
  if (!label) return null;

  return (
    <div className="flex items-center gap-3 my-4">
      <div className="flex-1 h-px bg-gray-800" />
      <span className="text-[11px] text-gray-600 bg-app px-2 shrink-0">{label}</span>
      <div className="flex-1 h-px bg-gray-800" />
    </div>
  );
}
