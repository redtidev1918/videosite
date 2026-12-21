import React from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import 'swiper/css';
import 'swiper/css/pagination';
import 'swiper/css/effect-fade';
import './styles/app.css';
import { App } from './App';
import type { GalleryData } from './types';

function readGalleryData(): GalleryData {
  const el = document.getElementById('videosite-data');
  if (el?.textContent) {
    try {
      return JSON.parse(el.textContent) as GalleryData;
    } catch (err) {
      console.error('Failed to parse videosite-data:', err);
    }
  }
  return {
    title: document.title || 'Video Gallery',
    release: '',
    collections: {},
    routes: [],
    credits: [],
    films: [],
  };
}

const data = readGalleryData();
const rootEl = document.getElementById('root');
if (rootEl) {
  const root = createRoot(rootEl);
  flushSync(() => {
    root.render(<App data={data} />);
  });
}

// Register Workbox Service Worker with subpath-safe relative URL
if ('serviceWorker' in navigator && /^https?:$/i.test(location.protocol)) {
  window.addEventListener(
    'load',
    () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    },
    { once: true }
  );
}
