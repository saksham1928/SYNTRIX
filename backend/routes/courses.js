const express = require('express');
const mongoose = require('mongoose');
const Course = require('../models/Course');
const Enrollment = require('../models/Enrollment');
const LectureTelemetry = require('../models/LectureTelemetry');
const User = require('../models/User');
const { verifyToken, requireAdmin } = require('../middleware/auth');

const router = express.Router();

// Helper: extract an 11-char YouTube video ID from a full URL or return the ID directly
const extractYouTubeId = (input) => {
  if (!input) return null;
  const trimmed = input.trim();
  // Already an 11-char ID (no slashes/dots)
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed;
  // Standard watch URL: youtube.com/watch?v=VIDEO_ID
  const watchMatch = trimmed.match(/[?&]v=([a-zA-Z0-9_-]{11})/);
  if (watchMatch) return watchMatch[1];
  // Short URL: youtu.be/VIDEO_ID
  const shortMatch = trimmed.match(/youtu\.be\/([a-zA-Z0-9_-]{11})/);
  if (shortMatch) return shortMatch[1];
  // Embed URL: youtube.com/embed/VIDEO_ID
  const embedMatch = trimmed.match(/\/embed\/([a-zA-Z0-9_-]{11})/);
  if (embedMatch) return embedMatch[1];
  // Shorts URL: youtube.com/shorts/VIDEO_ID
  const shortsMatch = trimmed.match(/\/shorts\/([a-zA-Z0-9_-]{11})/);
  if (shortsMatch) return shortsMatch[1];
  return null;
};

// ─── POST /api/courses — Admin only: create a course ────────────────────────
router.post('/', verifyToken, requireAdmin, async (req, res) => {
  try {
    const { title, description, lectures } = req.body;

    // Validate required fields
    if (!title || !title.trim()) {
      return res.status(400).json({ message: 'Course title is required.' });
    }
    if (!description || !description.trim()) {
      return res.status(400).json({ message: 'Course description is required.' });
    }
    if (!Array.isArray(lectures) || lectures.length === 0) {
      return res.status(400).json({ message: 'At least one lecture is required.' });
    }

    // Build + validate lecture list
    const processedLectures = [];
    for (let i = 0; i < lectures.length; i++) {
      const lec = lectures[i];
      if (!lec.title || !lec.title.trim()) {
        return res.status(400).json({ message: `Lecture ${i + 1}: title is required.` });
      }
      if (!lec.videoUrl) {
        return res.status(400).json({ message: `Lecture ${i + 1}: videoUrl is required.` });
      }
      const videoId = extractYouTubeId(lec.videoUrl);
      if (!videoId) {
        return res.status(400).json({ message: `Lecture ${i + 1}: invalid YouTube URL or ID.` });
      }

      // Validate quiz questions — every lecture must have at least 1
      if (!Array.isArray(lec.questions) || lec.questions.length < 1) {
        return res.status(400).json({ message: `Lecture ${i + 1}: At least one quiz question is required.` });
      }
      for (let qIdx = 0; qIdx < lec.questions.length; qIdx++) {
        const q = lec.questions[qIdx];
        if (!q.questionText || !q.questionText.trim()) {
          return res.status(400).json({ message: `Lecture ${i + 1}, Question ${qIdx + 1}: question text is required.` });
        }
        if (!Array.isArray(q.options) || q.options.length < 2 || q.options.length > 4) {
          return res.status(400).json({ message: `Lecture ${i + 1}, Question ${qIdx + 1}: must have between 2 and 4 options.` });
        }
        for (let optIdx = 0; optIdx < q.options.length; optIdx++) {
          if (!q.options[optIdx] || q.options[optIdx].trim().length === 0) {
            return res.status(400).json({ message: `Lecture ${i + 1}, Question ${qIdx + 1}, Option ${optIdx + 1}: option text cannot be empty.` });
          }
        }
        if (
          typeof q.correctOptionIndex !== 'number' ||
          q.correctOptionIndex < 0 ||
          q.correctOptionIndex >= q.options.length
        ) {
          return res.status(400).json({ message: `Lecture ${i + 1}, Question ${qIdx + 1}: invalid correctOptionIndex.` });
        }
      }

      processedLectures.push({
        title: lec.title.trim(),
        videoUrl: videoId,
        order: lec.order !== undefined ? lec.order : i,
        durationSeconds: lec.durationSeconds || 0,
        questions: lec.questions.map((q) => ({
          questionText: q.questionText.trim(),
          options: q.options.map((o) => o.trim()),
          correctOptionIndex: q.correctOptionIndex,
        })),
        totalObtainableScore: lec.questions.length,
      });
    }

    const course = new Course({
      title: title.trim(),
      description: description.trim(),
      lectures: processedLectures,
      createdBy: req.user.id,
    });

    await course.save();

    return res.status(201).json(course);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: 'Server error creating course.' });
  }
});

// ─── GET /api/courses/enrolled — user's enrolled courses ────────────────────
// NOTE: This route MUST come before GET /api/courses/:id to avoid "enrolled"
// being parsed as a MongoDB ObjectId.
router.get('/enrolled', verifyToken, async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select('role');
    const isAdmin = user?.role === 'admin';

    const enrollments = await Enrollment.find({ user: req.user.id }).populate({
      path: 'course',
      select: 'title description lectures isArchived',
    });

    const result = enrollments
      .filter((enr) => enr.course != null)
      .map((enr) => {
      const course = enr.course;
      // Build a completion map: lectureId.toString() -> completed
      const completionMap = {};
      enr.lectures.forEach((l) => {
        completionMap[l.lectureId.toString()] = l.completed;
      });

      // Attach completion to each lecture
      const lecturesWithCompletion = course
        ? course.lectures.map((lec) => ({
          _id: lec._id,
          title: lec.title,
          videoUrl: lec.videoUrl,
          order: lec.order,
          completed: completionMap[lec._id.toString()] || false,
        }))
        : [];

      const totalLectures = lecturesWithCompletion.length;
      const completedLectures = lecturesWithCompletion.filter((l) => l.completed).length;
      const isCompleted = totalLectures > 0 && completedLectures === totalLectures;

      return {
        enrollmentId: enr._id,
        enrolledAt: enr.enrolledAt,
        completedAt: isCompleted ? enr.completedAt : null,
        course: course
          ? {
            _id: course._id,
            title: course.title,
            description: course.description,
            isArchived: course.isArchived || false,
            lectures: lecturesWithCompletion,
          }
          : null,
        progress: { completed: completedLectures, total: totalLectures },
      };
    });

    return res.json(result);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: 'Server error fetching enrollments.' });
  }
});

// ─── GET /api/courses — list all courses ────────────────────────────────────
router.get('/', verifyToken, async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select('role');
    const filter = user?.role === 'admin' ? {} : { isArchived: { $ne: true } };

    const courses = await Course.find(filter)
      .select('_id title description lectures createdBy isArchived')
      .populate({ path: 'createdBy', select: 'name' });

    const result = courses.map((c) => ({
      _id: c._id,
      title: c.title,
      description: c.description,
      lectureCount: c.lectures.length,
      createdBy: c.createdBy,
      isArchived: c.isArchived || false,
    }));

    return res.json(result);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: 'Server error fetching courses.' });
  }
});

// ─── GET /api/courses/admin-stats — Admin only: platform counts ───────────────
router.get('/admin-stats', verifyToken, requireAdmin, async (req, res) => {
  try {
    const [totalCourses, totalStudents] = await Promise.all([
      Course.countDocuments(),
      User.countDocuments({ role: 'student' }),
    ]);
    return res.json({ totalCourses, totalStudents });
  } catch (err) {
    console.error('Error fetching admin stats:', err);
    return res.status(500).json({ message: 'Server error fetching admin stats.' });
  }
});

// ─── GET /api/courses/:id — single course + requester's completion ───────────
router.get('/:id', verifyToken, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(404).json({ message: 'Course not found.' });
    }

    const user = await User.findById(req.user.id).select('role');
    const isAdmin = user?.role === 'admin';

    const course = await Course.findById(req.params.id).select('-__v');
    if (!course) {
      return res.status(404).json({ message: 'Course not found.' });
    }

    // Fetch the user's enrollment (if any) to merge completion data
    const enrollment = await Enrollment.findOne({
      user: req.user.id,
      course: course._id,
    });

    // If course is archived, only admins and already-enrolled students retain access
    if (!isAdmin && course.isArchived && !enrollment) {
      return res.status(404).json({ message: 'This course is archived and no longer accepting enrollments.' });
    }

    // ─── LAZY ENROLLMENT SYNC ────────────────────────────────────────────────
    // If admin added lectures to this course, auto-sync enrollment subdocuments
    if (enrollment) {
      const existingLectureIdSet = new Set(enrollment.lectures.map((l) => l.lectureId.toString()));
      let enrollmentChanged = false;

      course.lectures.forEach((lec) => {
        if (!existingLectureIdSet.has(lec._id.toString())) {
          enrollment.lectures.push({
            lectureId: lec._id,
            videoWatched: false,
            quizScore: 0,
            totalScore: lec.totalObtainableScore || (lec.questions ? lec.questions.length : 0),
            quizPassed: false,
            questionScores: [],
            completed: false,
            completedAt: null,
          });
          enrollmentChanged = true;
        }
      });

      // If new lecture was appended, course is no longer 100% complete
      if (enrollmentChanged) {
        enrollment.completedAt = null;
        await enrollment.save();
      }
    }

    const completionMap = {};
    if (enrollment) {
      enrollment.lectures.forEach((l) => {
        completionMap[l.lectureId.toString()] = {
          completed: l.completed,
          completedAt: l.completedAt,
          videoWatched: l.videoWatched,
          quizScore: l.quizScore,
          totalScore: l.totalScore,
          quizPassed: l.quizPassed,
        };
      });
    }

    // Sanitize lectures: strip correctOptionIndex for students so they cannot cheat.
    // If requester is an admin, retain correctOptionIndex so the admin CourseForm can edit/save.
    const sanitizedLectures = course.lectures.map((lec) => {
      const comp = completionMap[lec._id.toString()] || {
        completed: false,
        completedAt: null,
        videoWatched: false,
        quizScore: 0,
        totalScore: lec.totalObtainableScore || lec.questions.length,
        quizPassed: false,
      };

      const publicQuestions = (lec.questions || []).map((q) => {
        const qObj = {
          _id: q._id,
          questionText: q.questionText,
          options: q.options,
        };
        if (isAdmin) {
          qObj.correctOptionIndex = q.correctOptionIndex;
        }
        return qObj;
      });

      return {
        _id: lec._id,
        title: lec.title,
        videoUrl: lec.videoUrl,
        order: lec.order,
        durationSeconds: lec.durationSeconds,
        totalObtainableScore: lec.totalObtainableScore || lec.questions.length,
        questions: publicQuestions,
        completed: comp.completed,
        completedAt: comp.completedAt,
        videoWatched: comp.videoWatched || false,
        quizScore: comp.quizScore || 0,
        quizPassed: comp.quizPassed || false,
      };
    });

    return res.json({
      _id: course._id,
      title: course.title,
      description: course.description,
      createdBy: course.createdBy,
      createdAt: course.createdAt,
      lectures: sanitizedLectures,
      enrolled: !!enrollment,
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: 'Server error fetching course.' });
  }
});

// ─── PUT /api/courses/:id — Admin only: update course ─────────────────────────
router.put('/:id', verifyToken, requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(404).json({ message: 'Course not found.' });
    }

    const course = await Course.findById(id);
    if (!course) {
      return res.status(404).json({ message: 'Course not found.' });
    }

    const { title, description, lectures } = req.body;
    if (!title || !title.trim()) return res.status(400).json({ message: 'Course title is required.' });
    if (!description || !description.trim()) return res.status(400).json({ message: 'Course description is required.' });
    if (!Array.isArray(lectures) || lectures.length === 0) return res.status(400).json({ message: 'At least one lecture is required.' });

    // Map existing lectures for quick lookup
    const existingLectureMap = new Map();
    course.lectures.forEach((l) => existingLectureMap.set(l._id.toString(), l));

    const processedLectures = [];
    const changedVideoLectureIds = [];

    for (let i = 0; i < lectures.length; i++) {
      const lec = lectures[i];
      if (!lec.title || !lec.title.trim()) return res.status(400).json({ message: `Lecture ${i + 1}: title is required.` });
      if (!lec.videoUrl) return res.status(400).json({ message: `Lecture ${i + 1}: videoUrl is required.` });

      const videoId = extractYouTubeId(lec.videoUrl);
      if (!videoId) return res.status(400).json({ message: `Lecture ${i + 1}: invalid YouTube URL or ID.` });

      const existingLec = lec._id ? existingLectureMap.get(lec._id.toString()) : null;

      // Track if video changed on existing lecture to reset watch status for incomplete students
      if (existingLec && existingLec.videoUrl !== videoId) {
        changedVideoLectureIds.push(existingLec._id);
      }

      // Enforce Quiz Rules for existing lectures:
      // Questions and options counts cannot be modified; text and answers can be updated.
      if (existingLec) {
        if (!Array.isArray(lec.questions) || lec.questions.length !== existingLec.questions.length) {
          return res.status(400).json({ message: `Lecture ${i + 1}: Question count on existing lectures cannot be changed.` });
        }
      } else {
        if (!Array.isArray(lec.questions) || lec.questions.length < 1) {
          return res.status(400).json({ message: `Lecture ${i + 1}: At least one quiz question is required.` });
        }
      }

      const processedQuestions = [];
      for (let qIdx = 0; qIdx < lec.questions.length; qIdx++) {
        const q = lec.questions[qIdx];
        if (!q.questionText || !q.questionText.trim()) return res.status(400).json({ message: `Lecture ${i + 1}, Question ${qIdx + 1}: text required.` });
        if (!Array.isArray(q.options) || q.options.length < 2 || q.options.length > 4) {
          return res.status(400).json({ message: `Lecture ${i + 1}, Question ${qIdx + 1}: must have 2–4 options.` });
        }

        // Find existing question if this is an existing lecture to preserve answer if omitted
        const existingQ = existingLec && q._id ? existingLec.questions.id(q._id) : null;
        let correctIdx = q.correctOptionIndex;
        if (typeof correctIdx !== 'number' && existingQ && typeof existingQ.correctOptionIndex === 'number') {
          correctIdx = existingQ.correctOptionIndex;
        }
        if (typeof correctIdx !== 'number' || correctIdx < 0 || correctIdx >= q.options.length) {
          correctIdx = 0;
        }

        const qObj = {
          questionText: q.questionText.trim(),
          options: q.options.map((o) => o.trim()),
          correctOptionIndex: correctIdx,
        };
        // Preserve question _id if existing
        if (q._id && mongoose.Types.ObjectId.isValid(q._id)) {
          qObj._id = q._id;
        }
        processedQuestions.push(qObj);
      }

      const lecObj = {
        title: lec.title.trim(),
        videoUrl: videoId,
        order: i, // Guaranteed sequential 0, 1, 2...
        durationSeconds: lec.durationSeconds || existingLec?.durationSeconds || 0,
        questions: processedQuestions,
        totalObtainableScore: processedQuestions.length,
      };

      // Preserve lecture _id if existing
      if (existingLec) {
        lecObj._id = existingLec._id;
      }

      processedLectures.push(lecObj);
    }

    course.title = title.trim();
    course.description = description.trim();
    course.lectures = processedLectures;

    // Must call course.save() to trigger pre-save hook and sorting
    await course.save();

    // 1. Detect newly added lectures and sync them to all existing student enrollments
    const newLectures = course.lectures.filter((l) => !existingLectureMap.has(l._id.toString()));
    if (newLectures.length > 0) {
      for (const newLec of newLectures) {
        await Enrollment.updateMany(
          { course: course._id, 'lectures.lectureId': { $ne: newLec._id } },
          {
            $push: {
              lectures: {
                lectureId: newLec._id,
                videoWatched: false,
                quizScore: 0,
                totalScore: newLec.totalObtainableScore || (newLec.questions ? newLec.questions.length : 0),
                quizPassed: false,
                questionScores: [],
                completed: false,
                completedAt: null,
              },
            },
          }
        );
      }

      // Because the course now has new uncompleted lectures, reset completedAt for all enrolled students
      await Enrollment.updateMany(
        { course: course._id },
        { $set: { completedAt: null } }
      );
    }

    // 2. If any lecture's video changed, reset videoWatched for students who haven't completed it
    if (changedVideoLectureIds.length > 0) {
      await Enrollment.updateMany(
        { course: course._id, 'lectures.lectureId': { $in: changedVideoLectureIds }, 'lectures.completed': false },
        { $set: { 'lectures.$[elem].videoWatched': false } },
        { arrayFilters: [{ 'elem.lectureId': { $in: changedVideoLectureIds }, 'elem.completed': false }] }
      );
    }

    // 3. Purge obsolete telemetry if an existing lecture's video URL changed
    if (changedVideoLectureIds.length > 0) {
      await LectureTelemetry.deleteMany({
        course: course._id,
        lectureId: { $in: changedVideoLectureIds },
      });
    }

    // 4. Cascade delete telemetry for any lectures removed from the course curriculum
    const incomingLectureIds = new Set(
      processedLectures.filter((l) => l._id).map((l) => l._id.toString())
    );
    const removedLectureIds = Array.from(existingLectureMap.keys()).filter(
      (id) => !incomingLectureIds.has(id)
    );
    if (removedLectureIds.length > 0) {
      await LectureTelemetry.deleteMany({
        course: course._id,
        lectureId: { $in: removedLectureIds },
      });
    }

    return res.json(course);
  } catch (err) {
    console.error('Error updating course:', err);
    return res.status(500).json({ message: 'Server error updating course.' });
  }
});

// ─── PATCH /api/courses/:id/archive — Admin only: toggle archive state ─────────
router.patch('/:id/archive', verifyToken, requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) return res.status(404).json({ message: 'Course not found.' });

    const course = await Course.findById(id);
    if (!course) return res.status(404).json({ message: 'Course not found.' });

    course.isArchived = !course.isArchived;
    await course.save();

    return res.json({ _id: course._id, isArchived: course.isArchived, message: course.isArchived ? 'Course archived.' : 'Course restored.' });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: 'Server error toggling archive status.' });
  }
});

// ─── DELETE /api/courses/:id — Admin only: cascade delete course ──────────────
router.delete('/:id', verifyToken, requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) return res.status(404).json({ message: 'Course not found.' });

    const course = await Course.findById(id);
    if (!course) return res.status(404).json({ message: 'Course not found.' });

    await Course.findByIdAndDelete(id);
    // Cascade delete enrollments and telemetry to prevent orphan records
    await Enrollment.deleteMany({ course: id });
    await LectureTelemetry.deleteMany({ course: id });

    return res.json({ message: `Course "${course.title}" and all associated student enrollments deleted.` });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: 'Server error deleting course.' });
  }
});

// ─── POST /api/courses/:courseId/enroll ─────────────────────────────────────
router.post('/:courseId/enroll', verifyToken, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.courseId)) {
      return res.status(404).json({ message: 'Course not found.' });
    }

    const course = await Course.findById(req.params.courseId);
    if (!course) {
      return res.status(404).json({ message: 'Course not found.' });
    }
    if (course.isArchived) {
      return res.status(400).json({ message: 'This course is archived and no longer accepting enrollments.' });
    }

    // Idempotent: return 200 if already enrolled
    const existing = await Enrollment.findOne({ user: req.user.id, course: course._id });
    if (existing) {
      return res.status(200).json({ message: 'Already enrolled.', enrollment: existing });
    }

    // Initialize lecture progress from course.lectures
    const lectureProgress = course.lectures.map((lec) => ({
      lectureId: lec._id,
      completed: false,
      completedAt: null,
      videoWatched: false,
      quizScore: 0,
      totalScore: lec.totalObtainableScore || lec.questions.length,
      quizPassed: false,
      questionScores: [],
    }));

    const enrollment = new Enrollment({
      user: req.user.id,
      course: course._id,
      lectures: lectureProgress,
    });

    await enrollment.save();

    return res.status(201).json({ message: 'Enrolled successfully.', enrollment });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: 'Server error during enrollment.' });
  }
});

// ─── POST /api/courses/:courseId/lectures/:lectureId/complete ────────────────
router.post('/:courseId/lectures/:lectureId/complete', verifyToken, async (req, res) => {
  try {
    const { courseId, lectureId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(courseId) || !mongoose.Types.ObjectId.isValid(lectureId)) {
      return res.status(404).json({ message: 'Course or lecture not found.' });
    }

    // Verify the course and the lecture both exist
    const course = await Course.findById(courseId);
    if (!course) {
      return res.status(404).json({ message: 'Course not found.' });
    }

    const lectureExists = course.lectures.some((l) => l._id.toString() === lectureId);
    if (!lectureExists) {
      return res.status(404).json({ message: 'Lecture not found in this course.' });
    }

    // Load the user's enrollment
    const enrollment = await Enrollment.findOne({ user: req.user.id, course: courseId });
    if (!enrollment) {
      return res.status(404).json({ message: 'You are not enrolled in this course.' });
    }

    // Find the lecture subdoc in the enrollment
    const lecSubdoc = enrollment.lectures.find((l) => l.lectureId.toString() === lectureId);
    if (!lecSubdoc) {
      return res.status(404).json({ message: 'Lecture progress record not found.' });
    }

    // Idempotent — mark complete only if not already done
    if (!lecSubdoc.completed) {
      lecSubdoc.completed = true;
      lecSubdoc.completedAt = new Date();
    }

    // Check if ALL lectures are now complete — set course completedAt if so
    const allDone = enrollment.lectures.every((l) => l.completed);
    if (allDone && !enrollment.completedAt) {
      enrollment.completedAt = new Date();
    }

    await enrollment.save();

    const completedCount = enrollment.lectures.filter((l) => l.completed).length;
    const total = enrollment.lectures.length;

    return res.json({ completed: completedCount, total });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: 'Server error marking lecture complete.' });
  }
});

// ─── POST /api/courses/:courseId/lectures/:lectureId/video-watched ────────────
router.post('/:courseId/lectures/:lectureId/video-watched', verifyToken, async (req, res) => {
  try {
    const { courseId, lectureId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(courseId) || !mongoose.Types.ObjectId.isValid(lectureId)) {
      return res.status(404).json({ message: 'Course or lecture not found.' });
    }

    const course = await Course.findById(courseId);
    if (!course) {
      return res.status(404).json({ message: 'Course not found.' });
    }

    const lectureExists = course.lectures.some((l) => l._id.toString() === lectureId);
    if (!lectureExists) {
      return res.status(404).json({ message: 'Lecture not found in this course.' });
    }

    const enrollment = await Enrollment.findOne({ user: req.user.id, course: courseId });
    if (!enrollment) {
      return res.status(404).json({ message: 'You are not enrolled in this course.' });
    }

    const lecSubdoc = enrollment.lectures.find((l) => l.lectureId.toString() === lectureId);
    if (!lecSubdoc) {
      return res.status(404).json({ message: 'Lecture progress record not found.' });
    }

    lecSubdoc.videoWatched = true;
    await enrollment.save();

    return res.status(200).json({ message: 'Video marked as watched.', videoWatched: true });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: 'Server error marking video as watched.' });
  }
});

// ─── POST /api/courses/:courseId/lectures/:lectureId/quiz/answer ──────────────
router.post('/:courseId/lectures/:lectureId/quiz/answer', verifyToken, async (req, res) => {
  try {
    const { courseId, lectureId } = req.params;
    const { questionId, selectedOptionIndex } = req.body;

    if (!mongoose.Types.ObjectId.isValid(courseId) || !mongoose.Types.ObjectId.isValid(lectureId)) {
      return res.status(404).json({ message: 'Course or lecture not found.' });
    }

    const course = await Course.findById(courseId);
    if (!course) {
      return res.status(404).json({ message: 'Course not found.' });
    }

    // Use Mongoose subdocument .id() helper to locate the lecture then the question
    const targetLecture = course.lectures.id(lectureId);
    if (!targetLecture) {
      return res.status(404).json({ message: 'Lecture not found in this course.' });
    }

    const question = targetLecture.questions.id(questionId);
    if (!question) {
      return res.status(404).json({ message: 'Question not found in this lecture.' });
    }

    const enrollment = await Enrollment.findOne({ user: req.user.id, course: courseId });
    if (!enrollment) {
      return res.status(404).json({ message: 'You are not enrolled in this course.' });
    }

    const lecSubdoc = enrollment.lectures.find((l) => l.lectureId.toString() === lectureId);
    if (!lecSubdoc) {
      return res.status(404).json({ message: 'Lecture progress record not found.' });
    }

    if (!lecSubdoc.videoWatched) {
      return res.status(403).json({ message: 'Quiz locked: lecture video must be watched first.' });
    }

    // Server-side grading — correctOptionIndex never leaves the server
    const isCorrect =
      typeof selectedOptionIndex === 'number' && selectedOptionIndex === question.correctOptionIndex;
    const score = isCorrect ? 1 : 0;

    // Upsert: update existing record for this question, or push a new one
    const existing = lecSubdoc.questionScores.find(
      (qs) => qs.questionId.toString() === questionId.toString()
    );
    if (existing) {
      existing.selectedOption = selectedOptionIndex;
      existing.isCorrect = isCorrect;
      existing.score = score;
    } else {
      lecSubdoc.questionScores.push({
        questionId: question._id,
        selectedOption: selectedOptionIndex,
        isCorrect,
        score,
      });
    }

    await enrollment.save();

    return res.status(200).json({
      questionId: question._id,
      isCorrect,
      correctOptionIndex: question.correctOptionIndex,
      score,
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: 'Server error grading quiz answer.' });
  }
});

// ─── POST /api/courses/:courseId/lectures/:lectureId/quiz/finalize ────────────
router.post('/:courseId/lectures/:lectureId/quiz/finalize', verifyToken, async (req, res) => {
  try {
    const { courseId, lectureId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(courseId) || !mongoose.Types.ObjectId.isValid(lectureId)) {
      return res.status(404).json({ message: 'Course or lecture not found.' });
    }

    const course = await Course.findById(courseId);
    if (!course) {
      return res.status(404).json({ message: 'Course not found.' });
    }

    const targetLecture = course.lectures.id(lectureId);
    if (!targetLecture) {
      return res.status(404).json({ message: 'Lecture not found in this course.' });
    }

    const enrollment = await Enrollment.findOne({ user: req.user.id, course: courseId });
    if (!enrollment) {
      return res.status(404).json({ message: 'You are not enrolled in this course.' });
    }

    const lecSubdoc = enrollment.lectures.find((l) => l.lectureId.toString() === lectureId);
    if (!lecSubdoc) {
      return res.status(404).json({ message: 'Lecture progress record not found.' });
    }

    if (!lecSubdoc.videoWatched) {
      return res.status(403).json({ message: 'Quiz locked: lecture video must be watched first.' });
    }

    // Calculate score from recorded question attempts
    const currentScore = lecSubdoc.questionScores.reduce((acc, q) => acc + (q.score || 0), 0);
    const maxScore = targetLecture.questions.length;
    const passed = maxScore > 0 ? currentScore / maxScore >= 0.5 : true;

    lecSubdoc.quizScore = currentScore;
    lecSubdoc.totalScore = maxScore;
    lecSubdoc.quizPassed = passed;

    if (passed) {
      lecSubdoc.completed = true;
      lecSubdoc.completedAt = new Date();

      // Check if the entire course is now complete
      const allDone = enrollment.lectures.every((l) => l.completed);
      if (allDone && !enrollment.completedAt) {
        enrollment.completedAt = new Date();
      }
    } else {
      // Hard reset — forces full rewatch before next attempt
      lecSubdoc.completed = false;
      lecSubdoc.videoWatched = false;
      lecSubdoc.quizScore = 0;
      lecSubdoc.quizPassed = false;
      lecSubdoc.questionScores = [];
    }

    await enrollment.save();

    return res.status(200).json({
      passed,
      quizScore: currentScore,
      totalScore: maxScore,
      percentage: maxScore > 0 ? Math.round((currentScore / maxScore) * 100) : 0,
      completed: lecSubdoc.completed,
      courseCompleted: !!enrollment.completedAt,
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: 'Server error finalizing quiz.' });
  }
});

module.exports = router;
