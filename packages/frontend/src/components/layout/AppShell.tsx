import { useState } from 'react';
import { Outlet } from 'react-router-dom';
import Sidebar from './Sidebar';
import PlayerBar from '../player/PlayerBar';
import { useKeyboardShortcuts } from '../../hooks/useKeyboardShortcuts';
import { useLibrary } from '../../context/LibraryContext';

export default function AppShell() {
  useKeyboardShortcuts();
  const { searchQuery, setSearchQuery } = useLibrary();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  return (
    <div className={`app-shell${sidebarOpen ? ' sidebar-open' : ''}`}>
      {/* Sidebar backdrop overlay (mobile) */}
      {sidebarOpen && <div className="sidebar-backdrop" onClick={() => setSidebarOpen(false)} />}

      {/* Sidebar (desktop fixed / mobile off-canvas) */}
      <Sidebar onClose={() => setSidebarOpen(false)} />

      {/* Top Nav (desktop) */}
      <header className="top-nav">
        <div className="top-nav-search">
          <span className="material-symbols-outlined">search</span>
          <input
            type="text"
            placeholder="Search tracks, artists, or labels..."
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
          />
        </div>
        <div className="top-nav-actions">
          <button className="top-nav-btn">
            <span className="material-symbols-outlined">notifications</span>
          </button>
          <button className="top-nav-btn">
            <span className="material-symbols-outlined">account_circle</span>
          </button>
        </div>
      </header>

      {/* Mobile top bar with hamburger */}
      <MobileTopBar onMenuClick={() => setSidebarOpen(prev => !prev)} />

      {/* Main content area */}
      <main className="main-content">
        <Outlet />
      </main>

      {/* Fixed bottom player bar */}
      <PlayerBar />
    </div>
  );
}

function MobileTopBar({ onMenuClick }: { onMenuClick: () => void }) {
  return (
    <header className="mobile-topbar">
      <button className="mobile-topbar-hamburger" onClick={onMenuClick} aria-label="Toggle menu">
        <span className="material-symbols-outlined">menu</span>
      </button>
      <span className="mobile-topbar-logo">Fuck Capitalism</span>
      <button className="mobile-topbar-search-btn" aria-label="Search">
        <span className="material-symbols-outlined">search</span>
      </button>
    </header>
  );
}
