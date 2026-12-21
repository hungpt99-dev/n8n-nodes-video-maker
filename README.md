# n8n-nodes-video-maker

An n8n community node for creating video slideshows from images and audio using FFmpeg.

Sap Hang So digital stall marketplace

![Video Maker Node](nodes/VideoMaker/videomaker.svg)

## Features

- Create video slideshows from multiple images
- Add background audio from file or URL
- Multiple transition effects (Fade, Slide, Dissolve, Zoom)
- Ken Burns effect for dynamic still images
- Watermark support with position and opacity control
- Text overlay with font styling and animations
- Multiple output formats (MP4 H.264, MP4 H.265, WebM)
- Resolution presets (1080p, 720p, 480p, Vertical 9:16, Square 1:1)
- Custom resolution support
- Automatic FFmpeg installation
- Progress reporting during video creation
- Full i18n with English and Vietnamese locale files

## i18n and localization

All user-facing text is externalized. The canonical locale files are:

- `locales/en.json` — English (default)
- `locales/vi.json` — Vietnamese

The node source references keys (`t('videoMaker.parameters.imagesSource.displayName')`) and resolves them at runtime, so the compiled description contains the English text (English is the fallback for every key). Error and log messages resolve in the n8n locale, falling back to English.

`npm run build` regenerates `nodes/VideoMaker/translations/{en,vi}/videoMaker.json` from the locale files and copies them to the path n8n loads for community packages:

```
dist/translations/<locale>/nodes/videoMaker.json
```

Those files use n8n's node translation schema (`header` + `nodeView`) and are generated — edit `locales/*.json`, never the translations directly.

To use Vietnamese in the editor, set `N8N_DEFAULT_LOCALE=vi` (self-hosted) or select the interface language; node parameters, option names, and error messages render in Vietnamese.

Verify everything (build + 29 tests) with:

```bash
npm run build:prod
```

## Workflow templates

Importable n8n workflow templates are in `workflows/`:

- `01-basic-url-slideshow.json` — URL images + URL audio, 1080p, fade transitions
- `02-binary-images-audio.json` — binary images/audio, vertical 9:16, H.265
- `03-ken-burns-watermark.json` — Ken Burns, dissolve, watermark, per-image text
- `04-social-reel-9x16.json` — 9:16 social reel with typewriter text

Import a template from the n8n workflow canvas (`Import from File`), update the example image/audio/logo URLs, and run it. The templates use the same parameter names as the node.

## Installation

### Option 1: Install from npm (recommended)

```bash
cd your-n8n-instance
npm install n8n-nodes-video-maker
```

### Option 2: Install from source

```bash
git clone https://github.com/hungpt99-dev/n8n-nodes-video-maker.git
cd n8n-nodes-video-maker
npm install
npm run build
npm link
```

### Option 3: Manual installation

Copy the `dist` folder contents to your n8n custom nodes directory:

```bash
cp -r dist/* ~/.n8n/custom/
```

## Requirements

- Node.js 18+
- FFmpeg (will be auto-installed if not present)
- n8n 1.0+

## Usage

### Basic Workflow

1. Add an HTTP Request node to fetch images
2. Add the Video Maker node
3. Configure the node settings
4. Connect output to your desired destination

### Node Settings

#### Input Images

- **Images Source**: Choose between Binary Data or URLs
- **Binary Property**: Property name containing images (for binary mode)
- **Image URLs**: One URL per line or JSON array (for URL mode)

#### Input Audio

- **Audio Source**: Binary Data, URL, or None (silent video)
- **Audio URL**: URL to audio file

#### Output Settings

- **Output Format**: MP4 (H.264), MP4 (H.265/HEVC), or WebM
- **Resolution**: Preset resolutions or custom size
- **Quality**: Low, Medium, High, or Ultra
- **FPS**: Frames per second (1-120)

#### Slideshow Settings

- **Duration Mode**: Match Audio Length, Sum of Images, or Custom
- **Default Image Duration**: How long each image is displayed
- **Default Transition**: Transition effect between images
- **Transition Duration**: How long the transition lasts
- **Ken Burns Effect**: Enable subtle pan and zoom

#### Watermark (Optional)

- **Enable Watermark**: Add logo to video
- **Source**: Binary Data or URL
- **Position**: 9-position placement
- **Opacity**: 0.1 to 1.0
- **Scale**: Watermark size as percentage

#### Text Overlay (Optional)

- **Enable Text Overlay**: Add text to video
- **Text Content**: Text to display
- **Font Size**: 8 to 200
- **Font Color**: Color picker
- **Position**: 9-position placement
- **Animation**: Fade In, Fade Out, Slide In, or None

#### Advanced Settings

- **Retry Count**: Number of retry attempts on failure
- **Retry Delay**: Milliseconds between retries
- **Log Level**: None, Basic, or Detailed
- **Cleanup Temp Files**: Remove temporary files after processing

## Examples

### Create Video from Images with Audio

```json
{
  "nodes": [
    {
      "parameters": {
        "imagesSource": "url",
        "imageUrls": "https://example.com/image1.jpg\nhttps://example.com/image2.jpg\nhttps://example.com/image3.jpg",
        "audioSource": "url",
        "audioUrl": "https://example.com/music.mp3",
        "outputFormat": "mp4-h264",
        "resolution": "1080p",
        "quality": "high",
        "fps": 30,
        "durationMode": "match-audio",
        "defaultImageDuration": 3,
        "defaultTransition": "fade",
        "transitionDuration": 0.5,
        "kenBurnsEnabled": false,
        "watermarkEnabled": false,
        "textOverlayEnabled": false,
        "cleanupTempFiles": true
      },
      "name": "Get Images",
      "type": "n8n-nodes-video-maker",
      "typeVersion": 1,
      "position": [250, 300]
    },
    {
      "parameters": {
        "audioUrl": "https://example.com/music.mp3"
      },
      "name": "Create Video",
      "type": "n8n-nodes-video-maker",
      "typeVersion": 1,
      "position": [450, 300]
    },
    {
      "parameters": {},
      "name": "Save to Dropbox",
      "type": "n8n-nodes.dropbox",
      "typeVersion": 1,
      "position": [650, 300]
    }
  ]
}
```

### Create Vertical Video for Social Media

```json
{
  "nodes": [
    {
      "parameters": {
        "imagesSource": "url",
        "imageUrls": "https://example.com/photo1.jpg",
        "audioSource": "none",
        "audioUrl": "",
        "outputFormat": "mp4-h264",
        "resolution": "vertical-9-16",
        "quality": "high",
        "fps": 30,
        "durationMode": "match-audio",
        "defaultImageDuration": 3,
        "defaultTransition": "fade",
        "transitionDuration": 0.5,
        "kenBurnsEnabled": true,
        "kenBurnsZoom": 1.3,
        "kenBurnsDirection": "zoom-in",
        "watermarkEnabled": false,
        "textOverlayEnabled": true,
        "textContent": "Check out our new product!",
        "fontSize": 60,
        "cleanupTempFiles": true
      },
      "name": "Get Photo",
      "type": "n8n-nodes-video-maker",
      "typeVersion": 1,
      "position": [250, 300]
    },
    {
      "parameters": {
        "resolution": "vertical-9-16",
        "outputFormat": "mp4-h264",
        "kenBurnsEnabled": true,
        "kenBurnsZoom": 1.3,
        "textOverlayEnabled": true,
        "textContent": "Check out our new product!",
        "fontSize": 60
      },
      "name": "Create Reel",
      "type": "n8n-nodes-video-maker",
      "typeVersion": 1,
      "position": [450, 300]
    }
  ]
}
```

## Transition Effects

| Effect | Description |
|--------|-------------|
| None | No transition, hard cut |
| Fade | Crossfade between images |
| Slide Left | New image slides in from right |
| Slide Right | New image slides in from left |
| Dissolve | Smooth dissolve transition |
| Zoom In | Zoom into new image |
| Zoom Out | Zoom out from old image |

## Supported Formats

### Input
- **Images**: JPEG, PNG, WebP, GIF, BMP
- **Audio**: MP3, WAV, AAC, OGG, M4A

### Output
- **Video**: MP4 (H.264/H.265), WebM

## Troubleshooting

### FFmpeg not found

The node will attempt to auto-install FFmpeg. If this fails:

**macOS:**
```bash
brew install ffmpeg
```

**Linux (Debian/Ubuntu):**
```bash
apt-get install ffmpeg
```

**Windows:**
```bash
choco install ffmpeg
```

### Memory issues with large videos

Reduce quality settings or use lower resolution for large projects.

### Video creation fails

Check the log level is set to "Detailed" for more information. Common issues:
- Invalid image/audio URLs
- Corrupted input files
- Insufficient disk space

## Development

```bash
# Install dependencies
npm install

# Build the project
npm run build

# Run tests
npm test

# Watch mode for development
npm run dev

# Lint code
npm run lint
```

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Run tests and linting
5. Submit a pull request

## License

MIT License - see LICENSE file for details.

## Support

- GitHub Issues: https://github.com/hungpt99-dev/n8n-nodes-video-maker/issues
- n8n Community Forum: https://community.n8n.io/

## Changelog

### v1.0.0

- Initial release
- Basic slideshow creation
- Audio support
- Multiple transitions
- Ken Burns effect
- Watermark support
- Text overlay
- Progress reporting
