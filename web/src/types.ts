export interface ChapterItem {
  time: number;
  title: string;
}

export interface FilmItem {
  id: string;
  title: string;
  duration: number;
  aspect: number;
  step: number;
  poster: string;
  poster_s: string;
  poster_hd: string;
  playlist: string;
  levels: string[];
  mp4: string;
  collection: string;
  chapters: ChapterItem[];
}

export interface RouteItem {
  name: string;
  url: string;
}

export interface GalleryData {
  title: string;
  release: string;
  collections: Record<string, string>;
  routes: RouteItem[];
  credits: string[];
  films: FilmItem[];
}

declare global {
  interface Window {
    __videositeHlsCount?: number;
    __setCoverSharpenPaused?: (paused: boolean) => void;
    Hls?: typeof import('hls.js').default;
  }
}
