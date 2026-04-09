import { useState } from "react";
import { useAutomations, useStats } from "@/hooks/use-automations";
import { AutomationCard } from "@/components/automation-card";
import { CreateAutomation } from "@/components/create-automation";
import { AutomationDetail } from "@/components/automation-detail";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Plus,
  Zap,
  Activity,
  Pause,
  AlertTriangle,
  RefreshCw,
} from "lucide-react";

export function Dashboard() {
  const { automations, loading, error, refresh } = useAutomations();
  const stats = useStats();
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b border-border sticky top-0 bg-background/80 backdrop-blur-sm z-40">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="h-8 w-8 rounded-lg bg-gradient-to-br from-warning to-orange-600 flex items-center justify-center">
              <Zap className="h-4 w-4 text-black" />
            </div>
            <h1 className="text-xl font-bold tracking-tight">exe</h1>
            <span className="text-xs text-muted-foreground hidden sm:inline">
              natural language automations
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="icon" onClick={refresh}>
              <RefreshCw className="h-4 w-4" />
            </Button>
            <Button onClick={() => setCreateOpen(true)}>
              <Plus className="mr-2 h-4 w-4" />
              New Automation
            </Button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-6 py-8">
        {/* Stats bar */}
        {stats && stats.total > 0 && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-8">
            <StatCard icon={Zap} label="Total" value={stats.total} />
            <StatCard icon={Activity} label="Active" value={stats.active} color="text-success" />
            <StatCard icon={Pause} label="Paused" value={stats.paused} color="text-muted-foreground" />
            <StatCard icon={AlertTriangle} label="Errors" value={stats.errored} color="text-destructive" />
          </div>
        )}

        {/* Loading state */}
        {loading && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-36 rounded-xl" />
            ))}
          </div>
        )}

        {/* Error state */}
        {error && (
          <div className="text-center py-12">
            <AlertTriangle className="h-8 w-8 text-destructive mx-auto mb-3" />
            <p className="text-muted-foreground mb-4">{error}</p>
            <Button variant="outline" onClick={refresh}>
              <RefreshCw className="mr-2 h-4 w-4" />
              Retry
            </Button>
          </div>
        )}

        {/* Empty state */}
        {!loading && !error && automations.length === 0 && (
          <div className="text-center py-20">
            <div className="h-16 w-16 rounded-2xl bg-secondary flex items-center justify-center mx-auto mb-6">
              <Zap className="h-8 w-8 text-muted-foreground" />
            </div>
            <h2 className="text-xl font-semibold mb-2">No automations yet</h2>
            <p className="text-muted-foreground mb-6 max-w-md mx-auto">
              Type what you want automated in natural language. We'll run it on your
              schedule and self-heal if anything breaks.
            </p>
            <Button size="lg" onClick={() => setCreateOpen(true)}>
              <Plus className="mr-2 h-5 w-5" />
              Create Your First Automation
            </Button>
          </div>
        )}

        {/* Automation grid */}
        {!loading && automations.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {automations.map((a) => (
              <AutomationCard
                key={a.id}
                automation={a}
                onClick={() => setSelectedId(a.id)}
              />
            ))}
          </div>
        )}
      </main>

      {/* Dialogs */}
      <CreateAutomation
        open={createOpen}
        onOpenChange={setCreateOpen}
        onCreated={refresh}
      />
      <AutomationDetail
        automationId={selectedId}
        onClose={() => setSelectedId(null)}
        onUpdate={refresh}
      />
    </div>
  );
}

function StatCard({
  icon: Icon,
  label,
  value,
  color,
}: {
  icon: React.ElementType;
  label: string;
  value: number;
  color?: string;
}) {
  return (
    <div className="border border-border rounded-xl p-4 bg-card">
      <div className="flex items-center gap-2 mb-1">
        <Icon className={`h-4 w-4 ${color ?? "text-muted-foreground"}`} />
        <span className="text-xs text-muted-foreground">{label}</span>
      </div>
      <p className={`text-2xl font-bold ${color ?? ""}`}>{value}</p>
    </div>
  );
}
