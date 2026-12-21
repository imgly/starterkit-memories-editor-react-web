/**
 * CE.SDK Memories Editor - Main App Component
 *
 * The flow: add photos and videos on the start screen, then edit the
 * slideshow built from them.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import CreativeEditor from '@cesdk/cesdk-js/react';
import type CreativeEditorSDK from '@cesdk/cesdk-js';
import type { Configuration } from '@cesdk/cesdk-js';

import {
  EXAMPLE_THUMBNAILS,
  MINIMUM_LOADING_MS,
  createDraft,
  initMemoriesEditor
} from '../imgly';
import type { MediaDraft, MediaItem } from '../imgly';
import LoadingScreen from './components/LoadingScreen';
import StartScreen from './components/StartScreen';
import { releaseMedia } from './media-import';
import styles from './App.module.css';


interface AppProps {
  config: Configuration;
}

/** The items of `before` that `after` no longer holds. */
function removedItems(before: MediaItem[], after: MediaItem[]): MediaItem[] {
  const kept = new Set(after.map((item) => item.id));
  return before.filter((item) => !kept.has(item.id));
}

export default function App({ config }: AppProps) {
  const [screen, setScreen] = useState<'start' | 'editor'>('start');
  const [draft, setDraft] = useState<MediaDraft>(createDraft);
  const [title, setTitle] = useState('');
  /** The media of the open editor. Empty: the sample photos. */
  const [editorItems, setEditorItems] = useState<MediaItem[]>([]);
  const [isLoading, setLoading] = useState(false);
  /** Why the last slideshow could not be built, shown on the start screen. */
  const [buildError, setBuildError] = useState<string | null>(null);


  // The browser has the sample photos' small copies before "Use examples"
  // shows them on the loading screen.
  useEffect(() => {
    for (const url of EXAMPLE_THUMBNAILS) {
      new Image().src = url;
    }
  }, []);

  // The editor calls `init` once, so it reads the latest state through this
  // ref.
  const latest = useRef({ editorItems, title });
  latest.current = { editorItems, title };
  /** When the visitor started the editor, for the minimum loading time. */
  const loadingStarted = useRef(0);

  const closeEditor = useCallback(() => setScreen('start'), []);

  const handleInit = useCallback(
    async (cesdk: CreativeEditorSDK) => {
      try {
        await initMemoriesEditor(cesdk, {
          items: latest.current.editorItems,
          title: latest.current.title,
          onBack: closeEditor
        });
      } catch (error) {
        // A half-built slideshow is of no use, so the visitor returns to the
        // start screen and sees the reason there.
        console.error('The slideshow could not be built.', error);
        setBuildError(error instanceof Error ? error.message : String(error));
        setLoading(false);
        closeEditor();
        return;
      }
      const remaining =
        MINIMUM_LOADING_MS - (Date.now() - loadingStarted.current);
      setTimeout(() => setLoading(false), Math.max(remaining, 0));
    },
    [closeEditor]
  );

  // The editor itself could not start, for example without WebGL. `init`
  // never runs then, so the loading screen ends here.
  const handleError = useCallback(
    ({ cause }: { message: string; cause?: unknown }) => {
      console.error('The editor could not start.', cause);
      setBuildError(cause instanceof Error ? cause.message : String(cause));
      setLoading(false);
      closeEditor();
    },
    [closeEditor]
  );

  const openEditor = (items: MediaItem[]) => {
    loadingStarted.current = Date.now();
    setEditorItems(items);
    setBuildError(null);
    setLoading(true);
    setScreen('editor');
  };

  // No scene exists on the start screen, so a removed item has no reader.
  const changeDraft = (next: MediaDraft) => {
    releaseMedia(removedItems(draft.items, next.items));
    setDraft(next);
  };

  if (screen === 'start') {
    return (
      <StartScreen
        draft={draft}
        onChange={changeDraft}
        title={title}
        onTitleChange={setTitle}
        error={buildError}
        onCreate={() => openEditor(draft.items)}
        onUseExamples={() => openEditor([])}
      />
    );
  }

  return (
    <div className={styles.editorContainer}>
      <div className={styles.editorWrapper}>
        <CreativeEditor
          className={styles.editor}
          config={config}
          init={handleInit}
          onError={handleError}
        />
        {isLoading && <LoadingScreen items={editorItems} />}
      </div>
    </div>
  );
}
