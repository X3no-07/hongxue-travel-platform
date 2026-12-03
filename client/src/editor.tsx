import { useMemo, useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
import { api, type ApiResponse } from "./api";
import {
readPhotoMeta,
transcodeToJpeg,
wgs84ToGcj02,
type PhotoMeta,
} from "./lib";

const FIELDS = actionFields<typeof Actions>();
type CollectionDetail = ApiResponse<typeof api, "getCollection">;
type EntryRow = CollectionDetail["entries"][number];

function errText(error: unknown): string {
  return error instanceof Error ? error.message : "没保存上，再试一次";
}

interface Coords {
  wgsLat: number | null;
  wgsLng: number | null;
  altitude: number | null;
}

function coordsPayload(c: Coords) {
  if (c.wgsLat == null || c.wgsLng == null) {
    return {
      gcjLat: null,
      gcjLng: null,
      wgsLat: null,
      wgsLng: null,
      altitude: c.altitude,
    };
  }
  const gcj = wgs84ToGcj02(c.wgsLat, c.wgsLng);
  return {
    gcjLat: gcj.lat,
    gcjLng: gcj.lng,
    wgsLat: c.wgsLat,
    wgsLng: c.wgsLng,
    altitude: c.altitude,
  };
}

export function EntryForm({
  collectionId,
  entry,
  onDone,
}: {
  collectionId: number;
  entry: EntryRow | null;
  onDone: () => void;
}) {
  const [title, setTitle] = useState(entry?.title ?? "");
  const [occurredAt, setOccurredAt] = useState(entry?.occurredAt ?? "");
  const [placeName, setPlaceName] = useState(entry?.placeName ?? "");
  const [body, setBody] = useState(entry?.body ?? "");
  const [notes, setNotes] = useState("");
  const [latText, setLatText] = useState(
    entry?.wgsLat != null ? String(entry.wgsLat) : "",
  );
  const [lngText, setLngText] = useState(
    entry?.wgsLng != null ? String(entry.wgsLng) : "",
  );
  const [error, setError] = useState("");
  const [titleError, setTitleError] = useState("");

  const save = useMutation({
    mutationFn: async () => {
      const lat = latText.trim() ? Number(latText) : null;
      const lng = lngText.trim() ? Number(lngText) : null;
      const coords = coordsPayload({
        wgsLat: lat != null && Number.isFinite(lat) ? lat : null,
        wgsLng: lng != null && Number.isFinite(lng) ? lng : null,
        altitude: entry?.altitude ?? null,
      });
      if (entry) {
        return await api.updateEntry({
          id: entry.id,
          title: title.trim(),
          occurredAt,
          placeName: placeName.trim(),
          body,
          ...coords,
        });
      }
      return await api.createEntry({
        collectionId,
        title: title.trim(),
        occurredAt,
        placeName: placeName.trim(),
        body,
        ...coords,
      });
    },
    onSuccess: onDone,
    onError: (e) => setError(errText(e)),
  });

  const draft = useMutation({
    mutationFn: async () =>
      await api.draftBody({
        title: title.trim(),
        placeName: placeName.trim(),
        occurredAt,
        photoCount: entry
          ? entry.legacyPhotoCount + entry.photos.length
          : 0,
        notes: notes.trim(),
      }),
    onSuccess: (r) => setBody(r.draft),
    onError: (e) => setError(errText(e)),
  });

  return (
    <form
      className="glass space-y-3 rounded-[var(--radius)] p-5"
      onSubmit={(e) => {
        e.preventDefault();
        if (!title.trim()) {
          setTitleError("先写个标题");
          return;
        }
        setTitleError("");
        setError("");
        save.mutate();
      }}
    >
      <div>
        <label htmlFor="entry-title" className="text-sm font-medium">
          标题
        </label>
        <input
          id="entry-title"
          {...FIELDS.createEntry.title}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className="mt-1 w-full rounded-xl border border-(--border) bg-(--surface) px-3 py-2.5"
          placeholder="比如：虎跳峡"
        />
        {titleError ? (
          <p className="mt-1 text-sm text-(--accent)">{titleError}</p>
        ) : null}
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="entry-time" className="text-sm font-medium">
            日期时间
          </label>
          <input
            id="entry-time"
            type="datetime-local"
            required
            value={occurredAt}
            onChange={(e) => setOccurredAt(e.target.value)}
            className="mt-1 w-full rounded-xl border border-(--border) bg-(--surface) px-3 py-2.5"
          />
        </div>
        <div>
          <label htmlFor="entry-place" className="text-sm font-medium">
            地点
          </label>
          <input
            id="entry-place"
            {...FIELDS.createEntry.placeName}
            value={placeName}
            onChange={(e) => setPlaceName(e.target.value)}
            className="mt-1 w-full rounded-xl border border-(--border) bg-(--surface) px-3 py-2.5"
            placeholder="比如：香格里拉虎跳峡景区 · 上虎跳"
          />
        </div>
      </div>
      <div>
        <label htmlFor="entry-body" className="text-sm font-medium">
          正文
        </label>
        <textarea
          id="entry-body"
          {...FIELDS.createEntry.body}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          rows={7}
          className="mt-1 w-full rounded-xl border border-(--border) bg-(--surface) px-3 py-2.5 leading-relaxed"
          placeholder="正文写在这里。也可以先写几个要点在下面，让草稿先按你之前的调子写一版，你再改。"
        />
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-44 flex-1">
          <label htmlFor="entry-notes" className="text-sm text-(--dim)">
            要点（给草稿用，可不填）
          </label>
          <input
            id="entry-notes"
            {...FIELDS.draftBody.notes}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="mt-1 w-full rounded-xl border border-(--border) bg-(--surface) px-3 py-2.5"
            placeholder="比如：江水很响，石头上有风"
          />
        </div>
        <button
          type="button"
          disabled={draft.isPending || !title.trim()}
          onClick={() => {
            setError("");
            draft.mutate();
          }}
          className="min-h-11 rounded-full border border-(--accent) px-4 text-sm font-medium text-(--accent) disabled:opacity-40"
        >
          {draft.isPending ? "正在起草…" : "先起个草稿"}
        </button>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="entry-lat" className="text-sm text-(--dim)">
            纬度（可不填，传照片会自动读）
          </label>
          <input
            id="entry-lat"
            inputMode="decimal"
            value={latText}
            onChange={(e) => setLatText(e.target.value)}
            className="mt-1 w-full rounded-xl border border-(--border) bg-(--surface) px-3 py-2.5"
            placeholder="27.1886"
          />
        </div>
        <div>
          <label htmlFor="entry-lng" className="text-sm text-(--dim)">
            经度
          </label>
          <input
            id="entry-lng"
            inputMode="decimal"
            value={lngText}
            onChange={(e) => setLngText(e.target.value)}
            className="mt-1 w-full rounded-xl border border-(--border) bg-(--surface) px-3 py-2.5"
            placeholder="100.1139"
          />
        </div>
      </div>
      {error ? <p className="text-sm text-(--accent)">{error}</p> : null}
      <div className="flex gap-2 pt-1">
        <button
          type="submit"
          disabled={save.isPending}
          className="min-h-11 rounded-full bg-(--accent) px-5 text-sm font-medium text-white disabled:opacity-50"
        >
          {save.isPending ? "保存中…" : entry ? "保存修改" : "添上这一篇"}
        </button>
        <button
          type="button"
          onClick={onDone}
          className="min-h-11 rounded-full px-4 text-sm text-(--dim)"
        >
          取消
        </button>
      </div>
    </form>
  );
}

function EntryPhotos({
  entry,
  blobUrls,
}: {
  entry: EntryRow;
  blobUrls: Record<string, string>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  const addPhoto = useMutation({
    mutationFn: async (args: Parameters<typeof api.addPhoto>[0]) =>
      await api.addPhoto(args),
    onError: (e) => setError(errText(e)),
  });
  const removePhoto = useMutation({
    mutationFn: async (id: number) => await api.deletePhoto({ id }),
    onError: (e) => setError(errText(e)),
  });
  const updateEntry = useMutation({
    mutationFn: async (args: Parameters<typeof api.updateEntry>[0]) =>
      await api.updateEntry(args),
  });

  const onFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setBusy(true);
    setError("");
    let firstGps: PhotoMeta | null = null;
    for (const file of Array.from(files)) {
      try {
        const meta = await readPhotoMeta(file);
        const shot = await transcodeToJpeg(file);
        const gcj =
          meta.wgsLat != null && meta.wgsLng != null
            ? wgs84ToGcj02(meta.wgsLat, meta.wgsLng)
            : null;
        if (!firstGps && gcj) firstGps = meta;
        await addPhoto.mutateAsync({
          entryId: entry.id,
          dataBase64: shot.dataBase64,
          mimeType: shot.mimeType,
          takenAt: meta.takenAt,
          wgsLat: meta.wgsLat,
          wgsLng: meta.wgsLng,
          gcjLat: gcj?.lat ?? null,
          gcjLng: gcj?.lng ?? null,
          altitude: meta.altitude,
        });
      } catch {
        setError("有一张照片没传上，看看格式再试");
      }
    }
    // First GPS photo also locates the entry itself when it has no coords yet.
    if (firstGps?.wgsLat != null && firstGps?.wgsLng != null && entry.gcjLat == null) {
      const gcj = wgs84ToGcj02(firstGps.wgsLat, firstGps.wgsLng);
      try {
        await updateEntry.mutateAsync({
          id: entry.id,
          title: entry.title,
          occurredAt: entry.occurredAt,
          placeName: entry.placeName,
          body: entry.body,
          gcjLat: gcj.lat,
          gcjLng: gcj.lng,
          wgsLat: firstGps.wgsLat,
          wgsLng: firstGps.wgsLng,
          altitude: firstGps.altitude ?? entry.altitude,
        });
      } catch {
        // coords fill-in is a bonus; photos are already saved
      }
    }
    setBusy(false);
    if (fileRef.current) fileRef.current.value = "";
  };

  return (
    <div className="mt-3">
      {entry.photos.length > 0 ? (
        <div className="grid grid-cols-3 gap-2">
          {entry.photos.map((p) => {
            const url = blobUrls[p.blobKey];
            return (
              <div key={p.id} className="relative">
                {url ? (
                  <img
                    src={url}
                    alt="这一篇的照片"
                    className="aspect-square w-full rounded-lg object-cover"
                    loading="lazy"
                  />
                ) : null}
                <button
                  type="button"
                  aria-label="删除这张照片"
                  disabled={removePhoto.isPending}
                  onClick={() => removePhoto.mutate(p.id)}
                  className="absolute right-1 top-1 flex h-8 w-8 items-center justify-center rounded-full bg-black/55 text-base text-white"
                >
                  ×
                </button>
                {p.takenAt ? (
                  <span className="absolute bottom-1 left-1 rounded bg-black/55 px-1.5 py-0.5 text-[11px] text-white">
                    {p.takenAt.slice(5, 16).replace("T", " ")}
                  </span>
                ) : null}
              </div>
            );
          })}
        </div>
      ) : null}
      {entry.legacyPhotoCount > 0 ? (
        <p className="mt-2 text-xs text-(--dim)">
          另有 {entry.legacyPhotoCount} 张照片在成品页里。
        </p>
      ) : null}
      <div className="mt-2 flex items-center gap-3">
        <label
          className={`inline-flex min-h-10 cursor-pointer items-center rounded-full border border-(--border) px-4 text-sm ${busy ? "opacity-50" : ""}`}
        >
          {busy ? "正在传…" : "加照片"}
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            aria-label="给这一篇加照片"
            disabled={busy}
            onChange={(e) => void onFiles(e.target.files)}
          />
        </label>
        <span className="text-xs text-(--dim)">
          传上来自动读拍摄时间和位置
        </span>
      </div>
      {error ? <p className="mt-1 text-sm text-(--accent)">{error}</p> : null}
    </div>
  );
}

interface ImportItem {
  file: File;
  preview: string;
  meta: PhotoMeta;
}
interface ImportGroup {
  key: string;
  date: string; // YYYY-MM-DD or ""
  items: ImportItem[];
}

function haversineKm(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
): number {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((a.lat * Math.PI) / 180) *
      Math.cos((b.lat * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

export function PhotoImport({
  collectionId,
  entries,
}: {
  collectionId: number;
  entries: EntryRow[];
}) {
  const [groups, setGroups] = useState<ImportGroup[]>([]);
  const [reading, setReading] = useState(false);
  const [targets, setTargets] = useState<Record<string, string>>({});
  const [newTitles, setNewTitles] = useState<Record<string, string>>({});
  const [busyKey, setBusyKey] = useState("");
  const [error, setError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  const createEntry = useMutation({
    mutationFn: async (args: Parameters<typeof api.createEntry>[0]) =>
      await api.createEntry(args),
  });
  const addPhoto = useMutation({
    mutationFn: async (args: Parameters<typeof api.addPhoto>[0]) =>
      await api.addPhoto(args),
  });

  const onFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setReading(true);
    setError("");
    const items: ImportItem[] = [];
    for (const file of Array.from(files)) {
      const meta = await readPhotoMeta(file);
      items.push({ file, preview: URL.createObjectURL(file), meta });
    }
    // Group by day, then split the day into place clusters (>1.5 km apart).
    const byDate = new Map<string, ImportItem[]>();
    for (const item of items) {
      const date = item.meta.takenAt?.slice(0, 10) ?? "";
      const list = byDate.get(date) ?? [];
      list.push(item);
      byDate.set(date, list);
    }
    const next: ImportGroup[] = [];
    for (const [date, list] of byDate) {
      const sorted = [...list].sort((a, b) =>
        (a.meta.takenAt ?? "").localeCompare(b.meta.takenAt ?? ""),
      );
      let cluster: ImportItem[] = [];
      let center: { lat: number; lng: number } | null = null;
      const flush = () => {
        if (cluster.length === 0) return;
        next.push({
          key: `${date}-${next.length}-${cluster[0]?.meta.takenAt ?? ""}`,
          date,
          items: cluster,
        });
        cluster = [];
        center = null;
      };
      for (const item of sorted) {
        const p =
          item.meta.wgsLat != null && item.meta.wgsLng != null
            ? { lat: item.meta.wgsLat, lng: item.meta.wgsLng }
            : null;
        if (p && center && haversineKm(p, center) > 1.5) flush();
        cluster.push(item);
        if (p && !center) center = p;
      }
      flush();
    }
    setGroups((prev) => [...prev, ...next]);
    setReading(false);
    if (fileRef.current) fileRef.current.value = "";
  };

  const importGroup = async (group: ImportGroup) => {
    setBusyKey(group.key);
    setError("");
    try {
      const target = targets[group.key] ?? "new";
      let entryId: number;
      if (target === "new") {
        const first = group.items[0];
        const withGps = group.items.find(
          (i) => i.meta.wgsLat != null && i.meta.wgsLng != null,
        );
        const coords = coordsPayload({
          wgsLat: withGps?.meta.wgsLat ?? null,
          wgsLng: withGps?.meta.wgsLng ?? null,
          altitude: withGps?.meta.altitude ?? null,
        });
        const created = await createEntry.mutateAsync({
          collectionId,
          title: (newTitles[group.key] ?? "").trim() || "新的一篇",
          occurredAt:
            first?.meta.takenAt ??
            (group.date ? `${group.date}T12:00` : ""),
          placeName: "",
          body: "",
          ...coords,
        });
        entryId = created.id;
      } else {
        entryId = Number(target);
      }
      for (const item of group.items) {
        const shot = await transcodeToJpeg(item.file);
        const gcj =
          item.meta.wgsLat != null && item.meta.wgsLng != null
            ? wgs84ToGcj02(item.meta.wgsLat, item.meta.wgsLng)
            : null;
        await addPhoto.mutateAsync({
          entryId,
          dataBase64: shot.dataBase64,
          mimeType: shot.mimeType,
          takenAt: item.meta.takenAt,
          wgsLat: item.meta.wgsLat,
          wgsLng: item.meta.wgsLng,
          gcjLat: gcj?.lat ?? null,
          gcjLng: gcj?.lng ?? null,
          altitude: item.meta.altitude,
        });
      }
      setGroups((prev) => prev.filter((g) => g.key !== group.key));
    } catch (e) {
      setError(errText(e));
    }
    setBusyKey("");
  };

  const sameDayEntries = useMemo(() => {
    const map = new Map<string, EntryRow[]>();
    for (const e of entries) {
      const d = e.occurredAt.slice(0, 10);
      const list = map.get(d) ?? [];
      list.push(e);
      map.set(d, list);
    }
    return map;
  }, [entries]);

  return (
    <section className="glass rounded-[var(--radius)] p-5" aria-label="照片导入">
      <h3 className="font-song text-lg font-semibold">照片导入</h3>
      <p className="mt-1 text-sm text-(--dim)">
        一次选多张，自动读每张的拍摄时间和位置，按天、按地点分好组，你确认后放进对应的篇里，或建成新的一篇。
      </p>
      <label className="mt-3 inline-flex min-h-11 cursor-pointer items-center rounded-full bg-(--accent) px-5 text-sm font-medium text-white">
        {reading ? "正在读元数据…" : "选照片"}
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          aria-label="选择要导入的照片"
          disabled={reading}
          onChange={(e) => void onFiles(e.target.files)}
        />
      </label>
      {error ? <p className="mt-2 text-sm text-(--accent)">{error}</p> : null}
      <div className="mt-4 space-y-4">
        {groups.map((group) => {
          const first = group.items[0];
          const last = group.items[group.items.length - 1];
          const withGps = group.items.find((i) => i.meta.wgsLat != null);
          const dayEntries = sameDayEntries.get(group.date) ?? [];
          const target = targets[group.key] ?? "new";
          return (
            <div
              key={group.key}
              className="rounded-2xl border border-(--border) p-4"
            >
              <p className="text-sm font-medium">
                {group.date
                  ? `${group.date.slice(5).replace("-", " 月 ")} 日`
                  : "没读到日期"}
                {first?.meta.takenAt
                  ? ` · ${first.meta.takenAt.slice(11, 16)}–${last?.meta.takenAt?.slice(11, 16) ?? ""}`
                  : ""}
                {` · ${group.items.length} 张`}
                {withGps?.meta.altitude != null
                  ? ` · 海拔约 ${withGps.meta.altitude} 米`
                  : ""}
                {withGps ? " · 有位置" : " · 没读到位置"}
              </p>
              <div className="mt-2 flex gap-2 overflow-x-auto pb-1">
                {group.items.map((item, i) => (
                  <img
                    key={i}
                    src={item.preview}
                    alt={`待导入照片 ${i + 1}`}
                    className="h-16 w-16 shrink-0 rounded-lg object-cover"
                  />
                ))}
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <label className="text-sm text-(--dim)" htmlFor={`target-${group.key}`}>
                  放到
                </label>
                <select
                  id={`target-${group.key}`}
                  value={target}
                  onChange={(e) =>
                    setTargets((t) => ({ ...t, [group.key]: e.target.value }))
                  }
                  className="min-h-10 rounded-xl border border-(--border) bg-(--surface) px-3"
                >
                  <option value="new">建成新的一篇</option>
                  {dayEntries.map((e) => (
                    <option key={e.id} value={String(e.id)}>
                      {e.title}（{e.occurredAt.slice(11, 16)}）
                    </option>
                  ))}
                </select>
                {target === "new" ? (
                  <input
                    aria-label="新篇的标题"
                    {...FIELDS.createEntry.title}
                    value={newTitles[group.key] ?? ""}
                    onChange={(e) =>
                      setNewTitles((t) => ({ ...t, [group.key]: e.target.value }))
                    }
                    placeholder="新篇的标题"
                    className="min-h-10 flex-1 rounded-xl border border-(--border) bg-(--surface) px-3"
                  />
                ) : null}
                <button
                  type="button"
                  disabled={busyKey === group.key}
                  onClick={() => void importGroup(group)}
                  className="min-h-10 rounded-full bg-(--accent) px-4 text-sm font-medium text-white disabled:opacity-50"
                >
                  {busyKey === group.key ? "正在导入…" : "导入这一组"}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setGroups((prev) => prev.filter((g) => g.key !== group.key))
                  }
                  className="min-h-10 px-2 text-sm text-(--dim)"
                >
                  先不要
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

export function EditorSection({
  collectionId,
  detail,
}: {
  collectionId: number;
  detail: CollectionDetail;
}) {
  const [adding, setAdding] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [error, setError] = useState("");

  const removeEntry = useMutation({
    mutationFn: async (id: number) => await api.deleteEntry({ id }),
    onSuccess: () => setConfirmDeleteId(null),
    onError: (e) => setError(errText(e)),
  });

  const byDate = useMemo(() => {
    const map = new Map<string, EntryRow[]>();
    for (const e of detail.entries) {
      const d = e.occurredAt.slice(0, 10);
      const list = map.get(d) ?? [];
      list.push(e);
      map.set(d, list);
    }
    return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [detail.entries]);

  return (
    <div className="space-y-6">
      <PhotoImport collectionId={collectionId} entries={detail.entries} />
      {error ? <p className="text-sm text-(--accent)">{error}</p> : null}
      {adding ? (
        <EntryForm
          collectionId={collectionId}
          entry={null}
          onDone={() => setAdding(false)}
        />
      ) : (
        <button
          type="button"
          onClick={() => setAdding(true)}
          className="min-h-12 w-full rounded-[var(--radius)] border border-dashed border-(--accent) text-sm font-medium text-(--accent)"
        >
          ＋ 新添一篇
        </button>
      )}
      {byDate.map(([date, dayEntries]) => (
        <section key={date} aria-label={date}>
          <h3 className="font-song text-lg font-semibold">
            {date.slice(5).replace("-", " 月 ")} 日
          </h3>
          <div className="mt-2 space-y-3">
            {dayEntries.map((entry) =>
              editingId === entry.id ? (
                <EntryForm
                  key={entry.id}
                  collectionId={collectionId}
                  entry={entry}
                  onDone={() => setEditingId(null)}
                />
              ) : (
                <article
                  key={entry.id}
                  className="glass rounded-[var(--radius)] p-5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm text-(--accent)">
                        {entry.occurredAt.slice(11, 16)}
                      </p>
                      <h4 className="font-song text-xl font-semibold">
                        {entry.title}
                      </h4>
                      {entry.placeName ? (
                        <p className="mt-0.5 text-sm text-(--dim)">
                          {entry.placeName}
                        </p>
                      ) : null}
                    </div>
                    <div className="flex shrink-0 gap-1">
                      <button
                        type="button"
                        onClick={() => setEditingId(entry.id)}
                        className="min-h-10 rounded-full px-3 text-sm text-(--accent)"
                      >
                        改
                      </button>
                      {confirmDeleteId === entry.id ? (
                        <button
                          type="button"
                          disabled={removeEntry.isPending}
                          onClick={() => removeEntry.mutate(entry.id)}
                          className="min-h-10 rounded-full bg-(--accent) px-3 text-sm font-medium text-white"
                        >
                          确认删除
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(entry.id)}
                          className="min-h-10 rounded-full px-3 text-sm text-(--dim)"
                        >
                          删
                        </button>
                      )}
                    </div>
                  </div>
                  {entry.body ? (
                    <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-(--dim)">
                      {entry.body}
                    </p>
                  ) : (
                    <p className="mt-2 text-sm text-(--dim)">正文还没写</p>
                  )}
                  <EntryPhotos entry={entry} blobUrls={detail.blobUrls} />
                </article>
              ),
            )}
          </div>
        </section>
      ))}
      {detail.entries.length === 0 ? (
        <p className="py-6 text-center text-sm text-(--dim)">
          这个集还一篇都没有，先添一篇，或者用上面的照片导入建成一篇。
        </p>
      ) : null}
    </div>
  );
}
