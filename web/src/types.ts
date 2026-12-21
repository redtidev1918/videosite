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
  summary?: string;
}

export interface RouteItem {
  name: string;
  url: string;
}

export interface BrandLink {
  label: string;
  url: string;
}

export interface BrandConfig {
  name: string;
  accent?: string;
  mark?: 'none' | 'slashes' | 'dot';
  links?: BrandLink[];
}

export interface PortfolioProject {
  key: string;
  name: string;
  label: string;
  genre: string;
  description: string;
  primary: string;
  secondary?: string | null;
  secondaryLabel?: string;
}

export interface PortfolioConfig {
  name?: string;
  heading: string;
  subtitle?: string;
  github?: string;
  projects: PortfolioProject[];
}

export interface GalleryData {
  title: string;
  release: string;
  collections: Record<string, string>;
  routes: RouteItem[];
  credits: string[];
  films: FilmItem[];
  hero?: boolean | null;
  brand?: BrandConfig | null;
  portfolio?: PortfolioConfig | null;
}

declare global {
  interface Window {
    __videositeHlsCount?: number;
    __setCoverSharpenPaused?: (paused: boolean) => void;
    Hls?: typeof import('hls.js').default;
  }
}
