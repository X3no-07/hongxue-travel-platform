import { useEffect, useRef, useState } from "react";
import { api, type ApiResponse } from "./api";
import { buildStaticMapUrl, mapsSearchUrl } from "./map_helpers.mjs";
import { formatDayTitle } from "./lib";

export type Snapshot = NonNullable<
  ApiResponse<typeof api, "getCollection">["published"]
>;
type SnapshotEntry = Snapshot["days"][number]["entries"][number];

const ATTRIBUTION_URL = "https://www.facebook.com/maps/attribution_terms";

function PinIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
      className="inline shrink-0"
    >
      <path d="M12 21s-7-5.5-7-11a7 7 0 1 1 14 0c0 5.5-7 11-7 11z" />
      <circle cx="12" cy="10" r="2.6" />
    </svg>
  );
}

function MiniMap({
  entry,
  mapUrl,
  onEnsureMap,
}: {
  entry: SnapshotEntry;
  mapUrl: string | null;
  onEnsureMap: (entry: SnapshotEntry) => void;
}) {
  const asked = useRef(false);
  useEffect(() => {
    if (!mapUrl && !asked.current) {
      asked.current = true;
      onEnsureMap(entry);
    }
  }, [mapUrl, entry, onEnsureMap]);
  if (entry.gcjLat == null || entry.gcjLng == null) return null;
  const searchUrl = mapsSearchUrl({
    label: entry.placeName || entry.title,
    lat: entry.gcjLat,
    lng: entry.gcjLng,
  });
  return (
    <figure className="mt-4">
      {mapUrl ? (
        <img
          src={mapUrl}
          alt={`${entry.placeName || entry.title} 的地图`}
          width={600}
          height={360}
          className="w-full rounded-2xl border border-(--border)"
          loading="lazy"
        />
      ) : (
        <div className="flex h-36 w-full items-center justify-center rounded-2xl border border-(--border) bg-(--surface) text-sm text-(--dim)">
          地图正在生成…
        </div>
      )}
      <figcaption className="mt-1.5 flex items-center justify-between text-xs text-(--dim)">
        <a
          href={ATTRIBUTION_URL}
          target="_blank"
          rel="noopener"
          className="py-1"
        >
          © OpenStreetMap contributors, Map Data Legal Notices
        </a>
        {searchUrl ? (
          <a
            href={searchUrl}
            target="_blank"
            rel="noopener"
            className="py-1 font-medium text-[#3e6b8f]"
          >
            在地图中打开
          </a>
        ) : null}
      </figcaption>
    </figure>
  );
}

function JournalEntry({
  entry,
  blobUrls,
  liveMapKeys,
  onEnsureMap,
}: {
  entry: SnapshotEntry;
  blobUrls: Record<string, string>;
  liveMapKeys: Map<number, string | null>;
  onEnsureMap: (entry: SnapshotEntry) => void;
}) {
  const paragraphs = entry.body.split(/\n\n+/).filter((p) => p.trim());
  const isLong = paragraphs.length > 1 || entry.body.length > 140;
  const [expanded, setExpanded] = useState(false);
  const open = !isLong || expanded;
  const shown = open ? paragraphs : paragraphs.slice(0, 1);
  const mapKey = entry.mapBlobKey ?? liveMapKeys.get(entry.id) ?? null;
  const mapUrl = mapKey ? (blobUrls[mapKey] ?? null) : null;
  const photoCount = entry.legacyPhotoCount + entry.photos.length;
  return (
    <article className="glass rounded-[var(--radius)] p-5">
      <div className="flex items-baseline gap-3">
        <span className="text-sm font-medium tracking-wide text-(--accent)">
          {entry.occurredAt.slice(11, 16)}
        </span>
        <h3 className="font-song text-[22px] font-semibold leading-snug">
          {entry.title}
        </h3>
      </div>
      {entry.placeName ? (
        <p className="mt-1.5 flex items-center gap-1 text-sm text-(--dim)">
          <PinIcon />
          <span>{entry.placeName}</span>
          {entry.altitude != null ? (
            <span>· 海拔 {Math.round(entry.altitude)} 米</span>
          ) : null}
          {photoCount > 0 ? <span>· {photoCount} 张照片</span> : null}
        </p>
      ) : null}
      {shown.length > 0 ? (
        <div className="mt-3 space-y-3 text-[15px] leading-[1.9] text-(--text)">
          {shown.map((p, i) => (
            <p key={i}>{p}</p>
          ))}
        </div>
      ) : null}
      {open && entry.photos.length > 0 ? (
        <div className="mt-4 grid grid-cols-2 gap-2">
          {entry.photos.map((p, i) => {
            const url = blobUrls[p.blobKey];
            if (!url) return null;
            return (
              <img
                key={p.blobKey}
                src={url}
                alt={`${entry.title} 的照片 ${i + 1}`}
                className="aspect-[4/3] w-full rounded-xl object-cover"
                loading="lazy"
              />
            );
          })}
        </div>
      ) : null}
      {open ? (
        <MiniMap entry={entry} mapUrl={mapUrl} onEnsureMap={onEnsureMap} />
      ) : null}
      {isLong ? (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          className="mt-4 min-h-10 px-2 text-sm font-medium text-(--accent)"
        >
          {expanded ? "收起" : "展开全文"}
        </button>
      ) : null}
    </article>
  );
}

export function JournalView({
  snapshot,
  blobUrls,
  liveMapKeys,
  onEnsureMap,
}: {
  snapshot: Snapshot;
  blobUrls: Record<string, string>;
  liveMapKeys: Map<number, string | null>;
  onEnsureMap: (entry: SnapshotEntry) => void;
}) {
  const [dayIdx, setDayIdx] = useState(0);
  const trackRef = useRef<HTMLDivElement>(null);
  const { counts } = snapshot;

  const goToDay = (i: number) => {
    const track = trackRef.current;
    if (!track) return;
    track.scrollTo({ left: i * track.clientWidth, behavior: "smooth" });
  };
  const onScroll = () => {
    const track = trackRef.current;
    if (!track || track.clientWidth === 0) return;
    const i = Math.round(track.scrollLeft / track.clientWidth);
    if (i !== dayIdx) setDayIdx(i);
  };

  return (
    <div>
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 text-sm text-(--dim)">
        <span>
          <strong className="font-song text-lg text-(--text)">{counts.days}</strong> 天
        </span>
        <span>
          <strong className="font-song text-lg text-(--text)">{counts.entries}</strong> 篇
        </span>
        <span>
          <strong className="font-song text-lg text-(--text)">{counts.places}</strong> 个地点
        </span>
        <span>
          <strong className="font-song text-lg text-(--text)">{counts.photos}</strong> 张照片
        </span>
      </div>

      {snapshot.route.length > 0 ? (
        <section aria-label="路线" className="glass mt-5 rounded-[var(--radius)] p-5">
          <h2 className="font-song text-lg font-semibold">路线</h2>
          <ol className="mt-3">
            {snapshot.route.map((stop, i) => (
              <li key={i} className="relative flex gap-3 pb-4 last:pb-0">
                {i < snapshot.route.length - 1 ? (
                  <span
                    aria-hidden="true"
                    className="absolute left-[7px] top-5 h-[calc(100%-16px)] w-px bg-(--border)"
                  />
                ) : null}
                <span
                  aria-hidden="true"
                  className="mt-1.5 h-[15px] w-[15px] shrink-0 rounded-full border-2 border-(--accent) bg-(--surface)"
                />
                <span>
                  <span className="block text-[15px] font-medium">{stop.name}</span>
                  {stop.hint ? (
                    <span className="block text-xs text-(--dim)">{stop.hint}</span>
                  ) : null}
                </span>
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      {snapshot.days.length > 1 ? (
        <div className="mt-6 flex flex-wrap gap-2" role="tablist" aria-label="选择日期">
          {snapshot.days.map((d, i) => (
            <button
              key={d.date}
              type="button"
              role="tab"
              aria-selected={i === dayIdx}
              onClick={() => goToDay(i)}
              className={`min-h-10 rounded-full px-4 text-sm ${
                i === dayIdx
                  ? "bg-(--accent) font-medium text-white"
                  : "glass text-(--text)"
              }`}
            >
              {formatDayTitle(d.date)}
            </button>
          ))}
        </div>
      ) : null}

      <div
        ref={trackRef}
        onScroll={onScroll}
        className="mt-4 flex snap-x snap-mandatory overflow-x-auto"
        aria-label="按天浏览：左右滑动切换日期"
      >
        {snapshot.days.map((day) => (
          <section
            key={day.date}
            className="w-full shrink-0 snap-center"
            aria-label={formatDayTitle(day.date)}
          >
            <div className="mb-4 flex items-baseline gap-3">
              <h2 className="font-song text-[26px] font-semibold">{day.title}</h2>
              <span className="text-sm text-(--dim)">{day.subtitle}</span>
            </div>
            <div className="space-y-4">
              {day.entries.map((entry) => (
                <JournalEntry
                  key={entry.id}
                  entry={entry}
                  blobUrls={blobUrls}
                  liveMapKeys={liveMapKeys}
                  onEnsureMap={onEnsureMap}
                />
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}

export function buildMapUrl(lat: number, lng: number): string {
  return buildStaticMapUrl({
    center: [lat, lng],
    zoom: 12,
    width: 600,
    height: 360,
    scale: 2,
    markers: [{ position: [lat, lng], scale: 2 }],
  });
}

export type { SnapshotEntry };
export { api };
