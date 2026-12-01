import type { FamilyDef } from "./provider-family.ts";
import type { ProviderPort } from "./provider-types.ts";
import { mapsFamily } from "./provider-maps.ts";
import { pushFamily } from "./provider-push.ts";
import { malwareFamily } from "./provider-malware.ts";
import { identityNidFamily } from "./provider-nid.ts";
import { identityOtpFamily } from "./provider-otp.ts";
import { esignFamily } from "./provider-esign.ts";
import { kycIdentityFamily, kycLicenceFamily } from "./provider-kyc.ts";
import { insuranceFamily } from "./provider-insurance.ts";
import { pacsFamily } from "./provider-pacs.ts";
import { labAnalyserFamily } from "./provider-lab.ts";
import { bankFeedFamily } from "./provider-bank.ts";

/** Every provider family built on the shared runtime. Payments and the five messaging channels keep their own implementations (src/pay, src/messaging) and appear on the ops page as bridged entries. */
export const FAMILIES: FamilyDef<any>[] = [mapsFamily, pushFamily, malwareFamily, identityNidFamily, identityOtpFamily, esignFamily, kycIdentityFamily, kycLicenceFamily, insuranceFamily, pacsFamily, labAnalyserFamily, bankFeedFamily] as FamilyDef<ProviderPort>[];
export const familyOf = (family: string) => FAMILIES.find((f) => f.family === family);
