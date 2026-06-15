import '@/lib/sentry';
import { lazy, Suspense } from 'react';
import { HashRouter, Routes, Route } from 'react-router-dom';
import { ActionsProvider } from '@/context/ActionsContext';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { ErrorBusProvider } from '@/components/ErrorBus';
import { Layout } from '@/components/Layout';
import DashboardOverview from '@/pages/DashboardOverview';
import AdminPage from '@/pages/AdminPage';
import MitgliederPage from '@/pages/MitgliederPage';
import MitgliederDetailPage from '@/pages/MitgliederDetailPage';
import GasthaeuserPage from '@/pages/GasthaeuserPage';
import GasthaeuserDetailPage from '@/pages/GasthaeuserDetailPage';
import RoutenPage from '@/pages/RoutenPage';
import RoutenDetailPage from '@/pages/RoutenDetailPage';
import FahrtenPage from '@/pages/FahrtenPage';
import FahrtenDetailPage from '@/pages/FahrtenDetailPage';
import PublicFormMitglieder from '@/pages/public/PublicForm_Mitglieder';
import PublicFormGasthaeuser from '@/pages/public/PublicForm_Gasthaeuser';
import PublicFormRouten from '@/pages/public/PublicForm_Routen';
import PublicFormFahrten from '@/pages/public/PublicForm_Fahrten';
// <public:imports>
// </public:imports>
// <custom:imports>
const FahrtPlanenPage = lazy(() => import('@/pages/intents/FahrtPlanenPage'));
const RouteErfassenPage = lazy(() => import('@/pages/intents/RouteErfassenPage'));
// </custom:imports>

export default function App() {
  return (
    <ErrorBoundary>
      <ErrorBusProvider>
        <HashRouter>
          <ActionsProvider>
            <Routes>
              <Route path="public/6a2fc6bf5a17cb134fb071e5" element={<PublicFormMitglieder />} />
              <Route path="public/6a2fc6c778b4ddeb3249504d" element={<PublicFormGasthaeuser />} />
              <Route path="public/6a2fc6c9258174eb594cca48" element={<PublicFormRouten />} />
              <Route path="public/6a2fc6c9787a6f6c3edd0883" element={<PublicFormFahrten />} />
              {/* <public:routes> */}
              {/* </public:routes> */}
              <Route element={<Layout />}>
                <Route index element={<DashboardOverview />} />
                <Route path="mitglieder" element={<MitgliederPage />} />
                <Route path="mitglieder/:id" element={<MitgliederDetailPage />} />
                <Route path="gasthaeuser" element={<GasthaeuserPage />} />
                <Route path="gasthaeuser/:id" element={<GasthaeuserDetailPage />} />
                <Route path="routen" element={<RoutenPage />} />
                <Route path="routen/:id" element={<RoutenDetailPage />} />
                <Route path="fahrten" element={<FahrtenPage />} />
                <Route path="fahrten/:id" element={<FahrtenDetailPage />} />
                <Route path="admin" element={<AdminPage />} />
                {/* <custom:routes> */}
                <Route path="intents/fahrt-planen" element={<Suspense fallback={null}><FahrtPlanenPage /></Suspense>} />
                <Route path="intents/route-erfassen" element={<Suspense fallback={null}><RouteErfassenPage /></Suspense>} />
                {/* </custom:routes> */}
              </Route>
            </Routes>
          </ActionsProvider>
        </HashRouter>
      </ErrorBusProvider>
    </ErrorBoundary>
  );
}
