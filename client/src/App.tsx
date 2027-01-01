import { useCallback, useRef, useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { AppShell } from './components/AppShell.tsx';
import { AddEmailDialog } from './features/add-email/AddEmailDialog.tsx';
import { ConnectionsPage } from './features/connections/ConnectionsPage.tsx';
import { EmailDetailView } from './features/detail/EmailDetailView.tsx';
import { InboxPage } from './features/inbox/InboxPage.tsx';

export function AppContent() {
  const navigate = useNavigate();
  const [announcement, setAnnouncement] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);
  const dialogTriggerRef = useRef<HTMLElement | null>(null);

  const openAddDialog = useCallback((trigger: HTMLElement | null) => {
    dialogTriggerRef.current = trigger;
    setDialogOpen(true);
  }, []);

  const closeAddDialog = useCallback(() => {
    setDialogOpen(false);
    requestAnimationFrame(() => dialogTriggerRef.current?.focus());
  }, []);

  const announce = useCallback((message: string) => {
    setAnnouncement('');
    requestAnimationFrame(() => setAnnouncement(message));
  }, []);

  const handleAdded = useCallback(
    (emailId: string) => {
      setDialogOpen(false);
      navigate(`/emails/${encodeURIComponent(emailId)}`);
      announce('Email added');
    },
    [announce, navigate],
  );

  const handleOpenExisting = useCallback(
    (emailId: string) => {
      setDialogOpen(false);
      navigate(`/emails/${encodeURIComponent(emailId)}`);
    },
    [navigate],
  );

  return (
    <AppShell announcement={announcement} onOpenAddDialog={openAddDialog}>
      <Routes>
        <Route
          path="/"
          element={
            <InboxPage
              onOpenAddDialog={openAddDialog}
              renderDetail={(emailId, headingRef) => (
                <EmailDetailView
                  emailId={emailId}
                  isRouteHeading={false}
                  headingRef={headingRef}
                />
              )}
            />
          }
        />
        <Route
          path="/emails/:id"
          element={
            <InboxPage
              onOpenAddDialog={openAddDialog}
              renderDetail={(emailId, headingRef) => (
                <EmailDetailView
                  emailId={emailId}
                  isRouteHeading
                  headingRef={headingRef}
                />
              )}
            />
          }
        />
        <Route path="/connections" element={<ConnectionsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <AddEmailDialog
        open={dialogOpen}
        onClose={closeAddDialog}
        onAdded={handleAdded}
        onOpenExisting={handleOpenExisting}
      />
    </AppShell>
  );
}

const defaultQueryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: false,
      staleTime: 1000,
    },
  },
});

export function App() {
  return (
    <QueryClientProvider client={defaultQueryClient}>
      <BrowserRouter>
        <AppContent />
      </BrowserRouter>
    </QueryClientProvider>
  );
}
