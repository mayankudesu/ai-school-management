import mongoose from "mongoose";

const classSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      maxlength: 20,
    },
    room: { type: String, trim: true, maxlength: 30, default: "" },
    homeroom: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
  },
  { timestamps: true },
);

export const Class =
  mongoose.models.Class || mongoose.model("Class", classSchema);
