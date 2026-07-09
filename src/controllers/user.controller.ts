import { Request, Response } from "express";
import { prisma } from "../config/database";

export async function getMe(req: Request, res: Response) {
  const user = await prisma.user.findUnique({
    where: { id: req.user!.id },
    select: {
      id: true,
      email: true,
      name: true,
      preferredCall: true,
      birthYear: true,
      createdAt: true,
      profile: true
    }
  });

  res.json({ user });
}

export async function updateMe(req: Request, res: Response) {
  const {
    name,
    preferredCall,
    birthYear,
    speechStyle,
    memorySaveConsent,
    reportConsent,
    guardianShareConsent,
    saveRawMessages,
    likes,
    familyNotes,
    importantNotes
  } = req.body;

  const user = await prisma.user.update({
    where: { id: req.user!.id },
    data: {
      name,
      preferredCall,
      birthYear,
      profile: {
        upsert: {
          create: {
            speechStyle,
            memorySaveConsent,
            reportConsent,
            guardianShareConsent,
            saveRawMessages,
            likes,
            familyNotes,
            importantNotes
          },
          update: {
            speechStyle,
            memorySaveConsent,
            reportConsent,
            guardianShareConsent,
            saveRawMessages,
            likes,
            familyNotes,
            importantNotes
          }
        }
      }
    },
    select: {
      id: true,
      email: true,
      name: true,
      preferredCall: true,
      birthYear: true,
      profile: true
    }
  });

  res.json({ user });
}

export async function saveOnboarding(req: Request, res: Response) {
  const { preferredCall, ...profileData } = req.body;
  const user = await prisma.user.update({
    where: { id: req.user!.id },
    data: {
      preferredCall,
      profile: {
        upsert: {
          create: profileData,
          update: profileData
        }
      }
    },
    select: {
      id: true,
      email: true,
      name: true,
      preferredCall: true,
      profile: true
    }
  });

  res.json({ user });
}
