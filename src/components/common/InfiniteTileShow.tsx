import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ArrowUpRight, X, Pause, Play, MapPin, Calendar } from 'lucide-react';
import type { AmlodaShowcaseTile } from '../../assets/amlodaAssets.ts';
import type { NavTab } from '../layout/Sidebar.tsx';

interface InfiniteTileShowProps {
  tiles: AmlodaShowcaseTile[];
  direction?: 'left' | 'right';
  durationSec?: number;
  size?: 'compact' | 'standard' | 'gallery';
  onNavigate?: (tab: NavTab) => void;
  showControls?: boolean;
  label?: string;
}

export const InfiniteTileShow: React.FC<InfiniteTileShowProps> = ({
  tiles,
  direction = 'left',
  durationSec = 46,
  size = 'standard',
  onNavigate,
  showControls = false,
  label,
}) => {
  const [selectedTile, setSelectedTile] = useState<AmlodaShowcaseTile | null>(null);
  const [paused, setPaused] = useState(false);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  // Duplicate tiles seamlessly for infinite 50% loop
  const loopTiles = [...tiles, ...tiles];

  const cardWidthClass =
    size === 'compact'
      ? 'w-[240px] sm:w-[272px]'
      : size === 'gallery'
      ? 'w-[300px] sm:w-[350px]'
      : 'w-[270px] sm:w-[310px]';

  const photoHeightClass =
    size === 'compact'
      ? 'h-[146px]'
      : size === 'gallery'
      ? 'h-[205px]'
      : 'h-[172px]';

  const handleImageError = (id: string) => {
    setFailedImages((prev) => ({ ...prev, [id]: true }));
  };

  return (
    <div className="relative">
      {(label || showControls) && (
        <div className="flex items-center justify-between gap-4 mb-3">
          {label && (
            <div className="flex items-center gap-3 min-w-0">
              <span className="font-mono-num text-[11px] uppercase tracking-[0.14em] text-[#625C53] dark:text-[#A9A193] whitespace-nowrap">
                {label}
              </span>
              <span className="hidden sm:block h-px w-16 bg-[#DFD9CD] dark:bg-[#2F2A24]" />
            </div>
          )}
          {showControls && (
            <button
              type="button"
              onClick={() => setPaused((p) => !p)}
              className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#625C53] dark:text-[#A9A193] hover:text-[#1F1D1A] dark:hover:text-[#F2ECE1] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              aria-label={paused ? 'Resume showcase scroll' : 'Pause showcase scroll'}
            >
              {paused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
              <span>{paused ? 'Resume Reel' : 'Pause Reel'}</span>
            </button>
          )}
        </div>
      )}

      {/* Edge-faded Marquee Container */}
      <div className="marquee-wrapper py-2">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 w-10 sm:w-20 z-10 bg-gradient-to-r from-[#F6F3EC] dark:from-[#141311] to-transparent"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 w-10 sm:w-20 z-10 bg-gradient-to-l from-[#F6F3EC] dark:from-[#141311] to-transparent"
        />

        <div
          className={`marquee-track gap-4 sm:gap-5 ${
            direction === 'left' ? 'marquee-left' : 'marquee-right'
          }`}
          style={{
            animationDuration: `${durationSec}s`,
            animationPlayState: paused ? 'paused' : undefined,
          }}
        >
          {loopTiles.map((tile, idx) => {
            const isDuplicate = idx >= tiles.length;
            const imgFailed = failedImages[tile.id];

            if (tile.variant === 'ledger') {
              return (
                <button
                  key={`${tile.id}-${idx}`}
                  type="button"
                  tabIndex={isDuplicate ? -1 : 0}
                  onClick={() => setSelectedTile(tile)}
                  className={`${cardWidthClass} shrink-0 text-left group bg-[#EDE8DC] dark:bg-[#1E1B17] border border-[#DFD9CD] dark:border-[#322C25] p-5 flex flex-col justify-between transition-transform duration-300 ease-out hover:-translate-y-1 cursor-pointer`}
                  style={{ minHeight: size === 'compact' ? '218px' : size === 'gallery' ? '278px' : '248px' }}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#D6CEBE] dark:border-[#3A332B]">
                      <span className="font-mono-num text-[10px] uppercase tracking-[0.14em] text-[#9A5A12] dark:text-[#DDA052] whitespace-nowrap">
                        {tile.category}
                      </span>
                      <span className="font-mono-num text-[10px] text-[#625C53] dark:text-[#9E9587] whitespace-nowrap">
                        {tile.year}
                      </span>
                    </div>
                    <h4 className="font-display text-lg sm:text-[19px] leading-snug font-medium text-[#1F1D1A] dark:text-[#F2ECE1] mt-4 group-hover:text-[#1D4E3E] dark:group-hover:text-[#52A888] transition-colors">
                      {tile.title}
                    </h4>
                    <p className="text-[12px] text-[#625C53] dark:text-[#A9A193] mt-1">
                      {tile.hindiTitle}
                    </p>
                    <p className="text-[12.5px] leading-relaxed text-[#524C44] dark:text-[#B3AA9C] mt-3 line-clamp-3">
                      {tile.description}
                    </p>
                  </div>

                  <div className="pt-3 mt-4 border-t border-[#D6CEBE] dark:border-[#3A332B] flex items-center justify-between gap-2">
                    <span className="font-mono-num text-[12px] font-semibold text-[#1D4E3E] dark:text-[#52A888] whitespace-nowrap">
                      {tile.metric}
                    </span>
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#625C53] dark:text-[#A9A193] group-hover:text-[#1F1D1A] dark:group-hover:text-[#F2ECE1] whitespace-nowrap">
                      Inspect
                      <ArrowUpRight className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                    </span>
                  </div>
                </button>
              );
            }

            return (
              <button
                key={`${tile.id}-${idx}`}
                type="button"
                tabIndex={isDuplicate ? -1 : 0}
                onClick={() => setSelectedTile(tile)}
                className={`${cardWidthClass} shrink-0 text-left group bg-[#FFFEFB] dark:bg-[#1C1A17] border border-[#DFD9CD] dark:border-[#2F2A24] p-2.5 flex flex-col justify-between transition-transform duration-300 ease-out hover:-translate-y-1 cursor-pointer`}
              >
                <div>
                  <div className={`relative w-full ${photoHeightClass} overflow-hidden bg-[#E5DEC9] dark:bg-[#26221D]`}>
                    {tile.image && !imgFailed ? (
                      <img
                        src={tile.image}
                        alt={tile.title}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        onError={() => handleImageError(tile.id)}
                        className="w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.05]"
                      />
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center">
                        <span className="font-display text-lg text-[#1D4E3E] dark:text-[#52A888]">
                          {tile.hindiTitle}
                        </span>
                        <span className="font-mono-num text-[10px] uppercase tracking-widest text-[#625C53] dark:text-[#9E9587] mt-1">
                          {tile.ward}
                        </span>
                      </div>
                    )}
                    <div
                      aria-hidden="true"
                      className="absolute inset-0 bg-[#1F1D1A]/0 group-hover:bg-[#1F1D1A]/10 transition-colors duration-300"
                    />
                  </div>

                  <div className="px-1.5 pt-3 pb-1">
                    <div className="flex items-center justify-between gap-2 text-[10px] font-mono-num uppercase tracking-[0.12em] text-[#625C53] dark:text-[#A9A193]">
                      <span className="truncate">{tile.ward}</span>
                      <span className="shrink-0">{tile.metric}</span>
                    </div>
                    <h4 className="font-display text-[15.5px] leading-snug font-medium text-[#1F1D1A] dark:text-[#F2ECE1] mt-1.5 truncate group-hover:text-[#1D4E3E] dark:group-hover:text-[#52A888] transition-colors">
                      {tile.title}
                    </h4>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Archival Plate Inspection Modal */}
      <AnimatePresence>
        {selectedTile && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={() => setSelectedTile(null)}
            className="fixed inset-0 z-50 bg-[#141311]/70 backdrop-blur-[2px] flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="tile-modal-title"
          >
            <motion.div
              initial={{ opacity: 0, y: 16, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.98 }}
              transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-xl bg-[#FFFEFB] dark:bg-[#1C1A17] border border-[#C9C0B0] dark:border-[#3E372F] text-[#1F1D1A] dark:text-[#F2ECE1] overflow-hidden"
            >
              {selectedTile.image && !failedImages[selectedTile.id] && (
                <div className="aspect-[16/10] w-full bg-[#E5DEC9] dark:bg-[#26221D] overflow-hidden border-b border-[#DFD9CD] dark:border-[#2F2A24]">
                  <img
                    src={selectedTile.image}
                    alt={selectedTile.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
              )}

              <div className="p-6 sm:p-7">
                <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#DFD9CD] dark:border-[#2F2A24]">
                  <div>
                    <p className="font-mono-num text-[11px] uppercase tracking-[0.14em] text-[#9A5A12] dark:text-[#DDA052]">
                      {selectedTile.category} · {selectedTile.hindiTitle}
                    </p>
                    <h3
                      id="tile-modal-title"
                      className="font-display text-2xl sm:text-[26px] font-medium mt-1 leading-tight"
                    >
                      {selectedTile.title}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedTile(null)}
                    className="p-1.5 text-[#625C53] dark:text-[#A9A193] hover:text-[#1F1D1A] dark:hover:text-[#F2ECE1] transition-colors cursor-pointer shrink-0"
                    aria-label="Close plate"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <p className="text-[14px] leading-relaxed text-[#4B463F] dark:text-[#C4BCB0] mt-4">
                  {selectedTile.description}
                </p>

                <div className="mt-5 pt-4 border-t border-[#DFD9CD] dark:border-[#2F2A24] flex flex-wrap items-center justify-between gap-4 text-[12px]">
                  <div className="flex items-center gap-5 text-[#625C53] dark:text-[#A9A193] font-mono-num">
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5" />
                      {selectedTile.ward}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5" />
                      {selectedTile.year}
                    </span>
                  </div>

                  {onNavigate && selectedTile.targetTab ? (
                    <button
                      type="button"
                      onClick={() => {
                        const dest = selectedTile.targetTab!;
                        setSelectedTile(null);
                        onNavigate(dest);
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#1D4E3E] hover:bg-[#163C30] dark:bg-[#52A888] dark:hover:bg-[#64BB9B] text-[#FFFEFB] dark:text-[#111916] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ledger-press"
                    >
                      Open Module
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
                  ) : (
                    <span className="font-mono-num font-semibold text-[#1D4E3E] dark:text-[#52A888]">
                      {selectedTile.metric}
                    </span>
                  )}
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
