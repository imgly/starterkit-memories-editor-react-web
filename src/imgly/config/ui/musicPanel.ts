/**
 * Custom Panel - The Music panel
 *
 * The soundtrack of the slideshow: upload a song or pick one from the list,
 * or remove it. A slideshow has one song. The Beat pace of the Style panel
 * puts the slides on its beat.
 *
 * The panel keeps no state. It reads the song from the scene, so Undo and
 * Redo show in it.
 *
 * @see https://img.ly/docs/cesdk/js/user-interface/ui-extensions/create-custom-panel-d87b83/
 */

import type CreativeEditorSDK from '@cesdk/cesdk-js';

import { SONG_SOURCE_ID } from '../../constants';
import { followSong, setMusicRemoved } from '../../style-applier';
import { uploadToSource } from '../../upload';
import { MUSIC_ENTRY_ID } from './components';
import { showError } from './notify';

export const MUSIC_PANEL_ID = 'ly.img.memories.panel.music';

/**
 * Register the Music panel.
 *
 * @param cesdk - The CreativeEditorSDK instance to configure
 */
export function setupMusicPanel(cesdk: CreativeEditorSDK): void {
  cesdk.ui.registerPanel(MUSIC_PANEL_ID, ({ builder, engine }) => {
    const page = engine.scene.getCurrentPage();
    if (page == null) {
      return;
    }
    builder.Section('musicSection', {
      children: () => {
        builder.Button('uploadMusic', {
          label: 'memories.panel.upload',
          icon: '@imgly/Upload',
          onClick: async () => {
            try {
              const song = await uploadToSource(
                cesdk,
                'audio/*',
                () => SONG_SOURCE_ID
              );
              if (song != null) {
                await engine.asset.apply(song.context.sourceId, song);
              }
            } catch (error) {
              showError(cesdk, error);
            }
          }
        });
        const songs = engine.block.findByType('audio');
        // Grayed out without a song, so the button keeps its place.
        builder.Button('removeMusic', {
          label: 'memories.panel.removeMusic',
          icon: '@imgly/TrashBin',
          color: 'danger',
          isDisabled: songs.length === 0,
          onClick: async () => {
            try {
              songs.forEach((song) => engine.block.destroy(song));
              // A style brings no song back after this.
              setMusicRemoved(engine, page, true);
              await followSong(engine, page);
              engine.editor.addUndoStep();
            } catch (error) {
              showError(cesdk, error);
            }
          }
        });
      }
    });
    // One list: the user's songs and the demo songs, which the kit adds to
    // the upload source. Outside the section, so the cards line up with the
    // buttons and are wide enough: a section adds its own inset, and the
    // play button and the time of a song card then need more than a cell
    // has, so the cards grow to different sizes.
    builder.Library('music', { entries: [MUSIC_ENTRY_ID] });
  });
}
