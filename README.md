# Simple Video Editor

A user-friendly web-based video editor that allows operations teams to trim, join, and insert videos without needing to understand command-line ffmpeg commands.

## Features

### Trim Videos
- **Video Preview**: Load and preview your video before editing
- **Timeline-Based Selection**: Click directly on the timeline to mark trim points
- **Multiple Segments**: Select multiple sections of the video to keep
- **Visual Timeline**: See your trim segments displayed on an interactive timeline
- **Playback Controls**: Play, pause, frame-by-frame navigation
- **Speed Control**: Adjust playback speed (0.25x to 2x) for precise editing
- **Volume Control**: Adjust audio levels while previewing
- **Keyboard Shortcuts**: Fast workflow with Space, Arrow keys, I/O markers
- **Preview & Finalize**: Review your trimmed video before downloading
- **Video Info**: Display duration, resolution, file size, and format

### Join Videos
- Combine multiple videos into one seamless file
- Videos are joined in the order selected
- Visual file list showing the order of concatenation

### Insert Videos
- Insert a video clip into another video at a specific timestamp
- Precise time-based insertion

## Prerequisites

Before running this application, make sure you have:

1. **Node.js** (v14 or higher) - [Download here](https://nodejs.org/)
2. **FFmpeg** installed on your system

### Installing FFmpeg

The application will automatically check for FFmpeg on startup and show installation instructions if it's not found.

#### macOS
```bash
brew install ffmpeg
```

#### Windows
```bash
choco install ffmpeg
```
Or download from [ffmpeg.org](https://ffmpeg.org/download.html)

#### Linux (Ubuntu/Debian)
```bash
sudo apt update
sudo apt install ffmpeg
```

To verify ffmpeg is installed, run:
```bash
ffmpeg -version
```

## Installation

1. Install dependencies:
```bash
npm install
```

2. Start the server:
```bash
npm start
```

For development with auto-restart:
```bash
npm run dev
```

3. Open your browser and navigate to:
```
http://localhost:3000
```

## Usage

### Trim Video

1. Click on the "Trim Video" tab
2. Click "Choose Video File" and select your video
3. The video will load in the player with full playback controls
4. **Add trim segments** using one of these methods:
   - **Timeline Click Method**: Click once on the timeline to mark the start point, click again to mark the end point
   - **Keyboard Method**: Press `I` to mark in-point, press `O` to mark out-point
   - **Button Method**: Click "Add Segment" to add a 5-second segment from the current playhead position
5. You can add multiple segments - all will be joined together in the final output
6. Review your segments in the list below the timeline
7. Click "Process Video" when ready
8. Preview the result in the video player
9. Click "Finalize & Download" to download your trimmed video

**Playback Controls:**
- **Play/Pause Button**: Start/stop playback
- **Frame Backward/Forward**: Navigate frame-by-frame for precision
- **Speed Control**: Adjust playback speed (0.25x, 0.5x, 1x, 1.5x, 2x)
- **Volume Slider**: Control audio volume
- **Timeline**: Red playhead shows current position

**Keyboard Shortcuts:**
- `Space`: Play/Pause
- `←` (Left Arrow): Go back one frame
- `→` (Right Arrow): Go forward one frame
- `I`: Mark in-point (start of segment)
- `O`: Mark out-point (end of segment)

### Join Videos

1. Click on the "Join Videos" tab
2. Select multiple video files (at least 2)
3. Videos will be joined in the order they were selected
4. Review the file order in the list
5. Click "Join Videos"
6. Wait for processing to complete
7. Preview and download the joined video

### Insert Video

1. Click on the "Insert Video" tab
2. Select the main video file
3. Select the video you want to insert
4. Enter the time where you want to insert (HH:MM:SS format)
   - Example: `00:01:00` to insert at the 1-minute mark
5. Click "Insert Video"
6. Wait for processing to complete
7. Preview and download the final video

## Features in Detail

### Video Information Display
When you load a video for trimming, the application displays:
- **Duration**: Total video length
- **Resolution**: Video dimensions (e.g., 1920x1080)
- **Size**: File size in MB/GB
- **Format**: Video container format

### Timeline Interface
- **Visual Segments**: Green highlighted areas show which parts will be kept
- **Time Markers**: Timeline displays time markers at regular intervals
- **Playhead**: Red line shows current playback position
- **Interactive**: Click anywhere on the timeline to seek to that position

### Segment Management
- **Add Multiple**: Create as many trim segments as needed
- **Delete Segments**: Remove unwanted segments with delete button
- **Go To Segment**: Jump to any segment's start time
- **Visual Feedback**: See exactly which parts of the video will be kept
- **Clear All**: Remove all segments and start over

### Preview & Finalize Workflow
- **Preview First**: Review your edited video before finalizing
- **Quality Check**: Make sure the result is what you expected
- **One-Click Download**: Finalize and download with a single click
- **Start Over**: Cancel and try different edits if needed

## Project Structure

```
video-editor/
├── server.js           # Express server with ffmpeg integration
├── package.json        # Node.js dependencies
├── public/             # Frontend files
│   ├── index.html     # Main UI with video player and timeline
│   ├── style.css      # Modern, responsive styling
│   └── script.js      # Client-side logic with full interactivity
├── uploads/           # Temporary uploaded files (auto-created)
└── outputs/           # Processed video files (auto-created)
```

## API Endpoints

### GET /api/check-ffmpeg
Checks if FFmpeg is installed and available on the system.

**Response:**
```json
{
  "available": true,
  "message": "FFmpeg is available",
  "hasH264": true,
  "hasAAC": true
}
```

### POST /api/video-info
Gets metadata about an uploaded video.

**Request:**
- `video`: Video file (multipart/form-data)

**Response:**
```json
{
  "duration": 120.5,
  "size": 15728640,
  "format": "mov,mp4,m4a,3gp,3g2,mj2",
  "video": {
    "codec": "h264",
    "width": 1920,
    "height": 1080,
    "fps": 30
  }
}
```

### POST /api/trim
Trims a video with support for multiple segments.

**Request:**
- `video`: Video file (multipart/form-data)
- `segments`: JSON array of `{start, end}` objects in HH:MM:SS format

**Example:**
```json
{
  "segments": [
    {"start": "00:00:10", "end": "00:00:30"},
    {"start": "00:01:00", "end": "00:01:20"}
  ]
}
```

### POST /api/join
Joins multiple videos into one.

**Request:**
- `videos`: Array of video files (multipart/form-data)

### POST /api/insert
Inserts a video into another video at a specific time.

**Request:**
- `mainVideo`: Main video file (multipart/form-data)
- `insertVideo`: Video to insert (multipart/form-data)
- `insertAt`: Time to insert at in HH:MM:SS format

## Technical Details

- **Backend**: Node.js with Express
- **Video Processing**: FFmpeg via fluent-ffmpeg
- **Frontend**: Vanilla HTML, CSS, JavaScript (no framework dependencies)
- **File Upload**: Multer middleware
- **Video Codecs**: H.264 video codec and AAC audio codec for broad compatibility
- **Responsive Design**: Works on desktop and tablet devices

## Advanced Features

### Multiple Trim Segments
When you create multiple trim segments, the application:
1. Extracts each segment individually using ffmpeg
2. Saves them as temporary files
3. Concatenates all segments in order
4. Produces a single output file
5. Cleans up all temporary files automatically

### Frame-by-Frame Navigation
- Navigate forward/backward by 1/30th of a second (one frame at 30fps)
- Perfect for finding exact cut points
- Use arrow keys or the frame navigation buttons

### Keyboard-Driven Workflow
Professional video editors can work faster using keyboard shortcuts:
1. Load video
2. Press `Space` to play
3. Press `I` when you want to start keeping footage
4. Press `O` when you want to stop keeping footage
5. Repeat for additional segments
6. Process when done

## Notes

- Uploaded files are automatically deleted after processing
- Output files are stored in the `outputs/` directory
- The application uses H.264 video codec and AAC audio codec for maximum compatibility
- Processing time depends on video size, duration, and number of segments
- Large videos may take several minutes to process
- FFmpeg check happens automatically on page load

## Troubleshooting

**"FFmpeg not found" error:**
- Make sure ffmpeg is installed and available in your system PATH
- Try running `ffmpeg -version` in your terminal to verify
- Restart the server after installing ffmpeg

**"Port 3000 already in use":**
- Change the PORT variable in `server.js` to a different port number
- Or kill the process using port 3000

**Upload fails:**
- Check that the file is a valid video format (mp4, mov, avi, mkv, flv, wmv)
- Ensure you have enough disk space
- Check file size - very large files may timeout

**Processing is slow:**
- Processing time is proportional to video length and number of segments
- Use lower playback speed to find trim points faster
- Consider trimming videos into smaller segments first

**Preview doesn't load:**
- Check browser console for errors
- Ensure the output file was created in the `outputs/` directory
- Try refreshing the page

## Future Enhancement Ideas

- Drag-and-drop file upload
- Video rotation and flipping
- Audio level adjustment
- Add text overlays
- Fade in/fade out effects
- Video cropping and resizing
- Batch processing queue
- Export in different formats and quality presets
- Waveform visualization
- Thumbnail timeline scrubbing

## License

ISC
