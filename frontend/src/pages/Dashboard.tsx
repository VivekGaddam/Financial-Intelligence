import { useQuery } from "@tanstack/react-query";
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from "recharts";
import { ShieldCheck, AlertTriangle, FileText, Activity, TrendingUp, Clock } from "lucide-react";
import { api } from "../store/authStore";
import { format } from "date-fns";

const COLORS = ["#3b82f6", "#10b981", "#f59e0b", "#ef4444"];

const MOCK_ACTIVITY = [
  { time: "00:00", queries: 2, risk: 0.3 },
  { time: "04:00", queries: 5, risk: 0.25 },
  { time: "08:00", queries: 18, risk: 0.45 },
  { time: "12:00", queries: 32, risk: 0.38 },
  { time: "16:00", queries: 25, risk: 0.52 },
  { time: "20:00", queries: 12, risk: 0.40 },
];

const RISK_DIST = [
  { name: "Low", value: 42 },
  { name: "Medium", value: 31 },
  { name: "High", value: 19 },
  { name: "Critical", value: 8 },
];

export default function Dashboard() {
  const { data: stats } = useQuery({
    queryKey: ["audit-stats"],
    queryFn: () => api.get("/api/v1/audit/stats").then(r => r.data),
    refetchInterval: 30000,
  });

  const statCards = [
    {
      label: "Total Decisions",
      value: stats?.total_decisions ?? "—",
      icon: Activity,
      color: "blue",
      sub: "AI agent decisions today",
    },
    {
      label: "Avg Confidence",
      value: stats ? `${(stats.average_confidence * 100).toFixed(1)}%` : "—",
      icon: ShieldCheck,
      color: "emerald",
      sub: "Across all agent outputs",
    },
    {
      label: "Pending Reviews",
      value: stats?.pending_reviews ?? "—",
      icon: Clock,
      color: "amber",
      sub: "Awaiting human approval",
    },
    {
      label: "Escalation Rate",
      value: stats ? `${(stats.escalation_rate * 100).toFixed(1)}%` : "—",
      icon: AlertTriangle,
      color: "red",
      sub: "Low-confidence escalations",
    },
  ];

  return (
    <div className="p-8">
      <div className="mb-8">
        <h1 className="text-2xl font-semibold text-white">Dashboard</h1>
        <p className="text-sm text-gray-400 mt-1">{format(new Date(), "EEEE, MMMM d yyyy")} · Enterprise Financial Intelligence</p>
      </div>

      {/* Stat Cards */}
      <div className="grid grid-cols-4 gap-4 mb-8">
        {statCards.map(({ label, value, icon: Icon, color, sub }) => (
          <div key={label} className="bg-gray-900 border border-gray-800 rounded-xl p-5">
            <div className="flex items-start justify-between mb-3">
              <p className="text-xs text-gray-400">{label}</p>
              <div className={`w-8 h-8 rounded-lg flex items-center justify-center bg-${color}-500/10`}>
                <Icon size={15} className={`text-${color}-400`} />
              </div>
            </div>
            <p className="text-2xl font-semibold text-white mb-1">{value}</p>
            <p className="text-xs text-gray-500">{sub}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-3 gap-6">
        {/* Activity Chart */}
        <div className="col-span-2 bg-gray-900 border border-gray-800 rounded-xl p-5">
          <p className="text-sm font-medium text-gray-300 mb-4">Agent Activity (24h)</p>
          <ResponsiveContainer width="100%" height={200}>
            <AreaChart data={MOCK_ACTIVITY}>
              <defs>
                <linearGradient id="q" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                </linearGradient>
              </defs>
              <XAxis dataKey="time" tick={{ fill: "#6b7280", fontSize: 11 }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fill: "#6b7280", fontSize: 11 }} axisLine={false} tickLine={false} />
              <Tooltip
                contentStyle={{ background: "#111827", border: "1px solid #1f2937", borderRadius: 8, fontSize: 12 }}
                labelStyle={{ color: "#9ca3af" }}
              />
              <Area type="monotone" dataKey="queries" stroke="#3b82f6" fill="url(#q)" strokeWidth={2} />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        {/* Risk Distribution */}
        <div className="bg-gray-900 border border-gray-800 rounded-xl p-5">
          <p className="text-sm font-medium text-gray-300 mb-4">Risk Distribution</p>
          <ResponsiveContainer width="100%" height={160}>
            <PieChart>
              <Pie data={RISK_DIST} cx="50%" cy="50%" innerRadius={50} outerRadius={70} dataKey="value">
                {RISK_DIST.map((_, i) => (
                  <Cell key={i} fill={COLORS[i]} />
                ))}
              </Pie>
              <Tooltip
                contentStyle={{ background: "#111827", border: "1px solid #1f2937", borderRadius: 8, fontSize: 12 }}
              />
            </PieChart>
          </ResponsiveContainer>
          <div className="grid grid-cols-2 gap-1 mt-2">
            {RISK_DIST.map((d, i) => (
              <div key={d.name} className="flex items-center gap-1.5 text-xs text-gray-400">
                <div className="w-2 h-2 rounded-full" style={{ background: COLORS[i] }} />
                {d.name}: {d.value}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
