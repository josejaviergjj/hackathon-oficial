import { createApp } from "./app.js";

// Carga backend/.env si existe (en Render las variables vienen del panel).
try {
  process.loadEnvFile();
} catch {
  // sin .env: se usan los valores por defecto
}

const port = Number(process.env.PORT ?? 3001);

createApp().listen(port, () => {
  console.log(`Backend escuchando en http://localhost:${port}/api`);
});
