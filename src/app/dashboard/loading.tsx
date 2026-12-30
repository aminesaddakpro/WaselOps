export default function DashboardLoading() {
  return (
    <div className="space-y-5">
      <div className="h-8 w-56 skeleton rounded-lg" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="h-[104px] skeleton rounded-[14px]" />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="h-[320px] skeleton rounded-[14px] lg:col-span-2" />
        <div className="h-[320px] skeleton rounded-[14px]" />
      </div>
    </div>
  );
}
