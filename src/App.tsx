import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes, Navigate } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider } from "@/contexts/AuthContext";
import { DataProvider } from "@/contexts/DataContext";
import AppLayout from "@/components/AppLayout";
import LoginPage from "@/pages/LoginPage";
import DashboardPage from "@/pages/DashboardPage";
import TechniciansPage from "@/pages/TechniciansPage";
import TechnicianProfilePage from "@/pages/TechnicianProfilePage";
import RankingPage from "@/pages/RankingPage";
import FeedbacksPage from "@/pages/FeedbacksPage";
import DataPage from "@/pages/DataPage";
import RulesPage from "@/pages/RulesPage";
import RecurrencesPage from "@/pages/RecurrencesPage";
import PecasPage from "@/pages/PecasPage";
import MyAccountPage from "@/pages/MyAccountPage";
import PrioritariosPage from "@/pages/PrioritariosPage";
import AuditPage from "@/pages/AuditPage";
import RequireRole from "@/components/RequireRole";
import NotFound from "./pages/NotFound";

const queryClient = new QueryClient();

// Basename do React Router em produção: usa o BASE_URL do Vite (ex.: "/conectadesk/").
// Remove a barra final para o React Router (espera "/conectadesk", não "/conectadesk/").
const ROUTER_BASENAME = (import.meta.env.BASE_URL || '/').replace(/\/$/, '') || undefined;

const App = () => (
  <QueryClientProvider client={queryClient}>
    <AuthProvider>
      <DataProvider>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter basename={ROUTER_BASENAME}>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/" element={<Navigate to="/dashboard" replace />} />
            <Route element={<AppLayout />}>
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/tecnicos" element={<TechniciansPage />} />
              <Route path="/tecnicos/:id" element={<TechnicianProfilePage />} />
              <Route path="/ranking" element={<RankingPage />} />
              <Route path="/feedbacks" element={<FeedbacksPage />} />
              <Route path="/prioritarios" element={<PrioritariosPage />} />
              {/* Recorrências, Peças e Regras são read-only — acessíveis a todos os perfis autenticados (inclusive técnicos) */}
              <Route path="/recorrencias" element={<RecurrencesPage />} />
              <Route path="/pecas" element={<PecasPage />} />
              <Route path="/regras" element={<RulesPage />} />
              {/* Importação/exclusão de dados continua restrita a admin */}
              <Route element={<RequireRole roles={['admin']} />}>
                <Route path="/dados" element={<DataPage />} />
                <Route path="/auditoria" element={<AuditPage />} />
              </Route>
              <Route path="/perfil" element={<TechnicianProfilePage />} />
              <Route element={<RequireRole roles={['admin', 'gerente', 'rh']} />}>
                <Route path="/conta" element={<MyAccountPage />} />
              </Route>
            </Route>
            <Route path="*" element={<NotFound />} />
          </Routes>
        </BrowserRouter>
      </TooltipProvider>
      </DataProvider>
    </AuthProvider>
  </QueryClientProvider>
);

export default App;
