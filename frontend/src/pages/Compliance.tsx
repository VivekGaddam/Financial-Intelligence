import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { ShieldCheck, ShieldAlert, AlertTriangle, Loader2, CheckCircle, XCircle } from "lucide-react";
import { api } from "../store/authStore";
import toast from "react-hot-toast";

const REGULATIONS = ["SEBI", "SEC", "RBI", "FINMA", "MiFID II", "Custom"];

export default function Compliance() {
  const [text, setText] = useState("");
  const [regulation, setRegulation] = useState("SEBI");
  const [result, setResult] = useState<any>(null);

  const checkMutation = useMutation({
    mutationFn: (payload: object) =>
      api.post("/api/v1/compliance/check", payload).then(r => r.data),
    onSuccess: setResult,
    onError: () => toast.error("Compliance check failed"),
  });

  return (
    <div className="p-8">
      <div className="mb-8">
        <h1 className="text-2xl font-semibold text-white">Compliance Checker</h1>
        <p className="text-sm text-gray-400 mt-1">Autonomous regulatory compliance verification · SEBI · SEC · RBI</p>
      </div>

      <div className="grid grid-cols-2 gap-6">
        {/* Input */}
        <div className="bg-gray-900 border border-gray-800 rounded-xl p-6">
          <div className="flex items-center gap-3 mb-4">
            <p className="text-sm font-medium text-gray-300">Document Text / Query</p>
            <select
              value={regulation}
              onChange={e => setRegulation(e.target.value)}
              className="ml-auto bg-gray-800 border border-gray-700 rounded-lg px-3 py-1.5 text-xs text-gray-200 outline-none"
            >
              {REGULATIONS.map(r => <option key={r}>{r}</option>)}
            </select>
          </div>
          <textarea
            value={text}
            onChange={e => setText(e.target.value)}
            placeholder="Paste financial document text or describe a transaction to check against regulations..."
            className="w-full bg-gray-800 border border-gray-700 rounded-xl px-4 py-3 text-sm text-gray-200 placeholder-gray-500 outline-none resize-none focus:border-blue-500 transition-colors"
            rows={10}
          />
          <button
            onClick={() => checkMutation.mutate({ text, regulation, document_id: null })}
            disabled={checkMutation.isPending || !text.trim()}
            className="mt-4 w-full flex items-center justify-center gap-2 py-2.5 bg-blue-600 hover:bg-blue-500 text-white text-sm rounded-lg transition-colors disabled:opacity-50"
          >
            {checkMutation.isPending ? <Loader2 size={14} className="animate-spin" /> : <ShieldCheck size={14} />}
            {checkMutation.isPending ? "Checking..." : `Check ${regulation} Compliance`}
          </button>
        </div>

        {/* Results */}
        <div className="space-y-4">
          {result ? (
            <>
              {/* Overall Status */}
              <div className={`bg-gray-900 border rounded-xl p-6 ${
                result.passed ? "border-emerald-500/30" : "border-red-500/30"
              }`}>
                <div className="flex items-center gap-3 mb-3">
                  {result.passed
                    ? <ShieldCheck size={20} className="text-emerald-400" />
                    : <ShieldAlert size={20} className="text-red-400" />
                  }
                  <p className={`font-semibold ${result.passed ? "text-emerald-400" : "text-red-400"}`}>
                    {result.passed ? "Compliant" : "Non-Compliant"}
                  </p>
                  <span className="ml-auto text-xs text-gray-500">
                    Confidence: {((result.confidence || 0) * 100).toFixed(0)}%
                  </span>
                </div>
                <p className="text-sm text-gray-400">{result.agent_reasoning}</p>
              </div>

              {/* Violations */}
              {result.violations?.length > 0 && (
                <div className="bg-gray-900 border border-gray-800 rounded-xl p-5">
                  <p className="text-sm font-medium text-red-400 mb-3 flex items-center gap-2">
                    <XCircle size={14} /> Violations ({result.violations.length})
                  </p>
                  <div className="space-y-2">
                    {result.violations.map((v: any, i: number) => (
                      <div key={i} className="flex gap-3 p-3 bg-red-400/5 border border-red-400/10 rounded-lg">
                        <AlertTriangle size={13} className="text-red-400 mt-0.5 flex-shrink-0" />
                        <div>
                          <p className="text-xs font-medium text-red-300">{v.rule || v.type}</p>
                          <p className="text-xs text-gray-400 mt-0.5">{v.description || v.detail}</p>
                          {v.source && <p className="text-xs text-gray-600 mt-1">Source: {v.source}</p>}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Warnings */}
              {result.warnings?.length > 0 && (
                <div className="bg-gray-900 border border-gray-800 rounded-xl p-5">
                  <p className="text-sm font-medium text-amber-400 mb-3 flex items-center gap-2">
                    <AlertTriangle size={14} /> Warnings ({result.warnings.length})
                  </p>
                  <div className="space-y-2">
                    {result.warnings.map((w: any, i: number) => (
                      <div key={i} className="flex gap-3 p-3 bg-amber-400/5 border border-amber-400/10 rounded-lg">
                        <AlertTriangle size={13} className="text-amber-400 mt-0.5 flex-shrink-0" />
                        <p className="text-xs text-gray-400">{w.description || w.detail || w}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="flex flex-col items-center justify-center h-64 bg-gray-900 border border-gray-800 rounded-xl text-gray-500">
              <ShieldCheck size={32} className="mb-3 text-gray-600" />
              <p className="text-sm">Compliance results will appear here</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
