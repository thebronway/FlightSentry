'use client';

export default function CondensedTableHeader() {
  return (
    <thead>
      <tr className="border-b border-gunmetal-border bg-gunmetal-canvas/60 text-[11px] font-bold uppercase tracking-wider text-slate-400 select-none">
        <th className="py-3 px-3 border-l-4 border-l-transparent rounded-tl-lg">Flight / Route</th>
        <th className="py-3 px-3 whitespace-nowrap">Departure</th>
        <th className="py-3 px-3 whitespace-nowrap">Cabin</th>
        <th className="py-3 px-3 whitespace-nowrap">Price</th>
        <th className="py-3 px-3 whitespace-nowrap">Baseline &amp; Alerts</th>
        <th className="py-3 px-3 whitespace-nowrap">Status</th>
        <th className="py-3 px-3 whitespace-nowrap rounded-tr-lg">Actions</th>
      </tr>
    </thead>
  );
}