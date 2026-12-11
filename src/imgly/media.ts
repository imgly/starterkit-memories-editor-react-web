/**
 * The picked media and the editable list of the start screen. Pure data.
 */

/** A photo or video clip picked for the slideshow. */
export interface MediaItem {
  /** Stable ID, so a grid keeps track of an item while it is reordered. */
  id: number;
  url: string;
  /** Milliseconds since the epoch, or undefined when the file has no date. */
  creationDate?: number;
  isVideo: boolean;
  /** A still frame of a video, for grids and the title burst. */
  posterUrl?: string;
  /** The file name and the size in pixels, for the editor's upload library. */
  name?: string;
  width?: number;
  height?: number;
}

/** The image that stands for an item in a grid: the photo, or a video's still frame. */
export function mediaThumbnail(
  item: Pick<MediaItem, 'url' | 'isVideo' | 'posterUrl'>
): string | undefined {
  return item.isVideo ? item.posterUrl : item.url;
}

/** Sorts by date. Items without a date go last in both directions. */
export function sortedByDate(
  items: MediaItem[],
  ascending: boolean
): MediaItem[] {
  const missing = ascending ? Infinity : -Infinity;
  return [...items].sort((a, b) => {
    const aDate = a.creationDate ?? missing;
    const bDate = b.creationDate ?? missing;
    if (aDate !== bDate) {
      return ascending ? (aDate < bDate ? -1 : 1) : aDate > bDate ? -1 : 1;
    }
    return ascending ? a.id - b.id : b.id - a.id;
  });
}

function sameOrder(a: MediaItem[], b: MediaItem[]): boolean {
  return a.every((item, index) => item.id === b[index]?.id);
}

/**
 * `true` when already oldest first, `false` when newest first, and `null`
 * when unsorted or too short to tell.
 */
export function detectedSortOrder(items: MediaItem[]): boolean | null {
  if (items.length < 2) {
    return null;
  }
  if (sameOrder(items, sortedByDate(items, true))) {
    return true;
  }
  if (sameOrder(items, sortedByDate(items, false))) {
    return false;
  }
  return null;
}

/**
 * The editable media list of the start screen. The sort button reflects the
 * list: on, with its direction, while the items are in date order, and off
 * once a drag puts them out of order. Off keeps the last direction.
 */
export interface MediaDraft {
  items: MediaItem[];
  isSortEnabled: boolean;
  isSortAscending: boolean;
}

function withSortState(draft: MediaDraft): MediaDraft {
  const ascending = detectedSortOrder(draft.items);
  return ascending === null
    ? { ...draft, isSortEnabled: false }
    : { ...draft, isSortEnabled: true, isSortAscending: ascending };
}

export function createDraft(items: MediaItem[] = []): MediaDraft {
  return withSortState({
    items,
    isSortEnabled: false,
    isSortAscending: true
  });
}

/** An ID no current item uses, also after deletions. */
export function nextMediaId(draft: MediaDraft): number {
  return Math.max(0, ...draft.items.map((item) => item.id)) + 1;
}

/** Appends new items, in date order when sorting is on. */
export function addMedia(draft: MediaDraft, added: MediaItem[]): MediaDraft {
  if (added.length === 0) {
    return draft;
  }
  const combined = [...draft.items, ...added];
  return withSortState({
    ...draft,
    items: draft.isSortEnabled
      ? sortedByDate(combined, draft.isSortAscending)
      : combined
  });
}

/** Moves the item to `index`. An index past either end counts as that end. */
export function moveMedia(
  draft: MediaDraft,
  id: number,
  index: number
): MediaDraft {
  const from = draft.items.findIndex((item) => item.id === id);
  const to = Math.min(Math.max(index, 0), draft.items.length - 1);
  if (from < 0 || from === to) {
    return draft;
  }
  const items = [...draft.items];
  items.splice(to, 0, ...items.splice(from, 1));
  return withSortState({ ...draft, items });
}

/** Flips the direction while sorted. Out of order, the first call restores the last direction. */
export function toggleSort(draft: MediaDraft): MediaDraft {
  const isSortAscending = draft.isSortEnabled
    ? !draft.isSortAscending
    : draft.isSortAscending;
  return {
    ...draft,
    isSortEnabled: true,
    isSortAscending,
    items: sortedByDate(draft.items, isSortAscending)
  };
}

export function removeMedia(draft: MediaDraft, id: number): MediaDraft {
  return withSortState({
    ...draft,
    items: draft.items.filter((item) => item.id !== id)
  });
}

export function removeAll(draft: MediaDraft): MediaDraft {
  return withSortState({ ...draft, items: [] });
}
