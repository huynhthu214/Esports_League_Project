// src/App.jsx - Cấu hình React Router toàn bộ dự án
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider } from "./context/AuthContext";
import ProtectedRoute from "./components/ProtectedRoute";
import Layout from "./components/Sidebar";
import { lazy, Suspense } from "react";
import { LoadingSkeleton } from "./components/Hub";
import "./hub.css";
const Center = lazy(() => import("./pages/Center"));
const ComparePlayers = lazy(() => import("./pages/analyst/ComparePlayers"));
const Login = lazy(() => import("./pages/auth/Login"));
const MatchDetail = lazy(() => import("./pages/public/MatchDetail"));
const MatchResultForm = lazy(() => import("./pages/admin/MatchResultForm"));
const MetaTrends = lazy(() => import("./pages/analyst/MetaTrends"));
const Planner = lazy(() => import("./pages/Planner"));
const PlayerFormChart = lazy(() => import("./pages/analyst/PlayerFormChart"));
const PlayerManagement = lazy(() => import("./pages/admin/PlayerManagement"));
const Portal = lazy(() => import("./pages/Portal"));
const PredictMatch = lazy(() => import("./pages/analyst/PredictMatch"));
const Register = lazy(() => import("./pages/auth/Register"));
const RosterForm = lazy(() => import("./pages/admin/RosterForm"));
const RosterViewer = lazy(() => import("./pages/admin/RosterViewer"));
const SeasonForm = lazy(() => import("./pages/admin/SeasonForm"));
const SeasonReport = lazy(() => import("./pages/analyst/SeasonReport"));
const SeasonTeamForm = lazy(() => import("./pages/admin/SeasonTeamForm"));
const TeamH2H = lazy(() => import("./pages/analyst/TeamH2H"));
const TransferForm = lazy(() => import("./pages/admin/TransferForm"));
export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Suspense fallback={<LoadingSkeleton />}>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route
              path="/*"
              element={
                <Layout>
                  <Routes>
                    <Route index element={<Portal key="" />} />
                    <Route
                      path="tournaments"
                      element={<Portal key="tournaments" />}
                    />
                    <Route
                      path="tournaments/:id"
                      element={<Portal key="tournaments/:id" />}
                    />
                    <Route
                      path="teams/:id"
                      element={<Portal key="teams/:id" />}
                    />
                    <Route
                      path="admin/tournaments"
                      element={
                        <ProtectedRoute requiredRole="ADMIN">
                          <Planner key="admin/tournaments" />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="admin/schedule"
                      element={
                        <ProtectedRoute requiredRole="ADMIN">
                          <Planner key="admin/schedule" />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="admin/data-management"
                      element={
                        <ProtectedRoute requiredRole="ADMIN">
                          <Center key="admin/data-management" />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="admin/audit"
                      element={
                        <ProtectedRoute requiredRole="ADMIN">
                          <Center key="admin/audit" />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="admin/users"
                      element={
                        <ProtectedRoute requiredRole="ADMIN">
                          <Center key="admin/users" />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="admin/teams"
                      element={
                        <ProtectedRoute requiredRole="ADMIN">
                          <Planner key="admin/teams" />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="analyst/teams"
                      element={
                        <ProtectedRoute requiredRole="ANALYST">
                          <ComparePlayers key="analyst/teams" />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="leaderboard/players"
                      element={<Portal key="leaderboard/players" />}
                    />
                    <Route
                      path="players/:id"
                      element={<Portal key="players/:id" />}
                    />
                    <Route
                      path="standings"
                      element={<Portal key="standings" />}
                    />
                    <Route
                      path="schedule"
                      element={<Portal key="schedule" />}
                    />
                    <Route path="matches" element={<Portal key="matches" />} />
                    <Route
                      path="matches/:matchId"
                      element={<MatchDetail key="matches/:matchId" />}
                    />
                    <Route
                      path="transfers"
                      element={<Portal key="transfers" />}
                    />
                    <Route
                      path="admin"
                      element={
                        <ProtectedRoute requiredRole="ADMIN">
                          <Portal key="admin" />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="admin/season"
                      element={
                        <ProtectedRoute requiredRole="ADMIN">
                          <SeasonForm key="admin/season" />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="admin/season-teams"
                      element={
                        <ProtectedRoute requiredRole="ADMIN">
                          <SeasonTeamForm key="admin/season-teams" />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="admin/roster"
                      element={
                        <ProtectedRoute requiredRole="ADMIN">
                          <RosterForm key="admin/roster" />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="admin/transfer"
                      element={
                        <ProtectedRoute requiredRole="ADMIN">
                          <TransferForm key="admin/transfer" />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="admin/roster-view"
                      element={
                        <ProtectedRoute requiredRole="ADMIN">
                          <RosterViewer key="admin/roster-view" />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="admin/match"
                      element={
                        <ProtectedRoute requiredRole="ADMIN">
                          <MatchResultForm key="admin/match" />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="admin/players"
                      element={
                        <ProtectedRoute requiredRole="ADMIN">
                          <PlayerManagement key="admin/players" />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="analyst"
                      element={
                        <ProtectedRoute requiredRole="ANALYST">
                          <Portal key="analyst" />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="analyst/form"
                      element={
                        <ProtectedRoute requiredRole="ANALYST">
                          <PlayerFormChart key="analyst/form" />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="analyst/compare"
                      element={
                        <ProtectedRoute requiredRole="ANALYST">
                          <ComparePlayers key="analyst/compare" />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="analyst/h2h"
                      element={
                        <ProtectedRoute requiredRole="ANALYST">
                          <TeamH2H key="analyst/h2h" />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="analyst/meta"
                      element={
                        <ProtectedRoute requiredRole="ANALYST">
                          <MetaTrends key="analyst/meta" />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="analyst/report"
                      element={
                        <ProtectedRoute requiredRole="ANALYST">
                          <SeasonReport key="analyst/report" />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="analyst/predict"
                      element={
                        <ProtectedRoute requiredRole="ANALYST">
                          <PredictMatch key="analyst/predict" />
                        </ProtectedRoute>
                      }
                    />
                    <Route path="*" element={<Navigate to="/" replace />} />
                  </Routes>
                </Layout>
              }
            />
          </Routes>
        </Suspense>
      </AuthProvider>
    </BrowserRouter>
  );
}
