import cron from "node-cron";
import { automations, type Automation } from "./db.js";
import { runAutomation, validateResult } from "./engine.js";
import { v4 as uuid } from "uuid";
import { healingLogs } from "./db.js";

const scheduledJobs = new Map<string, cron.ScheduledTask>();

export function frequencyToCron(frequency: string): string {
  const match = frequency.match(/^(\d+)(m|h|d)$/);
  if (!match) return "0 */24 * * *"; // default: every 24h

  const [, numStr, unit] = match;
  const num = parseInt(numStr, 10);

  switch (unit) {
    case "m": return `*/${num} * * * *`;
    case "h": return `0 */${num} * * *`;
    case "d": return `0 9 */${num} * *`; // run at 9am
    default: return "0 */24 * * *";
  }
}

export function scheduleAutomation(automation: Automation) {
  // Remove existing job if any
  unscheduleAutomation(automation.id);

  if (automation.status !== "active") return;

  const task = cron.schedule(automation.cron, async () => {
    console.log(`[scheduler] Running automation "${automation.title}" (${automation.id})`);
    try {
      const result = await runAutomation(automation);
      const validation = validateResult(result);
      if (!validation.valid) {
        console.warn(`[scheduler] Result validation failed for "${automation.title}": ${validation.issue}`);
        healingLogs.create({
          id: uuid(),
          automation_id: automation.id,
          execution_id: null,
          issue: validation.issue!,
          resolution: "Flagged for review - result quality below threshold",
          succeeded: 0,
        });
      }
    } catch (err) {
      console.error(`[scheduler] Automation "${automation.title}" failed:`, err);
    }
  });

  scheduledJobs.set(automation.id, task);
  console.log(`[scheduler] Scheduled "${automation.title}" with cron: ${automation.cron}`);
}

export function unscheduleAutomation(id: string) {
  const existing = scheduledJobs.get(id);
  if (existing) {
    existing.stop();
    scheduledJobs.delete(id);
  }
}

export function initScheduler() {
  const allAutomations = automations.list();
  for (const a of allAutomations) {
    if (a.status === "active") {
      scheduleAutomation(a);
    }
  }
  console.log(`[scheduler] Initialized ${allAutomations.filter((a) => a.status === "active").length} automation(s)`);
}

export function getScheduledIds(): string[] {
  return Array.from(scheduledJobs.keys());
}
