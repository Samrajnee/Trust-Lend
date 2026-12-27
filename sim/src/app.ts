import {
  correlationMiddleware,
  errorHandler,
  notFoundHandler,
} from "@trustlend/common";
import express from "express";
import { createSimRouter } from "./routes";

export function createApp(deps: { now?: () => Date } = {}) {
  const app = express();

  // Track each incoming request.
  app.use(correlationMiddleware);
  app.use(express.json({ limit: "100kb" }));

  // Check whether the SIM service is running.
  app.get("/health", (_req, res) => {
    res.json({
      status: "ok",
      service: "sim",
    });
  });

  // Mock bank and mock Account Aggregator.
  app.use(createSimRouter({ now: deps.now }));

  // Handle requests to unknown URLs.
  app.use(notFoundHandler);

  // Handle errors using TrustLend's standard format.
  app.use(errorHandler);

  return app;
}