import mongoose from 'mongoose';

const submissionSchema = new mongoose.Schema(
  {
    assignment: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Assignment',
      required: true,
    },
    student: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    handedInAt: { type: Date, default: null },
    answer: { type: String, trim: true, maxlength: 5000, default: '' },
    score: { type: Number, min: 0, max: 100, default: null },
    feedback: { type: String, trim: true, maxlength: 1000, default: '' },
  },
  { timestamps: true },
);

submissionSchema.index({ assignment: 1, student: 1 }, { unique: true });
submissionSchema.index({ student: 1 });

export const Submission =
  mongoose.models.Submission || mongoose.model('Submission', submissionSchema);
