import { NavLink } from 'react-router-dom';
import { classNames } from '../../utils/helpers';

const mainNavItems = [
  { to: '/', label: 'Home', icon: 'home' },
  { to: '/search', label: 'Search', icon: 'search' },
  { to: '/library', label: 'Library', icon: 'library_music' },
];

const yourMusicItems = [
  { to: '/playlists', label: 'Liked Songs', icon: 'favorite' },
  { to: '/import', label: 'Downloads', icon: 'download' },
];

const bottomItems = [
  { to: '/settings', label: 'Settings', icon: 'settings' },
];

export default function Sidebar({ onClose }: { onClose?: () => void }) {
  return (
    <aside className="sidebar">
      {/* Close button (mobile) */}
      <button className="sidebar-close-btn" onClick={onClose} aria-label="Close menu">
        <span className="material-symbols-outlined">close</span>
      </button>

      {/* Brand Logo */}
      <div className="sidebar-brand">
        <div className="sidebar-brand-icon">
          <span className="material-symbols-outlined" style={{ fontSize: 18, fontVariationSettings: "'FILL' 1" }}>
            music_note
          </span>
        </div>
        <span className="sidebar-brand-text">Fuck Capitalism</span>
      </div>

      {/* Main Navigation */}
      <nav className="sidebar-nav">
        {mainNavItems.map(item => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === '/'}
            className={({ isActive }) =>
              classNames('sidebar-nav-item', isActive && 'sidebar-nav-item--active')
            }
          >
            <span className="material-symbols-outlined">{item.icon}</span>
            <span>{item.label}</span>
          </NavLink>
        ))}

        <div className="sidebar-section-label">Your Music</div>

        {yourMusicItems.map(item => (
          <NavLink
            key={item.to}
            to={item.to}
            className={({ isActive }) =>
              classNames('sidebar-nav-item', isActive && 'sidebar-nav-item--active')
            }
          >
            <span className="material-symbols-outlined">{item.icon}</span>
            <span>{item.label}</span>
          </NavLink>
        ))}

        {bottomItems.map(item => (
          <NavLink
            key={item.to}
            to={item.to}
            className={({ isActive }) =>
              classNames('sidebar-nav-item', isActive && 'sidebar-nav-item--active')
            }
          >
            <span className="material-symbols-outlined">{item.icon}</span>
            <span>{item.label}</span>
          </NavLink>
        ))}
      </nav>

      {/* User Profile */}
      <div className="sidebar-user">
        <div className="sidebar-user-avatar">
          <div className="sidebar-user-avatar-placeholder">U</div>
        </div>
        <div className="sidebar-user-info">
          <div className="sidebar-user-name">User profile</div>
          <div className="sidebar-user-sub">Premium Audio</div>
        </div>
      </div>
    </aside>
  );
}
