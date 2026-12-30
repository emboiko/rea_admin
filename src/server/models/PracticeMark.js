import mongoose from 'mongoose';

// Remembers what a practice site has already set up, so restarts do not repeat it.
const practiceMarkSchema = new mongoose.Schema(
  {
    _id: { type: String },
    email: { type: String },
    passwordHash: { type: String },
  },
  { timestamps: true },
);

export const PracticeMark =
  mongoose.models.PracticeMark || mongoose.model('PracticeMark', practiceMarkSchema);
