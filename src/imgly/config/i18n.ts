/**
 * Internationalization Configuration - Customize Labels and Translations
 *
 * This file configures custom translations for the video editor UI.
 * You can override any built-in label or add translations for new languages.
 *
 * @see https://img.ly/docs/cesdk/js/user-interface/localization-508e20/
 */

import type CreativeEditorSDK from '@cesdk/cesdk-js';

import { SONG_SOURCE_ID } from '../constants';
import { UNUSED_SOURCE_ID } from '../photo-pool';
import { SLIDES_SOURCE_ID } from '../slides-source';
import { ANIMATION_SOURCE_ID, TRANSITION_SOURCE_ID } from '../motion-sources';
import { STYLE_SOURCE_ID } from '../style-applier';
import { MUSIC_ENTRY_ID } from './ui/components';
import { MEDIA_PANEL_ID } from './ui/mediaPanel';
import { MUSIC_PANEL_ID } from './ui/musicPanel';
import {
  ANIMATION_PANEL_ID,
  STYLE_PANEL_ID,
  TRANSITION_PANEL_ID
} from './ui/stylePanel';

/**
 * Configure translations for the video editor.
 *
 * Translations allow you to:
 * - Customize button labels and UI text
 * - Support multiple languages
 * - Match your brand voice
 * - Provide context-specific terminology
 *
 * @param cesdk - The CreativeEditorSDK instance to configure
 *
 * @example Changing the locale
 * ```typescript
 * cesdk.i18n.setLocale('de');
 * ```
 */
export function setupTranslations(cesdk: CreativeEditorSDK): void {
  cesdk.i18n.setTranslations({
    en: {
      [`libraries.${STYLE_SOURCE_ID}.label`]: 'Styles',
      [`libraries.${ANIMATION_SOURCE_ID}.label`]: 'Each photo',
      [`libraries.${TRANSITION_SOURCE_ID}.label`]: 'Between photos',
      [`panel.${ANIMATION_PANEL_ID}`]: 'Each photo',
      [`panel.${TRANSITION_PANEL_ID}`]: 'Between photos',
      [`libraries.${MUSIC_ENTRY_ID}.label`]: 'Music',
      [`libraries.${SLIDES_SOURCE_ID}.label`]: 'In the video',
      [`libraries.${UNUSED_SOURCE_ID}.label`]: 'Not used',
      [`libraries.${MUSIC_ENTRY_ID}.${SONG_SOURCE_ID}.label`]: 'Music',
      [`panel.${STYLE_PANEL_ID}`]: 'Style',
      [`panel.${MEDIA_PANEL_ID}`]: 'Photos',
      [`panel.${MUSIC_PANEL_ID}`]: 'Music',
      'memories.panel.inTheVideo': 'In the video',
      'memories.panel.notUsed': 'Not used',
      'memories.panel.upload': 'Upload',
      'memories.panel.takeOut': 'Move to Not used',
      'memories.panel.putBack': 'Add to video',
      'memories.panel.arrange': 'Arrange',
      'memories.panel.shuffle': 'Shuffle',
      'memories.panel.sortByDate': 'Sort by date',
      'memories.panel.title': 'Title card',
      'memories.panel.showTitle': 'Show title',
      'memories.panel.titleText': 'Title',
      'memories.panel.motion': 'Motion',
      'memories.panel.animation': 'Each photo',
      'memories.panel.transition': 'Between photos',
      'memories.panel.timing': 'Timing',
      'memories.panel.pace.relaxed': 'Relaxed',
      'memories.panel.pace.normal': 'Normal',
      'memories.panel.pace.lively': 'Lively',
      'memories.panel.pace.beat': 'Beat',
      'memories.panel.pace.beatNeedsSong':
        'Add music first. The photos then change on its beat.',
      'memories.panel.photoDuration': 'Seconds per photo',
      'memories.panel.beatsPerPhoto': 'Beats per photo',
      'memories.panel.transitionDuration': 'Transition seconds',
      'memories.panel.music': 'Music',
      'memories.panel.addMusic': 'Add music',
      'memories.panel.changeMusic': 'Change music',
      'memories.panel.removeMusic': 'Remove music',
      'memories.panel.noBeat': 'This song has no clear beat to follow.'
    }
  });

  setupPageTitles(cesdk);
}

/**
 * Show the default page and spread titles in the editor language, such as "Seite 1" in German.
 *
 * The engine shows these settings for a page that keeps its default title template. The scene does not save
 * them, so it keeps the English default and shows in the language of the editor that opens it next.
 *
 * @param cesdk - The CreativeEditorSDK instance to configure
 */
export function setupPageTitles(cesdk: CreativeEditorSDK): void {
  const showPageTitles = () => {
    cesdk.engine.editor.setSetting(
      'page/title/defaultTemplate',
      cesdk.i18n.translate('input.page.titleTemplate', {
        interpolation: { skipOnVariables: true },
        number: '{{ubq.page_index}}',
        separator: '{{ubq.separator}}',
        name: '{{ubq.name}}'
      })
    );
    cesdk.engine.editor.setSetting(
      'page/title/defaultTemplateWithPageSlices',
      cesdk.i18n.translate('input.page.spreadTitleTemplate', {
        interpolation: { skipOnVariables: true },
        number: '{{ubq.page_with_page_slices_index}}'
      })
    );
  };
  showPageTitles();
  const stopFollowingTheLocale = cesdk.i18n.onLocaleChange(showPageTitles);
  // The next configuration sets the titles itself, so a reset ends this one.
  const stopOnReset = cesdk.onReset(() => {
    stopFollowingTheLocale();
    stopOnReset();
  });
}
