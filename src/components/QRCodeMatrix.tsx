import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';

export interface QRCodeMatrixProps {
  value: string;
  size?: number;
}

export const QRCodeMatrix: React.FC<QRCodeMatrixProps> = ({ value, size = 148 }) => {
  const [dataUrl, setDataUrl] = useState<string>('');

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(value, {
      width: size * 2,
      margin: 3,
      color: {
        dark: '#050506',
        light: '#D8D2C5',
      },
      errorCorrectionLevel: 'M',
    })
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => {
        if (active) setDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [value, size]);

  return (
    <div
      style={{
        display: 'inline-flex',
        padding: '8px',
        background: 'rgba(var(--hu-panel-tint-rgb), 0.75)',
        border: '1px solid rgba(var(--hu-accent-rgb), 0.65)',
        boxShadow: '0 0 24px rgba(var(--hu-accent-deep-rgb), 0.35)',
        clipPath: 'polygon(0 8px, 8px 0, 100% 0, 100% calc(100% - 8px), calc(100% - 8px) 100%, 0 100%)',
      }}
    >
      {dataUrl ? (
        <img
          src={dataUrl}
          alt="Participant Entry QR Code"
          width={size}
          height={size}
          style={{
            display: 'block',
            borderRadius: '2px',
          }}
        />
      ) : (
        <div
          style={{
            width: size,
            height: size,
            display: 'grid',
            placeItems: 'center',
            background: '#D8D2C5',
            color: '#050506',
            fontSize: '0.62rem',
            fontWeight: 700,
          }}
        >
          GENERATING QR...
        </div>
      )}
    </div>
  );
};
