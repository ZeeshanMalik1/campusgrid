import mongoose from 'mongoose';

const StudentTimetableSchema = new mongoose.Schema(
  {
    student: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    studentName: {
      type: String,
      default: 'Guest Student',
    },
    studentEmail: {
      type: String,
      default: '',
    },
    rollNo: {
      type: String,
      default: '',
    },
    originalFileName: {
      type: String,
      default: 'timetable.csv',
    },
    entries: [
      {
        courseCode: { type: String, required: true },
        courseTitle: { type: String, default: '' },
        roomNumber: { type: String, required: true },
        day: { type: String, required: true },
        startTime: { type: String, required: true },
        endTime: { type: String, required: true },
        teacherName: { type: String, default: '' },
      },
    ],
    conflicts: [
      {
        type: { type: String },
        day: { type: String },
        severity: { type: String, default: 'high' },
        message: { type: String },
        a: { type: Object },
        b: { type: Object },
      },
    ],
    uploadedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
  }
);

export const StudentTimetable = mongoose.models.StudentTimetable || mongoose.model('StudentTimetable', StudentTimetableSchema);
export default StudentTimetable;
