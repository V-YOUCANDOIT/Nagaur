import React, { useState, useRef } from 'react';
import { Download, Upload } from 'lucide-react';
import { AMLODA_VILLAGE_INFO } from '../../assets/amlodaAssets.ts';

const PALETTES = {
  forest: { label: 'Civic Forest', bg: '#1D4E3E', fg: '#F6F3EC', accent: '#DDA052', sub: '#D1DFD8' },
  brass: { label: 'Heritage Ochre', bg: '#7E4710', fg: '#FFFEFB', accent: '#F2E2C4', sub: '#EBD9BA' },
  gazette: { label: 'Ivory Gazette', bg: '#F6F3EC', fg: '#1F1D1A', accent: '#1D4E3E', sub: '#524C44' },
};

export const PosterStudioView: React.FC = () => {
  const [theme, setTheme] = useState<keyof typeof PALETTES>('forest');
  const [headline, setHeadline] = useState('Clean Drinking Water & Solar Lanes for Every Ward');
  const [subline, setSubline] = useState('Gram Sabha & Door-to-Door Sampark · Saturday, 10:00 AM at Banyan Chaupal');
  const [workerName, setWorkerName] = useState('Vikram Singh Shekhawat');
  const [designation, setDesignation] = useState('Booth #106 In-Charge · Ward 6');
  const [morcha, setMorcha] = useState('Yuva (Youth) Wing');
  const [portrait, setPortrait] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const pal = PALETTES[theme];

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setPortrait(String(reader.result));
    reader.readAsDataURL(file);
  };

  const handleDownloadPng = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = 1080;
    const H = 1350;
    canvas.width = W;
    canvas.height = H;

    // Background
    ctx.fillStyle = pal.bg;
    ctx.fillRect(0, 0, W, H);

    // Outer frame rule
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 4;
    ctx.strokeRect(48, 48, W - 96, H - 96);

    // Top eyebrow
    ctx.fillStyle = pal.accent;
    ctx.font = '600 26px "IBM Plex Mono", monospace';
    ctx.fillText(`GRAM PANCHAYAT AMLODA · ${morcha.toUpperCase()}`, 96, 130);

    // Divider
    ctx.fillRect(96, 160, W - 192, 2);

    // Headline word-wrap
    ctx.fillStyle = pal.fg;
    ctx.font = '500 72px Georgia, serif';
    const words = headline.split(' ');
    let line = '';
    let y = 290;
    for (const w of words) {
      const test = line ? `${line} ${w}` : w;
      if (ctx.measureText(test).width > W - 192) {
        ctx.fillText(line, 96, y);
        line = w;
        y += 88;
      } else {
        line = test;
      }
    }
    if (line) {
      ctx.fillText(line, 96, y);
      y += 88;
    }

    // Subline wrap
    ctx.fillStyle = pal.sub;
    ctx.font = '400 34px sans-serif';
    line = '';
    y += 28;
    for (const w of subline.split(' ')) {
      const test = line ? `${line} ${w}` : w;
      if (ctx.measureText(test).width > W - 192) {
        ctx.fillText(line, 96, y);
        line = w;
        y += 48;
      } else {
        line = test;
      }
    }
    if (line) ctx.fillText(line, 96, y);

    // Footer band
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(96, 1080);
    ctx.lineTo(W - 96, 1080);
    ctx.stroke();

    const finishExport = () => {
      ctx.fillStyle = pal.fg;
      ctx.font = '600 44px Georgia, serif';
      ctx.fillText(workerName, portrait ? 270 : 96, 1170);
      ctx.fillStyle = pal.accent;
      ctx.font = '500 26px "IBM Plex Mono", monospace';
      ctx.fillText(designation, portrait ? 270 : 96, 1218);

      const url = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = url;
      a.download = `amloda-poster-${workerName.toLowerCase().replace(/\s+/g, '-')}.png`;
      a.click();
    };

    if (portrait) {
      const img = new Image();
      img.onload = () => {
        ctx.save();
        ctx.beginPath();
        ctx.rect(96, 1110, 140, 140);
        ctx.clip();
        ctx.drawImage(img, 96, 1110, 140, 140);
        ctx.restore();
        ctx.strokeStyle = pal.accent;
        ctx.lineWidth = 3;
        ctx.strokeRect(96, 1110, 140, 140);
        finishExport();
      };
      img.src = portrait;
    } else {
      finishExport();
    }
  };

  return (
    <div className="px-5 sm:px-8 py-6 sm:py-8 space-y-8 max-w-[1340px] mx-auto">
      <div className="pb-5 border-b border-[#DFD9CD] dark:border-[#2F2A24]">
        <p className="font-mono-num text-[10.5px] uppercase tracking-[0.16em] text-[#9A5A12] dark:text-[#DDA052]">
          Offline Collateral Studio · PNG Generator
        </p>
        <h2 className="font-display text-3xl font-medium tracking-[-0.015em] mt-1">
          Worker Poster & Leaflet Studio
        </h2>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Controls */}
        <div className="lg:col-span-6 bg-[#FFFEFB] dark:bg-[#1C1A17] border border-[#DFD9CD] dark:border-[#2F2A24] p-6 space-y-4">
          <div>
            <label className="block font-mono-num text-[10.5px] uppercase tracking-[0.12em] text-[#625C53] mb-2">
              Edition Palette
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(Object.keys(PALETTES) as (keyof typeof PALETTES)[]).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setTheme(k)}
                  className={`py-2 px-3 border text-[12px] font-medium cursor-pointer ${
                    theme === k
                      ? 'border-[#1F1D1A] dark:border-[#F2ECE1] bg-[#EDE8DC] dark:bg-[#26221D]'
                      : 'border-[#DFD9CD] dark:border-[#2F2A24]'
                  }`}
                >
                  {PALETTES[k].label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block font-mono-num text-[10.5px] uppercase tracking-[0.12em] text-[#625C53] mb-1">
              Poster Headline
            </label>
            <textarea rows={2} value={headline} onChange={(e) => setHeadline(e.target.value)} className="w-full px-3 py-2 bg-[#F6F3EC] dark:bg-[#141311] border border-[#C9C0B0] dark:border-[#3E372F] text-[13.5px]" />
          </div>
          <div>
            <label className="block font-mono-num text-[10.5px] uppercase tracking-[0.12em] text-[#625C53] mb-1">
              Event / Message Details
            </label>
            <textarea rows={2} value={subline} onChange={(e) => setSubline(e.target.value)} className="w-full px-3 py-2 bg-[#F6F3EC] dark:bg-[#141311] border border-[#C9C0B0] dark:border-[#3E372F] text-[13px]" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-mono-num text-[10.5px] uppercase tracking-[0.12em] text-[#625C53] mb-1">
                Worker Name
              </label>
              <input value={workerName} onChange={(e) => setWorkerName(e.target.value)} className="w-full px-3 py-2 bg-[#F6F3EC] dark:bg-[#141311] border border-[#C9C0B0] dark:border-[#3E372F] text-[13px]" />
            </div>
            <div>
              <label className="block font-mono-num text-[10.5px] uppercase tracking-[0.12em] text-[#625C53] mb-1">
                Morcha / Wing
              </label>
              <input value={morcha} onChange={(e) => setMorcha(e.target.value)} className="w-full px-3 py-2 bg-[#F6F3EC] dark:bg-[#141311] border border-[#C9C0B0] dark:border-[#3E372F] text-[13px]" />
            </div>
          </div>
          <div>
            <label className="block font-mono-num text-[10.5px] uppercase tracking-[0.12em] text-[#625C53] mb-1">
              Ward / Booth Title
            </label>
            <input value={designation} onChange={(e) => setDesignation(e.target.value)} className="w-full px-3 py-2 bg-[#F6F3EC] dark:bg-[#141311] border border-[#C9C0B0] dark:border-[#3E372F] text-[13px]" />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <label className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#C9C0B0] dark:border-[#3E372F] text-[12px] font-medium cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              <span>{portrait ? 'Change Photo' : 'Add Portrait'}</span>
              <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
            </label>
            <button
              type="button"
              onClick={handleDownloadPng}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#1D4E3E] hover:bg-[#163C30] dark:bg-[#52A888] dark:hover:bg-[#64BB9B] text-[#FFFEFB] dark:text-[#111916] text-[13px] font-medium cursor-pointer"
            >
              <Download className="w-4 h-4" /> Download PNG Poster
            </button>
          </div>
        </div>

        {/* Live Poster Preview */}
        <div className="lg:col-span-6 flex justify-center">
          <div
            className="w-full max-w-[420px] aspect-[4/5] p-6 sm:p-8 flex flex-col justify-between transition-colors"
            style={{ backgroundColor: pal.bg, color: pal.fg }}
          >
            <div className="border-2 h-full p-5 flex flex-col justify-between" style={{ borderColor: pal.accent }}>
              <div>
                <p className="font-mono-num text-[10px] uppercase tracking-[0.14em]" style={{ color: pal.accent }}>
                  {AMLODA_VILLAGE_INFO.hindiName} · {morcha}
                </p>
                <div className="h-px my-3" style={{ backgroundColor: pal.accent }} />
                <h3 className="font-display text-2xl sm:text-[28px] leading-[1.15] font-medium mt-4">
                  {headline}
                </h3>
                <p className="text-[13px] leading-relaxed mt-4" style={{ color: pal.sub }}>
                  {subline}
                </p>
              </div>

              <div className="pt-4 border-t flex items-center gap-3.5" style={{ borderColor: pal.accent }}>
                {portrait && (
                  <img
                    src={portrait}
                    alt={workerName}
                    className="w-14 h-14 object-cover shrink-0 border"
                    style={{ borderColor: pal.accent }}
                  />
                )}
                <div className="min-w-0">
                  <p className="font-display text-lg font-medium truncate">{workerName}</p>
                  <p className="font-mono-num text-[10px] truncate" style={{ color: pal.accent }}>
                    {designation}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <canvas ref={canvasRef} className="hidden" />
    </div>
  );
};
