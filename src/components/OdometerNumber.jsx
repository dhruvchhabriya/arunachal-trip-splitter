"use client";

const DIGITS = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"];
const CELL_HEIGHT_EM = 1.25;

/**
 * Displays a currency or numeric string with rolling odometer digit columns.
 * Always initializes directly on the exact target digits so the displayed
 * monetary value is accurate from first paint, then animates on updates.
 */
export default function OdometerNumber({ value, className = "" }) {
  const text = String(value ?? "");
  const chars = Array.from(text);

  return (
    <span
      className={`font-financial inline-flex items-center tabular-nums ${className}`}
      aria-label={text}
    >
      {chars.map((char, index) => {
        const rightOffset = chars.length - index;
        if (!/^\d$/.test(char)) {
          return (
            <span
              key={`sep-${rightOffset}-${char}`}
              className="odometer-sep"
              aria-hidden="true"
            >
              {char}
            </span>
          );
        }

        const activeDigit = Number(char);

        return (
          <span
            key={`digit-${rightOffset}`}
            className="odometer-digit-window select-none"
            aria-hidden="true"
          >
            <span
              className="odometer-digit-strip"
              style={{
                transform: `translateY(-${activeDigit * CELL_HEIGHT_EM}em)`,
              }}
            >
              {DIGITS.map((digit) => (
                <span key={digit} className="odometer-digit-cell">
                  {digit}
                </span>
              ))}
            </span>
          </span>
        );
      })}
    </span>
  );
}
