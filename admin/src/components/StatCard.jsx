export default function StatCard({ title, value }) {
  return <dl className="ops-stat">
    <dt>{title}</dt>
    <dd>{value}</dd>
  </dl>;
}
