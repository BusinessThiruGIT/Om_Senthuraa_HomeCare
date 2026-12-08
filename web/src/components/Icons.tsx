// Small inline icon set (stroke icons, 24px grid). No external icon font needed.
type P = { className?: string };
const base = (d: React.ReactNode, className = 'h-5 w-5') => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">{d}</svg>
);
export const IconCart = ({ className }: P) => base(<><path d="M3 4h2l2.4 11.2a2 2 0 0 0 2 1.6h7.7a2 2 0 0 0 2-1.5L21 8H6" /><circle cx="10" cy="20" r="1.3" /><circle cx="17" cy="20" r="1.3" /></>, className);
export const IconSearch = ({ className }: P) => base(<><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></>, className);
export const IconMenu = ({ className }: P) => base(<path d="M4 7h16M4 12h16M4 17h16" />, className);
export const IconClose = ({ className }: P) => base(<path d="M6 6l12 12M18 6 6 18" />, className);
export const IconTruck = ({ className }: P) => base(<><path d="M3 6h11v10H3zM14 10h4l3 3v3h-7" /><circle cx="7" cy="18" r="1.8" /><circle cx="17" cy="18" r="1.8" /></>, className);
export const IconShield = ({ className }: P) => base(<><path d="M12 3 4.5 6v5.5c0 4.6 3.2 8.4 7.5 9.5 4.3-1.1 7.5-4.9 7.5-9.5V6z" /><path d="m9 12 2 2 4-4" /></>, className);
export const IconLeaf = ({ className }: P) => base(<><path d="M5 19c0-8 5.5-13.5 15-14-.5 9.5-6 15-14 15" /><path d="M5 19c3-3 6-5.5 10-7.5" /></>, className);
export const IconChat = ({ className }: P) => base(<path d="M20 12a8 8 0 0 1-11.6 7.1L4 20l1-4.2A8 8 0 1 1 20 12z" />, className);
export const IconPhone = ({ className }: P) => base(<path d="M5 4h3l2 5-2.5 1.5a11 11 0 0 0 6 6L15 14l5 2v3a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2" />, className);
export const IconMail = ({ className }: P) => base(<><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" /></>, className);
export const IconPin = ({ className }: P) => base(<><path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.5" /></>, className);
export const IconClock = ({ className }: P) => base(<><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></>, className);
export const IconTrash = ({ className }: P) => base(<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />, className);
export const IconArrow = ({ className }: P) => base(<path d="M5 12h14M13 6l6 6-6 6" />, className);
export const IconCheck = ({ className }: P) => base(<path d="m5 12.5 4.5 4.5L19 7.5" />, className);
export const IconBox = ({ className }: P) => base(<><path d="m3.5 7.5 8.5-4 8.5 4v9l-8.5 4-8.5-4z" /><path d="m3.5 7.5 8.5 4 8.5-4M12 11.5v9" /></>, className);
export const IconSpark = ({ className }: P) => base(<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6" />, className);
export function IconWhatsApp({ className = 'h-5 w-5' }: P) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true" fill="currentColor">
      <path d="M17.5 14.4c-.3-.1-1.7-.8-2-.9-.3-.1-.5-.1-.7.1-.2.3-.8.9-.9 1.1-.2.2-.3.2-.6.1-.3-.1-1.2-.5-2.3-1.4-.9-.8-1.4-1.7-1.6-2-.2-.3 0-.5.1-.6l.4-.5c.2-.2.2-.3.3-.5.1-.2 0-.4 0-.5l-.9-2.2c-.2-.6-.5-.5-.7-.5h-.6c-.2 0-.5.1-.8.4-.3.3-1 1-1 2.4s1 2.8 1.2 3c.1.2 2 3.1 4.9 4.3.7.3 1.2.5 1.7.6.7.2 1.3.2 1.8.1.6-.1 1.7-.7 1.9-1.4.2-.7.2-1.2.2-1.4-.1-.1-.3-.2-.6-.3zM12 21.5c-1.7 0-3.3-.5-4.7-1.3l-.3-.2-3.5.9.9-3.4-.2-.4A9.4 9.4 0 0 1 2.6 12 9.4 9.4 0 0 1 12 2.6a9.4 9.4 0 0 1 9.4 9.4 9.4 9.4 0 0 1-9.4 9.5zm8-17.4A11.3 11.3 0 0 0 .7 17.6L-.1 24l6.6-1.7A11.3 11.3 0 0 0 23.3 12 11.2 11.2 0 0 0 20 4.1z" />
    </svg>
  );
}
