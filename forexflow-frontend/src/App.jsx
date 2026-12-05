import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { PortfolioProvider, usePortfolio } from './context/PortfolioContext';
import GlobalRiskWatcher from './components/GlobalRiskWatcher';

// Pages
import CurrencyConverter from './pages/CurrencyConverter';
import LiveDesk from './pages/LiveDesk';
import HistoricalAnalysis from './pages/HistoricalAnalysis';
import Settings from './pages/Settings';
import PnL from './pages/PnL';
import Login from './pages/Login';

import './index.css';

const ProtectedRoute = ({ children }) => {
  const { user, token } = usePortfolio();
  if (!user || !token) {
    return <Navigate to="/login" replace />;
  }
  return children;
};

const AuthBarrier = () => {
  const { user, token } = usePortfolio();
  if (user && token) {
    return <Navigate to="/" replace />;
  }
  return <Login />;
};

const AppShell = () => {
  const { user, token } = usePortfolio();
  const isAuthenticated = Boolean(user && token);

  return (
    <>
      {isAuthenticated && <GlobalRiskWatcher />}
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<AuthBarrier />} />
          <Route path="/" element={<ProtectedRoute><CurrencyConverter /></ProtectedRoute>} />
          <Route path="/dashboard" element={<ProtectedRoute><LiveDesk /></ProtectedRoute>} />
          <Route path="/analysis" element={<ProtectedRoute><HistoricalAnalysis /></ProtectedRoute>} />
          <Route path="/settings" element={<ProtectedRoute><Settings /></ProtectedRoute>} />
          <Route path="/pnl" element={<ProtectedRoute><PnL /></ProtectedRoute>} />
          <Route path="*" element={<Navigate to={isAuthenticated ? '/' : '/login'} replace />} />
        </Routes>
      </BrowserRouter>
    </>
  );
};

const App = () => {
  return (
    <PortfolioProvider>
      <AppShell />
    </PortfolioProvider>
  );
};

export default App;
