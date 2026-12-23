import { useId, useState } from 'react';
import type { PropertyType } from '@/lib/api/types';
import { typeLabel } from '@/lib/format';
import type { Locale } from '@/lib/i18n/locale';
import { Icon } from '@/ui/icons/Icon';
import type { IconName } from '@/ui/icons/paths';
import { TYPES } from './schema';

const primary: PropertyType[] = ['apartment', 'builder_floor', 'house', 'villa', 'pg', 'flatmate'];
const more = TYPES.filter((type) => !primary.includes(type));
const icons: Record<PropertyType, IconName> = {
  apartment: 'building', builder_floor: 'layers', house: 'home', villa: 'tree', pg: 'bed', flatmate: 'guests',
  condo: 'society', penthouse: 'balcony', studio: 'sofa', loft: 'floor', plot: 'area', room: 'key',
  office: 'briefcase', shop: 'building', warehouse: 'grid',
};

type Props = {
  locale: Locale;
  label: string;
  value: PropertyType | undefined;
  onChange: (value: PropertyType) => void;
  error: string | undefined;
};

/** A single native radio group. A restored selection must never be hidden. */
export function PropertyTypes({ locale, label, value, onChange, error }: Props) {
  const id = useId();
  const [expanded, setExpanded] = useState(false);
  const hasExtra = value && more.includes(value);
  const visible = expanded || hasExtra ? [...primary, ...more] : primary;
  const hi = locale === 'hi';
  return (
    <fieldset className="post-types">
      <legend className="field-label">{label}</legend>
      <div className="post-options" id={id} role="radiogroup" aria-label={label} aria-invalid={error ? true : undefined}>
        {visible.map((type) => (
          <label className="post-option" key={type}>
            <input
              type="radio"
              name="property_type"
              value={type}
              checked={value === type}
              aria-checked={value === type}
              aria-describedby={error ? id + '-error' : undefined}
              onChange={() => onChange(type)}
            />
            <Icon name={icons[type]} size={20} />
            {typeLabel(type, locale)}
          </label>
        ))}
      </div>
      {error && <p role="alert" className="field-error" id={id + '-error'}>{error}</p>}
      {!hasExtra && (
        <button
          type="button"
          className="post-types-more"
          aria-expanded={expanded}
          aria-controls={id}
          onClick={() => {
            setExpanded(!expanded);
            if (!expanded) {
              // The additional choices precede the toggle in reading order.
              requestAnimationFrame(() => document.getElementById(id)?.querySelectorAll('input')[primary.length]?.focus());
            }
          }}
        >
          <Icon name={expanded ? 'minus' : 'plus'} size={16} />
          {expanded
            ? hi ? 'कम प्रकार दिखाएँ' : 'Show fewer types'
            : hi ? `प्लॉट, ऑफ़िस और ${more.length - 2} अन्य प्रकार` : `Plot, office and ${more.length - 2} more types`}
        </button>
      )}
    </fieldset>
  );
}
