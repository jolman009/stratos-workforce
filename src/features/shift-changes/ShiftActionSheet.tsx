import { FormEvent, useEffect, useState } from 'react';
import { AlertTriangle, ArrowLeftRight, PhoneOff, X } from 'lucide-react';
import { Shift, SwapOption } from '../../types';
import type { ShiftChangesController } from './useShiftChanges';

interface ShiftActionSheetProps {
  shift: Shift;
  shiftChanges: Pick<ShiftChangesController, 'busyId' | 'loadSwapOptions' | 'askSwap' | 'callOut'>;
  onClose: () => void;
}

type Mode = 'menu' | 'swap' | 'callout';

/**
 * What a worker can do with one of their upcoming shifts: ask a coworker to swap, or call out.
 * Opens over the Schedule screen when a shift is tapped.
 */
export function ShiftActionSheet({ shift, shiftChanges, onClose }: ShiftActionSheetProps) {
  const { busyId, loadSwapOptions, askSwap, callOut } = shiftChanges;
  const [mode, setMode] = useState<Mode>('menu');
  const [options, setOptions] = useState<SwapOption[] | null>(null);
  const [choice, setChoice] = useState<string>('');
  const [note, setNote] = useState('');
  const [reason, setReason] = useState('');
  const [formError, setFormError] = useState('');
  const busy = busyId === shift.id;
  const started = shift.status === 'In Progress';

  // Close with the Escape key, like any dialog.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const openSwap = async () => {
    setMode('swap');
    setFormError('');
    setOptions(null);
    setOptions(await loadSwapOptions(shift));
  };

  const submitSwap = async (e: FormEvent) => {
    e.preventDefault();
    const option = options?.find((o) => o.assignmentId === choice);
    if (!option) {
      setFormError('Choose the coworker’s shift you’d like instead.');
      return;
    }
    if (await askSwap(shift, option, note)) onClose();
  };

  const submitCallOut = async (e: FormEvent) => {
    e.preventDefault();
    if (!reason.trim()) {
      setFormError('Please say why you can’t make it.');
      return;
    }
    if (await callOut(shift, reason)) onClose();
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-end md:items-center justify-center bg-black/40" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="shift-sheet-title"
        className="w-full md:max-w-lg max-h-[85vh] overflow-y-auto bg-surface-container-lowest rounded-t-2xl md:rounded-2xl p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between mb-4">
          <div>
            <p className="text-xs font-semibold tracking-wider text-secondary uppercase">
              {shift.day} {shift.date}
            </p>
            <h2 id="shift-sheet-title" className="text-xl font-headline font-extrabold text-primary">
              {shift.startTime} - {shift.endTime}
            </h2>
            <p className="text-sm text-on-surface-variant">{shift.location}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="p-2 rounded-full hover:bg-surface-container-low text-outline">
            <X size={20} />
          </button>
        </div>

        {mode === 'menu' && (
          <div className="space-y-3">
            <button
              type="button"
              disabled={started}
              onClick={() => void openSwap()}
              className="w-full p-4 rounded-xl bg-surface-container-low hover:bg-surface-container-high text-left flex items-center gap-3 disabled:opacity-50"
            >
              <ArrowLeftRight className="text-primary" size={22} />
              <span>
                <span className="block font-bold text-on-surface">Swap with a coworker</span>
                <span className="block text-xs text-on-surface-variant">
                  {started ? 'This shift has started, so it can’t be swapped.' : 'They accept first, then your manager approves.'}
                </span>
              </span>
            </button>
            <button type="button" onClick={() => { setMode('callout'); setFormError(''); }} className="w-full p-4 rounded-xl bg-surface-container-low hover:bg-surface-container-high text-left flex items-center gap-3">
              <PhoneOff className="text-error" size={22} />
              <span>
                <span className="block font-bold text-on-surface">Call out</span>
                <span className="block text-xs text-on-surface-variant">Tell your manager you can’t work this shift.</span>
              </span>
            </button>
          </div>
        )}

        {mode === 'swap' && (
          <form onSubmit={(e) => void submitSwap(e)} className="space-y-4">
            <fieldset>
              <legend className="font-bold text-on-surface mb-2">Which shift would you take instead?</legend>
              {options === null && <p role="status" className="text-sm text-on-surface-variant">Loading coworkers’ shifts…</p>}
              {options?.length === 0 && <p className="text-sm text-on-surface-variant">No coworkers have shifts in the next two weeks that you could swap for.</p>}
              <div className="space-y-2">
                {options?.map((o) => (
                  <label key={o.assignmentId} className={`flex items-center gap-3 p-3 rounded-xl cursor-pointer border ${choice === o.assignmentId ? 'border-primary bg-primary/5' : 'border-outline-variant/20 bg-surface-container-low'}`}>
                    <input type="radio" name="swap-choice" value={o.assignmentId} checked={choice === o.assignmentId} onChange={() => setChoice(o.assignmentId)} />
                    <span>
                      <span className="block font-bold text-sm text-on-surface">
                        {o.coworker} · {o.shift.day} {o.shift.date}
                      </span>
                      <span className="block text-xs text-on-surface-variant">
                        {o.shift.time} · {o.shift.name}
                      </span>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
            <label className="block">
              <span className="block text-sm font-semibold text-on-surface mb-1">Note to your coworker (optional)</span>
              <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} rows={2} className="w-full rounded-xl bg-surface-container-low p-3 text-sm" />
            </label>
            {formError && <p role="alert" className="text-sm text-error">{formError}</p>}
            <div className="flex gap-3">
              <button type="button" onClick={() => setMode('menu')} className="flex-1 py-3 bg-surface-container-high rounded-xl font-bold">Back</button>
              <button type="submit" disabled={busy || !options?.length} className="flex-1 py-3 bg-primary text-on-primary rounded-xl font-bold disabled:opacity-50">
                {busy ? 'Sending…' : 'Send swap request'}
              </button>
            </div>
          </form>
        )}

        {mode === 'callout' && (
          <form onSubmit={(e) => void submitCallOut(e)} className="space-y-4">
            <p className="flex gap-2 text-sm text-on-surface-variant bg-error/5 border border-error/20 rounded-xl p-3">
              <AlertTriangle className="text-error shrink-0" size={18} />
              This tells your manager right away that you won’t work this shift, and the shift is offered to others. You can’t undo it in the
              app: to take it back, talk to your manager.
            </p>
            <label className="block">
              <span className="block text-sm font-semibold text-on-surface mb-1">Why can’t you make it?</span>
              <input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} placeholder="For example: sick" className="w-full rounded-xl bg-surface-container-low p-3 text-sm" />
            </label>
            {formError && <p role="alert" className="text-sm text-error">{formError}</p>}
            <div className="flex gap-3">
              <button type="button" onClick={() => setMode('menu')} className="flex-1 py-3 bg-surface-container-high rounded-xl font-bold">Back</button>
              <button type="submit" disabled={busy} className="flex-1 py-3 bg-error text-white rounded-xl font-bold disabled:opacity-50">
                {busy ? 'Calling out…' : 'Call out'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
