/**
 * Custom Panel - The Photos panel
 *
 * The photos and videos of the slideshow, drawn by the editor's asset
 * library as two sections. "In the video" holds the slides in their order,
 * with the library's own upload button. "Not used" keeps what was taken out.
 * A click on a card in either section picks it, one photo at a time, and the
 * up and down buttons between the sections move it to the other one.
 * "Delete" in the menu of a card removes a slide or a file under Not used
 * for good. The Arrange menu above the slides shuffles them or sorts them by
 * date.
 *
 * Both sections are asset sources that read the media track, so an edit in
 * the timeline shows here, and an edit here shows in the timeline. Each edit
 * is an undo step, after which the kit settles the slideshow as it does after
 * a timeline edit: see `settleSlides`.
 *
 * @see https://img.ly/docs/cesdk/js/user-interface/ui-extensions/create-custom-panel-d87b83/
 */

import type CreativeEditorSDK from '@cesdk/cesdk-js';

import { restoreSlide } from '../../adopt';
import {
  UNUSED_SOURCE_ID,
  rememberSlides,
  selectUnused,
  selectedUnused,
  unusedMedia
} from '../../photo-pool';
import {
  findClips,
  findTracks,
  shuffleSlides,
  sortSlidesByDate
} from '../../scene';
import { SLIDES_SOURCE_ID, selectedSlide } from '../../slides-source';

export const MEDIA_PANEL_ID = 'ly.img.memories.panel.media';

/**
 * The icons of the order buttons. The editor's icon set has none for
 * shuffling or for sorting by date.
 */
const ICONS = `<svg xmlns="http://www.w3.org/2000/svg">
  <symbol id="@memories/icon/Shuffle" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
    <path d="M4 7h3.5c2.2 0 3.4 1.1 4.5 3m0 4c1.1 1.9 2.3 3 4.5 3H20"/>
    <path d="M4 17h3.5c2.2 0 3.4-1.1 4.5-3l1.9-3.6C15 8.3 16.2 7 18.4 7H20"/>
    <path d="m17.5 4.5 2.5 2.5-2.5 2.5M17.5 14.5l2.5 2.5-2.5 2.5"/>
  </symbol>
  <symbol id="@memories/icon/SortByDate" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
    <rect x="3.5" y="5" width="11" height="10" rx="2"/>
    <path d="M3.5 9h11M7 3.5v3M11 3.5v3"/>
    <path d="M19 6v13m-3-3 3 3 3-3"/>
  </symbol>
</svg>`;

/**
 * Register the Photos panel.
 *
 * @param cesdk - The CreativeEditorSDK instance to configure
 */
export function setupMediaPanel(cesdk: CreativeEditorSDK): void {
  cesdk.ui.addIconSet('@memories/icons', ICONS);
  // A block selected anywhere, also on the canvas or in the timeline, lets
  // go of a file picked under Not used.
  const { engine } = cesdk;
  const stopFollowingTheSelection = engine.block.onSelectionChanged(() => {
    if (engine.block.findAllSelected().length > 0) {
      selectUnused(engine, undefined);
    }
  });
  // The next configuration has no Photos panel, so a reset ends this one.
  const stopOnReset = cesdk.onReset(() => {
    stopFollowingTheSelection();
    stopOnReset();
  });

  cesdk.ui.registerPanel(MEDIA_PANEL_ID, ({ builder, engine, state }) => {
    const tracks = findTracks(engine);
    if (tracks == null) {
      return;
    }
    const clips = findClips(engine, tracks);
    /** Runs an edit of the slides as one undo step. */
    const edit = (change: () => void) => () => {
      change();
      engine.editor.addUndoStep();
    };

    // One library for each list, so each opens straight as a grid: a
    // library of two entries shows each as one row of cards. In a section, so
    // a library takes the height of its cards and not half the panel.
    builder.Section('slidesSection', {
      title: 'memories.panel.inTheVideo',
      children: () => {
        // Shuffle and sort change only these slides, so they sit here. One
        // menu, since the editor puts two buttons in a row only as a group.
        builder.Dropdown('arrange', {
          label: 'memories.panel.arrange',
          icon: '@memories/icon/Shuffle',
          isDisabled: clips.length < 2,
          children: ({ close }) => {
            builder.Button('shuffle', {
              label: 'memories.panel.shuffle',
              variant: 'plain',
              labelAlignment: 'left',
              icon: '@memories/icon/Shuffle',
              onClick: () => {
                edit(() => shuffleSlides(engine, tracks))();
                close();
              }
            });
            builder.Button('sortByDate', {
              label: 'memories.panel.sortByDate',
              variant: 'plain',
              labelAlignment: 'left',
              icon: '@memories/icon/SortByDate',
              onClick: () => {
                edit(() => sortSlidesByDate(engine, tracks))();
                close();
              }
            });
          }
        });
        // A click on a slide selects it, also in the timeline, and lets go
        // of a file picked under Not used: one photo is picked at a time.
        builder.Library('slides', {
          entries: [SLIDES_SOURCE_ID],
          onSelect: async (asset) => {
            selectUnused(engine, undefined);
            engine.block.select(Number(asset.id));
          }
        });
      }
    });

    // The pick under Not used lives in the pool, which the panel does not
    // watch. The panel draws again when a state value it read changes, so it
    // reads one here, and a click sets a new one.
    const redraw = state('unusedPick', 0);
    void redraw.value;
    const slide = selectedSlide(engine);
    const file = slide == null ? selectedUnused(engine) : undefined;
    // Between the two grids: down takes the picked slide out, up puts the
    // picked file back as the last slide. Grayed out without a pick.
    builder.Section('moveSection', {
      children: () => {
        builder.ButtonGroup('move', {
          children: () => {
            builder.Button('takeOut', {
              label: 'memories.panel.takeOut',
              icon: '@imgly/ArrowDown',
              isDisabled: slide == null,
              onClick: edit(() => {
                if (slide != null) {
                  rememberSlides(engine);
                  engine.block.destroy(slide);
                }
              })
            });
            builder.Button('putBack', {
              label: 'memories.panel.putBack',
              icon: '@imgly/ArrowUp',
              isDisabled: file == null,
              onClick: async () => {
                if (file != null) {
                  selectUnused(engine, undefined);
                  redraw.setValue(performance.now());
                  try {
                    await restoreSlide(engine, file.url);
                  } catch (error) {
                    // Such as a video that the browser cannot decode.
                    console.error(error);
                    cesdk.ui.showNotification({
                      type: 'error',
                      message:
                        error instanceof Error ? error.message : String(error)
                    });
                  }
                }
              }
            });
          }
        });
      }
    });

    // Hidden while empty, otherwise the library shows its empty placeholder.
    if (unusedMedia(engine).length > 0) {
      builder.Section('unusedSection', {
        title: 'memories.panel.notUsed',
        children: () => {
          // A click picks a file, and lets go of a picked slide. A second
          // click lets go of the file.
          builder.Library('unused', {
            entries: [UNUSED_SOURCE_ID],
            onSelect: async (asset) => {
              for (const block of engine.block.findAllSelected()) {
                engine.block.setSelected(block, false);
              }
              const picked = selectedUnused(engine)?.url;
              selectUnused(engine, asset.id === picked ? undefined : asset.id);
              redraw.setValue(performance.now());
            }
          });
        }
      });
    }
  });
}
