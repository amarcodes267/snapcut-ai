import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'sonner';
import { AuthProvider } from '@/components/auth/AuthProvider';
import { AdminRoute, ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AdminAuthDisabledPage } from '@/components/shared/GuestModeNotice';
import { AUTH_ENABLED } from '@/lib/authMode';

import { PublicLayout } from '@/layouts/PublicLayout';
import { AuthLayout } from '@/layouts/AuthLayout';
import { DashboardLayout } from '@/layouts/DashboardLayout';
import { AdminLayout } from '@/layouts/AdminLayout';

// Public pages
import { LandingPage } from '@/pages/public/LandingPage';
import { FeaturesPage } from '@/pages/public/FeaturesPage';
import { PricingPage } from '@/pages/public/PricingPage';
import { ApiDocsPage } from '@/pages/public/ApiDocsPage';
import { BlogPage } from '@/pages/public/BlogPage';
import { AboutPage } from '@/pages/public/AboutPage';
import { ContactPage } from '@/pages/public/ContactPage';
import { PrivacyPage } from '@/pages/public/PrivacyPage';
import { TermsPage } from '@/pages/public/TermsPage';

// Auth pages
import { LoginPage } from '@/pages/auth/LoginPage';
import { RegisterPage } from '@/pages/auth/RegisterPage';
import { ForgotPasswordPage } from '@/pages/auth/ForgotPasswordPage';
import { ResetPasswordPage } from '@/pages/auth/ResetPasswordPage';
import { VerifyEmailPage } from '@/pages/auth/VerifyEmailPage';

// User pages
import { DashboardPage } from '@/pages/user/DashboardPage';
import { UploadWorkspacePage } from '@/pages/user/UploadWorkspacePage';
import { PreviewPage } from '@/pages/user/PreviewPage';
import { DownloadsPage } from '@/pages/user/DownloadsPage';
import { BillingPage } from '@/pages/user/BillingPage';
import { CreditsPage } from '@/pages/user/CreditsPage';
import { SettingsPage } from '@/pages/user/SettingsPage';
import { ApiKeysPage } from '@/pages/user/ApiKeysPage';

// Admin pages
import { AdminDashboardPage } from '@/pages/admin/AdminDashboardPage';
import { AdminUsersPage } from '@/pages/admin/AdminUsersPage';
import { AdminAnalyticsPage } from '@/pages/admin/AdminAnalyticsPage';
import { AdminLogsPage } from '@/pages/admin/AdminLogsPage';
import { AdminPaymentsPage } from '@/pages/admin/AdminPaymentsPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

export function App() {
  const routerTree = (
    <>
      <BrowserRouter>
        <Routes>
          {/* Public Marketing & Docs */}
          <Route element={<PublicLayout />}>
            <Route path="/" element={<LandingPage />} />
            <Route path="/features" element={<FeaturesPage />} />
            <Route path="/pricing" element={<PricingPage />} />
            <Route path="/docs" element={<ApiDocsPage />} />
            <Route path="/blog" element={<BlogPage />} />
            <Route path="/about" element={<AboutPage />} />
            <Route path="/contact" element={<ContactPage />} />
            <Route path="/privacy" element={<PrivacyPage />} />
            <Route path="/terms" element={<TermsPage />} />
            {!AUTH_ENABLED && <Route path="/admin/*" element={<AdminAuthDisabledPage />} />}
          </Route>

          {/* Auth Pages (preserved on disk; redirected cleanly while AUTH_ENABLED = false) */}
          {AUTH_ENABLED ? (
            <Route element={<AuthLayout />}>
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/forgot-password" element={<ForgotPasswordPage />} />
              <Route path="/reset-password" element={<ResetPasswordPage />} />
              <Route path="/verify-email" element={<VerifyEmailPage />} />
            </Route>
          ) : (
            <>
              <Route path="/login" element={<Navigate to="/workspace" replace />} />
              <Route path="/register" element={<Navigate to="/workspace" replace />} />
              <Route path="/forgot-password" element={<Navigate to="/workspace" replace />} />
              <Route path="/reset-password" element={<Navigate to="/workspace" replace />} />
              <Route path="/verify-email" element={<Navigate to="/workspace" replace />} />
            </>
          )}

          {/* User Application (direct guest access when AUTH_ENABLED = false) */}
          {AUTH_ENABLED ? (
            <Route element={<ProtectedRoute />}>
              <Route element={<DashboardLayout />}>
                <Route path="/dashboard" element={<DashboardPage />} />
                <Route path="/workspace" element={<UploadWorkspacePage />} />
                <Route path="/preview/:id" element={<PreviewPage />} />
                <Route path="/downloads" element={<DownloadsPage />} />
                <Route path="/billing" element={<BillingPage />} />
                <Route path="/credits" element={<CreditsPage />} />
                <Route path="/settings" element={<SettingsPage />} />
                <Route path="/api-keys" element={<ApiKeysPage />} />
              </Route>
            </Route>
          ) : (
            <Route element={<DashboardLayout />}>
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/workspace" element={<UploadWorkspacePage />} />
              <Route path="/preview/:id" element={<PreviewPage />} />
              <Route path="/downloads" element={<DownloadsPage />} />
              <Route path="/billing" element={<BillingPage />} />
              <Route path="/credits" element={<CreditsPage />} />
              <Route path="/settings" element={<SettingsPage />} />
              <Route path="/api-keys" element={<ApiKeysPage />} />
            </Route>
          )}

          {/* Admin Operations Console (always restricted when AUTH_ENABLED = false) */}
          {AUTH_ENABLED && (
            <Route element={<AdminRoute />}>
              <Route element={<AdminLayout />}>
                <Route path="/admin" element={<AdminDashboardPage />} />
                <Route path="/admin/users" element={<AdminUsersPage />} />
                <Route path="/admin/analytics" element={<AdminAnalyticsPage />} />
                <Route path="/admin/logs" element={<AdminLogsPage />} />
                <Route path="/admin/payments" element={<AdminPaymentsPage />} />
              </Route>
            </Route>
          )}

          {/* Fallback */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>

      <Toaster
        theme="dark"
        position="top-right"
        richColors
        toastOptions={{
          className: 'glass-card border-border text-foreground',
        }}
      />
    </>
  );

  return (
    <QueryClientProvider client={queryClient}>
      {AUTH_ENABLED ? <AuthProvider>{routerTree}</AuthProvider> : routerTree}
    </QueryClientProvider>
  );
}

export default App;
