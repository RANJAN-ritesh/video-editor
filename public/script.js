// Global state
let videoFile = null;
let videoDuration = 0;
let trimSegments = [];
let currentSegmentId = 0;
let processedVideoUrl = null;
let processedFilename = null;

// Check FFmpeg on page load
window.addEventListener('DOMContentLoaded', () => {
  checkFFmpeg();
});

async function checkFFmpeg() {
  try {
    const response = await fetch('http://localhost:3000/api/check-ffmpeg');
    const result = await response.json();

    if (!result.available) {
      document.getElementById('ffmpegModal').classList.remove('hidden');
    }
  } catch (error) {
    console.error('Error checking FFmpeg:', error);
    document.getElementById('ffmpegModal').classList.remove('hidden');
  }
}

function showOS(os) {
  // Hide all OS content
  document.querySelectorAll('.os-content').forEach(content => {
    content.classList.remove('active');
  });
  document.querySelectorAll('.os-tab').forEach(tab => {
    tab.classList.remove('active');
  });

  // Show selected OS
  document.getElementById(os).classList.add('active');
  event.target.classList.add('active');
}

// Tab switching functionality
function showTab(tabName) {
  // Hide all tab contents
  const tabContents = document.querySelectorAll('.tab-content');
  tabContents.forEach(content => {
    content.classList.remove('active');
  });

  // Remove active class from all tab buttons
  const tabButtons = document.querySelectorAll('.tab-button');
  tabButtons.forEach(button => {
    button.classList.remove('active');
  });

  // Show the selected tab content
  document.getElementById(tabName).classList.add('active');

  // Add active class to the clicked button
  event.target.classList.add('active');
}

// ===== TRIM VIDEO FUNCTIONALITY =====

// Video file selection
document.getElementById('trimVideoInput').addEventListener('change', async function(e) {
  const file = e.target.files[0];
  if (!file) return;

  videoFile = file;
  document.getElementById('trimFileName').textContent = file.name;

  // Load video in player
  const videoURL = URL.createObjectURL(file);
  const videoPlayer = document.getElementById('videoPlayer');
  const videoSource = document.getElementById('videoSource');

  videoSource.src = videoURL;
  videoPlayer.load();

  // Wait for metadata to load
  videoPlayer.addEventListener('loadedmetadata', function() {
    videoDuration = videoPlayer.duration;
    document.getElementById('totalDuration').textContent = formatTime(videoDuration);
    updateTimelineMarkers();

    // Get video info from server
    getVideoInfo(file);

    // Show video player section
    document.getElementById('videoPlayerSection').classList.remove('hidden');
  });

  // Reset state
  trimSegments = [];
  currentSegmentId = 0;
  updateSegmentsDisplay();
  hideResult('trimResult');
  hideProgress('trimProgress');
  document.getElementById('trimPreview').classList.add('hidden');
});

async function getVideoInfo(file) {
  const formData = new FormData();
  formData.append('video', file);

  try {
    const response = await fetch('http://localhost:3000/api/video-info', {
      method: 'POST',
      body: formData
    });

    const info = await response.json();

    if (response.ok) {
      document.getElementById('infoDuration').textContent = formatTime(info.duration);
      document.getElementById('infoResolution').textContent =
        info.video ? `${info.video.width}x${info.video.height}` : 'N/A';
      document.getElementById('infoSize').textContent = formatFileSize(info.size);
      document.getElementById('infoFormat').textContent = info.format || 'N/A';
    }
  } catch (error) {
    console.error('Error getting video info:', error);
  }
}

// Video player controls
const videoPlayer = document.getElementById('videoPlayer');

document.getElementById('playPauseBtn').addEventListener('click', () => {
  if (videoPlayer.paused) {
    videoPlayer.play();
    document.getElementById('playPauseBtn').textContent = 'Pause';
  } else {
    videoPlayer.pause();
    document.getElementById('playPauseBtn').textContent = 'Play';
  }
});

document.getElementById('frameBackBtn').addEventListener('click', () => {
  videoPlayer.currentTime = Math.max(0, videoPlayer.currentTime - 1/30);
});

document.getElementById('frameForwardBtn').addEventListener('click', () => {
  videoPlayer.currentTime = Math.min(videoDuration, videoPlayer.currentTime + 1/30);
});

document.getElementById('playbackSpeed').addEventListener('change', (e) => {
  videoPlayer.playbackRate = parseFloat(e.target.value);
});

document.getElementById('volumeSlider').addEventListener('input', (e) => {
  videoPlayer.volume = e.target.value / 100;
});

// Update playhead position
videoPlayer.addEventListener('timeupdate', () => {
  const percentage = (videoPlayer.currentTime / videoDuration) * 100;
  document.getElementById('playhead').style.left = percentage + '%';
  document.getElementById('currentTime').textContent = formatTime(videoPlayer.currentTime);
});

// Timeline interaction
const timeline = document.getElementById('timeline');
let isAddingSegment = false;
let segmentStart = null;

timeline.addEventListener('click', (e) => {
  const rect = timeline.getBoundingClientRect();
  const clickX = e.clientX - rect.left;
  const percentage = clickX / rect.width;
  const time = percentage * videoDuration;

  // Seek video to clicked position
  videoPlayer.currentTime = time;

  // If clicking to add segment
  if (!isAddingSegment) {
    isAddingSegment = true;
    segmentStart = time;
    showNotification('Click again to set end point');
  } else {
    const segmentEnd = time;
    if (segmentEnd > segmentStart) {
      addSegment(segmentStart, segmentEnd);
    } else {
      addSegment(segmentEnd, segmentStart);
    }
    isAddingSegment = false;
    segmentStart = null;
  }
});

// Add segment button
document.getElementById('addSegmentBtn').addEventListener('click', () => {
  // Add segment from current time to current time + 5 seconds
  const start = videoPlayer.currentTime;
  const end = Math.min(start + 5, videoDuration);
  addSegment(start, end);
});

// Clear segments button
document.getElementById('clearSegmentsBtn').addEventListener('click', () => {
  if (confirm('Are you sure you want to clear all segments?')) {
    trimSegments = [];
    updateSegmentsDisplay();
  }
});

function addSegment(start, end) {
  const id = currentSegmentId++;
  const segment = {
    id,
    start,
    end,
    duration: end - start
  };

  trimSegments.push(segment);
  trimSegments.sort((a, b) => a.start - b.start);
  updateSegmentsDisplay();
}

function deleteSegment(id) {
  trimSegments = trimSegments.filter(seg => seg.id !== id);
  updateSegmentsDisplay();
}

function goToSegment(segment) {
  videoPlayer.currentTime = segment.start;
}

function updateSegmentsDisplay() {
  // Update timeline visual
  const container = document.getElementById('segmentsContainer');
  container.innerHTML = '';

  trimSegments.forEach(segment => {
    const segmentEl = document.createElement('div');
    segmentEl.className = 'segment';
    segmentEl.style.left = (segment.start / videoDuration * 100) + '%';
    segmentEl.style.width = ((segment.end - segment.start) / videoDuration * 100) + '%';

    const deleteBtn = document.createElement('button');
    deleteBtn.className = 'segment-delete';
    deleteBtn.textContent = 'X';
    deleteBtn.onclick = (e) => {
      e.stopPropagation();
      deleteSegment(segment.id);
    };

    segmentEl.appendChild(deleteBtn);
    container.appendChild(segmentEl);
  });

  // Update segments list
  const listContent = document.getElementById('segmentsListContent');
  if (trimSegments.length === 0) {
    listContent.innerHTML = '<p class="empty-message">No segments added. Click on the timeline or use "Add Segment" button to start.</p>';
  } else {
    listContent.innerHTML = '';
    trimSegments.forEach((segment, index) => {
      const item = document.createElement('div');
      item.className = 'segment-item';
      item.innerHTML = `
        <div class="segment-info">
          <div class="segment-number">${index + 1}</div>
          <div>
            <div class="segment-times">${formatTime(segment.start)} - ${formatTime(segment.end)}</div>
            <div class="segment-duration">Duration: ${formatTime(segment.duration)}</div>
          </div>
        </div>
        <div class="segment-actions">
          <button class="goto-btn" onclick="goToSegmentById(${segment.id})">Go To</button>
          <button class="delete-btn" onclick="deleteSegment(${segment.id})">Delete</button>
        </div>
      `;
      listContent.appendChild(item);
    });
  }

  // Update process button
  const processBtn = document.getElementById('processTrimBtn');
  processBtn.textContent = `Process Video (${trimSegments.length} segment${trimSegments.length !== 1 ? 's' : ''})`;
  processBtn.disabled = trimSegments.length === 0;
}

window.goToSegmentById = function(id) {
  const segment = trimSegments.find(s => s.id === id);
  if (segment) {
    goToSegment(segment);
  }
};

function updateTimelineMarkers() {
  const markers = document.getElementById('timelineMarkers');
  markers.innerHTML = '';

  const numMarkers = 11; // Show 11 markers (0%, 10%, 20%, ..., 100%)
  for (let i = 0; i < numMarkers; i++) {
    const span = document.createElement('span');
    const time = (i / (numMarkers - 1)) * videoDuration;
    span.textContent = formatTime(time);
    markers.appendChild(span);
  }
}

// Process trim button
document.getElementById('processTrimBtn').addEventListener('click', async () => {
  if (!videoFile || trimSegments.length === 0) return;

  const formData = new FormData();
  formData.append('video', videoFile);
  formData.append('segments', JSON.stringify(
    trimSegments.map(seg => ({
      start: formatTime(seg.start),
      end: formatTime(seg.end)
    }))
  ));

  showProgress('trimProgress');
  hideResult('trimResult');
  document.getElementById('trimPreview').classList.add('hidden');

  try {
    const response = await fetch('http://localhost:3000/api/trim', {
      method: 'POST',
      body: formData
    });

    const result = await response.json();

    hideProgress('trimProgress');

    if (response.ok && result.success) {
      // Show preview section
      processedVideoUrl = result.outputFile;
      processedFilename = result.filename;

      const previewPlayer = document.getElementById('previewPlayer');
      const previewSource = document.getElementById('previewSource');
      previewSource.src = processedVideoUrl;
      previewPlayer.load();

      document.getElementById('trimPreview').classList.remove('hidden');

      // Scroll to preview
      document.getElementById('trimPreview').scrollIntoView({ behavior: 'smooth' });
    } else {
      showResult('trimResult', 'error', result.error || 'Error processing video');
    }
  } catch (error) {
    hideProgress('trimProgress');
    showResult('trimResult', 'error', 'Network error: ' + error.message);
  }
});

// Finalize button
document.getElementById('finalizeBtn').addEventListener('click', () => {
  if (processedVideoUrl && processedFilename) {
    // Create download link and trigger download
    const a = document.createElement('a');
    a.href = processedVideoUrl;
    a.download = processedFilename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);

    showResult('trimResult', 'success', 'Video downloaded successfully!');

    // Optionally hide preview
    document.getElementById('trimPreview').classList.add('hidden');
  }
});

// Cancel preview button
document.getElementById('cancelPreviewBtn').addEventListener('click', () => {
  document.getElementById('trimPreview').classList.add('hidden');
  // Optionally reset everything
  if (confirm('Start over with a new video?')) {
    location.reload();
  }
});

// Keyboard shortcuts
document.addEventListener('keydown', (e) => {
  // Only work when video player section is visible
  if (document.getElementById('videoPlayerSection').classList.contains('hidden')) return;

  // Ignore if user is typing in an input
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;

  switch(e.code) {
    case 'Space':
      e.preventDefault();
      document.getElementById('playPauseBtn').click();
      break;
    case 'ArrowLeft':
      e.preventDefault();
      document.getElementById('frameBackBtn').click();
      break;
    case 'ArrowRight':
      e.preventDefault();
      document.getElementById('frameForwardBtn').click();
      break;
    case 'KeyI':
      e.preventDefault();
      if (!isAddingSegment) {
        isAddingSegment = true;
        segmentStart = videoPlayer.currentTime;
        showNotification('In point marked. Press O to mark out point.');
      }
      break;
    case 'KeyO':
      e.preventDefault();
      if (isAddingSegment && segmentStart !== null) {
        const segmentEnd = videoPlayer.currentTime;
        if (segmentEnd > segmentStart) {
          addSegment(segmentStart, segmentEnd);
        } else {
          addSegment(segmentEnd, segmentStart);
        }
        isAddingSegment = false;
        segmentStart = null;
      }
      break;
  }
});

// ===== JOIN VIDEOS FUNCTIONALITY =====

document.getElementById('joinVideos').addEventListener('change', function(e) {
  const fileCount = e.target.files.length;
  document.getElementById('joinFileNames').textContent =
    fileCount > 0 ? `${fileCount} file(s) selected` : 'No files chosen';

  // Display file list
  const fileList = document.getElementById('joinFileList');
  fileList.innerHTML = '';

  if (fileCount > 0) {
    Array.from(e.target.files).forEach((file, index) => {
      const fileItem = document.createElement('div');
      fileItem.className = 'file-list-item';
      fileItem.innerHTML = `
        <span class="number">${index + 1}</span>
        <span class="name">${file.name}</span>
      `;
      fileList.appendChild(fileItem);
    });
  }
});

document.getElementById('joinForm').addEventListener('submit', async function(e) {
  e.preventDefault();

  const videoFiles = document.getElementById('joinVideos').files;

  if (videoFiles.length < 2) {
    showResult('joinResult', 'error', 'Please select at least 2 video files');
    return;
  }

  const formData = new FormData();
  Array.from(videoFiles).forEach(file => {
    formData.append('videos', file);
  });

  showProgress('joinProgress');
  hideResult('joinResult');

  try {
    const response = await fetch('http://localhost:3000/api/join', {
      method: 'POST',
      body: formData
    });

    const result = await response.json();

    hideProgress('joinProgress');

    if (response.ok && result.success) {
      showResult('joinResult', 'success',
        'Videos joined successfully!',
        result.outputFile,
        result.filename
      );
      document.getElementById('joinForm').reset();
      document.getElementById('joinFileNames').textContent = 'No files chosen';
      document.getElementById('joinFileList').innerHTML = '';
    } else {
      showResult('joinResult', 'error', result.error || 'Error joining videos');
    }
  } catch (error) {
    hideProgress('joinProgress');
    showResult('joinResult', 'error', 'Network error: ' + error.message);
  }
});

// ===== INSERT VIDEO FUNCTIONALITY =====

document.getElementById('mainVideo').addEventListener('change', function(e) {
  const fileName = e.target.files[0]?.name || 'No file chosen';
  document.getElementById('mainFileName').textContent = fileName;
});

document.getElementById('insertVideo').addEventListener('change', function(e) {
  const fileName = e.target.files[0]?.name || 'No file chosen';
  document.getElementById('insertFileName').textContent = fileName;
});

document.getElementById('insertForm').addEventListener('submit', async function(e) {
  e.preventDefault();

  const mainVideo = document.getElementById('mainVideo').files[0];
  const insertVideo = document.getElementById('insertVideo').files[0];
  const insertAt = document.getElementById('insertAt').value;

  if (!mainVideo || !insertVideo) {
    showResult('insertResult', 'error', 'Please select both videos');
    return;
  }

  if (!isValidTimeFormat(insertAt)) {
    showResult('insertResult', 'error', 'Please enter valid time format (HH:MM:SS)');
    return;
  }

  const formData = new FormData();
  formData.append('mainVideo', mainVideo);
  formData.append('insertVideo', insertVideo);
  formData.append('insertAt', insertAt);

  showProgress('insertProgress');
  hideResult('insertResult');

  try {
    const response = await fetch('http://localhost:3000/api/insert', {
      method: 'POST',
      body: formData
    });

    const result = await response.json();

    hideProgress('insertProgress');

    if (response.ok && result.success) {
      showResult('insertResult', 'success',
        'Video inserted successfully!',
        result.outputFile,
        result.filename
      );
      document.getElementById('insertForm').reset();
      document.getElementById('mainFileName').textContent = 'No file chosen';
      document.getElementById('insertFileName').textContent = 'No file chosen';
    } else {
      showResult('insertResult', 'error', result.error || 'Error inserting video');
    }
  } catch (error) {
    hideProgress('insertProgress');
    showResult('insertResult', 'error', 'Network error: ' + error.message);
  }
});

// ===== HELPER FUNCTIONS =====

function showProgress(elementId) {
  document.getElementById(elementId).classList.remove('hidden');
}

function hideProgress(elementId) {
  document.getElementById(elementId).classList.add('hidden');
}

function showResult(elementId, type, message, videoUrl = null, filename = null) {
  const resultDiv = document.getElementById(elementId);
  resultDiv.className = `result ${type}`;

  let html = `<h3>${type === 'success' ? 'Success!' : 'Error'}</h3><p>${message}</p>`;

  if (videoUrl && filename) {
    html += `
      <video controls>
        <source src="${videoUrl}" type="video/mp4">
        Your browser does not support the video tag.
      </video>
      <br>
      <a href="${videoUrl}" download="${filename}" class="download-link">Download Video</a>
    `;
  }

  resultDiv.innerHTML = html;
  resultDiv.classList.remove('hidden');
}

function hideResult(elementId) {
  document.getElementById(elementId).classList.add('hidden');
}

function isValidTimeFormat(time) {
  const pattern = /^([0-9]{2}):([0-5][0-9]):([0-5][0-9])$/;
  return pattern.test(time);
}

function formatTime(seconds) {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function formatFileSize(bytes) {
  if (bytes === 0) return '0 Bytes';
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return Math.round(bytes / Math.pow(k, i) * 100) / 100 + ' ' + sizes[i];
}

function showNotification(message) {
  // Simple notification - could be enhanced with a toast library
  const notification = document.createElement('div');
  notification.style.cssText = `
    position: fixed;
    top: 20px;
    left: 50%;
    transform: translateX(-50%);
    background: rgba(0, 0, 0, 0.8);
    color: white;
    padding: 15px 30px;
    border-radius: 8px;
    z-index: 1000;
    font-size: 14px;
  `;
  notification.textContent = message;
  document.body.appendChild(notification);

  setTimeout(() => {
    notification.remove();
  }, 2000);
}
