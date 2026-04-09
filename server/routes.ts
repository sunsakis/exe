import { Router } from "express";
import { v4 as uuid } from "uuid";
import { automations, executions, healingLogs } from "./db.js";
import { runAutomation } from "./engine.js";
import { frequencyToCron, scheduleAutomation, unscheduleAutomation } from "./scheduler.js";

const router = Router();

// --- Automations ---

router.get("/automations", (_req, res) => {
  const list = automations.list();
  // Attach latest execution to each
  const enriched = list.map((a) => ({
    ...a,
    last_execution: executions.latest(a.id) ?? null,
  }));
  res.json(enriched);
});

router.get("/automations/:id", (req, res) => {
  const a = automations.get(req.params.id);
  if (!a) return res.status(404).json({ error: "Not found" });
  res.json({
    ...a,
    last_execution: executions.latest(a.id) ?? null,
  });
});

router.post("/automations", (req, res) => {
  const { prompt, frequency = "24h" } = req.body;
  if (!prompt || typeof prompt !== "string" || prompt.trim().length === 0) {
    return res.status(400).json({ error: "prompt is required" });
  }

  // Derive a title from the prompt
  const title = prompt.length > 60 ? prompt.slice(0, 57) + "..." : prompt;
  const cron = frequencyToCron(frequency);
  const id = uuid();

  automations.create({ id, title, prompt: prompt.trim(), frequency, cron });
  const automation = automations.get(id)!;
  scheduleAutomation(automation);

  res.status(201).json(automation);
});

router.patch("/automations/:id", (req, res) => {
  const existing = automations.get(req.params.id);
  if (!existing) return res.status(404).json({ error: "Not found" });

  const { prompt, frequency, status } = req.body;
  const updates: Record<string, string> = {};

  if (prompt !== undefined) {
    updates.prompt = prompt;
    updates.title = prompt.length > 60 ? prompt.slice(0, 57) + "..." : prompt;
  }
  if (frequency !== undefined) {
    updates.frequency = frequency;
    updates.cron = frequencyToCron(frequency);
  }
  if (status !== undefined) {
    updates.status = status;
  }

  automations.update(req.params.id, updates);
  const updated = automations.get(req.params.id)!;

  // Reschedule
  if (updated.status === "active") {
    scheduleAutomation(updated);
  } else {
    unscheduleAutomation(updated.id);
  }

  res.json(updated);
});

router.delete("/automations/:id", (req, res) => {
  unscheduleAutomation(req.params.id);
  automations.delete(req.params.id);
  res.status(204).end();
});

// --- Manual trigger ---

router.post("/automations/:id/run", async (req, res) => {
  const a = automations.get(req.params.id);
  if (!a) return res.status(404).json({ error: "Not found" });

  try {
    const result = await runAutomation(a);
    res.json({ result });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    res.status(500).json({ error: msg });
  }
});

// --- Executions ---

router.get("/automations/:id/executions", (req, res) => {
  const limit = parseInt(req.query.limit as string) || 20;
  const list = executions.list(req.params.id, limit);
  res.json(list);
});

// --- Healing logs ---

router.get("/automations/:id/healing", (req, res) => {
  const limit = parseInt(req.query.limit as string) || 10;
  const list = healingLogs.list(req.params.id, limit);
  res.json(list);
});

// --- Stats ---

router.get("/stats", (_req, res) => {
  const allAutomations = automations.list();
  const active = allAutomations.filter((a) => a.status === "active").length;
  const errored = allAutomations.filter((a) => a.status === "error").length;

  res.json({
    total: allAutomations.length,
    active,
    paused: allAutomations.filter((a) => a.status === "paused").length,
    errored,
    healthy: active - errored,
  });
});

export default router;
