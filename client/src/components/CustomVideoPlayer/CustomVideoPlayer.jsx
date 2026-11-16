import React, { useRef, useState, useEffect, forwardRef, useImperativeHandle } from "react";
import YouTube from "react-youtube";
import "./CustomVideoPlayer.css";

// SVG Icons (kept for potential future use / fullscreen only controls)
const FullscreenIcon = () => (
  <svg viewBox="0 0 24 24">
    <path d="M7 14H5v5h5v-2H7v-3zm-2-4h2V7h3V5H5v5zm12 7h-3v2h5v-5h-2v3zM14 5v2h3v3h2V5h-5z" />
  </svg>
);

const formatTime = (timeInSeconds) => {
  if (isNaN(timeInSeconds)) return "00:00";
  const m = Math.floor(timeInSeconds / 60).toString().padStart(2, "0");
  const s = Math.floor(timeInSeconds % 60).toString().padStart(2, "0");
  return `${m}:${s}`;
};

/**
 * CustomVideoPlayer
 *
 * Play/pause is controlled EXCLUSIVELY by the parent (AutoControlledVideo)
 * via the imperative ref methods playVideo() / pauseVideo().
 * The student cannot manually toggle playback — that is driven by face detection.
 *
 * Props:
 *   videoId          — YouTube 11-char video ID (required)
 *   onPlayStateChange(playing: bool) — fired on play/pause
 *   onVideoEnded()   — fired when YouTube player reports state 0 (ENDED)
 */
const CustomVideoPlayer = forwardRef(({
  videoId,
  onPlayStateChange,
  onVideoEnded,
  onRewind,              // (fromTime, toTime) => void
  activeAssist,          // null | 'confusion' | 'drowsiness'
  onAssistRewind,        // () => void
  onAssistResume,        // () => void
  stretchDuration = 45,  // seconds for stretch timer
  rewindSeconds = 15,    // seconds for rewind
}, ref) => {
  const containerRef = useRef(null);
  const internalPlayerRef = useRef(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [maxTimeWatched, setMaxTimeWatched] = useState(0);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const [stretchSecondsLeft, setStretchSecondsLeft] = useState(stretchDuration);
  const isDismissingRef = useRef(false);

  useEffect(() => {
    isDismissingRef.current = false;
    if (activeAssist === 'drowsiness') {
      const targetEndTime = Date.now() + stretchDuration * 1000;
      setStretchSecondsLeft(stretchDuration);

      const timer = setInterval(() => {
        const remaining = Math.max(0, Math.ceil((targetEndTime - Date.now()) / 1000));
        setStretchSecondsLeft(remaining);
        if (remaining <= 0) clearInterval(timer);
      }, 250);

      return () => clearInterval(timer);
    }
  }, [activeAssist, stretchDuration]);

  const handleRewindClick = () => {
    if (isDismissingRef.current) return;
    isDismissingRef.current = true;
    onRewind?.(currentTime, Math.max(0, currentTime - rewindSeconds));
    onAssistRewind?.();
  };

  const handleResumeClick = () => {
    if (isDismissingRef.current) return;
    isDismissingRef.current = true;
    onAssistResume?.();
  };

  // Reset progress trackers whenever the video changes
  useEffect(() => {
    setCurrentTime(0);
    setMaxTimeWatched(0);
    setDuration(0);
    setIsPlaying(false);
  }, [videoId]);

  useImperativeHandle(ref, () => ({
    playVideo: () => {
      if (internalPlayerRef.current) internalPlayerRef.current.playVideo();
    },
    pauseVideo: () => {
      if (internalPlayerRef.current) internalPlayerRef.current.pauseVideo();
    },
    getCurrentTime: () => currentTime,
    getDuration: () => duration,
    rewind: (seconds) => {
      if (internalPlayerRef.current) {
        const target = Math.max(0, currentTime - seconds);
        internalPlayerRef.current.seekTo(target, true);
        setCurrentTime(target);
      }
    },
    // Wipes currentTime AND maxTimeWatched to 00:00 so anti-skip is
    // fully re-engaged when a student must rewatch after failing the quiz.
    resetPlayer: () => {
      setCurrentTime(0);
      setMaxTimeWatched(0);
      if (internalPlayerRef.current) {
        internalPlayerRef.current.seekTo(0, true);
        internalPlayerRef.current.pauseVideo();
      }
    },
  }));

  const onReady = (event) => {
    internalPlayerRef.current = event.target;
    setDuration(event.target.getDuration());
    event.target.setPlaybackRate(playbackRate);
    // Do NOT call playVideo() here — AutoControlledVideo will call it once
    // face detection confirms the user is initialized and focused.
  };

  const onStateChange = (event) => {
    if (event.data === 1) {
      // Playing
      setIsPlaying(true);
      onPlayStateChange?.(true);
      // Ensure duration resolved if initially 0 on onReady
      if (!duration || duration <= 0) {
        const d = event.target.getDuration();
        if (d > 0) setDuration(d);
      }
    } else if (event.data === 2) {
      // Paused
      setIsPlaying(false);
      onPlayStateChange?.(false);
    } else if (event.data === 0) {
      // ENDED — fire callback so parent can mark video watched + flip to quiz
      setIsPlaying(false);
      onPlayStateChange?.(false);
      onVideoEnded?.();
    }
  };

  // Poll current time while playing (react-youtube has no onTimeUpdate)
  useEffect(() => {
    let interval;
    if (isPlaying) {
      interval = setInterval(async () => {
        if (internalPlayerRef.current) {
          const time = await internalPlayerRef.current.getCurrentTime();
          setCurrentTime(time);
          if (time > maxTimeWatched) setMaxTimeWatched(time);
        }
      }, 200);
    }
    return () => clearInterval(interval);
  }, [isPlaying, maxTimeWatched]);

  const handleProgressClick = (e) => {
    if (!internalPlayerRef.current || duration === 0) return;
    const bar = e.currentTarget;
    const rect = bar.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const percent = Math.max(0, Math.min(1, clickX / rect.width));
    const requestedTime = percent * duration;

    // Detect backwards seek >= 2s for comprehension rewind telemetry
    if (currentTime - requestedTime >= 2) {
      onRewind?.(currentTime, requestedTime);
    }

    // No-forward rule: can only seek back to already-watched time
    if (requestedTime <= maxTimeWatched) {
      internalPlayerRef.current.seekTo(requestedTime, true);
      setCurrentTime(requestedTime);
    } else {
      internalPlayerRef.current.seekTo(maxTimeWatched, true);
      setCurrentTime(maxTimeWatched);
    }
  };

  const handleSpeedChange = (e) => {
    const speed = parseFloat(e.target.value);
    setPlaybackRate(speed);
    if (internalPlayerRef.current) internalPlayerRef.current.setPlaybackRate(speed);
  };

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      containerRef.current.requestFullscreen().catch((err) => {
        console.error(`Fullscreen error: ${err.message}`);
      });
    } else {
      document.exitFullscreen();
    }
  };

  useEffect(() => {
    const handleFullscreenChange = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    return () => document.removeEventListener("fullscreenchange", handleFullscreenChange);
  }, []);

  const progressPercent = duration ? (currentTime / duration) * 100 : 0;
  const bufferPercent = duration ? (maxTimeWatched / duration) * 100 : 0;

  return (
    <div className="custom-player-wrapper" ref={containerRef}>
      <div className="video-container">
        <YouTube
          key={videoId}           /* force remount when videoId changes */
          videoId={videoId}
          onReady={onReady}
          onStateChange={onStateChange}
          opts={{
            width: "100%",
            height: "100%",
            playerVars: {
              autoplay: 0,      // never auto-play — face detection must approve first
              controls: 0,
              disablekb: 1,
              modestbranding: 1,
              rel: 0,
              showinfo: 0,
              fs: 0,
              iv_load_policy: 3,
            },
          }}
        />
        {/* No click-interceptor: students cannot toggle playback manually */}
      </div>

      <div className="custom-controls">
        <div className="progress-bar-container" onClick={handleProgressClick}>
          <div className="progress-bar-buffer" style={{ width: `${bufferPercent}%` }}></div>
          <div className="progress-bar-fill" style={{ width: `${progressPercent}%` }}></div>
        </div>

        <div className="controls-row">
          <div className="controls-left">
            {/* No play/pause button — playback is AI-controlled only */}
            <span className="time-display">
              {formatTime(currentTime)} / {formatTime(duration)}
            </span>
          </div>

          <div className="controls-right">
            <select className="speed-select" value={playbackRate} onChange={handleSpeedChange} title="Playback Speed">
              <option value="0.5">0.5x</option>
              <option value="0.75">0.75x</option>
              <option value="1">1x</option>
              <option value="1.25">1.25x</option>
              <option value="1.5">1.5x</option>
              <option value="2">2x</option>
            </select>
            <button className="control-btn" onClick={toggleFullscreen} title="Fullscreen">
              <FullscreenIcon />
            </button>
          </div>
        </div>
      </div>

      {activeAssist && (
        <div className="assist-overlay">
          {activeAssist === 'confusion' && (
            <div className="assist-card">
              <div className="assist-icon">💡</div>
              <h5 className="assist-title">Challenging Concept?</h5>
              <p className="assist-desc">
                Looks like this section was tricky. Would you like to review the last {rewindSeconds} seconds?
              </p>
              <div className="assist-actions">
                <button className="assist-btn-primary" onClick={handleRewindClick}>
                  ⏪ Rewind {rewindSeconds}s
                </button>
                <button className="assist-btn-secondary" onClick={handleResumeClick}>
                  Keep Watching ▶
                </button>
              </div>
            </div>
          )}

          {activeAssist === 'drowsiness' && (
            <div className="assist-card">
              <div className="assist-icon">☕</div>
              <h5 className="assist-title">Feeling Tired? Take a Stretch!</h5>
              <p className="assist-desc">
                We noticed signs of fatigue. Take a quick breather and stretch your neck.
              </p>
              <div className="assist-timer-badge">
                {stretchSecondsLeft > 0 ? `Break time: ${stretchSecondsLeft}s` : '✅ Refreshed & Ready!'}
              </div>
              <div className="assist-actions">
                {stretchSecondsLeft > 0 ? (
                  <button className="assist-btn-secondary" onClick={handleResumeClick}>
                    Skip & Resume Now ▶
                  </button>
                ) : (
                  <button className="assist-btn-primary pulse" onClick={handleResumeClick}>
                    I'm Refreshed — Resume Lecture ▶
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
});

CustomVideoPlayer.displayName = "CustomVideoPlayer";

export default CustomVideoPlayer;
