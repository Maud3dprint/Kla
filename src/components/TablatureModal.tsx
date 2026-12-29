import React, { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Download, FileText, X } from 'lucide-react';
import { getContrastText, getInstrumentById } from '../data/musicTheory';
import {
  CustomSampleId,
  CustomSampleMeta,
  InstrumentId,
  LooperNoteEvent,
  SectionId,
} from '../types/music';
import { generateInstrumentTablature } from '../utils/tablatureGenerator';
import { exportTablatureToPdfBlob } from '../utils/tablaturePdfExport';
import { exportInstrumentToGp5Blob } from '../utils/gp5Export';
import { triggerBlobDownload } from '../utils/wavExport';

interface TablatureModalProps {
  open: boolean;
  onClose: () => void;
  initialInstrument: InstrumentId;
  quickSlots: InstrumentId[];
  songName: string;
  bpm: number;
  scaleName: string;
  sections: SectionId[];
  sectionLabels: Partial<Record<SectionId, string>>;
  events: LooperNoteEvent[];
  customSamples: Partial<Record<CustomSampleId, CustomSampleMeta>>;
}

export const TablatureModal: React.FC<TablatureModalProps> = ({
  open,
  onClose,
  initialInstrument,
  quickSlots,
  songName,
  bpm,
  scaleName,
  sections,
  sectionLabels,
  events,
  customSamples,
}) => {
  const [selectedInstrument, setSelectedInstrument] = useState<InstrumentId>(initialInstrument);
  const [copied, setCopied] = useState(false);

  // Sync selected instrument when modal opens
  useEffect(() => {
    if (open) {
      setSelectedInstrument(initialInstrument);
      setCopied(false);
    }
  }, [open, initialInstrument]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  // All instruments with notes in the song + quick slots + initialInstrument
  const availableInstruments = useMemo<InstrumentId[]>(() => {
    const ordered: InstrumentId[] = [];
    const seen = new Set<InstrumentId>();
    const add = (id: InstrumentId) => {
      if (!seen.has(id)) {
        seen.add(id);
        ordered.push(id);
      }
    };
    // Prioritize instruments that actually have notes first
    events.forEach((ev) => add(ev.instrument));
    add(initialInstrument);
    quickSlots.forEach(add);
    return ordered;
  }, [events, initialInstrument, quickSlots]);

  const countByInstrument = useMemo(() => {
    const counts: Partial<Record<InstrumentId, number>> = {};
    for (const ev of events) {
      counts[ev.instrument] = (counts[ev.instrument] ?? 0) + 1;
    }
    return counts;
  }, [events]);

  const tab = useMemo(
    () =>
      generateInstrumentTablature({
        instrumentId: selectedInstrument,
        songName,
        bpm,
        scaleName,
        sections,
        sectionLabels,
        events,
        customSamples,
      }),
    [selectedInstrument, songName, bpm, scaleName, sections, sectionLabels, events, customSamples]
  );

  if (!open) return null;

  const hasNotesForInst = (countByInstrument[selectedInstrument] ?? 0) > 0;
  const activeCfg = getInstrumentById(selectedInstrument);

  const getSafeFileBase = () => {
    const safeSong = (songName.trim() || 'klasynth')
      .toLowerCase()
      .replace(/[^a-z0-9àâéèêëïîôùûç_-]+/gi, '-')
      .replace(/^-+|-+$/g, '');
    const safeInst = activeCfg.shortName
      .toLowerCase()
      .replace(/[^a-z0-9àâéèêëïîôùûç_-]+/gi, '-');
    return `tablature-${safeSong || 'klasynth'}-${safeInst || 'instrument'}`;
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(tab.plainText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback textarea copy
      const ta = document.createElement('textarea');
      ta.value = tab.plainText;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    }
  };

  const handleDownloadPdf = () => {
    const blob = exportTablatureToPdfBlob({
      tab,
      songName,
      bpm,
      scaleName,
    });
    triggerBlobDownload(blob, `${getSafeFileBase()}.pdf`);
  };

  const handleDownloadGp5 = () => {
    const blob = exportInstrumentToGp5Blob({
      instrumentId: selectedInstrument,
      songName,
      bpm,
      tuningLabel: tab.tuningLabel,
      sections,
      sectionLabels,
      events,
    });
    triggerBlobDownload(blob, `${getSafeFileBase()}.gp5`);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/65 backdrop-blur-sm p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[90dvh] flex flex-col rounded-2xl bg-[#E6ECF2] border border-[#BDCAD7] shadow-2xl text-[#17212E] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* En-tête */}
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-[#C2CFD9] bg-[#EFF3F7]">
          <div className="flex items-center gap-2.5 min-w-0">
            <FileText className="w-5 h-5 shrink-0" style={{ color: activeCfg.accentColor }} />
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold truncate">
                Tablature · {tab.instrumentName}
              </h2>
              <p className="text-[11px] text-[#475569] truncate">
                {tab.tabStyleLabel} · {bpm} BPM · {scaleName}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
            <button
              type="button"
              disabled={!hasNotesForInst}
              onClick={() => void handleCopy()}
              className="h-8 px-2.5 rounded-lg bg-[#17212E] hover:bg-[#334155] disabled:opacity-40 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed transition-colors"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-[#7EE787]" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copiée !' : 'Copier'}</span>
            </button>

            <button
              type="button"
              disabled={!hasNotesForInst}
              onClick={handleDownloadPdf}
              title="Télécharger la tablature prête à imprimer au format PDF"
              className="h-8 px-3 rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] disabled:opacity-40 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span>PDF</span>
            </button>

            <button
              type="button"
              disabled={!hasNotesForInst}
              onClick={handleDownloadGp5}
              title="Télécharger au format Guitar Pro 5 (.gp5) compatible Guitar Pro, TuxGuitar et MuseScore"
              className="h-8 px-3 rounded-lg bg-[#059669] hover:bg-[#047857] disabled:opacity-40 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span>GP5</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Fermer"
              className="p-1.5 rounded-lg text-[#475569] hover:text-[#17212E] hover:bg-[#D5DFE9] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Sélecteur d'instrument en 1 clic */}
        <div className="shrink-0 px-4 py-2 bg-[#DCE4ED] border-b border-[#C2CFD9] flex items-center gap-1.5 overflow-x-auto">
          {availableInstruments.map((instId) => {
            const cfg = getInstrumentById(instId);
            const count = countByInstrument[instId] ?? 0;
            const isSel = instId === selectedInstrument;
            return (
              <button
                key={instId}
                type="button"
                onClick={() => setSelectedInstrument(instId)}
                style={
                  isSel
                    ? { backgroundColor: cfg.accentColor, color: getContrastText(cfg.accentColor) }
                    : undefined
                }
                className={`h-8 px-2.5 rounded-lg text-xs font-bold flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors border ${
                  isSel
                    ? 'border-transparent shadow-sm'
                    : count > 0
                      ? 'bg-[#EFF3F7] hover:bg-white text-[#17212E] border-[#BDCAD7]'
                      : 'bg-[#E6ECF2]/60 text-[#64748B] border-[#C7D2DE] hover:text-[#17212E]'
                }`}
              >
                {!isSel && (
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: cfg.accentColor }}
                  />
                )}
                <span>{cfg.shortName}</span>
                <span className="font-mono-tabular text-[10px] opacity-80">({count})</span>
              </button>
            );
          })}
        </div>

        {/* Contenu de la tablature */}
        <div className="flex-1 overflow-auto p-4 space-y-3 bg-[#EFF3F7]">
          <div className="text-xs text-[#475569] flex items-center justify-between gap-2 flex-wrap">
            <span>{tab.tuningLabel}</span>
            <span className="font-mono-tabular text-[11px] text-[#334155]">
              {tab.sections.length} section{tab.sections.length > 1 ? 's' : ''}
            </span>
          </div>

          {!hasNotesForInst ? (
            <div className="rounded-xl bg-[#E6ECF2] border border-dashed border-[#94A3B8] p-8 text-center space-y-1">
              <div className="text-sm font-bold text-[#17212E]">
                Aucune note enregistrée sur {activeCfg.name}
              </div>
              <p className="text-xs text-[#475569]">
                Choisissez un autre instrument ci-dessus ou ajoutez des notes sur cette piste pour générer sa tablature.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {tab.sections.map((blk) => (
                <div
                  key={blk.section}
                  className="rounded-xl bg-[#181E27] border border-[#303B4A] p-3.5 text-[#E6EDF5] overflow-x-auto"
                >
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="text-xs font-extrabold text-[#FF8A1E]">
                      Section {blk.section}
                      {blk.roleLabel ? ` — ${blk.roleLabel}` : ''}
                    </span>
                    <span className="text-[10px] text-[#8B9BB0] font-mono-tabular">
                      16 temps (4 mesures de doubles croches)
                    </span>
                  </div>

                  <pre className="font-mono-tabular text-[12px] sm:text-[13px] leading-relaxed text-[#E6EDF5] whitespace-pre m-0">
                    {blk.chordLine ? `${blk.chordLine}\n` : ''}
                    {blk.lines.join('\n')}
                  </pre>

                  {blk.noteSummary && (
                    <div className="mt-2.5 pt-2 border-t border-[#2A3340] text-[11px] text-[#94A3B8]">
                      <strong className="text-[#7EE787]">Notes :</strong> {blk.noteSummary}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
