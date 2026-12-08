const mongoose = require('mongoose');

/** How long per-message records are kept (no message content is ever stored). */
const RETENTION_DAYS = Math.max(7, Number(process.env.MESSAGE_LOG_RETENTION_DAYS) || 30);
const RETENTION_MS = RETENTION_DAYS * 24 * 60 * 60 * 1000;

/**
 * Every message we moved, both directions. Used for dedup (WhatsApp re-delivers on reconnect),
 * receipt → GHL status mapping (waMessageId ↔ ghlMessageId), echo suppression (our own sends
 * arrive back as fromMe), and the analytics counts. Auto-expires after RETENTION_DAYS (default 30).
 */
const MessageLogSchema = new mongoose.Schema(
  {
    locationId: { type: String, required: true, index: true },
    companyId: { type: String, index: true },
    // Empty only for a send that failed before a number was picked (no number connected, no plan…).
    sessionId: { type: String, index: true },
    direction: { type: String, enum: ['inbound', 'outbound'], required: true },
    // ghl = agent sent from the CRM, workflow = workflow action, phone = typed on the phone,
    // contact = the customer wrote to us, auto = auto-reply / keyword rule / opt-out confirmation.
    source: { type: String, enum: ['ghl', 'workflow', 'phone', 'contact', 'auto'], required: true },
    isGroup: { type: Boolean, default: false },
    // Set by the rules feature when an inbound matched a keyword rule.
    keyword: { type: String },
    waJid: { type: String },
    waMessageId: { type: String },
    ghlMessageId: { type: String, index: true },
    ghlContactId: { type: String },
    kind: { type: String, default: 'text' }, // text | image | video | audio | document | sticker | location | contact | reaction | other
    // Never message content (that lives in the CRM). Only system lines, e.g. "Missed WhatsApp call".
    preview: { type: String, default: '' },
    status: { type: String, enum: ['pending', 'sent', 'delivered', 'read', 'failed'], default: 'sent' },
    error: { type: String, default: '' },
    // feature: routing — which rule picked the sending number (outbound only):
    // explicit | override | tag | assigned_user | sender | last_used | default | recent | group
    routedBy: { type: String },
    expiresAt: { type: Date, default: () => new Date(Date.now() + RETENTION_MS), index: { expires: 0 } },
  },
  { collection: 'message_logs', timestamps: { createdAt: true, updatedAt: true } },
);

MessageLogSchema.index({ sessionId: 1, waMessageId: 1 }, { unique: true, partialFilterExpression: { waMessageId: { $type: 'string' } } });
MessageLogSchema.index({ locationId: 1, createdAt: -1 });
MessageLogSchema.index({ companyId: 1, createdAt: -1 });

const MessageLog = mongoose.model('MessageLog', MessageLogSchema);

/**
 * Records written under an older, longer retention keep their original expiresAt — pull them in
 * to createdAt + RETENTION_DAYS. Idempotent and cheap (expiresAt is indexed); run once at boot.
 */
MessageLog.applyRetention = async () => {
  const r = await MessageLog.updateMany({ expiresAt: { $gt: new Date(Date.now() + RETENTION_MS) } }, [
    { $set: { expiresAt: { $min: ['$expiresAt', { $add: ['$createdAt', RETENTION_MS] }] } } },
  ]);
  return r.modifiedCount || 0;
};

MessageLog.RETENTION_DAYS = RETENTION_DAYS;

module.exports = MessageLog;
