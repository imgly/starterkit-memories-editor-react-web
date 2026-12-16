/**
 * Dock Configuration - Asset Panel
 *
 * Configure the asset dock to control which asset libraries appear.
 *
 * ## `'ly.img.assetLibrary.dock'`
 *
 * A pre-defined component that opens a panel with asset libraries.
 *
 * - `id` - Component ID (e.g., `'ly.img.assetLibrary.dock'`)
 * - `key` - Unique identifier for this entry
 * - `label` - Translation key for the button label
 * - `icon` - Icon name (e.g., `'@imgly/Template'`, `'@imgly/Video'`)
 * - `entries` - Array of asset source IDs to display
 * - `onClick` - Custom click handler (overrides default behavior)
 * - `isSelected` - Boolean or function to control selected state
 * - `isDisabled` - Boolean or function to control disabled state
 * - `size` - Button size: `'normal'` | `'large'`
 * - `variant` - Button variant: `'regular'` | `'plain'`
 * - `color` - Button color: `'accent'` | `'danger'`
 *
 * @see https://img.ly/docs/cesdk/js/user-interface/customization/dock-cb916c/
 * @see https://img.ly/docs/cesdk/js/user-interface/appearance/icons-679e32/
 */

import type CreativeEditorSDK from '@cesdk/cesdk-js';

import { MEDIA_PANEL_ID } from './mediaPanel';
import { MUSIC_PANEL_ID } from './musicPanel';
import {
  ANIMATION_PANEL_ID,
  STYLE_PANEL_ID,
  TRANSITION_PANEL_ID
} from './stylePanel';

/** The panels of the kit. The dock has a button for each. */
export const KIT_PANEL_IDS = [STYLE_PANEL_ID, MEDIA_PANEL_ID, MUSIC_PANEL_ID];

/**
 * Configure the dock panel layout.
 *
 * @param cesdk - The CreativeEditorSDK instance to configure
 */
export function setupDock(cesdk: CreativeEditorSDK): void {
  // #region Dock Appearance
  cesdk.features.configure({
    'ly.img.dock': {
      // Show text labels under dock icons
      hideLabels: false,
      // Icon size: 'normal' or 'large'
      iconSize: 'large'
    }
  });
  // #endregion

  // A dock button that opens and closes a panel of the kit. It is a library
  // button without a library, so it looks and marks itself like one.
  // A detail of a kit panel, such as a motion library or the library of Photos,
  // shows on top of it. The panel's dock button stays marked meanwhile.
  const DETAIL_PANEL_IDS = [
    ANIMATION_PANEL_ID,
    TRANSITION_PANEL_ID,
    'ly.img.panel.assetLibrary'
  ];
  const hasOpenDetail = (id: string) =>
    DETAIL_PANEL_IDS.some((detail) => {
      const state = cesdk.panels.getState(detail);
      return state.status === 'visible' && state.parent === id;
    });
  const panelButton = (panelId: string, icon: string) => {
    const isOpen = () =>
      cesdk.panels.getState(panelId).status === 'visible' ||
      hasOpenDetail(panelId);
    return {
      id: 'ly.img.assetLibrary.dock',
      key: panelId,
      icon,
      label: `panel.${panelId}`,
      entries: [],
      isSelected: isOpen,
      // Closing a panel also closes its details.
      onClick: () =>
        isOpen() ? cesdk.panels.close(panelId) : cesdk.panels.open(panelId)
    };
  };
  cesdk.ui.setComponentOrder({ in: 'ly.img.dock' }, [
    panelButton(STYLE_PANEL_ID, '@imgly/Filter'),
    panelButton(MEDIA_PANEL_ID, '@imgly/Image'),
    panelButton(MUSIC_PANEL_ID, '@imgly/Audio')
  ]);

  // The panels share a slot, so one covers the other. A covered panel
  // closes, otherwise it comes back when the panel over it closes. Its own
  // detail covers it without closing it.
  cesdk.panels.onChange((changes) => {
    for (const { id, state } of changes) {
      const isOwn = (KIT_PANEL_IDS as string[]).includes(id);
      if (isOwn && state.status === 'hidden' && !hasOpenDetail(id)) {
        cesdk.panels.close(id);
      }
    }
  });
}
