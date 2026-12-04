import React, { useEffect, useRef } from 'react';

interface Candle {
  open: number;
  high: number;
  low: number;
  close: number;
}

function createInitialCandles(count: number): Candle[] {
  const candles: Candle[] = [];
  let price = 100;

  for (let i = 0; i < count; i++) {
    const open = price;
    const drift = (Math.random() - 0.49) * 3.8;
    const close = Math.max(60, Math.min(140, open + drift));
    const wickUp = Math.random() * 2.2 + 0.35;
    const wickDown = Math.random() * 2.2 + 0.35;
    const high = Math.max(open, close) + wickUp;
    const low = Math.min(open, close) - wickDown;
    candles.push({ open, high, low, close });
    price = close;
  }

  return candles;
}

export const LiveCandlesBackground: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const candleCount = 46;
    let candles = createInitialCandles(candleCount);
    let tickCount = 0;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const width = window.innerWidth;
      const height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const draw = () => {
      const width = window.innerWidth;
      const height = window.innerHeight;

      // Simple dark chart background
      ctx.fillStyle = '#060d18';
      ctx.fillRect(0, 0, width, height);

      // Subtle binary chart grid lines
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.06)';
      ctx.lineWidth = 1;
      const hRows = 6;
      for (let i = 1; i < hRows; i++) {
        const y = Math.round((height / hRows) * i) + 0.5;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
      }
      const vCols = 8;
      for (let i = 1; i < vCols; i++) {
        const x = Math.round((width / vCols) * i) + 0.5;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
        ctx.stroke();
      }

      // Compute price range across visible candles
      let minPrice = Infinity;
      let maxPrice = -Infinity;
      for (const c of candles) {
        if (c.low < minPrice) minPrice = c.low;
        if (c.high > maxPrice) maxPrice = c.high;
      }
      const pad = Math.max(4, (maxPrice - minPrice) * 0.18);
      minPrice -= pad;
      maxPrice += pad;
      const priceSpan = Math.max(1, maxPrice - minPrice);

      const topMargin = height * 0.1;
      const chartHeight = height * 0.8;
      const toY = (price: number) =>
        topMargin + chartHeight - ((price - minPrice) / priceSpan) * chartHeight;

      const stepX = width / (candles.length + 1);
      const bodyWidth = Math.max(5, Math.min(18, stepX * 0.56));

      candles.forEach((c, idx) => {
        const cx = Math.round((idx + 0.8) * stepX);
        const yOpen = toY(c.open);
        const yClose = toY(c.close);
        const yHigh = toY(c.high);
        const yLow = toY(c.low);
        const isBull = c.close >= c.open;
        const isActive = idx === candles.length - 1;

        const wickColor = isBull
          ? isActive
            ? 'rgba(16, 185, 129, 0.72)'
            : 'rgba(16, 185, 129, 0.45)'
          : isActive
          ? 'rgba(244, 63, 94, 0.72)'
          : 'rgba(244, 63, 94, 0.45)';

        const bodyColor = isBull
          ? isActive
            ? 'rgba(16, 185, 129, 0.62)'
            : 'rgba(16, 185, 129, 0.36)'
          : isActive
          ? 'rgba(244, 63, 94, 0.62)'
          : 'rgba(244, 63, 94, 0.36)';

        // Wick
        ctx.strokeStyle = wickColor;
        ctx.lineWidth = isActive ? 2 : 1.5;
        ctx.beginPath();
        ctx.moveTo(cx, yHigh);
        ctx.lineTo(cx, yLow);
        ctx.stroke();

        // Body
        const bodyTop = Math.min(yOpen, yClose);
        const bodyHeight = Math.max(3, Math.abs(yClose - yOpen));
        ctx.fillStyle = bodyColor;
        ctx.fillRect(Math.round(cx - bodyWidth / 2), Math.round(bodyTop), Math.round(bodyWidth), Math.round(bodyHeight));

        // Live horizontal price line from rightmost forming candle
        if (isActive) {
          ctx.save();
          ctx.setLineDash([4, 5]);
          ctx.strokeStyle = isBull ? 'rgba(16, 185, 129, 0.35)' : 'rgba(244, 63, 94, 0.35)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(0, yClose);
          ctx.lineTo(width, yClose);
          ctx.stroke();
          ctx.restore();
        }
      });
    };

    const stepLiveCandle = () => {
      const last = candles[candles.length - 1];
      tickCount += 1;

      if (tickCount % 22 === 0) {
        // Spawn a new binary candle and scroll older candles left
        const nextOpen = last.close;
        const nextClose = Math.max(55, Math.min(145, nextOpen + (Math.random() - 0.5) * 1.4));
        const nextCandle: Candle = {
          open: nextOpen,
          close: nextClose,
          high: Math.max(nextOpen, nextClose) + 0.4,
          low: Math.min(nextOpen, nextClose) - 0.4,
        };
        candles = [...candles.slice(1), nextCandle];
      } else {
        // Live price tick on the active candle
        const delta = (Math.random() - 0.495) * 1.35;
        const nextClose = Math.max(55, Math.min(145, last.close + delta));
        const updated: Candle = {
          open: last.open,
          close: nextClose,
          high: Math.max(last.high, nextClose),
          low: Math.min(last.low, nextClose),
        };
        candles[candles.length - 1] = updated;
      }

      draw();
    };

    resize();
    draw();

    const prefersReducedMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const intervalId = prefersReducedMotion ? null : window.setInterval(stepLiveCandle, 160);
    window.addEventListener('resize', resize);

    return () => {
      if (intervalId !== null) window.clearInterval(intervalId);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return (
    <div className="pointer-events-none fixed inset-0 z-0 bg-[#060d18]" aria-hidden="true">
      <canvas ref={canvasRef} data-testid="live-candles-bg" className="block h-full w-full" />
    </div>
  );
};
