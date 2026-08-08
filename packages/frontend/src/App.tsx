import { Routes, Route } from 'react-router-dom';
import { PlayerProvider } from './context/PlayerContext';
import { LibraryProvider } from './context/LibraryContext';
import { ToastProvider } from './components/ui/Toast';
import AppShell from './components/layout/AppShell';
import HomePage from './pages/HomePage';
import LibraryPage from './pages/LibraryPage';
import ImportPage from './pages/ImportPage';
import PlaylistPage from './pages/PlaylistPage';
import PlaylistDetail from './pages/PlaylistDetail';
import SearchPage from './pages/SearchPage';

export default function App() {
  return (
    <Routes>
      <Route
        path="/"
        element={
          <PlayerProvider>
            <LibraryProvider>
              <ToastProvider>
                <AppShell />
              </ToastProvider>
            </LibraryProvider>
          </PlayerProvider>
        }
      >
        <Route index element={<HomePage />} />
        <Route path="library" element={<LibraryPage />} />
        <Route path="import" element={<ImportPage />} />
        <Route path="search" element={<SearchPage />} />
        <Route path="playlists" element={<PlaylistPage />} />
        <Route path="playlists/:id" element={<PlaylistDetail />} />
      </Route>
    </Routes>
  );
}
