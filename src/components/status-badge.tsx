import { Badge } from "@/components/ui/badge";
import { Activity, Pause, AlertTriangle, Wrench, Clock } from "lucide-react";

const STATUS_CONFIG: Record<string, { variant: "success" | "secondary" | "destructive" | "healing" | "warning"; icon: React.ElementType; label: string }> = {
  active: { variant: "success", icon: Activity, label: "Active" },
  paused: { variant: "secondary", icon: Pause, label: "Paused" },
  error: { variant: "destructive", icon: AlertTriangle, label: "Error" },
  healing: { variant: "healing", icon: Wrench, label: "Healing" },
  pending: { variant: "warning", icon: Clock, label: "Pending" },
};

export function StatusBadge({ status }: { status: string }) {
  const config = STATUS_CONFIG[status] ?? STATUS_CONFIG.pending;
  const Icon = config.icon;

  return (
    <Badge variant={config.variant} className="gap-1">
      <Icon className="h-3 w-3" />
      {config.label}
    </Badge>
  );
}

export function ExecutionStatusBadge({ status }: { status: string }) {
  if (status === "completed") {
    return <Badge variant="success" className="gap-1"><Activity className="h-3 w-3" />Completed</Badge>;
  }
  if (status === "failed") {
    return <Badge variant="destructive" className="gap-1"><AlertTriangle className="h-3 w-3" />Failed</Badge>;
  }
  return <Badge variant="warning" className="gap-1"><Clock className="h-3 w-3" />Running</Badge>;
}
