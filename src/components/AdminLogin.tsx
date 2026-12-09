import React, { useState } from 'react';
import { CarFront, LockKeyhole } from 'lucide-react';

interface AdminLoginProps {
  configured: boolean;
  submitting: boolean;
  message: string;
  onSubmit: (username: string, password: string) => Promise<void>;
}

export const AdminLogin: React.FC<AdminLoginProps> = ({
  configured,
  submitting,
  message,
  onSubmit,
}) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    await onSubmit(username, password);
  };

  return (
    <main className="min-h-screen flex items-center justify-center bg-[#0b1120] text-slate-100 p-5">
      <section className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900/90 shadow-2xl shadow-black/30 overflow-hidden">
        <div className="p-8">
          <div className="flex items-center justify-center gap-3 mb-8">
            <div className="w-11 h-11 rounded-xl bg-teal-500/15 border border-teal-500/30 flex items-center justify-center text-teal-400">
              <CarFront className="w-6 h-6" />
            </div>
            <div className="text-xl font-bold tracking-tight">
              SmartPark <span className="text-teal-400">Hub</span>
            </div>
          </div>

          <div className="text-center mb-7">
            <div className="w-12 h-12 mx-auto mb-4 rounded-full bg-slate-800 flex items-center justify-center text-teal-300">
              <LockKeyhole className="w-5 h-5" />
            </div>
            <h1 className="text-xl font-bold">Login Administrator</h1>
            <p className="text-sm text-slate-400 mt-1">
              Masuk untuk mengelola SmartPark Hub
            </p>
          </div>

          {configured ? (
            <form onSubmit={handleSubmit} className="space-y-4">
              <label className="block space-y-1.5">
                <span className="text-sm font-medium text-slate-300">Username</span>
                <input
                  type="text"
                  autoComplete="username"
                  required
                  value={username}
                  onChange={(event) => setUsername(event.target.value)}
                  className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3.5 py-3 text-sm text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-teal-400"
                  placeholder="Username admin"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-sm font-medium text-slate-300">Password</span>
                <input
                  type="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3.5 py-3 text-sm text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-teal-400"
                  placeholder="Password admin"
                />
              </label>

              {message && (
                <p role="alert" className="text-sm text-rose-300">
                  {message}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-lg bg-teal-500 hover:bg-teal-400 disabled:opacity-60 px-4 py-3 text-sm font-semibold text-slate-950 transition-colors cursor-pointer"
              >
                {submitting ? 'Memeriksa...' : 'Masuk'}
              </button>
            </form>
          ) : (
            <p
              role="alert"
              className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-200"
            >
              {message ||
                'Autentikasi belum tersedia. Administrator perlu mengatur kredensial di environment server.'}
            </p>
          )}
        </div>
      </section>
    </main>
  );
};
