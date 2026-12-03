# Data Plan

## Context provenance
- `这个可以发展成一个平台，之后就可以自己编辑，然后自动生成，可以吗？` (verbatim user request; the platform = self-editing + auto-generation)
- `第一个和第二个。还有就是，这个云南之行是一个集，启动页可以选集，可以新添集，可以删除集。` (verbatim user request; scope = editing + auto-generation, collections as the top-level unit, home page selects/adds/deletes collections)
- Platform v1 spec from the follow-up brief: home = collection list (name, date range, entry count, photo count, cover); collections pre-exist in the app database; in-collection editing (add/edit/delete entries, add/delete photos); photo upload auto-reads EXIF (time, GPS, altitude) and auto-groups by day/place; WGS84 → GCJ02 conversion before map pinning; Generate produces the journal page (by-day paging, time order, long entries collapsed to first paragraph, short entries open, per-entry mini map, top route, auto counts); draft copy goes into the body field as an editable draft, never auto-finalized; preview first, then save as the collection's official page.
- Style continuity: white background, liquid glass, vermilion (朱红) primary, Songti serif display titles — carried from the finished journal page.

## Tested sources
### Seed data: intentionally empty
**Used by**: seedInitial action (no-op; the platform starts with no collections)
The repository contains no diary content: no entry titles, dates, places, body text, coordinates, or photo information. All collections, entries, and photos are created by the user in the app and live in the server database, not in the repo.

## Long-term data behavior
- **Refresh policy**: none; all data is user-owned records in ctx.db, read live on every open. No scheduled refresh.
- **Growth**: user adds collections, entries, and uploaded photos (blobs) over time; generated-page snapshots are stored per save (latest published snapshot per collection is the official page).
- **Ordering**: entries always sorted by occurredAt; days ascending; route stops derived in time order.
- **Time semantics**: entry occurredAt is an event time in Asia/Shanghai, stored as an ISO local datetime string and rendered as-is (no viewer-timezone conversion); photo takenAt comes from EXIF DateTimeOriginal (camera-local, treated as Asia/Shanghai).

## Rejected approaches
- **Importing photos as blobs at seed time**: not done; photos are uploaded by the user in the app.
- **Pinning raw WGS84 EXIF coordinates on the Amap-based mini map**: brief requires WGS84 → GCJ02 conversion first; both coordinate pairs are stored, GCJ02 used for display.
- **Auto-finalizing AI draft copy**: brief requires the draft to land in the body field for the user to edit; generation never overwrites a saved body without the user saving it.
