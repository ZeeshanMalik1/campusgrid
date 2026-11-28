import mongoose from 'mongoose';

const CourseSchema = new mongoose.Schema(
  {
    code: {
      type: String,
      required: [true, 'Course code is required'],
      unique: true,
      trim: true,
      uppercase: true,
    },
    title: {
      type: String,
      required: [true, 'Course title is required'],
      trim: true,
    },
    department: {
      type: String,
      trim: true,
      default: '',
    },
    credits: {
      type: Number,
      default: 3,
    },
    enrollment: {
      type: Number,
      default: 40,
    },
    requiredType: {
      type: String,
      enum: ['Lecture Hall', 'Lab', 'Seminar', 'Studio', 'Combined', 'Online'],
      default: 'Lecture Hall',
    },
    roomTypes: {
      type: [String],
      default: ['Lecture Hall'],
    },
  },
  {
    timestamps: true,
  }
);

export const Course = mongoose.models.Course || mongoose.model('Course', CourseSchema);
export default Course;
