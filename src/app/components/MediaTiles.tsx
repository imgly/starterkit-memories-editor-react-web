/**
 * The picked media as a grid of tiles. Drag a tile to move it: at once with
 * a mouse, after a long press with a finger. The tile follows the pointer,
 * and the other tiles make room.
 */

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { PointerEvent } from 'react';
import classNames from 'classnames';

import { mediaThumbnail, moveMedia, removeMedia } from '../../imgly';
import type { MediaDraft } from '../../imgly';
import Icon from './Icon';
import styles from './MediaTiles.module.css';

/** The grid's column count and gap in pixels, as in the stylesheet. */
const COLUMNS = 5;
const GAP = 8;
/** A mouse that moves this far with the button down drags a tile, in pixels. */
const DRAG_START_DISTANCE = 4;
/** A finger that rests this long on a tile drags it, in milliseconds. */
const LONG_PRESS_MS = 300;
/** A finger that moves this far before the long press scrolls the page. */
const SCROLL_DISTANCE = 8;
const MOVE_ANIMATION = { duration: 180, easing: 'ease-out' };

/** A pointer that is down on a tile, before and while it drags the tile. */
interface Press {
  id: number;
  x: number;
  y: number;
  /** Where on the tile the pointer went down. */
  offsetX: number;
  offsetY: number;
  size: number;
  isDragging: boolean;
  longPress?: number;
}

/** The tile that follows the pointer. */
interface Ghost {
  id: number;
  left: number;
  top: number;
  size: number;
}

interface MediaTilesProps {
  draft: MediaDraft;
  onChange: (draft: MediaDraft) => void;
}

export default function MediaTiles({ draft, onChange }: MediaTilesProps) {
  const grid = useRef<HTMLUListElement>(null);
  const press = useRef<Press | null>(null);
  const [ghost, setGhost] = useState<Ghost | null>(null);
  const latestDraft = useRef(draft);
  latestDraft.current = draft;

  // A tile that changed its slot slides there from its old place. The layout
  // offsets are read, not the bounding box: that moves with a running slide.
  const places = useRef(new Map<number, { left: number; top: number }>());
  useLayoutEffect(() => {
    const next = new Map<number, { left: number; top: number }>();
    const tiles =
      grid.current?.querySelectorAll<HTMLElement>('[data-media-id]') ?? [];
    for (const tile of tiles) {
      const id = Number(tile.dataset.mediaId);
      const place = { left: tile.offsetLeft, top: tile.offsetTop };
      const previous = places.current.get(id);
      const hasMoved =
        previous != null &&
        (previous.left !== place.left || previous.top !== place.top);
      if (hasMoved && id !== press.current?.id) {
        const x = previous.left - place.left;
        const y = previous.top - place.top;
        tile.animate(
          [{ transform: `translate(${x}px, ${y}px)` }, { transform: 'none' }],
          MOVE_ANIMATION
        );
      }
      next.set(id, place);
    }
    places.current = next;
  });

  const moveGhost = (pressed: Press, x: number, y: number) =>
    setGhost({
      id: pressed.id,
      left: x - pressed.offsetX,
      top: y - pressed.offsetY,
      size: pressed.size
    });

  const startDrag = (pointerId: number) => {
    const pressed = press.current;
    if (pressed == null || grid.current == null) {
      return;
    }
    pressed.isDragging = true;
    // The grid takes the pointer, so the drag goes on outside the tiles.
    grid.current.setPointerCapture(pointerId);
    moveGhost(pressed, pressed.x, pressed.y);
  };

  const endDrag = () => {
    window.clearTimeout(press.current?.longPress);
    press.current = null;
    setGhost(null);
  };

  const handlePointerDown = (
    event: PointerEvent<HTMLLIElement>,
    id: number
  ) => {
    if (event.button !== 0) {
      return;
    }
    const { pointerId } = event;
    const box = event.currentTarget.getBoundingClientRect();
    press.current = {
      id,
      x: event.clientX,
      y: event.clientY,
      offsetX: event.clientX - box.left,
      offsetY: event.clientY - box.top,
      size: box.width,
      isDragging: false,
      // A finger that moves at once scrolls the page, so it drags only
      // after a rest.
      longPress:
        event.pointerType === 'touch'
          ? window.setTimeout(() => startDrag(pointerId), LONG_PRESS_MS)
          : undefined
    };
  };

  const handlePointerMove = (event: PointerEvent<HTMLUListElement>) => {
    const pressed = press.current;
    if (pressed == null) {
      return;
    }
    if (!pressed.isDragging) {
      const distance = Math.hypot(
        event.clientX - pressed.x,
        event.clientY - pressed.y
      );
      if (event.pointerType === 'touch') {
        if (distance > SCROLL_DISTANCE) {
          endDrag();
        }
        return;
      }
      if (distance < DRAG_START_DISTANCE) {
        return;
      }
      startDrag(event.pointerId);
    }
    moveGhost(pressed, event.clientX, event.clientY);
    // The slot under the pointer comes from the grid's measures, not from
    // the tile under it: a tile that slides would take the pointer twice.
    const box = event.currentTarget.getBoundingClientRect();
    const step = (box.width + GAP) / COLUMNS;
    const column = Math.floor((event.clientX - box.left) / step);
    const row = Math.floor((event.clientY - box.top) / step);
    const slot =
      Math.max(row, 0) * COLUMNS + Math.min(Math.max(column, 0), COLUMNS - 1);
    onChange(moveMedia(latestDraft.current, pressed.id, slot));
  };

  // React listens to touch moves passively, so this listener is added by
  // hand: it stops the scroll while a finger drags a tile.
  useEffect(() => {
    const element = grid.current;
    if (element == null) {
      return undefined;
    }
    const stopScroll = (event: TouchEvent) => {
      if (press.current?.isDragging) {
        event.preventDefault();
      }
    };
    element.addEventListener('touchmove', stopScroll, { passive: false });
    return () => element.removeEventListener('touchmove', stopScroll);
  }, []);

  const dragged = draft.items.find((item) => item.id === ghost?.id);
  const ghostThumbnail = dragged == null ? undefined : mediaThumbnail(dragged);

  return (
    <>
      <ul
        ref={grid}
        className={classNames(styles.grid, {
          [styles.dragging]: ghost != null
        })}
        aria-label="Media"
        onPointerMove={handlePointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        // A long press opens the browser's image menu otherwise.
        onContextMenu={(event) => {
          if (press.current != null) {
            event.preventDefault();
          }
        }}
      >
        {draft.items.map((item, index) => {
          const kind = item.isVideo ? 'Video' : 'Photo';
          const thumbnail = mediaThumbnail(item);
          return (
            <li
              key={item.id}
              data-media-id={item.id}
              className={classNames(styles.tile, {
                [styles.placeholder]: item.id === ghost?.id
              })}
              onPointerDown={(event) => handlePointerDown(event, item.id)}
            >
              {thumbnail && (
                <img
                  src={thumbnail}
                  alt={`${kind} ${index + 1}`}
                  draggable={false}
                />
              )}
              {item.isVideo && (
                <span className={styles.badge}>
                  <Icon name="play" size={12} />
                </span>
              )}
              <span className={styles.position}>{index + 1}</span>
              <button
                className={styles.remove}
                aria-label={`Remove ${kind.toLowerCase()} ${index + 1}`}
                title="Remove"
                // A press on the button must not start a drag of the tile.
                onPointerDown={(event) => event.stopPropagation()}
                onClick={() => onChange(removeMedia(draft, item.id))}
              >
                <Icon name="close" size={12} />
              </button>
            </li>
          );
        })}
      </ul>
      {ghost != null && (
        <div
          className={styles.ghost}
          style={{
            left: ghost.left,
            top: ghost.top,
            width: ghost.size,
            height: ghost.size
          }}
        >
          {ghostThumbnail && <img src={ghostThumbnail} alt="" />}
        </div>
      )}
    </>
  );
}
