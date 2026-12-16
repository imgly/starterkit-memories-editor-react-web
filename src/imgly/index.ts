/**
 * CE.SDK Memories Editor - Initialization Module
 *
 * Builds a slideshow from picked photos and video clips: a title card, a Ken
 * Burns drift on every photo, a transition between every slide and a style.
 * The slides sit on the main track of the editor's timeline.
 *
 * @see https://img.ly/docs/cesdk/js/get-started/overview-e18f40/
 */

import type CreativeEditorSDK from '@cesdk/cesdk-js';
import type { CreativeEngine } from '@cesdk/cesdk-js';
import {
  BlurAssetSource,
  ColorPaletteAssetSource,
  CropPresetsAssetSource,
  DemoAssetSources,
  EffectsAssetSource,
  FiltersAssetSource,
  ImageColorsAssetSource,
  TypefaceAssetSource,
  UploadAssetSources
} from '@cesdk/cesdk-js/plugins';

import { adoptBlock, adoptReplacedSong } from './adopt';
import { MemoriesEditorConfig } from './config/plugin';
import { STYLE_PANEL_ID } from './config/ui/stylePanel';
import { DEFAULT_TITLE, SONG_SOURCE_ID } from './constants';
import { DEMO_ASSETS_BASE_URL } from './demo-assets';
import type { MediaItem } from './media';
import {
  UNUSED_SOURCE_ID,
  addUnused,
  registerUnusedSource,
  rememberSlides
} from './photo-pool';
import { SLIDES_SOURCE_ID, registerSlidesSource } from './slides-source';
import { readSettings, slideTransition, styleSettings } from './slideshow';
import {
  createBaseTracks,
  createMontage,
  createScene,
  createTitle,
  findClips,
  findTracks,
  settleSlides,
  titleBlocks
} from './scene';
import {
  STYLE_SOURCE_ID,
  applyStyle,
  applyStyleSong,
  fitBackdrop,
  settleWithoutSong,
  registerStyleAssetSource
} from './style-applier';
import { DEFAULT_STYLE, styleById } from './styles';
import {
  ANIMATION_SOURCE_ID,
  TRANSITION_SOURCE_ID,
  registerMotionAssetSources
} from './motion-sources';

export { MemoriesEditorConfig } from './config/plugin';
export { MINIMUM_LOADING_MS } from './constants';
export * from './media';

const IMAGE_SOURCE_ID = 'ly.img.image';
/** The photos of the image library that "Use examples" takes, by asset ID. */
export const EXAMPLE_ASSET_IDS = [
  'ly.img.image.sample_1',
  'ly.img.image.sample_10',
  'ly.img.image.sample_11',
  'ly.img.image.sample_12',
  'ly.img.image.sample_13',
  'ly.img.image.sample_14'
];
/**
 * More sample photos that "Use examples" puts under "Not used" in the Photos
 * panel, to show how a photo goes into the slideshow and out again.
 */
const UNUSED_EXAMPLE_ASSET_IDS = [
  'ly.img.image.sample_2',
  'ly.img.image.sample_4',
  'ly.img.image.sample_7'
];
/**
 * A small copy of each sample photo. The kit ships them in `public/`, so the
 * host app can show them before the engine has started.
 */
export const EXAMPLE_THUMBNAILS = EXAMPLE_ASSET_IDS.map(
  (id) => `${DEMO_ASSETS_BASE_URL}/ly.img.memories.examples/${id}.webp`
);

/** What the host app picked on the start screen, and its handlers. */
export interface MemoriesEditorOptions {
  /** The picked media. Empty: the slideshow uses sample photos. */
  items: MediaItem[];
  title: string;
  /** The back button: return to the start screen. */
  onBack: () => void;
}

/**
 * Initialize the Memories editor and build the slideshow from the picked
 * media.
 *
 * @param cesdk - The CreativeEditorSDK instance to configure
 * @param options - The picked media, the title and the host app's handlers
 */
export async function initMemoriesEditor(
  cesdk: CreativeEditorSDK,
  options: MemoriesEditorOptions
): Promise<void> {
  const engine = cesdk.engine;
  await cesdk.addPlugin(new MemoriesEditorConfig({ onBack: options.onBack }));

  await Promise.all([
    cesdk.addPlugin(new BlurAssetSource()),
    cesdk.addPlugin(new ColorPaletteAssetSource()),
    cesdk.addPlugin(new CropPresetsAssetSource()),
    cesdk.addPlugin(new EffectsAssetSource()),
    cesdk.addPlugin(new FiltersAssetSource()),
    cesdk.addPlugin(new ImageColorsAssetSource()),
    // The typefaces that the styles use for the title.
    cesdk.addPlugin(new TypefaceAssetSource()),
    cesdk.addPlugin(
      new DemoAssetSources({
        include: ['ly.img.image.*', 'ly.img.video.*', 'ly.img.audio.*']
      })
    ),
    cesdk.addPlugin(
      new UploadAssetSources({
        include: ['ly.img.image.upload', 'ly.img.video.upload', SONG_SOURCE_ID]
      })
    ),
    registerStyleAssetSource(engine)
  ]);
  registerMotionAssetSources(engine);

  const history: HistoryState = { steps: 0, isRetaking: false };
  engine.asset.registerApplyMiddleware(
    async (sourceId, asset, apply, context) => {
      // A card of the style library applies its style and adds no block.
      if (sourceId === STYLE_SOURCE_ID) {
        requestStyle(cesdk, asset.id);
        return undefined;
      }
      // A motion card only sets the motion of the slideshow, in its panel.
      if (
        sourceId === ANIMATION_SOURCE_ID ||
        sourceId === TRANSITION_SOURCE_ID
      ) {
        return undefined;
      }
      // A photo or video joins the slides on the main track. The default
      // adds an overlay above them.
      const block = await apply(sourceId, asset, {
        ...context,
        clipType: 'clip'
      });
      if (block != null) {
        // The Photos panel names the slide in its grid.
        if (engine.block.getName(block) === '' && asset.label != null) {
          engine.block.setName(block, asset.label);
        }
        const steps = history.steps;
        try {
          await adoptBlock(engine, block);
        } catch (error) {
          // The clip of a video that did not load is gone. The undo step
          // that the library took for it meanwhile goes too, otherwise Undo
          // has a step that changes nothing.
          if (history.steps !== steps) {
            history.isRetaking = true;
            engine.editor.removeUndoStep();
            history.isRetaking = false;
          }
          throw error;
        }
        // A video has to load, and the library adds its undo step meanwhile.
        // That step is taken again, otherwise Undo and Redo bring the video
        // back without its cut and its style. A photo is done at once.
        if (!engine.block.isValid(block)) {
          // An Undo or a delete took the clip away while its video loaded.
          return undefined;
        }
        if (history.steps !== steps) {
          retakeUndoStep(engine, history);
        }
      }
      return block;
    }
  );
  // Replace in the inspector bar puts another song into the same block.
  engine.asset.registerApplyToBlockMiddleware(
    async (sourceId, asset, block, applyToBlock) => {
      const steps = history.steps;
      await applyToBlock(sourceId, asset, block);
      await adoptReplacedSong(engine, block);
      if (history.steps !== steps) {
        retakeUndoStep(engine, history);
      }
    }
  );

  await addDemoSongs(engine);
  const stopSlidesSource = registerSlidesSource(engine, (error) => {
    console.error(error);
    cesdk.ui.showNotification({
      type: 'error',
      message: error instanceof Error ? error.message : String(error)
    });
  });
  registerUnusedSource(engine);

  let items = options.items;
  if (items.length === 0) {
    items = await exampleMedia(engine, EXAMPLE_ASSET_IDS, FIRST_EXAMPLE_DATE);
    addUnused(
      engine,
      await exampleMedia(
        engine,
        UNUSED_EXAMPLE_ASSET_IDS,
        FIRST_EXAMPLE_DATE + DAY_MS / 2
      )
    );
  }
  const page = createScene(engine);
  createBaseTracks(engine, page);
  const textTrack = findTracks(engine)?.text;
  const hasTitle =
    textTrack != null &&
    // The title card is on by default. Clearing it in the Style panel hides it.
    (await createTitle(
      engine,
      page,
      options.title.trim() || DEFAULT_TITLE,
      items,
      textTrack
    ));
  // A style chosen later blends the clips again, so nothing here assumes a
  // particular overlap.
  await createMontage(
    engine,
    page,
    items,
    hasTitle,
    styleSettings(DEFAULT_STYLE)
  );
  engine.block.setLooping(page, true);
  fitBackdrop(engine, page);
  rememberSlides(engine);
  await applyStyleSong(engine, undefined, DEFAULT_STYLE);

  // The timeline moves, adds and removes slides. After each of its edits the
  // kit settles the slideshow again, inside the undo step of that edit.
  let order = '';
  let lastSlide: number | undefined;
  const stopSettling = engine.editor.onHistoryUpdatedWithKind(() => {
    history.steps += 1;
    const current = engine.scene.getCurrentPage();
    const tracks = findTracks(engine);
    if (current == null || tracks == null || history.isRetaking) {
      return;
    }
    const clips = findClips(engine, tracks);
    // The order of every clip on the track, because a slide can also move
    // behind the tail. The title counts too: without it the slides start at
    // the page start.
    const children =
      tracks.media == null ? [] : engine.block.getChildren(tracks.media);
    const currentOrder = [titleBlocks(engine).length, ...children].join();
    const hasMoved = currentOrder !== order;
    const previousLast = lastSlide;
    order = currentOrder;
    lastSlide = clips[clips.length - 1];
    // Undo and Redo restore a slideshow that is settled already. A change
    // there would also take the Redo steps away, so only a new edit counts:
    // after one, nothing is left to redo.
    if (!engine.editor.canRedo()) {
      const transition = slideTransition(readSettings(engine, current));
      const hasSettled =
        hasMoved && settleSlides(engine, tracks, previousLast, transition);
      // The song is a child of the page, so its delete in the timeline does
      // not change the order of the media track.
      const hasLostSong = settleWithoutSong(engine, current);
      if (hasSettled || hasLostSong) {
        retakeUndoStep(engine, history);
        lastSlide = findClips(engine, tracks).pop();
      }
    }
    // The backdrop has to last as long as the slideshow.
    fitBackdrop(engine, current);
    // The style library draws its cards again, so the ring is on the card
    // of the style that is applied now, also after Undo and Redo.
    engine.asset.assetSourceContentsChanged(STYLE_SOURCE_ID);
    engine.asset.assetSourceContentsChanged(ANIMATION_SOURCE_ID);
    engine.asset.assetSourceContentsChanged(TRANSITION_SOURCE_ID);
    // The Music panel rings the card of the song that plays now.
    engine.asset.assetSourceContentsChanged(SONG_SOURCE_ID);
    // The Photos panel draws the slides and the files not used again.
    rememberSlides(engine);
    engine.asset.assetSourceContentsChanged(SLIDES_SOURCE_ID);
    engine.asset.assetSourceContentsChanged(UNUSED_SOURCE_ID);
  });
  // The next configuration has no slideshow to follow, so a reset ends both.
  const stopOnReset = cesdk.onReset(() => {
    stopSettling();
    stopSlidesSource();
    stopOnReset();
  });
  // Undo must not lead back into the half-built slideshow.
  const setupHistory = engine.editor.getActiveHistory();
  engine.editor.setActiveHistory(engine.editor.createHistory());
  engine.editor.destroyHistory(setupHistory);
  engine.editor.addUndoStep();

  cesdk.panels.open(STYLE_PANEL_ID);
  await cesdk.actions.run('zoom.toPage', { autoFit: true });
}

/** The day of the first example photo. Each next example is a day later. */
const FIRST_EXAMPLE_DATE = Date.UTC(2026, 6, 4, 10);
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Sample photos from the editor's image library, for a visitor without files
 * at hand. The library has no capture dates, so each photo gets one a day
 * apart, otherwise Sort by date changes nothing. The unused examples take the
 * half days, so a photo put back sorts in between.
 */
async function exampleMedia(
  engine: CreativeEngine,
  ids: string[],
  firstDate: number
): Promise<MediaItem[]> {
  const assets = await Promise.all(
    ids.map((id) => engine.asset.fetchAsset(IMAGE_SOURCE_ID, id))
  );
  return assets.flatMap((asset, index) =>
    asset?.meta?.uri == null
      ? []
      : [
          {
            id: index + 1,
            url: asset.meta.uri,
            isVideo: false,
            name: asset.label,
            creationDate: firstDate + index * DAY_MS
          }
        ]
  );
}

/**
 * Lists the demo songs with the uploaded songs, so the Music panel shows the
 * music as one list.
 */
async function addDemoSongs(engine: CreativeEngine): Promise<void> {
  const songs = await engine.asset.findAssets('ly.img.audio', {
    page: 0,
    perPage: 100
  });
  for (const song of songs.assets) {
    engine.asset.addAssetToSource(SONG_SOURCE_ID, {
      id: song.id,
      label: { en: song.label ?? '' },
      meta: song.meta
    });
  }
}

/** What the kit knows about the undo history of one editor. */
interface HistoryState {
  /** How often the history was updated. */
  steps: number;
  /** Set while the kit takes an undo step again, so it does not react to that. */
  isRetaking: boolean;
}

/**
 * Takes the last undo step again, so that it also holds the changes the kit
 * made after it. One Undo then reverts the user's edit and the kit's part.
 */
function retakeUndoStep(engine: CreativeEngine, history: HistoryState): void {
  history.isRetaking = true;
  engine.editor.removeUndoStep();
  engine.editor.addUndoStep();
  history.isRetaking = false;
}

/**
 * The style apply that runs for an editor, with the style that was asked for
 * meanwhile. An apply edits the clips across waits, so a second one that
 * starts in between works on blocks the first one destroys.
 */
const styleRequests = new WeakMap<CreativeEditorSDK, { next?: string }>();

/**
 * Applies the style with `styleId`. While a style is applied, a new request
 * waits and replaces an earlier one that waits: the last click wins. A
 * failure shows as a notification in the editor.
 */
async function requestStyle(
  cesdk: CreativeEditorSDK,
  styleId: string
): Promise<void> {
  const running = styleRequests.get(cesdk);
  if (running != null) {
    running.next = styleId;
    return;
  }
  const request: { next?: string } = { next: styleId };
  styleRequests.set(cesdk, request);
  const engine = cesdk.engine;
  try {
    while (request.next != null) {
      const style = styleById(request.next);
      request.next = undefined;
      const page = engine.scene.getCurrentPage();
      if (page != null) {
        await applyStyle(engine, page, style);
      }
    }
  } catch (error) {
    console.error(error);
    cesdk.ui.showNotification({
      type: 'error',
      message: error instanceof Error ? error.message : String(error)
    });
  } finally {
    styleRequests.delete(cesdk);
  }
}
