import { z } from "zod";

export const updateMeSchema = z.object({
  body: z.object({
    name: z.string().min(1).optional(),
    preferredCall: z.string().min(1).optional(),
    birthYear: z.number().int().min(1900).max(new Date().getFullYear()).optional(),
    speechStyle: z.string().min(1).optional(),
    memorySaveConsent: z.boolean().optional(),
    reportConsent: z.boolean().optional(),
    guardianShareConsent: z.boolean().optional(),
    saveRawMessages: z.boolean().optional(),
    likes: z.string().optional(),
    familyNotes: z.string().optional(),
    importantNotes: z.string().optional()
  })
});

export const onboardingSchema = z.object({
  body: z.object({
    preferredCall: z.string().min(1).optional(),
    speechStyle: z.string().min(1).optional(),
    memorySaveConsent: z.boolean(),
    reportConsent: z.boolean(),
    guardianShareConsent: z.boolean().optional(),
    saveRawMessages: z.boolean().optional(),
    likes: z.string().optional(),
    familyNotes: z.string().optional(),
    importantNotes: z.string().optional()
  })
});
