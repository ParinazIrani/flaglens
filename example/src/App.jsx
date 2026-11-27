import { useEffect, useState } from "react";
import flagsmith from "flagsmith";
import "./App.css";

const PRODUCTS = [
  { name: "Starter", price: "$9", blurb: "For side projects and experiments." },
  { name: "Team", price: "$29", blurb: "Shared flags and environments." },
  { name: "Scale", price: "$99", blurb: "Everything, with room to grow." },
];

export default function App() {
  const [ready, setReady] = useState(false);
  const [, setTick] = useState(0);

  useEffect(() => {
    flagsmith
      .init({
        environmentID: import.meta.env.VITE_FLAGSMITH_ENV_KEY,
        api: import.meta.env.VITE_FLAGSMITH_API,
        onChange: () => setTick((t) => t + 1),
      })
      .then(() => setReady(true))
      .catch(() => setReady(true));

    // re-check flags every 3 seconds so toggles show up quickly
    const id = setInterval(() => flagsmith.getFlags(), 3000);
    return () => clearInterval(id);
  }, []);

  if (!ready) {
    return <div className="loading">Loading flags…</div>;
  }

  const dark = flagsmith.hasFeature("dark_mode");
  const banner = flagsmith.hasFeature("new_banner");
  let message = null;
  if(flagsmith.hasFeature("welcome_message")) {
    message = flagsmith.getValue("welcome_message");
  }

  return (
    <div className={dark ? "page dark" : "page"}>
      {banner && (
        <div className="banner">
          🎉 Black Friday: 30% off everything. Today only!
        </div>
      )}

      <header className="nav">
        <span className="logo">⚑ Flagship</span>
        <nav>
          <a href="#products">Products</a>
          <a href="#flags">Live flags</a>
        </nav>
      </header>

      <main>
        <section className="hero">
          <h1 className={dark ? "hd dark" : "hd"}>{message || "Welcome"}</h1>
          <p>
            This page is controlled by feature flags from Flagsmith. Toggle a
            flag in VS Code and watch it change.
          </p>
          <button className="cta">Get started</button>
        </section>

        <section id="products" className="cards">
          {PRODUCTS.map((p) => (
            <article key={p.name} className="card">
              <h3>{p.name}</h3>
              <div className="price">
                {p.price}
                <span>/mo</span>
              </div>
              <p>{p.blurb}</p>
            </article>
          ))}
        </section>

        <section id="flags" className="flags">
          <h2 className={dark ? "hd dark" : "hd"}>Live flags</h2>
          <div className="pills">
            <span className={dark ? "pill on" : "pill off"}>
              dark_mode · {dark ? "ON" : "OFF"}
            </span>
            <span className={banner ? "pill on" : "pill off"}>
              new_banner · {banner ? "ON" : "OFF"}
            </span>
            <span className={message ? "pill on" : "pill off"}>
              welcome_message · “{message ? "ON" : "OFF"}”
            </span>
          </div>
        </section>
      </main>

      <footer className="footer">Built for the Flagsmith hackathon with FlagLens</footer>
    </div>
  );
}