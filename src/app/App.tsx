import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { StudioShell } from '@/app/layouts/StudioShell';
import { HomePage } from '@/app/pages/HomePage';
import { MilestonePlaceholderPage } from '@/app/pages/MilestonePlaceholderPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <HashRouter>
        <StudioShell>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route
              path="/registry"
              element={
                <MilestonePlaceholderPage
                  titleKey="placeholders.registry.title"
                  descriptionKey="placeholders.registry.description"
                />
              }
            />
            <Route
              path="/inspector"
              element={
                <MilestonePlaceholderPage
                  titleKey="placeholders.inspector.title"
                  descriptionKey="placeholders.inspector.description"
                />
              }
            />
            <Route
              path="/plans"
              element={
                <MilestonePlaceholderPage
                  titleKey="placeholders.plans.title"
                  descriptionKey="placeholders.plans.description"
                />
              }
            />
            <Route
              path="/auth/complete"
              element={
                <MilestonePlaceholderPage
                  titleKey="placeholders.authComplete.title"
                  descriptionKey="placeholders.authComplete.description"
                />
              }
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </StudioShell>
      </HashRouter>
    </QueryClientProvider>
  );
}

export default App;
