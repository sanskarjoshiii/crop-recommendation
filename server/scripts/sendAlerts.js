/**
 * Monthly rain alerts. Run after the seasonal forecast updates (around the 6th):
 *   npm run alerts              send
 *   npm run alerts -- --dry-run show who would get what, send nothing
 *
 * For every farmer who opted in, it looks at the next season to be sown (starting in one
 * to three months). It alerts only on a clear signal: an official outlook in force with a
 * lean, or a model forecast rated "likely". Each farmer gets one alert per season, and
 * another only if the outlook flips from dry to wet or back.
 */
import 'dotenv/config';
import mongoose from 'mongoose';
import User from '../src/models/User.js';
import Profile from '../src/models/Profile.js';
import SeasonOutlook from '../src/models/SeasonOutlook.js';
import AlertLog from '../src/models/AlertLog.js';
import { SEASON_MONTHS } from '../src/ml/seasonOutlook.js';
import { getSeasonalForecast, summarise, classify } from '../src/services/seasonalForecast.js';
import { alertText, sendAlert, providerName } from '../src/services/notify.js';

const MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/crop_recommend';
const dryRun = process.argv.includes('--dry-run');

/** The season whose first month is one to three months away, with the year it starts in. */
export function upcomingSeason(now = new Date()) {
  const m = now.getMonth() + 1;
  for (const [season, months] of Object.entries(SEASON_MONTHS)) {
    const ahead = (months[0] - m + 12) % 12;
    if (ahead >= 1 && ahead <= 3) return { season, months, year: now.getFullYear() + (months[0] < m ? 1 : 0) };
  }
  return null;
}

async function main() {
  const next = upcomingSeason();
  if (!next) {
    console.log('\n  No season starts in the next three months; nothing to send.\n');
    return;
  }
  await mongoose.connect(MONGO_URI);
  const users = await User.find({ 'alerts.channel': { $in: ['sms', 'whatsapp'] } });
  console.log(`\n  ${next.season} ${next.year} alerts · ${users.length} opted in · provider: ${dryRun ? 'dry run' : providerName()}\n`);

  const counts = { sent: 0, logged: 0, 'would send': 0, skipped: 0, failed: 0, 'no signal': 0, 'no farm': 0 };
  for (const u of users) {
    const p = await Profile.findOne({ user: u._id }).lean();
    if (!p) { counts['no farm']++; continue; }

    // Official outlook first, if it covers at least half the season.
    const official = (await SeasonOutlook.inForce(p.state)).find((o) => next.months.filter((m) => o.months.includes(m)).length * 2 >= next.months.length);
    let o = null;
    if (official) {
      const c = classify(official.expectedPct, official.chanceLess / 100, official.chanceMore / 100);
      if (c.lean) o = { lean: c.lean, pct: official.expectedPct, months: official.months, source: official.source };
    } else {
      const forecast = await getSeasonalForecast(p.latitude, p.longitude).catch(() => null);
      const s = forecast && summarise(forecast, next.months);
      if (s?.decisive && s.lean && s.strength === 'likely') o = { lean: s.lean, pct: s.pct, months: s.months, source: 'model' };
    }
    if (!o) { counts['no signal']++; continue; }

    const key = `season:${next.year}-${next.season}:${o.lean}`;
    const body = alertText({ lang: u.alerts.lang, lean: o.lean, pct: o.pct, months: o.months, place: p.district || p.state, source: o.source });
    if (dryRun) {
      const done = await AlertLog.exists({ user: u._id, key, status: { $ne: 'failed' } });
      console.log(`  ${done ? 'already sent' : 'would send  '} ${u.alerts.channel} · ${body}`);
      counts[done ? 'skipped' : 'would send']++;
      continue;
    }
    counts[await sendAlert(u, key, body)]++;
  }
  console.log(`\n  ${Object.entries(counts).filter(([, n]) => n).map(([k, n]) => `${n} ${k}`).join(' · ') || 'nothing to do'}\n`);
  await mongoose.disconnect();
}

if (process.argv[1]?.endsWith('sendAlerts.js')) {
  main().catch(async (err) => {
    console.error(`\n  Alerts failed: ${err.message}\n`);
    await mongoose.disconnect().catch(() => {});
    process.exit(1);
  });
}
