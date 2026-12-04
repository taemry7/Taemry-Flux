import React, { useEffect, useRef } from 'react';

interface Candle {
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

function createInitialCandles(count: number): Candle[] {
  const candles: Candle[] = [];
  let price = 88;

  for (let i = 0; i < count; i++) {
    const open = price;
    // Gentle upward diagonal market bias like the reference chart
    const wave = Math.sin(i * 0.22) * 1.4;
    const drift = (Math.random() - 0.44) * 3.6 + wave * 0.35;
    const close = Math.max(58, Math.min(148, open + drift));
    const wickUp = Math.random() * 2.8 + 0.5;
    const wickDown = Math.random() * 2.8 + 0.5;
    const high = Math.max(open, close) + wickUp;
    const low = Math.min(open, close) - wickDown;
    const volume = 0.25 + Math.random() * 0.75;
    candles.push({ open, high, low, close, volume });
    price = close;
  }

  return candles;
}

function computeEmaSeries(values: number[], period: number, offset = 0): number[] {
  if (values.length === 0) return [];
  const k = 2 / (period + 1);
  const result: number[] = [values[0] + offset];
  for (let i = 1; i < values.length; i++) {
    const prev = result[i - 1];
    result.push((values[i] + offset) * k + prev * (1 - k));
  }
  return result;
}

function drawSmoothCurve(
  ctx: CanvasRenderingContext2D,
  points: Array<{ x: number; y: number }>,
  strokeStyle: string,
  lineWidth: number,
  glowColor?: string
) {
  if (points.length < 2) return;
  ctx.save();
  ctx.strokeStyle = strokeStyle;
  ctx.lineWidth = lineWidth;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (glowColor) {
    ctx.shadowColor = glowColor;
    ctx.shadowBlur = 8;
  }

  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);

  for (let i = 1; i < points.length - 1; i++) {
    const xc = (points[i].x + points[i + 1].x) / 2;
    const yc = (points[i].y + points[i + 1].y) / 2;
    ctx.quadraticCurveTo(points[i].x, points[i].y, xc, yc);
  }
  const last = points[points.length - 1];
  ctx.lineTo(last.x, last.y);
  ctx.stroke();
  ctx.restore();
}

export const LiveCandlesBackground: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const candleCount = 58;
    const TRADE_INTERVAL_MS = 5000;
    const STEP_100HZ_MS = 10; // 100Hz simulation step (10ms)

    let candles = createInitialCandles(candleCount);
    let targetClose = candles[candles.length - 1].close;
    let targetHigh = candles[candles.length - 1].high;
    let targetLow = candles[candles.length - 1].low;
    let scrollShift = 0;
    let phase = 0;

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

      // Deep midnight-navy gradient background matching the reference chart
      const bgGrad = ctx.createRadialGradient(
        width * 0.56,
        height * 0.42,
        width * 0.05,
        width * 0.5,
        height * 0.5,
        Math.max(width, height) * 0.85
      );
      bgGrad.addColorStop(0, '#071a33');
      bgGrad.addColorStop(0.55, '#040e1d');
      bgGrad.addColorStop(1, '#02060f');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, width, height);

      // Glowing electric-blue grid
      ctx.strokeStyle = 'rgba(14, 165, 233, 0.14)';
      ctx.lineWidth = 1;
      const hRows = 9;
      for (let i = 1; i < hRows; i++) {
        const y = Math.round((height / hRows) * i) + 0.5;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
      }
      const vCols = 13;
      for (let i = 1; i < vCols; i++) {
        const x = Math.round((width / vCols) * i) + 0.5;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
        ctx.stroke();
      }

      // Price range across candles
      let minPrice = Infinity;
      let maxPrice = -Infinity;
      for (const c of candles) {
        if (c.low < minPrice) minPrice = c.low;
        if (c.high > maxPrice) maxPrice = c.high;
      }
      const pad = Math.max(6, (maxPrice - minPrice) * 0.28);
      minPrice -= pad;
      maxPrice += pad;
      const priceSpan = Math.max(1, maxPrice - minPrice);

      const topMargin = height * 0.1;
      const chartHeight = height * 0.78;
      const toY = (price: number) =>
        topMargin + chartHeight - ((price - minPrice) / priceSpan) * chartHeight;

      const stepX = width / (candles.length + 1);
      const bodyWidth = Math.max(4, Math.min(13, stepX * 0.56));

      // Subtle translucent blue volume histogram along the bottom
      candles.forEach((c, idx) => {
        const cx = (idx + 0.8 + scrollShift) * stepX;
        const barH = c.volume * (height * 0.18);
        ctx.fillStyle = 'rgba(14, 165, 233, 0.08)';
        ctx.fillRect(cx - bodyWidth * 0.45, height - barH, bodyWidth * 0.9, barH);
      });

      // Subtle dashed horizontal support/resistance guide levels
      ctx.save();
      ctx.setLineDash([7, 7]);
      ctx.lineWidth = 1;
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.2)';
      const upperGuideY = Math.round(height * 0.28) + 0.5;
      ctx.beginPath();
      ctx.moveTo(0, upperGuideY);
      ctx.lineTo(width, upperGuideY);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(45, 212, 191, 0.24)';
      const lowerGuideY = Math.round(height * 0.74) + 0.5;
      ctx.beginPath();
      ctx.moveTo(0, lowerGuideY);
      ctx.lineTo(width, lowerGuideY);
      ctx.stroke();
      ctx.restore();

      // Faint deep-blue upper trend curve
      const closes = candles.map((c) => c.close);
      const upperEma = computeEmaSeries(closes, 10, (maxPrice - minPrice) * 0.19);
      const upperPoints = upperEma.map((val, idx) => ({
        x: (idx + 0.8 + scrollShift) * stepX,
        y: toY(val),
      }));
      drawSmoothCurve(ctx, upperPoints, 'rgba(59, 130, 246, 0.26)', 1.2);

      // Electric-blue candlesticks (hollow glowing cyan for bullish, solid glowing blue for bearish)
      candles.forEach((c, idx) => {
        const cx = (idx + 0.8 + scrollShift) * stepX;
        const yOpen = toY(c.open);
        const yClose = toY(c.close);
        const yHigh = toY(c.high);
        const yLow = toY(c.low);
        const isBull = c.close >= c.open;
        const isActive = idx === candles.length - 1;

        ctx.save();
        ctx.shadowColor = isActive ? 'rgba(56, 189, 248, 0.85)' : 'rgba(14, 165, 233, 0.55)';
        ctx.shadowBlur = isActive ? 12 : 7;

        // Wick
        ctx.strokeStyle = isActive ? 'rgba(125, 211, 252, 0.92)' : 'rgba(56, 189, 248, 0.72)';
        ctx.lineWidth = isActive ? 1.5 : 1.15;
        ctx.beginPath();
        ctx.moveTo(cx, yHigh);
        ctx.lineTo(cx, yLow);
        ctx.stroke();

        // Body
        const bodyTop = Math.min(yOpen, yClose);
        const bodyHeight = Math.max(3, Math.abs(yClose - yOpen));
        const bx = cx - bodyWidth / 2;

        if (isBull) {
          // Hollow glowing cyan candle
          ctx.fillStyle = 'rgba(4, 18, 42, 0.78)';
          ctx.fillRect(bx, bodyTop, bodyWidth, bodyHeight);
          ctx.strokeStyle = isActive ? 'rgba(125, 211, 252, 0.95)' : 'rgba(56, 189, 248, 0.82)';
          ctx.lineWidth = isActive ? 1.6 : 1.25;
          ctx.strokeRect(bx, bodyTop, bodyWidth, bodyHeight);
        } else {
          // Solid glowing electric-blue candle
          ctx.fillStyle = isActive ? 'rgba(56, 189, 248, 0.9)' : 'rgba(14, 165, 233, 0.78)';
          ctx.fillRect(bx, bodyTop, bodyWidth, bodyHeight);
        }
        ctx.restore();

        // Live horizontal price level line on active forming trade candle
        if (isActive) {
          ctx.save();
          ctx.setLineDash([4, 5]);
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.42)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(0, yClose);
          ctx.lineTo(width, yClose);
          ctx.stroke();
          ctx.restore();
        }
      });

      // Teal-cyan lower moving-average wave
      const tealEma = computeEmaSeries(closes, 14, -(maxPrice - minPrice) * 0.08);
      const tealPoints = tealEma.map((val, idx) => ({
        x: (idx + 0.8 + scrollShift) * stepX,
        y: toY(val),
      }));
      drawSmoothCurve(
        ctx,
        tealPoints,
        'rgba(45, 212, 191, 0.56)',
        1.5,
        'rgba(45, 212, 191, 0.35)'
      );

      // Crisp bright white/silver primary moving-average spline weaving across candles
      const whiteEma = computeEmaSeries(closes, 6, (maxPrice - minPrice) * 0.02);
      const whitePoints = whiteEma.map((val, idx) => ({
        x: (idx + 0.8 + scrollShift) * stepX,
        y: toY(val),
      }));
      drawSmoothCurve(
        ctx,
        whitePoints,
        'rgba(241, 245, 249, 0.76)',
        1.85,
        'rgba(255, 255, 255, 0.45)'
      );
    };

    const spawnFiveSecondTradeCandle = () => {
      const nextOpen = targetClose;
      // Keep gentle wave momentum inside chart range
      const centerBias = (100 - nextOpen) * 0.08;
      const drift = (Math.random() - 0.47) * 3.4 + centerBias;
      const nextClose = Math.max(60, Math.min(144, nextOpen + drift));
      const nextCandle: Candle = {
        open: nextOpen,
        close: nextOpen,
        high: nextOpen + 0.35,
        low: nextOpen - 0.35,
        volume: 0.28 + Math.random() * 0.7,
      };
      candles = [...candles.slice(1), nextCandle];
      targetClose = nextClose;
      targetHigh = Math.max(nextOpen, nextClose) + Math.random() * 1.4 + 0.35;
      targetLow = Math.min(nextOpen, nextClose) - Math.random() * 1.4 - 0.35;
      scrollShift = 1;
    };

    resize();
    draw();

    const prefersReducedMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let rafId: number | null = null;
    let lastFrameMs = performance.now();
    let lastTradeMs = lastFrameMs;
    let simAccumulatorMs = 0;

    const animate = (nowMs: number) => {
      const frameDeltaMs = Math.min(50, Math.max(1, nowMs - lastFrameMs));
      lastFrameMs = nowMs;

      // Change trade candle every 5 seconds
      if (nowMs - lastTradeMs >= TRADE_INTERVAL_MS) {
        lastTradeMs = nowMs - ((nowMs - lastTradeMs) % TRADE_INTERVAL_MS);
        spawnFiveSecondTradeCandle();
      }

      // 100Hz live simulation sub-stepping (10ms ticks) for ultra-smooth motion
      simAccumulatorMs += frameDeltaMs;
      while (simAccumulatorMs >= STEP_100HZ_MS) {
        simAccumulatorMs -= STEP_100HZ_MS;
        phase += 0.045;

        // Subtle live market micro-fluctuation on the active trade target
        const microImpulse =
          Math.sin(phase * 0.7) * 0.035 + (Math.random() - 0.5) * 0.09;
        targetClose = Math.max(58, Math.min(146, targetClose + microImpulse));
        targetHigh = Math.max(targetHigh, targetClose + 0.25);
        targetLow = Math.min(targetLow, targetClose - 0.25);

        const active = candles[candles.length - 1];
        active.close += (targetClose - active.close) * 0.085;
        active.high += (Math.max(targetHigh, active.close) - active.high) * 0.085;
        active.low += (Math.min(targetLow, active.close) - active.low) * 0.085;

        if (scrollShift > 0.0008) {
          scrollShift *= 0.945;
        } else {
          scrollShift = 0;
        }
      }

      draw();
      rafId = window.requestAnimationFrame(animate);
    };

    if (!prefersReducedMotion) {
      rafId = window.requestAnimationFrame(animate);
    }

    window.addEventListener('resize', resize);

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return (
    <div className="pointer-events-none fixed inset-0 z-0 bg-[#02060f]" aria-hidden="true">
      <canvas ref={canvasRef} data-testid="live-candles-bg" className="block h-full w-full opacity-85" />
    </div>
  );
};
