import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ScrollText, CheckCircle, AlertTriangle, Clock, Filter } from "lucide-react";
import { api } from "../store/authStore";
import { format } from "date-fns";

const ACTION_COLOR: Record<string, string> = {
  agent_decision: "text-blue-400 bg-blue-400/10",
  human_review: "text-purple-400 bg-purple-400/10",
  compliance_check: "text-amber-400 bg-amber-400/10",
  risk_score: "text-orange-400 bg-orange-400/10",
  document_upload: "text-emerald-400 bg-emerald-400/10",
  trade_execution: "text-red-400 bg-red-400/10",
};

export default function AuditLog() {
  const [page, setPage] = useState(1);
  const [actionFilter, setActionFilter] = useState("");

  const { data, isLoading } = useQuery({
    queryKey: ["audit-logs", page, actionFilter],
    queryFn: () =>
      api.get(`/api/v1/audit/logs?page=${page}&per_page=20${actionFilter ? `&action=${actionFilter}` : ""}`)
        .then(r => r.data),
  });

  const logs = data?.logs || [];

  return (
    <div className="p-8">
      <div className="mb-8 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-white">Audit Log</h1>
          <p className="text-sm text-gray-400 mt-1">Full immutable trace of all AI decisions</p>
        </div>
        <select
          value={actionFilter}
          onChange={e => { setActionFilter(e.target.value); setPage(1); }}
          className="bg-gray-900 border border-gray-800 rounded-lg px-3 py-2 text-sm text-gray-200 outline-none"
        >
          <option value="">All Actions</option>
          <option value="agent_decision">Agent Decision</option>
          <option value="compliance_check">Compliance Check</option>
          <option value="risk_score">Risk Score</option>
          <option value="human_review">Human Review</option>
        </select>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center h-48 text-gray-500 text-sm">Loading logs...</div>
      ) : logs.length === 0 ? (
        <div className="flex flex-col items-center justify-center h-48 text-gray-500">
          <ScrollText size={32} className="mb-3 text-gray-600" />
          <p className="text-sm">No audit logs yet</p>
        </div>
      ) : (
        <>
          <div className="bg-gray-900 border border-gray-800 rounded-xl overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-800 text-xs text-gray-500 uppercase tracking-wider">
                  <th className="text-left px-5 py-3">Action</th>
                  <th className="text-left px-5 py-3">Agent</th>
                  <th className="text-left px-5 py-3">Confidence</th>
                  <th className="text-left px-5 py-3">Escalated</th>
                  <th className="text-left px-5 py-3">Decision</th>
                  <th className="text-left px-5 py-3">Latency</th>
                  <th className="text-left px-5 py-3">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-800">
                {logs.map((log: any) => (
                  <tr key={log.id} className="hover:bg-gray-800/30 transition-colors">
                    <td className="px-5 py-3">
                      <span className={`text-xs px-2 py-0.5 rounded-full capitalize ${ACTION_COLOR[log.action] || "text-gray-400 bg-gray-400/10"}`}>
                        {log.action?.replace(/_/g, " ")}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-xs text-gray-400 capitalize">{log.agent}</td>
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-2">
                        <div className="w-16 bg-gray-800 rounded-full h-1.5">
                          <div
                            className="h-1.5 rounded-full"
                            style={{
                              width: `${(log.confidence || 0) * 100}%`,
                              background: log.confidence > 0.8 ? "#10b981" : log.confidence > 0.6 ? "#f59e0b" : "#ef4444",
                            }}
                          />
                        </div>
                        <span className="text-xs text-gray-400">{((log.confidence || 0) * 100).toFixed(0)}%</span>
                      </div>
                    </td>
                    <td className="px-5 py-3">
                      {log.escalated ? (
                        <AlertTriangle size={14} className="text-amber-400" />
                      ) : (
                        <CheckCircle size={14} className="text-emerald-400" />
                      )}
                    </td>
                    <td className="px-5 py-3 text-xs text-gray-400 capitalize">
                      {log.human_decision || "—"}
                    </td>
                    <td className="px-5 py-3 text-xs text-gray-400">
                      {log.latency_ms ? `${log.latency_ms.toFixed(0)}ms` : "—"}
                    </td>
                    <td className="px-5 py-3 text-xs text-gray-500">
                      {format(new Date(log.created_at), "MMM d, HH:mm")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          <div className="flex items-center justify-between mt-4">
            <p className="text-xs text-gray-500">Page {page}</p>
            <div className="flex gap-2">
              <button
                onClick={() => setPage(p => Math.max(1, p - 1))}
                disabled={page === 1}
                className="px-3 py-1.5 text-xs bg-gray-800 text-gray-400 rounded-lg hover:bg-gray-700 disabled:opacity-40 transition-colors"
              >
                Previous
              </button>
              <button
                onClick={() => setPage(p => p + 1)}
                disabled={logs.length < 20}
                className="px-3 py-1.5 text-xs bg-gray-800 text-gray-400 rounded-lg hover:bg-gray-700 disabled:opacity-40 transition-colors"
              >
                Next
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
