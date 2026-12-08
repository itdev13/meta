const Subscription = require('../schemas/subscription.schema');
const TrialLedger = require('../schemas/trial-ledger.schema');
const Installation = require('../schemas/installation.schema');
const CompanyLocation = require('../schemas/company-location.schema');
const AppConfig = require('../schemas/app-config.schema');

const DAY = 24 * 60 * 60 * 1000;

/**
 * Per sub-account subscription entitlement. GHL Marketplace collects the monthly fee (and the
 * agency can rebill it); we mirror the status, map planId → numberLimit, and run a one-time
 * trial per agency recorded in TrialLedger (never deleted, so reinstalling can't reset it).
 *
 * PLANS_JSON: {"<ghlPlanId>":{"name":"Starter","priceUsd":29,"numberLimit":1}, ...}
 *
 * Internal (test) accounts skip billing entirely. They're listed in MongoDB (collection `appconfigs`):
 *   { key: "internalTestingCompanyIds",  values: ["<companyId>", ...] }   every sub-account of these agencies
 *   { key: "internalTestingLocationIds", values: ["<locationId>", ...] }  single sub-accounts
 * They get an active "Internal" plan with INTERNAL_NUMBER_LIMIT numbers (default 10). Agency access rules
 * still apply. Edits take effect within 5 minutes (AppConfig cache).
 */
class SubscriptionService {
  constructor() {
    this.required = process.env.SUBSCRIPTION_REQUIRED !== 'false';
    this.trialDays = process.env.TRIAL_DAYS === undefined ? 3 : Number(process.env.TRIAL_DAYS);
    this.internalNumberLimit = Number(process.env.INTERNAL_NUMBER_LIMIT) || 10;
    this.plans = {};
    try {
      if (process.env.PLANS_JSON) this.plans = JSON.parse(process.env.PLANS_JSON);
    } catch (err) {
      console.warn(`[Subscription] PLANS_JSON parse failed: ${err.message}`);
    }
  }

  /** Is this sub-account on an internal (test) account? */
  async internalIds() {
    const [companies, locations] = await Promise.all([
      AppConfig.getValues('internalTestingCompanyIds').catch(() => []),
      AppConfig.getValues('internalTestingLocationIds').catch(() => []),
    ]);
    return { companies: new Set(companies), locations: new Set(locations) };
  }

  async isInternal(locationId) {
    if (!locationId) return false;
    const { companies, locations } = await this.internalIds();
    if (locations.has(locationId)) return true;
    if (!companies.size) return false;
    const inst = await Installation.findOne({ locationId }).select('companyId').lean();
    if (inst?.companyId && companies.has(inst.companyId)) return true;
    return !!(await CompanyLocation.exists({ companyId: { $in: [...companies] }, locationIds: locationId }));
  }

  /** Which of these sub-accounts are internal (one query each, for the agency dashboard). */
  async internalSet(locationIds) {
    const ids = await this.internalIds();
    const out = new Set(locationIds.filter((id) => ids.locations.has(id)));
    if (!ids.companies.size) return out;
    const companies = [...ids.companies];
    const [insts, maps] = await Promise.all([
      Installation.find({ locationId: { $in: locationIds }, companyId: { $in: companies } }).select('locationId').lean(),
      CompanyLocation.find({ companyId: { $in: companies } }).select('locationIds').lean(),
    ]);
    for (const i of insts) out.add(i.locationId);
    const wanted = new Set(locationIds);
    for (const m of maps) for (const id of m.locationIds || []) if (wanted.has(id)) out.add(id);
    return out;
  }

  internalPlan() {
    return { planId: null, name: 'Internal', priceUsd: 0, numberLimit: this.internalNumberLimit };
  }

  planForId(planId) {
    if (planId && this.plans[planId]) {
      const p = this.plans[planId];
      return { planId, name: p.name, priceUsd: Number(p.priceUsd) || 0, numberLimit: Number(p.numberLimit) || 1 };
    }
    return {
      planId: planId || null,
      name: process.env.PLAN_NAME || 'Starter',
      priceUsd: Number(process.env.PLAN_PRICE_USD) || 0,
      numberLimit: Number(process.env.PLAN_NUMBER_LIMIT) || 1,
    };
  }

  /**
   * INSTALL: create the subscription if this location has none (or was canceled), granting the
   * trial once. A duplicate INSTALL / an UPDATE for an existing live subscription changes nothing
   * except the plan metadata — it must never downgrade a trialing/paying location.
   */
  async onInstall({ locationId, companyId, appId, planId, raw }) {
    const existing = await Subscription.findOne({ locationId });
    const plan = this.planForId(planId || existing?.planId);
    const meta = { companyId, appId, planId: plan.planId, planName: plan.name, priceUsd: plan.priceUsd, numberLimit: plan.numberLimit, rawWebhookData: raw };

    if (existing && ['active', 'trialing', 'past_due'].includes(existing.status)) {
      await Subscription.updateOne({ locationId }, { $set: meta });
      return Subscription.findOne({ locationId });
    }

    const now = new Date();
    const update = { ...meta };
    const trialEndsAt = await this.trialWindow(locationId, companyId, now);
    if (trialEndsAt) {
      update.status = 'trialing';
      update.trialEndsAt = trialEndsAt;
      await TrialLedger.updateOne(
        { locationId },
        { $setOnInsert: { locationId, companyId, firstTrialStartedAt: now, trialEndsAt, planId: plan.planId } },
        { upsert: true },
      );
    } else {
      // Trial already used → paid from install. If the agency doesn't pay, the marketplace
      // uninstalls the app and the UNINSTALL webhook cancels this.
      update.status = 'active';
      update.trialEndsAt = null;
      update.currentPeriodStart = now;
      update.currentPeriodEnd = new Date(now.getTime() + 30 * DAY);
    }
    update.canceledAt = null;
    await Subscription.updateOne({ locationId }, { $set: update }, { upsert: true });
    console.log(`[Subscription] ${locationId} → ${update.status} (${plan.name})`);
    return Subscription.findOne({ locationId });
  }

  /**
   * One free trial per AGENCY. The first sub-account to install starts a TRIAL_DAYS window for the
   * whole agency; sub-accounts installed inside that window share its end date, later ones start paid.
   * Ledger rows are never deleted, so uninstalling/reinstalling can't restart it.
   * Returns the trial end date, or null when there's no trial left.
   */
  async trialWindow(locationId, companyId, now = new Date()) {
    if (!(this.trialDays > 0)) return null;
    if (await TrialLedger.exists({ locationId })) return null;
    if (companyId) {
      const first = await TrialLedger.findOne({ companyId }).sort({ firstTrialStartedAt: 1 }).lean();
      if (first) {
        const ends = first.trialEndsAt || new Date(new Date(first.firstTrialStartedAt).getTime() + this.trialDays * DAY);
        return ends > now ? new Date(ends) : null;
      }
    }
    return new Date(now.getTime() + this.trialDays * DAY);
  }

  async onPlanChange({ locationId, companyId, appId, planId, raw }) {
    const plan = this.planForId(planId);
    const now = new Date();
    await Subscription.updateOne(
      { locationId },
      {
        $set: {
          companyId,
          appId,
          planId: plan.planId,
          planName: plan.name,
          priceUsd: plan.priceUsd,
          numberLimit: plan.numberLimit,
          status: 'active',
          currentPeriodStart: now,
          currentPeriodEnd: new Date(now.getTime() + 30 * DAY),
          rawWebhookData: raw,
        },
      },
      { upsert: true },
    );
    return Subscription.findOne({ locationId });
  }

  async setStatus(locationId, status) {
    const extra = status === 'canceled' ? { canceledAt: new Date() } : {};
    await Subscription.updateOne({ locationId }, { $set: { status, ...extra } });
  }

  /**
   * The marketplace sends no webhook when a trial converts → treat it as paid once the trial ends.
   * An agency that doesn't pay gets the app uninstalled, and the UNINSTALL webhook cancels it.
   */
  async maybeConvertExpiredTrial(sub) {
    if (!sub || sub.status !== 'trialing' || !sub.trialEndsAt) return sub;
    if (Date.now() < new Date(sub.trialEndsAt).getTime()) return sub;
    const now = new Date();
    await Subscription.updateOne(
      { locationId: sub.locationId },
      { $set: { status: 'active', currentPeriodStart: now, currentPeriodEnd: new Date(now.getTime() + 30 * DAY) } },
    );
    return Subscription.findOne({ locationId: sub.locationId });
  }

  async getStatus(locationId) {
    if (await this.isInternal(locationId)) {
      return { entitled: true, required: this.required, internal: true, status: 'active', isTrial: false, trialDaysLeft: 0, trialEndsAt: null, plan: this.internalPlan(), currentPeriodEnd: null };
    }
    let sub = await Subscription.findOne({ locationId });
    if (sub) sub = await this.maybeConvertExpiredTrial(sub);
    const entitled = !this.required || (sub ? sub.isEntitled() : false);
    const isTrial = sub?.status === 'trialing';
    const trialDaysLeft = isTrial && sub.trialEndsAt ? Math.max(0, Math.ceil((new Date(sub.trialEndsAt).getTime() - Date.now()) / DAY)) : 0;
    const fallback = this.planForId(null);
    return {
      entitled,
      required: this.required,
      status: sub?.status || (this.required ? 'inactive' : 'active'),
      isTrial,
      trialDaysLeft,
      trialEndsAt: sub?.trialEndsAt || null,
      plan: sub
        ? { planId: sub.planId, name: sub.planName, priceUsd: sub.priceUsd, numberLimit: sub.numberLimit }
        : this.required
          ? null
          : { planId: null, name: fallback.name, priceUsd: fallback.priceUsd, numberLimit: fallback.numberLimit },
      currentPeriodEnd: sub?.currentPeriodEnd || null,
    };
  }

  /** Batch status for the agency dashboard (no trial auto-convert writes, read-only). */
  async statusMap(locationIds) {
    const subs = await Subscription.find({ locationId: { $in: locationIds } }).lean();
    const map = {};
    const internal = await this.internalSet(locationIds);
    for (const id of internal) {
      map[id] = { required: this.required, internal: true, status: 'active', entitled: true, planName: 'Internal', numberLimit: this.internalNumberLimit, trialEndsAt: null };
    }
    for (const s of subs) {
      if (internal.has(s.locationId)) continue;
      map[s.locationId] = {
        required: this.required,
        status: s.status,
        entitled: !this.required || s.status === 'active' || s.status === 'trialing',
        planName: s.planName,
        numberLimit: s.numberLimit,
        trialEndsAt: s.trialEndsAt,
      };
    }
    return map;
  }

  async planNumberLimit(locationId) {
    if (await this.isInternal(locationId)) return this.internalNumberLimit;
    if (!this.required) {
      const sub = await Subscription.findOne({ locationId }).lean();
      return sub?.numberLimit || this.planForId(null).numberLimit;
    }
    const status = await this.getStatus(locationId);
    if (!status.entitled) return 0;
    return status.plan?.numberLimit ?? 0;
  }

  async ensureEntitled(locationId) {
    if (!this.required) return;
    const { entitled } = await this.getStatus(locationId);
    if (!entitled) {
      const err = new Error('An active subscription is required for this sub-account.');
      err.statusCode = 402;
      err.code = 'SUBSCRIPTION_REQUIRED';
      throw err;
    }
  }

  async buildUpgradeUrl(locationId, mode = 'enrol') {
    if (process.env.MARKETPLACE_UPGRADE_URL) return process.env.MARKETPLACE_UPGRADE_URL;
    const inst = await Installation.findOne({ locationId }).lean();
    const appId = inst?.appId || process.env.GHL_APP_ID;
    if (!appId || !locationId) return '';
    const versionId = inst?.versionId || process.env.GHL_APP_VERSION_ID || '';
    const host = String(inst?.whitelabelDomain || process.env.GHL_DEFAULT_APP_DOMAIN || 'app.gohighlevel.com')
      .replace(/^https?:\/\//i, '')
      .replace(/\/+$/, '');
    const base = `https://${host}/v2/location/${locationId}/integration/${appId}`;
    if (mode === 'upgrade') return `${base}/upgrade-plans?app_from=installedApps`;
    return `${versionId ? `${base}/versions/${versionId}` : base}?view=subAccount`;
  }

  async listPlans(locationId) {
    const sub = await Subscription.findOne({ locationId }).lean();
    const hasPlan = !!sub && ['active', 'past_due', 'trialing'].includes(sub.status);
    const url = await this.buildUpgradeUrl(locationId, hasPlan ? 'upgrade' : 'enrol');
    const entries = Object.keys(this.plans).map((planId) => ({ ...this.planForId(planId), isCurrent: sub?.planId === planId, url }));
    if (!entries.length) entries.push({ ...this.planForId(null), isCurrent: true, url });
    return entries.sort((a, b) => a.priceUsd - b.priceUsd);
  }
}

module.exports = SubscriptionService;
