import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import type { Locale } from '@/lib/i18n/locale';
import { EMAIL_RE } from '@/lib/phone';
import { Icon } from '@/ui/icons/Icon';
import { TextField } from '@/ui/react/Field';
import { IslandBoundary } from '@/ui/react/IslandBoundary';
import { FORMSPREE } from './formspree';
import { shared } from './text';
import { useFormspree } from './useFormspree';

type Props = { locale: Locale; done: string };

function Newsletter({ locale, done }: Props) {
  const s = shared(locale);
  const schema = z.object({ email: z.string().trim().min(1, s.emailRequired).regex(EMAIL_RE, s.emailInvalid) });
  const form = useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema), defaultValues: { email: '' } });
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = form;
  const { sent, fail, send } = useFormspree(locale, FORMSPREE.newsletter, form);
  const onSubmit = handleSubmit((values) => send(values));

  if (sent) {
    return (
      <p className="news-done" role="status">
        <Icon name="check" size={20} />
        {done}
      </p>
    );
  }

  return (
    <form className="news-form" onSubmit={onSubmit} noValidate>
      <TextField
        label={s.newsletterEmail}
        type="email"
        autoComplete="email"
        inputMode="email"
        error={errors.email?.message}
        {...register('email')}
      />
      <button type="submit" className="btn btn-ink" disabled={isSubmitting}>
        {isSubmitting ? s.sending : s.newsletterButton}
      </button>
      {fail ? (
        <p className="field-error news-fail" role="alert">
          <Icon name="alert" size={16} />
          {fail}
        </p>
      ) : null}
    </form>
  );
}

export default function NewsletterForm(props: Props) {
  return (
    <IslandBoundary locale={props.locale} compact>
      <Newsletter {...props} />
    </IslandBoundary>
  );
}
