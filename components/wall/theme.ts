// One place for the warehouse's colours and sizes. Change things here.
export const theme = {
  font: "var(--font-geist-sans), system-ui, -apple-system, sans-serif",

  page: "#D9D4CA",
  text: "#2B2A27",
  textMuted: "#5A564F",
  card: "#FFFFFF",
  cardBorder: "#C9C4BA",
  focus: "#D4A72C",

  bar: { bg: "#2B2A27", text: "#EDE9E1", muted: "#A9A49A", border: "#4A4844" },
  accent: "#D4A72C",
  success: { bg: "#3E5235", text: "#DCE8D0" },
  warning: { bg: "#6B5420", text: "#F5E6C4" },
  playBar: { bg: "#F5E6C4", text: "#4A3A12", border: "#E0CC9A", button: "#4A3A12" },

  floorTile: { base: "#A6ABAF", stud: "#B8BCBF", studShadow: "#93989C", seam: "#8B9094" },
  plank: ["#A9845A", "#9C7850"],
  shelf: { upright: "#5E676E", beam: "#80888E", deck: "#A3A7AA" },

  // One colour per section frame and sign.
  frames: ["#3F8F7A", "#B5566E", "#6A62B0", "#C08A2E", "#4C7FB0", "#7A8F3F"],

  // Classic Rubik's colours, slightly toned down.
  stickers: { U: "#E9E6DE", D: "#E8B84A", F: "#2E8B6A", B: "#2A5D94", R: "#C7443F", L: "#D9822B" },

  // Tiles shown under a letter's cubes when it's selected, hovered or has changes waiting.
    highlight: { active: "#2A5D94", hover: "#D4A72C", pending: "#7B5CC4" },

  maxStack: 2, // shelves per bay (how high cubes stack)
  perLevel: 4, // cubes per shelf
  topBarHeight: 48,
} as const;