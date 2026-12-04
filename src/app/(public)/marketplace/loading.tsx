// Placeholder mirrors MarketplaceBrowse's real layout (container 1200/px-7, header,
// 3 stat cards, search bar, filter chips, card grid minmax(360px,1fr)) so the
// placeholder matches the content that replaces it, no layout jump.
export default function Loading() {
  return (
    <div className="h-full flex flex-col overflow-hidden bg-app">
      <div className="flex-1 overflow-y-auto">
        <div className="max-w-[1200px] mx-auto px-7">
          {/* header */}
          <div className="pt-[38px]">
            <div className="h-9 w-56 rounded-lg bg-gray-800 animate-pulse" />
            <div className="mt-3 h-4 w-80 rounded bg-gray-800/60 animate-pulse" />
          </div>

          {/* stats */}
          <div className="grid grid-cols-3 gap-4 mt-[30px]">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="bg-gray-900 border border-gray-800 rounded-[14px] px-6 py-[22px]">
                <div className="h-8 w-20 rounded bg-gray-800 animate-pulse" />
                <div className="mt-2 h-3 w-14 rounded bg-gray-800/60 animate-pulse" />
              </div>
            ))}
          </div>

          {/* search */}
          <div className="mt-[22px] h-[50px] rounded-[12px] bg-gray-900 border border-gray-800 animate-pulse" />

          {/* filter chips */}
          <div className="flex gap-[13px] flex-wrap mt-[30px]">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="h-[52px] w-28 rounded-[16px] bg-gray-800 animate-pulse" />
            ))}
          </div>

          {/* card grid, identical columns to MarketplaceBrowse */}
          <div className="mt-[18px] pb-12 grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(360px,1fr))]">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-52 rounded-2xl bg-gray-900 border border-gray-800 animate-pulse" />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
