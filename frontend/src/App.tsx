import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "react-hot-toast";
import { useAuthStore } from "./store/authStore";

import Layout from "./components/ui/Layout";
import Dashboard from "./pages/Dashboard";
import AgentChat from "./pages/AgentChat";
import Documents from "./pages/Documents";
import RiskAnalysis from "./pages/RiskAnalysis";
import Compliance from "./pages/Compliance";
import AuditLog from "./pages/AuditLog";
import HumanReview from "./pages/HumanReview";
import Portfolio from "./pages/Portfolio";
import Login from "./pages/Login";

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 30000 } },
});

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { token } = useAuthStore();
  return token ? <>{children}</> : <Navigate to="/login" replace />;
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Toaster position="top-right" />
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route
            path="/"
            element={
              <ProtectedRoute>
                <Layout />
              </ProtectedRoute>
            }
          >
            <Route index element={<Dashboard />} />
            <Route path="chat" element={<AgentChat />} />
            <Route path="documents" element={<Documents />} />
            <Route path="risk" element={<RiskAnalysis />} />
            <Route path="compliance" element={<Compliance />} />
            <Route path="portfolio" element={<Portfolio />} />
            <Route path="audit" element={<AuditLog />} />
            <Route path="review" element={<HumanReview />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
  );
}
