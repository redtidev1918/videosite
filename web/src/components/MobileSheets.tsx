import React from 'react';
import { Drawer } from 'vaul';
import { Check, Globe, Layers, X } from 'lucide-react';
import type { RouteItem } from '../types';
import { buildRouteUrl, siteKey } from '../lib/format';

interface MobileSheetsProps {
  mode: 'collections' | 'routes' | null;
  onClose: () => void;
  collections: Array<{ key: string; label: string; count: number }>;
  activeCollection: string;
  onSelectCollection: (key: string) => void;
  routes: RouteItem[];
}

export const MobileSheets: React.FC<MobileSheetsProps> = ({
  mode,
  onClose,
  collections,
  activeCollection,
  onSelectCollection,
  routes,
}) => {
  const currentKey = siteKey(location);
  const title = mode === 'collections' ? '作品分组' : '切换访问线路';

  return (
    <Drawer.Root
      open={mode !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      shouldScaleBackground
    >
      <Drawer.Portal>
        <Drawer.Overlay className="fixed inset-0 z-[50] bg-black/45 backdrop-blur-[4px]" />
        <Drawer.Content
          aria-describedby={undefined}
          className="fixed bottom-0 left-0 right-0 z-[60] outline-none flex flex-col max-h-[82dvh] rounded-t-[28px] lg-glass-sheet pb-[max(16px,env(safe-area-inset-bottom))]"
        >
          <div className="pt-3 pb-2 flex justify-center shrink-0">
            <div className="w-10 h-1.5 rounded-full bg-[var(--vs-border-strong)]" />
          </div>

          <div className="px-5 pb-3 flex items-center justify-between border-b border-[var(--vs-border)] shrink-0">
            <Drawer.Title className="m-0 text-[17px] font-semibold tracking-[-0.02em] text-[var(--vs-ink)] flex items-center gap-2">
              {mode === 'collections' ? (
                <Layers className="w-4.5 h-4.5 text-[var(--vs-accent)]" />
              ) : (
                <Globe className="w-4.5 h-4.5 text-[var(--vs-accent)]" />
              )}
              <span>{title}</span>
            </Drawer.Title>
            <button
              type="button"
              onClick={onClose}
              aria-label="关闭"
              className="w-8 h-8 rounded-full vs-icon-btn flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-4 overflow-y-auto flex flex-col gap-2">
            {mode === 'collections' &&
              collections.map((item) => {
                const isActive = activeCollection === item.key;
                return (
                  <button
                    key={item.key || '__all'}
                    type="button"
                    onClick={() => {
                      onSelectCollection(item.key);
                      onClose();
                    }}
                    className={`w-full flex items-center justify-between px-4 py-3.5 rounded-[14px] text-left transition-all border cursor-pointer ${
                      isActive
                        ? 'bg-[var(--vs-accent-soft)] border-[var(--vs-accent)]/35 text-[var(--vs-accent-ink)] font-semibold'
                        : 'bg-[var(--vs-surface)] border-[var(--vs-border)] text-[var(--vs-ink)] hover:border-[var(--vs-border-strong)]'
                    }`}
                  >
                    <span className="text-[15px]">{item.label}</span>
                    <span className="inline-flex items-center gap-2">
                      <span className="text-[12px] text-[var(--vs-ink-3)] tabular-nums">{item.count} 部</span>
                      {isActive && <Check className="w-4 h-4 text-[var(--vs-accent)]" />}
                    </span>
                  </button>
                );
              })}

            {mode === 'routes' &&
              routes.map((route) => {
                const isCurrent = siteKey(route.url) === currentKey;
                const href = buildRouteUrl(route.url, { collection: activeCollection });
                if (isCurrent) {
                  return (
                    <div
                      key={route.url}
                      className="w-full flex items-center justify-between px-4 py-3.5 rounded-[14px] bg-[var(--vs-accent-soft)] border border-[var(--vs-accent)]/30 text-[var(--vs-accent-ink)] font-semibold"
                    >
                      <span className="text-[15px]">当前 · {route.name.trim()}</span>
                      <Check className="w-4 h-4 text-[var(--vs-accent)]" />
                    </div>
                  );
                }
                return (
                  <a
                    key={route.url}
                    href={href}
                    className="w-full flex items-center justify-between px-4 py-3.5 rounded-[14px] bg-[var(--vs-surface)] border border-[var(--vs-border)] text-[var(--vs-ink)] font-medium no-underline hover:border-[var(--vs-border-strong)] transition-colors"
                  >
                    <span className="text-[15px]">{route.name.trim()}</span>
                    <span className="text-[12px] text-[var(--vs-accent)]">切换 →</span>
                  </a>
                );
              })}
          </div>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
};
