import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from './components/auth/ProtectedRoute';
import { RequireVehicle } from './components/auth/RequireVehicle';
import { AppShell } from './components/layout/AppShell';
import { AuthProvider } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { VehicleProvider } from './context/VehicleContext';
import { CopilotPage } from './pages/CopilotPage';
import { ExpensesPage } from './pages/ExpensesPage';
import { HomePage } from './pages/HomePage';
import { LoginPage } from './pages/LoginPage';
import { MaintenancePage } from './pages/MaintenancePage';
import { OnboardingPage } from './pages/OnboardingPage';
import { SettingsPage } from './pages/SettingsPage';

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route element={<ProtectedRoute />}>
        <Route path="/onboarding" element={<OnboardingPage />} />
        <Route element={<AppShell />}>
          <Route path="/ajustes" element={<SettingsPage />} />
          <Route element={<RequireVehicle />}>
            <Route path="/" element={<HomePage />} />
            <Route path="/revisoes" element={<MaintenancePage />} />
            <Route path="/gastos" element={<ExpensesPage />} />
            <Route path="/copiloto" element={<CopilotPage />} />
          </Route>
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <VehicleProvider>
          <BrowserRouter>
            <AppRoutes />
          </BrowserRouter>
        </VehicleProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}

export default App;
