# Insurance Adapter SDK Guide

**Module:** `platform/engines/insurance-adapter-sdk.ts`  
**Curacel:** `platform/engines/insurance-curacel.ts`  
**Provider family (existing):** `platform/engines/provider-insurance.ts`

## Adding a partner

1. Register discovery row in `INSURANCE_PARTNER_REGISTRY.json` (honest lifecycle).
2. Create adapter module mapping **canonical** operations → partner wire format (keep partner schemas inside the adapter).
3. Declare `CapabilityMap` with SUPPORTED / MANUAL_ONLY / FILE_BASED / PARTNER_API / EXTERNALLY_BLOCKED / etc.
4. Inject HTTP transport; fixture transport for tests.
5. Credentials only as `secret:` refs.
6. Never mark lifecycle LIVE without sandbox + UAT + founder approval.
7. Route via `routeInsurance` — no cross-payer failover.

## Capability checklist

See `INSURANCE_CAPABILITIES` in the SDK. Call `assertCapability` before every operation.

## Conformance

`platform/test/insurance-programme.test.ts` exercises SDK routing, Curacel fixture, and RCM.
