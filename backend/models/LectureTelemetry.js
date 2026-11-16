const mongoose = require('mongoose');

const telemetryEventSchema = new mongoose.Schema(
  {
    eventType: {
      type: String,
      enum: ['focus_loss', 'rewind', 'confusion', 'drowsiness'],
      required: true,
    },
    videoTimestamp: { type: Number, required: true }, // exact playback second (e.g. 142.5)
    durationSeconds: { type: Number, default: 0 },    // duration for focus_loss
    rewindTo: { type: Number, default: null },        // seek target for rewind
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const questionResultSchema = new mongoose.Schema(
  {
    questionId: { type: mongoose.Schema.Types.ObjectId, required: true },
    isCorrect: { type: Boolean, required: true },
  },
  { _id: false }
);

const lectureTelemetrySchema = new mongoose.Schema({
  course: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Course',
    required: true,
    index: true,
  },
  lectureId: {
    type: mongoose.Schema.Types.ObjectId,
    required: true,
    index: true,
  },
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true,
  },
  videoDuration: {
    type: Number,
    required: true,
  },
  quizPassed: {
    type: Boolean,
    required: true,
  },
  quizScore: {
    type: Number,
    required: true,
  },
  totalScore: {
    type: Number,
    required: true,
  },
  questionResults: [questionResultSchema],
  events: [telemetryEventSchema],
  submittedAt: {
    type: Date,
    default: Date.now,
  },
});

// Enforce strictly 1 first-attempt record per student per lecture
lectureTelemetrySchema.index({ user: 1, lectureId: 1 }, { unique: true });

// Stage 3 Heatmap query optimization
lectureTelemetrySchema.index({ course: 1, lectureId: 1 });

module.exports = mongoose.model('LectureTelemetry', lectureTelemetrySchema);
