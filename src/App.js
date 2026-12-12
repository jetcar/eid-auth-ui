import { useRef, useState } from 'react';
import MobileIdContainer from './containers/MobileIdContainer';
import SmartIdContainer from './containers/SmartIdContainer';
import IdCardContainer from './containers/IdCardContainer';
import { getOidcParams } from './utils/oidcParams';
import './App.css';

const METHODS = [
  {
    id: 'IdCard',
    label: 'ID-card',
    detail: 'Card reader',
    icon: 'card',
    Component: IdCardContainer,
  },
  {
    id: 'MobileId',
    label: 'Mobile-ID',
    detail: 'SIM-based',
    icon: 'phone',
    Component: MobileIdContainer,
  },
  {
    id: 'SmartId',
    label: 'Smart-ID',
    detail: 'Mobile app',
    icon: 'smart',
    Component: SmartIdContainer,
  },
];

export function MethodIcon({ type }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {type === 'card' ? (
        <>
          <rect x="3" y="5" width="18" height="14" rx="3" />
          <circle cx="8" cy="10" r="1.5" />
          <path d="M6 15h4m4-5h4m-4 4h4" />
        </>
      ) : (
        <>
          <rect x="6" y="2" width="12" height="20" rx="3" />
          <path d="M10 18h4" />
          {type === 'smart' ? (
            <path d="m9 10 2 2 4-4" />
          ) : (
            <path d="M10 6h4m-4 4h4" />
          )}
        </>
      )}
    </svg>
  );
}

function App() {
  const [activeTab, setActiveTab] = useState(() => {
    try {
      const saved = localStorage.getItem('activeTab');
      return METHODS.some((method) => method.id === saved) ? saved : 'IdCard';
    } catch {
      return 'IdCard';
    }
  });
  const tabs = useRef([]);
  const params = getOidcParams();
  const returnUri =
    params.return_uri ||
    params.redirect_uri ||
    params.returnUrl ||
    params.redirectUrl;
  const { Component } = METHODS.find((method) => method.id === activeTab);
  const changeTab = (id) => {
    setActiveTab(id);
    try {
      localStorage.setItem('activeTab', id);
    } catch {
      /* Storage may be disabled. */
    }
  };
  const handleKeyDown = (event, index) => {
    const next = {
      ArrowRight: (index + 1) % METHODS.length,
      ArrowLeft: (index + METHODS.length - 1) % METHODS.length,
      Home: 0,
      End: METHODS.length - 1,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    changeTab(METHODS[next].id);
    tabs.current[next].focus();
  };

  return (
    <div className="auth-page">
      <header className="site-header">
        <div className="brand" aria-label="eID Identity">
          <span className="brand-mark" aria-hidden="true">
            e
          </span>
          <span>
            eID<span className="brand-separator"> / </span>
            <span className="brand-caption">Identity</span>
          </span>
        </div>
        <span className="header-caption">Electronic identification</span>
      </header>
      <main className="auth-layout">
        <section className="welcome" aria-labelledby="welcome-title">
          <p className="eyebrow">
            <span /> YOUR DIGITAL IDENTITY
          </p>
          <h1 id="welcome-title">You are the key.</h1>
          <p className="welcome-description">
            Sign in with your electronic identity.
            <br /> A familiar method. A simple next step.
          </p>
          <div className="identity-art" aria-hidden="true">
            <div className="orbit orbit-one" />
            <div className="orbit orbit-two" />
            <div className="identity-card">
              <div className="art-card-top">
                <span>eID</span>
                <span className="chip">▦</span>
              </div>
              <div className="art-person">
                <span className="person-head" />
                <span className="person-body" />
              </div>
              <div className="art-lines">
                <span />
                <span />
              </div>
              <div className="art-card-bottom">
                DIGITAL IDENTITY<span>•••• ••••</span>
              </div>
            </div>
            <div className="art-check">✓</div>
            <span className="orbit-dot" />
          </div>
          <p className="welcome-note">Your identity. Your confirmation.</p>
        </section>
        <section className="login-card" aria-labelledby="login-title">
          <div className="card-heading">
            <p className="eyebrow">WELCOME</p>
            <h2 id="login-title">Let’s sign you in</h2>
            <p>Choose how you’d like to identify yourself.</p>
          </div>
          <div
            className="method-tabs"
            role="tablist"
            aria-label="Sign-in method"
          >
            {METHODS.map((method, index) => (
              <button
                key={method.id}
                ref={(element) => {
                  tabs.current[index] = element;
                }}
                id={`tab-${method.id}`}
                type="button"
                role="tab"
                aria-selected={activeTab === method.id}
                aria-controls={`panel-${method.id}`}
                tabIndex={activeTab === method.id ? 0 : -1}
                onClick={() => changeTab(method.id)}
                onKeyDown={(event) => handleKeyDown(event, index)}
              >
                <MethodIcon type={method.icon} />
                <span className="method-label">{method.label}</span>
                <span className="method-detail">{method.detail}</span>
              </button>
            ))}
          </div>
          <div
            className="method-panel"
            id={`panel-${activeTab}`}
            role="tabpanel"
            aria-labelledby={`tab-${activeTab}`}
            tabIndex={0}
          >
            <Component
              key={activeTab}
              returnUri={returnUri}
              onAuthComplete={(url) => {
                if (url) window.location.href = url;
              }}
            />
          </div>
          <div className="card-footnote">
            <svg
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              aria-hidden="true"
            >
              <rect x="5" y="9" width="10" height="8" rx="2" />
              <path d="M7 9V6a3 3 0 0 1 6 0v3" />
            </svg>
            Confirm only the sign-in you started.
          </div>
        </section>
      </main>
      <footer className="site-footer">
        <span>eID · Electronic identity</span>
        <span>ID-card / Mobile-ID / Smart-ID</span>
      </footer>
    </div>
  );
}
export default App;
