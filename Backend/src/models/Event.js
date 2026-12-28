import mongoose from "mongoose";

const eventSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 80 },
    day: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    time: { type: String, trim: true, maxlength: 20, default: "" },
    kind: {
      type: String,
      enum: ["event", "exam", "holiday"],
      default: "event",
    },
  },
  { timestamps: true },
);

eventSchema.index({ day: 1 });

export const Event =
  mongoose.models.Event || mongoose.model("Event", eventSchema);
