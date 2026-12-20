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
    <div className="hp min-h-screen bg-[#f5f8fb]">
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
          border-radius: 14px;
          padding: 12px 14px;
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
        className="text-center px-6 pt-36 pb-28"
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
        <p className="mt-5 text-[#334155] text-lg leading-relaxed max-w-xl mx-auto">
          Questions, feedback, or something not working the way you expect? Send us a message and we'll get back to you.
        </p>
      </header>

      {/* ── Form ─────────────────────────────────────────────── */}
      <main className="px-4 pb-24 -mt-16">
        <form
          onSubmit={handleSubmit}
          noValidate
          className="max-w-xl mx-auto rounded-[28px] bg-white border border-[color:var(--theme-100)] shadow-[0_20px_60px_rgba(15,23,42,0.08)] p-6 md:p-10 space-y-5"
        >
          {status === "sent" && (
            <div
              className="rounded-2xl border px-4 py-3 text-sm font-medium"
              style={{ background: "var(--theme-50)", borderColor: "var(--theme-200)", color: SKY_DEEP }}
            >
              Thanks, your message has been sent. We'll be in touch within 24 hours, and you'll also receive a copy of
              your message in your inbox.
            </div>
          )}
          {status === "error" && (
            <div className="rounded-2xl border border-red-200 bg-red-50 text-red-700 text-sm font-medium px-4 py-3">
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
            className="w-full rounded-full text-white font-bold text-base py-4 shadow-lg hover:shadow-xl transition-shadow disabled:opacity-60 disabled:cursor-not-allowed"
            style={{ background: SKY }}
          >
            {status === "sending" ? "Sending…" : "Send message"}
          </button>
        </form>
      </main>

      <footer className="bg-white border-t border-[#e2e8f0] text-center py-6 text-xs text-[#475569]">
        © {new Date().getFullYear()} {branding.name}. All rights reserved.
      </footer>
    </div>
  );
}

export default ContactUs;
