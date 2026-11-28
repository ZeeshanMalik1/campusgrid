import mongoose from 'mongoose';

const RoomSchema = new mongoose.Schema(
  {
    number: {
      type: String,
      required: [true, 'Room number is required'],
      unique: true,
      trim: true,
      uppercase: true,
    },
    type: {
      type: String,
      enum: ['Lecture Hall', 'Lab', 'Seminar', 'Studio', 'Combined', 'Online'],
      default: 'Lecture Hall',
    },
    capacity: {
      type: Number,
      default: 60,
    },
    building: {
      type: String,
      default: '',
    },
    buildingCode: {
      type: String,
      default: '',
    },
    floor: {
      type: Number,
      default: 1,
    },
    projector: {
      type: Boolean,
      default: true,
    },
    computers: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  }
);

export const Room = mongoose.models.Room || mongoose.model('Room', RoomSchema);
export default Room;
