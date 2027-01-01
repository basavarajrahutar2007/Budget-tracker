export function DashboardSkeleton() {
  return (
    <div className="dash-skeleton" aria-busy="true" aria-live="polite">
      <span className="sr-only">Loading your dashboard…</span>

      <div className="dash-skeleton__welcome">
        <div className="skeleton skeleton--line skeleton--xs" />
        <div className="skeleton skeleton--line skeleton--xl" />
        <div className="skeleton skeleton--line skeleton--md" />
      </div>

      <div className="dash-skeleton__stats">
        <div className="skeleton skeleton--card skeleton--card-tall" />
        <div className="skeleton skeleton--card skeleton--card-tall" />
        <div className="skeleton skeleton--card skeleton--card-tall" />
      </div>

      <div className="dash-skeleton__charts">
        <div className="skeleton skeleton--card skeleton--card-chart" />
        <div className="skeleton skeleton--card skeleton--card-chart" />
      </div>

      <div className="dash-skeleton__bottom">
        <div className="skeleton skeleton--card skeleton--card-list" />
        <div className="skeleton skeleton--card skeleton--card-list" />
      </div>
    </div>
  );
}
