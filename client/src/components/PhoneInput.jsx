import { useTranslation } from 'react-i18next';
import { COUNTRY_CODES, DEFAULT_COUNTRY_DIAL } from '../data/countryCodes';
import { countryName } from '../utils/localizeCatalog';

const DEFAULT_COUNTRY = COUNTRY_CODES.find((c) => c.dial === DEFAULT_COUNTRY_DIAL)?.code || COUNTRY_CODES[0].code;
const dialFor = (country) => COUNTRY_CODES.find((c) => c.code === country)?.dial || DEFAULT_COUNTRY_DIAL;

export const emptyPhone = () => ({ country: DEFAULT_COUNTRY, local: '' });

// "03 123 456" in Lebanon is +9613123456: the leading trunk 0 is dropped.
export function phoneToE164({ country, local }) {
  const digits = String(local || '').replace(/\D/g, '').replace(/^0+/, '');
  return digits ? `${dialFor(country)}${digits}` : '';
}

// Picks the longest matching dial code, so +1 numbers stay valid either way.
export function phoneFromE164(value) {
  const phone = String(value || '').replace(/[^\d+]/g, '');
  const match = [...COUNTRY_CODES].sort((a, b) => b.dial.length - a.dial.length).find((c) => phone.startsWith(c.dial));
  if (!match) return { ...emptyPhone(), local: phone.replace(/\D/g, '') };
  return { country: match.code, local: phone.slice(match.dial.length) };
}

// Country (or region) picker plus the local number.
export default function PhoneInput({ value, onChange, required = false, id }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'ar' ? 'ar' : 'en';
  return (
    <div className="phone-field-row">
      <select
        className="select phone-code"
        value={value.country}
        aria-label={t('phone.country')}
        onChange={(e) => onChange({ ...value, country: e.target.value })}
      >
        {COUNTRY_CODES.map((c) => (
          <option key={c.code} value={c.code}>{countryName(c.code, c.name, lang)} ({c.dial})</option>
        ))}
      </select>
      <input
        id={id}
        className="input"
        type="tel"
        inputMode="numeric"
        autoComplete="tel-national"
        placeholder={t('phone.placeholder')}
        required={required}
        value={value.local}
        onChange={(e) => onChange({ ...value, local: e.target.value.replace(/[^\d\s]/g, '') })}
      />
    </div>
  );
}
