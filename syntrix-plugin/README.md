# syntrix-plugin

AI-powered gated video lecture & comprehension quiz player for educational platforms.

## Features
- **Client-Side AI Focus Monitoring:** MediaPipe FaceLandmarker tracks student gaze and head orientation (EAR, Yaw, Pitch, Roll) to pause playback when distracted.
- **Tamper-Resistant Anti-Skip Controls:** Forward scrubbing restricted until lecture is legitimately watched.
- **Automatic Comprehension Quiz Gating:** Post-lecture timed micro-quiz with configurable pass threshold (default 50%).
- **Dual Grading Modes:** Supports Easy Mode (client-evaluated) and Strict Mode (server-validated anti-cheat callbacks).
- **Zero Server Infrastructure Required:** MediaPipe models run 100% in the student's browser via direct CDN links.

## Installation
```bash
npm install syntrix-plugin
```

*Note: Requires React 18+ and Bootstrap 5 CSS in your host application.*

```jsx
import 'bootstrap/dist/css/bootstrap.min.css';
import { SyntrixPlayer } from 'syntrix-plugin';
```

## Quick Start (Easy Mode - Client Evaluation)

```jsx
import React from 'react';
import { SyntrixPlayer } from 'syntrix-plugin';

function LectureViewer() {
  const questions = [
    {
      id: 1,
      questionText: 'What is JSX?',
      options: ['JavaScript XML', 'Java Syntax Extension', 'JSON Xylophone'],
      correctOptionIndex: 0,
    },
  ];

  return (
    <SyntrixPlayer
      videoUrl="https://www.youtube.com/watch?v=dQw4w9WgXcQ"
      questions={questions}
      onComplete={(report) => {
        console.log('Lecture completed report:', report);
      }}
    />
  );
}
```

## Strict Mode (Anti-Cheat Server Validation)

In Strict Mode, do not pass `correctOptionIndex` to the client. Instead, pass `onCheckAnswer` and `onQuizFinalize` callbacks to evaluate answers on your own backend:

```jsx
<SyntrixPlayer
  videoUrl="https://www.youtube.com/watch?v=dQw4w9WgXcQ"
  questions={sanitizedQuestions}
  onVideoWatched={async () => {
    await fetch('/api/lectures/101/watched', { method: 'POST' });
  }}
  onCheckAnswer={async (questionId, selectedOptionIndex) => {
    const res = await fetch('/api/quiz/check', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ questionId, selectedOptionIndex }),
    });
    return res.json(); // { isCorrect: boolean, correctOptionIndex: number }
  }}
  onQuizFinalize={async () => {
    const res = await fetch('/api/quiz/finalize', { method: 'POST' });
    return res.json(); // { passed: boolean, quizScore, totalScore, percentage }
  }}
  onComplete={(report) => {
    if (report.passed) unlockNextLecture();
  }}
/>
```

## Custom Focus Thresholds

```jsx
<SyntrixPlayer
  videoUrl="..."
  focusConfig={{
    yawThreshold: 8,          // Degrees head turn
    pitchDownThreshold: 20,   // Looking down
    focusLossThresholdMs: 1500// Grace period in ms
  }}
/>
```

## Roadmap (v2)
- Private MP4 / HLS direct streaming support.
- MediaPipe blendshape confusion and fatigue detection.
- Aggregated student attention timeline heatmap.

