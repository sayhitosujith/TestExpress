import { useState } from "react";
import { useNavigate } from "react-router-dom";
import TestExpressMark from "./TestExpressMark";
import { useBranding } from "./appBranding";
import { sendContactMessage } from "./api/contact";

// The home page's palette (see HomePage.js), as CSS variables so the theme a
// Super Admin picks recolours this page too.
const SKY = "var(--theme-500)";
const SKY_DEEP = "var(--theme-600)";
const NAVY = "var(--theme-navy)";

const EMPTY_FORM = { name: "", email: "", subject: "", message: "" };

const ICON = {
  clock: "M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z",
  mail: "M3 7l9 6 9-6M5 5h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z",
  chat: "M8 10h8M8 14h5M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.2A8 8 0 1 1 21 12Z",
};

// Only what routes/contact.js actually does: it stores the message, emails
// the team, and sends the visitor an automatic confirmation.
const PROMISES = [
  { icon: "clock", title: "Reply within 24 hours", text: "A real person on the team reads every message and answers by email." },
  { icon: "mail", title: "Confirmation by email", text: "You'll get an email confirming we've received your message." },
  { icon: "chat", title: "Anything about the product", text: "Bugs, feature ideas, setup questions, or a demo for your team." },
];

/** A stroked line icon from ICON, sized to sit beside a line of text. */
function Icon({ name }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={ICON[name]} />
    </svg>
  );
}
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * The public Contact Us page.
 *
 * Styled to match the public HomePage (light page, navy headings, the theme
 * colour for accents) rather than the signed-in TestRunner
 * shell -- a visitor reaching this from the marketing site should never feel
 * like they have wandered into the product. Deliberately its own small header
 * rather than HomePage's, which is wired to that page's own scroll-spy and
 * click tracking; reusing it here would mean carrying that state across for a
 * two-link nav bar.
 */
function ContactUs() {
  const branding = useBranding();
  const navigate = useNavigate();

  const [form, setForm] = useState(EMPTY_FORM);
  const [fieldErrors, setFieldErrors] = useState({});
  const [status, setStatus] = useState("idle"); // idle | sending | sent | error
  const [errorMessage, setErrorMessage] = useState("");

  const setField = (field) => (e) => {
    setForm((f) => ({ ...f, [field]: e.target.value }));
    setFieldErrors((errs) => ({ ...errs, [field]: "" }));
    setStatus("idle");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (status === "sending") return;

    const errs = {};
    if (!form.name.trim()) errs.name = "Name is required";
    if (!EMAIL_PATTERN.test(form.email.trim())) errs.email = "Enter a valid email";
    if (!form.message.trim()) errs.message = "Message is required";
    if (Object.keys(errs).length) {
      setFieldErrors(errs);
      return;
    }

    setStatus("sending");
    setErrorMessage("");
    try {
      await sendContactMessage(form);
      setStatus("sent");
      setForm(EMPTY_FORM);
    } catch (err) {
      setStatus("error");
      setErrorMessage(err.message);
    }
  };

  const label = "block text-xs font-bold uppercase tracking-[0.12em] mb-2";

  return (
    // Column flex so the footer sits at the bottom even on a tall screen.
    <div className="hp min-h-screen flex flex-col bg-[#f5f8fb]">
      {/* The home page's palette, from the theme variables a Super Admin
          sets (./themeColors), so this page recolours with it. */}
      <style>{`
        .hp button:focus-visible,
        .hp a:focus-visible {
          outline: 2px solid var(--theme-500);
          outline-offset: 3px;
          border-radius: 14px;
        }
        .contact-input {
          width: 100%;
          background: #fff;
          border: 1px solid #e2e8f0;
          border-radius: 10px;
          padding: 11px 14px;
          color: #0f172a;
          font-size: 14px;
          outline: none;
          transition: border-color 0.15s ease, box-shadow 0.15s ease;
        }
        .contact-input::placeholder { color: #94a3b8; }
        .contact-input:focus {
          border-color: var(--theme-500);
          box-shadow: 0 0 0 4px rgb(var(--theme-500-rgb) / 0.15);
        }
        .contact-input.has-error { border-color: #ef4444; }
        .contact-input.has-error:focus { box-shadow: 0 0 0 4px rgba(239, 68, 68, 0.15); }
      `}</style>

      {/* ── Nav ──────────────────────────────────────────────── */}
      <nav className="fixed top-0 inset-x-0 z-50 bg-white border-b border-[#e2e8f0]">
        <div className="max-w-7xl mx-auto px-4 sm:px-5 md:px-9 h-20 flex items-center justify-between gap-3">
          <button
            onClick={() => navigate("/HomePage")}
            className="flex min-w-0 items-center gap-2.5 sm:gap-3"
            aria-label={`${branding.name} home`}
          >
            <TestExpressMark size={40} />
            <span className="min-w-0 text-left leading-none">
              <span className="block truncate font-black text-xl tracking-wide" style={{ color: NAVY }}>
                {branding.name}
              </span>
              <span
                className="block mt-1.5 truncate text-[9px] sm:text-[10px] font-bold uppercase tracking-[0.12em] sm:tracking-[0.32em]"
                style={{ color: SKY }}
              >
                {branding.tagline}
              </span>
            </span>
          </button>
          <button
            onClick={() => navigate("/HomePage")}
            className="flex-shrink-0 px-4 sm:px-5 py-2.5 rounded-full border-2 text-sm font-bold transition-colors hover:bg-[color:var(--theme-100)]"
            style={{ borderColor: SKY, color: SKY_DEEP }}
          >
            {/* Short on phones: the full label left the wordmark too little room. */}
            <span className="sm:hidden">← Home</span>
            <span className="hidden sm:inline">← Back to Home</span>
          </button>
        </div>
      </nav>

      {/* ── Heading band: the home hero's gradient, shorter ─────── */}
      <header
        className="text-center px-6 pt-32 pb-36"
        style={{ background: "linear-gradient(180deg, var(--theme-200) 0%, var(--theme-100) 45%, var(--theme-50) 75%, #f5f8fb 100%)" }}
      >
        <div
          className="inline-flex items-center gap-2.5 bg-white/70 border border-white text-xs font-bold px-4 py-2.5 rounded-full mb-6 shadow-sm"
          style={{ color: SKY_DEEP }}
        >
          <span className="w-2 h-2 rounded-full inline-block" style={{ background: SKY }} />
          Get in touch
        </div>
        <h1
          className="font-black leading-[1.05] tracking-tight"
          style={{ color: NAVY, fontSize: "clamp(2.2rem, 5.5vw, 3.6rem)", textShadow: "0 8px 24px rgb(var(--theme-navy-rgb) / 0.15)" }}
        >
          Contact Us
        </h1>
        <p className="mt-4 text-[#475569] text-lg leading-relaxed max-w-xl mx-auto">
          Questions, feedback, or something not working the way you expect? Send us a message and we'll get back to you.
        </p>
      </header>

      {/* ── Form ─────────────────────────────────────────────── */}
      {/* ── Info panel + form, one card ─────────────────────── */}
      <main className="flex-1 px-4 pb-20 -mt-24">
        <div className="max-w-5xl mx-auto grid lg:grid-cols-[2fr_3fr] rounded-2xl bg-white border border-[#e2e8f0] shadow-[0_24px_64px_rgba(15,23,42,0.10)] overflow-hidden">
          {/* After the form on phones, so the form is what a visitor sees first. */}
          <aside
            className="order-2 lg:order-1 relative p-8 md:p-10 text-white overflow-hidden"
            style={{ background: "linear-gradient(160deg, var(--theme-navy) 0%, var(--theme-600) 140%)" }}
          >
            <div
              aria-hidden="true"
              className="absolute inset-0 opacity-[0.12] pointer-events-none"
              style={{ backgroundImage: "radial-gradient(#fff 1px, transparent 1.2px)", backgroundSize: "18px 18px" }}
            />
            <div className="relative">
              <h2 className="text-2xl font-bold tracking-tight">How we can help</h2>
              <p className="mt-2 text-sm text-white/70 leading-relaxed">
                Questions about {branding.name}, or something to tell us — every message reaches the team directly.
              </p>
              <ul className="mt-8 space-y-6">
                {PROMISES.map((p) => (
                  <li key={p.title} className="flex gap-4">
                    <span className="flex-shrink-0 w-10 h-10 rounded-lg bg-white/10 border border-white/15 flex items-center justify-center">
                      <Icon name={p.icon} />
                    </span>
                    <span>
                      <span className="block font-semibold text-[15px]">{p.title}</span>
                      <span className="block mt-1 text-sm text-white/70 leading-relaxed">{p.text}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </aside>

          <form
            onSubmit={handleSubmit}
            noValidate
            className="order-1 lg:order-2 p-6 md:p-10 space-y-5"
          >
            <div className="pb-1">
              <h2 className="text-xl font-bold" style={{ color: NAVY }}>Send us a message</h2>
              <p className="mt-1 text-sm text-[#64748b]">Fields marked optional can be left blank.</p>
            </div>
            {status === "sent" && (
              <div
                className="rounded-lg border px-4 py-3 text-sm font-medium"
                style={{ background: "var(--theme-50)", borderColor: "var(--theme-200)", color: SKY_DEEP }}
              >
                Thanks, your message has been sent. We'll be in touch within 24 hours, and you'll also get an email confirming we've received it.
              </div>
            )}
            {status === "error" && (
              <div className="rounded-lg border border-red-200 bg-red-50 text-red-700 text-sm font-medium px-4 py-3">
                {errorMessage}
              </div>
            )}

            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <label htmlFor="name" className={label} style={{ color: NAVY }}>
                  Name
                </label>
                <input
                  id="name"
                  className={`contact-input${fieldErrors.name ? " has-error" : ""}`}
                  placeholder="Your name"
                  value={form.name}
                  onChange={setField("name")}
                />
                {fieldErrors.name && <p className="mt-1.5 text-xs text-red-600">{fieldErrors.name}</p>}
              </div>

              <div>
                <label htmlFor="email" className={label} style={{ color: NAVY }}>
                  Email
                </label>
                <input
                  id="email"
                  type="email"
                  className={`contact-input${fieldErrors.email ? " has-error" : ""}`}
                  placeholder="you@example.com"
                  value={form.email}
                  onChange={setField("email")}
                />
                {fieldErrors.email && <p className="mt-1.5 text-xs text-red-600">{fieldErrors.email}</p>}
              </div>
            </div>

            <div>
              <label htmlFor="subject" className={label} style={{ color: NAVY }}>
                Subject <span className="normal-case tracking-normal font-normal text-[#64748b]">(optional)</span>
              </label>
              <input
                id="subject"
                className="contact-input"
                placeholder="What's this about?"
                value={form.subject}
                onChange={setField("subject")}
              />
            </div>

            <div>
              <label htmlFor="message" className={label} style={{ color: NAVY }}>
                Message
              </label>
              <textarea
                id="message"
                rows={5}
                className={`contact-input resize-none${fieldErrors.message ? " has-error" : ""}`}
                placeholder="How can we help?"
                value={form.message}
                onChange={setField("message")}
              />
              {fieldErrors.message && <p className="mt-1.5 text-xs text-red-600">{fieldErrors.message}</p>}
            </div>

            <button
              type="submit"
              disabled={status === "sending"}
              className="w-full rounded-[10px] text-white font-semibold text-[15px] py-3.5 shadow-md hover:shadow-lg hover:brightness-105 transition disabled:opacity-60 disabled:cursor-not-allowed"
              style={{ background: `linear-gradient(135deg, ${SKY} 0%, ${SKY_DEEP} 100%)` }}
            >
              {status === "sending" ? "Sending…" : "Send message"}
            </button>
            <p className="text-xs text-center text-[#94a3b8]">
              We'll reply to the email address you give above.
            </p>
          </form>
        </div>
      </main>

      <footer className="bg-white border-t border-[#e2e8f0] text-center py-6 text-xs text-[#475569]">
        © {new Date().getFullYear()} {branding.name}. All rights reserved.
      </footer>
    </div>
  );
}

export default ContactUs;
