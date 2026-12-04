interface Props {
  label: string;
  value: string | number;
  trend?: string;
  trendUp?: boolean;
}

export default function MetricCard({ label, value, trend, trendUp }: Props) {
  return (
    <div className="bg-gray-900 rounded-xl border border-gray-800 p-4">
      <p className="text-xs text-gray-500 uppercase tracking-wide mb-1">{label}</p>
      <p className="text-2xl font-bold text-body">{value}</p>
      {trend && (
        <p className={`text-xs mt-1 ${trendUp ? 'text-green-400' : 'text-red-400'}`}>
          {trendUp ? '\u2191' : '\u2193'} {trend}
        </p>
      )}
    </div>
  );
}
