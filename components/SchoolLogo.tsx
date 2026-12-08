// The school logo (a round picture with a see-through background). Used in headers and printed papers.
// hd = the larger picture, for print.
export default function SchoolLogo({ size = 48, className, style, hd = false }: { size?: number; className?: string; style?: React.CSSProperties; hd?: boolean }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={hd ? "/logo.png" : "/logo-192.png"} alt="School logo" width={size} height={size} className={className} style={{ width: size, height: size, objectFit: "contain", ...style }} />;
}
