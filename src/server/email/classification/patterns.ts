export const EMAIL_PATTERNS = {
  rejection: [
    /\b(?:we|our team)\s+(?:have\s+)?(?:decided|chosen)\s+not to (?:proceed|move forward|advance)\b/i,

    /\b(?:we|our team)\s+(?:will not|won't|will unfortunately not)\s+be (?:moving forward|proceeding|progressing)\b/i,

    /\b(?:we are|we're)\s+(?:unfortunately\s+)?not moving forward with your (?:application|candidacy)\b/i,

    /\bdecided to pursue other candidates\b/i,

    /\byour application (?:was|has been)\s+(?:unsuccessful|declined|rejected)\b/i,

    /\byou (?:were|have been)\s+not selected for (?:the|this)\s+(?:position|role)\b/i,

    /\byou (?:were not|have not been)\s+selected for (?:the|this)\s+(?:position|role)\b/i,

    /\bwe (?:are|were)\s+unable to offer you (?:the|this)\s+(?:position|role)\b/i,

    /\bwe will not be advancing your application\b/i,

    /\bwe have decided to move forward with other candidates\b/i,
  ],

  offer: [
    /\b(?:we are|we're)\s+pleased to offer you (?:the|a) position\b/i,

    /\b(?:we are|we're)\s+excited to extend (?:you )?an offer of employment\b/i,

    /\bplease (?:find|review|see)\s+(?:the attached|your attached|your)\s+(?:employment )?offer letter\b/i,

    /\bwe would like to formally offer you (?:the|a) position\b/i,

    /\bwe are pleased to offer you employment\b/i,
  ],

  interviewConfirmation: [
    /\byour interview is confirmed\b/i,

    /\byour interview has been scheduled\b/i,

    /\bwe are confirming your interview\b/i,

    /\bthis is to confirm your interview\b/i,

    /\byour upcoming interview is scheduled for\b/i,
  ],

  interviewRequest: [
    /\b(?:we would like to|we'd like to|we are pleased to|we're excited to)\s+invite you (?:to|for) an interview\b/i,

    /\bplease (?:schedule|book|select a time for)\s+(?:an|your|a technical)\s+interview\b/i,

    /\b(?:provide|share|send us)\s+your availability for an interview\b/i,

    /\bwe would like to interview you\b/i,

    /\byou (?:are|have been)\s+invited to interview\b/i,

    /\bwe would like to schedule (?:an|your|a technical)\s+interview\b/i,
  ],

  screening: [
    /\b(?:we would like to|we'd like to|please)\s+schedule (?:a|an)\s+(?:introductory call|phone screen|recruiter screen|screening call)\b/i,

    /\b(?:provide|share|send us)\s+your availability for (?:a|an)\s+(?:introductory call|phone screen|recruiter screen|screening call)\b/i,

    /\bwe would like to arrange (?:a|an)\s+(?:introductory call|phone screen|screening call)\b/i,
  ],

  assessment: [
    /\b(?:please|we would like you to|you are invited to)\s+complete (?:a|the|your)\s+(?:coding |technical |online )?assessment\b/i,

    /\bplease complete (?:the|your|this)\s+(?:coding challenge|take-home assignment)\b/i,

    /\bwe invite you to complete (?:a|the|your)\s+(?:coding challenge|technical assessment|take-home assignment)\b/i,

    /\byour assessment is due\b/i,
  ],

  applicationConfirmation: [
    /thank you for applying/i,
    /thanks for applying/i,
    /thank you for your application/i,
    /thanks for your application/i,
    /we have received your application/i,
    /we received your application/i,
    /your application has been received/i,
    /application submitted successfully/i,
    /application was successfully submitted/i,
    /thank you for submitting your application/i,
    /successfully received your application/i,
    /your application is under review/i,
    /application received[!.]?/i,
    /your application was sent to/i,
    /we['’]ve received your application/i,
    /we have successfully received/i,
    /application received successfully/i,
    /your application has been submitted/i,
  ],

  recruiterOutreach: [
    /came across your profile/i,
    /impressed by your background/i,
    /interested in connecting with you/i,
    /opportunity that might interest you/i,
  ],

  unrelated: [
    /security code for your application/i,
    /verification code/i,
    /one-time passcode/i,
    /^view .+ jobs and your next steps/i,
    /^view .+ post and your next steps/i,
    /^tech connect:/i,
  ],

  ambiguous: [
    /\b(?:interview|assessment|phone screen)\s+(?:has been|is|was)\s+(?:cancelled|canceled|postponed|rescheduled)\b/i,

    /\b(?:cancel|postpone|reschedule)\s+(?:your|the|our)\s+(?:interview|assessment|phone screen)\b/i,

    /\b(?:withdraw|rescind|revoke)\s+(?:the|our|your)\s+offer\b/i,

    /\b(?:position|role)\s+(?:has been|is|was)\s+(?:closed|cancelled|canceled|put on hold)\b/i,

    /\b(?:if|should)\s+we\s+(?:decide|choose)\s+not to (?:proceed|move forward)\b/i,

    /\bif you are not selected\b/i,

    /\bif we are unable to offer you\b/i,
  ],
} as const;