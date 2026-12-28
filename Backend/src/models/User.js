import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';

const BCRYPT_HASH = /^\$2[aby]\$\d{2}\$/;

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    password: { type: String, required: true, select: false },
    role: {
      type: String,
      required: true,
      enum: ['admin', 'teacher', 'student'],
    },
    portrait: { type: Number, default: 0 },
    subject: { type: String, trim: true },
    class: { type: mongoose.Schema.Types.ObjectId, ref: 'Class' },
    seat: { type: Number, min: 0, max: 23, default: null },
    guardian: {
      name: { type: String, trim: true, maxlength: 80 },
      phone: { type: String, trim: true, maxlength: 30 },
    },
  },
  { timestamps: true },
);

userSchema.index({ role: 1, class: 1, name: 1 });

userSchema.pre('save', async function hashPassword() {
  if (!this.isModified('password') || BCRYPT_HASH.test(this.password)) return;
  this.password = await bcrypt.hash(this.password, 10);
});

userSchema.methods.checkPassword = function checkPassword(plain) {
  return bcrypt.compare(plain, this.password);
};

export const User = mongoose.models.User || mongoose.model('User', userSchema);
