import {Eraser, FileCheck2, PenTool, Upload, X} from 'lucide-react';
import React, {useEffect, useRef, useState} from 'react';
import {
  createSampleFormPdf,
  fillPdfFormFields,
  inspectPdfFormFields,
} from '../engines/pdfAnnotateEngine';
import type {DocumentTab, FormFieldDescriptor} from '../types/document';

export const SignatureModal: React.FC<{
  onClose: () => void;
  onSaveAndUse: (label: string, dataUrl: string, aspect: number) => Promise<void>;
}> = ({onClose, onSaveAndUse}) => {
  const [mode, setMode] = useState<'draw' | 'type' | 'upload'>('draw');
  const [penColor, setPenColor] = useState('#141B29');
  const [label, setLabel] = useState('My Signature');
  const [typedName, setTypedName] = useState('');
  const [uploadedUrl, setUploadedUrl] = useState<string | null>(null);
  const [hasStroke, setHasStroke] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);

  const clearPad = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasStroke(false);
  };

  const getPadPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const handleSave = async () => {
    if (mode === 'draw') {
      const canvas = canvasRef.current;
      if (!canvas || !hasStroke) return;
      const dataUrl = canvas.toDataURL('image/png');
      await onSaveAndUse(label, dataUrl, canvas.width / canvas.height);
      onClose();
      return;
    }

    if (mode === 'type') {
      const clean = typedName.trim();
      if (!clean) return;
      const c = document.createElement('canvas');
      c.width = 480;
      c.height = 140;
      const ctx = c.getContext('2d');
      if (!ctx) return;
      ctx.fillStyle = penColor;
      ctx.font = 'italic 54px Georgia, "Times New Roman", serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(clean, c.width / 2, c.height / 2);
      await onSaveAndUse(label || clean, c.toDataURL('image/png'), c.width / c.height);
      onClose();
      return;
    }

    if (mode === 'upload' && uploadedUrl) {
      await onSaveAndUse(label, uploadedUrl, 2.8);
      onClose();
    }
  };

  const handleUpload = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setUploadedUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Create Signature"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 ff-modal-backdrop-enter"
    >
      <div onClick={(e) => e.stopPropagation()} className="w-full max-w-lg rounded-lg bg-white dark:bg-[#18202F] border border-[#DDE2EA] dark:border-[#283347] shadow-xl ff-modal-enter">
        <div className="px-5 py-3.5 border-b border-[#DDE2EA] dark:border-[#283347] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <PenTool className="w-4 h-4 text-[#D93025]" />
            <h2
              className="text-sm font-semibold text-[#141B29] dark:text-slate-100"
              style={{fontFamily: 'var(--font-display)'}}
            >
              Create Signature
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs">
          <div className="flex gap-1 p-1 rounded bg-[#ECEEF2] dark:bg-[#0F141E]">
            {(
              [
                {id: 'draw', label: 'Draw'},
                {id: 'type', label: 'Type'},
                {id: 'upload', label: 'Upload Image'},
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setMode(tab.id)}
                className={`flex-1 py-1.5 font-medium rounded cursor-pointer transition-colors ${
                  mode === tab.id
                    ? 'bg-white dark:bg-[#18202F] text-[#141B29] dark:text-white shadow-xs'
                    : 'text-[#5A6578] dark:text-slate-400'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {(mode === 'draw' || mode === 'type') && (
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="font-semibold">Ink Color</span>
                {[
                  {hex: '#141B29', name: 'Black'},
                  {hex: '#1D4ED8', name: 'Blue'},
                  {hex: '#D93025', name: 'Crimson'},
                ].map((c) => (
                  <button
                    key={c.hex}
                    type="button"
                    onClick={() => setPenColor(c.hex)}
                    style={{backgroundColor: c.hex}}
                    className={`w-5 h-5 rounded-full cursor-pointer ${
                      penColor === c.hex ? 'ring-2 ring-offset-1 ring-[#D93025]' : ''
                    }`}
                    title={c.name}
                    aria-label={c.name}
                  />
                ))}
              </div>
              {mode === 'draw' && (
                <button
                  type="button"
                  onClick={clearPad}
                  className="inline-flex items-center gap-1 text-[#5A6578] hover:text-[#DC2626] cursor-pointer"
                >
                  <Eraser className="w-3.5 h-3.5" />
                  <span>Clear</span>
                </button>
              )}
            </div>
          )}

          {mode === 'draw' && (
            <div className="rounded-md border border-[#DDE2EA] dark:border-[#283347] bg-white overflow-hidden">
              <canvas
                ref={canvasRef}
                width={480}
                height={160}
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  drawingRef.current = true;
                  const ctx = canvasRef.current?.getContext('2d');
                  if (!ctx) return;
                  const pt = getPadPoint(e);
                  ctx.strokeStyle = penColor;
                  ctx.lineWidth = 3;
                  ctx.lineCap = 'round';
                  ctx.lineJoin = 'round';
                  ctx.beginPath();
                  ctx.moveTo(pt.x, pt.y);
                  setHasStroke(true);
                }}
                onPointerMove={(e) => {
                  if (!drawingRef.current) return;
                  const ctx = canvasRef.current?.getContext('2d');
                  if (!ctx) return;
                  const pt = getPadPoint(e);
                  ctx.lineTo(pt.x, pt.y);
                  ctx.stroke();
                }}
                onPointerUp={() => {
                  drawingRef.current = false;
                }}
                className="w-full h-40 touch-none cursor-crosshair block"
              />
            </div>
          )}

          {mode === 'type' && (
            <div className="space-y-2">
              <input
                type="text"
                value={typedName}
                onChange={(e) => setTypedName(e.target.value)}
                placeholder="Type your full name..."
                className="w-full rounded border border-[#DDE2EA] dark:border-[#283347] bg-[#F7F8FA] dark:bg-[#0F141E] px-3 py-2 text-sm"
              />
              <div className="h-28 rounded-md border border-[#DDE2EA] bg-white flex items-center justify-center overflow-hidden px-4">
                <span
                  style={{
                    color: penColor,
                    fontFamily: 'Georgia, "Times New Roman", serif',
                    fontStyle: 'italic',
                  }}
                  className="text-4xl truncate"
                >
                  {typedName.trim() || 'Signature Preview'}
                </span>
              </div>
            </div>
          )}

          {mode === 'upload' && (
            <div className="space-y-2">
              <label className="flex flex-col items-center justify-center gap-1.5 h-32 rounded-md border border-dashed border-[#CBD2DD] dark:border-[#283347] hover:border-[#D93025] cursor-pointer bg-[#F7F8FA] dark:bg-[#0F141E]">
                {uploadedUrl ? (
                  <img
                    src={uploadedUrl}
                    alt="Uploaded signature"
                    className="max-h-24 max-w-full object-contain"
                  />
                ) : (
                  <>
                    <Upload className="w-5 h-5 text-[#D93025]" />
                    <span className="font-medium">Choose PNG or JPG signature</span>
                  </>
                )}
                <input
                  type="file"
                  accept="image/png,image/jpeg"
                  className="hidden"
                  onChange={(e) => handleUpload(e.target.files?.[0])}
                />
              </label>
            </div>
          )}

          <div>
            <label className="block font-semibold mb-1">Label (stored locally)</label>
            <input
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              className="w-full rounded border border-[#DDE2EA] dark:border-[#283347] bg-[#F7F8FA] dark:bg-[#0F141E] px-2.5 py-1.5"
            />
          </div>
        </div>

        <div className="px-5 py-3 border-t border-[#DDE2EA] dark:border-[#283347] flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-[#DDE2EA] dark:border-[#283347] px-3 py-1.5 text-xs font-medium cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={
              (mode === 'draw' && !hasStroke) ||
              (mode === 'type' && !typedName.trim()) ||
              (mode === 'upload' && !uploadedUrl)
            }
            onClick={() => void handleSave()}
            className="rounded-md bg-[#D93025] hover:bg-[#B9261C] px-3.5 py-1.5 text-xs font-medium text-white disabled:opacity-40 cursor-pointer"
          >
            Save &amp; Place on Page
          </button>
        </div>
      </div>
    </div>
  );
};

export const FormFillerModal: React.FC<{
  tab: DocumentTab;
  onClose: () => void;
  onApplyBytes: (bytes: Uint8Array, summary: string) => void;
  onOpenNewTab: (name: string, bytes: Uint8Array) => Promise<void>;
  onNotify: (kind: 'success' | 'error' | 'info', title: string, detail?: string) => void;
}> = ({tab, onClose, onApplyBytes, onOpenNewTab, onNotify}) => {
  const [loading, setLoading] = useState(true);
  const [fields, setFields] = useState<FormFieldDescriptor[]>([]);
  const [values, setValues] = useState<Record<string, string | boolean>>({});
  const [flatten, setFlatten] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      try {
        const list = await inspectPdfFormFields(tab.bytes);
        if (!active) return;
        setFields(list);
        const initVals: Record<string, string | boolean> = {};
        list.forEach((f) => {
          initVals[f.name] = f.value;
        });
        setValues(initVals);
      } catch (err) {
        if (active) {
          onNotify(
            'error',
            'Could not inspect PDF form fields',
            err instanceof Error ? err.message : String(err)
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab.id, tab.version]);

  const handleApply = async () => {
    setBusy(true);
    try {
      const out = await fillPdfFormFields(tab.bytes, values, flatten);
      onApplyBytes(
        out,
        flatten
          ? `Filled & flattened ${fields.length} form field${fields.length === 1 ? '' : 's'}`
          : `Updated ${fields.length} PDF form field${fields.length === 1 ? '' : 's'}`
      );
      onClose();
    } catch (err) {
      onNotify(
        'error',
        'Form update failed',
        err instanceof Error ? err.message : String(err)
      );
    } finally {
      setBusy(false);
    }
  };

  const handleOpenSampleForm = async () => {
    const bytes = await createSampleFormPdf();
    await onOpenNewTab('Sample-Fillable-Form.pdf', bytes);
    onClose();
    onNotify('success', 'Opened Sample Fillable Form', 'Click Fill Form Fields again to test editing & flattening.');
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Fill Form Fields"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 ff-modal-backdrop-enter"
    >
      <div onClick={(e) => e.stopPropagation()} className="w-full max-w-lg rounded-lg bg-white dark:bg-[#18202F] border border-[#DDE2EA] dark:border-[#283347] shadow-xl flex flex-col max-h-[85vh] ff-modal-enter">
        <div className="px-5 py-3.5 border-b border-[#DDE2EA] dark:border-[#283347] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FileCheck2 className="w-4 h-4 text-[#D93025]" />
            <h2
              className="text-sm font-semibold text-[#141B29] dark:text-slate-100"
              style={{fontFamily: 'var(--font-display)'}}
            >
              Fill PDF AcroForm Fields
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4 text-xs">
          {loading ? (
            <p className="py-8 text-center text-[#5A6578]">Inspecting PDF form fields...</p>
          ) : fields.length === 0 ? (
            <div className="py-4 text-center space-y-3">
              <p className="font-medium text-[#141B29] dark:text-slate-200">
                No interactive AcroForm fields detected in “{tab.name}”.
              </p>
              <p className="text-[#5A6578] dark:text-slate-400">
                For flat non-fillable PDFs, use <strong>Add Text</strong>,{' '}
                <strong>Checkmark</strong>, and <strong>Signature</strong> on the Fill
                &amp; Sign ribbon. Or try our local sample AcroForm:
              </p>
              <button
                type="button"
                onClick={() => void handleOpenSampleForm()}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#D93025] hover:bg-[#B9261C] px-3.5 py-2 text-xs font-medium text-white cursor-pointer"
              >
                <FileCheck2 className="w-3.5 h-3.5" />
                <span>Open Sample Fillable Form</span>
              </button>
            </div>
          ) : (
            <>
              <div className="space-y-3">
                {fields.map((field) => (
                  <div key={field.name} className="space-y-1">
                    {field.type === 'checkbox' ? (
                      <label className="inline-flex items-center gap-2 cursor-pointer font-medium">
                        <input
                          type="checkbox"
                          disabled={field.readOnly}
                          checked={Boolean(values[field.name])}
                          onChange={(e) =>
                            setValues((v) => ({...v, [field.name]: e.target.checked}))
                          }
                          className="accent-[#D93025]"
                        />
                        <span>{field.name}</span>
                      </label>
                    ) : field.type === 'dropdown' ? (
                      <>
                        <label className="block font-semibold">{field.name}</label>
                        <select
                          disabled={field.readOnly}
                          value={String(values[field.name] ?? '')}
                          onChange={(e) =>
                            setValues((v) => ({...v, [field.name]: e.target.value}))
                          }
                          className="w-full rounded border border-[#DDE2EA] dark:border-[#283347] bg-[#F7F8FA] dark:bg-[#0F141E] px-2.5 py-1.5"
                        >
                          <option value="">-- Select --</option>
                          {(field.options ?? []).map((opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))}
                        </select>
                      </>
                    ) : field.type === 'radio' ? (
                      <>
                        <span className="block font-semibold">{field.name}</span>
                        <div className="flex flex-wrap gap-3 pt-0.5">
                          {(field.options ?? []).map((opt) => (
                            <label
                              key={opt}
                              className="inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <input
                                type="radio"
                                name={`radio-${field.name}`}
                                disabled={field.readOnly}
                                checked={values[field.name] === opt}
                                onChange={() =>
                                  setValues((v) => ({...v, [field.name]: opt}))
                                }
                                className="accent-[#D93025]"
                              />
                              <span>{opt}</span>
                            </label>
                          ))}
                        </div>
                      </>
                    ) : (
                      <>
                        <label className="block font-semibold">{field.name}</label>
                        <input
                          type="text"
                          disabled={field.readOnly}
                          value={String(values[field.name] ?? '')}
                          onChange={(e) =>
                            setValues((v) => ({...v, [field.name]: e.target.value}))
                          }
                          className="w-full rounded border border-[#DDE2EA] dark:border-[#283347] bg-[#F7F8FA] dark:bg-[#0F141E] px-2.5 py-1.5"
                        />
                      </>
                    )}
                  </div>
                ))}
              </div>

              <label className="flex items-start gap-2 pt-2 border-t border-[#DDE2EA] dark:border-[#283347] cursor-pointer">
                <input
                  type="checkbox"
                  checked={flatten}
                  onChange={(e) => setFlatten(e.target.checked)}
                  className="mt-0.5 accent-[#D93025]"
                />
                <span className="text-[#5A6578] dark:text-slate-300">
                  <strong>Flatten form fields</strong> after filling (locks entered values
                  permanently into static page graphics)
                </span>
              </label>
            </>
          )}
        </div>

        {fields.length > 0 && (
          <div className="px-5 py-3 border-t border-[#DDE2EA] dark:border-[#283347] flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-[#DDE2EA] dark:border-[#283347] px-3 py-1.5 text-xs font-medium cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleApply()}
              className="rounded-md bg-[#D93025] hover:bg-[#B9261C] px-3.5 py-1.5 text-xs font-medium text-white cursor-pointer"
            >
              {busy ? 'Writing Form...' : flatten ? 'Fill & Flatten PDF' : 'Apply Form Values'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
