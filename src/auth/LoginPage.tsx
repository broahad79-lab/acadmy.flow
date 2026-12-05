import { useState } from 'react';
import { Eye, EyeOff, GraduationCap, Info, ShieldAlert } from 'lucide-react';
import { useApp } from '../store/AppContext';
import { DEMO_PASSWORD } from './permissions';
import { useAuth } from './AuthContext';

export function LoginPage() {
  const { staff } = useApp();
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const fe: { email?: string; password?: string } = {};
    if (!email.trim()) fe.email = 'Email is required.';
    if (!password) fe.password = 'Password is required.';
    setFieldErrors(fe);
    if (Object.keys(fe).length > 0) return;
    const result = await login(email, password);
    if (!result.ok) setError(result.error ?? 'Login failed.');
  };

  const activeAccounts = staff.filter((s) => s.status === 'active');

  return (
    <div className="flex min-h-screen bg-slate-100">
      {/* Brand panel */}
      <div className="hidden w-1/2 flex-col justify-between bg-slate-900 p-10 lg:flex">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-600">
            <GraduationCap className="h-6 w-6 text-white" />
          </div>
          <div>
            <p className="text-base font-bold text-white">AcademyFlow</p>
            <p className="text-xs text-slate-400">Attendance Management</p>
          </div>
        </div>
        <div className="space-y-4">
          <h1 className="text-3xl font-bold leading-tight text-white">
            Attendance made <span className="text-blue-400">accountable</span>.
          </h1>
          <p className="max-w-md text-sm leading-relaxed text-slate-400">
            Mark, verify and follow up — from the classroom roster to the parent call,
            with every step checked by the right role.
          </p>
        </div>
        <p className="text-xs text-slate-500">Demo prototype — sample data only.</p>
      </div>

      {/* Form panel */}
      <div className="flex w-full items-center justify-center px-4 py-10 lg:w-1/2">
        <div className="w-full max-w-md">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-600">
              <GraduationCap className="h-6 w-6 text-white" />
            </div>
            <div>
              <p className="text-base font-bold text-slate-900">AcademyFlow</p>
              <p className="text-xs text-slate-500">Attendance Management</p>
            </div>
          </div>

          <h2 className="text-2xl font-bold tracking-tight text-slate-900">Sign in</h2>
          <p className="mt-1 text-sm text-slate-500">Use your AcademyFlow staff account.</p>

          {error && (
            <div className="mt-5 flex items-start gap-2 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" /> {error}
            </div>
          )}

          <form onSubmit={submit} className="mt-6 space-y-4" noValidate>
            <div>
              <label htmlFor="email" className="mb-1 block text-xs font-semibold text-slate-600">Email</label>
              <input
                id="email"
                type="email"
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="e.g. laura.bennett@academyflow.io"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
              {fieldErrors.email && <p className="mt-1 text-xs text-red-600">{fieldErrors.email}</p>}
            </div>
            <div>
              <label htmlFor="password" className="mb-1 block text-xs font-semibold text-slate-600">Password</label>
              <div className="relative">
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 pr-10 text-sm text-slate-900 placeholder-slate-400 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-600"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {fieldErrors.password && <p className="mt-1 text-xs text-red-600">{fieldErrors.password}</p>}
            </div>
            <button
              type="submit"
              className="w-full rounded-lg bg-blue-600 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
            >
              Sign In
            </button>
          </form>

          <div className="mt-6 rounded-xl border border-blue-200 bg-blue-50 p-4">
            <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-blue-800">
              <Info className="h-3.5 w-3.5" /> Demo credentials
            </p>
            <p className="mt-1 text-xs text-blue-800">
              Shared demo password: <span className="font-mono font-bold">{DEMO_PASSWORD}</span>
            </p>
            <ul className="mt-3 space-y-1.5">
              {activeAccounts.map((s) => (
                <li key={s.id} className="flex items-center justify-between gap-3 text-xs">
                  <button
                    type="button"
                    onClick={() => setEmail(s.email)}
                    className="truncate font-mono text-blue-700 underline decoration-dotted hover:text-blue-900"
                  >
                    {s.email}
                  </button>
                  <span className="shrink-0 rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-600 ring-1 ring-inset ring-slate-300">
                    {s.role}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
