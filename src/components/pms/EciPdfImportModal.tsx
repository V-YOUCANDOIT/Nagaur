import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { apiRequest } from '../../lib/api.ts';
import { useToast } from '../../context/ToastContext.tsx';
import type { PollingBooth } from '../../types/index.ts';
import { Upload, FileText, X, Check, AlertTriangle, History, ScanText } from 'lucide-react';

interface ParsedVoter {
  serial_no: number;
  epic_no: string;
  full_name: string;
  guardian_name: string;
  house_no: string;
  age: number;
  gender: 'Male' | 'Female' | 'Other';
  panna_no: number;
  mohalla: string;
  is_duplicate: boolean;
  missing_house_no: boolean;
}

interface ParseResponse {
  needsOcr: boolean;
  extractedByGemini?: boolean;
  filename: string;
  message?: string;
  suggested_booth?: { id: string; booth_number: number; name: string; ward_number: number } | null;
  metadata: {
    constituency: string;
    booth_number: number | null;
    polling_station: string;
    mohalla: string;
  };
  summary: {
    total_parsed: number;
    duplicates: number;
    missing_house_no: number;
    households_detected: number;
  };
  voters: ParsedVoter[];
}

interface ImportBatch {
  id: string;
  filename: string;
  booth_number: number | null;
  booth_name: string | null;
  imported_by_name: string;
  total_parsed: number;
  total_imported: number;
  duplicates_flagged: number;
  households_created: number;
  status: string;
  created_at: string;
}

const BHORDA_SECTIONS_LIST = [
  '1-सुधारो का वास, भोरड़ा',
  '2-कुम्हारो का वास, भोरड़ा',
  '3-दर्जियो का वास, भोरड़ा',
  '4-आम रास्ता, भोरड़ा',
  '5-मेघवालो का वास, भोरड़ा',
  '6-प्रवेश द्वार के पास, भोरड़ा',
  '7-आम सड़क बिजली, भोरड़ा',
  '8-आम चौराहा, भोरड़ा',
  '9-नीलकंठ रोड, भोरड़ा',
  '10-रेबारियो का वास, भोरड़ा',
  '11-घांचियों का वास, भोरड़ा',
  '12-चौधरियो का वास, भोरड़ा',
  '13-ओडो का वास, भोरड़ा',
  '14-मेडावाली गली, भोरड़ा',
];

const SAMPLE_CEO_RAJASTHAN_ROLL = `Assembly Constituency: 109 - Nagaur (Rajasthan)
Part No.: 104
Polling Station Name: Govt Sub-Center Hall, Amloda
Section: 2 - Swasthya Kendra Mohalla

Serial No: 1
RJ/12/345/610201
Name: Mahendra Singh Rathore
Father's Name: Bhawani Singh
House No: 14A
Age: 46 Gender: Male

Serial No: 2
RJ/12/345/610202
Name: Sunita Kanwar
Husband's Name: Mahendra Singh Rathore
House No: 14A
Age: 42 Gender: Female

Serial No: 3
RJ/12/345/610203
Name: Raghavendra Singh
Father's Name: Mahendra Singh Rathore
House No: 14A
Age: 19 Gender: Male

Serial No: 31
RJX7845123
Name: Kishan Lal Meghwal
Father's Name: Ramu Ram
House No: 27
Age: 54 Gender: Male

Serial No: 32
RJX7845124
Name: Kamala Devi
Husband's Name: Kishan Lal Meghwal
House No:
Age: 49 Gender: Female`;

interface EciPdfImportModalProps {
  open: boolean;
  onClose: () => void;
  booths: PollingBooth[];
  onCommitted: () => void;
}

export const EciPdfImportModal: React.FC<EciPdfImportModalProps> = ({
  open,
  onClose,
  booths,
  onCommitted,
}) => {
  const { showToast } = useToast();
  const [mode, setMode] = useState<'upload' | 'paste' | 'history'>('upload');
  const [file, setFile] = useState<File | null>(null);
  const [rawText, setRawText] = useState('');
  const [sectionHint, setSectionHint] = useState('');
  const [parsing, setParsing] = useState(false);
  const [parsingLabel, setParsingLabel] = useState('Parsing PDF…');
  const [committing, setCommitting] = useState(false);
  const [staged, setStaged] = useState<ParseResponse | null>(null);
  const [targetBoothId, setTargetBoothId] = useState('');
  const [mohalla, setMohalla] = useState('Panchayat Chowk');
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [batches, setBatches] = useState<ImportBatch[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (open && booths.length > 0 && !targetBoothId) {
      setTargetBoothId(booths[0].id);
    }
    if (open) {
      setErrorMsg(null);
      apiRequest<ImportBatch[]>('/api/voters/import-batches')
        .then(setBatches)
        .catch(() => {});
    }
  }, [open, booths]);

  const handleParseFile = async (useGemini = false) => {
    if (!file) {
      showToast('Select a CEO Rajasthan / ECI .pdf file first', 'error');
      return;
    }
    setErrorMsg(null);
    setParsing(true);
    setParsingLabel(useGemini ? 'Scanning Hindi PDF with Gemini…' : 'Parsing PDF…');
    try {
      const formData = new FormData();
      formData.append('pdf', file);
      if (useGemini) formData.append('use_gemini', '1');
      if (sectionHint.trim()) formData.append('section_hint', sectionHint.trim());
      const token = localStorage.getItem('politix_token');
      const res = await fetch('/api/voters/import-eci-pdf', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'PDF parsing failed');
      setStaged(data);
      if (data.suggested_booth?.id) setTargetBoothId(data.suggested_booth.id);
      if (data.metadata?.mohalla) setMohalla(data.metadata.mohalla);
      if (data.needsOcr) {
        showToast('Scanned PDF detected — use Gemini OCR scan or paste OCR text', 'info');
      } else {
        showToast(`Parsed ${data.summary.total_parsed} voter records`, 'success');
      }
    } catch (e: any) {
      setErrorMsg(e.message || 'Failed to parse PDF');
      showToast(e.message || 'Failed to parse PDF', 'error');
    } finally {
      setParsing(false);
    }
  };

  const handleExtractAttachedBhorda = async () => {
    setErrorMsg(null);
    setParsing(true);
    setParsingLabel('Extracting Bhorda Booth #8 PDF via Gemini…');
    try {
      const data = await apiRequest<ParseResponse>('/api/voters/extract-attached-bhorda-gemini', {
        method: 'POST',
        body: JSON.stringify({ section_hint: sectionHint || '' }),
      });
      setStaged(data);
      if (data.suggested_booth?.id) setTargetBoothId(data.suggested_booth.id);
      if (data.metadata?.mohalla) setMohalla(data.metadata.mohalla);
      showToast(`Extracted ${data.summary.total_parsed} genuine voters from Bhorda PDF`, 'success');
    } catch (e: any) {
      setErrorMsg(e.message || 'Gemini OCR failed on attached Bhorda PDF');
      showToast(e.message || 'Gemini OCR failed', 'error');
    } finally {
      setParsing(false);
    }
  };

  const handleParseText = async () => {
    if (!rawText.trim()) {
      showToast('Paste electoral roll text or load the sample roll first', 'error');
      return;
    }
    setErrorMsg(null);
    setParsing(true);
    setParsingLabel('Extracting cards…');
    try {
      const data = await apiRequest<ParseResponse>('/api/voters/import-eci-pdf', {
        method: 'POST',
        body: JSON.stringify({
          raw_text: rawText,
          filename: file?.name || 'nagaur-ceo-roll-text.txt',
        }),
      });
      setStaged(data);
      if (data.suggested_booth?.id) setTargetBoothId(data.suggested_booth.id);
      if (data.metadata?.mohalla) setMohalla(data.metadata.mohalla);
      showToast(`Parsed ${data.summary.total_parsed} voter cards`, 'success');
    } catch (e: any) {
      setErrorMsg(e.message || 'Failed to parse text');
      showToast(e.message || 'Failed to parse text', 'error');
    } finally {
      setParsing(false);
    }
  };

  const updateRowHouse = (idx: number, value: string) => {
    if (!staged) return;
    const copy = [...staged.voters];
    copy[idx] = {
      ...copy[idx],
      house_no: value,
      missing_house_no: !value.trim(),
    };
    setStaged({
      ...staged,
      voters: copy,
      summary: {
        ...staged.summary,
        missing_house_no: copy.filter((v) => v.missing_house_no).length,
      },
    });
  };

  const handleCommit = async () => {
    if (!staged || !targetBoothId) return;
    setCommitting(true);
    try {
      const result = await apiRequest<{
        importedCount: number;
        duplicateCount: number;
        householdsUpdated: number;
      }>('/api/voters/commit-eci-import', {
        method: 'POST',
        body: JSON.stringify({
          filename: staged.filename,
          booth_id: targetBoothId,
          mohalla,
          voters: staged.voters,
          skip_duplicates: skipDuplicates,
        }),
      });
      showToast(
        `Committed ${result.importedCount} voters across ${result.householdsUpdated} households (${result.duplicateCount} duplicates skipped)`,
        'success'
      );
      setStaged(null);
      setFile(null);
      setRawText('');
      onCommitted();
      onClose();
    } catch (e: any) {
      showToast(e.message || 'Commit failed', 'error');
    } finally {
      setCommitting(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-50 bg-[#141311]/75 flex items-center justify-center p-4"
        >
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-4xl max-h-[90vh] overflow-y-auto bg-[#FFFEFB] dark:bg-[#1C1A17] border border-[#C9C0B0] dark:border-[#3E372F] p-6 space-y-5"
          >
            {/* Header */}
            <div className="flex items-start justify-between pb-4 border-b border-[#DFD9CD] dark:border-[#2F2A24]">
              <div>
                <h3 className="font-display text-2xl font-medium">
                  Import ECI / CEO Rajasthan Electoral Roll
                </h3>
                <p className="text-[12.5px] text-[#625C53] dark:text-[#A9A193] mt-1">
                  Digital PDFs parse locally with pdf-parse. Scanned Hindi rolls can be extracted using Google Gemini (gemini-helium) or pasted OCR text.
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="text-[#857D71] hover:text-[#1F1D1A] dark:hover:text-[#F2ECE1] cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {errorMsg && (
              <div className="p-3.5 bg-[#F8EAE7] dark:bg-[#2B1C19] border border-[#C57B6E] dark:border-[#6E342A] text-[12.5px] flex items-start gap-2.5 text-[#7A271A] dark:text-[#F2B8AD]">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Mode Tabs */}
            <div className="flex flex-wrap items-center gap-2 border-b border-[#EDE8DC] dark:border-[#2A251F] pb-3 text-[12.5px]">
              <button
                type="button"
                onClick={() => { setMode('upload'); setStaged(null); setErrorMsg(null); }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 border cursor-pointer ${
                  mode === 'upload'
                    ? 'bg-[#1D4E3E] border-[#1D4E3E] text-[#FFFEFB] dark:bg-[#52A888] dark:border-[#52A888] dark:text-[#111916] font-medium'
                    : 'border-[#C9C0B0] dark:border-[#3E372F]'
                }`}
              >
                <Upload className="w-3.5 h-3.5" />
                Upload PDF
              </button>
              <button
                type="button"
                onClick={() => { setMode('paste'); setErrorMsg(null); }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 border cursor-pointer ${
                  mode === 'paste'
                    ? 'bg-[#1D4E3E] border-[#1D4E3E] text-[#FFFEFB] dark:bg-[#52A888] dark:border-[#52A888] dark:text-[#111916] font-medium'
                    : 'border-[#C9C0B0] dark:border-[#3E372F]'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                Paste Roll / OCR Text
              </button>
              <button
                type="button"
                onClick={() => { setMode('history'); setStaged(null); setErrorMsg(null); }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 border cursor-pointer ${
                  mode === 'history'
                    ? 'bg-[#1D4E3E] border-[#1D4E3E] text-[#FFFEFB] dark:bg-[#52A888] dark:border-[#52A888] dark:text-[#111916] font-medium'
                    : 'border-[#C9C0B0] dark:border-[#3E372F]'
                }`}
              >
                <History className="w-3.5 h-3.5" />
                Import History ({batches.length})
              </button>
            </div>

            {/* Upload Mode */}
            {mode === 'upload' && !staged && (
              <div className="space-y-4">
                <label className="block border border-dashed border-[#B9AE9A] dark:border-[#423B32] bg-[#F6F3EC] dark:bg-[#141311] p-7 text-center cursor-pointer">
                  <Upload className="w-6 h-6 mx-auto text-[#1D4E3E] dark:text-[#52A888] mb-2" />
                  <p className="text-[13.5px] font-medium">
                    {file ? file.name : 'Choose a digital or scanned ECI / CEO Rajasthan PDF (max 15 MB)'}
                  </p>
                  <p className="text-[12px] text-[#625C53] dark:text-[#A9A193] mt-1">
                    Use local pdf-parse for text PDFs or Gemini OCR for scanned Hindi pages.
                  </p>
                  <input
                    type="file"
                    accept="application/pdf,.pdf"
                    className="sr-only"
                    onChange={(e) => setFile(e.target.files?.[0] || null)}
                  />
                </label>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setRawText(SAMPLE_CEO_RAJASTHAN_ROLL);
                      setMode('paste');
                    }}
                    className="text-[12.5px] font-medium text-[#9A5A12] dark:text-[#DDA052] underline cursor-pointer"
                  >
                    Load sample CEO Rajasthan Nagaur roll text
                  </button>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={parsing || !file}
                      onClick={() => handleParseFile(false)}
                      className="px-4 py-2 border border-[#1D4E3E] dark:border-[#52A888] text-[#1D4E3E] dark:text-[#52A888] text-[12.5px] font-medium disabled:opacity-50 cursor-pointer"
                    >
                      {parsing ? parsingLabel : 'Parse Locally'}
                    </button>
                    <button
                      type="button"
                      disabled={parsing || !file}
                      onClick={() => handleParseFile(true)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#1D4E3E] dark:bg-[#52A888] text-[#FFFEFB] dark:text-[#111916] text-[12.5px] font-medium disabled:opacity-50 cursor-pointer"
                    >
                      <ScanText className="w-3.5 h-3.5" />
                      {parsing ? parsingLabel : 'Scan Hindi PDF with Gemini'}
                    </button>
                  </div>
                </div>

                {/* Attached Bhorda Part #8 Roll Direct Extraction */}
                <div className="bg-[#F6F3EC] dark:bg-[#141311] border border-[#DFD9CD] dark:border-[#2F2A24] p-4 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-[13px] font-medium">
                        Attached Roll: Bhorda Booth #8 · AC 141 Ahore (984 electors, 44 pages)
                      </p>
                      <p className="text-[11.5px] text-[#625C53] dark:text-[#A9A193]">
                        14 sections & 33 Pannas are already mapped. Optionally choose a section below to extract its scanned voter cards via Gemini.
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <select
                      value={sectionHint}
                      onChange={(e) => setSectionHint(e.target.value)}
                      className="flex-1 min-w-[220px] px-2.5 py-1.5 text-[12.5px] bg-[#FFFEFB] dark:bg-[#1C1A17] border border-[#C9C0B0] dark:border-[#3E372F]"
                    >
                      <option value="">First legible pages + Supplement</option>
                      {BHORDA_SECTIONS_LIST.map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={parsing}
                      onClick={handleExtractAttachedBhorda}
                      className="inline-flex items-center gap-1.5 px-4 py-1.5 bg-[#9A5A12] dark:bg-[#DDA052] text-[#FFFEFB] dark:text-[#141311] text-[12.5px] font-medium disabled:opacity-50 cursor-pointer"
                    >
                      <ScanText className="w-3.5 h-3.5" />
                      {parsing ? parsingLabel : 'Extract Bhorda Cards with Gemini'}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Paste Mode */}
            {mode === 'paste' && !staged && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-[12.5px] font-medium">
                    Raw Electoral Roll Text (or offline Tesseract OCR output)
                  </label>
                  <button
                    type="button"
                    onClick={() => setRawText(SAMPLE_CEO_RAJASTHAN_ROLL)}
                    className="text-[12px] font-medium text-[#9A5A12] dark:text-[#DDA052] underline cursor-pointer"
                  >
                    Insert sample Nagaur roll
                  </button>
                </div>
                <textarea
                  rows={10}
                  value={rawText}
                  onChange={(e) => setRawText(e.target.value)}
                  placeholder="Paste header + voter cards (Serial No, EPIC No, Name, Father/Husband Name, House No, Age, Gender)…"
                  className="w-full p-3 bg-[#F6F3EC] dark:bg-[#141311] border border-[#C9C0B0] dark:border-[#3E372F] font-mono-num text-[12px]"
                />
                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={parsing}
                    onClick={handleParseText}
                    className="px-5 py-2 bg-[#1D4E3E] dark:bg-[#52A888] text-[#FFFEFB] dark:text-[#111916] text-[13px] font-medium disabled:opacity-50 cursor-pointer"
                  >
                    {parsing ? parsingLabel : 'Extract & Stage Preview'}
                  </button>
                </div>
              </div>
            )}

            {/* Staging Preview Table */}
            {staged && (
              <div className="space-y-4">
                {(staged.needsOcr || staged.message) && (
                  <div className="p-3.5 bg-[#FDF4E7] dark:bg-[#2B2114] border border-[#D4A76A] dark:border-[#6A4E27] text-[12.5px] flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-start gap-2.5 flex-1">
                      <AlertTriangle className="w-4 h-4 text-[#9A5A12] shrink-0 mt-0.5" />
                      <span>
                        {staged.extractedByGemini ? 'Gemini OCR note: ' : ''}
                        {staged.message}
                      </span>
                    </div>
                    {staged.needsOcr && file && (
                      <button
                        type="button"
                        disabled={parsing}
                        onClick={() => handleParseFile(true)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#1D4E3E] text-[#FFFEFB] text-[12px] font-medium cursor-pointer shrink-0"
                      >
                        <ScanText className="w-3.5 h-3.5" />
                        {parsing ? parsingLabel : 'Scan with Gemini'}
                      </button>
                    )}
                  </div>
                )}

                {staged.voters.length > 0 && (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-[#F6F3EC] dark:bg-[#141311] border border-[#DFD9CD] dark:border-[#2F2A24] p-4 text-[12.5px]">
                      <div>
                        <label className="text-[11px] text-[#625C53] dark:text-[#A9A193] block mb-1">Target Booth</label>
                        <select
                          value={targetBoothId}
                          onChange={(e) => setTargetBoothId(e.target.value)}
                          className="w-full px-2.5 py-1.5 bg-[#FFFEFB] dark:bg-[#1C1A17] border border-[#C9C0B0] dark:border-[#3E372F]"
                        >
                          {booths.map((b) => (
                            <option key={b.id} value={b.id}>
                              Booth #{b.booth_number} — {b.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="text-[11px] text-[#625C53] dark:text-[#A9A193] block mb-1">Mohalla / Section Anchor</label>
                        <input
                          value={mohalla}
                          onChange={(e) => setMohalla(e.target.value)}
                          className="w-full px-2.5 py-1.5 bg-[#FFFEFB] dark:bg-[#1C1A17] border border-[#C9C0B0] dark:border-[#3E372F]"
                        />
                      </div>
                      <div className="flex flex-col justify-center">
                        <span className="font-mono-num text-[11.5px]">
                          <strong>{staged.summary.total_parsed}</strong> parsed ·{' '}
                          <strong className="text-[#1D4E3E] dark:text-[#52A888]">{staged.summary.households_detected}</strong> households
                        </span>
                        <span className="font-mono-num text-[11px] text-[#9E3B2B] dark:text-[#D97362] mt-0.5">
                          {staged.summary.duplicates} duplicates · {staged.summary.missing_house_no} missing house no.
                        </span>
                      </div>
                    </div>

                    <div className="overflow-x-auto border border-[#DFD9CD] dark:border-[#2F2A24]">
                      <table className="w-full text-left text-[12.5px] border-collapse">
                        <thead>
                          <tr className="bg-[#EDE8DC]/65 dark:bg-[#23201B] border-b border-[#DFD9CD] dark:border-[#2F2A24] text-[11px] text-[#625C53] dark:text-[#A9A193]">
                            <th className="py-2 px-3">Sr.</th>
                            <th className="py-2 px-3">EPIC ID</th>
                            <th className="py-2 px-3">Name & Relation</th>
                            <th className="py-2 px-3">House No.</th>
                            <th className="py-2 px-3">Age/Sex</th>
                            <th className="py-2 px-3">Panna</th>
                            <th className="py-2 px-3">Check</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#EDE8DC] dark:divide-[#2A251F]">
                          {staged.voters.map((v, idx) => (
                            <tr
                              key={`${v.epic_no}-${idx}`}
                              className={
                                v.is_duplicate
                                  ? 'bg-[#F8EAE7]/60 dark:bg-[#2B1C19]/50'
                                  : v.missing_house_no
                                  ? 'bg-[#FDF4E7]/70 dark:bg-[#2B2114]/40'
                                  : ''
                              }
                            >
                              <td className="py-2 px-3 font-mono-num">{v.serial_no}</td>
                              <td className="py-2 px-3 font-mono-num font-medium">{v.epic_no}</td>
                              <td className="py-2 px-3">
                                <span className="font-medium block">{v.full_name}</span>
                                <span className="text-[11px] text-[#625C53] dark:text-[#A9A193]">{v.guardian_name || '—'}</span>
                              </td>
                              <td className="py-2 px-3">
                                <input
                                  value={v.house_no}
                                  onChange={(e) => updateRowHouse(idx, e.target.value)}
                                  placeholder="Enter no."
                                  className="w-20 px-2 py-1 text-[12px] font-mono-num bg-[#FFFEFB] dark:bg-[#141311] border border-[#C9C0B0] dark:border-[#3E372F]"
                                />
                              </td>
                              <td className="py-2 px-3 font-mono-num">{v.age} / {v.gender[0]}</td>
                              <td className="py-2 px-3 font-mono-num">#{v.panna_no}</td>
                              <td className="py-2 px-3 text-[11px]">
                                {v.is_duplicate ? (
                                  <span className="text-[#9E3B2B] dark:text-[#D97362] font-medium">Duplicate EPIC</span>
                                ) : v.missing_house_no ? (
                                  <span className="text-[#9A5A12] dark:text-[#DDA052] font-medium">Missing house</span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 text-[#1D4E3E] dark:text-[#52A888]">
                                    <Check className="w-3 h-3" /> Ready
                                  </span>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                      <label className="inline-flex items-center gap-2 text-[12.5px] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={skipDuplicates}
                          onChange={(e) => setSkipDuplicates(e.target.checked)}
                        />
                        Skip duplicate EPIC IDs already in SQLite
                      </label>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setStaged(null)}
                          className="px-4 py-2 border border-[#C9C0B0] dark:border-[#3E372F] text-[12.5px] cursor-pointer"
                        >
                          Back
                        </button>
                        <button
                          type="button"
                          disabled={committing}
                          onClick={handleCommit}
                          className="px-5 py-2 bg-[#1D4E3E] dark:bg-[#52A888] text-[#FFFEFB] dark:text-[#111916] text-[12.5px] font-medium disabled:opacity-50 cursor-pointer"
                        >
                          {committing ? 'Committing to SQLite…' : 'Commit Batch & Group Households'}
                        </button>
                      </div>
                    </div>
                  </>
                )}

                {staged.voters.length === 0 && (
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => setStaged(null)}
                      className="px-4 py-2 border border-[#C9C0B0] dark:border-[#3E372F] text-[12.5px] cursor-pointer"
                    >
                      Back
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* History Tab */}
            {mode === 'history' && (
              <div className="overflow-x-auto border border-[#DFD9CD] dark:border-[#2F2A24]">
                {batches.length === 0 ? (
                  <p className="py-10 text-center text-[13px] text-[#625C53]">
                    No ECI PDF rolls have been imported yet.
                  </p>
                ) : (
                  <table className="w-full text-left text-[12.5px] border-collapse">
                    <thead>
                      <tr className="bg-[#EDE8DC]/65 dark:bg-[#23201B] border-b border-[#DFD9CD] dark:border-[#2F2A24] text-[11px] text-[#625C53] dark:text-[#A9A193]">
                        <th className="py-2 px-3">File</th>
                        <th className="py-2 px-3">Booth</th>
                        <th className="py-2 px-3">Imported</th>
                        <th className="py-2 px-3">Duplicates</th>
                        <th className="py-2 px-3">Households</th>
                        <th className="py-2 px-3">By</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EDE8DC] dark:divide-[#2A251F]">
                      {batches.map((b) => (
                        <tr key={b.id}>
                          <td className="py-2 px-3 font-mono-num text-[11.5px]">{b.filename}</td>
                          <td className="py-2 px-3">#{b.booth_number || '—'}</td>
                          <td className="py-2 px-3 font-mono-num">{b.total_imported}/{b.total_parsed}</td>
                          <td className="py-2 px-3 font-mono-num">{b.duplicates_flagged}</td>
                          <td className="py-2 px-3 font-mono-num">{b.households_created}</td>
                          <td className="py-2 px-3">{b.imported_by_name}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
