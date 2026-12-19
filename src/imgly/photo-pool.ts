/**
 * The photos and videos the user took out of the slideshow, as an asset
 * source, so the Photos panel shows them under "Not used". The file is kept
 * when a slide goes: "Add to video" puts it back at the end as a new slide,
 * without the edits of the old one, and only "Delete" lets it go.
 *
 * The pool remembers every file that was ever a slide. "Not used" is the pool
 * without the files that are slides now, so Undo and Redo, which restore the
 * slides, also restore this list.
 */

import type { CreativeEngine } from '@cesdk/cesdk-js';

import type { MediaItem } from './media';
import { findClips, findTracks, slideMedia, slideThumbnail } from './scene';
import { videoStill } from './video-still';

export const UNUSED_SOURCE_ID = 'ly.img.memories.unused';

interface PoolEntry {
  item: MediaItem;
  thumbUri?: string;
}

interface Pool {
  /** Every file that was a slide or came in unused, by its URL. */
  entries: Map<string, PoolEntry>;
  /** The URL of the card selected under "Not used". */
  selected?: string;
}

/** One pool per engine. */
const pools = new WeakMap<CreativeEngine, Pool>();

function poolOf(engine: CreativeEngine): Pool {
  let pool = pools.get(engine);
  if (pool == null) {
    pool = { entries: new Map() };
    pools.set(engine, pool);
  }
  return pool;
}

/** Puts files in the pool that start out unused, such as extra examples. */
export function addUnused(engine: CreativeEngine, items: MediaItem[]): void {
  const { entries } = poolOf(engine);
  for (const item of items) {
    if (!entries.has(item.url)) {
      entries.set(item.url, {
        item,
        thumbUri: item.isVideo ? item.posterUrl : item.url
      });
    }
  }
  engine.asset.assetSourceContentsChanged(UNUSED_SOURCE_ID);
}

/** Selects a card under "Not used", or none. */
export function selectUnused(
  engine: CreativeEngine,
  url: string | undefined
): void {
  poolOf(engine).selected = url;
  engine.asset.assetSourceContentsChanged(UNUSED_SOURCE_ID);
}

/** The selected file under "Not used", while it is still unused. */
export function selectedUnused(engine: CreativeEngine): MediaItem | undefined {
  const { selected } = poolOf(engine);
  return unusedMedia(engine).find((item) => item.url === selected);
}

/** Lets a file go: it leaves "Not used" for good. */
export function deleteUnused(engine: CreativeEngine, url: string): void {
  const pool = poolOf(engine);
  pool.entries.delete(url);
  if (pool.selected === url) {
    pool.selected = undefined;
  }
  engine.asset.assetSourceContentsChanged(UNUSED_SOURCE_ID);
}

function slideUrls(engine: CreativeEngine): Set<string> {
  const tracks = findTracks(engine);
  const clips = tracks == null ? [] : findClips(engine, tracks);
  return new Set(clips.map((clip) => slideMedia(engine, clip).url));
}

/** Adds the files of the slides now to the pool. Call it after each edit. */
export function rememberSlides(engine: CreativeEngine): void {
  const tracks = findTracks(engine);
  if (tracks == null) {
    return;
  }
  const pool = poolOf(engine).entries;
  for (const clip of findClips(engine, tracks)) {
    const item = slideMedia(engine, clip);
    if (pool.has(item.url)) {
      continue;
    }
    const entry: PoolEntry = { item, thumbUri: slideThumbnail(engine, clip) };
    pool.set(item.url, entry);
    if (item.isVideo) {
      // The still of a video takes a moment, and the card shows it then.
      videoStill(engine, clip).then((still) => {
        entry.thumbUri = still;
        engine.asset.assetSourceContentsChanged(UNUSED_SOURCE_ID);
      });
    }
  }
}

/** The files in the pool that are no slide now, in the order they came. */
export function unusedMedia(engine: CreativeEngine): MediaItem[] {
  const used = slideUrls(engine);
  return [...poolOf(engine).entries.values()]
    .filter((entry) => !used.has(entry.item.url))
    .map((entry) => entry.item);
}

/** Registers the asset source of the files that are no slide now. */
export function registerUnusedSource(engine: CreativeEngine): void {
  engine.asset.addSource({
    id: UNUSED_SOURCE_ID,
    async findAssets({ page }) {
      const pool = poolOf(engine);
      const items = page > 0 ? [] : unusedMedia(engine);
      const assets = items.map((item) => ({
        // The URL is the ID: the kit finds the file by it.
        id: item.url,
        label: item.name ?? '',
        active: item.url === pool.selected,
        meta: { thumbUri: pool.entries.get(item.url)?.thumbUri }
      }));
      return {
        assets,
        total: assets.length,
        currentPage: page,
        nextPage: undefined
      };
    },
    // A card is a file, not a block. "Add to video" makes its slide.
    async applyAsset() {
      return undefined;
    },
    // "Delete" in the menu of a card lets the file go for good.
    removeAsset(assetId) {
      deleteUnused(engine, assetId);
    }
  });
}
