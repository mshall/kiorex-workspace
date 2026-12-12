// Schema check for egypt-regulatory-matrix.json (spec section 27). Run: node check-matrix.ts [file]. Exit 1 with the problems listed.
// Rules: every field present; enums valid; a row may only leave UNVERIFIED / PENDING / NOT_OBTAINED with an official source AND evidence; no row claims approval without evidence.
import { readFileSync } from "node:fs";
export const REQUIRED = ["id","jurisdiction","topic","requirementKind","officialSource","sourcePublicationDate","effectiveDate","applicability","technicalControl","operationalControl","owner","evidence","reviewStatus","legalValidationStatus","regulatoryApprovalStatus","productionActivationDependency"] as const;
export const KINDS = ["confirmed_legal_requirement","pending_legal_interpretation","engineering_assumption","external_approval"];
export const REVIEW = ["UNVERIFIED","IN_REVIEW","REVIEWED"]; export const LEGAL = ["PENDING","VALIDATED"]; export const APPROVAL = ["NOT_OBTAINED","IN_PROGRESS","OBTAINED","NOT_APPLICABLE"];
export function checkMatrix(m: any): string[] {
  const errs: string[] = []; if (!m || !Array.isArray(m.rows) || !m.rows.length) return ["no rows"];
  if (typeof m.statement !== "string" || !/not.*(approval|legal advice)/i.test(m.statement)) errs.push("statement must disclaim approval and legal advice");
  const ids = new Set<string>();
  for (const r of m.rows) {
    const id = r?.id ?? "?"; for (const k of REQUIRED) if (!(k in r)) errs.push(`${id}: missing ${k}`);
    if (ids.has(id)) errs.push(`${id}: duplicate id`); ids.add(id);
    if (!KINDS.includes(r.requirementKind)) errs.push(`${id}: bad requirementKind`); if (!REVIEW.includes(r.reviewStatus)) errs.push(`${id}: bad reviewStatus`);
    if (!LEGAL.includes(r.legalValidationStatus)) errs.push(`${id}: bad legalValidationStatus`); if (!APPROVAL.includes(r.regulatoryApprovalStatus)) errs.push(`${id}: bad regulatoryApprovalStatus`);
    if (!Array.isArray(r.evidence)) errs.push(`${id}: evidence must be an array`);
    const advanced = r.reviewStatus !== "UNVERIFIED" || r.legalValidationStatus !== "PENDING" || r.regulatoryApprovalStatus === "OBTAINED" || r.requirementKind === "confirmed_legal_requirement";
    if (advanced && !(r.officialSource && r.sourcePublicationDate && Array.isArray(r.evidence) && r.evidence.length)) errs.push(`${id}: cannot advance past UNVERIFIED without officialSource, sourcePublicationDate and evidence`);
    if (r.regulatoryApprovalStatus === "OBTAINED" && r.legalValidationStatus !== "VALIDATED") errs.push(`${id}: approval without legal validation`);
  }
  return errs;
}
if (process.argv[1]?.endsWith("check-matrix.ts")) {
  const file = process.argv[2] ?? new URL("./egypt-regulatory-matrix.json", import.meta.url).pathname;
  const errs = checkMatrix(JSON.parse(readFileSync(file, "utf8"))); if (errs.length) { console.error(errs.join("\n")); process.exit(1); } console.log("matrix OK");
}
