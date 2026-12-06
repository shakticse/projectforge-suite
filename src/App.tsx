// Force rebuild - clearing cache and fixing routing
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { AppLayout } from "./components/layout/AppLayout";
import { ProtectedRoute } from "./components/ProtectedRoute";
import Dashboard from "./pages/Dashboard";
import Projects from "./pages/Projects";
import Inventory from "./pages/Inventory";
import Users from "./pages/Users";
import Stores from "./pages/Stores";
import Login from "./pages/Login";
import Signup from "./pages/Signup";
import ForgotPassword from "./pages/ForgotPassword";
import Vendors from "./pages/Vendors";
import BOM from "./pages/BOM";
import BOMDetails from "./pages/BOMDetails";
import BOMSummary from "./pages/BOMSummary";
import BOMConsolidateDetails from "./pages/BOMConsolidateDetails";
import BOMStatus from "./pages/BOMStatus";
import WorkOrders from "./pages/WorkOrders";
import WorkOrderRequests from "./pages/WorkOrderRequests";
import PurchaseRequest from "./pages/PurchaseRequests";
import OutsourcingRequests from "./pages/OutsourcingRequests";
import PurchaseOrders from "./pages/PurchaseOrders";
import GatePass from "./pages/GatePass";
import VehicleRequest from "./pages/VehicleRequest";
import BOMAction from "./pages/BOMAction";
import Reports from "./pages/Reports";
import ProjectReport from "./pages/ProjectReport";
import MaterialRequest from "./pages/MaterialRequest";
import QueryIssueLog from "./pages/QueryIssueLog";
import Settings from "./pages/Settings";
import MRNList from "./pages/MRNList";
import UserPreferences from "./pages/UserPreferences";
import RoleManagement from "./pages/RoleManagement";
import AccessDenied from "./pages/AccessDenied";
import MfaVerify from "./pages/MfaVerify";
import NotFound from "./pages/NotFound";
import CreateReturnSchedule from "./pages/CreateReturnSchedule";
import { useNavigate } from 'react-router-dom';
import { setNavigate } from './lib/navigateRef';
import { useEffect } from "react";
import { toast } from "sonner";

const queryClient = new QueryClient();

function NavigationRegistrar() {
  const navigate = useNavigate();

  useEffect(() => {
    setNavigate(navigate); // ✅ Registers the real navigate function
  }, [navigate]);

  useEffect(() => {
    const handleSessionExpired = () => {
      toast.error("Session expired", {
        description: "Please sign in again to continue.",
      });
    };

    window.addEventListener("app:session-expired", handleSessionExpired);
    return () => window.removeEventListener("app:session-expired", handleSessionExpired);
  }, []);

  return null;
}

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter basename="/projectforge-suite/">
      {/* <BrowserRouter basename="/"> */}
      <NavigationRegistrar />
        <Routes>
          {/* Auth Routes */}
          <Route path="/login" element={<Login />} />
          {/* <Route path="/signup" element={<Signup />} /> */}
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/mfa-verify" element={<MfaVerify />} />

          {/* Protected Routes with Layout */}
          <Route path="/" element={<ProtectedRoute><AppLayout><Dashboard /></AppLayout></ProtectedRoute>} />
          <Route path="/projects" element={<ProtectedRoute><AppLayout><Projects /></AppLayout></ProtectedRoute>} />
          <Route path="/inventory" element={<ProtectedRoute><AppLayout><Inventory /></AppLayout></ProtectedRoute>} />
          <Route path="/users" element={<ProtectedRoute><AppLayout><Users /></AppLayout></ProtectedRoute>} />
          <Route path="/stores" element={<ProtectedRoute><AppLayout><Stores /></AppLayout></ProtectedRoute>} />
          <Route path="/vendors" element={<ProtectedRoute><AppLayout><Vendors /></AppLayout></ProtectedRoute>} />
          <Route path="/bom" element={<ProtectedRoute><AppLayout><BOM /></AppLayout></ProtectedRoute>} />
          <Route path="/bom/:bomId" element={<ProtectedRoute><AppLayout><BOMSummary /></AppLayout></ProtectedRoute>} />
          <Route path="/bom-details/:id" element={<ProtectedRoute><AppLayout><BOMDetails /></AppLayout></ProtectedRoute>} />
          <Route path="/bom-status/:id" element={<ProtectedRoute><AppLayout><BOMStatus /></AppLayout></ProtectedRoute>} />
          <Route path="/bom-consolidate/:bomId" element={<ProtectedRoute><AppLayout><BOMConsolidateDetails /></AppLayout></ProtectedRoute>} />
          <Route path="/work-orders" element={<ProtectedRoute><AppLayout><WorkOrders /></AppLayout></ProtectedRoute>} />
          <Route path="/work-requests" element={<ProtectedRoute><AppLayout><WorkOrderRequests /></AppLayout></ProtectedRoute>} />
          <Route path="/purchase-requests" element={<ProtectedRoute><AppLayout><PurchaseRequest /></AppLayout></ProtectedRoute>} />
          <Route path="/outsourcing-requests" element={<ProtectedRoute><AppLayout><OutsourcingRequests /></AppLayout></ProtectedRoute>} />
          <Route path="/purchase-orders" element={<ProtectedRoute><AppLayout><PurchaseOrders /></AppLayout></ProtectedRoute>} />
          <Route path="/gate-pass" element={<ProtectedRoute><AppLayout><GatePass /></AppLayout></ProtectedRoute>} />
          <Route path="/return-schedule" element={<ProtectedRoute><AppLayout><CreateReturnSchedule /></AppLayout></ProtectedRoute>} />
          <Route path="/vehicle-request" element={<ProtectedRoute><AppLayout><VehicleRequest /></AppLayout></ProtectedRoute>} />
          <Route path="/bom-action" element={<ProtectedRoute><AppLayout><BOMAction /></AppLayout></ProtectedRoute>} />
          <Route path="/reports" element={<ProtectedRoute><AppLayout><Reports /></AppLayout></ProtectedRoute>} />
          <Route path="/project-report" element={<ProtectedRoute><AppLayout><ProjectReport /></AppLayout></ProtectedRoute>} />
          <Route path="/material-request" element={<ProtectedRoute><AppLayout><MaterialRequest /></AppLayout></ProtectedRoute>} />
          <Route path="/mrn-list" element={<ProtectedRoute><AppLayout><MRNList /></AppLayout></ProtectedRoute>} />
          <Route path="/query-issue-log" element={<ProtectedRoute><AppLayout><QueryIssueLog /></AppLayout></ProtectedRoute>} />
          <Route path="/settings" element={<ProtectedRoute><AppLayout><Settings /></AppLayout></ProtectedRoute>} />
          <Route path="/user-preferences" element={<ProtectedRoute><AppLayout><UserPreferences /></AppLayout></ProtectedRoute>} />
          <Route path="/role-management" element={<ProtectedRoute><AppLayout><RoleManagement /></AppLayout></ProtectedRoute>} />
          <Route path="/access-denied" element={<ProtectedRoute><AppLayout><AccessDenied /></AppLayout></ProtectedRoute>} />
          {/* Catch-all route */}
          <Route path="*" element={<NotFound />} />
        </Routes>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
