import {
  correlationMiddleware,
  errorHandler,
  notFoundHandler,
  requireService,
} from "@trustlend/common";
import express from "express";
import { createSimRouter } from "./routes";

export interface SimAppDeps {
  now?: () => Date;
  /** When set, every route except /health needs a service token from an allowed caller. */
  publicKeyPem?: string;
}

const ALLOWED_CALLERS = ["consent", "lender-onboarding", "ledger"];

export function createApp(deps: SimAppDeps = {}) {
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

  // Everything below is the outside world: only our own services may call it.
  if (deps.publicKeyPem) {
    app.use(requireService(deps.publicKeyPem, ALLOWED_CALLERS));
  }

  // Mock bank and mock Account Aggregator.
  app.use(createSimRouter({ now: deps.now }));

  // Handle requests to unknown URLs.
  app.use(notFoundHandler);

  // Handle errors using TrustLend's standard format.
  app.use(errorHandler);

  return app;
}