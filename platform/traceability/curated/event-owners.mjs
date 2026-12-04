// Logical owner engine per registered event, copied from the master prompt (section 6 "Engine-by-engine contract map" and Appendix A).
// This is a MAPPING TO VERIFY, not runtime fact: the contracts index lists only a product producer. The fitness check fails
// when a registered event has no owner here or when an owner event is not in the contracts index.
export const EVENT_OWNERS = {
  E01: ["subject.deleted", "session.revoked", "guardian.link.changed", "account.merged"],
  E04: ["membership.changed", "MarketOnboardingStateChanged"],
  E06: ["flag.changed"],
  E09: ["ProviderApplicationStatusChanged", "ProviderCredentialStatusChanged", "ProviderActivationChanged", "PROVIDER_PROFILE_UPDATED", "LISTING_STATUS_CHANGED", "ProviderVerificationUpdateRequested", "ProviderVerificationDecided"],
  E10: ["PatientRegistrationStarted", "PatientRegistrationCompleted", "PatientRegistrationFailed", "PatientIdentityCreated", "PatientIdentityVerified", "PatientIdentityMatched", "PatientIdentityConflictDetected", "PatientRecordLinked", "PatientIdentityMerged", "PatientMigrationCompleted", "HealthPassportRedeemed"],
  E11: ["PatientProfileUpdated", "PatientRelationshipCreated"],
  E12: ["AssessmentScored", "VISIT_SUMMARY_SHARED", "RECORD_SHARE_REVOKED", "DentalExamSigned"],
  E13: ["VerticalVisitOutcome", "VerticalBookingHeld", "VerticalBookingHoldResolved", "APPOINTMENT_CONFIRMED", "RESCHEDULED", "CANCELLED_BY_CLINIC", "CANCELLED_BY_PATIENT", "CHECKED_IN", "CHECK_IN_REVERTED", "COMPLETED", "NO_SHOW", "SLOTS_CHANGED", "WAITLIST_OFFER", "WAITLIST_OFFER_CREATED", "WAITLIST_OFFER_EXPIRED", "MARKETPLACE_BOOKING_CONFIRM_TIMEOUT", "RadiologyAppointmentBooked", "RadiologyPatientCheckedIn", "DentalAppointmentStateChanged"],
  E15: ["LabOrderPlaced", "LabOrderIssued", "LabOrderCancelled", "LabOrderSuperseded", "MedicationOrderShared", "RadiologyExaminationStarted", "RadiologyExaminationCompleted", "DentalImagingRequested", "DentalWorkOrderStateChanged"],
  E16: ["PrescriptionIssued", "PrescriptionCancelled", "PrescriptionSuperseded", "PRESCRIPTION_SHARED", "DispenseCompleted", "DentalPrescriptionIssued"],
  E17: ["LabResultReleased", "LabResultDeliveryHeld", "LabResultDeliveryResolved", "LabReportCorrected", "LabReportRevoked", "LabStructuredResultsShared", "RadiologyReportReleased", "RadiologyReportSigned", "RadiologyReportAmended", "ImagingQualityCheckCompleted"],
  E18: ["ReferralIssued", "RadiologyReferralIssued", "RadiologyReferralCancelled", "RadiologyReferralSuperseded", "RadiologyReferralCreated", "RadiologyReferralVerified"],
  E19: ["FormSubmitted", "PatientConsentUpdated", "PatientConsentGranted", "PatientConsentRevoked", "CommunicationOptOutRecorded", "RadiologyReportShared", "DentalConsentSigned"],
  E21: ["CARE_PLAN_SUGGESTED", "CARE_PLAN_CONFIRMED", "CARE_PLAN_ENDED", "DentalTreatmentPlanAccepted", "DentalTreatmentItemCompleted"],
  E22: ["SAFETY_ALERT_RAISED", "LabCriticalEscalated", "LabCriticalAcknowledged", "RadiologyCriticalFindingEscalated", "CriticalFindingAcknowledged", "DentalSterilizationRecallRaised"],
  E25: ["OrderReady", "OrderRejected", "LabOrderCreated", "LabOrderStatusChanged"],
  E26: ["SerialDispensed"],
  E28: ["OrderOutForDelivery", "HOME_VISIT_ASSIGNED", "HOME_VISIT_EN_ROUTE", "HOME_VISIT_ABORTED_UNSAFE"],
  E29: ["LabInvoiceIssued", "RadiologyChargeCaptured", "DentalInvoiceIssued"],
  E30: ["RefundDestinationChosen", "PaymentIntentStatusChanged", "PaymentRefundStatusChanged"], // Kiorly Pay product callbacks (contracts 1.46+, WS1/WS2)
  E31: ["LabPaymentRecorded", "ProviderCreditGranted", "ProviderCreditConsumed", "ProviderCreditExpired", "DentalPaymentRecorded"],
  E34: ["InsuranceClaimStateChanged"],
  E35: ["COMMISSION_CHARGE_CREATED", "COMMISSION_CHARGE_REVERSED", "COMMISSION_CHARGE_STATUS_CHANGED", "CommissionAdjusted"],
  E36: ["PrescriptionPharmacyChosen"],
  E37: ["SeoQualityGateFailed", "SeoVitalBudgetBreached"],
  // ADR-101 single communication layer (contracts 1.28.0): the Kiorex MessagingHub is the only sender; Delivered/Failed realise the master prompt E38 candidates NotificationDelivered/NotificationFailed.
  E38: ["CommunicationRequested", "CommunicationDelivered", "CommunicationRead", "CommunicationFailed"],
  E39: ["telehealth.session.created", "telehealth.session.started", "telehealth.session.ended", "telehealth.session.missed", "AssistantConversationEscalated"],
  E40: ["AttributionAssigned", "PatientAcquisitionRecorded", "ReferralLinkCreated", "ReferralLinkRevoked", "CampaignCreated", "CampaignStatusChanged", "CampaignBudgetThresholdReached", "CampaignApprovalDecided", "ReferralCodeIssued", "ReferralRelationshipCreated", "ReferralQualified", "ReferralRejected", "RewardIssued", "RewardRedeemed", "RewardReversed", "RewardExpired", "RewardHeld", "LifecycleDecisionRecorded", "ProductAcquisitionFact", "RewardRestored", "GoodwillGranted", "PROVIDER_PROMOTION_UPDATED", "PromotionReviewDecided", "SponsoredDiscountReserved", "SponsoredDiscountDebited", "SponsoredDiscountReleased", "SponsoredDiscountReversed", "CorporateAccountCreated", "CorporateCodeRedeemed", "CorporateLeadReferred", "ExperimentStarted", "ExperimentStopped", "ExperimentConcluded", "ExperimentSrmDetected", "ExperimentShipRequested", "FraudCaseOpened", "FraudCaseResolved", "GrowthJourneyPublished", "GrowthJourneyKilled", "LoyaltyPointsAccrued", "LoyaltyPointsConverted", "PartnershipCodeRedeemed"],
  E41: ["ProviderRatingUpdated", "REVIEW_INVITATION_ELIGIBLE", "REVIEW_REPLY_POSTED"],
  E42: ["AssistantBudgetBreakerTripped", "GrowthRecommendationProposed", "GrowthRecommendationDecided"],
  E45: ["IntegrationRunFailed"],
  E47: ["ImagingStudyReceived"],
  // 1.26.0 (G-P1-03): Radiology and Dental domain events added to E12, E13, E15, E16, E17, E18, E19, E21, E22, E29, E31 and E47 above (mapping to verify, like the rest).
};

/** Expected consumer ENGINES per owner engine (master prompt Appendix A; reference mapping to verify). */
export const EXPECTED_CONSUMER_ENGINES = {
  E13: ["E14", "E29", "E35", "E36", "E37", "E38", "E40", "E41"], E09: ["E36", "E37", "E48"], E35: ["E29", "E31", "E32", "E49"], E41: ["E36", "E37", "E40"], E12: ["E17", "E19", "E47", "E48"],
  E16: ["E12", "E22", "E25", "E28", "E36", "E38"], E36: ["E16", "E25", "E38"], E15: ["E16", "E17", "E18", "E22", "E25"], E25: ["E26", "E28", "E29", "E30", "E36", "E38"], E28: ["E25", "E36", "E38", "E22"],
  E17: ["E12", "E19", "E22", "E38", "E47"], E22: ["E12", "E17", "E38", "E48"], E29: ["E30", "E31", "E32", "E49"], E31: ["E30", "E32", "E35", "E49"], E01: ["E02", "E04", "E10", "E11"], E04: ["E02", "E06", "E09", "E36"],
  E06: ["E02", "E05", "E07", "E33"], E21: ["E12", "E13", "E38", "E44"], E18: ["E13", "E15", "E17", "E36"], E19: ["E10", "E11", "E12", "E15", "E16", "E17", "E18", "E38", "E40", "E42", "E47"], E40: ["E24", "E31", "E35", "E36", "E38", "E39", "E49"],
  E39: ["E38", "E40", "E42"], E42: ["E40", "E48", "E49", "E50"], E45: ["E48", "E49", "E50"], E30: ["E25", "E31", "E32"], E37: ["E36", "E40", "E49", "E50"], E10: ["E11", "E12", "E19", "E38", "E49"], E11: ["E10", "E12", "E19"],
};
