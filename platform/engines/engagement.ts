// E40 CRM and Engagement: segment evaluation and a consent-aware send plan. Never plans a message to someone who opted out or has no consent for that channel.
export interface Contact { id: string; tenantId: string; tags: string[]; lastVisitDays: number; channels: Record<string, { consent: boolean; optedOut: boolean }>; locale: string }
export type Rule = { tag: string } | { notTag: string } | { lastVisitOverDays: number } | { lastVisitUnderDays: number };
export const inSegment = (c: Contact, rules: Rule[]): boolean => rules.every((r) => "tag" in r ? c.tags.includes(r.tag) : "notTag" in r ? !c.tags.includes(r.notTag) : "lastVisitOverDays" in r ? c.lastVisitDays > r.lastVisitOverDays : c.lastVisitDays < r.lastVisitUnderDays);
export interface Plan { send: Array<{ contactId: string; channel: string }>; skipped: Array<{ contactId: string; reason: string }> }
export function planCampaign(contacts: Contact[], tenantId: string, rules: Rule[], channelPrefs: string[], maxPerRun: number): Plan {
  const plan: Plan = { send: [], skipped: [] };
  for (const c of contacts) {
    if (c.tenantId !== tenantId) continue; if (!inSegment(c, rules)) continue;
    const ch = channelPrefs.find((x) => c.channels[x]?.consent && !c.channels[x]?.optedOut);
    if (!ch) { plan.skipped.push({ contactId: c.id, reason: channelPrefs.some((x) => c.channels[x]?.optedOut) ? "opted out" : "no consent" }); continue; }
    if (plan.send.length >= maxPerRun) { plan.skipped.push({ contactId: c.id, reason: "rate cap reached" }); continue; }
    plan.send.push({ contactId: c.id, channel: ch });
  }
  return plan;
}
