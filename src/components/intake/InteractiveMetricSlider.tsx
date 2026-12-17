import React, { useState } from "react";
import { Minus, Plus } from "lucide-react";

interface InteractiveMetricSliderProps {
  id: string;
  label: string;
  unit: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (val: number) => void;
  helperText?: string;
}

export default function InteractiveMetricSlider({
  id,
  label,
  unit,
  value,
  min,
  max,
  step = 1,
  onChange,
  helperText
}: InteractiveMetricSliderProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState(String(value));

  const clampedValue = Math.min(max, Math.max(min, value));
  const percent = ((clampedValue - min) / (max - min)) * 100;

  const commitDraft = () => {
    const parsed = Number(draft);
    if (!Number.isNaN(parsed) && parsed > 0) {
      onChange(Math.min(max, Math.max(min, Math.round(parsed))));
    }
    setIsEditing(false);
  };

  // Generate subtle ruler tick marks
  const tickCount = 29;
  const ticks = Array.from({ length: tickCount }, (_, i) => i);

  return (
    <div className="bg-white border border-zinc-200 rounded-2xl p-4 sm:p-5 transition-colors focus-within:border-[#330e53]/60">
      <div className="flex items-center justify-between gap-3 mb-3">
        <div>
          <label
            htmlFor={id}
            className="block text-sm font-semibold text-zinc-900"
            style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}
          >
            {label}
          </label>
          {helperText && (
            <p className="text-xs text-zinc-500 mt-0.5">{helperText}</p>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => onChange(Math.max(min, clampedValue - step))}
            aria-label={`Decrease ${label}`}
            className="w-9 h-9 rounded-xl border border-zinc-200 bg-zinc-50 hover:bg-[#330e53]/5 hover:border-[#330e53]/30 flex items-center justify-center text-zinc-700 active:scale-95 transition-all cursor-pointer"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>

          {isEditing ? (
            <input
              type="number"
              autoFocus
              min={min}
              max={max}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onBlur={commitDraft}
              onKeyDown={(e) => {
                if (e.key === "Enter") commitDraft();
                if (e.key === "Escape") setIsEditing(false);
              }}
              className="w-20 h-9 text-center font-mono font-bold text-base tabular-nums text-[#330e53] bg-[#faf7fc] border border-[#330e53] rounded-xl focus:outline-none"
            />
          ) : (
            <button
              type="button"
              onClick={() => {
                setDraft(String(clampedValue));
                setIsEditing(true);
              }}
              title="Tap to type exact number"
              className="min-w-[76px] h-9 px-2.5 rounded-xl bg-[#faf7fc] border border-[#330e53]/20 hover:border-[#330e53]/50 flex items-baseline justify-center gap-1 cursor-text transition-colors"
            >
              <span className="font-mono font-bold text-lg tabular-nums text-[#330e53]">
                {clampedValue}
              </span>
              <span className="text-[11px] font-medium text-zinc-500">{unit}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onChange(Math.min(max, clampedValue + step))}
            aria-label={`Increase ${label}`}
            className="w-9 h-9 rounded-xl border border-zinc-200 bg-zinc-50 hover:bg-[#330e53]/5 hover:border-[#330e53]/30 flex items-center justify-center text-zinc-700 active:scale-95 transition-all cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Interactive Ruler & Range Track */}
      <div className="relative pt-2 pb-1">
        {/* Visual ruler ticks */}
        <div
          aria-hidden="true"
          className="flex items-end justify-between h-3 mb-1.5 px-1 pointer-events-none select-none"
        >
          {ticks.map((t) => {
            const isMajor = t % 7 === 0;
            const isMid = t % 7 === 3 || t % 7 === 4;
            const tickPos = (t / (tickCount - 1)) * 100;
            const isPassed = tickPos <= percent;
            return (
              <span
                key={t}
                className={`w-[1.5px] rounded-full transition-colors duration-150 ${
                  isMajor ? "h-3" : isMid ? "h-2" : "h-1.5"
                } ${isPassed ? "bg-[#330e53]" : "bg-zinc-200"}`}
              />
            );
          })}
        </div>

        {/* Custom slider track + native accessible range input */}
        <div className="relative h-6 flex items-center">
          <div className="w-full h-1.5 rounded-full bg-zinc-100 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-[#521884] to-[#330e53] rounded-full transition-all duration-75"
              style={{ width: `${percent}%` }}
            />
          </div>

          <div
            aria-hidden="true"
            className="absolute w-5 h-5 rounded-full bg-white border-[2.5px] border-[#330e53] shadow-md pointer-events-none transition-transform duration-100 -translate-x-1/2"
            style={{ left: `${percent}%` }}
          />

          <input
            id={id}
            type="range"
            min={min}
            max={max}
            step={step}
            value={clampedValue}
            onChange={(e) => onChange(Number(e.target.value))}
            aria-label={`${label} (${unit})`}
            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
          />
        </div>

        <div className="flex justify-between text-[11px] font-mono tabular-nums text-zinc-400 mt-0.5">
          <span>
            {min} {unit}
          </span>
          <span className="text-zinc-400">Drag slider or tap number</span>
          <span>
            {max} {unit}
          </span>
        </div>
      </div>
    </div>
  );
}
