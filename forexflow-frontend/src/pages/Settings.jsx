import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckCircle2, AlertCircle } from 'lucide-react';
import Sidebar from '../components/Sidebar';
import { usePortfolio } from '../context/PortfolioContext';

function formatJoinedDate(rawDate) {
  if (!rawDate) return '—';
  const parsed = new Date(rawDate);
  if (Number.isNaN(parsed.getTime())) return String(rawDate);
  return parsed
    .toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    })
    .toUpperCase();
}

const Settings = () => {
  const navigate = useNavigate();
  const { balance, user, resetAccount, logout } = usePortfolio();
  const [isResetting, setIsResetting] = useState(false);
  const [resetMessage, setResetMessage] = useState('');
  const [resetError, setResetError] = useState('');

  const handleReset = async () => {
    if (!user || isResetting) return;
    setIsResetting(true);
    setResetMessage('');
    setResetError('');
    try {
      await resetAccount();
      const successText = 'Account reset to $100,000.00 successfully!';
      setResetMessage(successText);
      window.alert(successText);
    } catch (err) {
      setResetError(err?.message || 'Failed to reset account. Please try again.');
    } finally {
      setIsResetting(false);
    }
  };

  return (
    <div className="flex h-screen overflow-hidden bg-[#050505] text-slate-200 font-sans antialiased selection:bg-indigo-500/30">
      <Sidebar />

      <main className="flex-1 flex flex-col overflow-y-auto relative p-8 md:p-12 gap-10">
        <header>
          <h1 className="text-4xl font-black text-white tracking-tighter uppercase italic">
            Account <span className="text-indigo-500">Profile</span>
          </h1>
          <p className="text-slate-400 mt-2 font-medium">
            Manage your trading account session and simulated capital allocation.
          </p>
        </header>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {/* Section 1: User Profile */}
          <div className="p-8 bg-[#0a0a0c] border border-white/5 w-full rounded-[30px] flex flex-col gap-8 shadow-xl">
            <div className="flex justify-between items-center">
              <h2 className="text-xl font-black text-white uppercase tracking-widest">
                Authentication
              </h2>
              <span
                className={`px-4 py-1.5 ${
                  user
                    ? 'bg-indigo-500/10 text-indigo-400 border-indigo-500/20'
                    : 'bg-rose-500/10 text-rose-500 border-rose-500/20'
                } border rounded-xl text-xs font-black uppercase tracking-wider`}
              >
                {user ? 'Online' : 'Offline'}
              </span>
            </div>

            <div className="space-y-4">
              <div className="p-4 bg-white/5 rounded-2xl border border-white/5 flex justify-between items-center">
                <div>
                  <h3 className="text-[10px] font-black text-slate-500 uppercase tracking-widest">
                    USERNAME
                  </h3>
                  <p className="text-sm text-white mt-1 font-bold">{user?.username || 'Guest'}</p>
                </div>
              </div>
              <div className="p-4 bg-white/5 rounded-2xl border border-white/5 flex justify-between items-center">
                <div>
                  <h3 className="text-[10px] font-black text-slate-500 uppercase tracking-widest">
                    USER ID
                  </h3>
                  <p className="text-sm text-white mt-1 font-mono tracking-wider">
                    user_{user?.id ?? 0}_live
                  </p>
                </div>
              </div>
              <div className="p-4 bg-white/5 rounded-2xl border border-white/5 flex justify-between items-center">
                <div>
                  <h3 className="text-[10px] font-black text-slate-500 uppercase tracking-widest">
                    LEVERAGE TIER
                  </h3>
                  <p className="text-sm text-white mt-1 font-bold">
                    1:{user?.leverage ?? 500}
                  </p>
                </div>
              </div>
              <div className="p-4 bg-white/5 rounded-2xl border border-white/5 flex justify-between items-center">
                <div>
                  <h3 className="text-[10px] font-black text-slate-500 uppercase tracking-widest">
                    DATE JOINED
                  </h3>
                  <p className="text-sm text-white mt-1 font-bold">
                    {formatJoinedDate(user?.created_at)}
                  </p>
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-white/5">
              <button
                type="button"
                onClick={() => {
                  logout();
                  navigate('/login', { replace: true });
                }}
                className={`w-full py-4 text-xs font-black rounded-2xl border transition-all uppercase tracking-widest ${
                  user
                    ? 'bg-black text-slate-300 border-white/10 hover:bg-white/5'
                    : 'bg-indigo-500 text-white shadow-lg shadow-indigo-500/20 hover:brightness-110'
                }`}
              >
                {user ? 'Log Out of Node' : 'Log In to Node'}
              </button>
            </div>
          </div>

          {/* Section 2: Account Factory Reset */}
          <div className="p-8 bg-[#0a0a0c] border border-white/5 w-full rounded-[30px] flex flex-col gap-6 shadow-xl h-fit">
            <div className="flex justify-between items-center">
              <h2 className="text-xl font-black text-white uppercase tracking-widest">
                Capital Base
              </h2>
              <span className="px-3 py-1 bg-white/5 text-slate-400 border border-white/10 rounded-lg text-xs font-bold uppercase tracking-wider">
                Simulated
              </span>
            </div>

            {resetMessage && (
              <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs font-semibold flex items-center gap-2.5">
                <CheckCircle2 className="size-4 text-emerald-400 shrink-0" />
                <span>{resetMessage}</span>
              </div>
            )}

            {resetError && (
              <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs font-semibold flex items-center gap-2.5">
                <AlertCircle className="size-4 text-rose-400 shrink-0" />
                <span>{resetError}</span>
              </div>
            )}

            <div className="p-8 bg-indigo-500/5 rounded-[24px] border border-indigo-500/10 flex flex-col gap-6 text-center mt-2">
              <div>
                <h3 className="text-[10px] font-black text-indigo-400 uppercase tracking-widest">
                  ACTIVE EQUITY
                </h3>
                <p className="text-5xl text-white font-black mt-3 tracking-tighter italic tabular-nums">
                  ${Number(balance || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                </p>
              </div>
              <p className="text-xs text-slate-400 font-medium px-4">
                Resets your available balance to $100,000.00, zeroes realized P&amp;L, and closes
                any open positions. Closed trade history is preserved.
              </p>
              <button
                type="button"
                disabled={isResetting || !user}
                onClick={handleReset}
                className="mt-2 w-full py-4 bg-indigo-500 text-[#050505] font-black uppercase tracking-widest text-xs rounded-xl hover:brightness-110 transition-all shadow-xl shadow-indigo-500/10 disabled:opacity-50"
              >
                {isResetting ? 'Resetting Account...' : 'Reset Account to $100,000.00'}
              </button>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};

export default Settings;
