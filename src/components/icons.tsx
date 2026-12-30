const P = {
  mic: "M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3ZM5 11a7 7 0 0 0 14 0M12 18v3", find: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14ZM16 16l4.5 4.5", rooms: "M4 11l8-7 8 7v9h-5v-6H9v6H4z", tag: "M3 12V4h8l10 10-8 8zM7.5 8.5h.01",
  map: "M9 4 3 6v14l6-2 6 2 6-2V4l-6 2zM9 4v14M15 6v14", gear: "M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6ZM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2", camera: "M4 8h3l2-3h6l2 3h3v11H4zM12 10a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Z",
  scan: "M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M4 12h16",
  sound: "M4 9v6h4l5 4V5L8 9H4zM16.500 8.500a5 5 0 0 1 0 7M19 6a8.500 8.500 0 0 1 0 12", mute: "M4 9v6h4l5 4V5L8 9H4zM17 9.500l5 5M22 9.500l-5 5", turn: "M20 12a8 8 0 1 1-2.500-5.800M20 3v4.500h-4.500",
  send: "M4 12 20 4l-5 16-4-7z", plus: "M12 5v14M5 12h14", door: "M6 21V4l9-1v18M15 5h4v16M3 21h18M11.5 12h.01", back: "M15 5l-7 7 7 7", stop: "M7 7h10v10H7z",
} as const;
export const Icon = ({ name, size = 24 }: { name: keyof typeof P; size?: number }) => <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={P[name]} /></svg>;
