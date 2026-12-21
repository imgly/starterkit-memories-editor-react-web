/**
 * Covers the editor while the slideshow is built: the picked media flash in
 * a 4 x 4 grid.
 */

import { useEffect, useMemo, useState } from 'react';
import classNames from 'classnames';

import { EXAMPLE_THUMBNAILS, mediaThumbnail } from '../../imgly';
import type { MediaItem } from '../../imgly';
import Icon from './Icon';
import styles from './LoadingScreen.module.css';

const CELL_COUNT = 16;

function randomBetween(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

/** Shows a random item for a moment, hides it, and repeats with another one, at its own pace. */
function FlashingCell({ thumbnails }: { thumbnails: string[] }) {
  const [thumbnail, setThumbnail] = useState<string>();
  const [isVisible, setVisible] = useState(false);

  useEffect(() => {
    if (thumbnails.length === 0) {
      return undefined;
    }
    let timer: number;
    let isShown = Math.random() < 0.5;
    const flash = () => {
      isShown = !isShown;
      if (isShown) {
        setThumbnail(thumbnails[Math.floor(Math.random() * thumbnails.length)]);
      }
      setVisible(isShown);
      timer = window.setTimeout(
        flash,
        isShown ? randomBetween(300, 400) : randomBetween(300, 500)
      );
    };
    flash();
    return () => window.clearTimeout(timer);
  }, [thumbnails]);

  return (
    <li className={classNames({ [styles.visible]: isVisible })}>
      {thumbnail && <img src={thumbnail} alt="" />}
    </li>
  );
}

/** Flashes the items, or the sample photos when there are none. */
export default function LoadingScreen({ items }: { items: MediaItem[] }) {
  // The same list until the items change, so a cell's timer does not start
  // again on every render.
  const thumbnails = useMemo(
    () =>
      items.length === 0
        ? EXAMPLE_THUMBNAILS
        : items.map(mediaThumbnail).filter((thumbnail) => thumbnail != null),
    [items]
  );
  return (
    <div className={styles.loading} role="status">
      <ul className={styles.grid} aria-hidden="true">
        {Array.from({ length: CELL_COUNT }, (_, index) => (
          <FlashingCell key={index} thumbnails={thumbnails} />
        ))}
      </ul>
      <div className={styles.message}>
        <h2>Hold tight</h2>
        <p>
          We&apos;re magically creating
          <br />
          memories for you <Icon name="sparkles" size={18} />
        </p>
      </div>
    </div>
  );
}
