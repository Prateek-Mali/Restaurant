import { Problem } from '../Problem';
import { SitePage } from './SitePage';

// The home and menu pages before their data is there.
export const Wait = ({ problem, onRetry }) => (
  <SitePage>
    <section className="page band">
      <div className="wrap">
        {problem === 'failed' ? <Problem onRetry={onRetry}>Could not open this page. Check the internet and try again.</Problem>
          : problem ? <><h1>Not available</h1><p className="lead">This restaurant page is not available.</p></>
          : <p className="lead" role="status">Loading…</p>}
      </div>
    </section>
  </SitePage>
);
