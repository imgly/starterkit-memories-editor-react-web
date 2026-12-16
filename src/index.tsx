/**
 * CE.SDK Memories Editor Starterkit - React Entry Point
 *
 * Turns picked photos and video clips into a slideshow video.
 * Users pick their media, then the editor opens with the slideshow built from it.
 *
 * @see https://img.ly/docs/cesdk/js/get-started/overview-e18f40/
 */

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import type { Configuration } from '@cesdk/cesdk-js';

import App from './app/App';

// ============================================================================
// Editor Configuration
// ============================================================================

/**
 * Static CE.SDK configuration.
 */
export const editorConfig: Configuration = {
  userId: 'starterkit-memories-editor-user',

  // Local assets for development


  // A library stays open after a click on a card, so the user can try one
  // style after the other, or add several photos.
  ui: { elements: { libraries: { insert: { autoClose: false } } } }
};

// ============================================================================
// React App Bootstrap
// ============================================================================

const container = document.getElementById('root');
if (!container) {
  throw new Error('Root container not found');
}

const root = createRoot(container);
root.render(
  <StrictMode>
    <App config={editorConfig} />
  </StrictMode>
);
