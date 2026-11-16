const express = require('express');
const mongoose = require('mongoose');
const LectureTelemetry = require('../models/LectureTelemetry');
const Course = require('../models/Course');
const Enrollment = require('../models/Enrollment');
const { verifyToken } = require('../middleware/auth');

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

module.exports = router;
