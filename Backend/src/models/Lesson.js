import mongoose from "mongoose";

const lessonSchema = new mongoose.Schema(
  {
    class: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Class",
      required: true,
    },
    teacher: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    subject: { type: String, required: true, trim: true },
    room: { type: String, required: true, trim: true, maxlength: 30 },
    day: { type: Number, required: true, min: 1, max: 5 },
    period: { type: Number, required: true, min: 1, max: 6 },
  },
  { timestamps: true },
);

// Prevent double-booking a class or teacher in the same slot.
lessonSchema.index({ class: 1, day: 1, period: 1 }, { unique: true });
lessonSchema.index({ teacher: 1, day: 1, period: 1 }, { unique: true });

export const Lesson =
  mongoose.models.Lesson || mongoose.model("Lesson", lessonSchema);
