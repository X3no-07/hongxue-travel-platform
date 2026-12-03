// 鸿雪旅行集 actions: collections （集）, entries （篇）, photos, journal
// generation (publish snapshot), EXIF-fed photo upload, draft copywriting,
// and on-demand static mini-maps stored as owned blobs.

import { defineAction, z, type ActionsModule, type Ctx } from "@hatch/space-sdk";
import { asc, eq } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import * as schema from "./schema";
import { YUNNAN_DAY_META, YUNNAN_ENTRIES } from "./seed-data";

const okResponse = z.object({ ok: z.literal(true) });

const coord = z.number().min(-180).max(180).nullable().optional();
const latCoord = z.number().min(-90).max(90).nullable().optional();

const photoOut = z.object({
  id: z.number(),
  blobKey: z.string(),
  takenAt: z.string().nullable(),
  gcjLat: z.number().nullable(),
  gcjLng: z.number().nullable(),
  altitude: z.number().nullable(),
});

const entryOut = z.object({
  id: z.number(),
  title: z.string(),
  occurredAt: z.string(),
  placeName: z.string(),
  body: z.string(),
  gcjLat: z.number().nullable(),
  gcjLng: z.number().nullable(),
  wgsLat: z.number().nullable(),
  wgsLng: z.number().nullable(),
  altitude: z.number().nullable(),
  legacyPhotoCount: z.number(),
  routeName: z.string().nullable(),
  routeHint: z.string().nullable(),
  mapBlobKey: z.string().nullable(),
  photos: z.array(photoOut),
});

const snapshotEntry = z.object({
  id: z.number(),
  title: z.string(),
  occurredAt: z.string(),
  placeName: z.string(),
  body: z.string(),
  gcjLat: z.number().nullable(),
  gcjLng: z.number().nullable(),
  altitude: z.number().nullable(),
  legacyPhotoCount: z.number(),
  mapBlobKey: z.string().nullable(),
  photos: z.array(
    z.object({ blobKey: z.string(), takenAt: z.string().nullable() }),
  ),
});

const snapshotShape = z.object({
  generatedAt: z.string(),
  name: z.string(),
  startDate: z.string(),
  endDate: z.string(),
  counts: z.object({
    days: z.number(),
    entries: z.number(),
    places: z.number(),
    photos: z.number(),
  }),
  route: z.array(z.object({ name: z.string(), hint: z.string() })),
  days: z.array(
    z.object({
      date: z.string(),
      title: z.string(),
      subtitle: z.string(),
      entries: z.array(snapshotEntry),
    }),
  ),
});

type Snapshot = z.infer<typeof snapshotShape>;

const WEEKDAYS = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];
const DAY_NUM = ["第一日", "第二日", "第三日", "第四日", "第五日", "第六日", "第七日", "第八日", "第九日", "第十日"];

function daySubtitle(date: string): string {
  const [y = 1970, m = 1, d = 1] = date.split("-").map(Number);
  const wd = WEEKDAYS[new Date(y, m - 1, d).getDay()] ?? "";
  return `${m} 月 ${d} 日 · ${wd}`;
}

async function buildSnapshot(
  ctx: Ctx,
  collectionId: number,
): Promise<Snapshot> {
  const db = ctx.db<typeof schema>();
  const colRows = await db
    .select()
    .from(schema.collections)
    .where(eq(schema.collections.id, collectionId));
  const col = colRows[0];
  if (!col) throw new Error("这个集不存在了");
  const entryRows = await db
    .select()
    .from(schema.entries)
    .where(eq(schema.entries.collectionId, collectionId))
    .orderBy(asc(schema.entries.occurredAt), asc(schema.entries.id));
  const photoRows = entryRows.length
    ? await db.select().from(schema.photos)
    : [];
  const photosByEntry = new Map<number, typeof photoRows>();
  for (const p of photoRows) {
    const list = photosByEntry.get(p.entryId) ?? [];
    list.push(p);
    photosByEntry.set(p.entryId, list);
  }

  const dayMeta: { date: string; title: string; subtitle: string }[] =
    col.dayMetaJson
      ? (JSON.parse(col.dayMetaJson) as typeof dayMeta)
      : [];
  const metaByDate = new Map(dayMeta.map((d) => [d.date, d]));

  const byDate = new Map<string, typeof entryRows>();
  for (const e of entryRows) {
    const date = e.occurredAt.slice(0, 10);
    const list = byDate.get(date) ?? [];
    list.push(e);
    byDate.set(date, list);
  }
  const dates = [...byDate.keys()].sort();

  const placeKeys = new Set<string>();
  let photoCount = 0;
  for (const e of entryRows) {
    if (e.placeName) {
      placeKeys.add(
        e.gcjLat != null && e.gcjLng != null
          ? `${e.placeName}@${e.gcjLat.toFixed(3)},${e.gcjLng.toFixed(3)}`
          : e.placeName,
      );
    }
    photoCount += e.legacyPhotoCount + (photosByEntry.get(e.id)?.length ?? 0);
  }

  return {
    generatedAt: new Date().toISOString(),
    name: col.name,
    startDate: col.startDate,
    endDate: col.endDate,
    counts: {
      days: dates.length,
      entries: entryRows.length,
      places: placeKeys.size,
      photos: photoCount,
    },
    route: entryRows
      .filter((e) => e.routeName)
      .map((e) => ({ name: e.routeName ?? "", hint: e.routeHint ?? "" })),
    days: dates.map((date, i) => {
      const meta = metaByDate.get(date);
      return {
        date,
        title: meta?.title ?? DAY_NUM[i] ?? `第${i + 1}日`,
        subtitle: meta?.subtitle ?? daySubtitle(date),
        entries: (byDate.get(date) ?? []).map((e) => ({
          id: e.id,
          title: e.title,
          occurredAt: e.occurredAt,
          placeName: e.placeName,
          body: e.body,
          gcjLat: e.gcjLat,
          gcjLng: e.gcjLng,
          altitude: e.altitude,
          legacyPhotoCount: e.legacyPhotoCount,
          mapBlobKey: e.mapBlobKey,
          photos: (photosByEntry.get(e.id) ?? []).map((p) => ({
            blobKey: p.blobKey,
            takenAt: p.takenAt,
          })),
        })),
      };
    }),
  };
}

async function loadCollectionDetail(ctx: Ctx, collectionId: number) {
  const db = ctx.db<typeof schema>();
  const colRows = await db
    .select()
    .from(schema.collections)
    .where(eq(schema.collections.id, collectionId));
  const col = colRows[0];
  if (!col) throw new Error("这个集不存在了");
  const entryRows = await db
    .select()
    .from(schema.entries)
    .where(eq(schema.entries.collectionId, collectionId))
    .orderBy(asc(schema.entries.occurredAt), asc(schema.entries.id));
  const photoRows = entryRows.length
    ? await db.select().from(schema.photos)
    : [];
  const photosByEntry = new Map<number, typeof photoRows>();
  for (const p of photoRows) {
    const list = photosByEntry.get(p.entryId) ?? [];
    list.push(p);
    photosByEntry.set(p.entryId, list);
  }
  const blobUrls: Record<string, string> = {};
  const keys = new Set<string>();
  for (const p of photoRows) keys.add(p.blobKey);
  for (const e of entryRows) if (e.mapBlobKey) keys.add(e.mapBlobKey);
  const published: Snapshot | null = col.publishedSnapshot
    ? (JSON.parse(col.publishedSnapshot) as Snapshot)
    : null;
  if (published) {
    for (const d of published.days)
      for (const e of d.entries) {
        if (e.mapBlobKey) keys.add(e.mapBlobKey);
        for (const p of e.photos) keys.add(p.blobKey);
      }
  }
  for (const key of keys) {
    blobUrls[key] = await ctx.blobs.getUrl(key);
  }
  return { col, entryRows, photosByEntry, published, blobUrls };
}

export const Actions = {
  seedInitial: defineAction({
    description:
      "Seeds the 云南之行 collection (17 entries, verbatim text from the finished page) the first time the platform is opened.",
    request: z.object({}),
    response: z.object({ seeded: z.boolean() }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const existing = await db.select().from(schema.collections);
      if (existing.length > 0) return { seeded: false };
      const inserted = await db
        .insert(schema.collections)
        .values({
          name: "云南之行",
          startDate: "2026-08-06",
          endDate: "2026-08-12",
          cover: "yunnan",
          dayMetaJson: JSON.stringify(YUNNAN_DAY_META),
        })
        .returning({ id: schema.collections.id });
      const colId = inserted[0]?.id;
      if (!colId) throw new Error("seedInitial: insert returned no rows");
      const now = new Date();
      await db.insert(schema.entries).values(
        YUNNAN_ENTRIES.map((e) => ({
          collectionId: colId,
          title: e.title,
          occurredAt: e.occurredAt,
          placeName: e.placeName,
          body: e.body,
          gcjLat: e.gcjLat,
          gcjLng: e.gcjLng,
          legacyPhotoCount: e.photoCount,
          routeName: e.routeName ?? null,
          routeHint: e.routeHint ?? null,
          createdAt: now,
          updatedAt: now,
        })),
      );
      const snapshot = await buildSnapshot(ctx, colId);
      await db
        .update(schema.collections)
        .set({
          publishedSnapshot: JSON.stringify(snapshot),
          publishedAt: new Date(),
        })
        .where(eq(schema.collections.id, colId));
      ctx.invalidateQueries();
      return { seeded: true };
    },
  }),

  listCollections: defineAction({
    description: "Lists all travel collections with their counts for the home shelf.",
    request: z.object({}),
    response: z.object({
      collections: z.array(
        z.object({
          id: z.number(),
          name: z.string(),
          startDate: z.string(),
          endDate: z.string(),
          cover: z.string().nullable(),
          dayCount: z.number(),
          entryCount: z.number(),
          placeCount: z.number(),
          photoCount: z.number(),
          publishedAt: z.string().nullable(),
        }),
      ),
    }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const cols = await db
        .select()
        .from(schema.collections)
        .orderBy(asc(schema.collections.id));
      const allEntries = await db.select().from(schema.entries);
      const allPhotos = await db.select().from(schema.photos);
      const photoCountByEntry = new Map<number, number>();
      for (const p of allPhotos)
        photoCountByEntry.set(p.entryId, (photoCountByEntry.get(p.entryId) ?? 0) + 1);
      return {
        collections: cols.map((col) => {
          const es = allEntries.filter((e) => e.collectionId === col.id);
          const dates = new Set(es.map((e) => e.occurredAt.slice(0, 10)));
          const places = new Set(
            es
              .filter((e) => e.placeName)
              .map((e) =>
                e.gcjLat != null && e.gcjLng != null
                  ? `${e.placeName}@${e.gcjLat.toFixed(3)},${e.gcjLng.toFixed(3)}`
                  : e.placeName,
              ),
          );
          return {
            id: col.id,
            name: col.name,
            startDate: col.startDate,
            endDate: col.endDate,
            cover: col.cover,
            dayCount: dates.size,
            entryCount: es.length,
            placeCount: places.size,
            photoCount: es.reduce(
              (sum, e) => sum + e.legacyPhotoCount + (photoCountByEntry.get(e.id) ?? 0),
              0,
            ),
            publishedAt: col.publishedAt?.toISOString() ?? null,
          };
        }),
      };
    },
  }),

  createCollection: defineAction({
    description: "Creates a new empty travel collection from a name and date range.",
    request: z.object({
      name: z.string().trim().min(1, "先给这个集起个名字").max(40),
      startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "选一个开始日期"),
      endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "选一个结束日期"),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      if (args.endDate < args.startDate)
        throw new Error("结束日期不能早于开始日期");
      const db = ctx.db<typeof schema>();
      const inserted = await db
        .insert(schema.collections)
        .values({
          name: args.name,
          startDate: args.startDate,
          endDate: args.endDate,
        })
        .returning({ id: schema.collections.id });
      const row = inserted[0];
      if (!row) throw new Error("createCollection: insert returned no rows");
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),

  deleteCollection: defineAction({
    description: "Deletes a collection with all its entries and photos. This cannot be undone.",
    request: z.object({ id: z.number().int().positive() }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      const entryRows = await db
        .select()
        .from(schema.entries)
        .where(eq(schema.entries.collectionId, args.id));
      const entryIds = new Set(entryRows.map((e) => e.id));
      const photoRows = (await db.select().from(schema.photos)).filter((p) =>
        entryIds.has(p.entryId),
      );
      for (const p of photoRows) {
        try {
          await ctx.blobs.delete(p.blobKey);
        } catch {
          // blob cleanup is best-effort; the rows go away regardless
        }
      }
      for (const e of entryRows) {
        if (e.mapBlobKey) {
          try {
            await ctx.blobs.delete(e.mapBlobKey);
          } catch {
            // best-effort
          }
        }
      }
      const statements: BatchItem<"sqlite">[] = [
        ...photoRows.map((p) =>
          db.delete(schema.photos).where(eq(schema.photos.id, p.id)),
        ),
        ...entryRows.map((e) =>
          db.delete(schema.entries).where(eq(schema.entries.id, e.id)),
        ),
        db
          .delete(schema.collections)
          .where(eq(schema.collections.id, args.id)),
      ];
      const [first, ...rest] = statements;
      if (first) await db.batch([first, ...rest]);
      ctx.invalidateQueries();
      return { ok: true as const };
    },
  }),

  getCollection: defineAction({
    description:
      "Returns one collection with its entries, photos, published journal snapshot, and resolved blob URLs.",
    request: z.object({ id: z.number().int().positive() }),
    response: z.object({
      collection: z.object({
        id: z.number(),
        name: z.string(),
        startDate: z.string(),
        endDate: z.string(),
        cover: z.string().nullable(),
        publishedAt: z.string().nullable(),
      }),
      entries: z.array(entryOut),
      published: snapshotShape.nullable(),
      blobUrls: z.record(z.string(), z.string()),
    }),
    async handler(ctx, args) {
      const { col, entryRows, photosByEntry, published, blobUrls } =
        await loadCollectionDetail(ctx, args.id);
      return {
        collection: {
          id: col.id,
          name: col.name,
          startDate: col.startDate,
          endDate: col.endDate,
          cover: col.cover,
          publishedAt: col.publishedAt?.toISOString() ?? null,
        },
        entries: entryRows.map((e) => ({
          id: e.id,
          title: e.title,
          occurredAt: e.occurredAt,
          placeName: e.placeName,
          body: e.body,
          gcjLat: e.gcjLat,
          gcjLng: e.gcjLng,
          wgsLat: e.wgsLat,
          wgsLng: e.wgsLng,
          altitude: e.altitude,
          legacyPhotoCount: e.legacyPhotoCount,
          routeName: e.routeName,
          routeHint: e.routeHint,
          mapBlobKey: e.mapBlobKey,
          photos: (photosByEntry.get(e.id) ?? []).map((p) => ({
            id: p.id,
            blobKey: p.blobKey,
            takenAt: p.takenAt,
            gcjLat: p.gcjLat,
            gcjLng: p.gcjLng,
            altitude: p.altitude,
          })),
        })),
        published,
        blobUrls,
      };
    },
  }),

  createEntry: defineAction({
    description: "Adds one entry （篇） to a collection.",
    request: z.object({
      collectionId: z.number().int().positive(),
      title: z.string().trim().min(1, "先写个标题").max(60),
      occurredAt: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "选好日期和时间"),
      placeName: z.string().trim().max(80).default(""),
      body: z.string().max(20000).default(""),
      gcjLat: latCoord,
      gcjLng: coord,
      wgsLat: latCoord,
      wgsLng: coord,
      altitude: z.number().min(-500).max(10000).nullable().optional(),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const inserted = await db
        .insert(schema.entries)
        .values({
          collectionId: args.collectionId,
          title: args.title,
          occurredAt: args.occurredAt,
          placeName: args.placeName,
          body: args.body,
          gcjLat: args.gcjLat ?? null,
          gcjLng: args.gcjLng ?? null,
          wgsLat: args.wgsLat ?? null,
          wgsLng: args.wgsLng ?? null,
          altitude: args.altitude ?? null,
        })
        .returning({ id: schema.entries.id });
      const row = inserted[0];
      if (!row) throw new Error("createEntry: insert returned no rows");
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),

  updateEntry: defineAction({
    description: "Edits an entry's title, time, place, body, or coordinates.",
    request: z.object({
      id: z.number().int().positive(),
      title: z.string().trim().min(1, "标题不能为空").max(60),
      occurredAt: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "选好日期和时间"),
      placeName: z.string().trim().max(80),
      body: z.string().max(20000),
      gcjLat: latCoord,
      gcjLng: coord,
      wgsLat: latCoord,
      wgsLng: coord,
      altitude: z.number().min(-500).max(10000).nullable().optional(),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.entries)
        .where(eq(schema.entries.id, args.id));
      const old = rows[0];
      if (!old) throw new Error("这一篇不存在了");
      const coordsChanged =
        old.gcjLat !== (args.gcjLat ?? null) ||
        old.gcjLng !== (args.gcjLng ?? null);
      await db
        .update(schema.entries)
        .set({
          title: args.title,
          occurredAt: args.occurredAt,
          placeName: args.placeName,
          body: args.body,
          gcjLat: args.gcjLat ?? null,
          gcjLng: args.gcjLng ?? null,
          wgsLat: args.wgsLat ?? null,
          wgsLng: args.wgsLng ?? null,
          altitude: args.altitude ?? null,
          mapBlobKey: coordsChanged ? null : old.mapBlobKey,
          updatedAt: new Date(),
        })
        .where(eq(schema.entries.id, args.id));
      ctx.invalidateQueries();
      return { ok: true as const };
    },
  }),

  deleteEntry: defineAction({
    description: "Deletes one entry and its uploaded photos.",
    request: z.object({ id: z.number().int().positive() }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      const photoRows = await db
        .select()
        .from(schema.photos)
        .where(eq(schema.photos.entryId, args.id));
      for (const p of photoRows) {
        try {
          await ctx.blobs.delete(p.blobKey);
        } catch {
          // best-effort
        }
      }
      const statements: BatchItem<"sqlite">[] = [
        ...photoRows.map((p) =>
          db.delete(schema.photos).where(eq(schema.photos.id, p.id)),
        ),
        db.delete(schema.entries).where(eq(schema.entries.id, args.id)),
      ];
      const [first, ...rest] = statements;
      if (first) await db.batch([first, ...rest]);
      ctx.invalidateQueries();
      return { ok: true as const };
    },
  }),

  addPhoto: defineAction({
    description:
      "Stores one uploaded photo (JPEG bytes as base64) on an entry, with the EXIF metadata the client read from it.",
    request: z.object({
      entryId: z.number().int().positive(),
      dataBase64: z.string().min(1).max(20_000_000),
      mimeType: z.enum(["image/jpeg", "image/png", "image/webp"]),
      takenAt: z.string().max(25).nullable().optional(),
      wgsLat: latCoord,
      wgsLng: coord,
      gcjLat: latCoord,
      gcjLng: coord,
      altitude: z.number().min(-500).max(10000).nullable().optional(),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const bytes = Buffer.from(args.dataBase64, "base64");
      const key = `photos/${args.entryId}/${Date.now()}-${Math.random()
        .toString(36)
        .slice(2, 8)}.jpg`;
      await ctx.blobs.put(key, bytes, { contentType: args.mimeType });
      const db = ctx.db<typeof schema>();
      const inserted = await db
        .insert(schema.photos)
        .values({
          entryId: args.entryId,
          blobKey: key,
          takenAt: args.takenAt ?? null,
          wgsLat: args.wgsLat ?? null,
          wgsLng: args.wgsLng ?? null,
          gcjLat: args.gcjLat ?? null,
          gcjLng: args.gcjLng ?? null,
          altitude: args.altitude ?? null,
        })
        .returning({ id: schema.photos.id });
      const row = inserted[0];
      if (!row) throw new Error("addPhoto: insert returned no rows");
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),

  deletePhoto: defineAction({
    description: "Deletes one uploaded photo from an entry.",
    request: z.object({ id: z.number().int().positive() }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.photos)
        .where(eq(schema.photos.id, args.id));
      const photo = rows[0];
      if (photo) {
        try {
          await ctx.blobs.delete(photo.blobKey);
        } catch {
          // best-effort
        }
        await db
          .delete(schema.photos)
          .where(eq(schema.photos.id, args.id));
      }
      ctx.invalidateQueries();
      return { ok: true as const };
    },
  }),

  draftBody: defineAction({
    description:
      "Drafts journal body text in the user's earlier long-form tone for the entry form; the draft is returned for editing, never saved directly.",
    request: z.object({
      title: z.string().trim().min(1).max(60),
      placeName: z.string().trim().max(80).default(""),
      occurredAt: z.string().max(25).default(""),
      photoCount: z.number().int().min(0).max(500).default(0),
      notes: z.string().max(500).default(""),
    }),
    response: z.object({ draft: z.string() }),
    async handler(ctx, args) {
      const draft = await ctx.inference.complete(
        [
          `为一篇旅行日记起草正文。`,
          `标题：${args.title}`,
          args.placeName ? `地点：${args.placeName}` : "",
          args.occurredAt ? `时间：${args.occurredAt}` : "",
          args.photoCount ? `这一篇有 ${args.photoCount} 张照片` : "",
          args.notes ? `作者随手记下的要点：${args.notes}` : "",
          `只写正文，两到四段，不要标题，不要解释。`,
        ]
          .filter(Boolean)
          .join("\n"),
        {
          system:
            "你替一位年轻作者起草旅行日记正文，模仿他以往长文的调子：第一人称，节奏慢，白描为主，多写具体的细节——光线、声音、手上的触感、当时的一句念头；不堆形容词，不喊口号，不写游记套话和景点介绍。开头往往先落在一个具体的时间或画面上。语言是简体中文。",
          schema: z.string(),
        },
      );
      return { draft };
    },
  }),

  previewJournal: defineAction({
    description:
      "Builds the generated journal page (days, route, counts) from a collection's current entries, without saving it.",
    request: z.object({ collectionId: z.number().int().positive() }),
    response: z.object({ snapshot: snapshotShape }),
    async handler(ctx, args) {
      const snapshot = await buildSnapshot(ctx, args.collectionId);
      return { snapshot };
    },
  }),

  publishJournal: defineAction({
    description:
      "Generates the journal page from current entries and saves it as the collection's official page.",
    request: z.object({ collectionId: z.number().int().positive() }),
    response: z.object({ snapshot: snapshotShape }),
    async handler(ctx, args) {
      const snapshot = await buildSnapshot(ctx, args.collectionId);
      const db = ctx.db<typeof schema>();
      await db
        .update(schema.collections)
        .set({
          publishedSnapshot: JSON.stringify(snapshot),
          publishedAt: new Date(),
        })
        .where(eq(schema.collections.id, args.collectionId));
      ctx.invalidateQueries();
      return { snapshot };
    },
  }),

  ensureEntryMap: defineAction({
    description:
      "Fetches the static mini-map image for an entry's GCJ02 coordinates (URL built by the official map helper on the client) and stores it as an owned blob.",
    request: z.object({
      entryId: z.number().int().positive(),
      mapUrl: z.string().url().max(2000),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const url = new URL(args.mapUrl);
      if (
        url.hostname !== "external.xx.fbcdn.net" ||
        !url.pathname.endsWith("static_map.php")
      ) {
        throw new Error("地图地址不对");
      }
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.entries)
        .where(eq(schema.entries.id, args.entryId));
      const entry = rows[0];
      if (!entry) throw new Error("这一篇不存在了");
      if (entry.mapBlobKey) return { ok: true as const };
      const res = await fetch(args.mapUrl);
      if (!res.ok) throw new Error("地图取图失败，稍后再试");
      const bytes = new Uint8Array(await res.arrayBuffer());
      const key = `maps/entry-${args.entryId}.png`;
      await ctx.blobs.put(key, bytes, { contentType: "image/png" });
      await db
        .update(schema.entries)
        .set({ mapBlobKey: key })
        .where(eq(schema.entries.id, args.entryId));
      ctx.invalidateQueries();
      return { ok: true as const };
    },
  }),
} satisfies ActionsModule;
