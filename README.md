# Memories Editor Starter Kit

Turn photos and video clips into a shareable memory: a title card, slow Ken Burns motion, a transition between every slide, a style and a soundtrack, exported as MP4. Built with [CE.SDK](https://img.ly/creative-sdk) by [IMG.LY](https://img.ly), runs entirely in the browser: your photos and videos are not uploaded.

<p>
  <a href="https://img.ly/docs/cesdk/js/starterkits/memories-mmrs01/">Documentation</a>
</p>

![Memories Editor starter kit showing a slideshow in the video timeline with the Style panel open](./hero.webp)

## Getting Started

### Clone the Repository

```bash
git clone https://github.com/imgly/starterkit-memories-editor-react-web.git
cd starterkit-memories-editor-react-web
```

### Install Dependencies

```bash
npm install
```

### Download Assets

CE.SDK requires engine assets (fonts, icons, UI elements) served from your `public/` directory.

```bash
curl -O https://cdn.img.ly/packages/imgly/cesdk-js/1.89.0-rc.1/imgly-assets.zip
unzip imgly-assets.zip -d public/
rm imgly-assets.zip
```

### Run the Development Server

```bash
npm run dev
```

Open `http://localhost:5173` in your browser.

## Configuration

### Customization

The files in `src/imgly/` show where to change the slideshow:

- **Page size, title** – `constants.ts`
- **Slide animations** – `animations.ts`
- **Styles: filters, backdrops, fonts, transitions and timing** – `styles.ts`
- **The settings of the whole slideshow** – `slideshow.ts`
- **Style, Photos and Music panels** – `config/ui/stylePanel.ts`, `config/ui/mediaPanel.ts`, `config/ui/musicPanel.ts`
- **The choices of the motion panels** – `motion-sources.ts`
- **Timeline assembly** – `scene.ts`
- **Dock, navigation bar, library entries** – `config/ui/`
- **Export** – `config/actions.ts`

### Styles

A style is one entry in `STYLES` in `src/imgly/styles.ts`. Its looping backdrop and its thumbnail are assets of the `ly.img.memories.style` asset source in `public/ly.img.memories.style/`:

```typescript
const SEPIA_STYLE: MemoriesStyle = {
  id: 'sepia',
  displayName: 'Sepia',
  typeface: 'Playfair Display',
  fontWeights: ['Regular'],
  adjustments: [['effect/adjustments/temperature', 0.4]],
  mediaScale: 1,
  background: { kind: 'none' },
  titleColor: { r: 1, g: 1, b: 1, a: 1 },
  photoDuration: 3,
  transition: { type: 'cross-fade', duration: 1 },
  animation: 'ken_burns',
  songId: 'ly.img.audio.elsewhere'
};
```

`songId` names the song of the style, an asset of the `ly.img.audio` demo source. Add an asset with the same `id` to `content.json`, so that the style shows in the Style panel.

### Theming

```typescript
cesdk.ui.setTheme('dark'); // 'light' | 'dark' | 'system'
```

See [Theming](https://img.ly/docs/cesdk/js/user-interface/appearance/theming-4b0938/) for custom color schemes and styling.

## Architecture

```
src/
├── app/                          # Demo application
│   ├── App.tsx                       # The flow: start screen, then the editor
│   ├── components/                   # Start screen, media tiles, loading screen, icons
│   ├── capture-date.ts               # Capture date of a photo, from its EXIF data
│   └── media-import.ts               # Picked files to media items
├── imgly/
│   ├── config/                   # The video editor configuration, reduced to a slideshow editor
│   │   ├── actions.ts                # Export action, delete of a slide card
│   │   ├── features.ts               # Feature toggles
│   │   ├── i18n.ts                   # Translations
│   │   ├── keyboard/                 # Keyboard shortcuts
│   │   ├── plugin.ts                 # Main configuration plugin
│   │   ├── settings.ts               # Engine settings
│   │   └── ui/
│   │       ├── canvas.ts                 # Canvas menu
│   │       ├── components.ts             # Library entries: styles, motion, slides, not used, music
│   │       ├── dock.ts                   # The buttons of the Style, Photos and Music panels
│   │       ├── mediaPanel.ts             # Photos panel: the slides, and the files not used
│   │       ├── musicPanel.ts             # Music panel: upload, pick and remove the song
│   │       ├── notify.ts                 # Error notification of a panel action
│   │       ├── inspectorBar.ts           # Inspector bar
│   │       ├── navigationBar.ts          # Back, undo and redo, zoom, export
│   │       ├── panel.ts                  # Panel positions
│   │       ├── stylePanel.ts             # Style panel: style, motion, timing, music, title
│   │       └── videoTimeline.ts          # Timeline controls
│   ├── adopt.ts                  # An added photo, video or song joins the slideshow
│   ├── animations.ts             # Slide animations
│   ├── beat.ts                   # Tempo of a song, for the Beat pace
│   ├── constants.ts              # Page size, title
│   ├── demo-assets.ts            # Where the kit's own assets are served from
│   ├── media.ts                  # Picked media and the media list of the start screen
│   ├── motion-sources.ts         # Slide animations and transitions as asset sources
│   ├── photo-pool.ts             # The files not used, as an asset source
│   ├── scene.ts                  # Tracks, clips, transitions and the title card
│   ├── slideshow.ts              # Pace, timing, transition and animation of all slides
│   ├── slides-source.ts          # The slides as an asset source
│   ├── upload.ts                 # Upload of a picked file
│   ├── style-applier.ts          # How a style, a pace and the beat are applied
│   ├── styles.ts                 # Style catalog
│   ├── video-still.ts            # A frame of a video, for its card
│   └── index.ts                  # Editor initialization function
└── index.tsx                 # Application entry point
public/
├── ly.img.memories.examples/     # Small copies of the sample photos, for the loading screen
└── ly.img.memories.style/        # Style backdrops and thumbnails, as a local asset source
```

## Key Capabilities

- **Start Screen** – Drop or pick photos and videos, drag the tiles into order, sort by capture date, add a title, or start from sample photos
- **Slideshow** – The slides sit on the main track of the video timeline, with a transition between every slide and a Ken Burns drift on every photo
- **Timeline** – The editor's own timeline: reorder, trim, split and delete slides, and change a single transition
- **Photos Panel** – The slides as a grid of small cards under "In the video": add a file, or shuffle the slides or sort them by date. "Move to Not used" takes the picked slide out and keeps its file under "Not used", "Add to video" puts a file back as the last slide, and Delete in the menu of a card removes it for good. Delete in the timeline keeps the file under "Not used"
- **Title Card** – An editable title with a burst of the picked photos, timed as in the Android and iOS kits: the title lasts 3 s, and the first slide starts in its last second. The timeline shows the rows of the title, the burst and the song while one of them is selected. The Style panel shows, changes and hides the title
- **Style Panel** – Open when the editor starts, and closed and opened with its dock button: the style, the motion of each photo and between photos, the pace and the exact timing, the song and the title card, each applied to the whole slideshow
- **Styles** – Filter, backdrop, title font, transition, timing, slide animation and song, applied with one click
- **Music Panel** – One soundtrack from the demo songs or from an uploaded file. The Beat pace of the Style panel puts the slides on the beat of the song
- **Export** – MP4 with progress, downloaded by the browser

## Prerequisites

- **Node.js v22+** with npm – [Download](https://nodejs.org/)
- **Supported browsers** – Chrome 114+, Edge 114+, Firefox 115+, Safari 15.6+

## Troubleshooting

| Issue                                                              | Solution                                                    |
| ------------------------------------------------------------------ | ----------------------------------------------------------- |
| Editor doesn't load                                                | Verify assets are accessible at `baseURL`                   |
| "The memory could not be created" with "Loading the styles failed" | Check `public/ly.img.memories.style/content.json` is served |
| A video is not added                                               | The browser cannot read its format. Use MP4 (H.264) or WebM |
| Watermark appears                                                  | Add your license key                                        |

## Documentation

For complete integration guides and API reference, visit the [Memories Editor Documentation](https://img.ly/docs/cesdk/js/starterkits/memories-mmrs01/).

## Demo Assets

The songs of this starter kit and its sample photos load from the IMG.LY CDN.
The demo assets are intended for development and prototyping — replace them
with your own content or licensed stock assets before shipping to production.

## License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

---

<p align="center">Built with <a href="https://img.ly/creative-sdk?utm_source=github&utm_medium=project&utm_campaign=starterkit-memories-editor">CE.SDK</a> by <a href="https://img.ly?utm_source=github&utm_medium=project&utm_campaign=starterkit-memories-editor">IMG.LY</a></p>
