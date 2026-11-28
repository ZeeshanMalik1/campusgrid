import mongoose from 'mongoose';

const TimetableEntrySchema = new mongoose.Schema(
  {
    course: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Course',
      default: null,
    },
    courseCode: {
      type: String,
      required: true,
      trim: true,
    },
    courseTitle: {
      type: String,
      default: '',
    },
    teacher: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    teacherName: {
      type: String,
      required: true,
      trim: true,
    },
    teacherEmail: {
      type: String,
      default: '',
      trim: true,
    },
    room: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Room',
      default: null,
    },
    roomNumber: {
      type: String,
      required: true,
      trim: true,
    },
    day: {
      type: String,
      enum: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
      required: true,
    },
    startTime: {
      type: String,
      required: true,
      trim: true,
    },
    endTime: {
      type: String,
      required: true,
      trim: true,
    },
    section: {
      type: String,
      required: true,
      trim: true,
    },
    sessionType: {
      type: String,
      enum: ['Theory', 'Practical', 'Combined'],
      default: 'Theory',
    },
    isPublished: {
      type: Boolean,
      default: true,
    },
    status: {
      type: String,
      enum: ['scheduled', 'started', 'taken', 'not-held', 'needs-staff'],
      default: 'scheduled',
    },
    leaveReason: {
      type: String,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

export const TimetableEntry = mongoose.models.TimetableEntry || mongoose.model('TimetableEntry', TimetableEntrySchema);
export default TimetableEntry;
