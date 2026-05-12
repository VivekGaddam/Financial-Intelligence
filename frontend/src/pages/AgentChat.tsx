import { useState, useRef, useEffect } from "react";
import { Send, Bot, User, Loader2, AlertCircle, CheckCircle, Activity } from "lucide-react";
import { useAuthStore } from "../store/authStore";
import { motion, AnimatePresence } from "framer-motion";

const AGENTS = ["supervisor", "research", "market", "risk", "compliance", "strategy", "execution", "hallucination_guard"];

interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  confidence?: number;
  requiresReview?: boolean;
  agentTrace?: string[];
  timestamp: Date;
}

interface AgentStatus {
  [agent: string]: "idle" | "running" | "done";
}

export default function AgentChat() {
  const { user } = useAuthStore();
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [agentStatus, setAgentStatus] = useState<AgentStatus>({});
  const [threadId] = useState(() => crypto.randomUUID());
  const wsRef = useRef<WebSocket | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const ws = new WebSocket(`ws://localhost:8000/ws/agent/${threadId}`);
    wsRef.current = ws;

    ws.onmessage = (event) => {
      const data = JSON.parse(event.data);

      if (data.type === "agent_active") {
        setAgentStatus(prev => ({ ...prev, [data.agent]: "running" }));
      }
      if (data.type === "agent_complete") {
        setAgentStatus(prev => ({ ...prev, [data.agent]: "done" }));
      }
      if (data.type === "final_response") {
        setLoading(false);
        setMessages(prev => [...prev, {
          id: crypto.randomUUID(),
          role: "assistant",
          content: data.response?.content || JSON.stringify(data.response),
          confidence: data.confidence,
          requiresReview: data.requires_human_review,
          agentTrace: Object.keys(agentStatus),
          timestamp: new Date(),
        }]);
        setAgentStatus({});
      }
      if (data.type === "error") {
        setLoading(false);
        setMessages(prev => [...prev, {
          id: crypto.randomUUID(),
          role: "assistant",
          content: `Error: ${data.message}`,
          timestamp: new Date(),
        }]);
      }
    };

    return () => ws.close();
  }, [threadId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, agentStatus]);

  const sendMessage = () => {
    if (!input.trim() || loading || !wsRef.current) return;

    const userMsg: Message = {
      id: crypto.randomUUID(),
      role: "user",
      content: input,
      timestamp: new Date(),
    };
    setMessages(prev => [...prev, userMsg]);
    setLoading(true);

    wsRef.current.send(JSON.stringify({
      query: input,
      user_id: user?.id,
      thread_id: threadId,
    }));

    setInput("");
  };

  const activeAgents = Object.entries(agentStatus).filter(([, s]) => s === "running");
  const doneAgents = Object.entries(agentStatus).filter(([, s]) => s === "done");

  return (
    <div className="flex h-full flex-col bg-gray-950">
      {/* Header */}
      <div className="px-8 py-5 border-b border-gray-800 flex items-center justify-between">
        <div>
          <h1 className="text-lg font-semibold text-white">AI Financial Agent</h1>
          <p className="text-xs text-gray-500 mt-0.5">7-agent orchestration · Thread: {threadId.slice(0, 8)}</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
          <span className="text-xs text-gray-400">Connected</span>
        </div>
      </div>

      <div className="flex flex-1 overflow-hidden">
        {/* Messages */}
        <div className="flex-1 overflow-y-auto px-8 py-6 space-y-6">
          {messages.length === 0 && (
            <div className="flex flex-col items-center justify-center h-full text-center">
              <div className="w-16 h-16 rounded-2xl bg-blue-600/10 flex items-center justify-center mb-4">
                <Bot size={28} className="text-blue-400" />
              </div>
              <p className="text-gray-300 font-medium mb-2">Enterprise Financial Intelligence</p>
              <p className="text-sm text-gray-500 max-w-md">Ask about SEC filings, portfolio risk, compliance checks, market trends, or financial analysis.</p>
              <div className="mt-6 flex flex-wrap gap-2 justify-center">
                {["Analyze HDFC Bank 10-K for risk factors", "Check portfolio compliance with SEBI", "Summarize Apple Q3 earnings"].map(s => (
                  <button key={s} onClick={() => setInput(s)} className="text-xs px-3 py-1.5 rounded-full bg-gray-800 text-gray-400 hover:text-gray-200 hover:bg-gray-700 transition-colors">
                    {s}
                  </button>
                ))}
              </div>
            </div>
          )}

          <AnimatePresence>
            {messages.map(msg => (
              <motion.div
                key={msg.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className={`flex gap-3 ${msg.role === "user" ? "flex-row-reverse" : ""}`}
              >
                <div className={`w-8 h-8 rounded-full flex-shrink-0 flex items-center justify-center text-xs font-semibold ${
                  msg.role === "user" ? "bg-blue-700" : "bg-gray-700"
                }`}>
                  {msg.role === "user" ? <User size={14} /> : <Bot size={14} />}
                </div>
                <div className={`max-w-2xl ${msg.role === "user" ? "items-end" : "items-start"} flex flex-col gap-1`}>
                  <div className={`px-4 py-3 rounded-2xl text-sm leading-relaxed ${
                    msg.role === "user"
                      ? "bg-blue-600 text-white rounded-tr-sm"
                      : "bg-gray-800 text-gray-200 rounded-tl-sm"
                  }`}>
                    {msg.content}
                  </div>
                  {msg.confidence !== undefined && (
                    <div className="flex items-center gap-3 px-1">
                      <div className="flex items-center gap-1.5 text-xs text-gray-500">
                        {msg.requiresReview
                          ? <AlertCircle size={12} className="text-amber-400" />
                          : <CheckCircle size={12} className="text-emerald-400" />
                        }
                        Confidence: {(msg.confidence * 100).toFixed(1)}%
                        {msg.requiresReview && <span className="text-amber-400">· Escalated for review</span>}
                      </div>
                    </div>
                  )}
                </div>
              </motion.div>
            ))}
          </AnimatePresence>

          {/* Agent activity indicator */}
          {loading && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex gap-3">
              <div className="w-8 h-8 rounded-full bg-gray-700 flex items-center justify-center">
                <Bot size={14} />
              </div>
              <div className="bg-gray-800 rounded-2xl rounded-tl-sm px-4 py-3 space-y-2">
                {activeAgents.map(([agent]) => (
                  <div key={agent} className="flex items-center gap-2 text-xs text-blue-400">
                    <Loader2 size={11} className="animate-spin" />
                    {agent} agent running...
                  </div>
                ))}
                {doneAgents.map(([agent]) => (
                  <div key={agent} className="flex items-center gap-2 text-xs text-gray-500">
                    <CheckCircle size={11} className="text-emerald-400" />
                    {agent} complete
                  </div>
                ))}
                {activeAgents.length === 0 && doneAgents.length === 0 && (
                  <div className="flex items-center gap-2 text-xs text-gray-400">
                    <Loader2 size={11} className="animate-spin" />
                    Initializing agents...
                  </div>
                )}
              </div>
            </motion.div>
          )}

          <div ref={bottomRef} />
        </div>

        {/* Agent Panel */}
        <div className="w-56 border-l border-gray-800 p-4">
          <p className="text-xs font-medium text-gray-400 mb-3 flex items-center gap-1.5">
            <Activity size={12} /> Agent Status
          </p>
          <div className="space-y-2">
            {AGENTS.map(agent => {
              const status = agentStatus[agent] || "idle";
              return (
                <div key={agent} className="flex items-center gap-2">
                  <div className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${
                    status === "running" ? "bg-blue-400 animate-pulse" :
                    status === "done" ? "bg-emerald-400" : "bg-gray-600"
                  }`} />
                  <span className={`text-xs capitalize ${
                    status === "running" ? "text-blue-400" :
                    status === "done" ? "text-emerald-400" : "text-gray-500"
                  }`}>
                    {agent.replace("_", " ")}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Input */}
      <div className="px-8 py-5 border-t border-gray-800">
        <div className="flex items-center gap-3 bg-gray-900 border border-gray-700 rounded-xl px-4 py-3">
          <input
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={e => e.key === "Enter" && !e.shiftKey && sendMessage()}
            placeholder="Ask about financial documents, risk, compliance..."
            className="flex-1 bg-transparent text-sm text-gray-200 placeholder-gray-500 outline-none"
            disabled={loading}
          />
          <button
            onClick={sendMessage}
            disabled={loading || !input.trim()}
            className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center hover:bg-blue-500 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Send size={14} className="text-white" />
          </button>
        </div>
      </div>
    </div>
  );
}
