# 🧠 SYNTRIX — AI-Powered Learning Management System

<div align="center">

![SYNTRIX Banner](https://img.shields.io/badge/SYNTRIX-LMS-blueviolet?style=for-the-badge&logo=graduation-cap)
![React](https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react)
![Node.js](https://img.shields.io/badge/Node.js-Express-339933?style=for-the-badge&logo=node.js)
![MongoDB](https://img.shields.io/badge/MongoDB-Atlas-47A248?style=for-the-badge&logo=mongodb)
![MediaPipe](https://img.shields.io/badge/MediaPipe-FaceLandmarker-FF6F00?style=for-the-badge&logo=google)

**An intelligent Learning Management System that uses real-time AI facial analysis to ensure student engagement during video lectures — with auto-pausing, lecture quizzes, and sequential course progression.**

</div>

---

## 📌 Table of Contents

- [Overview](#-overview)
- [Key Features](#-key-features)
- [Tech Stack](#-tech-stack)
- [System Architecture](#-system-architecture)
- [Project Structure](#-project-structure)
- [Database Models](#-database-models)
- [API Reference](#-api-reference)
- [Frontend Pages & Components](#-frontend-pages--components)
- [AI Focus Detection System](#-ai-focus-detection-system)
- [Lecture Quiz System](#-lecture-quiz-system)
- [Role-Based Access Control](#-role-based-access-control)
- [Getting Started](#-getting-started)
- [Environment Variables](#-environment-variables)
- [Implementation Status](#-implementation-status)
- [Planned Features](#-planned-features)

---

## 🎯 Overview

**SYNTRIX** is a full-stack, AI-enhanced Learning Management System built as a final-year college project. It is not just another video-streaming platform — it uses **real-time facial landmark detection via Google MediaPipe** to monitor whether a student is actively watching a lecture. If the student looks away, closes their eyes, or leaves the frame, the video **automatically pauses**. It resumes only when focus is regained.

After watching each lecture video, students must pass a **per-lecture quiz** (≥50% score) to unlock the next lecture. Failed quizzes reset the lecture entirely — the student must rewatch before retrying. This enforces genuine engagement at every step of the course.

---

## ✨ Key Features

### 🎥 AI-Controlled Video Playback
- Uses **MediaPipe FaceLandmarker** (478-point face mesh) running entirely in-browser
- Detects **eye closure**, **head yaw**, **head pitch**, and **head roll** in real time
- Video **auto-pauses** when focus is lost for > 1 second
- Video **auto-resumes** when focus is regained
- Students **cannot manually toggle** play/pause — playback is exclusively AI-driven
- Students **cannot skip forward** in the video (anti-skip progress bar)
- Supports playback speeds: 0.5×, 0.75×, 1×, 1.25×, 1.5×, 2×

### 📝 Per-Lecture Quiz System
- Every lecture has **1 or more multiple-choice quiz questions** (admin-defined)
- Quiz appears **immediately after the video ends**
- Questions are **shuffled** on every attempt
- Each question has a **30-second countdown timer** with live progress bar
  - Timer turns **yellow** at ≤10 s and **red** at ≤5 s
- Answers are **graded server-side** (the correct answer index never reaches the browser)
- After answering, students see instant feedback (correct/incorrect + correct answer reveal)
- Finalizing the quiz calls a backend endpoint that scores all answers
- **Pass threshold: ≥50%** → lecture unlocked, next lecture accessible
- **Fail**: lecture is fully **reset** (video watched flag cleared, scores wiped) — student must rewatch

### 📚 Sequential Course Progression
- Lectures are locked in order — a lecture is only accessible after the previous one is completed
- Completion = video fully watched **AND** quiz passed
- Sidebar lecture list shows real-time lock/unlock/complete status per lecture

### 👤 Webcam Monitor
- Live webcam feed displayed during video (paused during quiz)
- Border turns **green** when focused, **red** when distracted
- Shows real-time debug info: EAR, Yaw, Pitch, Roll values

### 🔐 Authentication & Role System
- **JWT-based authentication** (1-hour token expiry)
- Passwords hashed with **bcrypt** (10 salt rounds)
- Two roles: `student` (default) and `admin`
- Route-level guards: `ProtectedRoute`, `StudentRoute`, `AdminRoute`
- Admin account seeded via `npm run seed`

### 🛠️ Admin Panel
- Admins can create courses with multiple lectures
- Each lecture requires: title, YouTube URL/ID, and at least 1 quiz question
- Each question supports 2–4 answer options with a radio-selected correct answer
- Full client-side + server-side validation with field-level error messages
- YouTube URLs are automatically parsed — supports full URLs, `youtu.be` short links, and raw 11-char video IDs


---

## 🛠️ Tech Stack

### Backend
| Technology | Version | Purpose |
|---|---|---|
| Node.js | — | Runtime |
| Express.js | v5.2.1 | REST API framework |
| MongoDB Atlas | — | Cloud NoSQL database |
| Mongoose | v9.3.2 | ODM for MongoDB |
| bcryptjs | v3.0.3 | Password hashing |
| jsonwebtoken | v9.0.3 | JWT auth tokens |
| dotenv | v17.3.1 | Environment variables |
| nodemon | v3.1.14 | Dev auto-reload |

### Frontend
| Technology | Version | Purpose |
|---|---|---|
| React | v19.2.4 | UI framework |
| React Router DOM | v7.13.2 | Client-side routing |
| React Bootstrap | v2.10.10 | UI component library |
| Bootstrap | v5.3.8 | CSS framework |
| react-youtube | v10.1.0 | YouTube IFrame API wrapper |
| react-webcam | v7.2.0 | Webcam access |
| @mediapipe/tasks-vision | v0.10.32 | Face landmark detection |

---

## 🏗️ System Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                        SYNTRIX Frontend                          │
│                     (React 19, Bootstrap 5)                      │
│                                                                   │
│  ┌─────────────┐  ┌─────────────┐  ┌──────────────────────────┐ │
│  │  Auth Pages │  │   Courses   │  │       Dashboard           │ │
│  │  Login /    │  │  Browse &   │  │  Learning View            │ │
│  │  Register   │  │  Enroll     │  │  ┌──────────────────────┐ │ │
│  └─────────────┘  └─────────────┘  │  │ AutoControlledVideo  │ │ │
│                                     │  │ ┌──────────────────┐ │ │ │
│  ┌─────────────┐  ┌─────────────┐  │  │ │CustomVideoPlayer │ │ │ │
│  │  Admin      │  │  Profile /  │  │  │ │  YouTube IFrame  │ │ │ │
│  │  Panel      │  │  Analytics  │  │  │ └──────────────────┘ │ │ │
│  │  (Course    │  │  (WIP)      │  │  │ ┌──────────────────┐ │ │ │
│  │  Creation)  │  └─────────────┘  │  │ │  LectureQuiz     │ │ │ │
│  └─────────────┘                   │  │ │  (post-video)    │ │ │ │
│                                     │  │ └──────────────────┘ │ │ │
│  ┌────────────────────────────────┐ │  └──────────────────────┘ │ │
│  │    MediaPipe FaceLandmarker    │ │                            │ │
│  │  (478-pt face mesh, in-browser)│ │  ┌──────────────────────┐ │ │
│  │  Eye Closure │ Yaw │ Pitch │   │ │  │   WebcamMonitor      │ │ │
│  │  Roll Detection                │ │  │   + LectureList      │ │ │
│  └────────────────────────────────┘ │  └──────────────────────┘ │ │
│                                     └──────────────────────────┘ │
└─────────────────────────────────────────────────────────────────┘
                              │  REST API (JWT Bearer)
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│                      Express.js Backend                          │
│                                                                   │
│   POST /api/auth/register   POST /api/auth/login                 │
│   GET  /api/auth/me                                              │
│                                                                   │
│   GET  /api/courses                GET /api/courses/enrolled     │
│   GET  /api/courses/:id            POST /api/courses (admin)     │
│   POST /api/courses/:id/enroll                                   │
│   POST /api/courses/:cId/lectures/:lId/video-watched             │
│   POST /api/courses/:cId/lectures/:lId/quiz/answer               │
│   POST /api/courses/:cId/lectures/:lId/quiz/finalize             │
│   POST /api/courses/:cId/lectures/:lId/complete                  │
└─────────────────────────────────────────────────────────────────┘
                              │  Mongoose ODM
                              ▼
                   ┌────────────────────┐
                   │   MongoDB Atlas    │
                   │  Users │ Courses  │
                   │      Enrollments  │
                   └────────────────────┘
```

---

## 📁 Project Structure

```
syntrixmain v1.3/
├── backend/
│   ├── middleware/
│   │   └── auth.js              # verifyToken, requireAdmin, loadUser
│   ├── models/
│   │   ├── User.js              # User schema (name, email, password, role)
│   │   ├── Course.js            # Course + Lecture + Question schemas
│   │   └── Enrollment.js        # Enrollment + per-lecture progress schemas
│   ├── routes/
│   │   ├── auth.js              # /register, /login, /me
│   │   └── courses.js           # All course + quiz endpoints
│   ├── scripts/
│   │   └── seedAdmin.js         # Seed a default admin user
│   ├── server.js                # Express entry point
│   └── package.json
│
└── client/
    ├── public/
    │   ├── models/
    │   │   └── face_landmarker.task   # MediaPipe model (bundled locally)
    │   └── wasm/                      # MediaPipe WASM runtime
    └── src/
        ├── components/
        │   ├── AdminRoute/            # Redirect non-admins away from /admin
        │   ├── StudentRoute/          # Redirect admins away from student routes
        │   ├── ProtectedRoute/        # Redirect unauthenticated users to /login
        │   ├── AutoControlledVideo/   # Orchestrates video + quiz + face detection
        │   ├── CustomVideoPlayer/     # YouTube player with anti-skip progress bar
        │   ├── LectureQuiz/           # 30s timer quiz with server-side grading
        │   ├── WebcamMonitor/         # Webcam feed with focus status badge
        │   ├── Navbar/                # Top navigation bar
        ├── context/
        │   ├── AuthContext.jsx        # JWT auth state (login, logout, user)
        ├── hooks/
        │   └── useFaceMeshDetection.js  # MediaPipe init + detection loop
        ├── pages/
        │   ├── Admin/Admin.jsx        # Admin course creation form
        │   ├── Analytics/Analytics.jsx  # Placeholder (under construction)
        │   ├── Auth/Login.jsx         # Login form
        │   ├── Auth/Register.jsx      # Registration form
        │   ├── Courses/Courses.jsx    # Browse & enroll in courses
        │   ├── Dashboard/Dashboard.jsx  # Learning view with video + quiz
        │   └── Profile/Profile.jsx    # User profile (placeholder)
        ├── routes/
        │   └── AppRoutes.jsx          # All route definitions (lazy-loaded)
        └── utils/
            ├── faceDetectionConfig.js # Thresholds and MediaPipe paths
            └── facialAnalysis.js      # EAR, head pose, focus detection logic
```

---

## 🗄️ Database Models

### User
```
{
  name:      String (required)
  email:     String (required, unique)
  password:  String (bcrypt-hashed)
  role:      "student" | "admin"  (default: "student")
  createdAt: Date
}
```

### Course
```
{
  title:       String
  description: String
  createdBy:   ObjectId → User
  createdAt:   Date
  lectures: [{
    _id:                  ObjectId
    title:                String
    videoUrl:             String  (11-char YouTube video ID)
    order:                Number
    durationSeconds:      Number
    totalObtainableScore: Number  (auto-synced = questions.length)
    questions: [{
      _id:               ObjectId
      questionText:      String
      options:           [String]  (2–4 items)
      correctOptionIndex: Number   (0-based)
    }]
  }]
}
```
> ⚠️ `correctOptionIndex` is **never sent to the frontend** — grading is server-only.

### Enrollment
```
{
  user:        ObjectId → User
  course:      ObjectId → Course
  enrolledAt:  Date
  completedAt: Date | null       (set when ALL lectures are done)
  lectures: [{
    lectureId:      ObjectId
    videoWatched:   Boolean      (true when video reaches ENDED)
    quizScore:      Number       (sum of correct answers)
    totalScore:     Number       (= questions.length)
    quizPassed:     Boolean      (quizScore / totalScore ≥ 0.5)
    completed:      Boolean      (videoWatched AND quizPassed)
    completedAt:    Date | null
    questionScores: [{
      questionId:     ObjectId
      selectedOption: Number | null
      isCorrect:      Boolean
      score:          0 | 1
    }]
  }]
}
```

---

## 📡 API Reference

All protected routes require `Authorization: Bearer <token>` header.

### Auth Routes — `/api/auth`

| Method | Endpoint | Access | Description |
|--------|----------|--------|-------------|
| `POST` | `/register` | Public | Register a new student account |
| `POST` | `/login` | Public | Authenticate and receive JWT |
| `GET` | `/me` | Protected | Get current user's profile |

#### `POST /api/auth/register`
```json
// Request body
{ "name": "John Doe", "email": "john@example.com", "password": "secret123" }

// Response 201
{ "message": "User registered successfully" }
```

#### `POST /api/auth/login`
```json
// Response 200
{
  "token": "eyJhbGciOi...",
  "user": { "id": "...", "name": "John Doe", "email": "john@example.com", "role": "student" }
}
```

---

### Course Routes — `/api/courses`

| Method | Endpoint | Access | Description |
|--------|----------|--------|-------------|
| `POST` | `/` | Admin only | Create a new course with lectures & questions |
| `GET` | `/` | Protected | List all courses (with lecture count) |
| `GET` | `/enrolled` | Protected | Get user's enrolled courses with progress |
| `GET` | `/:id` | Protected | Get single course detail + user's completion state |
| `POST` | `/:courseId/enroll` | Protected | Enroll in a course (idempotent) |
| `POST` | `/:cId/lectures/:lId/video-watched` | Protected | Mark video as fully watched |
| `POST` | `/:cId/lectures/:lId/quiz/answer` | Protected | Submit a single quiz answer (server-graded) |
| `POST` | `/:cId/lectures/:lId/quiz/finalize` | Protected | Finalize quiz, calculate score, pass/fail |
| `POST` | `/:cId/lectures/:lId/complete` | Protected | Directly mark lecture complete (legacy) |

#### `POST /api/courses` (Admin)
```json
// Request body
{
  "title": "React Fundamentals",
  "description": "Learn React from scratch.",
  "lectures": [
    {
      "title": "Introduction",
      "videoUrl": "dQw4w9WgXcQ",
      "order": 0,
      "questions": [
        {
          "questionText": "What is React?",
          "options": ["A database", "A UI library", "A server", "An OS"],
          "correctOptionIndex": 1
        }
      ]
    }
  ]
}
```

#### `POST /api/courses/:cId/lectures/:lId/quiz/answer`
```json
// Request body
{ "questionId": "<objectId>", "selectedOptionIndex": 2 }

// Response 200
{
  "questionId": "...",
  "isCorrect": true,
  "correctOptionIndex": 2,
  "score": 1
}
```

#### `POST /api/courses/:cId/lectures/:lId/quiz/finalize`
```json
// Response 200 (passed)
{
  "passed": true,
  "quizScore": 3,
  "totalScore": 4,
  "percentage": 75,
  "completed": true,
  "courseCompleted": false
}

// Response 200 (failed — lecture RESET)
{
  "passed": false,
  "quizScore": 1,
  "totalScore": 4,
  "percentage": 25,
  "completed": false,
  "courseCompleted": false
}
```
> ⚠️ On failure, `videoWatched`, `quizScore`, `quizPassed`, and `questionScores` are all **hard-reset** in the database. The student must rewatch the full video before retrying.

---

## 🖥️ Frontend Pages & Components

### Pages

| Page | Route | Role | Description |
|------|-------|------|-------------|
| **Login** | `/login` | Public | Email + password authentication |
| **Register** | `/register` | Public | Create a new student account |
| **Dashboard** | `/` | Student | Grid of enrolled courses; click to open learning view |
| **Courses** | `/courses` | Student | Browse all courses with Available / Enrolled tabs |
| **Admin** | `/admin` | Admin | Create courses with lectures and quiz questions |
| **Analytics** | `/analytics` | Student | Placeholder (under construction) |
| **Profile** | `/profile` | Student | Placeholder |

### Key Components

#### `AutoControlledVideo`
The central learning component. Rendered by Dashboard's learning view.
- **Left column (8/12):** `CustomVideoPlayer` or `LectureQuiz` depending on `viewMode`
- **Right column (4/12):** `WebcamMonitor` + `LectureList`
- Integrates `useFaceMeshDetection` hook to auto-play/pause the video
- Transitions from `"video"` → `"quiz"` mode on video end
- Transitions back to `"video"` mode after quiz pass or rewatch request

#### `CustomVideoPlayer`
- YouTube IFrame player via `react-youtube`
- Exposes imperative `playVideo()`, `pauseVideo()`, `resetPlayer()` via `forwardRef`
- **No play/pause button** — playback is exclusively AI-controlled
- Anti-skip progress bar: students can only seek back to already-watched positions
- Buffer bar shows max watched position; fill bar shows current position
- Polling interval of 200ms for current time (YouTube API limitation)

#### `LectureQuiz`
- Receives sanitized questions (no `correctOptionIndex`)
- Shuffles questions on mount
- 30-second countdown per question using `setInterval`
- Uses **stable refs** to avoid stale-closure bugs with the timer
- Calls `POST /quiz/answer` per question (server grades and returns result)
- Calls `POST /quiz/finalize` on last question to get final score
- **Phase state machine:** `"answering"` → `"review"` → `"results"`
- Results screen shows pass/fail badge, score, percentage, and action button

#### `WebcamMonitor`
- Renders a live webcam feed using `react-webcam`
- **Focused:** green border + "Focused" badge
- **Distracted:** red border + "Distracted" badge
- **Quiz active:** neutral border + "⏸ Paused for Quiz" badge
- Debug footer shows raw EAR, Yaw, Pitch, Roll values

#### `useFaceMeshDetection` (Custom Hook)
- Loads MediaPipe FaceLandmarker model from `/public/models/`
- Tries **GPU delegate** first; falls back to **CPU** automatically
- Runs detection on every animation frame using `requestAnimationFrame`
- Calls `onFocusLost` / `onFocusRegained` callbacks based on configurable thresholds
- Properly cleans up landmarker and animation frames on unmount
- Can be **disabled** (e.g. during quiz) by passing `enabled: false`

---

## 🧠 AI Focus Detection System

SYNTRIX uses Google MediaPipe's **FaceLandmarker** task running entirely in the browser (no cloud calls) to detect student focus. The model outputs **478 3D face landmarks** per frame.

### Detection Pipeline

```
Webcam Frame
     │
     ▼
FaceLandmarker.detectForVideo()
     │
     ├── 478 face landmarks extracted
     │
     ├── Eye Aspect Ratio (EAR) calculation
     │     Left eye:  landmarks [33, 160, 158, 133, 153, 144]
     │     Right eye: landmarks [362, 385, 387, 263, 373, 380]
     │     EAR = vertical_distance / horizontal_distance
     │     EAR < 0.2  → eyes closed
     │
     ├── Head Pose Estimation
     │     Yaw  = nose_tip_x - eye_center_x  (left/right turn)
     │     Pitch = nose_tip_y - eye_center_y  (up/down)
     │     Roll  = atan(eye_slope)             (head tilt)
     │
     └── Focus Decision
           isFocused = !eyesClosed && !lookingAway && !headTilted
```

### Thresholds (from `faceDetectionConfig.js`)

| Parameter | Value | Meaning |
|-----------|-------|---------|
| `EYE_CLOSED_THRESHOLD` | 0.2 | EAR below this → eyes closed |
| `YAW_THRESHOLD` | 5° | Head turned > 5° → distracted |
| `PITCH_DOWN_THRESHOLD` | 14° | Looking down > 14° → distracted |
| `PITCH_UP_THRESHOLD` | 5° | Looking up beyond 5° → distracted |
| `ROLL_THRESHOLD` | 30° | Head tilted > 30° → distracted |
| `FOCUS_LOSS_THRESHOLD` | 1000 ms | Must be distracted for 1s before pausing |
| `FOCUS_REGAIN_DELAY` | 500 ms | Buffer before resuming |
| `MIN_DETECTION_CONFIDENCE` | 0.9 | MediaPipe detection threshold |

### Why local model files?
The MediaPipe model (`.task` file) and WASM runtime are **bundled in `client/public/`** so the system works offline and in incognito mode — no CDN dependency.

---

## 📝 Lecture Quiz System

The quiz system is designed to prevent cheating and ensure genuine comprehension.

### Flow Diagram

```
Video Ends
    │
    ▼
POST /video-watched  ──────────────────────────────────┐
    │                                                   │
    ▼                                                   │
Quiz Screen (LectureQuiz)                              │
    │                                                  │
    ├── Questions shuffled on mount                    │
    │                                                  │
    ├── For each question:                             │
    │     ├── 30s countdown timer starts              │
    │     ├── Student selects option (or timer runs out) │
    │     ├── POST /quiz/answer  → server grades       │
    │     └── Review: correct/incorrect + correct answer │
    │                                                  │
    └── After last question:                           │
          POST /quiz/finalize                          │
              │                                        │
              ├── PASS (score ≥ 50%)                  │
              │     ├── completed = true in DB         │
              │     ├── Quiz shows 🎉 results screen   │
              │     └── Next lecture unlocked          │
              │                                        │
              └── FAIL (score < 50%)                  │
                    ├── HARD RESET in DB:              │
                    │     videoWatched = false         │
                    │     quizScore = 0                │
                    │     questionScores = []          │
                    └── "🔁 Rewatch Lecture" button    │
                              │                        │
                              └── resetPlayer() ───────┘
                                  (seeks to 0:00, re-engages anti-skip)
```

### Security Design
- `correctOptionIndex` is stored in the **database only** — it is stripped from all `GET /courses/:id` responses
- Every answer is graded **server-side** via `POST /quiz/answer`
- Students cannot inspect the network response to find answers without submitting
- The browser only knows if the answer was correct/incorrect **after** submitting

---

## 🔐 Role-Based Access Control

### Route Guards

```
/login, /register        → Public (redirect to / if already logged in)
/                        → ProtectedRoute → StudentRoute → Dashboard
/courses                 → ProtectedRoute → StudentRoute → Courses
/analytics               → ProtectedRoute → StudentRoute → Analytics
/profile                 → ProtectedRoute → StudentRoute → Profile
/admin                   → ProtectedRoute → AdminRoute   → Admin
```

- **`ProtectedRoute`**: Checks for valid JWT token in localStorage. Redirects to `/login` if missing.
- **`StudentRoute`**: If the logged-in user is an admin, redirects to `/admin`.
- **`AdminRoute`**: If the logged-in user is not an admin, redirects to `/`.

### Backend Middleware

```javascript
verifyToken   // Validates JWT, attaches req.user = { id }
requireAdmin  // Loads user from DB, checks role === 'admin'
loadUser      // Loads full user document into req.fullUser
```

---

## 🚀 Getting Started

### Prerequisites
- **Node.js** v18 or higher
- **npm** v9 or higher
- A **MongoDB Atlas** account (free tier works)

### 1. Clone the Repository
```bash
git clone https://github.com/saksham1928/SYNTRIX.git
cd syntrix
```

### 2. Backend Setup
```bash
cd backend
npm install
```

Create a `.env` file in the `backend/` directory:
```env
MONGO_URI=mongodb+srv://<username>:<password>@cluster.mongodb.net/syntrix?retryWrites=true&w=majority
JWT_SECRET=your_super_secret_jwt_key_here
PORT=5000
```

Seed the admin account:
```bash
npm run seed
```

Start the backend server:
```bash
npm run dev        # Development (nodemon, auto-reload)
# or
npm start          # Production
```
The API will be running at `http://localhost:5000`

### 3. Frontend Setup
```bash
cd ../client
npm install
npm start
```
The React app will open at `http://localhost:3000`

> **Note:** The MediaPipe model files (`face_landmarker.task`) and WASM runtime must be present in `client/public/models/` and `client/public/wasm/` respectively.

### 4. Access the App

| URL | Description |
|-----|-------------|
| `http://localhost:3000/register` | Create a student account |
| `http://localhost:3000/login` | Log in |
| `http://localhost:3000/` | Dashboard (students) |
| `http://localhost:3000/courses` | Browse & enroll |
| `http://localhost:3000/admin` | Admin panel (admin role only) |

---

## 🔧 Environment Variables

### Backend (`backend/.env`)

| Variable | Required | Description |
|----------|----------|-------------|
| `MONGO_URI` | ✅ | MongoDB Atlas connection string |
| `JWT_SECRET` | ✅ | Secret key for signing JWTs (use a long random string) |
| `PORT` | ❌ | API port (default: `5000`) |

---

## 📊 Implementation Status

### ✅ Completed (v1.3)

| Feature | Status |
|---------|--------|
| User registration & login (JWT) | ✅ Done |
| Role-based routing (student / admin) | ✅ Done |
| Admin course creation form | ✅ Done |
| YouTube video lecture embedding | ✅ Done |
| MediaPipe face detection (EAR + head pose) | ✅ Done |
| AI-controlled auto-pause / auto-resume | ✅ Done |
| Anti-skip progress bar | ✅ Done |
| Webcam monitor with focus badge | ✅ Done |
| Per-lecture quiz (post-video) | ✅ Done |
| 30-second per-question countdown | ✅ Done |
| Server-side quiz grading | ✅ Done |
| Quiz finalize (pass/fail logic) | ✅ Done |
| Hard reset on quiz failure | ✅ Done |
| Sequential lecture locking | ✅ Done |
| Course enrollment | ✅ Done |
| Course completion tracking | ✅ Done |
| Course completion celebration modal | ✅ Done |
| Lazy-loaded routes | ✅ Done |

### 🚧 In Progress / Planned

| Feature | Status |
|---------|--------|
| Analytics page | 🚧 Placeholder |
| Profile page | 🚧 Placeholder |
| Drowsiness detection (eye closure duration) | 📋 Planned |
| Confusion detection (facial expression) | 📋 Planned |
| Attention heatmap / telemetry | 📋 Planned |
| Student analytics dashboard | 📋 Planned |
| Admin dashboard (enrolled students, scores) | 📋 Planned |
| Course editing / lecture deletion | 📋 Planned |
| Email notifications | 📋 Planned |

---

## 🗺️ Planned Features

Based on the project roadmap and design documents:

### 🔍 Advanced Engagement Detection
- **Drowsiness Detection** — sustained eye closure beyond a threshold triggers an alert
- **Confusion Detection** — facial expression analysis to flag confused/frustrated students
- **Attention Telemetry** — log focus events over time to build a per-lecture attention timeline

### 📈 Analytics & Reporting
- **Student Analytics** — per-lecture focus %, quiz scores, time-on-task
- **Admin Dashboard** — enrollment counts, completion rates, low-scoring questions
- **Attention Heatmap** — visual overlay showing which video segments students were distracted at

### 🧩 Platform Enhancements
- Instructor role (between student and admin)
- Course categories & search
- Student self-paced retake limits
- Discussion threads per lecture
- Certificate of completion generation

---

## 👨‍💻 Author

Saksham Sharma 

> Built as a final-year college project.

---

## 📄 License

This project is for academic and educational purposes.

---

<div align="center">

*SYNTRIX — Learn. Focus. Progress.*

</div>
