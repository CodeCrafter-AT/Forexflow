import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Activity, User, Lock, Eye, EyeOff, AlertCircle, ArrowRight } from 'lucide-react';
import { usePortfolio } from '../context/PortfolioContext';

const MotionDiv = motion.div;

const Login = () => {
  const navigate = useNavigate();
  const { authenticate } = usePortfolio();
  const [mode, setMode] = useState('login'); // 'login' | 'signup'
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [showWakeHint, setShowWakeHint] = useState(false);

  useEffect(() => {
    if (!isLoading) {
      setShowWakeHint(false);
      return undefined;
    }
    const timer = setTimeout(() => setShowWakeHint(true), 3000);
    return () => clearTimeout(timer);
  }, [isLoading]);

  const handleModeSwitch = (nextMode) => {
    setMode(nextMode);
    setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const trimmedName = username.trim();
    if (!trimmedName) {
      setError('Please enter your Name / Username.');
      return;
    }
    if (trimmedName.length < 3) {
      setError('Name must be at least 3 characters.');
      return;
    }
    if (!password) {
      setError('Please enter your password.');
      return;
    }
    if (mode === 'signup' && password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    setIsLoading(true);
    try {
      await authenticate(mode, trimmedName, password);
      navigate('/', { replace: true });
    } catch (err) {
      setError(err?.message || 'Authentication failed. Please check your credentials.');
    } finally {
      setIsLoading(false);
    }
  };

  const isSignup = mode === 'signup';

  return (
    <div className="min-h-screen w-full bg-[#050507] text-slate-100 flex items-center justify-center p-4 relative overflow-hidden font-sans antialiased">
      <div className="absolute -top-40 left-1/2 -translate-x-1/2 w-[560px] h-[560px] bg-indigo-600/15 blur-[130px] rounded-full pointer-events-none" />
      <div className="absolute -bottom-40 right-1/4 w-[420px] h-[420px] bg-emerald-500/10 blur-[130px] rounded-full pointer-events-none" />

      <MotionDiv
        initial={{ opacity: 0, y: 12, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.35 }}
        className="w-full max-w-md bg-[#0d0e12]/95 backdrop-blur-2xl border border-white/10 shadow-2xl rounded-3xl p-8 z-10 relative overflow-hidden"
      >
        <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-indigo-500 via-emerald-400 to-indigo-500" />

        {/* Brand Header */}
        <div className="flex flex-col items-center text-center mb-7">
          <div className="size-14 bg-indigo-600/20 border border-indigo-500/40 rounded-2xl flex items-center justify-center mb-4 shadow-[0_0_25px_rgba(79,70,229,0.3)]">
            <Activity className="size-7 text-indigo-400" />
          </div>
          <h1 className="text-2xl font-black text-white tracking-tight">
            Forex<span className="text-indigo-400">Flow</span>
          </h1>
          <p className="text-xs font-semibold text-slate-400 mt-1">
            {isSignup
              ? 'Create a simulated institutional trading desk ($100,000 balance)'
              : 'Sign in to access live execution, analysis & automation'}
          </p>
        </div>

        {/* Tab Switcher */}
        <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#060709] border border-white/10 rounded-xl mb-6">
          <button
            type="button"
            onClick={() => handleModeSwitch('login')}
            className={`py-2.5 text-xs font-bold uppercase tracking-wider rounded-lg transition-all ${
              !isSignup
                ? 'bg-indigo-600 text-white shadow-md'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            Log In
          </button>
          <button
            type="button"
            onClick={() => handleModeSwitch('signup')}
            className={`py-2.5 text-xs font-bold uppercase tracking-wider rounded-lg transition-all ${
              isSignup
                ? 'bg-indigo-600 text-white shadow-md'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            Sign Up
          </button>
        </div>

        {/* Inline Error Banner */}
        {error && (
          <div
            role="alert"
            className="mb-5 p-3.5 bg-rose-500/15 border border-rose-500/40 rounded-xl text-rose-300 text-xs font-semibold flex items-start gap-2.5"
          >
            <AlertCircle className="size-4 text-rose-400 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="auth-username"
              className="block text-[11px] font-bold uppercase tracking-wider text-slate-300"
            >
              Name
            </label>
            <div className="relative group">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                <User className="size-4 text-slate-400 group-focus-within:text-indigo-400 transition-colors" />
              </div>
              <input
                id="auth-username"
                type="text"
                autoComplete="username"
                value={username}
                onChange={(e) => {
                  setUsername(e.target.value);
                  if (error) setError('');
                }}
                placeholder="Enter your name"
                className="w-full bg-[#060709] border border-white/15 rounded-xl py-3.5 pl-10 pr-4 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500/40 transition-all"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="auth-password"
              className="block text-[11px] font-bold uppercase tracking-wider text-slate-300"
            >
              Password
            </label>
            <div className="relative group">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                <Lock className="size-4 text-slate-400 group-focus-within:text-indigo-400 transition-colors" />
              </div>
              <input
                id="auth-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete={isSignup ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (error) setError('');
                }}
                placeholder={isSignup ? 'Minimum 6 characters' : 'Enter your password'}
                className="w-full bg-[#060709] border border-white/15 rounded-xl py-3.5 pl-10 pr-11 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500/40 transition-all font-mono"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-white transition-colors"
              >
                {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={isLoading}
            className="w-full mt-2 bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-sm uppercase tracking-wider py-3.5 rounded-xl shadow-[0_0_24px_rgba(79,70,229,0.35)] transition-all active:scale-[0.99] disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
          >
            <span>{isLoading ? (isSignup ? 'Creating Account...' : 'Signing In...') : (isSignup ? 'Create Account' : 'Log In')}</span>
            {!isLoading && <ArrowRight className="size-4" />}
          </button>
          {showWakeHint && (
            <p className="text-[11px] text-center text-slate-400 pt-1">
              Waking up the trading server—this can take up to 20–30 seconds on first request...
            </p>
          )}
        </form>
      </MotionDiv>
    </div>
  );
};

export default Login;
