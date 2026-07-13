"use client";

// App-wide boolean toggle. Green when ON, red when OFF, with an "On"/"Off"
// text label. Use this everywhere a boolean setting is shown.
export default function Toggle({
  checked,
  onChange,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onChange(!checked)}
      className="inline-flex items-center gap-2"
      aria-pressed={checked}
    >
      <span
        className={`relative w-10 h-6 rounded-full transition-colors ${
          checked ? "bg-green-500" : "bg-red-500"
        }`}
      >
        <span
          className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white transition-transform ${
            checked ? "translate-x-4" : ""
          }`}
        />
      </span>
      <span
        className={`text-xs font-semibold ${
          checked ? "text-green-600 dark:text-green-400" : "text-red-600 dark:text-red-400"
        }`}
      >
        {checked ? "On" : "Off"}
      </span>
    </button>
  );
}
