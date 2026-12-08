import React, { useEffect, useRef, useState } from 'react';
import { IconClose } from './HudIcons';
import { MetallicButton } from './MetallicButton';

export interface AvatarUploadModalProps {
  file: File | null;
  onCancel: () => void;
  onConfirm: (croppedBlob: Blob) => Promise<void>;
}

const VIEWPORT_SIZE = 260;
const OUTPUT_SIZE = 400;

export const AvatarUploadModal: React.FC<AvatarUploadModalProps> = ({
  file,
  onCancel,
  onConfirm,
}) => {
  const [imageEl, setImageEl] = useState<HTMLImageElement | null>(null);
  const [zoom, setZoom] = useState<number>(1);
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const dragStartRef = useRef<{ x: number; y: number; origX: number; origY: number } | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Load selected file into HTMLImageElement
  useEffect(() => {
    if (!file) {
      setImageEl(null);
      return;
    }

    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      setImageEl(img);
      setZoom(1);
      setOffset({ x: 0, y: 0 });
      setError(null);
    };
    img.onerror = () => {
      setError('Unable to decode image file. Please select a valid JPG, PNG, or WEBP photograph.');
      setImageEl(null);
    };
    img.src = objectUrl;

    return () => {
      URL.revokeObjectURL(objectUrl);
    };
  }, [file]);

  const clampOffset = (
    nx: number,
    ny: number,
    currentZoom: number,
    img: HTMLImageElement | null
  ): { x: number; y: number } => {
    if (!img) return { x: 0, y: 0 };
    const baseScale = Math.max(VIEWPORT_SIZE / img.width, VIEWPORT_SIZE / img.height);
    const drawnW = img.width * baseScale * currentZoom;
    const drawnH = img.height * baseScale * currentZoom;
    const maxX = Math.max(0, (drawnW - VIEWPORT_SIZE) * 0.5);
    const maxY = Math.max(0, (drawnH - VIEWPORT_SIZE) * 0.5);
    return {
      x: Math.max(-maxX, Math.min(maxX, nx)),
      y: Math.max(-maxY, Math.min(maxY, ny)),
    };
  };

  // Draw live preview onto canvas
  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas || !imageEl) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const baseScale = Math.max(VIEWPORT_SIZE / imageEl.width, VIEWPORT_SIZE / imageEl.height);
    const scale = baseScale * zoom;
    const drawnW = imageEl.width * scale;
    const drawnH = imageEl.height * scale;

    ctx.clearRect(0, 0, VIEWPORT_SIZE, VIEWPORT_SIZE);
    ctx.fillStyle = '#050506';
    ctx.fillRect(0, 0, VIEWPORT_SIZE, VIEWPORT_SIZE);

    const drawX = (VIEWPORT_SIZE - drawnW) * 0.5 + offset.x;
    const drawY = (VIEWPORT_SIZE - drawnH) * 0.5 + offset.y;
    ctx.drawImage(imageEl, drawX, drawY, drawnW, drawnH);
  }, [imageEl, zoom, offset]);

  if (!file) return null;

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!imageEl) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      origX: offset.x,
      origY: offset.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging || !dragStartRef.current || !imageEl) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    setOffset(clampOffset(dragStartRef.current.origX + dx, dragStartRef.current.origY + dy, zoom, imageEl));
  };

  const handlePointerUp = () => {
    setDragging(false);
    dragStartRef.current = null;
  };

  const handleZoomChange = (nextZoom: number) => {
    const clampedZoom = Math.max(1, Math.min(3, nextZoom));
    setZoom(clampedZoom);
    setOffset((prev) => clampOffset(prev.x, prev.y, clampedZoom, imageEl));
  };

  const handleConfirm = async () => {
    if (!imageEl) return;
    setSaving(true);
    setError(null);
    try {
      const outCanvas = document.createElement('canvas');
      outCanvas.width = OUTPUT_SIZE;
      outCanvas.height = OUTPUT_SIZE;
      const ctx = outCanvas.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable');

      const ratio = OUTPUT_SIZE / VIEWPORT_SIZE;
      const baseScale = Math.max(VIEWPORT_SIZE / imageEl.width, VIEWPORT_SIZE / imageEl.height);
      const scale = baseScale * zoom * ratio;
      const drawnW = imageEl.width * scale;
      const drawnH = imageEl.height * scale;
      const drawX = (OUTPUT_SIZE - drawnW) * 0.5 + offset.x * ratio;
      const drawY = (OUTPUT_SIZE - drawnH) * 0.5 + offset.y * ratio;

      ctx.fillStyle = '#050506';
      ctx.fillRect(0, 0, OUTPUT_SIZE, OUTPUT_SIZE);
      ctx.drawImage(imageEl, drawX, drawY, drawnW, drawnH);

      const outputMime =
        file.type === 'image/png'
          ? 'image/png'
          : file.type === 'image/jpeg'
          ? 'image/jpeg'
          : 'image/webp';

      const blob = await new Promise<Blob>((resolve, reject) => {
        outCanvas.toBlob(
          (result) => {
            if (result) resolve(result);
            else reject(new Error('Failed to encode cropped photograph.'));
          },
          outputMime,
          0.92
        );
      });

      await onConfirm(blob);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed');
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Crop and confirm profile photograph"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 80,
        display: 'grid',
        placeItems: 'center',
        padding: '16px',
        background: 'rgba(5, 5, 6, 0.84)',
        backdropFilter: 'blur(6px)',
      }}
    >
      <div
        className="hu-card hu-card--featured"
        style={{
          width: 'min(100%, 420px)',
          padding: '20px',
          display: 'flex',
          flexDirection: 'column',
          gap: '16px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
          <div>
            <div style={{ fontSize: '0.82rem', fontWeight: 700, letterSpacing: '0.14em', color: '#D8D2C5' }}>
              ADJUST PROFILE PHOTO
            </div>
            <div style={{ fontSize: '0.6rem', color: '#99969A', marginTop: '3px', letterSpacing: '0.12em' }}>
              DRAG TO REPOSITION // SLIDE TO ZOOM
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Cancel photo upload"
            style={{
              background: 'rgba(181, 18, 42, 0.16)',
              border: '1px solid rgba(181, 18, 42, 0.45)',
              color: '#D8D2C5',
              width: '30px',
              height: '30px',
              display: 'grid',
              placeItems: 'center',
              cursor: 'pointer',
            }}
          >
            <IconClose size={14} />
          </button>
        </div>

        {/* Interactive Circular Crop Stage */}
        <div
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onWheel={(e) => {
            e.preventDefault();
            handleZoomChange(zoom + (e.deltaY < 0 ? 0.12 : -0.12));
          }}
          style={{
            position: 'relative',
            width: `${VIEWPORT_SIZE}px`,
            height: `${VIEWPORT_SIZE}px`,
            margin: '0 auto',
            overflow: 'hidden',
            cursor: dragging ? 'grabbing' : 'grab',
            touchAction: 'none',
            border: '1px solid rgba(181, 18, 42, 0.5)',
            background: '#050506',
          }}
        >
          <canvas
            ref={previewCanvasRef}
            width={VIEWPORT_SIZE}
            height={VIEWPORT_SIZE}
            style={{ display: 'block', width: '100%', height: '100%' }}
          />
          {/* Circular Mask Overlay */}
          <div
            aria-hidden="true"
            style={{
              position: 'absolute',
              inset: 0,
              pointerEvents: 'none',
              background:
                'radial-gradient(circle, transparent 48.5%, rgba(5, 5, 6, 0.72) 49.5%)',
            }}
          />
          <div
            aria-hidden="true"
            style={{
              position: 'absolute',
              inset: '4px',
              borderRadius: '50%',
              border: '1.5px solid rgba(225, 29, 56, 0.85)',
              boxShadow: '0 0 14px rgba(225, 29, 56, 0.4)',
              pointerEvents: 'none',
            }}
          />
        </div>

        {/* Zoom Controls */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <span style={{ fontSize: '0.62rem', color: '#99969A', letterSpacing: '0.12em' }}>ZOOM</span>
          <input
            type="range"
            min={1}
            max={3}
            step={0.02}
            value={zoom}
            onChange={(e) => handleZoomChange(Number(e.target.value))}
            aria-label="Zoom level"
            style={{ flex: 1, accentColor: '#E11D38', cursor: 'pointer' }}
          />
          <span className="hu-tabular" style={{ fontSize: '0.66rem', color: '#D8D2C5', minWidth: '40px', textAlign: 'right' }}>
            {zoom.toFixed(2)}x
          </span>
        </div>

        {error && (
          <div style={{ fontSize: '0.68rem', color: '#FCA5A5', letterSpacing: '0.06em' }}>
            {error}
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', flexWrap: 'wrap' }}>
          <MetallicButton type="button" variant="ghost" onClick={onCancel} disabled={saving}>
            CANCEL
          </MetallicButton>
          <MetallicButton type="button" onClick={() => void handleConfirm()} disabled={saving || !imageEl}>
            {saving ? 'UPLOADING...' : 'CONFIRM & SAVE DP'}
          </MetallicButton>
        </div>
      </div>
    </div>
  );
};
