import React, { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { AlertCircle, ArrowRight, Building2, CheckCircle2, Eye, EyeOff, KeyRound, Lock, Mail, ShieldCheck } from 'lucide-react'
import { useERP } from '@/store/ERPContext'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { BrandLogo } from '@/components/shared/BrandLogo'

export function ERPLoginPage() {
  const { loginERP, requestPasswordReset, completePasswordReset, authRecoveryMode, clearAuthRecoveryMode } = useERP()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPass, setShowPass] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  // Forgot password state
  const [forgotOpen, setForgotOpen] = useState(false)
  const [resetEmail, setResetEmail] = useState('')
  const [resetSubmitting, setResetSubmitting] = useState(false)
  const [resetFeedback, setResetFeedback] = useState<{ ok: boolean; text: string } | null>(null)

  // Recovery password update state
  const [recoveryOpen, setRecoveryOpen] = useState(false)
  const [newPassword, setNewPassword] = useState('')
  const [confirmNewPassword, setConfirmNewPassword] = useState('')
  const [recoverySubmitting, setRecoverySubmitting] = useState(false)
  const [recoveryFeedback, setRecoveryFeedback] = useState<{ ok: boolean; text: string } | null>(null)

  useEffect(() => {
    if (authRecoveryMode || searchParams.get('reset') === '1') {
      setRecoveryOpen(true)
    }
  }, [authRecoveryMode, searchParams])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setSubmitting(true)
    try {
      const res = await loginERP(email, password)
      if (!res.ok) {
        setError(res.message)
        return
      }
      navigate('/erp/dashboard', { replace: true })
    } finally {
      setSubmitting(false)
    }
  }

  const handleRequestReset = async (e: React.FormEvent) => {
    e.preventDefault()
    setResetFeedback(null)
    setResetSubmitting(true)
    try {
      const res = await requestPasswordReset(resetEmail, 'erp')
      setResetFeedback({ ok: res.ok, text: res.message })
    } finally {
      setResetSubmitting(false)
    }
  }

  const handleCompleteRecovery = async (e: React.FormEvent) => {
    e.preventDefault()
    setRecoveryFeedback(null)
    if (newPassword !== confirmNewPassword) {
      setRecoveryFeedback({ ok: false, text: 'Passwords do not match.' })
      return
    }
    setRecoverySubmitting(true)
    try {
      const res = await completePasswordReset(newPassword)
      setRecoveryFeedback({ ok: res.ok, text: res.message })
      if (res.ok) {
        setNewPassword('')
        setConfirmNewPassword('')
        setSearchParams({}, { replace: true })
        setTimeout(() => setRecoveryOpen(false), 1200)
      }
    } finally {
      setRecoverySubmitting(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-brand-bg p-4 sm:p-6">
      <div className="grid w-full max-w-4xl overflow-hidden rounded-2xl border border-brand-border bg-brand-surface shadow-xl lg:grid-cols-12">
        {/* Top FDS Brand Accent Bar */}
        <div className="fds-accent-bar col-span-full h-1.5 w-full" />

        {/* Left Branding Panel (Desktop) */}
        <div className="hidden flex-col justify-between border-r border-brand-border bg-gradient-to-b from-brand-surface via-brand-bg to-brand-blue-light p-8 lg:col-span-5 lg:flex">
          <div>
            <div className="rounded-xl border border-brand-border bg-brand-surface p-5 shadow-xs flex items-center justify-center">
              <BrandLogo size="hero" />
            </div>

            <div className="mt-8 space-y-3">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-brand-green-border bg-brand-green-light px-3 py-1 text-[11px] font-semibold text-brand-green-dark">
                <Building2 className="h-3.5 w-3.5 text-brand-green" /> Enterprise Operations Suite
              </span>
              <h1 className="text-xl font-bold leading-snug text-brand-blue">
                Unified Dental Inventory, Surgical Guides & GST Billing
              </h1>
              <p className="text-xs leading-relaxed text-brand-text-secondary">
                Manage orders, approvals, A4 tax invoices, Tally XML exports, purchases, credit/debit notes, and field salesmen in one shared workspace.
              </p>
            </div>
          </div>

          <div className="mt-8 space-y-1.5 rounded-xl border border-brand-blue-border bg-brand-surface/90 p-4 text-xs shadow-2xs">
            <div className="flex items-center gap-2 font-semibold text-brand-blue">
              <ShieldCheck className="h-4 w-4 text-brand-green" /> Role-Protected Workspace
            </div>
            <p className="text-[11px] text-brand-text-secondary">
              Strict portal isolation keeps ERP administration, GST settings, and approvals accessible only to authorized ERP staff.
            </p>
          </div>
        </div>

        {/* Right Login Form Card */}
        <div className="flex flex-col justify-between p-6 sm:p-8 lg:col-span-7">
          <div>
            <div className="mb-6 flex items-center justify-center lg:hidden">
              <BrandLogo size="xl" />
            </div>

            <div className="space-y-1">
              <div className="text-[11px] font-bold uppercase tracking-wider text-brand-blue">ERP Portal</div>
              <h2 className="text-xl font-bold text-brand-text">Sign in to ERP Workspace</h2>
              <p className="text-xs text-brand-text-secondary">
                Enter your registered ERP email address and password to access Operations, Inventory, Reports & Administration.
              </p>
            </div>

            {error && (
              <div className="mt-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-700">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-700">Email</label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <Input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@company.com"
                    className="pl-9"
                    autoComplete="email"
                    disabled={submitting}
                    required
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-slate-700">Password</label>
                  <button
                    type="button"
                    onClick={() => {
                      setResetEmail(email)
                      setResetFeedback(null)
                      setForgotOpen(true)
                    }}
                    className="text-xs font-medium text-blue-600 hover:underline"
                  >
                    Forgot Password?
                  </button>
                </div>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <Input
                    type={showPass ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter password"
                    className="pl-9 pr-9"
                    autoComplete="current-password"
                    disabled={submitting}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass((v) => !v)}
                    className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-700"
                    aria-label={showPass ? 'Hide password' : 'Show password'}
                  >
                    {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <Button type="submit" disabled={submitting} className="h-10 w-full">
                {submitting ? 'Signing in...' : 'Login to ERP Portal'}
              </Button>
            </form>
          </div>

          {/* Bottom Portal Switching Link */}
          <div className="mt-6 border-t border-brand-border pt-4 text-center">
            <Link
              to="/salesman/login"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-blue hover:text-brand-blue-hover hover:underline"
            >
              Are you a Salesman? Login to Salesman App <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </div>

      {/* Forgot Password Modal (Real Supabase Auth Reset Flow) */}
      <Dialog open={forgotOpen} onOpenChange={setForgotOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-blue-600" /> ERP Password Recovery
            </DialogTitle>
            <DialogDescription>
              Enter your registered email address to receive a password reset link.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleRequestReset} className="space-y-3 text-xs">
            {resetFeedback && (
              <div
                className={`flex items-start gap-2 rounded-lg border px-3 py-2 ${
                  resetFeedback.ok
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                    : 'border-red-200 bg-red-50 text-red-700'
                }`}
              >
                {resetFeedback.ok ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                ) : (
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                )}
                <span>{resetFeedback.text}</span>
              </div>
            )}
            <div className="space-y-1">
              <label className="font-medium text-slate-700">Registered Email</label>
              <Input
                type="email"
                value={resetEmail}
                onChange={(e) => setResetEmail(e.target.value)}
                placeholder="name@company.com"
                disabled={resetSubmitting}
                required
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setForgotOpen(false)}>
                Close
              </Button>
              <Button type="submit" size="sm" disabled={resetSubmitting}>
                {resetSubmitting ? 'Sending...' : 'Send Reset Link'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Complete Password Reset Modal (Triggered from Supabase Recovery Email Link) */}
      <Dialog
        open={recoveryOpen}
        onOpenChange={(open) => {
          setRecoveryOpen(open)
          if (!open) {
            clearAuthRecoveryMode()
            setSearchParams({}, { replace: true })
          }
        }}
      >
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-blue-600" /> Set New Password
            </DialogTitle>
            <DialogDescription>
              Choose a new password (minimum 8 characters) for your ERP account.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCompleteRecovery} className="space-y-3 text-xs">
            {recoveryFeedback && (
              <div
                className={`rounded-lg border px-3 py-2 ${
                  recoveryFeedback.ok
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                    : 'border-red-200 bg-red-50 text-red-700'
                }`}
              >
                {recoveryFeedback.text}
              </div>
            )}
            <div className="space-y-1">
              <label className="font-medium text-slate-700">New Password</label>
              <Input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                minLength={8}
                maxLength={128}
                disabled={recoverySubmitting}
                required
              />
            </div>
            <div className="space-y-1">
              <label className="font-medium text-slate-700">Confirm New Password</label>
              <Input
                type="password"
                value={confirmNewPassword}
                onChange={(e) => setConfirmNewPassword(e.target.value)}
                minLength={8}
                maxLength={128}
                disabled={recoverySubmitting}
                required
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="submit" size="sm" disabled={recoverySubmitting}>
                {recoverySubmitting ? 'Updating...' : 'Update Password'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
