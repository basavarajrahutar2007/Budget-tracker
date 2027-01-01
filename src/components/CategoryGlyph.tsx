import { Briefcase, Plane, Receipt, ShoppingBag, Tag, Utensils } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { CategoryId } from '../types';

const ICONS: Record<CategoryId, LucideIcon> = {
  food: Utensils,
  travel: Plane,
  bills: Receipt,
  shopping: ShoppingBag,
  salary: Briefcase,
  other: Tag,
};

interface CategoryGlyphProps {
  category: CategoryId;
  size?: number;
  strokeWidth?: number;
}

export function CategoryGlyph({ category, size = 17, strokeWidth = 2 }: CategoryGlyphProps) {
  const Icon = ICONS[category] ?? Tag;
  return <Icon size={size} strokeWidth={strokeWidth} aria-hidden="true" />;
}
