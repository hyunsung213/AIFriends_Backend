import { Request, Response } from "express";
import { memoryService } from "../services/memory.service";

export async function approveMemories(req: Request, res: Response) {
  const memories = await memoryService.approve(req.user!.id, req.body);
  res.status(201).json({ memories });
}

export async function listMemories(req: Request, res: Response) {
  const memories = await memoryService.list(req.user!.id);
  res.json({ memories });
}

export async function deleteMemory(req: Request, res: Response) {
  await memoryService.delete(req.user!.id, req.params.memoryId);
  res.status(204).send();
}
