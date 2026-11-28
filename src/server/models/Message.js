import mongoose from 'mongoose';

const MessageSchema = new mongoose.Schema(
  {
    from: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    fromName: {
      type: String,
      required: true,
    },
    fromRole: {
      type: String,
      required: true,
      enum: ['admin', 'teacher', 'student'],
    },
    to: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    toName: {
      type: String,
      default: null,
    },
    toEmail: {
      type: String,
      default: null,
    },
    section: {
      type: String,
      default: null,
    },
    subject: {
      type: String,
      default: '',
    },
    body: {
      type: String,
      required: [true, 'Message body is required'],
    },
    channel: {
      type: String,
      default: 'app',
    },
    status: {
      type: String,
      enum: ['queued', 'sent', 'delivered'],
      default: 'delivered',
    },
  },
  {
    timestamps: true,
  }
);

export const Message = mongoose.models.Message || mongoose.model('Message', MessageSchema);
export default Message;
