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
    // Short code students use to join this class (example: "8B-4921")
    joinCode: {
      type: String,
      trim: true,
      uppercase: true,
      unique: true,
      sparse: true,
    },
  },
  { timestamps: true },
);

export const Class =
  mongoose.models.Class || mongoose.model("Class", classSchema);
