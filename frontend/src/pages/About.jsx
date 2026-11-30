import '../components/catalog.css';
import { Link } from 'react-router-dom';
import './accountLedger.css';

export default function About() {
  return <div className="container account-ledger about-ledger">
    <header className="about-spread">
      <div><p className="about-kicker">Chronix</p><h1>Details worth a closer look</h1>
        <p className="about-intro">A watch is worn before it is admired. Start with how it sits on the wrist, how the dial reads and how the finish catches the light.</p>
        <Link className="ledger-button ledger-primary" to="/allcollection">Explore the collection</Link>
      </div>
      <figure><img src="/assets/images/mechanism.png" alt="Close-up of a watch movement" fetchPriority="high" /><figcaption>Movement detail</figcaption></figure>
    </header>
    <section className="about-spread about-workshop">
      <figure><img src="/assets/images/watchmaker.png" alt="A watchmaker working at a bench" loading="lazy" /><figcaption>At the bench</figcaption></figure>
      <div><p className="about-kicker">The workshop</p><h2>From case to bracelet</h2><p>Look at the proportions of the case, the finish of the bracelet and the contrast between hands and markers. Each product page brings the available photos and specifications together.</p></div>
    </section>
    <section className="about-principles" aria-labelledby="about-principles">
      <h2 id="about-principles">What to look for</h2>
      <dl><div><dt>Fit</dt><dd>Compare case sizes and strap options.</dd></div><div><dt>Readability</dt><dd>Look at how the hands and markers stand out on the dial.</dd></div><div><dt>Finish</dt><dd>Use the gallery to see how surfaces and textures change in the light.</dd></div></dl>
    </section>
    <footer className="about-close"><h2>Find the watch that fits</h2><Link className="ledger-button" to="/allcollection">Browse all watches</Link></footer>
  </div>;
}
