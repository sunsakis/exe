import { type Automation } from "@/lib/api";
import { Card, CardContent } from "@/components/ui/card";
import { StatusBadge } from "@/components/status-badge";
import { Clock, Calendar, Zap } from "lucide-react";
import { cn } from "@/lib/utils";

function timeAgo(date: string): string {
  const now = Date.now();
  const then = new Date(date + "Z").getTime();
  const diff = now - then;
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

function frequencyLabel(freq: string): string {
  const match = freq.match(/^(\d+)(m|h|d)$/);
  if (!match) return freq;
  const [, n, unit] = match;
  const labels: Record<string, string> = { m: "min", h: "hr", d: "day" };
  return `Every ${n} ${labels[unit]}${parseInt(n) > 1 ? "s" : ""}`;
}

interface Props {
  automation: Automation;
  onClick: () => void;
}

export function AutomationCard({ automation, onClick }: Props) {
  const lastExec = automation.last_execution;
  const hasResult = lastExec?.status === "completed" && lastExec.result;
  const preview = hasResult
    ? lastExec.result!.replace(/[#*_`]/g, "").slice(0, 120) + "..."
    : null;

  return (
    <Card
      className={cn(
        "cursor-pointer transition-all hover:border-muted-foreground/30 hover:shadow-lg group",
        automation.status === "error" && "border-destructive/30"
      )}
      onClick={onClick}
    >
      <CardContent className="p-5">
        <div className="flex items-start justify-between gap-3 mb-3">
          <div className="flex items-center gap-2 min-w-0">
            <Zap className="h-4 w-4 text-warning shrink-0" />
            <h3 className="font-medium text-sm truncate">{automation.title}</h3>
          </div>
          <StatusBadge status={automation.status} />
        </div>

        {preview && (
          <p className="text-xs text-muted-foreground mb-3 line-clamp-2 leading-relaxed">
            {preview}
          </p>
        )}

        <div className="flex items-center gap-4 text-xs text-muted-foreground">
          <span className="flex items-center gap-1">
            <Clock className="h-3 w-3" />
            {frequencyLabel(automation.frequency)}
          </span>
          {lastExec && (
            <span className="flex items-center gap-1">
              <Calendar className="h-3 w-3" />
              {timeAgo(lastExec.started_at)}
            </span>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
