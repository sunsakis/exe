import { useState, useEffect, useCallback } from "react";
import { api, type Automation, type Execution, type HealingLog } from "@/lib/api";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Select } from "@/components/ui/select";
import { StatusBadge, ExecutionStatusBadge } from "@/components/status-badge";
import { Badge } from "@/components/ui/badge";
import {
  Play,
  Pause,
  Trash2,
  Save,
  Loader2,
  RefreshCw,
  Clock,
  Wrench,
  ChevronDown,
  ChevronUp,
} from "lucide-react";

const FREQUENCY_OPTIONS = [
  { value: "30m", label: "Every 30 minutes" },
  { value: "1h", label: "Every hour" },
  { value: "6h", label: "Every 6 hours" },
  { value: "12h", label: "Every 12 hours" },
  { value: "24h", label: "Every 24 hours" },
  { value: "3d", label: "Every 3 days" },
  { value: "7d", label: "Every 7 days" },
];

interface Props {
  automationId: string | null;
  onClose: () => void;
  onUpdate: () => void;
}

export function AutomationDetail({ automationId, onClose, onUpdate }: Props) {
  const [automation, setAutomation] = useState<Automation | null>(null);
  const [executions, setExecutions] = useState<Execution[]>([]);
  const [healingLogs, setHealingLogs] = useState<HealingLog[]>([]);
  const [editPrompt, setEditPrompt] = useState("");
  const [editFrequency, setEditFrequency] = useState("");
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [running, setRunning] = useState(false);
  const [expandedExec, setExpandedExec] = useState<string | null>(null);
  const [showHealing, setShowHealing] = useState(false);
  const [tab, setTab] = useState<"results" | "healing">("results");

  const load = useCallback(async () => {
    if (!automationId) return;
    const [a, execs, healing] = await Promise.all([
      api.automations.get(automationId),
      api.executions.list(automationId),
      api.healing.list(automationId),
    ]);
    setAutomation(a);
    setExecutions(execs);
    setHealingLogs(healing);
    setEditPrompt(a.prompt);
    setEditFrequency(a.frequency);
    setDirty(false);
  }, [automationId]);

  useEffect(() => {
    load();
  }, [load]);

  const handleSave = async () => {
    if (!automation) return;
    setSaving(true);
    try {
      await api.automations.update(automation.id, {
        prompt: editPrompt,
        frequency: editFrequency,
      });
      await load();
      onUpdate();
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async () => {
    if (!automation) return;
    const newStatus = automation.status === "active" ? "paused" : "active";
    await api.automations.update(automation.id, { status: newStatus });
    await load();
    onUpdate();
  };

  const handleRun = async () => {
    if (!automation) return;
    setRunning(true);
    try {
      await api.automations.run(automation.id);
      await load();
      onUpdate();
    } catch {
      await load();
    } finally {
      setRunning(false);
    }
  };

  const handleDelete = async () => {
    if (!automation) return;
    await api.automations.delete(automation.id);
    onUpdate();
    onClose();
  };

  if (!automationId) return null;

  return (
    <Dialog open={!!automationId} onOpenChange={() => onClose()}>
      <DialogContent onClose={onClose} className="max-w-2xl max-h-[85vh] overflow-y-auto">
        {!automation ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <>
            <DialogHeader>
              <div className="flex items-center justify-between">
                <DialogTitle className="text-lg pr-8">{automation.title}</DialogTitle>
                <StatusBadge status={automation.status} />
              </div>
            </DialogHeader>

            {/* Prompt editor */}
            <div className="mt-4 space-y-3">
              <label className="text-sm font-medium text-muted-foreground">Prompt</label>
              <Textarea
                value={editPrompt}
                onChange={(e) => {
                  setEditPrompt(e.target.value);
                  setDirty(true);
                }}
                rows={3}
                className="resize-none"
              />

              <div className="flex items-center gap-3">
                <span className="text-sm text-muted-foreground">Frequency:</span>
                <Select
                  options={FREQUENCY_OPTIONS}
                  value={editFrequency}
                  onChange={(e) => {
                    setEditFrequency(e.target.value);
                    setDirty(true);
                  }}
                  className="w-48"
                />
              </div>

              {/* Action buttons */}
              <div className="flex items-center gap-2 pt-1">
                {dirty && (
                  <Button size="sm" onClick={handleSave} disabled={saving}>
                    {saving ? <Loader2 className="mr-1 h-3 w-3 animate-spin" /> : <Save className="mr-1 h-3 w-3" />}
                    Save
                  </Button>
                )}
                <Button size="sm" variant="outline" onClick={handleRun} disabled={running}>
                  {running ? <Loader2 className="mr-1 h-3 w-3 animate-spin" /> : <Play className="mr-1 h-3 w-3" />}
                  Run Now
                </Button>
                <Button size="sm" variant="outline" onClick={handleToggle}>
                  {automation.status === "active" ? (
                    <><Pause className="mr-1 h-3 w-3" />Pause</>
                  ) : (
                    <><Play className="mr-1 h-3 w-3" />Resume</>
                  )}
                </Button>
                <Button size="sm" variant="outline" onClick={load}>
                  <RefreshCw className="mr-1 h-3 w-3" />
                </Button>
                <div className="flex-1" />
                <Button size="sm" variant="destructive" onClick={handleDelete}>
                  <Trash2 className="mr-1 h-3 w-3" />
                  Delete
                </Button>
              </div>
            </div>

            {/* Tabs */}
            <div className="flex gap-1 mt-6 border-b border-border">
              <button
                className={`px-3 py-2 text-sm font-medium transition-colors cursor-pointer ${
                  tab === "results"
                    ? "text-foreground border-b-2 border-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
                onClick={() => setTab("results")}
              >
                <Clock className="inline h-3 w-3 mr-1" />
                Executions ({executions.length})
              </button>
              <button
                className={`px-3 py-2 text-sm font-medium transition-colors cursor-pointer ${
                  tab === "healing"
                    ? "text-foreground border-b-2 border-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
                onClick={() => {
                  setTab("healing");
                  setShowHealing(true);
                }}
              >
                <Wrench className="inline h-3 w-3 mr-1" />
                Self-Healing ({healingLogs.length})
              </button>
            </div>

            {/* Executions list */}
            {tab === "results" && (
              <div className="space-y-2 mt-3 max-h-64 overflow-y-auto">
                {executions.length === 0 ? (
                  <p className="text-sm text-muted-foreground py-4 text-center">
                    No executions yet. Click "Run Now" to trigger the first one.
                  </p>
                ) : (
                  executions.map((exec) => (
                    <div
                      key={exec.id}
                      className="border border-border rounded-lg p-3 text-sm"
                    >
                      <div
                        className="flex items-center justify-between cursor-pointer"
                        onClick={() =>
                          setExpandedExec(expandedExec === exec.id ? null : exec.id)
                        }
                      >
                        <div className="flex items-center gap-2">
                          <ExecutionStatusBadge status={exec.status} />
                          <span className="text-muted-foreground text-xs">
                            {new Date(exec.started_at + "Z").toLocaleString()}
                          </span>
                          {exec.tokens_used > 0 && (
                            <span className="text-xs text-muted-foreground">
                              {exec.tokens_used.toLocaleString()} tokens
                            </span>
                          )}
                        </div>
                        {expandedExec === exec.id ? (
                          <ChevronUp className="h-4 w-4 text-muted-foreground" />
                        ) : (
                          <ChevronDown className="h-4 w-4 text-muted-foreground" />
                        )}
                      </div>
                      {expandedExec === exec.id && (
                        <div className="mt-3 pt-3 border-t border-border">
                          {exec.result ? (
                            <div
                              className="prose prose-sm prose-invert max-w-none text-sm leading-relaxed whitespace-pre-wrap"
                              dangerouslySetInnerHTML={{
                                __html: simpleMarkdown(exec.result),
                              }}
                            />
                          ) : exec.error ? (
                            <p className="text-destructive text-xs">{exec.error}</p>
                          ) : (
                            <p className="text-muted-foreground text-xs">Running...</p>
                          )}
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            )}

            {/* Healing logs */}
            {tab === "healing" && showHealing && (
              <div className="space-y-2 mt-3 max-h-64 overflow-y-auto">
                {healingLogs.length === 0 ? (
                  <p className="text-sm text-muted-foreground py-4 text-center">
                    No healing events. Everything has been running smoothly.
                  </p>
                ) : (
                  healingLogs.map((log) => (
                    <div key={log.id} className="border border-border rounded-lg p-3 text-sm">
                      <div className="flex items-center gap-2 mb-1">
                        <Badge variant={log.succeeded ? "success" : "destructive"} className="text-[10px]">
                          {log.succeeded ? "Healed" : "Failed"}
                        </Badge>
                        <span className="text-xs text-muted-foreground">
                          {new Date(log.created_at + "Z").toLocaleString()}
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground"><strong>Issue:</strong> {log.issue}</p>
                      <p className="text-xs text-muted-foreground"><strong>Resolution:</strong> {log.resolution}</p>
                    </div>
                  ))
                )}
              </div>
            )}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function simpleMarkdown(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/^### (.+)$/gm, '<h4 class="font-semibold text-foreground mt-3 mb-1">$1</h4>')
    .replace(/^## (.+)$/gm, '<h3 class="font-semibold text-foreground mt-4 mb-1 text-base">$1</h3>')
    .replace(/^# (.+)$/gm, '<h2 class="font-bold text-foreground mt-4 mb-2 text-lg">$1</h2>')
    .replace(/\*\*(.+?)\*\*/g, '<strong class="text-foreground">$1</strong>')
    .replace(/^- (.+)$/gm, '<li class="ml-4">$1</li>')
    .replace(/\n/g, "<br />");
}
