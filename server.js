const express = require('express');
const multer = require('multer');
const ffmpeg = require('fluent-ffmpeg');
const path = require('path');
const fs = require('fs');
const cors = require('cors');

const app = express();
const PORT = 3000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static('public'));

// Create necessary directories
const uploadsDir = path.join(__dirname, 'uploads');
const outputsDir = path.join(__dirname, 'outputs');

if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir);
}
if (!fs.existsSync(outputsDir)) {
  fs.mkdirSync(outputsDir);
}

// Serve output files
app.use('/outputs', express.static(outputsDir));

// Configure multer for file uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadsDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, uniqueSuffix + path.extname(file.originalname));
  }
});

const upload = multer({
  storage: storage,
  fileFilter: (req, file, cb) => {
    // Accept video files only
    const allowedTypes = /mp4|mov|avi|mkv|flv|wmv/;
    const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
    const mimetype = allowedTypes.test(file.mimetype);

    if (mimetype && extname) {
      return cb(null, true);
    } else {
      cb(new Error('Only video files are allowed!'));
    }
  }
});

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({ status: 'OK', message: 'Video Editor API is running' });
});

// FFmpeg check endpoint
app.get('/api/check-ffmpeg', (req, res) => {
  ffmpeg.getAvailableFormats((err, formats) => {
    if (err) {
      return res.json({
        available: false,
        message: 'FFmpeg is not installed or not in system PATH',
        error: err.message
      });
    }

    ffmpeg.getAvailableCodecs((err, codecs) => {
      res.json({
        available: true,
        message: 'FFmpeg is available',
        hasH264: codecs && codecs.libx264,
        hasAAC: codecs && codecs.aac
      });
    });
  });
});

// Get video metadata endpoint
app.post('/api/video-info', upload.single('video'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'No video file uploaded' });
  }

  const inputPath = req.file.path;

  ffmpeg.ffprobe(inputPath, (err, metadata) => {
    // Clean up uploaded file
    fs.unlinkSync(inputPath);

    if (err) {
      return res.status(500).json({ error: 'Error reading video metadata: ' + err.message });
    }

    const videoStream = metadata.streams.find(s => s.codec_type === 'video');
    const audioStream = metadata.streams.find(s => s.codec_type === 'audio');

    res.json({
      duration: metadata.format.duration,
      size: metadata.format.size,
      bitrate: metadata.format.bit_rate,
      format: metadata.format.format_name,
      video: videoStream ? {
        codec: videoStream.codec_name,
        width: videoStream.width,
        height: videoStream.height,
        fps: eval(videoStream.r_frame_rate),
        bitrate: videoStream.bit_rate
      } : null,
      audio: audioStream ? {
        codec: audioStream.codec_name,
        sampleRate: audioStream.sample_rate,
        channels: audioStream.channels,
        bitrate: audioStream.bit_rate
      } : null
    });
  });
});

// Video trimming endpoint with multiple segments support
app.post('/api/trim', upload.single('video'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'No video file uploaded' });
  }

  const segments = JSON.parse(req.body.segments || '[]');

  if (!segments || segments.length === 0) {
    return res.status(400).json({ error: 'At least one trim segment is required' });
  }

  const inputPath = req.file.path;
  const outputFilename = `trimmed-${Date.now()}${path.extname(req.file.originalname)}`;
  const outputPath = path.join(outputsDir, outputFilename);

  // If only one segment, use simple trim
  if (segments.length === 1) {
    const segment = segments[0];
    ffmpeg(inputPath)
      .setStartTime(segment.start)
      .setDuration(calculateDuration(segment.start, segment.end))
      .output(outputPath)
      .videoCodec('libx264')
      .audioCodec('aac')
      .on('start', (commandLine) => {
        console.log('FFmpeg command:', commandLine);
      })
      .on('progress', (progress) => {
        console.log('Processing: ' + progress.percent + '% done');
      })
      .on('end', () => {
        console.log('Trimming finished successfully');
        fs.unlinkSync(inputPath);
        res.json({
          success: true,
          message: 'Video trimmed successfully',
          outputFile: `/outputs/${outputFilename}`,
          filename: outputFilename
        });
      })
      .on('error', (err, stdout, stderr) => {
        console.error('Error:', err.message);
        console.error('FFmpeg stderr:', stderr);
        if (fs.existsSync(inputPath)) {
          fs.unlinkSync(inputPath);
        }
        res.status(500).json({ error: 'Error processing video: ' + err.message });
      })
      .run();
  } else {
    // Multiple segments - extract each segment and concatenate
    const tempDir = path.join(uploadsDir, `temp-${Date.now()}`);
    fs.mkdirSync(tempDir);

    const segmentPaths = [];
    let completedSegments = 0;

    // Extract each segment
    segments.forEach((segment, index) => {
      const segmentPath = path.join(tempDir, `segment-${index}.mp4`);
      segmentPaths.push(segmentPath);

      ffmpeg(inputPath)
        .setStartTime(segment.start)
        .setDuration(calculateDuration(segment.start, segment.end))
        .output(segmentPath)
        .videoCodec('libx264')
        .audioCodec('aac')
        .on('end', () => {
          completedSegments++;
          console.log(`Segment ${index + 1}/${segments.length} extracted`);

          // When all segments are extracted, concatenate them
          if (completedSegments === segments.length) {
            const listFilePath = path.join(tempDir, 'list.txt');
            const fileList = segmentPaths.map(p => `file '${p}'`).join('\n');
            fs.writeFileSync(listFilePath, fileList);

            ffmpeg()
              .input(listFilePath)
              .inputOptions(['-f concat', '-safe 0'])
              .outputOptions('-c copy')
              .output(outputPath)
              .on('end', () => {
                console.log('All segments joined successfully');
                fs.unlinkSync(inputPath);
                fs.rmSync(tempDir, { recursive: true, force: true });
                res.json({
                  success: true,
                  message: 'Video trimmed successfully',
                  outputFile: `/outputs/${outputFilename}`,
                  filename: outputFilename
                });
              })
              .on('error', (err) => {
                console.error('Error joining segments:', err.message);
                cleanupTrimFiles();
                res.status(500).json({ error: 'Error joining segments: ' + err.message });
              })
              .run();
          }
        })
        .on('error', (err) => {
          console.error(`Error extracting segment ${index}:`, err.message);
          cleanupTrimFiles();
          res.status(500).json({ error: `Error extracting segment ${index}: ` + err.message });
        })
        .run();
    });

    function cleanupTrimFiles() {
      try {
        if (fs.existsSync(inputPath)) fs.unlinkSync(inputPath);
        if (fs.existsSync(tempDir)) fs.rmSync(tempDir, { recursive: true, force: true });
      } catch (e) {
        console.error('Error cleaning up files:', e);
      }
    }
  }
});

// Video joining endpoint
app.post('/api/join', upload.array('videos', 10), (req, res) => {
  if (!req.files || req.files.length < 2) {
    return res.status(400).json({ error: 'At least 2 video files are required' });
  }

  const outputFilename = `joined-${Date.now()}.mp4`;
  const outputPath = path.join(outputsDir, outputFilename);
  const listFilePath = path.join(uploadsDir, `list-${Date.now()}.txt`);

  // Create a file list for ffmpeg concat
  const fileList = req.files.map(file => `file '${file.path}'`).join('\n');
  fs.writeFileSync(listFilePath, fileList);

  ffmpeg()
    .input(listFilePath)
    .inputOptions(['-f concat', '-safe 0'])
    .outputOptions('-c copy')
    .output(outputPath)
    .on('start', (commandLine) => {
      console.log('FFmpeg command:', commandLine);
    })
    .on('progress', (progress) => {
      console.log('Processing: ' + progress.percent + '% done');
    })
    .on('end', () => {
      console.log('Joining finished successfully');
      // Clean up uploaded files and list file
      req.files.forEach(file => fs.unlinkSync(file.path));
      fs.unlinkSync(listFilePath);
      res.json({
        success: true,
        message: 'Videos joined successfully',
        outputFile: `/outputs/${outputFilename}`,
        filename: outputFilename
      });
    })
    .on('error', (err, stdout, stderr) => {
      console.error('Error:', err.message);
      console.error('FFmpeg stderr:', stderr);
      // Clean up uploaded files and list file
      req.files.forEach(file => {
        if (fs.existsSync(file.path)) {
          fs.unlinkSync(file.path);
        }
      });
      if (fs.existsSync(listFilePath)) {
        fs.unlinkSync(listFilePath);
      }
      res.status(500).json({ error: 'Error processing videos: ' + err.message });
    })
    .run();
});

// Video insertion endpoint
app.post('/api/insert', upload.fields([
  { name: 'mainVideo', maxCount: 1 },
  { name: 'insertVideo', maxCount: 1 }
]), (req, res) => {
  if (!req.files.mainVideo || !req.files.insertVideo) {
    return res.status(400).json({ error: 'Both main video and insert video are required' });
  }

  const { insertAt } = req.body;

  if (!insertAt) {
    return res.status(400).json({ error: 'Insert timestamp is required' });
  }

  const mainVideoPath = req.files.mainVideo[0].path;
  const insertVideoPath = req.files.insertVideo[0].path;

  const outputFilename = `inserted-${Date.now()}.mp4`;
  const outputPath = path.join(outputsDir, outputFilename);

  const tempDir = path.join(uploadsDir, `temp-${Date.now()}`);
  fs.mkdirSync(tempDir);

  const part1Path = path.join(tempDir, 'part1.mp4');
  const part2Path = path.join(tempDir, 'part2.mp4');
  const listFilePath = path.join(tempDir, 'list.txt');

  // Step 1: Split main video at insertion point
  ffmpeg(mainVideoPath)
    .setStartTime('00:00:00')
    .setDuration(insertAt)
    .output(part1Path)
    .videoCodec('libx264')
    .audioCodec('aac')
    .on('end', () => {
      console.log('Part 1 created');

      // Step 2: Create second part of main video
      ffmpeg(mainVideoPath)
        .setStartTime(insertAt)
        .output(part2Path)
        .videoCodec('libx264')
        .audioCodec('aac')
        .on('end', () => {
          console.log('Part 2 created');

          // Step 3: Concatenate all three parts
          const fileList = `file '${part1Path}'\nfile '${insertVideoPath}'\nfile '${part2Path}'`;
          fs.writeFileSync(listFilePath, fileList);

          ffmpeg()
            .input(listFilePath)
            .inputOptions(['-f concat', '-safe 0'])
            .outputOptions('-c copy')
            .output(outputPath)
            .on('end', () => {
              console.log('Insertion finished successfully');
              // Clean up all temporary files
              fs.unlinkSync(mainVideoPath);
              fs.unlinkSync(insertVideoPath);
              fs.rmSync(tempDir, { recursive: true, force: true });

              res.json({
                success: true,
                message: 'Video inserted successfully',
                outputFile: `/outputs/${outputFilename}`,
                filename: outputFilename
              });
            })
            .on('error', (err) => {
              console.error('Error in concatenation:', err.message);
              cleanupInsertFiles();
              res.status(500).json({ error: 'Error in concatenation: ' + err.message });
            })
            .run();
        })
        .on('error', (err) => {
          console.error('Error creating part 2:', err.message);
          cleanupInsertFiles();
          res.status(500).json({ error: 'Error creating part 2: ' + err.message });
        })
        .run();
    })
    .on('error', (err) => {
      console.error('Error creating part 1:', err.message);
      cleanupInsertFiles();
      res.status(500).json({ error: 'Error creating part 1: ' + err.message });
    })
    .run();

  function cleanupInsertFiles() {
    try {
      if (fs.existsSync(mainVideoPath)) fs.unlinkSync(mainVideoPath);
      if (fs.existsSync(insertVideoPath)) fs.unlinkSync(insertVideoPath);
      if (fs.existsSync(tempDir)) fs.rmSync(tempDir, { recursive: true, force: true });
    } catch (e) {
      console.error('Error cleaning up files:', e);
    }
  }
});

// Helper function to calculate duration
function calculateDuration(startTime, endTime) {
  const start = timeToSeconds(startTime);
  const end = timeToSeconds(endTime);
  return secondsToTime(end - start);
}

function timeToSeconds(time) {
  const parts = time.split(':');
  return parseInt(parts[0]) * 3600 + parseInt(parts[1]) * 60 + parseFloat(parts[2]);
}

function secondsToTime(seconds) {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

app.listen(PORT, () => {
  console.log(`Video Editor server is running on http://localhost:${PORT}`);
  console.log(`Make sure you have ffmpeg installed on your system`);
});
