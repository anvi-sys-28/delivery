import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Megaphone, CheckCheck } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { LoadingBlock } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { timeAgo } from "@/lib/utils";

export function NotificationsPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [form, setForm] = useState({ title: "", body: "", audience: "ALL" });

  const { data, isLoading } = useQuery({
    queryKey: ["notifications", "page"],
    queryFn: () => api.notifications(),
  });

  const broadcast = useMutation({
    mutationFn: () => api.generic<{ recipients: number }>("POST", "/api/v1/notifications/broadcast", form),
    onSuccess: (result) => {
      toast({ title: "Broadcast queued", description: `${result.recipients} recipients will receive the push and in-app notification.` });
      setForm({ title: "", body: "", audience: "ALL" });
    },
    onError: (err) => toast({ title: "Broadcast failed", description: err instanceof ApiError ? err.message : "Try again", tone: "error" }),
  });

  const markAll = useMutation({
    mutationFn: () => api.generic("POST", "/api/v1/notifications/read-all"),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["notifications"] }),
  });

  return (
    <div>
      <PageHeader title="Notifications" description="Push and in-app messaging to customers, businesses and partners." />
      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Send a broadcast</CardTitle>
              <p className="mt-0.5 text-xs text-muted-foreground">Push delivery requires FCM credentials configured on the API.</p>
            </div>
            <Megaphone className="h-4 w-4 text-slate-400" />
          </CardHeader>
          <CardContent className="space-y-3">
            <div>
              <Label>Audience</Label>
              <Select value={form.audience} onChange={(event) => setForm({ ...form, audience: event.target.value })}>
                {["ALL", "CUSTOMERS", "BUSINESS", "PARTNERS"].map((value) => (
                  <option key={value}>{value}</option>
                ))}
              </Select>
            </div>
            <div>
              <Label>Title</Label>
              <Input value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} maxLength={120} />
            </div>
            <div>
              <Label>Message</Label>
              <Textarea value={form.body} onChange={(event) => setForm({ ...form, body: event.target.value })} maxLength={600} />
            </div>
            <Button
              className="w-full"
              loading={broadcast.isPending}
              disabled={form.title.trim().length < 2 || form.body.trim().length < 2}
              onClick={() => broadcast.mutate()}
            >
              Send broadcast
            </Button>
            <p className="text-[11px] text-muted-foreground">
              In-app notifications are always stored. Push is sent only when the FCM adapter is configured; otherwise delivery is
              skipped and logged, never faked.
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Your notifications</CardTitle>
            <Button variant="ghost" size="sm" loading={markAll.isPending} onClick={() => markAll.mutate()}>
              <CheckCheck className="h-3.5 w-3.5" /> Mark all read
            </Button>
          </CardHeader>
          <div className="max-h-[520px] divide-y overflow-y-auto scroll-thin">
            {isLoading ? <LoadingBlock /> : null}
            {(data?.items ?? []).length === 0 && !isLoading ? (
              <p className="px-4 py-8 text-center text-xs text-muted-foreground">No notifications.</p>
            ) : null}
            {(data?.items ?? []).map((notification) => (
              <button
                key={notification.id}
                type="button"
                onClick={async () => {
                  await api.markNotificationRead(notification.id);
                  void queryClient.invalidateQueries({ queryKey: ["notifications"] });
                }}
                className={`flex w-full items-start gap-2 px-4 py-3 text-left transition hover:bg-slate-50 ${notification.isRead ? "" : "bg-accent/20"}`}
              >
                <span className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${notification.isRead ? "bg-slate-300" : "bg-primary"}`} />
                <div className="min-w-0">
                  <p className="text-xs font-medium text-slate-900">{notification.title}</p>
                  <p className="text-xs text-slate-600">{notification.body}</p>
                  <p className="mt-0.5 text-[10px] text-muted-foreground">
                    <Badge tone="neutral">{notification.type}</Badge> {timeAgo(notification.createdAt)}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
