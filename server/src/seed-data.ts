// Seed data for the travel-collections platform.
//
// This file intentionally contains no personal diary content: no entry
// titles, dates, places, body text, coordinates, or photo information.
// The platform starts empty; the user creates collections and entries
// in the app, and seedInitial is a no-op kept only so older clients
// calling it keep working.
export interface SeedEntry {
  title: string;
  occurredAt: string;
  placeName: string;
  body: string;
  photoCount: number;
  gcjLat: number;
  gcjLng: number;
  routeName?: string;
  routeHint?: string;
}

export const SEED_DAY_META: ReadonlyArray<{
  date: string;
  title: string;
  subtitle: string;
}> = [];

export const SEED_ENTRIES: SeedEntry[] = [];
