import mongoose from "mongoose";

const markSchema = new mongoose.Schema(
  {
    student: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    status: {
      type: String,
      required: true,
      enum: ["present", "late", "absent"],
    },
  },
  { _id: false },
);

const registerSchema = new mongoose.Schema(
  {
    class: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Class",
      required: true,
    },
    day: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    takenBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    marks: { type: [markSchema], default: [] },
  },
  { timestamps: true },
);

registerSchema.index({ class: 1, day: 1 }, { unique: true });

export const Register =
  mongoose.models.Register || mongoose.model("Register", registerSchema);
