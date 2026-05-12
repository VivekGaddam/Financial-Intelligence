import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { CheckCircle, XCircle, Edit3, Clock, AlertTriangle, ChevronDown, ChevronUp } from "lucide-react";
import { api } from "../store/authStore";
import toast from "react-hot-toast";
import { format } from "date-fns";

interface ReviewItem {
  id: string;
  audit_log_id: string;
  reason: string;
  priority: string;
  status: string;
  created_at: string;
}

interface DecisionPayload {
  decision: string;
  notes: string;
  modified_output?: object;
}

const PRIORITY_COLOR: Record<string, string> = {
  high: "text-red-400 bg-red-400/10",
  medium: "text-amber-400 bg-amber-400/10",
  low: "text-emerald-400 bg-emerald-400/10",
};

export default function HumanReview() {
  const qc = useQueryClient();
  const [expanded, setExpanded] = useState<string | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [statusFilter, setStatusFilter] = useState("pending");

  const { data, isLoading } = useQuery({
    queryKey: ["review-queue", statusFilter],
    queryFn: () => api.get(`/api/v1/audit/review-queue?status=${statusFilter}`).then(r => r.data),
    refetchInterval: 15000,
  });

  const decideMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: DecisionPayload }) =>
      api.post(`/api/v1/audit/review-queue/${id}/decide`, payload).then(r => r.data),
    onSuccess: (_, { payload }) => {
      toast.success(`Decision submitted: ${payload.decision}`);
      qc.invalidateQueries({ queryKey: ["review-queue"] });
      qc.invalidateQueries({ queryKey: ["audit-stats"] });
    },
    onError: () => toast.error("Failed to submit decision"),
  });

  const decide = (id: string, decision: string) => {
    decideMutation.mutate({
      id,
      payload: { decision, notes: notes[id] || "" },
    });
  };

  const items: ReviewItem[] = data?.items || [];

  return (
    <div className="p-8">
      <div className="mb-8 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-white">Human Review Queue</h1>
          <p className="text-sm text-gray-400 mt-1">
            AI decisions escalated for human approval · Confidence-based escalation
          </p>
        </div>
        <div className="flex gap-2">
          {["pending", "approved", "rejected"].map(s => (
            <button
              key={s}
              onClick={() => setStatusFilter(s)}
              className={`px-3 py-1.5 rounded-lg text-xs capitalize transition-colors ${
                statusFilter === s
                  ? "bg-blue-600 text-white"
                  : "bg-gray-800 text-gray-400 hover:text-gray-200"
              }`}
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      {/* Stats bar */}
      <div className="grid grid-cols-3 gap-4 mb-6">
        {[
          { label: "Pending", value: data?.total ?? "—", icon: Clock, color: "amber" },
          { label: "High Priority", value: items.filter(i => i.priority === "high").length, icon: AlertTriangle, color: "red" },
          { label: "Reviewed Today", value: "—", icon: CheckCircle, color: "emerald" },
        ].map(({ label, value, icon: Icon, color }) => (
          <div key={label} className="bg-gray-900 border border-gray-800 rounded-xl px-5 py-4 flex items-center gap-4">
            <div className={`w-9 h-9 rounded-lg bg-${color}-500/10 flex items-center justify-center`}>
              <Icon size={16} className={`text-${color}-400`} />
            </div>
            <div>
              <p className="text-xl font-semibold text-white">{value}</p>
              <p className="text-xs text-gray-400">{label}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Review Items */}
      {isLoading ? (
        <div className="flex items-center justify-center h-48 text-gray-500 text-sm">Loading queue...</div>
      ) : items.length === 0 ? (
        <div className="flex flex-col items-center justify-center h-48 text-gray-500">
          <CheckCircle size={32} className="text-emerald-400 mb-3" />
          <p className="text-sm">No items in queue</p>
        </div>
      ) : (
        <div className="space-y-3">
          {items.map(item => (
            <div key={item.id} className="bg-gray-900 border border-gray-800 rounded-xl overflow-hidden">
              {/* Item header */}
              <div
                className="flex items-center gap-4 px-5 py-4 cursor-pointer hover:bg-gray-800/50 transition-colors"
                onClick={() => setExpanded(expanded === item.id ? null : item.id)}
              >
                <span className={`text-xs px-2 py-0.5 rounded-full font-medium capitalize ${PRIORITY_COLOR[item.priority]}`}>
                  {item.priority}
                </span>
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-gray-200 truncate">{item.reason}</p>
                  <p className="text-xs text-gray-500 mt-0.5">
                    {format(new Date(item.created_at), "MMM d, HH:mm")} · ID: {item.id.slice(0, 8)}
                  </p>
                </div>
                <span className={`text-xs px-2 py-0.5 rounded-full capitalize ${
                  item.status === "pending"
                    ? "bg-amber-400/10 text-amber-400"
                    : item.status === "approved"
                    ? "bg-emerald-400/10 text-emerald-400"
                    : "bg-red-400/10 text-red-400"
                }`}>
                  {item.status}
                </span>
                {expanded === item.id ? <ChevronUp size={14} className="text-gray-500" /> : <ChevronDown size={14} className="text-gray-500" />}
              </div>

              {/* Expanded decision panel */}
              {expanded === item.id && item.status === "pending" && (
                <div className="border-t border-gray-800 px-5 py-4 bg-gray-900/50">
                  <p className="text-xs text-gray-400 mb-2">Reviewer Notes</p>
                  <textarea
                    value={notes[item.id] || ""}
                    onChange={e => setNotes(prev => ({ ...prev, [item.id]: e.target.value }))}
                    placeholder="Add notes about this decision..."
                    className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-gray-200 placeholder-gray-500 outline-none resize-none focus:border-blue-500 transition-colors"
                    rows={3}
                  />
                  <div className="flex gap-3 mt-3">
                    <button
                      onClick={() => decide(item.id, "approved")}
                      disabled={decideMutation.isPending}
                      className="flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-sm rounded-lg transition-colors disabled:opacity-50"
                    >
                      <CheckCircle size={14} />
                      Approve
                    </button>
                    <button
                      onClick={() => decide(item.id, "rejected")}
                      disabled={decideMutation.isPending}
                      className="flex items-center gap-2 px-4 py-2 bg-red-600 hover:bg-red-500 text-white text-sm rounded-lg transition-colors disabled:opacity-50"
                    >
                      <XCircle size={14} />
                      Reject
                    </button>
                    <button
                      onClick={() => decide(item.id, "modified")}
                      disabled={decideMutation.isPending}
                      className="flex items-center gap-2 px-4 py-2 bg-gray-700 hover:bg-gray-600 text-gray-200 text-sm rounded-lg transition-colors disabled:opacity-50"
                    >
                      <Edit3 size={14} />
                      Modify & Approve
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
