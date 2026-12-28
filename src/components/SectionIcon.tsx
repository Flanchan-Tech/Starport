import {
  Circle,
  Cog,
  Cpu,
  Crosshair,
  Database,
  FlaskConical,
  Layers,
  Monitor,
  Package,
  Palette,
  Radio,
  Rocket,
  Shirt,
  Shield,
  Sparkles,
  Target,
  Wrench,
  type LucideIcon,
} from "lucide-react";

const ICONS: Record<string, LucideIcon> = {
  Armor: Shield,
  "Vehicle Weapons": Crosshair,
  Systems: Cpu,
  "Personal Weapons": Target,
  Clothing: Shirt,
  Undersuits: Shirt,
  Utility: Wrench,
  Consumables: FlaskConical,
  Consumable: FlaskConical,
  Commodities: Package,
  Data: Database,
  Technology: Monitor,
  Module: Cog,
  Propulsion: Rocket,
  Avionics: Radio,
  Liveries: Palette,
  Vehicles: Rocket,
  Flair: Sparkles,
  Decorations: Sparkles,
  Miscellaneous: Package,
  Other: Circle,
  General: Layers,
};

export function SectionIcon({ section, size = 19 }: { section: string; size?: number }) {
  const Icon = ICONS[section] ?? Layers;
  return <Icon size={size} aria-hidden="true" />;
}
