import {
  LayoutDashboard,
  BriefcaseBusiness,
  ChartNoAxesCombined,
  CalendarDays,
  Building2,
  Users,
  Inbox,
  Target,
  FileText,
  Settings,
  type LucideIcon,
} from "lucide-react";

export interface NavigationItem {
  title: string;
  href: string;
  icon: LucideIcon;
}

export interface NavigationGroup {
  title: string;
  items: NavigationItem[];
}

export const navigationGroups: NavigationGroup[] = [
  {
    title: "Workspace",
    items: [
      {
        title: "Overview",
        href: "/dashboard",
        icon: LayoutDashboard,
      },
      {
        title: "Applications",
        href: "/applications",
        icon: BriefcaseBusiness,
      },
      {
        title: "Analytics",
        href: "/analytics",
        icon: ChartNoAxesCombined,
      },
      {
        title: "Interviews",
        href: "/interviews",
        icon: CalendarDays,
      },
    ],
  },
  {
    title: "Management",
    items: [
      {
        title: "Companies",
        href: "/companies",
        icon: Building2,
      },
      {
        title: "Contacts",
        href: "/contacts",
        icon: Users,
      },
      {
        title: "Inbox",
        href: "/inbox",
        icon: Inbox,
      },
    ],
  },
  {
    title: "Performance",
    items: [
      {
        title: "Goals",
        href: "/goals",
        icon: Target,
      },
      {
        title: "Reports",
        href: "/reports",
        icon: FileText,
      },
    ],
  },
  {
    title: "Preferences",
    items: [
      {
        title: "Settings",
        href: "/settings",
        icon: Settings,
      },
    ],
  },
];

export const navigationItems = navigationGroups.flatMap(
  (group) => group.items,
);