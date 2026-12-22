// Row of headline numbers with an icon, used under page headers.
// items: [{ icon: Component, value: node, label: string }]
export default function StatTiles({ items, className = "" }) {
  const cols = items.length >= 4 ? "lg:grid-cols-4" : items.length === 3 ? "lg:grid-cols-3" : "lg:grid-cols-2";
  return (
    <dl className={`grid grid-cols-2 ${cols} gap-3 sm:gap-4 ${className}`}>
      {items.map(({ icon: Icon, value, label }, index) => (
        <div key={label} className={`${items.length % 2 === 1 && index === items.length - 1 ? "col-span-2 lg:col-span-1" : ""} flex items-center gap-4 rounded-2xl bg-white border border-gray-200 shadow-sm px-4 sm:px-6 py-4`}>
          <span className="hidden sm:flex shrink-0 w-12 h-12 rounded-full bg-green-50 text-primary text-xl items-center justify-center">
            <Icon aria-hidden="true" />
          </span>
          <div className="flex flex-col-reverse min-w-0">
            <dt className="text-sm text-gray-600">{label}</dt>
            <dd className="text-2xl sm:text-3xl font-black text-gray-900 tabular-nums whitespace-nowrap">{value}</dd>
          </div>
        </div>
      ))}
    </dl>
  );
}
