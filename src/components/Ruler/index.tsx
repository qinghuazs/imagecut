import { useRef, useEffect, useMemo } from 'react';
import { useTheme } from '../../theme';

interface RulerProps {
  orientation: 'horizontal' | 'vertical';
  length: number; // Canvas display length in pixels
  imageLength: number; // Actual image length in pixels
  scale: number; // Scale factor (canvas / image)
}

const RULER_SIZE = 20; // Width for vertical, height for horizontal

export default function Ruler({ orientation, length, imageLength, scale }: RulerProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { isDark } = useTheme();

  // Calculate tick interval based on scale
  const tickConfig = useMemo(() => {
    // We want roughly 50-100 pixels between major ticks on the display
    const targetPixelsBetweenMajor = 80;
    const targetImagePixels = targetPixelsBetweenMajor / scale;

    // Find a nice round number for the interval
    const possibleIntervals = [10, 20, 25, 50, 100, 200, 250, 500, 1000];
    let majorInterval = possibleIntervals.find((i) => i >= targetImagePixels) || 1000;

    // Minor ticks are 1/5 of major
    const minorInterval = majorInterval / 5;

    return { majorInterval, minorInterval };
  }, [scale]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;

    if (orientation === 'horizontal') {
      canvas.width = length * dpr;
      canvas.height = RULER_SIZE * dpr;
      canvas.style.width = `${length}px`;
      canvas.style.height = `${RULER_SIZE}px`;
    } else {
      canvas.width = RULER_SIZE * dpr;
      canvas.height = length * dpr;
      canvas.style.width = `${RULER_SIZE}px`;
      canvas.style.height = `${length}px`;
    }

    ctx.scale(dpr, dpr);

    // Background
    ctx.fillStyle = isDark ? '#1f2937' : '#f3f4f6';
    ctx.fillRect(0, 0, canvas.width / dpr, canvas.height / dpr);

    // Border
    ctx.strokeStyle = isDark ? '#374151' : '#d1d5db';
    ctx.lineWidth = 1;
    if (orientation === 'horizontal') {
      ctx.beginPath();
      ctx.moveTo(0, RULER_SIZE - 0.5);
      ctx.lineTo(length, RULER_SIZE - 0.5);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(RULER_SIZE - 0.5, 0);
      ctx.lineTo(RULER_SIZE - 0.5, length);
      ctx.stroke();
    }

    // Tick marks and labels
    const { majorInterval, minorInterval } = tickConfig;
    ctx.fillStyle = isDark ? '#9ca3af' : '#4b5563';
    ctx.strokeStyle = isDark ? '#6b7280' : '#9ca3af';
    ctx.font = '9px sans-serif';

    for (let imagePos = 0; imagePos <= imageLength; imagePos += minorInterval) {
      const displayPos = imagePos * scale;
      const isMajor = imagePos % majorInterval === 0;

      if (displayPos > length) break;

      ctx.beginPath();

      if (orientation === 'horizontal') {
        const tickHeight = isMajor ? 10 : 5;
        ctx.moveTo(displayPos, RULER_SIZE);
        ctx.lineTo(displayPos, RULER_SIZE - tickHeight);
        ctx.stroke();

        if (isMajor && imagePos > 0) {
          ctx.textAlign = 'center';
          ctx.textBaseline = 'top';
          ctx.fillText(String(imagePos), displayPos, 2);
        }
      } else {
        const tickWidth = isMajor ? 10 : 5;
        ctx.moveTo(RULER_SIZE, displayPos);
        ctx.lineTo(RULER_SIZE - tickWidth, displayPos);
        ctx.stroke();

        if (isMajor && imagePos > 0) {
          ctx.save();
          ctx.translate(2, displayPos);
          ctx.rotate(-Math.PI / 2);
          ctx.textAlign = 'center';
          ctx.textBaseline = 'top';
          ctx.fillText(String(imagePos), 0, 0);
          ctx.restore();
        }
      }
    }

    // Origin corner indicator (only for horizontal)
    if (orientation === 'horizontal') {
      ctx.fillStyle = isDark ? '#374151' : '#e5e7eb';
      ctx.fillRect(0, 0, 1, RULER_SIZE);
    }
  }, [orientation, length, imageLength, scale, tickConfig, isDark]);

  return (
    <canvas
      ref={canvasRef}
      className={`block ${isDark ? 'bg-gray-800' : 'bg-gray-100'}`}
      style={{
        width: orientation === 'horizontal' ? length : RULER_SIZE,
        height: orientation === 'horizontal' ? RULER_SIZE : length,
      }}
    />
  );
}

export { RULER_SIZE };
