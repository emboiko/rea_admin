import mongoose from 'mongoose';
import { SUGGESTION_STATUSES } from '@/shared/suggestions';

const answerSchema = new mongoose.Schema(
  {
    _id: false,
    at: { type: Date, required: true },
    status: { type: String, enum: SUGGESTION_STATUSES, required: true },
    note: { type: String, default: '' },
    byEmail: { type: String, required: true },
  },
);

const suggestionSchema = new mongoose.Schema(
  {
    text: { type: String, required: true },
    fromName: { type: String, required: true },
    byEmail: { type: String, required: true },
    status: { type: String, enum: SUGGESTION_STATUSES, required: true, default: 'open' },
    // Every answer is kept, so a changed mind is visible later.
    answers: { type: [answerSchema], default: [] },
  },
  { timestamps: true },
);

export const Suggestion =
  mongoose.models.Suggestion || mongoose.model('Suggestion', suggestionSchema);
