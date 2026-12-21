import type CreativeEditorSDK from '@cesdk/cesdk-js';

/** Shows the failure of a panel action as a notification in the editor. */
export function showError(cesdk: CreativeEditorSDK, error: unknown): void {
  console.error(error);
  cesdk.ui.showNotification({
    type: 'error',
    message: error instanceof Error ? error.message : String(error)
  });
}
