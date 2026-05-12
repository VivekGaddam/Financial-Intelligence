import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer, AreaChart, Area, XAxis, YAxis } from "recharts";
import { Briefcase, TrendingUp, TrendingDown, Plus } from "lucide-react";
import { api } from "../store/authStore";

const COLORS = ["#3b82f6", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6", "#ec4899"];

const MOCK_HOLDINGS = [
  { symbol: "AAPL", name: "Apple Inc.", quantity: 50, avg_price: 175, current_price: 189.5, sector: "Technology" },
  { symbol: "MSFT", name: "Microsoft Corp.", quantity: 30, avg_price: 380, current_price: 415.2, sector: "Technology" },
  { symbol: "HDFC", name: "HDFC Bank", quantity: 100, avg_price: 1650, current_price: 1720, sector: "Finance" },
  { symbol: "RELIANCE", name: "Reliance Industries", quantity: 25, avg_price: 2800, current_price: 2950, sector: "Energy" },
  { symbol: "INFY", name: "Infosys", quantity: 80, avg_price: 1450, current_price: 1380, sector: "IT Services" },
];

const MOCK_HISTORY = [
  { date: "Jan", value: 420000 },
  { date: "Feb", value: 435000 },
  { date: "Mar", value: 418000 },
  { date: "Apr", value: 452000 },
  { date: "May", value: 471000 },
];

export default function Portfolio() {
  const holdings = MOCK_HOLDINGS;
  const totalValue = holdings.reduce((sum, h) => sum + h.quantity * h.current_price, 0);
  const totalCost = holdings.reduce((sum, h) => sum + h.quantity * h.avg_price, 0);
  const totalPnl = totalValue - totalCost;
  const pnlPct = (totalPnl / totalCost) * 100;

  const pieData = holdings.map(h => ({
    name: h.symbol,
    value: h.quantity * h.current_price,
  }));

  return (
    <div className="p-8">
      <div className="mb-8 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-white">Portfolio</h1>
          <p className="text-sm text-gray-400 mt-1">Holdings overview · Risk-scored · AI-monitored</p>
        </div>
        <button className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white text-sm rounded-lg transition-colors">
          <Plus size={14} /> Add Holding
        </button>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-4 gap-4 mb-6">
        {[
          { label: "Total Value", value: `₹${(totalValue / 100000).toFixed(2)}L`, sub: "Current market value" },
          { label: "Total P&L", value: `${totalPnl >= 0 ? "+" : ""}₹${(totalPnl / 1000).toFixed(1)}K`, sub: `${pnlPct >= 0 ? "+" : ""}${pnlPct.toFixed(2)}%`, color: pnlPct >= 0 ? "text-emerald-400" : "text-red-400" },
          { label: "Holdings", value: holdings.length, sub: "Active positions" },
          { label: "Risk Score", value: "38%", sub: "Medium risk · SHAP scored" },
        ].map(({ label, value, sub, color }) => (
          <div key={label} className="bg-gray-900 border border-gray-800 rounded-xl p-5">
            <p className="text-xs text-gray-400 mb-2">{label}</p>
            <p className={`text-2xl font-semibold ${color || "text-white"}`}>{value}</p>
            <p className="text-xs text-gray-500 mt-1">{sub}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-3 gap-6 mb-6">
        {/* Portfolio History */}
        <div className="col-span-2 bg-gray-900 border border-gray-800 rounded-xl p-5">
          <p className="text-sm font-medium text-gray-300 mb-4">Portfolio Value (5M)</p>
          <ResponsiveContainer width="100%" height={180}>
            <AreaChart data={MOCK_HISTORY}>
              <defs>
                <linearGradient id="pv" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                </linearGradient>
              </defs>
              <XAxis dataKey="date" tick={{ fill: "#6b7280", fontSize: 11 }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fill: "#6b7280", fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={v => `₹${(v/1000).toFixed(0)}K`} />
              <Tooltip
                contentStyle={{ background: "#111827", border: "1px solid #1f2937", borderRadius: 8, fontSize: 12 }}
                formatter={(v: any) => [`₹${(v/1000).toFixed(1)}K`, "Value"]}
              />
              <Area type="monotone" dataKey="value" stroke="#3b82f6" fill="url(#pv)" strokeWidth={2} />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        {/* Allocation */}
        <div className="bg-gray-900 border border-gray-800 rounded-xl p-5">
          <p className="text-sm font-medium text-gray-300 mb-4">Allocation</p>
          <ResponsiveContainer width="100%" height={140}>
            <PieChart>
              <Pie data={pieData} cx="50%" cy="50%" innerRadius={40} outerRadius={60} dataKey="value">
                {pieData.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
              </Pie>
              <Tooltip
                contentStyle={{ background: "#111827", border: "1px solid #1f2937", borderRadius: 8, fontSize: 12 }}
                formatter={(v: any) => [`₹${(v/1000).toFixed(1)}K`]}
              />
            </PieChart>
          </ResponsiveContainer>
          <div className="space-y-1 mt-2">
            {pieData.map((d, i) => (
              <div key={d.name} className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-1.5">
                  <div className="w-2 h-2 rounded-full" style={{ background: COLORS[i % COLORS.length] }} />
                  <span className="text-gray-400">{d.name}</span>
                </div>
                <span className="text-gray-500">{((d.value / totalValue) * 100).toFixed(1)}%</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Holdings Table */}
      <div className="bg-gray-900 border border-gray-800 rounded-xl overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-gray-800 text-xs text-gray-500 uppercase tracking-wider">
              <th className="text-left px-5 py-3">Symbol</th>
              <th className="text-left px-5 py-3">Sector</th>
              <th className="text-right px-5 py-3">Qty</th>
              <th className="text-right px-5 py-3">Avg Price</th>
              <th className="text-right px-5 py-3">Current</th>
              <th className="text-right px-5 py-3">P&L</th>
              <th className="text-right px-5 py-3">Value</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-800">
            {holdings.map(h => {
              const pnl = (h.current_price - h.avg_price) * h.quantity;
              const pnlPct = ((h.current_price - h.avg_price) / h.avg_price) * 100;
              return (
                <tr key={h.symbol} className="hover:bg-gray-800/30 transition-colors">
                  <td className="px-5 py-3">
                    <p className="text-sm font-medium text-gray-200">{h.symbol}</p>
                    <p className="text-xs text-gray-500">{h.name}</p>
                  </td>
                  <td className="px-5 py-3 text-xs text-gray-400">{h.sector}</td>
                  <td className="px-5 py-3 text-right text-xs text-gray-400">{h.quantity}</td>
                  <td className="px-5 py-3 text-right text-xs text-gray-400">₹{h.avg_price.toLocaleString()}</td>
                  <td className="px-5 py-3 text-right text-xs text-gray-200">₹{h.current_price.toLocaleString()}</td>
                  <td className={`px-5 py-3 text-right text-xs font-medium ${pnl >= 0 ? "text-emerald-400" : "text-red-400"}`}>
                    <div className="flex items-center justify-end gap-1">
                      {pnl >= 0 ? <TrendingUp size={11} /> : <TrendingDown size={11} />}
                      {pnlPct >= 0 ? "+" : ""}{pnlPct.toFixed(2)}%
                    </div>
                  </td>
                  <td className="px-5 py-3 text-right text-xs text-gray-300">
                    ₹{(h.quantity * h.current_price / 1000).toFixed(1)}K
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
