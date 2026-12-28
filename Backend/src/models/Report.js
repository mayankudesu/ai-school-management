import mongoose from 'mongoose';

const sentenceSchema = new mongoose.Schema(
  {
    from: { type: String, required: true, trim: true, maxlength: 40 },
    text: { type: String, required: true, trim: true, maxlength: 800 },
  },
  { _id: false },
);

const reportSchema = new mongoose.Schema(
  {
    student: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    term: { type: String, required: true, trim: true },
    comment: { type: [sentenceSchema], default: [] },
    status: {
      type: String,
      enum: ['empty', 'draft', 'approved'],
      default: 'draft',
    },
    approvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    approvedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

reportSchema.index({ student: 1, term: 1 }, { unique: true });

export const Report =
  mongoose.models.Report || mongoose.model('Report', reportSchema);
