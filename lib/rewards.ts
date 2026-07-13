// Short, warm, shame-free encouragement shown when a single task is checked off.
export const REWARDS = [
  "Nice — that's done.",
  "One less thing. Well done.",
  "Checked off. Good move.",
  "That's progress.",
  "Done and dusted.",
  "You handled it.",
  "Off your plate now.",
  "That counts. Keep going.",
  "Small win logged.",
  "Look at you go.",
  "Momentum: yours.",
  "That's the hard part started.",
  "One down. Nice.",
  "Handled. Onward.",
  "You showed up for that.",
  "Quietly crushing it.",
  "Progress over perfect.",
  "That's a real step.",
  "Ticked. Feels good.",
  "You did the thing.",
  "Another brick laid.",
  "Steady wins.",
  "Solid. Next when you're ready.",
  "That's momentum building.",
  "Done is better than perfect — and this is done.",
  "You're moving.",
  "Good. That mattered.",
  "One more off the list.",
  "Neatly handled.",
  "That's future-you saying thanks.",
  "Kept the streak of trying alive.",
  "Little by little.",
  "You made it happen.",
  "Checked. Breathe.",
  "That's a win, no asterisk.",
  "Nice and steady.",
  "Progress you can feel.",
  "Well played.",
  "That's the good stuff.",
  "Done. Give yourself that.",
];

export function randomReward(): string {
  return REWARDS[Math.floor(Math.random() * REWARDS.length)];
}

// Fallbacks used when the AI milestone call fails, so the UX never breaks.
export const MILESTONE_FALLBACKS = [
  "Whole thing done today — that's a real win.",
  "You finished it. Every piece. Nice.",
  "Complete. That took follow-through.",
  "All done — you carried that to the finish.",
  "Full clear. Be proud of that one.",
  "That's the whole list. Excellent.",
  "Finished strong. Well done, genuinely.",
  "Done, done, and done. Great work.",
];

export function randomMilestoneFallback(): string {
  return MILESTONE_FALLBACKS[Math.floor(Math.random() * MILESTONE_FALLBACKS.length)];
}
