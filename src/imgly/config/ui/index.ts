/**
 * UI Configuration - Orchestrates All UI Setup
 *
 * @see https://img.ly/docs/cesdk/js/user-interface/overview-41101a/
 */

import type CreativeEditorSDK from '@cesdk/cesdk-js';

import { setupCanvas } from './canvas';
import { setupComponents } from './components';
import { setupDock } from './dock';
import { setupInspectorBar } from './inspectorBar';
import { setupMediaPanel } from './mediaPanel';
import { setupMusicPanel } from './musicPanel';
import { setupNavigationBar } from './navigationBar';
import { setupPanels } from './panel';
import { setupStylePanel } from './stylePanel';
import { setupVideoTimeline } from './videoTimeline';

/** What the editor asks the host app to do. */
export interface MemoriesEditorCallbacks {
  /** The back button: return to the start screen. */
  onBack: () => void;
}

/**
 * Set up all UI components for the Memories editor.
 *
 * @param cesdk - The CreativeEditorSDK instance to configure
 * @param callbacks - The host app's handlers
 */
export function setupUI(
  cesdk: CreativeEditorSDK,
  callbacks: MemoriesEditorCallbacks
): void {
  setupPanels(cesdk); // Panel positions first (affects layout)
  setupComponents(cesdk); // Style library
  setupStylePanel(cesdk); // Style, background, timing and title
  setupMediaPanel(cesdk); // The slides, and the sample media
  setupMusicPanel(cesdk); // The song, and the beat matching
  setupNavigationBar(cesdk, callbacks.onBack); // Top bar
  setupCanvas(cesdk); // Canvas bar and context menu
  setupInspectorBar(cesdk); // Contextual toolbar
  setupDock(cesdk); // Left side asset panel
  setupVideoTimeline(cesdk); // Video timeline
}

// Re-export for selective use
export {
  setupCanvas,
  setupComponents,
  setupDock,
  setupInspectorBar,
  setupMediaPanel,
  setupMusicPanel,
  setupNavigationBar,
  setupPanels,
  setupStylePanel,
  setupVideoTimeline
};
