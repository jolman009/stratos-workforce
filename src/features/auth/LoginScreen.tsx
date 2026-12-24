import { FormEvent, ReactNode, useState } from 'react';
import { Badge, ChevronRight, Shield } from 'lucide-react';
import { BrandMark, BrandName } from '../../components/Brand';
import { ADMIN_URL } from '../../api/admin';
import { DEFAULT_LOGIN_FORM } from '../../appState';

interface LoginScreenProps {
  banner?: ReactNode;
  /** Why the last sign-in failed (shown under the form). */
  error: string;
  isSigningIn: boolean;
  onSignIn: (email: string, password: string) => void | Promise<void>;
  /** "Continue with Google"; left out while it's switched off. */
  onGoogleSignIn?: () => void | Promise<void>;
}

/** Sign in with the account the manager invited the worker with (the admin dashboard's accounts). */
export function LoginScreen({ banner, error: serverError, isSigningIn, onSignIn, onGoogleSignIn }: LoginScreenProps) {
  const [form, setForm] = useState(DEFAULT_LOGIN_FORM);
  const [formError, setFormError] = useState('');
  const error = formError || serverError;

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!form.employeeId.trim() || !form.password.trim()) {
      setFormError('Enter your email and password to continue.');
      return;
    }
    setFormError('');
    void onSignIn(form.employeeId, form.password);
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-6 relative overflow-hidden bg-background">
      <div className="absolute top-[-10%] right-[-10%] w-[500px] h-[500px] bg-primary/15 rounded-full blur-[120px]"></div>
      <div className="absolute bottom-[-10%] left-[-10%] w-[400px] h-[400px] bg-surface-container-highest opacity-40 rounded-full blur-[100px]"></div>
      <main className="w-full max-w-[440px] z-10">
        <div className="flex flex-col items-start mb-12">
          <div className="flex items-center gap-3 mb-8">
            <BrandMark size={48} />
            <BrandName className="font-headline font-extrabold text-2xl tracking-tight text-on-surface" />
          </div>
          <h1 className="font-headline font-bold text-[3.5rem] leading-[1.1] tracking-tight text-on-surface mb-2">
            Welcome <br />Back
          </h1>
          <p className="text-on-surface-variant font-body text-lg">Secure access to your professional workspace.</p>
        </div>
        {banner}
        <div className="surface-container-lowest glass-panel rounded-xl p-8 lg:p-10 shadow-[0px_20px_40px_rgba(7,30,39,0.06)] border border-white/40">
          {onGoogleSignIn && (
            <>
              <button type="button" onClick={() => { setFormError(''); void onGoogleSignIn(); }} disabled={isSigningIn} className="w-full h-14 disabled:opacity-60 bg-white text-[#1f1f1f] border border-[#747775] font-headline font-bold rounded-lg active:scale-[0.98] transition-all duration-300 flex items-center justify-center gap-3">
                <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true">
                  <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                  <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                  <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
                  <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
                </svg>
                Continue with Google
              </button>
              <div className="flex items-center gap-3 my-6 text-sm text-on-surface-variant">
                <span className="flex-1 h-px bg-outline/30"></span>or<span className="flex-1 h-px bg-outline/30"></span>
              </div>
            </>
          )}
          <form className="space-y-6" onSubmit={handleSubmit}>
            <div className="space-y-2">
              <label htmlFor="login-email" className="block text-[0.75rem] font-semibold uppercase tracking-widest text-on-surface-variant ml-1">Email</label>
              <div className="relative group">
                <div className="absolute inset-y-0 left-4 flex items-center pointer-events-none text-outline">
                  <Badge size={20} />
                </div>
                <input
                  className="w-full h-14 pl-12 pr-4 bg-surface-container-highest border-0 rounded-lg text-on-surface focus:ring-2 focus:ring-primary transition-all duration-300 placeholder:text-outline/50"
                  id="login-email"
                  placeholder="you@example.com"
                  type="email"
                  autoComplete="username"
                  value={form.employeeId}
                  onChange={(event) => setForm((prev) => ({ ...prev, employeeId: event.target.value }))}
                />
              </div>
            </div>
            <div className="space-y-2">
              <label htmlFor="login-password" className="block text-[0.75rem] font-semibold uppercase tracking-widest text-on-surface-variant ml-1">Password</label>
              <div className="relative group">
                <div className="absolute inset-y-0 left-4 flex items-center pointer-events-none text-outline">
                  <Shield size={20} />
                </div>
                <input
                  className="w-full h-14 pl-12 pr-4 bg-surface-container-highest border-0 rounded-lg text-on-surface focus:ring-2 focus:ring-primary transition-all duration-300 placeholder:text-outline/50"
                  id="login-password"
                  placeholder="••••••••"
                  type="password"
                  autoComplete="current-password"
                  value={form.password}
                  onChange={(event) => setForm((prev) => ({ ...prev, password: event.target.value }))}
                />
              </div>
            </div>
            {error && <p role="alert" className="text-sm font-medium text-error">{error}</p>}
            <div className="flex items-center justify-between">
              <a href={ADMIN_URL} target="_blank" rel="noreferrer" className="text-sm font-semibold text-primary hover:text-primary-container transition-colors duration-200">
                Forgot password?
              </a>
              <span className="text-xs font-semibold text-on-surface-variant">Use the account your manager invited you with</span>
            </div>
            <button type="submit" disabled={isSigningIn} className="w-full h-14 disabled:opacity-60 bg-gradient-to-br from-primary to-primary-container text-white font-headline font-bold rounded-lg shadow-lg hover:shadow-xl active:scale-[0.98] transition-all duration-300 flex items-center justify-center gap-2">
              {isSigningIn ? 'Signing in…' : 'Sign In'}
              <ChevronRight size={20} />
            </button>
          </form>
        </div>
        <p className="mt-6 text-center text-xs text-on-surface-variant">
          <a href={`${ADMIN_URL}/terms`} target="_blank" rel="noreferrer" className="font-semibold text-primary hover:underline">Terms of service</a>
          {' · '}
          <a href={`${ADMIN_URL}/privacy`} target="_blank" rel="noreferrer" className="font-semibold text-primary hover:underline">Privacy notice</a>
        </p>
      </main>
    </div>
  );
}
