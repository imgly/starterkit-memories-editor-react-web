/**
 * Custom Components - The libraries of the kit's panels
 *
 * The styles, the slide animations and the transitions are asset library
 * entries that the Style panel and its motion panels show; a click on a card
 * applies it. The
 * slides and the files not used are the entries of the Photos panel.
 *
 * @see https://img.ly/docs/cesdk/js/user-interface/customization/dock-cb916c/
 */

import type CreativeEditorSDK from '@cesdk/cesdk-js';
import type { AssetResult } from '@cesdk/cesdk-js';

import {
  ANIMATION_SOURCE_ID,
  NONE_CARD,
  TRANSITION_SOURCE_ID
} from '../../motion-sources';
import { SONG_SOURCE_ID } from '../../constants';
import { UNUSED_SOURCE_ID } from '../../photo-pool';
import { readSettings } from '../../slideshow';
import { SLIDES_SOURCE_ID } from '../../slides-source';
import { STYLE_SOURCE_ID, appliedStyleId } from '../../style-applier';
import { DEFAULT_STYLE } from '../../styles';

/** The card of the applied style carries the accent ring. */
const ACTIVE_CARD_STYLE = {
  outline: '2px solid var(--ubq-border_accent-default, #3355ff)',
  outlineOffset: '2px'
};

/**
 * The songs of the Music panel: one list from the upload source, which also
 * holds the demo songs.
 */
export const MUSIC_ENTRY_ID = 'ly.img.memories.music';

/**
 * Register the asset library entries of the kit's panels.
 *
 * @param cesdk - The CreativeEditorSDK instance to configure
 */
export function setupComponents(cesdk: CreativeEditorSDK): void {
  // Small square cards with the name below: four styles to a row in the
  // Style panel, three animations or transitions in their own panels.
  const page = () => cesdk.engine.scene.getCurrentPage();
  const ring = (isActive: boolean) => (isActive ? ACTIVE_CARD_STYLE : {});
  const motionEntry = {
    gridColumns: 3,
    gridItemHeight: 'square',
    gridBackgroundType: 'cover',
    cardLabel: (asset: AssetResult) => asset.label,
    cardLabelPosition: () => 'below' as const,
    cardLabelTruncateLines: () => 'single' as const
  } as const;
  cesdk.ui.addAssetLibraryEntry({
    ...motionEntry,
    gridColumns: 4,
    id: STYLE_SOURCE_ID,
    sourceIds: [STYLE_SOURCE_ID],
    cardStyle: (asset) => {
      const current = page();
      const activeId =
        current == null
          ? DEFAULT_STYLE.id
          : appliedStyleId(cesdk.engine, current);
      // The library has no setting for the gap between cards, 4 px. A
      // slightly smaller card leaves about 6 px.
      return { scale: '0.97', ...ring(asset.id === activeId) };
    }
  });
  cesdk.ui.addAssetLibraryEntry({
    ...motionEntry,
    id: ANIMATION_SOURCE_ID,
    sourceIds: [ANIMATION_SOURCE_ID],
    cardBackgroundPreferences: (asset) =>
      asset.id === 'none'
        ? NONE_CARD
        : { type: 'image', url: asset.meta?.thumbUri ?? '' },
    cardStyle: (asset) => {
      const current = page();
      return ring(
        current != null &&
          readSettings(cesdk.engine, current).animation === asset.id
      );
    }
  });
  cesdk.ui.addAssetLibraryEntry({
    ...motionEntry,
    id: TRANSITION_SOURCE_ID,
    sourceIds: [TRANSITION_SOURCE_ID],
    cardStyle: (asset) => {
      const current = page();
      return ring(
        current != null &&
          readSettings(cesdk.engine, current).transitionType === asset.id
      );
    }
  });

  // The slides of the Photos panel, three cards in a row. The card of
  // the slide selected in the timeline carries the accent ring.
  cesdk.ui.addAssetLibraryEntry({
    id: SLIDES_SOURCE_ID,
    sourceIds: [SLIDES_SOURCE_ID],
    // The library's own upload button and the "Delete" of a card's menu.
    canAdd: true,
    canRemove: true,
    previewBackgroundType: 'cover',
    gridColumns: 3,
    gridItemHeight: 'square',
    gridBackgroundType: 'cover',
    // The label of a slide is its place and its name, and the tooltip of the
    // card shows both. The library has no tooltip setting of its own, so the
    // label on the card is cut after the place. Digits of one width, otherwise
    // a narrow 1 leaves room for the dot after it.
    cardLabel: (asset) => asset.label,
    cardLabelStyle: (asset) => ({
      width: `${asset.label?.indexOf(' ') ?? 1}ch`,
      fontVariantNumeric: 'tabular-nums',
      boxSizing: 'content-box',
      overflow: 'hidden',
      whiteSpace: 'nowrap',
      textOverflow: 'clip'
    }),
    cardStyle: (asset) => (asset.active ? ACTIVE_CARD_STYLE : {})
  });

  // The files taken out of the slideshow, faded so they read as not in it.
  cesdk.ui.addAssetLibraryEntry({
    id: UNUSED_SOURCE_ID,
    sourceIds: [UNUSED_SOURCE_ID],
    canRemove: true,
    previewBackgroundType: 'cover',
    gridColumns: 3,
    gridItemHeight: 'square',
    gridBackgroundType: 'cover',
    cardStyle: (asset) =>
      asset.active ? ACTIVE_CARD_STYLE : { opacity: '0.55' }
  });

  cesdk.ui.addAssetLibraryEntry({
    id: MUSIC_ENTRY_ID,
    sourceIds: [SONG_SOURCE_ID],
    gridColumns: 3,
    gridItemHeight: 'square',
    gridBackgroundType: 'cover',
    cardLabel: (asset) => asset.label,
    // The waveform picture of an uploaded song is wider than it is high, so
    // it fills the card only when it covers it. The card of the song that
    // the slideshow plays carries the accent ring.
    cardStyle: (asset) => {
      const [song] = cesdk.engine.block.findByType('audio');
      const isPlaying =
        song != null &&
        cesdk.engine.block.getString(song, 'audio/fileURI') === asset.meta?.uri;
      return {
        // The library has no setting for the gap between cards, 4 px. A
        // slightly smaller card leaves about 8 px.
        scale: '0.96',
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        ...ring(isPlaying)
      };
    }
  });
}
