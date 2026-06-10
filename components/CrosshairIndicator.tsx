export function CrosshairIndicator({
  color,
  selected,
}: {
  color: string
  selected?: boolean
}) {
  return (
    <div
      className="flex items-center justify-center"
      style={{
        width: 20,
        height: 20,
        borderRadius: "50%",
        border: `2px solid ${color}`,
        backgroundColor: selected ? color : "transparent",
      }}
    >
      <div
        style={{
          width: 6,
          height: 6,
          borderRadius: "50%",
          backgroundColor: color,
        }}
      />
    </div>
  )
}
