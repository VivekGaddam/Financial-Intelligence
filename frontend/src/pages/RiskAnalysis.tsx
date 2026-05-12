import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from "recharts";
import { TrendingUp, ShieldAlert, Info, Loader2 } from "lucide-react";
import { api } from "../store/authStore";
import toast from "react-hot-toast";

const RISK_COLORS: Record<string, string> = {
  low: "#10b981",
  medium: "#f59e0b",
  high: "#f97316",
  critical: "#ef4444",
};

const DEFAULT_FEATURES = {
  portfolio_concentration: 0.35,
  volatility_30d: 0.18,
  beta: 1.1,
  max_drawdown: 0.22,
  sharpe_ratio: 1.3,
  sector_diversity: 0.65,
  market_cap_avg: 45000,
  pe_ratio_avg: 22,
  debt_to_equity_avg: 0.45,
  liquidity_ratio: 1.8,
};

export default function RiskAnalysis() {
  const [features, setFeatures] = useState(DEFAULT_FEATURES);
  const [result, setResult] = useState<any>(null);

  const scoreMutation = useMutation({
    mutationFn: (f: object) =>
      api.post("/api/v1/risk/score", { features: f }).then(r => r.data),
    onSuccess: setResult,
    onError: () => toast.error("Risk scoring failed"),
  });

  const shapData = result?.top_risk_drivers?.map((d: any) => ({
    name: d.feature.replace(/_/g, " "),
    value: Math.abs(d.shap_value),
    direction: d.direction,
    raw: d.shap_value,
  })) || [];

  return (
    <div className="p-8">
      <div className="mb-8">
        <h1 className="text-2xl font-semibold text-white">Risk Analysis</h1>
        <p className="text-sm text-gray-400 mt-1">SHAP-based explainable risk scoring · Auditor-ready attribution</p>
      </div>

      <div className="grid grid-cols-2 gap-6">
        {/* Input Panel */}
        <div className="bg-gray-900 border border-gray-800 rounded-xl p-6">
          <p className="text-sm font-medium text-gray-300 mb-4">Portfolio Features</p>
          <div className="space-y-3">
            {Object.entries(features).map(([key, val]) => (
              <div key={key} className="flex items-center gap-4">
                <label className="text-xs text-gray-400 w-44 capitalize flex-shrink-0">
                  {key.replace(/_/g, " ")}
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={val}
                  onChange={e => setFeatures(prev => ({ ...prev, [key]: parseFloat(e.target.value) || 0 }))}
                  className="flex-1 bg-gray-800 border border-gray-700 rounded-lg px-3 py-1.5 text-sm text-gray-200 outline-none focus:border-blue-500 transition-colors"
                />
              </div>
            ))}
          </div>
          <button
            onClick={() => scoreMutation.mutate(features)}
            disabled={scoreMutation.isPending}
            className="mt-5 w-full flex items-center justify-center gap-2 py-2.5 bg-blue-600 hover:bg-blue-500 text-white text-sm rounded-lg transition-colors disabled:opacity-50"
          >
            {scoreMutation.isPending ? <Loader2 size={14} className="animate-spin" /> : <TrendingUp size={14} />}
            {scoreMutation.isPending ? "Scoring..." : "Run Risk Score"}
          </button>
        </div>

        {/* Results Panel */}
        <div className="space-y-4">
          {result ? (
            <>
              {/* Score Card */}
              <div className="bg-gray-900 border border-gray-800 rounded-xl p-6">
                <div className="flex items-center justify-between mb-4">
                  <p className="text-sm font-medium text-gray-300">Risk Score</p>
                  <span className={`text-xs px-2.5 py-1 rounded-full font-medium capitalize`}
                    style={{
                      background: RISK_COLORS[result.risk_level] + "20",
                      color: RISK_COLORS[result.risk_level],
                    }}
                  >
                    {result.risk_level}
                  </span>
                </div>
                <div className="flex items-end gap-3 mb-4">
                  <p className="text-4xl font-bold text-white">{(result.risk_score * 100).toFixed(1)}%</p>
                  <p className="text-sm text-gray-500 mb-1">risk probability</p>
                </div>
                {/* Score bar */}
                <div className="w-full bg-gray-800 rounded-full h-2">
                  <div
                    className="h-2 rounded-full transition-all"
                    style={{
                      width: `${result.risk_score * 100}%`,
                      background: RISK_COLORS[result.risk_level],
                    }}
                  />
                </div>
                <div className="flex justify-between text-xs text-gray-500 mt-1">
                  <span>0% Low</span>
                  <span>Confidence: {(result.confidence * 100).toFixed(0)}%</span>
                  <span>100% Critical</span>
                </div>
              </div>

              {/* SHAP Chart */}
              <div className="bg-gray-900 border border-gray-800 rounded-xl p-6">
                <div className="flex items-center gap-2 mb-4">
                  <p className="text-sm font-medium text-gray-300">SHAP Feature Attribution</p>
                  <Info size={13} className="text-gray-500" />
                </div>
                <ResponsiveContainer width="100%" height={200}>
                  <BarChart data={shapData} layout="vertical" barCategoryGap="20%">
                    <XAxis type="number" tick={{ fill: "#6b7280", fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis type="category" dataKey="name" tick={{ fill: "#9ca3af", fontSize: 11 }} axisLine={false} tickLine={false} width={140} />
                    <Tooltip
                      contentStyle={{ background: "#111827", border: "1px solid #1f2937", borderRadius: 8, fontSize: 12 }}
                      formatter={(val: any, name: any, props: any) => [
                        `${props.payload.raw > 0 ? "+" : ""}${props.payload.raw.toFixed(4)}`,
                        props.payload.direction,
                      ]}
                    />
                    <Bar dataKey="value" radius={4}>
                      {shapData.map((entry: any, i: number) => (
                        <Cell key={i} fill={entry.raw > 0 ? "#ef4444" : "#10b981"} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
                <div className="flex gap-4 mt-2 text-xs text-gray-500">
                  <div className="flex items-center gap-1.5"><div className="w-2 h-2 rounded-full bg-red-400" />Risk-increasing</div>
                  <div className="flex items-center gap-1.5"><div className="w-2 h-2 rounded-full bg-emerald-400" />Risk-decreasing</div>
                </div>
              </div>

              {/* Audit Explanation */}
              <div className="bg-gray-900 border border-gray-800 rounded-xl p-5">
                <p className="text-xs font-medium text-gray-400 mb-2 flex items-center gap-1.5">
                  <ShieldAlert size={12} /> Audit Trail Explanation
                </p>
                <pre className="text-xs text-gray-400 whitespace-pre-wrap font-mono leading-relaxed">
                  {result.audit_explanation}
                </pre>
              </div>
            </>
          ) : (
            <div className="flex flex-col items-center justify-center h-64 bg-gray-900 border border-gray-800 rounded-xl text-gray-500">
              <TrendingUp size={32} className="mb-3 text-gray-600" />
              <p className="text-sm">Run a risk score to see SHAP attribution</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
