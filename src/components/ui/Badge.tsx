const STYLES: Record<string, string> = {
  admin: 'bg-purple-900/50 text-purple-300 border-purple-800',
  platform_admin: 'bg-red-900/50 text-red-300 border-red-800',
  user: 'bg-gray-800 text-gray-400 border-gray-700',
  viewer: 'bg-gray-800 text-gray-500 border-gray-700',
  active: 'bg-green-900/50 text-green-300 border-green-800',
  inactive: 'bg-red-900/50 text-red-300 border-red-800',
  suspended: 'bg-yellow-900/50 text-yellow-300 border-yellow-800',
  system: 'bg-yellow-900/30 text-yellow-400 border-yellow-800/50',
  scope: 'bg-gray-800/80 text-gray-400 border-gray-700/50',
  default: 'bg-gray-800 text-gray-400 border-gray-700',
};

interface Props {
  label: string;
  variant?: string;
  size?: 'sm' | 'md';
}

export default function Badge({ label, variant, size = 'sm' }: Props) {
  const style = STYLES[variant || label] || STYLES.default;
  const sizeClass = size === 'sm' ? 'px-2 py-0.5 text-xs' : 'px-3 py-1 text-sm';
  return <span className={`inline-flex items-center rounded-full border font-medium ${style} ${sizeClass}`}>{label}</span>;
}
