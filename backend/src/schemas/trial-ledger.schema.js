const mongoose = require('mongoose');

/**
 * Abuse-proof record of free-trial use, one row per sub-account. The trial is per AGENCY:
 * the first row for a companyId starts the window, later sub-accounts share it.
 * NEVER deleted (not on uninstall) — so uninstall/reinstall can't get a fresh trial.
 */
const TrialLedgerSchema = new mongoose.Schema(
  {
    locationId: { type: String, required: true, unique: true, index: true },
    companyId: { type: String, index: true },
    firstTrialStartedAt: { type: Date, default: Date.now },
    trialEndsAt: { type: Date },
    planId: { type: String },
  },
  { collection: 'trial_ledger', timestamps: true },
);

module.exports = mongoose.model('TrialLedger', TrialLedgerSchema);
