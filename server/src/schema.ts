// 鸿雪旅行集 data model.
//
// collections — a 集 (one trip). 云南之行 is seeded as the first collection.
// entries     — a 篇 inside a collection, ordered by occurredAt.
// photos      — user-uploaded photos (bytes in ctx.blobs) attached to an entry,
//               with EXIF metadata read on the client at upload time.
//
// Times: occurredAt / takenAt are event-local ISO strings ("2026-08-06T10:31")
// in Asia/Shanghai, stored and rendered as-is (no viewer conversion).
// Coordinates: EXIF gives WGS84; maps use GCJ02. Both pairs are stored;
// gcj* is what gets pinned.

import { integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const collections = sqliteTable("collections", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  startDate: text("start_date").notNull(), // YYYY-MM-DD
  endDate: text("end_date").notNull(), // YYYY-MM-DD
  // Build-time cover asset key ("yunnan") for the seeded collection; null for
  // user-created collections (they render a typographic cover).
  cover: text("cover"),
  // JSON: [{date, title, subtitle}] — editorial day titles, seeded for 云南.
  dayMetaJson: text("day_meta_json"),
  // JSON snapshot of the generated journal page, frozen at publish time.
  publishedSnapshot: text("published_snapshot"),
  publishedAt: integer("published_at", { mode: "timestamp_ms" }),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const entries = sqliteTable("entries", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  collectionId: integer("collection_id")
    .notNull()
    .references(() => collections.id),
  title: text("title").notNull(),
  occurredAt: text("occurred_at").notNull(), // YYYY-MM-DDTHH:mm (event local)
  placeName: text("place_name").notNull().default(""),
  body: text("body").notNull().default(""),
  gcjLat: real("gcj_lat"),
  gcjLng: real("gcj_lng"),
  wgsLat: real("wgs_lat"),
  wgsLng: real("wgs_lng"),
  altitude: real("altitude"),
  // Photos that live in the finished static page (seeded skeleton only).
  legacyPhotoCount: integer("legacy_photo_count").notNull().default(0),
  // When set, this entry contributes a stop to the generated route.
  routeName: text("route_name"),
  routeHint: text("route_hint"),
  mapBlobKey: text("map_blob_key"),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const photos = sqliteTable("photos", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  entryId: integer("entry_id")
    .notNull()
    .references(() => entries.id),
  blobKey: text("blob_key").notNull(),
  takenAt: text("taken_at"), // EXIF DateTimeOriginal, event local ISO
  wgsLat: real("wgs_lat"),
  wgsLng: real("wgs_lng"),
  gcjLat: real("gcj_lat"),
  gcjLng: real("gcj_lng"),
  altitude: real("altitude"),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});
