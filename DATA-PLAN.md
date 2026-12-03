# Data Plan

## Context provenance
- `这个可以发展成一个平台，之后就可以自己编辑，然后自动生成，可以吗？` (verbatim user request; the platform = self-editing + auto-generation)
- `第一个和第二个。还有就是，这个云南之行是一个集，启动页可以选集，可以新添集，可以删除集。` (verbatim user request; scope = editing + auto-generation, collections as the top-level unit, home page selects/adds/deletes collections)
- Platform v1 spec from the follow-up brief: home = collection list (name, date range, entry count, photo count, cover); Yunnan collection pre-exists (2026-08-06 to 2026-08-12, 17 entries, 17 places, 79 photos); in-collection editing (add/edit/delete entries, add/delete photos); photo upload auto-reads EXIF (time, GPS, altitude) and auto-groups by day/place; WGS84 → GCJ02 conversion before map pinning; Generate produces the journal page in the existing page's shape (by-day paging, time order, long entries collapsed to first paragraph, short entries open, per-entry mini map, top route, auto counts); draft copy in the user's earlier long-form tone goes into the body field as an editable draft, never auto-finalized; preview first, then save as the collection's official page.
- Style continuity: white background, liquid glass, vermilion (朱红) primary, Songti serif display titles — carried from the finished 鸿雪·云南之行 page.

## Tested sources
### Existing finished page: ~/workspace/ts-spaces/hong-xue-yun-nan-zhi-xing/index.html (user's own completed 鸿雪·云南之行 artifact)
**Used by**: seedInitial action (Yunnan collection skeleton + verbatim body text + coordinates + published snapshot)
**Test command**: python3 regex extraction over index.html (day panels, entry articles, map init coordinates)
**Sample output**: 7 day panels 2026-08-06..08-12; 17 entries in order — 出发…！(08-06 10:31 齐鑫花园), 济宁机场(12:00 济宁大安机场, 1 photo), 落地(15:36 昆明机场, 3), 昆明老街(17:45, 10), 昆明的雨(08-07 12:20 翠湖, 10), 大理石板烧(20:18, 3), 新火把节(22:22 大理古城, 3), 登悟(08-08 11:02 苍山中和寺, 4), 环洱(19:03 洱海, 5), 再环洱(08-09 16:52 洱海, 17), 丽江晚饭(21:41 丽江古城大研, 1), 丽江早餐(08-10 08:39, 1), 虎跳峡(12:17 上虎跳, 1), 束河古镇(16:02, 6), 玉龙雪山(08-11 07:49, 8), 松赞林寺(08-12 09:58, 5), 独克宗古城(16:40, 1) = 79 photos; 17 GCJ02 coordinate pairs in entry order (e.g. 35.4068,116.6152 齐鑫花园 … 27.7954,99.7083 独克宗古城); body text extracted verbatim per entry (40–1285 chars each).
**Processing**: a build-time script extracts title/time/place/body/coords/photo-count per entry into a seed data module; the seed action inserts them once (idempotent, only when collections table is empty) together with a published-page snapshot so the Yunnan collection opens as its journal page. Photo counts are skeleton counts (legacyPhotoCount); the photos themselves stay in the finished page, per the brief's skeleton-only instruction.

### Cover image: assets/photos/e14-01.jpg from the finished page (user's own photo)
**Used by**: Yunnan collection card cover on the home page
**Test command**: muse.read on the file (visual check) + gm identify (1200px-class JPEG)
**Sample output**: Jade Dragon Snow Mountain （玉龙雪山） under blue sky with a cloud band — visually confirmed as the actual subject.
**Processing**: copied into client/src/assets/yunnan-cover.jpg and imported by the client; referenced by the seeded collection only.

## Long-term data behavior
- **Refresh policy**: none; all data is user-owned records in ctx.db, read live on every open. No scheduled refresh.
- **Growth**: user adds collections, entries, and uploaded photos (blobs) over time; generated-page snapshots are stored per save (latest published snapshot per collection is the official page).
- **Ordering**: entries always sorted by occurredAt; days ascending; route stops derived in time order.
- **Time semantics**: entry occurredAt is an event time in Asia/Shanghai, stored as an ISO local datetime string and rendered as-is (no viewer-timezone conversion); photo takenAt comes from EXIF DateTimeOriginal (camera-local, treated as Asia/Shanghai).

## Rejected approaches
- **Importing all 79 Yunnan photos as blobs at seed time**: brief explicitly says seed the skeleton only （篇名、日期、地点、照片数）; the photos and finished layout already live in the existing 鸿雪·云南之行 page.
- **Pinning raw WGS84 EXIF coordinates on the Amap-based mini map**: brief requires WGS84 → GCJ02 conversion first; both coordinate pairs are stored, GCJ02 used for display.
- **Auto-finalizing AI draft copy**: brief requires the draft to land in the body field for the user to edit; generation never overwrites a saved body without the user saving it.
