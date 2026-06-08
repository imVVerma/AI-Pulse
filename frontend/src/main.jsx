import React from 'react'
import ReactDOM from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Route, Switch, Redirect } from 'wouter'
import { ClerkProvider, SignIn, SignUp, useAuth, SignedIn, SignedOut } from '@clerk/clerk-react'
import './index.css'
import { AuthInterceptor } from './components/AuthInterceptor'

import { Navbar } from './components/Navbar'
import { FeedPage } from './pages/FeedPage'
import { LandingPage } from './pages/LandingPage'
import { BookmarksPage } from './pages/BookmarksPage'
import { AlertsPage } from './pages/AlertsPage'
import { AlertRulesPanel } from './pages/AlertRulesPanel'
import { InsightsPage } from './pages/InsightsPage'
import { SourcesPage } from './pages/SourcesPage'
import { ReadLaterPage } from './pages/ReadLaterPage'

import * as Sentry from "@sentry/react"

const PUBLISHABLE_KEY = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY

if (!PUBLISHABLE_KEY) {
  throw new Error("Missing Publishable Key")
}

if (import.meta.env.VITE_SENTRY_DSN) {
  Sentry.init({
    dsn: import.meta.env.VITE_SENTRY_DSN,
    integrations: [
      Sentry.browserTracingIntegration(),
      Sentry.replayIntegration(),
    ],
    tracesSampleRate: 1.0,
    replaysSessionSampleRate: 0.1,
    replaysOnErrorSampleRate: 1.0,
  });
}

const queryClient = new QueryClient()

export function ProtectedRoute({ children }) {
  const { isSignedIn, isLoaded } = useAuth()
  if (!isLoaded) return <div className="p-8 text-center text-slate-500">Loading...</div>
  if (!isSignedIn) return <Redirect to="/sign-in" />
  return children
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ClerkProvider publishableKey={PUBLISHABLE_KEY}>
      <AuthInterceptor>
        <QueryClientProvider client={queryClient}>
          <div className="min-h-screen bg-slate-50/50">
            <Navbar />
            <main>
              <Switch>
                <Route path="/">
                  <SignedIn><FeedPage /></SignedIn>
                  <SignedOut><LandingPage /></SignedOut>
                </Route>
                
                <Route path="/sign-in">
                  <div className="flex justify-center py-20"><SignIn routing="path" path="/sign-in" /></div>
                </Route>
                <Route path="/sign-up">
                  <div className="flex justify-center py-20"><SignUp routing="path" path="/sign-up" /></div>
                </Route>
                
                <Route path="/bookmarks">
                  <ProtectedRoute><BookmarksPage /></ProtectedRoute>
                </Route>
                <Route path="/alerts">
                  <ProtectedRoute><AlertsPage /></ProtectedRoute>
                </Route>
                <Route path="/settings">
                  <ProtectedRoute><AlertRulesPanel /></ProtectedRoute>
                </Route>
                <Route path="/insights">
                  <ProtectedRoute><InsightsPage /></ProtectedRoute>
                </Route>
                <Route path="/sources">
                  <ProtectedRoute><SourcesPage /></ProtectedRoute>
                </Route>
                <Route path="/read-later">
                  <ProtectedRoute><ReadLaterPage /></ProtectedRoute>
                </Route>
              </Switch>
            </main>
          </div>
        </QueryClientProvider>
      </AuthInterceptor>
    </ClerkProvider>
  </React.StrictMode>,
)
