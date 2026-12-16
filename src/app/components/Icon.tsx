/**
 * The icons of the kit's own controls, drawn on a 24 x 24 grid.
 */

import type { ReactNode } from 'react';

const FILLED = { fill: 'currentColor' };

const ICONS = {
  close: (
    <>
      <path d="M6 6l12 12" />
      <path d="M18 6L6 18" />
    </>
  ),
  // One large and two small four-point stars.
  sparkles: (
    <>
      <path
        d="M10 4l1.6 4.4L16 10l-4.4 1.6L10 16l-1.6-4.4L4 10l4.4-1.6z"
        {...FILLED}
      />
      <path
        d="M18 3l.7 1.8 1.8.7-1.8.7L18 8l-.7-1.8-1.8-.7 1.8-.7z"
        {...FILLED}
      />
      <path
        d="M18 15l.9 2.1 2.1.9-2.1.9L18 21l-.9-2.1-2.1-.9 2.1-.9z"
        {...FILLED}
      />
    </>
  ),
  // A calendar with an arrow: oldest first points up, newest first down.
  sortAscending: (
    <>
      <rect x="3" y="5" width="12" height="14" rx="2" />
      <path d="M3 10h12" />
      <path d="M7 3v4" />
      <path d="M11 3v4" />
      <path d="M20 19V8" />
      <path d="M17 11l3-3 3 3" />
    </>
  ),
  sortDescending: (
    <>
      <rect x="3" y="5" width="12" height="14" rx="2" />
      <path d="M3 10h12" />
      <path d="M7 3v4" />
      <path d="M11 3v4" />
      <path d="M20 8v11" />
      <path d="M17 16l3 3 3-3" />
    </>
  ),
  trash: (
    <>
      <path d="M4 7h16" />
      <path d="M9 7V4h6v3" />
      <path d="M6 7l1 13h10l1-13" />
    </>
  ),
  play: <path d="M8 5l11 7-11 7z" {...FILLED} />,
  upload: (
    <>
      <path d="M12 15V3" />
      <path d="M7 8l5-5 5 5" />
      <path d="M4 15v3a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3v-3" />
    </>
  )
} satisfies Record<string, ReactNode>;

export type IconName = keyof typeof ICONS;

interface IconProps {
  name: IconName;
  /** The edge length in pixels. */
  size?: number;
}

/** Decorative: the button around an icon carries the label. */
export default function Icon({ name, size = 24 }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {ICONS[name]}
    </svg>
  );
}
