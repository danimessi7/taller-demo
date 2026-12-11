import {
  Bot,
  Building2,
  CalendarDays,
  Inbox,
  KanbanSquare,
  LayoutDashboard,
  Users,
  UserCog,
  type LucideIcon,
} from "lucide-react";

export type NavItem = { href: string; label: string; icon: LucideIcon; adminOnly?: boolean };

export const NAV_MAIN: NavItem[] = [
  { href: "/panel", label: "Panel", icon: LayoutDashboard },
  { href: "/bandeja", label: "Bandeja de entrada", icon: Inbox },
  { href: "/contactos", label: "Contactos", icon: Users },
  { href: "/potenciales", label: "Potenciales", icon: KanbanSquare },
  { href: "/calendario", label: "Calendario", icon: CalendarDays },
];

export const NAV_ADMIN: NavItem[] = [
  { href: "/asistente", label: "Asistente de IA", icon: Bot, adminOnly: true },
  { href: "/usuarios", label: "Usuarios", icon: UserCog, adminOnly: true },
  { href: "/negocio", label: "Negocio", icon: Building2, adminOnly: true },
];
