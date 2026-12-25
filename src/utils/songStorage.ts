import { SavedSong } from '../types/music';

const SONGS_KEY = 'klasynth_songs_v1';

export function loadSavedSongs(): SavedSong[] {
  try {
    const raw = localStorage.getItem(SONGS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is SavedSong =>
        Boolean(item) &&
        typeof item.id === 'string' &&
        typeof item.name === 'string' &&
        Array.isArray(item.events)
    );
  } catch {
    return [];
  }
}

export function persistSavedSongs(songs: SavedSong[]): void {
  try {
    localStorage.setItem(SONGS_KEY, JSON.stringify(songs));
  } catch {
    // Ignore storage quota errors
  }
}

export function createSongId(): string {
  return `song-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}
