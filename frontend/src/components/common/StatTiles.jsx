// Row of headline numbers with an icon badge, used under page headers.
// items: [{ icon: Component, value: node, label: string }]
export default function StatTiles({ items, className = "" }) {
  const cols = items.length >= 4 ? "lg:grid-cols-4" : items.length === 3 ? "lg:grid-cols-3" : "lg:grid-cols-2";
  return (
    <dl className={`grid grid-cols-2 ${cols} gap-3.5 sm:gap-4 ${className}`}>
      {items.map(({ icon: Icon, value, label }, index) => (
        <div
          key={label}
          className={`${items.length % 2 === 1 && index === items.length - 1 ? "col-span-2 lg:col-span-1" : ""} group flex items-center gap-4 rounded-2xl bg-white/95 backdrop-blur-sm border border-slate-200/80 shadow-sm hover:shadow-md hover:border-primary/35 hover:-translate-y-0.5 transition-all duration-250 px-4 sm:px-6 py-4`}
        >
          {Icon && (
            <span className="hidden sm:flex shrink-0 w-12 h-12 rounded-2xl bg-gradient-to-br from-emerald-50 to-green-100/70 text-primary text-xl items-center justify-center ring-1 ring-emerald-200/70 group-hover:scale-105 transition-transform duration-250">
              <Icon aria-hidden="true" />
            </span>
          )}
          <div className="flex flex-col-reverse min-w-0">
            <dt className="text-sm font-medium text-slate-500">{label}</dt>
            <dd className="text-2xl sm:text-3xl font-extrabold text-slate-900 tabular-nums whitespace-nowrap tracking-tight">{value}</dd>
          </div>
        </div>
      ))}
    </dl>
  );
}
