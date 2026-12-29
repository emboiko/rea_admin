import mongoose from 'mongoose';

const assessmentSchema = new mongoose.Schema(
  {
    householdId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Household',
      required: true,
    },
    year: { type: Number, required: true },
    kind: { type: String, enum: ['annual'], required: true, default: 'annual' },
    description: { type: String, required: true },
    amountCents: { type: Number, required: true },
    status: {
      type: String,
      enum: ['open', 'paid', 'void'],
      required: true,
      default: 'open',
    },
    createdByUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    // Set only on charges made by the annual run, so undoing a run leaves hand-entered charges alone.
    generatedAt: { type: Date },
    voidedAt: { type: Date },
    voidedByUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    voidReason: { type: String, default: '' },
  },
  { timestamps: true },
);

// One live charge per house, year and kind. Voided charges stay as history and do not block a corrected one.
assessmentSchema.index(
  { householdId: 1, year: 1, kind: 1 },
  {
    name: 'live_charge_unique',
    unique: true,
    partialFilterExpression: { status: { $in: ['open', 'paid'] } },
  },
);

export const Assessment =
  mongoose.models.Assessment || mongoose.model('Assessment', assessmentSchema);
