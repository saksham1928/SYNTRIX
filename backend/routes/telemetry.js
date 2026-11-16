const express = require('express');
const mongoose = require('mongoose');
const LectureTelemetry = require('../models/LectureTelemetry');
const Course = require('../models/Course');
const Enrollment = require('../models/Enrollment');
const { verifyToken, requireAdmin } = require('../middleware/auth');

const router = express.Router();

// ─── POST /api/telemetry/submit ──────────────────────────────────────────────
router.post('/submit', verifyToken, async (req, res) => {
  try {
    const {
      courseId,
      lectureId,
      videoDuration,
      quizPassed,
      quizScore,
      totalScore,
      questionResults,
      events,
    } = req.body;

    // 1. Validate required ID parameters
    if (!mongoose.Types.ObjectId.isValid(courseId) || !mongoose.Types.ObjectId.isValid(lectureId)) {
      return res.status(400).json({ message: 'Invalid courseId or lectureId.' });
    }

    // 2. Validate user enrollment
    const enrollment = await Enrollment.findOne({ user: req.user.id, course: courseId });
    if (!enrollment) {
      return res.status(403).json({ message: 'Forbidden: You are not enrolled in this course.' });
    }

    // 3. Verify lecture exists in course
    const course = await Course.findById(courseId).select('lectures');
    if (!course) {
      return res.status(404).json({ message: 'Course not found.' });
    }

    const lectureExists = course.lectures.some((l) => l._id.toString() === lectureId.toString());
    if (!lectureExists) {
      return res.status(404).json({ message: 'Lecture not found in course.' });
    }

    // 4. Sanitize & clamp events (max 500 events to prevent payload poisoning)
    let sanitizedEvents = Array.isArray(events) ? events : [];
    if (sanitizedEvents.length > 500) {
      sanitizedEvents = sanitizedEvents.slice(0, 500);
    }

    sanitizedEvents = sanitizedEvents.map((ev) => ({
      eventType: ev.eventType,
      videoTimestamp: Math.max(
        0,
        typeof ev.videoTimestamp === 'number' && !isNaN(ev.videoTimestamp) ? ev.videoTimestamp : 0
      ),
      durationSeconds: Math.max(
        0,
        typeof ev.durationSeconds === 'number' && !isNaN(ev.durationSeconds) ? ev.durationSeconds : 0
      ),
      rewindTo:
        typeof ev.rewindTo === 'number' && !isNaN(ev.rewindTo) ? Math.max(0, ev.rewindTo) : null,
      metadata: typeof ev.metadata === 'object' && ev.metadata !== null ? ev.metadata : {},
      createdAt: ev.createdAt ? new Date(ev.createdAt) : new Date(),
    }));

    // 5. Sanitize question results
    const sanitizedQuestions = (Array.isArray(questionResults) ? questionResults : [])
      .filter((q) => q.questionId && mongoose.Types.ObjectId.isValid(q.questionId))
      .map((q) => ({
        questionId: q.questionId,
        isCorrect: Boolean(q.isCorrect),
      }));

    // 6. Create telemetry document
    const telemetryDoc = new LectureTelemetry({
      course: courseId,
      lectureId,
      user: req.user.id,
      videoDuration: Math.max(
        0,
        typeof videoDuration === 'number' && !isNaN(videoDuration) ? videoDuration : 0
      ),
      quizPassed: Boolean(quizPassed),
      quizScore: typeof quizScore === 'number' ? quizScore : 0,
      totalScore: typeof totalScore === 'number' ? totalScore : 0,
      questionResults: sanitizedQuestions,
      events: sanitizedEvents,
      submittedAt: new Date(),
    });

    await telemetryDoc.save();

    return res.status(201).json({ message: 'Telemetry recorded successfully.', recorded: true });
  } catch (err) {
    // Gracefully handle duplicate key (first-attempt rule)
    if (err.code === 11000) {
      return res.status(200).json({
        message: 'First attempt telemetry already recorded for this lecture.',
        recorded: false,
      });
    }

    console.error('Error submitting telemetry:', err);
    return res.status(500).json({ message: 'Server error saving telemetry.' });
  }
});

// ─── GET /api/telemetry/courses/:courseId/lectures/:lectureId/heatmap ─────────
router.get('/courses/:courseId/lectures/:lectureId/heatmap', verifyToken, requireAdmin, async (req, res) => {
  try {
    const { courseId, lectureId } = req.params;

    // 1. Parameter Validation
    if (!mongoose.Types.ObjectId.isValid(courseId) || !mongoose.Types.ObjectId.isValid(lectureId)) {
      return res.status(400).json({ message: 'Invalid courseId or lectureId parameter.' });
    }

    // 2. Course & Lecture Existence Check
    const course = await Course.findById(courseId).select('title description isArchived lectures');
    if (!course) {
      return res.status(404).json({ message: 'Course not found.' });
    }

    const lecture = course.lectures.id(lectureId);
    if (!lecture) {
      return res.status(404).json({ message: 'Lecture not found in this course.' });
    }

    // 3. Query All Telemetry Documents for this Lecture
    const telemetryDocs = await LectureTelemetry.find({ course: courseId, lectureId }).lean();
    const totalStudents = telemetryDocs.length;

    // 4. Determine Effective Duration (Trap 6)
    const effectiveDuration = Math.max(
      lecture.durationSeconds || 0,
      ...telemetryDocs.map((d) => d.videoDuration || 0)
    );

    // Question structure baseline
    const questionList = Array.isArray(lecture.questions) ? lecture.questions : [];

    // 5. Zero-Data Standby Guard (Trap 6)
    if (totalStudents === 0 || effectiveDuration <= 0) {
      return res.json({
        courseId: course._id,
        courseTitle: course.title,
        isCourseArchived: Boolean(course.isArchived),
        lectureId: lecture._id,
        lectureTitle: lecture.title,
        videoUrl: lecture.videoUrl,
        videoDuration: effectiveDuration,
        totalStudents: 0,
        avgFocus: 0,
        confusionSpikeCount: 0,
        totalRewinds: 0,
        totalDrowsiness: 0,
        timeline: [],
        questionStats: questionList.map((q) => ({
          questionId: q._id,
          questionText: q.questionText,
          optionsCount: Array.isArray(q.options) ? q.options.length : 0,
          totalAttempts: 0,
          correctCount: 0,
          incorrectCount: 0,
          passRate: null,
        })),
      });
    }

    // 6. Bucket Timeline Initialization
    const BUCKET_SECONDS = 5;
    const bucketCount = Math.max(1, Math.ceil(effectiveDuration / BUCKET_SECONDS));

    const distractionSecondsPerBucket = new Array(bucketCount).fill(0);
    const timeline = Array.from({ length: bucketCount }, (_, i) => ({
      bucketIndex: i,
      startTime: i * BUCKET_SECONDS,
      endTime: Math.min((i + 1) * BUCKET_SECONDS, effectiveDuration),
      focusScore: 100,
      confusionCount: 0,
      rewindCount: 0,
      drowsinessCount: 0,
      activeStudents: totalStudents,
    }));

    let totalConfusion = 0;
    let totalRewinds = 0;
    let totalDrowsiness = 0;

    // 7. Aggregate Events across All Telemetry Documents
    for (const doc of telemetryDocs) {
      const events = Array.isArray(doc.events) ? doc.events : [];

      for (const ev of events) {
        const rawTs = Number(ev.videoTimestamp);
        if (isNaN(rawTs) || rawTs < 0) continue;

        // Boundary Clamp (Trap 4)
        const bucketIdx = Math.min(Math.floor(rawTs / BUCKET_SECONDS), bucketCount - 1);

        if (ev.eventType === 'focus_loss') {
          const duration = Math.max(0, Number(ev.durationSeconds) || 0);
          const startTs = rawTs;
          const endTs = Math.min(startTs + duration, effectiveDuration); // Trap 5

          const startB = Math.max(0, Math.min(Math.floor(startTs / BUCKET_SECONDS), bucketCount - 1));
          const endB = Math.max(0, Math.min(Math.floor(endTs / BUCKET_SECONDS), bucketCount - 1));

          // Proportional Distraction Distribution (Trap 12)
          for (let b = startB; b <= endB; b++) {
            const bStart = b * BUCKET_SECONDS;
            const bEnd = Math.min((b + 1) * BUCKET_SECONDS, effectiveDuration);
            const overlap = Math.max(0, Math.min(endTs, bEnd) - Math.max(startTs, bStart));
            distractionSecondsPerBucket[b] += overlap;
          }
        } else if (ev.eventType === 'confusion') {
          totalConfusion++;
          if (timeline[bucketIdx]) timeline[bucketIdx].confusionCount++;
        } else if (ev.eventType === 'rewind') {
          totalRewinds++;
          if (timeline[bucketIdx]) timeline[bucketIdx].rewindCount++;
        } else if (ev.eventType === 'drowsiness') {
          totalDrowsiness++;
          if (timeline[bucketIdx]) timeline[bucketIdx].drowsinessCount++;
        }
      }
    }

    // 8. Compute Bucket Focus Scores (Trap 13)
    let focusScoreSum = 0;
    for (let i = 0; i < bucketCount; i++) {
      const bDuration = timeline[i].endTime - timeline[i].startTime;
      const maxPossibleFocusSeconds = totalStudents * (bDuration > 0 ? bDuration : BUCKET_SECONDS);
      const distraction = distractionSecondsPerBucket[i] || 0;

      let score = 100;
      if (maxPossibleFocusSeconds > 0) {
        const fraction = Math.max(0, (maxPossibleFocusSeconds - distraction) / maxPossibleFocusSeconds);
        score = Math.max(0, Math.min(100, Math.round(fraction * 100)));
      }
      timeline[i].focusScore = score;
      focusScoreSum += score;
    }

    const avgFocus = bucketCount > 0 ? Math.round(focusScoreSum / bucketCount) : 0;

    // 9. String-Safe Question Correlation (Trap 1)
    const questionStats = questionList.map((q) => {
      let correctCount = 0;
      let incorrectCount = 0;

      for (const doc of telemetryDocs) {
        const results = Array.isArray(doc.questionResults) ? doc.questionResults : [];
        const match = results.find((r) => String(r.questionId) === String(q._id));
        if (match) {
          if (match.isCorrect) correctCount++;
          else incorrectCount++;
        }
      }

      const totalAttempts = correctCount + incorrectCount;
      const passRate = totalAttempts > 0 ? Math.round((correctCount / totalAttempts) * 100) : null;

      return {
        questionId: q._id,
        questionText: q.questionText,
        optionsCount: Array.isArray(q.options) ? q.options.length : 0,
        totalAttempts,
        correctCount,
        incorrectCount,
        passRate,
      };
    });

    return res.json({
      courseId: course._id,
      courseTitle: course.title,
      isCourseArchived: Boolean(course.isArchived),
      lectureId: lecture._id,
      lectureTitle: lecture.title,
      videoUrl: lecture.videoUrl,
      videoDuration: effectiveDuration,
      totalStudents,
      avgFocus,
      confusionSpikeCount: totalConfusion,
      totalRewinds,
      totalDrowsiness,
      timeline,
      questionStats,
    });
  } catch (err) {
    console.error('Error in heatmap aggregation:', err);
    return res.status(500).json({ message: 'Server error computing heatmap analytics.' });
  }
});

module.exports = router;
