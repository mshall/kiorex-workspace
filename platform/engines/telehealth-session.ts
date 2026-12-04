// S15 telehealth session core for the verticals (tele-rehab, tele-nursing check, dental tele-triage), modelled on the Clinic telehealth module and the
// contracts events telehealth.session.created / started / ended / missed (registered in 1.29.0). The video provider is a port; only the fixture adapter
// exists (the provider stays mock until approved). No recording unless the organisation allows it AND every participant consented in this session.
import { createHash, randomBytes } from "node:crypto";
import { adapterMeta, type AdapterDef, type FamilyDef } from "./provider-family.ts";
import type { Idem, ProviderPort } from "./provider-types.ts";

export type SessionStatus = "SCHEDULED" | "ACTIVE" | "ENDED" | "MISSED" | "CANCELLED";
export type EndReason = "ENDED_BY_PARTICIPANT" | "ENDED_BY_CLINICIAN" | "TIME_LIMIT" | "CONNECTION_LOST";
export type Role = "CLINICIAN" | "PATIENT" | "CARER" | "INTERPRETER";
export interface Participant { ref: string; role: Role; joinedAt?: string; leftAt?: string; consentedAt?: string; recordingConsent?: boolean }
export interface TelehealthSession {
  sessionId: string; orgRef: string; appointmentId: string; product: "DENTAL" | "NURSE" | "PHYSIO" | "RADIOLOGY" | "CLINIC";
  status: SessionStatus; scheduledStart: string; durationMinutes: number; opensAt: string; closesAt: string;
  participants: Participant[]; linkVersion: number; roomRef?: string; startedAt?: string; endedAt?: string; endReason?: EndReason; recordingAllowedByOrg: boolean;
}
export interface WindowPolicy { openMinutesBefore: number; closeMinutesAfterEnd: number; maxOverrunMinutes: number }
export const DEFAULT_WINDOW: WindowPolicy = { openMinutesBefore: 10, closeMinutesAfterEnd: 30, maxOverrunMinutes: 30 };
const plusMin = (iso: string, m: number) => new Date(Date.parse(iso) + m * 60_000).toISOString();
const t = (iso: string) => { const v = Date.parse(iso); if (!Number.isFinite(v)) throw new Error("not an instant"); return v; };

export function schedule(s: { sessionId: string; orgRef: string; appointmentId: string; product: TelehealthSession["product"]; scheduledStart: string; durationMinutes: number; clinicianRef: string; patientRef: string; recordingAllowedByOrg?: boolean }, w: WindowPolicy = DEFAULT_WINDOW): TelehealthSession {
  if (!Number.isInteger(s.durationMinutes) || s.durationMinutes < 5 || s.durationMinutes > 240) throw new Error("duration 5..240 minutes");
  t(s.scheduledStart);
  return { sessionId: s.sessionId, orgRef: s.orgRef, appointmentId: s.appointmentId, product: s.product, status: "SCHEDULED", scheduledStart: s.scheduledStart, durationMinutes: s.durationMinutes,
    opensAt: plusMin(s.scheduledStart, -w.openMinutesBefore), closesAt: plusMin(s.scheduledStart, s.durationMinutes + w.closeMinutesAfterEnd),
    participants: [{ ref: s.clinicianRef, role: "CLINICIAN" }, { ref: s.patientRef, role: "PATIENT" }], linkVersion: 1, recordingAllowedByOrg: s.recordingAllowedByOrg ?? false };
}

/** Join check: the participant is on the session, the window is open, and the patient (or carer) consented to a video consultation. */
export function canJoin(s: TelehealthSession, ref: string, now: string): { ok: boolean; reason: string } {
  const p = s.participants.find((x) => x.ref === ref); if (!p) return { ok: false, reason: "not a participant" };
  if (s.status !== "SCHEDULED" && s.status !== "ACTIVE") return { ok: false, reason: `session is ${s.status}` };
  const n = t(now); if (n < t(s.opensAt)) return { ok: false, reason: "waiting room not open yet" }; if (n > t(s.closesAt)) return { ok: false, reason: "session window closed" };
  if ((p.role === "PATIENT" || p.role === "CARER") && !p.consentedAt) return { ok: false, reason: "video consultation consent not recorded" };
  return { ok: true, reason: "ok" };
}
const patch = (s: TelehealthSession, ref: string, f: (p: Participant) => Participant): TelehealthSession => ({ ...s, participants: s.participants.map((p) => (p.ref === ref ? f(p) : p)) });
export const recordConsent = (s: TelehealthSession, ref: string, at: string, recordingConsent = false) => patch(s, ref, (p) => ({ ...p, consentedAt: at, recordingConsent }));
export function addParticipant(s: TelehealthSession, p: Participant): TelehealthSession { if (s.participants.some((x) => x.ref === p.ref)) return s; if (p.role === "CLINICIAN" && s.participants.some((x) => x.role === "CLINICIAN")) throw new Error("one clinician per session"); return { ...s, participants: [...s.participants, { ...p }] }; }

/** A participant joins. The session becomes ACTIVE when the clinician and the patient (or a carer) are both in. */
export function join(s: TelehealthSession, ref: string, now: string): TelehealthSession {
  const c = canJoin(s, ref, now); if (!c.ok) throw new Error(c.reason);
  let n = patch(s, ref, (p) => ({ ...p, joinedAt: p.joinedAt ?? now, leftAt: undefined }));
  const inRoom = (r: Role[]) => n.participants.some((p) => r.includes(p.role) && p.joinedAt && !p.leftAt);
  if (n.status === "SCHEDULED" && inRoom(["CLINICIAN"]) && inRoom(["PATIENT", "CARER"])) n = { ...n, status: "ACTIVE", startedAt: now };
  return n;
}
export function end(s: TelehealthSession, reason: EndReason, now: string): TelehealthSession { if (s.status !== "ACTIVE") throw new Error(`cannot end a ${s.status} session`); return { ...s, status: "ENDED", endedAt: now, endReason: reason }; }
export function cancel(s: TelehealthSession): TelehealthSession { if (s.status !== "SCHEDULED") throw new Error(`cannot cancel a ${s.status} session`); return { ...s, status: "CANCELLED" }; }
/** Re-issue the join link (old links stop working): bumps linkVersion. */
export const rotateLink = (s: TelehealthSession): TelehealthSession => ({ ...s, linkVersion: s.linkVersion + 1 });

/** Housekeeping on a clock tick: a SCHEDULED session past its window becomes MISSED (who was absent is recorded); an ACTIVE one past the overrun limit ends. */
export function tick(s: TelehealthSession, now: string, w: WindowPolicy = DEFAULT_WINDOW): { session: TelehealthSession; missed?: { absentParty: "CLINICIAN" | "PATIENT" | "BOTH"; patientCharged: false; needsStaffReview: true } } {
  const n = t(now);
  if (s.status === "SCHEDULED" && n > t(s.closesAt)) {
    const came = (r: Role[]) => s.participants.some((p) => r.includes(p.role) && p.joinedAt);
    const absentParty = !came(["CLINICIAN"]) && !came(["PATIENT", "CARER"]) ? "BOTH" : !came(["CLINICIAN"]) ? "CLINICIAN" : "PATIENT";
    return { session: { ...s, status: "MISSED" }, missed: { absentParty, patientCharged: false, needsStaffReview: true } };
  }
  if (s.status === "ACTIVE" && n > t(plusMin(s.scheduledStart, s.durationMinutes + w.maxOverrunMinutes))) return { session: end(s, "TIME_LIMIT", now) };
  return { session: s };
}
/** Recording is allowed only when the organisation allows it and every participant in the session consented to recording. Default: no recording. */
export const recordingAllowed = (s: TelehealthSession): boolean => s.recordingAllowedByOrg && s.participants.length > 0 && s.participants.every((p) => p.recordingConsent === true);

/** Event `data` for telehealth.session.* (ids and times only; no names, no links in events other than created's joinUrl, which the product builds). */
export function sessionEventData(s: TelehealthSession, kind: "created" | "started" | "ended" | "missed", extra: Record<string, unknown> = {}): Record<string, unknown> {
  const base = { sessionId: s.sessionId, appointmentId: s.appointmentId, clinicId: s.orgRef, serviceLocation: "VIDEO", visitType: "TELEHEALTH", aggregateType: "TelehealthSession", aggregateId: s.sessionId };
  if (kind === "created") return { ...base, status: "SCHEDULED", mode: "VIDEO", linkVersion: s.linkVersion, opensAt: s.opensAt, closesAt: s.closesAt, ...extra };
  if (kind === "started") return { ...base, status: "ACTIVE", startedAt: s.startedAt, ...extra };
  if (kind === "ended") return { ...base, status: "ENDED", endedAt: s.endedAt, endReason: s.endReason, attended: true, ...extra };
  return { ...base, status: "MISSED", ...extra };
}

/** Opaque per-participant join token: random, short-lived, bound to session + link version; only its hash is stored. */
export function issueJoinToken(s: TelehealthSession, ref: string): { token: string; tokenHash: string; linkVersion: number } {
  if (!s.participants.some((p) => p.ref === ref)) throw new Error("not a participant");
  const token = randomBytes(24).toString("base64url"); return { token, tokenHash: createHash("sha256").update(`${s.sessionId}:${s.linkVersion}:${token}`).digest("hex"), linkVersion: s.linkVersion };
}
export const tokenMatches = (s: TelehealthSession, token: string, tokenHash: string, linkVersion: number): boolean => linkVersion === s.linkVersion && createHash("sha256").update(`${s.sessionId}:${s.linkVersion}:${token}`).digest("hex") === tokenHash;

// ───────────────────────────── video room provider port (fixture only) ─────────────────────────────
export interface CreateRoomInput extends Idem { sessionId: string; opensAt: string; closesAt: string; maxParticipants: number; recording: boolean }
export interface VideoRoomPort extends ProviderPort {
  createRoom(i: CreateRoomInput): Promise<{ roomRef: string }>;
  closeRoom(i: Idem & { roomRef: string }): Promise<{ closed: boolean }>;
}
const fixtureRoom: AdapterDef<VideoRoomPort> = {
  meta: adapterMeta("video", "fixture", "Deterministic video room fixture", "fixture", "roomRef = fx_room_ + first 12 hex of sha256(sessionId); recording requested is refused (no recording in the fixture); no media"),
  build: () => ({
    async createRoom(i) { if (i.recording) throw new Error("fixture video rooms never record"); return { roomRef: `fx_room_${createHash("sha256").update(i.sessionId).digest("hex").slice(0, 12)}` }; },
    async closeRoom() { return { closed: true }; },
    health: async () => ({ ok: true }),
  }),
};
/** Video provider family. Not registered in FAMILIES until a channel exists in channel-config; no vendor adapter (provider stays mock). */
export const videoFamily: FamilyDef<VideoRoomPort> = { family: "video", channel: "video", label: "Video consultation rooms", fixture: fixtureRoom, vendors: {}, readOnly: ["health"], probe: (p) => p.health() };
