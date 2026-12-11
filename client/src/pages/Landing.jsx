import { Link } from 'react-router-dom';
import { Logo } from '../components/Art.jsx';
import { Arrow, ArrowUpRight, Check, Drop, Leaf, Rupee, Search } from '../components/Icons.jsx';
import { LangSwitch, useLang } from '../lib/i18n.jsx';

const SOURCES = ['Open-Meteo ERA5', 'ICAR', 'Agmarknet', 'Govt. MSP', 'Soil Health Card', 'data.gov.in'];

const STEPS = [
  { img: '/img/indian-farmers.jpg', n: '01', title: 'Find your farm', text: 'Tap “use my location” or type your village. We pull three years of rain, heat and humidity for your exact field.' },
  { img: '/img/soil.jpg', n: '02', title: 'Tell us your soil & water', text: 'Pick your soil colour and how you irrigate. Have a Soil Health Card? Just tap Low, Medium or High.' },
  { img: '/img/sprouts.jpg', n: '03', title: 'Get your crop plan', text: 'Top 3 crops with the reason in plain words, profit per acre, sowing time and fertiliser in bags.' },
];

const STATS = [['33', 'Crops covered'], ['16/17', 'Districts matched'], ['3 yrs', 'Of local weather'], ['3', 'Languages']];

const SEASONS = [
  ['Kharif', 'Jun – Oct', 'Rice, soybean, cotton, tur, bajra, groundnut, moong'],
  ['Rabi', 'Nov – Mar', 'Wheat, chickpea, rabi jowar, onion, lentil'],
  ['Zaid', 'Feb – May', 'Watermelon, muskmelon'],
  ['Orchard', 'All year', 'Mango, banana, grapes, pomegranate, cashew, coconut'],
  ['Annual', '12 months', 'Sugarcane (adsali, pre-seasonal or suru planting)'],
];

export default function Landing() {
  const { t } = useLang();
  return (
    <div className="lp">
      <header className="lp-nav">
        <Link to="/" className="brand"><Logo /> KisanAI</Link>
        <nav className="lp-links">
          <a href="#how">How it works</a>
          <a href="#features">Features</a>
          <a href="#seasons">Seasons</a>
        </nav>
        <div className="lp-nav-end">
          <LangSwitch />
          <Link to="/login" className="btn dark sm">{t('signin')}</Link>
        </div>
      </header>

      {/* Hero */}
      <section className="lp-hero">
        <h1>{t('hero_title')}</h1>
        <p>{t('hero_sub')}</p>
        <Link to="/login?new=1" className="pill-cta">
          {t('start')} <span><Arrow size={18} /></span>
        </Link>
      </section>
      <div className="lp-container">
        <img className="lp-hero-img" src="/img/field-rows.jpg" alt="Green crop rows stretching to the horizon" />
      </div>

      {/* Mission */}
      <section className="lp-container lp-mission">
        <span className="lp-label">Smart farming for every Indian farmer</span>
        <p>
          We help farmers choose the right crop for their land using local weather, soil and water —
          <span> with clear reasons, real mandi prices and a fertiliser plan you can actually buy.</span>
        </p>
      </section>

      {/* Sources row */}
      <section className="lp-container lp-sources">
        {SOURCES.map((s) => <span key={s}>{s}</span>)}
      </section>

      {/* How it works */}
      <section className="lp-container lp-section" id="how">
        <div className="lp-head">
          <div>
            <span className="lp-label">How it works</span>
            <h2>Three steps to a better harvest</h2>
          </div>
          <Link to="/login?new=1" className="round-btn" aria-label={t('start')}><ArrowUpRight size={22} /></Link>
        </div>
        <div className="lp-steps">
          {STEPS.map((s) => (
            <article key={s.n} className="lp-step">
              <div className="lp-step-img"><img src={s.img} alt="" /><span>{s.n}</span></div>
              <h3>{s.title}</h3>
              <p>{s.text}</p>
            </article>
          ))}
        </div>
      </section>

      {/* Stats on photo */}
      <section className="lp-container">
        <div className="lp-stats">
          <img src="/img/harvest.jpg" alt="Farm workers harvesting a green field" />
          <div className="lp-stats-inner">
            <h2>Advice built on real data, not guesswork.</h2>
            <div className="lp-stat-row">
              {STATS.map(([v, l]) => <div key={l}><b>{v}</b><span>{l}</span></div>)}
            </div>
          </div>
        </div>
      </section>

      {/* Bento features */}
      <section className="lp-container lp-section" id="features">
        <div className="lp-head center">
          <div>
            <span className="lp-label">What you get</span>
            <h2>Everything you need to plan<br />your next season</h2>
          </div>
        </div>

        <div className="bento">
          <article className="b-card b-wide">
            <div className="b-text">
              <span className="b-ic"><Search /></span>
              <h3>The reason why</h3>
              <p>Every crop shows which factor helps and which hurts — temperature, rain, soil, pH — scored and explained.</p>
            </div>
            <div className="b-mock">
              <div className="mock-title">Cotton · 86% match</div>
              {[['Temperature', 92], ['Rainfall', 78], ['Soil type', 95], ['pH', 64]].map(([k, v]) => (
                <div className="mock-bar" key={k}><span>{k}</span><i><em style={{ width: `${v}%` }} /></i><b>{v}%</b></div>
              ))}
            </div>
          </article>

          <article className="b-card b-photo">
            <img src="/img/mandi.jpg" alt="" />
            <div>
              <h3>Live mandi prices</h3>
              <p>Agmarknet rates for your state, with MSP as backup.</p>
            </div>
          </article>

          <article className="b-card">
            <span className="b-ic"><Rupee /></span>
            <h3>Profit before sowing</h3>
            <p>Expected yield × today’s price, minus cost. Compare crops by what they put in your pocket.</p>
            <div className="b-figure"><b>₹38,400</b><span>per acre · example</span></div>
          </article>

          <article className="b-card">
            <span className="b-ic"><Leaf /></span>
            <h3>Fertiliser in bags</h3>
            <p>DAP, Urea and Potash per acre, adjusted to your soil card — plus lime or gypsum if pH needs it.</p>
            <ul className="b-list">
              <li><span>DAP</span><b>1 bag</b></li>
              <li><span>Urea</span><b>2 bags</b></li>
              <li><span>Potash</span><b>½ bag</b></li>
            </ul>
          </article>

          <article className="b-card b-dark">
            <span className="b-ic"><Drop /></span>
            <h3>Fits your water</h3>
            <p>Rainfed or borewell, the advice changes. Water-hungry crops are flagged before they cost you a season.</p>
            <ul className="b-checks">
              <li><Check size={16} /> Rainfed</li>
              <li><Check size={16} /> Canal</li>
              <li><Check size={16} /> Borewell / drip</li>
            </ul>
          </article>
        </div>
      </section>

      {/* Seasons */}
      <section className="lp-container lp-section" id="seasons">
        <div className="lp-head">
          <div>
            <span className="lp-label">Every season</span>
            <h2>Plan Kharif, Rabi, Zaid — or an orchard</h2>
          </div>
        </div>
        <div className="lp-seasons">
          {SEASONS.map(([name, months, crops]) => (
            <div key={name} className="lp-season">
              <small>{months}</small>
              <h3>{name}</h3>
              <p>{crops}</p>
            </div>
          ))}
        </div>
      </section>

      {/* CTA + footer */}
      <section className="lp-dark">
        <div className="lp-cta">
          <h2>Your next harvest starts<br />with the right seed.</h2>
          <p>Free for every farmer. Takes one minute to set up your farm.</p>
          <Link to="/login?new=1" className="pill-cta light">
            {t('start')} <span><Arrow size={18} /></span>
          </Link>
        </div>

        <footer className="lp-footer">
          <div className="lp-foot-brand">
            <Link to="/" className="brand"><Logo /> KisanAI</Link>
            <p>Explainable crop recommendation for Indian farms.</p>
          </div>
          <div>
            <h4>Product</h4>
            <a href="#how">How it works</a>
            <a href="#features">Features</a>
            <a href="#seasons">Seasons</a>
          </div>
          <div>
            <h4>Account</h4>
            <Link to="/login">{t('signin')}</Link>
            <Link to="/login?new=1">Create account</Link>
          </div>
          <div>
            <h4>Data</h4>
            <span>Weather: Open-Meteo ERA5</span>
            <span>Prices: Agmarknet / MSP</span>
          </div>
        </footer>
        <div className="lp-copy">
          <span>© {new Date().getFullYear()} KisanAI · Group 16, FF No. 180</span>
          <span>Photos: Unsplash</span>
        </div>
      </section>
    </div>
  );
}
