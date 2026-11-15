const express = require('express');
const mongoose = require('mongoose');
const User = require('../models/User');
const Course = require('../models/Course');
const Enrollment = require('../models/Enrollment');
const { verifyToken, requireAdmin } = require('../middleware/auth');

const router = express.Router();

// ─── GET /api/admin/students — List all students with batched enrollments ──────
router.get('/', verifyToken, requireAdmin, async (req, res) => {
  try {
    const students = await User.find({ role: 'student' }).select('name email createdAt').lean();
    const studentIds = students.map((s) => s._id);

    const enrollments = await Enrollment.find({ user: { $in: studentIds } })
      .populate('course', 'title lectures isArchived')
      .lean();

    const enrollmentMap = {};
    enrollments.forEach((enr) => {
      if (!enr.course) return; // Ignore orphan deleted courses
      const uid = enr.user.toString();
      if (!enrollmentMap[uid]) enrollmentMap[uid] = [];

      const courseLectures = enr.course.lectures || [];
      const totalCount = courseLectures.length;
      const progressMap = {};
      (enr.lectures || []).forEach((l) => { progressMap[l.lectureId.toString()] = l; });

      const completedCount = courseLectures.filter((lec) => {
        const prog = progressMap[lec._id.toString()];
        return prog && prog.completed;
      }).length;

      const isActuallyCompleted = totalCount > 0 && completedCount === totalCount;

      enrollmentMap[uid].push({
        enrollmentId: enr._id,
        courseId: enr.course._id,
        courseTitle: enr.course.title,
        isArchived: enr.course.isArchived || false,
        completedLectures: completedCount,
        totalLectures: totalCount,
        isCompleted: isActuallyCompleted,
      });
    });

    const result = students.map((s) => ({
      _id: s._id,
      name: s.name,
      email: s.email,
      joinedAt: s.createdAt,
      courses: enrollmentMap[s._id.toString()] || [],
    }));

    return res.json(result);
  } catch (err) {
    console.error('Error fetching admin students:', err);
    return res.status(500).json({ message: 'Server error fetching students.' });
  }
});

// ─── GET /api/admin/students/:studentId — Full student audit breakdown ────────
router.get('/:studentId', verifyToken, requireAdmin, async (req, res) => {
  try {
    const { studentId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(studentId)) return res.status(404).json({ message: 'Student not found.' });

    const student = await User.findOne({ _id: studentId, role: 'student' }).select('name email createdAt');
    if (!student) return res.status(404).json({ message: 'Student not found.' });

    const enrollments = await Enrollment.find({ user: student._id })
      .populate('course', 'title lectures isArchived');

    const auditData = await Promise.all(
      enrollments
        .filter((enr) => enr.course != null)
        .map(async (enr) => {
          const course = enr.course;
          const progressMap = {};
          (enr.lectures || []).forEach((l) => { progressMap[l.lectureId.toString()] = l; });

          let enrollmentNeedsSave = false;

          const lectureAudit = (course.lectures || []).map((lec) => {
            let prog = progressMap[lec._id.toString()];
            // If newly added lecture is missing from enrollment subdocs, lazy-sync it now
            if (!prog) {
              prog = {
                lectureId: lec._id,
                videoWatched: false,
                quizScore: 0,
                totalScore: lec.totalObtainableScore || (lec.questions ? lec.questions.length : 0),
                quizPassed: false,
                questionScores: [],
                completed: false,
                completedAt: null,
                distractionCount: 0,
              };
              enr.lectures.push(prog);
              enrollmentNeedsSave = true;
            }

            return {
              lectureId: lec._id,
              title: lec.title,
              order: lec.order,
              videoWatched: prog.videoWatched || false,
              quizScore: prog.quizScore || 0,
              totalScore: prog.totalScore || (lec.questions ? lec.questions.length : 0),
              quizPassed: prog.quizPassed || false,
              completed: prog.completed || false,
              completedAt: prog.completedAt || null,
              distractionCount: prog.distractionCount || 0,
            };
          });

          // Accurate course completion check
          const allCompleted = lectureAudit.length > 0 && lectureAudit.every((l) => l.completed);

          // If the course is not completely done, clear completedAt
          if (!allCompleted && enr.completedAt) {
            enr.completedAt = null;
            enrollmentNeedsSave = true;
          } else if (allCompleted && !enr.completedAt) {
            enr.completedAt = new Date();
            enrollmentNeedsSave = true;
          }

          if (enrollmentNeedsSave) {
            enr.markModified('lectures');
            await enr.save();
          }

          return {
            courseId: course._id,
            courseTitle: course.title,
            isArchived: course.isArchived || false,
            completedAt: enr.completedAt,
            lectures: lectureAudit,
          };
        })
    );

    return res.json({ student, enrollments: auditData });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: 'Server error fetching student audit.' });
  }
});

// ─── POST /api/admin/students/:studentId/courses/:courseId/lectures/:lectureId/reset-quiz
router.post('/:studentId/courses/:courseId/lectures/:lectureId/reset-quiz', verifyToken, requireAdmin, async (req, res) => {
  try {
    const { studentId, courseId, lectureId } = req.params;
    if (![studentId, courseId, lectureId].every(mongoose.Types.ObjectId.isValid)) {
      return res.status(400).json({ message: 'Invalid ID parameters.' });
    }

    const enrollment = await Enrollment.findOne({ user: studentId, course: courseId });
    if (!enrollment) return res.status(404).json({ message: 'Student enrollment not found.' });

    let lecSubdoc = enrollment.lectures.find((l) => l.lectureId.toString() === lectureId);
    if (!lecSubdoc) {
      enrollment.lectures.push({
        lectureId,
        videoWatched: false,
        quizScore: 0,
        totalScore: 0,
        quizPassed: false,
        completed: false,
        completedAt: null,
        distractionCount: 0,
        questionScores: [],
      });
      lecSubdoc = enrollment.lectures[enrollment.lectures.length - 1];
    } else {
      // Atomic reset requiring full rewatch
      lecSubdoc.quizScore = 0;
      lecSubdoc.quizPassed = false;
      lecSubdoc.questionScores = [];
      lecSubdoc.completed = false;
      lecSubdoc.completedAt = null;
      lecSubdoc.videoWatched = false; // Forced rewatch
    }

    enrollment.completedAt = null;
    enrollment.markModified('lectures');
    await enrollment.save();

    return res.json({ message: 'Quiz reset successfully. Student must rewatch the lecture video.', lecture: lecSubdoc });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: 'Server error resetting quiz.' });
  }
});

// ─── POST /api/admin/students/:studentId/courses/:courseId/lectures/:lectureId/manual-pass
router.post('/:studentId/courses/:courseId/lectures/:lectureId/manual-pass', verifyToken, requireAdmin, async (req, res) => {
  try {
    const { studentId, courseId, lectureId } = req.params;
    if (![studentId, courseId, lectureId].every(mongoose.Types.ObjectId.isValid)) {
      return res.status(400).json({ message: 'Invalid ID parameters.' });
    }

    const course = await Course.findById(courseId);
    if (!course) return res.status(404).json({ message: 'Course not found.' });

    const targetLecture = course.lectures.id(lectureId);
    if (!targetLecture) return res.status(404).json({ message: 'Lecture not found in course.' });

    const enrollment = await Enrollment.findOne({ user: studentId, course: courseId });
    if (!enrollment) return res.status(404).json({ message: 'Student enrollment not found.' });

    const qCount = targetLecture.questions ? targetLecture.questions.length : 1;
    let lecSubdoc = enrollment.lectures.find((l) => l.lectureId.toString() === lectureId);

    if (!lecSubdoc) {
      enrollment.lectures.push({
        lectureId,
        videoWatched: true,
        quizScore: qCount,
        totalScore: qCount,
        quizPassed: true,
        completed: true,
        completedAt: new Date(),
        distractionCount: 0,
        questionScores: [],
      });
      lecSubdoc = enrollment.lectures[enrollment.lectures.length - 1];
    } else {
      lecSubdoc.completed = true;
      lecSubdoc.completedAt = new Date();
      lecSubdoc.videoWatched = true;
      lecSubdoc.quizPassed = true;
      lecSubdoc.quizScore = qCount;
      lecSubdoc.totalScore = qCount;
    }

    // Check if course is complete against all lectures in the course curriculum
    const allDone = (course.lectures || []).length > 0 &&
      course.lectures.every((cLec) => {
        const sub = enrollment.lectures.find((l) => l.lectureId.toString() === cLec._id.toString());
        return sub && sub.completed;
      });

    if (allDone) {
      if (!enrollment.completedAt) enrollment.completedAt = new Date();
    } else {
      enrollment.completedAt = null;
    }

    enrollment.markModified('lectures');
    await enrollment.save();
    return res.json({ message: 'Lecture manually marked as passed.', lecture: lecSubdoc });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: 'Server error marking lecture passed.' });
  }
});

module.exports = router;
