import mongoose from "mongoose";

const assignmentSchema = new mongoose.Schema(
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
    title: { type: String, required: true, trim: true, maxlength: 120 },
    details: { type: String, trim: true, maxlength: 2000, default: "" },
    due: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    outOf: { type: Number, required: true, min: 1, max: 100, default: 100 },
  },
  { timestamps: true },
);

assignmentSchema.index({ class: 1, due: -1 });
assignmentSchema.index({ teacher: 1, due: -1 });

export const Assignment =
  mongoose.models.Assignment || mongoose.model("Assignment", assignmentSchema);
