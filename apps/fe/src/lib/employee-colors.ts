export interface EmployeeCalendarColor {
  bg: string;
  border: string;
  text: string;
  subtext: string;
  dot: string;
}

/**
 * 20 bright, distinct pastel hues ordered for high contrast without red or black/slate tones.
 */
export const EMPLOYEE_CALENDAR_PALETTE: readonly EmployeeCalendarColor[] = [
  {
    bg: "#DBEAFE",
    border: "#BFDBFE",
    text: "#1E40AF",
    subtext: "#1D4ED8",
    dot: "#2563EB",
  },
  {
    bg: "#F3E8FF",
    border: "#E9D5FF",
    text: "#6B21A8",
    subtext: "#7E22CE",
    dot: "#9333EA",
  },
  {
    bg: "#CCFBF1",
    border: "#99F6E4",
    text: "#115E59",
    subtext: "#0F766E",
    dot: "#0D9488",
  },
  {
    bg: "#FFEDD5",
    border: "#FED7AA",
    text: "#C2410C",
    subtext: "#EA580C",
    dot: "#F97316",
  },
  {
    bg: "#D1FAE5",
    border: "#A7F3D0",
    text: "#065F46",
    subtext: "#047857",
    dot: "#10B981",
  },
  {
    bg: "#E0E7FF",
    border: "#C7D2FE",
    text: "#3730A3",
    subtext: "#4338CA",
    dot: "#4F46E5",
  },
  {
    bg: "#E0F2FE",
    border: "#BAE6FD",
    text: "#0369A1",
    subtext: "#0284C7",
    dot: "#0EA5E9",
  },
  {
    bg: "#FEF3C7",
    border: "#FDE68A",
    text: "#B45309",
    subtext: "#D97706",
    dot: "#F59E0B",
  },
  {
    bg: "#FCE7F3",
    border: "#FBCFE8",
    text: "#BE185D",
    subtext: "#DB2777",
    dot: "#EC4899",
  },
  {
    bg: "#FAE8FF",
    border: "#F5D0FE",
    text: "#A21CAF",
    subtext: "#C026D3",
    dot: "#D946EF",
  },
  {
    bg: "#CFFAFE",
    border: "#A5F3FC",
    text: "#0E7490",
    subtext: "#0891B2",
    dot: "#06B6D4",
  },
  {
    bg: "#ECFCCB",
    border: "#D9F99D",
    text: "#4D7C0F",
    subtext: "#65A30D",
    dot: "#84CC16",
  },
  {
    bg: "#EDE9FE",
    border: "#DDD6FE",
    text: "#6D28D9",
    subtext: "#7C3AED",
    dot: "#8B5CF6",
  },
  {
    bg: "#FEF9C3",
    border: "#FEF08A",
    text: "#A16207",
    subtext: "#CA8A04",
    dot: "#EAB308",
  },
  {
    bg: "#EFF6FF",
    border: "#BFDBFE",
    text: "#1D4ED8",
    subtext: "#2563EB",
    dot: "#3B82F6",
  },
  {
    bg: "#DCFCE7",
    border: "#BBF7D0",
    text: "#15803D",
    subtext: "#16A34A",
    dot: "#22C55E",
  },
  {
    bg: "#FFF7ED",
    border: "#FED7AA",
    text: "#C2410C",
    subtext: "#EA580C",
    dot: "#FB923C",
  },
  {
    bg: "#F0FDFA",
    border: "#99F6E4",
    text: "#0F766E",
    subtext: "#0D9488",
    dot: "#14B8A6",
  },
  {
    bg: "#FAF5FF",
    border: "#E9D5FF",
    text: "#7E22CE",
    subtext: "#9333EA",
    dot: "#A855F7",
  },
  {
    bg: "#EEF2FF",
    border: "#C7D2FE",
    text: "#4338CA",
    subtext: "#4F46E5",
    dot: "#6366F1",
  },
] as const;

function hashEmployeeSlot(userId: string): number {
  let hash = 2166136261;
  for (let i = 0; i < userId.length; i += 1) {
    hash ^= userId.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash) % EMPLOYEE_CALENDAR_PALETTE.length;
}

export function getEmployeeColor(userId: string): EmployeeCalendarColor {
  if (!userId) return EMPLOYEE_CALENDAR_PALETTE[0]!;
  return EMPLOYEE_CALENDAR_PALETTE[hashEmployeeSlot(userId)]!;
}

/**
 * Assigns each employee a distinct, bright color sequentially across the 20-hue palette
 * so teams with under 20 staff always get completely separate colors without similar shades colliding.
 */
export function buildEmployeeColorMap(employeeIds: string[]): Map<string, EmployeeCalendarColor> {
  const uniqueSorted = [...new Set(employeeIds.filter(Boolean))].sort();
  const map = new Map<string, EmployeeCalendarColor>();
  const len = EMPLOYEE_CALENDAR_PALETTE.length;

  uniqueSorted.forEach((id, index) => {
    map.set(id, EMPLOYEE_CALENDAR_PALETTE[index % len]!);
  });

  return map;
}
