// Row of headline numbers under page headers: plain figures separated by rules.
// items: [{ icon: Component, value: node, label: string }] (icon is accepted but not drawn)
export default function StatTiles({ items, className = "" }) {
  const cols = items.length >= 4 ? "lg:grid-cols-4" : items.length === 3 ? "lg:grid-cols-3" : "lg:grid-cols-2";
  return (
    <dl className={`grid grid-cols-2 ${cols} border-y border-gray-300 bg-white ${className}`}>
      {items.map(({ value, label }, index) => (
        <div key={label} className={`${items.length % 2 === 1 && index === items.length - 1 ? "col-span-2 lg:col-span-1" : ""} px-4 sm:px-6 py-4 ${index > 0 ? "lg:border-l lg:border-gray-200" : ""}`}>
          <dd className="text-2xl sm:text-3xl font-bold text-gray-900 tabular-nums whitespace-nowrap">{value}</dd>
          <dt className="mt-0.5 text-sm text-gray-600">{label}</dt>
        </div>
      ))}
    </dl>
  );
}
