import { useLibrary } from '../context/LibraryContext';
import { usePlayer } from '../context/PlayerContext';
import { formatDuration } from '../utils/helpers';
import Carousel from '../components/ui/Carousel';
export default function HomePage() {
  const { songs, playlists } = useLibrary();
  const { state, currentSong, playSong, togglePlay } = usePlayer();

  const recentSongs = songs.slice(-8).reverse();
  const continueListening = songs.slice(0, 4);
  const likedSongs = songs.slice(0, 5);
  const upNext = state.queue.filter((_, i) => i > state.queueIndex).slice(0, 4);


  return (
    <div className="page">
      {/* ── Greeting ── */}
      <section className="mb-12">
        <h1 className="font-display mb-2" style={{ color: 'var(--text-primary)' }}>
          Good evening, Rebel
        </h1>
        <p
          className="font-body-lg"
          style={{ color: 'var(--text-secondary)', maxWidth: 600 }}
        >
          The playlist of the revolution starts here. High-fidelity audio, zero corporate strings attached.
        </p>
      </section>

      {/* ═══════════════════════════════════════
          SECTION 1 — Continue Listening + Resume + Up Next
          ═══════════════════════════════════════ */}
      <section className="mb-16">
        <div className="flex items-center justify-between mb-6">
          <h2 className="font-headline-md" style={{ color: 'var(--text-primary)' }}>
            Continue Listening
          </h2>
          <a
            href="/library"
            className="font-label-caps"
            style={{ color: 'var(--text-secondary)', textDecoration: 'none' }}
            onClick={e => { e.preventDefault(); window.history.pushState({}, '', '/library'); }}
          >
            See all
          </a>
        </div>
        <Carousel className="carousel-album" gap="var(--card-gap)">
          {continueListening.length > 0 ? continueListening.map(song => (
            <div
              key={song.id}
              className="album-card group"
              onClick={() => playSong(song, songs)}
            >
              <div className="album-card-image">
                {song.albumArt ? (
                  <img
                    src={song.albumArt}
                    alt={song.album}
                    className="album-hover-scale w-full h-full object-cover"
                  />
                ) : (
                  <div
                    className="w-full h-full flex items-center justify-center"
                    style={{ background: 'var(--bg-card)' }}
                  >
                    <span className="material-symbols-outlined" style={{ color: 'var(--text-muted)', fontSize: 32 }}>
                      music_note
                    </span>
                  </div>
                )}
                <div className="play-overlay absolute inset-0 flex items-center justify-center rounded-[inherit]">
                  <span
                    className="material-symbols-outlined"
                    style={{ color: 'var(--text-primary)', fontSize: 48, fontVariationSettings: "'FILL' 1" }}
                  >
                    play_circle
                  </span>
                </div>
              </div>
              <div className="album-card-title">{song.title}</div>
              <div className="album-card-artist">{song.artist}</div>
            </div>
          )) : (
            <>
              {[1, 2, 3, 4].map(i => (
                <div
                  key={i}
                  className="album-card"
                  style={{ opacity: 0.3, cursor: 'default' }}
                >
                  <div
                    className="album-card-image"
                    style={{
                      background: 'var(--bg-card)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <span className="material-symbols-outlined" style={{ color: 'var(--text-muted)', fontSize: 36 }}>
                      music_note
                    </span>
                  </div>
                  <div
                    style={{
                      height: 14,
                      width: '70%',
                      background: 'var(--bg-card)',
                      borderRadius: 4,
                      marginBottom: 8,
                    }}
                  />
                  <div
                    style={{
                      height: 12,
                      width: '50%',
                      background: 'var(--bg-card)',
                      borderRadius: 4,
                    }}
                  />
                </div>
              ))}
            </>
          )}
	        </Carousel>
        {(currentSong || upNext.length > 0) && (
          <div className="grid" style={{ gridTemplateColumns: '1fr 1fr', gap: 32, marginTop: 32 }}>
            {/* Resume — Where you left off */}
            {currentSong && (
              <div
                className="bento-card-sm"
                style={{ minHeight: 120, cursor: 'pointer' }}
                onClick={togglePlay}
              >
                {currentSong.albumArt ? (
                  <img
                    src={currentSong.albumArt}
                    alt={currentSong.album}
                    className="bento-card-sm-image"
                  />
                ) : (
                  <div className="bento-card-sm-image" style={{ background: 'var(--bg-card)', opacity: 0.6 }} />
                )}
                <div
                  style={{
                    position: 'absolute',
                    inset: 0,
                    background: 'linear-gradient(to right, rgba(0,0,0,0.7) 0%, rgba(0,0,0,0.2) 100%)',
                  }}
                />
                <div className="bento-card-sm-content" style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                  <div
                    style={{
                      width: 48,
                      height: 48,
                      borderRadius: '50%',
                      background: 'var(--accent)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <span
                      className="material-symbols-outlined"
                      style={{ color: '#000', fontSize: 28, fontVariationSettings: "'FILL' 1" }}
                    >
                      {state.isPlaying ? 'pause' : 'play_arrow'}
                    </span>
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <div
                      className="font-label-caps"
                      style={{ color: 'var(--text-secondary)', marginBottom: 4 }}
                    >
                      RESUME PLAYING
                    </div>
                    <div className="bento-card-sm-title" style={{ fontSize: 18, lineHeight: '24px' }}>
                      {currentSong.title}
                    </div>
                    <p className="bento-card-sm-subtitle">{currentSong.artist}</p>
                  </div>
                </div>
              </div>
            )}

            {/* Up Next */}
            {upNext.length > 0 && (
              <div
                className="bento-card-sm"
                style={{ minHeight: 120, background: 'var(--bg-card)', border: '1px solid rgba(39,39,42,0.1)' }}
              >
                <div style={{ position: 'relative', zIndex: 1 }}>
                  <div
                    className="font-label-caps"
                    style={{ color: 'var(--text-secondary)', marginBottom: 12 }}
                  >
                    UP NEXT
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {upNext.slice(0, 3).map((song, i) => (
                      <div
                        key={`${song.id}-${i}`}
                        className="track-list-item"
                        style={{ padding: '4px 8px' }}
                        onClick={() => playSong(song, state.queue)}
                      >
                        <span className="track-list-item-index" style={{ width: 20, fontSize: 11, textAlign: 'right' }}>
                          {state.queueIndex + 1}
                        </span>
                        <div className="track-list-item-art" style={{ width: 32, height: 32 }}>
                          {song.albumArt ? (
                            <img src={song.albumArt} alt={song.album} />
                          ) : (
                            <div style={{ width: '100%', height: '100%', background: 'var(--bg-panel)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                              <span className="material-symbols-outlined" style={{ fontSize: 14, color: 'var(--text-muted)' }}>music_note</span>
                            </div>
                          )}
                        </div>
                        <div className="track-list-item-info">
                          <div className="track-list-item-title" style={{ fontSize: 13 }}>{song.title}</div>
                          <div className="track-list-item-artist" style={{ fontSize: 11 }}>{song.artist}</div>
                        </div>
                        <span className="track-list-item-duration" style={{ fontSize: 11 }}>{formatDuration(song.duration)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* ═══════════════════════════════════════
          SECTION 2 — Recently Imported (Bento Grid)
          ═══════════════════════════════════════ */}
      <section className="mb-16">
        <div className="flex items-center justify-between mb-6">
          <h2 className="font-headline-md" style={{ color: 'var(--text-primary)' }}>
            Recently Imported
          </h2>
        </div>

        {recentSongs.length > 0 ? (
          <div className="grid carousel carousel-bento" style={{ gridTemplateColumns: '2fr 1fr', gap: 32 }}>
            {/* Main Large Featured */}
            <div
              className="bento-card"
              onClick={() => playSong(recentSongs[0], recentSongs)}
            >
              <div style={{ height: 400, width: '100%', position: 'relative' }}>
                {recentSongs[0].albumArt ? (
                  <img
                    src={recentSongs[0].albumArt}
                    alt={recentSongs[0].album}
                    className="bento-card-image"
                    style={{ width: '100%', height: '100%' }}
                  />
                ) : (
                  <div style={{ width: '100%', height: '100%', background: 'var(--bg-card)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <span className="material-symbols-outlined" style={{ fontSize: 48, color: 'var(--text-muted)' }}>music_note</span>
                  </div>
                )}
                <div className="bento-card-gradient" />
                <div className="bento-card-content">
                  <span className="bento-card-badge">High Fidelity</span>
                  <h3 className="bento-card-title">{recentSongs[0].title}</h3>
                  <p className="bento-card-subtitle">{recentSongs[0].artist}</p>
                </div>
                <div className="bento-card-play-btn">
                  <span className="material-symbols-outlined">play_arrow</span>
                </div>
              </div>
            </div>

            {/* Vertical Side Stack */}
            <div className="bento-side-stack" style={{ display: 'flex', flexDirection: 'column', gap: 32 }}>
              {recentSongs.slice(1, 3).map(song => (
                <div
                  key={song.id}
                  className="bento-card-sm"
                  onClick={() => playSong(song, recentSongs)}
                  style={{ minHeight: 184 }}
                >
                  {song.albumArt ? (
                    <img
                      src={song.albumArt}
                      alt={song.album}
                      className="bento-card-sm-image"
                    />
                  ) : (
                    <div className="bento-card-sm-image" style={{ background: 'var(--bg-card)', opacity: 0.6 }} />
                  )}
                  <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to top, rgba(0,0,0,0.6) 0%, transparent 60%)' }} />
                  <div className="bento-card-sm-content">
                    <h3 className="bento-card-sm-title">{song.title}</h3>
                    <p className="bento-card-sm-subtitle">{song.artist}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div
            className="bento-card-sm"
            style={{
              minHeight: 200,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              border: '1px solid rgba(39,39,42,0.15)',
            }}
          >
            <p className="font-body-md" style={{ color: 'var(--text-muted)' }}>
              Import songs to see them here
            </p>
          </div>
        )}
      </section>

      {/* ═══════════════════════════════════════
          SECTION 3 — Liked Songs + Category Grid
          ═══════════════════════════════════════ */}
      <section className="grid section-split" style={{ gridTemplateColumns: '1fr 1fr', gap: 48 }}>
        {/* Liked Songs */}
        <div>
          <div className="flex items-center justify-between mb-6">
            <h2 className="font-headline-md" style={{ color: 'var(--text-primary)' }}>
              Liked Songs
            </h2>
            <button
              className="font-label-caps"
              style={{
                color: 'var(--text-secondary)',
                background: 'none',
                border: 'none',
                cursor: 'pointer',
              }}
              onClick={() => likedSongs.length > 0 && playSong(likedSongs[0], likedSongs)}
            >
              Play all
            </button>
          </div>
          <div className="home-liked-songs-scroll">
            <div className="home-liked-songs-tracklist">
              {likedSongs.length > 0 ? likedSongs.map((song, i) => (
                <div
                  key={song.id}
                  className="track-list-item"
                  onClick={() => playSong(song, likedSongs)}
                >
                  <span className="track-list-item-index">{i + 1}</span>
                  <span className="track-list-item-play">
                    <span className="material-symbols-outlined">play_arrow</span>
                  </span>
                  <div className="track-list-item-art">
                    {song.albumArt ? (
                      <img src={song.albumArt} alt={song.album} />
                    ) : (
                      <div style={{ width: '100%', height: '100%', background: 'var(--bg-card)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <span className="material-symbols-outlined" style={{ fontSize: 16, color: 'var(--text-muted)' }}>music_note</span>
                      </div>
                    )}
                  </div>
                  <div className="track-list-item-info">
                    <div className="track-list-item-title">{song.title}</div>
                    <div className="track-list-item-artist">{song.artist}</div>
                  </div>
                  <span className="track-list-item-duration">{formatDuration(song.duration)}</span>
                  <button
                    className="track-list-item-action"
                    onClick={e => { e.stopPropagation(); }}
                    title="Like"
                  >
                    <span className="material-symbols-outlined">favorite</span>
                  </button>
                </div>
              )) : (
                <div style={{ padding: 32, textAlign: 'center', color: 'var(--text-muted)' }}>
                  <span className="material-symbols-outlined" style={{ fontSize: 36, display: 'block', marginBottom: 8 }}>favorite</span>
                  <p className="font-body-md">Your liked songs will appear here</p>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Category Grid — 2x2 */}
        <div>
          <h2 className="font-headline-md mb-6" style={{ color: 'var(--text-primary)' }}>
            Browse
          </h2>
          <Carousel className="carousel-mix" gap={16}>
            {[
              { label: 'PLAYLISTS', icon: 'playlist_play', gradient: 'linear-gradient(135deg, #1a1a2e, #16213e)' },
              { label: 'JAMMING', icon: 'stadia_controller', gradient: 'linear-gradient(135deg, #2d1b69, #1a1a2e)' },
              { label: 'SMART MIXES', icon: 'auto_awesome', gradient: 'linear-gradient(135deg, #1a3a3a, #0d2137)' },
              { label: 'MOOD RADIO', icon: 'radio', gradient: 'linear-gradient(135deg, #3a1a1a, #2e1515)' },
            ].map(cat => (
              <div
                key={cat.label}
                className="mix-card group"
                style={{ background: cat.gradient, aspectRatio: '16 / 9' }}
              >
                <div
                  className="mix-card-overlay"
                  style={{
                    background: 'rgba(0,0,0,0.3)',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'center',
                    alignItems: 'center',
                    gap: 8,
                  }}
                >
                  <span className="material-symbols-outlined" style={{ color: 'var(--text-primary)', fontSize: 28, opacity: 0.8 }}>
                    {cat.icon}
                  </span>
                  <span className="mix-card-label" style={{ fontSize: 10, letterSpacing: '0.15em' }}>
                    {cat.label}
                  </span>
                </div>
              </div>
            ))}
          </Carousel>
        </div>
      </section>
    </div>
  );
}
