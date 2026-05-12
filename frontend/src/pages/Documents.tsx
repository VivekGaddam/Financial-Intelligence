import { useState, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Upload, FileText, CheckCircle, AlertCircle, Loader2, Search, Filter } from "lucide-react";
import { api } from "../store/authStore";
import toast from "react-hot-toast";
import { format } from "date-fns";

const DOC_TYPES = ["10-K", "10-Q", "8-K", "SEBI", "RBI", "Earnings Call", "Custom"];

const COMPLIANCE_COLOR: Record<string, string> = {
  compliant: "text-emerald-400 bg-emerald-400/10",
  warning: "text-amber-400 bg-amber-400/10",
  violation: "text-red-400 bg-red-400/10",
  pending: "text-gray-400 bg-gray-400/10",
};

export default function Documents() {
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [search, setSearch] = useState("");
  const [docTypeFilter, setDocTypeFilter] = useState("all");
  const [uploading, setUploading] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ["documents", search, docTypeFilter],
    queryFn: () =>
      api.get(`/api/v1/documents?search=${search}&doc_type=${docTypeFilter}`).then(r => r.data),
  });

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const formData = new FormData();
    formData.append("file", file);
    formData.append("doc_type", "10-K");
    formData.append("company", "Unknown");

    setUploading(true);
    try {
      await api.post("/api/v1/documents/upload", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      toast.success("Document uploaded and ingested");
      qc.invalidateQueries({ queryKey: ["documents"] });
    } catch {
      toast.error("Upload failed");
    } finally {
      setUploading(false);
    }
  };

  const docs = data?.documents || [];

  return (
    <div className="p-8">
      <div className="mb-8 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-white">Financial Documents</h1>
          <p className="text-sm text-gray-400 mt-1">SEC filings, SEBI reports, earnings calls · RAG-indexed</p>
        </div>
        <div>
          <input ref={fileRef} type="file" accept=".pdf" className="hidden" onChange={handleUpload} />
          <button
            onClick={() => fileRef.current?.click()}
            disabled={uploading}
            className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white text-sm rounded-lg transition-colors disabled:opacity-50"
          >
            {uploading ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />}
            {uploading ? "Processing..." : "Upload Document"}
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex gap-3 mb-6">
        <div className="flex-1 relative">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search documents..."
            className="w-full bg-gray-900 border border-gray-800 rounded-lg pl-9 pr-4 py-2 text-sm text-gray-200 placeholder-gray-500 outline-none focus:border-blue-500 transition-colors"
          />
        </div>
        <div className="flex items-center gap-2">
          <Filter size={14} className="text-gray-500" />
          <select
            value={docTypeFilter}
            onChange={e => setDocTypeFilter(e.target.value)}
            className="bg-gray-900 border border-gray-800 rounded-lg px-3 py-2 text-sm text-gray-200 outline-none"
          >
            <option value="all">All Types</option>
            {DOC_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
          </select>
        </div>
      </div>

      {/* Document Grid */}
      {isLoading ? (
        <div className="flex items-center justify-center h-48 text-gray-500 text-sm">Loading...</div>
      ) : docs.length === 0 ? (
        <div
          className="flex flex-col items-center justify-center h-64 border-2 border-dashed border-gray-800 rounded-xl text-gray-500 cursor-pointer hover:border-gray-600 transition-colors"
          onClick={() => fileRef.current?.click()}
        >
          <Upload size={32} className="mb-3 text-gray-600" />
          <p className="text-sm">Drop a PDF or click to upload</p>
          <p className="text-xs mt-1">SEC 10-K, 10-Q, SEBI filings, earnings calls</p>
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-4">
          {docs.map((doc: any) => (
            <div key={doc.id} className="bg-gray-900 border border-gray-800 rounded-xl p-5 hover:border-gray-700 transition-colors cursor-pointer">
              <div className="flex items-start gap-3 mb-3">
                <div className="w-9 h-9 rounded-lg bg-blue-500/10 flex items-center justify-center flex-shrink-0">
                  <FileText size={16} className="text-blue-400" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-gray-200 truncate">{doc.filename}</p>
                  <p className="text-xs text-gray-500">{doc.company || "Unknown"}</p>
                </div>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-xs px-2 py-0.5 rounded bg-gray-800 text-gray-400">{doc.doc_type}</span>
                <span className={`text-xs px-2 py-0.5 rounded-full capitalize ${COMPLIANCE_COLOR[doc.compliance_status || "pending"]}`}>
                  {doc.compliance_status || "pending"}
                </span>
              </div>
              {doc.uploaded_at && (
                <p className="text-xs text-gray-600 mt-3">{format(new Date(doc.uploaded_at), "MMM d, yyyy")}</p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
