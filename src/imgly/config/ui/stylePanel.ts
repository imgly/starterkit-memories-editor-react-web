/**
 * Custom Panel - The Style panel
 *
 * One panel for the look of the whole slideshow: the style, the motion of
 * each photo and between photos, the pace and exact timing, the song and the
 * title card. It is open when the editor starts, and the Style button of the
 * dock closes and opens it. The motion rows open a library of their own.
 *
 * The panel is drawn with the editor's builder components. They keep no
 * state: every value is read from the scene, so Undo and Redo show in them.
 *
 * @see https://img.ly/docs/cesdk/js/user-interface/ui-extensions/create-custom-panel-d87b83/
 */

import type CreativeEditorSDK from '@cesdk/cesdk-js';
import type { CreativeEngine } from '@cesdk/cesdk-js';

import { DEFAULT_TITLE } from '../../constants';
import { PACES, readSettings } from '../../slideshow';
import type { Pace } from '../../slideshow';
import { setTitle, titleBlocks } from '../../scene';
import {
  STYLE_SOURCE_ID,
  appliedStyleId,
  changeSettings,
  rematchBeat,
  setBeatsPerPhoto,
  setPace,
  setTransitionDuration
} from '../../style-applier';
import { BEAT_COUNTS } from '../../beat';
import {
  ANIMATION_SOURCE_ID,
  TRANSITION_SOURCE_ID,
  animationName,
  transitionName
} from '../../motion-sources';
import { styleById } from '../../styles';
import type { SlideAnimation, TransitionType } from '../../styles';
import { MUSIC_PANEL_ID } from './musicPanel';
import { showError } from './notify';

export const STYLE_PANEL_ID = 'ly.img.memories.panel.style';
/** The libraries of the motion, opened from the Style panel. */
export const ANIMATION_PANEL_ID = 'ly.img.memories.panel.animation';
export const TRANSITION_PANEL_ID = 'ly.img.memories.panel.transition';

/** The shortest and the longest time a photo can show, in seconds. */
const PHOTO_DURATION_RANGE = { min: 0.5, max: 15 };
const SHORTEST_TRANSITION = 0.1;

/** The name of the song, for the song row. */
function songName(engine: CreativeEngine, song: number): string {
  const name = engine.block.getName(song);
  return name === '' ? 'memories.panel.music' : name;
}

/**
 * Register the Style panel and the libraries of its motion rows.
 *
 * @param cesdk - The CreativeEditorSDK instance to configure
 */
export function setupStylePanel(cesdk: CreativeEditorSDK): void {
  let titleChanges = Promise.resolve();
  /** The title text before the user hid the card, for when it shows again. */
  let hiddenTitle = DEFAULT_TITLE;
  cesdk.ui.registerPanel(STYLE_PANEL_ID, ({ builder, engine }) => {
    const page = engine.scene.getCurrentPage();
    if (page == null) {
      return;
    }
    const settings = readSettings(engine, page);
    const [title] = titleBlocks(engine);
    const [song] = engine.block.findByType('audio');
    // One change after the other: adding the title card waits for its font,
    // and the next change must find the card.
    const changeTitle = (text: string) => {
      titleChanges = titleChanges
        .then(async () => {
          const style = styleById(appliedStyleId(engine, page));
          await setTitle(engine, page, text, style);
          // The title card moves every cut by its lead.
          await rematchBeat(engine, page);
          engine.editor.addUndoStep();
        })
        // Caught, otherwise one failed change stops every later one.
        .catch((error) => showError(cesdk, error));
    };
    const currentTitle =
      title == null ? '' : engine.block.getString(title, 'text/text');
    const noBeatNotice = (matched: boolean) => {
      if (!matched) {
        cesdk.ui.showNotification({
          message: 'memories.panel.noBeat',
          type: 'info'
        });
      }
    };
    // The engine rejects when it cannot load the song.
    const choosePace = (pace: Pace) =>
      setPace(engine, page, pace)
        .then(noBeatNotice)
        .catch((error) => showError(cesdk, error));

    // In a section, otherwise the grid only fills the height left in the
    // panel: none in the sheet of a phone-sized editor. A click on a card runs
    // the apply middleware of the kit.
    builder.Section('styleSection', {
      children: () => {
        builder.Library('styles', { entries: [STYLE_SOURCE_ID] });
      }
    });

    builder.Section('motionSection', {
      title: 'memories.panel.motion',
      children: () => {
        // Each row opens its library as a detail of the Style panel, with a
        // back button in its header.
        const motionRow = (
          id: string,
          inputLabel: string,
          label: string,
          panelId: string
        ) =>
          // A lone button, so its label sits on the left: a button group
          // centres it.
          builder.Button(`${id}.open`, {
            inputLabel,
            label,
            trailingIcon: '@imgly/ChevronRight',
            labelAlignment: 'left',
            onClick: () =>
              cesdk.panels.open(panelId, { parent: STYLE_PANEL_ID })
          });
        motionRow(
          'animation',
          'memories.panel.animation',
          animationName(settings.animation),
          ANIMATION_PANEL_ID
        );
        motionRow(
          'transition',
          'memories.panel.transition',
          transitionName(settings.transitionType),
          TRANSITION_PANEL_ID
        );
      }
    });

    builder.Section('timingSection', {
      title: 'memories.panel.timing',
      children: () => {
        // The section title names it, so the buttons have no label.
        builder.ButtonGroup('pace', {
          children: () => {
            for (const pace of PACES) {
              const needsSong = pace === 'beat' && song == null;
              builder.Button(`pace.${pace}`, {
                label: `memories.panel.pace.${pace}`,
                isActive: settings.pace === pace,
                isDisabled: needsSong,
                tooltip: needsSong
                  ? 'memories.panel.pace.beatNeedsSong'
                  : undefined,
                onClick: () => choosePace(pace)
              });
            }
          }
        });
        // On the beat a photo lasts whole beats, so the choice is a count.
        const beat = settings.pace === 'beat' ? settings.beat : undefined;
        if (beat != null) {
          builder.ButtonGroup('beatsPerPhoto', {
            inputLabel: 'memories.panel.beatsPerPhoto',
            children: () => {
              for (const beats of BEAT_COUNTS) {
                builder.Button(`beatsPerPhoto.${beats}`, {
                  label: String(beats),
                  isActive: beat.beats === beats,
                  onClick: () =>
                    setBeatsPerPhoto(engine, page, beats)
                      .then(noBeatNotice)
                      .catch((error) => showError(cesdk, error))
                });
              }
            }
          });
        } else {
          builder.NumberInput('photoDuration', {
            inputLabel: 'memories.panel.photoDuration',
            value: settings.photoDuration,
            ...PHOTO_DURATION_RANGE,
            step: 0.1,
            showStepper: true,
            // A typed time is no Pace any more, and not on the beat.
            setValue: (photoDuration) =>
              changeSettings(engine, page, {
                photoDuration,
                pace: undefined,
                beat: undefined
              })
          });
        }
        builder.NumberInput('transitionDuration', {
          inputLabel: 'memories.panel.transitionDuration',
          value: Math.min(settings.transitionDuration, settings.photoDuration),
          min: SHORTEST_TRANSITION,
          // Two slides cannot overlap for longer than a photo shows.
          max: settings.photoDuration,
          step: 0.1,
          showStepper: true,
          setValue: (transitionDuration) =>
            setTransitionDuration(engine, page, transitionDuration).catch(
              (error) => showError(cesdk, error)
            )
        });
      }
    });

    builder.Section('musicSection', {
      title: 'memories.panel.music',
      children: () => {
        // The Music panel picks, uploads and removes the song.
        builder.Button('changeMusic', {
          label:
            song == null ? 'memories.panel.addMusic' : songName(engine, song),
          tooltip: 'memories.panel.changeMusic',
          icon: '@imgly/Audio',
          trailingIcon: '@imgly/ChevronRight',
          labelAlignment: 'left',
          onClick: () => cesdk.panels.open(MUSIC_PANEL_ID)
        });
      }
    });

    builder.Section('titleSection', {
      title: 'memories.panel.title',
      children: () => {
        builder.Checkbox('showTitle', {
          inputLabel: 'memories.panel.showTitle',
          inputLabelPosition: 'right',
          value: title != null,
          setValue: (show) => {
            if (!show) {
              hiddenTitle = currentTitle || DEFAULT_TITLE;
            }
            changeTitle(show ? hiddenTitle : '');
          }
        });
        if (title != null) {
          builder.TextInput('title', {
            inputLabel: 'memories.panel.titleText',
            value: currentTitle,
            setValue: changeTitle
          });
        }
      }
    });
  });

  // A click on a card changes the motion of every slide, as one undo step.
  cesdk.ui.registerPanel(ANIMATION_PANEL_ID, ({ builder, engine }) => {
    const page = engine.scene.getCurrentPage();
    if (page == null) {
      return;
    }
    builder.Library('animations', {
      entries: [ANIMATION_SOURCE_ID],
      onSelect: async (asset) =>
        changeSettings(engine, page, {
          animation: asset.id as SlideAnimation
        })
    });
  });
  cesdk.ui.registerPanel(TRANSITION_PANEL_ID, ({ builder, engine }) => {
    const page = engine.scene.getCurrentPage();
    if (page == null) {
      return;
    }
    builder.Library('transitions', {
      entries: [TRANSITION_SOURCE_ID],
      onSelect: async (asset) =>
        changeSettings(engine, page, {
          transitionType: asset.id as TransitionType
        })
    });
  });
}
