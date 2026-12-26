import { useLocation } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { isMobile, waUrl } from '../../utils/whatsapp';
import { TmcIcon } from '../tmc/TmcIcon';

// Help on every staff and admin screen: opens WhatsApp to the support number of the super admin (Plans & settings),
// with the restaurant, the person and the page already typed. They send it themselves.
// Not a mobile number = a normal call, only an email = an email, nothing saved = no button.
export function HelpLink({ style }) {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const to = user?.restaurant?.help;
  if (!to) return null;
  const text = `Hello, I need help with the app.\nRestaurant: ${user.restaurant.name}\nName: ${user.name} (${user.role})\nPage: ${pathname}\nProblem: `;
  const mail = to.includes('@');
  const href = mail ? `mailto:${to}?subject=Help&body=${encodeURIComponent(text)}` : isMobile(to) ? waUrl(to, text) : `tel:${to.replace(/[^\d+]/g, '')}`;
  return (
    <a href={href} {...(href.startsWith('https') && { target: '_blank', rel: 'noreferrer' })} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 44, borderRadius: 10, boxSizing: 'border-box', color: 'inherit', textDecoration: 'none', whiteSpace: 'nowrap', ...style }}>
      <TmcIcon name={mail ? 'email' : isMobile(to) ? 'whatsapp' : 'call'} size={20} />
      Help
    </a>
  );
}
