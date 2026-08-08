import client from './client';
import { Song } from '../utils/types';

export async function resolveYouTubeAudio(
  songs: { title: string; artist: string }[]
): Promise<{ title: string; artist: string; youtubeVideoId: string | null; youtubeTitle?: string; status: string; matchScore?: number; matchLog?: string[] }[]> {
  const res = await client.post('/audio/resolve', { songs });
  return res.data.results;
}

export async function getAudioStream(videoId: string): Promise<string | null> {
  const res = await client.get(`/audio/stream/${videoId}`);
  return res.data.streamUrl;
}

export async function searchYouTube(query: string): Promise<any[]> {
  const res = await client.get('/audio/search', { params: { q: query } });
  return res.data.results;
}
