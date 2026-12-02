export const EMAIL_PATTERNS = {
  rejection: [
    /not moving forward/i,
    /not be moving forward/i,
    /not move forward/i,
    /decided to pursue other candidates/i,
    /decided not to proceed/i,
    /unable to offer you/i,
    /will not be progressing/i,
    /will not be moving forward/i,
    /other candidates whose/i,
    /not selected for/i,
    /not been selected/i,
    /regret to inform you/i,
    /not advancing your application/i,
    /will not be proceeding/i,
  ],

  offer: [
    /pleased to offer you (?:the|a) position/i,
    /formal offer of employment/i,
    /employment offer letter/i,
    /excited to extend (?:you )?an offer/i,
    /offer you employment/i,
  ],

  interviewConfirmation: [
    /your interview is confirmed/i,
    /interview has been scheduled/i,
    /confirming your interview/i,
    /interview confirmation/i,
  ],

  interviewRequest: [
    /invite you (?:to|for) an interview/i,
    /schedule (?:an|your) interview/i,
    /availability for an interview/i,
    /would like to interview you/i,
    /interview invitation/i,
    /schedule a technical interview/i,
    /invitation to interview for/i,
    /invitation to interview with/i,
    /invite you to meet with/i,
    /invited to interview/i,
  ],

  screening: [
    /schedule (?:a|an) introductory call/i,
    /schedule (?:a|an) phone screen/i,
    /initial screening call/i,
    /availability for a quick call/i,
    /schedule a recruiter screen/i,
  ],

  assessment: [
    /complete (?:a|the|your) assessment/i,
    /coding assessment/i,
    /technical assessment/i,
    /take-home assignment/i,
    /coding challenge/i,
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
} as const;