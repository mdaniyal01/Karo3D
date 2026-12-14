export type NavItem = { label: string; href: string; summary: string };

export const mainNav: NavItem[] = [
  { label: "Explore", href: "/explore", summary: "Browse 3D creations from the community." },
  { label: "Create", href: "/create", summary: "Model in the browser or upload an existing file." },
  { label: "Request a Creation", href: "/request", summary: "Describe an idea and our team designs and prints it." },
  { label: "Marketplace", href: "/marketplace", summary: "Order physical prints of published models." },
  { label: "Challenges", href: "/challenges", summary: "Design competitions with community voting." },
  { label: "My Studio", href: "/studio", summary: "Your designs, uploads, orders and requests." },
];
