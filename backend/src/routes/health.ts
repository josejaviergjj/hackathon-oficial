import { Router } from "express";

export const healthRouter = Router();

// GET /api/health -> { "ok": true }  (CONTRATO.md)
healthRouter.get("/health", (_req, res) => {
  res.json({ ok: true });
});
