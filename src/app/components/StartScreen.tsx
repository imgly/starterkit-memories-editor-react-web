/**
 * The start screen: add photos and videos, put them in order, give the
 * memory a title, then create it.
 */

import { useEffect, useId, useRef, useState } from 'react';
import type { DragEvent } from 'react';
import classNames from 'classnames';

import { addMedia, nextMediaId, removeAll, toggleSort } from '../../imgly';
import type { MediaDraft } from '../../imgly';
import { importMedia, releaseMedia } from '../media-import';
import Icon from './Icon';
import MediaTiles from './MediaTiles';
import styles from './StartScreen.module.css';

interface StartScreenProps {
  draft: MediaDraft;
  onChange: (draft: MediaDraft) => void;
  title: string;
  onTitleChange: (title: string) => void;
  /** Why the last memory could not be created. */
  error: string | null;
  onCreate: () => void;
  /** Creates a memory from the sample photos of the editor. */
  onUseExamples: () => void;
}

function hasFiles(event: DragEvent): boolean {
  return event.dataTransfer.types.includes('Files');
}

export default function StartScreen({
  draft,
  onChange,
  title,
  onTitleChange,
  error,
  onCreate,
  onUseExamples
}: StartScreenProps) {
  const inputId = useId();
  // A second pick can start while the first still imports, so the imports
  // are counted. A flag would be cleared by the one that ends first.
  const [importCount, setImportCount] = useState(0);
  const isImporting = importCount > 0;
  const [isDropTarget, setDropTarget] = useState(false);
  const [skipped, setSkipped] = useState<string[]>([]);

  // An import ends later, so it reads the draft of that moment through this
  // ref. Otherwise it writes back the draft from before the import.
  const latestDraft = useRef(draft);
  latestDraft.current = draft;
  const isMounted = useRef(true);
  useEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
    };
  }, []);

  const handleFiles = async (files: File[]) => {
    if (files.length === 0) {
      return;
    }
    setImportCount((count) => count + 1);
    try {
      const imported = await importMedia(files, 0);
      if (!isMounted.current) {
        // The screen closed meanwhile, so no draft takes the items.
        releaseMedia(imported.items);
        return;
      }
      const current = latestDraft.current;
      const firstId = nextMediaId(current);
      const items = imported.items.map((item, index) => ({
        ...item,
        id: firstId + index
      }));
      onChange(addMedia(current, items));
      setSkipped(imported.skipped);
    } finally {
      if (isMounted.current) {
        setImportCount((count) => count - 1);
      }
    }
  };

  const handleDrop = (event: DragEvent) => {
    if (!hasFiles(event)) {
      return;
    }
    event.preventDefault();
    setDropTarget(false);
    handleFiles([...event.dataTransfer.files]);
  };

  const handleRemoveAll = () => {
    const count = draft.items.length;
    const noun = count === 1 ? 'item' : 'items';
    if (window.confirm(`Remove all ${count} ${noun}?`)) {
      onChange(removeAll(draft));
    }
  };

  const isEmpty = draft.items.length === 0;
  const direction = draft.isSortAscending ? 'oldest' : 'newest';
  const reverse = draft.isSortAscending ? 'newest' : 'oldest';
  const sortTooltip = draft.isSortEnabled
    ? `Sorted by date taken, ${direction} first. Click to put the ${reverse} first.`
    : `Sort by date taken, ${direction} first`;

  return (
    <div className={styles.wrapper}>
      <div className={styles.page}>
        <div
          className={classNames(styles.card, {
            [styles.dropTarget]: isDropTarget
          })}
          onDragOver={(event) => {
            if (hasFiles(event)) {
              event.preventDefault();
              setDropTarget(true);
            }
          }}
          onDragLeave={(event) => {
            // Leaving for a child element fires here too.
            if (!event.currentTarget.contains(event.relatedTarget as Node)) {
              setDropTarget(false);
            }
          }}
          onDrop={handleDrop}
        >
          <section className={styles.section}>
            <h2 className={styles.cardTitle}>1. Add Your Media</h2>
            <input
              id={inputId}
              className={styles.hidden}
              type="file"
              accept="image/*,video/*"
              multiple
              aria-label="Media files"
              onChange={(event) => {
                const files = [...(event.target.files ?? [])];
                // Starts empty again, so picking the same file twice adds it twice.
                event.target.value = '';
                handleFiles(files);
              }}
            />
            <label
              htmlFor={inputId}
              className={classNames(styles.uploadZone, {
                [styles.compact]: !isEmpty
              })}
            >
              <Icon name="upload" size={isEmpty ? 32 : 24} />
              <span className={styles.uploadTitle}>
                {isImporting ? 'Importing…' : 'Drag photos and videos here'}
              </span>
              <span className={styles.hint}>or</span>
              <span className={styles.chooseButton}>Choose from computer</span>
            </label>
            {!isEmpty && (
              <>
                <div className={styles.listActions}>
                  <span className={styles.hint}>Drag to reorder.</span>
                  <button
                    className={styles.iconButton}
                    aria-label="Sort by date"
                    data-tooltip={sortTooltip}
                    aria-pressed={draft.isSortEnabled}
                    onClick={() => onChange(toggleSort(draft))}
                  >
                    <Icon
                      name={
                        draft.isSortAscending
                          ? 'sortAscending'
                          : 'sortDescending'
                      }
                      size={20}
                    />
                  </button>
                  <button
                    className={styles.iconButton}
                    aria-label="Remove all"
                    data-tooltip="Remove all media from the list"
                    onClick={handleRemoveAll}
                  >
                    <Icon name="trash" size={20} />
                  </button>
                </div>
                <MediaTiles draft={draft} onChange={onChange} />
              </>
            )}
            {skipped.length > 0 && (
              <p className={styles.notice} role="alert">
                The browser cannot read {skipped.join(', ')}, so{' '}
                {skipped.length === 1 ? 'it was' : 'they were'} not added.
              </p>
            )}
          </section>

          <section className={styles.section}>
            <h2 className={styles.cardTitle}>2. Add a Title</h2>
            <input
              className={styles.titleInput}
              type="text"
              value={title}
              placeholder="My Amazing Memory"
              aria-label="Title"
              onChange={(event) => onTitleChange(event.target.value)}
            />
            <span className={styles.hint}>
              The title opens the video. Left empty, it reads “My Memories”.
            </span>
          </section>
        </div>

        {error != null && (
          <p className={styles.notice} role="alert">
            The memory could not be created: {error}
          </p>
        )}

        <div className={styles.buttons}>
          <button
            className={styles.primaryButton}
            // The import adds its items only when the whole batch is done,
            // so creating earlier drops them.
            disabled={isEmpty || isImporting}
            onClick={onCreate}
          >
            Create Memory
          </button>
          <button className={styles.secondaryButton} onClick={onUseExamples}>
            Use examples
          </button>
        </div>
      </div>
    </div>
  );
}
