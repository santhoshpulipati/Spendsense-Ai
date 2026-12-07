import {
  Briefcase,
  Car,
  CreditCard,
  Film,
  Gift,
  GraduationCap,
  HeartPulse,
  Home,
  Laptop,
  Plane,
  Repeat,
  ShoppingBag,
  ShoppingCart,
  Tag,
  TrendingUp,
  Utensils,
  Zap,
  type LucideIcon,
} from 'lucide-react';

export interface CategoryVisual {
  icon: LucideIcon;
  bgClass: string;
  textClass: string;
  ringClass: string;
}

const CATEGORY_MAP: Record<string, CategoryVisual> = {
  housing: {
    icon: Home,
    bgClass: 'bg-indigo-500/10 dark:bg-indigo-500/12',
    textClass: 'text-indigo-600 dark:text-indigo-400',
    ringClass: 'ring-indigo-500/20',
  },
  rent: {
    icon: Home,
    bgClass: 'bg-indigo-500/10 dark:bg-indigo-500/12',
    textClass: 'text-indigo-600 dark:text-indigo-400',
    ringClass: 'ring-indigo-500/20',
  },
  groceries: {
    icon: ShoppingCart,
    bgClass: 'bg-emerald-500/10 dark:bg-emerald-500/12',
    textClass: 'text-emerald-600 dark:text-emerald-400',
    ringClass: 'ring-emerald-500/20',
  },
  food: {
    icon: Utensils,
    bgClass: 'bg-orange-500/10 dark:bg-orange-500/12',
    textClass: 'text-orange-600 dark:text-orange-400',
    ringClass: 'ring-orange-500/20',
  },
  dining: {
    icon: Utensils,
    bgClass: 'bg-orange-500/10 dark:bg-orange-500/12',
    textClass: 'text-orange-600 dark:text-orange-400',
    ringClass: 'ring-orange-500/20',
  },
  transport: {
    icon: Car,
    bgClass: 'bg-sky-500/10 dark:bg-sky-500/12',
    textClass: 'text-sky-600 dark:text-sky-400',
    ringClass: 'ring-sky-500/20',
  },
  transportation: {
    icon: Car,
    bgClass: 'bg-sky-500/10 dark:bg-sky-500/12',
    textClass: 'text-sky-600 dark:text-sky-400',
    ringClass: 'ring-sky-500/20',
  },
  utilities: {
    icon: Zap,
    bgClass: 'bg-amber-500/10 dark:bg-amber-500/12',
    textClass: 'text-amber-600 dark:text-amber-400',
    ringClass: 'ring-amber-500/20',
  },
  healthcare: {
    icon: HeartPulse,
    bgClass: 'bg-rose-500/10 dark:bg-rose-500/12',
    textClass: 'text-rose-600 dark:text-rose-400',
    ringClass: 'ring-rose-500/20',
  },
  health: {
    icon: HeartPulse,
    bgClass: 'bg-rose-500/10 dark:bg-rose-500/12',
    textClass: 'text-rose-600 dark:text-rose-400',
    ringClass: 'ring-rose-500/20',
  },
  subscriptions: {
    icon: Repeat,
    bgClass: 'bg-violet-500/10 dark:bg-violet-500/12',
    textClass: 'text-violet-600 dark:text-violet-400',
    ringClass: 'ring-violet-500/20',
  },
  shopping: {
    icon: ShoppingBag,
    bgClass: 'bg-pink-500/10 dark:bg-pink-500/12',
    textClass: 'text-pink-600 dark:text-pink-400',
    ringClass: 'ring-pink-500/20',
  },
  entertainment: {
    icon: Film,
    bgClass: 'bg-purple-500/10 dark:bg-purple-500/12',
    textClass: 'text-purple-600 dark:text-purple-400',
    ringClass: 'ring-purple-500/20',
  },
  education: {
    icon: GraduationCap,
    bgClass: 'bg-cyan-500/10 dark:bg-cyan-500/12',
    textClass: 'text-cyan-600 dark:text-cyan-400',
    ringClass: 'ring-cyan-500/20',
  },
  travel: {
    icon: Plane,
    bgClass: 'bg-blue-500/10 dark:bg-blue-500/12',
    textClass: 'text-blue-600 dark:text-blue-400',
    ringClass: 'ring-blue-500/20',
  },
  salary: {
    icon: Briefcase,
    bgClass: 'bg-emerald-500/10 dark:bg-emerald-500/14',
    textClass: 'text-emerald-600 dark:text-[#22C55E]',
    ringClass: 'ring-emerald-500/20',
  },
  freelance: {
    icon: Laptop,
    bgClass: 'bg-teal-500/10 dark:bg-teal-500/14',
    textClass: 'text-teal-600 dark:text-teal-400',
    ringClass: 'ring-teal-500/20',
  },
  investments: {
    icon: TrendingUp,
    bgClass: 'bg-emerald-500/10 dark:bg-emerald-500/14',
    textClass: 'text-emerald-600 dark:text-[#22C55E]',
    ringClass: 'ring-emerald-500/20',
  },
  business: {
    icon: Briefcase,
    bgClass: 'bg-emerald-500/10 dark:bg-emerald-500/14',
    textClass: 'text-emerald-600 dark:text-[#22C55E]',
    ringClass: 'ring-emerald-500/20',
  },
  gifts: {
    icon: Gift,
    bgClass: 'bg-fuchsia-500/10 dark:bg-fuchsia-500/12',
    textClass: 'text-fuchsia-600 dark:text-fuchsia-400',
    ringClass: 'ring-fuchsia-500/20',
  },
  bills: {
    icon: CreditCard,
    bgClass: 'bg-amber-500/10 dark:bg-amber-500/12',
    textClass: 'text-amber-600 dark:text-amber-400',
    ringClass: 'ring-amber-500/20',
  },
};

const FALLBACK_EXPENSE: CategoryVisual = {
  icon: Tag,
  bgClass: 'bg-slate-500/10 dark:bg-white/[0.06]',
  textClass: 'text-slate-600 dark:text-[#94A3B8]',
  ringClass: 'ring-slate-500/15 dark:ring-white/[0.08]',
};

const FALLBACK_INCOME: CategoryVisual = {
  icon: TrendingUp,
  bgClass: 'bg-emerald-500/10 dark:bg-emerald-500/14',
  textClass: 'text-emerald-600 dark:text-[#22C55E]',
  ringClass: 'ring-emerald-500/20',
};

export function getCategoryVisual(
  category: string,
  type: 'income' | 'expense' = 'expense'
): CategoryVisual {
  const normalized = category.trim().toLowerCase();
  if (CATEGORY_MAP[normalized]) return CATEGORY_MAP[normalized];

  // Partial keyword match for compound names like "Food & Dining" or "Health & Fitness"
  for (const [key, visual] of Object.entries(CATEGORY_MAP)) {
    if (normalized.includes(key)) return visual;
  }

  return type === 'income' ? FALLBACK_INCOME : FALLBACK_EXPENSE;
}

export function CategoryIconBadge({
  category,
  type = 'expense',
  size = 'md',
}: {
  category: string;
  type?: 'income' | 'expense';
  size?: 'sm' | 'md';
}) {
  const visual = getCategoryVisual(category, type);
  const Icon = visual.icon;
  const boxClass = size === 'sm' ? 'w-8 h-8 rounded-lg' : 'w-9 h-9 rounded-xl';
  const iconClass = size === 'sm' ? 'w-3.5 h-3.5' : 'w-4 h-4';

  return (
    <span
      className={`${boxClass} ${visual.bgClass} ${visual.textClass} ring-1 ring-inset ${visual.ringClass} inline-flex items-center justify-center shrink-0`}
      aria-hidden="true"
    >
      <Icon className={iconClass} />
    </span>
  );
}
