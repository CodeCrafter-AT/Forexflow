import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  Calculator,
  LineChart,
  LayoutGrid,
  Settings as SettingsIcon,
  PieChart,
  LogOut,
} from 'lucide-react';
import { usePortfolio } from '../context/PortfolioContext';

const Sidebar = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, balance, logout } = usePortfolio();

  const links = [
    { to: '/', icon: Calculator, label: 'Converter' },
    { to: '/analysis', icon: LineChart, label: 'Analysis' },
    { to: '/dashboard', icon: LayoutGrid, label: 'Live Desk' },
    { to: '/pnl', icon: PieChart, label: 'PnL' },
    { to: '/settings', icon: SettingsIcon, label: 'Settings' },
  ];

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  const formattedBalance = Number(balance || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

  const userInitial = user?.username ? user.username.charAt(0).toUpperCase() : 'T';

  return (
    <aside className="w-20 lg:w-64 bg-[#0a0a0c] border-r border-white/5 flex flex-col shrink-0 z-20">
      <div className="h-20 flex items-center justify-center lg:justify-start lg:px-8 border-b border-white/5">
        <div className="flex items-center gap-3">
          <div className="size-8 bg-indigo-600 rounded-lg flex items-center justify-center shadow-[0_0_15px_rgba(79,70,229,0.5)]">
            <Activity className="size-5 text-white" />
          </div>
          <span className="text-lg font-bold text-white tracking-tight hidden lg:block">
            Forex<span className="text-indigo-500">Flow</span>
          </span>
        </div>
      </div>

      <nav className="flex-1 py-6 px-3 lg:px-4 space-y-2">
        {links.map((link) => {
          const isActive = location.pathname === link.to;
          const Icon = link.icon;
          return (
            <Link
              key={link.to}
              to={link.to}
              className={`flex items-center justify-center lg:justify-start gap-4 px-3 lg:px-4 py-3 rounded-xl font-medium transition-all group ${
                isActive
                  ? 'bg-indigo-500/10 text-indigo-400 border border-indigo-500/20'
                  : 'text-slate-400 hover:text-white hover:bg-white/5 border border-transparent'
              }`}
            >
              <Icon
                className={`size-5 ${
                  isActive ? '' : 'group-hover:text-indigo-400 transition-colors'
                }`}
              />
              <span className="text-sm hidden lg:block tracking-widest">{link.label}</span>
            </Link>
          );
        })}
      </nav>

      {user && (
        <div className="p-3 lg:p-4 border-t border-white/5 space-y-3">
          <div className="flex items-center justify-center lg:justify-start gap-3 p-2.5 rounded-xl bg-white/[0.03] border border-white/10">
            <div
              className="size-9 rounded-lg bg-indigo-500/20 border border-indigo-500/30 flex items-center justify-center text-sm font-black text-indigo-300 shrink-0"
              title={user.username}
            >
              {userInitial}
            </div>
            <div className="hidden lg:block min-w-0 flex-1">
              <p className="text-xs font-bold text-white truncate">{user.username}</p>
              <p className="text-[11px] font-semibold text-emerald-400 tabular-nums truncate">
                ${formattedBalance}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center justify-center lg:justify-start gap-3 px-3 lg:px-4 py-2.5 rounded-xl text-xs font-bold uppercase tracking-widest text-rose-400 bg-rose-500/5 hover:bg-rose-500/15 border border-rose-500/20 transition-all"
            title="Log Out"
          >
            <LogOut className="size-4 shrink-0" />
            <span className="hidden lg:block">Log Out</span>
          </button>
        </div>
      )}
    </aside>
  );
};

export default Sidebar;
