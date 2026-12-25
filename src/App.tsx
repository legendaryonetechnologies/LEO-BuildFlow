import { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/AppShell';
import { DashboardPage } from './pages/DashboardPage';
import { ProjectsPage } from './pages/ProjectsPage';
import { WorkProgressPage } from './pages/WorkProgressPage';
import { LabourPage } from './pages/LabourPage';
import { MaterialsPage } from './pages/MaterialsPage';
import { PurchasesPage } from './pages/PurchasesPage';
import { BillingPage } from './pages/BillingPage';
import { ReportsPage } from './pages/ReportsPage';
import { SettingsPage } from './pages/SettingsPage';
import { useBuildFlowStore } from './store/useBuildFlowStore';

export function App() {
  const theme = useBuildFlowStore((s) => s.data.settings.theme);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
  }, [theme]);

  return (
    <BrowserRouter>
      <AppShell>
        <Routes>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/projects" element={<ProjectsPage />} />
          <Route path="/work-progress" element={<WorkProgressPage />} />
          <Route path="/labour" element={<LabourPage />} />
          <Route path="/materials" element={<MaterialsPage />} />
          <Route path="/purchases" element={<PurchasesPage />} />
          <Route path="/billing" element={<BillingPage />} />
          <Route path="/reports" element={<ReportsPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AppShell>
    </BrowserRouter>
  );
}

export default App;
