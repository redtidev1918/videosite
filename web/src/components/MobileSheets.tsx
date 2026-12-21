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
        <Drawer.Overlay className="fixed inset-0 z-[50] bg-black/35 backdrop-blur-[4px]" />
        <Drawer.Content
          aria-describedby={undefined}
          className="fixed bottom-0 left-0 right-0 z-[60] outline-none flex flex-col max-h-[82dvh] rounded-t-[28px] lg-glass-sheet pb-[max(16px,env(safe-area-inset-bottom))]"
        >
          {/* iOS Grabber Pill */}
          <div className="pt-3 pb-2 flex justify-center shrink-0">
            <div className="w-10 h-1.5 rounded-full bg-black/20" />
          </div>

          <div className="px-5 pb-3 flex items-center justify-between border-b border-black/[0.06] shrink-0">
            <Drawer.Title className="m-0 text-[18px] font-bold tracking-[-0.02em] text-[#1d1d1f] flex items-center gap-2">
              {mode === 'collections' ? (
                <Layers className="w-4.5 h-4.5 text-[#5b52d6]" />
              ) : (
                <Globe className="w-4.5 h-4.5 text-[#5b52d6]" />
              )}
              <span>{title}</span>
            </Drawer.Title>
            <button
              type="button"
              onClick={onClose}
              aria-label="关闭"
              className="w-8 h-8 rounded-full bg-black/[0.07] hover:bg-black/[0.12] flex items-center justify-center text-[#3a3a3c] border-0 cursor-pointer"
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
                    className={`w-full flex items-center justify-between px-4 py-3.5 rounded-[16px] text-left transition-all border cursor-pointer ${
                      isActive
                        ? 'bg-[#5b52d6]/12 border-[#5b52d6]/30 text-[#3f35a3] font-semibold'
                        : 'bg-white/75 border-black/[0.05] text-[#1d1d1f] hover:bg-white'
                    }`}
                  >
                    <span className="text-[15px]">{item.label}</span>
                    <span className="inline-flex items-center gap-2">
                      <span className="text-[12px] text-[#6e6e73] tabular-nums">{item.count} 部</span>
                      {isActive && <Check className="w-4 h-4 text-[#5b52d6]" />}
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
                      className="w-full flex items-center justify-between px-4 py-3.5 rounded-[16px] bg-[#5b52d6]/10 border border-[#5b52d6]/25 text-[#3f35a3] font-semibold"
                    >
                      <span className="text-[15px]">当前 · {route.name.trim()}</span>
                      <Check className="w-4 h-4 text-[#5b52d6]" />
                    </div>
                  );
                }
                return (
                  <a
                    key={route.url}
                    href={href}
                    className="w-full flex items-center justify-between px-4 py-3.5 rounded-[16px] bg-white/80 border border-black/[0.05] text-[#1d1d1f] font-medium no-underline hover:bg-white transition-colors"
                  >
                    <span className="text-[15px]">{route.name.trim()}</span>
                    <span className="text-[12px] text-[#5b52d6]">切换 →</span>
                  </a>
                );
              })}
          </div>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
};
