import mongoose from 'mongoose';

const noticeSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 120 },
    body: { type: String, required: true, trim: true, maxlength: 2000 },
    audience: {
      type: String,
      required: true,
      enum: ['everyone', 'teachers', 'class'],
    },
    class: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Class',
      default: null,
    },
    author: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  { timestamps: true },
);

noticeSchema.index({ createdAt: -1 });

export const Notice =
  mongoose.models.Notice || mongoose.model('Notice', noticeSchema);
