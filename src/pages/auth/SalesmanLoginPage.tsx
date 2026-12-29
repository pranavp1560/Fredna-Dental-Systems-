import React, { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { AlertCircle, ArrowRight, CheckCircle2, Eye, EyeOff, KeyRound, Lock, Mail } from 'lucide-react'
import { useERP } from '@/store/ERPContext'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { BrandLogo } from '@/components/shared/BrandLogo'

export function SalesmanLoginPage() {
  const { loginSalesman, requestPasswordReset, completePasswordReset, authRecoveryMode, clearAuthRecoveryMode } = useERP()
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
      const res = await loginSalesman(email, password)
      if (!res.ok) {
        setError(res.message)
        return
      }
      navigate('/salesman/dashboard', { replace: true })
    } finally {
      setSubmitting(false)
    }
  }

  const handleRequestReset = async (e: React.FormEvent) => {
    e.preventDefault()
    setResetFeedback(null)
    setResetSubmitting(true)
    try {
      const res = await requestPasswordReset(resetEmail, 'salesman')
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
    <div className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-b from-brand-blue-light via-brand-bg to-brand-bg p-4">
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-brand-border bg-brand-surface shadow-xl">
        <div className="fds-accent-bar h-1.5 w-full" />
        <div className="p-6 sm:p-8">
        {/* Centered Official FDS Logo & Branding */}
        <div className="flex flex-col items-center text-center">
          <BrandLogo size="xl" />
          <div className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-brand-green-border bg-brand-green-light px-3 py-0.5 text-[11px] font-bold uppercase tracking-wider text-brand-green-dark">
            Salesman Portal
          </div>
          <p className="mt-2 text-xs text-brand-text-secondary">
            Sign in with your registered email address and password
          </p>
        </div>

        {error && (
          <div className="mt-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-700">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700">Email</label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
              <Input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@company.com"
                className="h-11 rounded-xl pl-9 text-sm"
                autoComplete="email"
                disabled={submitting}
                required
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-700">Password</label>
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
              <Lock className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
              <Input
                type={showPass ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter Password"
                className="h-11 rounded-xl pl-9 pr-10 text-sm"
                autoComplete="current-password"
                disabled={submitting}
                required
              />
              <button
                type="button"
                onClick={() => setShowPass((v) => !v)}
                className="absolute right-3 top-3 text-slate-400 hover:text-slate-700"
                aria-label={showPass ? 'Hide password' : 'Show password'}
              >
                {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <Button
            type="submit"
            disabled={submitting}
            className="h-11 w-full rounded-xl text-sm font-semibold text-white shadow-xs"
          >
            {submitting ? 'Signing in...' : 'Login to Salesman App'}
          </Button>
        </form>

        {/* Bottom Portal Switching Link */}
        <div className="mt-6 border-t border-brand-border pt-4 text-center">
          <Link
            to="/erp/login"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-blue hover:text-brand-blue-hover hover:underline"
          >
            Are you an ERP User? Login to ERP <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
        </div>
      </div>

      {/* Forgot Password Modal (Real Supabase Auth Reset Flow) */}
      <Dialog open={forgotOpen} onOpenChange={setForgotOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-blue-600" /> Reset Salesman Password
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
              Choose a new password (minimum 8 characters) for your Salesman account.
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
