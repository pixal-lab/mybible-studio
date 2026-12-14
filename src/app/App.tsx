import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { lazy, Suspense } from 'react';
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { StudioShell } from '@/app/layouts/StudioShell';
import { AuthCompletePage } from '@/app/pages/AuthCompletePage';
import { HomePage } from '@/app/pages/HomePage';

const RegistryStudioPage = lazy(() =>
  import('@/modules/registry-studio/RegistryStudioPage').then((m) => ({
    default: m.RegistryStudioPage,
  })),
);

const InspectorPage = lazy(() =>
  import('@/modules/inspector/InspectorPage').then((m) => ({
    default: m.InspectorPage,
  })),
);

const TechSpecsPage = lazy(() =>
  import('@/app/pages/TechSpecsPage').then((m) => ({
    default: m.TechSpecsPage,
  })),
);

const PlansStudioPage = lazy(() =>
  import('@/modules/plans/PlansStudioPage').then((m) => ({
    default: m.PlansStudioPage,
  })),
);

const DevotionsStudioPage = lazy(() =>
  import('@/modules/devotions/DevotionsStudioPage').then((m) => ({
    default: m.DevotionsStudioPage,
  })),
);

const BundlesStudioPage = lazy(() =>
  import('@/modules/bundles/BundlesStudioPage').then((m) => ({
    default: m.BundlesStudioPage,
  })),
);

const SubheadingsStudioPage = lazy(() =>
  import('@/modules/subheadings/SubheadingsStudioPage').then((m) => ({
    default: m.SubheadingsStudioPage,
  })),
);

const CrossReferencesStudioPage = lazy(() =>
  import('@/modules/crossreferences/CrossReferencesStudioPage').then((m) => ({
    default: m.CrossReferencesStudioPage,
  })),
);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

function RouteSkeleton() {
  return (
    <div className="space-y-4">
      <div className="h-8 w-64 animate-pulse rounded-xl bg-[var(--bg-subtle)]" />
      <div className="h-40 w-full animate-pulse rounded-2xl bg-[var(--bg-subtle)]" />
    </div>
  );
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <HashRouter>
        <StudioShell>
          <Suspense fallback={<RouteSkeleton />}>
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/registry" element={<RegistryStudioPage />} />
              <Route path="/inspector" element={<InspectorPage />} />
              <Route path="/plans" element={<PlansStudioPage />} />
              <Route path="/devotions" element={<DevotionsStudioPage />} />
              <Route path="/bundles" element={<BundlesStudioPage />} />
              <Route path="/subheadings" element={<SubheadingsStudioPage />} />
              <Route path="/crossreferences" element={<CrossReferencesStudioPage />} />
              <Route path="/tech" element={<TechSpecsPage />} />
              <Route path="/auth/complete" element={<AuthCompletePage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </StudioShell>
      </HashRouter>
    </QueryClientProvider>
  );
}

export default App;
