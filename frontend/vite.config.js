import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// /api requests are forwarded to the FastAPI backend, so the browser never has CORS trouble
export default defineConfig({
  plugins: [react()],
  server: { port: 5173, proxy: { "/api": "http://localhost:8000" } },
  worker: { format: "iife" },
});
