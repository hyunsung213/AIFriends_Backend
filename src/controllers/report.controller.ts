import { Request, Response } from "express";
import { reportService } from "../services/report.service";

export async function getWeeklyReport(req: Request, res: Response) {
  const report = await reportService.latestWeekly(req.user!.id);
  res.json({ report });
}

export async function generateWeeklyReport(req: Request, res: Response) {
  const report = await reportService.generateWeekly(req.user!.id);
  res.status("message" in report ? 200 : 201).json(report);
}
