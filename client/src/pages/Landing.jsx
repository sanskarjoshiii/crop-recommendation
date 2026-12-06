import { Link } from 'react-router-dom';
import { Hills, MaizeCob, FieldScene, Logo } from '../components/Art.jsx';
import { Search, Drop, Rupee, Leaf, Arrow } from '../components/Icons.jsx';
import { LangSwitch, useLang } from '../lib/i18n.jsx';

export default function Landing() {
  const { t } = useLang();
  return (
    <>
      <section className="hero">
        <Hills />
        <header className="topbar">
          <Link to="/" className="brand"><Logo /> Kisan<b>AI</b></Link>
          <nav className="links">
            <a href="#how">How it works</a>
            <a href="#get">What you get</a>
            <a href="#seasons">Seasons</a>
            <Link to="/login">{t('signin')}</Link>
          </nav>
          <div className="bar-end">
            <LangSwitch />
            <Link to="/login?new=1" className="bar-square" title={t('start')}><Arrow size={22} /></Link>
          </div>
        </header>

        <div className="hero-grid">
          <div>
            <h1>{t('hero_title').split(' ').slice(0, -2).join(' ')} <em>{t('hero_title').split(' ').slice(-2).join(' ')}</em></h1>
            <p className="hero-sub">{t('hero_sub')}</p>
          </div>

          <div className="frame">
            <div className="halo" />
            <MaizeCob className="cob" />
            <Link to="/login?new=1" className="cta-circle">{t('explore')}</Link>
          </div>

          <div className="side-card">
            <FieldScene />
            <div className="quote">
              <span>“Know what grows<br />before you sow.”</span>
              <span className="tag">FREE</span>
            </div>
          </div>
        </div>

        <div className="stats">
          <div className="lead">Season-smart<br />crop advice</div>
          <div className="stat card">
            <b>14/14</b>
            <span>Indian districts where our top 3 matches what farmers really grow</span>
          </div>
          <div className="stat">
            <b>22</b>
            <span>crops — cereals, pulses, fruit, cotton, jute, coffee</span>
          </div>
          <p className="note">Built on 3 years of satellite weather for your exact field, ICAR crop requirements and live mandi prices.</p>
        </div>
      </section>

      <section className="band" id="how">
        <div className="band-inner">
          <div className="eyebrow">How it works</div>
          <h2>Three questions. One clear answer.</h2>
          <div className="steps">
            <div>
              <b>01</b>
              <h3>Find your farm</h3>
              <p>Tap “use my location” or type your village. We fetch the rain, heat and humidity your fields actually get, month by month.</p>
            </div>
            <div>
              <b>02</b>
              <h3>Tell us your soil & water</h3>
              <p>Choose your soil colour and how you irrigate. Have a Soil Health Card? Tap Low, Medium or High — no lab numbers needed.</p>
            </div>
            <div>
              <b>03</b>
              <h3>Get your crop plan</h3>
              <p>Top 3 crops with the reason in plain words, expected profit per acre, when to sow and exactly how many bags of fertiliser to buy.</p>
            </div>
          </div>
        </div>
      </section>

      <section className="band cream" id="get">
        <div className="band-inner">
          <div className="eyebrow">What you get</div>
          <h2>Advice you can check, not a black box.</h2>
          <div className="tiles">
            <div className="tile"><span className="ic"><Search /></span><h3>The reason why</h3><p>Every crop shows which factor helps and which hurts — temperature, rain, soil, pH — scored and explained.</p></div>
            <div className="tile"><span className="ic"><Rupee /></span><h3>Profit before sowing</h3><p>Expected yield × today’s mandi or MSP price, minus cost. Compare crops by what they put in your pocket.</p></div>
            <div className="tile"><span className="ic"><Leaf /></span><h3>Fertiliser in bags</h3><p>DAP, Urea and Potash per acre, adjusted to your soil card — plus lime or gypsum if pH needs fixing.</p></div>
            <div className="tile"><span className="ic"><Drop /></span><h3>Fits your water</h3><p>Rainfed or borewell, the advice changes. Water-hungry crops are flagged before they cost you a season.</p></div>
          </div>
        </div>
      </section>

      <section className="band" id="seasons">
        <div className="band-inner">
          <div className="eyebrow">Every season</div>
          <h2>Plan Kharif, Rabi, Zaid — or an orchard.</h2>
          <div className="seasons">
            <div className="season"><small>Jun – Oct</small><h3>Kharif</h3><p>Rice, maize, cotton, tur, moong, urad, jute</p></div>
            <div className="season"><small>Nov – Mar</small><h3>Rabi</h3><p>Chickpea, lentil, rajma</p></div>
            <div className="season"><small>Feb – May</small><h3>Zaid</h3><p>Watermelon, muskmelon</p></div>
            <div className="season"><small>All year</small><h3>Orchard</h3><p>Mango, banana, grapes, pomegranate, coconut, coffee…</p></div>
          </div>
        </div>
      </section>

      <section className="closing">
        <h2>Your next harvest starts with the right seed.</h2>
        <Link to="/login?new=1" className="btn dark big">{t('start')} <Arrow /></Link>
      </section>
      <footer className="footer">
        <span>KisanAI · Explainable crop recommendation · Group 16, FF No. 180</span>
        <span>Weather: Open-Meteo ERA5 · Prices: Agmarknet / MSP</span>
      </footer>
    </>
  );
}
