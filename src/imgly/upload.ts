/**
 * Uploads a file that the user picks, and lists it in an asset source.
 */

import type CreativeEditorSDK from '@cesdk/cesdk-js';
import type { CompleteAssetResult } from '@cesdk/cesdk-js';

/**
 * Opens the file picker for `accept`, uploads the picked file with the
 * editor's `uploadFile` action and lists it in the asset source that
 * `sourceFor` names. Returns the listed asset, or null when the user picked
 * no file. `onPicked` gets the file
 * before the upload starts, for work that need not wait for it.
 */
export async function uploadToSource(
  cesdk: CreativeEditorSDK,
  accept: string,
  sourceFor: (file: Blob) => string,
  onPicked?: (file: File) => void
): Promise<CompleteAssetResult | null> {
  let picked: Blob;
  try {
    picked = await cesdk.utils.loadFile({ accept, returnType: 'blob' });
  } catch {
    // The picker rejects when the user closes it without a file.
    return null;
  }
  const file =
    picked instanceof File
      ? picked
      : new File([picked], 'upload', { type: picked.type });
  onPicked?.(file);
  const sourceId = sourceFor(file);
  const asset = await cesdk.actions.run('uploadFile', file, () => {}, {
    sourceId
  });
  cesdk.engine.asset.addAssetToSource(sourceId, asset);
  return cesdk.engine.asset.fetchAsset(sourceId, asset.id);
}
