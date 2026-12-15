export const pkr = (n: number | null | undefined) => (n == null ? "-" : `PKR ${n.toLocaleString("en-PK")}`);
export const dateShort = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
export const dateTime = (iso: string) => new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
export const dims = (d: { x: number; y: number; z: number } | null) => (d ? `${d.x} × ${d.y} × ${d.z} mm` : "Size unknown");
export const fileSize = (b: number) => (b > 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);
