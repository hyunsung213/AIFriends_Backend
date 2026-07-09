import { Request, Response } from "express";
import { authService } from "../services/auth.service";

export async function register(req: Request, res: Response) {
  const result = await authService.register(req.body);
  res.status(201).json(result);
}

export async function login(req: Request, res: Response) {
  const result = await authService.login(req.body);
  res.json(result);
}

export async function refresh(req: Request, res: Response) {
  const result = await authService.refresh(req.body.refreshToken);
  res.json(result);
}

export async function logout(req: Request, res: Response) {
  await authService.logout(req.user!.id, req.body.refreshToken);
  res.status(204).send();
}
