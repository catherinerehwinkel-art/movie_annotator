import { Html } from "@react-three/drei"

export function HoverLabel({
  color,
  label,
  details,
  sublabel,
  position,
}: {
  color: string
  label: string
  details?: string
  sublabel?: string
  position: [number, number, number]
}) {
  const colorMap: Record<string, string> = {
    cyan: "bg-cyan-600/90",
    green: "bg-green-600/90",
    red: "bg-red-600/90",
    blue: "bg-blue-600/90",
    yellow: "bg-yellow-600/90",
    pink: "bg-pink-600/90",
    purple: "bg-purple-600/90",
  }

  const bgClass = colorMap[color] || "bg-gray-600/90"

  return (
    <Html position={position} center>
      <div
        className={`${bgClass} px-2 py-1 rounded text-xs text-white shadow-lg backdrop-blur-sm whitespace-nowrap pointer-events-none`}
      >
        <div className="font-medium">{label}</div>
        {details && <div className="text-white/80 text-[10px]">{details}</div>}
        {sublabel && <div className="text-white/70 text-[10px]">{sublabel}</div>}
      </div>
    </Html>
  )
}
