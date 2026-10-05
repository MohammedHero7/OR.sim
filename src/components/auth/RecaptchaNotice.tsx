/**
 * The attribution Google requires wherever reCAPTCHA protects an action. It
 * stands in for the floating badge, which is hidden (index.css) because it
 * would sit on top of the simulator console.
 */
export default function RecaptchaNotice({ className = '' }: { className?: string }) {
  return (
    <p className={`text-[10px] leading-relaxed text-slate-500 ${className}`}>
      Protected by reCAPTCHA — the Google{' '}
      <a href="https://policies.google.com/privacy" target="_blank" rel="noreferrer" className="underline hover:text-slate-300">
        Privacy Policy
      </a>{' '}
      and{' '}
      <a href="https://policies.google.com/terms" target="_blank" rel="noreferrer" className="underline hover:text-slate-300">
        Terms of Service
      </a>{' '}
      apply.
    </p>
  );
}
