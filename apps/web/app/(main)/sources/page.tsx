import { SourcesTable } from '../../../components/SourcesTable';

export default function SourcesPage() {
  return (
    <section className="page sources-page">
      <h1 className="page__title">Sources</h1>
      <p className="muted">Documents visible to your team (ACL-filtered).</p>
      <SourcesTable />
    </section>
  );
}