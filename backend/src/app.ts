import express, { type NextFunction, type Request, type Response } from "express";
import cors from "cors";
import { healthRouter } from "./routes/health.js";

// Toda la API vive bajo /api (ver CONTRATO.md).
// Para añadir un endpoint: crea src/routes/<nombre>.ts y móntalo aquí.
export function createApp() {
  const app = express();

  app.use(cors({ origin: process.env.CORS_ORIGIN ?? "*" }));
  app.use(express.json());

  app.use("/api", healthRouter);

  // Ruta no encontrada: mismo formato de error que pide el contrato.
  app.use((_req: Request, res: Response) => {
    res.status(404).json({ error: "Ruta no encontrada" });
  });

  // Cualquier error no controlado: { error } con su código HTTP.
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    console.error(err);
    const status =
      typeof err === "object" && err !== null && "status" in err && typeof err.status === "number"
        ? err.status
        : 500;
    const message = err instanceof Error && status < 500 ? err.message : "Error interno del servidor";
    res.status(status).json({ error: message });
  });

  return app;
}
