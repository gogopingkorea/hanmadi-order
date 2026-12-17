/** 19공탄: 가운데 1개 + 안쪽 6개 + 바깥 12개 구멍. 안쪽 구멍에 불씨가 비친다. */
export default function Briquette({ className }: { className?: string }) {
  const holes: { x: number; y: number; lit: boolean }[] = [{ x: 50, y: 50, lit: true }];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    holes.push({ x: 50 + 17 * Math.cos(a), y: 50 + 17 * Math.sin(a), lit: true });
  }
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + Math.PI / 12;
    holes.push({ x: 50 + 33 * Math.cos(a), y: 50 + 33 * Math.sin(a), lit: false });
  }
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden>
      <defs>
        <radialGradient id="ember-glow">
          <stop offset="0%" stopColor="#ffb36b" />
          <stop offset="55%" stopColor="#e8451e" />
          <stop offset="100%" stopColor="#7a1d08" />
        </radialGradient>
        <radialGradient id="coal-face" cx="45%" cy="40%">
          <stop offset="0%" stopColor="#3a3633" />
          <stop offset="100%" stopColor="#1a1817" />
        </radialGradient>
      </defs>
      <circle cx="50" cy="50" r="48" fill="url(#coal-face)" />
      <circle cx="50" cy="50" r="48" fill="none" stroke="#000" strokeOpacity="0.35" strokeWidth="1.2" />
      {holes.map((h, i) => (
        <circle key={i} cx={h.x} cy={h.y} r="5.2" fill={h.lit ? "url(#ember-glow)" : "#0d0c0b"} />
      ))}
    </svg>
  );
}
