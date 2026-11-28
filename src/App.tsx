import React, { useCallback, useEffect, useState } from 'react';
import { api } from './api';
import { SidebarLayout, type AdminTab, type JuryTab } from './components/SidebarLayout';
import { LoginPage } from './pages/LoginPage';
import { JuryDashboard } from './pages/jury/JuryDashboard';
import { JuryNomineeList } from './pages/jury/JuryNomineeList';
import { JuryEvaluationPage } from './pages/jury/JuryEvaluationPage';
import { JuryProfile } from './pages/jury/JuryProfile';
import { AdminDashboard } from './pages/admin/AdminDashboard';
import { AdminCategories } from './pages/admin/AdminCategories';
import { AdminNominees } from './pages/admin/AdminNominees';
import { AdminJuryManagement } from './pages/admin/AdminJuryManagement';
import { AdminEvaluations } from './pages/admin/AdminEvaluations';
import { AdminResults } from './pages/admin/AdminResults';
import { AdminReports } from './pages/admin/AdminReports';
import { AdminSettings } from './pages/admin/AdminSettings';
import type { AuthUser } from './types';

export function App() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [evaluationPeriodOpen, setEvaluationPeriodOpen] = useState(true);
  const [checkingAuth, setCheckingAuth] = useState(true);

  // Navigation state
  const [adminTab, setAdminTab] = useState<AdminTab>('dashboard');
  const [adminNomineeId, setAdminNomineeId] = useState<number | null>(null);

  const [juryTab, setJuryTab] = useState<JuryTab>('dashboard');
  const [jurySelectedCategoryId, setJurySelectedCategoryId] = useState<number | null>(null);
  const [juryStatusFilter, setJuryStatusFilter] = useState<string>('all');
  const [juryActiveNomineeId, setJuryActiveNomineeId] = useState<number | null>(null);

  const refreshMe = useCallback(async () => {
    try {
      const res = await api.get<{ user: AuthUser; evaluationPeriodOpen: boolean }>('/api/auth/me');
      setUser(res.user);
      setEvaluationPeriodOpen(res.evaluationPeriodOpen);
    } catch {
      setUser(null);
    } finally {
      setCheckingAuth(false);
    }
  }, []);

  useEffect(() => {
    refreshMe();
  }, [refreshMe]);

  async function handleLogout() {
    await api.post('/api/auth/logout');
    setUser(null);
    setJuryActiveNomineeId(null);
    setAdminNomineeId(null);
    setAdminTab('dashboard');
    setJuryTab('dashboard');
  }

  if (checkingAuth) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F7F8FA]">
        <div className="text-sm font-medium text-slate-500">Loading ADAS Excellence Awards Portal...</div>
      </div>
    );
  }

  if (!user) {
    return (
      <LoginPage
        onLogin={(loggedInUser) => {
          setUser(loggedInUser);
          setAdminTab('dashboard');
          setJuryTab('dashboard');
          setJuryActiveNomineeId(null);
          setAdminNomineeId(null);
          refreshMe();
        }}
      />
    );
  }

  if (user.role === 'jury') {
    return (
      <SidebarLayout
        user={user}
        activeTab={juryTab}
        evaluationPeriodOpen={evaluationPeriodOpen}
        onLogout={handleLogout}
        onSelectTab={(tab) => {
          const t = tab as JuryTab;
          setJuryTab(t);
          setJuryActiveNomineeId(null);
          if (t === 'completed') {
            setJurySelectedCategoryId(null);
            setJuryStatusFilter('completed');
          } else if (t === 'evaluations') {
            setJurySelectedCategoryId(null);
            setJuryStatusFilter('all');
          } else if (t === 'categories') {
            setJuryStatusFilter('all');
          }
        }}
      >
        {juryActiveNomineeId !== null ? (
          <JuryEvaluationPage
            nomineeId={juryActiveNomineeId}
            onNavigateNominee={(id) => setJuryActiveNomineeId(id)}
            onBackToList={() => setJuryActiveNomineeId(null)}
          />
        ) : juryTab === 'dashboard' ? (
          <JuryDashboard
            user={user}
            onSelectCategory={(catId) => {
              setJurySelectedCategoryId(catId);
              setJuryStatusFilter('all');
              setJuryTab('categories');
            }}
            onNavigateEvaluations={(statusFilter) => {
              setJurySelectedCategoryId(null);
              setJuryStatusFilter(statusFilter || 'all');
              setJuryTab(statusFilter === 'completed' ? 'completed' : 'evaluations');
            }}
          />
        ) : juryTab === 'categories' || juryTab === 'evaluations' || juryTab === 'completed' ? (
          <JuryNomineeList
            initialCategoryId={jurySelectedCategoryId}
            initialStatusFilter={juryTab === 'completed' ? 'completed' : juryStatusFilter}
            title={
              juryTab === 'completed'
                ? 'Completed Evaluations'
                : juryTab === 'categories'
                  ? 'Category Nominee List'
                  : 'My Evaluations'
            }
            subtitle={
              juryTab === 'completed'
                ? 'Evaluations you have finalized and submitted.'
                : 'Select a nominee to read their complete submission and submit your ratings.'
            }
            onOpenNominee={(id) => setJuryActiveNomineeId(id)}
          />
        ) : (
          <JuryProfile user={user} onUserUpdated={refreshMe} />
        )}
      </SidebarLayout>
    );
  }

  return (
    <SidebarLayout
      user={user}
      activeTab={adminTab}
      evaluationPeriodOpen={evaluationPeriodOpen}
      onLogout={handleLogout}
      onSelectTab={(tab) => {
        setAdminTab(tab as AdminTab);
        setAdminNomineeId(null);
      }}
    >
      {adminTab === 'dashboard' && (
        <AdminDashboard
          onInspectNominee={(id) => {
            setAdminNomineeId(id);
            setAdminTab('nominees');
          }}
        />
      )}
      {adminTab === 'categories' && <AdminCategories />}
      {adminTab === 'nominees' && (
        <AdminNominees
          selectedNomineeId={adminNomineeId}
          onSelectNominee={(id) => setAdminNomineeId(id)}
        />
      )}
      {adminTab === 'jury' && <AdminJuryManagement />}
      {adminTab === 'evaluations' && <AdminEvaluations />}
      {adminTab === 'results' && <AdminResults />}
      {adminTab === 'reports' && <AdminReports />}
      {adminTab === 'settings' && <AdminSettings onPortalSettingsChanged={refreshMe} />}
    </SidebarLayout>
  );
}

export default App;
