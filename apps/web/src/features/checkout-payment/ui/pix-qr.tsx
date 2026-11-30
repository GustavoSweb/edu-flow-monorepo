/** QR ilustrativo (determinístico) com o símbolo da marca no centro; o QR real vem da Stripe. */
export function PixQr() {
  const n = 25;
  const cells: [number, number][] = [];
  let seed = 7;
  const rand = () => {
    seed = (seed * 9301 + 49297) % 233280;
    return seed / 233280;
  };
  const inFinder = (x: number, y: number) => (x < 8 && y < 8) || (x > n - 9 && y < 8) || (x < 8 && y > n - 9);
  const inLogo = (x: number, y: number) => x >= 10 && x <= 14 && y >= 10 && y <= 14;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (!inFinder(x, y) && !inLogo(x, y) && rand() > 0.55) cells.push([x, y]);
  const finder = (x: number, y: number) => (
    <g key={`${x}-${y}`}>
      <rect x={x} y={y} width="7" height="7" fill="#1c1b19" />
      <rect x={x + 1} y={y + 1} width="5" height="5" fill="#fff" />
      <rect x={x + 2} y={y + 2} width="3" height="3" fill="#1c1b19" />
    </g>
  );
  return (
    <div className="rounded-md border border-border bg-white p-3">
      <svg viewBox={`-1 -1 ${n + 2} ${n + 2}`} role="img" aria-label="QR Code do Pix" className="w-full">
        {cells.map(([x, y]) => (
          <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" fill="#1c1b19" />
        ))}
        {finder(0, 0)}
        {finder(n - 7, 0)}
        {finder(0, n - 7)}
        <rect x="10" y="10" width="5" height="5" rx="1.2" fill="#0F4C51" />
        <circle cx="12.5" cy="12.5" r="1.2" fill="#CDE832" />
      </svg>
    </div>
  );
}
